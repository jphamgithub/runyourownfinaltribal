/* Tribe Rush: a thumb-steered number-gate runner. Self-contained: own DOM, own canvas, own storage key.
   Run your tribe down the jungle path, pick the better gate, then out-count the rival tribe at the end. Exports exactly one name. */
export function createRush({ onExit } = {}) {
  const KEY = 'ryoft-rush-v1', ROAD = 1.4, START = 10, SPEED = 9;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const mulberry = a => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const load = () => { try { return Object.assign({ level: 1, best: 1 }, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { return { level: 1, best: 1 }; } };
  let SV = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(SV)); } catch (e) { /* ignore */ } };
  const sfx = n => { try { if (window.RYO && window.RYO.sfx) window.RYO.sfx(n); } catch (e) { /* ignore */ } };
  const fmt = n => n >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + 'K' : String(Math.round(n));
  const opTxt = g => ({ add: '+', sub: '−', mul: '×', div: '÷' }[g.op]) + g.v;
  const apply = (g, n) => g.op === 'add' ? n + g.v : g.op === 'sub' ? Math.max(0, n - g.v) : g.op === 'mul' ? n * g.v : Math.floor(n / g.v);

  let root, cv, cx, W = 360, H = 640, raf = 0, running = false, lastT = 0, G = null, ov, hud;
  const keys = {};

  // ---------- levels ----------
  function genLevel(L) {
    const r = mulberry(L * 7919 + 31), rows = [], enemies = []; let z = 34, best = START;
    const nRows = 5 + Math.min(L, 8);
    for (let i = 0; i < nRows; i++) {
      z += 26 + r() * 6;
      const good = r() < 0.55 ? { op: 'mul', v: r() < 0.7 ? 2 : 3 } : { op: 'add', v: 6 + Math.floor(r() * (8 + L * 4)) };
      const bad = r() < 0.5 ? { op: 'sub', v: 8 + Math.floor(r() * (14 + L * 5)) } : r() < 0.5 ? { op: 'div', v: 2 } : { op: 'add', v: 2 + Math.floor(r() * 6) };
      const flip = r() < 0.5; rows.push({ z, g: flip ? [bad, good] : [good, bad], hit: false });
      best = Math.max(apply(good, best), apply(bad, best));
      if (i % 3 === 2 && i < nRows - 1) { const e = Math.max(4, Math.round(best * (0.18 + 0.015 * L))); enemies.push({ z: z + 14, n: e, hit: false, mid: true }); best = Math.max(1, best - e); }
    }
    const bossZ = z + 46, boss = Math.max(8, Math.round(best * Math.min(0.9, 0.46 + 0.04 * L)));
    return { L, rows, enemies, bossZ, boss, len: bossZ };
  }
  function start(L) {
    const lv = genLevel(L);
    G = { ...lv, z: 0, x: 0, n: START, shown: START, t: 0, phase: 'run', fight: null, floats: [], parts: [], flash: 0, bob: 0 };
    ov.hidden = true; updHud();
  }
  const updHud = () => { if (hud) hud.innerHTML = `<b>Level ${G ? G.L : SV.level}</b><span>${G ? fmt(G.shown) : START}</span>`; };

  // ---------- projection ----------
  const FOC = () => H * 0.8, HOR = () => H * 0.26, CAMH = 3.4, D0 = 5;
  const sx = (x, z) => { const dz = z - G.z + D0, s = FOC() / dz, per = (W / 2 * 0.98) / ROAD / (FOC() / D0); return W / 2 + x * s * per; };
  const sy = (y, z) => { const dz = z - G.z + D0, s = FOC() / dz; return HOR() + (CAMH - y) * s; };
  const sc = z => { const dz = z - G.z + D0, per = (W / 2 * 0.98) / ROAD / (FOC() / D0); return FOC() / dz * per; };   // px per metre across the road at depth z

  // ---------- drawing ----------
  function drawCrowd(n, wx, z, col, dark, t, enemy) {
    const m = Math.min(Math.round(n), enemy ? 120 : 150); if (m <= 0) return;
    const k = sc(z), px = sx(wx, z), py = sy(0, z), fs = Math.max(3, k * 0.24), pts = [];
    for (let i = 0; i < m; i++) { const a = i * 2.399, rr = 0.075 * Math.sqrt(i + 1) * (enemy ? 1.1 : 1); pts.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.8, i]); }
    pts.sort((a, b) => b[1] - a[1]);
    for (const [dx, dz, i] of pts) {
      const bob = Math.abs(Math.sin(t * 11 + i * 1.7)) * fs * 0.28, x = px + dx * k, y = py + dz * k * 0.45 - bob;
      cx.fillStyle = 'rgba(0,0,0,.22)'; cx.beginPath(); cx.ellipse(x, py + dz * k * 0.45 + 1, fs * 0.45, fs * 0.16, 0, 0, 7); cx.fill();
      cx.fillStyle = dark; cx.fillRect(x - fs * 0.27, y - fs * 0.62, fs * 0.54, fs * 0.62);
      cx.fillStyle = col; cx.fillRect(x - fs * 0.27, y - fs * 0.62, fs * 0.54, fs * 0.4);
      cx.fillStyle = '#f2c9a0'; cx.beginPath(); cx.arc(x, y - fs * 0.82, fs * 0.28, 0, 7); cx.fill();
    }
    const top = py - (Math.sqrt(m) * 0.075 * 0.8 * k * 0.45) - fs * 1.35;
    pill(px, top, fmt(n), enemy ? '#d83a3a' : '#2f7dff');
  }
  function pill(x, y, txt, col) {
    const fz = clamp(H * 0.034, 12, 26); cx.font = `800 ${fz}px system-ui,sans-serif`; const w = cx.measureText(txt).width + fz * 0.9;
    cx.fillStyle = col; cx.beginPath(); cx.roundRect(x - w / 2, y - fz * 0.8, w, fz * 1.5, fz * 0.75); cx.fill(); cx.strokeStyle = '#fff'; cx.lineWidth = 2; cx.stroke();
    cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(txt, x, y - fz * 0.05);
  }
  function drawGate(g, side, z) {
    const x0 = side < 0 ? -ROAD : 0.04, x1 = side < 0 ? -0.04 : ROAD, good = g.op === 'add' || g.op === 'mul';
    const a = sx(x0, z), b = sx(x1, z), yb = sy(0, z), yt = sy(1.5, z);
    cx.fillStyle = good ? 'rgba(40,130,255,.82)' : 'rgba(235,60,60,.82)'; cx.fillRect(a, yt, b - a, yb - yt);
    cx.fillStyle = good ? '#9fd0ff' : '#ffb0b0'; cx.fillRect(a, yt, b - a, Math.max(2, (yb - yt) * 0.07));
    cx.fillStyle = '#5a3a1e'; cx.fillRect(a - 2, yt, Math.max(2, (b - a) * 0.03), yb - yt); cx.fillRect(b - 2, yt, Math.max(2, (b - a) * 0.03), yb - yt);
    const fz = clamp((b - a) * 0.36, 9, 120); cx.font = `900 ${fz}px system-ui,sans-serif`; cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineWidth = Math.max(2, fz * 0.08); cx.strokeStyle = 'rgba(0,0,0,.55)';
    const tx = (a + b) / 2, ty = (yt + yb) / 2; cx.strokeText(opTxt(g), tx, ty); cx.fillText(opTxt(g), tx, ty);
  }
  function palm(side, z) {
    const x = sx(side * (ROAD + 0.9), z), y0 = sy(0, z), h = sc(z) * 2.6, tw = Math.max(2, sc(z) * 0.18);
    cx.fillStyle = '#6b4a2a'; cx.fillRect(x - tw / 2, y0 - h, tw, h);
    cx.fillStyle = '#2f8a3e'; for (let k = 0; k < 5; k++) { const an = -0.2 - k * 0.65 + (side < 0 ? 0 : 0), l = h * 0.5; cx.beginPath(); cx.moveTo(x, y0 - h); cx.quadraticCurveTo(x + Math.cos(an * 1.0 + (k % 2 ? 3.14 : 0)) * l * 0.8, y0 - h - l * 0.5, x + Math.cos(an * 2.4) * l, y0 - h + l * 0.2); cx.lineTo(x, y0 - h + tw); cx.fill(); }
  }
  function draw() {
    const t = G.t; cx.clearRect(0, 0, W, H);
    const gr = cx.createLinearGradient(0, 0, 0, HOR() + 30); gr.addColorStop(0, '#5ec6d6'); gr.addColorStop(1, '#f6e7b4'); cx.fillStyle = gr; cx.fillRect(0, 0, W, HOR() + 30);
    cx.fillStyle = '#2f8a3e'; cx.fillRect(0, HOR(), W, H - HOR());
    cx.fillStyle = '#1f5a34'; cx.beginPath(); cx.moveTo(0, HOR() + 2); for (let i = 0; i <= 8; i++) cx.lineTo(W * i / 8, HOR() - 12 - (i % 2) * 14); cx.lineTo(W, HOR() + 2); cx.fill();
    // road
    const zn = G.z - 4.2, zf = G.z + 150; cx.fillStyle = '#e4cf93'; cx.beginPath(); cx.moveTo(sx(-ROAD, zn), sy(0, zn)); cx.lineTo(sx(-ROAD, zf), sy(0, zf)); cx.lineTo(sx(ROAD, zf), sy(0, zf)); cx.lineTo(sx(ROAD, zn), sy(0, zn)); cx.fill();
    cx.fillStyle = '#c9b377'; for (let s = Math.floor(G.z / 4) * 4; s < G.z + 150; s += 4) { const z0 = s + (s % 8 ? 0 : 0), z1 = s + 2; if (z0 < zn + 0.5 || (s / 4) % 2) continue; cx.beginPath(); cx.moveTo(sx(-0.04, z0), sy(0, z0)); cx.lineTo(sx(0.04, z0), sy(0, z0)); cx.lineTo(sx(0.04, z1), sy(0, z1)); cx.lineTo(sx(-0.04, z1), sy(0, z1)); cx.fill(); }
    // things, far to near
    const things = [];
    for (let z = Math.ceil((G.z - 4) / 9) * 9; z < G.z + 140; z += 9) { things.push({ z, k: 'palm', s: -1 }); things.push({ z: z + 4, k: 'palm', s: 1 }); }
    G.rows.forEach(r => { if (!r.hit || r.z > G.z - 3) things.push({ z: r.z, k: 'gate', r }); });
    G.enemies.forEach(e => { if (!e.hit) things.push({ z: e.z, k: 'enemy', e }); });
    if (!(G.phase !== 'run' && G.phase !== 'fight' && false)) things.push({ z: G.bossZ, k: 'boss' });
    things.push({ z: G.z, k: 'me' });
    things.sort((a, b) => b.z - a.z);
    for (const o of things) {
      const dz = o.z - G.z + D0; if (dz < 0.8 || dz > 150) continue;
      if (o.k === 'palm') palm(o.s, o.z);
      else if (o.k === 'gate') { drawGate(o.r.g[0], -1, o.z); drawGate(o.r.g[1], 1, o.z); }
      else if (o.k === 'enemy') drawCrowd(o.e.n, 0, o.z, '#d83a3a', '#7a1d1d', t, true);
      else if (o.k === 'boss') { const bn = G.fight ? G.fight.b : G.boss; if (bn > 0 && !(G.phase === 'win' && G.fight && G.fight.b <= 0)) { drawCrowd(bn, 0, o.z, '#b0282c', '#5a1216', t, true); const bx = sx(0, o.z), by = sy(0, o.z), s = sc(o.z); cx.fillStyle = '#5a3a1e'; cx.fillRect(bx - s * 1.5, by - s * 3.2, s * 0.14, s * 3.2); cx.fillRect(bx + s * 1.36, by - s * 3.2, s * 0.14, s * 3.2); cx.fillStyle = '#e8b64a'; cx.fillRect(bx - s * 1.5, by - s * 3.2, s * 3, s * 0.34); } }
      else if (o.k === 'me') { drawCrowd(G.shown, G.x, G.z + 0.01, '#ff8a3a', '#7a3a10', t, false); }
    }
    // floaters + sparks
    cx.textAlign = 'center'; cx.textBaseline = 'middle';
    G.floats.forEach(f => { cx.globalAlpha = clamp(f.life * 1.6, 0, 1); cx.font = `900 ${clamp(H * 0.05, 18, 40)}px system-ui,sans-serif`; cx.fillStyle = f.col; cx.strokeStyle = 'rgba(0,0,0,.6)'; cx.lineWidth = 4; cx.strokeText(f.txt, f.x, f.y); cx.fillText(f.txt, f.x, f.y); cx.globalAlpha = 1; });
    G.parts.forEach(p => { cx.globalAlpha = clamp(p.life * 2, 0, 1); cx.fillStyle = p.col; cx.fillRect(p.x, p.y, 4, 4); }); cx.globalAlpha = 1;
    if (G.flash > 0) { cx.fillStyle = `rgba(255,255,255,${G.flash * 0.5})`; cx.fillRect(0, 0, W, H); }
    if (G.t < 3.2 && G.phase === 'run') { cx.globalAlpha = clamp(3.2 - G.t, 0, 1); cx.font = `800 ${clamp(H * 0.034, 14, 24)}px system-ui,sans-serif`; cx.fillStyle = '#fff'; cx.strokeStyle = 'rgba(0,0,0,.6)'; cx.lineWidth = 4; const m = 'Drag to steer. Pick the better gate!'; cx.strokeText(m, W / 2, H * 0.12); cx.fillText(m, W / 2, H * 0.12); cx.globalAlpha = 1; }
  }

  // ---------- game logic ----------
  const burst = (x, y, col, n = 16) => { for (let i = 0; i < n; i++) G.parts.push({ x, y, vx: (Math.random() - 0.5) * 300, vy: -Math.random() * 280, col, life: 0.7 + Math.random() * 0.4 }); };
  const floatTxt = (txt, col) => G.floats.push({ txt, col, x: sx(G.x, G.z), y: sy(1.9, G.z), life: 0.9 });
  function fight(foe, boss) { G.phase = 'fight'; G.fight = { a: G.n, b: foe.n || G.boss, a0: G.n, b0: foe.n || G.boss, t: 0, dur: boss ? 2.2 : 0.9, boss, foe }; sfx('hit'); }
  function step(dt) {
    G.t += dt; G.flash = Math.max(0, G.flash - dt * 2.5);
    G.floats.forEach(f => { f.life -= dt; f.y -= 40 * dt; }); G.floats = G.floats.filter(f => f.life > 0);
    G.parts.forEach(p => { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 700 * dt; }); G.parts = G.parts.filter(p => p.life > 0);
    G.shown += (G.n - G.shown) * Math.min(1, dt * 10); if (Math.abs(G.n - G.shown) < 0.5) G.shown = G.n;
    if (G.phase === 'run') {
      const dir = (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0); G.x = clamp(G.x + dir * dt * 2.4, -ROAD + 0.18, ROAD - 0.18);
      G.z += SPEED * dt;
      for (const r of G.rows) if (!r.hit && G.z >= r.z) { r.hit = true; const g = r.g[G.x < 0 ? 0 : 1], before = G.n; G.n = apply(g, G.n); const d = G.n - before; floatTxt(opTxt(g), d >= 0 ? '#8fd0ff' : '#ff8a8a'); burst(sx(G.x, G.z), sy(1, G.z), d >= 0 ? '#8fd0ff' : '#ff7070'); sfx(d >= 0 ? 'good' : 'pop'); G.flash = 0.2; if (G.n <= 0) { end(false); return; } }
      for (const e of G.enemies) if (!e.hit && G.z >= e.z - 1) { e.hit = true; fight(e, false); break; }
      if (G.phase === 'run' && G.z >= G.bossZ - 1.2) fight({ n: G.boss }, true);
    } else if (G.phase === 'fight') {
      const f = G.fight; f.t += dt; const u = clamp(f.t / f.dur, 0, 1), loss = Math.min(f.a0, f.b0) * u;
      f.a = f.a0 - loss; f.b = f.b0 - loss; G.shown = f.a; if (Math.random() < 0.5) burst(sx(0, G.z + 1.2), sy(0.8, G.z + 1.2), Math.random() < 0.5 ? '#ff8a3a' : '#d83a3a', 3);
      if (u >= 1) {
        if (f.a0 > f.b0) { G.n = Math.max(1, Math.round(f.a0 - f.b0)); G.shown = G.n; floatTxt(f.boss ? 'VICTORY!' : `−${f.b0}`, '#ffe080'); G.flash = 0.6; sfx('win'); if (f.boss) { end(true); } else { G.phase = 'run'; G.fight = null; } }
        else { G.n = 0; end(false); }
      }
    } else if (G.phase === 'win') { G.z += SPEED * 0.5 * dt; if (G.t - G.endT > 0.9 && ov.hidden) showEnd(true); }
    else if (G.phase === 'lose') { if (G.t - G.endT > 0.8 && ov.hidden) showEnd(false); }
    updHud();
  }
  function end(win) { G.phase = win ? 'win' : 'lose'; G.endT = G.t; if (win) { SV.level = G.L + 1; SV.best = Math.max(SV.best, SV.level); save(); } else sfx('hit'); }
  function showEnd(win) {
    ov.hidden = false;
    ov.innerHTML = win ? `<div class="rcard"><h2>Level ${G.L} cleared!</h2><p>${fmt(G.n)} of your tribe survived.</p><button class="btn" id="rhNext">Next level</button><button class="btn ghost" id="rhMenu">Menu</button></div>`
      : `<div class="rcard"><h2>${G.n <= 0 && G.fight ? 'Out-numbered' : 'Wiped out'}</h2><p>Pick the gates with the bigger numbers, and steer around the red ones.</p><button class="btn" id="rhAgain">Try again</button><button class="btn ghost" id="rhMenu">Menu</button></div>`;
    const q = s => ov.querySelector(s); if (win) q('#rhNext').onclick = () => start(SV.level); else q('#rhAgain').onclick = () => start(G.L); q('#rhMenu').onclick = menu;
  }
  function menu() {
    G = { ...genLevel(SV.level), z: 0, x: 0, n: START, shown: START, t: 0, phase: 'menu', fight: null, floats: [], parts: [], flash: 0 };
    ov.hidden = false; ov.innerHTML = `<div class="rcard"><h2>Tribe Rush</h2><p>Drag left and right to steer your tribe. Blue gates help, red gates hurt. Out-count the rival tribe at the end.</p><button class="btn" id="rhGo">Play level ${SV.level}</button>${SV.level > 1 ? '<button class="btn ghost" id="rhRe">Start over</button>' : ''}<p class="note">Best: level ${SV.best}</p></div>`;
    ov.querySelector('#rhGo').onclick = () => start(SV.level); const re = ov.querySelector('#rhRe'); if (re) re.onclick = () => { SV.level = 1; save(); menu(); };
    if (hud) hud.innerHTML = '';
  }

  // ---------- plumbing ----------
  function resize() { if (!cv) return; const r = root.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); W = Math.max(200, r.width); H = Math.max(300, r.height); cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); }
  function loop(ts) {
    if (!running) return; raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (ts - lastT) / 1000 || 0); lastT = ts;
    if (G) { if (G.phase !== 'menu') step(dt); else G.t += dt; draw(); }
  }
  function build() {
    root = document.createElement('div'); root.id = 'rushc'; root.hidden = true;
    root.innerHTML = '<canvas id="rushcv"></canvas><div class="rhud" id="rhHud"></div><button class="btn ghost sm rback" id="rhBack">← Games</button><div class="rov" id="rhOv" hidden></div>';
    document.body.appendChild(root); cv = root.querySelector('#rushcv'); cx = cv.getContext('2d'); ov = root.querySelector('#rhOv'); hud = root.querySelector('#rhHud');
    root.querySelector('#rhBack').onclick = () => { stop(); if (onExit) onExit(); };
    let dragX = null;
    cv.addEventListener('pointerdown', e => { dragX = e.clientX; try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } });
    cv.addEventListener('pointermove', e => { if (dragX == null || !G || G.phase !== 'run') return; const dx = e.clientX - dragX; dragX = e.clientX; G.x = clamp(G.x + dx / (sc(G.z) || 1) * 1.15, -ROAD + 0.18, ROAD - 0.18); });
    const up = () => { dragX = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    window.addEventListener('keydown', e => { keys[e.key] = true; }); window.addEventListener('keyup', e => { keys[e.key] = false; });
    window.addEventListener('resize', () => { if (running) resize(); });
  }
  function open() { if (!root) build(); root.hidden = false; document.body.classList.add('rhOn'); running = true; resize(); menu(); cancelAnimationFrame(raf); lastT = performance.now(); raf = requestAnimationFrame(loop); }
  function stop() { running = false; cancelAnimationFrame(raf); if (root) root.hidden = true; document.body.classList.remove('rhOn'); }
  return { open, stop };
}
