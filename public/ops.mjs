/* Pocket Ops: everything you see, hear and touch. The rules are in ops-sim.mjs.
   Online it talks to the server over a WebSocket; solo it runs the same match right here in the page. */
import * as THREE from 'three';
import { OPS } from './ops-sim.mjs';
export function createOps(env) {
  const { onExit, online } = env, { WEAPONS, MAPS, MODES, DIFF, TEAMS, BTN, H, EYE, clamp, wrap, dirOf } = OPS;
  const $ = s => root.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), touch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
  const lerp = (a, b, t) => a + (b - a) * t, fmt = n => Number(n).toLocaleString('en-US'), rand = (a, b) => a + Math.random() * (b - a);
  const KEY = 'ryoft-ops', TCOL = ['#58c7b5', '#f0a045'], LINE = "Oh gosh darn it, I'm down a pocket.";
  let cfg = { name: '', op: 0, sens: 1, auto: touch, talk: true, prox: true }; try { cfg = { ...cfg, ...JSON.parse(localStorage.getItem(KEY)) }; } catch (e) { /* first visit */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* private mode */ } };
  let root, renderer, scene, cam, raf = 0, running = false, screen = 'menu', last = 0;

  /* ---------- the cast: six original explorers. All of them have a pocket problem. ---------- */
  const CAST = [
    { name: 'Marlowe Quill', tag: 'Field botanist', skin: '#e0ac85', hair: '#6b3a1e', style: 'waves', hat: 'brim', shirt: '#7d8a55', scarf: '#c8553d' },
    { name: 'Imani Okafor', tag: 'Cave mapper', skin: '#7a4a2e', hair: '#1c1412', style: 'puff', hat: 'band', shirt: '#b5653a', scarf: '#f0c052' },
    { name: 'Sofía Reyes', tag: 'River pilot', skin: '#c98f64', hair: '#2a1a14', style: 'bun', hat: 'cap', shirt: '#4f6d7a', scarf: '#e8dcc0' },
    { name: 'Freya Holm', tag: 'Ice geologist', skin: '#f1cdb3', hair: '#d9b36a', style: 'bob', hat: 'brim', shirt: '#8a4b52', scarf: '#5a7d8c' },
    { name: 'Mei Tanaka', tag: 'Radio engineer', skin: '#e8bd97', hair: '#17151a', style: 'bob', hat: 'band', shirt: '#5d5a7e', scarf: '#d98a94' },
    { name: 'Rosalind Vance', tag: 'Retired tailor', skin: '#edc4a4', hair: '#b8b4b0', style: 'waves', hat: 'cap', shirt: '#6a6f4a', scarf: '#8c3b3b' },
  ];
  const KHAKI = '#c3a572', KHAKI2 = '#b59560', LEATHER = '#5b3a24';
  let pocketTex, castGeo = [], POCKETS = 0, charMat;
  // the texture on the smallest real pockets is itself a sheet of pockets, 8 by 8
  function makePocketTex() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const X = x * 24 + 3, Y = y * 24 + 3; g.fillStyle = (x + y) % 2 ? '#ece6da' : '#fdf9f0'; g.fillRect(X, Y, 20, 21); g.strokeStyle = '#8d7f66'; g.lineWidth = 1.6; g.strokeRect(X, Y, 20, 21); g.fillStyle = '#cfc4ae'; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + 20, Y); g.lineTo(X + 20, Y + 6); g.lineTo(X + 10, Y + 10); g.lineTo(X, Y + 6); g.fill(); g.stroke(); g.fillStyle = '#6d5a3c'; g.fillRect(X + 9, Y + 6, 2.5, 2.5); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;   // the right-hand strip stays white: plain skin and cloth sample from there
  }
  // collects triangles for one body part
  function Part() {
    const P = [], N = [], C = [], U = [], col = new THREE.Color();
    const add = (geo, m, color, uv) => { const g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(m || new THREE.Matrix4()); const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; col.set(color); for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(col.r, col.g, col.b); if (uv && u) U.push(u.getX(i) * 0.75, 0.25 + u.getY(i) * 0.75); else U.push(0.9, 0.5); } };
    return { add, n: 0, done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g; } };
  }
  const M = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
  const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
  // a pocket with a flap, wearing 4 pockets, each wearing 4 more, each printed with 64
  function pocket(part, m, w, h, color, depth) {
    const d = Math.min(w, h) * 0.28; part.n++;
    const face = new THREE.BoxGeometry(w, h, d); face.translate(0, 0, d / 2); part.add(face, m.clone(), color);
    const flap = new THREE.BoxGeometry(w * 1.08, h * 0.24, d * 0.35); flap.translate(0, h * 0.42, d * 1.08); part.add(flap, m.clone(), shade(color, 0.8));
    if (depth <= 0) return;
    for (let i = 0; i < 4; i++) {
      const mm = m.clone().multiply(M((i % 2 - 0.5) * w * 0.47, (i < 2 ? 0.1 : -0.3) * h, d)), cw = w * 0.4, ch = h * 0.32;
      if (depth > 1) pocket(part, mm, cw, ch, shade(color, i % 3 ? 1.08 : 0.92), depth - 1);
      else { const q = new THREE.PlaneGeometry(cw, ch); q.translate(0, 0, 0.002); part.add(q, mm, shade(color, 1.12), true); part.n += 65; }
    }
  }
  // wrap rows of pockets around a rounded limb
  function wrapPockets(part, rx, rz, rx2, rz2, y0, y1, rows, cols, color, depth, skip) {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const a = (c + (r % 2) * 0.5) / cols * Math.PI * 2; if (skip && skip(a, r)) continue; const k = (r + 0.5) / rows, y = lerp(y0, y1, k), ax = lerp(rx, rx2, k), az = lerp(rz, rz2, k), h = (y1 - y0) / rows * 0.86, w = Math.PI * (ax + az) / cols * 0.84;
      pocket(part, M(Math.sin(a) * ax, y, Math.cos(a) * az, 0, Math.atan2(Math.sin(a) / ax, Math.cos(a) / az)), w, Math.abs(h), (r + c) % 3 ? color : shade(color, 0.9), depth);
    }
  }
  const tube = (part, rx, rz, rx2, rz2, y0, y1, color, seg = 12) => { const g = new THREE.CylinderGeometry(1, 1, 1, seg, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5; p.setXYZ(i, p.getX(i) * lerp(rx, rx2, t), lerp(y0, y1, t), p.getZ(i) * lerp(rz, rz2, t)); } g.computeVertexNormals(); part.add(g, null, color); };
  const ball = (part, x, y, z, sx, sy, sz, color, s = 10) => { const g = new THREE.SphereGeometry(1, s, Math.max(6, s - 2)); g.scale(sx, sy, sz); part.add(g, M(x, y, z), color); };
  const bone = (part, a, b, r1, r2, color) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r2, r1, d.length(), 8, 1), m = new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), new THREE.Vector3(1, 1, 1)); part.add(g, m, color); return m; };
  function buildCast(c, D) {   // D: how deep the pockets go (2 up close, 0 far away)
    const out = {}; let n = 0; const fin = (k, p) => { out[k] = p.done(); n += p.n * (k === 'thigh' || k === 'shin' ? 2 : 1); };
    // body: shirt, pocket vest over it, shorts, and a backpack made of pockets. Origin is the hip.
    let p = Part(); tube(p, 0.17, 0.125, 0.135, 0.1, -0.06, 0.16, KHAKI); tube(p, 0.135, 0.1, 0.185, 0.125, 0.16, 0.42, c.shirt); tube(p, 0.185, 0.125, 0.11, 0.08, 0.42, 0.53, c.shirt); tube(p, 0.15, 0.115, 0.15, 0.115, 0.1, 0.14, LEATHER);
    wrapPockets(p, 0.175, 0.13, 0.15, 0.115, -0.05, 0.1, 1, 8, KHAKI, D); wrapPockets(p, 0.145, 0.11, 0.192, 0.132, 0.15, 0.45, 3, 10, KHAKI2, D, (a, r) => Math.cos(a) > 0.75);
    tube(p, 0.075, 0.075, 0.06, 0.06, 0.5, 0.56, c.scarf); tube(p, 0.05, 0.05, 0.05, 0.05, 0.52, 0.62, c.skin);
    const bx = new THREE.BoxGeometry(0.3, 0.36, 0.13); p.add(bx, M(0, 0.32, 0.2), LEATHER); for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) pocket(p, M((q - 1) * 0.098, 0.2 + r * 0.115, 0.265), 0.088, 0.1, r % 2 ? KHAKI : '#9b8a5c', D); for (const s of [-1, 1]) for (let r = 0; r < 3; r++) pocket(p, M(s * 0.15, 0.2 + r * 0.115, 0.2, 0, s * Math.PI / 2), 0.1, 0.1, KHAKI2, D);
    const roll = new THREE.CylinderGeometry(0.055, 0.055, 0.36, 10); p.add(roll, M(0, 0.55, 0.2, 0, 0, Math.PI / 2), c.scarf); fin('body', p);
    // head
    p = Part(); ball(p, 0, 0.12, 0, 0.098, 0.122, 0.108, c.skin, 14); ball(p, 0, 0.1, -0.107, 0.014, 0.018, 0.014, shade(c.skin, 0.94), 6);
    for (const s of [-1, 1]) { ball(p, s * 0.038, 0.135, -0.094, 0.018, 0.013, 0.01, '#fffaf2', 8); ball(p, s * 0.038, 0.135, -0.102, 0.0085, 0.01, 0.005, '#3b2a1e', 6); p.add(new THREE.BoxGeometry(0.036, 0.006, 0.01), M(s * 0.039, 0.163, -0.096, 0, 0, s * -0.12), shade(c.hair, 0.8)); ball(p, s * 0.098, 0.115, 0.005, 0.014, 0.026, 0.018, c.skin, 6); } ball(p, 0, 0.064, -0.093, 0.026, 0.0085, 0.01, '#b5524c', 8);
    ball(p, 0, 0.155, 0.018, 0.108, 0.11, 0.108, c.hair, 12);
    if (c.style === 'waves') { ball(p, 0, 0.04, 0.07, 0.1, 0.13, 0.055, c.hair); for (const s of [-1, 1]) ball(p, s * 0.085, 0.04, 0.035, 0.035, 0.12, 0.05, c.hair); } if (c.style === 'bob') { ball(p, 0, 0.09, 0.05, 0.112, 0.11, 0.075, c.hair); for (const s of [-1, 1]) ball(p, s * 0.09, 0.085, 0.005, 0.03, 0.09, 0.06, c.hair); } if (c.style === 'bun') ball(p, 0, 0.18, 0.13, 0.055, 0.055, 0.05, c.hair); if (c.style === 'puff') { ball(p, 0, 0.23, 0.07, 0.13, 0.11, 0.12, c.hair); }
    if (c.hat === 'brim') { tube(p, 0.2, 0.2, 0.205, 0.205, 0.193, 0.205, KHAKI, 18); tube(p, 0.118, 0.122, 0.095, 0.1, 0.2, 0.3, KHAKI, 14); tube(p, 0.121, 0.125, 0.119, 0.123, 0.203, 0.225, c.scarf, 14); wrapPockets(p, 0.118, 0.122, 0.1, 0.105, 0.225, 0.3, 1, 8, KHAKI2, D); }
    if (c.hat === 'cap') { tube(p, 0.116, 0.12, 0.1, 0.1, 0.18, 0.275, KHAKI, 14); p.add(new THREE.BoxGeometry(0.15, 0.012, 0.1), M(0, 0.187, -0.145, 0.12), KHAKI2); wrapPockets(p, 0.116, 0.12, 0.103, 0.104, 0.195, 0.27, 1, 8, KHAKI2, D); }
    if (c.hat === 'band') { tube(p, 0.112, 0.116, 0.112, 0.116, 0.178, 0.206, c.scarf, 14); wrapPockets(p, 0.112, 0.117, 0.112, 0.117, 0.172, 0.212, 1, 9, KHAKI, D); } fin('head', p);
    // both arms in a ready pose, origin between the shoulders
    p = Part(); for (const [s, el, hd] of [[1, [0.25, -0.2, -0.12], [0.1, -0.11, -0.3]], [-1, [-0.2, -0.17, -0.27], [0.04, -0.08, -0.52]]]) { bone(p, [s * 0.185, 0, 0], el, 0.05, 0.043, c.shirt); ball(p, s * 0.18, 0, 0, 0.062, 0.058, 0.06, c.shirt); bone(p, el, hd, 0.04, 0.03, c.skin); ball(p, ...hd, 0.036, 0.034, 0.042, LEATHER, 8); const mid = [0, 1, 2].map(i => ((i ? 0 : s * 0.185) + el[i]) / 2); pocket(p, M(mid[0] + s * 0.043, mid[1], mid[2], 0.4, s * Math.PI / 2), 0.075, 0.09, KHAKI, D); pocket(p, M(mid[0], mid[1], mid[2] + 0.046, 0.4, 0), 0.07, 0.08, KHAKI2, D); } fin('arms', p);
    // thigh in shorts, then bare knee; origin at the hip joint
    p = Part(); tube(p, 0.088, 0.09, 0.098, 0.105, -0.3, 0.03, KHAKI); tube(p, 0.056, 0.058, 0.07, 0.072, -0.46, -0.28, c.skin); wrapPockets(p, 0.09, 0.093, 0.1, 0.107, -0.3, 0.0, 3, 6, KHAKI, D); fin('thigh', p);
    p = Part(); tube(p, 0.04, 0.043, 0.056, 0.06, -0.24, 0.02, c.skin); tube(p, 0.054, 0.06, 0.062, 0.066, -0.42, -0.2, LEATHER); tube(p, 0.066, 0.07, 0.066, 0.07, -0.215, -0.185, c.scarf); p.add(new THREE.BoxGeometry(0.1, 0.075, 0.23), M(0, -0.43, -0.045), shade(LEATHER, 0.8)); wrapPockets(p, 0.056, 0.062, 0.063, 0.068, -0.39, -0.22, 1, 6, KHAKI2, D); fin('shin', p);
    out.count = n; return out;
  }
  function gunGeo(i) {
    const p = Part(), b = (x, y, z, w, h, d, c, rx = 0) => p.add(new THREE.BoxGeometry(w, h, d), M(x, y, z, rx), c), K = '#2b2e31', T = '#6d6a55';
    if (i === 0) { b(0, 0, -0.1, 0.045, 0.075, 0.36, K); b(0, 0.005, -0.38, 0.04, 0.05, 0.24, T); b(0, 0.01, -0.58, 0.016, 0.016, 0.18, K); b(0, -0.09, -0.16, 0.03, 0.14, 0.06, K, 0.25); b(0, -0.08, 0.03, 0.03, 0.1, 0.04, K, -0.3); b(0, -0.005, 0.16, 0.036, 0.08, 0.17, T); b(0, 0.06, -0.12, 0.025, 0.035, 0.1, K); pocket(p, M(0.024, 0, -0.36, 0, Math.PI / 2), 0.08, 0.05, KHAKI, 0); }
    if (i === 1) { b(0, 0, -0.1, 0.05, 0.07, 0.44, T); b(0, 0.015, -0.62, 0.018, 0.018, 0.66, K); b(0, 0.015, -0.96, 0.034, 0.034, 0.07, K); b(0, -0.02, 0.2, 0.045, 0.11, 0.22, T); b(0, -0.07, 0.04, 0.03, 0.09, 0.04, K, -0.3); const s = new THREE.CylinderGeometry(0.024, 0.024, 0.3, 10); p.add(s, M(0, 0.085, -0.1, Math.PI / 2), K); p.add(new THREE.CylinderGeometry(0.032, 0.028, 0.06, 10), M(0, 0.085, -0.27, Math.PI / 2), K); pocket(p, M(0.026, -0.02, 0.2, 0, Math.PI / 2), 0.12, 0.08, KHAKI, 0); }
    if (i === 2) { b(0, 0.01, -0.06, 0.03, 0.04, 0.2, K); b(0, -0.05, 0.01, 0.028, 0.1, 0.045, T, -0.2); b(0, -0.02, -0.08, 0.024, 0.02, 0.1, K); } return p.done();
  }
  let gunGeos = [], blobMat, blobGeo;
  function initCast() {
    pocketTex = makePocketTex(); charMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: pocketTex }); gunGeos = [0, 1, 2].map(gunGeo);
    castGeo = CAST.map(c => { const near = buildCast(c, 2), far = buildCast(c, 0); return { near, far }; }); const g = castGeo[0].near; POCKETS = g.count;
    blobMat = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.32, depthWrite: false }); blobGeo = new THREE.CircleGeometry(0.42, 16).rotateX(-Math.PI / 2);
  }
  function makeChar(op, team) {
    const g = new THREE.Group(), all = new THREE.Group(), hip = new THREE.Group(), G = castGeo[op], mk = k => { const m = new THREE.Mesh(G.near[k], charMat); m.userData.k = k; return m; }, parts = [];
    const add = (k, par, x, y, z) => { const m = mk(k); m.position.set(x, y, z); par.add(m); parts.push(m); return m; };
    g.add(all); all.add(hip); hip.position.y = 0.9; const body = add('body', hip, 0, 0, 0), head = add('head', body, 0, 0.56, 0), arms = add('arms', body, 0, 0.46, 0), tl = add('thigh', hip, -0.092, -0.03, 0), tr = add('thigh', hip, 0.092, -0.03, 0), sl = add('shin', tl, 0, -0.42, 0), sr = add('shin', tr, 0, -0.42, 0), gun = new THREE.Mesh(gunGeos[0], charMat); gun.position.set(0.085, -0.03, -0.3); arms.add(gun);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 12), new THREE.MeshBasicMaterial({ color: TCOL[team] })); band.position.set(-0.19, -0.05, -0.05); band.rotation.set(1.9, 0, 0); arms.add(band);
    const blob = new THREE.Mesh(blobGeo, blobMat); blob.position.y = 0.03; g.add(blob);
    const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95 })); flash.visible = false; flash.scale.set(0.8, 0.8, 1.8); flash.position.set(0, 0.01, -0.72); gun.add(flash);
    return { g, all, hip, body, head, arms, tl, tr, sl, sr, gun, band, blob, flash, parts, op, team, lod: 0, ph: Math.random() * 6, stk: 0, prn: 0, dead: 0, w: 0, fl: 0 };
  }
  function lod(ch, d) { const l = d > 26 ? 1 : 0; if (l === ch.lod) return; ch.lod = l; const G = l ? castGeo[ch.op].far : castGeo[ch.op].near; ch.parts.forEach(m => { m.geometry = G[m.userData.k]; }); }
  function pose(ch, s, dt, calmIdle) {   // s: { speed, dir, pitch, st, alive, rl, w }
    if (s.w !== ch.w) { ch.w = s.w; ch.gun.geometry = gunGeos[s.w]; ch.flash.position.z = [-0.72, -1.05, -0.24][s.w]; }
    ch.stk = lerp(ch.stk, s.st === 1 ? 1 : 0, Math.min(1, dt * 11)); ch.prn = lerp(ch.prn, s.st === 2 && s.alive ? 1 : 0, Math.min(1, dt * 9)); ch.dead = s.alive ? 0 : Math.min(1, ch.dead + dt * 2.6);
    const run = Math.min(1, s.speed / 4), k = ch.stk, pr = ch.prn; ch.ph += dt * (3 + s.speed * 2.1); const sw = Math.sin(ch.ph) * run * (0.75 - k * 0.35), back = s.dir < 0 ? -1 : 1;
    ch.tl.rotation.x = lerp(sw * back, 1.45, k * (1 - pr)); ch.tr.rotation.x = lerp(-sw * back, 0.35, k * (1 - pr)); ch.sl.rotation.x = -lerp(Math.max(0, -Math.cos(ch.ph)) * run * 1.1, 1.5, k * (1 - pr)); ch.sr.rotation.x = -lerp(Math.max(0, Math.cos(ch.ph)) * run * 1.1, 1.75, k * (1 - pr));
    ch.hip.position.y = lerp(0.9 + Math.abs(Math.sin(ch.ph)) * 0.035 * run, 0.46, k * (1 - pr)); ch.body.rotation.x = -0.1 * run * (1 - pr) - k * 0.18 * (1 - pr); ch.body.position.y = calmIdle ? Math.sin(ch.ph * 0.4) * 0.006 : 0;
    ch.all.rotation.x = -Math.PI / 2 * pr + Math.PI / 2 * ch.dead; ch.all.position.set(0, 0.16 * pr + 0.17 * ch.dead, 0.75 * pr - 0.4 * ch.dead);
    ch.arms.rotation.x = s.pitch * (1 - pr) + (Math.PI / 2 + s.pitch) * pr - ch.body.rotation.x + (s.rl ? -0.5 + Math.sin(ch.ph * 2.2) * 0.12 : 0) - ch.dead * 1.1; ch.head.rotation.x = s.pitch * 0.6 * (1 - pr) + 1.15 * pr - ch.body.rotation.x * 0.8;
    ch.fl -= dt; ch.flash.visible = ch.fl > 0; if (ch.flash.visible) ch.flash.rotation.z = Math.random() * 6; ch.blob.scale.setScalar(1 + pr * 0.6 + ch.dead * 0.6);
  }

  /* ---------- places ---------- */
  const SKY = {
    jungle: { bg: '#9fc4a4', fog: [26, 105], hemi: ['#d8efcf', '#3f4a26', 1.5], sun: ['#fff0c8', 2.1, [30, 46, 18]], ground: '#566a32', spots: ['#495c29', '#667b3d', '#7a6b3e'] },
    snow: { bg: '#8fa3bd', fog: [24, 110], hemi: ['#cfdcf2', '#66748c', 1.5], sun: ['#ffe3c2', 1.7, [-34, 30, 22]], ground: '#dfe7f0', spots: ['#cfd9e6', '#eef3f8', '#bccadb'] },
    desert: { bg: '#e8c99a', fog: [36, 130], hemi: ['#ffeccb', '#8a6a42', 1.35], sun: ['#fff1d2', 2.5, [26, 50, -24]], ground: '#cfa870', spots: ['#c39a62', '#d9b680', '#b98f5a'] },
  };
  const KIND = { ruin: ['#8b8f72', 'stone'], wood: ['#8a6238', 'plank'], crate: ['#a87c46', 'crate'], log: ['#6b4a2c', 'plank'], rock: ['#80847a', 'noise'], bag: ['#b39c6a', 'bags'], conc: ['#a7abb0', 'stone'], metal: ['#6f7f8a', 'ribs'], cont: ['#b0533b', 'ribs'], truck: ['#5f6d52', 'noise'], mud: ['#c79f6b', 'noise'], plat: ['#7d6a4a', 'plank'], lip: ['#b39c6a', 'bags'], edge: ['#5c6650', 'noise'] };
  const texCache = {};
  function tex(kind) {
    if (texCache[kind]) return texCache[kind]; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.13})`; g.fillRect(Math.random() * 128, Math.random() * 128, rand(1, 7), rand(1, 5)); }
    g.strokeStyle = 'rgba(0,0,0,.38)'; g.lineWidth = 2.5; const ln = (a, b, d, e) => { g.beginPath(); g.moveTo(a, b); g.lineTo(d, e); g.stroke(); };
    if (kind === 'stone') for (let y = 0; y < 4; y++) { ln(0, y * 32, 128, y * 32); for (let x = 0; x < 2; x++) ln(x * 64 + (y % 2) * 32, y * 32, x * 64 + (y % 2) * 32, y * 32 + 32); } if (kind === 'plank') for (let y = 0; y < 5; y++) ln(0, y * 25.6, 128, y * 25.6);
    if (kind === 'crate') { g.lineWidth = 9; g.strokeRect(5, 5, 118, 118); ln(8, 8, 120, 120); g.lineWidth = 2; for (let x = 1; x < 4; x++) ln(x * 32, 0, x * 32, 128); } if (kind === 'ribs') for (let x = 0; x < 8; x++) { g.fillStyle = 'rgba(0,0,0,.24)'; g.fillRect(x * 16, 0, 6, 128); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x * 16 + 7, 0, 3, 128); }
    if (kind === 'bags') for (let y = 0; y < 4; y++) for (let x = -1; x < 3; x++) { g.strokeStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.roundRect(x * 48 + (y % 2) * 24, y * 32 + 1, 46, 30, 12); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return texCache[kind] = t;
  }
  let world = null, worldI = -1, radarImg = null;
  function mergeGeo(list) { const P = [], N = [], U = [], C = []; for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; for (const [k, a] of [['position', P], ['normal', N], ['uv', U], ['color', C]]) { const at = g.attributes[k]; for (let i = 0; i < at.array.length; i++) a.push(at.array[i]); } g.dispose(); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); o.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return o; }
  function paint(g, hex, vary = 0) { const c = new THREE.Color(hex).multiplyScalar(1 + (Math.random() - 0.5) * vary), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
  // box with textures measured in metres, so a brick is the same size on every wall
  function wallBox(w, h, d, unit) { const g = new THREE.BoxGeometry(w, h, d), u = g.attributes.uv, s = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; for (let i = 0; i < 24; i++) { const f = s[i >> 2]; u.setXY(i, u.getX(i) * f[0] / unit, u.getY(i) * f[1] / unit); } return g; }
  function buildWorld(i) {
    if (world && worldI === i) return; if (world) { scene.remove(world); world.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } worldI = i; world = new THREE.Group(); scene.add(world);
    const map = MAPS[i], S = SKY[map.sky]; scene.background = new THREE.Color(S.bg); scene.fog = new THREE.Fog(S.bg, S.fog[0], S.fog[1]); world.add(new THREE.HemisphereLight(S.hemi[0], S.hemi[1], S.hemi[2])); const sun = new THREE.DirectionalLight(S.sun[0], S.sun[1]); sun.position.set(...S.sun[2]); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 46, bottom: -46, near: 1, far: 140 }); sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.06; world.add(sun);
    const gc = document.createElement('canvas'); gc.width = 1024; gc.height = 640; const g = gc.getContext('2d'); g.fillStyle = S.ground; g.fillRect(0, 0, 1024, 640); for (let n = 0; n < 5200; n++) { g.globalAlpha = rand(0.05, 0.4); g.fillStyle = S.spots[(Math.random() * 3) | 0]; const r = Math.random() < 0.04 ? rand(20, 60) : rand(1, 6); g.beginPath(); g.ellipse(Math.random() * 1024, Math.random() * 640, r, r * rand(0.4, 1), Math.random() * 3, 0, 7); g.fill(); } g.globalAlpha = 1;
    const gt = new THREE.CanvasTexture(gc); gt.colorSpace = THREE.SRGBColorSpace; gt.anisotropy = 4; const gr = new THREE.Mesh(new THREE.PlaneGeometry(OPS.MW + 60, OPS.MD + 60).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: gt })); gr.receiveShadow = true; world.add(gr);
    const by = {}, put = (kind, geo) => (by[kind] = by[kind] || []).push(geo);
    const leaves = [], trunks = [];
    map.solid.forEach((b, n) => {
      const w = b.x1 - b.x0, d = b.z1 - b.z0, h = b.h - b.y, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, y = b.y + h / 2, K = KIND[b.k];
      if (b.k === 'tree') { const t = new THREE.CylinderGeometry(0.34, 0.52, 8, 8); t.translate(x, 4, z); trunks.push(paint(t, '#5b4630', 0.3)); for (let q = 0; q < 4; q++) leaves.push([x + rand(-1.6, 1.6), rand(6, 8.6), z + rand(-1.6, 1.6), rand(1.7, 2.7)]); return; }
      let col = K[0]; if (b.k === 'cont') col = ['#a84f38', '#3d7280', '#b98a35', '#5f7a4a'][n % 4]; if (b.k === 'edge') col = { jungle: '#3f5228', snow: '#aebccd', desert: '#b98e5c' }[map.sky]; if (map.sky === 'snow' && b.k === 'rock') col = '#aeb8c4'; if (b.k === 'plat' && map.sky === 'snow') col = '#7c8894';
      if (b.k === 'rock') { const gg = new THREE.BoxGeometry(w, h, d, 3, 3, 3), p = gg.attributes.position; for (let q = 0; q < p.count; q++) { const X = p.getX(q), Y = p.getY(q), Z = p.getZ(q), j = v => (Math.sin(X * 12.9 + Y * 78.2 + Z * 37.7 + v * 5 + n) * 43758.5 % 1) * 0.32; const top = Y > h * 0.2 ? 0.86 : 1; p.setXYZ(q, X * top + j(1), Y + (Y > -h * 0.4 ? j(2) * 0.7 : 0), Z * top + j(3)); } const fl = gg.toNonIndexed(); fl.computeVertexNormals(); fl.translate(x, y, z); put('noise', paint(fl, col, 0.25)); return; }
      if (b.k === 'log') { const L = Math.max(w, d), t = new THREE.CylinderGeometry(h / 2, h / 2, L, 10); t.rotateZ(Math.PI / 2); if (d > w) t.rotateY(Math.PI / 2); t.translate(x, h / 2, z); put('plank', paint(t, col, 0.3)); return; }
      if (b.k === 'truck') { const lx = w > d, L = Math.max(w, d), Wd = Math.min(w, d), one = (a, l, hh, y0, c) => { const q = lx ? wallBox(l, hh, Wd * 0.94, 2) : wallBox(Wd * 0.94, hh, l, 2); q.translate(x + (lx ? a : 0), y0 + hh / 2, z + (lx ? 0 : a)); put('noise', paint(q, c, 0.1)); }; one(-L * 0.36, L * 0.28, h, 0.35 * 0, '#7a6a48'); one(L * 0.14, L * 0.72, h * 0.92, 0, col); return; }
      const q = wallBox(w, h, d, b.k === 'crate' ? 1.5 : b.k === 'bag' || b.k === 'lip' ? 1.6 : 3); q.translate(x, y, z); put(K[1], paint(q, col, 0.14));
    });
    map.ramps.forEach(r => { const s = new THREE.BufferGeometry(), c = (x, z) => [x, OPS.floorAt({ plats: [], ramps: [r] }, clamp(x, r.x0, r.x1), clamp(z, r.z0, r.z1)), z], A = c(r.x0, r.z0), B = c(r.x1, r.z0), C = c(r.x1, r.z1), D = c(r.x0, r.z1), o = v => [v[0], 0, v[2]], t = [], q = (a, b, e, f) => t.push(...a, ...e, ...b, ...a, ...f, ...e); q(A, B, C, D); q(o(A), o(B), B, A); q(o(B), o(C), C, B); q(o(C), o(D), D, C); q(o(D), o(A), A, D); s.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); const uv = []; for (let n = 0; n < t.length; n += 3) uv.push((t[n] + t[n + 1]) / 2.5, (t[n + 2] + t[n + 1]) / 2.5); s.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); s.computeVertexNormals(); (by.ramp = by.ramp || []).push(paint(s, map.sky === 'snow' ? '#7c8894' : '#8a7550', 0.1)); });
    for (const k in by) { const m = new THREE.Mesh(mergeGeo(by[k]), new THREE.MeshLambertMaterial({ map: tex(k === 'ramp' ? 'plank' : k), vertexColors: true, side: k === 'ramp' ? THREE.DoubleSide : THREE.FrontSide })); m.castShadow = m.receiveShadow = true; world.add(m); }
    if (trunks.length) { const m = new THREE.Mesh(mergeGeo(trunks), new THREE.MeshLambertMaterial({ vertexColors: true })); m.castShadow = true; world.add(m); }
    const deco = map.sky === 'jungle' ? 260 : map.sky === 'snow' ? 90 : 70; for (let n = 0; n < (map.sky === 'jungle' ? 90 : 0); n++) { const a = (n % 2 ? 1 : -1), lng = Math.random() < 0.6; leaves.push(lng ? [rand(-58, 58), rand(3, 9), a * rand(36, 42), rand(2.4, 4)] : [a * rand(58, 63), rand(3, 9), rand(-36, 36), rand(2.4, 4)]); }
    const inst = (geo, mat, list, f) => { const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(), c = new THREE.Color(); list.forEach((v, n) => { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); f(o, v, c); o.updateMatrix(); m.setMatrixAt(n, o.matrix); m.setColorAt(n, c); }); world.add(m); return m; };
    if (leaves.length) inst(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ flatShading: true }), leaves, (o, v, c) => { o.position.set(v[0], v[1], v[2]); o.scale.set(v[3], v[3] * 0.62, v[3]); o.rotation.y = v[0]; c.set(['#4c7030', '#5d8538', '#3d5e2a'][(Math.abs(v[0] * 7) | 0) % 3]); }).castShadow = true;
    const spots = []; for (let n = 0; n < deco * 3 && spots.length < deco; n++) { const x = rand(-54, 54), z = rand(-33, 33); if (!map.solid.some(b => x > b.x0 - 0.3 && x < b.x1 + 0.3 && z > b.z0 - 0.3 && z < b.z1 + 0.3) && OPS.floorAt(map, x, z) === 0) spots.push([x, z]); }
    const blade = new THREE.ConeGeometry(0.3, map.sky === 'jungle' ? 0.6 : 0.22, 5); blade.translate(0, map.sky === 'jungle' ? 0.26 : 0.08, 0); inst(blade, new THREE.MeshLambertMaterial({ flatShading: true }), spots, (o, v, c) => { o.position.set(v[0], 0, v[1]); o.rotation.y = v[0] * 9; o.scale.setScalar(rand(0.5, 1.2)); c.set({ jungle: ['#6f9440', '#54782f'], snow: ['#eef4fa', '#c4d1e0'], desert: ['#a98a58', '#8d9a55'] }[map.sky][Math.random() < 0.5 ? 0 : 1]); });
    renderer.shadowMap.needsUpdate = true;
    radarImg = document.createElement('canvas'); radarImg.width = OPS.MW * 4; radarImg.height = OPS.MD * 4; const rg = radarImg.getContext('2d'); rg.fillStyle = 'rgba(16,22,16,.78)'; rg.fillRect(0, 0, 9999, 9999); map.solid.forEach(b => { if (b.k === 'edge' || b.k === 'lip') return; rg.fillStyle = b.k === 'plat' ? '#6e7b58' : b.h > 1.5 ? '#b9b596' : '#77745c'; rg.fillRect((b.x0 + OPS.MW / 2) * 4, (b.z0 + OPS.MD / 2) * 4, (b.x1 - b.x0) * 4, (b.z1 - b.z0) * 4); }); map.ramps.forEach(b => { rg.fillStyle = '#56603f'; rg.fillRect((b.x0 + OPS.MW / 2) * 4, (b.z0 + OPS.MD / 2) * 4, (b.x1 - b.x0) * 4, (b.z1 - b.z0) * 4); });
  }

  /* ---------- sound: all synthesized ---------- */
  let ac = null, out = null, nbuf = null;
  const sndOn = () => { try { return !window.RYO || window.RYO.settings.sound; } catch (e) { return true; } };
  function audio() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createDynamicsCompressor(); out.connect(ac.destination); nbuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch (e) { ac = null; } } if (ac && ac.state === 'suspended') ac.resume().catch(() => {}); return ac; }
  function snd(f, dur, vol, type, slide, x, z, at = 0) {   // f: pitch, or a lowpass cutoff when type is 'noise'
    if (!ac || !sndOn() || ac.state !== 'running') return; let pan = 0; if (x != null) { const dx = x - cam.position.x, dz = z - cam.position.z, d = Math.hypot(dx, dz); vol /= 1 + d * 0.085; pan = clamp((dx * Math.cos(look.yaw) - dz * Math.sin(look.yaw)) / (d + 4), -0.8, 0.8); if (type === 'noise') f /= 1 + d * 0.03; } if (vol < 0.004) return;
    const t = ac.currentTime + at, g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); let s;
    if (type === 'noise') { s = ac.createBufferSource(); s.buffer = nbuf; const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.setValueAtTime(f, t); l.frequency.exponentialRampToValueAtTime(Math.max(80, f * 0.2), t + dur); s.connect(l); l.connect(g); s.start(t, Math.random() * 0.5, dur); } else { s = ac.createOscillator(); s.type = type; s.frequency.setValueAtTime(f, t); if (slide) s.frequency.exponentialRampToValueAtTime(Math.max(25, f + slide), t + dur); s.connect(g); s.start(t); s.stop(t + dur); }
    if (p) { p.pan.value = pan; g.connect(p); p.connect(out); } else g.connect(out);
  }
  const gunSound = (w, x, z) => { if (w === 1) { snd(5200, 0.7, 0.9, 'noise', 0, x, z); snd(120, 0.35, 0.7, 'sawtooth', -80, x, z); } else if (w === 2) { snd(4200, 0.16, 0.5, 'noise', 0, x, z); snd(240, 0.08, 0.3, 'square', -150, x, z); } else { snd(3800, 0.15, 0.55, 'noise', 0, x, z); snd(170, 0.09, 0.4, 'square', -100, x, z); } };
  let talkAt = 0;
  function speak(text) { if (!cfg.talk || !sndOn() || !window.speechSynthesis || performance.now() - talkAt < 3600) return; talkAt = performance.now(); try { const u = new SpeechSynthesisUtterance(text); u.rate = 1.12; u.pitch = 1.25; u.volume = 0.9; const v = speechSynthesis.getVoices().find(q => /^en/i.test(q.lang) && /female|samantha|karen|zira|aria|jenny|moira|tessa/i.test(q.name)); if (v) u.voice = v; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { /* no voice on this phone */ } }

  /* ---------- effects ---------- */
  let tracers = [], bits, bitData = [], booms = [], holes = new Map(), nadeM = new Map(), satchel, glints = [];
  function initFx() {
    const p = Part(); pocket(p, M(0, 0, 0), 0.12, 0.13, KHAKI, 1); bits = new THREE.InstancedMesh(p.done(), charMat, 160); bits.frustumCulled = false; bits.count = 0; scene.add(bits);
    for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 1), new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true })); m.visible = false; m.frustumCulled = false; scene.add(m); tracers.push({ m, t: 0 }); }
    const s = Part(); s.add(new THREE.BoxGeometry(0.5, 0.34, 0.26), M(0, 0.2, 0), LEATHER); for (let i = 0; i < 6; i++) pocket(s, M((i % 3 - 1) * 0.16, 0.13 + (i > 2 ? 0.15 : 0), 0.13), 0.14, 0.13, KHAKI, 2), pocket(s, M((i % 3 - 1) * 0.16, 0.13 + (i > 2 ? 0.15 : 0), -0.13, 0, Math.PI), 0.14, 0.13, KHAKI, 2); satchel = new THREE.Group(); satchel.add(new THREE.Mesh(s.done(), charMat)); const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 9, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.35, depthWrite: false })); beam.position.y = 4.8; satchel.add(beam); satchel.visible = false; scene.add(satchel);
  }
  function tracer(ax, ay, az, bx, by, bz, team) { const t = tracers.find(q => q.t <= 0) || tracers[0], l = Math.hypot(bx - ax, by - ay, bz - az); if (l < 1) return; t.m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); t.m.lookAt(bx, by, bz); t.m.scale.set(1, 1, l); t.m.material.color.set(team == null ? 0xffe2a0 : TCOL[team]); t.t = 0.09; t.m.visible = true; }
  function burst(x, y, z, n, v, life = 1.5) { for (let i = 0; i < n; i++) { if (bitData.length >= 160) bitData.shift(); bitData.push({ x, y, z, vx: rand(-1, 1) * v, vy: rand(0.5, 1.6) * v, vz: rand(-1, 1) * v, r: Math.random() * 6, s: rand(0.5, 1.3), t: life * rand(0.6, 1) }); } }
  function boom(x, y, z, r) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color: 0xffb04a, transparent: true, depthWrite: false })), s = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0x4a443c, transparent: true, depthWrite: false })); m.position.set(x, y, z); s.position.set(x, y + 0.5, z); scene.add(m, s); booms.push({ m, s, t: 0, r }); burst(x, y + 0.2, z, 14, 5); snd(1500, 1.1, 1.2, 'noise', 0, x, z); snd(75, 0.8, 1, 'sine', -45, x, z); const d = Math.hypot(x - cam.position.x, z - cam.position.z); if (!calm()) shake = Math.max(shake, clamp(1 - d / 26, 0, 1) * 0.35); }
  const calm = () => { try { return window.RYO && window.RYO.calm; } catch (e) { return false; } };
  function makeHole() { const g = new THREE.Group(), core = new THREE.Mesh(new THREE.SphereGeometry(0.75, 24, 16), new THREE.MeshBasicMaterial({ color: 0x000000 })); g.add(core); for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(1.05 + i * 0.42, 0.05 + i * 0.035, 6, 40), new THREE.MeshBasicMaterial({ color: ['#fff0c0', '#ff9a4a', '#8d5bff'][i], transparent: true, opacity: 0.85 - i * 0.2, blending: THREE.AdditiveBlending, depthWrite: false })); t.rotation.x = 1.25 + i * 0.14; g.add(t); } const p = Part(); for (let i = 0; i < 40; i++) { const a = i * 2.4, r = 1.1 + i * 0.075; pocket(p, M(Math.cos(a) * r, Math.sin(i * 1.7) * 0.3, Math.sin(a) * r, i, i, 0), 0.16, 0.18, KHAKI, 1); } const orb = new THREE.Mesh(p.done(), charMat); g.add(orb); g.userData = { orb, core }; scene.add(g); return g; }
  function stepFx(dt) {
    for (const t of tracers) if (t.t > 0) { t.t -= dt; t.m.material.opacity = Math.max(0, t.t / 0.09); if (t.t <= 0) t.m.visible = false; }
    const o = stepFx.o || (stepFx.o = new THREE.Object3D()); bitData = bitData.filter(b => (b.t -= dt) > 0); bitData.forEach((b, i) => { b.vy -= 9 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < 0.06) { b.y = 0.06; b.vy *= -0.3; b.vx *= 0.6; b.vz *= 0.6; } o.position.set(b.x, b.y, b.z); o.rotation.set(b.r + b.t * 5, b.r, b.t * 4); o.scale.setScalar(b.s * Math.min(1, b.t * 3)); o.updateMatrix(); bits.setMatrixAt(i, o.matrix); }); bits.count = bitData.length; bits.instanceMatrix.needsUpdate = true;
    booms = booms.filter(b => { b.t += dt; const k = b.t / 0.35, q = b.t / 1.3; b.m.scale.setScalar(b.r * 0.55 * Math.min(1, 0.3 + k)); b.m.material.opacity = Math.max(0, 1 - k); b.s.scale.setScalar(b.r * (0.25 + q * 0.4)); b.s.position.y += dt * 1.4; b.s.material.opacity = Math.max(0, 0.7 - q * 0.7); if (q >= 1) { [b.m, b.s].forEach(v => { scene.remove(v); v.geometry.dispose(); v.material.dispose(); }); return false; } return true; });
  }

  /* ---------- connection: a server room or one running in this page ---------- */
  let net = null, me = 0, lob = null, soloRoom = null, soloAcc = 0;
  function connect(o) {
    leaveRoom(); const hello = { t: 'join', name: cfg.name, op: cfg.op, ...o };
    if (o.solo) { soloRoom = OPS.createRoom({ solo: true, map: 0, send: (id, m) => onMsg(m) }); const p = soloRoom.join(cfg.name, cfg.op); net = { send: m => soloRoom && soloRoom.recv(p.id, m), close() { soloRoom = null; } }; return; }
    status('Connecting. If the server was asleep this can take up to a minute.'); const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/ops'); let ok = false, gone = false; net = { send: m => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); }, close() { gone = true; ws.close(); } };
    ws.onopen = () => { ok = true; status(''); ws.send(JSON.stringify(hello)); }; ws.onmessage = e => { if (!gone) onMsg(JSON.parse(e.data)); };
    ws.onclose = () => { if (gone) return; net = null; show('menu'); status(ok ? 'Lost the connection to the server.' : 'Could not reach the server. Solo play still works.'); };
  }
  function leaveRoom() { voiceOff(true); if (net) net.close(); net = null; lob = null; soloRoom = null; me = 0; lastSnap = null; snaps = []; clearChars(); }

  /* ---------- match state on this side ---------- */
  let snaps = [], lastSnap = null, chars = new Map(), names = {}, look = { yaw: 0, pitch: 0 }, pred = { x: 0, y: 0, z: 0, st: 0, w: 0, vx: 0, vz: 0 }, off = { x: 0, y: 0, z: 0 }, pend = [], seq = 1, outQ = [], sendAt = 0, mine = null, stance = 0, wep = 0, prevW = 2, localCd = 0, drawT = 0, recoil = 0, shake = 0, clockOff = null, phase = '', camPos = null, spec = 0, bubbles = [], radarAt = 0, mode = 0, wasAlive = false, holesNow = [], feedChat = [], lastStep = 0, medalQ = [];
  const keys = new Set(), stick = { x: 0, y: 0 }; let btns = { fire: false, aim: false, reload: false, nade: false, use: false, reach: false }, fireM = false, onTarget = false;
  function clearChars() { chars.forEach(c => scene && scene.remove(c.ch.g)); chars.clear(); bubbles.forEach(b => b.el.remove()); bubbles = []; nadeM.forEach(m => scene.remove(m)); nadeM.clear(); holes.forEach(m => scene.remove(m)); holes.clear(); if (satchel) satchel.visible = false; }
  function onMsg(m) {
    switch (m.t) {
      case 'welcome': me = m.id; chatLines.length = 0; show('lobby'); $('#opChatLog').innerHTML = ''; break;
      case 'err': status(m.m); if (net) net.close(); net = null; show('menu'); break;
      case 'lobby': lob = m; m.players.forEach(p => { names[p.id] = p; }); paintLobby(); syncVoice(); if (screen === 'game' && m.phase === 'lobby') show('lobby'); break;
      case 'start': mode = m.mode; m.players.forEach(p => { names[p.id] = p; }); clearChars(); snaps = []; lastSnap = null; mine = null; pend = []; outQ = []; clockOff = null; buildWorld(m.map); stance = 0; wep = 0; look.pitch = 0; show('game'); goFull(); syncVoice(); break;
      case 's': snap(m); break;
      case 'chat': chat(m); break;
      case 'radio': toastMid((m.id === me ? 'You: ' : m.n + ': ') + { follow: 'On me, follow my lead', hold: 'Hold this position', attack: 'Go go go, push forward' }[m.o]); if (m.id !== me) snd(900, 0.08, 0.1, 'square'); break;
      case 'over': over = m; m.players.forEach(p => { names[p.id] = p; }); break;
      case 'rtc': onRtc(m); break;
    }
  }
  let over = null;
  function snap(s) {
    const t = performance.now() / 1000, o = s.n - t; clockOff = clockOff == null || Math.abs(o - clockOff) > 0.5 ? o : clockOff + clamp(o - clockOff, -0.004, 0.02); s.by = new Map(s.p.map(p => [p[0], p])); snaps.push(s); if (snaps.length > 14) snaps.shift(); const fresh = phase !== s.ph || !lastSnap || lastSnap.r !== s.r; lastSnap = s; mine = s.me; holesNow = s.h.map(h => ({ x: h[0], z: h[1] })); const p = s.by.get(me); if (!p) return;
    if (fresh) { if (s.ph === 'prep') { look.yaw = p[3]; look.pitch = 0; stance = 0; pend = []; clearBodies(); voidOff(); } phase = s.ph; }
    const ox = pred.x + off.x, oy = pred.y + off.y, oz = pred.z + off.z; pred.x = mine[1]; pred.z = mine[2]; pred.y = mine[12]; pred.w = mine[9]; pend = pend.filter(i => i.seq > mine[0]); if (p[7] && s.ph === 'live') for (const i of pend) { OPS.pull(pred, holesNow, i.dt); OPS.move(pred, i, i.dt, MAPS[worldI]); }
    off.x = ox - pred.x; off.y = oy - pred.y; off.z = oz - pred.z; if (Math.hypot(off.x, off.z) > 2.5 || fresh) off.x = off.y = off.z = 0;
    for (const e of s.e) event(e, s);
  }
  const clearBodies = () => chars.forEach(c => { c.ch.dead = 0; c.ch.g.scale.setScalar(1); c.sunk = 0; });
  const nm = id => id === me ? 'You' : (names[id] || {}).name || '?', tm = id => (names[id] || {}).team || 0;
  function event(e, s) {
    const P = id => s.by.get(id);
    switch (e[0]) {
      case 'shot': { const p = P(e[1]); if (!p || e[1] === me) break; const c = chars.get(e[1]); if (c) c.ch.fl = 0.05; const y = p[17] + EYE[p[5]] - 0.06, d = dirOf(p[3], p[4]); tracer(p[1] + d[0] * 0.8, y, p[2] + d[2] * 0.8, e[3], e[4], e[5]); gunSound(e[2], p[1], p[2]); break; }
      case 'hit': { const p = P(e[2]); if (!p) break; if (e[1] === me && e[2] !== me) { hitmark(e[5], e[4]); snd(e[4] === 0 ? 1500 : 950, 0.06, 0.22, 'triangle', 300); } if (e[2] === me) { hurtDir(e[6], e[7]); snd(600, 0.18, 0.5, 'noise'); snd(110, 0.16, 0.4, 'square', -50); if (!calm()) shake = Math.max(shake, 0.09); zoneNote(e[4]); }
        if (e[8]) { const y = p[17] + [1.68, 1.3, 1.25, 1, 1.15, 0.7, 0.3][e[4]] * H[p[5]] / 1.8; burst(p[1], y, p[2], e[5] ? 26 : 5, e[5] ? 3.4 : 2.2); if (!e[5] || Math.random() < 0.5) say(e[2], LINE, 1.9); const near = Math.hypot(p[1] - cam.position.x, p[2] - cam.position.z) < 28; if (e[2] === me || e[1] === me || near) speak(LINE); } break; }
      case 'kill': feed(e); if (e[2] === me) { died(e); } else if (e[1] === me) snd(520, 0.12, 0.25, 'triangle', 400); break;
      case 'boom': boom(e[1], e[2], e[3], e[4]); break;
      case 'rl': if (e[1] !== me) { const p = P(e[1]); if (p) { snd(1800, 0.05, 0.12, 'square', 0, p[1], p[2]); if (tm(e[1]) === tm(me) && Math.random() < 0.4) say(e[1], ['Checking pocket ' + fmt((Math.random() * POCKETS) | 0) + '.', 'It was in a pocket.', 'Wrong pocket. Wrong pocket.', 'Reloading. Probably.'][(Math.random() * 4) | 0], 1.8); } } break;
      case 'sw': { const p = P(e[1]); if (p && e[1] !== me) snd(2400, 0.03, 0.08, 'square', 0, p[1], p[2]); break; }
      case 'thr': { const p = P(e[1]); if (p) snd(900, 0.15, 0.2, 'noise', 0, p[1], p[2]); break; }
      case 'pk': if (e[1] === me) found(e[2]); else if (e[2] === 'chicken') { const p = P(e[1]); if (p) cluck(p[1], p[2]); } break;
      case 'hole': { snd(60, 2.6, 0.9, 'sawtooth', 240, e[2], e[3]); snd(900, 2.6, 0.5, 'noise', 0, e[2], e[3]); toastMid(e[1] === me ? 'You reached too deep.' : nm(e[1]) + ' reached too deep. Stay back from the hole!'); say(e[1], ['Oh no. It has an inside.', 'There is a draft in this pocket.', 'Tell my pockets I said hi.'][(Math.random() * 3) | 0], 2); break; }
      case 'void': { const c = chars.get(e[1]); if (c) c.sunk = 0.01; if (e[1] === me) voidOn(); break; }
      case 'back': { if (e[1] === me) { voidOff(); toastMid(`You climbed out of ${nm(e[2]) === 'You' ? 'your own' : nm(e[2]) + "'s"} pocket.`); } else toastMid(`${nm(e[1])} just climbed out of ${e[2] === me ? 'YOUR' : nm(e[2]) + "'s"} pocket.`); const c = chars.get(e[1]); if (c) { c.sunk = 0; c.ch.g.scale.setScalar(1); } snd(200, 0.4, 0.4, 'sine', 900); break; }
      case 'rat': { for (let i = 0; i < 6; i++) snd(rand(2600, 4600), 0.05, 0.16, 'triangle', 0, e[2], e[3], i * 0.07); if (e[1] === me) toastMid('Your pockets are rattling. The other team can hear you. Move!'); break; }
      case 'md': if (e[1] === me) medal(e[2], e[3]); break;
      case 'bomb': { const t = tm(e[2]); toastMid({ got: `${nm(e[2])} ${e[2] === me ? 'have' : 'has'} the satchel`, set: `${TEAMS[t]} planted the satchel. 35 seconds!`, cut: `${nm(e[2])} disarmed it` }[e[1]]); snd(e[1] === 'set' ? 700 : 1000, 0.25, 0.25, 'square', 200); break; }
      case 'round': banner(`Round ${e[1]}`, MODES[mode].note); snd(330, 0.3, 0.25, 'triangle', 110); break;
      case 'go': banner('Go!', '', 900); snd(660, 0.35, 0.3, 'triangle', 220); break;
      case 'end': banner(e[1] < 0 ? 'Draw' : e[1] === tm(me) ? 'Round won' : 'Round lost', `${e[2]} · ${e[3]} – ${e[4]}`, 4200); (e[1] === tm(me) ? [523, 659, 784] : [392, 330, 262]).forEach((f, i) => snd(f, 0.25, 0.25, 'triangle', 0, null, null, i * 0.13)); break;
      case 'nm': if (names[e[1]]) names[e[1]].name = e[2]; break;
    }
  }
  const cluck = (x, z) => [0, 0.13, 0.26, 0.45].forEach((t, i) => snd(i === 3 ? 900 : 650, i === 3 ? 0.3 : 0.08, 0.4, 'sawtooth', i === 3 ? 500 : -200, x, z, t));
  function found(it) { const T = { med: 'First aid kit. +40 health.', ammo: 'Two spare magazines.', nade: 'A grenade. Loose. In your pocket. +1.', plate: 'A steel lunch tray. +30 armor.', sandwich: 'Half a sandwich. Yours? +10 health.', lint: 'Lint. Ancient lint.', chicken: 'A live chicken. Everyone heard that.', pocket: 'Another pocket. You gained a pocket.' }; toastMid(T[it]); if (it === 'chicken') cluck(); else snd(it === 'lint' ? 180 : 700, 0.15, 0.25, 'triangle', it === 'lint' ? -60 : 500); }

  /* ---------- screen furniture ---------- */
  function hitmark(dead, zone) { const h = $('#opHit'); h.className = dead ? 'dead' : zone === 0 || zone === 1 ? 'crit' : ''; h.style.animation = 'none'; void h.offsetWidth; h.style.animation = ''; h.hidden = false; }
  function hurtDir(x, z) { const el = document.createElement('i'); el.className = 'opDmg'; const a = wrap(Math.atan2(-(x - pred.x), -(z - pred.z)) - look.yaw); el.style.transform = `rotate(${-a}rad)`; $('#opDmgs').appendChild(el); setTimeout(() => el.remove(), 900); }
  function zoneNote(z) { const el = $('#opZone'); el.textContent = ['Head', 'Heart', 'Chest', 'Belly', 'Arm', 'Thigh', 'Shin'][z] + ' hit'; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
  function toastMid(t) { const el = $('#opMid'); el.textContent = t; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
  function banner(a, b, ms = 2400) { const el = $('#opBan'); el.innerHTML = `<b>${esc(a)}</b><span>${esc(b)}</span>`; el.classList.add('on'); clearTimeout(banner.t); banner.t = setTimeout(() => el.classList.remove('on'), ms); }
  function medal(n, pts) { const el = document.createElement('div'); el.innerHTML = `<b>+${pts}</b> ${esc(n)}`; const box = $('#opMedals'); box.appendChild(el); while (box.children.length > 4) box.firstChild.remove(); setTimeout(() => el.remove(), 2600); }
  function feed(e) { const el = document.createElement('div'), how = e[3] === 10 ? 'pocket universe' : e[3] === 9 ? 'grenade' : ['rifle', 'sniper', 'pistol'][e[3]] + (e[4] === 0 ? ', head' : e[4] === 1 ? ', heart' : ''); el.innerHTML = e[1] === e[2] ? `<b style="color:${TCOL[tm(e[2])]}">${esc(nm(e[2]))}</b> <i>lost to ${e[3] === 10 ? 'her own pocket' : 'her own grenade'}</i>` : `<b style="color:${TCOL[tm(e[1])]}">${esc(nm(e[1]))}</b> <i>${how}</i> <b style="color:${TCOL[tm(e[2])]}">${esc(nm(e[2]))}</b>`; const f = $('#opFeed'); f.appendChild(el); while (f.children.length > 4) f.firstChild.remove(); setTimeout(() => el.remove(), 5200); }
  function died(e) { voidOff(); stance = 0; spec = 0; $('#opDead').hidden = false; $('#opDead').innerHTML = e[3] === 10 ? '<b>Lost in the pocket universe</b><span>They found your hat. It had pockets.</span>' : `<b>You are down</b><span>${e[1] === e[2] ? 'That was your own grenade.' : esc(nm(e[1])) + ' got you.'} You left ${fmt(POCKETS - ((lastSnap && lastSnap.by.get(me) || [])[15] || 0))} pockets behind.</span>`; }
  function voidOn() { const v = $('#opVoid'); v.hidden = false; v.innerHTML = Array.from({ length: 46 }, (q, i) => `<i style="--a:${i * 47}deg;--r:${12 + (i * 13) % 60}vmax;--d:${(3 + (i % 7) * 0.7).toFixed(1)}s;--s:${(0.5 + (i % 5) * 0.35).toFixed(2)}"></i>`).join('') + `<div><b>You are inside your own pocket</b><span>${['There is a second, smaller war in here.', 'It is mostly receipts.', 'You can hear someone else looking for their keys.', 'Every pocket in here has you in it.'][(Math.random() * 4) | 0]}</span></div>`; }
  const voidOff = () => { if (root) { $('#opVoid').hidden = true; $('#opVoid').innerHTML = ''; } };
  function say(id, text, t) { const old = bubbles.find(b => b.id === id); if (old) { if (old.t > 1) return; old.el.remove(); bubbles.splice(bubbles.indexOf(old), 1); } if (id === me && screen === 'game') { toastMid(text); return; } const el = document.createElement('div'); el.className = 'opSay'; el.textContent = text; $('#opTags').appendChild(el); bubbles.push({ id, el, t }); }

  /* ---------- chat ---------- */
  const chatLines = [], muted = new Set();
  function chat(m) {
    if (m.id && muted.has(m.id)) return; const h = m.sys ? `<div class="sys">${esc(m.m)}</div>` : `<div><b style="color:${TCOL[m.tm] || '#fff'}">${esc(m.n)}${m.to ? ' (team)' : ''}</b> ${esc(m.m)}</div>`;
    const log = $('#opChatLog'); log.insertAdjacentHTML('beforeend', h); while (log.children.length > 80) log.firstChild.remove(); log.scrollTop = log.scrollHeight; if (screen === 'game') { const g = $('#opGChat'); g.insertAdjacentHTML('beforeend', h); const el = g.lastElementChild; while (g.children.length > 5) g.firstChild.remove(); setTimeout(() => el.remove(), 9000); } if (!m.sys && m.id !== me) snd(1100, 0.06, 0.08, 'triangle', 200);
  }

  /* ---------- voice: phone to phone (WebRTC); the server only introduces the players ---------- */
  let mic = null, peers = new Map();
  const RTC = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] };
  // lobby: everybody. In a match: your team over the radio, plus any enemy close enough to overhear you.
  const EARSHOT = 24, foe = id => screen === 'game' && tm(id) !== tm(me);
  function nearFoe(id) { const p = lastSnap && lastSnap.by.get(me), q = lastSnap && lastSnap.by.get(id); return p && q && p[7] && q[7] ? Math.hypot(p[1] - q[1], p[17] - q[17], p[2] - q[2]) : Infinity; }
  const canHear = id => !foe(id) || (cfg.prox && nearFoe(id) < EARSHOT);
  function syncVoice() {
    if (!lob || (soloRoom && !lob.players.some(p => !p.bot && p.id !== me))) return; const hs = lob.players.filter(p => !p.bot), self = hs.find(p => p.id === me); if (!self) return;
    for (const [id, p] of peers) if (!hs.some(h => h.id === id)) { dropPeer(p); peers.delete(id); }
    for (const h of hs) if (h.id !== me && (h.voice || self.voice) && !peers.has(h.id) && me < h.id) { const p = peer(h.id); p.tx = p.pc.addTransceiver('audio', { direction: 'sendrecv' }); route(); p.pc.createOffer().then(o => p.pc.setLocalDescription(o)).then(() => net && net.send({ t: 'rtc', to: h.id, d: { s: p.pc.localDescription.toJSON() } })).catch(() => {}); }
    route();
  }
  function peer(id) { const pc = new RTCPeerConnection(RTC), au = document.createElement('audio'); au.autoplay = true; au.setAttribute('playsinline', ''); root.appendChild(au); const p = { pc, au, ice: [], tx: null }; peers.set(id, p); pc.onicecandidate = e => { if (e.candidate && net) net.send({ t: 'rtc', to: id, d: { c: e.candidate.toJSON() } }); }; pc.ontrack = e => { au.srcObject = e.streams[0] || new MediaStream([e.track]); au.play().catch(() => {}); }; return p; }
  async function onRtc(m) {
    try { let p = peers.get(m.from); if (m.d.s) { if (m.d.s.type === 'offer') { if (p) { dropPeer(p); } p = peer(m.from); await p.pc.setRemoteDescription(m.d.s); p.tx = p.pc.getTransceivers()[0]; p.tx.direction = 'sendrecv'; route(); await p.pc.setLocalDescription(await p.pc.createAnswer()); net && net.send({ t: 'rtc', to: m.from, d: { s: p.pc.localDescription.toJSON() } }); } else if (p) await p.pc.setRemoteDescription(m.d.s); if (p) { for (const c of p.ice) await p.pc.addIceCandidate(c); p.ice = []; } } else if (m.d.c && p) { if (p.pc.remoteDescription) await p.pc.addIceCandidate(m.d.c); else p.ice.push(m.d.c); } } catch (e) { /* that pair stays on text chat */ }
  }
  function route() { const t = mic && mic.getAudioTracks()[0]; peers.forEach((p, id) => { if (p.tx) p.tx.sender.replaceTrack(t && canHear(id) ? t : null).catch(() => {}); p.au.muted = muted.has(id) || foe(id); }); }
  // enemies are played through the mixer instead: fades with distance, comes from their direction, muffled behind walls
  let proxT = 0;
  function proximity(dt) {
    if ((proxT -= dt) > 0 || !peers.size) return; proxT = 0.12; let heard = '';
    const t = mic && mic.getAudioTracks()[0]; peers.forEach((p, id) => {
      const f = foe(id), d = f ? nearFoe(id) : Infinity, want = t && canHear(id) ? t : null; if (p.tx && p.tx.sender.track !== want) p.tx.sender.replaceTrack(want).catch(() => {}); p.au.muted = muted.has(id) || f;
      if (f && !p.gain && ac && p.au.srcObject) { try { p.src = ac.createMediaStreamSource(p.au.srcObject); p.gain = ac.createGain(); p.gain.gain.value = 0; p.low = ac.createBiquadFilter(); p.low.type = 'lowpass'; p.pan = ac.createStereoPanner ? ac.createStereoPanner() : null; p.src.connect(p.low); p.low.connect(p.gain); if (p.pan) { p.gain.connect(p.pan); p.pan.connect(ac.destination); } else p.gain.connect(ac.destination); } catch (e) { p.gain = null; } }
      let g = 0; if (d < EARSHOT && cfg.prox && !muted.has(id)) { const q = lastSnap.by.get(id), wall = !OPS.clear(MAPS[worldI].boxes, pred.x, eyeOf(pred), pred.z, q[1], q[17] + EYE[q[5]], q[2]), k = 1 - d / EARSHOT; g = Math.min(1, k * k * 1.5) * (wall ? 0.5 : 1); if (p.gain) { p.low.frequency.setTargetAtTime(wall ? 900 : 9000, ac.currentTime, 0.08); if (p.pan) { const dx = q[1] - pred.x, dz = q[2] - pred.z; p.pan.pan.setTargetAtTime(clamp((dx * Math.cos(look.yaw) - dz * Math.sin(look.yaw)) / (d + 2), -0.85, 0.85), ac.currentTime, 0.08); } } const n = names[id]; if (n && n.voice) heard += (heard ? ', ' : '') + n.name; }
      if (p.gain) p.gain.gain.setTargetAtTime(g, ac.currentTime, 0.08); p.vol = g;
    });
    const el = $('#opNear'); el.hidden = !heard; if (heard) el.textContent = heard + ' in earshot' + (mic ? '. Careful what you say' : '');
  }
  const dropPeer = p => { p.pc.close(); p.au.remove(); [p.src, p.low, p.gain, p.pan].forEach(n => { if (n) n.disconnect(); }); };
  async function voiceToggle() { if (mic) return voiceOff(); try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); if (!net) return voiceOff(true); net.send({ t: 'voice', v: true }); route(); } catch (e) { mic = null; chat({ sys: 1, m: 'No microphone. Allow it for this site in your browser settings, or use text chat.' }); } paintMic(); }
  function voiceOff(all) { if (mic) { mic.getTracks().forEach(t => t.stop()); mic = null; if (net) net.send({ t: 'voice', v: false }); } route(); if (all) { peers.forEach(p => { dropPeer(p); }); peers.clear(); } paintMic(); }
  function paintMic() { if (root) root.querySelectorAll('.opMic').forEach(b => { b.classList.toggle('on', !!mic); b.setAttribute('aria-pressed', !!mic); b.querySelector('span').textContent = mic ? 'Mic on' : 'Mic off'; }); }

  /* ---------- menu and lobby ---------- */
  const status = t => { $('#opStatus').textContent = t; };
  function show(s) {
    screen = s; root.dataset.screen = s; $('#opMenu').hidden = s !== 'menu'; $('#opLobby').hidden = s !== 'lobby'; $('#opHud').hidden = s !== 'game'; $('#opPause').hidden = true; $('#opBoard').hidden = true; if (s !== 'game') { releaseAll(); if (document.pointerLockElement) document.exitPointerLock(); clearChars(); lineup(); voidOff(); $('#opDead').hidden = true; } else { stage.visible = false; $('#opFeed').innerHTML = $('#opGChat').innerHTML = $('#opMedals').innerHTML = ''; } if (s === 'lobby') { phase = ''; paintLobby(); } fit(); syncVoice();
  }
  let stage, stageChars = [], stageKey = '';
  function lineup() {   // your explorer up front; in the lobby your team stands behind her
    if (!stage) { stage = new THREE.Group(); scene.add(stage); } buildWorld(screen === 'lobby' && lob ? lob.map : 0); stage.visible = true; const list = screen === 'lobby' && lob ? lob.players.filter(p => p.team === (lob.players.find(q => q.id === me) || {}).team).sort((a, b) => (b.id === me) - (a.id === me)) : [{ op: cfg.op, team: 0 }], key = JSON.stringify([screen, list.map(p => [p.op, p.team])]); if (key === stageKey) return; stageKey = key; stageChars.forEach(c => stage.remove(c.g)); stageChars = list.map((p, i) => { const c = makeChar(p.op, p.team); const s = i % 2 ? 1 : -1, r = Math.ceil(i / 2); c.g.position.set(i ? s * r * 0.85 : 0, 0, i ? 0.7 + r * 0.55 : 0); stage.add(c.g); return c; });
  }
  function paintCast(box, cur, cb) { box.innerHTML = CAST.map((c, i) => `<button type="button" class="${i === cur ? 'on' : ''}" data-i="${i}" aria-pressed="${i === cur}"><b>${esc(c.name)}</b><small>${esc(c.tag)}</small></button>`).join(''); box.onclick = e => { const b = e.target.closest('button'); if (b) cb(+b.dataset.i); }; }
  const pickOp = i => { cfg.op = i; save(); if (net) net.send({ t: 'kit', op: i }); paintCast($('#opCast'), i, pickOp); lineup(); };
  function paintLobby() {
    if (!lob || screen === 'game') return; const self = lob.players.find(p => p.id === me); if (!self) return; const host = lob.host === me, live = lob.phase !== 'lobby';
    $('#opCode').innerHTML = soloRoom ? 'Solo with bots' : `${lob.priv ? 'Private' : 'Public'} room <b>${esc(lob.code)}</b>`; $('#opShare').hidden = !!soloRoom;
    $('#opTeams').innerHTML = [0, 1].map(t => `<div class="opTeam" style="--t:${TCOL[t]}"><h3>${TEAMS[t]} ${t === self.team ? '<em>your team</em>' : `<button type="button" data-a="team">Switch here</button>`}</h3>${lob.players.filter(p => p.team === t).map(p => `<div class="opP ${p.bot ? 'bot' : ''}"><span>${esc(p.name)}${p.id === me ? ' (you)' : ''}</span>${p.voice ? '<i class="mic" title="Mic on">mic</i>' : ''}${p.bot ? '<i>bot</i>' : p.ready ? '<i class="rd">ready</i>' : p.inn && live ? '<i>playing</i>' : ''}${!p.bot && p.id !== me ? `<button type="button" data-a="mute" data-id="${p.id}">${muted.has(p.id) ? 'Unmute' : 'Mute'}</button>` : ''}</div>`).join('') || '<div class="opP bot"><span>Empty</span></div>'}</div>`).join('');
    const sel = (k, list, v) => `<label>${{ map: 'Map', mode: 'Mode', diff: 'Bots play like' }[k]}<select data-k="${k}" ${host && !live ? '' : 'disabled'}>${list.map((x, i) => `<option value="${i}" ${i === v ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`; const rk = JSON.stringify([lob.map, lob.mode, lob.diff, lob.bots, host, live]);
    if ($('#opRules').dataset.k !== rk) { $('#opRules').dataset.k = rk; $('#opRules').innerHTML = sel('map', MAPS, lob.map) + sel('mode', MODES, lob.mode) + sel('diff', DIFF, lob.diff) + `<label class="ck"><input type="checkbox" data-k="bots" ${lob.bots ? 'checked' : ''} ${host && !live ? '' : 'disabled'}> Fill empty spots with bots</label><p>${esc(MODES[lob.mode].note)}${host ? '' : ' The first player in the room picks the rules.'}</p>`; }
    $('#opReady').textContent = live ? 'Drop in' : self.ready ? (lob.count ? `Starting in ${lob.count}` : 'Ready') : soloRoom ? 'Start' : 'Ready up'; $('#opReady').classList.toggle('wait', self.ready); const hs = lob.players.filter(p => !p.bot), rd = hs.filter(p => p.ready).length;
    $('#opNote').textContent = live ? 'A match is running. Dropping in takes over one of your bots.' : lob.count && !self.ready ? `Match starts in ${lob.count}` : hs.length > 1 ? `${rd} of ${hs.length} players ready` : soloRoom ? 'Same rules and maps as online.' : 'Nobody else yet. Start now with bots, or share the code. Friends can drop in mid-match.';
    if (over) { const w = over.winner, top = [...over.players].sort((a, b) => b.pts - a.pts); $('#opResult').hidden = false; $('#opResult').innerHTML = `<h3>${w < 0 ? 'Draw' : `${TEAMS[w]} wins`} ${over.score[0]} – ${over.score[1]}</h3><table><tr><th>Player</th><th>Points</th><th>K</th><th>D</th></tr>${top.slice(0, 10).map(p => `<tr class="${p.id === me ? 'me' : ''}"><td style="color:${TCOL[p.team]}">${esc(p.name)}</td><td>${p.pts}</td><td>${p.k}</td><td>${p.d}</td></tr>`).join('')}</table>`; } else $('#opResult').hidden = true;
    lineup();
  }
  function paintBoard() { if (!lastSnap) return; const r = [...lastSnap.p].sort((a, b) => b[18] - a[18]); $('#opBoard').innerHTML = `<table><tr><th>Player</th><th>Points</th><th>K</th><th>D</th></tr>${r.map(p => `<tr class="${p[0] === me ? 'me' : ''} ${p[7] ? '' : 'x'}"><td style="color:${TCOL[p[8]]}">${esc(nm(p[0]))}</td><td>${p[18]}</td><td>${p[13]}</td><td>${p[14]}</td></tr>`).join('')}</table>`; }

  /* ---------- input ---------- */
  function releaseAll() { keys.clear(); for (const k in btns) btns[k] = false; fireM = false; stick.x = stick.y = 0; if (root) { $('#opStick').hidden = true; root.querySelectorAll('.opB.down').forEach(b => b.classList.remove('down')); } }
  function turn(dx, dy) { const z = scoped() ? 0.22 : btns.aim ? 0.6 : 1, k = 0.0052 * cfg.sens * z * (touch && near ? 0.6 : 1); look.yaw = wrap(look.yaw - dx * k); look.pitch = clamp(look.pitch - dy * k * 0.85, -1.2, 1.2); }
  const scoped = () => wep === 1 && btns.aim && wasAlive; let near = null;
  function setWep(i) { if (i === wep || !wasAlive) return; prevW = wep; wep = i; drawT = WEAPONS[i].draw; localCd = 0; snd(1500, 0.05, 0.15, 'square', 500); if (i !== 1) return; }
  const setSt = s => { stance = s; };
  function bindInput() {
    const hud = $('#opHud'), pad = $('#opPad'), pts = new Map(); hud.addEventListener('contextmenu', e => e.preventDefault());
    const nub = () => { const s = $('#opStick'); s.firstChild.style.transform = `translate(${stick.x * 38}px,${-stick.y * 38}px)`; };
    pad.addEventListener('pointerdown', e => {
      audio(); if (e.pointerType === 'mouse') { if (document.pointerLockElement !== pad && pad.requestPointerLock) { try { const q = pad.requestPointerLock(); if (q && q.catch) q.catch(() => {}); } catch (x) { /* drag still works */ } } if (e.button === 0) fireM = true; if (e.button === 2) btns.aim = true; pts.set(e.pointerId, { k: 'm', x: e.clientX, y: e.clientY }); return; }
      e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } const left = e.clientX < innerWidth * 0.42 && ![...pts.values()].some(p => p.k === 'l'); pts.set(e.pointerId, { k: left ? 'l' : 'r', x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY }); if (left) { const s = $('#opStick'); s.hidden = false; s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; nub(); }
    });
    addEventListener('pointermove', e => { if (screen !== 'game') return; if (document.pointerLockElement === pad) { turn(e.movementX * 0.5, e.movementY * 0.5); return; } const p = pts.get(e.pointerId); if (!p) return; if (p.k === 'l') { const dx = e.clientX - p.ox, dy = e.clientY - p.oy, l = Math.hypot(dx, dy), m = Math.min(1, l / 52); if (l > 6) { stick.x = dx / l * m; stick.y = -dy / l * m; } else stick.x = stick.y = 0; nub(); } else { turn(e.clientX - p.x, e.clientY - p.y); p.x = e.clientX; p.y = e.clientY; } });
    const up = e => { if (e.pointerType === 'mouse') { if (e.button === 0) fireM = false; if (e.button === 2) btns.aim = false; } const p = pts.get(e.pointerId); if (!p) return; pts.delete(e.pointerId); if (p.k === 'l') { stick.x = stick.y = 0; $('#opStick').hidden = true; } if (p.b) { p.b.classList.remove('down'); if (p.hold) btns[p.hold] = false; } }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
    root.querySelectorAll('.opB').forEach(b => b.addEventListener('pointerdown', e => {   // every button also steers: keep your thumb down and drag to aim
      e.preventDefault(); e.stopPropagation(); audio(); b.classList.add('down'); const a = b.dataset.b, hold = ['fire', 'use', 'reach', 'nade', 'reload'].includes(a) ? a : null; if (hold) btns[hold] = true; if (a === 'aim') { btns.aim = !btns.aim; } if (a === 'st') setSt((stance + 1) % 3); if (a[0] === 'w') setWep(+a[1]); pts.set(e.pointerId, { k: 'r', x: e.clientX, y: e.clientY, b, hold }); if (hold && hold !== 'fire') setTimeout(() => { if (['nade', 'reload'].includes(hold)) btns[hold] = false; }, 140);
    }));
    addEventListener('keydown', e => { if (!running || screen !== 'game' || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; const k = e.code; if (k === 'Escape') { pause(true); return; } if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault(); if (e.repeat) return; audio(); keys.add(k); if (k === 'KeyC') setSt(stance === 1 ? 0 : 1); if (k === 'KeyZ') setSt(stance === 2 ? 0 : 2); if (k === 'KeyQ') setWep(prevW); if (/^Digit[123]$/.test(k)) setWep(+k[5] - 1); if (k === 'KeyR') btns.reload = true; if (k === 'KeyG') btns.nade = true; if (k === 'KeyE') btns.use = true; if (k === 'KeyF') btns.reach = true; if (k === 'Tab') { paintBoard(); $('#opBoard').hidden = false; } if (k === 'Enter' || k === 'KeyT') { e.preventDefault(); openChat(); } });
    addEventListener('keyup', e => { keys.delete(e.code); const k = { KeyR: 'reload', KeyG: 'nade', KeyE: 'use', KeyF: 'reach' }[e.code]; if (k) btns[k] = false; if (e.code === 'Tab' && root) $('#opBoard').hidden = true; });
    addEventListener('wheel', e => { if (running && screen === 'game') setWep((wep + (e.deltaY > 0 ? 1 : 2)) % 3); }, { passive: true }); addEventListener('blur', () => running && releaseAll()); document.addEventListener('visibilitychange', () => { if (document.hidden && running) releaseAll(); });
  }
  function openChat() { releaseAll(); if (document.pointerLockElement) document.exitPointerLock(); $('#opGForm').hidden = false; $('#opGIn').focus(); }
  function pause(on) { $('#opPause').hidden = !on; if (on) { releaseAll(); if (document.pointerLockElement) document.exitPointerLock(); } }
  function goFull() { if (!touch) return; try { const r = root.requestFullscreen && root.requestFullscreen({ navigationUI: 'hide' }); if (r && r.then) r.then(() => window.screen.orientation && window.screen.orientation.lock && window.screen.orientation.lock('landscape').catch(() => {})).catch(() => {}); } catch (e) { /* iPhone has no full screen for pages */ } }

  /* ---------- one frame ---------- */
  const eyeOf = p => p.y + EYE[p.st];
  function aimAt() {   // what the crosshair is on, from the camera, then the direction from your eye to that point
    const d = dirOf(look.yaw, look.pitch), c = cam.position, m = MAPS[worldI], ahead = Math.max(0, (pred.x - c.x) * d[0] + (eyeOf(pred) - c.y) * d[1] + (pred.z - c.z) * d[2]); let t = OPS.rayWorld(m.boxes, c.x + d[0] * ahead, c.y + d[1] * ahead, c.z + d[2] * ahead, d[0], d[1], d[2], 150) + ahead, hit = null;
    chars.forEach((q, id) => { if (!q.alive || q.team === tm(me)) return; const b = OPS.rayBody(q.x, q.y, q.z, q.st, c.x, c.y, c.z, d[0], d[1], d[2]); if (b && b.t > ahead * 0.6 && b.t < t) { t = b.t; hit = id; } });
    const X = c.x + d[0] * t, Y = c.y + d[1] * t, Z = c.z + d[2] * t, dx = X - pred.x, dy = Y - eyeOf(pred), dz = Z - pred.z; onTarget = !!hit; if (Math.hypot(dx, dz) < 0.4) return { yaw: look.yaw, pitch: look.pitch, X, Y, Z }; return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)), X, Y, Z };
  }
  function assist(dt) {   // touch only: a gentle nudge toward somebody already near the crosshair and in plain sight
    near = null; if (!touch || !wasAlive) return; let best = 0.085; const m = MAPS[worldI]; chars.forEach(q => { if (!q.alive || q.team === tm(me)) return; const dx = q.x - cam.position.x, dy = q.y + H[q.st] * 0.68 - cam.position.y, dz = q.z - cam.position.z, a = wrap(Math.atan2(-dx, -dz) - look.yaw), b = Math.atan2(dy, Math.hypot(dx, dz)) - look.pitch, o = Math.hypot(a, b); if (o < best && Math.hypot(dx, dz) < 70 && OPS.clear(m.boxes, cam.position.x, cam.position.y, cam.position.z, q.x, q.y + H[q.st] * 0.7, q.z)) { best = o; near = { a, b }; } });
    if (near && (btns.aim || btns.fire) && !scoped()) { const k = Math.min(1, dt * 2.6); look.yaw = wrap(look.yaw + near.a * k); look.pitch += near.b * k; }
  }
  function control(dt) {
    const p = lastSnap && lastSnap.by.get(me); wasAlive = !!(p && p[7]); if (!p) return; const live = phase === 'live' && wasAlive; assist(dt); const aim = aimAt(), w = WEAPONS[wep]; localCd -= dt; drawT -= dt; recoil = Math.max(0, recoil - dt * 6);
    let fire = btns.fire || fireM || (touch && cfg.auto && onTarget && wep !== 1); const rl = mine[6] && mine[9] === wep, rc = btns.reach; if (rc) fire = false;
    const mx = clamp(stick.x + (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0), -1, 1), mz = clamp(stick.y + (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0), -1, 1);
    const b = (fire ? 1 : 0) | (btns.aim ? 2 : 0) | (btns.reload ? 4 : 0) | (btns.nade ? 8 : 0) | (btns.use ? 16 : 0) | (rc ? 32 : 0); pred.st = stance; pred.w = wep; const view = performance.now() / 1000 + clockOff - 0.1;
    for (let left = Math.min(dt, 0.25), n = Math.max(1, Math.ceil(left / 0.05)), q = left / n; n > 0; n--) {   // a slow frame becomes several normal steps, so an old phone plays at full speed
      const i = { seq: seq++, dt: q, mx, mz, yaw: look.yaw, pitch: look.pitch, btn: b, st: stance }; if (live) { OPS.pull(pred, holesNow, q); OPS.move(pred, i, q, MAPS[worldI]); } pend.push(i); if (pend.length > 90) pend.shift();
      outQ.push([i.seq, +(q * 1000).toFixed(1), +mx.toFixed(3), +mz.toFixed(3), +look.yaw.toFixed(4), +look.pitch.toFixed(4), b, stance, +view.toFixed(3), +aim.yaw.toFixed(5), +aim.pitch.toFixed(5), wep]);
    }
    if (live && fire && localCd <= 0 && drawT <= 0 && !rl && !mine[7] && (mine[9] === wep ? mine[3] : mine[13][wep]) > 0) {   // show your own shot at once; the server decides what it hit
      localCd = w.cd; const c = chars.get(me), d = dirOf(aim.yaw, aim.pitch); if (c) c.ch.fl = 0.05; tracer(pred.x + d[0] * 0.9 + Math.cos(look.yaw) * 0.1, eyeOf(pred) - 0.1, pred.z + d[2] * 0.9 - Math.sin(look.yaw) * 0.1, aim.X, aim.Y, aim.Z); gunSound(wep); const k = w.kick * (btns.aim ? 0.7 : 1) * (stance ? 0.7 : 1); look.pitch = clamp(look.pitch + k, -1.2, 1.2); look.yaw = wrap(look.yaw + rand(-0.4, 0.4) * k); recoil = Math.min(1.6, recoil + 0.45); try { if (window.RYO && window.RYO.settings.haptics && navigator.vibrate) navigator.vibrate(wep === 1 ? 35 : 9); } catch (e) { /* none */ }
    }
    if (live && fire && localCd <= -0.25 && !rl && !mine[3] && !mine[4] && mine[9] === wep) { localCd = 0.1; snd(2200, 0.03, 0.15, 'square'); }
  }
  function people(dt) {
    if (!lastSnap) return; const at = performance.now() / 1000 + clockOff - 0.1; let a = snaps[0], b = snaps[snaps.length - 1]; for (let i = snaps.length - 1; i > 0; i--) if (snaps[i - 1].n <= at) { a = snaps[i - 1]; b = snaps[i]; break; } const k = clamp((at - a.n) / Math.max(0.001, b.n - a.n), 0, 1.2);
    const seen = new Set(); for (const p of b.p) {
      const id = p[0]; seen.add(id); let c = chars.get(id); const op = (names[id] || {}).op || 0; if (c && (c.ch.op !== op || c.team !== p[8])) { scene.remove(c.ch.g); chars.delete(id); c = null; } if (!c) { c = { ch: makeChar(op, p[8]), team: p[8], x: p[1], y: p[17], z: p[2], sunk: 0, tag: null }; scene.add(c.ch.g); chars.set(id, c); }
      const q = a.by.get(id) || p, jump = Math.hypot(p[1] - q[1], p[2] - q[2]) > 4, ox = c.x, oz = c.z, self = id === me && p[7]; let yaw, pit, st;
      if (self) { c.x = pred.x + off.x; c.y = pred.y + off.y; c.z = pred.z + off.z; yaw = look.yaw; pit = look.pitch; st = stance; } else { c.x = jump ? p[1] : lerp(q[1], p[1], k); c.y = jump ? p[17] : lerp(q[17], p[17], k); c.z = jump ? p[2] : lerp(q[2], p[2], k); yaw = q[3] + wrap(p[3] - q[3]) * Math.min(1, k); pit = lerp(q[4], p[4], Math.min(1, k)); st = p[5]; }
      c.st = st; c.alive = !!p[7]; const vx = (c.x - ox) / Math.max(dt, 0.004), vz = (c.z - oz) / Math.max(dt, 0.004), sp = Math.min(7, Math.hypot(vx, vz)); c.sp = lerp(c.sp || 0, sp, Math.min(1, dt * 12));
      c.ch.g.position.set(c.x, c.y, c.z); c.ch.g.rotation.y = yaw; pose(c.ch, { speed: c.alive ? c.sp : 0, dir: vx * -Math.sin(yaw) + vz * -Math.cos(yaw), pitch: pit, st, alive: c.alive || c.sunk > 0, rl: p[11], w: self ? wep : p[9] }, dt); lod(c.ch, Math.hypot(c.x - cam.position.x, c.z - cam.position.z));
      if (c.sunk) { c.sunk = Math.min(1, c.sunk + dt * 1.1); c.ch.g.scale.setScalar(Math.max(0.001, 1 - c.sunk)); c.ch.g.rotation.y += c.sunk * 14; c.ch.g.position.y += c.sunk; } c.ch.g.visible = !(self && scoped()) && !(id === me && camClose);
      if (c.alive && sp > 2.6 && !st) { c.stepT = (c.stepT || 0) - dt * sp; if (c.stepT <= 0) { c.stepT = 2; snd(420, 0.07, id === me ? 0.07 : 0.22, 'noise', 0, id === me ? null : c.x, c.z); } }
      const gl = c.team !== tm(me) && c.alive && p[9] === 1 && p[10]; if (gl && !c.glint) { c.glint = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, fog: false })); c.ch.arms.add(c.glint); c.glint.position.set(0.085, 0.06, -0.6); } if (c.glint) { c.glint.visible = !!gl; c.glint.scale.setScalar(0.7 + Math.sin(performance.now() * 0.012) * 0.5); }
    }
    chars.forEach((c, id) => { if (!seen.has(id)) { scene.remove(c.ch.g); chars.delete(id); } });
    // grenades, holes, satchel
    const gs = new Set(); for (const n of b.g) { gs.add(n[0]); let m = nadeM.get(n[0]); if (!m) { m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshLambertMaterial({ color: 0x394230 })); scene.add(m); nadeM.set(n[0], m); } const o = a.g.find(v => v[0] === n[0]) || n; m.position.set(lerp(o[1], n[1], k), lerp(o[2], n[2], k), lerp(o[3], n[3], k)); } nadeM.forEach((m, id) => { if (!gs.has(id)) { scene.remove(m); nadeM.delete(id); } });
    const hs = new Set(); lastSnap.h.forEach(h => { const key = h[0] + ',' + h[1]; hs.add(key); let m = holes.get(key); if (!m) { m = makeHole(); m.position.set(h[0], 1.1, h[1]); holes.set(key, m); } const s = Math.min(1, (3.2 - h[2]) * 2.5 + 0.1, h[2] * 2 + 0.02); m.scale.setScalar(s); m.rotation.y += dt * 5; m.userData.orb.rotation.y -= dt * 9; }); holes.forEach((m, key) => { if (!hs.has(key)) { scene.remove(m); holes.delete(key); } });
    const s = lastSnap.b; satchel.visible = !!s && s[3] < 2; if (satchel.visible) { const c = s[2] && chars.get(s[2]); satchel.position.set(c ? c.x : s[0], c ? c.y + 1.75 : 0, c ? c.z : s[1]); satchel.scale.setScalar(c ? 0.6 : 1); satchel.rotation.y += dt * 1.2; }
  }
  let camClose = false;
  function camera(dt) {
    const m = MAPS[worldI], p = lastSnap && lastSnap.by.get(me); let T = null, yaw = look.yaw, pitch = look.pitch, fov = 60; const port = cam.aspect < 1;
    if (p && p[7]) T = { x: pred.x + off.x, y: pred.y + off.y, z: pred.z + off.z, st: stance }; else { const list = [...chars.entries()].filter(([, c]) => c.alive && c.team === tm(me)); if (list.length) { const c = list[spec % list.length][1]; T = { x: c.x, y: c.y, z: c.z, st: c.st }; $('#opSpec').textContent = 'Watching ' + nm(list[spec % list.length][0]) + '. Tap to switch.'; } } if (!T) { const c = chars.get(me); T = c ? { x: c.x, y: c.y, z: c.z, st: 0 } : { x: 0, y: 6, z: 0, st: 0 }; } $('#opSpec').hidden = !!(p && p[7]);
    camera.h = lerp(camera.h == null ? 1.6 : camera.h, [1.62, 1.12, 0.55][T.st], Math.min(1, dt * 10)); const d = dirOf(yaw, pitch), rx = Math.cos(yaw), rz = -Math.sin(yaw); let bx, by, bz; camClose = false;
    if (p && p[7] && scoped()) { bx = T.x; by = T.y + EYE[stance]; bz = T.z; fov = WEAPONS[1].zoom; } else {
      const ads = p && p[7] && btns.aim, back = ads ? 1.5 : port ? 3.1 : 2.6, side = port ? 0.42 : 0.55, hy = T.y + camera.h + 0.12; if (ads) fov = WEAPONS[wep].zoom; const s = OPS.rayWorld(m.boxes, T.x, hy, T.z, rx, 0, rz, side + 0.2) - 0.2, sx = T.x + rx * Math.max(0, s), sz = T.z + rz * Math.max(0, s), r = Math.max(0.05, OPS.rayWorld(m.boxes, sx, hy, sz, -d[0], -d[1], -d[2], back + 0.25) - 0.25); bx = sx - d[0] * r; by = hy - d[1] * r; bz = sz - d[2] * r; camClose = r < 0.75;
    }
    if (port && fov > 30) fov *= 1.22; shake = Math.max(0, shake - dt * 0.8); cam.position.set(bx + rand(-1, 1) * shake, by + rand(-1, 1) * shake, bz + rand(-1, 1) * shake); cam.rotation.set(pitch, yaw, 0, 'YXZ'); if (Math.abs(cam.fov - fov) > 0.1) { cam.fov = lerp(cam.fov, fov, Math.min(1, dt * (scoped() ? 30 : 12))); cam.updateProjectionMatrix(); }
  }
  const v3 = new THREE.Vector3();
  function hud(dt) {
    const s = lastSnap; if (!s || !mine) return; const p = s.by.get(me); if (!p) return; const W = innerWidth, HH = innerHeight, set = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
    set('#opTime', s.b && s.b[3] === 1 ? '⚠ ' + s.b[4] : Math.floor(Math.max(0, s.c) / 60) + ':' + String(Math.floor(Math.max(0, s.c) % 60)).padStart(2, '0')); $('#opTime').classList.toggle('hot', !!(s.b && s.b[3] === 1)); set('#opS0', String(s.sc[0])); set('#opS1', String(s.sc[1])); [0, 1].forEach(t => set('#opA' + t, '●'.repeat(s.p.filter(q => q[8] === t && q[7]).length) + '○'.repeat(s.p.filter(q => q[8] === t && !q[7]).length)));
    set('#opHp', String(p[6])); $('#opHpBar').style.width = Math.min(100, p[6]) + '%'; $('#opHpBar').style.background = p[6] > 60 ? '#8fd17a' : p[6] > 30 ? '#f0c052' : '#e5604c'; set('#opAmmo', mine[6] && mine[9] === wep ? 'Reloading' : `${mine[9] === wep ? mine[3] : ''} / ${mine[9] === wep ? mine[4] : ''}`); set('#opPk', fmt(POCKETS - p[15]) + ' pockets'); set('#opNadeN', String(mine[5]));
    [0, 1, 2].forEach(i => { const b = $(`[data-b=w${i}]`); b.classList.toggle('on', i === wep); b.classList.toggle('dry', !mine[13][i]); }); $('[data-b=aim]').classList.toggle('on', btns.aim); set('#opStT', ['Stand', 'Crouch', 'Prone'][stance]);
    const rk = OPS.risk(mine[10]), rb = $('[data-b=reach]'); rb.style.setProperty('--k', mine[11] > 0 ? 1 - mine[11] / 1.1 : 0); rb.classList.toggle('hot', rk > 0); set('#opRisk', rk ? Math.round(rk * 100) + '% hole' : 'safe'); $('#opCamp').hidden = !(mine[14] > 0.55 && p[7] && phase === 'live'); $('#opCamp').textContent = mine[14] >= 1 ? 'Rattling! Move' : 'Pockets settling. Keep moving';
    const u = mine[8], ub = $('[data-b=use]'); ub.hidden = !u || !p[7]; if (u) { set('#opUseT', u === 1 ? 'Hold to plant' : 'Hold to disarm'); ub.style.setProperty('--k', mine[7] / (u === 1 ? 3 : 4)); } $('#opObj').hidden = !s.b; if (s.b) set('#opObj', s.b[3] === 1 ? (s.b[5] === p[8] ? 'Guard the satchel' : 'Disarm the satchel') : s.b[2] === me ? 'Plant it in their camp' : s.b[2] ? (tm(s.b[2]) === p[8] ? 'Escort ' + nm(s.b[2]) : 'Stop the carrier') : 'Get the satchel');
    if (p[7]) $('#opDead').hidden = true; $('#opScope').hidden = !scoped(); $('#opX').hidden = scoped() || !p[7]; const sp = 8 + (btns.aim ? 0 : 9) + recoil * 12 + (Math.hypot(pred.vx, pred.vz) > 1 ? 6 : 0); $('#opX').style.setProperty('--g', sp + 'px'); $('#opX').classList.toggle('foe', onTarget && !!p[7]); root.classList.toggle('opLow', p[7] && p[6] <= 30);
    if (!$('#opBoard').hidden) paintBoard();
    // name tags and speech bubbles
    chars.forEach((c, id) => { const want = c.team === tm(me) && id !== me && c.alive; if (want && !c.tag) { c.tag = document.createElement('div'); c.tag.className = 'opTag'; c.tag.textContent = nm(id); $('#opTags').appendChild(c.tag); } if (!c.tag) return; if (!want) { c.tag.remove(); c.tag = null; return; } v3.set(c.x, c.y + H[c.st] + 0.32, c.z).project(cam); const vis = v3.z < 1 && Math.abs(v3.x) < 1.1; c.tag.style.display = vis ? '' : 'none'; if (vis) c.tag.style.transform = `translate(-50%,-100%) translate(${(v3.x + 1) / 2 * W}px,${(1 - v3.y) / 2 * HH}px)`; });
    root.querySelectorAll('.opTag').forEach(t => { if (![...chars.values()].some(c => c.tag === t)) t.remove(); });
    bubbles = bubbles.filter(b => { b.t -= dt; const c = chars.get(b.id); if (b.t <= 0 || !c) { b.el.remove(); return false; } v3.set(c.x, c.y + H[c.st || 0] + 0.5, c.z).project(cam); const vis = v3.z < 1 && Math.abs(v3.x) < 1; b.el.style.display = vis ? '' : 'none'; if (vis) b.el.style.transform = `translate(-50%,-100%) translate(${clamp((v3.x + 1) / 2 * W, 90, W - 90)}px,${Math.max(56, (1 - v3.y) / 2 * HH)}px)`; return true; });
    if ((radarAt -= dt) <= 0) { radarAt = 0.05; radar(s, p); }
  }
  function radar(s, p) {
    const c = $('#opRadar'), g = c.getContext('2d'), R = c.width / 2, z = 1.05, x0 = p[7] ? pred.x : cam.position.x, z0 = p[7] ? pred.z : cam.position.z; g.clearRect(0, 0, c.width, c.width); g.save(); g.beginPath(); g.arc(R, R, R - 2, 0, 7); g.clip(); g.fillStyle = 'rgba(12,16,12,.8)'; g.fillRect(0, 0, c.width, c.width); g.translate(R, R); g.rotate(look.yaw); g.scale(z, z); g.drawImage(radarImg, -(x0 + OPS.MW / 2) * 4, -(z0 + OPS.MD / 2) * 4); g.restore();
    const dot = (x, y, col, r, sq) => { const dx = (x - x0) * 4 * z, dy = (y - z0) * 4 * z, ca = Math.cos(look.yaw), sa = Math.sin(look.yaw); let X = dx * ca - dy * sa, Y = dx * sa + dy * ca; const l = Math.hypot(X, Y); if (l > R - 9) { if (!sq && r < 5) return; X *= (R - 9) / l; Y *= (R - 9) / l; } g.fillStyle = col; g.beginPath(); if (sq) g.rect(R + X - r, R + Y - r, r * 2, r * 2); else g.arc(R + X, R + Y, r, 0, 7); g.fill(); };
    if (s.b && s.b[3] < 2) { dot(s.b[0], s.b[1], '#ffd24a', 6, 1); const e = MAPS[worldI].bases[1 - p[8]]; dot(e.x, e.z, 'rgba(255,255,255,.5)', 6, 1); } for (const q of s.p) if (q[7] && q[0] !== me) { if (q[8] === p[8]) dot(q[1], q[2], TCOL[p[8]], 5); else if (q[12] || q[19]) dot(q[1], q[2], q[19] ? '#ff4fd0' : '#ff5a4a', 6); } s.h.forEach(h => dot(h[0], h[1], '#8d5bff', 9));
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(R, R - 9); g.lineTo(R + 6, R + 7); g.lineTo(R - 6, R + 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.beginPath(); g.arc(R, R, R - 2, 0, 7); g.stroke();
  }
  function frame(t) {
    raf = requestAnimationFrame(frame); const dt = Math.min(0.25, (t - last) / 1000 || 0.016); last = t;
    if (soloRoom && $('#opPause').hidden) { soloAcc = Math.min(0.3, soloAcc + dt); while (soloAcc >= 0.05 && soloRoom) { soloAcc -= 0.05; soloRoom.step(0.05); } }
    if (screen === 'game' && lastSnap) {
      const k = Math.exp(-dt * 14); off.x *= k; off.y *= k; off.z *= k; if ($('#opPause').hidden || !soloRoom) { control(dt); if ((sendAt -= dt) <= 0 && outQ.length && net) { sendAt = soloRoom ? 0 : 0.033; net.send({ t: 'i', a: outQ.splice(0, 12) }); } } people(dt); camera(dt); stepFx(dt); hud(dt); proximity(dt);
    } else if (stage && stage.visible) {
      const port = cam.aspect < 1, menu = screen === 'menu', a = t * 0.00022; stage.position.set(0, OPS.floorAt(MAPS[worldI], 0, 14.2), 14.2); stageChars.forEach((c, i) => { pose(c, { speed: 0, dir: 1, pitch: i ? -0.1 : -0.22, st: 0, alive: true, w: i % 3 }, dt, true); c.g.rotation.y = (i ? 0 : Math.sin(a * 3) * 0.6) + Math.PI; }); cam.position.set(0, 1.35, stage.position.z + (port ? 3.6 : 3)); cam.rotation.set(-0.06, 0, 0); cam.fov = 42; const fx = port ? 0 : -0.26, fy = port ? 0.24 : 0; cam.setViewOffset(innerWidth, innerHeight, fx * innerWidth, fy * innerHeight, innerWidth, innerHeight); cam.updateProjectionMatrix(); stage.userData.off = true;
    }
    if (screen === 'game' && cam.view) { cam.clearViewOffset(); } renderer.render(scene, cam);
  }
  function fit() { if (!renderer) return; const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }

  function build() {
    root = document.createElement('div'); root.id = 'ops'; root.hidden = true;
    const B = (b, cls, t, extra = '') => `<button type="button" class="opB ${cls}" data-b="${b}">${t}</button>${extra}`;
    root.innerHTML = `<canvas id="opCv"></canvas>
    <div id="opMenu" class="opPane" hidden><button type="button" class="opGhost" id="opBack">‹ Back to games</button><h1>Pocket Ops</h1><p class="opLead">Five on five. One life a round. An unreasonable number of pockets.</p>
      <label class="opName">Your name<input id="opName" maxlength="14" autocomplete="nickname" placeholder="Player"></label><div class="opCastT">Choose your explorer</div><div id="opCast" class="opCast"></div>
      <div class="opRow"><button type="button" class="opGo" id="opQuick">Play online</button><button type="button" class="opAlt" id="opSolo">Solo with bots</button></div>
      <div class="opRow" id="opFriends"><button type="button" class="opAlt" id="opPriv">New private room</button><form id="opJoin"><input id="opJoinC" maxlength="4" placeholder="Code" aria-label="Room code" autocapitalize="characters" autocomplete="off"><button class="opAlt">Join</button></form></div><p id="opStatus" role="status"></p>
      <details><summary>How to play</summary><ul><li><b>Phone:</b> left thumb moves, right thumb looks. Buttons also steer, so hold Fire and drag. Sideways works best.</li><li><b>Computer:</b> WASD, mouse, right-click to aim, 1 2 3 or Q to switch guns, C crouch, Z prone, R reload, G grenade, F reach, E plant, T chat.</li><li><b>Three guns, always:</b> the sniper owns the north lane, the rifle does everything, and the pistol draws fastest and lets you run faster.</li><li><b>Where you hit matters:</b> head, then heart, then chest. Thighs, arms and shins hurt less.</li><li><b>Reach</b> into a pocket for supplies. The first three are free. After that, each reach is more likely to open the pocket universe.</li><li><b>Proximity voice:</b> with your mic on, enemies within 24 metres hear you, louder up close and muffled through walls. You can turn it off in the match menu.</li><li><b>No camping:</b> sit in one small area and your pockets rattle, which puts you on the enemy radar. Snipers up in a nest get much longer, but their scope glints.</li></ul></details></div>
    <div id="opLobby" class="opPane" hidden><div class="opLTop"><button type="button" class="opGhost" id="opLeave">‹ Leave</button><span id="opCode"></span><button type="button" class="opGhost" id="opShare">Copy invite</button></div><div id="opResult" hidden></div><div id="opTeams"></div>
      <div class="opReadyBar"><button type="button" class="opGo" id="opReady">Ready up</button><p id="opNote"></p></div>
      <div class="opChat"><div class="opChatTop"><b>Lobby chat</b><button type="button" class="opMic" aria-pressed="false"><span>Mic off</span></button></div><div id="opChatLog" role="log" aria-live="polite"></div><form id="opChatF"><input id="opChatIn" maxlength="140" placeholder="Say something" aria-label="Chat message" autocomplete="off"><button class="opAlt">Send</button></form><p class="opFine">Voice goes straight between players' devices, so the people in your room can technically see your IP address. In a match your team always hears you, and so does any enemy standing close.</p></div><div id="opRules"></div></div>
    <div id="opHud" hidden><div id="opPad"></div><div id="opTags"></div><div id="opX"><i></i><i></i><i></i><i></i></div><div id="opHit" hidden></div><div id="opScope" hidden></div><div id="opDmgs"></div><div id="opStick" hidden><i></i></div>
      <div id="opTop"><span id="opA0" style="color:${TCOL[0]}"></span><b id="opS0" style="color:${TCOL[0]}">0</b><b id="opTime">0:00</b><b id="opS1" style="color:${TCOL[1]}">0</b><span id="opA1" style="color:${TCOL[1]}"></span></div><div id="opObj" hidden></div>
      <div id="opLeft"><canvas id="opRadar" width="208" height="208"></canvas><div id="opOrd"><button type="button" data-o="follow">Follow</button><button type="button" data-o="hold">Hold</button><button type="button" data-o="attack">Attack</button></div><div id="opGChat"></div></div>
      <div id="opRight"><button type="button" id="opPauseB" aria-label="Menu">☰</button><button type="button" id="opBoardB">Scores</button><button type="button" id="opChatB">Chat</button></div><div id="opFeed"></div><div id="opMedals"></div><div id="opBan"></div><div id="opMid"></div><div id="opZone"></div><div id="opCamp" hidden></div><div id="opNear" hidden></div><div id="opDead" hidden></div><button type="button" id="opSpec" hidden></button>
      <div id="opStat"><div class="hp"><b id="opHp">100</b><span><i id="opHpBar"></i></span></div><b id="opAmmo"></b><small id="opPk"></small></div>
      <div id="opGuns">${B('w0', 'gun', 'Rifle')}${B('w1', 'gun', 'Sniper')}${B('w2', 'gun', 'Pistol')}</div>
      <div id="opBtns">${B('fire', 'fire', 'Fire')}${B('aim', 'aim', 'Aim')}${B('reload', 'rl', 'Reload')}${B('st', 'st', '<span id="opStT">Stand</span>')}${B('nade', 'nade', 'Nade<small id="opNadeN">2</small>')}${B('reach', 'reach', 'Reach<small id="opRisk">safe</small>')}</div>${B('use', 'use', '<span id="opUseT">Hold</span>')}
      <form id="opGForm" hidden><input id="opGIn" maxlength="140" placeholder="Message your team" aria-label="Message your team" autocomplete="off"><button class="opAlt">Send</button><button type="button" class="opGhost" id="opGX">Close</button></form><div id="opBoard" hidden></div><div id="opVoid" hidden></div>
      <div id="opPause" hidden><div><h2>Paused</h2><p>${online ? 'Online matches keep going while this is open.' : ''}</p><label>Look speed <input type="range" id="opSens" min="0.4" max="2.2" step="0.1"></label><label class="ck"><input type="checkbox" id="opAuto"> Fire by itself when on target (touch, not sniper)</label><label class="ck"><input type="checkbox" id="opTalk"> Say the pocket line out loud</label><label class="ck"><input type="checkbox" id="opProx"> Proximity voice with nearby enemies</label><button type="button" class="opMic" aria-pressed="false"><span>Mic off</span></button><button type="button" class="opGo" id="opResume">Resume</button><button type="button" class="opAlt" id="opQuit">Leave match</button></div></div></div>`;
    document.body.appendChild(root); renderer = new THREE.WebGLRenderer({ canvas: $('#opCv'), antialias: true, powerPreference: 'high-performance' }); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, touch ? 1.6 : 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.type = THREE.PCFSoftShadowMap; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(60, 1, 0.05, 260);
    initCast(); initFx(); bindInput(); $('#opName').value = cfg.name; paintCast($('#opCast'), cfg.op, pickOp);
    const go = o => { audio(); cfg.name = $('#opName').value.trim().slice(0, 14) || cfg.name || (env.getName && env.getName()) || 'Player'; $('#opName').value = cfg.name; save(); over = null; connect(o); };
    $('#opQuick').onclick = () => go({}); $('#opSolo').onclick = () => go({ solo: true }); $('#opPriv').onclick = () => go({ priv: true }); $('#opJoin').onsubmit = e => { e.preventDefault(); const c = $('#opJoinC').value.trim().toUpperCase(); if (c.length === 4) go({ code: c }); else status('Room codes are four letters.'); };
    if (!online) { $('#opQuick').hidden = true; $('#opFriends').hidden = true; $('#opSolo').className = 'opGo'; status('This preview runs without a server, so it is solo only. Online play works on the live site.'); }
    $('#opBack').onclick = () => { stop(); onExit(); }; $('#opLeave').onclick = () => { leaveRoom(); show('menu'); }; $('#opQuit').onclick = () => { leaveRoom(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); show('menu'); }; $('#opResume').onclick = () => pause(false); $('#opPauseB').onclick = () => pause(true);
    $('#opShare').onclick = async () => { const u = location.origin + '/#ops=' + lob.code; try { if (touch && navigator.share) await navigator.share({ title: 'Pocket Ops', text: `Join my Pocket Ops room, code ${lob.code}`, url: u }); else { await navigator.clipboard.writeText(u); chat({ sys: 1, m: 'Invite link copied.' }); } } catch (e) { if (e.name !== 'AbortError') chat({ sys: 1, m: 'Send them this: ' + u }); } };
    $('#opReady').onclick = () => { audio(); over = null; if (window.speechSynthesis) speechSynthesis.getVoices(); const s = lob && lob.players.find(p => p.id === me); if (s) net.send({ t: 'ready', v: lob.phase !== 'lobby' || !s.ready }); }; $('#opTeams').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.a === 'team') net.send({ t: 'team' }); else { const id = +b.dataset.id; if (muted.has(id)) muted.delete(id); else muted.add(id); route(); paintLobby(); } };
    $('#opRules').onchange = e => { const k = e.target.dataset.k; if (k) net.send({ t: 'rules', [k]: k === 'bots' ? e.target.checked : +e.target.value }); }; $('#opChatF').onsubmit = e => { e.preventDefault(); audio(); const v = $('#opChatIn').value.trim(); if (v && net) net.send({ t: 'chat', m: v }); $('#opChatIn').value = ''; };
    $('#opGForm').onsubmit = e => { e.preventDefault(); const v = $('#opGIn').value.trim(); if (v && net) net.send({ t: 'chat', m: v, team: 1 }); $('#opGIn').value = ''; $('#opGIn').blur(); $('#opGForm').hidden = true; }; $('#opGX').onclick = () => { $('#opGForm').hidden = true; }; $('#opChatB').onclick = openChat; $('#opBoardB').onclick = () => { paintBoard(); $('#opBoard').hidden = !$('#opBoard').hidden; }; $('#opBoard').onclick = () => { $('#opBoard').hidden = true; }; $('#opSpec').onclick = () => { spec++; };
    $('#opOrd').onclick = e => { const o = e.target.dataset.o; if (o && net) net.send({ t: 'order', o }); }; root.querySelectorAll('.opMic').forEach(b => { b.onclick = voiceToggle; }); $('#opSens').value = cfg.sens; $('#opSens').oninput = e => { cfg.sens = +e.target.value; save(); }; $('#opAuto').checked = cfg.auto; $('#opAuto').onchange = e => { cfg.auto = e.target.checked; save(); }; $('#opProx').checked = cfg.prox; $('#opProx').onchange = e => { cfg.prox = e.target.checked; save(); }; $('#opTalk').checked = cfg.talk; $('#opTalk').onchange = e => { cfg.talk = e.target.checked; save(); };
    addEventListener('resize', () => running && fit());
  }
  function open(code) { if (!root) build(); root.hidden = false; document.body.classList.add('opOn'); running = true; stageKey = ''; show('menu'); last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); if (code && online) { $('#opJoinC').value = code; status(`Tap Join to enter room ${code}.`); } }
  function stop() { if (!running) return; running = false; cancelAnimationFrame(raf); leaveRoom(); releaseAll(); try { speechSynthesis.cancel(); } catch (e) { /* none */ } if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); root.hidden = true; document.body.classList.remove('opOn'); }
  return { open, stop, get dbg() { return { snap: lastSnap, me, pred, look, btns, stick, room: soloRoom, pockets: POCKETS, info: renderer && renderer.info.render, peers, screen, chars, setWep, lob, cam, setSt, off }; } };
}
