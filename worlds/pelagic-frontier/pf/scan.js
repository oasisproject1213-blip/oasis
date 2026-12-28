/* =====================================================================================
   PELAGIC FRONTIER · scanned surfaces. Sand, rock, cliffs, planks, coral stone, rusted steel ... from photo scans, plus ripple marks,
   painted boards, sail cloth and coral skin baked for this world (scan-data-1.js, scan-data-2.js).
   Two texture arrays, one layer per surface: tLA = colour + roughness, tLB = normal.xy, packed into the GPU's own block
   formats (BC3 + BC5) by small background workers while the world is being built.
   A scan is used as a ratio to its own average colour, so everything keeps the colour the builders gave it.
   PF.Scan.GLSL  the sampling functions (pfTex)     PF.Scan.start(renderer)  begins loading     PF.Scan.L.<name>  layer
   ===================================================================================== */
(function () {
  'use strict';
  var PF = window.PF = window.PF || {}, D = window.PF_SCAN, SIZE = 1024, N = D.names.length, api = PF.Scan = { L: {}, ready: false };
  D.names.forEach(function (n, i) { api.L[n] = i; });
  var U = api.uniforms = {
    tLA: { value: null }, tLB: { value: null },
    uLM: { value: D.m.map(function (q) { return new THREE.Vector4(q[0], q[1], q[2], q[3]); }) },
    uLR: { value: D.m.map(function (q) { return q[4]; }) }
  };
  function flat(px) {
    var a = new Uint8Array(4 * N); for (var i = 0; i < N; i++) a.set(px, i * 4);
    var t = new THREE.DataTexture2DArray(a, 1, 1, N); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.needsUpdate = true; return t;
  }
  U.tLA.value = flat([128, 128, 128, 200]); U.tLB.value = flat([128, 128, 0, 255]);
  api.apply = function (sh) { for (var k in U) sh.uniforms[k] = U[k]; };

  api.GLSL = [
    'precision highp sampler2DArray; uniform sampler2DArray tLA, tLB; uniform vec4 uLM[' + N + ']; uniform float uLR[' + N + '];',
    // uv in metres, dx and dy its change per screen pixel. col = colour ratio (average 1), n = slope along u and v, ro = roughness ratio
    'void pfTex(int k, vec2 uv, vec2 dx, vec2 dy, out vec3 col, out vec2 n, out float ro){ vec4 m = uLM[k]; vec3 q = vec3(uv*m.w, float(k)); dx *= m.w; dy *= m.w;',
    '  vec4 a = textureGrad(tLA, q, dx, dy); vec2 b = textureGrad(tLB, q, dx, dy).xy*2.0 - 1.0;',
    '  col = min(pow(a.rgb, vec3(2.2))/m.rgb, vec3(3.5)); n = b/max(0.35, sqrt(max(0.0, 1.0 - dot(b, b)))); ro = a.a/uLR[k]; }',
    'float pfTone(int k, vec2 uv, float lod){ return pow(textureLod(tLA, vec3(uv, float(k)), lod).g, 2.2)/uLM[k].g; }'
  ].join('\n');

  /* ---------------------------------------------------------------- the packer (runs in a worker; no closures) */
  function packer() {
    // one 4x4 block of a single channel (BC4): 8 bytes
    function bc4(src, off, w, x, y, ch, out, o) {
      var mn = 255, mx = 0, i, j, v, b = bc4.b || (bc4.b = new Uint8Array(16));
      for (j = 0; j < 4; j++) for (i = 0; i < 4; i++) { v = src[off + (((y + j) % w) * w + (x + i) % w) * 4 + ch]; b[j * 4 + i] = v; if (v < mn) mn = v; if (v > mx) mx = v; }
      out[o] = mx; out[o + 1] = mn; var r = mx - mn, lo = 0, hi = 0;
      if (r > 0) for (i = 0; i < 16; i++) { var q = ((b[i] - mn) * 7 / r + 0.5) | 0, c = q === 7 ? 0 : q === 0 ? 1 : 8 - q; if (i < 8) lo |= c << (i * 3); else hi |= c << ((i - 8) * 3); }
      out[o + 2] = lo; out[o + 3] = lo >> 8; out[o + 4] = lo >> 16; out[o + 5] = hi; out[o + 6] = hi >> 8; out[o + 7] = hi >> 16;
    }
    // one 4x4 block of colour (BC1): 8 bytes, end points on the block's main axis
    var P = new Float32Array(48);
    function bc1(src, off, w, x, y, out, o) {
      var i, j, k, mr = 0, mg = 0, mb = 0;
      for (j = 0, k = 0; j < 4; j++) for (i = 0; i < 4; i++, k += 3) { var s = off + (((y + j) % w) * w + (x + i) % w) * 4; mr += P[k] = src[s]; mg += P[k + 1] = src[s + 1]; mb += P[k + 2] = src[s + 2]; }
      mr /= 16; mg /= 16; mb /= 16;
      var rr = 0, rg = 0, rb = 0, gg = 0, gb = 0, bb = 0;
      for (k = 0; k < 48; k += 3) { var r = P[k] - mr, g = P[k + 1] - mg, b = P[k + 2] - mb; rr += r * r; rg += r * g; rb += r * b; gg += g * g; gb += g * b; bb += b * b; }
      var ax = rr + rg + rb + 0.01, ay = rg + gg + gb + 0.01, az = rb + gb + bb + 0.01;
      for (i = 0; i < 3; i++) { var nx = rr * ax + rg * ay + rb * az, ny = rg * ax + gg * ay + gb * az, nz = rb * ax + gb * ay + bb * az, l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-6) break; ax = nx / l; ay = ny / l; az = nz / l; }
      l = Math.sqrt(ax * ax + ay * ay + az * az) || 1; ax /= l; ay /= l; az /= l;
      var t0 = 1e9, t1 = -1e9; for (k = 0; k < 48; k += 3) { var t = (P[k] - mr) * ax + (P[k + 1] - mg) * ay + (P[k + 2] - mb) * az; if (t < t0) t0 = t; if (t > t1) t1 = t; }
      var inset = (t1 - t0) / 32; t0 += inset; t1 -= inset;
      function q(t) { var r = mr + ax * t, g = mg + ay * t, b = mb + az * t; r = r < 0 ? 0 : r > 255 ? 255 : r; g = g < 0 ? 0 : g > 255 ? 255 : g; b = b < 0 ? 0 : b > 255 ? 255 : b; return ((r * 31 / 255 + 0.5) | 0) << 11 | ((g * 63 / 255 + 0.5) | 0) << 5 | ((b * 31 / 255 + 0.5) | 0); }
      var c0 = q(t1), c1 = q(t0), bits = 0;
      if (c0 < c1) { var sw = c0; c0 = c1; c1 = sw; }
      if (c0 !== c1) {
        var r0 = (c0 >> 11) * 255 / 31, g0 = (c0 >> 5 & 63) * 255 / 63, b0 = (c0 & 31) * 255 / 31, dr = (c1 >> 11) * 255 / 31 - r0, dg = (c1 >> 5 & 63) * 255 / 63 - g0, db = (c1 & 31) * 255 / 31 - b0, dd = 3 / (dr * dr + dg * dg + db * db);
        for (i = 0, k = 0; i < 16; i++, k += 3) { t = ((P[k] - r0) * dr + (P[k + 1] - g0) * dg + (P[k + 2] - b0) * db) * dd; var z = t < 0.5 ? 0 : t < 1.5 ? 2 : t < 2.5 ? 3 : 1; bits |= z << (i * 2); }
      }
      out[o] = c0; out[o + 1] = c0 >> 8; out[o + 2] = c1; out[o + 3] = c1 >> 8; out[o + 4] = bits; out[o + 5] = bits >> 8; out[o + 6] = bits >> 16; out[o + 7] = bits >> 24;
    }
    function half(s, w) {
      var h = w >> 1, d = new Uint8Array(h * h * 4);
      for (var y = 0, o = 0; y < h; y++) for (var x = 0; x < h; x++, o += 4) { var a = (y * 2 * w + x * 2) * 4, b = a + w * 4; for (var c = 0; c < 4; c++) d[o + c] = (s[a + c] + s[a + 4 + c] + s[b + c] + s[b + 4 + c] + 2) >> 2; }
      return d;
    }
    // colour picture + (normal.x, normal.y, roughness) picture -> every mip level of both layers
    return function (A, B, w, block) {
      var a = new Uint8Array(w * w * 4), b = new Uint8Array(w * w * 4), i, x, y, o, res = { a: [], b: [] };
      for (i = 0; i < a.length; i += 4) { a[i] = A[i]; a[i + 1] = A[i + 1]; a[i + 2] = A[i + 2]; a[i + 3] = B[i + 2]; b[i] = B[i]; b[i + 1] = B[i + 1]; b[i + 3] = 255; }
      for (;;) {
        if (block) {
          var bw = Math.max(1, w + 3 >> 2), oa = new Uint8Array(bw * bw * 16), ob = new Uint8Array(bw * bw * 16);
          for (y = 0, o = 0; y < bw; y++) for (x = 0; x < bw; x++, o += 16) { bc4(a, 0, w, x * 4, y * 4, 3, oa, o); bc1(a, 0, w, x * 4, y * 4, oa, o + 8); bc4(b, 0, w, x * 4, y * 4, 0, ob, o); bc4(b, 0, w, x * 4, y * 4, 1, ob, o + 8); }
          res.a.push(oa); res.b.push(ob);
        } else { res.a.push(a); res.b.push(b); }
        if (w === 1) return res;
        a = half(a, w); b = half(b, w); w >>= 1;
      }
    };
  }
  function workerMain(packer) {
    var pack = packer();
    function px(b64, w) {
      var s = atob(b64), n = s.length, u = new Uint8Array(n); for (var i = 0; i < n; i++) u[i] = s.charCodeAt(i);
      return createImageBitmap(new Blob([u], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then(function (im) {
        var c = new OffscreenCanvas(w, w), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, w); im.close(); return g.getImageData(0, 0, w, w).data;
      });
    }
    self.onmessage = function (e) {
      var m = e.data; Promise.all([px(m.a, m.w), px(m.b, m.w)]).then(function (p) {
        var r = pack(p[0], p[1], m.w, m.block); r.i = m.i; self.postMessage(r, r.a.concat(r.b).map(function (q) { return q.buffer; }));
      }).catch(function (err) { self.postMessage({ i: m.i, err: String(err) }); });
    };
  }
  /* the same work on the page itself, where workers are not allowed */
  function onPage(m) {
    function px(b64) { return new Promise(function (ok, no) { var im = new Image(); im.onload = function () { var c = document.createElement('canvas'); c.width = c.height = m.w; var g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, m.w, m.w); ok(g.getImageData(0, 0, m.w, m.w).data); }; im.onerror = no; im.src = 'data:image/webp;base64,' + b64; }); }
    onPage.pack = onPage.pack || packer();
    return Promise.all([px(m.a), px(m.b)]).then(function (p) { var r = onPage.pack(p[0], p[1], m.w, m.block); r.i = m.i; return r; });
  }

  /* ---------------------------------------------------------------- hand over to the GPU */
  api.start = function (renderer) {
    if (api.promise) return api.promise;
    var gl = renderer.getContext(), s3 = gl.getExtension('WEBGL_compressed_texture_s3tc'), rg = gl.getExtension('EXT_texture_compression_rgtc'), an = gl.getExtension('EXT_texture_filter_anisotropic');
    var block = !!(s3 && rg), w = block ? SIZE : SIZE / 2, levels = Math.log2(w) + 1, T = gl.TEXTURE_2D_ARRAY, t0 = performance.now();
    var fA = block ? s3.COMPRESSED_RGBA_S3TC_DXT5_EXT : gl.RGBA8, fB = block ? rg.COMPRESSED_RED_GREEN_RGTC2_EXT : gl.RGBA8;
    function make(f) {
      var t = gl.createTexture(); gl.bindTexture(T, t); gl.texStorage3D(T, levels, f, w, w, N);
      gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.REPEAT); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (an) gl.texParameterf(T, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      return t;
    }
    // three.js caches which texture is bound and how pixels are unpacked: put its own view back afterwards
    function clean() { gl.bindTexture(T, null); renderer.resetState(); }
    var tA = make(fA), tB = make(fB), left = N; clean();
    function put(r) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      [[tA, fA, r.a], [tB, fB, r.b]].forEach(function (q) {
        gl.bindTexture(T, q[0]);
        q[2].forEach(function (d, l) { var s = Math.max(1, w >> l); if (block) gl.compressedTexSubImage3D(T, l, 0, 0, r.i, s, s, 1, q[1], d); else gl.texSubImage3D(T, l, 0, 0, r.i, s, s, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); });
      });
      clean();
    }
    function adopt(u, tex) { var t = new THREE.DataTexture2DArray(null, w, w, N), p = renderer.properties.get(t); p.__webglTexture = tex; p.__webglInit = true; p.__version = t.version; var old = u.value; u.value = t; if (old) old.dispose(); }
    api.promise = new Promise(function (done) {
      var next = 0, workers = [];
      function job() { if (next >= N) return null; var i = next++, m = { i: i, a: D.a[i], b: D.b[i], w: w, block: block }; D.a[i] = D.b[i] = null; return m; }
      function got(r) {
        if (r.err) console.warn('scanned surface ' + D.names[r.i] + ': ' + r.err); else put(r);
        if (--left > 0) return;
        workers.forEach(function (k) { k.terminate(); });
        adopt(U.tLA, tA); adopt(U.tLB, tB); api.ready = true; api.ms = Math.round(performance.now() - t0); api.block = block; api.bytes = Math.round(N * w * w * 4 / 3 * (block ? 2 : 8)); done();
      }
      function page() { var m = job(); if (m) onPage(m).then(got, function (e) { got({ i: m.i, err: String(e) }); }).then(function () { setTimeout(page, 0); }); }
      try {
        if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') throw 0;
        var url = URL.createObjectURL(new Blob(['(' + workerMain + ')(' + packer + ')'], { type: 'text/javascript' })), count = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2));
        for (var k = 0; k < count; k++) (function () {
          var wk = new Worker(url), cur = null; workers.push(wk);
          function feed() { cur = job(); if (cur) wk.postMessage(cur); }
          wk.onmessage = function (e) { cur = null; got(e.data); feed(); };
          // a worker that cannot run gives its job back to the page
          wk.onerror = function (e) { if (e.preventDefault) e.preventDefault(); wk.terminate(); var m = cur; cur = null; if (m) onPage(m).then(got, function (x) { got({ i: m.i, err: String(x) }); }).then(page); };
          feed();
        })();
      } catch (e) { page(); }
    });
    return api.promise;
  };

  /* the same for a list of model pictures: {a: colour, b: normal.xy + roughness or cut-out}; colours come out linear */
  PF.packLayers = function (renderer, list, size) {
    var gl = renderer.getContext(), s3 = gl.getExtension('WEBGL_compressed_texture_s3tc_srgb'), rg = gl.getExtension('EXT_texture_compression_rgtc'), an = gl.getExtension('EXT_texture_filter_anisotropic');
    var block = !!(s3 && rg), n = list.length, w = block ? size : size / 2, levels = Math.log2(w) + 1, T = gl.TEXTURE_2D_ARRAY, t0 = performance.now(), out = {};
    var fA = block ? s3.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT : gl.SRGB8_ALPHA8, fB = block ? rg.COMPRESSED_RED_GREEN_RGTC2_EXT : gl.RGBA8;
    function make(f, m) {
      var t = gl.createTexture(); renderer.state.bindTexture(T, t); gl.texStorage3D(T, levels, f, w, w, n);
      gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.REPEAT); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (an) gl.texParameterf(T, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); renderer.state.unbindTexture();
      var tex = new THREE.DataTexture2DArray(null, w, w, n), p = renderer.properties.get(tex); p.__webglTexture = t; p.__webglInit = true; p.__version = tex.version; out[m] = tex; return t;
    }
    var tA = make(fA, 'a'), tB = make(fB, 'b'), left = n;
    function put(r) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      [[tA, fA, r.a], [tB, fB, r.b]].forEach(function (q) { renderer.state.bindTexture(T, q[0]); q[2].forEach(function (d, l) { var s = Math.max(1, w >> l); if (block) gl.compressedTexSubImage3D(T, l, 0, 0, r.i, s, s, 1, q[1], d); else gl.texSubImage3D(T, l, 0, 0, r.i, s, s, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); }); });
      renderer.state.unbindTexture();
    }
    out.ready = new Promise(function (done) {
      var next = 0, workers = [];
      function job() { if (next >= n) return null; var i = next++, m = { i: i, a: list[i].a, b: list[i].b, w: w, block: block }; list[i].a = list[i].b = null; return m; }
      function got(r) { if (r.err) console.warn('surface ' + r.i + ': ' + r.err); else put(r); if (--left > 0) return; workers.forEach(function (k) { k.terminate(); }); out.ms = Math.round(performance.now() - t0); out.block = block; done(); }
      function page() { var m = job(); if (m) onPage(m).then(got, function (e) { got({ i: m.i, err: String(e) }); }).then(function () { setTimeout(page, 0); }); }
      try {
        if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') throw 0;
        var url = URL.createObjectURL(new Blob(['(' + workerMain + ')(' + packer + ')'], { type: 'text/javascript' })), count = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2));
        for (var k = 0; k < count; k++) (function () {
          var wk = new Worker(url), cur = null; workers.push(wk);
          function feed() { cur = job(); if (cur) wk.postMessage(cur); }
          wk.onmessage = function (e) { cur = null; got(e.data); feed(); };
          wk.onerror = function (e) { if (e.preventDefault) e.preventDefault(); wk.terminate(); var m = cur; cur = null; if (m) onPage(m).then(got, function (x) { got({ i: m.i, err: String(x) }); }).then(page); };   // a worker that cannot run gives its job back to the page
          feed();
        })();
      } catch (e) { page(); }
    });
    return out;
  };
})();
