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
  function polyDist(px, pz, pts) {
    var best = 1e9, along = 0, acc = 0;
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1];
      if (Math.abs(px - a[0]) > 600 && Math.abs(px - b[0]) > 600) { acc += Math.hypot(b[0] - a[0], b[1] - a[1]); continue; }
      var r = segDist(px, pz, a[0], a[1], b[0], b[1]);
      if (r[0] < best) { best = r[0]; along = acc + r[1] * Math.hypot(b[0] - a[0], b[1] - a[1]); }
      acc += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    return [best, along];
  }
  LG.riverDist = function (x, z) { return polyDist(x, z, RIVER)[0]; };
  LG.roadDist = function (x, z) {
    var best = 1e9;
    for (var i = 0; i < ROADS.length; i++) { var d = polyDist(x, z, ROADS[i])[0]; if (d < best) best = d; }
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
    // Agnigiri volcano with a crater
    var vd = Math.hypot(x - 940, z + 350);
    if (vd < 340) { var vk = 1 - vd / 340; var vh = 210 * Math.pow(vk, 1.6); if (vd < 55) vh = 210 * Math.pow(1 - 55 / 340, 1.6) - (55 - vd) * 1.6; h = Math.max(h, vh + (fbm(x * 0.02, z * 0.02, 3) - 0.5) * 14 * vk); }
    // Nagahrada: the serpent lake basin
    h = lerp(h, -9, sm(230, 130, Math.hypot(x + 600, z + 560) + noise(x * 0.01, z * 0.01) * 30));
    // Pushkara lotus lake
    h = lerp(h, -4, sm(130, 70, Math.hypot(x - 430, z - 1010)));
    // Yamadvara: the ravine of Yama (cliffs either side of a dark gorge)
    var yd = segDist(x, z, -720, 1250, -300, 900)[0];
    if (yd < 140) { var rimH = 60 * sm(140, 60, yd) * sm(-900, -600, x) * sm(-150, -380, x); h = h + rimH - sm(34, 10, yd) * (rimH + 18); }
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

  var hCache = null, hN = 0, hStep = 0;
  LG.rawHeight = function (x, z) {
    var h = landH(x, z);
    // the river channel
    var rd = polyDist(x, z, RIVER)[0];
    if (rd < 40) { var bed = Math.min(h, LG.riverLevel(x, z) - 3.2); h = lerp(h, bed, sm(40, 9, rd)); }
    // roads: flatten a little
    return h;
  };
  /* the river's water level here (follows the land along its course, never above the banks) */
  LG.riverLevel = function (x, z) {
    var r = polyDist(x, z, RIVER), s = r[1];
    var total = 0; for (var i = 0; i < RIVER.length - 1; i++) total += Math.hypot(RIVER[i + 1][0] - RIVER[i][0], RIVER[i + 1][1] - RIVER[i][1]);
    var t = s / total;
    return lerp(34, LG.SEA, sm(0, 0.38, t)) + 0.4;
  };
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
    grass: [0.30, 0.46, 0.17], grass2: [0.42, 0.52, 0.2], lush: [0.2, 0.4, 0.14], dry: [0.62, 0.56, 0.3], soil: [0.5, 0.33, 0.2], road: [0.62, 0.47, 0.32],
    sand: [0.86, 0.68, 0.45], sand2: [0.78, 0.56, 0.36], gold: [0.62, 0.5, 0.18], rock: [0.46, 0.42, 0.38], snow: [0.95, 0.97, 1.0], ash: [0.16, 0.13, 0.12], basalt: [0.18, 0.19, 0.24], silt: [0.42, 0.38, 0.28], beach: [0.9, 0.82, 0.62]
  };
  function mix3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function landColor(x, z, h, slope) {
    var n = fbm(x * 0.008, z * 0.008, 3), n2 = noise(x * 0.05, z * 0.05);
    var c = mix3(C.lush, C.grass2, n);
    c = mix3(c, C.dry, sm(0.55, 0.85, fbm(x * 0.003 + 9, z * 0.003, 3)) * 0.6);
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

  /* ---------------------------------------------------------------- terrain material */
  /* holes in the drawn terrain (world x0,z0,x1,z1) where a building has rooms below ground (the palace cellars):
     the land is not drawn there, the building's own floors, walls and plinth close the space */
  var HOLES = { value: [0, 1, 2, 3].map(function () { return new THREE.Vector4(1e9, 1e9, -1e9, -1e9); }) }, nHoles = 0;
  LG.terrainHole = function (x0, z0, x1, z1) { if (nHoles < 4) HOLES.value[nHoles++].set(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)); };
  function terrainMat() {
    var m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uHoles = HOLES;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTW; varying vec3 vTN;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvTW = (modelMatrix*vec4(transformed,1.0)).xyz; vTN = normalize(mat3(modelMatrix)*objectNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTW; varying vec3 vTN; uniform vec4 uHoles[4];\n' +
        'float th(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }' +
        'float tn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(th(i),th(i+vec2(1,0)),f.x), mix(th(i+vec2(0,1)),th(i+vec2(1,1)),f.x), f.y); }' +
        'float tf(vec2 p){ return tn(p)*0.5 + tn(p*2.1+3.7)*0.25 + tn(p*4.3+1.1)*0.125 + tn(p*8.7+5.3)*0.0625; }' +
        'vec3 tdet(vec2 p, float rock, float snow){ float g = tf(p*0.9); float r = tf(p*0.35 + vec2(tn(p*0.1)*2.0)); float s = tn(p*3.0);' +
        '  float hgt = mix(g*0.5 + s*0.25, r*0.9 + s*0.2, rock); hgt = mix(hgt, tf(p*0.2)*0.4, snow); return vec3(hgt, g, r); }')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfor (int hi = 0; hi < 4; hi++) { vec4 hr = uHoles[hi]; if (vTW.x > hr.x && vTW.x < hr.z && vTW.z > hr.y && vTW.z < hr.w) discard; }')
        .replace('#include <color_fragment>', '#include <color_fragment>\n' +
          'vec3 tN = normalize(vTN); float slope = 1.0 - tN.y; float dist = length(vViewPosition);' +
          'float rock = smoothstep(0.32, 0.52, slope + (tn(vTW.xz*0.05)-0.5)*0.18);' +
          'float snow = smoothstep(175.0, 240.0, vTW.y + tn(vTW.xz*0.02)*50.0) * (1.0 - smoothstep(0.55, 0.75, slope));' +
          'vec3 d0 = tdet(vTW.xz, rock, snow);' +
          'float macro = tf(vTW.xz*0.004)*0.5 + tf(vTW.xz*0.03)*0.5;' +
          'vec3 rockC = mix(vec3(0.36,0.33,0.3), vec3(0.52,0.47,0.41), d0.z) * (0.8 + 0.3*tn(vec2(vTW.y*0.7, vTW.x*0.02)));' +
          'diffuseColor.rgb *= 0.78 + macro*0.38 + (d0.y - 0.5)*0.22*(1.0 - smoothstep(30.0, 140.0, dist));' +
          'diffuseColor.rgb = mix(diffuseColor.rgb, rockC, rock*(1.0 - snow*0.7));' +
          'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93,0.95,1.0)*(0.9+d0.x*0.1), snow);' +
          'float wet = smoothstep(1.2, -0.4, vTW.y - ' + LG.SEA.toFixed(1) + ') ; diffuseColor.rgb *= 1.0 - wet*0.35;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.55, snow) - wet*0.4;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float e = 0.12; vec3 a = tdet(vTW.xz, rock, snow); vec3 bx = tdet(vTW.xz + vec2(e,0.0), rock, snow); vec3 bz = tdet(vTW.xz + vec2(0.0,e), rock, snow);' +
          ' float fd = 1.0 - smoothstep(25.0, 90.0, dist); vec3 bw = vec3(-(bx.x-a.x)/e, 0.0, -(bz.x-a.x)/e)*(0.35 + rock*0.6)*fd; normal = normalize(normal + mat3(viewMatrix)*bw); }');
    };
    m.customProgramCacheKey = function () { return 'lgterrain'; };
    return m;
  }

  /* ---------------------------------------------------------------- build the land */
  LG.buildTerrain = function (scene, progress) {
    var N = 401, size = HALF * 2, step = size / (N - 1);
    hN = N; hStep = step;
    var heights = new Float32Array(N * N);
    for (var iz = 0; iz < N; iz++) for (var ix = 0; ix < N; ix++) heights[iz * N + ix] = LG.rawHeight(-HALF + ix * step, -HALF + iz * step);
    hCache = heights;
    LG.manasaLevel = LG.rawHeight(-260, -900) + 8;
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
    var mesh = new THREE.Mesh(g, terrainMat()); mesh.receiveShadow = true; mesh.castShadow = true; mesh.name = 'terrain';
    mesh.matrixAutoUpdate = false; scene.add(mesh);
    LG.terrainMesh = mesh;
    // the far ring: the rest of the Himalaya and the plains beyond, so the horizon is never empty
    var ring = new THREE.PlaneGeometry(14000, 14000, 120, 120); ring.rotateX(-Math.PI / 2);
    var rp = ring.attributes.position, rc = new Float32Array(rp.count * 3);
    for (i = 0; i < rp.count; i++) {
      var x2 = rp.getX(i), z2 = rp.getZ(i), inside = Math.max(Math.abs(x2), Math.abs(z2)) < HALF - 40;
      var hh;
      if (inside) hh = -60;
      else {
        var nn = fbm(x2 * 0.0011, z2 * 0.0011, 5);
        hh = 40 + nn * 160;
        if (z2 < -1200) hh += sm(-1200, -3500, z2) * (300 + Math.pow(1 - Math.abs(noise(x2 * 0.0016, z2 * 0.0016) * 2 - 1), 2) * 900);
        if (x2 + z2 > 1900) hh = lerp(hh, -30, sm(1900, 2600, x2 + z2));
      }
      rp.setY(i, hh);
      var sn = sm(380, 620, hh), cc = hh < 0 && x2 + z2 > 1900 ? [0.2, 0.3, 0.32] : mix3(mix3([0.3, 0.42, 0.2], [0.42, 0.4, 0.36], sm(80, 260, hh)), C.snow, sn);
      rc[i * 3] = cc[0]; rc[i * 3 + 1] = cc[1]; rc[i * 3 + 2] = cc[2];
    }
    ring.computeVertexNormals(); ring.setAttribute('color', new THREE.BufferAttribute(rc, 3));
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

  /* ---------------------------------------------------------------- leaf textures (canvas) */
  var leafTex = {};
  LG.leafTexture = function (kind) {
    if (leafTex[kind]) return leafTex[kind];
    var t = K.canvasTex(256, 256, function (g, w, h) {
      g.clearRect(0, 0, w, h);
      var r = K.rng(kind.length * 31 + 7);
      var n = kind === 'palm' ? 0 : kind === 'pine' ? 260 : 160;
      if (kind === 'palm') {
        // one long frond with leaflets
        g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2, h); g.quadraticCurveTo(w / 2 + 10, h / 2, w / 2, 4); g.stroke();
        for (var i = 0; i < 46; i++) { var t2 = i / 46, y = h - t2 * (h - 8), len = (1 - Math.abs(t2 - 0.45) * 1.4) * w * 0.48; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 - len * 0.5, y - 10, w / 2 - len, y + 14); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + len * 0.5, y - 10, w / 2 + len, y + 14); g.stroke(); }
        return;
      }
      for (var k = 0; k < n; k++) {
        var x = w / 2 + (r() - 0.5) * w * 0.9, y2 = h / 2 + (r() - 0.5) * h * 0.9;
        var dd = Math.hypot(x - w / 2, y2 - h / 2) / (w / 2); if (dd > 0.95) continue;
        var s = kind === 'pine' ? 5 + r() * 4 : 9 + r() * 10, a = r() * Math.PI * 2;
        var lum = 150 + Math.floor(r() * 105);
        g.fillStyle = 'rgba(' + lum + ',' + lum + ',' + lum + ',1)';
        g.save(); g.translate(x, y2); g.rotate(a);
        g.beginPath();
        if (kind === 'pine') { g.rect(-1, -s * 1.6, 2, s * 3.2); }
        else if (kind === 'peepal') { g.moveTo(0, -s * 1.5); g.quadraticCurveTo(s, -s * 0.2, 0, s); g.quadraticCurveTo(-s, -s * 0.2, 0, -s * 1.5); }
        else { g.ellipse(0, 0, s * 0.45, s, 0, 0, Math.PI * 2); }
        g.fill(); g.restore();
      }
    });
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    leafTex[kind] = t; return t;
  };

  /* ---------------------------------------------------------------- trees (instanced, in tiles) */
  function canopyCards(b, cx, cy, cz, rx, ry, rz, n, color, r, kind) {
    // crossed leaf cards spread over an ellipsoid: soft, layered canopies with real silhouettes
    var card = new THREE.PlaneGeometry(1, 1);
    for (var i = 0; i < n; i++) {
      var u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u), k = Math.pow(r(), 0.35);
      var x = cx + Math.cos(a) * s * rx * k, y = cy + u * ry * k * 0.8, z = cz + Math.sin(a) * s * rz * k;
      var sz = (kind === 'pine' ? 2.2 : 3.2) * (0.7 + r() * 0.6);
      var cc = new THREE.Color(color); cc.offsetHSL((r() - 0.5) * 0.03, (r() - 0.5) * 0.1, (r() - 0.5) * 0.08 + (u > 0 ? 0.03 : -0.05));
      b.add(card, { c: cc.getHex(), r: 0.8, s: 0, w: 0.25 + (y - cy + ry) * 0.04 }, x, y, z, r() * 3, r() * 3, r() * 3, sz, sz, sz);
    }
  }
  var TREES = {};
  function makeTree(kind) {
    var b = LG.Builder(), r = K.rng(kind.length * 977 + 3), leaves = LG.Builder();
    var barkC = { c: 0x6a5240, s: LG.S.BARK, r: 0.9 };
    if (kind === 'banyan') {
      // massive trunk, spreading boughs, aerial prop-roots, a wide dark canopy
      b.add(LG.lathe([[2.2, 0], [1.6, 1.2], [1.3, 4], [1.5, 6.5], [0.9, 8]], 12), barkC);
      for (var i = 0; i < 7; i++) {
        var a = i / 7 * Math.PI * 2 + r() * 0.4, len = 7 + r() * 4;
        var end = [Math.cos(a) * len, 8 + r() * 2.5, Math.sin(a) * len];
        b.add(LG.tube([[0, 6, 0], [end[0] * 0.5, 8.5, end[2] * 0.5], end], function (t) { return 0.7 * (1 - t * 0.6); }, 10, 7), barkC);
        for (var j = 0; j < 3; j++) { var t = 0.45 + j * 0.22, rx = end[0] * t, rz = end[2] * t; b.add(LG.cyl(0.08 + r() * 0.08, 0.16, 8.8, 6), barkC, rx + (r() - 0.5), 4.4, rz + (r() - 0.5)); }
        canopyCards(leaves, end[0] * 0.8, 11 + r() * 2, end[2] * 0.8, 5, 2.6, 5, 22, 0x2f5a22, r, 'banyan');
      }
      canopyCards(leaves, 0, 13, 0, 7, 3, 7, 40, 0x335f24, r, 'banyan');
    } else if (kind === 'peepal') {
      b.add(LG.lathe([[1.0, 0], [0.75, 1], [0.6, 5], [0.45, 7]], 10), barkC);
      for (i = 0; i < 5; i++) { a = i / 5 * Math.PI * 2 + r(); b.add(LG.tube([[0, 5, 0], [Math.cos(a) * 2.5, 7.5, Math.sin(a) * 2.5], [Math.cos(a) * 4, 10, Math.sin(a) * 4]], function (t) { return 0.35 * (1 - t * 0.7); }, 8, 6), barkC); }
      canopyCards(leaves, 0, 10.5, 0, 6, 4, 6, 60, 0x4c7a2a, r, 'peepal');
    } else if (kind === 'palm') {
      var lean = 0.12 + r() * 0.1, pts = [];
      for (i = 0; i <= 8; i++) { var tt = i / 8; pts.push([Math.sin(tt * 1.3) * lean * 14, tt * 13, 0]); }
      b.add(LG.tube(pts, function (t) { return 0.32 - t * 0.1; }, 20, 8), { c: 0x7a6650, s: LG.S.BARK, r: 0.9 });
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
      b.add(LG.lathe([[0.9, 0], [0.6, 1.5], [0.5, 6], [0.3, 8]], 10), { c: 0xb8a890, s: LG.S.BARK, r: 0.7 });
      for (i = 0; i < 6; i++) { a = i / 6 * Math.PI * 2 + r(); b.add(LG.tube([[0, 5, 0], [Math.cos(a) * 2, 7, Math.sin(a) * 2], [Math.cos(a) * 3.6, 9.5, Math.sin(a) * 3.6]], function (t) { return 0.3 * (1 - t * 0.7); }, 8, 6), { c: 0xb8a890, s: LG.S.BARK, r: 0.7 }); }
      canopyCards(leaves, 0, 10, 0, 5.5, 3.5, 5.5, 60, 0xd8a838, r, 'peepal');
      leaves.gold = true;
    } else if (kind === 'deodar') {
      b.add(LG.lathe([[0.55, 0], [0.4, 3], [0.06, 18]], 8), { c: 0x4a3a2e, s: LG.S.BARK, r: 0.9 });
      for (i = 0; i < 10; i++) { var yy2 = 3 + i * 1.5, rr = (1 - i / 10) * 4.5 + 0.6; canopyCards(leaves, 0, yy2, 0, rr, 0.7, rr, 10, 0x2a4a34, r, 'pine'); }
    } else if (kind === 'mango') {
      b.add(LG.lathe([[0.8, 0], [0.6, 1], [0.5, 3.5]], 10), barkC);
      for (i = 0; i < 4; i++) { a = i / 4 * Math.PI * 2 + r(); b.add(LG.tube([[0, 3, 0], [Math.cos(a) * 2, 5, Math.sin(a) * 2], [Math.cos(a) * 3, 6.5, Math.sin(a) * 3]], function (t) { return 0.3 * (1 - t * 0.7); }, 8, 6), barkC); }
      canopyCards(leaves, 0, 7.5, 0, 5, 3.4, 5, 55, 0x2a5420, r, 'mango');
    } else if (kind === 'shrub') {
      canopyCards(leaves, 0, 0.9, 0, 1.5, 0.9, 1.5, 14, 0x3a6226, r, 'mango');
      b.add(LG.cyl(0.05, 0.08, 1, 5), barkC, 0, 0.5, 0);
    } else if (kind === 'thorn') {
      // desert khejri / acacia: flat crown, twisted trunk
      b.add(LG.tube([[0, 0, 0], [0.4, 2, 0.2], [-0.2, 4, 0], [0.3, 5.5, 0]], function (t) { return 0.3 - t * 0.12; }, 10, 6), { c: 0x6a5a48, s: LG.S.BARK, r: 0.9 });
      canopyCards(leaves, 0, 6, 0, 4.5, 0.9, 4.5, 28, 0x6a7a3a, r, 'pine');
    } else if (kind === 'deadwood') {
      // charred trees on the fire mountain and the ravine
      b.add(LG.tube([[0, 0, 0], [0.3, 3, 0], [0, 6, 0.3]], function (t) { return 0.35 - t * 0.2; }, 8, 6), { c: 0x221c18, s: LG.S.BARK, r: 0.95 });
      for (i = 0; i < 4; i++) { a = i / 4 * 6.28 + r(); b.add(LG.tube([[0, 3.5 + i * 0.6, 0], [Math.cos(a) * 1.5, 5 + i * 0.5, Math.sin(a) * 1.5], [Math.cos(a) * 2.2, 6.2 + i * 0.4, Math.sin(a) * 2.2]], function (t) { return 0.12 * (1 - t); }, 6, 5), { c: 0x221c18, s: LG.S.BARK, r: 0.95 }); }
    }
    var lm = null;
    if (leaves.count) {
      var tex = LG.leafTexture(kind === 'palm' ? 'palm' : kind === 'deodar' || kind === 'ashoka' || kind === 'thorn' ? 'pine' : kind === 'peepal' || kind === 'kanaka' ? 'peepal' : 'mango');
      lm = LG.mat({ wind: true, side: THREE.DoubleSide, alphaTest: 0.5, scale: 1, bump: 0 });
      lm.map = tex; lm.alphaTest = 0.45; lm.transparent = false;
      // the vertex shader for leaf cards needs uvs: builder dropped them, so planes get a planar uv from local position
      if (leaves.gold) { lm.metalness = 0.6; }
      var lg = leaves.build();
      lg.setAttribute('uv', cardUV(lg));
      lm.userData.lg = lg;
    }
    return { trunk: b.count ? b.build() : null, leaves: lm ? lm.userData.lg : null, leafMat: lm, gold: !!leaves.gold };
  }
  /* uvs for merged leaf cards: every 6 vertices is one card (two triangles of a PlaneGeometry(1,1) non-indexed) */
  function cardUV(g) {
    var n = g.attributes.position.count, uv = new Float32Array(n * 2);
    var pat = [0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1];  // PlaneGeometry index order (0,2,1)(2,3,1) -> uvs
    for (var i = 0; i < n; i++) { var k = i % 6; uv[i * 2] = pat[k * 2]; uv[i * 2 + 1] = pat[k * 2 + 1]; }
    return new THREE.BufferAttribute(uv, 2);
  }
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
      TREES[k] = t;
    });
    TREES.trunkMat = LG.mat({ scale: 1.5, bump: 0.05, fade: 60 });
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
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    Object.keys(buckets).forEach(function (key) {
      var grp = new THREE.Group(), parts = key.split(',');
      grp.userData.cx = (+parts[0] + 0.5) * TILE; grp.userData.cz = (+parts[1] + 0.5) * TILE;
      Object.keys(buckets[key]).forEach(function (k) {
        var list = buckets[key][k], t = T[k];
        [['trunk', T.trunkMat], ['leaves', t.leafMat]].forEach(function (pp) {
          var geo = t[pp[0]]; if (!geo) return;
          var im = new THREE.InstancedMesh(geo, pp[1], list.length);
          list.forEach(function (p, i) { q.setFromAxisAngle(up, p[3]); s.set(p[4], p[4], p[4]); v.set(p[0], p[1], p[2]); m4.compose(v, q, s); im.setMatrixAt(i, m4); });
          im.castShadow = true; im.receiveShadow = pp[0] === 'leaves'; im.frustumCulled = false;
          grp.add(im);
        });
      });
      scene.add(grp); tiles.push(grp);
    });
    LG.forestTiles = tiles;
    return tiles;
  };
  LG.updateForests = function (cam, far) {
    if (!LG.forestTiles) return;
    var f2 = far * far;
    for (var i = 0; i < LG.forestTiles.length; i++) { var t = LG.forestTiles[i], dx = t.userData.cx - cam.x, dz = t.userData.cz - cam.z; t.visible = dx * dx + dz * dz < f2; }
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
  LG.Grass = function (scene) {
    var CH = 24, RAD = 3, per = 260;
    // one clump: 7 curved blades
    var blade = new THREE.PlaneGeometry(0.09, 0.7, 1, 4); blade.translate(0, 0.35, 0);
    var bp = blade.attributes.position; for (var i = 0; i < bp.count; i++) { var y = bp.getY(i); bp.setX(i, bp.getX(i) * (1 - y / 0.75)); bp.setZ(i, y * y * 0.35); }
    var b = LG.Builder(), r = K.rng(5);
    for (i = 0; i < 7; i++) { var a = r() * 6.28, d = r() * 0.25; b.add(blade, { c: 0xffffff, r: 0.85, w: 1 }, Math.cos(a) * d, 0, Math.sin(a) * d, (r() - 0.5) * 0.4, a, (r() - 0.5) * 0.4, 1, 0.7 + r() * 0.7, 1); }
    var flower = new THREE.SphereGeometry(0.06, 6, 4);
    var g = b.build();
    var mat = LG.mat({ wind: true, side: THREE.DoubleSide, bump: 0, fade: 40 });
    mat.onBeforeCompile = (function (prev) { return function (sh, rr) { prev.call(this, sh, rr); sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n#endif\n vColor.rgb *= mix(0.45, 1.15, clamp(position.y/0.9, 0.0, 1.0));'); }; })(mat.onBeforeCompile);
    var chunks = {}, pool = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    var fl = LG.Builder(); fl.add(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 3), { c: 0x3a6a26 }, 0, 0.25, 0); fl.add(flower, { c: 0xffffff, e: 0.15 }, 0, 0.52, 0);
    var flg = fl.build(), flm = LG.mat({ wind: true, bump: 0 });
    function make() {
      var im = new THREE.InstancedMesh(g, mat, per); im.frustumCulled = false; im.receiveShadow = true; im.castShadow = false;
      var fm = new THREE.InstancedMesh(flg, flm, 40); fm.frustumCulled = false;
      // every chunk gets a colour buffer up front: r128 keeps one program per material, so a chunk without
      // per-instance colour sharing it with chunks that have one breaks the draw
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(per * 3).fill(1), 3); fm.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(40 * 3).fill(1), 3);
      scene.add(im); scene.add(fm); if (LG.Env) { LG.Env.noReflect(im); LG.Env.noReflect(fm); } return { im: im, fm: fm };
    }
    function fill(c, cx, cz) {
      var rr = K.rng((cx * 73856093) ^ (cz * 19349663)), n = 0, nf = 0;
      for (var i = 0; i < per; i++) {
        var x = cx * CH + rr() * CH, z = cz * CH + rr() * CH, h = LG.height(x, z);
        var ok = h > LG.SEA + 0.4 && h < 160 && LG.water(x, z) === -999 && LG.roadDist(x, z) > 3.5;
        if (ok) { var des = sm(430, 600, x) * sm(120, 300, z); if (des > 0.6 && rr() > 0.08) ok = false; if (Math.hypot(x - 940, z + 350) < 300) ok = false; if (LG.blockedGround && LG.blockedGround(x, z)) ok = false; }
        if (!ok) continue;
        var sc = 0.7 + rr() * 0.8;
        q.setFromAxisAngle(up, rr() * 6.28); s.set(sc, sc * (0.8 + rr() * 0.7), sc); v.set(x, h - 0.05, z); m4.compose(v, q, s); c.im.setMatrixAt(n, m4);
        var gold = sm(300, 120, Math.hypot(x + 760, z - 160)), dry = sm(0.55, 0.85, fbm(x * 0.003 + 9, z * 0.003, 3));
        col.setRGB(0.32 + gold * 0.3 + dry * 0.2, 0.5 + gold * 0.05 - dry * 0.05, 0.16 + rr() * 0.05); col.multiplyScalar(0.85 + rr() * 0.3); c.im.setColorAt(n, col);
        n++;
        if (nf < 40 && rr() < 0.12) { v.y = h; s.set(1, 0.6 + rr() * 0.8, 1); m4.compose(v, q, s); c.fm.setMatrixAt(nf, m4); col.set(LG.pick(rr, [0xffd040, 0xff7a2a, 0xffffff, 0xff4aa0, 0xc070ff])); c.fm.setColorAt(nf, col); nf++; }
      }
      c.im.count = n; c.fm.count = nf;
      c.im.instanceMatrix.needsUpdate = true; if (c.im.instanceColor) c.im.instanceColor.needsUpdate = true;
      c.fm.instanceMatrix.needsUpdate = true; if (c.fm.instanceColor) c.fm.instanceColor.needsUpdate = true;
    }
    var api = {
      enabled: true,
      update: function (pos) {
        var ccx = Math.floor(pos.x / CH), ccz = Math.floor(pos.z / CH), want = {};
        for (var dz = -RAD; dz <= RAD; dz++) for (var dx = -RAD; dx <= RAD; dx++) { if (dx * dx + dz * dz > RAD * RAD + 1) continue; want[(ccx + dx) + ',' + (ccz + dz)] = [ccx + dx, ccz + dz]; }
        Object.keys(chunks).forEach(function (k) { if (!want[k]) { chunks[k].im.visible = chunks[k].fm.visible = false; pool.push(chunks[k]); delete chunks[k]; } });
        var built = 0;
        Object.keys(want).forEach(function (k) {
          if (chunks[k] || built > 3) return;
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
    var r = K.rng(99), b = LG.Builder();
    var rock = new THREE.IcosahedronGeometry(1, 2), rp = rock.attributes.position;
    for (var i = 0; i < rp.count; i++) { var x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), n = 1 + (noise(x * 2 + 5, z * 2 + y) - 0.5) * 0.5; rp.setXYZ(i, x * n, y * n * 0.7, z * n); }
    rock.computeVertexNormals();
    for (i = 0; i < 900; i++) {
      var px = (r() - 0.5) * HALF * 1.9, pz = (r() - 0.5) * HALF * 1.9, h = LG.height(px, pz);
      if (LG.water(px, pz) > -999 || LG.roadDist(px, pz) < 6 || Math.hypot(px + 20, pz - 250) < 230) continue;
      var nrm = LG.normalAt(px, pz), s = 0.6 + Math.pow(r(), 3) * (nrm.y < 0.85 ? 7 : 3.5);
      var col = h > 150 ? 0x8a8a90 : Math.hypot(px - 940, pz + 350) < 330 ? 0x2a2420 : px > 450 && pz > 120 ? 0xb08a62 : 0x7a7064;
      b.add(rock, { c: col, s: LG.S.ROCK, r: 0.9 }, px, h - s * 0.25, pz, r() * 3, r() * 3, r() * 3, s * (0.8 + r() * 0.6), s, s * (0.8 + r() * 0.6));
    }
    var m = b.mesh(LG.mat({ scale: 0.6, bump: 0.08, fade: 120 })); scene.add(m);
    return m;
  };
})();
