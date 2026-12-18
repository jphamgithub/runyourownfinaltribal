/* Bag Crawler: a push-your-luck dungeon crawl. Everything lives in a bag you pull from blind.
   Self-contained: own DOM, own storage key, no shared state with the other games. */
export function createBag(env) {
  const { onExit } = env;
  const KEY = 'ryoft-bag-best';
  const WCAP = 16, MAXASC = 5;
  const rnd = n => (Math.random() * n) | 0;
  // Dungeon layout is seeded (same seed = same doors, foes and loot); token pulls are always truly random.
  const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const mul = a => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pickR = (r, a) => a[(r() * a.length) | 0];
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const best = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const putBest = b => { try { localStorage.setItem(KEY, JSON.stringify(b)); } catch (e) { /* ignore */ } };
  function saveBest(score, depth, alive) {
    const b = best(); let nb = false;
    if (G.daily) { const dd = b.daily && b.daily.date === G.daily ? b.daily.score : 0; if (score > dd) { b.daily = { date: G.daily, score }; nb = true; } }
    else { if (score > (b.score || 0)) { b.score = score; nb = true; } }
    b.depth = Math.max(b.depth || 0, depth);
    if (alive && G.bosses >= 1 && G.asc >= (b.asc || 0) && G.asc < MAXASC) b.asc = G.asc + 1;
    putBest(b); return nb;
  }
  const TOK = { r: 'Strength', g: 'Agility', b: 'Magic', w: 'Wound', f: 'Fatigue', t: 'Treasure' };
  const tok = (k, extra = '') => `<i class="bt ${k} ${extra}" title="${TOK[k]}"></i>`;
  const toks = (arr, extra) => arr.map(k => tok(k, extra)).join('');
  const ICON = { r: '🔴', g: '🟢', b: '🔵' };
  const TY = { phys: '⚔️ physical', magic: '✨ magic', sneak: '🗡️ sneak' };

  const ITEMS = [
    { n: 'Rusty Sword', e: '🗡️', d: '+2 red. Attacks hit +1.', add: { r: 2 }, atk: 1 },
    { n: 'Hand Axe', e: '🪓', d: '+3 red.', add: { r: 3 } },
    { n: 'Twin Daggers', e: '🔪', d: '+1 red, +2 green.', add: { r: 1, g: 2 } },
    { n: 'Fleet Boots', e: '🥾', d: '+2 green. Fleeing costs 1 less.', add: { g: 2 }, flee: 1 },
    { n: 'Apprentice Staff', e: '🪄', d: '+2 blue. Spells hit +1.', add: { b: 2 }, sp: 1 },
    { n: 'Spellbook', e: '📕', d: '+3 blue.', add: { b: 3 } },
    { n: 'Buckler', e: '🛡️', d: '+1 green. Armor 1: every hit hurts 1 less.', add: { g: 1 }, arm: 1 },
    { n: 'Heavy Plate', e: '🥋', d: 'Armor 2, but adds 2 fatigue to the bag.', add: { f: 2 }, arm: 2 },
    { n: 'Berserker Rage', e: '😡', d: '+3 red, but adds 2 wounds.', add: { r: 3, w: 2 } },
    { n: 'Vampire Fang', e: '🦷', d: '+1 red. Heal 1 wound for each kill.', add: { r: 1 }, leech: 1 },
    { n: 'Iron Lungs', e: '🫁', d: 'You can hold 1 more junk token before you stumble.', stumble: 1 },
    { n: 'Deep Pockets', e: '🎒', d: 'Pull 1 more token per turn.', grab: 1 },
    { n: 'Healing Salve', e: '🧴', d: 'Heal 3 wounds right now.', heal: 3 },
    { n: 'Prism Charm', e: '💎', d: '+1 of each colour.', add: { r: 1, g: 1, b: 1 } },
    { n: 'Cursed Crown', e: '👑', d: '+2 of every colour... and 2 dead-weight treasure.', add: { r: 2, g: 2, b: 2, t: 2 } },
  ];
  // weak = takes x1.5 from that damage type, res = takes x0.5
  const FOES = [
    { n: 'Cave Rat', e: '🐀', hp: 5, dmg: 1, from: 1, weak: 'sneak' }, { n: 'Bat Swarm', e: '🦇', hp: 4, dmg: 1, flurry: 1, from: 1, weak: 'magic', res: 'sneak' }, { n: 'Slime', e: '🫧', hp: 9, dmg: 1, sticky: 1, from: 1, weak: 'magic', res: 'phys' },
    { n: 'Skeleton', e: '💀', hp: 8, dmg: 2, arm: 1, from: 3, weak: 'phys', res: 'sneak' }, { n: 'Goblin', e: '👺', hp: 8, dmg: 2, from: 3, weak: 'sneak' }, { n: 'Web Spider', e: '🕷️', hp: 8, dmg: 2, sticky: 1, from: 3, weak: 'phys' },
    { n: 'Ghost', e: '👻', hp: 9, dmg: 2, from: 6, weak: 'magic', res: 'phys' }, { n: 'Ogre', e: '🧌', hp: 17, dmg: 3, from: 6, weak: 'sneak', res: 'magic' },
  ];
  const BOSSES = [
    { n: 'Goblin King', e: '🤴', hp: 18, dmg: 2, arm: 1, boss: 1, weak: 'sneak' }, { n: 'Bone Dragon', e: '🐉', hp: 32, dmg: 3, arm: 2, boss: 1, weak: 'magic', res: 'phys' }, { n: 'The Hollow Lich', e: '🧙', hp: 50, dmg: 5, arm: 2, sticky: 1, boss: 1, weak: 'phys', res: 'magic' },
  ];
  const ASC = ['Standard dungeon.', 'Foes have 20% more HP.', 'You start with 2 fatigue in the bag.', 'Every foe hits 1 harder.', 'Campfires heal only 2 wounds.', 'You pull 1 fewer token and stumble 1 junk sooner.'];

  /* ---------- state ---------- */
  let root, main, bar, vw, G, view = 'menu', running = false, lastView = null;
  let mode = 'free', ascSel = 0, tips = (() => { try { return localStorage.getItem('ryoft-bag-tips') !== 'off'; } catch (e) { return true; } })();
  const sum = f => G.items.reduce((a, i) => a + (i[f] || 0), 0);
  const count = (arr, k) => arr.filter(x => x === k).length;
  const total = () => G.bag.length + G.spent.length + G.tray.length;
  const wounds = () => count(G.bag, 'w') + count(G.spent, 'w') + count(G.tray, 'w');
  const gold = () => count(G.bag, 't') + count(G.spent, 't') + count(G.tray, 't');
  const stumbleAt = () => 4 + sum('stumble') - (G.asc >= 5 ? 1 : 0);
  const grabMax = () => 7 + sum('grab') - (G.asc >= 5 ? 1 : 0);
  const mult = () => 1 + 0.25 * G.asc;
  const scoreOf = alive => Math.round(((alive ? gold() * 10 : 0) + G.depth * 5 + G.bosses * 20) * mult());
  const R = salt => mul(hashStr(`${G.seed}:${G.depth}:${salt}`));
  function addTokens(add) { Object.entries(add || {}).forEach(([k, n]) => { for (let i = 0; i < n; i++) G.bag.push(k); }); }
  function removeKind(k, n) { let c = 0; for (const arr of [G.bag, G.spent]) { for (let i = arr.length - 1; i >= 0 && c < n; i--) if (arr[i] === k) { arr.splice(i, 1); c++; } } return c; }
  function giveItem(it) { G.items.push(it); addTokens(it.add); if (it.heal) removeKind('w', it.heal); }
  const heal = n => { removeKind('w', n); if (G && view === 'fight') fx('heal', { n }); };
  const threeItems = r => { const p = ITEMS.slice(), o = []; while (o.length < 3) o.push(p.splice((r() * p.length) | 0, 1)[0]); return o; };
  function newRun(cls) {
    const C = CLASSES[cls], daily = mode === 'daily' ? today() : null;
    G = { depth: 1, cls, asc: ascSel, daily, seed: daily ? 'daily-' + daily : String(Math.random()), phase: 'pull', bag: [], spent: [], tray: [], items: [{ n: C.n, ...C.pas }], enemy: null, log: [], dodge: false, stun: false, bosses: 0, doors: [], done: false,
      stats: { pulls: 0, junk: 0, expJunk: 0, stumbles: 0, dealt: 0, taken: 0, fights: 0, turns: 0, moves: {}, biggest: 0 } };
    addTokens(C.start); if (G.asc >= 2) addTokens({ f: 2 });
    nextDoors();
  }
  const log = t => { G.log.unshift(t); G.log = G.log.slice(0, 4); };

  /* ---------- rooms ---------- */
  function nextDoors() {
    G.phase = 'pull'; G.tray = []; G.bag = G.bag.concat(G.spent); G.spent = [];
    if (G.depth % 5 === 0) G.doors = [{ k: 'boss' }]; else {
      const r = R('doors'), pool = ['fight', 'fight', 'fight', 'chest', 'shop', 'camp', 'shrine'], d = []; let guard = 0;
      while (d.length < 3 && guard++ < 60) { const k = pickR(r, pool); if (d.filter(x => x.k === k).length < (k === 'fight' ? 2 : 1)) d.push({ k }); }
      if (!d.some(x => x.k === 'fight')) d[0] = { k: 'fight' };
      G.doors = d;
    }
    view = 'doors'; render();
  }
  function startFight(boss) {
    const dep = G.depth, r = R('foe');
    const base = boss ? BOSSES[(dep / 5 - 1) % 3] : pickR(r, FOES.filter(f => f.from <= dep));
    const sc = boss ? Math.floor((dep - 5) / 15) * 8 : 0;
    let hp = base.hp + Math.floor(dep * (boss ? 0.5 : 0.9)) + sc; if (G.asc >= 1) hp = Math.ceil(hp * 1.2);
    G.enemy = { ...base, hp, dmg: base.dmg + Math.floor(dep / (boss ? 8 : 4)) + (G.asc >= 3 ? 1 : 0), arm: base.arm || 0 };
    G.enemy.max = G.enemy.hp; G.enemy.turn = 0; G.enemy.intent = intentAt(G.enemy, 0); G.spent = []; G.tray = []; G.phase = 'pull'; G.stun = false; G.dodge = false; G.log = [];
    log(boss ? `${base.e} ${base.n} blocks the stairs.` : `${base.e} A ${base.n} lunges out of the dark.`); view = 'fight'; render();
  }
  // Enemies follow a visible three-beat pattern (light, light, heavy) and grow bolder the longer a fight drags on.
  const intentAt = (e, k) => { const d = e.dmg, plan = e.boss ? [d, d + 1, d + 3] : [d, d, d + 2], t = e.turn + k; return plan[t % 3] + Math.floor(t / 5); };
  const strike = (e, intent) => { const hits = e.flurry ? 2 : 1, per = e.flurry ? Math.ceil(intent / 2) : intent, w = Math.max(e.boss ? 1 : 0, per - sum('arm') - (e.sticky ? 1 : 0)); return { hits, per, w, total: w * hits, fat: e.sticky && (e.boss || per - sum('arm') > 0) ? 1 : 0 }; };

  /* ---------- fighting: pull first, then choose a move (Yahtzee style) ---------- */
  const CLASSES = {
    fighter: { n: 'Fighter', e: '⚔️', start: { r: 6, g: 3, b: 2 }, pas: { atk: 1 }, blurb: 'Starts with lots of 🔴. All weapon attacks hit +1.' },
    wizard: { n: 'Wizard', e: '🧙', start: { r: 2, g: 3, b: 6 }, pas: { sp: 1 }, blurb: 'Starts with lots of 🔵. All spells hit +1.' },
    thief: { n: 'Thief', e: '🥷', start: { r: 2, g: 6, b: 3 }, pas: { flee: 1, grab: 1 }, blurb: 'Starts with lots of 🟢. Pull 1 extra token, flee for 1 less.' },
  };
  const dmgVs = (e, base, type, pierce) => { let d = base; if (e.weak === type) d = Math.ceil(d * 1.5); if (e.res === type) d = Math.floor(d * 0.5); if (!pierce) d -= e.arm; return Math.max(1, d); };
  const tagOf = (e, type) => e.weak === type ? ' (WEAK)' : e.res === type ? ' (resisted)' : '';
  function hit(e, base, type, pierce) { const d = dmgVs(e, base, type, pierce); e.hp -= d; G.stats.dealt += d; G.stats.biggest = Math.max(G.stats.biggest, d); fx(type === 'magic' ? 'cast' : 'atk', { d, type, weak: e.weak === type, res: e.res === type }); return d; }
  const atk = (id, n, em, c, base, type, o = {}) => ({ id, n, e: em, c, type,
    d: () => { const v = G && G.enemy ? dmgVs(G.enemy, base(), type, o.pierce) : base(); return `${v} ${TY[type].split(' ')[1]} dmg${o.pierce ? ', ignores armor' : ''}${o.note ? ', ' + o.note : ''}${G && G.enemy ? tagOf(G.enemy, type) : ''}`; },
    run: e => { const v = hit(e, base(), type, o.pierce); log(`${n}: ${v} damage${tagOf(e, type)}.${o.after ? ' ' + o.after() : ''}`); } });
  const MOVES = [
    atk('strike', 'Strike', '⚔️', () => ({ r: 2 }), () => 3 + sum('atk'), 'phys'),
    atk('power', 'Power Strike', '🔨', () => ({ r: 3 }), () => 6 + sum('atk'), 'phys'),
    atk('cast', 'Cast', '✨', () => ({ b: 2 }), () => 4 + sum('sp'), 'magic', { pierce: 1 }),
    { id: 'dodge', n: 'Dodge', e: '💨', c: () => ({ g: 2 }), d: () => 'avoid the next hit', run: () => { G.dodge = true; fx('dodge'); log('You ready yourself to slip the blow.'); } },
    { id: 'flee', n: 'Flee', e: '🏃', c: () => ({ g: Math.max(1, 3 - sum('flee')) }), d: () => 'leave, no loot', run: () => { log('You bolt for the stairs.'); G.depth++; nextDoors(); return 'left'; } },
    atk('cleave', 'Cleave', '🪓', () => ({ r: 4 }), () => 10 + sum('atk'), 'phys'),
    atk('bash', 'Shield Bash', '🛡️', () => ({ r: 2, g: 1 }), () => 3 + sum('atk'), 'phys', { note: 'foe loses its attack', after: () => { G.stun = true; return 'It reels.'; } }),
    { id: 'wind', n: 'Second Wind', e: '😤', c: () => ({ r: 2, b: 1 }), d: () => 'heal 3 wounds', run: () => { heal(3); log('You breathe through the pain. Heal 3.'); } },
    atk('surge', 'Arcane Surge', '🌩️', () => ({ b: 3 }), () => 8 + sum('sp'), 'magic', { pierce: 1 }),
    atk('nova', 'Frost Nova', '❄️', () => ({ b: 2, g: 1 }), () => 3 + sum('sp'), 'magic', { pierce: 1, note: 'foe loses its attack', after: () => { G.stun = true; return 'It freezes solid.'; } }),
    { id: 'mend', n: 'Mend', e: '💚', c: () => ({ b: 2, r: 1 }), d: () => 'heal 3 wounds', run: () => { heal(3); log('Warm light knits you up. Heal 3.'); } },
    atk('stab', 'Backstab', '🗡️', () => ({ g: 2, r: 1 }), () => 7, 'sneak', { pierce: 1 }),
    atk('smoke', 'Smoke Bomb', '💣', () => ({ g: 3 }), () => 2, 'sneak', { pierce: 1, note: 'and you dodge the next hit', after: () => { G.dodge = true; return 'You vanish in the smoke.'; } }),
    { id: 'pilfer', n: 'Pilfer', e: '🪙', c: () => ({ g: 2, b: 1 }), d: () => 'lift 2 treasure (score, but dead weight)', run: () => { G.bag.push('t', 't'); log('Light fingers. +2 treasure in the bag.'); } },
  ];
  ['cleave', 'bash', 'wind'].forEach(id => { MOVES.find(m => m.id === id).cls = 'fighter'; });
  ['surge', 'nova', 'mend'].forEach(id => { MOVES.find(m => m.id === id).cls = 'wizard'; });
  ['stab', 'smoke', 'pilfer'].forEach(id => { MOVES.find(m => m.id === id).cls = 'thief'; });
  const myMoves = () => MOVES.filter(m => !m.cls || m.cls === G.cls);
  const canPay = m => Object.entries(m.c()).every(([k, n]) => count(G.tray, k) >= n);
  const costSize = m => Object.values(m.c()).reduce((a, b) => a + b, 0);
  const missing = m => Object.entries(m.c()).reduce((a, [k, n]) => a + Math.max(0, n - count(G.tray, k)), 0);
  // Exact chance that the tray can afford a move after k more pulls (accounts for stumbling on junk).
  function pAfter(m, k) {
    const cls = x => x === 'w' || x === 'f' ? 'j' : x, cnt = { r: 0, g: 0, b: 0, j: 0, t: 0 };
    G.bag.forEach(x => { cnt[cls(x)]++; });
    const need = m.c(), junk0 = count(G.tray, 'w') + count(G.tray, 'f'), lim = stumbleAt();
    const rec = (left, n, h, junk) => {
      if (Object.entries(need).every(([c, q]) => h[c] >= q)) return 1;
      if (!left || n <= 0) return 0;
      let p = 0;
      for (const c of ['r', 'g', 'b', 'j', 't']) {
        if (!cnt[c]) continue; const pc = cnt[c] / n; if (c === 'j' && junk + 1 >= lim) continue;
        cnt[c]--; p += pc * rec(left - 1, n - 1, c === 'r' || c === 'g' || c === 'b' ? { ...h, [c]: h[c] + 1 } : h, c === 'j' ? junk + 1 : junk); cnt[c]++;
      }
      return p;
    };
    return rec(k, G.bag.length, { r: count(G.tray, 'r'), g: count(G.tray, 'g'), b: count(G.tray, 'b') }, junk0);
  }
  function pull() {
    if (view !== 'fight' || G.phase !== 'pull' || G.done) return;
    if (!G.bag.length) { log('The bag is empty! You fumble at nothing.'); return failTurn('Nothing left to pull.'); }
    const pj = (count(G.bag, 'w') + count(G.bag, 'f')) / G.bag.length; G.stats.pulls++; G.stats.expJunk += pj;
    const t = G.bag.splice(rnd(G.bag.length), 1)[0]; G.tray.push(t); if (t === 'w' || t === 'f') G.stats.junk++;
    if (count(G.tray, 'w') + count(G.tray, 'f') >= stumbleAt()) { G.stats.stumbles++; fx('stumble'); log('You pull too much junk and STUMBLE!'); return failTurn('Stumbled.'); }
    if (G.tray.length >= grabMax()) { G.phase = 'act'; log('Your hands are full. Choose a move.'); }
    render();
  }
  function stopPull() { if (!G.done && view === 'fight' && G.phase === 'pull' && G.tray.length) { G.phase = 'act'; render(); } }
  function failTurn(why) { G.bag = G.bag.concat(G.tray); G.tray = []; G.phase = 'pull'; log(`Turn wasted. ${why}`); enemyTurn(); }
  function use(id) {
    const m = MOVES.find(x => x.id === id); if (!m || view !== 'fight' || G.done || G.phase !== 'act' || !canPay(m) || (id === 'flee' && G.enemy.boss)) return;
    const need = { ...m.c() }, keep = [];
    G.tray.forEach(k => { if (need[k] > 0) { need[k]--; G.spent.push(k); } else keep.push(k); });
    G.bag = G.bag.concat(keep); G.tray = []; G.phase = 'pull'; const e = G.enemy; G.stats.moves[m.n] = (G.stats.moves[m.n] || 0) + 1;
    if (m.run(e) === 'left') return;
    if (e.hp <= 0) return win();
    enemyTurn();
  }
  function pass() { if (view !== 'fight' || G.done || G.phase !== 'act') return; G.bag = G.bag.concat(G.tray); G.tray = []; G.phase = 'pull'; log('Nothing useful. You hold back and the turn slips by.'); enemyTurn(); }
  function breath() { if (view !== 'fight' || G.done || G.phase !== 'pull' || G.tray.length) return; G.bag = G.bag.concat(G.spent); G.spent = []; G.bag.push('f'); log('You catch your breath. Tokens return, but you gain 1 fatigue.'); enemyTurn(); }
  function enemyTurn() {
    const e = G.enemy; G.stats.turns++;
    if (G.stun) { fx('stun'); log(`${e.n} is stunned and loses its attack.`); G.stun = false; G.dodge = false; }
    else if (G.dodge) { fx('foemiss'); log(`${e.n} swings and misses.`); G.dodge = false; }
    else {
      const x = strike(e, e.intent), dealt = x.total; G.stats.taken += dealt; fx('foehit', { w: dealt });
      for (let j = 0; j < dealt; j++) G.bag.push('w'); if (x.fat) G.bag.push('f');
      log(dealt || x.fat ? `${e.n} hits you: ${dealt ? '+' + dealt + ' wound' + (dealt > 1 ? 's' : '') : 'no wounds'}${x.fat ? ' and +1 fatigue sticks to you' : ''}.` : `${e.n} hits your armor for nothing.`);
    }
    e.turn++; e.intent = intentAt(e, 0);
    if (wounds() >= WCAP) { G.killer = `${e.e} ${e.n}`; return die(); }
    render();
  }
  function win() {
    const e = G.enemy, g = e.boss ? 6 : 1 + Math.floor(G.depth / 4); G.stats.fights++;
    G.bag = G.bag.concat(G.spent, G.tray); G.spent = []; G.tray = []; for (let i = 0; i < g; i++) G.bag.push('t');
    const lh = sum('leech'); if (lh) heal(lh); if (e.boss) { G.bosses++; heal(3); }
    fx('foedie'); G.reward = { gold: g, boss: !!e.boss, foe: e, items: threeItems(R('reward')), took: false }; view = 'reward'; render();
  }

  /* ---------- end of run ---------- */
  function die() { G.done = true; const sc = scoreOf(false), nb = saveBest(sc, G.depth, false); G.end = { dead: true, score: sc, nb }; if (SC.fast || !SC.hero || view !== 'fight') { view = 'end'; render(); return; } fx('herodie'); render(); const g0 = G; setTimeout(() => { if (G === g0 && running && view === 'fight') { view = 'end'; render(); } }, 1500); }
  function leave() { G.done = true; const before = best().asc || 0, sc = scoreOf(true), nb = saveBest(sc, G.depth, true); G.end = { dead: false, score: sc, nb, unlocked: (best().asc || 0) > before }; view = 'end'; render(); }

  /* ---------- the dungeon view: isometric, torch-lit, click to move ---------- */
  const N = 7, TW = 64, TH = 32, WH = 96;
  const TKC = { r: '#d9473f', g: '#3fae5a', b: '#4a7fe0', w: '#8a8a99', f: '#b9a24a', t: '#f0c030' };
  const CCOL = { fighter: '#c0572e', wizard: '#5a78e8', thief: '#3fae5a' };
  const DOORX = [[0.8, 2.1], [2.85, 4.15], [4.9, 6.2]], BOSSX = [2.0, 5.0], EXITY = [2.9, 4.1];
  const DKCOL = { fight: '#ff5a4a', chest: '#ffd24a', camp: '#ff9a3c', shrine: '#b48bff', shop: '#7fe69a', boss: '#ff2a2a' };
  const DNAME = { fight: 'Monster', chest: 'Treasure', camp: 'Campfire', shrine: 'Shrine', shop: 'Merchant', boss: 'BOSS' };
  const HERO0 = { x: 1.6, y: 5.4 }, FOE0 = { x: 5.4, y: 1.6 };
  const SC = { t: 0, view: null, hero: null, foe: null, q: [], cur: null, texts: [], parts: [], slash: null, orb: null, hover: null, shake: 0, busy: false, fast: false, cb: null, foeHp: 0, wHp: 0 };
  let cv, cx, lc, lx, cw = 0, ch = 0, scl = 1, ox = 0, oy = 0, dpr = 1, raf = 0, lastT = 0;
  const P = (x, y, z = 0) => ({ x: ox + (x - y) * TW / 2 * scl, y: oy + (x + y) * TH / 2 * scl - z * scl });
  const unP = (px, py) => { const a = (px - ox) / (TW / 2 * scl), b = (py - oy) / (TH / 2 * scl); return { x: (a + b) / 2, y: (b - a) / 2 }; };
  const clampN = v => Math.max(0.45, Math.min(N - 0.45, v));
  const hsh = (x, y) => (((x * 73856093) ^ (y * 19349663)) >>> 0) % 100;
  function newHero() { return { x: HERO0.x, y: HERO0.y, ox: 0, oy: 0, tx: null, ty: null, face: 1, walk: 0, moving: false, flash: 0, alpha: 1, rot: 0, hop: 0, cast: 0 }; }
  function fitCanvas() {
    if (!cv) return false; const r = cv.getBoundingClientRect(); if (!r.width || !r.height) return false;
    dpr = Math.min(window.devicePixelRatio || 1, 2); const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; lc.width = w; lc.height = h; }
    cw = w; ch = h; scl = Math.min((cw - 20 * dpr) / (N * TW), (ch - 24 * dpr) / (WH + N * TH)); ox = cw / 2; oy = 12 * dpr + WH * scl; return true;
  }
  const sceneOn = () => ['doors', 'fight', 'reward', 'chest', 'camp', 'shop', 'shrine'].includes(view);
  function scReset(v, prev) {
    SC.hover = null; SC.cb = null; SC.busy = false;
    if (v === 'reward' && prev === 'fight') return; // keep the arena while the foe falls
    SC.q = []; SC.cur = null; SC.texts = []; SC.parts = []; SC.slash = null; SC.orb = null; SC.hero = newHero(); SC.foe = null;
    if (v === 'fight' && G && G.enemy) {
      SC.foe = { x: FOE0.x, y: FOE0.y, ox: 0, oy: 0, alpha: 1, scale: 1, flash: 0, dead: false, e: G.enemy, drop: 0 };
      SC.foeHp = G.enemy.hp; fx('spawn', {});
    } else if (v !== 'doors') { SC.hero.x = 2.6; SC.hero.y = 4.4; }
    if (G) SC.wHp = wounds();
  }
  function fx(k, d = {}) { if (SC.fast) return; SC.q.push({ k, d, t: 0, fired: false, dur: { atk: 0.6, cast: 0.9, foehit: 0.6, foemiss: 0.6, dodge: 0.5, heal: 0.8, foedie: 1.1, herodie: 1.2, spawn: 0.7, stumble: 0.8, stun: 0.5 }[k] || 0.5 }); }
  const dirToFoe = () => { const dx = FOE0.x - HERO0.x, dy = FOE0.y - HERO0.y, l = Math.hypot(dx, dy); return { x: dx / l, y: dy / l }; };
  function floatText(wx, wy, z, text, col, big) { SC.texts.push({ wx, wy, z, text, col, t: 0, big }); }
  function burst(wx, wy, z, col, n, spd = 70, grav = 120) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = spd * (0.4 + Math.random()); SC.parts.push({ wx, wy, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s - spd * 0.6, col, life: 0.5 + Math.random() * 0.4, t: 0, sz: 2 + Math.random() * 3, grav }); } }
  function impactFoe(d) {
    const f = SC.foe; if (!f) return; f.flash = 1; SC.shake = 0.18;
    floatText(f.x, f.y, 70, `-${d.d}`, d.weak ? '#ffd24a' : d.res ? '#9aa0b5' : '#ffffff', d.weak); if (d.weak) floatText(f.x, f.y, 94, 'WEAK!', '#ffd24a');
    burst(f.x, f.y, 36, d.type === 'magic' ? '#7fb2ff' : d.type === 'sneak' ? '#7fe69a' : '#ffd8a0', 10);
    SC.slash = { t: 0, x: f.x, y: f.y, col: d.type === 'magic' ? '#9cc2ff' : d.type === 'sneak' ? '#9af0b4' : '#fff1d0' };
  }
  function scUpdate(dt) {
    SC.t += dt; const h = SC.hero; if (!h) return;
    if (h.tx != null) {
      const dx = h.tx - h.x, dy = h.ty - h.y, d = Math.hypot(dx, dy), sp = 3.4 * dt;
      if (d <= sp) { h.x = h.tx; h.y = h.ty; h.tx = null; h.moving = false; const cb = SC.cb; SC.cb = null; if (cb) cb(); }
      else { h.x += dx / d * sp; h.y += dy / d * sp; h.moving = true; h.walk += dt * 11; h.face = dx - dy >= 0 ? 1 : -1; }
    } else h.moving = false;
    h.flash = Math.max(0, h.flash - dt * 4); h.cast = Math.max(0, h.cast - dt * 2); SC.shake = (window.RYO && RYO.calm) ? 0 : Math.max(0, SC.shake - dt);
    const f = SC.foe; if (f) f.flash = Math.max(0, f.flash - dt * 4);
    // fx queue, one at a time
    h.ox = h.oy = 0; h.hop = 0; if (f && !f.dead) { f.ox = f.oy = 0; }
    if (!SC.cur && SC.q.length) SC.cur = SC.q.shift();
    const c = SC.cur;
    if (c) {
      if (!c.s) { c.s = 1; const R = window.RYO; if (R) R.sfx({ atk: 'hit', cast: 'magic', foehit: 'hurt', foemiss: 'whoosh', dodge: 'whoosh', heal: 'good', foedie: 'win', herodie: 'lose', stumble: 'bad', spawn: 'blip', stun: 'pop' }[c.k] || 'tap'); }
      c.t += dt; const p = Math.min(1, c.t / c.dur), D = dirToFoe(), sn = Math.sin(Math.min(1, p / 0.6) * Math.PI);
      if (c.k === 'atk') { const reach = c.d.type === 'sneak' ? 3.4 : 2.7; h.ox = D.x * reach * sn; h.oy = D.y * reach * sn; h.alpha = c.d.type === 'sneak' ? 1 - 0.5 * sn : 1; if (p >= 0.3 && !c.fired) { c.fired = true; impactFoe(c.d); } }
      else if (c.k === 'cast') { h.cast = 1; if (p >= 0.12 && p < 0.62) { const q = (p - 0.12) / 0.5, a = P(h.x, h.y, 46), b = P(f.x, f.y, 40); SC.orb = { x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q - Math.sin(q * Math.PI) * 18 * scl, col: c.d.col || '#7fb2ff' }; } else SC.orb = null; if (p >= 0.62 && !c.fired) { c.fired = true; SC.orb = null; impactFoe(c.d); } }
      else if (c.k === 'foehit' || c.k === 'foemiss') {
        if (f) { f.ox = -D.x * 2.7 * sn; f.oy = -D.y * 2.7 * sn; }
        if (c.k === 'foemiss') { h.ox = -D.y * 1.1 * sn; h.oy = D.x * 1.1 * sn; h.alpha = 1 - 0.45 * sn; }
        if (p >= 0.3 && !c.fired) { c.fired = true; if (c.k === 'foehit') { h.flash = 1; SC.shake = 0.2; floatText(h.x, h.y, 80, c.d.w ? `+${c.d.w} ☠` : 'Blocked', c.d.w ? '#ff7a6a' : '#cfd3e6', !!c.d.w); burst(h.x, h.y, 34, '#c0392b', 8); } else floatText(h.x, h.y, 80, 'MISS', '#ffffff'); }
      }
      else if (c.k === 'dodge') { h.ox = -D.y * 0.9 * sn; h.oy = D.x * 0.9 * sn; h.alpha = 1 - 0.4 * sn; if (!c.fired) { c.fired = true; floatText(h.x, h.y, 84, 'Dodge!', '#7fe69a'); } }
      else if (c.k === 'heal') { h.hop = Math.sin(p * Math.PI) * 6; if (!c.fired) { c.fired = true; floatText(h.x, h.y, 90, `+${c.d.n} healed`, '#7fe69a', true); } if (Math.random() < 0.6) burst(h.x, h.y, 10, '#7fe69a', 1, 30, -80); }
      else if (c.k === 'stun') { if (f && !c.fired) { c.fired = true; floatText(f.x, f.y, 100, 'Stunned!', '#9cc2ff'); } }
      else if (c.k === 'stumble') { h.ox = Math.sin(p * 30) * 0.12; h.hop = Math.sin(p * Math.PI) * 3; if (!c.fired) { c.fired = true; SC.shake = 0.25; floatText(h.x, h.y, 86, 'STUMBLE!', '#ffb866', true); } }
      else if (c.k === 'spawn') { if (f) { f.drop = (1 - p) * 120; f.alpha = Math.min(1, p * 3); if (p > 0.85 && !c.fired) { c.fired = true; SC.shake = 0.12; burst(f.x, f.y, 4, '#9a8f80', 8, 50, 160); } } }
      else if (c.k === 'foedie') { if (f) { f.dead = true; f.alpha = Math.max(0, 1 - p * 1.1); f.scale = 1 - p * 0.35; if (!c.fired) { c.fired = true; burst(f.x, f.y, 40, '#f0c030', 22, 90, 160); floatText(f.x, f.y, 90, 'Defeated!', '#ffd24a', true); } } }
      else if (c.k === 'herodie') { h.rot = p * 1.45; h.alpha = 1 - p * 0.4; if (!c.fired) { c.fired = true; floatText(h.x, h.y, 90, 'You fall...', '#ff7a6a', true); } }
      if (p >= 1) { SC.cur = null; SC.orb = null; if (c.k === 'dodge' || c.k === 'foemiss' || c.k === 'atk') h.alpha = 1; }
    }
    SC.texts = SC.texts.filter(t => (t.t += dt) < 1.1);
    SC.parts = SC.parts.filter(p => { p.t += dt; p.vy += p.grav * dt; p.wx += 0; return p.t < p.life; });
    if (SC.slash && (SC.slash.t += dt) > 0.28) SC.slash = null;
    if (G) { if (f && G.enemy) SC.foeHp += (G.enemy.hp - SC.foeHp) * Math.min(1, dt * 5); SC.wHp += (wounds() - SC.wHp) * Math.min(1, dt * 5); }
  }
  /* --- drawing --- */
  const poly = (pts, fill, stroke) => { cx.beginPath(); pts.forEach((p, i) => i ? cx.lineTo(p.x, p.y) : cx.moveTo(p.x, p.y)); cx.closePath(); if (fill) { cx.fillStyle = fill; cx.fill(); } if (stroke) { cx.strokeStyle = stroke; cx.stroke(); } };
  const ell = (x, y, rx, ry) => { cx.beginPath(); cx.ellipse(x, y, rx, ry, 0, 0, 7); cx.fill(); };
  function doorRects() {
    const out = [];
    if (view !== 'doors' || !G) return out;
    G.doors.forEach((d, i) => { const r = d.k === 'boss' ? BOSSX : DOORX[i]; out.push({ i, k: d.k, a: r[0], b: r[1], z: d.k === 'boss' ? 88 : 70 }); });
    return out;
  }
  function drawRoom(lights) {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const h = hsh(x, y), l = 30 + ((x + y) & 1) * 4 + h % 6; poly([P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)], `hsl(255 7% ${l}%)`, 'rgba(0,0,0,.4)');
      if (h % 5 === 0) { const a = P(x + 0.2, y + 0.3), b = P(x + 0.6, y + 0.55); cx.strokeStyle = 'rgba(0,0,0,.35)'; cx.beginPath(); cx.moveTo(a.x, a.y); cx.lineTo(b.x, b.y); cx.stroke(); }
    }
    // back-right wall (y = 0) and back-left wall (x = 0)
    const wall = (p0, p1, top, base) => {
      const a = p0, b = p1, a2 = { x: a.x, y: a.y - WH * scl }, b2 = { x: b.x, y: b.y - WH * scl }, g = cx.createLinearGradient(0, a2.y, 0, a.y); g.addColorStop(0, top); g.addColorStop(1, base); poly([a, b, b2, a2], g, 'rgba(0,0,0,.6)');
      cx.strokeStyle = 'rgba(0,0,0,.3)'; for (let k = 1; k < 5; k++) { cx.beginPath(); cx.moveTo(a.x, a.y - k * WH / 5 * scl); cx.lineTo(b.x, b.y - k * WH / 5 * scl); cx.stroke(); }
      for (let k = 0; k < 5; k++) for (let i = 0; i < 14; i++) { const q = (i + (k & 1) * 0.5) / 14; const x = a.x + (b.x - a.x) * q, y = a.y + (b.y - a.y) * q; cx.beginPath(); cx.moveTo(x, y - k * WH / 5 * scl); cx.lineTo(x, y - (k + 1) * WH / 5 * scl); cx.stroke(); }
    };
    wall(P(0, 0), P(N, 0), '#4b4560', '#2e2a3b'); wall(P(0, 0), P(0, N), '#3a3549', '#241f30');
    // doors in the right wall
    doorRects().forEach(d => {
      const a = P(d.a, 0), b = P(d.b, 0), a2 = P(d.a, 0, d.z), b2 = P(d.b, 0, d.z), hov = SC.hover && SC.hover.kind === 'door' && SC.hover.i === d.i, col = DKCOL[d.k], pulse = 0.6 + 0.4 * Math.sin(SC.t * 3 + d.i);
      cx.save(); cx.shadowColor = col; cx.shadowBlur = (hov ? 26 : 12 * pulse) * dpr; poly([a, b, b2, a2], '#06040a', col); cx.restore();
      const g = cx.createLinearGradient(0, a2.y, 0, a.y); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, col + (hov ? '88' : '44')); poly([a, b, b2, a2], g);
      const mx = (a.x + b.x) / 2, top = Math.min(a2.y, b2.y) - 10 * dpr, fs = Math.max(11 * dpr, 13 * scl);
      cx.textAlign = 'center'; cx.font = `${Math.round(d.k === 'boss' ? 34 * scl : 26 * scl)}px serif`; cx.fillStyle = '#fff'; cx.fillText(DOORS_EMO[d.k], mx, top - 4 * dpr + Math.sin(SC.t * 2 + d.i) * 2 * dpr);
      cx.font = `700 ${fs}px Inter,sans-serif`; cx.lineWidth = 3 * dpr; cx.strokeStyle = 'rgba(0,0,0,.8)'; cx.strokeText(DNAME[d.k], mx, top + fs); cx.fillStyle = hov ? '#fff' : col; cx.fillText(DNAME[d.k], mx, top + fs);
      lights.push({ x: mx, y: (a.y + a2.y) / 2, r: 70 * scl, i: 0.45 });
    });
    // exit arch in the left wall
    if (view === 'doors') {
      const a = P(0, EXITY[0]), b = P(0, EXITY[1]), a2 = P(0, EXITY[0], 66), b2 = P(0, EXITY[1], 66), hov = SC.hover && SC.hover.kind === 'exit';
      cx.save(); cx.shadowColor = '#e8d9a0'; cx.shadowBlur = (hov ? 24 : 8) * dpr; poly([a, b, b2, a2], '#0b0906', '#d9c98a'); cx.restore();
      const g = cx.createLinearGradient(0, a2.y, 0, a.y); g.addColorStop(0, 'rgba(255,240,180,.0)'); g.addColorStop(1, hov ? 'rgba(255,240,180,.6)' : 'rgba(255,240,180,.3)'); poly([a, b, b2, a2], g);
      const mx = (a.x + b.x) / 2, top = Math.min(a2.y, b2.y) - 8 * dpr, fs = Math.max(11 * dpr, 13 * scl); cx.textAlign = 'center'; cx.font = `700 ${fs}px Inter,sans-serif`; cx.lineWidth = 3 * dpr; cx.strokeStyle = 'rgba(0,0,0,.8)'; cx.strokeText('Exit', mx, top); cx.fillStyle = hov ? '#fff' : '#e8d9a0'; cx.fillText('Exit', mx, top);
      lights.push({ x: mx, y: (a.y + a2.y) / 2, r: 60 * scl, i: 0.4 });
    }
    // torches
    [[0, 2.45], [0, 4.55], [0, 6.7], [1, 1.4], [1, 5.6]].forEach(([w, p], i) => {
      const a = w === 0 ? P(p, 0, 56) : P(0, p, 56), fl = 0.8 + 0.2 * Math.sin(SC.t * 11 + i * 3) + (Math.random() - 0.5) * 0.12, u = scl;
      cx.fillStyle = '#2a2018'; cx.fillRect(a.x - 2 * u, a.y, 4 * u, 12 * u); cx.fillStyle = '#4a3a28'; cx.fillRect(a.x - 5 * u, a.y - 1 * u, 10 * u, 4 * u);
      const g = cx.createRadialGradient(a.x, a.y - 8 * u, 1, a.x, a.y - 8 * u, 13 * u * fl); g.addColorStop(0, '#fff6c0'); g.addColorStop(0.5, '#ff9a3c'); g.addColorStop(1, 'rgba(255,90,20,0)'); cx.fillStyle = g; ell(a.x, a.y - 8 * u, 7 * u * fl, 13 * u * fl);
      lights.push({ x: a.x, y: a.y - 6 * u, r: 120 * u * fl, i: 0.85, warm: true });
    });
  }
  const DOORS_EMO = { fight: '⚔️', chest: '📦', camp: '🔥', shrine: '⛩️', shop: '🧌', boss: '💀' };
  function drawHero(h) {
    const p = P(h.x + h.ox, h.y + h.oy), u = scl * 1.15, col = CCOL[G ? G.cls : 'fighter'] || '#c0572e', bob = h.moving ? Math.abs(Math.sin(h.walk)) * 3 * u : 0, sw = h.moving ? Math.sin(h.walk) * 5 * u : 0, cls = G ? G.cls : 'fighter';
    cx.save(); cx.translate(p.x, p.y); cx.globalAlpha = h.alpha; cx.fillStyle = 'rgba(0,0,0,.45)'; ell(0, 0, 13 * u, 5 * u); cx.translate(0, -bob - h.hop * scl); if (h.rot) { cx.rotate(h.rot * h.face); } cx.scale(h.face, 1);
    cx.fillStyle = '#2c2a35'; cx.fillRect(-6 * u + sw * 0.5, -14 * u, 5 * u, 14 * u); cx.fillRect(1 * u - sw * 0.5, -14 * u, 5 * u, 14 * u);
    cx.fillStyle = col; cx.beginPath(); cx.roundRect(-9 * u, -36 * u, 18 * u, 24 * u, 5 * u); cx.fill(); cx.fillStyle = 'rgba(0,0,0,.22)'; cx.fillRect(-9 * u, -20 * u, 18 * u, 3 * u);
    cx.fillStyle = '#e0bd96'; cx.beginPath(); cx.arc(0, -43 * u, 7 * u, 0, 7); cx.fill();
    cx.fillStyle = cls === 'wizard' ? '#3a2f78' : cls === 'thief' ? '#1d3a26' : '#6a6a78';
    if (cls === 'wizard') { cx.beginPath(); cx.moveTo(-9 * u, -47 * u); cx.lineTo(0, -66 * u); cx.lineTo(9 * u, -47 * u); cx.closePath(); cx.fill(); } else { cx.beginPath(); cx.arc(0, -45 * u, 7.5 * u, Math.PI, 0); cx.fill(); }
    cx.fillStyle = '#222'; cx.fillRect(2 * u, -44 * u, 2 * u, 2 * u);
    const hx = 12 * u, hy = -26 * u; cx.lineCap = 'round';
    if (cls === 'fighter') { cx.strokeStyle = '#d8dce8'; cx.lineWidth = 3 * u; cx.beginPath(); cx.moveTo(hx, hy); cx.lineTo(hx + 4 * u, hy - 22 * u); cx.stroke(); cx.strokeStyle = '#8a5a2a'; cx.beginPath(); cx.moveTo(hx - 3 * u, hy - 2 * u); cx.lineTo(hx + 4 * u, hy - 2 * u); cx.stroke(); }
    else if (cls === 'wizard') { cx.strokeStyle = '#8a5a2a'; cx.lineWidth = 2.5 * u; cx.beginPath(); cx.moveTo(hx, hy + 12 * u); cx.lineTo(hx, hy - 30 * u); cx.stroke(); const g = cx.createRadialGradient(hx, hy - 32 * u, 1, hx, hy - 32 * u, (7 + h.cast * 10) * u); g.addColorStop(0, '#fff'); g.addColorStop(0.4, '#7fb2ff'); g.addColorStop(1, 'rgba(90,120,255,0)'); cx.fillStyle = g; cx.beginPath(); cx.arc(hx, hy - 32 * u, (7 + h.cast * 10) * u, 0, 7); cx.fill(); }
    else { cx.strokeStyle = '#cfd3e0'; cx.lineWidth = 2.5 * u; cx.beginPath(); cx.moveTo(hx, hy); cx.lineTo(hx + 3 * u, hy - 12 * u); cx.stroke(); }
    if (h.flash > 0) { cx.globalAlpha = h.flash * 0.6; cx.fillStyle = '#ff2a1a'; cx.beginPath(); cx.roundRect(-9 * u, -36 * u, 18 * u, 24 * u, 5 * u); cx.fill(); cx.beginPath(); cx.arc(0, -43 * u, 7 * u, 0, 7); cx.fill(); }
    cx.restore();
  }
  function intentBadge(e, x, y) {
    const k = intentAt(e, 0), s = strike(e, k), heavy = e.turn % 3 === 2, txt = G.stun ? '💫 stunned' : G.dodge ? '💨 dodged' : `${heavy ? '⚠ ' : ''}⚔ ${s.total}${s.fat ? ' +z' : ''}`, fs = Math.max(11 * dpr, 12 * scl);
    cx.font = `700 ${fs}px Inter,sans-serif`; const w = cx.measureText(txt).width + 14 * dpr; cx.fillStyle = 'rgba(10,6,16,.85)'; cx.beginPath(); cx.roundRect(x - w / 2, y - fs, w, fs * 1.7, 6 * dpr); cx.fill(); cx.strokeStyle = heavy && !G.stun ? '#ff6b5a' : 'rgba(255,255,255,.35)'; cx.lineWidth = dpr; cx.stroke(); cx.fillStyle = heavy && !G.stun ? '#ff9a8a' : '#f1e9d8'; cx.textAlign = 'center'; cx.fillText(txt, x, y + fs * 0.3);
  }
  function drawFoe(f) {
    const e = f.e, p = P(f.x + f.ox, f.y + f.oy), u = scl, px = (e.boss ? 66 : 48) * u * f.scale, bob = f.dead ? 0 : Math.sin(SC.t * 2.2) * 3 * u;
    cx.save(); cx.globalAlpha = f.alpha; cx.translate(p.x, p.y); cx.fillStyle = 'rgba(0,0,0,.5)'; ell(0, 0, px * 0.55, px * 0.2); cx.translate(0, -f.drop * u - bob);
    cx.textAlign = 'center'; cx.font = `${Math.round(px)}px serif`; if (f.flash > 0) { cx.shadowColor = '#fff'; cx.shadowBlur = 30 * f.flash * dpr; } cx.fillStyle = '#fff'; cx.fillText(e.e, 0, -px * 0.22); cx.shadowBlur = 0;
    if (f.flash > 0) { cx.globalAlpha = f.alpha * f.flash * 0.5; cx.globalCompositeOperation = 'lighter'; cx.fillText(e.e, 0, -px * 0.22); }
    cx.restore();
    if (!f.dead && f.alpha > 0.8) {
      const bw = (e.boss ? 90 : 64) * u, bh = 6 * u, bx = p.x - bw / 2, by = p.y - px * 1.28 - f.drop * u - bob; cx.fillStyle = 'rgba(0,0,0,.7)'; cx.fillRect(bx - 1, by - 1, bw + 2, bh + 2); cx.fillStyle = '#e0453a'; cx.fillRect(bx, by, bw * Math.max(0, SC.foeHp) / e.max, bh);
      const fs = Math.max(11 * dpr, 12 * scl); cx.font = `700 ${fs}px Inter,sans-serif`; cx.textAlign = 'center'; cx.lineWidth = 3 * dpr; cx.strokeStyle = 'rgba(0,0,0,.85)'; cx.strokeText(e.n, p.x, by - 4 * dpr); cx.fillStyle = e.boss ? '#ffd24a' : '#f1e9d8'; cx.fillText(e.n, p.x, by - 4 * dpr);
      if (G && G.enemy === e) intentBadge(e, p.x, by - fs * 1.9 - 6 * dpr);
      if (G && G.stun) { cx.font = `${Math.round(16 * u)}px serif`; for (let i = 0; i < 3; i++) { const a = SC.t * 4 + i * 2.1; cx.fillText('⭐', p.x + Math.cos(a) * 20 * u, by + 8 * u + Math.sin(a) * 4 * u); } }
    }
  }
  function drawProp(kind, x, y) {
    const p = P(x, y), u = scl; cx.save(); cx.translate(p.x, p.y); cx.fillStyle = 'rgba(0,0,0,.45)'; ell(0, 0, 22 * u, 8 * u);
    if (kind === 'chest') { cx.fillStyle = '#7a4a22'; cx.beginPath(); cx.roundRect(-20 * u, -22 * u, 40 * u, 22 * u, 3 * u); cx.fill(); cx.fillStyle = '#9a6030'; cx.beginPath(); cx.ellipse(0, -22 * u, 20 * u, 9 * u, 0, Math.PI, 0); cx.fill(); cx.fillStyle = '#e8b830'; cx.fillRect(-3 * u, -24 * u, 6 * u, 10 * u); cx.fillRect(-20 * u, -14 * u, 40 * u, 3 * u); cx.fillStyle = '#fff6c0'; ell(Math.sin(SC.t * 3) * 12 * u, -30 * u + Math.cos(SC.t * 3) * 3 * u, 2 * u, 2 * u); }
    else if (kind === 'camp') { cx.fillStyle = '#5a3a1e'; cx.save(); cx.rotate(0.5); cx.fillRect(-16 * u, -5 * u, 32 * u, 6 * u); cx.restore(); cx.save(); cx.rotate(-0.5); cx.fillRect(-16 * u, -5 * u, 32 * u, 6 * u); cx.restore(); for (let i = 0; i < 3; i++) { const hgt = (26 - i * 6 + Math.sin(SC.t * 10 + i * 2) * 5) * u, g = cx.createLinearGradient(0, -hgt, 0, 0); g.addColorStop(0, '#ffe680'); g.addColorStop(0.5, '#ff9a3c'); g.addColorStop(1, '#d03a10'); cx.fillStyle = g; cx.beginPath(); cx.moveTo(-(11 - i * 3) * u, -3 * u); cx.quadraticCurveTo(-(6 - i * 2) * u, -hgt * 0.6, Math.sin(SC.t * 8 + i) * 3 * u, -hgt); cx.quadraticCurveTo((6 - i * 2) * u, -hgt * 0.6, (11 - i * 3) * u, -3 * u); cx.fill(); } }
    else if (kind === 'shop') { cx.textAlign = 'center'; cx.font = `${Math.round(54 * u)}px serif`; cx.fillText('🧌', 0, -22 * u); cx.fillStyle = '#6a4a2a'; cx.fillRect(-30 * u, -20 * u, 60 * u, 16 * u); cx.fillStyle = '#8a6a3a'; cx.fillRect(-32 * u, -22 * u, 64 * u, 4 * u); cx.font = `${Math.round(14 * u)}px serif`; cx.fillText('🧪 💰 🗡️', 0, -25 * u); }
    else if (kind === 'shrine') { const pu = 0.6 + 0.4 * Math.sin(SC.t * 2.5); cx.save(); cx.shadowColor = '#b48bff'; cx.shadowBlur = 24 * pu * dpr; cx.textAlign = 'center'; cx.font = `${Math.round(66 * u)}px serif`; cx.fillText('⛩️', 0, -4 * u); cx.restore(); cx.fillStyle = `rgba(190,150,255,${0.5 + 0.4 * pu})`; ell(0, -34 * u - Math.sin(SC.t * 2) * 4 * u, 6 * u, 6 * u); }
    else if (kind === 'loot') { cx.textAlign = 'center'; cx.font = `${Math.round(34 * u)}px serif`; cx.fillText('💰', 0, -6 * u); cx.fillStyle = '#fff6c0'; for (let i = 0; i < 3; i++) ell(Math.sin(SC.t * 3 + i * 2) * 18 * u, -16 * u - ((SC.t * 14 + i * 9) % 26) * u, 1.8 * u, 1.8 * u); }
    cx.restore();
  }
  function drawPortrait() {
    const d = dpr, x = 8 * d, y = 8 * d, w = 150 * d, hh = 46 * d; cx.save(); cx.fillStyle = 'rgba(10,6,16,.82)'; cx.beginPath(); cx.roundRect(x, y, w, hh, 8 * d); cx.fill(); cx.strokeStyle = '#a88a4a'; cx.lineWidth = 1.5 * d; cx.stroke();
    const col = CCOL[G.cls] || '#c0572e'; cx.fillStyle = col; cx.beginPath(); cx.arc(x + 23 * d, y + hh / 2, 16 * d, 0, 7); cx.fill(); cx.strokeStyle = '#d8c080'; cx.lineWidth = 2 * d; cx.stroke(); cx.textAlign = 'center'; cx.font = `${18 * d}px serif`; cx.fillStyle = '#fff'; cx.fillText(CLASSES[G.cls].e, x + 23 * d, y + hh / 2 + 6 * d);
    cx.textAlign = 'left'; cx.font = `700 ${11 * d}px Inter,sans-serif`; cx.fillStyle = '#f1e9d8'; cx.fillText(CLASSES[G.cls].n, x + 46 * d, y + 17 * d);
    const bw = 94 * d, bx = x + 46 * d, by = y + 24 * d; cx.fillStyle = 'rgba(255,255,255,.12)'; cx.fillRect(bx, by, bw, 8 * d); const fr = Math.min(1, SC.wHp / WCAP); cx.fillStyle = fr > 0.7 ? '#ff4a3a' : '#c0392b'; cx.fillRect(bx, by, bw * fr, 8 * d);
    cx.font = `${9.5 * d}px Inter,sans-serif`; cx.fillStyle = '#d8d2e6'; cx.fillText(`☠ ${wounds()}/${WCAP}  ·  💰 ${gold()}`, bx, by + 20 * d); cx.restore();
    const lab = view === 'fight' && G.enemy ? (G.enemy.boss ? 'BOSS FIGHT' : 'Combat') : view === 'doors' ? 'Choose a door' : { chest: 'Treasure room', camp: 'Campfire', shop: 'Merchant', shrine: 'Shrine', reward: 'Spoils' }[view] || '';
    cx.textAlign = 'right'; cx.font = `700 ${12 * d}px Cinzel,Georgia,serif`; cx.lineWidth = 3 * d; cx.strokeStyle = 'rgba(0,0,0,.85)'; cx.strokeText(`Depth ${G.depth} · ${lab}`, cw - 10 * d, 22 * d); cx.fillStyle = '#e8d9a0'; cx.fillText(`Depth ${G.depth} · ${lab}`, cw - 10 * d, 22 * d);
  }
  function scDraw() {
    if (!sceneOn() || !G || !fitCanvas()) return;
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; cx.shadowBlur = 0; cx.fillStyle = '#07050b'; cx.fillRect(0, 0, cw, ch);
    cx.save(); if (SC.shake > 0) cx.translate((Math.random() - 0.5) * 7 * dpr * Math.min(1, SC.shake * 5), (Math.random() - 0.5) * 7 * dpr * Math.min(1, SC.shake * 5));
    const lights = []; drawRoom(lights); const h = SC.hero, f = SC.foe, items = [];
    if (h) items.push({ z: h.x + h.y, fn: () => drawHero(h) });
    if (f && f.alpha > 0.01) items.push({ z: f.x + f.y, fn: () => drawFoe(f) });
    const pos = { chest: [4.0, 2.4], camp: [3.8, 3.2], shop: [4.4, 2.0], shrine: [4.0, 2.2], reward: [4.4, 2.4] }[view];
    if (pos) items.push({ z: pos[0] + pos[1], fn: () => drawProp(view === 'reward' ? 'loot' : view, pos[0], pos[1]) });
    items.sort((a, b) => a.z - b.z).forEach(i => i.fn());
    if (view === 'camp') { const q = P(3.8, 3.2, 14); lights.push({ x: q.x, y: q.y, r: 190 * scl, i: 1, warm: true }); }
    if (view === 'shrine') { const q = P(4.0, 2.2, 30); lights.push({ x: q.x, y: q.y, r: 150 * scl, i: 0.8, tint: '#b48bff' }); }
    if (h) { const q = P(h.x + h.ox, h.y + h.oy, 30); lights.push({ x: q.x, y: q.y, r: 190 * scl, i: 1 }); }
    if (f && !f.dead) { const q = P(f.x, f.y, 30); lights.push({ x: q.x, y: q.y, r: 110 * scl, i: 0.7 }); }
    // slash, orb, particles, texts
    if (SC.slash) { const s = SC.slash, q = P(s.x, s.y, 36), k = s.t / 0.28; cx.strokeStyle = s.col; cx.lineWidth = (6 - 4 * k) * dpr * scl * 1.4; cx.globalAlpha = 1 - k; cx.beginPath(); cx.arc(q.x, q.y, 24 * scl, -2.2 + k * 1.2, -0.6 + k * 1.2); cx.stroke(); cx.globalAlpha = 1; }
    if (SC.orb) { const o = SC.orb, g = cx.createRadialGradient(o.x, o.y, 1, o.x, o.y, 14 * scl); g.addColorStop(0, '#fff'); g.addColorStop(0.4, o.col); g.addColorStop(1, 'rgba(80,120,255,0)'); cx.fillStyle = g; cx.beginPath(); cx.arc(o.x, o.y, 14 * scl, 0, 7); cx.fill(); }
    SC.parts.forEach(p => { const q = P(p.wx, p.wy, p.z); const k = p.t / p.life; cx.globalAlpha = 1 - k; cx.fillStyle = p.col; cx.fillRect(q.x + p.vx * p.t * scl * 0.6 - p.sz / 2, q.y + (p.vy * p.t + 0.5 * p.grav * p.t * p.t) * scl * 0.6, p.sz * dpr, p.sz * dpr); }); cx.globalAlpha = 1;
    cx.restore();
    // lighting: darkness with light holes, then warm glow
    lx.setTransform(1, 0, 0, 1, 0, 0); lx.globalCompositeOperation = 'source-over'; lx.clearRect(0, 0, cw, ch); lx.fillStyle = 'rgba(5,3,12,.80)'; lx.fillRect(0, 0, cw, ch); lx.globalCompositeOperation = 'destination-out';
    lights.forEach(L => { const g = lx.createRadialGradient(L.x, L.y, 0, L.x, L.y, L.r); g.addColorStop(0, `rgba(0,0,0,${L.i})`); g.addColorStop(1, 'rgba(0,0,0,0)'); lx.fillStyle = g; lx.beginPath(); lx.arc(L.x, L.y, L.r, 0, 7); lx.fill(); });
    cx.drawImage(lc, 0, 0); cx.globalCompositeOperation = 'lighter';
    lights.forEach(L => { if (!L.warm && !L.tint) return; const g = cx.createRadialGradient(L.x, L.y, 0, L.x, L.y, L.r); g.addColorStop(0, L.tint ? 'rgba(150,100,255,.25)' : 'rgba(255,140,50,.20)'); g.addColorStop(1, 'rgba(0,0,0,0)'); cx.fillStyle = g; cx.beginPath(); cx.arc(L.x, L.y, L.r, 0, 7); cx.fill(); });
    cx.globalCompositeOperation = 'source-over';
    SC.texts.forEach(t => { const q = P(t.wx, t.wy, t.z + t.t * 34), k = t.t / 1.1, fs = (t.big ? 20 : 15) * dpr * Math.max(0.8, scl * 1.1); cx.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1; cx.textAlign = 'center'; cx.font = `800 ${fs}px Inter,sans-serif`; cx.lineWidth = 4 * dpr; cx.strokeStyle = 'rgba(0,0,0,.9)'; cx.strokeText(t.text, q.x, q.y); cx.fillStyle = t.col; cx.fillText(t.text, q.x, q.y); }); cx.globalAlpha = 1;
    drawPortrait();
    // hover cursor label
    if (SC.hover && SC.hover.label) { const fs = 12 * dpr; cx.font = `700 ${fs}px Inter,sans-serif`; const w = cx.measureText(SC.hover.label).width + 12 * dpr, x = Math.min(cw - w - 4 * dpr, SC.hover.px + 12 * dpr), y = SC.hover.py - 8 * dpr; cx.fillStyle = 'rgba(10,6,16,.9)'; cx.beginPath(); cx.roundRect(x, y - fs, w, fs * 1.7, 5 * dpr); cx.fill(); cx.fillStyle = '#ffd24a'; cx.textAlign = 'left'; cx.fillText(SC.hover.label, x + 6 * dpr, y + fs * 0.25); }
  }
  function loop(now) {
    if (!running) return; const dt = Math.min(0.05, (now - lastT) / 1000 || 0.016); lastT = now;
    if (sceneOn()) { if (SC.hero) scUpdate(dt); scDraw(); }
    raf = requestAnimationFrame(loop);
  }
  function inPoly(pts, x, y) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { if (((pts[i].y > y) !== (pts[j].y > y)) && (x < (pts[j].x - pts[i].x) * (y - pts[i].y) / (pts[j].y - pts[i].y) + pts[i].x)) c = !c; } return c; }
  function pick3d(px, py) {
    if (view !== 'doors' || !G || G.askLeave) return null;
    for (const d of doorRects()) { const a = P(d.a, 0), b = P(d.b, 0), a2 = P(d.a, 0, d.z + 26), b2 = P(d.b, 0, d.z + 26); if (inPoly([a, b, b2, a2], px, py)) return { kind: 'door', i: d.i, label: DNAME[d.k] }; }
    const a = P(0, EXITY[0]), b = P(0, EXITY[1]), a2 = P(0, EXITY[0], 90), b2 = P(0, EXITY[1], 90); if (inPoly([a, b, b2, a2], px, py)) return { kind: 'exit', label: `Exit (bank ${gold()} 💰)` };
    return null;
  }
  const evXY = e => { const r = cv.getBoundingClientRect(); return { px: (e.clientX - r.left) * (cv.width / r.width), py: (e.clientY - r.top) * (cv.height / r.height) }; };
  function onMove(e) { const { px, py } = evXY(e), h = pick3d(px, py); SC.hover = h ? { ...h, px, py } : null; cv.style.cursor = h ? 'pointer' : view === 'doors' ? 'crosshair' : 'default'; }
  function onDown(e) {
    if (view !== 'doors' || SC.busy || !SC.hero || G.askLeave) return; const { px, py } = evXY(e), h = pick3d(px, py);
    if (h && h.kind === 'door') return enterDoor(h.i);
    if (h && h.kind === 'exit') return walkExit();
    const w = unP(px, py); SC.hero.tx = clampN(w.x); SC.hero.ty = Math.max(0.9, clampN(w.y)); SC.cb = null;
  }
  function doorAction(i) { const d = G.doors[i]; if (d.k === 'fight') startFight(false); else if (d.k === 'boss') startFight(true); else { if (d.k === 'shrine') G.shrine = null; if (d.k === 'shop') G.shopItems = null; view = d.k; render(); } }
  function enterDoor(i) {
    if (view !== 'doors' || SC.busy || !G.doors[i]) return; const d = G.doors[i], r = d.k === 'boss' ? BOSSX : DOORX[i];
    if (SC.fast || !SC.hero) return doorAction(i);
    SC.busy = true; SC.hero.tx = (r[0] + r[1]) / 2; SC.hero.ty = 0.55; SC.cb = () => { SC.busy = false; doorAction(i); };
  }
  function walkExit() { if (SC.fast || !SC.hero) { G.askLeave = true; return render(); } SC.busy = true; SC.hero.tx = 0.6; SC.hero.ty = (EXITY[0] + EXITY[1]) / 2; SC.cb = () => { SC.busy = false; G.askLeave = true; render(); }; }

  /* ---------- rendering ---------- */
  const barHtml = () => !G || view === 'menu' ? '' : `${G.daily ? '<span title="Daily dungeon">📅</span>' : ''}${G.asc ? `<span title="Difficulty">⬆️<b>${G.asc}</b></span>` : ''}<span>🕳️ <b>${G.depth}</b></span><span>☠️ <b class="${wounds() >= WCAP - 3 ? 'warn' : ''}">${wounds()}/${WCAP}</b></span><span>💰 <b>${gold()}</b></span><span>🎒 <b>${total()}</b></span>`;
  function bagPanel() {
    const c = k => count(G.bag, k), kinds = ['r', 'g', 'b', 'w', 'f', 't'];
    return `<div class="bcBag"><div class="bcBagT">👜 In the bag: ${G.bag.length}${G.spent.length ? ` · spent: ${G.spent.length}` : ''}</div><div class="bcChips">${kinds.map(k => `<span class="bcChip">${tok(k)}<b>${c(k)}</b></span>`).join('')}</div></div>`;
  }
  function render() {
    if (!root) return; bar.innerHTML = barHtml(); if (view !== lastView) { const pv = lastView; lastView = view; scReset(view, pv); } if (view !== 'doors' && G) G.askLeave = false; vw.hidden = !sceneOn();
    const v = { help: vHelp, menu: vMenu, doors: vDoors, fight: vFight, reward: vReward, chest: vChest, camp: vCamp, shrine: vShrine, shop: vShop, end: vEnd }[view]; main.innerHTML = (['menu', 'help', 'end'].includes(view) ? '' : tipHtml()) + v(); bind();
  }
  function vMenu() {
    const b = best(), td = today(), unlocked = b.asc || 0; if (ascSel > unlocked) ascSel = unlocked;
    const dd = b.daily && b.daily.date === td ? b.daily.score : 0;
    return `<div class="bcMenu"><small>A PUSH-YOUR-LUCK DUNGEON CRAWL</small><h1>Bag Crawler</h1>
      <p><b>Goal:</b> dive down the dungeon, beat monsters, grab treasure, and escape alive. Your health is a bag of tokens, and every turn you pull from it blind.</p>
      <div class="bcRow"><button class="bcBtn go" data-help="1">❓ How to play</button><button class="bcBtn alt" data-tips="1">💡 Tips: ${tips ? 'on' : 'off'}</button></div>
      <div class="bcRow bcModes"><button class="bcBtn ${mode === 'free' ? 'go' : 'alt'}" data-mode="free">🎲 Free dive<small>A fresh random dungeon</small></button><button class="bcBtn ${mode === 'daily' ? 'go' : 'alt'}" data-mode="daily">📅 Daily dungeon<small>${td}: same dungeon for everyone${dd ? ` · your best ${dd}` : ''}</small></button></div>
      ${unlocked ? `<div class="bcAsc"><button class="bcStep" data-asc="-1" ${ascSel <= 0 ? 'disabled' : ''}>−</button><div><b>Difficulty ${ascSel}</b> ${ascSel ? `· score ×${1 + 0.25 * ascSel}` : ''}<small>${ASC.slice(0, ascSel + 1).slice(-1)[0]}${ascSel > 1 ? ' (plus every lower level)' : ''}</small></div><button class="bcStep" data-asc="1" ${ascSel >= unlocked ? 'disabled' : ''}>+</button></div>` : '<small class="bcHint">Escape alive after robbing a boss to unlock a harder difficulty.</small>'}
      <p class="bcPick">Choose your class:</p><div class="bcRow">${Object.entries(CLASSES).map(([k, c]) => `<button class="bcBtn cls" data-cls="${k}">${c.e} ${c.n}${k === 'fighter' ? ' <em class="bcEasy">easiest</em>' : ''}<span class="bcDist">${toks(Array(c.start.r).fill('r'))}${toks(Array(c.start.g).fill('g'))}${toks(Array(c.start.b).fill('b'))}</span><small>${c.blurb}</small></button>`).join('')}</div>
      ${b.score ? `<em>Best free-dive score ${b.score} · deepest ${b.depth}</em>` : ''}<button class="bcBtn alt" data-exit="1">‹ Back to games</button></div>`;
  }
  const DOOR = { fight: ['⚔️', 'A growl behind the door'], chest: ['📦', 'A glint of treasure'], camp: ['🔥', 'Warm firelight'], shrine: ['⛩️', 'A humming shrine'], shop: ['🧌', 'A merchant who wants your gold'], boss: ['🚪', 'The boss door. Huge and cold.'] };
  function vDoors() {
    return `<div class="bcScene">${G.askLeave ? `<div class="bcConfirm"><b>Leave the dungeon?</b> You bank ${gold()} 💰 for a score of ${scoreOf(true)}.<div class="bcRow"><button class="bcBtn go" data-leave="1">Yes, leave</button><button class="bcBtn alt" data-stay="1">Keep exploring</button></div></div>` : ''}<h2>${G.depth % 5 === 0 ? 'The stairs are guarded.' : 'Walk to a door above, or pick one here.'}</h2><div class="bcRow">${G.doors.map((d, i) => `<button class="bcDoor" data-door="${i}"><span>${DOOR[d.k][0]}</span><b>${d.k === 'fight' ? 'Monster' : d.k === 'chest' ? 'Treasure' : d.k === 'camp' ? 'Campfire' : d.k === 'shrine' ? 'Shrine' : d.k === 'shop' ? 'Merchant' : 'BOSS'}</b><small>${DOOR[d.k][1]}</small></button>`).join('')}</div>
      ${bagPanel()}<div class="bcRow"><button class="bcBtn alt" data-leave="1">🚪 Leave the dungeon with ${gold()} 💰 (score ${scoreOf(true)})</button></div></div>`;
  }
  function intentTxt(e, k) { const x = strike(e, intentAt(e, k)), base = (e.turn + k) % 3 === 2; const w = x.total ? `${x.total} wound${x.total > 1 ? 's' : ''}` : 'no wounds'; return `${base ? '⚠️ ' : ''}${w}${x.fat ? ' + fatigue' : ''}`; }
  function oddsPanel() {
    const e = G.enemy, n = G.bag.length, junkNow = count(G.tray, 'w') + count(G.tray, 'f'), room = grabMax() - G.tray.length;
    const pj = n ? (count(G.bag, 'w') + count(G.bag, 'f')) / n : 0, stumbleNext = junkNow + 1 >= stumbleAt() ? Math.round(pj * 100) : 0;
    const rows = myMoves().filter(m => !(m.id === 'flee' && e.boss)).map(m => ({ m, miss: missing(m) })).sort((a, b) => (a.miss - b.miss) || (costSize(b.m) - costSize(a.m)));
    return `<div class="bcOdds"><div class="bcOddsT">Move odds <small>exact, from what is left in the bag${stumbleNext ? ` · <b class="warn">${stumbleNext}% chance the next pull makes you stumble</b>` : ''}</small></div>${rows.map(({ m, miss }) => {
      const need = Object.entries(m.c()).flatMap(([k, c]) => Array(c).fill(k)), have = { ...Object.fromEntries(['r', 'g', 'b'].map(k => [k, count(G.tray, k)])) };
      const chips = need.map(k => { const ok = have[k] > 0; if (ok) have[k]--; return tok(k, ok ? '' : 'ghost'); }).join('');
      const st = miss === 0 ? '<b class="ok">ready</b>' : room < miss ? 'no room' : miss === 1 ? `${Math.round(pAfter(m, 1) * 100)}% next${room >= 2 ? ` · ${Math.round(pAfter(m, 2) * 100)}% in 2` : ''}` : miss === 2 && room >= 2 ? `${Math.round(pAfter(m, 2) * 100)}% in 2 pulls` : `needs ${miss} more`;
      return `<div class="bcOddsR${miss === 0 ? ' rdy' : ''}"><span class="n">${m.e} ${m.n}</span><span class="c">${chips}</span><span class="s">${st}</span></div>`;
    }).join('')}</div>`;
  }
  // Casual-friendly coaching: one plain sentence for whatever screen you are on.
  function bestMove() {
    const ok = myMoves().filter(m => canPay(m) && !(m.id === 'flee' && G.enemy.boss)); if (!ok.length) return null;
    const heals = ok.filter(m => ['wind', 'mend'].includes(m.id)); if (wounds() >= 9 && heals.length) return heals[0];
    const dmg = ok.filter(m => m.type); if (dmg.length) { const val = m => { const e = G.enemy; return (m.type ? dmgVs(e, { strike: 3, power: 6, cast: 4, cleave: 10, bash: 3, surge: 8, nova: 3, stab: 7, smoke: 2 }[m.id] + (m.type === 'phys' ? sum('atk') : m.type === 'magic' ? sum('sp') : 0), m.type, ['cast', 'surge', 'nova', 'stab', 'smoke'].includes(m.id)) : 0) * 10 - costSize(m); }; return dmg.sort((a, b) => val(b) - val(a))[0]; }
    return ok[0];
  }
  function tipText() {
    if (view === 'doors') return G.depth === 1 ? 'Tap the floor to walk, then walk into a glowing door to enter it. Campfires heal. The archway on the left is the exit: leave with enough treasure to bank your score. If you die, you lose it.' : 'Walk into a door, or use the arch on the left to cash out your treasure.';
    if (view === 'reward') return 'Free upgrade! Pick one. Most add tokens to your bag, which means more moves.';
    if (view === 'chest') return 'Treasure adds to your score but also clogs your bag. Bigger loot means a bigger risk of a trap.';
    if (view === 'camp') return 'Safe spot. Rest heals you, or Train adds one of each colour token for better turns.';
    if (view === 'shop') return 'Spend treasure to heal, clear fatigue or buy gear. Anything you skip is gone when you leave.';
    if (view === 'shrine') return 'A free gift. Pick one.';
    if (view !== 'fight') return '';
    const e = G.enemy;
    if (G.phase === 'act') { const b = bestMove(); return b ? `Pick a move. The ⭐ one is the best you can afford right now (${b.n}). Tokens you do not use go back in the bag.` : 'Nothing you pulled makes a move. Tap Pass. The tokens go back and you try again next turn.'; }
    if (!G.tray.length) return `Your turn! Tap Pull to grab a random token from your bag. 🔴 red = attack, 🟢 green = dodge or run, 🔵 blue = magic. ${e.weak ? `This ${e.n} is weak to ${TY[e.weak].split(' ')[1]}.` : ''}`;
    const b = bestMove(), junk = count(G.tray, 'w') + count(G.tray, 'f');
    if (junk >= stumbleAt() - 1) return `Careful! ${junk} junk tokens (☠ or z). One more and you stumble and lose the turn. Tap Stop & choose now.`;
    if (b) return `You can already do ${b.n}. Tap Stop & choose to use it, or pull more for a stronger move. Pulling junk (☠ z) is the risk.`;
    return 'Keep pulling until you have a matching set, like 2 red for a Strike. The odds panel below shows your chances.';
  }
  const tipHtml = () => { const t = tips ? tipText() : ''; return t ? `<div class="bcTip">💡 ${t}</div>` : ''; };
  function vHelp() {
    return `<div class="bcScene bcHelp"><h2>How to play</h2>
      <div class="bcStep1"><b>1. The goal</b><p>Fight your way down the dungeon, collect treasure ${tok('t')}, then tap <b>Leave</b> to bank it. Die and you lose the treasure. Deeper floors mean a higher score.</p></div>
      <div class="bcStep1"><b>2. Your health is a bag</b><p>Everything you have is a bag of tokens. ${tok('r')} red attacks, ${tok('g')} green dodges or runs, ${tok('b')} blue casts magic. Being hit adds wounds ${tok('w')} to the bag. You die at 16 wounds.</p></div>
      <div class="bcStep1"><b>3. Each turn: pull, stop, choose</b><p>Tap <b>Pull</b> to grab a random token. Keep pulling for a stronger set, then tap <b>Stop &amp; choose</b> and spend them on a move. Example: 2 ${tok('r')} = Strike. Unused tokens go back in the bag.</p></div>
      <div class="bcStep1"><b>4. Watch out for junk</b><p>Wounds ${tok('w')}, fatigue ${tok('f')} and coins ${tok('t')} do nothing and make good pulls rarer. Pull 4 wounds or fatigue in one turn and you stumble and lose it.</p></div>
      <div class="bcStep1"><b>5. Read the monster</b><p>The monster card shows its next two attacks and what it is weak to. Use that damage type for big hits. A ⚠️ means a heavy attack is coming.</p></div>
      <div class="bcStep1"><b>New? Start with the Fighter.</b><p>Tips appear on every screen and the ⭐ marks the best move you can afford. You can switch tips off from the menu.</p></div>
      <div class="bcRow"><button class="bcBtn go" data-helpback="1">Got it</button></div></div>`;
  }
  function vFight() {
    const e = G.enemy, pc = Math.max(0, e.hp) / e.max * 100;
    const junk = count(G.tray, 'w') + count(G.tray, 'f'), n = G.bag.length, pctOf = k => n ? Math.round(count(G.bag, k) / n * 100) : 0, junkP = n ? Math.round((count(G.bag, 'w') + count(G.bag, 'f')) / n * 100) : 0;
    const slots = Array.from({ length: grabMax() }, (_, i) => G.tray[i] ? tok(G.tray[i], 'pop') : '<i class="bt empty"></i>').join('');
    let body;
    if (G.phase === 'pull') {
      body = `<div class="bcPull"><div class="bcNeed">👜 Pull tokens, then choose a move. <small>Stop whenever you like.</small></div><div class="bcTray">${slots}</div>
        <div class="bcMeter">Junk <b class="${junk >= stumbleAt() - 1 ? 'warn' : ''}">${junk}/${stumbleAt()}</b> before you stumble · next pull: ${pctOf('r')}% 🔴 ${pctOf('g')}% 🟢 ${pctOf('b')}% 🔵 ${junkP}% junk</div>
        <div class="bcRow"><button class="bcBtn big" data-pull="1">👜 Pull a token</button><button class="bcBtn go" data-stop="1" ${G.tray.length ? '' : 'disabled'}>✋ Stop &amp; choose</button></div>
        ${G.tray.length ? '' : '<div class="bcRow"><button class="bcBtn alt" data-breath="1">😮‍💨 Catch your breath (tokens return, +1 fatigue)</button></div>'}</div>${oddsPanel()}`;
    } else {
      const mv = myMoves().map(m => ({ m, ok: canPay(m) && !(m.id === 'flee' && e.boss) })).sort((a, b) => (b.ok - a.ok) || (costSize(b.m) - costSize(a.m)));
      const star = bestMove(); body = `<div class="bcPull"><div class="bcNeed">Your pull: <small>pick one move. Unspent tokens go back in the bag.</small></div><div class="bcTray">${toks(G.tray)}</div>
        <div class="acts">${mv.map(({ m, ok }) => `<button class="bcAct${m.cls ? ' sp' : ''}${star && star.id === m.id ? ' star' : ''}" data-use="${m.id}" ${ok ? '' : 'disabled'}><b>${star && star.id === m.id ? '⭐ ' : ''}${m.e} ${m.n}</b><span>${toks(Object.entries(m.c()).flatMap(([k, c]) => Array(c).fill(k)))}</span><small>${m.id === 'flee' && e.boss ? 'cannot flee a boss' : m.d()}</small></button>`).join('')}</div>
        <div class="bcRow"><button class="bcBtn alt" data-pass="1">Pass (waste the turn)</button></div></div>`;
    }
    const traits = `${e.weak ? ` · weak to ${TY[e.weak]}` : ''}${e.res ? ` · resists ${TY[e.res]}` : ''}`;
    return `<div class="bcFight"><div class="bcFoe"><div class="bcFoeE">${e.e}</div><div class="bcFoeI"><b>${e.n}${e.boss ? ' · BOSS' : ''}</b><div class="bcHp"><i style="width:${pc}%"></i></div><small>${Math.max(0, e.hp)}/${e.max} HP${e.arm ? ` · armor ${e.arm}` : ''}${e.sticky ? ' · sticky (fatigue, 1 less wound)' : ''}${e.flurry ? ' · flurry' : ''}</small><small class="bcTraits">${traits.slice(3)}</small><div class="bcIntent">${G.stun ? '❄️ It is stunned and will lose its attack.' : G.dodge ? '💨 You are ready to dodge.' : `Next: ${intentTxt(e, 0)} · then: ${intentTxt(e, 1)}`}</div></div></div>
      <div class="bcLog">${G.log.map((l, i) => `<p style="opacity:${1 - i * 0.22}">${l}</p>`).join('')}</div>${body}${bagPanel()}</div>`;
  }
  function vReward() {
    const r = G.reward;
    return `<div class="bcScene"><h2>${r.boss ? '👑 Boss down!' : 'Victory!'}</h2><p>${r.foe.e} ${r.foe.n} drops <b>${r.gold}</b> ${tok('t')} treasure. It is in your bag now. It will get in the way.${r.boss ? ' You heal 3 wounds.' : ''}</p>
      ${r.took ? '' : `<p>Take one:</p><div class="bcRow">${r.items.map((it, i) => `<button class="bcBtn item" data-item="${i}">${it.e} ${it.n}<small>${it.d}</small></button>`).join('')}</div>`}
      <div class="bcRow"><button class="bcBtn ${r.took ? 'go' : 'alt'}" data-next="1">${r.took ? 'Onward ›' : 'Take nothing ›'}</button></div></div>`;
  }
  function vChest() {
    return `<div class="bcScene"><h2>📦 A chest</h2><p>It might be trapped. Treasure goes into the bag as dead weight.</p><div class="bcRow">
      <button class="bcBtn" data-chest="0">Take 3 ${tok('t')}<small>35% trap: +2 wounds</small></button><button class="bcBtn" data-chest="1">Take 6 ${tok('t')}<small>65% trap: +3 wounds</small></button><button class="bcBtn alt" data-chest="2">Walk away</button></div></div>`;
  }
  function vCamp() {
    return `<div class="bcScene"><h2>🔥 A quiet campfire</h2><p>You sit. The dungeon holds its breath.</p><div class="bcRow"><button class="bcBtn" data-camp="0">Rest<small>Heal ${G.asc >= 4 ? 2 : 4} wounds and 2 fatigue</small></button><button class="bcBtn" data-camp="1">Train<small>Add ${tok('r')}${tok('g')}${tok('b')} to the bag</small></button></div></div>`;
  }
  function vShop() {
    G.shopItems = G.shopItems || threeItems(R('shop')); const g = gold();
    const row = (id, label, sub, cost) => `<button class="bcBtn" data-shop="${id}" ${g >= cost ? '' : 'disabled'}>${label}<small>${sub}</small><span class="bcCost">${cost} ${tok('t')}</span></button>`;
    return `<div class="bcScene"><h2>🧌 The Merchant</h2><p>Treasure is score, but it is also dead weight in your bag. Spend it to travel lighter. You have <b>${g}</b> ${tok('t')}.</p><div class="bcRow">
      ${row('heal', '🩹 Bandages', 'Heal 3 wounds', 1)}${row('purge', '🧂 Smelling salts', 'Remove 3 fatigue', 1)}${row('add', '🎲 Weighted tokens', 'Add 2 of your class colour', 2)}</div>
      <p>Gear:</p><div class="bcRow">${G.shopItems.map((it, i) => `<button class="bcBtn item" data-shopi="${i}" ${g >= 3 ? '' : 'disabled'}>${it.e} ${it.n}<small>${it.d}</small><span class="bcCost">3 ${tok('t')}</span></button>`).join('')}</div>
      <div class="bcRow"><button class="bcBtn go" data-leaveshop="1">Move on ›</button></div></div>`;
  }
  function vShrine() {
    G.shrine = G.shrine || threeItems(R('shrine'));
    return `<div class="bcScene"><h2>⛩️ A humming shrine</h2><p>Take one gift.</p><div class="bcRow">${G.shrine.map((it, i) => `<button class="bcBtn item" data-shr="${i}">${it.e} ${it.n}<small>${it.d}</small></button>`).join('')}</div></div>`;
  }
  function statsHtml() {
    const s = G.stats, luck = s.junk - s.expJunk, fav = Object.entries(s.moves).sort((a, b) => b[1] - a[1])[0];
    const luckTxt = !s.pulls ? 'no pulls' : Math.abs(luck) < 1 ? 'about average' : luck > 0 ? `unlucky (${s.junk} junk vs ${s.expJunk.toFixed(1)} expected)` : `lucky (${s.junk} junk vs ${s.expJunk.toFixed(1)} expected)`;
    const row = (a, b) => `<div class="bcSt"><span>${a}</span><b>${b}</b></div>`;
    return `<div class="bcStats"><h3>Run report</h3>${row('Pull luck', luckTxt)}${row('Tokens pulled', s.pulls)}${row('Stumbles', s.stumbles)}${row('Fights won', s.fights)}${row('Damage dealt', s.dealt)}${row('Biggest hit', s.biggest)}${row('Wounds taken', s.taken)}${row('Favourite move', fav ? `${fav[0]} ×${fav[1]}` : 'none')}${row('Turns fought', s.turns)}${G.end.dead ? row('Killed by', G.killer || 'a chest trap') : ''}</div>`;
  }
  function vEnd() {
    const x = G.end, g = gold(), base = (x.dead ? 0 : g * 10) + G.depth * 5 + G.bosses * 20;
    return `<div class="bcScene"><h2>${x.dead ? '☠️ The dungeon keeps you' : '🏃 You escaped!'}</h2><p>${x.dead ? `Too many wounds. You fell on depth <b>${G.depth}</b> and the treasure stayed behind.` : `You climbed out with <b>${g}</b> ${tok('t')} treasure from depth <b>${G.depth}</b>${G.bosses ? ` after robbing ${G.bosses} boss${G.bosses > 1 ? 'es' : ''}` : ''}.`}</p>
      <p class="bcScore">Score ${x.score}${x.nb ? ' · NEW BEST!' : ''}</p><small class="bcHint">${x.dead ? '' : `treasure ${g}×10 + `}depth ${G.depth}×5 + bosses ${G.bosses}×20 = ${base}${G.asc ? ` · difficulty ${G.asc} ×${mult()}` : ''}${G.daily ? ` · daily ${G.daily}` : ''}</small>
      ${x.unlocked ? `<p class="bcUnlock">⬆️ Difficulty ${G.asc + 1} unlocked!</p>` : ''}${statsHtml()}<div class="bcRow"><button class="bcBtn go" data-again="1">Descend again</button><button class="bcBtn alt" data-menu="1">Menu</button></div></div>`;
  }
  function bind() {
    const on = (sel, fn) => main.querySelectorAll(sel).forEach(b => { b.onclick = () => fn(b); });
    on('[data-cls]', b => { newRun(b.dataset.cls); });
    on('[data-mode]', b => { mode = b.dataset.mode; render(); });
    on('[data-asc]', b => { ascSel = Math.max(0, Math.min(best().asc || 0, ascSel + +b.dataset.asc)); render(); });
    on('[data-help]', () => { view = 'help'; const b = best(); b.seen = 1; putBest(b); render(); });
    on('[data-helpback]', () => { view = 'menu'; render(); });
    on('[data-tips]', () => { tips = !tips; try { localStorage.setItem('ryoft-bag-tips', tips ? 'on' : 'off'); } catch (e) { /* ignore */ } render(); });
    on('[data-exit]', () => { stop(); onExit(); });
    on('[data-door]', b => enterDoor(+b.dataset.door)); on('[data-stay]', () => { G.askLeave = false; render(); });
    on('[data-leave]', () => leave());
    on('[data-pull]', () => pull()); on('[data-stop]', () => stopPull()); on('[data-use]', b => use(b.dataset.use)); on('[data-pass]', () => pass()); on('[data-breath]', () => breath());
    on('[data-shop]', b => { const id = b.dataset.shop, c = id === 'add' ? 2 : 1; if (gold() < c) return; removeKind('t', c); if (id === 'heal') heal(3); else if (id === 'purge') removeKind('f', 3); else { const col = G.cls === 'fighter' ? 'r' : G.cls === 'wizard' ? 'b' : 'g'; G.bag.push(col, col); } render(); });
    on('[data-shopi]', b => { if (gold() < 3) return; removeKind('t', 3); const i = +b.dataset.shopi; giveItem(G.shopItems[i]); G.shopItems.splice(i, 1); render(); });
    on('[data-leaveshop]', () => { G.depth++; nextDoors(); });
    on('[data-item]', b => { giveItem(G.reward.items[+b.dataset.item]); G.reward.took = true; render(); });
    on('[data-next]', () => { G.depth++; nextDoors(); });
    on('[data-chest]', b => { const k = +b.dataset.chest; if (k < 2) { const n = k ? 6 : 3, trap = R('trap' + k)() < (k ? 0.65 : 0.35), w = k ? 3 : 2; for (let i = 0; i < n; i++) G.bag.push('t'); if (trap) { for (let i = 0; i < w; i++) G.bag.push('w'); if (wounds() >= WCAP) { G.killer = '📦 a chest trap'; return die(); } } } G.depth++; nextDoors(); });
    on('[data-camp]', b => { if (b.dataset.camp === '0') { heal(G.asc >= 4 ? 2 : 4); removeKind('f', 2); } else addTokens({ r: 1, g: 1, b: 1 }); G.depth++; nextDoors(); });
    on('[data-shr]', b => { giveItem(G.shrine[+b.dataset.shr]); G.shrine = null; G.depth++; nextDoors(); });
    on('[data-again]', () => { view = 'menu'; render(); }); on('[data-menu]', () => { view = 'menu'; render(); });
  }
  function build() {
    root = document.createElement('div'); root.id = 'bagc'; root.hidden = true;
    root.innerHTML = '<div class="bcTop"><button class="bcBack" id="bcBack">‹ Menu</button><div class="bcBar" id="bcBar"></div></div><div class="bcView" id="bcView" hidden><canvas id="bcCv"></canvas></div><div class="bcMain" id="bcMain"></div>';
    document.body.appendChild(root); main = root.querySelector('#bcMain'); bar = root.querySelector('#bcBar'); vw = root.querySelector('#bcView'); cv = root.querySelector('#bcCv'); cx = cv.getContext('2d'); lc = document.createElement('canvas'); lx = lc.getContext('2d'); cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerdown', e => { onMove(e); onDown(e); }); cv.addEventListener('pointerleave', () => { SC.hover = null; });
    root.querySelector('#bcBack').onclick = () => { if (view === 'menu') { stop(); onExit(); } else { view = 'menu'; render(); } };
    window.addEventListener('keydown', e => { if (!running) return; if (e.key === 'Escape') { if (view === 'menu') { stop(); onExit(); } else { view = 'menu'; render(); } } else if ((e.key === ' ' || e.key === 'p') && view === 'fight' && G.phase === 'pull' && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) { pull(); e.preventDefault(); } else if (e.key === 'Enter' && view === 'fight') stopPull(); });
  }
  function open() { if (!root) build(); root.hidden = false; document.body.classList.add('bcOn'); running = true; view = best().seen ? 'menu' : 'help'; G = null; lastView = null; render(); cancelAnimationFrame(raf); lastT = performance.now(); raf = requestAnimationFrame(loop); }
  function stop() { running = false; cancelAnimationFrame(raf); if (root) root.hidden = true; document.body.classList.remove('bcOn'); }
  // exposed for tests only
  const _t = { st: () => ({ view, G }), view: () => view, unlock: n => { const b = best(); b.asc = n; putBest(b); }, setMode: m => { mode = m; }, fast: v => { SC.fast = v !== false; }, sc: () => SC };
  return { open, stop, _t };
}
