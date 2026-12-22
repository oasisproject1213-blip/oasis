/* =====================================================================================
   OASIS NOISE  ·  one shared, seeded noise library for terrain, clouds, caves and wind.
   Plain script, no npm, no modules. Works on its own (no three.js needed), so it can also
   run inside a Web Worker. Replaces the per-world copies of value/simplex noise over time.

     var n = OASIS.Noise(1234);              // seeded; same seed = same world
     n.s2(x, y)            -> -1..1          // 2D simplex
     n.s3(x, y, z)         -> -1..1          // 3D simplex (caves, clouds, animated fields)
     n.fbm2(x, y, {oct:5, lac:2, gain:0.5})  // fractal sum, ~-1..1
     n.ridge2(x, y, {oct:5})                 // sharp mountain ridges, 0..1
     n.warp2(x, y, {amt:0.6, oct:4})         // domain-warped fbm: rivers, dunes, marble
     n.cell2(x, y)         -> {d1, d2, id}   // Worley / cellular: cracks, scales, stones
     OASIS.Noise.smooth(e0, e1, x), OASIS.Noise.remap(v, a0, a1, b0, b1)

   Simplex noise after Stefan Gustavson's public-domain reference ("Simplex noise demystified").
   This file is original OASIS code.
   ===================================================================================== */
(function (root) {
  'use strict';
  var OASIS = root.OASIS = root.OASIS || {};
  var F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6, F3 = 1 / 3, G3 = 1 / 6;
  var GRAD3 = new Float32Array([1,1,0, -1,1,0, 1,-1,0, -1,-1,0, 1,0,1, -1,0,1, 1,0,-1, -1,0,-1, 0,1,1, 0,-1,1, 0,1,-1, 0,-1,-1]);

  function mulberry(seed) {
    var s = (seed >>> 0) || 1;
    return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  function Noise(seed) {
    if (typeof seed === 'string') { var h = 2166136261; for (var c = 0; c < seed.length; c++) h = Math.imul(h ^ seed.charCodeAt(c), 16777619); seed = h >>> 0; }
    var rnd = mulberry(seed == null ? 1337 : seed);
    var p = new Uint8Array(256), perm = new Uint8Array(512), pm12 = new Uint8Array(512), i;
    for (i = 0; i < 256; i++) p[i] = i;
    for (i = 255; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = p[i]; p[i] = p[j]; p[j] = t; }
    for (i = 0; i < 512; i++) { perm[i] = p[i & 255]; pm12[i] = perm[i] % 12; }

    function s2(xin, yin) {
      var s = (xin + yin) * F2, i = Math.floor(xin + s), j = Math.floor(yin + s), t = (i + j) * G2;
      var x0 = xin - (i - t), y0 = yin - (j - t), i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
      var x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
      var ii = i & 255, jj = j & 255, n0 = 0, n1 = 0, n2 = 0, g;
      var t0 = 0.5 - x0 * x0 - y0 * y0; if (t0 > 0) { g = pm12[ii + perm[jj]] * 3; t0 *= t0; n0 = t0 * t0 * (GRAD3[g] * x0 + GRAD3[g + 1] * y0); }
      var t1 = 0.5 - x1 * x1 - y1 * y1; if (t1 > 0) { g = pm12[ii + i1 + perm[jj + j1]] * 3; t1 *= t1; n1 = t1 * t1 * (GRAD3[g] * x1 + GRAD3[g + 1] * y1); }
      var t2 = 0.5 - x2 * x2 - y2 * y2; if (t2 > 0) { g = pm12[ii + 1 + perm[jj + 1]] * 3; t2 *= t2; n2 = t2 * t2 * (GRAD3[g] * x2 + GRAD3[g + 1] * y2); }
      return 70 * (n0 + n1 + n2);
    }

    function s3(xin, yin, zin) {
      var s = (xin + yin + zin) * F3, i = Math.floor(xin + s), j = Math.floor(yin + s), k = Math.floor(zin + s), t = (i + j + k) * G3;
      var x0 = xin - (i - t), y0 = yin - (j - t), z0 = zin - (k - t), i1, j1, k1, i2, j2, k2;
      if (x0 >= y0) { if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; } else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; } else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; } }
      else { if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; } else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; } else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; } }
      var x1 = x0 - i1 + G3, y1 = y0 - j1 + G3, z1 = z0 - k1 + G3, x2 = x0 - i2 + 2 * G3, y2 = y0 - j2 + 2 * G3, z2 = z0 - k2 + 2 * G3;
      var x3 = x0 - 1 + 3 * G3, y3 = y0 - 1 + 3 * G3, z3 = z0 - 1 + 3 * G3, ii = i & 255, jj = j & 255, kk = k & 255, n = 0, g, tt;
      tt = 0.6 - x0 * x0 - y0 * y0 - z0 * z0; if (tt > 0) { g = pm12[ii + perm[jj + perm[kk]]] * 3; tt *= tt; n += tt * tt * (GRAD3[g] * x0 + GRAD3[g + 1] * y0 + GRAD3[g + 2] * z0); }
      tt = 0.6 - x1 * x1 - y1 * y1 - z1 * z1; if (tt > 0) { g = pm12[ii + i1 + perm[jj + j1 + perm[kk + k1]]] * 3; tt *= tt; n += tt * tt * (GRAD3[g] * x1 + GRAD3[g + 1] * y1 + GRAD3[g + 2] * z1); }
      tt = 0.6 - x2 * x2 - y2 * y2 - z2 * z2; if (tt > 0) { g = pm12[ii + i2 + perm[jj + j2 + perm[kk + k2]]] * 3; tt *= tt; n += tt * tt * (GRAD3[g] * x2 + GRAD3[g + 1] * y2 + GRAD3[g + 2] * z2); }
      tt = 0.6 - x3 * x3 - y3 * y3 - z3 * z3; if (tt > 0) { g = pm12[ii + 1 + perm[jj + 1 + perm[kk + 1]]] * 3; tt *= tt; n += tt * tt * (GRAD3[g] * x3 + GRAD3[g + 1] * y3 + GRAD3[g + 2] * z3); }
      return 32 * n;
    }

    function opt(o, k, d) { return o && o[k] != null ? o[k] : d; }
    function fbm2(x, y, o) {
      var oct = opt(o, 'oct', 5), lac = opt(o, 'lac', 2), gain = opt(o, 'gain', 0.5), f = opt(o, 'freq', 1), a = 1, sum = 0, norm = 0;
      for (var q = 0; q < oct; q++) { sum += a * s2(x * f + q * 17.3, y * f - q * 9.1); norm += a; a *= gain; f *= lac; }
      return sum / norm;
    }
    function fbm3(x, y, z, o) {
      var oct = opt(o, 'oct', 4), lac = opt(o, 'lac', 2), gain = opt(o, 'gain', 0.5), f = opt(o, 'freq', 1), a = 1, sum = 0, norm = 0;
      for (var q = 0; q < oct; q++) { sum += a * s3(x * f + q * 17.3, y * f, z * f - q * 9.1); norm += a; a *= gain; f *= lac; }
      return sum / norm;
    }
    function ridge2(x, y, o) {
      var oct = opt(o, 'oct', 5), lac = opt(o, 'lac', 2.1), gain = opt(o, 'gain', 0.5), f = opt(o, 'freq', 1), a = 1, w = 1, sum = 0, norm = 0;
      for (var q = 0; q < oct; q++) { var v = 1 - Math.abs(s2(x * f + q * 31.7, y * f + q * 4.3)); v *= v * w; w = Math.min(1, Math.max(0, v * 2)); sum += v * a; norm += a; a *= gain; f *= lac; }
      return sum / norm;
    }
    function warp2(x, y, o) {
      var amt = opt(o, 'amt', 0.6), sub = { oct: opt(o, 'oct', 4), gain: opt(o, 'gain', 0.5), lac: opt(o, 'lac', 2) };
      var qx = fbm2(x + 5.2, y + 1.3, sub), qy = fbm2(x - 8.3, y + 2.8, sub);
      return fbm2(x + amt * 4 * qx, y + amt * 4 * qy, sub);
    }
    function hash2(ix, iy) { return perm[(ix & 255) + perm[iy & 255]] / 255; }
    function cell2(x, y) {
      var xi = Math.floor(x), yi = Math.floor(y), d1 = 9, d2 = 9, id = 0;
      for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) {
        var cx = xi + ox, cy = yi + oy, px = cx + hash2(cx, cy), py = cy + hash2(cy + 71, cx + 13), dx = px - x, dy = py - y, d = Math.sqrt(dx * dx + dy * dy);
        if (d < d1) { d2 = d1; d1 = d; id = perm[(cx & 255) + perm[(cy & 255)]]; } else if (d < d2) d2 = d;
      }
      return { d1: d1, d2: d2, id: id };
    }
    return { seed: seed, s2: s2, s3: s3, fbm2: fbm2, fbm3: fbm3, ridge2: ridge2, warp2: warp2, cell2: cell2, rng: mulberry };
  }
  Noise.smooth = function (e0, e1, x) { var t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  Noise.remap = function (v, a0, a1, b0, b1) { return b0 + (v - a0) * (b1 - b0) / (a1 - a0); };
  Noise.rng = mulberry;
  OASIS.Noise = Noise;
  if (OASIS.Kit) OASIS.Kit.Noise = Noise;
})(typeof window !== 'undefined' ? window : self);
