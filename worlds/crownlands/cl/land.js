/* CROWNLANDS land: 3.2 km of eroded country (baked offline, see places.js) and mountains to the horizon, drawn as
   instanced patches that read their heights from a picture; painted ground, river, lakes and sea, forests, meadows, rocks.
   Walls and houses live in town.js, build.js and city.js.
     CL.height(x, z)  ground height     CL.ground(x, z, y)  what feet stand on (bridge deck, floor, lake bed). y = where the feet are now
     CL.collide(p, r) pushes out of walls, houses, trees      CL.addCircle / CL.addBox / CL.addPlatform  register solid things
     CL.paint         [{x, z, r, w, mud, pave, bare}] ground paint asked for by the builders before the land is made
     CL.Land(scene, renderer, sky, sun)  builds everything and returns {update, ready} */
(function () {
  'use strict';
  var CL = window.CL, K = OASIS.Kit, ML = CL.ML, PL = CL.PLACES, ss = CL.ss, dist = CL.dist, V3 = THREE.Vector3;
  var P, N, HALF = CL.HALF, STEP = 2, OHALF = 5120, OSTEP = 16, H, OH, OP, AO, FL, OA, OF, RD = null, RV = null;
  function unpack() {
    var o = CL.assets.data.land, b = new Uint8Array(o.buf, o.at), at = 0;
    function h16(q) { var P = q.P, n = P * P, A = b.subarray(at, at + n), B = b.subarray(at + n, at + 2 * n), u = new Uint16Array(n), f = new Float32Array(n), k = (q.hi - q.lo) / 65535; at += 2 * n;
      for (var j = 0, a = 0; j < P; j++) for (var i = 0; i < P; i++, a++) { var z = A[a] | B[a] << 8, d = (z >> 1) ^ -(z & 1), l = i ? u[a - 1] : 0, t = j ? u[a - P] : 0, c = i && j ? u[a - P - 1] : 0; u[a] = l + t - c + d; f[a] = u[a] * k + q.lo; } return f; }
    function u8(P) { var n = P * P, A = b.slice(at, at + n); at += n; for (var i = 0; i < n; i++) if (i % P) A[i] = A[i] + A[i - 1]; return A; }
    P = o.h.i.P; N = P - 1; OP = o.h.o.P; H = h16(o.h.i); OH = h16(o.h.o); AO = u8((P + 1) / 2); FL = u8((P + 1) / 2); OA = u8(OP); OF = u8(OP); o.buf = null; for (var ej = 0; ej < OP; ej++) for (var ei = 0; ei < OP; ei++) { var et = Math.max(Math.abs(ei * OSTEP - OHALF), Math.abs(ej * OSTEP - OHALF)); if (et > 4200) { var ek = ss(5080, 4200, et); OH[ej * OP + ei] = -46 + (OH[ej * OP + ei] + 46) * ek; } }   // the far range runs down to the sea before the map ends
  }
  /* the wharf is made ground: level behind its sea wall, where the beach used to run down */
  function wharf() { var q = CL.CITY.quay, x1 = q.x + 10; for (var z = q.z0 - 4; z <= q.z1 + 6; z += STEP) for (var x = q.x - 24; x <= x1; x += STEP) { var a = Math.round((z + HALF) / STEP) * P + Math.round((x + HALF) / STEP); if (H[a] < 4.38) H[a] = 4.38; } }
  /* how far to the nearest road or river, painted once into a grid: the game asks this a great many times */
  function stamp(lines, reach) {
    var F = new Float32Array(P * P).fill(reach); lines.forEach(function (L) { for (var s = 0; s < L.length - 1; s++) {
      var ax = L[s][0], az = L[s][1], dx = L[s + 1][0] - ax, dz = L[s + 1][1] - az, l = dx * dx + dz * dz || 1, w = L.w || 0, R = reach + w;
      var i0 = Math.max(0, Math.ceil((Math.min(ax, ax + dx) - R + HALF) / STEP)), i1 = Math.min(N, Math.floor((Math.max(ax, ax + dx) + R + HALF) / STEP)), j0 = Math.max(0, Math.ceil((Math.min(az, az + dz) - R + HALF) / STEP)), j1 = Math.min(N, Math.floor((Math.max(az, az + dz) + R + HALF) / STEP));
      for (var j = j0; j <= j1; j++) for (var i = i0; i <= i1; i++) { var x = i * STEP - HALF - ax, z = j * STEP - HALF - az, t = (x * dx + z * dz) / l; t = t < 0 ? 0 : t > 1 ? 1 : t; x -= dx * t; z -= dz * t; var d = Math.sqrt(x * x + z * z) - w, a = j * P + i; if (d < F[a]) F[a] = d; }
    } }); return F;
  }
  CL.openLand = function () { if (H) return; unpack(); wharf(); RD = stamp(CL.roadLines, 24); RV = stamp([CL.riverLine], 70); var rd0 = CL.roadD, rv0 = CL.riverD; CL.roadD = function (x, z) { return Math.abs(x) < HALF && Math.abs(z) < HALF ? bil(RD, P, HALF, STEP, x, z) : rd0(x, z); }; CL.riverD = function (x, z) { return Math.abs(x) < HALF && Math.abs(z) < HALF ? bil(RV, P, HALF, STEP, x, z) : rv0(x, z); }; };
  function bil(A, P, half, st, x, z) { var fx = (x + half) / st, fz = (z + half) / st, m = P - 1.001; fx = fx < 0 ? 0 : fx > m ? m : fx; fz = fz < 0 ? 0 : fz > m ? m : fz; var ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz, a = iz * P + ix; return (A[a] * (1 - u) + A[a + 1] * u) * (1 - v) + (A[a + P] * (1 - u) + A[a + P + 1] * u) * v; }
  CL.height = function (x, z) { return Math.abs(x) < HALF && Math.abs(z) < HALF ? bil(H, P, HALF, STEP, x, z) : bil(OH, OP, OHALF, OSTEP, x, z); };
  CL.BRIDGES.forEach(function (b) { b.c = Math.cos(b.yaw); b.s = Math.sin(b.yaw); });
  CL.bridgeAt = function (x, z) { for (var i = 0; i < CL.BRIDGES.length; i++) { var B = CL.BRIDGES[i], dx = x - B.x, dz = z - B.z; if (dx * dx + dz * dz > 900) continue; var along = dx * B.s + dz * B.c, side = dx * B.c - dz * B.s; if (Math.abs(side) > B.w / 2 || Math.abs(along) > B.len / 2 + 3) continue; var k = Math.min(1, Math.abs(along) / (B.len / 2 + 3)); return B.y + (1 - k * k) * B.up; } return null; };
  /* floors, steps and ramps above the ground. y2 (optional) is the height at the far end, along the platform's own z */
  var CELL = 16, plat = new Map(), grid = new Map();
  function key(a, b) { return (a + 512) * 1024 + b + 512; }
  function put(M, c, x0, z0, x1, z1) { for (var a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (var b = Math.floor(z0 / CELL); b <= Math.floor(z1 / CELL); b++) { var k = key(a, b), L = M.get(k); if (L) L.push(c); else M.set(k, [c]); } }
  CL.ground = function (x, z, y) {
    var h = Math.max(CL.height(x, z), CL.WATER - 1.1), b = CL.bridgeAt(x, z); if (b != null && b > h - .4) h = Math.max(h, b);
    var L = plat.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); if (L) for (var i = 0; i < L.length; i++) { var p = L[i], dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz > p.r2) continue; var a = dx * p.c - dz * p.s, q = dx * p.s + dz * p.c; if (Math.abs(a) < p.hw && Math.abs(q) < p.hd) { var t = p.y2 == null ? p.y : p.y + (p.y2 - p.y) * (q / p.hd * .5 + .5); if (t > h && (y == null ? !p.high : t < y + 1.3)) h = t; } } return h;
  };
  CL.addPlatform = function (x, z, yaw, hw, hd, y, y2, high) { var p = { x: x, z: z, c: Math.cos(yaw), s: Math.sin(yaw), hw: hw, hd: hd, r2: hw * hw + hd * hd, y: y, y2: y2 == null ? null : y2, high: !!high }, R = Math.sqrt(p.r2); put(plat, p, x - R, z - R, x + R, z + R); return p; };
  CL.slope = function (x, z) { var e = 1.5; return Math.hypot(CL.height(x + e, z) - CL.height(x - e, z), CL.height(x, z + e) - CL.height(x, z - e)) / (2 * e); };
  CL.inBounds = function (x, z) { return Math.abs(x) < CL.BOUND && Math.abs(z) < CL.BOUND && CL.height(x, z) > -11; };

  /* ---------------------------------------------------------------- collision: circles + oriented boxes */
  CL.addCircle = function (x, z, r) { var c = { t: 0, x: x, z: z, r: r }; put(grid, c, x - r, z - r, x + r, z + r); return c; };
  /* top: how high it stands (the camera and anything flying may pass over it). lo: its underside, for things you can walk below */
  CL.addBox = function (x, z, hw, hd, yaw, top, lo) { var c = { t: 1, x: x, z: z, hw: hw, hd: hd, cs: Math.cos(yaw), sn: Math.sin(yaw), top: top == null ? null : top, lo: lo == null ? null : lo }, R = Math.hypot(hw, hd); put(grid, c, x - R, z - R, x + R, z + R); return c; };
  /* is this point inside a building? keeps the camera out of houses and castle walls */
  CL.camSolid = function (x, y, z) { var L = grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); if (!L) return false; for (var n = 0; n < L.length; n++) { var c = L[n]; if (c.t !== 1 || c.off || Math.min(c.hw, c.hd) < (c.top == null ? 1.4 : .5)) continue; var lx = (x - c.x) * c.cs - (z - c.z) * c.sn, lz = (x - c.x) * c.sn + (z - c.z) * c.cs; if (Math.abs(lx) < c.hw + .25 && Math.abs(lz) < c.hd + .25 && y < (c.top == null ? CL.height(c.x, c.z) + 6.5 : c.top) && (c.lo == null || y > c.lo)) return true; } return false; };
  CL.collide = function (p, r) {
    var x0 = Math.floor((p.x - r) / CELL), x1 = Math.floor((p.x + r) / CELL), z0 = Math.floor((p.z - r) / CELL), z1 = Math.floor((p.z + r) / CELL), hit = false, y = p.y;
    for (var a = x0; a <= x1; a++) for (var b = z0; b <= z1; b++) {
      var L = grid.get(key(a, b)); if (!L) continue;
      for (var n = 0; n < L.length; n++) {
        var c = L[n]; if (c.off || (c.top != null && y != null && y > c.top - .3) || (c.lo != null && y != null && y + 1.7 < c.lo)) continue;
        if (c.t === 0) { var dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 1e-4) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; hit = true; } }
        else {
          var lx = (p.x - c.x) * c.cs - (p.z - c.z) * c.sn, lz = (p.x - c.x) * c.sn + (p.z - c.z) * c.cs;
          var qx = Math.max(-c.hw, Math.min(c.hw, lx)), qz = Math.max(-c.hd, Math.min(c.hd, lz)), ex = lx - qx, ez = lz - qz, ed = Math.hypot(ex, ez);
          if (ed < r) {
            if (ed > 1e-4) { lx = qx + ex / ed * r; lz = qz + ez / ed * r; }
            else { var px = c.hw - Math.abs(lx), pz = c.hd - Math.abs(lz); if (px < pz) lx = Math.sign(lx || 1) * (c.hw + r); else lz = Math.sign(lz || 1) * (c.hd + r); }
            p.x = c.x + lx * c.cs + lz * c.sn; p.z = c.z - lx * c.sn + lz * c.cs; hit = true;
          }
        }
      }
    }
    return hit;
  };

  /* ---------------------------------------------------------------- ground cover: how much of what grows or lies where */
  var EL = PL.elms, BA = PL.barley, CI = PL.city;
  function woods(x, z) {
    var f = K.fbm2(x * .0062 + 20, z * .0062 - 5, 4), e = Math.max(Math.abs(x), Math.abs(z)), b = CL.biome(x, z);
    f += ss(380, 640, e) * .03 - ss(150, 0, dist(x, z, PL.village)) * .16 + ss(140, 40, dist(x, z, PL.thorn)) * .25 + b[1] * .22 + ss(430, 150, dist(x, z, EL)) * .16 - b[2] * .20 - b[3] * .10 - ss(560, 300, dist(x, z, CI)) * .16 - b[0] * .02; for (var k in PL) if (PL[k].kind === 'village') f -= ss(PL[k].r + 46, PL[k].r - 6, dist(x, z, PL[k])) * .16;
    return ss(.44, .56, f);
  }
  function clearOf(x, z, pad) { if (pad > -5 && CL.trackD(x, z) < 4.5) return false; for (var k in PL) if (k !== 'lake' && dist(x, z, PL[k]) < PL[k].r + pad) return false; return !CL.clearOf2 || CL.clearOf2(x, z, pad); }
  CL.woods = woods; CL.clearOf = clearOf; CL.paint = CL.paint || [];
  /* the crop fields round Barleywick: a tilted patchwork. 0 grass, 1 wheat, 2 ploughed, 3 lavender, 4 green crop */
  var FD = CL.FIELDS = { x: BA.x, z: BA.z, c: Math.cos(.28), s: Math.sin(.28), w: 62, d: 44, n: 16, t: new Uint8Array(256) };
  function fieldPlan() { var r = K.rng(808), n = FD.n; for (var j = 0; j < n; j++) for (var i = 0; i < n; i++) { var u = (i - n / 2 + .5) * FD.w, v = (j - n / 2 + .5) * FD.d, k = r(), ok = 1; for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) { var uu = u + a * FD.w * .45, vv = v + b * FD.d * .45, x = FD.x + uu * FD.c + vv * FD.s, z = FD.z - uu * FD.s + vv * FD.c; if (CL.height(x, z) < 2 || CL.slope(x, z) > .34 || CL.riverD(x, z) < 24 || dist(x, z, BA) < 66 || CL.biome(x, z)[2] < .35) ok = 0; } FD.t[j * n + i] = ok ? (k < .40 ? 1 : k < .55 ? 2 : k < .80 ? 3 : k < .9 ? 4 : 0) : 0; } }
  CL.field = function (x, z) { var dx = x - FD.x, dz = z - FD.z; if (dx * dx + dz * dz > 360000) return 0; var u = (dx * FD.c - dz * FD.s) / FD.w + FD.n / 2, v = (dx * FD.s + dz * FD.c) / FD.d + FD.n / 2, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= FD.n || j >= FD.n) return 0; var eu = Math.min(u - i, 1 - u + i) * FD.w, ev = Math.min(v - j, 1 - v + j) * FD.d; return Math.min(eu, ev) < 2.2 ? 0 : FD.t[j * FD.n + i]; };
  /* a rectangle walk over the ground grid */
  function over(x, z, r, f) { for (var j = Math.max(0, Math.ceil((z - r + HALF) / STEP)), j1 = Math.min(N, (z + r + HALF) / STEP); j <= j1; j++) for (var i = Math.max(0, Math.ceil((x - r + HALF) / STEP)), i1 = Math.min(N, (x + r + HALF) / STEP); i <= i1; i++) f(j * P + i, i * STEP - HALF, j * STEP - HALF); }

  function splats() {
    var A = new Uint8Array(P * P * 4), B = new Uint8Array(P * P * 4), G = new Uint8Array(P * P * 4), i, j, a, Q = (P + 1) / 2, C = 8, cw = N / C + 1, wc = new Float32Array(cw * cw), bc = new Float32Array(cw * cw * 4);
    for (j = 0; j < cw; j++) for (i = 0; i < cw; i++) { var X = i * C * STEP - HALF, Z = j * C * STEP - HALF; wc[j * cw + i] = woods(X, Z); var bb = CL.biome(X, Z); for (a = 0; a < 4; a++) bc[(j * cw + i) * 4 + a] = bb[a]; }                 // coarse, then stretched
    for (j = 0; j < P; j++) for (i = 0; i < P; i++) {
      a = j * P + i; var hx = (H[j * P + Math.min(N, i + 1)] - H[j * P + Math.max(0, i - 1)]) / (2 * STEP), hz = (H[Math.min(N, j + 1) * P + i] - H[Math.max(0, j - 1) * P + i]) / (2 * STEP), l = 1 / Math.sqrt(hx * hx + hz * hz + 1), h2 = (j >> 1) * Q + (i >> 1), dx = i & 1, dz = (j & 1) * Q, b4 = a * 4;
      A[b4] = 127.5 - hx * l * 127.5; A[b4 + 1] = 127.5 - hz * l * 127.5; A[b4 + 2] = (AO[h2] + AO[h2 + dx] + AO[h2 + dz] + AO[h2 + dx + dz]) >> 2; A[b4 + 3] = (FL[h2] + FL[h2 + dx] + FL[h2 + dz] + FL[h2 + dx + dz]) >> 2;
      var ci = Math.min(cw - 2, i / C | 0), cj = Math.min(cw - 2, j / C | 0), u = i / C - ci, v = j / C - cj, c0 = cj * cw + ci, w0 = (1 - u) * (1 - v), w1 = u * (1 - v), w2 = (1 - u) * v, w3 = u * v; B[b4 + 3] = 255 * (wc[c0] * w0 + wc[c0 + 1] * w1 + wc[c0 + cw] * w2 + wc[c0 + cw + 1] * w3);
      G[b4 + 1] = 255 * (bc[c0 * 4 + 2] * w0 + bc[c0 * 4 + 6] * w1 + bc[(c0 + cw) * 4 + 2] * w2 + bc[(c0 + cw) * 4 + 6] * w3); G[b4 + 2] = 255 * (bc[c0 * 4 + 1] * w0 + bc[c0 * 4 + 5] * w1 + bc[(c0 + cw) * 4 + 1] * w2 + bc[(c0 + cw) * 4 + 5] * w3); G[b4 + 3] = 255 * (bc[c0 * 4 + 3] * w0 + bc[c0 * 4 + 7] * w1 + bc[(c0 + cw) * 4 + 3] * w2 + bc[(c0 + cw) * 4 + 7] * w3);
      if (RD[a] < 6.5) { var n = K.noise2((i * STEP - HALF) * .22, (j * STEP - HALF) * .22); B[b4] = 255 * (1 - ss(1.6, 4.4, RD[a] + (n - .5) * 2.4)); }
    }
    function mud(p, r0, r1, k) { over(p.x, p.z, r1 + 2, function (a, x, z) { var v = (1 - ss(r0, r1, dist(x, z, p))) * k * (.55 + .45 * K.noise2(x * .22, z * .22)) * 255; if (v > B[a * 4 + 2]) B[a * 4 + 2] = Math.min(255, v); }); }
    function pave(p, r0, r1, rough) { over(p.x, p.z, r1 + 4, function (a, x, z) { var v = (1 - ss(r0, r1, dist(x, z, p) + (rough ? (K.fbm2(x * .3, z * .3, 2) - .5) * rough : 0))) * 255; if (v > B[a * 4 + 1]) B[a * 4 + 1] = v; }); }
    mud(PL.crypt, 15, 44, .75); mud(PL.camp, 14, 32, .9); mud(PL.thorn, 14, 34, .55); mud(PL.salt, 15, 32, .6); mud(PL.eyrie, 34, 50, 1.3); mud(PL.banners, 30, 60, .8); mud(PL.hrim, 20, 42, .5);
    pave(PL.village, 13, 18, 4); pave(PL.castle, PL.castle.r - 4, PL.castle.r - 1, 0); if (CL.trod) over(PL.village.x, PL.village.z, 80, function (a, x, z) { B[a * 4 + 2] = Math.max(B[a * 4 + 2], Math.min(255, CL.trod(x, z) * 255 * (.55 + .45 * K.noise2(x * .22, z * .22)))); });
    CL.paint.forEach(function (q) { if (q.mud) mud(q, q.r * .4, q.r + (q.w || 4), q.mud); if (q.pave) pave(q, q.r, q.r + (q.w || 2), q.rough || 0); });
    /* the capital: cobbled streets, worn yards, a few green corners */
    var CT = CL.CITY, st = stampOver(CT); over(CI.x, CI.z, 262, function (a, x, z) { var d = st(x, z), n = K.noise2(x * .22, z * .22), b4 = a * 4, isIn = CT.inside(x, z), q = (1 - ss(-.4, 1.1, d + (n - .5) * .9)) * 255; if (q > B[b4 + 1]) B[b4 + 1] = q; if (isIn) { var hl = ss(100, 74, Math.hypot(x - CT.hill.x, z - CT.hill.z)), yard = (1 - ss(5, 13, d + (n - .5) * 5)) * .8; B[b4 + 2] = Math.max(B[b4 + 2], 255 * yard * (1 - hl)); B[b4 + 3] = 0; } });
    for (a = 0; a < P * P; a++) { b4 = a * 4; var h = H[a]; if (h < .55) continue; var nx = A[b4] / 127.5 - 1, nz = A[b4 + 1] / 127.5 - 1, ny = Math.sqrt(Math.max(.01, 1 - nx * nx - nz * nz)), m = Math.max(0, 1 - B[b4] / 90) * Math.max(0, 1 - B[b4 + 1] / 60) * Math.max(0, 1 - B[b4 + 2] / 190) * (1 - B[b4 + 3] / 255 * .72) * (1 - ss(.42, .75, 1 / ny - 1)) * ss(.55, 1.5, h);
      if (m > 0) { i = a % P; j = (a - i) / P; var z = j * STEP - HALF, x = i * STEP - HALF; if (z < -780) m *= 1 - bc[(Math.min(cw - 1, j / C | 0) * cw + Math.min(cw - 1, i / C | 0)) * 4]; if (G[b4 + 1] > 20 && CL.field(x, z)) m *= CL.field(x, z) === 4 ? .8 : 0; } G[b4] = 255 * m; }
    return { A: A, B: B, G: G };
  }
  function stampOver(CT) { var L = CT.streets.map(function (s) { var l = s.p.slice(); l.w = s.w / 2; return l; }), F = stamp(L, 16); return function (x, z) { var d = bil(F, P, HALF, STEP, x, z); for (var i = 0; i < CT.squares.length; i++) d = Math.min(d, Math.hypot(x - CT.squares[i].x, z - CT.squares[i].z) - CT.squares[i].r); return d; }; }
  function tex8(d, n, near) { var t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.UnsignedByteType); if (near) t.minFilter = t.magFilter = THREE.NearestFilter; else { t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; } t.needsUpdate = true; return t; }
  function hfTex(A, n) { var d = new Uint16Array(n * n); for (var i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(A[i]); var t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
  function fTex(A, n) { var t = new THREE.DataTexture(A, n, n, THREE.RedFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.internalFormat = 'R32F'; t.needsUpdate = true; return t; }

  /* one ground material. inner: painted splats. outer: everything from slope, height and water flow */
  CL.embU = { value: 1 };
  function groundMat(tA, tB, half, outer, tH, step, tC) {
    var m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 1 }), n = half * 2 / (outer ? OP : P), res = outer ? OP : P;
    return ML.patch(m, 'ground' + (outer ? 'O' : 'I'), function (sh) {
      ML.bind(sh, { uEmb: CL.embU, uGA: { value: tA }, uGB: { value: tB }, uHT: { value: tH }, uCrop: { value: tC }, uLamp: ML.U.uLamp });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; attribute vec3 aTile; uniform highp sampler2D uHT;')
        .replace('#include <beginnormal_vertex>', 'vec2 tw = aTile.xy + position.xz*' + step.toFixed(1) + '; ivec2 tc = clamp(ivec2((tw + ' + half.toFixed(1) + ')/' + step.toFixed(1) + ' + .5), ivec2(0), ivec2(' + (res - 1) + ')); vec3 objectNormal = vec3(0., 1., 0.);')
        .replace('#include <begin_vertex>', 'vec3 transformed = vec3(tw.x, texelFetch(uHT, tc, 0).r - position.y*aTile.z, tw.y);').replace('#include <project_vertex>', 'vW = transformed;\n#include <project_vertex>');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + (outer ? '#define OUTER\n' : '') + ML.GLSL + [
        '', 'vec2 vh2(vec2 p){ p = vec2(dot(p, vec2(127.1,311.7)), dot(p, vec2(269.5,183.3))); return fract(sin(p)*43758.5453); } float crack(vec2 p){ vec2 n = floor(p), f = p-n, mr = vec2(0.); float md = 8.; for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++){ vec2 g = vec2(float(i),float(j)), r = g+vh2(n+g)*.8+.1-f; float d = dot(r,r); if (d<md){ md = d; mr = r; } } float e = 8.; for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++){ vec2 g = vec2(float(i),float(j)), r = g+vh2(n+g)*.8+.1-f; if (dot(mr-r,mr-r) > 1e-4) e = min(e, dot(.5*(mr+r), normalize(r-mr))); } return e; }', 'varying vec3 vW; uniform sampler2D uGA, uGB, uCrop; uniform float uTime, uEmb, uLamp;',
        'void lay(float L, vec2 p, vec2 dx, vec2 dy, out vec4 a, out vec2 n){ a = textureGrad(uMA, vec3(p, L), dx, dy); n = textureGrad(uMN, vec3(p, L), dx, dy).xy*2.-1.; }',
        'void lay2(float L, vec2 w, vec2 dx, vec2 dy, float s, float mixer, out vec4 a, out vec2 n){ vec4 b; vec2 o; lay(L, w*s, dx*s, dy*s, a, n); mat2 R = mat2(.8,.6,-.6,.8); lay(L, R*w*s*.37+.3, R*dx*s*.37, R*dy*s*.37, b, o); a = mix(a, b, mixer); n = mix(n, o*R, mixer); }',
        'void over(inout vec4 A, inout vec2 N, inout float R, vec4 b, vec2 n, float r, float w){ float k = clamp((w*1.6 + b.a*.55 - A.a*.55 - .3)*2.6 + (w-.5)*.6, 0., 1.)*smoothstep(0., .06, w); k = mix(k, 1., smoothstep(.93, 1., w)); A = mix(A, b, k); N = mix(N, n, k); R = mix(R, r, k); }'].join('\n'))
        .replace('#include <color_fragment>', [
          'vec2 gu = (vW.xz + ' + half.toFixed(1) + ')/' + (2 * half).toFixed(1) + '*' + ((res - 1) / res).toFixed(6) + ' + ' + (.5 / res).toFixed(7) + '; vec4 ga = texture2D(uGA, gu);',
          'vec3 gn = vec3(ga.r*2.-1., 0., ga.g*2.-1.); gn.y = sqrt(max(.02, 1.-gn.x*gn.x-gn.z*gn.z)); float sl = 1.-gn.y, flo = ga.a, gao = ga.b; vec2 w = vW.xz, dx = dFdx(w), dy = dFdy(w); float cd = length(vW-cameraPosition), y = vW.y;',
          '#ifdef OUTER', '{ float am = smoothstep(60., 260., y)*(1.-smoothstep(5200., 9000., cd)*.6); vec2 e1 = vec2(16., 0.), e2 = vec2(5.5, 0.), g1 = vec2(mfb((w-e1)*.0052)-mfb((w+e1)*.0052), mfb((w-e1.yx)*.0052)-mfb((w+e1.yx)*.0052)), g2 = vec2(mfb((w-e2)*.019)-mfb((w+e2)*.019), mfb((w-e2.yx)*.019)-mfb((w+e2.yx)*.019)); gn = normalize(gn + vec3(g1.x, 0., g1.y)*3.4*am + vec3(g2.x, 0., g2.y)*1.7*am*(1.-smoothstep(1500., 4200., cd))); sl = 1.-gn.y; }', '#endif',
          'float nb = mfb(w*.012), nm = mfb(w*.07+9.), nf = mix(mvn(w*.9), .5, smoothstep(60.,420.,cd)); nm = mix(nm, nb*.6+.2, smoothstep(900.,3600.,cd)); vec4 bio = mBio(w);',
          '#ifdef OUTER', 'float wood = smoothstep(.40, .56, mfb(w*.0062+20.)+.10)*smoothstep(330., 210., y+nm*70.)*smoothstep(.46,.26,sl); vec4 gb = vec4(0., 0., 0., wood);', '#else', 'vec4 gb = texture2D(uGB, gu);', '#endif',
          'vec3 embers = vec3(0.); vec4 A, b; vec2 Nn, bn; float Ro = .95; float far = smoothstep(14., 90., cd);',
          'lay2(ML_GRASS, w, dx, dy, .42, mix(.35, .75, far), A, Nn); Nn *= .8; { vec3 lush = vec3(.72,.88,.42), dry = vec3(1.30,1.06,.62), deep = vec3(.46,.64,.31); vec3 t = mix(lush, dry, smoothstep(.42,.68,nb+nm*.25-.1)); t = mix(t, deep, smoothstep(.5,.75,nm)*.5+flo*.35); t = mix(t, vec3(1.55,1.18,.50), bio.z*.75); t = mix(t, vec3(.55,1.25,1.05)*(.8+.5*nm), bio.y*.85); t = mix(t, mix(vec3(.9,.85,.5), vec3(1.05,.62,1.0), smoothstep(.40,.62,nm)), bio.w*.75); A.rgb *= t*(.86+.3*nf); }',
          '#ifndef OUTER', 'float crop = 0.; if (bio.z > .02) { vec2 fp = w-vec2(' + FD.x.toFixed(1) + ',' + FD.z.toFixed(1) + '); fp = vec2(fp.x*' + FD.c.toFixed(5) + '-fp.y*' + FD.s.toFixed(5) + ', fp.x*' + FD.s.toFixed(5) + '+fp.y*' + FD.c.toFixed(5) + '); vec2 fc = fp/vec2(' + FD.w.toFixed(1) + ',' + FD.d.toFixed(1) + ')+' + (FD.n / 2).toFixed(1) + ', fi = floor(fc), fe = min(fc-fi, 1.-fc+fi)*vec2(' + FD.w.toFixed(1) + ',' + FD.d.toFixed(1) + '); if (fi.x >= 0. && fi.y >= 0. && fi.x < 16. && fi.y < 16.) { float ty = floor(texelFetch(uCrop, ivec2(fi), 0).r*255.+.5), ed = smoothstep(1.6, 2.6, min(fe.x, fe.y)+(nf-.5)*.8)*step(.5, ty); float row = .5+.5*sin(fp.y*3.9), rf = 1.-smoothstep(60., 260., cd); row = mix(.5, row, rf); vec3 cc = ty < 1.5 ? mix(vec3(.30,.19,.05), vec3(.62,.42,.11), row)*(.8+.4*nf) : ty < 2.5 ? mix(vec3(.045,.028,.016), vec3(.115,.072,.042), row) : ty < 3.5 ? mix(vec3(.05,.06,.025), vec3(.30,.16,.42), smoothstep(.25,.7,row)) : mix(vec3(.05,.045,.02), vec3(.11,.19,.045), row); A.rgb = mix(A.rgb, cc*(.75+.5*A.a), ed); Nn += vec2(0., cos(fp.y*3.9)*.5*rf)*ed; crop = ed; } }', '#endif',
          'float wl = gb.a*(1.-bio.x*.9)*(1.-smoothstep(.16,.34,sl)); if (wl > .01) { lay2(ML_LITTER, w, dx, dy, .38, far*.6+.2, b, bn); over(A, Nn, Ro, b*vec4(mix(vec3(.95,.86,.72), vec3(.85,1.25,1.15), bio.y*.8),1.), bn, .95, wl*.92*(.75+.5*nm)); }',
          'float dg = max(gb.b, smoothstep(.62,.95,flo)*.8*(1.-wl*.5)); if (dg > .01) { lay2(ML_DIRT, w, dx, dy, .40, far*.6, b, bn); over(A, Nn, Ro, b*vec4(vec3(.95,.88,.80),1.), bn, .94, dg); }',
          'float rs = smoothstep(.10,.24, sl+(nm-.5)*.14 + smoothstep(230.,430.,y)*.10); if (rs > .01) { vec3 al, nd; float h; float cl = sl > .3 ? ML_CLIFF : ML_ROCK; mlTri(cl, vW, gn, .13, al, nd, h); float mf = smoothstep(50.,320.,cd); if (mf > .01) { vec3 al2, nd2, al3, nd3; float h2, h3; mlTri(cl, vW, gn, .017, al2, nd2, h2); mlTri(ML_ROCK, vW.zyx, gn.zyx, .0083, al3, nd3, h3); al2 = al2*(.45+1.1*h3)*(.72+.55*mvn(vec2(y*.045+nb*7., nm*3.))); al = mix(al, al2, mf); nd = mix(nd, nd2*.6+nd3.zyx*1.0, mf); h = mix(h, h2*.5+h3*.5, mf); } float st = .82+.3*mvn(vec2(y*.28+nm*5., nb*6.)); al *= vec3(1.0,.95,.88)*st; al = mix(al, al*vec3(.72,.85,.5), smoothstep(.55,.8,nm)*smoothstep(.45,.2,sl)*.6); float k = clamp((rs*1.7+h*.5-A.a*.5-.35)*2.2, 0., 1.); A = mix(A, vec4(al, h), k); Nn *= 1.-k; gn = normalize(gn + (nd-gn*dot(nd,gn))*k*1.1); Ro = mix(Ro, .86, k); }',
          'float sea = smoothstep(900., 1100., w.x)*smoothstep(-200., 0., w.y)+smoothstep(700.,900.,w.y+w.x-1000.)*smoothstep(560.,700.,w.x); float sa = smoothstep(mix(1.5,3.4,clamp(sea,0.,1.)),.35, y+(nm-.5)*1.4); if (sa > .01) { lay2(ML_SAND, w, dx, dy, .4, far*.5, b, bn); { vec4 g3; vec2 n3; lay(ML_GRAVEL, w*.45, dx*.45, dy*.45, g3, n3); float gq = smoothstep(.40,.62,nm+(g3.a-b.a)*.25); b = mix(b, g3, gq); bn = mix(bn, n3, gq); } float wet = smoothstep(.45,.0,y); b.rgb *= mix(vec3(1.), vec3(.42,.40,.36), wet); over(A, Nn, Ro, b, bn, mix(.9,.35,wet), sa); }',
          '#ifndef OUTER',
          'if (gb.r > .01) { lay2(ML_DIRT, w, dx, dy, .36, far*.6, b, bn); vec4 g; vec2 gn2; lay(ML_GRAVEL, w*.5, dx*.5, dy*.5, g, gn2); float gm = smoothstep(.42,.62,nm); b = mix(b*vec4(vec3(1.08,.98,.86),1.), g*vec4(vec3(1.05,.97,.86),1.), gm*.7); bn = mix(bn, gn2, gm*.7); over(A, Nn, Ro, b, bn, .92, gb.r); }',
          'if (gb.g > .01) { lay(ML_COBBLE, w*.5, dx*.5, dy*.5, b, bn); b.rgb *= vec3(1.02,.97,.90)*(.8+.35*nf); { vec4 sb; vec2 sn2; lay(ML_FLAG, w*.36, dx*.36, dy*.36, sb, sn2); sb.rgb *= vec3(1.12,1.02,.86); float cw = 1.-smoothstep(236., 246., length(w-vec2(' + CI.x.toFixed(1) + ',' + CI.z.toFixed(1) + '))); b = mix(b, vec4(sb.rgb*(.72+.35*nm), sb.a), cw*smoothstep(.47,.53,mvx(floor(w*.105+vec2(mvn(w*.02)*3.))*7.1)*.4+smoothstep(38.,30.,length(w-vec2(' + (CI.x + 10).toFixed(1) + ',' + (CI.z - 4).toFixed(1) + ')))*.6)); bn = mix(bn, sn2, .8*cw); } over(A, Nn, Ro, b, bn*1.2, .78, gb.g); }',
          'float ed = length(w-vec2('+PL.eyrie.x.toFixed(1)+','+PL.eyrie.z.toFixed(1)+')), ash = smoothstep(56., 26., ed+(nm-.5)*34.); if (ash > .01) { A.rgb = mix(A.rgb, vec3(dot(A.rgb, vec3(.33)))*vec3(.50,.46,.45)+.006, ash); vec2 cw = w+vec2(mvn(w*.7), mvn(w*.7+7.))*1.1; float ck = crack(cw*.17), gate = smoothstep(.42,.68,mvn(w*.085+4.)); float hot = smoothstep(.030*gate+.002, .003, ck)*gate*ash*smoothstep(44., 20., ed); A.rgb *= 1.-hot*.8; embers = vec3(2.0,.36,.035)*uEmb*hot*(.45+.55*mvn(w*.5+uTime*.12))*(1.-uWet*.5); Ro = mix(Ro, .8, ash); }',
          'if (bio.y > .02) { float gp = smoothstep(.66,.86,mvn(w*.33+uTime*.012))*smoothstep(.5,.7,nm)*bio.y; embers += vec3(.05,.62,.48)*gp*(.03+uLamp*.42); }', '#endif',
          'float sn = smoothstep(250.,350., y+(nm-.5)*170.+(nb-.5)*120.-sl*150.)*smoothstep(.50,.27,sl+(nf-.5)*.10+(nm-.5)*.22-A.a*.14); sn = max(sn, smoothstep(520.,760.,y+(nb-.5)*200.)*smoothstep(.75,.5,sl)*.8); sn = max(sn, max(uSnow, bio.x)*(1.-smoothstep(.34,.62,sl+(nf-.5)*.14-A.a*.10))); \n#ifndef OUTER\n sn *= 1.-gb.g*.75-gb.r*.55; { float iced = 1.-smoothstep(' + (CL.ICE.r - 3).toFixed(1) + ',' + (CL.ICE.r + 9).toFixed(1) + ', length(w-vec2(' + CL.ICE.x.toFixed(1) + ',' + CL.ICE.z.toFixed(1) + '))+(nm-.5)*9.); sn *= 1.-iced*.7; }\n#endif\n if (sn > .01) { lay2(ML_SNOW, w, dx, dy, .2, .5, b, bn); over(A, Nn, Ro, vec4(b.rgb*1.05, b.a), bn*.6, .62, sn); }',
          'float pud = uWet*smoothstep(.52,.36,A.a)*smoothstep(.05,.01,sl)*smoothstep(.45,.6,nm+gb.r*.2)*(1.-bio.x); A.rgb *= 1.-uWet*.38; Ro = mix(Ro*(1.-uWet*.35), .05, pud); Nn *= 1.-pud;',
          'float cav = mix(1., .52+.62*A.a, 1.-far*.6); diffuseColor.rgb = A.rgb*cav*mix(.62, 1., gao);',
          'float nd2 = 1.-smoothstep(60., 220., cd); vec3 wn = normalize(gn + vec3(Nn.x, 0., Nn.y)*nd2*1.15);'].join('\n'))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(Ro, .04, 1.);')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += embers;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix*vec4(wn, 0.)).xyz);')
        .replace('#include <aomap_fragment>', 'float gA = gao*mix(.75, 1., cav); reflectedLight.indirectDiffuse *= gA; reflectedLight.indirectSpecular *= gA*gA;')
        .replace(/ML_([A-Z]+)/g, function (_, n) { return ML.id[n.toLowerCase()].toFixed(1); });
    });
  }
  /* the land itself: one flat patch per level of detail, drawn many times and lifted by the height picture. Skirts hide the joins */
  function patchGeo(cells, k) {
    var c = cells / k, w = c + 1, pos = [], ix = [], i, j; for (j = 0; j < w; j++) for (i = 0; i < w; i++) pos.push(i * k, 0, j * k);
    for (j = 0; j < c; j++) for (i = 0; i < c; i++) { var a = j * w + i; if ((i + j) & 1) ix.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); else ix.push(a, a + w, a + w + 1, a, a + w + 1, a + 1); }
    [[0, 1, 0, 0], [1, 0, 0, 0], [0, 1, c, 0], [1, 0, 0, c]].forEach(function (e, s) { var p0 = -1; for (var t = 0; t < w; t++) { var u = e[2] + e[0] * t, v = e[3] + e[1] * t, top = v * w + u, b = pos.length / 3; pos.push(u * k, 1, v * k); if (t) { var pt = top - (e[1] ? w : 1); if (s === 0 || s === 3) ix.push(pt, p0, top, top, p0, b); else ix.push(pt, top, p0, top, b, p0); } p0 = b; } });
    var g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); return g;
  }
  function Patches(scene, mat, A, P, half, st, cells, lods, skirt, skip) {
    var T = cells * st, n = Math.round(half * 2 / T), tiles = [], fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sp = new THREE.Sphere(), L = lods.map(function (l) {
      var g = patchGeo(cells, l.k), at = new THREE.InstancedBufferAttribute(new Float32Array(n * n * 3), 3); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aTile', at); g.instanceCount = 0; var m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.name = 'ground'; m.userData.noCull = true; m.userData.lod = false; scene.add(m); return { m: m, a: at.array, at: at, d: l.d, sk: skirt * l.k };
    });
    for (var j = 0; j < n; j++) for (var i = 0; i < n; i++) { var x = -half + (i + .5) * T, z = -half + (j + .5) * T; if (skip && Math.max(Math.abs(x), Math.abs(z)) < skip) continue; var lo = 1e9, hi = -1e9; for (var b = 0; b <= cells; b += 2) for (var a = 0; a <= cells; a += 2) { var h = A[(j * cells + b) * P + i * cells + a]; if (h < lo) lo = h; if (h > hi) hi = h; } tiles.push({ x: x, z: z, lo: lo, hi: hi }); }
    return function (cam) {
      pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm); var i, k, cx = cam.position.x, cz = cam.position.z, c = L.map(function () { return 0; });
      for (i = 0; i < tiles.length; i++) { var t = tiles[i], hh = (t.hi - t.lo) / 2; sp.center.set(t.x, t.lo + hh, t.z); sp.radius = Math.hypot(T * .7072, hh + 6); if (!fr.intersectsSphere(sp)) continue; var d = Math.max(Math.abs(cx - t.x), Math.abs(cz - t.z)) - T / 2; for (k = 0; k < L.length - 1 && d > L[k].d; k++); var q = L[k], o = c[k]++ * 3; q.a[o] = t.x - T / 2; q.a[o + 1] = t.z - T / 2; q.a[o + 2] = q.sk; }
      for (k = 0; k < L.length; k++) { L[k].m.geometry.instanceCount = c[k]; L[k].m.visible = c[k] > 0; L[k].at.updateRange.count = c[k] * 3; L[k].at.needsUpdate = true; }
    };
  }

  /* ---------------------------------------------------------------- rocks: noise-carved boulders */
  function boulder(seed, detail, flat) {
    var g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new V3(), r = K.rng(seed), cuts = []; for (var i = 0; i < 9; i++) cuts.push([new V3(r() - .5, (r() - .5) * .8, r() - .5).normalize(), .62 + r() * .3]);
    for (i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); var d = 1; cuts.forEach(function (c) { var q = v.dot(c[0]); if (q > 0) d = Math.min(d, c[1] / q); }); var n = K.fbm2(v.x * 2.3 + seed, v.z * 2.3 + v.y * 1.7, 3) - .5, n2 = K.fbm2(v.x * 7 + v.y * 5, v.z * 7 + seed, 2) - .5; v.multiplyScalar(d * (1 + n * .22 + n2 * .10)); v.y *= flat; p.setXYZ(i, v.x, v.y, v.z); }
    g = K.weld ? g : g; var idx = {}, keys = [], pos = [], ix = []; for (i = 0; i < p.count; i++) { var k = p.getX(i).toFixed(3) + p.getY(i).toFixed(3) + p.getZ(i).toFixed(3); if (idx[k] === undefined) { idx[k] = pos.length / 3; pos.push(p.getX(i), p.getY(i), p.getZ(i)); } ix.push(idx[k]); }
    var o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(ix); o.computeVertexNormals(); return o;
  }
  CL.boulder = boulder;
  /* small plants, modelled leaf by leaf. The colour attribute carries the paint, wind bends by height */
  function plant(items) { return K.merge(items); }
  function leafStrip(len, w, bend, seg, yaw, tilt, cols) {
    var p = [], ix = [], c = [], n = []; for (var i = 0; i <= seg; i++) { var t = i / seg, ww = w * Math.sin(Math.PI * Math.min(1, t * .85 + .12)) * (i === seg ? 0 : 1), a = tilt + bend * t, y = 0, r = 0; for (var k = 0; k < i; k++) { var aa = tilt + bend * (k + .5) / seg; y += Math.cos(aa) * len / seg; r += Math.sin(aa) * len / seg; } var cs = Math.cos(yaw), sn = Math.sin(yaw); [-1, 1].forEach(function (s) { p.push(cs * s * ww + sn * r, y + Math.abs(s) * 0, -sn * s * ww + cs * r); n.push(sn * -Math.cos(a) * .5, .8, cs * -Math.cos(a) * .5); var q = cols[0].clone().lerp(cols[1], t); c.push(q.r, q.g, q.b); }); if (i) { var b = i * 2; ix.push(b - 2, b - 1, b, b, b - 1, b + 1); } }
    return { p: p, n: n, c: c, ix: ix };
  }
  function weave(parts) { var P2 = [], N2 = [], C2 = [], I2 = []; parts.forEach(function (s) { var b = P2.length / 3; P2 = P2.concat(s.p); N2 = N2.concat(s.n); C2 = C2.concat(s.c); s.ix.forEach(function (i) { I2.push(i + b); }); }); var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N2, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C2, 3)); g.setIndex(I2); return g; }
  var C = function (h) { return ML.col(h); };
  function fern(r) { var L = []; for (var i = 0; i < 9; i++) { var yaw = i / 9 * 6.28 + r() * .4, len = .55 + r() * .3; L.push(leafStrip(len, .018, 1.5, 6, yaw, .35, [C(0x33401a), C(0x5a7a2c)])); for (var k = 1; k < 9; k++) { var t = k / 9.5, a = .35 + 1.5 * t * .5, y = Math.cos(a) * len * t, rr = Math.sin(a) * len * t, l = .16 * Math.sin(Math.PI * (t * .85 + .15)); [-1, 1].forEach(function (s) { var q = leafStrip(l * 1.3, .020, .5, 2, yaw + s * 1.25, 1.25, [C(0x4c6e26), C(0x7a9c3c)]); for (var m = 0; m < q.p.length; m += 3) { q.p[m] += Math.sin(yaw) * rr; q.p[m + 1] += y; q.p[m + 2] += Math.cos(yaw) * rr; } L.push(q); }); } } return weave(L); }
  function flower(r, col, heart, petals, tall, size) { var L = []; for (var f = 0; f < 5; f++) { var x = (r() - .5) * .5, z = (r() - .5) * .5, h = tall * (.7 + r() * .5), lean = r() * .35, yaw = r() * 6.28, s = leafStrip(h, .006, .25, 3, yaw, lean, [C(0x3a5220), C(0x5c7c30)]), hx = 0, hy = 0; for (var k = 0; k < 3; k++) { var a = lean + .25 * (k + .5) / 3; hy += Math.cos(a) * h / 3; hx += Math.sin(a) * h / 3; } L.push(shift(s, x, 0, z)); for (k = 0; k < 2; k++) L.push(shift(leafStrip(h * .6, .016, .9, 3, r() * 6.28, .5, [C(0x46602a), C(0x6c8c38)]), x, 0, z)); var X = x + Math.sin(yaw) * hx, Z = z + Math.cos(yaw) * hx; for (k = 0; k < petals; k++) L.push(shift(leafStrip(size, size * .42, .5, 2, k / petals * 6.28, .95, [C(heart).lerp(C(col), .35), C(col)]), X, hy, Z)); L.push(shift(leafStrip(size * .4, size * .25, 0, 2, 0, 0, [C(heart), C(heart)]), X, hy, Z)); } return weave(L); }
  function shift(s, x, y, z) { for (var m = 0; m < s.p.length; m += 3) { s.p[m] += x; s.p[m + 1] += y; s.p[m + 2] += z; } return s; }
  function reeds(r) { var L = []; for (var i = 0; i < 26; i++) { var x = (r() - .5) * .9, z = (r() - .5) * .9, h = 1.1 + r() * .9; L.push(shift(leafStrip(h, .016, .35 + r() * .5, 4, r() * 6.28, r() * .2, [C(0x4a5a26), C(0x9a9a50)]), x, 0, z)); if (i % 5 === 0) { var s = shift(leafStrip(h * .95, .007, .05, 2, 0, 0, [C(0x6a6a38), C(0x7a7040)]), x, 0, z); L.push(s); for (var k = 0; k < 4; k++) L.push(shift(leafStrip(.2, .022, 0, 2, k * .8, 0, [C(0x4a2e18), C(0x5a3a20)]), x, h * .9, z)); } } return weave(L); }
  CL.leafStrip = leafStrip; CL.weave = weave; CL.shiftLeaf = shift;
  function plantMat(glow) {
    var m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, side: THREE.DoubleSide }); var W = K.Wind.uniforms;
    return ML.patch(m, 'plant' + (glow || 0), function (sh) { Object.assign(sh.uniforms, W, { uLamp: ML.U.uLamp }); if (glow) sh.fragmentShader = 'uniform float uLamp;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb*' + glow.toFixed(2) + '*(.12+uLamp);'); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWindT, uWindStr, uWindGust; uniform vec2 uWindDir;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n{ vec3 ro = instanceMatrix[3].xyz; float k = position.y*position.y*.35; float g = sin(uWindT*1.7+ro.x*.35+ro.z*.27)*.6+sin(uWindT*3.9+ro.x*1.3)*.25+.4; transformed.xz += uWindDir*g*uWindStr*k; }\n#endif');
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 geometryNormal = normal;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\n reflectedLight.directDiffuse += directionalLights[0].color*diffuseColor.rgb*(.18+.5*pow(clamp(dot(normalize(vViewPosition), -directionalLights[0].direction), 0., 1.), 3.));\n#endif'); });
  }



  CL.Land = function (scene, renderer, sky, sun) {
    CL.openLand(); var tier = K.stage.tier, land = {}, rnd = K.rng(1187); CL.H = H; CL.HP = P;
    if (CL.beforeLand) CL.beforeLand(); fieldPlan(); var i, j, a, q;
    var sp = splats(), hT32 = fTex(H, P), cropT = tex8((function () { var d = new Uint8Array(1024); for (var i = 0; i < 256; i++) d[i * 4] = FD.t[i]; return d; })(), 16, true), gm = groundMat(tex8(sp.A, P), tex8(sp.B, P), HALF, false, hT32, STEP, cropT);
    var OD = new Uint8Array(OP * OP * 4); for (j = 0; j < OP; j++) for (i = 0; i < OP; i++) { q = j * OP + i; var hx = (OH[j * OP + Math.min(OP - 1, i + 1)] - OH[j * OP + Math.max(0, i - 1)]) / 32, hz = (OH[Math.min(OP - 1, j + 1) * OP + i] - OH[Math.max(0, j - 1) * OP + i]) / 32, l = 1 / Math.hypot(hx, hz, 1); OD[q * 4] = 127.5 - hx * l * 127.5; OD[q * 4 + 1] = 127.5 - hz * l * 127.5; OD[q * 4 + 2] = OA[q]; OD[q * 4 + 3] = OF[q]; }
    var low = tier === 'low', om = groundMat(tex8(OD, OP), cropT, OHALF, true, fTex(OH, OP), OSTEP, cropT);
    var inner = Patches(scene, gm, H, P, HALF, STEP, 50, [{ k: 1, d: low ? 90 : 240 }, { k: 2, d: low ? 260 : 700 }, { k: 5, d: 1500 }, { k: 10, d: 1e9 }], 1.4), outer = Patches(scene, om, OH, OP, OHALF, OSTEP, 20, [{ k: 1, d: 1500 }, { k: 2, d: 3000 }, { k: 4, d: 1e9 }], 26, HALF);

    /* water: one level for river, lakes and sea; depth, sky, hills and sun all in it */
    var FN = 256, flow = new Uint8Array(FN * FN * 4), RL = CL.riverLine; for (j = 0; j < FN; j++) for (i = 0; i < FN; i++) {
      var x = -HALF + (i + .5) * 2 * HALF / FN, z = -HALF + (j + .5) * 2 * HALF / FN, bd = CL.riverD(x, z), fx = 0, fz = 0; a = (j * FN + i) * 4;
      if (bd < 62) { var bb = 1e9; for (q = 0; q < RL.length - 1; q++) { var d = Math.hypot(x - RL[q][0], z - RL[q][1]); if (d < bb) { bb = d; var dx = RL[q + 1][0] - RL[q][0], dz = RL[q + 1][1] - RL[q][1], dl = Math.hypot(dx, dz) || 1; fx = dx / dl; fz = dz / dl; } } }
      var str = (1 - ss(25, 60, bd)) * (1 - .8 * (1 - ss(35, 70, dist(x, z, PL.lake)))) + .06; flow[a] = 127.5 + fx * str * 127; flow[a + 1] = 127.5 + fz * str * 127; flow[a + 2] = x > 480 && (x > 1000 || z > 900) ? 255 * ss(26, -22, CL.inland(x, z)) : 0; flow[a + 3] = 255; }
    var fT = new THREE.DataTexture(flow, FN, FN, THREE.RGBAFormat); fT.minFilter = fT.magFilter = THREE.LinearFilter; fT.needsUpdate = true;
    var WN = 256, wn = new Float32Array(WN * WN), wd = new Uint8Array(WN * WN * 4), wr = K.rng(31), waves = []; for (i = 0; i < 46; i++) { var kx = Math.round((wr() - .5) * 26), kz = Math.round((wr() - .5) * 26), km = Math.hypot(kx, kz); if (km < 1.5) continue; waves.push([kx, kz, wr() * 6.28, 1 / Math.pow(km, 1.25)]); }
    for (j = 0; j < WN; j++) for (i = 0; i < WN; i++) { var hh = 0; for (q = 0; q < waves.length; q++) { var w = waves[q]; hh += Math.sin((i * w[0] + j * w[1]) / WN * 6.2831853 + w[2]) * w[3]; } wn[j * WN + i] = hh; }
    for (j = 0; j < WN; j++) for (i = 0; i < WN; i++) { a = j * WN + i; var gx = wn[j * WN + (i + 1) % WN] - wn[j * WN + (i + WN - 1) % WN], gz = wn[((j + 1) % WN) * WN + i] - wn[((j + WN - 1) % WN) * WN + i]; wd[a * 4] = 127.5 + gx * 190; wd[a * 4 + 1] = 127.5 + gz * 190; wd[a * 4 + 2] = 127.5 + wn[a] * 40; wd[a * 4 + 3] = 255; }
    var wT = new THREE.DataTexture(wd, WN, WN, THREE.RGBAFormat); wT.wrapS = wT.wrapT = THREE.RepeatWrapping; wT.minFilter = THREE.LinearMipmapLinearFilter; wT.magFilter = THREE.LinearFilter; wT.generateMipmaps = true; wT.anisotropy = 8; wT.needsUpdate = true;
    var WU = { uLmT: ML.U.uLmT, uLmC: ML.U.uLmC, uLmK: ML.U.uLmK, uHt: { value: hfTex(H, P) }, uHo: { value: hfTex(OH, OP) }, uFlow: { value: fT }, uWN: { value: wT }, uA: sky.S.uA, uB: sky.S.uB, uMix: sky.S.uMix, uTime: { value: 0 }, uSunL: { value: new V3(1, 1, 1) }, uSunV: { value: new V3(0, 1, 0) }, uAmbW: { value: new V3(.3, .35, .4) }, uRain: ML.U.uWet, uRip: { value: [0, 1, 2, 3, 4, 5].map(function () { return new THREE.Vector4(0, 0, -99, 0); }) } };
    var wm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: Object.assign(WU, { fogColor: { value: new THREE.Color() }, fogDensity: { value: .0004 }, fogSunDir: { value: CL.FOGX.sun }, fogSunCol: { value: CL.FOGX.sunCol }, fogCloud: { value: CL.FOGX.cloud } }),
      vertexShader: '#include <common>\n#include <fog_pars_vertex>\nvarying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position, 1.); vW = w.xyz; vec4 mvPosition = viewMatrix*w; gl_Position = projectionMatrix*mvPosition;\n#include <fog_vertex>\n }',
      fragmentShader: ['#include <common>', '#include <fog_pars_fragment>', 'varying vec3 vW; uniform sampler2D uLmT, uHt, uHo, uFlow, uWN, uA, uB; uniform vec4 uLmC; uniform float uLmK; uniform float uMix, uTime, uRain; uniform vec3 uSunL, uSunV, uAmbW; uniform vec4 uRip[6];', CL.SKYMAP,
        'float hAt(vec2 w){ vec2 q = abs(w); float e = max(q.x, q.y); return e < ' + (HALF - 2).toFixed(1) + ' ? textureLod(uHt, (w+' + HALF.toFixed(1) + ')/' + (2 * HALF).toFixed(1) + '*' + ((P - 1) / P).toFixed(7) + '+' + (.5 / P).toFixed(8) + ', 0.).r : e < 5100. ? textureLod(uHo, (w+5120.)/10240.*' + ((OP - 1) / OP).toFixed(6) + '+' + (.5 / OP).toFixed(7) + ', 0.).r : -44.; }',
        'vec3 wave(vec2 p, vec2 f, float s){ vec2 a = texture2D(uWN, p*s + f).xy*2.-1.; return vec3(a, 0.); }',
        'void main(){ float dep = -hAt(vW.xz); if (dep < -.35) discard; vec3 V = cameraPosition-vW; float cd = length(V); V /= cd; vec4 fq = textureLod(uFlow, (vW.xz+' + HALF.toFixed(1) + ')/' + (2 * HALF).toFixed(1) + ', 0.); vec2 fl = fq.xy*2.-1.; float sea = max(abs(vW.x), abs(vW.z)) < ' + (HALF - 8).toFixed(1) + ' ? fq.z : 1.; fl *= 1.-sea;',
        ' float ph = uTime*.32, f1 = fract(ph), f2 = fract(ph+.5), bl = abs(1.-2.*f1); vec2 p = vW.xz; float spd = 1.9;',
        ' vec2 n = mix(wave(p-fl*spd*f1, vec2(0.), .11).xy + wave(p-fl*spd*f1, vec2(.4), .31).xy*.55, wave(p-fl*spd*f2, vec2(.17,.31), .11).xy + wave(p-fl*spd*f2, vec2(.8,.1), .31).xy*.55, bl)*(.35+.9*length(fl));',
        ' n += (wave(p, vec2(uTime*.011,uTime*.007), .052).xy + wave(p, -vec2(uTime*.013,-uTime*.009), .083).xy)*.34;',
        ' n += sea*((wave(p, vec2(uTime*.010,uTime*.004), .0131).xy*.9 + wave(p, vec2(-uTime*.006,uTime*.012), .0247).xy*.8)*(1.-smoothstep(2500.,6000.,cd)));',
        ' if (uRain > .02) { for (int i = 0; i < 2; i++) { vec2 c = p*(1.6+float(i)*.9)+float(i)*7.3, id = floor(c); vec2 q = fract(c)-.5; float h = fract(sin(dot(id, vec2(12.9,78.2)))*43758.5), t = fract(uTime*1.3+h); q -= (vec2(h, fract(h*17.))-.5)*.5; float l = length(q); n += normalize(q+1e-4)*sin((l-t*.45)*48.)*smoothstep(.06,.0,abs(l-t*.45))*(1.-t)*uRain*1.6; } }',
        ' for (int i = 0; i < 6; i++) { vec4 q = uRip[i]; float t = uTime-q.z; if (t < 3. && t > 0.) { vec2 d = p-q.xy; float l = length(d); n += d/(l+.01)*sin((l-t*1.5)*9.)*exp(-abs(l-t*1.5)*2.2)*(1.-t/3.)*q.w; } }',
        ' float fade = 1./(1.+cd*mix(.012,.0035,sea)); vec3 N = normalize(vec3(-n.x*.16*fade, 1., -n.y*.16*fade)); float nv = max(dot(N, V), 0.); float F = .02+.98*pow(1.-nv, 5.);',
        ' vec3 R = reflect(-V, N); R.y = abs(R.y)+.005; R = normalize(R); vec2 su = skyUV(R); vec3 rf = mix(textureLod(uA, su, 0.), textureLod(uB, su, 0.), uMix).rgb;',
        ' { float t = 2.; float hitT = -1.; for (int i = 0; i < 20; i++) { vec3 q = vW+R*t; if (max(abs(q.x), abs(q.z)) > 5000.) break; float h = hAt(q.xz); if (h > q.y) { hitT = t; break; } t *= 1.32; } if (hitT > 0.) { vec3 q = vW+R*hitT; float e = 3.; vec3 gn = normalize(vec3(hAt(q.xz-vec2(e,0.))-hAt(q.xz+vec2(e,0.)), 2.*e, hAt(q.xz-vec2(0.,e))-hAt(q.xz+vec2(0.,e)))); vec3 gc = mix(vec3(.075,.105,.030), vec3(.16,.15,.13), smoothstep(.12,.3,1.-gn.y)); vec3 rc = gc*(uSunL*max(dot(gn, uSunV), 0.)*cloudShade(q)+uAmbW); rf = mix(rf, fogApply(rc, q), .92); } }',
        // the lamps of a waterside town lie on the water: the mirrored ray is followed to lamp height and looked up on the lamp map
        ' if (uLmK > .01) { vec3 lr = vec3(0.); for (int i = 0; i < 4; i++) { float h = 2.2+float(i)*1.9, s = h/max(R.y, .012); if (s > 260.) break; vec2 lq = (vW.xz+R.xz*s-uLmC.xy)*uLmC.z+.5; if (max(abs(lq.x-.5), abs(lq.y-.5)) > .49) continue; vec4 lm = textureLod(uLmT, lq, 0.); vec3 e = lm.rgb*lm.rgb*4.; lr += e*min(dot(e, vec3(.8)), 3.)*exp(-abs(lm.a*160.-8.-h)*.45)*exp(-s*.006); } rf += lr*vec3(1.,.82,.62)*uLmK*.36; }',
        ' float sh = cloudShade(vW); vec3 Hv = normalize(uSunV+V); float sp = pow(max(dot(N, Hv), 0.), 900.)*18. + pow(max(dot(N, Hv), 0.), 120.)*.5; rf += uSunL*sp*sh*step(0., uSunV.y);',
        ' float path = max(dep, 0.)/max(nv, .28); vec3 ab = exp(-path*vec3(1.15,.52,.60)); vec3 deep = vec3(.010,.038,.036)*(uSunL*sh*(.35+uSunV.y)*.9+uAmbW*1.6); deep = mix(deep, deep*vec3(.7,1.35,2.1), sea); float a = 1.-dot(ab, vec3(.3,.45,.25)); vec3 body = deep*(1.-ab)/max(a, .02);',
        ' float fo = smoothstep(.32,.0,dep+(texture2D(uWN, p*.21-fl*uTime*.05).z-.5)*.55)*smoothstep(-.3,.02,dep); float rap = smoothstep(.55,1.,length(fl))*smoothstep(.62,.80,mix(texture2D(uWN, (p-fl*spd*f1*1.4)*.17).z, texture2D(uWN, (p-fl*spd*f2*1.4)*.17+.3).z, bl)); fo = max(fo*.55, rap*.35*smoothstep(1.8,.5,dep)); { float wn2 = texture2D(uWN, p*.043+uTime*.006).z, wn3 = texture2D(uWN, p*.19-uTime*.02).z; float su = sin(dep*2.3+uTime*.85+wn2*7.)*.5+.5; fo = max(fo, sea*smoothstep(2.9,.15,dep)*smoothstep(.62,.95,su)*smoothstep(.36,.62,wn3+(.5-dep*.1))*.85); fo = max(fo, sea*smoothstep(3.,8.,dep)*smoothstep(.735,.80,wn2*.55+wn3*.45)*(.22+uRain*.6)*smoothstep(900.,120.,cd)); } vec3 foam = vec3(.75)*(uSunL*sh*.35+uAmbW);',
        ' vec3 c = mix(body, rf, F); float al = clamp(a+(1.-a)*F, 0., 1.); c = mix(body*a, rf, F)/max(al, .001); c = mix(c, foam, fo); al = max(al, fo); al *= smoothstep(-.32, .06, dep);',
        ' gl_FragColor = vec4(fogApply(c, vW), al); }'].join('\n') });
    var water = new THREE.Mesh(new THREE.PlaneGeometry(20000, 20000, 8, 8).rotateX(-Math.PI / 2), wm); water.position.y = CL.WATER; water.renderOrder = 2; water.name = 'water'; water.frustumCulled = false; scene.add(water); land.water = WU;
    var ripN = 0; CL.ripple = function (x, z, k) { WU.uRip.value[ripN = (ripN + 1) % 6].set(x, z, WU.uTime.value, k || 1); };


    /* ---------------------------------------------------------------- everything small that grows or lies about. Each kind is
       sown square by square the first time you come near, always the same way, and only what is close and in view is drawn */
    var UP = new V3(0, 1, 0), NV = new V3(), Q2 = new THREE.Quaternion(), CW = 48, kindsOf = [], M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S3 = new V3(), P3 = new V3(), Cc = new THREE.Color(), gx = 1e9, gz = 0, ga = 9, short = true, budget = 0, nd = new V3();
    /* geo: one shape, or a list from fine to plain that swap at the distances o.steps. o.seen: how far a thing of size 1 is worth drawing */
    function sow(geo, mat, o) {
      var gs = geo.isBufferGeometry ? [geo] : geo, S = { ims: [], o: o, id: kindsOf.length, cells: new Map(), far: o.far * o.far, st: (o.steps || []).map(function (d) { return d * d; }), seen: o.seen ? o.seen * o.seen : 0 };
      gs.forEach(function (g, i) { var mx = i === gs.length - 1 ? o.max || 1400 : (o.maxs || [70, 260])[i], im = new THREE.InstancedMesh(g, mat, mx); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mx * 3), 3); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.visible = false; im.castShadow = !!o.cast; im.receiveShadow = true; im.frustumCulled = false; im.userData.lod = false; im.userData.noCull = true; scene.add(im); S.ims.push(im); });
      kindsOf.push(S); return S;
    }
    function cell(S, a, b) {
      var k = key(a, b), c = S.cells.get(k); if (c) return c; if (budget <= 0) { short = true; return null; } budget--; var o = S.o, r = K.rng((a * 7349 ^ b * 9151 ^ (S.id + 1) * 3307) >>> 0), out = [], x0 = a * CW, z0 = b * CW;
      function add(x, z, s, yaw) { var t = o.tilt == null ? .1 : o.tilt; P3.set(x, CL.height(x, z) - (o.sink || 0) * s, z); Q.setFromEuler(E.set((r() - .5) * t, yaw == null ? r() * 6.283 : yaw, (r() - .5) * t)); if (o.lean) { var e1 = 1.2 * s; NV.set(CL.height(x - e1, z) - CL.height(x + e1, z), 2 * e1, CL.height(x, z - e1) - CL.height(x, z + e1)).normalize().lerp(UP, 1 - o.lean).normalize(); Q.premultiply(Q2.setFromUnitVectors(UP, NV)); } var gz = s * (o.size || 1); S3.set(gz, gz * (.85 + r() * .3), gz); M4.compose(P3, Q, S3); for (var e = 0; e < 16; e++) out.push(M4.elements[e]); if (o.tint) o.tint(Cc, r, x, z); else Cc.setRGB(1, 1, 1); out.push(Cc.r, Cc.g, Cc.b); if (o.solid && s > .55) CL.addCircle(x, z, s * o.solid); }
      if (Math.abs(x0 + 24) < HALF - 30 && Math.abs(z0 + 24) < HALF - 30) { if (o.rows) o.rows(x0, z0, r, add); else { var n = Math.round(o.per * (low ? .5 : 1)); for (var i = 0; i < n; i++) { var x = x0 + r() * CW, z = z0 + r() * CW, s = o.at(x, z, r); if (s) add(x, z, s); } } }
      c = new Float32Array(out); S.cells.set(k, c); if (S.cells.size > 700 && !o.keep) { var old = S.cells.keys(); for (i = 0; i < 200; i++) S.cells.delete(old.next().value); } return c;
    }
    function gather(cam, all) {
      cam.getWorldDirection(nd); var x = cam.position.x, z = cam.position.z, a = Math.atan2(nd.x, nd.z), l = Math.hypot(nd.x, nd.z) || 1, dx = nd.x / l, dz = nd.z / l, steep = Math.abs(nd.y) > .75;
      if (!all && !short && Math.hypot(x - gx, z - gz) < 2.5 && Math.abs(Math.atan2(Math.sin(a - ga), Math.cos(a - ga))) < .16) return; gx = x; gz = z; ga = a; short = false; budget = all ? 1e9 : 14;
      for (var s = 0; s < kindsOf.length; s++) {
        var S = kindsOf[s], R = S.o.far, L = S.ims.length, cnt = [0, 0, 0], st = S.st;
        for (var ca = Math.floor((x - R) / CW); ca <= Math.floor((x + R) / CW); ca++) for (var cb = Math.floor((z - R) / CW); cb <= Math.floor((z + R) / CW); cb++) {
          var ox = Math.max(0, Math.abs(x - (ca + .5) * CW) - CW / 2), oz = Math.max(0, Math.abs(z - (cb + .5) * CW) - CW / 2); if (ox * ox + oz * oz > S.far) continue; var c = cell(S, ca, cb); if (!c) continue;
          for (var i = 0; i < c.length; i += 19) {
            var ex = c[i + 12] - x, ez = c[i + 14] - z, d = ex * ex + ez * ez; if (d > S.far || S.seen && d > S.seen * c[i + 5] * c[i + 5]) continue; if (!steep && d > (S.o.cast ? 900 : 140) && ex * dx + ez * dz < Math.sqrt(d) * .30) continue;
            var l = 0; while (l < L - 1 && d > st[l]) l++; while (l < L && cnt[l] >= S.ims[l].instanceMatrix.count) l++; if (l >= L) continue; var w = cnt[l]++, mm = S.ims[l].instanceMatrix.array, cc = S.ims[l].instanceColor.array; for (var e = 0; e < 16; e++) mm[w * 16 + e] = c[i + e]; cc[w * 3] = c[i + 16]; cc[w * 3 + 1] = c[i + 17]; cc[w * 3 + 2] = c[i + 18];
          }
        }
        for (i = 0; i < L; i++) show(S.ims[i], cnt[i]);
      }
      if (land.wheat) land.wheat.visible = Math.hypot(CL.wheat.at.x - x, CL.wheat.at.z - z) < 230;
    }
    function show(im, k) { im.count = k; im.visible = k > 0; if (k) { im.instanceMatrix.updateRange.count = k * 16; im.instanceMatrix.needsUpdate = true; im.instanceColor.updateRange.count = k * 3; im.instanceColor.needsUpdate = true; } }
    var rockM = ML.tri({ layer: 'rock', scale: .33, moss: .8 }), pm = plantMat(), pg = plantMat(1.6), r2 = K.rng(5); CL.rockMat = rockM; CL.plantMat = pm; CL.plantGlow = pg;
    function tint(c, r) { var v = .78 + r() * .4; return c.setRGB(v * (.97 + r() * .08), v, v * (.92 + r() * .1)); }
    var inCity = function (x, z, pad) { return dist(x, z, CI) < CI.r + (pad || 0); }, bigs = [];
    /* scanned boulders, crags on the steep faces and skerries in the surf */
    var PR = CL.Props; function unit(n) { var d = PR.info(n); return 2 / Math.max(d.sz[0], d.sz[2]); } function set3(n) { return [0, 1, 2].map(function (l) { return PR.geo(n, l); }); }
    function rtint(c, r) { var v = .82 + r() * .42; return c.setRGB(v * (.98 + r() * .06), v, v * (.94 + r() * .08)); }
    function quay(x, z) { return x > 1040 && x < 1200 && z > CL.CITY.quay.z0 - 26 && z < CL.CITY.quay.z1 + 26; }
    ['rock1', 'rock2', 'rock3', 'rock4', 'rock5', 'rock6'].forEach(function (n) {
      bigs.push(sow(set3(n), PR.mat('rock'), { steps: [11, 42], far: 430, seen: 300, max: 900, keep: true, per: 3, size: unit(n), cast: true, sink: .2, tilt: .4, lean: .85, solid: .72, tint: rtint, at: function (x, z, r) { if (CL.roadD(x, z) < 6 || !clearOf(x, z, 3) || CL.bridgeAt(x, z) != null || CL.field(x, z) || quay(x, z)) return 0; var rv = CL.riverD(x, z), sl = CL.slope(x, z), h = CL.height(x, z); if (h < -3) return 0; return r() < .015 + ss(.58, .72, K.fbm2(x * .017 + 7, z * .017 - 3, 3)) * .5 + ss(.25, .8, sl) * .5 + ss(24, 9, rv) * .22 + (h < 1.5 && x > 900 ? .12 : 0) ? .45 + Math.pow(r(), 3) * 3.4 : 0; } }));
    });
    [['crag1', .7], ['crag2', .9]].forEach(function (q) { bigs.push(sow(set3(q[0]), PR.mat('rock'), { steps: [26, 90], far: 900, seen: 420, max: 900, keep: true, per: 5 * q[1], size: unit(q[0]), cast: true, sink: .3, tilt: .3, lean: .75, solid: .8, tint: rtint, at: function (x, z, r) { var sl = CL.slope(x, z), h = CL.height(x, z); if (h < 2 || CL.roadD(x, z) < 11 || !clearOf(x, z, 8) || CL.riverD(x, z) < 14) return 0; return r() < ss(.42, .95, sl) * .8 ? 2 + Math.pow(r(), 2) * 6.5 : 0; } })); });
    [['skerry1', 1], ['skerry2', .6], ['crag1', .5]].forEach(function (q) { bigs.push(sow(set3(q[0]), PR.mat('rock'), { steps: [26, 100], far: 700, seen: 230, max: 260, keep: true, per: 1.8 * q[1], size: unit(q[0]), cast: true, sink: .25, tilt: .16, solid: .7, tint: function (c, r) { var v = .5 + r() * .25; return c.setRGB(v, v * .98, v * .94); }, at: function (x, z, r) { if (x < 860 || quay(x, z) || inCity(x, z, 40) || dist(x, z, PL.gull) < 74 || CL.bridgeAt(x, z) != null) return 0; var h = CL.height(x, z); return h > -4.5 && h < 1.1 && CL.riverD(x, z) > 26 && r() < .5 * K.fbm2(x * .013 + 4, z * .013, 2) + .06 ? 1.6 + Math.pow(r(), 2) * 4 : 0; } })); });
    ['rock8', 'rock9', 'rock11'].forEach(function (n) {
      sow([PR.geo(n, 1), PR.geo(n, 2)], PR.mat('rock'), { steps: [13], maxs: [160], far: 105, max: 1500, per: 22, size: unit(n), cast: true, sink: .15, tilt: .5, lean: .9, tint: rtint, at: function (x, z, r) { if (CL.roadD(x, z) < 2.6 || CL.field(x, z)) return 0; if (dist(x, z, PL.village) < 58 || dist(x, z, PL.castle) < 32 || inCity(x, z, -8) || dist(x, z, BA) < 60 || dist(x, z, PL.moot) < 40 || dist(x, z, PL.gull) < 40 || dist(x, z, EL) < 40 || dist(x, z, PL.frost) < 45) return 0; var rv = CL.riverD(x, z), sl = CL.slope(x, z); if (CL.height(x, z) < -2) return 0; return r() < .06 + ss(.2, .6, sl) * .6 + ss(16, 5, rv) * .8 ? .07 + Math.pow(r(), 2) * .34 : 0; } });
    });
    budget = 1e9; bigs.forEach(function (S) { for (var a = -34; a < 34; a++) for (var b = -34; b < 34; b++) cell(S, a, b); });
    /* flowers, ferns, reeds, heather, glowing mushrooms, crops */
    function meadow(x, z) { return CL.height(x, z) > .8 && CL.slope(x, z) < .5 && CL.roadD(x, z) > 3.2 && clearOf(x, z, -8) && dist(x, z, PL.village) > 30 && z > -800 && !CL.field(x, z); }
    function drift(k, x, z, lo, hi) { return ss(lo, hi, K.fbm2(x * .021 + k * 17.3, z * .021 - k * 9.1, 3)); }
    var WP = N / 2 + 1, WA = new Uint8Array(WP * WP); for (j = 0; j < WP; j++) for (i = 0; i < WP; i++) WA[j * WP + i] = sp.B[(j * 2 * P + i * 2) * 4 + 3];
    function wodAt(x, z) { var i = Math.round((x + HALF) / STEP / 2), j = Math.round((z + HALF) / STEP / 2); return i < 0 || j < 0 || i >= WP || j >= WP ? 0 : WA[j * WP + i] / 255; }
    [[0xf2f0ea, 0xe8b830, 9, .34, .040], [0xd8301e, 0x201812, 5, .42, .052], [0x4a5cc8, 0xc8c0f0, 7, .38, .034], [0xf0c428, 0xc88a18, 6, .30, .036], [0x9a5ab8, 0xe0c8f0, 8, .5, .030]].forEach(function (f, k) {
      for (var v = 0; v < 2; v++) sow(flower(r2, f[0], f[1], f[2], f[3], f[4]), pm, { far: 75, tilt: .2, per: 24, max: 900, at: function (x, z, r) { return meadow(x, z) && r() < drift(k + 2, x, z, .52, .66) * (1 - wodAt(x, z)) * (1 - CL.biome(x, z)[1]) ? .8 + r() * .5 : 0; } });
    });
    /* the castle's flower beds, planted in rows */
    function bedRows(k) { return function (x0, z0, r, add) { (CL.beds || []).forEach(function (b) { if (b.k !== k || Math.abs(b.x - x0 - 24) > 36 || Math.abs(b.z - z0 - 24) > 36) return; var c = Math.cos(b.yaw), s = Math.sin(b.yaw); for (var u = -b.hw; u <= b.hw; u += .4) for (var v = -b.hd; v <= b.hd; v += .42) { if (b.hole && Math.hypot(u, v) < 1) continue; var x = b.x + (u + (r() - .5) * .16) * c + v * s, z = b.z - u * s + (v + (r() - .5) * .16) * c; if (x >= x0 && z >= z0 && x < x0 + CW && z < z0 + CW) add(x, z, .95 + r() * .4); } }); }; }
    [[0xc01a28, 0x3a0a10, 11, .42, .05], [0xf4f0e8, 0xe8b830, 10, .40, .046], [0x7a48c0, 0xf0d060, 9, .42, .046], [0xf0b020, 0x8a3a10, 10, .42, .05]].forEach(function (f, k) { sow(flower(r2, f[0], f[1], f[2], f[3], f[4]), pm, { far: 90, tilt: .15, max: 900, keep: true, rows: bedRows(k) }); });
    function cool(c, r, x, z) { var g = CL.biome(x, z)[1], v = .85 + r() * .3; c.setRGB(v * (1 - g * .35), v * (1 + g * .08), v * (1 + g * .7)); }
    function woody(x, z, r, k) { return CL.height(x, z) > 1 && CL.slope(x, z) < .55 && CL.roadD(x, z) > 4 && clearOf(x, z, 2) && !CL.field(x, z) && CL.biome(x, z)[0] < .4 && r() < wodAt(x, z) * k; }
    [['fern1', 26], ['fern2', 28], ['fern3', 34]].forEach(function (q) { sow([PR.geo(q[0], 0), PR.geo(q[0], 1)], PR.mat('mask'), { steps: [9], maxs: [60], far: 62, tilt: .25, lean: .6, per: q[1], max: 640, tint: cool, at: function (x, z, r) { return meadow(x, z) && r() < wodAt(x, z) * Math.max(drift(11, x, z, .3, .56), CL.biome(x, z)[1] * .7) ? 1 + r() * .9 : 0; } }); });
    ['bush1', 'bush2'].forEach(function (n) { sow(set3(n), PR.mat('mask'), { steps: [12, 34], maxs: [16, 70], far: 170, tilt: .15, per: 2.6, max: 260, sink: .05, cast: true, tint: cool, at: function (x, z, r) { return meadow(x, z) && CL.roadD(x, z) > 5 && r() < .10 + ss(.05, .3, wodAt(x, z)) * ss(.75, .35, wodAt(x, z)) * .8 ? .75 + r() * .8 : 0; } }); });
    [['stump1', .55, .8, .5], ['stump2', .55, .8, .5], ['log2', .5, .9, 0], ['roots1', .4, .8, 0], ['log1', .8, .9, 0]].forEach(function (q) { sow(set3(q[0]), PR.mat('solid'), { steps: [12, 40], maxs: [12, 60], far: 150, seen: 150, tilt: .12, per: q[1], max: 200, keep: true, sink: .06, lean: .95, cast: true, solid: q[3], tint: rtint, at: function (x, z, r) { return woody(x, z, r, 1) ? q[2] + r() * .5 : 0; } }); });
    for (i = 0; i < 2; i++) sow(reeds(r2), pm, { far: 150, tilt: .15, per: 26, max: 900, at: function (x, z, r) { var h = CL.height(x, z); return h > -.7 && h < .35 && z > -900 && CL.bridgeAt(x, z) == null && !inCity(x, z, 20) && (x < 900 || CL.inland(x, z) > 90) && r() < drift(14, x, z, .42, .6) ? .8 + r() * .5 : 0; } });
    var heath = (function () { var L = []; for (var i = 0; i < 26; i++) { var h = .22 + r2() * .22, yaw = r2() * 6.28, x = (r2() - .5) * .5, z = (r2() - .5) * .5; L.push(shift(leafStrip(h, .012, .5, 3, yaw, .1 + r2() * .5, [C(0x34401e), C(0x5c5a34)]), x, 0, z)); for (var k = 0; k < 3; k++) L.push(shift(leafStrip(.09, .02, 0, 2, yaw + k * 2.1, .3, [C(0x7a3a86), C(0xc88ad0)]), x + Math.sin(yaw) * .06 * k, h * (.6 + k * .16), z + Math.cos(yaw) * .06 * k)); } return weave(L); })();
    sow(heath, pm, { far: 85, tilt: .2, per: 130, max: 2600, tint: tint, at: function (x, z, r) { var b = CL.biome(x, z)[3], h = CL.height(x, z); if (h < 1 || CL.slope(x, z) > .7 || CL.roadD(x, z) < 3 || !clearOf(x, z, -4)) return 0; return r() < Math.max(b * drift(21, x, z, .3, .5), ss(28, 40, h) * (z > -760 ? .5 : 0) * drift(22, x, z, .5, .62)) ? .9 + r() * .9 : 0; } });
    var lav = (function () { var L = []; for (var i = 0; i < 22; i++) { var a = r2() * 6.28, t = .1 + r2() * .5, h = .42 + r2() * .16, x = Math.sin(a) * .10, z = Math.cos(a) * .10; L.push(shift(leafStrip(h, .008, .2, 2, a, t, [C(0x4c5c38), C(0x7c8858)]), x, 0, z)); L.push(shift(leafStrip(.17, .028, .1, 2, a, t + .1, [C(0x5a3a98), C(0xa888e0)]), x + Math.sin(a) * Math.sin(t) * h * .9, h * .82, z + Math.cos(a) * Math.sin(t) * h * .9)); } return weave(L); })();
    function rowsOf(type, along, across) { return function (x0, z0, r, add) { if (Math.hypot(x0 - FD.x, z0 - FD.z) > 640) return; var c = FD.c, s = FD.s, u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; [[0, 0], [CW, 0], [0, CW], [CW, CW]].forEach(function (q) { var dx = x0 + q[0] - FD.x, dz = z0 + q[1] - FD.z, u = dx * c - dz * s, v = dx * s + dz * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }); for (var v = Math.ceil(v0 / across) * across; v < v1; v += across) for (var u = Math.ceil(u0 / along) * along; u < u1; u += along) { var uu = u + (r() - .5) * .25, vv = v + (r() - .5) * .16, x = FD.x + uu * c + vv * s, z = FD.z - uu * s + vv * c; if (x < x0 || z < z0 || x >= x0 + CW || z >= z0 + CW || CL.field(x, z) !== type) continue; add(x, z, .85 + r() * .35); } }; }
    sow(lav, pm, { far: 80, tilt: .1, max: 6500, tint: tint, rows: rowsOf(3, .8, 1.611) });
    if (CL.wheat) sow(CL.wheat.geo, pm, { far: 62, tilt: .1, max: 6500, tint: tint, rows: rowsOf(1, .95, .8055) });
    function shroom(n) { var L = [], S = 9; for (var i = 0; i < n; i++) { var x = (r2() - .5) * .8, z = (r2() - .5) * .8, h = .12 + r2() * .34, R = .06 + h * .34, p = [], nn = [], c = [], ix = []; L.push(shift(leafStrip(h, .02 + h * .05, .1, 2, 0, 0, [C(0x5a8a88), C(0xa8e0d8)]), x, 0, z)); L.push(shift(leafStrip(h, .02 + h * .05, .1, 2, 1.57, 0, [C(0x5a8a88), C(0xa8e0d8)]), x, 0, z)); for (var a = 0; a <= 3; a++) for (var b = 0; b < S; b++) { var t = a / 3, ang = b / S * 6.283, rr = R * Math.sin(t * 1.75); p.push(x + Math.cos(ang) * rr, h + R * .75 * Math.cos(t * 1.75), z + Math.sin(ang) * rr); nn.push(Math.cos(ang) * t, 1 - t * .6, Math.sin(ang) * t); var q = C(i % 3 ? 0x2ad0c0 : 0x8a6af0).multiplyScalar(.5 + t * .9); c.push(q.r, q.g, q.b); if (a) { var o = (a - 1) * S, w = a * S, b1 = (b + 1) % S; ix.push(o + b, w + b1, w + b, o + b, o + b1, w + b1); } } L.push({ p: p, n: nn, c: c, ix: ix }); } return weave(L); }
    for (i = 0; i < 2; i++) sow(shroom(7), pg, { far: 95, tilt: .2, per: 20, max: 700, at: function (x, z, r) { return CL.height(x, z) > .8 && CL.roadD(x, z) > 2.6 && CL.slope(x, z) < .7 && dist(x, z, PL.heart) > 9 && r() < CL.biome(x, z)[1] * drift(31, x, z, .42, .58) ? .8 + Math.pow(r(), 2) * 2.2 : 0; } });

    if (CL.wheat) { var wg = CL.wheat, F = wg.at, cnt = 0, wi = new THREE.InstancedMesh(wg.geo, pm, 2200); wi.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(6600).fill(1), 3); for (var wz = -F.d + 1; wz < F.d - 1; wz += .62) for (var wx = -F.w + 1; wx < F.w - 1; wx += .56) { if (cnt >= 2200 || Math.abs(wx - 3) + Math.abs(wz) < 1.2) continue; var X = F.x + wx + (rnd() - .5) * .3, Z = F.z + wz + (rnd() - .5) * .25; Q.setFromEuler(E.set(0, rnd() * 6.28, 0)); S3.setScalar(.85 + rnd() * .3); wi.setMatrixAt(cnt++, M4.compose(P3.set(X, CL.height(X, Z), Z), Q, S3)); } wi.count = cnt; wi.castShadow = wi.receiveShadow = true; wi.userData.lod = false; wi.userData.noCull = true; wi.frustumCulled = false; scene.add(wi); land.wheat = wi; }

    /* grass that follows the eye, read straight from the height picture */
    var G = land.grass = CL.Grass(scene, { height: hT32, mask: tex8(sp.G, P, true), half: HALF, sun: sun, root: 0x2a3a14, tip: 0x86a040, dry: 0xb8a860, dryness: .3, tall: .44, width: .85, density: tier === 'high' ? 1 : .8 });

    /* forests: real trees near, lit pictures far. Resolves once their bark and leaf pictures are ready */
    var kinds = [{ preset: 'Oak Medium', tall: 13 }, { preset: 'Ash Large', tall: 19 }, { preset: 'Aspen Medium', tall: 14 }, { preset: 'Pine Large', tall: 24 }, { preset: 'Pine Medium', tall: 15 }, { preset: 'Bush 1', tall: 1.7 }, { preset: 'Bush 3', tall: 2.2 },
      { preset: 'Aspen Medium', tall: 15, looks: 1, rgb: [2.1, .92, .10] }, { preset: 'Ash Large', tall: 27, looks: 1, rgb: [.72, .86, 1.12], glow: .13 }, { preset: 'Oak Medium', tall: 18, looks: 1, rgb: [1.5, .62, 2.6], glow: .24 }, { preset: 'Oak Medium', tall: 7.5, looks: 1, rgb: [2.5, 1.25, 1.9] }], spots = [], fr = K.rng(77);
    var E2 = HALF - 34; for (var zz = -E2; zz < E2; zz += 8.5) for (var xx = -E2; xx < E2; xx += 8.5) {
      x = xx + (fr() - .5) * 7.4; z = zz + (fr() - .5) * 7.4; var u = fr(), v = fr(), hh = CL.height(x, z); if (hh < 1.4 || CL.roadD(x, z) < 5.5 || CL.slope(x, z) > .85 || !clearOf(x, z, 9)) continue; var b4 = CL.biome(x, z), wo = wodAt(x, z);
      if (CL.field(x, z) || CL.trackD(x, z) < 5) continue; if (b4[2] > .35 && Math.hypot(x - FD.x, z - FD.z) < 560 && hedge(x, z)) { spots.push(x, z, v < .8 ? (v < .4 ? 5 : 6) : 0, .8 + fr() * .5); continue; }
      if (x > 900 && CL.inland(x, z) < 44) continue; var sno = b4[0], pine = sno > .3 ? 1 : ss(.42, .6, K.fbm2(x * .0045 - 30, z * .0045 + 8, 3) + ss(25, 90, hh) * .3); wo *= 1 - sno * .45;
      if (u < wo * .80) { var kd = b4[1] > .5 ? (v < .55 ? 8 : v < .93 ? 9 : 1) : v < pine ? (fr() < .6 ? 3 : 4) : fr() < ss(420, 180, dist(x, z, EL)) * .6 + .035 ? 7 : fr() < .5 ? 0 : fr() < .6 ? 1 : 2; spots.push(x, z, kd, .7 + fr() * .5); }
      else if (u < wo * .80 + .028) spots.push(x, z, sno > .3 ? 4 : b4[1] > .5 ? 9 : b4[3] > .5 ? 2 : v < .5 ? 0 : v < .72 ? 1 : v < .92 ? 2 : 7, .8 + fr() * .5); else if (u < .11 + wo * .83 && sno < .3) spots.push(x, z, v < .5 ? 5 : 6, .7 + fr() * .7);
    }
    function hedge(x, z) { var dx = x - FD.x, dz = z - FD.z, u = (dx * FD.c - dz * FD.s) / FD.w + .5, v = (dx * FD.s + dz * FD.c) / FD.d + .5; u -= Math.floor(u); v -= Math.floor(v); var i = Math.min(u, 1 - u) * FD.w, j = Math.min(v, 1 - v) * FD.d; return Math.min(i, j) < 2 && [[5, 0], [-5, 0], [0, 5], [0, -5]].some(function (q) { return CL.field(x + q[0], z + q[1]); }); }
    (CL.treeSpots || []).forEach(function (s) { spots.push(s.x, s.z, s.kind, s.scale || 1); }); land.trees = spots.length / 4;
    land.ready = CL.Woods(scene, renderer, { kinds: kinds, spots: spots, height: function (x, z) { var s = CL.isleAt && CL.isleAt(x, z); return s ? s.y : CL.height(x, z); }, near: 34, mid: 95, far: 2600, seed: 9, solid: CL.addCircle }).then(function (f) { if (CL.camObj) f.update(0, CL.camObj); land.forest = f; return f; });

    /* Mirrorice */
    var I = CL.ICE, ig = new THREE.CircleGeometry(I.r + 22, 72).rotateX(-Math.PI / 2), ice = new THREE.Mesh(ig, iceMat(sky)); ice.position.set(I.x, I.y, I.z); ice.receiveShadow = true; ice.name = 'ice'; scene.add(ice); CL.addPlatform(I.x, I.z, 0, I.r - 6, I.r - 6, I.y);

    land.update = function (dt, t, camera, focus) {
      camera.updateMatrixWorld(); inner(camera); outer(camera); WU.uTime.value = t; gather(camera); G.update(dt, camera); if (land.forest) land.forest.update(dt, camera); if (focus) G.push(0, focus.x, focus.z, .75);
    };
    land.warm = function (camera) { gather(camera, true); }; land.kinds = kindsOf; sp = null;
    return land;
  };
  function iceMat(sky) {
    var m = new THREE.MeshStandardMaterial({ roughness: .12, metalness: 0, envMapIntensity: 1.6 });
    return ML.patch(m, 'ice', function (sh) {
      ML.bind(sh); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', 'vWp = (modelMatrix*vec4(transformed, 1.)).xyz;\n#include <project_vertex>');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + ML.GLSL + '\nvarying vec3 vWp;\nvec2 ih(vec2 p){ p = vec2(dot(p, vec2(127.1,311.7)), dot(p, vec2(269.5,183.3))); return fract(sin(p)*43758.5453); } float icr(vec2 p){ vec2 n = floor(p), f = p-n, mr = vec2(0.); float md = 8.; for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++){ vec2 g = vec2(float(i),float(j)), r = g+ih(n+g)*.8+.1-f; float d = dot(r,r); if (d<md){ md = d; mr = r; } } float e = 8.; for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++){ vec2 g = vec2(float(i),float(j)), r = g+ih(n+g)*.8+.1-f; if (dot(mr-r,mr-r) > 1e-4) e = min(e, dot(.5*(mr+r), normalize(r-mr))); } return e; }')
        .replace('#include <color_fragment>', 'vec2 w = vWp.xz; vec3 Vw = normalize(cameraPosition-vWp); vec2 pr = w - Vw.xz/max(Vw.y,.2)*.35; float wb = mvn(w*.31)*1.4, c1 = icr(w*.075+wb*.12), c2 = icr(pr*.21+wb*.2), bub = smoothstep(.72,.9,mvn(pr*2.7))*smoothstep(.4,.6,mfb(pr*.13)); float dp = mfb(w*.022+5.); vec3 bc = mix(vec3(.02,.10,.15), vec3(.10,.28,.34), dp); bc = mix(bc, vec3(.55,.74,.82), smoothstep(.035,.0,c1)*.8+smoothstep(.02,.0,c2)*.35+bub*.25); float snw = smoothstep(.50,.66, mfb(w*.055+3.)+.12*mvn(w*1.3)); bc = mix(bc, vec3(.80,.86,.93), snw); diffuseColor.rgb = bc;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.10+.12*mvn(w*3.), .8, snw);');
    });
  }
})();
