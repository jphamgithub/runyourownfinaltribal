/* Tribe Rush v3: an endless three-lane shooter-runner with bosses, events, power-ups and a tribe camp whose progress follows your login.
   Your tribe auto-fires down whichever lane it stands in. Side lanes: shoot the number gates to grow them, then run through to bank the people.
   Centre lane: rival tribes keep coming. Crates upgrade your guns. Every minute or so a boss arrives. Pearls buy permanent upgrades at the camp.
   Self-contained: own DOM, canvas and storage key. Exports exactly one name. */
export function createRush({ onExit } = {}) {
  const KEY = 'ryoft-rush-v3', OLD = 'ryoft-rush-v2', ROAD = 1.4, LX = [-0.93, 0, 0.93], FAR = 62, START = 12, DOCK = 19;
  const WEAPONS = ['Sticks', 'Spears', 'Slingshots', 'Bows', 'Crossbows', 'Muskets', 'Cannons', 'Rocket Launchers', 'Thunder Cannons'];
  const TIER = ['#ffec96', '#ffd24a', '#ffb84a', '#ff9a4a', '#ff7a4a', '#ff5a6a', '#d070ff', '#70c8ff', '#ffffff'];
  const UPS = [
    { id: 'rate', name: 'RAPID', desc: 'Faster firing', col: '#ffd24a' },
    { id: 'power', name: 'POWER', desc: 'Harder hits', col: '#ff7a4a' },
    { id: 'multi', name: 'DOUBLE', desc: 'Two shots per volley', col: '#7ad6ff' },
    { id: 'wide', name: 'WIDE', desc: 'Also hits the next lanes', col: '#b48bff' },
    { id: 'pierce', name: 'PIERCE', desc: 'Shots go through', col: '#7cff9a' },
    { id: 'recruit', name: 'RECRUITS', desc: '+10 people', col: '#ffffff' },
    { id: 'shield', name: 'SHIELD', desc: 'Blocks the next hit', col: '#7fe3ff' },
    { id: 'bomb', name: 'COCONUT BOMB', desc: 'Blasts every rival on screen', col: '#ff5a3a' },
    { id: 'freeze', name: 'FREEZE', desc: 'Everything crawls for 6s', col: '#a8e8ff' },
    { id: 'over', name: 'OVERDRIVE', desc: 'Double fire rate for 9s', col: '#ffe14a' },
    { id: 'laser', name: 'LASER', desc: 'A piercing beam for 8s', col: '#ff6aff' },
    { id: 'billion', name: 'BILLION BURST', desc: 'A billion bullets, launched', col: '#ffd700' }
  ];
  const CAP = { rate: 10, power: 12, multi: 4, wide: 1, pierce: 5 };
  const CAMP = [
    { id: 'crew', name: 'Bigger crew', desc: '+2 people at the start', base: 15, max: 8 },
    { id: 'arms', name: 'Better arms', desc: 'Start with upgraded weapons', base: 40, max: 8 },
    { id: 'shield', name: 'Tribe shields', desc: 'Start with a shield', base: 30, max: 5 },
    { id: 'luck', name: 'Lucky crates', desc: 'Crates arrive sooner', base: 25, max: 8 },
    { id: 'haul', name: 'Pearl diver', desc: '+15% pearls', base: 25, max: 8 }
  ];
  const BOSSES = [{ type: 'chief', name: 'The Warlord' }, { type: 'crab', name: 'The Giant Crab' }, { type: 'tiki', name: 'Tiki Colossus' }, { type: 'shaman', name: 'Storm Shaman' }];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const blank = () => ({ best: 0, bestT: 0, bestBoss: 0, runs: 0, bosses: 0, pearls: 0, rev: 0, lv: { crew: 0, arms: 0, shield: 0, luck: 0, haul: 0 } });
  const clean = o => {
    const b = blank(); if (!o || typeof o !== 'object') return b; const n = (v, hi) => clamp(Math.floor(Number(v)) || 0, 0, hi), lv = o.lv || {};
    b.best = n(o.best, 9e15); b.bestT = n(o.bestT, 86400); b.bestBoss = n(o.bestBoss, 999); b.runs = n(o.runs, 1e6); b.bosses = n(o.bosses, 1e5); b.pearls = n(o.pearls, 9e11); b.rev = n(o.rev, 1e9);
    for (const c of CAMP) b.lv[c.id] = n(lv[c.id], c.max); return b;
  };
  const merge = (a, b) => {
    const r = blank(), pick = a.rev > b.rev || (a.rev === b.rev && a.pearls >= b.pearls) ? a : b;
    for (const k of ['best', 'bestT', 'bestBoss', 'runs', 'bosses', 'rev']) r[k] = Math.max(a[k], b[k]); r.pearls = pick.pearls; for (const c of CAMP) r.lv[c.id] = Math.max(a.lv[c.id], b.lv[c.id]); return r;
  };
  const load = () => {
    try { const v = JSON.parse(localStorage.getItem(KEY)); if (v) return clean(v); } catch (e) { /* ignore */ }
    try { const o = JSON.parse(localStorage.getItem(OLD)); if (o) { const b = blank(); b.best = clean({ best: o.best }).best; b.bestT = clean({ bestT: o.bestT }).bestT; b.runs = clean({ runs: o.runs }).runs; return b; } } catch (e) { /* ignore */ }
    return blank();
  };
  const PK = KEY + '-p', SPDS = [1, 1.5, 2, 5, 10, 25, 100];
  const PREF = (() => { try { const v = JSON.parse(localStorage.getItem(PK)); return { spd: SPDS.includes(v.spd) ? v.spd : 1, dif: [0, 1, 2].includes(v.dif) ? v.dif : 0, auto: v.auto !== false }; } catch (e) { return { spd: 1, dif: 0, auto: true }; } })();
  const savePref = () => { try { localStorage.setItem(PK, JSON.stringify(PREF)); } catch (e) { /* ignore */ } };
  let SV = load(), acct = false, netBusy = false, netDirty = false, netTry = 0;
  const saveLocal = () => { try { localStorage.setItem(KEY, JSON.stringify(SV)); } catch (e) { /* ignore */ } };
  async function flush() {
    if (netBusy || !netDirty || !acct) return; netBusy = true; netDirty = false;
    try {
      const r = await fetch('/api/rush/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ save: SV }) });
      if (r.status === 429) netDirty = true; else if (r.status === 401) acct = false; else if (r.ok) { const j = await r.json(); if (j && j.save) { const m = merge(SV, clean(j.save)); if (JSON.stringify(m) !== JSON.stringify(SV)) { SV = m; saveLocal(); } } netTry = 0; } else netDirty = true;
    } catch (e) { netDirty = true; }
    netBusy = false; if (netDirty && netTry++ < 6) setTimeout(flush, 2500);
  }
  const persist = () => { saveLocal(); if (acct) { netDirty = true; flush(); } };
  async function sync() {
    try {
      const r = await fetch('/api/rush', { credentials: 'same-origin', cache: 'no-store' }); const j = await r.json(); acct = !!(j && j.me);
      if (acct) { let su = ''; try { su = localStorage.getItem(KEY + '-u') || ''; } catch (e) { /* ignore */ } const other = su && j.uid && su !== j.uid; SV = other ? clean(j.save) : (j.save ? merge(SV, clean(j.save)) : SV); try { localStorage.setItem(KEY + '-u', j.uid || ''); } catch (e) { /* ignore */ } saveLocal(); netDirty = true; flush(); }
    } catch (e) { /* offline: local only */ }
    if (G && G.phase === 'menu' && running) menu();
  }
  const sfx = n => { try { if (window.RYO && window.RYO.sfx) window.RYO.sfx(n); } catch (e) { /* ignore */ } };
  const fmt = n => { n = Math.floor(n); if (!Number.isFinite(n)) return '∞'; if (n < 10000) return String(n); const U = ['K', 'M', 'B', 'T', 'Qa', 'Qi']; let i = -1, v = n; while (v >= 1000 && i < U.length - 1) { v /= 1000; i++; } return (v >= 100 ? v.toFixed(0) : v.toFixed(1)).replace(/\.0$/, '') + U[i]; };
  const campCost = (c, lv) => Math.round(c.base * Math.pow(1.6, lv));

  let setSpd = () => {}, root, cv, cx, W = 360, H = 640, raf = 0, running = false, lastT = 0, G = null, ov, hud;

  // ---------- state ----------
  function fresh() {
    const L = SV.lv, n = START + 2 * L.crew;
    return { rsh: Math.max(4, n * 0.3), rq: 9, lost: 0, rfull: true, t: 0, run: 0, n, shown: n, lane: 1, x: 0, phase: 'play', objs: [], floats: [], parts: [], shots: [], strikes: [], bul: [], muz: 0, flash: 0, shake: 0, score: 0, kills: 0, combo: 0, pearls: 0,
      up: { rate: Math.floor(L.arms / 2), power: Math.ceil(L.arms / 2), multi: 0, wide: 0, pierce: 0 }, nUp: L.arms, shield: L.shield, laser: 0, over: 0, freeze: 0,
      fireT: 0, enT: 2.0, gateT: 1.2, crateT: 12, pearlT: 5, gateSide: 0, banner: '', bannerT: 0, big: '', bigSub: '', bigT: 0, endT: 0, sfxT: 0,
      boss: null, bossN: 0, bossAt: 45, eventT: 24, ev: null, wave: 1, banked: false, burst: null, billT: 55 };
  }
  const rateOf = () => (3.2 + G.up.rate * 1.1) * (G.over > 0 ? 1.9 : 1);
  const NMAX = 1e12, dmgOf = () => (1 + G.up.power * 0.6) * (1 + Math.min(G.n, 1e9) / 45) * (G.laser > 0 ? 1.5 : 1);
  const DM = () => [1, 1.4, 1.9][PREF.dif];
  const diff = () => 1 + G.t / 20;
  const speedOf = () => Math.min(15, 5.8 + G.t * 0.045) * (1 + 0.06 * PREF.dif);
  const mult = () => Math.min(3, 1 + Math.floor(G.combo / 8) * 0.25);
  const haul = () => (1 + 0.15 * SV.lv.haul) * [1, 1.5, 2][PREF.dif] * (1 + Math.min(2, PREF.spd - 1));

  let fireHeld = 0, stickTick = null;
  function start() { fireHeld = 0; G = fresh(); ov.hidden = true; bannerSet('Tap a lane to move. Shoot the gates, then run through them!', 4); updHud(); }
  function bannerSet(t, s = 2.4) { G.banner = t; G.bannerT = s; }
  function bigAt(t, sub = '', s = 2.6) { G.big = t; G.bigSub = sub; G.bigT = s; }
  function updHud() { if (!hud) return; hud.innerHTML = G && G.phase !== 'menu' ? `<span class="rs">${fmt(G.score)}${mult() > 1 ? ' x' + mult() : ''}</span><b>${fmt(G.shown)}</b><small>${WEAPONS[Math.min(WEAPONS.length - 1, G.nUp)]}</small>` : ''; }

  // ---------- spawning ----------
  function spawnEnemy(lane = 1, force, hpMul = 1) {
    const d = diff(), t = G.t, r = Math.random();
    let kind = force;
    if (!kind) kind = lane !== 1 ? (r < 0.4 ? 'runner' : 'grunt') : (r < 0.14 + Math.min(0.2, t / 400) && t > 18) ? 'tank' : r < 0.38 ? 'runner' : (t > 25 && r < 0.46) ? 'bomber' : (t > 30 && r < 0.54 && G.objs.filter(o => o.kind === 'archer' && !o.dead).length < 2) ? 'archer' : (t > 35 && r < 0.64) ? 'charger' : (t > 45 && r < 0.74) ? 'splitter' : 'grunt';
    const base = 2.1 * DM() * Math.pow(d, 1.45), m = { tank: 4, runner: 0.7, bomber: 1.3, archer: 1.1, grunt: 1, charger: 1.6, splitter: 1.5 }[kind], hp = Math.max(1, Math.round(base * m * hpMul * (0.85 + Math.random() * 0.3)));
    G.objs.push({ k: 'enemy', kind, lane, d: FAR, hp, hp0: hp, sp: { runner: 1.5, tank: 0.7, archer: 1, bomber: 1.05, grunt: 1, charger: 0.9, splitter: 0.95 }[kind], fire: 2.2 });
  }
  function spawnGate() {
    const lane = G.gateSide ? 2 : 0; G.gateSide ^= 1;
    const neg = Math.random() < Math.min(0.45, 0.08 + G.t / 200), v = neg ? -Math.round(6 + Math.random() * 6 + G.t / 9) : 2 + Math.floor(Math.random() * 3 + G.t / 28);
    G.objs.push({ k: 'gate', lane, d: FAR, v, sp: 1 });
  }
  function spawnCrate(lane, special) { const pool = UPS.filter(x => x.id !== 'billion'), u = special ? UPS.find(x => x.id === 'billion') : pool[Math.floor(Math.random() * pool.length)]; G.objs.push({ k: 'crate', lane: lane == null ? (Math.random() < 0.5 ? 0 : 2) : lane, d: FAR, up: u, sp: 1 }); }
  function spawnPearls(lane, n = 4) { for (let i = 0; i < n; i++) G.objs.push({ k: 'pearl', lane, d: FAR + i * 2.2, sp: 1 }); }
  function spawnProj(kind, lane, d, v, hp, dmg) { G.objs.push({ k: 'proj', kind, lane, d, v, hp, hp0: hp, dmg }); }
  const hitDmg = f => Math.max(3, Math.ceil(G.n * f));

  // ---------- combat helpers ----------
  const burstAt = (o, col, n = 10) => { const x = sx(LX[o.lane], o.d), y = sy(0.8, o.d); for (let i = 0; i < n; i++) G.parts.push({ x, y, vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 240, col, life: 0.6 + Math.random() * 0.4 }); };
  const floatAt = (lane, d, txt, col) => G.floats.push({ txt, col, x: sx(LX[lane], d), y: sy(1.8, d), life: 0.9 });
  function hurt(a) {
    if (G.burst) return;
    if (G.shield > 0) { G.shield--; floatAt(G.lane, 0.8, 'BLOCKED', '#9fe0ff'); burstAt({ lane: G.lane, d: 0.8 }, '#9fe0ff', 16); G.flash = 0.35; sfx('good'); return; }
    G.rq = 0; G.rfull = false;
    if (G.rsh > 0) {   // Halo style: a recharging energy shield soaks the hit first
      const ab = Math.min(a, G.rsh); G.rsh -= ab; a -= ab; G.flash = 0.3; burstAt({ lane: G.lane, d: 0.8 }, '#7fe3ff', 10);
      if (G.rsh <= 0.001) { G.rsh = 0; floatAt(G.lane, 1.2, 'SHIELD DOWN', '#ff9a9a'); sfx('hurt'); } else sfx('pop');
      if (a <= 0) return;
    }
    G.lost = Math.min(1e9, G.lost + a);
    G.n -= a; G.combo = 0; G.flash = 0.5; G.shake = 0.6; floatAt(G.lane, 0.8, `−${fmt(a)}`, '#ff8a8a'); burstAt({ lane: G.lane, d: 0.8 }, '#ff8a3a', 16); sfx('hit');
  }
  function addPearls(n, lane, d) { const v = Math.max(1, Math.round(n * haul())); G.pearls += v; if (lane != null) floatAt(lane, d, `+${v}`, '#ffe9a0'); }
  function kill(o) {
    if (o.dead) return; o.dead = true;
    if (o.k === 'proj') { burstAt(o, '#cccccc', 6); return; }
    G.kills++; G.combo++; G.score += (5 + Math.round(o.hp0 / 4)) * mult(); burstAt(o, o.kind === 'bomber' ? '#ffd24a' : '#d83a3a', 12); sfx('pop');
    if (o.kind === 'tank') addPearls(3, o.lane, o.d); else if (Math.random() < 0.15) addPearls(1, o.lane, o.d);
    if (o.kind === 'splitter') { for (let i = 0; i < 2; i++) { spawnEnemy(o.lane, 'runner', 0.5); const q = G.objs[G.objs.length - 1]; q.d = o.d + 0.6 + i * 1.2; } floatAt(o.lane, o.d, 'SPLIT', '#ffb84a'); }
    if (o.kind === 'bomber') {
      floatAt(o.lane, o.d, 'BOOM', '#ffd24a'); G.shake = Math.max(G.shake, 0.4);
      for (const q of G.objs) if (!q.dead && (q.k === 'enemy' || q.k === 'proj') && Math.abs(q.d - o.d) < 7) { q.hp -= o.hp0 * 1.2; if (q.hp <= 0) kill(q); }
      if (G.boss && Math.abs(G.boss.d - o.d) < 7) G.boss.hp -= G.boss.hp0 * 0.02;
    }
  }
  function bomb() {
    G.flash = 0.9; G.shake = 1; sfx('boom');
    for (const q of G.objs) if (!q.dead && (q.k === 'enemy' || q.k === 'proj')) { q.hp -= Math.max(q.hp0 * 0.6, 8); if (q.hp <= 0) kill(q); else q.flash = 0.2; }
    if (G.boss) { G.boss.hp -= G.boss.hp0 * 0.06; G.boss.flash = 0.3; }
  }

  // ---------- shooting ----------
  function shoot() {
    const volley = 1 + G.up.multi, hitN = Math.max(1, Math.round(dmgOf())), laser = G.laser > 0, lanes = G.up.wide ? [G.lane - 1, G.lane, G.lane + 1].filter(l => l >= 0 && l <= 2) : [G.lane];
    for (const ln of lanes) {
      const power = (ln === G.lane ? 1 : 0.5) * volley * hitN, hit = G.objs.filter(o => o.lane === ln && (o.k === 'enemy' || o.k === 'gate' || o.k === 'proj' || o.k === 'boss') && o.d > 0.6 && o.d < FAR && !o.dead).sort((a, b) => a.d - b.d);
      let left = laser ? 99 : 1 + G.up.pierce, endD = FAR;
      for (const o of hit) {
        if (left <= 0) break; left--; endD = o.d;
        if (o.k === 'gate') { o.v += Math.max(1, Math.round(power * 0.5)); o.flash = 0.08; continue; }
        o.hp -= power; o.flash = 0.08;
        if (o.hp <= 0) { if (o.k === 'boss') killBoss(o); else kill(o); }
      }
      if (laser) G.shots.push({ lane: ln, d: 1, end: Math.min(endD, 40), life: 1, col: '#ff8aff', w: 3.2 });
      const nb = Math.min(7, 1 + Math.floor(Math.sqrt(G.n) / 1.6)), col = TIER[Math.min(TIER.length - 1, G.nUp)];
      for (let i = 0; i < nb; i++) G.bul.push({ lane: ln, ox: (Math.random() - 0.5) * 0.5, d: 0.6 + Math.random() * 0.4, end: Math.min(endD, 45), col });
      G.muz = 0.07;
    }
    if (G.t - G.sfxT > 0.08) { G.sfxT = G.t; sfx('gun'); }
  }

  function burstStep(dt) {
    const B = G.burst, spend = Math.min(B.ammo, 6.7e7 * dt); B.ammo -= spend; B.front = Math.min(FAR + 6, B.front + 75 * dt); G.muz = 0.07;
    for (let ln = 0; ln < 3; ln++) {
      let budget = spend / 3;
      const tg = G.objs.filter(o => o.lane === ln && !o.dead && o.d <= B.front && o.d > 0.3 && (o.k === 'enemy' || o.k === 'proj' || o.k === 'boss' || o.k === 'gate')).sort((a, b) => a.d - b.d);
      for (const o of tg) {
        if (o.k === 'gate') { o.v += 2; o.flash = 0.05; continue; }
        if (budget <= 0) break; const dmg = Math.min(budget, o.hp); o.hp -= dmg; budget -= dmg; o.flash = 0.08;
        if (o.hp <= 0) { if (o.k === 'boss') killBoss(o); else kill(o); }
      }
      if (G.bul.length < 500) for (let i = 0; i < 6; i++) G.bul.push({ lane: ln, ox: (Math.random() - 0.5) * 0.7, d: 0.6 + Math.random() * 3, end: Math.min(B.front, 55), col: i % 2 ? '#ffd700' : '#fff6b0' });
    }
    if (G.t - G.sfxT > 0.05) { G.sfxT = G.t; sfx('gun'); }
    if (B.ammo <= 0) { G.burst = null; bannerSet('Out of bullets', 2.5); sfx('good'); }
  }

  // ---------- bosses ----------
  function spawnBoss() {
    const def = BOSSES[G.bossN % 4], cyc = Math.floor(G.bossN / 4), name = (['', 'Elder ', 'Ancient ', 'Mythic '][Math.min(3, cyc)]) + def.name;
    const hp = Math.round(130 * DM() * (1 + 0.8 * G.bossN) * (1 + G.t / 200));
    const b = { k: 'boss', type: def.type, name, hp, hp0: hp, d: FAR, lane: 1, px: LX[1], state: 'in', t: 0, flash: 0, a1: 2.2, a2: 5, tl: 1, tlT: 2.4, wind: 0, rage: false };
    G.objs.push(b); G.boss = b; G.ev = null; G.eventT = 30; bigAt('BOSS', name, 3.2); bannerSet('Shoot it. Dodge what it throws!', 4); G.shake = 0.8; sfx('boom');
  }
  function bossStep(b, dt, fz) {
    b.t += dt; b.flash = Math.max(0, b.flash - dt); b.wind = Math.max(0, b.wind - dt); const hpf = b.hp / b.hp0;
    if (hpf < 0.5 && !b.rage) { b.rage = true; bigAt('ENRAGED', b.name, 1.8); G.shake = 0.7; sfx('boom'); }
    if (b.state === 'in') { b.d -= 7 * dt; if (b.d <= DOCK) { b.d = DOCK; b.state = 'fight'; b.t = 0; } return; }
    if (b.t > 30) { b.d -= 0.8 * dt * fz; if (b.d <= 2) { hurt(Math.ceil(G.n * 0.4)); b.d = DOCK; b.t = 24; bigAt('SHOVED BACK', '', 1.6); } }
    const rate = (b.rage ? 0.7 : 1) * (1 - 0.06 * PREF.dif) * Math.max(0.6, 1 - 0.04 * G.bossN); b.a1 -= dt * fz; b.a2 -= dt * fz;
    const cur = Math.round(clamp((b.px + 0.93) / 0.93, 0, 2)); b.lane = cur;
    if (b.type === 'chief') {
      b.px += (LX[1] - b.px) * Math.min(1, dt * 3);
      if (b.a1 <= 0) { b.a1 = 3.4 * rate; for (let i = 0; i < (b.rage ? 3 : 2); i++) { spawnEnemy(1, 'grunt', 0.55); G.objs[G.objs.length - 1].d = b.d - 0.6 - i * 1.4; } }
      if (b.a2 <= 0) { b.a2 = 6.5 * rate; const safe = Math.floor(Math.random() * 3); b.wind = 0.8; bannerSet('WAR CRY! Find the safe lane', 2); for (let ln = 0; ln < 3; ln++) if (ln !== safe) spawnProj('rock', ln, b.d - 0.5, 7, 3 + G.bossN * 2, hitDmg(0.1)); }
    } else if (b.type === 'crab') {
      b.tlT -= dt; if (b.tlT <= 0) { b.tlT = 2.4 * rate; let n; do { n = Math.floor(Math.random() * 3); } while (n === b.tl); b.tl = n; }
      b.px += (LX[b.tl] - b.px) * Math.min(1, dt * 2.2);
      if (b.a1 <= 0) { b.a1 = 1.6 * rate; b.wind = 0.4; spawnProj('arrow', cur, b.d - 0.5, 10, 2, hitDmg(0.06)); }
      if (b.a2 <= 0) { b.a2 = 7 * rate; spawnEnemy(cur, 'runner', 0.6); G.objs[G.objs.length - 1].d = b.d - 0.6; }
    } else if (b.type === 'tiki') {
      b.px += (LX[1] - b.px) * Math.min(1, dt * 3);
      if (b.a1 <= 0) { b.a1 = (1.1 + 1.2 * hpf) * (b.rage ? 0.85 : 1); b.wind = 0.5; spawnProj('rock', G.lane, b.d - 0.5, 8.5, 3 + G.bossN * 2, hitDmg(0.1)); if (b.rage) spawnProj('rock', Math.floor(Math.random() * 3), b.d - 0.5, 8.5, 3 + G.bossN * 2, hitDmg(0.1)); }
      if (b.a2 <= 0) { b.a2 = 9 * rate; for (let ln = 0; ln < 3; ln += 2) spawnPearls(ln, 3); }
    } else {
      b.tlT -= dt; if (b.tlT <= 0) { b.tlT = 3 * rate; let n; do { n = Math.floor(Math.random() * 3); } while (n === b.tl); b.tl = n; }
      b.px += (LX[b.tl] - b.px) * Math.min(1, dt * 1.8);
      if (b.a1 <= 0) { b.a1 = 2 * rate; b.wind = 0.5; const ls = [G.lane]; if (b.rage) ls.push((G.lane + 1 + Math.floor(Math.random() * 2)) % 3); for (const ln of ls) G.strikes.push({ lane: ln, t: 1.1 }); }
      if (b.a2 <= 0) { b.a2 = 6 * rate; for (let i = 0; i < 2; i++) { spawnEnemy(cur, 'runner', 0.55); G.objs[G.objs.length - 1].d = b.d - 0.6 - i * 1.5; } }
    }
  }
  function killBoss(b) {
    if (b.dead) return; b.dead = true; G.boss = null; G.bossN++; SV.bosses++; SV.bestBoss = Math.max(SV.bestBoss, G.bossN);
    G.score += 400 * G.bossN * mult(); addPearls(15 + 8 * (G.bossN - 1), 1, b.d); G.combo += 10;
    for (const q of G.objs) if (!q.dead && q !== b && (q.k === 'enemy' || q.k === 'proj')) { q.dead = true; burstAt(q, '#ffd24a', 8); }
    for (let i = 0; i < 6; i++) burstAt({ lane: b.lane, d: b.d + i * 0.3 }, ['#ffd24a', '#ff8a3a', '#fff'][i % 3], 24);
    G.flash = 0.9; G.shake = 1; sfx('win'); bigAt('BOSS DOWN', `+${fmt(400 * G.bossN)} score`, 3); bannerSet('Two crates dropped. Grab them!', 4);
    spawnCrate(0); spawnCrate(2); G.bossAt = G.t + Math.max(34, 52 - 3 * G.bossN); G.eventT = 22; persist();
  }

  // ---------- events ----------
  function startEvent() {
    const pool = ['stampede', 'ambush', 'storm', 'goldrush', 'supply', 'barrage', 'elite'], k = pool[Math.floor(Math.random() * pool.length)];
    const E = { stampede: ['STAMPEDE', 'Runners charging the centre', 8], ambush: ['AMBUSH', 'Flankers in the side lanes. Watch your lane!', 10], storm: ['LIGHTNING STORM', 'Leave the lane that flashes red', 9], goldrush: ['PEARL RUSH', 'Grab them all', 8], supply: ['SUPPLY DROP', 'Crates in both side lanes', 0.1], barrage: ['ROCK BARRAGE', 'Shoot them or find the gap', 11], elite: ['ELITE GUARD', 'Heavy rivals incoming', 0.1] }[k];
    G.ev = { k, t: 0, dur: E[2], tick: 0 }; bigAt(E[0], E[1], 2.6); sfx('magic');
    if (k === 'supply') { spawnCrate(0); spawnCrate(2); }
    if (k === 'elite') for (let i = 0; i < 3; i++) { spawnEnemy(1, 'tank', 1.5); G.objs[G.objs.length - 1].d = FAR + i * 7; }
  }
  function eventStep(dt) {
    const e = G.ev; e.t += dt; e.tick -= dt;
    if (e.tick <= 0) {
      if (e.k === 'stampede') { e.tick = 0.42; spawnEnemy(1, 'runner', 0.6); }
      else if (e.k === 'ambush') { e.tick = 1.0; spawnEnemy(Math.random() < 0.5 ? 0 : 2); }
      else if (e.k === 'storm') { e.tick = 0.95; G.strikes.push({ lane: Math.random() < 0.5 ? G.lane : Math.floor(Math.random() * 3), t: 1.1 }); }
      else if (e.k === 'barrage') { e.tick = 2.4; const safe = Math.floor(Math.random() * 3); for (let ln = 0; ln < 3; ln++) if (ln !== safe) spawnProj('rock', ln, FAR * 0.6, 9, 2 + G.bossN, hitDmg(0.08)); }
      else if (e.k === 'goldrush') { e.tick = 0.5; G.objs.push({ k: 'pearl', lane: Math.floor(Math.random() * 3), d: FAR, sp: 1 }); }
    }
    if (e.t >= e.dur) { G.ev = null; G.eventT = 24 + Math.random() * 14; }
  }

  // ---------- update ----------
  function takeUp(u) {
    G.score += 25; sfx('win'); G.flash = 0.5; floatAt(G.lane, 1, u.name, u.col);
    if (CAP[u.id] && G.up[u.id] >= CAP[u.id]) { G.n += 8; bannerSet(`${u.name} is maxed. +8 people instead`, 2.6); return; }
    if (u.id === 'recruit') G.n += 10; else if (CAP[u.id]) { G.up[u.id]++; G.nUp++; }
    else if (u.id === 'shield') G.shield = Math.min(5, G.shield + 1); else if (u.id === 'bomb') bomb(); else if (u.id === 'freeze') G.freeze = 6; else if (u.id === 'over') G.over = 9; else if (u.id === 'laser') G.laser = 8; else if (u.id === 'billion') { G.burst = { ammo: 1e9, front: 0 }; G.flash = 1; G.shake = 1; bigAt('BILLION BURST', '1,000,000,000 bullets', 3); sfx('burst'); }
    bannerSet(`${u.name}! ${u.desc}`, 2.6);
  }
  function step(dt) {
    G.t += dt; G.run += speedOf() * dt; G.flash = Math.max(0, G.flash - dt * 2.5); G.shake = Math.max(0, G.shake - dt * 3); G.bannerT -= dt; G.bigT -= dt;
    G.floats.forEach(f => { f.life -= dt; f.y -= 40 * dt; }); G.floats = G.floats.filter(f => f.life > 0);
    G.parts.forEach(p => { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 700 * dt; }); G.parts = G.parts.filter(p => p.life > 0);
    G.muz = Math.max(0, G.muz - dt); G.bul.forEach(b => { b.d += 75 * dt; }); G.bul = G.bul.filter(b => { if (b.d >= b.end) { G.parts.push({ x: sx(LX[b.lane] + b.ox, b.end), y: sy(0.9, b.end), vx: (Math.random() - 0.5) * 80, vy: -Math.random() * 90, col: b.col, life: 0.25 }); return false; } return true; });
    G.shots.forEach(s => { s.life -= dt * 7; s.d += (s.end - s.d) * Math.min(1, dt * 18); }); G.shots = G.shots.filter(s => s.life > 0);
    G.shown += (G.n - G.shown) * Math.min(1, dt * 10); if (Math.abs(G.n - G.shown) < 0.5) G.shown = G.n;
    G.x += (LX[G.lane] - G.x) * Math.min(1, dt * 12);
    const sp = speedOf();
    if (G.phase !== 'play') { if (G.t - G.endT > 0.9 && ov.hidden) showEnd(); updHud(); return; }
    G.laser = Math.max(0, G.laser - dt); G.over = Math.max(0, G.over - dt); G.freeze = Math.max(0, G.freeze - dt);
    const fz = G.freeze > 0 ? 0.3 : 1, w = 1 + Math.floor(G.t / 30); if (w > G.wave) { G.wave = w; if (!G.boss) bannerSet(`Wave ${w}. They are getting stronger`, 2.4); }
    const bossOn = !!G.boss;
    G.enT -= dt; if (G.enT <= 0) { spawnEnemy(); G.enT = Math.max(0.32, (1.8 - G.t * 0.013) * (0.7 + Math.random() * 0.6)) / (1 + 0.22 * PREF.dif) * (bossOn ? 1.7 : 1); if (G.t > 35 && Math.random() < 0.3) G.enT *= 0.4; }
    G.gateT -= dt; if (G.gateT <= 0) { spawnGate(); G.gateT = Math.max(3.4, 6.2 - G.t * 0.02) * (0.8 + Math.random() * 0.4); }
    G.crateT -= dt; if (G.crateT <= 0) { spawnCrate(); G.crateT = (17 + Math.random() * 8) * (1 - 0.04 * SV.lv.luck); }
    G.pearlT -= dt; if (G.pearlT <= 0) { spawnPearls(Math.floor(Math.random() * 3), 3 + Math.floor(Math.random() * 3)); G.pearlT = 7 + Math.random() * 5; }
    G.billT -= dt; if (G.billT <= 0) { if (!G.burst) spawnCrate(Math.random() < 0.5 ? 0 : 2, true); G.billT = 70 + Math.random() * 25; }
    if (G.burst) burstStep(dt);
    if (!G.boss && G.t >= G.bossAt) spawnBoss();
    if (G.ev) eventStep(dt); else if (!G.boss) { G.eventT -= dt; if (G.eventT <= 0) startEvent(); }
    G.fireT -= dt; const held = fireHeld > 0, iv = 1 / (rateOf() * (held ? 1.6 : 1));   // holding the screen or the FIRE button shoots faster; with AUTO off it only shoots while held (or on a tap)
    const aimed = PREF.auto || G.burst || G.objs.some(o2 => !o2.dead && (o2.k === 'boss' || ((o2.k === 'enemy' || o2.k === 'proj' || o2.k === 'gate') && o2.lane === G.lane && o2.d > 0.5)));   // AUTO: always shooting. AIM: shoots whenever something is in your crosshair lane
    if (aimed || held || G.tapShots > 0) { let guard = 0; while (G.fireT <= 0 && guard++ < 3) { shoot(); G.fireT += iv; if (!aimed && !held && G.tapShots > 0) G.tapShots--; } } else if (G.fireT < 0) G.fireT = 0;
    for (const s of G.strikes) { s.t -= dt; if (s.t <= 0 && !s.done) { s.done = true; G.flash = Math.max(G.flash, 0.45); sfx('boom'); if (G.lane === s.lane) { hurt(hitDmg(0.09)); } else floatAt(s.lane, 1, 'miss', '#ddd'); for (let i = 0; i < 12; i++) G.parts.push({ x: sx(LX[s.lane], 3), y: sy(0, 3) - Math.random() * H * 0.5, vx: (Math.random() - 0.5) * 120, vy: -Math.random() * 120, col: '#fff7a0', life: 0.5 }); } }
    G.strikes = G.strikes.filter(s => !s.done);
    for (const o of G.objs) {
      if (o.k === 'boss') { bossStep(o, dt, fz); continue; }
      if (o.flash) o.flash = Math.max(0, o.flash - dt);
      let v = sp * (o.sp || 1);
      if (o.k === 'proj') v = o.v * fz; else if (o.k === 'enemy') { v *= fz; if (o.kind === 'charger' && o.d < 22) v *= 2.6; if (o.kind === 'archer' && o.d <= 18) { v = 0; o.fire -= dt * fz; if (o.fire <= 0) { o.fire = 2.4; spawnProj('arrow', G.lane, o.d - 0.5, 11, 1, hitDmg(0.05)); } } }
      o.d -= v * dt;
      if (o.d > 0.5 || o.done) continue;
      if (o.k === 'enemy' && !o.dead) { o.dead = true; if (o.lane === 1 || o.lane === G.lane) hurt(Math.ceil(o.hp)); }
      else if (o.k === 'proj' && !o.dead) { o.dead = true; if (o.lane === G.lane) hurt(o.dmg); }
      else if (o.k === 'gate') { o.done = true; if (Math.abs(G.x - LX[o.lane]) < 0.4) { const v2 = Math.floor(o.v); G.n += v2; if (v2 > 0) G.score += v2; if (v2 < 0) G.combo = 0; floatAt(o.lane, 0.8, (v2 >= 0 ? '+' : '') + fmt(v2), v2 >= 0 ? '#8fd0ff' : '#ff8a8a'); burstAt({ lane: o.lane, d: 0.8 }, v2 >= 0 ? '#8fd0ff' : '#ff7070', 14); sfx(v2 >= 0 ? 'good' : 'hit'); G.flash = 0.2; } else floatAt(o.lane, 1, 'missed', '#ddd'); }
      else if (o.k === 'crate') { o.done = true; if (Math.abs(G.x - LX[o.lane]) < 0.4) takeUp(o.up); }
      else if (o.k === 'pearl') { o.done = true; if (Math.abs(G.x - LX[o.lane]) < 0.4) { addPearls(1, o.lane, 0.8); sfx('tap'); } }
    }
    G.objs = G.objs.filter(o => (o.k === 'boss' ? !o.dead : o.d > -1 && !o.dead && !(o.done && o.d < 0.2)));
    G.score += dt * 2 * mult();
    if (!(G.n <= NMAX)) G.n = NMAX; if (!(G.score < 9e15)) G.score = 9e15; if (!(G.pearls < 9e11)) G.pearls = 9e11;
    for (const o of G.objs) if (o.k === 'gate' && !(o.v <= 1e9)) o.v = 1e9;
    { // shield and crew recharge when you have not been hit for a few seconds
      G.rq += dt; const cap = Math.max(4, Math.min(G.n, 1e9) * 0.3);
      if (!(G.rsh >= 0)) G.rsh = 0;
      if (G.rq > 3.2 && G.rsh < cap) { if (G.rsh === 0) sfx('magic'); G.rsh = Math.min(cap, G.rsh + cap * 0.55 * dt); if (G.rsh >= cap && !G.rfull) { G.rfull = true; sfx('good'); } }
      else if (G.rsh > cap) G.rsh = cap;
      if (G.rq > 5 && G.lost > 0 && G.n > 0 && !G.burst) { const back = Math.min(G.lost, Math.max(1, G.lost * 0.35 * dt + 0.5 * dt)); G.lost -= back; G.n += back; }
    }
    if (G.n <= 0) lose();
    updHud();
  }
  function bank() {
    if (!G || G.banked || G.phase === 'menu') return; G.banked = true;
    SV.runs++; SV.pearls += G.pearls; SV.rev++; if (G.score > SV.best) SV.best = Math.floor(G.score); if (G.t > SV.bestT) SV.bestT = Math.floor(G.t); persist();
  }
  function lose() { G.n = 0; G.phase = 'lose'; G.endT = G.t; sfx('hit'); bank(); }
  function showEnd() {
    ov.hidden = false;
    ov.innerHTML = `<div class="rcard"><h2>Your tribe fell</h2><p>You lasted <b>${Math.floor(G.t)}s</b>, shot down <b>${G.kills}</b> rivals, beat <b>${G.bossN}</b> boss${G.bossN === 1 ? '' : 'es'} and scored <b>${fmt(G.score)}</b>.</p><p class="rp">+${G.pearls} pearls banked (you have ${fmt(SV.pearls)})</p><p class="note">Best score ${fmt(SV.best)}. Longest run ${SV.bestT}s.</p><button class="btn" id="rhAgain">Run again</button><button class="btn ghost" id="rhMenu">Tribe camp</button></div>`;
    ov.querySelector('#rhAgain').onclick = start; ov.querySelector('#rhMenu').onclick = menu;
  }
  function menu() {
    G = fresh(); G.phase = 'menu'; ov.hidden = false;
    const rows = CAMP.map(c => { const lv = SV.lv[c.id], maxed = lv >= c.max, cost = campCost(c, lv); return `<div class="rup"><div><b>${c.name}</b><small>${c.desc}</small><i>${'●'.repeat(lv)}${'○'.repeat(c.max - lv)}</i></div><button class="btn sm" data-up="${c.id}" ${maxed || SV.pearls < cost ? 'disabled' : ''}>${maxed ? 'MAX' : '◉ ' + cost}</button></div>`; }).join('');
    ov.innerHTML = `<div class="rcard rcamp"><h2>Tribe Rush</h2><p class="note">${acct ? 'Your camp is saved to your account.' : 'Playing as a guest: saved on this device only. Log in to keep your camp on every device.'}</p>
      <div class="rstat"><span>◉ ${fmt(SV.pearls)}</span><span>Best ${fmt(SV.best)}</span><span>Bosses ${SV.bosses}</span><span>Runs ${SV.runs}</span></div>
      <p>Tap a lane or swipe to move. <b>Side lanes:</b> shoot the gates, run through them. <b>Centre:</b> gun down rivals. Grab crates, dodge rocks and lightning, and beat the bosses.</p>
      <div class="rseg"><small>Speed</small>${SPDS.map(v => `<button class="btn sm ${PREF.spd === v ? '' : 'ghost'}" data-spd="${v}">${v}×</button>`).join('')}</div>
      <div class="rseg"><small>Difficulty</small>${['Normal', 'Hard', 'Insane'].map((n, i) => `<button class="btn sm ${PREF.dif === i ? '' : 'ghost'}" data-dif="${i}">${n}</button>`).join('')}</div>
      <p class="note">Faster and harder runs earn more pearls.</p>
      <button class="btn" id="rhGo">Start the run</button><h3>Tribe camp</h3>${rows}</div>`;
    ov.querySelector('#rhGo').onclick = start; if (hud) hud.innerHTML = '';
  }
  function buy(id) {
    const c = CAMP.find(x => x.id === id); if (!c) return; const lv = SV.lv[id], cost = campCost(c, lv); if (lv >= c.max || SV.pearls < cost) return;
    SV.pearls -= cost; SV.lv[id]++; SV.rev++; persist(); sfx('good'); menu();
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
  function drawCrowd(n, wx, z, col, dark, t, label, lcol, size, seed, flash, gun) {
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
      if (gun) {
        cx.fillStyle = '#4a5a2a'; cx.beginPath(); cx.arc(x, y - fs * 0.9, fs * 0.3, Math.PI, 0); cx.fill(); cx.fillRect(x - fs * 0.34, y - fs * 0.92, fs * 0.68, fs * 0.07);
        cx.fillStyle = '#1c1c1c'; cx.fillRect(x + fs * 0.12, y - fs * 1.32, fs * 0.13, fs * 0.82); cx.fillStyle = '#6b4a2a'; cx.fillRect(x + fs * 0.1, y - fs * 0.62, fs * 0.17, fs * 0.2);
        if (G.muz > 0 && (i + seed) % 3 !== 0) { cx.fillStyle = '#fff2a0'; cx.beginPath(); cx.arc(x + fs * 0.185, y - fs * 1.4, fs * 0.2, 0, 7); cx.fill(); cx.fillStyle = '#ff9a2a'; cx.beginPath(); cx.arc(x + fs * 0.185, y - fs * 1.4, fs * 0.1, 0, 7); cx.fill(); }
      }
    }
    if (label) pill(px, py - (Math.sqrt(m) * 0.075 * 0.8 * size * k * 0.45) - fs * 1.4, label, lcol);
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
  function drawPearl(o) {
    const k = sc(o.d), x = sx(LX[o.lane], o.d), y = sy(0.5, o.d) + Math.sin(G.t * 5 + o.d) * k * 0.06, r = Math.max(2, k * 0.17);
    cx.fillStyle = 'rgba(0,0,0,.2)'; cx.beginPath(); cx.ellipse(x, sy(0, o.d), r, r * 0.35, 0, 0, 7); cx.fill();
    cx.fillStyle = '#ffeebb'; cx.beginPath(); cx.arc(x, y, r, 0, 7); cx.fill(); cx.strokeStyle = '#d9a93a'; cx.lineWidth = Math.max(1, r * 0.2); cx.stroke(); cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(x - r * 0.3, y - r * 0.3, r * 0.3, 0, 7); cx.fill();
  }
  function drawProj(o) {
    const k = sc(o.d), x = sx(LX[o.lane], o.d), y = sy(0.8, o.d), r = Math.max(3, k * (o.kind === 'rock' ? 0.34 : 0.16));
    if (o.kind === 'rock') { cx.fillStyle = o.flash ? '#fff' : '#7a6a5a'; cx.beginPath(); cx.arc(x, y, r, 0, 7); cx.fill(); cx.fillStyle = '#5a4a3a'; cx.beginPath(); cx.arc(x + r * 0.25, y + r * 0.2, r * 0.45, 0, 7); cx.fill(); }
    else { cx.fillStyle = '#7ad6ff'; cx.beginPath(); cx.moveTo(x, y - r * 1.6); cx.lineTo(x + r, y + r * 0.6); cx.lineTo(x - r, y + r * 0.6); cx.fill(); }
  }
  function drawBoss(b) {
    const k = sc(b.d) * 1.5, x = sx(b.px, b.d), y = sy(0, b.d), t = G.t, bob = Math.sin(t * 3) * k * 0.05, F = b.flash > 0;
    cx.fillStyle = 'rgba(0,0,0,.28)'; cx.beginPath(); cx.ellipse(x, y, k * 1.8, k * 0.45, 0, 0, 7); cx.fill();
    const col = (a, f) => F ? '#fff' : (b.rage && f ? f : a);
    if (b.type === 'chief') {
      drawCrowd(14, b.px, b.d + 0.4, '#d83a3a', '#7a1d1d', t, '', '#d83a3a', 2.4, 5, F);
      cx.fillStyle = col('#7a1d1d'); cx.fillRect(x - k * 0.7, y - k * 2.4 + bob, k * 1.4, k * 1.9); cx.fillStyle = col('#d83a3a', '#ff5a3a'); cx.fillRect(x - k * 0.7, y - k * 2.4 + bob, k * 1.4, k * 0.9);
      cx.fillStyle = '#f2c9a0'; cx.beginPath(); cx.arc(x, y - k * 2.85 + bob, k * 0.45, 0, 7); cx.fill();
      for (let i = -3; i <= 3; i++) { cx.fillStyle = ['#ffd24a', '#ff5a8a', '#4ad6ff', '#7cff9a'][(i + 3) % 4]; cx.beginPath(); cx.moveTo(x + i * k * 0.16 - k * 0.1, y - k * 3.2 + bob); cx.lineTo(x + i * k * 0.28, y - k * 4.1 + bob - Math.abs(i) * -k * 0.1); cx.lineTo(x + i * k * 0.16 + k * 0.1, y - k * 3.2 + bob); cx.fill(); }
      cx.save(); cx.translate(x + k * 1.1, y - k * 1.8 + bob); cx.rotate(b.wind > 0 ? -1.2 + Math.sin(t * 30) * 0.2 : -0.4); cx.fillStyle = '#6b4a2a'; cx.fillRect(-k * 0.14, -k * 1.5, k * 0.28, k * 1.7); cx.beginPath(); cx.arc(0, -k * 1.5, k * 0.4, 0, 7); cx.fill(); cx.restore();
      cx.fillStyle = '#300'; cx.fillRect(x - k * 0.25, y - k * 2.95 + bob, k * 0.12, k * 0.08); cx.fillRect(x + k * 0.13, y - k * 2.95 + bob, k * 0.12, k * 0.08);
    } else if (b.type === 'crab') {
      cx.strokeStyle = col('#8a2a10'); cx.lineWidth = Math.max(2, k * 0.14);
      for (let s = -1; s <= 1; s += 2) for (let i = 0; i < 3; i++) { cx.beginPath(); cx.moveTo(x + s * k * 0.9, y - k * 0.9 + bob); cx.lineTo(x + s * k * (1.5 + i * 0.35), y - k * 0.5 + Math.sin(t * 8 + i + s) * k * 0.1); cx.lineTo(x + s * k * (1.7 + i * 0.4), y); cx.stroke(); }
      cx.fillStyle = col('#e8542a', '#ff3a1a'); cx.beginPath(); cx.ellipse(x, y - k * 1.0 + bob, k * 1.5, k * 0.85, 0, 0, 7); cx.fill(); cx.fillStyle = F ? '#fff' : '#ff8a5a'; cx.beginPath(); cx.ellipse(x, y - k * 1.25 + bob, k * 1.1, k * 0.4, 0, 0, 7); cx.fill();
      for (let s = -1; s <= 1; s += 2) {
        const ca = (b.wind > 0 ? 0.9 : 0.2) + Math.sin(t * 5 + s) * 0.2; cx.strokeStyle = col('#e8542a'); cx.lineWidth = Math.max(3, k * 0.22); cx.beginPath(); cx.moveTo(x + s * k * 1.3, y - k * 1.1 + bob); cx.lineTo(x + s * k * 2.1, y - k * 1.8 + bob); cx.stroke();
        cx.fillStyle = col('#ff6a3a'); cx.beginPath(); cx.arc(x + s * k * 2.2, y - k * 2.0 + bob, k * 0.55, 0, 7); cx.fill(); cx.fillStyle = '#7a2010'; cx.beginPath(); cx.moveTo(x + s * k * 2.2, y - k * 2.0 + bob); cx.arc(x + s * k * 2.2, y - k * 2.0 + bob, k * 0.58, -Math.PI / 2 - ca, -Math.PI / 2 + ca); cx.fill();
        cx.strokeStyle = '#8a2a10'; cx.lineWidth = Math.max(1, k * 0.08); cx.beginPath(); cx.moveTo(x + s * k * 0.4, y - k * 1.7 + bob); cx.lineTo(x + s * k * 0.5, y - k * 2.2 + bob); cx.stroke(); cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(x + s * k * 0.5, y - k * 2.25 + bob, k * 0.2, 0, 7); cx.fill(); cx.fillStyle = '#000'; cx.beginPath(); cx.arc(x + s * k * 0.5, y - k * 2.22 + bob, k * 0.09, 0, 7); cx.fill();
      }
    } else if (b.type === 'tiki') {
      cx.fillStyle = col('#6a4a22'); cx.fillRect(x - k * 0.9, y - k * 1.1, k * 1.8, k * 1.1); cx.fillStyle = col('#7a5a2c'); cx.fillRect(x - k * 1.1, y - k * 2.3, k * 2.2, k * 1.2); cx.fillStyle = col('#8f6c34'); cx.fillRect(x - k * 1.2, y - k * 3.6 + bob, k * 2.4, k * 1.3);
      cx.fillStyle = b.rage ? '#ff2a2a' : '#ffb03a'; const er = k * (0.2 + (b.wind > 0 ? 0.08 : 0)); cx.beginPath(); cx.arc(x - k * 0.5, y - k * 3.1 + bob, er, 0, 7); cx.arc(x + k * 0.5, y - k * 3.1 + bob, er, 0, 7); cx.fill();
      cx.fillStyle = '#2a1608'; cx.fillRect(x - k * 0.6, y - k * 2.7 + bob, k * 1.2, k * (b.wind > 0 ? 0.55 : 0.3)); cx.fillStyle = '#f4e8c8'; for (let i = 0; i < 4; i++) cx.fillRect(x - k * 0.55 + i * k * 0.3, y - k * 2.7 + bob, k * 0.14, k * 0.16);
      cx.fillStyle = col('#7a6a5a'); const up = b.wind > 0 ? k * 1.2 : 0; cx.beginPath(); cx.arc(x - k * 1.6, y - k * 1.4 - up, k * 0.55, 0, 7); cx.arc(x + k * 1.6, y - k * 1.4 - up, k * 0.55, 0, 7); cx.fill();
    } else {
      const fy = y - k * 0.4 + bob * 2; cx.fillStyle = col('#5a2a9a', '#8a2ad0'); cx.beginPath(); cx.moveTo(x - k * 1.1, fy); cx.lineTo(x + k * 1.1, fy); cx.lineTo(x + k * 0.35, fy - k * 2.4); cx.lineTo(x - k * 0.35, fy - k * 2.4); cx.fill();
      cx.fillStyle = col('#2a104a'); cx.beginPath(); cx.arc(x, fy - k * 2.7, k * 0.6, 0, 7); cx.fill(); cx.fillStyle = '#7ff'; cx.beginPath(); cx.arc(x - k * 0.2, fy - k * 2.7, k * 0.1, 0, 7); cx.arc(x + k * 0.2, fy - k * 2.7, k * 0.1, 0, 7); cx.fill();
      cx.strokeStyle = '#6b4a2a'; cx.lineWidth = Math.max(2, k * 0.12); cx.beginPath(); cx.moveTo(x + k * 1.3, fy); cx.lineTo(x + k * 1.3, fy - k * 3.2); cx.stroke();
      const or = k * (0.3 + 0.08 * Math.sin(t * 8) + (b.wind > 0 ? 0.2 : 0)); cx.fillStyle = '#b48bff'; cx.beginPath(); cx.arc(x + k * 1.3, fy - k * 3.3, or, 0, 7); cx.fill(); cx.strokeStyle = 'rgba(180,139,255,.5)'; cx.lineWidth = 2; cx.beginPath(); cx.arc(x + k * 1.3, fy - k * 3.3, or * 1.8, 0, 7); cx.stroke();
    }

  }
  function drawEnemy(o, t) {
    const lane = o.lane, wx = LX[lane], flash = o.flash > 0;
    const colr = { tank: ['#8a2a8a', '#4a1450'], runner: ['#e8742a', '#7a3a10'], bomber: ['#f2d02a', '#8a5a10'], archer: ['#3a8ad8', '#143a6a'], grunt: ['#d83a3a', '#7a1d1d'], charger: ['#2ad8a8', '#0a5a4a'], splitter: ['#d8d82a', '#5a5a0a'] }[o.kind];
    drawCrowd(Math.min(o.hp, o.kind === 'tank' ? 60 : o.kind === 'archer' ? 8 : 30), wx, o.d, colr[0], colr[1], t, fmt(Math.ceil(o.hp)), colr[0], o.kind === 'tank' ? 1.5 : 1, o.d * 3, flash);
  }
  const mixc = (a, b, k) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`;
  function draw() {
    const t = G.t, sh = G.shake > 0 ? (Math.random() - 0.5) * 8 * G.shake : 0; cx.save(); cx.translate(sh, sh * 0.5); cx.clearRect(-10, -10, W + 20, H + 20);
    const night = 0.5 - 0.5 * Math.cos(t / 240 * Math.PI * 2), stormy = G.ev && G.ev.k === 'storm' ? 1 : 0;
    const gr = cx.createLinearGradient(0, 0, 0, HOR() + 30); gr.addColorStop(0, mixc([94, 198, 214], [24, 30, 80], Math.min(1, night + stormy * 0.5))); gr.addColorStop(1, mixc([246, 231, 180], [226, 120, 90], night)); cx.fillStyle = gr; cx.fillRect(0, 0, W, HOR() + 30);
    cx.fillStyle = mixc([47, 138, 62], [24, 80, 50], night); cx.fillRect(0, HOR(), W, H - HOR());
    cx.fillStyle = mixc([31, 90, 52], [14, 50, 36], night); cx.beginPath(); cx.moveTo(0, HOR() + 2); for (let i = 0; i <= 8; i++) cx.lineTo(W * i / 8, HOR() - 12 - (i % 2) * 14); cx.lineTo(W, HOR() + 2); cx.fill();
    const zn = -4.2, zf = 140; cx.fillStyle = mixc([228, 207, 147], [150, 140, 120], night); cx.beginPath(); cx.moveTo(sx(-ROAD, zn), sy(0, zn)); cx.lineTo(sx(-ROAD, zf), sy(0, zf)); cx.lineTo(sx(ROAD, zf), sy(0, zf)); cx.lineTo(sx(ROAD, zn), sy(0, zn)); cx.fill();
    const lanePoly = (l, col) => { cx.fillStyle = col; cx.beginPath(); cx.moveTo(sx(LX[l] - 0.46, zn), sy(0, zn)); cx.lineTo(sx(LX[l] - 0.46, zf), sy(0, zf)); cx.lineTo(sx(LX[l] + 0.46, zf), sy(0, zf)); cx.lineTo(sx(LX[l] + 0.46, zn), sy(0, zn)); cx.fill(); };
    if (G.phase === 'play') {
      if (G.burst) for (let l = 0; l < 3; l++) lanePoly(l, `rgba(255,215,0,${0.16 + 0.1 * Math.sin(t * 30)})`);
      lanePoly(G.lane, 'rgba(255,255,255,.16)');
      for (const o of G.objs) if (o.k === 'proj' && o.lane === G.lane && o.d < 16) { lanePoly(o.lane, `rgba(255,50,50,${0.1 + 0.08 * Math.sin(t * 18)})`); break; }
      for (const s of G.strikes) lanePoly(s.lane, `rgba(255,${60 + Math.round(120 * (1 - s.t))},40,${0.15 + 0.3 * (1 - s.t / 1.1) + 0.1 * Math.sin(t * 24)})`);
    }
    cx.fillStyle = '#b89c5c'; const off = G.run % 4;
    for (let z0 = -off - 4; z0 < 140; z0 += 4) { const z1 = z0 + 2; if (z0 < zn + 0.3) continue; for (const dxv of [-0.466, 0.466]) { cx.beginPath(); cx.moveTo(sx(dxv - 0.025, z0), sy(0, z0)); cx.lineTo(sx(dxv + 0.025, z0), sy(0, z0)); cx.lineTo(sx(dxv + 0.025, z1), sy(0, z1)); cx.lineTo(sx(dxv - 0.025, z1), sy(0, z1)); cx.fill(); } }
    const things = [], po = G.run % 9;
    
    G.objs.forEach(o => { if (!o.dead) things.push(o); }); things.push({ d: 0, k: 'me' }); things.sort((a, b) => b.d - a.d);
    for (const o of things) {
      if (o.d < -1 || o.d > 140) continue;
      if (o.k === 'palm') { if (o.d > -0.5) palm(o.s, o.d); }
      else if (o.k === 'gate') drawGate(o); else if (o.k === 'crate') drawCrate(o); else if (o.k === 'pearl') drawPearl(o); else if (o.k === 'proj') drawProj(o);
      else if (o.k === 'enemy') drawEnemy(o, t); else if (o.k === 'boss') drawBoss(o);
      else if (o.k === 'me') {
        drawCrowd(G.shown, G.x, 0.01, '#ff8a3a', '#7a3a10', t, fmt(G.shown), '#2f7dff', 1, 0, false, true);
        if (G.shield > 0) { const k = sc(0.01), px = sx(G.x, 0.01), py = sy(0, 0.01); cx.strokeStyle = 'rgba(127,227,255,.8)'; cx.lineWidth = 3; cx.fillStyle = 'rgba(127,227,255,.12)'; cx.beginPath(); cx.ellipse(px, py - k * 0.5, k * 0.9, k * 0.7, 0, 0, 7); cx.fill(); cx.stroke(); }
      }
    }
    G.bul.forEach(b => { const x = sx(LX[b.lane] + b.ox, b.d), y = sy(0.9, b.d), x2 = sx(LX[b.lane] + b.ox, b.d - 1.8), y2 = sy(0.9, b.d - 1.8); cx.strokeStyle = b.col; cx.lineWidth = Math.max(1.5, sc(b.d) * 0.035); cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(x2, y2); cx.lineTo(x, y); cx.stroke(); cx.lineCap = 'butt'; });
    G.shots.forEach(s => { cx.strokeStyle = s.col; cx.globalAlpha = clamp(s.life, 0, 1); cx.lineWidth = Math.max(2, sc(2) * 0.05 * s.w); cx.beginPath(); cx.moveTo(sx(LX[s.lane], 0.6), sy(0.9, 0.6)); cx.lineTo(sx(LX[s.lane], s.d), sy(0.9, s.d)); cx.stroke(); cx.globalAlpha = 1; });
    cx.textAlign = 'center'; cx.textBaseline = 'middle';
    G.floats.forEach(f => { cx.globalAlpha = clamp(f.life * 1.6, 0, 1); cx.font = `900 ${clamp(H * 0.045, 16, 36)}px system-ui,sans-serif`; cx.fillStyle = f.col; cx.strokeStyle = 'rgba(0,0,0,.6)'; cx.lineWidth = 4; cx.strokeText(f.txt, f.x, f.y); cx.fillText(f.txt, f.x, f.y); cx.globalAlpha = 1; });
    G.parts.forEach(p => { cx.globalAlpha = clamp(p.life * 2, 0, 1); cx.fillStyle = p.col; cx.fillRect(p.x, p.y, 4, 4); }); cx.globalAlpha = 1;
    if (night > 0.05 || stormy) { cx.fillStyle = `rgba(0,0,30,${night * 0.35 + stormy * 0.18})`; cx.fillRect(-10, -10, W + 20, H + 20); }
    if (G.flash > 0) { cx.fillStyle = `rgba(255,255,255,${G.flash * 0.35})`; cx.fillRect(-10, -10, W + 20, H + 20); }
    if (G.phase === 'play') {
      const b = G.boss; if (b) { const bw = W * 0.7, bx = (W - bw) / 2, by = 96; cx.fillStyle = 'rgba(0,0,0,.6)'; cx.fillRect(bx - 2, by - 2, bw + 4, 14); cx.fillStyle = b.rage ? '#e0302a' : '#c04ad0'; cx.fillRect(bx, by, bw * clamp(b.hp / b.hp0, 0, 1), 10); cx.font = '800 11px system-ui,sans-serif'; cx.fillStyle = '#fff'; cx.fillText(b.name.toUpperCase(), W / 2, by - 9); }
      cx.textAlign = 'left'; cx.font = '800 13px system-ui,sans-serif'; let ly = 62; const line = (txt, col) => { cx.fillStyle = 'rgba(0,0,0,.5)'; cx.fillRect(8, ly - 10, cx.measureText(txt).width + 12, 20); cx.fillStyle = col; cx.fillText(txt, 14, ly); ly += 23; };
      line(`◉ ${G.pearls}`, '#ffe9a0'); if (G.burst) line(`BILLION BURST ${Math.ceil(G.burst.ammo).toLocaleString('en-US')}`, '#ffd700'); if (G.shield) line(`Shield ×${G.shield}`, '#7fe3ff'); if (G.laser > 0) line(`LASER ${Math.ceil(G.laser)}s`, '#ff8aff'); if (G.over > 0) line(`OVERDRIVE ${Math.ceil(G.over)}s`, '#ffe14a'); if (G.freeze > 0) line(`FREEZE ${Math.ceil(G.freeze)}s`, '#a8e8ff'); if (G.combo >= 8) line(`Combo ${G.combo}  x${mult()}`, '#ffb84a');
      { const bw = 120, cap = Math.max(4, Math.min(G.n, 1e9) * 0.3), f = clamp(G.rsh / cap, 0, 1), rech = G.rq > 3.2 && f < 1; cx.fillStyle = 'rgba(0,0,0,.55)'; cx.fillRect(8, ly - 8, bw + 8, 14); cx.fillStyle = f > 0 ? (rech ? '#bff4ff' : '#4fd0ff') : '#ff6b6b'; cx.fillRect(12, ly - 5, (bw) * f, 8); if (f <= 0 && Math.floor(G.t * 4) % 2) { cx.strokeStyle = '#ff6b6b'; cx.lineWidth = 1.5; cx.strokeRect(8, ly - 8, bw + 8, 14); } cx.fillStyle = '#e8fbff'; cx.font = '700 9px system-ui,sans-serif'; cx.fillText(f <= 0 ? 'SHIELD DOWN' : rech ? 'RECHARGING' : 'SHIELD', 16, ly + 1); }
      cx.textAlign = 'center';
    }
    if (G.bannerT > 0 && G.phase === 'play') { cx.globalAlpha = clamp(G.bannerT, 0, 1); cx.font = `800 ${clamp(H * 0.03, 13, 22)}px system-ui,sans-serif`; cx.fillStyle = '#fff'; cx.strokeStyle = 'rgba(0,0,0,.65)'; cx.lineWidth = 4; cx.strokeText(G.banner, W / 2, H * 0.17 + (G.boss ? 22 : 0)); cx.fillText(G.banner, W / 2, H * 0.17 + (G.boss ? 22 : 0)); cx.globalAlpha = 1; }
    if (G.bigT > 0 && G.phase === 'play') { const a = clamp(G.bigT * 2, 0, 1); let sz = clamp(H * 0.075, 28, 64); cx.font = `900 ${sz}px system-ui,sans-serif`; while (cx.measureText(G.big).width > W * 0.92 && sz > 16) { sz -= 2; cx.font = `900 ${sz}px system-ui,sans-serif`; } cx.globalAlpha = a; cx.lineWidth = 6; cx.strokeStyle = 'rgba(0,0,0,.7)'; cx.fillStyle = '#ffe14a'; cx.strokeText(G.big, W / 2, H * 0.34); cx.fillText(G.big, W / 2, H * 0.34); if (G.bigSub) { cx.font = `800 ${sz * 0.34}px system-ui,sans-serif`; cx.fillStyle = '#fff'; cx.lineWidth = 4; cx.strokeText(G.bigSub, W / 2, H * 0.34 + sz * 0.8); cx.fillText(G.bigSub, W / 2, H * 0.34 + sz * 0.8); } cx.globalAlpha = 1; }
    if (G.phase === 'play') { cx.fillStyle = 'rgba(255,255,255,.6)'; cx.font = `700 ${clamp(H * 0.024, 10, 16)}px system-ui,sans-serif`; ['GATES', 'RIVALS', 'GATES'].forEach((tx, i) => cx.fillText(tx, sx(LX[i], 0.2), H - H * 0.03)); }
    cx.restore();
  }
  function palm(side, z) {
    const x = sx(side * (ROAD + 0.9), z), y0 = sy(0, z), h = sc(z) * 2.6, tw = Math.max(2, sc(z) * 0.18);
    cx.fillStyle = '#6b4a2a'; cx.fillRect(x - tw / 2, y0 - h, tw, h);
    cx.fillStyle = '#2f8a3e'; for (let k = 0; k < 5; k++) { const l = h * 0.5, dir = k - 2; cx.beginPath(); cx.moveTo(x, y0 - h); cx.quadraticCurveTo(x + dir * l * 0.5, y0 - h - l * 0.5, x + dir * l * 0.9, y0 - h + l * 0.2); cx.lineTo(x, y0 - h + tw); cx.fill(); }
  }

  // ---------- plumbing ----------
  const setLane = l => { if (G && G.phase === 'play') G.lane = clamp(l, 0, 2); };
  function resize() { if (!cv) return; const r = root.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); W = Math.max(200, r.width); H = Math.max(300, r.height); cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); }
  function loop(ts) {
    if (!running) return; raf = requestAnimationFrame(loop); const dt0 = Math.min(0.05, (ts - lastT) / 1000 || 0); lastT = ts;
    if (stickTick) stickTick(ts); if (G) { if (G.phase !== 'menu') { const tot = dt0 * (G.phase === 'play' ? PREF.spd : 1), n = clamp(Math.ceil(tot / 0.05), 1, 130); for (let i = 0; i < n && G.phase !== 'menu'; i++) step(tot / n); } else { G.t += dt0; G.run += 2 * dt0; } draw(); }
  }
  function build() {
    root = document.createElement('div'); root.id = 'rushc'; root.hidden = true;
    root.innerHTML = '<canvas id="rushcv"></canvas><div class="rhud" id="rhHud"></div><button class="btn ghost sm rback" id="rhBack">← Games</button><button class="btn ghost sm rspd" id="rhSpd">1×</button><button class="btn ghost sm rauto" id="rhAuto">AUTO</button><div class="rspdbar" id="rhSpdBar" hidden></div><div class="rstick" id="rhStick"><i id="rhKnob"></i></div><button class="rfire" id="rhFire">FIRE</button><div class="rov" id="rhOv" hidden></div>';
    document.body.appendChild(root); cv = root.querySelector('#rushcv'); cx = cv.getContext('2d'); ov = root.querySelector('#rhOv'); hud = root.querySelector('#rhHud');
    const sb = root.querySelector('#rhSpd'), sbar = root.querySelector('#rhSpdBar');
    setSpd = v => { PREF.spd = v; savePref(); sb.textContent = v + '×'; sbar.hidden = true; };
    const au = root.querySelector('#rhAuto'), fb = root.querySelector('#rhFire');
    const paintAuto = () => { au.textContent = PREF.auto ? 'AUTO ✓' : 'AIM'; au.classList.toggle('ghost', PREF.auto); };
    paintAuto(); au.onclick = e => { e.stopPropagation(); PREF.auto = !PREF.auto; savePref(); paintAuto(); };
    const fireOn = e => { e.preventDefault(); e.stopPropagation(); fireHeld++; fb.classList.add('on'); if (G) { G.tapShots = (G.tapShots || 0) + 1; } try { fb.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } };
    const fireOff = e => { e.stopPropagation(); if (fireHeld > 0) fireHeld--; if (!fireHeld) fb.classList.remove('on'); };
    // an on-screen joystick for the left thumb: push left or right to change lane, while the right thumb holds FIRE
    const stk = root.querySelector('#rhStick'), knob = root.querySelector('#rhKnob'); let sid = null, sx0 = 0, lastStep = 0;
    const stickMove = e => { if (e.pointerId !== sid) return; const R = stk.getBoundingClientRect(), cx0 = R.left + R.width / 2, dx = clamp(e.clientX - cx0, -R.width / 2, R.width / 2), dy = clamp(e.clientY - (R.top + R.height / 2), -R.height / 2, R.height / 2); knob.style.transform = `translate(${dx}px,${dy}px)`; sx0 = dx; };
    const stickEnd = e => { if (e.pointerId !== sid) return; sid = null; sx0 = 0; knob.style.transform = ''; };
    stk.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); sid = e.pointerId; try { stk.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } stickMove(e); });
    stk.addEventListener('pointermove', stickMove); stk.addEventListener('pointerup', stickEnd); stk.addEventListener('pointercancel', stickEnd); stk.addEventListener('contextmenu', e => e.preventDefault());
    stickTick = now => { if (sid != null && G && Math.abs(sx0) > 18 && now - lastStep > 260) { lastStep = now; setLane(G.lane + (sx0 > 0 ? 1 : -1)); } };
    fb.addEventListener('pointerdown', fireOn); fb.addEventListener('pointerup', fireOff); fb.addEventListener('pointercancel', fireOff); fb.addEventListener('contextmenu', e => e.preventDefault());
    sb.onclick = e => { e.stopPropagation(); sbar.innerHTML = SPDS.map(v => `<button class="btn sm ${PREF.spd === v ? '' : 'ghost'}" data-sp="${v}">${v}×</button>`).join(''); sbar.hidden = !sbar.hidden; };
    sbar.onclick = e => { const t = e.target.closest('button'); if (t) setSpd(+t.dataset.sp); };
    root.querySelector('#rhBack').onclick = () => { stop(); if (onExit) onExit(); };
    ov.addEventListener('click', e => { const t = e.target.closest && e.target.closest('button'); if (!t) return; if (t.dataset.up && !t.disabled) buy(t.dataset.up); else if (t.dataset.spd) { PREF.spd = +t.dataset.spd; savePref(); menu(); } else if (t.dataset.dif) { PREF.dif = +t.dataset.dif; savePref(); menu(); } });
    let sX = null, moved = false, cvHeld = false;
    cv.addEventListener('pointerdown', e => { sX = e.clientX; moved = false; fireHeld++; cvHeld = true; if (G) G.tapShots = (G.tapShots || 0) + 1; try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } });
    cv.addEventListener('pointermove', e => { if (sX == null || !G) return; const dx = e.clientX - sX; if (Math.abs(dx) > 34) { setLane(G.lane + (dx > 0 ? 1 : -1)); sX = e.clientX; moved = true; } });
    cv.addEventListener('pointerup', e => { if (cvHeld) { cvHeld = false; if (fireHeld > 0) fireHeld--; } if (sX != null && !moved && G) { const r = cv.getBoundingClientRect(), f = (e.clientX - r.left) / r.width; setLane(f < 0.34 ? 0 : f > 0.66 ? 2 : 1); } sX = null; });
    cv.addEventListener('pointercancel', () => { if (cvHeld) { cvHeld = false; if (fireHeld > 0) fireHeld--; } sX = null; });
    window.addEventListener('keydown', e => { if (!running || !G) return; if (e.key === 'ArrowLeft' || e.key === 'a') setLane(G.lane - 1); else if (e.key === 'ArrowRight' || e.key === 'd') setLane(G.lane + 1); else if (e.key === 'ArrowUp' || e.key === 'w') setLane(1); else if (/^[1-7]$/.test(e.key)) setSpd(SPDS[+e.key - 1]); });
    window.addEventListener('resize', () => { if (running) resize(); });
  }
  function open() { if (!root) build(); root.querySelector('#rhSpd').textContent = PREF.spd + '×'; root.hidden = false; document.body.classList.add('rhOn'); running = true; resize(); menu(); sync(); cancelAnimationFrame(raf); lastT = performance.now(); raf = requestAnimationFrame(loop); }
  function stop() { bank(); running = false; cancelAnimationFrame(raf); if (root) root.hidden = true; document.body.classList.remove('rhOn'); }
  if (typeof location !== 'undefined' && /rushdebug/.test(location.hash)) window.__RUSH = { G: () => G, SV: () => SV, boss: n => { G.bossN = n || 0; G.bossAt = 0; }, ev: () => startEvent(), spawnBoss: () => spawnBoss(), step: dt => step(dt), give: (id, c) => { const u = UPS.find(x => x.id === id); for (let i = 0; i < (c || 1); i++) takeUp(u); }, acct: () => acct };
  return { open, stop };
}
