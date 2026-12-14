import * as THREE from 'three';

/* The Step Simulator: a joke. You can't get your real steps in, so walk a little character around a house instead.
   The more you walk, the more the place goes from a condemned dump to a billionaire's palace. */
export function createSim(env) {
  const { makeAvatar, getMe, toast, loadRemote, saveRemote, showBoard, onExit } = env;
  const TIERS = [[0, 'Condemned Dump'], [500, 'Total Dump'], [1500, 'Fixer-Upper'], [3000, 'Starter Home'], [6000, 'Cozy Home'], [10000, 'Nice Suburban House'],
    [15000, 'Dream Home'], [22000, 'Luxury Estate'], [30000, 'Mansion'], [45000, 'Billionaire Palace']];
  const KEY = 'ryoft-sim-steps', CKEY = 'ryoft-sim-cycles', WARN = 52000, IMPACT = 60000;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const C = hex => new THREE.Color(hex);
  const mix = (a, b, t) => C(a).lerp(C(b), clamp(t));
  let root, canvas, renderer, scene, camera, hud = {}, raf = 0, running = false, built = false, last = 0;
  let warned = false, warned2 = false, cycles = 0, booming = null, ast = null, fxG = null, ground = null, steps = 0, shown = -1, mult = 1, tier = 0, lastSaved = 0, saveTimer = 0, dirty = false;
  let yaw = 0, pitch = 0.6, camDist = 5.6, faceYaw = 0, moveX = 0, moveZ = 0, stickId = null, dragId = null, dragLast = null;
  const keys = new Set(), player = new THREE.Vector3(0, 0, -9);
  let avatar = null, walkPhase = 0, moving = 0, stepAcc = 0, lastFoot = '', stumble = 0, padLeap = 0, padDir = null;
  const walls = [], solids = [], items = [], mats = {}, tidy = [], flick = [];

  /* ---------- tiny builders ---------- */
  const mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const add = (o, p = scene) => { p.add(o); return o; };
  const box = (w, h, d, m, x, y, z, p = scene) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return add(o, p); };
  const cyl = (rt, rb, h, m, x, y, z, p = scene, seg = 10) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x, y, z); return add(o, p); };
  const ball = (r, m, x, y, z, p = scene) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), m); o.position.set(x, y, z); return add(o, p); };
  const plane = (w, d, m, x, y, z, p = scene) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); return add(o, p); };
  const wall = (x, z, w, d, h, m) => { const o = box(w, h, d, m, x, h / 2, z); walls.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 }); return o; };
  const solid = (o, hx, hz) => { solids.push({ o, hx, hz }); return o; };
  const pyramid = (hx, hz, h, m, x, y, z, p = scene) => { const o = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 4), m); o.rotation.y = Math.PI / 4; o.scale.set(hx * Math.SQRT2, h, hz * Math.SQRT2); o.position.set(x, y, z); return add(o, p); };
  // an item that pops in ('appear') or pops away ('vanish') as the step count crosses a threshold
  const gate = (o, from, kind = 'appear', span = 450, v0 = 0, v1 = 0) => { const b = o.scale.clone(); items.push({ o, from, to: from + span, kind, b, v0, v1 }); return o; };
  const grp = (x = 0, y = 0, z = 0, p = scene) => { const g = new THREE.Group(); g.position.set(x, y, z); return add(g, p); };
  // furniture that starts out wrecked and ends up neatly arranged
  const tidyUp = (o, messy, neat, k = 5500) => { tidy.push({ o, m: messy, n: neat, k }); o.position.set(neat.x, neat.y ?? o.position.y, neat.z); o.rotation.y = neat.r || 0; return o; };
  const pick3 = i => [0x6a5040, 0x8a6a4a, 0x4a4038, 0x9a7a5a, 0x555555][i % 5];
  const rnd = (() => { let h = 20240229; return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; }; })();

  /* ---------- the world ---------- */
  function build() {
    scene = new THREE.Scene(); scene.background = C(0x8a9486); scene.fog = new THREE.Fog(0x8a9486, 30, 110);
    mats.hemi = new THREE.HemisphereLight(0xdfe8ff, 0x4a4030, 0.7); scene.add(mats.hemi);
    mats.sun = new THREE.DirectionalLight(0xfff2d0, 0.7); mats.sun.position.set(-20, 40, -15); scene.add(mats.sun);
    mats.bulb = new THREE.PointLight(0xffe0a0, 0, 12, 1.6); mats.bulb.position.set(0, 2.9, 0); scene.add(mats.bulb);
    const M = mats;
    M.ground = mat(0x6c6a45); M.yard = mat(0x6c6a45); M.front = mat(0x6c6a45); M.wall = mat(0x8c8a66); M.floor = mat(0x5a4a34); M.roof = mat(0x4b4038);
    M.trim = mat(0x6a5a44); M.glass = mat(0x667066); M.wood = mat(0x5a4326); M.fab = mat(0x6a5646); M.fab2 = mat(0x4f5e52); M.fence = mat(0x6d5a3c);
    M.road = mat(0x2d2d2f); M.walk = mat(0x8a8a86); M.stone = mat(0x9a9890); M.metal = mat(0x777a7c); M.dirt = mat(0x2c2318);
    M.leaf = mat(0x6a7a3a); M.trunk = mat(0x4a3a2a); M.gold = mat(0xb8962e); M.water = mat(0x6aa8d8, { emissive: 0x153a55 });
    ground = plane(500, 500, M.ground, 0, -0.02, 0);

    /* house shell */
    const H = 3.2, T = 0.3;
    plane(14, 10, M.floor, 0, 0.02, 0);
    const wallPiece = (x, z, w, d) => wall(x, z, w, d, H, M.wall);
    wallPiece(-4.05, -5, 5.9, T); wallPiece(4.05, -5, 5.9, T);                 // front, with the door gap in the middle
    wallPiece(-5.55, 5, 2.9, T); wallPiece(2.55, 5, 8.9, T);                   // back, door gap near the left
    wallPiece(-7, 0, T, 10); wallPiece(7, 0, T, 10);
    box(2.2, 0.8, T, M.wall, 0, H - 0.4, -5); box(2.2, 0.8, T, M.wall, -3, H - 0.4, 5);
    const windowAt = (x, z, rot) => { const g = grp(x, 1.7, z); g.rotation.y = rot; box(2.1, 1.3, 0.12, M.trim, 0, 0, 0, g); const gl = box(1.9, 1.1, 0.16, M.glass, 0, 0, 0, g); return gl; };
    windowAt(-4, -5.02, 0); windowAt(4, -5.02, 0); windowAt(-7.02, -2.5, Math.PI / 2); windowAt(-7.02, 2.5, Math.PI / 2); windowAt(7.02, -2.5, Math.PI / 2); windowAt(7.02, 2.5, Math.PI / 2); windowAt(3, 5.02, 0);
    const door = box(1.9, 2.4, 0.1, mat(0x3a2a1a), 0, 1.2, -5.1); door.visible = true; M.door = door.material; door.position.x = 1.05; door.rotation.y = -1.2; door.position.z = -4.55;
    M.roofG = grp(); const roof = pyramid(8, 6, 2.4, M.roof, 0, H + 1.2, 0, M.roofG);
    M.roofMesh = roof; M.roofG.position.y = 0;
    const chimney = box(0.9, 2.2, 0.9, M.stone, 4, H + 1.2, 1.5, M.roofG);

    /* living room */
    const couch = grp(); box(1.0, 0.5, 2.6, M.fab, 0, 0.3, 0, couch); box(0.3, 0.9, 2.6, M.fab, 0.5, 0.65, 0, couch); box(1.0, 0.7, 0.3, M.fab, 0, 0.5, 1.3, couch); box(1.0, 0.7, 0.3, M.fab, 0, 0.5, -1.3, couch);
    tidyUp(couch, { x: -1.4, z: 2.9, r: 1.0, y: 0.1 }, { x: -2.8, z: -0.2, r: 0, y: 0 }); solid(couch, 1.4, 1.4);
    const ctab = grp(); box(1.5, 0.08, 0.8, M.wood, 0, 0.45, 0, ctab); for (const [a, b] of [[-.65, -.3], [.65, -.3], [-.65, .3], [.65, .3]]) box(0.08, 0.45, 0.08, M.wood, a, 0.22, b, ctab);
    tidyUp(ctab, { x: -5.5, z: -3.4, r: 2.0 }, { x: -4.5, z: -0.2, r: Math.PI / 2 }); solid(ctab, 0.6, 0.8);
    const tv = grp(); const tvs = box(0.15, 0.9, 1.6, mat(0x111214), 0, 1.0, 0, tv); box(0.5, 0.7, 1.6, M.wood, 0.1, 0.35, 0, tv); M.tvScreen = tvs.material;
    tidyUp(tv, { x: -5.2, z: 3.6, r: 0.9 }, { x: -6.6, z: -0.2, r: 0 }); solid(tv, 0.5, 0.9); M.tv = tv;
    const lamp = grp(); cyl(0.05, 0.12, 1.5, M.metal, 0, 0.75, 0, lamp); cyl(0.3, 0.45, 0.4, mat(0xd8caa0), 0, 1.6, 0, lamp);
    tidyUp(lamp, { x: -3.5, z: -4, r: 0, y: 0 }, { x: -6.2, z: -4.1, r: 0 }); lamp.rotation.z = 0.5; items.push({ lampTilt: lamp });
    const shelf = grp(); box(2.4, 2.2, 0.45, M.wood, 0, 1.1, 0, shelf); for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) box(0.25, 0.3, 0.3, mat([0x8a3a3a, 0x3a5a8a, 0x3a7a4a, 0xb8962e][(i + j) % 4]), -1 + j * 0.4, 0.4 + i * 0.5, 0.05, shelf);
    tidyUp(shelf, { x: -6.7, z: 1.5, r: 0.5 }, { x: -6.7, z: 3.4, r: Math.PI / 2 }); solid(shelf, 0.4, 1.2);

    /* dining table, with four chairs to walk around */
    const table = grp(); box(2.4, 0.1, 1.2, M.wood, 0, 0.8, 0, table); for (const [a, b] of [[-1, -.45], [1, -.45], [-1, .45], [1, .45]]) box(0.1, 0.8, 0.1, M.wood, a, 0.4, b, table);
    tidyUp(table, { x: 3.0, z: 0.8, r: 0.35 }, { x: 3.2, z: 0, r: 0 }); solid(table, 1.3, 0.7); M.table = table;
    const chairSpots = [[-0.8, -1.0, 0], [0.8, -1.0, 0], [-0.8, 1.0, Math.PI], [0.8, 1.0, Math.PI]];
    chairSpots.forEach(([a, b, r], i) => {
      const ch = grp(); box(0.5, 0.08, 0.5, M.wood, 0, 0.5, 0, ch); box(0.5, 0.6, 0.08, M.wood, 0, 0.85, 0.22, ch); for (const [p, q] of [[-.2, -.2], [.2, -.2], [-.2, .2], [.2, .2]]) box(0.06, 0.5, 0.06, M.wood, p, 0.25, q, ch);
      const neat = { x: 3.2 + a, z: b, r: r }, m = i === 1 ? { x: 1.4, z: 2.6, r: 1.2, y: 0 } : { x: 3.2 + a * 1.7 + rnd() * 2, z: b * 2 + rnd(), r: rnd() * 6 };
      tidyUp(ch, m, neat); solid(ch, 0.3, 0.3); if (i === 1) { ch.rotation.z = 1.4; ch.userData.fallen = true; }
    });
    /* kitchen */
    const counter = box(6.5, 0.95, 0.8, mat(0x74685a), 3.5, 0.475, 4.5); M.counter = counter.material; walls.push({ x0: 0.25, x1: 6.75, z0: 4.1, z1: 4.9 });
    const fridge = box(0.9, 2.0, 0.8, M.metal, -0.6, 1.0, 4.5); walls.push({ x0: -1.05, x1: -0.15, z0: 4.1, z1: 4.9 });
    box(1.0, 0.1, 0.6, mat(0x222), 2, 0.97, 4.5);
    /* rug, art, plants, chandelier (these arrive as you walk) */
    const rug = gate(plane(4, 3, mat(0x7a2e3a), -3.6, 0.04, -0.2), 3200); const rug2 = gate(plane(3.4, 2.4, mat(0x2d4a6a), 3.2, 0.045, 0), 5200);
    [[-3, -4.85, 0, 0x2b5a8a], [3, -4.85, 0, 0x8a4a2b], [-6.85, -1.2, Math.PI / 2, 0x4a2b6a], [6.85, 0, -Math.PI / 2, 0x2b6a4a], [-6.85, 4.2, Math.PI / 2, 0x6a2b2b]].forEach(([x, z, r, c]) => {
      const a = grp(x, 1.9, z); a.rotation.y = r; box(1.4, 1.0, 0.07, M.gold, 0, 0, 0, a); box(1.2, 0.8, 0.09, mat(c), 0, 0, 0, a); gate(a, 4200 + rnd() * 3000);
    });
    [[6.3, -4.4], [-6.3, -4.4], [6.3, 3.4]].forEach(([x, z], i) => { const p = grp(x, 0, z); cyl(0.25, 0.2, 0.5, mat(0xa8622e), 0, 0.25, 0, p); ball(0.5, mat(0x2e8a3e), 0, 0.95, 0, p); gate(p, 5000 + i * 900); });
    const chand = grp(3.2, 2.7, 0); cyl(0.02, 0.02, 0.5, M.gold, 0, 0.3, 0, chand); const cr = cyl(0.7, 0.7, 0.07, M.gold, 0, 0, 0, chand, 18); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; ball(0.09, mat(0xfff0b0, { emissive: 0xffd070 }), Math.cos(a) * 0.65, 0.12, Math.sin(a) * 0.65, chand); } gate(chand, 8500);
    const bigtv = box(0.12, 1.7, 3.0, mat(0x0a0a10, { emissive: 0x16243a }), -6.85, 1.7, -0.2); gate(bigtv, 7000);
    /* the mess (it all disappears eventually) */
    const bag = (x, z, s = 1) => { const g = grp(x, 0, z); ball(0.5 * s, mat(0x1c1c20), 0, 0.4 * s, 0, g).scale.y = 0.85; ball(0.3 * s, mat(0x1c1c20), 0.1, 0.9 * s, 0, g); return g; };
    [[-3.8, -3.9, 1], [-4.4, -3.3, 0.8], [5.8, -3.8, 1.1], [6.2, 2.5, 0.9], [-5.8, 4.2, 1]].forEach(([x, z, s], i) => gate(bag(x, z, s), 300 + i * 450, 'vanish'));
    [[2.2, -2.6], [0.5, 1.6], [-1.2, -3.1], [4.6, 3.2]].forEach(([x, z], i) => { const p = grp(x, 0.07, z); p.rotation.y = rnd() * 6; box(0.7, 0.07, 0.7, mat(0xc98a4a), 0, 0, 0, p); box(0.7, 0.07, 0.7, mat(0xc98a4a), 0.05, 0.1, 0, p); gate(p, 400 + i * 700, 'vanish'); });
    for (let i = 0; i < 18; i++) { const b = cyl(0.05, 0.05, 0.22, mat([0x2a6a3a, 0x6a4a1a, 0x2a4a7a][i % 3]), -6 + rnd() * 12, 0.12, -4 + rnd() * 8); b.rotation.z = rnd() * 3; gate(b, 200 + i * 220, 'vanish', 250); }
    for (let i = 0; i < 9; i++) { const c = box(0.6 + rnd() * 0.4, 0.05, 0.5 + rnd() * 0.4, mat([0x8a2a2a, 0x2a5a8a, 0x8a8a3a, 0x4a4a4a][i % 4]), -6 + rnd() * 12, 0.06, -4.2 + rnd() * 8.4); c.rotation.y = rnd() * 6; gate(c, 500 + i * 380, 'vanish', 300); }
    for (let i = 0; i < 6; i++) { const st = plane(1 + rnd(), 0.8 + rnd(), mat(0x2a1c10, { transparent: true, opacity: 0.8 }), -5 + rnd() * 10, 0.05, -4 + rnd() * 8); gate(st, 1000 + i * 700, 'vanish', 600); }
    for (const [x, z, rr] of [[-6.8, -4.8, 0.8], [6.8, -4.8, -0.8], [-6.8, 4.8, -0.8], [6.8, 4.8, 0.8]]) { const web = grp(x, 3, z); for (let k = 0; k < 4; k++) { const l = box(0.9, 0.012, 0.012, mat(0xdddddd), 0, 0, 0, web); l.rotation.z = rr + k * 0.4; l.position.set(0, -k * 0.1, 0); } gate(web, 1500, 'vanish', 700); }
    const holes = [[-6.84, 1, Math.PI / 2], [6.84, -3, Math.PI / 2], [-2, -4.84, 0]]; holes.forEach(([x, z, r], i) => { const h = plane(1.1, 0.8, M.dirt, 0, 0, 0); h.rotation.set(0, r, 0); h.rotation.x = 0; h.position.set(x, 1.5, z); h.rotation.y = r; gate(h, 1600 + i * 600, 'vanish', 500); });
    const brokenPlank = box(2.2, 0.08, 0.3, M.wood, 4.8, 0.08, -3.9); brokenPlank.rotation.y = 0.4; gate(brokenPlank, 1200, 'vanish');

    /* ---------- backyard ---------- */
    const Y0 = 5.5, Y1 = 31, XW = 19;
    M.yardG = plane(XW * 2, Y1 - Y0, M.yard, 0, 0.0, (Y0 + Y1) / 2);
    M.frontG = plane(XW * 2, 11, M.front, 0, 0.0, -10.5);
    box(5, 0.12, 4, M.stone, -3, 0.06, 7.5); plane(2.4, 2.4, M.walk, -3, 0.01, 6.3);                             // back patio
    plane(2.4, 9, M.walk, 0, 0.03, -10); box(3.2, 0.14, 2.2, M.stone, 0, 0.07, -6.2);                           // path & porch
    plane(4.4, 11, M.stone, 8, 0.03, -10.5);                                                                    // driveway
    // fence: a ragged plank fence that gets rebuilt into a proper wall
    const planks = [];
    const fenceRun = (x0, z0, x1, z1, wallBox) => {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(len / 0.55);
      for (let i = 0; i <= n; i++) {
        const t = i / n, x = lerp(x0, x1, t), z = lerp(z0, z1, t), p = box(0.5, 1.7, 0.08, M.fence, x, 0.85, z); p.rotation.y = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2;
        const tilt = (rnd() - 0.5) * 0.7, miss = rnd() < 0.35; p.userData = { tilt, miss, t: rnd(), baseY: 0.85 }; planks.push(p);
      }
      walls.push(wallBox);
    };
    fenceRun(-XW, Y0, -XW, Y1, { x0: -XW - 0.2, x1: -XW + 0.2, z0: Y0, z1: Y1 }); fenceRun(XW, Y0, XW, Y1, { x0: XW - 0.2, x1: XW + 0.2, z0: Y0, z1: Y1 });
    fenceRun(-XW, Y1, XW, Y1, { x0: -XW, x1: XW, z0: Y1 - 0.2, z1: Y1 + 0.2 });
    fenceRun(-XW, Y0, -7.4, Y0, { x0: -XW, x1: -7.4, z0: Y0 - 0.2, z1: Y0 + 0.2 }); fenceRun(7.4, Y0, XW, Y0, { x0: 7.4, x1: XW, z0: Y0 - 0.2, z1: Y0 + 0.2 });
    mats.planks = planks;
    // dead tree that comes back to life
    const tree = grp(-12, 0, 14); cyl(0.3, 0.45, 4, M.trunk, 0, 2, 0, tree); for (let i = 0; i < 5; i++) { const br = cyl(0.06, 0.12, 1.8, M.trunk, 0, 3.4, 0, tree); br.rotation.set(rnd() - 0.5, rnd() * 6, 0.9); br.position.y = 3.2 + i * 0.1; }
    const crown = grp(0, 4.3, 0, tree); for (let i = 0; i < 6; i++) ball(1.2 + rnd() * 0.5, M.leaf, (rnd() - 0.5) * 2.4, (rnd() - 0.5) * 1.2, (rnd() - 0.5) * 2.4, crown); crown.scale.setScalar(0.001); crown.visible = false; items.push({ o: crown, from: 1800, to: 5000, kind: 'appear', b: new THREE.Vector3(1, 1, 1) }); walls.push({ x0: -12.5, x1: -11.5, z0: 13.5, z1: 14.5 });
    // yard junk
    const sofa = grp(-4, 0, 17); box(2.4, 0.5, 1, mat(0x5a4a3a), 0, 0.3, 0, sofa); box(2.4, 0.8, 0.25, mat(0x5a4a3a), 0, 0.7, 0.4, sofa); sofa.rotation.set(0, 0.7, 0.15); solid(sofa, 1.2, 1.0); gate(sofa, 2400, 'vanish');
    for (let i = 0; i < 5; i++) { const t = cyl(0.45, 0.45, 0.3, mat(0x1a1a1a), -9 + rnd() * 16, 0.15, 10 + rnd() * 18, scene, 12); t.rotation.z = rnd() > 0.7 ? 1.4 : 0; gate(t, 800 + i * 500, 'vanish'); }
    const grill = grp(-5.5, 0, 8.3); box(1.2, 0.8, 0.7, mat(0x4a2a1a), 0, 0.6, 0, grill); cyl(0.04, 0.04, 0.8, M.metal, -0.5, 0.3, 0, grill); cyl(0.04, 0.04, 0.8, M.metal, 0.5, 0.3, 0, grill); grill.rotation.z = 0.3; solid(grill, 0.7, 0.5);
    const grill2 = grp(-5.5, 0, 8.3); box(1.4, 0.9, 0.7, mat(0x1a1a1e), 0, 0.5, 0, grill2); box(1.4, 0.15, 0.7, M.metal, 0, 1.05, 0, grill2); gate(grill2, 7400);
    for (let i = 0; i < 14; i++) { const w = cyl(0.04, 0.1, 0.5 + rnd() * 0.4, mat(0x5a6a2a), -17 + rnd() * 34, 0.25, 8 + rnd() * 21, scene, 5); gate(w, 600 + i * 330, 'vanish', 300); }
    // good stuff
    const bed = grp(); for (let i = 0; i < 4; i++) { box(5, 0.35, 1.0, M.dirt, 9, 0.18, 8 + i * 1.8, bed); for (let j = 0; j < 8; j++) ball(0.18, mat([0xe83a5a, 0xf0c02e, 0xb04ae8, 0xffffff][(i + j) % 4]), 6.8 + j * 0.62, 0.55, 8 + i * 1.8 + (rnd() - 0.5) * 0.4, bed); } gate(bed, 6200, 'appear', 1200);
    for (let i = 0; i < 6; i++) { const t = grp(-15 + (i % 3) * 3, 0, 22 + Math.floor(i / 3) * 5); cyl(0.2, 0.28, 3, M.trunk, 0, 1.5, 0, t); ball(1.6, mat(0x2f8f3e), 0, 3.6, 0, t); gate(t, 8000 + i * 700); walls.push({ x0: t.position.x - .4, x1: t.position.x + .4, z0: t.position.z - .4, z1: t.position.z + .4 }); }
    const pool = grp(6, 0, 18); box(9, 0.2, 5.6, M.stone, 0, 0.0, 0, pool); const pw = box(8.2, 0.12, 4.8, M.water, 0, 0.12, 0, pool); M.poolWater = pw.material; walls.push({ x0: 1.5, x1: 10.5, z0: 15.2, z1: 20.8 });
    for (let i = 0; i < 3; i++) { const l = grp(0.8 + i * 1.1, 0, 22.3, scene); l.position.x = 3 + i * 1.5; box(0.6, 0.15, 1.6, mat(0xf0f0f0), 0, 0.35, 0, l); gate(l, 10800 + i * 400); }
    gate(pool, 10000, 'appear', 900);
    const hot = grp(-9, 0, 9); cyl(1.3, 1.3, 0.8, mat(0x5a3a2a), 0, 0.4, 0, hot, 16); cyl(1.1, 1.1, 0.05, M.water, 0, 0.8, 0, hot, 16); gate(hot, 16000); walls.push({ x0: -10.4, x1: -7.6, z0: 7.6, z1: 10.4 });
    const gazebo = grp(-12, 0, 25); for (const [a, b] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) cyl(0.12, 0.12, 2.8, mat(0xf4f0e8), a, 1.4, b, gazebo); pyramid(2.2, 2.2, 1.2, mat(0xf4f0e8), 0, 3.4, 0, gazebo); gate(gazebo, 20000);
    const fount = grp(0, 0, 18); cyl(2.2, 2.4, 0.6, M.stone, 0, 0.3, 0, fount, 20); cyl(1.9, 1.9, 0.12, M.water, 0, 0.62, 0, fount, 20); cyl(0.3, 0.4, 1.8, M.stone, 0, 1.4, 0, fount); ball(0.6, M.water, 0, 2.5, 0, fount); gate(fount, 25000); walls.push({ x0: -2.4, x1: 2.4, z0: 15.6, z1: 20.4 });
    const court = grp(-8, 0, 22.5); box(10, 0.04, 18, mat(0x2e7a4a), 0, 0.02, 0, court).rotation.y = 0; box(10, 0.04, 0.12, mat(0xffffff), 0, 0.05, 0, court); gate(court, 35000); court.rotation.y = 0;
    const heli = grp(8, 0.1, 26); cyl(3, 3, 0.1, mat(0x3a3a3e), 0, 0.05, 0, heli, 24); const hb = grp(0, 1, 0, heli); ball(1.1, mat(0x1a2a4a), 0, 0.2, 0, hb).scale.set(1.4, 0.9, 0.9); box(3.2, 0.12, 0.2, M.metal, 0, 1.1, 0, hb); box(2.5, 0.3, 0.2, mat(0x1a2a4a), -2.2, 0.3, 0, hb); items.push({ spin: hb.children[2] }); gate(heli, 30000, 'appear', 900);
    const stat = grp(); for (const x of [-4, 4]) { const s = grp(x, 0, 12); cyl(0.5, 0.6, 1.4, M.stone, 0, 0.7, 0, s); ball(0.5, M.gold, 0, 2.0, 0, s); gate(s, 38000 + (x > 0 ? 500 : 0)); }
    /* ---------- front of the house: porch, cars, mailbox, street ---------- */
    const col = grp(); for (const x of [-3.2, -1.1, 1.1, 3.2]) cyl(0.3, 0.3, 4.4, mat(0xf4f0e8), x, 2.2, -8.6, col, 14); box(8.6, 0.5, 1.8, mat(0xf4f0e8), 0, 4.55, -8.4, col); pyramid(4.6, 1.6, 0.9, mat(0xc8b070), 0, 5.3, -8.4, col); gate(col, 15000, 'appear', 800);
    const ffount = grp(-11, 0, -9); cyl(1.6, 1.8, 0.5, M.stone, 0, 0.25, 0, ffount, 18); cyl(1.4, 1.4, 0.1, M.water, 0, 0.52, 0, ffount, 18); cyl(0.25, 0.3, 1.3, M.stone, 0, 1.0, 0, ffount); gate(ffount, 18000); walls.push({ x0: -12.8, x1: -9.2, z0: -10.8, z1: -7.2 });
    const car = (c, wheels = 4, rust = false, big = 1) => { const g = grp(); const bm = mat(c); box(1.9 * big, 0.65, 4.2 * big, bm, 0, 0.6, 0, g); box(1.6 * big, 0.55, 2.0 * big, mat(0x222a33), 0, 1.15, -0.2, g); for (let i = 0; i < wheels; i++) { const w = cyl(0.36, 0.36, 0.3, mat(0x111111), (i % 2 ? 1 : -1) * 0.98 * big, 0.36, (i < 2 ? 1.3 : -1.3) * big, g, 12); w.rotation.z = Math.PI / 2; } if (rust) { box(0.6, 0.05, 0.8, mat(0x6a3a1a), 0.3, 0.95, 1.2, g); } g.userData.bm = bm; return g; };
    const junk = car(0x6a4a2a, 3, true); junk.position.set(8, 0, -10); junk.rotation.set(0, 0.2, 0.08); solid(junk, 1.1, 2.2); gate(junk, 3500, 'vanish', 600);
    const sedan = car(0x3a5a9a); sedan.position.set(8, 0, -10); solid(sedan, 1.1, 2.2); gate(sedan, 4500, 'appear', 450, 14000, 14600);
    const sport = car(0xd8202a, 4, false, 1.05); sport.position.set(8, 0, -10); solid(sport, 1.1, 2.2); gate(sport, 14500, 'appear', 450, 26000, 26600);
    const sport2 = car(0xf0c020, 4, false, 1.1); sport2.position.set(8, 0, -10); solid(sport2, 1.2, 2.3); gate(sport2, 26500, 'appear');
    const sport3 = car(0x101014, 4, false, 1.1); sport3.position.set(11.5, 0, -10); solid(sport3, 1.2, 2.3); gate(sport3, 40000, 'appear');
    const mail = grp(-6, 0, -14.3); cyl(0.06, 0.06, 1.1, M.trunk, 0, 0.55, 0, mail); box(0.5, 0.35, 0.3, mat(0x2a4a8a), 0, 1.2, 0, mail); mail.rotation.z = 0.35; items.push({ lean: mail });
    for (const [x, z] of [[-6, -6.5], [-6.9, -7.4], [-5.3, -7.2]]) { const b = cyl(0.35, 0.3, 0.9, mat(0x2a3a2a), x, 0.45, z, scene, 8); b.rotation.z = rnd() > 0.5 ? 1.4 : 0; gate(b, 1500 + rnd() * 1500, 'vanish'); }
    const hedge = grp(); for (const x of [-12, -8, -4, 4, 8]) box(3.4, 1.2, 1.0, mat(0x2a7a35), x, 0.6, -5.8, hedge); gate(hedge, 9000, 'appear', 900);
    const sign = grp(-8, 0, -12); box(1.4, 0.9, 0.08, mat(0xe8e0c0), 0, 1.4, 0, sign); cyl(0.05, 0.05, 1.4, M.trunk, 0, 0.7, 0, sign); gate(sign, 2000, 'vanish');   // "CONDEMNED" notice
    /* wings and an upper floor for the mansion years */
    const wing = (sx) => { const w = grp(sx * 12.5, 0, 0); box(9.6, 3.8, 8, M.wall, 0, 1.9, 0, w); pyramid(5.2, 4.4, 1.9, M.roof, 0, 4.7, 0, w); for (let k = -1; k <= 1; k += 2) { box(1.6, 1.2, 0.1, mat(0xaad8ff, { emissive: 0x4a8ac0 }), k * 2.6, 2, -4.03, w); } gate(w, 22000 + (sx > 0 ? 400 : 0), 'appear', 900); walls.push({ x0: sx * 12.5 - 4.8, x1: sx * 12.5 + 4.8, z0: -4, z1: 4 }); return w; };
    mats.wings = [wing(-1), wing(1)];
    const upper = grp(); box(13.4, 3.1, 9.4, M.wall, 0, H + 1.55, 0, upper); for (const x of [-4, 0, 4]) box(1.8, 1.3, 0.1, mat(0xaad8ff, { emissive: 0x4a8ac0 }), x, H + 1.7, -4.75, upper); box(6, 0.15, 2.4, M.stone, 0, H + 0.1, -5.9, upper);
    items.push({ o: upper, from: 30000, to: 31200, kind: 'appear', b: upper.scale.clone() });
    /* the street and the neighbourhood */
    plane(400, 9, M.road, 0, 0.01, -22); plane(400, 2.2, M.walk, 0, 0.02, -16.5); plane(400, 2.2, M.walk, 0, 0.02, -27.5);
    for (let i = -20; i <= 20; i++) plane(1.4, 0.16, mat(0xe8d070), i * 6, 0.03, -22);
    const nbrs = [];
    const neighbor = (x, z, face, c0, c1, k) => {
      const g = grp(x, 0, z); g.rotation.y = face; const body = box(11, 3.4, 8, mat(c0), 0, 1.7, 0, g); box(2, 2.4, 0.2, mat(0x2a1c14), 1.6, 1.2, -4.02 * 1, g); for (const wx of [-3, 3.8]) box(1.7, 1.2, 0.2, mat(0x88aacc), wx, 1.9, -4.02, g); const rf = pyramid(6.3, 4.8, 2.2, mat(0x5a3a2a), 0, 4.5, 0, g);
      const lawn = plane(12, 8, mat(0x6c6a45), 0, 0.01, -8, g); const stuff = grp(0, 0, 0, g); const t = grp(-6.5, 0, -7, stuff); cyl(0.2, 0.25, 2.6, M.trunk, 0, 1.3, 0, t); ball(1.4, mat(0x2f8f3e), 0, 3.2, 0, t); const pl = box(5, 0.2, 3, M.water, 5, 0.12, -9, stuff); const gold = box(12, 0.3, 0.3, M.gold, 0, 3.55, -4.05, g); stuff.scale.setScalar(0.001);
      walls.push({ x0: x - 5.6, x1: x + 5.6, z0: face === 0 ? z - 4.1 : z - 4.1, z1: z + 4.1 }); nbrs.push({ g, body, rf, lawn, stuff, gold, c0, c1, k, t }); return g;
    };
    [[-34, -1, 0, 0x6a6a52, 0xf2d8a0], [34, -1, 0, 0x5a5448, 0xa8d0f0], [-52, -1, 0, 0x555248, 0xf0b0b0]].forEach(([x, z, f, a, b], i) => neighbor(x, z, f, a, b, i));
    [[-30, -43, Math.PI, 0x5a584a, 0xd8f0c0], [4, -43, Math.PI, 0x6a5a50, 0xffe0e0], [36, -43, Math.PI, 0x585850, 0xd0c8f8], [-58, -43, Math.PI, 0x4a4a46, 0xf8f0c8]].forEach(([x, z, f, a, b], i) => neighbor(x, z, f, a, b, i + 3));
    mats.nbrs = nbrs;
    for (let i = 0; i < 12; i++) { const x = -66 + i * 12; const p = grp(x, 0, -15.8); cyl(0.07, 0.09, 4.5, M.metal, 0, 2.25, 0, p); const lg = ball(0.28, mat(0xfff2c0, { emissive: 0xffd878 }), 0, 4.6, 0, p); gate(p, 4000 + i * 1800, 'appear', 700); }
    for (let i = 0; i < 8; i++) { const x = -52 + i * 15, z = -28.3; const t = grp(x, 0, z); cyl(0.2, 0.25, 2.2, M.trunk, 0, 1.1, 0, t); ball(1.5, mat(0x2f9a3e), 0, 3.0, 0, t); gate(t, 12000 + i * 2200, 'appear', 800); }
    const skyline = grp(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, h = 25 + rnd() * 40; box(8, h, 8, mat(0x4a5058), Math.cos(a) * 160, h / 2, Math.sin(a) * 160 - 10, skyline); } mats.skyline = skyline;
    // a character
    avatar = null;
    mats.blobs = [];
    // the asteroid (hidden until the end game) and the explosion effects
    ast = new THREE.Group(); ast.visible = false; scene.add(ast);
    const rockG = new THREE.IcosahedronGeometry(9, 1), pa = rockG.attributes.position; for (let i = 0; i < pa.count; i++) { const k = 1 + (rnd() - 0.5) * 0.35; pa.setXYZ(i, pa.getX(i) * k, pa.getY(i) * k, pa.getZ(i) * k); } rockG.computeVertexNormals();
    ast.add(new THREE.Mesh(rockG, new THREE.MeshLambertMaterial({ color: 0x4a3a30, emissive: 0x401408, flatShading: true })));
    const glow = new THREE.Mesh(new THREE.SphereGeometry(12.5, 14, 10), new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.4, side: THREE.BackSide })); ast.add(glow);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(9, 90, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xff9a3a, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })); tail.position.y = 50; ast.add(tail); ast.userData.tail = tail;
    fxG = new THREE.Group(); fxG.visible = false; scene.add(fxG);
    const fb = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.95 })); fxG.add(fb); fxG.userData.fire = fb;
    const sw = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.5, side: THREE.BackSide, depthWrite: false })); fxG.add(sw); fxG.userData.wave = sw;
    const crt = new THREE.Mesh(new THREE.CircleGeometry(1, 36), new THREE.MeshBasicMaterial({ color: 0x1a1008 })); crt.rotation.x = -Math.PI / 2; crt.position.y = 0.05; fxG.add(crt); fxG.userData.crater = crt;
    fxG.userData.debris = []; for (let i = 0; i < 140; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.6 + rnd() * 1.4, 0.6 + rnd() * 1.4, 0.6 + rnd() * 1.4), new THREE.MeshLambertMaterial({ color: pick3(i), emissive: 0x401000 })); fxG.add(m); fxG.userData.debris.push({ m, v: new THREE.Vector3() }); }
    fxG.userData.smoke = []; for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0x2a2622, transparent: true, opacity: 0.6, depthWrite: false })); fxG.add(m); fxG.userData.smoke.push(m); }
  }

  function makePlayer() {
    if (avatar) { scene.remove(avatar); avatar = null; }
    const me = getMe();
    avatar = makeAvatar(me ? me.id : 'guest', me ? me.color : '#d8a73a', me ? me.look : { build: 'm', skin: 2, hair: 3, hairColor: 1 }, 'walker');
    avatar.scale.setScalar(0.88); avatar.position.set(player.x, 0.82, player.z); scene.add(avatar);
  }

  /* ---------- how nice the place looks right now ---------- */
  function look(s) {
    const q1 = smooth(s / 6000), q2 = smooth(s / 15000), q3 = smooth((s - 15000) / 30000), qn = smooth((s - 3000) / 36000), M = mats;
    const day = mix(0x8b9488, 0x78b6f0, q1 * 0.6 + q2 * 0.4); const gold = mix(day.getHex(), 0xffc890, q3 * 0.5);
    scene.background.copy(gold); scene.fog.color.copy(gold); scene.fog.far = lerp(70, 160, q1);
    M.hemi.intensity = lerp(0.55, 1.15, q1); M.sun.intensity = lerp(0.35, 1.25, q1);
    M.sun.color.copy(mix(0xc8c0a0, 0xfff0d0, q1));
    M.ground.color.copy(mix(0x6c6a45, 0x4b9a46, smooth(s / 9000))); M.yard.color.copy(mix(0x6a5f3a, 0x3f9c3f, smooth(s / 5200) * 0.9 + q3 * 0.1)); M.front.color.copy(M.yard.color);
    M.wall.color.copy(mix(mix(0x8c8a66, 0xcfc7a8, q1).getHex(), 0xf6f1e6, q3)); M.floor.color.copy(mix(mix(0x5a4a34, 0xa6764a, q1).getHex(), 0xe8e4de, q3));
    M.roof.color.copy(mix(mix(0x4b4038, 0xa44a34, q1).getHex(), 0x2e3440, q3)); M.trim.color.copy(mix(0x6a5a44, 0xf2efe6, q1)); M.glass.color.copy(mix(0x667066, 0xa8d8ff, smooth(s / 4000)));
    M.glass.emissive = M.glass.emissive || new THREE.Color(); M.glass.emissive.copy(mix(0x000000, 0x2a5a8a, q2));
    M.fab.color.copy(mix(0x6a5646, 0xb04a3a, q1)); M.wood.color.copy(mix(0x5a4326, 0x9a6a3a, q1)); M.fence.color.copy(mix(mix(0x6d5a3c, 0xb88a52, q1).getHex(), 0xf2eee4, q3));
    M.road.color.copy(mix(0x2d2d2f, 0x3a3a3e, qn)); M.counter.color.copy(mix(0x74685a, 0xe8e2d6, q1)); M.tvScreen.emissive = M.tvScreen.emissive || new THREE.Color(); M.tvScreen.emissive.copy(mix(0x000000, 0x1a3a6a, q1));
    M.door.color.copy(mix(0x3a2a1a, 0xb8962e, q3)); M.roofG.position.y = s > 30000 ? smooth((s - 30000) / 1200) * 3.1 : 0;
    M.poolWater.emissive.copy(mix(0x153a55, 0x2a8ac8, q2));
    for (const p of M.planks) { const u = p.userData, t = smooth(s / 5000 - u.t * 0.6); p.rotation.z = lerp(u.tilt, 0, t); p.visible = !u.miss || t > 0.9 || s > 3600; p.scale.y = lerp(0.85 + u.t * 0.2, 1 + q3 * 0.35, t); p.position.y = 0.85 * p.scale.y; }
    for (const n of M.nbrs) { const t = clamp(qn * 1.3 - n.k * 0.04); n.body.material.color.copy(mix(n.c0, n.c1, t)); n.lawn.material.color.copy(mix(0x6c6a45, 0x3f9c3f, t)); n.stuff.scale.setScalar(Math.max(0.001, smooth((qn - 0.4) * 2.2))); n.gold.visible = qn > 0.75; n.body.scale.y = lerp(1, 1.5, smooth((qn - 0.5) * 2)); n.body.position.y = 1.7 * n.body.scale.y; n.rf.position.y = 3.4 * n.body.scale.y + 1.1; n.rf.material.color.copy(mix(0x5a3a2a, 0x2e3440, qn)); }
    M.skyline.visible = s > 25000;
    const ap = asteroidP(s);
    if (ap > 0) {                                           // the sky turns the colour of a bad idea
      scene.background.lerp(C(0x7a1c10), ap * 0.85); scene.fog.color.copy(scene.background); scene.fog.far = lerp(160, 70, ap); M.hemi.intensity *= lerp(1, 0.6, ap); M.sun.color.lerp(C(0xff5a2a), ap);
    }
  }

  /* ---------- the loop ---------- */
  function tierIndex(s) { let t = 0; for (let i = 0; i < TIERS.length; i++) if (s >= TIERS[i][0]) t = i; return t; }
  function updateItems(s) {
    for (const it of items) {
      if (it.lampTilt) { it.lampTilt.rotation.z = lerp(0.5, 0, smooth(s / 5500)); continue; }
      if (it.lean) { it.lean.rotation.z = lerp(0.35, 0, smooth(s / 4500)); continue; }
      if (it.spin) continue;
      const t = clamp((s - it.from) / (it.to - it.from)); let f;
      if (it.kind === 'appear') f = t <= 0 ? 0 : 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2); else f = 1 - t;
      if (it.v1) f *= 1 - clamp((s - it.v0) / (it.v1 - it.v0));
      it.o.visible = f > 0.002; it.o.scale.copy(it.b).multiplyScalar(Math.max(f, 0.0001));
    }
    for (const t of tidy) { const k = smooth(s / t.k), o = t.o; o.position.x = lerp(t.m.x, t.n.x, k); o.position.z = lerp(t.m.z, t.n.z, k); o.position.y = lerp(t.m.y ?? 0, t.n.y ?? 0, k); o.rotation.y = lerp(t.m.r, t.n.r || 0, k); if (o.userData.fallen) o.rotation.z = lerp(1.4, 0, smooth(s / 2500)); }
  }
  function resolve(p, r = 0.38) {
    const hit = b => { const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d < r) { if (d > 1e-5) { p.x = cx + dx / d * r; p.z = cz + dz / d * r; } else { p.x += r; } } };
    for (let k = 0; k < 3; k++) {
      for (const w of walls) hit(w);
      for (const s of solids) if (s.o.visible) { const o = s.o.position; hit({ x0: o.x - s.hx, x1: o.x + s.hx, z0: o.z - s.hz, z1: o.z + s.hz }); }
    }
    p.x = clamp(p.x, -62, 62); p.z = clamp(p.z, -46, 33);
  }
  function blocked(x, z) { for (const w of walls) if (x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1) return true; return false; }
  function addSteps(n) { if (booming) return; steps += n; dirty = true; }
  /* the end game: walk far enough past the palace and a giant asteroid comes for the house */
  function asteroidP(s) { return clamp((s - WARN) / (IMPACT - WARN)); }
  const AST_FROM = new THREE.Vector3(-170, 260, -210), AST_TO = new THREE.Vector3(0, 6, 0);
  function placeAsteroid(p) {
    if (p <= 0 || booming) { ast.visible = false; return; }
    ast.visible = true; ast.position.lerpVectors(AST_FROM, AST_TO, Math.pow(p, 1.6)); ast.rotation.y += 0.01; ast.rotation.x += 0.006;
    const dir = AST_TO.clone().sub(AST_FROM).normalize(); ast.userData.tail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().negate()); ast.userData.tail.position.copy(dir.clone().multiplyScalar(-50)); ast.userData.tail.scale.set(1, 0.4 + p, 1);
  }
  function startBoom() {
    steps = IMPACT; booming = { t: 0, saved: new Map() }; ast.visible = false; padDir = null; stumble = 0;
    const keep = new Set([mats.hemi, mats.sun, mats.bulb, ground, avatar, fxG, ast]);
    for (const c of scene.children) if (!keep.has(c)) { booming.saved.set(c, c.visible); }
    fxG.visible = true; fxG.position.set(0, 0, 0); fxG.userData.fire.scale.setScalar(1); fxG.userData.wave.scale.setScalar(1); fxG.userData.crater.visible = false; fxG.userData.crater.scale.setScalar(1);
    for (const d of fxG.userData.debris) { d.m.position.set((rnd() - 0.5) * 8, 2 + rnd() * 4, (rnd() - 0.5) * 8); const a = rnd() * 6.28, up = 18 + rnd() * 34, sp = 10 + rnd() * 34; d.v.set(Math.cos(a) * sp, up, Math.sin(a) * sp); d.m.visible = true; }
    fxG.userData.smoke.forEach((m, i) => { m.position.set((rnd() - 0.5) * 22, 1, (rnd() - 0.5) * 22); m.scale.setScalar(0.01); m.userData.s = 0.5 + rnd(); });
    banner('💥 IMPACT!'); try { navigator.vibrate && navigator.vibrate([120, 60, 240]); } catch (e) { /* ignore */ }
  }
  function updateBoom(dt) {
    const b = booming; b.t += dt; const t = b.t, u = fxG.userData;
    if (t > 0.18 && !b.gone) { b.gone = true; for (const c of b.saved.keys()) c.visible = false; u.crater.visible = true; }
    u.fire.scale.setScalar(t < 0.6 ? 1 + t * 40 : Math.max(0.01, 25 - (t - 0.6) * 18)); u.fire.material.opacity = clamp(1.2 - t * 0.5);
    u.wave.scale.setScalar(1 + t * 110); u.wave.material.opacity = clamp(0.55 - t * 0.2);
    u.crater.scale.setScalar(Math.min(1, t * 2) * 34);
    for (const d of u.debris) { d.v.y -= 40 * dt; d.m.position.addScaledVector(d.v, dt); if (d.m.position.y < 0.3) { d.m.position.y = 0.3; d.v.multiplyScalar(0.3); d.v.y = 0; } d.m.rotation.x += dt * 3; d.m.rotation.y += dt * 4; }
    u.smoke.forEach(m => { m.position.y += dt * (6 + m.userData.s * 5); m.scale.setScalar(Math.min(14, m.scale.x + dt * 7 * m.userData.s)); m.material.opacity = clamp(0.6 - Math.max(0, t - 3) * 0.2); });
    // Romeo-ish avatar gets launched by the blast and tumbles back to earth
    const f = clamp(t / 3); avatar.position.set(player.x + Math.sin(yaw) * f * -30, 0.82 + Math.sin(f * Math.PI) * 40, player.z + Math.cos(yaw) * f * -30); avatar.rotation.x = t * 6; avatar.rotation.z = t * 4;
    hud.flash.style.opacity = t < 0.15 ? t / 0.15 : clamp(1 - (t - 0.15) / 1.6);
    mats.hemi.intensity = 1.4 * clamp(1 - t / 2) + 0.35; scene.background.copy(mix(0xffe0a0, 0x3a2a24, t / 4)); scene.fog.color.copy(scene.background); scene.fog.far = 80;
    if (t > 3 && !b.msg) { b.msg = 1; banner('☄️ Your house is gone.'); }
    if (t > 5.2) finishBoom();
  }
  function finishBoom() {
    for (const [c, v] of booming.saved) c.visible = v; fxG.visible = false; booming = null; avatar.rotation.set(0, 0, 0);
    cycles++; try { localStorage.setItem(CKEY, String(cycles)); } catch (e) { /* ignore */ }
    persist(); steps = 0; shown = -1; tier = 0; dirty = true; lastSaved = 0; player.set(0, 0, -9); faceYaw = 0; yaw = 0; mult = 1; root.querySelector('#simMult').textContent = 'Cheat ×1'; hud.flash.style.opacity = 0; scene.fog.far = 110;
    persist(); banner('🏚️ Start over. Build it back.'); toast(`That was house #${cycles}. Now walk it off.`);
  }
  function move(dx, dz, speed, dt) {
    const len = Math.hypot(dx, dz); if (len < 0.01) return 0;
    const sx = dx / len * speed * dt, sz = dz / len * speed * dt, ox = player.x, oz = player.z;
    player.x += sx; player.z += sz; resolve(player);
    const dist = Math.hypot(player.x - ox, player.z - oz);
    const target = Math.atan2(dx, dz); let da = target - faceYaw; da = Math.atan2(Math.sin(da), Math.cos(da)); faceYaw += da * Math.min(1, dt * 12);
    return dist;
  }
  function frame(now) {
    raf = requestAnimationFrame(frame); if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; const t = now / 1000;
    // input: stick or keys, relative to the camera
    let ix = moveX, iz = moveZ; const kx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0), kz = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
    if (kx || kz) { ix = kx; iz = kz; }
    if (booming) { ix = 0; iz = 0; }
    const run = keys.has('shift'), mag = Math.min(1, Math.hypot(ix, iz)), speed = (run ? 5.4 : 2.7) * (stickId !== null ? Math.max(0.35, mag) * (mag > 0.85 ? 1.6 : 1) : 1);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);   // the camera looks along (fx, fz); its right-hand side is (-fz, fx)
    const rx = iz * fx - ix * fz, rz = iz * fz + ix * fx;
    let dist = 0;
    if (stumble > 0) stumble -= dt; else if (padDir) { dist = move(padDir.x, padDir.z, 5.2, dt); padLeap -= dt; if (padLeap <= 0) padDir = null; }
    else if (mag > 0.05) dist = move(rx, rz, speed, dt);
    moving += ((dist > 0.0005 ? 1 : 0) - moving) * Math.min(1, dt * 9);
    if (dist > 0) { stepAcc += dist; const stride = speed > 4 ? 0.95 : 0.72; while (stepAcc >= stride) { stepAcc -= stride; if (!padDir) addSteps(mult); } walkPhase += dist * (Math.PI / (speed > 4 ? 0.95 : 0.72)); }
    else if (padDir) { walkPhase += 0; }
    if (padDir) walkPhase += dt * 12;
    // character
    const u = avatar.userData, sw = Math.sin(walkPhase) * 0.75 * moving;
    avatar.position.set(player.x, 0.82 + Math.abs(Math.cos(walkPhase)) * 0.03 * moving, player.z); avatar.rotation.y = faceYaw;
    if (u.legsG) { u.legsG[0].rotation.x = sw; u.legsG[1].rotation.x = -sw; u.armsG[0].rotation.x = -sw * 0.8; u.armsG[1].rotation.x = sw * 0.8; }
    if (stumble > 0) { avatar.rotation.x = Math.sin(stumble * 10) * 0.25; } else avatar.rotation.x = 0;
    if (u.head) u.head.rotation.y = Math.sin(t * 0.6) * 0.15;
    // inside the footprint the roof comes off so the camera can see in
    const inside = Math.abs(player.x) < 7.3 && Math.abs(player.z) < 5.3; mats.roofG.visible = !inside; mats.skyline.visible = steps > 25000;
    // camera: third person, pushed in by walls
    const tx = player.x, ty = 1.5, tz = player.z; const cp = Math.cos(pitch), sp = Math.sin(pitch);
    let d = camDist; for (; d > 1.2; d -= 0.25) { const px = tx - Math.sin(yaw) * cp * d, pz = tz - Math.cos(yaw) * cp * d; if (!blocked(px, pz)) break; }
    camera.position.set(tx - Math.sin(yaw) * cp * d, ty + sp * d + 0.3, tz - Math.cos(yaw) * cp * d);
    const ap = booming ? 0 : asteroidP(steps), shake = booming ? Math.max(0, 1.6 - booming.t * 0.5) : ap * ap * ap * 0.18;
    if (shake > 0.001) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake));
    camera.lookAt(tx, ty, tz);
    if (booming) { updateBoom(dt); } else { placeAsteroid(ap); if (steps >= IMPACT) startBoom(); hud.flash.style.opacity = ap > 0.7 ? 0.08 + Math.abs(Math.sin(t * 6)) * 0.08 * (ap - 0.5) : 0; }
    // the place itself
    if (Math.floor(steps) !== shown) {
      shown = Math.floor(steps); updateItems(steps); look(steps); hudUpdate();
      const ti = tierIndex(steps); if (ti > tier && tier >= 0) { banner(`🏠 ${TIERS[ti][1]}!`); } tier = ti;
      if (!booming) { const a = asteroidP(steps); if (a > 0 && !warned) { warned = true; banner('☄️ Something is in the sky...'); } if (a > 0.8 && !warned2) { warned2 = true; banner('☄️ IT IS GETTING CLOSER'); } if (a === 0) { warned = false; warned2 = false; } }
    }
    const low = steps < 1500; mats.bulb.intensity = low ? (Math.sin(t * 31) > 0.2 || Math.sin(t * 7.3) > 0.8 ? 0.9 : 0.05) : (steps < 6000 ? 0.7 : 0.9);
    if (steps >= 45000) mats.sun.color.lerp(C(0xffd0a0), 0.002);
    for (const it of items) if (it.spin) it.spin.rotation.y += 0.3;
    renderer.render(scene, camera);
    saveTimer += dt; if (saveTimer > 8) { saveTimer = 0; persist(); }
  }

  /* ---------- HUD & controls ---------- */
  function fmt(n) { return Number(n).toLocaleString(); }
  function hudUpdate() {
    hud.n.textContent = fmt(Math.floor(steps)); const ti = tierIndex(steps), nx = TIERS[ti + 1];
    hud.tier.textContent = TIERS[ti][1] + (cycles ? '  ·  ☄️×' + cycles : ''); hud.bar.style.width = (nx ? clamp((steps - TIERS[ti][0]) / (nx[0] - TIERS[ti][0])) * 100 : 100) + '%';
    hud.next.textContent = nx ? `${fmt(nx[0] - Math.floor(steps))} to ${nx[1]}` : steps >= WARN ? `☄️ IMPACT IN ${fmt(Math.max(0, IMPACT - Math.floor(steps)))} STEPS` : 'Maximum mansion. Keep walking... if you dare.';
  }
  function banner(text) { hud.banner.textContent = text; hud.banner.classList.remove('show'); void hud.banner.offsetWidth; hud.banner.classList.add('show'); }
  function persist() {
    try { localStorage.setItem(KEY, String(Math.floor(steps))); } catch (e) { /* private mode */ }
    if (dirty && getMe() && Math.floor(steps) !== lastSaved) { lastSaved = Math.floor(steps); dirty = false; saveRemote(lastSaved); }
  }
  function foot(side) {
    if (side === lastFoot) { stumble = 0.5; toast('Stumble! Alternate your feet 🦶'); return; }
    lastFoot = side; addSteps(mult);
    const fx = Math.sin(faceYaw), fz = Math.cos(faceYaw); padDir = { x: fx, z: fz }; padLeap = 0.18;
  }
  function onKey(e, down) { if (!running) return; const k = e.key.toLowerCase(); if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) { down ? keys.add(k) : keys.delete(k); e.preventDefault(); } else if (down && (k === 'z' || k === ',')) foot('L'); else if (down && (k === 'x' || k === '.')) foot('R'); }
  function setupUI() {
    root = document.createElement('div'); root.id = 'sim'; root.hidden = true;
    root.innerHTML = `<canvas id="simCanvas"></canvas>
      <div class="simTop"><button class="btn ghost sm" id="simBack">◀ Menu</button><div class="simCount"><small>STEPS</small><b id="simN">0</b><i class="simBarW"><i id="simBar"></i></i><span id="simTier"></span><small id="simNext"></small></div>
        <div class="simBtns"><button class="btn ghost sm" id="simBoard">🏆</button><button class="btn ghost sm" id="simMult">Cheat ×1</button><button class="btn ghost sm" id="simReset">↺</button></div></div>
      <div id="simFlash" class="simFlash"></div><div id="simBanner" class="simBanner"></div>
      <div class="simHelp" id="simHelp">Walk with the stick or <b>W A S D</b> (Shift runs). Drag to look. Or tap the <b>L / R foot pads</b> — alternate them to step. Z / X on a keyboard.</div>
      <div id="simStick" class="simStick"><i></i></div>
      <div class="simPads"><button id="simL" class="foot">👣<small>L</small></button><button id="simR" class="foot">👣<small>R</small></button></div>`;
    document.body.appendChild(root);
    canvas = root.querySelector('#simCanvas');
    hud = { n: root.querySelector('#simN'), tier: root.querySelector('#simTier'), bar: root.querySelector('#simBar'), next: root.querySelector('#simNext'), banner: root.querySelector('#simBanner'), flash: root.querySelector('#simFlash'), stick: root.querySelector('#simStick') };
    root.querySelector('#simBack').onclick = () => { stop(); onExit(); };
    root.querySelector('#simBoard').onclick = () => { persist(); showBoard(); };
    const mb = root.querySelector('#simMult'); mb.onclick = () => { mult = mult === 1 ? 5 : mult === 5 ? 25 : mult === 25 ? 100 : 1; mb.textContent = 'Cheat ×' + mult; if (mult > 1) toast(mult === 100 ? "Couch mode ×100. This is not real exercise. 🛋️" : 'Step cheat ×' + mult); };
    let armed = 0; const rb = root.querySelector('#simReset'); rb.onclick = () => { if (!armed) { armed = 1; rb.textContent = 'Sure?'; setTimeout(() => { armed = 0; rb.textContent = '↺'; }, 2500); } else { armed = 0; rb.textContent = '↺'; steps = 0; shown = -1; tier = 0; dirty = true; persist(); toast('Back to the dump.'); } };
    const L = root.querySelector('#simL'), R = root.querySelector('#simR');
    const press = (el, s) => el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); foot(s); el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 120); });
    press(L, 'L'); press(R, 'R');
    // stick
    const st = hud.stick, knob = st.firstElementChild;
    const stickMove = e => { const r = st.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2); const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; } moveX = dx; moveZ = -dy; knob.style.transform = `translate(${dx * 34}px,${dy * 34}px)`; };
    st.addEventListener('pointerdown', e => { e.preventDefault(); stickId = e.pointerId; st.setPointerCapture(e.pointerId); stickMove(e); });
    st.addEventListener('pointermove', e => { if (e.pointerId === stickId) stickMove(e); });
    const stickEnd = e => { if (e.pointerId === stickId) { stickId = null; moveX = 0; moveZ = 0; knob.style.transform = ''; } };
    st.addEventListener('pointerup', stickEnd); st.addEventListener('pointercancel', stickEnd);
    // drag to look
    canvas.addEventListener('pointerdown', e => { dragId = e.pointerId; dragLast = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (e.pointerId !== dragId) return; yaw -= (e.clientX - dragLast[0]) * 0.006; pitch = clamp(pitch + (e.clientY - dragLast[1]) * 0.004, 0.12, 1.2); dragLast = [e.clientX, e.clientY]; });
    const dragEnd = e => { if (e.pointerId === dragId) dragId = null; }; canvas.addEventListener('pointerup', dragEnd); canvas.addEventListener('pointercancel', dragEnd);
    canvas.addEventListener('wheel', e => { camDist = clamp(camDist + e.deltaY * 0.004, 2.4, 9); e.preventDefault(); }, { passive: false });
    window.addEventListener('keydown', e => onKey(e, true)); window.addEventListener('keyup', e => onKey(e, false));
    window.addEventListener('resize', fit); document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
    window.addEventListener('pagehide', persist);
  }
  function fit() { if (!renderer) return; const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < 0.8 ? 66 : 55; camera.updateProjectionMatrix(); }

  /* ---------- public ---------- */
  async function open() {
    if (!root) setupUI();
    root.hidden = false; document.body.classList.add('simOn');
    if (!renderer) { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400); }
    if (!built) { build(); built = true; }
    makePlayer();
    let s = 0; try { s = +localStorage.getItem(KEY) || 0; } catch (e) { /* ignore */ }
    const h = (location.hash.match(/simsteps=(\d+)/) || [])[1]; if (h) s = +h;
    steps = s; shown = -1; tier = tierIndex(steps); lastSaved = Math.floor(steps);
    let hasLocal = false; try { hasLocal = localStorage.getItem(KEY) !== null; cycles = +localStorage.getItem(CKEY) || 0; } catch (e) { /* ignore */ }
    if (!hasLocal && !h) { try { const r = Math.min(await loadRemote(), WARN - 1); if (r && r > steps) { steps = r; lastSaved = r; tier = tierIndex(steps); } } catch (e) { /* offline */ } }   // only a fresh device pulls the saved house; a reset must stick
    booming = null; warned = steps >= WARN; warned2 = asteroidP(steps) > 0.8; if (fxG) fxG.visible = false; if (ast) ast.visible = false;
    fit(); running = true; last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
    const help = root.querySelector('#simHelp'); help.hidden = false; setTimeout(() => { help.hidden = true; }, 9000);
    if (!getMe()) setTimeout(() => toast('Log in from the menu to save your house and join the leaderboard.'), 2500);
  }
  function stop() { running = false; persist(); cancelAnimationFrame(raf); if (root) root.hidden = true; document.body.classList.remove('simOn'); keys.clear(); moveX = moveZ = 0; }
  function setPlayer(x, z) { player.set(x, 0, z); }
  return { open, stop, get steps() { return steps; }, setPlayer, setYaw: v => { yaw = v; } };
}
