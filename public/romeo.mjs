import * as THREE from 'three';

/* ROMEO'S GAME DAY: a bald guy who loves to run goes to the football game alone.
   Walk around the stadium and do as many things as you can. Self-contained: own canvas, own DOM, own storage key. */
export function createRomeo(env) {
  const { onExit } = env;
  const KEY = 'ryoft-romeo-best';
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const pick = a => a[(Math.random() * a.length) | 0];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const bests = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const saveBest = (k, v) => { const b = bests(); if (!b[k] || v < b[k]) { b[k] = v; try { localStorage.setItem(KEY, JSON.stringify(b)); } catch (e) { /* ignore */ } return true; } return false; };

  const THINGS = {
    beer: 'Drink a beer', flirt: 'Shoot your shot', number: 'Get a phone number', toss: 'Toss the football on the field', dash: 'Run the 40-yard dash', fieldgoal: 'Kick a field goal',
    hotdog: 'Eat a hot dog', nachos: 'Eat nachos', pretzel: 'Eat a giant pretzel', peanuts: 'Crack peanuts', water: 'Drink water like an adult', hat: 'Buy a hat for your head',
    jersey: 'Put on a jersey', foam: 'Buy a foam finger', facepaint: 'Get face paint', sunscreen: 'Sunscreen the dome', sunburn: 'Burn your dome', wave: 'Do the wave', chant: 'Lead a chant',
    dancecam: 'Dance on the jumbotron', kisscam: 'Get caught by the kiss cam', tshirt: 'Catch a T-shirt', mascot: 'Meet the mascot', band: 'Drum with the band', heckle: 'Heckle the ref',
    usher: 'Talk to the usher', seat: 'Sit in your seat', bathroom: 'Survive the bathroom line', atm: 'Use the ATM', photo: 'Take a photo-booth selfie', tire: 'Play tire toss', hoop: 'Shoot hoops',
    k9: 'Meet the security dog', raffle: 'Buy a 50/50 raffle ticket', lostfound: 'Visit Lost & Found', highfive: 'High-five a stranger', lap: 'Run a lap of the concourse', stairs: 'Sprint the stadium stairs',
    fireworks: 'Watch the fireworks', phone: 'Check your fantasy team', cheer: 'Watch the cheerleaders', halftime: 'Catch the halftime show', ejected: 'Get thrown out (briefly)',
  };
  const NTHINGS = Object.keys(THINGS).length;

  /* ---------- state ---------- */
  let root, canvas, renderer, scene, camera, hud = {}, raf = 0, running = false, built = false, last = 0, T = 0;
  let yaw = 0, pitch = 0.5, camDist = 7.2, moveX = 0, moveZ = 0, stickId = null, dragId = null, dragLast = null, runHeld = false;
  const keys = new Set(), player = new THREE.Vector3(-20, 0, -33);
  let S, romeo, npcs = [], stations = [], solids = [], gateSolid = null, gateG = null, crowd = null, crowdBase = [], sprites = [], near = null, busy = false, uiOpen = false, board = null, boardCtx = null, boardTex = null, boardTick = 0;
  let sitting = false, faceYaw = 0, walkPhase = 0, moving = 0, bursts = [], fwPts = null, ball = null, ballAnim = null, shirtPick = null, eventState = null, nextEvent = 22, waveT = -1, dash = null, lap = null, chantCd = 0, msgT = 0;
  const lamps = [], sky = {};

  const fresh = () => ({ money: 120, buzz: 0, charm: 10, hype: 0, burn: 0, stam: 100, done: new Set(), flirted: 0, numbers: [], beers: 0, bites: 0, warn: 0, quarter: 1, clock: 0, home: 0, away: 0, hat: false, screen: false, shirt: 0, raffle: 0, ended: false, onField: false, ejects: 0, seatT: 0 });

  /* ---------- scene helpers ---------- */
  const mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const add = (o, p = scene) => { p.add(o); return o; };
  const box = (w, h, d, m, x, y, z, p = scene) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return add(o, p); };
  const cyl = (rt, rb, h, m, x, y, z, p = scene, seg = 10) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x, y, z); return add(o, p); };
  const ball3 = (r, m, x, y, z, p = scene) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), m); o.position.set(x, y, z); return add(o, p); };
  const plane = (w, d, m, x, y, z, p = scene) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); return add(o, p); };
  const grp = (x = 0, y = 0, z = 0, p = scene) => { const g = new THREE.Group(); g.position.set(x, y, z); return add(g, p); };
  const solid = (x, z, hx, hz) => { const s = { x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz }; solids.push(s); return s; };
  const rnd = (() => { let h = 987654321; return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; }; })();
  function textTex(lines, w, h, font, fg, bg) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font;
    const a = Array.isArray(lines) ? lines : [lines]; a.forEach((t, i) => g.fillText(t, w / 2, h * (i + 1) / (a.length + 1)));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function emojiSprite(e, s = 1.6) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(e, 128, 128, '88px serif', '#fff'), transparent: true, depthWrite: false })); sp.scale.set(s, s, 1); return sp; }

  /* ---------- people ---------- */
  function person(o) {
    const g = new THREE.Group(), skin = mat(o.skin || 0xd9a47a), shirt = mat(o.shirt || 0x3a6ad6), pants = mat(o.pants || 0x2a2a3a);
    const ud = g.userData = { shirt, legs: [], arms: [] };
    box(0.52, 0.62, 0.3, shirt, 0, 1.16, 0, g);
    ball3(0.18, skin, 0, 1.68, 0, g);
    cyl(0.07, 0.07, 0.1, skin, 0, 1.52, 0, g);
    for (const s of [-1, 1]) {
      const lg = grp(s * 0.13, 0.86, 0, g); box(0.17, 0.82, 0.19, o.skirt ? skin : pants, 0, -0.41, 0, lg); box(0.2, 0.1, 0.3, mat(o.shoe || 0xf0f0f0), 0, -0.85, 0.05, lg); ud.legs.push(lg);
      const ar = grp(s * 0.34, 1.4, 0, g); box(0.12, 0.58, 0.14, o.sleeves ? shirt : skin, 0, -0.29, 0, ar); ud.arms.push(ar);
    }
    if (o.skirt) box(0.56, 0.22, 0.34, pants, 0, 0.9, 0, g);
    const hc = mat(o.hair || 0x2a1a10), st = o.style || 'short';
    if (st === 'short') { const h = ball3(0.19, hc, 0, 1.72, -0.01, g); h.scale.set(1, 0.7, 1); }
    else if (st === 'pony') { const h = ball3(0.19, hc, 0, 1.72, -0.01, g); h.scale.set(1, 0.75, 1); ball3(0.09, hc, 0, 1.66, -0.22, g); cyl(0.05, 0.03, 0.4, hc, 0, 1.45, -0.2, g); }
    else if (st === 'long') { const h = ball3(0.2, hc, 0, 1.71, -0.02, g); h.scale.set(1, 0.8, 1.05); box(0.38, 0.5, 0.1, hc, 0, 1.45, -0.17, g); }
    else if (st === 'cap') { cyl(0.2, 0.2, 0.1, mat(o.cap || 0xcc2222), 0, 1.8, 0, g, 14); box(0.3, 0.03, 0.22, mat(o.cap || 0xcc2222), 0, 1.78, 0.2, g); }
    if (o.glasses) box(0.3, 0.06, 0.05, mat(0x111111), 0, 1.7, 0.17, g);
    if (o.headband) box(0.38, 0.05, 0.38, mat(o.headband), 0, 1.74, 0, g);
    return g;
  }
  function swing(g, ph, amt, arms = 1) { const u = g.userData; if (!u.legs) return; u.legs[0].rotation.x = Math.sin(ph) * amt; u.legs[1].rotation.x = -Math.sin(ph) * amt; u.arms[0].rotation.x = -Math.sin(ph) * amt * 0.8 * arms; u.arms[1].rotation.x = Math.sin(ph) * amt * 0.8 * arms; }

  /* ---------- build the stadium ---------- */
  function build() {
    scene = new THREE.Scene(); scene.background = new THREE.Color(0x86c4f0); scene.fog = new THREE.Fog(0x9fd0f2, 80, 260);
    sky.hemi = new THREE.HemisphereLight(0xdff0ff, 0x6a6a50, 0.85); scene.add(sky.hemi);
    sky.sun = new THREE.DirectionalLight(0xfff0d0, 0.95); sky.sun.position.set(-60, 90, 40); scene.add(sky.sun);
    const FX = 36, FZ = 16;
    plane(400, 400, mat(0x8d8a84), 0, -0.03, 0);                                     // concourse concrete
    // grass with mowing stripes
    for (let i = 0; i < 12; i++) plane(FX * 2 / 12, FZ * 2, mat(i % 2 ? 0x2f8a3a : 0x38a044), -FX + (i + 0.5) * FX * 2 / 12, 0.0, 0);
    plane(6, FZ * 2, mat(0xb82a2a), -33, 0.01, 0); plane(6, FZ * 2, mat(0x2a46b8), 33, 0.01, 0);   // end zones
    for (let x = -30; x <= 30; x += 6) box(0.18, 0.02, FZ * 2, mat(0xffffff), x, 0.02, 0);
    box(60, 0.02, 0.18, mat(0xffffff), 0, 0.02, -FZ + 0.1); box(60, 0.02, 0.18, mat(0xffffff), 0, 0.02, FZ - 0.1);
    const logo = new THREE.Mesh(new THREE.CircleGeometry(4, 28), new THREE.MeshBasicMaterial({ map: textTex(['HOME', 'TEAM'], 256, 256, 'bold 56px sans-serif', '#fff', '#173a9a') })); logo.rotation.x = -Math.PI / 2; logo.position.set(0, 0.03, 0); scene.add(logo);
    for (const s of [-1, 1]) {                                                      // goal posts
      const gp = grp(s * 36, 0, 0); cyl(0.12, 0.12, 4, mat(0xf2d020), 0, 2, 0, gp); box(0.12, 0.12, 5.6, mat(0xf2d020), 0, 4, 0, gp);
      for (const z of [-2.8, 2.8]) cyl(0.08, 0.08, 4, mat(0xf2d020), 0, 6, z, gp);
    }
    // wall around the field, with a gate on the north side
    const wallM = mat(0x1a3a8a), wallTop = mat(0xe8e8e8), WX = 39, WZ = 19;
    const wallBox = (x, z, w, d) => { box(w, 1.2, d, wallM, x, 0.6, z); box(w, 0.1, d + 0.1, wallTop, x, 1.25, z); solid(x, z, w / 2, d / 2); };
    wallBox(0, WZ, WX * 2, 0.5); wallBox(-WX, 0, 0.5, WZ * 2); wallBox(WX, 0, 0.5, WZ * 2);
    wallBox(-WX / 2 - 1.5, -WZ, WX - 3, 0.5); wallBox(WX / 2 + 1.5, -WZ, WX - 3, 0.5);
    gateG = grp(0, 0, -WZ); box(6, 1.1, 0.35, mat(0xcaa820), 0, 0.6, 0, gateG); gateSolid = solid(0, -WZ, 3, 0.4);
    // stands: tiered seating all the way around, with a crowd
    const standM = [mat(0x2a46b8), mat(0xe8e8f0)], crowdSpots = [];
    const tiers = 12, SX = 70, SZ = 46;
    const tier = (cx, cz, w, d, i, axis) => {
      const h = 1.1 * (i + 1); const m = standM[i % 2];
      box(axis === 'x' ? w : d, h, axis === 'x' ? d : w, m, cx, h / 2, cz);
      const top = h;
      for (let k = 0; k < (axis === 'x' ? w : w) / 1.5; k++) {
        const off = -w / 2 + 0.75 + k * 1.5;
        crowdSpots.push(axis === 'x' ? [cx + off, top, cz] : [cx, top, cz + off]);
      }
    };
    for (let i = 0; i < tiers; i++) {
      const o = 1.1 + i * 2.2;
      tier(0, -SZ - o, 150, 2.2, i, 'x'); tier(0, SZ + o, 150, 2.2, i, 'x'); tier(-SX - o, 0, 100, 2.2, i, 'z'); tier(SX + o, 0, 100, 2.2, i, 'z');
    }
    // the crowd: instanced fans
    const spots = crowdSpots.filter((_, i) => i % 2 === 0), N = Math.min(spots.length, 1400);
    const bodyG = new THREE.BoxGeometry(0.6, 0.8, 0.45), headG = new THREE.SphereGeometry(0.22, 7, 6);
    crowd = { body: new THREE.InstancedMesh(bodyG, mat(0xffffff), N), head: new THREE.InstancedMesh(headG, mat(0xffffff), N), n: N };
    const col = new THREE.Color(), pal = [0x2a46b8, 0xe8e8f0, 0xd62a2a, 0x2a8a3a, 0xf0c020, 0x222222], skins = [0xf0c8a0, 0xd9a47a, 0xa8714a, 0x7a4a2a, 0x4a2c1a];
    for (let i = 0; i < N; i++) { const s = spots[(i * 7) % spots.length]; crowdBase.push({ x: s[0] + (rnd() - 0.5) * 0.3, y: s[1], z: s[2] + (rnd() - 0.5) * 0.3, ph: rnd() * 6.28, ang: Math.atan2(s[0], s[2]) });
      crowd.body.setColorAt(i, col.setHex(pal[(rnd() * pal.length) | 0])); crowd.head.setColorAt(i, col.setHex(skins[(rnd() * skins.length) | 0])); }
    scene.add(crowd.body, crowd.head);
    // roofline, light towers, jumbotron
    box(150, 3, 3, mat(0x3a3a44), 0, 28, -SZ - 28); box(150, 3, 3, mat(0x3a3a44), 0, 28, SZ + 28); box(3, 3, 100, mat(0x3a3a44), -SX - 28, 28, 0); box(3, 3, 100, mat(0x3a3a44), SX + 28, 28, 0);
    for (const [x, z] of [[-86, -62], [86, -62], [-86, 62], [86, 62]]) { const t = grp(x, 0, z); cyl(0.5, 0.8, 38, mat(0x55555c), 0, 19, 0, t); const lp = box(7, 4, 1, mat(0xfff6d8, { emissive: 0x444422 }), 0, 39, 0, t); lamps.push(lp); t.lookAt(0, 20, 0); }
    boardCtx = document.createElement('canvas'); boardCtx.width = 512; boardCtx.height = 224; boardTex = new THREE.CanvasTexture(boardCtx); boardTex.colorSpace = THREE.SRGBColorSpace;
    board = new THREE.Mesh(new THREE.BoxGeometry(34, 14, 1.5), [mat(0x111), mat(0x111), mat(0x111), mat(0x111), new THREE.MeshBasicMaterial({ map: boardTex }), mat(0x111)]); board.position.set(0, 27, -SZ - 26); scene.add(board);
    drawBoard('GAME DAY');

    // stalls & markers
    const sx = (id, name, emoji, x, z, o = {}) => stations.push({ id, name, emoji, x, z, r: o.r || 4.4, stall: !!o.stall, face: o.face || 0, color: o.color || 0xd62a2a, price: o.price || 0, verb: o.verb || 'Use' });
    const N0 = -40.4, S0 = 40.4;
    [['beer', 'Cold Beer', '🍺', -54, 0xe0a020], ['hotdog', 'Hot Dogs', '🌭', -42, 0xd62a2a], ['nachos', 'Nachos', '🧀', -30, 0xf0a020], ['pretzel', 'Giant Pretzels', '🥨', -18, 0xb06a2a], ['peanuts', 'Peanuts', '🥜', -6, 0xa0722a],
      ['water', 'Water Fountain', '💧', 6, 0x3a8ad6], ['bathroom', 'Restrooms', '🚻', 18, 0x6a6a74], ['atm', 'ATM', '🏧', 30, 0x2a8a4a], ['photo', 'Photo Booth', '📸', 42, 0x8a3ab8], ['lostfound', 'Lost & Found', '🧳', 54, 0x6a4a2a]]
      .forEach(([id, n, e, x, c]) => sx(id, n, e, x, N0, { stall: true, face: 0, color: c }));
    [['hat', 'Hat Stand', '🧢', -54, 0x2a46b8], ['jersey', 'Team Shop', '👕', -42, 0x1a3a8a], ['foam', 'Foam Fingers', '☝️', -30, 0xd62a2a], ['facepaint', 'Face Paint', '🎨', -18, 0xb82ab8], ['sunscreen', 'Sunscreen', '🧴', -6, 0xf0c020],
      ['raffle', '50/50 Raffle', '🎟️', 6, 0x2a8a4a], ['tire', 'Tire Toss', '🛞', 18, 0x444444], ['hoop', 'Hoop Shootout', '🏀', 30, 0xe0702a], ['phone', 'Charging Station', '🔋', 42, 0x2a2a3a], ['beer2', 'Craft Beer', '🍻', 54, 0xe0a020]]
      .forEach(([id, n, e, x, c]) => sx(id, n, e, x, S0, { stall: true, face: Math.PI, color: c }));
    sx('usher', 'Usher', '🧑‍✈️', 63, -26, { r: 3.6 }); sx('seat', 'Your Seat', '💺', 64, -12, { r: 3.6 }); sx('stairs', 'Stadium Stairs', '🪜', 64, 2, { r: 3.6 }); sx('k9', 'Security K-9', '🐕', 62, 16, { r: 3.4 }); sx('heckle', 'The Rail (ref view)', '📣', 62, 28, { r: 3.4 });
    sx('mascot', 'Mascot', '🐻', -62, -24, { r: 3.4 }); sx('band', 'Marching Band', '🥁', -62, -8, { r: 4 }); sx('cheer', 'Cheerleaders', '📣', -62, 10, { r: 4 });
    sx('gate', 'Field Gate', '🚪', 0, -23, { r: 4 });
    sx('toss', 'Toss the Football', '🏈', -12, 0, { r: 3.4 }); sx('fieldgoal', 'Kick a Field Goal', '🥅', 22, 0, { r: 3.4 }); sx('dash', '40-Yard Dash', '⏱️', -30, 10, { r: 3.2 });
    sx('lap', 'Concourse Lap', '🏃', -57, -33, { r: 3 });
    for (const st of stations) {
      if (st.stall) {
        const g = grp(st.x, 0, st.z); g.rotation.y = st.face; const m = mat(st.color);
        box(5, 1.1, 1.0, mat(0x5a4a3a), 0, 0.55, 0.5, g); box(5.2, 0.12, 2.2, m, 0, 2.5, 0.1, g); box(0.15, 2.5, 0.15, mat(0x333), -2.4, 1.25, -0.8, g); box(0.15, 2.5, 0.15, mat(0x333), 2.4, 1.25, -0.8, g);
        box(5, 2.8, 0.15, mat(0x666870), 0, 1.4, -1.0, g);
        const sg = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 0.9), new THREE.MeshBasicMaterial({ map: textTex(st.emoji + ' ' + st.name.toUpperCase(), 512, 96, 'bold 44px sans-serif', '#fff', '#' + st.color.toString(16).padStart(6, '0')) })); sg.position.set(0, 2.9, 1.15); g.add(sg);
        solid(st.x, st.z + (st.face ? -0.5 : 0.5), 2.6, 0.6);
        const vend = person({ skin: pick([0xf0c8a0, 0xa8714a, 0xd9a47a]), shirt: m.color.getHex(), style: 'cap', cap: st.color }); vend.position.set(0, 0, -0.4); g.add(vend);
      } else {
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 28), new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.8, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.set(st.x, 0.06, st.z); scene.add(ring); st.ring = ring;
      }
      const sp = emojiSprite(st.emoji, 1.0); sp.position.set(st.x, st.stall ? 5.2 : 3.2, st.z); scene.add(sp); sp.userData.bob = Math.random() * 6; sprites.push(sp);
    }
    // stadium set pieces
    const band = person({ shirt: 0xcc2222, pants: 0xeeeeee, style: 'cap', cap: 0xcc2222 }); band.position.set(-60, 0, -8); band.rotation.y = Math.PI / 2; scene.add(band); npcs.push({ g: band, kind: 'static', ud: band.userData });
    for (let i = 0; i < 4; i++) { const c = person({ shirt: 0xf0f0f0, skirt: true, pants: 0xcc2222, style: 'pony', hair: 0xe0b060, skin: 0xe8b890 }); c.position.set(-60, 0, 8 + i * 1.6); c.rotation.y = Math.PI / 2; scene.add(c); npcs.push({ g: c, kind: 'cheer', ph: i * 0.8, ud: c.userData }); }
    const mas = grp(-60, 0, -24, scene); ball3(0.85, mat(0x6a3a1a), 0, 1.1, 0, mas); ball3(0.6, mat(0x7a4a2a), 0, 2.2, 0, mas); ball3(0.22, mat(0x7a4a2a), -0.45, 2.7, 0, mas); ball3(0.22, mat(0x7a4a2a), 0.45, 2.7, 0, mas); ball3(0.2, mat(0x111), 0.2, 2.3, 0.5, mas); ball3(0.2, mat(0x111), -0.2, 2.3, 0.5, mas);
    mas.rotation.y = Math.PI / 2; npcs.push({ g: mas, kind: 'mascot', ud: {} });
    const dog = grp(62, 0, 16.2, scene); box(0.5, 0.5, 1.1, mat(0x222), 0, 0.6, 0, dog); ball3(0.28, mat(0x222), 0, 0.95, 0.65, dog); box(0.1, 0.5, 0.1, mat(0x222), 0.2, 0.25, 0.4, dog); box(0.1, 0.5, 0.1, mat(0x222), -0.2, 0.25, 0.4, dog); dog.rotation.y = -Math.PI / 2; npcs.push({ g: dog, kind: 'dog', ud: {} });
    const ush = person({ shirt: 0xf0d020, pants: 0x222222, style: 'cap', cap: 0x222222 }); ush.position.set(63, 0, -24.2); ush.rotation.y = -Math.PI / 2; scene.add(ush);
    const guard = person({ shirt: 0x111111, pants: 0x111111, style: 'cap', cap: 0x111111, glasses: true }); guard.position.set(3, 0, -22); scene.add(guard);
    // fans wandering the concourse: girls to chat up, guys to high-five
    const girls = [['Maya', 'long', 0xc83a6a, 'funny'], ['Dani', 'pony', 0x2a8ad6, 'sporty'], ['Priya', 'long', 0xe8b020, 'smooth'], ['Jess', 'pony', 0x7a3ab8, 'sweet'], ['Tasha', 'short', 0x2aaa6a, 'funny'], ['Lena', 'long', 0xd62a2a, 'smooth'],
      ['Chloe', 'pony', 0xf0f0f0, 'sporty'], ['Ruby', 'long', 0xd67a2a, 'sweet'], ['Nia', 'short', 0x2a46b8, 'funny'], ['Bree', 'pony', 0xb82ab8, 'sporty'], ['Sofia', 'long', 0x2ab8b8, 'smooth'], ['Kat', 'short', 0xd62a6a, 'sweet']];
    girls.forEach(([name, style, shirt, like], i) => {
      const a = i / girls.length * Math.PI * 2, x = Math.cos(a) * 52, z = Math.sin(a) * 30;
      const g = person({ skin: pick([0xf0c8a0, 0xd9a47a, 0xa8714a, 0x7a4a2a]), shirt, pants: pick([0x2a3a6a, 0xeeeeee, 0x222222]), style, hair: pick([0x2a1a10, 0x6a3a1a, 0xc89a4a, 0x111111]), skirt: i % 3 === 0 });
      g.position.set(x, 0, z); scene.add(g); npcs.push({ g, kind: 'girl', name, like, home: { x, z }, tgt: { x, z }, wait: Math.random() * 3, ud: g.userData, ph: Math.random() * 6, mood: 0, shot: false, got: false, annoyed: 0 });
    });
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) / 8 * Math.PI * 2 + 0.2, x = Math.cos(a) * 55, z = Math.sin(a) * 34;
      const g = person({ skin: pick([0xf0c8a0, 0xd9a47a, 0xa8714a, 0x7a4a2a]), shirt: pick([0x2a46b8, 0xe8e8f0, 0xd62a2a]), pants: pick([0x2a3a6a, 0x444444, 0x8a7a5a]), style: pick(['short', 'cap']), cap: pick([0x2a46b8, 0xd62a2a]) });
      g.position.set(x, 0, z); scene.add(g); npcs.push({ g, kind: 'guy', name: 'Fan', home: { x, z }, tgt: { x, z }, wait: Math.random() * 3, ud: g.userData, ph: Math.random() * 6, hf: false });
    }
    // Romeo: bald, tan, sunglasses, running gear
    romeo = person({ skin: 0xc98a5a, shirt: 0x2a46b8, pants: 0x1a1a1a, style: 'bald', glasses: true, shoe: 0xf2e020, sleeves: false });
    const shine = ball3(0.045, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }), -0.07, 1.84, 0.11, romeo); shine.scale.set(1.3, 0.6, 1);
    romeo.userData.shine = shine; scene.add(romeo);
    // a ball for throwing, and fireworks
    ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), mat(0x7a3a1a)); ball.scale.set(1.5, 1, 1); ball.visible = false; scene.add(ball);
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(900 * 3), 3)); fg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(900 * 3), 3));
    fwPts = new THREE.Points(fg, new THREE.PointsMaterial({ size: 0.7, vertexColors: true, transparent: true, depthWrite: false })); fwPts.frustumCulled = false; scene.add(fwPts);
  }

  /* ---------- jumbotron ---------- */
  function drawBoard(note) {
    const g = boardCtx.getContext('2d'); g.fillStyle = '#0a0f2a'; g.fillRect(0, 0, 512, 224);
    g.fillStyle = '#ffd24a'; g.font = 'bold 30px monospace'; g.textAlign = 'center';
    g.fillText('HOME ' + String(S ? S.home : 0).padStart(2, '0') + '   Q' + (S ? Math.min(4, S.quarter) : 1) + '   AWAY ' + String(S ? S.away : 0).padStart(2, '0'), 256, 48);
    const left = S ? Math.max(0, 80 - S.clock % 80) : 80; g.fillStyle = '#ff6a4a'; g.font = 'bold 48px monospace'; g.fillText(Math.floor(left / 60) + ':' + String(Math.floor(left % 60)).padStart(2, '0'), 256, 108);
    g.fillStyle = '#9fe0ff'; g.font = 'bold 26px sans-serif'; g.fillText(note || '', 256, 172); boardTex.needsUpdate = true;
  }
  const BOARD_NOTES = ['WELCOME TO GAME DAY', 'ROMEO IS HERE (ALONE)', 'BUY A BEER, MAKE A FRIEND', 'DEFENSE! DEFENSE!', 'HYDRATE, ROMEO', 'LOOK, A BALD GUY RUNNING'];

  /* ---------- game logic ---------- */
  const money = n => (n < 0 ? '-$' : '$') + Math.abs(n);
  function say(t, ms = 3200) { if (window.RYO) RYO.sfx(/New thing/.test(t) ? 'good' : 'blip'); hud.msg.textContent = t; hud.msg.classList.add('show'); clearTimeout(msgT); msgT = setTimeout(() => hud.msg.classList.remove('show'), ms); }
  function did(id) { if (S.done.has(id)) return; S.done.add(id); say('✅ New thing: ' + THINGS[id] + '   (' + S.done.size + '/' + NTHINGS + ')', 3800); S.hype = clamp(S.hype + 3, 0, 100); paintHud(); }
  function fx(o) {
    if (o.money) S.money = Math.max(0, S.money + o.money); if (o.buzz) S.buzz = clamp(S.buzz + o.buzz, 0, 100); if (o.charm) S.charm = clamp(S.charm + o.charm, 0, 100);
    if (o.hype) S.hype = clamp(S.hype + o.hype, 0, 100); if (o.burn) S.burn = clamp(S.burn + o.burn, 0, 100); if (o.stam) S.stam = clamp(S.stam + o.stam, 0, 100); paintHud();
    if (S.buzz >= 100 && !uiOpen) eject();
  }
  function paintHud() {
    if (!hud.money) return;
    hud.money.textContent = money(S.money); hud.buzz.style.width = S.buzz + '%'; hud.charm.style.width = S.charm + '%'; hud.hype.style.width = S.hype + '%'; hud.burn.style.width = S.burn + '%';
    hud.things.textContent = S.done.size + '/' + NTHINGS; hud.q.textContent = 'Q' + Math.min(4, S.quarter) + '  ' + S.home + '–' + S.away; hud.stam.style.width = S.stam + '%';
  }
  function card(title, body, buttons, wide) {
    uiOpen = true; hud.card.hidden = false;
    hud.card.innerHTML = `<div class="rmCardIn${wide ? ' wide' : ''}"><h3>${title}</h3><div class="rmBody">${body}</div><div class="rmBtns">${(buttons || [['OK', null]]).map((b, i) => `<button class="btn${b[2] ? ' ghost' : ''}" data-i="${i}">${b[0]}</button>`).join('')}</div></div>`;
    hud.card.querySelectorAll('[data-i]').forEach(el => { el.onclick = e => { e.stopPropagation(); const b = (buttons || [['OK', null]])[+el.dataset.i]; closeCard(); if (b[1]) b[1](); }; });
  }
  function closeCard() { uiOpen = false; hud.card.hidden = true; hud.card.innerHTML = ''; }
  const ok = (title, text, then) => card(title, `<p>${text}</p>`, [['OK', then || null]]);

  /* mini-games ------------------------------------------------ */
  function tapGame(title, goal, secs, done) {   // tap the big button `goal` times in `secs` seconds
    let n = 0, t0 = 0, over = false;
    card(title, `<p>Tap <b>${goal}</b> times in <b>${secs}</b> seconds!</p><div class="rmBar"><i id="tgBar"></i></div><button class="btn rmTap" id="tgTap">TAP!</button><p id="tgN">0 / ${goal}</p>`, [['Never mind', () => { over = true; busy = false; }, 1]]);
    const b = hud.card.querySelector('#tgTap'), bar = hud.card.querySelector('#tgBar'), nn = hud.card.querySelector('#tgN');
    b.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); if (over) return; if (!t0) { t0 = performance.now(); tick(); } n++; nn.textContent = n + ' / ' + goal; if (n >= goal) { over = true; closeCard(); done(true, (performance.now() - t0) / 1000); } };
    function tick() { if (over) return; const el = (performance.now() - t0) / 1000; bar.style.width = clamp(1 - el / secs) * 100 + '%'; if (el >= secs) { over = true; closeCard(); done(false, secs); } else requestAnimationFrame(tick); }
  }
  function meterGame(title, rounds, zone, done, extra) {   // stop the sliding marker inside the green zone
    let r = 0, hits = 0, pos = 0, dir = 1, stop = false, spd = 1.25, zc = 0.5;
    const body = `<p>${extra || 'Tap STOP when the marker is in the green.'}</p><div class="rmMeter"><i id="mzZone"></i><b id="mzMark"></b></div><button class="btn rmTap" id="mzStop">STOP</button><p id="mzInfo"></p>`;
    card(title, body, [['Never mind', () => { stop = true; busy = false; }, 1]]);
    const z = hud.card.querySelector('#mzZone'), mk = hud.card.querySelector('#mzMark'), info = hud.card.querySelector('#mzInfo'), bt = hud.card.querySelector('#mzStop'); let lastT = performance.now();
    const setZone = () => { zc = 0.2 + Math.random() * 0.6; z.style.left = (zc - zone / 2) * 100 + '%'; z.style.width = zone * 100 + '%'; spd = 1.1 + r * 0.25; info.textContent = 'Try ' + (r + 1) + ' of ' + rounds + '   Hits: ' + hits; };
    setZone();
    bt.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); if (stop) return; const hit = Math.abs(pos - zc) <= zone / 2; if (hit) hits++; r++; bt.textContent = hit ? 'NICE!' : 'MISS'; setTimeout(() => { bt.textContent = 'STOP'; }, 350); if (r >= rounds) { stop = true; closeCard(); done(hits, rounds); } else setZone(); };
    (function loop(now) { if (stop) return; const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now; pos += dir * dt * spd; if (pos > 1) { pos = 1; dir = -1; } if (pos < 0) { pos = 0; dir = 1; } mk.style.left = pos * 100 + '%'; requestAnimationFrame(loop); })(performance.now());
  }
  function throwMeter(title, done) {          // two stops: aim, then power
    let phase = 0, pos = 0, dir = 1, aim = 0, stop = false, lastT = performance.now();
    card(title, `<p id="tmHelp">Stop the marker in the <b>middle</b> to aim straight.</p><div class="rmMeter"><i class="mid"></i><b id="tmMark"></b></div><button class="btn rmTap" id="tmStop">AIM</button>`, [['Never mind', () => { stop = true; busy = false; }, 1]]);
    const mk = hud.card.querySelector('#tmMark'), bt = hud.card.querySelector('#tmStop'), help = hud.card.querySelector('#tmHelp');
    bt.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); if (stop) return; if (phase === 0) { aim = pos * 2 - 1; phase = 1; bt.textContent = 'THROW'; help.innerHTML = 'Now stop it for <b>power</b>. Farther receiver = more power.'; dir = 1; pos = 0; } else { stop = true; closeCard(); done(aim, pos); } };
    (function loop(now) { if (stop) return; const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now; pos += dir * dt * (phase ? 1.35 : 1.5); if (pos > 1) { pos = 1; dir = -1; } if (pos < 0) { pos = 0; dir = 1; } mk.style.left = pos * 100 + '%'; requestAnimationFrame(loop); })(performance.now());
  }
  function flight(from, to, ms, peak, done) { ball.visible = true; ballAnim = { from: from.clone(), to: to.clone(), t: 0, ms, peak, done }; }

  /* ---------- station actions ---------- */
  const A = {};
  const buy = (price, then) => { if (S.money < price) { ok('Short on cash', `You need ${money(price)} and you have ${money(S.money)}. There is an ATM down the concourse.`); return false; } fx({ money: -price }); if (then) then(); return true; };
  function food(id, price, lines, f) { A[id] = () => { card(THINGS[id], `<p>${money(price)}. Worth it?</p>`, [['Buy it', () => buy(price, () => { did(id); S.bites++; fx(f); say(pick(lines)); })], ['Walk away', null, 1]]); }; }
  food('hotdog', 7, ['The hot dog is exactly as good as you hoped.', 'Mustard on the shirt. A fair price.', 'You finish it in four bites. You are a runner, after all.'], { hype: 4, stam: 15, buzz: -6 });
  food('nachos', 9, ['The cheese is a color not found in nature. 10/10.', 'You are now sharing nachos with a seagull. Mutual respect.'], { hype: 4, stam: 12, buzz: -8 });
  food('pretzel', 8, ['A pretzel the size of your head. Which is saying something, it is a big head.', 'Salt everywhere. You are now a pretzel person.'], { hype: 4, stam: 14, buzz: -5 });
  food('peanuts', 6, ['You throw the shells at a stranger. They throw one back. Friendship.', 'Crack, crack, crack. You are a one-man peanut factory.'], { hype: 3, stam: 8 });
  A.water = () => { did('water'); fx({ buzz: -18, stam: 25 }); ok('Water fountain', 'You drink like a responsible adult. Buzz down, legs back.'); };
  A.atm = () => card('ATM', '<p>Withdraw $40? There is a $6 fee. The ATM seems proud of this.</p>', [['Withdraw', () => { did('atm'); fx({ money: 34 }); say('+$34 after the fee. Painful.'); }], ['No thanks', null, 1]]);
  A.photo = () => buy(4, () => { did('photo'); fx({ charm: 5, hype: 4 }); ok('Photo booth', 'Four photos: serious, smiling, squinting, and one where you look like a surprised egg. You keep all of them.'); });
  A.lostfound = () => { did('lostfound'); ok('Lost & Found', pick(['They have a left shoe, a phone, a foam finger, and a trophy that says "World\'s Okayest Dad". None of it is yours.', 'The attendant asks what you lost. You say "my ticket buddy". She slides you a pamphlet on making friends.', 'You find a wallet with $20 in it. You hand it in. A kid claps. Hype up.'])); fx({ hype: 3 }); };
  A.hat = () => card('Hat Stand', '<p>Bald-head insurance: $14. The sun is not your friend.</p>', [['Buy a hat', () => buy(14, () => { S.hat = true; did('hat'); fx({ charm: 2 }); ok('Looking sharp', 'Hat on. Your scalp sends a thank-you note.'); })], ['Nah, free sun', null, 1]]);
  A.jersey = () => card('Team Shop', '<p>Jersey: $35. Pick a team color.</p>', [['Home blue', () => buy(35, () => { setShirt(0x2a46b8); did('jersey'); fx({ hype: 6 }); say('Home blue. You belong now.'); })], ['Away red', () => buy(35, () => { setShirt(0xd62a2a); did('jersey'); fx({ hype: 4, charm: 1 }); say('Away red. A bold choice for a guy alone.'); })], ['No', null, 1]]);
  A.foam = () => buy(12, () => { did('foam'); fx({ hype: 8 }); ok('Foam finger', 'You are #1. Probably. The finger is bigger than your head. Sorry, bigger than your <i>hat</i>.'); });
  A.facepaint = () => buy(8, () => { did('facepaint'); fx({ hype: 6, charm: 2 }); ok('Face paint', 'A child paints a lopsided "GO" on your cheeks. It is now your whole personality.'); });
  A.sunscreen = () => buy(5, () => { S.screen = true; S.burn = Math.max(0, S.burn - 40); did('sunscreen'); ok('Sunscreen', 'You oil up your dome. It gleams like a bowling ball. A passing kid asks to see it.'); });
  A.raffle = () => buy(5, () => { S.raffle++; did('raffle'); ok('50/50 Raffle', `Ticket #${1000 + ((Math.random() * 8999) | 0)} in hand. The winner is announced at the end. You feel lucky.`); });
  A.beer = A.beer2 = () => card('Beer stand', `<p>One cold beer: $8. You have had <b>${S.beers}</b>. (Buzz ${Math.round(S.buzz)}%)</p>`, [['Buy a beer', () => buy(8, () => { S.beers++; chug(); })], ['Walk away', null, 1]]);
  function chug() { tapGame('CHUG!', 14, 4, (win, t) => { did('beer'); if (win) { fx({ buzz: 22, hype: 7 }); say(t < 2.4 ? 'Crowd goes wild. You belch the alphabet.' : 'Finished! Foam mustache. Respectable.'); } else { fx({ buzz: 12, hype: 1 }); say('You sip it like a gentleman. Slowly. Alone.'); } }); }
  A.bathroom = () => { did('bathroom'); card('Restrooms', '<p>The line stretches into the next zip code. Wait it out?</p>', [['Wait in line', () => tapGame('Shuffle forward!', 10, 6, (w) => { fx({ buzz: -15, stam: -5 }); ok('Mission complete', w ? 'You made it. You wash your hands like a surgeon. You feel reborn.' : 'You give up and go back to your life. The line wins today.'); })], ['Hold it', null, 1]]); };
  A.usher = () => card('Usher', '<p>"Section 114, row 9, seat 1. The one on the aisle. Of course it is."</p>', [['Ask for a better seat ($20)', () => buy(20, () => { did('usher'); S.upgraded = true; fx({ charm: 3 }); ok('Upgraded', 'He pockets the twenty and says "I never saw this." You now have a seat with no one next to you either. Progress!'); })], ['Just thank him', () => { did('usher'); fx({ charm: 1 }); say('He nods. You are officially a regular.'); }], ['Leave', null, 1]]);
  A.seat = () => { did('seat'); sitting = true; S.seatT = 0; say('Sitting. Watching the game. Legs recovering...', 3500); };
  A.k9 = () => card('Security K-9', '<p>The sign says DO NOT PET. The dog looks at you. The dog looks sad.</p>', [['Pet the dog', () => { did('k9'); fx({ hype: 8, charm: 3 }); S.warn++; ok('Against the rules', 'The handler gives you a long look, then a small smile. "Fine. Ten seconds." Best moment of your night.'); }], ['Follow the rules', () => { did('k9'); fx({ charm: 2 }); say('The dog respects you. Barely.'); }], ['Leave', null, 1]]);
  A.heckle = () => card('The Rail', '<p>The ref is right there. He cannot hear you. Or can he?</p>', [['Yell at the ref', () => { did('heckle'); const bad = Math.random() < 0.3; fx({ hype: 8, charm: bad ? -4 : 0 }); ok('"THAT WAS HOLDING!"', bad ? 'A guard in a yellow vest stares at you. You apologize to the air. Hype up, dignity down.' : 'A stranger two rows up shouts "TELL HIM, BALD GUY!" You have an ally.'); }], ['Stay quiet', null, 1]]);
  A.mascot = () => card('The Mascot', '<p>A six-foot bear stares into your soul. He opens his arms.</p>', [['High five', () => { did('mascot'); fx({ hype: 8, charm: 2 }); say('He high-fives you so hard your phone falls out.'); }], ['Hug', () => { did('mascot'); fx({ hype: 10, charm: 3 }); say('The hug lasts too long. Neither of you lets go first.'); }], ['Dance-off', () => tapGame('DANCE-OFF!', 16, 5, w => { did('mascot'); fx({ hype: w ? 14 : 4, charm: w ? 5 : 0 }); ok(w ? 'You won!' : 'The bear wins', w ? 'The crowd chants "BALD GUY! BALD GUY!" Your name is Romeo. Whatever, take it.' : 'The bear moonwalks away. You have lost to a bear.'); })], ['Leave', null, 1]]);
  A.band = () => meterGame('Drum with the band', 6, 0.26, (h) => { did('band'); fx({ hype: 4 + h * 2, charm: h > 3 ? 3 : 0 }); ok(h > 3 ? 'Rock solid!' : 'Off the beat', h > 3 ? 'The drum major points at you and nods. You have never felt so alive.' : 'You are about a half-second behind everyone. The band stays polite.'); }, 'Hit the beat: tap STOP when the marker is in the green.');
  A.cheer = () => { did('cheer'); card('Cheerleaders', '<p>The squad runs a routine. They hit a perfect pyramid. You applaud with your whole body.</p>', [['Cheer along', () => { fx({ hype: 8, charm: 1 }); say('You do the "GO! FIGHT! WIN!" without anyone asking. Respect.'); }], ['Keep walking', null, 1]]); };
  A.tire = () => buy(3, () => meterGame('Tire Toss', 3, 0.3, h => { did('tire'); fx({ hype: 3 * h }); ok(h === 3 ? 'Perfect!' : `${h} of 3`, h === 3 ? 'Three through the tire. The carny hands you a tiny plush bear. It stares at you.' : 'The tire survives. You do not.'); if (h === 3) fx({ charm: 3 }); }, 'Time your throw: tap STOP in the green.'));
  A.hoop = () => buy(5, () => meterGame('Hoop Shootout', 5, 0.22, h => { did('hoop'); fx({ hype: 2 * h }); ok(h >= 4 ? 'Splash!' : `${h} of 5`, h >= 4 ? 'You light up the machine. A kid asks for your autograph. You sign "R".' : 'You shoot like a punter. Which is fine; you are a runner.'); if (h >= 4) fx({ charm: 2 }); }));
  A.phone = () => phone();
  function phone() { did('phone'); ok('Fantasy Football', pick(['Your fantasy team is losing to your cousin by 0.4 points. He has not even been watching.', 'Your quarterback is on a bye week. You had to be told.', 'You are up by 40! Then the second half starts. Then you are not.', 'Your team name is "Romeo and Joe-liet". Nobody laughs.'])); fx({ hype: 2 }); }
  A.stairs = () => { card('Stadium Stairs', '<p>Section 114 has 60 stairs. Runners love stairs. Sprint them.</p>', [['Go!', () => tapGame('STAIR SPRINT', 40, 6, (w, t) => { did('stairs'); fx({ stam: -30, hype: w ? 12 : 3, charm: w ? 4 : 0, buzz: -10 }); ok(w ? 'Summit!' : 'Winded', w ? `Top of the stands in ${t.toFixed(1)} s. A man eating a hot dog stands to applaud.` : 'Halfway up, you bargain with the stairs. The stairs say no.'); })], ['No', null, 1]]); };
  A.gate = () => { const open = !gateSolid.open; setGate(open); say(open ? 'The gate is open. Fan field day! Stay off the white lines.' : 'Gate closed.'); };
  function setGate(open) { gateSolid.open = open; gateSolid.x0 = open ? 1e9 : -3; gateSolid.x1 = open ? 1e9 : 3; gateG.position.y = open ? -1.3 : 0; }
  A.toss = () => {
    if (!inField()) return say('You need to be on the field for that. Open the gate on the north wall.');
    let n = 0, catches = 0, spiral = 0;
    const next = () => {
      if (n >= 5) { did('toss'); fx({ hype: catches * 4, charm: catches >= 4 ? 4 : 0, stam: -10 }); return ok('Arm day', `${catches} of 5 caught${spiral ? ', ' + spiral + ' perfect spiral' + (spiral > 1 ? 's' : '') : ''}. ${catches >= 4 ? 'The scouts are looking. (There are no scouts.)' : catches ? 'Not bad for a runner.' : 'Your receiver has stopped caring.'}`); }
      const D = pick([12, 20, 28, 34]), rec = new THREE.Vector3(player.x + D, 0, (Math.random() - 0.5) * 6);
      rec.x = clamp(rec.x, -30, 30); const need = (rec.x - player.x - 6) / 36;
      throwMeter(`Throw ${n + 1} of 5   (receiver ${Math.round(rec.x - player.x)} yd away)`, (aim, p) => {
        n++; const land = new THREE.Vector3(player.x + 6 + p * 36, 0, aim * 10), err = Math.hypot(land.x - rec.x, land.z - rec.z);
        flight(new THREE.Vector3(player.x, 1.8, player.z), land, 1100, 4 + p * 5, () => { if (err < 4) { catches++; if (err < 1.8) spiral++; say(err < 1.8 ? '🌀 Perfect spiral! Caught in stride.' : 'Caught! Not pretty, but caught.'); } else say(land.x < rec.x ? 'Short! It dies on the turf.' : land.x > rec.x + 4 ? 'Way long. Oof.' : 'Wide of the receiver.'); setTimeout(next, 700); });
      });
    };
    next();
  };
  A.fieldgoal = () => {
    if (!inField()) return say('Open the gate on the north wall and get on the field first.');
    let n = 0, made = 0;
    const next = () => {
      if (n >= 3) { did('fieldgoal'); fx({ hype: made * 7, charm: made >= 2 ? 3 : 0 }); return ok('Kicker', `${made} of 3 through the uprights. ${made === 3 ? 'The crowd goes insane. They are not even here yet.' : made ? 'A solid night at the office.' : 'You have never kicked a ball in your life, have you?'}`); }
      throwMeter(`Kick ${n + 1} of 3`, (aim, p) => {
        n++; const good = Math.abs(aim) < 0.3 && p > 0.45 && p < 0.82; const to = new THREE.Vector3(36, good ? 5 : 2, good ? aim * 4 : aim * 14 + (aim > 0 ? 3 : -3));
        flight(new THREE.Vector3(player.x, 0.5, player.z), to, 1500, good ? 6 : 4, () => { if (good) { made++; fx({ hype: 3 }); say('🥅 IT IS GOOD!'); } else say(Math.abs(aim) >= 0.3 ? 'Wide!' : p <= 0.45 ? 'Short! It barely clears Romeo.' : 'Way over the stands!'); setTimeout(next, 600); });
      });
    };
    next();
  };
  A.dash = () => {
    if (!inField()) return say('The 40-yard dash is on the field. Open the north gate.');
    if (player.x > -28) return say('Line up on the left goal line to start.');
    uiOpen = true; hud.big.hidden = false; let c = 3; hud.big.textContent = 'ON YOUR MARK'; busy = true;
    const iv = setInterval(() => { if (c > 0) { hud.big.textContent = c--; } else { clearInterval(iv); hud.big.textContent = 'GO!'; dash = { t0: performance.now(), x0: player.x }; busy = false; uiOpen = false; setTimeout(() => { if (dash) hud.big.hidden = true; }, 600); } }, 700);
  };
  A.lap = () => { if (lap) return say('Already running a lap! Go go go!'); lap = { t0: performance.now(), i: 0, pts: [[57, -33], [57, 33], [-57, 33], [-57, -33]] }; say('Lap started! Four corners. Sprint with RUN.'); };
  A.fire = () => { };

  function setShirt(c) { romeo.userData.shirt.color.setHex(c); }
  function inField() { return Math.abs(player.x) < 38 && Math.abs(player.z) < 18; }
  function eject() {
    S.ejects++; did('ejected'); const lost = Math.min(S.money, 20); S.money -= lost; S.buzz = 0; S.charm = clamp(S.charm - 5, 0, 100); player.set(0, 0, -30); busy = false; dash = null; lap = null; sitting = false;
    ok('Out you go!', 'Security walks you to the gate. "Sir, you are done with the beer." They fine you ' + money(lost) + ' and let you back in after a glass of water. Buzz reset.'); paintHud();
  }

  /* flirting ---------------------------------------------------- */
  const LINES = [
    ['smooth', 'I would say you are the MVP, but I have not seen you play. Yet.'], ['smooth', 'I am Romeo. Yes, that is real. No, I do not have a balcony.'], ['smooth', 'Is that the scoreboard, or is that your smile lighting up the stadium?'],
    ['funny', 'I came alone and the only thing I have scored today is nachos.'], ['funny', 'Rate my chances: a 10, or a field goal?'], ['funny', 'I am here by myself. Statistically, you are my entire fan section.'],
    ['sporty', 'I run 5Ks for fun. Want to race to the pretzel stand?'], ['sporty', 'I can run the 40 in under six seconds. I will not prove it right now.'], ['sporty', 'Best view in the building is from the stairs. I will take you. Fast.'],
    ['sweet', 'You have great energy. Mind if I borrow some for the fourth quarter?'], ['sweet', 'I do not know who is winning, but I am pretty sure I just got lucky.'], ['sweet', 'Can I buy you a pretzel? No strings. Well, pretzel strings.'],
  ];
  function flirt(n) {
    if (n.got) return ok(n.name, `${n.name} smiles. "You already have my number, Romeo. Go enjoy the game."`);
    if (n.annoyed >= 2) { S.warn++; fx({ charm: -3 }); return ok(n.name, `${n.name} turns her back. A guard in a yellow vest looks your way. Message received: leave her alone.` + (S.warn >= 3 ? ' A third look from security. They escort you around the block.' : '')); }
    const opts = []; for (const s of ['smooth', 'funny', 'sporty', 'sweet'].sort(() => Math.random() - 0.5).slice(0, 3)) opts.push(pick(LINES.filter(l => l[0] === s)));
    card(`💬 ${esc(n.name)}`, `<p class="rmSay">${esc(n.name)} looks up from her pretzel. Your move, Romeo.</p>`, [...opts.map(l => [esc(l[1]), () => result(n, l[0]), 0]), ['Walk away', null, 1]], true);
  }
  function result(n, style) {
    did('flirt'); S.flirted++; n.shot = true;
    const score = 22 + (style === n.like ? 26 : 0) + S.charm * 0.35 + Math.random() * 38 - Math.max(0, S.buzz - 45) * 0.7 + (S.burn > 70 ? -8 : 0) + (S.hat ? 3 : 0);
    if (score >= 74) { n.got = true; S.numbers.push(n.name); did('number'); fx({ charm: 8, hype: 10 }); card(`💬 ${esc(n.name)}`, `<p class="rmSay">${esc(n.name)} laughs and types her number into your phone. "Do not make me regret this. Also, nice head."</p><p>📱 Number acquired!</p>`, [['Yes!', null]]); }
    else if (score >= 50) { fx({ charm: 3, hype: 3 }); card(`💬 ${esc(n.name)}`, `<p class="rmSay">${esc(n.name)} laughs. "Okay, that was cute. But I am here with my friends. Enjoy the game!"</p>`, [['Fair enough', null]]); }
    else { n.annoyed++; fx({ charm: -2 }); card(`💬 ${esc(n.name)}`, `<p class="rmSay">${esc(pick([`${n.name} gives a polite smile and looks at her phone.`, `${n.name}: "Not interested, thanks." She means it.`, `${n.name} raises an eyebrow. "Bold. No."`]))}</p><p>No means no. Be cool and move on.</p>`, [['Understood', null]]); }
  }
  function highfive(n) { if (n.hf) return say('You already high-fived that guy. He is still smiling.'); n.hf = true; did('highfive'); fx({ hype: 4, charm: 1 }); say(pick(['A stranger high-fives you. A bond for life.', '"HEY! BALD GUY! GREAT HEAD!" You take it as a compliment.', 'He high-fives, then asks if you saw the play. You did not.'])); }

  /* events -------------------------------------------------------- */
  function banner(text, btn, ms, onPress, onTimeout) {
    hud.event.hidden = false; hud.event.innerHTML = `<b>${text}</b><button class="btn" id="evBtn">${btn}</button><span class="rmBar"><i id="evBar"></i></span>`;
    const t0 = performance.now(); let done = false;
    const finish = (pressed) => { if (done) return; done = true; hud.event.hidden = true; eventState = null; if (pressed) onPress(performance.now() - t0); else if (onTimeout) onTimeout(); };
    hud.event.querySelector('#evBtn').onpointerdown = e => { e.preventDefault(); e.stopPropagation(); finish(true); };
    eventState = { cancel: () => finish(false) };
    (function bar() { if (done) return; const el = performance.now() - t0; hud.event.querySelector('#evBar').style.width = clamp(1 - el / ms) * 100 + '%'; if (el >= ms) finish(false); else requestAnimationFrame(bar); })();
  }
  const EVENTS = ['wave', 'kisscam', 'dancecam', 'tshirt', 'td'];
  function fireEvent(kind) {
    if (eventState || uiOpen || S.ended) return false;
    if (kind === 'wave') { waveT = 0; drawBoard('THE WAVE!'); banner('🌊 THE WAVE IS COMING!', '🙌 STAND UP!', 6000, ms => { const good = ms > 2500 && ms < 4600; did('wave'); fx({ hype: good ? 14 : 5 }); say(good ? 'Perfect timing! You started a chain reaction.' : ms < 2500 ? 'Too early. You stand alone. Again.' : 'Too late. The wave goes without you.'); }); }
    else if (kind === 'kisscam') { drawBoard('💋 KISS CAM'); banner('💋 THE KISS CAM FOUND YOU!', 'SMOOCH', 6000, () => { did('kisscam'); card('Kiss Cam', '<p>Forty thousand fans look at you. You are alone. What do you do?</p>', [['Kiss your bicep', () => { fx({ hype: 14, charm: 4 }); say('The crowd ROARS. The bicep kisses back.'); }], ['Kiss your hat', () => { fx({ hype: 8 }); say('Wholesome. Slightly sad. Applause.'); }], ['Cover your face', () => { fx({ hype: 4 }); say('The screen says "AWWWW." You wish for the earth to swallow you.'); }]]); }, () => { did('kisscam'); fx({ hype: 4 }); say('The camera moves on. You are spared.'); }); }
    else if (kind === 'dancecam') { drawBoard('🕺 DANCE CAM'); banner('🕺 DANCE CAM! YOU ARE ON THE SCREEN!', 'DANCE!', 6000, () => tapGame('DANCE CAM', 16, 5, w => { did('dancecam'); fx({ hype: w ? 16 : 5, charm: w ? 4 : 1 }); say(w ? 'You MOVE. The jumbotron operator loses control of the camera.' : 'You do "the lawnmower". It is... a choice.'); })); }
    else if (kind === 'tshirt') {
      const a = Math.random() * 6.28, d = 8 + Math.random() * 10; let x = clamp(player.x + Math.cos(a) * d, -58, 58), z = clamp(player.z + Math.sin(a) * d, -34, 34);
      if (Math.abs(x) < 42 && Math.abs(z) < 22) { x = (x < 0 ? -1 : 1) * 46; }
      shirtPick = { x, z, t: 0 }; const s = emojiSprite('👕', 1.5); s.position.set(x, 1.3, z); scene.add(s); shirtPick.s = s; say('👕 T-SHIRT CANNON! Run to the shirt in 18 seconds!', 4200);
    }
    else if (kind === 'td') { const home = Math.random() < 0.55; if (home) S.home += 7; else S.away += 7; drawBoard(home ? 'TOUCHDOWN! HOME!' : 'TOUCHDOWN AWAY'); say(home ? '🏈 TOUCHDOWN HOME! The place erupts!' : '🏈 Touchdown for the visitors. Boooo.'); fx({ hype: home ? 6 : 1 }); bursts.push(...fireBurst(0, 14, home ? -50 : 50, home ? 0x2a46b8 : 0xd62a2a, 60)); }
    return true;
  }
  function fireBurst(x, y, z, color, n) { const out = []; const c = new THREE.Color(color); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, b = Math.acos(2 * Math.random() - 1), sp = 4 + Math.random() * 7; out.push({ p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(Math.sin(b) * Math.cos(a) * sp, Math.cos(b) * sp, Math.sin(b) * Math.sin(a) * sp), life: 1.4 + Math.random() * 0.8, c: c.clone().offsetHSL(Math.random() * 0.1, 0, 0) }); } return out; }
  function endGame() {
    if (S.ended) return; S.ended = true; did('fireworks'); drawBoard('FINAL: ' + S.home + ' - ' + S.away);
    for (let i = 0; i < 9; i++) setTimeout(() => { if (running) bursts.push(...fireBurst((Math.random() - 0.5) * 70, 18 + Math.random() * 14, (Math.random() - 0.5) * 30, pick([0xff4a4a, 0x4aa0ff, 0xffd24a, 0x6aff8a, 0xff6aff]), 60)); }, i * 500);
    const win = S.raffle && Math.random() < 0.18, prize = win ? 150 + ((Math.random() * 200) | 0) : 0; if (win) S.money += prize;
    setTimeout(() => { if (!running) return; const n = S.done.size, title = n >= 36 ? 'STADIUM LEGEND' : n >= 28 ? 'Certified Game-Day Pro' : n >= 18 ? 'Pretty Good Fan' : n >= 10 ? 'Rookie Season' : 'Just Here for the Pretzel';
      card('🏟️ FINAL WHISTLE', `<p class="rmTitle">${title}</p><p><b>${n}/${NTHINGS}</b> things done · Final ${S.home}–${S.away}</p><p>Numbers collected: <b>${S.numbers.length}</b>${S.numbers.length ? ' (' + S.numbers.join(', ') + ')' : ''} · Beers: <b>${S.beers}</b> · Money left: <b>${money(S.money)}</b></p>${S.raffle ? `<p>${win ? '🎟️ Your raffle ticket WON ' + money(prize) + '!' : '🎟️ The raffle goes to someone else. Next year.'}</p>` : ''}${(() => { const b = bests(); return (b.dash ? `<p>Best 40: <b>${b.dash.toFixed(2)} s</b></p>` : '') + (b.lap ? `<p>Best lap: <b>${b.lap.toFixed(1)} s</b></p>` : ''); })()}`, [['Keep roaming', null], ['Play again', () => reset()], ['Menu', () => { stop(); onExit(); }, 1]], true); }, 3800);
  }
  function showThings() { card('✅ Things to do', `<ul class="rmThings">${Object.entries(THINGS).map(([k, v]) => `<li class="${S.done.has(k) ? 'y' : ''}">${S.done.has(k) ? '✅' : '⬜'} ${v}</li>`).join('')}</ul>`, [['Close', null]], true); }

  /* ---------- the loop ---------- */
  function reset() {
    S = fresh(); player.set(-20, 0, -33); yaw = 0; sitting = false; dash = null; lap = null; busy = false; nextEvent = 20; T = 0; bursts = []; if (shirtPick) { scene.remove(shirtPick.s); shirtPick = null; }
    if (gateSolid) setGate(false); setShirt(0x2a46b8); npcs.forEach(n => { n.got = false; n.shot = false; n.annoyed = 0; n.hf = false; }); closeCard(); hud.event.hidden = true; eventState = null; hud.big.hidden = true; drawBoard(pick(BOARD_NOTES)); paintHud();
    say('Romeo has arrived. Alone. Ready. Explore the stadium: there is a lot to do.', 5000);
  }
  function resolve(p, r = 0.4) {
    const hit = b => { const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d < r) { if (d > 1e-5) { p.x = cx + dx / d * r; p.z = cz + dz / d * r; } else p.x += r; } };
    for (let k = 0; k < 3; k++) for (const s of solids) hit(s);
    p.x = clamp(p.x, -66, 66); p.z = clamp(p.z, -43, 43);
  }
  function findNear() {
    let best = null, bd = 1e9;
    if (!sitting) {
      for (const s of stations) { const d = Math.hypot(player.x - s.x, player.z - s.z); if (d < s.r && d < bd) { bd = d; best = { type: 'st', s, label: `${s.emoji} ${s.name}` }; } }
      for (const n of npcs) if ((n.kind === 'girl' || n.kind === 'guy') && !n.talking) { const d = Math.hypot(player.x - n.g.position.x, player.z - n.g.position.z); if (d < 2.3 && d < bd) { bd = d; best = { type: 'npc', n, label: n.kind === 'girl' ? `💬 Talk to ${n.name}` : '🖐️ High-five' }; } }
    }
    return best;
  }
  function act() {
    if (uiOpen || S.ended && false) return;
    if (sitting) { sitting = false; say('You stand up. Recharged.'); fx({ stam: 30 }); return; }
    if (!near) return;
    if (near.type === 'st') { const f = A[near.s.id]; if (f) f(); } else if (near.n.kind === 'girl') { const n = near.n; n.talking = true; const before = uiOpen; flirt(n); setTimeout(function w() { if (uiOpen) setTimeout(w, 400); else n.talking = false; }, 400); } else highfive(near.n);
  }
  function frame(now) {
    raf = requestAnimationFrame(frame); if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; T += dt;
    // input
    let ix = moveX, iz = moveZ; const kx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0), kz = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
    if (kx || kz) { ix = kx; iz = kz; }
    const mag = Math.min(1, Math.hypot(ix, iz)), wantRun = runHeld || keys.has('shift'), freeRun = !!dash;
    const canRun = wantRun && (S.stam > 2 || freeRun) && mag > 0.05, speed = (canRun ? 7.6 : 3.2) * (stickId !== null ? Math.max(0.4, mag) : 1) * (S.buzz > 80 ? 0.85 : 1);
    if (sitting || busy || uiOpen && !dash) { ix = 0; iz = 0; }
    const fx_ = Math.sin(yaw), fz_ = Math.cos(yaw); let rx = iz * fx_ - ix * fz_, rz = iz * fz_ + ix * fx_;
    if (S.buzz > 35 && (rx || rz)) { const w = Math.sin(T * 2.1) * (S.buzz - 35) / 100 * 0.9, c = Math.cos(w), s = Math.sin(w); [rx, rz] = [rx * c - rz * s, rx * s + rz * c]; }
    let dist = 0;
    if ((rx || rz) && Math.hypot(ix, iz) > 0.05) {
      const l = Math.hypot(rx, rz), ox = player.x, oz = player.z; player.x += rx / l * speed * dt; player.z += rz / l * speed * dt; resolve(player); dist = Math.hypot(player.x - ox, player.z - oz);
      let da = Math.atan2(rx, rz) - faceYaw; da = Math.atan2(Math.sin(da), Math.cos(da)); faceYaw += da * Math.min(1, dt * 12);
      if (canRun && !freeRun) S.stam = Math.max(0, S.stam - 16 * dt); else if (!canRun) S.stam = Math.min(100, S.stam + 8 * dt);
    } else S.stam = Math.min(100, S.stam + 22 * dt);
    moving += ((dist > 0.0005 ? 1 : 0) - moving) * Math.min(1, dt * 9); walkPhase += dist * (speed > 5 ? 2.0 : 3.1);
    // Romeo
    romeo.position.set(player.x, 0, player.z); romeo.rotation.y = faceYaw;
    if (sitting) { romeo.position.y = -0.38; romeo.userData.legs.forEach(l => { l.rotation.x = -1.45; }); romeo.userData.arms.forEach(a => { a.rotation.x = -0.4; }); S.seatT += dt; S.stam = Math.min(100, S.stam + 25 * dt); S.buzz = Math.max(0, S.buzz - 3 * dt); }
    else { swing(romeo, walkPhase, (speed > 5 ? 0.95 : 0.6) * moving); romeo.position.y = Math.abs(Math.cos(walkPhase)) * 0.05 * moving; }
    // world clock, stats
    if (!S.ended) {
      S.clock += dt; const q = Math.floor(S.clock / 80) + 1; if (q !== S.quarter) { S.quarter = q; if (q === 3) { drawBoard('HALFTIME SHOW!'); banner('🎺 HALFTIME SHOW!', '🎶 WATCH', 8000, () => { did('halftime'); fx({ hype: 10 }); say('A marching band spells a giant "ROMEO" on the field. (It spells "HOME". You hear "ROMEO".)'); }); } if (q > 4) endGame(); paintHud(); }
      S.buzz = Math.max(0, S.buzz - 0.9 * dt); S.hype = Math.max(0, S.hype - 0.25 * dt);
      const sun = S.hat || S.screen || sitting ? 0 : (S.quarter < 4 ? 0.9 : 0.3); S.burn = clamp(S.burn + sun * dt * 0.7); if (S.burn >= 100 && !S.done.has('sunburn')) { did('sunburn'); fx({ charm: -3 }); say('Your head is a stop sign. Passing fans warn each other.'); } paintHud();
      nextEvent -= dt; if (nextEvent <= 0 && !uiOpen && !eventState && !busy) { const k = pick(EVENTS); if (fireEvent(k)) nextEvent = 22 + Math.random() * 18; else nextEvent = 4; }
      if (!eventState && !uiOpen && Math.random() < dt * 0.04) fireEvent('td');
      boardTick -= dt; if (boardTick <= 0) { boardTick = 1; if (!eventState && waveT < 0) drawBoard(S.clock % 24 < 1 ? pick(BOARD_NOTES) : null); }
    }
    // dash & lap
    if (dash) { if (player.x >= dash.x0 + 40 - 0.01 || !inField()) { const t = (performance.now() - dash.t0) / 1000, x0 = dash.x0; dash = null; hud.big.hidden = true; if (player.x >= x0 + 40 - 0.5) { did('dash'); const nb = saveBest('dash', t); fx({ stam: -10, hype: t < 6 ? 12 : 6, charm: t < 5.8 ? 4 : 0 }); ok('40-yard dash', `<b>${t.toFixed(2)} s</b>. ${t < 5.4 ? 'Absolutely flying. Scouts in the stands put down their hot dogs.' : t < 6.2 ? 'Quick! A real runner\'s time.' : 'Not bad for a guy with a beer.'}${nb ? ' New personal best!' : ''}`); } } else hud.big.hidden = false, hud.big.textContent = ((performance.now() - dash.t0) / 1000).toFixed(2) + ' s'; }
    if (lap) { const [cx, cz] = lap.pts[lap.i]; if (Math.hypot(player.x - cx, player.z - cz) < 5) { lap.i++; say(lap.i < 4 ? `Checkpoint ${lap.i}/4` : '', 900); if (lap.i >= 4) { const t = (performance.now() - lap.t0) / 1000; lap = null; did('lap'); const nb = saveBest('lap', t); fx({ stam: -40, hype: 12, charm: 3, buzz: -8 }); ok('Concourse lap', `<b>${t.toFixed(1)} s</b> around the whole stadium. ${t < 40 ? 'Security thinks you stole something.' : 'Solid pace. You even dodged a stroller.'}${nb ? ' New best lap!' : ''}`); } } }
    if (shirtPick) { shirtPick.t += dt; shirtPick.s.position.y = 1.3 + Math.sin(T * 4) * 0.25; if (Math.hypot(player.x - shirtPick.x, player.z - shirtPick.z) < 1.8) { scene.remove(shirtPick.s); shirtPick = null; did('tshirt'); fx({ hype: 10, charm: 2 }); say('Caught it! A free XXL shirt. It is a dress on you.'); } else if (shirtPick.t > 18) { scene.remove(shirtPick.s); shirtPick = null; say('A kid got the shirt. He looks very proud.'); } }
    // NPCs
    for (const n of npcs) {
      if (n.kind === 'girl' || n.kind === 'guy') {
        if (n.talking) { swing(n.g, 0, 0); const dx = player.x - n.g.position.x, dz = player.z - n.g.position.z; n.g.rotation.y = Math.atan2(dx, dz); continue; }
        n.wait -= dt; let mv = 0;
        if (n.wait <= 0) { const dx = n.tgt.x - n.g.position.x, dz = n.tgt.z - n.g.position.z, d = Math.hypot(dx, dz); if (d < 0.4) { n.wait = 2 + Math.random() * 5; n.tgt = { x: n.home.x + (Math.random() - 0.5) * 12, z: n.home.z + (Math.random() - 0.5) * 8 }; } else { const sp = 1.1; const ox = n.g.position.x, oz = n.g.position.z; n.g.position.x += dx / d * sp * dt; n.g.position.z += dz / d * sp * dt; resolve(n.g.position, 0.5); mv = Math.hypot(n.g.position.x - ox, n.g.position.z - oz); n.g.rotation.y = Math.atan2(dx, dz); } }
        n.ph += mv * 4.2; swing(n.g, n.ph, mv > 0 ? 0.45 : 0);
      } else if (n.kind === 'cheer') { n.ud.arms[0].rotation.z = 2.4 + Math.sin(T * 6 + n.ph) * 0.4; n.ud.arms[1].rotation.z = -2.4 - Math.sin(T * 6 + n.ph) * 0.4; n.g.position.y = Math.abs(Math.sin(T * 3 + n.ph)) * 0.3; }
      else if (n.kind === 'mascot') { n.g.position.y = Math.abs(Math.sin(T * 2.2)) * 0.18; n.g.rotation.z = Math.sin(T * 2.2) * 0.07; }
      else if (n.kind === 'dog') n.g.rotation.z = Math.sin(T * 5) * 0.03;
    }
    // crowd (and the wave)
    if (waveT >= 0) { waveT += dt; if (waveT > 8) waveT = -1; }
    const cm = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), ps = new THREE.Vector3(), eu = new THREE.Euler();
    const cheer = 0.04 + S.hype / 100 * 0.35;
    for (let i = 0; i < crowd.n; i++) {
      const b = crowdBase[i]; let up = Math.abs(Math.sin(T * 2.4 + b.ph)) * cheer;
      if (waveT >= 0) { const a = (Math.atan2(b.z, b.x) + Math.PI) / (Math.PI * 2), d = ((waveT / 8) * 1.2 - a + 3) % 1; if (d < 0.12) up += Math.sin(d / 0.12 * Math.PI) * 1.2; }
      eu.set(0, b.ang + Math.PI, 0); q.setFromEuler(eu); ps.set(b.x, b.y + 0.55 + up, b.z); cm.compose(ps, q, sc); crowd.body.setMatrixAt(i, cm); ps.y += 0.7; cm.compose(ps, q, sc); crowd.head.setMatrixAt(i, cm);
    }
    crowd.body.instanceMatrix.needsUpdate = true; crowd.head.instanceMatrix.needsUpdate = true;
    // bobbing markers
    for (const s of sprites) s.position.y += Math.sin(T * 2 + s.userData.bob) * 0.003;
    for (const s of stations) if (s.ring) s.ring.material.opacity = 0.5 + Math.sin(T * 3) * 0.3;
    // ball & fireworks
    if (ballAnim) { ballAnim.t += dt * 1000; const k = clamp(ballAnim.t / ballAnim.ms), p = ballAnim.from.clone().lerp(ballAnim.to, k); p.y = lerp(ballAnim.from.y, ballAnim.to.y, k) + Math.sin(k * Math.PI) * ballAnim.peak; ball.position.copy(p); ball.rotation.z = k * 12; if (k >= 1) { const d = ballAnim.done; ballAnim = null; ball.visible = false; d(); } }
    const pos = fwPts.geometry.attributes.position.array, col = fwPts.geometry.attributes.color.array; let pi = 0;
    bursts = bursts.filter(b => b.life > 0);
    for (const b of bursts) { b.life -= dt; b.v.y -= 6 * dt; b.p.addScaledVector(b.v, dt); if (pi < 900) { pos[pi * 3] = b.p.x; pos[pi * 3 + 1] = b.p.y; pos[pi * 3 + 2] = b.p.z; const f = clamp(b.life); col[pi * 3] = b.c.r * f; col[pi * 3 + 1] = b.c.g * f; col[pi * 3 + 2] = b.c.b * f; pi++; } }
    for (let i = pi; i < 900; i++) { pos[i * 3 + 1] = -100; }
    fwPts.geometry.attributes.position.needsUpdate = true; fwPts.geometry.attributes.color.needsUpdate = true;
    // sky: day -> golden -> dusk, lamps glow
    const dk = clamp((S.clock - 60) / 240); const day = new THREE.Color(0x86c4f0).lerp(new THREE.Color(0xf0a868), clamp(dk * 1.6)).lerp(new THREE.Color(0x1d2048), clamp(dk * 1.6 - 0.6));
    scene.background.copy(day); scene.fog.color.copy(day); sky.hemi.intensity = lerp(0.85, 0.5, dk); sky.sun.intensity = lerp(0.95, 0.3, dk); lamps.forEach(l => l.material.emissive.setRGB(lerp(0.27, 1, dk), lerp(0.27, 0.95, dk), lerp(0.13, 0.7, dk)));
    // camera
    let ty = sitting ? 1.0 : 1.6, tx = player.x, tz = player.z, cd = camDist;
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    camera.position.set(tx - Math.sin(yaw) * cp * cd, ty + sp * cd + 0.3, tz - Math.cos(yaw) * cp * cd); camera.lookAt(tx, ty, tz);
    // prompt
    near = busy || uiOpen ? null : findNear(); hud.act.textContent = sitting ? '💺 Stand up' : near ? near.label : '';
    hud.act.classList.toggle('on', !!near || sitting); hud.act.disabled = !(near || sitting);
    hud.sit && 0; renderer.render(scene, camera);
  }

  /* ---------- UI ---------- */
  function setupUI() {
    root = document.createElement('div'); root.id = 'romeo'; root.hidden = true;
    root.innerHTML = `<canvas id="rmCanvas"></canvas>
      <div class="rmTop"><button class="btn ghost sm" id="rmBack">◀ Menu</button><div class="rmStats">
        <div><small>CASH</small><b id="rmMoney">$120</b></div><div><small>THINGS</small><b id="rmThings">0/${NTHINGS}</b></div><div><small id="rmQ">Q1</small><b></b></div></div><button class="btn ghost sm" id="rmList">✅</button></div>
      <div class="rmBars"><span>🍺<i><b id="rmBuzz"></b></i></span><span>❤️<i><b id="rmCharm"></b></i></span><span>🔥<i><b id="rmHype"></b></i></span><span>🌞<i><b id="rmBurn"></b></i></span><span>⚡<i><b id="rmStam"></b></i></span></div>
      <div id="rmMsg" class="rmMsg"></div><div id="rmBig" class="rmBig" hidden></div><div id="rmEvent" class="rmEvent" hidden></div>
      <div class="rmSide"><button class="btn ghost sm" id="rmChant">📣</button><button class="btn ghost sm" id="rmPhone">📱</button></div>
      <div id="rmStick" class="rmStick"><i></i></div>
      <div class="rmPads"><button id="rmRun" class="rmPad">🏃<small>RUN</small></button><button id="rmAct" class="rmAct" disabled>—</button></div>
      <div id="rmCard" class="rmCard" hidden></div>`;
    document.body.appendChild(root); canvas = root.querySelector('#rmCanvas');
    const q = s => root.querySelector(s);
    hud = { money: q('#rmMoney'), things: q('#rmThings'), q: q('#rmQ'), buzz: q('#rmBuzz'), charm: q('#rmCharm'), hype: q('#rmHype'), burn: q('#rmBurn'), stam: q('#rmStam'), msg: q('#rmMsg'), big: q('#rmBig'), event: q('#rmEvent'), act: q('#rmAct'), card: q('#rmCard'), stick: q('#rmStick') };
    q('#rmBack').onclick = () => { stop(); onExit(); };
    q('#rmList').onclick = () => { if (!uiOpen) showThings(); };
    q('#rmChant').onclick = () => { if (uiOpen) return; if (chantCd > performance.now()) return say('Save your voice!'); chantCd = performance.now() + 8000; did('chant'); fx({ hype: 8 }); say(pick(['"DE-FENSE! DE-FENSE!" The row behind you joins in.', '"LET\'S GO HOME TEAM!" A kid starts clapping the beat.', 'You yell "GO!" A stranger yells "TEAM!" It works.'])); waveT = waveT < 0 && Math.random() < 0.15 ? 0 : waveT; };
    q('#rmPhone').onclick = () => { if (!uiOpen) phone(); };
    hud.act.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); act(); });
    const rb = q('#rmRun'); rb.addEventListener('pointerdown', e => { e.preventDefault(); runHeld = true; rb.classList.add('on'); }); const re = () => { runHeld = false; rb.classList.remove('on'); }; rb.addEventListener('pointerup', re); rb.addEventListener('pointercancel', re); rb.addEventListener('pointerleave', re);
    const st = hud.stick, knob = st.firstElementChild;
    const sm = e => { const r = st.getBoundingClientRect(); let dx = (e.clientX - r.left - r.width / 2) / (r.width / 2), dy = (e.clientY - r.top - r.height / 2) / (r.height / 2); const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; } moveX = dx; moveZ = -dy; knob.style.transform = `translate(${dx * 34}px,${dy * 34}px)`; };
    st.addEventListener('pointerdown', e => { e.preventDefault(); stickId = e.pointerId; st.setPointerCapture(e.pointerId); sm(e); });
    st.addEventListener('pointermove', e => { if (e.pointerId === stickId) sm(e); });
    const se = e => { if (e.pointerId === stickId) { stickId = null; moveX = 0; moveZ = 0; knob.style.transform = ''; } }; st.addEventListener('pointerup', se); st.addEventListener('pointercancel', se);
    canvas.addEventListener('pointerdown', e => { dragId = e.pointerId; dragLast = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (e.pointerId !== dragId) return; yaw -= (e.clientX - dragLast[0]) * 0.006; pitch = clamp(pitch + (e.clientY - dragLast[1]) * 0.004, 0.12, 1.2); dragLast = [e.clientX, e.clientY]; });
    const de = e => { if (e.pointerId === dragId) dragId = null; }; canvas.addEventListener('pointerup', de); canvas.addEventListener('pointercancel', de);
    canvas.addEventListener('wheel', e => { camDist = clamp(camDist + e.deltaY * 0.005, 3.5, 14); e.preventDefault(); }, { passive: false });
    window.addEventListener('keydown', e => { if (!running) return; const k = e.key.toLowerCase(); if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) { keys.add(k); e.preventDefault(); } else if ((k === 'e' || k === ' ' || k === 'enter') && !uiOpen) { e.preventDefault(); act(); } });
    window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
    window.addEventListener('resize', fit);
  }
  function fit() { if (!renderer) return; const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < 0.8 ? 68 : 56; camera.updateProjectionMatrix(); }
  function open() {
    if (!root) setupUI();
    root.hidden = false; document.body.classList.add('rmOn');
    if (!renderer) { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); camera = new THREE.PerspectiveCamera(56, 1, 0.1, 500); }
    S = fresh(); if (!built) { build(); built = true; }
    running = true; fit(); reset(); last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  }
  function stop() { running = false; cancelAnimationFrame(raf); clearTimeout(msgT); if (root) root.hidden = true; document.body.classList.remove('rmOn'); keys.clear(); moveX = moveZ = 0; }
  // exposed for tests only
  const _t = { act: id => { const f = A[id]; if (f) f(); }, fire: k => fireEvent(k), teleport: (x, z) => player.set(x, 0, z), gate: o => setGate(o), state: () => S, end: () => endGame(), ids: () => Object.keys(THINGS), npcs: () => npcs, flirt: n => flirt(n), highfive: n => highfive(n), stations: () => stations, closeCard };
  return { open, stop, _t };
}
