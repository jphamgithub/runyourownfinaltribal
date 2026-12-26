/* Post-processing for the finale: HDR + MSAA, bloom, ambient occlusion, depth of field, motion blur, grading.
   Loaded lazily from the three.js add-ons; if anything fails to load the game just keeps its plain renderer. */
export function makePost(THREE, renderer) {
  const TIERS = ['standard', 'cinematic', 'ultra'];
  let tier = 0, ready = false, loading = null, failed = false, composer = null, passes = {}, W = 0, H = 0, lastPos = new THREE.Vector3(), cutFrames = 0, slowMs = 0, nFrames = 0, onDemote = null, curScene = null, curCam = null, focus = 12;
  const GRADE = {
    uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uVig: { value: 0.32 }, uGrain: { value: 0.035 }, uCA: { value: 0.0009 }, uSat: { value: 1.1 }, uCon: { value: 1.06 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uT, uVig, uGrain, uCA, uSat, uCon; varying vec2 vUv;
      float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uT) * 43758.5453); }
      void main(){
        vec2 c = vUv - 0.5; float r2 = dot(c, c); vec2 off = c * r2 * uCA * 40.0;
        vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
        float l = dot(col, vec3(0.299, 0.587, 0.114)); col = mix(vec3(l), col, uSat);
        col = (col - 0.5) * uCon + 0.5; col = max(col, 0.0);
        col *= 1.0 - uVig * smoothstep(0.18, 0.78, r2 * 2.2);
        col += (rnd(vUv * 900.0) - 0.5) * uGrain;
        gl_FragColor = vec4(col, 1.0); }`
  };
  async function load() {
    if (loading) return loading;
    loading = (async () => {
      try {
        const A = 'three/addons/postprocessing/';
        const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { ShaderPass }, { OutputPass }, { SAOPass }, { BokehPass }, { AfterimagePass }] = await Promise.all([
          import(A + 'EffectComposer.js'), import(A + 'RenderPass.js'), import(A + 'UnrealBloomPass.js'), import(A + 'ShaderPass.js'), import(A + 'OutputPass.js'), import(A + 'SAOPass.js'), import(A + 'BokehPass.js'), import(A + 'AfterimagePass.js')]);
        passes = { EffectComposer, RenderPass, UnrealBloomPass, ShaderPass, OutputPass, SAOPass, BokehPass, AfterimagePass };
        ready = true;
      } catch (e) { failed = true; }
    })();
    return loading;
  }
  function build(scene, camera) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2()); W = size.x; H = size.y;
    const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: tier >= 2 ? 4 : 4, colorSpace: THREE.LinearSRGBColorSpace });
    composer = new passes.EffectComposer(renderer, rt); composer.setPixelRatio(1); composer.setSize(W, H);
    composer.addPass(new passes.RenderPass(scene, camera)); passes.rp = composer.passes[0];
    if (tier >= 2) { try { const sao = new passes.SAOPass(scene, camera); sao.params.saoIntensity = 0.003; sao.params.saoScale = 3; sao.params.saoKernelRadius = 16; sao.params.saoBlurRadius = 8; composer.addPass(sao); passes.sao = sao; } catch (e) { passes.sao = null; } }
    if (tier >= 2) { try { const bk = new passes.BokehPass(scene, camera, { focus: 12, aperture: 0.00005, maxblur: 0.005 }); composer.addPass(bk); passes.bokeh = bk; } catch (e) { passes.bokeh = null; } }
    const bl = new passes.UnrealBloomPass(new THREE.Vector2(W >> 1, H >> 1), tier >= 2 ? 0.62 : 0.5, 0.7, 0.88); composer.addPass(bl); passes.bloom = bl;
    if (tier >= 2) { const ai = new passes.AfterimagePass(0.3); composer.addPass(ai); passes.after = ai; }
    composer.addPass(new passes.OutputPass());
    const gr = new passes.ShaderPass(GRADE); composer.addPass(gr); passes.grade = gr;
    curScene = scene; curCam = camera; passes.builtTier = tier;
  }
  return {
    tiers: TIERS,
    get tier() { return tier; },
    get active() { return tier > 0 && !failed; },
    onDemote(fn) { onDemote = fn; },
    setTier(t) { t = Math.max(0, Math.min(2, t | 0)); if (t !== tier) { tier = t; composer = null; } if (tier > 0) load(); slowMs = 0; nFrames = 0; },
    setFocus(d) { focus = d; },
    resize() { composer = null; },
    render(scene, camera, dt) {
      if (tier === 0 || failed || !ready) { if (tier > 0 && !ready && !failed) load(); renderer.render(scene, camera); return; }
      try {
        if (!composer || curScene !== scene || curCam !== camera || passes.builtTier !== tier) { if (composer) try { composer.dispose(); } catch (e) { /* ignore */ } build(scene, camera); }
        if (camera.position.distanceTo(lastPos) > 9) cutFrames = 3; lastPos.copy(camera.position);
        if (passes.after) passes.after.uniforms.damp.value = cutFrames > 0 ? 0 : 0.3; if (cutFrames > 0) cutFrames--;
        if (passes.bokeh) { passes.bokeh.uniforms.focus.value = focus; }
        passes.grade.uniforms.uT.value = (passes.grade.uniforms.uT.value + dt) % 100;
        composer.render(Math.min(dt, 0.05));
        // too slow for a phone? step down a tier rather than stutter
        if (++nFrames > 20) slowMs += dt * 1000;
        if (nFrames === 80) { const avg = slowMs / 60; if (avg > 42 && tier > 0) { const nt = tier - 1; tier = nt; composer = null; if (onDemote) onDemote(nt); } nFrames = 0; slowMs = 0; }
      } catch (e) { failed = true; renderer.render(scene, camera); }
    }
  };
}
