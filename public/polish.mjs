// Closet Polish: brighten and clean up a listing photo, entirely in the browser. Nothing is uploaded.
export function createPolish({ onExit } = {}) {
  const MAXW = 2048, PREV = 760;
  const DEF = { auto: 1, bright: 0.12, contrast: 0.12, sat: 0.12, warm: 0, sharp: 0.4, clean: 0.5, square: true };
  const SL = [
    ['bright', 'Brightness', -1, 1], ['contrast', 'Contrast', -0.5, 0.8], ['sat', 'Color pop', -1, 1],
    ['warm', 'Warmth', -1, 1], ['clean', 'Whiter backdrop', 0, 1], ['sharp', 'Sharpness', 0, 1],
  ];
  let root, cv, cx, big = null, small = null, stats = null, name = 'photo', P = { ...DEF }, showOrig = false, raf = 0, open_ = false;
  const $ = s => root.querySelector(s);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function drawTo(img, maxSide, square) {
    const iw = img.width, ih = img.height, sw = square ? Math.min(iw, ih) : iw, sh = square ? Math.min(iw, ih) : ih, sx = (iw - sw) / 2, sy = (ih - sh) / 2;
    const k = Math.min(1, maxSide / Math.max(sw, sh)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
    const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height); return { c, g };
  }
  function analyse(d) {
    const h = new Uint32Array(256); let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 16) { const R = d[i], G = d[i + 1], B = d[i + 2]; h[Math.round(0.299 * R + 0.587 * G + 0.114 * B)]++; r += R; g += G; b += B; n++; }
    const pick = f => { let a = 0, t = n * f; for (let i = 0; i < 256; i++) { a += h[i]; if (a >= t) return i; } return 255; };
    const lo = pick(0.008), hi = pick(0.985), m = (r + g + b) / 3 / n || 1;
    const L = Math.min(lo, 35), H = Math.max(hi, 185), lm = clamp(((r * 0.299 + g * 0.587 + b * 0.114) / n - L) / (H - L), 0.05, 0.95), ag = clamp(Math.log(0.52) / Math.log(lm), 0.6, 1.15);
    return { lo: L, hi: H, ag, gr: clamp(m / (r / n || 1), 0.9, 1.12), gg: clamp(m / (g / n || 1), 0.9, 1.12), gb: clamp(m / (b / n || 1), 0.9, 1.12) };
  }
  function process(src, p) {
    const w = src.width, h = src.height, s = src.data, out = new ImageData(w, h), o = out.data, st = stats, A = p.auto;
    const lo = st.lo * A, span = (255 - (255 - st.hi) * A) - lo, gam = (1 - 0.55 * p.bright) * (1 + (st.ag - 1) * A), ct = 1 + p.contrast, sa = 1 + p.sat, wr = 1 + p.warm * 0.1, wb = 1 - p.warm * 0.1, cl = p.clean;
    const gR = 1 + (st.gr - 1) * A * 0.6, gG = 1 + (st.gg - 1) * A * 0.6, gB = 1 + (st.gb - 1) * A * 0.6;
    for (let i = 0; i < s.length; i += 4) {
      let r = s[i] * gR, g = s[i + 1] * gG, b = s[i + 2] * gB;
      r = clamp((r - lo) / span, 0, 1); g = clamp((g - lo) / span, 0, 1); b = clamp((b - lo) / span, 0, 1);
      r = Math.pow(r, gam); g = Math.pow(g, gam); b = Math.pow(b, gam);
      r = (r - 0.5) * ct + 0.5; g = (g - 0.5) * ct + 0.5; b = (b - 0.5) * ct + 0.5;
      const l = 0.299 * r + 0.587 * g + 0.114 * b; r = l + (r - l) * sa; g = l + (g - l) * sa; b = l + (b - l) * sa; r *= wr; b *= wb;
      if (cl > 0) { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), lum = 0.299 * r + 0.587 * g + 0.114 * b; let t = clamp((lum - 0.62) / 0.25, 0, 1) * clamp(1 - (mx - mn) / 0.2, 0, 1); t = t * t * (3 - 2 * t) * cl; r += (1 - r) * t; g += (1 - g) * t; b += (1 - b) * t; }
      o[i] = clamp(r, 0, 1) * 255; o[i + 1] = clamp(g, 0, 1) * 255; o[i + 2] = clamp(b, 0, 1) * 255; o[i + 3] = 255;
    }
    if (p.sharp > 0.02) {
      const a = p.sharp * 0.9, cpy = new Uint8ClampedArray(o);
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = (y * w + x) * 4; for (let c = 0; c < 3; c++) { const k = i + c, v = cpy[k], bl = (cpy[k - 4] + cpy[k + 4] + cpy[k - w * 4] + cpy[k + w * 4]) / 4; o[k] = clamp(v + (v - bl) * a, 0, 255); } }
    }
    return out;
  }
  function paint() {
    raf = 0; if (!small) return; const c = small.c;
    if (cv.width !== c.width || cv.height !== c.height) { cv.width = c.width; cv.height = c.height; }
    cx.putImageData(showOrig ? small.g.getImageData(0, 0, c.width, c.height) : process(small.g.getImageData(0, 0, c.width, c.height), P), 0, 0);
  }
  const queue = () => { if (!raf) raf = requestAnimationFrame(paint); };
  function load(file) {
    if (!file || !/^image\//.test(file.type)) { msg('That is not a photo. Try a JPG or PNG.'); return; }
    name = (file.name || 'photo').replace(/\.[^.]+$/, '').replace(/[^\w -]/g, '').slice(0, 40) || 'photo';
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { srcImg = img; URL.revokeObjectURL(url); P = { ...P }; rebuild(true); };
    img.onerror = () => { URL.revokeObjectURL(url); msg('Could not read that photo. Try a different one.'); };
    img.src = url;
  }
  let srcImg = null;
  function rebuild(first) {
    if (!srcImg) return; big = drawTo(srcImg, MAXW, P.square); small = drawTo(srcImg, PREV, P.square);
    stats = analyse(small.g.getImageData(0, 0, small.c.width, small.c.height).data);
    $('#plStart').hidden = true; $('#plEdit').hidden = false; if (first) { msg(''); sync(); } paint(); $('#plDone').textContent = 'Polished and ready. Tap download to save it.'; if (first && window.RYO) RYO.sfx('good');
  }
  function msg(t) { const m = $('#plMsg'); if (m) m.textContent = t; }
  function sync() {
    SL.forEach(([k]) => { const e = $('#pl_' + k); if (e) { e.value = P[k]; e.nextElementSibling.textContent = Math.round(P[k] * 100); } });
    $('#plSq').classList.toggle('on', P.square); $('#plAuto').classList.toggle('on', P.auto > 0);
  }
  function download() {
    if (!big) return; const d = big.g.getImageData(0, 0, big.c.width, big.c.height), res = process(d, P), c = document.createElement('canvas'); c.width = res.width; c.height = res.height; c.getContext('2d').putImageData(res, 0, 0);
    c.toBlob(b => { if (!b) return msg('Could not save the photo.'); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${name}-polished.jpg`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); if (window.RYO) RYO.sfx('coin'); msg(`Saved ${c.width}×${c.height} JPG. Upload it to your Poshmark listing.`); }, 'image/jpeg', 0.93);
  }
  function build() {
    root = document.createElement('div'); root.id = 'polishc'; root.hidden = true;
    root.innerHTML = `<div class="plTop"><button class="plBtn" id="plBack">‹ Back to games</button><b>Closet Polish</b></div>
    <div class="plBody"><div id="plStart" class="plStart"><h1>Closet Polish ✨</h1><p>Make your Poshmark photos bright, clean and ready to sell. Everything happens on your device. Your photo is never uploaded.</p>
      <label class="plDrop" id="plDrop"><span>📸</span><b>Choose or take a photo</b><small>JPG, PNG or phone camera</small><input type="file" id="plFile" accept="image/*"></label>
      <ul><li>Auto-fixes dim lighting and color cast</li><li>Whiter backdrop, sharper details</li><li>Square crop, the way Poshmark shows covers</li></ul></div>
      <div id="plEdit" hidden><div class="plStage"><canvas id="plCv"></canvas></div>
      <div class="plRow"><button class="plBtn" id="plHold">👁 Hold to see original</button></div><div class="plMsg ok" id="plDone"></div>
      <details class="plMore"><summary>Fine-tune (optional)</summary><div class="plSl">${SL.map(([k, n, a, b]) => `<label><span>${n}</span><input type="range" id="pl_${k}" min="${a}" max="${b}" step="0.01"><em></em></label>`).join('')}</div><div class="plRow"><button class="plBtn" id="plAuto">🪄 Auto polish</button><button class="plBtn" id="plSq">⬜ Square crop</button><button class="plBtn" id="plReset">↺ Reset</button></div></details>
      <div class="plRow"><button class="plBtn go big" id="plSave">⬇ Download polished photo</button><label class="plBtn">New photo<input type="file" id="plFile2" accept="image/*" hidden></label></div></div>
      <div id="plMsg" class="plMsg" role="status"></div></div>`;
    document.body.appendChild(root); cv = $('#plCv'); cx = cv.getContext('2d');
    $('#plBack').onclick = () => { stop(); if (onExit) onExit(); };
    $('#plFile').onchange = e => load(e.target.files[0]); $('#plFile2').onchange = e => load(e.target.files[0]);
    const drop = $('#plDrop'); ['dragover', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); if (t === 'drop') load(e.dataTransfer.files[0]); }));
    SL.forEach(([k]) => { $('#pl_' + k).oninput = e => { P[k] = +e.target.value; e.target.nextElementSibling.textContent = Math.round(P[k] * 100); queue(); }; });
    const hold = $('#plHold'), on = v => { showOrig = v; queue(); }; hold.onpointerdown = () => on(true); ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => hold.addEventListener(t, () => on(false)));
    $('#plAuto').onclick = () => { P.auto = P.auto > 0 ? 0 : 1; sync(); queue(); };
    $('#plSq').onclick = () => { P.square = !P.square; sync(); rebuild(); };
    $('#plReset').onclick = () => { const sq = P.square; P = { ...DEF, square: sq }; sync(); queue(); };
    $('#plSave').onclick = download;
  }
  function open() { if (!root) build(); root.hidden = false; document.body.classList.add('plOn'); open_ = true; P = { ...DEF }; srcImg = null; big = small = null; $('#plStart').hidden = false; $('#plEdit').hidden = true; msg(''); }
  function stop() { open_ = false; if (root) root.hidden = true; document.body.classList.remove('plOn'); }
  const _t = { load, P: () => P, set: o => { Object.assign(P, o); queue(); }, open: () => open_ };
  return { open, stop, _t };
}
