/* =====================================================================================
   THE LAND OF THE GODS · the realm of Bhumi. Terrain, rivers, lakes, the sea, roads,
   forests and grass. Buildings are in arch.js, people and animals in life.js.

   3.2 km square, north is -Z. The Himalaya rise in the north to Mount Kailasa.
   The river Mandakini runs from the snows past the capital Vajrapuri to the eastern sea.
   LG.height(x, z) = ground height. LG.REGIONS = every territory and shrine.
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, K = OASIS.Kit;
  var noise = K.noise2, fbm = K.fbm2, sm = LG.smooth, clamp = LG.clamp, lerp = LG.lerp;
  var HALF = 1600, BOUND = 1480;
  LG.HALF = HALF; LG.BOUND = BOUND;
  LG.SEA = -1.2;

  /* ---------------------------------------------------------------- territories and sacred places */
  LG.REGIONS = [
    { id: 'vajrapuri', name: 'Vajrapuri', sub: 'Your capital · city of the thunderbolt', x: -20, z: 250, r: 230, kind: 'capital', color: '#ffd27a' },
    { id: 'kanakavana', name: 'Kanakavana', sub: 'The Golden Forest · rakshasa horde', x: -760, z: 160, r: 260, kind: 'territory', color: '#e8b04a', power: 60, tribute: 120 },
    { id: 'marudesha', name: 'Marudesha', sub: 'The Desert Crown · King Durjaya', x: 820, z: 480, r: 280, kind: 'territory', color: '#e7905a', power: 110, tribute: 220 },
    { id: 'nagahrada', name: 'Nagahrada', sub: 'Lake of Serpents · Varuna\'s waters', x: -600, z: -560, r: 220, kind: 'territory', color: '#5ad1c8', power: 90, tribute: 160 },
    { id: 'agnigiri', name: 'Agnigiri', sub: 'The Fire Mountain · Agni\'s altar', x: 920, z: -330, r: 230, kind: 'territory', color: '#ff6a3a', power: 130, tribute: 180 },
    { id: 'yamadvara', name: 'Yamadvara', sub: 'Gate of Yama · the southern ravine', x: -470, z: 1080, r: 200, kind: 'territory', color: '#8a9bd8', power: 150, tribute: 140 },
    { id: 'pushkara', name: 'Pushkara', sub: 'Lotus Lake of Brahma', x: 430, z: 1010, r: 180, kind: 'shrine', color: '#ff9ad0' },
    { id: 'kshira', name: 'Kshira Tirtha', sub: 'Isle of Vishnu in the eastern sea', x: 1180, z: 1120, r: 150, kind: 'shrine', color: '#7ab8ff' },
    { id: 'vindhya', name: 'Vindhyavasini', sub: 'Durga\'s hill temple', x: -1120, z: 640, r: 160, kind: 'shrine', color: '#ff5a5a' },
    { id: 'skanda', name: 'Skandagiri', sub: 'Hill of Kartikeya', x: 360, z: -520, r: 150, kind: 'shrine', color: '#7dff9a' },
    { id: 'vayu', name: 'Vayu Shikhara', sub: 'Cliff of the Wind God', x: -1080, z: -140, r: 130, kind: 'shrine', color: '#cfe8ff' },
    { id: 'himavat', name: 'Himavat', sub: 'Foothills of the snows · Manasa lake', x: -40, z: -840, r: 220, kind: 'sacred', color: '#e8f2ff' },
    { id: 'kailasa', name: 'Kailasa', sub: 'Abode of Mahadeva', x: 0, z: -1260, r: 260, kind: 'sacred', color: '#ffffff' }
  ];
  LG.region = function (id) { for (var i = 0; i < LG.REGIONS.length; i++) if (LG.REGIONS[i].id === id) return LG.REGIONS[i]; return null; };
  LG.regionAt = function (x, z) {
    var best = null, bd = 1e9;
    LG.REGIONS.forEach(function (r) { var d = Math.hypot(x - r.x, z - r.z); if (d < r.r && d / r.r < bd) { bd = d / r.r; best = r; } });
    return best;
  };

  /* river Mandakini: from the snows to the sea */
  var RIVER = [[-70, -800], [-50, -640], [-10, -470], [40, -300], [90, -110], [125, 70], [140, 250], [185, 430], [300, 610], [500, 790], [740, 960], [960, 1110], [1160, 1260], [1400, 1420]];
  LG.RIVER = RIVER;
  /* roads from the capital (dirt + stone) */
  var ROADS = [
    [[-20, 250], [-200, 230], [-420, 200], [-620, 170], [-760, 160]],
    [[-20, 250], [160, 330], [380, 400], [600, 450], [820, 480]],
    [[-20, 250], [-120, 60], [-300, -200], [-480, -420], [-600, -560]],
    [[-20, 250], [80, 40], [300, -200], [360, -520], [600, -420], [920, -330]],
    [[-20, 250], [-150, 520], [-320, 820], [-470, 1080]],
    [[-20, 250], [120, 520], [300, 800], [430, 1010]],
    [[-760, 160], [-930, 380], [-1120, 640]],
    [[-760, 160], [-950, 0], [-1080, -140]],
    [[80, 40], [30, -350], [-20, -620], [-40, -840]],
    [[-40, -840], [-20, -980], [0, -1080]]
  ];
  LG.ROADS = ROADS;

  function segDist(px, pz, ax, az, bx, bz) {
    var vx = bx - ax, vz = bz - az, wx = px - ax, wz = pz - az, l2 = vx * vx + vz * vz;
    var t = l2 > 0 ? clamp((wx * vx + wz * vz) / l2, 0, 1) : 0;
    var dx = wx - vx * t, dz = wz - vz * t; return [Math.sqrt(dx * dx + dz * dz), t];
  }
  /* distance to a road or river and how far along it. Its pieces are measured once: x, z, direction, length squared,
     length, length so far; and the box round it all, so a line that cannot be the nearest is passed over */
  function lineOf(pts) {
    var n = pts.length - 1, L = new Float64Array(n * 7), acc = 0, b = [1e9, 1e9, -1e9, -1e9];
    pts.forEach(function (p) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); });
    for (var i = 0; i < n; i++) { var a = pts[i], c = pts[i + 1], vx = c[0] - a[0], vz = c[1] - a[1], l = Math.hypot(vx, vz); L.set([a[0], a[1], vx, vz, vx * vx + vz * vz, l, acc], i * 7); acc += l; }
    pts.line = L; pts.box = b; pts.total = acc; return L;
  }
  var _pd = [0, 0];
  function polyDist(px, pz, pts, most) {
    var L = pts.line || lineOf(pts), best = 1e18, along = 0;
    if (most) { var b = pts.box, ex = px < b[0] ? b[0] - px : px > b[2] ? px - b[2] : 0, ez = pz < b[1] ? b[1] - pz : pz > b[3] ? pz - b[3] : 0; if (ex * ex + ez * ez > most * most) { _pd[0] = 1e9; return _pd; } }
    for (var i = 0; i < L.length; i += 7) {
      var wx = px - L[i], wz = pz - L[i + 1], vx = L[i + 2], vz = L[i + 3], l2 = L[i + 4];
      if (Math.abs(wx) > 600 && Math.abs(wx - vx) > 600) continue;
      var t = l2 > 0 ? (wx * vx + wz * vz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      var dx = wx - vx * t, dz = wz - vz * t, d = dx * dx + dz * dz;
      if (d < best) { best = d; along = L[i + 6] + t * L[i + 5]; }
    }
    _pd[0] = best < 1e18 ? Math.sqrt(best) : 1e9; _pd[1] = along; return _pd;
  }
  LG.riverDist = function (x, z) { return polyDist(x, z, RIVER)[0]; };
  LG.roadDist = function (x, z) {
    var best = 1e9;
    for (var i = 0; i < ROADS.length; i++) { var d = polyDist(x, z, ROADS[i], best)[0]; if (d < best) best = d; }
    return best;
  };

  /* hills, basins, the volcano and the sacred peak */
  function bump(x, z, cx, cz, r, h, p) { var d = Math.hypot(x - cx, z - cz) / r; return d >= 1 ? 0 : h * Math.pow(1 - d * d, p || 2); }

  /* the raw land (before the river is carved) */
  function landH(x, z) {
    var h = 4 + (fbm(x * 0.0022 + 3.1, z * 0.0022 - 1.7, 4) - 0.5) * 22 + (fbm(x * 0.011, z * 0.011, 3) - 0.5) * 4;
    // the Himalaya
    var north = sm(-480, -1150, z);
    if (north > 0) {
      var rn = noise(x * 0.0042 + 7, z * 0.0042), ridge = 1 - Math.abs(rn * 2 - 1); ridge = ridge * ridge;
      var m = 90 + ridge * 230 + fbm(x * 0.007, z * 0.007, 5) * 140;
      h += north * m * (0.55 + 0.45 * sm(-700, -1300, z));
    }
    // Kailasa: a four-faced pyramid with horizontal strata, alone above the range
    var kx = x - 0, kz = z + 1260;
    var dia = (Math.abs(kx + kz) + Math.abs(kx - kz)) * 0.7071 * 0.92 + Math.hypot(kx, kz) * 0.08;
    var kk = Math.max(0, 1 - dia / 430);
    if (kk > 0) {
      var kh = 60 + 560 * Math.pow(kk, 1.2);
      var strata = Math.sin(kh * 0.16) * 2.2 * kk;
      kh += strata + (fbm(x * 0.03, z * 0.03, 3) - 0.5) * 10 * kk;
      h = Math.max(h, lerp(h, kh, sm(0, 0.2, kk)));
    }
    // Manasa lake in the foothills
    h -= bump(x, z, -260, -900, 120, 26, 1.5);
    // capital plateau (palace) and gentle town terraces
    var cap = bump(x, z, -110, 200, 120, 1, 1); if (cap > 0) h = lerp(h, 16, sm(0, 0.35, cap));
    var town = bump(x, z, -10, 260, 260, 1, 1); if (town > 0) h = lerp(h, Math.max(h * 0.4 + 3.5, 4), sm(0, 0.5, town) * 0.85);
    // Kanakavana: soft forest floor
    // Marudesha: dunes + the fort rock
    var des = sm(430, 700, x) * sm(120, 330, z) * (1 - sm(1250, 1500, x + z * 0.5));
    if (des > 0) {
      var dune = Math.pow(Math.abs(Math.sin(x * 0.018 + noise(x * 0.004, z * 0.004) * 4 + z * 0.006)), 1.6) * 9 + fbm(x * 0.01, z * 0.01, 3) * 6;
      h = lerp(h, 6 + dune, des);
      h += bump(x, z, 840, 470, 110, 34, 1.4);
    }
    h = lerp(h, 36, sm(134, 76, Math.hypot(x - 840, z - 470)));      // the rock is level where the fort stands
    // Agnigiri volcano with a crater
    var vd = Math.hypot(x - 940, z + 350);
    if (vd < 340) { var vk = 1 - vd / 340; var vh = 210 * Math.pow(vk, 1.6); if (vd < 55) vh = 210 * Math.pow(1 - 55 / 340, 1.6) - (55 - vd) * 1.6; h = Math.max(h, vh + (fbm(x * 0.02, z * 0.02, 3) - 0.5) * 14 * vk); }
    // Nagahrada: the serpent lake basin
    h = lerp(h, -9, sm(230, 130, Math.hypot(x + 600, z + 560) + noise(x * 0.01, z * 0.01) * 30));
    // Pushkara lotus lake
    h = lerp(h, -4, sm(130, 70, Math.hypot(x - 430, z - 1010)));
    // Yamadvara: the ravine of Yama (cliffs either side of a dark gorge)
    var yd = segDist(x, z, -720, 1250, -300, 900)[0];
    if (yd < 140) { var rimH = 60 * sm(140, 60, yd) * sm(-900, -600, x) * sm(-150, -380, x); h = lerp(h + rimH, Math.max(1.6, h * 0.35), sm(36, 13, yd)); }     // a dry floor: the gate of Yama stands on it
    // Durga's hill, Skanda's hill, Vayu's cliff
    h += bump(x, z, -1120, 640, 150, 95, 1.6);
    h += bump(x, z, 360, -520, 130, 78, 1.7);
    h += bump(x, z, -1100, -150, 170, 120, 2.4) * (1 + (noise(x * 0.03, z * 0.03) - 0.5) * 0.3);
    // the eastern sea and Vishnu's isle
    var sea = sm(1850, 2250, x + z);
    if (sea > 0) { h = lerp(h, -24, sea); h = Math.max(h, bump(x, z, 1180, 1120, 150, 16, 1.2) - 3); }
    // the edge of the world: hills all round so the horizon is land, not void
    var edge = sm(BOUND - 120, HALF + 300, Math.max(Math.abs(x), Math.abs(z)));
    if (edge > 0 && sea < 0.5) h += edge * (40 + fbm(x * 0.006, z * 0.006, 3) * 80);
    return h;
  }

  /* a range of peaks: ridges on ridges, each finer one only where the slope above it is already sharp; octaves smaller
     than the mesh can carry fade out instead of turning into needles */
  function alpine(x, z, cell) {
    var wx = x + (noise(x * 0.0009 + 3, z * 0.0009) - 0.5) * 620, wz = z + (noise(x * 0.0009, z * 0.0009 + 9) - 0.5) * 620, f = 0.00062, a = 1, s = 0, w = 1, n = 0;
    for (var o = 0; o < 7; o++) { var keep = sm(2.4 * cell, 5 * cell, 1 / f); if (keep <= 0) break; var r = 1 - Math.abs(noise(wx * f + o * 17.3, wz * f - o * 9.1) * 2 - 1); r = r * r * w; w = clamp(r * 1.9, 0, 1); s += r * a * keep; n += a; a *= 0.52; f *= 2.07; }
    return s / n;
  }
  var tarn = null;
  function shore(h, x, z, cx, cz, r, level) {
    var d = Math.hypot(x - cx, z - cz); if (d < r - 14 || d > r + 220) return h;
    var k = d - r - 22 - noise(x * 0.02, z * 0.02) * 16, e = level + 1.6 * sm(r - 14, r - 2, d) - 0.4 - Math.max(0, k) * (0.5 + noise(x * 0.013 + 4, z * 0.013) * 0.3) + (fbm(x * 0.03, z * 0.03, 3) - 0.5) * 9 * clamp(k / 30, 0, 1);
    return Math.max(h, e);
  }
  var hCache = null, hN = 0, hStep = 0;
  LG.rawHeight = function (x, z) {
    var h = landH(x, z);
    // the river channel
    var rd = polyDist(x, z, RIVER)[0];
    if (rd < 40) { var bed = Math.min(h, LG.riverLevel(x, z) - 3.2); h = lerp(h, bed, sm(40, 9, rd)); }
    // a lake lies in a bowl: where the land falls away below its water, a shoulder of ground holds it
    if (tarn === null) tarn = landH(-260, -900) + 8;
    h = shore(h, x, z, -600, -560, 240, -1.5); h = shore(h, x, z, -260, -900, 128, tarn);
    // roads: flatten a little
    return h;
  };
  /* the river's water level here (follows the land along its course, never above the banks) */
  LG.riverLevel = function (x, z) {
    var s = polyDist(x, z, RIVER)[1], y = lerp(34, LG.SEA, sm(0, 0.38, s / RIVER.total)) + 0.4;
    if (!bed) banks();
    var k = Math.min(bed.length - 1.001, s / 8), i = k | 0; return Math.min(y, lerp(bed[i], bed[i + 1], k - i));
  };
  /* water lies in the land: every few metres of the course, the level the lower of its two banks can hold, only ever
     falling on the way to the sea */
  var bed = null;
  function banks() {
    var B = [], low = 1e9, i = 0, s = 0, n = RIVER.length - 1, L = RIVER.line;
    for (; s <= RIVER.total + 8; s += 8) {
      while (i < n - 1 && s > L[(i + 1) * 7 + 6]) i++;
      var t = Math.min(1, (s - L[i * 7 + 6]) / L[i * 7 + 5]), dx = L[i * 7 + 2] / L[i * 7 + 5], dz = L[i * 7 + 3] / L[i * 7 + 5], x = L[i * 7] + L[i * 7 + 2] * t, z = L[i * 7 + 1] + L[i * 7 + 3] * t;
      for (var d = 24; d <= 40; d += 8) low = Math.min(low, landH(x - dz * d, z + dx * d) - 0.7, landH(x + dz * d, z - dx * d) - 0.7);
      B.push(Math.max(low, LG.SEA + 0.4));
    }
    for (var it = 0; it < 3; it++) for (i = 1; i < B.length - 1; i++) B[i] = Math.min(B[i], (B[i - 1] + B[i] * 2 + B[i + 1]) / 4);
    bed = B;
  }
  /* fast height from the baked grid (bilinear), falling back to the full function */
  LG.height = function (x, z) {
    if (!hCache) return LG.rawHeight(x, z);
    var fx = (x + HALF) / hStep, fz = (z + HALF) / hStep;
    if (fx < 0 || fz < 0 || fx >= hN - 1 || fz >= hN - 1) return LG.rawHeight(x, z);
    var ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, i = iz * hN + ix;
    var a = hCache[i], b = hCache[i + 1], c = hCache[i + hN], d = hCache[i + hN + 1];
    return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
  };
  LG.normalAt = function (x, z) { var e = 1.5; return new THREE.Vector3(LG.height(x - e, z) - LG.height(x + e, z), 2 * e, LG.height(x, z - e) - LG.height(x, z + e)).normalize(); };
  LG.water = function (x, z) {
    // the water surface height here, or -999 if dry land
    var g = LG.height(x, z);
    if (g < LG.SEA) return LG.SEA;
    var rd = LG.riverDist(x, z); if (rd < 22) { var rl = LG.riverLevel(x, z); if (g < rl) return rl; }
    if (Math.hypot(x + 600, z + 560) < 235 && g < -1.5) return -1.5;
    if (Math.hypot(x - 430, z - 1010) < 135 && g < -0.8) return -0.8;
    if (Math.hypot(x + 260, z + 900) < 125 && g < LG.manasaLevel) return LG.manasaLevel;
    return -999;
  };

  /* ---------------------------------------------------------------- colour of the land */
  var C = {
    // albedo in sRGB (the shaders light in linear space): olive, sun-baked Indian greens, never mint
    grass: [0.33, 0.40, 0.18], grass2: [0.43, 0.45, 0.23], lush: [0.25, 0.33, 0.14], dry: [0.56, 0.5, 0.31], soil: [0.46, 0.35, 0.25], road: [0.6, 0.49, 0.36],
    earth: [0.5, 0.4, 0.3], earth2: [0.42, 0.33, 0.25],
    sand: [0.86, 0.68, 0.45], sand2: [0.78, 0.56, 0.36], gold: [0.5, 0.37, 0.14], rock: [0.46, 0.42, 0.38], snow: [0.95, 0.97, 1.0], ash: [0.16, 0.13, 0.12], basalt: [0.18, 0.19, 0.24], silt: [0.42, 0.38, 0.28], beach: [0.9, 0.82, 0.62]
  };
  /* how much of the ground inside the city walls is bare, trodden earth (0 outside, grass patches stay green);
     the grass blades use the same function so they grow only on the green patches */
  LG.cityGround = function (x, z) {
    var e = Math.pow((x + 20) / 218, 2) + Math.pow((z - 255) / 176, 2);
    if (e > 1.08) return 0;
    // green lawns between the houses; earth shows only where feet and wheels wear it down: road edges, the market, a few worn spots
    var k = sm(1.08, 0.86, e), rd = sm(9.5, 5, LG.roadDist(x, z) + (noise(x * 0.3, z * 0.3) - 0.5) * 3), mk = sm(25, 18, Math.hypot(x + 10, z - 290)), worn = sm(0.6, 0.72, fbm(x * 0.045 + 3.3, z * 0.045 + 8.1, 2)) * 0.55;
    return k * Math.max(rd, mk, worn);
  };
  function mix3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function landColor(x, z, h, slope) {
    var n = fbm(x * 0.008, z * 0.008, 3), n2 = noise(x * 0.05, z * 0.05);
    var c = mix3(C.lush, C.grass2, n);
    c = mix3(c, C.grass, sm(0.3, 0.7, noise(x * 0.021 + 4, z * 0.021)) * 0.5);
    c = mix3(c, C.dry, sm(0.55, 0.85, fbm(x * 0.003 + 9, z * 0.003, 3)) * 0.6);
    // worn, sun-dried patches and bare soil break up the green
    c = mix3(c, C.dry, sm(0.58, 0.8, fbm(x * 0.017 + 2, z * 0.017 + 5, 2)) * 0.45);
    c = mix3(c, C.soil, sm(0.66, 0.84, fbm(x * 0.031 + 7, z * 0.031 + 1, 2)) * 0.5);
    // inside the city walls the ground is trodden earth with patches of grass
    var city = LG.cityGround(x, z); if (city > 0) c = mix3(c, mix3(C.earth, C.earth2, n2), city);
    // golden forest floor
    var gold = sm(320, 120, Math.hypot(x + 760, z - 160)); c = mix3(c, C.gold, gold * 0.6);
    // desert
    var des = sm(430, 640, x) * sm(120, 300, z) * (1 - sm(1250, 1500, x + z * 0.5)); c = mix3(c, mix3(C.sand, C.sand2, n2 * 0.5 + n * 0.4), des);
    // ash round the volcano
    c = mix3(c, C.ash, sm(330, 140, Math.hypot(x - 940, z + 350)));
    // the dark ravine
    c = mix3(c, C.basalt, sm(160, 30, segDist(x, z, -720, 1250, -300, 900)[0]) * 0.85);
    // river silt and beaches
    var rd = LG.riverDist(x, z); c = mix3(c, C.silt, sm(30, 12, rd) * 0.8);
    if (h < 1.5 && x + z > 1700) c = mix3(c, C.beach, sm(1.5, -0.5, h));
    // snow line
    var snow = sm(170, 260, h + n * 40) * (1 - sm(0.55, 0.8, slope));
    if (Math.hypot(x, z + 1260) < 440) snow = Math.max(snow, sm(150, 220, h) * (1 - sm(0.7, 0.9, slope) * 0.6));
    c = mix3(c, C.snow, snow);
    // roads
    var road = LG.roadDist(x, z); if (road < 7) c = mix3(c, C.road, sm(7, 2.5, road) * 0.9 * (1 - snow));
    return c;
  }

  function groundKind(x, z, h, out, o) {
    var des = sm(430, 640, x) * sm(120, 300, z) * (1 - sm(1250, 1500, x + z * 0.5)), rd = LG.riverDist(x, z);
    var beach = h < 1.5 && x + z > 1700 ? sm(1.5, -0.5, h) : 0;
    var wood = Math.max(sm(320, 120, Math.hypot(x + 760, z - 160)), sm(0.47, 0.56, fbm(x * 0.004 + 11, z * 0.004 - 3, 3)) * 0.75);
    if (Math.hypot(x + 20, z - 250) < 215) wood = 0;
    var bare = Math.max(sm(0.6, 0.82, fbm(x * 0.031 + 7, z * 0.031 + 1, 2)) * 0.8, sm(330, 200, Math.hypot(x - 940, z + 350)), sm(160, 60, segDist(x, z, -720, 1250, -300, 900)[0]), sm(34, 14, rd));
    var road = LG.roadDist(x, z);
    out[o] = LG.cityGround(x, z); out[o + 1] = clamp(Math.max(des, beach), 0, 1); out[o + 2] = clamp(wood * (1 - sm(9, 4, road)), 0, 1); out[o + 3] = clamp(Math.max(bare, sm(8, 3, road)), 0, 1);
  }

  /* ---------------------------------------------------------------- terrain material */
  /* holes in the drawn terrain (world x0,z0,x1,z1) where a building has rooms below ground (the palace cellars):
     the land is not drawn there, the building's own floors, walls and plinth close the space */
  var HOLES = { value: [0, 1, 2, 3].map(function () { return new THREE.Vector4(1e9, 1e9, -1e9, -1e9); }) }, nHoles = 0;
  /* the streets inside the city walls (the first stretches of the roads out of the centre), paved with flagstones */
  var STREETS = { value: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [3, 0], [4, 0], [5, 0]].map(function (q) { var a = ROADS[q[0]][q[1]], b = ROADS[q[0]][q[1] + 1]; return new THREE.Vector4(a[0], a[1], b[0], b[1]); }) };
  LG.inCity = function (x, z) { return Math.pow((x + 20) / 218, 2) + Math.pow((z - 255) / 176, 2) < 1; };
  LG.terrainHole = function (x0, z0, x1, z1) { if (nHoles < 4) HOLES.value[nHoles++].set(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)); };
  function terrainMat() {
    var m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }), L = LG.Scan.L;
    m.onBeforeCompile = function (sh) {
      LG.Scan.apply(sh);
      sh.uniforms.uHoles = HOLES; sh.uniforms.uLin = LG.linU; sh.uniforms.uRS = STREETS;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTW; varying vec3 vTN; attribute vec4 aGM; varying vec4 vGM;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvTW = (modelMatrix*vec4(transformed,1.0)).xyz; vTN = normalize(mat3(modelMatrix)*objectNormal); vGM = aGM;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTW; varying vec3 vTN; varying vec4 vGM; uniform vec4 uHoles[4]; uniform float uLin; uniform vec4 uRS[8];\n' + LG.Scan.GLSL + '\n' +
        // nearest street: (distance, along, across)
        'vec3 street(vec2 p){ float best = 1e9; vec2 bu = vec2(0.0); for (int i = 0; i < 8; i++) { vec2 a = uRS[i].xy, ab = uRS[i].zw - a; float l = length(ab); vec2 dr = ab/l, ap = p - a;' +
        '  float t = clamp(dot(ap, dr), 0.0, l); float d = length(ap - dr*t); if (d < best) { best = d; bu = vec2(dot(ap, dr), dot(ap, vec2(-dr.y, dr.x))); } } return vec3(best, bu); }' +
        // one ground surface at two sizes: the close scan, and the same scan turned and enlarged so the tiling never shows
        'void ground(int k, vec2 p, vec2 dx, vec2 dy, float far, inout vec3 col, inout vec2 nr, inout float ro, float w){ vec3 c, c2; vec2 n, n2; float r, r2; lgTex(k, p, dx, dy, c, n, r);' +
        '  mat2 T = mat2(0.139, 0.083, -0.083, 0.139); lgTex(k, T*p, T*dx, T*dy, c2, n2, r2); float lum = dot(c2, vec3(0.3333));' +
        '  c = mix(c*mix(1.0, lum, 0.55), c2, far); col += c*w; nr += mix(n, vec2(0.0), far)*w; ro += mix(r, r2, far)*w; }')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfor (int hi = 0; hi < 4; hi++) { vec4 hr = uHoles[hi]; if (vTW.x > hr.x && vTW.x < hr.z && vTW.z > hr.y && vTW.z < hr.w) discard; }')
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + [
          'vec3 tN = normalize(vTN), tBW = vec3(0.0); float slope = 1.0 - tN.y, dist = length(vViewPosition), tRo = 0.0;',
          'vec3 gdx = dFdx(vTW), gdy = dFdy(vTW); float px = length(gdx) + length(gdy);',
          'float farK = smoothstep(18.0, 110.0, dist);',
          // the lie of the land in broad patches (from the scans themselves, very large)
          'float wide = lgTone(' + L.rock + ', vTW.xz*0.0031, clamp(log2(px*0.0031*1024.0), 0.0, 9.0)), mid = lgTone(' + L.grass + ', vTW.zx*0.027, clamp(log2(px*0.027*1024.0), 0.0, 9.0));',
          'float edge = (wide - 1.0)*0.10 + (mid - 1.0)*0.16;',
          'float rock = smoothstep(0.27, 0.42, slope + edge);',
          'float snow = smoothstep(165.0, 225.0, vTW.y + edge*160.0)*(1.0 - smoothstep(0.42, 0.66, slope + edge*0.8));',
          'float kd = smoothstep(430.0, 250.0, length(vTW.xz - vec2(0.0, -1260.0)))*smoothstep(110.0, 230.0, vTW.y + edge*120.0); if (kd > 0.0) snow = max(snow, kd*smoothstep(-1.5, -0.55, edge*9.0 - 0.6*cos(vTW.y*0.16 + wide*5.0)));',   // Kailasa: snow lies on every ledge
          'vec4 gw = clamp(vGM + (vGM*(1.0 - vGM))*edge*9.0, 0.0, 1.0);',        // borders follow the ground, not the mesh
          'float wE = gw.x, wS = gw.y*(1.0 - wE), wF = gw.z*(1.0 - wE)*(1.0 - gw.y), wD = gw.w*(1.0 - wE)*(1.0 - gw.y)*(1.0 - gw.z); float wG = max(0.0, 1.0 - wE - wS - wF - wD);',
          'vec3 tC = vec3(0.0); vec2 tn = vec2(0.0); float gnd = (1.0 - rock)*(1.0 - snow);',
          'if (gnd > 0.004) {',
          '  if (wG > 0.02) ground(' + L.grass + ', vTW.xz, gdx.xz, gdy.xz, farK, tC, tn, tRo, wG);',
          '  if (wE > 0.02) ground(' + L.earth + ', vTW.xz, gdx.xz, gdy.xz, farK, tC, tn, tRo, wE);',
          '  if (wD > 0.02) ground(' + L.dirt + ', vTW.xz, gdx.xz, gdy.xz, farK, tC, tn, tRo, wD);',
          '  if (wS > 0.02) ground(' + L.sand + ', vTW.xz, gdx.xz, gdy.xz, farK, tC, tn, tRo, wS);',
          '  if (wF > 0.02) ground(' + L.forest + ', vTW.xz, gdx.xz, gdy.xz, farK, tC, tn, tRo, wF); tBW = vec3(tn.x, 0.0, tn.y); }',
          'vec3 base = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(mix(1.0, 2.2, uLin)));',
          'vec3 lin = base*tC*mix(1.0, 0.72 + 0.28*wide*mid, 0.8);',
          // paved streets inside the walls
          'float pv = 0.0; if (dist < 900.0) { vec2 ce2 = (vTW.xz - vec2(-20.0, 255.0))/vec2(218.0, 176.0); if (dot(ce2, ce2) < 1.0) { vec3 st = street(vTW.xz);',
          '  pv = (1.0 - smoothstep(4.3, 4.45, st.x + (mid - 1.0)*0.25))*(1.0 - smoothstep(0.92, 1.0, dot(ce2, ce2))); float kerb = smoothstep(3.95, 4.02, st.x);',
          '  if (pv > 0.01) { vec2 p = st.yz, f = fract(vec2(p.x/1.4, 0.0)); vec3 c = vec3(0.0); vec2 n = vec2(0.0); float r = 0.0; ground(' + L.street + ', vTW.xz, gdx.xz, gdy.xz, smoothstep(60.0, 260.0, dist), c, n, r, 1.0);',
          '    float worn = 1.0 + 0.18*smoothstep(2.6, 0.4, abs(st.z)); vec3 slab = vec3(0.235, 0.185, 0.135)*c*worn*mix(1.0, wide, 0.35); slab = mix(slab, vec3(0.2, 0.165, 0.125)*c*(1.0 - 0.45*smoothstep(0.03, 0.0, min(f.x, 1.0 - f.x))), kerb);',
          '    lin = mix(lin, slab, pv); tBW = mix(tBW, vec3(n.x, 0.0, n.y), pv); tRo = mix(tRo, r*0.92, pv); } } }',
          // whole mountainsides: gullies and buttresses far larger than the scan's own size
          'float mk = smoothstep(650.0, 1500.0, dist); vec3 mc = vec3(1.0); vec2 mn = vec2(0.0); if (mk > 0.0) { vec3 an = abs(tN); bool zy = an.x > an.z; vec2 q = zy ? vTW.zy : vTW.xy, qx = zy ? gdx.zy : gdx.xy, qy = zy ? gdy.zy : gdy.xy; float r; lgTex(' + L.cliff + ', q.yx*0.0041, qx.yx*0.0041, qy.yx*0.0041, mc, mn, r); mn = mn.yx;',
          '  float cr = dot(mc, vec3(0.3333)) - 1.0; rock = mix(rock, smoothstep(0.2, 0.4, slope + cr*0.34 + edge*0.5), mk); snow = mix(snow, smoothstep(190.0, 330.0, vTW.y + cr*120.0 + edge*160.0)*(1.0 - smoothstep(0.27, 0.47, slope + cr*0.42)), mk); if (kd > 0.0) snow = max(snow, kd*smoothstep(-1.15, -0.35, edge*9.0 + cr*2.6 - 0.45*cos(vTW.y*0.16 + wide*5.0 + cr*2.0) - slope*0.5)); gnd = (1.0 - rock)*(1.0 - snow); tC *= mix(1.0, 0.75 + 0.25*dot(mc, vec3(0.3333)), mk); }',
          // bare rock: scanned strata on the two steep projections, close and at mountain scale
          'float rk = rock*(1.0 - snow*0.85); if (rk > 0.004) { vec3 an = abs(tN); vec3 c, c2; vec2 n, n2; float r, r2; bool zy = an.x > an.z; vec2 q = zy ? vTW.zy : vTW.xy, qx = zy ? gdx.zy : gdx.xy, qy = zy ? gdy.zy : gdy.xy;',
          '  float s1 = 0.36, s2 = 0.043; lgTex(' + L.cliff + ', q*s1, qx*s1, qy*s1, c, n, r); lgTex(' + L.cliff + ', q.yx*s2, qx.yx*s2, qy.yx*s2, c2, n2, r2); float fk = smoothstep(60.0, 420.0, dist);',
          '  vec3 rc = mix(c*mix(1.0, dot(c2, vec3(0.3333)), 0.7), c2, fk); vec2 rn = mix(n, n2.yx, max(fk, 0.35)); vec3 tint = mix(vec3(0.17, 0.145, 0.12), base*1.25, smoothstep(0.08, 0.02, dot(base, vec3(0.3333))));',
          '  rc = mix(rc, mc*(0.6 + 0.4*dot(c2, vec3(0.3333))), mk); rn = mix(rn, mn*1.5, mk); lin = mix(lin, tint*rc*(0.75 + 0.35*wide), rk); tBW = mix(tBW, zy ? vec3(0.0, rn.y, rn.x) : vec3(rn.x, rn.y, 0.0), rk); tRo = mix(tRo, 0.95*r, rk); }',
          'if (snow > 0.004) { vec3 c = vec3(0.0); vec2 n = vec2(0.0); float r = 0.0; ground(' + L.snow + ', vTW.xz*0.5, gdx.xz*0.5, gdy.xz*0.5, farK*0.8, c, n, r, 1.0); vec3 sc = vec3(0.70, 0.745, 0.80)*mix(vec3(1.0), c, 0.35)*(0.86 + 0.14*wide);',
          '  lin = mix(lin, sc, snow); tBW = mix(tBW, mix(vec3(n.x, 0.0, n.y)*0.7, vec3(mn.x, mn.y, mn.x)*0.55, mk), snow); tRo = mix(tRo, 0.62, snow); }',
          'float wet = smoothstep(1.2, -0.4, vTW.y - ' + LG.SEA.toFixed(1) + '); lin *= 1.0 - wet*0.45; diffuseColor.rgb = min(lin, vec3(0.82));'].join('\n'))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(0.94*tRo - wet*0.45, 0.3, 1.0);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix)*tBW*(1.0 - smoothstep(400.0, 900.0, dist)*0.5 + mk*0.55));');
    };
    m.customProgramCacheKey = function () { return 'lgterrain2'; };
    return m;
  }

  /* ---------------------------------------------------------------- build the land */
  LG.buildTerrain = function (scene, progress) {
    var N = 401, size = HALF * 2, step = size / (N - 1);
    hN = N; hStep = step;
    var heights = new Float32Array(N * N);
    for (var iz = 0; iz < N; iz++) for (var ix = 0; ix < N; ix++) heights[iz * N + ix] = LG.rawHeight(-HALF + ix * step, -HALF + iz * step);
    hCache = heights;
    LG.manasaLevel = landH(-260, -900) + 8;
    var g = new THREE.PlaneGeometry(size, size, N - 1, N - 1); g.rotateX(-Math.PI / 2);
    var p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (var i = 0; i < p.count; i++) { p.setY(i, heights[i]); }
    g.computeVertexNormals();
    var nrm = g.attributes.normal;
    for (i = 0; i < p.count; i++) {
      var x = p.getX(i), z = p.getZ(i), c = landColor(x, z, heights[i], 1 - nrm.getY(i));
      col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // which scanned ground lies here: trodden city earth, sand, forest litter, bare dirt (the rest is grass)
    var gm = new Float32Array(p.count * 4);
    for (i = 0; i < p.count; i++) groundKind(p.getX(i), p.getZ(i), heights[i], gm, i * 4);
    g.setAttribute('aGM', new THREE.BufferAttribute(gm, 4));
    var mesh = new THREE.Mesh(g, terrainMat()); mesh.receiveShadow = true; mesh.castShadow = true; mesh.name = 'terrain';
    mesh.matrixAutoUpdate = false; scene.add(mesh);
    LG.terrainMesh = mesh;
    // the far ring: the rest of the Himalaya and the plains beyond, so the horizon is never empty. A fan of cells that
    // grow with distance; the ridges carry no detail finer than the cells they are drawn with
    var RA = 420, RR = 46, rP = [], rI = [], cells = []; for (var k = 0; k <= RR; k++) cells.push(Math.pow(k / RR, 1.7));
    for (k = 0; k <= RR; k++) for (var aa = 0; aa < RA; aa++) {
      var th = aa / RA * Math.PI * 2, cx = Math.cos(th), cz = Math.sin(th), sq = (HALF - 42) / Math.max(Math.abs(cx), Math.abs(cz)), rr = lerp(sq, 7600, cells[k]); rP.push(cx * rr, 0, cz * rr);
      if (k < RR) { var q0 = k * RA + aa, q1 = k * RA + (aa + 1) % RA; rI.push(q0, q1, q0 + RA, q1, q1 + RA, q0 + RA); }
    }
    var ring = new THREE.BufferGeometry(); ring.setAttribute('position', new THREE.Float32BufferAttribute(rP, 3)); ring.setIndex(rI);
    var rp = ring.attributes.position, rc = new Float32Array(rp.count * 3);
    for (i = 0; i < rp.count; i++) {
      var x2 = rp.getX(i), z2 = rp.getZ(i), out = Math.max(Math.abs(x2), Math.abs(z2)) - (HALF - 42), R2 = Math.hypot(x2, z2), cell = Math.max(24, R2 * 6.2832 / RA), hh;
      var am = alpine(x2, z2, cell), hill = fbm(x2 * 0.0011, z2 * 0.0011, 3), north = sm(-900, -2600, z2 + Math.abs(x2) * 0.18);
      hh = 30 + hill * 150 + sm(2200, 5200, R2) * am * 420 * (1 - north) + north * (150 + am * (760 + 700 * sm(-2200, -4600, z2)));
      if (x2 + z2 > 1900) hh = lerp(hh, -30, sm(1900, 2600, x2 + z2));
      if (out < 1) hh = LG.height(clamp(x2, -HALF + 6, HALF - 6), clamp(z2, -HALF + 6, HALF - 6)) - 2; else hh = lerp(landH(x2, z2) - 2, hh, sm(0, 620, out));
      rp.setY(i, hh);
      var sn = sm(380, 620, hh), cc = hh < 0 && x2 + z2 > 1900 ? [0.2, 0.3, 0.32] : mix3(mix3([0.3, 0.42, 0.2], [0.42, 0.4, 0.36], sm(80, 260, hh)), C.snow, sn);
      rc[i * 3] = cc[0]; rc[i * 3 + 1] = cc[1]; rc[i * 3 + 2] = cc[2];
    }
    ring.computeVertexNormals(); ring.setAttribute('color', new THREE.BufferAttribute(rc, 3)); ring.setAttribute('aGM', new THREE.BufferAttribute(new Float32Array(rp.count * 4), 4));
    var far = new THREE.Mesh(ring, terrainMat()); far.position.y = -0.5; far.receiveShadow = false; far.matrixAutoUpdate = false; far.updateMatrix(); scene.add(far);
    return mesh;
  };

  /* ---------------------------------------------------------------- water: river ribbon, lakes, sea */
  LG.buildWater = function (scene) {
    var group = new THREE.Group(); scene.add(group);
    var Env = LG.Env, wm = Env.waterMaterial('river');
    LG.MAT.water = wm;
    // river ribbon following the course
    var pts = [];
    for (var i = 0; i < RIVER.length - 1; i++) {
      var a = RIVER[i], b = RIVER[i + 1], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6);
      for (var j = 0; j < n; j++) { var t = j / n; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    // smooth the path
    for (var it = 0; it < 4; it++) for (i = 1; i < pts.length - 1; i++) { pts[i][0] = (pts[i - 1][0] + pts[i][0] * 2 + pts[i + 1][0]) / 4; pts[i][1] = (pts[i - 1][1] + pts[i][1] * 2 + pts[i + 1][1]) / 4; }
    // the river: a ribbon across its whole width that knows its depth and flows downstream (see env.js)
    var river = new THREE.Mesh(Env.riverGeometry(pts, 21), wm); group.add(Env.addWater(river));
    // the sea (SE) and lakes: dense enough that every vertex carries the depth of the bed below it
    var sea = new THREE.Mesh(Env.waterGeometry({ x: 2600, z: 2600, y: LG.SEA, w: 9000, d: 9000, nx: 150, nz: 150 }), Env.waterMaterial('sea'));
    sea.position.set(2600, LG.SEA, 2600); group.add(Env.addWater(sea));
    function lake(x, z, r, y, kind, o) { var m = new THREE.Mesh(Env.waterGeometry({ disc: true, x: x, z: z, y: y, r: r }), Env.waterMaterial(kind, o)); m.position.set(x, y, z); group.add(Env.addWater(m)); return m; }
    lake(-600, -560, 240, -1.5, 'lake', { abs: [0.5, 0.16, 0.13], scat: [0.02, 0.06, 0.05] });
    lake(430, 1010, 140, -0.8, 'lake');
    lake(-260, -900, 128, LG.manasaLevel, 'lake', { abs: [0.32, 0.07, 0.05], scat: [0.008, 0.05, 0.09] });
    // the volcano's lava lake
    var lava = new THREE.Mesh(new THREE.CircleGeometry(52, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x220800, emissive: 0xff4a10, emissiveIntensity: 2.2, roughness: 0.6 }));
    lava.material.onBeforeCompile = function (sh) {
      sh.uniforms.uT = LG.windU;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvLW = (modelMatrix*vec4(transformed,1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT; varying vec3 vLW; float lh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); } float lnz(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(lh(i),lh(i+vec2(1,0)),f.x), mix(lh(i+vec2(0,1)),lh(i+vec2(1,1)),f.x), f.y); }')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ vec2 p = vLW.xz*0.12; float n = lnz(p + vec2(uT*0.2, uT*0.13)) * 0.6 + lnz(p*2.7 - uT*0.3)*0.4; float cr = smoothstep(0.42, 0.58, n); totalEmissiveRadiance *= mix(0.08, 1.4, cr); }');
    };
    lava.position.set(940, LG.rawHeight(940, -350) + 6, -350); group.add(lava);
    LG.lava = lava;
    return group;
  };

  /* ---------------------------------------------------------------- leaf textures */
  var leafTex = {};
  /* one leaf card is a whole bough seen from a few metres: dozens of small sprays, laid from the shaded inside out to the
     sunlit tips. Its smaller sizes are made here too, each keeping the same share of leaf and sky, so a crown neither
     closes into a slab nor thins out with distance. */
  var BOUGH = { mango: [40, 0.19], peepal: [44, 0.17], small: [48, 0.16], pine: [30, 0.25] };   // sprays, size of one
  function bough(im, kind, t) {
    var N = 1024, B = BOUGH[kind], cv = document.createElement('canvas'), g, r = K.rng(kind.length * 31 + 7), i, k; cv.width = cv.height = N; g = cv.getContext('2d');
    g.strokeStyle = '#4a3a26'; g.lineCap = 'round';
    // eight twigs fork out of the middle, and the sprays sit along them: open sky between the twigs
    var TW = []; for (i = 0; i < 8; i++) { var ta = i / 8 * 6.283 + (r() - 0.5) * 0.5, tl = N * (0.3 + r() * 0.12), bend = (r() - 0.5) * 0.9; TW.push([ta, tl, bend]); g.lineWidth = N * 0.005; g.beginPath(); g.moveTo(N / 2, N / 2); for (k = 1; k <= 8; k++) { var tq = k / 8; g.lineTo(N / 2 + Math.cos(ta + bend * tq) * tl * tq, N / 2 + Math.sin(ta + bend * tq) * tl * tq); } g.stroke(); }
    for (i = 0; i < B[0]; i++) {
      var f = i / B[0], tw = TW[i % 8], q = Math.min(1, 0.22 + 0.86 * f + (r() - 0.5) * 0.12), a = tw[0] + tw[2] * q, w = N * B[1] * (0.8 + r() * 0.45), jx = (r() - 0.5) * N * 0.07, jy = (r() - 0.5) * N * 0.07;
      g.save(); g.translate(N / 2 + Math.cos(a) * tw[1] * q + jx, N / 2 + Math.sin(a) * tw[1] * q + jy); g.rotate(a + Math.PI / 2 + (r() - 0.5) * 1.6); if (r() < 0.5) g.scale(-1, 1);
      g.filter = 'brightness(' + (0.75 + f * 0.35 + r() * 0.12).toFixed(2) + ')'; g.drawImage(im, -w / 2, -w * 0.75, w, w); g.restore();
    }
    var d = g.getImageData(0, 0, N, N).data, L = new Uint8Array(d.buffer.slice(0)), sum = [0, 0, 0], n = 0, cover = 0, mips = [];
    for (i = 0; i < L.length; i += 4) if (L[i + 3] > 107) { cover++; if (!(i & 60)) { sum[0] += L[i]; sum[1] += L[i + 1]; sum[2] += L[i + 2]; n++; } }
    cover /= N * N; n = n || 1; for (i = 0; i < L.length; i += 4) if (L[i + 3] < 24) { L[i] = sum[0] / n; L[i + 1] = sum[1] / n; L[i + 2] = sum[2] / n; }      // green, not black, behind the edges
    mips.push({ data: L, width: N, height: N });
    for (var s = N, P = L; s > 1; s >>= 1) {
      var h = s >> 1, M = new Uint8Array(h * h * 4), hist = new Uint32Array(256);
      for (var y = 0; y < h; y++) for (var x = 0; x < h; x++) {
        var o = (y * h + x) * 4, p0 = (y * 2 * s + x * 2) * 4, p1 = p0 + 4, p2 = p0 + s * 4, p3 = p2 + 4, a0 = P[p0 + 3] + 1, a1 = P[p1 + 3] + 1, a2 = P[p2 + 3] + 1, a3 = P[p3 + 3] + 1, as = a0 + a1 + a2 + a3;
        for (k = 0; k < 3; k++) M[o + k] = (P[p0 + k] * a0 + P[p1 + k] * a1 + P[p2 + k] * a2 + P[p3 + k] * a3) / as; M[o + 3] = (as - 4) / 4; hist[M[o + 3]]++;
      }
      mips.push({ data: M, width: h, height: h, cut: hist }); P = M; s = h * 2;
    }
    // alpha of each size is stretched so that the same share of it passes the cut
    mips.forEach(function (m) { if (!m.cut) return; var want = cover * m.width * m.height, c = 0, v = 255; while (v > 1 && c + m.cut[v] < want) c += m.cut[v--]; var sc = 107 / Math.max(8, v); for (var e = 3; e < m.data.length; e += 4) m.data[e] = Math.min(255, m.data[e] * sc); delete m.cut; });
    t.image = { data: L, width: N, height: N }; t.mipmaps = mips; t.isDataTexture = true; t.needsUpdate = true;
  }
  LG.leafTexture = function (kind) {
    if (leafTex[kind]) return leafTex[kind];
    // photo leaf sprays (scan-data-3.js); the picture decodes in the background
    var B = BOUGH[kind], t = B ? new THREE.DataTexture(new Uint8Array([90, 120, 60, 0]), 1, 1, THREE.RGBAFormat) : new THREE.Texture(), im = new Image(); if (!B) t.image = im;
    im.onload = function () { if (B) bough(im, kind, t); else t.needsUpdate = true; }; im.src = window.LG_LEAVES[kind];
    if (B) { t.generateMipmaps = false; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.flipY = false; }
    t.anisotropy = B ? 8 : 4;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    leafTex[kind] = t; return t;
  };

  /* ---------------------------------------------------------------- trees (instanced, in tiles) */
  function canopyCards(b, cx, cy, cz, rx, ry, rz, n, color, r, kind) {
    // crossed leaf cards spread over an ellipsoid: soft, layered canopies with real silhouettes
    var card = new THREE.PlaneGeometry(1, 1);
    n = Math.round(n * 2.6);
    for (var i = 0; i < n; i++) {
      var u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u), k = Math.pow(r(), 0.35);
      var x = cx + Math.cos(a) * s * rx * k, y = cy + u * ry * k * 0.8, z = cz + Math.sin(a) * s * rz * k;
      var sz = (kind === 'pine' ? 2.2 : kind === 'banyan' ? 1.95 : 2.6) * (0.7 + r() * 0.6);
      var cc = new THREE.Color(color); cc.offsetHSL((r() - 0.5) * 0.03, (r() - 0.5) * 0.1, (r() - 0.5) * 0.05 + (u > 0 ? 0.07 : 0.03));
      b.add(card, { c: cc.getHex(), r: 0.8, s: 0, w: 0.25 + (y - cy + ry) * 0.04 }, x, y, z, r() * 3, r() * 3, r() * 3, sz, sz, sz);
      var ox = (x - cx) / rx, oy = (y - cy) / ry + 0.45, oz = (z - cz) / rz, ol = Math.hypot(ox, oy, oz) || 1; (b.out = b.out || []).push([ox / ol, oy / ol, oz / ol]);
    }
  }
  var TREES = {};
  /* leaves: photo cards lit from both sides, glowing a little when the sun stands behind them, and kept full in the distance */
  LG.leafMat = function (tex, o) {
    o = o || {}; var m = LG.mat({ wind: true, side: THREE.DoubleSide, alphaTest: 0.42, scale: 1, bump: 0 }); m.map = tex; m.transparent = false;
    var prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m), W = (o.w || 512).toFixed(1);
    m.onBeforeCompile = function (sh, r) {
      prev.call(this, sh, r);
      sh.vertexShader = 'invariant gl_Position;\n' + sh.vertexShader;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <alphatest_fragment>', '{ vec2 ld = fwidth(vUv)*' + W + '; diffuseColor.a *= 1.0 + clamp(log2(max(ld.x, ld.y)), 0.0, 5.0)*0.28; }\n#include <alphatest_fragment>')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\n{ vec3 L0 = directionalLights[0].direction; float bk = pow(clamp(dot(normalize(-vViewPosition), L0)*0.5 + 0.5, 0.0, 1.0), 4.0)*0.3 + 0.1; reflectedLight.directDiffuse += diffuseColor.rgb*vec3(1.1, 1.15, 0.6)*directionalLights[0].color*bk*0.3183*(0.35 + 0.65*clamp(dot(normal, L0)*0.5 + 0.5, 0.0, 1.0)); }\n#endif');
    };
    m.customProgramCacheKey = function () { return key() + 'leaf' + W; }; m.userData.lgFirst = W;
    return m;
  };
  /* a living trunk: buttress roots that spread at the foot, folds that twist up the bark and swellings, closed at the top.
     Few triangles far away (the plain profile is kept for the far version), the rich shape near by */
  function bole(prof, seed, seg) {
    var P = [], top = prof[prof.length - 1], i, j;
    for (i = 0; i < prof.length - 1; i++) { var a = prof[i], b = prof[i + 1], n = Math.max(1, Math.round((b[1] - a[1]) / (a[1] < 1.4 ? 0.45 : 1.1))); for (j = 0; j < n; j++) P.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); }
    P.push(top, [top[0] * 0.55, top[1] + top[0] * 0.7], [0.01, top[1] + top[0] * 1.0]);
    var g = new THREE.LatheGeometry(P.map(function (p) { return new THREE.Vector2(Math.max(1e-4, p[0]), p[1]); }), seg), p = g.attributes.position, r0 = prof[0][0], m = P.length;
    for (i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i), th = Math.atan2(x, z), foot = Math.exp(-Math.max(y, 0) / (r0 * 0.9)), tw = th + y * 0.16;
      var lobe = Math.pow(0.5 + 0.5 * Math.cos(th * 5 + seed + Math.sin(th + seed) * 1.1), 2.0);
      var k = 1 + foot * (lobe * 0.75 - 0.16) + (Math.sin(tw * 3 + seed * 2.3) * 0.075 + Math.sin(tw * 7 + seed + y * 0.4) * 0.045) + Math.sin(y * 1.7 + seed + Math.sin(th) * 1.2) * 0.045;
      p.setX(i, x * k); p.setZ(i, z * k);
    }
    g.computeVertexNormals();
    var nn = g.attributes.normal, last = p.count - m;      // close the seam
    for (i = 0; i < m; i++) { var ax = nn.getX(i) + nn.getX(last + i), ay = nn.getY(i) + nn.getY(last + i), az = nn.getZ(i) + nn.getZ(last + i), l = Math.hypot(ax, ay, az) || 1; nn.setXYZ(i, ax / l, ay / l, az / l); nn.setXYZ(last + i, ax / l, ay / l, az / l); }
    return g;
  }
  function makeTree(kind) {
    var b = LG.Builder(), r = K.rng(kind.length * 977 + 3), leaves = LG.Builder(), firstN = 0, add0 = b.add, plain = null;
    function trunk(prof, seg, c) { var bg = bole(prof, kind.length * 1.7, seg + 8); bg.low = function () { return LG.lathe(prof, 8); }; b.add(bg, c); plain = LG.Builder(); plain.add(LG.lathe(prof, seg), c); }   // near shape, and the plain one for far away
    // from middle distance the limbs, boughs and hanging roots are all there, with fewer sides to each
    var mid = LG.Builder();
    function tube(p, w, s, q) { var g = LG.tube(p, w, s, q); g.low = function () { return LG.tube(p, w, Math.min(3, s), 4); }; return g; }
    function cyl(a, b2, h, q) { var g = LG.cyl(a, b2, h, q); g.low = function () { return LG.cyl(a, b2, h, 4); }; return g; }
    b.add = function (g) { var q = [].slice.call(arguments); q[0] = g.low ? g.low() : g.clone(); mid.add.apply(mid, q); var o = add0.apply(b, arguments); if (!firstN) firstN = b.count; return o; };   // the main trunk is the first part (kept by the far version)
    var barkC = { c: 0x5e5145, s: LG.S.BARK, r: 0.95 };
    if (kind === 'banyan') {
      // massive trunk, spreading boughs, aerial prop-roots, a wide dark canopy
      trunk([[2.2, -0.4], [1.6, 1.2], [1.3, 4], [1.5, 6.5], [0.9, 8]], 12, barkC);
      for (var i = 0; i < 7; i++) {
        var a = i / 7 * Math.PI * 2 + r() * 0.4, len = 7 + r() * 4;
        var end = [Math.cos(a) * len, 8 + r() * 2.5, Math.sin(a) * len];
        b.add(tube([[0, 6, 0], [end[0] * 0.5, 8.5, end[2] * 0.5], end], function (t) { return 0.7 * (1 - t * 0.6); }, 10, 7), barkC);
        for (var j = 0; j < 3; j++) { var t = 0.45 + j * 0.22, rx = end[0] * t, rz = end[2] * t; b.add(cyl(0.08 + r() * 0.08, 0.16, 8.8, 6), barkC, rx + (r() - 0.5), 4.4, rz + (r() - 0.5)); }
        canopyCards(leaves, end[0] * 0.8, 11 + r() * 2, end[2] * 0.8, 5, 2.6, 5, 56, 0x3a6426, r, 'banyan');
      }
      canopyCards(leaves, 0, 13, 0, 7, 3, 7, 104, 0x3f6a2a, r, 'banyan');
    } else if (kind === 'peepal') {
      // a fluted trunk, boughs that fork twice, leaf clumps on the twigs and a looser crown between them
      trunk([[1.1, -0.4], [0.8, 0.8], [0.62, 3], [0.6, 5], [0.34, 6.6]], 12, barkC);
      for (i = 0; i < 5; i++) {
        a = i / 5 * Math.PI * 2 + r(); var e1 = [Math.cos(a) * (3.4 + r()), 9 + r() * 1.5, Math.sin(a) * (3.4 + r())];
        b.add(tube([[0, 5, 0], [Math.cos(a) * 2.0, 7.2, Math.sin(a) * 2.0], e1], function (t) { return 0.36 * (1 - t * 0.6); }, 8, 6), barkC);
        for (j = 0; j < 2; j++) {
          var a2 = a + (j ? 0.55 : -0.55) + (r() - 0.5) * 0.4, e2 = [e1[0] + Math.cos(a2) * 2.2, e1[1] + 1.0 + r() * 1.2, e1[2] + Math.sin(a2) * 2.2];
          b.add(tube([e1, [(e1[0] + e2[0]) / 2, (e1[1] + e2[1]) / 2 + 0.3, (e1[2] + e2[2]) / 2], e2], function (t) { return 0.14 * (1 - t * 0.7); }, 5, 5), barkC);
          canopyCards(leaves, e2[0], e2[1] + 0.5, e2[2], 2.4, 1.6, 2.4, 11, 0x4c7a2a, r, 'peepal');
        }
      }
      canopyCards(leaves, 0, 10.8, 0, 5.2, 3.2, 5.2, 34, 0x467426, r, 'peepal');
    } else if (kind === 'palm') {
      var lean = 0.12 + r() * 0.1, pts = [];
      for (i = 0; i <= 8; i++) { var tt = i / 8; pts.push([Math.sin(tt * 1.3) * lean * 14, tt * 13, 0]); }
      b.add(tube(pts, function (t) { return 0.32 - t * 0.1; }, 20, 8), { c: 0x7a6650, s: LG.S.BARK, r: 0.9 });
      var top = pts[8];
      b.add(new THREE.SphereGeometry(0.5, 8, 6), { c: 0x4a3a20, r: 0.9 }, top[0], top[1], top[2]);
      // coconuts
      for (i = 0; i < 5; i++) { a = i / 5 * 6.28; b.add(new THREE.SphereGeometry(0.22, 8, 6), { c: 0x5a6a20, r: 0.6 }, top[0] + Math.cos(a) * 0.4, top[1] - 0.4, top[2] + Math.sin(a) * 0.4); }
      // fronds: long bent cards
      var fr = new THREE.PlaneGeometry(1.8, 6, 1, 6); fr.translate(0, 3, 0);
      var fp = fr.attributes.position; for (i = 0; i < fp.count; i++) { var yy = fp.getY(i); fp.setZ(i, -Math.pow(yy / 6, 2) * 2.6); }
      fr.computeVertexNormals();
      for (i = 0; i < 13; i++) { a = i / 13 * Math.PI * 2 + r() * 0.3; leaves.add(fr, { c: 0x4f7a2c, r: 0.7, w: 0.5 }, top[0], top[1], top[2], 0.9 + r() * 0.5, a, 0); }
      leaves.palm = true;
    } else if (kind === 'ashoka') {
      b.add(LG.lathe([[0.4, 0], [0.3, 4], [0.1, 12]], 8), barkC);
      for (i = 0; i < 9; i++) canopyCards(leaves, 0, 3 + i * 1.1, 0, 1.6 - i * 0.12, 0.8, 1.6 - i * 0.12, 9, 0x2c5a26, r, 'pine');
    } else if (kind === 'kanaka') {
      // the golden trees of Kanakavana: pale trunks, gilded leaves that glint
      trunk([[0.9, -0.4], [0.6, 1.5], [0.5, 6], [0.3, 8]], 10, { c: 0x8c7a62, s: LG.S.BARK, r: 0.85 });
      for (i = 0; i < 6; i++) { a = i / 6 * Math.PI * 2 + r(); b.add(tube([[0, 5, 0], [Math.cos(a) * 2, 7, Math.sin(a) * 2], [Math.cos(a) * 3.6, 9.5, Math.sin(a) * 3.6]], function (t) { return 0.3 * (1 - t * 0.7); }, 8, 6), { c: 0x8c7a62, s: LG.S.BARK, r: 0.85 }); }
      canopyCards(leaves, 0, 10, 0, 5.5, 3.5, 5.5, 92, 0xd8a838, r, 'peepal');
      leaves.gold = true;
    } else if (kind === 'deodar') {
      b.add(LG.lathe([[0.55, 0], [0.4, 3], [0.06, 18]], 8), { c: 0x4a3a2e, s: LG.S.BARK, r: 0.9 });
      for (i = 0; i < 10; i++) { var yy2 = 3 + i * 1.5, rr = (1 - i / 10) * 4.5 + 0.6; canopyCards(leaves, 0, yy2, 0, rr, 0.7, rr, 10, 0x2a4a34, r, 'pine'); }
    } else if (kind === 'mango') {
      // a short thick trunk, boughs that fork, a dense dark crown built from clumps (an uneven, real silhouette)
      trunk([[0.85, -0.4], [0.62, 0.9], [0.52, 3.5]], 10, barkC);
      for (i = 0; i < 5; i++) {
        a = i / 5 * Math.PI * 2 + r(); var m1 = [Math.cos(a) * (2.4 + r()), 5.6 + r() * 1.2, Math.sin(a) * (2.4 + r())];
        b.add(tube([[0, 3, 0], [Math.cos(a) * 1.5, 4.6, Math.sin(a) * 1.5], m1], function (t) { return 0.3 * (1 - t * 0.6); }, 8, 6), barkC);
        for (j = 0; j < 2; j++) {
          var a3 = a + (j ? 0.6 : -0.6) + (r() - 0.5) * 0.3, m2 = [m1[0] + Math.cos(a3) * 1.6, m1[1] + 0.8 + r() * 0.8, m1[2] + Math.sin(a3) * 1.6];
          b.add(tube([m1, [(m1[0] + m2[0]) / 2, (m1[1] + m2[1]) / 2 + 0.2, (m1[2] + m2[2]) / 2], m2], function (t) { return 0.12 * (1 - t * 0.7); }, 5, 5), barkC);
          canopyCards(leaves, m2[0], m2[1] + 0.6, m2[2], 2.1, 1.5, 2.1, 8, 0x2a5420, r, 'mango');
        }
      }
      canopyCards(leaves, 0, 7.8, 0, 4.2, 2.6, 4.2, 18, 0x2d5822, r, 'mango');
    } else if (kind === 'shrub') {
      canopyCards(leaves, 0, 0.9, 0, 1.5, 0.9, 1.5, 14, 0x3a6226, r, 'mango');
      b.add(cyl(0.05, 0.08, 1, 5), barkC, 0, 0.5, 0);
    } else if (kind === 'thorn') {
      // desert khejri / acacia: flat crown, twisted trunk
      b.add(tube([[0, 0, 0], [0.4, 2, 0.2], [-0.2, 4, 0], [0.3, 5.5, 0]], function (t) { return 0.3 - t * 0.12; }, 10, 6), { c: 0x6a5a48, s: LG.S.BARK, r: 0.9 });
      canopyCards(leaves, 0, 6, 0, 4.5, 0.9, 4.5, 28, 0x6a7a3a, r, 'pine');
    } else if (kind === 'deadwood') {
      // charred trees on the fire mountain and the ravine
      b.add(tube([[0, 0, 0], [0.3, 3, 0], [0, 6, 0.3]], function (t) { return 0.35 - t * 0.2; }, 8, 6), { c: 0x221c18, s: LG.S.BARK, r: 0.95 });
      for (i = 0; i < 4; i++) { a = i / 4 * 6.28 + r(); b.add(tube([[0, 3.5 + i * 0.6, 0], [Math.cos(a) * 1.5, 5 + i * 0.5, Math.sin(a) * 1.5], [Math.cos(a) * 2.2, 6.2 + i * 0.4, Math.sin(a) * 2.2]], function (t) { return 0.12 * (1 - t); }, 6, 5), { c: 0x221c18, s: LG.S.BARK, r: 0.95 }); }
    }
    var lm = null;
    if (leaves.count) {
      var tex = LG.leafTexture(kind === 'palm' ? 'palm' : kind === 'deodar' ? 'pine' : kind === 'thorn' || kind === 'shrub' ? 'small' : kind === 'peepal' || kind === 'kanaka' ? 'peepal' : 'mango');
      lm = LG.leafMat(tex, kind === 'palm' ? null : { w: 0.1 });   // these textures keep their own cover at every size
      // the vertex shader for leaf cards needs uvs: builder dropped them, so planes get a planar uv from local position
      if (leaves.gold) { lm.metalness = 0.6; }
      var lg = leaves.build();
      lg.setAttribute('uv', cardUV(lg));
      // a crown is lit as one soft volume: every leaf card takes the direction it faces from the middle of its bough
      if (leaves.out) { var ln = lg.attributes.normal; for (i = 0; i < ln.count; i++) { var o3 = leaves.out[(i / 6) | 0]; ln.setXYZ(i, o3[0], o3[1], o3[2]); } }
      lm.userData.lg = lg;
    }
    return { trunk: b.count ? b.build() : null, trunkN: firstN, plain: plain && plain.build(), limbs: mid.count ? mid.build() : null, leaves: lm ? lm.userData.lg : null, leafMat: lm, gold: !!leaves.gold };
  }
  /* the far version of a tree: the main trunk only, and one leaf card in three, grown so the crown keeps its mass */
  function sliceGeo(g, n) {
    var o = new THREE.BufferGeometry();
    Object.keys(g.attributes).forEach(function (k) { var a = g.attributes[k]; o.setAttribute(k, new THREE.BufferAttribute(a.array.slice(0, n * a.itemSize), a.itemSize)); });
    return o;
  }
  function thinCards(g, every, grow) {
    var n = g.attributes.position.count / 6, keep = Math.ceil(n / every), o = new THREE.BufferGeometry();
    Object.keys(g.attributes).forEach(function (k) {
      var a = g.attributes[k], sz = a.itemSize, src = a.array, dst = new Float32Array(keep * 6 * sz), j = 0;
      for (var c = 0; c < n; c += every) {
        if (k === 'position') {
          var cx = 0, cy = 0, cz = 0, v; for (v = 0; v < 6; v++) { cx += src[(c * 6 + v) * 3] / 6; cy += src[(c * 6 + v) * 3 + 1] / 6; cz += src[(c * 6 + v) * 3 + 2] / 6; }
          for (v = 0; v < 6; v++) { var q = (c * 6 + v) * 3; dst[j++] = cx + (src[q] - cx) * grow; dst[j++] = cy + (src[q + 1] - cy) * grow; dst[j++] = cz + (src[q + 2] - cz) * grow; }
        } else for (var e = 0; e < 6 * sz; e++) dst[j++] = src[c * 6 * sz + e];
      }
      o.setAttribute(k, new THREE.BufferAttribute(dst.subarray(0, j), sz));
    });
    return o;
  }
  /* uvs for merged leaf cards: every 6 vertices is one card (two triangles of a PlaneGeometry(1,1) non-indexed) */
  function cardUV(g) {
    var n = g.attributes.position.count, uv = new Float32Array(n * 2);
    var pat = [0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1];  // PlaneGeometry index order (0,2,1)(2,3,1) -> uvs
    for (var i = 0; i < n; i++) { var k = i % 6; uv[i * 2] = pat[k * 2]; uv[i * 2 + 1] = pat[k * 2 + 1]; }
    return new THREE.BufferAttribute(uv, 2);
  }
  LG.cardUV = cardUV;
  /* palm fronds are 1x6 segment planes, not cards: give them a proper strip uv */
  function stripUV(g, segs) {
    var n = g.attributes.position.count, uv = new Float32Array(n * 2), per = segs * 6;
    var tmp = new THREE.PlaneGeometry(1, 1, 1, segs).toNonIndexed().attributes.uv.array;
    for (var i = 0; i < n; i++) { var k = i % per; uv[i * 2] = tmp[k * 2]; uv[i * 2 + 1] = tmp[k * 2 + 1]; }
    return new THREE.BufferAttribute(uv, 2);
  }

  LG.treeTypes = function () {
    if (TREES.done) return TREES;
    ['banyan', 'peepal', 'palm', 'ashoka', 'kanaka', 'deodar', 'mango', 'shrub', 'thorn', 'deadwood'].forEach(function (k) {
      var t = makeTree(k);
      if (k === 'palm' && t.leaves) t.leaves.setAttribute('uv', stripUV(t.leaves, 6));
      t.far = { trunk: t.plain ? t.plain : t.trunk ? sliceGeo(t.trunk, t.trunkN || t.trunk.attributes.position.count) : null, leaves: !t.leaves ? null : k === 'palm' ? t.leaves : thinCards(t.leaves, 3, 1.45) };
      t.mid = { trunk: t.limbs || t.trunk, leaves: !t.leaves ? null : k === 'palm' ? t.leaves : thinCards(t.leaves, 2, 1.22) };
      TREES[k] = t;
    });
    TREES.trunkMat = LG.mat({ scale: 1.5, bump: 0.05, fade: 60, relief: 1.7 });
    TREES.done = true;
    return TREES;
  };

  /* forests: which tree grows here */
  function treeKind(x, z, h, r) {
    if (LG.water(x, z) > -999 || h < LG.SEA + 0.8) return null;
    if (LG.roadDist(x, z) < 9) return null;
    if (LG.riverDist(x, z) < 26) return null;
    // keep the capital's streets and every shrine clear
    if (Math.hypot(x + 20, z - 250) < 200) return r() < 0.12 && Math.hypot(x + 20, z - 250) > 150 ? (r() < 0.5 ? 'palm' : 'mango') : null;
    for (var i = 0; i < LG.REGIONS.length; i++) { var R = LG.REGIONS[i]; if (R.kind !== 'capital' && Math.hypot(x - R.x, z - R.z) < (R.kind === 'territory' ? 70 : 55)) return null; }
    var n = LG.normalAt(x, z); if (n.y < 0.8) return null;
    if (h > 230) return null;
    if (h > 70 && z < -500) return r() < 0.75 ? 'deodar' : null;
    var gold = Math.hypot(x + 760, z - 160);
    if (gold < 300) return r() < 0.7 ? 'kanaka' : r() < 0.5 ? 'banyan' : 'shrub';
    var des = sm(430, 640, x) * sm(120, 300, z);
    if (des > 0.5) return r() < 0.1 ? 'thorn' : null;
    if (Math.hypot(x - 940, z + 350) < 330 || LG.riverDist(x, z) > 0 && segDist(x, z, -720, 1250, -300, 900)[0] < 150) return r() < 0.15 ? 'deadwood' : null;
    if (x + z > 1500) return r() < 0.4 ? 'palm' : null;
    var f = fbm(x * 0.004 + 11, z * 0.004 - 3, 3);
    if (f < 0.47) return r() < 0.06 ? LG.pick(r, ['banyan', 'peepal', 'mango', 'shrub']) : null;
    return LG.pick(r, ['mango', 'peepal', 'banyan', 'ashoka', 'shrub', 'shrub', 'mango', 'ashoka']);
  }

  var BANDS = [[0, 130], [130, 430], [430, 1e9]];      // full trees, all their limbs with fewer sides, and the light version
  var BIG = [];
  LG.buildForests = function (scene, extra) {
    var T = LG.treeTypes(), TILE = 320, tiles = [];
    var placed = {};
    Object.keys(T).forEach(function (k) { if (T[k] && T[k].trunk !== undefined) placed[k] = []; });
    var r = K.rng(4242);
    var step = 13;
    for (var z = -HALF + 40; z < HALF - 40; z += step) for (var x = -HALF + 40; x < HALF - 40; x += step) {
      var jx = x + (r() - 0.5) * step * 0.9, jz = z + (r() - 0.5) * step * 0.9, h = LG.height(jx, jz);
      var kind = treeKind(jx, jz, h, r); if (!kind) continue;
      placed[kind].push([jx, h - 0.3, jz, r() * 6.28, 0.75 + r() * 0.6]);
    }
    (extra || []).forEach(function (e) { placed[e[0]].push([e[1], LG.height(e[1], e[2]) - 0.2, e[2], e[3] || 0, e[4] || 1]); });
    LG.treeSpots = placed;
    // bucket into tiles so far tiles can be hidden and culled
    var buckets = {};
    Object.keys(placed).forEach(function (k) {
      placed[k].forEach(function (p) { var key = Math.floor(p[0] / TILE) + ',' + Math.floor(p[2] / TILE); (buckets[key] = buckets[key] || {})[k] = (buckets[key][k] || []); buckets[key][k].push(p); });
    });
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3(), _e = new THREE.Euler(), _tc = new THREE.Color();
    // the light far versions are kept in tiles three times as wide: the same trees in far fewer draws
    var wide = {}; BIG = [];
    Object.keys(buckets).forEach(function (key) {
      var c = key.split(','), w = Math.floor(c[0] / 3) + ',' + Math.floor(c[1] / 3), W = wide[w] || (wide[w] = { k: {}, tiles: [] });
      Object.keys(buckets[key]).forEach(function (k) { W.k[k] = (W.k[k] || []).concat(buckets[key][k]); });
    });
    function plant(grp, k, list, bands) {
      var t = T[k];
      [['trunk', T.trunkMat], ['leaves', t.leafMat]].forEach(function (pp) { bands.forEach(function (bd) {
        var geo = bd === 2 ? t.far[pp[0]] : bd ? t.mid[pp[0]] : t[pp[0]]; if (!geo) return;
          var im = new THREE.InstancedMesh(geo, pp[1], list.length), leafy = pp[0] === 'leaves';
          if (leafy) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3).fill(1), 3);
          list.forEach(function (p, i) {
            // no two trees alike: a hashed lean, height/width ratio and leaf tint per tree
            var hv = Math.abs(Math.sin(p[0] * 12.9898 + p[2] * 78.233) * 43758.5453) % 1, h2 = (hv * 7.13) % 1, h3 = (hv * 13.7) % 1, h4 = (hv * 31.1) % 1;
            _e.set((h2 - 0.5) * 0.09, p[3], (h3 - 0.5) * 0.09, 'YXZ'); q.setFromEuler(_e);
            s.set(p[4] * (0.9 + h3 * 0.22), p[4] * (0.88 + h2 * 0.28), p[4] * (0.9 + h4 * 0.22)); v.set(p[0], p[1], p[2]); m4.compose(v, q, s); im.setMatrixAt(i, m4);
            if (leafy) { var k2 = 0.84 + hv * 0.3, yel = h4 - 0.5; _tc.setRGB(k2 * (1 + yel * 0.22), k2 * (1 + yel * 0.06), k2 * (1 - yel * 0.3)); im.setColorAt(i, _tc); }
          });
          im.castShadow = bd < 2; im.receiveShadow = pp[0] === 'leaves'; im.userData.lgBand = BANDS[bd]; LG.Cull.inst(im);   // each tree is drawn by the full or by the far version, by its own distance
          if (bd < 2) grp.userData.near.push(im);
          grp.add(im);
      }); });
    }
    Object.keys(buckets).forEach(function (key) {
      var grp = new THREE.Group(), parts = key.split(','), hs = 0, hn = 0;
      grp.userData.cx = (+parts[0] + 0.5) * TILE; grp.userData.cz = (+parts[1] + 0.5) * TILE; grp.userData.near = []; grp.userData.sh = null;
      Object.keys(buckets[key]).forEach(function (k) { buckets[key][k].forEach(function (p) { hs += p[1]; hn++; }); });
      grp.userData.sphere = new THREE.Sphere(new THREE.Vector3(grp.userData.cx, hn ? hs / hn + 8 : 0, grp.userData.cz), TILE * 0.72 + 60);
      Object.keys(buckets[key]).forEach(function (k) {
        plant(grp, k, buckets[key][k], [0, 1]);
      });
      var W = wide[Math.floor(parts[0] / 3) + ',' + Math.floor(parts[1] / 3)]; W.tiles.push(grp);
      scene.add(grp); tiles.push(grp);
    });
    Object.keys(wide).forEach(function (w) { var g = new THREE.Group(), W = wide[w]; Object.keys(W.k).forEach(function (k) { plant(g, k, W.k[k], [2]); }); g.userData.tiles = W.tiles; scene.add(g); BIG.push(g); });
    LG.forestTiles = tiles;
    return tiles;
  };
  /* per frame: tiles out of range or outside the view are skipped (the instanced meshes cannot cull themselves),
     a tree near by is drawn in full, a far one in its light version (see lgBand); the nearer tiles cast shadows */
  var _fr = new THREE.Frustum(), _pm = new THREE.Matrix4();
  LG.updateForests = function (cam, far, camera) {
    if (!LG.forestTiles) return;
    var f2 = far * far, NEAR2 = 430 * 430, SH2 = 280 * 280;
    if (camera) { camera.updateMatrixWorld(); _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm); }
    for (var i = 0; i < LG.forestTiles.length; i++) {
      var t = LG.forestTiles[i], u = t.userData, dx = u.cx - cam.x, dz = u.cz - cam.z, d2 = dx * dx + dz * dz;
      t.visible = d2 < f2 && (!camera || d2 < NEAR2 * 0.4 || _fr.intersectsSphere(u.sphere));   // the tile round the player stays on (shadows from behind)
      if (!t.visible) continue;
      var sh = d2 < SH2, j;
      if (sh !== u.sh) { for (j = 0; j < u.near.length; j++) u.near[j].castShadow = sh; u.sh = sh; }
    }
    for (i = 0; i < BIG.length; i++) { var on = false, L = BIG[i].userData.tiles; for (j = 0; j < L.length && !on; j++) on = L[j].visible; BIG[i].visible = on; }
  };
  /* tree trunks block the player. Performance only: each kind's trunks sit in a lookup grid, so only the trunks within
     reach are tested (in list order, re-asked after every push): the same pushes as testing every tree in the land */
  var TB_KINDS = ['banyan', 'peepal', 'mango', 'kanaka', 'palm', 'deodar', 'ashoka'], TB_R = { banyan: 2.2, peepal: 1.0, mango: 0.8, kanaka: 0.9, palm: 0.4, deodar: 0.6, ashoka: 0.4 };
  var TG = { S: null, g: {} };
  function treeGrid(S, k, L) {
    if (TG.S !== S) { TG.S = S; TG.g = {}; }
    var e = TG.g[k];
    if (!e || e.L !== L || e.n !== L.length) { var g = LG.GridIndex(8); for (var i = 0; i < L.length; i++) g.add(i, L[i][0], L[i][2], L[i][0], L[i][2]); e = TG.g[k] = { g: g, L: L, n: L.length }; }
    return e.g;
  }
  LG.treeBlock = function (x, z, rad) {
    var S = LG.treeSpots; if (!S) return null;
    var out = null;
    for (var t = 0; t < TB_KINDS.length; t++) {
      var k = TB_KINDS[t], tr = TB_R[k], L = S[k]; if (!L) continue;
      var G = treeGrid(S, k, L), Q = G.query(x, z, 4.01, 4.01, -1);
      for (var j = 0; j < Q.length; j++) { var i = Q[j], p = L[i], dx = x - p[0], dz = z - p[2]; if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue; var d = Math.hypot(dx, dz), rr = tr * p[4] + rad; if (d < rr) { out = { x: p[0] + dx / (d || 1) * rr, z: p[2] + dz / (d || 1) * rr }; x = out.x; z = out.z; Q = G.query(x, z, 4.01, 4.01, i); j = -1; } }
    }
    return out;
  };

  /* ---------------------------------------------------------------- grass and flowers that follow the player */
  var _clump;
  LG.grassClump = function () {
    if (_clump) return _clump;
    // one clump: four crossed photo cards (dozens of real blades each), lit like the ground they stand on
    var card = new THREE.PlaneGeometry(1.15, 0.62), b = LG.Builder(), r = K.rng(5); card.translate(0, 0.29, 0);
    for (var i = 0; i < 4; i++) b.add(card, { c: 0xffffff, r: 0.9, w: 0.55 }, (r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5, (r() - 0.5) * 0.3, i * 0.785 + r() * 0.3, 0, 0.85 + r() * 0.3, 0.8 + r() * 0.4, 1);
    var g = b.build(), uv = cardUV(g), gn = g.attributes.normal; for (i = 0; i < uv.count; i++) { uv.setX(i, (((i / 6) | 0) + uv.getX(i)) / 4); gn.setXYZ(i, 0, 1, 0); }
    g.setAttribute('uv', uv);
    return (_clump = { g: g, mat: LG.leafMat(LG.leafTexture('grass'), { w: 256 }) });
  };
  /* no blade ever pops: each clump has its own distance, by its number in the chunk, at which it has shrunk into the ground
     (thick near the feet, thinner towards 84 m). The chunks behind that edge are laid before anyone can see them. */
  var EYE = LG.grassEye = { value: new THREE.Vector3() };
  function rooted(m, tag, per, FAR) {
    var prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = function (sh, r) {
      prev.call(this, sh, r); sh.uniforms.uGrassEye = EYE;
      sh.vertexShader = 'uniform vec3 uGrassEye;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#if defined(USE_INSTANCING) && __VERSION__ >= 300\n{ float gd = distance(instanceMatrix[3].xz, uGrassEye.xz), gi = float(gl_InstanceID)/' + per.toFixed(1) + ', gf = ' + (FAR / per).toFixed(4) + ';\n' +
        '  float ge = gi < gf ? 70.0 + 12.0*fract(gi*917.0) : 62.0 - 36.0*smoothstep(0.0, 1.0, (gi - gf)/(1.0 - gf));\n  transformed *= 1.0 - smoothstep(ge - 9.0, ge, gd); }\n#endif');
    };
    m.customProgramCacheKey = function () { return key() + 'root' + tag; };
    return m;
  }
  LG.Grass = function (scene) {
    var CH = 24, RAD = 4, per = 1500, FAR = 620, r, g = LG.grassClump().g, mat = LG.grassClump().mat;
    var flower = new THREE.SphereGeometry(0.045, 6, 4); flower.scale(1, 0.55, 1);
    var chunks = {}, pool = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    var fl = LG.Builder(); fl.add(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 3), { c: 0x7fa850, e: 0.05 }, 0, 0.25, 0); fl.add(flower, { c: 0xffffff, e: 0.15 }, 0, 0.52, 0);
    var flg = fl.build(), flm = rooted(LG.mat({ wind: true, bump: 0 }), 'f', 90, 90);
    if (!mat.lgRoot) { mat.lgRoot = true; rooted(mat, 'g', per, FAR); }
    function make() {
      var im = new THREE.InstancedMesh(g, mat, per); im.frustumCulled = false; im.receiveShadow = true; im.castShadow = false;
      var fm = new THREE.InstancedMesh(flg, flm, 90); fm.frustumCulled = false;
      // every chunk gets a colour buffer up front: r128 keeps one program per material, so a chunk without
      // per-instance colour sharing it with chunks that have one breaks the draw
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(per * 3).fill(1), 3); fm.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(90 * 3).fill(1), 3);
      LG.Cull.inst(im); LG.Cull.inst(fm);
      scene.add(im); scene.add(fm); if (LG.Env) { LG.Env.noReflect(im); LG.Env.noReflect(fm); } return { im: im, fm: fm };
    }
    function fill(c, cx, cz) {
      var rr = K.rng((cx * 73856093) ^ (cz * 19349663)), n = 0, nf = 0;
      for (var i = 0; i < per; i++) {
        var x = cx * CH + rr() * CH, z = cz * CH + rr() * CH, h = LG.height(x, z);
        var ok = h > LG.SEA + 0.4 && h < (z < -900 ? 110 : 160) && LG.water(x, z) === -999 && LG.roadDist(x, z) > (LG.inCity(x, z) ? 4.6 : 3.5);
        if (ok) { var des = sm(430, 600, x) * sm(120, 300, z); if (des > 0.6 && rr() > 0.08) ok = false; if (Math.hypot(x - 940, z + 350) < 300) ok = false; if (rr() < LG.cityGround(x, z) * 1.15) ok = false; if (ok && LG.blockedGround && LG.blockedGround(x, z)) ok = false; }
        if (!ok) continue;
        var sc = 0.6 + rr() * 0.75;
        q.setFromAxisAngle(up, rr() * 6.28); s.set(sc, sc * (0.8 + rr() * 0.7), sc); v.set(x, h - 0.05, z); m4.compose(v, q, s); c.im.setMatrixAt(n, m4);
        var gold = sm(300, 120, Math.hypot(x + 760, z - 160)), dry = sm(0.55, 0.85, fbm(x * 0.003 + 9, z * 0.003, 3));
        var town = LG.inCity(x, z) ? 0.25 : 1, ht = rr(); dry *= town; var sere = Math.max(dry, sm(0.58, 0.8, fbm(x * 0.017 + 2, z * 0.017 + 5, 2)) * 0.7) * town;   // some clumps green, some straw
        col.setRGB(0.34 + gold * 0.2 + sere * 0.22 + ht * 0.05, 0.42 + gold * 0.04 - sere * 0.02 + ht * 0.03, 0.17 + rr() * 0.05 + sere * 0.04); col.multiplyScalar(0.82 + rr() * 0.3); c.im.setColorAt(n, col);
        n++;
        if (nf < 90 && rr() < 0.1) { v.y = h; s.set(1, 0.6 + rr() * 0.8, 1); m4.compose(v, q, s); c.fm.setMatrixAt(nf, m4); col.set(LG.pick(rr, [0xffd040, 0xff7a2a, 0xffffff, 0xff4aa0, 0xc070ff])); c.fm.setColorAt(nf, col); nf++; }
      }
      c.n = n; c.im.count = n; c.fm.count = nf;
      c.im.instanceMatrix.needsUpdate = true; if (c.im.instanceColor) c.im.instanceColor.needsUpdate = true;
      c.fm.instanceMatrix.needsUpdate = true; if (c.fm.instanceColor) c.fm.instanceColor.needsUpdate = true;
    }
    var api = {
      enabled: true,
      update: function (pos) {
        var ccx = Math.floor(pos.x / CH), ccz = Math.floor(pos.z / CH), want = {};
        for (var dz = -RAD; dz <= RAD; dz++) for (var dx = -RAD; dx <= RAD; dx++) { if (dx * dx + dz * dz > RAD * RAD + 4) continue; want[(ccx + dx) + ',' + (ccz + dz)] = [ccx + dx, ccz + dz]; }
        Object.keys(chunks).forEach(function (k) { if (!want[k]) { chunks[k].im.visible = chunks[k].fm.visible = false; pool.push(chunks[k]); delete chunks[k]; } });
        var built = 0, first = Object.keys(chunks).length < 24, lack; EYE.value.copy(pos); lack = Object.keys(want).length - Object.keys(chunks).length;
        // thick near the feet, thinner towards the edge of sight (the clumps are in random order, so any first part is even)
        Object.keys(chunks).forEach(function (k) { var w = want[k], c = chunks[k], nx = Math.max(0, Math.abs((w[0] + 0.5) * CH - pos.x) - CH / 2), nz = Math.max(0, Math.abs((w[1] + 0.5) * CH - pos.z) - CH / 2), far = Math.hypot(nx, nz); c.im.count = far > 82 ? 0 : Math.min(c.n || 0, Math.ceil(per * (1 - (1 - FAR / per) * sm(26, 62, far)))); });
        Object.keys(want).forEach(function (k) {
          if (chunks[k] || (!first && built > (lack > 8 ? 1 : 0))) return;   // the whole field at once on arrival, then only the unseen rim
          var c = pool.pop() || make(); c.im.visible = c.fm.visible = api.enabled; fill(c, want[k][0], want[k][1]); chunks[k] = c; built++;
        });
      },
      show: function (on) { api.enabled = on; Object.keys(chunks).forEach(function (k) { chunks[k].im.visible = chunks[k].fm.visible = on; }); },
      // performance: make the first chunk now (hidden, in the pool) so the loading step compiles its shaders with the
      // rest instead of the first frame stalling on them. update() takes it from the pool exactly as before.
      warm: function () { if (pool.length || Object.keys(chunks).length) return; var c = make(); c.im.visible = c.fm.visible = false; pool.push(c); }
    };
    return api;
  };

  /* ---------------------------------------------------------------- rocks scattered on the land */
  LG.buildRocks = function (scene) {
    var r = K.rng(99), b = LG.Builder(), spots = [];
    // two boulders scanned from real ones, centred and scaled to about 2 m across
    var rocks = [['boulder_lo', 0.8], ['slab_lo', 1.5]].map(function (q) { var g = LG.model(q[0], true).clone(); g.computeBoundingBox(); g.translate(0, -g.boundingBox.max.y / 2, 0); g.scale(q[1], q[1], q[1]); return g; });
    for (var i = 0; i < 900; i++) {
      var px = (r() - 0.5) * HALF * 1.9, pz = (r() - 0.5) * HALF * 1.9, h = LG.height(px, pz);
      if (LG.water(px, pz) > -999 || LG.roadDist(px, pz) < 6 || Math.hypot(px + 20, pz - 250) < 230) continue;
      var nrm = LG.normalAt(px, pz), s = 0.6 + Math.pow(r(), 3) * (nrm.y < 0.85 ? 7 : 3.5);
      var col = h > 150 ? 0x8a8a90 : Math.hypot(px - 940, pz + 350) < 330 ? 0x2a2420 : px > 450 && pz > 120 ? 0xb08a62 : 0x7a7064;
      spots.push([Math.floor(px / 400) * 100 + Math.floor(pz / 400), spots.length, col, px, h - s * 0.25, pz, (r() - 0.5) * 0.7, r() * 6.28, (r() - 0.5) * 0.7, s * (0.8 + r() * 0.6), s, s * (0.8 + r() * 0.6), i % 3 ? 0 : 1]);
    }
    // the same rocks, neighbours kept together in the mesh so LG.Cull can skip the ones out of view
    spots.sort(function (a, c) { return a[0] - c[0] || a[1] - c[1]; });
    spots.forEach(function (q) { b.add(rocks[q[12]], { c: q[2], s: LG.S.ROCK, r: 0.9 }, q[3], q[4], q[5], q[6], q[7], q[8], q[9], q[10], q[11]); });
    var m = b.mesh(LG.mat({ scale: 0.6, bump: 0.08, fade: 120 })); scene.add(m);
    return m;
  };
})();
