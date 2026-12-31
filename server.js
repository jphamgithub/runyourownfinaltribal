// Run Your Own Final Tribal — server
// Serves the 3D site from /public, keeps everything in a SQLite database (a local file,
// or a free hosted Turso database when DATABASE_URL is set), and emails results when a host ends a vote.
const express = require('express');
const bcrypt = require('bcryptjs');
const compression = require('compression');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { createClient } = require('@libsql/client');
const nodemailer = require('nodemailer');

(async () => {
  const E = await import('./public/engine.mjs');

  const PORT = process.env.PORT || 3000;
  const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
  const ADMINS = (process.env.ADMIN_USERNAME || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  const PROD = process.env.NODE_ENV === 'production';
  const SITE_URL = process.env.SITE_URL || 'https://www.runyourownfinaltribal.com';
  const SESSION_MS = 30 * 864e5;

  /* ---------- database ---------- */
  // DATABASE_URL = libsql://your-db.turso.io (with DATABASE_AUTH_TOKEN) for free hosting;
  // without it, a local file is used — fine on your own computer or on a host with a persistent disk.
  let url = process.env.DATABASE_URL;
  if (!url) { fs.mkdirSync(DATA_DIR, { recursive: true }); url = 'file:' + path.join(DATA_DIR, 'survivor.db'); }
  const db = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN });
  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, display_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE, hash TEXT NOT NULL, is_admin INTEGER NOT NULL DEFAULT 0,
      best_ms INTEGER, look TEXT, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS seasons (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, code TEXT NOT NULL, host_id TEXT,
      voting_open INTEGER NOT NULL DEFAULT 1, revealed INTEGER NOT NULL DEFAULT 0, reveal_order TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL, ended_at INTEGER, emailed_at INTEGER, email_note TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS members (
      season_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL, role_at INTEGER NOT NULL,
      pitch TEXT NOT NULL DEFAULT '', pitch_at INTEGER, color TEXT NOT NULL, PRIMARY KEY (season_id, user_id));
    CREATE TABLE IF NOT EXISTS votes (
      id TEXT PRIMARY KEY, season_id TEXT NOT NULL, juror_id TEXT NOT NULL,
      finalist_id TEXT NOT NULL, finalist_name TEXT NOT NULL, drawing TEXT, at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS votes_season ON votes(season_id);
    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY, season_id TEXT NOT NULL, juror_id TEXT NOT NULL, to_id TEXT, text TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS answers (
      question_id TEXT NOT NULL, season_id TEXT NOT NULL, finalist_id TEXT NOT NULL,
      text TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (question_id, finalist_id));
    CREATE TABLE IF NOT EXISTS runs (user_id TEXT NOT NULL, ms INTEGER NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS course (user_id TEXT NOT NULL, ms INTEGER NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS steps (user_id TEXT NOT NULL, day TEXT NOT NULL, steps INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, day));
    CREATE TABLE IF NOT EXISTS sim (user_id TEXT PRIMARY KEY, steps INTEGER NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS alliances (id TEXT PRIMARY KEY, season_id TEXT NOT NULL, name TEXT NOT NULL, owner_id TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS alliance_members (alliance_id TEXT NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY (alliance_id, user_id));
    CREATE TABLE IF NOT EXISTS alliance_msgs (id TEXT PRIMARY KEY, alliance_id TEXT NOT NULL, user_id TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS confessions (season_id TEXT NOT NULL, user_id TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (season_id, user_id));
    CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, season_id TEXT NOT NULL, from_id TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, reply TEXT, reply_at INTEGER);
    CREATE TABLE IF NOT EXISTS sand (id TEXT PRIMARY KEY, season_id TEXT NOT NULL, user_id TEXT NOT NULL, x REAL NOT NULL, z REAL NOT NULL, rot REAL NOT NULL, strokes TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS livechat (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, name TEXT NOT NULL, guest INTEGER NOT NULL DEFAULT 0, text TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS wordplays (user_id TEXT NOT NULL, seed TEXT NOT NULL, points INTEGER NOT NULL, words INTEGER NOT NULL, complete INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, PRIMARY KEY (user_id, seed));
    CREATE TABLE IF NOT EXISTS rangescores (user_id TEXT NOT NULL, mode TEXT NOT NULL, day TEXT NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, mode, day));
    CREATE TABLE IF NOT EXISTS wordstate (user_id TEXT PRIMARY KEY, reveals INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS rushsave (user_id TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, exp INTEGER NOT NULL);
  `);
  // Columns added after the first release: add them to databases that predate them.
  for (const [table, col] of [['wordstate', "daily TEXT NOT NULL DEFAULT ''"], ['livechat', "room TEXT NOT NULL DEFAULT 'hub'"], ['wordplays', "found TEXT NOT NULL DEFAULT ''"], ['runs', "season_id TEXT NOT NULL DEFAULT ''"], ['course', "season_id TEXT NOT NULL DEFAULT ''"], ['seasons', 'round INTEGER NOT NULL DEFAULT 0'], ['seasons', 'idol_active INTEGER NOT NULL DEFAULT 1'], ['seasons', 'idol_holder TEXT'], ['seasons', 'idol_found_by TEXT'], ['seasons', 'idol_found_at INTEGER'], ['votes', 'idol INTEGER NOT NULL DEFAULT 0'], ['seasons', "banner TEXT NOT NULL DEFAULT ''"], ['seasons', 'final_seats INTEGER NOT NULL DEFAULT 4'], ['users', 'flame_until INTEGER'], ['seasons', 'moon TEXT'], ['seasons', "weather TEXT NOT NULL DEFAULT 'clear'"], ['seasons', "show_voters INTEGER NOT NULL DEFAULT 0"], ['members', 'emote TEXT'], ['members', "parting TEXT NOT NULL DEFAULT ''"], ['members', "victory TEXT NOT NULL DEFAULT ''"], ['members', 'emote_at INTEGER'], ['users', 'step_goal INTEGER'], ['users', 'share_steps INTEGER NOT NULL DEFAULT 0'], ['users', 'sync_hash TEXT'], ['seasons', 'cases_open INTEGER NOT NULL DEFAULT 0'], ['seasons', "step_totals TEXT NOT NULL DEFAULT ''"], ['seasons', "cohosts TEXT NOT NULL DEFAULT '[]'"]]) {
    try { await db.execute(`ALTER TABLE ${table} ADD COLUMN ${col}`); }
    catch (e) { if (!/duplicate column/i.test(String(e.message))) throw e; }
  }
  const all = async (sql, ...args) => (await db.execute({ sql, args })).rows;
  const one = async (sql, ...args) => (await all(sql, ...args))[0] || null;
  const run = (sql, ...args) => db.execute({ sql, args });

  await run('DELETE FROM sessions WHERE exp < ?', Date.now());
  if (ADMINS.length) for (const u of await all('SELECT id, username FROM users')) await run('UPDATE users SET is_admin = ? WHERE id = ?', ADMINS.includes(String(u.username).toLowerCase()) ? 1 : 0, u.id);

  const newId = p => p + crypto.randomBytes(6).toString('hex');
  const user = r => r && { id: r.id, username: r.username, displayName: r.display_name, email: r.email, hash: r.hash, isAdmin: !!r.is_admin, bestMs: r.best_ms, look: r.look ? JSON.parse(r.look) : null, createdAt: r.created_at, stepGoal: r.step_goal || 10000, shareSteps: !!r.share_steps, syncHash: r.sync_hash || null };
  const season = r => r && { id: r.id, name: r.name, code: r.code, hostId: r.host_id, votingOpen: !!r.voting_open, revealed: !!r.revealed, revealOrder: JSON.parse(r.reveal_order), createdAt: r.created_at, endedAt: r.ended_at, emailedAt: r.emailed_at, emailNote: r.email_note,
    round: r.round || 0, idolActive: r.idol_active == null ? true : !!r.idol_active, idolHolder: r.idol_holder || null, idolFoundBy: r.idol_found_by || null, idolFoundAt: r.idol_found_at || null, banner: r.banner || '', finalSeats: r.final_seats || 4, moon: r.moon ? JSON.parse(r.moon) : null, weather: r.weather || 'clear', showVoters: !!r.show_voters, casesOpen: !!r.cases_open, stepTotals: r.step_totals || '', coHosts: (() => { try { return JSON.parse(r.cohosts || '[]'); } catch (e) { return []; } })() };
  const member = r => r && { seasonId: r.season_id, userId: r.user_id, role: r.role, roleAt: r.role_at, pitch: r.pitch, pitchAt: r.pitch_at, color: r.color, flameUntil: r.flame_until || 0, emote: r.emote || '', emoteAt: r.emote_at || 0, parting: r.parting || '', victory: r.victory || '', name: r.display_name, username: r.username, email: r.email, look: E.cleanLook(r.look ? JSON.parse(r.look) : null) };
  const vote = r => ({ id: r.id, seasonId: r.season_id, jurorId: r.juror_id, finalistId: r.finalist_id, finalistName: r.finalist_name, drawing: r.drawing, at: r.at, idol: !!r.idol });
  const MEMBER_SQL = 'SELECT m.*, u.display_name, u.username, u.email, u.look, u.flame_until FROM members m JOIN users u ON u.id = m.user_id';
  const SEASON_COLS = { name: 'name', code: 'code', votingOpen: 'voting_open', revealed: 'revealed', revealOrder: 'reveal_order', endedAt: 'ended_at', emailedAt: 'emailed_at', emailNote: 'email_note', round: 'round', idolActive: 'idol_active', idolHolder: 'idol_holder', idolFoundBy: 'idol_found_by', idolFoundAt: 'idol_found_at', banner: 'banner', finalSeats: 'final_seats', moon: 'moon', weather: 'weather', showVoters: 'show_voters', casesOpen: 'cases_open', stepTotals: 'step_totals', coHosts: 'cohosts' };
  const USER_COLS = { bestMs: 'best_ms', look: 'look', flameUntil: 'flame_until', stepGoal: 'step_goal', shareSteps: 'share_steps', syncHash: 'sync_hash', hash: 'hash' };
  const toCol = v => typeof v === 'boolean' ? +v : Array.isArray(v) || (v && typeof v === 'object') ? JSON.stringify(v) : v === undefined ? null : v;
  const patch = async (table, cols, id, p) => {
    const keys = Object.keys(p).filter(k => cols[k]);
    if (keys.length) await run(`UPDATE ${table} SET ${keys.map(k => cols[k] + ' = ?').join(', ')} WHERE id = ?`, ...keys.map(k => toCol(p[k])), id);
  };

  // The store the shared rules in engine.mjs talk to.
  const store = {
    getUserById: async id => user(await one('SELECT * FROM users WHERE id = ?', id)),
    getUserByName: async n => user(await one('SELECT * FROM users WHERE username = ?', String(n || '').trim())),
    getUserByEmail: async e => user(await one('SELECT * FROM users WHERE email = ?', String(e || '').trim().toLowerCase())),
    anyAdmin: async () => !!(await one('SELECT 1 FROM users WHERE is_admin = 1')),
    listUsers: async () => (await all('SELECT * FROM users ORDER BY display_name COLLATE NOCASE')).map(user),
    insertUser: async u => {
      const id = newId('u');
      await run('INSERT INTO users (id, username, display_name, email, hash, is_admin, best_ms, look, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
        id, u.username, u.displayName, u.email, u.hash, +u.isAdmin, u.bestMs || null, JSON.stringify(u.look || null), u.createdAt);
      return store.getUserById(id);
    },
    updateUser: (id, p) => patch('users', USER_COLS, id, p),
    listSeasons: async () => (await all('SELECT * FROM seasons')).map(season),
    getSeason: async id => season(await one('SELECT * FROM seasons WHERE id = ?', id)),
    insertSeason: async s => {
      const id = newId('s');
      await run('INSERT INTO seasons (id, name, code, host_id, voting_open, revealed, reveal_order, created_at, final_seats) VALUES (?,?,?,?,?,?,?,?,?)',
        id, s.name, s.code, s.hostId, +s.votingOpen, +s.revealed, '[]', s.createdAt, s.finalSeats || 4);
      return store.getSeason(id);
    },
    listSand: async sid => (await all('SELECT s.*, u.display_name FROM sand s JOIN users u ON u.id = s.user_id WHERE s.season_id = ? ORDER BY s.at', sid)).map(r => ({ id: r.id, seasonId: r.season_id, userId: r.user_id, x: r.x, z: r.z, rot: r.rot, strokes: JSON.parse(r.strokes), at: r.at, name: r.display_name })),
    addSand: m => run('INSERT INTO sand (id, season_id, user_id, x, z, rot, strokes, at) VALUES (?,?,?,?,?,?,?,?)', newId('x'), m.seasonId, m.userId, m.x, m.z, m.rot, JSON.stringify(m.strokes), m.at),
    deleteSand: id => run('DELETE FROM sand WHERE id = ?', id),
    updateSeason: (id, p) => patch('seasons', SEASON_COLS, id, p),
    getMember: async (sid, uid) => member(await one(MEMBER_SQL + ' WHERE m.season_id = ? AND m.user_id = ?', sid, uid)),
    listMembers: async sid => (await all(MEMBER_SQL + ' WHERE m.season_id = ? ORDER BY m.role_at', sid)).map(member),
    saveWords: (sid, uid, parting, victory) => run('UPDATE members SET parting = ?, victory = ? WHERE season_id = ? AND user_id = ?', parting, victory, sid, uid),
    upsertMember: m => run(`INSERT INTO members (season_id, user_id, role, role_at, pitch, pitch_at, color) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(season_id, user_id) DO UPDATE SET role = excluded.role, role_at = excluded.role_at, pitch = excluded.pitch, pitch_at = excluded.pitch_at, color = excluded.color`,
      m.seasonId, m.userId, m.role, m.roleAt, m.pitch || '', m.pitchAt || null, m.color),
    deleteMember: (sid, uid) => run('DELETE FROM members WHERE season_id = ? AND user_id = ?', sid, uid),
    listVotes: async sid => (await all('SELECT * FROM votes WHERE season_id = ? ORDER BY at', sid)).map(vote),
    insertVote: v => run('INSERT INTO votes (id, season_id, juror_id, finalist_id, finalist_name, drawing, at, idol) VALUES (?,?,?,?,?,?,?,?)',
      newId('v'), v.seasonId, v.jurorId, v.finalistId, v.finalistName, v.drawing, v.at, v.idol ? 1 : 0),
    deleteIdolVotes: sid => run('DELETE FROM votes WHERE season_id = ? AND idol = 1', sid),
    deleteVote: id => run('DELETE FROM votes WHERE id = ?', id),
    deleteVotes: (sid, uid) => uid == null ? run('DELETE FROM votes WHERE season_id = ?', sid)
      : run('DELETE FROM votes WHERE season_id = ? AND (juror_id = ? OR finalist_id = ?)', sid, uid, uid),
    listQuestions: async sid => (await all('SELECT * FROM questions WHERE season_id = ? ORDER BY at', sid))
      .map(r => ({ id: r.id, seasonId: r.season_id, jurorId: r.juror_id, toId: r.to_id, text: r.text, at: r.at })),
    upsertQuestion: x => x.id
      ? run('UPDATE questions SET to_id = ?, text = ?, at = ? WHERE id = ?', x.toId, x.text, x.at, x.id)
      : run('INSERT INTO questions (id, season_id, juror_id, to_id, text, at) VALUES (?,?,?,?,?,?)', newId('q'), x.seasonId, x.jurorId, x.toId, x.text, x.at),
    listAnswers: async sid => (await all('SELECT * FROM answers WHERE season_id = ? ORDER BY at', sid))
      .map(r => ({ questionId: r.question_id, seasonId: r.season_id, finalistId: r.finalist_id, text: r.text, at: r.at })),
    upsertAnswer: a => run(`INSERT INTO answers (question_id, season_id, finalist_id, text, at) VALUES (?,?,?,?,?)
      ON CONFLICT(question_id, finalist_id) DO UPDATE SET text = excluded.text, at = excluded.at`, a.questionId, a.seasonId, a.finalistId, a.text, a.at),
    deleteQA: async (sid, uid) => {
      const gone = await all('SELECT id FROM questions WHERE season_id = ? AND juror_id = ?', sid, uid);
      for (const g of gone) await run('DELETE FROM answers WHERE question_id = ?', g.id);
      await run('DELETE FROM questions WHERE season_id = ? AND juror_id = ?', sid, uid);
      await run('DELETE FROM answers WHERE season_id = ? AND finalist_id = ?', sid, uid);
    },
    upsertSimMax: (uid, steps, at) => run('INSERT INTO sim (user_id, steps, at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET steps = MAX(steps, excluded.steps), at = excluded.at', uid, steps, at),
    getSim: async uid => { const r = await one('SELECT steps FROM sim WHERE user_id = ?', uid); return r ? r.steps : 0; },
    listSimTop: async n => (await all('SELECT s.user_id, s.steps, u.display_name FROM sim s JOIN users u ON u.id = s.user_id ORDER BY s.steps DESC LIMIT ?', n)).map(r => ({ userId: r.user_id, steps: r.steps, name: r.display_name })),
    listSteps: async (uid, from) => (await all('SELECT * FROM steps WHERE user_id = ? AND day >= ? ORDER BY day', uid, from)).map(r => ({ userId: r.user_id, day: r.day, steps: r.steps, at: r.at })),
    upsertStepsMax: (uid, day, steps, at) => run('INSERT INTO steps (user_id, day, steps, at) VALUES (?,?,?,?) ON CONFLICT(user_id, day) DO UPDATE SET steps = MAX(steps, excluded.steps), at = excluded.at', uid, day, steps, at),
    getUserBySync: async h => user(await one('SELECT * FROM users WHERE sync_hash = ?', h)),
    insertAlliance: async a => { const id = newId('al'); await run('INSERT INTO alliances (id, season_id, name, owner_id, at) VALUES (?,?,?,?,?)', id, a.seasonId, a.name, a.ownerId, a.at); for (const u of a.memberIds) await run('INSERT INTO alliance_members (alliance_id, user_id) VALUES (?,?)', id, u); return id; },
    getAlliance: async id => { const r = await one('SELECT * FROM alliances WHERE id = ?', id); if (!r) return null; const m = await all('SELECT user_id FROM alliance_members WHERE alliance_id = ?', id); return { id: r.id, seasonId: r.season_id, name: r.name, ownerId: r.owner_id, memberIds: m.map(x => x.user_id) }; },
    listAlliancesFor: async (sid, uid) => { const rs = await all('SELECT a.* FROM alliances a JOIN alliance_members m ON m.alliance_id = a.id WHERE a.season_id = ? AND m.user_id = ? ORDER BY a.at', sid, uid); const out = []; for (const r of rs) { const m = await all('SELECT user_id FROM alliance_members WHERE alliance_id = ?', r.id); out.push({ id: r.id, seasonId: r.season_id, name: r.name, ownerId: r.owner_id, memberIds: m.map(x => x.user_id) }); } return out; },
    countAlliancesBy: async (sid, uid) => (await one('SELECT COUNT(*) AS n FROM alliances WHERE season_id = ? AND owner_id = ?', sid, uid)).n,
    insertAllianceMsg: m => run('INSERT INTO alliance_msgs (id, alliance_id, user_id, text, at) VALUES (?,?,?,?,?)', newId('am'), m.allianceId, m.userId, m.text, m.at),
    listAllianceMsgs: async (aid, n) => (await all('SELECT * FROM (SELECT * FROM alliance_msgs WHERE alliance_id = ? ORDER BY at DESC LIMIT ?) ORDER BY at', aid, n)).map(r => ({ id: r.id, allianceId: r.alliance_id, userId: r.user_id, text: r.text, at: r.at })),
    countAllianceMsgs: async aid => (await one('SELECT COUNT(*) AS n FROM alliance_msgs WHERE alliance_id = ?', aid)).n,
    setEmote: (sid, uid, e, at) => run('UPDATE members SET emote = ?, emote_at = ? WHERE season_id = ? AND user_id = ?', e, at, sid, uid),
    insertNote: n => run('INSERT INTO notes (id, season_id, from_id, text, at) VALUES (?,?,?,?,?)', newId('n'), n.seasonId, n.fromId, n.text, n.at),
    listNotes: async sid => (await all('SELECT * FROM notes WHERE season_id = ? ORDER BY at', sid)).map(r => ({ id: r.id, seasonId: r.season_id, fromId: r.from_id, text: r.text, at: r.at, reply: r.reply || '', replyAt: r.reply_at || null })),
    replyNote: (id, text, at) => run('UPDATE notes SET reply = ?, reply_at = ? WHERE id = ?', text, at, id),
    getConfession: async (sid, uid) => { const r = await one('SELECT * FROM confessions WHERE season_id = ? AND user_id = ?', sid, uid); return r && { seasonId: r.season_id, userId: r.user_id, text: r.text, at: r.at }; },
    deleteConfession: (sid, uid) => run('DELETE FROM confessions WHERE season_id = ? AND user_id = ?', sid, uid),
    upsertConfession: c => run('INSERT INTO confessions (season_id, user_id, text, at) VALUES (?,?,?,?) ON CONFLICT(season_id, user_id) DO UPDATE SET text = excluded.text, at = excluded.at', c.seasonId, c.userId, c.text, c.at),
    listConfessions: async sid => (await all('SELECT c.*, u.display_name FROM confessions c JOIN users u ON u.id = c.user_id WHERE c.season_id = ? ORDER BY c.at', sid)).map(r => ({ seasonId: r.season_id, userId: r.user_id, text: r.text, at: r.at, name: r.display_name })),
    insertCourse: (uid, ms, sid) => run('INSERT INTO course (user_id, ms, at, season_id) VALUES (?,?,?,?)', uid, ms, Date.now(), sid || ''),
    courseBoard: async (n, sid, base) => (await all('SELECT u.display_name name, MIN(r.ms) ms FROM course r JOIN users u ON u.id = r.user_id WHERE r.season_id IN (?, ?) AND (r.user_id IN (SELECT user_id FROM members WHERE season_id = ?) OR r.user_id IN (SELECT host_id FROM seasons WHERE id = ?)) GROUP BY r.user_id ORDER BY ms LIMIT ?', sid || '-', '', base || sid || '-', base || sid || '-', n)),
    insertRun: (uid, ms, sid) => run('INSERT INTO runs (user_id, ms, at, season_id) VALUES (?,?,?,?)', uid, ms, Date.now(), sid || ''),
    leaderboard: async (n, sid, base) => (await all('SELECT u.display_name name, MIN(r.ms) ms FROM runs r JOIN users u ON u.id = r.user_id WHERE r.season_id IN (?, ?) AND (r.user_id IN (SELECT user_id FROM members WHERE season_id = ?) OR r.user_id IN (SELECT host_id FROM seasons WHERE id = ?)) GROUP BY r.user_id ORDER BY ms LIMIT ?', sid || '-', '', base || sid || '-', base || sid || '-', n))
      .map(r => ({ name: r.name, ms: r.ms }))
  };

  /* ---------- email ---------- */
  let mailer = null;
  if (process.env.SMTP_URL) mailer = nodemailer.createTransport(process.env.SMTP_URL);
  else if (process.env.SMTP_HOST) mailer = nodemailer.createTransport({
    host: process.env.SMTP_HOST, port: +(process.env.SMTP_PORT || 587), secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
  });
  const FROM = process.env.MAIL_FROM || process.env.SMTP_USER || 'tribal-council@runyourownfinaltribal.com';

  async function emailResults(seasonId) {
    const s = await store.getSeason(seasonId);
    const batch = await E.resultsEmail(store, s, SITE_URL);
    let note;
    if (!mailer) note = 'Email isn\'t set up on the server yet (add the SMTP settings from the README), so nobody was emailed.';
    else {
      let ok = 0;
      for (const r of batch.recipients) {
        try { await mailer.sendMail({ from: FROM, to: r.email, subject: batch.subject, text: `Hi ${r.name},\n\n${batch.text}` }); ok++; }
        catch (e) { console.error('Email to', r.email, 'failed:', e.message); }
      }
      note = `Results emailed to ${ok} of ${batch.recipients.length} ${batch.recipients.length === 1 ? 'person' : 'people'}.`;
    }
    await store.updateSeason(s.id, { emailedAt: mailer ? Date.now() : null, emailNote: note });
  }

  /* ---------- passwords: scrypt for new hashes, bcrypt still accepted and upgraded on login ---------- */
  const SC = { N: 32768, r: 8, p: 3 };
  const scr = (pw, salt, n) => new Promise((ok, no) => crypto.scrypt(pw, salt, 32, { N: SC.N, r: SC.r, p: SC.p, maxmem: 128 * 1024 * 1024 }, (e, k) => e ? no(e) : ok(k)));
  const hashPw = async pw => { const salt = crypto.randomBytes(16); return `scrypt$${SC.N}$${SC.r}$${SC.p}$${salt.toString('base64')}$${(await scr(pw, salt)).toString('base64')}`; };
  const checkPw = async (pw, h) => {
    if (typeof h === 'string' && h.startsWith('scrypt$')) { const [, N, r, p, salt, key] = h.split('$'); if (+N !== SC.N || +r !== SC.r || +p !== SC.p) return false; const k = await scr(pw, Buffer.from(salt, 'base64')); const want = Buffer.from(key, 'base64'); return k.length === want.length && crypto.timingSafeEqual(k, want); }
    return bcrypt.compare(pw, h);
  };

  /* ---------- app ---------- */
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });

  const readCookie = (req, name) => {
    for (const part of (req.headers.cookie || '').split(';')) {
      const i = part.indexOf('=');
      if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
    }
    return null;
  };
  const currentUser = async req => {
    const t = readCookie(req, 'sid'); if (!t) return null;
    const s = await one('SELECT * FROM sessions WHERE token = ?', t);
    if (!s || s.exp < Date.now()) return null;
    return store.getUserById(s.user_id);
  };
  const startSession = async (res, u) => {
    const t = crypto.randomBytes(32).toString('hex');
    await run('INSERT INTO sessions (token, user_id, exp) VALUES (?,?,?)', t, u.id, Date.now() + SESSION_MS);
    res.cookie('sid', t, { httpOnly: true, sameSite: 'lax', secure: PROD, maxAge: SESSION_MS, path: '/' });
  };

  // Every API call answers with the fresh state for the caller.
  const handle = fn => async (req, res) => {
    if (req.method === 'POST' && !req.is('application/json')) return res.status(415).json({ error: 'Send JSON.' });
    try {
      const me = await currentUser(req);
      const who = await fn(req, res, me, req.body || {});
      const fresh = who === undefined ? (me && await store.getUserById(me.id)) : who;
      if (!fresh && req.query.watch) { const a = limited(req, 90, 'Too many tries — wait a few minutes.'); a.n++; }
      res.json(await E.stateFor(store, fresh, req.params.id || req.query.season || (req.body && req.body.season), req.query.watch));
    } catch (e) {
      if (e instanceof E.GameError) return res.status(e.status).json({ error: e.message });
      console.error(e);
      res.status(500).json({ error: 'Server error — try again.' });
    }
  };

  const attempts = new Map();
  const limited = (req, max, msg) => {
    const a = attempts.get(req.ip) || { n: 0, t: Date.now() };
    if (Date.now() - a.t > 15 * 60e3) { a.n = 0; a.t = Date.now(); }
    attempts.set(req.ip, a);
    if (a.n >= max) throw new E.GameError(msg, 429);
    return a;
  };

  app.get('/api/state', handle(() => undefined));

  // Checked before the challenge, so nobody wins the fire-making and then finds their username taken.
  app.post('/api/check-signup', handle(async (req, res, me, b) => { await E.validateSignup(b, store); }));

  app.post('/api/register', handle(async (req, res, me, b) => {
    limited(req, 20, 'Too many sign-ups from here — wait a few minutes.').n++;
    const v = await E.validateSignup(b, store);
    const hash = await hashPw(v.password);
    const u = await E.register(store, v, hash, b.challengeMs, { admin: ADMINS.length ? ADMINS.includes(v.username.toLowerCase()) : undefined });
    await startSession(res, u);
    return u;
  }));

  app.post('/api/login', handle(async (req, res, me, b) => {
    const a = limited(req, 10, 'Too many tries — wait 15 minutes and try again.');
    const u = (await store.getUserByName(b.username)) || (await store.getUserByEmail(b.username));
    const ok = u && await checkPw(String(b.password || ''), u.hash);
    if (!ok) { a.n++; throw new E.GameError('Wrong username or password.', 401); }
    attempts.delete(req.ip);
    if (!String(u.hash).startsWith('scrypt$')) { try { await store.updateUser(u.id, { hash: await hashPw(String(b.password)) }); } catch (e) { /* keep the old hash */ } }
    await startSession(res, u);
    return u;
  }));

  app.post('/api/logout', handle(async (req, res) => {
    const t = readCookie(req, 'sid');
    if (t) await run('DELETE FROM sessions WHERE token = ?', t);
    res.clearCookie('sid', { path: '/' });
    return null;
  }));

  app.post('/api/seasons/:id/moon', handle(async (req, res, me, b) => { await E.biteMoon(store, me, req.params.id, b.x, b.y); }));
  app.post('/api/seasons/:id/sand', handle(async (req, res, me, b) => { await E.addSand(store, me, req.params.id, b); }));
  app.post('/api/flame', handle(async (req, res, me) => { await E.igniteMe(store, me); }));
  app.post('/api/look', handle(async (req, res, me, b) => { await E.updateLook(store, me, b.look); }));
  // ---- live chat, one room per game: anyone can read, anyone can post (guests pick a nickname); admins can remove messages ----
  const ROOMS = new Set(['hub', 'tribal', 'steps', 'sim', 'shave', 'clip', 'romeo', 'zone', 'bag', 'polish', 'chess', 'words', 'ops', 'range']);
  const roomOf = v => (ROOMS.has(String(v || '')) || /^tribal:[A-Za-z0-9_-]{3,48}$/.test(String(v || '')) ? String(v) : 'hub');
  const lcRate = new Map();
  const lcRow = r => ({ id: r.id, name: r.name, guest: !!r.guest, text: r.text, at: r.at, mine: false });
  app.get('/api/livechat', async (req, res) => {
    try {
      const me = await currentUser(req), room = roomOf(req.query.room), after = Math.max(0, parseInt(req.query.after, 10) || 0);
      const rows = after ? await all('SELECT * FROM livechat WHERE room = ? AND id > ? ORDER BY id LIMIT 200', room, after) : (await all('SELECT * FROM livechat WHERE room = ? ORDER BY id DESC LIMIT 80', room)).reverse();
      const latest = (await one('SELECT MAX(id) AS m FROM livechat WHERE room = ?', room)).m || 0;
      res.set('Cache-Control', 'no-store');
      res.json({ messages: rows.map(r => ({ ...lcRow(r), mine: !!me && r.user_id === me.id })), latest, admin: !!(me && me.isAdmin), me: me ? me.displayName : null });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Server error.' }); }
  });
  app.post('/api/livechat', async (req, res) => {
    try {
      if (!req.is('application/json')) return res.status(415).json({ error: 'Send JSON.' });
      const me = await currentUser(req), b = req.body || {}, room = roomOf(b.room);
      const text = String(b.text || '').replace(/\s+/g, ' ').trim();
      if (!text) return res.status(400).json({ error: 'Write something first.' });
      if (text.length > 300) return res.status(400).json({ error: 'Keep it under 300 characters.' });
      let name = me ? me.displayName : String(b.name || '').replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, 20);
      if (!name || name.length < 2) return res.status(400).json({ error: 'Pick a nickname of at least 2 letters.' });
      const key = me ? me.id : 'ip:' + req.ip, now = Date.now(), a = lcRate.get(key) || { n: 0, t: now, last: 0, txt: '' };
      if (now - a.t > 60e3) { a.n = 0; a.t = now; }
      if (now - a.last < 1200 || ++a.n > 15) return res.status(429).json({ error: 'Slow down a little.' });
      if (a.txt === text && now - a.last < 20e3) return res.status(429).json({ error: 'You just said that.' });
      a.last = now; a.txt = text; lcRate.set(key, a);
      await run('INSERT INTO livechat (user_id, name, guest, text, at, room) VALUES (?,?,?,?,?,?)', me ? me.id : null, name, me ? 0 : 1, text, now, room);
      await run('DELETE FROM livechat WHERE room = ? AND id NOT IN (SELECT id FROM livechat WHERE room = ? ORDER BY id DESC LIMIT 500)', room, room);
      res.json({ ok: true });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Server error — try again.' }); }
  });
  app.post('/api/livechat/:id/remove', async (req, res) => {
    try {
      const me = await currentUser(req); if (!me || !me.isAdmin) return res.status(403).json({ error: 'Only the site admin can remove messages.' });
      await run('DELETE FROM livechat WHERE id = ?', parseInt(req.params.id, 10) || 0); res.json({ ok: true });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Server error.' }); }
  });
  // ---- Word Hunt: the score is worked out here from the words found, so nobody can post an invented number ----
  const WLm = (await import('./public/wordlogic.mjs')).WL, wRate = new Map();
  const wordBoard = async me => {
    const top = await all('SELECT u.display_name AS name, SUM(w.points) AS pts, COUNT(*) AS n, SUM(w.words) AS words FROM wordplays w JOIN users u ON u.id = w.user_id GROUP BY w.user_id ORDER BY pts DESC, n DESC LIMIT 25');
    let mine = null;
    if (me) { const r = await one('SELECT SUM(points) AS pts, COUNT(*) AS n, SUM(words) AS words FROM wordplays WHERE user_id = ?', me.id); if (r && r.n) { const above = await one('SELECT COUNT(*) AS c FROM (SELECT SUM(points) AS pts FROM wordplays GROUP BY user_id) WHERE pts > ?', r.pts); mine = { pts: r.pts, puzzles: r.n, words: r.words, rank: above.c + 1 }; } }
    return { board: top.map(r => ({ name: r.name, pts: r.pts, puzzles: r.n, words: r.words })), mine };
  };
  const rangeGap = new Map();
  app.get('/api/range', async (req, res) => {
    try {
      const me = await currentUser(req), md = req.query.mode === 'daily' ? 'daily' : 'classic', day = md === 'daily' ? String(req.query.day || '').slice(0, 10) : 'all';
      const top = await all('SELECT u.id AS id, u.display_name AS name, r.score AS score FROM rangescores r JOIN users u ON u.id = r.user_id WHERE r.mode = ? AND r.day = ? ORDER BY r.score DESC, r.at ASC LIMIT 25', md, day);
      let mine = null; if (me) { const r = await one('SELECT score FROM rangescores WHERE user_id = ? AND mode = ? AND day = ?', me.id, md, day); if (r) { const a = await one('SELECT COUNT(*) AS c FROM rangescores WHERE mode = ? AND day = ? AND score > ?', md, day, r.score); mine = { score: r.score, rank: a.c + 1 }; } }
      res.set('Cache-Control', 'no-store'); res.json({ board: top.map(r => ({ name: r.name, score: r.score, me: !!(me && me.id === r.id) })), mine });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Server error.' }); }
  });
  app.post('/api/range/score', async (req, res) => {
    try {
      const me = await currentUser(req); if (!me) return res.status(401).json({ error: 'Log in to put your score on the board.' });
      if (!req.is('application/json')) return res.status(415).json({ error: 'Send JSON.' });
      const b = req.body || {}, md = b.mode === 'daily' ? 'daily' : 'classic', score = Math.floor(Number(b.score)); let day = 'all';
      if (!Number.isFinite(score) || score < 0 || score > 3600) return res.status(400).json({ error: 'That score is not possible.' });
      if (md === 'daily') { day = String(b.day || ''); const t = Date.parse(day + 'T12:00:00Z'); if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(t) || Math.abs(Date.now() - t) > 2 * 86400000) return res.status(400).json({ error: 'Bad day.' }); }
      const nowMs = Date.now(); if (nowMs - (rangeGap.get(me.id) || 0) < 20000) return res.status(429).json({ error: 'Slow down a little.' }); rangeGap.set(me.id, nowMs);
      const cur = await one('SELECT score FROM rangescores WHERE user_id = ? AND mode = ? AND day = ?', me.id, md, day);
      if (!cur) await run('INSERT INTO rangescores (user_id, mode, day, score, at) VALUES (?, ?, ?, ?, ?)', me.id, md, day, score, nowMs);
      else if (score > cur.score) await run('UPDATE rangescores SET score = ?, at = ? WHERE user_id = ? AND mode = ? AND day = ?', score, nowMs, me.id, md, day);
      res.json({ ok: true });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Server error.' }); }
  });
  // ---- Tribe Rush: your camp (pearls, upgrades, bests) follows your login. Only plain numbers are kept, each clamped. ----
  const rushClean = o => {
    o = o && typeof o === 'object' ? o : {}; const n = (v, hi) => Math.max(0, Math.min(hi, Math.floor(Number(v)) || 0)), lv = o.lv && typeof o.lv === 'object' ? o.lv : {};
    return { best: n(o.best, 9e15), bestT: n(o.bestT, 86400), bestBoss: n(o.bestBoss, 999), runs: n(o.runs, 1e6), bosses: n(o.bosses, 1e5), pearls: n(o.pearls, 9e11), rev: n(o.rev, 1e9),
      lv: { crew: n(lv.crew, 8), arms: n(lv.arms, 8), shield: n(lv.shield, 5), luck: n(lv.luck, 8), haul: n(lv.haul, 8) } };
  };
  const rushMerge = (a, b) => {
    const hi = (x, y) => Math.max(x, y), pick = a.rev > b.rev || (a.rev === b.rev && a.pearls >= b.pearls) ? a : b;
    return { best: hi(a.best, b.best), bestT: hi(a.bestT, b.bestT), bestBoss: hi(a.bestBoss, b.bestBoss), runs: hi(a.runs, b.runs), bosses: hi(a.bosses, b.bosses), pearls: pick.pearls, rev: hi(a.rev, b.rev),
      lv: { crew: hi(a.lv.crew, b.lv.crew), arms: hi(a.lv.arms, b.lv.arms), shield: hi(a.lv.shield, b.lv.shield), luck: hi(a.lv.luck, b.lv.luck), haul: hi(a.lv.haul, b.lv.haul) } };
  };
  const rushGap = new Map();
  app.get('/api/rush', async (req, res) => {
    try {
      const me = await currentUser(req); res.set('Cache-Control', 'no-store'); if (!me) return res.json({ me: false, save: null });
      const r = await one('SELECT data FROM rushsave WHERE user_id = ?', me.id); let save = null; if (r) { try { save = rushClean(JSON.parse(r.data)); } catch (e) { save = null; } }
      res.json({ me: true, uid: crypto.createHash('sha256').update('rush' + me.id).digest('hex').slice(0, 12), save });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Server error.' }); }
  });
  app.post('/api/rush/save', async (req, res) => {
    try {
      const me = await currentUser(req); if (!me) return res.status(401).json({ error: 'Log in to keep your tribe across devices.' });
      if (!req.is('application/json')) return res.status(415).json({ error: 'Send JSON.' });
      const nowMs = Date.now(); if (nowMs - (rushGap.get(me.id) || 0) < 800) return res.status(429).json({ error: 'Slow down a little.' }); rushGap.set(me.id, nowMs);
      let inc = rushClean((req.body || {}).save); const r = await one('SELECT data FROM rushsave WHERE user_id = ?', me.id);
      if (r) { try { inc = rushMerge(inc, rushClean(JSON.parse(r.data))); } catch (e) { /* keep incoming */ } }
      await run('INSERT INTO rushsave (user_id, data, at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, at = excluded.at', me.id, JSON.stringify(inc), nowMs);
      res.json({ ok: true, save: inc });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Server error.' }); }
  });
  app.get('/api/words', async (req, res) => {
    try { res.set('Cache-Control', 'no-store'); res.json(await wordBoard(await currentUser(req))); } catch (e) { console.error(e); res.status(500).json({ error: 'Server error.' }); }
  });
  app.get('/api/words/progress', async (req, res) => {
    try {
      const me = await currentUser(req); if (!me) return res.status(401).json({ error: 'Log in to keep your trail across devices.' });
      const rows = await all('SELECT seed, found FROM wordplays WHERE user_id = ?', me.id), st = await one('SELECT reveals, daily FROM wordstate WHERE user_id = ?', me.id); let daily = null; try { daily = st && st.daily ? JSON.parse(st.daily) : null; } catch (e) { daily = null; }
      res.set('Cache-Control', 'no-store'); res.json({ daily, plays: rows.map(r => ({ seed: r.seed, found: String(r.found || '').split(' ').filter(Boolean) })), reveals: st ? st.reveals : 0 });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Server error.' }); }
  });
  app.post('/api/words/state', async (req, res) => {
    try {
      const me = await currentUser(req); if (!me) return res.status(401).json({ error: 'Log in first.' });
      if (!req.is('application/json')) return res.status(415).json({ error: 'Send JSON.' });
      const n = Math.max(0, Math.min(99, parseInt((req.body || {}).reveals, 10) || 0));
      const dl = (req.body || {}).daily || {}, ds = v => String(v || '').slice(0, 10).replace(/[^0-9-]/g, ''), dn = v => Math.max(0, Math.min(99999, parseInt(v, 10) || 0));
      const daily = JSON.stringify({ day: ds(dl.day), last: ds(dl.last), today: dn(dl.today), streak: dn(dl.streak), pts: Math.min(999999, dn(dl.pts)), pat: Math.max(0, parseInt(dl.pat, 10) || 0), dw: dn(dl.dw), d3: dn(dl.d3), paid: ['clear', 'words', 'star3'].reduce((a, k) => (dl.paid && dl.paid[k] ? Object.assign(a, { [k]: 1 }) : a), {}) });
      await run('INSERT INTO wordstate (user_id, reveals, daily) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET reveals = excluded.reveals, daily = excluded.daily', me.id, n, daily); res.json({ ok: true, reveals: n });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Server error.' }); }
  });
  app.post('/api/words/play', async (req, res) => {
    try {
      const me = await currentUser(req); if (!me) return res.status(401).json({ error: 'Log in to put your score on the board.' });
      if (!req.is('application/json')) return res.status(415).json({ error: 'Send JSON.' });
      const b = req.body || {}, seed = String(b.seed || ''), found = Array.isArray(b.found) ? b.found.slice(0, 200).map(w => String(w).toLowerCase()) : [];
      if (!WLm.valid(seed)) return res.status(400).json({ error: 'Unknown puzzle.' });
      const now = Date.now(), a = wRate.get(me.id) || { n: 0, t: now }; if (now - a.t > 60e3) { a.n = 0; a.t = now; } wRate.set(me.id, a); if (++a.n > 40) return res.status(429).json({ error: 'Slow down a little.' });
      const old = await one('SELECT points, found FROM wordplays WHERE user_id = ? AND seed = ?', me.id, seed);
      const union = [...new Set(found.concat(old && old.found ? String(old.found).split(' ').filter(Boolean) : []))], sc = WLm.score(seed, union), txt = union.join(' ').slice(0, 2500);
      if (!old) await run('INSERT INTO wordplays (user_id, seed, points, words, complete, at, found) VALUES (?,?,?,?,?,?,?)', me.id, seed, sc.points, sc.words, +sc.complete, now, txt);
      else if (sc.points > old.points || txt.length > String(old.found || '').length) await run('UPDATE wordplays SET points = ?, words = ?, complete = ?, at = ?, found = ? WHERE user_id = ? AND seed = ?', Math.max(sc.points, old.points), sc.words, +sc.complete, now, txt, me.id, seed);
      res.json({ ...(await wordBoard(me)), saved: sc });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Server error — try again.' }); }
  });
  const chatRate = new Map();
  const handleJ = fn => async (req, res) => {   // chat endpoints answer with chat data, not the whole state
    try {
      const me = await currentUser(req); if (!me) return res.status(401).json({ error: 'Log in first.' });
      if (req.method === 'POST') { const k = me.id, a = chatRate.get(k) || { n: 0, t: Date.now() }; if (Date.now() - a.t > 60e3) { a.n = 0; a.t = Date.now(); } chatRate.set(k, a); if (++a.n > 40) throw new E.GameError('Slow down a little.', 429); }
      res.json(await fn(me, req.body || {}, req));
    } catch (e) {
      if (e instanceof E.GameError) return res.status(e.status).json({ error: e.message });
      console.error(e); res.status(500).json({ error: 'Server error — try again.' });
    }
  };
  app.get('/api/seasons/:id/alliances', handleJ((me, b, req) => E.allianceView(store, me, req.params.id)));
  app.get('/api/seasons/:id/presence', handleJ((me, b, req) => E.beat(store, me, req.params.id, req.query)));
  // ---- step simulator (the joke house) ----
  app.get('/api/sim', async (req, res) => {   // the leaderboard is public; your own count shows when you are logged in
    try { res.json(await E.simView(store, await currentUser(req))); } catch (e) { console.error(e); res.status(500).json({ error: 'Server error.' }); }
  });
  app.post('/api/sim', handleJ(async (me, b) => { await E.simSave(store, me, b.steps); return E.simView(store, me); }));
  // ---- step tracker (off unless ENABLE_STEPS=1) ----
  if (process.env.ENABLE_STEPS === '1') {
  app.get('/api/steps', handleJ(async (me, b, req) => { const t = String(req.query.today || ''); return { view: await E.stepsView(store, me, t), board: await E.stepsBoard(store, me, t) }; }));
  app.post('/api/steps/prefs', handleJ(async (me, b, req) => { await E.setStepPrefs(store, me, b); const t = String(req.query.today || ''); return { view: await E.stepsView(store, await store.getUserById(me.id), t), board: await E.stepsBoard(store, await store.getUserById(me.id), t) }; }));
  app.post('/api/steps/token', handleJ(async me => {   // shown once; only a hash is kept
    const token = crypto.randomBytes(24).toString('hex');
    await store.updateUser(me.id, { syncHash: crypto.createHash('sha256').update(token).digest('hex') });
    return { token };
  }));
  const syncRate = new Map();
  app.post('/api/steps/sync', async (req, res) => {   // called by the iPhone Shortcut — no cookie, the personal token is the key
    try {
      const b = req.body || {}, token = String(b.token || (req.get('authorization') || '').replace(/^Bearer\s+/i, '') || '');
      if (!/^[0-9a-f]{48}$/.test(token)) return res.status(401).json({ error: 'Missing or wrong token.' });
      const h = crypto.createHash('sha256').update(token).digest('hex'), r = syncRate.get(h) || { n: 0, t: Date.now() };
      if (Date.now() - r.t > 3600e3) { r.n = 0; r.t = Date.now(); } syncRate.set(h, r); if (++r.n > 120) return res.status(429).json({ error: 'Too many syncs this hour.' });
      const u = await store.getUserBySync(h); if (!u) return res.status(401).json({ error: 'That token was replaced — make a new one in the app.' });
      const n = await E.recordSteps(store, u, b.days || { day: b.day, steps: b.steps });
      res.json({ ok: true, recorded: n });
    } catch (e) {
      if (e instanceof E.GameError) return res.status(e.status).json({ error: e.message });
      console.error(e); res.status(500).json({ error: 'Server error.' });
    }
  });
  }
  app.post('/api/seasons/:id/alliances', handleJ(async (me, b, req) => { await E.createAlliance(store, me, req.params.id, b.name, b.ids); return E.allianceView(store, me, req.params.id); }));
  app.post('/api/seasons/:id/alliances/:aid/say', handleJ(async (me, b, req) => { await E.sayInAlliance(store, me, req.params.id, req.params.aid, b.text); return E.allianceView(store, me, req.params.id); }));
  app.post('/api/seasons/:id/emote', handle(async (req, res, me, b) => { await E.sendEmote(store, me, req.params.id, b.e); }));
  app.post('/api/seasons/:id/notes', handle(async (req, res, me, b) => { await E.sendHostNote(store, me, req.params.id, b.text); }));
  app.post('/api/seasons/:id/notes/:nid/reply', handle(async (req, res, me, b) => { await E.replyHostNote(store, me, req.params.id, req.params.nid, b.text); }));
  app.post('/api/seasons/:id/confession', handle(async (req, res, me, b) => { await E.saveConfession(store, me, req.params.id, b.text); }));
  app.post('/api/course', handle(async (req, res, me, b) => { await E.recordCourse(store, me, b.ms, req.query.season || b.season); }));
  app.post('/api/challenge', handle(async (req, res, me, b) => { await E.recordRun(store, me, b.ms, req.query.season || b.season); }));
  app.post('/api/seasons', handle(async (req, res, me, b) => { req.query.season = (await E.createSeason(store, me, b.name, b.seats, !!b.bots)).id; }));
  app.post('/api/join', handle(async (req, res, me, b) => { req.query.season = await E.joinByCode(store, me, b.code, b.watch ? 'spectator' : 'jury'); }));
  app.post('/api/seasons/:id/join', handle(async (req, res, me, b) => { await E.joinSeason(store, me, req.params.id, b.code); }));
  app.post('/api/seasons/:id/pitch', handle(async (req, res, me, b) => { await E.savePitch(store, me, req.params.id, b.text, b.parting, b.victory); }));
  app.post('/api/seasons/:id/question', handle(async (req, res, me, b) => { await E.askQuestion(store, me, req.params.id, b.text, b.toId); }));
  app.post('/api/seasons/:id/jurorwords', handle(async (req, res, me, b) => { await E.saveJurorWords(store, me, req.params.id, b.text); }));
  app.post('/api/seasons/:id/answer', handle(async (req, res, me, b) => { await E.answerQuestion(store, me, req.params.id, b.questionId, b.text); }));
  app.post('/api/seasons/:id/myseat', handle(async (req, res, me, b) => { await E.setMySeat(store, me, req.params.id, b.role); }));
  app.post('/api/seasons/:id/banner', handle(async (req, res, me) => { await E.setBanner(store, me, req.params.id, (req.body || {}).text); }));
  app.post('/api/seasons/:id/idol/claim', handle(async (req, res, me) => { await E.claimIdol(store, me, req.params.id); }));
  app.post('/api/seasons/:id/idol/give', handle(async (req, res, me, b) => { await E.giveIdol(store, me, req.params.id, b.userId); }));
  app.post('/api/seasons/:id/vote', handle(async (req, res, me, b) => { await E.castVote(store, me, req.params.id, b.finalistId, b.drawing, !!b.change); }));
  app.post('/api/seasons/:id/host/:action', handle(async (req, res, me, b) => {
    const r = await E.hostAction(store, me, req.params.id, req.params.action, b);
    if (r.email) await emailResults(req.params.id);
  }));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'That request was garbled — try again.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That upload is too large.' });
    next(err);
  });

  app.get('/healthz', (req, res) => res.send('ok'));

  const pub = path.join(__dirname, 'public');
  app.use(express.static(pub, {
    extensions: ['html'],
    setHeaders: (res, p) => {
      if (p.endsWith('.mjs')) res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
      // code and pages are revalidated every visit (cheap 304s thanks to ETag); icons and images can sit in the cache
      res.setHeader('Cache-Control', /\.(png|ico|svg|webp|jpg|woff2?)$/.test(p) ? 'public, max-age=604800' : 'no-cache');
    }
  }));
  app.get('/', (req, res) => { res.setHeader('Cache-Control', 'no-cache'); res.sendFile(path.join(pub, 'index.html')); });
  app.use((req, res) => { res.status(404).sendFile(path.join(pub, '404.html')); });

  const httpServer = app.listen(PORT, () => console.log(`Run Your Own Final Tribal is live on http://localhost:${PORT}${mailer ? '' : '  (email not configured)'}`));
  require('./ops-server.js')(httpServer, (await import('./public/ops-sim.mjs')).OPS);   // Pocket Ops multiplayer
})();
