/* Toenail Clipper host. The game itself is WebAssembly assembly (asm/toeclip.wat, baked in below).
   This file only: loads it, forwards taps, copies its framebuffer to a canvas, and shows the score. */
export function createClip(env) {
  const { onExit } = env;
  const B64 = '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';
  const KEY = 'ryoft-clip-best';
  const TEXT = { 1: '✨ PERFECT! Toe done', 2: 'Snip!', 3: 'Close shave!', 4: 'Whiff. Nothing there.', 5: '🩸 OUCH! You got the quick', 6: '🐕 Grr. A clipping hit the dog', 7: '🗑️ In the bin! +5', 8: 'Next toe...' };
  const MSGCSS = { 1: 'gold', 3: 'gold', 5: 'bad', 6: 'bad', 4: 'meh', 7: 'good' };
  let root, cv, g2, img, hud = {}, wasm = null, mem = null, built = false, running = false, raf = 0, last = 0, acc = 0, lastMsg = 0, loading = null, over = false, msgT = 0;
  const best = () => +localStorage.getItem(KEY) || 0;

  async function load() {
    if (wasm) return;
    const bin = Uint8Array.from(atob(B64), c => c.charCodeAt(0));
    const { instance } = await WebAssembly.instantiate(bin, {});
    wasm = instance.exports; mem = wasm.memory;
    img = new ImageData(new Uint8ClampedArray(mem.buffer, 0, 240 * 320 * 4), 240, 320);
  }
  function build() {
    root = document.createElement('div'); root.id = 'clip'; root.hidden = true;
    root.innerHTML = `<div class="clTop"><button class="btn ghost sm" id="clBack">◀ Menu</button><div class="clTitle"><b>Toenail Clipper</b><small>Tap to snap. Close to the toe, but not <i>in</i> it.</small></div><button class="btn ghost sm" id="clHelp">?</button></div>
      <div class="clBar"><div><small>SCORE</small><b id="clScore">0</b></div><div><small>TOE</small><b id="clLevel">1</b></div><div><small>FINGERS</small><b id="clLives"></b></div><div><small>DOG</small><b id="clDog"></b></div></div>
      <div class="clStage"><canvas id="clCv" width="240" height="320"></canvas><div id="clMsg" class="clMsg"></div><div id="clOver" class="clOver" hidden></div></div>
      <div class="clFoot"><small id="clBest"></small><i>Tap anywhere / Space</i></div>`;
    document.body.appendChild(root);
    cv = root.querySelector('#clCv'); g2 = cv.getContext('2d'); g2.imageSmoothingEnabled = false;
    hud = { score: root.querySelector('#clScore'), level: root.querySelector('#clLevel'), lives: root.querySelector('#clLives'), dog: root.querySelector('#clDog'), msg: root.querySelector('#clMsg'), over: root.querySelector('#clOver'), best: root.querySelector('#clBest') };
    root.querySelector('#clBack').onclick = e => { e.stopPropagation(); stop(); onExit(); };
    root.querySelector('#clHelp').onclick = e => { e.stopPropagation(); say('Tap to close the clipper. Cut the overhanging nail as close to the toe as you can; each toe takes a few snips. The blade in the skin is OUCH (lose a finger-guard). Clippings fly: the bin gives +5, the sleeping dog gets cross. Three of either ends the game.', 'meh', 6000); };
    root.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; e.preventDefault(); tap(); });
    window.addEventListener('keydown', e => { if (running && (e.code === 'Space' || e.key === 'Enter')) { e.preventDefault(); tap(); } });
  }
  function tap() { if (!wasm) return; wasm.tap(); }
  function say(t, cls, ms = 1100) { hud.msg.textContent = t; hud.msg.className = 'clMsg show ' + (cls || ''); clearTimeout(msgT); msgT = setTimeout(() => { hud.msg.className = 'clMsg'; }, ms); }
  function showOver() {
    const s = wasm.score(), b = Math.max(best(), s), nb = s > best(); if (nb) { try { localStorage.setItem(KEY, String(s)); } catch (e) { /* ignore */ } }
    hud.over.hidden = false;
    hud.over.innerHTML = `<div class="clCard"><div style="font-size:44px">${wasm.patience() <= 0 ? '🐕' : '🩸'}</div><h2>${wasm.patience() <= 0 ? 'The dog woke up' : 'Out of fingers'}</h2><p>Score <b>${s}</b> · ${wasm.level() - 1} toes finished</p><p class="clSub">${nb ? '🏅 New best!' : 'Best: ' + b}</p><div class="clRow"><button class="btn" id="clAgain">Again</button><button class="btn ghost" id="clMenu">Menu</button></div></div>`;
    hud.over.querySelector('#clAgain').onclick = e => { e.stopPropagation(); restart(); }; hud.over.querySelector('#clMenu').onclick = e => { e.stopPropagation(); stop(); onExit(); };
  }
  function restart() { wasm.init((Math.random() * 2e9) | 0 || 1); over = false; hud.over.hidden = true; lastMsg = wasm.msgn(); }
  function frame(now) {
    raf = requestAnimationFrame(frame); if (!running || !wasm) return;
    acc += Math.min(100, now - last); last = now;
    while (acc >= 16.667) { wasm.tick(); acc -= 16.667; }
    g2.putImageData(img, 0, 0);
    hud.score.textContent = wasm.score(); hud.level.textContent = wasm.level();
    hud.lives.textContent = '✋'.repeat(wasm.lives()) + '▫️'.repeat(3 - wasm.lives()); hud.dog.textContent = '😴'.repeat(wasm.patience()) + '💢'.repeat(3 - wasm.patience());
    const n = wasm.msgn(); if (n !== lastMsg) { lastMsg = n; const m = wasm.msg(); if (TEXT[m]) say(TEXT[m], MSGCSS[m]); if (m === 5) try { navigator.vibrate && navigator.vibrate(80); } catch (e) { /* ignore */ } }
    if (wasm.over() && !over) { over = true; setTimeout(() => { if (running && wasm.over()) showOver(); }, 700); }
    hud.best.textContent = best() ? 'Best ' + best() : '';
  }
  async function open() {
    if (!built) { build(); built = true; }
    root.hidden = false; document.body.classList.add('clipOn');
    try { await (loading = loading || load()); } catch (e) { say('Could not start the game engine: ' + e.message, 'bad', 5000); return; }
    running = true; restart(); last = performance.now(); acc = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
    say('Tap to snap!', 'meh', 1800);
  }
  function stop() { running = false; cancelAnimationFrame(raf); if (root) root.hidden = true; document.body.classList.remove('clipOn'); }
  return { open, stop };
}
