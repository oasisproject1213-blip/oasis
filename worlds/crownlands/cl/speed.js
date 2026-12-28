/* CROWNLANDS · quicker drawing. Nothing that can be seen is left out or made plainer.
     CL.quicken(stage)          once, when everything has been built
     CL.shade                   the box the sun's shadow map covers;  CL.shade.test(x, y, z, r)
     CL.twin(mesh)              a copy of an instanced mesh that only throws shadows, so the picture and the shadow
                                map can each be sent just the things they can see */
(function () {
  'use strict';
  var CL = window.CL, V3 = THREE.Vector3;
  /* a light that does not reach a point (out of range, switched off, or behind the surface) adds nothing there: skip its
     share of the work, and the look-up of its shadow */
  (function () {
    var C = THREE.ShaderChunk, k = 'lights_fragment_begin', s = C[k], on = 'directLight.visible = directLight.color != vec3( 0.0 ) && dot( geometry.normal, directLight.direction ) > 0.0;';
    s = s.replace('getPointDirectLightIrradiance( pointLight, geometry, directLight );', '$&\n' + on).replace('getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );', '$&\n' + on);
    C[k] = s.split('RE_Direct( directLight, geometry, material, reflectedLight );').join('if ( directLight.visible ) { RE_Direct( directLight, geometry, material, reflectedLight ); }');
  })();
  /* the card remembers one set of buffers for each geometry object; every instanced set gets an object of its own over
     the very same data, so it is not taught the set anew at each draw */
  CL.ownGeo = function (scene) {
    var seen = new Set(); scene.traverse(function (o) { if (!o.isInstancedMesh) return; if (seen.has(o.geometry)) o.geometry = CL.ownGeo.of(o.geometry); else seen.add(o.geometry); });
  };
  CL.ownGeo.of = function (g) {
    var h = new THREE.BufferGeometry(); for (var k in g.attributes) h.attributes[k] = g.attributes[k];
    h.index = g.index; h.groups = g.groups; h.drawRange = g.drawRange; h.morphAttributes = g.morphAttributes; h.morphTargetsRelative = g.morphTargetsRelative; h.boundingSphere = g.boundingSphere; h.boundingBox = g.boundingBox; h.userData = g.userData; h.name = g.name; return h;
  };
  /* three.js describes the buffers of every instanced set to the graphics card again on each draw, although the card
     remembers them (a "vertex array"): thousands of calls in each frame that change nothing. Here a call that repeats
     what is already set is left out; the picture cannot change. The joints of a figure are written into their texture
     in place instead of making the texture anew. */
  CL.quietGL = function (gl) {
    if (gl.clQuiet || typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) return; gl.clQuiet = true;
    var P = WebGL2RenderingContext.prototype, AB = gl.ARRAY_BUFFER, EB = gl.ELEMENT_ARRAY_BUFFER, T2 = gl.TEXTURE_2D, vao = null, want, real, unit = -1, units = [];
    var known = new WeakMap(), texs = new WeakMap(), count = CL.quietGL.n = { sent: 0, kept: 0 };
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
  /* ---------------------------------------------------------------- shadows: their own list of things */
  var twins = [];
  CL.shade = (function () {
    var cx = 0, cy = 0, cz = 0, R = 60, X = new V3(1, 0, 0), Y = new V3(0, 0, 1), d = new V3(), up = new V3(0, 1, 0);
    return {
      n: 0, set: function (at, dir, r) { cx = at.x; cy = at.y; cz = at.z; R = r + 1; X.crossVectors(up, dir).normalize(); Y.crossVectors(dir, X).normalize(); this.n++; },
      test: function (x, y, z, r) { x -= cx; y -= cy; z -= cz; r += R; return Math.abs(x * X.x + y * X.y + z * X.z) < r && Math.abs(x * Y.x + y * Y.y + z * Y.z) < r; }
    };
  })();
  CL.twin = function (m, cap) {
    var t = new THREE.InstancedMesh(CL.ownGeo.of(m.geometry), m.material, cap || m.instanceMatrix.count); t.instanceColor = m.instanceColor; t.instanceMatrix.setUsage(THREE.DynamicDrawUsage); t.count = 0; t.visible = false; t.castShadow = true; t.frustumCulled = false; t.matrixAutoUpdate = false;
    t.userData.noCull = true; t.userData.lod = false; t.name = 'shade-' + m.name; t.customDepthMaterial = m.customDepthMaterial; m.castShadow = false; m.parent.add(t); twins.push(t); return t;
  };
  function shadeOnly(renderer) { var sm = renderer.shadowMap, f = sm.render; sm.render = function () { var i; for (i = 0; i < twins.length; i++) twins[i].visible = twins[i].count > 0; try { f.apply(sm, arguments); } finally { for (i = 0; i < twins.length; i++) twins[i].visible = false; } }; }
  /* ---------------------------------------------------------------- buildings in less than half the memory: corners that
     are the same are kept once, and directions, paint and the like are written in fewer bits than the eye can tell */
  var f1 = new Float32Array(1), u1 = new Uint32Array(f1.buffer);
  function half(v) { f1[0] = v; var x = u1[0], s = x >>> 16 & 0x8000, e = (x >>> 23 & 255) - 112, m = x & 0x7fffff; if (e >= 31) return s | 0x7bff; if (e <= 0) { if (e < -10) return s; m = (m | 0x800000) >> 1 - e; return s | m + 0x1000 >> 13; } return (s | e << 10 | m >> 13) + (m >> 12 & 1); }
  CL.half = half;
  CL.pack = function (g) {
    var A = g.attributes, P = A.position, N = A.normal, U = A.aU, S = A.aS, T = A.aT; if (g.index || !S || !T || !U || !(S.array instanceof Float32Array) || P.isInterleavedBufferAttribute) return 0;
    var n = P.count, pf = P.array, nf = N.array, uf = U.array, sf = S.array, tf = T.array, p = new Uint32Array(pf.buffer, pf.byteOffset, n * 3), u = new Uint32Array(uf.buffer, uf.byteOffset, n * 2), size = 16; while (size < n * 1.6) size *= 2;
    var slot = new Int32Array(size).fill(-1), ix = new Uint32Array(n), at = new Uint32Array(n), c = 0, i, k, nq = new Int8Array(n * 4), mask = size - 1; for (i = 0; i < n; i++) for (k = 0; k < 3; k++) nq[i * 4 + k] = Math.round(nf[i * 3 + k] * 127); var nw = new Int32Array(nq.buffer);
    for (i = 0; i < n; i++) {
      var h = Math.imul(p[i * 3], 73856093) ^ Math.imul(p[i * 3 + 1], 19349663) ^ Math.imul(p[i * 3 + 2], 83492791) ^ Math.imul(nw[i], 50331653) ^ Math.imul(u[i * 2], 12582917) ^ Math.imul(u[i * 2 + 1], 25165843); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h = (h ^ h >>> 13) & mask;
      for (;;) {
        var q = slot[h]; if (q < 0) { slot[h] = c; at[c] = i; ix[i] = c++; break; } var j = at[q];
        if (nw[j] === nw[i] && p[j * 3] === p[i * 3] && p[j * 3 + 1] === p[i * 3 + 1] && p[j * 3 + 2] === p[i * 3 + 2] && u[j * 2] === u[i * 2] && u[j * 2 + 1] === u[i * 2 + 1] && sf[j * 4] === sf[i * 4] && sf[j * 4 + 1] === sf[i * 4 + 1] && sf[j * 4 + 2] === sf[i * 4 + 2] && sf[j * 4 + 3] === sf[i * 4 + 3] && tf[j * 3] === tf[i * 3] && tf[j * 3 + 1] === tf[i * 3 + 1] && tf[j * 3 + 2] === tf[i * 3 + 2]) { ix[i] = q; break; }
        h = h + 1 & mask;
      }
    }
    var p2 = new Float32Array(c * 3), n2 = new Int32Array(c), u2 = new Float32Array(c * 2), s2 = new Uint16Array(c * 4), t2 = new Uint16Array(c * 4), last = [NaN, 0], ls = [NaN, NaN, NaN], hs = [0, 0, 0];
    for (i = 0; i < c; i++) {
      j = at[i]; p2[i * 3] = pf[j * 3]; p2[i * 3 + 1] = pf[j * 3 + 1]; p2[i * 3 + 2] = pf[j * 3 + 2]; n2[i] = nw[j]; u2[i * 2] = uf[j * 2]; u2[i * 2 + 1] = uf[j * 2 + 1]; for (k = 0; k < 4; k++) s2[i * 4 + k] = half(sf[j * 4 + k]);
      if (tf[j * 3] !== ls[0] || tf[j * 3 + 1] !== ls[1] || tf[j * 3 + 2] !== ls[2]) for (k = 0; k < 3; k++) hs[k] = half(ls[k] = tf[j * 3 + k]); t2[i * 4] = hs[0]; t2[i * 4 + 1] = hs[1]; t2[i * 4 + 2] = hs[2];
    }
    if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingBox) g.computeBoundingBox();
    function hf(a, k) { var b = new THREE.BufferAttribute(a, k); b.isFloat16BufferAttribute = true; return b; }
    g.setAttribute('position', new THREE.BufferAttribute(p2, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(n2.buffer), 4, true)); g.setAttribute('aU', new THREE.BufferAttribute(u2, 2)); g.setAttribute('aS', hf(s2, 4)); g.setAttribute('aT', hf(t2, 4));
    g.setIndex(new THREE.BufferAttribute(c < 65536 ? new Uint16Array(ix) : ix, 1)); return n - c;
  };
  function packAll(scene) {
    var seen = new Set(), same = new Map(), t = performance.now(), a = 0, b = 0;
    scene.traverse(function (o) {
      var g = o.geometry; if (!g || seen.has(g) || !g.attributes || !g.attributes.aS) return; seen.add(g); var P = g.attributes.position, q = same.get(P);
      if (q) { for (var k in q.attributes) g.setAttribute(k, q.attributes[k]); g.setIndex(q.index); g.boundingSphere = q.boundingSphere; g.boundingBox = q.boundingBox; return; }
      same.set(P, g); a += P.count; b += CL.pack(g);
    });
    CL.quicken.pack = { corners: a, spared: b, ms: Math.round(performance.now() - t) };
  }
  /* near things first, then the ground, then the sky: what is hidden is never worked out */
  function order(scene) { scene.traverse(function (o) { if (o.name === 'ground') o.renderOrder = 500; else if (o.name === 'sky') o.renderOrder = 900; }); }
  /* On a slow computer the scene is drawn a little smaller than the screen, never below six tenths, then rebuilt at the
     screen's full size along the edges it contains, and sharpened. (The kit alone would go down to 41% and let the browser
     blur it up, and would drop the soft shading and glow.) Edge rebuilding and sharpening follow AMD FidelityFX Super
     Resolution 1.0 (EASU and RCAS), Copyright (c) 2021 Advanced Micro Devices, Inc., MIT licence, as in OASIS CITY. */
  CL.sharp = function (stage) {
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
  CL.quicken = function (stage) { packAll(stage.scene); CL.quietGL(stage.renderer.getContext()); CL.ownGeo(stage.scene); order(stage.scene); shadeOnly(stage.renderer); if (stage.look) CL.sharp(stage); };
})();
