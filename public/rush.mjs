/* Tribe Rush: an endless three-lane shooter-runner. Self-contained: own DOM, own canvas, own storage key.
   Your tribe auto-fires down whichever lane it stands in. Side lanes: shoot the number gates to grow them, then run through to bank the people.
   Centre lane: rival tribes keep coming, shoot them down before they reach you. Weapon crates upgrade your guns. Exports exactly one name. */
export function createRush({ onExit } = {}) {
  const KEY = 'ryoft-rush-v2', ROAD = 1.4, LX = [-0.93, 0, 0.93], FAR = 62, START = 12;
  const WEAPONS = ['Sticks', 'Spears', 'Slingshots', 'Bows', 'Crossbows', 'Muskets', 'Cannons', 'Rocket Launchers', 'Thunder Cannons'];
  const UPS = [
    { id: 'rate', name: 'RAPID', desc: 'Faster firing', col: '#ffd24a' },
    { id: 'power', name: 'POWER', desc: 'Harder hits', col: '#ff7a4a' },
    { id: 'multi', name: 'DOUBLE', desc: 'Two shots per volley', col: '#7ad6ff' },
    { id: 'wide', name: 'WIDE', desc: 'Also hits the next lanes', col: '#b48bff' },
    { id: 'pierce', name: 'PIERCE', desc: 'Shots go through', col: '#7cff9a' },
    { id: 'recruit', name: 'RECRUITS', desc: '+10 people', col: '#ffffff' }
  ];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const load = () => { try { return Object.assign({ best: 0, bestT: 0, runs: 0 }, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { return { best: 0, bestT: 0, runs: 0 }; } };
  let SV = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(SV)); } catch (e) { /* ignore */ } };
  const sfx = n => { try { if (window.RYO && window.RYO.sfx) window.RYO.sfx(n); } catch (e) { /* ignore */ } };
  const fmt = n => { n = Math.floor(n); return n >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + 'K' : String(n); };

  let root, cv, cx, W = 360, H = 640, raf = 0, running = false, lastT = 0, G = null, ov, hud;

  // ---------- state ----------
  function fresh() {
    return { t: 0, run: 0, n: START, shown: START, lane: 1, x: 0, phase: 'play', objs: [], floats: [], parts: [], shots: [], flash: 0, shake: 0, score: 0, kills: 0, up: { rate: 0, power: 0, multi: 0, wide: 0, pierce: 0 }, nUp: 0,
      fireT: 0, enT: 2.0, gateT: 1.2, crateT: 14, gateSide: 0, banner: '', bannerT: 0, endT: 0, sfxT: 0 };
  }
  const rateOf = () => 3.2 + G.up.rate * 1.1;
  const dmgOf = () => (1 + G.up.power * 0.6) * (1 + G.n / 45);
  const diff = () => 1 + G.t / 26;
  const speedOf = () => Math.min(12, 5.2 + G.t * 0.035);

  function start() { G = fresh(); ov.hidden = true; bannerSet('Tap a lane to move. Shoot the gates, then run through them!', 4); updHud(); }
  function bannerSet(t, s = 2.4) { G.banner = t; G.bannerT = s; }
  function updHud() { if (!hud) return; hud.innerHTML = G && G.phase !== 'menu' ? `<span class="rs">${fmt(G.score)}</span><b>${fmt(G.shown)}</b><small>${WEAPONS[Math.min(WEAPONS.length - 1, G.nUp)]}</small>` : ''; }

  // ---------- spawning ----------
  function spawnEnemy() {
    const d = diff(), r = Math.random(), kind = r < 0.14 + Math.min(0.2, G.t / 400) ? 'tank' : r < 0.38 ? 'runner' : 'grunt';
    const base = 2 * Math.pow(d, 1.45), hp = Math.max(1, Math.round(base * (kind === 'tank' ? 4 : kind === 'runner' ? 0.7 : 1) * (0.85 + Math.random() * 0.3)));
    G.objs.push({ k: 'enemy', kind, lane: 1, d: FAR, hp, hp0: hp, sp: kind === 'runner' ? 1.5 : kind === 'tank' ? 0.7 : 1 });
  }
  function spawnGate() {
    const lane = G.gateSide ? 2 : 0; G.gateSide ^= 1;
    const neg = Math.random() < Math.min(0.35, G.t / 260), v = neg ? -Math.round(6 + Math.random() * 6 + G.t / 12) : 2 + Math.floor(Math.random() * 4 + G.t / 22);
    G.objs.push({ k: 'gate', lane, d: FAR, v, sp: 1 });
  }
  function spawnCrate() {
    const lane = Math.random() < 0.5 ? 0 : 2, u = UPS[Math.floor(Math.random() * UPS.length)];
    G.objs.push({ k: 'crate', lane, d: FAR, up: u, sp: 1 });
  }

  // ---------- shooting ----------
  function shoot() {
    const volley = 1 + G.up.multi, hitN = Math.max(1, Math.round(dmgOf())), lanes = G.up.wide ? [G.lane - 1, G.lane, G.lane + 1].filter(l => l >= 0 && l <= 2) : [G.lane];
    for (const ln of lanes) {
      const power = (ln === G.lane ? 1 : 0.5) * volley * hitN, hit = G.objs.filter(o => o.lane === ln && (o.k === 'enemy' || o.k === 'gate') && o.d > 0.6 && !o.dead).sort((a, b) => a.d - b.d);
      let left = 1 + G.up.pierce, endD = FAR;
      for (const o of hit) {
        if (left <= 0) break; left--; endD = o.d;
        if (o.k === 'enemy') { o.hp -= power; o.flash = 0.08; if (o.hp <= 0) { o.dead = true; G.kills++; G.score += 5 + Math.round(o.hp0 / 4); burstAt(o, '#d83a3a', 12); sfx('pop'); } }
        else { o.v += Math.max(1, Math.round(power * 0.5)); o.flash = 0.08; }
      }
      G.shots.push({ lane: ln, d: 1, end: Math.min(endD, 40), life: 1 });
    }
    if (G.t - G.sfxT > 0.22) { G.sfxT = G.t; sfx('blip'); }
  }
  const burstAt = (o, col, n = 10) => { const x = sx(LX[o.lane], o.d), y = sy(0.8, o.d); for (let i = 0; i < n; i++) G.parts.push({ x, y, vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 240, col, life: 0.6 + Math.random() * 0.4 }); };
  const floatAt = (lane, d, txt, col) => G.floats.push({ txt, col, x: sx(LX[lane], d), y: sy(1.8, d), life: 0.9 });

  // ---------- update ----------
  function step(dt) {
    G.t += dt; G.run += speedOf() * dt; G.flash = Math.max(0, G.flash - dt * 2.5); G.shake = Math.max(0, G.shake - dt * 3); G.bannerT -= dt;
    G.floats.forEach(f => { f.life -= dt; f.y -= 40 * dt; }); G.floats = G.floats.filter(f => f.life > 0);
    G.parts.forEach(p => { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 700 * dt; }); G.parts = G.parts.filter(p => p.life > 0);
    G.shots.forEach(s => { s.life -= dt * 7; s.d += (s.end - s.d) * Math.min(1, dt * 18); }); G.shots = G.shots.filter(s => s.life > 0);
    G.shown += (G.n - G.shown) * Math.min(1, dt * 10); if (Math.abs(G.n - G.shown) < 0.5) G.shown = G.n;
    G.x += (LX[G.lane] - G.x) * Math.min(1, dt * 12);
    const sp = speedOf();
    if (G.phase !== 'play') { if (G.t - G.endT > 0.9 && ov.hidden) showEnd(); updHud(); return; }
    G.enT -= dt; if (G.enT <= 0) { spawnEnemy(); G.enT = Math.max(0.45, (2.1 - G.t * 0.011) * (0.7 + Math.random() * 0.6)); if (G.t > 40 && Math.random() < 0.25) G.enT *= 0.45; }
    G.gateT -= dt; if (G.gateT <= 0) { spawnGate(); G.gateT = Math.max(3.4, 6.2 - G.t * 0.02) * (0.8 + Math.random() * 0.4); }
    G.crateT -= dt; if (G.crateT <= 0) { spawnCrate(); G.crateT = 20 + Math.random() * 8; }
    G.fireT -= dt; const iv = 1 / rateOf(); let guard = 0; while (G.fireT <= 0 && guard++ < 3) { shoot(); G.fireT += iv; }
    for (const o of G.objs) {
      o.d -= sp * (o.sp || 1) * dt; if (o.flash) o.flash = Math.max(0, o.flash - dt);
      if (o.d > 0.5 || o.done) continue;
      if (o.k === 'enemy' && !o.dead) { const dmg = Math.ceil(o.hp); G.n -= dmg; o.dead = true; G.flash = 0.5; G.shake = 0.6; floatAt(1, 0.8, `−${fmt(dmg)}`, '#ff8a8a'); burstAt({ lane: G.lane, d: 0.8 }, '#ff8a3a', 16); sfx('hit'); }
      else if (o.k === 'gate') { o.done = true; if (Math.abs(G.x - LX[o.lane]) < 0.4) { const v = Math.floor(o.v); G.n += v; if (v > 0) G.score += v; floatAt(o.lane, 0.8, (v >= 0 ? '+' : '') + fmt(v), v >= 0 ? '#8fd0ff' : '#ff8a8a'); burstAt({ lane: o.lane, d: 0.8 }, v >= 0 ? '#8fd0ff' : '#ff7070', 14); sfx(v >= 0 ? 'good' : 'hit'); G.flash = 0.2; } else floatAt(o.lane, 1, 'missed', '#ddd'); }
      else if (o.k === 'crate') { o.done = true; if (Math.abs(G.x - LX[o.lane]) < 0.4) takeUp(o.up); }
    }
    G.objs = G.objs.filter(o => o.d > -1 && !o.dead && !(o.done && o.d < 0.2));
    G.score += dt * 2;
    if (G.n <= 0) { G.n = 0; G.phase = 'lose'; G.endT = G.t; sfx('hit'); SV.runs++; if (G.score > SV.best) SV.best = Math.floor(G.score); if (G.t > SV.bestT) SV.bestT = Math.floor(G.t); save(); }
    updHud();
  }
  function takeUp(u) {
    if (u.id === 'recruit') G.n += 10; else G.up[u.id]++; G.nUp++; G.score += 25; sfx('win');
    bannerSet(`${u.name}! ${u.desc}`, 2.6); G.flash = 0.5; floatAt(G.lane, 1, u.name, u.col);
  }
  function showEnd() {
    ov.hidden = false;
    ov.innerHTML = `<div class="rcard"><h2>Your tribe fell</h2><p>You lasted <b>${Math.floor(G.t)}s</b>, shot down <b>${G.kills}</b> rivals and scored <b>${fmt(G.score)}</b>.</p><p class="note">Best score ${fmt(SV.best)}. Longest run ${SV.bestT}s.</p><button class="btn" id="rhAgain">Run again</button><button class="btn ghost" id="rhMenu">Menu</button></div>`;
    ov.querySelector('#rhAgain').onclick = start; ov.querySelector('#rhMenu').onclick = menu;
  }
  function menu() {
    G = fresh(); G.phase = 'menu'; ov.hidden = false;
    ov.innerHTML = `<div class="rcard"><h2>Tribe Rush</h2><p>Three lanes, endless rivals. <b>Side lanes:</b> shoot the number gates to grow them, then run through to add people. <b>Centre lane:</b> shoot the rival tribes before they trample you. Grab weapon crates. Tap a lane (or swipe) to move.</p><button class="btn" id="rhGo">Start the run</button><p class="note">Best score ${fmt(SV.best)}. Longest run ${SV.bestT}s.</p></div>`;
    ov.querySelector('#rhGo').onclick = start; if (hud) hud.innerHTML = '';
  }

  // ---------- projection (the camera never moves: objects carry their distance d) ----------
  const D0 = 5, FOC = () => H * 0.8, HOR = () => H * 0.26, CAMH = 3.4;
  const per = () => (W / 2 * 0.98) / ROAD / (FOC() / D0);
  const sx = (x, z) => W / 2 + x * (FOC() / (z + D0)) * per();
  const sy = (y, z) => HOR() + (CAMH - y) * (FOC() / (z + D0));
  const sc = z => FOC() / (z + D0) * per();

  // ---------- drawing ----------
  function pill(x, y, txt, col) {
    const fz = clamp(H * 0.03, 11, 24); cx.font = `800 ${fz}px system-ui,sans-serif`; const w = cx.measureText(txt).width + fz * 0.9;
    cx.fillStyle = col; cx.beginPath(); cx.roundRect(x - w / 2, y - fz * 0.8, w, fz * 1.5, fz * 0.75); cx.fill(); cx.strokeStyle = '#fff'; cx.lineWidth = 2; cx.stroke();
    cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(txt, x, y - fz * 0.05);
  }
  function drawCrowd(n, wx, z, col, dark, t, label, lcol, size, seed, flash) {
    const m = Math.min(Math.round(n), 130); if (m <= 0) return;
    const k = sc(z), px = sx(wx, z), py = sy(0, z), fs = Math.max(3, k * 0.24 * size), pts = [];
    for (let i = 0; i < m; i++) { const a = i * 2.399, rr = 0.075 * Math.sqrt(i + 1) * size; pts.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.8, i]); }
    pts.sort((a, b) => b[1] - a[1]);
    for (const [dx, dz, i] of pts) {
      const bob = Math.abs(Math.sin(t * 11 + (i + seed) * 1.7)) * fs * 0.28, x = px + dx * k, y = py + dz * k * 0.45 - bob;
      cx.fillStyle = 'rgba(0,0,0,.22)'; cx.beginPath(); cx.ellipse(x, py + dz * k * 0.45 + 1, fs * 0.45, fs * 0.16, 0, 0, 7); cx.fill();
      cx.fillStyle = flash ? '#fff' : dark; cx.fillRect(x - fs * 0.27, y - fs * 0.62, fs * 0.54, fs * 0.62);
      cx.fillStyle = flash ? '#fff' : col; cx.fillRect(x - fs * 0.27, y - fs * 0.62, fs * 0.54, fs * 0.4);
      cx.fillStyle = '#f2c9a0'; cx.beginPath(); cx.arc(x, y - fs * 0.82, fs * 0.28, 0, 7); cx.fill();
    }
    pill(px, py - (Math.sqrt(m) * 0.075 * 0.8 * size * k * 0.45) - fs * 1.4, label, lcol);
  }
  function drawGate(o) {
    const x0 = LX[o.lane] - 0.44, x1 = LX[o.lane] + 0.44, good = o.v >= 0, a = sx(x0, o.d), b = sx(x1, o.d), yb = sy(0, o.d), yt = sy(1.5, o.d);
    cx.fillStyle = o.flash ? 'rgba(255,255,255,.95)' : good ? 'rgba(40,130,255,.82)' : 'rgba(235,60,60,.82)'; cx.fillRect(a, yt, b - a, yb - yt);
    cx.fillStyle = good ? '#9fd0ff' : '#ffb0b0'; cx.fillRect(a, yt, b - a, Math.max(2, (yb - yt) * 0.07));
    cx.fillStyle = '#5a3a1e'; cx.fillRect(a - 2, yt, Math.max(2, (b - a) * 0.04), yb - yt); cx.fillRect(b - 2, yt, Math.max(2, (b - a) * 0.04), yb - yt);
    const v = Math.floor(o.v), txt = (v >= 0 ? '+' : '−') + Math.abs(v), fz = clamp((b - a) * 0.5, 9, 110); cx.font = `900 ${fz}px system-ui,sans-serif`; cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineWidth = Math.max(2, fz * 0.08); cx.strokeStyle = 'rgba(0,0,0,.55)';
    const tx = (a + b) / 2, ty = (yt + yb) / 2; cx.strokeText(txt, tx, ty); cx.fillText(txt, tx, ty);
  }
  function drawCrate(o) {
    const k = sc(o.d), x = sx(LX[o.lane], o.d), y = sy(0, o.d), s = k * 0.55, bob = Math.sin(G.t * 4) * s * 0.12;
    cx.fillStyle = 'rgba(0,0,0,.25)'; cx.beginPath(); cx.ellipse(x, y, s * 0.7, s * 0.2, 0, 0, 7); cx.fill();
    cx.fillStyle = '#7a5a2a'; cx.fillRect(x - s / 2, y - s * 1.1 + bob, s, s); cx.strokeStyle = o.up.col; cx.lineWidth = Math.max(2, s * 0.08); cx.strokeRect(x - s / 2, y - s * 1.1 + bob, s, s);
    cx.fillStyle = o.up.col; cx.fillRect(x - s / 2, y - s * 0.7 + bob, s, s * 0.14);
    const fz = clamp(s * 0.3, 8, 40); cx.font = `900 ${fz}px system-ui,sans-serif`; cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(o.up.name, x, y - s * 1.45 + bob);
  }
  function palm(side, z) {
    const x = sx(side * (ROAD + 0.9), z), y0 = sy(0, z), h = sc(z) * 2.6, tw = Math.max(2, sc(z) * 0.18);
    cx.fillStyle = '#6b4a2a'; cx.fillRect(x - tw / 2, y0 - h, tw, h);
    cx.fillStyle = '#2f8a3e'; for (let k = 0; k < 5; k++) { const l = h * 0.5, dir = k - 2; cx.beginPath(); cx.moveTo(x, y0 - h); cx.quadraticCurveTo(x + dir * l * 0.5, y0 - h - l * 0.5, x + dir * l * 0.9, y0 - h + l * 0.2); cx.lineTo(x, y0 - h + tw); cx.fill(); }
  }
  function draw() {
    const t = G.t, sh = G.shake > 0 ? (Math.random() - 0.5) * 8 * G.shake : 0; cx.save(); cx.translate(sh, sh * 0.5); cx.clearRect(-10, -10, W + 20, H + 20);
    const gr = cx.createLinearGradient(0, 0, 0, HOR() + 30); gr.addColorStop(0, '#5ec6d6'); gr.addColorStop(1, '#f6e7b4'); cx.fillStyle = gr; cx.fillRect(0, 0, W, HOR() + 30);
    cx.fillStyle = '#2f8a3e'; cx.fillRect(0, HOR(), W, H - HOR());
    cx.fillStyle = '#1f5a34'; cx.beginPath(); cx.moveTo(0, HOR() + 2); for (let i = 0; i <= 8; i++) cx.lineTo(W * i / 8, HOR() - 12 - (i % 2) * 14); cx.lineTo(W, HOR() + 2); cx.fill();
    const zn = -4.2, zf = 140; cx.fillStyle = '#e4cf93'; cx.beginPath(); cx.moveTo(sx(-ROAD, zn), sy(0, zn)); cx.lineTo(sx(-ROAD, zf), sy(0, zf)); cx.lineTo(sx(ROAD, zf), sy(0, zf)); cx.lineTo(sx(ROAD, zn), sy(0, zn)); cx.fill();
    if (G.phase === 'play') { const l = G.lane; cx.fillStyle = 'rgba(255,255,255,.16)'; cx.beginPath(); cx.moveTo(sx(LX[l] - 0.46, zn), sy(0, zn)); cx.lineTo(sx(LX[l] - 0.46, zf), sy(0, zf)); cx.lineTo(sx(LX[l] + 0.46, zf), sy(0, zf)); cx.lineTo(sx(LX[l] + 0.46, zn), sy(0, zn)); cx.fill(); }
    cx.fillStyle = '#b89c5c'; const off = G.run % 4;
    for (let z0 = -off - 4; z0 < 140; z0 += 4) { const z1 = z0 + 2; if (z0 < zn + 0.3) continue; for (const dxv of [-0.466, 0.466]) { cx.beginPath(); cx.moveTo(sx(dxv - 0.025, z0), sy(0, z0)); cx.lineTo(sx(dxv + 0.025, z0), sy(0, z0)); cx.lineTo(sx(dxv + 0.025, z1), sy(0, z1)); cx.lineTo(sx(dxv - 0.025, z1), sy(0, z1)); cx.fill(); } }
    const things = [], po = G.run % 9;
    for (let z = -po; z < 140; z += 9) { things.push({ d: z, k: 'palm', s: -1 }); things.push({ d: z + 4.5, k: 'palm', s: 1 }); }
    G.objs.forEach(o => { if (!o.dead) things.push(o); }); things.push({ d: 0, k: 'me' }); things.sort((a, b) => b.d - a.d);
    for (const o of things) {
      if (o.d < -1 || o.d > 140) continue;
      if (o.k === 'palm') { if (o.d > -0.5) palm(o.s, o.d); }
      else if (o.k === 'gate') drawGate(o);
      else if (o.k === 'crate') drawCrate(o);
      else if (o.k === 'enemy') drawCrowd(Math.min(o.hp, o.kind === 'tank' ? 60 : 30), 0, o.d, o.kind === 'tank' ? '#8a2a8a' : o.kind === 'runner' ? '#e8742a' : '#d83a3a', o.kind === 'tank' ? '#4a1450' : '#7a1d1d', t, fmt(Math.ceil(o.hp)), o.kind === 'tank' ? '#8a2a8a' : '#d83a3a', o.kind === 'tank' ? 1.5 : 1, o.d * 3, o.flash > 0);
      else if (o.k === 'me') drawCrowd(G.shown, G.x, 0.01, '#ff8a3a', '#7a3a10', t, fmt(G.shown), '#2f7dff', 1, 0, false);
    }
    G.shots.forEach(s => { cx.strokeStyle = `rgba(255,236,150,${clamp(s.life, 0, 1)})`; cx.lineWidth = Math.max(2, sc(2) * 0.05); cx.beginPath(); cx.moveTo(sx(LX[s.lane], 0.6), sy(0.9, 0.6)); cx.lineTo(sx(LX[s.lane], s.d), sy(0.9, s.d)); cx.stroke(); });
    cx.textAlign = 'center'; cx.textBaseline = 'middle';
    G.floats.forEach(f => { cx.globalAlpha = clamp(f.life * 1.6, 0, 1); cx.font = `900 ${clamp(H * 0.045, 16, 36)}px system-ui,sans-serif`; cx.fillStyle = f.col; cx.strokeStyle = 'rgba(0,0,0,.6)'; cx.lineWidth = 4; cx.strokeText(f.txt, f.x, f.y); cx.fillText(f.txt, f.x, f.y); cx.globalAlpha = 1; });
    G.parts.forEach(p => { cx.globalAlpha = clamp(p.life * 2, 0, 1); cx.fillStyle = p.col; cx.fillRect(p.x, p.y, 4, 4); }); cx.globalAlpha = 1;
    if (G.flash > 0) { cx.fillStyle = `rgba(255,255,255,${G.flash * 0.35})`; cx.fillRect(-10, -10, W + 20, H + 20); }
    if (G.bannerT > 0 && G.phase === 'play') { cx.globalAlpha = clamp(G.bannerT, 0, 1); cx.font = `800 ${clamp(H * 0.03, 13, 22)}px system-ui,sans-serif`; cx.fillStyle = '#fff'; cx.strokeStyle = 'rgba(0,0,0,.65)'; cx.lineWidth = 4; cx.strokeText(G.banner, W / 2, H * 0.14); cx.fillText(G.banner, W / 2, H * 0.14); cx.globalAlpha = 1; }
    if (G.phase === 'play') { cx.fillStyle = 'rgba(255,255,255,.6)'; cx.font = `700 ${clamp(H * 0.024, 10, 16)}px system-ui,sans-serif`; ['GATES', 'RIVALS', 'GATES'].forEach((tx, i) => cx.fillText(tx, sx(LX[i], 0.2), H - H * 0.03)); }
    cx.restore();
  }

  // ---------- plumbing ----------
  const setLane = l => { if (G && G.phase === 'play') G.lane = clamp(l, 0, 2); };
  function resize() { if (!cv) return; const r = root.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); W = Math.max(200, r.width); H = Math.max(300, r.height); cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); }
  function loop(ts) {
    if (!running) return; raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (ts - lastT) / 1000 || 0); lastT = ts;
    if (G) { if (G.phase !== 'menu') step(dt); else { G.t += dt; G.run += 2 * dt; } draw(); }
  }
  function build() {
    root = document.createElement('div'); root.id = 'rushc'; root.hidden = true;
    root.innerHTML = '<canvas id="rushcv"></canvas><div class="rhud" id="rhHud"></div><button class="btn ghost sm rback" id="rhBack">← Games</button><div class="rov" id="rhOv" hidden></div>';
    document.body.appendChild(root); cv = root.querySelector('#rushcv'); cx = cv.getContext('2d'); ov = root.querySelector('#rhOv'); hud = root.querySelector('#rhHud');
    root.querySelector('#rhBack').onclick = () => { stop(); if (onExit) onExit(); };
    let sX = null, moved = false;
    cv.addEventListener('pointerdown', e => { sX = e.clientX; moved = false; try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } });
    cv.addEventListener('pointermove', e => { if (sX == null || !G) return; const dx = e.clientX - sX; if (Math.abs(dx) > 34) { setLane(G.lane + (dx > 0 ? 1 : -1)); sX = e.clientX; moved = true; } });
    cv.addEventListener('pointerup', e => { if (sX != null && !moved && G) { const r = cv.getBoundingClientRect(), f = (e.clientX - r.left) / r.width; setLane(f < 0.34 ? 0 : f > 0.66 ? 2 : 1); } sX = null; });
    cv.addEventListener('pointercancel', () => { sX = null; });
    window.addEventListener('keydown', e => { if (!running || !G) return; if (e.key === 'ArrowLeft' || e.key === 'a') setLane(G.lane - 1); else if (e.key === 'ArrowRight' || e.key === 'd') setLane(G.lane + 1); else if (e.key === 'ArrowUp' || e.key === 'w') setLane(1); });
    window.addEventListener('resize', () => { if (running) resize(); });
  }
  function open() { if (!root) build(); root.hidden = false; document.body.classList.add('rhOn'); running = true; resize(); menu(); cancelAnimationFrame(raf); lastT = performance.now(); raf = requestAnimationFrame(loop); }
  function stop() { running = false; cancelAnimationFrame(raf); if (root) root.hidden = true; document.body.classList.remove('rhOn'); }
  return { open, stop };
}
