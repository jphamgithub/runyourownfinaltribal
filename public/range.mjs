/* Midway Marksman: a first-person carnival shooting booth in 3D (three.js).
   Self-contained: own DOM, own canvas, own storage key. Exports exactly one name. */
import * as THREE from 'three';

export function createRange(env) {
  const { onExit, getMe, demo } = env;
  const KEY = 'ryoft-range-v1';
  const ROUNDS = 3, ROUND_S = 30, AMMO = 14, STEP = 1 / 60;
  const STAR_AT = [250, 500, 800];
  const RANKS = [[0, 'Fair Visitor'], [300, 'Ring Tosser'], [700, 'Sharpshooter'], [1200, 'Midway Pro'], [1800, 'Carnival Star'], [2400, 'Legend of the Midway']];
  const PRIZES = [[0, '🎈', 'Balloon'], [350, '🦆', 'Plush Duck'], [800, '🧸', 'Teddy Bear'], [1300, '🐰', 'Big Bunny'], [1800, '🦄', 'Unicorn'], [2400, '🏆', 'Golden Trophy']];
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => 1 - Math.pow(1 - clamp(t), 3);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const mulberry = a => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const load = () => { try { return Object.assign({ best: 0, runs: 0, prizes: [], daily: null, assist: true, lefty: false, seen: 0 }, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { return { best: 0, runs: 0, prizes: [], daily: null, assist: true, lefty: false, seen: 0 }; } };
  let SV = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(SV)); } catch (e) { /* ignore */ } };
  const rankOf = n => RANKS.reduce((r, x) => (n >= x[0] ? x[1] : r), RANKS[0][1]);
  const sfx = n => { try { if (window.RYO && window.RYO.sfx) window.RYO.sfx(n); } catch (e) { /* ignore */ } };
  const reduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches || (window.RYO && window.RYO.calm); } catch (e) { return false; } };

  // ---------- state ----------
  let root, cv, renderer, scene, camera, running = false, raf = 0, lastT = 0, acc = 0, clock = 0, mode = 'menu', aspect = 1;
  let G = null, W = 800, H = 600, visHalf = 3.6, sc = 1, camZ = 8.5;
  const cross = { x: 0.5, y: 0.45 };             // 0..1 of the screen
  const keys = {};
  let front, host, gun, muzzle, wheel, bulbs = [], sign, targets = [], confetti = [], rng = Math.random, camT = 0, hostGroupMode = 'menu';
  let dragId = null, lastPX = 0, lastPY = 0, shake = 0, flash = 0, toastT = 0, bubbleT = 0, bubbleI = 0;
  const FACE = {};   // cached target textures

  // ---------- textures ----------
  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
  function faceTex(kind) {
    if (FACE[kind]) return FACE[kind];
    return (FACE[kind] = canvasTex(256, 256, (g, w) => {
      const c = w / 2; g.translate(c, c);
      const disc = (r, col) => { g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = col; g.fill(); };
      disc(126, '#2b2b36'); disc(118, '#e9edf3');
      if (kind === 'bull') { [[112, '#d7263d'], [88, '#fff'], [64, '#d7263d'], [40, '#fff'], [18, '#d7263d']].forEach(a => disc(a[0], a[1])); }
      else if (kind === 'duck') {
        disc(112, '#8fd3f4');
        g.fillStyle = '#ffd23f'; g.beginPath(); g.ellipse(-6, 22, 62, 46, 0, 0, 7); g.fill();
        g.beginPath(); g.arc(34, -26, 34, 0, 7); g.fill();
        g.fillStyle = '#ff8c1a'; g.beginPath(); g.moveTo(60, -28); g.lineTo(98, -20); g.lineTo(60, -10); g.closePath(); g.fill();
        g.fillStyle = '#e8b800'; g.beginPath(); g.ellipse(-22, 26, 30, 20, -.3, 0, 7); g.fill();
        g.fillStyle = '#222'; g.beginPath(); g.arc(42, -34, 5.5, 0, 7); g.fill();
        g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.moveTo(-90, 78); g.quadraticCurveTo(-40, 62, 0, 78); g.quadraticCurveTo(40, 94, 90, 78); g.stroke();
      } else if (kind === 'star') {
        disc(112, '#1b2a6b'); g.fillStyle = '#ffd23f'; g.beginPath();
        for (let i = 0; i < 10; i++) { const r = i % 2 ? 40 : 92, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill();
        g.strokeStyle = '#fff3b0'; g.lineWidth = 6; g.stroke();
      } else if (kind === 'gold') {
        disc(112, '#f5b82e'); disc(96, '#ffd966'); g.fillStyle = '#7a4b00'; g.font = '900 64px Georgia,serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('+4s', 0, -14);
        g.font = '700 30px Georgia,serif'; g.fillText('GOLDEN', 0, 38); g.fillText('TICKET', 0, 68);
      } else if (kind === 'clock') {
        disc(112, '#1fb5a8'); disc(80, '#f4fffd'); g.strokeStyle = '#124d49'; g.lineWidth = 9; g.lineCap = 'round';
        g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -52); g.moveTo(0, 0); g.lineTo(34, 18); g.stroke();
        g.fillStyle = '#124d49'; g.font = '800 26px Georgia,serif'; g.textAlign = 'center'; g.fillText('SLOW', 0, 106);
      } else if (kind === 'nogo') {
        disc(112, '#d7263d'); g.strokeStyle = '#fff'; g.lineWidth = 26; g.lineCap = 'round';
        g.beginPath(); g.moveTo(-52, -52); g.lineTo(52, 52); g.moveTo(52, -52); g.lineTo(-52, 52); g.stroke();
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
    }));
  }
  const woodTex = () => canvasTex(512, 512, (g, w) => { g.fillStyle = '#5a3a24'; g.fillRect(0, 0, w, w); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#6b452b' : '#5e3d26'; g.fillRect(0, i * 64, w, 62); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, i * 64 + 61, w, 3); for (let k = 0; k < 18; k++) { g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(Math.random() * w, i * 64 + Math.random() * 60, 60 + Math.random() * 90, 1.5); } } });
  const tentTex = (c1, c2) => canvasTex(512, 256, (g, w, h) => { const n = 16; for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? c1 : c2; g.fillRect(i * w / n, 0, w / n + 1, h); } const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,.35)'); gr.addColorStop(.6, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const skyTex = () => canvasTex(16, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0b0b2e'); gr.addColorStop(.55, '#3b1d63'); gr.addColorStop(.85, '#c2417a'); gr.addColorStop(1, '#ff9a5a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const emojiTex = e => canvasTex(128, 128, (g) => { g.font = '96px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, 64, 70); });
  const neonTex = () => canvasTex(1024, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
    const line = (t, y, col, glow, size) => { g.font = `900 ${size}px "Cinzel",Georgia,serif`; g.shadowColor = glow; g.shadowBlur = 28; g.fillStyle = col; for (let i = 0; i < 3; i++) g.fillText(t, w / 2, y); g.shadowBlur = 0; g.fillStyle = '#fff'; g.globalAlpha = .75; g.fillText(t, w / 2, y); g.globalAlpha = 1; };
    line('MIDWAY', 92, '#ff4fa3', '#ff2e93', 118); line('MARKSMAN', 200, '#4ff3ff', '#19d3ff', 96);
  });

  // ---------- host: Poppy, the barker ----------
  function buildHost() {
    const g = new THREE.Group();
    const M = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .6, metalness: 0 }, o));
    const skin = M(0xf1c3a1, { roughness: .5 }), red = M(0xc2102c, { roughness: .42, side: THREE.DoubleSide }), gold = M(0xf2c14e, { metalness: .7, roughness: .3 }), hairM = M(0x80281a, { roughness: .32 }), white = M(0xfff6ee), dark = M(0x2b1511), lip = M(0xd0243a, { roughness: .3 });
    const mk = (geo, mat, x = 0, y = 0, z = 0, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
    const prof = [[0.01, 0], [0.15, 0], [0.14, 0.12], [0.115, 0.24], [0.15, 0.35], [0.19, 0.45], [0.205, 0.51], [0.15, 0.57], [0.07, 0.585]].map(p => new THREE.Vector2(p[0], p[1]));
    const torso = mk(new THREE.LatheGeometry(prof, 24), red); torso.scale.z = .78;
    for (let i = 0; i < 3; i++) mk(new THREE.SphereGeometry(.014, 10, 8), gold, 0, .2 + i * .1, .165 - i * .004);
    mk(new THREE.TorusGeometry(.2, .008, 6, 28), gold, 0, .5, 0).rotation.x = Math.PI / 2;
    mk(new THREE.CylinderGeometry(.045, .05, .1, 14), skin, 0, .62, 0);
    const col = mk(new THREE.TorusGeometry(.065, .02, 8, 20), white, 0, .585, .01); col.rotation.x = Math.PI / 2;
    const head = new THREE.Group(); head.position.set(0, .8, 0); g.add(head);
    const skull = mk(new THREE.SphereGeometry(.16, 28, 22), skin, 0, 0, 0, head); skull.scale.set(1, 1.08, .98);
    const eyes = [], lids = [];
    [-1, 1].forEach(sd => {
      const e = mk(new THREE.SphereGeometry(.034, 14, 10), white, sd * .062, .02, .146, head); e.scale.z = .45;
      mk(new THREE.SphereGeometry(.021, 12, 10), M(0x4a2a1c), sd * .062, .02, .157, head).scale.z = .4;
      mk(new THREE.SphereGeometry(.0105, 8, 8), M(0x050505), sd * .062, .02, .163, head).scale.z = .4;
      const lid = mk(new THREE.SphereGeometry(.0365, 14, 10), skin, sd * .062, .02, .148, head); lid.scale.set(1, .03, .5); lids.push(lid);
      const la = mk(new THREE.TorusGeometry(.036, .0045, 5, 12, Math.PI), dark, sd * .062, .024, .163, head); la.rotation.z = 0; la.scale.z = .5;
      const br = mk(new THREE.BoxGeometry(.055, .009, .01), hairM, sd * .064, .068, .15, head); br.rotation.z = -sd * .22;
      mk(new THREE.SphereGeometry(.028, 12, 8), M(0xf08a8a, { transparent: true, opacity: .5 }), sd * .1, -.03, .135, head).scale.set(1, .7, .3);
      mk(new THREE.SphereGeometry(.014, 8, 8), gold, sd * .165, -.045, .0, head); mk(new THREE.SphereGeometry(.009, 8, 8), gold, sd * .165, -.07, .0, head);
      eyes.push(e);
    });
    mk(new THREE.SphereGeometry(.014, 10, 8), M(0xe6ae8a), 0, -.015, .16, head);
    const mouth = mk(new THREE.TorusGeometry(.04, .009, 8, 16, Math.PI), lip, 0, -.045, .152, head); mouth.rotation.z = Math.PI;
    mk(new THREE.SphereGeometry(.19, 24, 18), hairM, 0, .02, -.045, head).scale.set(1.05, 1.15, .95);
    mk(new THREE.SphereGeometry(.168, 24, 16, 0, Math.PI * 2, 0, Math.PI * .62), hairM, 0, .045, .005, head).scale.set(1.04, 1, 1.02);
    const bang = mk(new THREE.SphereGeometry(.085, 14, 10), hairM, -.05, .11, .115, head); bang.scale.set(1.6, .6, .6); bang.rotation.z = .35;
    const locks = [-1, 1].map(sd => { const p = new THREE.Group(); p.position.set(sd * .165, -.02, -.02); head.add(p); mk(new THREE.CapsuleGeometry(.05, .36, 6, 12), hairM, sd * .01, -.22, -.01, p); return p; });
    const hat = new THREE.Group(); hat.position.set(.06, .17, 0); hat.rotation.z = -.24; head.add(hat);
    mk(new THREE.CylinderGeometry(.085, .095, .13, 20), red, 0, .045, 0, hat); mk(new THREE.CylinderGeometry(.0975, .0975, .028, 20), gold, 0, -.005, 0, hat); mk(new THREE.CylinderGeometry(.145, .145, .014, 24), red, 0, -.03, 0, hat);
    const fea = mk(new THREE.ConeGeometry(.016, .22, 8), white, -.085, .1, .02, hat); fea.rotation.z = .9;
    const arm = sd => {
      const sh = new THREE.Group(); sh.position.set(sd * .205, .5, 0); g.add(sh);
      mk(new THREE.CapsuleGeometry(.04, .17, 6, 10), red, 0, -.12, 0, sh);
      const el = new THREE.Group(); el.position.set(0, -.25, 0); sh.add(el);
      mk(new THREE.CapsuleGeometry(.034, .13, 6, 10), red, 0, -.09, 0, el); mk(new THREE.CylinderGeometry(.037, .037, .02, 12), gold, 0, -.18, 0, el);
      mk(new THREE.SphereGeometry(.042, 12, 10), skin, 0, -.225, 0, el);
      return { sh, el };
    };
    const aL = arm(-1), aR = arm(1);
    g.traverse(o => { if (o.isMesh) o.castShadow = false; });
    const S = { wave: 0, waveT: 3, cheer: 0, groan: 0, blinkT: 2.5, blink: 0, wink: 0, jump: 0 };
    return {
      group: g, S,
      greet() { S.waveT = 2.6; S.wink = .5; }, cheer(d = 1.2) { S.cheer = d; }, groan(d = 1) { S.groan = d; },
      update(t, dt, look) {
        S.waveT -= dt; S.cheer = Math.max(0, S.cheer - dt); S.groan = Math.max(0, S.groan - dt); S.wink = Math.max(0, S.wink - dt);
        if (S.waveT < -8) S.waveT = 2.2;
        const wv = clamp(S.waveT > 0 ? Math.min(1, S.waveT * 2) : 0), ch = S.cheer > 0 ? 1 : 0, gr = S.groan > 0 ? 1 : 0;
        S.wave = lerp(S.wave, wv, clamp(dt * 8));
        const up = Math.max(S.wave, ch);
        aR.sh.rotation.z = lerp(.28, 2.55, up) + Math.sin(t * 2) * .02; aR.el.rotation.z = Math.sin(t * 11) * .55 * up; aR.el.rotation.x = lerp(-.9, 0, up);
        aL.sh.rotation.z = lerp(-.28, -2.6, ch); aL.el.rotation.x = lerp(-.9, -.1, ch) + gr * .3; aL.el.rotation.z = -Math.sin(t * 13) * .5 * ch;
        const bob = Math.sin(t * 1.7) * .006 + (ch ? Math.abs(Math.sin(t * 9)) * .05 : 0); g.position.y = (g.userData.baseY || 0) + bob * (g.scale.y || 1);
        head.rotation.y = lerp(head.rotation.y, look.x * .55, clamp(dt * 5)); head.rotation.x = lerp(head.rotation.x, -look.y * .25 + gr * .35, clamp(dt * 5)); head.rotation.z = Math.sin(t * .9) * .04 + (gr ? Math.sin(t * 14) * .06 : 0);
        locks.forEach((l, i) => { l.rotation.z = Math.sin(t * 1.5 + i) * .05 + (i ? -1 : 1) * .03; l.rotation.x = Math.sin(t * 1.1 + i * 2) * .04; });
        S.blinkT -= dt; if (S.blinkT < 0) { S.blink = .14; S.blinkT = 2.4 + Math.random() * 3; } S.blink = Math.max(0, S.blink - dt);
        lids[0].scale.y = lerp(.03, 1.05, S.blink > 0 ? 1 : 0); lids[1].scale.y = lerp(.03, 1.05, (S.blink > 0 || S.wink > 0) ? 1 : 0);
        mouth.scale.set(1 + ch * .2 + (S.wink > 0 ? .1 : 0), gr ? -.7 : 1 + ch * .3, 1); mouth.position.y = gr ? -.075 : -.045;
      },
    };
  }

  // ---------- scene ----------
  function buildScene() {
    scene = new THREE.Scene(); scene.background = skyTex(); scene.fog = new THREE.Fog(0x2a1245, 14, 46);
    camera = new THREE.PerspectiveCamera(52, 1, .1, 120);
    scene.add(new THREE.HemisphereLight(0xffd2e6, 0x2b1a3f, 1.1));
    const key = new THREE.PointLight(0xffe8c8, 90, 40, 1.5); key.position.set(0, 3.6, 12); scene.add(key);
    const fill = new THREE.PointLight(0x7fd7ff, 18, 18, 1.8); fill.position.set(-5, 2.8, 10); scene.add(fill);
    const fill2 = new THREE.PointLight(0xff7ab8, 18, 18, 1.8); fill2.position.set(5, 2.8, 10); scene.add(fill2);
    // floor
    const wt = woodTex(); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(6, 8);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 50), new THREE.MeshStandardMaterial({ map: wt, roughness: .8 })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -8); scene.add(floor);
    // stars + moon
    const sp = []; for (let i = 0; i < 220; i++) sp.push((Math.random() - .5) * 90, 8 + Math.random() * 30, -38 - Math.random() * 10);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: .22, sizeAttenuation: true, fog: false })));
    // ferris wheel far behind
    wheel = new THREE.Group(); wheel.position.set(7, 8.5, -26); scene.add(wheel);
    const wm = new THREE.MeshStandardMaterial({ color: 0xe8e0ff, emissive: 0x6b5bd6, emissiveIntensity: .6 });
    wheel.add(new THREE.Mesh(new THREE.TorusGeometry(7, .12, 8, 64), wm)); wheel.add(new THREE.Mesh(new THREE.TorusGeometry(4.2, .08, 8, 48), wm));
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, sp1 = new THREE.Mesh(new THREE.BoxGeometry(14, .07, .07), wm); sp1.rotation.z = a; if (i < 6) wheel.add(sp1);
      const gd = new THREE.Mesh(new THREE.SphereGeometry(.5, 12, 10), new THREE.MeshStandardMaterial({ color: [0xff5d8f, 0xffc857, 0x4ff3ff, 0x9d7bff][i % 4], emissive: [0xff5d8f, 0xffc857, 0x4ff3ff, 0x9d7bff][i % 4], emissiveIntensity: .8 })); gd.position.set(Math.cos(a) * 7, Math.sin(a) * 7, 0); gd.userData.gondola = 1; wheel.add(gd);
    }
    const legs = new THREE.Mesh(new THREE.BoxGeometry(.3, 9, .3), wm); legs.position.set(7 - 2, 4.3, -26.2); legs.rotation.z = .25; scene.add(legs); const legs2 = legs.clone(); legs2.position.x = 9; legs2.rotation.z = -.25; scene.add(legs2);
    // back wall: striped tent, with prize shelves
    const back = new THREE.Mesh(new THREE.PlaneGeometry(26, 6.2), new THREE.MeshStandardMaterial({ map: tentTex('#5a1530', '#e8d8c4'), roughness: .9, color: 0xb9a79a })); back.position.set(0, 3.1, -5); scene.add(back);
    const shelfMat = new THREE.MeshStandardMaterial({ color: 0x3e2517, roughness: .8 });
    
    // garlands of party lights across the back wall
    [[5.7, .5], [5.0, .35]].forEach(([y0, sag], gi) => { for (let i = 0; i <= 26; i++) { const u = i / 26, x = (u - .5) * 24, y = y0 - Math.sin(u * Math.PI * 3) * 0 - Math.sin(((u * 3) % 1) * Math.PI) * sag; const b = new THREE.Mesh(new THREE.SphereGeometry(.075, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: [0xffd26a, 0xff6fb0, 0x6ff0ff, 0xa58bff][(i + gi) % 4], emissiveIntensity: 1.3 })); b.position.set(x, y, -4.85); b.userData.garland = i; scene.add(b); } });
    // booth shell (front group is re-placed on resize)
    front = new THREE.Group(); scene.add(front);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(60, 1.0, 1.1), new THREE.MeshStandardMaterial({ map: (() => { const t = tentTex('#c2102c', '#fff1de'); t.repeat.set(5, 1); t.wrapS = THREE.RepeatWrapping; return t; })(), roughness: .6 })); counter.position.set(0, .5, 0); front.add(counter);
    const top = new THREE.Mesh(new THREE.BoxGeometry(60, .08, 1.3), new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: .4, metalness: .1 })); top.position.set(0, 1.03, -.05); front.add(top);
    const awn = new THREE.Mesh(new THREE.BoxGeometry(60, .2, 2.4), new THREE.MeshStandardMaterial({ map: (() => { const t = tentTex('#c2102c', '#fff1de'); t.repeat.set(4, 1); t.wrapS = THREE.RepeatWrapping; return t; })(), roughness: .7 })); awn.position.set(0, 5.1, -.6); awn.rotation.x = .22; front.add(awn);
    bulbs = [];
    for (let i = -14; i <= 14; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.09, 10, 8), new THREE.MeshStandardMaterial({ color: 0xfff1c0, emissive: [0xffd26a, 0xff6fb0, 0x6ff0ff][((i % 3) + 3) % 3], emissiveIntensity: 1.2 })); b.position.set(i * .62, 4.88, .56); front.add(b); bulbs.push(b); }
    sign = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.4), new THREE.MeshBasicMaterial({ map: neonTex(), transparent: true, toneMapped: false })); sign.position.set(0, 6.2, -.9); front.add(sign);
    // rails, gun, host, confetti
    host = buildHost(); front.add(host.group);
    gun = new THREE.Group(); gun.scale.setScalar(.7); camera.add(gun); scene.add(camera);
    const gm = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .4, metalness: .3 }, o));
    const stock = new THREE.Mesh(new THREE.BoxGeometry(.13, .2, .55), gm(0x8a5a2b, { metalness: 0, roughness: .6 })); stock.position.set(0, -.04, -.1); stock.rotation.x = -.15; gun.add(stock);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(.045, .05, .75, 16), gm(0xc9d2dc)); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, .06, .5); gun.add(barrel);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(.052, .052, .08, 16), gm(0xd7263d)); stripe.rotation.x = Math.PI / 2; stripe.position.set(0, .06, .3); gun.add(stripe);
    const cork = new THREE.Mesh(new THREE.CylinderGeometry(.03, .034, .1, 12), gm(0xe3b778, { metalness: 0, roughness: .8 })); cork.rotation.x = Math.PI / 2; cork.position.set(0, .06, .92); gun.add(cork);
    const sight = new THREE.Mesh(new THREE.BoxGeometry(.015, .05, .03), gm(0x222222)); sight.position.set(0, .13, .8); gun.add(sight);
    muzzle = new THREE.Mesh(new THREE.SphereGeometry(.09, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff1a8, transparent: true, opacity: 0 })); muzzle.position.set(0, .06, 1.0); gun.add(muzzle);
    const cm = new THREE.BoxGeometry(.07, .07, .012);
    for (let i = 0; i < 70; i++) { const m = new THREE.Mesh(cm, new THREE.MeshBasicMaterial({ color: [0xff4fa3, 0xffd23f, 0x4ff3ff, 0x9d7bff, 0xffffff][i % 5], transparent: true })); m.visible = false; scene.add(m); confetti.push({ m, vx: 0, vy: 0, vz: 0, life: 0 }); }
    // rails for targets
    [0, 1, 2].forEach(i => { const r = new THREE.Mesh(new THREE.BoxGeometry(40, .07, .1), new THREE.MeshStandardMaterial({ color: 0x20202c, metalness: .5, roughness: .5 })); r.userData.rail = i; r.name = 'rail' + i; scene.add(r); });
    hostFacePrizes();
  }
  function hostFacePrizes() {
    // prize shelf on the back wall: unlocked prizes sit there as little cut-outs
    scene.children.filter(o => o.userData.prize).forEach(o => scene.remove(o));
    PRIZES.forEach((p, i) => {
      const got = SV.prizes.includes(i), s = new THREE.Mesh(new THREE.PlaneGeometry(.9, .9), new THREE.MeshBasicMaterial({ map: emojiTex(p[1]), transparent: true, opacity: got ? 1 : .18, color: got ? 0xffffff : 0x222233 }));
      s.position.set((i - (PRIZES.length - 1) / 2) * 1.5, 5.3, -4.9); s.userData.prize = 1; s.userData.sw = i * .7; scene.add(s);
    });
  }

  // ---------- layout ----------
  function layout() {
    if (!root) return;
    W = root.clientWidth || innerWidth; H = root.clientHeight || innerHeight; aspect = W / H;
    renderer.setSize(W, H, false); camera.aspect = aspect;
    sc = clamp(1.25 / Math.pow(aspect, .7), 1.2, 1.9); gun.scale.setScalar(aspect > 1 ? .5 : .68);
    camera.fov = aspect < 1 ? 56 : 52; camera.updateProjectionMatrix();
    camZ = 8.6;
    const dLane = camZ + 2.4, ht = Math.tan(camera.fov * Math.PI / 360);
    visHalf = dLane * ht * aspect;
    front.position.z = camZ - 3.4; wheel.position.x = aspect < 1 ? 1.2 : 7;
    host.group.userData.baseY = 1.05;
    placeHost(true);
    scene.children.filter(o => /^rail/.test(o.name)).forEach(r => { const L = laneOf(r.userData.rail); r.position.set(0, L.y - .46 * sc - .22 * sc, L.z); });
    const hh = Math.tan(camera.fov * Math.PI / 360) * 1.2;
    gun.userData.pos = [clamp(hh * aspect * .42, .1, .4), -hh * .82, -1.2];
  }
  function laneOf(i) { return { y: 2.15 + (i - 1) * .98 * sc, z: -1.4 - i * 1.0, speedT: [3.3, 4.3, 5.4][i], dir: i % 2 ? -1 : 1 }; }
  function placeHost(snap) {
    const menu = mode === 'menu' || mode === 'card';
    const port = aspect < .8;
    const hostHalf = 3.6 * Math.tan(camera.fov * Math.PI / 360) * aspect, tx = menu ? (port ? 0 : -hostHalf * .5) : -(hostHalf * .8), ts = menu ? (port ? 1.55 : 1.9) : (port ? .0 : .85), tz = menu ? -.2 : -1.2;
    const g = host.group;
    if (snap) { g.position.set(tx, g.userData.baseY, tz); g.scale.setScalar(Math.max(ts, .001)); g.userData.tx = tx; g.userData.ts = ts; g.userData.tz = tz; } else { g.userData.tx = tx; g.userData.ts = ts; g.userData.tz = tz; }
  }

  // ---------- targets ----------
  const KINDS = [['duck', 38], ['bull', 22], ['star', 13], ['nogo', 14], ['gold', 4.5], ['clock', 4.5]];
  const VAL = { duck: 10, bull: 20, star: 30, gold: 100, clock: 25, nogo: 0 };
  function pickKind() { const r = G.rng() * (KINDS.reduce((a, k) => a + k[1], 0) + (G.round - 1) * 4); let a = 0; for (const k of KINDS) { a += k[1] + (k[0] === 'nogo' ? (G.round - 1) * 4 : 0); if (r < a) return k[0]; } return 'duck'; }
  function makeTarget(kind, lane) {
    const L = laneOf(lane), g = new THREE.Group(), s = sc * (kind === 'gold' ? .8 : kind === 'bull' ? 1.05 : 1);
    const pivot = new THREE.Group(); g.add(pivot);
    const mat = new THREE.MeshStandardMaterial({ map: faceTex(kind), roughness: .45, metalness: .25 });
    const d = new THREE.Mesh(new THREE.CircleGeometry(.44, 40), mat); d.position.set(0, .46, 0); pivot.add(d);
    const back = new THREE.Mesh(new THREE.CircleGeometry(.44, 28), new THREE.MeshStandardMaterial({ color: 0x9aa3b3, metalness: .5, roughness: .5 })); back.position.set(0, .46, -.01); back.rotation.y = Math.PI; pivot.add(back);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .5, 8), new THREE.MeshStandardMaterial({ color: 0x7a5a3a })); st.position.set(0, .0, -.02); pivot.add(st);
    g.scale.setScalar(s); scene.add(g);
    const x0 = L.dir > 0 ? -(visHalf + .9 * s) : (visHalf + .9 * s);
    g.position.set(x0, L.y - .46 * sc, L.z + .05);
    const T = { g, pivot, kind, lane, r: .44 * s, vx: L.dir * 2 * (visHalf + 1.1) / (L.speedT / (1 + .22 * (G.round - 1))), state: 'live', t: 0, spin: kind === 'star' ? 1 : 0, bobP: G.rng() * 6, cx: x0 };
    targets.push(T); return T;
  }
  function spawnLane(i) {
    const L = laneOf(i), last = G.last[i];
    const gap = (1.5 + G.rng() * 2.1) * sc * (1 + (G.round === 3 ? -.12 : 0));
    if (last && Math.abs(last.g.position.x - (L.dir > 0 ? -(visHalf + .9) : (visHalf + .9))) < gap) return;
    G.last[i] = makeTarget(pickKind(), i);
  }
  function killTarget(T) { scene.remove(T.g); T.g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); T.state = 'gone'; }

  // ---------- game flow ----------
  function newRun(daily) {
    const seed = daily ? 'range-' + today() : 'r' + Math.random();
    G = { daily: daily ? today() : null, rng: mulberry(hashStr(seed)), round: 0, score: 0, total: 0, rounds: [], streak: 0, best: 0, hits: 0, shots: 0, time: ROUND_S, ammo: AMMO, slow: 0, last: [null, null, null], over: false, phase: 'count', cdown: 3.4, fireCd: 0, roundScore: 0, roundHits: 0, roundShots: 0, bonus: 0, nogo: 0 };
    nextRound();
  }
  function nextRound() {
    targets.forEach(killTarget); targets = []; G.round++; G.time = ROUND_S; G.ammo = AMMO; G.slow = 0; G.last = [null, null, null]; G.roundScore = 0; G.roundHits = 0; G.roundShots = 0; G.phase = 'count'; G.cdown = 3.4; G.streak = 0;
    mode = 'play'; placeHost(false); hud(); say(['Eyes on the prize, hon!', 'Fourteen corks. Make them count.', 'Go on, show me what you’ve got.'][G.round - 1] || 'Step right up!'); host.greet();
    document.querySelector('#rangec .rgBig') && (document.querySelector('#rangec .rgBig').textContent = '');
  }
  const mult = () => Math.min(5, 1 + Math.floor(G.streak / 3));
  function pop(txt, T, cls) {
    const el = document.createElement('i'); el.className = 'rgPop ' + (cls || ''); el.textContent = txt;
    const v = new THREE.Vector3(); if (T) { T.g.getWorldPosition(v); v.y += .5 * sc; } else v.set(0, 2, 0);
    v.project(camera); el.style.left = ((v.x * .5 + .5) * W) + 'px'; el.style.top = ((-v.y * .5 + .5) * H) + 'px'; root.querySelector('#rgFx').appendChild(el); setTimeout(() => el.remove(), 1000);
  }
  function burst(T, n = 14) {
    if (reduced()) return; const v = new THREE.Vector3(); T.g.getWorldPosition(v); v.y += .46 * sc; let k = 0;
    for (const c of confetti) { if (c.life > 0) continue; c.life = .9 + Math.random() * .4; c.m.visible = true; c.m.position.copy(v); c.vx = (Math.random() - .5) * 5; c.vy = 2 + Math.random() * 4; c.vz = (Math.random() - .2) * 3; c.m.material.opacity = 1; if (++k >= n) break; }
  }
  function say(t, ms = 3600) { const b = root && root.querySelector('#rgBubble'); if (!b) return; b.textContent = t; b.classList.add('on'); clearTimeout(bubbleT); bubbleT = setTimeout(() => b.classList.remove('on'), ms); }
  function fire() {
    if (!G || mode !== 'play' || G.phase !== 'go' || G.fireCd > 0 || G.ammo <= 0) return;
    G.fireCd = .16; G.ammo--; G.shots++; G.roundShots++; sfx('pop'); flash = 1; shake = .5; gun.userData.rec = 1;
    const px = cross.x * W, py = cross.y * H, ht = Math.tan(camera.fov * Math.PI / 360), assist = SV.assist ? 1.32 : 1.04;
    let best = null, bd = 1e9; const v = new THREE.Vector3();
    for (const T of targets) {
      if (T.state !== 'live') continue;
      T.g.getWorldPosition(v); v.y += .46 * sc * (T.g.scale.x / sc); const dist = camera.position.distanceTo(v), p = v.clone().project(camera);
      const sx = (p.x * .5 + .5) * W, sy = (-p.y * .5 + .5) * H, rpx = T.r * (H / 2) / (ht * dist), dd = Math.hypot(sx - px, sy - py);
      if (dd <= rpx * assist && dist < bd) { bd = dist; best = { T, dd, rpx }; }
    }
    if (best) hit(best.T, best.dd / best.rpx); else {
      G.streak = 0; G.misses = (G.misses || 0) + 1; sfx('whoosh'); pop('miss', null, 'miss'); const p = root.querySelector('#rgFx'), d = document.createElement('i'); d.className = 'rgRing miss'; d.style.left = px + 'px'; d.style.top = py + 'px'; p.appendChild(d); setTimeout(() => d.remove(), 500);
    }
    if (G.ammo <= 0) G.endSoon = .9;
    hud();
  }
  function hit(T, rel) {
    T.state = 'down'; T.t = 0; G.hits++; G.roundHits++;
    let pts = VAL[T.kind], txt = '';
    if (T.kind === 'nogo') {
      G.streak = 0; G.time = Math.max(0, G.time - 3); G.nogo++; pts = -20; sfx('bad'); pop('NO-GO  −3s', T, 'bad'); host.groan(1.1); say(['Oh, honey, not the red one!', 'Ouch! Careful with that trigger finger.'][G.nogo % 2]);
      G.score = Math.max(0, G.score + pts); G.roundScore = Math.max(0, G.roundScore + pts); shake = 1; burst(T, 8);
    } else {
      G.streak++; const m = mult(); if (T.kind === 'bull' && rel < .35) { pts = 50; txt = 'BULLSEYE '; }
      if (T.kind === 'gold') { G.time = Math.min(ROUND_S + 8, G.time + 4); sfx('coin'); host.cheer(1.2); say('Golden ticket! You lucky thing!'); }
      else if (T.kind === 'clock') { G.slow = 5; sfx('magic'); pop('SLOW-MO', T, 'good'); }
      else sfx(T.kind === 'bull' && pts > 20 ? 'coin' : 'hit');
      pts *= m; G.score += pts; G.roundScore += pts; pop(`${txt}+${pts}${m > 1 ? ' ×' + m : ''}`, T, pts >= 100 ? 'gold' : ''); burst(T, T.kind === 'gold' ? 30 : 14);
      if (G.streak > G.best) G.best = G.streak;
      if (G.streak && G.streak % 3 === 0 && m > 1) { sfx('good'); pop(`COMBO ×${m}`, null, 'combo'); host.cheer(.9); }
      if (G.streak === 6) say('Look at you go! Don’t stop now.');
      if (G.streak === 12) say('Somebody call the newspaper!');
    }
    hud();
  }
  function endRound() {
    G.phase = 'done'; const left = G.ammo * 8; G.bonus += left; G.score += left;
    const stars = G.roundScore >= STAR_AT[2] ? 3 : G.roundScore >= STAR_AT[1] ? 2 : G.roundScore >= STAR_AT[0] ? 1 : 0;
    G.rounds.push({ score: G.roundScore + left, stars, hits: G.roundHits, shots: G.roundShots, left });
    if (stars >= 2) host.cheer(1.6); sfx(stars ? 'win' : 'lose');
    if (G.round >= ROUNDS) return finish();
    mode = 'card'; showCard('round');
  }
  function finish() {
    G.over = true; const tot = G.score, newBest = tot > SV.best; SV.runs++; if (newBest) SV.best = tot;
    const won = []; PRIZES.forEach((p, i) => { if (tot >= p[0] && !SV.prizes.includes(i)) { SV.prizes.push(i); won.push(i); } });
    if (G.daily) { if (!SV.daily || SV.daily.date !== G.daily || tot > SV.daily.score) SV.daily = { date: G.daily, score: tot }; }
    save(); hostFacePrizes(); G.won = won; G.newBest = newBest; mode = 'card'; host.cheer(2.2); showCard('final'); postScore(tot);
  }
  async function postScore(score) {
    if (demo() || !getMe || !getMe()) return;
    try { await fetch('/api/range/score', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ mode: G.daily ? 'daily' : 'classic', day: G.daily || 'all', score }) }); } catch (e) { /* offline */ }
  }

  // ---------- simulation ----------
  function sim(dt) {
    clock += dt;
    if (mode === 'play' && G) {
      G.fireCd = Math.max(0, G.fireCd - dt);
      if (G.phase === 'count') { G.cdown -= dt; const n = Math.ceil(G.cdown - .4); const big = root.querySelector('#rgBig'); const txt = G.cdown > 3.0 ? `ROUND ${G.round}` : n > 0 ? String(n) : 'SHOOT!'; if (big.textContent !== txt) { big.textContent = txt; big.classList.remove('b'); void big.offsetWidth; big.classList.add('b'); if (n > 0 && G.cdown <= 3) sfx('blip'); if (n <= 0) sfx('good'); } if (G.cdown <= 0) { G.phase = 'go'; setTimeout(() => { if (G && G.phase === 'go') big.textContent = ''; }, 400); } }
      if (G.phase === 'go') {
        const slow = G.slow > 0 ? .45 : 1; G.slow = Math.max(0, G.slow - dt); G.time -= dt;
        for (let i = 0; i < 3; i++) spawnLane(i);
        if (G.time <= 0 || (G.endSoon !== undefined && (G.endSoon -= dt) <= 0)) { G.time = Math.max(0, G.time); G.endSoon = undefined; endRound(); }
        targets.forEach(T => { if (T.state === 'live') { T.g.position.x += T.vx * dt * slow; T.t += dt; } });
      }
      targets.forEach(T => {
        if (T.state === 'down') { T.t += dt; const k = ease(T.t / .22); T.pivot.rotation.x = -k * 1.5; T.g.position.y -= dt * .3 * clamp(T.t - .2); if (T.t > .9) killTarget(T); }
        if (T.state === 'live' && Math.abs(T.g.position.x) > visHalf + 2) killTarget(T);
        if (T.state === 'live') { T.pivot.rotation.z = Math.sin(clock * 3 + T.bobP) * .06; if (T.spin) T.pivot.rotation.y = Math.sin(clock * 5 + T.bobP) * 1.1; T.g.position.y += Math.sin(clock * 6 + T.bobP) * .0015; }
      });
      targets = targets.filter(T => T.state !== 'gone');
    } else {
      // attract: ducks and stars drift by behind the menu
      if (mode === 'menu' || mode === 'card') {
        if (!G || G.over || !G.rng) G = G && G.rng ? G : Object.assign(G || {}, { rng: Math.random, round: 1, last: [null, null, null], over: false });
        if (targets.length < 7 && Math.random() < dt * 2.2) { const i = (Math.random() * 3) | 0; const k = ['duck', 'duck', 'star', 'bull', 'gold'][(Math.random() * 5) | 0]; makeTarget(k, i); }
        targets.forEach(T => { if (T.state === 'live') { T.g.position.x += T.vx * dt * .55; T.pivot.rotation.z = Math.sin(clock * 3 + T.bobP) * .06; if (T.spin) T.pivot.rotation.y = Math.sin(clock * 5 + T.bobP) * 1.1; if (Math.abs(T.g.position.x) > visHalf + 2) killTarget(T); } });
        targets = targets.filter(T => T.state !== 'gone');
      }
    }
    confetti.forEach(c => { if (c.life <= 0) return; c.life -= dt; c.vy -= 9 * dt; c.m.position.x += c.vx * dt; c.m.position.y += c.vy * dt; c.m.position.z += c.vz * dt; c.m.rotation.x += dt * 9; c.m.rotation.y += dt * 7; c.m.material.opacity = clamp(c.life * 2); if (c.life <= 0) c.m.visible = false; });
    // keyboard crosshair
    const sp = 0.9 * dt; if (keys.ArrowLeft || keys.a) cross.x -= sp; if (keys.ArrowRight || keys.d) cross.x += sp; if (keys.ArrowUp || keys.w) cross.y -= sp; if (keys.ArrowDown || keys.s) cross.y += sp;
    cross.x = clamp(cross.x, .02, .98); cross.y = clamp(cross.y, .06, .86);
  }

  // ---------- render ----------
  function frame(now) {
    raf = requestAnimationFrame(frame); if (!running) return; const dt = Math.min(.1, (now - lastT) / 1000); lastT = now; acc += dt;
    while (acc >= STEP) { sim(STEP); acc -= STEP; }
    if (mode === 'card' && G && G.over === false) { /* idle */ }
    camT += dt; const dolly = reduced() ? 1 : ease(camT / 2.8);
    const cx = (cross.x - .5) * 2, cy = (cross.y - .5) * 2, menuish = mode === 'menu' || mode === 'card';
    const camY = lerp(1.15, 1.7, dolly), cz = camZ + (1 - dolly) * 7;
    camera.position.set(menuish ? Math.sin(clock * .35) * .35 : cx * .35, camY + (shake > 0 && !reduced() ? (Math.random() - .5) * shake * .05 : 0), cz);
    camera.lookAt(menuish ? Math.sin(clock * .35) * .2 : cx * .8, menuish ? 2.0 : 2.2 - cy * .35, -2);
    shake = Math.max(0, shake - dt * 3); flash = Math.max(0, flash - dt * 8);
    // gun aims at the crosshair
    const gp = gun.userData.pos || [.3, -.4, -1.2], rc = gun.userData.rec || 0; gun.userData.rec = Math.max(0, rc - dt * 7);
    gun.position.set(gp[0], gp[1] - rc * .03, gp[2] + rc * .22); gun.visible = mode === 'play' || mode === 'card' && false;
    const ray = new THREE.Vector3(cx, -cy, .5).unproject(camera).sub(camera.position).normalize(), tgt = camera.position.clone().addScaledVector(ray, 9);
    camera.updateMatrixWorld(); gun.lookAt(tgt); muzzle.material.opacity = flash * .9; muzzle.scale.setScalar(1 + flash);
    // host
    const hg = host.group, u = hg.userData, k = clamp(dt * 3.2);
    hg.position.x = lerp(hg.position.x, u.tx, k); hg.position.z = lerp(hg.position.z, u.tz, k); const ns = lerp(hg.scale.x, Math.max(u.ts, .001), k); hg.scale.setScalar(ns); hg.visible = ns > .05;
    host.update(clock, dt, { x: clamp((cross.x - .5) * 2 - (hg.position.x / Math.max(visHalf, 1)), -1, 1), y: cy });
    // life
    scene.children.forEach(o => { if (o.userData.garland !== undefined) o.material.emissiveIntensity = .6 + .9 * (.5 + .5 * Math.sin(clock * 3 + o.userData.garland * .9)); });
    bulbs.forEach((b, i) => { b.material.emissiveIntensity = .5 + .9 * (Math.sin(clock * 5 - i * .6) > .2 ? 1 : .15); });
    sign.material.opacity = .86 + Math.sin(clock * 9) * .06 * (Math.random() > .96 ? 4 : 1);
    wheel.rotation.z = clock * .08; wheel.children.forEach(o => { if (o.userData.gondola) o.rotation.z = -clock * .08; });
    scene.children.forEach(o => { if (o.userData.prize) o.position.y = 5.3 + Math.sin(clock * 1.4 + o.userData.sw) * .04; });
    // crosshair + hud
    const xh = root.querySelector('#rgX'); xh.style.transform = `translate(${cross.x * W}px,${cross.y * H}px)`; xh.classList.toggle('hide', mode !== 'play');
    if (mode === 'play' && G) hudTime();
    renderer.render(scene, camera);
  }

  // ---------- DOM ----------
  const CSS = `
#rangec{position:fixed;inset:0;z-index:60;background:#1a0b2e;color:#fff;font-family:system-ui,-apple-system,Segoe UI,sans-serif;touch-action:none;user-select:none;-webkit-user-select:none;overflow:hidden}
#rangec[hidden]{display:none}
body.rgOn>*:not(#rangec):not(#toast):not(#lcBtn):not(#lcPanel){visibility:hidden!important}
#rangec canvas#rgCv{position:absolute;inset:0;width:100%;height:100%;display:block}
#rangec.play canvas#rgCv{cursor:none}
#rangec button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
#rangec .rgTop{position:absolute;left:0;right:0;top:0;padding:calc(8px + env(safe-area-inset-top,0px)) 10px 0;display:flex;gap:8px;align-items:flex-start;pointer-events:none;z-index:4}
#rangec .rgTop>*{pointer-events:auto}
#rangec .rgBack{border:0;border-radius:999px;background:rgba(20,8,40,.72);padding:9px 14px;font-weight:700;backdrop-filter:blur(6px)}
#rangec .rgHud{flex:1;display:none;gap:6px;justify-content:center;align-items:center;pointer-events:none;flex-wrap:wrap}
#rangec.play .rgHud{display:flex}
#rangec .rgChip{background:rgba(20,8,40,.72);border:1px solid rgba(255,255,255,.18);border-radius:14px;padding:5px 11px;text-align:center;min-width:64px;backdrop-filter:blur(6px)}
#rangec .rgChip small{display:block;font-size:10px;letter-spacing:.14em;text-transform:uppercase;opacity:.7}
#rangec .rgChip b{font:900 22px Georgia,serif;font-variant-numeric:tabular-nums}
#rangec .rgChip.combo b{color:#ffd23f}
#rangec .rgTime{position:absolute;left:12px;right:12px;top:calc(62px + env(safe-area-inset-top,0px));height:7px;border-radius:9px;background:rgba(255,255,255,.15);overflow:hidden;z-index:3;display:none}
#rangec.play .rgTime{display:block}
#rangec .rgTime i{display:block;height:100%;background:linear-gradient(90deg,#4ff3ff,#ffd23f,#ff4fa3);transform-origin:left}
#rangec .rgCorks{position:absolute;left:12px;right:12px;bottom:calc(14px + env(safe-area-inset-bottom,0px));display:none;z-index:3;pointer-events:none;gap:3px;flex-wrap:wrap;max-width:46%}
#rangec.play .rgCorks{display:flex}
#rangec .rgCorks i{width:11px;height:22px;border-radius:4px 4px 3px 3px;background:linear-gradient(#f4d29c,#c08a45);box-shadow:0 0 0 1px rgba(0,0,0,.4)}
#rangec .rgCorks i.u{opacity:.18}
#rangec #rgX{position:absolute;left:0;top:0;width:0;height:0;z-index:3;pointer-events:none}
#rangec #rgX.hide{display:none}
#rangec #rgX svg{position:absolute;left:-26px;top:-26px;filter:drop-shadow(0 0 4px #000)}
#rangec #rgFire{position:absolute;bottom:calc(22px + env(safe-area-inset-bottom,0px));right:18px;width:96px;height:96px;border-radius:50%;border:4px solid #fff;background:radial-gradient(circle at 35% 30%,#ff7a8c,#d7263d 60%,#8e1226);font:900 18px Georgia,serif;letter-spacing:.08em;box-shadow:0 8px 22px rgba(0,0,0,.5),inset 0 -6px 12px rgba(0,0,0,.3);display:none;z-index:5;touch-action:none}
#rangec #rgFire:active{transform:scale(.94)}
#rangec.play #rgFire{display:block}
#rangec:has(.rgCard) #rgFire{display:none}
#rangec.lefty #rgFire{right:auto;left:18px}
#rangec.lefty .rgCorks{left:auto;right:12px;justify-content:flex-end}
#rangec #rgFx{position:absolute;inset:0;pointer-events:none;z-index:4;overflow:hidden}
#rangec .rgPop{position:absolute;transform:translate(-50%,-50%);font:900 26px Georgia,serif;color:#fff;text-shadow:0 2px 0 #7a1f4d,0 0 12px rgba(255,79,163,.8);animation:rgUp .95s ease-out forwards;white-space:nowrap}
#rangec .rgPop.bad{color:#ff6b6b;text-shadow:0 2px 0 #4a0a0a}#rangec .rgPop.gold{color:#ffd23f;font-size:34px}#rangec .rgPop.good{color:#4ff3ff}#rangec .rgPop.miss{font-size:16px;opacity:.8;left:50%!important}#rangec .rgPop.combo{font-size:38px;color:#ffd23f;left:50%!important;top:34%!important}
@keyframes rgUp{0%{opacity:0;transform:translate(-50%,-20%) scale(.6)}15%{opacity:1;transform:translate(-50%,-60%) scale(1.15)}100%{opacity:0;transform:translate(-50%,-190%) scale(1)}}
#rangec .rgRing{position:absolute;width:30px;height:30px;margin:-15px;border-radius:50%;border:3px solid rgba(255,255,255,.7);animation:rgRing .45s ease-out forwards}
@keyframes rgRing{to{transform:scale(2.2);opacity:0}}
#rangec #rgBig{position:absolute;left:0;right:0;top:34%;text-align:center;font:900 64px Georgia,serif;letter-spacing:.06em;z-index:4;pointer-events:none;color:#fff;text-shadow:0 4px 0 #7a1f4d,0 0 30px rgba(255,79,163,.9)}
#rangec #rgBig.b{animation:rgBig .9s ease-out}
@keyframes rgBig{0%{transform:scale(2.2);opacity:0}25%{transform:scale(1);opacity:1}100%{transform:scale(.92);opacity:.9}}
#rangec #rgBubble{position:absolute;left:50%;transform:translate(-50%,6px);top:calc(54px + env(safe-area-inset-top,0px));max-width:min(86vw,420px);background:#fff;color:#2a1240;border-radius:18px;padding:10px 16px;font:600 15px/1.3 Georgia,serif;box-shadow:0 8px 24px rgba(0,0,0,.4);opacity:0;transition:.25s;pointer-events:none;z-index:6;text-align:center}
#rangec #rgBubble.on{opacity:1;transform:translate(-50%,0)}
#rangec .rgMenu{position:absolute;inset:0;z-index:5;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;padding:0 16px calc(18px + env(safe-area-inset-bottom,0px));pointer-events:none;gap:10px;background:linear-gradient(transparent 38%,rgba(20,6,38,.82) 78%)}
#rangec.play .rgMenu,#rangec.card .rgMenu{display:none}
#rangec .rgMenu>*{pointer-events:auto}
#rangec #rgLogo{position:absolute;left:0;right:0;top:calc(52px + env(safe-area-inset-top,0px));text-align:center;z-index:4;pointer-events:none;line-height:.95}
#rangec #rgLogo span{display:block;font:900 clamp(34px,9vw,60px) Georgia,serif;letter-spacing:.12em;color:#fff;text-shadow:0 0 6px #ff4fa3,0 0 20px #ff2e93,0 0 44px #ff2e93;animation:rgNeon 3s infinite}
#rangec #rgLogo b{display:block;font:900 clamp(24px,6.6vw,44px) Georgia,serif;letter-spacing:.2em;color:#fff;text-shadow:0 0 6px #19d3ff,0 0 20px #19d3ff,0 0 40px #19d3ff}
#rangec.play #rgLogo,#rangec.card #rgLogo{display:none}
#rangec:not(.play) #rgBubble{top:calc(150px + env(safe-area-inset-top,0px))}
@keyframes rgNeon{0%,18%,22%,62%,100%{opacity:1}20%,60%{opacity:.55}}
#rangec .rgBtns{display:grid;grid-template-columns:1fr 1fr;gap:10px;width:min(440px,100%)}
#rangec .rgB{border:2px solid rgba(255,255,255,.85);border-radius:16px;padding:13px 10px;font-weight:800;background:rgba(36,14,64,.78);backdrop-filter:blur(6px);box-shadow:0 4px 0 rgba(0,0,0,.35)}
#rangec .rgB.big{grid-column:1/-1;font:900 22px Georgia,serif;letter-spacing:.08em;padding:16px;background:linear-gradient(180deg,#ff6f91,#d7263d);border-color:#fff}
#rangec .rgB.gold{background:linear-gradient(180deg,#ffd966,#d9962b);color:#3a2500}
#rangec .rgB:active{transform:translateY(2px);box-shadow:none}
#rangec .rgRank{font-size:13px;opacity:.85;text-align:center;text-shadow:0 1px 4px #000}
#rangec .rgCard{position:absolute;inset:0;z-index:7;display:grid;place-items:center;background:rgba(10,3,24,.66);padding:16px;backdrop-filter:blur(3px)}
#rangec .rgCard>div{width:min(440px,100%);max-height:92%;overflow:auto;background:linear-gradient(#2b1450,#1e0c3a);border:2px solid rgba(255,214,102,.7);border-radius:22px;padding:20px 18px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.6)}
#rangec .rgCard h2{margin:0 0 4px;font:900 26px Georgia,serif;color:#ffd966}
#rangec .rgCard p{margin:6px 0;opacity:.9;line-height:1.4}
#rangec .rgStars{font-size:38px;letter-spacing:6px;margin:6px 0}
#rangec .rgStars s{text-decoration:none;opacity:.2}
#rangec .rgRows{display:grid;grid-template-columns:1fr auto;gap:4px 12px;text-align:left;margin:10px 0;font-size:15px}
#rangec .rgRows b{text-align:right;font-variant-numeric:tabular-nums}
#rangec .rgShelf{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0}
#rangec .rgShelf div{background:rgba(255,255,255,.07);border-radius:14px;padding:10px 4px;font-size:12px}#rangec .rgShelf div span{display:block;font-size:34px}
#rangec .rgShelf .lock span{filter:grayscale(1) brightness(.3)}
#rangec .rgLb{list-style:none;padding:0;margin:8px 0;text-align:left}#rangec .rgLb li{display:flex;justify-content:space-between;padding:7px 10px;border-radius:10px}#rangec .rgLb li:nth-child(odd){background:rgba(255,255,255,.06)}#rangec .rgLb li.me{background:rgba(255,214,102,.2)}
#rangec .rgTabs{display:flex;gap:6px;justify-content:center;margin:8px 0}#rangec .rgTabs button{border:1px solid rgba(255,255,255,.4);background:none;border-radius:999px;padding:6px 14px}#rangec .rgTabs button.on{background:#ffd966;color:#3a2500;border-color:#ffd966}
#rangec label.rgOpt{display:flex;justify-content:space-between;align-items:center;gap:10px;background:rgba(255,255,255,.07);border-radius:12px;padding:10px 12px;margin:6px 0;text-align:left}
#rangec .rgNote{font-size:12px;opacity:.65}
#rangec button:focus-visible{outline:3px solid #4ff3ff;outline-offset:2px}
@media (max-width:600px){#rangec .rgHud .rgChip{min-width:54px;padding:4px 8px}#rangec .rgChip b{font-size:19px}#rangec #rgBig{font-size:48px}}
@media (prefers-reduced-motion:reduce){#rangec .rgPop,#rangec #rgBig.b{animation-duration:.01s}}
`;
  function build() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    root = document.createElement('div'); root.id = 'rangec'; root.hidden = true;
    root.innerHTML = `<canvas id="rgCv" aria-label="Carnival shooting booth"></canvas><div id="rgFx"></div><div id="rgLogo" aria-hidden="true"><span>MIDWAY</span><b>MARKSMAN</b></div><div id="rgBig" aria-live="polite"></div><div id="rgBubble" role="status"></div>
<div id="rgX"><svg width="52" height="52" viewBox="0 0 52 52" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"><circle cx="26" cy="26" r="15" stroke="#ff4fa3"/><circle cx="26" cy="26" r="2.5" fill="#ffd23f" stroke="none"/><path d="M26 3v14M26 35v14M3 26h14M35 26h14"/></svg></div>
<div class="rgTop"><button class="rgBack" id="rgBack" aria-label="Back">‹ Back</button><div class="rgHud"><div class="rgChip"><small>Score</small><b id="rgScore">0</b></div><div class="rgChip combo"><small>Combo</small><b id="rgCombo">×1</b></div><div class="rgChip"><small id="rgRoundL">Round</small><b id="rgRound">1/3</b></div></div></div>
<div class="rgTime"><i id="rgTime"></i></div><div class="rgCorks" id="rgCorks" aria-label="Corks left"></div>
<button id="rgFire" aria-label="Fire">FIRE</button>
<div class="rgMenu" id="rgMenu"><div class="rgRank" id="rgRank"></div><div class="rgBtns"><button class="rgB big" data-a="play">STEP RIGHT UP</button><button class="rgB gold" data-a="daily">★ Daily Challenge</button><button class="rgB" data-a="prizes">🎁 Prize Shelf</button><button class="rgB" data-a="board">🏆 Leaderboard</button><button class="rgB" data-a="how">How to play</button></div></div>`;
    document.body.appendChild(root); cv = root.querySelector('#rgCv');
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
    buildScene();
    root.querySelector('#rgBack').onclick = back;
    root.querySelector('#rgMenu').onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; sfx('tap'); ({ play: () => startRun(false), daily: () => startRun(true), prizes: () => showCard('prizes'), board: () => showCard('board'), how: () => showCard('how') })[b.dataset.a](); };
    const fireBtn = root.querySelector('#rgFire'); fireBtn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); fire(); });
    // aiming: drag anywhere (touch) or move the mouse
    cv.addEventListener('pointerdown', e => {
      if (mode !== 'play') return;
      if (e.pointerType === 'mouse') { const r = cv.getBoundingClientRect(); cross.x = (e.clientX - r.left) / r.width; cross.y = (e.clientY - r.top) / r.height; fire(); return; }
      if (dragId === null) { dragId = e.pointerId; lastPX = e.clientX; lastPY = e.clientY; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } }
    });
    cv.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse') { const r = cv.getBoundingClientRect(); cross.x = (e.clientX - r.left) / r.width; cross.y = (e.clientY - r.top) / r.height; return; }
      if (e.pointerId !== dragId) return; const s = 1.5; cross.x = clamp(cross.x + (e.clientX - lastPX) * s / W, .02, .98); cross.y = clamp(cross.y + (e.clientY - lastPY) * s / H, .06, .86); lastPX = e.clientX; lastPY = e.clientY;
    });
    const up = e => { if (e.pointerId === dragId) dragId = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    window.addEventListener('keydown', e => { if (!running) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (k === ' ' || k === 'Enter') { if (mode === 'play') { fire(); e.preventDefault(); } } else if (k === 'Escape') back(); else keys[k] = true; if (k.startsWith('Arrow') && mode === 'play') e.preventDefault(); });
    window.addEventListener('keyup', e => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys[k] = false; });
    window.addEventListener('resize', () => { if (running) layout(); });
    document.addEventListener('visibilitychange', () => { lastT = performance.now(); });
    if (window.ResizeObserver) new ResizeObserver(() => { if (running) layout(); }).observe(root);
  }
  function hud() {
    if (!G || !root) return; const $ = s => root.querySelector(s);
    $('#rgScore').textContent = G.score; $('#rgCombo').textContent = '×' + mult(); $('#rgRound').textContent = `${Math.min(G.round, ROUNDS)}/${ROUNDS}`;
    $('#rgCorks').innerHTML = Array.from({ length: AMMO }, (_, i) => `<i class="${i < G.ammo ? '' : 'u'}"></i>`).join('');
  }
  function hudTime() { const el = root.querySelector('#rgTime'); el.style.transform = `scaleX(${clamp(G.time / ROUND_S)})`; el.style.filter = G.slow > 0 ? 'hue-rotate(120deg)' : ''; }
  function closeCard() { const c = root.querySelector('.rgCard'); if (c) c.remove(); }
  function showCard(kind) {
    closeCard(); const c = document.createElement('div'); c.className = 'rgCard'; const me = getMe && getMe(); let h = '', after = null;
    const stars = n => `<div class="rgStars" aria-label="${n} of 3 stars">${'★'.repeat(n)}<s>${'★'.repeat(3 - n)}</s></div>`;
    if (kind === 'round') {
      const r = G.rounds[G.rounds.length - 1];
      h = `<h2>Round ${G.round} done</h2>${stars(r.stars)}<div class="rgRows"><span>Targets hit</span><b>${r.hits} of ${r.shots} shots</b><span>Unused corks</span><b>${r.left ? '+' + r.left : '0'}</b><span>Round score</span><b>${r.score}</b><span>Run total</span><b>${G.score}</b></div><p class="rgNote">${r.stars === 3 ? 'Perfect! Poppy is doing a little dance.' : r.stars ? 'Nice shooting. Next round is a bit faster.' : 'Shake it off, the next round is yours.'}</p><button class="rgB big" data-a="next" style="width:100%">Next round ›</button>`;
      after = { next: () => { closeCard(); nextRound(); } };
    } else if (kind === 'final') {
      const tot = G.score, stars = G.rounds.reduce((a, r) => a + r.stars, 0), won = (G.won || []).map(i => PRIZES[i]);
      h = `<h2>${G.newBest ? 'New personal best!' : 'Booth closed'}</h2><div class="rgStars" aria-label="${stars} of ${ROUNDS * 3} stars">★ ${stars}<s> / ${ROUNDS * 3}</s></div><p style="font:900 40px Georgia,serif;margin:0;color:#fff">${tot}</p><p>${esc(rankOf(tot))}${G.daily ? ' · Daily' : ''}</p>
      <div class="rgRows"><span>Longest streak</span><b>${G.best}</b><span>Accuracy</span><b>${G.shots ? Math.round(G.hits / G.shots * 100) : 0}%</b><span>Cork bonus</span><b>+${G.bonus}</b></div>
      ${won.length ? `<p><b>You won:</b> ${won.map(p => p[1] + ' ' + p[2]).join(', ')}</p>` : ''}
      <p class="rgNote">${me ? 'Your score has been sent to the board.' : demo() ? 'Scores are kept on this device in the preview.' : 'Log in on the Survivor side to put your score on the leaderboard.'}</p>
      <div class="rgBtns"><button class="rgB big" data-a="again">Play again</button><button class="rgB" data-a="board">🏆 Board</button><button class="rgB" data-a="menu">Menu</button></div>`;
      after = { again: () => { closeCard(); startRun(!!G.daily); }, board: () => showCard('board'), menu: () => { closeCard(); toMenu(); } };
    } else if (kind === 'prizes') {
      h = `<h2>Prize Shelf</h2><p class="rgNote">Win them by reaching a score in one run. Best so far: ${SV.best}</p><div class="rgShelf">${PRIZES.map((p, i) => `<div class="${SV.prizes.includes(i) ? '' : 'lock'}"><span>${p[1]}</span>${SV.prizes.includes(i) ? esc(p[2]) : p[0] + ' pts'}</div>`).join('')}</div><button class="rgB" data-a="x" style="width:100%">Close</button>`;
      after = { x: () => { closeCard(); if (G && G.over) showCard('final'); } };
    } else if (kind === 'how') {
      h = `<h2>How to play</h2><p><b>Drag</b> anywhere to move the crosshair, then tap <b>FIRE</b>. On a computer, move the mouse and click (or arrows + space).</p><p>Three rounds of 30 seconds, 14 corks each. Hit targets in a row to build a <b>combo</b> up to ×5. A miss resets it.</p><p>🦆 10 · 🎯 20 (center 50) · ⭐ 30 · ⏱ slow-mo · 🎟️ +4 seconds and 100 points. <b>Never shoot the red NO-GO</b>: it costs time and your combo.</p><p>Unused corks are worth bonus points. Daily Challenge: everyone gets the same targets today.</p>
      <label class="rgOpt"><span>Aim assist (a little forgiveness)</span><input type="checkbox" id="oAs" ${SV.assist ? 'checked' : ''}></label><label class="rgOpt"><span>Left-handed fire button</span><input type="checkbox" id="oLf" ${SV.lefty ? 'checked' : ''}></label><button class="rgB big" data-a="x" style="width:100%">Got it</button>`;
      after = { x: () => { closeCard(); SV.seen = 1; save(); } };
    } else if (kind === 'board') { boardCard(c, G && G.daily ? 'daily' : 'classic'); return; }
    c.innerHTML = `<div>${h}</div>`; root.appendChild(c);
    c.onclick = e => { const b = e.target.closest('[data-a]'); if (b && after && after[b.dataset.a]) { sfx('tap'); after[b.dataset.a](); } };
    const as = c.querySelector('#oAs'), lf = c.querySelector('#oLf'); if (as) as.onchange = () => { SV.assist = as.checked; save(); }; if (lf) lf.onchange = () => { SV.lefty = lf.checked; save(); root.classList.toggle('lefty', SV.lefty); };
    const f = c.querySelector('button'); if (f) f.focus({ preventScroll: true });
  }
  async function boardCard(c, which) {
    c.innerHTML = `<div><h2>Leaderboard</h2><div class="rgTabs"><button data-t="classic" class="${which === 'classic' ? 'on' : ''}">All-time</button><button data-t="daily" class="${which === 'daily' ? 'on' : ''}">Today</button></div><div id="rgLb"><p class="rgNote">Loading…</p></div><button class="rgB" data-x style="width:100%">Close</button></div>`;
    if (!c.parentNode) root.appendChild(c);
    c.onclick = e => { if (e.target.closest('[data-x]')) { c.remove(); if (G && G.over) showCard('final'); } const t = e.target.closest('[data-t]'); if (t) boardCard(c, t.dataset.t); };
    const box = c.querySelector('#rgLb');
    if (demo()) { box.innerHTML = `<p>Your best on this device: <b>${SV.best}</b></p><p class="rgNote">The shared board works on the live site.</p>`; return; }
    try {
      const r = await fetch(`/api/range?mode=${which}&day=${which === 'daily' ? today() : 'all'}`, { cache: 'no-store', credentials: 'same-origin' }), d = await r.json();
      box.innerHTML = (d.board && d.board.length ? `<ol class="rgLb">${d.board.map((x, i) => `<li class="${x.me ? 'me' : ''}"><span>${i + 1}. ${esc(x.name)}</span><b>${x.score}</b></li>`).join('')}</ol>` : '<p class="rgNote">Nobody has shot yet. Be the first!</p>') + (d.mine ? `<p>You: #${d.mine.rank} with ${d.mine.score}</p>` : '<p class="rgNote">Log in on the Survivor side to appear here.</p>');
    } catch (e) { box.innerHTML = '<p class="rgNote">Couldn’t reach the board right now.</p>'; }
  }
  function startRun(daily) {
    closeCard(); camT = 3; sfx('good'); newRun(daily); root.classList.add('play'); root.classList.remove('card'); root.querySelector('#rgBig').textContent = '';
  }
  function toMenu() {
    mode = 'menu'; if (G) { targets.forEach(killTarget); targets = []; } G = null; root.classList.remove('play', 'card'); placeHost(false); closeCard();
    const r = root.querySelector('#rgRank'); r.textContent = `${rankOf(SV.best)} · Best ${SV.best}${SV.daily && SV.daily.date === today() ? ' · Daily done ★' : ''}`;
    greet();
  }
  function greet() {
    camT = 0; host.greet(); const me = getMe && getMe(), nm = me && me.displayName ? me.displayName.split(' ')[0] : '';
    const lines = [`${nm ? 'Well hello, ' + esc(nm) : 'Well, hello there'}! Step right up!`, 'Three rounds, fourteen corks. Win me a prize?', 'Hit the red ones and I’ll pretend I didn’t see.', 'Come on in, I saved you the good spot.'];
    say(lines[bubbleI++ % lines.length], 5200);
  }
  function back() {
    if (mode === 'play' || mode === 'card' && G && !G.over) { closeCard(); if (G && !G.over) { targets.forEach(killTarget); targets = []; G = null; } toMenu(); sfx('tap'); return; }
    if (root.querySelector('.rgCard')) { closeCard(); if (G && G.over) toMenu(); return; }
    if (mode === 'card') { toMenu(); return; }
    stop(); onExit();
  }
  function open() {
    if (!root) build(); root.hidden = false; document.body.classList.add('rgOn'); running = true; mode = 'menu'; root.classList.toggle('lefty', !!SV.lefty); layout(); toMenu();
    if (!SV.seen) setTimeout(() => { if (mode === 'menu') showCard('how'); }, 2600);
    cancelAnimationFrame(raf); lastT = performance.now(); raf = requestAnimationFrame(frame);
  }
  function stop() { running = false; cancelAnimationFrame(raf); if (root) { root.hidden = true; closeCard(); } document.body.classList.remove('rgOn'); if (targets.length) { targets.forEach(killTarget); targets = []; } G = null; }
  return { open, stop, _t: { fire, get G() { return G; }, get mode() { return mode; }, cross, hit } };
}
