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
  function newRun(startIdx) {
    G = { depth: 1, bag: [], spent: [], tray: [], items: [], enemy: null, sel: null, log: [], dodge: false, bosses: 0, doors: [], done: false };
    addTokens({ r: 4, g: 4, b: 3 }); giveItem(ITEMS[startIdx]);
    nextDoors();
  }
  const log = t => { G.log.unshift(t); G.log = G.log.slice(0, 4); };

  /* ---------- rooms ---------- */
  function nextDoors() {
    G.sel = null; G.tray = []; G.bag = G.bag.concat(G.spent); G.spent = [];
    if (G.depth % 5 === 0) G.doors = [{ k: 'boss' }]; else {
      const pool = ['fight', 'fight', 'fight', 'chest', 'chest', 'camp', 'shrine'], d = [];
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
    G.enemy.max = G.enemy.hp; G.enemy.intent = rollIntent(); G.spent = []; G.tray = []; G.sel = null; G.dodge = false; G.log = [];
    log(boss ? `${base.e} ${base.n} blocks the stairs.` : `${base.e} A ${base.n} lunges out of the dark.`); view = 'fight'; render();
  }
  const rollIntent = () => G.enemy.dmg + (Math.random() < 0.25 ? 1 : 0);

  /* ---------- fighting ---------- */
  const ACTS = {
    attack: { n: 'Attack', e: '⚔️', col: 'r', need: () => 2 },
    cast: { n: 'Cast', e: '✨', col: 'b', need: () => 2 },
    dodge: { n: 'Dodge', e: '💨', col: 'g', need: () => 2 },
    flee: { n: 'Flee', e: '🏃', col: 'g', need: () => Math.max(1, 3 - sum('flee')) },
  };
  const actDesc = k => ({ attack: `${3 + sum('atk')} dmg (armor blocks some)`, cast: `${4 + sum('sp')} dmg, ignores armor`, dodge: 'avoid the next hit', flee: 'leave, no loot' }[k]);
  function pull() {
    if (view !== 'fight' || !G.sel) return;
    const a = ACTS[G.sel];
    if (!G.bag.length) { log('The bag is empty! You fumble at nothing.'); return failTurn('Out of tokens.'); }
    G.tray.push(G.bag.splice(rnd(G.bag.length), 1)[0]);
    const junk = count(G.tray, 'w') + count(G.tray, 'f');
    if (junk >= stumbleAt()) { log('You pull too much junk and STUMBLE!'); return failTurn('Stumbled.'); }
    if (G.tray.length >= grabMax() && count(G.tray, a.col) < a.need()) { log('Out of breath. The moment passes.'); return failTurn('Out of breath.'); }
    render();
  }
  function failTurn(why) { G.bag = G.bag.concat(G.tray); G.tray = []; G.sel = null; log(`Turn wasted. ${why}`); enemyTurn(); }
  function commit() {
    const a = ACTS[G.sel], n = count(G.tray, a.col); if (n < a.need()) return;
    const extra = n - a.need(), used = G.tray.filter(x => x === a.col), rest = G.tray.filter(x => x !== a.col);
    G.spent = G.spent.concat(used); G.bag = G.bag.concat(rest); G.tray = []; const k = G.sel; G.sel = null; const e = G.enemy;
    if (k === 'attack') { const d = Math.max(1, 3 + sum('atk') + extra - e.arm); e.hp -= d; log(`You strike for ${d}${extra ? ` (${extra} extra pull${extra > 1 ? 's' : ''}!)` : ''}.`); }
    else if (k === 'cast') { const d = 4 + sum('sp') + extra; e.hp -= d; log(`Magic burns for ${d}.`); }
    else if (k === 'dodge') { G.dodge = true; log('You ready yourself to slip the next blow.'); if (extra) { e.hp -= extra; log(`...and counter for ${extra}.`); } }
    else if (k === 'flee') { log('You bolt for the stairs.'); G.depth++; return nextDoors(); }
    if (e.hp <= 0) return win();
    enemyTurn();
  }
  function breath() { if (view !== 'fight' || G.sel) return; G.bag = G.bag.concat(G.spent); G.spent = []; G.bag.push('f'); log('You catch your breath. Tokens return, but you gain 1 fatigue.'); enemyTurn(); }
  function enemyTurn() {
    const e = G.enemy;
    if (G.dodge) { log(`${e.n} swings and misses.`); G.dodge = false; }
    else {
      const hits = e.flurry ? 2 : 1; let dealt = 0;
      for (let i = 0; i < hits; i++) { const per = e.flurry ? 1 : e.intent, d = Math.max(e.boss ? 1 : 0, per - sum('arm') - (e.sticky ? 1 : 0)); dealt += d; for (let j = 0; j < d; j++) G.bag.push('w'); }
      if (e.sticky && (e.boss || e.intent - sum('arm') > 0)) G.bag.push('f');
      log(dealt || e.sticky ? `${e.n} hits you: ${dealt ? '+' + dealt + ' wound' + (dealt > 1 ? 's' : '') : 'no wounds'}${e.sticky ? ' but +1 fatigue sticks to you' : ''}.` : `${e.n} hits your armor for nothing.`);
    }
    e.intent = rollIntent();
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
    const v = { menu: vMenu, doors: vDoors, fight: vFight, reward: vReward, chest: vChest, camp: vCamp, shrine: vShrine, end: vEnd }[view]; main.innerHTML = v(); bind();
  }
  function vMenu() {
    const b = best();
    return `<div class="bcMenu"><small>A PUSH-YOUR-LUCK DUNGEON CRAWL</small><h1>Bag Crawler</h1>
      <p>Your whole body is a bag of tokens. Every move means pulling blind. 🔴 Strength attacks, 🟢 Agility dodges and flees, 🔵 Magic casts. Wounds <i class="bt w"></i> and fatigue <i class="bt f"></i> clog the bag, and treasure <i class="bt t"></i> is dead weight that does nothing but make it harder to find what you need.</p>
      <p>Pull too much junk and you stumble and lose your turn. Dive as deep as you dare, rob the boss, and walk out with as much treasure as you can carry. Die, and the dungeon keeps it.</p>
      <p class="bcPick">Pick your starting gear:</p><div class="bcRow">${[0, 4, 2].map(i => `<button class="bcBtn" data-start="${i}">${ITEMS[i].e} ${ITEMS[i].n}<small>${ITEMS[i].d}</small></button>`).join('')}</div>
      ${b.score ? `<em>Best score ${b.score} · deepest ${b.depth}</em>` : ''}<button class="bcBtn alt" data-exit="1">‹ Back to games</button></div>`;
  }
  const DOOR = { fight: ['⚔️', 'A growl behind the door'], chest: ['📦', 'A glint of treasure'], camp: ['🔥', 'Warm firelight'], shrine: ['⛩️', 'A humming shrine'], boss: ['🚪', 'The boss door. Huge and cold.'] };
  function vDoors() {
    return `<div class="bcScene"><h2>${G.depth % 5 === 0 ? 'The stairs are guarded.' : 'Three doors. Pick one.'}</h2><div class="bcRow">${G.doors.map((d, i) => `<button class="bcDoor" data-door="${i}"><span>${DOOR[d.k][0]}</span><b>${d.k === 'fight' ? 'Monster' : d.k === 'chest' ? 'Treasure' : d.k === 'camp' ? 'Campfire' : d.k === 'shrine' ? 'Shrine' : 'BOSS'}</b><small>${DOOR[d.k][1]}</small></button>`).join('')}</div>
      ${bagPanel()}<div class="bcRow"><button class="bcBtn alt" data-leave="1">🚪 Leave the dungeon with ${gold()} 💰 (score ${gold() * 10 + G.depth * 5 + G.bosses * 20})</button></div></div>`;
  }
  function vFight() {
    const e = G.enemy, pc = Math.max(0, e.hp) / e.max * 100, a = G.sel && ACTS[G.sel];
    let body;
    if (!a) {
      body = `<div class="bcRow acts">${Object.keys(ACTS).map(k => { const x = ACTS[k]; const dis = k === 'flee' && e.boss; return `<button class="bcAct" data-act="${k}" ${dis ? 'disabled' : ''}><b>${x.e} ${x.n}</b><span>${toks(Array(x.need()).fill(x.col))}</span><small>${dis ? 'cannot flee a boss' : actDesc(k)}</small></button>`; }).join('')}</div>
        <div class="bcRow"><button class="bcBtn alt" data-breath="1">😮‍💨 Catch your breath (tokens return, +1 fatigue)</button></div>`;
    } else {
      const have = count(G.tray, a.col), need = a.need(), junk = count(G.tray, 'w') + count(G.tray, 'f'), pu = G.bag.length ? Math.round(count(G.bag, a.col) / G.bag.length * 100) : 0, junkP = G.bag.length ? Math.round((count(G.bag, 'w') + count(G.bag, 'f')) / G.bag.length * 100) : 0;
      const slots = Array.from({ length: grabMax() }, (_, i) => G.tray[i] ? tok(G.tray[i], 'pop') : '<i class="bt empty"></i>').join('');
      const full = G.tray.length >= grabMax();
      body = `<div class="bcPull"><div class="bcNeed">${a.e} ${a.n}: need ${toks(Array(need).fill(a.col))} <small>(${have}/${need}) · extra ${ICON[a.col]} add power</small></div><div class="bcTray">${slots}</div>
        <div class="bcMeter">Junk <b class="${junk >= stumbleAt() - 1 ? 'warn' : ''}">${junk}/${stumbleAt()}</b> before you stumble · next pull: ${pu}% ${ICON[a.col]}, ${junkP}% junk</div>
        <div class="bcRow"><button class="bcBtn big" data-pull="1" ${full ? 'disabled' : ''}>👜 Pull a token</button><button class="bcBtn go" data-commit="1" ${have < need ? 'disabled' : ''}>✔ Commit</button>${G.tray.length ? '' : '<button class="bcBtn alt" data-cancel="1">Back</button>'}</div></div>`;
    }
    return `<div class="bcFight"><div class="bcFoe"><div class="bcFoeE">${e.e}</div><div class="bcFoeI"><b>${e.n}${e.boss ? ' · BOSS' : ''}</b><div class="bcHp"><i style="width:${pc}%"></i></div><small>${Math.max(0, e.hp)}/${e.max} HP${e.arm ? ` · armor ${e.arm}` : ''}${e.sticky ? ' · sticky (fatigue, 1 less wound)' : ''}${e.flurry ? ' · flurry' : ''}</small><div class="bcIntent">${G.dodge ? '💨 You are ready to dodge.' : `Next: ${e.flurry ? 'two hits of 1' : 'hits for ' + Math.max(e.boss ? 1 : 0, e.intent - sum('arm') - (e.sticky ? 1 : 0)) + (e.sticky ? ' + 1 fatigue' : '') + (sum('arm') ? ' (after armor)' : '')}`}</div></div></div>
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
    on('[data-start]', b => { newRun(+b.dataset.start); });
    on('[data-exit]', () => { stop(); onExit(); });
    on('[data-door]', b => { const d = G.doors[+b.dataset.door]; if (d.k === 'fight') startFight(false); else if (d.k === 'boss') startFight(true); else { if (d.k === 'shrine') G.shrine = null; view = d.k; render(); } });
    on('[data-leave]', () => leave());
    on('[data-act]', b => { G.sel = b.dataset.act; render(); });
    on('[data-pull]', () => pull()); on('[data-commit]', () => commit()); on('[data-cancel]', () => { G.sel = null; render(); }); on('[data-breath]', () => breath());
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
    window.addEventListener('keydown', e => { if (!running) return; if (e.key === 'Escape') { if (view === 'menu') { stop(); onExit(); } else { view = 'menu'; render(); } } else if ((e.key === ' ' || e.key === 'p') && view === 'fight' && G.sel && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) { pull(); e.preventDefault(); } else if (e.key === 'Enter' && view === 'fight' && G.sel) commit(); });
  }
  function open() { if (!root) build(); root.hidden = false; document.body.classList.add('bcOn'); running = true; view = 'menu'; G = null; render(); }
  function stop() { running = false; if (root) root.hidden = true; document.body.classList.remove('bcOn'); }
  // exposed for tests only
  const _t = { st: () => ({ view, G }), view: () => view };
  return { open, stop, _t };
}
