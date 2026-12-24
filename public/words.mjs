/* Word Hunt: a calm anagram game. A handful of letters sit at the bottom; build words from them and find every word hiding in the slots above.
   No timer, no lives. Self-contained: own DOM, own styles, own storage key. The scoring rules live in wordlogic.mjs, shared with the server. */
import { WL } from './wordlogic.mjs';

export function createWords({ onExit, getMe, demo: demoArg } = {}) {
  const demo = () => typeof demoArg === 'function' ? !!demoArg() : !!demoArg;
  const KEY = 'ryoft-words-v1';
  let root = null, open_ = false, bg = null, bgT = 0, bgRun = false;
  let st = { level: 6, done: {}, cur: {} };
  let seed = '', pz = null, order = [], pick = [], found = [], bonus = [], hinted = {}, busyMsg = 0, saveT = 0, celebrate = false;
  const $ = s => root.querySelector(s);
  const sfx = n => { try { window.RYO && window.RYO.sfx(n); } catch (e) { /* no sound */ } };
  const calm = () => { try { return !!(window.RYO && window.RYO.calm) || (matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = () => { try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && typeof o === 'object') st = { level: [5, 6, 7].includes(o.level) ? o.level : 6, done: o.done || {}, cur: o.cur || {} }; } catch (e) { /* fresh */ } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } };
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

  const CSS = `
#wordsc{position:fixed;inset:0;z-index:60;color:#eef4f2;font-family:Inter,system-ui,sans-serif;overflow:hidden;background:#0d1a1f}
#wordsc[hidden]{display:none}
#wordsc canvas#wBg{position:absolute;inset:0;width:100%;height:100%;display:block}
#wordsc .wWrap{position:relative;height:100%;display:flex;flex-direction:column;max-width:760px;margin:0 auto;padding:calc(10px + env(safe-area-inset-top,0px)) 14px calc(14px + env(safe-area-inset-bottom,0px))}
#wordsc .wTop{display:flex;align-items:center;gap:8px;padding-right:52px;flex-wrap:wrap}
#wordsc .wTop b{font:600 20px Cinzel,Georgia,serif;letter-spacing:.04em;margin-right:auto;color:#e9f6f1}
.wBtn{min-height:40px;padding:0 14px;border-radius:12px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.08);color:inherit;font-weight:600;font-size:14px;font-family:inherit;cursor:pointer;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
.wBtn:hover{background:rgba(255,255,255,.16)}.wBtn.go{background:rgba(120,210,190,.28);border-color:rgba(150,230,210,.55)}
.wBtn:disabled{opacity:.4;cursor:default}
#wordsc .wLv{display:flex;gap:4px}#wordsc .wLv .wBtn{min-width:40px;padding:0 10px}#wordsc .wLv .wBtn.on{background:rgba(150,230,210,.35);border-color:#9fe8d4}
#wordsc .wProg{display:flex;align-items:baseline;gap:10px;margin:12px 2px 6px;font-size:14px;opacity:.9;flex-wrap:wrap}
#wordsc .wProg b{font-size:22px;color:#bdf3e2}#wordsc .wProg .mut{opacity:.65}
#wordsc .wSlots{flex:1;min-height:0;overflow-y:auto;padding:6px 2px 10px;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;mask-image:linear-gradient(#000 calc(100% - 16px),transparent);-webkit-mask-image:linear-gradient(#000 calc(100% - 16px),transparent)}
#wordsc .wGrp{margin:0 0 12px}#wordsc .wGrp h4{margin:0 0 6px;font-weight:600;font-size:11px;font-family:inherit;letter-spacing:.14em;text-transform:uppercase;opacity:.55}
#wordsc .wRow{display:flex;flex-wrap:wrap;gap:8px 12px}
.wSlot{display:inline-flex;gap:3px;padding:4px;border-radius:10px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);transition:background .4s,border-color .4s}
.wSlot i{width:var(--cw,26px);height:var(--cw,26px);border-radius:7px;background:rgba(255,255,255,.12);display:grid;place-items:center;font:700 calc(var(--cw,26px)*.58) system-ui;font-style:normal;text-transform:uppercase;color:#eafff8}
.wSlot.hit{background:rgba(120,220,190,.16);border-color:rgba(150,240,210,.5)}.wSlot.hit i{background:rgba(150,240,210,.28)}
.wSlot.fresh{animation:wGlow 1.2s ease-out}
@keyframes wGlow{0%{box-shadow:0 0 0 0 rgba(160,255,225,.8);transform:scale(1.07)}100%{box-shadow:0 0 0 14px rgba(160,255,225,0);transform:scale(1)}}
.wSlot.hint i:first-child{color:rgba(255,255,255,.45)}
#wordsc .wBonus{margin:2px 2px 8px;font-size:12px;opacity:.85;display:flex;gap:6px;flex-wrap:wrap;align-items:center}
#wordsc .wBonus em{font-style:normal;padding:2px 8px;border-radius:9px;background:rgba(255,220,150,.16);border:1px solid rgba(255,220,150,.4);color:#ffe9b8;text-transform:uppercase;font-weight:600;letter-spacing:.04em}
#wordsc .wCur{display:flex;justify-content:center;gap:6px;min-height:56px;align-items:center;margin:2px 0 4px}
#wordsc .wCur i{width:48px;height:48px;border-radius:14px;display:grid;place-items:center;font:700 26px system-ui;font-style:normal;text-transform:uppercase;background:rgba(255,255,255,.15);border:1px solid rgba(255,255,255,.3);cursor:pointer;animation:wPop .16s ease-out}
@keyframes wPop{from{transform:scale(.7);opacity:.4}to{transform:none;opacity:1}}
#wordsc .wCur.shake{animation:wShake .35s}@keyframes wShake{20%{transform:translateX(-7px)}50%{transform:translateX(6px)}80%{transform:translateX(-3px)}}
#wordsc .wCur .ph{opacity:.5;font-size:14px;text-transform:none;font-weight:500;width:auto;height:auto;background:none;border:0;cursor:default;animation:none}
#wordsc .wMsg{min-height:22px;text-align:center;font-size:14px;margin:0 0 8px;color:#cfeee4}
#wordsc .wTiles{display:flex;justify-content:center;gap:10px;margin:2px 0 12px}
.wTile{width:var(--tw,60px);height:var(--tw,60px);border-radius:50%;border:1px solid rgba(255,255,255,.35);background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.32),rgba(255,255,255,.1));color:#fff;font:700 calc(var(--tw,60px)*.46) system-ui;text-transform:uppercase;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.3);transition:transform .15s,opacity .2s}
.wTile:active{transform:scale(.93)}.wTile.used{opacity:.22;pointer-events:none;transform:scale(.88)}
#wordsc .wBtns{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
#wordsc .wBtns .wBtn{flex:1 1 90px;max-width:150px}
#wordsc .wFoot{text-align:center;font-size:11px;opacity:.5;margin:8px 0 0}
#wordsc .wCard{position:absolute;inset:0;z-index:5;display:grid;place-items:center;background:rgba(5,14,18,.62);padding:20px}
#wordsc .wCard>div{max-width:420px;width:100%;max-height:88%;overflow:auto;border-radius:20px;padding:22px;background:rgba(18,38,44,.94);border:1px solid rgba(160,240,215,.35);text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.5)}
#wordsc .wCard h3{margin:0 0 8px;font:600 24px Cinzel,Georgia,serif;color:#cfffee}#wordsc .wCard p{margin:6px 0;opacity:.85}
#wordsc .wCard .wBtns{margin-top:14px}
#wordsc table{width:100%;border-collapse:collapse;text-align:left;font-size:14px;margin-top:8px}#wordsc td,#wordsc th{padding:5px 6px;border-bottom:1px solid rgba(255,255,255,.08)}#wordsc th{font-size:11px;letter-spacing:.1em;opacity:.55;text-transform:uppercase}
#wordsc tr.me td{color:#bdf3e2;font-weight:700}
@media (max-width:480px){#wordsc .wTop b{font-size:17px}#wordsc .wCur i{width:42px;height:42px;font-size:23px}}
`;

  function build() {
    const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
    root = document.createElement('div'); root.id = 'wordsc'; root.hidden = true;
    root.innerHTML = `<canvas id="wBg"></canvas><div class="wWrap">
<div class="wTop"><button class="wBtn" id="wBack">‹ Games</button><b>Word Hunt</b><span class="wLv" id="wLv"></span><button class="wBtn" id="wBoard">Board</button></div>
<div class="wProg" id="wProg"></div>
<div class="wSlots" id="wSlots"></div><div class="wBonus" id="wBonus"></div>
<div class="wCur" id="wCur"></div><p class="wMsg" id="wMsg" aria-live="polite"></p>
<div class="wTiles" id="wTiles"></div>
<div class="wBtns"><button class="wBtn" id="wShuf">Shuffle</button><button class="wBtn" id="wClr">Clear</button><button class="wBtn go" id="wGo">Enter</button><button class="wBtn" id="wHint">Hint</button><button class="wBtn" id="wNew">New puzzle</button></div>
<p class="wFoot">Tap letters or type. Words of 3 or more letters count, and rarer real words earn bonus points.</p></div>`;
    document.body.appendChild(root);
    $('#wBack').onclick = () => { stop(); onExit && onExit(); };
    $('#wLv').innerHTML = [5, 6, 7].map(n => `<button class="wBtn" data-lv="${n}" aria-label="${n} letters">${n}</button>`).join('');
    $('#wLv').onclick = e => { const b = e.target.closest('[data-lv]'); if (b) { st.level = +b.dataset.lv; save(); newPuzzle(false); } };
    $('#wShuf').onclick = reshuffle; $('#wClr').onclick = () => { pick = []; paintCur(); sfx('tap'); };
    $('#wGo').onclick = submit; $('#wHint').onclick = hint; $('#wNew').onclick = () => newPuzzle(true);
    $('#wBoard').onclick = showBoard;
    $('#wTiles').onclick = e => { const b = e.target.closest('[data-i]'); if (b) add(+b.dataset.i); };
    $('#wCur').onclick = e => { const b = e.target.closest('[data-p]'); if (b) { pick.splice(+b.dataset.p, 1); paintCur(); sfx('tap'); } };
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', () => { if (open_) sizeTiles(); });
    bg = $('#wBg');
  }

  function onKey(e) {
    if (!open_ || e.ctrlKey || e.metaKey || e.altKey || root.querySelector('.wCard')) return;
    if (/^[a-z]$/i.test(e.key)) { const l = e.key.toLowerCase(), i = order.findIndex(ix => pz.letters[ix] === l && !pick.includes(ix)); if (i >= 0) { add(order[i]); e.preventDefault(); } }
    else if (e.key === 'Backspace') { pick.pop(); paintCur(); e.preventDefault(); }
    else if (e.key === 'Enter') { submit(); e.preventDefault(); }
    else if (e.key === ' ') { reshuffle(); e.preventDefault(); }
    else if (e.key === 'Escape') { pick = []; paintCur(); }
  }

  /* ---------- puzzles ---------- */
  function newPuzzle(forceNext) {
    const pool = WL.SEEDS[st.level], fresh = pool.filter(s => !st.done[s]);
    let s = !forceNext && st.cur[st.level] && pool.includes(st.cur[st.level]) ? st.cur[st.level] : null;
    if (!s) { const from = fresh.length ? fresh : pool.filter(x => x !== seed); s = from[(Math.random() * from.length) | 0]; }
    setPuzzle(s);
  }
  function setPuzzle(s) {
    seed = s; pz = WL.puzzle(s); st.cur[st.level] = s;
    const d = st.done[s]; found = d ? d.found.filter(w => pz.targets.includes(w)) : []; bonus = d ? d.found.filter(w => !pz.targets.includes(w) && pz.bonus.has(w)) : [];
    hinted = {}; pick = []; order = shuffle(pz.letters.map((_, i) => i));
    if (order.join() === pz.letters.map((_, i) => i).join() && order.length > 1) order.reverse();
    celebrate = false; save(); paintAll(); say('');
  }
  function reshuffle() {
    const before = order.join(); let n = 0; do { shuffle(order); } while (order.join() === before && order.length > 1 && ++n < 6);
    paintTiles(); sfx('magic');
  }

  /* ---------- play ---------- */
  function add(i) { if (pick.includes(i)) return; pick.push(i); paintCur(); sfx('tap'); }
  const curWord = () => pick.map(i => pz.letters[i]).join('');
  function say(t) { $('#wMsg').textContent = t; clearTimeout(busyMsg); if (t) busyMsg = setTimeout(() => { const m = $('#wMsg'); if (m) m.textContent = ''; }, 2600); }
  function wrong(t) { const c = $('#wCur'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); say(t); sfx('pop'); }
  function submit() {
    const w = curWord(); if (!w) return;
    if (w.length < 3) return wrong('Words need at least 3 letters.');
    if (found.includes(w) || bonus.includes(w)) { pick = []; paintCur(); return wrong('Already found that one.'); }
    if (pz.targets.includes(w)) {
      found.push(w); pick = []; sfx('good');
      say(`${w.toUpperCase()}  +${WL.pts(w)}`); persist(w); paintAll(w);
      if (found.length === pz.targets.length) finish();
    } else if (pz.bonus.has(w)) {
      bonus.push(w); pick = []; sfx('coin'); say(`Bonus word! ${w.toUpperCase()}  +${WL.bpts(w)}`); persist(); paintAll();
    } else wrong(w.length > 2 ? 'Not a word we know. Try another.' : 'Not a word we know.');
  }
  function hint() {
    const left = pz.targets.filter(w => !found.includes(w) && !hinted[w]);
    if (!left.length) return say('No more hints. Every word has its first letter showing.');
    const w = left[(Math.random() * left.length) | 0]; hinted[w] = 1; sfx('magic'); say(`One starts with “${w[0].toUpperCase()}” and has ${w.length} letters.`); paintSlots();
  }
  function persist() {
    st.done[seed] = { found: found.concat(bonus), complete: found.length === pz.targets.length }; save();
    clearTimeout(saveT); saveT = setTimeout(post, 800);
  }
  async function post() {
    if (demo() || !getMe || !getMe()) return;
    try {
      const r = await fetch('/api/words/play', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ seed, found: found.concat(bonus) }) });
      void r;
    } catch (e) { /* offline: it will go up with the next word */ }
  }
  function finish() {
    celebrate = true; sfx('win');
    const sc = WL.score(seed, found.concat(bonus));
    const c = document.createElement('div'); c.className = 'wCard';
    c.innerHTML = `<div><h3>Every word found</h3><p>${pz.targets.length} words from <b style="text-transform:uppercase;letter-spacing:.2em">${esc(seed)}</b>${bonus.length ? ` and ${bonus.length} bonus` : ''}.</p><p style="font-size:30px;margin:10px 0;color:#bdf3e2"><b>${sc.points}</b> <span style="font-size:14px;opacity:.7">points, with a 100 point finish</span></p>${getMe && getMe() || demo() ? '' : '<p style="font-size:13px">Log in from the Survivor side to put your score on the board.</p>'}<div class="wBtns"><button class="wBtn go" id="wNext">Next puzzle</button><button class="wBtn" id="wStay">Keep looking</button></div></div>`;
    root.querySelector('.wWrap').appendChild(c);
    c.querySelector('#wNext').onclick = () => { c.remove(); newPuzzle(true); };
    c.querySelector('#wStay').onclick = () => c.remove();
  }
  async function showBoard() {
    const c = document.createElement('div'); c.className = 'wCard';
    c.innerHTML = '<div><h3>Leaderboard</h3><p>Loading…</p><div class="wBtns"><button class="wBtn" id="wClose">Close</button></div></div>';
    root.querySelector('.wWrap').appendChild(c); c.onclick = e => { if (e.target === c || e.target.id === 'wClose') c.remove(); };
    const box = c.firstChild;
    if (demo()) { box.querySelector('p').textContent = 'The shared leaderboard runs on the live site. Your own progress is saved on this device.'; return; }
    try {
      const r = await fetch('/api/words', { cache: 'no-store', credentials: 'same-origin' }), d = await r.json();
      const rows = d.board.map((x, i) => `<tr class="${getMe && getMe() && x.name === getMe().displayName ? 'me' : ''}"><td>${i + 1}</td><td>${esc(x.name)}</td><td>${x.puzzles}</td><td>${x.pts}</td></tr>`).join('');
      box.querySelector('p').outerHTML = `${d.board.length ? `<table><tr><th>#</th><th>Player</th><th>Puzzles</th><th>Points</th></tr>${rows}</table>` : '<p>Nobody is on the board yet. Be first.</p>'}${d.mine ? `<p>You: #${d.mine.rank} with ${d.mine.pts} points across ${d.mine.puzzles} puzzles.</p>` : getMe && getMe() ? '<p>Find a word and you will appear here.</p>' : '<p style="font-size:13px">Log in from the Survivor side to put your score on the board.</p>'}<p style="font-size:12px;opacity:.6">Points add up across puzzles. Each puzzle counts once, at your best.</p>`;
    } catch (e) { box.querySelector('p').textContent = 'Could not load the board right now.'; }
  }

  /* ---------- drawing ---------- */
  const total = () => WL.score(seed, found.concat(bonus)).points - (found.length === pz.targets.length ? 100 : 0);
  function paintAll(fresh) { paintLv(); paintProg(); paintSlots(fresh); paintBonus(); paintCur(); paintTiles(); }
  function paintLv() { root.querySelectorAll('[data-lv]').forEach(b => b.classList.toggle('on', +b.dataset.lv === st.level)); }
  function paintProg() {
    const solved = Object.values(st.done).filter(d => d.complete).length;
    $('#wProg').innerHTML = `<b>${found.length} / ${pz.targets.length}</b><span>words found</span><span class="mut">${total()} pts</span><span class="mut" style="margin-left:auto">${solved} puzzle${solved === 1 ? '' : 's'} finished</span>`;
  }
  function paintSlots(fresh) {
    const by = {}; pz.targets.forEach(w => (by[w.length] = by[w.length] || []).push(w));
    const cw = Math.max(20, Math.min(30, Math.floor((Math.min(innerWidth, 760) - 56) / 9)));
    $('#wSlots').style.setProperty('--cw', cw + 'px');
    $('#wSlots').innerHTML = Object.keys(by).sort((a, b) => a - b).map(L => `<div class="wGrp"><h4>${L} letters · ${by[L].filter(w => found.includes(w)).length}/${by[L].length}</h4><div class="wRow">${by[L].map(w => {
      const hit = found.includes(w), h = !hit && hinted[w];
      return `<span class="wSlot${hit ? ' hit' : ''}${h ? ' hint' : ''}${hit && w === fresh ? ' fresh' : ''}" aria-label="${hit ? w : L + ' letter word'}">${w.split('').map((ch, i) => `<i>${hit || (h && i === 0) ? ch : ''}</i>`).join('')}</span>`;
    }).join('')}</div></div>`).join('');
  }
  function paintBonus() { $('#wBonus').innerHTML = bonus.length ? `<span style="opacity:.6">Bonus:</span>${bonus.map(w => `<em>${w}</em>`).join('')}` : ''; }
  function paintCur() {
    const w = curWord();
    $('#wCur').innerHTML = w ? pick.map((ix, p) => `<i data-p="${p}">${pz.letters[ix]}</i>`).join('') : '<i class="ph">Tap letters to build a word</i>';
    $('#wGo').disabled = w.length < 3; paintTiles(true);
  }
  function sizeTiles() { const n = pz.letters.length, tw = Math.max(40, Math.min(64, Math.floor((Math.min(innerWidth, 760) - 28 - (n - 1) * 10) / n))); $('#wTiles').style.setProperty('--tw', tw + 'px'); }
  function paintTiles(soft) {
    sizeTiles(); const t = $('#wTiles');
    if (soft) { t.querySelectorAll('[data-i]').forEach(b => b.classList.toggle('used', pick.includes(+b.dataset.i))); return; }
    t.innerHTML = order.map(i => `<button class="wTile${pick.includes(i) ? ' used' : ''}" data-i="${i}" aria-label="letter ${pz.letters[i]}">${pz.letters[i]}</button>`).join('');
  }

  /* ---------- a quiet, drifting background ---------- */
  function bgStart() {
    if (bgRun || !bg) return; bgRun = true;
    const g = bg.getContext('2d'); let W = 0, H = 0, t0 = performance.now(), last = 0;
    const blobs = [0, 1, 2, 3].map(i => ({ ph: i * 1.7, sp: 0.016 + i * 0.006, hue: [172, 205, 262, 150][i], r: 0.55 + i * 0.07 }));
    const motes = Array.from({ length: 36 }, () => ({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 1.8, v: 0.004 + Math.random() * 0.012, ph: Math.random() * 6.28 }));
    const fit = () => { const sc = 0.5; W = bg.width = Math.max(2, Math.floor(innerWidth * sc)); H = bg.height = Math.max(2, Math.floor(innerHeight * sc)); };
    fit(); window.addEventListener('resize', fit);
    const frame = ts => {
      if (!bgRun) return; bgT = requestAnimationFrame(frame);
      if (ts - last < 40) return; last = ts;
      const t = calm() ? 0 : (ts - t0) / 1000, drift = t * 0.35;
      g.globalCompositeOperation = 'source-over'; g.fillStyle = `hsl(${196 + Math.sin(t * 0.02) * 14},48%,9%)`; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      blobs.forEach(b => {
        const x = (0.5 + Math.sin(t * b.sp + b.ph) * 0.38) * W, y = (0.5 + Math.cos(t * b.sp * 0.8 + b.ph * 1.3) * 0.36) * H, r = Math.max(W, H) * b.r * 0.62, h = b.hue + Math.sin(t * 0.03 + b.ph) * 16;
        const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `hsla(${h},55%,34%,.5)`); gr.addColorStop(1, `hsla(${h},55%,20%,0)`);
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
      });
      motes.forEach(m => {
        const y = ((m.y - drift * m.v * 6) % 1 + 1) % 1, x = m.x + Math.sin(t * 0.3 + m.ph) * 0.012, a = 0.25 + 0.25 * Math.sin(t * 0.8 + m.ph);
        g.fillStyle = `rgba(200,255,235,${a})`; g.beginPath(); g.arc(x * W, y * H, m.s, 0, 6.283); g.fill();
      });
      if (calm() && ts - t0 > 400) { bgRun = false; cancelAnimationFrame(bgT); }   // reduced motion: one still frame is enough
    };
    bgT = requestAnimationFrame(frame);
  }
  function bgStop() { bgRun = false; cancelAnimationFrame(bgT); }
  document.addEventListener('visibilitychange', () => { if (!open_) return; if (document.hidden) bgStop(); else bgStart(); });

  function open() { if (!root) { build(); load(); } else load(); root.hidden = false; open_ = true; document.body.classList.add('wdOn'); newPuzzle(false); bgStart(); }
  function stop() { open_ = false; bgStop(); if (root) { root.hidden = true; root.querySelectorAll('.wCard').forEach(c => c.remove()); } document.body.classList.remove('wdOn'); }
  return { open, stop };
}
