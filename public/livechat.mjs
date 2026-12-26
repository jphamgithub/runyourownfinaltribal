// Site-wide live chat: a floating button on every screen that opens a chat anyone can read and post in.
// It owns its own DOM and styles. On the real site it talks to /api/livechat; in preview mode it keeps messages in this browser.
export function createLiveChat(opts = {}) {
  const demo = !!opts.demo;
  const NICK = 'ryo.chat.nick';
  let room = opts.room || 'hub', label = opts.label || 'Lobby';
  const seenKey = () => 'ryo.chat.seen.' + room, demoKey = () => 'ryo.chat.demo.' + room;
  const lsGet = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };
  let open = false, msgs = [], latest = 0, seen = +lsGet('ryo.chat.seen.' + (opts.room || 'hub')) || 0, unread = 0, timer = null, admin = false, meName = null, busy = false, fail = 0;
  const demoMsgs = [
    { id: 1, name: 'Maya', guest: false, text: 'Anyone else nervous about the vote tonight?', at: Date.now() - 600e3 },
    { id: 2, name: 'Dre', guest: false, text: 'Only if you are on the jury 😏', at: Date.now() - 540e3 }
  ];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const css = document.createElement('style');
  css.textContent = `
#lcBtn{position:fixed;left:10px;bottom:calc(76px + env(safe-area-inset-bottom,0px));z-index:75;display:flex;align-items:center;gap:7px;height:44px;padding:0 14px 0 12px;border-radius:22px;border:1px solid rgba(255,255,255,.18);background:rgba(20,16,12,.82);color:#f6ead2;font:600 13px/1 system-ui,sans-serif;cursor:pointer;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);box-shadow:0 4px 16px rgba(0,0,0,.4)}
#lcBtn:hover{background:rgba(44,34,22,.92)}
#lcBtn svg{flex:none}
#lcBtn .lcn{min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#e8742a;color:#fff;font-size:11px;line-height:18px;text-align:center}
#lcBtn .lcn[hidden]{display:none}
#lcBtn .lcdot{width:7px;height:7px;border-radius:50%;background:#58c26b}
#lcPanel{position:fixed;left:10px;bottom:calc(76px + env(safe-area-inset-bottom,0px));z-index:80;width:340px;max-width:calc(100vw - 20px);height:min(480px,calc(100dvh - 150px));display:none;flex-direction:column;border-radius:14px;border:1px solid rgba(255,255,255,.16);background:rgba(18,14,10,.95);color:#f6ead2;font:14px/1.4 system-ui,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.55);overflow:hidden}
#lcPanel.on{display:flex}
#lcPanel header{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.1)}
#lcPanel header b{flex:1;font-size:14px}
#lcPanel header small{opacity:.6;font-size:11px}
#lcPanel header button{background:none;border:0;color:inherit;font-size:22px;line-height:1;cursor:pointer;padding:4px 8px}
#lcList{flex:1;overflow-y:auto;padding:8px 12px;display:flex;flex-direction:column;gap:7px;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}
#lcList .m{max-width:100%;word-wrap:break-word;overflow-wrap:anywhere}
#lcList .m b{color:#ffcf8a;margin-right:6px;font-weight:700}
#lcList .m.me b{color:#9ee0a6}
#lcList .m i{font-style:normal;font-size:10px;opacity:.55;margin-right:6px;border:1px solid rgba(255,255,255,.25);border-radius:4px;padding:0 4px}
#lcList .m time{font-size:10px;opacity:.45;margin-left:6px}
#lcList .m button{background:none;border:0;color:#ff8f8f;cursor:pointer;font-size:11px;margin-left:6px}
#lcList .empty{opacity:.6;text-align:center;margin:auto;padding:20px}
#lcPanel form{display:flex;flex-direction:column;gap:6px;padding:8px 10px calc(8px + env(safe-area-inset-bottom,0px));border-top:1px solid rgba(255,255,255,.1)}
#lcPanel form .row{display:flex;gap:6px}
#lcPanel input{flex:1;min-width:0;height:40px;padding:0 10px;border-radius:9px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#fff;font-size:16px}
#lcPanel form button{height:40px;padding:0 16px;border-radius:9px;border:0;background:#e8742a;color:#fff;font-weight:700;cursor:pointer}
#lcPanel form button:disabled{opacity:.5}
#lcPanel .note{font-size:11px;opacity:.6;margin:0}
#lcPanel .err{font-size:12px;color:#ff9b8a;margin:0;min-height:0}
@media (max-width:600px){#lcBtn{left:0;bottom:auto;top:56%;height:52px;width:34px;padding:0;justify-content:center;gap:0;border-radius:0 14px 14px 0;border-left:0}#lcBtn>span:not(.lcn){display:none}#lcBtn .lcn{position:absolute;top:-6px;right:-6px}#lcPanel{left:0;right:0;bottom:0;width:auto;max-width:none;height:min(72dvh,560px);border-radius:16px 16px 0 0;border-bottom:0}}
@media (prefers-reduced-motion:no-preference){#lcPanel.on{animation:lcUp .18s ease-out}@keyframes lcUp{from{transform:translateY(14px);opacity:0}to{transform:none;opacity:1}}}
`;
  document.head.appendChild(css);
  const btn = document.createElement('button');
  btn.id = 'lcBtn'; btn.type = 'button'; btn.setAttribute('aria-label', 'Open live chat');
  btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.7 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg><span class="lcl">Lobby chat</span><span class="lcdot" title="live"></span><span class="lcn" hidden></span>';
  const panel = document.createElement('div');
  panel.id = 'lcPanel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Live chat');
  panel.innerHTML = `<header><b id="lcT">Live chat</b><small id="lcWho"></small><button type="button" id="lcX" aria-label="Close chat">×</button></header>
<div id="lcList" aria-live="polite"></div>
<form id="lcForm" autocomplete="off"><p class="err" id="lcErr"></p>
<div class="row" id="lcNickRow"><input id="lcNick" maxlength="20" placeholder="Pick a nickname" aria-label="Nickname"></div>
<div class="row"><input id="lcText" maxlength="300" placeholder="Say something…" aria-label="Message" enterkeyhint="send"><button id="lcSend" type="submit">Send</button></div>
<p class="note">Open to everyone. Be decent: messages can be removed.</p></form>`;
  document.body.appendChild(btn); document.body.appendChild(panel);
  const $ = s => panel.querySelector(s);
  const list = $('#lcList'), err = $('#lcErr'), nick = $('#lcNick'), text = $('#lcText');
  nick.value = lsGet(NICK);

  const ago = t => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 60 ? 'now' : s < 3600 ? Math.floor(s / 60) + 'm' : s < 86400 ? Math.floor(s / 3600) + 'h' : Math.floor(s / 86400) + 'd'; };
  function paint(stick) {
    const near = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
    list.innerHTML = msgs.length ? msgs.map(m => `<div class="m${m.mine ? ' me' : ''}"><b>${esc(m.name)}</b>${m.guest ? '<i>guest</i>' : ''}${esc(m.text)}<time>${ago(m.at)}</time>${admin ? `<button type="button" data-rm="${m.id}">remove</button>` : ''}</div>`).join('') : '<div class="empty">No messages yet. Say hi.</div>';
    if (stick || near) list.scrollTop = list.scrollHeight;
  }
  function title() { $('#lcT').textContent = label + ' chat'; btn.querySelector('.lcl').textContent = label + ' chat'; btn.setAttribute('aria-label', 'Open ' + label + ' chat'); }
  function chrome() {
    const named = !!(meName || (opts.me && opts.me()));
    $('#lcNickRow').style.display = named ? 'none' : '';
    $('#lcWho').textContent = named ? 'as ' + (meName || (opts.me && opts.me().displayName) || '') : '';
  }
  function badge() {
    const n = btn.querySelector('.lcn');
    n.hidden = open || unread < 1; n.textContent = unread > 9 ? '9+' : unread;
  }
  async function pull() {
    if (demo) { if (!msgs.length) { msgs = JSON.parse(lsGet(demoKey()) || 'null') || demoMsgs.slice(); } latest = msgs.length ? msgs[msgs.length - 1].id : 0; }
    else {
      try {
        const r = await fetch('/api/livechat?room=' + encodeURIComponent(room) + (latest && msgs.length ? '&after=' + latest : ''), { cache: 'no-store', credentials: 'same-origin' });
        if (!r.ok) throw new Error('bad');
        const d = await r.json(); fail = 0;
        admin = !!d.admin; meName = d.me;
        if (latest && msgs.length) { if (d.messages.length) msgs = msgs.concat(d.messages).slice(-200); }
        else msgs = d.messages;
        if (d.latest < latest) { msgs = d.messages; }   // a removal or a reset: reload the list
        latest = d.latest || latest;
      } catch (e) { fail++; }
    }
    const mine = m => m.mine;
    unread = msgs.filter(m => m.id > seen && !mine(m)).length;
    if (open) { seen = latest; lsSet(seenKey(), String(seen)); unread = 0; }
    badge(); if (open) { chrome(); paint(false); }
  }
  function schedule() {
    clearTimeout(timer);
    if (demo) return;
    const ms = document.hidden ? 60000 : open ? 3000 : 15000;
    timer = setTimeout(async () => { await pull(); schedule(); }, ms * (fail > 2 ? 3 : 1));
  }
  async function send(e) {
    e.preventDefault(); if (busy) return;
    const t = text.value.trim(); if (!t) return;
    const named = !!(meName || (opts.me && opts.me()));
    const n = nick.value.trim();
    if (!named && n.replace(/[^\p{L}\p{N}]/gu, '').length < 2) { err.textContent = 'Pick a nickname first (2+ letters).'; nick.focus(); return; }
    err.textContent = ''; busy = true; $('#lcSend').disabled = true;
    try {
      if (demo) {
        const id = (msgs.length ? msgs[msgs.length - 1].id : 0) + 1;
        msgs.push({ id, name: (opts.me && opts.me() && opts.me().displayName) || n, guest: !(opts.me && opts.me()), text: t, at: Date.now(), mine: true }); latest = id;
        lsSet(demoKey(), JSON.stringify(msgs.slice(-60).map(m => ({ ...m, mine: false }))));
      } else {
        const r = await fetch('/api/livechat', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ text: t, name: n, room }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || 'Could not send.');
        if (!named) lsSet(NICK, n);
        text.value = '';
        await pull(); paint(true); return;
      }
      text.value = ''; if (!named) lsSet(NICK, n);
      seen = latest; paint(true);
    } catch (x) { err.textContent = x.message || 'Could not send.'; }
    finally { busy = false; $('#lcSend').disabled = false; text.focus(); }
  }
  function show(v) {
    open = v; panel.classList.toggle('on', v); btn.style.display = v && innerWidth <= 600 ? 'none' : '';
    if (v) { chrome(); seen = latest; lsSet(seenKey(), String(seen)); unread = 0; paint(true); pull().then(() => paint(true)); setTimeout(() => (meName || (opts.me && opts.me()) ? text : nick.value ? text : nick).focus({ preventScroll: true }), 60); }
    badge(); schedule();
  }
  btn.onclick = () => show(!open);
  $('#lcX').onclick = () => show(false);
  $('#lcForm').addEventListener('submit', send);
  list.addEventListener('click', async e => {
    const id = e.target && e.target.getAttribute && e.target.getAttribute('data-rm'); if (!id) return;
    try { await fetch('/api/livechat/' + id + '/remove', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: '{}' }); msgs = msgs.filter(m => String(m.id) !== id); paint(false); } catch (x) { /* ignore */ }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && open) show(false); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { pull(); } schedule(); });
  pull().then(schedule);
  function setRoom(r, l) {   // each game has its own room: switching clears the view and loads that room's messages
    if (r === room) { if (l && l !== label) { label = l; title(); } return; }
    room = r; label = l || r; msgs = []; latest = 0; unread = 0; seen = +lsGet(seenKey()) || 0; fail = 0;
    if (open) show(false); title(); badge(); pull().then(schedule);
  }
  title();
  return { setRoom, room: () => room, open: () => show(true), close: () => show(false), refresh: () => { chrome(); return pull(); } };
}
