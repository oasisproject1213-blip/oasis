/* =====================================================================================
   SHATTERED EXPANSE · quicker drawing. The picture stays exactly the same.
   ===================================================================================== */
(function () {
  'use strict';
  var SE = window.SE = window.SE || {};
  /* a light that does not reach a point (out of range, switched off, or behind the surface) adds nothing there: skip its
     share of the work, and the look-up of its shadow */
  (function () {
    var C = THREE.ShaderChunk, k = 'lights_fragment_begin', s = C[k], on = 'directLight.visible = directLight.color != vec3( 0.0 ) && dot( geometry.normal, directLight.direction ) > 0.0;';
    s = s.replace('getPointDirectLightIrradiance( pointLight, geometry, directLight );', '$&\n' + on).replace('getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );', '$&\n' + on);
    C[k] = s.split('RE_Direct( directLight, geometry, material, reflectedLight );').join('if ( directLight.visible ) { RE_Direct( directLight, geometry, material, reflectedLight ); }');
  })();
  /* the card remembers one set of buffers for each geometry object; every instanced set gets an object of its own over
     the very same data, so it is not taught the set anew at each draw */
  SE.ownGeo = function (scene) {
    var seen = new Set(); scene.traverse(function (o) { if (!o.isInstancedMesh) return; if (seen.has(o.geometry)) o.geometry = SE.ownGeo.of(o.geometry); else seen.add(o.geometry); });
  };
  SE.ownGeo.of = function (g) {
    var h = new THREE.BufferGeometry(); for (var k in g.attributes) h.attributes[k] = g.attributes[k];
    h.index = g.index; h.groups = g.groups; h.drawRange = g.drawRange; h.morphAttributes = g.morphAttributes; h.morphTargetsRelative = g.morphTargetsRelative; h.boundingSphere = g.boundingSphere; h.boundingBox = g.boundingBox; h.userData = g.userData; h.name = g.name; return h;
  };
  /* three.js describes the buffers of every instanced set to the graphics card again on each draw, although the card
     remembers them (a "vertex array"): thousands of calls in each frame that change nothing. Here a call that repeats
     what is already set is left out; the picture cannot change. The joints of a figure are written into their texture
     in place instead of making the texture anew. */
  SE.quietGL = function (gl) {
    if (gl.seQuiet || typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) return; gl.seQuiet = true;
    var P = WebGL2RenderingContext.prototype, AB = gl.ARRAY_BUFFER, EB = gl.ELEMENT_ARRAY_BUFFER, T2 = gl.TEXTURE_2D, vao = null, want, real, unit = -1, units = [];
    var known = new WeakMap(), texs = new WeakMap(), count = SE.quietGL.n = { sent: 0, kept: 0 };
    function sync() { if (want !== real) { P.bindBuffer.call(gl, AB, want); real = want; } }
    function reset() { vao = null; want = real = undefined; unit = -1; units = []; known = new WeakMap(); texs = new WeakMap(); }
    gl.canvas.addEventListener('webglcontextrestored', reset, true);
    gl.bindVertexArray = function (v) { P.bindVertexArray.call(gl, v); vao = v ? known.get(v) : null; if (v && !vao) known.set(v, vao = { a: [], d: [], e: undefined }); };
    gl.bindBuffer = function (t, b) {
      if (t === AB) { want = b; if (real === undefined) sync(); return; }
      if (t === EB && vao) { if (vao.e === b) return; vao.e = b; }
      P.bindBuffer.call(gl, t, b);
    };
    ['bufferData', 'bufferSubData', 'getBufferSubData', 'getBufferParameter'].forEach(function (k) { gl[k] = function (t) { if (t === AB) sync(); return P[k].apply(gl, arguments); }; });
    gl.deleteBuffer = function (b) { if (b === want) want = null; if (b === real) real = null; if (vao && vao.e === b) vao.e = undefined; P.deleteBuffer.call(gl, b); };
    function pointer(k, whole) {
      gl[k] = function (i, n, type, c, d, e) {
        var norm = whole ? 2 : c ? 1 : 0, st = whole ? c : d, off = whole ? d : e, q = vao && vao.a[i];
        if (q && q.b === want && q.n === n && q.t === type && q.k === norm && q.s === st && q.o === off) { count.kept++; return; }
        sync(); count.sent++; if (vao) vao.a[i] = { b: want, n: n, t: type, k: norm, s: st, o: off };
        if (whole) P[k].call(gl, i, n, type, c, d); else P[k].call(gl, i, n, type, c, d, e);
      };
    }
    pointer('vertexAttribPointer', false); pointer('vertexAttribIPointer', true);
    gl.vertexAttribDivisor = function (i, n) { if (vao) { if (vao.d[i] === n) return; vao.d[i] = n; } P.vertexAttribDivisor.call(gl, i, n); };
    gl.activeTexture = function (u) { unit = u; P.activeTexture.call(gl, u); };
    gl.bindTexture = function (t, x) { if (t === T2 && unit >= 0) units[unit] = x; P.bindTexture.call(gl, t, x); };
    function info(t) { var x = t === T2 && unit >= 0 ? units[unit] : null; if (!x) return null; var q = texs.get(x); if (!q) texs.set(x, q = { p: {}, w: 0 }); return q; }
    gl.texParameteri = function (t, k, v) { var q = info(t); if (q) { if (q.p[k] === v) return; q.p[k] = v; } P.texParameteri.call(gl, t, k, v); };
    gl.texParameterf = function (t, k, v) { var q = info(t); if (q) q.p[k] = undefined; P.texParameterf.call(gl, t, k, v); };
    gl.texImage2D = function (t, level, inner, w, h, border, format, type, data) {
      var q = info(t);
      if (q) {
        var small = arguments.length === 9 && level === 0 && type === gl.FLOAT && w <= 64 && h <= 64 && data && data.BYTES_PER_ELEMENT === 4;
        if (small && q.w === w && q.h === h && q.i === inner && q.f === format) { P.texSubImage2D.call(gl, t, 0, 0, 0, w, h, format, type, data); return; }
        if (level === 0) { q.w = small ? w : 0; q.h = h; q.i = inner; q.f = format; }
      }
      return P.texImage2D.apply(gl, arguments);
    };
  };
  /* near things first, then the ground, then the sky: what is hidden is never worked out */
  SE.quickOrder = function (stage, land) { if (stage.look && stage.look.sky) stage.look.sky.renderOrder = 900; land.chunks.forEach(function (c) { c.mesh.renderOrder = 500; }); };
  /* clouds of dust are lit by the day (they used to glow in the dark), and none hangs right in front of the eye */
  SE.dustLight = { value: 1 };
  function litDust(scene) {
    scene.children.forEach(function (o) {
      var m = o.isPoints && o.material; if (!m || !m.isShaderMaterial || m.blending !== THREE.NormalBlending || m.fragmentShader.indexOf('vC*t.rgb') < 0) return;
      m.uniforms.uDustL = SE.dustLight; m.fragmentShader = 'uniform float uDustL; ' + m.fragmentShader.replace('vC*t.rgb', 'vC*t.rgb*uDustL'); m.vertexShader = m.vertexShader.replace(/\}\s*$/, ' vA *= smoothstep(0.6, 3.0, -mv.z); }'); m.needsUpdate = true;
    });
  }
  /* On a slow computer the scene is drawn a little smaller than the screen, never below six tenths, then rebuilt at the
     screen's full size along the edges it contains, and sharpened. (The kit alone would go down to 41% and let the browser
     blur it up, and would drop the soft shading and glow.) Edge rebuilding and sharpening follow AMD FidelityFX Super
     Resolution 1.0 (EASU and RCAS), Copyright (c) 2021 Advanced Micro Devices, Inc., MIT licence, as in OASIS CITY. */
  SE.sharp = function (stage) {
    var ren = stage.renderer, comp = stage.composer, look = stage.look, K = OASIS.Kit; if (!look || !ren.capabilities.isWebGL2) return;
    var VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    function quad(fs, u) { return new THREE.FullScreenQuad(new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false })); }
    var full = new THREE.WebGLRenderTarget(2, 2, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    var qE = quad([
    'uniform sampler2D tDiffuse; uniform vec2 uIn, uOut; varying vec2 vUv;',
    'vec3 F(ivec2 p){ return texelFetch(tDiffuse, clamp(p, ivec2(0), ivec2(uIn) - 1), 0).rgb; } float L(vec3 c){ return c.g + 0.5 * (c.r + c.b); }',
    'void tap(inout vec3 aC, inout float aW, vec2 off, vec2 dir, vec2 len, float lob, float clp, vec3 c){ vec2 v = vec2(dot(off, dir), dot(off, vec2(-dir.y, dir.x))) * len; float d2 = min(dot(v, v), clp), wB = 0.4 * d2 - 1.0, wA = lob * d2 - 1.0; wB *= wB; wA *= wA; wB = 1.5625 * wB - 0.5625; float w = wB * wA; aC += c * w; aW += w; }',
    'void edge(inout vec2 dir, inout float len, float w, float lA, float lB, float lC, float lD, float lE){',
    '  float dx = lD - lB, lx = clamp(abs(dx) / max(max(abs(lD - lC), abs(lC - lB)), 1e-5), 0.0, 1.0); dir.x += dx * w; len += lx * lx * w;',
    '  float dy = lE - lA, ly = clamp(abs(dy) / max(max(abs(lE - lC), abs(lC - lA)), 1e-5), 0.0, 1.0); dir.y += dy * w; len += ly * ly * w; }',
    'void main(){ vec2 pp = vUv * uIn - 0.5, fp = floor(pp); pp -= fp; ivec2 P = ivec2(fp);',
    '  vec3 f = F(P), g = F(P + ivec2(1, 0)), j = F(P + ivec2(0, 1)), k = F(P + ivec2(1, 1)), q0 = min(min(f, g), min(j, k)), q1 = max(max(f, g), max(j, k));',
    // where the four nearest points are all but equal (sky, smooth sand) there is no edge to rebuild
    '  if (L(q1 - q0) < 0.035) { gl_FragColor = vec4(mix(mix(f, g, pp.x), mix(j, k, pp.x), pp.y), 1.0); return; }',
    '  vec3 b = F(P + ivec2(0, -1)), c = F(P + ivec2(1, -1)), e = F(P + ivec2(-1, 0)), h = F(P + ivec2(2, 0)), i = F(P + ivec2(-1, 1)), l = F(P + ivec2(2, 1)), n = F(P + ivec2(0, 2)), o = F(P + ivec2(1, 2));',
    '  float bL = L(b), cL = L(c), eL = L(e), fL = L(f), gL = L(g), hL = L(h), iL = L(i), jL = L(j), kL = L(k), lL = L(l), nL = L(n), oL = L(o); vec2 dir = vec2(0.0); float len = 0.0;',
    '  edge(dir, len, (1.0 - pp.x) * (1.0 - pp.y), bL, eL, fL, gL, jL); edge(dir, len, pp.x * (1.0 - pp.y), cL, fL, gL, hL, kL); edge(dir, len, (1.0 - pp.x) * pp.y, fL, iL, jL, kL, nL); edge(dir, len, pp.x * pp.y, gL, jL, kL, lL, oL);',
    '  float dR = dot(dir, dir); if (dR < 1.0 / 32768.0) dir = vec2(1.0, 0.0); else dir *= inversesqrt(dR); len = len * 0.5; len *= len;',
    '  float st = 1.0 / max(abs(dir.x), abs(dir.y)); vec2 l2 = vec2(1.0 + (st - 1.0) * len, 1.0 - 0.5 * len); float lob = 0.5 - 0.29 * len, clp = 1.0 / lob; vec3 aC = vec3(0.0); float aW = 0.0;',
    '  tap(aC, aW, vec2(0.0, -1.0) - pp, dir, l2, lob, clp, b); tap(aC, aW, vec2(1.0, -1.0) - pp, dir, l2, lob, clp, c); tap(aC, aW, vec2(-1.0, 1.0) - pp, dir, l2, lob, clp, i); tap(aC, aW, vec2(0.0, 1.0) - pp, dir, l2, lob, clp, j);',
    '  tap(aC, aW, -pp, dir, l2, lob, clp, f); tap(aC, aW, vec2(-1.0, 0.0) - pp, dir, l2, lob, clp, e); tap(aC, aW, vec2(1.0, 1.0) - pp, dir, l2, lob, clp, k); tap(aC, aW, vec2(2.0, 1.0) - pp, dir, l2, lob, clp, l);',
    '  tap(aC, aW, vec2(2.0, 0.0) - pp, dir, l2, lob, clp, h); tap(aC, aW, vec2(1.0, 0.0) - pp, dir, l2, lob, clp, g); tap(aC, aW, vec2(1.0, 2.0) - pp, dir, l2, lob, clp, o); tap(aC, aW, vec2(0.0, 2.0) - pp, dir, l2, lob, clp, n);',
    '  gl_FragColor = vec4(min(q1, max(q0, aC / aW)), 1.0); }'].join('\n'), { tDiffuse: { value: null }, uIn: { value: new THREE.Vector2() }, uOut: { value: new THREE.Vector2() } });
    var qS = quad([
    'uniform sampler2D tDiffuse; uniform vec2 uIn; uniform float uCon, t; varying vec2 vUv; vec3 F(ivec2 p){ return clamp(texelFetch(tDiffuse, clamp(p, ivec2(0), ivec2(uIn) - 1), 0).rgb, 0.0, 1.0); }',
    'float hh(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
    'void main(){ ivec2 P = ivec2(gl_FragCoord.xy); vec3 e = F(P), b = F(P + ivec2(0, -1)), d = F(P + ivec2(-1, 0)), f = F(P + ivec2(1, 0)), h = F(P + ivec2(0, 1)), mn = min(min(b, d), min(f, h)), mx = max(max(b, d), max(f, h));',
    '  vec3 a = min(mn, e) / max(4.0 * mx, vec3(1e-4)), z = (1.0 - max(mx, e)) / min(4.0 * mn - 4.0, vec3(-1e-4)), q = max(-a, z); float lobe = max(-0.1875, min(max(q.r, max(q.g, q.b)), 0.0)) * uCon;',
    '  vec3 K = vec3(0.5, 1.0, 0.5); float eL = dot(e, K), nz = 0.25 * dot(b + d + f + h, K) - eL, hiL = max(dot(mx, K), eL), loL = min(dot(mn, K), eL); lobe *= 1.0 - 0.75 * clamp(abs(nz) / max(hiL - loL, 0.02), 0.0, 1.0);\n  vec3 c = (lobe * (b + d + f + h) + e) / (4.0 * lobe + 1.0); c += (hh(gl_FragCoord.xy + fract(t) * 61.0) - 0.5) * 0.012; gl_FragColor = vec4(c, 1.0); }'].join('\n'), { tDiffuse: { value: null }, uIn: { value: new THREE.Vector2() }, uCon: { value: 0.8 }, t: { value: 0 } });
    function screen() { return Math.min(window.devicePixelRatio || 1, 1.5); }
    function least() { var v = OASIS.settings.get('renderScale'); return v != null && v !== 'auto' ? 0 : 0.6 * Math.min(screen(), 1); }
    var pr0 = ren.setPixelRatio, cp0 = comp.setPixelRatio;
    ren.setPixelRatio = function (v) { pr0.call(ren, Math.max(v, screen())); };
    // a few sizes only, and a size that proved too heavy is not tried again for a while: each change costs a small hitch
    var STEPS = [0.67, 0.75, 0.84, 1, 1.25, 1.5, 2], cur = 9, top = 9, until = 0, later = false;
    comp.setPixelRatio = function (v) {
      var lo = least(), now = performance.now(), z = Math.max(v, lo); later = false; if (!lo) { cur = 9; return cp0.call(comp, v); }
      z = STEPS.reduce(function (m, q) { return q <= v + 0.001 && q > m ? q : m; }, lo);
      if (z < cur && cur < 9) { top = z; until = now + 90000; } else if (now < until && z > top) { z = top; later = true; }
      cur = z; cp0.call(comp, z);
    };
    comp.addPass({ enabled: true, needsSwap: false, clear: false, renderToScreen: false, material: qS.material, fsQuad: qE, setSize: function () {}, render: function (r, wb, rb) {
      var cv = r.domElement, W = cv.width, H = cv.height, big = W > rb.width + 2, src = rb, u = qS.material.uniforms;
      if (big) { if (full.width !== W || full.height !== H) full.setSize(W, H); qE.material.uniforms.tDiffuse.value = rb.texture; qE.material.uniforms.uIn.value.set(Math.floor(rb.width), Math.floor(rb.height)); r.setRenderTarget(full); qE.render(r); src = full; }
      u.tDiffuse.value = src.texture; u.uIn.value.set(src.width, src.height); u.uCon.value = big ? 0.9 : 0.2; u.t.value = performance.now() % 1e4 / 1e3; r.setRenderTarget(null); qS.render(r);
    } });
    // the parts that asked the screen for its size now have to ask the picture
    var fx = look.passes.fxaa; function px() { fx.uniforms.uRes.value.set(comp.renderTarget1.width, comp.renderTarget1.height); }
    fx.setSize = function (w, h) { fx.uniforms.uRes.value.set(w, h); }; stage.onResize(px);
    var ft = K.fxTick; if (ft) K.fxTick = function (dt, cam) { if (later && performance.now() > until) stage.setMaxDpr(look.q.dpr); return ft(dt, cam, comp.renderTarget1.height); };
    // 'Auto' keeps shading, glow and shadows at the level chosen for this graphics chip
    function hold() { if (look.preset === 'auto') look.preset = 'auto (held)'; } hold(); OASIS.on('gfx', hold);
    stage.setMaxDpr(look.q.dpr); px();
  };
  SE.quicken = function (stage, land) { litDust(stage.scene); SE.quietGL(stage.renderer.getContext()); SE.ownGeo(stage.scene); SE.quickOrder(stage, land); SE.sharp(stage); };
})();
