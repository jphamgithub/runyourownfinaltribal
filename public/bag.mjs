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
  let root, main, bar, G, view = 'menu', running = false;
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
  const heal = n => removeKind('w', n);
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
  function hit(e, base, type, pierce) { const d = dmgVs(e, base, type, pierce); e.hp -= d; G.stats.dealt += d; G.stats.biggest = Math.max(G.stats.biggest, d); return d; }
  const atk = (id, n, em, c, base, type, o = {}) => ({ id, n, e: em, c, type,
    d: () => { const v = G && G.enemy ? dmgVs(G.enemy, base(), type, o.pierce) : base(); return `${v} ${TY[type].split(' ')[1]} dmg${o.pierce ? ', ignores armor' : ''}${o.note ? ', ' + o.note : ''}${G && G.enemy ? tagOf(G.enemy, type) : ''}`; },
    run: e => { const v = hit(e, base(), type, o.pierce); log(`${n}: ${v} damage${tagOf(e, type)}.${o.after ? ' ' + o.after() : ''}`); } });
  const MOVES = [
    atk('strike', 'Strike', '⚔️', () => ({ r: 2 }), () => 3 + sum('atk'), 'phys'),
    atk('power', 'Power Strike', '🔨', () => ({ r: 3 }), () => 6 + sum('atk'), 'phys'),
    atk('cast', 'Cast', '✨', () => ({ b: 2 }), () => 4 + sum('sp'), 'magic', { pierce: 1 }),
    { id: 'dodge', n: 'Dodge', e: '💨', c: () => ({ g: 2 }), d: () => 'avoid the next hit', run: () => { G.dodge = true; log('You ready yourself to slip the blow.'); } },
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
    if (view !== 'fight' || G.phase !== 'pull') return;
    if (!G.bag.length) { log('The bag is empty! You fumble at nothing.'); return failTurn('Nothing left to pull.'); }
    const pj = (count(G.bag, 'w') + count(G.bag, 'f')) / G.bag.length; G.stats.pulls++; G.stats.expJunk += pj;
    const t = G.bag.splice(rnd(G.bag.length), 1)[0]; G.tray.push(t); if (t === 'w' || t === 'f') G.stats.junk++;
    if (count(G.tray, 'w') + count(G.tray, 'f') >= stumbleAt()) { G.stats.stumbles++; log('You pull too much junk and STUMBLE!'); return failTurn('Stumbled.'); }
    if (G.tray.length >= grabMax()) { G.phase = 'act'; log('Your hands are full. Choose a move.'); }
    render();
  }
  function stopPull() { if (view === 'fight' && G.phase === 'pull' && G.tray.length) { G.phase = 'act'; render(); } }
  function failTurn(why) { G.bag = G.bag.concat(G.tray); G.tray = []; G.phase = 'pull'; log(`Turn wasted. ${why}`); enemyTurn(); }
  function use(id) {
    const m = MOVES.find(x => x.id === id); if (!m || view !== 'fight' || G.phase !== 'act' || !canPay(m) || (id === 'flee' && G.enemy.boss)) return;
    const need = { ...m.c() }, keep = [];
    G.tray.forEach(k => { if (need[k] > 0) { need[k]--; G.spent.push(k); } else keep.push(k); });
    G.bag = G.bag.concat(keep); G.tray = []; G.phase = 'pull'; const e = G.enemy; G.stats.moves[m.n] = (G.stats.moves[m.n] || 0) + 1;
    if (m.run(e) === 'left') return;
    if (e.hp <= 0) return win();
    enemyTurn();
  }
  function pass() { if (view !== 'fight' || G.phase !== 'act') return; G.bag = G.bag.concat(G.tray); G.tray = []; G.phase = 'pull'; log('Nothing useful. You hold back and the turn slips by.'); enemyTurn(); }
  function breath() { if (view !== 'fight' || G.phase !== 'pull' || G.tray.length) return; G.bag = G.bag.concat(G.spent); G.spent = []; G.bag.push('f'); log('You catch your breath. Tokens return, but you gain 1 fatigue.'); enemyTurn(); }
  function enemyTurn() {
    const e = G.enemy; G.stats.turns++;
    if (G.stun) { log(`${e.n} is stunned and loses its attack.`); G.stun = false; G.dodge = false; }
    else if (G.dodge) { log(`${e.n} swings and misses.`); G.dodge = false; }
    else {
      const x = strike(e, e.intent), dealt = x.total; G.stats.taken += dealt;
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
    G.reward = { gold: g, boss: !!e.boss, foe: e, items: threeItems(R('reward')), took: false }; view = 'reward'; render();
  }

  /* ---------- end of run ---------- */
  function die() { G.done = true; const sc = scoreOf(false), nb = saveBest(sc, G.depth, false); G.end = { dead: true, score: sc, nb }; view = 'end'; render(); }
  function leave() { G.done = true; const before = best().asc || 0, sc = scoreOf(true), nb = saveBest(sc, G.depth, true); G.end = { dead: false, score: sc, nb, unlocked: (best().asc || 0) > before }; view = 'end'; render(); }

  /* ---------- rendering ---------- */
  const barHtml = () => !G || view === 'menu' ? '' : `${G.daily ? '<span title="Daily dungeon">📅</span>' : ''}${G.asc ? `<span title="Difficulty">⬆️<b>${G.asc}</b></span>` : ''}<span>🕳️ <b>${G.depth}</b></span><span>☠️ <b class="${wounds() >= WCAP - 3 ? 'warn' : ''}">${wounds()}/${WCAP}</b></span><span>💰 <b>${gold()}</b></span><span>🎒 <b>${total()}</b></span>`;
  function bagPanel() {
    const c = k => count(G.bag, k), kinds = ['r', 'g', 'b', 'w', 'f', 't'];
    return `<div class="bcBag"><div class="bcBagT">👜 In the bag: ${G.bag.length}${G.spent.length ? ` · spent: ${G.spent.length}` : ''}</div><div class="bcChips">${kinds.map(k => `<span class="bcChip">${tok(k)}<b>${c(k)}</b></span>`).join('')}</div></div>`;
  }
  function render() {
    if (!root) return; bar.innerHTML = barHtml();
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
    return `<div class="bcScene"><h2>${G.depth % 5 === 0 ? 'The stairs are guarded.' : 'Three doors. Pick one.'}</h2><div class="bcRow">${G.doors.map((d, i) => `<button class="bcDoor" data-door="${i}"><span>${DOOR[d.k][0]}</span><b>${d.k === 'fight' ? 'Monster' : d.k === 'chest' ? 'Treasure' : d.k === 'camp' ? 'Campfire' : d.k === 'shrine' ? 'Shrine' : d.k === 'shop' ? 'Merchant' : 'BOSS'}</b><small>${DOOR[d.k][1]}</small></button>`).join('')}</div>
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
    if (view === 'doors') return G.depth === 1 ? 'Pick a door. Monster doors give treasure and upgrades. Campfires heal. When you have enough treasure, tap Leave to bank your score. If you die, you lose it.' : 'Pick a door, or tap Leave to cash out your treasure.';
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
    on('[data-door]', b => { const d = G.doors[+b.dataset.door]; if (d.k === 'fight') startFight(false); else if (d.k === 'boss') startFight(true); else { if (d.k === 'shrine') G.shrine = null; if (d.k === 'shop') G.shopItems = null; view = d.k; render(); } });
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
    root.innerHTML = '<div class="bcTop"><button class="bcBack" id="bcBack">‹ Menu</button><div class="bcBar" id="bcBar"></div></div><div class="bcMain" id="bcMain"></div>';
    document.body.appendChild(root); main = root.querySelector('#bcMain'); bar = root.querySelector('#bcBar');
    root.querySelector('#bcBack').onclick = () => { if (view === 'menu') { stop(); onExit(); } else { view = 'menu'; render(); } };
    window.addEventListener('keydown', e => { if (!running) return; if (e.key === 'Escape') { if (view === 'menu') { stop(); onExit(); } else { view = 'menu'; render(); } } else if ((e.key === ' ' || e.key === 'p') && view === 'fight' && G.phase === 'pull' && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) { pull(); e.preventDefault(); } else if (e.key === 'Enter' && view === 'fight') stopPull(); });
  }
  function open() { if (!root) build(); root.hidden = false; document.body.classList.add('bcOn'); running = true; view = best().seen ? 'menu' : 'help'; G = null; render(); }
  function stop() { running = false; if (root) root.hidden = true; document.body.classList.remove('bcOn'); }
  // exposed for tests only
  const _t = { st: () => ({ view, G }), view: () => view, unlock: n => { const b = best(); b.asc = n; putBest(b); }, setMode: m => { mode = m; } };
  return { open, stop, _t };
}
