/* =====================================================================================
   OASIS CITY · the last steps of a picture.
   1. The scene may be drawn a little smaller than the screen; it is then rebuilt at the screen's full size along
      the edges it contains, and sharpened. Edge rebuilding and sharpening follow AMD FidelityFX Super Resolution
      1.0 (EASU and RCAS), Copyright (c) 2021 Advanced Micro Devices, Inc., MIT licence, written here for WebGL 2.
      Signs, menus and text of the page itself are never scaled.
   2. Streaks and halos round bright lights are worked out once in a small picture instead of 34 times per point.
   3. When a computer is slow, reflections and smooth edges are the last things to go, not the first.
   ===================================================================================== */
(function () {
  'use strict';
  var C = window.OC, G = typeof GFXM !== 'undefined' ? GFXM : null; if (!C || !G || !G.ok || !G.ok.gl2 || typeof comp === 'undefined' || !comp || !G.cp || !THREE.FullScreenQuad) return;
  var VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  function quad(fs, u) { return new THREE.FullScreenQuad(new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false })); }
  function target(type) { return new THREE.WebGLRenderTarget(2, 2, { format: THREE.RGBAFormat, type: type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }); }
  function fit(rt, w, h) { w = Math.max(2, w | 0); h = Math.max(2, h | 0); if (rt.width !== w || rt.height !== h) rt.setSize(w, h); }

  /* ---------- streaks, halos and lens ghosts, a quarter of the size each way ---------- */
  var HF = G.ok.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, bright = target(HF), glow = target(HF);
  var qB = quad('uniform sampler2D tDiffuse; uniform vec2 px; varying vec2 vUv; vec3 H(vec2 o){ vec3 c = texture2D(tDiffuse, vUv + o * px).rgb; float l = max(max(c.r, c.g), c.b); return c * smoothstep(0.81, 0.99, l); } void main(){ gl_FragColor = vec4((H(vec2(-1.0, -1.0)) + H(vec2(1.0, -1.0)) + H(vec2(-1.0, 1.0)) + H(vec2(1.0, 1.0))) * 0.25, 1.0); }', { tDiffuse: { value: null }, px: { value: new THREE.Vector2() } });
  var qG = quad(['uniform sampler2D tDiffuse; uniform float uAsp; varying vec2 vUv; vec3 T(vec2 u){ return texture2D(tDiffuse, u).rgb; }',
    'void main(){ vec2 uv = vUv; vec3 s = vec3(0.0), hl = vec3(0.0), gh = vec3(0.0); for (int i = -7; i <= 7; i++) { float f = float(i); s += T(uv + vec2(f * 0.0125, 0.0)) * exp(-abs(f) * 0.24); }',
    '  for (int k = 0; k < 8; k++) { float a = float(k) * 0.7854; vec2 o = vec2(cos(a), sin(a) * uAsp) * 0.011; hl += T(uv + o) + T(uv + o * 2.3) * 0.55; }',
    '  vec2 gd = 0.5 - uv; for (int k = 1; k < 4; k++) { float fk = float(k); gh += T(uv + gd * fk * 0.5) * (1.0 - fk * 0.22) * vec3(0.35 + 0.35 * step(1.5, fk), 0.65, 1.0); }',
    '  gl_FragColor = vec4(s / 6.0 * vec3(0.22, 0.5, 1.0) * 0.5 + hl / 12.0 * vec3(1.0, 0.36, 0.18) * 0.3 + gh * 0.2 * smoothstep(0.1, 0.5, length(gd)), 1.0); }'].join('\n'), { tDiffuse: { value: bright.texture }, uAsp: { value: 1 } });
  (function () {
    var m = G.cp.material, f = m.fragmentShader, a = f.indexOf(' vec3 s=vec3(0.);for'), b = f.indexOf(' float v=length('); if (a < 0 || b < a) return C.log.push('present: lens step kept');
    m.fragmentShader = 'uniform sampler2D tGlow;\n' + f.slice(0, a) + ' c+=texture2D(tGlow,uv).rgb*uQ;\n' + f.slice(b); m.uniforms.tGlow = G.cp.uniforms.tGlow = { value: glow.texture }; m.needsUpdate = true;
    var r0 = G.cp.render; G.cp.render = function (r, wb, rb) {
      var w = rb.width, h = rb.height; fit(bright, w / 4, h / 4); fit(glow, w / 4, h / 4); qB.material.uniforms.tDiffuse.value = rb.texture; qB.material.uniforms.px.value.set(1 / w, 1 / h); qG.material.uniforms.uAsp.value = w / h;
      r.setRenderTarget(bright); qB.render(r); r.setRenderTarget(glow); qG.render(r); return r0.apply(this, arguments);
    };
  })();

  /* ---------- the size of the screen and the size of the picture ---------- */
  function native() { return Math.min(window.devicePixelRatio || 1, G.tgt, 4); }
  function outOf() { return G.busy ? G.pr : Math.max(G.pr, native()); }
  var OW = 2, OH = 2, cv = ren.domElement, rs0 = G.resize;
  function size() { var p = outOf(); OW = Math.max(2, Math.floor(innerWidth * p)); OH = Math.max(2, Math.floor(innerHeight * p)); if (cv.width !== OW || cv.height !== OH) { cv.width = OW; cv.height = OH; } }
  G.resize = function () { rs0.apply(this, arguments); size(); };
  G.floor = function () { return Math.max(0.5, Math.min(native(), G.tgt) * 0.67); };
  C.pictureHeight = function () { return comp.renderTarget1.height; };

  /* ---------- rebuild at full size, then sharpen ---------- */
  var full = target(THREE.UnsignedByteType), vp = new THREE.Vector4();
  var qE = quad([
    'uniform sampler2D tDiffuse; uniform vec2 uIn, uOut; varying vec2 vUv;',
    'vec3 F(ivec2 p){ return texelFetch(tDiffuse, clamp(p, ivec2(0), ivec2(uIn) - 1), 0).rgb; } float L(vec3 c){ return c.g + 0.5 * (c.r + c.b); }',
    'void tap(inout vec3 aC, inout float aW, vec2 off, vec2 dir, vec2 len, float lob, float clp, vec3 c){ vec2 v = vec2(dot(off, dir), dot(off, vec2(-dir.y, dir.x))) * len; float d2 = min(dot(v, v), clp), wB = 0.4 * d2 - 1.0, wA = lob * d2 - 1.0; wB *= wB; wA *= wA; wB = 1.5625 * wB - 0.5625; float w = wB * wA; aC += c * w; aW += w; }',
    'void edge(inout vec2 dir, inout float len, float w, float lA, float lB, float lC, float lD, float lE){',
    '  float dx = lD - lB, lx = clamp(abs(dx) / max(max(abs(lD - lC), abs(lC - lB)), 1e-5), 0.0, 1.0); dir.x += dx * w; len += lx * lx * w;',
    '  float dy = lE - lA, ly = clamp(abs(dy) / max(max(abs(lE - lC), abs(lC - lA)), 1e-5), 0.0, 1.0); dir.y += dy * w; len += ly * ly * w; }',
    'void main(){ vec2 pp = vUv * uIn - 0.5, fp = floor(pp); pp -= fp; ivec2 P = ivec2(fp);',
    '  vec3 b = F(P + ivec2(0, -1)), c = F(P + ivec2(1, -1)), e = F(P + ivec2(-1, 0)), f = F(P), g = F(P + ivec2(1, 0)), h = F(P + ivec2(2, 0)), i = F(P + ivec2(-1, 1)), j = F(P + ivec2(0, 1)), k = F(P + ivec2(1, 1)), l = F(P + ivec2(2, 1)), n = F(P + ivec2(0, 2)), o = F(P + ivec2(1, 2));',
    '  float bL = L(b), cL = L(c), eL = L(e), fL = L(f), gL = L(g), hL = L(h), iL = L(i), jL = L(j), kL = L(k), lL = L(l), nL = L(n), oL = L(o); vec2 dir = vec2(0.0); float len = 0.0;',
    '  edge(dir, len, (1.0 - pp.x) * (1.0 - pp.y), bL, eL, fL, gL, jL); edge(dir, len, pp.x * (1.0 - pp.y), cL, fL, gL, hL, kL); edge(dir, len, (1.0 - pp.x) * pp.y, fL, iL, jL, kL, nL); edge(dir, len, pp.x * pp.y, gL, jL, kL, lL, oL);',
    '  float dR = dot(dir, dir); if (dR < 1.0 / 32768.0) dir = vec2(1.0, 0.0); else dir *= inversesqrt(dR); len = len * 0.5; len *= len;',
    '  float st = 1.0 / max(abs(dir.x), abs(dir.y)); vec2 l2 = vec2(1.0 + (st - 1.0) * len, 1.0 - 0.5 * len); float lob = 0.5 - 0.29 * len, clp = 1.0 / lob; vec3 aC = vec3(0.0); float aW = 0.0;',
    '  tap(aC, aW, vec2(0.0, -1.0) - pp, dir, l2, lob, clp, b); tap(aC, aW, vec2(1.0, -1.0) - pp, dir, l2, lob, clp, c); tap(aC, aW, vec2(-1.0, 1.0) - pp, dir, l2, lob, clp, i); tap(aC, aW, vec2(0.0, 1.0) - pp, dir, l2, lob, clp, j);',
    '  tap(aC, aW, -pp, dir, l2, lob, clp, f); tap(aC, aW, vec2(-1.0, 0.0) - pp, dir, l2, lob, clp, e); tap(aC, aW, vec2(1.0, 1.0) - pp, dir, l2, lob, clp, k); tap(aC, aW, vec2(2.0, 1.0) - pp, dir, l2, lob, clp, l);',
    '  tap(aC, aW, vec2(2.0, 0.0) - pp, dir, l2, lob, clp, h); tap(aC, aW, vec2(1.0, 0.0) - pp, dir, l2, lob, clp, g); tap(aC, aW, vec2(1.0, 2.0) - pp, dir, l2, lob, clp, o); tap(aC, aW, vec2(0.0, 2.0) - pp, dir, l2, lob, clp, n);',
    '  gl_FragColor = vec4(min(max(max(f, g), max(j, k)), max(min(min(f, g), min(j, k)), aC / aW)), 1.0); }'].join('\n'), { tDiffuse: { value: null }, uIn: { value: new THREE.Vector2() }, uOut: { value: new THREE.Vector2() } });
  var qS = quad([
    'uniform sampler2D tDiffuse; uniform vec2 uIn; uniform float uCon, t; varying vec2 vUv; vec3 F(ivec2 p){ return clamp(texelFetch(tDiffuse, clamp(p, ivec2(0), ivec2(uIn) - 1), 0).rgb, 0.0, 1.0); }',
    'float hh(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
    'void main(){ ivec2 P = ivec2(gl_FragCoord.xy); vec3 e = F(P), b = F(P + ivec2(0, -1)), d = F(P + ivec2(-1, 0)), f = F(P + ivec2(1, 0)), h = F(P + ivec2(0, 1)), mn = min(min(b, d), min(f, h)), mx = max(max(b, d), max(f, h));',
    '  vec3 a = min(mn, e) / max(4.0 * mx, vec3(1e-4)), z = (1.0 - max(mx, e)) / min(4.0 * mn - 4.0, vec3(-1e-4)), q = max(-a, z); float lobe = max(-0.1875, min(max(q.r, max(q.g, q.b)), 0.0)) * uCon;',
    '  vec3 K = vec3(0.5, 1.0, 0.5); float eL = dot(e, K), nz = 0.25 * dot(b + d + f + h, K) - eL, hiL = max(dot(mx, K), eL), loL = min(dot(mn, K), eL); lobe *= 1.0 - 0.75 * clamp(abs(nz) / max(hiL - loL, 0.02), 0.0, 1.0);\n  vec3 c = (lobe * (b + d + f + h) + e) / (4.0 * lobe + 1.0); c += (hh(gl_FragCoord.xy + fract(t) * 61.0) - 0.5) * 0.012; gl_FragColor = vec4(c, 1.0); }'].join('\n'), { tDiffuse: { value: full.texture }, uIn: { value: new THREE.Vector2() }, uCon: { value: 0.8 }, t: { value: 0 } });
  var up = C.present = { enabled: true, needsSwap: false, clear: false, renderToScreen: false, setSize: function () {}, render: function (r, wb, rb) {
    size(); var src = rb, u = qS.material.uniforms, big = OW > rb.width + 2;
    if (big) { fit(full, OW, OH); qE.material.uniforms.tDiffuse.value = rb.texture; qE.material.uniforms.uIn.value.set(rb.width, rb.height); r.setRenderTarget(full); qE.render(r); src = full; }
    u.tDiffuse.value = src.texture; u.uIn.value.set(src.width, src.height); u.uCon.value = big ? 1.0 : 0.35; u.t.value = performance.now() % 1e4 / 1e3;
    r.setRenderTarget(null); r.state.viewport(vp.set(0, 0, OW, OH)); qS.render(r); r.setRenderTarget(null);
  } };
  comp.addPass(up);

  /* ---------- reflections in half the size each way (they are spread over nine points afterwards) ---------- */
  if (G.rp) { var P = G.rp; P.setSize = function (w, h) { fit(P.rt, Math.round(w / 2), Math.round(h / 2)); P.u.uRes.value.set(P.rt.width, P.rt.height); }; }

  /* ---------- what goes first on a slow computer: four samples per edge become two, then far cars; never the reflections ---------- */
  var step_ = 0; G.shed = function (t) {
    var m = ''; if (step_ === 0) { step_ = 1; if (G.ok.aa > 2 && G.rtS && G.rtS.isWebGLMultisampleRenderTarget) { G.rtS.samples = 2; G.rtS.dispose(); G.ok.aa = 2; m = 'Auto: 2 samples per edge (frame rate)'; } }
    if (!m && step_ === 1) { if (window.__HERO && window.__HERO.shed()) m = 'Auto: vehicle detail lowered (frame rate)'; else step_ = 2; }
    if (!m) return false; G.note = m; G.log.push(m); G.skip = 24; G.ema = 0; G.cool = t + 3000; G.info(); return true;
  };
  G.resize();
})();
