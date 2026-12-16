/* Bag Crawler: a push-your-luck dungeon crawl. Everything lives in a bag you pull from blind.
   Self-contained: own DOM, own storage key, no shared state with the other games. */
export function createBag(env) {
  const { onExit } = env;
  const KEY = 'ryoft-bag-best';
  const WCAP = 16;
  const rnd = n => (Math.random() * n) | 0;
  const pick = a => a[rnd(a.length)];
  const best = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const saveBest = (score, depth) => { const b = best(); const nb = { score: Math.max(b.score || 0, score), depth: Math.max(b.depth || 0, depth) }; try { localStorage.setItem(KEY, JSON.stringify(nb)); } catch (e) { /* ignore */ } return score > (b.score || 0); };
  const TOK = { r: 'Strength', g: 'Agility', b: 'Magic', w: 'Wound', f: 'Fatigue', t: 'Treasure' };
  const tok = (k, extra = '') => `<i class="bt ${k} ${extra}" title="${TOK[k]}"></i>`;
  const toks = (arr, extra) => arr.map(k => tok(k, extra)).join('');
  const ICON = { r: '🔴', g: '🟢', b: '🔵' };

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
  const FOES = [
    { n: 'Cave Rat', e: '🐀', hp: 5, dmg: 1, from: 1 }, { n: 'Bat Swarm', e: '🦇', hp: 4, dmg: 1, flurry: 1, from: 1 }, { n: 'Slime', e: '🫧', hp: 9, dmg: 1, sticky: 1, from: 1 },
    { n: 'Skeleton', e: '💀', hp: 8, dmg: 2, arm: 1, from: 3 }, { n: 'Goblin', e: '👺', hp: 8, dmg: 2, from: 3 }, { n: 'Web Spider', e: '🕷️', hp: 8, dmg: 2, sticky: 1, from: 3 },
    { n: 'Ghost', e: '👻', hp: 9, dmg: 2, arm: 3, from: 6 }, { n: 'Ogre', e: '🧌', hp: 17, dmg: 3, from: 6 },
  ];
  const BOSSES = [
    { n: 'Goblin King', e: '🤴', hp: 18, dmg: 2, arm: 1, boss: 1 }, { n: 'Bone Dragon', e: '🐉', hp: 32, dmg: 3, arm: 2, boss: 1 }, { n: 'The Hollow Lich', e: '🧙', hp: 50, dmg: 5, arm: 2, sticky: 1, boss: 1 },
  ];

  /* ---------- state ---------- */
  let root, main, bar, G, view = 'menu', running = false, built = false;
  const sum = f => G.items.reduce((a, i) => a + (i[f] || 0), 0);
  const count = (arr, k) => arr.filter(x => x === k).length;
  const total = () => G.bag.length + G.spent.length + G.tray.length;
  const wounds = () => count(G.bag, 'w') + count(G.spent, 'w') + count(G.tray, 'w');
  const gold = () => count(G.bag, 't') + count(G.spent, 't') + count(G.tray, 't');
  const stumbleAt = () => 4 + sum('stumble');
  const grabMax = () => 7 + sum('grab');
  function addTokens(add) { Object.entries(add || {}).forEach(([k, n]) => { for (let i = 0; i < n; i++) G.bag.push(k); }); }
  function removeKind(k, n) { let c = 0; for (const arr of [G.bag, G.spent]) { for (let i = arr.length - 1; i >= 0 && c < n; i--) if (arr[i] === k) { arr.splice(i, 1); c++; } } return c; }
  function giveItem(it) { G.items.push(it); addTokens(it.add); if (it.heal) removeKind('w', it.heal); }
  const heal = n => removeKind('w', n);
  function newRun(cls) {
    const C = CLASSES[cls];
    G = { depth: 1, cls, phase: 'pull', bag: [], spent: [], tray: [], items: [{ n: C.n, ...C.pas }], enemy: null, log: [], dodge: false, stun: false, bosses: 0, doors: [], done: false };
    addTokens(C.start);
    nextDoors();
  }
  const log = t => { G.log.unshift(t); G.log = G.log.slice(0, 4); };

  /* ---------- rooms ---------- */
  function nextDoors() {
    G.phase = 'pull'; G.tray = []; G.bag = G.bag.concat(G.spent); G.spent = [];
    if (G.depth % 5 === 0) G.doors = [{ k: 'boss' }]; else {
      const pool = ['fight', 'fight', 'fight', 'chest', 'shop', 'camp', 'shrine'], d = [];
      while (d.length < 3) { const k = pick(pool); if (d.filter(x => x.k === k).length < (k === 'fight' ? 2 : 1)) d.push({ k }); }
      if (!d.some(x => x.k === 'fight')) d[0] = { k: 'fight' };
      G.doors = d;
    }
    view = 'doors'; render();
  }
  function startFight(boss) {
    const dep = G.depth;
    const base = boss ? BOSSES[(dep / 5 - 1) % 3] : pick(FOES.filter(f => f.from <= dep));
    const sc = boss ? Math.floor((dep - 5) / 15) * 8 : 0;
    G.enemy = { ...base, hp: base.hp + Math.floor(dep * (boss ? 0.5 : 0.9)) + sc, dmg: base.dmg + Math.floor(dep / (boss ? 8 : 4)), arm: base.arm || 0 };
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
  const hit = (e, base, pierce) => { const d = pierce ? base : Math.max(1, base - e.arm); e.hp -= d; return d; };
  const MOVES = [
    { id: 'strike', n: 'Strike', e: '⚔️', c: () => ({ r: 2 }), d: () => `${3 + sum('atk')} dmg`, run: e => log(`You strike for ${hit(e, 3 + sum('atk'))}.`) },
    { id: 'power', n: 'Power Strike', e: '🔨', c: () => ({ r: 3 }), d: () => `${6 + sum('atk')} dmg`, run: e => log(`A crushing blow for ${hit(e, 6 + sum('atk'))}!`) },
    { id: 'cast', n: 'Cast', e: '✨', c: () => ({ b: 2 }), d: () => `${4 + sum('sp')} dmg, ignores armor`, run: e => log(`Magic burns for ${hit(e, 4 + sum('sp'), 1)}.`) },
    { id: 'dodge', n: 'Dodge', e: '💨', c: () => ({ g: 2 }), d: () => 'avoid the next hit', run: () => { G.dodge = true; log('You ready yourself to slip the blow.'); } },
    { id: 'flee', n: 'Flee', e: '🏃', c: () => ({ g: Math.max(1, 3 - sum('flee')) }), d: () => 'leave, no loot', run: () => { log('You bolt for the stairs.'); G.depth++; nextDoors(); return 'left'; } },
    { id: 'cleave', n: 'Cleave', cls: 'fighter', e: '🪓', c: () => ({ r: 4 }), d: () => `${10 + sum('atk')} dmg`, run: e => log(`CLEAVE! ${hit(e, 10 + sum('atk'))} damage.`) },
    { id: 'bash', n: 'Shield Bash', cls: 'fighter', e: '🛡️', c: () => ({ r: 2, g: 1 }), d: () => `${3 + sum('atk')} dmg and the foe loses its attack`, run: e => { G.stun = true; log(`Bash for ${hit(e, 3 + sum('atk'))}. It reels.`); } },
    { id: 'wind', n: 'Second Wind', cls: 'fighter', e: '😤', c: () => ({ r: 2, b: 1 }), d: () => 'heal 3 wounds', run: () => { heal(3); log('You breathe through the pain. Heal 3.'); } },
    { id: 'surge', n: 'Arcane Surge', cls: 'wizard', e: '🌩️', c: () => ({ b: 3 }), d: () => `${8 + sum('sp')} dmg, ignores armor`, run: e => log(`Arcane Surge for ${hit(e, 8 + sum('sp'), 1)}!`) },
    { id: 'nova', n: 'Frost Nova', cls: 'wizard', e: '❄️', c: () => ({ b: 2, g: 1 }), d: () => `${3 + sum('sp')} dmg and the foe loses its attack`, run: e => { G.stun = true; log(`Frost for ${hit(e, 3 + sum('sp'), 1)}. It freezes solid.`); } },
    { id: 'mend', n: 'Mend', cls: 'wizard', e: '💚', c: () => ({ b: 2, r: 1 }), d: () => 'heal 3 wounds', run: () => { heal(3); log('Warm light knits you up. Heal 3.'); } },
    { id: 'stab', n: 'Backstab', cls: 'thief', e: '🗡️', c: () => ({ g: 2, r: 1 }), d: () => '7 dmg, ignores armor', run: e => log(`Backstab for ${hit(e, 7, 1)}!`) },
    { id: 'smoke', n: 'Smoke Bomb', cls: 'thief', e: '💣', c: () => ({ g: 3 }), d: () => 'dodge the next hit and deal 2', run: e => { G.dodge = true; log(`Smoke! You vanish and nick it for ${hit(e, 2, 1)}.`); } },
    { id: 'pilfer', n: 'Pilfer', cls: 'thief', e: '🪙', c: () => ({ g: 2, b: 1 }), d: () => 'lift 2 treasure (score, but dead weight)', run: () => { G.bag.push('t', 't'); log('Light fingers. +2 treasure in the bag.'); } },
  ];
  const myMoves = () => MOVES.filter(m => !m.cls || m.cls === G.cls);
  const canPay = m => Object.entries(m.c()).every(([k, n]) => count(G.tray, k) >= n);
  const costSize = m => Object.values(m.c()).reduce((a, b) => a + b, 0);
  function pull() {
    if (view !== 'fight' || G.phase !== 'pull') return;
    if (!G.bag.length) { log('The bag is empty! You fumble at nothing.'); return failTurn('Nothing left to pull.'); }
    G.tray.push(G.bag.splice(rnd(G.bag.length), 1)[0]);
    if (count(G.tray, 'w') + count(G.tray, 'f') >= stumbleAt()) { log('You pull too much junk and STUMBLE!'); return failTurn('Stumbled.'); }
    if (G.tray.length >= grabMax()) { G.phase = 'act'; log('Your hands are full. Choose a move.'); }
    render();
  }
  function stopPull() { if (view === 'fight' && G.phase === 'pull' && G.tray.length) { G.phase = 'act'; render(); } }
  function failTurn(why) { G.bag = G.bag.concat(G.tray); G.tray = []; G.phase = 'pull'; log(`Turn wasted. ${why}`); enemyTurn(); }
  function use(id) {
    const m = MOVES.find(x => x.id === id); if (!m || view !== 'fight' || G.phase !== 'act' || !canPay(m) || (id === 'flee' && G.enemy.boss)) return;
    const need = { ...m.c() }, keep = [];
    G.tray.forEach(k => { if (need[k] > 0) { need[k]--; G.spent.push(k); } else keep.push(k); });
    G.bag = G.bag.concat(keep); G.tray = []; G.phase = 'pull'; const e = G.enemy;
    if (m.run(e) === 'left') return;
    if (e.hp <= 0) return win();
    enemyTurn();
  }
  function pass() { if (view !== 'fight' || G.phase !== 'act') return; G.bag = G.bag.concat(G.tray); G.tray = []; G.phase = 'pull'; log('Nothing useful. You hold back and the turn slips by.'); enemyTurn(); }
  function breath() { if (view !== 'fight' || G.phase !== 'pull' || G.tray.length) return; G.bag = G.bag.concat(G.spent); G.spent = []; G.bag.push('f'); log('You catch your breath. Tokens return, but you gain 1 fatigue.'); enemyTurn(); }
  function enemyTurn() {
    const e = G.enemy;
    if (G.stun) { log(`${e.n} is stunned and loses its attack.`); G.stun = false; G.dodge = false; }
    else if (G.dodge) { log(`${e.n} swings and misses.`); G.dodge = false; }
    else {
      const x = strike(e, e.intent), dealt = x.total;
      for (let j = 0; j < dealt; j++) G.bag.push('w'); if (x.fat) G.bag.push('f');
      log(dealt || x.fat ? `${e.n} hits you: ${dealt ? '+' + dealt + ' wound' + (dealt > 1 ? 's' : '') : 'no wounds'}${x.fat ? ' and +1 fatigue sticks to you' : ''}.` : `${e.n} hits your armor for nothing.`);
    }
    e.turn++; e.intent = intentAt(e, 0);
    if (wounds() >= WCAP) return die();
    render();
  }
  function win() {
    const e = G.enemy, g = e.boss ? 6 : 1 + Math.floor(G.depth / 4);
    G.bag = G.bag.concat(G.spent, G.tray); G.spent = []; G.tray = []; for (let i = 0; i < g; i++) G.bag.push('t');
    const lh = sum('leech'); if (lh) heal(lh); if (e.boss) { G.bosses++; heal(3); }
    G.reward = { gold: g, boss: !!e.boss, foe: e, items: threeItems(), took: false }; view = 'reward'; render();
  }
  const threeItems = () => { const p = ITEMS.slice(), o = []; while (o.length < 3) o.push(p.splice(rnd(p.length), 1)[0]); return o; };

  /* ---------- end of run ---------- */
  function die() { G.done = true; const sc = G.depth * 5 + G.bosses * 20; const nb = saveBest(sc, G.depth); G.end = { dead: true, score: sc, nb }; view = 'end'; render(); }
  function leave() { G.done = true; const sc = gold() * 10 + G.depth * 5 + G.bosses * 20; const nb = saveBest(sc, G.depth); G.end = { dead: false, score: sc, nb }; view = 'end'; render(); }

  /* ---------- rendering ---------- */
  const barHtml = () => !G || view === 'menu' ? '' : `<span>🕳️ Depth <b>${G.depth}</b></span><span>☠️ <b class="${wounds() >= WCAP - 3 ? 'warn' : ''}">${wounds()}/${WCAP}</b></span><span>💰 <b>${gold()}</b></span><span>🎒 <b>${total()}</b></span>`;
  function bagPanel() {
    const c = k => count(G.bag, k), kinds = ['r', 'g', 'b', 'w', 'f', 't'];
    return `<div class="bcBag"><div class="bcBagT">👜 In the bag: ${G.bag.length}${G.spent.length ? ` · spent: ${G.spent.length}` : ''}</div><div class="bcChips">${kinds.map(k => `<span class="bcChip">${tok(k)}<b>${c(k)}</b></span>`).join('')}</div></div>`;
  }
  function render() {
    if (!root) return; bar.innerHTML = barHtml();
    const v = { menu: vMenu, doors: vDoors, fight: vFight, reward: vReward, chest: vChest, camp: vCamp, shrine: vShrine, shop: vShop, end: vEnd }[view]; main.innerHTML = v(); bind();
  }
  function vMenu() {
    const b = best();
    return `<div class="bcMenu"><small>A PUSH-YOUR-LUCK DUNGEON CRAWL</small><h1>Bag Crawler</h1>
      <p>Your whole body is a bag of tokens. Each turn you pull tokens blind and decide when to stop, then spend what you pulled on a move. 🔴 Strength hits, 🟢 Agility dodges and flees, 🔵 Magic casts, and each class has special combos. Wounds <i class="bt w"></i> and fatigue <i class="bt f"></i> clog the bag, and treasure <i class="bt t"></i> is dead weight that does nothing but make it harder to find what you need.</p>
      <p>Pull too much junk and you stumble and lose your turn. Anything you pull but do not spend goes back in the bag. Dive as deep as you dare, rob the boss, and walk out with as much treasure as you can carry. Die, and the dungeon keeps it.</p>
      <p class="bcPick">Choose your class:</p><div class="bcRow">${Object.entries(CLASSES).map(([k, c]) => `<button class="bcBtn cls" data-cls="${k}">${c.e} ${c.n}<span class="bcDist">${toks(Array(c.start.r).fill('r'))}${toks(Array(c.start.g).fill('g'))}${toks(Array(c.start.b).fill('b'))}</span><small>${c.blurb}</small></button>`).join('')}</div>
      ${b.score ? `<em>Best score ${b.score} · deepest ${b.depth}</em>` : ''}<button class="bcBtn alt" data-exit="1">‹ Back to games</button></div>`;
  }
  const DOOR = { fight: ['⚔️', 'A growl behind the door'], chest: ['📦', 'A glint of treasure'], camp: ['🔥', 'Warm firelight'], shrine: ['⛩️', 'A humming shrine'], shop: ['🧌', 'A merchant who wants your gold'], boss: ['🚪', 'The boss door. Huge and cold.'] };
  function vDoors() {
    return `<div class="bcScene"><h2>${G.depth % 5 === 0 ? 'The stairs are guarded.' : 'Three doors. Pick one.'}</h2><div class="bcRow">${G.doors.map((d, i) => `<button class="bcDoor" data-door="${i}"><span>${DOOR[d.k][0]}</span><b>${d.k === 'fight' ? 'Monster' : d.k === 'chest' ? 'Treasure' : d.k === 'camp' ? 'Campfire' : d.k === 'shrine' ? 'Shrine' : d.k === 'shop' ? 'Merchant' : 'BOSS'}</b><small>${DOOR[d.k][1]}</small></button>`).join('')}</div>
      ${bagPanel()}<div class="bcRow"><button class="bcBtn alt" data-leave="1">🚪 Leave the dungeon with ${gold()} 💰 (score ${gold() * 10 + G.depth * 5 + G.bosses * 20})</button></div></div>`;
  }
  function intentTxt(e, k) { const x = strike(e, intentAt(e, k)), base = (e.turn + k) % 3 === 2; const w = x.total ? `${x.total} wound${x.total > 1 ? 's' : ''}` : 'no wounds'; return `${base ? '⚠️ ' : ''}${w}${x.fat ? ' + fatigue' : ''}`; }
  function vFight() {
    const e = G.enemy, pc = Math.max(0, e.hp) / e.max * 100;
    const junk = count(G.tray, 'w') + count(G.tray, 'f'), n = G.bag.length, pctOf = k => n ? Math.round(count(G.bag, k) / n * 100) : 0, junkP = n ? Math.round((count(G.bag, 'w') + count(G.bag, 'f')) / n * 100) : 0;
    const slots = Array.from({ length: grabMax() }, (_, i) => G.tray[i] ? tok(G.tray[i], 'pop') : '<i class="bt empty"></i>').join('');
    let body;
    if (G.phase === 'pull') {
      body = `<div class="bcPull"><div class="bcNeed">👜 Pull tokens, then choose a move. <small>Stop whenever you like.</small></div><div class="bcTray">${slots}</div>
        <div class="bcMeter">Junk <b class="${junk >= stumbleAt() - 1 ? 'warn' : ''}">${junk}/${stumbleAt()}</b> before you stumble · next pull: ${pctOf('r')}% 🔴 ${pctOf('g')}% 🟢 ${pctOf('b')}% 🔵 ${junkP}% junk</div>
        <div class="bcRow"><button class="bcBtn big" data-pull="1">👜 Pull a token</button><button class="bcBtn go" data-stop="1" ${G.tray.length ? '' : 'disabled'}>✋ Stop &amp; choose</button></div>
        ${G.tray.length ? '' : '<div class="bcRow"><button class="bcBtn alt" data-breath="1">😮‍💨 Catch your breath (tokens return, +1 fatigue)</button></div>'}</div>`;
    } else {
      const mv = myMoves().map(m => ({ m, ok: canPay(m) && !(m.id === 'flee' && e.boss) })).sort((a, b) => (b.ok - a.ok) || (costSize(b.m) - costSize(a.m)));
      body = `<div class="bcPull"><div class="bcNeed">Your pull: <small>pick one move. Unspent tokens go back in the bag.</small></div><div class="bcTray">${toks(G.tray)}</div>
        <div class="acts">${mv.map(({ m, ok }) => `<button class="bcAct${m.cls ? ' sp' : ''}" data-use="${m.id}" ${ok ? '' : 'disabled'}><b>${m.e} ${m.n}</b><span>${toks(Object.entries(m.c()).flatMap(([k, c]) => Array(c).fill(k)))}</span><small>${m.id === 'flee' && e.boss ? 'cannot flee a boss' : m.d()}</small></button>`).join('')}</div>
        <div class="bcRow"><button class="bcBtn alt" data-pass="1">Pass (waste the turn)</button></div></div>`;
    }
    return `<div class="bcFight"><div class="bcFoe"><div class="bcFoeE">${e.e}</div><div class="bcFoeI"><b>${e.n}${e.boss ? ' · BOSS' : ''}</b><div class="bcHp"><i style="width:${pc}%"></i></div><small>${Math.max(0, e.hp)}/${e.max} HP${e.arm ? ` · armor ${e.arm}` : ''}${e.sticky ? ' · sticky (fatigue, 1 less wound)' : ''}${e.flurry ? ' · flurry' : ''}</small><div class="bcIntent">${G.stun ? '❄️ It is stunned and will lose its attack.' : G.dodge ? '💨 You are ready to dodge.' : `Next: ${intentTxt(e, 0)} · then: ${intentTxt(e, 1)}`}</div></div></div>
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
    return `<div class="bcScene"><h2>🔥 A quiet campfire</h2><p>You sit. The dungeon holds its breath.</p><div class="bcRow"><button class="bcBtn" data-camp="0">Rest<small>Heal 4 wounds and 2 fatigue</small></button><button class="bcBtn" data-camp="1">Train<small>Add ${tok('r')}${tok('g')}${tok('b')} to the bag</small></button></div></div>`;
  }
  function vShop() {
    G.shopItems = G.shopItems || threeItems(); const g = gold();
    const row = (id, label, sub, cost) => `<button class="bcBtn" data-shop="${id}" ${g >= cost ? '' : 'disabled'}>${label}<small>${sub}</small><span class="bcCost">${cost} ${tok('t')}</span></button>`;
    return `<div class="bcScene"><h2>🧌 The Merchant</h2><p>Treasure is score, but it is also dead weight in your bag. Spend it to travel lighter. You have <b>${g}</b> ${tok('t')}.</p><div class="bcRow">
      ${row('heal', '🩹 Bandages', 'Heal 3 wounds', 1)}${row('purge', '🧂 Smelling salts', 'Remove 3 fatigue', 1)}${row('add', '🎲 Weighted tokens', 'Add 2 of your class colour', 2)}</div>
      <p>Gear:</p><div class="bcRow">${G.shopItems.map((it, i) => `<button class="bcBtn item" data-shopi="${i}" ${g >= 3 ? '' : 'disabled'}>${it.e} ${it.n}<small>${it.d}</small><span class="bcCost">3 ${tok('t')}</span></button>`).join('')}</div>
      <div class="bcRow"><button class="bcBtn go" data-leaveshop="1">Move on ›</button></div></div>`;
  }
  function vShrine() {
    G.shrine = G.shrine || threeItems();
    return `<div class="bcScene"><h2>⛩️ A humming shrine</h2><p>Take one gift.</p><div class="bcRow">${G.shrine.map((it, i) => `<button class="bcBtn item" data-shr="${i}">${it.e} ${it.n}<small>${it.d}</small></button>`).join('')}</div></div>`;
  }
  function vEnd() {
    const x = G.end, g = gold();
    return `<div class="bcScene"><h2>${x.dead ? '☠️ The dungeon keeps you' : '🏃 You escaped!'}</h2><p>${x.dead ? `Too many wounds. You fell on depth <b>${G.depth}</b> and the treasure stayed behind.` : `You climbed out with <b>${g}</b> ${tok('t')} treasure from depth <b>${G.depth}</b>${G.bosses ? ` after robbing ${G.bosses} boss${G.bosses > 1 ? 'es' : ''}` : ''}.`}</p>
      <p class="bcScore">Score ${x.score}${x.nb ? ' · NEW BEST!' : ''}</p><div class="bcRow"><button class="bcBtn go" data-again="1">Descend again</button><button class="bcBtn alt" data-menu="1">Menu</button></div></div>`;
  }
  function bind() {
    const on = (sel, fn) => main.querySelectorAll(sel).forEach(b => { b.onclick = () => fn(b); });
    on('[data-cls]', b => { newRun(b.dataset.cls); });
    on('[data-exit]', () => { stop(); onExit(); });
    on('[data-door]', b => { const d = G.doors[+b.dataset.door]; if (d.k === 'fight') startFight(false); else if (d.k === 'boss') startFight(true); else { if (d.k === 'shrine') G.shrine = null; if (d.k === 'shop') G.shopItems = null; view = d.k; render(); } });
    on('[data-leave]', () => leave());
    on('[data-pull]', () => pull()); on('[data-stop]', () => stopPull()); on('[data-use]', b => use(b.dataset.use)); on('[data-pass]', () => pass()); on('[data-breath]', () => breath());
    on('[data-shop]', b => { const id = b.dataset.shop, c = id === 'add' ? 2 : 1; if (gold() < c) return; removeKind('t', c); if (id === 'heal') heal(3); else if (id === 'purge') removeKind('f', 3); else { const col = G.cls === 'fighter' ? 'r' : G.cls === 'wizard' ? 'b' : 'g'; G.bag.push(col, col); } render(); });
    on('[data-shopi]', b => { if (gold() < 3) return; removeKind('t', 3); const i = +b.dataset.shopi; giveItem(G.shopItems[i]); G.shopItems.splice(i, 1); render(); });
    on('[data-leaveshop]', () => { G.depth++; nextDoors(); });
    on('[data-item]', b => { giveItem(G.reward.items[+b.dataset.item]); G.reward.took = true; render(); });
    on('[data-next]', () => { G.depth++; nextDoors(); });
    on('[data-chest]', b => { const k = +b.dataset.chest; if (k < 2) { const n = k ? 6 : 3, trap = Math.random() < (k ? 0.65 : 0.35), w = k ? 3 : 2; for (let i = 0; i < n; i++) G.bag.push('t'); if (trap) { for (let i = 0; i < w; i++) G.bag.push('w'); if (wounds() >= WCAP) return die(); } } G.depth++; nextDoors(); });
    on('[data-camp]', b => { if (b.dataset.camp === '0') { heal(4); removeKind('f', 2); } else addTokens({ r: 1, g: 1, b: 1 }); G.depth++; nextDoors(); });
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
  function open() { if (!root) build(); root.hidden = false; document.body.classList.add('bcOn'); running = true; view = 'menu'; G = null; render(); }
  function stop() { running = false; if (root) root.hidden = true; document.body.classList.remove('bcOn'); }
  // exposed for tests only
  const _t = { st: () => ({ view, G }), view: () => view };
  return { open, stop, _t };
}
