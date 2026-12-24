// Shared game kit: one settings store, a synthesized sound set (no audio files), haptics, and a small settings button for every game.
// It is plumbing for the portal, not game state: each game still owns its own rules, canvas and saves.
export function createKit() {
  const KEY = 'ryo.settings.v1';
  const DEF = { sound: true, music: true, haptics: true, calm: false };
  const load = () => { try { return { ...DEF, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch (e) { return { ...DEF }; } };
  let S = load(), ac = null, master = null, mus = null, musT = null, musStyle = null, musStep = 0, musNext = 0, last = {}, host = null, btn = null, pop = null, offHandlers = [];
  try { if (!localStorage.getItem(KEY) && window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) S.calm = true; } catch (e) { /* default */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } };
  function audio() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0.35; master.connect(ac.destination); } catch (e) { return null; } }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    return ac;
  }
  const tone = (f, d, type = 'square', g = 0.2, slide = 0, at = 0) => {
    const a = audio(); if (!a) return; const t = a.currentTime + at, o = a.createOscillator(), v = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
    v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + 0.008); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(v); v.connect(master); o.start(t); o.stop(t + d + 0.02);
  };
  const noise = (d, g = 0.25, f = 1800, at = 0) => {
    const a = audio(); if (!a) return; const t = a.currentTime + at, n = Math.max(1, Math.floor(a.sampleRate * d)), b = a.createBuffer(1, n, a.sampleRate), c = b.getChannelData(0);
    for (let i = 0; i < n; i++) c[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = a.createBufferSource(), fl = a.createBiquadFilter(), v = a.createGain(); s.buffer = b; fl.type = 'lowpass'; fl.frequency.value = f; v.gain.value = g; s.connect(fl); fl.connect(v); v.connect(master); s.start(t);
  };

  /* ---------- background music: synthesized, looping, no audio files ---------- */
  const MIDI = m => 440 * Math.pow(2, (m - 69) / 12);
  const STYLES = {
    // Slow, low and campfire-like: drone, soft drum heartbeat, sparse minor-pentatonic flute.
    // Slow, warm and weightless: long overlapping pads, soft bell plucks that drift left and right, and quiet brush-like textures for an ASMR feel.
    calm: { bpm: 44, root: 50, chords: [[0, 7, 14, 16], [-3, 4, 9, 14], [-5, 2, 7, 12], [-7, 0, 5, 9]], mel: [0, 2, 4, 7, 9, 12, 14, 16], ambient: true },
    tribal: { bpm: 62, root: 45, chords: [[0, 7, 12], [-2, 5, 10], [-4, 3, 8], [-2, 5, 10]], mel: [0, 3, 5, 7, 10, 12, 15], drum: true },
  };
  function mnote(f, d, type, g, t) {
    const o = ac.createOscillator(), v = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
    v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + Math.min(0.25, d * 0.3)); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(v); v.connect(mus); o.start(t); o.stop(t + d + 0.05);
  }
  function mdrum(t, g, f) {
    const o = ac.createOscillator(), v = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f * 2.2, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.12);
    v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + 0.45); o.connect(v); v.connect(mus); o.start(t); o.stop(t + 0.5);
  }
  function pad(f, d, g, t, att, pan) {   // a slow swell: sine with a long attack and a long release, gently panned
    const o = ac.createOscillator(), v = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.detune.value = (Math.random() - 0.5) * 8;
    v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(g, t + att); v.gain.setValueAtTime(g, t + d - att * 1.4); v.gain.linearRampToValueAtTime(0.0001, t + d);
    let out = v; if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; v.connect(p); out = p; }
    o.connect(v); out.connect(mus); o.start(t); o.stop(t + d + 0.1);
  }
  function bell(f, g, t, pan) {   // a soft pluck: quick attack, long glassy decay, a faint octave above
    [[1, g], [2, g * 0.16], [3.01, g * 0.05]].forEach(([m, gg]) => {
      const o = ac.createOscillator(), v = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f * m, t);
      v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(gg, t + 0.012); v.gain.exponentialRampToValueAtTime(0.0001, t + 3.6 / m + 0.8);
      let out = v; if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; v.connect(p); out = p; }
      o.connect(v); out.connect(mus); o.start(t); o.stop(t + 4.6);
    });
  }
  function brush(t, g, pan, lo) {   // a breath of filtered noise, like a soft brush or a page turning
    const d = 0.9 + Math.random() * 1.4, n = Math.floor(ac.sampleRate * d), b = ac.createBuffer(1, n, ac.sampleRate), c = b.getChannelData(0);
    for (let i = 0; i < n; i++) { const x = i / n; c[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * x) * Math.sin(Math.PI * x); }
    const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = b; fl.type = 'bandpass'; fl.frequency.value = lo; fl.Q.value = 0.8; v.gain.value = g;
    s.connect(fl); fl.connect(v); let out = v; if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; v.connect(p); out = p; }
    out.connect(mus); s.start(t);
  }
  function astep(st, i, t) {
    const eighth = 30 / st.bpm, bar = Math.floor(i / 32) % st.chords.length, ch = st.chords[bar], k = i % 32;
    if (k === 0) { ch.forEach((c, j) => pad(MIDI(st.root + c + (j > 1 ? 12 : 0)), eighth * 36, 0.03, t, 5.5, (j - 1.5) * 0.35)); pad(MIDI(st.root + ch[0] - 12), eighth * 36, 0.05, t, 6, 0); }
    if (k % 2 === 0 && Math.random() < 0.28) { const n = st.mel[(Math.random() * st.mel.length) | 0] + (Math.random() < 0.3 ? 24 : 12); bell(MIDI(st.root + n), 0.045, t, (Math.random() * 2 - 1) * 0.8); }
    if (k % 4 === 1 && Math.random() < 0.3) brush(t, 0.016 + Math.random() * 0.012, (Math.random() * 2 - 1) * 0.9, 3500 + Math.random() * 4500);
    if (k % 8 === 5 && Math.random() < 0.35) brush(t, 0.012, (Math.random() * 2 - 1) * 0.6, 1100 + Math.random() * 800);
  }
  function mstep(st, i, t) {   // one eighth note
    if (st.ambient) return astep(st, i, t);
    const eighth = 30 / st.bpm, bar = Math.floor(i / 16) % st.chords.length, ch = st.chords[bar], k = i % 16;
    if (k === 0) { ch.forEach((c, j) => mnote(MIDI(st.root + c + (j ? 12 : 0)), eighth * 15, j ? 'sine' : 'triangle', j ? 0.05 : 0.09, t)); mnote(MIDI(st.root + ch[0] - 12), eighth * 8, 'sine', 0.12, t); }
    if (st.drum) { if (k === 0 || k === 6 || k === 10) mdrum(t, k === 0 ? 0.5 : 0.28, 58); if (k === 8) mdrum(t, 0.2, 80); if (k % 4 === 2 && Math.random() < 0.5) mdrum(t, 0.06, 130); }
    if (k % 2 === 0 && Math.random() < 0.34) { const n = st.mel[(Math.random() * st.mel.length) | 0] + 12; mnote(MIDI(st.root + n), eighth * 3, 'sine', 0.07, t); mnote(MIDI(st.root + n) * 2, eighth * 2, 'sine', 0.012, t); }
  }
  function musTick() {
    if (!ac || !musStyle || ac.state !== 'running') return;
    const st = STYLES[musStyle], eighth = 30 / st.bpm;
    while (musNext < ac.currentTime + 0.4) { mstep(st, musStep++, Math.max(musNext, ac.currentTime)); musNext += eighth; }
  }
  function musStart() {
    if (!S.sound || !S.music || !musStyle || musT) return; const a = audio(); if (!a) return;
    if (!mus) { mus = a.createGain(); mus.gain.value = 0.5; mus.connect(master); }
    mus.gain.cancelScheduledValues(a.currentTime); mus.gain.setValueAtTime(0.0001, a.currentTime); mus.gain.linearRampToValueAtTime(0.5, a.currentTime + 2.5);
    musStep = 0; musNext = a.currentTime + 0.15; musTick(); musT = setInterval(musTick, 120);
  }
  function musStop() { if (musT) { clearInterval(musT); musT = null; } if (mus && ac) { try { mus.gain.cancelScheduledValues(ac.currentTime); mus.gain.setValueAtTime(mus.gain.value, ac.currentTime); mus.gain.linearRampToValueAtTime(0.0001, ac.currentTime + 0.4); } catch (e) { /* ignore */ } } }
  const musSync = () => { if (S.sound && S.music && musStyle && !document.hidden) musStart(); else musStop(); };
  document.addEventListener('visibilitychange', musSync);
  const SFX = {
    tap: () => tone(520, 0.05, 'triangle', 0.12),
    pop: () => tone(300, 0.09, 'sine', 0.2, 500),
    blip: () => tone(760, 0.05, 'square', 0.07),
    good: () => { tone(523, 0.1, 'triangle', 0.2); tone(784, 0.16, 'triangle', 0.2, 0, 0.08); },
    coin: () => { tone(988, 0.07, 'square', 0.12); tone(1319, 0.18, 'square', 0.12, 0, 0.07); },
    hit: () => { noise(0.14, 0.32, 2400); tone(160, 0.14, 'sawtooth', 0.2, -90); },
    hurt: () => { noise(0.2, 0.3, 900); tone(110, 0.22, 'square', 0.22, -60); },
    magic: () => { tone(500, 0.28, 'sine', 0.18, 900); tone(750, 0.28, 'triangle', 0.1, 900, 0.05); },
    whoosh: () => noise(0.16, 0.14, 3500),
    snip: () => { noise(0.05, 0.3, 6000); tone(1800, 0.04, 'square', 0.1, -600); },
    bad: () => { tone(220, 0.14, 'sawtooth', 0.2, -80); tone(165, 0.22, 'sawtooth', 0.2, -60, 0.12); },
    boom: () => { noise(0.4, 0.4, 700); tone(90, 0.35, 'sawtooth', 0.3, -50); },
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'triangle', 0.2, 0, i * 0.09)),
    lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.2, 'triangle', 0.2, 0, i * 0.13)),
  };
  const BUZZ = { hit: 25, hurt: 60, bad: 40, boom: 70, win: [30, 40, 60], lose: [80, 50, 80], snip: 15 };
  function sfx(name) {
    const now = performance.now(); if (last[name] && now - last[name] < 45) return; last[name] = now;   // never stack the same sound within a frame or two
    if (S.sound && SFX[name]) { try { SFX[name](); } catch (e) { /* audio blocked */ } }
    if (S.haptics && BUZZ[name]) { try { navigator.vibrate && navigator.vibrate(BUZZ[name]); } catch (e) { /* none */ } }
  }
  const ICON = on => on ? '<path d="M4 9v6h4l5 4V5L8 9zM16 8a5 5 0 0 1 0 8M18.5 5.5a9 9 0 0 1 0 13"/>' : '<path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6"/>';
  function paintBtn() { if (btn) btn.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON(S.sound)}</svg>`; if (btn) btn.setAttribute('aria-label', S.sound ? 'Sound settings (sound on)' : 'Sound settings (sound off)'); }
  function paintPop() {
    if (!pop) return;
    const row = (k, t) => `<label class="kitRow"><input type="checkbox" data-k="${k}" ${S[k] ? 'checked' : ''}><span>${t}</span></label>`;
    pop.innerHTML = `${row('sound', 'Sound')}${musStyle ? row('music', 'Music') : ''}${row('haptics', 'Vibration')}${row('calm', 'Calmer effects (less shake and flashing)')}`;
    pop.querySelectorAll('input').forEach(i => { i.onchange = () => { S[i.dataset.k] = i.checked; save(); paintBtn(); if (i.dataset.k === 'sound' && i.checked) sfx('good'); musSync(); }; });
  }
  // o: { top, left } or { bottom, right } in px; default is the top-right corner. The settings popover opens just beside the button.
  function place(el, o, isPop) {
    const st = el.style, off = isPop ? 52 : 0, safe = 'env(safe-area-inset-top,0px)', safeB = 'env(safe-area-inset-bottom,0px)';
    st.top = st.bottom = st.left = st.right = 'auto';
    if (o.bottom != null) { st.bottom = `calc(${safeB} + ${o.bottom + off}px)`; } else { st.top = `calc(${safe} + ${(o.top != null ? o.top : 8) + off}px)`; }
    if (o.left != null) st.left = o.left + 'px'; else st.right = (o.right != null ? o.right : 8) + 'px';
  }
  function attach(root, o = {}) {
    detach(); host = root; if (!root) return; musStyle = o.music && STYLES[o.music] ? o.music : null;
    const down = e => { audio(); musSync(); const t = e.target.closest && e.target.closest('button,[role=button],a,[data-go],.btn'); if (t && !t.closest('.kitChrome') && !t.disabled) sfx('tap'); };
    root.addEventListener('pointerdown', down, true); offHandlers.push(() => root.removeEventListener('pointerdown', down, true));
    btn = document.createElement('button'); btn.className = 'kitChrome kitBtn'; btn.type = 'button'; btn.setAttribute('aria-haspopup', 'true'); place(btn, o, 0);
    pop = document.createElement('div'); pop.className = 'kitChrome kitPop'; pop.hidden = true; place(pop, o, 1);
    btn.onclick = e => { e.stopPropagation(); pop.hidden = !pop.hidden; if (!pop.hidden) paintPop(); };
    const away = e => { if (pop && !pop.hidden && !e.target.closest('.kitChrome')) pop.hidden = true; };
    document.addEventListener('pointerdown', away); offHandlers.push(() => document.removeEventListener('pointerdown', away));
    root.appendChild(btn); root.appendChild(pop); paintBtn();
  }
  function detach() { musStyle = null; musStop(); offHandlers.forEach(f => f()); offHandlers = []; if (btn) btn.remove(); if (pop) pop.remove(); btn = pop = host = null; }
  return { attach, detach, sfx, get calm() { return !!S.calm; }, get settings() { return S; } };
}
