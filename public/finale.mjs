import * as THREE from 'three';
import { EARTH } from './earth.mjs';

/* =====================================================================================
   THE FINAL TRIBAL FINALE
   A directed 3D cutscene on top of the camp scene:
   1  Jim Post reads the scrolls one at a time
   2  each loser: recognition, a 360 spin, parting words, a walk with their torch to Jim,
      the torch is snuffed, a wave to the jury, a walk off
   3  the winner raises their torch, it strikes the moon, the moon falls into the ocean,
      the astronaut's rocket rises out of the sea and drags it back to orbit
   4  Jim, a jetski and a boat full of everyone sail off, a spin around the globe,
      New York, Lady Liberty, the torch held high, applause and a last wave
   ===================================================================================== */
export function createFinale(env) {
  const { scene: MAIN, cine, makeAvatar, mesh, std, glowTex, hostMan, hotAvatars, hotTorches, urnG, getMoon, setScene, sfx, esc, restoreCamp } = env; const mood = n => { try { env.mood && env.mood(n); } catch (e) { /* ignore */ } }, hit = k => { try { env.hit && env.hit(k); } catch (e) { /* ignore */ } };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const lerp = (a, b, u) => a + (b - a) * u;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = u => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
  const easeOut = u => 1 - (1 - u) ** 3;
  const easeIn = u => u * u * u;
  const ABORT = 'finale-abort';
  const J = V(2.0, 0, 2.8), L = V(0.3, 0, 2.8);   // Jim's spot beside the urn, and the loser's spot facing him
  const MOON0 = V(-210, 170, -330), SPLASH = V(-58, -0.45, -150);

  let live = false, aborted = false, speed = 1, root = null, curScene = MAIN;
  const nav = { go: null, wake: null, on: false };
  const cs = sec => nav.go != null ? Promise.resolve() : Promise.race([sleep(sec), new Promise(r => { nav.wake = r; })]);
  let waits = [], tweens = [], ticks = [], actors = [], torches = [], fx = [], temp = [];
  let tv = null, shotFn = null, shotRaw = false, shotRate = 2.2, cutNow = true, T = 0;
  let stageNow = 'read', skipTo = null, ivs = [];
  const PREV = { read: 'read', losers: 'read', winner: 'losers', boat: 'winner', globe: 'boat', nyc: 'globe', party: 'nyc', wave: 'party', park: 'wave' };
  const NEXT = { read: 'losers', losers: 'winner', winner: 'boat', boat: 'globe', globe: 'nyc', nyc: 'party', party: 'wave', wave: 'park', park: null };
  let saved = null, data = null, dbgInfo = null, opts_ = {}; const facts_ = { victim: null, hat: null };

  /* ------------ graphics quality (0 standard, 1 cinematic, 2 ultra) ------------ */
  const Q = () => (env.quality ? env.quality() : 0), SEGS = n => Math.round(n * (Q() >= 2 ? 2 : Q() >= 1 ? 1.5 : 1));
  let envTex = null;
  function skyEnv() {
    if (envTex || !env.makeEnvMap) return envTex;
    const sc = new THREE.Scene(), cv = document.createElement('canvas'); cv.width = 4; cv.height = 256; const x = cv.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#10183a'); gr.addColorStop(0.5, '#6a4a7e'); gr.addColorStop(0.72, '#f0a070'); gr.addColorStop(1, '#201a28'); x.fillStyle = gr; x.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; sc.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide })));
    for (let i = 0; i < 14; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.5).multiplyScalar(6) })); const a = Math.random() * 6.283; b.position.set(Math.cos(a) * 40, -2 + Math.random() * 10, Math.sin(a) * 40); sc.add(b); }
    envTex = env.makeEnvMap(sc); return envTex;
  }
  const patina = (() => { let tex = null; return () => { if (tex || Q() < 1) return tex; const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#5fae9b'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 520; i++) { g.globalAlpha = 0.07 + Math.random() * 0.1; g.fillStyle = Math.random() < 0.55 ? '#2f7a6a' : '#9fdccb'; const w = 1 + Math.random() * 5; g.fillRect(Math.random() * 256, Math.random() * 256, w, 20 + Math.random() * 90); } g.globalAlpha = 0.14; g.fillStyle = '#b86f3c'; for (let i = 0; i < 40; i++) g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 4, 4 + Math.random() * 18); tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8; return tex; }; })();
  const blocksTex = (() => { let tex = null; return () => { if (tex || Q() < 1) return tex; const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#9b968a'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 700; i++) { g.globalAlpha = 0.06; g.fillStyle = Math.random() < 0.5 ? '#000' : '#fff'; g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 12, 2 + Math.random() * 6); } g.globalAlpha = 0.5; g.strokeStyle = '#5e5a50'; g.lineWidth = 2; for (let y = 0; y < 256; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); for (let x = (y / 32) % 2 ? 0 : 32; x < 256; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); } } tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 2); tex.anisotropy = 8; return tex; }; })();
  const shadowize = (obj, cast = true) => obj.traverse(o => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = true; } });
  const sunShadow = (L, half, far) => { L.castShadow = true; L.shadow.mapSize.set(2048, 2048); const c = L.shadow.camera; c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.near = 5; c.far = far; L.shadow.bias = -0.0004; L.shadow.normalBias = 0.05; L.shadow.radius = 4; c.updateProjectionMatrix(); };

  /* ------------ small helpers ------------ */
  const smokeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; })();
  const sleep = s => new Promise((res, rej) => { if (aborted) return rej(ABORT); waits.push({ t: s, res, rej }); });
  const tween = (dur, fn, ez = ease) => new Promise((res, rej) => { if (aborted) return rej(ABORT); const o = { t: 0, dur: Math.max(0.01, dur), fn, ez, res, rej }; tweens.push(o); fn(ez(0)); });
  const frame = fn => { ticks.push(fn); };
  const shot = (fn, o = {}) => { shotFn = fn; shotRaw = !!o.raw; shotRate = o.rate || 2.2; if (o.cut) cutNow = true; };
  const add = (o, sc = curScene) => { sc.add(o); temp.push([sc, o]); return o; };
  const dropObj = o => { if (o && o.parent) o.parent.remove(o); };

  function spawn(pos, o = {}) {
    const m = new THREE.SpriteMaterial({ map: o.tex || glowTex, color: o.color == null ? 0xffffff : o.color, transparent: true, depthWrite: false, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false, opacity: o.op == null ? 1 : o.op });
    const s = new THREE.Sprite(m); s.position.copy(pos); curScene.add(s);
    fx.push({ s, sc: curScene, t: 0, life: o.life || 1, a: o.a || 0.5, b: o.b || 1.5, v: (o.v || V(0, 0, 0)).clone(), g: o.g || 0, op: o.op == null ? 1 : o.op });
  }
  const smoke = (p, n = 12) => { for (let i = 0; i < n; i++) spawn(p.clone().add(V((Math.random() - 0.5) * 0.2, Math.random() * 0.2, (Math.random() - 0.5) * 0.2)), { tex: smokeTex, color: 0x9a9a9a, life: 1.8 + Math.random() * 1.2, a: 0.25, b: 1.4, v: V((Math.random() - 0.5) * 0.5, 0.9 + Math.random() * 0.9, (Math.random() - 0.5) * 0.5), op: 0.55 }); };
  const sparks = (p, n = 30, col = 0xffc060, sp = 3) => { n = Math.round(n * (1 + Q() * 0.8)); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, e = Math.random() * 3.1416 - 1.5; spawn(p, { color: col, add: true, life: 0.8 + Math.random() * 0.9, a: 0.35, b: 0.05, v: V(Math.cos(a) * Math.cos(e) * sp * Math.random(), Math.sin(e) * sp * Math.random() + 1, Math.sin(a) * Math.cos(e) * sp * Math.random()), g: -4 }); } };

  /* ------------ overlay ------------ */
  function buildUi() {
    root = document.createElement('div'); root.id = 'fin';
    root.innerHTML = '<div class="fbar t"></div><div class="fbar b"></div><div class="ftally" id="fT"></div><div class="fhook" id="fHook"></div><div class="ftitle" id="fH"></div><div class="fcap" id="fC"></div><div class="fbub" id="fBub"></div><div class="fcard" id="fK"></div><div class="fscr" id="fScr"></div><div class="fcredit" id="fR"></div><div class="fballot" id="fB"></div><div class="fflash" id="fF"></div><button class="fskip" id="fS" type="button">Skip ▸▸</button>' + ((opts_.noSkip || opts_.only) ? '<button class="fskip fx2" id="fX" type="button">1× speed</button>' + (opts_.only === 'cases' ? '<button class="fskip fx2 fprev" id="fCP" type="button" aria-label="Previous card">◀ Prev</button><button class="fskip fx2 fnext" id="fCN" type="button" aria-label="Next card">Next ▶</button>' : '') : '<button class="fskip fx2" id="fX" type="button">1× speed</button><button class="fskip fx2 fprev" id="fP" type="button" aria-label="Previous scene">⏮ Back</button><button class="fskip fx2 fnext" id="fN" type="button">Next ⏭</button>');
    { const fx = root.querySelector('#fX'); if (fx) { const paint = () => { fx.textContent = speed + '× speed'; fx.classList.toggle('on', speed !== 1); }; paint(); fx.onclick = () => { speed = speed === 1 ? 2 : speed === 2 ? 5 : 1; paint(); }; } };
    document.body.appendChild(root); document.body.classList.add('finOn');
    { const fn = root.querySelector('#fN'); if (fn) fn.onclick = () => { if (aborted) return; if (nav.step) { nav.go = 1; if (nav.wake) nav.wake(); return; } if (!(stageNow in NEXT)) return; skipTo = NEXT[stageNow] || 'END'; abort(); }; }
    { const fp = root.querySelector('#fP'); if (fp) fp.onclick = () => { if (aborted) return; if (nav.step && nav.idx > 0) { nav.go = -1; if (nav.wake) nav.wake(); return; } if (!(stageNow in NEXT)) return; skipTo = PREV[stageNow] || 'read'; abort(); }; }
    { const go = d => () => { if (aborted || !nav.on) return; nav.go = d; if (nav.wake) nav.wake(); }; const cp = root.querySelector('#fCP'), cn = root.querySelector('#fCN'); if (cp) cp.onclick = go(-1); if (cn) cn.onclick = go(1); }
    root.querySelector('#fS').onclick = () => abort(); if (opts_.noSkip) root.querySelector('#fS').style.display = 'none';
  }
  const q = id => root && root.querySelector('#' + id);
  const hook = txt => { const h = q('fHook'); if (!h) return; if (!txt) { h.classList.remove('on'); return; } h.textContent = txt; h.classList.add('on'); };
  const ballot = (k, n, r) => { const b = q('fB'); if (!b) return; b.innerHTML = `<div class="bk">Vote ${k} of ${n}</div>${r.drawing ? `<img alt="The juror's handwritten parchment" src="${r.drawing}">` : ''}<div class="bn">${esc(r.finalistName)}</div><div class="bs">Ballot choice: <b>${esc(r.finalistName)}</b></div>`; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); };
  const unballot = () => { const b = q('fB'); if (b) b.classList.remove('on'); };
  /* ---- the voice-over: Jim narrates in an energetic, motivating host voice (the browser's own speech, so it works offline and costs nothing) ---- */
  const voOn = () => false;   // voice-over is switched off
  let voQ = null, voBusy = false, voDog = 0;
  const voStop = () => { voQ = null; voBusy = false; clearTimeout(voDog); try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) { /* ignore */ } };
  const voNext = () => { clearTimeout(voDog); const u = voQ; voQ = null; if (!u) { voBusy = false; return; } voBusy = true; const done = () => { clearTimeout(voDog); voBusy = false; voNext(); }; u.onend = done; u.onerror = ev => { window.__voErr = (ev && ev.error) || 'error'; done(); }; u.onstart = () => { window.__voOk = (window.__voOk || 0) + 1; }; voDog = setTimeout(done, 1500 + u.text.length * 85); try { const ss = window.speechSynthesis; if (ss.paused) ss.resume(); ss.speak(u); } catch (e) { done(); } };
  const FEM_N = new Set('sandra parvati amanda ashley kate katie jenny jennifer jessica sarah sara emma olivia mia sophia isabella ava emily abby abigail anna annie ann amy alice alicia lisa laura linda maria mary megan melissa michelle nicole rachel rebecca samantha stephanie susan tiffany tina victoria wendy zoe lucy lily grace hannah julia julie karen kim kelly kayla lauren natalie nancy nina paula penny rose ruby sam sky tori tasha erika erin eva fiona gina holly jane jill joy june kara leah lena molly nora pam pat riley sasha tara vicky yvonne'.split(' '));
  const MAL_N = new Set('rob rupert jim john james mike michael david chris matt matthew mark dan daniel joe joey tom tim tony bob bill ben brian bruce carl charlie cody dave dean drew ed eric evan frank gary greg henry ian jack jacob jake jeff jeremy jesse josh justin keith ken kevin kyle larry luke marcus nick noah pete peter phil ray rich rick ryan sam scott sean steve ted todd tyler vince will zach'.split(' '));
  const guessGender = who => { const f = String(who || '').toLowerCase().replace(/[^a-z ]/g, ' ').split(' ').filter(Boolean)[0] || ''; if (FEM_N.has(f)) return 'f'; if (MAL_N.has(f)) return 'm'; return Math.abs(hash(String(who))) % 2 ? 'f' : 'm'; };
  const pickVoice = (who) => {
    let vs = []; try { vs = window.speechSynthesis.getVoices() || []; } catch (e) { return null; }
    const en = vs.filter(v => /^en(-|_|$)/i.test(v.lang)); if (!en.length) return null;
    const FEM_V = ['samantha', 'karen', 'moira', 'tessa', 'victoria', 'zira', 'susan', 'aria', 'jenny', 'serena', 'fiona', 'allison', 'ava', 'kate', 'hazel', 'catherine', 'sonia', 'libby', 'female', 'google us english'], MAL_V = ['daniel', 'aaron', 'fred', 'alex', 'david', 'mark', 'guy', 'james', 'george', 'rishi', 'oliver', 'arthur', 'ryan', 'male', 'google uk english male', 'microsoft'];
    const has = (v, l) => l.some(n => v.name.toLowerCase().includes(n));
    const females = en.filter(v => has(v, FEM_V) && !has(v, ['male']) || /female/i.test(v.name)), males = en.filter(v => has(v, MAL_V) && !females.includes(v));
    const pool = (who === 'Jim Post' || guessGender(who) === 'm') ? (males.length ? males : en) : (females.length ? females : en);
    if (who === 'Jim Post') return pool.slice().sort((x, y) => MAL_V.findIndex(n => x.name.toLowerCase().includes(n)) - MAL_V.findIndex(n => y.name.toLowerCase().includes(n)))[0];
    return pool[Math.abs(hash(String(who) + 'v')) % pool.length];
  };
  const speak = (who, text) => {
    if (!voOn()) return;
    try {
      const clean = String(text || '').replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\s*[…]+\s*/g, ', ').replace(/^[,\s]+/, '').replace(/\s+/g, ' ').trim(); if (!clean) return;
      const u = new SpeechSynthesisUtterance(clean), jim = who === 'Jim Post', g = guessGender(who), v = pickVoice(who), h7 = Math.abs(hash(String(who) + 'p')) % 7; if (v) u.voice = v; u.lang = (v && v.lang) || 'en-US';
      u.rate = jim ? 1.08 : 0.97 + (h7 % 4) * 0.04; u.pitch = jim ? 0.82 : g === 'f' ? 1.05 + h7 * 0.035 : 0.74 + h7 * 0.04; u.volume = 1;
      if (jim && /!/.test(clean)) { u.rate = 1.14; u.pitch = 0.9; }
      voQ = u; if (!voBusy) voNext();   // lines wait their turn: a new line never cuts the one being spoken, and only the newest waits
    } catch (e) { /* no voice */ }
  };
  const say = (who, text) => { try { window.__finLog && window.__finLog.push(['say', who, text]); } catch (e) { /* ignore */ } const c = q('fC'); if (!c) return; c.innerHTML = `<b>${esc(who)}</b><span>${esc(text)}</span>`; c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); speak(who, text); };
  const hush = () => { const c = q('fC'); if (c) c.classList.remove('on'); };
  const jim = (text, hold = 2.4) => { say('Jim Post', text); return sleep(hold); };
  const credit = async (big, sub = '', dur = 2.2, msg = '') => { try { window.__finLog && window.__finLog.push(['credit', sub, big, (msg || '').slice(0, 40)]); } catch (e) { /* ignore */ } const c = q('fR'); if (!c) return; c.innerHTML = `<div class="cs">${esc(sub)}</div><div class="cb">${esc(big)}</div>${msg ? `<div class="cm">“${esc(msg)}”</div>` : ''}`; c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); if (msg) speak(big, msg); await sleep(dur); c.classList.remove('on'); await sleep(0.7); };
  const title = (big, sub = '', hold = 2.6) => { try { window.__finLog && window.__finLog.push(['TITLE', big, sub]); } catch (e) { /* ignore */ } const h = q('fH'); speak('Jim Post', big + (sub ? '. ' + sub : '')); h.innerHTML = `<h1>${esc(big)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}`; h.classList.remove('on'); void h.offsetWidth; h.classList.add('on'); return sleep(hold).then(() => h.classList.remove('on')); };
  const flash = (col = '#fff', dur = 0.5, peak = 1) => { const f = q('fF'); if (!f) return; f.style.background = col; f.style.transition = 'none'; f.style.opacity = String(peak); void f.offsetWidth; f.style.transition = `opacity ${dur}s ease-out`; f.style.opacity = '0'; };
  const fadeTo = (col, op, dur) => { const f = q('fF'); if (!f) return; f.style.background = col; f.style.transition = `opacity ${dur}s ease`; f.style.opacity = String(op); return sleep(dur); };
  const drawTally = (counts, out = new Set()) => {
    const t = q('fT'); if (!t) return;
    t.innerHTML = data.cast.map(c => `<div class="chip${out.has(c.id) ? ' out' : ''}" style="--c:${esc(c.color)}"><i>${out.has(c.id) ? '💨' : '🔥'}</i><span>${esc(c.name)}</span><b>${counts[c.id] || 0}</b></div>`).join('');
  };
  async function card(name, color, text, hold = 1.6) {
    const k = q('fK'); if (!k) return;
    k.style.setProperty('--c', color); k.innerHTML = `<small>${esc(name)}</small><p></p>`; k.classList.add('on'); speak(name, text);
    const p = k.querySelector('p'), full = text.length > 900 ? text.slice(0, 899).trimEnd() + '…' : text; if (full.length > 260) p.classList.add('long');
    await tween(Math.max(1.2, full.length / 34), u => { p.textContent = full.slice(0, Math.floor(u * full.length)); p.scrollTop = p.scrollHeight; }, u => u);
    await sleep(hold + Math.min(full.length > 260 ? 5 : 2.5, full.length / 60)); k.classList.remove('on'); await sleep(0.3);
  }

  /* ------------ the torch ------------ */
  function makeTorch(col) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.045, 0.06, 1.25, 8), std(0x5b3a20), 0, 0.42, 0, false));
    g.add(mesh(new THREE.CylinderGeometry(0.1, 0.075, 0.22, 10), std(0x2b2b2b), 0, 1.08, 0, false));
    const band = mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.1, 10), std(new THREE.Color(col)), 0, 0.5, 0, false); g.add(band);
    const fl = new THREE.Group(); fl.position.y = 1.2; g.add(fl);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff8a30, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); glow.scale.set(1.6, 1.8, 1); glow.position.y = 0.15; fl.add(glow);
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffeeb0, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); core.scale.set(0.65, 0.9, 1); core.position.y = 0.08; fl.add(core);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.55, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xff9a2a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); cone.position.y = 0.22; fl.add(cone);
    g.userData = { fl, glow, core, cone, lit: 1, ph: Math.random() * 9 };
    torches.push(g); return g;
  }
  const torchTip = tc => tc.localToWorld(V(0, 1.3, 0));
  function snuffTorch(tc) {
    const u = tc.userData, p = torchTip(tc); sfx('whoosh'); smoke(p, 16); sfx('hurt');
    return tween(0.45, k => { u.lit = 1 - k; }, e => e).then(() => { u.lit = 0; fl_hide(tc); });
  }
  const fl_hide = tc => { tc.userData.fl.visible = false; };

  /* ------------ people ------------ */
  function makeActor(id, color, look, x, z, gy = 0.01, yaw = Math.PI, sc = curScene, swim = false) {
    const av = makeAvatar(id, color, look, 'walker', swim); sc.add(av);
    const a = { av, sc, x, z, gy, yaw, tx: null, tz: null, sp: 2.4, step: Math.random() * 6, mv: 0, bounce: 0, hx: 0, pend: null, torch: null, swingL: true, swingR: true,
      c: { lx: 0, lz: 0.07, rx: 0, rz: -0.07 }, w: { lx: 0, lz: 0.07, rx: 0, rz: -0.07 }, wave: 0, clap: 0, cheer: 0, ph: Math.random() * 6 };
    a.walk = (tx, tz, sp = 2.4) => new Promise((res, rej) => { if (aborted) return rej(ABORT); a.tx = tx; a.tz = tz; a.sp = sp; a.pend = { res, rej }; });
    a.turn = (to, dur = 0.6) => { const from = a.yaw; let d = to - from; d = Math.atan2(Math.sin(d), Math.cos(d)); return tween(dur, k => { a.yaw = from + d * k; }); };
    a.pose = (o) => { Object.assign(a.w, { lx: 0, lz: 0.07, rx: 0, rz: -0.07 }, o || {}); a.wave = 0; a.clap = 0; a.cheer = 0; a.swingL = a.swingR = !o; if (a.torch && o) a.swingR = false; };
    a.hold = col => { const t = makeTorch(col); a.av.userData.armsG[1].add(t); t.position.set(0, -0.62, 0.05); a.torch = t; a.swingR = false; return t; };
    actors.push(a); return a;
  }
  const stage = () => cine.pos;   // (kept for readability)

  /* ------------ the per-frame driver ------------ */
  function updateActor(a, dt, t) {
    if (a.tx != null) {
      const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
      if (d > 0.06) {
        const sp = Math.min(a.sp, d * 2.2 + 0.4), stp = Math.min(sp * dt, d); a.x += dx / d * stp; a.z += dz / d * stp;
        let da = Math.atan2(dx, dz) - a.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); a.yaw += da * Math.min(1, dt * 8);
        a.mv += (1 - a.mv) * Math.min(1, dt * 7); a.step += dt * sp * 2.6;
      } else { a.tx = null; a.mv += (0 - a.mv) * Math.min(1, dt * 7); const p = a.pend; a.pend = null; if (p) p.res(); }
    } else a.mv += (0 - a.mv) * Math.min(1, dt * 7);
    if (a.drive) { a.mv = 1; a.step += dt * a.drive; }
    const u = a.av.userData, sw = Math.sin(a.step) * 0.7 * a.mv;
    u.legsG[0].rotation.x = a.leg ? a.leg[0] : sw; u.legsG[1].rotation.x = a.leg ? a.leg[1] : -sw;
    const w = a.w, c = a.c, k = Math.min(1, dt * 10);
    let wl = w.lx, wr = w.rx, zl = w.lz, zr = w.rz;
    if (a.wave) { zr = 2.7 + Math.sin(t * 10 + a.ph) * 0.28; wr = 0; }
    if (a.cheer) { zl = -2.8 + Math.sin(t * 9 + a.ph) * 0.2; zr = 2.8 - Math.sin(t * 9 + a.ph) * 0.2; wl = wr = -0.2; }
    if (a.clap) { const s = Math.abs(Math.sin(t * 8 + a.ph)); wl = wr = -1.2; zl = 0.12 + 0.42 * s; zr = -0.12 - 0.42 * s; }
    c.lx += (wl - c.lx) * k; c.rx += (wr - c.rx) * k; c.lz += (zl - c.lz) * k; c.rz += (zr - c.rz) * k;
    u.armsG[0].rotation.set(c.lx + (a.swingL ? -sw * 0.8 : 0), 0, c.lz); u.armsG[1].rotation.set(c.rx + (a.swingR ? sw * 0.8 : 0), 0, c.rz);
    if (a.torch) a.torch.rotation.x = -u.armsG[1].rotation.x;
    a.av.position.set(a.x, a.gy + 0.93 + Math.abs(Math.cos(a.step)) * 0.035 * a.mv + a.bounce, a.z); a.av.rotation.order = 'YXZ'; a.av.rotation.y = a.yaw; a.av.rotation.x = a.pitch || 0; a.av.rotation.z = a.roll || 0;
    u.head.rotation.x += (a.hx - u.head.rotation.x) * Math.min(1, dt * 6); u.upper.rotation.x = Math.sin(t * 1.2 + u.phase) * 0.02;
    if (u.lids) { if (t > u.nextBlink) { u.blinkAt = t; u.nextBlink = t + 2.5 + Math.random() * 4; } const bt = u.blinkAt != null ? (t - u.blinkAt) / 0.16 : 2, cl = bt >= 0 && bt <= 1 ? Math.sin(bt * Math.PI) : 0; for (const l of u.lids) { l.visible = cl > 0.05; l.scale.y = 0.02 + cl * 0.95; } }
  }
  function update(rawDt, t) {
    if (!live) return;
    const dt = Math.min(rawDt, 0.05) * speed; T += dt;
    for (const w of waits.slice()) { w.t -= dt; if (w.t <= 0) { waits.splice(waits.indexOf(w), 1); w.res(); } }
    for (const o of tweens.slice()) { o.t += dt; const u = Math.min(1, o.t / o.dur); o.fn(o.ez(u)); if (u >= 1) { tweens.splice(tweens.indexOf(o), 1); o.res(); } }
    ticks = ticks.filter(fn => !fn(dt, T));
    for (const a of actors) updateActor(a, dt, T);
    for (const tc of torches) {
      const u = tc.userData, f = u.lit * (1 + Math.sin(T * 17 + u.ph) * 0.12 + Math.sin(T * 29 + u.ph) * 0.07);
      u.fl.scale.set(f, f * (1 + Math.sin(T * 11 + u.ph) * 0.1), f); u.glow.material.opacity = 0.95 * u.lit;
    }
    for (const f of fx.slice()) {
      f.t += dt; const u = f.t / f.life; if (u >= 1) { f.sc.remove(f.s); fx.splice(fx.indexOf(f), 1); continue; }
      f.s.position.addScaledVector(f.v, dt); f.v.y += f.g * dt; f.s.scale.setScalar(lerp(f.a, f.b, u)); f.s.material.opacity = f.op * (1 - u) ** 1.2;
    }
    if (shotFn) {
      const s0 = shotFn(), fov = s0.fov || 55, s = s0;
      if (!shotRaw && env.camera.aspect < 1 && s0.p.distanceTo(s0.l) < 30) { const k = 1 + Math.min(0.9, (1 - env.camera.aspect) * 1.6); s.p = s0.l.clone().add(s0.p.clone().sub(s0.l).multiplyScalar(k)); }
      if (cutNow) { cine.pos.copy(s.p); cine.look.copy(s.l); cine.fov = fov; cutNow = false; }
      else { const k = 1 - Math.exp(-dt * shotRate); cine.pos.lerp(s.p, k); cine.look.lerp(s.l, k); cine.fov += (fov - cine.fov) * k; }
    }
    if (tv && tv.fn && env.renderTo) {   // the giant screen: a second camera filming the island
      const q = tv.fn();
      if (tv.cut) { tv.pos.copy(q.p); tv.look.copy(q.l); tv.fov = q.fov || 55; tv.cut = false; } else { const k = 1 - Math.exp(-dt * 2.2); tv.pos.lerp(q.p, k); tv.look.lerp(q.l, k); tv.fov += ((q.fov || 55) - tv.fov) * k; }
      tv.cam.position.copy(tv.pos); tv.cam.lookAt(tv.look); tv.cam.fov = tv.fov; tv.cam.updateProjectionMatrix(); if (!tv.main) { let ok = false; try { ok = env.renderTo(MAIN, tv.cam, tv.rt); } catch (e) { ok = false; } if (ok === false || ++tv.n === 20 && env.probe && env.probe(tv.rt) === false) { tv.main = true; tv.cut = true; setScene(MAIN); } }
    }
  }

  const abort = () => {
    if (aborted) return; aborted = true; voStop();
    for (const w of waits.splice(0)) w.rej(ABORT); for (const o of tweens.splice(0)) o.rej(ABORT);
    for (const a of actors) if (a.pend) { a.pend.rej(ABORT); a.pend = null; }
  };

  /* ------------ props ------------ */
  function makeScroll(name, drawing) {
    const g = new THREE.Group();
    const roll = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 10), std(0xe8d5a1), 0, 0, 0, false); roll.rotation.z = Math.PI / 2; g.add(roll);
    for (const s of [-1, 1]) { const cap = mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 10), std(0x7a4a22), s * 0.31, 0, 0, false); cap.rotation.z = Math.PI / 2; g.add(cap); }
    const c = document.createElement('canvas'); c.width = 512; c.height = 640; const x = c.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 0, 640); gr.addColorStop(0, '#f0dfae'); gr.addColorStop(1, '#d8bf86'); x.fillStyle = gr; x.fillRect(0, 0, 512, 640);
    x.strokeStyle = 'rgba(110,70,30,.5)'; x.lineWidth = 8; x.strokeRect(14, 14, 484, 612);
    x.fillStyle = '#2b1a0c'; x.textAlign = 'center'; x.textBaseline = 'middle';
    let fs = 96; x.font = `italic 700 ${fs}px Georgia, serif`; while (x.measureText(name).width > 440 && fs > 34) { fs -= 4; x.font = `italic 700 ${fs}px Georgia, serif`; }
    x.fillText(name, 256, 320);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    if (drawing) { const im = new Image(); im.onload = () => { x.fillStyle = '#e8d3a0'; x.fillRect(22, 22, 468, 596); const k = Math.min(440 / im.width, 560 / im.height); x.drawImage(im, 256 - im.width * k / 2, 320 - im.height * k / 2, im.width * k, im.height * k); tex.needsUpdate = true; }; im.src = drawing; }
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.7), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })); sheet.scale.y = 0.02; sheet.position.y = 0; g.add(sheet);
    g.userData = { roll, sheet }; return g;
  }
  function makeBoat(n) {
    const g = new THREE.Group(), rows = Math.max(2, Math.ceil(n / 2)), len = rows * 1.35 + 3.4;
    const wood = std(0x8a5a2e), dark = std(0x5b3a20), white = std(0xf2efe6);
    g.add(mesh(new THREE.BoxGeometry(3.4, 0.7, len), wood, 0, 0.2, 0));
    for (const s of [-1, 1]) { g.add(mesh(new THREE.BoxGeometry(0.18, 0.9, len), dark, s * 1.7, 0.75, 0)); g.add(mesh(new THREE.BoxGeometry(0.04, 0.16, len + 0.02), white, s * 1.79, 0.45, 0)); }
    const bow = mesh(new THREE.CylinderGeometry(1.96, 1.96, 0.7, 3), wood, 0, 0.2, len / 2 + 0.98); g.add(bow);
    g.add(mesh(new THREE.BoxGeometry(3.4, 0.9, 0.18), dark, 0, 0.75, -len / 2));
    const seats = [];
    for (let r = 0; r < rows; r++) { const z = -len / 2 + 1.1 + r * 1.35; g.add(mesh(new THREE.BoxGeometry(3.0, 0.12, 0.5), dark, 0, 0.72, z - 0.1)); seats.push([-0.8, 0.78, z], [0.8, 0.78, z]); }
    const pole = mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 6), std(0xb8b8b8), 0, 1.6, len / 2 + 0.8); g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), new THREE.MeshBasicMaterial({ color: 0xff7a1a, side: THREE.DoubleSide })); flag.position.set(0.55, 2.4, len / 2 + 0.8); g.add(flag);
    g.userData = { len, seats, flag }; return g;
  }

  /* ---- two close-ups for the flight across America ---- */
  function skyScene(top, bot, fogCol, fogD) {
    const sc = new THREE.Scene(), c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, top); gr.addColorStop(0.62, bot); gr.addColorStop(1, bot); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; sc.background = t; sc.fog = new THREE.FogExp2(fogCol, fogD); return sc;
  }
  function makeGoldenGate() {
    const g = new THREE.Group(), org = std(0xc0392b, { roughness: 0.5, metalness: 0.35 }), dk = std(0x8f2a20), HW = 46, TH = 50, DY = 15, END = 112;
    for (const sx of [-1, 1]) {
      const x = sx * HW; for (const lz of [-4.4, 4.4]) g.add(mesh(new THREE.BoxGeometry(2.4, TH, 2.2), org, x, TH / 2, lz));
      for (let k = 0; k < 6; k++) g.add(mesh(new THREE.BoxGeometry(1.7, 1.7, 10.8), org, x, 11 + k * 7.6, 0)); g.add(mesh(new THREE.BoxGeometry(3, 2.2, 11.6), org, x, TH + 0.6, 0));
    }
    g.add(mesh(new THREE.BoxGeometry(END * 2, 1.1, 10), org, 0, DY, 0)); g.add(mesh(new THREE.BoxGeometry(END * 2, 1.7, 9.2), dk, 0, DY - 1.4, 0));
    for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(14, 16, 14), std(0xb9b2a8), sx * (END + 3), 6, 0));
    const cy = x => { const ax = Math.abs(x); return ax <= HW ? DY + 1.6 + (TH - DY - 1.6) * Math.pow(x / HW, 2) : TH - (TH - DY - 1.6) * ((ax - HW) / (END - HW)); };
    for (const z of [-5.3, 5.3]) {
      const pts = []; for (let x = -END; x <= END; x += 4) pts.push(V(x, cy(x), z)); g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.38, 6), org));
      for (let x = -END + 4; x < END; x += 4) { if (Math.abs(Math.abs(x) - HW) < 2.2) continue; const y = cy(x), h = y - DY; g.add(mesh(new THREE.BoxGeometry(0.1, h, 0.1), dk, x, DY + h / 2, z)); }
    }
    return g;
  }
  function makeLock() {
    const g = new THREE.Group(), conc = std(0xb8b4aa), floor = std(0x6f6a60), W = 14, wall = (z0, z1, top) => { for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(5, top + 6, z1 - z0), conc, sx * (W / 2 + 2.5), (top - 6) / 2, (z0 + z1) / 2)); };
    g.add(mesh(new THREE.BoxGeometry(W + 10, 1, 220), floor, 0, -6.5, 30)); wall(-70, 30, 12); wall(30, 130, 14);
    const wm = new THREE.MeshStandardMaterial({ color: 0x2f9fb0, transparent: true, opacity: 0.93, roughness: 0.15 });
    const water = (z0, z1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(W, 1, z1 - z0), wm); m.position.z = (z0 + z1) / 2; g.add(m); return m; };
    const setW = (m, top) => { m.scale.y = top + 6; m.position.y = -6 + (top + 6) / 2; };
    const lower = water(-70, -22), chamber = water(-18, 18), lake = water(22, 130); setW(lower, 0); setW(chamber, 0); setW(lake, 8);
    const gate = z => { const m = mesh(new THREE.BoxGeometry(W, 22, 1.4), std(0x5c6b78, { metalness: 0.5, roughness: 0.5 }), 0, 4, z); g.add(m); return m; };
    const g1 = gate(-20), g2 = gate(20);
    for (let i = 0; i < 90; i++) { const a = Math.random() * 6.28, r = 24 + Math.random() * 90, hh = 6 + Math.random() * 14; const t = mesh(new THREE.ConeGeometry(4 + Math.random() * 5, hh, 7), std([0x2f7a38, 0x276a30, 0x3a8a3e][i % 3]), Math.cos(a) * r * 1.4, hh / 2 - 6, Math.sin(a) * r * 1.2 + 30); g.add(t); }
    const mules = []; for (const sx of [-1, 1]) { const m = mesh(new THREE.BoxGeometry(2.2, 1.8, 3.4), std(0xd9a21a), sx * (W / 2 + 2.5), 12.9, -30); g.add(m); mules.push(m); }
    const ship = new THREE.Group(); ship.add(mesh(new THREE.BoxGeometry(11, 3.4, 52), std(0x23395a), 0, 1.7, 0)); const cols = [0xe8503a, 0x3a8ee8, 0xf0c030, 0x4cb860, 0xe8e8e8];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let l = 0; l < 3; l++) ship.add(mesh(new THREE.BoxGeometry(2.3, 2.1, 6.2), std(cols[(r + c * 2 + l) % 5]), (c - 1.5) * 2.5, 4.4 + l * 2.2, -17 + r * 7.2)); ship.add(mesh(new THREE.BoxGeometry(9, 8, 6), std(0xf2f2ee), 0, 6, 21)); ship.position.set(30, 8, 80); ship.rotation.y = Math.PI; g.add(ship);
    g.userData = { lower, chamber, lake, g1, g2, setW, mules, ship }; return g;
  }
  function makeJetski() {
    const g = new THREE.Group(), yel = std(0xffc21a, { roughness: 0.4 }), blk = std(0x22252a);
    g.add(mesh(new THREE.BoxGeometry(1.0, 0.45, 2.5), yel, 0, 0.25, 0));
    const nose = mesh(new THREE.ConeGeometry(0.5, 1.1, 4), yel, 0, 0.28, 1.75); nose.rotation.x = Math.PI / 2; nose.rotation.y = Math.PI / 4; nose.scale.set(1, 1, 0.55); g.add(nose);
    g.add(mesh(new THREE.BoxGeometry(0.7, 0.18, 1.1), blk, 0, 0.55, -0.3));
    g.add(mesh(new THREE.BoxGeometry(0.9, 0.06, 0.06), blk, 0, 0.95, 0.75)); g.add(mesh(new THREE.BoxGeometry(0.06, 0.4, 0.06), blk, 0, 0.75, 0.75));
    const ws = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.45), new THREE.MeshStandardMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.5 })); ws.position.set(0, 0.95, 1.05); ws.rotation.x = -0.6; g.add(ws);
    return g;
  }
  function addWake(getPos, getDir, life = 6) {
    let acc = 0;
    frame((dt, t) => { if (t > life + wakeStart) return true; acc += dt; while (acc > 0.05) { acc -= 0.05; const p = getPos(); spawn(p.clone().add(V((Math.random() - 0.5) * 1.2, 0.05, (Math.random() - 0.5) * 1.2)), { color: 0xdff1ff, add: true, life: 1.3, a: 1.2, b: 3.2, v: getDir().clone().multiplyScalar(-2).add(V(0, 0.4, 0)), op: 0.6 }); } return false; });
  }
  let wakeStart = 0;

  /* ------------ the globe ------------ */
  function makeEarthTexture() {
    const W = 3072, H = 1536, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const P = (lon, lat) => [(lon + 180) / 360 * W, (90 - lat) / 180 * H];
    const sea = g.createLinearGradient(0, 0, 0, H); sea.addColorStop(0, '#0f3566'); sea.addColorStop(0.5, '#1566a8'); sea.addColorStop(1, '#0f3566'); g.fillStyle = sea; g.fillRect(0, 0, W, H);
    const trace = (arr, close) => { g.beginPath(); for (const d of arr) { let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; const [px, py] = P(x / 20, y / 20); i ? g.lineTo(px, py) : g.moveTo(px, py); } if (close) g.closePath(); } };
    // shallow-water glow, then the land itself shaded by latitude
    trace(EARTH.land, true); g.lineJoin = 'round'; g.strokeStyle = 'rgba(90,200,230,.2)'; g.lineWidth = 9; g.stroke(); g.strokeStyle = 'rgba(120,225,240,.3)'; g.lineWidth = 4; g.stroke();
    const land = g.createLinearGradient(0, 0, 0, H); [[0, '#f4f8fb'], [0.1, '#e6eef0'], [0.16, '#7aa56a'], [0.27, '#4d8d4e'], [0.36, '#8aa05a'], [0.42, '#c2ae6a'], [0.5, '#3f8a45'], [0.58, '#c0ab68'], [0.66, '#79a05a'], [0.78, '#d9dde0'], [0.86, '#f4f8fb'], [1, '#ffffff']].forEach(([o, col]) => land.addColorStop(o, col));
    trace(EARTH.land, true); g.fillStyle = land; g.fill('evenodd'); g.strokeStyle = 'rgba(25,55,30,.6)'; g.lineWidth = 2; g.stroke();
    trace(EARTH.borders, false); g.strokeStyle = 'rgba(255,245,210,.32)'; g.lineWidth = 1; g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 1; for (let lo = -180; lo <= 180; lo += 30) { const [x] = P(lo, 0); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let la = -60; la <= 60; la += 30) { const [, y] = P(0, la); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  const dirOf = (lon, lat) => { const lo = lon * Math.PI / 180, la = lat * Math.PI / 180; return V(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)); };

  /* ------------ New York ------------ */
  function makeLiberty() {
    const g = new THREE.Group(), stone = std(0x9b968a, { roughness: 0.9, ...(blocksTex() ? { map: blocksTex(), color: 0xffffff } : {}) }), cop = std(0x62b3a0, { roughness: 0.5, metalness: 0.2, ...(patina() ? { map: patina(), color: 0xffffff, bumpMap: patina(), bumpScale: 1.2 } : {}) });
    g.add(mesh(new THREE.CylinderGeometry(26, 30, 4.4, SEGS(8)), std(0x8a857a), 0, 2.2, 0)); g.add(mesh(new THREE.CylinderGeometry(21, 23, 0.7, SEGS(8)), std(0x5e8a4c), 0, 4.45, 0, false));
    g.add(mesh(new THREE.BoxGeometry(19, 9, 19), stone, 0, 8.8, 0)); g.add(mesh(new THREE.BoxGeometry(14, 13, 14), stone, 0, 19.8, 0)); g.add(mesh(new THREE.BoxGeometry(16, 1.4, 16), stone, 0, 26.6, 0));
    for (let i = -2; i <= 2; i++) g.add(mesh(new THREE.BoxGeometry(1.2, 12, 0.5), std(0x8a857a), i * 2.6, 19.5, 7.1, false));
    const body = mesh(new THREE.CylinderGeometry(3.1, 5.8, 20, SEGS(14)), cop, 0, 37.3, 0); g.add(body);
    for (let i = 0; i < 7; i++) { const f = mesh(new THREE.BoxGeometry(0.5, 17, 1.2), cop, -4 + i * 1.3, 36.5, 3.9 - Math.abs(i - 3) * 0.2, false); f.rotation.z = (i - 3) * 0.02; g.add(f); }
    const sh = mesh(new THREE.SphereGeometry(3.4, SEGS(16), SEGS(12)), cop, 0, 47.2, 0); sh.scale.set(1, 0.75, 0.75); g.add(sh);
    g.add(mesh(new THREE.CylinderGeometry(0.9, 1.1, 1.6, SEGS(10)), cop, 0, 49.6, 0)); g.add(mesh(new THREE.SphereGeometry(1.75, SEGS(16), SEGS(12)), cop, 0, 51.4, 0));
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.42, sp = mesh(new THREE.ConeGeometry(0.22, 2.6, SEGS(5)), cop, Math.sin(a) * 2.4, 53.1 + Math.cos(a) * 0.5, Math.cos(a) * 0.4, false); sp.rotation.z = -a * 0.9; g.add(sp); }
    const arm = mesh(new THREE.CylinderGeometry(0.75, 0.95, 15, SEGS(8)), cop, 4.4, 54.4, 0); arm.rotation.z = -0.2; g.add(arm);
    const hand = mesh(new THREE.SphereGeometry(1.05, SEGS(10), SEGS(8)), cop, 5.9, 62, 0); g.add(hand);
    g.add(mesh(new THREE.CylinderGeometry(0.55, 0.45, 4, SEGS(8)), std(0xe0b44a, { metalness: 0.6, roughness: 0.35 }), 5.95, 64.4, 0)); g.add(mesh(new THREE.CylinderGeometry(1.6, 0.9, 0.7, SEGS(12)), std(0xe0b44a, { metalness: 0.6, roughness: 0.35 }), 5.95, 66.5, 0));
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc860, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); flame.scale.set(9, 11, 1); flame.position.set(5.95, 69.4, 0); g.add(flame);
    const tab = mesh(new THREE.BoxGeometry(3.4, 4.6, 0.8), cop, -3.7, 43, 2.4); tab.rotation.set(-0.35, 0.3, 0.1); g.add(tab);
    const la = mesh(new THREE.CylinderGeometry(0.7, 0.8, 6, SEGS(8)), cop, -3.5, 45, 1.2); la.rotation.set(0.9, 0, 0.35); g.add(la);
    g.userData.flame = flame; g.userData.tip = V(5.95, 66, 0); return g;
  }
  function makeSkyline() {
    const g = new THREE.Group(), rnd = rngOf('skyline');
    const R = (a, b2) => a + rnd() * (b2 - a), pick = arr => arr[Math.floor(rnd() * arr.length)];
    const WARM = ['#ffd98a', '#ffe9b0', '#ffcf7a', '#fff0c8', '#ffb86a'], COOL = ['#a6d6ff', '#cfe8ff', '#8fc4f0'];
    const mkTex = draw => { const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d'); draw(x, c); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
    const lit = (x, px, py, w, h, p, cols) => { if (rnd() < p) { x.globalAlpha = 0.55 + rnd() * 0.45; x.fillStyle = pick(cols); x.fillRect(px, py, w, h); x.globalAlpha = 1; return true; } return false; };
    const grad = (x, c, a1, a2) => { const gr = x.createLinearGradient(0, 0, 0, c.height); gr.addColorStop(0, a1); gr.addColorStop(1, a2); x.fillStyle = gr; x.fillRect(0, 0, c.width, c.height); };
    const noise = (x, n) => { for (let i = 0; i < n; i++) { x.globalAlpha = 0.05; x.fillStyle = rnd() < 0.5 ? '#000' : '#fff'; x.fillRect(rnd() * 128, rnd() * 256, 1 + rnd() * 3, 1 + rnd() * 6); } x.globalAlpha = 1; };
    const TX = [
      // 0 stone / art deco: tall narrow windows between piers, cornice lines
      mkTex((x, c) => { grad(x, c, '#2a2a3e', '#0e101c'); for (let yy = 4; yy < 250; yy += 10) { const off = rnd() < 0.15; for (let xx = 6; xx < 122; xx += 14) { if (!lit(x, xx, yy, 7, 7, off ? 0.08 : 0.6, rnd() < 0.8 ? WARM : COOL)) { x.fillStyle = '#0a0c16'; x.fillRect(xx, yy, 7, 7); } } } x.fillStyle = '#4a4a62'; for (let xx = 0; xx < 128; xx += 14) x.fillRect(xx + 1, 0, 2, 256); x.fillStyle = '#5a5a74'; for (let yy = 0; yy < 256; yy += 80) x.fillRect(0, yy, 128, 3); noise(x, 120); }),
      // 1 glass curtain wall: mullion grid, sky reflection, scattered lit cells
      mkTex((x, c) => { grad(x, c, '#3f6e9c', '#0b1830'); x.globalAlpha = 0.18; x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(20, 0); x.lineTo(60, 0); x.lineTo(10, 256); x.lineTo(-30, 256); x.fill(); x.globalAlpha = 1; for (let yy = 0; yy < 256; yy += 8) for (let xx = 0; xx < 128; xx += 8) lit(x, xx + 1, yy + 1, 6, 6, 0.28, rnd() < 0.7 ? WARM : COOL); x.fillStyle = '#0b1422'; for (let xx = 0; xx < 128; xx += 8) x.fillRect(xx, 0, 1, 256); for (let yy = 0; yy < 256; yy += 8) x.fillRect(0, yy, 128, 1); }),
      // 2 brick residential
      mkTex((x, c) => { grad(x, c, '#4a2b26', '#1c1013'); for (let yy = 5; yy < 250; yy += 13) for (let xx = 8; xx < 118; xx += 22) { x.fillStyle = '#16090c'; x.fillRect(xx - 1, yy - 1, 12, 11); if (!lit(x, xx, yy, 10, 9, 0.5, WARM)) { x.fillStyle = '#1a2230'; x.fillRect(xx, yy, 10, 9); } } noise(x, 200); }),
      // 3 ribbon-window office: continuous lit strips
      mkTex((x, c) => { grad(x, c, '#242a3a', '#0d101a'); for (let yy = 4; yy < 250; yy += 9) { let xx = 0; while (xx < 128) { const w = 10 + rnd() * 40; if (rnd() < 0.55) { x.globalAlpha = 0.6 + rnd() * 0.4; x.fillStyle = rnd() < 0.8 ? '#ffe9b0' : '#cfe8ff'; x.fillRect(xx, yy, w, 5); x.globalAlpha = 1; } xx += w + 3 + rnd() * 8; } } noise(x, 80); }),
      // 4 dark slate with sparse lights
      mkTex((x, c) => { grad(x, c, '#1b2238', '#080a14'); for (let yy = 4; yy < 250; yy += 9) for (let xx = 4; xx < 124; xx += 8) lit(x, xx, yy, 5, 6, 0.2, WARM); noise(x, 60); }),
      // 5 floodlit pale limestone (for the landmarks)
      mkTex((x, c) => { grad(x, c, '#e9d8b0', '#7a6a4e'); for (let yy = 4; yy < 250; yy += 10) for (let xx = 5; xx < 124; xx += 12) { x.fillStyle = rnd() < 0.5 ? '#ffe9a8' : '#3a3428'; x.fillRect(xx, yy, 6, 7); } x.fillStyle = '#fff6dc'; x.globalAlpha = 0.5; for (let xx = 0; xx < 128; xx += 12) x.fillRect(xx, 0, 2, 256); x.globalAlpha = 1; noise(x, 100); })
    ];
    const topM = new THREE.MeshBasicMaterial({ color: 0x0b0f1c }), cache = {};
    const sideM = (k, rx, ry, tint) => { const key = k + '|' + rx + '|' + ry + '|' + tint.getHex(); if (cache[key]) return cache[key]; const t = TX[k].clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return (cache[key] = new THREE.MeshBasicMaterial({ map: t, color: tint })); };
    const box = (w, h, d, x, y, z, k, tint) => {
      const rx = Math.max(1, Math.round(w / 14)), rz = Math.max(1, Math.round(d / 14)), ry = Math.max(1, Math.round(h / 34));
      const m = sideM(k, rx, ry, tint), m2 = sideM(k, rz, ry, tint.clone().multiplyScalar(0.62));
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [m2, m2, topM, topM, m, m]); b.position.set(x, y + h / 2, z); g.add(b); return b;
    };
    const beacon = (x, y, z, sc, col) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sp.scale.set(sc, sc, 1); sp.position.set(x, y, z); g.add(sp); return sp; };
    const basic = (col, o = {}) => new THREE.MeshBasicMaterial({ color: col, ...o });
    const rooftop = (x, y, z, w, d) => {
      const r = rnd();
      if (r < 0.35) { const tk = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 3, 8), basic(0x3a2a22)); tk.position.set(x + R(-0.3, 0.3) * w, y + 1.5, z + R(-0.3, 0.3) * d); g.add(tk); const cp = new THREE.Mesh(new THREE.ConeGeometry(1.8, 1.4, 8), basic(0x2a1e18)); cp.position.set(tk.position.x, y + 3.7, tk.position.z); g.add(cp); }
      else if (r < 0.65) { const hv = new THREE.Mesh(new THREE.BoxGeometry(R(3, 6), R(2, 4), R(3, 6)), basic(0x1a1e2c)); hv.position.set(x + R(-0.25, 0.25) * w, y + 1.5, z + R(-0.25, 0.25) * d); g.add(hv); }
      if (rnd() < 0.3) { const hh = R(10, 22), an = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, hh, 4), basic(0x1a1d2a)); an.position.set(x, y + hh / 2, z); g.add(an); beacon(x, y + hh, z, 5, 0xff3030); }
    };
    const tower = (cx, cz, w, d, h, k, tint, tiers) => {
      let y = -1, ww = w, dd = d, hh = h;
      for (let t = 0; t < tiers; t++) { const th = t === tiers - 1 ? hh : hh * R(0.45, 0.65); box(ww, th, dd, cx, y, cz, t % 2 && rnd() < 0.5 ? (k + 3) % 6 : k, tint); y += th - 1; hh -= th; ww *= R(0.62, 0.8); dd *= R(0.62, 0.8); if (hh < 6) break; }
      rooftop(cx, y + 1, cz, ww, dd); if (rnd() < 0.15) { const py = new THREE.Mesh(new THREE.ConeGeometry(ww * 0.75, R(8, 18), 4), basic(0x6a7a68)); py.rotation.y = Math.PI / 4; py.position.set(cx, y + 5, cz); g.add(py); }
    };
    // low waterfront brick and warehouses, lit
    for (let i = 0; i < 44; i++) { const x = -300 + i * 14 + R(-3, 3), w = R(9, 16), h = R(12, 30), z = -150 - R(0, 16); box(w, h, R(10, 16), x, -1, z, pick([2, 2, 3, 4]), new THREE.Color().setScalar(0.9)); if (rnd() < 0.25) rooftop(x, h - 1, z, w, w); }
    // four rows of towers, each fainter with distance
    for (let row = 0; row < 4; row++) {
      const n = 38 - row * 5, z0 = -185 - row * 46, dim = 1 - row * 0.15;
      for (let i = 0; i < n; i++) {
        const x = -300 + i * (600 / n) + R(-4, 4), w = R(12, 26), d = R(14, 24), h = 44 + row * 20 + R(0, 70 + row * 36) + (rnd() < 0.12 ? 60 : 0), k = pick([0, 0, 1, 1, 3, 4, 2]);
        const tint = new THREE.Color().setScalar(dim * R(0.85, 1.05));
        tower(x, z0 - R(0, 20), w, d, h, k, tint, 1 + Math.floor(rnd() * 3));
      }
    }
    // landmarks: Empire-State-style stepped tower, Chrysler-style crown, a slim supertall, and a tapered glass spire tower
    const tz = -200, pale = new THREE.Color(1, 0.95, 0.85), steel = new THREE.MeshBasicMaterial({ color: 0xdfe6f4 });
    box(34, 62, 30, -44, -1, tz, 5, pale); box(26, 36, 24, -44, 60, tz, 5, pale); box(18, 30, 18, -44, 95, tz, 5, pale); box(12, 24, 12, -44, 124, tz, 5, pale); box(7, 20, 7, -44, 147, tz, 5, pale);
    const esp = new THREE.Mesh(new THREE.ConeGeometry(2.6, 26, 8), basic(0xfff1cc)); esp.position.set(-44, 180, tz); g.add(esp); const eant = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 24, 4), steel); eant.position.set(-44, 205, tz); g.add(eant);
    beacon(-44, 150, tz, 46, 0xffd9a0); beacon(-44, 128, tz, 34, 0xffa0d0); beacon(-44, 218, tz, 9, 0xff4040);
    const cx2 = -4, cz2 = -186; box(18, 82, 18, cx2, -1, cz2, 0, pale); box(14, 40, 14, cx2, 80, cz2, 0, pale);
    for (let i = 0; i < 5; i++) { const rr = 7.4 - i * 1.25, ring = new THREE.Mesh(new THREE.CylinderGeometry(rr * 0.78, rr, 6.4, 20), basic(0xe8eefc)); ring.scale.z = 0.98; ring.position.set(cx2, 124 + i * 5.4, cz2); g.add(ring); const arch = new THREE.Mesh(new THREE.TorusGeometry(rr * 0.62, 0.35, 6, 14, Math.PI), basic(0xffe6a8)); arch.position.set(cx2, 124 + i * 5.4, cz2 + rr * 0.8); g.add(arch); }
    const csp = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.9, 30, 6), steel); csp.position.set(cx2, 168, cz2); g.add(csp); beacon(cx2, 140, cz2, 30, 0xfff0c0); beacon(cx2, 184, cz2, 8, 0xff4040);
    box(10, 190, 10, 22, -1, -192, 4, new THREE.Color(0.95, 0.98, 1)); beacon(22, 190, -192, 7, 0xff3030);
    const wt = new THREE.Mesh(new THREE.CylinderGeometry(9, 19, 160, 8, 1), new THREE.MeshBasicMaterial({ map: (() => { const t = TX[1].clone(); t.needsUpdate = true; t.repeat.set(4, 6); return t; })(), color: 0xd6e8ff })); wt.rotation.y = Math.PI / 8; wt.position.set(66, 80, -214); g.add(wt);
    box(28, 70, 28, 66, -1, -214, 1, new THREE.Color(0.9, 0.95, 1));
    const wsp = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 2.0, 62, 6), steel); wsp.position.set(66, 191, -214); g.add(wsp); beacon(66, 222, -214, 20, 0xffffff); beacon(66, 168, -214, 40, 0x9fd0ff);
    const lit2 = (px, py, pz) => { if (rnd() < 0.6) { const w2 = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3), new THREE.MeshBasicMaterial({ color: pick(WARM), transparent: true, opacity: 0.8 })); w2.position.set(px, py, pz); g.add(w2); } };
    // a tiny, distant apartment window with a couple very much not watching the fireworks
    {
      const c = document.createElement('canvas'); c.width = 128; c.height = 160; const x = c.getContext('2d');
      x.fillStyle = '#2a1a16'; x.fillRect(0, 0, 128, 160); const gl = x.createRadialGradient(64, 90, 6, 64, 90, 80); gl.addColorStop(0, '#ffe2a0'); gl.addColorStop(1, '#e8903c'); x.fillStyle = gl; x.fillRect(8, 8, 112, 144);
      x.fillStyle = '#7a2a3a'; x.beginPath(); x.moveTo(8, 8); x.lineTo(30, 8); x.quadraticCurveTo(22, 80, 8, 150); x.fill(); x.beginPath(); x.moveTo(120, 8); x.lineTo(98, 8); x.quadraticCurveTo(106, 80, 120, 150); x.fill();
      x.fillStyle = '#160a0e';
      const head = (cx, cy, r, rot) => { x.save(); x.translate(cx, cy); x.rotate(rot); x.beginPath(); x.ellipse(0, 0, r, r * 1.12, 0, 0, 7); x.fill(); x.restore(); };
      head(52, 70, 11, 0.25); head(76, 72, 11, -0.3);
      x.beginPath(); x.moveTo(26, 152); x.quadraticCurveTo(28, 100, 46, 88); x.lineTo(60, 92); x.quadraticCurveTo(62, 120, 64, 152); x.fill();
      x.beginPath(); x.moveTo(102, 152); x.quadraticCurveTo(100, 104, 82, 90); x.lineTo(68, 94); x.quadraticCurveTo(64, 120, 62, 152); x.fill();
      x.lineWidth = 7; x.lineCap = 'round'; x.strokeStyle = '#160a0e'; x.beginPath(); x.moveTo(44, 104); x.quadraticCurveTo(70, 118, 96, 104); x.stroke(); x.beginPath(); x.moveTo(84, 100); x.quadraticCurveTo(66, 108, 40, 98); x.stroke();
      x.fillStyle = '#2a1a16'; x.fillRect(62, 8, 4, 144); x.fillRect(8, 78, 112, 3);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const apt = new THREE.Mesh(new THREE.BoxGeometry(20, 46, 14), [sideM(2, 1, 1, new THREE.Color(0.6, 0.55, 0.55)), sideM(2, 1, 1, new THREE.Color(0.5, 0.45, 0.45)), topM, topM, sideM(2, 2, 3, new THREE.Color(0.85, 0.8, 0.8)), sideM(2, 2, 3, new THREE.Color(0.85, 0.8, 0.8))]); apt.position.set(-30, 22, -140); g.add(apt);
      const win = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 6.5), new THREE.MeshBasicMaterial({ map: t })); win.position.set(-30, 26, -132.9); g.add(win);
      const wg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb860, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); wg.scale.set(14, 14, 1); wg.position.set(-30, 26, -132.5); g.add(wg);
      for (let i = 0; i < 6; i++) lit2(-38 + (i % 3) * 8, 14 + Math.floor(i / 3) * 14, -132.9);
    }
    // the glow of a city at dusk, in two layers
    const hz = new THREE.Mesh(new THREE.PlaneGeometry(1100, 110), new THREE.MeshBasicMaterial({ color: 0xff9a5a, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); hz.position.set(0, 28, -176); g.add(hz);
    const hz2 = new THREE.Mesh(new THREE.PlaneGeometry(1100, 220), new THREE.MeshBasicMaterial({ color: 0xc86a8a, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); hz2.position.set(0, 70, -300); g.add(hz2);
    // the lit waterfront and its long reflections
    const rfG = new THREE.Group();
    for (let i = 0; i < 90; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: i % 3 ? 0xffd98a : 0xff7a4a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sp.scale.set(3.4, 3.4, 1); sp.position.set(-310 + i * 7 + R(0, 4), 1.4, -146 - R(0, 6)); g.add(sp); const rf = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb860, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); rf.scale.set(1.6, 9 + R(0, 8), 1); rf.position.set(sp.position.x, -5, sp.position.z + 6); rfG.add(rf); }
    // a lit suspension bridge, drifting aircraft and bands of haze between the rows
    {
      const pm = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
      const deckY = 13, x0 = 120, x1 = 360, zb = -128, tx = [170, 310], th = 58, cm = new THREE.LineBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.85, fog: true });
      pm(new THREE.BoxGeometry(x1 - x0, 0.9, 7), basic(0x23252e), (x0 + x1) / 2, deckY, zb);
      for (const x of tx) for (const s of [-1, 1]) { pm(new THREE.BoxGeometry(3, th, 3), basic(0x2c2e38), x, th / 2 - 1, zb + s * 3.4); }
      for (const x of tx) { pm(new THREE.BoxGeometry(3, 2.4, 10), basic(0x2c2e38), x, th * 0.7, zb); pm(new THREE.BoxGeometry(3, 2.4, 10), basic(0x2c2e38), x, th * 0.4, zb); }
      const cab = (xa, ya, xb2, yb, sag, zz) => { const pts = []; for (let i = 0; i <= 24; i++) { const u = i / 24, xx = xa + (xb2 - xa) * u, yy = ya + (yb - ya) * u - Math.sin(u * Math.PI) * sag; pts.push(new THREE.Vector3(xx, yy, zz)); } g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cm)); const hg = []; for (let i = 1; i < 24; i++) { const p0 = pts[i]; hg.push(p0.x, p0.y, zz, p0.x, deckY + 0.5, zz); } const ls = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xb89a70, transparent: true, opacity: 0.5 })); ls.geometry.setAttribute('position', new THREE.Float32BufferAttribute(hg, 3)); g.add(ls); };
      for (const s of [-1, 1]) { const zz = zb + s * 3.4; cab(tx[0], th - 2, tx[1], th - 2, th - deckY - 8, zz); cab(x0, deckY + 1, tx[0], th - 2, -4, zz); cab(tx[1], th - 2, x1, deckY + 1, -4, zz); }
      for (let x = x0; x <= x1; x += 4) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: x % 8 ? 0xffe0a0 : 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sp.scale.set(2.6, 2.6, 1); sp.position.set(x, deckY + 1.1, zb + (x % 8 ? 3.5 : -3.5)); g.add(sp); }
      for (const x of tx) beacon(x, th + 2, zb, 6, 0xff3030);
      const air = [0, 1].map(i => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sp.scale.set(5, 5, 1); g.add(sp); return sp; });
      frame(() => { air.forEach((s, i) => { const u = ((T * (0.012 + i * 0.006) + i * 0.5) % 1); s.position.set(-420 + u * 840, 200 + i * 50 + Math.sin(u * 6) * 6, -260 - i * 40); s.material.color.setHex(Math.sin(T * 3 + i) > 0.6 ? 0xff3030 : 0xe8f0ff); }); return !live; });
      for (const [zz, op] of [[-215, 0.1], [-262, 0.14], [-312, 0.18]]) { const hc = document.createElement('canvas'); hc.width = 4; hc.height = 128; const hg2 = hc.getContext('2d'), gr = hg2.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,150,110,0)'); gr.addColorStop(0.7, 'rgba(255,150,110,1)'); gr.addColorStop(1, 'rgba(255,190,140,0)'); hg2.fillStyle = gr; hg2.fillRect(0, 0, 4, 128); const hz3 = new THREE.Mesh(new THREE.PlaneGeometry(1200, 120), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(hc), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); hz3.position.set(0, 55, zz); g.add(hz3); }
    }
    // a mirrored copy sits under the (slightly see-through) water
    const world = new THREE.Group(); world.add(g); world.add(rfG);
    const mir = g.clone(); mir.scale.y = -1; mir.position.y = -0.5; world.add(mir);
    return world;
  }

  /* ------------ Central Park, golden hour ------------ */
  const pathX = z => Math.sin(z * 0.045) * 9 + Math.sin(z * 0.013) * 14;
  function makePark() {
    const sc = new THREE.Scene(), rnd = rngOf('park');
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256; const x = cv.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#4f8fdc'); gr.addColorStop(0.45, '#9cc8f0'); gr.addColorStop(0.78, '#ffd9a8'); gr.addColorStop(1, '#ffeccb'); x.fillStyle = gr; x.fillRect(0, 0, 4, 256);
    const bg = new THREE.CanvasTexture(cv); bg.colorSpace = THREE.SRGBColorSpace; sc.background = bg; sc.fog = new THREE.FogExp2(0xf6cfa0, 0.0034);
    sc.add(new THREE.HemisphereLight(0xfff1d6, 0x5a8a3e, 1.9)); const sun = new THREE.DirectionalLight(0xffdca0, 2.6); sun.position.set(70, 46, -150); sc.add(sun);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshStandardMaterial({ color: 0x69a650, roughness: 1 })); ground.rotation.x = -Math.PI / 2; sc.add(ground);
    for (let i = 0; i < 50; i++) { const p = new THREE.Mesh(new THREE.CircleGeometry(8 + rnd() * 18, 20), new THREE.MeshStandardMaterial({ color: rnd() < 0.5 ? 0x5c9a46 : 0x78b559, roughness: 1 })); p.rotation.x = -Math.PI / 2; p.position.set((rnd() - 0.5) * 320, 0.01, 60 - rnd() * 330); sc.add(p); }
    // the winding path, a ribbon of warm gravel
    const pts = [], N = 150; for (let i = 0; i <= N; i++) { const z = 50 - i * 2; pts.push([pathX(z), z]); }
    const pos = [], idx = []; pts.forEach(([px, z], i) => { const dx = i < N ? pts[i + 1][0] - px : px - pts[i - 1][0], dz = i < N ? pts[i + 1][1] - z : z - pts[i - 1][1], l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l; pos.push(px + nx * 3.2, 0.03, z + nz * 3.2, px - nx * 3.2, 0.03, z - nz * 3.2); if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setIndex(idx); pg.computeVertexNormals();
    sc.add(new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: 0xd9bf93, roughness: 1, side: THREE.DoubleSide })));
    // trees: greens and the first golds of autumn
    const cols = [0x3f8f3a, 0x5aa63f, 0x2f7a45, 0xd9a02b, 0xe0702e, 0x78b83c], trunk = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 1 });
    for (let i = 0; i < 190; i++) {
      const z = 70 - rnd() * 330, side = rnd() < 0.5 ? -1 : 1, x = pathX(z) + side * (7 + rnd() * 70); if (Math.abs(x - (pathX(-40) + 30)) < 17 && Math.abs(z + 40) < 17) continue;
      const g = new THREE.Group(), s = 0.8 + rnd() * 1.1, h = 3 + rnd() * 2; g.add(mesh(new THREE.CylinderGeometry(0.3, 0.5, h, 7), trunk, 0, h / 2, 0, false));
      const fc = new THREE.MeshStandardMaterial({ color: cols[Math.floor(rnd() * cols.length)], roughness: 0.9 });
      for (let k = 0; k < 3; k++) g.add(mesh(new THREE.IcosahedronGeometry(2.4 - k * 0.35, 1), fc, (rnd() - 0.5) * 1.6, h + 1.2 + k * 1.5, (rnd() - 0.5) * 1.6, false));
      g.scale.setScalar(s); g.position.set(x, 0, z); sc.add(g);
    }
    // a pond that catches the sun
    const pond = new THREE.Mesh(new THREE.CircleGeometry(15, 40), new THREE.MeshStandardMaterial({ color: 0x5aa6dc, roughness: 0.2, metalness: 0.2, emissive: 0x1a3c60 })); pond.rotation.x = -Math.PI / 2; pond.position.set(pathX(-40) + 30, 0.05, -40); sc.add(pond);
    // lamps and benches along the way
    for (let z = 40; z > -230; z -= 15) for (const sd of [-1, 1]) {
      const lx = pathX(z) + sd * 4.4, L = new THREE.Group(); L.add(mesh(new THREE.CylinderGeometry(0.07, 0.1, 4, 6), std(0x1d2a22), 0, 2, 0, false)); L.add(mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe3a0 }), 0, 4.15, 0, false));
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd78a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); gl.scale.set(2.6, 2.6, 1); gl.position.y = 4.15; L.add(gl); L.position.set(lx, 0, z); sc.add(L);
      if (Math.round(z) % 45 === 0 && sd === 1) { const B = new THREE.Group(); B.add(mesh(new THREE.BoxGeometry(2.2, 0.12, 0.7), std(0x8a5a2e), 0, 0.55, 0, false)); B.add(mesh(new THREE.BoxGeometry(2.2, 0.7, 0.1), std(0x8a5a2e), 0, 0.95, -0.32, false)); B.position.set(pathX(z) + 5.6, 0, z); B.rotation.y = -Math.PI / 2 + 0.2; sc.add(B); }
    }
    const sk = makeSkyline(); sc.add(sk);
    const sunG = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd08a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sunG.scale.set(240, 240, 1); sunG.position.set(70, 52, -330); sc.add(sunG);
    // grass, in blades: swaying with the wind (more of it the higher the quality)
    const nGrass = Q() >= 2 ? 26000 : Q() >= 1 ? 9000 : 0;
    if (nGrass) {
      const gg = new THREE.ConeGeometry(0.055, 0.75, 3, 1); gg.translate(0, 0.375, 0); const gu = { value: 0 };
      const gm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
      gm.onBeforeCompile = sh => { sh.uniforms.uT = gu; sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.x += sin(uT * 2.2 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5) * 0.16 * position.y; transformed.z += cos(uT * 1.7 + instanceMatrix[3].z * 0.6) * 0.1 * position.y;'); };
      const gi = new THREE.InstancedMesh(gg, gm, nGrass), mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), cc = new THREE.Color();
      for (let i = 0; i < nGrass; i++) {
        const z = 70 - rnd() * 330, off = (rnd() < 0.5 ? -1 : 1) * (4 + Math.pow(rnd(), 1.4) * 52), x = pathX(z) + off;
        e.set((rnd() - 0.5) * 0.3, rnd() * 6.283, (rnd() - 0.5) * 0.3); q.setFromEuler(e); const s = 0.7 + rnd() * 0.9;
        mm.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s * (0.8 + rnd() * 0.8), s)); gi.setMatrixAt(i, mm);
        gi.setColorAt(i, cc.setHSL(0.24 + rnd() * 0.06, 0.45 + rnd() * 0.2, 0.28 + rnd() * 0.16));
      }
      gi.frustumCulled = false; sc.add(gi); sc.userData.gU = gu;
    }
    if (Q() >= 1) sc.environment = skyEnv();
    if (Q() >= 2 && env.shadowsOn && env.shadowsOn()) {
      sc.traverse(o => { if (o.isMesh) { const gt = o.geometry.type; o.castShadow = gt !== 'PlaneGeometry' && gt !== 'CircleGeometry' && gt !== 'RingGeometry'; o.receiveShadow = true; } });
      sk.traverse(o => { o.castShadow = false; o.receiveShadow = false; }); sunShadow(sun, 40, 220); sc.add(sun.target); sc.userData.sun = sun;
    }
    return sc;
  }

  /* ---- the last scene: a dream of Baxter Street, South Boston, a long time ago (triple-deckers, a chain-link pocket park, a picnic table) ---- */
  function makeBaxter() {
    const sc = new THREE.Scene(), rnd = rngOf('baxter-street'), ud = { kids: [], motes: null };
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256; const cx = cv.getContext('2d'), gr = cx.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#a6c8ee'); gr.addColorStop(0.5, '#f8e0b8'); gr.addColorStop(1, '#fff1d6'); cx.fillStyle = gr; cx.fillRect(0, 0, 4, 256);
    const bg = new THREE.CanvasTexture(cv); bg.colorSpace = THREE.SRGBColorSpace; sc.background = bg; sc.fog = new THREE.FogExp2(0xfbe6c2, 0.014);
    sc.add(new THREE.HemisphereLight(0xfff2d8, 0x8a8a5a, 2.1)); const sun = new THREE.DirectionalLight(0xffd8a0, 2.4); sun.position.set(-14, 16, 12); sc.add(sun);
    const mat = (col, o = {}) => new THREE.MeshStandardMaterial({ color: col, roughness: o.r == null ? 0.9 : o.r, transparent: !!o.t, opacity: o.t || 1, side: o.ds ? THREE.DoubleSide : THREE.FrontSide });
    const put = (g, m, x, y, z, o = {}) => { const k = new THREE.Mesh(g, m); k.position.set(x, y, z); if (o.ry) k.rotation.y = o.ry; if (o.rz) k.rotation.z = o.rz; if (o.s) k.scale.set(...o.s); (o.p || sc).add(k); return k; };
    const B = (w, h, d, col, x, y, z, o) => put(new THREE.BoxGeometry(w, h, d), typeof col === 'object' ? col : mat(col), x, y, z, o);
    const Cy = (r1, r2, h, col, x, y, z, o) => put(new THREE.CylinderGeometry(r1, r2, h, 10), mat(col), x, y, z, o);
    const Sp = (r, col, x, y, z, o) => put(new THREE.SphereGeometry(r, 10, 8), mat(col), x, y, z, o);
    const gingham = (rx, ry) => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 64, 64); g.fillStyle = 'rgba(206,52,46,0.6)'; g.fillRect(0, 0, 32, 64); g.fillRect(0, 0, 64, 32); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return new THREE.MeshStandardMaterial({ map: t, roughness: 1 }); };
    // grass, sidewalk, street
    B(300, 0.1, 300, 0x86b862, 0, -0.05, 0); B(70, 0.12, 2, 0xb9a88e, 0, 0.02, -8.4); B(300, 0.06, 11, 0x4a4c52, 0, 0.0, 17); for (let i = -14; i < 14; i++) B(1.6, 0.02, 0.18, 0xf2d24a, i * 3.4, 0.05, 17);
    B(70, 0.14, 0.4, 0xc8c2b4, 0, 0.04, 11.5);
    // a row of triple-deckers, three bay windows tall, flat roofs and back porches
    const walls = [0xd8c7a4, 0x9db4c8, 0xc58c86, 0xe4d48c, 0x92ae98, 0xd9b99a, 0xb7a2c2], trims = [0xfaf5e8, 0xf4efe2, 0xf8f0e0];
    const house = (x, z, w, i, face) => {
      const col = walls[i % walls.length], tr = trims[i % 3], g = new THREE.Group(); g.position.set(x, 0, z); if (face) g.rotation.y = Math.PI; sc.add(g);
      B(w, 9, 6, col, 0, 4.5, 0, { p: g }); B(w + 0.5, 0.55, 6.5, tr, 0, 9.25, 0, { p: g }); B(w * 0.9, 0.4, 5.6, 0x55545a, 0, 9.6, 0, { p: g });
      B(3.2, 8.6, 1.2, col, -w * 0.18, 4.5, 3.6, { p: g });
      for (let f = 0; f < 3; f++) { for (const dx of [-1.0, 0, 1.0]) B(0.8, 1.5, 0.06, 0xb4d2e6, -w * 0.18 + dx, 2.2 + f * 2.8, 4.22, { p: g }); B(3.3, 0.18, 1.3, tr, -w * 0.18, 3.3 + f * 2.8, 3.62, { p: g }); B(1.0, 1.6, 0.06, 0xb4d2e6, w * 0.3, 2.3 + f * 2.8, 3.03, { p: g }); B(1.2, 0.12, 0.3, tr, w * 0.3, 1.45 + f * 2.8, 3.1, { p: g }); }
      B(1.0, 2.1, 0.07, 0x6a3a2a, w * 0.3, 1.05, 3.05, { p: g }); for (let s = 0; s < 3; s++) B(1.6, 0.18, 0.5, 0xbcb4a4, w * 0.3, 0.1 + s * 0.18, 3.55 - s * 0.45 + 0.0, { p: g });
      B(0.1, 9, 0.1, tr, -w / 2, 4.5, 3, { p: g }); B(0.1, 9, 0.1, tr, w / 2, 4.5, 3, { p: g });
    };
    for (let i = 0; i < 7; i++) house(-21 + i * 7, -12, 6.4, i, false);
    for (let i = 0; i < 7; i++) house(-21 + i * 7 + 2, 34, 6.4, i + 3, true);
    // a low chain-link fence round the little pocket park, a gate, a utility pole, a street lamp
    const fenceMat = mat(0xcfd8de, { t: 0.28, ds: true });
    for (const sx of [-9.5, 9.5]) { put(new THREE.PlaneGeometry(18.5, 1.3), fenceMat, sx, 0.7, 1.2, { ry: Math.PI / 2 }); for (let k = 0; k < 8; k++) Cy(0.04, 0.04, 1.4, 0x8a9096, sx, 0.7, -7.6 + k * 2.65); }
    put(new THREE.PlaneGeometry(19, 1.3), fenceMat, 0, 0.7, 10.5); for (let k = 0; k < 8; k++) Cy(0.04, 0.04, 1.4, 0x8a9096, -9.5 + k * 2.7, 0.7, 10.5);
    Cy(0.18, 0.22, 11, 0x5a4330, -13, 5.5, -7.6); B(3.2, 0.2, 0.2, 0x5a4330, -13, 10, -7.6); B(2.2, 0.16, 0.16, 0x5a4330, -13, 8.8, -7.6);
    Cy(0.07, 0.09, 4.4, 0x3a3d44, 11.4, 2.2, 11.5); B(1.0, 0.1, 0.2, 0x3a3d44, 10.9, 4.4, 11.5); put(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff0b8 }), 10.4, 4.3, 11.5);
    // trees
    for (const [tx, tz, s] of [[-8, -5, 1.3], [11.5, -5.5, 1.5], [-12, 7, 1.0], [-15, 2, 1.6], [17, 0, 1.4], [-19, -4, 1.5]]) { Cy(0.28 * s, 0.38 * s, 4.2 * s, 0x6a4a2a, tx, 2.1 * s, tz); for (let k = 0; k < 4; k++) Sp((1.8 + rnd() * 0.8) * s, [0x4f9a3a, 0x68ae44, 0x5aa03c, 0xb8b43a][k % 4], tx + (rnd() - 0.5) * 2.2 * s, (4.4 + rnd() * 1.4) * s, tz + (rnd() - 0.5) * 2 * s); }
    // two old parked sedans and a basketball hoop
    const car = (x, col, ry) => { const g = new THREE.Group(); g.position.set(x, 0, 13.4); g.rotation.y = ry; sc.add(g); B(4.4, 0.7, 1.8, col, 0, 0.7, 0, { p: g }); B(2.4, 0.65, 1.6, col, -0.1, 1.33, 0, { p: g }); B(2.2, 0.5, 1.62, 0xb4d2e6, -0.1, 1.35, 0, { p: g }); for (const wx of [-1.4, 1.4]) for (const wz of [-0.9, 0.9]) put(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 12), mat(0x1c1c20), wx, 0.34, wz, { p: g }).rotation.x = Math.PI / 2; };
    car(-6, 0x8a2a2a, 0); car(5, 0x2f5a8a, 0);
    // the picnic table: gingham tablecloth, benches, a platter of wings, plates, lemonade
    const top = gingham(8, 2.4), sideL = gingham(8, 0.6), sideE = gingham(2.4, 0.6);
    B(6.6, 0.06, 1.9, top, 0, 0.7, 0); B(6.6, 0.4, 0.03, sideL, 0, 0.49, 0.95); B(6.6, 0.4, 0.03, sideL, 0, 0.49, -0.95); B(0.03, 0.4, 1.9, sideE, 3.3, 0.49, 0); B(0.03, 0.4, 1.9, sideE, -3.3, 0.49, 0);
    B(6.2, 0.08, 0.42, 0x9a6a3a, 0, 0.36, 1.3); B(6.2, 0.08, 0.42, 0x9a6a3a, 0, 0.36, -1.3); for (const sx of [-2.6, 2.6]) for (const sz of [-1.3, 1.3]) B(0.1, 0.36, 0.36, 0x7a5028, sx, 0.18, sz);
    const wing = (x, y, z, ry) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; const m = put(new THREE.SphereGeometry(0.075, 8, 6), mat(0xb8571f, { r: 0.45 }), 0, 0, 0, { p: g, s: [1.5, 0.85, 1] }); put(new THREE.CylinderGeometry(0.02, 0.025, 0.1, 6), mat(0xf4ecd8), 0.12, 0, 0, { p: g }).rotation.z = Math.PI / 2; sc.add(g); return g; };
    Cy(0.46, 0.46, 0.03, 0xf2eee4, 0, 0.75, 0); for (let k = 0; k < 20; k++) wing((rnd() - 0.5) * 0.5, 0.8 + (k % 3) * 0.07 + (k > 12 ? 0.06 : 0), (rnd() - 0.5) * 0.5, rnd() * 6.28);
    for (const sx of [-1.5, 1.5]) { Cy(0.15, 0.12, 0.34, 0xf6e27a, sx, 0.9, 0); Cy(0.2, 0.2, 0.08, 0xf2eee4, sx + 0.5, 0.78, 0.2); }
    ud.seatX = []; for (let i = 0; i < 8; i++) ud.seatX.push(-2.7 + i * 0.77);
    for (const sx of ud.seatX) for (const sz of [-0.55, 0.55]) { Cy(0.19, 0.19, 0.02, 0xffffff, sx, 0.74, sz); wing(sx - 0.04, 0.79, sz, rnd() * 6); wing(sx + 0.05, 0.79, sz + 0.03, rnd() * 6); Cy(0.05, 0.04, 0.12, [0xe84a6a, 0x4a7ae8, 0xffd23a, 0x3aa86a][(rnd() * 4) | 0], sx + 0.26, 0.78, sz); }
    // dust motes drifting in the golden light
    const mp = new Float32Array(160 * 3); for (let i = 0; i < 160; i++) { mp[i * 3] = (rnd() - 0.5) * 24; mp[i * 3 + 1] = rnd() * 7; mp[i * 3 + 2] = (rnd() - 0.5) * 18; }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3)); ud.motes = new THREE.Points(mg, new THREE.PointsMaterial({ color: 0xfff4d0, size: 0.09, transparent: true, opacity: 0.8, depthWrite: false })); sc.add(ud.motes);
    sc.userData = ud; return sc;
  }
  const cupOf = () => { const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.13, 10), std(0xf4ece0), 0, 0, 0, false)); g.add(mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.025, 10), std(0x3a2a20), 0, 0.075, 0, false)); g.add(mesh(new THREE.CylinderGeometry(0.057, 0.057, 0.045, 10), std(0x8a5a3a), 0, -0.01, 0, false)); return g; };

  /* ------------ the seeded chaos (the same for every viewer of the same vote) ------------ */
  const rngOf = seed => { let a = hash(String(seed || 'tribal')) | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  function plan(seed, jurors, cast, winId) {
    const r = rngOf(seed), js = jurors || [];
    const victim = js.length ? js[Math.floor(r() * js.length)] : null;
    const rest = js.filter(j => !victim || j.id !== victim.id), hat = rest.length ? rest[Math.floor(r() * rest.length)] : null;
    return { victim, hat, arrested: (cast || []).filter(c => c.id !== winId) };
  }
  function standings(results, cast) {
    const total = {}; (results || []).forEach(r => { total[r.finalistId] = (total[r.finalistId] || 0) + 1; });
    const top = Math.max(0, ...Object.values(total)), leaders = cast.filter(c => (total[c.id] || 0) === top && top > 0);
    return { total, top, win: leaders.length === 1 ? leaders[0] : null };
  }
  const facts = (seed, jurors, finalists, results) => {
    const cast = finalists.map(f => ({ id: f.id, name: f.name })), st = standings(results, cast), pl = plan(seed, jurors, cast, st.win && st.win.id);
    return st.win ? { victim: pl.victim && pl.victim.name, hat: pl.hat && pl.hat.name, arrested: pl.arrested.map(c => c.name) } : null;
  };
  function addCrutches(a) {
    const wood = std(0xc9a46a);
    for (const sd of [-1, 1]) { const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.45, 6), wood, 0, 0.72, 0, false)); g.add(mesh(new THREE.BoxGeometry(0.22, 0.04, 0.05), wood, 0, 1.43, 0, false)); g.add(mesh(new THREE.BoxGeometry(0.14, 0.04, 0.04), std(0x333333), 0, 0.85, 0, false)); g.position.set(sd * 0.5, -0.93, 0.18); g.rotation.z = sd * 0.12; a.av.add(g); }
    a.av.userData.legsG[0].add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.55, 10), std(0xffffff), 0, -0.62, 0.02, false));
  }

  /* ---- the three exits after the torch is snuffed ---- */
  const FATES = ['explode', 'angel', 'hole'];
  let fateIds = [], fateSeed = 0;
  const fateOf = id => { const i = fateIds.indexOf(id); return i < 0 ? null : FATES[(i + fateSeed) % 3]; };
  async function doFate(a, fate, nm) {
    const P0 = () => V(a.x, 1.2 + a.gy, a.z), H = V(a.x + 2.6, 3.0, a.z + 1.6);
    shot(() => ({ p: V(a.x + 4.4, 2.6, a.z - 5.4), l: fate === 'hole' ? V(a.x + 1.2, 2.2, a.z + 0.8) : V(a.x, 1.9 + a.gy * 0.8, a.z), fov: 56 }), { rate: 2.2, cut: true });
    if (fate === 'explode') {
      say(nm, 'I feel strange. Why am I so… round?'); sfx('magic'); a.pose({ lz: -1.3, rz: 1.3 });
      await tween(1.7, u => { const k = 1 + u * u * 1.7; a.av.scale.set(k, k * (1 + u * 0.2), k); a.roll = Math.sin(u * 70) * 0.14 * u; if (Math.random() < u) spawn(P0(), { color: 0xffb040, add: true, life: 0.4, a: 0.3, b: 0.05, v: V((Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3) }); }, u => u);
      const p = P0(); sfx('boom'); flash('#ffe2a0', 0.55, 0.45); a.av.visible = false; a.av.scale.set(1, 1, 1); a.roll = 0; a.pose(null);
      sparks(p, 100, 0xffd27a, 10); sparks(p, 60, 0xff5a3a, 8); smoke(p, 26);
      for (let i = 0; i < 70; i++) spawn(p, { color: [0xff4d6d, 0x4dd2ff, 0xffe14d, 0x7dff6b, 0xd36bff][i % 5], life: 1.6 + Math.random(), a: 0.28, b: 0.2, v: V((Math.random() - 0.5) * 11, 4 + Math.random() * 8, (Math.random() - 0.5) * 11), g: -9 });
      say(nm, '…pop.'); await sleep(1.6);
    } else if (fate === 'angel') {
      const gold = new THREE.MeshBasicMaterial({ color: 0xffe9a0, fog: false }), wm = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.6 });
      const wings = new THREE.Group(), L2 = new THREE.Group(), R2 = new THREE.Group();
      for (const [g2, sd] of [[L2, -1], [R2, 1]]) for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 6), wm); f.scale.set(1.5 - i * 0.25, 0.07, 0.38); f.position.set(sd * (0.75 - i * 0.08), 0.18 - i * 0.2, 0); f.rotation.z = sd * (0.3 + i * 0.2); g2.add(f); }
      wings.add(L2, R2); wings.position.set(0, 1.3, -0.22); wings.scale.setScalar(0.01); a.av.add(wings);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 8, 28), gold); halo.rotation.x = Math.PI / 2; halo.position.set(0, 2.1, 0); halo.scale.setScalar(0.01); a.av.add(halo);
      const ray = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 60, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff3c0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); ray.position.set(a.x, 30, a.z); add(ray);
      say(nm, 'Is that a light? I think I am a little bit dead.'); sfx('magic');
      await tween(0.9, u => { wings.scale.setScalar(u); halo.scale.setScalar(u); ray.material.opacity = u * 0.35; a.pose({ lz: -0.6 * u, rz: 0.6 * u }); }, u => u);
      sfx('good'); a.hx = 0;
      await tween(3.4, u => { a.gy = 0.01 + easeIn(u) * 30; const fl = Math.sin(T * 13) * 0.55; L2.rotation.z = -fl; R2.rotation.z = fl; halo.rotation.z = T * 2; a.yaw += 0.01; if (Math.random() < 0.8) spawn(V(a.x + (Math.random() - 0.5), a.gy + 1 + Math.random(), a.z + (Math.random() - 0.5)), { color: 0xfff0b0, add: true, life: 1.0, a: 0.3, b: 0.05, v: V(0, -1.2, 0) }); }, u => u);
      a.av.visible = false; a.av.remove(wings); a.av.remove(halo); dropObj(ray); a.gy = 0.01; a.pose(null);
    } else {
      const hole = new THREE.Group(), core = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false })), disc = new THREE.Mesh(new THREE.RingGeometry(1.25, 3.1, 56), new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })), disc2 = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.7, 56), new THREE.MeshBasicMaterial({ color: 0xc86bff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      disc.rotation.x = disc2.rotation.x = 1.15; hole.add(core, disc, disc2); hole.position.copy(H); hole.scale.setScalar(0.01); add(hole);
      say(nm, 'Oh no. Is that a black hole? That is a black hole.'); sfx('whoosh');
      const spin = frame(() => { disc.rotation.z = T * 3; disc2.rotation.z = -T * 5; return !hole.parent; });
      await tween(1.0, u => { hole.scale.setScalar(u); }, easeOut);
      const st = V(a.x, a.gy, a.z), y0 = a.yaw; a.pose({ lz: -1.4, rz: 1.4 }); sfx('magic');
      await tween(2.8, u => { const k = u * u; a.x = lerp(st.x, H.x, k); a.z = lerp(st.z, H.z, k); a.gy = lerp(0.01, H.y - 1.0, k); const sc2 = 1 - 0.92 * k; a.av.scale.set(sc2, sc2, sc2); a.yaw = y0 + u * u * 24; a.pitch = u * 5; a.roll = u * 2.5; if (Math.random() < 0.7) { const an = Math.random() * 6.283; spawn(V(H.x + Math.cos(an) * 3, H.y, H.z + Math.sin(an) * 3), { color: 0xffa050, add: true, life: 0.7, a: 0.3, b: 0.05, v: V(-Math.cos(an) * 4, 0, -Math.sin(an) * 4) }); } }, u => u);
      a.av.visible = false; a.av.scale.set(1, 1, 1); a.pitch = 0; a.roll = 0; a.gy = 0.01; a.pose(null);
      sfx('boom'); flash('#d9b8ff', 0.45, 0.4);
      await tween(0.7, u => { hole.scale.setScalar(1 - u); }, easeIn); dropObj(hole); sparks(H, 40, 0xc86bff, 6);
    }
  }
  function makePigeon() {
    const g = new THREE.Group(), gray = std(0x8d939e, { roughness: 0.9 }), dk = std(0x4d525c), neck = std(0x3f8f7a, { roughness: 0.3, metalness: 0.4 }), pink = std(0xd9728a), orange = std(0xe89a3a);
    const body = mesh(new THREE.SphereGeometry(0.17, 10, 8), gray, 0, 0, 0, false); body.scale.set(0.95, 0.85, 1.5); g.add(body);
    g.add(mesh(new THREE.SphereGeometry(0.12, 8, 6), neck, 0, 0.08, 0.2, false)); g.add(mesh(new THREE.SphereGeometry(0.085, 8, 6), gray, 0, 0.17, 0.3, false));
    const bk = mesh(new THREE.ConeGeometry(0.025, 0.08, 5), orange, 0, 0.16, 0.38, false); bk.rotation.x = Math.PI / 2; g.add(bk);
    for (const s of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(0.014, 5, 4), std(0xff6a2a), s * 0.05, 0.19, 0.33, false));
    const tail = mesh(new THREE.BoxGeometry(0.16, 0.025, 0.2), dk, 0, 0.0, -0.3, false); tail.rotation.x = 0.2; g.add(tail);
    const wings = [];
    for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(s * 0.1, 0.07, 0.02); const wm = mesh(new THREE.BoxGeometry(0.34, 0.02, 0.26), dk, s * 0.17, 0, 0, false); w.add(wm); const tip = mesh(new THREE.BoxGeometry(0.16, 0.015, 0.2), gray, s * 0.4, 0, -0.03, false); w.add(tip); g.add(w); wings.push(w); }
    for (const s of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.12, 4), pink, s * 0.05, -0.17, 0.02, false));
    g.userData = { wings }; return g;
  }
  function makeWater() {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: true,
      uniforms: { uT: { value: 0 } },
      vertexShader: `uniform float uT; varying vec3 vW; varying vec3 vN;
        vec3 wave(vec2 p, vec2 d, float k, float a, float sp){ float ph = dot(p, d) * k + uT * sp; return vec3(cos(ph) * a * k * d.x, 0.0, cos(ph) * a * k * d.y) + vec3(0.0, sin(ph) * a, 0.0); }
        void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vec2 p = w.xz; float y = 0.0; vec2 sl = vec2(0.0);
          float ks[4]; ks[0] = 0.55; ks[1] = 0.9; ks[2] = 1.7; ks[3] = 3.1; float as_[4]; as_[0] = 0.09; as_[1] = 0.05; as_[2] = 0.022; as_[3] = 0.01;
          vec2 ds[4]; ds[0] = normalize(vec2(1.0, 0.3)); ds[1] = normalize(vec2(-0.4, 1.0)); ds[2] = normalize(vec2(0.7, -0.8)); ds[3] = normalize(vec2(-1.0, -0.2));
          for (int i = 0; i < 4; i++) { float ph = dot(p, ds[i]) * ks[i] + uT * (0.8 + float(i) * 0.5); y += sin(ph) * as_[i]; sl += ds[i] * cos(ph) * as_[i] * ks[i]; }
          w.y += y; vW = w.xyz; vN = normalize(vec3(-sl.x, 1.0, -sl.y)); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uT; varying vec3 vW; varying vec3 vN;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
        void main(){
          vec3 V = normalize(cameraPosition - vW); vec2 q = vW.xz; float dd = length(vW - cameraPosition), near = exp(-dd * 0.012);
          vec3 N = normalize(vN + vec3(noise(q * 2.2 + uT * 0.7) - 0.5, 0.0, noise(q * 2.2 - uT * 0.6 + 9.0) - 0.5) * 0.28 * (0.3 + 0.7 * near) + vec3(noise(q * 7.0 + uT * 1.4) - 0.5, 0.0, noise(q * 7.0 - uT * 1.2) - 0.5) * 0.1 * near);
          float fr = pow(1.0 - max(dot(N, V), 0.0), 4.0) * 0.92 + 0.05;
          vec3 R = reflect(-V, N);
          vec3 deep = vec3(0.02, 0.06, 0.12), shallow = vec3(0.05, 0.17, 0.25);
          vec3 sky = mix(vec3(0.42, 0.26, 0.36), vec3(0.05, 0.07, 0.2), clamp(R.y * 2.6, 0.0, 1.0));
          vec3 col = mix(mix(deep, shallow, noise(q * 0.4) * 0.5), sky, fr);
          // the city's glare, broken into glittering streaks
          float glare = pow(max(dot(R, normalize(vec3(0.0, 0.07, -1.0))), 0.0), 70.0);
          float sp = smoothstep(0.55, 0.95, noise(q * vec2(3.0, 0.8) + uT * 0.9));
          col += vec3(1.0, 0.68, 0.38) * glare * (0.3 + sp * 1.6);
          float glit = pow(max(dot(R, normalize(vec3(0.0, 0.2, -1.0))), 0.0), 600.0) * smoothstep(0.7, 1.0, noise(q * 5.0 + uT * 2.0)) * 5.0;
          col += vec3(1.0, 0.92, 0.75) * glit;
          // foam crests
          float crest = smoothstep(0.78, 0.97, noise(q * 1.3 + uT * 0.35)) * 0.07; col += vec3(0.8, 0.85, 0.95) * crest * (1.0 - fr);
          float d = length(vW - cameraPosition); col = mix(col, vec3(0.30, 0.2, 0.32), 1.0 - exp(-d * 0.0009));
          gl_FragColor = vec4(col, mix(0.9, 0.985, fr)); }`
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600, 220, 220), mat); m.rotation.x = -Math.PI / 2; m.frustumCulled = false; m.userData.mat = mat; return m;
  }
  function makeTiger() {
    const g = new THREE.Group(), org = std(0xe0801e, { roughness: 0.8 }), blk = std(0x17110c), wht = std(0xf2e8d8);
    const body = mesh(new THREE.SphereGeometry(1, 14, 10), org, 0, 0.85, 0, false); body.scale.set(0.5, 0.48, 1.25); g.add(body);
    for (let i = 0; i < 8; i++) { const zz = -0.95 + i * 0.27, k = Math.sqrt(Math.max(0.05, 1 - (zz / 1.25) ** 2)); const r = mesh(new THREE.TorusGeometry(0.49 * k + 0.02, 0.028, 5, 14), blk, 0, 0.85, zz, false); r.scale.y = 0.96; g.add(r); }
    const head = new THREE.Group(); head.position.set(0, 1.0, 1.25); g.add(head); head.add(mesh(new THREE.SphereGeometry(0.34, 12, 10), org, 0, 0, 0.05, false)); head.add(mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), wht, 0, -0.08, 0.3, false)); head.add(mesh(new THREE.BoxGeometry(0.09, 0.06, 0.06), blk, 0, 0.02, 0.46, false));
    for (const s of [-1, 1]) { head.add(mesh(new THREE.SphereGeometry(0.1, 8, 6), org, s * 0.24, 0.28, -0.05, false)); head.add(mesh(new THREE.SphereGeometry(0.035, 6, 5), std(0xffe060), s * 0.15, 0.1, 0.3, false)); }
    const legs = [];
    for (const [x, z] of [[-0.3, 0.8], [0.3, 0.8], [-0.3, -0.8], [0.3, -0.8]]) { const lg = new THREE.Group(); lg.position.set(x, 0.75, z); g.add(lg); lg.add(mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.75, 7), org, 0, -0.38, 0, false)); lg.add(mesh(new THREE.SphereGeometry(0.11, 7, 6), blk, 0, -0.76, 0.04, false)); legs.push(lg); }
    const tail = new THREE.Group(); tail.position.set(0, 0.95, -1.2); g.add(tail); const tl = mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.3, 6), org, 0, 0.4, -0.3, false); tl.rotation.x = -0.9; tail.add(tl);
    g.userData = { legs, head, tail }; g.scale.setScalar(1.35); return g;
  }
  function makeShark() {
    const g = new THREE.Group(), gr = std(0x6f7c88, { roughness: 0.5 });
    const body = mesh(new THREE.SphereGeometry(1, 14, 10), gr, 0, 0, 0, false); body.scale.set(0.9, 0.7, 3); g.add(body);
    const fin = mesh(new THREE.ConeGeometry(0.45, 1.5, 4), gr, 0, 0.9, -0.2, false); fin.rotation.x = -0.25; g.add(fin);
    const tail = mesh(new THREE.ConeGeometry(0.5, 1.6, 4), gr, 0, 0.3, -3.2, false); tail.rotation.x = -Math.PI / 2 - 0.5; g.add(tail);
    g.add(mesh(new THREE.SphereGeometry(0.12, 8, 6), std(0x111111), 0.5, 0.25, 2.1, false)); g.add(mesh(new THREE.SphereGeometry(0.12, 8, 6), std(0x111111), -0.5, 0.25, 2.1, false));
    return g;
  }
  function makeCap() {
    const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(0.125, 0.135, 0.075, 12), std(0x16264f), 0, 0, 0, false)); g.add(mesh(new THREE.BoxGeometry(0.22, 0.015, 0.11), std(0x0b0b0b), 0, -0.03, 0.13, false)); g.add(mesh(new THREE.SphereGeometry(0.02, 6, 5), std(0xe0b44a, { metalness: 0.7 }), 0, 0.0, 0.14, false));
    g.position.set(0, 0.12, 0.01); g.rotation.x = -0.15; return g;
  }
  function makePoliceBoat() {
    const g = new THREE.Group(), wht = std(0xf4f4f4), blu = std(0x1f3a8a);
    g.add(mesh(new THREE.BoxGeometry(3.2, 0.9, 9), wht, 0, 0.3, 0)); g.add(mesh(new THREE.CylinderGeometry(1.84, 1.84, 0.9, 3), wht, 0, 0.3, 5.6)); g.add(mesh(new THREE.BoxGeometry(3.24, 0.3, 9.02), blu, 0, 0.4, 0));
    g.add(mesh(new THREE.BoxGeometry(2.4, 1.5, 3), wht, 0, 1.5, -1.2)); g.add(mesh(new THREE.BoxGeometry(2.45, 0.5, 2.4), std(0x20344f), 0, 1.7, -1.1));
    const bar = mesh(new THREE.BoxGeometry(1.6, 0.18, 0.4), std(0x222222), 0, 2.35, -1.2); g.add(bar);
    const red = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff2020, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); red.scale.set(4, 4, 1); red.position.set(-0.55, 2.5, -1.2); g.add(red);
    const blue = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x2060ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); blue.scale.set(4, 4, 1); blue.position.set(0.55, 2.5, -1.2); g.add(blue);
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = '#1f3a8a'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#fff'; x.font = '700 38px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('NYPD HARBOR', 128, 34);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; for (const sd of [-1, 1]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(4, 0.8), new THREE.MeshBasicMaterial({ map: tex })); pl.position.set(sd * 1.62, 0.6, 0); pl.rotation.y = sd * Math.PI / 2; g.add(pl); }
    g.userData = { red, blue }; return g;
  }
  function makeBird() {
    const g = new THREE.Group(), wh = std(0xf2f2f2, { roughness: 0.7 });
    const b = mesh(new THREE.SphereGeometry(0.4, 10, 8), wh, 0, 0, 0, false); b.scale.set(0.8, 0.7, 1.5); g.add(b);
    g.add(mesh(new THREE.ConeGeometry(0.1, 0.3, 6), std(0xffb020), 0, 0, 0.7, false)).rotation.x = Math.PI / 2;
    const wings = [];
    for (const sd of [-1, 1]) { const piv = new THREE.Group(); piv.position.set(sd * 0.25, 0.1, 0); piv.add(mesh(new THREE.BoxGeometry(1.4, 0.05, 0.6), std(0xdadada), sd * 0.7, 0, 0, false)); g.add(piv); wings.push(piv); }
    g.userData = { wings }; return g;
  }
  function makeRat() {
    const g = new THREE.Group(), gr = std(0x55504c);
    const b = mesh(new THREE.SphereGeometry(0.5, 10, 8), gr, 0, 0.3, 0, false); b.scale.set(1.6, 0.8, 0.8); g.add(b);
    g.add(mesh(new THREE.SphereGeometry(0.28, 8, 6), gr, 0.85, 0.32, 0, false));
    g.add(mesh(new THREE.ConeGeometry(0.1, 0.35, 5), std(0xe9a6a6), 1.2, 0.3, 0, false)).rotation.z = -Math.PI / 2;
    for (const sd of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(0.1, 6, 5), std(0xe9a6a6), 0.85, 0.6, sd * 0.16, false));
    const tail = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 5), std(0xe9a6a6), -1.1, 0.25, 0, false); tail.rotation.z = Math.PI / 2; g.add(tail);
    const pz = mesh(new THREE.ConeGeometry(0.55, 0.05, 3), std(0xf2a43a), 1.25, 0.72, 0, false); pz.rotation.z = -Math.PI / 2 + 0.2; g.add(pz); g.add(mesh(new THREE.SphereGeometry(0.09, 6, 5), std(0xc23b2a), 1.4, 0.76, 0.05, false));
    g.scale.setScalar(1.3); return g;
  }

  function makeUfo() {
    const ufo = new THREE.Group(); ufo.add(mesh(new THREE.SphereGeometry(0.34, 14, 8), std(0xb8c2d0, { metalness: 0.7, roughness: 0.3 }), 0, 0, 0, false)); ufo.children[0].scale.set(1, 0.28, 1); ufo.add(mesh(new THREE.SphereGeometry(0.17, 12, 8), new THREE.MeshStandardMaterial({ color: 0x9be8ff, emissive: 0x2a8cff, transparent: true, opacity: 0.85 }), 0, 0.08, 0, false));
    const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x7dffb0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); g.scale.set(1.2, 0.7, 1); ufo.add(g); ufo.userData.glow = g; return ufo;
  }
  function makeLlama() {
    const g = new THREE.Group(), fur = std(0xf0e6cf, { roughness: 1 }); g.add(mesh(new THREE.BoxGeometry(1.7, 1.0, 0.7), fur, 0, 1.3, 0, false));
    for (const [x, z] of [[-0.6, 0.22], [0.6, 0.22], [-0.6, -0.22], [0.6, -0.22]]) g.add(mesh(new THREE.BoxGeometry(0.18, 0.95, 0.18), fur, x, 0.47, z, false));
    g.add(mesh(new THREE.BoxGeometry(0.3, 1.1, 0.3), fur, 0.95, 2.0, 0, false), mesh(new THREE.BoxGeometry(0.62, 0.34, 0.34), fur, 1.2, 2.65, 0, false), mesh(new THREE.BoxGeometry(0.1, 0.3, 0.1), fur, 1.0, 2.95, 0.1, false), mesh(new THREE.BoxGeometry(0.1, 0.3, 0.1), fur, 1.0, 2.95, -0.1, false));
    const sun = mesh(new THREE.BoxGeometry(0.3, 0.1, 0.4), std(0x111111), 1.45, 2.72, 0, false); g.add(sun); return g;
  }
  /* ------------ the Jim in New York montage ------------ */
  const JIM_LOOK = { build: 'm', skin: 1, hair: 0, hairColor: 5 };
  function signMat(text, bg, fg, w = 512, h = 128, fpx = 64, border = null) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    if (border) { g.strokeStyle = border; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let fs = fpx; g.font = `800 ${fs}px Georgia, serif`;
    while (g.measureText(text).width > w - 40 && fs > 14) { fs -= 2; g.font = `800 ${fs}px Georgia, serif`; }
    g.fillText(text, w / 2, h / 2 + 3); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshBasicMaterial({ map: t, fog: false });
  }
  function cityBlocks(sc, rnd, z0, z1, gap, innerX, lit = true) {
    const R = (a2, b2) => a2 + rnd() * (b2 - a2), pick = arr => arr[Math.floor(rnd() * arr.length)];
    const tex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
    // upper floors: 4 windows by 8 floors per tile, with lintels, sills, curtains and the odd lit room
    const STYLES = [['#8a4a3a', '#d8cbb4', '#2a1612'], ['#b49a78', '#efe6d2', '#241c14'], ['#6e747e', '#c9cdd4', '#161a22'], ['#5a3a30', '#cdbba0', '#1c110d'], ['#a8826a', '#e8dcc6', '#2a1c14']];
    const upper = STYLES.map(([wall, trim, dark]) => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d'); g.fillStyle = wall; g.fillRect(0, 0, 128, 256);
      for (let i = 0; i < 260; i++) { g.globalAlpha = 0.07; g.fillStyle = rnd() < 0.5 ? '#000' : '#fff'; g.fillRect(rnd() * 128, rnd() * 256, 4 + rnd() * 8, 2); } g.globalAlpha = 1;
      for (let r = 0; r < 8; r++) for (let cI = 0; cI < 4; cI++) {
        const x = cI * 32 + 6, y = r * 32 + 6, on = lit && rnd() < 0.5;
        g.fillStyle = trim; g.fillRect(x - 2, y - 3, 24, 4); g.fillRect(x - 3, y + 21, 26, 4);
        const gr = g.createLinearGradient(0, y, 0, y + 22); if (on) { gr.addColorStop(0, '#ffe6a8'); gr.addColorStop(1, '#f0a850'); } else { gr.addColorStop(0, '#34506e'); gr.addColorStop(1, '#0e1a2a'); } g.fillStyle = gr; g.fillRect(x, y, 20, 21);
        if (on && rnd() < 0.5) { g.fillStyle = rnd() < 0.5 ? '#c85a5a' : '#5a8ac8'; g.globalAlpha = 0.75; g.fillRect(x, y, 6, 21); g.fillRect(x + 14, y, 6, 21); g.globalAlpha = 1; }
        if (on && rnd() < 0.3) { g.fillStyle = dark; g.beginPath(); g.arc(x + 10, y + 12, 3.2, 0, 7); g.fill(); g.fillRect(x + 7, y + 14, 6, 7); }
        g.fillStyle = dark; g.fillRect(x + 9, y, 2, 21); g.fillRect(x, y + 9, 20, 2);
      }
      return tex(c);
    });
    // ground floor: shops with a sign band, a lit display window, a door and a clear name
    const SHOPS = [['DELI & GROCERY', '#1f6b3a', '#fff3c8'], ['JOE\'S PIZZA', '#b8242b', '#fff6e0'], ['BAGELS', '#274a7a', '#ffe9a0'], ['PHARMACY', '#0d7a4e', '#ffffff'], ['COFFEE', '#4a2c1c', '#ffe2b0'], ['BAR & GRILL', '#2a1a2e', '#ffcf70'], ['LAUNDROMAT', '#2a5a8a', '#ffffff'], ['BODEGA', '#8a5a1a', '#fff0c0'], ['NAIL SPA', '#a8326a', '#ffeaf3'], ['SUSHI', '#1a1a22', '#ff8080'], ['BOOKS', '#5a3320', '#ffeeb8'], ['SHOE REPAIR', '#3a3a44', '#ffd27a'], ['NOODLES', '#9a2a1a', '#fff0b0'], ['HARDWARE', '#2a4a2a', '#ffe08a']];
    const shopTex = SHOPS.map(([name, bg, fg], k) => {
      const c = document.createElement('canvas'); c.width = 384; c.height = 112; const g = c.getContext('2d');
      g.fillStyle = '#26232a'; g.fillRect(0, 0, 384, 112); g.fillStyle = bg; g.fillRect(0, 0, 384, 34); g.fillStyle = fg; g.font = '800 24px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; let fs = 24; while (g.measureText(name).width > 330 && fs > 12) { fs -= 2; g.font = `800 ${fs}px Georgia, serif`; } g.fillText(name, 192, 18);
      g.fillStyle = '#1a1820'; g.fillRect(0, 34, 384, 6);
      const gl = g.createLinearGradient(0, 44, 0, 112); gl.addColorStop(0, '#ffe2a0'); gl.addColorStop(1, '#c87a30'); g.fillStyle = gl; g.fillRect(14, 46, 232, 58);
      g.fillStyle = 'rgba(40,20,10,0.55)'; for (let i = 0; i < 5; i++) { g.fillRect(26 + i * 44, 56 + (i % 2) * 6, 30, 38 - (i % 2) * 6); } g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(14, 46, 232, 8);
      g.fillStyle = '#1a1820'; g.fillRect(122, 46, 4, 58);
      g.fillStyle = '#0f0d14'; g.fillRect(268, 46, 84, 66); const dg = g.createLinearGradient(0, 50, 0, 112); dg.addColorStop(0, '#ffd890'); dg.addColorStop(1, '#a8682a'); g.fillStyle = dg; g.fillRect(274, 52, 72, 60); g.fillStyle = '#1a1820'; g.fillRect(308, 52, 4, 60); g.fillStyle = '#e8e0d0'; g.fillRect(300, 84, 3, 10);
      g.fillStyle = '#ff4a3a'; g.fillRect(190, 49, 44, 12); g.fillStyle = '#fff'; g.font = '700 9px sans-serif'; g.fillText('OPEN', 212, 56);
      return tex(c);
    });
    const awnCols = [['#b8242b', '#f4ead2'], ['#1f6b3a', '#f4ead2'], ['#274a7a', '#f4ead2'], ['#8a5a1a', '#f4ead2'], ['#2a2a2e', '#d4a84a']];
    const awnTex = awnCols.map(([c1, c2]) => { const c = document.createElement('canvas'); c.width = 64; c.height = 16; const g = c.getContext('2d'); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c2 : c1; g.fillRect(i * 8, 0, 8, 16); } return tex(c); });
    const dark = std(0x1a1a20), stone = std(0xd9cdb6);
    for (const side of [-1, 1]) for (let z = z0; z > z1; z -= gap) {
      const w = R(10, 15), h = 24 + Math.floor(rnd() * 8) * 3.4, d = gap - 0.8, ph = 5.2;
      const ut = upper[Math.floor(rnd() * upper.length)].clone(); ut.needsUpdate = true; ut.repeat.set(Math.max(1, Math.round(d / 12)), Math.max(1, Math.round((h - ph) / 27)));
      const wall = new THREE.MeshBasicMaterial({ map: ut });
      const bx = side * (innerX + w / 2);
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h - ph, d), wall); b.position.set(bx, ph + (h - ph) / 2, z); sc.add(b);
      const base = mesh(new THREE.BoxGeometry(w, ph, d), std(0x3a3640), bx, ph / 2, z, false); sc.add(base);
      const sx = side * innerX;
      const si = Math.floor(rnd() * SHOPS.length), st = shopTex[si].clone(); st.needsUpdate = true;
      const shop = new THREE.Mesh(new THREE.PlaneGeometry(d * 0.94, ph - 0.2), new THREE.MeshBasicMaterial({ map: st })); shop.position.set(sx - side * 0.06, (ph - 0.2) / 2 + 0.1, z); shop.rotation.y = side * -Math.PI / 2; sc.add(shop);
      const at = awnTex[Math.floor(rnd() * awnTex.length)].clone(); at.needsUpdate = true; at.repeat.set(Math.round(d / 2.2), 1);
      if (rnd() < 0.7) { const aw = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, d * 0.62), new THREE.MeshBasicMaterial({ map: at })); aw.position.set(sx - side * 1.0, 3.55, z - d * 0.18); aw.rotation.z = side * 0.3; sc.add(aw); }
      // cornice, stoop and a fire escape
      const cn = mesh(new THREE.BoxGeometry(w + 0.5, 0.7, d + 0.5), stone, bx, h + 0.1, z, false); sc.add(cn); sc.add(mesh(new THREE.BoxGeometry(w + 0.2, 0.25, d + 0.2), stone, bx, ph + 0.05, z, false));
      sc.add(mesh(new THREE.BoxGeometry(1.4, 0.35, 2.2), std(0x8a8588), sx - side * 0.7, 0.18, z + d * 0.38, false));
      if (rnd() < 0.55) for (let k = 1; k <= 4; k++) { const fy = ph + k * 6.8; sc.add(mesh(new THREE.BoxGeometry(1.0, 0.08, d * 0.42), dark, sx - side * 0.55, fy, z + d * 0.1, false)); sc.add(mesh(new THREE.BoxGeometry(0.05, 0.9, d * 0.42), dark, sx - side * 1.0, fy + 0.45, z + d * 0.1, false)); const lad = mesh(new THREE.BoxGeometry(0.06, 6.8, 0.06), dark, sx - side * 0.7, fy - 3.4, z + d * 0.1 + d * 0.2, false); lad.rotation.z = side * 0.12; sc.add(lad); }
      if (rnd() < 0.4) { const tk = mesh(new THREE.CylinderGeometry(1.4, 1.4, 2.6, 10), std(0x5a4030), bx + R(-2, 2), h + 2, z + R(-3, 3), false); sc.add(tk); sc.add(mesh(new THREE.ConeGeometry(1.6, 1.1, 10), std(0x3a2a20), tk.position.x, h + 3.8, tk.position.z, false)); }
      if (rnd() < 0.5) sc.add(mesh(new THREE.BoxGeometry(0.2, 0.3, 0.9), dark, sx - side * 0.9, 1.9, z - d * 0.36, false));
    }
    // street furniture: lamps, hydrants, trash bags, a sidewalk edge
    if (innerX <= 12) for (const side of [-1, 1]) for (let z = z0 - 4; z > z1; z -= 14) {
      const lx = side * (innerX - 4.6), lp = new THREE.Group(); lp.add(mesh(new THREE.CylinderGeometry(0.08, 0.1, 5.4, 6), dark, 0, 2.7, 0, false)); const arm = mesh(new THREE.BoxGeometry(1.2, 0.08, 0.08), dark, -side * 0.5, 5.3, 0, false); lp.add(arm);
      lp.add(mesh(new THREE.SphereGeometry(0.26, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe0a0 }), -side * 1.05, 5.2, 0, false));
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd08a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); gl.scale.set(4, 4, 1); gl.position.set(-side * 1.05, 5.2, 0); lp.add(gl);
      lp.position.set(lx, 0, z); sc.add(lp);
      if (rnd() < 0.5) sc.add(mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.7, 8), std(0xc8281e), side * (innerX - 1.4), 0.5, z - 5, false));
      if (rnd() < 0.5) { for (let k = 0; k < 3; k++) sc.add(mesh(new THREE.SphereGeometry(0.4, 7, 6), std(0x15151a), side * (innerX - 0.9) + R(-0.3, 0.3), 0.4, z + 5 + k * 0.5, false)); }
    }
  }
  const lightsFor = (sc, sky, hemi = 0xffd2a0, dir = 0xffc890) => { sc.background = new THREE.Color(sky); sc.add(new THREE.HemisphereLight(hemi, 0x2a3350, 1.7)); const d = new THREE.DirectionalLight(dir, 2.2); d.position.set(-30, 40, 30); sc.add(d); };
  async function checkReveal(win, fd, jur, others = []) {
    const sc = new THREE.Scene(); sc.background = new THREE.Color(0x07080f); sc.fog = new THREE.Fog(0x07080f, 40, 120);
    sc.add(new THREE.HemisphereLight(0x8fa6ff, 0x1a1a2a, 0.7));
    const key = new THREE.SpotLight(0xfff0c8, 380, 90, 0.55, 0.5, 1.2); key.position.set(0, 22, 14); key.target.position.set(0, 2, -2); sc.add(key, key.target);
    setScene(sc); curScene = sc; hostMan.visible = false;
    sc.add(mesh(new THREE.BoxGeometry(34, 0.4, 18), std(0x1b1b2a, { roughness: 0.3, metalness: 0.4 }), 0, -0.2, 0, false));
    sc.add(mesh(new THREE.BoxGeometry(34, 0.12, 0.5), std(0xffd36a, { roughness: 0.3, metalness: 0.8 }), 0, 0.02, 9.2, false));
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 16), signMat('LIVE   FINAL TRIBAL   LIVE', '#0b1030', '#ffd36a', 1024, 128, 64, '#ffd36a')); wall.position.set(0, 11, -9.5); sc.add(wall);
    for (let i = -3; i <= 3; i++) sc.add(mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffd36a : 0xff5a8a }), i * 5, 3.2, -9.3, false));
    const tally = [];
    for (const sx of [-1, 1]) { const g = new THREE.Group(); g.add(mesh(new THREE.BoxGeometry(1.6, 1.2, 2.4), std(0x222833), 0, 2.2, 0, false), mesh(new THREE.CylinderGeometry(0.12, 0.12, 2, 8), std(0x333a48), 0, 1, 0, false), mesh(new THREE.CylinderGeometry(0.42, 0.5, 1, 12), std(0x111114), 0, 2.2, 1.6, false)); const t = mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2020 }), 0, 3, 0.4, false); g.add(t); tally.push(t); g.position.set(sx * 11, 0, 14); g.rotation.y = Math.PI + sx * 0.3; sc.add(g); }
    frame(() => { const on = Math.sin(T * 6) > -0.2; tally.forEach(t => { t.visible = on; }); return curScene !== sc || !live; });
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 420; const g = cv.getContext('2d');
    g.fillStyle = '#f4f1dc'; g.fillRect(0, 0, 1024, 420); g.strokeStyle = '#2a7a52'; g.lineWidth = 10; g.strokeRect(14, 14, 996, 392);
    g.fillStyle = '#2a7a52'; g.font = '700 38px Georgia, serif'; g.textAlign = 'left'; g.fillText('FINAL TRIBAL BANK OF FIJI', 44, 74);
    g.fillStyle = '#333'; g.font = '28px Georgia, serif'; g.fillText('PAY TO THE ORDER OF', 44, 148);
    const nm = [win, ...others].map(x => x.name || 'The Winner').join(' & ').toUpperCase(); let fs = 66; g.font = `700 ${fs}px Georgia, serif`; while (g.measureText(nm).width > 700 && fs > 28) { fs -= 3; g.font = `700 ${fs}px Georgia, serif`; }
    g.fillStyle = '#111'; g.fillText(nm, 44, 224); g.fillRect(44, 236, 720, 3);
    g.font = '700 30px Georgia, serif'; g.fillText(others.length ? 'ONE MILLION DOLLARS EACH' : 'ONE MILLION DOLLARS AND 00/100', 44, 296);
    g.fillStyle = '#ffffff'; g.fillRect(790, 100, 190, 100); g.strokeStyle = '#2a7a52'; g.lineWidth = 4; g.strokeRect(790, 100, 190, 100); g.fillStyle = '#111'; g.font = '700 40px Georgia, serif'; g.textAlign = 'center'; g.fillText('$1,000,000', 885, 162);
    g.textAlign = 'left'; g.font = 'italic 52px cursive'; g.fillText('Jim Post', 640, 370); g.fillRect(630, 378, 300, 2); g.font = '20px Georgia, serif'; g.fillText('(before taxes)', 44, 380);
    const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace;
    const chk = new THREE.Mesh(new THREE.PlaneGeometry(15, 6.15), new THREE.MeshBasicMaterial({ map: ct })); chk.position.set(0, 6.2, -4.2); sc.add(chk);
    const cur = new THREE.Mesh(new THREE.PlaneGeometry(15.6, 6.8), new THREE.MeshStandardMaterial({ color: 0x9a7a18, metalness: 0.3, roughness: 0.7, emissive: 0x2a1e00, side: THREE.DoubleSide })); cur.position.set(0, 6.2, -4.0); sc.add(cur);
    const crowd = (jur || []).slice(0, 8).map((j, i) => { const a = makeActor('ck-' + j.id, j.color, j.look, (i % 2 ? 1 : -1) * (7.5 + (i >> 1) * 2.4), 6.5 + (i >> 1) * 0.5, 0.01, Math.PI, sc); a.clap = 1; a.ph = Math.random() * 6; return a; });
    const w = makeActor('ck-win', win.color, fd && fd.look, -1.4, 3.0, 0.01, Math.PI, sc), exW = others.map((o, i) => makeActor('ck-win' + i, o.color, (data.finalists.find(q => q.id === o.id) || {}).look, -1.4 - 1.5 * (i + 1), 3.0, 0.01, Math.PI, sc)), jm = makeActor('ck-jim', '#86a9d2', JIM_LOOK, 2.2, 3.0, 0.01, Math.PI + 0.35, sc);
    await fadeTo('#000', 1, 0.2);
    shot(() => ({ p: V(0, 4.6, 17), l: V(0, 4.4, -2), fov: 56 }), { cut: true });
    await fadeTo('#000', 0, 0.8);
    mood(2); sfx('boom'); await title('Live from New York', 'The million dollars', 2.4).catch(() => {});
    await jim('Good evening, America. We are live.', 2.6);
    await jim(`One million dollars${others.length ? ' each' : ''}. ${[win, ...others].map(x => x.name).join(' and ')}, step up.`, 2.6);
    shot(() => ({ p: V(-1, 3.4, 11), l: V(-1.2, 3.0, 3), fov: 46 }), { rate: 1.4 });
    [w, ...exW].forEach(a => { a.cheer = 0; }); [w, ...exW].forEach(a => a.pose({ lx: -0.3, rx: -0.3 })); mood(3); hit('riser');
    for (let i = 0; i < 4; i++) { sfx('tap'); await sleep(0.45); }
    say('Jim Post', 'Ladies and gentlemen. The check.'); sfx('boom'); await sleep(1.2);
    shot(() => ({ p: V(0, 6.4, 20), l: V(0, 5.6, -3), fov: 56 }), { rate: 1.6 });
    sfx('whoosh'); await tween(2.2, u => { cur.position.y = 6.2 + u * u * 9; cur.rotation.z = u * 0.5; });
    cur.visible = false; hit('impact'); mood(4); sfx('win'); flash('#fff8d0', 0.8, 0.8); [w, ...exW].forEach(a => { a.cheer = 1; });
    for (let i = 0; i < 6; i++) { sparks(V((Math.random() - 0.5) * 20, 8 + Math.random() * 6, 2), 40, [0xffd966, 0xff5a8a, 0x66d9ff, 0xa3ff8a][i % 4], 14); await sleep(0.25); }
    await jim(`${[win, ...others].map(x => x.name).join(' and ')}. One million dollars${others.length ? ' each' : ''}.`, 3.0);
    shot(() => ({ p: V(-1.4, 3.6, 8.5), l: V(-1.4, 3.3, 3), fov: 46 }), { rate: 1.5 });
    await jim('Before taxes.', 2.0); [w, ...exW].forEach(a => { a.cheer = 0; });
    say('Jim Post', 'Now. Let us go for a walk in the park.'); await sleep(2.4); hush();
    await fadeTo('#000', 1, 0.9);
  }
  async function montage(legends) {
    const rnd = rngOf('montage'), mk = (id, col, x, z, sc, look = null) => makeActor(id, col, look, x, z, 0.01, Math.PI, sc);
    const go = sc => { setScene(sc); curScene = sc; hostMan.visible = false; };
    const caps = [];
    mood(3); hit('riser');
    /* 1. off the dock and onto the street */
    {
      const sc = new THREE.Scene(); lightsFor(sc, 0xf0b27a); sc.fog = new THREE.Fog(0xe9a878, 60, 220); go(sc);
      const ground = mesh(new THREE.PlaneGeometry(60, 300), std(0x2b2b31), 0, 0, -60, false); ground.rotation.x = -Math.PI / 2; sc.add(ground);
      for (const sx of [-1, 1]) sc.add(mesh(new THREE.BoxGeometry(5, 0.3, 300), std(0x8d8d94), sx * 8.5, 0.15, -60, false));
      for (let z = 40; z > -120; z -= 8) sc.add(mesh(new THREE.BoxGeometry(0.3, 0.05, 3.5), std(0xe8d36a), 0, 0.04, z, false));
      cityBlocks(sc, rnd, 40, -170, 15, 11);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.5), signMat('WELCOME TO NEW YORK CITY', '#1b3a7a', '#ffffff', 512, 128, 52, '#f2d36b')); sign.position.set(-6, 12, -10); sign.rotation.y = 0.5; sc.add(sign);
      const taxi = new THREE.Group(); taxi.add(mesh(new THREE.BoxGeometry(2.2, 0.8, 4.6), std(0xf2c230), 0, 0.85, 0, false), mesh(new THREE.BoxGeometry(1.9, 0.7, 2.2), std(0xf6d460), 0, 1.55, -0.2, false), mesh(new THREE.BoxGeometry(0.8, 0.3, 0.4), std(0xffffff), 0, 2.05, -0.2, false));
      for (const [x, z] of [[-1.1, 1.4], [1.1, 1.4], [-1.1, -1.4], [1.1, -1.4]]) { const w = mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 12), std(0x111111), x, 0.4, z, false); w.rotation.z = Math.PI / 2; taxi.add(w); }
      taxi.position.set(-2.5, 0, 50); sc.add(taxi);
      const jim = mk('m-jim1', '#86a9d2', 7.8, 30, sc, JIM_LOOK); jim.yaw = Math.PI;
      const peds = Array.from({ length: Q() >= 2 ? 10 : Q() >= 1 ? 6 : 4 }, (_, i) => i).map(i => { const p = mk('m-p' + i, ['#e2574c', '#4c9be2', '#58b368', '#c27ad9'][i % 4], i % 2 ? 8.6 : 7.2, -30 + i * 9, sc); p.yaw = 0; p.walk(i % 2 ? 8.6 : 7.2, 40, 2.2).catch(() => {}); return p; });
      title('New York City', 'Jim Post arrives', 1.8).catch(() => {});
      await fadeTo('#fff', 0, 0.5); sfx('whoosh');
      shot(() => ({ p: V(jim.x - 6, 2.4, jim.z + 7), l: V(jim.x, 1.7, jim.z - 3), fov: 56 }), { cut: true, rate: 3.2, raw: true });
      say('Jim Post', 'New York City. Nobody here has heard of a torch snuffing.');
      frame(dt => { taxi.position.z -= dt * 22; if (taxi.position.z < -80) taxi.position.z = 60; if (Math.abs(taxi.position.z - jim.z) < 7 && Math.abs(taxi.position.z) < 40 && !caps.honk) { caps.honk = 1; sfx('bad'); } return curScene !== sc && curScene !== MAIN; });
      jim.walk(7.8, -18, 3.4).catch(() => {});
      const pig = []; for (let i = 0; i < 12; i++) { const b = makePigeon(); sc.add(b); pig.push(b); }
      const gpig = []; for (let i = 0; i < 7; i++) { const b = makePigeon(); b.scale.setScalar(1.15); b.position.set(7.6 + (i % 3) * 0.9, 0.2, 24 - i * 3.1); b.rotation.y = i * 2.1; sc.add(b); gpig.push(b); b.userData.wings.forEach(w => { w.rotation.z = 0.05; }); }
      const skate = new THREE.Group(); skate.add(mesh(new THREE.BoxGeometry(0.5, 0.08, 1.4), std(0x3b6fe0), 0, 0.2, 0, false)); const r2 = makeRat(); r2.scale.setScalar(0.42); r2.position.y = 0.25; r2.rotation.y = Math.PI / 2; skate.add(r2); skate.position.set(5.6, 0, 80); sc.add(skate);
      frame(dt => { pig.forEach((b, i) => { const a = T * 1.8 + i * 0.55; b.position.set(jim.x + Math.cos(a) * (2 + i * 0.15), 3.2 + Math.sin(T * 3 + i) * 0.5 + i * 0.12, jim.z + Math.sin(a) * (2 + i * 0.15)); b.rotation.set(0.1, Math.atan2(-Math.sin(a), Math.cos(a)) + Math.PI / 2 * 0 + 0, Math.sin(T * 2 + i) * 0.25); b.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a)); const fl = Math.sin(T * 22 + i * 1.7) * 0.9; b.userData.wings[0].rotation.z = fl; b.userData.wings[1].rotation.z = -fl; }); gpig.forEach((b, i) => { b.position.y = 0.2 - Math.max(0, Math.sin(T * 5 + i * 2)) * 0.02; b.rotation.x = Math.max(0, Math.sin(T * 5 + i * 2)) * 0.35; const sc2 = Math.hypot(b.position.x - jim.x, b.position.z - jim.z); if (sc2 < 6 && !b.userData.fly) b.userData.fly = T; if (b.userData.fly) { const k = T - b.userData.fly; b.position.y = 0.2 + k * 3; b.position.z -= 0.15; b.rotation.x = 0; const fl2 = Math.sin(T * 24 + i) * 0.9; b.userData.wings[0].rotation.z = fl2; b.userData.wings[1].rotation.z = -fl2; } }); if (skate.position.z < 79) skate.position.z -= dt * 16; return curScene !== sc && curScene !== MAIN; });
      await sleep(2.0); say('Jim Post', 'Pigeons. They are following me. They KNOW.'); sfx('pop'); await sleep(2.0);
      say('Jim Post', 'I am walking here! I am WALKING here!'); sfx('hit'); jim.cheer = 0; skate.position.z = jim.z + 26; await sleep(2.2);
      say('Jim Post', 'A rat. On a skateboard. Eating a whole pizza. Sure.'); sfx('good'); await sleep(2.6); hush();
    }
    /* 2. the subway */
    {
      await fadeTo('#000', 1, 0.35);
      const sc = new THREE.Scene(); sc.background = new THREE.Color(0x05060a); sc.add(new THREE.AmbientLight(0xffffff, 1.6)); const tl = new THREE.PointLight(0xfff0d0, 120, 22); tl.position.set(0, 2.4, 0); sc.add(tl); go(sc);
      const wall = std(0xc9ccd2), seat = std(0xe07a2b);
      sc.add(mesh(new THREE.BoxGeometry(3.4, 0.1, 18), std(0x6a6a70), 0, 0, 0, false), mesh(new THREE.BoxGeometry(3.4, 0.1, 18), std(0xe8e8ee), 0, 2.7, 0, false));
      for (const sx of [-1, 1]) {
        sc.add(mesh(new THREE.BoxGeometry(0.1, 2.7, 18), wall, sx * 1.7, 1.35, 0, false), mesh(new THREE.BoxGeometry(0.7, 0.12, 14), seat, sx * 1.3, 0.55, 0, false), mesh(new THREE.BoxGeometry(0.1, 0.7, 14), seat, sx * 1.62, 0.95, 0, false));
        for (let z = -6; z <= 6; z += 4) { const win = mesh(new THREE.BoxGeometry(0.05, 1, 2.2), new THREE.MeshBasicMaterial({ color: 0x0b1020 }), sx * 1.66, 1.6, z, false); sc.add(win); }
      }
      for (let z = -6; z <= 6; z += 3) sc.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.7, 8), std(0xd8d8e0, { metalness: 0.8, roughness: 0.2 }), 0, 1.35, z, false));
      const streaks = []; for (let i = 0; i < 26; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: [0xffd98a, 0xffffff, 0xff9a5a][i % 3], transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); const sx = i % 2 ? 1 : -1; sp.scale.set(0.5, 0.18, 1); sp.position.set(sx * 2.4, 1.2 + rnd() * 1.2, -12 + rnd() * 24); sc.add(sp); streaks.push(sp); }
      frame(dt => { streaks.forEach(s => { s.position.z += dt * 26; if (s.position.z > 12) s.position.z = -12; }); return curScene !== sc && curScene !== MAIN; });
      const rat = makeRat(); rat.scale.setScalar(0.45); rat.position.set(-1.25, 0.8, 3.2); rat.rotation.y = Math.PI / 2; sc.add(rat);
      const pax = []; for (let i = 0; i < 4; i++) { const p = mk('m-s' + i, ['#e2574c', '#4c9be2', '#58b368', '#c27ad9'][i], (i % 2 ? 0.6 : -0.6), -5 + i * 3.2, sc); p.yaw = Math.PI * (i % 2); pax.push(p); }
      const jim = mk('m-jim2', '#86a9d2', 0, -8.4, sc, JIM_LOOK); jim.yaw = 0;
      await fadeTo('#000', 0, 0.3); sfx('whoosh'); title('The Subway', '', 1.6).catch(() => {});
      let sway = 0; shot(() => { sway += 0.016; return { p: V(0.45 + Math.sin(T * 5) * 0.03, 1.8 + Math.sin(T * 9) * 0.02, jim.z - 4.6), l: V(0, 1.4, jim.z + 3), fov: 64 }; }, { cut: true, rate: 4, raw: true });
      say('Jim Post', 'Fares are a mystery. Mind the gap.'); jim.walk(0, -1.2, 2.6).catch(() => {}); await sleep(2.6);
      say('Jim Post', 'That rat is eating my seat. And my pizza.'); sfx('pop'); await sleep(2.2);
      frame(() => { tl.intensity = Math.random() < 0.08 ? 20 : 120; return curScene !== sc && curScene !== MAIN; });
      flash('#ffffff', 0.7, 0.5); sfx('boom'); say('Conductor', 'Next stop: absolutely everywhere. Please enjoy the chaos.');
      pax.forEach(p => { p.cheer = 1; }); await sleep(2.6);
      rat.visible = true; await sleep(0.5); hush();
    }
    /* 3. Madison Square Garden */
    {
      await fadeTo('#000', 1, 0.35);
      const sc = new THREE.Scene(); sc.background = new THREE.Color(0x0a0c24); sc.fog = new THREE.Fog(0x14183a, 50, 200); sc.add(new THREE.HemisphereLight(0x9aa8ff, 0x2a2030, 1.4)); const dl = new THREE.DirectionalLight(0xffe0b0, 1.6); dl.position.set(20, 40, 40); sc.add(dl); go(sc);
      const ground = mesh(new THREE.PlaneGeometry(200, 200), std(0x23232e), 0, 0, 0, false); ground.rotation.x = -Math.PI / 2; sc.add(ground);
      sc.add(mesh(new THREE.CylinderGeometry(18, 19, 12, 48), std(0x2a2d4a), 0, 6, -16, false), mesh(new THREE.CylinderGeometry(19.2, 19.2, 1.8, 48), new THREE.MeshBasicMaterial({ color: 0xffcf6a }), 0, 9, -16, false), mesh(new THREE.CylinderGeometry(15, 17, 2, 48), std(0x1b1d33), 0, 13, -16, false));
      cityBlocks(sc, rnd, 10, -140, 16, 30);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(26, 5), signMat('MADISON SQUARE GARDEN', '#101535', '#ffd36a', 640, 128, 60, '#ffd36a')); sign.position.set(0, 4.2, 6); sc.add(sign); sc.add(mesh(new THREE.BoxGeometry(0.5, 4, 0.5), std(0x333344), -12, 2, 5.8, false), mesh(new THREE.BoxGeometry(0.5, 4, 0.5), std(0x333344), 12, 2, 5.8, false));
      const beams = []; for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 2.6, 90, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); b.position.set(-24 + i * 16, 40, -10); sc.add(b); beams.push(b); }
      frame(() => { beams.forEach((b, i) => { b.rotation.z = Math.sin(T * 0.9 + i * 1.7) * 0.5; b.rotation.x = Math.cos(T * 0.7 + i) * 0.3; }); return curScene !== sc && curScene !== MAIN; });
      const fans = []; for (let i = 0; i < 14; i++) { const f = mk('m-f' + i, ['#e2574c', '#4c9be2', '#58b368', '#c27ad9', '#f2a03d'][i % 5], (i % 2 ? 1 : -1) * (3 + Math.floor(i / 2) * 1.1), 14 - Math.floor(i / 2) * 1.0, sc); f.yaw = (i % 2 ? -1 : 1) * 0.5; f.cheer = 1; f.ph = rnd() * 6; fans.push(f); }
      const jim = mk('m-jim3', '#86a9d2', 0, 36, sc, JIM_LOOK); jim.yaw = Math.PI;
      await fadeTo('#000', 0, 0.3); sfx('whoosh'); title('Madison Square Garden', '', 1.8).catch(() => {});
      shot(() => ({ p: V(jim.x + 5, 4.0, jim.z + 14), l: V(0, 6, -4), fov: 60 }), { cut: true, rate: 2.4, raw: true });
      say('Jim Post', 'Madison Square Garden! The fans. The lights. The hot dogs.'); jim.walk(0, 8, 4.2).catch(() => {}); await sleep(3.2);
      say('Fans', 'JIM! JIM! JIM!'); sfx('win'); fans.forEach(f => { f.bounce = 0; });
      frame(() => { fans.forEach((f, i) => { f.bounce = Math.abs(Math.sin(T * 6 + i)) * 0.18; }); return curScene !== sc && curScene !== MAIN; });
      shot(() => ({ p: V(0, 5.5, 36), l: V(0, 4.5, 0), fov: 60 }), { rate: 1.6, raw: true }); jim.cheer = 1;
      const shirts = []; for (let i = 0; i < 12; i++) { const m = mesh(new THREE.BoxGeometry(0.4, 0.4, 0.1), std([0xe2574c, 0x4c9be2, 0xf2c230, 0x58b368][i % 4]), 0, 2, 6, false); m.userData = { vx: (rnd() - 0.5) * 14, vy: 9 + rnd() * 5, vz: -6 + rnd() * 20, t: i * 0.18 }; sc.add(m); shirts.push(m); }
      frame(dt => { for (const m of shirts) { const u = m.userData; if ((u.t -= dt) > 0) { m.visible = false; continue; } m.visible = true; u.vy -= 14 * dt; m.position.x += u.vx * dt; m.position.y = Math.max(0.2, m.position.y + u.vy * dt); m.position.z += u.vz * dt; m.rotation.x += dt * 8; m.rotation.y += dt * 5; } return curScene !== sc && curScene !== MAIN; });
      say('Jim Post', 'T-SHIRT CANNONS! And I am the T-shirt!'); sfx('hit');
      for (let i = 0; i < 6; i++) setTimeout(() => { if (curScene === sc && live) { sparks(V(-16 + i * 6.4, 14, -12), 40, [0xffd966, 0xff5a8a, 0x66d9ff][i % 3], 14); sfx('boom'); } }, 350 * i / speed);
      await tween(2.4, u => { jim.gy = Math.sin(u * Math.PI) * 6; jim.yaw = Math.PI + u * Math.PI * 6; }, u => u); jim.gy = 0; jim.yaw = Math.PI; sfx('win'); await sleep(0.8); hush();
    }
    /* 4. Radio City: the stage */
    {
      await fadeTo('#000', 1, 0.35);
      const ext = new THREE.Scene(); lightsFor(ext, 0x0a0c24, 0x8ca0ff); ext.fog = new THREE.Fog(0x14183a, 40, 170); go(ext);
      const gr = mesh(new THREE.PlaneGeometry(200, 200), std(0x23232e), 0, 0, 0, false); gr.rotation.x = -Math.PI / 2; ext.add(gr); cityBlocks(ext, rnd, 10, -120, 16, 18);
      const blade = new THREE.Mesh(new THREE.PlaneGeometry(6, 26), signMat('RADIO CITY', '#7a1020', '#ffe3a0', 128, 512, 40, '#ffe3a0')); blade.position.set(-8, 15, 3); ext.add(blade);
      const mq = new THREE.Mesh(new THREE.PlaneGeometry(30, 5), signMat('RADIO CITY MUSIC HALL', '#7a1020', '#ffe3a0', 768, 128, 62, '#ffe3a0')); mq.position.set(6, 5.5, 3); ext.add(mq);
      for (let i = 0; i < 40; i++) { const bu = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd98a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); bu.scale.set(1.2, 1.2, 1); bu.position.set(6 - 15 + i * 0.75, 8.2, 3.1); ext.add(bu); }
      const jim0 = mk('m-jim4', '#86a9d2', 6, 30, ext, JIM_LOOK);
      await fadeTo('#000', 0, 0.3); sfx('whoosh'); title('Radio City Music Hall', '', 1.7).catch(() => {});
      shot(() => ({ p: V(jim0.x - 4, 3.0, jim0.z + 8), l: V(6, 5, 3), fov: 60 }), { cut: true, rate: 2.6, raw: true });
      jim0.walk(6, 8, 4.4).catch(() => {}); await sleep(2.3);
      // inside: the stage
      await fadeTo('#000', 1, 0.3);
      const sc = new THREE.Scene(); sc.background = new THREE.Color(0x1a0608); sc.fog = new THREE.Fog(0x1a0608, 45, 120); sc.add(new THREE.AmbientLight(0xffe0c0, 1.1)); go(sc);
      sc.add(mesh(new THREE.BoxGeometry(40, 0.5, 18), std(0x6b4426), 0, -0.25, 0, false), mesh(new THREE.BoxGeometry(70, 0.3, 60), std(0x4a0f18), 0, -0.6, 26, false));
      const half = mesh(new THREE.CircleGeometry(26, 48, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0xf2b441 }), 0, 0, -8, false); sc.add(half);
      for (let i = 0; i < 7; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(24 - i * 3.3, 0.9, 8, 56, Math.PI), new THREE.MeshBasicMaterial({ color: [0xe8662c, 0xffcf6a, 0xb8341f][i % 3] })); t.position.set(0, 0, -7.6 + i * 0.05); sc.add(t); }
      const curL = mesh(new THREE.BoxGeometry(14, 22, 0.5), new THREE.MeshStandardMaterial({ color: 0x9c1424, roughness: 0.8 }), -7, 11, 7.5, false), curR = mesh(new THREE.BoxGeometry(14, 22, 0.5), new THREE.MeshStandardMaterial({ color: 0x9c1424, roughness: 0.8 }), 7, 11, 7.5, false); sc.add(curL, curR);
      for (let i = 0; i < 24; i++) { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd98a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); f.scale.set(1.4, 1.4, 1); f.position.set(-18 + i * 1.6, 0.4, 8.6); sc.add(f); }
      const key = new THREE.SpotLight(0xfff2d0, 600, 80, 0.5, 0.5, 1); key.position.set(0, 24, 20); key.target.position.set(0, 1, 3); sc.add(key, key.target);
      const crowd = []; for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) { const a = mk('m-a' + r + i, ['#5a1a22', '#2a2a50', '#3a2a1a', '#1f3a3a'][(r + i) % 4], -14 + i * 4 + (r % 2) * 2, 14 + r * 3.2, sc); a.yaw = Math.PI; a.clap = 1; a.ph = rnd() * 6; crowd.push(a); }
      const dancers = []; for (let i = 0; i < 8; i++) { const d = mk('m-d' + i, '#d92b3a', -7 + i * 2, -1.5, sc); d.yaw = 0; d.pose({ lx: -0.3, rx: -0.3 }); dancers.push(d); }
      const mic = new THREE.Group(); mic.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 8), std(0x222222), 0, 0.75, 0, false), mesh(new THREE.SphereGeometry(0.09, 10, 8), std(0x888888), 0, 1.55, 0, false)); mic.position.set(0, 0, 4.4); sc.add(mic);
      const jim = mk('m-jim5', '#86a9d2', 16, 3, sc, JIM_LOOK); jim.yaw = -Math.PI / 2;
      await fadeTo('#000', 0, 0.35); sfx('win'); hit('impact');
      shot(() => ({ p: V(0, 3.4, 20), l: V(0, 5.5, 0), fov: 62 }), { cut: true, rate: 2, raw: true });
      // the curtains part and the line dances
      tween(1.6, u => { curL.position.x = lerp(-7, -22, u); curR.position.x = lerp(7, 22, u); }, u => u).catch(() => {});
      frame(() => { dancers.forEach((d, i) => { d.bounce = Math.max(0, Math.sin(T * 7)) * 0.3; d.cheer = Math.sin(T * 7) > -0.3 ? 1 : 0; }); crowd.forEach((a, i) => { a.bounce = 0; }); return curScene !== sc && curScene !== MAIN; });
      say('Announcer', 'Ladies and gentlemen… Mr. Jim Post!'); sfx('good'); await sleep(2.2);
      jim.walk(0, 4.4, 3.4).then(() => { jim.turn(0, 0.4).catch(() => {}); }).catch(() => {});
      shot(() => ({ p: V(jim.x * 0.4, 3.0, jim.z + 9.5), l: V(jim.x, 1.7, jim.z), fov: 52 }), { rate: 2.2, raw: true });
      await sleep(3.0);
      const llama = makeLlama(); llama.position.set(-30, 0, -3); llama.rotation.y = 0; sc.add(llama); let llamaGo = false; frame(dt => { if (llamaGo && llama.position.x < 30) { llama.position.x += dt * 5; llama.rotation.z = Math.sin(T * 9) * 0.03; } return curScene !== sc && curScene !== MAIN; });
      const lines = ['Good evening, New York! I have been awake since the island.', 'I was hit by a coconut tonight, and I forgive the coconut.', 'I would like to thank the shark. The shark knows why.', 'Now follow me, everyone. Lady Liberty has news!'];
      let lu = [];
      const tape = async () => {
        if (!legends) return;
        const tvRT = new THREE.WebGLRenderTarget(Q() >= 1 ? 800 : 512, Q() >= 1 ? 450 : 288), tvG = new THREE.Group();
        tvG.add(mesh(new THREE.BoxGeometry(25.4, 14.6, 0.8), std(0x0b0b10), 0, 0, -0.5, false), new THREE.Mesh(new THREE.PlaneGeometry(24, 13.5), new THREE.MeshBasicMaterial({ map: tvRT.texture, toneMapped: false })));
        tvG.position.set(0, 28, -6); sc.add(tvG);
        say('Jim Post', 'Roll the tape. The greatest finale moments of all time!'); sfx('good'); hit('impact'); jim.cheer = 1;
        shot(() => ({ p: V(0, 7.5, 21), l: V(0, 10.5, -6), fov: 58 }), { rate: 1.6, raw: true });
        await tween(1.5, u => { tvG.position.y = lerp(28, 11.5, u); }, ease);
        tv = { rt: tvRT, cam: new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 900), pos: V(), look: V(), fov: 55, fn: null, cut: true, n: 0, main: false };
        frame(() => { if (tv && tv.main && tv.fn && !tv.shown) { tv.shown = true; shot(tv.fn, { cut: true, rate: 2.2 }); } return !tv; });   // fallback: no screen, film it straight
        const tv0 = tv; try { await legends(); } finally { if (tv0.main) { setScene(sc); } tv = null; }
        await tween(1.1, u => { tvG.position.y = lerp(11.5, 28, u); }, ease); sc.remove(tvG); tvRT.dispose(); jim.cheer = 0;
        shot(() => ({ p: V(jim.x * 0.4, 3.0, jim.z + 9.5), l: V(jim.x, 1.7, jim.z), fov: 52 }), { rate: 2.2, raw: true });
      };
      // the line-up: Jim grills a random player, a producer steps in
      const lineup = async () => {
        const info = id => (data.cast || []).find(c => c.id === id) || {};
        const fin = (data.finalists || []).slice(0, 4).map(f => ({ id: f.id, name: f.name || info(f.id).name, color: f.color || info(f.id).color || '#ff8a3a', look: f.look }));
        const jur = (data.jurors || []).slice(0, 13).map(j => ({ id: j.id, name: j.name || info(j.id).name, color: j.color || info(j.id).color || '#8aa0ff', look: j.look || (data.finalists.find(f => f.id === j.id) || {}).look }));
        if (fin.length + jur.length < 2) return;
        dancers.forEach(d => { d.av.visible = false; });
        // a made-up stand-in sits with the jury (never a real player) and gets the awkward question
        const standIn = { id: 'stand-in', name: 'Stan D. Inn', color: '#9aa3b0', look: { build: 's', skin: 3, hair: 2, hairColor: 2 } };
        jur.splice(Math.min(1, jur.length), 0, standIn);
        // bench-style seating: finalists on a front bench, the jury on two tiered benches behind
        const wood = std(0x7a4a26), riser = std(0x3a1c20), rows = [jur.slice(0, Math.ceil(jur.length / 2)), jur.slice(Math.ceil(jur.length / 2))];
        const furn = []; const mkb = (w, h, d, m, x, y, z) => { const o = mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, false); sc.add(o); furn.push(o); return o; };
        mkb(9, 0.55, 1.1, wood, 0, 0.28, 0.9); mkb(9, 0.9, 0.12, wood, 0, 0.9, 0.35);
        mkb(15, 0.9, 2.1, riser, 0, 0.45, -2.3); mkb(15, 0.55, 1.0, wood, 0, 1.18, -2.0); mkb(15, 0.9, 0.12, wood, 0, 1.8, -2.7);
        mkb(15, 1.8, 2.1, riser, 0, 0.9, -4.5); mkb(15, 0.55, 1.0, wood, 0, 2.08, -4.2); mkb(15, 0.9, 0.12, wood, 0, 2.7, -4.9);
        const sgn = (t, x, y, z, w) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.19), signMat(t, '#7a1020', '#ffe3a0', 512, 96, 52, '#ffe3a0')); m.position.set(x, y, z); sc.add(m); furn.push(m); };
        sgn('THE JURY', 0, 5.6, -5.6, 5); sgn('FINAL FOUR', 0, 1.9, 1.5, 3.4);
        const seat = (c, x, z, base) => { const a = mk('m-lu' + lu.length, c.color, x, z, sc, c.look || null); a.yaw = 0; a.gy = base + 0.4; a.leg = [-1.45, -1.45]; a.name = c.name; a.cheer = 1; lu.push(a); return a; };
        fin.forEach((c, i) => seat(c, fin.length === 1 ? 0 : -3.3 + i * (6.6 / (fin.length - 1)), 0.9, 0));
        rows.forEach((r, ri) => r.forEach((c, i) => { const a = seat(c, r.length === 1 ? 0 : -6.4 + i * (12.8 / (r.length - 1)), ri ? -4.2 : -2.0, ri ? 1.62 : 0.9); if (c === standIn) a.stan = true; }));
        const pa = lu.find(a => a.stan), pick = standIn;
        say('Announcer', 'Tonight, the jury and the finalists, live on stage!'); sfx('win'); shot(() => ({ p: V(0, 6.8, 31), l: V(0, 2.4, -1.5), fov: 56 }), { rate: 1.6, raw: true }); await sleep(3.4);
        lu.forEach(a => { a.cheer = 0; }); jim.walk(pa.x * 0.8, 4.2, 3.0).catch(() => {}); shot(() => ({ p: V(pa.x * 0.5, 4.2, 20), l: V(pa.x * 0.7, 1.9, -1.0), fov: 50 }), { rate: 1.8, raw: true }); await sleep(3.4);
        say('Jim Post', 'Stan. Are you anorexic? What is the deal?'); sfx('blip'); await sleep(3.4);
        const prod = mk('m-prod', '#222831', 14, 7, sc, { build: 'm', skin: 2, hair: 1, hairColor: 1 }); prod.yaw = -Math.PI / 2; prod.walk(pa.x * 0.8 + 2.2, 5.6, 2.4).catch(() => {}); await sleep(2.6);
        say('Producer', 'Cut! Jim, we cannot ask those kinds of questions.'); sfx('hit'); prod.wave = 1; await sleep(2.6);
        say('Jim Post', 'Fine. Different question. Who wants to see the Statue of Liberty?'); lu.forEach(a => { a.cheer = 1; a.leg = null; a.gy = a.gy; }); shot(() => ({ p: V(0, 6.8, 31), l: V(0, 2.4, -1.5), fov: 56 }), { rate: 1.6, raw: true }); sfx('good'); await sleep(2.6);
        say('Producer', 'Nobody is going anywhere. Wait, what is that light?'); sfx('magic'); await sleep(1.6); prod.av.visible = false;
      };
      jim.cheer = 0; for (let i = 0; i < lines.length; i++) { if (i === 2) { await lineup(); } say('Jim Post', lines[i]); if (i === 1) { llamaGo = true; } sfx(i % 2 ? 'pop' : 'good'); jim.wave = i % 2 ? 0 : 1; jim.cheer = i === 3 ? 1 : 0; await sleep(2.6); }
      say('Jim Post', 'MIC DROP.'); mic.rotation.z = 1.5; mic.position.y = 0.1; sparks(V(0, 0.5, 4.4), 50, 0xffe08a, 6); sfx('boom'); hit('impact'); await sleep(1.4);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 3.4, 24, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xaaffcc, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.set(jim.x, 12, jim.z); sc.add(beam);
      const sauc = makeUfo(); sauc.scale.setScalar(3.2); sauc.position.set(jim.x, 24, jim.z); sc.add(sauc); frame(() => { sauc.rotation.y += 0.05; return curScene !== sc && curScene !== MAIN; });
      shot(() => ({ p: V(0, 5, 22), l: V(jim.x, jim.gy + 4, jim.z), fov: 62 }), { rate: 2, raw: true });
      say('Jim Post', 'Oh no. Not again. Everybody, to the HARBOR!'); sfx('magic'); await tween(0.8, u => { beam.material.opacity = u * 0.5; }, u => u);
      // one random contestant confesses, mid-teleport
      let candice = null, lover = null;
      if (lu.length > 1) {
        lover = lu[Math.floor(rnd() * lu.length)];
        candice = new THREE.Group(); candice.add(mesh(new THREE.SphereGeometry(0.34, 14, 10), std(0x6b4423), 0, 0, 0, false), mesh(new THREE.SphereGeometry(0.05, 6, 6), std(0x111111), -0.12, 0.08, 0.31, false), mesh(new THREE.SphereGeometry(0.05, 6, 6), std(0x111111), 0.12, 0.08, 0.31, false), mesh(new THREE.BoxGeometry(0.16, 0.04, 0.04), std(0xc0394b), 0, -0.1, 0.33, false));
        sc.add(candice); say(lover.name || 'Contestant', 'I have to say it. Out there, I fell in love… with Candice!'); sfx('magic');
        frame(() => { if (Math.random() < 0.25) sparks(V(lover.x, lover.gy + 2.6, lover.z + 0.3), 1, 0xff4f7a, 1.2); candice.position.set(lover.x + 0.55, lover.gy + 1.25, lover.z + 0.5); candice.rotation.y = Math.sin(T * 3) * 0.3; return curScene !== sc && curScene !== MAIN; });
      }
      await tween(2.6, u => { jim.gy = u * u * 17; jim.yaw += 0.35; lu.forEach((a, i) => { a.gy = u * u * (15 + i * 0.4); a.yaw += 0.3; a.cheer = 1; }); }, u => u);
      hush(); mood(3); hit('riser'); flash('#ffffff', 0.9, 1);
    }
  }

  /* ------------ the show ------------ */
  async function show(opts = {}) {
    const D = data, R = D.results, from = opts.from || 'read';
    const stageOrder = ['read', 'losers', 'winner', 'moon', 'boat', 'globe', 'nyc', 'party', 'wave', 'park'], at = k => stageOrder.indexOf(from) <= stageOrder.indexOf(k), late = !at('party');
    if (opts.resume) fadeTo('#000', 0, 0.9);
    const seat = id => { const i = D.finalists.findIndex(f => f.id === id); return { i, av: hotAvatars[i], x: hotAvatars[i] ? hotAvatars[i].position.x : (i - 1.5) * 2.8 }; };
    const counts = {}; D.cast.forEach(c => { counts[c.id] = 0; });
    const out = new Set();
    // the final standings, worked out up front so the story is told in the right order
    const total = {}; R.forEach(r => { total[r.finalistId] = (total[r.finalistId] || 0) + 1; });
    const top = Math.max(0, ...Object.values(total)), leaders = D.cast.filter(c => (total[c.id] || 0) === top && top > 0);
    // a tie is simple: every tied finalist wins, equally, and each scene plays out for all of them
    const tie = leaders.length > 1, wins = leaders.slice(0, 4), win = wins[0] || null, isWin = id => wins.some(x => x.id === id);
    const fdOf = id => D.finalists.find(f => f.id === id) || {};
    const winNames = wins.map(x => x.name).join(' and '), winNamesAmp = wins.map(x => x.name).join(' & ');
    const offs = (i, n = wins.length, gap = 1.4) => (i - (n - 1) / 2) * gap;
    { const pl = plan(D.seed, D.jurors, D.cast, win && win.id); facts_.victim = pl.victim; facts_.hat = pl.hat; }
    const losers = D.cast.filter(c => !win || !isWin(c.id)).filter(c => !isWin(c.id)).sort((a, b) => (total[a.id] || 0) - (total[b.id] || 0));
    fateIds = losers.map(l => l.id); fateSeed = Math.abs(hash(String(D.seed)));
    const jimA = makeActor('jim-post', '#86a9d2', { build: 'm', skin: 1, hair: 0, hairColor: 5 }, J.x, J.z, 0.01, Math.PI);
    hostMan.visible = false;
    drawTally(counts, out);
    const bye = {};   // finalist actors by id


    /* ===== 00. the steps montage: everyone, somewhere hard, then the tornado and the final four ===== */
    const stepsMontage = async (vouch) => {
      const fins = D.finalists || [], finIds = new Set(fins.map(f => f.id));
      let all = [...fins, ...(D.jurors || [])].filter((p, i, a) => p && a.findIndex(x => x.id === p.id) === i);
      const rnd = rngOf('steps' + (D.seed || '')), R = (a, b) => a + rnd() * (b - a), fmt = n => Number(n).toLocaleString('en-US'), steps = D.steps || {};
      if (all.length > 18) all = [...fins, ...all.filter(p => !finIds.has(p.id)).sort((x, y) => /amanda|ste(ph|v)en|jacob|sexymemaw|pballs|kathy|^brian|goober|^lisa|real winner|courtney|bryan|ronie|jillian/i.test(y.name || '') - /amanda|ste(ph|v)en|jacob|sexymemaw|pballs|kathy|^brian|goober|^lisa|real winner|courtney|bryan|ronie|jillian|briana/i.test(x.name || '')).slice(0, 18 - fins.length)];
      const order = all.map(p => [rnd(), p]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
      const ENVS = ['cold', 'florida', 'army', 'beach', 'night'];
      const LABEL = { cold: 'in the freezing cold', florida: 'on a Florida trail with alligators', army: 'in uniform, on orders', beach: 'on the beach at sunrise', night: 'through the city at night' };
      const go = sc => { setScene(sc); curScene = sc; hostMan.visible = false; };
      const scr = q('fScr');
      const card = (head, body, cls = 'low') => { scr.className = 'fscr on ' + cls; scr.innerHTML = `<h4>${esc(head)}</h4><div class="sb"><div class="in">${esc(body)}</div></div>`; };
      const hideCard = () => { scr.className = 'fscr'; };
      const lights = (sc, sky, grd, dirCol, dirI = 2.2) => { sc.add(new THREE.HemisphereLight(sky, grd, 1.5)); const d = new THREE.DirectionalLight(dirCol, dirI); d.position.set(-14, 22, 18); sc.add(d); };
      const M = (sc, g, col, x, y, z, o = {}) => { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: o.r == null ? 0.9 : o.r, metalness: o.m || 0 })); m.position.set(x, y, z); if (o.rot) m.rotation.set(...o.rot); if (o.s) m.scale.set(...o.s); sc.add(m); return m; };
      const cone = (r, h) => new THREE.ConeGeometry(r, h, 8), cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n), bx = (w, h, d) => new THREE.BoxGeometry(w, h, d), sph = (r, ...a) => new THREE.SphereGeometry(r, ...(a.length ? a : [12, 9]));
      const ground = (sc, col, w = 90, d = 70, z = -10) => { const g = M(sc, new THREE.PlaneGeometry(w, d), col, 0, 0, z, { r: 1 }); g.rotation.x = -Math.PI / 2; return g; };
      const pine = (sc, x, z, h, snow) => { M(sc, cyl(0.15, 0.2, h * 0.3), 0x5a3a1e, x, h * 0.15, z); for (let k = 0; k < 3; k++) M(sc, cone(h * (0.34 - k * 0.07), h * 0.42), snow ? 0xe8f0f6 : 0x2f6a3a, x, h * (0.45 + k * 0.22), z); };
      const palm = (sc, x, z, h) => { M(sc, cyl(0.14, 0.2, h), 0x7a5a32, x, h / 2, z); for (let k = 0; k < 7; k++) { const an = k / 7 * 6.283; M(sc, cone(0.35, 2.6), 0x2f8a3a, x + Math.cos(an) * 1.0, h + 0.1, z + Math.sin(an) * 1.0, { rot: [Math.sin(an) * 1.25, 0, -Math.cos(an) * 1.25] }); } };
      const skyBg = (top, bot, fogCol, fogD) => skyScene(top, bot, fogCol, fogD);
      // head / body extras, tuned for the avatar rig (head group sits at y 1.0 in the upper body)
      const onHead = (a, fn) => { try { fn(a.av.userData.head, a.av.userData.upper); } catch (e) { /* rig changed */ } };
      const hat = (h, col, r = 0.17, y = 0.1) => { const m = new THREE.Mesh(sph(r, 14, 8, 0, 6.283, 0, 1.5708), new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 })); m.position.set(0, y, 0); h.add(m); return m; };
      const ENV = {
        cold: () => { const sc = skyBg('#8fb0d6', '#e4edf6', 0xdce7f2, 0.02); lights(sc, 0xdfeaff, 0x8899aa, 0xfff4e0, 1.8); ground(sc, 0xf2f6fb);
          for (let i = 0; i < 16; i++) pine(sc, R(-26, 26), R(-18, -5), R(3, 6), true); for (let i = 0; i < 6; i++) M(sc, sph(R(0.8, 1.6)), 0xffffff, R(-18, 18), 0.2, R(-4, -2), { s: [1.6, 0.5, 1] });
          return { sc, color: '#3b6fbf', dress: a => { onHead(a, (h, u) => { hat(h, 0xd0362a); const sc2 = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.05, 6, 14), new THREE.MeshStandardMaterial({ color: 0xf2f2f2 })); sc2.rotation.x = Math.PI / 2; sc2.position.y = 0.86; u.add(sc2); const coat = new THREE.Mesh(bx(0.62, 0.7, 0.34), new THREE.MeshStandardMaterial({ color: 0x2f5fb0, roughness: 0.8 })); coat.position.set(0, 0.34, 0); u.add(coat); }); },
            tick: (a, dt) => { for (let i = 0; i < 3; i++) spawn(V(a.x + R(-9, 9), 7, R(-6, 3)), { color: 0xffffff, life: 2.2, a: 0.12, b: 0.12, v: V(-0.7, -3, 0), op: 0.9 }); if (rnd() < 0.1) smoke(V(a.x + 0.25, a.gy + 1.78, a.z + 0.25), 2); } }; },
        florida: () => { const sc = skyBg('#4fb4ef', '#d6f1ff', 0xcdeedd, 0.012); lights(sc, 0xfff4cc, 0x3a6a3a, 0xfff0b0, 2.4); ground(sc, 0x5d9a3c); M(sc, bx(90, 0.05, 3.2), 0xd2b27a, 0, 0.03, 0.2); const water = M(sc, bx(90, 0.05, 9), 0x2f7d6a, 0, 0.04, -6.8, { r: 0.3 });
          for (let i = 0; i < 12; i++) palm(sc, R(-26, 26), R(-18, -11), R(5, 8)); for (let i = 0; i < 14; i++) M(sc, cone(0.4, R(0.8, 1.6)), 0x2f8a3a, R(-20, 20), 0.5, R(-3.2, -2.4));
          const gator = new THREE.Group(); M(gator, bx(2.6, 0.32, 0.75), 0x56662e, 0, 0.2, 0); M(gator, bx(1.5, 0.2, 0.4), 0x4a5a28, -2.0, 0.14, 0, { rot: [0, 0.2, 0] }); M(gator, bx(0.9, 0.22, 0.45), 0x5c6c32, 1.65, 0.2, 0); for (const s of [-1, 1]) M(gator, sph(0.07), 0xffe34a, 1.9, 0.38, s * 0.14); gator.position.set(-4, 0, -2.6); sc.add(gator);
          const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff2a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sun.scale.set(30, 30, 1); sun.position.set(-18, 26, -40); sc.add(sun);
          return { sc, color: '#e8505a', dress: a => { onHead(a, h => { const brim = new THREE.Mesh(cyl(0.34, 0.34, 0.025, 18), new THREE.MeshStandardMaterial({ color: 0xe8d08a })); brim.position.y = 0.12; h.add(brim); hat(h, 0xe8d08a, 0.16, 0.12); }); },
            tick: (a, dt, t) => { gator.position.x = -4 + Math.sin(t * 0.5) * 1.2; gator.rotation.y = Math.sin(t * 0.7) * 0.05; } }; },
        army: () => { const sc = skyBg('#8ea2b8', '#d9dfe6', 0xc9d1da, 0.016); lights(sc, 0xdfe6f0, 0x556644, 0xffe8c0, 1.9); ground(sc, 0x6b7a45); M(sc, bx(90, 0.04, 3), 0x8a7a5a, 0, 0.03, 0.2);
          for (let i = -4; i <= 4; i++) M(sc, bx(0.15, 0.03, 1.4), 0xe8e8e0, i * 5, 0.05, 2.5);
          for (let i = 0; i < 5; i++) { const x = -22 + i * 11; M(sc, cone(2.6, 2.8), 0x5a6a3a, x, 1.4, -8 - (i % 2) * 3, { rot: [0, 0.4, 0] }); }
          for (let i = 0; i < 10; i++) M(sc, bx(2.2, 0.8, 0.8), 0xb59a6a, -20 + i * 4.4, 0.4, -5); M(sc, cyl(0.07, 0.09, 9), 0xb8b8b8, 12, 4.5, -7); M(sc, bx(1.8, 1.1, 0.04), 0x3a5a8a, 12.9, 8.4, -7);
          M(sc, bx(2.4, 6, 2.4), 0x5a5a50, -24, 3, -12); M(sc, bx(3.4, 1.6, 3.4), 0x4a4a42, -24, 6.6, -12);
          return { sc, color: '#4b5a2a', dress: a => { onHead(a, (h, u) => { hat(h, 0x4b5a2a, 0.19, 0.07); const rim = new THREE.Mesh(cyl(0.21, 0.21, 0.03, 14), new THREE.MeshStandardMaterial({ color: 0x3e4b22 })); rim.position.y = 0.07; h.add(rim); const pack = new THREE.Mesh(bx(0.42, 0.55, 0.22), new THREE.MeshStandardMaterial({ color: 0x3a4620 })); pack.position.set(0, 0.36, -0.26); u.add(pack); const sh = new THREE.Mesh(bx(0.5, 0.62, 0.3), new THREE.MeshStandardMaterial({ color: 0x5a6a2e, roughness: 0.9 })); sh.position.set(0, 0.34, 0); u.add(sh); }); a.hx = 0; },
            tick: () => {} }; },
        beach: () => { const sc = skyBg('#3d4f9a', '#ffb27a', 0xf7c19c, 0.01); lights(sc, 0xffd2a0, 0x6a4a3a, 0xffb070, 2.2); ground(sc, 0xe6cd92); M(sc, bx(90, 0.05, 6), 0xc9ae78, 0, 0.03, -3.5, { r: 1 }); M(sc, bx(120, 0.05, 40), 0x2f6fa8, 0, 0.04, -26, { r: 0.3 });
          for (let i = 0; i < 12; i++) M(sc, bx(R(2, 6), 0.06, 0.22), 0xffffff, R(-22, 22), 0.08, R(-9, -4)); for (let i = 0; i < 8; i++) palm(sc, R(-26, 26), R(3.5, 6), R(5, 7));
          const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc070, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sun.scale.set(40, 40, 1); sun.position.set(8, 6, -60); sc.add(sun);
          return { sc, color: '#2fb6a8', dress: a => { onHead(a, h => { hat(h, 0xf2f2f2, 0.17, 0.11); const sg = new THREE.Mesh(bx(0.24, 0.045, 0.03), new THREE.MeshStandardMaterial({ color: 0x111111 })); sg.position.set(0, 0.03, 0.13); h.add(sg); }); },
            tick: () => {} }; },
        night: () => { const sc = skyBg('#050818', '#1d2650', 0x10143a, 0.02); lights(sc, 0x6a7fd0, 0x14182a, 0x9ab0ff, 0.9); ground(sc, 0x16161c, 90, 70, -8); M(sc, bx(90, 0.04, 3.2), 0x23232b, 0, 0.03, 0.2);
          for (let x = -24; x <= 24; x += 8) { M(sc, cyl(0.07, 0.09, 5.4), 0x3a3a44, x, 2.7, -2.2); const bulb = M(sc, sph(0.22), 0xffe9a8, x, 5.5, -2.2); bulb.material.emissive = new THREE.Color(0xffd070); const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd070, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); gl.scale.set(6, 6, 1); gl.position.set(x, 5.4, -2.2); sc.add(gl); M(sc, new THREE.ConeGeometry(2.2, 5.4, 12, 1, true), 0xffe6a0, x, 2.7, -2.2).material = new THREE.MeshBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }); }
          try { cityBlocks(sc, rnd, 30, -140, 13, 9); } catch (e) { for (let i = 0; i < 12; i++) M(sc, bx(R(4, 8), R(8, 22), 5), 0x151a30, -26 + i * 5, 6, R(-14, -10)); }
          return { sc, color: '#7a4ae0', dress: a => { onHead(a, (h, u) => { const hb = new THREE.Mesh(cyl(0.155, 0.155, 0.05, 14), new THREE.MeshBasicMaterial({ color: 0x5cff9a })); hb.position.y = 0.07; h.add(hb); const vest = new THREE.Mesh(bx(0.52, 0.2, 0.3), new THREE.MeshBasicMaterial({ color: 0xd8ff4a })); vest.position.set(0, 0.34, 0); u.add(vest); }); },
            tick: (a, dt) => { for (let i = 0; i < 4; i++) spawn(V(a.x + R(-9, 9), 8, R(-7, 4)), { color: 0xaecbff, life: 0.7, a: 0.05, b: 0.05, v: V(-0.8, -12, 0), op: 0.55 }); } }; },
      };
      const GEN = {
        desert: { top: '#4a8fd8', bot: '#f6dca8', fog: 0xf0d9a8, fd: 0.012, hemi: 0xfff0c8, grd: 0x8a6a3a, ground: 0xe2bd74, tree: 'cactus', col: 0x4f8a3a, n: 10, dust: 0xe8cf94, label: 'across the scorching desert', color: '#c9772a', hat: 0xe8d08a, body: 0xb88a4a },
        jungle: { top: '#2f7a4a', bot: '#bfe6b8', fog: 0x9ccaa0, fd: 0.03, hemi: 0xd8ffd0, grd: 0x1f4a2a, ground: 0x2f5f2a, tree: 'palm', col: 0, n: 16, rain: 0xcfe8ff, label: 'through a steamy jungle', color: '#2f9a4a', hat: 0x2f6a2a, body: 0x3a6a3a },
        summit: { top: '#3a6ad0', bot: '#d8e8ff', fog: 0xdce8ff, fd: 0.016, hemi: 0xeaf2ff, grd: 0x7a8aa0, ground: 0xdde6ee, tree: 'rock', col: 0x8a8f99, n: 12, snow: 0xffffff, label: 'up a mountain summit', color: '#d8553a', hat: 0xffc83a, body: 0xd8553a },
        canyon: { top: '#d9774a', bot: '#ffd9a0', fog: 0xeab482, fd: 0.014, hemi: 0xffd8b0, grd: 0x7a3a22, ground: 0xc4663a, tree: 'mesa', col: 0xa4502e, n: 9, dust: 0xe0a070, label: 'through a red rock canyon', color: '#6a4ae0', hat: 0x8a3a22, body: 0x6a4ae0 },
        swamp: { top: '#4a5a3a', bot: '#a8b890', fog: 0x8a9a78, fd: 0.035, hemi: 0xcfe0b0, grd: 0x2a3a22, ground: 0x4a5a30, tree: 'cypress', col: 0x3a4a2a, n: 14, label: 'wading a misty swamp', color: '#7a8a2a', hat: 0x6a7a2a, body: 0x6a7a3a },
        farm: { top: '#5ab0f0', bot: '#fff2c8', fog: 0xf0f0d0, fd: 0.01, hemi: 0xfff6d8, grd: 0x6a8a3a, ground: 0xd8b84a, tree: 'wheat', col: 0xe8c850, n: 70, label: 'along a golden wheat field', color: '#d8a02a', hat: 0xd8c27a, body: 0x4a6aa8 },
        dock: { top: '#7a8ab0', bot: '#d8dde8', fog: 0xc0c8d8, fd: 0.022, hemi: 0xdfe6f4, grd: 0x4a5a6a, ground: 0x6a7480, tree: 'crate', col: 0x9a6a3a, n: 12, rain: 0xcfe0f4, label: 'on a foggy harbor dock', color: '#2a6ab0', hat: 0xe8b82a, body: 0xe8b82a },
        tunnel: { top: '#0a0c14', bot: '#1a2030', fog: 0x10141f, fd: 0.03, hemi: 0x8aa0d0, grd: 0x1a1a22, ground: 0x2a2c34, tree: 'pillar', col: 0x4a4e58, n: 12, label: 'through an old subway tunnel', color: '#d8d83a', hat: 0xe8e8ee, body: 0x3a3e4a },
        arctic: { top: '#a8c8ec', bot: '#f2f8ff', fog: 0xeaf4ff, fd: 0.02, hemi: 0xeaf4ff, grd: 0x88a8c8, ground: 0xd6e8f6, tree: 'ice', col: 0xaed8f0, n: 12, snow: 0xffffff, label: 'across arctic ice', color: '#e8505a', hat: 0x2a4a8a, body: 0xe8505a },
        bamboo: { top: '#6fb86a', bot: '#e8f8d0', fog: 0xcfe8c0, fd: 0.022, hemi: 0xeaffd8, grd: 0x4a7a3a, ground: 0x7aa84a, tree: 'bamboo', col: 0x7aba3a, n: 30, label: 'through a bamboo forest', color: '#3aa86a', hat: 0xd8c27a, body: 0x5a8a3a },
        volcano: { top: '#2a1418', bot: '#e8603a', fog: 0x5a2a22, fd: 0.02, hemi: 0xffb080, grd: 0x3a1a12, ground: 0x2a2222, tree: 'rock', col: 0x3a2a2a, n: 12, ember: 0xff7a2a, label: 'past a rumbling volcano', color: '#e86a2a', hat: 0xe8e8ee, body: 0x4a4e58 },
        autumn: { top: '#7aa8d8', bot: '#fbe6c0', fog: 0xf0d8b0, fd: 0.014, hemi: 0xffe8c8, grd: 0x8a5a2a, ground: 0xb86a2e, tree: 'maple', col: 0xe0822a, n: 16, leaves: 0xe8742a, label: 'through crunchy autumn leaves', color: '#b83a2a', hat: 0xb83a2a, body: 0x8a4a2a },
        storm: { top: '#2a3040', bot: '#6a7488', fog: 0x56607a, fd: 0.024, hemi: 0xaab4d0, grd: 0x2a3a2a, ground: 0x3a4a34, tree: 'pine', col: 0x2a4a2a, n: 14, rain: 0xcfe0ff, label: 'through a howling thunderstorm', color: '#e8d02a', hat: 0xe8d02a, body: 0xe8d02a },
      };
      Object.keys(GEN).forEach(k => {
        const c = GEN[k]; LABEL[k] = c.label;
        ENV[k] = () => {
          const sc = skyBg(c.top, c.bot, c.fog, c.fd); lights(sc, c.hemi, c.grd, 0xfff0d0, k === 'tunnel' ? 0.8 : 2); ground(sc, c.ground); M(sc, bx(90, 0.04, 3), k === 'swamp' ? 0x3a4a2a : 0x00000000 + (c.ground ^ 0x181818), 0, 0.03, 0.2);
          for (let i = 0; i < c.n; i++) {
            const x = R(-27, 27), z = R(-17, -4), h = R(2, 6);
            switch (c.tree) {
              case 'cactus': M(sc, cyl(0.25, 0.3, h * 0.8), c.col, x, h * 0.4, z); M(sc, cyl(0.15, 0.15, 1.2), c.col, x + 0.5, h * 0.5, z); break;
              case 'palm': palm(sc, x, z, h + 2); break;
              case 'rock': M(sc, cone(R(1.2, 3), h * 1.4), c.col, x, h * 0.7, z - 4); break;
              case 'mesa': M(sc, cyl(R(1.5, 3), R(2, 3.6), h * 1.6, 7), c.col, x, h * 0.8, z - 3); break;
              case 'cypress': M(sc, cyl(0.3, 0.5, h), c.col, x, h / 2, z); M(sc, sph(1.3), 0x5a6a3a, x, h, z, { s: [1.4, 0.6, 1.4] }); break;
              case 'wheat': M(sc, bx(0.06, R(0.9, 1.4), 0.06), c.col, R(-26, 26), 0.6, R(-5.5, -1.8)); break;
              case 'crate': M(sc, bx(1.4, 1.2, 1.4), c.col, x, 0.6, z + 6, { rot: [0, R(0, 3), 0] }); break;
              case 'pillar': M(sc, bx(0.6, 6, 0.6), c.col, -26 + i * 4.6, 3, -3.4); M(sc, bx(0.1, 0.3, 0.1), 0xffd070, -26 + i * 4.6, 5.4, -2.9).material = new THREE.MeshBasicMaterial({ color: 0xffd070 }); break;
              case 'ice': M(sc, cone(R(0.6, 1.4), h), c.col, x, h / 2, z); break;
              case 'bamboo': M(sc, cyl(0.1, 0.1, 9), c.col, x, 4.5, R(-9, -3)); break;
              case 'maple': M(sc, cyl(0.2, 0.3, h * 0.6), 0x4a2e1a, x, h * 0.3, z); M(sc, sph(h * 0.4), c.col, x, h * 0.8, z); break;
              default: pine(sc, x, z, h, false);
            }
          }
          if (k === 'volcano') M(sc, cone(14, 16), 0x2e2424, -8, 8, -30);
          const w = c.snow || c.rain || c.dust || c.ember || c.leaves;
          return { sc, color: c.color, dress: a => { onHead(a, (h, u) => { hat(h, c.hat, 0.17, 0.1); const body = new THREE.Mesh(bx(0.58, 0.64, 0.32), new THREE.MeshStandardMaterial({ color: c.body, roughness: 0.85 })); body.position.set(0, 0.34, 0); u.add(body); }); },
            tick: a => { if (!w) return; const down = !!(c.snow || c.rain); for (let i = 0; i < 3; i++) spawn(V(a.x + R(-9, 9), down ? 8 : R(0.3, 3), R(-6, 3)), { color: w, life: 1.6, a: down && c.rain ? 0.05 : 0.14, b: 0.12, v: V(down ? -0.6 : -4, down ? (c.rain ? -12 : -3) : (c.ember ? 1.5 : -0.5), 0), op: c.rain ? 0.5 : 0.85 }); } };
        };
      });
      ENV.heist = () => {
        const base = ENV.night(), sc = base.sc;
        const tsp = (txt, col = '#ffffff', bg = 'rgba(20,20,30,0.88)', w = 3.2) => { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const g = cv.getContext('2d'); g.fillStyle = bg; g.fillRect(6, 6, 500, 116); g.strokeStyle = col; g.lineWidth = 6; g.strokeRect(6, 6, 500, 116); g.fillStyle = col; g.font = 'bold 56px Georgia,serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 256, 68); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); s.scale.set(w, w / 4, 1); s.visible = false; sc.add(s); return s; };
        const mkCar = (body, roof) => { const car = new THREE.Group(); M(car, bx(3.4, 0.75, 1.6), body, 0, 0.6, 0); M(car, bx(1.8, 0.65, 1.4), roof, -0.15, 1.22, 0); M(car, bx(1.6, 0.5, 1.44), 0x9fd0f0, -0.15, 1.22, 0, { m: 0.2 }); for (const sx of [-1.05, 1.05]) for (const sz of [-0.8, 0.8]) M(car, cyl(0.34, 0.34, 0.22, 12), 0x111111, sx, 0.34, sz, { rot: [Math.PI / 2, 0, 0] }); for (const sz of [-0.5, 0.5]) { const hl = M(car, bx(0.1, 0.2, 0.32), 0xfff2b0, 1.72, 0.65, sz); hl.material = new THREE.MeshBasicMaterial({ color: 0xfff2b0 }); const tl = M(car, bx(0.1, 0.18, 0.3), 0xff3030, -1.72, 0.65, sz); tl.material = new THREE.MeshBasicMaterial({ color: 0xff3030 }); } return car; };
        const car = mkCar(0xd8302a, 0xb02420); car.position.set(1.2, 0, -1.3); sc.add(car);
        const cop = mkCar(0xf2f2f2, 0xf2f2f2); const bl = M(cop, bx(0.3, 0.16, 0.5), 0x2a5aff, -0.15, 1.65, -0.35), rl = M(cop, bx(0.3, 0.16, 0.5), 0xff2a2a, -0.15, 1.65, 0.35); bl.material = new THREE.MeshBasicMaterial({ color: 0x2a5aff }); rl.material = new THREE.MeshBasicMaterial({ color: 0xff2a2a }); cop.position.set(-30, 0, -1.3); sc.add(cop);
        const glowL = new THREE.PointLight(0x4a6aff, 0, 14); cop.add(glowL); glowL.position.set(0, 2, 0);
        const bandit = makeActor('bandit', '#1a1a1a', null, -3.6, -3.4, 0.01, 0, sc), owner = makeActor('owner', '#e8a02a', null, 0.4, -2.7, 0.01, 0, sc);
        onHead(bandit, (h, u) => { const mask = new THREE.Mesh(sph(0.18, 12, 8), new THREE.MeshStandardMaterial({ color: 0x15151a })); mask.scale.set(1, 0.85, 1); mask.position.y = 0.02; h.add(mask); const eye = new THREE.Mesh(bx(0.22, 0.05, 0.04), new THREE.MeshBasicMaterial({ color: 0xffffff })); eye.position.set(0, 0.05, 0.17); h.add(eye); const top = new THREE.Mesh(bx(0.6, 0.62, 0.34), new THREE.MeshStandardMaterial({ color: 0xf2f2f2 })); top.position.set(0, 0.34, 0); u.add(top); for (let i = 0; i < 4; i++) { const st = new THREE.Mesh(bx(0.62, 0.07, 0.36), new THREE.MeshStandardMaterial({ color: 0x111111 })); st.position.set(0, 0.1 + i * 0.16, 0); u.add(st); } });
        onHead(owner, (h, u) => { const sh = new THREE.Mesh(bx(0.58, 0.62, 0.32), new THREE.MeshStandardMaterial({ color: 0x2f8a5a })); sh.position.set(0, 0.34, 0); u.add(sh); });
        const tBand = tsp('THIEF!', '#ff8a8a'), tKeys = tsp('MY KEYS!', '#ffe08a'), tZoom = tsp('VROOOM!', '#ffffff'), tOwn = tsp("HEY! THAT'S MY CAR!", '#ffe08a', 'rgba(20,20,30,0.88)', 4.6), tCop = tsp('WEE-OO WEE-OO', '#9fb4ff', 'rgba(20,20,30,0.88)', 3.8), tSneak = tsp('...sneaking...', '#cfcfcf', 'rgba(20,20,30,0.7)', 2.6);
        let c0 = null, ph = 0, vx = 0, said = [false, false, false, false];
        const say1 = (i, t) => { if (!said[i]) { said[i] = true; say('Jim Post', t); } };
        return { sc, walks: true, color: base.color, dress: base.dress, label: 'a carjacking happens right behind her',
          cam: a => ({ p: V(0.6, 2.0, 7.0), l: V(1.0, 1.3, -1.8), fov: 52 }),
          tick: (a, dt, t) => { base.tick(a, dt, t); if (c0 == null) c0 = t; const k = t - c0;
            tSneak.visible = k > 0.4 && k < 1.9; tSneak.position.set(bandit.x, bandit.gy + 2.4, bandit.z);
            if (k > 0.5) say1(0, 'Somebody is sneaking up on that parked car…');
            if (ph === 0 && k > 0.8) { ph = 1; bandit.walk(0.0, -2.7, 2.2).catch(() => {}); }
            if (ph === 1 && k > 2.4) { ph = 2; owner.pose({ lz: -2.7, rz: 2.7 }); owner.walk(-1.6, -3.0, 3.2).catch(() => {}); tKeys.visible = true; say1(1, 'He took the keys!'); sfx('hit'); sparks(V(0.2, 1.6, -2.7), 30, 0xffe08a, 4); }
            if (tKeys.visible) { tKeys.position.set(owner.x, owner.gy + 2.5, owner.z); if (k > 3.7) tKeys.visible = false; }
            if (ph === 2 && k > 3.0) { ph = 3; bandit.walk(1.0, -2.3, 3.2).catch(() => {}); tBand.visible = true; }
            if (tBand.visible) { tBand.position.set(bandit.x, bandit.gy + 2.5, bandit.z); if (k > 4.2) tBand.visible = false; }
            if (ph === 3 && k > 4.0) { ph = 4; bandit.av.visible = false; vx = 0.2; say1(2, 'Carjacking! Somebody call the police!'); sfx('boom'); tZoom.visible = true; owner.pose({ lz: -2.7, rz: 2.7 }); owner.walk(18, -2.7, 3.6).catch(() => {}); tOwn.visible = true; }
            if (ph === 4) { vx += dt * 5.5; car.position.x += vx * dt; if (Math.random() < 0.7) smoke(V(car.position.x - 1.8, 0.3, car.position.z), 2); tZoom.position.set(car.position.x - 1.2, 3.2, car.position.z); if (k > 5.4) tZoom.visible = false; tOwn.position.set(owner.x, owner.gy + 2.5, owner.z + 0.2); if (k > 5.9) tOwn.visible = false; }
            if (k > 5.2) { say1(3, 'And here come the police.'); tCop.visible = k < 7.2; cop.position.x = Math.min(14, -30 + (k - 5.2) * 15); tCop.position.set(cop.position.x + 1, 3.1, -1.3); const fl = Math.sin(t * 16) > 0; bl.visible = fl; rl.visible = !fl; glowL.color.setHex(fl ? 0x2a5aff : 0xff2a2a); glowL.intensity = 40; } } };
      };
      LABEL.heist = 'a carjacking happens right behind her';
      ENV.community = () => {
        const sc = skyBg('#3fa8f4', '#e6f6ff', 0xe8f6ff, 0.006); lights(sc, 0xffffff, 0x7ab85a, 0xfff6dc, 2.6); ground(sc, 0x58b43c, 120, 80, -14);
        M(sc, bx(120, 0.05, 2.4), 0xf4f4f0, 0, 0.04, 0.4); M(sc, bx(120, 0.04, 6), 0x3a3a40, 0, 0.02, 4.2); for (let x = -50; x < 50; x += 5) M(sc, bx(1.6, 0.05, 0.16), 0xf6e27a, x, 0.05, 4.2);
        const cols = [0xfdf1d6, 0xf7c9c0, 0xc9e8f2, 0xf8e3a0, 0xd9f0cf, 0xf3d1ea];
        for (let i = 0; i < 9; i++) { const x = -32 + i * 8, c = cols[i % cols.length]; M(sc, bx(5.2, 3, 4), c, x, 1.5, -6.5); M(sc, bx(5.8, 0.25, 4.6), 0xd8d8d0, x, 3.1, -6.5); M(sc, cone(3.9, 1.8), 0xc4603a, x, 4.05, -6.5, { rot: [0, Math.PI / 4, 0] }); M(sc, bx(1, 1.9, 0.1), 0x8a4a2a, x, 0.95, -4.45); M(sc, bx(1.3, 1, 0.1), 0x9fd8f4, x + 1.7, 1.7, -4.45, { m: 0.3 }); M(sc, bx(1.3, 1, 0.1), 0x9fd8f4, x - 1.7, 1.7, -4.45, { m: 0.3 }); palm(sc, x + 3.6, -3.4, 5 + (i % 3) * 0.6); for (let k = 0; k < 4; k++) M(sc, sph(0.4), [0xff6a8a, 0xffd23a, 0xff8a3a, 0xffffff][k], x - 2 + k * 0.9, 0.35, -3.1, { s: [1, 0.8, 1] }); }
        for (let i = 0; i < 6; i++) { const x = -22 + i * 9; M(sc, sph(0.9), 0x3aa04a, x + 4, 0.7, -2.4, { s: [1.3, 0.9, 1.3] }); }
        for (let i = 0; i < 4; i++) { const cl = new THREE.Group(); for (let k = 0; k < 4; k++) M(cl, sph(R(1.6, 2.6), 10, 8), 0xffffff, k * 2, R(0, 0.5), R(-0.5, 0.5), { s: [1.4, 0.55, 1] }); cl.position.set(-24 + i * 16, R(17, 22), -40); sc.add(cl); }
        const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff6b0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sun.scale.set(36, 36, 1); sun.position.set(-16, 28, -50); sc.add(sun);
        return { sc, color: '#1fb6c8', label: 'in a pristine Florida community, perfect weather',
          dress: a => { onHead(a, (h, u) => { hat(h, 0xf2f2f2, 0.17, 0.11); const sg = new THREE.Mesh(bx(0.24, 0.045, 0.03), new THREE.MeshStandardMaterial({ color: 0x111111 })); sg.position.set(0, 0.03, 0.13); h.add(sg); const sh = new THREE.Mesh(bx(0.58, 0.62, 0.32), new THREE.MeshStandardMaterial({ color: 0xff7a5a, roughness: 0.85 })); sh.position.set(0, 0.34, 0); u.add(sh); }); },
          tick: (a, dt, t) => { if (Math.random() < 0.06) spawn(V(a.x + R(-8, 8), R(0.5, 3), R(-4, 3)), { color: 0xfff6c0, add: true, life: 1.4, a: 0.08, b: 0.12, v: V(0, 0.4, 0), op: 0.7 }); } };
      };
      LABEL.community = 'in a pristine Florida community, perfect weather';
      ENV.treadmill = () => {
        const sc = skyBg('#202633', '#3a4256', 0x2a3040, 0.012); lights(sc, 0xdfe8ff, 0x303848, 0xfff0e0, 1.6); ground(sc, 0x6a5a48, 40, 40, -4);
        M(sc, bx(30, 8, 0.3), 0xdcd6c8, 0, 4, -6); M(sc, bx(0.3, 8, 20), 0xd2ccbe, -15, 4, 2); M(sc, bx(0.3, 8, 20), 0xd2ccbe, 15, 4, 2);
        for (let i = 0; i < 3; i++) { M(sc, bx(3.6, 2.4, 0.1), 0x9fd8f4, -9 + i * 9, 4.6, -5.8, { m: 0.3 }); M(sc, bx(3.8, 0.12, 0.14), 0xffffff, -9 + i * 9, 3.4, -5.75); }
        M(sc, bx(5, 2.4, 0.2), 0x151820, 6.5, 4.4, -5.8).material.emissive = new THREE.Color(0x203050);
        for (let i = 0; i < 4; i++) { M(sc, cyl(0.07, 0.07, 1.4), 0x444a55, -12 + i * 0.7, 0.9, -4.6); M(sc, cyl(0.28, 0.28, 0.1, 16), 0x22252c, -12 + i * 0.7, 0.05 + i * 0, -4.6); }
        M(sc, bx(0.6, 0.5, 0.6), 0x2a6ab0, -10, 0.25, -3.2); M(sc, cyl(0.4, 0.4, 0.5, 14), 0xd8302a, -11.4, 0.3, -3.2);
        M(sc, bx(4.2, 0.45, 1.5), 0x23262d, 0, 0.22, 0); const belt = M(sc, bx(3.7, 0.08, 1.2), 0x15171c, -0.2, 0.46, 0); belt.material.roughness = 0.6;
        const stripes = []; for (let i = 0; i < 8; i++) stripes.push(M(sc, bx(0.1, 0.02, 1.15), 0x6d7480, -1.9 + i * 0.5, 0.505, 0));
        for (const s of [-1, 1]) { M(sc, cyl(0.04, 0.04, 1.4), 0x888e99, 1.9, 1.15, s * 0.7); M(sc, bx(0.1, 0.1, 0.1), 0x888e99, 1.9, 1.85, s * 0.7); }
        M(sc, bx(0.14, 0.5, 1.8), 0x15171c, 2.1, 1.9, 0, { rot: [0, 0, -0.5] }); const disp = M(sc, bx(0.04, 0.28, 0.9), 0x70ffa0, 2.0, 2.0, 0, { rot: [0, 0, -0.5] }); disp.material = new THREE.MeshBasicMaterial({ color: 0x70ffa0 });
        const heart = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff4a4a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); heart.scale.set(0.8, 0.8, 1); heart.position.set(2.3, 2.4, 0); sc.add(heart);
        return { sc, still: true, color: '#7a8aa8', label: 'on a treadmill, eating pie',
          dress: a => { onHead(a, (h, u) => { const hb = new THREE.Mesh(cyl(0.16, 0.16, 0.05, 14), new THREE.MeshStandardMaterial({ color: 0xe8e8ee })); hb.position.y = 0.1; h.add(hb); });
            const pie = new THREE.Group(); M(pie, cyl(0.2, 0.17, 0.07, 16), 0xb0b6c0, 0, 0, 0); M(pie, cyl(0.18, 0.18, 0.05, 16), 0xd89a4a, 0, 0.05, 0); M(pie, cyl(0.15, 0.15, 0.04, 14), 0xf8f2e4, 0, 0.09, 0); M(pie, sph(0.045, 8, 6), 0xd8302a, 0, 0.13, 0);
            const wedge = new THREE.Mesh(bx(0.11, 0.07, 0.12), new THREE.MeshStandardMaterial({ color: 0x15171c })); wedge.position.set(0.1, 0.07, 0.1); pie.add(wedge); pie.rotation.x = 1.3; pie.position.set(0, -0.56, 0.08); try { a.av.userData.armsG[0].add(pie); } catch (e) { /* ignore */ }
            a.drive = 7.5; a.mv = 1; frame(() => { a.pose({ lx: -1.3, rx: -1.0 - Math.abs(Math.sin(T * 3.4)) * 0.85, lz: 0.1, rz: -0.1 }); a.bounce = 0; a.x = 0; return !a.av.visible; }); },
          tick: (a, dt, t) => { stripes.forEach((s, i) => { s.position.x = -1.9 + ((i * 0.5 - t * 1.6) % 4 + 4) % 4; }); heart.scale.setScalar(0.7 + Math.abs(Math.sin(t * 3.4)) * 0.25); if (Math.random() < 0.05) smoke(V(0.3, 1.9, 0.2), 1); } };
      };
      LABEL.treadmill = 'on a treadmill, eating pie';
      ENV.kitchen = () => {
        const sc = skyBg('#ffe9c4', '#fff6e0', 0xf6e8cc, 0.008); lights(sc, 0xfff4dc, 0x8a6a4a, 0xfff0d0, 1.7); ground(sc, 0xc9a878, 40, 30, 0);
        M(sc, bx(26, 8, 0.3), 0xf2dca4, 0, 4, -6.5); M(sc, bx(0.3, 8, 18), 0xecd49a, -13, 4, 2); M(sc, bx(0.3, 8, 18), 0xecd49a, 13, 4, 2);
        M(sc, bx(3.4, 2.2, 0.1), 0xa8dcf4, -5, 4.4, -6.3, { m: 0.2 }); M(sc, bx(3.6, 0.12, 0.14), 0xffffff, -5, 3.25, -6.2); for (let i = -1; i <= 1; i += 2) M(sc, bx(0.9, 1.5, 0.05), 0xe86a6a, -5 + i * 2.1, 4.4, -6.2);
        M(sc, bx(2.2, 4.4, 1.6), 0xf0f0f0, 7, 2.2, -5.4); M(sc, bx(0.08, 1.2, 0.08), 0x777c88, 6.0, 2.8, -4.55); for (let i = 0; i < 4; i++) M(sc, bx(0.9, 0.7, 0.04), [0xff7a7a, 0xffd24a, 0x7acd7a, 0x7ab4ff][i], 6.6 + (i % 2) * 0.55, 3.2 + Math.floor(i / 2) * 0.55, -4.55);
        M(sc, bx(8, 1.3, 1.2), 0xd8b684, -1.5, 0.65, -5.7); M(sc, bx(8.2, 0.12, 1.3), 0x6a5a48, -1.5, 1.36, -5.7); M(sc, cyl(0.35, 0.3, 0.5, 12), 0xb04a2a, -3.5, 1.65, -5.7); M(sc, cyl(0.25, 0.25, 0.28, 12), 0xe8e8e0, -0.6, 1.5, -5.7);
        M(sc, bx(3.1, 0.14, 1.9), 0x9a6a3a, 0, 1.08, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) M(sc, bx(0.14, 1.04, 0.14), 0x7a5028, sx * 1.4, 0.52, sz * 0.8);
        M(sc, cyl(0.45, 0.45, 0.03, 18), 0xfbfbf4, 0, 1.17, 0); M(sc, cyl(0.32, 0.4, 0.4, 12), 0xd8452a, 0.6, 1.38, 0.2); M(sc, sph(0.14, 8, 6), 0xffd24a, 0.55, 1.65, 0.2);
        for (const [cx, cz] of [[-1, -1.3], [1, -1.3], [-1.9, 0], [1.9, 0]]) { M(sc, bx(0.7, 0.1, 0.7), 0xc08a5a, cx, 0.62, cz); M(sc, bx(0.7, 0.8, 0.1), 0xc08a5a, cx, 1.05, cz - (cz ? 0.3 : 0)); for (const dx of [-0.28, 0.28]) M(sc, bx(0.08, 0.6, 0.08), 0x8a5a30, cx + dx, 0.3, cz + 0.28); }
        M(sc, bx(5.5, 0.03, 4.2), 0xe8d8c0, 0, 0.03, 0.2); for (let i = 0; i < 5; i++) M(sc, bx(0.6, 0.05, 0.6), i % 2 ? 0xe86a6a : 0xf6f0e0, -6 + i * 3, 0.04, 4);
        const clk = M(sc, cyl(0.45, 0.45, 0.06, 20), 0xffffff, 1.5, 5.8, -6.3, { rot: [Math.PI / 2, 0, 0] }); const hand = M(sc, bx(0.04, 0.34, 0.02), 0x222222, 1.5, 5.9, -6.25);
        return { sc, still: true, color: '#c9528a', label: 'doing laps around the kitchen table, limping',
          cam: () => ({ p: V(Math.sin(T * 0.25) * 2.6, 3.0, 7.2), l: V(0, 1.2, 0), fov: 52 }),
          dress: a => { onHead(a, (h, u) => { const cur = new THREE.Mesh(sph(0.075, 8, 6), new THREE.MeshStandardMaterial({ color: 0xe8e8ee })); for (let i = 0; i < 5; i++) { const c = cur.clone(); c.position.set(-0.14 + i * 0.07, 0.15, 0.05); h.add(c); } const ap = new THREE.Mesh(bx(0.5, 0.5, 0.3), new THREE.MeshStandardMaterial({ color: 0xfff0f6, roughness: 0.9 })); ap.position.set(0, 0.34, 0.01); u.add(ap); });
            let th = 0, last = null; a.drive = 0; a.mv = 1; frame(() => { if (!a.av.visible) return true; if (last == null) last = T; const dt = Math.min(0.05, T - last); last = T; th += dt * 0.55; const cx = 2.6, cz = 1.9;
              a.x = Math.cos(th) * cx; a.z = Math.sin(th) * cz; const vx = -Math.sin(th) * cx, vz = Math.cos(th) * cz; a.yaw = Math.atan2(vx, vz); a.step += dt * 4.2; const s = Math.sin(a.step), dip = Math.max(0, -s);
              a.leg = [s * 0.65, -s * 0.2 - 0.12]; a.bounce = -dip * 0.1; a.roll = -0.11 + Math.sin(a.step) * 0.05; a.pitch = 0.12; a.pose({ lx: 0.15, rx: -0.5, lz: 0.2, rz: -1.0 }); return false; }); },
          tick: (a, dt, t) => { hand.rotation.z = -t * 0.4; if (Math.random() < 0.04) spawn(V(a.x + 0.1, a.gy + 1.9, a.z), { color: 0x9fd8ff, life: 0.8, a: 0.05, b: 0.08, v: V(0, -0.4, 0), op: 0.8 }); } };
      };
      LABEL.kitchen = 'doing laps around the kitchen table, limping';
      ENV.hospital = () => {
        const sc = skyBg('#1c2a30', '#2c3e44', 0x24343a, 0.01); lights(sc, 0xf2fffb, 0x6a8a86, 0xffffff, 1.5); ground(sc, 0xdde7e6, 60, 14, -1);
        for (let i = -12; i < 12; i++) M(sc, bx(1.4, 0.02, 12), i % 2 ? 0xcfdad9 : 0xe8f0ee, i * 1.4, 0.02, -1);
        M(sc, bx(60, 6, 0.3), 0xb8dcd6, 0, 3, -4.2); M(sc, bx(60, 0.3, 14), 0xeef3f2, 0, 6, -1); M(sc, bx(60, 1.2, 0.34), 0x4a9a8a, 0, 0.9, -4.0);
        for (let i = -4; i <= 4; i++) { M(sc, bx(1.5, 3.2, 0.12), i % 2 ? 0x8ec8d8 : 0xe8d8a8, i * 4.5, 1.6, -4.0); M(sc, bx(0.5, 0.5, 0.04), 0xcfe8f4, i * 4.5, 2.3, -3.92); M(sc, bx(0.9, 0.3, 0.04), 0xffffff, i * 4.5, 3.5, -3.95); }
        for (let i = -6; i <= 6; i++) { const l = M(sc, bx(1.6, 0.06, 0.7), 0xffffff, i * 3.6, 5.8, -1); l.material = new THREE.MeshBasicMaterial({ color: 0xf6fffb }); }
        M(sc, bx(60, 0.1, 0.12), 0xaab6b4, 0, 1.2, -3.8); M(sc, bx(2.6, 0.3, 1.0), 0xf4f4f4, 9, 0.95, -2.4); M(sc, bx(0.16, 0.9, 0.16), 0x888e99, 8.2, 0.45, -2.4); M(sc, bx(0.16, 0.9, 0.16), 0x888e99, 9.8, 0.45, -2.4);
        const cross = M(sc, bx(0.9, 0.3, 0.05), 0x2fb86a, -6, 3.3, -3.9), cross2 = M(sc, bx(0.3, 0.9, 0.05), 0x2fb86a, -6, 3.3, -3.9);
        const chair = new THREE.Group(); sc.add(chair); M(chair, bx(0.7, 0.08, 0.62), 0x22262e, 0, 0.58, 0); M(chair, bx(0.06, 0.75, 0.62), 0x22262e, -0.34, 0.95, 0); M(chair, bx(0.4, 0.05, 0.4), 0x888e99, 0.5, 0.22, 0);
        for (const s of [-0.42, 0.42]) { M(chair, bx(0.5, 0.05, 0.05), 0x888e99, 0.0, 0.82, s); }
        const wheels = []; for (const s of [-1, 1]) { const w = new THREE.Group(); M(w, new THREE.TorusGeometry(0.4, 0.035, 8, 22), 0x15171c, 0, 0, 0); M(w, bx(0.8, 0.03, 0.03), 0x888e99, 0, 0, 0); M(w, bx(0.03, 0.8, 0.03), 0x888e99, 0, 0, 0); w.position.set(-0.1, 0.4, s * 0.45); chair.add(w); wheels.push(w); M(chair, cyl(0.1, 0.1, 0.05), 0x15171c, 0.55, 0.1, s * 0.3, { rot: [Math.PI / 2, 0, 0] }); }
        M(chair, cyl(0.025, 0.025, 1.9), 0xc8ced8, -0.35, 1.0, 0.5); const bag = M(chair, bx(0.16, 0.28, 0.06), 0xdff4ff, -0.35, 1.8, 0.5); bag.material.transparent = true; bag.material.opacity = 0.8;
        return { sc, still: true, color: '#d86aa8', label: 'wheeling the hospital hall: broken ribs, broken foot, steps in',
          cam: a => ({ p: V(a.x * 0.6, 1.5, 5.6), l: V(a.x, 1.1, 0), fov: 46 }),
          dress: a => { onHead(a, (h, u) => { const hb = new THREE.Mesh(cyl(0.165, 0.165, 0.07, 14), new THREE.MeshStandardMaterial({ color: 0xffffff })); hb.position.y = 0.08; h.add(hb); const wrap = new THREE.Mesh(bx(0.64, 0.3, 0.38), new THREE.MeshStandardMaterial({ color: 0xf6f6f2, roughness: 0.9 })); wrap.position.set(0, 0.38, 0); u.add(wrap); const gown = new THREE.Mesh(bx(0.6, 0.62, 0.32), new THREE.MeshStandardMaterial({ color: 0x9fd8e8, roughness: 0.9 })); gown.position.set(0, 0.3, -0.01); u.add(gown); });
            try { const cast = new THREE.Mesh(bx(0.24, 0.3, 0.34), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 })); cast.position.set(0, -0.82, 0.06); a.av.userData.legsG[1].add(cast); const cast2 = new THREE.Mesh(bx(0.2, 0.5, 0.2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 })); cast2.position.set(0, -0.5, 0); a.av.userData.legsG[1].add(cast2); } catch (e) { /* rig changed */ }
            let c0 = null; frame(() => { if (!a.av.visible) return true; if (c0 == null) c0 = T; const k = T - c0, x = -7 + k * 1.9; a.x = x; a.z = 0; a.yaw = Math.PI / 2; a.gy = -0.36; a.mv = 0; a.leg = [-1.4, -1.35]; a.bounce = Math.sin(k * 14) * 0.01; const sw = Math.sin(k * 4.6) * 0.55;
              a.pose({ lx: -0.8 + sw, rx: -0.8 - sw, lz: 0.2, rz: -0.2 }); chair.position.set(x, 0, 0); wheels.forEach(w => { w.rotation.z = -x / 0.4; }); return false; }); },
          tick: () => {} };
      };
      LABEL.hospital = 'wheeling the hospital hall: broken ribs, broken foot, steps in';
      ENV.sfhill = () => {
        const sc = skyBg('#7ab4e8', '#f4ead8', 0xe8e6e0, 0.009); lights(sc, 0xfff2dc, 0x8a8a7a, 0xfff0d0, 2.2);
        const SL = 0.32, gy = x => -SL * x, ang = -Math.atan(SL);
        const hill = M(sc, bx(46, 0.6, 7), 0x7c7c86, 0, 0, 0, { r: 1 }); hill.rotation.z = ang; hill.position.set(-4, gy(-4) - 0.3, 0);
        const wk = M(sc, bx(46, 0.5, 2), 0xcfc7b8, -4, gy(-4) - 0.3, -4.6, { r: 1 }); wk.rotation.z = ang;
        const water = M(sc, bx(160, 0.2, 120), 0x2f78b0, 0, gy(9) - 4.5, -10, { r: 0.3 });
        const pc = [0xf4c8c0, 0xc8e0f0, 0xf6e0a0, 0xd0e8c4, 0xe8c0e8, 0xf4d8b0];
        for (let i = 0; i < 8; i++) { const x = -22 + i * 4.2, g = new THREE.Group(); M(g, bx(3.6, 3.6, 3), pc[i % 6], 0, 1.8, 0); M(g, bx(3.9, 0.3, 3.3), 0xffffff, 0, 3.7, 0); M(g, bx(0.8, 1.2, 0.1), 0x7a4a2a, 0, 0.7, 1.55); M(g, bx(0.8, 0.8, 0.1), 0x9fd8f4, -1.1, 2.2, 1.55); M(g, bx(0.8, 0.8, 0.1), 0x9fd8f4, 1.1, 2.2, 1.55); g.position.set(x, gy(x) + 0.1, -7); sc.add(g); }
        const tcol = 0xd8452a; for (const bxp of [3, 13]) { M(sc, bx(0.9, 16, 0.9), tcol, bxp, gy(9) + 4, -34); M(sc, bx(0.9, 16, 0.9), tcol, bxp + 6, gy(9) + 4, -34); M(sc, bx(7.6, 0.8, 0.8), tcol, bxp + 3, gy(9) + 8, -34); }
        M(sc, bx(60, 0.5, 1), tcol, 12, gy(9) + 1.5, -34);
        const pier = M(sc, bx(5, 0.4, 3.6), 0x9a7048, 11.5, gy(9) - 0.1, 0); pier.rotation.z = 0.35;
        const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff2c0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sun.scale.set(30, 30, 1); sun.position.set(-20, 26, -50); sc.add(sun);
        const bed = new THREE.Group(); sc.add(bed); M(bed, bx(2.3, 0.18, 1.0), 0xc8ced8, 0, 0.55, 0); M(bed, bx(2.1, 0.22, 0.9), 0xf8f8f4, 0, 0.75, 0); M(bed, bx(0.1, 0.7, 1.0), 0xc8ced8, -1.15, 0.9, 0); M(bed, bx(0.1, 0.45, 1.0), 0xc8ced8, 1.15, 0.8, 0);
        for (const sx of [-0.9, 0.9]) for (const sz of [-0.45, 0.45]) M(bed, cyl(0.16, 0.16, 0.1, 10), 0x15171c, sx, 0.16, sz, { rot: [Math.PI / 2, 0, 0] });
        M(bed, cyl(0.025, 0.025, 1.8), 0xc8ced8, -0.8, 1.4, 0.55); M(bed, bx(0.16, 0.28, 0.06), 0xdff4ff, -0.8, 2.2, 0.55);
        return { sc, still: true, color: '#e86a3a', label: 'on a hospital bed, down a San Francisco hill, off the pier',
          cam: a => { const k = Math.max(-9, Math.min(24, a.x)); return { p: V(k * 0.75 + 1.5, a.gy + 3.0, 9.5), l: V(k + 0.5, Math.max(a.gy, gy(9) - 3) + 1.0, 0), fov: 52 }; },
          dress: a => { onHead(a, (h, u) => { const hb = new THREE.Mesh(cyl(0.165, 0.165, 0.07, 14), new THREE.MeshStandardMaterial({ color: 0xffffff })); hb.position.y = 0.08; h.add(hb); const gown = new THREE.Mesh(bx(0.6, 0.62, 0.32), new THREE.MeshStandardMaterial({ color: 0x9fd8e8, roughness: 0.9 })); gown.position.set(0, 0.3, -0.01); u.add(gown); });
            try { const cast = new THREE.Mesh(bx(0.24, 0.5, 0.26), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 })); cast.position.set(0, -0.3, 0); a.av.userData.legsG[1].add(cast); } catch (e) { /* rig changed */ }
            let c0 = null, flying = false, vx = 0, vy = 0, wx = 0, wy = 0, splashed = false, x = -9, yy = gy(-9);
            frame(() => { if (!a.av.visible) return true; if (c0 == null) c0 = T; const dt = 0.016, k = T - c0;
              if (!flying) { x = -9 + 18 * Math.pow(Math.min(1, k / 4.4), 2); yy = gy(x); bed.rotation.z = ang; if (k >= 4.4) { flying = true; vx = 9.0; vy = 3.4; } }
              else if (!splashed) { vy -= 9.8 * dt; x += vx * dt; yy += vy * dt; bed.rotation.z = ang + 0.3 * Math.min(1, (k - 4.4) * 0.8); if (yy < gy(9) - 4.2) { splashed = true; sparks(V(x, gy(9) - 4.2, 0), 70, 0xcfeaff, 6); sfx('boom'); smoke(V(x, gy(9) - 4, 0), 8); } }
              else { yy = gy(9) - 4.2 + Math.sin(T * 3) * 0.1; bed.rotation.z = ang * 0.3 + Math.sin(T * 2) * 0.06; }
              bed.position.set(x, yy, 0); const br = bed.rotation.z; a.x = x + 0.3 * Math.cos(br) + 0.0; a.z = 0; a.yaw = Math.PI / 2; a.mv = 0; a.pitch = -Math.PI / 2 - br; a.gy = yy + 0.16 + 0.3 * Math.sin(br); a.pose({ lx: 0.05, rx: 0.05, lz: 0.25, rz: -0.25 }); a.leg = [0, 0]; a.bounce = 0; return false; }); },
          tick: () => {} };
      };
      LABEL.sfhill = 'on a hospital bed, down a San Francisco hill, off the pier';
      const tspG = (sc, txt, col = '#ffffff', w = 3.4) => { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const g = cv.getContext('2d'); g.fillStyle = 'rgba(20,20,30,0.88)'; g.fillRect(6, 6, 500, 116); g.strokeStyle = col; g.lineWidth = 6; g.strokeRect(6, 6, 500, 116); g.fillStyle = col; g.font = 'bold 50px Georgia,serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 256, 68); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); s.scale.set(w, w / 4, 1); s.visible = false; sc.add(s); return s; };
      const mkCarG = (sc, body, roof) => { const car = new THREE.Group(); M(car, bx(3.4, 0.75, 1.6), body, 0, 0.6, 0); M(car, bx(1.8, 0.65, 1.4), roof, -0.15, 1.22, 0); M(car, bx(1.6, 0.5, 1.44), 0x9fd0f0, -0.15, 1.22, 0, { m: 0.2 }); for (const sx of [-1.05, 1.05]) for (const sz of [-0.8, 0.8]) M(car, cyl(0.34, 0.34, 0.22, 12), 0x111111, sx, 0.34, sz, { rot: [Math.PI / 2, 0, 0] }); sc.add(car); return car; };
      const uniform = (a, shirt, hatCol, extra) => { onHead(a, (h, u) => { const sh = new THREE.Mesh(bx(0.6, 0.64, 0.34), new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.85 })); sh.position.set(0, 0.34, 0); u.add(sh); if (hatCol != null) hat(h, hatCol, 0.18, 0.09); if (extra) extra(h, u); }); };
      ENV.construction = () => {
        const sc = skyBg('#f2a86a', '#ffe6c0', 0xf0cfa0, 0.01); lights(sc, 0xffe2b8, 0x8a6a4a, 0xffd6a0, 2.2); ground(sc, 0xb8946a, 60, 30, -2);
        for (let i = 0; i < 6; i++) { M(sc, bx(0.4, 7, 0.4), 0x9aa0a8, -9 + i * 3.4, 3.5, -5); M(sc, bx(0.4, 7, 0.4), 0x9aa0a8, -9 + i * 3.4, 3.5, -8); } for (let y = 1; y < 7; y += 2.2) { M(sc, bx(17, 0.3, 0.4), 0x7a8088, 0, y, -5); M(sc, bx(17, 0.3, 0.4), 0x7a8088, 0, y, -8); M(sc, bx(17, 0.2, 3), 0xc8b48a, 0, y + 0.05, -6.5); }
        M(sc, bx(0.5, 14, 0.5), 0xe8b82a, 12, 7, -8); M(sc, bx(14, 0.4, 0.4), 0xe8b82a, 6, 13.5, -8); M(sc, bx(0.1, 4, 0.1), 0x333, 0, 11.5, -8);
        for (let i = 0; i < 6; i++) M(sc, cone(0.3, 0.75), 0xff7a1a, -6 + i * 1.3, 0.38, 2.4); M(sc, bx(1.4, 1, 1), 0xb08a5a, -8, 0.5, 1.8); M(sc, cyl(0.7, 0.9, 1.2, 12), 0x8a8f98, 8, 0.6, 1.5); M(sc, bx(2.4, 1.2, 0.1), 0xffd23a, -6.5, 3, -3.2);
        const stair = []; for (let i = 0; i < 10; i++) M(sc, bx(0.52, 0.28 * (i + 1), 1.4), 0xb0b4bc, -2.25 + i * 0.5, 0.14 * (i + 1), 0); M(sc, bx(2.2, 2.8, 1.4), 0xb0b4bc, 3.6, 1.4, 0);
        const sign = tspG(sc, 'SAFETY FIRST', '#ffd23a', 3.2); sign.visible = true; sign.position.set(-6.2, 3.6, -3.1);
        const hAt = x => { if (x < -2.5) return 0; if (x >= 2.5) return 2.8; return (Math.floor((x + 2.5) / 0.5) + 1) * 0.28; };
        return { sc, still: true, color: '#e8742a', label: 'on a job site, up and down the stairs, all day',
          cam: () => ({ p: V(0.4, 2.4, 8.4), l: V(0.4, 1.7, 0), fov: 52 }),
          dress: a => { uniform(a, 0xff7a1a, 0xffd23a, (h, u) => { const st = new THREE.Mesh(bx(0.64, 0.1, 0.36), new THREE.MeshStandardMaterial({ color: 0xe8e8a0 })); st.position.set(0, 0.34, 0); u.add(st); const belt = new THREE.Mesh(bx(0.64, 0.1, 0.36), new THREE.MeshStandardMaterial({ color: 0x5a3a1e })); belt.position.set(0, 0.04, 0); u.add(belt); try { const b = new THREE.Mesh(cyl(0.12, 0.1, 0.22, 10), new THREE.MeshStandardMaterial({ color: 0x8a8f98 })); b.position.set(0, -0.62, 0.06); a.av.userData.armsG[1].add(b); } catch (e) { /* ignore */ } });
            let c0 = null; a.drive = 7; a.mv = 1; frame(() => { if (!a.av.visible) return true; if (c0 == null) c0 = T; const k = (T - c0) % 8.0, p = k / 4.0, up = p < 1, x = up ? -3.4 + 7.6 * p : 4.2 - 7.6 * (p - 1); a.x = x; a.z = 0; a.yaw = up ? Math.PI / 2 : -Math.PI / 2; const h = hAt(x); a.gy += (h + 0.01 - a.gy) * 0.35; a.bounce = 0; a.pose(null); return false; }); },
          tick: (a, dt, t) => { if (Math.random() < 0.05) smoke(V(a.x, a.gy + 0.1, a.z), 1); } };
      };
      LABEL.construction = 'on a job site, up and down the stairs, all day';
      ENV.backyard = () => {
        const sc = skyBg('#5ab0f0', '#e6f6ff', 0xe0f0ff, 0.008); lights(sc, 0xffffff, 0x5a8a3a, 0xfff6dc, 2.4); ground(sc, 0x5eb03c, 60, 40, -2);
        const ring = new THREE.Mesh(new THREE.RingGeometry(2.4, 3.6, 40), new THREE.MeshBasicMaterial({ color: 0x8a6a3a, transparent: true, opacity: 0, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.04, -1); ring.scale.set(1, 0.8, 1); sc.add(ring); ring.scale.set(1, 1, 0.8);
        for (let i = -14; i <= 14; i++) { M(sc, bx(0.45, 2.2, 0.1), 0xe8d8b0, i * 0.9, 1.1, -9); M(sc, bx(0.1, 2.2, 0.45), 0xe8d8b0, -13, 1.1, -9 + (i + 14) * 0.45 * 0.9 + 1); M(sc, bx(0.1, 2.2, 0.45), 0xe8d8b0, 13, 1.1, -9 + (i + 14) * 0.45 * 0.9 + 1); }
        M(sc, bx(9, 4.2, 3), 0xe8c8a0, -2, 2.1, -12); M(sc, cone(6.4, 2.2), 0x8a4a3a, -2, 5.3, -12, { rot: [0, Math.PI / 4, 0] }); M(sc, bx(1.6, 2.4, 0.1), 0x9fd8f4, -2, 1.4, -10.4);
        M(sc, bx(2, 2.2, 1.8), 0xc8b48a, 9, 1.1, -6); M(sc, cone(1.8, 1), 0x7a5a3a, 9, 2.7, -6, { rot: [0, Math.PI / 4, 0] });
        M(sc, cyl(0.5, 0.5, 0.8, 12), 0x2a2a30, -9, 0.4, -4); M(sc, bx(1, 0.1, 0.7), 0x333, -9, 0.85, -4); M(sc, cyl(2.0, 2.0, 0.5, 20), 0x3a9ad8, 8.5, 0.25, 3, { r: 0.3 });
        for (const sx of [-1, 1]) M(sc, bx(0.1, 3, 0.1), 0x8a8f98, 7 + sx * 1.6, 1.5, -2); M(sc, bx(3.4, 0.1, 0.1), 0x8a8f98, 7, 3, -2); M(sc, bx(0.6, 0.1, 0.4), 0xe8452a, 7, 1.2, -2);
        for (let i = 0; i < 4; i++) M(sc, bx(0.5, 0.35, 0.08), [0xe8452a, 0xf6f0e0, 0x3a7ad8, 0xffd23a][i], -10.5 + i * 0.8, 3.3, -1); M(sc, bx(0.05, 0.05, 4), 0x555, -10, 3.5, -1); 
        M(sc, cyl(0.25, 0.3, 3.2), 0x6a4a2a, 5.5, 1.6, -6); M(sc, sph(2.0), 0x3a8a3a, 5.5, 4, -6);
        M(sc, bx(0.8, 0.12, 0.8), 0xf6f0e0, -6, 0.6, 3.5); M(sc, bx(0.8, 0.8, 0.1), 0xf6f0e0, -6, 1, 3.1); for (const s of [-1, 1]) M(sc, bx(0.08, 0.6, 0.08), 0xdddddd, -6 + s * 0.35, 0.3, 3.5);
        const tl = tspG(sc, 'LAP 7... or 8?', '#ffffff', 3.2);
        return { sc, still: true, color: '#d8527a', label: 'doing laps around the backyard, wearing down the grass',
          cam: () => ({ p: V(Math.sin(T * 0.25) * 3, 4.6, 9.2), l: V(0, 0.9, -1), fov: 50 }),
          dress: a => { uniform(a, 0xe86a9a, null, (h, u) => { const vis = new THREE.Mesh(cyl(0.3, 0.3, 0.025, 18), new THREE.MeshStandardMaterial({ color: 0xf2f2f2 })); vis.position.set(0, 0.12, 0.12); h.add(vis); hat(h, 0xf2f2f2, 0.165, 0.11); }); let c0 = null, th = 0, last = null, lapS = 0; a.drive = 9; a.mv = 1;
            frame(() => { if (!a.av.visible) return true; if (c0 == null) { c0 = T; last = T; } const dt = Math.min(0.05, T - last); last = T; th += dt * 1.25; const R = 3.0; a.x = Math.cos(th) * R; a.z = -1 + Math.sin(th) * R * 0.8; a.yaw = Math.atan2(-Math.sin(th) * R, Math.cos(th) * R * 0.8); a.pose({ lx: -0.9 + Math.sin(a.step) * 0.5, rx: -0.9 - Math.sin(a.step) * 0.5, lz: 0.1, rz: -0.1 }); ring.material.opacity = Math.min(0.92, (T - c0) * 0.16); const lp = Math.floor(th / 6.283); if (lp !== lapS) { lapS = lp; } tl.visible = (T - c0) > 4 && (T - c0) < 6.5; tl.position.set(a.x, a.gy + 2.6, a.z); return false; }); },
          tick: (a, dt, t) => { if (Math.random() < 0.35) smoke(V(a.x, 0.1, a.z), 1); } };
      };
      LABEL.backyard = 'doing laps around the backyard, wearing down the grass';
      ENV.mall = () => {
        const sc = skyBg('#e8e4f0', '#f6f2fa', 0xf0ecf6, 0.006); lights(sc, 0xffffff, 0xb8b0c0, 0xffffff, 1.7); ground(sc, 0xe8dcc8, 60, 20, -1);
        for (let i = -12; i < 12; i++) M(sc, bx(1.6, 0.02, 12), i % 2 ? 0xdcd0bc : 0xf0e6d4, i * 1.6, 0.025, -1); M(sc, bx(60, 6, 0.3), 0xf4eee4, 0, 3, -4.5); M(sc, bx(60, 0.3, 14), 0xfafafa, 0, 6.2, -1);
        for (let i = -6; i <= 6; i++) { const s = M(sc, bx(2.2, 0.08, 1.2), 0xdff0ff, i * 4.2, 6.0, -1); s.material = new THREE.MeshBasicMaterial({ color: 0xdff0ff }); }
        const names = ['SHOES', 'SALE', 'CAFE', 'TOYS', 'BOOKS', 'GIFTS', 'PHONES'], cols = [0xf2c8c0, 0xc8e0f0, 0xf6e0a0, 0xd0e8c4, 0xe8c0e8, 0xf4d8b0, 0xc0d8f0];
        for (let i = -3; i <= 3; i++) { const x = i * 4.6; M(sc, bx(4, 3.4, 0.2), cols[i + 3], x, 1.7, -4.2); M(sc, bx(3.2, 2.2, 0.06), 0x9fd0e8, x, 1.4, -4.05, { m: 0.3 }); const sg = tspG(sc, names[i + 3], '#ffffff', 3.0); sg.visible = true; sg.position.set(x, 3.6, -4.0); for (let m = 0; m < 3; m++) M(sc, cyl(0.12, 0.14, 1.2, 8), [0xe84a6a, 0x4a7ae8, 0xffd23a][m], x - 0.8 + m * 0.8, 0.6, -3.7); }
        M(sc, cyl(1.4, 1.5, 0.5, 24), 0xc8c0b8, 0, 0.25, -2.6); M(sc, cyl(1.1, 1.1, 0.4, 24), 0x4aa8e0, 0, 0.45, -2.6, { r: 0.2 }); M(sc, cyl(0.12, 0.12, 1.2, 8), 0xdddddd, 0, 1.0, -2.6);
        for (const px of [-9, 9, -3.2, 5.2]) { M(sc, cyl(0.3, 0.25, 0.5, 10), 0xb06a3a, px, 0.25, -3.2); M(sc, sph(0.7), 0x3a9a4a, px, 1.1, -3.2); }
        for (const bxp of [-5.5, 7]) { M(sc, bx(1.6, 0.1, 0.5), 0x8a6a42, bxp, 0.5, -3); M(sc, bx(1.6, 0.5, 0.08), 0x8a6a42, bxp, 0.8, -3.2); }
        const bagCols = [0xe84a6a, 0x2f7ad8, 0xffd23a, 0x3aa86a];
        return { sc, color: '#e8a02a', label: 'power-walking the mall with the shopping bags',
          dress: a => { uniform(a, 0xffe08a, null, (h, u) => { const cr = new THREE.Mesh(cone(0.16, 0.2), new THREE.MeshStandardMaterial({ color: 0xffd23a, metalness: 0.6, roughness: 0.3 })); cr.position.set(0, 0.26, 0); h.add(cr); const sg = new THREE.Mesh(bx(0.26, 0.05, 0.03), new THREE.MeshStandardMaterial({ color: 0x111111 })); sg.position.set(0, 0.04, 0.14); h.add(sg); });
            try { [0, 1].forEach(i => { const bag = new THREE.Group(); const b = new THREE.Mesh(bx(0.3, 0.36, 0.14), new THREE.MeshStandardMaterial({ color: bagCols[i * 2] })); b.position.y = -0.2; bag.add(b); const b2 = new THREE.Mesh(bx(0.3, 0.3, 0.14), new THREE.MeshStandardMaterial({ color: bagCols[i * 2 + 1] })); b2.position.set(0.0, -0.18, 0.16); bag.add(b2); bag.position.set(0, -0.6, 0.06); a.av.userData.armsG[i].add(bag); }); } catch (e) { /* ignore */ } },
          tick: () => {} };
      };
      LABEL.mall = 'power-walking the mall with the shopping bags';
      ENV.dragged = () => {
        const sc = skyBg('#6ab8f0', '#eaf6ff', 0xdcecf8, 0.01); lights(sc, 0xffffff, 0x5a8a3a, 0xfff6dc, 2.3); ground(sc, 0x66b044, 90, 40, -8); M(sc, bx(90, 0.04, 3.2), 0xd2b27a, 0, 0.03, 0);
        for (let i = 0; i < 12; i++) pine(sc, -26 + i * 4.8 + R(-1, 1), R(-12, -5), R(4, 7), false); for (let i = 0; i < 5; i++) { M(sc, bx(1.6, 0.1, 0.5), 0x8a6a42, -18 + i * 9, 0.5, -2.4); M(sc, bx(1.6, 0.5, 0.08), 0x8a6a42, -18 + i * 9, 0.8, -2.6); }
        const ban = tspG(sc, '10,000 STEPS TODAY', '#ffd23a', 6); ban.visible = true; ban.position.set(0, 4.2, -5); M(sc, bx(0.1, 4, 0.1), 0x555, -3, 2, -5); M(sc, bx(0.1, 4, 0.1), 0x555, 3, 2, -5);
        const am = makeActor('amanda-drag', '#ffc83a', null, -6, 0, 0.01, Math.PI / 2, sc); onHead(am, (h, u) => { const sh = new THREE.Mesh(bx(0.6, 0.64, 0.34), new THREE.MeshStandardMaterial({ color: 0xff4a8a })); sh.position.set(0, 0.34, 0); u.add(sh); const vis = new THREE.Mesh(cyl(0.3, 0.3, 0.025, 18), new THREE.MeshStandardMaterial({ color: 0xff4a8a })); vis.position.set(0, 0.12, 0.12); h.add(vis); const wh = new THREE.Mesh(sph(0.05, 6, 5), new THREE.MeshStandardMaterial({ color: 0xcccccc })); wh.position.set(0.05, -0.12, 0.17); h.add(wh); });
        const t1 = tspG(sc, 'COME ON, BRYAN!', '#ffe08a', 2.6), t2 = tspG(sc, 'my legs... noooo', '#cfe0ff', 2.6);
        let c0 = null;
        return { sc, walks: true, color: '#3a8ad8', label: 'getting dragged out to do his steps by Amanda',
          dress: a => { uniform(a, 0x3a8ad8, null, null); a.pitch = -0.3; a.pose({ lx: -1.5, rx: -0.2, lz: 0.15, rz: -0.15 }); },
          tick: (a, dt, t) => { if (c0 == null) c0 = t; const k = t - c0; am.x = a.x + 1.9; am.z = a.z; am.yaw = Math.PI / 2; am.drive = 8; am.mv = 1; am.pitch = 0.3; am.pose({ lx: -0.5, rx: 1.4, lz: 0.2, rz: -0.2 }); a.pitch = -0.32; a.pose({ lx: -1.5, rx: -0.2, lz: 0.15, rz: -0.15 }); if (Math.random() < 0.5) smoke(V(a.x - 0.2, 0.1, a.z), 1);
            t1.visible = k > 0.8 && k < 3.6; t1.position.set(am.x, am.gy + 2.6, am.z); t2.visible = k > 3.6 && k < 6.6; t2.position.set(a.x, a.gy + 2.5, a.z); } };
      };
      LABEL.dragged = 'getting dragged out to do his steps by Amanda';
      ENV.cop = () => {
        const sc = skyBg('#4a5a78', '#c0c8d8', 0x8a96aa, 0.02); lights(sc, 0xd8e0f0, 0x4a4a5a, 0xdfe6f4, 1.6); ground(sc, 0x6a6a70, 60, 26, -2); M(sc, bx(60, 0.04, 6), 0x3a3a40, 0, 0.03, -3.2); M(sc, bx(60, 0.2, 2.2), 0xaaa8a2, 0, 0.1, 0.4);
        const brick = [0xa8503a, 0x9a4a36, 0xb85c40, 0x8a4a3a]; for (let i = -5; i <= 5; i++) { const x = i * 4.4, g = new THREE.Group(); M(g, bx(4.2, 7 + (i % 3), 3), brick[Math.abs(i) % 4], 0, 3.6, 0); for (let r = 0; r < 3; r++) for (let c = -1; c <= 1; c += 2) M(g, bx(0.8, 1.1, 0.1), 0xf0e2a0, c * 1.1, 1.6 + r * 2.1, 1.55); M(g, bx(0.9, 1.6, 0.1), 0x3a2a1a, 0, 0.9, 1.55); M(g, bx(1.4, 0.2, 0.7), 0xd8d4cc, 0, 1.9, 1.85); g.position.set(x, 0, -9); sc.add(g); }
        const sh = tspG(sc, 'DONUTS', '#ff9ac8', 3); sh.visible = true; sh.position.set(-2, 2.6, -7.4); const sj = tspG(sc, 'GO SOX!', '#ff6a6a', 2.6); sj.visible = true; sj.position.set(6.5, 3.2, -7.4);
        for (let x = -22; x <= 22; x += 8) { M(sc, cyl(0.07, 0.09, 4.6), 0x2a2a30, x, 2.3, -0.8); const lb = M(sc, sph(0.25), 0xffe8a0, x, 4.7, -0.8); lb.material = new THREE.MeshBasicMaterial({ color: 0xffe8a0 }); }
        for (const x of [-5, 3, 11]) { M(sc, cyl(0.35, 0.3, 0.9, 10), 0x4a5a4a, x, 0.55, -0.4); } M(sc, bx(0.7, 1.2, 0.6), 0x2a5ad8, 9, 0.8, -0.2);
        const car = mkCarG(sc, 0xd8302a, 0xb02420); car.position.set(-18, 0, -3.8); car.visible = false; const th = M(car, sph(0.2, 10, 8), 0x1a1a1a, 0.3, 1.45, 0.25); const arm = M(car, bx(0.5, 0.14, 0.14), 0xf2f2f2, 0.5, 1.2, 0.85); for (const sz of [-0.5, 0.5]) { const tl = M(car, bx(0.1, 0.18, 0.3), 0xff3030, -1.72, 0.65, sz); tl.material = new THREE.MeshBasicMaterial({ color: 0xff3030 }); }
        const tRad = tspG(sc, 'Dispatch: all quiet...', '#9fb4ff', 4), tStop = tspG(sc, "STOP! THAT'S AMANDA'S CAR!", '#ffe08a', 4.2), tZ = tspG(sc, 'VROOOM!', '#ffffff', 2.8); let c0 = null, said = [0, 0, 0], sprint = false;
        return { sc, walks: true, color: '#2a4a9a', label: 'on the mean streets of Boston, chasing Amanda\'s stolen car',
          dress: a => { uniform(a, 0x2a4a9a, 0x1a2a5a, (h, u) => { const bd = new THREE.Mesh(bx(0.1, 0.12, 0.04), new THREE.MeshStandardMaterial({ color: 0xffd23a })); bd.position.set(0.12, 0.38, 0.19); u.add(bd); const bl = new THREE.Mesh(bx(0.64, 0.08, 0.36), new THREE.MeshStandardMaterial({ color: 0x111111 })); bl.position.set(0, 0.04, 0); u.add(bl); const bill = new THREE.Mesh(bx(0.26, 0.03, 0.14), new THREE.MeshStandardMaterial({ color: 0x111111 })); bill.position.set(0, 0.1, 0.2); h.add(bill); }); },
          tick: (a, dt, t) => { if (c0 == null) c0 = t; const k = t - c0;
            tRad.visible = k > 0.4 && k < 2.8; tRad.position.set(a.x, a.gy + 2.5, a.z); if (k > 0.5 && !said[0]) { said[0] = 1; say('Jim Post', 'Officer Ronie patrols the mean streets of Boston.'); }
            if (k > 3.0) { car.visible = true; car.position.x = -16 + (k - 3.0) * 11; if (Math.random() < 0.8) smoke(V(car.position.x - 1.8, 0.3, car.position.z), 2); arm.rotation.z = Math.sin(k * 14) * 0.5; tZ.visible = k < 5.4; tZ.position.set(car.position.x, 3.2, car.position.z); }
            if (k > 3.4 && !said[1]) { said[1] = 1; say('Jim Post', "Wait... isn't that Amanda's stolen car?"); sfx('boom'); }
            if (k > 3.8) { tStop.visible = k < 6.4; tStop.position.set(a.x, a.gy + 2.6, a.z); if (!sprint) { sprint = true; a.walk(a.x + 16, 0, 4.4).catch(() => {}); } if (Math.random() < 0.15) sparks(V(a.x, a.gy + 1.6, a.z), 4, 0xffffff, 2); } } };
      };
      LABEL.cop = "on the mean streets of Boston, chasing Amanda's stolen car";
      ENV.datacenter = () => {
        const sc = skyBg('#7ab8e8', '#eef4f8', 0xe0e8ee, 0.011); lights(sc, 0xfff6e8, 0x6a8a5a, 0xfff0d0, 2.2); ground(sc, 0x7ab050, 120, 60, -10); M(sc, bx(120, 0.04, 3.6), 0x5a5a60, 0, 0.03, 0.4); M(sc, bx(120, 0.2, 1.6), 0xc8c4bc, 0, 0.1, 2.9);
        for (let i = -6; i <= 6; i++) { const w = 7 + (Math.abs(i) % 3) * 2, x = i * 9.5, g = new THREE.Group(); M(g, bx(w, 4.6, 6.5), 0xb8bcc4, 0, 2.3, 0); M(g, bx(w + 0.2, 0.4, 6.7), 0x8a909a, 0, 4.8, 0); for (let k = 0; k < 4; k++) { M(g, cyl(0.6, 0.6, 0.2, 14), 0x5a606a, -w / 2 + 1.2 + k * 1.6, 5.1, 1); } M(g, bx(1.2, 2.4, 0.15), 0x5a606a, 0, 1.2, 3.3); for (let k = 0; k < 3; k++) M(g, bx(1.2, 0.8, 1.2), 0x7a808a, w / 2 + 0.8, 0.4, -1 + k * 1.8); g.position.set(x, 0, -12 - (i % 2) * 3); sc.add(g); const fence = M(sc, bx(w + 3, 1.6, 0.05), 0x6a6a70, x, 0.8, -7.4); fence.material.transparent = true; fence.material.opacity = 0.5; }
        for (let i = -3; i <= 3; i++) { const x = i * 17; M(sc, bx(0.3, 14, 0.3), 0x8a909a, x, 7, -6); M(sc, bx(5, 0.25, 0.25), 0x8a909a, x, 13, -6); M(sc, bx(3.4, 0.2, 0.2), 0x8a909a, x, 11, -6); } M(sc, bx(120, 0.03, 0.03), 0x333, 0, 13, -6);
        M(sc, bx(0.1, 20, 0.1), 0xe8b82a, -20, 10, -20); M(sc, bx(14, 0.3, 0.3), 0xe8b82a, -14, 20, -20); M(sc, bx(5, 3.6, 0.2), 0x2a6a4a, 8, 2.2, 2.9); const sg = tspG(sc, 'DATA CENTER ALLEY', '#ffffff', 5); sg.visible = true; sg.position.set(8, 2.4, 3.1); M(sc, bx(0.12, 2, 0.12), 0x555, 6, 1, 2.9); M(sc, bx(0.12, 2, 0.12), 0x555, 10, 1, 2.9);
        const str = new THREE.Group(); M(str, bx(1.3, 0.1, 0.7), 0x2a3a5a, 0, 0.6, 0); M(str, bx(0.1, 0.8, 0.7), 0x2a3a5a, -0.62, 0.95, 0, { rot: [0, 0, 0.3] }); M(str, bx(1.2, 0.5, 0.06), 0xd8e8f4, 0.1, 1.15, 0.36, { rot: [0, 0, 0] }); M(str, cyl(0.04, 0.04, 0.9), 0x888e99, -0.7, 1.3, 0, { rot: [Math.PI / 2, 0, 0] });
        const wh = []; for (const sx of [-0.45, 0.45]) for (const sz of [-0.38, 0.38]) { const w = M(str, new THREE.TorusGeometry(0.22, 0.03, 6, 14), 0x15171c, sx, 0.25, sz); wh.push(w); }
        const kid = (z, shirt, hair) => { M(str, bx(0.3, 0.36, 0.28), shirt, 0.0, 0.85, z); M(str, sph(0.19, 10, 8), 0xf0c8a0, 0.04, 1.2, z); M(str, sph(0.15, 8, 6), hair, 0.03, 1.3, z, { s: [1, 0.6, 1] }); };
        kid(-0.18, 0x4aa8e0, 0x6a4a2a); kid(0.18, 0xf0a0c8, 0xd8b84a); sc.add(str); const tM = tspG(sc, 'Mac', '#9fd8ff', 0.9), tS = tspG(sc, "Jacob's son", '#ffd0e0', 1.5);
        return { sc, walks: true, color: '#c04a8a', label: "pushing Mac and Jacob's son through Loudoun County",
          dress: a => { uniform(a, 0xc04a8a, null, (h, u) => { const vis = new THREE.Mesh(cyl(0.3, 0.3, 0.025, 18), new THREE.MeshStandardMaterial({ color: 0xf2f2f2 })); vis.position.set(0, 0.12, 0.12); h.add(vis); }); a.pose({ lx: -1.15, rx: -1.15, lz: 0.1, rz: -0.1 }); },
          tick: (a, dt, t) => { str.position.set(a.x + 1.0, 0, a.z); wh.forEach(w => { w.rotation.z -= a.mv * dt * 5; }); a.pose({ lx: -1.15, rx: -1.15, lz: 0.1, rz: -0.1 }); tM.visible = tS.visible = true; tM.position.set(a.x + 1.0, 2.0, a.z - 0.25); tS.position.set(a.x + 1.0, 2.5, a.z + 0.25); } };
      };
      LABEL.datacenter = "pushing Mac and Jacob's son through Loudoun County";
      card('Steps', '', 'low'); hideCard();
      const introBeat = async () => { go(skyBg('#101828', '#1c2840', 0x101828, 0.02)); mood(2); hit('riser'); await fadeTo('#000', 0, 0.3);
        await title('Every step counted', 'Freezing mornings. Florida gators. Orders at dawn.', 3.0);
        await jim('Before we hear the cases, a moment for everybody who walked here.', 3.2); hush(); await fadeTo('#000', 1, 0.3); };
      ENV.sorority = () => {
        const sc = skyBg('#2a2050', '#b0609a', 0x4a2a5a, 0.012); lights(sc, 0xffd0f0, 0x4a3a6a, 0xffc8e8, 1.7); ground(sc, 0x4f9a46, 60, 40, -2);
        M(sc, bx(10, 5, 3.4), 0xf2d0d8, -1, 2.5, -10); M(sc, cone(7.4, 2.4), 0x7a3a4a, -1, 6.2, -10, { rot: [0, Math.PI / 4, 0] }); for (let c = -3; c <= 3; c += 2) { M(sc, cyl(0.22, 0.22, 4.2), 0xffffff, -1 + c * 1.1, 2.1, -8.1); } for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const w = M(sc, bx(0.9, 1.1, 0.06), 0xffe9a0, -4 + j * 3, 3.2 + (i % 2) * 0.01, -8.28); w.material = new THREE.MeshBasicMaterial({ color: 0xffe9a0 }); }
        const sg = tspG(sc, 'SORORITY HOUSE', '#ffc8e8', 4.6); sg.visible = true; sg.position.set(-1, 5.2, -7.8);
        for (let i = -9; i <= 9; i++) { const b = M(sc, sph(0.12), [0xff6aa8, 0xffd23a, 0x6ad0ff, 0xb08aff][(i + 9) % 4], i * 1.2, 4.4 - Math.abs(Math.sin(i * 0.9)) * 0.35, -2); b.material = new THREE.MeshBasicMaterial({ color: [0xff6aa8, 0xffd23a, 0x6ad0ff, 0xb08aff][(i + 9) % 4] }); }
        for (const x of [-9, -6, 8, 10]) { M(sc, bx(1.4, 0.08, 0.9), 0xf6f0e0, x, 0.8, 3.6); for (const sx of [-1, 1]) M(sc, bx(0.08, 0.8, 0.08), 0xdddddd, x + sx * 0.6, 0.4, 3.6); for (let k = 0; k < 3; k++) M(sc, cyl(0.1, 0.08, 0.18, 8), 0xd8362a, x - 0.4 + k * 0.4, 0.93, 3.6); }
        for (let i = 0; i < 5; i++) { M(sc, sph(0.34), [0xff6aa8, 0x6ad0ff, 0xffd23a, 0xb08aff, 0x7ee27e][i], -9 + i * 4.6, 2.2 + (i % 2) * 0.6, 1.4); M(sc, bx(0.02, 2, 0.02), 0xeeeeee, -9 + i * 4.6, 1.0, 1.4); }
        const chasers = [], cols = ['#3a7ad8', '#3aa86a', '#e8742a'];
        cols.forEach((c, i) => { const g = makeActor('sor-g' + i, c, null, -3 - i, 0, 0.01, Math.PI / 2, sc); onHead(g, (h, u) => { const sh = new THREE.Mesh(bx(0.6, 0.64, 0.34), new THREE.MeshStandardMaterial({ color: [0x2a52a8, 0x2a8a52, 0xc85a1a][i] })); sh.position.set(0, 0.34, 0); u.add(sh); }); g.drive = 9; g.mv = 1; chasers.push(g); });
        const dog = new THREE.Group(); M(dog, bx(0.9, 0.38, 0.34), 0xc8934a, 0, 0.42, 0); M(dog, bx(0.34, 0.32, 0.3), 0xc8934a, 0.55, 0.6, 0); M(dog, bx(0.2, 0.12, 0.2), 0x4a2a1a, 0.8, 0.56, 0); for (const sx of [-0.3, 0.3]) for (const sz of [-0.12, 0.12]) M(dog, bx(0.1, 0.3, 0.1), 0xa8733a, sx, 0.15, sz); M(dog, bx(0.3, 0.08, 0.08), 0xa8733a, -0.55, 0.62, 0, { r: 0.4 }); sc.add(dog);
        const leash = M(sc, bx(1, 0.03, 0.03), 0xd8362a, 0, 1, 0), t1 = tspG(sc, 'wait up!', '#ffe08a', 1.8), t2 = tspG(sc, 'NOT NOW, DUDES', '#ffc8e8', 3.0), t3 = tspG(sc, 'DOG!!!', '#ffd23a', 2.2);
        return { sc, still: true, color: '#d8527a', label: 'weaving through sorority parties and meetings, young dudes chasing her, and a dog pulling her down',
          cam: () => ({ p: V(Math.sin(T * 0.22) * 2.4, 3.4, 9.6), l: V(0, 1.1, -1), fov: 50 }),
          dress: a => { uniform(a, 0xff7ab8, null, (h, u) => { const bw = new THREE.Mesh(bx(0.5, 0.05, 0.1), new THREE.MeshStandardMaterial({ color: 0xffffff })); bw.position.set(0, 0.2, 0.15); h.add(bw); }); let c0 = null, th = 0, last = null; a.drive = 9; a.mv = 1;
            frame(() => { if (!a.av.visible) return true; if (c0 == null) { c0 = T; last = T; } const dt = Math.min(0.05, T - last); last = T; th += dt * 1.1; const R0 = 3.4, k = (T - c0) % 7.4, yank = k > 5.6 && k < 7.0; a.x = Math.cos(th) * R0; a.z = -1 + Math.sin(th) * R0 * 0.8; a.yaw = Math.atan2(-Math.sin(th) * R0, Math.cos(th) * R0 * 0.8); a.pose({ lx: -0.7 + Math.sin(a.step || 0) * 0.5, rx: -0.2, lz: 0.3, rz: -0.3 });
              if (yank) { a.pitch = 1.25; a.gy = 0.45 + 0.01; a.mv = 0.4; } else { a.pitch += (0 - a.pitch) * 0.2; a.mv = 1; }
              chasers.forEach((g, i) => { const ph = th - 0.7 - i * 0.62; g.x = Math.cos(ph) * (R0 + 0.3 * (i - 1)); g.z = -1 + Math.sin(ph) * (R0 + 0.3 * (i - 1)) * 0.8; g.yaw = Math.atan2(-Math.sin(ph) * R0, Math.cos(ph) * R0 * 0.8); g.pose({ lx: -2.5, rx: -2.5, lz: 0.2, rz: -0.2 }); });
              const dph = th + 0.55, dx = Math.cos(dph) * R0, dz = -1 + Math.sin(dph) * R0 * 0.8; dog.position.set(dx, 0, dz); dog.rotation.y = -(Math.atan2(-Math.sin(dph) * R0, Math.cos(dph) * R0 * 0.8)) + Math.PI / 2 * 0; dog.rotation.y = Math.atan2(Math.cos(dph) * R0 * 0.8, Math.sin(dph) * R0) - Math.PI / 2 + Math.PI; leash.position.set((a.x + dx) / 2, 0.9, (a.z + dz) / 2); leash.scale.x = Math.max(0.2, Math.hypot(a.x - dx, a.z - dz)); leash.rotation.y = -Math.atan2(dz - a.z, dx - a.x);
              t1.visible = k > 1.0 && k < 2.8; t1.position.set(chasers[0].x, 2.6, chasers[0].z); t2.visible = k > 3.2 && k < 5.2; t2.position.set(a.x, a.gy + 2.7, a.z); t3.visible = yank; t3.position.set(a.x, 2.4, a.z); }); },
          tick: () => {} };
      };
      LABEL.sorority = 'weaving through sorority parties, young dudes chasing her, a dog pulling her down';
      ENV.theater = () => {
        const sc = skyBg('#1c1630', '#3a2a50', 0x20162e, 0.02); lights(sc, 0xb8a8e0, 0x3a2a4a, 0xc8b8ff, 1.2); ground(sc, 0x6a1a2a, 60, 14, -1);
        M(sc, bx(60, 7, 0.3), 0x3a2236, 0, 3.5, -4.2); M(sc, bx(60, 0.3, 12), 0x1e1428, 0, 7, -0.5);
        for (let x = -12; x <= 12; x += 6) { M(sc, bx(0.5, 7, 0.6), 0xc8a24a, x, 3.5, -3.8); const l = M(sc, sph(0.3), 0xffe2a0, x + 1.6, 4.4, -3.6); l.material = new THREE.MeshBasicMaterial({ color: 0xffe2a0 }); M(sc, bx(2.4, 3.2, 0.1), [0x8a2a3a, 0x2a4a8a, 0x2a7a5a, 0x7a4a8a][((x + 12) / 6) % 4], x + 3, 2.4, -3.95); }
        M(sc, bx(5, 5, 0.3), 0x7a1a2a, -8.5, 2.6, -3.6); M(sc, bx(5, 5, 0.3), 0x7a1a2a, 8.5, 2.6, -3.6);
        const mq = tspG(sc, 'ORPHEUM', '#ffe08a', 4.2); mq.visible = true; mq.position.set(0, 6, -3.5);
        const ghosts = []; for (let i = 0; i < 4; i++) { const g = new THREE.Group(); const mat = new THREE.MeshBasicMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0.78 }); const top = new THREE.Mesh(sph(0.45, 14, 10), mat); top.position.y = 1.5; g.add(top); const body = new THREE.Mesh(cyl(0.45, 0.62, 1.1, 14), mat); body.position.y = 0.95; g.add(body); for (const s of [-1, 1]) { const e = new THREE.Mesh(sph(0.08), new THREE.MeshBasicMaterial({ color: 0x111111 })); e.position.set(0.34, 1.55, s * 0.16); g.add(e); } const mo = new THREE.Mesh(sph(0.1), new THREE.MeshBasicMaterial({ color: 0x111111 })); mo.scale.set(0.6, 1.2, 0.8); mo.position.set(0.42, 1.28, 0); g.add(mo); sc.add(g); ghosts.push(g); }
        const boo = tspG(sc, 'BOOOO!', '#d8f0ff', 2.4), wh = tspG(sc, 'not on my shift!', '#ffe08a', 2.8);
        let c0 = null;
        return { sc, still: true, color: '#2a4a8a', label: 'security guard at the Orpheum Theater, ghosts chasing her',
          cam: () => ({ p: V(0.4, 2.3, 9.2), l: V(0.4, 1.6, 0), fov: 52 }),
          dress: a => { uniform(a, 0x1f3a7a, 0x16264a, (h, u) => { const badge = new THREE.Mesh(bx(0.12, 0.14, 0.04), new THREE.MeshStandardMaterial({ color: 0xffd23a, metalness: 0.7, roughness: 0.3 })); badge.position.set(0.18, 0.46, 0.18); u.add(badge); }); a.drive = 7; a.mv = 1;
            frame(() => { if (!a.av.visible) return true; if (c0 == null) c0 = T; const k = (T - c0) % 7.2, p = k / 3.6, fw = p < 1, x = fw ? -4.6 + 9.2 * p : 4.6 - 9.2 * (p - 1); a.x = x; a.z = 0; a.yaw = fw ? Math.PI / 2 : -Math.PI / 2; a.gy += (0.01 - a.gy) * 0.4; a.pose({ lx: -0.5 + Math.sin(a.step || 0) * 0.4, rx: -1.2, lz: 0.3, rz: -0.3 });
              ghosts.forEach((g, i) => { const lag = 1.8 + i * 1.15, dir = fw ? -1 : 1; g.position.set(x + dir * lag, 0.15 + Math.abs(Math.sin(T * 2.2 + i)) * 0.35, 0.3 * Math.sin(T * 1.3 + i * 2)); g.rotation.y = fw ? 0 : Math.PI; g.scale.setScalar(1 + Math.sin(T * 3 + i) * 0.06); });
              boo.visible = Math.sin(T * 0.9) > 0.55; boo.position.set(ghosts[0].position.x, 3.0, 0); wh.visible = Math.sin(T * 0.9 + 3) > 0.7; wh.position.set(a.x, a.gy + 2.8, 0); }); },
          tick: () => {} };
      };
      LABEL.theater = 'security guard at the Orpheum Theater, ghosts chasing her';
      const envPick = [...ENVS, ...Object.keys(GEN)].filter(k => k !== 'heist' && k !== 'community' && k !== 'treadmill' && k !== 'kitchen' && k !== 'hospital' && k !== 'sfhill' && !['construction', 'backyard', 'mall', 'dragged', 'cop', 'datacenter', 'sorority', 'theater'].includes(k)).map(k => [rnd(), k]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
      try { if (window.__forceEnv) envPick.unshift(window.__forceEnv); } catch (e) { /* ignore */ }
      let n = 0; const half = Math.floor(order.length / 2), kinds = {};
      order.forEach(p => { const isAm = /amanda/i.test(p.name || ''), isSt = /ste(ph|v)en/i.test(p.name || ''), isJa = /jacob/i.test(p.name || ''), isSx = /sexymemaw/i.test(p.name || ''), isPb = /pballs/i.test(p.name || ''), isKa = /kathy/i.test(p.name || ''), nm = p.name || ''; kinds[p.id] = isAm ? 'heist' : /^brian\b/i.test(nm) ? 'construction' : /goober/i.test(nm) ? 'sorority' : /briana/i.test(nm) ? 'theater' : /^lisa\b/i.test(nm) ? 'backyard' : /real winner|courtney/i.test(nm) ? 'mall' : /bryan/i.test(nm) ? 'dragged' : /ronie/i.test(nm) ? 'cop' : /jillian/i.test(nm) ? 'datacenter' : isSt ? 'community' : isJa ? 'treadmill' : isSx ? 'kitchen' : isPb ? 'hospital' : isKa ? 'sfhill' : envPick[n % envPick.length]; n++; });
      if (vouch) return { ENV, go, kinds, pick: p => kinds[p.id] || envPick[Math.abs(hash(String(p.id))) % envPick.length] };
      const personBeat = async (p, idx) => {
        const kind = kinds[p.id];
        const e = ENV[kind](); go(e.sc);
        const a = makeActor('st-' + p.id, e.color || p.color, p.look, (e.still && !e.walks) ? 0 : -7.5, 0, 0.01, Math.PI / 2, e.sc); e.dress(a);
        const live = { on: true }; const HUNCH = new Set(['cold', 'arctic', 'summit', 'storm', 'desert', 'volcano', 'swamp', 'jungle', 'canyon', 'dock', 'night']);
        const hunch = HUNCH.has(kind); if (hunch) { a.pitch = 0.55; a.pose({ lx: -1.25, rx: -1.35, lz: 0.55, rz: -0.55 }); frame(() => { if (!live.on) return true; a.roll = Math.sin(T * 5.5) * 0.07; a.pitch = 0.5 + Math.sin(T * 3.1) * 0.07; a.bounce = -0.12; }); }
        a.sp = 4.4; const sp = finIds.has(p.id) ? 4.6 : 4.0; if (!e.still || e.walks) a.walk(7.5, 0, sp * (hunch ? 0.36 : 0.46)).catch(() => {});
        frame(() => { if (!live.on) return true; if (e.tick) e.tick(a, 0.016, T); });
        if (e.cam) shot(() => e.cam(a), { cut: true, rate: 7 }); else if (e.still) shot(() => ({ p: V(4.5 + Math.sin(T * 0.5) * 1.5, 1.7, 5.6), l: V(0, 1.4, 0), fov: 46 }), { cut: true, rate: 7 }); else shot(() => ({ p: V(a.x * 0.55, 1.55, 6.2), l: V(a.x, 1.25, 0), fov: 44 }), { cut: true, rate: 7 });
        const have = steps[p.id] > 0;
        const dur = 7.4;
        card(p.name, `${have ? fmt(steps[p.id]) + ' steps' + (D.demoSteps ? ' (demo)' : '') : 'Every single step counted'}  ·  ${LABEL[kind]}${finIds.has(p.id) ? '  ·  Finalist' : ''}`, 'low');
        await fadeTo('#000', 0, 0.35); await cs(dur - 0.35); hideCard();
        if (idx === half && nav.go == null) { await jim('Many steps have got us to this point. Good job. You have all done a great job.', 3.2); hush(); }
        live.on = false; a.av.visible = false; hush(); await fadeTo('#000', 1, 0.3);
      };
      /* the long walk, and the knock-outs */
      const walkBeat = async () => {
        const sc = skyBg('#6fb8ec', '#e2f3ff', 0xd0e6f5, 0.011); lights(sc, 0xfff4d8, 0x4a7a3a, 0xfff0c0, 2.4); go(sc); ground(sc, 0x66a845, 140, 140, -20);
        { const rd = M(sc, bx(7, 0.04, 140), 0xd2b27a, 0, 0.03, -20); for (let i = 0; i < 14; i++) pine(sc, R(10, 30) * (rnd() < 0.5 ? -1 : 1), R(-60, 6), R(3, 6), false); }
        const crowd = all.map(p => [rnd(), p]).sort((x, y) => x[0] - y[0]).map(x => x[1]), fin = fins.filter(f => all.some(p => p.id === f.id)).slice(0, 4), rest = crowd.filter(p => !finIds.has(p.id));
        const acts2 = [], FA = [], RA = [];
        fin.forEach((f, i) => { const a = makeActor('wk-' + f.id, f.color, f.look, (i - (fin.length - 1) / 2) * 2.0, -26, 0.01, 0, sc); a.walk(R(-1, 1), 40, 3.2).catch(() => {}); FA.push(a); acts2.push(a); });
        rest.forEach((p, i) => { const a = makeActor('wk-' + p.id, p.color, p.look, R(-5.5, 5.5), -30 - Math.floor(i / 4) * 2.4, 0.01, 0, sc); a.walk(R(-4, 4), 40, R(2.3, 2.9)).catch(() => {}); a.who = p; RA.push(a); acts2.push(a); });
        const avgZ = () => FA.reduce((s, a) => s + a.z, 0) / Math.max(1, FA.length);
        shot(() => { const z = avgZ(); return { p: V(0, 2.1, z + 11), l: V(0, 2.7, z - 7), fov: 54 }; }, { cut: true, rate: 3 });
        await fadeTo('#000', 0, 0.5);
        await jim('And now, everybody walks together.', 2.6);
        await cs(2.4);
        // ===== knock-outs: every walker who is not a finalist gets torn off the path in a way nobody else gets =====
        const gone = a => { a.av.visible = false; a.av.scale.set(1, 1, 1); a.pitch = 0; a.roll = 0; a.gy = 0.01; };
        const freeze = a => { a.tx = null; a.pend = null; a.mv = 0; };
        const panic = a => a.pose({ lz: -2.7, rz: 2.7 });
        const addM = (grp, g, col, x, y, z, o = {}) => M(grp, g, col, x, y, z, o);
        const rm = (...o) => o.forEach(x => { if (x && x.parent) x.parent.remove(x); });
        const basic = (g, col, op = 1, add = false) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, transparent: op < 1, opacity: op, depthWrite: false, fog: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide })); sc.add(m); return m; };
        const textSprite = (txt, col = '#ffffff', bg = 'rgba(20,20,30,0.85)') => { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const g = cv.getContext('2d'); g.fillStyle = bg; g.beginPath(); g.roundRect ? g.roundRect(6, 6, 500, 116, 40) : g.rect(6, 6, 500, 116); g.fill(); g.fillStyle = col; g.font = 'bold 44px Georgia,serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 256, 66); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); sp.scale.set(3.6, 0.9, 1); sc.add(sp); return sp; };
        const lin = u => u;
        const fling = (a, vx, vy, vz, dur, arc = 0) => { const s0 = { x: a.x, z: a.z }; return tween(dur, u => { a.x = s0.x + vx * u; a.z = s0.z + vz * u; a.gy = 0.01 + vy * u + arc * 4 * u * (1 - u); a.roll = u * 14; a.pitch = u * 9; }, lin); };
        const OUT = [
          ['A sinkhole opens', 'Sinkhole!', async a => { freeze(a); panic(a); const h = basic(new THREE.CircleGeometry(1, 24), 0x0a0805); h.rotation.x = -Math.PI / 2; h.position.set(a.x, 0.05, a.z); sfx('boom'); await tween(0.6, u => h.scale.setScalar(0.1 + u * 1.7), lin); smoke(V(a.x, 0.3, a.z), 14); await tween(1.1, u => { a.gy = 0.01 - u * 2.6; a.roll = Math.sin(u * 20) * 0.2; }, lin); gone(a); await sleep(0.3); rm(h); }],
          ['A little tornado', 'Tornado!', async a => { freeze(a); panic(a); const t = new THREE.Group(); for (let k = 0; k < 7; k++) { const m = basic(new THREE.CylinderGeometry(0.5 + k * 0.28, 0.3 + k * 0.25, 1.1, 12, 1, true), k % 2 ? 0x8c97a6 : 0x6d7685, 0.55); sc.remove(m); m.position.y = 0.55 + k * 1.05; t.add(m); } t.position.set(a.x, 0, a.z); t.scale.setScalar(0.1); sc.add(t); sfx('whoosh'); let on = true; frame(() => { if (!on) return true; t.children.forEach((c, i) => { c.rotation.y = T * (4 + i * 0.5); }); }); await tween(0.7, u => t.scale.setScalar(0.1 + u * 0.9), lin); const th0 = 0; await tween(1.5, u => { const th = T * 9; a.x = t.position.x + Math.cos(th) * (1.4 - u); a.z = t.position.z + Math.sin(th) * (1.4 - u); a.gy = 0.01 + u * u * 9; a.roll = Math.sin(th); a.yaw = th; }, lin); gone(a); on = false; await tween(0.5, u => t.scale.setScalar(1 - u * 0.9), lin); rm(t); }],
          ['An eagle swoops in', 'A giant eagle!', async a => { freeze(a); panic(a); const b = new THREE.Group(); addM(b, bx(0.6, 0.4, 1.4), 0x4a3320, 0, 0, 0); const w1 = addM(b, bx(2.6, 0.08, 0.7), 0x3a2814, -1.5, 0.05, 0), w2 = addM(b, bx(2.6, 0.08, 0.7), 0x3a2814, 1.5, 0.05, 0); addM(b, cone(0.18, 0.4), 0xf0c030, 0, 0, 0.9, { rot: [Math.PI / 2, 0, 0] }); b.position.set(a.x - 6, 12, a.z + 6); sc.add(b); let on = true; frame(() => { if (!on) return true; w1.rotation.z = Math.sin(T * 14) * 0.5; w2.rotation.z = -Math.sin(T * 14) * 0.5; }); sfx('whoosh'); const s0 = b.position.clone(); await tween(0.8, u => { b.position.set(lerp(s0.x, a.x, u), lerp(s0.y, a.gy + 3.1, u), lerp(s0.z, a.z, u)); }, lin); await tween(1.4, u => { b.position.set(a.x + u * 14, a.gy + 3.1 + u * 22, a.z - u * 14); a.x = b.position.x; a.z = b.position.z; a.gy = b.position.y - 3.1; a.roll = Math.sin(u * 30) * 0.3; }, lin); gone(a); on = false; rm(b); }],
          ['A bear swats', 'A bear!', async a => { freeze(a); const bear = new THREE.Group(); addM(bear, bx(1.5, 1.2, 2.2), 0x5a3a22, 0, 0.9, 0); addM(bear, sph(0.55), 0x5a3a22, 0, 1.2, 1.3); bear.position.set(a.x + 9, 0, a.z); bear.rotation.y = -Math.PI / 2; sc.add(bear); sfx('boom'); await tween(0.7, u => { bear.position.x = lerp(a.x + 9, a.x + 1.6, u); bear.position.y = Math.abs(Math.sin(u * 14)) * 0.15; }, lin); sfx('hit'); sparks(V(a.x, 1.3, a.z), 30, 0xffe08a, 4); await fling(a, -16, 3, 4, 1.1, 5); smoke(V(a.x, a.gy + 1, a.z), 10); gone(a); await tween(0.5, u => { bear.position.x += 0.02; }, lin); rm(bear); }],
          ['A gator snaps', 'Gator!', async a => { freeze(a); panic(a); const g = new THREE.Group(); addM(g, bx(0.9, 0.5, 3), 0x56662e, 0, 0.25, 0); const jaw = addM(g, bx(0.8, 0.12, 1.4), 0x4a5a28, 0, 0.45, 1.8); g.position.set(a.x, -0.8, a.z - 1.2); sc.add(g); await tween(0.5, u => { g.position.y = -0.8 + u * 0.8; }, lin); sfx('hit'); await tween(0.3, u => { jaw.rotation.x = -u * 0.6; }, lin); await tween(0.2, u => { jaw.rotation.x = -0.6 + u * 0.6; }, lin); await tween(1.0, u => { g.position.y = -u * 0.7; a.gy = 0.01 - u * 2.2; a.z = g.position.z + 1.2 - u * 0.5; a.pitch = u * 1.2; }, lin); gone(a); rm(g); }],
          ['Struck by lightning', 'Lightning!', async a => { freeze(a); flash('#ffffff', 0.4, 0.9); sfx('boom'); const bolt = basic(new THREE.BoxGeometry(0.18, 40, 0.18), 0xfff6a0, 1, true); bolt.position.set(a.x, 20, a.z); await sleep(0.18); rm(bolt); smoke(V(a.x, 1.5, a.z), 18); sparks(V(a.x, 1.5, a.z), 40, 0xfff6a0, 5); await tween(0.5, u => { a.roll = Math.sin(u * 60) * 0.25; }, lin); a.pose({ lz: -0.3, rz: 0.3 }); await tween(0.6, u => { a.pitch = u * 1.5; a.gy = 0.01 - u * 0.5; }, lin); smoke(V(a.x, 0.4, a.z), 12); gone(a); }],
          ['Quicksand', 'Quicksand!', async a => { freeze(a); const h = basic(new THREE.CircleGeometry(1, 24), 0xb89a5a); h.rotation.x = -Math.PI / 2; h.position.set(a.x, 0.05, a.z); await tween(0.5, u => h.scale.setScalar(0.2 + u * 1.5), lin); await tween(1.9, u => { a.gy = 0.01 - u * 1.9; a.pose({ lz: -2.4 + Math.sin(u * 30) * 0.5, rz: 2.4 - Math.sin(u * 30) * 0.5 }); }, lin); gone(a); await sleep(0.2); rm(h); }],
          ['Their own negative thoughts', 'Their own negative thoughts!', async a => { freeze(a); const cl = new THREE.Group(); for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(sph(0.7 + k * 0.1), new THREE.MeshStandardMaterial({ color: 0x3a3a46, roughness: 1 })); m.position.set(-0.8 + k * 0.55, (k % 2) * 0.3, 0); cl.add(m); } sc.add(cl); const sp = textSprite('I am not good enough', '#ffb0b0'); const lines = ['I am not good enough', 'Everyone is better', 'Why am I even here'], s0 = a.gy; let on = true; frame(() => { if (!on) return true; cl.position.set(a.x, a.gy + 3.2, a.z); sp.position.set(a.x, a.gy + 4.4, a.z); }); a.pose({ lx: 0.1, rx: 0.1 }); for (let i = 0; i < 3; i++) { const tx = lines[i]; const c2 = sp.material.map.image.getContext('2d'); c2.clearRect(0, 0, 512, 128); c2.fillStyle = 'rgba(20,20,30,0.85)'; c2.fillRect(6, 6, 500, 116); c2.fillStyle = '#ffb0b0'; c2.font = 'bold 40px Georgia,serif'; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillText(tx, 256, 66); sp.material.map.needsUpdate = true; await tween(0.55, u => { a.pitch = 0.3 + (i + u) * 0.35; a.gy = s0 - (i + u) * 0.22; }, lin); } await tween(0.7, u => { a.av.scale.setScalar(1 - u * 0.98); cl.scale.setScalar(1 + u * 0.8); }, lin); on = false; gone(a); rm(cl, sp); }],
          ['A meteor', 'A meteor!', async a => { freeze(a); const m = new THREE.Mesh(sph(0.9, 14, 10), new THREE.MeshBasicMaterial({ color: 0xff7a2a, fog: false })); m.position.set(a.x + 16, 26, a.z - 16); sc.add(m); sfx('whoosh'); await tween(0.7, u => { m.position.set(lerp(a.x + 16, a.x + 0.4, u), lerp(26, 0.8, u), lerp(a.z - 16, a.z, u)); smoke(m.position.clone(), 1); }, lin); rm(m); flash('#fff3c0', 0.5, 0.8); sfx('boom'); sparks(V(a.x, 1, a.z), 60, 0xffa040, 6); smoke(V(a.x, 0.5, a.z), 16); await fling(a, 6, 16, -3, 1.2, 0); gone(a); }],
          ['A boulder rolls over', 'Boulder!', async a => { freeze(a); panic(a); const r = new THREE.Mesh(sph(1.5, 12, 9), new THREE.MeshStandardMaterial({ color: 0x8a8d96, roughness: 1 })); r.position.set(a.x - 16, 1.5, a.z); sc.add(r); await tween(1.2, u => { r.position.x = lerp(a.x - 16, a.x, u); r.rotation.z = -u * 18; }, lin); sfx('hit'); a.av.scale.set(1.3, 0.1, 1); a.gy = 0.01; await tween(0.9, u => { r.position.x = a.x + u * 18; r.rotation.z = -18 - u * 18; }, lin); smoke(V(a.x, 0.3, a.z), 10); gone(a); rm(r); }],
          ['A swarm of bees', 'Bees!', async a => { freeze(a); panic(a); const bees = []; for (let i = 0; i < 20; i++) { const b = basic(sph(0.07, 6, 5), i % 2 ? 0xffd020 : 0x222222); bees.push([b, Math.random() * 6.28, 0.5 + Math.random() * 1.2]); } let on = true; frame(() => { if (!on) return true; bees.forEach(([b, ph, r]) => { b.position.set(a.x + Math.cos(T * 9 + ph) * r, a.gy + 1.4 + Math.sin(T * 7 + ph * 2) * r * 0.7, a.z + Math.sin(T * 9 + ph) * r); }); }); a.walk(a.x + 30, a.z + 12, 8.5).catch(() => {}); await sleep(1.7); gone(a); a.tx = null; on = false; bees.forEach(([b]) => rm(b)); }],
          ['Abducted by a UFO', 'A UFO!', async a => { freeze(a); const u0 = new THREE.Group(); addM(u0, cyl(1.8, 1.8, 0.28, 24), 0xaab4c4, 0, 0, 0, { m: 0.6 }); addM(u0, sph(0.8, 14, 8), 0x9ff0ff, 0, 0.2, 0, { s: [1, 0.8, 1] }); u0.position.set(a.x, 12, a.z); sc.add(u0); const beam = basic(new THREE.ConeGeometry(2, 9, 20, 1, true), 0xb8ffb0, 0.3, true); beam.position.set(a.x, 6.8, a.z); sfx('whoosh'); await tween(0.8, u => { u0.position.y = lerp(20, 10.5, u); beam.position.y = u0.position.y - 4.5; beam.scale.setScalar(u); }, lin); await tween(1.5, u => { a.gy = 0.01 + u * 9; a.yaw += 0.2; a.roll = Math.sin(u * 20) * 0.3; panic(a); }, lin); gone(a); await tween(0.6, u => { u0.position.y = 10.5 + u * 30; u0.position.x = a.x + u * 20; beam.visible = false; }, lin); rm(u0, beam); }],
          ['A banana peel', 'A banana peel!', async a => { freeze(a); const p = new THREE.Mesh(bx(0.5, 0.06, 0.8), new THREE.MeshStandardMaterial({ color: 0xffe040 })); p.position.set(a.x, 0.05, a.z + 0.4); sc.add(p); sfx('good'); await tween(0.35, u => { a.pitch = -u * 1.0; a.gy = 0.01 + u * 0.8; }, lin); await fling(a, 4, 14, -14, 1.3, 3); rm(p); gone(a); }],
          ['A freak gust of wind', 'A freak gust!', async a => { freeze(a); sfx('whoosh'); for (let i = 0; i < 14; i++) spawn(V(a.x - 8 + Math.random() * 4, 0.6 + Math.random() * 3, a.z + (Math.random() - 0.5) * 4), { color: 0xffffff, life: 0.9, a: 0.1, b: 0.5, v: V(14, 0, 0), op: 0.5 }); await tween(0.3, u => { a.pitch = -u * 0.7; a.roll = -u * 0.7; }, lin); await fling(a, 26, 6, 2, 1.4, 5); gone(a); }],
          ['A geyser', 'Geyser!', async a => { freeze(a); const gz = basic(new THREE.CylinderGeometry(0.6, 0.9, 1, 14, 1, true), 0x8fd0ff, 0.6); gz.position.set(a.x, 0.5, a.z); sfx('boom'); await tween(0.35, u => { gz.scale.set(1, 1 + u * 9, 1); gz.position.y = 0.5 + u * 4.5; }, lin); await tween(1.3, u => { a.gy = 0.01 + u * 17; a.roll = u * 12; a.pitch = u * 5; gz.scale.y = 10 - u * 8; gz.position.y = gz.scale.y / 2; }, lin); gone(a); rm(gz); }],
          ['The ground splits', 'Earthquake!', async a => { freeze(a); panic(a); const cr = basic(new THREE.PlaneGeometry(0.3, 22), 0x0a0805); cr.rotation.x = -Math.PI / 2; cr.position.set(a.x, 0.06, a.z); sfx('boom'); await tween(0.7, u => { cr.scale.x = 0.3 + u * 7; a.x += Math.sin(T * 60) * 0.02; }, lin); await tween(1.0, u => { a.gy = 0.01 - u * 3; a.roll = u * 1.3; }, lin); gone(a); await sleep(0.2); rm(cr); }],
          ['A giant snowball', 'Snowball!', async a => { freeze(a); const sb = new THREE.Mesh(sph(1.3, 14, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 })); sb.position.set(a.x - 14, 1.3, a.z); sc.add(sb); await tween(1.0, u => { sb.position.x = lerp(a.x - 14, a.x, u); sb.rotation.z = -u * 14; }, lin); gone(a); sfx('hit'); await tween(1.3, u => { sb.position.x = a.x + u * 20; sb.scale.setScalar(1 + u * 0.8); sb.position.y = 1.3 * sb.scale.x; sb.rotation.z = -14 - u * 18; }, lin); rm(sb); }],
          ['Gravity gives up', 'Gravity fails!', async a => { freeze(a); panic(a); await tween(2.2, u => { a.gy = 0.01 + u * u * 40; a.pitch = u * 3; a.roll = Math.sin(u * 9) * 0.6; }, lin); gone(a); }],
          ['Falls fast asleep', 'Burnout nap!', async a => { freeze(a); a.pose(null); const zs = []; await tween(0.7, u => { a.pitch = -u * 1.45; a.gy = 0.01 - u * 0.62; }, lin); for (let i = 0; i < 4; i++) { const z = textSprite('Z z z', '#cfe0ff', 'rgba(0,0,0,0)'); z.scale.set(1.4, 0.35, 1); z.position.set(a.x + 0.4, a.gy + 1.2, a.z); zs.push(z); await tween(0.45, u => { z.position.y = a.gy + 1.2 + u * 1.6; z.position.x = a.x + 0.4 + u * 0.4; z.material.opacity = 1 - u * 0.6; }, lin); } await tween(0.6, u => { a.av.scale.setScalar(1 - u * 0.98); }, lin); gone(a); zs.forEach(rm); }],
          ['Swallowed by fog', 'A fog bank!', async a => { freeze(a); const fg = []; for (let i = 0; i < 6; i++) { const m = basic(sph(1.2 + Math.random(), 10, 8), 0xe8eef4, 0.85); m.position.set(a.x + (Math.random() - 0.5) * 6, 1 + Math.random() * 1.5, a.z + (Math.random() - 0.5) * 3); m.scale.setScalar(0.1); fg.push(m); } await tween(1.0, u => fg.forEach(m => m.scale.setScalar(0.1 + u * 1.6)), lin); gone(a); await tween(0.9, u => fg.forEach(m => { m.position.x += 0.06; m.material.opacity = 0.85 * (1 - u); }), lin); fg.forEach(rm); }],
        ];
        const outs = OUT.map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
        sfx('whoosh');
        await jim('Somewhere on this road, not everyone makes it.', 2.8); hush();
        let cur = null, camMode = 0;
        const camFor = () => { const v = cur; if (!v) { const z = avgZ(); return { p: V(0, 2.1, z + 11), l: V(0, 2.7, z - 7), fov: 54 }; } const m = camMode % 5; const lx = v.x, lz = v.z, ly = Math.max(0.6, v.gy + 1.1);
          if (m === 0) return { p: V(lx + 1.5, 3.2, lz + 7.5), l: V(lx, ly, lz), fov: 48 };
          if (m === 1) return { p: V(lx + 8, 3.6, lz + 1.5), l: V(lx, ly, lz), fov: 50 };
          if (m === 2) return { p: V(lx - 2, 2.6, lz + 5), l: V(lx, ly, lz), fov: 58 };
          if (m === 3) return { p: V(lx + 3, 9, lz + 7), l: V(lx, ly, lz), fov: 52 };
          return { p: V(lx + Math.cos(T * 0.9) * 7, 3.4, lz + Math.sin(T * 0.9) * 7), l: V(lx, ly, lz), fov: 50 }; };
        shot(camFor, { rate: 4 });
        const queue = [...RA];
        for (let i = 0; i < queue.length; i++) {
          if (nav.go != null) break;
          const v = queue[i], [label, line, run] = outs[i % outs.length]; cur = v; camMode = i + 1;
          if (v.who) card(v.who.name, label, 'low'); say('Jim Post', line);
          await cs(0.8);
          try { await run(v); } catch (er) { if (aborted) throw er; v.av.visible = false; }
          hideCard(); cur = null; shot(camFor, { rate: 3 }); await sleep(0.45);
        }
        hush(); hideCard();
        if (nav.go == null) { await sleep(1.0); mood(1); await title('And with that', 'we have our final four', 3.2); await jim("Let's hear them out.", 2.6); }
        await fadeTo('#000', 1, 0.5);
      };
      const mont = fn => { fn.mont = true; return fn; };
      return [mont(introBeat), ...order.map((p, i) => mont(() => personBeat(p, i))), mont(walkBeat)];
    };

    /* ===== 0. before the votes: cases, jury questions, confessionals ===== */
    const prelude = async (parts = { beach: true }) => {
      const fins = D.finalists || [], people = [...fins, ...(D.jurors || [])], per = nm => people.find(p => p.name === nm) || null;
      const shuf = a => a.map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
      const cases = parts.cases ? fins.filter(f => (f.pitch || '').trim()).slice(0, 4) : [];
      // one group per jury question: the question first, then every targeted finalist answers (their own words, or the default)
      const qa = !parts.qa ? [] : shuf((D.questions || []).filter(q => (q.text || '').trim())).slice(0, 12).map(q => {
        const targets = q.toId ? fins.filter(x => x.id === q.toId) : fins, real = (q.answers || []).filter(a => (a.text || '').trim());
        const items = targets.map(t => { const got = real.find(a => a.finalistId === t.id); return { f: t, a: got ? { ...got, name: got.name || t.name } : { finalistId: t.id, name: t.name, filler: true, text: `I choose not to answer ${q.jurorName || 'you'}. I stand by my game and have no words for you.` } }; });
        return { q, items };
      }).filter(g => g.items.length);
      const confs = shuf((D.confessions || []).filter(c => (c.text || '').trim()));
      // confessionals only: everyone in the final gets beach time. Whoever did not write one gets a funny filler and a callout (jury questions are shown elsewhere)
      const beach = []; if (parts.beach) { const seen = new Set(), written = new Map(); (D.confessions || []).forEach(c => { const t = (c.text || '').trim(); if (t && c.name && !written.has(c.name)) written.set(c.name, t); });
        let k = 0; [...people.map(x => x.name), ...written.keys()].forEach(nm => { if (!nm || seen.has(nm)) return; seen.add(nm);
          if (written.has(nm)) beach.push({ name: nm, conf: written.get(nm), text: written.get(nm), dflt: false });
          else { const ln = CONF_FILLER[(Math.abs(hash(nm + (D.seed || ''))) + k * 7) % CONF_FILLER.length]; k++; beach.push({ name: nm, conf: ln, ln, dflt: true }); } });
        const sh = shuf(beach); beach.length = 0; sh.forEach(x => beach.push(x)); }
      if (!cases.length && !qa.length && !beach.length) return;
      const sideV = V(0.8, 0, -0.6), C = V(0.6, 0, 0.8).multiplyScalar(58).addScaledVector(sideV, 10), WP = (dx, y, dz) => V(C.x + dx, y, C.z + dz);
      const props = [], P = o => { add(o); props.push(o); return o; }, acts = [], scr = q('fScr'); let nId = 0;
      const lit = []; curScene.traverse(o => { if (o.isLight) { lit.push([o, o.intensity]); o.intensity = o.intensity * 2.4 + 0.5; } });
      const cam = (px, py, pz, lx, ly, lz, fov = 46, rate = 2.4) => shot(() => ({ p: WP(px, py + Math.sin(T * 1.3) * 0.04, pz + Math.cos(T * 0.9) * 0.05), l: WP(lx, ly, lz), fov }), { cut: true, rate });
      const showScr = (head, body, dur, cls = '') => { scr.className = 'fscr on ' + cls; scr.innerHTML = `<h4>${esc(head)}</h4><div class="sb"><div class="in">${esc(body)}</div></div>`; const sb = scr.querySelector('.sb'), inn = scr.querySelector('.in'); const fit = () => { const over = inn.scrollHeight - sb.clientHeight; inn.style.setProperty('--mv', -(over > 0 ? over + 10 : 0) + 'px'); }; fit(); try { requestAnimationFrame(fit); } catch (e) { /* ignore */ } inn.style.setProperty('--d', Math.max(1, (dur - 1.4) * 0.72) + 's'); scr._drag = { inn, sb, over: () => Math.max(0, inn.scrollHeight - sb.clientHeight + 10), manual: false }; };
      const hideScr = () => { scr.className = 'fscr'; };
      if (!scr._dragWired) { scr._dragWired = true; let y0 = 0, o0 = 0, down = false;
        const cur = () => { try { return new DOMMatrixReadOnly(getComputedStyle(scr._drag.inn).transform).m42; } catch (e) { return 0; } };
        scr.addEventListener('pointerdown', e => { const d = scr._drag; if (!d || d.over() <= 0) return; down = true; y0 = e.clientY; o0 = cur(); d.inn.style.animation = 'none'; d.inn.style.transform = `translateY(${o0}px)`; d.manual = true; try { scr.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } });
        scr.addEventListener('pointermove', e => { if (!down) return; const d = scr._drag; d.inn.style.transform = `translateY(${Math.max(-d.over(), Math.min(0, o0 + (e.clientY - y0)))}px)`; e.preventDefault(); });
        const up = () => { down = false; }; scr.addEventListener('pointerup', up); scr.addEventListener('pointercancel', up);
        scr.addEventListener('wheel', e => { const d = scr._drag; if (!d || d.over() <= 0) return; const c = cur(); d.inn.style.animation = 'none'; d.inn.style.transform = `translateY(${Math.max(-d.over(), Math.min(0, c - e.deltaY))}px)`; d.manual = true; e.preventDefault(); }, { passive: false }); }
      const clip = (t, n = 100000) => { t = String(t || ''); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };   // very long writing is trimmed so the show still ends
      const rd = t => clamp(3.5 + String(t || '').length / 20, 5, 150);   // reading time that fits the length (about 24 letters a second)
      const tallOf = t => (String(t || '').length > 260 ? ' tall' : '');
      const mkp = (p, x, z, gy) => { const a = makeActor('pre' + (nId++), p && p.color || '#ff8a3a', p && p.look || null, C.x + x, C.z + z, gy, 0); acts.push(a); return a; };
      const babble = a => { let on = true; frame(() => { const k = T * 9; a.pose({ lx: -0.5 + Math.sin(k) * 0.55, rx: -0.5 + Math.sin(k + 2) * 0.55, lz: 0.3, rz: -0.3 }); a.yaw = Math.sin(T * 2.3) * 0.22; a.bounce = Math.abs(Math.sin(k)) * 0.04; return !on; }); return () => { on = false; a.pose(null); a.yaw = 0; a.bounce = 0; }; };
      const THROWS = [['tomato', 0xd63a2a, 's', 'A tomato! Somebody threw a tomato.'], ['pie', 0xf6f0e0, 'p', 'Is that a pie? Who brought a pie?'], ['flip-flop', 0x2f8fd0, 'b', 'A flip-flop. Impressive aim.'], ['rubber chicken', 0xf2d04a, 'c', 'A rubber chicken. Of course.'], ['coconut', 0x5a3a1e, 's', 'Another coconut. Why is it always the coconut?']]; let tk = Math.floor(Math.random() * 5);
      const toss = async a => {
        const [, col, kind, line] = THROWS[tk++ % THROWS.length];
        const m = mesh(kind === 'p' ? new THREE.CylinderGeometry(0.28, 0.24, 0.12, 14) : kind === 'b' ? new THREE.BoxGeometry(0.42, 0.1, 0.17) : kind === 'c' ? new THREE.CapsuleGeometry(0.1, 0.42, 4, 8) : new THREE.SphereGeometry(0.17, 12, 10), col, 0, 0, 0, false); m.material = std(col); add(m);
        const from = WP(-14, 2.4, 9), head = V(a.x, a.gy + 2.0, a.z); sfx('whoosh');
        await tween(0.75, u => { m.position.lerpVectors(from, head, u); m.position.y += Math.sin(u * Math.PI) * 1.8; m.rotation.x += 0.35; m.rotation.z += 0.2; }, u => u);
        dropObj(m); sparks(head, 45, col, 4.5); smoke(head, 5); sfx('hit'); say('Jim Post', line);
        await tween(0.7, u => { a.roll = Math.sin(u * Math.PI) * 0.4; a.pitch = Math.sin(u * Math.PI) * 0.18; }, u => u); a.roll = 0; a.pitch = 0;
      };
      // the props: a little stage with a spotlight, and a hollow log and rocks by the water
      P(mesh(new THREE.BoxGeometry(7, 0.5, 4.5), std(0x6b4a2a), C.x - 5, 0.25, C.z, false));
      { const cur = mesh(new THREE.PlaneGeometry(13, 7.5), std(0x2a1020), C.x - 5, 4.2, C.z - 2.6, false); P(cur); }
      { const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 9, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 0.17, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); cone.position.set(C.x - 5, 5, C.z); P(cone);
        const pool = new THREE.Mesh(new THREE.CircleGeometry(2.3, 28), new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); pool.rotation.x = -Math.PI / 2; pool.position.set(C.x - 5, 0.52, C.z); P(pool); }
      const stopFx = () => { hideScr(); };
      const titleBeat = async () => { await title(parts.stage ? 'The Cases Stage' : 'Confessionals', parts.stage ? 'Cases. Questions. Answers.' : 'What they said when nobody was listening', 2.6); mood(1); };
      const onStage = async (p, head, body, dur, throwIt) => {
        const a = mkp(p, -5, 0.2, 0.52); a.av.visible = true; cam(-5, 2.5, 8.4, -5, 3.0, 0, 46); const stop = babble(a); showScr(head, body, dur, tallOf(body));
        await sleep(dur * 0.55); if (throwIt) await toss(a); await sleep(dur * (throwIt ? 0.3 : 0.45)); stop(); hideScr(); a.av.visible = false; await sleep(0.4);
      };
      // the cases and the jury questions are a list of cards the viewer can step through (◀ Prev / Card ▶) as well as watch
      const beats = [];
      cases.forEach((f, i) => beats.push(async () => {
        if (i === 0) await jim(parts.stage ? 'Welcome to the cases stage. First: what each finalist is telling the jury.' : 'Before I read the votes, let us remember how we got here. First: the cases.', 2.4);
        const pt = clip(f.pitch), dur = rd(pt) + 1.5; say('Jim Post', i ? `Next, ${f.name}.` : `${f.name}, the floor is yours.`);
        const a = mkp(f, -5, 0.2, 0.52); a.av.visible = true; cam(-5, 2.5, 8.4, -5, 3.0, 0, 46); const stop = babble(a); showScr(`${f.name} makes the case`, pt, dur, tallOf(pt)); const th = (i % 2 === 0 || Math.random() < 0.4);
        await cs(dur * 0.55); if (th && nav.go == null) await toss(a); await cs(dur * (th ? 0.3 : 0.45)); stop(); hideScr(); a.av.visible = false; }));
      qa.forEach((g, gi) => { const { q, items } = g;
        beats.push(async () => { if (gi === 0) await jim('Then the jury had questions. Some of them were very pointed.', 2.4); const qT = clip(q.text), dq = rd(qT);
          say('Jim Post', `${q.jurorName} asks ${q.toName || 'the finalists'}…`);
          const asker = mkp(per(q.jurorName) || null, -5, 0.2, 0.52); asker.av.visible = true; cam(-5, 2.5, 8.4, -5, 3.0, 0, 46);
          showScr(`${q.jurorName} asks ${q.toName || 'the finalists'}`, qT, dq, 'tall'); await cs(dq); hideScr(); asker.av.visible = false; });
        items.forEach(({ f, a }) => beats.push(async () => { const who = a.name || (f && f.name) || 'Finalist', aT = clip(a.text), da = rd(aT);
          say('Jim Post', a.filler ? `${who} has nothing to say.` : `${who} answers.`);
          const act = mkp(f, -5, 0.2, 0.52); act.av.visible = true; cam(-5, 2.5, 8.4, -5, 3.0, 0, 46);
          const stop = babble(act); showScr(`${who} answers`, aT, da, 'tall'); const th = !a.filler && Math.random() < 0.3;
          await cs(da * 0.55); if (th && nav.go == null) await toss(act); await cs(da * (th ? 0.3 : 0.45)); stop(); hideScr(); act.av.visible = false; })); });
      // jurors who never sent a question still get a moment on stage: a random object, then the bouncer
      if (parts.qa) {
        const asked = new Set((D.questions || []).filter(q => (q.text || '').trim()).map(q => q.jurorName));
        const mute = (D.jurors || []).filter(j => j && j.name && !asked.has(j.name)).slice(0, 6);
        mute.forEach((j, mi) => beats.push(async () => {
          if (mi === 0 && qa.length) await jim('And then there were the jurors who had no question at all.', 2.4);
          else if (mi === 0) await jim('The jury had no questions. Well, one or two of them showed up anyway.', 2.4);
          const txt = 'I\u2019m too good to ask a question but I\u2019m here for a random object to hit me in head.', dq = rd(txt);
          say('Jim Post', `${j.name} has a question…`);
          const a = mkp(j, -5, 0.2, 0.52); a.av.visible = true; cam(-5, 2.5, 8.4, -5, 3.0, 0, 46);
          const stop = babble(a); showScr(`${j.name} asks`, txt, dq, 'tall'); await cs(dq * 0.6); stop(); hideScr();
          if (nav.go == null) await toss(a);
          if (nav.go == null) {
            const b = mkp({ color: '#16161a', look: { build: 'm', skin: 3, hair: 0, hairColor: 0 } }, -9.2, 0.2, 0.52); b.av.visible = true; b.yaw = Math.PI / 2;
            say('Jim Post', `${j.name}, no question, no seat. Security!`);
            await b.walk(C.x - 6.2, C.z + 0.2, 3.2); b.yaw = -Math.PI / 2; let on = true;
            a.pose({ lx: -2.6, rx: -2.6, lz: 0.3, rz: -0.3 }); a.pitch = -0.35;
            frame(() => { a.x = b.x + 0.8; a.z = b.z; a.gy = b.gy; a.yaw = b.yaw; a.bounce = 0; return !on; });
            sfx('whoosh'); await b.walk(C.x - 12.5, C.z + 0.2, 2.4); on = false;
            a.pose(null); a.pitch = 0;
          }
          a.av.visible = false; try { acts.filter(x => x !== a).forEach(x => { x.av.visible = false; }); } catch (e) { /* ignore */ } await cs(0.3); }));
      }
      beats.unshift(titleBeat); if (parts.pre) beats.unshift(...parts.pre);
      nav.on = opts_.only === 'cases';
      for (let bi = 0; bi < beats.length;) { nav.go = null; if (beats[bi].mont) { if (curScene === MAIN) await fadeTo('#000', 1, 0.25); } else if (curScene !== MAIN) { setScene(null); curScene = MAIN; hostMan.visible = false; await fadeTo('#000', 0, 0.4); } await beats[bi](); hideScr(); const g = nav.go; nav.go = null; bi = g == null ? bi + 1 : Math.max(0, Math.min(beats.length, bi + g)); if (g != null) { hush(); await sleep(0.15); } }
      nav.on = false;
      if (beach.length) {
        await jim('And then there is what they said when they thought nobody was listening. Or, in some cases, what they did not say.', 3.4);
        // ten odd places to talk to the camera, each built from simple shapes and torn down afterwards
        let sp = [], kill = () => { sp.splice(0).forEach(dropObj); };
        const Q = o => { add(o); sp.push(o); return o; }, M = (g, col, x, y, z, o = {}) => { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: 0.9, side: o.ds ? THREE.DoubleSide : THREE.FrontSide })); m.position.set(C.x + x, y, C.z + z); if (o.r) m.rotation.set(...o.r); if (o.s) m.scale.set(...o.s); return Q(m); };
        const cyl = (r1, r2, h, seg = 12) => new THREE.CylinderGeometry(r1, r2, h, seg), bxg = (w, h, d) => new THREE.BoxGeometry(w, h, d), sph = (r, w = 14, h = 10, ps = 0, pl = Math.PI * 2, ts = 0, tl = Math.PI) => new THREE.SphereGeometry(r, w, h, ps, pl, ts, tl);
        const sit = (p, x, z, gy) => { const a = mkp(p, x, z, gy); a.leg = [-1.45, -1.45]; return a; };
        const palm = (x, z, h) => { M(cyl(0.3, 0.42, h), 0x7a5a32, x, h / 2, z); for (let k = 0; k < 7; k++) { const an = k / 7 * 6.283; M(new THREE.ConeGeometry(0.4, 3.2, 5), 0x2f7a38, x + Math.cos(an) * 1.2, h + 0.1, z + Math.sin(an) * 1.2, { r: [Math.sin(an) * 1.2, 0, -Math.cos(an) * 1.2] }); } };
        const flame = (x, y, z) => { let on = true; frame(() => { if (Math.random() < 0.8) spawn(V(C.x + x, y, C.z + z), { color: 0xff8a30, add: true, life: 0.5, a: 0.5, b: 0.08, v: V((Math.random() - 0.5) * 0.4, 1.5, (Math.random() - 0.5) * 0.4) }); return !on; }); sp.push({ __stop: () => { on = false; } }); };
        const SPOTS = [
          ['a hollow log', p => { M(cyl(0.75, 0.75, 3.4, 18), 0x5a3a1e, 7, 0.75, 0, { r: [Math.PI / 2, 0, 0], ds: true }); const h = new THREE.Mesh(new THREE.CircleGeometry(0.62, 18), new THREE.MeshBasicMaterial({ color: 0x120a05 })); h.position.set(C.x + 7, 0.75, C.z + 1.71); Q(h);
            [[9.6, -1.6, 1.3], [5.0, -1.2, 0.8], [11.2, 0.2, 0.7]].forEach(([x, z, r]) => M(new THREE.DodecahedronGeometry(r, 0), 0x8a8a86, x, r * 0.55, z, { s: [1, 0.75, 1] })); cam(8.6, 3.1, 4.6, 7, 3.0, 0, 38, 1.2); return sit(p, 7, 0.2, 1.34); }],
          ['a giant coconut', p => { M(sph(1.75, 22, 12, 0, 6.283, 0, 1.5708), 0x5a3a1e, 7, 1.75, 0.2, { r: [Math.PI, 0, 0], ds: true }); M(sph(1.62, 22, 12, 0, 6.283, 0, 1.5708), 0xf4ead5, 7, 1.78, 0.2, { r: [Math.PI, 0, 0], ds: true }); cam(7, 3.1, 6.2, 7, 2.3, 0.2, 40, 1.2); return sit(p, 7, 0.2, 0.5); }],
          ['the top of a palm tree', p => { palm(8.4, -0.6, 7); M(bxg(3.4, 0.3, 0.5), 0x6b4a2a, 7, 5.5, 0); cam(9.5, 5.1, 6.6, 7.2, 6.0, 0, 46, 1.2); return sit(p, 7, 0.1, 5.35); }],
          ['a hammock', p => { [4.8, 9.2].forEach(x => M(cyl(0.13, 0.15, 3.4), 0x6b4a2a, x, 1.7, 0)); M(bxg(4.2, 0.1, 1.3), 0xd96a4a, 7, 1.12, 0.1, { r: [0, 0, 0.0] }); M(bxg(4.4, 0.04, 0.12), 0xf0e0b0, 7, 1.3, -0.7); M(bxg(4.4, 0.04, 0.12), 0xf0e0b0, 7, 1.3, 0.9); cam(7, 2.6, 6.2, 7, 2.2, 0.1, 42, 1.2); return sit(p, 7, 0.1, 1.0); }],
          ['a secret cave', p => { const d = new THREE.Mesh(new THREE.CircleGeometry(2.4, 24), new THREE.MeshBasicMaterial({ color: 0x07050a })); d.position.set(C.x + 7, 2.0, C.z - 1.2); Q(d);
            [[4.4, 1.6, 1.9], [9.6, 1.6, 1.9], [4.6, 3.8, 1.4], [9.4, 3.8, 1.4], [7, 4.4, 1.6]].forEach(([x, y, r]) => M(new THREE.DodecahedronGeometry(r, 0), 0x6f6f6c, x, y, -1.3)); M(sph(0.5, 8, 6), 0x7d7d79, 7, 0.4, 0.4, { s: [1.3, 0.9, 1] });
            [5.2, 8.8].forEach(x => { M(cyl(0.06, 0.08, 2.2), 0x5a3a1e, x, 1.1, 0.4); flame(x, 2.3, 0.4); }); cam(7, 2.4, 5.4, 7, 2.1, 0, 42, 1.2); return sit(p, 7, 0.3, 0.52); }],
          ['a sandcastle throne', p => { const sd = 0xe2c88a; M(bxg(3.2, 0.9, 2.4), sd, 7, 0.45, 0); M(bxg(3.2, 2.6, 0.6), sd, 7, 1.3, -0.9); [-2.2, 2.2].forEach(dx => { M(cyl(0.55, 0.62, 3.4), sd, 7 + dx, 1.7, -0.4); M(new THREE.ConeGeometry(0.75, 0.9, 10), 0xd04a3a, 7 + dx, 3.85, -0.4); });
            for (let k = -3; k <= 3; k++) M(bxg(0.35, 0.35, 0.5), sd, 7 + k * 0.45, 2.75, -0.9); cam(7, 2.7, 6.4, 7, 2.2, 0, 42, 1.2); return sit(p, 7, 0.2, 0.74); }],
          ['a rock pillar', p => { M(cyl(0.9, 1.25, 6.2, 9), 0x7a7a76, 7, 3.1, 0); [[5.6, 0.4, 1.0], [8.5, 0.5, 0.8], [6.4, 0.4, 1.4]].forEach(([x, y, r]) => M(new THREE.DodecahedronGeometry(r, 0), 0x6f6f6c, x, y, 0.8)); cam(9.6, 5.3, 6.4, 7, 6.9, 0, 46, 1.2); return sit(p, 7, 0.1, 6.04); }],
          ['a tiki hut', p => { [[5.2, -0.9], [8.8, -0.9], [5.2, 1.3], [8.8, 1.3]].forEach(([x, z]) => M(cyl(0.12, 0.14, 3.4), 0x6b4a2a, x, 1.7, z)); M(new THREE.ConeGeometry(3.4, 1.5, 8), 0xb0873a, 7, 4.2, 0.2); M(bxg(3.6, 1.0, 0.7), 0x8a5a2a, 7, 0.5, 1.5); M(cyl(0.45, 0.45, 0.9), 0x5a3a1e, 7, 0.45, 0.2);
            [5.0, 9.0].forEach(x => { M(cyl(0.05, 0.07, 2.4), 0x5a3a1e, x, 1.2, 1.9); flame(x, 2.5, 1.9); }); cam(7, 2.6, 6.8, 7, 2.3, 0.3, 44, 1.2); return sit(p, 7, 0.2, 0.74); }],
          ['a shipwreck', p => { M(bxg(5.2, 1.4, 2.4), 0x4a3320, 7, 0.7, -0.2, { r: [0, 0.12, 0] }); M(bxg(5.4, 0.2, 2.6), 0x6b4a2a, 7, 1.45, -0.2, { r: [0, 0.12, 0] }); M(cyl(0.12, 0.14, 5.8), 0x5a3a1e, 5.7, 3.9, -0.4, { r: [0, 0, 0.12] }); M(bxg(2.2, 2.4, 0.05), 0xe8e0c8, 4.9, 4.6, -0.4, { r: [0, 0, 0.12] });
            for (let k = 0; k < 4; k++) M(bxg(0.18, 1.4 + k * 0.2, 0.3), 0x5a3a1e, 9.0 + k * 0.35, 1.8, 0.9 - k * 0.2); M(cyl(0.45, 0.45, 0.9), 0x5a3a1e, 7.4, 1.9, 0.1); cam(8.4, 3.0, 5.8, 7.2, 2.5, 0, 42, 1.2); return sit(p, 7.4, 0.1, 2.2); }],
          ['a giant clam', p => { const sh = 0xe8a0b0; M(sph(2.3, 22, 10, 0, 6.283, 0, 1.5708), sh, 7, 1.1, 0.1, { r: [Math.PI, 0, 0], s: [1, 0.5, 1], ds: true }); M(sph(2.3, 22, 10, 0, 6.283, 0, 1.5708), 0xf3c4cf, 7, 2.9, -1.6, { r: [-0.9, 0, 0], s: [1, 0.5, 1], ds: true });
            const pr = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff })); pr.position.set(C.x + 8.3, 0.8, C.z + 1.2); Q(pr); cam(7, 3.2, 6.6, 7, 2.0, 0, 42, 1.2); return sit(p, 7, 0.1, 0.62); }]
        ];
        nav.step = true; for (let i = 0; i < beach.length; i++) { nav.idx = i; nav.go = null; const c = beach[i], p = per(c.name), [where, build] = SPOTS[i % SPOTS.length]; if (c.dflt) c.text = c.ln.replace(/\{n\}/g, c.name).replace(/\{where\}/g, where); const ct = clip(c.text, 1400), dur = rd(ct) + 1;
          const a = build(p); a.av.visible = true;
          showScr(`Confessional: ${c.name}`, ct, dur, 'low' + tallOf(ct)); const stop = babble(a); say('Jim Post', c.dflt ? `${c.name}, from ${where}. ${c.name} did not submit a confessional, so here is what we found in the editing room.` : (i === 0 ? `${c.name}, in the confessional, from ${where}.` : `${c.name}, from ${where}.`));
          await cs(dur); const gj = nav.go; nav.go = null; stop(); a.leg = null; hideScr(); a.av.visible = false; sp.forEach(o => { if (o.__stop) o.__stop(); }); sp = sp.filter(o => !o.__stop); kill(); await sleep(0.4); if (gj === -1) i = Math.max(-1, i - 2); }
        nav.step = false; nav.go = null;
      }
      hush(); hideScr(); props.splice(0).forEach(dropObj); acts.forEach(x => { x.av.visible = false; x.leg = null; x.pose(null); }); lit.forEach(([o, v]) => { o.intensity = v; });
      shot(() => ({ p: V(7.5, 3.4, -1.2), l: V(1.6, 1.6, 3.0), fov: 58 }), { cut: true, rate: 1.4 });
    };

    /* ===== 1. the scrolls ===== */
    if (at('read') && from === 'read') {
      stageNow = 'read';
      shot(() => ({ p: V(7.5, 3.4, -1.2), l: V(1.6, 1.6, 3.0), fov: 58 }), { cut: true, rate: 1.4 });
      if (opts_.only === 'cases') { mood(1); let pre = []; try { if (opts_.montage !== false) pre = await stepsMontage(); } catch (e) { if (aborted) throw e; console.error(e); setScene(null); curScene = MAIN; } try { await prelude({ cases: true, qa: true, stage: true, pre }); } catch (e) { if (aborted) throw e; }
        // outro: Jim back at camp, telling everyone what to do next
        try {
          { const s0 = q("fScr"); if (s0) s0.className = "fscr"; } hush(); if (curScene !== MAIN) { setScene(null); curScene = MAIN; } hostMan.visible = true; await fadeTo('#000', 1, 0.4);
          const hp = hostMan.position; shot(() => { const dx = -hp.x, dz = -2 - hp.z, dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl; return { p: V(hp.x + ux * 4.6 - uz * 1.2, 2.0, hp.z + uz * 4.6 + ux * 1.2), l: V(hp.x, 1.6, hp.z), fov: 46 }; }, { cut: true, rate: 3 });
          let bob = true; frame(() => { hostMan.position.y = 0.5 + Math.abs(Math.sin(T * 5)) * 0.06; return !bob; });
          await fadeTo('#000', 0, 0.6);
          await jim('That is every case, every question and every answer.', 2.8);
          await jim('Now it is up to you. Head to the voting booth and cast your vote.', 3.4);
          await jim('Need a refresher? Tap any player on the stage and review their case as many times as you like.', 4.2);
          await jim('Good luck, you losers!', 2.8);
          bob = false; hostMan.position.y = 0.5; hush();
          hook('Next: head to the voting booth and vote. Tap a player on the stage to review their case.');
          await sleep(2.2);
        } catch (e) { if (aborted) throw e; }
        hook(''); await fadeTo('#000', 1, 0.8); return 'done'; }
      mood(1); sfx('boom'); await title('The Final Tribal Council', D.name, 2.6);
      let hookIv = 0;
      { // "your moment is coming": everyone who wrote something is named up front, so they stay to see it
        const mo = [...new Set([...(D.finalists || []).map(f => f.name), ...(D.jurors || []).map(j => j.name)])].filter(Boolean).slice(0, 12);
        if (mo.length) { let mi = 0; const nxt = () => hook(`Coming up: ${mo[mi++ % mo.length]}'s confessional`); nxt(); hookIv = setInterval(() => { if (live && !aborted) nxt(); }, 3600); ivs.push(hookIv); }
        else hook('Stay to the end: the million-dollar check is revealed live');
      }
      try { await prelude(); } catch (e) { if (aborted) throw e; }
      clearInterval(hookIv); hook('Stay to the end: the million-dollar check is revealed live in New York');
      await jim('Welcome back. The jury has voted. I will now read the votes.', 3.0);
      { const co = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), std(0x5a3a1e)); add(co); co.position.set(J.x, 10, J.z - 0.02); sfx('whoosh');
        shot(() => ({ p: V(J.x + 3.4, 2.6, J.z - 4.2), l: V(J.x, 2.0, J.z), fov: 50 }), { rate: 2.5 });
        await tween(0.6, u => { co.position.y = lerp(10, 2.25, u * u); }, u => u); sfx('hit'); jimA.hx = 0.7;
        await tween(0.5, u => { co.position.y = 2.25 + Math.sin(u * Math.PI) * 0.7; co.position.x = J.x + u * 0.9; }, u => u);
        await tween(0.35, u => { co.position.y = 2.25 - u * 2.05; }, u => u); sfx('pop');
        say('Jim Post', '…I am fine. It was a coconut. Moving on.'); await sleep(2.6); jimA.hx = 0; dropObj(co); hush(); }
      shot(() => ({ p: V(J.x + 1.0, 2.1, J.z - 1.6), l: V(J.x, 1.7, J.z), fov: 48 }), { rate: 1.6 });
      await sleep(0.6);
      const sc0 = urnG.position.clone().add(V(0, 1.6, 0));
      for (let k = 0; k < R.length; k++) {
        const r = R[k], last = k === R.length - 1;
        if (last) { mood(0); await jim('One vote left. This is the final parchment.', 2.4); sfx('boom'); hit('riser'); }
        const sc = makeScroll(r.finalistName, r.drawing); add(sc); sc.position.copy(sc0); sfx('whoosh');
        jimA.w.rx = -0.9; jimA.w.lx = -0.9;
        const hand = V(J.x, 1.45, J.z - 0.55);
        await tween(0.8, u => { sc.position.lerpVectors(sc0, hand, u); sc.position.y += Math.sin(u * Math.PI) * 0.7; sc.rotation.y = u * 6.283; });
        jimA.pose({ lx: -1.15, rx: -1.15, lz: 0.28, rz: -0.28 });
        sc.userData.roll.visible = true; sfx('pop');
        await tween(0.55, u => { sc.userData.sheet.scale.y = lerp(0.02, 1, u); sc.userData.roll.scale.set(1, lerp(1, 0.4, u), lerp(1, 0.4, u)); });
        say('Jim Post', `${r.finalistName}.`); counts[r.finalistId]++; drawTally(counts, out); sfx('blip');
        shot(() => ({ p: V(J.x + 0.55, 1.95, J.z - 1.25), l: V(J.x, 1.65, J.z - 0.3), fov: 44 }), { rate: 3 });
        await sleep(0.9); ballot(k + 1, R.length, r); sfx('good');
        await sleep(last ? 4.6 : 3.6); unballot(); await sleep(0.3);
        await tween(0.5, u => { sc.position.y = hand.y - u * 0.4; sc.scale.setScalar(1 - u); });
        dropObj(sc); jimA.pose(null);
        if (!last) { shot(() => ({ p: V(J.x + 1.0, 2.1, J.z - 1.6), l: V(J.x, 1.7, J.z), fov: 48 }), { rate: 2 }); await sleep(0.35); }
      }
      hush();
      shot(() => ({ p: V(7.5, 3.4, -1.2), l: V(1.6, 1.6, 3.0), fov: 58 }), { rate: 1.6 });
      await jim('That is all of the votes. Let me tally them up.', 2.4);
      if (!win) { await jim('No votes were cast tonight.', 3.2); return 'end'; }
      if (tie) {
        // a tie: nobody is left out. Every tied finalist wins, and the rest of the show is for all of them.
        hit('impact'); mood(2); sfx('boom');
        const sx0 = seat(wins[0].id), sx1 = seat(wins[wins.length - 1].id), mid = (sx0.x + sx1.x) / 2;
        shot(() => ({ p: V(mid * 0.7, 2.3, 1.6), l: V(mid, 1.5, 5), fov: 56 }), { cut: true, rate: 1.4 });
        await jim(`A tie! ${winNames}. The jury could not split you.`, 3.4);
        await jim(wins.length > 2 ? 'So there is no tie-breaker. All of you win. Every one of you is a Sole Survivor.' : 'So there is no tie-breaker. Both of you win. Each of you is a Sole Survivor.', 3.6);
        for (const x of wins) { const sx = seat(x.id); if (hotTorches[sx.i]) hotTorches[sx.i].g.visible = true; sparks(V(sx.x, 1.8, 5), 30, 0xffe08a, 5); }
        sfx('win'); flash('#fff6d0', 0.5, 0.6); await sleep(0.8);
      }
      hit('impact'); mood(2); await jim('It is time for me to snuff the torches of the rest of the finalists.', 3);
    }

    /* ===== 2. the send-offs ===== */
    if (at('losers') && from !== 'winner' && from !== 'moon' && from !== 'boat' && from !== 'globe' && from !== 'nyc') {
      stageNow = 'losers';
      for (const lo of losers) {
        const s = seat(lo.id), fd = D.finalists.find(f => f.id === lo.id), col = lo.color;
        shot(() => ({ p: V(s.x * 0.8, 2.0, 1.7), l: V(s.x, 1.5, 5), fov: 50 }), { cut: true, rate: 1.8 });
        const votes = total[lo.id] || 0;
        await jim(`${lo.name}, you received ${votes} vote${votes === 1 ? '' : 's'}.`, 1.8);
        // a moment of recognition
        if (s.av) s.av.visible = false; if (hotTorches[s.i]) hotTorches[s.i].g.visible = false;
        const a = makeActor('lose-' + lo.id, col, fd && fd.look, s.x, 5, 0.35, Math.PI); bye[lo.id] = a;
        a.hx = 0.35; sfx('hit');
        await tween(0.35, u => { a.bounce = Math.sin(u * Math.PI) * 0.18; });
        a.pose({ rx: -1.0, rz: -0.7 }); a.hx = -0.25; say(lo.name, '…'); await sleep(0.7);
        // the 360
        sfx('magic'); a.pose({ lz: -0.9, rz: 0.9 }); a.hx = -0.15;
        const y0 = a.yaw; await tween(1.6, u => { a.yaw = y0 + u * Math.PI * 2; a.bounce = Math.sin(u * Math.PI) * 0.1; }, ease);
        a.pose(null); a.hx = 0;
        hush(); await card(lo.name, col, fd && fd.parting ? fd.parting : PARTING[Math.abs(hash(lo.id)) % PARTING.length]);
        // pick up the torch and walk it to Jim
        const tc = a.hold(col); a.pose({ rx: -1.25, rz: -0.05 });
        sfx('blip');
        shot(() => ({ p: V(a.x + 3.4, 2.1, a.z - 2.6), l: V(a.x, 1.4, a.z), fov: 55 }), { rate: 2.4 });
        await a.walk(s.x * 0.5, 3.9, 2.6); await a.walk(L.x, L.z, 2.6);
        await a.turn(Math.PI / 2, 0.5);
        await jimA.turn(-Math.PI / 2, 0.5);
        shot(() => ({ p: V((L.x + J.x) / 2, 1.95, L.z - 3.5), l: V((L.x + J.x) / 2, 1.75, L.z), fov: 46 }), { rate: 2.2 });
        say('Jim Post', `${lo.name}, the tribe has spoken.`); sfx('boom'); await sleep(1.3);
        // the snuffer
        const sn = new THREE.Group(); sn.add(mesh(new THREE.ConeGeometry(0.2, 0.34, 10, 1, true), std(0xd4a63a, { metalness: 0.7, roughness: 0.3 }), 0, 0, 0, false)); sn.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6), std(0x4a3320), 0, 0.5, 0, false)); add(sn);
        const hand0 = jimA.av.localToWorld(V(-0.35, 0.15, 0.2)); sn.position.copy(hand0); sn.rotation.z = Math.PI;
        jimA.w.rx = -2.2; jimA.swingR = false; jimA.w.rz = -0.2;
        const tip = torchTip(tc);
        await tween(0.8, u => { sn.position.lerpVectors(hand0, tip.clone().add(V(0, 0.3, 0)), u); sn.rotation.z = Math.PI - u * 0.2; });
        await tween(0.25, u => { sn.position.y = tip.y + 0.3 - u * 0.5; });
        await snuffTorch(tc); out.add(lo.id); drawTally(counts, out);
        await tween(0.5, u => { sn.position.y = tip.y - 0.2 + u * 0.8; sn.scale.setScalar(1 - u * 0.6); }); dropObj(sn);
        jimA.pose(null); jimA.swingR = true;
        a.hx = 0.5; await sleep(0.9);
        await jim(PARTING_JIM[Math.abs(hash(lo.id + 'j')) % PARTING_JIM.length].replace('{n}', lo.name), 2.2);
        // wave to the jury, and walk off
        await a.turn(Math.PI, 0.7); a.hx = 0; dropObj(tc); a.torch = null; a.pose({ rx: 0, rz: 0 }); a.wave = 1; a.swingR = false; a.swingL = true;
        shot(() => ({ p: V(a.x + 0.6, 1.8, a.z - 3.4), l: V(a.x, 1.5, a.z), fov: 46 }), { rate: 2.4 });
        say(lo.name, 'Thank you, jury.'); sfx('good'); await sleep(1.5);
        a.wave = 0; a.pose(null); hush();
        const side = s.x < 0 ? -1 : 1;
        shot(() => ({ p: V(a.x * 0.5 + 6, 3.0, a.z - 6.5), l: V(a.x, 1.4, a.z), fov: 55 }), { rate: 1.8 });
        await doFate(a, fateOf(lo.id), lo.name); a.av.visible = false;
        await jimA.turn(Math.PI, 0.5);
        shot(() => ({ p: V(7.5, 3.4, -1.2), l: V(1.6, 1.6, 3.0), fov: 58 }), { rate: 1.8 });
        await sleep(0.5);
      }
    }

    /* ===== 3. the winner and the moon ===== */
    if (at('moon') && from !== 'boat' && from !== 'globe' && from !== 'nyc') {
      stageNow = 'winner';
      mood(2);
      const s = { ...seat(win.id) }, fd = D.finalists.find(f => f.id === win.id), col = win.color;
      const S_ = wins.map(x => seat(x.id)), nW = wins.length, wz = i => L.z + offs(i, nW, 1.3);
      s.x = S_.reduce((t, q) => t + q.x, 0) / nW;
      let w, tc, W = [], TC = [];
      const eachW = fn => Promise.all(W.map(fn));
      if (from === 'moon') {
        W = wins.map((x, i) => { const a = makeActor('win-' + x.id, x.color, fdOf(x.id).look, L.x - 0.5, wz(i), 0.01, Math.PI); bye[x.id] = a; return a; });
        TC = W.map((a, i) => a.hold(wins[i].color)); W.forEach(a => a.pose({ rx: -1.25, rz: -0.05 })); w = W[0]; tc = TC[0];
        shot(() => ({ p: V(-5.2, 1.2, 1.2), l: V(L.x - 0.5, 2.5, L.z), fov: 60 }), { cut: true }); await sleep(0.6);
      } else {
      if (from !== 'winner') {
        shot(() => ({ p: V(s.x * 0.8, 2.0, 1.7), l: V(s.x, 1.5, 5), fov: 50 }), { cut: true, rate: 1.6 });
        await jim(tie ? `${winNames}. Your torches are still burning.` : `${win.name}. You are the only torch still burning.`, 2.6);
      } else { shot(() => ({ p: V(s.x * 0.8, 2.0, 1.7), l: V(s.x, 1.5, 5), fov: 50 }), { cut: true }); }
      for (const q of S_) { if (q.av) q.av.visible = false; if (hotTorches[q.i]) hotTorches[q.i].g.visible = false; }
      W = wins.map((x, i) => { const a = makeActor('win-' + x.id, x.color, fdOf(x.id).look, S_[i].x, 5, 0.35, Math.PI); bye[x.id] = a; return a; }); w = W[0];
      W.forEach(a => { a.hx = 0.2; }); await tween(0.4, u => { W.forEach(a => { a.bounce = Math.sin(u * Math.PI) * 0.22; }); }); sfx('win');
      W.forEach(a => { a.cheer = 1; }); await sleep(1.4); W.forEach(a => { a.cheer = 0; });
      const y0 = w.yaw; W.forEach(a => a.pose({ lz: -0.9, rz: 0.9 })); sfx('magic'); await tween(2.0, u => { W.forEach(a => { a.yaw = y0 + u * Math.PI * 2; }); }); W.forEach(a => { a.pose(null); a.hx = 0; }); hush();
      for (const x of wins) await card(x.name, x.color, fdOf(x.id).victory ? fdOf(x.id).victory : VICTORY[Math.abs(hash(x.id)) % VICTORY.length]);
      TC = W.map((a, i) => a.hold(wins[i].color)); tc = TC[0]; W.forEach(a => a.pose({ rx: -1.25, rz: -0.05 })); sfx('blip');
      shot(() => ({ p: V(w.x + 3.4, 2.1, w.z - 2.6), l: V(w.x, 1.4, w.z), fov: 55 }), { rate: 2.4 });
      await eachW((a, i) => a.walk(S_[i].x * 0.4, 3.9, 2.2)); await eachW((a, i) => a.walk(L.x - 0.5, wz(i), 2.2));
      await eachW(a => a.turn(Math.PI, 0.6)); jimA.turn(-Math.PI / 2, 0.5).catch(() => {});
      shot(() => ({ p: V(-5.2, 1.2, 1.2), l: V(L.x - 0.5, 2.5, L.z), fov: 60 }), { rate: 1.6 });
      await jim('Raise your torch. Show the tribe, and the sky, who you are.', 3.0); hush();
      }
      // the torch goes up, the flame goes up with it
      W.forEach(a => a.pose({ rx: -3.0, rz: -0.12 })); sfx('magic'); await sleep(0.7);
      const m = getMoon(), M0 = m.sprite ? m.sprite.position.clone() : MOON0.clone();
      const mkBeams = t => {
        const tip = torchTip(t), dir = M0.clone().sub(tip).normalize(), dist = M0.distanceTo(tip);
        const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 1, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })); add(b1);
        const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 1, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })); add(b2);
        const qn = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir);
        const set = len => { for (const b of [b1, b2]) { b.quaternion.copy(qn); b.scale.set(1, Math.max(0.01, len), 1); b.position.copy(tip).addScaledVector(dir, len / 2); } };
        return { tip, dir, dist, set, drop: () => { dropObj(b1); dropObj(b2); } };
      };
      const BM = TC.map(mkBeams), reach = V(0, 0, 0);
      sfx('whoosh');
      await tween(2.2, u => { BM.forEach((b, i) => { const len = easeIn(u) * b.dist; b.set(len); if (!i) reach.copy(b.tip).addScaledVector(b.dir, len); TC[i].userData.lit = 1 + u * 0.4; }); }, u => u);
      // the moon is struck
      sfx('boom'); flash('#fff6d0', 0.9, 1);
      const moonDepth = m.sprite ? m.sprite.material.depthTest : false;
      const fogD = env.scene.fog ? env.scene.fog.density : 0; if (env.scene.fog) env.scene.fog.density = 0.0035;
      if (m.sprite) { m.sprite.visible = true; m.sprite.material.opacity = 1; m.sprite.material.fog = false; m.sprite.material.depthTest = true; }
      sparks(M0, 60, 0xffe08a, 40);
      BM.forEach((b, i) => { b.set(0.01); b.drop(); TC[i].userData.lit = 1; });
      W.forEach(a => a.pose({ rx: -3.0, rz: -0.12 }));
      const camHome = V(0, 3.2, 4.5);
      shot(() => ({ p: camHome, l: m.sprite ? m.sprite.position.clone().multiplyScalar(0.55).add(V(0, 8, 0)) : V(-60, 60, -150), fov: 62 }), { rate: 3, cut: false });
      hit('impact'); mood(1); say('Jim Post', 'Did that torch just hit the MOON?!'); await sleep(1.4);
      // the fall
      const fallT = 3.4, moonScale = p => 0.08 * p.distanceTo(cine.pos);
      const mg = m.glow, mg0 = mg && mg.position ? mg.position.clone() : null;
      await tween(fallT, u => {
        const p = M0.clone().lerp(SPLASH.clone().add(V(0, 9, 0)), easeIn(u)); p.x += Math.sin(u * 3) * -8;
        m.sprite.position.copy(p); m.sprite.scale.setScalar(moonScale(p)); if (mg && mg.position) mg.position.copy(p);
        if (Math.random() < 0.5) spawn(p, { tex: smokeTex, color: 0xffb060, add: true, life: 1.1, a: moonScale(p) * 0.7, b: moonScale(p) * 1.6, op: 0.7 });
      }, u => u);
      // splash
      sfx('boom'); hit('impact'); mood(0); flash('#bfe3ff', 0.7, 0.55);
      const spl = SPLASH.clone();
      for (let i = 0; i < 70; i++) { const a = Math.random() * 6.283, v = 8 + Math.random() * 20; spawn(spl.clone().add(V(0, 8, 0)), { color: 0xcfeaff, add: true, life: 1.6 + Math.random() * 1.5, a: 4, b: 1, v: V(Math.cos(a) * v * 0.6, 14 + Math.random() * 26, Math.sin(a) * v * 0.6), g: -22, op: 0.8 }); }
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 48), new THREE.MeshBasicMaterial({ color: 0xdff1ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, fog: false, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.copy(spl).add(V(0, 0.2, 0)); add(ring);
      frame(dt => { ring.scale.multiplyScalar(1 + dt * 2.4); ring.material.opacity -= dt * 0.28; if (ring.material.opacity <= 0) { dropObj(ring); return true; } return false; });
      await tween(1.8, u => { const p = SPLASH.clone().add(V(0, lerp(9, 1.5, u), 0)); m.sprite.position.copy(p); m.sprite.scale.setScalar(moonScale(p)); if (mg && mg.position) mg.position.copy(p); }, easeOut);
      say('Jim Post', '…the moon is in the ocean.'); await sleep(1.8);
      // the astronaut rises out of the sea and tows it home
      hit('riser');
      const rocket = new THREE.Group(), wht = std(0xf4f4f4, { roughness: 0.4 }), red = std(0xd9342b);
      rocket.add(mesh(new THREE.CylinderGeometry(1.1, 1.3, 6.2, 14), wht, 0, 3.1, 0, false)); rocket.add(mesh(new THREE.ConeGeometry(1.1, 2.6, 14), red, 0, 7.5, 0, false));
      for (let i = 0; i < 3; i++) { const f = mesh(new THREE.BoxGeometry(0.2, 2.2, 1.6), red, 0, 1.2, 0, false); const hold = new THREE.Group(); hold.rotation.y = i * 2.094; f.position.set(1.5, 1.1, 0); hold.add(f); rocket.add(hold); }
      rocket.add(mesh(new THREE.SphereGeometry(0.62, 12, 10), std(0x9fd8ff, { roughness: 0.1, metalness: 0.4 }), 0, 4.6, 1.0, false)); rocket.add(mesh(new THREE.SphereGeometry(0.34, 10, 8), std(0xffffff), 0, 4.55, 0.92, false));
      const rf = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa040, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); rf.scale.set(6, 10, 1); rf.position.y = -1.6; rocket.add(rf);
      rocket.scale.setScalar(2.6); add(rocket);
      const travel = M0.clone().sub(SPLASH).normalize(), q2 = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), travel);
      rocket.position.copy(SPLASH).add(V(0, -22, 0)); rocket.quaternion.setFromUnitVectors(V(0, 1, 0), V(0, 1, 0));
      const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(), V()]), new THREE.LineBasicMaterial({ color: 0xffe9b0, fog: false })); rope.frustumCulled = false; add(rope);
      shot(() => ({ p: V(-8, 4, 6), l: rocket.position.clone().add(V(0, 8, 0)), fov: 60 }), { rate: 2.2 });
      sfx('whoosh'); say('Astronaut', 'Hold on. I have got this!');
      await tween(2.4, u => { rocket.position.copy(SPLASH).add(V(0, lerp(-22, 18, easeOut(u)), 0)); rocket.rotation.set(0, 0, Math.sin(u * 14) * 0.04); if (Math.random() < 0.8) spawn(rocket.position.clone().add(V(0, -4, 0)), { tex: smokeTex, color: 0xffffff, life: 1.4, a: 6, b: 16, v: V((Math.random() - 0.5) * 6, -4, (Math.random() - 0.5) * 6), op: 0.7 }); }, u => u);
      hush();
      const tow = 24, startP = m.sprite.position.clone();
      const place = e => {
        const mp = startP.clone().lerp(M0, e); dbgInfo = { e, rocket: rocket.position.toArray().map(v => +v.toFixed(0)), moon: mp.toArray().map(v => +v.toFixed(0)), cam: cine.pos.toArray().map(v => +v.toFixed(0)), look: cine.look.toArray().map(v => +v.toFixed(0)), sc: +m.sprite.scale.x.toFixed(1), rs: rocket.scale.x };
        m.sprite.position.copy(mp); m.sprite.scale.setScalar(moonScale(mp)); if (mg && mg.position) mg.position.copy(mp);
        const r = m.sprite.scale.x * 0.5 + tow, rp = mp.clone().addScaledVector(travel, r);
        rocket.position.copy(rp); rocket.quaternion.slerp(q2, 0.2);
        const pa = rope.geometry.attributes.position; const tail = rp.clone().addScaledVector(travel, -3 * 2.6); pa.setXYZ(0, tail.x, tail.y, tail.z); pa.setXYZ(1, mp.x, mp.y, mp.z); pa.needsUpdate = true;
        if (Math.random() < 0.9) spawn(tail, { color: 0xffa040, add: true, life: 0.9, a: 7, b: 1.5, op: 0.9 });
      };
      shot(() => ({ p: V(-6, 6, 8), l: rocket.position.clone().lerp(m.sprite.position, 0.5), fov: 64 }), { rate: 1.5 });
      sfx('win'); await tween(7.5, place, ease);
      m.sprite.position.copy(M0); m.sprite.scale.setScalar(32); if (mg && mg.position && mg0) mg.position.copy(mg0);
      if (env.scene.fog) env.scene.fog.density = fogD; m.sprite.material.depthTest = moonDepth;
      say('Astronaut', 'Moon delivered.'); sfx('good');
      await tween(2.2, u => { rocket.position.addScaledVector(travel, 1.5 + u * 5); rocket.scale.setScalar(2.6 * (1 - u * 0.9)); }, u => u);
      dropObj(rocket); dropObj(rope);
      shot(() => ({ p: V(L.x - 1.6, 1.2, L.z - 3.2), l: V(L.x - 0.5, 2.2, L.z), fov: 55 }), { rate: 1.6 });
      mood(3); hit('impact'); W.forEach(a => { a.cheer = 1; }); sfx('win'); await sleep(1.4); W.forEach(a => { a.cheer = 0; a.pose({ rx: -3.0, rz: -0.12 }); }); hush();
      await jim(tie ? `${winNames}. You are all Sole Survivors!` : `${win.name}. You are the Sole Survivor!`, 3.2);
      shot(() => ({ p: V(7.5, 3.4, -1.2), l: V(1.6, 1.6, 3.0), fov: 58 }), { rate: 1.6 });
      await jim('What a Final Tribal that was!', 3.0);
      await jim('The one million dollars? Revealed live on national television.', 3.2);
      await jim('But first, we have to get to New York City. We have a few things to do.', 3.4);
      bye.winnerTorch = tc;
    }

    /* ===== 4. the boat ===== */
    mood(2);
    const castIds = [...D.cast.map(c => c.id)], jurors = D.jurors;
    let boat, jet, jimSeat, wTorchActor = null, wTorchActors = [];
    let legends = null;
    if (at('boat')) {
      stageNow = 'boat';
      const dirV = V(0.6, 0, 0.8).normalize(), yawB = Math.atan2(dirV.x, dirV.z);
      const crowd = [...D.cast.filter(c => !win || !isWin(c.id)).map(c => ({ ...c })), ...jurors];
      boat = makeBoat(Math.max(4, crowd.length)); add(boat);
      const shore = dirV.clone().multiplyScalar(74); boat.position.set(shore.x, -0.15, shore.z); boat.rotation.y = yawB;
      const bl = boat.userData;
      const boatAv = {}; const PL = plan(D.seed, jurors, D.cast, win && win.id); facts_.victim = PL.victim; facts_.hat = PL.hat;
      crowd.forEach((p, i) => { const sp = bl.seats[i]; if (!sp) return; const av = makeAvatar(p.id + '-b', p.color, p.look, 'player', true); av.position.set(...sp); av.visible = false; boat.add(av); boatAv[p.id] = av; });
      wTorchActors = wins.map((x, i) => { const a = makeActor('win-b' + i, x.color, fdOf(x.id).look, offs(i, wins.length, 1.0), bl.len / 2 + 0.5, 0.0, 0, boat, true); a.av.visible = false; a.gy = 0.55; a.x = offs(i, wins.length, 1.0); a.z = bl.len / 2 + 0.35; a.yaw = 0; a.hold(x.color); a.pose({ rx: -3.0, rz: -0.12 }); return a; });
      wTorchActor = wTorchActors[0];
      jet = makeJetski(); add(jet);
      jimSeat = makeAvatar('jim-jet', '#86a9d2', { build: 'm', skin: 1, hair: 0, hairColor: 5 }); jimSeat.position.set(0, 0.7, -0.35); jet.add(jimSeat);
      const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(), V()]), new THREE.LineBasicMaterial({ color: 0xf0e0b0, fog: false })); rope.frustumCulled = false; add(rope);
      const ropeLen = 11, bow = () => boat.position.clone().addScaledVector(dirV, bl.len / 2 + 2.9);
      jimA.av.visible = false;
      /* ---- a montage of legendary finale moments ---- */
      legends = async () => { const prevCS = curScene; curScene = MAIN; try {
        const C = dirV.clone().multiplyScalar(58).addScaledVector(V(dirV.z, 0, -dirV.x), 10), pal = crowd.map(c => c.color), colr = i => pal[i % pal.length] || '#ff8a3a';
        const lookOf = i => (D.finalists.find(f => f.id === (crowd[i % crowd.length] || {}).id) || {}).look || null;
        const mk = (i, dx, dz, yaw = 0) => { const a = makeActor('gg' + i + '-' + dx + dz, colr(i), lookOf(i), C.x + dx, C.z + dz, 0.01, yaw); return a; };
        const WP = (dx, y, dz) => V(C.x + dx, y, C.z + dz);
        const cam = (px, py, pz, lx, ly, lz, fov = 55) => { if (!tv) shot(() => ({ p: WP(px, py, pz), l: WP(lx, ly, lz), fov }), { cut: true, rate: 2.2 }); else { tv.fn = () => ({ p: WP(px, py, pz), l: WP(lx, ly, lz), fov }); tv.cut = true; if (tv.main) shot(tv.fn, { cut: true, rate: 2.2 }); } };
        const props = [], P = o => { add(o); props.push(o); return o; };
        const clean = a2 => { props.splice(0).forEach(dropObj); (a2 || []).forEach(x => { x.av.visible = false; x.av.scale.set(1, 1, 1); x.pitch = 0; x.roll = 0; x.gy = 0.01; x.bounce = 0; x.cheer = 0; x.pose(null); }); };
        const bx = (w, h, d, col, x, y, z) => P(mesh(new THREE.BoxGeometry(w, h, d), std(col), WP(x, 0, z).x, y, WP(x, 0, z).z, false));
        const flameAt = (pos, col = 0xff8a30, until = () => false) => frame(() => { if (Math.random() < 0.8) spawn(pos().clone(), { color: col, add: true, life: 0.55, a: 0.55, b: 0.08, v: V((Math.random() - 0.5) * 0.4, 1.6, (Math.random() - 0.5) * 0.4) }); return until(); });
        const lamps = [], lit = []; curScene.traverse(o => { if (o.isLight) { lit.push([o, o.intensity]); o.intensity = o.intensity * (tv ? 1.7 : 2.6) + (tv ? 0.3 : 0.6); } });
        await title('Greatest finale moments', 'Jim Post presents', 2.4);
        let n = 0;
        // 1. the fire-making duel
        { const a1 = mk(1, -1.5, 0, Math.PI / 2), a2 = mk(2, 1.5, 0, -Math.PI / 2); bx(0.8, 0.25, 0.5, 0x5a3d22, -0.7, 0.13, 0); bx(0.8, 0.25, 0.5, 0x5a3d22, 0.7, 0.13, 0);
          cam(0, 1.8, -5.5, 0, 0.9, 0, 52); say('Jim Post', 'Final four. Fire-making duel. Burn the rope, take the seat.'); let done = false, fl1 = 0, fl2 = 0;
          flameAt(() => WP(-0.7, 0.5 + fl1 * 0.5, 0), 0xff8a30, () => done); flameAt(() => WP(0.7, 0.4 + fl2 * 0.2, 0), 0xff8a30, () => done);
          a1.pose({ rx: -1.2, lx: -1.0 }); a2.pose({ rx: -1.2, lx: -1.0 });
          await tween(3.0, u => { a1.bounce = Math.abs(Math.sin(u * 60)) * 0.06; a2.bounce = Math.abs(Math.sin(u * 52)) * 0.06; fl1 = u; fl2 = u * 0.3; if (Math.random() < 0.4) sparks(WP(-0.7, 0.4, 0), 2, 0xffe9b0, 2); }, u => u);
          sfx('good'); a1.cheer = 1; a1.pose(null); a1.cheer = 1; a2.pose({ rx: -0.2, rz: -0.2 }); a2.roll = 0.5; say('Jim Post', 'And the rope burns. Fire represents life. Yours is out.'); await sleep(1.6); done = true; clean([a1, a2]); }
        // 2. rock draw
        { const a1 = mk(3, -1.2, 0, Math.PI / 2), a2 = mk(4, 1.2, 0, -Math.PI / 2); cam(0, 1.7, -5, 0, 1.3, 0, 50); say('Jim Post', 'Tie. Rock draw. Black rock goes home.'); sfx('blip');
          const rw = P(mesh(new THREE.SphereGeometry(0.16, 10, 8), std(0xf0f0f0), WP(-1.2, 0, 0).x, 3, WP(-1.2, 0, 0).z, false)), rb = P(mesh(new THREE.SphereGeometry(0.16, 10, 8), std(0x111111), WP(1.2, 0, 0).x, 3, WP(1.2, 0, 0).z, false));
          a1.pose({ rx: -2.6 }); a2.pose({ rx: -2.6 }); await tween(1.2, u => { rw.position.y = rb.position.y = 1.2 + 1.4 * easeOut(u); }, u => u); await sleep(0.6);
          a1.cheer = 1; a1.pose(null); a1.cheer = 1; sfx('win'); a2.pose({ rx: -0.5 }); await tween(0.9, u => { a2.pitch = -u * 1.45; a2.gy = 0.01 + 0.2 * u; }, easeIn); sfx('hit'); smoke(WP(1.2, 0.2, 0), 8); say('Jim Post', 'Ooh. Rough.'); await sleep(1.3); clean([a1, a2]); }
        // 3. rats and snakes speech
        { const a1 = mk(5, 0, 0, 0), a2 = mk(6, 2.6, 1.4, -Math.PI / 2), a3 = mk(7, -2.4, 1.2, Math.PI / 2); bx(1.1, 0.6, 1.1, 0x7a5a34, 0, 0.3, 0); a1.gy = 0.62; cam(1.5, 1.9, -6, 0, 1.3, 0.4, 52);
          const sn = P(new THREE.Group()); for (let i = 0; i < 9; i++) sn.add(mesh(new THREE.SphereGeometry(0.1 - i * 0.004, 8, 6), std(i % 2 ? 0x2d8f3d : 0xc9d83a), -i * 0.15, 0, 0, false)); const rat = P(new THREE.Group()); rat.add(mesh(new THREE.SphereGeometry(0.15, 8, 6), std(0x777777), 0, 0.15, 0, false)); rat.children[0].scale.set(1, 0.8, 1.7); rat.add(mesh(new THREE.CylinderGeometry(0.01, 0.015, 0.4, 5), std(0xd9a3a0), 0, 0.1, -0.35, false)); rat.children[1].rotation.x = Math.PI / 2;
          say('Jim Post', 'The jury speech. Someone is about to say the S-word and the R-word.'); a1.cheer = 1; let ok = true; frame(() => { sn.position.set(WP(0, 0, 0).x + Math.cos(T * 2) * 2.2, 0.12, WP(0, 0, 0).z - 0.8 + Math.sin(T * 2) * 1.4); sn.rotation.y = -T * 2; sn.children.forEach((c2, i) => { c2.position.z = Math.sin(T * 9 - i) * 0.12; }); rat.position.set(WP(0, 0, 0).x + Math.cos(T * 2.7 + 2) * 1.6, 0, WP(0, 0, 0).z - 1 + Math.sin(T * 2.7 + 2) * 1.0); rat.rotation.y = -T * 2.7 + 2; return !ok; });
          await sleep(1.4); say('Juror', 'SNAKES! RATS! A WHOLE ZOO OF YOU!'); sfx('hit'); a2.pitch = 0; a3.cheer = 1; await sleep(1.0); a2.walk(WP(6, 0, 5).x, WP(6, 0, 5).z, 5).catch(() => {}); a3.walk(WP(-6, 0, 5).x, WP(-6, 0, 5).z, 5).catch(() => {}); a2.cheer = a3.cheer = 0; await sleep(1.7); ok = false; clean([a1, a2, a3]); }
        // 4. the eating challenge
        { const a1 = mk(8, 0, 0, Math.PI), tb = bx(1.5, 0.8, 0.9, 0x8a6a40, 0, 0.4, -0.9); cam(2.6, 1.6, -4, 0, 1.0, -0.4, 52); say('Jim Post', 'Reward challenge. Whoever finishes the plate gets… a sandwich.'); a1.pose({ rx: -1.5, lx: -1.5 });
          const bug = P(new THREE.Group()); for (let i = 0; i < 4; i++) bug.add(mesh(new THREE.SphereGeometry(0.15, 8, 6), std(i % 2 ? 0xbfd35a : 0x9bb23a), i * 0.2 - 0.3, 0, 0, false)); bug.position.set(WP(0, 0, 0).x, 0.95, WP(0, 0, -0.9).z);
          await tween(1.8, u => { a1.bounce = Math.abs(Math.sin(u * 40)) * 0.1; a1.pitch = Math.sin(u * 20) * 0.25; bug.scale.setScalar(1 - u * 0.9); bug.rotation.y = u * 20; if (Math.random() < 0.3) spawn(WP(0, 1.5, -0.2), { color: 0x7ad03a, life: 0.9, a: 0.2, b: 0.9, v: V((Math.random() - 0.5), 0.8, (Math.random() - 0.5)), op: 0.7 }); }, u => u);
          say('Jim Post', 'He looks fine. He looks green. He is green.'); sfx('hurt'); smoke(WP(0, 1.6, 0), 14); await tween(1.2, u => { a1.yaw = Math.PI + u * 12; a1.roll = u * 1.5; a1.gy = 0.01 + u * 0.25; }, easeOut); await sleep(0.6); clean([a1]); }
        // 5. the endurance perch
        { const a1 = mk(9, 0, 0, 0); P(mesh(new THREE.CylinderGeometry(0.2, 0.28, 3.2, 10), std(0x8a6a40), WP(0, 0, 0).x, 1.6, WP(0, 0, 0).z, false)); const a2 = mk(10, 2.4, 0.6, -Math.PI / 2); a1.gy = 3.3; cam(5.5, 3.0, -6, 0, 2.5, 0, 55); say('Jim Post', 'Final immunity. Last one standing. Hour nine of a four minute challenge.');
          a1.pose({ lz: -0.9, rz: 0.9 }); await tween(2.6, u => { a1.roll = Math.sin(u * 22) * 0.05 * (1 + u * 6); a2.cheer = 0; if (Math.random() < 0.35) spawn(WP(-3, 3.2, 0), { color: 0xffffff, add: true, life: 0.7, a: 0.1, b: 0.05, v: V(8, 0, 0), op: 0.5 }); }, u => u);
          say('Jim Post', 'And a gust of wind. Of course.'); sfx('whoosh'); await tween(1.1, u => { a1.roll = 0.5 + u * 2.2; a1.pitch = u * 3; a1.gy = Math.max(0.01, 3.3 - 12 * u * u); a1.x = WP(0, 0, 0).x + u * 1.6; }, u => u); sfx('hit'); sparks(WP(1.6, 0.2, 0), 20, 0xe8d3a0, 3); smoke(WP(1.6, 0.2, 0), 8); a2.cheer = 1; await sleep(1.3); clean([a1, a2]); }
        // 6. the medical evacuation
        { const a1 = mk(11, 0, 0, Math.PI), hel = P(new THREE.Group()); addCrutches(a1); a1.pose({ lz: -0.4, rz: 0.4 }); hel.add(mesh(new THREE.SphereGeometry(1.1, 12, 10), std(0xd24a3a), 0, 0, 0, false)); hel.children[0].scale.set(1.4, 0.9, 0.9); hel.add(mesh(new THREE.CylinderGeometry(0.1, 0.2, 2.6, 8), std(0xd24a3a), -2.2, 0.1, 0, false)); hel.children[1].rotation.z = Math.PI / 2; const rot = new THREE.Group(); rot.position.y = 1.0; for (let i = 0; i < 2; i++) { const bl = mesh(new THREE.BoxGeometry(4.6, 0.04, 0.22), std(0x222222), 0, 0, 0, false); bl.rotation.y = i * Math.PI / 2; rot.add(bl); } hel.add(rot);
          const rp = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(), V()]), new THREE.LineBasicMaterial({ color: 0xffffff, fog: false })); rp.frustumCulled = false; P(rp);
          hel.position.copy(WP(-30, 14, 10)); let hl = true; frame(dt => { rot.rotation.y += dt * 40; const pa = rp.geometry.attributes.position, hp = hel.position; pa.setXYZ(0, hp.x, hp.y - 0.4, hp.z); pa.setXYZ(1, a1.x, a1.gy + 1.7, a1.z); pa.needsUpdate = true; return !hl; });
          cam(7, 2.4, -7, 0, 4, 0, 62); say('Jim Post', 'Medical! We have a medevac!'); sfx('whoosh'); await tween(2.2, u => { hel.position.lerpVectors(WP(-30, 14, 10), WP(0, 9, 0), easeOut(u)); }, u => u);
          say('Contestant', 'I am fine! It is just a mosquito bite!'); a1.cheer = 1; await tween(1.8, u => { a1.gy = 0.01 + 6.5 * easeIn(u); hel.position.y = 9 + u * 1.5; a1.roll = Math.sin(u * 10) * 0.1; }, u => u); sfx('good');
          await tween(1.2, u => { hel.position.copy(WP(0, 10.5, 0)).lerp(WP(30, 20, -12), easeIn(u)); a1.gy = 0.01 + 6.5 * 1 + u * 5; a1.x = hel.position.x; a1.z = hel.position.z; }, u => u); hl = false; clean([a1]); dropObj(hel); }
        // 7. loved ones
        { const a1 = mk(12, 0, 0, 0), k1 = mk(13, 6, 0, Math.PI / 2), k2 = mk(14, -6, 1, -Math.PI / 2); k1.av.scale.set(0.6, 0.6, 0.6); k2.av.scale.set(1.12, 1.12, 1.12); cam(0, 1.6, -6.6, 0, 1.2, 0, 56); say('Jim Post', 'Surprise! Loved ones are here.'); a1.cheer = 1; sfx('win'); k1.drive = k2.drive = 14;
          await tween(1.6, u => { k1.x = WP(6 - 5.2 * u, 0, 0).x; k2.x = WP(-6 + 5.2 * u, 0, 0).x; k1.bounce = Math.abs(Math.sin(u * 30)) * 0.1; k2.bounce = Math.abs(Math.sin(u * 26)) * 0.1; }, u => u); k1.drive = k2.drive = 0; sfx('good');
          const hh = () => { if (Math.random() < 0.7) spawn(WP((Math.random() - 0.5) * 3, 2.6, (Math.random() - 0.5) * 1.5), { color: 0xff5a8a, add: true, life: 1.4, a: 0.35, b: 0.2, v: V(0, 1.1, 0) }); };
          await tween(2.4, u => { k1.gy = 0.01 + Math.abs(Math.sin(u * 12)) * 0.5; a1.yaw = u * 18; k2.yaw = Math.PI * 2 + u * 10; hh(); }, u => u); say('Contestant', 'You came all this way?! I am on a beach!'); await sleep(0.9); clean([a1, k1, k2]); }
        // 8. the hidden immunity idol dig
        { const a1 = mk(15, 0, 0, Math.PI), mound = P(mesh(new THREE.SphereGeometry(0.7, 10, 6), std(0x6b4a2a), WP(0, 0, 0).x, 0.05, WP(0, 0, -1.2).z, false)); mound.scale.set(1.2, 0.35, 1); cam(2.5, 1.7, -5, 0, 0.8, -0.6, 54); say('Jim Post', 'A hidden immunity idol! Someone found a clue!'); a1.pose({ rx: -0.7, lx: -0.7 }); a1.z = WP(0, 0, -0.4).z;
          await tween(2.0, u => { a1.pitch = 0.5 + Math.abs(Math.sin(u * 30)) * 0.4; if (Math.random() < 0.5) spawn(WP((Math.random() - 0.5) * 0.8, 0.4, -1), { color: 0x8a6a40, life: 0.6, a: 0.12, b: 0.08, v: V((Math.random() - 0.5) * 2, 3, (Math.random() - 0.5)), g: -9 }); }, u => u);
          a1.pitch = 0; const idol = P(mesh(new THREE.ConeGeometry(0.16, 0.5, 8), new THREE.MeshStandardMaterial({ color: 0xffd24a, emissive: 0xffa000, emissiveIntensity: 0.8, metalness: 0.9, roughness: 0.2 }), WP(0, 0, 0).x, 0.3, WP(0, 0, -1.2).z, false)); sfx('magic'); sparks(WP(0, 0.5, -1.2), 40, 0xffd24a, 3); a1.cheer = 1;
          await tween(1.2, u => { idol.position.y = 0.3 + u * 1.5; idol.rotation.y = u * 14; }, easeOut);
          const sg = P(new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.5), signMat('FAKE', '#b00020', '#ffffff', 256, 90, 60))); sg.position.copy(WP(0, 2.5, -1.2)); sfx('hurt'); say('Jim Post', 'It is a painted rock. It has always been a painted rock.'); sparks(idol.position, 18, 0x999999, 2); await sleep(2.0); clean([a1]); }
        // 9. the bitter juror
        { const a1 = mk(16, 0, 0, Math.PI), a2 = mk(17, 0, 4.2, 0); bx(0.8, 1.1, 0.5, 0x6b4a2a, 0, 0.55, -0.6); cam(4.5, 1.9, -1.5, 0, 1.4, 2, 54); say('Jim Post', 'Jury questions. This one has been saving it up since day four.'); a1.cheer = 1; await tween(1.8, u => { a1.bounce = Math.abs(Math.sin(u * 30)) * 0.12; }, u => u);
          say('Juror', 'YOU BETRAYED ME! AND YOU ATE MY GRANOLA!'); sfx('hit'); const shoe = P(mesh(new THREE.BoxGeometry(0.28, 0.14, 0.12), std(0x3a2a1a), WP(0, 0, 0).x, 1.8, WP(0, 0, -0.2).z, false)); a1.cheer = 0; a1.pose({ rx: -2.6 });
          await tween(0.9, u => { shoe.position.lerpVectors(WP(0, 1.8, -0.2), WP(0, 1.7, 4.0), u); shoe.position.y += Math.sin(u * Math.PI) * 1.2; shoe.rotation.z = u * 30; }, u => u); sfx('hurt'); sparks(WP(0, 1.7, 4.0), 12, 0xffffff, 3);
          await tween(1.0, u => { a2.pitch = -u * 1.4; a2.gy = 0.01 + 0.15 * u; a2.z = WP(0, 0, 4.2).z + u * 1.2; }, easeOut); await sleep(0.9); clean([a1, a2]); }
        // 10. the puzzle that fights back
        { const a1 = mk(18, 0, 0, Math.PI); const tb = bx(2.0, 0.7, 1.2, 0x8a6a40, 0, 0.35, -1.0); cam(-3.6, 1.8, -4.2, 0, 0.9, -0.5, 52); say('Jim Post', 'Final challenge. Sixty minutes. You have placed one piece. It is upside down.');
          const pcs = []; for (let i = 0; i < 12; i++) pcs.push(P(mesh(new THREE.BoxGeometry(0.22, 0.04, 0.22), std([0xff4d6d, 0x4dd2ff, 0xffe14d, 0x7dff6b][i % 4]), WP(-0.7 + (i % 6) * 0.28, 0, 0).x, 0.74, WP(0, 0, -1.2 + Math.floor(i / 6) * 0.3).z, false))); a1.pose({ rx: -1.3, lx: -1.3 });
          await tween(1.8, u => { a1.pitch = Math.sin(u * 18) * 0.15; }, u => u); sfx('whoosh'); say('Jim Post', 'Aaand there goes the wind.');
          const vs = pcs.map(() => V((Math.random() - 0.3) * 7, 3 + Math.random() * 5, (Math.random() - 0.5) * 6)); await tween(1.6, u => { pcs.forEach((p3, i) => { p3.position.x += vs[i].x * 0.016; p3.position.z += vs[i].z * 0.016; p3.position.y = Math.max(0.1, 0.74 + vs[i].y * u - 9 * u * u); p3.rotation.set(u * 12 + i, u * 9, 0); }); }, u => u);
          a1.pose(null); a1.pitch = 0; a1.roll = 0; sfx('hurt'); await tween(0.5, u => { a1.roll = -u * 0.5; }, u => u); await sleep(0.8); clean([a1]); }
        // 11. back from Extinction
        { const a1 = mk(19, 0, 0, Math.PI); a1.gy = -2.4; const pit = P(mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.04, 20), std(0x000000), WP(0, 0, 0).x, 0.03, WP(0, 0, 0).z, false)); cam(3, 1.6, -5, 0, 1.2, 0, 54); say('Jim Post', 'Wait. Someone is coming back from Extinction.'); sfx('boom'); flash('#ffffff', 0.35, 0.3);
          a1.pose({ lz: -1.5, rz: 1.5 }); a1.av.visible = true; await tween(2.4, u => { a1.gy = -2.4 + 2.41 * easeOut(u); if (Math.random() < 0.5) spawn(WP((Math.random() - 0.5) * 1.5, 0.2, (Math.random() - 0.5) * 1.5), { color: 0x8a6a40, life: 0.7, a: 0.15, b: 0.1, v: V(0, 3, 0), g: -8 }); }, u => u);
          sfx('win'); a1.cheer = 1; smoke(WP(0, 0.4, 0), 14); sparks(WP(0, 1.4, 0), 30, 0xffe9b0, 4); say('Returnee', 'Did I miss anything?'); await sleep(1.8); clean([a1]); }
        // 12. the foot race and the step challenge
        { const lanes = [-2.0, -1.0, 0, 1.0, 2.0], rs = lanes.map((lx, i) => mk(20 + i, lx, 12, Math.PI)); const kk = [1.0, 1.22, 1.08, 0.94, 0.9];
          [[6.6, 0.3], [5.4, 0.6], [4.2, 0.9]].forEach(([dz, h]) => bx(6.4, h, 1.2, [0xd9a441, 0xe0b04e, 0xe8bd5c][Math.round(h * 3.3) - 1], 0, h / 2, dz));
          const sg = P(new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.1), signMat('STEP CHALLENGE', '#1d6fb4', '#ffffff', 512, 120, 62))); sg.position.copy(WP(0, 3.4, 13.2)); sg.rotation.y = Math.PI;
          const rib = bx(6.4, 0.06, 0.05, 0xe03030, 0, 1.0, -2.0); bx(0.1, 1.1, 0.1, 0xffffff, -3.3, 0.55, -2.0); bx(0.1, 1.1, 0.1, 0xffffff, 3.3, 0.55, -2.0);
          cam(0.6, 2.3, -8.4, 0, 1.2, 2.5, 60); say('Jim Post', 'Foot race and step challenge! Sprint, climb the steps, and cross the line!'); sfx('blip'); await sleep(1.2);
          const hOf = dz => dz < 7.2 && dz > 6.0 ? 0.3 : dz <= 6.0 && dz > 4.8 ? 0.6 : dz <= 4.8 && dz > 3.6 ? 0.9 : 0.01; let won = false;
          rs.forEach(a => { a.drive = 16; });
          await tween(4.4, u => { rs.forEach((a, i) => { const pr = Math.min(1, u * kk[i]), dz = 12 - 14.6 * pr; a.z = WP(0, 0, dz).z; a.gy = hOf(dz); a.bounce = Math.abs(Math.sin(u * 62 + i * 1.3)) * 0.08; a.roll = Math.sin(u * 31 + i) * 0.08; a.cheer = 0; if (pr >= 1 && !a.fin) { a.fin = true; a.drive = 0; a.cheer = 1; if (!won) { won = true; rib.visible = false; sfx('win'); sparks(WP(0, 1.2, -2), 40, 0xffe14d, 5); for (let q2 = 0; q2 < 40; q2++) spawn(WP(0, 1.5, -2), { color: [0xff4d6d, 0x4dd2ff, 0xffe14d, 0x7dff6b][q2 % 4], life: 1.6, a: 0.2, b: 0.15, v: V((Math.random() - 0.5) * 7, 3 + Math.random() * 5, (Math.random() - 0.5) * 5), g: -9 }); } } if (a.fin) { a.gy = 0.01; } }); if (Math.random() < 0.5) sparks(WP((Math.random() - 0.5) * 4, 0.15, rs[1].z - WP(0, 0, 0).z), 1, 0xe8d3a0, 1.5); }, u => u);
          rs.forEach(a => { a.drive = 0; a.cheer = 1; }); say('Jim Post', 'Lane two takes it! That is a lot of steps.'); await sleep(1.8); clean(rs); }
        // 13. the ball game: tackles, a lift, and a toss to the basket across the way
        { const A = [mk(30, -1.2, -1, Math.PI / 2), mk(31, 0.3, 1.3, Math.PI / 2), mk(32, -1.9, 1.0, Math.PI / 2)], Bt = [mk(33, 1.2, -0.6, -Math.PI / 2), mk(34, -0.3, 2.0, -Math.PI / 2), mk(35, 1.9, 1.2, -Math.PI / 2)], all = [...A, ...Bt];
          const bx0 = WP(0, 0, 0).x, bz0 = WP(0, 0, 0).z; bx(0.12, 3.6, 0.12, 0x555555, 4.8, 1.8, 0.2); bx(1.3, 0.9, 0.08, 0xffffff, 4.4, 3.5, 0.2); const hoop = P(mesh(new THREE.TorusGeometry(0.32, 0.03, 8, 24), std(0xff5a20), WP(3.8, 0, 0).x, 3.2, WP(0, 0, 0.2).z, false)); hoop.rotation.x = Math.PI / 2;
          const ball = P(mesh(new THREE.SphereGeometry(0.17, 14, 10), std(0xe8742a), bx0, 0.2, bz0, false)); const B = (x, y, z) => ball.position.set(WP(x, 0, z).x, y, WP(x, 0, z).z);
          cam(1.3, 3.0, -11.0, 1.3, 1.9, 0, 62); say('Jim Post', 'Ball game! Everybody wants it. Nobody is playing fair.'); sfx('blip'); B(0, 0.2, 0.2);
          all.forEach(a => { a.drive = 14; });
          await tween(1.5, u => { all.forEach((a, i) => { a.bounce = Math.abs(Math.sin(u * 40 + i)) * 0.08; a.x = a.x + (WP(0, 0, 0).x - a.x) * 0.03; a.z = a.z + (WP(0, 0, 0.2).z - a.z) * 0.03; a.cheer = Math.sin(u * 22 + i * 2) > 0 ? 1 : 0; }); B(0, 0.2 + Math.abs(Math.sin(u * 14)) * 0.35, 0.2); }, u => u);   // the scramble, everyone cackling
          // two tackles
          sfx('hit'); smoke(WP(0, 0.3, 0), 10); const tk = [[A[0], Bt[0]], [A[1], Bt[1]]];
          await tween(0.9, u => { tk.forEach(([t1, t2], j) => { t1.x += (t2.x - t1.x) * 0.2; t1.z += (t2.z - t1.z) * 0.2; t1.pitch = u * 1.0; t2.pitch = -u * 1.45; t2.gy = 0.01 + 0.16 * u; t2.x += 0.02; t1.drive = 0; t2.drive = 0; }); }, easeIn);
          sfx('hurt'); tk.forEach(([t1, t2]) => { t1.pitch = 0; t2.drive = 0; });
          // lift: a teammate hoists A[2] onto his shoulders, while Bt[2] holds the ball up and laughs
          const up = A[1], lifter = A[0]; up.pitch = 0; up.x = lifter.x + 0.1; up.z = lifter.z; say('Jim Post', 'Somebody just got lifted!'); lifter.drive = 0; lifter.cheer = 0;
          await tween(0.8, u => { up.gy = 0.01 + 1.55 * u; up.x = lifter.x; up.z = lifter.z - 0.02; up.roll = 0; }, easeOut);
          const holder = Bt[2]; holder.cheer = 1; holder.drive = 0; await tween(0.5, u => { B(1.9, 2.2 + Math.sin(u * 12) * 0.08, 1.2); }, u => u); holder.cheer = 1;
          up.pose({ rx: -2.9, lx: -2.9 }); const hx = holder.x, hz = holder.z;   // the raised player snatches the ball out of the cackling holder's hands
          await tween(0.7, u => { ball.position.set(hx + (up.x - hx) * easeOut(u), 2.2 + (up.gy + 2.0 - 2.2) * easeOut(u), hz + (up.z - hz) * easeOut(u)); }, u => u); sfx('good'); holder.cheer = 0; holder.roll = 0.4;
          // pass down to the thrower, then the shot toward the basket
          const th = A[2]; th.x = WP(0.9, 0, 0).x; th.z = WP(0, 0, -0.6).z; th.yaw = Math.PI / 2; th.cheer = 0; th.drive = 0;
          await tween(0.6, u => { ball.position.set(up.x + (th.x - up.x) * u, up.gy + 2.0 - (up.gy + 2.0 - 1.9) * u + Math.sin(u * Math.PI) * 0.6, up.z + (th.z - up.z) * u); }, u => u);
          th.pose({ rx: -2.7, lx: -2.7 }); await sleep(0.25); sfx('whoosh'); const bp0 = ball.position.clone(), hp = V(hoop.position.x, 3.2, hoop.position.z);
          await tween(1.2, u => { ball.position.lerpVectors(bp0, hp, u); ball.position.y += Math.sin(u * Math.PI) * 2.6; }, u => u);
          sfx('win'); sparks(hp, 30, 0xffa040, 4); say('Jim Post', 'And it is good! Take that, other team!'); [...A, th].forEach(a => { a.cheer = 1; });
          await tween(0.5, u => { ball.position.y = hp.y - u * 3.0; ball.position.x = hp.x - u * 0.1; }, easeIn); await sleep(1.5); clean(all); }
        // 14. karate on the beach: a bow, the one-legged balance, kicks, punches and a big finish
        { const K = [mk(40, -1.7, 0, Math.PI), mk(41, 0, 0, Math.PI), mk(42, 1.7, 0, Math.PI), mk(43, -0.9, 1.9, Math.PI), mk(44, 0.9, 1.9, Math.PI)]; const late = mk(45, 2.6, 1.9, Math.PI); const all = [...K, late];
          cam(0.2, 1.9, -8.2, 0, 1.15, 1, 56); say('Jim Post', 'Karate on the beach! Focus. Balance. Breathe.'); sfx('blip'); all.forEach(a => { a.leg = [0, 0]; a.pose({ rx: -1.0, lx: -1.0, rz: -0.5, lz: 0.5 }); a.swingL = a.swingR = false; });
          await tween(0.8, u => { all.forEach(a => { a.pitch = Math.sin(u * Math.PI) * 0.5; }); }, u => u);   // the bow
          // the crane stance: one leg up, arms spread, a little wobble
          all.forEach(a => a.pose({ lz: -2.1, rz: 2.1, lx: 0, rx: 0 }));
          await tween(1.6, u => { all.forEach((a, i) => { const lg = Math.min(1, u * 3); a.leg = [0, -1.45 * lg + 1.2 * lg * 0 ]; a.leg[1] = -0.2 - 1.2 * lg; a.roll = Math.sin(u * 14 + i) * 0.06 * (a === late ? 3 : 1); a.gy = 0.01; }); }, u => u);
          // front kicks and punches on the beat; the last student is always one beat behind
          const beat = async (n, kick) => { all.forEach(a => a.pose({ rx: -1.57, lx: 0, rz: 0, lz: 0.2 })); sfx('hit'); if (n % 2 === 0) say('Everyone', n === 0 ? 'HIYAH!' : n === 2 ? 'HAH!' : 'HIYAAAH!');
            await tween(0.28, u => { all.forEach(a => { const d = a === late ? Math.max(0, u * 2 - 1) : Math.min(1, u * 2); if (kick) a.leg = [-1.5 * d, 0]; else a.leg = [0, 0]; a.pitch = d * (kick ? -0.15 : 0.12); }); }, u => u); await sleep(0.22); all.forEach(a => { a.leg = [0, 0]; a.pitch = 0; }); };
          all.forEach(a => { a.pose(null); a.swingL = a.swingR = false; a.pose({ rx: 0, lx: -1.1, lz: 0.3, rz: -0.3 }); });
          await beat(0, false); await beat(1, true); await beat(2, false); await beat(3, true);
          // the big finish: everyone leaps and spins
          say('Jim Post', 'And the crowd goes wild. Somebody tell the last guy.'); sfx('win'); all.forEach(a => { a.pose(null); a.cheer = 1; });
          await tween(1.2, u => { all.forEach((a, i) => { a.gy = 0.01 + Math.abs(Math.sin(u * Math.PI * 2)) * 0.9; a.yaw = Math.PI + u * 6.28 * (i % 2 ? 1 : -1); a.leg = [-0.9 * Math.sin(u * 12), 0.9 * Math.sin(u * 12)]; }); sparks(WP((Math.random() - 0.5) * 4, 0.2, 1), 1, 0xe8d3a0, 2); }, u => u);
          all.forEach(a => { a.leg = null; a.swingL = a.swingR = true; }); await sleep(0.8); clean(all); }
        lit.forEach(([o, v]) => { o.intensity = v; }); hush();
      } finally { curScene = prevCS; } };
      await legends();   // the greatest finale moments play here, on the island, before everyone boards
      // Jim calls everybody to the boat
      shot(() => ({ p: V(4, 3.4, 8), l: V(shore.x * 0.5, 1.5, shore.z * 0.5), fov: 60 }), { cut: true });
      await title('Everybody to the boat!', '', 2.2);
      await (async () => {
        /* ---- the Congo line and the beach obstacle course ---- */
        const side = V(dirV.z, 0, -dirV.x), q0 = -6;
        const PT = (r, q, y = 0) => dirV.clone().multiplyScalar(r).addScaledVector(side, q).add(V(0, y, 0));
        const course = new THREE.Group(); course.rotation.y = yawB; add(course);
        const wood2 = std(0x9a6a3a), wood3 = std(0x6b4423), rope = std(0xe8d9a8);
        const cm = (g, m, x, y, z) => { const o = mesh(g, m, x, y, z, false); course.add(o); return o; };
        cm(new THREE.BoxGeometry(2.6, 0.1, 3.2), wood3, q0, 0.05, 45);
        const sgn = cm(new THREE.PlaneGeometry(5.2, 1.2), signMat('FINAL TRIBAL CHALLENGE', '#1d3557', '#ffd27a', 640, 150, 64, '#ffd27a'), q0, 3.4, 46.5); sgn.material.side = THREE.DoubleSide;
        for (const s2 of [-1, 1]) cm(new THREE.CylinderGeometry(0.08, 0.08, 3.9, 8), wood3, q0 + s2 * 2.7, 1.95, 46.5);
        cm(new THREE.BoxGeometry(0.34, 0.16, 7.2), wood2, q0, 0.82, 52); for (const r2 of [48.6, 55.2]) cm(new THREE.BoxGeometry(0.22, 0.8, 0.22), wood3, q0, 0.4, r2);
        for (const s2 of [-1, 1]) cm(new THREE.BoxGeometry(0.22, 4.4, 0.22), wood3, q0 + s2 * 1.7, 2.2, 57.2);
        cm(new THREE.BoxGeometry(3.8, 0.22, 0.22), wood3, q0, 4.3, 57.2);
        for (let i = 0; i < 9; i++) cm(new THREE.BoxGeometry(0.04, 4.2, 0.04), rope, q0 - 1.5 + i * 0.375, 2.1, 57.2);
        for (let i = 0; i < 11; i++) cm(new THREE.BoxGeometry(3.2, 0.04, 0.04), rope, q0, 0.3 + i * 0.4, 57.2);
        cm(new THREE.BoxGeometry(2.8, 0.2, 7.8), wood2, q0, 3.5, 61.1); for (const r2 of [58.4, 63.6]) for (const s2 of [-1, 1]) cm(new THREE.BoxGeometry(0.2, 3.5, 0.2), wood3, q0 + s2 * 1.1, 1.75, r2);
        cm(new THREE.BoxGeometry(1.2, 0.12, 1.5), wood2, q0, 3.58, 65.2);
        for (const [r2, c2] of [[52, 0xfff2d0], [61, 0xfff2d0]]) { const L2 = new THREE.PointLight(c2, 60, 34); L2.position.set(q0, 7, r2); course.add(L2); }
        const people = [...crowd, ...wins.map((x, wi) => ({ id: x.id + '-c', color: x.color, look: fdOf(x.id).look, win: true, wi }))];
        const N = people.length, seatPos = i => { const sp = bl.seats[i]; return sp ? { q: sp[0], r: 74 + sp[2] } : { q: -0.8, r: 74 }; };
        // the Congo path: out through the real gate in the bamboo fence (east side), then round to the course entrance
        const cpts = [V(-14, 0, 0), V(-4, 0, 0), V(5, 0, 0), V(12, 0, 0), V(18.5, 0, 0), V(24, 0, 4), V(25, 0, 12), V(23, 0, 22), PT(36, q0).clone().setY(0), PT(41, q0).clone().setY(0), PT(44.5, q0).clone().setY(0)];
        const cvC = new THREE.CatmullRomCurve3(cpts, false, 'centripetal'), LC = cvC.getLength(), SOFF = 14;
        const P = s => cvC.getPointAt(clamp((s + SOFF) / LC, 0, 1));
        const heading = s => { const t = cvC.getTangentAt(clamp((s + SOFF) / LC, 0.001, 0.999)); return Math.atan2(t.x, t.z); };
        // spawn the Congo line, dancing in place
        const acts = people.map((p, i) => { const a = makeActor('cg-' + p.id, p.color, p.look, 0, 0, 0.01, 0, MAIN_SC(), true); a.drive = 11; a.pose({ rx: -1.4, lx: -1.4, rz: -0.25, lz: 0.25 }); a.swingL = a.swingR = false; return a; });
        function MAIN_SC() { return curScene; }
        { let k = 0; acts.forEach((a, i) => { const fa = fateOf(people[i].id); if (fa && !people[i].win) { a.fate = fa; a.tj = T + 2.2 + k * 1.7; k++; } }); }
        let sL = 5; const GAP = 1.15;
        const FALL = 1.5;
        const put2 = () => acts.forEach((a, i) => {
          const s = sL - i * GAP, pp = P(s); a.x = pp.x; a.z = pp.z; a.yaw = heading(s) + Math.sin(T * 5 + i) * 0.28; a.bounce = Math.abs(Math.sin(T * 10 + i * 0.7)) * 0.07; a.roll = Math.sin(T * 5 + i) * 0.1; if (i === 0) a.cheer = 1;
          if (a.fate && !a.landed) {   // the snuffed are tossed back out of the sky into the line
            const tt = T - a.tj; if (tt < 0) { a.av.visible = false; return; }
            if (!a.fx0) { a.fx0 = 1; a.av.visible = true; sfx('whoosh');
              if (a.fate === 'hole') { const hp = V(pp.x, 17, pp.z), g2 = new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 10), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false })), r2 = new THREE.Mesh(new THREE.RingGeometry(1.2, 2.6, 40), new THREE.MeshBasicMaterial({ color: 0xc86bff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); r2.rotation.x = 1.2; g2.add(r2); g2.position.copy(hp); add(g2); a.hole = g2; }
              if (a.fate === 'angel') { const wm = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.5 }), wg = new THREE.Group(); for (const sd of [-1, 1]) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 6), wm); f.scale.set(1.5, 0.07, 0.4); f.position.set(sd * 0.75, 1.4, -0.25); f.rotation.z = sd * 0.4; wg.add(f); } a.av.add(wg); a.wg = wg; }
              a.tr = true; }
            if (tt < FALL) { const k = tt / FALL; a.gy = 0.01 + 17 * (1 - k * k); a.pitch = (1 - k) * 10; a.roll = (1 - k) * 3; a.bounce = 0;
              if (a.wg) a.wg.children.forEach((f, j) => { f.rotation.z = (j ? 1 : -1) * (0.4 + Math.sin(T * 16) * 0.5); });
              if (a.fate === 'explode' && Math.random() < 0.8) smoke(V(a.x, a.gy + 1, a.z), 1); }
            else { a.landed = 1; a.gy = 0.01; a.pitch = 0; a.roll = 0; sfx('hit'); sparks(V(a.x, 0.3, a.z), 14, 0xe8d3a0, 3); smoke(V(a.x, 0.2, a.z), 6); if (a.wg) { a.av.remove(a.wg); a.wg = null; sparks(V(a.x, 1.4, a.z), 20, 0xffffff, 3); } if (a.hole) { dropObj(a.hole); a.hole = null; sparks(V(a.x, 17, a.z), 20, 0xc86bff, 4); } }
          }
        });
        put2(); sfx('magic');
        const camF = () => { const bp = P(sL - 9), tt = cvC.getTangentAt(clamp((sL - 9 + SOFF) / LC, 0.001, 0.999)), lp = P(sL - 3); return { p: V(bp.x + tt.z * 8, 3.6, bp.z - tt.x * 8), l: V(lp.x, 1.3, lp.z), fov: 64 }; };
        shot(camF, { cut: true, rate: 2.6 });
        frame(() => { put2(); return conga; });
        let conga = false; sfx('blip');
        say('Jim Post', 'Everybody grab a waist. This is a Congo line.'); await sleep(2.0);
        await tween(12.0, u => { sL = lerp(5, LC - SOFF, ease(u * 0.92 + 0.04 * u)); }, u => u);
        conga = true; hush(); acts.forEach(a => { a.cheer = 0; a.roll = 0; a.bounce = 0; a.drive = 0; a.mv = 0; a.pitch = 0; a.av.visible = false; });
        // the course: one after another, in rapid succession
        const GAPT = 1.0, DUR = 12.8, ct0 = T, runners = people.map((p, i) => { const a = makeActor('ob-' + p.id, p.color, p.look, 0, 0, 0.01, yawB, curScene, true); a.av.visible = false; return a; });
        say('Jim Post', 'Beam! Net! Dive! Swim! Go go go!'); sfx('whoosh');
        const splash = (pp, n = 14) => { for (let i = 0; i < n; i++) { const a2 = Math.random() * 6.283, v2 = 1.5 + Math.random() * 3; spawn(pp, { color: 0xcfeaff, add: true, life: 0.9 + Math.random() * 0.6, a: 1.1, b: 0.3, v: V(Math.cos(a2) * v2, 4 + Math.random() * 5, Math.sin(a2) * v2), g: -12, op: 0.8 }); } };
        const st = people.map(() => ({ dived: false, done: false, surf: false }));
        const wH = 3.6, wL = -0.45;
        frame(() => {
          let all = true; const now = T;
          runners.forEach((a, i) => {
            const t = now - ct0 - i * GAPT, S = st[i], sp = seatPos(i); if (S.done) return; if (t < 0) { all = false; return; } all = false;
            a.av.visible = true; a.drive = 0; a.pitch = 0; a.roll = 0; a.bounce = 0; a.cheer = 0; a.swingL = a.swingR = false;
            const set = (r, q, y, yw) => { const pp = PT(r, q); a.x = pp.x; a.z = pp.z; a.gy = y; if (yw != null) a.yaw = yw; };
            const w = a.w, lerp3 = (a1, a2, u) => a1 + (a2 - a1) * clamp(u, 0, 1);
            if (t < 1.3) { const u = t / 1.3; set(lerp3(44.2, 48.4, u), q0, 0.05, yawB); a.drive = 15; a.swingL = a.swingR = true; w.lx = w.rx = 0; w.lz = 0.07; w.rz = -0.07; }
            else if (t < 3.6) { const u = (t - 1.3) / 2.3; set(lerp3(48.4, 55.0, u), q0 + Math.sin(t * 7) * 0.05, 0.9, yawB); a.drive = 6; a.roll = Math.sin(t * 8) * 0.14; w.lz = -1.45 + Math.sin(t * 9) * 0.2; w.rz = 1.45 - Math.sin(t * 9) * 0.2; w.lx = w.rx = 0; }
            else if (t < 3.9) { const u = (t - 3.6) / 0.3; set(lerp3(55.0, 56.55, u), q0, lerp3(0.9, 0.05, u), yawB); a.drive = 8; w.lz = 0.07; w.rz = -0.07; w.lx = w.rx = 0; }
            else if (t < 6.6) { const u = (t - 3.9) / 2.7; set(56.55, q0, lerp3(0.05, wH, u), yawB); a.drive = 5; const sw = Math.sin(t * 8); w.rx = -2.5 + sw * 0.45; w.lx = -2.5 - sw * 0.45; w.lz = 0.18; w.rz = -0.18; }
            else if (t < 7.4) { const u = (t - 6.6) / 0.8; set(lerp3(56.7, 62.5, u), q0, wH, yawB); a.drive = 10; a.swingL = a.swingR = true; w.lx = w.rx = 0; w.lz = 0.07; w.rz = -0.07; }
            else if (t < 7.9) { set(63.4, q0, wH, yawB); a.bounce = -0.18 + Math.sin((t - 7.4) * 12) * 0.05; w.lx = w.rx = 0.9; w.lz = 0.3; w.rz = -0.3; }
            else if (t < 9.2) {
              const u = (t - 7.9) / 1.3; if (u < 0.05 && !S.fl) { S.fl = 1; sfx('whoosh'); }
              set(lerp3(63.4, 69.5, u), lerp3(q0, q0 + 2.2, u), wH + 6 * u - 10.0 * u * u, yawB); a.pitch = easeOut(u) * 2.6; w.lz = -2.6; w.rz = 2.6; w.lx = w.rx = -0.3; if (u > 0.55) { w.lz = -0.2; w.rz = 0.2; w.lx = w.rx = -3.0; }
            }
            else if (t < 9.7) {
              if (!S.dived) { S.dived = 1; const sp2 = PT(69.5, q0 + 2.2, wL); splash(sp2, 18); sfx('blip'); for (let k = 0; k < 2; k++) { const rg = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.55, 24), new THREE.MeshBasicMaterial({ color: 0xdff1ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, fog: false, depthWrite: false })); rg.rotation.x = -Math.PI / 2; rg.position.copy(sp2).add(V(0, 0.05, 0)); curScene.add(rg); let age = -k * 0.2; frame(dt => { age += dt; if (age < 0) return false; rg.scale.setScalar(1 + age * 4); rg.material.opacity = Math.max(0, 0.85 - age * 0.9); if (age > 1) { dropObj(rg); return true; } return false; }); } }
              a.av.visible = false; set(69.5, q0 + 2.2, wL - 1.2, yawB);
            }
            else if (t < 11.6) {
              if (!S.surf) { S.surf = 1; a.av.visible = true; splash(PT(69.6, q0 + 2.2, wL), 6); }
              const u = (t - 9.7) / 1.9, tr = lerp3(69.6, sp.r, u), tq = lerp3(q0 + 2.2, -2.5, u); const hd = Math.atan2(PT(sp.r, -2.5).x - PT(69.6, q0 + 2.2).x, PT(sp.r, -2.5).z - PT(69.6, q0 + 2.2).z);
              set(tr, tq, -1.5 + Math.sin(t * 6) * 0.05, hd); a.pitch = 1.35; a.drive = 6; const sw = Math.sin(t * 8); w.rx = -2.0 + sw * 1.4; w.lx = -2.0 - sw * 1.4; w.lz = 0.1; w.rz = -0.1;
            }
            else if (t < DUR) {
              const u = (t - 11.6) / (DUR - 11.6); set(sp.r, lerp3(-2.5, sp.q, u), lerp3(-1.5, 0.45, u), Math.atan2(sp.q + 2.5, 0.001)); a.pitch = 1.35 * (1 - clamp(u * 1.6, 0, 1)); a.drive = 4; w.rx = w.lx = -2.6; w.lz = 0.2; w.rz = -0.2;
            }
            else { S.done = true; a.av.visible = false; const bv = people[i].win ? wTorchActors[people[i].wi].av : boatAv[people[i].id]; if (bv) bv.visible = true; sfx('blip'); sparks(PT(sp.r, sp.q, 1.2), 8, 0xffe9b0, 3); }
          });
          return all && now - ct0 > N * GAPT + DUR + 0.2;
        });
        // cameras cut around the course while everyone goes through
        const camSeq = [
          () => ({ p: PT(53, q0 - 13, 3.0), l: PT(54.5, q0, 1.7), fov: 62 }),
          () => ({ p: PT(58, q0 - 11, 2.2), l: PT(65, q0 + 2, 2.0), fov: 58 }),
          () => ({ p: PT(69, q0 + 11, 2.6), l: PT(70, q0 + 2.2, 0.0), fov: 54 }),
          () => ({ p: PT(60, q0 + 15, 3.4), l: PT(60, q0, 2.4), fov: 56 }),
          () => ({ p: PT(66, 9, 3.0), l: PT(73, -2, 0.6), fov: 56 })];
        const total = N * GAPT + DUR; let ci = 0, el = 0;
        while (el < total) { shot(camSeq[ci % camSeq.length], { cut: true, rate: 2.4 }); ci++; const d = Math.min(4.2, total - el); await sleep(d); el += d; if (ci === 2) say('Jim Post', 'DIVE! Beautiful form!'); if (ci === 4) say('Jim Post', 'Everyone is aboard!'); }
        hush(); runners.forEach(a => { a.av.visible = false; });
      })();
      shot(() => ({ p: V(shore.x - dirV.z * 12 - dirV.x * 8, 3.6, shore.z + dirV.x * 12 - dirV.z * 8), l: boat.position.clone().add(V(0, 1.2, 0)), fov: 55 }), { rate: 1.6, cut: true });
      jet.position.copy(shore).addScaledVector(dirV, -30).add(V(8, -0.2, 0)); jet.rotation.y = yawB;
      sfx('whoosh');
      await tween(2.6, u => { jet.position.lerpVectors(shore.clone().addScaledVector(dirV, -34).add(V(6, -0.2, 6)), bow().addScaledVector(dirV, ropeLen).add(V(0, -0.2, 0)), easeOut(u)); jet.rotation.y = yawB + (1 - u) * 0.5; });
      say('Jim Post', 'Hold on tight. This one is a ride.'); sfx('good'); await sleep(2.2); hush();
      shot(() => ({ p: jet.position.clone().add(V(-dirV.x * 10 + 7, 3.2, -dirV.z * 10)), l: boat.position.clone().lerp(jet.position, 0.4).add(V(0, 1.2, 0)), fov: 62 }), { rate: 2.2 });
      const t0 = T; sfx('boom'); wakeStart = T;
      addWake(() => boat.position.clone().addScaledVector(dirV, -2), () => dirV, 9); addWake(() => jet.position.clone().addScaledVector(dirV, -1.2), () => dirV, 9);
      const upd = () => { const pa = rope.geometry.attributes.position, a = jet.position.clone().addScaledVector(dirV, -1.4).add(V(0, 0.4, 0)), b = bow().add(V(0, 0.9, 0)); pa.setXYZ(0, a.x, a.y, a.z); pa.setXYZ(1, b.x, b.y, b.z); pa.needsUpdate = true; };
      let ts = 0, sailing = true, lurch = 0, chaseK = 0;
      frame(dt => {
        if (!sailing) return true; ts += dt; const dd = ts * ts * 3 + ts * 8, p = shore.clone().addScaledVector(dirV, dd);
        boat.position.set(p.x, -0.15 + Math.sin(T * 3) * 0.05, p.z); boat.rotation.z = Math.sin(T * 2.2) * 0.03 + lurch;
        jet.position.copy(boat.position).addScaledVector(dirV, bl.len / 2 + 2.9 + ropeLen).setY(-0.2 + Math.sin(T * 6) * 0.04); jet.rotation.y = yawB; upd(); return false;
      });
      const chase = () => ({ p: boat.position.clone().add(V(dirV.z * 9 - dirV.x * 5, 3.2 + chaseK * 4, -dirV.x * 9 - dirV.z * 5)), l: boat.position.clone().addScaledVector(dirV, 6).add(V(0, 1.5, 0)), fov: 62 + chaseK * 8 });
      shot(chase, { rate: 2.6 }); await sleep(3.4);
      const vic = PL.victim, vAv = vic && boatAv[vic.id];
      if (vAv) {
        mood(0); say('Jim Post', 'Big wave ahead!'); sfx('boom');
        await tween(0.5, u => { lurch = Math.sin(u * Math.PI) * 0.4; }, u => u); lurch = 0;
        const w0 = vAv.getWorldPosition(V(0, 0, 0)), side = V(dirV.z, 0, -dirV.x);
        curScene.attach(vAv); temp.push([curScene, vAv]);
        await tween(1.2, u => { vAv.position.copy(w0).addScaledVector(side, u * 6).addScaledVector(dirV, u * 4).add(V(0, Math.sin(u * Math.PI) * 5 - u * 1.4, 0)); vAv.rotation.set(u * 9, vAv.rotation.y, u * 5); }, u => u);
        const vp = vAv.position.clone(); vp.y = -0.25; vAv.position.copy(vp); vAv.rotation.set(0, vAv.rotation.y, 0); sfx('boom');
        for (let i = 0; i < 40; i++) { const a2 = Math.random() * 6.283, v2 = 2 + Math.random() * 5; spawn(vp, { color: 0xcfeaff, add: true, life: 1.2 + Math.random(), a: 1.4, b: 0.3, v: V(Math.cos(a2) * v2, 5 + Math.random() * 8, Math.sin(a2) * v2), g: -14, op: 0.8 }); }
        shot(() => ({ p: vp.clone().add(V(10, 3.8, 12)), l: vp.clone().add(V(0, 0.8, 0)), fov: 58 }), { cut: true, rate: 2.5 });
        say(vic.name, 'AAAAH!');
        const shk = makeShark(); add(shk);
        const ang0 = Math.random() * 6; sfx('bad');
        await tween(3.0, u => {
          const an = ang0 + u * 9, r = lerp(24, 3.2, u); shk.position.set(vp.x + Math.cos(an) * r, -0.35, vp.z + Math.sin(an) * r); shk.rotation.y = -an + Math.PI;
          vAv.position.y = -0.25 + Math.sin(T * 5) * 0.12; vAv.rotation.z = Math.sin(T * 9) * 0.18;
        }, u => u);
        say('Jim Post', '…Shark.'); await sleep(0.9);
        sfx('boom'); hit('impact'); say('Shark', 'CHOMP!');
        await tween(0.5, u => { shk.position.y = -0.35 + Math.sin(u * Math.PI) * 2.2; shk.rotation.x = -Math.sin(u * Math.PI) * 0.7; }, u => u);
        const sandal = mesh(new THREE.BoxGeometry(0.3, 0.06, 0.12), std(0x8a5a2e), 0, 0, 0, false); add(sandal);
        sparks(vp.clone().add(V(0, 1, 0)), 20, 0xcfeaff, 6);
        sandal.position.copy(vp).add(V(0, 0.6, 0)); await tween(1.5, u => { sandal.position.set(vp.x + u * 6, vp.y + 0.6 + Math.sin(u * Math.PI) * 7, vp.z + u * 2); sandal.rotation.z = u * 20; }, u => u);
        dropObj(sandal); say(vic.name, 'My SANDAL!'); sfx('hurt'); await sleep(1.5);
        await tween(1.2, u => { shk.position.addScaledVector(V(Math.cos(ang0), 0, Math.sin(ang0)), 0.6); shk.scale.setScalar(1 - u * 0.2); }, u => u);
        const ring = mesh(new THREE.TorusGeometry(0.55, 0.16, 8, 16), std(0xe23b2a), 0, 0, 0, false); ring.rotation.x = Math.PI / 2; add(ring);
        sfx('whoosh'); say('Coast Guard', 'Hang on! We have got you!');
        await tween(1.2, u => { ring.position.set(vp.x, lerp(12, 0.0, u * u), vp.z); }, u => u);
        await sleep(1.4); dropObj(shk);
        await tween(0.8, u => { ring.position.y = u * 14; vAv.position.y = -0.25 + u * 14; }, u => u); vAv.visible = false; dropObj(ring);
        mood(2); say('Jim Post', `${vic.name} will be fine. Probably. Everyone else, hold on!`); sfx('good'); await sleep(2.6); hush();
        shot(chase, { cut: true, rate: 2.6 });
      }
      for (let k = 0; k < 40; k++) { chaseK = k / 40; await sleep(0.1); }
      sailing = false;
      say('Jim Post', 'Next stop: the world.'); await sleep(1.2); hush();
    }

    /* ===== 5. the globe ===== */
    let gs, globe;
    if (at('globe')) {
      stageNow = 'globe';
      mood(3); hit('riser');
      gs = new THREE.Scene(); gs.background = new THREE.Color(0x02030a);
      const stars = new THREE.BufferGeometry(), pts = []; for (let i = 0; i < 700; i++) { const v = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(60 + Math.random() * 20); pts.push(v.x, v.y, v.z); }
      stars.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); gs.add(new THREE.Points(stars, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, sizeAttenuation: true })));
      gs.add(new THREE.AmbientLight(0xffffff, 1.5)); const sun = new THREE.DirectionalLight(0xfff2d0, 2.6); sun.position.set(8, 5, 12); gs.add(sun);
      globe = new THREE.Mesh(new THREE.SphereGeometry(5, 64, 48), new THREE.MeshStandardMaterial({ map: makeEarthTexture(), roughness: 0.9 })); gs.add(globe);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x66aaff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); halo.scale.set(17, 17, 1); halo.position.z = -1; gs.add(halo);
      const marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffe08a, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false })); marker.scale.set(0.9, 0.9, 1); marker.position.set(0, 0, 5.25); gs.add(marker);
      const mk = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 3), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false })); mk.rotation.x = Math.PI / 2; mk.position.set(0, 0, 5.12); gs.add(mk);
      // a trip with a few wrong turns: Fiji, then San Francisco (by accident), the Panama Canal, and finally New York City
      const gcRoute = (lo0, la0, lo1, la1, N) => { const r = [], A0 = dirOf(lo0, la0), A1 = dirOf(lo1, la1), om = Math.acos(clamp(A0.dot(A1), -1, 1)); for (let i = 0; i <= N; i++) { const u = i / N, v = A0.clone().multiplyScalar(Math.sin((1 - u) * om)).addScaledVector(A1, Math.sin(u * om)).divideScalar(Math.sin(om)); r.push([Math.atan2(-v.z, v.x) * 180 / Math.PI, Math.asin(clamp(v.y, -1, 1)) * 180 / Math.PI]); } return r; };
      // the trip hops between waypoints that are all open ocean, so the marker and its trail never cross land (checked against the land outlines)
      const via = (w, n) => w.slice(1).reduce((r, q, i) => r.concat(gcRoute(w[i][0], w[i][1], q[0], q[1], n).slice(i ? 1 : 0)), []);
      // for the fun of it: a flying saucer circling the planet, and a comet
      const ufo = makeUfo(), ufoGlow = ufo.userData.glow; gs.add(ufo);
      const comet = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xcfe8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); comet.scale.set(1.6, 0.35, 1); gs.add(comet);
      const nyc = new THREE.Sprite(new THREE.SpriteMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d'); g.font = '800 52px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.shadowColor = '#000'; g.shadowBlur = 10; g.fillText('NEW YORK CITY', 256, 48); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })(), transparent: true, depthTest: false, opacity: 0 })); nyc.scale.set(4.6, 0.86, 1); nyc.position.set(0, 1.05, 5.4); gs.add(nyc);
      frame(() => { ufo.position.set(Math.cos(T * 0.9) * 7.2, Math.sin(T * 0.6) * 2.4, Math.sin(T * 0.9) * 6.2 + 1); ufo.rotation.z = Math.sin(T * 2) * 0.2; ufoGlow.material.opacity = 0.5 + Math.sin(T * 8) * 0.3; const k = (T * 0.35) % 1; comet.position.set(lerp(-30, 30, k), lerp(18, 4, k), -12); comet.material.opacity = Math.sin(k * Math.PI); return curScene !== gs; });
      const trailGeo = new THREE.BufferGeometry(), trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xffe08a })); globe.add(trail);
      await fadeTo('#000', 1, 0.8);
      setScene(gs); curScene = gs; hostMan.visible = false;
      const gCam = { d: 18 };
      shot(() => ({ p: V(0, 0, gCam.d), l: V(0, 0, 0), fov: 45 }), { cut: true, raw: true });
      title('Around the world', 'Fiji to New York City. Eventually.', 3.0).catch(() => {});
      await fadeTo('#000', 0, 0.8); sfx('whoosh');
      const qx = new THREE.Quaternion(), qy = new THREE.Quaternion();
      const orient = (lon, lat) => { qy.setFromAxisAngle(V(0, 1, 0), -Math.PI / 2 - lon * Math.PI / 180); qx.setFromAxisAngle(V(1, 0, 0), lat * Math.PI / 180); globe.quaternion.copy(qx).multiply(qy); };
      const placeC = document.createElement('canvas'); placeC.width = 512; placeC.height = 96; const placeX = placeC.getContext('2d'), placeT = new THREE.CanvasTexture(placeC); placeT.colorSpace = THREE.SRGBColorSpace;
      const place = new THREE.Sprite(new THREE.SpriteMaterial({ map: placeT, transparent: true, depthTest: false, opacity: 0 })); place.scale.set(4.6, 0.86, 1); place.position.set(0, 1.05, 5.4); gs.add(place);
      const showPlace = t => { placeX.clearRect(0, 0, 512, 96); placeX.font = '800 50px Georgia, serif'; placeX.textAlign = 'center'; placeX.textBaseline = 'middle'; placeX.fillStyle = '#fff'; placeX.shadowColor = '#000'; placeX.shadowBlur = 10; placeX.fillText(t, 256, 48); placeT.needsUpdate = true; place.material.opacity = 1; };
      const trailPrev = [], globeShot = () => shot(() => ({ p: V(0, 0, gCam.d), l: V(0, 0, 0), fov: 45 }), { cut: true, raw: true });
      const leg = async (r, dur, d0, d1, d2) => {
        const N2 = r.length - 1;
        await tween(dur, u => {
          const f = u * N2, i = Math.min(N2 - 1, Math.floor(f)), k = f - i, a = r[i], b = r[i + 1], dl = b[0] - a[0], lon = lerp(a[0], b[0] + (dl > 180 ? -360 : dl < -180 ? 360 : 0), k), lat = lerp(a[1], b[1], k);
          orient(lon, lat); gCam.d = u < 0.6 ? lerp(d0, d1, u / 0.6) : lerp(d1, d2, ease((u - 0.6) / 0.4)); mk.scale.setScalar(clamp(gCam.d / 18, 0.3, 1)); marker.scale.setScalar(0.9 * clamp(gCam.d / 14, 0.4, 1));
          const pp = trailPrev.slice(); for (let j = 0; j <= i; j++) { const d = dirOf(r[j][0], r[j][1]).multiplyScalar(5.03); pp.push(d.x, d.y, d.z); } const d = dirOf(lon, lat).multiplyScalar(5.03); pp.push(d.x, d.y, d.z);
          trailGeo.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); marker.material.opacity = 0.7 + Math.sin(T * 9) * 0.3;
        }, ease);
        r.forEach(([lo, la]) => { const d = dirOf(lo, la).multiplyScalar(5.03); trailPrev.push(d.x, d.y, d.z); });
      };
      const people = [...D.cast, ...jurors].filter((p, i, arr) => arr.findIndex(q2 => q2.id === p.id) === i);
      const makeCrewBoat = () => { const bt = makeBoat(Math.max(4, people.length)), bl2 = bt.userData; people.forEach((p, i) => { const sp = bl2.seats[i]; if (!sp) return; const av = makeAvatar(p.id + '-g', p.color, (D.finalists.find(f => f.id === p.id) || {}).look || p.look, 'player', true); av.position.set(...sp); bt.add(av); }); return bt; };
      const toMini = async sc => { await fadeTo('#000', 1, 0.6); setScene(sc); curScene = sc; };
      const toGlobe = async () => { await fadeTo('#000', 1, 0.5); setScene(gs); curScene = gs; globeShot(); await fadeTo('#000', 0, 0.6); };
      // 1. Fiji towards California...
      showPlace('FIJI'); say('Jim Post', 'Next stop, California!'); await sleep(0.8); place.material.opacity = 0;
      await leg(via([[178, -17.7], [-160, 12], [-135, 30], [-124.5, 37.8], [-122.6, 37.8]], 22), 6.0, 18, 12, 5.8);
      showPlace('SAN FRANCISCO'); sfx('hit'); say('Jim Post', 'That is not Los Angeles. Why is that bridge orange?'); await sleep(1.8); place.material.opacity = 0;
      // 2. ...and straight under the Golden Gate Bridge
      { const sc = skyScene('#3d5a98', '#f7b27a', 0xe3a98a, 0.0042); sc.add(new THREE.HemisphereLight(0xffd9b0, 0x34405a, 1.7)); const dl = new THREE.DirectionalLight(0xffc890, 2.6); dl.position.set(-80, 40, -120); sc.add(dl);
        const water = makeWater(); water.position.y = -0.2; sc.add(water); frame(() => { water.userData.mat.uniforms.uT.value = T; return !live || curScene !== sc; });
        const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd59a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sun.scale.set(170, 170, 1); sun.position.set(-130, 34, -330); sc.add(sun);
        sc.add(makeGoldenGate()); for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) { const hill = mesh(new THREE.SphereGeometry(1, 16, 10), std([0x5b7a3a, 0x6b7a3e, 0x7a7a46, 0x4f6e38][i]), sx * (150 + i * 40), 0, -60 + i * 70, false); hill.scale.set(70 + i * 12, 34 + i * 9, 70); sc.add(hill); }
        for (let i = 0; i < 26; i++) sc.add(mesh(new THREE.BoxGeometry(5 + Math.random() * 6, 8 + Math.random() * 22, 5 + Math.random() * 5), std(0xe9dcd0), 150 + Math.random() * 120, 6, -200 + Math.random() * 100, false));
        const bt = makeCrewBoat(); bt.rotation.y = Math.PI; sc.add(bt); let gu = 0, bz = 80; bt.position.set(0, -0.15, bz);
        frame(() => { bt.position.y = -0.15 + Math.sin(T * 2.2) * 0.06; bt.rotation.z = Math.sin(T * 1.7) * 0.02; return !live || curScene !== sc; });
        await toMini(sc);
        shot(() => { const z = bt.position.z; return gu < 0.8 ? { p: V(4, 4.2 + gu * 6, z + 17), l: V(0, 18, z - 30), fov: 62 } : { p: V(34, 12, z + 6), l: V(0, 20, z - 40 + (gu - 0.8) * 60), fov: 56 }; }, { cut: true, raw: true });
        await fadeTo('#000', 0, 0.7); sfx('whoosh'); title('The Golden Gate Bridge', 'Not on the itinerary', 2.8).catch(() => {});
        await tween(8.5, u => { gu = u; bt.position.z = lerp(80, -75, u); }, u => u);   // straight under the span
        say('Jim Post', 'Okay. Fine. San Francisco is lovely. Now, south!'); await sleep(1.4); hush(); await toGlobe(); }
      // 3. down the coast to Panama
      await leg(via([[-122.6, 37.8], [-124.5, 33], [-118, 24], [-108, 15], [-97, 9.5], [-87, 6], [-82, 5], [-79, 7.4], [-79.4, 8.6]], 14), 6.0, 5.8, 12, 5.8);
      showPlace('PANAMA CANAL'); sfx('hit'); say('Jim Post', 'The Panama Canal. A shortcut made of locks and patience.'); await sleep(1.8); place.material.opacity = 0;
      { const sc = skyScene('#2d7fd0', '#cfe9f5', 0xbfe0ee, 0.0022); sc.add(new THREE.HemisphereLight(0xffffff, 0x3a5a3a, 1.9)); const dl = new THREE.DirectionalLight(0xfff0d0, 2.8); dl.position.set(60, 90, 40); sc.add(dl);
        const lk = makeLock(); sc.add(lk); const U = lk.userData; const bt = makeCrewBoat(); sc.add(bt); bt.position.set(0, -0.15, -62); let ph = 0, lvl = 0, pz = -62;
        frame(() => { U.setW(U.chamber, lvl * 8); bt.position.y = -0.15 + (pz > -16 && pz < 22 ? lvl * 8 : pz >= 22 ? 8 : 0) + Math.sin(T * 2.4) * 0.05; U.ship.position.z = 80 - Math.max(0, T - 0) % 200 * 0 - (T * 1.2) % 40; U.mules.forEach((m, i) => { m.position.z = bt.position.z - 4; }); return !live || curScene !== sc; });
        await toMini(sc);
        shot(() => ph < 2 ? { p: V(9, 7 + lvl * 8, bt.position.z - 18), l: V(0, 2 + lvl * 8, bt.position.z + 12), fov: 62 } : ph === 2 ? { p: V(-4, 30, -2), l: V(0, 4 + lvl * 8, 4), fov: 60 } : { p: V(10, 13 + 4, bt.position.z - 16), l: V(0, 9, bt.position.z + 14), fov: 62 }, { cut: true, raw: true });
        await fadeTo('#000', 0, 0.7); sfx('whoosh'); title('The Panama Canal', 'Eight metres up, no elevator', 2.8).catch(() => {});
        U.g1.position.y = -18; await sleep(0.2);
        await tween(2.6, u => { pz = lerp(-62, -6, u); bt.position.z = pz; }, ease);               // into the lock
        ph = 1; await tween(0.8, u => { U.g1.position.y = lerp(-18, 4, u); }, ease); say('Jim Post', 'Hold on. We are being lifted by science.');   // the rear gate closes
        ph = 2; await tween(3.2, u => { lvl = u; }, u => u);                                        // the water rises
        await tween(0.8, u => { U.g2.position.y = lerp(4, -22, u); }, ease); sfx('good');           // the front gate opens
        ph = 3; await tween(3.0, u => { pz = lerp(-6, 60, u); bt.position.z = pz; }, ease);
        say('Jim Post', 'Pacific to Atlantic in one afternoon. Next stop, the big city!'); await sleep(1.2); hush(); await toGlobe(); }
      // 4. up the Atlantic to New York City
      await leg(via([[-79.9, 9.5], [-79.9, 11], [-77.5, 14], [-75.5, 17], [-74.4, 19.4], [-73.6, 21.5], [-71, 25], [-69, 30], [-70.5, 35], [-72.5, 39], [-73.8, 40.4]], 12), 6.0, 5.8, 12, 6.4);
      nyc.material.opacity = 1; sfx('hit'); say('Jim Post', 'New York City. Pizza, bagels, and one extremely brave rat.'); await sleep(1.6); hush();
      await fadeTo('#fff', 1, 0.7);
    }

    /* ===== 6. New York ===== */
    if (at('park')) {
      stageNow = 'nyc';
      const ns = new THREE.Scene(); setScene(ns); curScene = ns;
      const skyC = document.createElement('canvas'); skyC.width = 4; skyC.height = 256; const sg = skyC.getContext('2d'), gr = sg.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#0e1230'); gr.addColorStop(0.55, '#5b3a6e'); gr.addColorStop(0.85, '#f08a5a'); gr.addColorStop(1, '#ffc98a'); sg.fillStyle = gr; sg.fillRect(0, 0, 4, 256);
      ns.background = new THREE.CanvasTexture(skyC); ns.fog = new THREE.FogExp2(0x8a5a78, 0.0016);
      ns.add(new THREE.HemisphereLight(0xffc9a0, 0x2a3350, 1.5)); const dl = new THREE.DirectionalLight(0xffd2a0, 2.4); dl.position.set(-60, 40, 80); ns.add(dl); if (Q() >= 1) ns.environment = skyEnv(); if (Q() >= 2 && env.shadowsOn && env.shadowsOn()) sunShadow(dl, 48, 240);
      const water = makeWater(); water.position.y = -0.2; ns.add(water); frame(() => { water.userData.mat.uniforms.uT.value = T; return !live; });
      { const sp = []; for (let k = 0; k < 700; k++) { const a = Math.random() * 6.283, e = 0.12 + Math.random() * 0.8, r = 900; sp.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r - 400); } const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.8, fog: false, depthWrite: false })); stars.renderOrder = -1; ns.add(stars); }
      const lib = makeLiberty(); ns.add(lib); ns.add(makeSkyline()); if (Q() >= 2 && env.shadowsOn && env.shadowsOn()) shadowize(lib);
      const lampL = new THREE.PointLight(0xffc870, 700, 90); lampL.position.set(0, 26, 22); ns.add(lampL);
      const fl = lib.userData.flame; frame((dt, t) => { fl.material.opacity = 0.85 + Math.sin(t * 13) * 0.1; fl.scale.set(9 + Math.sin(t * 9) * 0.8, 11 + Math.sin(t * 7) * 1, 1); return !live; });
      // the boat arrives past the statue
      if (boat) { ns.add(boat); ns.add(jet); const jimN = jimSeat; if (jimN) jet.add(jimN); boat.position.set(-120, -0.15, 66); boat.rotation.y = Math.PI / 2 + 0.1; boat.rotation.z = 0; const b2 = V(1, 0, -0.1).normalize(); jet.rotation.y = boat.rotation.y; }
      const cast = [];
      const nycPos = i => { const row = Math.floor(i / 8), col = i % 8, n = 8, ang = (col - (n - 1) / 2) * 0.27; return [Math.sin(ang) * (9 + row * 2.8) , 14.5 + Math.cos(ang) * (9 + row * 2.8) * 0.45 + row * 2]; };
      const crowd = [...D.cast.filter(c => !win || !isWin(c.id)), ...jurors];
      crowd.forEach((p, i) => { const [x, z] = nycPos(i); const a = makeActor('n-' + p.id, p.color, p.look, x, z, 4.8, 0, ns); a.yaw = 0; a.av.visible = false; cast.push(a); });
      const wns = wins.map((x, i) => makeActor('n-win' + i, x.color, fdOf(x.id).look, offs(i, wins.length, 2.2), 17.5, 4.8, 0, ns)), wn = wns[0];
      if (Q() >= 2 && env.shadowsOn && env.shadowsOn()) { cast.concat(wns).forEach(a2 => shadowize(a2.av)); } wns.forEach((a, i) => { a.av.visible = false; a.hold(wins[i].color); a.pose({ rx: -3.0, rz: -0.12 }); });
      cine.fov = 55;
      if (boat) {
        shot(() => ({ p: V(-26, 3.0, 74), l: V(-8, 22, 0), fov: 62 }), { cut: true });
        await fadeTo('#fff', 0, 0.9);
        await title('Lady Liberty', '', 2.2).catch(() => {});
        say('Jim Post', 'Look who is watching over the harbor.'); sfx('good');
        const tb = jet.position;
        await tween(7.5, u => { boat.position.x = lerp(-120, -4, easeOut(u)); boat.position.z = 66 - u * 8; boat.rotation.y = Math.PI / 2 + 0.1 - u * 0.5; jet.position.copy(boat.position).addScaledVector(V(Math.sin(boat.rotation.y), 0, Math.cos(boat.rotation.y)), boat.userData.len / 2 + 14).setY(-0.2); jet.rotation.y = boat.rotation.y; }, u => u);
        hush();
        await fadeTo('#000', 1, 0.6);
      } else { cine.pos.set(0, 5, 40); await fadeTo('#000', 1, 0.2); }
      if (at('nyc')) { await montage(legends); setScene(ns); curScene = ns; hostMan.visible = false; await fadeTo('#000', 1, 0.5); }
      stageNow = 'party';
      // everyone at the base of the statue
      for (const a of cast.concat(wns)) a.av.visible = true; if (boat) { boat.visible = false; jet.visible = false; }
      shot(() => ({ p: V(0, 6.4, 33), l: V(0, 9, 16), fov: 58 }), { cut: true });
      await fadeTo('#000', 0, 0.9);
      if (!late) {
      hit('impact'); mood(3); await jim(tie ? 'Ladies and gentlemen: your Sole Survivors.' : 'Ladies and gentlemen: your Sole Survivor.', 2.6); hush();
      shot(() => ({ p: V(0, 5.0, 25), l: V(0, 8.5, 16.5), fov: 52 }), { rate: 1.3 });
      cast.forEach(a => { a.pose(null); }); sfx('win');
      wns.forEach(a => a.pose({ rx: -3.0, rz: -0.12 }));
      await sleep(1.0);
      for (const a of cast) { a.clap = 1; a.ph = Math.random() * 6; }
      const burst = (p, col) => { for (let i = 0; i < 80; i++) { const a = Math.random() * 6.283, e = Math.acos(2 * Math.random() - 1), sp = 14 + Math.random() * 12; spawn(p, { color: col, add: true, life: 1.8 + Math.random(), a: 1.6, b: 0.2, v: V(Math.sin(e) * Math.cos(a) * sp, Math.cos(e) * sp, Math.sin(e) * Math.sin(a) * sp), g: -9, op: 1 }); } sfx('pop'); };
      let nb = 0; frame((dt, t) => { nb += dt; if (nb > 0.55) { nb = 0; burst(V((Math.random() - 0.5) * 80, 62 + Math.random() * 40, -10 - Math.random() * 40), [0xffd966, 0xff5a8a, 0x66d9ff, 0xa3ff8a, 0xffffff][Math.floor(Math.random() * 5)]); } return !live; });
      let clapS = 0; frame((dt) => { clapS += dt; if (clapS > 0.26) { clapS = 0; sfx('tap'); } return T > 1e9; });
      await jim(win ? (tie ? `${winNames} raise their torches one last time.` : `${win.name} raises the torch one last time.`) : 'Our winner raises the torch one last time.', 3.4);
      shot(() => ({ p: V(0, 24, 40), l: V(3, 56, 0), fov: 60 }), { rate: 0.9 });
      sfx('magic'); await sleep(3.0);
      shot(() => ({ p: V(-5, 6.5, 33), l: V(-3, 8, 17), fov: 56 }), { rate: 1.3 });
      await sleep(1.2);
      // the shark's other victim, on crutches
      const vic = facts_.victim, vi = vic ? crowd.findIndex(p => p.id === vic.id) : -1, vA = vi >= 0 ? cast[vi] : null;
      if (vA) { addCrutches(vA); shot(() => ({ p: V(vA.x - 1.5, 6.4, vA.z + 6.5), l: V(vA.x, 6.0, vA.z), fov: 46 }), { rate: 1.6 }); say('Jim Post', `${vic.name} made it. On crutches. A shark cannot stop a juror from clapping.`); sfx('good'); await sleep(3.6); }
      // a seagull steals a hat
      const hatP = facts_.hat, hi = hatP ? crowd.findIndex(p => p.id === hatP.id) : -1, hA = hi >= 0 && cast[hi] !== vA ? cast[hi] : null;
      if (hA) {
        const hat = new THREE.Group(); hat.add(mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.1, 12), std(0xf2d36b), 0, 0.04, 0, false)); hat.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.018, 16), std(0xf2d36b), 0, -0.01, 0, false)); hat.position.set(0, 0.14, 0); hA.av.userData.head.add(hat);
        const bird = makeBird(); add(bird); const tgt = V(hA.x, 4.8 + 2.35, hA.z);
        shot(() => ({ p: V(hA.x + 2.5, 6.8, hA.z + 6), l: V(hA.x, 6.6, hA.z), fov: 46 }), { rate: 2.0 }); sfx('whoosh');
        bird.position.set(tgt.x + 40, tgt.y + 14, tgt.z + 10);
        frame(() => { bird.userData.wings[0].rotation.z = Math.sin(T * 22) * 0.6; bird.userData.wings[1].rotation.z = -Math.sin(T * 22) * 0.6; return !bird.parent; });
        await tween(2.4, u => { bird.position.lerpVectors(V(tgt.x + 40, tgt.y + 14, tgt.z + 10), tgt.clone().add(V(0.3, 0.45, 0)), easeOut(u)); bird.lookAt(tgt); });
        bird.attach(hat); hat.position.set(0, 0.3, 0.3); hA.cheer = 1; hA.clap = 0; sfx('hit'); say(hatP.name, 'MY HAT!');
        await tween(2.6, u => { bird.position.lerpVectors(tgt, V(tgt.x - 50, tgt.y + 22, tgt.z - 14), easeIn(u)); bird.lookAt(V(tgt.x - 60, tgt.y + 30, tgt.z - 20)); });
        hA.cheer = 0; hA.clap = 1; dropObj(bird); hush();
      }
      // the snuffed get arrested
      const lost = D.cast.filter(c => !win || !isWin(c.id)), lostA = lost.map(c => cast[crowd.findIndex(p => p.id === c.id)]).filter(Boolean);
      if (lostA.length) {
        facts_.arrested = lost.map(c => c.name);
        shot(() => ({ p: V(-4, 9, 40), l: V(-6, 5.5, 20), fov: 58 }), { rate: 1.2 });
        mood(1); await jim('And now, a quick word about those snuffed torches.', 2.6);
        const pb = makePoliceBoat(); ns.add(pb); pb.position.set(-110, -0.1, 25); pb.rotation.y = Math.PI / 2; sfx('bad');
        frame(() => { const f = Math.sin(T * 16) > 0; pb.userData.red.material.opacity = f ? 1 : 0.1; pb.userData.blue.material.opacity = f ? 0.1 : 1; return !pb.parent; });
        const sirenId = setInterval(() => { if (live && !aborted) sfx('bad'); }, 900); ivs.push(sirenId);
        await tween(3.6, u => { pb.position.x = lerp(-110, -27, easeOut(u)); }, u => u);
        const copN = Math.min(6, Math.max(2, lostA.length));
        const cops = []; for (let i = 0; i < copN; i++) { const c = makeActor('cop' + i, '#1b3a7a', { build: i % 2 ? 'f' : 'm', skin: i % 3, hair: 4, hairColor: 3 }, -17, 16 + i * 1.3, 4.8, Math.PI / 2, ns); c.av.userData.head.add(makeCap()); cops.push(c); }
        say('NYPD', 'Nobody move. Okay, you can keep clapping.'); await sleep(2.4);
        const dock = V(-17.5, 0, 20);
        shot(() => ({ p: V(-2, 8.5, 38), l: V(-8, 5.5, 20), fov: 58 }), { rate: 1.6 });
        await Promise.all(lostA.map((L2, i) => cops[i % cops.length].walk(L2.x - 1.1, L2.z + 0.2 + (i >= cops.length ? 0.9 : 0), 3.6).catch(e => { if (e === ABORT) throw e; })));
        lostA.forEach(L2 => { L2.clap = 0; L2.pose({ lx: -2.9, rx: -2.9, lz: 0.15, rz: -0.15 }); }); sfx('bad');
        say('The snuffed', 'But I only needed one more vote! This is a witch hunt!'); await sleep(2.8);
        say('NYPD', 'Alright, everyone into the harbor!'); sfx('bad');
        const slots = lostA.map((L2, i) => V(dock.x, 0, 14 + i * 1.5));
        await Promise.all([...lostA.map((L2, i) => L2.walk(slots[i].x, slots[i].z, 2.8)), ...cops.slice(0, lostA.length).map((c, i) => c.walk(slots[i].x + 1.3, slots[i].z, 3.0))]);
        shot(() => ({ p: V(-4, 9, 36), l: V(-24, 3.5, 16), fov: 60 }), { rate: 1.8 });
        hush(); mood(2); say('NYPD', 'ONE. TWO. THREE!'); sfx('whoosh'); await sleep(1.6);
        // (actors are positioned from x, z, gy and bounce every frame, so the throw drives those, not av.position)
        const from = lostA.map(L2 => ({ x: L2.x, z: L2.z, gy: L2.gy })), to = lostA.map((L2, i) => ({ x: -27 - (i % 3) * 2.6, z: 10 + i * 2.2 })), SEA = -0.83;
        lostA.forEach(L2 => L2.pose({ lx: -3.1, rx: -3.1, lz: 0.6, rz: -0.6 }));
        await tween(1.9, u => { lostA.forEach((L2, i) => { const k = Math.min(1, Math.max(0, (u * 1.6 - i * 0.12))); L2.x = lerp(from[i].x, to[i].x, k); L2.z = lerp(from[i].z, to[i].z, k); L2.gy = lerp(from[i].gy, SEA, k * k); L2.bounce = Math.sin(k * Math.PI) * 9; L2.av.rotation.z = k * 6.28 * (i % 2 ? 1 : -1); L2.av.rotation.x = k * 3.5; }); }, u => u);
        sfx('boom'); lostA.forEach((L2, i) => { const q2 = V(to[i].x, -0.1, to[i].z); for (let n = 0; n < 28; n++) { const a2 = Math.random() * 6.283, v2 = 2 + Math.random() * 5; spawn(q2, { color: 0xcfeaff, add: true, life: 1.2 + Math.random(), a: 1.4, b: 0.3, v: V(Math.cos(a2) * v2, 5 + Math.random() * 8, Math.sin(a2) * v2), g: -14, op: 0.8 }); } L2.av.rotation.x = 0; L2.av.rotation.z = 0; L2.yaw = Math.PI / 2; L2.bounce = 0; });
        say('The snuffed', 'BLUB… BLUB… I REGRET NOTHING!'); window.__lp = () => lostA.map(L => [L.x, L.gy, L.z, L.av.visible]);
        shot(() => ({ p: V(-8, 7, 34), l: V(-27, 0.5, 16), fov: 62 }), { cut: true, rate: 1.6 });
        const bobUntil = { on: true };
        frame(() => { if (!bobUntil.on) return true; lostA.forEach((L2, i) => { L2.gy = SEA; L2.bounce = 0.2 + Math.sin(T * 3 + i) * 0.12; L2.av.rotation.z = Math.sin(T * 2.4 + i) * 0.12; L2.pose({ lx: -2.8 + Math.sin(T * 7 + i) * 0.5, rx: -2.8 - Math.sin(T * 7 + i) * 0.5, lz: 0.5, rz: -0.5 }); }); return false; });
        cops.forEach(c => { c.cheer = 1; }); await sleep(2.4);
        shot(() => ({ p: V(-14, 6, 44), l: V(-24, 3, 22), fov: 58 }), { rate: 1.6 });
        say('NYPD', 'Case closed. Enjoy the fireworks.'); sfx('bad');
        cops.forEach(c => { c.cheer = 0; });
        for (const c of cops) c.walk(dock.x - 2, 20, 3.4).catch(() => {});
        await sleep(2.0); for (const c of cops) c.av.visible = false;
        await tween(3.6, u => { pb.position.x = lerp(-27, -130, easeIn(u)); }, u => u); clearInterval(sirenId); dropObj(pb);
        hush();
      }
      // only in New York
      { const rat = makeRat(); add(rat); rat.position.set(-18, 4.8, 28); rat.rotation.y = 0;
        shot(() => ({ p: V(0, 7.5, 40), l: V(0, 5.5, 24), fov: 56 }), { rate: 1.4 });
        mood(1); say('Narrator', 'Only in New York: a rat with a slice of pizza.'); sfx('pop');
        await tween(4.2, u => { rat.position.set(lerp(-18, 18, u), 4.8 + Math.abs(Math.sin(u * 60)) * 0.12, 27.5 - u * 3); rat.rotation.y = 0; }, u => u); dropObj(rat); hush(); }
      // the pull back, the skyline, the title
      for (const a of cast) { a.clap = 0; a.cheer = 0; a.wave = 1; a.swingR = false; a.pose({ rx: 0, rz: 0 }); a.wave = 1; }
      if (vA) vA.wave = 0;
      mood(3); hit('riser'); sfx('win'); say('Jim Post', 'And that is our Final Tribal. …Or is it?');
      shot(() => ({ p: V(0, 26, 96), l: V(0, 34, 0), fov: 58 }), { rate: 0.8, raw: true });
      await sleep(3.2); hush();
      shot(() => ({ p: V(-36, 12, 78), l: V(70, 48, -230), fov: 56 }), { rate: 0.5, raw: true });
      await sleep(2.0);
      hit('impact'); await title(D.name, win ? `${tie ? 'Sole Survivors' : 'Sole Survivor'}: ${winNamesAmp}` : '', 3.6).catch(() => {});
      }
      // the Statue of Liberty becomes the winner
      if (win && from !== 'park') {
        stageNow = 'wave';
        const S = 22, PED = 27.4, eio = u => u * u * (3 - 2 * u);
        mood(2); say('Jim Post', tie ? 'Wait… the statue. Something is happening to the statue. Statues. Plural.' : 'Wait… the statue. Something is happening to the statue.'); sfx('magic');
        shot(() => ({ p: V(0, 44, 128), l: V(0, 50, 0), fov: 58 }), { rate: 1.6, raw: true }); await sleep(1.8);
        const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff0b0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); aura.position.set(0, 48, 3); add(aura, ns);
        const pillar = add(mesh(new THREE.CylinderGeometry(3, 11, 300, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), 0, 150, 0, false), ns);
        hit('riser'); mood(3);
        await tween(2.8, u => { aura.scale.setScalar(8 + u * u * 190); aura.material.opacity = Math.min(1, u * 1.7); pillar.material.opacity = u * 0.55; if (Math.random() < 0.7) sparks(V((Math.random() - 0.5) * 16, 28 + Math.random() * 40, (Math.random() - 0.5) * 8), 4, 0xfff0b0, 7); }, u => u);
        flash('#ffffff', 1.4, 1); hit('impact'); sfx('boom');
        lib.children.forEach(c => { if (c.position.y > 27.5) c.visible = false; });
        const gold = std(0xe9b838, { metalness: 0.85, roughness: 0.3 }); gold.emissive = new THREE.Color(0x4a3000);
        // every co-winner becomes a statue: the real one on the island, and an extra pedestal beside it for each other winner
        const xS = i => i === 0 ? 0 : (i % 2 ? 1 : -1) * 27 * Math.ceil(i / 2);
        const WS = wins.map((x, i) => {
          const g = makeActor('liberty-' + x.id, x.color, fdOf(x.id).look, xS(i), 0, 0, Math.PI, ns); g.x0 = xS(i);
          g.av.traverse(o => { if (o.isMesh) o.material = gold; });
          g.hold(x.color); g.pose({ rx: -3.05, rz: -0.12 }); g.av.scale.setScalar(S); g.gy = PED + 0.93 * (S - 1);
          if (i) add(mesh(new THREE.BoxGeometry(13, PED, 13), std(0x948f82, { roughness: 0.95 }), xS(i), PED / 2, 0, false), ns);
          const cv = document.createElement('canvas'); cv.width = 512; cv.height = 380; const g2 = cv.getContext('2d');
          g2.fillStyle = '#948f82'; g2.fillRect(0, 0, 512, 380); for (let q = 0; q < 900; q++) { g2.fillStyle = `rgba(${60 + Math.random() * 80},${55 + Math.random() * 80},${50 + Math.random() * 70},.18)`; g2.fillRect(Math.random() * 512, Math.random() * 380, 3, 3); }
          g2.textAlign = 'center'; g2.textBaseline = 'middle';
          const carve = (txt, y, size) => { let fs = size; g2.font = `700 ${fs}px Georgia, serif`; while (g2.measureText(txt).width > 450 && fs > 24) { fs -= 3; g2.font = `700 ${fs}px Georgia, serif`; } g2.fillStyle = 'rgba(255,255,255,.55)'; g2.fillText(txt, 257, y + 3); g2.fillStyle = '#2b2722'; g2.fillText(txt, 256, y); };
          carve('SOLE SURVIVOR', 70, 44); carve(x.name.toUpperCase(), 190, 78); carve((D.name || '').toUpperCase(), 310, 34);
          const ptex = new THREE.CanvasTexture(cv); ptex.colorSpace = THREE.SRGBColorSpace;
          const plate = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 8.5), new THREE.MeshStandardMaterial({ map: ptex, roughness: 0.95 })); plate.position.set(xS(i), 19.8, 7.6); add(plate, ns);
          return g;
        });
        const ws = WS[0];
        const spot = new THREE.PointLight(0xffe2a0, 900, 160); spot.position.set(0, 55, 30); add(spot, ns);
        await tween(1.6, u => { aura.material.opacity = 1 - u; pillar.material.opacity = 0.55 * (1 - u); aura.scale.setScalar(200 + u * 120); }, u => u);
        sfx('win'); say('Jim Post', tie ? `${winNames}. Sole Survivors. Forever.` : `${win.name}. Sole Survivor. Forever.`);
        shot(() => ({ p: V(Math.sin(T * 0.25) * 40, 36, 124 + Math.cos(T * 0.25) * 8), l: V(0, 52, 0), fov: 62 }), { rate: 1.2, raw: true }); await sleep(4.2);
        say('Jim Post', '…is it moving?!'); sfx('pop');
        await Promise.all(WS.map(g => g.turn(Math.PI / 2, 1.3))); await sleep(0.5);
        let wading = true, tt = 0, nextStep = 0;
        frame(dt => {
          if (!wading) return true; tt += dt;
          for (const g of WS) { const gx = g.x - g.x0, k = Math.min(1, Math.max(0, (gx - 12) / 16)), sink = gx > 38 ? Math.min(10, (gx - 38) * 0.45) : 0; g.gy = lerp(PED, 0, eio(k)) + 0.93 * (S - 1) - sink; }
          if (tt > nextStep && ws.mv > 0.5) { nextStep = tt + 0.85; sfx('boom'); if (ws.x > 30) for (const g of WS) sparks(V(g.x + 2, 1, 0), 26, 0xcfeaff, 12); }
          return false;
        });
        shot(() => ({ p: V(ws.x * 0.42, 42, 150), l: V(ws.x * 0.7 + 4, 38, 0), fov: 60 }), { rate: 1.2, raw: true });
        hit('riser'); mood(3);
        say('Jim Post', 'Lady Liberty never did that. Walk it off, champ!');
        await Promise.all(WS.map(g => g.walk(72 + g.x0, 0, 6.2)));
        say('Jim Post', tie ? 'Are they… going into the ocean?' : 'Is he… going into the ocean?'); WS.forEach(g => g.walk(140 + g.x0, 0, 5.4).catch(() => {}));
        const wv = new THREE.Group(), wmat = new THREE.MeshBasicMaterial({ color: 0x2a7fc8, transparent: true, opacity: 0.9, side: THREE.DoubleSide, fog: false });
        const wbody = new THREE.Mesh(new THREE.BoxGeometry(26, 1, 620), wmat), crest = new THREE.Mesh(new THREE.BoxGeometry(9, 5, 620), new THREE.MeshBasicMaterial({ color: 0xf2fbff, side: THREE.DoubleSide, fog: false }));
        wv.add(wbody, crest); add(wv, ns); wv.position.set(260, 0, 0);
        shot(() => ({ p: V(28, 48, 150), l: V(70, 40, 0), fov: 62 }), { rate: 1.4, raw: true });
        await sleep(2.2); sfx('boom'); hit('impact'); say('Jim Post', 'TIDAL WAVE!');
        let faded = false;
        await tween(6.0, u => { const e = eio(u), h = lerp(2, 170, Math.min(1, u * 1.5)); wv.position.x = lerp(260, -150, e); wbody.scale.y = h; wbody.position.y = h / 2; crest.position.set(-12, h + 1, 0); if (!faded && u > 0.55) { faded = true; fadeTo('#1b6fb4', 1, 1.0); } if (Math.random() < 0.5) sparks(V(wv.position.x - 14, h * 0.8, (Math.random() - 0.5) * 120), 3, 0xe8f7ff, 10); }, u => u);
        wading = false; hush(); sfx('boom');
        await sleep(0.8);
      }
      if (win) {
        stageNow = 'park';
        hook(''); if (from !== 'park') { say('Jim Post', 'Let us get dry. The network says we are live in three, two, one…'); sfx('whoosh'); await sleep(2.8); hush(); }
        try { await checkReveal(win, D.finalists.find(f => f.id === win.id), jurors, wins.slice(1)); } catch (e) { if (e === ABORT) throw e; console.error('checkReveal', e); window.__ckErr = String(e && e.stack || e); }
        // ---- the walk through the park ----
        hook('Stay for the credits: thank-yous, parting words and one last surprise');
        mood(4); hit('riser');
        const park = makePark(); setScene(park); curScene = park; hostMan.visible = false;
        const everyone = [...D.cast, ...jurors].filter((p, i, arr) => arr.findIndex(q2 => q2.id === p.id) === i);
        // the park path is about 290 long: slow the walk when the credits run long, so nobody reaches the end of the path before the credits do
        const nCards = 4 + jurors.length + Math.max(0, D.cast.length - wins.length) + wins.length - 1, cd0 = nCards > 14 ? 1.7 : 2.3, estT = 14 + nCards * 0.7 + jurors.reduce((t, j) => t + ((j.words || '').trim() ? Math.min(11, Math.max(cd0, 1.6 + (j.words || '').trim().length * 0.055)) : cd0), 0) + (nCards - jurors.length) * cd0, pscale = Math.min(1, 260 / (2.45 * estT));
        const walkers = everyone.map((p, i) => {
          const fdp = D.finalists.find(ff => ff.id === p.id), pair = i >> 1, side = i % 2 ? 1 : -1, off = (pair % 4 - 1.5) * 2.4 + side * 0.7 + (Math.floor(pair / 4) * 0.5);
          const z0 = 38 - pair * 1.6 - (i % 2) * 0.8, a = makeActor('park-' + p.id, p.color, (fdp && fdp.look) || p.look, pathX(z0) + off, z0, 0.01, Math.PI, park);
          a.off = off; a.z0 = z0; a.sp = (2.3 + (pair % 3) * 0.14) * pscale; a.kind = i % 4; a.ph2 = Math.random() * 6; a.p = p;
          if (a.kind !== 3) { const cup = cupOf(); a.av.userData.armsG[1].add(cup); cup.position.set(0, -0.56, 0.09); a.pose({ rx: -1.35, rz: -0.12 }); }
          if (park.userData.sun) shadowize(a.av);
          return a;
        });
        const run = async (a, i) => { for (let k = 1; k <= 44 && live; k++) { const z = a.z0 - k * 6.5; try { await a.walk(pathX(z) + a.off + Math.sin(k * 1.3 + i) * 0.7, z, a.sp); } catch (e) { return; } } };
        walkers.forEach((a, i) => { run(a, i); });
        frame(() => {
          if (!live || curScene !== park) return true;
          if (park.userData.gU) park.userData.gU.value = T;
          if (park.userData.sun) { const c2 = centre(), sn = park.userData.sun; sn.target.position.copy(c2); sn.position.copy(c2).add(V(45, 32, -70)); sn.target.updateMatrixWorld(); }
          walkers.forEach((a, i) => {
            const ph = a.ph2;
            a.bounce = a.kind === 1 ? Math.abs(Math.sin(T * 6.2 + ph)) * 0.2 : 0;                       // the skippers
            if (a.kind === 1) { a.step += 0.05; }
            const laugh = Math.max(0, Math.sin(T * 0.8 + ph * 2) - 0.55) * 2.2;                             // everyone laughs in turns
            a.hx = a.kind === 3 ? -laugh * 0.2 * Math.sin(T * 16) : (Math.max(0, Math.sin(T * 0.7 + ph * 3)) > 0.8 ? -0.35 : 0);   // laughing heads, and the sips
            a.bounce += laugh * Math.abs(Math.sin(T * 15 + ph)) * 0.05;
          });
          return false;
        });
        const centre = () => { const c = V(0, 0, 0); walkers.forEach(a => { c.x += a.x; c.z += a.z; }); return c.multiplyScalar(1 / walkers.length); };
        let zoomK = 0;
        const views = [
          () => { const c = centre(); return { p: c.clone().add(V(4, 1.5, 11)), l: c.clone().add(V(0, 1.5, -6)), fov: 58 }; },
          () => { const c = centre(); return { p: c.clone().add(V(12, 2.1, 3)), l: c.clone().add(V(0, 1.6, -1)), fov: 56 }; },
          () => { const c = centre(); return { p: c.clone().add(V(-2, 1.2, -13)), l: c.clone().add(V(0, 1.5, 0)), fov: 54 }; },
          () => { const c = centre(); return { p: c.clone().add(V(-11, 2.4, 6)), l: c.clone().add(V(0, 1.6, -2)), fov: 56 }; },
          () => { const c = centre(); return { p: c.clone().add(V(0, 10, 17)), l: c.clone().add(V(0, 1.4, -6)), fov: 58 }; }];
        let vi = 0; shot(views[0], { cut: true, rate: 1.1, raw: true });
        await fadeTo('#1b6fb4', 0, 2.6);
        const names = [{ n: D.name || 'Final Tribal', s: 'A season of' }];
        const jr = jurors.map(j => ({ n: j.name, s: 'Thank you', m: (j.words || '').trim() })), fn = D.cast.filter(c => !isWin(c.id)).map(c => ({ n: c.name, s: 'Thank you' }));
        const cards = [...names, ...jr, ...fn, ...wins.map(x => ({ n: x.name, s: 'Your Sole Survivor' })), { n: 'Jim Post', s: 'Hosted by' }];
        const dur = cards.length > 14 ? 1.5 : 2.1, durOf = cd => cd.m ? Math.min(11, Math.max(dur, 1.6 + cd.m.length * 0.055)) : dur;
        // credits: the camera goes to each person in turn, with "Thank you", their name and any parting words
        {
          const names = [{ n: D.name || 'Final Tribal', s: 'A season of' }];
          const NOPARTING = 'I have no parting words. I\u2019m me. Is that enough?', jr = jurors.map(j => ({ n: j.name, s: 'Thank you', m: (j.words || '').trim() || NOPARTING, id: j.id })), fn = D.cast.filter(c => !isWin(c.id)).map(c => { const fd0 = fdOf(c.id); return { n: c.name, s: 'Thank you', m: ((fd0 && fd0.parting) || c.parting || c.words || '').trim() || NOPARTING, id: c.id }; });
          const winCards = wins.map(l => ({ n: l.name, s: tie ? 'One of your Sole Survivors' : 'Your Sole Survivor', id: l.id }));
          const cards = [...names, ...jr, ...fn, ...winCards, { n: 'Every single step', s: 'Made possible by' }, { n: 'Jim Post', s: 'Hosted by' }];
          const dur = cards.length > 14 ? 1.7 : 2.3, durOf = cd => cd.m ? Math.min(11, Math.max(dur, 1.6 + cd.m.length * 0.055)) : dur;
          for (let i = 0; i < cards.length; i++) {
            const cd = cards[i], w = cd.id != null ? walkers.find(a => a.p && a.p.id === cd.id) : null;
            if (w) shot(() => { const yw = w.yaw || 0; return { p: V(w.x + Math.sin(yw) * 5.3 + 0.6, 1.55, w.z + Math.cos(yw) * 5.3), l: V(w.x, 1.5, w.z), fov: 46 }; }, { cut: true, rate: 9, raw: true });
            else { vi = (vi + 1) % views.length; shot(views[vi], { rate: 1.4, raw: true }); }
            await credit(cd.n, cd.s, durOf(cd), cd.m || ''); if (!live) break;
          }
        }
        // the long pull-back
        mood(4); hush();
        const endLine = credit('…and the steps will keep on coming.', '', 4.4);
        shot(() => { const c = centre(), k = zoomK; return { p: c.clone().add(V(8 * k, 5 + k * 52, 18 + k * 100)), l: c.clone().add(V(0, 4 + k * 32, -20 - k * 80)), fov: 56 - k * 4 }; }, { rate: 1.6, raw: true });
        // somewhere far below, a tiger has noticed the group. The camera does not.
        (async () => {
          await sleep(1.6);
          const vi2 = Math.floor(Math.random() * walkers.length), v = walkers[vi2]; if (!v) return; walkers.splice(vi2, 1);
          const c0 = centre(), side = v.x >= c0.x ? 1 : -1, tg = makeTiger(); add(tg);
          const start = V(v.x + side * 34, 0, v.z - 8), legs = tg.userData.legs; v.tx = null; v.pend = null; v.bounce = 0; v.hx = 0;
          const stride = (k, sp) => { legs.forEach((l, i) => { l.rotation.x = Math.sin(k * sp + (i % 2 ? Math.PI : 0)) * 0.7; }); tg.userData.tail.rotation.y = Math.sin(k * 3) * 0.4; };
          tg.position.copy(start);
          if (location.hash.includes('tigercam')) shot(() => ({ p: tg.position.clone().add(V(9, 3.2, 6)), l: tg.position.clone().add(V(0, 1, 0)), fov: 55 }), { cut: true, raw: true });
          let ps = V(0, 0, 0), hd = 0;
          await tween(2.6, u => { const tp = V(v.x, 0, v.z); ps.copy(start).lerp(tp, u); const dx = tp.x - ps.x, dz = tp.z - ps.z; hd = Math.atan2(dx, dz); tg.position.copy(ps); tg.rotation.y = hd; stride(T, 16); tg.position.y = Math.abs(Math.sin(T * 8)) * 0.1 + (u > 0.9 ? Math.sin((u - 0.9) * 10 * Math.PI) * 0.9 : 0); }, u => u);
          // the grab, and the long drag into the trees
          const mouth = () => V(tg.position.x + Math.sin(hd) * 1.7, 0, tg.position.z + Math.cos(hd) * 1.7);
          v.drive = 14; const away = V(side * 0.92, 0, -0.4).normalize(); hd = Math.atan2(away.x, away.z); const t0 = T;
          await tween(6.5, u => { tg.position.addScaledVector(away, 0.1); tg.rotation.y = hd; stride(T, 12); tg.position.y = 0; const m = mouth(); v.x = m.x; v.z = m.z; v.gy = 0.15; v.yaw = hd + 1.2; v.roll = 1.45; v.pitch = 0.2; v.w.lz = -2.6; v.w.rz = 2.6; v.w.lx = -2.4 + Math.sin(T * 9) * 0.5; v.w.rx = 0; v.swingL = v.swingR = false; }, u => u);
          dropObj(tg); v.av.visible = false;
        })().catch(() => {});
        await tween(8.5, u => { zoomK = u * u * (3 - 2 * u); }, u => u);
        await endLine;
        await fadeTo('#fff3dc', 1, 2.2);
        // post-credits stinger, only for those who stayed
        hook(''); hush(); await fadeTo('#000', 1, 0.8);
        await credit('One more thing', 'After the credits', 2.6);
        await credit('And bought a very small boat', `${winNames} cashed the check${tie ? 's' : ''}`, 3.2);
        await credit('And the steps keep on coming… great', 'Somewhere, a step counter just ticked over', 3.4);
        // then the pep talk, for everybody who walks, runs or hauls
        await credit('Somebody has to carry the logs.', 'It is up to you', 3.2);
        await credit('Nobody is coming to carry the boat.', 'Lift your end', 3.2);
        await credit('Run when you want to. Walk when you cannot.', 'Never stop moving', 3.4);
        await credit('Your steps are not going to take themselves.', 'Take them anyway', 3.2);
        await credit('Soft today. Strong tomorrow. Step.', 'Stay hard', 3.2);
        await credit('See you next season', 'Thanks for staying to the end', 4.0);

        // ---- the last scene: a dream. Everyone is a child again, and Patsy has made her famous wings ----
        hook(''); hush(); mood(0); try { window.RYO && window.RYO.musicTo('hope'); } catch (e) { /* no sound */ }
        await fadeTo('#fff3dc', 1, 1.4);
        const bax = makeBaxter(); setScene(bax); curScene = bax; hostMan.visible = false;
        const kids = everyone.slice(0, 16), seatX = bax.userData.seatX, KS = 0.62;
        const kidAs = kids.map((p, i) => { const fdp = D.finalists.find(ff => ff.id === p.id), side = i % 2 ? 1 : -1, x = seatX[i >> 1], a = makeActor('baxter-' + p.id, p.color, (fdp && fdp.look) || p.look, x, side * 1.3, 0.58, side > 0 ? Math.PI : 0, bax);
          a.av.scale.setScalar(KS); a.leg = [-1.45, -1.45]; a.ph2 = Math.random() * 6; a.pose({ lx: -0.55, lz: 0.12, rx: -1.5 }); a.eat = true;
          const w = new THREE.Group(); w.add(mesh(new THREE.SphereGeometry(0.075, 8, 6), std(0xb8571f), 0, 0, 0, false)); w.children[0].scale.set(1.5, 0.85, 1); w.add(mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.1, 6), std(0xf4ecd8), 0.12, 0, 0, false)); a.av.userData.armsG[1].add(w); w.position.set(0, -0.56, 0.09); return a; });
        const patsy = makeActor('baxter-patsy', '#f0a8bc', { build: 'f', skin: 1, hair: 1, hairColor: 5 }, 4.3, 0.1, 0.01, -Math.PI / 2, bax);
        try { const u = patsy.av.userData.upper, ap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.04), new THREE.MeshStandardMaterial({ color: 0xf7ecd6 })); ap.position.set(0, 0.28, 0.2); u.add(ap); const st = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.045), new THREE.MeshStandardMaterial({ color: 0xd8527a })); st.position.set(0, 0.42, 0.2); u.add(st); } catch (e) { /* rig changed */ }
        patsy.pose({ lx: -1.3, rx: -1.3, lz: 0.2, rz: -0.2 });
        let dk = 0, flap = 0, cheerK = 0;
        frame(() => { if (curScene !== bax) return true; const t = T; kidAs.forEach((a, i) => { if (!a.eat) return; const ph = a.ph2; a.w.rx = -1.55 + Math.sin(t * 2.2 + ph) * 0.62; a.bounce = Math.sin(t * 3 + ph) * 0.012; if (flap > 0) { a.w.lz = -2.2 + Math.sin(t * 11 + i) * 0.5; a.w.rz = 2.2 - Math.sin(t * 11 + i) * 0.5; a.w.lx = a.w.rx = 0; } }); const m = bax.userData.motes; if (m) { const pos = m.geometry.attributes.position; for (let i = 0; i < pos.count; i++) { let y = pos.getY(i) + 0.003 + Math.sin(t + i) * 0.0008; if (y > 7) y = 0.2; pos.setY(i, y); pos.setX(i, pos.getX(i) + Math.sin(t * 0.4 + i) * 0.0014); } pos.needsUpdate = true; } });
        shot(() => { const k = dk, e = k * k * (3 - 2 * k); return { p: V(lerp(13, 5.8, e), lerp(3.4, 1.5, e), lerp(14, 6.6, e)), l: V(lerp(0, 1.4, e), lerp(2.4, 0.95, e), lerp(-4, 0, e)), fov: lerp(52, 44, e) }; }, { cut: true, raw: true, rate: 1.1 });
        await sleep(0.2); fadeTo('#fff3dc', 0, 3.6); hook('Baxter Street, South Boston · a long, long time ago');
        tween(15, u => { dk = u; }, u => u);
        await sleep(3.4);
        say('Patsy', 'Eat up, my loves. There is plenty. Careful, they are hot.'); await sleep(4.4);
        say('Patsy', 'Wipe your hands, my loves. Nobody is going anywhere until every plate is clean.'); await sleep(4.6);
        hook(''); hush();
        // the long, soft close-up on Patsy
        const pc = () => V(patsy.x, 1.25, patsy.z);
        shot(() => ({ p: V(patsy.x - 3.2, 1.5, patsy.z + 5.4), l: V(patsy.x - 0.4, 1.25, patsy.z), fov: 42 }), { rate: 1.2, raw: true });
        patsy.pose({ lx: -0.1, lz: 0.25, rx: -0.4, rz: -0.25 }); mood(2);
        say('Patsy', 'When you grow up, these wings are gonna help you fly.'); await sleep(5.2);
        flap = 1; sfx('whoosh'); say('Patsy', 'They are gonna help you take big steps in life.'); await sleep(5.2);
        flap = 0; kidAs.forEach(a => { a.w.lz = 0.12; a.w.rz = -0.12; a.w.lx = -0.55; }); mood(3);
        const T0 = T;
        shot(() => ({ p: V(10, 2.2 + Math.min(1, (T - T0) / 9) * 9, 15 + Math.min(1, (T - T0) / 9) * 14), l: V(0, 1.4 + Math.min(1, (T - T0) / 9) * 6, 0), fov: 50 }), { rate: 0.9, raw: true });
        await sleep(4);
        await credit('Big steps.', 'Patsy’s famous wings', 4.2);
        await fadeTo('#fff3dc', 1, 2.6); await fadeTo('#000', 1, 1.6);
        // ---- the very last thing: each juror holds up their parchment (only when the host switched "show who voted for whom" on) ----
        try {
          const byJ = new Map((D.jurors || []).map(j => [j.id, j])), rows = (R || []).filter(r => r.jurorId && byJ.has(r.jurorId));
          if (rows.length) {
            const api = await stepsMontage(true), bub = html => { const b = q('fBub'); if (!b) return; if (!html) { b.classList.remove('on'); return; } b.innerHTML = html; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); };
            const rr = rngOf('vouch' + (D.seed || '')), LINES = ['Make it count, Jim.', 'Torches up. Egos down.', 'May the best fire win.', 'Do not hate the player. Hate the vote.', 'I came, I walked, I voted.', 'Count my vote twice. It is that good.', 'My vote is final. My snacks are not.', 'Sleep tight, losers.', 'Tag, {f}. You are it.', 'This one is for the wings.', 'Somebody call the vote. Oh wait, I did.', 'Now if you will excuse me, I have steps to take.', 'Let the best finalist win. Spoiler: {f}.', 'Hope {f} likes wings.', 'The tribe has spoken. I spoke first.', 'No refunds, no takebacks.'];
            const shuf = LINES.map(l => [rr(), l]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
            mood(2); hush(); hook('The jury, one last time');
            for (let i = 0; i < rows.length; i++) {
              const r = rows[i], j = byJ.get(r.jurorId), e = api.ENV[api.pick(j)](); api.go(e.sc);
              const a = makeActor('vo-' + i, j.color, j.look, 0, 1.2, 0.01, 0, e.sc); a.pose({ lx: -1.3, rx: -1.3, lz: 0.3, rz: -0.3 });
              const sc = makeScroll(r.finalistName, r.drawing); sc.userData.roll.visible = false; sc.userData.sheet.scale.y = 1; sc.scale.setScalar(1.12); sc.position.set(0, 1.12, a.z + 0.55); e.sc.add(sc); const ph = Math.random() * 6;
              frame(() => { if (curScene !== e.sc) return true; sc.rotation.z = Math.sin(T * 1.6 + ph) * 0.03; sc.position.y = 1.12 + Math.sin(T * 2.1 + ph) * 0.012; a.bounce = Math.sin(T * 2.4 + ph) * 0.01; });
              const t0 = T; shot(() => ({ p: V(Math.sin((T - t0) * 0.3) * 0.25, 1.5, 5.4 - Math.min(1, (T - t0) / 6) * 0.5), l: V(0, 1.5, 1.2), fov: 40 }), { cut: true, raw: true });
              await fadeTo('#000', 0, 0.45);
              const line = shuf[i % shuf.length].replace('{f}', r.finalistName), nm = esc(r.finalistName), jn = esc(j.name);
              bub(`<b>I vote for ${nm}.</b>`); speak(j.name, `I vote for ${r.finalistName}. My name is ${j.name}. ${line}`); sfx('pop'); await sleep(1.9);
              bub(`<b>I vote for ${nm}.</b>My name is ${jn}.`); await sleep(1.9);
              bub(`<b>I vote for ${nm}.</b>My name is ${jn}.<i>${esc(line)}</i>`); a.cheer = 0; await sleep(3.2);
              bub(''); hook(''); await fadeTo('#000', 1, 0.4); a.av.visible = false;
            }
          }
        } catch (e) { if (e === ABORT) throw e; console.error('vouch', e); }
        try { window.RYO && window.RYO.musicBack(); } catch (e) { /* no sound */ }
      } else await fadeTo('#000', 1, 1.6);
    }
    return 'done';
  }

  const hash = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; };
  const PARTING = ['I played with my whole heart. No regrets.', 'This island changed me. Thank you for the ride.', 'Whoever wins, make it count. I will be cheering.', 'I came here to play. I leave with great friends.', 'The tribe has spoken. The tribe also has great snacks.'];
  const CONF_FILLER = ["Hey. {n}. I was supposed to write a confessional. I did not. So I am just going to sit here, {where}, and look thoughtful.", "The editors asked for a confessional and all I gave them was silence. Enjoy the silence, from {where}.", "I am pretty boring, so I had nothing to say. But here I am, {where}, anyway. Dramatic music, please.", "Confessional count this season: zero. Strategy: also zero. Location: {where}. Vibes: immaculate.", "If you are wondering why you have not seen me all season, it is because I never gave the cameras anything. I am doing it now, from {where}.", "My edit is a blank screen. My edit is the invisible edit. Somewhere out there, an editor is crying. Hello from {where}.", "I did not submit a confessional. That was a bold move. It was also a lazy move. Mostly lazy. Greetings from {where}.", "Everyone else wrote paragraphs. I wrote nothing. I am the quiet one. I am also the one in {where}.", "They gave me a log, a camera and one chance to talk. I am spending it saying I have nothing to say.", "I could say I am playing a quiet game. The truth is I forgot. Please do not tell the jury. I am in {where}.", "This is a confessional about how I did not write a confessional. Very meta. Very Final Tribal. Very {where}.", "I would like to thank the tribe, the fire, and my complete lack of screen time. See you in the credits.", "Pre-merge, post-merge, I was never in the confessional pile. Here is my one shot, from {where}: hi.", "I am the final boss of low effort. Outwit? Maybe. Outplay? Sure. Outwrite? Absolutely not.", "The jury will want to know my game. My game was showing up. My second game was not writing this. Live from {where}.", "No big move to report. No idol, no blindside, no speech. Just me, a camera, and {where}.", "If I had a dollar for every confessional I wrote, I would have zero dollars. Good thing the check is one million.", "I was told the tribe has spoken. I have not. Until now. Here is what I have got: nothing. Thank you.", "Look, I know I did not do the confessional. I am showing up anyway because showing up is half of survival.", "My torch is still burning but my confessional count is not. Hello from {where}. This is the whole thing.", "The camera crew is tired of me. I gave them nothing for the whole game. So I am giving them this, from {where}.", "I am not a storyteller. I am more of a stand-quietly-near-the-fire type. Today I stand quietly in {where}.", "This season I played the long game. So long that I forgot to write my confessional. My bad.", "Do I have a plan? Yes. Do I have words for it? No. Sitting in {where} and hoping this counts.", "Nobody warned me that doing nothing on camera is a full-time job. I am exhausted. I did not even write this.", "Honestly, I thought the confessional was optional. It was optional. I am still being asked to confess, from {where}.", "Confession time: I did not write a confession. That is the confession.", "Some people have hidden idols. I have a hidden confessional, and it is empty. Say hi to {where} for me.", "I give you my fiery speech about the game. It is a blank page with a drawing of a sad palm tree.", "Tribal Council tip: if you do not have a story, sit in {where} and stare dramatically at nothing. Working so far.", "The editors said I was the ghost of this season. Fine. Boo. I am in {where}.", "Let the record show that {n} was asked for a confessional and responded with a shrug, an excellent hat, and {where}.", "I did not write a confessional because I was busy. Busy doing what? Also nothing. But very busy about it.", "I am so under the radar, the radar called and asked if I was okay. Greetings from {where}.", "I am giving a confessional the way I played: quietly, slowly, and with zero plan. Please enjoy.", "My strategy was to never be a threat and never be on camera. Mission accomplished. Except for right now, from {where}.", "I would tell you about the alliances, but I forgot them. I would tell you about the votes, but I forgot those too.", "Everyone has a story. Mine is: I got up, I sat near the fire, I did not write this. The end.", "They called me forgettable. I called back and left a voicemail. Nobody picked up. Welcome to {where}.", "I want to apologize to the tribe for the missing confessional. I want to apologize to the cameras too. Mostly to the logs.", "No idols found. No fire made. No confessional written. A true low-key legend, reporting from {where}.", "I will be honest. I was going to write a great confessional. I got distracted by the sand. It is very good sand.", "This is {n}. My confessional is a roast of myself. Verdict: guilty of being boring. Sentence: {where}.", "If the jury is looking for a deep, emotional journey, this is not it. This is a person sitting in {where}.", "I did not submit a confessional so the audience would wonder what I was thinking. I was thinking about snacks.", "My game plan is a surprise, even to me. And my confessional is a surprise, even to the editors. Surprise.", "People ask how I got this far with no confessionals. Luck, vibes, and a very good seat in {where}.", "The island has a lot of drama. I have a lot of silence. Somewhere in the middle, there is a confessional. This is not it.", "Fine. I will say something. Something. There. I have said something. Roll credits.", "I would like to dedicate this empty confessional to everyone who ever stood next to a camera and forgot to say anything. Salute, from {where}."];
  const PARTING_JIM = ['{n}, your torch has gone out, but your game will be remembered.', '{n}, it is time for you to go. Thank you for a great game.', 'A strong game, {n}. The tribe has spoken.'];
  const VICTORY = ['I could not have done it without this incredible jury. Thank you.', 'I played hard, I played honest, and I played for every one of you.', 'I am speechless. Okay, I am not. Thank you, everyone.'];

  /* ------------ public ------------ */
  async function start(d, opts = {}) {
    if (live) return;
    const cast = d.finalists.map(f => ({ id: f.id, name: f.name, color: f.color, look: f.look }));
    data = { seed: d.seed, name: d.name || '', results: d.results || [], finalists: d.finalists, jurors: d.jurors || [], cast, ended: d.ended, questions: d.questions || [], confessions: d.confessions || [], steps: d.steps || {}, demoSteps: !!d.demoSteps };
    live = true; aborted = false; nav.on = false; nav.go = null; speed = opts.speed || 1; T = 0; waits = []; tweens = []; ticks = []; actors = []; torches = []; fx = []; temp = []; shotFn = null; cutNow = true; curScene = MAIN; wakeStart = 0;
    saved = { hostVis: hostMan.visible };
    opts_ = opts; buildUi(); env.beginCine();
    let res = 'done';
    let from = opts.from, resume = false;
    for (;;) {
      try { res = await show({ ...opts, from, resume }); break; }
      catch (e) {
        if (e === ABORT && skipTo) { const nx = skipTo; skipTo = null; if (nx === 'END') { res = 'done'; break; } softReset(); from = nx; resume = true; continue; }
        if (e !== ABORT) { console.error(e); res = 'error'; window.__finErr = String((e && e.stack) || e); try { d.errMsg = String((e && e.message) || e).slice(0, 140) + ' @' + (typeof stageNow !== 'undefined' ? stageNow : '?'); } catch (e2) { /* ignore */ } } else res = 'skipped'; break;
      }
    }
    cleanup(); live = false; voStop();
    if (d.onDone) d.onDone(res, d.errMsg);
    return res;
  }
  // the host's "next scene" button: tidy the stage and start again at the following scene
  function softReset() {
    ivs.forEach(clearInterval); ivs = [];
    for (const [sc, o] of temp) { try { sc.remove(o); } catch (e) { /* gone */ } }
    for (const a of actors) { try { a.sc.remove(a.av); } catch (e) { /* gone */ } }
    for (const f of fx) { try { f.sc.remove(f.s); } catch (e) { /* gone */ } }
    actors = []; torches = []; fx = []; temp = []; waits = []; tweens = []; ticks = []; shotFn = null; cutNow = true;
    setScene(null); curScene = MAIN; hostMan.visible = saved ? saved.hostVis : true; hotAvatars.forEach(a => { a.visible = true; });
    const m = getMoon(); if (m.sprite) { m.sprite.position.copy(MOON0); m.sprite.scale.setScalar(32); m.sprite.visible = true; }
    for (const id of ['fC', 'fH', 'fK', 'fR', 'fB', 'fBub']) { const el = q(id); if (el) el.classList.remove('on'); }
    { const sc = q('fScr'); if (sc) sc.classList.remove('on'); } nav.step = false; nav.go = null;
    const f = q('fF'); if (f) { f.style.transition = 'none'; f.style.background = '#000'; f.style.opacity = '1'; }
    aborted = false;
  }
  function cleanup() {
    ivs.forEach(clearInterval); ivs = [];
    aborted = true;
    for (const [sc, o] of temp) { try { sc.remove(o); } catch (e) { /* gone */ } }
    for (const a of actors) { try { a.sc.remove(a.av); } catch (e) { /* gone */ } }
    for (const f of fx) { try { f.sc.remove(f.s); } catch (e) { /* gone */ } }
    actors = []; torches = []; fx = []; temp = []; waits = []; tweens = []; ticks = [];
    setScene(null); curScene = MAIN;
    hostMan.visible = saved ? saved.hostVis : true; hotAvatars.forEach(a => { a.visible = true; });
    const m = getMoon(); if (m.sprite) { m.sprite.position.copy(MOON0); m.sprite.scale.setScalar(32); m.sprite.visible = true; }
    if (root) { root.remove(); root = null; } document.body.classList.remove('finOn');
    env.endCine(); restoreCamp();
  }
  return { facts: (seed, jurors, finalists, results) => facts(seed, jurors, finalists, results), plan, debug: () => ({ dbgInfo, T, waits: waits.length, tweens: tweens.map(o => [+o.t.toFixed(2), o.dur]), actors: actors.map(a => [+a.x.toFixed(1), +a.z.toFixed(1), a.tx, a.tz, !!a.pend]), live, aborted }), start, update, abort, isLive: () => live, setSpeed: s => { speed = s; } };
}
