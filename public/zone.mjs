/* Booth Nine: a black-and-white strange episode. Self-contained: own DOM, own canvas, own storage key. */
export function createZone(env) {
  const { onExit } = env;
  const KEY = 'ryoft-zone-ends';
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const got = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const mark = k => { const g = got(); g[k] = 1; try { localStorage.setItem(KEY, JSON.stringify(g)); } catch (e) { /* ignore */ } };
  const ENDS = { shift: 'Shift Change', last: 'Last Call', wake: 'Second Wind', next: 'The Next Customer', stay: 'Warm Cup' };
  const W = 1900, H = 360, FL = 306, NCL = 7, NEED = 5;
  const PROPS = [
    { id: 'door', x: 120, act: 'Try the door' }, { id: 'paper', x: 290, act: 'Read the paper' }, { id: 'dot', x: 470, act: 'Talk to the waitress' },
    { id: 'juke', x: 660, act: 'Pick a song' }, { id: 'clock', x: 850, act: 'Look at the clock' }, { id: 'hank', x: 1030, act: 'Sit with the trucker' },
    { id: 'coffee', x: 1220, act: 'Booth nine' }, { id: 'phone', x: 1420, act: 'The payphone' }, { id: 'mirror', x: 1590, act: 'Restroom mirror' }, { id: 'cook', x: 1780, act: 'Kitchen window' },
  ];

  /* ---------- audio (tiny, optional) ---------- */
  let ac = null, muted = false;
  const aud = () => { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* none */ } } if (ac && ac.state === 'suspended') ac.resume(); return ac; };
  function tone(f, d = 0.2, type = 'sine', v = 0.06, when = 0) {
    if (muted) return; const a = aud(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + when; o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + 0.05);
  }
  const TUNE = [392, 440, 392, 330, 392, 494, 440, 392];
  const sfx = {
    ring() { for (let i = 0; i < 3; i++) { tone(880, 0.1, 'square', 0.025, i * 0.22); tone(1040, 0.1, 'square', 0.025, i * 0.22 + 0.11); } },
    ding() { tone(1318, 0.5, 'sine', 0.07); tone(1760, 0.7, 'sine', 0.035, 0.08); },
    juke() { TUNE.forEach((f, i) => tone(f, 0.3, 'triangle', 0.06, i * 0.3)); },
    beep() { tone(1000, 0.16, 'sine', 0.06); },
    low() { tone(55, 1.8, 'sawtooth', 0.04); tone(58, 1.8, 'sawtooth', 0.03); },
    clue() { tone(220, 0.5, 'sine', 0.06); tone(233, 0.5, 'sine', 0.04, 0.05); },
  };

  /* ---------- state ---------- */
  let root, cv, ctx, raf = 0, running = false, last = 0, T = 0, built = false, noisePat = null;
  let mode = 'menu', px = 90, face = 1, ph = 0, moving = false, held = 0;
  let clues = new Set(), loop = 0, sips = 0, seen = {}, flash = 0, ringT = 0, shake = 0, sign = 0;
  let queue = null, afterFn = null, fullText = '', typeI = 0, hasOpts = false, capText = '', capT = 0, tl = null, blink = 0;
  const keys = new Set(), el = {};

  /* ---------- text, dialogue ---------- */
  const cap = (t, s = 5) => { capText = t; capT = s; el.cap.hidden = false; el.cap.classList.remove('end'); el.cap.textContent = t; };
  function showLine(who, text) {
    fullText = text; typeI = 0; hasOpts = false; el.opts.innerHTML = '';
    el.who.textContent = who; el.who.hidden = !who; el.dlg.classList.toggle('nar', !who); el.dlg.hidden = false; el.hint.hidden = false;
  }
  function nextLine() {
    if (!queue || !queue.length) { el.dlg.hidden = true; queue = null; mode = 'play'; const f = afterFn; afterFn = null; if (f) f(); return; }
    const [who, text] = queue.shift(); showLine(who, text);
  }
  function say(lines, after) { queue = lines.slice(); afterFn = after || null; mode = 'talk'; nextLine(); }
  function ask(q, opts) {
    queue = null; afterFn = null; mode = 'talk'; showLine('', q); typeI = 999; el.txt.textContent = q; hasOpts = true; el.hint.hidden = true;
    opts.forEach(([label, fn]) => { const b = document.createElement('button'); b.className = 'znOpt'; b.textContent = label; b.onclick = e => { e.stopPropagation(); el.dlg.hidden = true; mode = 'play'; fn(); }; el.opts.appendChild(b); });
  }
  function advance() { if (mode !== 'talk' || hasOpts) return; if (typeI < fullText.length) { typeI = fullText.length; return; } nextLine(); }
  function clue(id) {
    if (clues.has(id)) return; clues.add(id); sfx.clue(); flash = 0.35; updClues();
    if (clues.size === NEED) setTimeout(() => cap('Something has changed. The diner feels like it is holding its breath.', 6), 1200);
  }
  const updClues = () => { el.clues.textContent = `Things that don't add up: ${clues.size}/${NCL}`; };

  /* ---------- the world's interactions ---------- */
  const A = {
    door() {
      if (clues.size < NEED) say([['', 'The glass is fogged from the outside. Past the bell there is nothing: a soft white blank, as if the world stopped being drawn.'], ['Walter', 'My car should be right there.']], () => ask('Step into the fog?', [['Step out', () => doLoop()], ['Stay inside', () => {}]]));
      else say([['', 'Through the fogged glass: slow pulses of light, far off. Red. Blue. And a siren winding down.'], ['Walter', 'I think I know what is waiting out there.']], () => ask('Open the door?', [['Open it', () => finish(clues.size >= NCL ? 'wake' : 'last')], ['Not yet', () => {}]]));
    },
    paper() {
      say([['', 'THE MERIDIAN LEDGER. The date at the top of the page is tomorrow\'s.'], ['', 'ONE DEAD IN ROUTE 9 CRASH. A ladder salesman, identified by the sample case in the back seat. The first name starts with a W.'], ['Walter', 'That is a very strange coincidence.']], () => clue('paper'));
    },
    dot() {
      if (!seen.dot) { seen.dot = 1; say([['Dot', 'Evening, Walter. Booth nine, hon. Coffee\'s already poured.'], ['Walter', 'I never told you my name.'], ['Dot', 'People don\'t have to, here.']], () => clue('dot')); }
      else say([['Dot', pickOf(['Take your time. Nobody\'s in a hurry here. That\'s sort of the point.', 'Pie\'s fresh. It\'s always fresh.', 'The cook\'s been asking about you. Don\'t mind him. He\'s shy.'])]]);
    },
    juke() { sfx.juke(); say([['', 'Every selection plays the same song. It is the tune you hum when you are nervous. Hearing it come out of a machine is worse.']]); },
    clock() {
      if (!seen.clock) { seen.clock = 1; say([['', 'The wall clock says 3:07. The second hand sweeps steadily backward.'], ['Walter', '(checks his wristwatch) 3:07. Mine too. It was 3:07 when I pulled in.']], () => clue('clock')); return; }
      if (clues.size < NEED) { say([['', 'Still 3:07. Still backward. The glass is warm, like a held breath.']]); return; }
      say([['', 'The minute hand is loose. A small brass key rests under the dial.']], () => ask('Wind the clock forward one minute?', [['Wind it to 3:08', () => finish('next')], ['Leave it', () => {}]]));
    },
    hank() {
      if (!seen.hank) { seen.hank = 1; say([['Hank', 'Sit down, kid. Name\'s Hank. Came in for pie in \'74. Pie\'s not bad. Never did find the check.'], ['Walter', 'Nineteen seventy-four?'], ['Hank', 'Don\'t do the math. It only gets in the way. Ever seen the same fog twice? Me neither, and I\'ve watched it every night.'], ['Hank', 'If Dot ever hands you a mug with your name on it, think hard before you finish it.']], () => clue('hank')); }
      else say([['Hank', pickOf(['I keep meaning to leave. Then the coffee refills, and I don\'t.', 'There is a door and there is a clock. That\'s all the advice I\'ve got.', 'You look like a man who still has somewhere to be. Hang onto that.'])]]);
    },
    coffee() {
      const first = !seen.coffee; seen.coffee = 1;
      const txt = first ? 'A mug with WALTER on the handle, in your own handwriting. The steam does not thin. The coffee does not cool. It is exactly how you take it, and you have never told anyone how you take it.' : 'The mug waits. The steam rises in a perfectly straight line.';
      say([['', txt]], () => { if (first) clue('coffee'); ask('Drink?', [['Take a sip', () => sip()], ['Leave it alone', () => {}]]); });
    },
    phone() {
      ringT = 0;
      if (!seen.phone) { seen.phone = 1; say([['', 'You lift the receiver. A voice you know better than any other:'], ['Voice', 'Walter. Listen to me. Don\'t finish the coffee. Don\'t, whatever she says. When you understand, you\'ll have a choice, and it\'s a better one than it looks. Find the... [click]'], ['', 'It was your own voice. The line goes to a dial tone.']], () => clue('phone')); }
      else say([['', 'A dial tone, patient and flat. Nobody is going to call back.']]);
    },
    mirror() {
      if (!seen.mirror) { seen.mirror = 1; say([['', 'The restroom mirror. Your reflection moves half a second late. When you stop, it keeps going.'], ['', 'The man in the glass wears a hospital bracelet. Your wrist is bare. He taps the glass twice, then presses a hand flat against his chest, hard.'], ['Walter', 'Still beating. He is telling me it is still beating.']], () => clue('mirror')); }
      else say([['', 'The man in the glass nods once. Keep going, he seems to say.']]);
    },
    cook() {
      if (clues.size < NEED) { say([['', 'The cook keeps his back to you, scraping the grill. He is humming. You know the tune.'], ['Walter', 'Excuse me?'], ['', 'He hums louder.']]); return; }
      if (!seen.cook) { seen.cook = 1; say([['', 'The cook turns around. Gray at the temples. A face you shave every morning.'], ['Cook', 'Took you long enough. Eleven years for me. You\'re quick.'], ['Cook', 'Dot has been here since before I came. She wants out. All it takes is the apron.'], ['Cook', 'Or you walk out that door and see what is waiting. Or you wind the clock and hand it off. Everyone gets a choice. Nearly everyone makes the same one.']], () => cookAsk()); }
      else cookAsk();
    },
  };
  const pickOf = a => a[(Math.random() * a.length) | 0];
  function cookAsk() { ask('Tie on the apron?', [['Tie on the apron', () => finish('shift')], ['Not yet', () => {}]]); }
  function sip() {
    sips++; tone(330, 0.5, 'sine', 0.05);
    if (sips >= 3) { finish('stay'); return; }
    say([['', sips === 1 ? 'Perfect. Warm. A calm settles across your shoulders like a coat.' : 'Better than the first. Your worries feel very far away, and very small.'], ['', sips === 1 ? '(You could stop here.)' : 'The phone, the paper, the clock: they seem less important by the second.']]);
  }
  function doLoop() {
    loop++; sips = 0; px = 90; face = 1; flash = 1.4; sfx.low(); updLoop();
    const t = [
      'The fog takes you the way a tide takes a shoe. The bell rings. 3:07. You are standing in the doorway of the diner.',
      'The bell rings. 3:07. You remember this time. A few more faces at the counter. None of them are looking at you.',
      'The bell again. More customers now, all of them facing the wall. Everything you already learned is still in your head.',
    ];
    cap(t[Math.min(loop - 1, t.length - 1)], 7);
  }
  const updLoop = () => { el.loopTag.textContent = loop ? `Loop ${loop + 1}` : ''; };

  /* ---------- endings ---------- */
  const END = {
    shift: { col: true, len: 17, lines: [[0.5, 'You tie on the apron. It fits. It has always fit.'], [4.5, 'Dot folds hers over a stool, takes a long look around, and opens the door.'], [8, 'Real morning light spills across the floor. It has been a very long time since the diner saw any.'], [12, 'Every all-night diner needs someone behind the counter. The hours are terrible. The coffee is excellent.'], [15.5, 'And some night, a tired man will wander in at 3:07 and ask for a phone.']] },
    last: { col: true, len: 16, lines: [[0.5, 'You open the door. The fog does not resist.'], [4, 'Route 9 has a stretch with no shoulder and one working streetlight. Walter Finch never saw the truck.'], [9, 'Some roads end where the headlights do.'], [12.5, 'He was given a good cup of coffee, a kind word and a chance to understand. It is more than most get.']] },
    wake: { col: true, len: 18, lines: [[0.5, '...'], [3, '"Mr. Finch? Walter? Can you hear me? Squeeze my hand."'], [8, 'Somewhere, a ladder salesman opens his eyes.'], [11.5, 'In a diner that does not exist, a waitress sets down the coffee pot. A trucker finally finds his check. A cook who looks a lot like him turns off the grill.'], [16, 'The sign flickers once and goes dark.']] },
    next: { col: false, len: 17, lines: [[0.5, 'The brass key turns. 3:08. The clock has never said that before.'], [4, 'Light slides across the diner. Everyone looks at you at once, and then away.'], [8, 'You are in booth four. There is a slice of pie in front of you. You do not remember ordering it.'], [12, 'The bell rings. A tired man in a fedora walks in, looking for a phone.'], [15, '"Evening, kid. Sit down. Name\'s Walter."']] },
    stay: { col: false, len: 15, lines: [[0.5, 'The third sip is the best of all.'], [4, 'The phone rings somewhere far off. You let it.'], [8, 'Walter Finch is still sitting in booth nine. He is not in any hurry.'], [12, 'Nobody ever is, once they have a mug with their name on it.']] },
  };
  function finish(kind) {
    mode = 'ending'; el.end.hidden = true; el.dlg.hidden = true; el.pad.hidden = true; el.top.hidden = true; el.cap.hidden = true; mark(kind); sfx.low();
    tl = { t: 0, kind, lines: END[kind].lines, len: END[kind].len, beeped: -1 }; el.cv.classList.toggle('col', false);
  }
  function showEndCard(kind) {
    const g = got(), n = Object.keys(g).length;
    el.endTitle.textContent = ENDS[kind]; el.endSub.textContent = `Ending ${n} of ${Object.keys(ENDS).length} found`; el.end.hidden = false;
  }
  function startPlay() {
    mode = 'play'; px = 90; face = 1; el.top.hidden = false; el.pad.hidden = false; el.end.hidden = true; el.menu.hidden = true; el.cap.hidden = true; updClues(); updLoop();
    cap('3:07 a.m. Mel\'s All-Night Diner. The bell over the door is still ringing.', 6);
  }
  function newGame() {
    clues = new Set(); loop = 0; sips = 0; seen = {}; flash = 0; ringT = 0; px = 90; queue = null; tl = null; mode = 'intro'; el.dlg.hidden = true; el.menu.hidden = true; el.end.hidden = true; el.cv.classList.remove('col'); aud();
    tl = { t: 0, kind: 'intro', len: 14, lines: [[0.4, '3:07 in the morning. Route 9: no shoulder, one working streetlight.'], [4.5, 'Walter Finch sells ladders. Tonight he would settle for a telephone and a hot cup of coffee.'], [9.5, 'He is about to be offered both.']] };
  }
  function toMenu() {
    mode = 'menu'; tl = null; queue = null; el.dlg.hidden = true; el.end.hidden = true; el.top.hidden = true; el.pad.hidden = true; el.cap.hidden = true; el.menu.hidden = false; el.cv.classList.remove('col'); el.logp.hidden = true; el.menuMain.hidden = false;
  }
  function logPanel() {
    const g = got(); el.logp.innerHTML = '<h3>Episode log</h3>' + Object.keys(ENDS).map(k => `<p>${g[k] ? '▣ ' + ENDS[k] : '▢ ???'}</p>`).join('') + '<button class="znBtn" id="znLogBack">Back</button>';
    el.logp.hidden = false; el.menuMain.hidden = true; root.querySelector('#znLogBack').onclick = () => { el.logp.hidden = true; el.menuMain.hidden = false; };
  }

  /* ---------- drawing ---------- */
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  const circ = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
  function person(x, y, o = {}) {
    const f = o.f || 1, sc = o.sc || 1, wsw = o.walk ? Math.sin(o.ph) * 9 : 0, bob = o.walk ? Math.abs(Math.sin(o.ph)) * 2 : 0;
    ctx.save(); ctx.translate(x, y); ctx.scale(f * sc, sc);
    if (!o.seat) { ctx.fillStyle = o.pant || '#4a4a4a'; ctx.fillRect(-7 + wsw * 0.5, -30, 6, 30); ctx.fillRect(1 - wsw * 0.5, -30, 6, 30); ctx.fillStyle = '#151515'; ctx.fillRect(-8 + wsw * 0.5, -4, 9, 4); ctx.fillRect(-wsw * 0.5, -4, 9, 4); }
    ctx.translate(0, o.seat ? 14 - bob : -bob);
    ctx.fillStyle = o.coat || '#9a8f80'; rr(-11, -64, 22, 36, 6); ctx.fill();
    if (o.apron) { ctx.fillStyle = '#f4f4ee'; ctx.fillRect(-9, -50, 18, 24); }
    ctx.fillStyle = o.coat || '#9a8f80'; ctx.fillRect(-14, -62 + wsw * 0.12, 4, 26); ctx.fillRect(10, -62 - wsw * 0.12, 4, 26);
    ctx.fillStyle = o.skin || '#d9bd9a'; circ(0, -73, 9);
    if (!o.blank) { ctx.fillStyle = '#222'; ctx.fillRect(2, -75, 2, 2); ctx.fillRect(5, -75, 2, 2); }
    if (o.hat === 'fedora') { ctx.fillStyle = '#2a2a2a'; ctx.beginPath(); ctx.ellipse(1, -79, 14, 3.5, 0, 0, 7); ctx.fill(); rr(-7, -90, 16, 12, 4); ctx.fill(); ctx.fillStyle = '#777'; ctx.fillRect(-7, -82, 16, 3); }
    else if (o.hat === 'cap') { ctx.fillStyle = '#555'; ctx.beginPath(); ctx.arc(0, -77, 9.5, Math.PI, 0); ctx.fill(); ctx.fillRect(2, -78, 13, 3); }
    else if (o.hat === 'cook') { ctx.fillStyle = '#f2f2ec'; rr(-8, -96, 16, 14, 3); ctx.fill(); ctx.fillRect(-9, -83, 18, 4); }
    else if (o.hat === 'bun') { ctx.fillStyle = '#3a2a22'; ctx.beginPath(); ctx.arc(0, -76, 9.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill(); circ(-6, -86, 5); }
    ctx.restore();
  }
  function neon(x, y, t, on) {
    ctx.save(); ctx.font = '700 13px "Courier New",monospace'; ctx.textAlign = 'center'; ctx.fillStyle = on ? '#fff' : '#555'; ctx.shadowColor = '#fff'; ctx.shadowBlur = on ? 14 : 0; ctx.fillText(t, x, y); ctx.restore();
  }
  function drawDiner(s, cw, ch) {
    const vw = cw / s; let cx = mode === 'menu' ? 870 + Math.sin(T * 0.12) * 360 - vw / 2 : px - vw / 2; cx = vw >= W ? (W - vw) / 2 : clamp(cx, 0, W - vw);
    ctx.setTransform(s, 0, 0, s, -cx * s, 0);
    const sh = shake > 0 ? (Math.random() - 0.5) * 3 : 0; if (sh) ctx.translate(sh, 0);
    // wall + ceiling
    ctx.fillStyle = '#5a5650'; ctx.fillRect(0, 0, W, FL); ctx.fillStyle = '#25231f'; ctx.fillRect(0, 0, W, 36);
    ctx.fillStyle = '#8c887e'; ctx.fillRect(0, 214, W, 8); ctx.fillStyle = '#3d3a35'; ctx.fillRect(0, 222, W, 84);
    // lights
    for (let x = 180; x < W; x += 340) { ctx.fillStyle = '#ddd'; ctx.fillRect(x - 28, 34, 56, 5); const fl = (0.55 + 0.45 * Math.sin(T * 7 + x)) * (clues.size >= 3 ? 0.6 + 0.4 * Math.random() : 1); ctx.fillStyle = `rgba(255,250,230,${0.16 * fl})`; ctx.beginPath(); ctx.moveTo(x - 28, 39); ctx.lineTo(x + 28, 39); ctx.lineTo(x + 110, FL); ctx.lineTo(x - 110, FL); ctx.fill(); }
    // windows with fog
    [[180, 330], [950, 1370]].forEach(([a, b]) => {
      ctx.fillStyle = '#b9b9b4'; ctx.fillRect(a, 78, b - a, 124); ctx.save(); ctx.beginPath(); ctx.rect(a + 4, 82, b - a - 8, 116); ctx.clip();
      const g = ctx.createLinearGradient(0, 82, 0, 198); g.addColorStop(0, '#d8d8d4'); g.addColorStop(1, '#8e8e8a'); ctx.fillStyle = g; ctx.fillRect(a, 80, b - a, 120);
      for (let i = 0; i < 7; i++) { const fx = a + ((i * 97 + T * (6 + i)) % (b - a + 120)) - 60; ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.beginPath(); ctx.ellipse(fx, 100 + i * 14, 60, 14, 0, 0, 7); ctx.fill(); }
      ctx.restore(); ctx.fillStyle = '#b9b9b4'; for (let x = a + 70; x < b - 20; x += 70) ctx.fillRect(x, 78, 4, 124);
    });
    // neon sign
    const on = !(sign > 0 && Math.random() < 0.5); neon(112, 76, loop > 0 ? 'WELCOME BACK' : 'OPEN 24 HRS', on);
    // floor tiles
    for (let x = -40; x < W + 40; x += 40) for (let j = 0; j < 3; j++) { const dark = ((x / 40 + j) & 1) === 0; ctx.fillStyle = dark ? '#2e2c29' : '#bdb9b0'; ctx.fillRect(x, FL - 4 + j * 20, 40, 20); }
    // shelves behind counter
    ctx.fillStyle = '#2a2723'; ctx.fillRect(390, 120, 360, 6); ctx.fillRect(390, 168, 360, 6);
    for (let x = 400; x < 740; x += 22) { ctx.fillStyle = '#e6e2d8'; ctx.fillRect(x, 108, 12, 12); ctx.fillRect(x + 4, 156, 12, 12); }
    // door
    ctx.fillStyle = '#2b2926'; ctx.fillRect(84, 100, 72, 206); ctx.fillStyle = '#c8c8c2'; ctx.fillRect(92, 108, 56, 190); ctx.fillStyle = '#f1f1ec'; for (let i = 0; i < 5; i++) { ctx.globalAlpha = 0.25; ctx.fillRect(92, 108 + i * 38, 56, 14); ctx.globalAlpha = 1; } ctx.fillStyle = '#888'; circ(140, 208, 3);
    // paper rack
    ctx.fillStyle = '#3a3733'; ctx.fillRect(268, 226, 44, 80); ctx.fillStyle = '#e8e6de'; ctx.fillRect(272, 232, 36, 46); ctx.fillStyle = '#222'; ctx.font = '700 7px serif'; ctx.fillText('THE LEDGER', 274, 242); ctx.fillRect(274, 248, 32, 2); ctx.fillRect(274, 254, 32, 2); ctx.fillRect(274, 260, 24, 2);
    // clock
    ctx.fillStyle = '#e9e7df'; circ(850, 118, 24); ctx.fillStyle = '#222'; circ(850, 118, 21); ctx.fillStyle = '#f4f4ec'; circ(850, 118, 19);
    ctx.strokeStyle = '#222'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(850, 118); const hh = (3 + 7 / 60) / 12 * 6.283; ctx.lineTo(850 + Math.sin(hh) * 10, 118 - Math.cos(hh) * 10); ctx.stroke(); const mm = 7 / 60 * 6.283; ctx.beginPath(); ctx.moveTo(850, 118); ctx.lineTo(850 + Math.sin(mm) * 15, 118 - Math.cos(mm) * 15); ctx.stroke(); ctx.strokeStyle = '#a00'; ctx.lineWidth = 1; const sa = -T * 2.5; ctx.beginPath(); ctx.moveTo(850, 118); ctx.lineTo(850 + Math.sin(sa) * 17, 118 - Math.cos(sa) * 17); ctx.stroke();
    // jukebox
    ctx.fillStyle = '#34312d'; rr(634, 214, 52, 92, 6); ctx.fill(); ctx.fillStyle = '#e7e7df'; ctx.beginPath(); ctx.arc(660, 236, 18, Math.PI, 0); ctx.fill(); ctx.fillRect(642, 236, 36, 22); ctx.fillStyle = '#222'; ctx.fillRect(646, 262, 28, 8); const jl = 0.5 + 0.5 * Math.sin(T * 4); ctx.fillStyle = `rgba(255,255,255,${0.4 + jl * 0.5})`; ctx.fillRect(648, 242, 24, 3);
    // Dot (behind counter)
    person(470, FL - 20, { coat: '#d9d6cc', hat: 'bun', apron: true, skin: '#e0c5a6', f: 1, sc: 1.02 });
    // counter + stools
    ctx.fillStyle = '#d6d2c6'; ctx.fillRect(380, 238, 380, 10); ctx.fillStyle = '#4b4742'; ctx.fillRect(386, 248, 368, 58); ctx.fillStyle = '#1d1b19'; ctx.fillRect(386, 296, 368, 10);
    for (let x = 410; x < 750; x += 56) { ctx.fillStyle = '#d6d2c6'; ctx.fillRect(x - 12, 262, 24, 6); ctx.fillStyle = '#2a2724'; ctx.fillRect(x - 2, 268, 4, 38); }
    for (let i = 0; i < Math.min(loop, 4); i++) person(436 + i * 112, FL - 40, { coat: '#6a6a6a', hat: i % 2 ? 'cap' : 'fedora', blank: true, seat: true, f: 1, skin: '#bfa88c' });
    // Hank in booth four
    person(1012, FL - 18, { coat: '#6b4f3a', hat: 'cap', seat: true, f: 1, sc: 1.1, skin: '#d0b08c' });
    booth(1030, true); booth(1220, false);
    // coffee mug + steam on booth nine table
    ctx.fillStyle = '#f0eee6'; ctx.fillRect(1212, 245, 14, 12); ctx.fillStyle = '#111'; ctx.fillRect(1214, 246, 10, 3); ctx.strokeStyle = '#f0eee6'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(1228, 251, 4, -1.5, 1.5); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.5; for (let i = 0; i < 3; i++) { ctx.beginPath(); for (let y = 0; y < 34; y += 3) { const xx = 1215 + i * 4 + Math.sin(T * 2 + y * 0.3 + i) * 3; if (y === 0) ctx.moveTo(xx, 243 - y); else ctx.lineTo(xx, 243 - y); } ctx.stroke(); }
    // payphone
    ctx.fillStyle = '#2f2d2a'; rr(1402, 190, 36, 70, 5); ctx.fill(); ctx.fillStyle = '#9a9a94'; ctx.fillRect(1408, 198, 24, 16); ctx.fillStyle = '#d8d8d0'; ctx.fillRect(1406 + (ringT > 0 && Math.sin(T * 40) > 0 ? 1 : 0), 220, 28, 8); ctx.fillStyle = '#ccc'; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) ctx.fillRect(1411 + i * 8, 232 + j * 7, 5, 4);
    // restroom door + sign
    ctx.fillStyle = '#2b2926'; ctx.fillRect(1556, 120, 70, 186); ctx.fillStyle = '#a7a7a1'; ctx.fillRect(1562, 126, 58, 174); ctx.fillStyle = '#ddd'; ctx.font = '700 8px "Courier New",monospace'; ctx.textAlign = 'center'; ctx.fillText('RESTROOM', 1591, 142); ctx.textAlign = 'left';
    // kitchen pass-through
    ctx.fillStyle = '#272421'; ctx.fillRect(1700, 100, 140, 136); const kg = ctx.createRadialGradient(1770, 170, 5, 1770, 170, 90); kg.addColorStop(0, '#fff3d6'); kg.addColorStop(1, '#a89c80'); ctx.fillStyle = kg; ctx.fillRect(1710, 110, 120, 116);
    const cookTurned = clues.size >= NEED; person(1770, 232, { coat: '#eee', hat: 'cook', apron: true, f: cookTurned ? -1 : 1, blank: !cookTurned, skin: '#d4b896', sc: 1.1, ph: T * 2, walk: !cookTurned && Math.sin(T * 2) > 0.4 });
    ctx.fillStyle = '#c9c4b8'; ctx.fillRect(1696, 232, 148, 10); ctx.fillStyle = '#1b1917'; ctx.fillRect(1700, 100, 140, 10);
    for (let x = 1716; x < 1830; x += 18) { ctx.fillStyle = '#efece4'; ctx.fillRect(x, 112, 10, 16); }
    // player
    person(px, FL, { coat: '#a69a88', hat: 'fedora', f: face, walk: moving, ph, pant: '#3b3b3b' });
    // proximity ring
    const n = nearest(); if (n && mode === 'play') { ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(px, FL + 3, 20 + Math.sin(T * 6) * 2, 5, 0, 0, 7); ctx.stroke(); }
  }
  function booth(x, left) {
    ctx.fillStyle = '#1d1c1a'; rr(x - 62, 238, 30, 68, 5); ctx.fill(); rr(x + 32, 238, 30, 68, 5); ctx.fill(); ctx.fillStyle = '#2d2b28'; ctx.fillRect(x - 62, 214, 8, 48); ctx.fillRect(x + 54, 214, 8, 48);
    ctx.fillStyle = '#d9d6cc'; ctx.fillRect(x - 30, 252, 60, 6); ctx.fillStyle = '#35322e'; ctx.fillRect(x - 3, 258, 6, 48);
  }
  const nearest = () => { let b = null, bd = 64; PROPS.forEach(p => { const d = Math.abs(px - p.x); if (d < bd) { bd = d; b = p; } }); return b; };

  /* ---------- ending scenes (own little paintings) ---------- */
  function drawEnd(s, cw, ch) {
    const k = tl.kind, t = tl.t; ctx.setTransform(s, 0, 0, s, (cw - 640 * s) / 2, 0);
    const ex = 320; // centred
    if (k === 'shift') {
      const g = ctx.createLinearGradient(0, 0, 0, 360); g.addColorStop(0, '#14162e'); g.addColorStop(clamp(0.2 + t / 20, 0.2, 0.8) * 0.9, '#f2a65a'); g.addColorStop(1, '#fff0c8'); ctx.fillStyle = g; ctx.fillRect(-300, 0, 1240, 360);
      ctx.fillStyle = '#17120e'; ctx.fillRect(-300, 280, 1240, 80); ctx.fillStyle = '#26211c'; ctx.fillRect(-300, 270, 1240, 10);
      ctx.fillStyle = '#0d0b09'; ctx.fillRect(ex - 120, 60, 240, 214); ctx.fillStyle = `rgba(255,236,190,${clamp(0.25 + t / 8, 0, 1)})`; ctx.fillRect(ex - 100, 80, 200, 194);
      const wx = ex - 60 + clamp(t - 4.5, 0, 7) * 20; person(wx, 276, { coat: '#d9d6cc', hat: 'bun', apron: false, f: 1, walk: t > 4.5 && t < 11.5, ph: t * 8, sc: 1.4 - clamp(t - 6, 0, 6) * 0.04 });
      ctx.fillStyle = '#c9c0b0'; rr(ex + 120, 252, 70, 24, 6); ctx.fill();
    } else if (k === 'last') {
      ctx.fillStyle = '#05070c'; ctx.fillRect(-300, 0, 1240, 360); ctx.fillStyle = '#10141c'; ctx.fillRect(-300, 270, 1240, 90);
      const fl = Math.floor(t * 2.4) % 2; const rg = ctx.createRadialGradient(ex + (fl ? 160 : -160), 230, 4, ex + (fl ? 160 : -160), 230, 220); rg.addColorStop(0, fl ? 'rgba(60,110,255,.75)' : 'rgba(255,50,50,.75)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = rg; ctx.fillRect(-300, 0, 1240, 360);
      ctx.fillStyle = '#1b1f27'; ctx.save(); ctx.translate(ex + 60, 276); ctx.rotate(-0.12); rr(-70, -34, 140, 34, 8); ctx.fill(); ctx.fillRect(-34, -58, 66, 26); ctx.restore();
      ctx.fillStyle = '#c8c8c0'; ctx.fillRect(ex - 150, 110, 5, 166); ctx.beginPath(); ctx.arc(ex - 150, 110, 8, 0, 7); ctx.fill();
      ctx.globalAlpha = clamp(1 - (t - 6) / 6, 0, 1); person(ex - 70, 276, { coat: '#a69a88', hat: 'fedora', f: 1, pant: '#3b3b3b' }); ctx.globalAlpha = 1;
    } else if (k === 'wake') {
      ctx.fillStyle = '#000'; ctx.fillRect(-300, 0, 1240, 360);
      const open = clamp((t - 10) / 6, 0, 1); if (open > 0) { const g = ctx.createRadialGradient(ex, 160, 4, ex, 160, 260 * open); g.addColorStop(0, `rgba(255,248,225,${open})`); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(-300, 0, 1240, 360); }
      ctx.strokeStyle = open > 0.5 ? '#8c6' : '#7f7'; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i <= 200; i++) { const u = (i / 200) * 4 + t * 1.2, ph2 = u % 1.1, y = ph2 < 0.08 ? -ph2 * 700 : ph2 < 0.14 ? (ph2 - 0.08) * 1100 - 56 : 0; const x = ex - 200 + i * 2; if (i === 0) ctx.moveTo(x, 220 + y * 0.6); else ctx.lineTo(x, 220 + y * 0.6); } ctx.stroke();
      const b = Math.floor(t / 1.1); if (b !== tl.beeped && t < 14) { tl.beeped = b; sfx.beep(); }
    } else if (k === 'next') {
      ctx.fillStyle = '#2c2a27'; ctx.fillRect(-300, 0, 1240, 360); ctx.fillStyle = '#3a3733'; ctx.fillRect(-300, 250, 1240, 110);
      ctx.fillStyle = '#e9e7df'; circ(ex, 76, 26); ctx.fillStyle = '#f4f4ec'; circ(ex, 76, 22); ctx.fillStyle = '#222'; ctx.font = '700 12px "Courier New",monospace'; ctx.textAlign = 'center'; ctx.fillText(t < 3 ? '3:07' : '3:08', ex, 80); ctx.textAlign = 'left';
      ctx.fillStyle = '#1d1c1a'; rr(ex - 160, 190, 40, 100, 6); ctx.fill(); rr(ex + 120, 190, 40, 100, 6); ctx.fill(); person(ex + 20, 296, { coat: '#6b4f3a', hat: 'cap', seat: true, f: -1, skin: '#d0b08c', sc: 1.3 }); ctx.fillStyle = '#d9d6cc'; ctx.fillRect(ex - 90, 240, 160, 8);
      ctx.fillStyle = '#f0eee6'; ctx.beginPath(); ctx.moveTo(ex - 20, 238); ctx.lineTo(ex + 10, 238); ctx.lineTo(ex - 6, 226); ctx.fill();
      if (t > 11) { const nx = -60 + clamp((t - 11.5) / 3, 0, 1) * 180; person(nx, 296, { coat: '#a69a88', hat: 'fedora', f: 1, walk: t < 14.5, ph: t * 8, sc: 1.3 }); if (!tl.dinged) { tl.dinged = 1; sfx.ding(); } }
    } else { // stay
      ctx.fillStyle = '#0a0a0a'; ctx.fillRect(-300, 0, 1240, 360);
      const z = 1 + t * 0.03; ctx.save(); ctx.translate(ex, 220); ctx.scale(z, z); ctx.fillStyle = '#f0eee6'; rr(-50, -50, 100, 90, 12); ctx.fill(); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.ellipse(0, -48, 44, 9, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#f0eee6'; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(60, -8, 28, -1.4, 1.4); ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 4; for (let i = 0; i < 3; i++) { ctx.beginPath(); for (let y = 0; y < 90; y += 4) { const xx = -20 + i * 20 + Math.sin(t * 1.6 + y * 0.12 + i) * 8; if (y === 0) ctx.moveTo(xx, -58 - y); else ctx.lineTo(xx, -58 - y); } ctx.stroke(); } ctx.restore();
      ctx.fillStyle = '#ddd'; ctx.font = '700 13px "Courier New",monospace'; ctx.fillText('WALTER', ex - 24, 330); ctx.globalAlpha = 1;
    }
    if (END[k].col && t > 0.2 && !el.cv.classList.contains('col')) el.cv.classList.add('col');
  }
  function post(cw, ch, s) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!noisePat) { const n = document.createElement('canvas'); n.width = n.height = 128; const nc = n.getContext('2d'), id = nc.createImageData(128, 128); for (let i = 0; i < id.data.length; i += 4) { const v = Math.random() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; } nc.putImageData(id, 0, 0); noisePat = ctx.createPattern(n, 'repeat'); }
    ctx.save(); ctx.globalAlpha = 0.09; ctx.globalCompositeOperation = 'overlay'; ctx.translate(Math.random() * 128, Math.random() * 128); ctx.fillStyle = noisePat; ctx.fillRect(-128, -128, cw + 128, ch + 128); ctx.restore();
    if (Math.random() < 0.05) { ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(Math.random() * cw, 0, 1.5, ch); }
    const fl = 0.02 * Math.sin(T * 41) + (Math.random() < 0.03 ? 0.05 : 0); if (fl > 0) { ctx.fillStyle = `rgba(255,255,255,${fl})`; ctx.fillRect(0, 0, cw, ch); }
    const g = ctx.createRadialGradient(cw / 2, ch / 2, ch * 0.3, cw / 2, ch / 2, Math.max(cw, ch) * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.72)'); ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
    if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${clamp(flash)})`; ctx.fillRect(0, 0, cw, ch); }
  }

  /* ---------- loop ---------- */
  function frame(now) {
    if (!running) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; T += dt;
    if (flash > 0) flash -= dt * 0.9; if (shake > 0) shake -= dt; if (sign > 0) sign -= dt;
    // typewriter
    if (!el.dlg.hidden && !hasOpts) { typeI = Math.min(fullText.length, typeI + dt * 55); el.txt.textContent = fullText.slice(0, Math.floor(typeI)); el.hint.hidden = typeI < fullText.length; }
    if (capT > 0) { capT -= dt; if (capT <= 0 && mode !== 'ending') el.cap.hidden = true; }
    // movement
    moving = false;
    if (mode === 'play') {
      const d = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0) + held;
      if (d) { const sp = keys.has('shift') ? 230 : 150; px = clamp(px + Math.sign(d) * sp * dt, 40, W - 40); face = d > 0 ? 1 : -1; ph += dt * (sp / 18); moving = true; }
      const n = nearest(); el.act.textContent = n ? n.act : '—'; el.act.classList.toggle('on', !!n);
      if (clues.size >= 3 && Math.random() < dt * 0.15) sign = 0.4;
      const pn = Math.abs(px - 1420) < 230 && !seen.phone; if (pn) { ringT -= dt; if (ringT <= 0) { ringT = 3; sfx.ring(); shake = 0.2; } } else if (seen.phone) ringT = 0;
    }
    // timelines (intro / ending)
    if (tl && (mode === 'intro' || mode === 'ending')) {
      tl.t += dt; let txt = '', at = 0; tl.lines.forEach(([t0, tx]) => { if (tl.t >= t0) { txt = tx; at = t0; } });
      el.cap.hidden = !txt || !el.end.hidden; el.cap.className = 'znCap end'; el.cap.textContent = txt.slice(0, Math.floor((tl.t - at) * 38));
      if (tl.t > tl.len) {
        if (mode === 'intro') { tl = null; startPlay(); } else if (tl && el.end.hidden) showEndCard(tl.kind);
      }
    }
    const cw = cv.width, ch = cv.height, s = ch / H;
    if (mode === 'intro') { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw, ch); post(cw, ch, s); }
    else if (mode === 'ending' && tl) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw, ch); drawEnd(s, cw, ch); post(cw, ch, s); }
    else { drawDiner(s, cw, ch); post(cw, ch, s); }
    raf = requestAnimationFrame(frame);
  }
  function fit() { if (!cv) return; const d = Math.min(window.devicePixelRatio || 1, 2); cv.width = Math.floor(window.innerWidth * d); cv.height = Math.floor(window.innerHeight * d); }
  function act() { if (mode === 'talk') return advance(); if (mode !== 'play') return; const n = nearest(); if (n) { aud(); A[n.id](); } }

  function build() {
    root = document.createElement('div'); root.id = 'zone'; root.hidden = true;
    root.innerHTML = `<canvas id="znCanvas"></canvas>
      <div class="znTop" id="znTop" hidden><button class="znB" id="znBack">‹ Menu</button><span id="znClues"></span><span id="znLoop" class="znLoop"></span><button class="znB" id="znMute">🔊</button></div>
      <div class="znCap" id="znCap" hidden></div>
      <div class="znDlg" id="znDlg" hidden><b id="znWho"></b><p id="znTxt"></p><div class="znOpts" id="znOpts"></div><i class="znHint" id="znHint">tap to continue</i></div>
      <div class="znPad" id="znPad" hidden><button class="znP" id="znL">◀</button><button class="znP" id="znR">▶</button><button class="znP znA" id="znAct">—</button></div>
      <div class="znMenu" id="znMenu"><div id="znMenuMain"><small>A STRANGE EPISODE</small><h1>Booth Nine</h1><p>3:07 a.m. A diner that should not be open. A waitress who knows your name. Walk around, talk to people, notice what doesn't add up, and decide what to do about it.</p><button class="znBtn" id="znPlay">Begin the episode</button><button class="znBtn alt" id="znLogB">Episode log</button><button class="znBtn alt" id="znExit">‹ Back to games</button><em>Black and white. About 10 minutes. Five different endings.</em></div><div id="znLogP" class="znLogP" hidden></div></div>
      <div class="znEnd" id="znEnd" hidden><small>THE END</small><h2 id="znEndT"></h2><p id="znEndS"></p><button class="znBtn" id="znAgain">Play again</button><button class="znBtn alt" id="znMenuB">Menu</button></div>`;
    document.body.appendChild(root);
    const q = s => root.querySelector(s);
    Object.assign(el, { cv: q('#znCanvas'), top: q('#znTop'), clues: q('#znClues'), loopTag: q('#znLoop'), cap: q('#znCap'), dlg: q('#znDlg'), who: q('#znWho'), txt: q('#znTxt'), opts: q('#znOpts'), hint: q('#znHint'), pad: q('#znPad'), act: q('#znAct'), menu: q('#znMenu'), menuMain: q('#znMenuMain'), logp: q('#znLogP'), end: q('#znEnd'), endTitle: q('#znEndT'), endSub: q('#znEndS') });
    cv = el.cv; ctx = cv.getContext('2d');
    q('#znPlay').onclick = () => newGame(); q('#znLogB').onclick = () => logPanel(); q('#znExit').onclick = () => { stop(); onExit(); };
    q('#znAgain').onclick = () => newGame(); q('#znMenuB').onclick = () => toMenu(); q('#znBack').onclick = () => toMenu();
    q('#znMute').onclick = e => { muted = !muted; e.target.textContent = muted ? '🔇' : '🔊'; };
    el.dlg.onclick = e => { if (!e.target.closest('button')) advance(); };
    el.act.addEventListener('pointerdown', e => { e.preventDefault(); act(); });
    const hold = (id, v) => { const b = q(id); const on = e => { e.preventDefault(); held = v; b.classList.add('on'); }, off = () => { if (held === v) held = 0; b.classList.remove('on'); }; b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off); };
    hold('#znL', -1); hold('#znR', 1);
    el.cv.addEventListener('pointerdown', () => { if (mode === 'intro' && tl) tl.t = Math.max(tl.t, tl.len - 0.01); else if (mode === 'talk') advance(); });
    window.addEventListener('keydown', e => {
      if (!running) return; const k = e.key.toLowerCase();
      if (['arrowleft', 'arrowright', 'a', 'd', 'shift'].includes(k)) { keys.add(k); e.preventDefault(); }
      else if (k === 'e' || k === ' ' || k === 'enter') { if (document.activeElement && document.activeElement.tagName === 'BUTTON') return; act(); e.preventDefault(); }
      else if (k === 'escape') { if (mode === 'menu') { stop(); onExit(); } else toMenu(); }
    });
    window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
    window.addEventListener('resize', fit);
  }
  function open() {
    if (!root) build();
    root.hidden = false; document.body.classList.add('znOn'); fit(); toMenu(); running = true; last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  }
  function stop() { running = false; cancelAnimationFrame(raf); if (root) root.hidden = true; document.body.classList.remove('znOn'); keys.clear(); held = 0; }
  // exposed for tests only
  const _t = { state: () => ({ mode, px, clues: [...clues], loop, sips }), say: id => A[id](), tp: x => { px = x; }, finish, newGame, startPlay, advance, mode: () => mode, nearest };
  return { open, stop, _t };
}
