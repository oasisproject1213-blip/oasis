/* =====================================================================================
   OASIS CITY · materials: scanned surfaces (asphalt, paving, brick, concrete, metal) for the shaders in surfaces.js.
   Two texture arrays, one layer per surface: tMA = colour, tMB = normal.xy + roughness.
   A scan is used as a ratio to its own average, so every wall keeps the colour surfaces.js gives it.
   Loads after core.js, before surfaces.js. Without assets/surfaces-pack.js the city looks as it did before.
   EXPAND: add a layer to the pack, then call ocMat(<layer>, ...) in surfaces.js.
   ===================================================================================== */
(function () {
  'use strict';
  var C = window.OC, P = window.OC_SURF, N, U = C.U, low = false;
  try { low = JSON.parse(localStorage.getItem('nd_gfx') || '{}').q === 'low'; } catch (e) {}
  if (low) P = window.OC_SURF = null;   // low graphics keeps the plain, faster surfaces
  N = P ? P.names.length : 1;
  C.MAT = {}; if (P) P.names.forEach(function (n, i) { C.MAT[n] = i; });
  function tex(data, s, n) {
    var t = new THREE.DataTexture2DArray(data, s, s, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
  }
  function flat(n, r, g, b) { var d = new Uint8Array(n * 4); for (var i = 0; i < n; i++) d.set([r, g, b, 255], i * 4); return d; }
  var m = []; for (var i = 0; i < N; i++) m.push(P ? new THREE.Vector4(P.m[i][0], P.m[i][1], P.m[i][2], P.m[i][3]) : new THREE.Vector4(1, 1, 1, 1));
  U.tMA = { value: tex(flat(N, 128, 128, 128), 1, N) }; U.tMB = { value: tex(flat(N, 128, 128, 220), 1, N) }; U.uMM = { value: m }; U.uMatOn = { value: 0 };

  C.GLSL += '\n' + [
    'precision highp sampler2DArray; uniform sampler2DArray tMA, tMB; uniform vec4 uMM[' + N + ']; uniform float uMatOn;',
    // uv in metres; dx, dy its screen derivatives. col: colour ratio (average 1), nr: normal.xy and roughness
    'void ocMat(int k, vec2 uv, vec2 dx, vec2 dy, out vec3 col, out vec3 nr){ float s = uMM[k].w; vec3 q = vec3(uv * s, float(k)); vec3 a = textureGrad(tMA, q, dx * s, dy * s).rgb; col = min(a * a / uMM[k].rgb, vec3(4.0)); vec3 b = textureGrad(tMB, q, dx * s, dy * s).rgb; nr = vec3(b.xy * 2.0 - 1.0, b.z); }'
  ].join('\n');
  if (!P) return;

  /* the browser decodes the pictures in the background; when all are in, the city switches over in one frame */
  var S = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S; var g = cv.getContext('2d', { willReadFrequently: true });
  var A = new Uint8Array(S * S * 4 * N), B = new Uint8Array(S * S * 4 * N);
  function load(src, i, out) { return C.image(src[i]).then(function (im) { g.drawImage(im, 0, 0, S, S); out.set(g.getImageData(0, 0, S, S).data, i * S * S * 4); src[i] = null; }); }
  Promise.all([].concat(P.a.map(function (x, k) { return load(P.a, k, A); }), P.b.map(function (x, k) { return load(P.b, k, B); }))).then(function () {
    return C.stack(A, S, S, N, true, 8, function (d) { return tex(d, S, N); });
  }).then(function (packed) {
    var a = U.tMA.value, b = U.tMB.value; A = null; U.tMA.value = packed; U.tMB.value = tex(B, S, N); B = null; a.dispose(); b.dispose(); U.uMatOn.value = 1; C.matReady = Math.round(performance.now());
  }, function () { console.warn('OASIS CITY: a surface picture did not load, keeping the plain surfaces'); });
})();
