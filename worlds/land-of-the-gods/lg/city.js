/* =====================================================================================
   THE LAND OF THE GODS · the life of the capital's streets: lamp pillars and strings of flags, shade trees on stone
   platforms, gardens, washing on the roofs, carts, cots, firewood, grain and pots by the doors, spice sellers' mats.
     LG.cityLife(scene) -> trees to plant (for LG.buildForests), after LG.buildCapital
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, K = OASIS.Kit, PI = Math.PI, S = LG.S;
  LG.homes = [];
  var WOOD = { c: 0x6a4628, s: S.WOOD, r: 0.75 }, WOODD = { c: 0x4a2e1a, s: S.WOOD, r: 0.78 }, CLAY = { c: 0xa85a34, s: S.EARTH, r: 0.88 }, CLAYD = { c: 0x7a4028, s: S.EARTH, r: 0.9 }, STONE = { c: 0xc8a888, s: S.SANDSTONE, r: 0.9 }, CARVE = { c: 0xc8a080, s: S.CARVED, r: 0.88 }, BRASS = { c: 0xd8a040, m: 1, r: 0.35, s: S.GOLD }, ROPE = { c: 0xc8a870, r: 0.95, s: S.SILK }, HAY = { c: 0xc8a048, r: 1, s: S.EARTH }, JUTE = { c: 0xb09468, r: 0.95, s: S.SILK };
  var DYES = [0xc8203a, 0xf08a1a, 0xe8c020, 0x1a8a5a, 0x2060b0, 0xa02880, 0xf4ecd8, 0xe04a7a], SPICE = [0xd84a10, 0xe8a010, 0xb01818, 0x7a4a18, 0xe0c030, 0x5a7a20, 0xd01858];
  function flag(w, h) { var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, 0, 0, 0, -h, 0.01, w / 2, 0, 0, -w / 2, 0, 0, w / 2, 0, 0, 0, -h, 0.01], 3)); g.computeVertexNormals(); return g; }
  function sheet(w, h, r) {   // a cloth on a line: falls in soft folds, both sides drawn
    var P = [], n = 8, k, i, f = []; for (k = 0; k <= 3; k++) for (i = 0; i <= n; i++) f.push([(i / n - 0.5) * w, -h * k / 3, Math.sin(i * 2.1 + r * 9) * 0.05 * (0.3 + k / 3)]);
    for (k = 0; k < 3; k++) for (i = 0; i < n; i++) { var a = f[k * (n + 1) + i], b = f[k * (n + 1) + i + 1], c = f[(k + 1) * (n + 1) + i], d = f[(k + 1) * (n + 1) + i + 1]; [[a, c, b], [b, c, d], [a, b, c], [b, d, c]].forEach(function (t) { t.forEach(function (v) { P.push(v[0], v[1], v[2]); }); }); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
  }
  LG.cityLife = function (scene) {
    LG.gardens = []; LG.seats = [];
    var b = new LG.Builder(), r = K.rng(909), trees = [], homes = LG.homes.filter(function (h) { return LG.inCity(h.x, h.z); }), taken = [], i, k;
    function at(h, lx, lz) { var c = Math.cos(h.rot), s = Math.sin(h.rot); return [h.x + lx * c + lz * s, h.z - lx * s + lz * c]; }
    function free(x, z, rad, road) {
      if (LG.roadDist(x, z) < (road == null ? 5.2 + rad : road) || LG.riverDist(x, z) < 27 + rad || !LG.inCity(x, z) || (LG.reserved && LG.reserved(x, z)) || Math.hypot(x + 10, z - 290) < 19 + rad) return false;
      if (x > -204 && x < -78 && z > 128 && z < 246) return false;                                    // the palace grounds
      if (Math.hypot(x - 82, z - 300) < 40 || Math.hypot(x - 42, z - 298) < 27 || Math.hypot(x + 120, z - 326) < 26) return false;            // temple court, drill ground
      for (var j = 0; j < homes.length; j++) { var h = homes[j], dx = x - h.x, dz = z - h.z, c = Math.cos(h.rot), s = Math.sin(h.rot), lx = Math.abs(dx * c - dz * s), lz = Math.abs(dx * s + dz * c); if (lx < h.w / 2 + 0.35 + rad && lz < h.d / 2 + 0.35 + rad) return false; var fx = dx * c - dz * s, fz = dx * s + dz * c; if (fz > 0 && fz < h.d / 2 + 5 && Math.abs(fx) < 2.2 + rad && fz > h.d / 2) return false; }
      for (j = 0; j < taken.length; j++) if (Math.hypot(x - taken[j][0], z - taken[j][1]) < taken[j][2] + rad) return false;
      return true;
    }
    function take(x, z, rad, solid) { taken.push([x, z, rad]); if (solid) LG.colliders.push({ x: x, z: z, r: solid }); }
    function put(x, z, ry) { var y = LG.groundY(x, z), c = Math.cos(ry), s = Math.sin(ry); return function (g, lk, lx, ly, lz, rx, dy, rz, sx, sy, sz) { b.add(g, lk, x + (lx || 0) * c + (lz || 0) * s, y + (ly || 0), z - (lx || 0) * s + (lz || 0) * c, rx || 0, ry + (dy || 0), rz || 0, sx, sy, sz); }; }
    var POT = LG.lathe([[0.1, 0], [0.19, 0.08], [0.24, 0.2], [0.2, 0.32], [0.1, 0.38], [0.09, 0.42], [0.14, 0.46], [0.12, 0.46], [0.08, 0.42]], 16), JAR = LG.lathe([[0.14, 0], [0.26, 0.16], [0.3, 0.42], [0.24, 0.66], [0.14, 0.76], [0.18, 0.84], [0.15, 0.84], [0.11, 0.76]], 18), SACK = LG.lathe([[0.02, 0], [0.24, 0.02], [0.28, 0.2], [0.25, 0.42], [0.13, 0.54], [0.1, 0.58], [0.15, 0.66], [0.1, 0.64], [0.02, 0.6]], 14);
    var things = {
      pots: function (x, z, a) { var p = put(x, z, a); for (var i = 0; i < 6; i++) { var g = i % 3 ? POT : JAR, q = i * 2.4; p(g, i % 2 ? CLAY : CLAYD, Math.cos(q) * 0.5 * Math.sqrt(i / 6 + 0.15), 0, Math.sin(q) * 0.5 * Math.sqrt(i / 6 + 0.15), 0, i, 0, 0.85 + r() * 0.35); } p(POT, BRASS, 0.75, 0, 0.2, 0, 0, 0, 0.8); take(x, z, 1, 0.6); },
      sacks: function (x, z, a) { var p = put(x, z, a); [[0, 0, 0], [0.55, 0, 0.05], [0.26, 0, 0.5], [0.3, 0.5, 0.2]].forEach(function (q, i) { p(SACK, JUTE, q[0], q[1], q[2], (r() - 0.5) * 0.2, i * 1.3, (r() - 0.5) * 0.2, 1, 0.92, 1); }); p(LG.lathe([[0.2, 0], [0.32, 0.18], [0.3, 0.2], [0.02, 0.17]], 18), ROPE, -0.6, 0, 0.3); p(LG.lathe([[0.29, 0], [0.2, 0.08], [0.02, 0.14]], 16), { c: LG.pick(r, SPICE), r: 1 }, -0.6, 0.17, 0.3); take(x, z, 1, 0.7); },
      cot: function (x, z, a) { var p = put(x, z, a), i; for (i = 0; i < 4; i++) p(LG.lathe([[0.045, 0], [0.03, 0.08], [0.05, 0.2], [0.035, 0.32], [0.05, 0.46], [0.02, 0.5]], 10), WOODD, i % 2 ? 0.45 : -0.45, 0, i < 2 ? 0.95 : -0.95); [-1, 1].forEach(function (k) { p(LG.cyl(0.032, 0.032, 1.9, 8), WOOD, k * 0.45, 0.4, 0, PI / 2); p(LG.cyl(0.032, 0.032, 0.9, 8), WOOD, 0, 0.4, k * 0.95, 0, 0, PI / 2); }); for (i = 0; i < 11; i++) p(LG.box(0.86, 0.012, 0.09), ROPE, 0, 0.405 - Math.sin(i / 10 * PI) * 0.05, -0.85 + i * 0.17); for (i = 0; i < 6; i++) p(LG.box(0.07, 0.012, 1.8), ROPE, -0.36 + i * 0.144, 0.392 - Math.sin(i / 5 * PI) * 0.03, 0); if (r() < 0.6) p(LG.box(0.84, 0.03, 0.8), { c: LG.pick(r, DYES), r: 0.95, s: S.SILK }, 0, 0.4, -0.35); take(x, z, 1.1, 0.7); },
      wood: function (x, z, a) { var p = put(x, z, a), n = 0; for (var row = 0; row < 4; row++) for (var i = 0; i < 6 - row; i++) { p(LG.cyl(0.075 + r() * 0.03, 0.08, 1.1 + r() * 0.2, 7), { c: [0x7a5432, 0x5c3c24, 0x8a6440][n++ % 3], s: S.BARK, r: 0.95 }, (i - (5 - row) / 2) * 0.17, 0.09 + row * 0.15, (r() - 0.5) * 0.12, PI / 2); } [-0.56, 0.56].forEach(function (k) { p(LG.cyl(0.035, 0.04, 1, 6), WOODD, k, 0.4, 0); }); take(x, z, 1, 0.6); },
      hay: function (x, z, a) { var p = put(x, z, a); p(LG.flute([[1.05, 0], [1.2, 0.35], [1.12, 0.9], [0.8, 1.45], [0.35, 1.8], [0.06, 1.95]], 13, 0.06, 52), HAY, 0, 0, 0); for (var i = 0; i < 40; i++) { var q = r() * 6.28, h = r() * 1.5, w = 1.15 - h * 0.42; p(LG.cyl(0.006, 0.006, 0.5, 3), { c: 0xdcb860, r: 1 }, Math.cos(q) * w, h + 0.1, Math.sin(q) * w, r() * 0.8, r() * 6, 0.9 + r() * 0.7); } p(LG.cyl(0.03, 0.04, 2.5, 6), WOODD, 0, 1.2, 0); take(x, z, 1.5, 1.1); },
      cart: function (x, z, a) {
        var p = put(x, z, a), i; for (i = 0; i < 9; i++) p(LG.box(0.155, 0.045, 2.3), i % 2 ? WOOD : { c: 0x7a5230, s: S.WOOD, r: 0.8 }, -0.64 + i * 0.16, 0.92, 0); [-1, 1].forEach(function (k) {
          p(new THREE.TorusGeometry(0.66, 0.05, 8, 36).rotateY(PI / 2), WOODD, k * 0.92, 0.7, 0); p(new THREE.TorusGeometry(0.71, 0.018, 6, 36).rotateY(PI / 2).scale(2.4, 1, 1), { c: 0x3a3632, m: 0.8, r: 0.5 }, k * 0.92, 0.7, 0);
          for (i = 0; i < 10; i++) p(LG.cyl(0.02, 0.028, 0.62, 6).translate(0, 0.33, 0), WOOD, k * 0.92, 0.7, 0, i / 10 * PI * 2); p(LG.cyl(0.11, 0.11, 0.26, 12), WOODD, k * 0.92, 0.7, 0, 0, 0, PI / 2);
          p(LG.box(0.05, 0.06, 2.4), WOODD, k * 0.72, 1.32, 0); for (i = 0; i < 6; i++) p(LG.cyl(0.02, 0.02, 0.42, 6), WOOD, k * 0.72, 1.12, -1.05 + i * 0.42); });
        p(LG.cyl(0.045, 0.045, 1.9, 8), WOODD, 0, 0.7, 0, 0, 0, PI / 2); [-1, 1].forEach(function (k) { p(LG.cyl(0.04, 0.05, 2.7, 8), WOOD, k * 0.28, 0.62, 2.2, PI / 2 + 0.24, -k * 0.16); }); p(LG.cyl(0.05, 0.05, 1.5, 8), WOODD, 0, 0.3, 3.4, 0, 0, PI / 2);
        for (i = 0; i < 5; i++) p(SACK, JUTE, -0.35 + (i % 3) * 0.36, 0.94, -0.7 + i * 0.32, 0, i, 0); take(x, z, 2.2, 1.3); },
      trough: function (x, z, a) { var p = put(x, z, a); p(LG.box(1.9, 0.5, 0.75), STONE, 0, 0.25, 0); p(LG.box(1.66, 0.04, 0.52), { c: 0x2a4a50, r: 0.08, m: 0.1 }, 0, 0.49, 0); [-1, 1].forEach(function (k) { p(LG.box(1.9, 0.1, 0.12), STONE, 0, 0.53, k * 0.33); p(LG.box(0.12, 0.1, 0.75), STONE, k * 0.9, 0.53, 0); }); take(x, z, 1.2, 0.8); },
      garden: function (x, z, a) {  LG.gardens.push({ x: x, z: z, rot: a });   // rows of greens behind a low bamboo fence
        var p = put(x, z, a), i, j, G = [0x3f6a26, 0x55802c, 0x2f5a2a]; for (j = 0; j < 4; j++) { p(LG.flute([[0.3, 0], [0.24, 0.1], [0.02, 0.14]], 6, 0.1, 18), { c: 0x4a3422, s: S.EARTH, r: 1 }, -1.35 + j * 0.9, 0, 0, 0, 0, 0, 0.9, 1, 7); for (i = 0; i < 11; i++) for (var l = 0; l < 5; l++) { var q = l * 1.257 + i; p(LG.box(0.05, 0.012, 0.26).translate(0, 0, 0.13), { c: G[(i + l + j) % 3], s: S.LEAF, r: 0.8 }, -1.35 + j * 0.9 + (r() - 0.5) * 0.08, 0.12, -1.9 + i * 0.38, -0.65 - r() * 0.4, q, 0, 1.1 + r() * 0.8); } if (j % 2) for (i = 0; i < 8; i++) p(new THREE.SphereGeometry(0.045, 7, 5), { c: j > 2 ? 0xc02018 : 0xf0a010, r: 0.5 }, -1.35 + j * 0.9 + 0.12, 0.2, -1.7 + i * 0.5); }
        [[0, -2.25, 4, 0], [0, 2.25, 4, 0], [-2, 0, 4.5, PI / 2], [2, 0, 4.5, PI / 2]].forEach(function (f) { [0.28, 0.58].forEach(function (y) { p(LG.cyl(0.016, 0.016, f[2], 5), ROPE, f[0], y, f[1], 0, f[3], PI / 2); }); for (i = 0; i <= f[2] / 0.45; i++) { var u = i * 0.45 - f[2] / 2; p(LG.cyl(0.018, 0.022, 0.78, 5), { c: 0xa88a50, r: 0.9 }, f[0] + (f[3] ? 0 : u), 0.36, f[1] + (f[3] ? u : 0)); } }); take(x, z, 3.1, 0); }
    };
    var beside = ['pots', 'sacks', 'cot', 'wood', 'pots', 'trough', 'cot', 'sacks'], yard = ['garden', 'garden', 'hay', 'cart', 'garden'];
    homes.forEach(function (h) {
      // by the walls: two or three household things; a yard on one side; a shade tree behind
      for (k = 0; k < 3; k++) { var side = r() < 0.5 ? -1 : 1, p = k === 2 ? at(h, (r() - 0.5) * h.w * 0.7 + side * 1.4, h.d / 2 + 1.35) : at(h, side * (h.w / 2 + 1.45), (r() - 0.5) * h.d * 0.8); if (free(p[0], p[1], 0.55, 5)) things[beside[Math.floor(r() * beside.length)]](p[0], p[1], h.rot + (k === 2 ? PI / 2 : 0)); }
      for (k = 0; k < 4; k++) { var q = at(h, (k % 2 ? 1 : -1) * (h.w / 2 + 3.4 + r()), (k < 2 ? 0 : -h.d * 0.7) + (r() - 0.5) * 2); if (free(q[0], q[1], 2.5)) { things[yard[Math.floor(r() * yard.length)]](q[0], q[1], h.rot); break; } }
      for (k = 0; k < 3; k++) { var t = at(h, (r() - 0.5) * (h.w + 9), -(h.d / 2 + 2.6 + r() * 3)); if (free(t[0], t[1], 1.5)) { trees.push([LG.pick(r, ['mango', 'palm', 'mango', 'ashoka', 'peepal']), t[0], t[1], r() * 6.28, 0.55 + r() * 0.25]); take(t[0], t[1], 2.2); break; } }
      for (k = 0; k < 2; k++) { var u = at(h, (r() < 0.5 ? -1 : 1) * (h.w / 2 + 1.1), (r() - 0.5) * h.d); if (free(u[0], u[1], 0.6)) { trees.push(['shrub', u[0], u[1], r() * 6.28, 0.42 + r() * 0.25]); take(u[0], u[1], 0.8); } }
      // washing on the flat roofs
      if (h.flat && r() < 0.6) { var a = at(h, -h.w * 0.34, 0), c = at(h, h.w * 0.34, 0), ty = h.top; [a, c].forEach(function (e) { b.add(LG.cyl(0.035, 0.045, 1.9, 6), WOODD, e[0], ty + 0.95, e[1]); }); b.add(LG.cyl(0.008, 0.008, h.w * 0.68, 4), ROPE, h.x, ty + 1.8, h.z, 0, h.rot, PI / 2); var n = Math.floor(h.w * 0.68 / 1.15); for (k = 0; k < n; k++) { var e = at(h, -h.w * 0.34 + (k + 0.55) * 1.15, 0); b.add(sheet(0.95, 0.9 + r() * 0.65, r()), { c: LG.pick(r, DYES), r: 0.95, s: S.SILK }, e[0], ty + 1.79, e[1], 0, h.rot, 0); } }
    });
    // stone platforms with an old tree, a small shrine and a lamp: where neighbours sit in the evening
    var plat = 0; for (i = 0; i < 400 && plat < 5; i++) { var px = -20 + (r() - 0.5) * 380, pz = 255 + (r() - 0.5) * 300; if (LG.roadDist(px, pz) > 17 || !free(px, pz, 4.6, 8.5)) continue; plat++; var P = put(px, pz, r() * 6);
      P(LG.lathe([[3.4, -0.6], [3.4, 0.12], [3.0, 0.14], [3.0, 0.3], [2.9, 0.34], [2.9, 0.62], [3.05, 0.68], [3.05, 0.8], [0.9, 0.82], [0.9, 0.6], [0.01, 0.6]], 40), STONE, 0, 0, 0); for (k = 0; k < 20; k++) { var qa = k / 20 * PI * 2; P(LG.box(0.3, 0.22, 0.05), CARVE, Math.cos(qa) * 2.92, 0.48, Math.sin(qa) * 2.92, 0, PI / 2 - qa); }
      P(LG.box(0.6, 0.12, 0.5), CARVE, 1.9, 0.86, 0); P(LG.box(0.5, 0.6, 0.4), CARVE, 1.9, 1.2, 0); P(LG.lathe([[0.36, 0], [0.32, 0.1], [0.2, 0.3], [0.08, 0.42], [0.12, 0.5], [0.01, 0.62]], 12), CARVE, 1.9, 1.5, 0); P(LG.box(0.02, 0.36, 0.24), { c: 0xff7a10, r: 0.7, e: 0.05 }, 2.16, 1.2, 0); P(LG.lathe([[0.03, 0], [0.06, 0.02], [0.05, 0.05], [0.01, 0.04]], 10), BRASS, 2.12, 0.92, 0.32);
      trees.push([plat % 2 ? 'peepal' : 'banyan', px, pz, r() * 6, plat % 2 ? 1.0 : 0.62]); take(px, pz, 5, 3.05); LG.seats.push({ x: px, z: pz, r: 2.35, y: 0.8 }); LG.lamps.push([px + 1.9, LG.groundY(px, pz) + 2.3, pz]); }
    // lamp pillars along the streets, strung across with flags
    var posts = 0, STREETS = LG.cityStreets(); STREETS.forEach(function (s, si) {
      var dx = s[2] - s[0], dz = s[3] - s[1], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, ry = Math.atan2(ux, uz);
      for (var d = 14; d < l - 4; d += 17) {
        var cx = s[0] + ux * d, cz = s[1] + uz * d; if (!LG.inCity(cx, cz) || Math.hypot(cx + 10, cz - 290) < 17 || LG.riverDist(cx, cz) < 22 || (LG.reserved && LG.reserved(cx, cz))) continue; var top = [];
        [-1, 1].forEach(function (k) {
          var x = cx + uz * k * 5.3, z = cz - ux * k * 5.3; if (LG.roadDist(x, z) < 4.7 || !free(x, z, 0.3, 4.7)) return; var p = put(x, z, ry);
          p(LG.lathe([[0.34, -0.4], [0.34, 0.12], [0.27, 0.16], [0.24, 0.42], [0.13, 0.5], [0.105, 1.5], [0.15, 1.56], [0.105, 1.64], [0.09, 2.5], [0.17, 2.58], [0.28, 2.66], [0.28, 2.72], [0.02, 2.74]], 16), CARVE, 0, 0, 0); for (var q = 0; q < 4; q++) p(LG.cyl(0.022, 0.022, 0.44, 6), BRASS, (q % 2 ? 0.17 : -0.17), 2.94, (q < 2 ? 0.17 : -0.17)); p(LG.lathe([[0.3, 0], [0.26, 0.06], [0.12, 0.2], [0.05, 0.26], [0.07, 0.32], [0.01, 0.44]], 14), BRASS, 0, 3.16, 0); p(LG.lathe([[0.04, 0], [0.12, 0.05], [0.1, 0.08], [0.02, 0.05]], 12), BRASS, 0, 2.74, 0);
          LG.lamps.push([x, LG.groundY(x, z) + 2.95, z]); take(x, z, 0.5, 0.34); top.push([x, LG.groundY(x, z) + 3.1, z]); });
        posts++; if (top.length === 2 && posts % 2) { var A = top[0], B = top[1], N = 16, pts = [], sag = 0.75; for (k = 0; k <= N; k++) { var f = k / N; pts.push([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f + 1.35 - Math.sin(f * PI) * sag + (k === 0 || k === N ? 0 : 0), A[2] + (B[2] - A[2]) * f]); }
          [A, B].forEach(function (e) { b.add(LG.cyl(0.018, 0.022, 1.5, 6), WOODD, e[0], e[1] + 0.75, e[2]); }); b.add(LG.tube(pts, function () { return 0.009; }, 24, 4), ROPE); for (k = 1; k < N; k++) b.add(flag(0.42, 0.52), { c: DYES[(k + posts) % DYES.length], r: 0.9 }, pts[k][0], pts[k][1], pts[k][2], (r() - 0.5) * 0.3, ry, (r() - 0.5) * 0.15); }
      }
    });
    // the spice and fruit sellers' mats round the market
    for (i = 0; i < 9; i++) { var ma = (i + 0.5) / 9 * PI * 2, mx = -10 + Math.cos(ma) * 18.6, mz = 290 + Math.sin(ma) * 14.6; if (LG.reserved && LG.reserved(mx, mz)) continue; var bad = homes.some(function (h) { return Math.hypot(h.x - mx, h.z - mz) < Math.max(h.w, h.d) / 2 + 1.8; }); if (bad || LG.roadDist(mx, mz) < 3.5) continue; var m = put(mx, mz, -ma + PI / 2);
      m(LG.box(2.1, 0.02, 1.3), { c: LG.pick(r, DYES), r: 0.95, s: S.SILK }, 0, 0.03, 0); for (k = 0; k < 8; k++) { var bx = -0.78 + (k % 4) * 0.52, bz = k < 4 ? -0.3 : 0.28; m(LG.lathe([[0.17, 0], [0.23, 0.09], [0.215, 0.1], [0.02, 0.05]], 16), k % 3 ? ROPE : BRASS, bx, 0.04, bz); if (i % 3 === 2) for (var fr = 0; fr < 7; fr++) m(new THREE.SphereGeometry(0.055, 8, 6), { c: [0xf0a010, 0xc02818, 0x7a9a20][k % 3], r: 0.45 }, bx + Math.cos(fr) * 0.1 * (fr ? 1 : 0), 0.14 + (fr ? 0 : 0.08), bz + Math.sin(fr) * 0.1 * (fr ? 1 : 0)); else m(LG.lathe([[0.2, 0], [0.12, 0.13], [0.03, 0.22], [0.005, 0.24]], 18), { c: SPICE[(k + i) % SPICE.length], r: 1 }, bx, 0.12, bz); } }
    // vegetable plots, orchards, hedges and flowering shrubs fill the open ground between the houses
    function spot2() { return [-20 + (r() - 0.5) * 410, 255 + (r() - 0.5) * 330]; }
    for (i = 0, k = 0; i < 900 && k < 26; i++) { var gq = spot2(); if (free(gq[0], gq[1], 3.1, 8)) { things.garden(gq[0], gq[1], r() * 6.28); k++; } }
    for (i = 0, k = 0; i < 900 && k < 80; i++) { var tq = spot2(); if (free(tq[0], tq[1], 2.4, 7.5)) { trees.push([LG.pick(r, ['mango', 'mango', 'ashoka', 'palm', 'peepal']), tq[0], tq[1], r() * 6.28, 0.6 + r() * 0.35]); take(tq[0], tq[1], 2.8); k++; } }
    for (i = 0, k = 0; i < 1600 && k < 90; i++) { var sq = spot2(); if (!free(sq[0], sq[1], 1.4, 6.6)) continue; k++; var sn = 2 + Math.floor(r() * 3); for (var si = 0; si < sn; si++) trees.push(['shrub', sq[0] + (r() - 0.5) * 2.4, sq[1] + (r() - 0.5) * 2.4, r() * 6.28, 0.35 + r() * 0.4]); take(sq[0], sq[1], 1.7); }
    LG.placeCity(scene, b); return trees;
  };
})();
