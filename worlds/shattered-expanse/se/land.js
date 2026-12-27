/* =====================================================================================
   SHATTERED EXPANSE · the land. 2.4 km of desert: wind-shaped dune seas, the cracked Shattered Plateau with its
   rifts, flat-topped mesas, the Redstone hills, the white Glass Basin salt flat, oases with real water.
   Chunked terrain (12 x 12 chunks, three levels of detail, skirts), a sand shader with wind ripples, glints and
   slip faces, rock strata, salt crust, twin suns, a 18-minute day, sandstorms, dust devils, heat shimmer,
   palms, acacias, scrub and boulders.
   SE.ground(x,z) is the exact height (collision uses it). SE.PLACES is the map.
   ===================================================================================== */
(function () {
  'use strict';
  var SE = window.SE = window.SE || {};
  var K = OASIS.Kit, PI = Math.PI;
  var noise = K.noise2, fbm = K.fbm2;
  function ss(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  SE.SIZE = 2400; SE.HALF = 1200; SE.EDGE = 1140;
  SE.WIND = new THREE.Vector2(0.94, 0.34).normalize();

  /* ---------------------------------------------------------------- the map */
  var P = SE.PLACES = {
    ashwell:  { x: -560, z: 520,  r: 62,  name: 'Ashwell', kind: 'town', icon: '#7dd8c8', desc: 'Oasis village of the Wellkeepers' },
    meridan:  { x: 330,  z: 300,  r: 128, name: 'Qasr Meridan', kind: 'city', icon: '#ffd27a', desc: 'Trade city of House Saffir' },
    kettle:   { x: -90,  z: 80,   r: 40,  name: 'Kettle Rest', kind: 'town', icon: '#ffb070', desc: 'Caravanserai on the salt road' },
    gully:    { x: 470,  z: -190, r: 46,  name: 'Red Gully', kind: 'camp', icon: '#ff6a50', desc: 'Vey corsair toll camp' },
    kesh:     { x: 790,  z: -680, r: 70,  name: 'Tarn Kesh', kind: 'fort', icon: '#ff4a3a', desc: 'Iron fortress of the Vey' },
    varesh:   { x: -330, z: -440, r: 150, name: 'Ul-Varesh', kind: 'ruin', icon: '#b89cff', desc: 'The shattered city' },
    colonnade:{ x: -640, z: -790, r: 46,  name: 'Sunken Colonnade', kind: 'ruin', icon: '#b89cff', desc: 'Half-buried temple road' },
    basin:    { x: -880, z: -130, r: 150, name: 'Glass Basin', kind: 'wild', icon: '#e8f4ff', desc: 'Salt flat of lightning glass' },
    spire:    { x: 80,   z: -880, r: 40,  name: 'Spire of Hours', kind: 'ruin', icon: '#b89cff', desc: 'A sundial taller than the dunes' },
    arch:     { x: 660,  z: 70,   r: 50,  name: 'Whispering Arch', kind: 'wild', icon: '#ffcf9a', desc: 'Stone that sings in the wind' },
    bones:    { x: 880,  z: 560,  r: 60,  name: "Wyrm's Rest", kind: 'wild', icon: '#f0e6d0', desc: 'Ribs of something enormous' },
    mirage:   { x: -900, z: 760,  r: 34,  name: 'Mirage Well', kind: 'wild', icon: '#7dd8c8', desc: 'A lost oasis' },
    obs:      { x: 980,  z: -120, r: 36,  name: 'Star Terrace', kind: 'ruin', icon: '#b89cff', desc: 'Old observatory on a mesa' }
  };
  /* mesas: { x, z, r, h } */
  var MESAS = SE.MESAS = [
    { x: 790, z: -680, r: 105, h: 46 }, { x: 980, z: -120, r: 62, h: 40 }, { x: 560, z: -430, r: 48, h: 30 },
    { x: -980, z: 520, r: 70, h: 34 }, { x: 160, z: -560, r: 52, h: 28 }, { x: 1040, z: 260, r: 58, h: 42 },
    { x: -140, z: 760, r: 44, h: 24 }, { x: 640, z: 820, r: 66, h: 38 }, { x: -760, z: 260, r: 40, h: 22 }
  ];
  /* ramps up onto mesas: from the top edge (a) down to the desert (b) */
  var RAMPS = [
    { ax: 700, az: -620, bx: 620, bz: -540, w: 9, top: 46 },
    { ax: 940, az: -90, bx: 880, bz: -40, w: 7, top: 40 }
  ];
  var PLATEAU = { x: -360, z: -470, r: 520 };
  var HILLS = { x: 500, z: -230, r: 280 };
  var BASIN = P.basin;
  /* oasis water: { x, z, r, lvl } (lvl filled in below) */
  var POOLS = SE.POOLS = [
    { x: -540, z: 548, r: 24, place: 'ashwell' }, { x: 330, z: 330, r: 15, place: 'meridan', basin: true },
    { x: -904, z: 760, r: 14, place: 'mirage' }, { x: -80, z: 96, r: 5, place: 'kettle', well: true }
  ];

  /* ---------------------------------------------------------------- height */
  function plateauMask(x, z) {
    var dx = x - PLATEAU.x, dz = z - PLATEAU.z, d = Math.sqrt(dx * dx + dz * dz);
    var r0 = PLATEAU.r + 150 * (fbm(x * 0.003 + 4, z * 0.003 - 2, 3) - 0.5) * 2;
    return ss(r0 + 24, r0 - 18, d);
  }
  function duneAmp(x, z) {
    var east = ss(150, 900, x + z * 0.35);        // the Ember Sea: tall dunes to the east
    var south = ss(300, 1000, z - x * 0.2) * 0.6;
    return 3 + 20 * Math.max(east, south) + 6 * fbm(x * 0.0018 + 11, z * 0.0018, 3);
  }
  function dunes(x, z) {
    var w1 = (fbm(x * 0.0021, z * 0.0021, 3) - 0.5) * 140, w2 = (fbm(x * 0.006 + 9, z * 0.006 - 3, 2) - 0.5) * 30;
    var wx = x + w1 + w2, wz = z + w1 * 0.6;
    function train(u) { var f = u - Math.floor(u); if (f < 0.74) { var s = f / 0.74; return 1 - Math.pow(1 - s, 1.7); } var t = (1 - f) / 0.26; return Math.pow(t, 1.35); }
    var a = duneAmp(x, z);
    var u1 = (wx * 0.94 + wz * 0.34) / 110 + fbm(z * 0.004, x * 0.004, 2) * 1.2;
    var u2 = (wx * 0.80 - wz * 0.60) / 46 + fbm(z * 0.01 + 3, x * 0.01, 2) * 0.8;
    var mod = 0.55 + 0.45 * fbm(x * 0.004 + 31, z * 0.004 + 7, 2);
    return a * (train(u1) * mod + train(u2) * 0.28 * (1 - mod * 0.5)) + fbm(x * 0.01, z * 0.01, 3) * 2.5;
  }
  function plateauH(x, z) {
    var t = 34 + fbm(x * 0.006 + 2, z * 0.006 - 5, 4) * 26;
    var step = 5.5, k = Math.floor(t / step), f = t / step - k;
    t = (k + ss(0.72, 1.0, f)) * step;                    // terraces with steep risers
    // rifts: the shattering. two crack networks
    var n1 = fbm(x * 0.0042 + 50, z * 0.0042 + 20, 3), n2 = fbm(x * 0.0075 - 30, z * 0.0075 + 9, 2);
    var r1 = Math.abs(n1 - 0.5), r2 = Math.abs(n2 - 0.5);
    var rift = Math.max(ss(0.04, 0.012, r1), ss(0.03, 0.01, r2) * 0.7);
    return t - rift * 30;
  }
  function hillsH(x, z) {
    var dx = x - HILLS.x, dz = z - HILLS.z, d = Math.sqrt(dx * dx + dz * dz);
    var m = ss(HILLS.r, HILLS.r * 0.4, d + (fbm(x * 0.005, z * 0.005, 2) - 0.5) * 120);
    var r = 1 - Math.abs(fbm(x * 0.007 + 7, z * 0.007 + 1, 4) * 2 - 1);
    return m * (r * r * 34 + 4);
  }
  function mesaH(x, z) {
    var h = 0;
    for (var i = 0; i < MESAS.length; i++) {
      var M = MESAS[i], dx = x - M.x, dz = z - M.z, d2 = dx * dx + dz * dz, lim = M.r + 70;
      if (d2 > lim * lim) continue;
      var a = Math.atan2(dz, dx), d = Math.sqrt(d2) + (noise(Math.cos(a) * 2.2 + i * 7, Math.sin(a) * 2.2) - 0.5) * M.r * 0.35 + (noise(x * 0.06, z * 0.06) - 0.5) * 4;
      var core = ss(M.r + 5, M.r - 3, d), talus = ss(M.r + 60, M.r + 2, d);
      var top = M.h + (fbm(x * 0.03, z * 0.03, 2) - 0.5) * 3;
      var v = Math.max(core * top, talus * talus * M.h * 0.42);
      if (core > 0.01 && core < 0.99) { var band = Math.floor(v / 4.5); v = lerp(v, band * 4.5 + 2, 0.25); }
      h = Math.max(h, v);
    }
    for (var j = 0; j < RAMPS.length; j++) {
      var R = RAMPS[j], ex = R.bx - R.ax, ez = R.bz - R.az, L2 = ex * ex + ez * ez;
      var t = ((x - R.ax) * ex + (z - R.az) * ez) / L2; if (t < -0.27 || t > 1.05) continue;
      t = Math.max(-0.22, Math.min(1, t));                 // runs on across the rim, so that no gap is left before the mesa top
      var px = R.ax + ex * t - x, pz = R.az + ez * t - z, dd = Math.sqrt(px * px + pz * pz);
      var band2 = ss(R.w + 4, R.w, dd);
      if (band2 > 0) h = Math.max(h, lerp(R.top, 1, Math.pow(Math.max(0, t), 1.15)) * band2 + h * (1 - band2) * 0);
    }
    return h;
  }
  function edgeH(x, z) {
    var d = Math.max(Math.abs(x), Math.abs(z));
    return ss(1020, 1200, d) * (70 + fbm(x * 0.01, z * 0.01, 2) * 40);
  }
  function rawH(x, z) {
    var pm = plateauMask(x, z);
    var h = dunes(x, z);
    if (pm > 0) h = lerp(h, Math.max(plateauH(x, z), h * 0.4), pm);
    h = Math.max(h, hillsH(x, z) + h * 0.3);
    var m = mesaH(x, z); if (m > h) h = m;
    // Glass Basin: a dead-flat salt pan
    var bx = x - BASIN.x, bz = z - BASIN.z, bd = Math.sqrt(bx * bx + bz * bz) + (fbm(x * 0.01, z * 0.01, 2) - 0.5) * 70;
    var bm = ss(BASIN.r + 40, BASIN.r - 30, bd); if (bm > 0) h = lerp(h, -2 + noise(x * 0.05, z * 0.05) * 0.2, bm);
    return h + edgeH(x, z);
  }
  /* settlements and ruins sit on levelled ground */
  var FLAT = [];
  Object.keys(P).forEach(function (k) { var p = P[k]; if (k === 'basin') return; FLAT.push({ x: p.x, z: p.z, r: p.r, k: k }); });
  FLAT.forEach(function (f) {
    var s = 0, n = 0; for (var a = 0; a < 6.28; a += 0.8) for (var rr = 0; rr <= f.r * 0.7; rr += f.r * 0.35) { s += rawH(f.x + Math.cos(a) * rr, f.z + Math.sin(a) * rr); n++; }
    f.lvl = s / n; if (f.k === 'kesh') f.lvl = MESAS[0].h; if (f.k === 'obs') f.lvl = MESAS[1].h;
    if (f.k === 'ashwell') f.lvl = Math.min(f.lvl, 4);
    P[f.k].y = f.lvl;
  });
  POOLS.forEach(function (p) { p.lvl = P[p.place].y - (p.basin ? 0.3 : 0.7); });
  function flatH(x, z, h) {
    for (var i = 0; i < FLAT.length; i++) {
      var f = FLAT[i], dx = x - f.x, dz = z - f.z, d2 = dx * dx + dz * dz, lim = f.r + 70;
      if (d2 > lim * lim) continue;
      var d = Math.sqrt(d2), w = ss(f.r + 60, f.r * 0.85, d);
      // ruins keep a little sand drift and buried relief
      var lv = f.lvl + (f.k === 'varesh' || f.k === 'colonnade' || f.k === 'spire' ? (fbm(x * 0.03, z * 0.03, 2) - 0.5) * 3 : 0);
      h = lerp(h, lv, w);
    }
    for (var j = 0; j < POOLS.length; j++) {
      var p = POOLS[j]; if (p.well) continue;
      var px = x - p.x, pz = z - p.z, pd = Math.sqrt(px * px + pz * pz);
      if (pd < p.r + 12) { var bowl = ss(p.r + 10, p.r * 0.4, pd + (noise(x * 0.2, z * 0.2) - 0.5) * 4); h = lerp(h, p.lvl - (p.basin ? 1.2 : 2.6), bowl); }
    }
    return h;
  }
  SE.height = function (x, z) { return flatH(x, z, rawH(x, z)); };
  /* ground cache for gameplay (a hot path for collision): quantised to 0.5 m and bilinear */
  var cache = new Map();
  function cached(ix, iz) { var key = ix * 100000 + iz; var v = cache.get(key); if (v === undefined) { v = SE.height(ix * 0.5, iz * 0.5); if (cache.size > 60000) cache.clear(); cache.set(key, v); } return v; }
  SE.ground = function (x, z) {
    var fx = x * 2, fz = z * 2, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
    var a = cached(ix, iz), b = cached(ix + 1, iz), c = cached(ix, iz + 1), d = cached(ix + 1, iz + 1);
    return lerp(lerp(a, b, tx), lerp(c, d, tx), tz);
  };
  SE.normal = function (x, z, out) { var e = 0.8; out = out || new THREE.Vector3(); out.set(SE.ground(x - e, z) - SE.ground(x + e, z), 2 * e, SE.ground(x, z - e) - SE.ground(x, z + e)).normalize(); return out; };
  SE.water = function (x, z) { for (var i = 0; i < POOLS.length; i++) { var p = POOLS[i], dx = x - p.x, dz = z - p.z; if (!p.well && dx * dx + dz * dz < (p.r + 2) * (p.r + 2) && SE.ground(x, z) < p.lvl) return p; } return null; };
  /* masks for the shader: rock, salt, wet */
  function masks(x, z, h) {
    var rock = plateauMask(x, z) * 0.85;
    var hm = hillsH(x, z); if (hm > 3) rock = Math.max(rock, ss(3, 12, hm));
    var mh = mesaH(x, z); if (mh > 2) rock = Math.max(rock, ss(2, 10, mh) * (mh >= h - 0.5 ? 1 : 0.4));
    var ed = edgeH(x, z); if (ed > 20) rock = Math.max(rock, ss(20, 60, ed) * 0.6);
    var bx = x - BASIN.x, bz = z - BASIN.z, bd = Math.sqrt(bx * bx + bz * bz) + (fbm(x * 0.01, z * 0.01, 2) - 0.5) * 70;
    var salt = ss(BASIN.r + 10, BASIN.r - 40, bd);
    var wet = 0;
    for (var j = 0; j < POOLS.length; j++) { var p = POOLS[j], px = x - p.x, pz = z - p.z, pd = Math.sqrt(px * px + pz * pz); wet = Math.max(wet, ss(p.r + 14, p.r + 1, pd)); }
    // settlements: packed earth, less ripple
    var packed = 0;
    for (var i = 0; i < FLAT.length; i++) { var f = FLAT[i], dx = x - f.x, dz = z - f.z; var d = Math.sqrt(dx * dx + dz * dz); if (f.k !== 'varesh' && f.k !== 'colonnade' && f.k !== 'spire') packed = Math.max(packed, ss(f.r + 10, f.r * 0.6, d)); }
    return [rock, salt, Math.max(wet, packed * 0.35)];
  }
  SE.isRocky = function (x, z) { return masks(x, z, SE.ground(x, z))[0] > 0.5; };

  /* ---------------------------------------------------------------- terrain material */
  function terrainMaterial() {
    var m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
    m.extensions = { derivatives: true }; m.userData.noSurface = true;
    var L = SE.Scan.L, uni = { uTime: { value: 0 }, uWind: { value: SE.WIND.clone() }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uGlint: { value: 1 } };
    m.onBeforeCompile = function (sh) {
      Object.assign(sh.uniforms, uni); SE.share(sh);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 tm; varying vec3 vWP; varying vec3 vTM; varying vec3 vWN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = transformed; vTM = tm; vWN = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + SE.HEAD + 'varying vec3 vWP; varying vec3 vTM; varying vec3 vWN; uniform float uTime; uniform vec2 uWind; uniform vec3 uSunV; uniform float uGlint;')
        .replace('#include <color_fragment>', [
          'vec3 wN = normalize(vWN), dN = vec3(0.0); vec2 wp = vWP.xz; float dist = length(vViewPosition); vec3 dX = dFdx(vWP), dY = dFdy(vWP);',
          'vec4 nA = texture2D(tN, wp*0.0021), nB = texture2D(tN, wp*0.017 + nA.xy*0.05), nC = texture2D(tN, wp*0.11);',
          'float slope = 1.0 - clamp(wN.y, 0.0, 1.0), near = 1.0 - smoothstep(60.0, 170.0, dist); vec2 seSh = seShade(vWP); float ro = 1.0; vec3 q; vec2 b; float r;',
          // what the ground is made of here
          'float rockA = clamp(vTM.x*smoothstep(0.10, 0.30, slope + (nB.r - 0.5)*0.22) + vTM.x*smoothstep(0.60, 0.74, nB.g)*0.9*smoothstep(0.3, 0.9, vTM.x) + smoothstep(0.27, 0.42, slope + (nB.r - 0.5)*0.12), 0.0, 1.0);',
          'float packA = clamp(vTM.z*2.4 - 0.05 + (nB.b - 0.5)*0.5, 0.0, 1.0)*step(0.02, vTM.z), wet = smoothstep(0.55, 1.0, vTM.z), saltA = smoothstep(0.35, 0.65, vTM.y + (nB.g - 0.5)*0.3);',
          'rockA = smoothstep(0.35, 0.65, rockA + (nC.b - 0.5)*0.5*step(0.01, rockA)*step(rockA, 0.99)); rockA *= 1.0 - saltA;',
          // sand: ripples across the wind on the flats and windward slopes, smooth grain on slip faces, coarse dark grains in the troughs
          'vec3 sand = seLin4(vColor.rgb), cs = vec3(1.0); float sandW = 1.0 - rockA;',
          'if (sandW > 0.01) {',
          '  vec2 ru = vec2(dot(wp, vec2(-uWind.y, uWind.x)), dot(wp, uWind)), rx = vec2(dot(dX.xz, vec2(-uWind.y, uWind.x)), dot(dX.xz, uWind)), ry = vec2(dot(dY.xz, vec2(-uWind.y, uWind.x)), dot(dY.xz, uWind));',
          '  float lee = smoothstep(0.10, 0.24, slope)*smoothstep(0.0, 0.25, dot(wN.xz, uWind)/max(0.05, length(wN.xz))); float rip = (1.0 - lee)*(1.0 - packA)*(1.0 - saltA)*smoothstep(0.3, 0.16, slope)*smoothstep(0.22, 0.5, nB.r + nA.g*0.25);',
          '  vec3 c0 = vec3(1.0); vec2 n0 = vec2(0.0); float rA = 1.0;',
          '  if (rip < 0.98 && packA < 0.98 && saltA < 0.98) { seTex(' + L.sand + ', wp, dX.xz, dY.xz, c0, b, rA); n0 = b*0.8; }',
          '  dN = vec3(n0.x, 0.0, n0.y); cs = c0; ro = rA;',
          '  if (rip > 0.02) { float ripA = 0.45 + 0.55*smoothstep(0.32, 0.62, nB.g*0.6 + nA.b*0.4); ripA *= 1.0 - 0.45*smoothstep(12.0, 60.0, length(vViewPosition)); seTex(' + L.ripple + ', ru + (texture2D(tN, wp*0.0045, 5.6).xy - 0.5)*2.6, rx, ry, q, b, r); vec3 rn = vec3(-uWind.y*b.x + uWind.x*b.y, 0.0, uWind.x*b.x + uWind.y*b.y); vec3 q2; vec2 b2; float rB; seTex(' + L.ripple + ', ru*0.137 + nB.zw*0.3, rx*0.137, ry*0.137, q2, b2, rB);',
          '    vec3 rn2 = vec3(-uWind.y*b2.x + uWind.x*b2.y, 0.0, uWind.x*b2.x + uWind.y*b2.y); cs = mix(cs, q*mix(vec3(1.0), q2, 0.10), rip*ripA); dN = mix(dN, (rn*0.9 + rn2*0.10)*ripA, rip); ro = mix(ro, r, rip); }',
          '  if (packA > 0.02) { seTex(' + L.pack + ', wp, dX.xz, dY.xz, q, b, r); cs = mix(cs, q*vec3(0.80, 0.76, 0.72), packA); dN = mix(dN, vec3(b.x, 0.0, b.y)*1.1, packA); ro = mix(ro, r, packA); }',
          '  if (saltA > 0.02) { seTex(' + L.salt + ', wp*0.55, dX.xz*0.55, dY.xz*0.55, q, b, r); sand = mix(sand, vec3(0.50, 0.465, 0.415)*(0.70 + nB.g*0.44), saltA); cs = mix(cs, mix(vec3(1.0), q, 0.8), saltA); dN = mix(dN, vec3(b.x, 0.0, b.y), saltA); ro = mix(ro, 0.82, saltA); }',
          '  sand *= (0.80 + nA.r*0.24 + nB.r*0.16)*mix(vec3(1.0), vec3(1.07, 0.96, 0.86), nA.b*0.8);',
          '  sand *= 1.0 - lee*0.06; sand = mix(sand, sand*vec3(0.34, 0.30, 0.27), wet); ro = mix(ro, 0.42, wet*wet);',
          '}',
          'vec3 base = sand*cs;',
          // rock: scanned cliff on the faces, cracked desert pavement on the tops, bands of cream, ochre and rust by height
          'if (rockA > 0.01) {',
          '  vec3 an = abs(wN); vec3 w3 = pow(an, vec3(5.0)); w3 /= w3.x + w3.y + w3.z; w3 = max(vec3(0.0), w3 - 0.1); w3 /= w3.x + w3.y + w3.z; vec3 rc = vec3(0.0), rn = vec3(0.0); float rr = 0.0;',
          '  if (w3.x > 0.0) { seTex(' + L.cliff + ', vWP.zy, dX.zy, dY.zy, q, b, r); rc += q*w3.x; rr += r*w3.x; rn += vec3(0.0, b.y, b.x)*w3.x; }',
          '  if (w3.z > 0.0) { seTex(' + L.cliff + ', vWP.xy, dX.xy, dY.xy, q, b, r); rc += q*w3.z; rr += r*w3.z; rn += vec3(b.x, b.y, 0.0)*w3.z; }',
          '  if (w3.y > 0.0) { seTex(' + L.rock + ', wp, dX.xz, dY.xz, q, b, r); rc += q*w3.y; rr += r*w3.y; rn += vec3(b.x, 0.0, b.y)*w3.y; }',
          '  if (dist > 70.0) { vec3 q3; vec2 b3; vec3 rf = vec3(0.0); float f = smoothstep(70.0, 160.0, dist); vec2 u3 = an.x > an.z ? vWP.zy : vWP.xy; vec2 x3 = an.x > an.z ? dX.zy : dX.xy, y3 = an.x > an.z ? dY.zy : dY.xy; seTex(' + L.cliff + ', u3*0.19, x3*0.19, y3*0.19, q3, b3, r); rc = mix(rc, rc*mix(vec3(1.0), q3, 0.9), f*(1.0 - w3.y)); rn += (an.x > an.z ? vec3(0.0, b3.y, b3.x) : vec3(b3.x, b3.y, 0.0))*f*0.9*(1.0 - w3.y); }',
          '  vec3 rk = seStrata(vWP, 1.0 - w3.y);',
          '  base = mix(base, rk*rc, rockA); dN = mix(dN, rn*1.25, rockA); ro = mix(ro, 0.75 + rr*0.25, rockA);',
          '  float dust = rockA*smoothstep(0.80, 0.97, wN.y + (nC.g - 0.5)*0.2)*smoothstep(0.35, 0.62, nB.b + nC.r*0.3); base = mix(base, sand, dust*0.8);',
          '}',
          'diffuseColor.rgb = base; dN *= mix(0.25, 1.0, near);'
        ].join('\n'))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(0.94*ro, 0.2, 1.0);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix*vec4(normalize(wN + dN), 0.0)).xyz);')
        .replace('#include <emissivemap_fragment>', [
          // quartz grains that catch the sun as you move
          'if (near > 0.5 && dist < 26.0 && uGlint > 0.05) { vec2 gp = vWP.xz*42.0, gc = floor(gp); float gh = fract(sin(dot(gc, vec2(127.1, 311.7)))*43758.5453), g2 = fract(gh*917.3 + dot(cameraPosition, vec3(0.31, 0.17, 0.23))); float g = step(0.985, gh)*smoothstep(0.93, 1.0, g2)*smoothstep(0.5, 0.15, length(fract(gp) - 0.5))*smoothstep(26.0, 6.0, dist);',
          '  totalEmissiveRadiance += vec3(1.0, 0.86, 0.62)*g*uGlint*(1.0 - rockA)*(1.0 - wet)*seSh.x*1.6; }'
        ].join('\n'))
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= seSh.x; reflectedLight.directSpecular *= seSh.x; reflectedLight.indirectDiffuse *= seSh.y; reflectedLight.indirectSpecular *= seSh.y;');
    };
    m.customProgramCacheKey = function () { return 'se-terrain2'; };
    m.userData.u = uni;
    return m;
  }

  /* ---------------------------------------------------------------- chunks */
  var CH = 200, NCH = SE.SIZE / CH, HI = 100, MID = 40, LO = 20;
  function sandColor(x, z, out) {
    var east = ss(-200, 900, x + z * 0.3), pale = ss(400, -900, x), n = fbm(x * 0.004 + 3, z * 0.004, 3);
    out.r = lerp(0.735, 0.72, east) * (0.94 + n * 0.1); out.g = lerp(0.575, 0.48, east) * (0.94 + n * 0.08); out.b = lerp(0.415, 0.315, east) * (0.95 + n * 0.06);
    out.r = lerp(out.r, 0.8, pale * 0.3); out.g = lerp(out.g, 0.64, pale * 0.3); out.b = lerp(out.b, 0.44, pale * 0.3);
    return out;
  }
  /* A chunk is built a few rows at a time so that a new one never holds up a frame.
     chunkJob(cx, cz, n) -> { run(ms): true when finished, geo } */
  var INDEX = {};
  function chunkIndex(n) {
    if (INDEX[n]) return INDEX[n];
    var V = n + 3, idx = new Uint16Array((V - 1) * (V - 1) * 6), k = 0;
    for (var y = 0; y < V - 1; y++) for (var x = 0; x < V - 1; x++) { var a = y * V + x, b = a + 1, c = a + V, d = c + 1; idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d; }
    return INDEX[n] = idx;
  }
  function chunkJob(cx, cz, n) {
    var x0 = -SE.HALF + cx * CH, z0 = -SE.HALF + cz * CH, step = CH / n, G = n + 3, V = n + 3, count = V * V;
    var hs = new Float32Array(G * G);                   // heights with a 1-sample apron for normals
    var pos = new Float32Array(count * 3), nor = new Int16Array(count * 4), col = new Uint8Array(count * 4), tm = new Uint8Array(count * 4);
    var c = { r: 0, g: 0, b: 0 }, nv = new THREE.Vector3(), row = 0, lo = 1e9, hi = -1e9;
    var job = { cx: cx, cz: cz, n: n, geo: null };
    job.run = function (ms) {
      var end = performance.now() + (ms || 1e9);
      while (row < G * 2) {
        if (row < G) for (var i = 0; i < G; i++) { var h0 = hs[row * G + i] = SE.height(x0 + (i - 1) * step, z0 + (row - 1) * step); if (h0 < lo) lo = h0; if (h0 > hi) hi = h0; }
        else {
          var b = row - G;
          for (var a = 0; a < V; a++) {
            var ia = Math.max(0, Math.min(n, a - 1)), ib = Math.max(0, Math.min(n, b - 1)), skirt = a === 0 || b === 0 || a === V - 1 || b === V - 1;
            var x = x0 + ia * step, z = z0 + ib * step, gi = (ib + 1) * G + (ia + 1), h = hs[gi], q = b * V + a, k = q * 3, k4 = q * 4;
            pos[k] = x; pos[k + 1] = h - (skirt ? step * 0.8 + 2 : 0); pos[k + 2] = z;
            nv.set(hs[gi - 1] - hs[gi + 1], 2 * step, hs[gi - G] - hs[gi + G]).normalize();
            nor[k4] = nv.x * 32767; nor[k4 + 1] = nv.y * 32767; nor[k4 + 2] = nv.z * 32767;
            sandColor(x, z, c); col[k4] = c.r * 255; col[k4 + 1] = c.g * 255; col[k4 + 2] = c.b * 255;
            var mk = masks(x, z, h); tm[k4] = mk[0] * 255; tm[k4 + 1] = mk[1] * 255; tm[k4 + 2] = mk[2] * 255;
          }
        }
        row++; if (row < G * 2 && performance.now() > end) return false;
      }
      var g = job.geo = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
      g.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('tm', new THREE.BufferAttribute(tm, 4, true));
      g.setIndex(new THREE.BufferAttribute(chunkIndex(n), 1));
      var y0 = lo - step * 0.8 - 2; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + CH / 2, (y0 + hi) / 2, z0 + CH / 2), Math.hypot(CH / 2, CH / 2, (hi - y0) / 2)); g.boundingBox = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x0 + CH, hi, z0 + CH));
      return true;
    };
    return job;
  }
  function buildChunk(cx, cz, n) { var j = chunkJob(cx, cz, n); j.run(); return j.geo; }

  /* ---------------------------------------------------------------- build */
  SE.buildLand = function (c) {
    var scene = c.scene, land = { chunks: [] };
    var mat = land.mat = terrainMaterial();
    var r = K.rng(1234);
    for (var cz = 0; cz < NCH; cz++) for (var cx = 0; cx < NCH; cx++) {
      var mesh = new THREE.Mesh(buildChunk(cx, cz, LO), mat); mesh.receiveShadow = true; mesh.castShadow = false;
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      scene.add(mesh);
      land.chunks.push({ cx: cx, cz: cz, x: -SE.HALF + (cx + 0.5) * CH, z: -SE.HALF + (cz + 0.5) * CH, mesh: mesh, geo: [mesh.geometry, null, null], lod: 0 });
    }
    // the coarse height map behind the desert's own shadows, read back from the far chunks
    var CN = NCH * LO, coarse = new Float32Array(CN * CN);
    land.chunks.forEach(function (ch) { var p = ch.geo[0].attributes.position, V = LO + 3; for (var j = 0; j < LO; j++) for (var i = 0; i < LO; i++) { var a = (j + 1) * V + i + 1; coarse[(ch.cz * LO + j) * CN + ch.cx * LO + i] = (p.getY(a) + p.getY(a + 1) + p.getY(a + V) + p.getY(a + V + 1)) / 4; } });
    land.coarse = coarse; land.coarseN = CN;
    // detail: 2 m steps around the player, 5 m out to the middle distance, 10 m beyond. New chunks are built over several frames.
    var steep = land.chunks.map(function (ch) { return MESAS.some(function (M) { return Math.abs(M.x - ch.x) < M.r + 118 && Math.abs(M.z - ch.z) < M.r + 118; }); });
    var job = null, RING = [[0, 0], [540, 680], [135, 210]], STEPS = [LO, MID, HI], frameN = 0;
    land.updateLOD = function (px, pz, ms) {
      if (!job && ms !== undefined && (frameN++ & 7)) return false;
      var best = null, bd = 1e9, bl = 0;
      land.chunks.forEach(function (ch, ci) {
        var far = steep[ci] ? 1.7 : 1, dx = Math.max(0, Math.abs(px - ch.x) - CH / 2), dz = Math.max(0, Math.abs(pz - ch.z) - CH / 2), d = Math.sqrt(dx * dx + dz * dz);
        var want = d < RING[2][ch.lod === 2 ? 1 : 0] ? 2 : d < RING[1][ch.lod >= 1 ? 1 : 0] * far ? 1 : 0, have = want; ch.want = want;
        while (!ch.geo[have]) have--;
        if (want && !ch.geo[want]) { var pr = d + (want === 2 ? 0 : 150); if (pr < bd) { bd = pr; best = ch; bl = want; } if (ch.geo[ch.lod]) have = ch.lod; }
        if (have !== ch.lod) { ch.lod = have; ch.mesh.geometry = ch.geo[have]; }
        for (var l = 1; l < 3; l++) if (ch.geo[l] && ch.lod !== l && d > RING[l][1] * (l === 1 ? far : 1) + 160) { ch.geo[l].dispose(); ch.geo[l] = null; }
      });
      if (!job && best) { job = chunkJob(best.cx, best.cz, bl === 1 && steep[land.chunks.indexOf(best)] ? 80 : STEPS[bl]); job.ch = best; job.lod = bl; }
      if (job && job.run(ms)) { job.ch.geo[job.lod] = job.geo; if (job.ch.want >= job.lod) { job.ch.lod = job.lod; job.ch.mesh.geometry = job.geo; } job = null; return true; }
      return !!job;
    };
    land.warmLOD = function (px, pz) { for (var i = 0; i < 160 && land.updateLOD(px, pz); i++); };

    /* ---- water: clear and sandy at the edge, deep green further in; small wind ripples that blend away with distance */
    var waterMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.09, metalness: 0.0, transparent: true, opacity: 1, envMapIntensity: 1.0 });
    var wu = { uTime: { value: 0 } };
    waterMat.extensions = { derivatives: true };
    waterMat.onBeforeCompile = function (sh) {
      SE.share(sh); sh.uniforms.uTime = wu.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float deep; varying float vDeep; varying vec3 vWW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeep = deep; vWW = (modelMatrix*vec4(transformed,1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', ['#include <common>', SE.HEAD, 'varying vec3 vWW; varying float vDeep; uniform float uTime;',
        'float wh(vec2 p){ vec2 a = p*0.031 + uTime*vec2(0.0042, 0.0021), b = mat2(0.8, 0.6, -0.6, 0.8)*p*0.067 - uTime*vec2(0.0035, 0.0061); return texture2D(tN, a).a + texture2D(tN, b).a*0.55 + texture2D(tN, p*0.012 + uTime*0.002).b*0.6; }'].join('\n'))
        .replace('#include <color_fragment>', ['#include <color_fragment>', 'float wd = clamp(vDeep, 0.0, 3.0); vec3 wv = normalize(cameraPosition - vWW); float path = wd*(1.0 + 0.6*(1.0 - wv.y)); vec3 keep = exp(-path*vec3(2.1, 0.85, 1.0));',
          'diffuseColor.rgb = mix(vec3(0.012, 0.060, 0.056), vec3(0.20, 0.23, 0.15), keep); float still = texture2D(tN, vWW.xz*0.018 + uTime*0.0015).g;'].join('\n'))
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float e = 0.12; vec2 p = vWW.xz; float h0 = wh(p), k = 0.055*(0.35 + still*1.1)*smoothstep(0.0, 0.25, vDeep); normal = normalize((viewMatrix*vec4(normalize(vec3(-(wh(p + vec2(e, 0.0)) - h0)/e*k, 1.0, -(wh(p + vec2(0.0, e)) - h0)/e*k)), 0.0)).xyz); }')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = 0.07 + 0.16*smoothstep(12.0, 120.0, length(vViewPosition));')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float fres = 0.02 + 0.98*pow(1.0 - max(dot(normalize(vViewPosition), normal), 0.0), 5.0); diffuseColor.a = max(1.0 - keep.g*0.9, fres)*smoothstep(0.0, 0.10, vDeep); }')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nvec2 wsh = seShade(vWW); reflectedLight.directDiffuse *= wsh.x; reflectedLight.directSpecular *= wsh.x;');
    };
    land.waterU = wu;
    POOLS.forEach(function (p) {
      if (p.well) return;
      var R = p.basin ? p.r + 0.2 : p.r + 6, g = new THREE.RingBufferGeometry(0.001, R, 72, p.basin ? 3 : 26); g.rotateX(-PI / 2);
      var q = g.attributes.position, dp = new Float32Array(q.count); for (var i = 0; i < q.count; i++) dp[i] = p.basin ? 0.8 : Math.min(p.lvl - SE.height(p.x + q.getX(i), p.z + q.getZ(i)), p.place === 'ashwell' ? (p.r + 2.2 - Math.hypot(q.getX(i), q.getZ(i))) * 0.4 : 9);
      g.setAttribute('deep', new THREE.BufferAttribute(dp, 1));
      var w = new THREE.Mesh(g, waterMat); w.position.set(p.x, p.lvl, p.z); w.renderOrder = 2; w.receiveShadow = true; scene.add(w);
    });

    // stones, trees, bushes and grass
    SE.nearPlace = nearPlace;
    SE.dress(scene, land, { masks: masks, ramps: RAMPS, hills: HILLS, pools: POOLS, plateau: plateauMask, amp: duneAmp, dune: function (x, z) { return ss(150, 900, x + z * 0.35); } });
    return land;
  };
  function nearPlace(x, z, k) { for (var key in P) { var p = P[key], dx = x - p.x, dz = z - p.z, rr = (p.r + 20) * k; if (key !== 'basin' && dx * dx + dz * dz < rr * rr) return true; } return false; }
  SE.nearPlace = nearPlace;

  /* ---------------------------------------------------------------- sky: twin suns, day, weather */
  SE.Sky = function (c, look, land) {
    var scene = c.scene, cam = c.camera;
    var sky = { t: 0.3, day: 1, night: 0, weather: 'clear', storm: 0, haze: 0.15, wTimer: 300 + Math.random() * 240, sunDir: new THREE.Vector3(), heat: 0, DAY: 1080 };
    // the companion sun, Sef, and the light of the broken moon
    var sefLight = new THREE.DirectionalLight(0xffc0a0, 0.3); scene.add(sefLight); scene.add(sefLight.target);
    /* the one light that casts shadows is the sun by day and the moon by night: the moon throws shadows too, and the
       number of lights never changes (a change makes every surface's shader new: a long freeze) */
    var moonCol = new THREE.Color(0x9ab4ff), moonUp = false, lu0 = look.update, lm = new THREE.Matrix4(), li = new THREE.Matrix4(), lc = new THREE.Vector3(), lf = new THREE.Vector3(), O3 = new THREE.Vector3(), UP3 = new THREE.Vector3(0, 1, 0);
    look.update = function () {
      var r = lu0.apply(this, arguments), L = look.sunLight; L.visible = true; if (!moonUp) return r;
      cam.getWorldDirection(lf).setY(0); if (lf.lengthSq() < 1e-6) lf.set(0, 0, -1); lf.normalize(); lc.copy(cam.position).addScaledVector(lf, look.range * 0.45);
      var tx = look.range * 2 / L.shadow.mapSize.x; lm.lookAt(moonDir, O3, UP3); lc.applyMatrix4(li.copy(lm).invert()); lc.x = Math.round(lc.x / tx) * tx; lc.y = Math.round(lc.y / tx) * tx; lc.applyMatrix4(lm);
      L.target.position.copy(lc); L.position.copy(lc).addScaledVector(moonDir, look.range * 3); L.target.updateMatrixWorld(); return r;
    };
    var sefDir = new THREE.Vector3(), moonDir = new THREE.Vector3(), sunCol = new THREE.Color(), stormCol = new THREE.Color(0.62, 0.3, 0.12), duskC = new THREE.Color(0.62, 0.27, 0.15), fogC = new THREE.Color();
    var su = SE.skyShader(look.sky.material), shade = SE.Shade(c.stage.renderer, land.coarse, land.coarseN, SE.SIZE), moonM = SE.brokenMoon(scene);
    // weather particles: blowing sand streams + storm wall
    var dust = K.Particles(scene, 2600, { normal: true, map: dustTex() });
    var devils = [];
    function spawnDevil() { var a = Math.random() * 6.28, d = 60 + Math.random() * 120; devils.push({ x: cam.position.x + Math.cos(a) * d, z: cam.position.z + Math.sin(a) * d, life: 14 + Math.random() * 10, a: 0, vx: SE.WIND.x * 2, vz: SE.WIND.y * 2 }); }
    var wind = K.audio.loop({ type: 'bandpass', freq: 420, q: 0.6, vol: 0.18, lfo: 0.13 });
    var gust = K.audio.loop({ type: 'highpass', freq: 2400, q: 0.3, vol: 0.06, lfo: 0.31 });

    sky.update = function (dt) {
      sky.t = (sky.t + dt / sky.DAY) % 1;
      var a = (sky.t - 0.25) * PI * 2;                     // 0.25 = sunrise, 0.5 = noon, 0.75 = sunset
      var el = Math.sin(a), az = Math.cos(a);
      sky.sunDir.set(az * 0.92, el, 0.38).normalize();
      var a2 = a - 0.32; sefDir.set(Math.cos(a2) * 0.88, Math.sin(a2) * 0.92, 0.48).normalize();
      sky.day = ss(-0.12, 0.22, sky.sunDir.y); sky.night = 1 - ss(-0.2, 0.05, Math.max(sky.sunDir.y, sefDir.y));
      // weather state machine
      sky.wTimer -= dt;
      if (sky.wTimer <= 0) {
        if (sky.weather === 'clear') { sky.weather = 'haze'; sky.wTimer = 70 + Math.random() * 40; if (sky.onWeather) sky.onWeather('haze'); }
        else if (sky.weather === 'haze') { sky.weather = Math.random() < 0.7 ? 'storm' : 'clear'; sky.wTimer = sky.weather === 'storm' ? 100 + Math.random() * 60 : 360 + Math.random() * 300; if (sky.onWeather) sky.onWeather(sky.weather); }
        else { sky.weather = 'clear'; sky.wTimer = 420 + Math.random() * 360; if (sky.onWeather) sky.onWeather('clear'); }
      }
      var tStorm = sky.weather === 'storm' ? 1 : 0, tHaze = sky.weather === 'haze' ? 0.55 : sky.weather === 'storm' ? 1 : 0.12;
      sky.storm += (tStorm - sky.storm) * Math.min(1, dt * 0.12); sky.haze += (tHaze - sky.haze) * Math.min(1, dt * 0.15);
      var st = sky.storm;
      // sun + light colour through the day
      var warm = 1 - ss(0.02, 0.42, sky.sunDir.y), low = 1 - ss(-0.02, 0.14, sky.sunDir.y);
      sunCol.setRGB(1, lerp(0.90, 0.60, warm) - low * 0.16, lerp(0.76, 0.27, warm) - low * 0.13).lerp(stormCol, st * 0.6);
      SE.uniforms.uSunV.value.copy(sky.sunDir).transformDirection(cam.matrixWorldInverse); SE.uniforms.uSunL.value.copy(SE.linC(sunCol)).multiplyScalar(lerp(4.6, 3.4, warm) * ss(-0.06, 0.12, sky.sunDir.y) * (1 - st * 0.72));
      SE.dustLight.value = 0.10 + 0.90 * sky.day;
      SE.uniforms.uNite.value = 1.5 * ss(0.03, -0.1, sky.sunDir.y) || 0;
      moonUp = sky.sunDir.y < -0.06;
      if (moonUp) look.setSun([sky.sunDir.x, sky.sunDir.y, sky.sunDir.z], 0.62 * ss(0.06, 0.16, -sky.sunDir.y) * (1 - st * 0.7), moonCol);
      else look.setSun([sky.sunDir.x, sky.sunDir.y, sky.sunDir.z], lerp(4.6, 3.4, warm) * ss(-0.06, 0.12, sky.sunDir.y) * (1 - st * 0.72), sunCol);
      look.sunLight.visible = true;
      if (look.hemi) { look.hemi.color.setRGB(lerp(0.36, 0.8, st), lerp(0.52, 0.5, st), lerp(1.0, 0.26, st)); look.hemi.groundColor.setRGB(0.62, 0.36, 0.18); look.hemi.intensity = 0.26 * sky.day + 0.05 + sky.night * 0.12; }
      su.uHaze.value = Math.min(1, sky.haze * 0.8 + st * 0.5); su.uStorm.value = st; su.uSef.value.copy(sefDir); su.uDay.value = sky.day; su.uNightK.value = sky.night;
      // the air: dust-gold by day, rose at the ends of it, blue-black at night
      var fd = Math.max(sky.day, 0.0); fogC.setRGB(lerp(0.60, 0.50, st), lerp(0.47, 0.27, st), lerp(0.36, 0.11, st)).lerp(duskC, warm * (1 - st) * 0.6).multiplyScalar(fd); fogC.r += 0.007; fogC.g += 0.010; fogC.b += 0.019;
      look.setFog({ density: 0.00055 + sky.haze * 0.0016 + st * 0.024, color: fogC, height: 0, falloff: lerp(0.011, 0.004, st) });
      var cp = cam.position;
      sefLight.intensity = (sky.indoors ? 0 : 0.55) * ss(-0.05, 0.2, sefDir.y) * (1 - st * 0.8); sefLight.position.copy(cp).addScaledVector(sefDir, 200); sefLight.target.position.copy(cp);
      // the broken moon rises opposite
      moonDir.set(-sky.sunDir.x * 0.9, -sky.sunDir.y * 0.55 + 0.30, -0.62).normalize(); moonM.place(cp, moonDir, sky.sunDir, (0.13 + sky.night * 0.87) * (1 - st) * (1 - sky.haze * 0.5));
      shade.update(!moonUp ? sky.sunDir : moonDir);
      // heat: highest at noon, nothing at night, worse on the sand than in town
      sky.heat = Math.max(0, sky.sunDir.y) * (1 - st * 0.5);
      // terrain + vegetation uniforms
      var tu = land.mat.userData.u; tu.uTime.value += dt; tu.uSunV.value.copy(sky.sunDir).transformDirection(cam.matrixWorldInverse); tu.uGlint.value = sky.day * (1 - st);
      land.sway.forEach(function (m) { m.userData.u.uTime.value += dt * (1 + st * 2); m.userData.u.uWindS.value = 1 + st * 2.5 + sky.haze; });
      land.waterU.uTime.value += dt;
      // sand in the air
      var n = Math.floor((3 + st * 70 + sky.haze * 6) * dt * 60 * 0.25);
      for (var i = 0; i < n; i++) {
        var ang = Math.random() * 6.28, d = 4 + Math.random() * (st > 0.3 ? 30 : 60);
        var x = cp.x + Math.cos(ang) * d - SE.WIND.x * 20, z = cp.z + Math.sin(ang) * d - SE.WIND.y * 20, gy = SE.ground(x, z);
        var y = gy + Math.random() * (st > 0.3 ? 14 : 1.2), sp = 9 + st * 16 + Math.random() * 6;
        dust.spawn(x, y, z, SE.WIND.x * sp, Math.random() * 0.6, SE.WIND.y * sp, st > 0.3 ? 0x8a4e22 : 0xb88a56, 2 + Math.random() * 2, (st > 0.3 ? 2.6 : 0.5) + Math.random() * 1.2, -0.05, 0.1);
      }
      // dust devils
      if (sky.day > 0.5 && st < 0.2 && devils.length < 2 && Math.random() < dt * 0.04) spawnDevil();
      for (var j = devils.length - 1; j >= 0; j--) {
        var dv = devils[j]; dv.life -= dt; dv.x += dv.vx * dt; dv.z += dv.vz * dt; dv.a += dt * 7; if (dv.life <= 0) { devils.splice(j, 1); continue; }
        var gy2 = SE.ground(dv.x, dv.z), k = Math.min(1, dv.life / 3);
        for (var q = 0; q < 4; q++) { var hh = Math.random() * 18, rr = 0.6 + hh * 0.18, aa = dv.a + Math.random() * 6.28; dust.spawn(dv.x + Math.cos(aa) * rr, gy2 + hh, dv.z + Math.sin(aa) * rr, -Math.sin(aa) * 6, 2.5, Math.cos(aa) * 6, 0xd8b080, 1.2 * k, 0.8 + hh * 0.08, -0.4, 0.4); }
      }
      dust.update(dt, c.stage.height * 0.9);
      // wind audio
      wind.set(0.35 + st * 1.6 + sky.haze * 0.4, 300 + st * 500); gust.set(0.15 + st * 1.2, 2000 + st * 1500);
      // heat shimmer strength
      sky.shimmer = sky.heat * (1 - sky.haze * 0.6);
    };
    sky.clock = function () { var h = (sky.t * 24 + 0) % 24; var hh = Math.floor(h), mm = Math.floor((h - hh) * 60); return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm; };
    sky.devils = devils;
    return sky;
  };
  function discTex() { return K.canvasTex(64, 64, function (g) { var r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.42, 'rgba(255,255,255,1)'); r.addColorStop(0.5, 'rgba(255,240,230,0.5)'); r.addColorStop(1, 'rgba(255,220,200,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }); }
  function moonTex() { return K.canvasTex(128, 128, function (g) { g.fillStyle = '#e8eef8'; g.beginPath(); g.arc(64, 64, 40, 0, 7); g.fill(); var r = K.rng(3); for (var i = 0; i < 14; i++) { g.fillStyle = 'rgba(120,130,150,' + (0.15 + r() * 0.2) + ')'; g.beginPath(); g.arc(40 + r() * 48, 40 + r() * 48, 3 + r() * 9, 0, 7); g.fill(); } g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.beginPath(); g.arc(84, 54, 38, 0, 7); g.fill(); }); }
  function dustTex() { return K.canvasTex(64, 64, function (g) { var r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,0.55)'); r.addColorStop(0.5, 'rgba(255,255,255,0.2)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }); }

  /* ---------------------------------------------------------------- heat shimmer: a final screen pass */
  SE.Shimmer = function (stage) {
    var pass = new THREE.ShaderPass({
      uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAmt: { value: 0 }, uHorizon: { value: 0.5 }, uStorm: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: [
        'uniform sampler2D tDiffuse; uniform float uTime, uAmt, uHorizon, uStorm; varying vec2 vUv;',
        'void main(){',
        '  float band = exp(-pow((vUv.y - uHorizon)*9.0, 2.0)) * uAmt;',
        '  vec2 off = vec2(sin(vUv.y*220.0 + uTime*7.0) + sin(vUv.y*130.0 - uTime*4.3 + vUv.x*20.0)*0.6, sin(vUv.x*90.0 + uTime*5.0)*0.4) * 0.00022 * band;',
        '  vec3 c = texture2D(tDiffuse, vUv + off).rgb;',
        '  c += vec3(0.12,0.06,0.0) * band * 0.3;',
        '  gl_FragColor = vec4(c, 1.0);',
        '}'
      ].join('\n')
    });
    stage.composer.addPass(pass);
    return pass;
  };
})();
