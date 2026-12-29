/* Word Hunt: a calm anagram game. A handful of letters sit at the bottom; build words from them and find every word hiding in the slots above.
   No timer, no lives. Self-contained: own DOM, own styles, own storage key. The scoring rules live in wordlogic.mjs, shared with the server. */
import { WL } from './wordlogic.mjs';

export function createWords({ onExit, getMe, demo: demoArg } = {}) {
  const demo = () => typeof demoArg === 'function' ? !!demoArg() : !!demoArg;
  const KEY = 'ryoft-words-v1';
  let root = null, open_ = false, bg = null, bgT = 0, bgRun = false;
  let st = { lv: 0, done: {}, reveals: 0, day: '', today: 0, streak: 0, last: '', pts: 0, pat: 0, dw: 0, d3: 0, paid: {} };
  let dragging = false, moved = false, autoT = 0, seed = '', pz = null, order = [], pick = [], found = [], bonus = [], rev = {}, busyMsg = 0, saveT = 0, celebrate = false;
  const $ = s => root.querySelector(s);
  const sfx = n => { try { window.RYO && window.RYO.sfx(n); } catch (e) { /* no sound */ } };
  const calm = () => { try { return !!(window.RYO && window.RYO.calm) || (matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = () => { try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && typeof o === 'object') st = { lv: Math.max(0, +o.lv || 0), done: o.done || {}, reveals: Math.max(0, Math.min(99, +o.reveals || 0)), day: String(o.day || ''), today: Math.max(0, +o.today || 0), streak: Math.max(0, +o.streak || 0), last: String(o.last || ''), pts: Math.max(0, Math.min(999999, +o.pts || 0)), pat: Math.max(0, +o.pat || 0), dw: Math.max(0, +o.dw || 0), d3: Math.max(0, +o.d3 || 0), paid: (o.paid && typeof o.paid === 'object') ? o.paid : {} }; } catch (e) { /* fresh */ } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } };
  const dayKey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const GOAL = 3;
  function rollDay() { const k = dayKey(); if (st.day !== k) { st.day = k; st.today = 0; st.dw = 0; st.d3 = 0; st.paid = {}; } const y = dayKey(new Date(Date.now() - 864e5)); if (st.last && st.last !== k && st.last !== y) st.streak = 0; }
  function countClear() { rollDay(); st.today++; if (st.last !== st.day) { st.streak = (st.last === dayKey(new Date(Date.now() - 864e5)) ? st.streak : 0) + 1; st.last = st.day; } save(); paintDaily(); }
  const COST = 20;
  const TASKS = [['clear', 'Clear 3 levels', () => st.today, 3, 15], ['words', 'Find 20 words', () => st.dw, 20, 10], ['star3', 'Get 3 stars on a level', () => st.d3, 1, 10]];
  function earn(n, why) { st.pts = Math.min(999999, st.pts + n); st.pat = Date.now(); save(); syncState(); paintDaily(); paintBtns(); if (why) say(`+${n} points  ${why}`); }
  function checkTasks() { rollDay(); TASKS.forEach(([k, name, cur, goal, pay]) => { if (!st.paid[k] && cur() >= goal) { st.paid[k] = 1; earn(pay, `Daily task done: ${name}`); sfx('coin'); } }); }
  function showTasks() {
    root.querySelectorAll('.wCard').forEach(c => c.remove()); rollDay();
    const c = document.createElement('div'); c.className = 'wCard';
    c.innerHTML = `<div><h3>⭐ ${st.pts} points</h3><p style="font-size:13px;opacity:.75;margin:0 0 8px">Earned automatically. Spend ${COST} on a letter when you are stuck.</p>${TASKS.map(([k, name, cur, goal, pay]) => `<p style="display:flex;justify-content:space-between;gap:10px;margin:6px 0;text-align:left"><span>${st.paid[k] ? '✓' : '◎'} ${name}</span><span style="opacity:.8">${Math.min(cur(), goal)}/${goal} · +${pay}</span></p>`).join('')}<p style="font-size:12px;opacity:.6;margin:8px 0 0">Each level cleared pays 10 per star. Tasks reset every day. 🔥 ${st.streak} day streak.</p><div class="wBtns"><button class="wBtn go" id="wTk">Close</button></div></div>`;
    root.querySelector('.wWrap').appendChild(c); c.querySelector('#wTk').onclick = () => c.remove();
  }
  function paintDaily() { const e = $('#wDaily'); if (!e) return; rollDay(); const t = Math.min(st.today, GOAL); e.innerHTML = `<span title="Points: tap for daily tasks">⭐ ${st.pts}</span><span title="Days in a row">🔥 ${st.streak}</span><span class="${t >= GOAL ? 'ok' : ''}" title="Levels cleared today">${t >= GOAL ? '✓' : '◎'} ${t}/${GOAL} today</span>`; e.onclick = showTasks; }
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

  /* ---------- the trail: one long path of puzzles that gets gently harder ---------- */
  const CHAPTERS = ['Meadow', 'Lakeside', 'Pine Forest', 'Hill Country', 'Desert Dusk', 'Misty Coast', 'Night Garden', 'Highlands', 'Rainforest', 'Moonlit Sea', 'Aurora', 'Starfield', 'Orchard', 'Glacier', 'Canyon', 'Harbor', 'Bamboo Grove', 'Lantern Town', 'Summit', 'Dawn'];
  const LEVELS = (() => {
    const pools = {}; [5, 6, 7].forEach(L => { pools[L] = WL.SEEDS[L].map(sd => [sd, WL.puzzle(sd).targets.length]).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map(x => x[0]); });
    const out = []; let i = 0;
    while (pools[5].length + pools[6].length + pools[7].length) {
      const pat = i < 8 ? [5] : i < 30 ? [5, 5, 6] : i < 70 ? [5, 6, 6] : i < 150 ? [6, 6, 7] : [6, 7, 7];
      let L = pat[i % pat.length]; if (!pools[L].length) L = [5, 6, 7].filter(x => pools[x].length).sort((a, b) => Math.abs(a - L) - Math.abs(b - L))[0];
      out.push(pools[L].shift()); i++;
    }
    return out;
  })();
  const starsFor = (n, T) => n >= T ? 3 : n >= Math.ceil(T * 0.75) ? 2 : n >= Math.ceil(T * 0.5) ? 1 : 0;
  const starsOf = sd => { const d = st.done[sd]; return d ? (d.stars != null ? d.stars : d.complete ? 3 : 0) : 0; };
  const reach = () => { const i = LEVELS.findIndex(sd => starsOf(sd) < 1); return i < 0 ? LEVELS.length - 1 : i; };   // the furthest level you can play
  const lvIdx = () => Math.max(0, LEVELS.indexOf(seed));
  const STAR = n => '★'.repeat(n) + '☆'.repeat(3 - n);
  let hueShift = 0;

  const CSS = `
#wordsc{position:fixed;inset:0;z-index:60;color:#eef4f2;font-family:Inter,system-ui,sans-serif;overflow:hidden;background:#0d1a1f}
#wordsc[hidden]{display:none}
#wordsc canvas#wBg{position:absolute;inset:0;width:100%;height:100%;display:block}
#wordsc .wWrap{position:relative;height:100%;display:flex;flex-direction:column;max-width:760px;margin:0 auto;padding:calc(10px + env(safe-area-inset-top,0px)) 14px calc(14px + env(safe-area-inset-bottom,0px))}
#wordsc .wTop{display:flex;align-items:center;gap:6px;padding-right:52px;flex-wrap:wrap}
#wordsc .wTop b{font:600 20px Cinzel,Georgia,serif;letter-spacing:.04em;margin-right:auto;color:#e9f6f1}
.wBtn{min-height:40px;padding:0 14px;border-radius:12px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.08);color:inherit;font-weight:600;font-size:14px;font-family:inherit;cursor:pointer;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
.wBtn:hover{background:rgba(255,255,255,.16)}.wBtn.go{background:rgba(120,210,190,.28);border-color:rgba(150,230,210,.55)}
.wBtn:disabled{opacity:.4;cursor:default}
#wordsc .wLv{display:flex;gap:4px}#wordsc .wLv .wBtn{min-width:40px;padding:0 10px}#wordsc .wLv .wBtn.on{background:rgba(150,230,210,.35);border-color:#9fe8d4}
#wordsc .wMapV{position:absolute;inset:0;z-index:6;background:#07151a;display:flex;flex-direction:column;padding:calc(10px + env(safe-area-inset-top,0px)) 0 0}
#wordsc .wMapV header{display:flex;align-items:center;gap:10px;max-width:760px;width:100%;margin:0 auto;padding:0 58px 8px 14px;box-sizing:border-box}#wordsc .wMapV header b{flex:1;font:600 20px Cinzel,Georgia,serif;color:#e9f6f1}
#wordsc .wMapV .wScroll{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}
#wordsc .wTrail{position:relative;max-width:760px;margin:0 auto}#wordsc .wTrail svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
#wordsc .wNode{position:absolute;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;border:2px solid rgba(255,255,255,.28);background:rgba(255,255,255,.1);color:#fff;font:700 17px system-ui;display:grid;place-items:center;cursor:pointer;padding:0}
#wordsc .wNode small{position:absolute;bottom:-17px;left:50%;transform:translateX(-50%);font-size:11px;letter-spacing:1px;color:#ffe3a1;white-space:nowrap}
#wordsc .wNode.done{background:rgba(120,220,190,.3);border-color:#9fe8d4}
#wordsc .wNode.cur{background:rgba(255,214,140,.4);border-color:#ffd88f;animation:wBreath 2.6s ease-in-out infinite}
#wordsc .wNode.lock{opacity:.35;cursor:default}
@keyframes wBreath{50%{box-shadow:0 0 0 12px rgba(255,214,140,0);transform:scale(1.08)}0%{box-shadow:0 0 0 0 rgba(255,214,140,.55)}}
#wordsc .wChap{position:absolute;left:0;right:0;text-align:center;font:600 12px Cinzel,Georgia,serif;letter-spacing:.2em;text-transform:uppercase;color:rgba(190,240,225,.55);margin-top:-52px}
#wordsc .wStars{color:#ffe3a1;letter-spacing:2px;font-size:16px}
#wordsc .wProg{display:flex;align-items:baseline;gap:10px;margin:6px 2px 2px;font-size:14px;opacity:.9;flex-wrap:wrap}
#wordsc .wProg b{font-size:22px;color:#bdf3e2}#wordsc .wProg .mut{opacity:.65}
#wordsc .wSlots{flex:1;min-height:0;overflow-y:auto;padding:6px 2px 10px;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;mask-image:linear-gradient(#000 calc(100% - 16px),transparent);-webkit-mask-image:linear-gradient(#000 calc(100% - 16px),transparent)}
#wordsc .wSlots.tight .wGrp h4{min-width:34px;font-size:9px;letter-spacing:.04em}#wordsc .wSlots.tight .wRow{gap:3px 5px}#wordsc .wSlots.tight .wGrp{margin:0 0 3px}
#wordsc button.wSlot{font:inherit;color:inherit;cursor:pointer}
#wordsc .wSlot.wFull{border-color:rgba(255,214,140,.55)}#wordsc .wSlot.wFull.hit{background:rgba(255,214,140,.16)}
#wordsc button:focus-visible{outline:2px solid #bdf3e2;outline-offset:2px}
#wordsc .wGrp{margin:0 0 6px}#wordsc .wGrp h4{margin:0;min-width:58px;align-self:center;line-height:1.35;font-weight:600;font-size:11px;font-family:inherit;letter-spacing:.14em;text-transform:uppercase;opacity:.55}
#wordsc .wRow{display:flex;flex-wrap:wrap;gap:5px 8px}
.wSlot{display:inline-flex;gap:calc(var(--cw,26px)*.1);padding:calc(var(--cw,26px)*.14);border-radius:10px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);transition:background .4s,border-color .4s}
.wSlot i{width:var(--cw,26px);height:var(--cw,26px);border-radius:7px;background:rgba(255,255,255,.12);display:grid;place-items:center;font:700 calc(var(--cw,26px)*.58) system-ui;font-style:normal;text-transform:uppercase;color:#eafff8}
.wSlot.hit{background:rgba(120,220,190,.16);border-color:rgba(150,240,210,.5)}.wSlot.hit i{background:rgba(150,240,210,.28)}
.wSlot.fresh{animation:wGlow 1.2s ease-out}
@keyframes wGlow{0%{box-shadow:0 0 0 0 rgba(160,255,225,.8);transform:scale(1.07)}100%{box-shadow:0 0 0 14px rgba(160,255,225,0);transform:scale(1)}}
.wSlot i.rv{color:rgba(255,255,255,.5)}
#wordsc .wBonus{margin:2px 2px 8px;font-size:12px;opacity:.85;display:flex;gap:6px;flex-wrap:wrap;align-items:center}
#wordsc .wBonus em{font-style:normal;padding:2px 8px;border-radius:9px;background:rgba(255,220,150,.16);border:1px solid rgba(255,220,150,.4);color:#ffe9b8;text-transform:uppercase;font-weight:600;letter-spacing:.04em}
#wordsc .wCur{display:flex;justify-content:center;gap:6px;min-height:46px;align-items:center;margin:2px 0 4px}
#wordsc .wCur i{width:40px;height:40px;border-radius:14px;display:grid;place-items:center;font:700 26px system-ui;font-style:normal;text-transform:uppercase;background:rgba(255,255,255,.15);border:1px solid rgba(255,255,255,.3);cursor:pointer;animation:wPop .16s ease-out}
@keyframes wPop{from{transform:scale(.7);opacity:.4}to{transform:none;opacity:1}}
#wordsc .wCur.shake{animation:wShake .35s}@keyframes wShake{20%{transform:translateX(-7px)}50%{transform:translateX(6px)}80%{transform:translateX(-3px)}}
#wordsc .wCur .ph{opacity:.5;font-size:14px;text-transform:none;font-weight:500;width:auto;height:auto;background:none;border:0;cursor:default;animation:none}
#wordsc .wMsg{min-height:18px;text-align:center;font-size:13px;margin:0 0 4px;color:#cfeee4}
#wordsc .wTiles{position:relative;touch-action:none;user-select:none;-webkit-user-select:none;width:var(--ww,250px);height:var(--ww,250px);margin:0 auto 8px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.1),rgba(255,255,255,.03));border:1px solid rgba(255,255,255,.12)}
.wLine{position:absolute;left:0;top:0;pointer-events:none;z-index:0}
.wTile{transition:left .5s cubic-bezier(.3,.7,.2,1),top .5s cubic-bezier(.3,.7,.2,1),transform .15s,opacity .2s;position:absolute;z-index:1;-webkit-touch-callout:none;width:var(--tw,60px);height:var(--tw,60px);border-radius:50%;border:1px solid rgba(255,255,255,.35);background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.32),rgba(255,255,255,.1));color:#fff;font:700 calc(var(--tw,60px)*.46) system-ui;text-transform:uppercase;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.3)}
.wTile:active{transform:scale(.93)}.wTile.used{opacity:.22;pointer-events:none;transform:scale(.88)}
#wordsc .wBtns{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
#wordsc .wBtns .wBtn{flex:1 1 64px;max-width:150px;min-height:38px;padding:0 8px;font-size:13px}
#wordsc .wFoot{text-align:center;font-size:11px;opacity:.5;margin:8px 0 0}
#wordsc .wCard{position:absolute;inset:0;z-index:5;display:grid;place-items:center;background:rgba(5,14,18,.62);padding:20px}
#wordsc .wCard>div{max-width:420px;width:100%;max-height:88%;overflow:auto;border-radius:20px;padding:22px;background:rgba(18,38,44,.94);border:1px solid rgba(160,240,215,.35);text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.5)}
#wordsc .wCard h3{margin:0 0 8px;font:600 24px Cinzel,Georgia,serif;color:#cfffee}#wordsc .wCard p{margin:6px 0;opacity:.85}
#wordsc .wCard .wBtns{margin-top:14px}
#wordsc table{width:100%;border-collapse:collapse;text-align:left;font-size:14px;margin-top:8px}#wordsc td,#wordsc th{padding:5px 6px;border-bottom:1px solid rgba(255,255,255,.08)}#wordsc th{font-size:11px;letter-spacing:.1em;opacity:.55;text-transform:uppercase}
#wordsc tr.me td{color:#bdf3e2;font-weight:700}
@media (max-height:900px){#wordsc .wFoot{display:none}}
@media (max-width:480px){#wordsc .wTop .wBtn{padding:0 10px;font-size:13px}#wordsc .wTop b{font-size:16px;white-space:nowrap}#wordsc .wCur i{width:42px;height:42px;font-size:23px}}
`;

  function build() {
    const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
    root = document.createElement('div'); root.id = 'wordsc'; root.hidden = true;
    root.innerHTML = `<canvas id="wBg"></canvas><div class="wWrap">
<div class="wTop"><button class="wBtn" id="wBack">‹ Games</button><b id="wLvT">Level 1</b><button class="wBtn" id="wMap">Map</button><button class="wBtn" id="wBoard">Board</button></div>
<div class="wDaily" id="wDaily"></div><div class="wProg" id="wProg"></div>
<div class="wSlots" id="wSlots"></div><div class="wBonus" id="wBonus"></div>
<div class="wCur" id="wCur"></div><p class="wMsg" id="wMsg" aria-live="polite"></p>
<div class="wTiles" id="wTiles"></div>
<div class="wBtns"><button class="wBtn" id="wShuf">Shuffle</button><button class="wBtn" id="wClr">Clear</button><button class="wBtn go" id="wGo">Enter</button><button class="wBtn" id="wHint">Hint</button><button class="wBtn" id="wRev" hidden>Reveal</button><button class="wBtn go" id="wNext" hidden>Next level ›</button></div>
<p class="wFoot">Swipe across the letters, or tap them. A real word of 3 or more letters registers by itself. Rarer words earn bonus points.</p></div>`;
    document.body.appendChild(root);
    paintDaily(); $('#wBack').onclick = () => { stop(); onExit && onExit(); };
    $('#wShuf').onclick = reshuffle; $('#wClr').onclick = () => { pick = []; paintCur(); sfx('tap'); };
    $('#wGo').onclick = submit; $('#wHint').onclick = hint; $('#wRev').onclick = revealLetter; $('#wNext').onclick = () => goLevel(lvIdx() + 1); $('#wMap').onclick = showMap;
    $('#wBoard').onclick = showBoard;
    $('#wSlots').onclick = e => { const b = e.target.closest('[data-w]'); if (b) define(b.dataset.w); };
    $('#wSlots').setAttribute('role', 'group'); $('#wSlots').setAttribute('aria-label', 'Words to find');
    $('#wTiles').onclick = e => { const b = e.target.closest('[data-i]'); if (b && e.detail === 0) add(+b.dataset.i); };   // keyboard activation; touch and mouse use the swipe handlers below
    const tiles = $('#wTiles');
    const hit = e => {   // the nearest tile to the finger, within a generous radius
      let best = -1, bd = 1e9;
      tiles.querySelectorAll('[data-i]').forEach(b => { const q = b.getBoundingClientRect(), d = Math.hypot(e.clientX - (q.left + q.width / 2), e.clientY - (q.top + q.height / 2)); if (d < bd && d < q.width * 0.55) { bd = d; best = +b.dataset.i; } });
      return best;
    };
    tiles.addEventListener('pointerdown', e => {
      const i = hit(e); if (i < 0 || pick.includes(i)) return;
      dragging = true; moved = false; try { tiles.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
      e.preventDefault(); add(i); drawLine(e);
    });
    tiles.addEventListener('pointermove', e => {
      if (!dragging) return; const i = hit(e);
      if (i >= 0) {
        if (pick.length > 1 && i === pick[pick.length - 2]) { pick.pop(); moved = true; paintCur(); sfx('tap'); }
        else if (!pick.includes(i)) { moved = true; add(i); }
      }
      drawLine(e);
    });
    const end = () => {
      if (!dragging) return; dragging = false; drawLine(null);
      if (!moved) { paintCur(); return; }   // a plain tap keeps its letter in place, as before
      const w = curWord();
      if (w.length >= 3 && !found.includes(w) && !bonus.includes(w) && (pz.targets.includes(w) || pz.bonus.has(w))) submit();
      else if (w.length >= 3) { if (found.includes(w) || bonus.includes(w)) say('Already found that one.'); else wrong('Not in our word list.'); pick = []; paintCur(); }
      else { pick = []; paintCur(); }
    };
    tiles.addEventListener('pointerup', end); tiles.addEventListener('pointercancel', end);
    $('#wCur').onclick = e => { const b = e.target.closest('[data-p]'); if (b) { pick.splice(+b.dataset.p, 1); paintCur(); sfx('tap'); } };
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', () => { if (open_) paintTiles(); });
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
  function setPuzzle(s) {
    seed = s; pz = WL.puzzle(s); st.lv = Math.max(0, LEVELS.indexOf(s)); hueShift = (Math.floor(st.lv / 20) * 24) % 360;
    const d = st.done[s]; found = d ? d.found.filter(w => pz.targets.includes(w)) : []; bonus = d ? d.found.filter(w => !pz.targets.includes(w) && pz.bonus.has(w)) : [];
    rev = {}; pick = []; order = shuffle(pz.letters.map((_, i) => i));
    if (order.join() === pz.letters.map((_, i) => i).join() && order.length > 1) order.reverse();
    celebrate = false; save(); paintAll(); say('');
  }
  function reshuffle() {
    const before = order.join(); let n = 0; do { shuffle(order); } while (order.join() === before && order.length > 1 && ++n < 6);
    const { ww, tw } = sizeTiles(), cnt = order.length;
    $('#wTiles').querySelectorAll('[data-i]').forEach(b => { const q = tilePos(order.indexOf(+b.dataset.i), cnt, ww, tw); b.style.left = q.x + 'px'; b.style.top = q.y + 'px'; });
    sfx('magic');
  }

  /* ---------- play ---------- */
  function add(i) { if (pick.includes(i)) return; pick.push(i); paintCur(); sfx('tap'); try { if (navigator.vibrate) navigator.vibrate(5); } catch (e) { /* not supported */ } }
  const curWord = () => pick.map(i => pz.letters[i]).join('');
  function say(t) { $('#wMsg').textContent = t; clearTimeout(busyMsg); if (t) busyMsg = setTimeout(() => { const m = $('#wMsg'); if (m) m.textContent = ''; }, 2600); }
  function wrong(t) { const c = $('#wCur'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); say(t); sfx('pop'); }
  function submit() {
    const w = curWord(); if (!w) return;
    if (w.length < 3) return wrong('Words need at least 3 letters.');
    if (found.includes(w) || bonus.includes(w)) { pick = []; paintCur(); return wrong('Already found that one.'); }
    if (pz.targets.includes(w)) {
      const before = starsFor(found.length, pz.targets.length);
      found.push(w); pick = []; sfx('good'); rollDay(); st.dw++; save();
      say(`${w.toUpperCase()}  +${WL.pts(w)}`); persist(w); paintAll(w);
      const now = starsFor(found.length, pz.targets.length);
      if (now > before) levelUp(before, now); else checkTasks();
    } else if (pz.bonus.has(w)) {
      bonus.push(w); pick = []; sfx('coin'); st.reveals = Math.min(99, st.reveals + 1); save(); syncState(); say(`Bonus word! ${w.toUpperCase()}  +${WL.bpts(w)}  and a free letter reveal saved for later`); persist(); paintAll();
    } else wrong(w.length > 2 ? 'Not in our word list. No harm done.' : 'Not a word we know.');
  }
  function hint() {   // free: shows the first letter of one hidden word
    const left = pz.targets.filter(w => !found.includes(w) && !rev[w]);
    if (!left.length) return say('Every hidden word already has a letter showing.');
    const w = left[(Math.random() * left.length) | 0]; rev[w] = [0]; sfx('magic'); say(`One starts with “${w[0].toUpperCase()}” and has ${w.length} letters.`); paintSlots();
  }
  function revealLetter() {   // a free reveal from a bonus word, or points when none are saved
    const pool = pz.targets.filter(w => !found.includes(w) && (rev[w] || []).length < w.length - 1);
    if (!pool.length) return say('Nothing left to reveal here.');
    const free = st.reveals > 0; if (!free && st.pts < COST) return say(`Not enough points yet. A letter costs ${COST}. Clear levels or daily tasks to earn more, or find a bonus word for a free one.`);
    const w = pool.filter(x => rev[x]).length ? pool.filter(x => rev[x])[(Math.random() * pool.filter(x => rev[x]).length) | 0] : pool[(Math.random() * pool.length) | 0];
    const have = rev[w] || [], open = [...w].map((_, i) => i).filter(i => !have.includes(i)), i = open[(Math.random() * open.length) | 0];
    rev[w] = have.concat(i); if (free) st.reveals--; else { st.pts -= COST; st.pat = Date.now(); }
    save(); syncState(); sfx('magic'); say(`Revealed a letter: ${w.length} letters, “${w[i].toUpperCase()}” is number ${i + 1}.`); paintSlots(); paintBtns(); paintDaily();
  }
  function paintBtns() { const r = $('#wRev'); r.hidden = false; r.textContent = st.reveals > 0 ? 'Letter ×' + st.reveals + ' free' : 'Letter · ' + COST + '⭐'; r.style.opacity = st.reveals > 0 || st.pts >= COST ? '' : '.55'; }
  let stT = 0;
  function syncState() { clearTimeout(stT); stT = setTimeout(async () => { if (demo() || !getMe || !getMe()) return; try { await fetch('/api/words/state', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ reveals: st.reveals, daily: { day: st.day, last: st.last, today: st.today, streak: st.streak, pts: st.pts, pat: st.pat, dw: st.dw, d3: st.d3, paid: st.paid } }) }); } catch (e) { /* later */ } }, 700); }
  async function pullProgress() {   // a signed-in player's trail follows them between devices
    if (demo() || !getMe || !getMe()) return;
    try {
      const r = await fetch('/api/words/progress', { cache: 'no-store', credentials: 'same-origin' }); if (!r.ok) return; const d = await r.json();
      const onServer = {};
      d.plays.forEach(pl => {
        onServer[pl.seed] = pl.found; if (!LEVELS.includes(pl.seed)) return;
        const t = WL.puzzle(pl.seed).targets, mine = st.done[pl.seed] ? st.done[pl.seed].found : [], u = [...new Set(mine.concat(pl.found))], n = u.filter(w => t.includes(w)).length;
        st.done[pl.seed] = { found: u, complete: n === t.length, stars: starsFor(n, t.length) };
      });
      st.reveals = Math.max(st.reveals, d.reveals || 0);
      if (d.daily) {   // keep the better streak; today's count only merges when it is the same day
        rollDay(); const o = d.daily;
        if (o.day === st.day) { st.today = Math.max(st.today, +o.today || 0); st.dw = Math.max(st.dw, +o.dw || 0); st.d3 = Math.max(st.d3, +o.d3 || 0); st.paid = Object.assign({}, o.paid || {}, st.paid); }
        if ((+o.pat || 0) > st.pat) { st.pts = Math.max(0, Math.min(999999, +o.pts || 0)); st.pat = +o.pat; }
        if ((o.last || '') > (st.last || '')) { st.last = o.last; st.streak = +o.streak || 0; } else if (o.last === st.last) st.streak = Math.max(st.streak, +o.streak || 0);
        rollDay(); paintDaily(); paintBtns();
      }
      save(); if (open_ && pz) { const dd = st.done[seed]; if (dd) { found = dd.found.filter(w => pz.targets.includes(w)); bonus = dd.found.filter(w => !pz.targets.includes(w) && pz.bonus.has(w)); } paintAll(); }
      let sent = 0;   // upload anything this device has that the server has not seen
      for (const sd of Object.keys(st.done)) {
        const mine = st.done[sd].found || [], have = onServer[sd] || []; if (!LEVELS.includes(sd) || !mine.some(w => !have.includes(w)) || sent >= 25) continue; sent++;
        try { await fetch('/api/words/play', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ seed: sd, found: mine }) }); } catch (e) { break; }
      }
      syncState();
    } catch (e) { /* offline: local progress is still saved */ }
  }
  function persist() {
    st.done[seed] = { found: found.concat(bonus), complete: found.length === pz.targets.length, stars: starsFor(found.length, pz.targets.length) }; save();
    clearTimeout(saveT); saveT = setTimeout(post, 800);
  }
  async function post() {
    if (demo() || !getMe || !getMe()) return;
    try {
      const r = await fetch('/api/words/play', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ seed, found: found.concat(bonus) }) });
      void r;
    } catch (e) { /* offline: it will go up with the next word */ }
  }
  function goLevel(i) {
    i = Math.max(0, Math.min(i, reach(), LEVELS.length - 1)); root.querySelectorAll('.wCard,.wMapV').forEach(c => c.remove()); setPuzzle(LEVELS[i]);
  }
  function levelUp(before, now) {
    if (before === 0) countClear();
    if (now === 3) { rollDay(); st.d3++; }
    earn(10 * (now - before)); checkTasks(); if (before === 0 && st.today === GOAL) say('Daily goal reached. Streak ' + st.streak + '.');
    sfx('win'); const i = lvIdx(), T = pz.targets.length, sc = WL.score(seed, found.concat(bonus));
    if (now < 3 && before > 0) { say(`${STAR(now)}  Nicely done. ${T - found.length} to go for three stars.`); return; }
    const c = document.createElement('div'); c.className = 'wCard';
    const last = i >= LEVELS.length - 1;
    c.innerHTML = `<div><h3>${now === 3 ? 'Every word found' : 'Level ' + (i + 1) + ' cleared'}</h3><p class="wStars" style="font-size:34px;margin:6px 0">${STAR(now)}</p><p>${found.length} of ${T} words from <b style="text-transform:uppercase;letter-spacing:.2em">${esc(seed)}</b>${bonus.length ? ` and ${bonus.length} bonus` : ''}.</p><p style="font-size:26px;margin:8px 0;color:#bdf3e2"><b>${sc.points}</b> <span style="font-size:14px;opacity:.7">points</span></p>${now < 3 ? '<p style="font-size:13px;opacity:.7">More words are still hiding if you want all three stars.</p>' : ''}${getMe && getMe() || demo() ? '' : '<p style="font-size:13px">Log in from the Survivor side to put your score on the board.</p>'}<div class="wBtns">${last ? '' : '<button class="wBtn go" id="wNx">Next level ›</button>'}<button class="wBtn" id="wStay">${now < 3 ? 'Keep hunting' : 'Stay here'}</button></div></div>`;
    root.querySelector('.wWrap').appendChild(c);
    const nx = c.querySelector('#wNx'); if (nx) nx.onclick = () => goLevel(i + 1);
    c.querySelector('#wStay').onclick = () => c.remove();
  }
  function showMap() {
    root.querySelectorAll('.wMapV').forEach(c => c.remove());
    const cur = reach(), N = LEVELS.length, STEP = 86, W = Math.min(innerWidth, 760), H = N * STEP + 140;
    const pt = i => ({ x: W * (0.5 + 0.27 * Math.sin(i * 0.9)), y: H - 90 - i * STEP });
    let d = ''; for (let i = 0; i < N; i++) { const a = pt(i); if (i === 0) d += `M${a.x} ${a.y}`; else { const b = pt(i - 1); d += ` C${b.x} ${b.y - STEP / 2} ${a.x} ${a.y + STEP / 2} ${a.x} ${a.y}`; } }
    const cleared = LEVELS.filter(x => starsOf(x) > 0).length;
    const v = document.createElement('div'); v.className = 'wMapV';
    v.innerHTML = `<header><b>Your trail</b><span style="opacity:.7;font-size:13px">${cleared} / ${N} cleared</span><button class="wBtn" id="wMx">Close</button></header><div class="wScroll"><div class="wTrail" style="height:${H}px"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="7" stroke-linecap="round" stroke-dasharray="1 14"/></svg>${LEVELS.map((sd, i) => {
      const a = pt(i), n = starsOf(sd), cls = i < cur ? 'done' : i === cur ? 'cur' : 'lock', ch = i % 20 === 0 ? `<div class="wChap" style="top:${a.y}px">${CHAPTERS[(i / 20) % CHAPTERS.length]}</div>` : '';
      return ch + `<button class="wNode ${cls}" style="left:${a.x}px;top:${a.y}px" data-n="${i}" aria-label="Level ${i + 1}${n ? ', ' + n + ' stars' : ''}">${i + 1}${n ? `<small>${STAR(n)}</small>` : ''}</button>`;
    }).join('')}</div></div>`;
    root.querySelector('.wWrap').appendChild(v);
    v.querySelector('#wMx').onclick = () => v.remove();
    v.querySelector('.wTrail').onclick = e => { const b = e.target.closest('[data-n]'); if (b && +b.dataset.n <= cur) goLevel(+b.dataset.n); };
    const sc = v.querySelector('.wScroll'); sc.scrollTop = Math.max(0, pt(Math.min(cur, N - 1)).y - sc.clientHeight / 2);
  }
  const defs = {};
  async function define(w) {   // tap a found word to see what it means (free online dictionary; quietly says so if offline)
    const c = document.createElement('div'); c.className = 'wCard'; c.innerHTML = `<div><h3 style="text-transform:capitalize">${esc(w)}</h3><div id="wDef"><p>Looking it up…</p></div><div class="wBtns"><button class="wBtn" id="wDx">Close</button></div></div>`;
    root.querySelector('.wWrap').appendChild(c); c.onclick = e => { if (e.target === c || e.target.id === 'wDx') c.remove(); };
    const out = c.querySelector('#wDef');
    try {
      if (!defs[w]) { const r = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(w)); if (!r.ok) throw new Error('none'); defs[w] = (await r.json())[0]; }
      out.innerHTML = (defs[w].meanings || []).slice(0, 2).map(m => `<p style="text-align:left"><i style="opacity:.6">${esc(m.partOfSpeech || '')}</i> ${esc(((m.definitions || [])[0] || {}).definition || '')}</p>`).join('') || '<p>No definition on file.</p>';
    } catch (e) { out.innerHTML = '<p>No definition available right now.</p>'; }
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
  function paintAll(fresh) { paintDaily(); paintBtns(); paintLv(); paintProg(); paintBonus(); paintCur(); paintTiles(); paintSlots(fresh); }   // the wheel is sized first, so the slot list measures the room that is really left
  function paintLv() { const i = lvIdx(); $('#wLvT').textContent = 'Level ' + (i + 1); $('#wNext').hidden = !(starsOf(seed) >= 1 && i < LEVELS.length - 1 && i + 1 <= reach()); }
  function paintProg() {
    const T = pz.targets.length, n = starsFor(found.length, T), need = Math.ceil(T * 0.5);
    $('#wProg').innerHTML = `<b>${found.length} / ${T}</b><span>words</span><span class="wStars" title="Stars at 50%, 75% and every word">${STAR(n)}</span><span class="mut" style="margin-left:auto">${n ? total() + ' pts' : 'find ' + Math.max(0, need - found.length) + ' more to clear'}</span>`;
  }
  function paintSlots(fresh) {
    const by = {}; pz.targets.forEach(w => (by[w.length] = by[w.length] || []).push(w));
    let cw = Math.max(20, Math.min(30, Math.floor((Math.min(innerWidth, 760) - 56) / 9)));
    $('#wSlots').style.setProperty('--cw', cw + 'px'); $('#wSlots').classList.remove('tight');
    $('#wSlots').innerHTML = Object.keys(by).sort((a, b) => a - b).map(L => `<div class="wGrp"><div class="wRow"><h4>${L} letters<br>${by[L].filter(w => found.includes(w)).length}/${by[L].length}</h4>${by[L].map(w => {
      const hit = found.includes(w), r = !hit && rev[w] || [];
      const full = w.length === pz.letters.length, tag = hit ? 'button' : 'span';
      return `<${tag} class="wSlot${hit ? ' hit' : ''}${full ? ' wFull' : ''}${r.length ? ' wRevd' : ''}${hit && w === fresh ? ' fresh' : ''}" ${hit ? `data-w="${w}" type="button" aria-label="${w}. Tap for the definition."` : `aria-label="${L} letter word${full ? ', uses every letter' : ''}"`}>${w.split('').map((ch, i) => `<i${r.includes(i) ? ' class="rv"' : ''}>${hit || r.includes(i) ? ch : ''}</i>`).join('')}</${tag}>`;
    }).join('')}</div></div>`).join('');
    const box = $('#wSlots'); while (cw > 9 && box.scrollHeight > box.clientHeight + 2) { cw -= 1; box.style.setProperty('--cw', cw + 'px'); box.classList.toggle('tight', cw < 15); }   // shrink the cells until every slot is on screen
  }
  function paintBonus() { $('#wBonus').innerHTML = bonus.length ? `<span style="opacity:.6">Bonus:</span>${bonus.map(w => `<em>${w}</em>`).join('')}` : ''; }
  function paintCur() {
    const w = curWord();
    $('#wCur').innerHTML = w ? pick.map((ix, p) => `<i data-p="${p}">${pz.letters[ix]}</i>`).join('') : '<i class="ph">Swipe across the letters</i>';
    $('#wGo').disabled = w.length < 3; paintTiles(true); if (!dragging) drawLine(null);   // the swipe line always matches the letters picked
    clearTimeout(autoT);
    if (dragging) return;   // never register a word mid-swipe
    // a valid new word registers by itself; if it could still grow into a longer word, give a moment to keep typing
    if (w.length >= 3 && !found.includes(w) && !bonus.includes(w) && (pz.targets.includes(w) || pz.bonus.has(w))) {
      const grows = pz.targets.some(t => t.length > w.length && t.startsWith(w) && !found.includes(t));
      autoT = setTimeout(() => { if (curWord() === w) submit(); }, grows ? 650 : 120);
    }
  }
  function drawLine(e) {
    const t = $('#wTiles'), svg = t.querySelector('.wLine'); if (!svg) return;
    const r = t.getBoundingClientRect(), pts = pick.map(ix => { const b = t.querySelector(`[data-i="${ix}"]`).getBoundingClientRect(); return [b.left + b.width / 2 - r.left, b.top + b.height / 2 - r.top]; });
    if (e && pts.length) pts.push([e.clientX - r.left, e.clientY - r.top]);
    svg.setAttribute('width', r.width); svg.setAttribute('height', r.height);
    svg.innerHTML = pts.length > 1 ? `<polyline points="${pts.map(q => q.join(',')).join(' ')}" fill="none" stroke="rgba(190,255,235,.7)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>` : '';
  }
  const tilePos = (k, n, ww, tw) => { const R = ww / 2 - tw / 2 - 6, a = -Math.PI / 2 + (k / n) * Math.PI * 2; return { x: +(ww / 2 + R * Math.cos(a) - tw / 2).toFixed(1), y: +(ww / 2 + R * Math.sin(a) - tw / 2).toFixed(1) }; };
  function sizeTiles() {
    const n = pz.letters.length, ww = Math.max(pz.targets.length > 30 ? 140 : 160, Math.min(pz.targets.length > 30 ? 160 : 210, innerWidth - 150, Math.floor(innerHeight * 0.25))), tw = Math.round(ww * (n <= 5 ? 0.27 : n === 6 ? 0.25 : 0.23));
    const t = $('#wTiles'); t.style.setProperty('--ww', ww + 'px'); t.style.setProperty('--tw', tw + 'px'); return { ww, tw };
  }
  function paintTiles(soft) {
    const { ww, tw } = sizeTiles(), t = $('#wTiles');
    if (soft) { t.querySelectorAll('[data-i]').forEach(b => b.classList.toggle('used', pick.includes(+b.dataset.i))); return; }
    const n = order.length;
    t.innerHTML = '<svg class="wLine"></svg>' + order.map((i, k) => {
      const q = tilePos(k, n, ww, tw), x = q.x, y = q.y;
      return `<button class="wTile${pick.includes(i) ? ' used' : ''}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px" data-i="${i}" aria-label="letter ${pz.letters[i]}">${pz.letters[i]}</button>`;
    }).join('');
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
      g.globalCompositeOperation = 'source-over'; g.fillStyle = `hsl(${196 + hueShift + Math.sin(t * 0.02) * 14},48%,9%)`; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      blobs.forEach(b => {
        const x = (0.5 + Math.sin(t * b.sp + b.ph) * 0.38) * W, y = (0.5 + Math.cos(t * b.sp * 0.8 + b.ph * 1.3) * 0.36) * H, r = Math.max(W, H) * b.r * 0.62, h = b.hue + hueShift + Math.sin(t * 0.03 + b.ph) * 16;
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

  function open() { if (!root) { build(); load(); } else load(); root.hidden = false; open_ = true; document.body.classList.add('wdOn'); setPuzzle(LEVELS[Math.min(st.lv, reach())]); bgStart(); pullProgress(); }
  function stop() { open_ = false; bgStop(); if (root) { root.hidden = true; root.querySelectorAll('.wCard').forEach(c => c.remove()); } document.body.classList.remove('wdOn'); }
  return { open, stop };
}
