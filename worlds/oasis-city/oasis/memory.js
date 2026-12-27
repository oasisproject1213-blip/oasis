/* =====================================================================================
   OASIS CITY · memory: picture stacks are stored on the graphics card in its own compressed form (BC1, an eighth of the
   size, with every mipmap), packed by a background worker; and a drawn sign or a loaded picture is not kept a second time
   in the computer's memory once the card has it. Loaded after core.js.
   ===================================================================================== */
(function () {
  'use strict';
  var C = window.OC, jobs = 0;
  function packer() {
    // one 4x4 block: the two end colours are the corners of the block's colour box, turned to follow how red and blue go with green
    function level(s, w, h, out, at) {
      var bw = Math.max(1, w >> 2), bh = Math.max(1, h >> 2), R = new Float32Array(16), G = new Float32Array(16), B = new Float32Array(16);
      for (var by = 0; by < bh; by++) for (var bx = 0; bx < bw; bx++) {
        var r0 = 255, g0 = 255, b0 = 255, r1 = 0, g1 = 0, b1 = 0, mr = 0, mg = 0, mb = 0, i, x, y, p;
        for (i = 0; i < 16; i++) { x = Math.min(w - 1, bx * 4 + (i & 3)); y = Math.min(h - 1, by * 4 + (i >> 2)); p = (y * w + x) * 4; var r = R[i] = s[p], g = G[i] = s[p + 1], b = B[i] = s[p + 2]; mr += r; mg += g; mb += b; if (r < r0) r0 = r; if (r > r1) r1 = r; if (g < g0) g0 = g; if (g > g1) g1 = g; if (b < b0) b0 = b; if (b > b1) b1 = b; }
        mr /= 16; mg /= 16; mb /= 16; var cr = 0, cb = 0; for (i = 0; i < 16; i++) { cr += (R[i] - mr) * (G[i] - mg); cb += (B[i] - mb) * (G[i] - mg); }
        var ir = (r1 - r0) / 16, ig = (g1 - g0) / 16, ib = (b1 - b0) / 16; r0 += ir; r1 -= ir; g0 += ig; g1 -= ig; b0 += ib; b1 -= ib; var t;
        if (cr < 0) { t = r0; r0 = r1; r1 = t; } if (cb < 0) { t = b0; b0 = b1; b1 = t; }
        var hi = Math.round(r1 / 255 * 31) << 11 | Math.round(g1 / 255 * 63) << 5 | Math.round(b1 / 255 * 31), lo = Math.round(r0 / 255 * 31) << 11 | Math.round(g0 / 255 * 63) << 5 | Math.round(b0 / 255 * 31), bits = 0;
        if (hi < lo) { t = hi; hi = lo; lo = t; }
        if (hi !== lo) {
          var ar = (hi >> 11) * 255 / 31, ag = (hi >> 5 & 63) * 255 / 63, ab = (hi & 31) * 255 / 31, dr = (lo >> 11) * 255 / 31 - ar, dg = (lo >> 5 & 63) * 255 / 63 - ag, db = (lo & 31) * 255 / 31 - ab, L = 3 / (dr * dr + dg * dg + db * db);
          for (i = 15; i >= 0; i--) { var q = ((R[i] - ar) * dr + (G[i] - ag) * dg + (B[i] - ab) * db) * L + 0.5 | 0; bits = bits << 2 | (q <= 0 ? 0 : q >= 3 ? 1 : q + 1); }
        }
        out[at] = hi & 255; out[at + 1] = hi >> 8; out[at + 2] = lo & 255; out[at + 3] = lo >> 8; out[at + 4] = bits & 255; out[at + 5] = bits >> 8 & 255; out[at + 6] = bits >> 16 & 255; out[at + 7] = bits >>> 24; at += 8;
      }
      return at;
    }
    function half(s, w, h) { var W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), o = new Uint8Array(W * H * 4); for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) { var a = (y * 2 * w + x * 2) * 4, b = w > 1 ? 4 : 0, c = h > 1 ? w * 4 : 0, d = (y * W + x) * 4; for (var k = 0; k < 4; k++) o[d + k] = s[a + k] + s[a + b + k] + s[a + c + k] + s[a + b + c + k] + 2 >> 2; } return o; }
    onmessage = function (e) {
      var d = new Uint8Array(e.data.data), w = e.data.w, h = e.data.h, n = e.data.n, levels = [], sizes = [], W = w, H = h, i;
      while (true) { sizes.push([W, H]); levels.push(new Uint8Array(Math.ceil(W / 4) * Math.ceil(H / 4) * 8 * n)); if (W <= 4 || H <= 4) break; W >>= 1; H >>= 1; }
      for (i = 0; i < n; i++) { var s = d.subarray(i * w * h * 4, (i + 1) * w * h * 4); for (var l = 0; l < sizes.length; l++) { level(s, sizes[l][0], sizes[l][1], levels[l], levels[l].length / n * i); if (l + 1 < sizes.length) s = half(s, sizes[l][0], sizes[l][1]); } }
      postMessage({ levels: levels, sizes: sizes }, levels.map(function (x) { return x.buffer; }));
    };
  }
  function engine() { return new Promise(function (ok) { (function wait() { if (typeof ren !== 'undefined' && ren.getContext) ok(ren); else setTimeout(wait, 60); })(); }); }
  /* data: RGBA bytes of n pictures w x h (handed over, not to be used afterwards); plain(data) makes the uncompressed texture where this can't be done */
  C.stack = function (data, w, h, n, repeat, aniso, plain) {
    return engine().then(function (ren) {
      var gl = ren.getContext(), x = gl.getExtension('WEBGL_compressed_texture_s3tc'); if (!x || w % 4 || h % 4) return plain(data);
      return new Promise(function (ok) {
        var url, wk; function no() { if (data.length) ok(plain(data)); }
        try { url = URL.createObjectURL(new Blob(['(' + packer + ')()'], { type: 'text/javascript' })); wk = new Worker(url); } catch (e) { return no(); }
        wk.onerror = no;
        wk.onmessage = function (e) {
          wk.terminate(); URL.revokeObjectURL(url); data = null; var L = e.data.levels, S = e.data.sizes, T = gl.TEXTURE_2D_ARRAY, t = new THREE.DataTexture2DArray(null, w, h, n), g = gl.createTexture(), ani = gl.getExtension('EXT_texture_filter_anisotropic');
          gl.bindTexture(T, g); [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false]].forEach(function (a) { gl.pixelStorei(a[0], a[1]); });
          L.forEach(function (b, l) { gl.compressedTexImage3D(T, l, x.COMPRESSED_RGB_S3TC_DXT1_EXT, S[l][0], S[l][1], n, 0, b); });
          gl.texParameteri(T, gl.TEXTURE_MAX_LEVEL, L.length - 1); gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          var wr = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(T, gl.TEXTURE_WRAP_S, wr); gl.texParameteri(T, gl.TEXTURE_WRAP_T, wr); if (ani && aniso > 1) gl.texParameterf(T, ani.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, gl.getParameter(ani.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
          var q = ren.properties.get(t); q.__webglTexture = g; q.__webglInit = true; q.__version = t.version; ren.resetState(); C.stack.done = (C.stack.done || 0) + 1; ok(t);
        };
        // a copy goes to the worker one stack at a time, so a failed worker still leaves the pictures
        wk.postMessage({ data: data.buffer, w: w, h: h, n: n });
      });
    });
  };
  /* one big sheet of lettering (the sign atlas): stored on the card as BC7, sixteen steps between two exact colours in every
     4x4 block, so letters stay crisp at a quarter of the size. The sheet travels to the worker strip by strip and is then let go. */
  function press() {
    function level(s, w, h, out, at) {
      var X = new Float32Array(48), ix = new Uint8Array(16), bits = new Uint32Array(4), pos;
      function put(v, n) { var k = pos >> 5, o = pos & 31; bits[k] |= v << o; if (o + n > 32) bits[k + 1] |= v >>> 32 - o; pos += n; }
      for (var by = 0; by < Math.ceil(h / 4); by++) for (var bx = 0; bx < Math.ceil(w / 4); bx++, at += 16) {
        var m0 = 0, m1 = 0, m2 = 0, i, j; for (i = 0; i < 16; i++) { var p = (Math.min(h - 1, by * 4 + (i >> 2)) * w + Math.min(w - 1, bx * 4 + (i & 3))) * 4; m0 += X[i * 3] = s[p]; m1 += X[i * 3 + 1] = s[p + 1]; m2 += X[i * 3 + 2] = s[p + 2]; } m0 /= 16; m1 /= 16; m2 /= 16;
        var c00 = 0, c01 = 0, c02 = 0, c11 = 0, c12 = 0, c22 = 0; for (i = 0; i < 48; i += 3) { var a = X[i] - m0, b = X[i + 1] - m1, c = X[i + 2] - m2; c00 += a * a; c01 += a * b; c02 += a * c; c11 += b * b; c12 += b * c; c22 += c * c; }
        var e = [m0, m1, m2, m0, m1, m2]; ix.fill(0);
        if (c00 + c11 + c22 > 1) {
          var vx = c00 >= c11 && c00 >= c22 ? c00 : c00 > 0 && c11 >= c22 ? c01 : c02, vy = c00 >= c11 && c00 >= c22 ? c01 : c11 >= c22 ? c11 : c12, vz = c00 >= c11 && c00 >= c22 ? c02 : c11 >= c22 ? c12 : c22; if (c11 > c00 && c11 >= c22) vx = c01; else if (c22 > c00 && c22 > c11) vx = c02;
          for (j = 0; j < 4; j++) { var nx = c00 * vx + c01 * vy + c02 * vz, ny = c01 * vx + c11 * vy + c12 * vz, nz = c02 * vx + c12 * vy + c22 * vz, l = Math.max(Math.abs(nx), Math.abs(ny), Math.abs(nz)) || 1; vx = nx / l; vy = ny / l; vz = nz / l; }
          l = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1; vx /= l; vy /= l; vz /= l; var lo = 1e9, hi = -1e9; for (i = 0; i < 48; i += 3) { var t = (X[i] - m0) * vx + (X[i + 1] - m1) * vy + (X[i + 2] - m2) * vz; if (t < lo) lo = t; if (t > hi) hi = t; }
          e = [m0 + vx * lo, m1 + vy * lo, m2 + vz * lo, m0 + vx * hi, m1 + vy * hi, m2 + vz * hi];
        }
        for (i = 0; i < 6; i++) e[i] = Math.max(0, Math.min(127, Math.round((e[i] - 1) / 2)));
        var d0 = (e[3] - e[0]) * 2, d1 = (e[4] - e[1]) * 2, d2 = (e[5] - e[2]) * 2, dd = d0 * d0 + d1 * d1 + d2 * d2;
        if (dd) { for (i = 0; i < 16; i++) { t = ((X[i * 3] - e[0] * 2 - 1) * d0 + (X[i * 3 + 1] - e[1] * 2 - 1) * d1 + (X[i * 3 + 2] - e[2] * 2 - 1) * d2) / dd * 15 + 0.5 | 0; ix[i] = t < 0 ? 0 : t > 15 ? 15 : t; }
          if (ix[0] > 7) { for (i = 0; i < 16; i++) ix[i] = 15 - ix[i]; for (i = 0; i < 3; i++) { t = e[i]; e[i] = e[i + 3]; e[i + 3] = t; } } }
        bits.fill(0); pos = 0; put(64, 7); for (i = 0; i < 3; i++) { put(e[i], 7); put(e[i + 3], 7); } put(127, 7); put(127, 7); put(1, 1); put(1, 1); put(ix[0], 3); for (i = 1; i < 16; i++) put(ix[i], 4);
        for (i = 0; i < 4; i++) { var u = bits[i]; out[at + i * 4] = u & 255; out[at + i * 4 + 1] = u >> 8 & 255; out[at + i * 4 + 2] = u >> 16 & 255; out[at + i * 4 + 3] = u >>> 24; }
      }
      return at;
    }
    function half(s, w, h) { var W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), o = new Uint8Array(W * H * 4); for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) { var a = (y * 2 * w + x * 2) * 4, b = w > 1 ? 4 : 0, c = h > 1 ? w * 4 : 0, d = (y * W + x) * 4; for (var k = 0; k < 4; k++) o[d + k] = s[a + k] + s[a + b + k] + s[a + c + k] + s[a + b + c + k] + 2 >> 2; } return o; }
    var L = null, S, tail, nl;
    onmessage = function (e) {
      var q = e.data, w = q.w, n = q.rows, s = new Uint8Array(q.data), i, W = w, H = n; if (!L) { L = []; S = []; for (var z = w; ; z >>= 1) { S.push(z); L.push(new Uint8Array(Math.pow(Math.ceil(z / 4), 2) * 16)); if (z === 1) break; } nl = Math.log2(n) - 2; tail = new Uint8Array((w >> nl) * (w >> nl) * 4); }
      for (i = 0; i <= nl; i++) { level(s, W, H, L[i], q.k * (W / 4) * (H / 4) * 16); if (i < nl) { s = half(s, W, H); W >>= 1; H >>= 1; } } tail.set(s, q.k * s.length);
      if ((q.k + 1) * n < w) return; W = w >> nl; s = tail; for (i = nl + 1; i < S.length; i++) { s = half(s, W, W); W >>= 1; level(s, W, W, L[i], 0); }
      postMessage({ L: L, S: S }, L.map(function (x) { return x.buffer; }));
    };
  }
  C.sheet = function (c, t) { // t: the ordinary texture of canvas c, used as it is where the card can't take a pressed one
    var gl = typeof ren !== 'undefined' && ren.getContext(), w = c.width, n = 256, wk, url; if (!gl || !gl.getExtension('EXT_texture_compression_bptc') || c.height !== w || w < 1024 || w & w - 1) return Promise.resolve(t);
    return new Promise(function (ok) {
      try { url = URL.createObjectURL(new Blob(['(' + press + ')()'], { type: 'text/javascript' })); wk = new Worker(url); } catch (e) { return ok(t); }
      wk.onerror = function () { ok(t); }; var g = c.getContext('2d'), k = 0;
      wk.onmessage = function (e) { wk.terminate(); URL.revokeObjectURL(url); var x = new THREE.CompressedTexture(e.data.L.map(function (d, i) { return { data: d, width: e.data.S[i], height: e.data.S[i] }; }), w, w, THREE.RGBA_BPTC_Format); x.anisotropy = t.anisotropy; x.minFilter = THREE.LinearMipmapLinearFilter; x.magFilter = THREE.LinearFilter; x.flipY = false; x.needsUpdate = true; ren.initTexture(x); x.mipmaps.forEach(function (m) { m.data = null; }); C.sheet.done = 1; ok(x); };
      for (; k * n < w; k++) { var d = g.getImageData(0, k * n, w, n).data.buffer; wk.postMessage({ data: d, w: w, rows: n, k: k }, [d]); }
    });
  };
  /* Once the card has a drawn picture, the page keeps only a weak hold on its canvas: if the game still paints on it nothing
     changes, and if nobody does the browser gives the memory back. */
  var let_go = C.letGo = { pictures: 0, mb: 0 };
  function loosen(t, p) {
    if (t.ocLoose || !t.version || p.__version !== t.version) return; var im = t.image; if (!im || t.isRenderTargetTexture) return; var arr = (t.isDataTexture2DArray || t.ocFree) && im.data;
    if (!arr && !(im instanceof HTMLCanvasElement)) return; t.ocLoose = 1; var w = im.width, h = im.height, d = im.depth, ref = arr ? null : new WeakRef(im), empty = { width: w, height: h, depth: d, data: null }; let_go.pictures++; let_go.mb += arr ? im.data.byteLength / 1e6 : w * h * 4 / 1e6; im = arr = null;
    Object.defineProperty(t, 'image', { configurable: true, enumerable: true, get: function () { return ref && ref.deref() || empty; }, set: function (v) { Object.defineProperty(t, 'image', { value: v, writable: true, configurable: true, enumerable: true }); t.ocLoose = 0; } });
    Object.defineProperty(t, 'needsUpdate', { configurable: true, set: function (v) { if (v && this.image !== empty) this.version++; } });
  }
  /* The same for shapes: once a still shape is on the card, the page keeps a weak hold on its numbers. If anything asks for
     them again after they are gone they are read back from the card, so to the game nothing has changed. */
  let_go.shapes = let_go.back = 0; var sent = new WeakMap(), slims = new WeakMap(), GP = window.WebGL2RenderingContext && WebGL2RenderingContext.prototype;
  if (GP) { // which buffer each list of numbers went to; and a buffer about to be deleted gives its numbers back first
    var bd = GP.bufferData, db = GP.deleteBuffer; GP.bufferData = function (t, a) { if (ArrayBuffer.isView(a)) { var b = this.getParameter(t === 34962 ? this.ARRAY_BUFFER_BINDING : this.ELEMENT_ARRAY_BUFFER_BINDING); if (b) sent.set(a, b); } return bd.apply(this, arguments); };
    GP.deleteBuffer = function (b) { var w = b && slims.get(b), a = w && w.deref(); if (a) a.array; return db.call(this, b); };
  }
  function back(b, type, n) { var gl = ren.getContext(), a = new type(n), old = gl.getParameter(gl.COPY_READ_BUFFER_BINDING); gl.bindBuffer(gl.COPY_READ_BUFFER, b); gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, a); gl.bindBuffer(gl.COPY_READ_BUFFER, old); let_go.back++; return a; }
  function slim(a) {
    if (!a || a.ocSlim || a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute || a.usage !== THREE.StaticDrawUsage || a.version) return; var r = a.array; if (!r || r.byteLength < 6000) return;
    var b = sent.get(r); if (!b || slims.has(b)) return; a.ocSlim = 1; slims.set(b, new WeakRef(a)); var ref = new WeakRef(r), type = r.constructor, n = r.length; let_go.shapes++; let_go.mb += r.byteLength / 1e6; r = null;
    function keep(v) { Object.defineProperty(a, 'array', { value: v, writable: true, configurable: true, enumerable: true }); return v; }
    Object.defineProperty(a, 'array', { configurable: true, enumerable: true, get: function () { return ref.deref() || keep(back(b, type, n)); }, set: keep });
  }
  function each(o, f) { for (var k in o) { var v = o[k]; if (v && v.isTexture) f(v); } }
  /* a finished table goes to the card straight away (during loading, so not in the middle of play) */
  C.toCard = function (t) { if (typeof ren === 'undefined' || typeof WeakRef === 'undefined') return; ren.initTexture(t); loosen(t, ren.properties.get(t)); };
  /* a drawing that now lives in a stack of pictures: held weakly, and fetched back out of the stack if it is ever wanted */
  C.lend = function (t, fetch) {
    if (typeof WeakRef === 'undefined') return; var ref = new WeakRef(t.image), w = t.image.width, h = t.image.height; t.ocLoose = 1; let_go.pictures++; let_go.mb += w * h * 4 / 1e6;
    function keep(v) { Object.defineProperty(t, 'image', { value: v, writable: true, configurable: true, enumerable: true }); return v; }
    Object.defineProperty(t, 'image', { configurable: true, enumerable: true, get: function () { return ref.deref() || keep(fetch()); }, set: keep });
  };
  C.tidy = function () {
    if (typeof WeakRef === 'undefined') return; var P = ren.properties, seen = new Set(), f = function (t) { if (!seen.has(t)) { seen.add(t); loosen(t, P.get(t)); } };
    sc.traverse(function (o) { var m = o.material; if (!m) return; (Array.isArray(m) ? m : [m]).forEach(function (q) { if (!q || seen.has(q)) return; seen.add(q); each(q, f); if (q.uniforms) for (var k in q.uniforms) { var v = q.uniforms[k].value; if (v && v.isTexture) f(v); } }); });
    if (GP) sc.traverse(function (o) { for (var p = o; p.parent && p.parent !== sc;) p = p.parent; if (p.children.length && !(C.join && C.join.settled(p))) return; var g = o.geometry; if (!g || !g.attributes || seen.has(g)) return; seen.add(g); if (!g.boundingSphere && g.attributes.position && !g.isInstancedBufferGeometry) return; for (var k in g.attributes) slim(g.attributes[k]); slim(g.index); });
    if (C.batch) f(C.batch.table);
    for (var k in C.U) { var v = C.U[k].value; if (v && v.isTexture) f(v); } let_go.mb = Math.round(let_go.mb);
  };
})();
