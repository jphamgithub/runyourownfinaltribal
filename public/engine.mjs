// Game rules shared by the server (server.js, backed by SQLite) and the in-browser preview
// (backed by MemoryStore below). Every rule lives here once, so both behave the same.
//
// A "store" is any object with MemoryStore's methods; they may return values or promises
// (the server's database store is async), so every rule here awaits them.

export const FINAL_SEATS = 4;
const seatsOf = s => Math.max(2, Math.min(FINAL_SEATS, +s.finalSeats || FINAL_SEATS));
export const COLORS = ['#e4572e', '#f3a712', '#2ec4b6', '#3a86ff', '#c86bfa', '#ff5d8f', '#8ac926', '#ff9f1c', '#4cc9f0', '#f72585', '#06d6a0', '#ffd166'];
export const CHALLENGE_LIMIT_MS = 75000;

export class GameError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
const fail = (m, s) => { throw new GameError(m, s); };
const need = me => { if (!me) fail('Log in first.', 401); return me; };
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

export function makeCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', b = new Uint8Array(6);
  globalThis.crypto.getRandomValues(b);
  return [...b].map(x => A[x % A.length]).join('');
}
/* The stages of a vote: writing (cases and questions are private), cases (everyone can read them), voting, then results.
   Until the host unlocks the cases, a finalist sees only their own case and jurors see only their own question. */
export const casesShown = (s, host) => !!(host || s.casesOpen || s.votingOpen || s.revealed || s.endedAt);
export const stageOf = s => s.endedAt ? 'results' : s.votingOpen ? 'voting' : s.revealed ? 'results' : s.casesOpen ? 'cases' : 'writing';
export const seasonStatus = s => s.endedAt ? 'ended' : s.revealed ? 'revealed' : s.votingOpen ? 'voting' : 'closed';
const isHost = (s, me) => !!me && (me.isAdmin || s.hostId === me.id || (s.coHosts || []).includes(me.id));
const isOwner = (s, me) => !!me && (me.isAdmin || s.hostId === me.id);
const getSeason = async (store, id) => (await store.getSeason(id)) || fail('That season no longer exists.', 404);
const validMs = ms => { ms = Math.round(Number(ms)); if (!Number.isFinite(ms) || ms < 2000 || ms > CHALLENGE_LIMIT_MS) fail('Win the fire-making challenge to join the tribe.'); return ms; };

/* ---------- accounts ---------- */
export const LOOK = { build: ['f', 'm'], skin: 6, hair: 5, hairColor: 6 };
export function cleanLook(l) {
  l = l && typeof l === 'object' ? l : {};
  const n = (v, max) => { v = Math.floor(Number(v)); return Number.isFinite(v) && v >= 0 && v < max ? v : 0; };
  return { build: l.build === 'm' ? 'm' : 'f', skin: n(l.skin, LOOK.skin), hair: n(l.hair, LOOK.hair), hairColor: n(l.hairColor, LOOK.hairColor) };
}
/* ---- the cheese moon and messages in the sand ---- */
const MOON_BITES = 14, MOON_GONE_MS = 2 * 3600e3, lastBite = new Map();
export function moonView(s) {
  const m = s.moon || {}, now = Date.now();
  const astro = !!m.astro;   // once the moon has blown up, the astronaut stays for good
  if (m.boom && now > m.boom + MOON_GONE_MS) return { bites: [], boomAt: 0, goneUntil: 0, max: MOON_BITES, astro };
  return { bites: m.b || [], boomAt: m.boom || 0, goneUntil: m.boom ? m.boom + MOON_GONE_MS : 0, max: MOON_BITES, astro };
}
async function needAccess(store, me, s) {
  need(me);
  if (!(await store.getMember(s.id, me.id)) && !isHost(s, me)) fail('Join this vote with its code first.', 403);
}
export async function biteMoon(store, me, seasonId, x, y) {
  const s = await getSeason(store, seasonId); await needAccess(store, me, s);
  x = +x; y = +y; if (!(Math.hypot(x, y) <= 1)) fail('Aim at the moon.');
  const now = Date.now(); if (now - (lastBite.get(me.id) || 0) < 1500) fail('Chew a little slower…', 429);
  lastBite.set(me.id, now);
  let v = moonView(s);
  if (v.goneUntil) fail('The moon is gone for a while.');
  const bites = [...v.bites, [Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round((0.15 + Math.random() * 0.1) * 100) / 100]];
  const boom = bites.length >= MOON_BITES;
  const m = { b: bites, boom: boom ? now : 0, astro: v.astro || boom };
  await store.updateSeason(s.id, { moon: m });
}
const SAND_PER_USER = 3, SAND_PER_SEASON = 80;
export async function addSand(store, me, seasonId, b) {
  const s = await getSeason(store, seasonId); await needAccess(store, me, s);
  const x = +b.x, z = +b.z, rot = +b.rot;
  if (![x, z, rot].every(Number.isFinite)) fail('Bad spot.');
  const d = Math.hypot(x, z + 2);
  if (d < 34 || d > 64) fail('Write on the outer beach — walk further from the fire.');
  const strokes = (Array.isArray(b.strokes) ? b.strokes : []).slice(0, 14).map(st => (Array.isArray(st) ? st : []).slice(0, 200).map(p => [Math.max(0, Math.min(255, p[0] | 0)), Math.max(0, Math.min(255, p[1] | 0))]));
  const pts = strokes.reduce((a, st) => a + st.length, 0);
  if (pts < 2) fail('Draw something first.');
  if (pts > 900) fail('That is a lot of sand — keep it simpler.');
  const all = await store.listSand(s.id), mine = all.filter(m => m.userId === me.id);
  const drop = [...(mine.length >= SAND_PER_USER ? mine.slice(0, mine.length - SAND_PER_USER + 1) : [])];
  if (all.length - drop.length >= SAND_PER_SEASON) drop.push(all.find(m => !drop.includes(m)));
  for (const m of drop) if (m) await store.deleteSand(m.id);
  await store.addSand({ seasonId: s.id, userId: me.id, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, rot: Math.round(rot * 100) / 100, strokes, at: Date.now() });
}

/* ---- step simulator: a joke house that grows into a mansion as you walk. Steps are saved per account. ---- */
export async function simSave(store, me, steps) {
  need(me); steps = Math.floor(+steps);
  if (!Number.isFinite(steps) || steps < 0) fail('That is not a step count.');
  await store.upsertSimMax(me.id, Math.min(steps, 5e6), Date.now());
}
export async function simView(store, me) {
  const top = await store.listSimTop(25);
  return { mine: me ? ((await store.getSim(me.id)) || 0) : 0, board: top.map(r => ({ name: r.name, steps: r.steps, me: !!me && r.userId === me.id })) };
}

/* ---- step tracker: counts arrive ONLY from the Apple Health sync link (no typing numbers in) ---- */
const addDays = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const isDay = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d)) && !isNaN(Date.parse(d + 'T12:00:00Z'));
const GOALS = [5000, 7500, 10000, 12500, 15000];
export async function stepsView(store, me, today) {
  need(me); today = isDay(today) ? today : new Date().toISOString().slice(0, 10);
  const rows = await store.listSteps(me.id, addDays(today, -29)), by = new Map(rows.map(r => [r.day, r.steps]));
  const goal = me.stepGoal || 10000, days = [];
  for (let i = 29; i >= 0; i--) { const d = addDays(today, -i); days.push({ day: d, steps: by.get(d) || 0 }); }
  let streak = 0;
  for (let i = days.length - 1; i >= 0; i--) { if (days[i].steps >= goal) streak++; else if (i === days.length - 1) continue; else break; }
  const sum = a => a.reduce((n, d) => n + d.steps, 0);
  return { goal, goals: GOALS, share: !!me.shareSteps, days, today: days[29].steps, streak, week: sum(days.slice(-7)), total30: sum(days),
    best: Math.max(0, ...days.map(d => d.steps)), connected: !!me.syncHash, lastSync: rows.reduce((t, r) => Math.max(t, r.at || 0), 0) };
}
export async function setStepPrefs(store, me, b) {
  need(me); const p = {};
  if (b.goal !== undefined) { if (!GOALS.includes(+b.goal)) fail('Pick one of the listed goals.'); p.stepGoal = +b.goal; }
  if (b.share !== undefined) p.shareSteps = !!b.share;
  await store.updateUser(me.id, p);
}
export async function stepsBoard(store, me, today) {
  need(me); today = isDay(today) ? today : new Date().toISOString().slice(0, 10);
  const ids = new Set([me.id]);
  for (const s of await store.listSeasons()) {
    const ms = await store.listMembers(s.id);
    if (s.hostId === me.id || ms.some(m => m.userId === me.id)) { ms.forEach(m => ids.add(m.userId)); ids.add(s.hostId); }
  }
  const out = [], from = addDays(today, -6);
  for (const id of ids) {
    const u = id === me.id ? me : await store.getUserById(id); if (!u || (id !== me.id && !u.shareSteps)) continue;
    const rows = (await store.listSteps(id, from)).filter(r => r.day <= today);
    out.push({ name: u.displayName, me: id === me.id, week: rows.reduce((n, r) => n + r.steps, 0), today: (rows.find(r => r.day === today) || {}).steps || 0, shared: !!u.shareSteps });
  }
  return out.sort((a, b) => b.week - a.week).slice(0, 40);
}
export async function recordSteps(store, user, entries, nowMs = Date.now()) {
  const list = (Array.isArray(entries) ? entries : [entries]).slice(0, 15), top = new Date(nowMs + 36 * 3600e3).toISOString().slice(0, 10), low = new Date(nowMs - 30 * 86400e3).toISOString().slice(0, 10);
  let n = 0;
  for (const e of list) {
    const steps = Math.round(+e.steps);
    if (!isDay(e.day) || e.day > top || e.day < low || !Number.isFinite(steps) || steps < 0 || steps > 80000) continue;
    await store.upsertStepsMax(user.id, e.day, steps, nowMs); n++;
  }
  if (!n) fail('Nothing valid to record — send {"token", "day": "YYYY-MM-DD", "steps": 1234}.');
  return n;
}

/* ---- presence: who is online right now, and where they are strolling (kept in memory, never saved) ---- */
const PRES = new Map(), PRES_MS = 20000;
export async function beat(store, me, seasonId, p) {
  const s = await getSeason(store, seasonId); await needAccess(store, me, s);
  const room = PRES.get(s.id) || new Map(); PRES.set(s.id, room);
  const num = (v, lo, hi, d = 0) => { v = +v; return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
  const x = num(p.x, -70, 70), z = num(p.z, -75, 70), roam = !!(+p.roam) && Math.hypot(x, z + 2) <= 64;
  const now = Date.now(); room.set(me.id, { x, z, yaw: num(p.yaw, -10, 10), roam, t: now });
  for (const [id, v] of room) if (now - v.t > PRES_MS) room.delete(id);
  const members = await store.listMembers(s.id), by = new Map(members.map(m => [m.userId, m]));
  const out = [];
  for (const [id, v] of room) {
    if (id === me.id) continue;
    let m = by.get(id), name = m ? m.name : null, color = m ? m.color : '#d8a73a', look = m ? m.look : null;
    if (!m) { const u = await store.getUserById(id); if (!u) continue; name = u.displayName; look = u.look; }
    out.push({ id, name, color, look: cleanLook(look), role: m ? m.role : 'host', x: v.x, z: v.z, yaw: v.yaw, roam: v.roam });
  }
  return { online: out };
}

/* ---- alliances: private chats between a few members of one vote (the host cannot read them) ---- */
const ALLY_MAX = 8, ALLY_PER_USER = 3, ALLY_MSGS = 300;
export const isBot = m => !!m && String(m.username || '').startsWith('ai_');
const canAlly = m => m && !isBot(m) && (m.role === 'jury' || m.role === 'finalist');
export async function allianceView(store, me, seasonId) {
  const s = await getSeason(store, seasonId); await needAccess(store, me, s);
  const members = await store.listMembers(s.id), nm = new Map(members.map(m => [m.userId, m.name]));
  const out = [];
  for (const a of await store.listAlliancesFor(s.id, me.id)) {
    const msgs = await store.listAllianceMsgs(a.id, 60);
    out.push({ id: a.id, name: a.name, mine: a.ownerId === me.id, members: a.memberIds.map(id => ({ id, name: nm.get(id) || '?' })),
      messages: msgs.map(m => ({ id: m.id, name: nm.get(m.userId) || '?', text: m.text, at: m.at, me: m.userId === me.id })) });
  }
  const mine = await store.getMember(s.id, me.id);
  return { alliances: out, canCreate: !s.endedAt && canAlly(mine), open: !s.endedAt,
    people: members.filter(m => canAlly(m) && m.userId !== me.id).map(m => ({ id: m.userId, name: m.name, role: m.role })) };
}
export async function createAlliance(store, me, seasonId, name, ids) {
  const s = await getSeason(store, seasonId); await needAccess(store, me, s);
  if (s.endedAt) fail('The season is over — alliances have dissolved.');
  if (!canAlly(await store.getMember(s.id, me.id))) fail('Only jurors and finalists can form alliances.');
  name = String(name || '').trim().slice(0, 30); if (name.length < 2) fail('Give your alliance a name.');
  ids = [...new Set((Array.isArray(ids) ? ids : []).map(String))].filter(id => id !== me.id);
  if (!ids.length) fail('Invite at least one person.');
  if (ids.length + 1 > ALLY_MAX) fail(`Alliances hold up to ${ALLY_MAX} people.`);
  for (const id of ids) if (!canAlly(await store.getMember(s.id, id))) fail('You can only invite jurors and finalists from this vote.');
  if ((await store.countAlliancesBy(s.id, me.id)) >= ALLY_PER_USER) fail(`You can start up to ${ALLY_PER_USER} alliances.`);
  await store.insertAlliance({ seasonId: s.id, name, ownerId: me.id, memberIds: [me.id, ...ids], at: Date.now() });
}
export async function sayInAlliance(store, me, seasonId, allianceId, text) {
  const s = await getSeason(store, seasonId); await needAccess(store, me, s);
  if (s.endedAt) fail('The season is over — alliances have dissolved.');
  const a = await store.getAlliance(allianceId);
  if (!a || a.seasonId !== s.id || !a.memberIds.includes(me.id)) fail('That alliance is not yours.', 403);
  text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 280); if (!text) fail('Type a message first.');
  if ((await store.countAllianceMsgs(a.id)) >= ALLY_MSGS) fail('This alliance has talked enough — time to vote.');
  await store.insertAllianceMsg({ allianceId: a.id, userId: me.id, text, at: Date.now() });
}

export const EMOTES = ['👏', '😮', '😏', '🤷', '🔥', '😂', '😬', '🫡'];
export async function sendEmote(store, me, seasonId, e) {
  const s = await getSeason(store, seasonId); need(me);
  if (!EMOTES.includes(e)) fail('Pick one of the emotes.');
  if (!(await store.getMember(s.id, me.id))) fail('Take a seat first.');
  await store.setEmote(s.id, me.id, e, Date.now());
}
export async function saveConfession(store, me, seasonId, text) {
  const s = await getSeason(store, seasonId); await needAccess(store, me, s);
  if (s.endedAt) fail('The season is over — the confessional is closed.');
  text = String(text || '').replace(/\r\n/g, '\n').trim();
  if (text.length < 3) fail('Say something into the camera first.');
  if (text.length > 400) fail('Keep your confessional under 400 characters.');
  await store.upsertConfession({ seasonId: s.id, userId: me.id, text, at: Date.now() });
}
/* ---------- notes to the host ---------- */
export async function sendHostNote(store, me, seasonId, text) {
  need(me); const s = await getSeason(store, seasonId);
  if (isHost(s, me)) fail('You are the host. Reply to a note, or use the banner to tell everyone something.');
  if (!(await store.getMember(s.id, me.id))) fail('Join this vote with its code first.', 403);
  if (s.endedAt) fail('This season is over.');
  text = String(text || '').replace(/\r\n/g, '\n').trim();
  if (text.length < 2) fail('Write your message first.');
  if (text.length > 500) fail('Keep your message under 500 characters.');
  const mine = (await store.listNotes(s.id)).filter(n => n.fromId === me.id);
  if (mine.filter(n => !n.reply).length >= 3) fail('You already have 3 messages waiting for an answer. Give the host a moment.');
  if (mine.length >= 30) fail('That is plenty of messages for this season. Ask the host in person.');
  await store.insertNote({ seasonId: s.id, fromId: me.id, text, at: Date.now() });
}
export async function replyHostNote(store, me, seasonId, noteId, text) {
  need(me); const s = await getSeason(store, seasonId);
  if (!isHost(s, me)) fail('Only this season\'s host can reply.', 403);
  const n = (await store.listNotes(s.id)).find(x => x.id === noteId); if (!n) fail('That message was not found.', 404);
  text = String(text || '').replace(/\r\n/g, '\n').trim();
  if (text.length < 1) fail('Write your reply first.');
  if (text.length > 600) fail('Keep your reply under 600 characters.');
  await store.replyNote(n.id, text, Date.now());
}
export const roundKey = s => s.id + (s.round ? '-r' + s.round : '');
async function boardKey(store, me, sid) { if (!sid) return ''; const s = await store.getSeason(sid); if (!s) return ''; if (!(await store.getMember(s.id, me.id)) && s.hostId !== me.id) return ''; return roundKey(s); }
export async function recordCourse(store, me, ms, sid) {
  need(me); ms = Math.round(Number(ms));
  if (!Number.isFinite(ms) || ms < 15000 || ms > 900000) fail('That course time did not look right — run it again.');
  await store.insertCourse(me.id, ms, await boardKey(store, me, sid));
}

export async function igniteMe(store, me) { need(me); await store.updateUser(me.id, { flameUntil: Date.now() + 2 * 3600e3 }); }
const emoteOf = m => (m.emote && m.emoteAt && Date.now() - m.emoteAt < 30000 ? m.emote : '');
const flameOf = m => (m.flameUntil && m.flameUntil > Date.now() ? m.flameUntil : 0);
export async function updateLook(store, me, look) { need(me); (await store.updateUser(me.id, { look: cleanLook(look) })); }

export async function validateSignup(b, store) {
  const username = String(b.username || '').trim();
  const displayName = String(b.displayName || '').trim().replace(/\s+/g, ' ');
  const email = String(b.email || '').trim().toLowerCase();
  const password = String(b.password || '');
  if (/^ai_/i.test(username)) fail('Usernames starting with ai_ are reserved for the AI test players.');
  if (!/^[A-Za-z0-9_.-]{3,24}$/.test(username)) fail('Usernames are 3–24 letters, numbers, dots, dashes or underscores.');
  if (displayName.length < 1 || displayName.length > 30) fail('The name on your avatar needs 1–30 characters.');
  if (!EMAIL_RE.test(email) || email.length > 254) fail('Enter a real email — the results get sent there.');
  if (password.length < 6) fail('Passwords need at least 6 characters.');
  if (password.length > 200) fail('That password is too long.');
  const look = cleanLook(b.look);
  if ((await store.getUserByName(username))) fail('That username is taken.', 409);
  if ((await store.getUserByEmail(email))) fail('That email already has an account — log in instead.', 409);
  return { username, displayName, email, password, look };
}

// opts.admin: true/false forces site-admin status; undefined = first account becomes admin.
export async function register(store, v, hash, challengeMs, opts = {}) {
  const ms = validMs(challengeMs);
  const isAdmin = opts.admin ?? !(await store.anyAdmin());
  const u = (await store.insertUser({ username: v.username, displayName: v.displayName, email: v.email, look: v.look, hash, isAdmin, bestMs: ms, createdAt: Date.now() }));
  (await store.insertRun(u.id, ms));
  return u;
}

export async function recordRun(store, me, ms, sid) {
  need(me); ms = validMs(ms);
  (await store.insertRun(me.id, ms, await boardKey(store, me, sid)));
  if (!me.bestMs || ms < me.bestMs) (await store.updateUser(me.id, { bestMs: ms }));
}

/* ---------- seasons ---------- */
/* ---- AI test players: four stand-in castaways so a host can rehearse a whole vote alone. They never vote. ---- */
const BOTS = [
  { key: 'boston_rob', name: 'Boston Rob AI', build: 'm', pitch: 'I am an AI test player. I built alliances out of pure code, I never forget a promise, and I will happily take your vote so you can see how the final tally works.' },
  { key: 'sandra', name: 'Sandra AI', build: 'f', pitch: 'I am an AI test player. I play a calm, loyal, patient game. Vote for me, or do not, and watch how this page counts every parchment.' },
  { key: 'rupert', name: 'Rupert AI', build: 'm', pitch: 'I am an AI test player with a big heart and a bigger bandana. Use me to try out cases, questions, voting and the urn.' },
  { key: 'parvati', name: 'Parvati AI', build: 'f', pitch: 'I am an AI test player. I charm, I scheme, I flip. Mostly I sit here so you can rehearse the whole final tribal on your own.' },
];
/* AI jurors: they sit on the jury so a host can watch the jury scenes. They never vote. One of them always asks a sample question; the rest leave a confessional and parting words. */
const JURY_BOTS = [
  { key: 'juror_coco', name: 'Coco Juror AI', build: 'f', q: 'AI test juror here. If you could change one move you made out here, what would it be?', conf: 'I am an AI test juror. I came here to sit on a log and judge you all. So far the log is winning.', words: 'I judged with my whole heart and my whole log.' },
  { key: 'juror_bear', name: 'Bear Juror AI', build: 'm', conf: 'AI test juror confessional: if this finale does not have a rat with pizza, I am walking out.', words: 'Walk it off, champions. The park is lovely.' },
  { key: 'juror_lila', name: 'Lila Juror AI', build: 'f', conf: 'I am an AI test juror. My strategy is vibes. My second strategy is more vibes.', words: 'Thank you for the best sandy, sunburnt days.' },
  { key: 'juror_ned', name: 'Ned Juror AI', build: 'm', conf: 'AI test juror reporting from a hollow log. The acoustics are excellent.', words: 'I regret nothing, except the coconut.' }
];
const BOT_ANSWERS = ['Great question. As an AI test player I would say: loyalty, strategy and a lot of rice. This answer is automatic.', 'I played with my head and my heart. (Automatic answer from an AI test player.)', 'I made big moves when they mattered and quiet ones when they did not. (Automatic AI answer.)', 'I am proud of how I played, and I hope the jury sees that. (Automatic AI answer.)'];
async function ensureBot(store, b, i) {
  const username = 'ai_' + b.key;
  let u = await store.getUserByName(username);
  if (!u) u = await store.insertUser({ username, displayName: b.name, email: username + '@bots.invalid', look: cleanLook({ build: b.build, skin: i + 1, hair: i * 2 + 1, hairColor: i + 1 }), hash: '!', isAdmin: false, bestMs: null, createdAt: Date.now() });
  return u;
}
async function addBots(store, s) {
  const members = await store.listMembers(s.id), have = new Set(members.map(m => m.userId));
  let finals = members.filter(m => m.role === 'finalist').length, i = 0;
  for (const b of BOTS) {
    const u = await ensureBot(store, b, i++); if (have.has(u.id)) continue;
    const role = finals < seatsOf(s) ? 'finalist' : 'jury'; if (role === 'finalist') finals++;
    await store.upsertMember({ seasonId: s.id, userId: u.id, role, roleAt: Date.now(), pitch: role === 'finalist' ? b.pitch : '', pitchAt: role === 'finalist' ? Date.now() : null, color: pickColor(await store.listMembers(s.id)) });
  }
  await addJuryBots(store, s);
}

async function addJuryBots(store, s) {
  const members = await store.listMembers(s.id), have = new Set(members.map(m => m.userId)); let i = 4;
  for (const b of JURY_BOTS) {
    const u = await ensureBot(store, b, i++);
    if (!have.has(u.id)) await store.upsertMember({ seasonId: s.id, userId: u.id, role: 'jury', roleAt: Date.now(), pitch: '', pitchAt: null, color: pickColor(await store.listMembers(s.id)) });
    await store.upsertConfession({ seasonId: s.id, userId: u.id, text: b.conf, at: Date.now() });
    await store.saveWords(s.id, u.id, b.words, '');
    if (b.q && !(await store.listQuestions(s.id)).some(x => x.jurorId === u.id)) {
      await store.upsertQuestion({ id: null, seasonId: s.id, jurorId: u.id, toId: null, text: b.q, at: Date.now() });
      const nq = (await store.listQuestions(s.id)).find(x => x.jurorId === u.id); if (nq) await botsAnswer(store, s, nq);
    }
  }
}
async function removeBots(store, s) {
  for (const m of await store.listMembers(s.id)) if (isBot(m)) { await store.deleteConfession(s.id, m.userId); await store.deleteVotes(s.id, m.userId); await store.deleteQA(s.id, m.userId); await store.deleteMember(s.id, m.userId); }
}
async function botsAnswer(store, s, q) {
  const fins = (await store.listMembers(s.id)).filter(m => m.role === 'finalist' && isBot(m) && (!q.toId || q.toId === m.userId));
  for (const f of fins) await store.upsertAnswer({ questionId: q.id, seasonId: s.id, finalistId: f.userId, text: BOT_ANSWERS[(q.text.length + f.name.length) % BOT_ANSWERS.length], at: Date.now() });
}

export async function createSeason(store, me, name, seats, bots) {
  need(me);
  if (!me.isAdmin && (await store.listSeasons()).filter(x => x.hostId === me.id && !x.endedAt).length >= 5) fail('You already host 5 open votes — end one before starting another.');
  name = String(name || '').trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 60) fail('Give the season a name of 2–60 characters, like "O\'Connor Sponsored Survivor 2027".');
  const made = (await store.insertSeason({ name, code: makeCode(), hostId: me.id, votingOpen: false, casesOpen: false, revealed: false, revealOrder: [], createdAt: Date.now(), endedAt: null, emailedAt: null, emailNote: '', idolActive: true, idolHolder: null, idolFoundBy: null, idolFoundAt: null, banner: '', finalSeats: Math.max(2, Math.min(FINAL_SEATS, +seats || FINAL_SEATS)) }));
  if (bots) await addBots(store, made);
  return made;
}

function pickColor(members) {
  const used = new Set(members.map(m => m.color));
  return COLORS.find(c => !used.has(c)) || COLORS[members.length % COLORS.length];
}

// Anyone with the season's code joins it — they land on the jury. Only the host seats the Final 4.
export async function joinSeason(store, me, seasonId, code, role = 'jury') {
  need(me);
  const s = await getSeason(store, seasonId);
  if (s.endedAt) fail('This season is over.');
  if ((await store.getMember(s.id, me.id))) return;
  if (!isHost(s, me) && String(code || '').trim().toUpperCase() !== s.code) fail(code ? 'That join code doesn\'t match this season.' : 'Enter the season\'s join code — the host has it.');
  const members = (await store.listMembers(s.id));
  (await store.upsertMember({ seasonId: s.id, userId: me.id, role: role === 'spectator' ? 'spectator' : 'jury', roleAt: Date.now(), pitch: '', pitchAt: null, color: pickColor(members) }));
}

// Join whichever vote a code belongs to. Returns that vote's id.
export async function joinByCode(store, me, code, role = 'jury') {
  need(me);
  const c = String(code || '').trim().toUpperCase();
  if (!c) fail('Enter the join code from your host.');
  const s = (await store.listSeasons()).find(x => x.code === c);
  if (!s) fail('No vote uses that code — check it with your host.', 404);
  if (s.endedAt && !(await store.getMember(s.id, me.id))) fail('That vote has already ended.');
  await joinSeason(store, me, s.id, c, role);
  return s.id;
}

// Host moves a member between the jury and the Final 4 (or adds a site member straight into a seat).
async function seat(store, s, userId, role) {
  if (role !== 'jury' && role !== 'finalist' && role !== 'spectator') fail(`Seats are jury, Final ${seatsOf(s)}, or just watching.`);
  if (s.endedAt || s.revealed) fail('The votes have been read — seats are locked.');
  const u = (await store.getUserById(userId)); if (!u) fail('That member no longer exists.', 404);
  const members = (await store.listMembers(s.id)), votes = (await store.listVotes(s.id));
  const m = members.find(x => x.userId === userId);
  if (!m && !(s.hostId === userId)) fail('Only people who joined this vote with its code can be seated.');
  if (m && m.role === role) return;
  if (votes.some(v => v.jurorId === userId)) fail(`${u.displayName} already voted, so they stay on the jury.`);
  if (m && m.role === 'finalist' && votes.some(v => v.finalistId === userId)) fail(`Jurors already voted for ${u.displayName} — reset the votes first.`);
  if (role === 'finalist' && members.filter(x => x.role === 'finalist').length >= seatsOf(s)) fail(`All ${seatsOf(s)} hot seats are filled — move someone back to the jury first.`);
  (await store.upsertMember({ seasonId: s.id, userId, role, roleAt: Date.now(), pitch: m ? m.pitch : '', pitchAt: m ? m.pitchAt : null, color: m ? m.color : pickColor(members) }));
}

// Players choose for themselves between the jury and just watching.
export async function setMySeat(store, me, seasonId, role) {
  need(me);
  const s = await getSeason(store, seasonId);
  if (role !== 'jury' && role !== 'spectator') fail('Choose the jury or watching.');
  if (!(await store.getMember(s.id, me.id))) fail('Join this vote first.');
  if (role === 'jury' && s.votingOpen === false) { /* still allowed: seats lock only when read */ }
  await seat(store, s, me.id, role);
}

export async function savePitch(store, me, seasonId, text, parting, victory) {
  need(me);
  const s = await getSeason(store, seasonId), m = (await store.getMember(s.id, me.id));
  if (!m || m.role !== 'finalist') fail(`Only Final ${seatsOf(s)} players write a case.`);
  if (s.endedAt) fail('This season is over.');
  text = String(text || '').replace(/\r\n/g, '\n').trim();
  if (text.length > 2000) fail('Keep your case under 2,000 characters.');
  const clip = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, 160);
  (await store.upsertMember({ ...m, pitch: text, pitchAt: Date.now() }));
  if (parting !== undefined || victory !== undefined) await store.saveWords(s.id, me.id, clip(parting), clip(victory));
}

export async function saveJurorWords(store, me, seasonId, text) {
  need(me);
  const s = await getSeason(store, seasonId), m = (await store.getMember(s.id, me.id));
  if (!m || m.role !== 'jury') fail('Only jurors leave parting words for the park walk.');
  if (s.revealed || s.endedAt) fail('The votes have been read, so parting words are closed.');
  const t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, 240);
  await store.saveWords(s.id, me.id, t, '');
}

/* ---------- the hidden immunity idol ----------
   Every vote hides one idol outside the council circle. Whoever finds it can keep it
   (one extra vote) or secretly hand it to another player. The host can switch it off at
   any time; while it's off, an extra vote already cast doesn't count. */
export const idolOn = s => s.idolActive !== false;
const countable = (s, votes) => votes.filter(v => !v.idol || idolOn(s));

export async function claimIdol(store, me, seasonId) {
  need(me);
  const s = await getSeason(store, seasonId);
  if (!(await store.getMember(s.id, me.id))) fail('Only players in this vote can claim what\'s hidden here.');
  if (s.revealed || s.endedAt) fail('The votes have been read — whatever was here is worthless now.');
  if (!idolOn(s) || s.idolHolder || s.idolFoundBy) fail('You dig through it… but it\'s empty. Someone got here first.');
  await store.updateSeason(s.id, { idolHolder: me.id, idolFoundBy: me.id, idolFoundAt: Date.now() });
}

export async function setBanner(store, me, seasonId, text) {
  need(me);
  const s = await getSeason(store, seasonId);
  if (!(await store.getMember(s.id, me.id)) && !isHost(s, me)) fail('Only people in this vote can touch the banner.');
  if (s.endedAt) fail('This season is over.');
  text = String(text || '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (text.length > 40) fail('Keep the tribe name under 40 characters.');
  await store.updateSeason(s.id, { banner: text });
}

export async function giveIdol(store, me, seasonId, toUserId) {
  need(me);
  const s = await getSeason(store, seasonId);
  if (s.idolHolder !== me.id) fail('You don\'t hold the idol.');
  if (s.revealed || s.endedAt) fail('The votes have been read — the idol can\'t move now.');
  if ((await store.listVotes(s.id)).some(v => v.idol && v.jurorId === me.id)) fail('You already played the idol.');
  if (toUserId === me.id) fail('You already hold it.');
  const to = await store.getMember(s.id, toUserId);
  if (!to) fail('Pick a player in this vote.');
  await store.updateSeason(s.id, { idolHolder: to.userId });
}

// How many votes this person may still cast: one, plus one more while they hold an active idol.
function votesLeft(s, me, votes) {
  const mine = votes.filter(v => v.jurorId === me.id);
  const allowed = 1 + (idolOn(s) && s.idolHolder === me.id ? 1 : 0);
  return Math.max(0, allowed - mine.length);
}

export async function castVote(store, me, seasonId, finalistId, drawing, change = false) {
  need(me);
  const s = await getSeason(store, seasonId), m = (await store.getMember(s.id, me.id));
  if (!m || m.role !== 'jury') fail('Only jurors vote.');
  if (!s.votingOpen || s.revealed || s.endedAt) fail('Voting is closed.');
  const votes = await store.listVotes(s.id);
  const mainVote = votes.find(v => v.jurorId === me.id && !v.idol);
  if (change && !mainVote) change = false;
  if (!change && votesLeft(s, me, votes) < 1) fail('You already voted — tap "Change my vote" to switch it.');
  const isIdolVote = !change && votes.some(v => v.jurorId === me.id);
  const f = (await store.getMember(s.id, finalistId));
  if (!f || f.role !== 'finalist') fail(`Choose one of the Final ${seatsOf(s)} in the dropdown.`);
  if (drawing != null && (typeof drawing !== 'string' || drawing.length > 700000 || !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(drawing))) fail('That parchment drawing could not be saved — try again.');
  if (change) await store.deleteVote(mainVote.id);
  (await store.insertVote({ seasonId: s.id, jurorId: me.id, finalistId: f.userId, finalistName: f.name, drawing: drawing || null, at: Date.now(), idol: isIdolVote }));
}

/* ---------- jury questions ---------- */
// Each juror asks one question (to the whole Final 4 or one finalist) and can edit it until someone answers.
export async function askQuestion(store, me, seasonId, text, toId) {
  need(me);
  const s = await getSeason(store, seasonId), m = (await store.getMember(s.id, me.id));
  if (!m || m.role !== 'jury') fail(`Only jurors ask the Final ${seatsOf(s)} questions.`);
  if (s.revealed || s.endedAt) fail('The votes have been read — questions are closed.');
  text = String(text || '').replace(/\r\n/g, '\n').trim();
  if (text.length < 3) fail('Write your question first.');
  if (text.length > 600) fail('Keep your question under 600 characters.');
  if (toId) { const f = (await store.getMember(s.id, toId)); if (!f || f.role !== 'finalist') fail(`Pick one of the Final ${seatsOf(s)}, or ask them all.`); }
  const q = (await store.listQuestions(s.id)).find(x => x.jurorId === me.id);
  if (q && (await store.listAnswers(s.id)).some(a => a.questionId === q.id)) fail('Your question has already been answered, so it can\'t change.');
  (await store.upsertQuestion({ id: q ? q.id : null, seasonId: s.id, jurorId: me.id, toId: toId || null, text, at: Date.now() }));
  const nq = (await store.listQuestions(s.id)).find(x => x.jurorId === me.id); if (nq) await botsAnswer(store, s, nq);
}

export async function answerQuestion(store, me, seasonId, questionId, text) {
  need(me);
  const s = await getSeason(store, seasonId), m = (await store.getMember(s.id, me.id));
  if (!m || m.role !== 'finalist') fail(`Only the Final ${seatsOf(s)} answer jury questions.`);
  if (s.revealed || s.endedAt) fail('The votes have been read — answers are closed.');
  const q = (await store.listQuestions(s.id)).find(x => x.id === questionId);
  if (!q) fail('That question was withdrawn.', 404);
  if (q.toId && q.toId !== me.id) fail('That question is for another finalist.');
  text = String(text || '').replace(/\r\n/g, '\n').trim();
  if (text.length < 1) fail('Write your answer first.');
  if (text.length > 1500) fail('Keep your answer under 1,500 characters.');
  (await store.upsertAnswer({ questionId: q.id, seasonId: s.id, finalistId: me.id, text, at: Date.now() }));
}

export async function tally(store, s) {
  const rows = new Map();
  for (const m of (await store.listMembers(s.id))) if (m.role === 'finalist') rows.set(m.userId, { id: m.userId, name: m.name, n: 0 });
  for (const v of countable(s, await store.listVotes(s.id))) { const r = rows.get(v.finalistId) || { id: v.finalistId, name: v.finalistName, n: 0 }; r.n++; rows.set(v.finalistId, r); }
  return [...rows.values()].sort((a, b) => b.n - a.n);
}

export async function resultsEmail(store, s, siteUrl) {
  const rows = await tally(store, s), top = rows.length ? rows[0].n : 0;
  const leaders = rows.filter(r => r.n === top && top > 0).map(r => r.name);
  const headline = !top ? 'No votes were cast.' : leaders.length === 1 ? `${leaders[0]} is the Sole Survivor!` : `It's a tie between ${leaders.join(' and ')}.`;
  const lines = rows.map(r => `  ${r.name}: ${r.n} vote${r.n === 1 ? '' : 's'}`).join('\n');
  const text = `The votes are in for ${s.name}.\n\n${headline}\n\nFinal tally:\n${lines}\n\nSee every parchment as it was read: ${siteUrl}\n\n— Run Your Own Final Tribal`;
  const seen = new Set(), recipients = [];
  const add = (email, name) => { if (email && !seen.has(email)) { seen.add(email); recipients.push({ email, name }); } };
  for (const m of (await store.listMembers(s.id))) if (!isBot(m)) add(m.email, m.name);
  const host = (await store.getUserById(s.hostId)); if (host) add(host.email, host.displayName);
  return { subject: `${s.name}: the votes are in`, text, headline, recipients };
}

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// Returns { email: true } when the caller should send the results email.
export async function hostAction(store, me, seasonId, action, body = {}) {
  need(me);
  const s = await getSeason(store, seasonId);
  if (!isHost(s, me)) fail('Only this season\'s host can do that.', 403);
  const up = p => store.updateSeason(s.id, p);
  switch (action) {
    case 'voting': if (s.endedAt) fail('This season is over — reset the votes to reopen it.'); await up(body.open ? { votingOpen: true, casesOpen: true } : { votingOpen: false }); return {};
    case 'stage': {
      if (s.endedAt || s.revealed) fail('The votes have been read, so the stages are locked.');
      const to = String(body.to || '');
      if (to === 'writing') await up({ casesOpen: false, votingOpen: false });
      else if (to === 'cases') await up({ casesOpen: true, votingOpen: false });
      else if (to === 'voting') await up({ casesOpen: true, votingOpen: true });
      else fail('Unknown stage.');
      return {};
    }
    case 'reveal':
      if (body.on) up({ revealed: true, votingOpen: false, revealOrder: shuffle((await store.listVotes(s.id)).map(v => v.id)) });
      else { if (s.endedAt) fail('This season is over — the results stay public.'); up({ revealed: false }); }
      return {};
    case 'end':
      if (s.endedAt) fail('This season already ended.');
      up({ votingOpen: false, revealed: true, endedAt: Date.now(), revealOrder: s.revealed && s.revealOrder.length ? s.revealOrder : shuffle((await store.listVotes(s.id)).map(v => v.id)) });
      return { email: true };
    case 'email': if (!s.endedAt) fail('End the vote first.'); return { email: true };
    case 'reset-votes': (await store.deleteVotes(s.id)); up({ round: (s.round || 0) + 1, revealed: false, revealOrder: [], endedAt: null, emailedAt: null, emailNote: '', votingOpen: true, casesOpen: true }); return {};
    case 'cohost': {
      if (!isOwner(s, me)) fail('Only the main host can add or remove co-hosts.', 403);
      const m = await store.getMember(s.id, body.userId);
      if (!m || isBot(m)) fail('Pick a real player who joined this vote.');
      if (m.userId === s.hostId) fail('They already run this vote.');
      const cur = (s.coHosts || []).filter(id => id !== m.userId);
      await up({ coHosts: body.on ? [...cur, m.userId].slice(0, 5) : cur }); return {};
    }
    case 'new-code': up({ code: makeCode() }); return {};
    case 'rename': {
      const name = String(body.name || '').trim().replace(/\s+/g, ' ');
      if (name.length < 2 || name.length > 60) fail('Season names are 2–60 characters.');
      up({ name }); return {};
    }
    case 'seat': await seat(store, s, body.userId, body.role); return {};
    case 'bots': { if (body.on) { if (s.endedAt || s.revealed) fail('The votes have been read — seats are locked.'); await addBots(store, s); } else { if (s.endedAt || s.revealed) fail('The votes have been read — seats are locked.'); await removeBots(store, s); } return {}; }
    case 'seats': {
      const n = +body.n;
      if (!(n >= 2 && n <= FINAL_SEATS)) fail('A Final can have 2 to 4 players.');
      if ((await store.listMembers(s.id)).filter(m => m.role === 'finalist').length > n) fail('Move a finalist back to the jury first.');
      await up({ finalSeats: n }); return {};
    }
    case 'steptotals': {   // the host enters each player's total steps for the montage before the cases
      const ids = new Set((await store.listMembers(s.id)).map(m => m.userId)), out = {};
      for (const [id, v] of Object.entries(body.totals || {})) { const n = Math.round(Number(v)); if (ids.has(id) && Number.isFinite(n) && n > 0) out[id] = Math.min(n, 99999999); }
      await up({ stepTotals: JSON.stringify(out) }); return {};
    }
    case 'idol': await up({ idolActive: !!body.on }); return {};
    case 'weather': { if (!['clear', 'rain', 'storm', 'fog'].includes(body.kind)) fail('Pick clear, rain, storm or fog.'); await up({ weather: body.kind }); return {}; }
    case 'showvoters': await up({ showVoters: !!body.on }); return {};
    case 'idol-rehide': await store.deleteIdolVotes(s.id); await up({ idolHolder: null, idolFoundBy: null, idolFoundAt: null, idolActive: true }); return {};
    case 'clear-seat': {
      if (s.endedAt || s.revealed) fail('The votes have been read — seats are locked.');
      if (!(await store.getMember(s.id, body.userId))) fail('That member isn\'t in this season.', 404);
      if (s.idolHolder === body.userId) await up({ idolHolder: null, idolFoundBy: null, idolFoundAt: null });
      (await store.deleteVotes(s.id, body.userId)); (await store.deleteQA(s.id, body.userId)); (await store.deleteMember(s.id, body.userId));
      const left = new Set((await store.listVotes(s.id)).map(v => v.id));
      up({ revealOrder: s.revealOrder.filter(id => left.has(id)) });
      return {};
    }
  }
  fail('Unknown host action.', 404);
}

/* ---------- what a viewer sees ---------- */
export async function stateFor(store, me, seasonId, watchCode) {
  // Votes are private: you see the ones you belong to or host (admins see every vote).
  const listed = me ? (await store.listSeasons()).sort((a, b) => b.createdAt - a.createdAt) : [];
  const all = [], joined = new Set();
  for (const x of listed) {
    const m = await store.getMember(x.id, me.id);
    if (m) joined.add(x.id);
    if (isHost(x, me) || m) all.push(x);
  }
  if (!me && watchCode) {   // a guest watching with a join code: read-only, no account
    const g = (await store.listSeasons()).find(x => x.code === String(watchCode).trim().toUpperCase());
    if (g) all.push(g);
  }
  const s = all.find(x => x.id === seasonId) || all.find(x => !x.endedAt) || all[0] || null;
  const out = {
    me: me ? { id: me.id, username: me.username, name: me.displayName, email: me.email, look: cleanLook(me.look), isAdmin: !!me.isAdmin, bestMs: me.bestMs || null } : null,
    seasons: await Promise.all(all.map(async x => {
      const o = { id: x.id, name: x.name, status: seasonStatus(x), createdAt: x.createdAt, joined: joined.has(x.id), code: isHost(x, me) ? x.code : null };
      if (x.endedAt && me) {
        const rows = await tally(store, x), top = rows.length ? rows[0].n : 0, mm = await store.getMember(x.id, me.id);
        o.history = { endedAt: x.endedAt, role: mm ? mm.role : (x.hostId === me.id ? 'host' : ''), rows: rows.map(r => ({ name: r.name, n: r.n })), winners: rows.filter(r => r.n === top && top > 0).map(r => r.name) };
      }
      return o;
    })),
    leaderboard: [], courseBoard: [],
    season: null
  };
  if (!s) return out;
  out.leaderboard = await store.leaderboard(10, roundKey(s), s.id); out.courseBoard = await store.courseBoard(10, roundKey(s), s.id);
  const members = (await store.listMembers(s.id)), allVotes = (await store.listVotes(s.id)), votes = countable(s, allVotes);
  const voted = new Set(votes.map(v => v.jurorId)), host = isHost(s, me), mine = me && members.find(m => m.userId === me.id);
  const season = {
    id: s.id, name: s.name, status: seasonStatus(s), seats: seatsOf(s), guest: !me,
    votingOpen: s.votingOpen, revealed: s.revealed, endedAt: s.endedAt, votesCast: votes.length,
    round: s.round || 0, stage: stageOf(s), casesOpen: !!s.casesOpen, casesShown: casesShown(s, host),
    finalists: members.filter(m => m.role === 'finalist').map(m => ({ bot: isBot(m), id: m.userId, name: m.name, color: m.color, look: m.look, hasPitch: !!(m.pitch && m.pitch.trim()), pitch: (casesShown(s, host) || (me && m.userId === me.id)) ? (m.pitch || '') : '', pitchAt: (casesShown(s, host) || (me && m.userId === me.id)) ? m.pitchAt : null, flame: flameOf(m), emote: emoteOf(m), parting: ((s.revealed || s.endedAt) || (me && m.userId === me.id)) ? (m.parting || '') : '', victory: ((s.revealed || s.endedAt) || (me && m.userId === me.id)) ? (m.victory || '') : '' })),
    jurors: members.filter(m => m.role === 'jury').map(m => ({ bot: isBot(m), emote: emoteOf(m), flame: flameOf(m), id: m.userId, name: m.name, color: m.color, look: m.look, voted: voted.has(m.userId), words: ((s.revealed || s.endedAt) || (me && m.userId === me.id)) ? (m.parting || '') : '' })),
    isHost: host,
    my: mine ? { role: mine.role, color: mine.color, voted: voted.has(me.id), votesLeft: votesLeft(s, me, allVotes),
      canChange: voted.has(me.id) && s.votingOpen && !s.revealed && !s.endedAt && mine.role === 'jury',
      idol: s.idolHolder === me.id ? { active: idolOn(s), played: allVotes.some(v => v.idol && v.jurorId === me.id) } : null } : null,
    banner: s.banner || '', moon: moonView(s), weather: s.weather || 'clear', showVoters: !!s.showVoters, stepTotals: (() => { try { return JSON.parse(s.stepTotals || '{}') || {}; } catch (e) { return {}; } })(),
    sand: (await store.listSand(s.id)).map(m => ({ id: m.id, x: m.x, z: m.z, rot: m.rot, strokes: m.strokes, name: m.name, mine: !!me && m.userId === me.id })),
    jurorsVoted: members.filter(m => m.role === 'jury' && !isBot(m) && voted.has(m.userId)).length,
    idolOn: idolOn(s),
    host: null, people: [], myNotes: [], notes: null, notesOpen: 0,
    results: null, final: null, code: null, members: null, emailedAt: null, emailNote: ''
  };
  { // who is in this vote: display name, sign-in name, seat. Sign-in names are only shown to logged-in players; emails stay host-only.
    const hu = await store.getUserById(s.hostId); season.host = hu ? { name: hu.displayName, username: me ? hu.username : null } : null;
    season.people = members.map(m => ({ id: m.userId, name: m.name, username: me ? m.username : null, role: m.role, bot: isBot(m), voted: m.role === 'jury' && voted.has(m.userId), isHost: m.userId === s.hostId || (s.coHosts || []).includes(m.userId) }));
    const notes = me ? await store.listNotes(s.id) : [];
    if (me && !host) season.myNotes = notes.filter(n => n.fromId === me.id).map(n => ({ id: n.id, text: n.text, at: n.at, reply: n.reply || '', replyAt: n.replyAt || null }));
    if (host) { season.notes = notes.map(n => { const mm = members.find(x => x.userId === n.fromId); return { id: n.id, fromId: n.fromId, name: mm ? mm.name : 'Someone', username: mm ? mm.username : '', text: n.text, at: n.at, reply: n.reply || '', replyAt: n.replyAt || null }; }); season.notesOpen = season.notes.filter(n => !n.reply).length; }
  }
  { const myC = me ? await store.getConfession(s.id, me.id) : null; season.myConfession = myC ? myC.text : ''; }
  if (host || s.endedAt) season.confessions = (await store.listConfessions(s.id)).map(c => ({ name: c.name, text: c.text, at: c.at }));
  if (s.endedAt) {
    const nm = id => (members.find(m => m.userId === id) || {}).name || null;
    season.story = { idolHolder: nm(s.idolHolder), idolFoundBy: nm(s.idolFoundBy), idolPlayed: allVotes.some(v => v.idol), moonBites: (s.moon && s.moon.b ? s.moon.b.length : 0), sandCount: (await store.listSand(s.id)).length };
  }
  if (s.endedAt) {   // the official result, hung on the banner for everyone once the host finalizes
    const rows = await tally(store, s), top = rows.length ? rows[0].n : 0, leaders = rows.filter(r => r.n === top && top > 0);
    season.final = { rows: rows.map(r => ({ name: r.name, n: r.n })), winners: leaders.map(r => r.name), top };
  }
  const names = new Map(members.map(m => [m.userId, m.name])), answers = (await store.listAnswers(s.id));
  const juryIds = new Set(members.filter(m => m.role === 'jury').map(m => m.userId)), allQs = (await store.listQuestions(s.id)).filter(q => juryIds.has(q.jurorId)), shown = casesShown(s, host), myRole = mine ? mine.role : '';
  // sealed stage: a juror sees only their own question, a finalist sees the questions meant for them (and their own answers), the host sees all
  const visQ = q => shown || (me && q.jurorId === me.id) || (myRole === 'finalist' && (!q.toId || q.toId === me.id));
  const visA = a => shown || (me && a.finalistId === me.id);
  season.prog = { finalists: members.filter(m => m.role === 'finalist').length, cases: members.filter(m => m.role === 'finalist' && m.pitch && m.pitch.trim()).length, questions: allQs.length, answers: answers.length };
  season.questions = allQs.filter(visQ).map(q => ({
    id: q.id, jurorId: q.jurorId, jurorName: shown || (me && q.jurorId === me.id) ? (names.get(q.jurorId) || 'A juror') : 'A juror', toId: q.toId, toName: q.toId ? names.get(q.toId) || null : null, text: q.text, at: q.at,
    answers: answers.filter(a => a.questionId === q.id && visA(a)).map(a => ({ finalistId: a.finalistId, name: names.get(a.finalistId) || 'A finalist', text: a.text, at: a.at }))
  }));
  if (s.revealed) {
    const byId = new Map(votes.map(v => [v.id, v]));
    season.results = s.revealOrder.map(id => byId.get(id)).filter(Boolean).map(v => ({ finalistId: v.finalistId, finalistName: v.finalistName, drawing: v.drawing || null, ...(s.showVoters ? { jurorId: v.jurorId, idol: !!v.idol } : {}) }));
  }
  if (mine && !host) season.code = s.code;   // any seated player can share the join code and the phase texts
  if (host) {
    Object.assign(season, { code: s.code, emailedAt: s.emailedAt, emailNote: s.emailNote || '' });
    const nm = id => (members.find(m => m.userId === id) || {}).name || null;
    season.idol = { active: idolOn(s), holder: nm(s.idolHolder), foundBy: nm(s.idolFoundBy), foundAt: s.idolFoundAt || null, played: allVotes.some(v => v.idol) };
    season.pending = members.filter(m => m.role === 'jury' && !isBot(m) && !voted.has(m.userId)).map(m => m.name);
    season.isOwner = isOwner(s, me);
    season.members = members.map(m => ({ coHost: (s.coHosts || []).includes(m.userId), id: m.userId, username: m.username, name: m.name, email: m.email, role: m.role, voted: voted.has(m.userId) }));
    const inSeason = new Set(members.map(m => m.userId));
  }
  out.season = season;
  return out;
}

/* ---------- in-memory store (the preview uses it; the server uses SQLite) ---------- */
export class MemoryStore {
  constructor(data) {
    this.d = data && data.users ? data : { users: [], seasons: [], members: [], votes: [], runs: [], seq: 1 };
    this.d.questions = this.d.questions || []; this.d.answers = this.d.answers || [];
  }
  nid(p) { return p + (this.d.seq++); }
  getUserById(id) { return this.d.users.find(u => u.id === id) || null; }
  getUserByName(n) { n = String(n || '').trim().toLowerCase(); return this.d.users.find(u => u.username.toLowerCase() === n) || null; }
  getUserByEmail(e) { e = String(e || '').trim().toLowerCase(); return this.d.users.find(u => u.email === e) || null; }
  anyAdmin() { return this.d.users.some(u => u.isAdmin); }
  insertUser(u) { const x = { id: this.nid('u'), ...u }; this.d.users.push(x); return x; }
  updateUser(id, p) { Object.assign(this.getUserById(id), p); }
  upsertSimMax(uid, steps, at) { const a = (this.d.sim = this.d.sim || []), r = a.find(x => x.userId === uid); if (r) { r.steps = Math.max(r.steps, steps); r.at = at; } else a.push({ userId: uid, steps, at }); }
  getSim(uid) { const r = (this.d.sim || []).find(x => x.userId === uid); return r ? r.steps : 0; }
  listSimTop(n) { return [...(this.d.sim || [])].sort((a, b) => b.steps - a.steps).slice(0, n).map(r => ({ ...r, name: (this.getUserById(r.userId) || {}).displayName || '?' })); }
  listSteps(uid, from) { return (this.d.steps || []).filter(r => r.userId === uid && r.day >= from).map(r => ({ ...r })); }
  upsertStepsMax(uid, day, steps, at) { const a = (this.d.steps = this.d.steps || []), r = a.find(x => x.userId === uid && x.day === day); if (r) { r.steps = Math.max(r.steps, steps); r.at = at; } else a.push({ userId: uid, day, steps, at }); }
  getUserBySync(h) { return this.d.users.find(u => u.syncHash === h) || null; }
  insertAlliance(a) { const A = (this.d.alliances = this.d.alliances || []); const x = { id: this.nid('al'), ...a }; A.push(x); return x.id; }
  getAlliance(id) { return (this.d.alliances || []).find(a => a.id === id) || null; }
  listAlliancesFor(sid, uid) { return (this.d.alliances || []).filter(a => a.seasonId === sid && a.memberIds.includes(uid)); }
  countAlliancesBy(sid, uid) { return (this.d.alliances || []).filter(a => a.seasonId === sid && a.ownerId === uid).length; }
  insertAllianceMsg(m) { (this.d.amsgs = this.d.amsgs || []).push({ id: this.nid('am'), ...m }); }
  listAllianceMsgs(aid, n) { return (this.d.amsgs || []).filter(m => m.allianceId === aid).slice(-n); }
  countAllianceMsgs(aid) { return (this.d.amsgs || []).filter(m => m.allianceId === aid).length; }
  setEmote(sid, uid, e, at) { const m = this.d.members.find(x => x.seasonId === sid && x.userId === uid); if (m) { m.emote = e; m.emoteAt = at; } }
  insertNote(n) { (this.d.notes = this.d.notes || []).push({ id: this.nid('n'), reply: '', replyAt: null, ...n }); }
  listNotes(sid) { return (this.d.notes || []).filter(n => n.seasonId === sid).sort((a, b) => a.at - b.at).map(n => ({ ...n })); }
  replyNote(id, text, at) { const n = (this.d.notes || []).find(x => x.id === id); if (n) { n.reply = text; n.replyAt = at; } }
  getConfession(sid, uid) { return (this.d.confessions || []).find(c => c.seasonId === sid && c.userId === uid) || null; }
  deleteConfession(sid, uid) { this.d.confessions = (this.d.confessions || []).filter(c => !(c.seasonId === sid && c.userId === uid)); }
  upsertConfession(c) { const a = (this.d.confessions = this.d.confessions || []), i = a.findIndex(x => x.seasonId === c.seasonId && x.userId === c.userId); if (i >= 0) a[i] = c; else a.push(c); }
  listConfessions(sid) { return (this.d.confessions || []).filter(c => c.seasonId === sid).sort((a, b) => a.at - b.at).map(c => ({ ...c, name: (this.getUserById(c.userId) || {}).displayName || '?' })); }
  listSand(sid) { return (this.d.sand = this.d.sand || []).filter(m => m.seasonId === sid).sort((a, b) => a.at - b.at).map(m => ({ ...m, name: (this.getUserById(m.userId) || {}).displayName || '?' })); }
  addSand(m) { (this.d.sand = this.d.sand || []).push({ id: this.nid('x'), ...m }); }
  deleteSand(id) { this.d.sand = (this.d.sand || []).filter(m => m.id !== id); }
  listSeasons() { return this.d.seasons.map(s => ({ ...s })); }
  getSeason(id) { const s = this.d.seasons.find(x => x.id === id); return s ? { ...s } : null; }
  insertSeason(s) { const x = { id: this.nid('s'), ...s }; this.d.seasons.push(x); return { ...x }; }
  updateSeason(id, p) { Object.assign(this.d.seasons.find(x => x.id === id), p); }
  listUsers() { return this.d.users.filter(u => u.hash !== undefined).slice().sort((a, b) => a.displayName.localeCompare(b.displayName)); }
  _join(m) { const u = this.getUserById(m.userId) || {}; return { ...m, flameUntil: u.flameUntil || 0, name: u.displayName, username: u.username, email: u.email, look: cleanLook(u.look) }; }
  getMember(sid, uid) { const m = this.d.members.find(x => x.seasonId === sid && x.userId === uid); return m ? this._join(m) : null; }
  listMembers(sid) { return this.d.members.filter(x => x.seasonId === sid).sort((a, b) => a.roleAt - b.roleAt).map(m => this._join(m)); }
  upsertMember(m) {
    const i = this.d.members.findIndex(x => x.seasonId === m.seasonId && x.userId === m.userId);
    const row = { parting: '', victory: '', ...(i >= 0 ? this.d.members[i] : {}), seasonId: m.seasonId, userId: m.userId, role: m.role, roleAt: m.roleAt, pitch: m.pitch || '', pitchAt: m.pitchAt || null, color: m.color };
    if (i >= 0) this.d.members[i] = row; else this.d.members.push(row);
  }
  saveWords(sid, uid, parting, victory) { const m = this.d.members.find(x => x.seasonId === sid && x.userId === uid); if (m) { m.parting = parting; m.victory = victory; } }
  deleteMember(sid, uid) { this.d.members = this.d.members.filter(x => !(x.seasonId === sid && x.userId === uid)); }
  listVotes(sid) { return this.d.votes.filter(v => v.seasonId === sid).sort((a, b) => a.at - b.at); }
  deleteIdolVotes(sid) { this.d.votes = this.d.votes.filter(v => v.seasonId !== sid || !v.idol); }
  insertVote(v) { this.d.votes.push({ id: this.nid('v'), ...v }); }
  deleteVote(id) { this.d.votes = this.d.votes.filter(v => v.id !== id); }
  deleteVotes(sid, uid) { this.d.votes = this.d.votes.filter(v => v.seasonId !== sid || (uid != null && v.jurorId !== uid && v.finalistId !== uid)); }
  listQuestions(sid) { return this.d.questions.filter(q => q.seasonId === sid).sort((a, b) => a.at - b.at).map(q => ({ ...q })); }
  upsertQuestion(q) { const i = q.id ? this.d.questions.findIndex(x => x.id === q.id) : -1; if (i >= 0) this.d.questions[i] = { ...q }; else this.d.questions.push({ ...q, id: this.nid('q') }); }
  listAnswers(sid) { return this.d.answers.filter(a => a.seasonId === sid).sort((a, b) => a.at - b.at).map(a => ({ ...a })); }
  upsertAnswer(a) { const i = this.d.answers.findIndex(x => x.questionId === a.questionId && x.finalistId === a.finalistId); if (i >= 0) this.d.answers[i] = { ...a }; else this.d.answers.push({ ...a }); }
  deleteQA(sid, uid) {
    const gone = new Set(this.d.questions.filter(q => q.seasonId === sid && q.jurorId === uid).map(q => q.id));
    this.d.questions = this.d.questions.filter(q => !gone.has(q.id));
    this.d.answers = this.d.answers.filter(a => !gone.has(a.questionId) && !(a.seasonId === sid && a.finalistId === uid));
  }
  _inSeason(sid, uid) { if (!sid) return false; const se = this.d.seasons.find(x => x.id === sid); return !!(se && se.hostId === uid) || this.d.members.some(x => x.seasonId === sid && x.userId === uid); }
  insertCourse(uid, ms, sid) { (this.d.course = this.d.course || []).push({ userId: uid, ms, at: Date.now(), sid: sid || '' }); }
  courseBoard(n, sid, base) { const best = new Map(); for (const r of (this.d.course || [])) if (((r.sid || '') === (sid || '-') || !r.sid) && this._inSeason(base || sid, r.userId) && (!best.has(r.userId) || r.ms < best.get(r.userId))) best.set(r.userId, r.ms); return [...best].map(([id, ms]) => ({ name: (this.getUserById(id) || {}).displayName || '?', ms })).sort((a, b) => a.ms - b.ms).slice(0, n); }
  insertRun(uid, ms, sid) { this.d.runs.push({ userId: uid, ms, at: Date.now(), sid: sid || '' }); }
  leaderboard(n, sid, base) {
    const best = new Map();
    for (const r of this.d.runs) if (((r.sid || '') === (sid || '-') || !r.sid) && this._inSeason(base || sid, r.userId) && (!best.has(r.userId) || r.ms < best.get(r.userId))) best.set(r.userId, r.ms);
    return [...best].sort((a, b) => a[1] - b[1]).slice(0, n).map(([id, ms]) => ({ name: (this.getUserById(id) || {}).displayName || '?', ms }));
  }
}
