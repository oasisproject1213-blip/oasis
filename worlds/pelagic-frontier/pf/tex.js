/* =====================================================================================
   PELAGIC FRONTIER · tex: procedural surface textures, generated once at load.
   No image files (file:// would taint WebGL anyway). Every texture tiles seamlessly because
   the noise is periodic. Each entry gives { map, nrm } : albedo detail + tangent-space normals.
   Albedo is mostly luminance so the model's own colour still decides the hue.

   PF.TEX.sand / rock / grass / wood / thatch / stone / rust / panel / polyp / scales / skin / bark
   PF.TEX.leaf (alpha frond for palms), PF.TEX.kelp (alpha kelp blade)
   EXPAND: add a painter to PAINTERS: function (x, y, n) -> [r, g, b, height]  (x, y in 0..1)
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, PF = window.PF = window.PF || {};
  function hash0(i, j, s) { var h = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); }
  /* the painters ask for the same few lattice values millions of times: a direct-mapped cache returns
     exactly hash0's values without recomputing them (cuts texture generation time at load) */
  var HM = (1 << 16) - 1, HI = new Int32Array(HM + 1).fill(0x7fffffff), HJ = new Int32Array(HM + 1), HS = new Int32Array(HM + 1), HV = new Float64Array(HM + 1);
  function hash(i, j, s) {
    if ((i | 0) !== i || (j | 0) !== j || (s | 0) !== s) return hash0(i, j, s);
    var k = ((Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(s, 83492791)) >>> 0) & HM;
    if (HI[k] === i && HJ[k] === j && HS[k] === s) return HV[k];
    var h = hash0(i, j, s); HI[k] = i; HJ[k] = j; HS[k] = s; HV[k] = h; return h;
  }
  /* periodic value noise: period p cells */
  function pnoise(x, y, p, s) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    var a = hash(((ix % p) + p) % p, ((iy % p) + p) % p, s), b = hash((((ix + 1) % p) + p) % p, ((iy % p) + p) % p, s), c = hash(((ix % p) + p) % p, (((iy + 1) % p) + p) % p, s), d = hash((((ix + 1) % p) + p) % p, (((iy + 1) % p) + p) % p, s);
    var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  function fbm(x, y, base, oct, s) { var v = 0, a = 0.5, n = 0; for (var o = 0; o < oct; o++) { var p = base << o; v += a * pnoise(x * p, y * p, p, s + o * 13); n += a; a *= 0.5; } return v / n; }
  /* periodic cellular noise: distance to nearest feature point (F1) and second (F2) */
  function cells(x, y, p, s) {
    var gx = x * p, gy = y * p, ix = Math.floor(gx), iy = Math.floor(gy), f1 = 9, f2 = 9, id = 0;
    for (var j = -1; j <= 1; j++) for (var i = -1; i <= 1; i++) {
      var cx = ix + i, cy = iy + j, wx = ((cx % p) + p) % p, wy = ((cy % p) + p) % p;
      var px = cx + hash(wx, wy, s), py = cy + hash(wx, wy, s + 7), d = Math.hypot(gx - px, gy - py);
      if (d < f1) { f2 = f1; f1 = d; id = hash(wx, wy, s + 3); } else if (d < f2) f2 = d;
    }
    return [f1, f2, id];
  }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function sm(a, b, x) { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }

  var PAINTERS = {
    sand: function (x, y) {
      var g = fbm(x, y, 8, 4, 1), fine = hash(Math.floor(x * 512), Math.floor(y * 512), 3);
      var rip = Math.sin((x + fbm(x, y, 4, 3, 2) * 0.15) * 6.2832 * 18) * 0.5 + 0.5;
      var l = 0.86 + g * 0.16 + fine * 0.07 - (fine > 0.97 ? 0.25 : 0);
      return [l, l * 0.99, l * 0.96, rip * 0.55 + g * 0.3 + fine * 0.15];
    },
    rock: function (x, y) {
      var c = cells(x, y, 6, 5), f = fbm(x, y, 4, 5, 9), r = 1 - Math.abs(fbm(x, y, 8, 4, 4) * 2 - 1);
      var crack = sm(0.0, 0.08, c[1] - c[0]);
      var l = (0.62 + f * 0.35 + c[2] * 0.12) * (0.55 + 0.45 * crack);
      var lichen = sm(0.62, 0.72, fbm(x, y, 8, 3, 21)) * 0.12;
      return [l + lichen * 0.2, l + lichen * 0.35, l - lichen * 0.1, f * 0.6 + r * 0.3 + crack * 0.25];
    },
    grass: function (x, y) {
      var f = fbm(x, y, 8, 4, 31), s = hash(Math.floor(x * 256), Math.floor(y * 64), 2), blade = Math.sin(x * 6.2832 * 64 + fbm(x, y, 8, 2, 7) * 9) * 0.5 + 0.5;
      var l = 0.7 + f * 0.35 + blade * 0.12 + (s - 0.5) * 0.1, dry = sm(0.6, 0.75, fbm(x, y, 4, 3, 8));
      return [l * (1 + dry * 0.35), l, l * (0.85 - dry * 0.25), blade * 0.5 + f * 0.5];
    },
    wood: function (x, y) {   // planks run along x, 8 boards per tile
      var row = Math.floor(y * 8), fy = y * 8 - row, off = hash(row, 0, 5), gx = x + off;
      var grain = Math.sin((gx * 3 + fbm(gx, fy / 8 + row * 0.13, 4, 4, row) * 1.4) * 6.2832 * 7) * 0.5 + 0.5;
      var knot = sm(0.06, 0.0, Math.hypot(((gx * 2) % 1) - 0.5, fy - 0.5) * 0.4) * (hash(row, 9, 1) > 0.6 ? 1 : 0);
      var seam = sm(0.0, 0.06, fy) * sm(1.0, 0.94, fy), end = sm(0.0, 0.01, Math.abs(((gx * 2) % 1) - 0.002));
      var tone = 0.78 + hash(row, 3, 2) * 0.28 - grain * 0.14 - knot * 0.3;
      var l = tone * (0.35 + 0.65 * seam * end);
      return [l * 1.03, l, l * 0.94, seam * end * (0.75 + grain * 0.2) - knot * 0.2];
    },
    thatch: function (x, y) {
      var f = fbm(x, y, 8, 3, 41), strand = Math.sin((x * 90 + fbm(x, y, 16, 2, 3) * 5 + y * 8) * 1.3) * 0.5 + 0.5;
      var layer = (y * 6) % 1, edge = sm(0.0, 0.18, layer);
      var l = (0.6 + strand * 0.35 + f * 0.2) * (0.6 + 0.4 * edge);
      return [l * 1.05, l * 0.97, l * 0.82, strand * 0.6 + edge * 0.4];
    },
    stone: function (x, y) {   // fitted blocks, 4 rows
      var row = Math.floor(y * 4), fy = y * 4 - row, off = row % 2 ? 0.5 / 3 : 0, bx = (x + off) * 3, col = Math.floor(bx), fx = bx - col;
      var m = sm(0.0, 0.05, fx) * sm(1.0, 0.95, fx) * sm(0.0, 0.06, fy) * sm(1.0, 0.94, fy);
      var f = fbm(x, y, 8, 5, 51), chip = sm(0.55, 0.7, fbm(x, y, 16, 3, 9)), alg = sm(0.55, 0.75, fbm(x, y, 4, 4, 61));
      var l = (0.68 + hash(row, col, 4) * 0.2 + f * 0.25 - chip * 0.15) * (0.35 + 0.65 * m);
      return [l * (1 - alg * 0.15), l * (1 + alg * 0.1), l * (1 - alg * 0.1), m * 0.7 + f * 0.3 - chip * 0.2];
    },
    rust: function (x, y) {
      var f = fbm(x, y, 4, 5, 71), streak = fbm(x * 0.25, y * 2, 8, 3, 72), pits = sm(0.62, 0.7, fbm(x, y, 16, 3, 73));
      var r = sm(0.35, 0.75, f * 0.7 + streak * 0.5), panel = sm(0.0, 0.015, Math.abs((y * 3) % 1 - 0.5) - 0.48) ;
      var base = 0.75 + f * 0.2, rc = [base * (1 + r * 0.55), base * (1 - r * 0.05), base * (1 - r * 0.45)];
      var k = 1 - pits * 0.35; return [rc[0] * k, rc[1] * k, rc[2] * k, f * 0.5 + streak * 0.3 - pits * 0.3 + panel * 0.2];
    },
    panel: function (x, y) {   // painted hull plates: seams every quarter, rivet lines
      var px = (x * 4) % 1, py = (y * 2) % 1;
      var seam = Math.min(sm(0.0, 0.012, px) * sm(1.0, 0.988, px), sm(0.0, 0.02, py) * sm(1.0, 0.98, py));
      var rx = (x * 64) % 1, rv = (Math.min(px, 1 - px) < 0.035 || Math.min(py, 1 - py) < 0.05) ? sm(0.35, 0.0, Math.hypot(rx - 0.5, ((y * 32) % 1) - 0.5)) : 0;
      var f = fbm(x, y, 8, 4, 81), wear = sm(0.7, 0.8, fbm(x, y, 16, 3, 82)) * 0.12;
      var l = (0.92 + f * 0.08 - wear) * (0.6 + 0.4 * seam) + rv * 0.08;
      return [l, l, l, seam * 0.6 + rv * 0.5 + f * 0.1];
    },
    polyp: function (x, y) {
      var c = cells(x, y, 12, 91), b = sm(0.55, 0.0, c[0]), ring = sm(0.1, 0.0, Math.abs(c[0] - 0.32));
      var l = 0.75 + b * 0.3 + ring * 0.15 + c[2] * 0.1;
      return [l, l, l, b * 0.8 + ring * 0.2];
    },
    scales: function (x, y) {
      var sx = x * 24, sy = y * 48, row = Math.floor(sy), fx = sx + (row % 2) * 0.5, cx = fx - Math.floor(fx) - 0.5, cy = sy - row;
      var d = Math.hypot(cx, cy * 0.9), s = sm(0.62, 0.3, d), edge = sm(0.45, 0.6, d);
      var l = 0.82 + s * 0.22 - edge * 0.15;
      return [l, l, l, s];
    },
    skin: function (x, y) {
      var f = fbm(x, y, 8, 5, 101), spot = sm(0.6, 0.7, fbm(x, y, 16, 3, 102));
      var l = 0.85 + f * 0.2 - spot * 0.15;
      return [l, l, l, f * 0.6 + spot * 0.2];
    },
    bark: function (x, y) {   // palm trunk rings
      var ring = (y * 10) % 1, r = sm(0.0, 0.25, ring) * sm(1.0, 0.7, ring), f = fbm(x, y, 8, 4, 111), fib = Math.sin(x * 6.2832 * 40 + f * 4) * 0.5 + 0.5;
      var l = (0.6 + f * 0.3 + fib * 0.1) * (0.6 + 0.4 * r);
      return [l, l * 0.95, l * 0.88, r * 0.7 + fib * 0.2];
    },
    plaster: function (x, y) {   // painted boards on the houses: vertical shiplap
      var col = Math.floor(x * 10), fx = x * 10 - col, seam = sm(0.0, 0.05, fx) * sm(1.0, 0.95, fx);
      var f = fbm(x, y, 8, 4, 121), flake = sm(0.68, 0.74, fbm(x, y, 16, 3, 122));
      var l = (0.9 + f * 0.1 - flake * 0.25) * (0.7 + 0.3 * seam);
      return [l, l, l, seam * 0.6 + f * 0.2 - flake * 0.2];
    }
  };

  function build(name, size, nrmK) {
    var paint = PAINTERS[name], n = size, col = new Uint8Array(n * n * 4), h = new Float32Array(n * n), nm = new Uint8Array(n * n * 4);
    for (var j = 0; j < n; j++) for (var i = 0; i < n; i++) {
      var c = paint(i / n, j / n), k = j * n + i;
      col[k * 4] = clamp(c[0] * 0.92) * 255; col[k * 4 + 1] = clamp(c[1] * 0.92) * 255; col[k * 4 + 2] = clamp(c[2] * 0.92) * 255; col[k * 4 + 3] = 255; h[k] = c[3];
    }
    for (j = 0; j < n; j++) for (i = 0; i < n; i++) {
      var hx = h[j * n + (i + 1) % n] - h[j * n + (i + n - 1) % n], hy = h[((j + 1) % n) * n + i] - h[((j + n - 1) % n) * n + i];
      var nx = -hx * nrmK, ny = -hy * nrmK, l = Math.sqrt(nx * nx + ny * ny + 1), q = (j * n + i) * 4;
      nm[q] = (nx / l * 0.5 + 0.5) * 255; nm[q + 1] = (ny / l * 0.5 + 0.5) * 255; nm[q + 2] = (1 / l * 0.5 + 0.5) * 255; nm[q + 3] = 255;
    }
    function tex(d) { var t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; }
    return { map: tex(col), nrm: tex(nm) };
  }

  /* alpha-cut foliage drawn on a canvas: a palm frond (leaflets off a midrib) and a kelp blade */
  function leafTex(kind) {
    return K.canvasTex(256, 64, function (g, w, h) {
      g.clearRect(0, 0, w, h);
      if (kind === 'palm') {
        g.strokeStyle = '#d8e8b0'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
        for (var i = 4; i < w - 6; i += 5) {
          var t = i / w, len = (h / 2 - 2) * Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.9 + 0.1), sw = 2.6;
          [-1, 1].forEach(function (sd) {
            var grd = g.createLinearGradient(i, h / 2, i + 10, h / 2 + sd * len); grd.addColorStop(0, '#f4ffd8'); grd.addColorStop(1, '#c8dc98'); g.fillStyle = grd;
            g.beginPath(); g.moveTo(i - sw, h / 2); g.quadraticCurveTo(i + 4, h / 2 + sd * len * 0.6, i + 9, h / 2 + sd * len); g.quadraticCurveTo(i + 6, h / 2 + sd * len * 0.5, i + sw, h / 2); g.fill();
          });
        }
      } else {
        var grd2 = g.createLinearGradient(0, 0, w, 0); grd2.addColorStop(0, '#e8e0a0'); grd2.addColorStop(1, '#f8f0c0'); g.fillStyle = grd2;
        g.beginPath(); g.moveTo(0, h * 0.42);
        for (var x = 0; x <= w; x += 8) g.lineTo(x, h * 0.5 - (h * 0.42) * Math.sin(Math.min(1, x / w * 1.1) * Math.PI * 0.95) * (0.85 + 0.15 * Math.sin(x * 0.3)));
        for (x = w; x >= 0; x -= 8) g.lineTo(x, h * 0.5 + (h * 0.42) * Math.sin(Math.min(1, x / w * 1.1) * Math.PI * 0.95) * (0.85 + 0.15 * Math.cos(x * 0.27)));
        g.closePath(); g.fill();
        g.strokeStyle = 'rgba(120,110,40,.35)'; g.lineWidth = 1; for (var k = 0; k < 6; k++) { g.beginPath(); g.moveTo(0, h / 2 + (k - 2.5) * 4); g.bezierCurveTo(w * 0.3, h / 2 + (k - 2.5) * 6, w * 0.6, h / 2 + (k - 2.5) * 3, w, h / 2); g.stroke(); }
      }
    });
  }

  var t0 = performance.now(), tier = OASIS.deviceTier ? OASIS.deviceTier() : 'high', S = tier === 'low' ? 256 : 512;
  PF.TEX = {
    sand: build('sand', S, 3.0), rock: build('rock', S, 6.0), grass: build('grass', 256, 3.0), wood: build('wood', S, 4.0), thatch: build('thatch', 256, 5.0),
    stone: build('stone', S, 5.0), rust: build('rust', S, 4.0), panel: build('panel', S, 3.5), polyp: build('polyp', 256, 6.0), scales: build('scales', 256, 3.0),
    skin: build('skin', 256, 2.5), bark: build('bark', 256, 5.0), plaster: build('plaster', 256, 3.0),
    leaf: leafTex('palm'), kelp: leafTex('kelp')
  };
  PF.texMs = Math.round(performance.now() - t0);
})();
