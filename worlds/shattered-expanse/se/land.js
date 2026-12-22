/* =====================================================================================
   SHATTERED EXPANSE · the land. 2.4 km of desert: wind-shaped dune seas, the cracked Shattered Plateau with its
   rifts, flat-topped mesas, the Redstone hills, the white Glass Basin salt flat, oases with real water.
   Chunked terrain (12 x 12 chunks, two levels of detail, skirts), a sand shader with wind ripples, glints and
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
      var t = ((x - R.ax) * ex + (z - R.az) * ez) / L2; if (t < -0.05 || t > 1.05) continue;
      t = Math.max(0, Math.min(1, t));
      var px = R.ax + ex * t - x, pz = R.az + ez * t - z, dd = Math.sqrt(px * px + pz * pz);
      var band2 = ss(R.w + 4, R.w, dd);
      if (band2 > 0) h = Math.max(h, lerp(R.top, 1, Math.pow(t, 1.15)) * band2 + h * (1 - band2) * 0);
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
  var TERRAIN_FRAG = [
    'varying vec3 vWP; varying vec3 vTM; uniform float uTime; uniform vec2 uWind; uniform vec3 uSunV; uniform float uGlint;',
    'float th(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }',
    'float tn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(th(i),th(i+vec2(1.0,0.0)),f.x), mix(th(i+vec2(0.0,1.0)),th(i+vec2(1.0,1.0)),f.x), f.y); }',
    'float tf(vec2 p){ return tn(p)*0.5 + tn(p*2.03+7.1)*0.25 + tn(p*4.07+3.3)*0.125 + tn(p*8.1+1.3)*0.0625; }',
    'float tvor(vec2 p){ vec2 i=floor(p), f=fract(p); float d1=8.0, d2=8.0; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 o=vec2(th(i+g),th(i+g+17.0)); vec2 r=g+o-f; float d=dot(r,r); if(d<d1){d2=d1;d1=d;} else if(d<d2) d2=d; } return sqrt(d2)-sqrt(d1); }'
  ].join('\n');

  function terrainMaterial() {
    var m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
    m.extensions = { derivatives: true };
    var uni = { uTime: { value: 0 }, uWind: { value: SE.WIND.clone() }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uGlint: { value: 1 } };
    m.onBeforeCompile = function (sh) {
      Object.assign(sh.uniforms, uni);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 tm; varying vec3 vWP; varying vec3 vTM;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix*vec4(transformed,1.0)).xyz; vTM = tm;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + TERRAIN_FRAG)
        .replace('#include <color_fragment>', [
          '#include <color_fragment>',
          'vec3 wN = normalize(cross(dFdx(vWP), dFdy(vWP)));',            // true geometric normal in world space
          'float slope = 1.0 - clamp(wN.y, 0.0, 1.0);',
          'float dist = length(vViewPosition);',
          'float near = 1.0 - smoothstep(30.0, 90.0, dist);',
          'vec2 wp = vWP.xz;',
          // sand: ripples run across the wind, warped by noise; slip faces (steep, lee side) stay smooth
          'float warp = tn(wp*0.08)*5.0 + tn(wp*0.3)*1.2;',
          'float rc = dot(wp, uWind)/0.3 + warp + tn(wp*1.7)*0.8;',
          'float rf = fract(rc); float rip = rf < 0.72 ? rf/0.72 : (1.0-rf)/0.28; rip = rip*rip;',
          'float rc2 = dot(wp, uWind)/3.1 + tn(wp*0.02)*6.0; float rip2 = 0.5+0.5*sin(rc2*6.2832);',
          'float ripMask = smoothstep(0.42, 0.18, slope) * (1.0 - vTM.y) * (1.0 - vTM.z*0.6) * smoothstep(0.25, 0.7, tf(wp*0.06 + 5.0));',
          'float macro = tf(wp*0.012); float mid = tf(wp*0.09);',
          'vec3 sand = diffuseColor.rgb * (0.84 + macro*0.28 + mid*0.08);',
          'sand *= 1.0 - (1.0-rip)*0.03*ripMask*near;',
          'float lee = smoothstep(0.25, 0.55, slope);',
          'sand = mix(sand, sand*vec3(1.05,0.98,0.92), lee*0.5);',
          // wet sand at the oases, packed earth in town
          'sand = mix(sand, sand*vec3(0.55,0.5,0.46), vTM.z*smoothstep(0.6,1.0,vTM.z));',
          // rock: horizontal strata with fractures and desert varnish
          'float bandN = tn(vec2(wp.x*0.01+wp.y*0.006, vWP.y*0.25));',
          'float band = sin(vWP.y*1.35 + bandN*5.0)*0.5+0.5; float fine = tn(vec2((wp.x+wp.y)*0.3, vWP.y*7.0));',
          'float crk = 1.0 - smoothstep(0.0, 0.07, tvor(vec2(wp.x+wp.y*0.5, vWP.y*1.4)*0.32));',
          'vec3 rockC = mix(vec3(0.46,0.27,0.18), vec3(0.72,0.5,0.34), band) * (0.8 + fine*0.25) * (1.0 - crk*0.35);',
          'rockC = mix(rockC, rockC*vec3(0.55,0.45,0.42), smoothstep(0.6,0.85,tn(vec2(wp.x*0.4, vWP.y*0.12)))*0.6);',
          'float rockAmt = clamp(vTM.x * smoothstep(0.18, 0.42, slope + tf(wp*0.05)*0.15) + smoothstep(0.62, 0.8, slope)*0.85, 0.0, 1.0);',
          // salt crust: white plates with raised polygon ridges
          'float poly = tvor(wp*0.45); float ridge = 1.0 - smoothstep(0.0, 0.08, poly);',
          'vec3 saltC = vec3(0.93,0.91,0.88) * (0.88 + tn(wp*0.6)*0.12) * (1.0 - ridge*0.12) + vec3(0.02,0.0,-0.02)*macro;',
          'vec3 baseC = mix(sand, saltC, vTM.y);',
          'diffuseColor.rgb = mix(baseC, rockC, rockAmt);',
          'float tH = mix(mix(rip*0.6*ripMask + rip2*0.25*ripMask + mid*0.2, ridge*0.7 + tn(wp*3.0)*0.2, vTM.y), band*0.3 + fine*0.4 - crk*0.6 + tf(wp*0.7)*0.3, rockAmt);',
          'float tRough = mix(0.95, 0.88, rockAmt) - vTM.z*0.25;'
        ].join('\n'))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = tRough;')
        .replace('#include <normal_fragment_maps>', [
          '#include <normal_fragment_maps>',
          '{ float bump = mix(0.014, 0.12, rockAmt) * (0.25 + 0.75*near) * (1.0 - smoothstep(120.0, 260.0, dist)*0.8);',
          '  float sH = tH * bump; vec2 dH = vec2(dFdx(sH), dFdy(sH));',
          '  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 R1 = cross(sy, normal), R2 = cross(normal, sx); float det = dot(sx, R1);',
          '  vec3 grad = sign(det) * (dH.x * R1 + dH.y * R2); normal = normalize(abs(det) * normal - grad); }'
        ].join('\n'))
        .replace('#include <emissivemap_fragment>', [
          '#include <emissivemap_fragment>',
          // sand glints: tiny quartz facets that catch the sun as you move
          '{ vec2 gc = floor(vWP.xz*28.0); float gh = th(gc + floor(cameraPosition.xz*1.6 + cameraPosition.y)*0.37);',
          '  float g = step(0.996, gh) * near * (1.0 - rockAmt) * uGlint * (1.0 - vTM.z);',
          '  vec3 vd = normalize(vViewPosition); float sunFacing = max(0.0, dot(reflect(-vd, normal), uSunV));',
          '  totalEmissiveRadiance += vec3(1.0,0.95,0.85) * g * (0.4 + pow(sunFacing, 6.0)*6.0); }'
        ].join('\n'));
    };
    m.customProgramCacheKey = function () { return 'se-terrain'; };
    m.userData.u = uni;
    return m;
  }

  /* ---------------------------------------------------------------- chunks */
  var CH = 200, NCH = SE.SIZE / CH, HI = 80, LO = 20;
  function sandColor(x, z, out) {
    var east = ss(-200, 900, x + z * 0.3), pale = ss(400, -900, x), n = fbm(x * 0.004 + 3, z * 0.004, 3);
    out.r = lerp(0.78, 0.74, east) * (0.94 + n * 0.1); out.g = lerp(0.56, 0.44, east) * (0.94 + n * 0.08); out.b = lerp(0.34, 0.25, east) * (0.95 + n * 0.06);
    out.r = lerp(out.r, 0.8, pale * 0.3); out.g = lerp(out.g, 0.64, pale * 0.3); out.b = lerp(out.b, 0.44, pale * 0.3);
    return out;
  }
  function buildChunk(cx, cz, n) {
    var x0 = -SE.HALF + cx * CH, z0 = -SE.HALF + cz * CH, step = CH / n, G = n + 3;
    var hs = new Float32Array((n + 3) * (n + 3));       // heights with a 1-sample apron for normals
    for (var j = 0; j < G; j++) for (var i = 0; i < G; i++) hs[j * G + i] = SE.height(x0 + (i - 1) * step, z0 + (j - 1) * step);
    var V = (n + 1) + 2, count = V * V;                  // +skirt ring
    var pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3), tm = new Float32Array(count * 3);
    var c = { r: 0, g: 0, b: 0 }, nv = new THREE.Vector3();
    for (var b = 0; b < V; b++) for (var a = 0; a < V; a++) {
      var ia = Math.max(0, Math.min(n, a - 1)), ib = Math.max(0, Math.min(n, b - 1)), skirt = a === 0 || b === 0 || a === V - 1 || b === V - 1;
      var x = x0 + ia * step, z = z0 + ib * step, gi = (ib + 1) * G + (ia + 1), h = hs[gi];
      var k = (b * V + a) * 3;
      pos[k] = x; pos[k + 1] = h - (skirt ? step * 0.8 + 2 : 0); pos[k + 2] = z;
      nv.set(hs[gi - 1] - hs[gi + 1], 2 * step, hs[gi - G] - hs[gi + G]).normalize();
      nor[k] = nv.x; nor[k + 1] = nv.y; nor[k + 2] = nv.z;
      sandColor(x, z, c); col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
      var mk = masks(x, z, h); tm[k] = mk[0]; tm[k + 1] = mk[1]; tm[k + 2] = mk[2];
    }
    var idx = [];
    for (var y = 0; y < V - 1; y++) for (var x2 = 0; x2 < V - 1; x2++) {
      var i0 = y * V + x2, i1 = i0 + 1, i2 = i0 + V, i3 = i2 + 1;
      idx.push(i0, i2, i1, i1, i2, i3);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('tm', new THREE.BufferAttribute(tm, 3));
    g.setIndex(idx); g.computeBoundingSphere();
    return g;
  }

  /* ---------------------------------------------------------------- vegetation & rocks geometry */
  function leafTex() {
    return K.canvasTex(256, 512, function (g, w, h) {
      g.clearRect(0, 0, w, h);
      // a palm frond: central rachis with pinnate leaflets drooping outward
      g.strokeStyle = '#6a6a32'; g.lineWidth = 6; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 0); g.stroke();
      for (var i = 0; i < 46; i++) {
        var y = h - 12 - i * (h - 20) / 46, L = (w * 0.47) * Math.sin(Math.min(1, (i + 3) / 40) * PI * 0.92) + 6;
        for (var s = -1; s <= 1; s += 2) {
          var gr = g.createLinearGradient(w / 2, y, w / 2 + s * L, y + 30);
          gr.addColorStop(0, i % 3 ? '#4f7a2c' : '#5a8434'); gr.addColorStop(1, i % 4 ? '#8a9a48' : '#7a8a3c');
          g.fillStyle = gr; g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + s * L * 0.5, y - 6, w / 2 + s * L, y + 26 + L * 0.1);
          g.quadraticCurveTo(w / 2 + s * L * 0.5, y + 6, w / 2, y + 5); g.fill();
        }
      }
    });
  }
  function scrubTex() {
    return K.canvasTex(256, 256, function (g, w, h) {
      g.clearRect(0, 0, w, h);
      var r = K.rng(5);
      for (var i = 0; i < 90; i++) {
        var x = w * (0.15 + r() * 0.7), a = (r() - 0.5) * 1.6, L = h * (0.4 + r() * 0.55);
        g.strokeStyle = r() < 0.5 ? '#7a6a48' : '#94845a'; g.lineWidth = 1 + r() * 2;
        g.beginPath(); g.moveTo(w / 2 + (x - w / 2) * 0.2, h); g.quadraticCurveTo(x, h - L * 0.5, x + Math.sin(a) * L * 0.5, h - L); g.stroke();
        if (r() < 0.5) { g.fillStyle = ['#7d8a54', '#8a9460', '#a0965a', '#6c7a48'][i % 4]; for (var k = 0; k < 6; k++) { g.beginPath(); g.ellipse(x + Math.sin(a) * L * (0.2 + k * 0.06) + (r() - 0.5) * 18, h - L * (0.5 + k * 0.08), 5 + r() * 6, 3 + r() * 3, r() * 3, 0, 7); g.fill(); } }
      }
    });
  }
  function swayMaterial(tex, o) {
    o = o || {};
    var m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, metalness: 0 });
    var u = { uTime: { value: 0 }, uWindS: { value: 1 } };
    m.onBeforeCompile = function (sh) {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWindS;')
        .replace('#include <begin_vertex>', [
          '#include <begin_vertex>',
          '{ vec3 ip = vec3(0.0);',
          '#ifdef USE_INSTANCING', ' ip = instanceMatrix[3].xyz;', '#endif',
          '  float ph = ip.x*0.13 + ip.z*0.17; float hgt = max(0.0, transformed.y - ' + (o.base || 0).toFixed(2) + ');',
          '  float k = hgt*hgt*' + (o.amp || 0.004).toFixed(4) + '*uWindS;',
          '  transformed.x += (sin(uTime*1.3 + ph) * 0.6 + sin(uTime*3.7 + ph*2.0 + transformed.z) * 0.25 + 0.7) * k * 0.94;',
          '  transformed.z += (sin(uTime*1.1 + ph) * 0.6 + 0.3) * k * 0.34;',
          '  transformed.y += sin(uTime*2.3 + ph + transformed.x*0.5) * k * 0.25; }'
        ].join('\n'));
    };
    m.userData.u = u;
    return m;
  }
  /* a date palm: curved ringed trunk, crown of drooping fronds, date clusters */
  function palmGeo(seed) {
    var r = K.rng(seed), H = 7 + r() * 6, lean = (r() - 0.5) * 0.5, lean2 = (r() - 0.5) * 0.4;
    var pts = []; for (var i = 0; i <= 10; i++) { var t = i / 10; pts.push(new THREE.Vector3(Math.sin(lean) * H * t * t * 0.8, H * t, Math.sin(lean2) * H * t * t * 0.8)); }
    var curve = new THREE.CatmullRomCurve3(pts);
    var trunk = new THREE.TubeGeometry(curve, 28, 0.24, 9, false);
    // ring scars: bulge radius along the tube
    var p = trunk.attributes.position, v = new THREE.Vector3(), cpt = new THREE.Vector3();
    for (var k = 0; k < p.count; k++) {
      var seg = Math.floor(k / 10) / 28; curve.getPoint(seg, cpt); v.fromBufferAttribute(p, k).sub(cpt);
      var ring = 1 + 0.12 * Math.pow(Math.abs(Math.sin(seg * H * 6.5)), 4) + (1 - seg) * 0.35 * Math.pow(1 - seg, 3);
      v.multiplyScalar(ring); p.setXYZ(k, cpt.x + v.x, cpt.y + v.y, cpt.z + v.z);
    }
    trunk.computeVertexNormals();
    var top = curve.getPoint(1);
    var fronds = [], n = 13 + Math.floor(r() * 5);
    for (var f = 0; f < n; f++) {
      var az = f / n * PI * 2 + r() * 0.3, up = f % 3 === 0 ? 0.55 : (r() * 0.4 - 0.1), L = 3.6 + r() * 1.6, W = 1.5;
      var gF = new THREE.PlaneGeometry(W, L, 1, 8); gF.translate(0, L / 2, 0);
      var fp = gF.attributes.position;
      for (var q = 0; q < fp.count; q++) {
        var y = fp.getY(q), t = y / L, x = fp.getX(q);
        // arch up then droop, with a V fold along the rachis
        var ang = up - t * t * 1.9; var yy = Math.sin(PI / 2 - (PI / 2 - ang) * 1) * 0;
        fp.setXYZ(q, x, Math.sin(ang) * y * 0.9 - t * t * L * 0.55 + Math.abs(x) * 0.25, Math.cos(ang) * y);
        void yy;
      }
      gF.rotateY(az); gF.translate(top.x, top.y, top.z); gF.computeVertexNormals();
      fronds.push(gF);
    }
    // date clusters
    var dates = [];
    for (var d = 0; d < 3; d++) { var dg = new THREE.SphereGeometry(0.32, 7, 6); var dp = dg.attributes.position; for (var e = 0; e < dp.count; e++) { var yy2 = dp.getY(e); dp.setY(e, yy2 * 1.6); dp.setX(e, dp.getX(e) * (1 + (noise(e * 0.7, d) - 0.5) * 0.5)); } var a2 = d * 2.1 + r(); dg.translate(top.x + Math.cos(a2) * 0.4, top.y - 0.7, top.z + Math.sin(a2) * 0.4); dg.computeVertexNormals(); dates.push({ geo: dg, color: d % 2 ? 0xb8662a : 0xd8902e, surf: SE.S.HIDE }); }
    return { trunk: SE.surfMerge([{ geo: trunk, color: 0x8a6a4a, surf: SE.S.WOOD }].concat(dates)), fronds: mergeGeos(fronds) };
  }
  function mergeGeos(list) { var items = list.map(function (g) { return { geo: g }; }); var m = K.merge(items); m.deleteAttribute('color'); m.deleteAttribute('emissive'); return m; }
  /* flat-crowned desert acacia */
  function acaciaGeo(seed) {
    var r = K.rng(seed), wood = [], leaves = [];
    function branch(p, dir, len, rad, depth) {
      var end = p.clone().addScaledVector(dir, len);
      var mid = p.clone().lerp(end, 0.5).add(new THREE.Vector3((r() - 0.5) * len * 0.2, 0, (r() - 0.5) * len * 0.2));
      var c = new THREE.QuadraticBezierCurve3(p, mid, end);
      wood.push({ geo: new THREE.TubeGeometry(c, 6, rad, 6, false), color: 0x5a4a3a, surf: SE.S.WOOD });
      if (depth <= 0) { for (var l = 0; l < 3; l++) { var lg = new THREE.PlaneGeometry(2.6 + r(), 2.2 + r(), 2, 2); lg.rotateX(-PI / 2 + (r() - 0.5) * 0.3); lg.rotateY(r() * 6); lg.translate(end.x + (r() - 0.5) * 1.5, end.y + (r() - 0.3) * 0.5, end.z + (r() - 0.5) * 1.5); leaves.push(lg); } return; }
      var k = 2 + (r() < 0.5 ? 1 : 0);
      for (var i = 0; i < k; i++) {
        var nd = dir.clone().add(new THREE.Vector3((r() - 0.5) * 1.4, 0.15 + r() * 0.3, (r() - 0.5) * 1.4)).normalize();
        nd.y = Math.max(0.15, nd.y * (depth > 1 ? 1 : 0.5)); nd.normalize();
        branch(end, nd, len * (0.62 + r() * 0.2), rad * 0.6, depth - 1);
      }
    }
    branch(new THREE.Vector3(0, -0.4, 0), new THREE.Vector3((r() - 0.5) * 0.3, 1, (r() - 0.5) * 0.3).normalize(), 2.6 + r(), 0.26, 3);
    return { wood: SE.surfMerge(wood), leaves: mergeGeos(leaves) };
  }
  function canopyTex() {
    return K.canvasTex(256, 256, function (g, w, h) {
      g.clearRect(0, 0, w, h); var r = K.rng(9);
      for (var i = 0; i < 520; i++) { var a = r() * 6.28, d = Math.sqrt(r()) * w * 0.46; g.fillStyle = ['#56702e', '#6a8038', '#4a6028', '#7c8a44'][i % 4]; g.beginPath(); g.ellipse(w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, 4 + r() * 5, 2 + r() * 2, r() * 3, 0, 7); g.fill(); }
    });
  }
  /* boulders: displaced icospheres with flattened bedding planes */
  function rockGeo(seed, flat) {
    var r = K.rng(seed), g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, v = new THREE.Vector3();
    var sx = 0.8 + r() * 0.8, sy = (0.45 + r() * 0.5) * (flat || 1), sz = 0.8 + r() * 0.6, o = r() * 100;
    for (var i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      var n = noise(v.x * 1.6 + o, v.z * 1.6 + v.y * 1.3) * 0.38 + noise(v.x * 4 + o, v.y * 4 - v.z * 2) * 0.12;
      v.multiplyScalar(1 + n - 0.2);
      if (v.y > 0.45) v.y = 0.45 + (v.y - 0.45) * 0.3;                  // bedding plane: flat-ish tops
      v.y = v.y < -0.2 ? -0.2 + (v.y + 0.2) * 0.4 : v.y;
      p.setXYZ(i, v.x * sx, v.y * sy, v.z * sz);
    }
    g = g.toNonIndexed(); g.computeVertexNormals();
    return g;
  }

  /* ---------------------------------------------------------------- build */
  SE.buildLand = function (c) {
    var scene = c.scene, land = { chunks: [] };
    var mat = land.mat = terrainMaterial();
    var r = K.rng(1234);
    for (var cz = 0; cz < NCH; cz++) for (var cx = 0; cx < NCH; cx++) {
      var mesh = new THREE.Mesh(buildChunk(cx, cz, LO), mat); mesh.receiveShadow = true; mesh.castShadow = false;
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      scene.add(mesh);
      land.chunks.push({ cx: cx, cz: cz, x: -SE.HALF + (cx + 0.5) * CH, z: -SE.HALF + (cz + 0.5) * CH, mesh: mesh, lo: mesh.geometry, hi: null, lod: 0 });
    }
    // detail level management: build hi-res chunks near the player (one per frame)
    land.updateLOD = function (px, pz, budget) {
      var best = null, bd = 1e9;
      land.chunks.forEach(function (ch) {
        var dx = Math.max(0, Math.abs(px - ch.x) - CH / 2), dz = Math.max(0, Math.abs(pz - ch.z) - CH / 2), d = Math.sqrt(dx * dx + dz * dz);
        var want = d < 150 ? 1 : 0;
        if (want && !ch.hi) { if (d < bd) { bd = d; best = ch; } }
        else if (want && ch.lod === 0) { ch.mesh.geometry = ch.hi; ch.lod = 1; }
        else if (!want && ch.lod === 1 && d > 230) { ch.mesh.geometry = ch.lo; ch.lod = 0; }
      });
      if (best && budget !== 0) { best.hi = buildChunk(best.cx, best.cz, HI); best.mesh.geometry = best.hi; best.lod = 1; }
      // keep memory sane: drop far hi-res geometry
      land.chunks.forEach(function (ch) { if (ch.hi && ch.lod === 0) { var dx = px - ch.x, dz = pz - ch.z; if (dx * dx + dz * dz > 600 * 600) { ch.hi.dispose(); ch.hi = null; } } });
    };
    land.warmLOD = function (px, pz) { for (var i = 0; i < 9; i++) land.updateLOD(px, pz); };

    /* ---- water: oasis pools with sky reflections, ripples and caustic-bright shallows */
    var waterMat = new THREE.MeshStandardMaterial({ color: 0x1d5560, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.86, envMapIntensity: 1.4 });
    var wu = { uTime: { value: 0 } };
    waterMat.extensions = { derivatives: true };
    waterMat.onBeforeCompile = function (sh) {
      sh.uniforms.uTime = wu.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWW = (modelMatrix*vec4(transformed,1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWW; uniform float uTime;\nfloat wh(vec2 p){ return sin(p.x*1.7+uTime*1.3)*0.5 + sin(p.y*2.3-uTime*1.1)*0.5 + sin((p.x+p.y)*3.1+uTime*2.1)*0.25 + sin((p.x-p.y)*5.3-uTime*2.7)*0.15; }')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float e = 0.05; vec2 p = vWW.xz; float h0 = wh(p); vec3 nW = normalize(vec3(-(wh(p+vec2(e,0.0))-h0)/e*0.04, 1.0, -(wh(p+vec2(0.0,e))-h0)/e*0.04)); normal = normalize((viewMatrix*vec4(nW,0.0)).xyz); }')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ vec3 vd = normalize(vViewPosition); float fres = pow(1.0 - max(dot(vd, normal), 0.0), 4.0); diffuseColor.a = mix(0.72, 0.98, fres); }');
    };
    land.waterU = wu;
    POOLS.forEach(function (p) {
      if (p.well) return;
      var g = new THREE.CircleGeometry(p.r + 6, 48); g.rotateX(-PI / 2);
      var w = new THREE.Mesh(g, waterMat); w.position.set(p.x, p.lvl, p.z); w.renderOrder = 2; scene.add(w);
    });

    /* ---- vegetation: palms by the water, acacias in the interdune flats, scrub everywhere it can hold on */
    var palmT = leafTex(), frondMat = swayMaterial(palmT, { amp: 0.012, base: 6 }), trunkMat = SE.buildMat({ roughness: 0.9 });
    var palmV = [palmGeo(11), palmGeo(23), palmGeo(37)];
    var palmSpots = [];
    function palmRing(cx, cz, r0, r1, n, seed) { var rr = K.rng(seed); for (var i = 0; i < n; i++) { var a = rr() * PI * 2, d = r0 + rr() * (r1 - r0); palmSpots.push([cx + Math.cos(a) * d, cz + Math.sin(a) * d, rr()]); } }
    palmRing(POOLS[0].x, POOLS[0].z, POOLS[0].r + 3, POOLS[0].r + 28, 34, 3);
    palmRing(POOLS[2].x, POOLS[2].z, POOLS[2].r + 2, POOLS[2].r + 16, 14, 4);
    palmRing(P.meridan.x, P.meridan.z, 10, 26, 10, 5);
    palmRing(P.kettle.x, P.kettle.z, 6, 34, 9, 6);
    // the green belt of irrigated gardens east of Ashwell
    for (var gi = 0; gi < 26; gi++) palmSpots.push([P.ashwell.x + 70 + (gi % 6) * 9 + r() * 3, P.ashwell.z - 20 + Math.floor(gi / 6) * 10 + r() * 3, r()]);
    land.palmSpots = palmSpots;
    palmV.forEach(function (pv, vi) {
      var list = palmSpots.filter(function (s, i) { return i % 3 === vi; });
      var tr = new THREE.InstancedMesh(pv.trunk, trunkMat, list.length), fr = new THREE.InstancedMesh(pv.fronds, frondMat, list.length);
      var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      list.forEach(function (s, i) { var y = SE.ground(s[0], s[1]) - 0.3; e.set(0, s[2] * 6.28, 0); q.setFromEuler(e); var sc = 0.85 + s[2] * 0.35; m4.compose(new THREE.Vector3(s[0], y, s[1]), q, new THREE.Vector3(sc, sc, sc)); tr.setMatrixAt(i, m4); fr.setMatrixAt(i, m4); });
      tr.castShadow = fr.castShadow = true; tr.receiveShadow = fr.receiveShadow = true;
      scene.add(tr); scene.add(fr);
    });
    land.sway = [frondMat];
    // acacias
    var cTex = canopyTex(), canopyMat = swayMaterial(cTex, { amp: 0.004, base: 2 }); canopyMat.alphaTest = 0.5;
    var acV = [acaciaGeo(3), acaciaGeo(8), acaciaGeo(14)], acSpots = [];
    for (var t = 0; t < 900 && acSpots.length < 140; t++) {
      var ax = (r() - 0.5) * 2100, az = (r() - 0.5) * 2100, ah = SE.ground(ax, az);
      if (plateauMask(ax, az) > 0.3 || ss(150, 900, ax + az * 0.35) > 0.6) continue;
      var nn = SE.normal(ax, az); if (nn.y < 0.95) continue;
      if (nearPlace(ax, az, 1.0)) continue;
      acSpots.push([ax, ah, az, r()]);
    }
    acV.forEach(function (av, vi) {
      var list = acSpots.filter(function (s, i) { return i % 3 === vi; });
      var wd = new THREE.InstancedMesh(av.wood, trunkMat, list.length), lv = new THREE.InstancedMesh(av.leaves, canopyMat, list.length);
      var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      list.forEach(function (s, i) { e.set(0, s[3] * 6.28, 0); q.setFromEuler(e); var sc = 1.2 + s[3] * 0.8; m4.compose(new THREE.Vector3(s[0], s[1], s[2]), q, new THREE.Vector3(sc, sc * 0.85, sc)); wd.setMatrixAt(i, m4); lv.setMatrixAt(i, m4); });
      wd.castShadow = lv.castShadow = true; scene.add(wd); scene.add(lv);
    });
    land.sway.push(canopyMat);
    land.trees = acSpots;

    // scrub: a big pool of positions, only the ones near the camera are drawn
    var scrubMat = swayMaterial(scrubTex(), { amp: 0.06, base: 0 }); scrubMat.alphaTest = 0.4;
    var sg = []; for (var sI = 0; sI < 3; sI++) { var pg = new THREE.PlaneGeometry(1.4, 1.1); pg.translate(0, 0.5, 0); pg.rotateY(sI * PI / 3); sg.push(pg); }
    var scrubGeo = mergeGeos(sg);
    var SC = 12000, scrubPos = new Float32Array(SC * 4), scN = 0;
    for (var s2 = 0; s2 < SC * 3 && scN < SC; s2++) {
      var sx = (r() - 0.5) * 2200, sz = (r() - 0.5) * 2200;
      var dm = duneAmp(sx, sz); if (r() < dm / 30) continue;           // tall dunes: almost bare
      if (plateauMask(sx, sz) > 0.5 && r() < 0.7) continue;
      var bxx = sx - BASIN.x, bzz = sz - BASIN.z; if (bxx * bxx + bzz * bzz < 170 * 170) continue;
      var sh = SE.height(sx, sz);
      scrubPos[scN * 4] = sx; scrubPos[scN * 4 + 1] = sh; scrubPos[scN * 4 + 2] = sz; scrubPos[scN * 4 + 3] = 0.5 + r() * 0.9; scN++;
    }
    var SMAX = 1600, scrub = new THREE.InstancedMesh(scrubGeo, scrubMat, SMAX); scrub.frustumCulled = false; scrub.count = 0; scene.add(scrub);
    land.sway.push(scrubMat);
    var lastScrub = new THREE.Vector2(1e9, 1e9);
    land.updateScrub = function (px, pz) {
      if (lastScrub.distanceTo(new THREE.Vector2(px, pz)) < 12) return; lastScrub.set(px, pz);
      var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), n = 0, R2 = 170 * 170;
      for (var i = 0; i < scN && n < SMAX; i++) {
        var dx = scrubPos[i * 4] - px, dz = scrubPos[i * 4 + 2] - pz; if (dx * dx + dz * dz > R2) continue;
        var s = scrubPos[i * 4 + 3]; e.set(0, i * 2.4, 0); q.setFromEuler(e);
        m4.compose(new THREE.Vector3(scrubPos[i * 4], scrubPos[i * 4 + 1] - 0.05, scrubPos[i * 4 + 2]), q, new THREE.Vector3(s, s * (0.7 + (i % 5) * 0.12), s));
        scrub.setMatrixAt(n++, m4);
      }
      scrub.count = n; scrub.instanceMatrix.needsUpdate = true;
    };

    // boulders + hoodoo stacks
    var rockMat = SE.surface(new THREE.MeshStandardMaterial({ color: 0xa8704a, roughness: 0.92 }), { id: SE.S.ROCK, bump: 2.2, fade: 90 });
    var rockV = [rockGeo(1), rockGeo(2), rockGeo(3, 0.6), rockGeo(4)];
    var rockSpots = land.rocks = [];
    for (var b = 0; b < 4000 && rockSpots.length < 700; b++) {
      var rx = (r() - 0.5) * 2250, rz = (r() - 0.5) * 2250, rm = masks(rx, rz, 0)[0];
      if (r() > rm * 0.9 + 0.06) continue;
      if (nearPlace(rx, rz, 0.9)) continue;
      var rs = 0.6 + Math.pow(r(), 3) * 6;
      rockSpots.push({ x: rx, y: SE.height(rx, rz) - rs * 0.25, z: rz, s: rs, v: Math.floor(r() * 4), a: r() * 6.28 });
    }
    // hoodoos: wind-carved pillars of stacked stones
    for (var hdi = 0; hdi < 40; hdi++) {
      var hx = HILLS.x + (r() - 0.5) * 460, hz = HILLS.z + (r() - 0.5) * 460; if (nearPlace(hx, hz, 1)) continue;
      var hy = SE.height(hx, hz), hsz = 2.5 + r() * 2.5;
      for (var st = 0; st < 3 + Math.floor(r() * 3); st++) { rockSpots.push({ x: hx + (r() - 0.5) * 0.6, y: hy + st * hsz * 0.62, z: hz + (r() - 0.5) * 0.6, s: hsz * (1 - st * 0.12) * (st === 0 ? 1.2 : 1), v: 2, a: r() * 6.28 }); hy += 0.2; }
    }
    rockV.forEach(function (rg, vi) {
      var list = rockSpots.filter(function (s) { return s.v === vi; });
      var im = new THREE.InstancedMesh(rg, rockMat, list.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      list.forEach(function (s, i) { e.set(0, s.a, 0); q.setFromEuler(e); m4.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(s.s, s.s, s.s)); im.setMatrixAt(i, m4); });
      im.castShadow = true; im.receiveShadow = true; scene.add(im);
    });
    land.rockMat = rockMat;
    return land;
  };
  function nearPlace(x, z, k) { for (var key in P) { var p = P[key], dx = x - p.x, dz = z - p.z, rr = (p.r + 20) * k; if (key !== 'basin' && dx * dx + dz * dz < rr * rr) return true; } return false; }
  SE.nearPlace = nearPlace;

  /* ---------------------------------------------------------------- sky: twin suns, day, weather */
  SE.Sky = function (c, look, land) {
    var scene = c.scene, cam = c.camera;
    var sky = { t: 0.3, day: 1, night: 0, weather: 'clear', storm: 0, haze: 0.15, wTimer: 300 + Math.random() * 240, sunDir: new THREE.Vector3(), heat: 0, DAY: 1080 };
    // the companion sun, Sef: a smaller rose-white disc that trails Aurel across the sky
    var sefMat = new THREE.SpriteMaterial({ map: K.glowTex(), color: 0xffd8c8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
    var sef = new THREE.Sprite(sefMat); sef.scale.setScalar(140); sef.renderOrder = -90; scene.add(sef);
    var sefCore = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: 0xfff0e8, transparent: true, depthWrite: false, fog: false })); sefCore.scale.setScalar(26); sefCore.renderOrder = -89; scene.add(sefCore);
    var sefLight = new THREE.DirectionalLight(0xffb8a0, 0.3); scene.add(sefLight); scene.add(sefLight.target);
    var moonLight = new THREE.DirectionalLight(0x8aa6ff, 0); scene.add(moonLight); scene.add(moonLight.target);
    var moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex(), color: 0xdfe8ff, transparent: true, depthWrite: false, fog: false })); moon.scale.setScalar(40); moon.renderOrder = -89; scene.add(moon);
    var sefDir = new THREE.Vector3(), moonDir = new THREE.Vector3();
    var su = look.sky ? look.sky.material.uniforms : null;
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
      var warm = 1 - ss(0.05, 0.45, sky.sunDir.y);
      var sunCol = new THREE.Color().setRGB(1, lerp(0.95, 0.62, warm), lerp(0.86, 0.38, warm)).lerp(new THREE.Color(0xc89060), st * 0.6);
      look.setSun([sky.sunDir.x, sky.sunDir.y, sky.sunDir.z], lerp(2.5, 1.7, warm) * sky.day * (1 - st * 0.72), sunCol);
      if (look.hemi) { look.hemi.color.setRGB(lerp(0.75, 0.9, st), lerp(0.84, 0.7, st), lerp(1.0, 0.5, st)); look.hemi.groundColor.setRGB(0.55, 0.38, 0.24); look.hemi.intensity = Math.max(look.hemi.intensity, 0.12 + sky.night * 0.1); }
      if (su) {
        su.uTurb.value = 3 + sky.haze * 4; su.uClouds.value = 0.12 + st * 0.0;
        su.uZenith.value.setRGB(lerp(0.2, 0.62, sky.haze * 0.7 + st * 0.3), lerp(0.42, 0.48, sky.haze), lerp(0.82, 0.34, Math.min(1, sky.haze * 0.6 + st * 0.5)));
        su.uHorizon.value.setRGB(lerp(0.92, 0.82, st), lerp(0.84, 0.6, st), lerp(0.7, 0.4, st));
        su.uGlow.value.setRGB(1.0, lerp(0.6, 0.5, st), 0.32);
      }
      var fogC = new THREE.Color().setRGB(lerp(0.86, 0.72, st), lerp(0.74, 0.5, st), lerp(0.58, 0.3, st)).multiplyScalar(lerp(0.12, 1, Math.max(sky.day, 0.05)));
      look.setFog({ density: 0.0011 + sky.haze * 0.0028 + st * 0.024, color: fogC, height: 0, falloff: lerp(0.012, 0.004, st) });
      // twin sun visuals
      var cp = cam.position, sv = sefDir.y > -0.1;
      sef.visible = sefCore.visible = sv; sef.position.copy(cp).addScaledVector(sefDir, 1800); sefCore.position.copy(sef.position);
      sefMat.opacity = ss(-0.1, 0.08, sefDir.y) * (1 - st * 0.9) * 0.8; sefCore.material.opacity = sefMat.opacity;
      sefLight.intensity = 0.3 * ss(-0.05, 0.2, sefDir.y) * (1 - st * 0.8); sefLight.position.copy(cp).addScaledVector(sefDir, 200); sefLight.target.position.copy(cp);
      // the moon rises opposite
      moonDir.set(-sky.sunDir.x, -sky.sunDir.y * 0.8 + 0.15, -0.5).normalize();
      moon.visible = moonDir.y > -0.05; moon.position.copy(cp).addScaledVector(moonDir, 1700); moon.material.opacity = sky.night * (1 - st);
      moonLight.intensity = sky.night * 0.42 * (1 - st * 0.7); moonLight.position.copy(cp).addScaledVector(moonDir, 200); moonLight.target.position.copy(cp);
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
        dust.spawn(x, y, z, SE.WIND.x * sp, Math.random() * 0.6, SE.WIND.y * sp, st > 0.3 ? 0xc8925a : 0xe8c89a, 2 + Math.random() * 2, (st > 0.3 ? 2.6 : 0.5) + Math.random() * 1.2, -0.05, 0.1);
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
        '  vec2 off = vec2(sin(vUv.y*220.0 + uTime*7.0) + sin(vUv.y*130.0 - uTime*4.3 + vUv.x*20.0)*0.6, sin(vUv.x*90.0 + uTime*5.0)*0.4) * 0.0011 * band;',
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
