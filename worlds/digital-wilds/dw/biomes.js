/* =====================================================================================
   DIGITAL WILDS · biomes: the shape of the world. Pure data + maths, no rendering.

   The Wilds are a 2.8 km square. The Amberwind Steppe (the original hunting ground, with
   the river, the mesas, the first camp and the Vharkhal nest) sits in the middle; eight
   more biomes ring it. Every biome brings its own ground, height profile, colours, grass,
   storm type and wildlife (see bestiary.js).

   DW.BIOMES          the list (index = biome id used everywhere)
   DW.biomeWeights(x, z, out)   blend weights (sum 1) for smooth borders
   DW.biomeAt(x, z)   dominant biome index (fast grid lookup after DW.genWorld())
   DW.genWorld()      fills the height / grass / colour grids (called once by land.js)

   EXPAND: add a biome -> push to BIOMES (centre, colours, height fn) and give it fauna
   in bestiary.js. Everything else (terrain, grass, weather, map, guide) picks it up.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit;
  var DW = window.DW = window.DW || {};
  var HALF = 1400, SIZE = 2800, N = 700, STEP = SIZE / N, P = N + 1;
  DW.HALF = HALF; DW.SIZE = SIZE; DW.N = N; DW.STEP = STEP; DW.P = P;
  DW.WATER = -3.5;
  DW.CAMP = { x: -180, z: 160 };
  DW.NEST = { x: 220, z: -200 };
  function ss(a, b, x) { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
  DW.ss = ss;
  function fbm(x, z, o) { return K.fbm2(x, z, o); }
  function ridge(x, z, o) { var v = 0, a = 0.5, f = 1; for (var i = 0; i < o; i++) { var n = 1 - Math.abs(K.noise2(x * f, z * f) * 2 - 1); v += a * n * n; f *= 2.07; a *= 0.5; } return v; }
  function riverZ(x) { return 60 * Math.sin(x * 0.006) + 40 + 25 * Math.sin(x * 0.017 + 1.3); }
  DW.riverZ = riverZ;
  function hex(h) { return [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255]; }

  /* ---------------------------------------------------------------- the biomes
     c: centre, bias: how far it reaches (bigger = larger region)
     ground: [grass, grass2, dry/floor, rock, rock2, rock3, low/sand]
     grass: density, blade height, base/tip colours, flower colour
     storm: what a TEMPEST looks like here: dust | rain | snow | ash | glare
     look: tints applied on top of the global weather
     tex: CC0 photo textures (assets/dw-cc0) land.js splats here: g ground (gs m per tile), c cliff (cs m), rock boulders */
  var R = 980;
  function ring(deg) { var a = deg * Math.PI / 180; return [Math.sin(a) * R, -Math.cos(a) * R]; }
  DW.BIOMES = [
    { id: 'steppe', name: 'Amberwind Steppe', c: [0, 0], bias: 330, blurb: 'Rolling golden grassland cut by a river canyon and red mesas. Lantern acacias, herds everywhere and the Vharkhal\'s nest.',
      ground: [0x947c48, 0xa28852, 0xb49464, 0x9a6040, 0xc48a5a, 0x6a4232, 0xc8a670], grass: { d: 1, h: 1.6, base: 0x7a5e2a, tip: 0xd2ac5e, tip2: 0xe6ca7c, flower: 0xe8d090, pale: 0.4 },
      tex: { g: 'aerial_grass_rock', g2: 'dry_ground_rocks', gs: 5, c: 'cliff_side', cs: 14, rock: 'rock_boulder_dry' },
      storm: 'dust', look: { fog: [1.12, 1.0, 0.82], fogMul: 1.3, sun: [1.1, 0.97, 0.8], hor: [1.15, 0.98, 0.78] }, map: '#8a8a3a' },
    { id: 'glasswood', name: 'Glasswood', c: ring(0), bias: 0, blurb: 'A cathedral forest of giant trees whose leaves grow into glassy, glowing crystal. Misty, quiet, full of eyes.',
      ground: [0x2f4a22, 0x3d5e2a, 0x4a3a28, 0x5a6068, 0x77808a, 0x3a3f46, 0x5a4a32], grass: { d: 1, h: 1.35, base: 0x0b1a0c, tip: 0x3a6a30, tip2: 0x4f8a50, flower: 0x8af0ff },
      tex: { g: 'forest_leaves_02', g2: 'brown_mud_leaves_01', gs: 4, c: 'rock_face_03', cs: 10, rock: 'mossy_rock' },
      storm: 'rain', look: { fog: [0.7, 0.92, 0.9], fogMul: 1.6, sun: [0.9, 1.0, 0.95], hor: [0.75, 0.95, 0.95] }, map: '#2f6a4a' },
    { id: 'rimefang', name: 'Rimefang Heights', c: ring(45), bias: 0, blurb: 'Wind-scoured peaks and ice spires above the clouds. Thin air, deep snow and the loudest silence in the Wilds.',
      ground: [0x5d6a4a, 0x6f7a5a, 0xe8eef5, 0x6a6f7a, 0x8a909a, 0x4a4f5a, 0xdfe6ef], grass: { d: 0.3, h: 0.7, base: 0x1a2418, tip: 0x8a9a80, tip2: 0xcfd8d0, flower: 0xc8e0ff, pale: 0.35 },
      tex: { g: 'snow_02', gs: 6, c: 'rock_face_03', cs: 12, rock: 'rock_boulder_dry' },
      storm: 'snow', look: { fog: [0.92, 0.96, 1.1], fogMul: 1.2, sun: [0.95, 1.0, 1.08], hor: [0.95, 1.0, 1.12] }, map: '#c8d4e4' },
    { id: 'rustbloom', name: 'Rustbloom Canyons', c: ring(90), bias: 0, blurb: 'Terraced red canyons where copper-leaved trees bloom out of the rock. Echoes carry for kilometres.',
      ground: [0x8e5c30, 0x9c6a3a, 0xb07e52, 0xb0552e, 0xd98a4a, 0x6a2e22, 0xc89a6a], grass: { d: 0.72, h: 0.95, base: 0x6a4a22, tip: 0xc8945c, tip2: 0xd8b87c, flower: 0xff6a3a, pale: 0.55 },
      tex: { g: 'red_laterite_soil_stones', g2: 'dry_ground_rocks', gs: 4, c: 'cliff_side', cs: 12, rock: 'rock_boulder_dry' },
      storm: 'dust', look: { fog: [1.1, 0.85, 0.7], fogMul: 1.1, sun: [1.05, 0.92, 0.82], hor: [1.12, 0.85, 0.7] }, map: '#b0552e' },
    { id: 'emberfault', name: 'Emberfault', c: ring(135), bias: 0, blurb: 'Black basalt split by rivers of lava. Ash falls like snow and the ground hums with heat. Do not stand in the glow.',
      ground: [0x3a3430, 0x4a3e36, 0x2a2624, 0x1c1a1c, 0x3a2a26, 0x141214, 0x4a3a30], grass: { d: 0.13, h: 0.7, base: 0x2a2418, tip: 0x8a7a50, tip2: 0x9c8a5a, flower: 0xff7a30, pale: 0.5 },
      tex: { g: 'aerial_rocks_04', gs: 5, c: 'rock_face_03', cs: 9, rock: 'rock_face_03' },
      storm: 'ash', look: { fog: [0.75, 0.6, 0.55], fogMul: 1.7, sun: [1.08, 0.78, 0.6], hor: [0.9, 0.55, 0.42] }, map: '#3a2a26' },
    { id: 'saltglare', name: 'Saltglare Flats', c: ring(180), bias: 0, blurb: 'A dead inland sea turned to a blinding white crust. Crystal pillars, mirages, and things that burrow.',
      ground: [0xd8d0c4, 0xe6c6c0, 0xe9e4dc, 0xbfb4a8, 0xd8c8b8, 0x9a8a80, 0xf2eee8], grass: { d: 0.09, h: 0.65, base: 0x5a5038, tip: 0xc8b890, tip2: 0xdccca4, flower: 0xffb0c0, pale: 0.7 },
      tex: { g: 'sand_01', g2: 'dry_ground_rocks', gs: 5, c: 'cliff_side', cs: 12, rock: 'rock_boulder_dry' },
      storm: 'glare', look: { fog: [1.15, 1.1, 1.08], fogMul: 0.9, sun: [1.1, 1.05, 1.0], hor: [1.2, 1.15, 1.1] }, map: '#e9e4dc' },
    { id: 'ossuary', name: 'Ossuary Barrens', c: ring(225), bias: 0, blurb: 'Pale dunes over the bones of giants long gone. Whole ribcages rise from the sand like ruined halls.',
      ground: [0x9a9060, 0xaa9a6a, 0xcdbb94, 0x9a8a72, 0xb8a888, 0x6a5e4e, 0xd8c8a0], grass: { d: 0.45, h: 0.85, base: 0x6a6040, tip: 0xcabf94, tip2: 0xdcd2a8, flower: 0xe8e0c0, pale: 0.78 },
      tex: { g: 'dry_ground_rocks', g2: 'sand_01', gs: 5, c: 'cliff_side', cs: 12, rock: 'rock_boulder_dry' },
      storm: 'dust', look: { fog: [1.05, 1.0, 0.88], fogMul: 1.05, sun: [1.05, 1.0, 0.9], hor: [1.08, 1.0, 0.86] }, map: '#cdbb94' },
    { id: 'driftstone', name: 'Driftstone Spires', c: ring(270), bias: 0, blurb: 'Needle spires with boulders that hang in the air, held by an old pull nobody understands. Violet grass, high winds.',
      ground: [0x4e6a52, 0x6a7a5a, 0x7a7068, 0x6a6070, 0x8a8094, 0x4a4256, 0x9a9080], grass: { d: 0.85, h: 1.0, base: 0x3a3e40, tip: 0x8a9488, tip2: 0xa898bc, flower: 0xd08aff, pale: 0.55 },
      tex: { g: 'aerial_grass_rock', g2: 'dry_ground_rocks', gs: 5, c: 'rock_face_03', cs: 11, rock: 'mossy_rock' },
      storm: 'rain', look: { fog: [0.92, 0.9, 1.05], fogMul: 1.15, sun: [0.98, 0.96, 1.05], hor: [0.95, 0.92, 1.08] }, map: '#6a6080' },
    { id: 'mirelight', name: 'Mirelight Fen', c: ring(315), bias: 40, blurb: 'Warm black water, mangrove knees and fungus that glows after dark. Fireflies by the million. Everything here bites.',
      ground: [0x3e4e24, 0x4a5a2a, 0x3a3424, 0x4a4a3a, 0x5a5a48, 0x2a2a20, 0x3a3020], grass: { d: 1, h: 1.6, base: 0x0c140a, tip: 0x5a7030, tip2: 0x7a8a3a, flower: 0x9aff6a },
      tex: { g: 'brown_mud_leaves_01', g2: 'forest_leaves_02', gs: 4, c: 'rock_face_03', cs: 10, rock: 'mossy_rock' },
      storm: 'rain', look: { fog: [0.78, 0.9, 0.72], fogMul: 1.5, sun: [0.95, 1.0, 0.85], hor: [0.8, 0.92, 0.75] }, map: '#3a5a34' }
  ];
  var NB = DW.BIOMES.length;
  DW.BIOMES.forEach(function (b, i) { b.i = i; b.g = b.ground.map(hex); });
  DW.biomeIndex = {}; DW.BIOMES.forEach(function (b, i) { DW.biomeIndex[b.id] = i; });

  /* ---------------------------------------------------------------- biome weights */
  DW.biomeWeights = function (x, z, out) {
    out = out || new Float32Array(NB);
    var wx = x + (fbm(x * 0.0016 + 3.1, z * 0.0016 - 7.7, 3) - 0.5) * 420, wz = z + (fbm(x * 0.0016 - 9.3, z * 0.0016 + 1.9, 3) - 0.5) * 420;
    var best = 1e9, d = out;
    for (var i = 0; i < NB; i++) { var b = DW.BIOMES[i]; d[i] = Math.hypot(wx - b.c[0], wz - b.c[1]) - b.bias; if (d[i] < best) best = d[i]; }
    var sum = 0;
    for (i = 0; i < NB; i++) { var w = Math.exp(-(d[i] - best) / 34); w = w < 0.004 ? 0 : w; d[i] = w; sum += w; }
    for (i = 0; i < NB; i++) d[i] /= sum;
    return d;
  };

  /* ---------------------------------------------------------------- per-biome height */
  var HF = [
    function steppe(x, z, o) {
      var h = (fbm(x * 0.0042 + 11.3, z * 0.0042 + 7.1, 5) - 0.47) * 62;
      h += (fbm(x * 0.021 + 3.7, z * 0.021 - 5.2, 3) - 0.47) * 5;
      var dc = Math.hypot(x - DW.CAMP.x, z - DW.CAMP.z), dn = Math.hypot(x - DW.NEST.x, z - DW.NEST.z);
      var keep = ss(70, 120, Math.min(dc, dn));
      var m = fbm(x * 0.0026 - 20.5, z * 0.0026 + 40.2, 4);
      var mesa = ss(0.565, 0.6, m) * keep, mesa2 = ss(0.635, 0.665, m) * keep;
      o.mesa = mesa;
      return h * (1 - mesa * 0.5) + mesa * 32 + mesa2 * 17;
    },
    function glasswood(x, z, o) {
      var h = 6 + (fbm(x * 0.003 + 5, z * 0.003 - 2, 5) - 0.45) * 52;
      h -= Math.pow(1 - Math.abs(fbm(x * 0.006 + 40, z * 0.006, 3) * 2 - 1), 6) * 9;   // ravines
      return h;
    },
    function rimefang(x, z, o) {
      var r = ridge(x * 0.0024 + 7, z * 0.0024 + 3, 5);
      var h = 18 + r * 150 + (fbm(x * 0.012, z * 0.012, 3) - 0.5) * 10;
      // a few broad passes so you can actually get up there
      var pass = ss(0.42, 0.58, fbm(x * 0.0035 - 30, z * 0.0035 + 12, 3));
      h = h * (1 - pass * 0.62) + pass * 26;
      o.mesa = ss(70, 110, h) * 0.6;
      return h;
    },
    function rustbloom(x, z, o) {
      var b = (fbm(x * 0.0032 - 3, z * 0.0032 + 9, 5) - 0.42) * 120;
      var step = 13, f = b / step, fl = Math.floor(f), fr = f - fl;
      var terr = (fl + ss(0.72, 0.94, fr)) * step;                         // flat terraces, sharp risers
      var cut = Math.pow(1 - Math.abs(fbm(x * 0.0045 + 20, z * 0.0045 - 4, 4) * 2 - 1), 8);
      var h = terr * (1 - cut * 0.85) - cut * 6;
      o.mesa = ss(0.2, 0.75, fr) * ss(8, 20, b) * 0.9;
      return h;
    },
    function emberfault(x, z, o) {
      var r = ridge(x * 0.0042 + 2, z * 0.0042 - 6, 4);
      var h = 8 + r * 46 + (fbm(x * 0.02, z * 0.02, 2) - 0.5) * 4;
      var ch = Math.abs(fbm(x * 0.0035 - 11, z * 0.0035 + 23, 4) - 0.5);
      var lava = 1 - ss(0.012, 0.03, ch);
      h = h * (1 - lava) + 1.6 * lava;
      o.lava = lava;
      return h;
    },
    function saltglare(x, z, o) {
      var h = 2.6 + (fbm(x * 0.004, z * 0.004, 3) - 0.5) * 2.2;
      var mound = ss(0.62, 0.75, fbm(x * 0.006 + 70, z * 0.006 - 70, 3));
      o.salt = 1 - mound * 0.6;
      return h + mound * 14;
    },
    function ossuary(x, z, o) {
      var wx = x + (fbm(x * 0.004, z * 0.004, 2) - 0.5) * 160;
      var dune = Math.pow(0.5 + 0.5 * Math.sin(wx * 0.022 + z * 0.006), 1.6) * 11;
      return 3 + dune + (fbm(x * 0.0028 + 50, z * 0.0028, 4) - 0.45) * 28;
    },
    function driftstone(x, z, o) {
      var h = 14 + (fbm(x * 0.0034 - 60, z * 0.0034 + 31, 5) - 0.45) * 60;
      var r = ridge(x * 0.006, z * 0.006, 3); h += r * 12;
      o.mesa = ss(0.55, 0.8, r) * 0.4;
      return h;
    },
    function mirelight(x, z, o) {
      var n = fbm(x * 0.008 + 3, z * 0.008 + 3, 4);
      var h = DW.WATER - 1.8 + n * 6.2 + (fbm(x * 0.0025, z * 0.0025, 3) - 0.5) * 6;
      o.wet = 1;
      return h;
    }
  ];

  /* ---------------------------------------------------------------- grids */
  var H = DW.H = new Float32Array(P * P), G = DW.G = new Float32Array(P * P), MESA = DW.MESA = new Float32Array(P * P);
  var BI = DW.BI = new Uint8Array(P * P), MAT = DW.MAT = new Float32Array(P * P * 4), COL = DW.COL = new Float32Array(P * P * 3), NRM = DW.NRM = new Float32Array(P * P * 3);
  var LAVA = DW.LAVA = new Float32Array(P * P);
  // ground-cover style weights for the land shader (0-255): x rustbloom scrub, y emberfault ash, z saltglare crust, w ossuary bone/scree
  var COV = DW.COV = new Uint8Array(P * P * 4), COVI = [3, 4, 5, 6];
  function sample(arr, x, z) {
    var fx = (x + HALF) / STEP, fz = (z + HALF) / STEP;
    if (fx < 0) fx = 0; if (fz < 0) fz = 0; if (fx > N - 0.001) fx = N - 0.001; if (fz > N - 0.001) fz = N - 0.001;
    var ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, a = iz * P + ix;
    return (arr[a] * (1 - tx) + arr[a + 1] * tx) * (1 - tz) + (arr[a + P] * (1 - tx) + arr[a + P + 1] * tx) * tz;
  }
  DW.sampleGrid = sample;
  DW.height = function (x, z) { return sample(H, x, z); };
  DW.grass = function (x, z) { return sample(G, x, z); };
  DW.mesa = function (x, z) { return sample(MESA, x, z); };
  DW.lava = function (x, z) { return sample(LAVA, x, z); };
  DW.biomeAt = function (x, z) { var i = Math.round((x + HALF) / STEP), j = Math.round((z + HALF) / STEP); i = i < 0 ? 0 : i > N ? N : i; j = j < 0 ? 0 : j > N ? N : j; return BI[j * P + i]; };
  DW.ground = function (x, z) { return Math.max(DW.height(x, z), DW.WATER - 1.15); };
  DW.slope = function (x, z) { var e = 1.5; return Math.hypot(DW.height(x + e, z) - DW.height(x - e, z), DW.height(x, z + e) - DW.height(x, z - e)) / (2 * e); };
  DW.normal = function (x, z, out) { var e = 1.5; out = out || new THREE.Vector3(); return out.set(DW.height(x - e, z) - DW.height(x + e, z), 2 * e, DW.height(x, z - e) - DW.height(x, z + e)).normalize(); };
  DW.inBounds = function (x, z) { return Math.abs(x) < HALF - 90 && Math.abs(z) < HALF - 90; };
  /* nearest dry, walkable spot: monsters spawn and roam on land, not in rivers, lava or cliffs */
  DW.walkable = function (x, z) { return DW.inBounds(x, z) && DW.height(x, z) > DW.WATER + 0.6 && DW.slope(x, z) < 0.45 && DW.mesa(x, z) < 0.3 && DW.lava(x, z) < 0.1; };
  DW.findLand = function (x, z, out, maxR) {
    out = out || new THREE.Vector3();
    for (var r = 0; r < (maxR || 220); r += 6) for (var a = 0; a < 12; a++) {
      var px = x + Math.cos(a / 12 * 6.283) * r, pz = z + Math.sin(a / 12 * 6.283) * r;
      if (DW.walkable(px, pz)) return out.set(px, DW.height(px, pz), pz);
      if (r === 0) break;
    }
    return out.set(x, DW.height(x, z), z);
  };

  DW.genWorld = function () {
    var w = new Float32Array(NB), o = {}, t0 = performance.now();
    for (var j = 0; j < P; j++) for (var i = 0; i < P; i++) {
      var x = -HALF + i * STEP, z = -HALF + j * STEP, k = j * P + i;
      DW.biomeWeights(x, z, w);
      var h = 0, mesa = 0, lava = 0, salt = 0, wet = 0, bi = 0, bw = 0;
      for (var b = 0; b < NB; b++) {
        if (w[b] <= 0) continue;
        o.mesa = 0; o.lava = 0; o.salt = 0; o.wet = 0;
        h += HF[b](x, z, o) * w[b]; mesa += o.mesa * w[b]; lava += o.lava * w[b]; salt += o.salt * w[b]; wet += o.wet * w[b];
        if (w[b] > bw) { bw = w[b]; bi = b; }
      }
      // the river runs through the steppe and on into the canyons
      var riverOn = w[0] + w[3] * 0.9;
      if (riverOn > 0.05 && x > -900 && x < 1250) {
        var d = Math.abs(z - riverZ(x)), rv = (1 - ss(5, 30, d)) * ss(0.05, 0.6, riverOn) * ss(-900, -780, x) * (1 - ss(1100, 1250, x));
        h = h * (1 - rv) - 5.4 * rv; mesa *= 1 - rv;
      }
      // camp meadow and the nest basin (with a broken rim)
      var dc = Math.hypot(x - DW.CAMP.x, z - DW.CAMP.z), dn = Math.hypot(x - DW.NEST.x, z - DW.NEST.z);
      if (dc < 70) { var fc = 1 - ss(22, 60, dc); h = h * (1 - fc) + 3.2 * fc; mesa *= 1 - fc; }
      if (dn < 60) { var fn = 1 - ss(28, 62, dn); h = h * (1 - fn) + 5 * fn; mesa *= 1 - fn; h += ss(24, 32, dn) * (1 - ss(34, 48, dn)) * 6 * (0.6 + 0.4 * Math.sin(Math.atan2(z - DW.NEST.z, x - DW.NEST.x) * 5)); }
      // the world's edge: a mountain wall
      var e = Math.max(Math.abs(x), Math.abs(z)), ed = ss(HALF - 170, HALF - 10, e); h += ed * ed * 220 * (0.7 + 0.3 * fbm(x * 0.01, z * 0.01, 2)); mesa = Math.max(mesa, ed);
      H[k] = h; MESA[k] = mesa; BI[k] = bi; LAVA[k] = lava;
      MAT[k * 4 + 1] = lava; MAT[k * 4 + 2] = salt; MAT[k * 4 + 3] = wet;
      // stash weights of the two strongest biomes for colouring
      COL[k * 3] = bi;
    }
    // slope, normals, colours, grass, snow, AO
    var c = [0, 0, 0], tmpW = w;
    for (j = 0; j < P; j++) for (i = 0; i < P; i++) {
      k = j * P + i;
      var iL = Math.max(0, i - 1), iR = Math.min(N, i + 1), jD = Math.max(0, j - 1), jU = Math.min(N, j + 1);
      var hx = H[j * P + iR] - H[j * P + iL], hz = H[jU * P + i] - H[jD * P + i];
      var sl = Math.hypot(hx, hz) / (2 * STEP);
      var nx = -hx / (2 * STEP), nz = -hz / (2 * STEP), nl = Math.sqrt(nx * nx + 1 + nz * nz);
      NRM[k * 3] = nx / nl; NRM[k * 3 + 1] = 1 / nl; NRM[k * 3 + 2] = nz / nl;
      var x2 = -HALF + i * STEP, z2 = -HALF + j * STEP, hh = H[k];
      DW.biomeWeights(x2, z2, tmpW);
      var nzv = fbm(x2 * 0.02, z2 * 0.02, 3), nzv2 = fbm(x2 * 0.006 + 9, z2 * 0.006, 3);
      var r = 0, g = 0, bl = 0, gr = 0, snow = 0;
      for (var b2 = 0; b2 < NB; b2++) {
        var wb = tmpW[b2]; if (wb <= 0) continue;
        var B = DW.BIOMES[b2], gc = B.g;
        // grass -> grass2 -> dry floor
        var t1 = ss(0.4, 0.62, nzv), t2 = ss(0.5, 0.75, nzv2) * 0.8;
        c[0] = gc[0][0] + (gc[1][0] - gc[0][0]) * t1; c[1] = gc[0][1] + (gc[1][1] - gc[0][1]) * t1; c[2] = gc[0][2] + (gc[1][2] - gc[0][2]) * t1;
        c[0] += (gc[2][0] - c[0]) * t2; c[1] += (gc[2][1] - c[1]) * t2; c[2] += (gc[2][2] - c[2]) * t2;
        // rock on slopes / mesas with strata bands
        var rock = Math.max(ss(0.45, 0.85, sl), MESA[k] * ss(0.2, 0.5, sl));
        var band = 0.5 + 0.5 * Math.sin(hh * 0.9 + nzv * 4), band2 = ss(0.7, 1, Math.sin(hh * 0.35 + 1.3)) * 0.6;
        var rc0 = gc[3][0] + (gc[4][0] - gc[3][0]) * band * 0.7, rc1 = gc[3][1] + (gc[4][1] - gc[3][1]) * band * 0.7, rc2 = gc[3][2] + (gc[4][2] - gc[3][2]) * band * 0.7;
        rc0 += (gc[5][0] - rc0) * band2; rc1 += (gc[5][1] - rc1) * band2; rc2 += (gc[5][2] - rc2) * band2;
        c[0] += (rc0 - c[0]) * rock; c[1] += (rc1 - c[1]) * rock; c[2] += (rc2 - c[2]) * rock;
        // low ground / beaches
        var low = ss(-0.2, -1.6, hh) * (1 - rock * 0.5);
        c[0] += (gc[6][0] - c[0]) * low; c[1] += (gc[6][1] - c[1]) * low; c[2] += (gc[6][2] - c[2]) * low;
        r += c[0] * wb; g += c[1] * wb; bl += c[2] * wb;
        // grass density
        var gd = B.grass.d * (1 - ss(0.35, 0.65, sl)) * (1 - MESA[k] * 0.7);
        if (b2 === 2) { gd *= 1 - ss(30, 48, hh); snow += wb * ss(26, 44, hh + nzv * 12) * (1 - ss(0.7, 1.1, sl) * 0.7); }
        if (b2 === 4) gd *= 1 - LAVA[k];
        gr += gd * wb;
      }
      // wet edges darken
      var wetEdge = ss(-3.2, -4.6, hh); r *= 1 - wetEdge * 0.4; g *= 1 - wetEdge * 0.4; bl *= 1 - wetEdge * 0.35;
      // ambient occlusion from local curvature (valleys and crevices darker)
      var avg = 0, cnt = 0;
      for (var dj = -3; dj <= 3; dj += 3) for (var di = -3; di <= 3; di += 3) { var ii = Math.min(N, Math.max(0, i + di)), jj = Math.min(N, Math.max(0, j + dj)); avg += H[jj * P + ii]; cnt++; }
      avg /= cnt; var ao = 1 - Math.min(0.38, Math.max(0, (avg - hh) * 0.06)) + Math.min(0.08, Math.max(0, (hh - avg) * 0.02));
      COL[k * 3] = r * ao; COL[k * 3 + 1] = g * ao; COL[k * 3 + 2] = bl * ao;
      MAT[k * 4] = snow;
      for (var cv = 0; cv < 4; cv++) COV[k * 4 + cv] = Math.round(Math.min(1, Math.max(0, tmpW[COVI[cv]] || 0)) * 255);
      gr *= 0.55 + 0.45 * ss(0.3, 0.55, fbm(x2 * 0.03, z2 * 0.03, 2));
      gr *= ss(-2.2, -0.8, hh) + MAT[k * 4 + 3] * ss(-4.2, -3.2, hh);    // fen reeds grow in the shallows too
      gr *= 1 - snow * 0.9;
      var dc2 = Math.hypot(x2 - DW.CAMP.x, z2 - DW.CAMP.z); gr *= ss(6, 14, dc2);
      G[k] = Math.min(1, gr);
      MESA[k] = Math.max(MESA[k], 0);
    }
    DW.genMs = performance.now() - t0;
  };
})();
