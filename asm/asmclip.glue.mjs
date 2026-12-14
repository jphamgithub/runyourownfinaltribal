/* Toenail Clipper, the real native x86-64 binary (asm/toeclip.asm), running in the page.
   The binary is embedded as-is and executed by a small x86-64 emulator (asm/x86emu.mjs); the page only supplies a terminal. */
export function createAsmClip(env) {
  const { onExit } = env;
  const ELF_B64 = '__ELF_B64__';
  let root, pre, emu = null, running = false, timer = 0, built = false, keys = [], rows = [], cx = 0, cy = 0;
  const ROWS = 24, COLS = 56;

  /* a tiny terminal: enough ANSI for what the program prints */
  function tclear() { rows = Array.from({ length: ROWS }, () => Array(COLS).fill(' ')); cx = 0; cy = 0; }
  function tput(bytes) {
    for (let i = 0; i < bytes.length; i++) {
      const c = bytes[i];
      if (c === 27 && bytes[i + 1] === 91) {
        let j = i + 2, par = ''; while (j < bytes.length && ((bytes[j] >= 48 && bytes[j] <= 63))) par += String.fromCharCode(bytes[j++]);
        const f = String.fromCharCode(bytes[j]); i = j;
        if (f === 'H') { cx = 0; cy = 0; } else if (f === 'J') tclear(); else if (f === 'K') { for (let x = cx; x < COLS; x++) rows[cy][x] = ' '; }
      } else if (c === 13) cx = 0;
      else if (c === 10) { cy++; if (cy >= ROWS) { rows.shift(); rows.push(Array(COLS).fill(' ')); cy = ROWS - 1; } }
      else if (c >= 32 && cx < COLS) rows[cy][cx++] = String.fromCharCode(c);
    }
    pre.textContent = rows.map(r => r.join('').trimEnd()).join('\n');
  }

  function build() {
    root = document.createElement('div'); root.id = 'asmclip'; root.hidden = true;
    root.innerHTML = `<div class="acTop"><button class="btn ghost sm" id="acBack">◀ Menu</button><div class="acTitle"><b>Toenail Clipper</b><small>raw x86-64 assembly, running as a real binary</small></div><span></span></div>
      <pre id="acPre" aria-live="off"></pre>
      <button id="acSnap" class="acSnap">✂ SNAP</button>
      <div class="acFoot">Tap SNAP, or press Space / Enter. R restarts after game over.</div>`;
    document.body.appendChild(root); pre = root.querySelector('#acPre');
    root.querySelector('#acBack').onclick = () => { stop(); onExit(); };
    const snap = e => { e.preventDefault(); keys.push(32); };
    root.querySelector('#acSnap').addEventListener('pointerdown', snap);
    pre.addEventListener('pointerdown', snap);
    window.addEventListener('keydown', e => { if (!running) return; if (e.code === 'Space' || e.key === 'Enter' || e.key.toLowerCase() === 'r') { e.preventDefault(); keys.push(32); } });
  }
  function boot() {
    const elf = Uint8Array.from(atob(ELF_B64), c => c.charCodeAt(0));
    tclear(); keys = [];
    emu = createX86Emu(elf, {
      read(a, n, M) { if (keys.length) { M[a] = keys.shift(); return 1; } return 0; },
      write(b) { tput(b); },
      ioctl() { return 0; },
    });
  }
  function frame() {
    if (!running) return;
    let r; try { r = emu.run(); } catch (e) { pre.textContent = 'The emulator hit something unexpected: ' + e.message; running = false; return; }
    if (r.exit) { boot(); } // the program quit (it only does that on Q, which this page never sends) so start over
    timer = setTimeout(frame, r.sleep ? r.sleep : 28);
  }
  function open() {
    if (!built) { build(); built = true; }
    root.hidden = false; document.body.classList.add('acOn'); running = true; boot(); clearTimeout(timer); frame();
  }
  function stop() { running = false; clearTimeout(timer); if (root) root.hidden = true; document.body.classList.remove('acOn'); }
  return { open, stop };
}
