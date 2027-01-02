import * as THREE from 'three';
import { createSim } from './sim.mjs';
import { createShave } from './shave.mjs';
import { createAsmClip } from './asmclip.mjs';
import { createRomeo } from './romeo.mjs';
import { createZone } from './zone.mjs';
import { createBag } from './bag.mjs';
import { createRange } from './range.mjs';
import { createPolish } from './polish.mjs';
import { createRush } from './rush.mjs';
import { createChess } from './chess.mjs';
import { createOps } from './ops.mjs';
import { createKit } from './kit.mjs';
import { createWords } from './words.mjs';
import { createLiveChat } from './livechat.mjs';
import { createFinale } from './finale.mjs';
import { makePost } from './post.mjs';
import { MemoryStore, stateFor, validateSignup, register, recordRun, createSeason, joinSeason, joinByCode, savePitch, castVote, askQuestion, saveJurorWords, answerQuestion, claimIdol, giveIdol, setBanner, setMySeat, igniteMe, biteMoon, addSand, recordCourse, sendEmote, saveConfession, sendHostNote, replyHostNote, allianceView, createAlliance, sayInAlliance, beat, simSave, simView, stepsView, stepsBoard, setStepPrefs, hostAction, resultsEmail, updateLook, cleanLook, COLORS, CHALLENGE_LIMIT_MS, GameError } from './engine.mjs';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Turns plain-text links (Google Drive, Slides, YouTube, anything http or https) into safe, clickable ones.
const linkify = t => esc(t).replace(/https?:\/\/[^\s<]+/g, u => { let tail = ''; const m = u.match(/[.,;:!?)\]]+$/); if (m) { tail = m[0]; u = u.slice(0, -tail.length); } const raw = u.replace(/&amp;/g, '&'); let lab = raw.replace(/^https?:\/\/(www\.)?/, ''); if (lab.length > 46) lab = lab.slice(0, 44) + '…'; const yt = /(youtube\.com|youtu\.be)\//.test(raw) ? '▶ ' : /(docs|drive|slides)\.google\.com/.test(raw) ? '📎 ' : '🔗 '; return `<a class="ulink" href="${u}" target="_blank" rel="noopener noreferrer nofollow">${yt}${lab.replace(/&/g, '&amp;')}</a>${tail}`; });
const stripLinks = t => String(t ?? '').replace(/https?:\/\/\S+/g, '[link]');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pref = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* no storage */ } } };

/* =========================================================
   API — the real server when it answers, else a browser-only preview
   ========================================================= */
async function makeApi() {
  try {
    const r = await fetch('api/state', { credentials: 'same-origin' });
    if (r.ok && (r.headers.get('content-type') || '').includes('json')) return realApi();
  } catch (e) { /* no server: preview mode */ }
  return demoApi();
}

function realApi() {
  const call = async (method, url, body) => {
    const r = await fetch('api/' + url, {
      method, credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
    let j = {}; try { j = await r.json(); } catch (e) { /* empty */ }
    if (!r.ok) throw new Error(j.error || 'Something went wrong — try again.');
    return j;
  };
  const api = { demo: false, seasonId: null };
  const qs = () => { const p = new URLSearchParams(); if (api.seasonId) p.set('season', api.seasonId); if (api.watchCode) p.set('watch', api.watchCode); const t = p.toString(); return t ? '?' + t : ''; };
  const sp = p => `seasons/${encodeURIComponent(api.seasonId)}/${p}`;
  return Object.assign(api, {
    state: () => call('GET', 'state' + qs()),
    checkSignup: b => call('POST', 'check-signup' + qs(), b),
    register: b => call('POST', 'register' + qs(), b),
    login: b => call('POST', 'login' + qs(), b),
    logout: () => call('POST', 'logout' + qs(), {}),
    setLook: look => call('POST', 'look' + qs(), { look }),
    challenge: ms => call('POST', 'challenge' + qs(), { ms }),
    course: ms => call('POST', 'course' + qs(), { ms }),
    emote: e => call('POST', sp('emote'), { e }),
    confession: text => call('POST', sp('confession'), { text }),
    note: text => call('POST', sp('notes'), { text }),
    replyNote: (id, text) => call('POST', sp('notes/' + encodeURIComponent(id) + '/reply'), { text }),
    beat: p => call('GET', sp('presence') + '?' + new URLSearchParams(p)),
    simGet: () => call('GET', 'sim'),
    simSave: steps => call('POST', 'sim', { steps }),
    stepsGet: today => call('GET', 'steps?today=' + today),
    stepsPrefs: (b, today) => call('POST', 'steps/prefs?today=' + today, b),
    stepsToken: () => call('POST', 'steps/token', {}),
    allies: () => call('GET', sp('alliances')),
    newAlly: (name, ids) => call('POST', sp('alliances'), { name, ids }),
    say: (aid, text) => call('POST', sp('alliances/' + encodeURIComponent(aid) + '/say'), { text }),
    createSeason: (name, seats, bots) => call('POST', 'seasons', { name, seats, bots }),
    flame: () => call('POST', 'flame', {}),
    moonBite: (x, y) => call('POST', sp('moon'), { x, y }),
    sand: b => call('POST', sp('sand'), b),
    mySeat: role => call('POST', sp('myseat'), { role }),
    join: code => call('POST', sp('join'), { code }),
    joinCode: (code, watch) => call('POST', 'join', { code, watch: !!watch }),
    savePitch: (text, parting, victory) => call('POST', sp('pitch'), { text, parting, victory }),
    ask: (text, toId) => call('POST', sp('question'), { text, toId }),
    jurorWords: text => call('POST', sp('jurorwords'), { text }),
    answer: (questionId, text) => call('POST', sp('answer'), { questionId, text }),
    vote: (finalistId, drawing, change) => call('POST', sp('vote'), { finalistId, drawing, change: !!change }),
    setBanner: text => call('POST', sp('banner'), { text }),
    claimIdol: () => call('POST', sp('idol/claim'), {}),
    giveIdol: userId => call('POST', sp('idol/give'), { userId }),
    host: (action, body = {}) => call('POST', sp('host/' + action), body)
  });
}

function demoApi() {
  const KEY = 'ocs-tribal-preview-v2';
  let data = null;
  try { data = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* storage blocked */ }
  let store = new MemoryStore(data && data.users ? data : seedDemo());
  let session = store.d.session || null;
  const save = () => { store.d.session = session; pref.set(KEY, JSON.stringify(store.d)); };
  const hash = async p => {
    try {
      const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ocs-preview:' + p));
      return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
    } catch (e) { return 'p:' + p; }
  };
  const me = () => session ? store.getUserById(session) : null;
  const api = { demo: true, seasonId: null, lastEmail: null };
  const st = () => stateFor(store, me(), api.seasonId, api.watchCode);  // async: callers await it
  const run = fn => async (...a) => {
    try { await fn(...a); } catch (e) { throw new Error(e.message); }
    save(); return st();
  };
  return Object.assign(api, {
    state: async () => st(),
    checkSignup: run(async b => { await validateSignup(b, store); }),
    register: run(async b => { const v = await validateSignup(b, store); session = (await register(store, v, await hash(v.password), b.challengeMs)).id; }),
    login: run(async b => {
      const u = store.getUserByName(b.username) || store.getUserByEmail(b.username);
      if (!u || !u.hash || u.hash !== await hash(String(b.password || ''))) throw new GameError('Wrong username or password.');
      session = u.id;
    }),
    logout: run(async () => { session = null; }),
    setLook: run(async l => await updateLook(store, me(), l)),
    challenge: run(async ms => await recordRun(store, me(), ms, S && S.season && S.season.id)),
    course: run(async ms => await recordCourse(store, me(), ms, S && S.season && S.season.id)),
    emote: run(async e => await sendEmote(store, me(), api.seasonId, e)),
    confession: run(async t => await saveConfession(store, me(), api.seasonId, t)),
    note: run(async t => await sendHostNote(store, me(), api.seasonId, t)),
    replyNote: run(async (id, t) => await replyHostNote(store, me(), api.seasonId, id, t)),
    beat: async p => {   // the preview is a one-person world, so a few castaways wander for company
      const r = await beat(store, me(), api.seasonId, p), t = Date.now() / 1000, st = await stateFor(store, me(), api.seasonId);
      const pool = [...st.season.finalists, ...st.season.jurors].filter(x => x.id !== (me() || {}).id).slice(0, 3);
      pool.forEach((m, i) => { const a = t * 0.07 * (i % 2 ? -1 : 1) + i * 2.1, rad = 14 + i * 7 + Math.sin(t * 0.13 + i) * 3;
        r.online.push({ id: m.id, name: m.name, color: m.color, look: m.look, role: 'jury', x: Math.sin(a) * rad, z: -2 + Math.cos(a) * rad, yaw: a + (i % 2 ? -1 : 1) * Math.PI / 2 + Math.PI, roam: true }); });
      return r;
    },
    simGet: async () => simView(store, me()),
    simSave: async n => { await simSave(store, me(), n); save(); },
    stepsGet: async today => ({ view: sampleSteps(await stepsView(store, me(), today)), board: await stepsBoard(store, me(), today) }),
    stepsPrefs: async (b, today) => { await setStepPrefs(store, me(), b); save(); return { view: sampleSteps(await stepsView(store, me(), today)), board: await stepsBoard(store, me(), today) }; },
    stepsToken: async () => ({ token: 'only-on-the-live-site', demo: true }),
    allies: async () => allianceView(store, me(), api.seasonId),
    newAlly: async (name, ids) => { try { await createAlliance(store, me(), api.seasonId, name, ids); } catch (e) { throw new Error(e.message); } save(); return allianceView(store, me(), api.seasonId); },
    say: async (aid, text) => { try { await sayInAlliance(store, me(), api.seasonId, aid, text); } catch (e) { throw new Error(e.message); } save(); return allianceView(store, me(), api.seasonId); },
    createSeason: run(async (name, seats, bots) => { api.seasonId = (await createSeason(store, me(), name, seats, bots)).id; }),
    flame: run(async () => await igniteMe(store, me())),
    moonBite: run(async (x, y) => await biteMoon(store, me(), api.seasonId, x, y)),
    sand: run(async b => await addSand(store, me(), api.seasonId, b)),
    mySeat: run(async r => await setMySeat(store, me(), api.seasonId, r)),
    join: run(async code => await joinSeason(store, me(), api.seasonId, code)),
    joinCode: run(async (code, watch) => { api.seasonId = await joinByCode(store, me(), code, watch ? 'spectator' : 'jury'); }),
    savePitch: run(async (t, pa, vi) => await savePitch(store, me(), api.seasonId, t, pa, vi)),
    ask: run(async (t, to) => await askQuestion(store, me(), api.seasonId, t, to)),
    jurorWords: run(async t => await saveJurorWords(store, me(), api.seasonId, t)),
    setBanner: run(async t => await setBanner(store, me(), api.seasonId, t)),
    claimIdol: run(async () => await claimIdol(store, me(), api.seasonId)),
    giveIdol: run(async u => await giveIdol(store, me(), api.seasonId, u)),
    answer: run(async (q, t) => await answerQuestion(store, me(), api.seasonId, q, t)),
    vote: run(async (f, d, c) => await castVote(store, me(), api.seasonId, f, d, c)),
    host: run(async (a, b = {}) => {
      const r = await hostAction(store, me(), api.seasonId, a, b);
      if (r.email) {
        const batch = await resultsEmail(store, store.getSeason(api.seasonId), 'https://www.runyourownfinaltribal.com');
        api.lastEmail = batch;
        const n = batch.recipients.length;
        store.updateSeason(api.seasonId, { emailNote: `Preview: no real emails are sent here. On your live site this goes to ${n} ${n === 1 ? 'person' : 'people'}.` });
      }
    }),
    reset() { store = new MemoryStore(seedDemo()); session = null; save(); }
  });
}

function seedDemo() {
  const st = new MemoryStore();
  const s = st.insertSeason({ name: "O'Connor Sponsored Survivor 2026", code: 'TIKI26', hostId: null, votingOpen: true, revealed: false, revealOrder: [], createdAt: Date.now(), endedAt: null, emailedAt: null, emailNote: '' });
  let n = 0;
  const add = (name, look, role, ms, pitch) => {
    const u = st.insertUser({ username: 'sample-' + name.toLowerCase(), displayName: name, email: '', look, hash: null, isAdmin: false, bestMs: ms, createdAt: Date.now() });
    if (ms) st.insertRun(u.id, ms);
    st.upsertMember({ seasonId: s.id, userId: u.id, role, roleAt: ++n, pitch: pitch || '', pitchAt: pitch ? Date.now() - n * 3600e3 : null, color: COLORS[n - 1] });
    return u;
  };
  const maya = add('Maya', { build: 'f', skin: 2, hair: 1, hairColor: 0 }, 'finalist', 14820, "I played the whole season out in the open. I told every one of you where I stood, even when it cost me — remember week 3, when I warned the blue tribe the vote was coming and nearly went home for it.\n\nI won two immunities when my back was against the wall, and I never once voted someone out without telling them why at the well first.\n\nIf you want to reward a game you can respect, write my name.");
  const dre = add('Dre', { build: 'm', skin: 4, hair: 4, hairColor: 0 }, 'finalist', 12310, "Strategy wins this game, and I ran the strategy.\n\nThe Pine Cove blindside? Mine. The split vote at the merge that sent home the biggest threat? Mine. I kept four of you in the dark and three of you in the loop — and every one of those plans worked.\n\nI'm not asking you to like it. I'm asking you to respect it.");
  add('Kat', { build: 'f', skin: 0, hair: 2, hairColor: 4 }, 'finalist', 17950, "Nobody saw me coming, and that was the plan.\n\nI was in the majority for every single vote. I found the idol nobody knew existed and never had to play it. I'm the person each of you told your secrets to — and I kept every one.\n\nUnder the radar is still a strategy. Vote for the player who never had a bad tribal.");
  const jur = [['Lena', 'f', 1, 3, 2], ['Rico', 'm', 3, 0, 1], ['Jules', 'f', 5, 3, 0], ['Sam', 'm', 1, 0, 3], ['Priya', 'f', 3, 1, 0]]
    .map(([nm, build, skin, hair, hairColor], i) => add(nm, { build, skin, hair, hairColor }, 'jury', [21400, 16020, 0, 25110, 19880][i]));
  [[jur[0], maya], [jur[1], dre], [jur[2], maya]].forEach(([j, f]) =>
    st.insertVote({ seasonId: s.id, jurorId: j.id, finalistId: f.id, finalistName: f.displayName, drawing: null, at: Date.now() }));
  st.upsertQuestion({ seasonId: s.id, jurorId: jur[1].id, toId: null, text: 'Which move this season are you proudest of — and which one would you take back?', at: Date.now() - 7200e3 });
  st.upsertQuestion({ seasonId: s.id, jurorId: jur[3].id, toId: dre.id, text: 'Dre, you promised me final three at the well. Was that ever true?', at: Date.now() - 5400e3 });
  const [q1, q2] = st.listQuestions(s.id);
  st.upsertAnswer({ questionId: q1.id, seasonId: s.id, finalistId: maya.id, text: 'Proudest: warning the blue tribe in week 3. Take back: not trusting Lena sooner.', at: Date.now() - 3600e3 });
  st.upsertAnswer({ questionId: q2.id, seasonId: s.id, finalistId: dre.id, text: 'It was true the day I said it. Two days later the game changed, and I changed with it.', at: Date.now() - 1800e3 });
  return st.d;
}

/* =========================================================
   3D SCENE
   ========================================================= */
const canvas = $('#scene');
// Phones and tablets get a lighter scene: lower resolution and no live shadows.
const MOBILE = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !MOBILE || devicePixelRatio < 2, powerPreference: MOBILE ? 'default' : 'high-performance' }); }
catch (e) { throw new Error('3D graphics (WebGL) aren\'t available in this browser.'); }
renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.5 : 2));
renderer.shadowMap.enabled = !MOBILE;
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); window.__ryoftFail && window.__ryoftFail('The 3D scene was interrupted — reload the page.'); });
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
const post = makePost(THREE, renderer);
let gfx = matchMedia('(pointer: coarse)').matches ? 0 : 1; try { const g0 = localStorage.getItem('ryo-gfx'); if (g0 != null) gfx = Math.max(0, Math.min(2, +g0 || 0)); } catch (e) { /* storage blocked */ }

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0d1526, 0.0085);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 1200);
const clock = new THREE.Clock();
let renderScene = scene, cineOn = false;
const cine = { pos: new THREE.Vector3(0, 3, 12), look: new THREE.Vector3(0, 1.5, 0), fov: 55 };
const flames = [];
const pickables = [];

const FIRE = V(0, 0, -2);
const SEATS = [4.2, 1.4, -1.4, -4.2].map(x => V(x, 0.35, 5));   // standing surface of the hot-seat deck
const BOOTH = V(-11, 0, -1.5); let boothHit = null, stageHit = null;
const STAGE = V(-12.2, 0, -7.4);
const ORBIT_TARGET = V(0, 1, -2);

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  t.anisotropy = 4;
  return t;
}
const speckle = (base, spots, n) => (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    g.globalAlpha = Math.random() * 0.45; g.fillStyle = spots[i % spots.length];
    const r = Math.random() * 2.4 + 0.4; g.fillRect(Math.random() * w, Math.random() * h, r, r);
  }
  g.globalAlpha = 1;
};
const glowTex = canvasTex(128, 128, (g, w) => {
  const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  r.addColorStop(0, 'rgba(255,220,150,1)'); r.addColorStop(0.25, 'rgba(255,140,40,.55)'); r.addColorStop(1, 'rgba(255,80,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, w);
});

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
function mesh(geo, mat, x = 0, y = 0, z = 0, cast = true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
  m.castShadow = cast; m.receiveShadow = true; return m;
}

// ---- sky, stars, moon ----
let moonSprite = null, moonGlow = null, starPts = null;
const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color(0x020409) }, hor: { value: new THREE.Color(0x1d2b4d) }, low: { value: new THREE.Color(0x0b1424) } },
  vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 hor; uniform vec3 low; varying vec3 p; void main(){ float h = p.y; vec3 c = h > 0.0 ? mix(hor, top, smoothstep(0.0, 0.55, h)) : mix(hor, low, smoothstep(0.0, 0.1, -h)); gl_FragColor = vec4(c, 1.0); }'
}));
scene.add(sky);
{
  const n = 1800, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const th = Math.random() * Math.PI * 2, y = Math.random() * 0.95 + 0.05, r = Math.sqrt(1 - y * y);
    pos.set([Math.cos(th) * r * 600, y * 600, Math.sin(th) * r * 600], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  starPts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 })); scene.add(starPts);
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: null, transparent: true, fog: false, depthWrite: false }));
  moon.scale.set(32, 32, 1); moon.position.set(-210, 170, -330); scene.add(moon); moonSprite = moon;
  const mg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x9fb4ff, transparent: true, opacity: 0.5, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  mg.scale.set(140, 140, 1); mg.position.copy(moon.position); scene.add(mg); moonGlow = mg;
}

// ---- lights ----
const hemi = new THREE.HemisphereLight(0x4a5f9a, 0x24180c, 0.55); scene.add(hemi);
const moonLight = new THREE.DirectionalLight(0xa8bcff, 0.55);
moonLight.position.set(-60, 90, -80); scene.add(moonLight);
const fireLight = new THREE.PointLight(0xff8a3d, 90, 40, 1.6);
fireLight.position.set(FIRE.x, 1.6, FIRE.z);
fireLight.castShadow = !MOBILE; fireLight.shadow.mapSize.set(1024, 1024); fireLight.shadow.bias = -0.003; fireLight.shadow.camera.near = 0.3;
scene.add(fireLight);
function warmLight(x, y, z, i, d = 16) { const l = new THREE.PointLight(0xff9a4a, i, d, 1.7); l.position.set(x, y, z); scene.add(l); return l; }
const hotLight = warmLight(0, 3.4, 7.2, 28, 14);
const boothLight = warmLight(BOOTH.x + 1.2, 2.8, BOOTH.z + 1.8, 18, 10);
const juryLight = warmLight(0, 3.6, -12.5, 22, 14);
warmLight(14.6, 3.8, 0, 22, 14);

// ---- ocean, island, council floor ----
const ocean = mesh(new THREE.PlaneGeometry(2400, 2400), std(0x0a2036, { roughness: 0.22, metalness: 0.55 }), 0, -0.45, 0, false);
ocean.rotation.x = -Math.PI / 2; scene.add(ocean);
const sandTex = canvasTex(256, 256, speckle('#8a7550', ['#6b5838', '#a58f66', '#574529'], 5000), 22);
const island = mesh(new THREE.CylinderGeometry(58, 66, 1.2, 72), std(0xffffff, { map: sandTex }), 0, -0.6, 0, false);
scene.add(island);
const foam = new THREE.Mesh(new THREE.RingGeometry(65.5, 69, 72), new THREE.MeshBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.18, depthWrite: false }));
foam.rotation.x = -Math.PI / 2; foam.position.y = -0.4; scene.add(foam);
const dirtTex = canvasTex(256, 256, speckle('#4a3522', ['#2e2014', '#614731', '#3a2a1a'], 6000), 10);
const floor = mesh(new THREE.CircleGeometry(16, 72), std(0xffffff, { map: dirtTex }), 0, 0.01, 0, false);
floor.rotation.x = -Math.PI / 2; scene.add(floor);

// ---- flames ----
function makeFlame(scale = 1, parent = scene, x = 0, y = 0, z = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const cone = (col, r, h, op) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.y = h / 2; g.add(m); return m;
  };
  const parts = [cone(0xff4a10, 0.34, 1.15, 0.7), cone(0xff9a2a, 0.24, 0.9, 0.8), cone(0xfff1a8, 0.12, 0.55, 0.95)];
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff8a30, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.set(3.2, 3.2, 1); glow.position.y = 0.5; g.add(glow);
  g.scale.setScalar(scale); parent.add(g);
  const f = { g, parts, glow, phase: Math.random() * 10 };
  flames.push(f); return f;
}

// ---- fire pit with embers ----
{
  const stoneGeo = new THREE.DodecahedronGeometry(0.34, 0);
  const stones = new THREE.InstancedMesh(stoneGeo, std(0x6f6a64), 16);
  const d = new THREE.Object3D();
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    d.position.set(FIRE.x + Math.cos(a) * 1.45, 0.18, FIRE.z + Math.sin(a) * 1.45);
    d.rotation.set(Math.random() * 3, Math.random() * 3, 0); d.scale.setScalar(0.8 + Math.random() * 0.4);
    d.updateMatrix(); stones.setMatrixAt(i, d.matrix);
  }
  stones.castShadow = true; stones.receiveShadow = true; scene.add(stones);
  const logMat = std(0x3b2414, { emissive: 0x5a1e06, emissiveIntensity: 0.6 });
  for (let i = 0; i < 5; i++) {
    const log = mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.9, 8), logMat, FIRE.x, 0.5, FIRE.z, false);
    log.rotation.set(0.55, i / 5 * Math.PI * 2, 0, 'YXZ'); scene.add(log);
  }
  makeFlame(1.7, scene, FIRE.x, 0.1, FIRE.z);
  makeFlame(1.1, scene, FIRE.x + 0.35, 0.1, FIRE.z + 0.2);
  makeFlame(1.2, scene, FIRE.x - 0.3, 0.1, FIRE.z - 0.2);
}
const EMBERS = 140;
const emberGeo = new THREE.BufferGeometry();
const emberPos = new Float32Array(EMBERS * 3), emberVel = new Float32Array(EMBERS);
for (let i = 0; i < EMBERS; i++) { emberPos.set([FIRE.x + (Math.random() - 0.5), Math.random() * 7, FIRE.z + (Math.random() - 0.5)], i * 3); emberVel[i] = 0.6 + Math.random() * 1.4; }
emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
scene.add(new THREE.Points(emberGeo, new THREE.PointsMaterial({ color: 0xffa040, size: 0.09, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })));

// ---- torches ----
const bambooMat = std(0x9c7a45);
function torch(x, z, h = 2.8, scale = 0.55) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  g.add(mesh(new THREE.CylinderGeometry(0.07, 0.09, h, 8), bambooMat, 0, h / 2, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.12, 0.3, 10), std(0x2b1a0e), 0, h + 0.1, 0));
  scene.add(g);
  return makeFlame(scale, g, 0, h + 0.2, 0);
}

// ---- bamboo fence ring with entrance to the east ----
{
  const poles = [];
  for (let a = 0; a < Math.PI * 2; a += 0.016) {
    const ang = Math.atan2(Math.sin(a), Math.cos(a));
    if (Math.abs(ang) < 0.2) continue;
    poles.push(a);
  }
  const inst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.1, 1, 6), std(0x8f6e3e), poles.length);
  const d = new THREE.Object3D();
  poles.forEach((a, i) => {
    const r = 15.6 + Math.random() * 0.25, h = 2.4 + Math.random() * 1.3;
    d.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r); d.scale.set(1, h, 1);
    d.rotation.set((Math.random() - 0.5) * 0.06, 0, (Math.random() - 0.5) * 0.06);
    d.updateMatrix(); inst.setMatrixAt(i, d.matrix);
  });
  inst.receiveShadow = true; scene.add(inst);
  // perimeter torches
  for (const a of [0.55, 1.2, 1.95, 2.55, 3.75, 4.35, 5.05, 5.75]) torch(Math.cos(a) * 14.4, Math.sin(a) * 14.4, 3.1, 0.6);
}

// ---- entrance tiki totems ----
function totem(x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.PI / 2;
  const wood = std(0x5a3b22), dark = new THREE.MeshBasicMaterial({ color: 0x120a05 }), glowEye = new THREE.MeshBasicMaterial({ color: 0xff7a1a });
  for (let i = 0; i < 3; i++) {
    const y = 0.75 + i * 1.35;
    g.add(mesh(new THREE.BoxGeometry(1.05, 1.25, 1.05), wood, 0, y, 0));
    g.add(mesh(new THREE.BoxGeometry(0.22, 0.12, 0.05), i === 2 ? glowEye : dark, -0.24, y + 0.22, 0.53, false));
    g.add(mesh(new THREE.BoxGeometry(0.22, 0.12, 0.05), i === 2 ? glowEye : dark, 0.24, y + 0.22, 0.53, false));
    g.add(mesh(new THREE.BoxGeometry(0.6, 0.16, 0.05), dark, 0, y - 0.3, 0.53, false));
    g.add(mesh(new THREE.BoxGeometry(0.18, 0.4, 0.2), wood, 0, y, 0.6));
  }
  scene.add(g);
  makeFlame(0.8, g, 0, 4.35, 0);
}
totem(15.2, 2.6); totem(15.2, -2.6);

// ---- woven backdrop behind the hot seats ----
const wovenTex = canvasTex(256, 256, (g, w) => {
  g.fillStyle = '#5b3d22'; g.fillRect(0, 0, w, w);
  for (let y = 0; y < w; y += 32) for (let x = 0; x < w; x += 32) {
    const flip = ((x + y) / 32) % 2;
    g.fillStyle = flip ? '#8a6438' : '#6e4c2a'; g.fillRect(x + 2, y + 2, 28, 28);
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2;
    for (let k = 6; k < 30; k += 7) { g.beginPath(); flip ? (g.moveTo(x + k, y + 3), g.lineTo(x + k, y + 29)) : (g.moveTo(x + 3, y + k), g.lineTo(x + 29, y + k)); g.stroke(); }
  }
}, 1);
wovenTex.repeat.set(6, 2);
scene.add(mesh(new THREE.BoxGeometry(15, 4.4, 0.3), std(0xffffff, { map: wovenTex }), 0, 2.2, 8.4));
for (const x of [-7.6, 7.6]) scene.add(mesh(new THREE.CylinderGeometry(0.22, 0.25, 5.4, 8), bambooMat, x, 2.7, 8.4));
{ const beam = mesh(new THREE.CylinderGeometry(0.18, 0.18, 15.6, 8), bambooMat, 0, 4.6, 8.3); beam.rotation.z = Math.PI / 2; scene.add(beam); }

// ---- hot-seat deck, stools and each finalist's torch ----
const logStoolMat = std(0x5b3a20);
const deck = mesh(new THREE.BoxGeometry(13, 0.35, 2.8), std(0x6b4a2b), 0, 0.175, 5.3);
scene.add(deck);
const hotStools = [], hotTorches = SEATS.map(p => {
  const st = mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.5, 12), logStoolMat, p.x, p.y + 0.25, p.z); scene.add(st); hotStools.push(st);
  return torch(p.x, 7.3, 2.6, 0.62);
});
const seatXs = n => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * -2.8);
function layoutSeats(n) {
  const xs = seatXs(n);
  hotStools.forEach((st, i) => { st.visible = i < n; if (i < n) st.position.x = xs[i]; });
  hotTorches.forEach((t, i) => { if (t && t.position) { t.visible = i < n; if (i < n) t.position.x = xs[i]; } });
  return xs;
}

// ---- jury bench (two arcs) ----
const juryGroup = new THREE.Group(); scene.add(juryGroup);
function jurySeats(n) {
  const seats = [];
  const rows = [{ r: 8, cap: 10, lift: 0.3 }, { r: 10.2, cap: 12, lift: 0.75 }, { r: 12.4, cap: 14, lift: 1.2 }];
  let left = Math.min(Math.max(n + 6, 14), 36);   // always leave a good handful of empty seats
  for (const row of rows) {
    const k = Math.min(left, row.cap); if (k <= 0) break;
    for (let i = 0; i < k; i++) {
      const a = k === 1 ? 0 : -0.78 + (1.56 * i) / (k - 1);
      seats.push({ pos: V(Math.sin(a) * row.r, row.lift, FIRE.z - Math.cos(a) * row.r), lift: row.lift });
    }
    left -= k;
  }
  return seats;
}
let juryLayout = [];
// when more people join than the bench holds, the rest stand around the fire at scattered spots
function standSpot(id, i) {
  let h = 2166136261; for (const c of String(id) + i) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  for (let k = 0; k < 40; k++) {
    const a = rnd() * Math.PI * 2, r = 4 + rnd() * 9.5, x = FIRE.x + Math.sin(a) * r, z = FIRE.z + Math.cos(a) * r;
    const rel = Math.atan2(Math.sin(a), -Math.cos(a));   // angle measured from the jury side of the fire
    if (Math.abs(rel) < 0.95 && r > 6.4) continue;       // not on top of the benches
    if (z > FIRE.z + 2.5 && Math.abs(x - FIRE.x) < 9) continue;   // not in front of the hot seats
    return { x, z };
  }
  return { x: FIRE.x + 5, z: FIRE.z + 5 };
}
function buildJuryBench(n) {
  const seats = jurySeats(n);
  if (seats.length === juryLayout.length) return;
  juryLayout = seats;
  juryGroup.clear();
  const plinthMat = std(0x4e3420);
  for (const s of seats) {
    const p = mesh(new THREE.BoxGeometry(1.3, s.lift, 1.3), plinthMat, s.pos.x, s.lift / 2, s.pos.z);
    p.lookAt(0, s.lift / 2, 5); juryGroup.add(p);
    juryGroup.add(mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.5, 12), logStoolMat, s.pos.x, s.lift + 0.25, s.pos.z));
  }
}

// ---- voting booth ----
{
  const g = new THREE.Group(); g.position.copy(BOOTH); scene.add(g);
  for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) g.add(mesh(new THREE.CylinderGeometry(0.1, 0.12, 3, 8), bambooMat, x, 1.5, z));
  const roof = mesh(new THREE.ConeGeometry(2.7, 1.8, 4, 1), std(0x9c7b45, { map: canvasTex(128, 128, speckle('#8a6a3a', ['#6b5028', '#b8935a'], 3000), 3) }), 0, 3.85, 0);
  roof.rotation.y = Math.PI / 4; g.add(roof);
  g.add(mesh(new THREE.BoxGeometry(1.8, 0.1, 0.9), std(0x5b3a20), 0, 1.05, 0));
  for (const [x, z] of [[-0.8, -0.38], [0.8, -0.38], [-0.8, 0.38], [0.8, 0.38]]) g.add(mesh(new THREE.BoxGeometry(0.08, 1, 0.08), std(0x3b2414), x, 0.5, z));
  const pts = [[0, 0], [0.22, 0.02], [0.3, 0.18], [0.27, 0.4], [0.16, 0.52], [0.18, 0.6], [0, 0.6]].map(([x, y]) => new THREE.Vector2(x, y));
  g.add(mesh(new THREE.LatheGeometry(pts, 20), std(0x7a4a2a, { roughness: 0.6 }), 0.45, 1.1, 0));
  const parch = mesh(new THREE.PlaneGeometry(0.5, 0.32), std(0xe3cc95), -0.35, 1.11, 0.05, false);
  parch.rotation.x = -Math.PI / 2; parch.rotation.z = 0.2; g.add(parch);
  makeFlame(0.5, g, 1.6, 2.9, 1.6);
  g.add(mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.8, 8), bambooMat, 1.6, 1.4, 1.6));
}

// ---- the cases stage, beside the voting booth: tap it to watch every case and the jury's questions and answers ----
{
  const g = new THREE.Group(); g.position.copy(STAGE); scene.add(g); g.lookAt(0, 0, 3);
  g.add(mesh(new THREE.BoxGeometry(6.2, 0.5, 3.4), std(0x6b4a2a), 0, 0.25, 0));
  g.add(mesh(new THREE.BoxGeometry(6.6, 0.12, 3.8), std(0x4a301a), 0, 0.06, 0));
  g.add(mesh(new THREE.PlaneGeometry(6.2, 3.4), std(0x6a1c2a, { roughness: 1 }), 0, 2.4, -1.55, false));
  for (const x of [-3.1, 3.1]) g.add(mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.2, 8), bambooMat, x, 2.4, -1.55));
  { const bar = mesh(new THREE.CylinderGeometry(0.07, 0.07, 6.4, 8), bambooMat, 0, 4.2, -1.55); bar.rotation.z = Math.PI / 2; g.add(bar); }
  g.add(mesh(new THREE.BoxGeometry(0.9, 1.0, 0.6), std(0x5b3a20), 0, 1.0, 0.2));
  const slope = mesh(new THREE.BoxGeometry(1.0, 0.08, 0.7), std(0x7a5230), 0, 1.55, 0.18); slope.rotation.x = -0.35; g.add(slope);
  for (const x of [-2.5, 2.5]) { g.add(mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.6, 8), bambooMat, x, 1.8, 1.4)); makeFlame(0.5, g, x, 3.2, 1.4); }
  const warm = warmLight(STAGE.x + 1.5, 4, STAGE.z + 3, 16, 12); warm.intensity = 14;
  const anchor = new THREE.Object3D(); anchor.position.set(STAGE.x, 4.9, STAGE.z); scene.add(anchor);
  window.__stageAnchor = anchor;
  const sh = new THREE.Mesh(new THREE.BoxGeometry(5.8, 4.4, 4), new THREE.MeshBasicMaterial({ visible: false })); sh.position.set(STAGE.x, 2.2, STAGE.z); scene.add(sh); stageHit = sh;
}

// ---- the totem pole in front of the host: always says what the player in front of it should do next ----
let tickTotemN = -1, pendingCases = location.hash === '#cases';
function nextStep() {
  const s = S && S.season, me = S && S.me; if (!s || !me) return null;
  const sid = s.id, seen = pref.get('ryo-cases-seen-' + sid) === '1', role = me.role, RJ = (S.jurors || []).filter(j => !j.bot), vtd = RJ.filter(j => j.voted).length;
  const watch = () => ({ t: 'Watch the cases', sub: 'Tap here: montage, cases and jury Q&A', go: () => tapStage() });
  if (s.endedAt) return { t: seenResults() ? 'Season highlights' : 'Watch the finale', sub: 'The vote is over', go: () => (seenResults() ? openHighlights() : openReveal()) };
  if (S.revealed) return { t: 'Read the votes', sub: 'Tap here', go: () => openReveal() };
  if (S.votingOpen) {
    if (!seen) return watch();
    if (role === 'jury') return me.voted ? { t: 'Your vote is in', sub: `${vtd} of ${RJ.length} jurors voted${me.canChange ? ' · tap to change yours' : ''}`, go: me.canChange ? () => startVote(true) : null, wait: !me.canChange } : { t: 'Now cast your vote', sub: 'Tap here to walk to the booth', go: () => startVote() };
    return { t: 'The jury is voting', sub: `${vtd} of ${RJ.length} votes in · tap to rewatch the cases`, go: () => tapStage(), wait: true };
  }
  if (S.season.casesShown && s.stage === 'cases') {
    if (!seen) return watch();
    return role === 'jury' ? { t: 'Cases watched', sub: 'Voting opens soon · tap to rewatch', go: () => tapStage(), wait: true } : (me.isHost ? { t: 'Open voting', sub: 'Tap here, then Open voting', go: () => openAnnounce() } : { t: 'Cases watched', sub: 'Waiting for the host to open voting', go: () => tapStage(), wait: true });
  }
  if (me.isHost) return { t: 'Unlock the cases', sub: 'When the finalists are done writing', go: () => openAnnounce() };
  if (role === 'finalist') return { t: 'Write your case', sub: 'Tap here', go: () => openPitchEditor() };
  if (role === 'jury') return { t: 'Send a question', sub: 'Tap here to ask the finalists', go: () => openQuestions() };
  return { t: 'Choose your seat', sub: 'Tap here', go: () => openSeat() };
}
function paintTotem() {
  const a = window.__totemAnchor; if (!a) return;
  const n = nextStep();
  if (!n) { const L = labels.get('totem'); if (L) { L.el.remove(); labels.delete('totem'); } return; }
  const L = setLabel('totem', a, 0, `NEXT: ${esc(n.t)}<small>${esc(n.sub)}</small>`, 'totem-tag' + (n.wait ? ' wait' : ''), n.go || (() => toast(n.sub)));
}
function paintStageTag() {
  const a = window.__stageAnchor; if (!a) return;
  const seen = S && S.season && pref.get('ryo-cases-seen-' + S.season.id) === '1';
  setLabel('stage', a, 0, `Cases stage${seen ? ' ✓' : ''}<small>${S && S.season && S.season.casesShown ? 'Tap to watch the cases' : 'Sealed until the host opens them'}</small>`, 'booth-tag', () => tapStage());
  try { paintTotem(); } catch (e) { /* ignore */ }
}

// ---- palms and bushes (instanced) ----
{
  const trunkGeo = new THREE.CylinderGeometry(0.17, 0.22, 1, 7);
  const frondGeo = new THREE.PlaneGeometry(0.75, 3.4, 1, 8);
  const p = frondGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const w = p.getX(i), u = (p.getY(i) + 1.7) / 3.4;
    p.setXYZ(i, u * 3.2, 0.7 * Math.sin(u * Math.PI * 0.55) - u * u * 1.9, w * (1 - u * 0.75));
  }
  frondGeo.computeVertexNormals();
  const palms = [];
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * Math.PI * 2, r = 19 + Math.random() * 36;
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.25 && r < 40) continue;
    palms.push([Math.cos(a) * r, Math.sin(a) * r, 0.8 + Math.random() * 0.5]);
  }
  const SEG = 8, FR = 8;
  const trunks = new THREE.InstancedMesh(trunkGeo, std(0x5a4430), palms.length * SEG);
  const fronds = new THREE.InstancedMesh(frondGeo, std(0x2c5a2b, { side: THREE.DoubleSide }), palms.length * FR);
  const d = new THREE.Object3D(); let ti = 0, fi = 0;
  for (const [x, z, s] of palms) {
    const lean = (Math.random() - 0.5) * 0.5, dir = Math.random() * Math.PI * 2;
    let px = x, py = 0, pz = z;
    for (let k = 0; k < SEG; k++) {
      const segH = 0.9 * s, bend = lean * (k / SEG);
      d.position.set(px, py + segH / 2, pz);
      d.rotation.set(Math.cos(dir) * bend, 0, Math.sin(dir) * bend);
      d.scale.set(s * (1 - k * 0.04), segH, s * (1 - k * 0.04));
      d.updateMatrix(); trunks.setMatrixAt(ti++, d.matrix);
      px += Math.sin(dir) * bend * segH * -1; pz += Math.cos(dir) * bend * segH; py += segH * 0.98;
    }
    for (let k = 0; k < FR; k++) {
      d.position.set(px, py, pz); d.rotation.set(0, k / FR * Math.PI * 2 + Math.random() * 0.3, (Math.random() - 0.5) * 0.3);
      d.scale.setScalar(s); d.updateMatrix(); fronds.setMatrixAt(fi++, d.matrix);
    }
  }
  scene.add(trunks, fronds);
  const bushes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), std(0x22401f), 60);
  for (let i = 0; i < 60; i++) {
    const a = Math.random() * Math.PI * 2, r = 16.6 + Math.random() * 14;
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.22) { d.scale.setScalar(0.001); }
    else { d.position.set(Math.cos(a) * r, 0.3, Math.sin(a) * r); d.scale.set(0.8 + Math.random(), 0.6 + Math.random() * 0.6, 0.8 + Math.random()); }
    d.rotation.set(0, Math.random() * 3, 0); d.updateMatrix(); bushes.setMatrixAt(i, d.matrix);
  }
  scene.add(bushes);
}

/* ---- the hidden idol: a small tree-mail post somewhere outside the fence ---- */
const idolObj = new THREE.Group(); idolObj.visible = false; scene.add(idolObj);
const idolHit = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
let idolGlint;
{
  const post = mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.95, 6), std(0x6b4a2b), 0, 0.47, 0); idolObj.add(post);
  const box = mesh(new THREE.BoxGeometry(0.26, 0.2, 0.2), std(0xffffff, { map: wovenTex }), 0.13, 0.78, 0); idolObj.add(box);
  const lid = mesh(new THREE.BoxGeometry(0.28, 0.04, 0.22), std(0x5a3b22), 0.13, 0.9, 0); idolObj.add(lid);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.1), new THREE.MeshStandardMaterial({ color: 0xb3261e, side: THREE.DoubleSide, roughness: 0.9 }));
  cloth.position.set(-0.08, 0.88, 0); idolObj.add(cloth);
  idolGlint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffe08a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  idolGlint.scale.set(0.8, 0.8, 1); idolGlint.position.set(0.13, 0.95, 0.1); idolObj.add(idolGlint);
  idolHit.position.y = 0.6; idolObj.add(idolHit);
}
let idolSeason = null, idolWiggle = 0, idolTaps = [];
// Everything hidden outside the fence is re-rolled on every page load and for every vote.
const rockMat = std(0x4b5048), fernMat = std(0x2d5a2a);
function addCover(g) {
  const r = mesh(new THREE.IcosahedronGeometry(0.3, 0), rockMat, 0.34, 0.1, 0.12); r.scale.set(1, 0.6, 0.9); g.add(r);
  const f = mesh(new THREE.ConeGeometry(0.2, 0.5, 5), fernMat, -0.3, 0.22, 0.2); g.add(f);
}
const FINDS = [];
function makeFind(kind) {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  const mound = mesh(new THREE.SphereGeometry(0.28, 10, 6), std(0xcdb27a), 0, 0, 0); mound.scale.y = 0.3; g.add(mound);
  if (kind === 'bottle') {
    const b = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.34, 10), std(0x7fd0c0, { transparent: true, opacity: 0.75, roughness: 0.15 }), 0, 0.12, 0); b.rotation.z = Math.PI / 2 - 0.2; g.add(b);
    const c = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 8), std(0x8a5a2b), 0.19, 0.16, 0); c.rotation.z = Math.PI / 2; g.add(c);
  } else if (kind === 'tiki') {
    g.add(mesh(new THREE.BoxGeometry(0.2, 0.46, 0.2), std(0x6b4a2b), 0, 0.25, 0));
    g.add(mesh(new THREE.BoxGeometry(0.26, 0.2, 0.22), std(0x5a3b22), 0, 0.58, 0));
    for (const x of [-0.06, 0.06]) g.add(mesh(new THREE.BoxGeometry(0.05, 0.04, 0.02), std(0x120b06), x, 0.6, 0.12));
  } else if (kind === 'shell') {
    const sh = mesh(new THREE.ConeGeometry(0.12, 0.3, 8), std(0xf1c9b5, { roughness: 0.4 }), 0, 0.1, 0); sh.rotation.z = Math.PI / 2; g.add(sh);
    g.add(mesh(new THREE.SphereGeometry(0.1, 10, 8), std(0xe9b9a2, { roughness: 0.4 }), -0.14, 0.1, 0));
  } else {
    const body = mesh(new THREE.SphereGeometry(0.13, 10, 8), std(0xb3321e), 0, 0.1, 0); body.scale.set(1.3, 0.55, 1); g.add(body);
    for (const x of [-0.2, 0.2]) g.add(mesh(new THREE.SphereGeometry(0.06, 8, 6), std(0xc23e26), x, 0.12, 0.12));
  }
  addCover(g);
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 0.3; g.add(hit);
  const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff1b8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  glint.scale.set(0.55, 0.55, 1); glint.position.y = 0.35; g.add(glint);
  const f = { g, hit, kind, glint, taps: [], wig: 0, period: 5 + Math.random() * 4, phase: Math.random() * 9 };
  FINDS.push(f); return f;
}
['bottle', 'tiki', 'shell', 'shell', 'crab'].forEach(makeFind);
function placeIdol(seasonId) {
  if (seasonId === idolSeason) return;
  idolSeason = seasonId;
  idolObj.visible = !!seasonId; FINDS.forEach(f => { f.g.visible = !!seasonId; f.taps = []; });
  if (!seasonId) return;
  const taken = [];
  const put = (g, rot = true) => {
    for (let k = 0; k < 60; k++) {
      let a = Math.random() * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.45) continue;           // keep the entrance clear
      const r = 17.6 + Math.random() * 12.5, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (taken.some(t => Math.hypot(t[0] - x, t[1] - z) < 9)) continue;
      taken.push([x, z]); g.position.set(x, 0, z); g.rotation.y = Math.random() * 6.28; return;
    }
  };
  put(idolObj); FINDS.forEach(f => put(f.g));
}
const FORTUNES = [
  'The tiki grins. A voice says: "Never trust a man who won\'t share his rice."',
  'Carved into the base: "Alliances are just promises with a deadline."',
  'A tiny scroll reads: "He who rations the fire, rations the vote."',
  'The tiki blinks. You swear it did. Nobody will believe you.'];
const WHISPERS = ['You hold the shell to your ear. It whispers: "…swap the vote…"  Probably nothing.', 'Inside the shell: the sound of someone arguing about who really did the work around camp.', 'The shell is just a shell. But it\'s a very nice shell.', 'You hear the ocean… and someone quietly eating the last of the coconut.'];
const PINCHES = ['The crab pinches your ego and scuttles off. Fair.', 'Ow! The crab just voted you out of the sand.', 'A crab. It has no alliances and no mercy.'];
const pickOf = a => a[Math.floor(Math.random() * a.length)];
async function tapFind(f) {
  const now = performance.now();
  f.taps = f.taps.filter(t => now - t < 3500); f.taps.push(now); f.wig = 0.5;
  if (f.taps.length < 2) return toast(f.kind === 'crab' ? 'Something skitters under the rock…' : 'Something glints in the sand…');
  f.taps = [];
  if (f.kind === 'bottle') return openBannerEditor();
  toast(f.kind === 'tiki' ? pickOf(FORTUNES) : f.kind === 'shell' ? pickOf(WHISPERS) : pickOf(PINCHES));
}
function openBannerEditor() {
  if (!S.me) return toast('A message in a bottle! Log in to write back.');
  if (!S.season || (!S.me.role && !S.me.isHost)) return toast('A message in a bottle — but only people in this vote can answer it.');
  if (S.season.endedAt) return toast('The note inside is faded. This season is over.');
  openModal(`<h2>A message in a bottle</h2><p class="sub">It says: <i>“Name your tribe. Hang the new name over Tribal Council for everyone in this vote to see.”</i></p>
    <form id="bf"><label>Tribe name<input name="t" maxlength="40" autocomplete="off" value="${esc(S.season.banner || '')}" placeholder="${esc(S.season.name)}"></label>
    <p class="err" role="alert"></p><button class="btn" type="submit">Hang the banner</button></form>`);
  $('#bf', sheet).onsubmit = async e => {
    e.preventDefault();
    try { adopt(await api.setBanner(new FormData(e.target).get('t'))); closeModal(); render(); toast('The banner is up at Tribal Council.'); }
    catch (x) { sheet.querySelector('.err').textContent = x.message; }
  };
}

/* ---- the tribe banner, hung from the arch behind the hot seats ---- */
const bannerCv = document.createElement('canvas'); bannerCv.width = 1024; bannerCv.height = 170;
const bannerTex = new THREE.CanvasTexture(bannerCv); bannerTex.colorSpace = THREE.SRGBColorSpace; bannerTex.anisotropy = 4;
let bannerText = null;
function drawBanner(text, fin) {
  const g = bannerCv.getContext('2d'), w = bannerCv.width, h = bannerCv.height;
  g.fillStyle = fin ? '#4a1d12' : '#6e2a1a'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#e1b96e'; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20);
  g.fillStyle = '#f3e3b9'; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (fin) {
    const win = fin.winners.length === 1 ? `${fin.winners[0]} IS THE SOLE SURVIVOR` : fin.top ? `TIE: ${fin.winners.join(' & ')}` : 'NO VOTES WERE CAST';
    g.font = '600 30px Cinzel, Georgia, serif'; g.fillStyle = '#e1b96e'; g.fillText('THE JURY HAS SPOKEN', w / 2, 40);
    let size = 70; g.font = `800 ${size}px Cinzel, Georgia, serif`; g.fillStyle = '#f3e3b9';
    const up = win.toUpperCase(); while (g.measureText(up).width > w - 90 && size > 26) { size -= 4; g.font = `800 ${size}px Cinzel, Georgia, serif`; }
    g.fillText(up, w / 2, 94);
    g.font = '600 28px Cinzel, Georgia, serif'; g.fillStyle = '#e1b96e';
    let tl = fin.rows.map(r => `${r.name} ${r.n}`).join('  ·  '); while (g.measureText(tl).width > w - 90 && tl.length > 10) tl = tl.slice(0, -4) + '…';
    g.fillText(tl, w / 2, 140); bannerTex.needsUpdate = true; return;
  }
  let size = 96; g.font = `800 ${size}px Cinzel, Georgia, serif`;
  while (g.measureText(text).width > w - 90 && size > 28) { size -= 4; g.font = `800 ${size}px Cinzel, Georgia, serif`; }
  g.fillText(text, w / 2, h / 2 + 4);
  bannerTex.needsUpdate = true;
}
const bannerGroup = new THREE.Group(); bannerGroup.visible = false; scene.add(bannerGroup);
{
  const mat = new THREE.MeshBasicMaterial({ map: bannerTex, toneMapped: false });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.5), mat); front.position.set(0, 3.55, 8.0); front.rotation.y = Math.PI; bannerGroup.add(front);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.5), mat); back.position.set(0, 3.55, 8.6); bannerGroup.add(back);
  for (const x of [-4.1, 4.1]) bannerGroup.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 5), std(0xb89a62), x, 4.6, 8.3));
}
const seenKey = () => 'ryoft-seen-' + (S && S.season ? (S.season.id || S.season.code) + '-' + (S.season.endedAt || '') : '');
function seenResults() { try { return !!(S && S.season && S.season.endedAt && pref.get(seenKey())); } catch (e) { return false; } }
function updateBanner() {
  bannerGroup.visible = !!S.season;
  if (!S.season) return;
  const fin = seenResults() ? S.season.final : null, t = (S.season.banner || S.season.name || '').toUpperCase() + (fin ? '|' + JSON.stringify(fin) : '');
  if (t !== bannerText) { bannerText = t; drawBanner((S.season.banner || S.season.name || '').toUpperCase(), fin); }
}
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (bannerText) { bannerText = null; updateBanner(); } });

/* ---- avatars: seated castaways with real proportions ---- */
const SKIN = [0xf3d2b3, 0xe6b48c, 0xc98e62, 0xa86b43, 0x7d4a2c, 0x56331f];
const HAIRC = [0x17100b, 0x3e2615, 0x6e4524, 0xa9743c, 0xdcbb78, 0x8f949b];
const HAIRSTYLES = ['Short', 'Long', 'Ponytail', 'Curly', 'Buzz / bun'];
const hashOf = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const lathe = pts => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 18);
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
const AG = {
  torso: {
    m: lathe([[0.001, 0], [0.19, 0.01], [0.2, 0.1], [0.195, 0.24], [0.23, 0.4], [0.28, 0.55], [0.29, 0.62], [0.2, 0.7], [0.07, 0.74], [0.001, 0.745]]),
    f: lathe([[0.001, 0], [0.215, 0.01], [0.215, 0.1], [0.16, 0.26], [0.17, 0.38], [0.205, 0.47], [0.2, 0.56], [0.2, 0.62], [0.12, 0.69], [0.05, 0.72], [0.001, 0.725]])
  },
  hips: new THREE.BoxGeometry(0.38, 0.14, 0.3),
  neck: new THREE.CylinderGeometry(0.05, 0.062, 0.16, 12),
  head: new THREE.SphereGeometry(0.112, 24, 18),
  jaw: new THREE.SphereGeometry(0.085, 16, 12),
  eyeW: new THREE.SphereGeometry(0.017, 10, 8), iris: new THREE.SphereGeometry(0.01, 8, 6),
  brow: new THREE.BoxGeometry(0.042, 0.008, 0.01), mouth: new THREE.BoxGeometry(0.044, 0.009, 0.01),
  nose: new THREE.ConeGeometry(0.017, 0.05, 6), ear: new THREE.SphereGeometry(0.024, 8, 6),
  delt: new THREE.SphereGeometry(1, 14, 10),
  upper: { m: cap(0.056, 0.2), f: cap(0.043, 0.21) }, fore: { m: cap(0.046, 0.21), f: cap(0.036, 0.2) },
  hand: new THREE.SphereGeometry(0.042, 10, 8),
  thigh: { m: cap(0.082, 0.3), f: cap(0.076, 0.3) }, shorts: new THREE.CylinderGeometry(0.088, 0.088, 0.18, 12),
  shin: cap(0.054, 0.3), foot: new THREE.BoxGeometry(0.09, 0.05, 0.22),
  hairCap: new THREE.SphereGeometry(0.12, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
  buzz: new THREE.SphereGeometry(0.116, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
  longBack: new THREE.BoxGeometry(0.22, 0.32, 0.07), tail: cap(0.033, 0.16), curls: new THREE.IcosahedronGeometry(0.145, 1),
  bun: new THREE.SphereGeometry(0.055, 12, 10), band: new THREE.TorusGeometry(0.046, 0.013, 6, 16),
  collar: new THREE.TorusGeometry(0.07, 0.02, 6, 18), tablet: new THREE.BoxGeometry(0.2, 0.012, 0.15)
};
const GEO = {
  glint: new THREE.SphereGeometry(0.0045, 6, 5), lid: new THREE.SphereGeometry(0.021, 10, 8), lash: new THREE.BoxGeometry(0.036, 0.004, 0.008),
  nostril: new THREE.SphereGeometry(0.0045, 6, 5), lipU: new THREE.SphereGeometry(0.019, 10, 6), lipL: new THREE.SphereGeometry(0.02, 10, 6),
  smile: new THREE.TorusGeometry(0.02, 0.0025, 5, 12, Math.PI), cheek: new THREE.SphereGeometry(0.03, 10, 8),
  beard: new THREE.SphereGeometry(0.108, 18, 10, 0, Math.PI * 2, Math.PI * 0.68, Math.PI * 0.32)
};
const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff }), lashMat = new THREE.MeshBasicMaterial({ color: 0x120c08 });
const nostrilMat = new THREE.MeshBasicMaterial({ color: 0x3a1f18 }), blushMat = new THREE.MeshBasicMaterial({ color: 0xe0776e, transparent: true, opacity: 0.22, depthWrite: false });
const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.3 });
const irisMat = new THREE.MeshBasicMaterial({ color: 0x20140c });

// kind 'host' = the stand-in host who keeps an empty hot seat warm
function makeAvatar(id, color, look, kind = 'player', swim = false) {
  const stand = kind === 'walker', host = kind === 'host', L = host ? { build: 'm', skin: 1, hair: 0, hairColor: 5 } : cleanLook(look);
  const b = L.build, M = b === 'm', h = hashOf(id);
  const skin = std(SKIN[L.skin], { roughness: 0.55 });
  const top = std(host ? 0x86a9d2 : new THREE.Color(color), { roughness: 0.8 });
  const bottoms = std(host ? 0xb39a6e : swim ? new THREE.Color(color).offsetHSL(0.02, 0.1, 0.05) : [0x34465a, 0xc2a878, 0x4a3b2a, 0x5e6446][h % 4], { roughness: swim ? 0.4 : 0.9 });
  const hair = std(HAIRC[L.hairColor], { roughness: 0.85 });
  const buff = std(new THREE.Color(color).offsetHSL(0, 0.05, 0.1));
  const irises = [], lids = [];
  const g = new THREE.Group(), upper = new THREE.Group(); g.add(upper);
  const put = (parent, geo, mat, x, y, z, cast = false) => { const m = mesh(geo, mat, x, y, z, cast); parent.add(m); return m; };

  const legsG = [], armsG = []; let torso;
  const bikiniTop = () => { const bk = std(new THREE.Color(color).offsetHSL(0.02, 0.1, 0.05), { roughness: 0.4 }), cy = M ? 0.5 : 0.48, cs = M ? 1.22 : 1.12; for (const s of [-1, 1]) { const c = put(upper, AG.delt, bk, s * 0.075 * cs, cy, 0.105); c.scale.set(0.075, 0.062, 0.06); } const tb = put(upper, new THREE.TorusGeometry(0.205, 0.011, 6, 20), bk, 0, cy, 0); tb.rotation.x = Math.PI / 2; tb.scale.set(cs, 0.72, 1); };
  const sx = M ? 0.33 : 0.245, arm = host ? top : skin;
  if (!stand) {
  // legs (origin = seat surface, facing +z)
  put(g, AG.hips, bottoms, 0, 0.07, 0.02);
  for (const s of [-1, 1]) {
    const th = put(g, AG.thigh[b], (M || host) && !swim ? bottoms : skin, s * 0.1, 0.07, 0.2, true); th.rotation.x = Math.PI / 2;
    if (swim || (!M && !host)) { const sh = put(g, AG.shorts, bottoms, s * 0.1, 0.07, 0.07); sh.rotation.x = Math.PI / 2; }
    put(g, AG.shin, host ? bottoms : skin, s * 0.1, -0.17, 0.41);
    put(g, AG.foot, std(host ? 0x4a3020 : 0x2a1c12), s * 0.1, -0.44, 0.47);
  }
  // torso
  torso = put(upper, AG.torso[b], swim ? skin : top, 0, 0.05, 0, true); torso.scale.set(M ? 1.22 : 1.12, 1, 0.7);
  if (swim) bikiniTop();
  if (host) put(upper, AG.collar, top, 0, 0.76, 0.012).rotation.x = Math.PI / 2;
  // arms resting on the knees
  for (const s of [-1, 1]) {
    put(upper, AG.delt, host ? top : skin, s * sx, 0.66, 0).scale.setScalar(M ? 0.078 : 0.058);
    const ua = put(upper, AG.upper[b], arm, s * (sx + 0.01), 0.5, 0.03); ua.rotation.set(-0.14, 0, s * 0.06);
    const fa = put(upper, AG.fore[b], arm, s * sx * 0.9, 0.34, 0.15); fa.rotation.x = -1.25;
    put(upper, AG.hand, skin, s * sx * 0.82, 0.31, 0.29);
  }
  if (host) { const tb = put(upper, AG.tablet, std(0x222428), 0, 0.33, 0.33); tb.rotation.x = -0.5; }
  else put(upper, AG.band, buff, sx * 0.86, 0.315, 0.24);
  } else {
  // a standing figure: the origin is the hip, the feet are 0.93 below it
  put(g, AG.hips, bottoms, 0, 0.07, 0.0);
  for (const s of [-1, 1]) {
    const lg = new THREE.Group(); lg.position.set(s * 0.1, 0.05, 0); g.add(lg); legsG.push(lg);
    put(lg, AG.thigh[b], M && !swim ? bottoms : skin, 0, -0.23, 0, true);
    if (!M || swim) put(lg, AG.shorts, bottoms, 0, -0.07, 0).scale.set(1, 0.6, 1);
    put(lg, AG.shin, skin, 0, -0.67, 0.0);
    put(lg, AG.foot, std(0x2a1c12), 0, -0.9, 0.06);
  }
  torso = put(upper, AG.torso[b], swim ? skin : top, 0, 0.05, 0, true); torso.scale.set(M ? 1.22 : 1.12, 1, 0.7);
  if (swim) bikiniTop();
  for (const s of [-1, 1]) {
    put(upper, AG.delt, skin, s * sx, 0.66, 0).scale.setScalar(M ? 0.078 : 0.058);
    const ag = new THREE.Group(); ag.position.set(s * (sx + 0.01), 0.66, 0); upper.add(ag); armsG.push(ag);
    put(ag, AG.upper[b], arm, 0, -0.16, 0); put(ag, AG.fore[b], arm, 0, -0.46, 0.0); put(ag, AG.hand, skin, 0, -0.65, 0);
  }
  }
  // neck + head
  put(upper, AG.neck, skin, 0, 0.84, 0);
  const head = new THREE.Group(); head.position.y = 1.0; upper.add(head);
  const sc = M ? 1 : 0.94; head.scale.setScalar(sc);
  put(head, AG.head, skin, 0, 0.01, 0, true).scale.set(0.95, 1.12, 1);
  put(head, AG.jaw, skin, 0, -0.055, 0.025).scale.set(M ? 1.08 : 0.92, 0.8, 0.95);
  for (const s of [-1, 1]) {
    put(head, AG.eyeW, eyeWhite, s * 0.038, 0.012, 0.094);
    const iris = put(head, AG.iris, irisMat, s * 0.038, 0.012, 0.108); irises.push(iris);
    put(head, GEO.glint, glintMat, s * 0.038 + 0.007, 0.02, 0.119);
    const lid = put(head, GEO.lid, skin, s * 0.038, 0.014, 0.1); lid.scale.set(1.0, 0.02, 1.0); lid.visible = false; lids.push(lid);
    if (!M && !host) { const lash = put(head, GEO.lash, lashMat, s * 0.038, 0.034, 0.104); lash.rotation.z = s * -0.18; }
    const br = put(head, AG.brow, hair, s * 0.039, 0.045, 0.1); br.rotation.z = s * (M ? -0.03 : -0.1);
    if (L.hair !== 1) put(head, AG.ear, skin, s * 0.108, 0, -0.005).scale.set(0.45, 1, 0.8);
  }
  put(head, AG.nose, skin, 0, -0.012, 0.11).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) put(head, GEO.nostril, nostrilMat, s * 0.011, -0.027, 0.113);
  const bz = ((M && !host && h % 3 === 0) || host) ? 0.014 : 0;   // sit the mouth in front of any facial hair
  const lipMat = std(M ? 0x9c6558 : 0xc0646b, { roughness: 0.35 });
  put(head, GEO.lipU, lipMat, 0, -0.056, 0.094 + bz).scale.set(0.85, 0.4, 0.5);
  put(head, GEO.lipL, lipMat, 0, -0.064, 0.093 + bz).scale.set(0.8, 0.42, 0.5);
  const smile = put(head, GEO.smile, std(0x5a2a26), 0, -0.05, 0.096 + bz); smile.rotation.z = Math.PI; smile.scale.set(1, 0.6, 1);
  for (const s of [-1, 1]) { const ch = put(head, GEO.cheek, blushMat, s * 0.062, -0.028, 0.08); ch.scale.set(0.9, 0.6, 0.1); }
  // facial hair on some of the men, and a little crow's-feet age for the host
  if ((M && !host && h % 3 === 0) || host) { const bm = std(HAIRC[L.hairColor], { roughness: 1, transparent: true, opacity: host ? 0.45 : 0.4 }); const bd = put(head, GEO.beard, bm, 0, -0.03, 0.006); bd.scale.set(0.98, 1, 1); }
  // hair
  const hs = L.hair;
  const capOn = (geo, cast) => { const c = put(head, geo, hair, 0, 0.03, -0.012, cast); c.scale.set(1, 1.12, 1.08); c.rotation.x = -0.5; return c; };
  if (hs === 4) { if (M) capOn(AG.buzz, true); else { capOn(AG.hairCap, true); put(head, AG.bun, hair, 0, 0.1, -0.1); } }
  else if (hs === 3) { const c = put(head, AG.curls, std(HAIRC[L.hairColor], { roughness: 1, flatShading: true }), 0, 0.075, -0.035, true); c.scale.set(1, 0.72, 1); }
  else {
    capOn(AG.hairCap, true);
    if (hs === 1) { put(head, AG.longBack, hair, 0, -0.1, -0.07); for (const s of [-1, 1]) put(head, AG.longBack, hair, s * 0.1, -0.06, -0.01).scale.set(0.22, 0.85, 0.7); }
    if (hs === 2) put(head, AG.tail, hair, 0, -0.03, -0.15).rotation.x = 0.7;
  }
  g.userData = { upper, head, lids, irises, legsG, armsG, phase: (h % 100) / 10, nextBlink: 2 + (h % 50) / 10 };
  return g;
}

/* =========================================================
   LABELS (HTML plaques that follow 3D points)
   ========================================================= */
const labelBox = $('#labels');
const labels = new Map();
function setLabel(key, obj, y, html, cls, onClick) {
  let L = labels.get(key);
  if (!L) { const el = document.createElement(onClick ? 'button' : 'div'); labelBox.appendChild(el); L = { el }; labels.set(key, L); }
  Object.assign(L, { obj, y, w: 0, prio: /speech/.test(cls) ? 9 : /empty/.test(cls) ? 1 : /plaque/.test(cls) ? 3 : /nametag/.test(cls) ? 2 : 0 });
  L.el.className = 'tag ' + cls; L.el.innerHTML = html;
  L.el.onclick = onClick || null;
  return L;
}
function dropLabels(prefix) { for (const [k, L] of labels) if (k.startsWith(prefix)) { L.el.remove(); labels.delete(k); } }
const tmpV = new THREE.Vector3();
let showLabels = false;
function placeLabels() {
  const w = innerWidth, h = innerHeight, shown = [];
  for (const L of labels.values()) {
    L.obj.getWorldPosition(tmpV); tmpV.y += L.y;
    const d = camera.position.distanceTo(tmpV);
    tmpV.project(camera);
    if (!showLabels || !L.obj.visible || tmpV.z > 1 || Math.abs(tmpV.x) > 1.15 || Math.abs(tmpV.y) > 1.15) { L.el.style.display = 'none'; continue; }
    L.el.style.display = '';
    const s = clamp(16 / d, 0.5, 1.15) * clamp(w / 820, 0.62, 1);
    L.el.style.transform = `translate(${((tmpV.x + 1) / 2 * w).toFixed(1)}px,${((1 - tmpV.y) / 2 * h).toFixed(1)}px) translate(-50%,-100%) scale(${s.toFixed(3)})`;
    L.el.style.zIndex = String(2000 - Math.round(d * 20));
    if (!L.w || L.mw !== w) { L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; L.mw = w; }
    const x = (tmpV.x + 1) / 2 * w, yy = (1 - tmpV.y) / 2 * h;
    shown.push({ L, d, box: { l: x - L.w * s / 2 - 3, r: x + L.w * s / 2 + 3, t: yy - L.h * s - 2, b: yy + 2 } });
  }
  // keep labels readable: when two overlap, the more important (then nearer) one wins
  shown.sort((a, b) => b.L.prio - a.L.prio || a.d - b.d);
  const kept = [];
  for (const { L, box } of shown) {
    const hit = kept.some(k => box.l < k.r && box.r > k.l && box.t < k.b && box.b > k.t);
    L.el.style.visibility = hit ? 'hidden' : '';
    if (!hit) kept.push(box);
  }
}
{
  const anchor = new THREE.Object3D(); anchor.position.set(BOOTH.x, 4.9, BOOTH.z); scene.add(anchor);
  setLabel('booth', anchor, 0, 'Voting booth', 'booth-tag', () => tapBooth());
  const bh = new THREE.Mesh(new THREE.BoxGeometry(3.4, 4.2, 3.4), new THREE.MeshBasicMaterial({ visible: false })); bh.position.set(BOOTH.x, 2.1, BOOTH.z); scene.add(bh); boothHit = bh;
}

/* ---- the host's spot: a stand-in host on a stool beside the fire ---- */
const HOST_POS = V(8.6, 0, 0.6);
const hostSpot = new THREE.Group(); scene.add(hostSpot);
hostSpot.add(mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.5, 14), std(0x5b3a20), HOST_POS.x, 0.25, HOST_POS.z));
const hostMat = mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.04, 20), std(0x7a2f1d), HOST_POS.x, 0.02, HOST_POS.z, false); hostSpot.add(hostMat);
const hostMan = makeAvatar('theHost', '#c9a46a', null, 'host');
hostMan.position.set(HOST_POS.x, 0.5, HOST_POS.z); hostMan.lookAt(0, 0.5, -2); scene.add(hostMan);
const nextTotem = new THREE.Group(); nextTotem.position.set(HOST_POS.x - 2.3, 0, HOST_POS.z - 0.1); scene.add(nextTotem);
{
  const wood = std(0x6b4423), cols = [0xd9482b, 0xf0b43c, 0x2f9e6a];
  nextTotem.add(mesh(new THREE.CylinderGeometry(0.22, 0.28, 3.2, 10), wood, 0, 1.6, 0));
  cols.forEach((c, i) => { nextTotem.add(mesh(new THREE.BoxGeometry(0.9 - i * 0.12, 0.5, 0.5), std(c), 0, 0.7 + i * 0.85, 0)); nextTotem.add(mesh(new THREE.SphereGeometry(0.09, 8, 6), std(0x111111), -0.17, 0.78 + i * 0.85, 0.26)); nextTotem.add(mesh(new THREE.SphereGeometry(0.09, 8, 6), std(0x111111), 0.17, 0.78 + i * 0.85, 0.26)); });
  const wing = std(0xd9482b); [-1, 1].forEach(s => nextTotem.add(mesh(new THREE.BoxGeometry(1.1, 0.12, 0.35), wing, s * 0.8, 3.0, 0)));
  nextTotem.add(mesh(new THREE.ConeGeometry(0.28, 0.5, 4), std(0xffd36a), 0, 3.45, 0));
  const anchor = new THREE.Object3D(); anchor.position.set(0, 3.9, 0); nextTotem.add(anchor); window.__totemAnchor = anchor;
}
const HOST_LINES = [
  'Welcome to Tribal Council. Please keep your hands, feet and alliances inside the circle.',
  'I have seen grown adults cry over a single grain of rice.',
  'The fire represents your life here. So, uh, protect it. Or whatever.',
  'Fun fact: the torches are real. The chill is mandatory.',
  'Somebody here has been very quiet. Suspiciously quiet.',
  'Blindsides are like surprise parties, except somebody goes home.',
  'I get paid in coconuts. Don\'t ask about the exchange rate.',
  'Voting is easy: write a name, regret it later.',
  'If you hear rattling outside the fence, that\'s either an idol or a raccoon.',
  'Do I have a hidden immunity idol? I\'d tell you, but then you\'d vote for me.',
  'Tonight, the jury will be gracious, forgiving, and absolutely not bitter.',
  'Pro tip: smile at the finalists. It confuses them.',
  'That\'s a nice buff. Is it dry-clean only?',
  'Remember, the person sitting next to you is exactly as nervous as you are. Except me. I\'m perfect.',
  'The tribe has questions. The tribe also has snacks. Only one of those is true.',
  'Hot take: the best strategy is bringing good snacks.',
  'Stop poking me. I\'m a professional.',
  'I once saw a person win with nothing but a fire and a dream. And a really good speech.',
  'Pssst. Check behind the rocks. Or don\'t. I\'m not your boss.',
  'Want to hear a secret? It\'s that I have no idea what\'s going on either.'];
let hostSaid = -1, hostTimer = 0;
function hostSpeak() {
  let k; do { k = Math.floor(Math.random() * HOST_LINES.length); } while (k === hostSaid);
  hostSaid = k;
  setLabel('hostsay', hostMan, 1.75, esc(HOST_LINES[k]), 'speech');
  clearTimeout(hostTimer); hostTimer = setTimeout(() => dropLabels('hostsay'), 5200);
}
hostMan.traverse(o => { o.userData.isHost = true; });
setLabel('hostman', hostMan, 1.5, '<b>Jim Post</b><span>Your host · tap for the menu</span>', 'plaque host', openHostMenu).el.style.setProperty('--c', '#c9a46a');



/* ---- a shark patrols the sea; tap the fire and he's dinner ---- */
function makeShark() {
  const g = new THREE.Group(), grey = std(0x6f7f8c, { roughness: 0.5 }), belly = std(0xe6ebee, { roughness: 0.6 });
  const body = mesh(new THREE.SphereGeometry(1, 14, 10), grey, 0, 0, 0, false); body.scale.set(2.6, 0.62, 0.7); g.add(body);
  const bel = mesh(new THREE.SphereGeometry(1, 12, 8), belly, 0, -0.18, 0, false); bel.scale.set(2.3, 0.4, 0.62); g.add(bel);
  const snout = mesh(new THREE.ConeGeometry(0.4, 1.1, 10), grey, 2.8, 0, 0, false); snout.rotation.z = -Math.PI / 2; g.add(snout);
  const tail = mesh(new THREE.ConeGeometry(0.5, 1.5, 4), grey, -3.2, 0.25, 0, false); tail.rotation.z = Math.PI / 2; tail.scale.z = 0.25; g.add(tail);
  const fin = mesh(new THREE.ConeGeometry(0.42, 1.2, 4), grey, 0.5, 0.85, 0, false); fin.scale.z = 0.18; fin.rotation.z = 0.25; g.add(fin);
  for (const z of [-0.55, 0.55]) { const p = mesh(new THREE.ConeGeometry(0.25, 1, 4), grey, 0.8, -0.3, z, false); p.rotation.set(z > 0 ? 1.1 : -1.1, 0, 0.9); p.scale.z = 0.2; g.add(p); }
  for (const z of [-0.3, 0.3]) g.add(mesh(new THREE.SphereGeometry(0.07, 6, 6), std(0x0a0a0a), 2.0, 0.12, z, false));
  return g;
}
const seaShark = makeShark(); seaShark.scale.setScalar(1.3); scene.add(seaShark);
const sharkHit = new THREE.Mesh(new THREE.SphereGeometry(4.2, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); seaShark.add(sharkHit);
const wake = new THREE.Mesh(new THREE.RingGeometry(0.6, 3.2, 20), new THREE.MeshBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.22, depthWrite: false }));
wake.rotation.x = -Math.PI / 2; scene.add(wake);
const spit = new THREE.Group(); spit.position.set(FIRE.x, 1.55, FIRE.z); spit.visible = false; scene.add(spit);
{
  const rod = mesh(new THREE.CylinderGeometry(0.04, 0.04, 4.2, 6), std(0x3b2a1a), 0, 0, 0); rod.rotation.z = Math.PI / 2; spit.add(rod);
  const roast = makeShark(); roast.scale.setScalar(0.34); roast.traverse(o => { if (o.material && o.material.color) o.material = o.material.clone(); });
  spit.add(roast); spit.userData.roast = roast;
  for (const x of [-2.1, 2.1]) scene.add(mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.8, 6), std(0x3b2a1a), FIRE.x + x, 0.9, FIRE.z));
}
let sharkCooking = false;
// Rope lashing the shark to the right-hand post: tap it to untie and free him.
const ropeKnot = new THREE.Group(); ropeKnot.position.set(FIRE.x + 2.1, 1.35, FIRE.z); ropeKnot.visible = false; scene.add(ropeKnot);
{ const rm = std(0xc9a35a, { roughness: 0.9 });
  for (let i = 0; i < 3; i++) { const r = mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 14), rm, 0, -i * 0.07, 0); r.rotation.x = Math.PI / 2; ropeKnot.add(r); }
  const tail = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.35, 5), rm, 0.12, -0.25, 0); tail.rotation.z = 0.4; ropeKnot.add(tail);
  const rh = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); ropeKnot.add(rh); ropeKnot.userData.hit = rh; }
function freeShark() {
  if (!sharkCooking) return;
  sharkCooking = false; spit.visible = false; ropeKnot.visible = false; seaShark.visible = true; wake.visible = true;
  toast('You untie the rope. The shark flops free, glares at you, and swims back out to sea.');
}
const fireHit = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); fireHit.position.set(FIRE.x, 1, FIRE.z); scene.add(fireHit);
// Ten quick taps on the fire set the player's head ablaze for two hours.
let fireTaps = [];
function catchShark() {
  if (sharkCooking) return;
  sharkCooking = true; spit.visible = true; ropeKnot.visible = true; seaShark.visible = false; wake.visible = false;
  toast('Got him! He\'s roped to the spit over the fire. Tap the rope by the right-hand post to set him free.');
}
function tapFire() {
  const now = performance.now(); fireTaps = fireTaps.filter(t => now - t < 3000); fireTaps.push(now);
  f_wob = 0.3;
  if (fireTaps.length === 5) toast('The fire flickers. Keep going…');
  if (fireTaps.length >= 10) {
    fireTaps = [];
    if (!S || !S.me) return toast('Log in first — the fire only crowns castaways.');
    api.flame().then(st => { adopt(st); render(); toast('🔥 The fire chooses you. Your head is ablaze for two hours — everyone can see it.'); }).catch(e => toast(e.message));
  }
}
let f_wob = 0;
const crownSprites = new Map();
function flameOfAvatar(av) {
  const id = av.userData.pid; if (!S || !id) return 0;
  const p = S.finalists.find(x => x.id === id) || S.jurors.find(x => x.id === id);
  return p && p.flame > Date.now() ? p.flame : 0;
}
function applyCrown() {
  const avs = hotAvatars.concat([...juryAvatars.values()]);
  for (const [av, sp] of crownSprites) if (!avs.includes(av) || !flameOfAvatar(av)) { sp.parent && sp.parent.remove(sp); crownSprites.delete(av); }
  for (const av of avs) {
    if (crownSprites.has(av) || !av.userData.head || !flameOfAvatar(av)) continue;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff7a1a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.scale.set(0.5, 0.75, 1); sp.position.set(0, 0.2, 0); av.userData.head.add(sp);
    const inner = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffe08a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    inner.scale.set(0.24, 0.4, 1); inner.position.set(0, 0.14, 0.01); sp.add(inner);
    crownSprites.set(av, sp);
  }
}
setInterval(() => { if (S) applyCrown(); }, 15000);


/* ---- the cheese moon: tap it to take a bite (saved on the server); enough bites and it blows up ---- */
const moonCv = document.createElement('canvas'); moonCv.width = moonCv.height = 512;
const moonTex = new THREE.CanvasTexture(moonCv); moonTex.colorSpace = THREE.SRGBColorSpace;
let moonKey = '', moonWasGone = null, moonBoom = null;
function drawMoon(bites) {
  const g = moonCv.getContext('2d'), R = 244;
  g.clearRect(0, 0, 512, 512);
  const grd = g.createRadialGradient(220, 210, 30, 256, 256, R); grd.addColorStop(0, '#fff3b8'); grd.addColorStop(0.7, '#f3d46a'); grd.addColorStop(1, '#d9b24a');
  g.fillStyle = grd; g.beginPath(); g.arc(256, 256, R, 0, 7); g.fill();
  const holes = [[150, 170, 34], [330, 140, 26], [300, 300, 44], [170, 330, 28], [250, 230, 18], [380, 250, 20], [120, 260, 16], [260, 400, 24], [350, 380, 15], [210, 110, 14]];
  for (const [x, y, r] of holes) { g.fillStyle = '#c9a03c'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = '#e5c25a'; g.beginPath(); g.arc(x - r * 0.2, y - r * 0.2, r * 0.8, 0, 7); g.fill(); }
  g.globalCompositeOperation = 'destination-out';
  for (const [x, y, r] of bites) { // x,y in -1..1 on the disc, r as a share of the radius
    const cx = 256 + x * R, cy = 256 - y * R, rr = r * R;
    g.beginPath(); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, k = rr * (0.78 + ((i * 37 + bites.length * 11) % 10) / 24); g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * k, cy + Math.sin(a) * k); } g.closePath(); g.fill();
  }
  g.globalCompositeOperation = 'source-over';
  moonTex.needsUpdate = true;
}
function tapMoon(uv) {
  const x = (uv.x - 0.5) * 2 * (512 / 488), y = (uv.y - 0.5) * 2 * (512 / 488);
  if (Math.hypot(x, y) > 1) return;
  if (!S || !S.me || !S.season) return toast(S && S.season ? 'Log in to take a bite out of the moon.' : 'Join a vote, then you can take a bite out of the moon.');
  if (!S.me.role && !S.me.isHost) return toast('Join this vote to take a bite.');
  api.moonBite(x, y).then(st => { adopt(st); render(); const m = S.season.moon; if (!m.goneUntil) toast(`Nom. A chunk of cheese is gone — ${m.bites.length} of ${m.max}.`); }).catch(e => toast(e.message));
}
const boomParts = [];
function startBoom() {
  const origin = moonSprite.position.clone();
  const parts = [];
  for (let i = 0; i < 40; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: i % 3 ? 0xffd86b : 0xfff3c4, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    sp.position.copy(origin); sp.scale.setScalar(6 + Math.random() * 10); scene.add(sp);
    const d = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(18 + Math.random() * 50);
    parts.push({ sp, d });
  }
  const a = new THREE.Group();
  a.add(mesh(new THREE.CapsuleGeometry(1.3, 2.2, 4, 10), std(0xf3f3f3, { roughness: 0.6 }), 0, 0, 0));
  a.add(mesh(new THREE.SphereGeometry(1.35, 14, 10), std(0xf8f8f8, { roughness: 0.4 }), 0, 2.2, 0));
  a.add(mesh(new THREE.SphereGeometry(1.0, 12, 8), std(0x1b2a44, { roughness: 0.15, metalness: 0.6 }), 0, 2.3, 0.7));
  for (const x of [-1.6, 1.6]) { const arm = mesh(new THREE.CapsuleGeometry(0.4, 1.6, 4, 8), std(0xf3f3f3), x, 0.4, 0); arm.rotation.z = x > 0 ? -0.9 : 0.9; a.add(arm); }
  a.position.copy(origin); a.scale.setScalar(1.6); scene.add(a);
  const dir = V(origin.x, 0, origin.z).normalize(), land = V(dir.x * 150, -0.5, dir.z * 150);
  moonBoom = { t: 0, origin, land, parts, astro: a, rings: [], phase: 'boom' };
  toast('💥 The cheese moon exploded! Something is falling out of the sky…');
}
function tickMoon(dt, t) {
  if (!moonBoom) return;
  const B = moonBoom; B.t += dt;
  for (const p of B.parts) { p.sp.position.addScaledVector(p.d, dt * Math.max(0, 1 - B.t / 3)); p.sp.material.opacity = Math.max(0, 1 - B.t / 3); }
  const u = clamp((B.t - 0.4) / 6, 0, 1), e = u * u;
  if (B.phase === 'boom' || B.phase === 'fall') {
    B.astro.position.lerpVectors(B.origin, B.land, e); B.astro.position.y += Math.sin(u * Math.PI) * 40;
    B.astro.rotation.set(B.t * 3, B.t * 2, B.t * 1.4);
    if (u >= 1) {
      B.phase = 'splash'; B.ts = B.t;
      for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.6, 32), new THREE.MeshBasicMaterial({ color: 0xdff0ff, transparent: true, opacity: 0.8, depthWrite: false, fog: false })); r.rotation.x = -Math.PI / 2; r.position.set(B.land.x, -0.3, B.land.z); scene.add(r); B.rings.push(r); }
      toast('🌊 SPLASH! An astronaut crashed into the ocean.');
    }
  } else {
    const k = B.t - B.ts;
    B.rings.forEach((r, i) => { const kk = Math.max(0, k - i * 0.5); r.scale.setScalar(1 + kk * 14); r.material.opacity = Math.max(0, 0.8 - kk * 0.28); });
    B.astro.position.y = k < 2.5 ? -0.3 + Math.sin(k * 3) * 0.25 : -0.3 - (k - 2.5) * 1.2; B.astro.rotation.set(0.3, B.t, Math.sin(k * 2) * 0.3);
    if (k > 6) { astroSit.visible = true; for (const r of B.rings) scene.remove(r); for (const p of B.parts) scene.remove(p.sp); scene.remove(B.astro); moonBoom = null; }
  }
}
// After the crash the astronaut stays for good: he sits in a random corner of the council circle, watching the vote.
const ASTRO_SPOTS = [[-9.5, -10.5], [1.5, -13.5], [9.5, -10.5], [-12, 7.5], [12.5, 8.5]];
const astroSit = new THREE.Group(); astroSit.visible = false; scene.add(astroSit);
{
  const spot = ASTRO_SPOTS[Math.floor(Math.random() * ASTRO_SPOTS.length)];
  astroSit.position.set(spot[0], 0, spot[1]); astroSit.lookAt(FIRE.x, 0, FIRE.z);
  const w = std(0xf4f4f4, { roughness: 0.55 }), d = std(0x9aa3ad, { roughness: 0.6 });
  astroSit.add(mesh(new THREE.BoxGeometry(1.1, 0.55, 1.1), std(0x6b4a2b), 0, 0.28, 0));
  astroSit.add(mesh(new THREE.CapsuleGeometry(0.34, 0.55, 4, 10), w, 0, 1.05, 0));                         // body
  const pack = mesh(new THREE.BoxGeometry(0.5, 0.6, 0.22), d, 0, 1.1, -0.34); astroSit.add(pack);
  const hel = mesh(new THREE.SphereGeometry(0.34, 14, 10), w, 0, 1.78, 0.02); astroSit.add(hel);
  astroSit.add(mesh(new THREE.SphereGeometry(0.25, 12, 8), std(0x1b2a44, { roughness: 0.12, metalness: 0.7 }), 0, 1.8, 0.14)).children.at(-1).scale.set(1, 0.85, 0.7);
  for (const x of [-0.17, 0.17]) { const lg = mesh(new THREE.CapsuleGeometry(0.14, 0.5, 4, 8), w, x, 0.62, 0.42); lg.rotation.x = Math.PI / 2 - 0.2; astroSit.add(lg); astroSit.add(mesh(new THREE.BoxGeometry(0.2, 0.14, 0.3), d, x, 0.4, 0.78)); }
  for (const x of [-0.42, 0.42]) { const ar = mesh(new THREE.CapsuleGeometry(0.1, 0.45, 4, 8), w, x, 1.0, 0.2); ar.rotation.x = 0.9; astroSit.add(ar); }
  const flag = mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 5), std(0xb8b8b8), 0.9, 0.8, 0.2); astroSit.add(flag);
  astroSit.add(mesh(new THREE.PlaneGeometry(0.6, 0.38), new THREE.MeshBasicMaterial({ color: 0xe1b96e, side: THREE.DoubleSide }), 1.2, 1.45, 0.2));
  astroSit.userData.hit = new THREE.Mesh(new THREE.SphereGeometry(1.3, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); astroSit.userData.hit.position.y = 1; astroSit.add(astroSit.userData.hit);
}
const ASTRO_LINES = ['Mission control, I have a question: why is the cheese gone?', 'I came for the moon. I stayed for the drama.', 'Nobody told me about the jury. I am extremely invested now.', 'Don\'t mind me. Just a stranded astronaut with a front-row seat.', 'In space, no one can hear you blindside.', 'I have seen the dark side of the moon. It is nothing compared to a tied vote.', 'Is this a tribal council? On my planet we call it a meeting that could have been a vote.'];
setLabel('astro', astroSit, 2.2, '<b>The Astronaut</b><span>Crashed here. Staying for the vote.</span>', 'plaque host', () => toast(pickOf(ASTRO_LINES))).el.style.setProperty('--c', '#cfd8e3');
function syncMoon() {
  astroSit.visible = !!(S && S.season && S.season.moon && S.season.moon.astro) && !moonBoom;
  astroSit.visible = !!(S && S.season && S.season.moon && S.season.moon.astro) && !moonBoom;
  const m = S && S.season ? S.season.moon : null, gone = !!(m && m.goneUntil && m.goneUntil > Date.now());
  if (!moonSprite) return;
  if (gone) {
    if (moonWasGone === false && !moonBoom) startBoom();
    else if (moonWasGone === null && m.boomAt && Date.now() - m.boomAt < 30000 && !moonBoom) startBoom();
    moonSprite.visible = moonGlow.visible = false; moonWasGone = true; return;
  }
  moonSprite.visible = moonGlow.visible = true; moonWasGone = false;
  const bites = m ? m.bites : [], key = JSON.stringify(bites);
  if (key !== moonKey || !moonSprite.material.map) { moonKey = key; drawMoon(bites); moonSprite.material.map = moonTex; moonSprite.material.needsUpdate = true; }
}
setInterval(() => { if (S && S.season && S.season.moon && S.season.moon.goneUntil && Date.now() > S.season.moon.goneUntil) { S.season.moon = { bites: [], boomAt: 0, goneUntil: 0, max: S.season.moon.max }; syncMoon(); } }, 20000);

/* ---- messages in the sand on the outer beach ---- */
const sandGroup = new THREE.Group(); scene.add(sandGroup);
let sandKey = '';
const sandMeshes = [];
function paintSand(strokes) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.lineCap = g.lineJoin = 'round';
  for (const [col, w, off] of [['rgba(255,236,196,.75)', 12, -2], ['rgba(110,84,48,.95)', 9, 0]]) {
    g.strokeStyle = col; g.lineWidth = w;
    for (const st of strokes) { if (!st.length) continue; g.beginPath(); g.moveTo(st[0][0] + off, st[0][1] + off); for (const p of st.slice(1)) g.lineTo(p[0] + off, p[1] + off); if (st.length === 1) g.lineTo(st[0][0] + off + 0.1, st[0][1] + off); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function syncSand() {
  const list = S && S.season ? S.season.sand || [] : [], key = JSON.stringify(list.map(m => m.id));
  if (key === sandKey) return; sandKey = key;
  while (sandGroup.children.length) { const o = sandGroup.children.pop(); o.traverse(x => { if (x.material && x.material.map) x.material.map.dispose(); }); }
  sandMeshes.length = 0;
  for (const m of list) {
    const grp = new THREE.Group(); grp.position.set(m.x, 0.03, m.z); grp.rotation.y = m.rot + Math.PI;
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshStandardMaterial({ map: paintSand(m.strokes), transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    pl.rotation.x = -Math.PI / 2; pl.userData.sandName = m.name; grp.add(pl); sandGroup.add(grp); sandMeshes.push(pl);
  }
}
function openSandWriter() {
  if (!S || !S.me || !S.season || (!S.me.role && !S.me.isHost)) return toast('Join this vote to write in its sand.');
  const d = Math.hypot(roam.x - FIRE.x, roam.z - FIRE.z);
  if (d < 36 || d > 62) return toast('Walk out to the outer beach (near the water) to write in the sand.');
  openModal(`<h2>Write in the sand</h2><p class="sub">Draw with your finger. Everyone in this vote will see it on the beach. Each person keeps their latest 3.</p>
    <canvas id="sandcv" width="256" height="256" style="width:100%;max-width:320px;aspect-ratio:1;border-radius:14px;touch-action:none;background:#b39a68;display:block;margin:0 auto;cursor:crosshair"></canvas>
    <div class="morelist" style="margin-top:12px"><button class="btn ghost" id="sUndo">Undo</button><button class="btn ghost" id="sClr">Clear</button><button class="btn" id="sGo">Leave it in the sand</button></div><p class="err" role="alert"></p>`);
  const cv = $('#sandcv', sheet), g = cv.getContext('2d'); let strokes = [], cur = null;
  const pt = e => { const r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 255), Math.round((e.clientY - r.top) / r.height * 255)]; };
  const redraw = () => { g.clearRect(0, 0, 256, 256); g.fillStyle = '#b39a68'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#4b381d'; g.lineWidth = 9; g.lineCap = g.lineJoin = 'round';
    for (const st of strokes) { g.beginPath(); g.moveTo(st[0][0], st[0][1]); for (const p of st.slice(1)) g.lineTo(p[0], p[1]); if (st.length === 1) g.lineTo(st[0][0] + 0.1, st[0][1]); g.stroke(); } };
  redraw();
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); cur = [pt(e)]; strokes.push(cur); redraw(); };
  cv.onpointermove = e => { if (!cur) return; const p = pt(e), l = cur[cur.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 3 && cur.length < 190) { cur.push(p); redraw(); } };
  cv.onpointerup = cv.onpointercancel = () => { cur = null; };
  $('#sUndo', sheet).onclick = () => { strokes.pop(); redraw(); };
  $('#sClr', sheet).onclick = () => { strokes = []; redraw(); };
  $('#sGo', sheet).onclick = async () => {
    const ahead = roamDir(), x = roam.x + Math.sin(roam.yaw) * 1.6, z = roam.z + Math.cos(roam.yaw) * 1.6;
    try { adopt(await api.sand({ x, z, rot: roam.yaw, strokes })); closeModal(); render(); toast('Your message is in the sand. It will be there for everyone.'); }
    catch (e) { sheet.querySelector('.err').textContent = e.message; }
  };
}
moonSprite.material.map = moonTex; drawMoon([]);
const sandBtn = document.createElement('button'); sandBtn.id = 'sandBtn'; sandBtn.type = 'button'; sandBtn.hidden = true; sandBtn.textContent = '✍ Write in the sand';
document.body.appendChild(sandBtn); sandBtn.onclick = openSandWriter;


/* ---- time of day follows the viewer's clock: bright by day, dark by night ---- */
const WEATHER_K = { clear: { light: 1, fog: 1 }, rain: { light: 0.7, fog: 1.6 }, storm: { light: 0.45, fog: 2.2 }, fog: { light: 0.8, fog: 3.6 } };
function curWeather() { try { return S && S.season && S.season.weather || 'clear'; } catch (e) { return 'clear'; } }
let hemiBase = 0.55, flash = 0, nextBolt = 6, lastWeather = 'clear';
const TOD = { mode: pref.get('ryoft-tod') || 'auto' };
const cNight = { top: new THREE.Color(0x020409), hor: new THREE.Color(0x1d2b4d), low: new THREE.Color(0x0b1424), fog: new THREE.Color(0x0d1526), sea: new THREE.Color(0x0a2036), hemiS: new THREE.Color(0x4a5f9a), hemiG: new THREE.Color(0x24180c) };
const cDay = { top: new THREE.Color(0x2f6fc4), hor: new THREE.Color(0xa7d6f5), low: new THREE.Color(0x8fbbd8), fog: new THREE.Color(0xa9cfe8), sea: new THREE.Color(0x1d6a94), hemiS: new THREE.Color(0xcfe4ff), hemiG: new THREE.Color(0x8a7a58) };
const cDusk = new THREE.Color(0xff8a4a);
const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff0c2, transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
sunSprite.scale.set(150, 150, 1); scene.add(sunSprite);
const sunCore = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
sunCore.scale.set(42, 42, 1); scene.add(sunCore);
const hourNow = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
const todLabel = () => ({ auto: '🕒 Time: auto', day: '☀️ Time: day', dusk: '🌇 Time: dusk', night: '🌙 Time: night' })[TOD.mode];
function applyTod() {
  const h = TOD.mode === 'day' ? 12.5 : TOD.mode === 'dusk' ? 18.45 : TOD.mode === 'night' ? 0.5 : hourNow();
  const e = Math.sin((h - 6) / 12 * Math.PI);                       // sun height: <0 night, 1 noon
  const wk = curWeather(), WK = WEATHER_K[wk] || WEATHER_K.clear;
  const d = clamp((e + 0.12) / 0.5, 0, 1), dd = (d * d * (3 - 2 * d)) * WK.light;   // smooth 0 night … 1 day, dimmed by weather
  const glow = Math.max(0, 1 - Math.abs(e) / 0.28) * (e > -0.3 ? 1 : 0);   // warm horizon at sunrise / sunset
  const U = sky.material.uniforms;
  U.top.value.copy(cNight.top).lerp(cDay.top, dd); U.hor.value.copy(cNight.hor).lerp(cDay.hor, dd).lerp(cDusk, glow * 0.7); U.low.value.copy(cNight.low).lerp(cDay.low, dd).lerp(cDusk, glow * 0.25);
  scene.fog.color.copy(cNight.fog).lerp(cDay.fog, dd).lerp(cDusk, glow * 0.25); scene.fog.density = (0.0085 - dd * 0.0048) * WK.fog;
  ocean.material.color.copy(cNight.sea).lerp(cDay.sea, dd);
  hemi.color.copy(cNight.hemiS).lerp(cDay.hemiS, dd); hemi.groundColor.copy(cNight.hemiG).lerp(cDay.hemiG, dd); hemi.intensity = hemiBase = 0.55 + dd * 0.95;
  const ang = (h - 6) / 12 * Math.PI, sx = -260 * Math.cos(ang), sy = 300 * Math.sin(ang) + 6;
  sunSprite.position.set(sx, sy, -280); sunCore.position.copy(sunSprite.position);
  sunSprite.visible = sunCore.visible = e > -0.12; sunSprite.material.opacity = 0.55 + glow * 0.4; sunSprite.material.color.set(0xfff0c2).lerp(cDusk, glow);
  moonLight.color.set(0xa8bcff).lerp(new THREE.Color(0xfff1d6), dd); moonLight.intensity = 0.55 + dd * 1.9;
  moonLight.position.set(sx * 0.45, Math.max(40, sy * 0.45), -90);
  if (starPts) starPts.material.opacity = 0.85 * (1 - dd);
  if (moonSprite) { moonSprite.material.opacity = 1 - dd * 0.95; moonGlow.material.opacity = 0.5 * (1 - dd); }
  renderer.toneMappingExposure = 1.15 - dd * 0.2;
  fireLight.intensity = 90 - dd * 55;
  document.documentElement.style.setProperty('--tod', dd.toFixed(2));
}
applyTod(); setInterval(applyTod, 30000);
const todBtn = document.createElement('button'); todBtn.id = 'todBtn'; todBtn.type = 'button'; todBtn.hidden = true; document.body.appendChild(todBtn);
todBtn.textContent = todLabel();
todBtn.onclick = () => { const o = ['auto', 'day', 'dusk', 'night']; TOD.mode = o[(o.indexOf(TOD.mode) + 1) % o.length]; pref.set('ryoft-tod', TOD.mode); todBtn.textContent = todLabel(); applyTod(); };

/* ---- the obstacle course gate on the outer beach ---- */
const COURSE_AT = V(-33, 0, -33);
const courseGate = new THREE.Group(); courseGate.position.copy(COURSE_AT); courseGate.lookAt(0, 0, -2); scene.add(courseGate);
{
  const wood = std(0x5b3a20), rope = std(0xc9a35a, { roughness: 0.9 });
  for (const x of [-2.4, 2.4]) courseGate.add(mesh(new THREE.CylinderGeometry(0.22, 0.28, 5.2, 8), wood, x, 2.6, 0));
  courseGate.add(mesh(new THREE.BoxGeometry(5.6, 0.4, 0.4), wood, 0, 5.2, 0));
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const g = cv.getContext('2d');
  g.fillStyle = '#7a2f1d'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#e1b96e'; g.lineWidth = 8; g.strokeRect(6, 6, 500, 116);
  g.fillStyle = '#f3e3b9'; g.font = '800 54px Cinzel, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('OBSTACLE COURSE', 256, 66);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.15), new THREE.MeshBasicMaterial({ map: tx, toneMapped: false })); sign.position.set(0, 4.3, 0.25); courseGate.add(sign);
  const sign2 = sign.clone(); sign2.rotation.y = Math.PI; sign2.position.z = -0.25; courseGate.add(sign2);
  for (let i = 0; i < 5; i++) courseGate.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), rope, -1.6 + i * 0.8, 1.2, 0.0));   // hanging ropes
  // the course itself, snaking away behind the gate: beam, net frame, tiki totems
  const beam = mesh(new THREE.BoxGeometry(0.4, 0.3, 8), wood, 0, 0.6, -6); courseGate.add(beam);
  for (const z of [-2.5, -9.5]) courseGate.add(mesh(new THREE.BoxGeometry(0.5, 0.6, 0.5), wood, 0, 0.3, z));
  for (const x of [-1.8, 1.8]) courseGate.add(mesh(new THREE.CylinderGeometry(0.15, 0.2, 4.2, 6), wood, x, 2.1, -13));
  courseGate.add(mesh(new THREE.BoxGeometry(4, 0.2, 0.2), wood, 0, 4.1, -13));
  for (let i = 0; i < 6; i++) courseGate.add(mesh(new THREE.BoxGeometry(0.06, 3.6, 0.06), rope, -1.5 + i * 0.6, 2.1, -13));
  for (const [x, z, c] of [[-2, -17, 0xb3321e], [0, -17, 0x2d6a4f], [2, -17, 0xd9a93a]]) { courseGate.add(mesh(new THREE.BoxGeometry(0.6, 1.6, 0.6), std(c), x, 0.8, z)); courseGate.add(mesh(new THREE.BoxGeometry(0.76, 0.5, 0.7), wood, x, 1.9, z)); }
  const hit = new THREE.Mesh(new THREE.SphereGeometry(3.4, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 2.4; courseGate.add(hit); courseGate.userData.hit = hit;
  const pole = mesh(new THREE.CylinderGeometry(0.04, 0.04, 6.4, 5), std(0xb8b8b8), 3.2, 3.2, 0); courseGate.add(pole);
  courseGate.add(mesh(new THREE.BoxGeometry(1.2, 0.8, 0.04), std(0xd9a93a), 3.8, 5.9, 0));
}

/* ---- the shrine: a giant gold trophy, a Statue of Liberty version of the winner, candles and offerings, out past the outer beach ---- */
const SHRINE_AT = V(-26, 0, 54);
const shrine = new THREE.Group(); shrine.position.copy(SHRINE_AT); shrine.visible = false; scene.add(shrine); shrine.lookAt(FIRE.x, 0, FIRE.z);
const shrineUD = { key: '', statue: null, flames: [], plates: [], candles: [], name: '' };
const shrineGold = std(0xe9b838, { metalness: 0.5, roughness: 0.32, emissive: 0x6b4808 });
const shrineStone = std(0x9c9688, { roughness: 0.95 });
const shrineGlow = (color, s, x, y, z, op = 0.9) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sp.scale.set(s, s * 1.2, 1); sp.position.set(x, y, z); return sp; };
function shrinePlate(w, h, pw, ph, draw, x, y, z, ry = 0) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: true })); m.position.set(x, y, z); m.rotation.y = ry; shrine.add(m);
  const o = { c, tex, mesh: m, redraw: name => { draw(c.getContext('2d'), w, h, name); tex.needsUpdate = true; } }; shrineUD.plates.push(o); return o;
}
const fitText = (g, txt, maxW, size, wt = 700) => { let fs = size; g.font = `${wt} ${fs}px Georgia, serif`; while (g.measureText(txt).width > maxW && fs > 16) { fs -= 3; g.font = `${wt} ${fs}px Georgia, serif`; } };
{
  // stepped stone platform that rises out of the sea
  for (const [r, y0, h] of [[36, -5, 7.5], [31, 2.5, 2.5], [26, 5, 2.5]]) shrine.add(mesh(new THREE.CylinderGeometry(r, r + 1.5, h, 40), shrineStone, 0, y0 + h / 2, 0));
  const TOP = 7.5;
  // the trophy: a lathe cup, a stem, a foot, two loop handles, a wooden base with a CHAMPION plaque, a torch flame on top
  const prof = [[0, 0], [15, 0], [15, 2], [12, 2.4], [12, 4.4], [6.4, 6.4], [3.2, 8.6], [3, 18], [5.6, 19.6], [5.6, 21.4], [3.6, 23], [3.6, 24], [9, 26], [14, 32], [17, 41], [18.2, 50], [18, 56], [17, 57.2]].map(([r, y]) => new THREE.Vector2(r, y));
  const tro = new THREE.Group(); tro.position.y = TOP + 6; shrine.add(tro);
  tro.add(mesh(new THREE.LatheGeometry(prof, 48), shrineGold, 0, 0, 0));
  const inner = mesh(new THREE.CircleGeometry(16.6, 40), std(0x2a1404, { emissive: 0xff7a18, emissiveIntensity: 0.55 }), 0, 56.6, 0, false); inner.rotation.x = -Math.PI / 2; tro.add(inner);
  for (const s of [-1, 1]) { const h = mesh(new THREE.TorusGeometry(8.5, 1.9, 10, 30), shrineGold, s * 22.5, 41, 0); tro.add(h); }
  const fl = new THREE.Group(); fl.position.y = 57; tro.add(fl);
  for (let i = 0; i < 5; i++) { const a = mesh(new THREE.ConeGeometry(4.2 - i * 0.5, 16 + i * 2.5, 12), new THREE.MeshBasicMaterial({ color: [0xe2461a, 0xff8a26, 0xffb02e, 0xffd25a, 0xfff2b0][i], transparent: true, opacity: 0.9 - i * 0.05, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), (i - 2) * 1.1, 8 + i, (i % 2 ? 1 : -1) * 0.8, false); fl.add(a); shrineUD.flames.push(a); }
  fl.add(shrineGlow(0xffc060, 70, 0, 14, 0, 0.7)); shrineUD.flameG = fl;
  const base = mesh(new THREE.BoxGeometry(34, 6, 34), std(0x5a3219, { roughness: 0.8 }), 0, TOP + 3, 0); shrine.add(base);
  shrinePlate(512, 128, 22, 4.6, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#8a5a0c'); gr.addColorStop(0.5, '#fff0a8'); gr.addColorStop(1, '#8a5a0c'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#3a1a06'; g.font = '800 76px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CHAMPION', w / 2, h / 2 + 4); }, 0, TOP + 3, 17.1).redraw('');
  shrinePlate(512, 512, 17, 17, (g, w, h, name) => { g.clearRect(0, 0, w, h); g.fillStyle = '#fff3b8'; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 90 : 200, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(256 + Math.cos(a) * r, 220 + Math.sin(a) * r); } g.closePath(); g.fill(); g.lineWidth = 10; g.strokeStyle = '#8a5a0c'; g.stroke(); g.fillStyle = '#4a2a06'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, (name || '').toUpperCase(), 470, 76, 800); g.fillText((name || '').toUpperCase(), 256, 452); }, 0, TOP + 6 + 40, 17.9);
  tro.add(shrineGlow(0xffd36a, 150, 0, 40, -10, 0.38));
  // a beam of light from the flame into the night
  shrine.add(mesh(new THREE.CylinderGeometry(7, 24, 260, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), 0, TOP + 6 + 57 + 130, 0, false));
  const pl = new THREE.PointLight(0xffd080, 5000, 260); pl.position.set(0, TOP + 40, 24); shrine.add(pl);
  // the tablet on the left
  shrine.add(mesh(new THREE.BoxGeometry(30, 40, 4.6), shrineStone, -54, 20, -2)); shrine.add(mesh(new THREE.CylinderGeometry(20, 22, 5, 28), shrineStone, -54, -0.5, 0));
  shrinePlate(512, 640, 26, 32.5, (g, w, h, name) => { g.fillStyle = '#8f897b'; g.fillRect(0, 0, w, h); for (let q = 0; q < 1200; q++) { g.fillStyle = `rgba(${60 + Math.random() * 80},${55 + Math.random() * 80},${50 + Math.random() * 70},.16)`; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); } g.textAlign = 'center'; g.textBaseline = 'middle'; const carve = (t, y, s, wt = 700) => { fitText(g, t, 440, s, wt); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillText(t, w / 2 + 1, y + 3); g.fillStyle = '#2b2722'; g.fillText(t, w / 2, y); }; carve('THE SHRINE OF', 90, 44); carve((name || '').toUpperCase(), 210, 90, 800); carve('CHAMPION OF THE', 340, 40); carve('FINAL TRIBAL VOTE', 395, 44); carve('5 OF 10 JURY VOTES', 500, 34); }, -54, 20, 0.6);
  // the offering platter of wings in front, candles on every step, flowers, tiki torches round the rim
  const plat = new THREE.Group(); plat.position.set(0, TOP + 0.6, 24); shrine.add(plat); plat.add(mesh(new THREE.CylinderGeometry(5.2, 5.2, 0.5, 24), shrineGold, 0, 0.25, 0));
  for (let i = 0; i < 16; i++) { const w = mesh(new THREE.SphereGeometry(1.15, 10, 8), std(0xb8571f, { roughness: 0.45 }), (Math.random() - 0.5) * 4.4, 1.2 + (i % 3) * 0.9, (Math.random() - 0.5) * 4.4); w.scale.set(1.5, 0.85, 1); w.rotation.y = Math.random() * 6; plat.add(w); }
  const wax = std(0xf5ecd4, { roughness: 0.6 });
  for (const [r, y, n] of [[29, 7.5, 36], [24, 5, 30], [34, 2.5, 40]]) for (let i = 0; i < n; i++) { const a = i / n * 6.283; if (a > 1.2 && a < 1.9 && r < 30) continue; const c = new THREE.Group(); c.position.set(Math.sin(a) * r, y, Math.cos(a) * r); c.add(mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.5, 8), wax, 0, 0.75, 0, false)); const f = shrineGlow(0xffb44a, 2.2, 0, 1.9, 0, 0.95); c.add(f); c.userData.f = f; c.userData.ph = Math.random() * 6; shrine.add(c); shrineUD.candles.push(c); }
  for (let i = 0; i < 46; i++) { const a = Math.random() * 6.283, r = 21 + Math.random() * 13, fl2 = mesh(new THREE.SphereGeometry(0.7 + Math.random() * 0.5, 8, 6), std([0xe8506a, 0xf2d24a, 0xf08a3c, 0xf5f0e6, 0xb36bd6][i % 5]), Math.sin(a) * r, 2.6 + (r < 27 ? 5 : 0) + 0.4, Math.cos(a) * r, false); shrine.add(fl2); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + 0.4, x = Math.sin(a) * 36, z = Math.cos(a) * 36, t = new THREE.Group(); t.position.set(x, 2.5, z); t.add(mesh(new THREE.CylinderGeometry(0.45, 0.6, 14, 8), std(0x5b3a20), 0, 7, 0, false)); t.add(mesh(new THREE.CylinderGeometry(2.4, 1.2, 1.8, 10), std(0x2a1a0e), 0, 14.4, 0, false)); const f = shrineGlow(0xff9a3a, 11, 0, 17, 0, 0.95); t.add(f); t.userData.f = f; t.userData.ph = i; shrine.add(t); shrineUD.flames.push({ tiki: t }); }
  // the giant hit area for taps
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(40, 40, 90, 10), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 40; shrine.add(hit); shrine.userData.hit = hit;
  shrine.userData.statueAt = new THREE.Group(); shrine.userData.statueAt.position.set(56, 0, -2); shrine.add(shrine.userData.statueAt);
  const sa = shrine.userData.statueAt; sa.add(mesh(new THREE.CylinderGeometry(17, 19, 7, 30), shrineStone, 0, -1.5, 0)); sa.add(mesh(new THREE.BoxGeometry(19, 22, 19), shrineStone, 0, 13, 0));
  const pcv = shrinePlate(512, 256, 15, 7.5, (g, w, h, name) => { g.fillStyle = '#8f897b'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'SOLE SURVIVOR', 440, 56); g.fillStyle = '#2b2722'; g.fillText('SOLE SURVIVOR', w / 2, 70); fitText(g, (name || '').toUpperCase(), 450, 74, 800); g.fillText((name || '').toUpperCase(), w / 2, 170); }, 0, 13, 9.6);
}
function shrineWinner() {
  try {
    if (!S || !S.season) return null;
    const fins = S.finalists || [], R = S.results || [];
    if (S.revealed && R.length) { const n = {}; R.forEach(r => { n[r.finalistId] = (n[r.finalistId] || 0) + 1; }); const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; const f = fins.find(x => x.id === (top && top[0])); if (f) return { id: f.id, name: f.name, color: f.color, look: f.look }; }
    const a = fins.find(x => /amanda/i.test(x.name)); return a ? { id: a.id, name: a.name, color: a.color, look: a.look } : null;
  } catch (e) { return null; }
}
function setShrine(win) {
  const key = win ? win.id + '|' + win.name : ''; if (key === shrineUD.key) return; shrineUD.key = key; shrine.visible = !!win; shrineUD.name = win ? win.name : '';
  if (!win) return;
  shrineUD.plates.forEach(o => o.redraw(win.name));
  const sa = shrine.userData.statueAt; if (shrineUD.statue) { sa.remove(shrineUD.statue); shrineUD.statue = null; }
  const SC = 16, av = makeAvatar('shrine-' + win.id, win.color, win.look, 'walker'); av.scale.setScalar(SC); av.position.set(0, 24 + 0.93 * SC, 0);
  const gm = shrineGold.clone(); av.traverse(o => { if (o.isMesh) { o.material = gm; o.castShadow = false; } });
  const u = av.userData; u.armsG[1].rotation.x = -3.05; u.armsG[1].rotation.z = -0.1; u.armsG[0].rotation.x = 0.15;
  const torch = new THREE.Group(); torch.position.set(0, -0.78, 0); torch.add(mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.3, 8), gm, 0, 0, 0, false)); torch.add(mesh(new THREE.CylinderGeometry(0.09, 0.04, 0.05, 10), gm, 0, -0.16, 0, false)); const tf = shrineGlow(0xffb040, 0.55, 0, -0.27, 0, 1); torch.add(tf); u.armsG[1].add(torch); shrineUD.torchGlow = tf;
  for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.38, r = mesh(new THREE.ConeGeometry(0.014, 0.16, 6), gm, Math.sin(a) * 0.15, 0.13 + Math.cos(a) * 0.06, -0.03, false); r.rotation.z = -a; u.head.add(r); }
  sa.add(av); shrineUD.statue = av;
  const lamp = new THREE.PointLight(0xffd080, 2400, 170); lamp.position.set(0, 52, 14); sa.add(lamp);
  if (!shrineUD.lampAdded) shrineUD.lampAdded = true;
}
function tickShrine(dt, t) {
  if (((t * 1) | 0) !== shrineUD.sec) { shrineUD.sec = (t * 1) | 0; setShrine(shrineWinner()); }
  if (!shrine.visible) return;
  shrineUD.flames.forEach((f, i) => { if (f.tiki) { const g = f.tiki.userData.f; g.scale.set(11 + Math.sin(t * 9 + i) * 1.5, 13 + Math.sin(t * 7 + i * 2) * 2, 1); } else { f.scale.y = 1 + Math.sin(t * 8 + i * 1.7) * 0.14; f.scale.x = 1 + Math.cos(t * 6 + i) * 0.08; } });
  shrineUD.candles.forEach(c => { const f = c.userData.f; f.scale.set(2.2 + Math.sin(t * 10 + c.userData.ph) * 0.3, 2.6 + Math.sin(t * 8 + c.userData.ph) * 0.4, 1); });
  if (shrineUD.torchGlow) { const s = 0.55 + Math.sin(t * 9) * 0.06; shrineUD.torchGlow.scale.set(s, s * 1.2, 1); }
}
function shrineLit() { return parseInt(pref.get('ryo-candles') || '0', 10) || 0; }
function openShrine() {
  const nm = shrineUD.name || 'the champion', n = shrineLit();
  openModal(`<h2>🏆 The Shrine of ${esc(nm)}</h2><p class="sub">Winner of the Final Tribal vote. The trophy is taller than the Statue of Liberty, and the golden statue on the right is ${esc(nm)} holding the torch. Anyone can visit, any time.</p>
    <p class="note">You have lit <b id="cn">${n}</b> candle${n === 1 ? '' : 's'} here on this device.</p>
    <div class="hrow"><span>Show your respect</span><span class="acts"><button class="btn ghost sm" id="cdl">🕯 Light a candle</button><button class="btn ghost sm" id="cwg">🍗 Leave a wing</button></span></div>
    <button class="btn" id="cvis">🧭 Walk up to the shrine</button>`);
  $('#cdl', sheet).onclick = () => { const k = shrineLit() + 1; pref.set('ryo-candles', String(k)); $('#cn', sheet).textContent = k; toast(`A candle flickers on the steps. ${nm} can feel it.`); };
  $('#cwg', sheet).onclick = () => toast(pickOf([`A wing for ${nm}. May it help you take big steps.`, `You leave a wing at the foot of the trophy. The seagulls respect it.`, `${nm} will never forget this wing.`]));
  $('#cvis', sheet).onclick = () => { closeModal(); startShrine(); };
}
function startShrine() {
  const a0 = Math.atan2(SHRINE_AT.x - FIRE.x, SHRINE_AT.z - FIRE.z), a1 = a0 + 1.4;
  roam.x = FIRE.x + Math.sin(a1) * 60; roam.z = FIRE.z + Math.cos(a1) * 60;
  const dx = SHRINE_AT.x - roam.x, dz = SHRINE_AT.z - roam.z; roam.yaw = Math.atan2(dx, dz); roam.pitch = Math.atan2(40, Math.hypot(dx, dz));
  goToPose(roamPose(), 'roam'); syncRoamUi();
}
const shrineBtn = document.createElement('button'); shrineBtn.id = 'shrineBtn'; shrineBtn.type = 'button'; shrineBtn.hidden = true; shrineBtn.textContent = '🏆 Visit the shrine'; document.body.appendChild(shrineBtn);
shrineBtn.onclick = () => startShrine();
const COURSE_KEY = 'ryoft-course';
function fmtCourse(ms) { const s = ms / 1000; return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`; }
function courseBoardHtml(hl) {
  const lb = S.courseBoard || [];
  return `<h3>🏃 Obstacle course: fastest</h3>${lb.length ? `<ol class="lb">${lb.map(r => `<li class="${S.me && r.name === S.me.name ? 'me' : ''}"><span>${['🥇', '🥈', '🥉'][lb.indexOf(r)] || ''} ${esc(r.name)}${S.me && r.name === S.me.name ? ' (you)' : ''}</span><b>${fmtCourse(r.ms)}</b></li>`).join('')}</ol>` : '<p class="note">Nobody has finished the course yet.</p>'}`;
}
function openCourse() {
  if (!S || !S.me) return toast('Log in to run the obstacle course.');
  let raf = 0, closed = false, stage = 0, T0 = 0, penalty = 0, stageT = 0, last = performance.now(), msg = '', done = false;
  const keys2 = new Set(); const kd = e => { keys2.add(e.key.toLowerCase()); }, ku = e => keys2.delete(e.key.toLowerCase());
  openModal(`<h2>Obstacle course</h2><p class="sub" id="cSub">Three stages: balance beam, rope net, tiki memory. Falls and slips add 3 seconds. Fastest total wins.</p>
    <div class="game"><canvas id="oc" width="720" height="360" aria-label="Obstacle course"></canvas></div>
    <div class="grow" id="cCtl"></div><p class="note" id="cNote" style="text-align:center"></p><div id="cEnd"></div>`, 'wide', () => { closed = true; cancelAnimationFrame(raf); removeEventListener('keydown', kd); removeEventListener('keyup', ku); });
  addEventListener('keydown', kd); addEventListener('keyup', ku);
  const cv = $('#oc', sheet), g = cv.getContext('2d'), W = 720, H = 360, ctl2 = $('#cCtl', sheet), note = $('#cNote', sheet), endEl = $('#cEnd', sheet), sub = $('#cSub', sheet);
  const total = () => (performance.now() - T0) + penalty * 1000;
  let tilt = 0, vel = 0, prog = 0, fell = 0, hold = 0, lastSide = 0, seq = [], entered = [], showT = 0, pal = [];
  const SYM = ['🔥', '🌴', '🦀', '🐚', '🗿', '🦈', '🥥', '🌊'];
  const penal = (why) => { penalty += 3; msg = why + ' +3s'; fell = 0.9; };
  const bg = () => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#16304d'); gr.addColorStop(0.7, '#3d6e8f'); gr.addColorStop(1, '#c8ad77'); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
  const hud = () => { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 0, W, 38); g.fillStyle = '#f3e3b9'; g.font = '700 20px Inter, system-ui, sans-serif'; g.textAlign = 'left'; g.fillText(`Stage ${stage} of 3`, 14, 26); g.textAlign = 'right'; g.fillText(fmtCourse(total()), W - 14, 26); g.textAlign = 'center'; g.fillStyle = '#ffb347'; g.fillText(msg, W / 2, 26); };
  const person = (x, y, lean, scale = 1) => { g.save(); g.translate(x, y); g.rotate(lean); g.scale(scale, scale); g.fillStyle = '#e8c39e'; g.beginPath(); g.arc(0, -64, 11, 0, 7); g.fill(); g.strokeStyle = '#c0392b'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -52); g.lineTo(0, -20); g.stroke(); g.strokeStyle = '#2c3e50'; g.beginPath(); g.moveTo(0, -20); g.lineTo(-8, 0); g.moveTo(0, -20); g.lineTo(8, 0); g.stroke(); g.strokeStyle = '#e8c39e'; g.lineWidth = 6; g.beginPath(); g.moveTo(-26, -40 + lean * 20); g.lineTo(0, -48); g.lineTo(26, -40 - lean * 20); g.stroke(); g.restore(); };
  const setStage = n => {
    stage = n; msg = ''; stageT = 0;
    if (n === 1) { tilt = 0; vel = 0; prog = 0; ctl2.innerHTML = '<button class="btn big" id="bl">◀ Lean left</button><button class="btn big" id="br">Lean right ▶</button>'; note.textContent = 'Stage 1 — keep your balance across the beam. Hold the buttons (or A / D, ← / →) to lean against the wobble.'; $('#bl', sheet).onpointerdown = () => keys2.add('arrowleft'); $('#br', sheet).onpointerdown = () => keys2.add('arrowright'); for (const id of ['#bl', '#br']) { $(id, sheet).onpointerup = $(id, sheet).onpointerleave = () => { keys2.delete('arrowleft'); keys2.delete('arrowright'); }; } }
    else if (n === 2) { prog = 0; lastSide = 0; ctl2.innerHTML = '<button class="btn big" id="cl">🤚 Left hand</button><button class="btn big" id="cr">Right hand 🤚</button>'; note.textContent = 'Stage 2 — climb the rope net. Alternate left and right hands as fast as you can (or A / D). The same hand twice makes you slip.'; const climb = side => { if (stage !== 2 || done) return; if (side === lastSide) { penal('Slipped!'); prog = Math.max(0, prog - 6); } else { prog += 4.2; lastSide = side; } if (prog >= 100) next(); }; $('#cl', sheet).onpointerdown = () => climb(-1); $('#cr', sheet).onpointerdown = () => climb(1); sheet._climb = climb; }
    else if (n === 3) { const pool = SYM.slice().sort(() => Math.random() - 0.5); seq = pool.slice(0, 5); pal = pool.slice(0, 8).sort(() => Math.random() - 0.5); entered = []; showT = 4; ctl2.innerHTML = '<div class="symrow" style="display:flex;flex-wrap:wrap;gap:10px;justify-content:center;max-width:480px" id="sy"></div>'; note.textContent = 'Stage 3 — memorize the tiki order, then tap the symbols in the same order.'; const sy = $('#sy', sheet); sy.innerHTML = pal.map(s2 => `<button class="btn big" data-s="${s2}" style="font-size:30px;min-width:64px" disabled>${s2}</button>`).join(''); sy.querySelectorAll('button').forEach(b => { b.onclick = () => { if (stage !== 3 || showT > 0 || done) return; const want = seq[entered.length]; if (b.dataset.s === want) { entered.push(want); if (entered.length === seq.length) next(); } else { penal('Wrong totem!'); entered = []; showT = 2.5; sy.querySelectorAll('button').forEach(x => x.disabled = true); } }; }); }
  };
  addEventListener('keydown', e => { if (closed || stage !== 2) return; const k = e.key.toLowerCase(); if (k === 'a' || k === 'arrowleft') sheet._climb && sheet._climb(-1); if (k === 'd' || k === 'arrowright') sheet._climb && sheet._climb(1); });
  async function next() {
    if (stage < 3) return setStage(stage + 1);
    done = true; const ms = Math.round(total()); stage = 4; ctl2.innerHTML = ''; note.textContent = '';
    sub.textContent = `You finished in ${fmtCourse(ms)}${penalty ? ` (including ${penalty}s of penalties)` : ''}!`;
    try { adopt(await api.course(ms)); } catch (e) { endEl.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
    endEl.innerHTML += courseBoardHtml(ms) + '<div class="grow"><button class="btn" id="again">Run it again</button></div>';
    const ag = $('#again', sheet); if (ag) ag.onclick = () => { closeModal(); openCourse(); };
  }
  function frame(now) {
    if (closed) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; fell = Math.max(0, fell - dt);
    bg();
    if (stage === 0) { g.fillStyle = '#f3e3b9'; g.font = '800 42px Cinzel, Georgia, serif'; g.textAlign = 'center'; g.fillText('SURVIVOR COURSE', W / 2, 140); g.font = '600 20px Inter, system-ui, sans-serif'; g.fillText('Balance · Climb · Remember', W / 2, 180); }
    else if (stage === 1) {
      stageT += dt; const wob = (0.6 + Math.min(1.2, stageT / 8)) * (Math.sin(stageT * 2.3) * 0.9 + Math.sin(stageT * 5.1 + 1) * 0.6);
      const push = (keys2.has('arrowleft') || keys2.has('a') ? -1 : 0) + (keys2.has('arrowright') || keys2.has('d') ? 1 : 0);
      vel += (tilt * 1.8 + wob * 0.9 - push * 4.2) * dt; vel *= 0.985; tilt += vel * dt;
      if (Math.abs(tilt) > 1) { penal('Fell off!'); tilt = 0; vel = 0; }
      prog += 13.5 * dt * (1 - Math.min(0.5, Math.abs(tilt) * 0.5));
      g.fillStyle = '#5b3a20'; g.fillRect(40, 250, W - 80, 16); g.fillStyle = '#e1b96e'; g.fillRect(40 + (W - 80) * prog / 100 - 3, 244, 6, 28);
      person(60 + (W - 120) * Math.min(1, prog / 100), 250, tilt * 0.55 + (fell > 0 ? 1 : 0) * Math.sin(now / 40) * 0.3, 1.4);
      g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(W / 2 - 120, 62, 240, 10); g.fillStyle = Math.abs(tilt) > 0.7 ? '#e74c3c' : '#2ecc71'; g.fillRect(W / 2 + tilt * 120 - 5, 56, 10, 22);
      if (prog >= 100) next();
    } else if (stage === 2) {
      g.strokeStyle = '#c9a35a'; g.lineWidth = 3; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(180 + i * 45, 40); g.lineTo(180 + i * 45, H); g.stroke(); } for (let j = 0; j < 8; j++) { g.beginPath(); g.moveTo(180, 70 + j * 40); g.lineTo(540, 70 + j * 40); g.stroke(); }
      const y = H - 30 - (H - 100) * prog / 100; person(360 + Math.sin(prog * 0.6) * 22, y + 70, Math.sin(prog * 0.6) * 0.2, 1.1);
      g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(W - 40, 60, 14, 270); g.fillStyle = '#ffb347'; g.fillRect(W - 40, 330 - 270 * prog / 100, 14, 270 * prog / 100);
    } else if (stage === 3) {
      g.font = '56px serif'; g.textAlign = 'center'; const sy = $('#sy', sheet);
      if (showT > 0) { showT -= dt; for (let i = 0; i < seq.length; i++) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(90 + i * 110, 120, 96, 110); g.fillStyle = '#fff'; g.fillText(seq[i], 138 + i * 110, 200); } g.font = '600 20px Inter, system-ui, sans-serif'; g.fillStyle = '#f3e3b9'; g.fillText(`Remember… ${Math.ceil(showT)}`, W / 2, 280); if (showT <= 0 && sy) sy.querySelectorAll('button').forEach(b => b.disabled = false); }
      else { for (let i = 0; i < seq.length; i++) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(90 + i * 110, 120, 96, 110); if (entered[i]) { g.fillStyle = '#fff'; g.fillText(entered[i], 138 + i * 110, 200); } else { g.fillStyle = '#f3e3b9'; g.font = '800 40px Inter'; g.fillText('?', 138 + i * 110, 192); g.font = '56px serif'; } } }
    } else if (stage === 4) { g.fillStyle = '#ffd36b'; g.font = '800 56px Cinzel, Georgia, serif'; g.textAlign = 'center'; g.fillText('FINISH!', W / 2, 180); g.font = '700 30px Inter, system-ui, sans-serif'; g.fillStyle = '#fff'; g.fillText(fmtCourse(Math.round(total())), W / 2, 230); }
    if (stage >= 1 && stage <= 3 && !done) hud();
    raf = requestAnimationFrame(frame);
  }
  ctl2.innerHTML = '<button class="btn big" id="go">Start the course</button>';
  $('#go', sheet).onclick = () => { T0 = performance.now(); penalty = 0; setStage(1); };
  endEl.innerHTML = courseBoardHtml(0);
  raf = requestAnimationFrame(frame);
}


/* ---- weather: rain, storms with lightning, fog (the host picks it for the vote) ---- */
const RAIN_N = 2600, rainPos = new Float32Array(RAIN_N * 3);
for (let i = 0; i < RAIN_N; i++) rainPos.set([(Math.random() - 0.5) * 70, Math.random() * 30, (Math.random() - 0.5) * 70], i * 3);
const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0xbfd6f2, size: 0.14, transparent: true, opacity: 0.6, fog: false, depthWrite: false })); rain.frustumCulled = false; rain.visible = false; scene.add(rain);
function tickWeather(dt, t) {
  const wk = curWeather();
  if (wk !== lastWeather) { lastWeather = wk; applyTod(); }
  rain.visible = wk === 'rain' || wk === 'storm';
  if (rain.visible) {
    const p = rainGeo.attributes.position, sp = wk === 'storm' ? 34 : 22;
    rain.position.set(camera.position.x, 0, camera.position.z);
    for (let i = 0; i < RAIN_N; i++) { let y = p.getY(i) - sp * dt; if (y < 0) y += 30; p.setY(i, y); p.setX(i, p.getX(i) + (wk === 'storm' ? 6 : 1.5) * dt * (i % 2 ? 1 : 0.6)); if (p.getX(i) > 35) p.setX(i, -35); }
    p.needsUpdate = true;
  }
  if (wk === 'storm') { nextBolt -= dt; if (nextBolt <= 0) { flash = 1; nextBolt = 4 + Math.random() * 7; } }
  flash = Math.max(0, flash - dt * 2.6);
  hemi.intensity = hemiBase + flash * 3.2 * (Math.sin(t * 90) > -0.4 ? 1 : 0.4);
}

/* ---- torches burn out as the votes come in ---- */
function syncTorches() {
  const real = S && S.season ? S.jurors.filter(x => !x.bot) : [], n = S && S.season ? S.seats : 4, j = real.length, v = j ? real.filter(x => x.voted).length : 0;
  const lit = !j || S.season.endedAt ? n : Math.round(n * (1 - v / j));
  hotTorches.forEach((f, i) => { f.g.visible = i < lit; });
}


/* ---- the voting urn: after the host finalizes, walk up and read every parchment ---- */
const urnG = new THREE.Group(); urnG.position.set(3.4, 0, 3.2); scene.add(urnG);
{
  const clay = std(0x7a3d22), gold = std(0xd8a73a);
  urnG.add(mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.6, 10), std(0x5a3a1e), 0, 0.3, 0));
  urnG.add(mesh(lathe([[0.001, 0], [0.34, 0.02], [0.5, 0.25], [0.44, 0.55], [0.3, 0.72], [0.26, 0.82], [0.34, 0.9], [0.001, 0.9]]), clay, 0, 0.6, 0));
  const rim = mesh(new THREE.TorusGeometry(0.33, 0.04, 6, 16), gold, 0, 1.5, 0); rim.rotation.x = Math.PI / 2; urnG.add(rim);
  const band = mesh(new THREE.TorusGeometry(0.49, 0.025, 6, 20), gold, 0, 0.95, 0); band.rotation.x = Math.PI / 2; urnG.add(band);
  const paper = mesh(new THREE.BoxGeometry(0.4, 0.02, 0.28), std(0xf0e0b4), 0.05, 1.46, 0.02); paper.rotation.set(0.12, 0.4, 0.15); urnG.add(paper); urnG.userData.paper = paper;
  const hit = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 0.9; urnG.add(hit); urnG.userData.hit = hit;
  const call = new THREE.Group(); call.visible = false; urnG.add(call); urnG.userData.call = call;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd36a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); glow.scale.set(7, 7, 1); glow.position.y = 1.2; call.add(glow); call.userData.glow = glow;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.7, 14, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); beam.position.y = 7.4; call.add(beam); call.userData.beam = beam;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.07, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.08; call.add(ring); call.userData.ring = ring;
  const sc = document.createElement('canvas'); sc.width = 512; sc.height = 320; const sx = sc.getContext('2d');
  sx.fillStyle = '#4a2f18'; sx.fillRect(0, 0, 512, 320); sx.strokeStyle = '#e8b04a'; sx.lineWidth = 10; sx.strokeRect(10, 10, 492, 300);
  sx.fillStyle = '#ffd36a'; sx.textAlign = 'center'; sx.textBaseline = 'middle'; sx.font = '800 62px system-ui, sans-serif'; sx.fillText('START THE', 256, 78); sx.fillText('FINALE!', 256, 152);
  sx.fillStyle = '#fff5d6'; sx.font = '700 38px system-ui, sans-serif'; sx.fillText('Click me, then the urn', 256, 232); sx.font = '60px system-ui'; sx.fillText('🔥', 256, 282);
  const stx = new THREE.CanvasTexture(sc); stx.colorSpace = THREE.SRGBColorSpace; stx.anisotropy = 4;
  const sign = new THREE.Group(); sign.position.set(-1.6, 0, 1.5); sign.rotation.y = -0.35; call.add(sign);
  sign.add(mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.5, 8), std(0x5a3a1e), 0, 0.75, 0));
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.19), new THREE.MeshBasicMaterial({ map: stx, fog: false })); board.position.set(0, 1.75, 0.06); sign.add(board);
  sign.add(mesh(new THREE.BoxGeometry(2.0, 1.29, 0.08), std(0x3a230f), 0, 1.75, 0)); call.userData.sign = sign; urnG.userData.board = board;
}
function tapBooth() {
  if (!S || !S.season) return toast('Join a vote first.');
  if (S.season.endedAt || S.revealed) return openReveal();
  if (!S.season.casesShown) return openModal(`<h2>The voting booth</h2>${sealedNote()}`);
  const r = S.me && S.me.role; if (r !== 'jury') pref.set('ryo-booth-tapped-' + S.season.id, '1');
  caseTour(r === 'jury' && S.votingOpen ? 'Read each case, then you will vote at the end.' : r && r !== 'jury' ? (r === 'finalist' ? 'You are a finalist, so you cannot vote. Only jurors vote. Read the cases while the jury decides.' : 'Only jurors can vote. You can read the cases.') : !S.votingOpen ? 'Voting is not open yet. Read the cases while you wait.' : 'Pick a seat first (More menu) to vote as a juror.');
}
// a big shining light over the cases stage once voting opens, so everyone notices that something changed
const stageCall = new THREE.Group(); stageCall.position.set(STAGE.x, 0, STAGE.z); stageCall.visible = false; scene.add(stageCall);
{
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x9fd0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); glow.scale.set(8, 8, 1); glow.position.y = 2.2; stageCall.add(glow); stageCall.userData.glow = glow;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.3, 16, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); beam.position.y = 8.2; stageCall.add(beam); stageCall.userData.beam = beam;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.08, 8, 48), new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.1; stageCall.add(ring); stageCall.userData.ring = ring;
  const sc = document.createElement('canvas'); sc.width = 512; sc.height = 320; const sx = sc.getContext('2d');
  sx.fillStyle = '#1d3350'; sx.fillRect(0, 0, 512, 320); sx.strokeStyle = '#9fd0ff'; sx.lineWidth = 10; sx.strokeRect(10, 10, 492, 300);
  sx.fillStyle = '#d8ecff'; sx.textAlign = 'center'; sx.textBaseline = 'middle'; sx.font = '800 60px system-ui, sans-serif'; sx.fillText('VOTING IS OPEN', 256, 78); sx.fillText('WATCH FIRST', 256, 150);
  sx.fillStyle = '#fff5d6'; sx.font = '700 36px system-ui, sans-serif'; sx.fillText('Tap the stage: cases + Q&A', 256, 232); sx.font = '56px system-ui'; sx.fillText('🎬', 256, 282);
  const tx = new THREE.CanvasTexture(sc); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.62), new THREE.MeshBasicMaterial({ map: tx, fog: false })); board.position.set(0, 5.6, 0); stageCall.add(board); stageCall.userData.board = board;
}
// a golden light over the voting booth once you have watched the cases and have not voted yet
const boothCall = new THREE.Group(); boothCall.position.set(BOOTH.x, 0, BOOTH.z); boothCall.visible = false; scene.add(boothCall);
{
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd36a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); glow.scale.set(8, 8, 1); glow.position.y = 2.2; boothCall.add(glow); boothCall.userData.glow = glow;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.3, 16, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe3a0, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); beam.position.y = 8.2; boothCall.add(beam); boothCall.userData.beam = beam;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.08, 8, 48), new THREE.MeshBasicMaterial({ color: 0xffe3a0, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.1; boothCall.add(ring); boothCall.userData.ring = ring;
  const sc = document.createElement('canvas'); sc.width = 512; sc.height = 320;
  window.__paintBooth = isJ => { const sx = sc.getContext('2d'); sx.clearRect(0, 0, 512, 320);
    sx.fillStyle = '#4a3410'; sx.fillRect(0, 0, 512, 320); sx.strokeStyle = '#ffd36a'; sx.lineWidth = 10; sx.strokeRect(10, 10, 492, 300);
    sx.fillStyle = '#fff0c4'; sx.textAlign = 'center'; sx.textBaseline = 'middle'; sx.font = '800 60px system-ui, sans-serif';
    if (isJ) { sx.fillText('NOW VOTE', 256, 78); sx.fillText('TAP THE BOOTH', 256, 150); } else { sx.fillText('THE JURY VOTES', 256, 78); sx.fillText('TAP THE BOOTH', 256, 150); }
    sx.fillStyle = '#fff5d6'; sx.font = '700 36px system-ui, sans-serif'; sx.fillText(isJ ? 'Cast your vote for the winner' : 'See how the vote is going', 256, 232); sx.font = '56px system-ui'; sx.fillText('🗳️', 256, 282); boothTx.needsUpdate = true; };
  const boothTx = new THREE.CanvasTexture(sc); window.__paintBooth(true);
  const tx = boothTx; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.62), new THREE.MeshBasicMaterial({ map: tx, fog: false })); board.position.set(0, 5.6, 0); boothCall.add(board); boothCall.userData.board = board;
}
// a floating "x of x votes" meter above the urn while voting is open
const setBoothSign = isJ => { try { window.__paintBooth(isJ); } catch (e) { /* ignore */ } };
const urnMeter = (() => {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, fog: false })); sp.scale.set(3.6, 1.8, 1); sp.position.set(0, 3.6, 0); sp.visible = false; urnG.add(sp);
  let last = '';
  return { sp, set(v, n) {
    const key = v + '/' + n; if (key === last) return; last = key;
    const x = cv.getContext('2d'); x.clearRect(0, 0, 512, 256);
    x.fillStyle = 'rgba(20,14,8,.88)'; x.beginPath(); x.roundRect(8, 8, 496, 240, 34); x.fill(); x.strokeStyle = '#ffd36a'; x.lineWidth = 8; x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff0c4'; x.font = '800 92px system-ui, sans-serif'; x.fillText(v + ' of ' + n, 256, 84);
    x.font = '700 40px system-ui, sans-serif'; x.fillStyle = '#ffe3a0'; x.fillText(n === 1 ? 'vote in the urn' : 'votes in the urn', 256, 150);
    x.fillStyle = 'rgba(255,255,255,.18)'; x.beginPath(); x.roundRect(48, 190, 416, 34, 17); x.fill();
    if (n > 0 && v > 0) { x.fillStyle = v >= n ? '#7ee27e' : '#ffd36a'; x.beginPath(); x.roundRect(48, 190, Math.max(34, 416 * Math.min(1, v / n)), 34, 17); x.fill(); }
    tx.needsUpdate = true; } };
})();
function openStepTotals() {
  const people = [...(S.finalists || []), ...(S.jurors || [])].filter(p => p && !String(p.id).startsWith('demo_')), cur = (S.season && S.season.stepTotals) || {};
  openModal(`<h2>Step totals</h2><p class="sub">Everyone's total steps for the challenge. Leave blank to skip the number.</p>
    <form id="stf">${people.map(p => `<label class="steprow" style="display:flex;gap:10px;align-items:center;margin:6px 0"><span style="flex:1"><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${esc(p.color || '#999')};margin-right:6px"></i>${esc(p.name)}</span><input type="text" inputmode="numeric" data-id="${esc(p.id)}" value="${cur[p.id] ? esc(String(cur[p.id])) : ''}" placeholder="steps" style="width:130px;text-align:right"></label>`).join('')}
    <p class="err" role="alert"></p><button class="btn gold" type="submit">Save</button></form>`);
  const f = sheet.querySelector('#stf');
  f.onsubmit = async e => { e.preventDefault(); const totals = {}; f.querySelectorAll('input[data-id]').forEach(i => { const n = parseInt(String(i.value).replace(/[^0-9]/g, ''), 10); if (n > 0) totals[i.dataset.id] = n; });
    if (await act(api.host('steptotals', { totals }), 'Saving step totals…')) { toast('Step totals saved.'); closeModal(); } };
}
function tapStage() {
  if (!S || !S.season) return toast('Join a vote first.');
  if (!S.season.casesShown && !(S.me && S.me.isHost)) return openModal(`<h2>The cases stage</h2>${sealedNote()}`);
  playCases();
}
function playCases(demo = false) {
  const fins = S.finalists || [];
  const hasPitch = fins.some(f => (f.pitch || '').trim()), hasQA = (S.questions || []).some(q => (q.answers || []).some(a => (a.text || '').trim()));
  if (!fins.length || (!hasPitch && !hasQA)) return toast('No cases or answers to show yet.');
  const sid = S.season.id;
  finale.start({
    seed: sid + '-cases', name: S.season.name, results: [], finalists: fins, jurors: S.jurors || [], questions: S.questions || [], confessions: [], ended: false, steps: (() => { const st = Object.assign({}, S.season.stepTotals || {}); if (demo) [...fins, ...(S.jurors || [])].forEach((p, i) => { if (!(st[p.id] > 0)) st[p.id] = 90000 + ((i * 7919 + 13) % 11) * 31337; }); return st; })(), demoSteps: demo && !Object.keys(S.season.stepTotals || {}).length,
    onDone: (res, err) => { if (res === 'error') toast('The stage hit a problem' + (err ? ': ' + err : '') + '. Nothing was changed.'); else if (res !== 'skipped' && !demo) { pref.set('ryo-cases-seen-' + sid, '1'); paintStageTag(); } }
  }, { only: 'cases' });
}
function tapUrn() {
  if (!S || !S.season) return toast('Join a vote first.');
  if (S.season.endedAt || S.revealed) return openReveal();
  const real = S.jurors.filter(x => !x.bot), j = real.length, v = real.filter(x => x.voted).length;
  if (S.season.casesShown && S.finalists.length) return caseTour(`The urn is sealed until the host reads the votes (${v} of ${j} jurors have voted). Read the cases while you wait.`);
  toast(`The urn is sealed. ${v} of ${j} jurors have dropped in a parchment — it opens when the host finalizes the vote.`);
}

/* ---- walking avatars: everyone online strolls the beach in real time ---- */
const walkers = new Map(), onlineIds = new Set();
let beatBusy = false, lastBeat = 0;
const onChip = document.createElement('button'); onChip.id = 'onChip'; onChip.type = 'button'; onChip.hidden = true; document.body.appendChild(onChip);
onChip.onclick = () => { const names = [...walkers.values()].map(w => w.name).concat([...onlineIds].map(id => (S.finalists.concat(S.jurors).find(p => p.id === id) || {}).name).filter(Boolean)); toast(onlineIds.size ? 'Online now: ' + [...new Set(names)].join(', ') + '.' : 'Nobody else is on the beach right now.'); };
function paintOnline() {
  const me = S && S.me ? S.me.id : null;
  hotAvatars.forEach((av, i) => { const L = labels.get('hot' + i); if (L) L.el.classList.toggle('online', !!av.userData.pid && (onlineIds.has(av.userData.pid) || av.userData.pid === me)); });
  juryAvatars.forEach((av, id) => { const L = labels.get('jur' + id); if (L) L.el.classList.toggle('online', onlineIds.has(id) || id === me); av.visible = !walkers.has(id) && !(ctl.mode === 'roam' && id === me); });
  const n = onlineIds.size + (me ? 1 : 0);
  onChip.hidden = !(S && S.me && S.season && (S.me.isHost || (S.season.my && S.season.my.role)) && showLabels); onChip.textContent = '● ' + n + ' online';
}
function applyOnline(list) {
  onlineIds.clear(); const seen = new Set();
  for (const p of list) {
    onlineIds.add(p.id);
    if (!p.roam) continue;
    seen.add(p.id);
    let w = walkers.get(p.id);
    if (!w) {
      const av = makeAvatar(p.id, p.color, p.look, 'walker'); av.position.set(p.x, 0.93, p.z); av.rotation.y = p.yaw; scene.add(av);
      w = { av, name: p.name, tx: p.x, tz: p.z, yaw: p.yaw, moving: 0, step: 0 }; walkers.set(p.id, w);
      setLabel('walk' + p.id, av, 1.38, esc(p.name), 'nametag').el.style.setProperty('--c', p.color);
    }
    w.tx = p.x; w.tz = p.z; w.tyaw = p.yaw; w.name = p.name;
  }
  for (const [id, w] of walkers) if (!seen.has(id)) { scene.remove(w.av); walkers.delete(id); dropLabels('walk' + id); }
  paintOnline();
}
async function sendBeat() {
  if (beatBusy || document.hidden || !S || !S.me || !S.season || !api.seasonId && !S.season.id) return;
  if (!(S.me.isHost || (S.season.my && S.season.my.role))) return;
  beatBusy = true;
  try {
    const r = await api.beat({ x: ctl.mode === 'roam' ? roam.x : 0, z: ctl.mode === 'roam' ? roam.z : 0, yaw: roam.yaw, roam: ctl.mode === 'roam' ? 1 : 0 });
    applyOnline(r.online || []);
  } catch (e) { console.warn('beat', e.message); } finally { beatBusy = false; }
}
setInterval(() => { const gap = ctl.mode === 'roam' ? 1800 : 4500; if (Date.now() - lastBeat >= gap) { lastBeat = Date.now(); sendBeat(); } }, 600);
function tickWalkers(dt, t) {
  for (const w of walkers.values()) {
    const av = w.av, dx = w.tx - av.position.x, dz = w.tz - av.position.z, d = Math.hypot(dx, dz);
    const sp = Math.min(d * 1.1, 4.2), mv = d > 0.06;
    if (mv) { av.position.x += dx / d * sp * dt; av.position.z += dz / d * sp * dt; const want = Math.atan2(dx, dz); let da = want - av.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); av.rotation.y += da * Math.min(1, dt * 7); }
    else if (w.tyaw != null) { let da = w.tyaw - av.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); av.rotation.y += da * Math.min(1, dt * 3); }
    w.moving += ((mv ? 1 : 0) - w.moving) * Math.min(1, dt * 6); w.step += dt * sp * 2.6;
    const u = av.userData, sw = Math.sin(w.step) * 0.7 * w.moving;
    u.legsG[0].rotation.x = sw; u.legsG[1].rotation.x = -sw; u.armsG[0].rotation.x = -sw * 0.8; u.armsG[1].rotation.x = sw * 0.8;
    av.position.y = 0.93 + Math.abs(Math.cos(w.step)) * 0.035 * w.moving; u.upper.rotation.x = Math.sin(t * 1.2 + u.phase) * 0.02;
    u.head.rotation.y = Math.sin(t * 0.4 + u.phase * 2) * 0.3;
    if (u.lids) { if (t > u.nextBlink) { u.blinkAt = t; u.nextBlink = t + 2.5 + Math.random() * 4; } const bt = u.blinkAt != null ? (t - u.blinkAt) / 0.16 : 2, cl = bt >= 0 && bt <= 1 ? Math.sin(bt * Math.PI) : 0; for (const l of u.lids) { l.visible = cl > 0.05; l.scale.y = 0.02 + cl * 0.95; } }
  }
}

/* ---- the confessional hut (outside the fence) ---- */
const CONF_AT = V(-20, 0, 3);
const confHut = new THREE.Group(); confHut.position.copy(CONF_AT); confHut.lookAt(0, 0, -2); scene.add(confHut);
{
  const wood = std(0x6b4a2b), thatch = std(0x8a6a34);
  for (const [x, z] of [[-1.1, -1], [1.1, -1], [-1.1, 1], [1.1, 1]]) confHut.add(mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.6, 6), wood, x, 1.3, z));
  const roof = mesh(new THREE.ConeGeometry(2, 1.1, 4), thatch, 0, 3.1, 0); roof.rotation.y = Math.PI / 4; confHut.add(roof);
  confHut.add(mesh(new THREE.BoxGeometry(2.2, 2.2, 0.1), std(0x4b3420), 0, 1.2, -1.05));
  confHut.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 5), std(0x333333), 0.5, 0.7, 1.4));
  confHut.add(mesh(new THREE.BoxGeometry(0.34, 0.24, 0.24), std(0x1a1a1a), 0.5, 1.5, 1.4));
  const rec = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff2a2a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); rec.scale.set(0.6, 0.6, 1); rec.position.set(0.5, 1.64, 1.55); confHut.add(rec); confHut.userData.rec = rec;
  const cv = document.createElement('canvas'); cv.width = 384; cv.height = 96; const g = cv.getContext('2d');
  g.fillStyle = '#2a1a10'; g.fillRect(0, 0, 384, 96); g.strokeStyle = '#e1b96e'; g.lineWidth = 6; g.strokeRect(4, 4, 376, 88); g.fillStyle = '#f3e3b9'; g.font = '800 44px Cinzel, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CONFESSIONAL', 192, 50);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: tx, toneMapped: false })); sign.position.set(0, 2.6, 1.08); confHut.add(sign);
  const hit = new THREE.Mesh(new THREE.SphereGeometry(1.8, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 1.4; confHut.add(hit); confHut.userData.hit = hit;
}
function openConfessional() {
  if (!S || !S.me || !S.season) return toast('Join a vote to use its confessional.');
  if (!S.me.role && !S.me.isHost) return toast('Join this vote first.');
  const ended = !!S.season.endedAt;
  openModal(`<h2>The confessional</h2><p class="sub">${ended ? 'The season is over — here is everything that was said into the camera.' : 'Talk to the camera. Only the host can read confessionals until the season ends, then everyone can.'}</p>
    ${ended ? '' : `<form id="cf"><label>Your confessional<textarea name="t" maxlength="400" rows="5" placeholder="Who are you voting for, and why? Who can't you trust?">${esc(S.season.myConfession || '')}</textarea></label><p class="err" role="alert"></p><button class="btn" type="submit">Save my confessional</button></form>`}
    ${(S.season.confessions || []).length ? `<h3>${ended ? 'Confessionals' : 'All confessionals (host only)'}</h3>${S.season.confessions.map(c => `<div class="conf"><b>${esc(c.name)}</b><p>${esc(c.text)}</p></div>`).join('')}` : ''}`);
  const f = $('#cf', sheet); if (f) f.onsubmit = async e => { e.preventDefault(); try { adopt(await api.confession(new FormData(f).get('t'))); closeModal(); render(); toast('Saved. The camera light blinks off.'); } catch (x) { sheet.querySelector('.err').textContent = x.message; } };
}

/* ---- emotes ---- */
const EMO = ['👏', '😮', '😏', '🤷', '🔥', '😂', '😬', '🫡'];
const emoTray = document.createElement('div'); emoTray.id = 'emoTray'; emoTray.hidden = true; document.body.appendChild(emoTray);
emoTray.innerHTML = EMO.map(e => `<button type="button" data-e="${e}" aria-label="emote ${e}">${e}</button>`).join('');
const emoBtn = document.createElement('button'); emoBtn.id = 'emoBtn'; emoBtn.type = 'button'; emoBtn.hidden = true; emoBtn.textContent = '😀 React'; document.body.appendChild(emoBtn);
emoBtn.onclick = () => { emoTray.hidden = !emoTray.hidden; };
emoTray.onclick = async e => {
  const b = e.target.closest('button'); if (!b) return; emoTray.hidden = true;
  showEmote(S.me.id, b.dataset.e);
  try { await api.emote(b.dataset.e); } catch (x) { toast(x.message); }
};
const emoShown = new Map();
function avatarOf(id) { return (walkers.has(id) ? walkers.get(id).av : null) || (hotAvatars.find(a => a.userData.pid === id)) || juryAvatars.get(id) || null; }
function showEmote(id, e) {
  const av = avatarOf(id); if (!av) return;
  setLabel('emote:' + id, av, 2.0, e, 'emote');
  clearTimeout(emoShown.get(id)); emoShown.set(id, setTimeout(() => dropLabels('emote:' + id), 4500));
}
function syncEmotes() {
  if (!S || !S.season) return;
  for (const p of [...S.finalists, ...S.jurors]) if (p.emote && p.id !== (S.me && S.me.id) && !emoShown.has(p.id + ':' + p.emote)) { emoShown.set(p.id + ':' + p.emote, 1); showEmote(p.id, p.emote); setTimeout(() => emoShown.delete(p.id + ':' + p.emote), 40000); }
  emoBtn.hidden = !(showLabels && S.me && S.me.role && S.me.role !== 'spectator');
}

/* ---- season highlights, once the host has finalized ---- */
function openShareCard() {
  const se = S.season, f = se && se.final; if (!f) return;
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1b1440'); g.addColorStop(0.55, '#7a3d6e'); g.addColorStop(1, '#f0a05a'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(255,255,255,${0.2 + Math.random() * 0.6})`; x.fillRect(Math.random() * W, Math.random() * H * 0.55, 3, 3); }
  const fit = (t, size, max, wt = 800, fam = 'Georgia, serif') => { let s = size; do { x.font = `${wt} ${s}px ${fam}`; s -= 2; } while (x.measureText(t).width > max && s > 20); };
  x.textAlign = 'center'; x.fillStyle = '#ffe9b8'; x.font = '700 38px system-ui, sans-serif'; x.fillText('🔥  FINAL TRIBAL COUNCIL  🔥', W / 2, 110);
  fit(se.name, 92, 940); x.fillStyle = '#fff'; x.fillText(se.name, W / 2, 230);
  const tie = f.winners.length !== 1; x.fillStyle = '#ffd36a'; x.font = '700 40px system-ui, sans-serif'; x.fillText(tie ? 'THE TRIBE HAS SPOKEN' : 'SOLE SURVIVOR', W / 2, 340);
  const wn = tie ? (f.top ? f.winners.join(' & ') : 'No votes') : f.winners[0]; fit(wn, 130, 960); x.fillStyle = '#fff'; x.shadowColor = '#000a'; x.shadowBlur = 24; x.fillText(wn, W / 2, 480); x.shadowBlur = 0;
  const top = Math.max(1, ...f.rows.map(r => r.n)); f.rows.slice(0, 6).forEach((r, i) => { const y = 600 + i * 84; x.textAlign = 'left'; x.fillStyle = '#fff'; fit(r.name, 38, 330, 700, 'system-ui, sans-serif'); x.fillText(r.name, 90, y); x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(440, y - 34, 430, 42); x.fillStyle = i === 0 && !tie ? '#ffd36a' : '#ff9d5c'; x.fillRect(440, y - 34, 430 * r.n / top, 42); x.fillStyle = '#fff'; x.font = '700 36px system-ui, sans-serif'; x.textAlign = 'right'; x.fillText(`${r.n} vote${r.n === 1 ? '' : 's'}`, 990, y); });
  const fx = finale.facts(se.id, S.jurors, S.finalists, S.results || []), lines = [];
  if (fx) { if (fx.victim) lines.push(`🦈 ${fx.victim} survived a shark attack`); if (fx.arrested.length) lines.push(`🚔 ${fx.arrested.length} snuffed torches arrested in NYC`); }
  lines.push(`🧀 Moon bites: ${(se.story && se.story.moonBites) || 0}   ✍ Messages in the sand: ${(se.story && se.story.sandCount) || 0}`);
  x.textAlign = 'center'; x.fillStyle = '#fff4dc'; lines.slice(0, 3).forEach((t, i) => { fit(t, 36, 940, 600, 'system-ui, sans-serif'); x.fillText(t, W / 2, 1120 + i * 54); });
  x.fillStyle = '#ffe9b8'; x.font = '600 30px system-ui, sans-serif'; x.fillText('runyourownfinaltribal.onrender.com', W / 2, 1300);
  const url = c.toDataURL('image/png');
  openModal(`<h2>Share card</h2><p class="sub">Screenshot it, or tap Share.</p><img src="${url}" alt="Season share card" style="width:100%;border-radius:12px;display:block"><div style="display:flex;gap:8px;margin-top:10px"><button class="btn gold" id="scShare" type="button">Share / save</button><button class="btn ghost" id="scBack" type="button">Back</button></div><p class="note">Long-press the picture to save it if Share is not offered.</p>`);
  $('#scBack', sheet).onclick = () => { closeModal(); openHighlights(); };
  $('#scShare', sheet).onclick = () => c.toBlob(async blob => {
    try { const file = new File([blob], 'final-tribal.png', { type: 'image/png' }); if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: se.name, text: `${wn} is the Sole Survivor of ${se.name}!` }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    const l = document.createElement('a'); l.href = url; l.download = 'final-tribal.png'; document.body.appendChild(l); l.click(); l.remove(); toast('If nothing saved, long-press the picture.');
  }, 'image/png');
}
function openHighlights() {
  const se = S.season; if (!se || !se.endedAt || !se.final) return toast('Highlights appear once the host finalizes the vote.');
  if (!seenResults()) return toast('Read every parchment at the urn first.');
  const f = se.final, st = se.story || {};
  const headline = f.winners.length === 1 ? `${esc(f.winners[0])} is the Sole Survivor!` : f.top ? `It's a tie: ${f.winners.map(esc).join(' &amp; ')}` : 'No votes were cast.';
  const qa = (se.questions || []).filter(q => q.answers.length);
  openModal(`<h2>Season highlights</h2><p class="sub">${esc(se.name)} <button class="btn ghost sm" id="finAgain" type="button">🎬 Watch the finale again</button> <button class="btn ghost sm" id="scOpen" type="button">📸 Share card</button></p>
    <div class="hl"><h3>${headline}</h3><ol class="lb">${f.rows.map(r => `<li><span>${esc(r.name)}</span><b>${r.n} vote${r.n === 1 ? '' : 's'}</b></li>`).join('')}</ol></div>
    <h3>Tribal trivia</h3><ul class="hlist">
      <li>🗿 Hidden idol: ${st.idolHolder ? `found by <b>${esc(st.idolFoundBy || st.idolHolder)}</b>${st.idolHolder !== st.idolFoundBy && st.idolFoundBy ? `, held by <b>${esc(st.idolHolder)}</b>` : ''}${st.idolPlayed ? ' and <b>played</b> for an extra vote' : ', never played'}` : 'nobody ever found it'}</li>
      <li>🧀 Bites taken out of the moon: <b>${st.moonBites || 0}</b>${se.moon && se.moon.astro ? ' — and an astronaut is still watching from the corner' : ''}</li>
      ${(() => { const fx = finale.facts(se.id, S.jurors, S.finalists, S.results || []); return fx ? `<li>🦈 Final-night shark attack survivor: <b>${esc(fx.victim || 'nobody (lucky jury)')}</b> (now on crutches, still clapping)</li><li>🚔 Arrested at the Statue of Liberty: <b>${esc(fx.arrested.join(', ') || 'nobody')}</b></li><li>🦅 Hat stolen by a seagull: <b>${esc(fx.hat || 'nobody')}</b> · 🥥 Coconuts that hit the host: <b>1</b> · 🐀 Pizza rats spotted: <b>1</b></li>` : ''; })()}
      <li>✍ Messages left in the sand: <b>${st.sandCount || 0}</b></li>
      <li>🔥 Fastest fire-maker: <b>${esc((S.leaderboard[0] || {}).name || '—')}</b> · 🏃 Fastest on the course: <b>${esc((S.courseBoard[0] || {}).name || '—')}</b></li></ul>
    ${qa.length ? `<h3>The jury asked…</h3>${qa.map(q => `<div class="conf"><b>${esc(q.jurorName)}${q.toName ? ' → ' + esc(q.toName) : ''}:</b> ${linkify(q.text)}${q.answers.map(a => `<p><i>${esc(a.name)}:</i> ${linkify(a.text)}</p>`).join('')}</div>`).join('')}` : ''}
    ${(se.confessions || []).length ? `<h3>Confessionals</h3>${se.confessions.map(c => `<div class="conf"><b>${esc(c.name)}</b><p>${esc(c.text)}</p></div>`).join('')}` : ''}`, 'wide');
  const fa = sheet.querySelector('#finAgain'); if (fa) fa.onclick = () => { closeModal(); playFinale(); };
  const so = sheet.querySelector('#scOpen'); if (so) so.onclick = () => { closeModal(); openShareCard(); };
}
/* =========================================================
   SYNC SCENE WITH STATE
   ========================================================= */
let S = null, view = 'intro';
const hotAvatars = [], juryAvatars = new Map();
const sfxF = n => { try { if (window.RYO) window.RYO.sfx(n); } catch (e) { /* ignore */ } };
let preCine = null;
function prepScene(sc) {
  if (!sc || sc.userData.gfxPrep === gfx) return; sc.userData.gfxPrep = gfx; const mx = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const ultra = cineOn && post.tier >= 2; if (ultra && !renderer.shadowMap.enabled) renderer.shadowMap.enabled = true;
  sc.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) { if (m.map && m.map.anisotropy < mx) { m.map.anisotropy = mx; m.map.needsUpdate = true; } if (ultra) m.needsUpdate = true; } });
}
const finale = createFinale({
  scene, camera, cine, makeAvatar, mesh, std, glowTex, hostMan, hotAvatars, hotTorches, urnG, esc,
  enableClip: () => { try { renderer.localClippingEnabled = true; } catch (e) { /* ignore */ } },
  isHost: () => !!(S && S.me && S.me.isHost),
  mood: n => { try { window.RYO && window.RYO.musicMood(n); } catch (e) { /* no sound */ } }, hit: k => { try { window.RYO && window.RYO.musicHit(k); } catch (e) { /* no sound */ } },
  getMoon: () => ({ sprite: moonSprite, glow: moonGlow }), setScene: sc => { renderScene = sc || scene; prepScene(renderScene); }, renderTo: (sc, cam, rt) => { const o = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(o); return true; }, probe: rt => { try { const b = new Uint8Array(4); renderer.readRenderTargetPixels(rt, rt.width >> 1, rt.height >> 1, 1, 1, b); return (b[0] + b[1] + b[2]) > 0; } catch (e) { return true; } }, sfx: sfxF, quality: () => (cineOn && post.active ? post.tier : 0), makeEnvMap: sc => { try { const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(sc, 0.04).texture; pm.dispose(); return t; } catch (e) { return null; } }, shadowsOn: () => renderer.shadowMap.enabled,
  beginCine: () => {
    preCine = { mode: ctl.mode, view };
    post.setTier(gfx); if (gfx >= 2) renderer.shadowMap.enabled = true; post.onDemote(t => { gfx = t; if (t < 2) renderer.shadowMap.enabled = !MOBILE; toast(t ? 'Easing the graphics a notch so it stays smooth.' : 'Graphics set to Standard so it stays smooth.'); });
    cineOn = true; ctl.mode = 'cine'; showLabels = false; labelBox.style.display = 'none'; $('#dock').classList.add('hide'); $('#hint').style.display = 'none';
    cine.pos.copy(camera.position); cine.look.copy(look); cine.fov = camera.fov; rendered = false;
    try { window.RYO && window.RYO.musicTo('epic'); } catch (e) { /* no sound */ }
  },
  endCine: () => { post.setTier(0); renderer.shadowMap.enabled = !MOBILE; try { window.RYO && window.RYO.musicBack(); } catch (e) { /* no sound */ } cineOn = false; renderScene = scene; labelBox.style.display = ''; $('#hint').style.display = ''; $('#dock').classList.remove('hide'); },
  restoreCamp: () => {
    const p = orbitPose(); camera.position.copy(p.pos); look.copy(p.look); ctl.mode = 'orbit'; ctl.fov = 50; view = 'orbit'; showLabels = true;
    hotAvatars.forEach(a => { a.visible = true; }); hostMan.visible = true; syncTorches(); renderDock(); rendered = false;
  }
});
let hotSig = null, jurySig = null;

function syncScene() {
  try { const c = window.RYO_CHAT; if (c && /^tribal/.test(c.room())) chatRoom(tribalRoom(), 'Tribal'); } catch (e) { /* chat not ready */ }
  syncTorches(); syncEmotes(); setTimeout(paintOnline, 0);
  syncMoon(); syncSand();
  setTimeout(applyCrown, 0);
  placeIdol(S.season ? S.season.id : null);
  updateBanner();
  const fs = S.finalists;
  const hs = S.seasonKey + '#' + S.seats + '#' + fs.map(f => [f.id, f.name, f.color, JSON.stringify(f.look), f.pitch ? 1 : 0].join(':')).join('|');
  if (hs !== hotSig) {
    hotSig = hs;
    hotAvatars.forEach(a => scene.remove(a)); hotAvatars.length = 0; pickables.length = 0;
    dropLabels('hot');
    const xs = layoutSeats(S.seats);
    xs.map(x => V(x, 0.35, 5)).forEach((p, i) => {
      const f = fs[i];
      const av = f ? makeAvatar(f.id, f.color, f.look) : makeAvatar('host' + i, '#86a9d2', null, 'host');
      av.position.set(p.x, p.y + 0.5, p.z); av.lookAt(p.x * 0.4, av.position.y, -9);
      av.userData.pid = f ? f.id : null; scene.add(av); hotAvatars.push(av);
      if (f) {
        av.traverse(o => { o.userData.fid = f.id; });
        pickables.push(av);
        setLabel('hot' + i, av, 1.5, `<b>${esc(f.name)}</b><span>${f.pitch ? 'Read their case' : 'Case coming soon'}</span>`, 'plaque', () => openReader(f.id))
          .el.style.setProperty('--c', f.color);
      } else {
        setLabel('hot' + i, av, 1.5, `<b>Hot seat open</b><span>The host seats the Final ${S.seats}</span>`, 'plaque empty');
      }
    });
  }
  const js = S.seasonKey + '#' + S.jurors.map(j => [j.id, j.name, j.color, JSON.stringify(j.look), j.voted ? 1 : 0].join(':')).join('|');
  if (js !== jurySig) {
    jurySig = js;
    buildJuryBench(S.jurors.length);
    juryAvatars.forEach(a => scene.remove(a)); juryAvatars.clear(); dropLabels('jur');
    S.jurors.forEach((j, i) => {
      const seat = juryLayout[i], stand = !seat;
      const av = makeAvatar(j.id, j.color, j.look, stand ? 'walker' : undefined);
      if (stand) { const p = standSpot(j.id, i); av.position.set(p.x, 0.93, p.z); av.lookAt(FIRE.x + Math.sin(i) * 3, 0.93, FIRE.z); }
      else { av.position.set(seat.pos.x, seat.lift + 0.5, seat.pos.z); av.lookAt(0, av.position.y, 5); }
      av.userData.pid = j.id; scene.add(av); juryAvatars.set(j.id, av);
      setLabel('jur' + j.id, av, 1.38, `${esc(j.name)}${j.voted ? '<em>voted</em>' : ''}`, 'nametag').el.style.setProperty('--c', j.color);
    });
  }
}
function updateOwnAvatar() { /* every juror stays visible; the jury camera sits behind the bench */ }

/* =========================================================
   CAMERA: drone fly-in, orbit, jury seat, voting booth
   ========================================================= */
const ctl = { mode: 'intro', theta: 1.05, phi: 1.12, radius: innerWidth < innerHeight ? 21 : 25, yaw: 0, pitch: 0, idle: 0, t: 0, from: null, to: null, after: null, fov: 55 };
const look = ORBIT_TARGET.clone();
const fovFor = (halfWidth, dist, min) => clamp(2 * Math.atan(halfWidth / dist / camera.aspect) * 180 / Math.PI, min, camera.aspect < 1 ? 100 : 80);
function orbitPose() {
  const t = ORBIT_TARGET, r = ctl.radius;
  return { pos: V(t.x + r * Math.sin(ctl.phi) * Math.sin(ctl.theta), t.y + r * Math.cos(ctl.phi), t.z + r * Math.sin(ctl.phi) * Math.cos(ctl.theta)), look: t.clone() };
}
function juryPose() {
  // portrait phones sit a little closer and higher so the Final 4 aren't tiny behind the fire
  return camera.aspect < 1 ? { pos: V(0, 4.3, FIRE.z - 5.2), look: V(0, 1.5, 5) } : { pos: V(0, 3.9, FIRE.z - 7.5), look: V(0, 1.45, 5) };
}
// free roam: walk the island on foot (WASD / arrow keys, or the on-screen stick on a phone; drag to look)
const roam = { x: 0, z: -12, yaw: 0, pitch: -0.05, vx: 0, vz: 0 };
const roamDir = () => V(Math.sin(roam.yaw) * Math.cos(roam.pitch), Math.sin(roam.pitch), Math.cos(roam.yaw) * Math.cos(roam.pitch));
const roamPose = () => { const pos = V(roam.x, 1.7, roam.z); return { pos, look: pos.clone().add(roamDir().multiplyScalar(10)) }; };
const keys = new Set();
const typing = () => /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '') || modal.classList.contains('open');
addEventListener('keydown', e => { if (!typing()) { const k = e.key.toLowerCase(); if ('wasd'.includes(k) && k.length === 1 || e.key.startsWith('Arrow')) { keys.add(k); if (ctl.mode === 'roam') e.preventDefault(); } } });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
function startRoam() {
  const c = camera.position, r = Math.min(Math.hypot(c.x - FIRE.x, c.z - FIRE.z), 26);
  const a = Math.atan2(c.x - FIRE.x, c.z - FIRE.z);
  roam.x = FIRE.x + Math.sin(a) * Math.max(r, 7); roam.z = FIRE.z + Math.cos(a) * Math.max(r, 7);
  roam.yaw = Math.atan2(FIRE.x - roam.x, FIRE.z - roam.z); roam.pitch = -0.08;
  goToPose(roamPose(), 'roam');
}
const roamBtn = document.createElement('button'); roamBtn.id = 'roamBtn'; roamBtn.type = 'button'; roamBtn.hidden = true; document.body.appendChild(roamBtn);
const stick = document.createElement('div'); stick.id = 'stick'; stick.hidden = true; stick.innerHTML = '<i></i>'; document.body.appendChild(stick);
function syncRoamUi() {
  const on = ctl.mode === 'roam' || view === 'roam';
  roamBtn.hidden = !showLabels || view === 'booth' || view === 'jury'; todBtn.hidden = !showLabels;
  roamBtn.textContent = on ? '⟲ Back to the fire' : '🧭 Free roam';
  try { shrineBtn.hidden = roamBtn.hidden || !shrine.visible || on; } catch (e) { /* not built yet */ }
  stick.hidden = !(on && matchMedia('(pointer: coarse)').matches);
  sandBtn.hidden = !(on && showLabels && S && S.me && S.season);
}
roamBtn.onclick = () => { if (view === 'roam') goTo('orbit'); else startRoam(); syncRoamUi(); };
{ // on-screen stick
  let id = null, cx = 0, cy = 0; const knob = stick.firstChild;
  const set = (x, y) => { const m = Math.hypot(x, y), k = m > 1 ? 1 / m : 1; roam.vx = x * k; roam.vz = y * k; knob.style.transform = `translate(${x * k * 34}px,${y * k * 34}px)`; };
  stick.addEventListener('pointerdown', e => { id = e.pointerId; stick.setPointerCapture(id); const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; set((e.clientX - cx) / 40, (e.clientY - cy) / 40); e.stopPropagation(); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === id) set((e.clientX - cx) / 40, (e.clientY - cy) / 40); });
  const end = e => { if (e.pointerId === id) { id = null; set(0, 0); } };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
}
const boothPose = () => ({ pos: V(BOOTH.x + 2.5, 2.1, BOOTH.z + 0.3), look: V(BOOTH.x, 1.1, BOOTH.z) });
function goToPose(to, after, dur = 1.4) {
  ctl.onArrive = null;
  Object.assign(ctl, { from: { pos: camera.position.clone(), look: look.clone() }, to, t: 0, after, mode: 'move', yaw: 0, pitch: 0, dur: REDUCED ? 0.01 : dur });
  view = after; renderDock(); syncRoamUi();
}
function goTo(mode, dur = 1.8) {
  ctl.onArrive = null;
  const to = mode === 'orbit' ? orbitPose() : mode === 'jury' ? juryPose() : boothPose();
  Object.assign(ctl, { from: { pos: camera.position.clone(), look: look.clone() }, to, t: 0, after: mode, mode: 'move', yaw: 0, pitch: 0, dur: REDUCED ? 0.01 : dur });
  view = mode; updateOwnAvatar(); renderDock(); syncRoamUi();
}
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
const flyCurve = new THREE.CatmullRomCurve3([V(190, 70, 95), V(120, 46, 62), V(70, 26, 34), V(36, 13, 13), V(23, 9.5, 8)]);
let flown = false;
function startFly() {
  if (hubOpen) return;
  if (flown || ctl.mode !== 'intro') return;
  if (REDUCED) { endFly(); return; }
  ctl.mode = 'fly'; ctl.t = 0; ctl.dur = 11;
  $('#introLine').textContent = 'Flying in to Tribal Council…';
}
function endFly() {
  if (flown) return;
  flown = true;
  if (ctl.mode === 'fly' && !REDUCED) goTo('orbit', 1.4);
  else { const p = orbitPose(); camera.position.copy(p.pos); look.copy(p.look); ctl.mode = 'orbit'; view = 'orbit'; }
  showLabels = true; syncRoamUi();
  $('#intro').classList.add('gone'); $('#dock').classList.remove('hide');
  renderDock();
}
$('#skip').onclick = endFly;

function updateCam(dt) {
  let fovTarget = fovFor(13, 24, 50);
  if (ctl.mode === 'fly') {
    ctl.t += dt / ctl.dur;
    const u = 1 - (1 - Math.min(ctl.t, 1)) ** 2.2;
    camera.position.copy(flyCurve.getPointAt(u));
    look.lerpVectors(V(0, 0, 0), ORBIT_TARGET, u);
    fovTarget = 60;
    if (ctl.t >= 1) endFly();
  } else if (ctl.mode === 'move') {
    ctl.t += dt / ctl.dur; const e = ease(Math.min(ctl.t, 1));
    if (ctl.after === 'roam') ctl.to = roamPose();
    camera.position.lerpVectors(ctl.from.pos, ctl.to.pos, e); look.lerpVectors(ctl.from.look, ctl.to.look, e);
    if (ctl.t >= 1) { ctl.mode = ctl.after; if (ctl.onArrive) { const f = ctl.onArrive; ctl.onArrive = null; f(); } }
  } else if (ctl.mode === 'orbit') {
    ctl.idle += dt;
    if (ctl.idle > 8 && !REDUCED) ctl.theta += dt * 0.035;
    const p = orbitPose(); camera.position.copy(p.pos); look.copy(p.look);
  } else if (ctl.mode === 'roam') {
    const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - roam.vz;
    const r = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + roam.vx;
    if (f || r) {
      const sp = 4.6 * dt, m = Math.hypot(f, r) > 1 ? Math.hypot(f, r) : 1;
      roam.x += (Math.sin(roam.yaw) * f + Math.cos(roam.yaw) * -r) * sp / m; roam.z += (Math.cos(roam.yaw) * f - Math.sin(roam.yaw) * -r) * sp / m;
      let dx = roam.x - FIRE.x, dz = roam.z - FIRE.z, d = Math.hypot(dx, dz);
      if (d < 2.6) { dx = dx / (d || 1) * 2.6; dz = dz / (d || 1) * 2.6; roam.x = FIRE.x + dx; roam.z = FIRE.z + dz; }
      if (d > 62) { roam.x = FIRE.x + dx / d * 62; roam.z = FIRE.z + dz / d * 62; }
    }
    const p = roamPose(); camera.position.copy(p.pos); look.copy(p.look);
    fovTarget = camera.aspect < 1 ? 72 : 62;
  } else if (ctl.mode === 'cine') {
    camera.position.copy(cine.pos); look.copy(cine.look); fovTarget = cine.fov; ctl.fov = cine.fov;
  } else if (ctl.mode === 'jury' || ctl.mode === 'booth') {
    const p = ctl.mode === 'jury' ? juryPose() : boothPose();
    camera.position.copy(p.pos);
    const dir = p.look.clone().sub(p.pos).normalize().applyAxisAngle(V(0, 1, 0), ctl.yaw);
    dir.y += ctl.pitch; look.copy(p.pos).add(dir.multiplyScalar(10));
  }
  if (ctl.mode === 'cine') { /* the finale owns the lens */ }
  else if (view === 'jury' && ctl.mode !== 'fly') fovTarget = camera.aspect < 1 ? fovFor(5.9, 12.4, 32) : fovFor(6.4, 15, 32);
  else if (view === 'booth') fovTarget = fovFor(1.8, 3, 45);
  ctl.fov += (fovTarget - ctl.fov) * Math.min(1, dt * 3);
  if (Math.abs(camera.fov - ctl.fov) > 0.01) { camera.fov = ctl.fov; camera.updateProjectionMatrix(); }
  camera.lookAt(look);
}

// pointer: drag to look around, pinch/wheel to zoom, tap an avatar to read their case
const ptrs = new Map(); let dragDist = 0, pinch0 = 0, radius0 = 0;
const pinchDist = () => { const [a, b] = [...ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  dragDist = 0; ctl.idle = 0;
  if (ptrs.size === 2) { pinch0 = pinchDist(); radius0 = ctl.radius; }
});
canvas.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  dragDist += Math.abs(dx) + Math.abs(dy); ctl.idle = 0;
  if (ptrs.size === 2) { if (ctl.mode === 'orbit') ctl.radius = clamp(radius0 * pinch0 / Math.max(pinchDist(), 1), 11, 44); return; }
  if (ctl.mode === 'orbit') { ctl.theta -= dx * 0.005; ctl.phi = clamp(ctl.phi - dy * 0.004, 0.5, 1.32); }
  else if (ctl.mode === 'roam') { roam.yaw -= dx * 0.005; roam.pitch = clamp(roam.pitch - dy * 0.004, -0.9, 0.9); }
  else if (ctl.mode === 'jury' || ctl.mode === 'booth') { ctl.yaw = clamp(ctl.yaw - dx * 0.003, -1, 1); ctl.pitch = clamp(ctl.pitch - dy * 0.002, -0.35, 0.35); }
});
const endPtr = e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  if (dragDist < 6 && e.type === 'pointerup') pick(e);
};
canvas.addEventListener('pointerup', endPtr); canvas.addEventListener('pointercancel', endPtr);
canvas.addEventListener('wheel', e => { e.preventDefault(); if (ctl.mode === 'orbit') { ctl.radius = clamp(ctl.radius * (1 + e.deltaY * 0.001), 11, 44); ctl.idle = 0; } }, { passive: false });
const ray = new THREE.Raycaster();
function pick(e) {
  if (!showLabels) return;
  ray.setFromCamera({ x: e.clientX / innerWidth * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 }, camera);
  if (idolObj.visible && ray.intersectObject(idolHit, false).length) return tapIdol();
  for (const f of FINDS) if (f.g.visible && ray.intersectObject(f.hit, false).length) return tapFind(f);
  if (ray.intersectObject(hostMan, true).length) return openHostMenu();
  { const sh = ray.intersectObjects(sandMeshes, false)[0]; if (sh && (!ray.intersectObject(hostMan, true).length)) { const d = sh.distance; const front = ray.intersectObjects(pickables, true)[0]; if (!front || front.distance > d) return toast(`Written in the sand by ${sh.object.userData.sandName}`); } }
  if (ray.intersectObject(courseGate.userData.hit, false).length) return openCourse();
  if (ray.intersectObject(confHut.userData.hit, false).length) return openConfessional();
  if (ray.intersectObject(urnG.userData.hit, false).length || (urnG.userData.call.visible && ray.intersectObject(urnG.userData.call.userData.sign, true).length)) return tapUrn();
  if (boothHit && ray.intersectObject(boothHit, false).length) return tapBooth();
  if (stageHit && ray.intersectObject(stageHit, false).length) return tapStage();
  if (astroSit.visible && ray.intersectObject(astroSit.userData.hit, false).length) return toast(pickOf(ASTRO_LINES));
  if (moonSprite && moonSprite.visible) { const mh = ray.intersectObject(moonSprite, false)[0]; if (mh && mh.uv) return tapMoon(mh.uv); }
  if (ropeKnot.visible && ray.intersectObject(ropeKnot.userData.hit, false).length) return freeShark();
  if (seaShark.visible && ray.intersectObject(sharkHit, false).length) return catchShark();
  if (ray.intersectObject(fireHit, false).length) return tapFire();
  if (shrine.visible && ray.intersectObject(shrine.userData.hit, false).length) return openShrine();
  const hit = ray.intersectObjects(pickables, true)[0];
  if (hit && hit.object.userData.fid) openReader(hit.object.userData.fid);
}
// It takes three taps in a row: one stray tap only makes it wobble.
async function tapIdol() {
  const now = performance.now();
  idolTaps = idolTaps.filter(t => now - t < 4000); idolTaps.push(now);
  idolWiggle = 0.6;
  if (idolTaps.length === 2) toast('Something rattles inside…');
  if (idolTaps.length < 3) return;
  idolTaps = [];
  if (!S.me) return toast('Log in to see what\'s inside.');
  if (!S.season || !S.me.role) return toast('Only players in this vote can open it.');
  if (S.season.my && S.season.my.idol) return openIdol(false);
  try { idolClaiming = true; adopt(await api.claimIdol()); render(); openIdol(true); }
  catch (e) { toast(e.message); }
  finally { idolClaiming = false; }
}
let idolClaiming = false;

function resize() {
  renderer.setSize(innerWidth, innerHeight, false); post.resize();
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// once the vote is over and the finale has been seen, the island glows like a dream
const dreamEl = document.createElement('div'); dreamEl.id = 'dream'; document.body.appendChild(dreamEl);
const flies = (() => { const n = 130, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), base = []; for (let i = 0; i < n; i++) { const r = 4 + Math.random() * 46, an = Math.random() * 6.283; base.push([Math.cos(an) * r, 0.6 + Math.random() * 9, Math.sin(an) * r, Math.random() * 6.28, 0.3 + Math.random() * 0.7]); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const m = new THREE.PointsMaterial({ map: glowTex, size: 1.5, color: 0xffe2a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.visible = false; scene.add(pts); return { pts, base, pos }; })();
let dreamOn = false;
function dreamTick(t) {
  const want = !!(S && S.season && S.season.endedAt && seenResults()) && !cineOn;
  if (want !== dreamOn) { dreamOn = want; document.body.classList.toggle('dream', want); canvas.style.filter = want ? 'saturate(1.4) contrast(1.06) brightness(1.08)' : ''; flies.pts.visible = want; }
  if (!dreamOn) return;
  const { base, pos } = flies; for (let i = 0; i < base.length; i++) { const b = base[i]; pos[i * 3] = b[0] + Math.sin(t * 0.4 * b[4] + b[3]) * 2.2; pos[i * 3 + 1] = b[1] + Math.sin(t * 0.6 * b[4] + b[3] * 2) * 1.2; pos[i * 3 + 2] = b[2] + Math.cos(t * 0.35 * b[4] + b[3]) * 2.2; }
  flies.pts.geometry.attributes.position.needsUpdate = true; flies.pts.material.opacity = 0.65 + Math.sin(t * 1.7) * 0.25;
}
function animate(t, dt) {
  if (idolObj.visible) {
    idolWiggle = Math.max(0, idolWiggle - dt);
    idolObj.children[1].rotation.z = idolObj.children[2].rotation.z = Math.sin(t * 45) * 0.18 * idolWiggle;
    const g = (t % 4.5) / 4.5; idolGlint.material.opacity = g > 0.88 ? Math.sin((g - 0.88) / 0.12 * Math.PI) : 0;
  }
  { const a = t * 0.045, R = 92 + Math.sin(t * 0.13) * 8;
    seaShark.position.set(Math.cos(a) * R, -0.55 + Math.sin(t * 1.4) * 0.06, Math.sin(a) * R);
    seaShark.rotation.y = -a - Math.PI / 2 + Math.PI; seaShark.rotation.z = Math.sin(t * 1.4) * 0.05;
    seaShark.children[3].rotation.y = Math.sin(t * 3) * 0.45;
    wake.position.set(seaShark.position.x, -0.38, seaShark.position.z); wake.scale.setScalar(1 + Math.sin(t * 2) * 0.08); }
  if (spit.visible) { const r = spit.userData.roast; r.rotation.x = t * 1.1; r.children[0].material.color.setHSL(0.07 - Math.min(0.03, (t % 40) * 0.001), 0.55, 0.38); }
  tickMoon(dt, t); tickWeather(dt, t); tickWalkers(dt, t);
  try { tickShrine(dt, t); } catch (e) { /* ignore */ }
  { const need = !!(S && S.season && S.season.endedAt && !seenResults()) && !cineOn, cl = urnG.userData.call;
    urnG.userData.paper.position.y = 1.46 + (need ? 0.12 + Math.sin(t * 3) * 0.06 : 0); cl.visible = need;
    if (need) { const p = 0.5 + 0.5 * Math.sin(t * 3.2); cl.userData.glow.scale.setScalar(6 + p * 3); cl.userData.glow.material.opacity = 0.65 + p * 0.35; cl.userData.beam.material.opacity = 0.2 + p * 0.22; cl.userData.ring.scale.setScalar(1 + ((t * 0.9) % 1) * 1.1); cl.userData.ring.material.opacity = 0.9 - ((t * 0.9) % 1) * 0.9; cl.userData.sign.scale.setScalar(1 + p * 0.06); } }
  { const need = !!(S && S.season && S.votingOpen && S.season.casesShown && !S.season.endedAt && !S.revealed && pref.get('ryo-cases-seen-' + S.season.id) !== '1') && !cineOn;
    stageCall.visible = need;
    if (pendingCases && S && S.season && S.me && t > 2 && view !== undefined) { if (!flown) { try { endFly(); } catch (e) { /* ignore */ } } else if (ctl.mode === 'orbit') { pendingCases = false; setTimeout(() => { try { if (S.season.casesShown && S.finalists.length) playCases(); else toast('The cases are not open yet. Check back after the host opens them.'); } catch (e) { /* ignore */ } }, 700); } }
    if (((t * 2) | 0) !== tickTotemN) { tickTotemN = (t * 2) | 0; try { paintTotem(); } catch (e) { /* ignore */ } }
    { const me = S && S.me, seenC = !!(S && S.season && pref.get('ryo-cases-seen-' + S.season.id) === '1'), isJ = !!(me && me.role === 'jury'),
        bneed = !!(S && S.season && S.votingOpen && S.season.casesShown && !S.season.endedAt && !S.revealed && me && seenC && (isJ ? !me.voted : pref.get('ryo-booth-tapped-' + S.season.id) !== '1')) && !cineOn;
      boothCall.userData.mode !== (isJ ? 'j' : 'w') && (boothCall.userData.mode = isJ ? 'j' : 'w', setBoothSign(isJ));
      boothCall.visible = bneed;
      if (bneed) { const p = 0.5 + 0.5 * Math.sin(t * 3.2), u = boothCall.userData; u.glow.scale.setScalar(7 + p * 3); u.glow.material.opacity = 0.65 + p * 0.35; u.beam.material.opacity = 0.2 + p * 0.22; u.ring.scale.setScalar(1 + ((t * 0.9) % 1) * 1.1); u.ring.material.opacity = 0.9 - ((t * 0.9) % 1) * 0.9; u.board.lookAt(camera.position.x, u.board.getWorldPosition(tmpV).y, camera.position.z); }
      const RJm = S && S.season ? (S.jurors || []).filter(j => !j.bot) : [], showM = !!(S && S.season && S.votingOpen && !S.season.endedAt && !S.revealed && RJm.length) && !cineOn;
      urnMeter.sp.visible = showM; if (showM) { urnMeter.set(RJm.filter(j => j.voted).length, RJm.length); urnMeter.sp.position.y = 3.6 + Math.sin(t * 2) * 0.08; } }
    if (need) { const p = 0.5 + 0.5 * Math.sin(t * 3.2), u = stageCall.userData; u.glow.scale.setScalar(7 + p * 3); u.glow.material.opacity = 0.65 + p * 0.35; u.beam.material.opacity = 0.2 + p * 0.22; u.ring.scale.setScalar(1 + ((t * 0.9) % 1) * 1.1); u.ring.material.opacity = 0.9 - ((t * 0.9) % 1) * 0.9; u.board.lookAt(camera.position.x, u.board.getWorldPosition(tmpV).y, camera.position.z); } }
  confHut.userData.rec.material.opacity = Math.sin(t * 4) > 0 ? 0.95 : 0.15;
  for (const f of FINDS) {
    if (!f.g.visible) continue;
    f.wig = Math.max(0, f.wig - dt); f.g.children[1].rotation.z = Math.sin(t * 40) * 0.15 * f.wig;
    const u = ((t + f.phase) % f.period) / f.period; f.glint.material.opacity = u > 0.93 ? Math.sin((u - 0.93) / 0.07 * Math.PI) * 0.7 : 0;
  }
  for (const f of flames) {
    const k = t * 9 + f.phase;
    f.parts.forEach((m, i) => { m.scale.set(1 + Math.sin(k * 1.3 + i) * 0.08, 1 + Math.sin(k + i * 2) * 0.16 + Math.sin(k * 2.7) * 0.06, 1); m.rotation.y = k * 0.2 * (i + 1); });
    f.glow.material.opacity = 0.7 + Math.sin(k * 1.7) * 0.12;
  }
  const flick = 0.85 + Math.sin(t * 11) * 0.07 + Math.sin(t * 23.3) * 0.05 + Math.sin(t * 5.1) * 0.05;
  fireLight.intensity = 90 * flick;
  hotLight.intensity = 28 * (0.92 + Math.sin(t * 13) * 0.08);
  juryLight.intensity = 22 * (0.92 + Math.sin(t * 9.4) * 0.08);
  boothLight.intensity = 18 * (0.92 + Math.sin(t * 10.2) * 0.08);
  for (let i = 0; i < EMBERS; i++) {
    let y = emberPos[i * 3 + 1] + emberVel[i] * dt;
    if (y > 7) { y = 0.4; emberPos[i * 3] = FIRE.x + (Math.random() - 0.5) * 0.8; emberPos[i * 3 + 2] = FIRE.z + (Math.random() - 0.5) * 0.8; }
    emberPos[i * 3] += Math.sin(t * 2 + i) * 0.004;
    emberPos[i * 3 + 1] = y;
  }
  emberGeo.attributes.position.needsUpdate = true;
  foam.material.opacity = 0.14 + Math.sin(t * 0.8) * 0.06;
  const sway = av => { const u = av.userData; if (!u.upper) return;
    u.upper.scale.set(1, 1 + Math.sin(t * 1.6 + u.phase) * 0.012, 1 + Math.sin(t * 1.6 + u.phase) * 0.018);
    if (u.lids) {
      if (t > u.nextBlink) { u.blinkAt = t; u.nextBlink = t + 2.5 + Math.random() * 4; }
      const bt = u.blinkAt != null ? (t - u.blinkAt) / 0.16 : 2, cl = bt >= 0 && bt <= 1 ? Math.sin(bt * Math.PI) : 0;
      for (const l of u.lids) { l.visible = cl > 0.05; l.scale.y = 0.02 + cl * 0.95; }
      const gl = Math.sin(t * 0.37 + u.phase * 3) * 0.006; for (const i of u.irises) i.position.x += (gl - (i.userData.gx || 0)) , i.userData.gx = gl;
    } u.upper.rotation.x = Math.sin(t * 1.2 + u.phase) * 0.025; u.head.rotation.y = Math.sin(t * 0.4 + u.phase * 2) * 0.35; };
  hotAvatars.forEach(sway); juryAvatars.forEach(sway);
  finale.update(dt, t); dreamTick(t);
}

let rendered = false;
function tick() {
  if (document.body.classList.contains('simOn') || document.body.classList.contains('shaveOn') || document.body.classList.contains('acOn') || document.body.classList.contains('rmOn') || document.body.classList.contains('znOn') || document.body.classList.contains('plOn') || document.body.classList.contains('bcOn') || document.body.classList.contains('opOn') || document.body.classList.contains('chOn') || (HUB_ON && hubOpen)) { clock.getDelta(); requestAnimationFrame(tick); return; }
  const raw = clock.getDelta(), dt = Math.min(raw, 0.05);
  updateCam(Math.min(raw, 0.25)); animate(clock.elapsedTime, dt);
  // a panel covers the scene: skip the expensive 3D frame (the blurred backdrop just holds still)
  if (!modal.classList.contains('open') || !rendered) { if (cineOn && post.active) { post.setFocus(Math.max(2, camera.position.distanceTo(cine.look))); post.render(renderScene, camera, raw); } else renderer.render(renderScene, camera); if (!cineOn) placeLabels(); rendered = true; }
  if (ctl.mode === 'move' || ctl.mode === 'fly') rendered = false;
  requestAnimationFrame(tick);
}

/* =========================================================
   UI
   ========================================================= */
const modal = $('#modal'), sheet = $('#sheet');
let onModalClose = null;
function openModal(html, cls = '', onClose = null) {
  if (modal.classList.contains('open')) { const f = onModalClose; onModalClose = null; if (f) f(true); }
  sheet.className = 'sheet ' + cls;
  sheet.innerHTML = '<button class="x" aria-label="Close">×</button>' + html;
  modal.classList.add('open'); modal.setAttribute('aria-hidden', 'false');
  sheet.querySelector('.x').onclick = () => closeModal();
  onModalClose = onClose;
  sheet.scrollTop = 0;
  const first = sheet.querySelector('input,select,textarea'); if (first && matchMedia('(pointer:fine)').matches) first.focus();
}
function closeModal() {
  modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true'); sheet.innerHTML = '';
  const f = onModalClose; onModalClose = null; if (f) f(false);
}
modal.addEventListener('pointerdown', e => { if (e.target === modal) closeModal(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && modal.classList.contains('open')) closeModal(); });

let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3400);
}
// two taps for anything that can't be undone
function armed(btn, label, fn) {
  btn.onclick = async () => {
    if (!btn.dataset.armed) {
      btn.dataset.armed = '1'; const old = btn.textContent; btn.textContent = label; btn.classList.add('confirm');
      setTimeout(() => { if (btn.isConnected && btn.dataset.armed) { delete btn.dataset.armed; btn.textContent = old; btn.classList.remove('confirm'); } }, 4000);
      return;
    }
    delete btn.dataset.armed; btn.disabled = true;
    try { await fn(); } finally { if (btn.isConnected) btn.disabled = false; }
  };
}
let adoptedOnce = false;
const EMPTY_SEASON = { seats: 4, finalists: [], jurors: [], votingOpen: false, casesShown: true, stage: 'writing', prog: null, revealed: false, votesCast: 0, results: null, members: null, questions: [], isHost: false, my: null };
function adopt(res) {
  if (stepsOpen) setTimeout(renderSteps, 0);
  const s = res.season;
  const hadIdol = !!(S && S.season && s && S.season.id === s.id && S.season.my && S.season.my.idol);
  S = { ...res, ...EMPTY_SEASON, ...(s || {}), season: s, seasonKey: s ? s.id : 'none' };
  if (S.me) S.me = { ...res.me, role: s && s.my ? s.my.role : null, voted: !!(s && s.my && s.my.voted), votesLeft: s && s.my ? s.my.votesLeft || 0 : 0, idol: s && s.my ? s.my.idol : null, color: s && s.my ? s.my.color : '#c9a46a', isHost: !!(s && s.isHost) };
  if (s) { api.seasonId = s.id; pref.set('ryoft-season', s.id); }
  if (!hadIdol && S.me && S.me.idol && !idolClaiming && adoptedOnce) setTimeout(() => toast('Psst… someone slipped you a hidden immunity idol. Tap “Your idol”.'), 400);
  adoptedOnce = true;
  return S;
}
async function act(promise, okMsg) {
  try { adopt(await promise); render(); if (okMsg) toast(okMsg); return true; }
  catch (e) { toast(e.message); return false; }
}
const fmtMs = ms => (ms / 1000).toFixed(2) + 's';
const fmtDate = ms => ms ? new Date(ms).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
const hex = n => '#' + n.toString(16).padStart(6, '0');

function render() { renderBar(); renderDock(); syncScene(); paintStageTag(); }

function renderBar() {
  $('#seasonName').textContent = S.season ? S.season.name : S.me ? 'Join a vote to enter' : 'Tribal Council';
  { const pe = $('#phaseName'), st = S.season ? (S.season.endedAt || S.revealed ? 'results' : S.votingOpen ? 'voting' : S.season.stage) : '';
    const PH = { writing: ['1', 'Writing', '#c9a46a'], cases: ['2', 'Cases open', '#7fb3ff'], voting: ['3', 'Voting open', '#f3a712'], results: ['4', 'Results', '#6fd68a'] }[st];
    pe.hidden = !PH; if (PH) { pe.textContent = `Phase ${PH[0]} of 4 · ${PH[1]}`; pe.style.setProperty('--ph', PH[2]); } }
  const sel = $('#seasonSel');
  sel.hidden = S.seasons.length < 2;
  $('#status').hidden = !S.season;
  sel.innerHTML = S.seasons.map(x => `<option value="${esc(x.id)}" ${S.season && x.id === S.season.id ? 'selected' : ''}>${esc(x.name)}${x.status === 'ended' ? ' (ended)' : ''}</option>`).join('');
  const RJ = S.jurors.filter(j => !j.bot), voted = RJ.filter(j => j.voted).length, allIn = RJ.length > 0 && voted === RJ.length;
  $('#status').innerHTML = !S.season ? ''
    : S.season.endedAt ? (seenResults() ? '<i></i>Vote ended · results are in' : '<i></i>Vote ended · tap the glowing urn to start the finale!')
      : S.revealed ? '<i></i>The votes have been read'
        : !S.votingOpen && S.season.stage === 'writing' ? '<i style="background:#c9a46a;box-shadow:none"></i>Writing stage · cases hidden'
        : !S.votingOpen && S.season.stage === 'cases' ? '<i style="background:#7fb3ff;box-shadow:none"></i>Cases open · voting soon'
        : `<i style="${S.votingOpen ? '' : 'background:#777;box-shadow:none'}"></i>${S.votingOpen ? 'Voting open' : 'Vote locked'} · ${voted} of ${RJ.length} jurors voted${allIn && S.season.isHost ? ' · all in!' : ''}`;
  const who = $('#who');
  if (S.me) {
    const role = !S.season ? 'Castaway' : S.me.role === 'finalist' ? 'Final ' + S.seats : S.me.role === 'jury' ? 'Jury' : S.me.role === 'spectator' ? 'Watching' : 'Not in this vote';
    who.innerHTML = `<button class="chip" id="meChip" title="Your avatar and challenge time"><span class="dot" style="background:${esc(S.me.color)}"></span><span>${esc(S.me.name)}<small>${role}${S.me.isHost ? ' · Host' : S.me.isAdmin ? ' · Admin' : ''}</small></span></button>`;
    $('#meChip').onclick = openProfile;
  } else who.innerHTML = '';
}
$('#seasonSel').onchange = async e => { api.seasonId = e.target.value; if (await act(api.state())) { if (view === 'jury' || view === 'booth') goTo('orbit'); toast('Now viewing ' + S.season.name + '.'); } };

function renderDock() {
  if (!S) return;
  const me = S.me, b = [];
  let hint = '', hintBtn = false;
  if (!me && S.season) { b.push(['Read the cases', 'cases', ''], ['Log in to join', 'login', 'ghost'], ['Create account', 'register', 'ghost'], ['Stop watching', 'unwatch', 'ghost']); hint = 'You\'re watching ' + S.season.name + ' as a guest.'; }
  else if (!me) { b.push(['Create account', 'register', ''], ['Log in', 'login', 'ghost'], ['Watch with a code', 'watchcode', 'ghost']); hint = 'Log in or create an account — or watch a vote as a guest with its code.'; }
  else if (!S.season) { b.push(['Join a vote', 'votes', '']); hint = 'Join a vote with the code from your host, or host your own.'; }
  else if (!me.role) { if (!S.season.endedAt) { b.push(['Choose your seat', 'seat', 'gold']); hintBtn = true; } hint = 'You\'re hosting this vote.'; }
  else if (me.role === 'spectator') {
    if (!S.season.endedAt && !S.revealed) b.push(['Join the jury', 'tojury', '']);
    hint = 'You\'re watching this vote. You can read everything but not vote.';
  } else if (me.role === 'finalist') {
    const open = S.questions.filter(q => (!q.toId || q.toId === me.id) && !q.answers.some(a => a.finalistId === me.id)).length;
    b.push(['Edit my case', 'pitch', ''], [open ? `Answer the jury (${open})` : 'Jury questions', 'questions', open ? 'gold' : 'ghost']);
    hint = 'You\'re in the hot seat. The jury reads your case on the plaque above you.';
  } else if (me.role === 'jury') {
    if (view !== 'jury' && view !== 'booth') b.push([innerWidth < 640 ? 'Sit on the jury' : 'Take your seat on the jury', 'sit', '']);
    else {
      if (me.canChange) b.push(['Change my vote', 'change', 'ghost']);
      if (S.votingOpen && !S.revealed && me.votesLeft > 0) b.push([me.voted ? 'Play your idol vote' : 'Ready to vote', 'ready', me.voted ? 'gold' : '']);
      b.push(['Stand up', 'overview', 'ghost']);
    }
    if (!me.voted && !S.season.endedAt && !S.revealed) b.push(['Just watch', 'towatch', 'ghost']);
    const mine = S.questions.find(q => q.jurorId === me.id);
    b.push([mine ? 'Jury questions' : 'Ask the ' + FN() + '', 'questions', 'ghost']);
    hint = me.voted && me.votesLeft > 0 && S.votingOpen ? 'You hold the idol — you can cast one more vote.' : me.voted ? (me.canChange ? 'Your vote is in the urn — you can change it until the host locks the vote.' : 'Your vote is locked in the urn.') : !S.votingOpen ? (S.season.stage === 'writing' ? 'Writing stage. Finalists are writing and jurors can send a question (More menu). The host unlocks the cases soon.' : S.season.stage === 'cases' ? 'The cases are open. Read them now. Voting opens soon.' : 'Voting is closed.') : view === 'jury' ? 'Tap any plaque to read that finalist\'s case. When you\'re sure, tap Ready to vote. You can rewatch the cases any time: tap the stage.' : (S.votingOpen && S.season.casesShown ? 'Tap the cases stage any time to watch the cases again.' : '');
  }
  if (me && me.role !== 'jury' && view !== 'orbit' && view !== 'intro') b.push(['Overview', 'overview', 'ghost']);
  if (me && me.isHost && me.role && S.season && !S.season.endedAt && !S.revealed) b.push(['Change my seat', 'seat', 'ghost']);
  if (S.season && me) b.push(['Read the cases', 'cases', 'ghost']);
  if (S.season) b.push(['How voting works', 'explain', 'ghost'], ['Who\'s voting', 'people', 'ghost']);
  if (me && S.season && me.role && !me.isHost) b.push(['Message the host', 'talk', 'ghost']);
  if (me && me.idol) b.push(['Your idol', 'idol', 'ghost']);
  if (S.revealed) b.push(['Read the votes', 'reveal', 'gold']);
  if (S.season && S.season.endedAt) b.unshift(seenResults() ? ['Season highlights', 'highlights', 'gold'] : ['🔥 Start the finale!', 'reveal', 'gold']);
  b.push(['Leaderboards', 'board', 'ghost']);
  b.push(['Fire challenge', 'challenge', 'ghost']);
  if (me && S.season && me.role !== undefined) b.push([me.isHost ? 'Share & phases' : 'Share this vote', 'announce', me.isHost ? 'gold' : 'ghost']);
  if (me && me.isHost && S.season) b.push(['Host controls' + (S.notesOpen ? ` (${S.notesOpen} new)` : ''), 'host', S.notesOpen ? 'gold' : 'ghost']);
  if (me && S.season && S.me && S.season.my && (S.season.my.role === 'jury' || S.season.my.role === 'finalist')) b.push(['Alliances', 'allies', 'ghost']);
  if (HUB_ON) b.push(['Main menu', 'menu', 'ghost']);
  if (me && S.season) b.push(['My votes', 'votes', 'ghost']);
  if (me && S.seasons.some(x => x.history)) b.push(['Season history', 'history', 'ghost']);
  const dock = $('#dock');
  let shown = b, more = [];
  const cap = !me ? 3 : 2;
  if (innerWidth < 640 && b.length > cap + 1) { shown = b.slice(0, cap); more = b.slice(cap); }
  dockMore = more;
  dock.innerHTML = shown.map(([t, a, c]) => `<button class="btn ${c}" data-a="${a}">${t}</button>`).join('') + (more.length ? '<button class="btn ghost" data-a="more">More</button>' : '');
  dock.querySelectorAll('button').forEach(x => { x.onclick = () => ACTIONS[x.dataset.a](); });
  const hn = $('#hint');
  if (showLabels && hintBtn) { hn.innerHTML = `${esc(hint)}<br><button class="btn gold" id="seatNow">Sit on the jury or take a Final ${S.seats} seat</button>`; $('#seatNow').onclick = openSeat; }
  else hn.textContent = showLabels ? hint : '';
}

let dockMore = [];
const MORE_CATS = [
  ['The vote', ['explain', 'announce', 'people', 'cases', 'questions', 'allies', 'idol', 'seat', 'sit', 'overview', 'change', 'ready', 'towatch', 'tojury', 'pitch', 'reveal', 'highlights']],
  ['Compete', ['board', 'challenge']],
  ['Host', ['host']],
  ['My stuff', ['votes', 'history', 'login', 'register', 'watchcode', 'unwatch', 'join']],
  ['Navigate', ['menu']],
];
function openMore() {
  const used = new Set(), sec = MORE_CATS.map(([name, acts]) => [name, dockMore.filter(([, a]) => acts.includes(a))]);
  sec.forEach(([, l]) => l.forEach(x => used.add(x)));
  const rest = dockMore.filter(x => !used.has(x)); if (rest.length) sec.push(['Other', rest]);
  const body = sec.filter(([, l]) => l.length).map(([n, l]) => `<section class="morecat"><h3>${n}</h3><div class="morelist">${l.map(([t, a]) => `<button class="btn ghost" data-a="${a}">${t}</button>`).join('')}</div></section>`).join('');
  openModal(`<h2>More</h2>${body}`, 'menu');
  sheet.querySelectorAll('[data-a]').forEach(x => { x.onclick = () => { closeModal(); ACTIONS[x.dataset.a](); }; });
}
let lastW = innerWidth;
addEventListener('resize', () => { if ((innerWidth < 640) !== (lastW < 640)) renderDock(); lastW = innerWidth; });
const ACTIONS = {
  idol: () => openIdol(false),
  more: () => openMore(),
  login: () => openAuth('login'),
  register: () => openAuth('register'),
  join: () => openJoin(),
  seat: () => openSeat(),
  watchcode: () => openWatch(),
  unwatch: async () => { api.watchCode = null; pref.set('ryoft-watch', ''); api.seasonId = null; pref.set('ryoft-season', ''); await act(api.state(), 'You stopped watching.'); goTo('orbit'); },
  tojury: async () => { if (await act(api.mySeat('jury'), 'You join the jury.')) goTo('jury'); },
  towatch: async () => { if (await act(api.mySeat('spectator'), 'You\'re just watching now. Join the jury again any time.')) { if (view !== 'orbit') goTo('orbit'); } },
  board: () => openBoard(),
  highlights: () => openHighlights(),
  pitch: () => openPitchEditor(),
  sit: () => { goTo('jury'); toast('You take your seat on the jury.'); },
  overview: () => goTo('orbit'),
  ready: () => startVote(),
  change: () => startVote(true),
  cases: () => (S.season && S.season.casesShown && S.finalists.length ? caseTour() : openCases()),
  questions: () => openQuestions(),
  reveal: () => openReveal(),
  host: () => openHost(),
  announce: () => openAnnounce(),
  seasons: () => openSeasons(),
  menu: () => showHub(),
  votes: () => openSeasons(),
  allies: () => openAlliances(),
  history: () => openHistory(),
  challenge: () => openChallenge(),
  explain: () => openHowVote(),
  people: () => openPeople(),
  talk: () => openHostTalk()
};

/* ---------- avatar look picker with a live 3D preview ---------- */
function lookPicker(L) {
  const seg = (k, opts) => `<div class="seg wrap" data-k="${k}">${opts.map(([v, t]) => `<button type="button" data-v="${v}" class="${String(L[k]) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  const sws = (k, cols, name) => `<div class="sws" data-k="${k}">${cols.map((c, i) => `<button type="button" class="sw ${L[k] === i ? 'on' : ''}" data-v="${i}" style="--c:${hex(c)}" aria-label="${name} ${i + 1}"></button>`).join('')}</div>`;
  return `<div class="lookbox"><canvas class="lookprev" width="300" height="360" aria-label="Your avatar"></canvas><div class="look">
    <div class="lrow"><span>Build</span>${seg('build', [['f', 'Woman'], ['m', 'Man']])}</div>
    <div class="lrow"><span>Skin</span>${sws('skin', SKIN, 'Skin tone')}</div>
    <div class="lrow"><span>Hair</span>${seg('hair', HAIRSTYLES.map((t, i) => [i, t]))}</div>
    <div class="lrow"><span>Hair colour</span>${sws('hairColor', HAIRC, 'Hair colour')}</div></div></div>`;
}
function bindLook(root, L, color) {
  const cv = root.querySelector('.lookprev');
  let r = null, sc, cam, av, raf = 0, alive = true;
  try {
    r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
    sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0x8aa0d0, 0x3a2a18, 1.2));
    const k = new THREE.PointLight(0xffa050, 6, 10, 1.5); k.position.set(1.2, 1.6, 1.8); sc.add(k);
    const d = new THREE.DirectionalLight(0xffffff, 1.2); d.position.set(-2, 3, 2); sc.add(d);
    const stool = mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.5, 14), std(0x5b3a20), 0, -0.25, 0); sc.add(stool);
    cam = new THREE.PerspectiveCamera(30, 300 / 360, 0.1, 20); cam.position.set(0, 0.75, 3.1); cam.lookAt(0, 0.45, 0);
  } catch (e) { cv.hidden = true; r = null; }
  const rebuild = () => { if (!r) return; if (av) sc.remove(av); av = makeAvatar('preview', color, L); sc.add(av); };
  const spin = t => { if (!alive || !cv.isConnected) { if (r) r.dispose(); return; } av.rotation.y = REDUCED ? 0.5 : Math.sin(t / 1400) * 0.7; r.render(sc, cam); raf = requestAnimationFrame(spin); };
  rebuild(); if (r) raf = requestAnimationFrame(spin);
  root.querySelectorAll('[data-k]').forEach(grp => grp.querySelectorAll('button').forEach(b => {
    b.onclick = () => { const k = grp.dataset.k; L[k] = k === 'build' ? b.dataset.v : +b.dataset.v; grp.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); rebuild(); };
  }));
  return () => { alive = false; cancelAnimationFrame(raf); if (r) r.dispose(); };
}

/* ---------- sign up (with the challenge) and log in ---------- */
let draft = null;
function openAuth(tab) {
  const login = tab === 'login';
  if (!draft) draft = { username: '', displayName: '', email: '', look: { build: Math.random() < 0.5 ? 'f' : 'm', skin: Math.floor(Math.random() * 6), hair: Math.floor(Math.random() * 5), hairColor: Math.floor(Math.random() * 5) } };
  let stop = null;
  openModal(`<h2>${login ? 'Welcome back' : 'Join the tribe'}</h2>
    <div class="tabs"><button data-t="login" class="${login ? 'on' : ''}">Log in</button><button data-t="register" class="${login ? '' : 'on'}">Create account</button></div>
    <form id="authForm" novalidate>
      <label>${login ? 'Username or email' : 'Username'}<input name="username" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="254" required value="${login ? '' : esc(draft.username)}"></label>
      ${login ? '' : `<label>Name on your avatar<input name="displayName" maxlength="30" required placeholder="The name everyone will see" value="${esc(draft.displayName)}"></label>
      <label>Email<input name="email" type="email" autocomplete="email" maxlength="254" required value="${esc(draft.email)}"><small class="note">Only used to send you the results.</small></label>`}
      <label>Password<input name="password" type="password" autocomplete="${login ? 'current-password' : 'new-password'}" required></label>
      ${login ? '' : `<div><p class="lbl">Your avatar</p>${lookPicker(draft.look)}</div>`}
      <p class="err" role="alert"></p>
      <button class="btn" type="submit">${login ? 'Log in' : 'Next: the fire-making challenge'}</button>
      ${login ? '' : '<p class="note">Every castaway earns their spot — win a quick fire-making challenge to finish signing up.</p>'}
    </form>`, '', () => { if (stop) stop(); });
  if (!login) stop = bindLook(sheet, draft.look, '#ff7a1a');
  sheet.querySelectorAll('.tabs button').forEach(b => { b.onclick = () => openAuth(b.dataset.t); });
  const form = $('#authForm', sheet), err = form.querySelector('.err');
  form.onsubmit = async e => {
    e.preventDefault();
    const btn = form.querySelector('[type=submit]'); btn.disabled = true; err.textContent = '';
    const data = Object.fromEntries(new FormData(form));
    try {
      if (login) {
        api.watchCode = null; pref.set('ryoft-watch', ''); adopt(await api.login(data)); closeModal(); render();
        toast(`Welcome back, ${S.me.name}.`);
        if (!S.season) openSeasons();
        return;
      }
      Object.assign(draft, { username: data.username, displayName: data.displayName, email: data.email });
      const body = { ...data, look: draft.look };
      await api.checkSignup(body);
      openChallenge({
        gate: true,
        onWin: async ms => {
          api.watchCode = null; pref.set('ryoft-watch', ''); adopt(await api.register({ ...body, challengeMs: ms }));
          draft = null; render();
          toast(`Welcome to the island, ${S.me.name}.`);
        },
        back: () => openAuth('register')
      });
    } catch (x) { err.textContent = x.message; btn.disabled = false; }
  };
}

function openProfile() {
  const me = S.me; if (!me) return;
  const L = { ...me.look };
  let stop = null;
  openModal(`<h2>${esc(me.name)}</h2><p class="sub">@${esc(me.username)} · ${esc(me.email || '')}<br>Best fire-making time: <b>${me.bestMs ? fmtMs(me.bestMs) : '—'}</b></p>
    <p class="lbl">Your avatar</p>${lookPicker(L)}
    <p class="err" role="alert"></p>
    <div class="navrow"><button class="btn ghost" id="lo">Log out</button><button class="btn" id="sv">Save my avatar</button></div>`, '', () => { if (stop) stop(); });
  stop = bindLook(sheet, L, me.color);
  $('#sv', sheet).onclick = async () => { if (await act(api.setLook(L), 'Your avatar is updated.')) closeModal(); };
  $('#lo', sheet).onclick = async () => { api.seasonId = null; if (await act(api.logout(), 'Logged out.')) { closeModal(); if (view !== 'orbit') goTo('orbit'); } };
}

const JOKES = [
  'Why did the castaway bring a ladder? He heard the stakes were high.',
  'What\'s a jury member\'s favorite snack? Sour grapes.',
  'I tried to start a fire with two sticks. Turns out my alliance was more flammable.',
  'Why don\'t sharks join alliances? They don\'t trust anyone with that many teeth. Also, they\'re sharks.',
  'The tribe has spoken. It said "pass the rice."',
  'Q: How many castaways does it take to light a torch? A: One, and eleven opinions about how he did it.',
  'My strategy is simple: be loyal, be funny, and never be the one holding the matches.',
  'What do you call a blindside on a beach? Surprisingly sandy.'];
const TIPS = [
  'Tip: the person who asks the best question usually wins the jury.',
  'Tip: keep your case short, specific and a little bit funny.',
  'Tip: tap things outside the fence. The island has opinions.',
  'Tip: a hidden idol is worth one extra vote. Finding it takes patience and a sharp eye.',
  'Tip: jurors can ask one question each. Make it a good one.'];
function openHostMenu() {
  const inV = !!S.season, me = S.me, host = !!(me && me.isHost), ended = !!(S.season && S.season.endedAt);
  const g = (t, html) => html.trim() ? `<h3 class="jgroup">${t}</h3><div class="morelist">${html}</div>` : '';
  const B = (h, t, c = 'ghost') => `<button class="btn ${c}" data-h="${h}">${t}</button>`;
  const vote = [
    S.season && S.revealed && !ended ? B('urn', 'Read the votes', 'gold') : '',
    ended ? B(seenResults() ? 'hl' : 'urn', seenResults() ? 'Season highlights' : '🔥 Start the finale!', 'gold') : '',
    ended && seenResults() ? B('urn', 'Watch the finale again') : '',
    me && S.season && !me.role ? B('seat', 'Choose my seat') : '',
    inV ? B('cases', 'Read the cases') : '',
    inV && me ? B('announce', 'Share &amp; phases') : '',
    host ? B('hostc', 'Host controls' + (S.notesOpen ? ` (${S.notesOpen} new)` : ''), S.notesOpen ? 'gold' : 'ghost') : '',
    host && S.notesOpen ? B('talk', `Messages from players (${S.notesOpen})`) : '',
  ].join('');
  const RJg = S.season ? (S.jurors || []).filter(j => !j.bot) : [], vtd = RJg.filter(j => j.voted).length, fins = S.finalists || [], pit = fins.filter(x => (x.pitch || '').trim()).length;
  const guide = (() => {
    if (!host || !S.season) return '';
    const se = S.season; let ph, steps, btns;
    if (ended) { ph = 'Phase 4 of 4: results'; steps = ['The vote is closed and the winner is crowned.', 'Everyone can watch the finale and the season highlights from the urn.', 'Start a new vote from the Votes menu when you are ready for another season.']; btns = B('urn', 'Watch the finale', 'gold') + B('announce', 'Share &amp; phases'); }
    else if (S.revealed) { ph = 'Phase 3 of 4: votes revealed'; steps = ['The votes are ready to be read at the urn.', 'Tap Read the votes to watch them with everyone.', 'When you are happy, open Share &amp; phases and tap Close vote &amp; show results.']; btns = B('urn', 'Read the votes', 'gold') + B('announce', 'Share &amp; phases'); }
    else if (S.votingOpen) { ph = 'Phase 3 of 4: voting is open'; steps = [`${vtd} of ${RJg.length} jurors have voted. Jurors who watched the cases see a gold light over the booth.`, 'Nudge anyone who has not voted: Share &amp; phases has a ready-made reminder message.', 'When everyone is in, open Host controls and tap Reveal without ending, or tap Close vote &amp; show results in Share &amp; phases.']; btns = B('announce', 'Share &amp; phases', 'gold') + B('hostc', 'Host controls'); }
    else if (se.stage === 'cases') { ph = 'Phase 2 of 4: the cases are open'; steps = ['Everyone can watch the cases stage: the steps montage, each case and the jury Q&amp;A.', 'Enter step totals first if you have not, so the montage shows real numbers.', 'When jurors have had time to read, open Share &amp; phases and tap Open voting.']; btns = B('steps', '👟 Enter steps', 'gold') + B('announce', 'Share &amp; phases') + B('hostc', 'Host controls'); }
    else { ph = 'Phase 1 of 4: writing'; steps = [`${pit} of ${fins.length} finalists have written their case. Jurors can send questions from the More menu.`, 'Wait for the finalists to finish, or nudge them with a message from Share &amp; phases.', 'Then open Share &amp; phases and tap Unlock the cases.']; btns = B('announce', 'Share &amp; phases', 'gold') + B('hostc', 'Host controls'); }
    return `<h3 class="jgroup">Host guide</h3><div class="note" style="background:rgba(255,211,106,.1);border:1px solid rgba(255,211,106,.4);border-radius:12px;padding:10px 12px;margin:0 0 6px"><b>${ph}</b><ol style="margin:6px 0 8px 18px;padding:0">${steps.map(x => `<li>${x}</li>`).join('')}</ol><div class="morelist">${btns}</div></div>`;
  })();
  openModal(`<h2>Jim Post</h2><p class="sub">Camp host. Sit down, the fire's warm. What can I do for you?</p>
    ${guide}
    ${g('Jim says', B('joke', 'Tell me a joke', '') + B('tip', 'Give me a tip') + B('line', 'Say something dramatic'))}
    <p id="hostOut" class="note" style="min-height:2.6em;margin:8px 0 0"></p>
    ${g('This vote', vote)}
    ${g('Play', B('challenge', 'Fire challenge') + B('course', 'Obstacle course') + B('board', 'Leaderboards') + B('conf', 'Confessional'))}`);
  const out = $('#hostOut', sheet);
  sheet.querySelectorAll('[data-h]').forEach(b => { b.onclick = () => {
    const h = b.dataset.h;
    if (h === 'joke') out.textContent = pickOf(JOKES);
    else if (h === 'tip') out.textContent = pickOf(TIPS);
    else if (h === 'line') out.textContent = pickOf(HOST_LINES);
    else { closeModal(); ({ board: openBoard, conf: openConfessional, hl: openHighlights, urn: openReveal, course: openCourse, challenge: () => openChallenge(), seat: openSeat, cases: () => (S.finalists.length && S.season.casesShown ? caseTour() : openCases()), hostc: openHost, announce: openAnnounce, talk: openHostTalk, steps: openStepTotals })[h](); }
  }; });
}

function openSeat() {
  if (!S.me || !S.season || !S.me.isHost) return;
  const full = S.finalists.length >= S.seats && S.me.role !== 'finalist';
  openModal(`<h2>Choose your seat</h2><p class="sub">You're hosting <b>${esc(S.season.name)}</b>. Where do you want to sit? You can change this until the votes are read.</p>
    <div class="morelist"><button class="btn big ${S.me.role === 'jury' ? 'ghost' : ''}" data-r="jury">${S.me.role === 'jury' ? 'Stay on the jury' : 'Sit on the jury'}</button>
    <button class="btn big ghost" data-r="finalist" ${full ? 'disabled' : ''}>${S.me.role === 'finalist' ? 'Stay in the ' + FN() + '' : full ? '' + FN() + ' is full — free a hot seat first' : `Take a hot seat (Final ${S.seats})`}</button></div>
    <button class="btn ghost big" data-r="spectator" style="margin-top:10px">${S.me.role === 'spectator' ? 'Keep watching' : 'Just watch for now'}</button><p class="err" role="alert"></p>`);
  sheet.querySelectorAll('[data-r]').forEach(b => { b.onclick = async () => {
    const role = b.dataset.r;
    if (role === S.me.role) return closeModal();
    if (role === 'spectator' && !S.me.role) return closeModal();
    if (await act(api.host('seat', { userId: S.me.id, role }), role === 'jury' ? 'You join the jury.' : role === 'spectator' ? 'You\'re just watching.' : 'You take a hot seat — write your case!')) { closeModal(); if (role === 'jury') goTo('jury'); else if (role === 'finalist') openPitchEditor(); }
    else sheet.querySelector('.err').textContent = 'That seat didn\'t work — try again.';
  }; });
}

function openWatch() {
  openModal(`<h2>Watch a vote</h2><p class="sub">Enter the join code from the host to watch as a guest. You can read the Final cases and questions, but not vote.</p>
    <form id="wf"><label>Join code<input name="code" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="12" required placeholder="6 letters and numbers" style="text-transform:uppercase;letter-spacing:.15em"></label>
    <p class="err" role="alert"></p><button class="btn" type="submit">Watch</button></form>`);
  $('#wf', sheet).onsubmit = async e => {
    e.preventDefault();
    const c = new FormData(e.target).get('code').trim().toUpperCase();
    try {
      api.watchCode = c; api.seasonId = null;
      adopt(await api.state());
      if (!S.season) { api.watchCode = null; throw new Error('No vote uses that code — check it with your host.'); }
      pref.set('ryoft-watch', c); closeModal(); render(); goTo('orbit'); toast(`You're watching ${S.season.name}.`);
    } catch (x) { api.watchCode = null; sheet.querySelector('.err').textContent = x.message; try { adopt(await api.state()); render(); } catch (e2) { /* ignore */ } }
  };
}

function openBoard() {
  const lb = leaderboardHtml(0), top = (S.leaderboard || [])[0];
  openModal(`<h2>Leaderboards</h2><p class="sub">${top ? `Fire challenge leader: <b>${esc(top.name)}</b> in ${fmtMs(top.ms)}. ` : ''}Lower times are better. Everyone with an account can post a time.</p>${lb || '<h3>🔥 Fire challenge: fastest</h3><p class="note">Nobody has lit a fire yet. Be the first!</p>'}${courseBoardHtml(0)}
    <div class="morelist" style="margin-top:14px">${S.me ? '<button class="btn" id="playc">Play the fire challenge</button><button class="btn ghost" id="playo">Run the obstacle course</button>' : '<button class="btn" id="logc">Log in to play</button>'}</div>`);
  const pc = $('#playc', sheet); if (pc) pc.onclick = () => { closeModal(); openChallenge(); };
  const po = $('#playo', sheet); if (po) po.onclick = () => { closeModal(); openCourse(); };
  const lc = $('#logc', sheet); if (lc) lc.onclick = () => { closeModal(); openAuth('login'); };
}

function openJoin() {
  if (!S.me) return openAuth('login');
  if (!S.season) return openSeasons();
  if (S.me.isHost) return openSeat();
  openModal(`<h2>Join ${esc(S.season.name)}</h2>
    <p class="sub">Enter the join code from your host. You'll take a seat on the jury — the host moves the ${FN()} into the hot seats.</p>
    <form id="jf"><label>Join code<input name="code" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="12" required placeholder="6 letters and numbers" style="text-transform:uppercase;letter-spacing:.15em"></label>
    <p class="err" role="alert"></p><button class="btn" type="submit">Join the vote</button></form>`);
  $('#jf', sheet).onsubmit = async e => {
    e.preventDefault();
    try { adopt(await api.join(new FormData(e.target).get('code'))); closeModal(); render(); toast(`You join the jury of ${S.season.name}.`); goTo('jury'); }
    catch (x) { sheet.querySelector('.err').textContent = x.message; }
  };
}

/* ---------- the fire-making challenge ---------- */
function leaderboardHtml(highlightMs) {
  const lb = S.leaderboard || [];
  if (!lb.length) return '';
  return `<h3>🔥 Fire challenge: fastest</h3><ol class="lb">${lb.map((r, k) => `<li class="${S.me && r.name === S.me.name ? 'me' : ''}"><span>${['🥇', '🥈', '🥉'][k] || ''} ${esc(r.name)}${S.me && r.name === S.me.name ? ' (you)' : ''}</span><b>${fmtMs(r.ms)}</b></li>`).join('')}</ol>`;
}
function openChallenge(opts = {}) {
  const { gate = false, onWin = null, back = null } = opts;
  let raf = 0, closed = false;
  const keyH = e => { if (e.code === 'Space' && !closed) { e.preventDefault(); strike(); } };
  openModal(`<h2>Fire challenge</h2>
    <p class="sub">Strike the flint to heat the tinder. Keep the heat inside the gold band and the flame grows — the wind moves the band, and striking too hard smothers it. Burn through the rope to win.</p>
    <div class="game"><canvas id="cg" width="720" height="400" aria-label="Fire challenge"></canvas></div>
    <div class="grow"><button class="btn big" id="strike">Strike the flint</button></div>
    <p class="note" style="text-align:center">Tap the button or the fire, or press Space.</p>
    <div id="cgEnd"></div>`, 'wide', () => { closed = true; cancelAnimationFrame(raf); removeEventListener('keydown', keyH); });
  addEventListener('keydown', keyH);
  const cv = $('#cg', sheet), g = cv.getContext('2d'), W = 720, H = 400, end = $('#cgEnd', sheet);
  let heat, fire, t0, elapsed, state, sparks, msg, burn, last = performance.now();
  const zoneLo = () => 36 + Math.sin(elapsed / 1700) * 9 + Math.sin(elapsed / 690) * 4;
  const reset = () => { heat = 0; fire = 0; t0 = 0; elapsed = 0; state = 'ready'; sparks = []; msg = 'Strike the flint to begin'; burn = 0; end.innerHTML = ''; $('#strike', sheet).disabled = false; };
  function strike() {
    if (state === 'won' || state === 'lost') return;
    if (state === 'ready') { state = 'play'; t0 = performance.now(); }
    heat = Math.min(100, heat + 13);
    for (let i = 0; i < 10; i++) sparks.push({ x: W / 2 + (Math.random() - 0.5) * 24, y: H - 74, vx: (Math.random() - 0.5) * 240, vy: -Math.random() * 260 - 60, l: 0.45 + Math.random() * 0.4 });
  }
  $('#strike', sheet).onclick = strike;
  cv.onpointerdown = e => { e.preventDefault(); strike(); };

  async function won(ms) {
    $('#strike', sheet).disabled = true;
    end.innerHTML = `<p class="winner" style="text-align:center">Fire in ${fmtMs(ms)}</p><p class="err" role="alert"></p>`;
    const err = end.querySelector('.err');
    try {
      if (onWin) { end.insertAdjacentHTML('beforeend', '<p class="note" style="text-align:center">Creating your account…</p>'); await onWin(ms); }
      else if (S.me) adopt(await api.challenge(ms));
      const best = S.me && S.me.bestMs;
      end.innerHTML = `<p class="winner" style="text-align:center">Fire in ${fmtMs(ms)}</p>
        <p class="sub" style="text-align:center">${gate ? `You've earned your spot, ${esc(S.me.name)}.` : S.me ? (best === ms ? 'That\'s your new best time!' : `Your best is ${fmtMs(best)}.`) : 'Create an account to post your time on the board.'}</p>
        ${leaderboardHtml(S.me ? best : 0)}
        <div class="navrow">${gate ? '<span></span>' : '<button class="btn ghost" id="again">Play again</button>'}<button class="btn" id="done">${gate ? 'Join a vote' : 'Done'}</button></div>`;
      const ag = $('#again', sheet); if (ag) ag.onclick = reset;
      $('#done', sheet).onclick = () => { closeModal(); if (gate) openSeasons(); };
    } catch (x) {
      end.innerHTML = `<p class="err" role="alert">${esc(x.message)}</p><div class="navrow">${back ? '<button class="btn ghost" id="bk">Back to sign-up</button>' : ''}<button class="btn" id="again">Try again</button></div>`;
      $('#again', sheet).onclick = reset; const bk = $('#bk', sheet); if (bk) bk.onclick = back;
      err.textContent = '';
    }
  }

  function flameShape(x, y, w, h, col, k) {
    g.fillStyle = col; g.beginPath(); g.moveTo(x - w, y);
    g.bezierCurveTo(x - w * 1.1, y - h * 0.45, x - w * 0.3 + Math.sin(k) * w * 0.3, y - h * 0.7, x + Math.sin(k * 1.3) * w * 0.35, y - h);
    g.bezierCurveTo(x + w * 0.3 + Math.sin(k * 0.7) * w * 0.3, y - h * 0.7, x + w * 1.1, y - h * 0.45, x + w, y);
    g.closePath(); g.fill();
  }
  function draw(now) {
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0b1424'); sky.addColorStop(0.75, '#22170f'); sky.addColorStop(1, '#3a2615');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.fillStyle = '#4a3420'; g.fillRect(0, H - 50, W, 50);
    const fx = W / 2, fy = H - 66, fh = 8 + fire * 2.9, k = now / 90;
    const glow = g.createRadialGradient(fx, fy - fh * 0.3, 4, fx, fy - fh * 0.3, 60 + fire * 2.4);
    glow.addColorStop(0, `rgba(255,140,40,${0.15 + fire / 180})`); glow.addColorStop(1, 'rgba(255,120,30,0)');
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    // posts and rope
    g.fillStyle = '#9c7a45'; g.fillRect(150, 50, 16, H - 92); g.fillRect(554, 50, 16, H - 92);
    g.strokeStyle = '#d9c08b'; g.lineWidth = 5; g.lineCap = 'round';
    const ry = 78;
    if (state === 'won') {
      const d = Math.min(1, burn * 1.6) * 150;
      g.beginPath(); g.moveTo(166, ry); g.quadraticCurveTo(250, ry + d * 0.6, 300, ry + d); g.stroke();
      g.beginPath(); g.moveTo(554, ry); g.quadraticCurveTo(470, ry + d * 0.6, 420, ry + d); g.stroke();
    } else {
      const scorch = Math.max(0, (fire - 70) / 30);
      g.beginPath(); g.moveTo(166, ry); g.lineTo(554, ry); g.stroke();
      if (scorch > 0) { g.strokeStyle = `rgba(40,20,10,${scorch})`; g.beginPath(); g.moveTo(fx - 30 * scorch, ry); g.lineTo(fx + 30 * scorch, ry); g.stroke(); }
    }
    // tinder nest
    g.fillStyle = '#5e4326'; g.beginPath(); g.ellipse(fx, fy + 8, 70, 18, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#3a2614'; g.lineWidth = 3;
    for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(fx - 64 + i * 16, fy + 16); g.lineTo(fx - 20 + i * 6, fy - 6); g.stroke(); }
    if (fire > 0.5) {
      const w = 14 + fire * 0.5;
      flameShape(fx, fy, w, fh, '#ff4a10', k); flameShape(fx, fy, w * 0.7, fh * 0.78, '#ff9a2a', k + 1); flameShape(fx, fy, w * 0.38, fh * 0.5, '#fff0a8', k + 2);
    } else if (heat > 5) { g.fillStyle = `rgba(255,120,40,${heat / 120})`; g.beginPath(); g.arc(fx, fy, 6 + heat / 10, 0, 7); g.fill(); }
    // sparks
    g.fillStyle = '#ffc061';
    for (const p of sparks) { g.globalAlpha = Math.max(0, p.l * 1.6); g.fillRect(p.x, p.y, 3, 3); }
    g.globalAlpha = 1;
    // heat meter
    const mx = 640, my = 60, mh = 270, zl = zoneLo();
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(mx, my, 34, mh);
    g.fillStyle = 'rgba(255,192,97,.35)'; g.fillRect(mx, my + mh * (1 - (zl + 40) / 100), 34, mh * 0.4);
    const hc = heat > zl + 40 ? '#e04a3a' : heat >= zl ? '#ffc061' : '#ff7a1a';
    g.fillStyle = hc; g.fillRect(mx + 6, my + mh * (1 - heat / 100), 22, mh * heat / 100);
    g.strokeStyle = '#ffc061'; g.lineWidth = 2; g.strokeRect(mx, my + mh * (1 - (zl + 40) / 100), 34, mh * 0.4);
    g.fillStyle = '#f3e7cf'; g.font = '600 15px "Work Sans", sans-serif'; g.textAlign = 'center'; g.fillText('Heat', mx + 17, my + mh + 24);
    // fire progress
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(40, 60, 34, mh);
    g.fillStyle = '#ff7a1a'; g.fillRect(46, 60 + mh * (1 - fire / 100), 22, mh * fire / 100);
    g.fillStyle = '#f3e7cf'; g.fillText('Fire', 57, 60 + mh + 24);
    // text
    g.font = '800 26px Cinzel, Georgia, serif'; g.fillText(state === 'won' ? 'FIRE!' : state === 'lost' ? 'Your fire went out' : (elapsed / 1000).toFixed(1) + 's', W / 2, 40);
    g.font = '500 17px "Work Sans", sans-serif'; g.fillStyle = state === 'won' ? '#ffc061' : '#f3e7cf';
    g.fillText(state === 'won' ? `Rope burned through in ${fmtMs(elapsed)}` : state === 'lost' ? `Time's up — ${CHALLENGE_LIMIT_MS / 1000} seconds` : msg, W / 2, H - 16);
  }
  function loop(now) {
    if (closed) return;
    const dt = Math.min(0.25, (now - last) / 1000); last = now;
    if (state === 'play') {
      elapsed = now - t0;
      heat = Math.max(0, heat - 28 * dt);
      const lo = zoneLo(); if (heat >= lo && heat <= lo + 40) { fire += 12 * dt; msg = 'Perfect — keep that rhythm'; }
      else if (heat > lo + 40) { fire -= 12 * dt; msg = 'Too hard — you\'re smothering it'; }
      else { fire -= 5 * dt; msg = fire > 1 ? 'Faster — the tinder is cooling' : 'Strike faster to catch a spark'; }
      fire = clamp(fire, 0, 100);
      if (fire >= 100) { state = 'won'; elapsed = Math.round(elapsed); won(elapsed); }
      else if (elapsed > CHALLENGE_LIMIT_MS) {
        state = 'lost'; $('#strike', sheet).disabled = true;
        end.innerHTML = '<div class="navrow"><span class="note">Keep the heat inside the gold band — follow it as the wind moves it.</span><button class="btn" id="again">Try again</button></div>';
        $('#again', sheet).onclick = reset;
      }
    }
    if (state === 'won') { burn += dt; fire = 100; }
    for (const p of sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.l -= dt; }
    sparks = sparks.filter(p => p.l > 0);
    draw(now);
    raf = requestAnimationFrame(loop);
  }
  reset();
  raf = requestAnimationFrame(loop);
}

/* ---------- finalist writes their case ---------- */
function openPitchEditor() {
  const mine = S.finalists.find(f => f.id === S.me.id); if (!mine) return;
  openModal(`<h2>Your case to the jury</h2>
    <p class="sub">Why should the jury vote for you? Your moves, your loyalty, your challenge wins. ${S.season.casesShown ? 'Jurors can read it any time.' : 'Only you and the host can see it until the host unlocks the cases. Edit it as many times as you like.'}</p>
    <p class="note">Tip: paste links to a Google Drive file, Google Slides or PowerPoint, or a YouTube video and they become clickable for the jury. In Google, set sharing to "Anyone with the link can view" so people can open it.</p>
    <form id="pf"><textarea name="text" maxlength="2000" placeholder="Jury, here's why I deserve your vote…">${esc(mine.pitch)}</textarea>
    <p class="count"><span id="cnt">0</span> / 2,000</p>
    <p class="note"><b>For the finale.</b> Everyone sees these at the final reveal, and only the one that applies to you is shown.</p>
    <label>If I am voted out, my parting words<input name="parting" maxlength="160" placeholder="The tribe has spoken, and I have no regrets…" value="${esc(mine.parting || '')}"></label>
    <label>If I win, my victory words<input name="victory" maxlength="160" placeholder="I want to thank my alliance, my snacks, and the jury…" value="${esc(mine.victory || '')}"></label>
    <p class="err" role="alert"></p>
    <button class="btn" type="submit">Save my case and words</button></form>`);
  const ta = sheet.querySelector('textarea'), cnt = $('#cnt', sheet);
  const upd = () => { cnt.textContent = ta.value.length.toLocaleString(); }; ta.oninput = upd; upd();
  $('#pf', sheet).onsubmit = async e => {
    e.preventDefault();
    try { const fd = new FormData(e.target); adopt(await api.savePitch(ta.value, fd.get('parting'), fd.get('victory'))); closeModal(); render(); toast(S.season.casesShown ? 'Your case is posted on your plaque.' : 'Saved. It stays hidden until the host unlocks the cases.'); }
    catch (err) { sheet.querySelector('.err').textContent = err.message; }
  };
}

/* ---------- reading cases ---------- */
function answersBy(fid) {
  return S.questions.flatMap(q => q.answers.filter(a => a.finalistId === fid).map(a => ({ q, a })));
}
const readSet = new Set();
function openReader(id, lead = '') {
  if (!S.season.casesShown && !(S.me && S.me.id === id)) { openModal(`<h2>The cases</h2>${sealedNote()}`); return; }
  const list = S.finalists; let i = list.findIndex(f => f.id === id); if (i < 0) return;
  const draw = () => {
    const f = list[i], me = S.me, qa = answersBy(f.id); readSet.add(S.season.id + ':' + f.id);
    const nRead = list.filter(x => readSet.has(S.season.id + ':' + x.id)).length, last = i === list.length - 1;
    const canVote = me && me.role === 'jury' && S.votingOpen && !S.revealed && me.votesLeft > 0;
    const votingSoon = me && me.role === 'jury' && !S.votingOpen && !S.revealed && !S.season.endedAt;
    openModal(`${lead && i === list.findIndex(x => x.id === id) ? `<p class="note readlead">${esc(lead)}</p>` : ''}<p class="kicker">Case ${i + 1} of ${list.length} · ${nRead} read</p>
      <div class="dots" aria-hidden="true">${list.map((x, k) => `<i class="${k === i ? 'cur' : readSet.has(S.season.id + ':' + x.id) ? 'done' : ''}" style="--c:${esc(x.color)}"></i>`).join('')}</div>
      <h2 style="color:${esc(f.color)}">${esc(f.name)}</h2>
      <div class="pitch" style="--c:${esc(f.color)}">${f.pitch ? linkify(f.pitch) : '<em>No case written yet — check back soon.</em>'}</div>
      ${f.pitchAt ? `<p class="meta">Last updated ${esc(fmtDate(f.pitchAt))}</p>` : ''}
      ${qa.length ? `<h3>Answers to the jury</h3>${qa.map(({ q, a }) => `<div class="qa"><p class="q"><b>${esc(q.jurorName)}</b> asked${q.toId ? '' : ' the ' + FN() + ''}: ${linkify(q.text)}</p><p class="a">${linkify(a.text)}</p></div>`).join('')}` : '<p class="note">No questions answered yet.</p>'}
      <div class="navrow">
        <span style="display:flex;gap:8px;flex-wrap:wrap">${list.length > 1 ? `<button class="btn ghost sm" id="prev" ${i === 0 ? 'disabled' : ''}>‹ Previous</button>` : ''}${list.length > 1 && !last ? '<button class="btn ghost sm" id="next">Next case ›</button>' : ''}<button class="btn ghost sm" id="qs">All questions</button></span>
        ${last ? (canVote ? `<button class="btn gold" id="rv">${nRead < list.length ? 'Ready to vote' : 'I’m ready to vote'}</button>` : votingSoon ? '<span class="note">Voting opens soon.</span>' : '<button class="btn gold" id="dn">Done</button>') : canVote ? '<button class="btn sm" id="rv">Skip to vote</button>' : ''}
      </div>`);
    const p = $('#prev', sheet), n = $('#next', sheet), rv = $('#rv', sheet), dn = $('#dn', sheet), qs = $('#qs', sheet);
    if (p) p.onclick = () => { i = Math.max(0, i - 1); draw(); };
    if (n) n.onclick = () => { i = Math.min(list.length - 1, i + 1); draw(); };
    if (rv) rv.onclick = () => { closeModal(); startVote(); };
    if (dn) dn.onclick = () => closeModal();
    if (qs) qs.onclick = () => { closeModal(); openQuestions(); };
  };
  draw();
}
// tapping a name, the urn or the voting booth while the cases are open walks you through them one at a time
function caseTour(lead = '') {
  if (!S || !S.season) return toast('Join a vote first.');
  if (!S.season.casesShown) return openModal(`<h2>The cases</h2>${sealedNote()}`);
  if (!S.finalists.length) return toast('The host has not seated the finalists yet.');
  const unread = S.finalists.find(f => !readSet.has(S.season.id + ':' + f.id));
  openReader((unread || S.finalists[0]).id, lead);
}
function sealedNote() {
  const se = S.season, p = se.prog || {}, me = S.me;
  const todo = me && me.role === 'finalist' ? 'Write your case and answer the questions meant for you.' : me && me.role === 'jury' ? 'Send your question for the finalists while you wait.' : 'The host will unlock them soon.';
  return `<div class="sealed"><div class="urnhero">📜</div><p><b>The cases are sealed.</b> The host unlocks them for everyone at once, so every finalist has time to write.</p><p class="note">${p.cases || 0} of ${p.finalists || 0} finalists have written a case · ${p.questions || 0} jury question${p.questions === 1 ? '' : 's'} so far</p><p>${esc(todo)}</p></div>`;
}
function openCases() {
  if (!S.season.casesShown && !(S.me && S.me.role === 'finalist')) { openModal(`<h2>The cases</h2>${sealedNote()}`); return; }
  const fs = S.finalists;
  openModal(`<h2>The cases</h2><p class="sub">What each of the ${FN()} is telling the jury.</p>
    <div class="cases">${fs.length ? fs.map((f, i) => `<div class="case" style="--c:${esc(f.color)}"><span class="seatno">${i + 1}</span><div><b>${esc(f.name)}</b><p>${f.pitch ? esc(stripLinks(f.pitch).slice(0, 220)) : 'No case written yet.'}</p></div><button class="btn ghost sm" data-id="${esc(f.id)}">Read</button></div>`).join('') : '<p class="sub">The host hasn\'t seated anyone in the ' + FN() + ' yet.</p>'}</div>`);
  sheet.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => openReader(b.dataset.id); });
}

/* ---------- jury questions ---------- */
function openQuestions() {
  const me = S.me, isJ = me && me.role === 'jury', isF = me && me.role === 'finalist', locked = S.revealed || !!(S.season && S.season.endedAt);
  const mine = isJ ? S.questions.find(q => q.jurorId === me.id) : null;
  const mineLocked = mine && mine.answers.length > 0;
  const qs = S.questions, sealed = !S.season.casesShown;
  const ask = isJ && !locked ? `<form id="askf" class="askbox">
      <h3 style="margin-top:0">${mine ? 'Your question' : 'Ask the ' + FN() + ' a question'}</h3>
      ${mineLocked ? `<p class="pitch">${linkify(mine.text)}</p><p class="note">Someone has answered, so your question is locked.</p>` : `
      <label>To<select name="to"><option value="">All of the ${FN()}</option>${S.finalists.map(f => `<option value="${esc(f.id)}" ${mine && mine.toId === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>
      <label>Question<textarea name="text" maxlength="600" style="min-height:110px" placeholder="What do you want them to answer before you vote?">${mine ? esc(mine.text) : ''}</textarea></label>
      <p class="note">Each juror gets one question. You can edit it until someone answers.</p><p class="err" role="alert"></p>
      <button class="btn" type="submit">${mine ? 'Update my question' : 'Send my question'}</button>`}</form>` : '';
  const myJ = isJ ? (S.jurors || []).find(j => j.id === me.id) : null;
  const words = isJ && !locked ? `<form id="jwf" class="askbox"><h3 style="margin-top:0">Your parting words</h3>
      <label>A few words for the final walk in the park<textarea name="text" maxlength="240" style="min-height:80px" placeholder="Thank you all. This was the best season of my life…">${myJ ? esc(myJ.words || '') : ''}</textarea></label>
      <p class="note">They appear on screen under your name as everyone walks through Central Park at the end of the finale. Shorter messages stay up a few seconds, longer ones stay a bit longer. Up to 240 characters. Nobody sees them until the finale.</p><p class="err" role="alert"></p>
      <button class="btn ghost" type="submit">Save my parting words</button></form>` : '';
  const list = qs.length ? qs.map(q => {
    const forMe = isF && !locked && (!q.toId || q.toId === me.id), myA = isF ? q.answers.find(a => a.finalistId === me.id) : null;
    return `<div class="qcard">
      <p class="q"><b>${esc(q.jurorName)}</b> asks ${q.toName ? esc(q.toName) : 'the ' + FN() + ''}:</p><p class="qt">${linkify(q.text)}</p>
      ${q.answers.filter(a => !(forMe && a.finalistId === me.id)).map(a => `<div class="qa"><p class="q"><b>${esc(a.name)}</b> answered</p><p class="a">${linkify(a.text)}</p></div>`).join('')}
      ${forMe ? `<form class="ansf" data-q="${esc(q.id)}"><label>Your answer<textarea name="text" maxlength="1500" style="min-height:90px">${myA ? esc(myA.text) : ''}</textarea></label><p class="err" role="alert"></p><button class="btn sm" type="submit">${myA ? 'Update my answer' : 'Post my answer'}</button></form>` : ''}
      ${!q.answers.length && !forMe ? '<p class="note">No answers yet.</p>' : ''}
    </div>`;
  }).join('') : '<p class="sub">No jury questions yet.</p>';
  const subq = sealed ? (isJ ? 'Send your question now. Nobody else sees it until the host unlocks the cases, then everyone can read the questions and answers.' : isF ? 'These are the questions meant for you. Answer them now. Everyone reads them once the host unlocks the cases.' : 'Questions and answers are sealed until the host unlocks the cases.') : `Jurors question the ${FN()} before the vote. Everyone can read the answers.`;
  openModal(`<h2>Jury questions</h2><p class="sub">${subq}</p>${ask}${words}<div class="qlist">${sealed && !isJ && !isF ? sealedNote() : list}</div>`, 'wide');
  const af = $('#askf', sheet);
  if (af && af.text) af.onsubmit = async e => {
    e.preventDefault();
    try { adopt(await api.ask(af.text.value, af.to.value || null)); render(); toast('Your question is posted for the ' + FN() + '.'); openQuestions(); }
    catch (x) { af.querySelector('.err').textContent = x.message; }
  };
  const jf = $('#jwf', sheet);
  if (jf) jf.onsubmit = async e => { e.preventDefault(); try { adopt(await api.jurorWords(jf.text.value)); render(); toast('Your parting words are saved for the park walk.'); openQuestions(); } catch (x) { jf.querySelector('.err').textContent = x.message; } };
  sheet.querySelectorAll('.ansf').forEach(f => {
    f.onsubmit = async e => {
      e.preventDefault();
      try { adopt(await api.answer(f.dataset.q, f.text.value)); render(); toast('Your answer is posted.'); openQuestions(); }
      catch (x) { f.querySelector('.err').textContent = x.message; }
    };
  });
}

/* ---------- the vote: walk to the booth, write on the parchment, pick from the dropdown ---------- */
function startVote(change = false) {
  if (S.finalists.length < 2) { toast('The vote opens once the host seats at least two finalists.'); return; }
  goTo('booth', 2.2);
  ctl.onArrive = () => openVote(change);
  toast('You walk to the voting booth…');
}
const parchmentBg = (() => {
  let c = null;
  return (w, h) => {
    if (c && c.width === w) return c;
    c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    g.fillStyle = '#e6cf9c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${120 + Math.random() * 60},${90 + Math.random() * 40},40,${Math.random() * 0.08})`; g.fillRect(Math.random() * w, Math.random() * h, Math.random() * 40, 1); }
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = 20 + Math.random() * 90;
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(150,100,40,.10)'); gr.addColorStop(1, 'rgba(150,100,40,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.7);
    v.addColorStop(0, 'rgba(80,45,10,0)'); v.addColorStop(0.8, 'rgba(90,50,10,.35)'); v.addColorStop(1, 'rgba(50,25,5,.85)');
    g.fillStyle = v; g.fillRect(0, 0, w, h);
    return c;
  };
})();
const INKS = [['Charcoal', '#2a1d12'], ['Blood red', '#8e1b12'], ['Ochre', '#b0601c'], ['Indigo', '#25365f']];
function openVote(change = false) {
  let voted = false;
  const idolVote = S.me.voted && !change;
  openModal(`<h2>${change ? 'Change your vote' : idolVote ? 'Your idol vote' : 'Write your vote'}</h2>
    <p class="sub">Write the name on the parchment — and draw anything else you like. Then pick the same person in the dropdown: that's the official vote.</p>
    <div class="vote">
      <div class="pwrap"><canvas id="parch" width="900" height="560" aria-label="Parchment to draw your vote on"></canvas></div>
      <div class="side">
        <div class="tools">${INKS.map(([n, c], i) => `<button class="ink ${i ? '' : 'on'}" data-c="${c}" style="--c:${c}" aria-label="${n} ink"></button>`).join('')}</div>
        <div class="tools"><div class="seg"><button data-s="5" class="on">Fine</button><button data-s="11">Bold</button></div>
          <button class="btn ghost sm" id="undo">Undo</button><button class="btn ghost sm" id="clr">Clear</button></div>
        <label class="official">Official vote<select id="pick"><option value="">Choose a finalist…</option>${S.finalists.map(f => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('')}</select></label>
        <p class="note">You can change your vote until the host locks the vote. Votes stay sealed until the host reads them.</p>
        ${S.season.casesShown ? '<button class="btn ghost sm" id="rewatch" type="button">🎬 Need a refresher? Watch the cases again</button>' : ''}
        <p class="err" role="alert"></p>
        <button class="btn big" id="cast" disabled>Cast my vote</button>
      </div>
    </div>`, 'wide', () => { if (!voted && view === 'booth') goTo('jury'); });
  const cv = $('#parch', sheet), g = cv.getContext('2d');
  let ink = INKS[0][1], size = 5, strokes = [], cur = null;
  const drawStroke = (s, from) => {
    g.strokeStyle = s.c; g.fillStyle = s.c; g.lineWidth = s.w; g.lineCap = 'round'; g.lineJoin = 'round';
    const p = s.p;
    if (p.length === 1) { g.beginPath(); g.arc(p[0][0], p[0][1], s.w / 2, 0, 7); g.fill(); return; }
    const st = Math.max(from - 1, 0);
    g.beginPath(); g.moveTo(p[st][0], p[st][1]);
    for (let i = Math.max(from, 1); i < p.length; i++) {
      const mx = (p[i - 1][0] + p[i][0]) / 2, my = (p[i - 1][1] + p[i][1]) / 2;
      g.quadraticCurveTo(p[i - 1][0], p[i - 1][1], mx, my);
    }
    g.stroke();
  };
  const redraw = () => { g.drawImage(parchmentBg(cv.width, cv.height), 0, 0); for (const s of strokes) drawStroke(s, 0); };
  redraw();
  const pick = $('#pick', sheet), cast = $('#cast', sheet), err = sheet.querySelector('.err');
  const check = () => { cast.disabled = !pick.value || !strokes.length; err.textContent = !strokes.length && pick.value ? 'Write the name on the parchment first.' : ''; };
  const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); cur = { c: ink, w: size, p: [pt(e)] }; strokes.push(cur); drawStroke(cur, 0); check(); };
  cv.onpointermove = e => { if (!cur) return; cur.p.push(pt(e)); if (cur.p.length % 40 === 0) redraw(); else drawStroke(cur, cur.p.length - 2); };
  cv.onpointerup = cv.onpointercancel = () => { if (cur) { cur = null; redraw(); } };
  sheet.querySelectorAll('.ink').forEach(b => { b.onclick = () => { ink = b.dataset.c; sheet.querySelectorAll('.ink').forEach(x => x.classList.toggle('on', x === b)); }; });
  sheet.querySelectorAll('.seg button').forEach(b => { b.onclick = () => { size = +b.dataset.s; sheet.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === b)); }; });
  { const rw = sheet.querySelector('#rewatch'); if (rw) rw.onclick = () => { voted = true; closeModal(); playCases(); }; }
  $('#undo', sheet).onclick = () => { strokes.pop(); redraw(); check(); };
  $('#clr', sheet).onclick = () => { strokes = []; redraw(); check(); };
  pick.onchange = check;
  armed(cast, change ? 'Tap again to swap your vote' : 'Tap again to drop it in the urn', async () => {
    try {
      adopt(await api.vote(pick.value, cv.toDataURL('image/jpeg', 0.82), change));
      voted = true; closeModal(); render();
      if (change) toast('Your new parchment replaces the old one in the urn. You can still change it until the host locks the vote.'); else toast(idolVote ? 'Your second parchment slides into the urn. Nobody saw a thing.' : S.me.votesLeft > 0 ? 'In the urn. You still hold the idol — you can cast one more vote.' : 'You fold the parchment and drop it in the urn.');
      setTimeout(() => goTo('jury'), 700);
    } catch (e) { err.textContent = e.message; }
  });
}

/* ---------- the hidden idol scroll ---------- */
function openIdol(fresh) {
  const idol = S.me && S.me.idol; if (!idol) return;
  const others = [...S.jurors.map(p => ({ ...p, r: 'Jury' })), ...S.finalists.map(p => ({ ...p, r: '' + FN() + '' }))].filter(p => p.id !== S.me.id);
  openModal(`<div class="scrollbody">
    <p class="kicker">${fresh ? 'Tucked inside the tree mail…' : 'Your secret'}</p>
    <h2>Hidden Immunity Idol</h2>
    <p>${idol.active ? 'This idol gives <b>one extra vote</b> at this Final Tribal.' : 'The host has switched this idol off — right now it has no power.'}${idol.played ? ' You already played it.' : ''}</p>
    <p>Keep it secret. Keep it and cast your extra vote when you vote, or slip it to another player. Only the host can see who holds it.</p>
    ${S.me.role === 'finalist' && !idol.played ? '<p class="note">Finalists don\'t vote, so it\'s worth most in a juror\'s hands.</p>' : ''}
    ${idol.played ? '' : `<div class="give"><select id="giveTo" aria-label="Give the idol to"><option value="">Give it to…</option>${others.map(p => `<option value="${esc(p.id)}">${esc(p.name)} (${p.r})</option>`).join('')}</select><button class="btn ghost" id="giveBtn">Hand it over</button></div>`}
    <p class="err" role="alert"></p>
    <div class="navrow"><span></span><button class="btn" id="keepIt">${idol.played ? 'Close' : 'Keep it'}</button></div></div>`, 'scrollsheet');
  $('#keepIt', sheet).onclick = () => { closeModal(); if (fresh) toast('The idol is yours. Tell no one.'); };
  const gb = $('#giveBtn', sheet);
  if (gb) armed(gb, 'Tap again — you can\'t take it back', async () => {
    const to = $('#giveTo', sheet).value;
    if (!to) { sheet.querySelector('.err').textContent = 'Pick who gets it first.'; return; }
    const name = (others.find(p => p.id === to) || {}).name || 'them';
    if (await act(api.giveIdol(to), `You slipped the idol to ${name}.`)) closeModal();
  });
}

/* ---------- reading the votes ---------- */
async function fallbackParchment(name) {
  try { await document.fonts.load('700 90px Kalam'); } catch (e) { /* default font */ }
  const c = document.createElement('canvas'); c.width = 900; c.height = 560; const g = c.getContext('2d');
  g.drawImage(parchmentBg(900, 560), 0, 0);
  g.fillStyle = '#2a1d12'; g.font = '700 110px Kalam, cursive'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.translate(450, 280); g.rotate(-0.05); g.fillText(name, 0, 0); g.restore();
  return c.toDataURL('image/jpeg', 0.85);
}
function openFinaleIntro() {
  const R = S.results || [];
  if (!R.length || !S.finalists.length) return openReveal({ quick: true });
  const seen = seenResults() || !S.season.endedAt;
  openModal(`<div class="finintro"><div class="fi-em">🏺🔥</div><h2>The Final Tribal Council</h2>
    <p class="sub">Jim Post reads every scroll. Each finalist gets a send-off and a snuffed torch. One torch is left burning, and then, well, you will see.</p>
    <button class="btn gold big" id="finGo">${seen ? 'Watch the finale' : 'Start the finale'}</button>
    <label class="finrec">Graphics <select id="finGfx"><option value="0">Standard</option><option value="1">Cinematic: bloom, HDR, grade</option><option value="2">Ultra: + shadows, AO, depth of field, motion blur</option></select></label>
    ${canRecord() ? '<label class="finrec"><input type="checkbox" id="finRec"> 🎥 Record it so I can save the video to my phone (music and sound effects)</label>' : ''}
    ${seen ? '<button class="btn ghost" id="finQ">Quick reading instead</button><button class="btn ghost" id="finR">Skip to the results</button><button class="btn ghost" id="finC">Review all the cases</button><p class="note">You have seen the full finale for this vote, so you can skip any time.</p>' : '<p class="note">Takes about five minutes. Watch it all the way through once and the results unlock. After that you can skip, read the quick version and review the cases whenever you like.</p>'}</div>`);
  { const vt = $('#finVt', sheet); if (vt) vt.onclick = () => {
    const out = $('#finVs', sheet), ss = window.speechSynthesis;
    if (!ss) { out.textContent = 'This browser has no speech. The finale still plays without it.'; return; }
    const vs = ss.getVoices() || [], en = vs.filter(v => /^en/i.test(v.lang));
    out.textContent = `${vs.length} voices (${en.length} English). Listening…`; window.__voErr = ''; window.__voOk = 0;
    try { ss.cancel(); const u = new SpeechSynthesisUtterance('Welcome to the final tribal council. The tribe has spoken!'); const m = en.find(v => /daniel|aaron|fred|alex|david|male/i.test(v.name)) || en[0]; if (m) u.voice = m; u.lang = (m && m.lang) || 'en-US'; u.rate = 1.08; u.pitch = 0.85; u.volume = 1; u.onerror = e => { out.textContent = 'Speech was blocked: ' + (e.error || 'unknown') + '. Try opening the game in Safari or Chrome directly, not inside another app.'; }; u.onstart = () => { out.textContent = 'Playing with ' + (m ? m.name : 'the default voice') + '. If you hear nothing, check the ring/silent switch and volume.'; }; ss.speak(u); if (ss.paused) ss.resume(); }
    catch (e) { out.textContent = 'Speech failed: ' + e.message; }
    setTimeout(() => { if (!window.__voOk && !window.__voErr && out.textContent.endsWith('Listening…')) out.textContent += ' Nothing started. This browser may block speech here: try Safari or Chrome directly.'; }, 2500);
  }; }
  { const vo = $('#finVo', sheet); if (vo) { try { vo.checked = localStorage.getItem('ryo-vo') !== '0'; } catch (e) { /* default on */ } vo.onchange = () => { try { localStorage.setItem('ryo-vo', vo.checked ? '1' : '0'); } catch (e) { /* storage blocked */ } }; } }
  { const gs = $('#finGfx', sheet); if (gs) { gs.value = String(gfx); gs.onchange = () => { gfx = +gs.value; try { localStorage.setItem('ryo-gfx', String(gfx)); } catch (e) { /* storage blocked */ } }; } }
  $('#finGo', sheet).onclick = () => { const rec = !!($('#finRec', sheet) || {}).checked; closeModal(); playFinale({ record: rec }); };
  if (seen) {
    $('#finQ', sheet).onclick = () => { closeModal(); openReveal({ quick: true }); };
    $('#finR', sheet).onclick = () => { closeModal(); if (S.season.endedAt) openHighlights(); else openReveal({ quick: true }); };
    $('#finC', sheet).onclick = () => { closeModal(); if (S.finalists.length && S.season.casesShown) caseTour(); else openCases(); };
  }
}
const canRecord = () => !!(window.MediaRecorder && canvas.captureStream);
// Records the 3D picture plus the music while the finale plays, then offers it to the phone's share sheet (Save Video puts it in the camera roll).
// Paints the finale's text overlay (captions, ballot cards, credits, fades) onto a 2D canvas so it lands in the video too.
function paintOverlay(g, k, ox, oy) {
  const root = document.getElementById('fin'); if (!root) return;
  const col = c => { const m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] == null || isNaN(p[3]) ? 1 : p[3] }; };
  const rgba = (c, m = 1) => `rgba(${c.r},${c.g},${c.b},${c.a * m})`;
  const op = el => { let o = 1; for (let e = el; e && e !== document.body; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity); return o; };
  const els = [root, ...root.querySelectorAll('*')];
  for (const el of els) {
    if (el.id === 'fS' || el.id === 'fX' || el.classList.contains('fskip')) continue;
    const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const o = op(el); if (o < 0.01) continue;
    const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
    const x = (r.left - ox) * k, y = (r.top - oy) * k, w = r.width * k, h = r.height * k, rad = Math.min((parseFloat(cs.borderTopLeftRadius) || 0) * k, w / 2, h / 2);
    g.save(); g.globalAlpha = o; g.shadowColor = 'transparent';
    const bg = col(cs.backgroundColor), grad = /linear-gradient/.test(cs.backgroundImage) ? (cs.backgroundImage.match(/rgba?\([^)]+\)/g) || []).map(col) : [];
    if (bg && bg.a > 0 || grad.length > 1) {
      if (grad.length > 1) { const lg = g.createLinearGradient(0, y, 0, y + h); lg.addColorStop(0, rgba(grad[0])); lg.addColorStop(1, rgba(grad[grad.length - 1])); g.fillStyle = lg; } else g.fillStyle = rgba(bg);
      g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, rad) : g.rect(x, y, w, h); g.fill();
    }
    const bw = parseFloat(cs.borderTopWidth) || 0, bc = col(cs.borderTopColor);
    if (bw > 0 && bc && bc.a > 0 && cs.borderTopStyle === 'solid') { g.lineWidth = bw * k; g.strokeStyle = rgba(bc); g.beginPath(); g.roundRect ? g.roundRect(x + bw * k / 2, y + bw * k / 2, w - bw * k, h - bw * k, rad) : g.rect(x, y, w, h); g.stroke(); }
    if (el.tagName === 'IMG' && el.complete && el.naturalWidth) { const f = Math.min(w / el.naturalWidth, h / el.naturalHeight); try { g.drawImage(el, x + (w - el.naturalWidth * f) / 2, y + (h - el.naturalHeight * f) / 2, el.naturalWidth * f, el.naturalHeight * f); } catch (e) { /* tainted */ } }
    const tc = col(cs.color) || { r: 255, g: 255, b: 255, a: 1 }, fs = (parseFloat(cs.fontSize) || 14) * k;
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
      g.font = `${cs.fontStyle} ${cs.fontWeight} ${fs}px ${cs.fontFamily}`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = rgba(tc);
      if ('letterSpacing' in g) g.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : (parseFloat(cs.letterSpacing) * k) + 'px';
      const sh = /(rgba?\([^)]+\))\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px/.exec(cs.textShadow || '');
      if (sh) { g.shadowColor = sh[1]; g.shadowOffsetX = +sh[2] * k; g.shadowOffsetY = +sh[3] * k; g.shadowBlur = +sh[4] * k; }
      const re = /\S+/g; let m, rg = document.createRange(), t = n.nodeValue;
      while ((m = re.exec(t))) {
        rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length); const wr = rg.getBoundingClientRect(); if (!wr.width) continue;
        const word = cs.textTransform === 'uppercase' ? m[0].toUpperCase() : m[0];
        g.fillText(word, (wr.left - ox) * k, (wr.top + wr.height / 2 - oy) * k + fs * 0.04);
      }
    }
    g.restore();
  }
}
function startRecording() {
  try {
    const cr = canvas.getBoundingClientRect(), k = Math.min(1, 1280 / canvas.height, 720 / canvas.width * 1.0) || 1;
    const comp = document.createElement('canvas'); comp.width = Math.max(2, Math.round(canvas.width * k) & ~1); comp.height = Math.max(2, Math.round(canvas.height * k) & ~1);
    const g = comp.getContext('2d'), css = comp.width / cr.width;
    const vs = comp.captureStream(30), as = window.RYO.audioTap && window.RYO.audioTap();
    if (as) as.getAudioTracks().forEach(t => vs.addTrack(t));
    const mime = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m)) || '';
    const rec = new MediaRecorder(vs, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 2500000 }), chunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise(res => { rec.onstop = () => res(new Blob(chunks, { type: rec.mimeType || mime || 'video/webm' })); });
    // Grab each frame right after the game renders it (the drawing buffer is only valid then), then lay the text on top.
    const orig = renderer.render; let lastT = 0;
    renderer.render = function (...a) {
      orig.apply(this, a);
      if (renderer.getRenderTarget()) return;
      const now = performance.now(); if (now - lastT < 30) return; lastT = now;
      try { g.drawImage(canvas, 0, 0, comp.width, comp.height); paintOverlay(g, css, cr.left, cr.top); } catch (e) { /* skip frame */ }
    };
    rec.start(1000);
    return { stop: () => { renderer.render = orig; try { rec.state !== 'inactive' && rec.stop(); } catch (e) { /* ignore */ } return done; } };
  } catch (e) { return null; }
}
function openSaveVideo(blob, then) {
  const ext = /mp4/.test(blob.type) ? 'mp4' : 'webm', name = 'finale-' + (S.season.name || 'tribal').replace(/[^A-Za-z0-9]+/g, '-') + '.' + ext, file = new File([blob], name, { type: blob.type });
  const url = URL.createObjectURL(blob), mb = (blob.size / 1048576).toFixed(0);
  openModal(`<div class="finintro"><div class="fi-em">🎬</div><h2>Your finale video</h2><p class="sub">${mb} MB. Tap Save, then choose Save Video to put it in your camera roll.</p>
    <video src="${url}" controls playsinline style="width:100%;max-height:34vh;border-radius:12px;background:#000"></video>
    <button class="btn gold big" id="svGo">Save to my phone</button><a class="btn ghost" id="svDl" href="${url}" download="${name}">Download file instead</a><button class="btn ghost" id="svNext">Continue</button>
    <p class="note">It captures the 3D scene and the music. It records exactly what you see, cards and all.</p></div>`);
  $('#svGo', sheet).onclick = async () => { try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: S.season.name || 'Final Tribal' }); return; } } catch (e) { if (e && e.name === 'AbortError') return; } $('#svDl', sheet).click(); };
  $('#svNext', sheet).onclick = () => { closeModal(); then && then(); };
}
// host preview: runs the real finale on the live roster with invented votes, and touches nothing on the server or in the saved "seen" flag
function demoFinale(tie, o2 = {}) {
  const fins = S.finalists || [];
  if (fins.length < 2) { toast('Needs at least two finalists in the hot seats first.'); return; }
  let jur = (S.jurors || []).slice();
  const COLS = ['#e86a5a', '#5aa9e8', '#e8c45a', '#7ad07a', '#c07ae8', '#e89a5a', '#5ae8c4'];
  for (let i = 0; jur.length < 5; i++) jur.push({ id: 'demo_j' + i, name: 'Demo juror ' + (i + 1), color: COLS[i % COLS.length], look: null, words: '' });
  let R;
  let three = false;
  if (tie) {   // two (sometimes three) random finalists get exactly the same number of votes: every one of them wins
    three = fins.length >= 3 && jur.length >= 6 && (o2.three !== undefined ? !!o2.three : Math.random() < 0.5);
    const idx = fins.map((_, i) => i).sort(() => Math.random() - 0.5), tied = idx.slice(0, three ? 3 : 2).map(i => fins[i]), rest = fins.filter(f => !tied.includes(f)), k = Math.floor(jur.length / tied.length);
    const picks = []; tied.forEach(t => { for (let q = 0; q < k; q++) picks.push(t); }); while (picks.length < jur.length) picks.push(rest.length ? rest[picks.length % rest.length] : tied[0]);
    for (let i = picks.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [picks[i], picks[j]] = [picks[j], picks[i]]; }
    R = picks.map(f => ({ finalistId: f.id, finalistName: f.name, drawing: null }));
  } else {
  const favourite = Math.floor(Math.random() * fins.length), n = jur.length, win = Math.floor(n / 2) + 1;   // a different random winner every time, with a clear majority so there is no tie
  const others = fins.filter((_, i) => i !== favourite), picks = Array.from({ length: n }, (_, i) => i < win ? fins[favourite] : others[Math.floor(Math.random() * others.length)]);
  for (let i = picks.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [picks[i], picks[j]] = [picks[j], picks[i]]; }
  R = picks.map(f => ({ finalistId: f.id, finalistName: f.name, drawing: null }));
  }
  R.forEach((r, i) => { if (jur[i]) r.jurorId = jur[i].id; });
  toast(tie ? (three ? 'Demo three-way tie finale' : 'Demo tie finale') + '. Everyone tied wins. Nothing will be saved or changed.' : 'Demo finale. Nothing will be saved or changed.');
  finale.start({
    seed: S.season.id + '-demo' + Math.floor(Math.random() * 1e6), name: S.season.name, results: R, finalists: fins, jurors: jur, questions: S.questions || [], confessions: (S.season && S.season.confessions) || [], ended: false,
    onDone: (res, err) => { toast(res === 'error' ? 'Demo hit a problem' + (err ? ': ' + err : '') + '. Nothing was changed.' : res === 'skipped' ? 'Demo skipped. Nothing was changed.' : 'Demo finished. Everything is exactly as it was.'); }
  }, o2);
}
function playFinale(opts = {}) {
  const R = S.results || [], ended = !!S.season.endedAt;
  const must = ended && !seenResults() && !opts.from;
  const recorder = opts.record ? startRecording() : null;
  finale.start({
    seed: S.season.id, name: S.season.name, results: R, finalists: S.finalists, jurors: S.jurors, questions: S.questions || [], confessions: (S.season && S.season.confessions) || [], ended,
    onDone: async res => {
      if (ended && res !== 'skipped') { try { pref.set(seenKey(), '1'); } catch (e) { /* ignore */ } updateBanner(); }
      render();
      if (recorder && res !== 'skipped') { const blob = await recorder.stop(); if (blob && blob.size > 5000) { const after = () => { if (ended && seenResults()) setTimeout(openHighlights, 300); }; setTimeout(() => openSaveVideo(blob, after), 600); return; } } else if (recorder) recorder.stop();
      if (ended && seenResults()) { toast(res === 'skipped' ? 'Skipped. Here are the results.' : 'The jury has spoken.'); setTimeout(openHighlights, 700); }
      else toast('The jury has spoken.');
    }
  }, { ...opts, noSkip: must });
}
if (/findebug/.test(location.hash)) { window.__demo = demoFinale; window.__cases = playCases; window.__dbg = { S: () => S, goTo, render, lights: () => ({ stage: stageCall.visible, booth: boothCall.visible, meter: urnMeter.sp.visible }), shrine: () => ({ setShrine, startShrine, shrine, shrineWinner }) }; window.__demoTie = (speed, from, three) => demoFinale(true, { speed: speed || 1, from, three }); window.__finPlay = (from, speed, record) => playFinale({ from, speed, record }); window.__finDbg = () => finale.debug(); window.__recStart = () => { window.__r = startRecording(); return !!window.__r; }; window.__recStop = async () => { const b = await window.__r.stop(); const u = new Uint8Array(await b.arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return [b.type, btoa(t)]; }; window.__quick = () => openReveal({ quick: true }); }
function openReveal(opts = {}) {
  if (!opts.quick && !REDUCED) return openFinaleIntro();
  const R = S.results || [], already = seenResults(), ended = !!S.season.endedAt;
  const colorOf = id => (S.finalists.find(f => f.id === id) || {}).color || '#999';
  const names = [...new Map([...S.finalists.map(f => [f.id, f.name]), ...R.map(r => [r.finalistId, r.finalistName])]).entries()];
  const sfx = n => { try { if (window.RYO) window.RYO.sfx(n); } catch (e) { /* ignore */ } };
  openModal(`<div class="rv2"><h2>Tribal Council</h2><div class="host" id="rvH"></div><div class="stage" id="rvS"></div><div class="torches" id="rvF"></div><div class="name" id="rvN"></div><div class="count" id="rvC"></div><div id="rvT"></div><div class="ctl" id="rvB"></div></div>`, 'wide');
  const g = id => sheet.querySelector('#' + id), alive = () => !!g('rvH');
  let wake = null, skipAll = false, fast = false;
  const wait = ms => new Promise(res => { const t = setTimeout(res, fast || skipAll ? Math.min(ms, 250) : ms); wake = () => { clearTimeout(t); res(); }; });
  const say = t => { const h = g('rvH'); if (h) h.textContent = t; };
  const btns = html => { const b = g('rvB'); if (!b) return; b.innerHTML = html; };
  const tallyHtml = c => { const mx = Math.max(1, ...Object.values(c)); return `<div class="tally">${names.map(([id, n]) => `<div class="trow" style="--c:${esc(colorOf(id))}"><span>${esc(n)}</span><span class="meter"><i style="width:${(c[id] || 0) / mx * 100}%"></i></span><b>${c[id] || 0}</b></div>`).join('')}</div>`; };
  const countsTo = k => { const c = {}; R.slice(0, k + 1).forEach(r => { c[r.finalistId] = (c[r.finalistId] || 0) + 1; }); return c; };
  const confetti = () => {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const root = sheet.querySelector('.rv2'); if (!root) return; const cv = document.createElement('canvas'); cv.className = 'conf'; cv.width = innerWidth; cv.height = innerHeight; root.appendChild(cv); const x = cv.getContext('2d');
    const P = Array.from({ length: 160 }, () => ({ x: Math.random() * cv.width, y: -Math.random() * cv.height * .6, vx: (Math.random() - .5) * 3, vy: 2 + Math.random() * 4, r: 4 + Math.random() * 6, c: ['#ffd966', '#ff4fa3', '#4ff3ff', '#f3a712', '#fff', '#c86bfa'][(Math.random() * 6) | 0], a: Math.random() * 6 }));
    let t = 0; const f = () => { if (!cv.isConnected || t++ > 360) return cv.remove(); x.clearRect(0, 0, cv.width, cv.height); P.forEach(p => { p.x += p.vx; p.y += p.vy; p.a += .15; x.fillStyle = p.c; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); x.restore(); }); requestAnimationFrame(f); }; f();
  };
  const torchesHtml = () => names.map(([id, n]) => `<div class="torch" data-id="${esc(id)}" style="--c:${esc(colorOf(id))}"><div class="fl"><i></i><i></i></div><div class="sm"><b></b><b></b><b></b></div><div class="stk"></div><span>${esc(n)}</span></div>`).join('');
  const snuff = id => { const t = g('rvF') && g('rvF').querySelector(`.torch[data-id="${CSS.escape(String(id))}"]`); if (t) t.classList.add('out'); };
  const showEnd = async (c) => {
    const top = Math.max(0, ...Object.values(c)), leaders = names.filter(([id]) => c[id] === top && top > 0).map(([, n]) => n);
    const win = leaders.length === 1;
    g('rvS').innerHTML = '<div class="jar">🏺</div>'; g('rvN').innerHTML = ''; g('rvC').textContent = ''; g('rvT').innerHTML = tallyHtml(c); g('rvF').innerHTML = torchesHtml(); btns('');
    const dw = ms => wait(skipAll ? Math.min(ms, 400) : ms);
    say(top ? 'The jury has spoken.' : 'No votes were cast.'); sfx('boom'); await dw(1500); if (!alive()) return;
    if (top) {
      say(win ? 'It is time for me to snuff the torches of the rest of the finalists.' : 'The tribe has spoken, but not clearly.');
      await dw(1600); if (!alive()) return;
      const out = names.filter(([id]) => (c[id] || 0) < top).sort((x, y) => (c[x[0]] || 0) - (c[y[0]] || 0));
      for (const [id, n] of out) { if (!alive()) return; say(`${n}, the tribe has spoken.`); sfx('whoosh'); snuff(id); setTimeout(() => sfx('hurt'), 250); await dw(2000); }
      if (!alive()) return;
    }
    g('rvS').innerHTML = win ? '<div class="crown">👑</div>' : '<div class="jar">🏺</div>';
    g('rvN').innerHTML = win ? `<span class="winner">${esc(leaders[0])}</span>` : '';
    say(win ? `${leaders[0]}, you are the Sole Survivor!` : leaders.length > 1 ? `We have a tie between ${leaders.join(' and ')}. The host will break it.` : 'No votes were cast.');
    g('rvC').textContent = win ? 'Sole Survivor' : '';
    if (win) { sfx('win'); confetti(); setTimeout(() => sfx('good'), 900); }
    btns(`<button class="btn gold" id="rvDone">${ended ? 'See the results' : 'Close'}</button><button class="btn ghost" id="again">Watch again</button>`);
    g("rvDone").onclick = () => { if (ended) { try { pref.set(seenKey(), '1'); } catch (e) { /* ignore */ } updateBanner(); } closeModal(); render(); if (ended) { toast('The jury has spoken. Look at the banner.'); setTimeout(openHighlights, 900); } };
    g('again').onclick = () => { openReveal(); };
  };
  const intro = () => {
    g('rvS').innerHTML = '<div class="jar">🏺</div>'; g('rvN').textContent = ''; g('rvT').innerHTML = ''; g('rvF').innerHTML = torchesHtml();
    g('rvC').textContent = R.length ? `${R.length} parchment${R.length === 1 ? '' : 's'} in the urn` : '';
    say(!R.length ? 'No votes were cast.' : already ? 'You have heard these votes before, but the urn never gets old.' : 'The votes have been cast. I will read them one at a time. Once the last is read, the decision is final.');
    if (!R.length) return btns('<button class="btn ghost" id="cl">Close</button>'), g('cl').onclick = () => closeModal();
    btns(`<button class="btn big gold" id="go">I'll read the votes</button>${already ? '<button class="btn ghost" id="sk">Skip to the result</button>' : ''}`);
    g('go').onclick = run; const sk = g('sk'); if (sk) sk.onclick = () => showEnd(countsTo(R.length - 1));
  };
  async function run() {
    btns('<button class="btn ghost" id="nx">Next ▶</button><button class="btn ghost" id="fs">Speed up ⏩</button><button class="btn ghost" id="sa">Skip to result</button>');
    g('nx').onclick = () => wake && wake(); g('fs').onclick = () => { fast = !fast; g('fs').classList.toggle('gold', fast); if (wake) wake(); }; g('sa').onclick = () => { skipAll = true; if (wake) wake(); };
    const clinched = new Set(); let lastLeader = null;
    for (let k = 0; k < R.length; k++) {
      if (!alive()) return; if (skipAll) break;
      const r = R[k], last = k === R.length - 1, c = countsTo(k), mine = c[r.finalistId], remaining = R.length - 1 - k;
      const img = r.drawing || await fallbackParchment(r.finalistName); if (!alive()) return;
      // 1. reach into the urn
      g('rvN').textContent = ''; g('rvC').textContent = `Vote ${k + 1} of ${R.length}`;
      g('rvS').innerHTML = '<div class="jar shake">🏺</div>'; say(k === 0 ? 'First vote.' : last ? 'The final vote.' : ['Next vote.', 'Okay…', 'Here we go.', 'Another one.'][k % 4]); sfx('whoosh'); await wait(1100); if (!alive() || skipAll) { if (skipAll) break; return; }
      // 2. the folded parchment rises
      g('rvS').innerHTML = `<div class="par"><div class="b">📜</div><div class="f"><img alt="" src="${img}"></div></div>`; sfx('blip');
      say(last ? 'The final vote. This decides it all…' : k === 0 ? 'I’ll read it aloud.' : 'Let’s see…'); await wait(last ? 2800 : 1200); if (!alive() || skipAll) { if (skipAll) break; return; }
      if (last) { sfx('boom'); await wait(900); if (!alive()) return; }
      // 3. flip and read the name
      const par = g('rvS').querySelector('.par'); if (par) par.classList.add('flip'); sfx('magic'); await wait(900); if (!alive() || skipAll) { if (skipAll) break; return; }
      if (par) { par.classList.remove('flip'); par.classList.add('flipped'); }
      const nm = g('rvN'); nm.style.color = colorOf(r.finalistId); nm.textContent = r.finalistName; sfx('hit');
      const vals = Object.values(c), top = Math.max(...vals), leaders = names.filter(([id]) => c[id] === top).map(([, n]) => n), second = Math.max(0, ...names.filter(([id]) => id !== r.finalistId).map(([id]) => c[id] || 0));
      let line = mine === 1 ? `One vote ${r.finalistName}.` : `That’s ${mine} votes for ${r.finalistName}.`;
      if (leaders.length > 1 && k > 0) line += ' We are tied.'; else if (leaders[0] === r.finalistName && lastLeader && lastLeader !== r.finalistName) line += ` ${r.finalistName} takes the lead.`;
      if (leaders.length === 1) lastLeader = leaders[0];
      if (!last && mine > second + remaining && !clinched.has(r.finalistId)) { clinched.add(r.finalistId); line += ' That is a majority, but I will read the rest.'; }
      say(line); g('rvT').innerHTML = tallyHtml(c);
      await wait(last ? 2400 : 2300); if (!alive()) return;
    }
    if (!alive()) return; showEnd(countsTo(R.length - 1));
  }
  intro();
}

/* ---------- host controls: code, seating, end + email ---------- */
/* ---------- how the vote works, who is voting, and talking to the host ---------- */
function openHowVote() {
  const se = S.season; if (!se) return toast('Join or watch a vote first.');
  const n = S.seats, me = S.me, humans = S.jurors.filter(j => !j.bot), done = humans.filter(j => j.voted).length;
  const now = se.endedAt ? 'This vote has ended. The result is final.' : S.revealed ? 'The votes are being read out now.' : se.stage === 'writing' && !S.votingOpen ? 'Writing stage. Finalists are writing their cases and jurors are sending questions. Nobody can read them until the host unlocks them.' : se.stage === 'cases' && !S.votingOpen ? 'The cases are unlocked. Read them and the questions and answers now. Voting opens soon.' : S.votingOpen ? 'Voting is open right now: jurors can cast or change their vote.' : 'Voting is locked right now: nobody can cast or change a vote until the host reopens it.';
  const you = !me ? 'You are watching as a guest, so you can follow along but not vote.' : me.isHost && !me.role ? 'You are the host. You run the vote but you do not vote, unless you also take a seat on the jury.'
    : me.role === 'jury' ? (me.voted ? 'You are on the jury and your vote is in.' + (me.canChange ? ' You can still change it until the host locks voting.' : '') : 'You are on the jury, so you get one vote.')
    : me.role === 'finalist' ? `You are one of the Final ${n}. You make your case and answer questions, but you do not vote.` : 'You are watching. You can read everything but you do not vote.';
  openModal(`<h2>How voting works</h2><p class="sub">In plain English. ${esc(se.name)}</p>
    <div class="how now"><b>Right now</b><p>${esc(now)}</p><p>${esc(you)}</p>${humans.length ? `<p>${done} of ${humans.length} jurors have voted so far.</p>` : ''}</div>
    <h3>The vote that decides the winner</h3>
    <ol class="how">
      <li><b>Who sits where.</b> The host puts ${n} players in the Final ${n} hot seats. Everyone else who joined with the code sits on the jury.</li>
      <li><b>Who votes.</b> Only jurors vote, and each gets <b>one vote for one finalist</b>. Finalists, people just watching, and the AI test players do not vote.</li>
      <li><b>How you vote.</b> Go to the voting booth, pick a finalist in the <b>Official vote</b> dropdown, and tap Cast my vote. <b>That dropdown is the vote. Nothing else counts.</b></li>
      <li><b>Changing your mind.</b> You can change your vote any time until the host locks voting. Everyone can see <i>who has voted</i>, but nobody sees <i>who they voted for</i>.</li>
      <li><b>Reading the votes.</b> When the host reveals the votes, they are read out one at a time in a random order, so you cannot guess who voted for whom.</li>
      <li><b>Who wins.</b> The finalist with the most votes wins. If two or more finalists tie for the most, the result is announced as a tie. The host can reset the votes and run it again if you want a decider.</li>
    </ol>
    <h3>A twist that can change the count</h3>
    ${se.idolOn ? '<p class="how">A <b>hidden idol</b> is buried somewhere in the camp. Whoever digs it up can keep it or pass it to someone else. A juror who holds it gets <b>one extra vote</b>, cast after their first one from the same voting booth. The host can switch the idol off, and when it is off, idol votes do not count.</p>' : '<p class="how">The host has switched the hidden idol off for this vote, so every juror has exactly one vote.</p>'}
    <h3>Just for fun (never changes who wins)</h3>
    <ul class="how fun">
      <li><b>The parchment.</b> What you write or draw on it is for show. Only the dropdown choice is counted.</li>
      <li><b>The cases.</b> What each finalist writes to persuade the jury. It can sway minds, but it is not a vote.</li>
      <li><b>Jury questions.</b> Jurors ask the finalists questions and the finalists answer.</li>
      <li><b>Alliances and the confessional.</b> Private chats and talking to the camera.</li>
      <li><b>The camp itself.</b> Emotes, torches, the moon, the weather, drawings in the sand, and the tribe banner.</li>
      <li><b>The fire challenge and leaderboards.</b> Bragging rights only.</li>
    </ul>
    <div class="hlinks"><button class="btn sm" id="hvP">Who's voting</button>${me && me.role && !me.isHost ? '<button class="btn ghost sm" id="hvT">Message the host</button>' : ''}</div>`, 'wide');
  $('#hvP', sheet).onclick = openPeople; const t = $('#hvT', sheet); if (t) t.onclick = openHostTalk;
}
function openPeople() {
  const se = S.season; if (!se) return toast('Join or watch a vote first.');
  const P = S.people || [], me = S.me, n = S.seats, humans = P.filter(p => p.role === 'jury' && !p.bot), done = humans.filter(p => p.voted).length;
  const chip = (t, c = '') => `<i class="pchip ${c}">${t}</i>`;
  const row = p => `<div class="prow"><span class="pname"><b>${esc(p.name)}</b>${p.username ? `<small>sign-in name: @${esc(p.username)}</small>` : ''}</span><span class="chips">${p.bot ? chip('AI player') : ''}${p.isHost ? chip('host') : ''}${me && p.id === me.id ? chip('you', 'me') : ''}${p.role === 'jury' && !p.bot ? (p.voted ? chip('voted', 'ok') : chip('not voted yet')) : ''}</span></div>`;
  const grp = (title, role) => { const L = P.filter(p => p.role === role).sort((a, b) => a.name.localeCompare(b.name)); return `<p class="lbl">${title} (${L.length})</p><div class="people">${L.map(row).join('') || '<p class="note">Nobody here yet.</p>'}</div>`; };
  const h = S.host;
  openModal(`<h2>Who's voting</h2><p class="sub">${esc(se.name)}. ${humans.length ? `${done} of ${humans.length} jurors have voted.` : 'No jurors have joined yet.'}</p>
    ${h ? `<p class="lbl">Host</p><div class="people"><div class="prow"><span class="pname"><b>${esc(h.name)}</b>${h.username ? `<small>sign-in name: @${esc(h.username)}</small>` : ''}</span><span class="chips">${chip('host')}</span></div></div>` : ''}
    ${grp('Final ' + n + ' (these are voted on)', 'finalist')}${grp('The jury (these people vote)', 'jury')}${grp('Watching (no vote)', 'spectator')}
    <p class="note">The bold name is the name on their avatar.${me ? ' The sign-in name is what they typed when they signed up.' : ' Log in to also see each player\'s sign-in name.'} You can see who has voted, never who they voted for.</p>
    <div class="hlinks"><button class="btn ghost sm" id="plCp">Copy this list</button><button class="btn ghost sm" id="plHow">How voting works</button>${me && me.role && !me.isHost ? '<button class="btn ghost sm" id="plT">Message the host</button>' : ''}</div>`, 'wide');
  $('#plCp', sheet).onclick = async () => { const txt = P.map(p => `${p.name}${p.username ? ' (@' + p.username + ')' : ''}: ${p.role === 'finalist' ? 'Final ' + n : p.role === 'jury' ? 'jury' : 'watching'}${p.isHost ? ', host' : ''}${p.bot ? ', AI' : ''}`).join('\n'); try { await navigator.clipboard.writeText(txt); toast('List copied.'); } catch (e) { toast('Copy failed.'); } };
  $('#plHow', sheet).onclick = openHowVote; const t = $('#plT', sheet); if (t) t.onclick = openHostTalk;
}
function openHostTalk() {
  const se = S.season, me = S.me; if (!se || !me) return toast('Join a vote first.');
  if (me.isHost) {
    const L = [...(S.notes || [])].sort((a, b) => (a.reply ? 1 : 0) - (b.reply ? 1 : 0) || b.at - a.at);
    openModal(`<h2>Messages from your players</h2><p class="sub">Only you see these. Reply and they see your answer. To tell everybody something at once, use the tribe banner.</p>
      ${L.length ? L.map(n => `<div class="note-card ${n.reply ? '' : 'new'}"><p class="nfrom"><b>${esc(n.name)}</b> <small>@${esc(n.username)} · ${esc(fmtDate(n.at))}</small></p><p>${esc(n.text)}</p>${n.reply ? `<p class="nrep"><b>Your reply:</b> ${esc(n.reply)}</p>` : ''}<form data-n="${esc(n.id)}"><textarea rows="2" maxlength="600" placeholder="${n.reply ? 'Edit your reply' : 'Write a reply'}"></textarea><button class="btn sm">${n.reply ? 'Update reply' : 'Send reply'}</button></form></div>`).join('') : '<p class="note">No messages yet. When a player writes to you, it shows up here and on the Host controls button.</p>'}`, 'wide');
    sheet.querySelectorAll('form[data-n]').forEach(f => { f.onsubmit = async e => { e.preventDefault(); const t = f.querySelector('textarea').value; if (await act(api.replyNote(f.dataset.n, t), 'Reply sent.')) openHostTalk(); }; });
    return;
  }
  const mine = [...(S.myNotes || [])].sort((a, b) => b.at - a.at), ended = !!se.endedAt;
  openModal(`<h2>Message the host</h2><p class="sub">${S.host ? `Write to ${esc(S.host.name)}` : 'Write to the host'}. Only the host sees your message, and they answer here.</p>
    ${ended ? '<p class="note">This season is over, so new messages are closed.</p>' : `<form id="hnf"><label>Your message<textarea name="t" rows="3" maxlength="500" placeholder="A question about the rules, a problem with your seat, a heads up…"></textarea></label><button class="btn">Send to the host</button></form>`}
    ${mine.length ? '<h3>Your messages</h3>' + mine.map(n => `<div class="note-card"><p class="nfrom"><small>${esc(fmtDate(n.at))}</small></p><p>${esc(n.text)}</p>${n.reply ? `<p class="nrep"><b>Host:</b> ${esc(n.reply)}</p>` : '<p class="note">Waiting for the host to answer.</p>'}</div>`).join('') : ''}
    <div class="hlinks"><button class="btn ghost sm" id="htP">Who's voting</button><button class="btn ghost sm" id="htH">How voting works</button></div>`, 'wide');
  const f = $('#hnf', sheet); if (f) f.onsubmit = async e => { e.preventDefault(); if (await act(api.note(new FormData(f).get('t')), 'Sent to the host.')) openHostTalk(); };
  $('#htP', sheet).onclick = openPeople; $('#htH', sheet).onclick = openHowVote;
}

/* ---------- the stages of a vote, with ready-to-send text messages ---------- */
const SITE = () => (api.demo ? 'https://runyourownfinaltribal.onrender.com' : location.origin);
function phaseMsgs(s) {
  const n = S.seats, site = SITE(), left = (s.pending || []).length, hv = !!(S.me && S.me.isHost);
  const NOTE = { step: hv ? "I'll text you at each step." : 'The host will tell us when each phase opens.', unlock: hv ? "I'll message you when the cases open." : 'The host will announce when the cases open.', unlock2: hv ? "I'll message you when voting opens." : 'The host will announce when voting opens.', close: hv ? 'until I close it' : 'until the host closes it', before: hv ? 'before I close it' : 'before voting closes', hid: hv ? 'Everything stays hidden until I unlock it, so take your time and make it good.' : 'Everything stays hidden until the host unlocks it, so take your time and make it good.' };
  return {
    invite: `🔥 You're invited to ${s.name}, our Survivor-style final vote!\n\n1. Go to ${site} and make a free account (or log in).\n2. ${s.code ? 'Join with the code ' + s.code + '.' : 'Ask the host for the join code.'}\n\nHow it works, in four phases:\n1) Writing: the finalists write their case (links to slides or videos work) plus parting and victory words, and the jury sends questions and parting words.\n2) Cases open: everyone reads the cases, questions and answers.\n3) Voting: jurors cast their vote on their own time.\n4) Results: we all watch the full finale together, just like the show.\n\n${NOTE.step}`,
    writing: `🔥 ${s.name}: the Final ${n} are set!\n\nJurors: go to ${site}, log in, enter your question for the finalists and leave a few parting words for the final walk through the park.\nFinalists: go to ${site} and write your case for why you should win. You can paste links to Google Slides, Drive or YouTube. Also write your parting words (if you are voted out) and your victory words (if you win).\n\n${NOTE.hid} ${NOTE.unlock}`,
    cases: `📜 The cases are open! Go to ${site}, log in, and tap the urn, the booth or a finalist to read the cases one at a time, with their links, plus the jury questions and answers. Read them on your own time. ${NOTE.unlock2}`,
    voting: `🗳️ Voting is open for ${s.name}! Go to ${site}, log in, walk to the booth, write on your parchment and pick who you think should win. You can change your vote ${NOTE.close}.`,
    nudge: `⏰ Friendly reminder: ${left ? left + (left === 1 ? ' juror has' : ' jurors have') + ' not voted yet' : 'voting is still open'} for ${s.name}. Go to ${site}, log in and cast your vote ${NOTE.before}.`,
    results: `🏆 Voting is closed and the results are in! Go to ${site}, log in, then tap the urn at Tribal Council and watch the full finale: every scroll, every snuffed torch, and a surprise or two. You need to watch it all the way through once to unlock the results, after that you can skip. Who is the Sole Survivor? 🔥`
  };
}
function phaseHtml(s, ended) {
  const st = s.stage, M = phaseMsgs(s), order = ['writing', 'cases', 'voting', 'results'];
  const names = { writing: ['1', 'Writing', 'Finalists write cases and jurors send questions. Nobody can read them yet.'], cases: ['2', 'Cases unlocked', 'Everyone can read the cases, questions and answers. Voting is still closed.'], voting: ['3', 'Voting open', 'Jurors cast and change votes. Cases stay readable.'], results: ['4', 'Results', 'Close the vote. Everyone watches the full finale once, then can skip and see the results.'] };
  const p = s.prog || {};
  const msgBtns = k => `<div class="acts"><button class="btn ghost sm" data-copy="${k}">Copy message</button><button class="btn ghost sm" data-card="${k}">Picture card</button>${navigator.share ? `<button class="btn ghost sm" data-share="${k}">Share…</button>` : ''}</div>`;
  return `<div class="phases"><div class="ph"><div class="phh"><span class="pn">✉</span><span><b>Invite everyone</b><br><small>Send this first: the link, the join code and the four phases.</small></span></div><div class="phs">${msgBtns('invite')}</div></div>${order.map(k => {
    const cur = k === st || (k === 'results' && ended), done = order.indexOf(k) < order.indexOf(st) || (ended && k !== 'results');
    const act = k === 'results' ? (ended ? '' : '<button class="btn sm" id="end">Close vote &amp; show results</button>') : (cur || ended || S.revealed ? '' : `<button class="btn sm ${order.indexOf(k) === order.indexOf(st) + 1 ? 'gold' : 'ghost'}" data-st="${k}">${k === 'writing' ? 'Go back here' : k === 'cases' ? 'Unlock the cases' : 'Open voting'}</button>`);
    const info = k === 'writing' ? `${p.cases || 0} of ${p.finalists || 0} cases written · ${p.questions || 0} question${p.questions === 1 ? '' : 's'} · ${p.answers || 0} answer${p.answers === 1 ? '' : 's'}` : k === 'voting' ? `${S.jurors.filter(j => !j.bot && j.voted).length} of ${S.jurors.filter(j => !j.bot).length} jurors have voted` : '';
    return `<div class="ph ${cur ? 'cur' : ''} ${done ? 'done' : ''}"><div class="phh"><span class="pn">${done ? '✓' : names[k][0]}</span><span><b>${names[k][1]}</b>${cur ? ' <em>now</em>' : ''}<br><small>${names[k][2]}${info ? '<br>' + esc(info) : ''}</small></span></div><div class="phs">${act}${msgBtns(k)}</div>${k === 'voting' ? `<div class="phs sub"><span class="note">Not everyone voted yet?</span>${msgBtns('nudge')}</div>` : ''}</div>`;
  }).join('')}${ended ? '' : `<div class="hrow"><span>${S.votingOpen ? 'Voting is open' : 'Voting is closed'}<br><small>Quick lock: pause voting without leaving the stage.</small></span><button class="btn sm ghost" id="hv">${S.votingOpen ? 'Pause voting' : 'Resume voting'}</button></div>`}</div>`;
}
function wirePhases(root, s, again) {
  const M = phaseMsgs(s);
  const copy = async k => { try { await navigator.clipboard.writeText(M[k]); toast('Message copied. Paste it into your group chat.'); } catch (e) { const ta = document.createElement('textarea'); ta.value = M[k]; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast('Message copied.'); } catch (x) { toast('Copy failed. Long-press the text instead.'); } ta.remove(); } };
  root.querySelectorAll('[data-copy]').forEach(b => { b.onclick = () => copy(b.dataset.copy); });
  root.querySelectorAll('[data-share]').forEach(b => { b.onclick = async () => { try { await navigator.share({ text: M[b.dataset.share] }); } catch (e) { /* cancelled */ } }; });
  root.querySelectorAll('[data-card]').forEach(b => { b.onclick = () => openMsgCard(s, b.dataset.card, again); });
  root.querySelectorAll('[data-st]').forEach(b => { b.onclick = async () => { const to = b.dataset.st; if (await act(api.host('stage', { to }), to === 'cases' ? 'The cases are unlocked. Copy the message to tell everyone.' : to === 'voting' ? 'Voting is open. Copy the message to tell everyone.' : 'Back to the writing stage.')) again(); }; });
  const hv = root.querySelector('#hv'); if (hv) hv.onclick = async () => { if (await act(api.host('voting', { open: !S.votingOpen }), S.votingOpen ? 'Voting paused.' : 'Voting is open.')) again(); };
}
/* a long text message drawn as one clean picture card: screenshot it or share it, then paste the link underneath */
function openMsgCard(s, k, back) {
  const site = SITE(), txt = phaseMsgs(s)[k].split(site).join('the link below 👇').split('\n');
  const W = 1080, pad = 70, fs = 40, lh = 58, font = w => `${w} ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  const c = document.createElement('canvas'), g = c.getContext('2d'); g.font = font(400);
  const lines = []; for (const para of txt) { if (!para.trim()) { lines.push(''); continue; } let cur = ''; for (const w of para.split(' ')) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > W - pad * 2 - 20 && cur) { lines.push(cur); cur = w; } else cur = t; } lines.push(cur); }
  const CTA = { invite: ['JOIN NOW', s.code ? 'Tap the link below, then enter code ' + s.code : 'Tap the link below and join the vote'], writing: ['WRITE YOURS NOW', 'Tap the link below and log in'], cases: ['READ THE CASES', 'Tap the link below and log in'], voting: ['VOTE NOW', 'Tap the link below and cast your vote'], nudge: ['VOTE BEFORE IT CLOSES', 'Tap the link below and log in'], results: ['WATCH THE FINALE', 'Tap the link below and log in'] }[k] || ['OPEN THE GAME', 'Tap the link below'];
  const head = 210, foot = 250, H = Math.max(900, head + lines.length * lh + foot + 40);
  c.width = W; c.height = H; const x = c.getContext('2d');
  const bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#3a1c0c'); bg.addColorStop(1, '#14090a'); x.fillStyle = bg; x.fillRect(0, 0, W, H);
  x.fillStyle = '#fff6e2'; x.beginPath(); x.roundRect(36, 36, W - 72, H - 72, 36); x.fill();
  x.fillStyle = '#c4541a'; x.beginPath(); x.roundRect(36, 36, W - 72, 150, [36, 36, 0, 0]); x.fill();
  x.fillStyle = '#fff'; x.font = '700 50px system-ui, sans-serif'; x.textAlign = 'left'; x.fillText('🔥 ' + (s.name || 'Final Tribal').slice(0, 30), pad, 125);
  x.fillStyle = '#2b1a10'; x.font = font(400); lines.forEach((t, i) => x.fillText(t, pad + 6, head + 36 + i * lh));
  const by = H - 36 - 210; x.fillStyle = '#c4541a'; x.beginPath(); x.roundRect(pad - 10, by, W - pad * 2 + 20, 170, 28); x.fill();
  x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = '800 62px system-ui, sans-serif'; x.fillText('👉 ' + CTA[0], W / 2, by + 78); x.fillStyle = '#ffe9b8'; x.font = '600 36px system-ui, sans-serif'; x.fillText(CTA[1] + ' ⬇️', W / 2, by + 132); x.textAlign = 'left';
  const url = c.toDataURL('image/png');
  openModal(`<h2>Picture card</h2><p class="sub">Screenshot this card (or tap Share / save), post it, then paste the link right under it.</p><div style="text-align:center"><img src="${url}" alt="Message card" style="max-width:100%;max-height:62vh;width:auto;border-radius:12px"></div><div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn gold" id="mcShare" type="button">Share / save</button><button class="btn ghost" id="mcLink" type="button">Copy link</button><button class="btn ghost" id="mcBack" type="button">Back</button></div>`, 'wide');
  $('#mcBack', sheet).onclick = () => { closeModal(); if (back) back(); };
  $('#mcLink', sheet).onclick = async () => { try { await navigator.clipboard.writeText(site); toast('Link copied. Paste it under the picture.'); } catch (e) { toast('Copy failed. The link is ' + site); } };
  $('#mcShare', sheet).onclick = () => c.toBlob(async blob => {
    try { const file = new File([blob], 'final-tribal-message.png', { type: 'image/png' }); if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    const l = document.createElement('a'); l.href = url; l.download = 'final-tribal-message.png'; document.body.appendChild(l); l.click(); l.remove(); toast('If nothing saved, long-press the picture.');
  }, 'image/png');
}
function openAnnounce() {
  if (!S.me || !S.season) return toast('Join a vote first.');
  const s = S.season, hostv = !!S.me.isHost, M = phaseMsgs(s), st = s.endedAt || S.revealed ? 'results' : S.votingOpen ? 'voting' : s.stage;
  const steps = [['writing', '1', 'Writing', 'Finalists write their cases. Jurors send a question and parting words.'], ['cases', '2', 'Cases open', 'Everyone reads the cases, questions and answers.'], ['voting', '3', 'Voting', 'Jurors cast their votes in their own time.'], ['results', '4', 'Results', 'We all watch the full finale together.']];
  const idx = steps.findIndex(x => x[0] === st);
  const items = [['invite', '✉ Invite people', 'The link, the join code and the four phases.', 'writing'], ['writing', 'Phase 1 · Writing', 'Tell finalists and jurors what to write.', 'writing'], ['cases', 'Phase 2 · Cases open', 'Tell everyone the cases are ready to read.', 'cases'], ['voting', 'Phase 3 · Voting open', 'Get jurors in to vote.', 'voting'], ['nudge', 'Reminder to vote', 'A nudge while voting is open.', 'voting'], ['results', 'Phase 4 · Results', 'Invite everyone to watch the finale.', 'results']];
  openModal(`<h2>Share &amp; phases</h2><p class="sub">Anyone in the vote can send these. Each one can be copied, shared, or turned into a picture card with a big call to action. ${hostv ? 'Only you and your co-hosts can move the vote to the next phase (Host controls).' : 'Only the host moves the vote to the next phase.'}</p>
    <div class="steps4">${steps.map(([k, n, t, d], i) => `<div class="st4 ${i === idx ? 'cur' : i < idx ? 'done' : ''}"><span class="pn">${i < idx ? '✓' : n}</span><b>${t}</b>${i === idx ? ' <em>now</em>' : ''}<small>${d}</small></div>`).join('')}</div>
    ${items.map(([k, t, d, ph]) => `<div class="ph ${ph === st && k !== 'invite' ? 'cur' : ''}"><div class="phh"><span><b>${t}</b>${ph === st && k !== 'invite' ? ' <em>now</em>' : ''}<br><small>${d}</small></span></div><div class="phs"><button class="btn ghost sm" data-card="${k}">Picture card</button><button class="btn ghost sm" data-copy="${k}">Copy text</button>${navigator.share ? `<button class="btn ghost sm" data-share="${k}">Share…</button>` : ''}</div></div>`).join('')}
    ${hostv ? '' : '<p class="note">Want something changed? Use Message the host.</p>'}`, 'wide');
  wirePhases(sheet, s, openAnnounce);
}
let hostTab = 'run';
function openHost() {
  if (!S.me || !S.me.isHost || !S.season) return;
  const s = S.season, ended = !!s.endedAt, mem = S.members || [];
  const F = mem.filter(m => m.role === 'finalist'), J = mem.filter(m => m.role === 'jury'), lockSeats = ended || S.revealed;
  const W = mem.filter(m => m.role === 'spectator');
  const row = (m, moves) => `<div class="mrow"><span>${esc(m.name)} <small>@${esc(m.username)}${m.voted ? ' · voted' : ''}${m.coHost ? ' · co-host' : ''}</small></span><span class="acts">${moves}${s.isOwner && !/^ai_/.test(m.username) ? `<button class="btn ghost sm" data-cohost="${esc(m.id)}" data-on="${m.coHost ? 0 : 1}">${m.coHost ? 'Remove co-host' : 'Make co-host'}</button>` : ''}${lockSeats ? '' : `<button class="btn ghost sm" data-clear="${esc(m.id)}">Remove</button>`}</span></div>`;
  openModal(`<h2>Host controls</h2><p class="sub">${esc(s.name)} · only you see this panel.</p>
    <div class="hlinks"><button class="btn ghost sm" data-hl="explain">How voting works</button><button class="btn ghost sm" data-hl="people">Who's here</button><button class="btn sm ${S.notesOpen ? 'gold' : 'ghost'}" data-hl="talk">Messages${S.notesOpen ? ` (${S.notesOpen} new)` : ''}</button></div>
    <div class="htabs" role="tablist">${[['run', 'Run the vote'], ['people', 'People &amp; seats'], ['set', 'Settings']].map(([k, t]) => `<button class="btn sm ${hostTab === k ? '' : 'ghost'}" data-tab="${k}" role="tab">${t}</button>`).join('')}</div>
    <div class="htab" data-t="run" ${hostTab === 'run' ? '' : 'hidden'}>
    ${!lockSeats && mem.some(m => /^ai_/.test(m.username)) ? '<div class="hrow botwarn"><span><b>AI test players are in this vote</b><br><small>Turn them off before the real vote so only your people are in the hot seats.</small></span><button class="btn sm gold" id="botOff">Turn off AI players</button></div>' : ''}
    <h3>The vote</h3>
    ${phaseHtml(s, ended)}
    <div class="hrow ${S.jurors.filter(j => !j.bot).length && S.jurors.filter(j => !j.bot).every(j => j.voted) ? 'allin' : ''}"><span><b>${S.jurors.filter(j => !j.bot && j.voted).length} of ${S.jurors.filter(j => !j.bot).length}</b> jurors have voted${S.jurors.filter(j => !j.bot).length && S.jurors.filter(j => !j.bot).every(j => j.voted) ? ' — <b>every vote is in!</b>' : ''}<br><small>${(s.pending || []).length ? 'Still waiting on: ' + esc(s.pending.join(', ')) : 'Nobody left to wait for.'}</small></span></div>
    <div class="hrow"><span>${S.revealed ? 'Votes revealed' : 'Votes sealed in the urn'}</span>${ended ? '' : `<button class="btn sm ${S.revealed ? 'ghost' : 'gold'}" id="hr">${S.revealed ? 'Hide the results' : 'Reveal without ending'}</button>`}</div>
    <div class="hrow end" ${ended ? '' : 'style="display:none"'}><span>${ended ? `<b>Vote ended</b> ${esc(fmtDate(s.endedAt))}<br><small>${esc(s.emailNote || '')}</small>` : '<b>Finalize the vote</b><br><small>Locks everything, reveals the votes, hangs the winner on the banner at Tribal Council and emails the results.</small>'}</span>
      ${ended ? `<span class="acts">${api.demo && api.lastEmail ? '<button class="btn ghost sm" id="seeMail">See the email</button>' : ''}<button class="btn ghost sm" id="rs">Resend results email</button></span>` : '<button class="btn" id="end0">Finalize</button>'}</div>
    </div>
    <div class="htab" data-t="people" ${hostTab === 'people' ? '' : 'hidden'}>
    <div class="codebox"><span>Join code</span><b>${esc(s.code)}</b><button class="btn ghost sm" id="cp">Copy</button><button class="btn ghost sm" id="nc">New code</button></div>
    <p class="note">Share the code with your league. Anyone who joins lands on the jury. To share the controls, tap <b>Make co-host</b> next to a player below.</p>
    <h3>Seating</h3>
    ${lockSeats ? '' : `<div class="hrow"><span>Final size<br><small>How many players sit in the hot seats.</small></span><span class="acts"><select id="fsz">${[2, 3, 4].map(n => `<option value="${n}" ${n === S.seats ? 'selected' : ''}>Final ${n}</option>`).join('')}</select></span></div>`}
    <p class="lbl">Final ${S.seats} (${F.length} of ${S.seats})</p>
    <div class="members">${F.map(m => row(m, lockSeats ? '' : `<button class="btn ghost sm" data-seat="${esc(m.id)}" data-role="jury">Move to jury</button>`)).join('') || '<p class="note">No one in the hot seats yet — move jurors up below.</p>'}</div>
    <p class="lbl">Jury (${J.length})</p>
    <div class="members">${J.map(m => row(m, lockSeats || F.length >= S.seats || m.voted ? '' : `<button class="btn sm" data-seat="${esc(m.id)}" data-role="finalist">Move to ${FN()}</button>`)).join('') || '<p class="note">No jurors yet.</p>'}</div>
    ${W.length ? `<p class="lbl">Watching (${W.length})</p><div class="members">${W.map(m => row(m, lockSeats ? '' : `<button class="btn sm" data-seat="${esc(m.id)}" data-role="jury">Move to jury</button>`)).join('')}</div>` : ''}
    <p class="note">Only people who joined with this vote's code can be seated. Share the code <b>${esc(s.code || '')}</b> and they'll show up here.</p>
    </div>
    <div class="htab" data-t="set" ${hostTab === 'set' ? '' : 'hidden'}>
    ${S.me.isAdmin ? '<p style="margin:-6px 0 12px"><button class="btn ghost sm" id="allv">All votes · start a new one</button></p>' : ''}
    <div class="codebox rnbox"><span>Name</span><input id="rnm" maxlength="60" value="${esc(s.name)}" aria-label="Tribal name"><button class="btn ghost sm" id="rnb">Rename</button></div>
    ${lockSeats ? '' : `<h3>AI test players</h3><div class="hrow"><span>Boston Rob AI, Sandra AI, Rupert AI, Parvati AI, plus four AI jurors<br><small>Stand-in castaways for rehearsing alone, off unless you press Add. Four sit in the hot seats and four join the jury; one juror always asks a sample question, and the others leave confessionals and parting words. They never vote and they answer jury questions automatically.</small></span><span class="acts"><button class="btn sm" id="botAdd">Add</button>${mem.some(m => /^ai_/.test(m.username)) ? '<button class="btn ghost sm" id="botDel">Remove</button>' : ''}</span></div>`}
    <h3>Demo the finale</h3>
    <div class="hrow"><span>Watch the finale with your live data, any time<br><small>Plays on this device only, using your real finalists, jurors, cases, questions and confessions. Votes are made up for the demo. It changes nothing: no results, no vote state, no "seen" flag.</small></span><button class="btn gold sm" id="finDemo">🎬 Play demo</button></div>
    <div class="hrow"><span>Demo a tie (everyone tied wins)<br><small>Same rules: this device only, nothing saved. Two or three finalists get equal votes, and every one of them wins: all shoot the moon, all get a Statue of Liberty, all cash a check.</small></span><button class="btn gold sm" id="finDemoTie">🤝 Play tie demo</button></div>
    <div class="hrow"><span>Step totals for the montage<br><small>Type each player's total steps. The cases stage opens with a quick montage of everyone's steps, with their name and number.</small></span><button class="btn gold sm" id="stepTotals">👟 Enter steps</button></div>
    <div class="hrow"><span>Reset my lights<br><small>Marks the cases as not watched on this device, so the stage and booth lights come back for you. Handy for testing.</small></span><button class="btn gold sm" id="resetLights">💡 Reset my lights</button></div>
    <div class="hrow"><span>Preview the cases stage<br><small>Plays the cases and the jury's questions and answers right now, even while they are sealed or voting is closed. This device only, nothing saved.</small></span><button class="btn gold sm" id="finDemoCases">🎬 Play cases</button></div>
    <h3>Closing scene</h3>
    <div class="hrow"><span><b>${s.showVoters ? 'On' : 'Off'}</b> · Show who voted for whom<br><small>After the finale, each juror holds up their parchment and says who they voted for. Votes are secret until you switch this on.</small></span><span class="acts"><button class="btn ghost sm" id="svT">${s.showVoters ? 'Keep secret' : 'Show voters'}</button></span></div>
    <h3>Weather</h3>
    <div class="hrow"><span>Weather at Tribal Council<br><small>Everyone in the vote sees it.</small></span><span class="acts"><select id="wx">${[['clear', '☀️ Clear'], ['rain', '🌧 Rain'], ['storm', '⛈ Storm'], ['fog', '🌫 Fog']].map(([k, n]) => `<option value="${k}" ${(S.season.weather || 'clear') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></span></div>
    <h3>Hidden idol</h3>
    <div class="hrow"><span><b>${s.idol && s.idol.active ? 'On' : 'Off'}</b> · ${s.idol && s.idol.holder ? `held by <b>${esc(s.idol.holder)}</b>${s.idol.foundBy && s.idol.foundBy !== s.idol.holder ? ` (found by ${esc(s.idol.foundBy)})` : ''}${s.idol.played ? ' · extra vote cast' : ''}` : s.idol && s.idol.foundBy ? 'found' : 'still hidden outside the circle'}<br><small>Whoever holds it gets one extra vote. Switching it off cancels that vote, even after it's been cast.</small></span>
      <span class="acts"><button class="btn ghost sm" id="idolT">${s.idol && s.idol.active ? 'Switch off' : 'Switch on'}</button>${s.idol && s.idol.foundBy ? '<button class="btn ghost sm" id="idolR">Re-hide it</button>' : ''}</span></div>
<h3>Danger zone</h3>
    <div class="hrow"><span>Start the vote over<br><small>Erases every vote${ended ? ' and reopens the season' : ''}.</small></span><button class="btn sm danger" id="hx">Reset all votes</button></div>
    </div>`, 'wide');
  sheet.querySelectorAll('[data-hl]').forEach(b => { b.onclick = () => ACTIONS[b.dataset.hl](); });
  sheet.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => { hostTab = b.dataset.tab; sheet.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('ghost', x !== b)); sheet.querySelectorAll('.htab').forEach(t => { t.hidden = t.dataset.t !== hostTab; }); }; });
  const again = () => openHost();
  { const rl = $('#resetLights', sheet); if (rl) rl.onclick = () => { try { pref.set('ryo-cases-seen-' + S.season.id, ''); pref.set('ryo-booth-tapped-' + S.season.id, ''); } catch (e) { /* ignore */ } closeModal(); paintStageTag(); render(); toast('Lights reset. The cases stage is lit up again for you.'); }; }
  const bo = $('#botOff', sheet); if (bo) armed(bo, 'Tap again to remove them', async () => { if (await act(api.host('bots', { on: false }), 'The AI players are gone.')) again(); });
  { const fd = $('#finDemo', sheet); if (fd) fd.onclick = () => { closeModal(); demoFinale(); }; const ft = $('#finDemoTie', sheet); if (ft) ft.onclick = () => { closeModal(); demoFinale(true); }; const sT = $('#stepTotals', sheet); if (sT) sT.onclick = () => openStepTotals(); const fc = $('#finDemoCases', sheet); if (fc) fc.onclick = () => { closeModal(); playCases(true); }; }
  const ba = $('#botAdd', sheet); if (ba) ba.onclick = async () => { if (await act(api.host('bots', { on: true }), 'The AI test players take their seats.')) again(); };
  const bd = $('#botDel', sheet); if (bd) bd.onclick = async () => { if (await act(api.host('bots', { on: false }), 'The AI test players head home.')) again(); };
  const wx = $('#wx', sheet); if (wx) wx.onchange = async () => { if (await act(api.host('weather', { kind: wx.value }), 'The weather is changing…')) { applyTod(); again(); } };
  const fsz = $('#fsz', sheet); if (fsz) fsz.onchange = async () => { if (await act(api.host('seats', { n: +fsz.value }), `Final ${fsz.value} it is.`)) again(); else again(); };
  const rnb = $('#rnb', sheet), rnm = $('#rnm', sheet);
  const doRename = async () => { const nm = rnm.value.trim().replace(/\s+/g, ' '); if (nm === s.name) return toast('That is already the name.'); if (await act(api.host('rename', { name: nm }), 'Renamed to ' + nm + '.')) again(); };
  rnb.onclick = doRename; rnm.onkeydown = e => { if (e.key === 'Enter') doRename(); };
  const allv = $('#allv', sheet); if (allv) allv.onclick = openSeasons;
  $('#cp', sheet).onclick = async () => { try { await navigator.clipboard.writeText(s.code); toast('Join code copied.'); } catch (e) { toast('Copy failed — the code is ' + s.code); } };
  armed($('#nc', sheet), 'Tap again — the old code stops working', async () => { if (await act(api.host('new-code'), 'New join code made.')) again(); });
  sheet.querySelectorAll('[data-seat]').forEach(b => { b.onclick = async () => { if (await act(api.host('seat', { userId: b.dataset.seat, role: b.dataset.role }), b.dataset.role === 'finalist' ? 'Moved into the ' + FN() + '.' : 'Moved to the jury.')) again(); }; });
  sheet.querySelectorAll('[data-cohost]').forEach(b => { b.onclick = async () => { const on = b.dataset.on === '1'; if (await act(api.host('cohost', { userId: b.dataset.cohost, on }), on ? 'They are now a co-host. They get the same controls as you.' : 'Co-host removed.')) again(); }; });
  sheet.querySelectorAll('[data-clear]').forEach(b => armed(b, 'Tap again to remove', async () => { if (await act(api.host('clear-seat', { userId: b.dataset.clear }), 'Removed from this vote.')) again(); }));
  { const sv = $('#svT', sheet); if (sv) sv.onclick = async () => { const on = !s.showVoters; if (await act(api.host('showvoters', { on }), on ? 'Jurors will show who they voted for at the very end.' : 'Votes stay secret.')) again(); }; }
  $('#idolT', sheet).onclick = async () => { const on = !(s.idol && s.idol.active); if (await act(api.host('idol', { on }), on ? 'The idol is live again.' : 'The idol is switched off.')) again(); };
  const ir = $('#idolR', sheet); if (ir) armed(ir, 'Tap again — erases any idol vote', async () => { if (await act(api.host('idol-rehide'), 'The idol is hidden again.')) again(); });
  wirePhases(sheet, s, again);
  const hr = $('#hr', sheet); if (hr) hr.onclick = async () => { const on = !S.revealed; if (await act(api.host('reveal', { on }), on ? 'The votes are ready to read.' : 'Results hidden.')) { if (on) openReveal(); else again(); } };
  const en = $('#end', sheet); if (en) armed(en, (s.pending || []).length ? `${s.pending.length} haven't voted — tap again to finalize anyway` : 'Tap again — this finalizes the vote for good', async () => { en.textContent = 'Ending and emailing…'; if (await act(api.host('end'), 'The vote is over.')) { toast(S.season.emailNote || 'The vote is over.'); again(); } });
  const rs = $('#rs', sheet); if (rs) armed(rs, 'Tap again to email everyone', async () => { if (await act(api.host('email'))) { toast(S.season.emailNote); again(); } });
  const sm = $('#seeMail', sheet); if (sm) sm.onclick = () => {
    const m = api.lastEmail;
    openModal(`<h2>The results email</h2><p class="sub">To ${m.recipients.length ? m.recipients.map(r => esc(r.name)).join(', ') : 'every member'}</p><p class="lbl">Subject: ${esc(m.subject)}</p><pre class="mail">${esc('Hi there,\n\n' + m.text)}</pre><div class="navrow"><button class="btn ghost" id="bk">Back</button></div>`, 'wide');
    $('#bk', sheet).onclick = again;
  };
  armed($('#hx', sheet), 'Tap again — this erases every vote', async () => { if (await act(api.host('reset-votes'), 'All votes erased.')) again(); });
}



/* ============ main menu + step tracker ============ */
const STEPS_ON = false;   // the Apple Health step tracker stays off
const HUB_ON = true;      // the landing page: Survivor vote or the Step Simulator
const FN = () => 'Final ' + ((typeof S !== 'undefined' && S && S.seats) || 4);
let hubOpen = HUB_ON, stepsOpen = false, stepsData = null;
const kit = createKit(); window.RYO = kit;
const hub = document.createElement('div'); hub.id = 'hub';
hub.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><symbol id="i-tribal" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-5 .3 1.5 1 2 2 2-.5-3 0-6 1-8z"/></symbol><symbol id="i-sim" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6"/></symbol><symbol id="i-ops" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5h14v9l-7 6-7-6zM5 9l7 4 7-4M9 5V3M15 5V3"/></symbol><symbol id="i-shave" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17L17 5l2 2L7 19zM4 20l3-1-2-2zM11 11l2 2"/></symbol><symbol id="i-clip" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM8.5 7.5L21 18M8.5 16.5L21 6"/></symbol><symbol id="i-romeo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20C4 10 10 4 20 4c0 10-6 16-16 16zM9 15l6-6M11 10l3 3M8 13l3 3"/></symbol><symbol id="i-zone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12c0-1.5 2-1.5 2 0s-3 3-4 0 1-5 4-5 6 4 5 7-4 7-8 6-7-5-6-9"/></symbol><symbol id="i-range" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></symbol><symbol id="i-bag" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 7a4 4 0 0 1 8 0M6 7h12l1 13H5zM9 12h6"/></symbol><symbol id="i-words" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="7" height="7" rx="2"/><rect x="14" y="4" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><path d="M14 17.5h7M17.5 14v7"/></symbol><symbol id="i-chess" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6M12 3v3M8 21h8M9 21c0-4 1-5 1-8-2-1-3-3-3-5a5 5 0 0 1 10 0c0 2-1 4-3 5 0 3 1 4 1 8"/></symbol><symbol id="i-polish" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 3v4M17 5h4"/></symbol><symbol id="i-rush" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="1.6"/><circle cx="12" cy="17" r="1.6"/><circle cx="16" cy="15" r="1.6"/><circle cx="12" cy="13" r="1.6"/><path d="M5 9h5v-4M14 9h5M9.5 5l.5 2M19 9v-3"/></symbol></defs></svg><div class="hubin"><p class="kick">Welcome</p><h1>Pick your game</h1>
  <button class="hubcard" data-go="tribal"><span class="em" aria-hidden="true"><svg width="28" height="28"><use href="#i-tribal"/></svg></span><b>Run Your Own Final Tribal</b><small>Host a vote, sit on the jury, read the cases and cast your parchment at the fire.</small></button>
  <h2 class="hubcat">Other games</h2><div class="hubgrid">
  <button class="hubcard" data-go="ops"><span class="em" aria-hidden="true"><svg width="28" height="28"><use href="#i-ops"/></svg></span><b>Pocket Ops</b><small>Five-on-five online shooter. One life a round, lobby chat and voice, bots when nobody is around, and far too many pockets.</small></button>
  <button class="hubcard" data-go="sim"><span class="em" aria-hidden="true"><svg width="28" height="28"><use href="#i-sim"/></svg></span><b>Step Simulator</b><small>Didn't get your steps in? Walk your character around the house. The more you step, the more it goes from a dump to a mansion.</small></button>
  <button class="hubcard" data-go="shave"><span class="em" aria-hidden="true"><svg width="28" height="28"><use href="#i-shave"/></svg></span><b>Back Shave Sweeper</b><small>Shave a hairy back, flag the hidden pimples, and don't nick one. Minesweeper, but itchier.</small></button>
  <button class="hubcard" data-go="clip"><span class="em" aria-hidden="true"><svg width="28" height="28"><use href="#i-clip"/></svg></span><b>Toenail Clipper</b><small>Snip the overhang, spare the toe, and keep the clippings off the sleeping dog. Raw x86-64 assembly, running as a real binary.</small></button>
  <button class="hubcard" data-go="romeo"><span class="em" aria-hidden="true"><svg width="28" height="28"><use href="#i-romeo"/></svg></span><b>Romeo's Game Day</b><small>Romeo goes to the football game alone. Walk the stadium: beer, flirting, tossing a football on the field, and 40 other things.</small></button>
  <button class="hubcard" data-go="zone"><span class="em" aria-hidden="true"><svg width="28" height="28"><use href="#i-zone"/></svg></span><b>Booth Nine</b><small>A black-and-white strange episode. 3:07 a.m., a diner that shouldn't be open, and a twist. Five endings.</small></button>
  <button class="hubcard" data-go="range"><span class="em" aria-hidden="true"><svg width="28" height="28"><use href="#i-range"/></svg></span><b>Midway Marksman</b><small>A first-person 3D carnival shooting booth. Aim the crosshair, fire the cork gun, chain combos, dodge the red NO-GO, win prizes for the shelf. Poppy runs the booth.</small></button>
  <button class="hubcard" data-go="bag"><span class="em" aria-hidden="true"><svg width="28" height="28"><use href="#i-bag"/></svg></span><b>Bag Crawler</b><small>A push-your-luck dungeon dive. Every move is a blind pull from your bag, and wounds, fatigue and loot all clog it. Get deep, rob the boss, get out.</small></button>
  <button class="hubcard" data-go="chess"><span class="em" aria-hidden="true"><svg width="28" height="28"><use href="#i-chess"/></svg></span><b>Chess Coach</b><small>Play a game and learn as you go. Every suggestion comes with the reasons and the follow-up moves, your moves get graded, and you can take mistakes back. No separate training mode.</small></button>
  <button class="hubcard" data-go="words"><span class="em" aria-hidden="true"><svg width="28" height="28"><use href="#i-words"/></svg></span><b>Word Hunt</b><small>A calm anagram game. Shuffle a few letters and find every word hiding in them. No timer, soft music, a quiet background.</small></button>
  <button class="hubcard" data-go="rush"><span class="em" aria-hidden="true"><svg width="28" height="28"><use href="#i-rush"/></svg></span><b>Tribe Rush</b><small>An endless three-lane shooter with bosses, storms and power-ups. Grow your tribe through the gates, gun down rivals, earn pearls and upgrade your camp. Saved to your login.</small></button>
  <button class="hubcard" data-go="polish"><span class="em" aria-hidden="true"><svg width="28" height="28"><use href="#i-polish"/></svg></span><b>Closet Polish</b><small>Not a game: a photo fixer for Poshmark sellers. Upload a pic, brighten and clean it up on your device, and download a listing-ready photo.</small></button></div><h2 class="hubcat">Showcase</h2><div class="hubgrid"><button class="hubcard" data-demo="anb"><span class="em" aria-hidden="true" style="font-size:26px">🏗️</span><b>A&amp;N General Contracting</b><small>A demo website for a fictional remodeling company: animated hero, filterable projects with before/after sliders and a full project cost calculator. Opens in its own page.</small></button></div><footer class="hubfoot"><a href="/about">About</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></footer></div>`;
if (HUB_ON) document.body.appendChild(hub);
requestAnimationFrame(() => { const bt = document.getElementById('boot'); if (bt) { bt.style.opacity = '0'; setTimeout(() => bt.remove(), 450); } });
const stepsPg = document.createElement('div'); stepsPg.id = 'stepsPg'; stepsPg.hidden = true; document.body.appendChild(stepsPg);
const menuBtn = document.createElement('button'); menuBtn.id = 'menuBtn'; menuBtn.type = 'button'; menuBtn.textContent = '☰ Menu'; menuBtn.hidden = true; if (HUB_ON) document.body.appendChild(menuBtn);
const chatRoom = (r, l) => { try { window.RYO_CHAT && window.RYO_CHAT.setRoom(r, l); } catch (e) { /* chat not ready */ } };
function showHub() { if (!HUB_ON) return; chatRoom('hub', 'Lobby'); sim.stop(); shaveGame.stop(); clipGame.stop(); romeoGame.stop(); zoneGame.stop(); bagGame.stop(); rangeGame.stop(); rushGame.stop(); polishGame.stop(); chessGame.stop(); wordsGame.stop(); opsGame.stop(); kit.detach(); hubOpen = true; stepsOpen = false; stepsPg.hidden = true; hub.classList.remove('gone'); menuBtn.hidden = true; }
const tribalRoom = () => (S && S.season && S.season.id ? 'tribal:' + S.season.id + (S.season.round ? '-r' + S.season.round : '') : 'tribal');
function enterTribal() { setTimeout(() => { if (S && S.season && S.season.endedAt && !seenResults()) toast('🔥 The votes are in! Tap the glowing urn (or the sign in the sand) to start the finale.'); }, 3500); chatRoom(tribalRoom(), 'Tribal'); kit.attach(document.body, { top: 96, right: 8, music: 'tribal' }); hubOpen = false; stepsOpen = false; stepsPg.hidden = true; hub.classList.add('gone'); menuBtn.hidden = false; setTimeout(startFly, 150); }
function enterSteps() { chatRoom('steps', 'Steps'); hubOpen = false; stepsOpen = true; hub.classList.add('gone'); stepsPg.hidden = false; menuBtn.hidden = true; renderSteps(); }
const sim = createSim({
  THREE, makeAvatar, toast, getMe: () => (S && S.me) || null,
  loadRemote: async () => { try { return (await api.simGet()).mine || 0; } catch (e) { return 0; } },
  saveRemote: n => { api.simSave(n).catch(() => {}); },
  showBoard: () => openSimBoard(), onExit: () => showHub(),
});
const shaveGame = createShave({ toast, onExit: () => showHub() });
const clipGame = createAsmClip({ onExit: () => showHub() });
function enterClip() { chatRoom('clip', 'Toenail'); stepsOpen = false; stepsPg.hidden = true; hub.classList.add('gone'); menuBtn.hidden = true; clipGame.open(); kit.attach(document.getElementById('asmclip')); }
const romeoGame = createRomeo({ onExit: () => showHub() });
if (location.hash.includes('rmdebug')) window.__rm = romeoGame;
const zoneGame = createZone({ onExit: () => showHub() });
if (location.hash.includes('zndebug')) window.__zn = zoneGame;
const bagGame = createBag({ onExit: () => showHub() });
const rangeGame = createRange({ onExit: () => showHub(), getMe: () => (typeof S !== 'undefined' && S && S.me) || null, demo: () => api.demo });
if (location.hash.includes('rgdebug')) window.__rg = rangeGame;
function enterRange() { chatRoom('range', 'Midway Marksman'); stepsOpen = false; stepsPg.hidden = true; hub.classList.add('gone'); menuBtn.hidden = true; rangeGame.open(); kit.attach(document.getElementById('rangec'), { top: 8, right: 8, music: 'fair' }); }
const polishGame = createPolish({ onExit: () => showHub() });
const rushGame = createRush({ onExit: () => showHub() });
function enterRush() { chatRoom('rush', 'Tribe Rush'); stepsOpen = false; stepsPg.hidden = true; hub.classList.add('gone'); menuBtn.hidden = true; rushGame.open(); kit.attach(document.getElementById('rushc'), { top: 8, right: 8 }); }
const chessGame = createChess({ onExit: () => showHub() });
const opsGame = createOps({ onExit: () => showHub(), online: !!document.querySelector('script[src="app.js"]'), getName: () => (S && S.me && S.me.displayName) || '' });
if (location.hash.includes('opdebug')) window.__op = opsGame;
function enterOps(code) { chatRoom('ops', 'Pocket Ops'); stepsOpen = false; stepsPg.hidden = true; hub.classList.add('gone'); menuBtn.hidden = true; opsGame.open(typeof code === 'string' ? code : ''); kit.attach(document.getElementById('ops'), { top: 8, right: 186 }); }
if (location.hash.includes('chdebug')) window.__ch = chessGame;
const wordsGame = createWords({ onExit: () => showHub(), getMe: () => (typeof S !== 'undefined' && S && S.me) || null, demo: () => api.demo });
function enterWords() { chatRoom('words', 'Word Hunt'); stepsOpen = false; stepsPg.hidden = true; hub.classList.add('gone'); menuBtn.hidden = true; wordsGame.open(); kit.attach(document.getElementById('wordsc'), { top: 8, right: 8, music: 'calm' }); }
function enterChess() { chatRoom('chess', 'Chess'); stepsOpen = false; stepsPg.hidden = true; hub.classList.add('gone'); menuBtn.hidden = true; chessGame.open(); kit.attach(document.getElementById('chessc'), { top: 8, right: 8 }); }
if (location.hash.includes('pldebug')) window.__pl = polishGame;
function enterPolish() { chatRoom('polish', 'Closet Polish'); stepsOpen = false; stepsPg.hidden = true; hub.classList.add('gone'); menuBtn.hidden = true; polishGame.open(); kit.attach(document.getElementById('polishc')); }
if (location.hash.includes('bcdebug')) window.__bc = bagGame;
function enterBag() { chatRoom('bag', 'Bag Crawler'); stepsOpen = false; stepsPg.hidden = true; hub.classList.add('gone'); menuBtn.hidden = true; bagGame.open(); kit.attach(document.getElementById('bagc')); }
function enterZone() { chatRoom('zone', 'Booth Nine'); stepsOpen = false; stepsPg.hidden = true; hub.classList.add('gone'); menuBtn.hidden = true; zoneGame.open(); kit.attach(document.getElementById('zone')); }
function enterRomeo() { chatRoom('romeo', 'Romeo'); stepsOpen = false; stepsPg.hidden = true; hub.classList.add('gone'); menuBtn.hidden = true; romeoGame.open(); kit.attach(document.getElementById('romeo')); }
function enterShave() { chatRoom('shave', 'Back Shave'); stepsOpen = false; stepsPg.hidden = true; hub.classList.add('gone'); menuBtn.hidden = true; shaveGame.open(); kit.attach(document.getElementById('shave'), { bottom: 12 }); }
function enterSim() { chatRoom('sim', 'Step Sim'); stepsOpen = false; stepsPg.hidden = true; hub.classList.add('gone'); menuBtn.hidden = true; sim.open(); kit.attach(document.getElementById('sim'), { top: 54, left: 8 }); }
async function openSimBoard() {
  let r; try { r = await api.simGet(); } catch (x) { return toast(x.message); }
  const tier = n => [[45000, 'Billionaire Palace'], [30000, 'Mansion'], [22000, 'Luxury Estate'], [15000, 'Dream Home'], [10000, 'Nice House'], [6000, 'Cozy Home'], [3000, 'Starter Home'], [1500, 'Fixer-Upper'], [0, 'Dump']].find(t => n >= t[0])[1];
  openModal(`<h2>🏆 Step Simulator</h2><p class="sub">Whose imaginary house is the nicest?</p>${r.board.length ? `<ol class="lb">${r.board.map((x, i) => `<li class="${x.me ? 'me' : ''}"><span>${i + 1}. ${esc(x.name)}${x.me ? ' (you)' : ''} <small>${esc(tier(x.steps))}</small></span><b>${Number(x.steps).toLocaleString()}</b></li>`).join('')}</ol>` : '<p class="note">Nobody has walked yet.</p>'}
    ${S && S.me ? '' : '<p class="note">Log in from the Survivor side to save your steps and appear here.</p>'}`);
}
hub.addEventListener('click', e => { const d = e.target.closest('[data-demo]'); if (d && d.dataset.demo === 'anb') openAnb(); });
function openAnb() {
  if (window.__ANB_HTML) { const o = document.createElement('div'); o.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#000;display:flex;flex-direction:column'; o.innerHTML = '<button style="all:unset;cursor:pointer;background:#0f1b2d;color:#fff;padding:12px 16px;font:700 14px system-ui">← Back to the games</button><iframe style="flex:1;border:0;width:100%" title="A&N General Contracting demo"></iframe>'; o.querySelector('iframe').srcdoc = window.__ANB_HTML; o.querySelector('button').onclick = () => o.remove(); document.body.appendChild(o); }
  else location.href = '/anbuilders/';
}
hub.onclick = e => { const b = e.target.closest('[data-go]'); if (b) (b.dataset.go === 'ops' ? enterOps : b.dataset.go === 'range' ? enterRange : b.dataset.go === 'words' ? enterWords : b.dataset.go === 'chess' ? enterChess : b.dataset.go === 'polish' ? enterPolish : b.dataset.go === 'rush' ? enterRush : b.dataset.go === 'bag' ? enterBag : b.dataset.go === 'zone' ? enterZone : b.dataset.go === 'romeo' ? enterRomeo : b.dataset.go === 'clip' ? enterClip : b.dataset.go === 'shave' ? enterShave : b.dataset.go === 'sim' ? enterSim : b.dataset.go === 'steps' ? enterSteps : enterTribal)(); };
menuBtn.onclick = showHub;
if (HUB_ON) { const inv = /^#ops=([A-Za-z]{4})$/.exec(location.hash); if (inv) setTimeout(() => enterOps(inv[1].toUpperCase()), 0); }   // an invite link opens straight into Pocket Ops
if (HUB_ON && (location.hash.includes('skip') || location.hash === '#cases' || location.search)) { kit.attach(document.body, { top: 96, right: 8, music: 'tribal' }); hubOpen = false; hub.classList.add('gone'); menuBtn.hidden = false; }
const localDay = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const fmtN = n => Number(n).toLocaleString();
function sampleSteps(v) {   // preview only: show what a connected account looks like
  if (v.days.some(d => d.steps)) return v;
  v.sample = true; v.days.forEach((d, i) => { d.steps = Math.round(4200 + (Math.sin(i * 1.7) + 1) * 4300 + (i % 5) * 380); });
  const last = v.days[29]; last.steps = 6240; const sum = a => a.reduce((n, d) => n + d.steps, 0);
  v.today = last.steps; v.week = sum(v.days.slice(-7)); v.total30 = sum(v.days); v.best = Math.max(...v.days.map(d => d.steps)); v.connected = true; v.lastSync = Date.now() - 600000;
  let st = 0; for (let i = 29; i >= 0; i--) { if (v.days[i].steps >= v.goal) st++; else if (i === 29) continue; else break; } v.streak = st; return v;
}
async function renderSteps() {
  if (!stepsOpen) return;
  const head = `<header class="sthead"><button class="btn ghost sm" id="stBack">◀ Menu</button><h2>👟 Step Tracker</h2><span></span></header>`;
  if (!S || !S.me) { stepsPg.innerHTML = head + `<div class="stcard c"><p>Log in to see your steps. They sync from Apple Health and are saved to your account.</p><button class="btn" id="stLogin">Log in or sign up</button></div>`; $('#stBack', stepsPg).onclick = showHub; $('#stLogin', stepsPg).onclick = () => openAuth('login'); return; }
  try { stepsData = await api.stepsGet(localDay()); } catch (x) { stepsPg.innerHTML = head + `<div class="stcard c"><p>${esc(x.message)}</p></div>`; $('#stBack', stepsPg).onclick = showHub; return; }
  drawSteps(head);
}
function drawSteps(head) {
  const v = stepsData.view, board = stepsData.board, pct = Math.min(1, v.today / v.goal), R = 74, C = 2 * Math.PI * R;
  const last14 = v.days.slice(-14), max = Math.max(v.goal, ...last14.map(d => d.steps)), dn = d => new Date(d + 'T12:00:00').toLocaleDateString([], { weekday: 'narrow' });
  const ago = v.lastSync ? Math.max(1, Math.round((Date.now() - v.lastSync) / 60000)) : 0, agoTxt = !ago ? '' : ago < 90 ? ago + ' min ago' : ago < 2880 ? Math.round(ago / 60) + ' h ago' : Math.round(ago / 1440) + ' days ago';
  stepsPg.innerHTML = (head || `<header class="sthead"><button class="btn ghost sm" id="stBack">◀ Menu</button><h2>👟 Step Tracker</h2><span></span></header>`) + `
  <div class="stwrap">
  ${v.sample ? '<p class="stnote">Preview mode shows sample numbers. On the live site your real Apple Health steps appear here.</p>' : ''}
  <div class="stcard ring"><svg viewBox="0 0 180 180" width="190" height="190" role="img" aria-label="${fmtN(v.today)} of ${fmtN(v.goal)} steps today"><circle cx="90" cy="90" r="${R}" class="rbg"/><circle cx="90" cy="90" r="${R}" class="rfg" stroke-dasharray="${(C * pct).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 90 90)"/><text x="90" y="88" text-anchor="middle" class="rn">${fmtN(v.today)}</text><text x="90" y="110" text-anchor="middle" class="rs">of ${fmtN(v.goal)} steps today</text></svg>
    <p class="${v.today >= v.goal ? 'ok' : ''}">${v.today >= v.goal ? '🎉 Goal reached!' : fmtN(v.goal - v.today) + ' to go'}</p></div>
  <div class="ststats"><div><b>${v.streak}</b><small>🔥 day streak</small></div><div><b>${fmtN(v.week)}</b><small>last 7 days</small></div><div><b>${fmtN(v.best)}</b><small>best day</small></div><div><b>${fmtN(v.total30)}</b><small>30 days</small></div></div>
  <div class="stcard"><h3>Last 14 days</h3><div class="bars">${last14.map(d => `<div class="bcol"><i class="${d.steps >= v.goal ? 'hit' : ''}" style="height:${Math.max(2, d.steps / max * 100)}%" title="${fmtN(d.steps)}"></i><small>${dn(d.day)}</small></div>`).join('')}<span class="gline" style="bottom:calc(${v.goal / max * 100}% * .82 + 18px)"></span></div></div>
  <div class="stcard"><h3>This week with your tribe</h3>${board.length > 1 ? `<ol class="lb">${board.map((r, i) => `<li class="${r.me ? 'me' : ''}"><span>${i + 1}. ${esc(r.name)}${r.me ? ' (you)' : ''}</span><b>${fmtN(r.week)}</b></li>`).join('')}</ol>` : '<p class="note">Nobody else is sharing yet. People in your votes appear here once they choose to share.</p>'}
    <label class="chk"><input type="checkbox" id="stShare" ${v.share ? 'checked' : ''}> Share my weekly steps with people in my votes</label></div>
  <div class="stcard"><h3>Daily goal</h3><div class="goals">${v.goals.map(g => `<button class="btn ${g === v.goal ? '' : 'ghost'} sm" data-goal="${g}">${fmtN(g)}</button>`).join('')}</div></div>
  <div class="stcard"><h3>Apple Health ${v.connected ? '<span class="pill ok">connected</span>' : '<span class="pill">not connected</span>'}</h3>
    <p class="note">Steps can't be typed in — they only arrive from your iPhone's Health data through a Shortcut that you set up once. ${v.connected && agoTxt ? 'Last sync: ' + agoTxt + '.' : ''}</p>
    <button class="btn" id="stConnect">${v.connected ? 'Make a new sync link' : 'Connect Apple Health'}</button><div id="stHow"></div></div>
  </div>`;
  $('#stBack', stepsPg).onclick = showHub;
  const redo = async p => { try { stepsData = await p; drawSteps(); } catch (x) { toast(x.message); } };
  $('#stShare', stepsPg).onchange = e => redo(api.stepsPrefs({ share: e.target.checked }, localDay()));
  stepsPg.querySelectorAll('[data-goal]').forEach(b => { b.onclick = () => redo(api.stepsPrefs({ goal: +b.dataset.goal }, localDay())); });
  $('#stConnect', stepsPg).onclick = async () => {
    try {
      const r = await api.stepsToken(), url = location.origin + '/api/steps/sync';
      $('#stHow', stepsPg).innerHTML = r.demo ? '<p class="note">The sync link is created on the live site, where your account is real. Open the live site and tap Connect Apple Health there.</p>' : `
      <p class="note"><b>Save this now — it is shown only once.</b> Making a new one stops the old one.</p>
      <label>Your private token<input readonly id="stTok" value="${esc(r.token)}"></label><button class="btn ghost sm" id="stCopy">Copy token</button>
      <ol class="how"><li>On your iPhone open <b>Shortcuts → Automation → +</b> and choose <b>Time of Day</b> (say 9:00 PM, daily). Set it to <b>Run Immediately</b>.</li>
      <li>Add <b>Find Health Samples</b>: Type = <b>Steps</b>, Start Date is <b>today</b>. Allow Health access when asked.</li>
      <li>Add <b>Calculate Statistics</b> → <b>Sum</b> of the Health Samples.</li>
      <li>Add <b>Format Date</b> of Current Date, custom format <code>yyyy-MM-dd</code>.</li>
      <li>Add <b>Get Contents of URL</b>: <code>${esc(url)}</code>, Method <b>POST</b>, Request Body <b>JSON</b> with three fields: <code>token</code> (text, paste the token), <code>day</code> (the formatted date) and <code>steps</code> (number, the Sum).</li>
      <li>Add more automations at other times (noon, 6 PM) to keep it fresh. Each sync only ever raises a day's count.</li></ol>`;
      const c = $('#stCopy', stepsPg); if (c) c.onclick = async () => { try { await navigator.clipboard.writeText($('#stTok', stepsPg).value); toast('Token copied.'); } catch (e) { $('#stTok', stepsPg).select(); toast('Press and hold to copy.'); } };
    } catch (x) { toast(x.message); }
  };
}

/* ---------- alliances: private chats, and the history of finished seasons ---------- */
async function openAlliances(openId) {
  if (!S.me || !S.season) return openAuth('login');
  let data; try { data = await api.allies(); } catch (x) { return toast(x.message); }
  let cur = openId || null, timer = null, newForm = false;
  const stop = () => { clearInterval(timer); timer = null; };
  const fmtT = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const msgsHtml = a => a.messages.length ? a.messages.map(m => `<div class="cmsg ${m.me ? 'me' : ''}"><b>${m.me ? 'You' : esc(m.name)}</b> <small>${esc(fmtT(m.at))}</small><p>${esc(m.text)}</p></div>`).join('') : '<p class="note">No messages yet. Say something quietly.</p>';
  const view = () => {
    stop();
    const a = data.alliances.find(x => x.id === cur);
    if (a) {
      openModal(`<h2>🤫 ${esc(a.name)}</h2><p class="sub">${a.members.map(m => esc(m.name)).join(', ')} · only these people can read this. The host can't.</p>
        <div class="chat" id="chat">${msgsHtml(a)}</div>
        ${data.open ? '<form id="cs" class="chatform"><input name="t" maxlength="280" autocomplete="off" placeholder="Whisper to your alliance…"><button class="btn" type="submit">Send</button></form>' : '<p class="note">The season is over — this alliance has dissolved.</p>'}
        <p class="err" role="alert"></p><p><button class="btn ghost sm" id="bk">◀ All alliances</button></p>`, 'wide', stop);
      const chat = $('#chat', sheet); chat.scrollTop = chat.scrollHeight;
      $('#bk', sheet).onclick = () => { cur = null; view(); };
      const f = $('#cs', sheet);
      if (f) {
        f.onsubmit = async e => { e.preventDefault(); const inp = f.elements.t, t = inp.value.trim(); if (!t) return; inp.value = '';
          try { data = await api.say(a.id, t); const c = $('#chat', sheet); c.innerHTML = msgsHtml(data.alliances.find(x => x.id === a.id)); c.scrollTop = c.scrollHeight; } catch (x) { sheet.querySelector('.err').textContent = x.message; inp.value = t; } };
        timer = setInterval(async () => {
          if (document.hidden) return;
          try { data = await api.allies(); const cc = $('#chat', sheet); if (!cc) return stop(); const na = data.alliances.find(x => x.id === a.id), atEnd = cc.scrollHeight - cc.scrollTop - cc.clientHeight < 40; cc.innerHTML = msgsHtml(na); if (atEnd) cc.scrollTop = cc.scrollHeight; } catch (x) { /* try again next tick */ }
        }, 4000);
      }
      return;
    }
    openModal(`<h2>Alliances</h2><p class="sub">Private whisper chats inside this vote. Only the people you invite can read them — not even the host.</p>
      <div class="members">${data.alliances.map(x => `<div class="mrow"><span><b>${esc(x.name)}</b> <small>${x.members.map(m => esc(m.name)).join(', ')}${x.messages.length ? ' · ' + x.messages.length + ' msg' : ''}</small></span><span class="acts"><button class="btn sm" data-al="${esc(x.id)}">Open</button></span></div>`).join('') || '<p class="note">You are not in any alliance yet.</p>'}</div>
      ${data.canCreate ? `<h3>Start an alliance</h3><form id="nal"><label>Name<input name="n" maxlength="30" required placeholder="e.g. The Final Three Pact"></label>
        <p class="lbl">Invite</p><div class="pick">${data.people.map(p => `<label class="chk"><input type="checkbox" value="${esc(p.id)}"> ${esc(p.name)} <small>${p.role === 'finalist' ? 'hot seat' : 'jury'}</small></label>`).join('') || '<p class="note">Nobody else has joined yet.</p>'}</div>
        <p class="err" role="alert"></p><button class="btn" type="submit">Form the alliance</button></form>` : ''}`, 'wide', stop);
    sheet.querySelectorAll('[data-al]').forEach(b => { b.onclick = () => { cur = b.dataset.al; view(); }; });
    const nf = $('#nal', sheet);
    if (nf) nf.onsubmit = async e => { e.preventDefault(); const ids = [...nf.querySelectorAll('input[type=checkbox]:checked')].map(c => c.value);
      try { const before = new Set(data.alliances.map(x => x.id)); data = await api.newAlly(nf.elements.n.value, ids); cur = (data.alliances.find(x => !before.has(x.id)) || {}).id || null; view(); toast('Alliance formed. Keep it quiet.'); } catch (x) { nf.querySelector('.err').textContent = x.message; } };
  };
  view();
}
function openHistory() {
  if (!S.me) return openAuth('login');
  const past = S.seasons.filter(x => x.history).sort((a, b) => b.history.endedAt - a.history.endedAt);
  const roleName = { jury: 'Juror', finalist: 'Finalist', spectator: 'Spectator', host: 'Host' };
  openModal(`<h2>Season history</h2><p class="sub">Every finished vote you were part of. Winners stay sealed until you have read that vote's parchments at the urn.</p>
    ${past.length ? past.map(x => { const h = x.history, seen = !!pref.get('ryoft-seen-' + x.id + '-' + (h.endedAt || '')), top = h.rows.length ? h.rows[0].n : 0;
      return `<div class="hcard"><div class="hrowtop"><b>${esc(x.name)}</b><small>${esc(fmtDate(h.endedAt))}${h.role ? ' · you: ' + esc(roleName[h.role] || h.role) : ''}</small></div>
        ${seen ? `<p class="winner sm">${h.winners.length === 1 ? '🏆 ' + esc(h.winners[0]) : h.winners.length ? 'A tie: ' + h.winners.map(esc).join(' &amp; ') : 'No votes were cast'}</p>
          <div class="tally">${h.rows.map(r => `<div class="trow"><span>${esc(r.name)}</span><span class="meter"><i style="width:${top ? r.n / top * 100 : 0}%"></i></span><b>${r.n}</b></div>`).join('')}</div>` : '<p class="note">🔒 Sealed — open the urn in this season to read the votes.</p>'}
        <button class="btn ghost sm" data-go="${esc(x.id)}">Visit this season</button></div>`; }).join('') : '<p class="note">No finished seasons yet. When a host finalizes a vote, it lands here.</p>'}`, 'wide');
  sheet.querySelectorAll('[data-go]').forEach(b => { b.onclick = async () => { api.seasonId = b.dataset.go; if (await act(api.state())) { closeModal(); if (view !== 'orbit') goTo('orbit'); toast('Now in ' + S.season.name + '.'); } }; });
}

/* ---------- my votes: join with a code, switch, and (admins) start new ones ---------- */
function openSeasons() {
  if (!S.me) return openAuth('login');
  const label = { voting: 'Voting open', closed: 'Voting closed', revealed: 'Votes revealed', ended: 'Ended' };
  const yr = new Date().getFullYear() + (new Date().getMonth() > 9 ? 1 : 0);
  openModal(`<h2>My votes</h2><p class="sub">Each vote is its own final tribal — its own jury, ${FN()}, questions and results. Join as many as you're invited to.</p>
    <form id="jcf" class="askbox"><h3 style="margin-top:0">Join a vote</h3>
      <label>Join code<input name="code" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="12" required placeholder="From your host — 6 letters and numbers" style="text-transform:uppercase;letter-spacing:.15em"></label>
      <p class="note">You'll take a seat on the jury. The host moves the ${FN()} into the hot seats.</p>
      <p class="err" role="alert"></p><div class="morelist"><button class="btn" type="submit">Join the jury</button><button class="btn ghost" type="button" id="wcb">Just watch it</button></div></form>
    <h3>${S.me.isAdmin ? 'All votes' : 'Your votes'}</h3>
    <div class="members">${S.seasons.map(x => `<div class="mrow"><span>${esc(x.name)} <small>${label[x.status]}${x.joined ? '' : ' · not seated'}${x.code ? ' · code ' + esc(x.code) : ''}</small></span><span class="acts">${S.season && x.id === S.season.id ? '<span class="pill">Viewing</span>' : `<button class="btn ghost sm" data-go="${esc(x.id)}">Enter</button>`}</span></div>`).join('') || '<p class="note">You haven\'t joined a vote yet.</p>'}</div>
    ${S.seasons.some(x => x.history) ? '<p><button class="btn ghost sm" id="hist">📜 Season history</button></p>' : ''}
    <h3>Host your own vote</h3>
    <form id="nsf"><label>Name<input name="name" maxlength="60" required placeholder="e.g. O'Connor Sponsored Survivor ${yr}"></label>
    <label>Final size<select name="seats"><option value="4">Final 4</option><option value="3">Final 3</option><option value="2">Final 2</option></select></label>
    <label class="chk"><input type="checkbox" name="bots"> Add AI test players (4 finalists + 4 jurors, one asks a sample question) so I can rehearse alone</label>
    <p class="note">You'll be its host: you get a join code to share, seat the finalists and end the vote.</p>
    <p class="err" role="alert"></p><button class="btn" type="submit">Create the vote</button></form>`, 'wide');
  sheet.querySelectorAll('[data-go]').forEach(b => { b.onclick = async () => { api.seasonId = b.dataset.go; if (await act(api.state())) { closeModal(); if (view !== 'orbit') goTo('orbit'); toast('Now in ' + S.season.name + '.'); } }; });
  $('#jcf', sheet).onsubmit = async e => {
    e.preventDefault();
    try { adopt(await api.joinCode(new FormData(e.target).get('code'))); closeModal(); render(); toast(`You join the jury of ${S.season.name}.`); goTo('jury'); }
    catch (x) { e.target.querySelector('.err').textContent = x.message; }
  };
  $('#wcb', sheet).onclick = async () => {
    const c = $('#jcf input[name=code]', sheet).value; if (!c.trim()) return toast('Enter the join code first.');
    try { adopt(await api.joinCode(c, true)); closeModal(); render(); goTo('orbit'); toast(`You're watching ${S.season.name}.`); } catch (x) { toast(x.message); }
  };
  const hb = $('#hist', sheet); if (hb) hb.onclick = openHistory;
  const nsf = $('#nsf', sheet);
  if (nsf) nsf.onsubmit = async e => {
    e.preventDefault();
    try { { const fd = new FormData(e.target); adopt(await api.createSeason(fd.get('name'), fd.get('seats'), fd.get('bots') === 'on')); } render(); toast(`${S.season.name} is open. Join code: ${S.season.code}`); openHost(); }
    catch (x) { nsf.querySelector('.err').textContent = x.message; }
  };
}

/* =========================================================
   START
   ========================================================= */
const api = await makeApi();
const liveChat = createLiveChat({ demo: api.demo, me: () => (typeof S !== 'undefined' && S && S.me) || null }); window.RYO_CHAT = liveChat;
api.seasonId = pref.get('ryoft-season');
api.watchCode = pref.get('ryoft-watch') || null;
try { adopt(await api.state()); } catch (e) { adopt({ me: null, seasons: [], leaderboard: [], season: null }); }
$('#dock').classList.add('hide');
render();
if (api.demo) {
  const d = $('#demo'); d.hidden = false;
  d.innerHTML = '<details><summary>Preview mode · sample code <b>TIKI26</b></summary><p>Sample players; accounts and votes stay in this browser. Your first account is the admin. Sign up, then join the sample vote with code <b>TIKI26</b>.</p><button id="rst">Reset preview</button></details>';
  if (innerWidth >= 640) d.querySelector('details').open = true;
  $('#rst').onclick = () => { api.reset(); location.reload(); };
}
camera.position.copy(flyCurve.getPointAt(0)); camera.lookAt(0, 0, 0);
window.__ryoftStarted = true;
tick();
setTimeout(startFly, 300);
setInterval(async () => {
  if (api.demo || document.hidden || modal.classList.contains('open')) return;
  try { adopt(await api.state()); render(); } catch (e) { /* offline for a moment */ }
}, 15000);

/* ---- movable floating buttons: drag the sound, chat, time-of-day and free-roam buttons out of the way; the spot is remembered ---- */
(() => {
  const SEL = '#todBtn,#roamBtn,#lcBtn,.kitBtn', KEY = 'ryo-btnpos';
  let pos = {}; try { pos = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { pos = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(pos)); } catch (e) { /* private mode */ } };
  const idOf = el => el.id || (el.classList.contains('kitBtn') ? 'kitBtn' : '');
  const clamp = (el, x, y) => { const r = el.getBoundingClientRect(), w = r.width || 44, h = r.height || 44; return [Math.max(4, Math.min(innerWidth - w - 4, x)), Math.max(4, Math.min(innerHeight - h - 4, y))]; };
  const apply = (el, x, y) => {
    [x, y] = clamp(el, x, y); const st = el.style;
    st.setProperty('left', x + 'px', 'important'); st.setProperty('top', y + 'px', 'important'); st.setProperty('right', 'auto', 'important'); st.setProperty('bottom', 'auto', 'important');
    const pop = el.classList.contains('kitBtn') && el.parentNode && el.parentNode.querySelector('.kitPop');
    if (pop) { const pw = pop.offsetWidth || 200; pop.style.setProperty('top', Math.min(innerHeight - 160, y + 52) + 'px', 'important'); pop.style.setProperty('bottom', 'auto', 'important'); pop.style.setProperty('right', 'auto', 'important'); pop.style.setProperty('left', Math.max(4, Math.min(innerWidth - pw - 4, x + 44 - pw)) + 'px', 'important'); }
  };
  const wire = el => {
    if (el.__mv) return; el.__mv = 1; el.style.touchAction = 'none';
    const id = idOf(el); if (pos[id]) apply(el, pos[id][0], pos[id][1]);
    let st = null, moved = false;
    el.addEventListener('pointerdown', e => { if (e.button) return; const r = el.getBoundingClientRect(); st = { x: e.clientX, y: e.clientY, ox: r.left, oy: r.top, t: performance.now() }; moved = false; });
    el.addEventListener('pointermove', e => {
      if (!st) return; const dx = e.clientX - st.x, dy = e.clientY - st.y;
      if (!moved && Math.hypot(dx, dy) < 9) return;
      if (!moved) { moved = true; try { el.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } el.style.opacity = '.85'; }
      e.preventDefault(); apply(el, st.ox + dx, st.oy + dy);
    });
    const end = () => { if (!st) return; if (moved) { const r = el.getBoundingClientRect(); pos[id] = [Math.round(r.left), Math.round(r.top)]; save(); el.style.opacity = ''; } st = null; };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('click', e => { if (moved) { e.stopImmediatePropagation(); e.preventDefault(); moved = false; } }, true);
  };
  const scan = root => { if (root.nodeType !== 1) return; if (root.matches && root.matches(SEL)) wire(root); root.querySelectorAll && root.querySelectorAll(SEL).forEach(wire); };
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(scan))).observe(document.body, { childList: true, subtree: true });
  scan(document.body);
  addEventListener('resize', () => document.querySelectorAll(SEL).forEach(el => { const id = idOf(el); if (pos[id]) apply(el, pos[id][0], pos[id][1]); }));
})();
