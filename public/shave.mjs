/* Back Shave Sweeper: a Minesweeper-style game. Shave the hairy back; pimples hide under the hair.
   Fully self-contained: its own DOM, its own canvas, its own storage key. Nothing else in the site is touched. */
export function createShave(env) {
  const { toast, onExit } = env;
  const LEVELS = {
    easy: { label: 'Easy', cols: 9, rows: 11, density: 0.12 },
    medium: { label: 'Medium', cols: 12, rows: 15, density: 0.16 },
    hard: { label: 'Hard', cols: 15, rows: 19, density: 0.2 },
  };
  const KEY = 'ryoft-shave-best', LIVES = 3;
  const NUMC = ['', '#2a6fd6', '#2e8b3e', '#d63a3a', '#6a3ab8', '#c46a1a', '#1a9a9a', '#333', '#777'];
  const PUNS = ['Smooth operator!', 'Silky. Absolutely silky.', 'Not a nick on the whole back.', 'Barber-grade work.', 'The back has been liberated.'];
  const OUCH = ['Ouch! Band-aid used 🩹', 'A pimple. Bleeding a little.', 'That one was hiding!', 'Razor, meet zit. Zit wins.'];
  let root, cv, ctx, hud = {}, built = false, running = false, raf = 0;
  let level = 'easy', cols = 9, rows = 11, cell = 40, cw = 0, ch = 0, dpr = 1, ox = 0, oy = 0;
  let inside = [], mine = [], rev = [], flag = [], num = [], when = [], seed = [], hit = [];
  let started = false, over = false, won = false, lives = LIVES, t0 = 0, tEnd = 0, flagMode = false, particles = [], overlay;
  let pressT = 0, pressI = -1, pressDone = false;

  const rnd32 = a => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  const best = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const fmt = ms => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  // the silhouette of a back: broad shoulders, a waist, a little hip
  function halfWidth(y) {
    const l = (a, b, t) => a + (b - a) * clampN(t, 0, 1);
    if (y < 0.14) return l(0.3, 0.5, y / 0.14);
    if (y < 0.7) return l(0.5, 0.35, (y - 0.14) / 0.56);
    return l(0.35, 0.42, (y - 0.7) / 0.3);
  }
  const nbrs = i => { const c = i % cols, r = (i / cols) | 0, o = []; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { if (!dr && !dc) continue; const cc = c + dc, rr = r + dr; if (cc >= 0 && cc < cols && rr >= 0 && rr < rows && inside[rr * cols + cc]) o.push(rr * cols + cc); } return o; };

  function reset(lv) {
    level = lv || level; const L = LEVELS[level]; cols = L.cols; rows = L.rows; const n = cols * rows;
    inside = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) inside.push(Math.abs((c + 0.5) / cols - 0.5) <= halfWidth((r + 0.5) / rows) - 0.02);
    mine = new Array(n).fill(false); rev = new Array(n).fill(false); flag = new Array(n).fill(false); num = new Array(n).fill(0); when = new Array(n).fill(0); hit = new Array(n).fill(false);
    seed = Array.from({ length: n }, () => (Math.random() * 1e9) | 0);
    started = false; over = false; won = false; lives = LIVES; t0 = 0; tEnd = 0; particles = []; pressI = -1;
    if (overlay) overlay.hidden = true; paintHud(); fit();
  }
  const cells = () => inside.reduce((a, v) => a + (v ? 1 : 0), 0);
  function place(safe) {
    const L = LEVELS[level], ban = new Set([safe, ...nbrs(safe)]), pool = []; inside.forEach((v, i) => { if (v && !ban.has(i)) pool.push(i); });
    const k = Math.min(pool.length, Math.round(cells() * L.density));
    for (let n = 0; n < k; n++) { const j = n + ((Math.random() * (pool.length - n)) | 0); [pool[n], pool[j]] = [pool[j], pool[n]]; mine[pool[n]] = true; }
    inside.forEach((v, i) => { if (v) num[i] = nbrs(i).filter(j => mine[j]).length; });
  }
  const total = () => mine.reduce((a, v) => a + (v ? 1 : 0), 0);

  function shave(i, now) {
    if (over || !inside[i] || flag[i]) return;
    if (!started) { started = true; place(i); t0 = now; }
    if (rev[i]) return chord(i, now);
    open(i, now);
    check(now);
  }
  function open(i, now) {
    const q = [i];
    while (q.length) {
      const j = q.pop(); if (rev[j] || flag[j] || !inside[j]) continue;
      if (j === i && !mine[j] && window.RYO) RYO.sfx('pop'); rev[j] = true; when[j] = now + (j === i ? 0 : Math.random() * 120);
      for (let k = 0; k < 5; k++) particles.push({ i: j, x: Math.random(), y: Math.random(), vx: (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 3, a: Math.random() * 6, life: 1 });
      if (mine[j]) { hit[j] = true; lives--; if (window.RYO) RYO.sfx('boom'); toast(lives > 0 ? OUCH[(Math.random() * OUCH.length) | 0] : 'Too many cuts. The back wins.'); if (lives <= 0) { lose(now); return; } }
      else if (num[j] === 0) nbrs(j).forEach(k => { if (!rev[k]) q.push(k); });
    }
  }
  function chord(i, now) {
    if (!num[i]) return; const ns = nbrs(i), f = ns.filter(j => flag[j]).length; if (f !== num[i]) return;
    ns.forEach(j => { if (!rev[j] && !flag[j] && !over) open(j, now); }); check(now);
  }
  function toggleFlag(i) { if (over || !inside[i] || rev[i]) return; flag[i] = !flag[i]; try { navigator.vibrate && navigator.vibrate(15); } catch (e) { /* ignore */ } paintHud(); }
  function check(now) {
    if (over) return;
    let left = 0; inside.forEach((v, i) => { if (v && !mine[i] && !rev[i]) left++; });
    if (!left) { if (window.RYO) RYO.sfx('win'); over = won = true; tEnd = now; inside.forEach((v, i) => { if (mine[i] && !rev[i]) flag[i] = true; }); finish(); }
    paintHud();
  }
  function lose(now) { if (window.RYO) RYO.sfx('lose'); over = true; won = false; tEnd = now; finish(); }
  function finish() {
    paintHud();
    const el = tEnd - t0; let sub = '';
    if (won) { const b = best(); if (!b[level] || el < b[level]) { b[level] = el; try { localStorage.setItem(KEY, JSON.stringify(b)); } catch (e) { /* ignore */ } sub = '🏅 New best for ' + LEVELS[level].label + '!'; } else sub = 'Best: ' + fmt(b[level]); for (let n = 0; n < 90; n++) particles.push({ conf: true, x: Math.random(), y: -Math.random() * 0.5, vx: (Math.random() - 0.5) * 0.4, vy: 0.3 + Math.random() * 0.6, c: ['#ffd24a', '#ff6a8a', '#6ad0ff', '#8aff9a'][n % 4], life: 4 }); }
    setTimeout(() => {
      overlay.hidden = false; overlay.innerHTML = `<div class="shvCard"><div class="shvBig">${won ? '✨' : '🩸'}</div><h2>${won ? PUNS[(Math.random() * PUNS.length) | 0] : 'Too many pimples hit'}</h2><p>${won ? `Shaved clean in <b>${fmt(el)}</b> with ${lives} band-aid${lives === 1 ? '' : 's'} left.` : `You popped ${hit.filter(Boolean).length} of the ${total()} pimples. The rest are laughing at you.`}</p>${sub ? `<p class="shvSub">${sub}</p>` : ''}<div class="shvRow"><button class="btn" id="shvAgain">Another back</button><button class="btn ghost" id="shvMenu">Menu</button></div></div>`;
      overlay.querySelector('#shvAgain').onclick = () => reset(); overlay.querySelector('#shvMenu').onclick = () => { stop(); onExit(); };
    }, won ? 900 : 1300);
  }
  function paintHud() {
    if (!hud.mines) return;
    const flags = flag.reduce((a, v) => a + (v ? 1 : 0), 0), taken = hit.reduce((a, v) => a + (v ? 1 : 0), 0);
    hud.mines.textContent = started ? Math.max(0, total() - flags - taken) : Math.round(cells() * LEVELS[level].density);
    hud.lives.textContent = '🩹'.repeat(lives) + '▫️'.repeat(LIVES - lives);
    hud.mode.textContent = flagMode ? '🚩 Flag' : '🪒 Shave'; hud.mode.classList.toggle('on', flagMode);
    const b = best()[level]; hud.best.textContent = b ? 'Best ' + fmt(b) : '';
  }

  /* ---------- drawing ---------- */
  function fit() {
    if (!cv) return; const W = window.innerWidth, H = window.innerHeight, top = 128, bot = 20;
    cell = Math.floor(Math.min((W - 16) / cols, (H - top - bot) / rows, 46)); cw = cell * cols; ch = cell * rows;
    dpr = Math.min(window.devicePixelRatio || 1, 2); cv.width = cw * dpr; cv.height = ch * dpr; cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
  }
  function drawHair(x, y, s, sd, alpha, shift, dense) {
    const r = rnd32(sd); ctx.strokeStyle = '#2a170d'; ctx.lineCap = 'round'; ctx.globalAlpha = alpha;
    const k = dense;
    for (let n = 0; n < k; n++) {
      const hx = x + r() * s, hy = y + r() * s * 0.7, ang = Math.PI / 2 + (r() - 0.5) * 1.3, len = s * (0.45 + r() * 0.5), bend = (r() - 0.5) * s * 0.35;
      ctx.lineWidth = Math.max(1.1, s * (0.035 + r() * 0.025));
      ctx.beginPath(); ctx.moveTo(hx + shift, hy); ctx.quadraticCurveTo(hx + Math.cos(ang) * len * 0.5 + bend + shift, hy + Math.sin(ang) * len * 0.5, hx + Math.cos(ang) * len + shift * 1.5, hy + Math.sin(ang) * len); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function pimple(cx, cy, s, bleed) {
    ctx.fillStyle = '#e57a7a'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.3, 0, 7); ctx.fill();
    ctx.fillStyle = bleed ? '#c0171d' : '#ffd0cc'; ctx.beginPath(); ctx.arc(cx - s * 0.05, cy - s * 0.06, s * 0.13, 0, 7); ctx.fill();
    if (!bleed) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx - s * 0.08, cy - s * 0.1, s * 0.05, 0, 7); ctx.fill(); }
  }
  function draw(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, ch);
    const s = cell;
    // pass 1: skin
    for (let i = 0; i < cols * rows; i++) {
      if (!inside[i]) continue; const c = i % cols, r = (i / cols) | 0, x = c * s, y = r * s;
      const k = rev[i] ? clampN((now - when[i]) / 220, 0, 1) : 0;
      ctx.fillStyle = k >= 1 ? ((c + r) % 2 ? '#f2cba6' : '#f0c79f') : '#a26a4c'; ctx.fillRect(x - 0.5, y - 0.5, s + 1, s + 1);
      if (k > 0 && k < 1) { ctx.fillStyle = '#f2cba6'; ctx.fillRect(x, y, s * k, s); }
    }
    // pass 2: hair (a razor stripe sweeps across the cell as it is shaved)
    for (let i = 0; i < cols * rows; i++) {
      if (!inside[i]) continue; const c = i % cols, r = (i / cols) | 0, x = c * s, y = r * s;
      const k = rev[i] ? clampN((now - when[i]) / 220, 0, 1) : 0; if (k >= 1) continue;
      ctx.save(); ctx.beginPath(); ctx.rect(x + s * k, y, s, s); ctx.clip(); drawHair(x, y, s, seed[i], 1, 0, 11); ctx.restore();
      if (flag[i]) { /* hair stays under the flag */ }
    }
    // pass 3: numbers, pimples, flags
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < cols * rows; i++) {
      if (!inside[i]) continue; const c = i % cols, r = (i / cols) | 0, x = c * s, y = r * s, cx = x + s / 2, cy = y + s / 2;
      if (rev[i] && now - when[i] > 120) {
        if (mine[i]) { pimple(cx, cy, s, true); ctx.font = (s * 0.45) + 'px serif'; ctx.fillText('🩹', cx + s * 0.18, cy + s * 0.2); }
        else if (num[i]) { ctx.font = '800 ' + (s * 0.55) + 'px Inter,system-ui,sans-serif'; ctx.fillStyle = NUMC[num[i]]; ctx.fillText(num[i], cx, cy + 1); }
      } else if (!rev[i] && over && !won && mine[i]) { if (!flag[i]) pimple(cx, cy, s, false); }
      if (flag[i] && !(rev[i])) {
        if (over && !won && !mine[i]) { ctx.font = (s * 0.6) + 'px serif'; ctx.fillText('❌', cx, cy); }
        else { ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.36, 0, 7); ctx.fill(); ctx.font = (s * 0.6) + 'px serif'; ctx.fillText('🚩', cx, cy + 1); }
      }
    }
    // soft outline of the whole back
    ctx.strokeStyle = 'rgba(90,50,30,.55)'; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < cols * rows; i++) {
      if (!inside[i]) continue; const c = i % cols, r = (i / cols) | 0, x = c * s, y = r * s;
      if (r === 0 || !inside[i - cols]) { ctx.moveTo(x, y); ctx.lineTo(x + s, y); } if (r === rows - 1 || !inside[i + cols]) { ctx.moveTo(x, y + s); ctx.lineTo(x + s, y + s); }
      if (c === 0 || !inside[i - 1]) { ctx.moveTo(x, y); ctx.lineTo(x, y + s); } if (c === cols - 1 || !inside[i + 1]) { ctx.moveTo(x + s, y); ctx.lineTo(x + s, y + s); }
    }
    ctx.stroke();
    // spine mole just for flavour, and clippings / confetti
    particles = particles.filter(p => p.life > 0);
    for (const p of particles) {
      p.life -= 0.016;
      if (p.conf) { p.x += p.vx * 0.016; p.y += p.vy * 0.016; ctx.fillStyle = p.c; ctx.fillRect(p.x * cw, p.y * ch, 6, 9); continue; }
      const c = p.i % cols, r = (p.i / cols) | 0; p.x += p.vx * 0.01; p.y += p.vy * 0.016; p.vy += 0.1; ctx.globalAlpha = clampN(p.life, 0, 1); ctx.strokeStyle = '#2a170d'; ctx.lineWidth = 2; ctx.beginPath();
      const px = (c + p.x) * s, py = (r + p.y) * s; ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(p.a) * s * 0.18, py + Math.sin(p.a) * s * 0.18); ctx.stroke(); ctx.globalAlpha = 1;
    }
    hud.time.textContent = started ? fmt((over ? tEnd : now) - t0) : '0:00';
  }
  function loop(now) { raf = requestAnimationFrame(loop); if (running) draw(now); }

  /* ---------- input ---------- */
  function cellAt(e) { const r = cv.getBoundingClientRect(), c = Math.floor((e.clientX - r.left) / cell), rr = Math.floor((e.clientY - r.top) / cell); if (c < 0 || rr < 0 || c >= cols || rr >= rows) return -1; return rr * cols + c; }
  function build() {
    root = document.createElement('div'); root.id = 'shave'; root.hidden = true;
    root.innerHTML = `<div class="shvTop"><button class="btn ghost sm" id="shvBack">◀ Menu</button><div class="shvTitle"><b>Back Shave Sweeper</b><small>Shave it all. Flag the pimples. Don't nick one.</small></div><button class="btn ghost sm" id="shvHelp">?</button></div>
      <div class="shvBar"><div><small>PIMPLES</small><b id="shvMines">0</b></div><div><small>TIME</small><b id="shvTime">0:00</b></div><div><small>BAND-AIDS</small><b id="shvLives"></b></div><div><small id="shvBest"></small></div></div>
      <div class="shvTools"><select id="shvLevel"><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select><button class="btn ghost sm" id="shvMode">🪒 Shave</button><button class="btn ghost sm" id="shvNew">New back</button></div>
      <div class="shvBoard"><canvas id="shvCv"></canvas></div><div class="shvOver" id="shvOver" hidden></div>`;
    document.body.appendChild(root); cv = root.querySelector('#shvCv'); ctx = cv.getContext('2d'); overlay = root.querySelector('#shvOver');
    hud = { mines: root.querySelector('#shvMines'), time: root.querySelector('#shvTime'), lives: root.querySelector('#shvLives'), mode: root.querySelector('#shvMode'), best: root.querySelector('#shvBest') };
    root.querySelector('#shvBack').onclick = () => { stop(); onExit(); };
    root.querySelector('#shvNew').onclick = () => reset();
    root.querySelector('#shvLevel').onchange = e => reset(e.target.value);
    hud.mode.onclick = () => { flagMode = !flagMode; paintHud(); };
    root.querySelector('#shvHelp').onclick = () => toast('Tap a patch to shave it. A number says how many pimples hide in the 8 patches around it. Long-press (or right-click, or Flag mode) to plant a flag on a suspected pimple. Tap a number with enough flags around it to shave the rest. You get 3 band-aids.');
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointerdown', e => {
      e.preventDefault(); const i = cellAt(e); if (i < 0) return;
      if (e.button === 2) { toggleFlag(i); return; }
      pressI = i; pressDone = false; clearTimeout(pressT); pressT = setTimeout(() => { pressDone = true; toggleFlag(i); }, 380);
    });
    const up = e => { clearTimeout(pressT); if (pressI < 0 || pressDone || e.button === 2) { pressI = -1; return; } const i = cellAt(e); if (i === pressI) { if (flagMode && !rev[i]) toggleFlag(i); else shave(i, performance.now()); paintHud(); } pressI = -1; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { clearTimeout(pressT); pressI = -1; });
    if (!window.PointerEvent) cv.addEventListener('click', e => { const i = cellAt(e); if (i >= 0) { if (flagMode && !rev[i]) toggleFlag(i); else shave(i, performance.now()); paintHud(); } });
    window.addEventListener('resize', () => running && fit());
  }
  function open_() {
    if (!built) { build(); built = true; }
    root.hidden = false; document.body.classList.add('shaveOn'); running = true; root.querySelector('#shvLevel').value = level;
    reset(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); startCard();
  }
  // a start card, so it is obvious how to begin (the board itself has no start button)
  function startCard() {
    overlay.hidden = false;
    overlay.innerHTML = `<div class="shvCard"><div class="shvBig">🪒</div><h2>Back Shave Sweeper</h2><p>Tap a patch to shave it. A number tells you how many pimples hide in the 8 patches around it. Long-press, or use Flag mode, to mark a pimple. Shave every clean patch to win. Three band-aids, then the back wins.</p><div class="shvRow">${Object.keys(LEVELS).map(k => `<button class="btn ${k === level ? '' : 'ghost'}" data-lv="${k}">${LEVELS[k].label}</button>`).join('')}</div><button class="btn" id="shvGo" style="margin-top:10px">Start shaving</button></div>`;
    overlay.querySelectorAll('[data-lv]').forEach(b => { b.onclick = () => { reset(b.dataset.lv); root.querySelector('#shvLevel').value = level; startCard(); }; });
    overlay.querySelector('#shvGo').onclick = () => { overlay.hidden = true; };
  }
  function stop() { running = false; cancelAnimationFrame(raf); clearTimeout(pressT); if (root) root.hidden = true; document.body.classList.remove('shaveOn'); }
  return { open: open_, stop };
}
