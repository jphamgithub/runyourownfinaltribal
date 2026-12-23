/* Pocket Ops: the match itself. Movement, bullets, grenades, bots, rounds and the lobby, with no drawing and no network code.
   The server runs it for online matches; the browser runs the very same file for solo play against bots. */
export const OPS = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const TEAMS = ['Anchor', 'Nomad'], SIZE = 5;
  const BTN = { fire: 1, aim: 2, reload: 4, nade: 8, use: 16, reach: 32 };
  // where a bullet lands decides how much it hurts; the pockets are only for show
  const ZONES = [['head', 0], ['heart', 1.9], ['chest', 1], ['belly', 0.9], ['arm', 0.7], ['thigh', 0.72], ['shin', 0.55]];
  const LOOT = [['med', 22], ['ammo', 20], ['nade', 14], ['plate', 12], ['sandwich', 8], ['lint', 8], ['chicken', 8], ['pocket', 8]];
  // how likely the next reach is to tear a hole in the pocket universe
  const risk = n => n < 3 ? 0 : Math.min(0.85, 0.12 + (n - 3) * 0.16);
  const H = [1.8, 1.2, 0.5], EYE = [1.55, 1.0, 0.32], SPEED = [5, 2.5, 1], RAD = 0.36;
  // everyone carries all three; each one is the right answer somewhere on the map
  const WEAPONS = [
    { id: 'rifle', name: 'MK-9 Carbine', dmg: 26, head: 2.6, cd: 0.105, mag: 30, spare: 120, reload: 2.1, draw: 0.45, hip: 0.032, ads: 0.007, kick: 0.011, fall: 42, zoom: 38, run: 1, auto: true },
    { id: 'sniper', name: 'LR-50 Longshot', dmg: 88, head: 3, cd: 1.3, mag: 5, spare: 20, reload: 2.9, draw: 0.7, hip: 0.1, ads: 0.0004, kick: 0.05, fall: 300, zoom: 12, run: 0.88, auto: false },
    { id: 'pistol', name: 'P-11 Sidearm', dmg: 34, head: 2.6, cd: 0.17, mag: 12, spare: 48, reload: 1.2, draw: 0.22, hip: 0.018, ads: 0.009, kick: 0.016, fall: 18, zoom: 46, run: 1.12, auto: false },
  ];
  const DIFF = [
    { name: 'Recruit', react: 0.95, err: 0.16, settle: 1.5, turn: 3.2, see: 48 },
    { name: 'Regular', react: 0.6, err: 0.1, settle: 1.0, turn: 5, see: 60 },
    { name: 'Elite', react: 0.32, err: 0.055, settle: 0.6, turn: 8, see: 75 },
  ];
  const MODES = [{ id: 'elim', name: 'Suppression', note: 'Last team standing. No respawns.' }, { id: 'demo', name: 'Demolition', note: 'Grab the satchel in the middle and plant it in the enemy camp.' }];
  const BOTNAMES = ['Dutch', 'Mags', 'Tex', 'Willow', 'Cobb', 'Juno', 'Sully', 'Birdie', 'Knox', 'Pike', 'Echo', 'Moss', 'Rook', 'Hatch', 'Vega', 'Tank'];

  const BOTSAY = ['I put a map in one of these pockets. Then I needed a map to the pocket.', 'My pockets have pockets. Those pockets have a landlord.', 'Has anyone seen my other glove? It was in pocket 40,112.', 'Do not reach in more than three times. Ask Dutch. You can\'t, actually.', 'I sat down once. Took me an hour to find me.', 'The tailor sends a condolence card with every pair.', 'I found a smaller me in there. She had better pockets.', 'Snipers up north, brawlers in the middle, sneaks go south.', 'If you hear jingling, somebody is camping.', 'Legally these shorts are a warehouse.'];
  /* ---------- maps: the west half is written out and mirrored, so both sides are fair ----------
     Every map has the same three ideas: a long north lane with a raised nest at each end (sniper), a building in the middle
     (close range), and a cluttered south lane with an overlook (rifles and flanking). */
  // box: [x, z, width (x), depth (z), top, kind, bottom]   ramp: [x0, x1, z, depth, height] rising toward x1
  const NEST = [[-41, -27, 6, 6, 3, 'plat'], [-38.2, -28.6, 0.4, 2.8, 3.95, 'lip', 3], [-38.2, -25, 0.4, 2, 3.95, 'lip', 3], [-39.4, -24.2, 2.8, 0.4, 3.95, 'lip', 3]];
  const LOOKOUT = [[-29, 12.5, 5, 4, 2.2, 'plat'], [-26.7, 12.5, 0.4, 2, 3.1, 'lip', 2.2]];
  // every perch has two ways up, so whoever is on it has to watch their back
  const RAMPS = [[-52, -44, -27.5, 3.4, 3], [-39, -31.5, 12.5, 3, 2.2]], RAMPS_Z = [[-42.4, 2.8, -16.5, -24, 3], [-30, 2.6, 21, 14.5, 2.2]];   // z ramps: [x, width, low end, high end, height]
  const HALVES = [
    { id: 'jungle', name: 'Overgrowth', sky: 'jungle', half: [
      // temple: four small rooms around a broken courtyard
      [-12, -5.5, 0.8, 7, 3.4, 'ruin'], [-12, 6.5, 0.8, 5, 3.4, 'ruin'], [-9.5, -9, 5.8, 0.8, 3.4, 'ruin'], [-2.2, -9, 3, 0.8, 3.4, 'ruin'], [-7.5, 9, 9.8, 0.8, 3.4, 'ruin'], [-5, -5.6, 0.8, 6, 3.4, 'ruin'], [-5, 5, 0.8, 3.6, 3.4, 'ruin'], [-9.6, 2.4, 4, 0.8, 3.4, 'ruin'], [-1.6, 3.2, 1.4, 1.4, 1.1, 'ruin'], [-8, -3, 1.4, 1.4, 1.1, 'crate'],
      // north lane: long and open, only low cover
      [-31, -29, 4, 0.9, 1.1, 'log'], [-23, -23.5, 0.9, 4, 1.1, 'log'], [-15, -30, 3, 2, 1.3, 'rock'], [-7, -25, 4, 0.9, 1.1, 'log'], [-1.6, -30.6, 2, 2, 1.3, 'rock'],
      // tree line between the lanes
      [-34, -16.5, 7, 1.6, 2.6, 'rock'], [-22, -15.5, 6, 2, 2.8, 'rock'], [-13, -17.5, 2.4, 2.2, 2.4, 'rock'], [-26.5, -18, 1, 1, 7, 'tree'], [-17, -13, 1, 1, 7, 'tree'], [-5, -15, 1, 1, 7, 'tree'], [-38, -12, 1, 1, 7, 'tree'],
      // middle approach
      [-36, -5, 0.9, 5, 1.1, 'log'], [-28, 1, 3, 2.4, 1.8, 'rock'], [-20, -5.5, 4, 0.9, 1.1, 'log'], [-18.5, 6, 0.9, 5, 1.1, 'log'], [-24, -9, 1, 1, 7, 'tree'], [-32, 6, 1, 1, 7, 'tree'], [-15.5, 1, 1.6, 1.6, 1.1, 'crate'],
      // south lane: rocks and trunks, somebody is always close
      [-19, 15, 9, 2.4, 2.6, 'rock'], [-36, 21, 3, 3, 2.2, 'rock'], [-27, 26, 5, 0.9, 1.1, 'log'], [-14, 25, 2.4, 3, 2.2, 'rock'], [-8, 16, 5, 2, 2.4, 'rock'], [-20, 30, 1, 1, 7, 'tree'], [-31, 31, 1, 1, 7, 'tree'], [-6, 30, 4, 0.9, 1.1, 'log'], [-2.4, 21.5, 2.6, 2.6, 2, 'rock'], [-40, 28, 1, 1, 7, 'tree'], [-12, 32, 1, 1, 7, 'tree'], [-24, 21.5, 1, 1, 7, 'tree'],
      [-46, -8, 1, 3, 1.1, 'bag'], [-46, 8, 1, 3, 1.1, 'bag'], [-52, 20, 4, 5, 2.8, 'wood'],
    ] },
    { id: 'snow', name: 'Whiteout Station', sky: 'snow', half: [
      // station: corridors, a generator hall, doors on every side
      [-13, -6.5, 0.5, 6, 3.4, 'conc'], [-13, 5, 0.5, 9, 3.4, 'conc'], [-10.5, -9.5, 5.5, 0.5, 3.4, 'conc'], [-3, -9.5, 5, 0.5, 3.4, 'conc'], [-9, 9.5, 8.5, 0.5, 3.4, 'conc'], [-1.2, 9.5, 2.4, 0.5, 3.4, 'conc'], [-6, -5.2, 0.5, 8.2, 3.4, 'conc'], [-6, 5.6, 0.5, 4, 3.4, 'conc'], [-9.4, 1.4, 4, 0.5, 3.4, 'conc'], [-1.3, 0, 2.6, 3.4, 1.8, 'metal'], [-10, 6, 1.5, 1.5, 1.1, 'crate'], [-3.6, 7, 1.5, 1.5, 1.1, 'crate'],
      [-31, -29, 4, 1, 1.1, 'bag'], [-23, -23.5, 1, 4, 1.1, 'bag'], [-15, -30, 4, 2.2, 1.3, 'crate'], [-7, -25, 4, 1, 1.1, 'bag'], [-1.2, -30.4, 2.4, 1.6, 1.1, 'crate'],
      [-33, -16, 8, 2.6, 2.7, 'cont'], [-21, -15.5, 6.2, 2.6, 2.7, 'cont'], [-11.5, -16.4, 2.6, 6, 2.7, 'cont'],
      [-36, -4, 1, 5, 1.1, 'bag'], [-28, -1, 6, 2.6, 2.7, 'cont'], [-20, -6, 1.6, 1.6, 1.1, 'crate'], [-18.5, 5, 1, 5, 1.1, 'bag'], [-20, 1, 1.6, 1.6, 1.1, 'crate'],
      [-19, 18, 7, 4, 3.6, 'metal'], [-36, 21, 2.6, 6, 2.7, 'cont'], [-28, 26, 5, 2.4, 2.4, 'truck'], [-14, 26.5, 2.6, 6, 2.7, 'cont'], [-8, 20, 1.6, 1.6, 1.1, 'crate'], [-6.4, 20, 1.6, 1.6, 2.1, 'crate'], [-7, 30.5, 6, 2.6, 2.7, 'cont'], [-20.5, 30, 1.6, 1.6, 1.1, 'crate'], [-1, 25.5, 2, 1, 1.1, 'bag'],
      [-46, -8, 1, 3, 1.1, 'bag'], [-46, 8, 1, 3, 1.1, 'bag'], [-51.5, 21, 6, 7, 3.6, 'metal'],
    ] },
    { id: 'desert', name: 'Dustline', sky: 'desert', half: [
      // market: tight walled rooms and an alley straight through
      [-13, -7, 0.6, 5, 3.4, 'mud'], [-13, 1, 0.6, 3.8, 3.4, 'mud'], [-13, 7, 0.6, 2.2, 3.4, 'mud'], [-8, -9.4, 10.5, 0.6, 3.4, 'mud'], [-10.6, 8, 5.4, 0.6, 3.4, 'mud'], [-3, 8, 4.4, 0.6, 3.4, 'mud'], [-7, -2.8, 0.6, 6, 3.4, 'mud'], [-10, -0.2, 3, 0.6, 3.4, 'mud'], [-4.6, 3.6, 5, 0.6, 3.4, 'mud'], [-3.4, -4.6, 1.6, 1.6, 1.1, 'crate'], [-10.4, 5.4, 1.6, 1.6, 1.1, 'crate'], [-1.1, -0.6, 2.2, 1, 1.1, 'crate'],
      [-31, -29, 4, 1, 1.1, 'bag'], [-23, -23.5, 1, 4, 1.1, 'bag'], [-15, -30, 5, 2.4, 2, 'truck'], [-7, -25, 4, 1, 1.1, 'bag'], [-1.2, -30.4, 2.4, 1.6, 1.1, 'crate'],
      [-33, -16, 9, 4, 3.6, 'mud'], [-20, -16, 7, 4, 3.6, 'mud'], [-10, -16.6, 5, 3, 3.6, 'mud'],
      [-36, -4, 1, 5, 1.1, 'bag'], [-27, 0, 5, 2.4, 2.2, 'truck'], [-20, -6, 1.6, 1.6, 1.1, 'crate'], [-18.5, 6, 1, 5, 1.1, 'bag'],
      [-20, 18, 0.6, 7, 3.2, 'mud'], [-16.6, 21.2, 7.4, 0.6, 3.2, 'mud'], [-13.2, 17.8, 0.6, 3, 3.2, 'mud'], [-36, 21, 5, 4, 3.6, 'mud'], [-28, 27, 5, 1, 1.1, 'bag'], [-17, 28.4, 6, 3, 3.4, 'mud'], [-7, 24, 1.6, 1.6, 1.1, 'crate'], [-7, 30, 5, 2.4, 2.2, 'truck'], [-6, 17, 4, 1, 1.1, 'bag'],
      [-46, -8, 1, 3, 1.1, 'bag'], [-46, 8, 1, 3, 1.1, 'bag'], [-52, 20, 5, 7, 3.6, 'mud'],
    ] },
  ];
  const MW = 112, MD = 68;
  const MAPS = HALVES.map(h => {
    const half = [...NEST, ...LOOKOUT, ...h.half], raw = [...half, ...half.map(b => [-b[0], ...b.slice(1)])];
    const wall = [[0, -MD / 2 - 1, MW + 4, 2, 7, 'edge'], [0, MD / 2 + 1, MW + 4, 2, 7, 'edge'], [-MW / 2 - 1, 0, 2, MD + 4, 7, 'edge'], [MW / 2 + 1, 0, 2, MD + 4, 7, 'edge']];
    const boxes = [...raw, ...wall].map(([x, z, w, d, hh, k, b]) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y: b || 0, h: hh, k }));
    const ramps = []; RAMPS.forEach(([a, b, z, d, hh]) => { ramps.push({ x0: a, x1: b, z0: z - d / 2, z1: z + d / 2, h: hh, up: 1 }); ramps.push({ x0: -b, x1: -a, z0: z - d / 2, z1: z + d / 2, h: hh, up: -1 }); });
    RAMPS_Z.forEach(([x, w, lo, hi, hh]) => [x, -x].forEach(c => ramps.push({ x0: c - w / 2, x1: c + w / 2, z0: Math.min(lo, hi), z1: Math.max(lo, hi), h: hh, az: 1, up: hi > lo ? 1 : -1 })));
    // bullets see a ramp as a short staircase
    ramps.forEach(m => { const n = 10, w = (m.az ? m.z1 - m.z0 : m.x1 - m.x0) / n; for (let i = 0; i < n; i++) boxes.push({ x0: m.az ? m.x0 : m.x0 + w * i, x1: m.az ? m.x1 : m.x0 + w * (i + 1), z0: m.az ? m.z0 + w * i : m.z0, z1: m.az ? m.z0 + w * (i + 1) : m.z1, y: 0, h: m.h * (m.up > 0 ? i + 0.4 : n - i - 0.6) / n, k: 'step' }); });
    return { id: h.id, name: h.name, sky: h.sky, boxes, ramps, solid: boxes.filter(b => b.k !== 'step'), plats: boxes.filter(b => b.k === 'plat'), bases: [{ x: -50, z: 0 }, { x: 50, z: 0 }], nests: [[{ x: -39.4, z: -26.8 }, { x: -28, z: 12.5 }], [{ x: 39.4, z: -26.8 }, { x: 28, z: 12.5 }]], grid: null };
  });

  /* ---------- geometry ---------- */
  // distance along a ray to the first wall or the ground (max if nothing is hit)
  function rayWorld(boxes, ox, oy, oz, dx, dy, dz, max) {
    let best = max; if (dy < 0) { const t = -oy / dy; if (t < best) best = Math.max(0, t); }
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i]; let t0 = 0, t1 = best;
      if (Math.abs(dx) < 1e-9) { if (ox < b.x0 || ox > b.x1) continue; } else { let a = (b.x0 - ox) / dx, c = (b.x1 - ox) / dx; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) continue; }
      if (Math.abs(dz) < 1e-9) { if (oz < b.z0 || oz > b.z1) continue; } else { let a = (b.z0 - oz) / dz, c = (b.z1 - oz) / dz; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) continue; }
      if (Math.abs(dy) < 1e-9) { if (oy > b.h || oy < b.y) continue; } else { let a = (b.y - oy) / dy, c = (b.h - oy) / dy; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) continue; }
      if (t0 < best) best = t0;
    }
    return best;
  }
  const clear = (boxes, ax, ay, az, bx, by, bz) => { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz); return l < 0.01 || rayWorld(boxes, ax, ay, az, dx / l, dy / l, dz / l, l) >= l - 0.02; };
  const dirOf = (yaw, pitch) => { const c = Math.cos(pitch); return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c]; };
  // ray against one soldier: null or { t, head }
  function rayBody(px, py, pz, st, ox, oy, oz, dx, dy, dz) {
    oy -= py; const r = st === 2 ? 0.6 : 0.38, h = H[st], fx = ox - px, fz = oz - pz, a = dx * dx + dz * dz; if (a < 1e-9) return null;
    const b = fx * dx + fz * dz, c = fx * fx + fz * fz - r * r, q = b * b - a * c; if (q < 0) return null;
    const s = Math.sqrt(q), t0 = Math.max(0, (-b - s) / a), t1 = (-b + s) / a; if (t1 < 0) return null;
    const y0 = oy + dy * t0, y1 = oy + dy * t1, lo = Math.min(y0, y1), hi = Math.max(y0, y1); if (hi < 0 || lo > h) return null;
    const tm = Math.max(0, -b / a), ym = oy + dy * tm, miss = Math.hypot(fx + dx * tm, fz + dz * tm);
    const f = ym / h; let z = 2; if (st === 2) z = 2; else if (ym > h - 0.34) z = miss < 0.24 ? 0 : 4; else if (f > 0.46 && miss > 0.27) z = 4; else if (f > 0.65 && f < 0.77 && miss < 0.09) z = 1; else if (f > 0.63) z = 2; else if (f > 0.5) z = 3; else if (f > 0.27) z = 5; else z = 6;
    return { t: t0, zone: z };
  }
  // height of the walkable ground: 0, a ramp or a platform
  function floorAt(m, x, z) {
    let h = 0; for (const b of m.plats) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) h = Math.max(h, b.h);
    for (const r of m.ramps) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) h = Math.max(h, r.h * (r.az ? (r.up > 0 ? z - r.z0 : r.z1 - z) / (r.z1 - r.z0) : (r.up > 0 ? x - r.x0 : r.x1 - x) / (r.x1 - r.x0))); return h;
  }
  // one slice of walking; the browser runs this too, so your own character moves the instant you touch the stick
  function move(p, inp, dt, m) {
    let mx = clamp(inp.mx, -1, 1), mz = clamp(inp.mz, -1, 1); const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    const sp = SPEED[p.st] * WEAPONS[p.w].run * (inp.btn & BTN.aim || inp.btn & BTN.reach ? 0.55 : 1) * (inp.btn & BTN.use ? 0 : 1), s = Math.sin(inp.yaw), c = Math.cos(inp.yaw), ox = p.x, oz = p.z;
    p.vx = (mx * c + mz * -s) * sp; p.vz = (-mx * s + mz * -c) * sp; p.x += p.vx * dt; p.z += p.vz * dt; collide(p, m);
    if (floorAt(m, p.x, p.z) > p.y + 0.5) { const nx = p.x, nz = p.z; p.z = oz; if (floorAt(m, p.x, p.z) > p.y + 0.5) { p.x = ox; p.z = nz; if (floorAt(m, p.x, p.z) > p.y + 0.5) p.z = oz; } else p.x = nx; }
    const f = floorAt(m, p.x, p.z); p.y = f > p.y ? f : Math.max(f, p.y - 9 * dt);
  }
  // pocket-universe holes drag everybody in, friend or foe
  function pull(p, holes, dt) { if (holes) for (const h of holes) { const dx = h.x - p.x, dz = h.z - p.z, d = Math.hypot(dx, dz); if (d < 8 && d > 0.05) { const k = Math.min(d, 6.4 * (1 - d / 8) * dt); p.x += dx / d * k; p.z += dz / d * k; } } }
  function collide(p, m) { const boxes = m.solid;
    for (let n = 0; n < 2; n++) for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i]; if (b.h <= p.y + 0.45 || b.y > p.y + 1) continue; const nx = clamp(p.x, b.x0, b.x1), nz = clamp(p.z, b.z0, b.z1), dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz; if (d2 >= RAD * RAD) continue;
      if (d2 > 1e-9) { const d = Math.sqrt(d2); p.x = nx + dx / d * RAD; p.z = nz + dz / d * RAD; }
      else { const l = p.x - b.x0, r = b.x1 - p.x, u = p.z - b.z0, w = b.z1 - p.z, m = Math.min(l, r, u, w); if (m === l) p.x = b.x0 - RAD; else if (m === r) p.x = b.x1 + RAD; else if (m === u) p.z = b.z0 - RAD; else p.z = b.z1 + RAD; }
    }
    p.x = clamp(p.x, -MW / 2 + RAD, MW / 2 - RAD); p.z = clamp(p.z, -MD / 2 + RAD, MD / 2 - RAD);
  }

  /* ---------- pathfinding for bots: A* over 1 m squares ---------- */
  function gridOf(map) {
    if (map.grid) return map.grid; const g = new Uint8Array(MW * MD), h = map.hgt = new Float32Array(MW * MD);
    for (let z = 0; z < MD; z++) for (let x = 0; x < MW; x++) { const cx = x - MW / 2 + 0.5, cz = z - MD / 2 + 0.5, f = h[z * MW + x] = floorAt(map, cx, cz); g[z * MW + x] = map.solid.some(b => b.h > f + 0.45 && b.y < f + 1 && cx > b.x0 - 0.42 && cx < b.x1 + 0.42 && cz > b.z0 - 0.42 && cz < b.z1 + 0.42) ? 1 : 0; }
    return map.grid = g;
  }
  const cellX = x => clamp(Math.floor(x + MW / 2), 0, MW - 1), cellZ = z => clamp(Math.floor(z + MD / 2), 0, MD - 1);
  function openCell(g, x, z) { for (let r = 0; r < 6; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const a = x + dx, b = z + dz; if (a >= 0 && b >= 0 && a < MW && b < MD && !g[b * MW + a]) return b * MW + a; } return -1; }
  function path(map, ax, az, bx, bz) {
    const g = gridOf(map), s = openCell(g, cellX(ax), cellZ(az)), e = openCell(g, cellX(bx), cellZ(bz)); if (s < 0 || e < 0) return [];
    const ex = e % MW, ez = (e / MW) | 0, cost = new Float32Array(MW * MD).fill(1e9), from = new Int32Array(MW * MD).fill(-1), done = new Uint8Array(MW * MD), heap = [[0, s]]; cost[s] = 0;
    const push = v => { let i = heap.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return top; };
    while (heap.length) {
      const c = pop()[1]; if (c === e) break; if (done[c]) continue; done[c] = 1; const x = c % MW, z = (c / MW) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue; const a = x + dx, b = z + dz; if (a < 0 || b < 0 || a >= MW || b >= MD) continue; const n = b * MW + a; if (g[n] || done[n] || Math.abs(map.hgt[n] - map.hgt[c]) > 0.6) continue;
        if (dx && dz && (g[z * MW + a] || g[b * MW + x] || Math.abs(map.hgt[z * MW + a] - map.hgt[c]) > 0.6 || Math.abs(map.hgt[b * MW + x] - map.hgt[c]) > 0.6)) continue; const k = cost[c] + (dx && dz ? 1.414 : 1); if (k < cost[n]) { cost[n] = k; from[n] = c; push([k + Math.hypot(a - ex, b - ez), n]); }
      }
    }
    if (from[e] < 0 && e !== s) return []; const out = []; for (let c = e; c >= 0 && c !== s; c = from[c]) out.push({ x: c % MW - MW / 2 + 0.5, z: ((c / MW) | 0) - MD / 2 + 0.5 }); return out.reverse();
  }

  /* ---------- a room: lobby, then rounds, then back to the lobby ---------- */
  function createRoom(o = {}) {
    const send = o.send || (() => {}), rnd = o.random || Math.random;
    const R = { code: o.code || '', priv: !!o.priv, solo: !!o.solo, mapI: o.map != null ? o.map : (rnd() * MAPS.length) | 0, mode: o.mode || 0, diff: o.diff != null ? o.diff : 1, bots: o.bots !== false, phase: 'lobby', t: 0, now: 0, round: 0, score: [0, 0], players: [], nades: [], holes: [], bomb: null, ev: [], count: 0, order: [null, null], winner: -1 };
    let nextId = 1, nadeId = 1, map = MAPS[R.mapI], acc = 0; const ROUNDS = o.rounds || 4;
    const say = (to, m) => send(to, m), all = m => R.players.forEach(p => { if (!p.bot) say(p.id, m); });
    const humans = () => R.players.filter(p => !p.bot), team = t => R.players.filter(p => p.team === t);
    const clean = s => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim();

    function mk(name, tm, bot) {
      const p = { id: nextId++, name, team: tm, bot, op: (rnd() * 6) | 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, st: 0, hp: 100, alive: false, w: 0, am: WEAPONS.map(w => [w.mag, w.spare]), sw: 0, camp: 0, cx: 0, cz: 0, lk: null, vby: 0, pts: 0, dmgBy: {}, last: -9, nades: 2, reach: 0, rc: 0, void: 0, lost: 0, cd: 0, rl: 0, k: 0, d: 0, btn: 0, use: 0, seq: 0, q: [], budget: 0, hist: [], ready: false, inn: bot, chatAt: 0, chatN: 0, spot: -9, ai: null };
      Object.defineProperty(p, 'mag', { get: () => p.am[p.w][0], set: v => { p.am[p.w][0] = v; } }); Object.defineProperty(p, 'spare', { get: () => p.am[p.w][1], set: v => { p.am[p.w][1] = v; } }); return p;
    }
    const botName = () => { const used = new Set(R.players.map(p => p.name)); return BOTNAMES.find(n => !used.has(n) && rnd() < 0.4) || BOTNAMES.find(n => !used.has(n)) || 'Bot'; };
    function fill() { if (!R.bots) { R.players = R.players.filter(p => !p.bot); return; } for (let t = 0; t < 2; t++) { while (team(t).length < SIZE) { const b = mk(botName(), t, true); R.players.push(b); } while (team(t).length > SIZE) { const i = R.players.findIndex(p => p.team === t && p.bot); if (i < 0) break; R.players.splice(i, 1); } } }

    /* ---------- lobby ---------- */
    const roster = () => R.players.map(p => ({ id: p.id, name: p.name, team: p.team, bot: p.bot, op: p.op, pts: p.pts, ready: p.ready, inn: p.inn, voice: !!p.voice, k: p.k, d: p.d }));
    function lobby() { all({ t: 'lobby', phase: R.phase, code: R.code, priv: R.priv, map: R.mapI, mode: R.mode, diff: R.diff, bots: R.bots, count: Math.ceil(R.count), score: R.score, winner: R.winner, host: (humans()[0] || {}).id, players: roster() }); }
    function join(name, op, id) {
      const hs = [0, 1].map(t => team(t).filter(p => !p.bot).length); if (hs[0] + hs[1] >= SIZE * 2) return null;
      const t = hs[0] <= hs[1] ? 0 : 1, p = mk(clean(name).slice(0, 14) || 'Player', t, false); if (id) p.id = id; p.op = clamp(op | 0, 0, 5);
      let n = 2; const base = p.name; while (R.players.some(q => !q.bot && q.name === p.name)) p.name = base.slice(0, 11) + ' ' + n++;
      const i = R.players.findIndex(q => q.team === t && q.bot); if (i >= 0) R.players.splice(i, 1); R.players.push(p); fill();
      say(p.id, { t: 'welcome', id: p.id, code: R.code, solo: R.solo }); sys(p.name + ' joined'); lobby(); return p;
    }
    function leave(id) {
      const i = R.players.findIndex(p => p.id === id); if (i < 0) return; const p = R.players[i];
      if (p.inn && R.phase !== 'lobby') { p.bot = true; p.ready = false; p.voice = false; p.name = botName(); p.q = []; p.ai = null; } else { dropBomb(p); R.players.splice(i, 1); fill(); }
      R.ev.push(['nm', p.id, p.name]); if (humans().length) { sys((i >= 0 && p.bot ? 'A player' : p.name) + ' left'); lobby(); }
    }
    const sys = m => all({ t: 'chat', sys: 1, m });
    // step out of the lobby into a match that is already running: take over one of your team's living bots if there is one
    function dropIn(p) {
      if (p.inn) return; p.inn = true; const b = R.phase === 'live' || R.phase === 'prep' ? R.players.find(q => q.bot && q.team === p.team && q.alive) : null;
      if (b) { for (const k of ['x', 'y', 'z', 'yaw', 'hp', 'st']) p[k] = b[k]; arm(p); p.alive = true; p.nades = b.nades; if (R.bomb && R.bomb.by === b.id) R.bomb.by = p.id; const i = R.players.indexOf(b); R.players.splice(i, 1); } else { const i = R.players.findIndex(q => q.bot && q.team === p.team); if (i >= 0 && team(p.team).length > SIZE) R.players.splice(i, 1); }
      fill(); begin(p); lobby();
    }
    const begin = p => say(p.id, { t: 'start', map: R.mapI, mode: R.mode, diff: R.diff, players: roster() });
    function startMatch() { R.score = [0, 0]; R.round = 0; R.winner = -1; R.players.forEach(p => { p.k = p.d = p.pts = 0; p.inn = true; p.ready = false; }); map = MAPS[R.mapI]; gridOf(map); newRound(); humans().forEach(begin); }

    function recv(id, m) {
      const p = R.players.find(q => q.id === id && !q.bot); if (!p || !m || typeof m !== 'object') return;
      switch (m.t) {
        case 'i': if (!Array.isArray(m.a) || !p.inn) return; for (const a of m.a.slice(0, 12)) {
          if (!Array.isArray(a) || a.length < 12 || !a.every(Number.isFinite) || a[0] <= p.lastQ) continue; p.lastQ = a[0]; if (p.q.length < 40) p.q.push({ seq: a[0], dt: clamp(a[1], 1, 60) / 1000, mx: a[2], mz: a[3], yaw: wrap(a[4]), pitch: clamp(a[5], -1.4, 1.4), btn: a[6] | 0, st: clamp(a[7] | 0, 0, 2), view: a[8], ay: wrap(a[9]), ap: clamp(a[10], -1.4, 1.4), w: clamp(a[11] | 0, 0, WEAPONS.length - 1) });
        } break;
        case 'chat': { const s = clean(m.m).slice(0, 140); if (!s) return; if (R.now - p.chatAt > 6) { p.chatAt = R.now; p.chatN = 0; } if (++p.chatN > 6) return say(id, { t: 'chat', sys: 1, m: 'Slow down a second.' }); const tm = m.team && R.phase !== 'lobby'; R.players.forEach(q => { if (!q.bot && (!tm || q.team === p.team)) say(q.id, { t: 'chat', id: p.id, n: p.name, tm: p.team, to: tm ? 1 : 0, m: s }); }); if (R.solo && R.phase === 'lobby') R.reply = 1.2; break; }
        case 'ready': if (R.phase === 'lobby') { p.ready = !!m.v; lobby(); } else if (m.v) dropIn(p); break;
        case 'kit': if (m.op != null) p.op = clamp(m.op | 0, 0, 5); lobby(); break;
        case 'team': { if (p.inn && R.phase !== 'lobby') return; const o2 = 1 - p.team; if (team(o2).filter(q => !q.bot).length >= SIZE) return; const b = R.players.findIndex(q => q.bot && q.team === o2); if (b >= 0 && R.phase === 'lobby') R.players.splice(b, 1); p.team = o2; fill(); lobby(); break; }
        case 'rules': if (R.phase !== 'lobby' || (humans()[0] || {}).id !== id) return; if (m.map != null) R.mapI = clamp(m.map | 0, 0, MAPS.length - 1); if (m.mode != null) R.mode = clamp(m.mode | 0, 0, 1); if (m.diff != null) R.diff = clamp(m.diff | 0, 0, 2); if (m.bots != null) { R.bots = !!m.bots; fill(); } lobby(); break;
        case 'order': if (R.phase === 'live' && p.alive && ['follow', 'hold', 'attack'].includes(m.o)) { R.order[p.team] = m.o === 'attack' ? null : { o: m.o, id: p.id }; R.players.forEach(q => { if (q.team === p.team && q.bot && q.ai) q.ai.path = []; }); R.players.forEach(q => { if (!q.bot && q.team === p.team) say(q.id, { t: 'radio', id: p.id, n: p.name, o: m.o }); }); } break;
        case 'voice': p.voice = !!m.v; lobby(); break;
        case 'rtc': { const q = R.players.find(z => z.id === m.to && !z.bot); if (q && m.d && typeof m.d === 'object') say(q.id, { t: 'rtc', from: p.id, d: m.d }); break; }
        case 'tolobby': if (R.solo) { R.phase = 'lobby'; R.count = 0; humans().forEach(q => { q.inn = false; q.ready = false; }); lobby(); } break;
      }
    }

    /* ---------- rounds ---------- */
    function arm(p) { p.w = 0; p.am.forEach((a, i) => { a[0] = WEAPONS[i].mag; a[1] = WEAPONS[i].spare; }); p.rl = 0; p.cd = 0; p.sw = 0; p.dmgBy = {}; }
    // points: every way of playing pays, so a sniper, a rusher and a bomb runner can all top the board
    const award = (p, n, name) => { p.pts += n; R.ev.push(['md', p.id, name, n]); };
    function medals(by, q, zone, wi) {
      const d = Math.hypot(by.x - q.x, by.z - q.z); by.pts += 100; if (zone === 0) award(by, 50, 'Headshot'); else if (zone === 1) award(by, 40, 'Heartbreaker');
      if (wi < 3 && d > 45) award(by, 60, 'Long Distance Call'); if (wi === 1 && by.lk && Math.hypot(by.x - by.lk.x, by.z - by.lk.z) > 18) award(by, 40, 'Change of Address'); by.lk = { x: by.x, z: by.z }; if (wi === 2) award(by, 50, 'Sidearm Special'); if (wi < 3 && d < 5) award(by, 40, 'Personal Space'); if (wi === 9) award(by, 30, 'Surprise Inside'); if (wi === 10) award(by, 60, 'Event Horizon');
      if (wi < 3 && Math.abs(wrap(Math.atan2(-(by.x - q.x), -(by.z - q.z)) - q.yaw)) > 2.2) award(by, 40, 'Sneaky Route'); if (R.now - by.last < 4) award(by, 75, 'Double'); by.last = R.now;
    }
    function newRound() {
      R.phase = 'prep'; R.t = 5; R.round++; R.nades = []; R.holes = []; R.order = [null, null]; R.bomb = R.mode === 1 ? { x: 0, z: 0, by: 0, s: 0, t: 0 } : null; fill();
      const g = gridOf(map); if (R.bomb) { const c = openCell(g, cellX(0), cellZ(0)); R.bomb.x = c % MW - MW / 2 + 0.5; R.bomb.z = ((c / MW) | 0) - MD / 2 + 0.5; }
      for (let t = 0; t < 2; t++) team(t).forEach((p, i) => { const s = t ? 1 : -1; p.x = s * (50 + (i % 2) * 1.8); p.z = i * 2.4 - 4.8; p.y = 0; p.vx = p.vz = 0; p.yaw = t ? Math.PI / 2 : -Math.PI / 2; p.pitch = 0; p.st = 0; p.hp = 100; p.alive = p.inn; p.nades = 2; p.reach = 0; p.rc = 0; p.void = 0; p.lost = 0; p.camp = 0; p.cx = 1e3; p.lk = null; p.use = 0; p.btn = 0; p.hist = []; p.ai = null; p.spot = -9; arm(p); collide(p, map); });
      R.ev.push(['round', R.round, R.score[0], R.score[1]]);
    }
    function endRound(w, why) { if (R.phase !== 'live') return; R.phase = 'end'; R.t = 5; if (w >= 0) { R.score[w]++; const up = team(w).filter(p => p.alive); up.forEach(p => { p.pts += 25; }); if (up.length === 1 && team(w).length > 1) award(up[0], 100, 'Last One Standing'); } R.ev.push(['end', w, why, R.score[0], R.score[1]]); }
    const dropBomb = p => { if (R.bomb && R.bomb.by === p.id) { R.bomb.by = 0; R.bomb.x = p.x; R.bomb.z = p.z; } };
    function hurt(p, dmg, by, zone, wi) {
      if (!p.alive || R.phase !== 'live') return; const pk = zone > 0 || rnd() < 0.5 ? 1 : 0; p.lost += pk; p.rc = 0; p.hp -= dmg; if (by !== p) p.dmgBy[by.id] = (p.dmgBy[by.id] || 0) + dmg; if (p.ai) { p.ai.alert = { x: by.x, z: by.z, t: R.now }; }
      R.ev.push(['hit', by.id, p.id, Math.round(dmg), zone, p.hp <= 0 ? 1 : 0, +by.x.toFixed(1), +by.z.toFixed(1), pk]);
      if (p.hp <= 0) { p.hp = 0; p.alive = false; p.d++; p.use = 0; if (by !== p) { by.k++; medals(by, p, zone, wi); for (const k in p.dmgBy) { const h = R.players.find(q => q.id === +k); if (h && h !== by && p.dmgBy[k] >= 35) award(h, 50, 'Assist'); } } dropBomb(p); R.ev.push(['kill', by.id, p.id, wi, zone]); }
    }
    function shoot(p, yaw, pitch, view) {
      const w = WEAPONS[p.w], aim = p.btn & BTN.aim, moving = Math.hypot(p.vx, p.vz) / SPEED[0], sp = (aim ? w.ads : w.hip) * (1 + moving * 1.1) * (p.st === 2 ? 0.5 : p.st ? 0.75 : 1), oy = p.y + EYE[p.st];
      const back = clamp(R.now - view, 0, 0.35), ends = [];
      for (let n = 0; n < (w.pellets || 1); n++) {
        const a = rnd() * 6.283, r = Math.sqrt(rnd()) * sp, [dx, dy, dz] = dirOf(yaw + Math.cos(a) * r, pitch + Math.sin(a) * r); let t = rayWorld(map.boxes, p.x, oy, p.z, dx, dy, dz, 160), hit = null;
        for (const q of R.players) { if (!q.alive || q.team === p.team) continue; const h = p.bot ? q : rewind(q, R.now - back), b = rayBody(h.x, h.y, h.z, h.st, p.x, oy, p.z, dx, dy, dz); if (b && b.t < t) { t = b.t; hit = [q, b.zone]; } }
        if (hit) { const f = t > w.fall ? Math.max(0.45, 1 - (t - w.fall) / (w.fall * 2)) : 1; hurt(hit[0], w.dmg * f * (hit[1] === 0 ? w.head : ZONES[hit[1]][1]), p, hit[1], p.w); }
        if (n < 4) ends.push(+(p.x + dx * t).toFixed(1), +(oy + dy * t).toFixed(1), +(p.z + dz * t).toFixed(1));
      }
      p.spot = R.now; R.ev.push(['shot', p.id, p.w, ...ends]);
      R.players.forEach(q => { if (q.bot && q.alive && q.team !== p.team && q.ai && dist(p, q) < 34 && rnd() < 0.5) q.ai.alert = { x: p.x + (rnd() - 0.5) * 6, z: p.z + (rnd() - 0.5) * 6, t: R.now }; });
    }
    function rewind(q, at) { const h = q.hist; if (!h.length || at >= h[h.length - 1].t) return q; for (let i = h.length - 1; i > 0; i--) if (h[i - 1].t <= at) { const a = h[i - 1], b = h[i], k = (at - a.t) / Math.max(1e-6, b.t - a.t); return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, st: k < 0.5 ? a.st : b.st }; } return h[0]; }

    function act(p, i) {   // apply one input
      const live = R.phase === 'live', dt = i.dt; p.seq = i.seq || p.seq; if (!p.alive) return; p.yaw = i.yaw; p.pitch = i.pitch; p.st = i.st; const was = p.btn; p.btn = i.btn; const w = WEAPONS[i.w];
      if (live) { pull(p, R.holes, dt); move(p, i, dt, map); } else p.vx = p.vz = 0;
      if (i.w !== p.w && live) { p.w = i.w; p.rl = 0; p.rc = 0; p.cd = 0; p.sw = WEAPONS[i.w].draw; R.ev.push(['sw', p.id, i.w]); } else if (i.w !== p.w) p.w = i.w;
      p.cd = Math.max(-dt, p.cd - dt); p.sw = Math.max(0, p.sw - dt);
      if (p.rl > 0) { p.rl -= dt; if (p.rl <= 0) { p.rl = 0; const n = Math.min(w.mag - p.mag, p.spare); p.mag += n; p.spare -= n; } }
      if (!live) return;
      if ((i.btn & BTN.reload || (!p.mag && i.btn & BTN.fire)) && !p.rl && p.mag < w.mag && p.spare > 0) { p.rl = w.reload; p.reach += 0.25; R.ev.push(['rl', p.id]); }
      if (i.btn & BTN.fire && !p.rl && p.mag > 0 && p.cd <= 0 && !p.use && !p.rc && !p.sw) { p.cd += w.cd; p.mag--; shoot(p, i.ay, i.ap, i.view); }
      if (i.btn & BTN.nade && !(was & BTN.nade) && p.nades > 0) { p.nades--; p.reach += 0.25; const [dx, dy, dz] = dirOf(i.ay, clamp(i.ap + 0.22, -1.2, 1.2)); R.nades.push({ id: nadeId++, by: p.id, x: p.x + dx * 0.5, y: p.y + EYE[p.st] + 0.1, z: p.z + dz * 0.5, vx: dx * 17, vy: dy * 17, vz: dz * 17, t: 2.4 }); R.ev.push(['thr', p.id]); }
      if (p.rc > 0) { if (!(i.btn & BTN.reach)) p.rc = 0; else if ((p.rc -= dt) <= 0) { p.rc = 0; rummage(p); } } else if (i.btn & BTN.reach && !(was & BTN.reach) && !p.rl) p.rc = 1.1;
      if (p.alive) useBomb(p, i, dt);
    }
    // reach into a pocket: usually useful, sometimes lint, and past a point the pocket reaches back
    function rummage(p) {
      const k = risk(p.reach); p.reach++; if (rnd() < k) { R.holes.push({ x: p.x, z: p.z, t: 3.2, by: p.id }); R.ev.push(['hole', p.id, +p.x.toFixed(1), +p.z.toFixed(1)]); swallow(p); return; }
      let n = rnd() * 100, it = LOOT[0][0]; for (const [id, w] of LOOT) { if ((n -= w) < 0) { it = id; break; } } const w = WEAPONS[p.w];
      if (it === 'med') p.hp = Math.max(p.hp, Math.min(100, p.hp + 40)); else if (it === 'ammo') p.spare += w.mag * 2; else if (it === 'nade') p.nades++; else if (it === 'plate') p.hp = Math.min(130, p.hp + 30); else if (it === 'sandwich') p.hp = Math.max(p.hp, Math.min(100, p.hp + 10)); else if (it === 'chicken') p.spot = R.now + 2; else if (it === 'pocket') p.lost--;
      R.ev.push(['pk', p.id, it]);
    }
    function swallow(p) { dropBomb(p); p.alive = false; p.void = 3.5; p.use = p.rc = 0; p.btn = 0; R.ev.push(['void', p.id]); }
    function stepHoles(dt) {
      for (const h of R.holes) { h.t -= dt; for (const p of R.players) if (p.alive && p.y < 1.5 && dist(p, h) < 0.9) { p.vby = h.by; swallow(p); } }
      R.holes = R.holes.filter(h => h.t > 0);
      for (const p of R.players) if (p.void > 0 && (p.void -= dt) <= 0) {
        p.void = 0; const near = R.players.filter(q => q.alive); if (near.length && rnd() < 0.35) { const q = near[(rnd() * near.length) | 0], a = rnd() * 6.28; p.x = q.x + Math.cos(a) * 0.9; p.z = q.z + Math.sin(a) * 0.9; p.y = q.y; collide(p, map); p.alive = true; p.hp = 45; p.reach = 0; p.hist = []; p.ai = null; R.ev.push(['back', p.id, q.id]); }
        else { p.d++; const by = R.players.find(q => q.id === p.vby); if (by && by !== p && by.team !== p.team) { by.k++; medals(by, p, 2, 10); } R.ev.push(['kill', by && by !== p ? by.id : p.id, p.id, 10, 2]); } p.vby = 0;
      }
    }
    const canUse = p => { const b = R.bomb; if (!b || !p.alive) return 0; if (b.s === 0 && b.by === p.id && dist(p, map.bases[1 - p.team]) < 5) return 1; if (b.s === 1 && b.team !== p.team && dist(p, b) < 2) return 2; return 0; };
    function useBomb(p, i, dt) {
      const b = R.bomb; if (!b) return; if (b.s === 0 && !b.by && dist(p, b) < 1.4) { b.by = p.id; R.ev.push(['bomb', 'got', p.id]); }
      const u = i.btn & BTN.use ? canUse(p) : 0; if (!u) { p.use = 0; return; } p.use += dt;
      if (u === 1 && p.use > 3) { b.s = 1; b.by = 0; b.team = p.team; b.x = p.x; b.z = p.z; b.t = 35; p.use = 0; R.ev.push(['bomb', 'set', p.id]); award(p, 100, 'Special Delivery'); } else if (u === 2 && p.use > 4) { b.s = 2; p.use = 0; R.ev.push(['bomb', 'cut', p.id]); award(p, 150, 'Return to Sender'); endRound(p.team, 'Charge disarmed'); }
    }
    // Camping: stay in one small area too long and your pockets start to rattle, which puts you on the enemy radar until you move.
    // A sniper up in a nest gets far longer (it is exposed, and the scope glints), and so does anyone guarding a planted charge.
    const inNest = p => p.w === 1 && p.y > 1.5, campMax = p => inNest(p) ? 40 : R.bomb && R.bomb.s === 1 && dist(p, R.bomb) < 14 ? 40 : 14;
    function stepCamp(p, dt) {
      if (!p.alive) return; if (Math.hypot(p.x - p.cx, p.z - p.cz) > 5) { p.cx = p.x; p.cz = p.z; p.camp = 0; return; }
      const m = campMax(p), was = p.camp; p.camp += dt; if (p.camp > m && Math.floor((p.camp - m) / 2.5) !== Math.floor((was - m) / 2.5)) { p.rat = R.now; R.ev.push(['rat', p.id, +p.x.toFixed(1), +p.z.toFixed(1)]); }
    }
    function stepNades(dt) {
      for (const n of R.nades) {
        n.t -= dt; n.vy -= 15 * dt;
        for (const ax of ['x', 'z', 'y']) { const v = 'v' + ax; n[ax] += n[v] * dt; if (n.y < 0.1) { n.y = 0.1; if (n.vy < 0) { n.vy *= -0.35; n.vx *= 0.65; n.vz *= 0.65; } } if (map.boxes.some(b => n.x > b.x0 - 0.08 && n.x < b.x1 + 0.08 && n.z > b.z0 - 0.08 && n.z < b.z1 + 0.08 && n.y < b.h && n.y > b.y)) { n[ax] -= n[v] * dt; n[v] *= -0.4; } }
        if (n.t <= 0) boom(n.x, n.y, n.z, 7, 130, R.players.find(p => p.id === n.by), 9);
      }
      R.nades = R.nades.filter(n => n.t > 0);
    }
    function boom(x, y, z, r, dmg, by, wi) {
      R.ev.push(['boom', +x.toFixed(1), +y.toFixed(1), +z.toFixed(1), r]); if (!by) return;
      for (const p of R.players) { if (!p.alive || (p.team === by.team && p !== by)) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < r && clear(map.boxes, x, Math.max(0.3, y), z, p.x, p.y + H[p.st] * 0.7, p.z)) hurt(p, dmg * (1 - d / r) * (p.st === 2 ? 0.6 : 1) * (p === by ? 0.7 : 1), by, 2, wi); }
    }

    /* ---------- bots ---------- */
    function think(p, dt) {
      const D = DIFF[R.diff], a = p.ai || (p.ai = { path: [], goal: null, next: rnd() * 0.2, tgt: null, seen: 0, err: 0, ea: 0, strafe: 1, sw: 0, burst: 0, alert: null, stuck: 0, lx: p.x, lz: p.z, wp: 0, lane: (rnd() * 3) | 0, snipe: team(p.team).filter(q => q.bot).indexOf(p) === 0, nest: rnd() < 0.7 ? 0 : 1, w: 0, nadeAt: R.now + 4 + rnd() * 10 });
      const i = { dt, mx: 0, mz: 0, yaw: p.yaw, pitch: p.pitch, btn: 0, st: 0, view: R.now, ay: p.yaw, ap: p.pitch, seq: 0, w: p.w }; if (R.phase !== 'live') return i;
      const see = q => { const d = dist(p, q); if (d > D.see * (a.snipe ? 1.5 : 1)) return false; const off = Math.abs(wrap(Math.atan2(-(q.x - p.x), -(q.z - p.z)) - p.yaw)); if (off > 1.05 && d > 5 && a.tgt !== q.id) return false; if (q.st === 2 && d > 22 && R.now - q.spot > 2 && a.tgt !== q.id) return false; return clear(map.boxes, p.x, p.y + EYE[p.st], p.z, q.x, q.y + H[q.st] * 0.85, q.z); };
      if ((a.next -= dt) <= 0) {
        a.next = 0.16 + rnd() * 0.08; let best = null, bd = 1e9; for (const q of R.players) if (q.alive && q.team !== p.team && see(q)) { const d = dist(p, q) * (q.id === a.tgt ? 0.7 : 1); if (d < bd) { bd = d; best = q; } }
        if (best) { if (a.tgt !== best.id) { a.tgt = best.id; a.seen = 0; a.ea = rnd() * 6.28; } a.vis = true; a.alert = { x: best.x, z: best.z, t: R.now }; best.spot = Math.max(best.spot, R.now - 1); } else { a.vis = false; if (a.alert && R.now - a.alert.t > 1.5) a.tgt = null; }
        if (Math.hypot(p.x - a.lx, p.z - a.lz) < 0.12 && a.path.length && !a.vis) { if (++a.stuck > 6) { a.path = []; a.goal = null; a.stuck = 0; } } else a.stuck = 0; a.lx = p.x; a.lz = p.z;
      }
      const t = a.tgt && R.players.find(q => q.id === a.tgt && q.alive), w = WEAPONS[p.w], u = canUse(p), b = R.bomb;
      let face = null;
      if (t && a.vis) {
        a.seen += dt; const d = dist(p, t), e = D.err * (0.35 + Math.exp(-Math.max(0, a.seen - D.react) / D.settle)) * (1 + Math.hypot(t.vx, t.vz) * 0.1), wob = R.now * 2.3 + a.ea;
        const ty = t.y + H[t.st] * 0.6, yaw = Math.atan2(-(t.x - p.x), -(t.z - p.z)) + Math.sin(wob) * e, pit = Math.atan2(ty - p.y - EYE[p.st], d) + Math.cos(wob * 1.3) * e * 0.45; face = yaw; i.pitch = i.ap = pit;
        const on = Math.abs(wrap(yaw - p.yaw)) < 0.12; a.burst -= dt; if (a.burst < -0.35 - d * 0.012) a.burst = 0.35 + rnd() * 0.4;
        if (a.seen > D.react && on && (a.burst > 0 || d < 9)) i.btn |= BTN.fire;
        if (d > 14) i.btn |= BTN.aim; const best = a.snipe && d > 24 ? 1 : !p.am[0][0] && p.am[2][0] && d < 25 ? 2 : p.am[0][0] || p.am[0][1] ? 0 : 2; if (best !== p.w && !p.rl) i.w = best;
        if ((a.sw -= dt) <= 0) { a.sw = 0.6 + rnd() * 1.1; a.strafe = rnd() < 0.3 ? 0 : a.strafe > 0 ? -1 : 1; a.duck = d > 12 && rnd() < 0.35; }
        i.mx = a.strafe * 0.8; const want = [16, 45, 9][p.w]; if (p.y > 1) { i.mx = 0; i.mz = 0; } else i.mz = d > want + 5 ? 0.6 : d < want - 5 ? -0.5 : 0; if (a.duck) { i.st = 1; if (!clear(map.boxes, p.x, p.y + EYE[1], p.z, t.x, t.y + H[t.st] * 0.85, t.z)) i.st = 0; }
        if (p.nades && R.now > a.nadeAt && d > 11 && d < 22) { a.nadeAt = R.now + 12 + rnd() * 14; i.btn |= BTN.nade; i.ap = Math.max(i.ap, 0.02 + (d - 11) * 0.016); }
      } else {
        const lost = a.alert && R.now - a.alert.t < 6 ? a.alert : null, near = goalFor(p, a, lost);
        if (!a.path.length || !a.goal || Math.hypot(a.goal.x - near.x, a.goal.z - near.z) > 3) { if (Math.hypot(near.x - p.x, near.z - p.z) > 1.3) { if (!(a.wait > R.now)) { a.path = path(map, p.x, p.z, near.x, near.z); a.wait = R.now + 0.5; } } else a.path = []; a.goal = { x: near.x, z: near.z }; }
        while (a.path.length && Math.hypot(a.path[0].x - p.x, a.path[0].z - p.z) < 0.6) a.path.shift();
        if (a.path.length) { const n = a.path[0], dir = Math.atan2(-(n.x - p.x), -(n.z - p.z)); face = lost ? Math.atan2(-(lost.x - p.x), -(lost.z - p.z)) : Math.atan2(-(a.path[Math.min(4, a.path.length - 1)].x - p.x), -(a.path[Math.min(4, a.path.length - 1)].z - p.z)); a.dir = dir; const rel = wrap(dir - p.yaw); i.mx = -Math.sin(rel) * 0.92; i.mz = Math.cos(rel) * 0.92; }
        else { if ((a.look = (a.look || 0) - dt) <= 0) { a.look = 1.2 + rnd() * 2; a.ly = (p.team ? Math.PI / 2 : -Math.PI / 2) + (rnd() - 0.5) * 2.4; } face = lost ? Math.atan2(-(lost.x - p.x), -(lost.z - p.z)) : a.ly; i.st = 1; }
        if (!lost) { const wn = p.am[0][0] < 10 && p.am[0][1] ? 0 : a.snipe && p.y > 1 ? 1 : p.am[0][0] || p.am[0][1] ? 0 : 2; if (wn !== p.w && !p.rl) i.w = wn; }
        i.pitch = i.ap = p.pitch * 0.85; if (p.mag < w.mag * 0.5) i.btn |= BTN.reload; else if (!lost && !p.rl && (p.hp < 50 || p.spare < w.mag) && p.reach < 5.5) i.btn |= BTN.reach;
        if (u && (!b || !(lost && R.now - lost.t < 1))) { i.btn |= BTN.use; i.st = 1; }
      }
      if (face != null) { const k = wrap(face - p.yaw), step = D.turn * dt; const ny = wrap(p.yaw + clamp(k, -step, step)); if (!(t && a.vis) && a.path.length) { const rel = wrap(a.dir - ny); i.mx = -Math.sin(rel) * 0.92; i.mz = Math.cos(rel) * 0.92; } i.yaw = i.ay = ny; }
      return i;
    }
    function goalFor(p, a, lost) {
      const foe = map.bases[1 - p.team], own = map.bases[p.team], b = R.bomb, mates = team(p.team).filter(q => q.alive), rank = mates.indexOf(p), ord = R.order[p.team];
      if (b) {
        if (b.s === 1) { if (b.team !== p.team) return rank < 2 || dist(p, b) < 8 ? b : { x: b.x + (rank - 2) * 3, z: b.z + 4 }; return { x: b.x + (p.team ? 5 : -5), z: b.z + (rank - 1.5) * 3.5 }; }
        if (b.by === p.id) return foe; if (!b.by && !(ord && ord.o)) { const n = mates.filter(q => q.bot).sort((m, n2) => dist(m, b) - dist(n2, b)); if (n[0] === p || n[1] === p) return b; }
      }
      if (ord) { const l = R.players.find(q => q.id === ord.id); if (ord.o === 'hold') { if (!a.hold || a.holdO !== ord) { a.hold = { x: p.x, z: p.z }; a.holdO = ord; } if (p.camp > 11) a.hold = { x: p.x + (p.x > a.hold.x ? -6 : 6), z: a.hold.z }; return a.hold; } if (l && l.alive) return { x: l.x + Math.sin(rank * 2.1) * 2.6, z: l.z + Math.cos(rank * 2.1) * 2.6 }; }
      if (a.snipe && !(b && b.s === 1)) { if (p.camp > 32) { a.nest = 1 - a.nest; p.camp = 0; p.cx = 1e3; } if (R.t < 60) a.snipe = false; return map.nests[p.team][a.nest]; }
      if (R.t < 100 && !(b && b.s === 1)) { let n = null, nd = 1e9; R.players.forEach(q => { if (q.alive && q.team !== p.team && dist(p, q) < nd) { nd = dist(p, q); n = q; } }); if (n && b && b.by === p.id) return foe; if (n) return { x: Math.round(n.x / 6) * 6, z: Math.round(n.z / 6) * 6 }; }
      if (lost) return lost;
      if (b && b.by) { const c = R.players.find(q => q.id === b.by); if (c && c.team === p.team) return { x: c.x + Math.sin(rank * 2) * 3, z: c.z + Math.cos(rank * 2) * 3 }; if (rank < 2) return { x: own.x * 0.88, z: (rank - 0.5) * 6 }; }
      const lane = [-26, 0, 24][a.lane], s = p.team ? -1 : 1, wps = [{ x: -24 * s, z: lane }, { x: 0, z: lane }, { x: 24 * s, z: lane }, { x: foe.x, z: 0 }], g = wps[a.wp % 4]; if (Math.hypot(g.x - p.x, g.z - p.z) < 3.5) { a.wp++; if (a.wp % 4 === 0) a.lane = (rnd() * 3) | 0; } return wps[a.wp % 4];
    }

    /* ---------- clock ---------- */
    function step(dt) {
      R.now += dt;
      if (R.phase === 'lobby') {
        if (R.reply && (R.reply -= dt) <= 0) { R.reply = 0; const b = R.players.filter(p => p.bot); if (b.length) { const c = b[(rnd() * b.length) | 0]; all({ t: 'chat', id: c.id, n: c.name + ' (bot)', tm: c.team, m: BOTSAY[(rnd() * BOTSAY.length) | 0] }); } }
        const h = humans(), rd = h.filter(p => p.ready).length, was = Math.ceil(R.count);
        if (!rd) R.count = 0; else { const cap = rd === h.length ? (h.length === 1 ? 1 : 5) : 30; if (!R.count || R.count > cap) R.count = cap; R.count -= dt; if (R.count <= 0) { R.count = 0; if (!R.bots && (!team(0).length || !team(1).length)) { h.forEach(p => { p.ready = false; }); sys('Turn bots on, or get at least one player on each team.'); lobby(); return; } startMatch(); return; } }
        if (Math.ceil(R.count) !== was) lobby(); return;
      }
      R.t -= dt;
      for (const p of R.players) {
        if (p.bot) { if (p.alive) { const i = think(p, dt); act(p, i); } }
        else { p.budget = Math.min(0.5, p.budget + dt * 1.08); while (p.q.length && p.budget >= p.q[0].dt) { const i = p.q.shift(); p.budget -= i.dt; act(p, i); if (R.phase === 'lobby') break; } if (!p.q.length) { p.idle = (p.idle || 0) + dt; if (p.idle > 0.3) p.vx = p.vz = 0; } else p.idle = 0; }
        if (R.phase === 'live') stepCamp(p, dt);
        p.hist.push({ t: R.now, x: p.x, y: p.y, z: p.z, st: p.st }); if (p.hist.length > 12) p.hist.shift();
      }
      if (R.phase === 'live' || R.phase === 'end') stepNades(dt); if (R.phase === 'live') stepHoles(dt);
      if (R.phase === 'prep' && R.t <= 0) { R.phase = 'live'; R.t = 210; R.ev.push(['go']); }
      else if (R.phase === 'live') {
        const b = R.bomb, al = [0, 1].map(t => team(t).filter(p => p.alive || p.void > 0).length); if (b && b.by) { const c = R.players.find(p => p.id === b.by); if (c) { b.x = c.x; b.z = c.z; } else b.by = 0; }
        if (b && b.s === 1) { b.t -= dt; if (b.t <= 0) { b.s = 3; R.ev.push(['boom', +b.x.toFixed(1), 0.5, +b.z.toFixed(1), 14]); endRound(b.team, 'Camp destroyed'); } else if (!al[1 - b.team]) endRound(b.team, 'Enemy team eliminated'); }
        else if (!al[0] || !al[1]) endRound(al[0] ? 0 : al[1] ? 1 : -1, al[0] || al[1] ? 'Enemy team eliminated' : 'Nobody left standing');
        else if (R.t <= 0) endRound(al[0] > al[1] ? 0 : al[1] > al[0] ? 1 : -1, 'Out of time');
      } else if (R.phase === 'end' && R.t <= 0) {
        if (R.score[0] >= ROUNDS || R.score[1] >= ROUNDS || R.round >= ROUNDS * 2 + 1) { R.phase = 'lobby'; R.winner = R.score[0] === R.score[1] ? -1 : R.score[0] > R.score[1] ? 0 : 1; R.count = 0; humans().forEach(p => { p.inn = false; p.ready = false; p.q = []; }); flush(); all({ t: 'over', winner: R.winner, score: R.score, players: roster() }); R.mapI = (R.mapI + 1) % MAPS.length; lobby(); return; }
        else newRound();
      }
      if ((acc += dt) >= 0.049) { acc = 0; flush(); }
    }
    function flush() {
      const ps = R.players.map(p => [p.id, +p.x.toFixed(2), +p.z.toFixed(2), +p.yaw.toFixed(2), +p.pitch.toFixed(2), p.st, Math.ceil(p.hp), p.alive ? 1 : 0, p.team, p.w, p.btn & 2 ? 1 : 0, p.rl > 0 ? 1 : 0, R.now - p.spot < 2 ? 1 : 0, p.k, p.d, p.lost, p.void > 0 ? 1 : 0, +p.y.toFixed(2), p.pts, p.camp > campMax(p) ? 1 : 0]);
      const b = R.bomb, base = { t: 's', n: +R.now.toFixed(3), ph: R.phase, c: +R.t.toFixed(1), sc: R.score, r: R.round, p: ps, g: R.nades.map(n => [n.id, +n.x.toFixed(2), +n.y.toFixed(2), +n.z.toFixed(2)]), b: b && [+b.x.toFixed(1), +b.z.toFixed(1), b.by, b.s, Math.ceil(b.t), b.team == null ? -1 : b.team], h: R.holes.map(h => [+h.x.toFixed(1), +h.z.toFixed(1), +h.t.toFixed(1)]), e: R.ev };
      for (const p of R.players) if (!p.bot && p.inn) say(p.id, { ...base, me: [p.seq, +p.x.toFixed(4), +p.z.toFixed(4), p.mag, p.spare, p.nades, p.rl > 0 ? 1 : 0, +p.use.toFixed(2), canUse(p), p.w, +p.reach.toFixed(2), +p.rc.toFixed(2), +p.y.toFixed(3), p.am.map(a => a[0] + a[1]), +(p.camp / campMax(p)).toFixed(2)] });
      R.ev = [];
    }
    fill();
    return { R, join, leave, recv, step, humans, get full() { return humans().length >= SIZE * 2; } };
  }
  return { createRoom, ZONES, floorAt, risk, pull, MAPS, MODES, DIFF, WEAPONS, TEAMS, BTN, H, EYE, SPEED, MW, MD, SIZE, move, rayWorld, rayBody, clear, dirOf, wrap, clamp, path, gridOf };
})();
