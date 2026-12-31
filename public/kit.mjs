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
    if (ac.state !== 'running') ac.resume().catch(() => {});   // 'suspended' before the first tap, 'interrupted' after a call or an app switch on iPhone
    iosUnmute();
    return ac;
  }
  // iPhones keep Web Audio silent while the ring/silent switch is on, unless the page is playing "real" media.
  // A looping silent clip, started from a tap, moves the page to the playback audio session so the music is heard.
  let keep = null;
  function iosUnmute() {
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) { /* not supported */ }
    if (keep) { if (keep.paused) keep.play().catch(() => {}); return; }
    try {
      const n = 4000, b = new Uint8Array(44 + n), d = new DataView(b.buffer), w = (o, t) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
      w(0, 'RIFF'); d.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 8000, true); d.setUint32(28, 8000, true); d.setUint16(32, 1, true); d.setUint16(34, 8, true); w(36, 'data'); d.setUint32(40, n, true); b.fill(128, 44);
      keep = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); keep.loop = true; keep.volume = 0.01; keep.setAttribute('playsinline', ''); keep.play().catch(() => { keep = null; });
    } catch (e) { keep = null; }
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
    // A bouncy oom-pah fairground tune of our own: bass on the beat, chord stabs on the off-beat, a little tune on top.
    fair: { bpm: 128, root: 55, fair: true, chords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], tune: [[12, null, 16, null, 19, 16, null, 12], [17, null, 21, null, 17, null, 14, null], [19, null, 23, 19, null, 14, 17, null], [16, 14, 12, null, 7, null, 12, null]] },
    // The finale: fast, driving and triumphant. Four on the floor, a saw bass, a racing arpeggio and brassy power-chord stabs, in minor.
    epic: { bpm: 124, root: 55, epic: true, chords: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12], [0, 4, 7], [7, 11, 14], [5, 9, 12], [7, 11, 14]], arp: [0, 4, 7, 12, 7, 4, 0, 4], hook: [[7, null, 9, 7, 12, null, 11, null], [9, null, 11, 9, 14, null, 12, null], [12, null, 11, 9, 7, null, 9, null], [9, 7, 4, null, 7, null, 12, null], [7, null, 9, 7, 12, null, 14, null], [14, null, 16, 14, 11, null, 9, null], [12, null, 14, 12, 9, null, 7, null], [11, null, 14, null, 11, null, 14, null]] },
    // Slow, warm, hopeful: a patient piano figure over wide chords, a few long string-like pads, and a simple rising tune of our own.
    hope: { bpm: 54, root: 50, hope: true, chords: [[0, 7, 12, 16], [-5, 2, 7, 11], [-3, 4, 9, 12], [-7, 0, 5, 9]], tune: [[null, null, 14, null, 16, null, 19, null], [21, null, null, null, 19, null, null, null], [null, null, 16, null, 19, null, 23, null], [26, null, null, null, 24, null, 21, null]] },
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
  function mnoise(t, d, g, f, type = 'highpass') {
    const n = Math.floor(ac.sampleRate * d), b = ac.createBuffer(1, n, ac.sampleRate), c = b.getChannelData(0); for (let i = 0; i < n; i++) c[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = b; fl.type = type; fl.frequency.value = f; v.gain.value = g; s.connect(fl); fl.connect(v); v.connect(mus); s.start(t);
  }
  let mood = 2;   // 0 tense and sparse, 1 driving, 2 big, 3 all out
  function estep(st, i, t) {   // the finale, one eighth note at a time: an upbeat pop-rock anthem in a major key
    const e = 30 / st.bpm, bar = Math.floor(i / 8) % st.chords.length, ch = st.chords[bar], k = i % 8, r = st.root, M = mood, hook = st.hook[bar][k];
    if (M >= 4) {   // the walk home: warm pads, a gentle bass and a bright music-box hook
      if (k === 0) ch.forEach(c => mnote(MIDI(r + c + 12), e * 7.6, 'triangle', 0.045, t));
      if (k === 0 || k === 4) mnote(MIDI(r + ch[0] - 12), e * 3.6, 'sine', 0.12, t);
      if (hook != null) mnote(MIDI(r + 12 + hook), e * 2.4, 'sine', 0.07, t);
      if (k % 2 === 1) mnote(MIDI(r + ch[0] + 24 + st.arp[k]), e * 1.2, 'sine', 0.025, t);
      return;
    }
    if (M === 0) {   // hopeful and building: a soft kick, shimmering plucks and a warm pad
      if (k === 0 || k === 4) mdrum(t, 0.5, 52); if (k === 0) ch.forEach(c => mnote(MIDI(r + c), e * 7.5, 'triangle', 0.05, t));
      if (k % 2 === 1) mnote(MIDI(r + ch[0] + 24 + st.arp[k]), e * 1.3, 'sine', 0.045, t); if (k % 2 === 0) mnoise(t, 0.03, 0.05, 7000);
      if (k === 0) mnote(MIDI(r + ch[0] - 12), e * 7, 'sine', 0.12, t);
      return;
    }
    if (k === 0 || k === 4 || (M >= 2 && k === 3 && bar % 2)) mdrum(t, 0.85, 52);                  // kick on one and three, with a pickup
    if (k === 2 || k === 6) { mnoise(t, 0.15, 0.42, 1900); mnote(MIDI(r + 12), 0.09, 'triangle', 0.09, t); }   // backbeat snare
    if (M >= 3 && (k === 2 || k === 6)) mnoise(t, 0.05, 0.3, 2600);                                // handclaps on top
    mnoise(t, 0.035, k % 2 ? 0.1 : 0.06, 7500);                                                   // eighth-note hats
    mnote(MIDI(r + ch[0] - 24 + (k === 3 || k === 7 ? 12 : 0)), e * 0.95, 'triangle', M >= 3 ? 0.26 : 0.2, t);   // rolling bass
    if (k % 2 === 1 || k === 0) ch.forEach(c => mnote(MIDI(r + c + 12), e * 0.85, 'sawtooth', M >= 2 ? 0.026 : 0.018, t));   // bright strummed chords
    if (k === 0) ch.forEach(c => mnote(MIDI(r + c), e * 7.5, 'triangle', 0.035, t));                // sustained pad underneath
    if (M >= 2 && hook != null) { mnote(MIDI(r + 12 + hook), e * 1.9, 'triangle', 0.085, t); mnote(MIDI(r + 24 + hook), e * 1.9, 'square', 0.014, t); }   // the hook
    if (M >= 3 && hook != null) mnote(MIDI(r + 24 + hook), e * 1.6, 'triangle', 0.05, t);
    if (M >= 3 && k % 2 === 1) mnote(MIDI(r + ch[0] + 24 + st.arp[k]), e * 0.8, 'sine', 0.035, t);   // sparkle
    if (k === 0 && (bar === 0 || (M >= 3 && bar === 4))) { mnoise(t, 1.2, 0.26, 5000); mdrum(t, 1, 40); }   // crash
    if (bar === 7 && k >= 5) { mnoise(t, 0.05, 0.14, 3000); mdrum(t, 0.35, 60); }                  // fill into the top
  }
  function hitFx(kind) {   // one-off cues over the music: a rising riser, or a huge impact
    if (!ac || !mus) return; const t = ac.currentTime + 0.02;
    if (kind === 'riser') {
      const n = Math.floor(ac.sampleRate * 2.6), b = ac.createBuffer(1, n, ac.sampleRate), c = b.getChannelData(0); for (let i = 0; i < n; i++) c[i] = Math.random() * 2 - 1;
      const sn = ac.createBufferSource(), fl = ac.createBiquadFilter(), v = ac.createGain(); sn.buffer = b; fl.type = 'bandpass'; fl.Q.value = 2; fl.frequency.setValueAtTime(300, t); fl.frequency.exponentialRampToValueAtTime(9000, t + 2.5);
      v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(0.6, t + 2.4); v.gain.linearRampToValueAtTime(0.0001, t + 2.6); sn.connect(fl); fl.connect(v); v.connect(mus); sn.start(t);
      const o = ac.createOscillator(), ov = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(880, t + 2.5); ov.gain.setValueAtTime(0.0001, t); ov.gain.exponentialRampToValueAtTime(0.16, t + 2.4); ov.gain.linearRampToValueAtTime(0.0001, t + 2.6); o.connect(ov); ov.connect(mus); o.start(t); o.stop(t + 2.7);
    } else { mdrum(t, 1.4, 38); mdrum(t + 0.02, 1, 60); mnoise(t, 1.8, 0.5, 3500); mnote(MIDI(40), 1.4, 'sawtooth', 0.25, t); }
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
    if (st.epic) return estep(st, i, t);
    if (st.hope) {
      const eighth = 30 / st.bpm, bar = Math.floor(i / 8) % 4, ch = st.chords[bar], k = i % 8, seq = [0, 1, 2, 3, 2, 1, 2, 3];
      if (k === 0) { ch.forEach((c, j) => mnote(MIDI(st.root + c + (j ? 0 : -12)), eighth * 8.5, 'sine', j ? 0.045 : 0.1, t)); }
      mnote(MIDI(st.root + ch[seq[k]] + 12), eighth * 2.4, 'triangle', 0.075, t);
      const n = st.tune[bar][k]; if (n != null) { mnote(MIDI(st.root + n + 12), eighth * 3.2, 'triangle', 0.1, t); mnote(MIDI(st.root + n + 24), eighth * 2, 'sine', 0.018, t); }
      return;
    }
    if (st.fair) {
      const eighth = 30 / st.bpm, bar = Math.floor(i / 8) % 4, ch = st.chords[bar], k = i % 8;
      if (k === 0 || k === 4) mnote(MIDI(st.root + ch[0] - 12 + (k ? 7 : 0)), eighth * 1.6, 'triangle', 0.16, t);
      if (k === 2 || k === 6) ch.forEach(c => mnote(MIDI(st.root + c), eighth * 0.9, 'square', 0.022, t));
      const n = st.tune[bar][k]; if (n != null) mnote(MIDI(st.root + n + 12), eighth * 1.7, 'triangle', 0.07, t);
      return;
    }
    const eighth = 30 / st.bpm, bar = Math.floor(i / 16) % st.chords.length, ch = st.chords[bar], k = i % 16;
    if (k === 0) { ch.forEach((c, j) => mnote(MIDI(st.root + c + (j ? 12 : 0)), eighth * 15, j ? 'sine' : 'triangle', j ? 0.05 : 0.09, t)); mnote(MIDI(st.root + ch[0] - 12), eighth * 8, 'sine', 0.12, t); }
    if (st.drum) { if (k === 0 || k === 6 || k === 10) mdrum(t, k === 0 ? 0.5 : 0.28, 58); if (k === 8) mdrum(t, 0.2, 80); if (k % 4 === 2 && Math.random() < 0.5) mdrum(t, 0.06, 130); }
    if (k % 2 === 0 && Math.random() < 0.34) { const n = st.mel[(Math.random() * st.mel.length) | 0] + 12; mnote(MIDI(st.root + n), eighth * 3, 'sine', 0.07, t); mnote(MIDI(st.root + n) * 2, eighth * 2, 'sine', 0.012, t); }
  }
  function musTick() {
    if (ac && ac.state !== 'running') ac.resume().catch(() => {});
    if (!ac || !musStyle || ac.state !== 'running') return;
    const st = STYLES[musStyle], eighth = 30 / st.bpm;
    while (musNext < ac.currentTime + 0.4) { mstep(st, musStep++, Math.max(musNext, ac.currentTime)); musNext += eighth; }
  }
  /* ---- Calm: a slow generative soundscape in the spirit of ambient "music for airports".
     A few soft voices repeat on unrelated periods so the pattern never quite lines up, everything washes through a long synthetic reverb,
     and a low, slow breathing of water-like noise sits underneath. Nothing is loud, nothing has a hard edge. ---- */
  let amb = null;
  function ambStart(a) {
    const bus = a.createGain(), cv = a.createConvolver(), lpw = a.createBiquadFilter(), wet = a.createGain(), len = Math.floor(a.sampleRate * 6.5), ir = a.createBuffer(2, len, a.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) { const x = i / len; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - x, 2.4) * (1 - Math.exp(-i / (a.sampleRate * 0.05))); } }
    cv.buffer = ir; lpw.type = 'lowpass'; lpw.frequency.value = 2600; wet.gain.value = 1.1;
    bus.connect(mus); bus.connect(cv); cv.connect(lpw); lpw.connect(wet); wet.connect(mus);
    const nodes = [bus, cv, lpw, wet];
    // a bed of slow, soft water-like noise: brown noise, low-passed, breathing in and out
    const nl = a.sampleRate * 8, nb = a.createBuffer(2, nl, a.sampleRate);
    for (let c = 0; c < 2; c++) { const d = nb.getChannelData(c); let last = 0; for (let i = 0; i < nl; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.2; } }
    const src = a.createBufferSource(), nf = a.createBiquadFilter(), ng = a.createGain(), lfo = a.createOscillator(), lg = a.createGain(), lf2 = a.createOscillator(), lg2 = a.createGain();
    src.buffer = nb; src.loop = true; nf.type = 'lowpass'; nf.frequency.value = 480; ng.gain.value = 0.05;
    lfo.frequency.value = 0.07; lg.gain.value = 0.022; lfo.connect(lg); lg.connect(ng.gain);
    lf2.frequency.value = 0.045; lg2.gain.value = 170; lf2.connect(lg2); lg2.connect(nf.frequency);
    src.connect(nf); nf.connect(ng); ng.connect(mus); src.start(); lfo.start(); lf2.start(); nodes.push(src, lfo, lf2, nf, ng);
    function note(f, t, dur, att, g, pan, type, cut) {
      const o = a.createOscillator(), v = a.createGain(), fl = a.createBiquadFilter(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = (Math.random() - 0.5) * 7;
      fl.type = 'lowpass'; fl.frequency.value = cut;
      v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(g, t + att); v.gain.setTargetAtTime(0.0001, t + att, Math.max(0.4, (dur - att) / 3.2));
      let out = v; if (a.createStereoPanner) { const p = a.createStereoPanner(); p.pan.value = pan; v.connect(p); out = p; }
      o.connect(fl); fl.connect(v); out.connect(bus); o.start(t); o.stop(t + dur + 0.2);
    }
    const P = [0, 2, 4, 7, 9];   // a pentatonic scale: no note clashes with any other
    const pick = arr => arr[(Math.random() * arr.length) | 0];
    let shift = 0, nextShift = a.currentTime + 52;
    const voices = [
      { period: 15.1, next: a.currentTime + 0.5, play: (t, r) => [0, 7, 16].forEach((o, j) => note(MIDI(r + shift + o), t + j * 0.35, 17, 5.5, 0.04, (j - 1) * 0.4, 'sine', 1300)) },
      { period: 9.7, next: a.currentTime + 3, play: (t, r) => note(MIDI(r + shift + 12 + pick(P)), t, 10, 2.4, 0.034, (Math.random() * 2 - 1) * 0.6, 'triangle', 1500) },
      { period: 7.3, next: a.currentTime + 6, play: (t, r) => { if (Math.random() < 0.72) note(MIDI(r + shift + 24 + pick(P)), t, 7, 0.03, 0.036, (Math.random() * 2 - 1) * 0.85, 'sine', 3400); } },
      { period: 20.9, next: a.currentTime + 1.5, play: (t, r) => note(MIDI(r + shift - 12 + pick([0, 7])), t, 22, 7.5, 0.05, 0, 'sine', 600) },
      { period: 11.3, next: a.currentTime + 9, play: (t) => { if (Math.random() < 0.55) brush(t, 0.008 + Math.random() * 0.006, (Math.random() * 2 - 1) * 0.9, 2200 + Math.random() * 3000); } }
    ];
    const tick = () => {
      const now = a.currentTime; if (now > nextShift) { shift = pick([0, -2, -5, -7, 2]); nextShift = now + 52 + Math.random() * 20; }
      voices.forEach(v => { while (v.next < now + 1.8) { v.play(Math.max(v.next, now + 0.05), musStyle ? STYLES[musStyle].root : 50); v.next += v.period * (0.85 + Math.random() * 0.3); } });
    };
    amb = { nodes, tick, off() { nodes.forEach(n => { try { if (n.stop) n.stop(); n.disconnect(); } catch (e) { /* already gone */ } }); } };
    tick(); return setInterval(tick, 600);
  }
  function musStart() {
    if (!S.sound || !S.music || !musStyle || musT) return; const a = audio(); if (!a) return;
    if (!mus) { mus = a.createGain(); mus.gain.value = 0.5; mus.connect(master); }
    mus.gain.cancelScheduledValues(a.currentTime); mus.gain.setValueAtTime(0.0001, a.currentTime); mus.gain.linearRampToValueAtTime(STYLES[musStyle].ambient ? 1.2 : STYLES[musStyle].epic ? 0.8 : 0.5, a.currentTime + (STYLES[musStyle].ambient ? 6 : 2.5));
    if (STYLES[musStyle].ambient) { musT = ambStart(a); return; }
    musStep = 0; musNext = a.currentTime + 0.15; musTick(); musT = setInterval(musTick, 120);
  }
  function musStop() { if (musT) { clearInterval(musT); musT = null; } if (amb) { const old = amb; amb = null; setTimeout(() => old.off(), 700); } if (mus && ac) { try { mus.gain.cancelScheduledValues(ac.currentTime); mus.gain.setValueAtTime(mus.gain.value, ac.currentTime); mus.gain.linearRampToValueAtTime(0.0001, ac.currentTime + 0.4); } catch (e) { /* ignore */ } } }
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
    gun: () => { for (let i = 0; i < 3; i++) { noise(0.04, 0.2, 2800 + i * 300, i * 0.045); tone(150 - i * 10, 0.05, 'square', 0.09, -70, i * 0.045); } },
    burst: () => { noise(0.6, 0.35, 1500); tone(70, 0.5, 'sawtooth', 0.3, 160); },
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
  let prevStyle = null;
  const musicMood = n => { mood = Math.max(0, Math.min(4, n | 0)); if (ac && mus && musStyle === 'epic') { try { mus.gain.cancelScheduledValues(ac.currentTime); mus.gain.setTargetAtTime(mood >= 4 ? 0.62 : 0.55 + mood * 0.12, ac.currentTime, 0.9); } catch (e) { /* ignore */ } } };
  const musicHit = k => { try { hitFx(k); } catch (e) { /* ignore */ } };
  const musicTo = name => { if (!STYLES[name]) return; if (!prevStyle) prevStyle = musStyle || ''; mood = 1; musStop(); musStyle = name; musSync(); };
  const musicBack = () => { if (prevStyle == null) return; musStop(); musStyle = prevStyle || null; prevStyle = null; musSync(); };
  let tap = null;
  const audioTap = () => { const a = audio(); if (!a || !master || !a.createMediaStreamDestination) return null; if (!tap) { tap = a.createMediaStreamDestination(); master.connect(tap); } return tap.stream; };
  const debug = () => ({ state: ac && ac.state, style: musStyle, playing: !!musT, mood, sound: S.sound, music: S.music, keep: !!keep });
  return { audioTap, debug, attach, detach, sfx, musicTo, musicBack, musicMood, musicHit, get calm() { return !!S.calm; }, get settings() { return S; } };
}
