/* =====================================================================================
   CROWNLANDS · the realm: rolling hills, the walled village of Hearthmoor, the hill fort of
   Greywatch, a bandit camp, the Hollow crypt, a lake, forests, GPU grass with wildflowers,
   and a full day / night cycle (lanterns and windows light up after dusk).

   CL.height(x, z)   ground height        CL.collide(p, r)   pushes out of walls, houses, trees
   CL.PLACES         named locations       CL.sky            day/night state (CL.sky.night 0..1)
   EXPAND: new building -> house() / tower() helpers below. New place -> PLACES + flatten().
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit;
  var CL = window.CL = window.CL || {};
  var N = 384, SIZE = 1400, HALF = 700, STEP = SIZE / N, P = N + 1;
  var PL = CL.PLACES = {
    village: { x: -60, z: 80, r: 62, name: 'Hearthmoor' },
    castle: { x: 150, z: -160, r: 34, name: 'Greywatch' },
    camp: { x: 230, z: 150, r: 26, name: 'Redfang Camp' },
    crypt: { x: -215, z: -175, r: 30, name: 'The Hollow Crypt' },
    lake: { x: -220, z: 70, r: 55, name: 'Stillwater' },
    thorn: { x: -430, z: 360, r: 34, name: 'Thornwood Lodge' },
    salt: { x: 440, z: -420, r: 30, name: 'Saltcliff Watch' }
  };
  CL.WATER = 0.0;

  /* ---------------------------------------------------------------- atmosphere: exp2 fog + low valley mist + sunlight
     scattering through the haze (looking toward the sun warms the fog). Patched into three's fog chunks for this page
     only; the shared values are plain objects so every material reads the same live numbers. */
  var FOGX = CL.FOGX = { sun: { x: 0, y: 1, z: 0 }, sunCol: { x: 1, y: 0.9, z: 0.7, w: 0.0 } };   // w = valley mist density
  (function () {
    var SC = THREE.ShaderChunk;
    SC.fog_pars_vertex = '#ifdef USE_FOG\n varying float fogDepth; varying vec3 vFogW;\n#endif';
    SC.fog_vertex = '#ifdef USE_FOG\n fogDepth = - mvPosition.z; { mat3 fR = mat3(viewMatrix); vec3 fd = mvPosition.xyz - viewMatrix[3].xyz; vFogW = vec3(dot(fR[0], fd), dot(fR[1], fd), dot(fR[2], fd)); }\n#endif';
    SC.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying float fogDepth; varying vec3 vFogW; uniform vec3 fogSunDir; uniform vec4 fogSunCol;\n #ifdef FOG_EXP2\n uniform float fogDensity;\n #else\n uniform float fogNear; uniform float fogFar;\n #endif\n#endif';
    SC.fog_fragment = [
      '#ifdef USE_FOG',
      ' #ifdef FOG_EXP2',
      '  float fogFactor = 1.0 - exp( - fogDensity * fogDensity * fogDepth * fogDepth );',
      ' #else',
      '  float fogFactor = smoothstep( fogNear, fogFar, fogDepth );',
      ' #endif',
      ' vec3 fdir = vFogW - cameraPosition; float flen = max(length(fdir), 0.001); fdir /= flen;',
      ' float mistH = exp(-max(vFogW.y, 0.0) * 0.09) ; float mist = 1.0 - exp(-fogSunCol.w * flen * mistH);',
      ' fogFactor = clamp(max(fogFactor, mist * 0.85), 0.0, 1.0);',
      ' float sunAmt = pow(max(dot(fdir, fogSunDir), 0.0), 6.0);',
      ' vec3 fcol = mix(fogColor, fogSunCol.rgb, sunAmt * 0.65);',
      ' gl_FragColor.rgb = mix( gl_FragColor.rgb, fcol, fogFactor );',
      '#endif'].join('\n');
    Object.keys(THREE.ShaderLib).forEach(function (k) { var u = THREE.ShaderLib[k].uniforms; if (u && u.fogColor) { u.fogSunDir = { value: FOGX.sun }; u.fogSunCol = { value: FOGX.sunCol }; } });
  })();
  function ss(a, b, x) { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
  CL.ss = ss;
  function dist(x, z, p) { return Math.hypot(x - p.x, z - p.z); }
  // roads: polylines between places
  var ROADS = [
    [[PL.village.x, PL.village.z], [-10, 20], [60, -60], [118, -120], [PL.castle.x - 8, PL.castle.z + 30]],
    [[PL.village.x, PL.village.z], [40, 120], [140, 140], [PL.camp.x - 20, PL.camp.z]],
    [[PL.village.x, PL.village.z], [-120, 20], [-170, -90], [PL.crypt.x + 20, PL.crypt.z + 25]],
    [[PL.village.x - 30, PL.village.z + 50], [-170, 230], [-300, 300], [PL.thorn.x + 30, PL.thorn.z - 10]],
    [[PL.castle.x + 20, PL.castle.z - 25], [260, -260], [360, -350], [PL.salt.x - 26, PL.salt.z + 18]]
  ];
  function segD(x, z, a, b) { var dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); }
  function roadD(x, z) { var d = 1e9; ROADS.forEach(function (r) { for (var i = 0; i < r.length - 1; i++) d = Math.min(d, segD(x, z, r[i], r[i + 1])); }); return d; }
  CL.roadD = roadD;

  var H = new Float32Array(P * P), G = new Float32Array(P * P), RD = new Float32Array(P * P);
  function rawH(x, z) {
    var h = (K.fbm2(x * 0.0052 + 3.1, z * 0.0052 - 7.4, 5) - 0.45) * 46 + (K.fbm2(x * 0.024, z * 0.024, 3) - 0.47) * 4;
    h = Math.max(h, -2 + h * 0.3) + 6;
    var rd = roadD(x, z); h = h * (1 - (1 - ss(4, 18, rd)) * 0.35) + 0;
    var fv = 1 - ss(PL.village.r, PL.village.r + 40, dist(x, z, PL.village)); h = h * (1 - fv) + 7 * fv;
    var dc = dist(x, z, PL.castle), hill = 1 - ss(PL.castle.r + 4, PL.castle.r + 70, dc); h = h * (1 - hill) + 36 * hill;
    var fc = 1 - ss(PL.camp.r, PL.camp.r + 30, dist(x, z, PL.camp)); h = h * (1 - fc) + 8 * fc;
    var fy = 1 - ss(PL.crypt.r, PL.crypt.r + 30, dist(x, z, PL.crypt)); h = h * (1 - fy) + 5 * fy;
    var lk = 1 - ss(PL.lake.r * 0.4, PL.lake.r + 10, dist(x, z, PL.lake)); h = h * (1 - lk) - 7 * lk;
    var fth = 1 - ss(PL.thorn.r, PL.thorn.r + 40, dist(x, z, PL.thorn)); h = h * (1 - fth) + 9 * fth;
    var fsl = 1 - ss(PL.salt.r, PL.salt.r + 60, dist(x, z, PL.salt)); h = h * (1 - fsl) + 28 * fsl;
    var e = Math.max(Math.abs(x), Math.abs(z)), ed = ss(590, 690, e); var rgd = 1 - Math.abs(K.fbm2(x * 0.011 + 5, z * 0.011 - 2, 4) * 2 - 1); h += ed * ed * 120 * (0.45 + rgd * 0.9 + K.fbm2(x * 0.05, z * 0.05, 2) * 0.25);
    return h;
  }
  for (var j = 0; j < P; j++) for (var i = 0; i < P; i++) { var x = -HALF + i * STEP, z = -HALF + j * STEP, k = j * P + i; H[k] = rawH(x, z); RD[k] = roadD(x, z); }
  for (j = 0; j < P; j++) for (i = 0; i < P; i++) {
    k = j * P + i; var hx = H[j * P + Math.min(P - 1, i + 1)] - H[j * P + Math.max(0, i - 1)], hz = H[Math.min(P - 1, j + 1) * P + i] - H[Math.max(0, j - 1) * P + i], sl = Math.hypot(hx, hz) / (2 * STEP);
    var gx = -HALF + i * STEP, gz = -HALF + j * STEP;
    var g = (1 - ss(0.45, 0.8, sl)) * ss(0.3, 1.2, H[k]) * ss(3, 7, RD[k]);
    g *= ss(17, 25, dist(gx, gz, PL.village));
    g *= ss(PL.castle.r * 0.9, PL.castle.r + 6, dist(gx, gz, PL.castle));
    g *= ss(PL.camp.r * 0.5, PL.camp.r + 4, dist(gx, gz, PL.camp)) * 0.85 + 0.15; g *= ss(PL.crypt.r * 0.4, PL.crypt.r, dist(gx, gz, PL.crypt)) * 0.7 + 0.3;
    G[k] = g;
  }
  function sample(arr, x, z) {
    var fx = (x + HALF) / STEP, fz = (z + HALF) / STEP;
    fx = fx < 0 ? 0 : fx > N - 0.001 ? N - 0.001 : fx; fz = fz < 0 ? 0 : fz > N - 0.001 ? N - 0.001 : fz;
    var ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, a = iz * P + ix;
    return (arr[a] * (1 - tx) + arr[a + 1] * tx) * (1 - tz) + (arr[a + P] * (1 - tx) + arr[a + P + 1] * tx) * tz;
  }
  CL.height = function (x, z) { return sample(H, x, z); };
  CL.ground = function (x, z) { return Math.max(CL.height(x, z), CL.WATER - 1.1); };
  CL.slope = function (x, z) { var e = 1.5; return Math.hypot(CL.height(x + e, z) - CL.height(x - e, z), CL.height(x, z + e) - CL.height(x, z - e)) / (2 * e); };
  CL.inBounds = function (x, z) { return Math.abs(x) < 600 && Math.abs(z) < 600; };

  /* ---------------------------------------------------------------- collision: circles + oriented boxes */
  var CELL = 16, grid = {};
  function cellAdd(c, x0, z0, x1, z1) { for (var a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (var b = Math.floor(z0 / CELL); b <= Math.floor(z1 / CELL); b++) (grid[a + ',' + b] = grid[a + ',' + b] || []).push(c); }
  CL.addCircle = function (x, z, r) { var c = { t: 0, x: x, z: z, r: r }; cellAdd(c, x - r, z - r, x + r, z + r); return c; };
  CL.addBox = function (x, z, hw, hd, yaw) { var c = { t: 1, x: x, z: z, hw: hw, hd: hd, cs: Math.cos(yaw), sn: Math.sin(yaw) }, R = Math.hypot(hw, hd); cellAdd(c, x - R, z - R, x + R, z + R); return c; };
  CL.collide = function (p, r) {
    var ix = Math.floor(p.x / CELL), iz = Math.floor(p.z / CELL), hit = false, seen = [];
    for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) {
      var L = grid[(ix + a) + ',' + (iz + b)]; if (!L) continue;
      for (var n = 0; n < L.length; n++) {
        var c = L[n]; if (seen.indexOf(c) >= 0) continue; seen.push(c);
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

  /* ---------------------------------------------------------------- build */
  CL.buildRealm = function (ctx) {
    var scene = ctx.scene, stage = ctx.stage, tier = stage.tier, realm = {};
    CL.scene = scene;
    var hemi = new THREE.HemisphereLight(0xbfd8ff, 0x4a3a28, 0.5); scene.add(hemi);
    var sun = new THREE.DirectionalLight(0xfff0d8, 1.8); scene.add(sun); scene.add(sun.target);
    if (stage.renderer.shadowMap.enabled) { sun.castShadow = true; var sm = tier === 'high' ? 2048 : 1024; sun.shadow.mapSize.set(sm, sm); var sc = sun.shadow.camera; sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 10; sc.far = 400; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.5; }
    scene.fog = new THREE.FogExp2(0xb8c8d8, 0.0026);
    try {   // soft image-based light so armour and steel read as metal
      var es = new THREE.Scene(), eg = new THREE.SphereGeometry(10, 32, 16), ec = [], ep = eg.attributes.position, c0 = new THREE.Color();
      for (var q = 0; q < ep.count; q++) { var yy = ep.getY(q) / 10; if (yy > 0) c0.setRGB(0.45, 0.6, 0.9).lerp(new THREE.Color(0.95, 0.9, 0.8), Math.pow(1 - yy, 4)); else c0.setRGB(0.25, 0.32, 0.18).lerp(new THREE.Color(0.6, 0.6, 0.5), Math.pow(1 + yy, 6)); ec.push(c0.r, c0.g, c0.b); }
      eg.setAttribute('color', new THREE.Float32BufferAttribute(ec, 3)); es.add(new THREE.Mesh(eg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
      var sb = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.75, 2.3) })); sb.position.set(5, 6, -3); es.add(sb);
      var pm = new THREE.PMREMGenerator(stage.renderer); scene.environment = pm.fromScene(es, 0.02).texture; pm.dispose();
    } catch (e) {}

    /* --- terrain */
    var geo = new THREE.PlaneGeometry(SIZE, SIZE, N, N); geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
    var cG = new THREE.Color(0x40702a), cG2 = new THREE.Color(0x628a36), cM = new THREE.Color(0x5e7a3a), cRoad = new THREE.Color(0x5e4c3a), cSq = new THREE.Color(0x58524a), cStone = new THREE.Color(0x66665f), cSand = new THREE.Color(0xb0a070), cMud = new THREE.Color(0x4a3e30), cRockD = new THREE.Color(0x45423e), cSnow = new THREE.Color(0xdfe4ea), cc = new THREE.Color();
    for (var v = 0; v < pos.count; v++) {
      var vx = pos.getX(v), vz = pos.getZ(v), ii = Math.round((vx + HALF) / STEP), jj = Math.round((vz + HALF) / STEP), kk = jj * P + ii, hh = H[kk];
      pos.setY(v, hh);
      var hx2 = H[jj * P + Math.min(P - 1, ii + 1)] - H[jj * P + Math.max(0, ii - 1)], hz2 = H[Math.min(P - 1, jj + 1) * P + ii] - H[Math.max(0, jj - 1) * P + ii], sl = Math.hypot(hx2, hz2) / (2 * STEP);
      var nz = K.fbm2(vx * 0.03, vz * 0.03, 3);
      cc.copy(cG).lerp(cG2, ss(0.42, 0.65, nz)).lerp(cM, ss(0.5, 0.7, K.fbm2(vx * 0.008 + 4, vz * 0.008, 2)) * 0.6);
      cc.lerp(cStone, ss(0.55, 0.95, sl));
      cc.lerp(cRockD, ss(28, 70, hh) * 0.85); cc.lerp(cSnow, ss(105, 140, hh + nz * 30) * (1 - ss(0.9, 1.4, sl)));
      cc.lerp(cRoad, (1 - ss(2.5, 5.5, RD[kk])) * 0.92);
      var dv = dist(vx, vz, PL.village); cc.lerp(cSq, (1 - ss(14, 22, dv)) * 0.8);   // village square
      var dy = dist(vx, vz, PL.crypt); cc.lerp(cMud, (1 - ss(PL.crypt.r * 0.6, PL.crypt.r + 20, dy)) * 0.7);
      var dc = dist(vx, vz, PL.castle); cc.lerp(cStone, (1 - ss(PL.castle.r - 6, PL.castle.r, dc)) * 0.75);
      cc.lerp(cSand, ss(1.6, 0.2, hh)); cc.lerp(cMud, ss(-0.5, -2.5, hh));
      col[v * 3] = cc.r; col[v * 3 + 1] = cc.g; col[v * 3 + 2] = cc.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    var tmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.3 });
    tmat.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix*vec4(position,1.0)).xyz; vUp = normal.y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying float vUp;\nfloat th(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }\nfloat tn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(th(i),th(i+vec2(1,0)),f.x),mix(th(i+vec2(0,1)),th(i+vec2(1,1)),f.x),f.y); }\nfloat cobH(vec2 p){ p *= 2.4; vec2 i=floor(p), f=fract(p); float d1=8.0, d2=8.0; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 o=vec2(th(i+g), th(i+g+19.0))*0.8+0.1; vec2 r=g+o-f; float d=dot(r,r); if(d<d1){d2=d1;d1=d;} else if(d<d2) d2=d; } return smoothstep(0.0, 0.16, sqrt(d2)-sqrt(d1)); }')
        .replace('#include <color_fragment>', ['#include <color_fragment>',
          'float dn = tn(vWP.xz*0.5)*0.55 + tn(vWP.xz*2.2)*0.3 + tn(vWP.xz*8.0)*0.15; diffuseColor.rgb *= 0.8 + dn*0.4;',
          'float grn = smoothstep(0.0, 0.08, diffuseColor.g - diffuseColor.r); float pz = tn(vWP.xz*0.045), pz2 = tn(vWP.xz*0.11 + 7.0), pz3 = tn(vWP.xz*0.6 + 3.0);',
          'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(1.2,1.08,0.68), grn*smoothstep(0.55,0.8,pz)*0.65);',
          'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(0.72,0.92,0.7), grn*smoothstep(0.6,0.85,pz2)*0.55);',
          'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32,0.27,0.2), grn*smoothstep(0.72,0.9,pz3*pz)*0.5);',
          'float cMx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), cMn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)); float cobM = smoothstep(0.1, 0.06, cMx - cMn)*step(0.12, cMx)*step(vWP.y, 45.0)*smoothstep(0.88, 0.95, vUp)*(1.0 - smoothstep(30.0, 60.0, length(vWP - cameraPosition))); float cobV = 1.0;',
          'if (cobM > 0.01) { cobV = cobH(vWP.xz); diffuseColor.rgb *= mix(1.0, mix(0.45, 0.95 + th(floor(vWP.xz*2.4))*0.25, cobV), cobM); }',
          'float gnear = 1.0 - smoothstep(18.0, 34.0, length(vWP.xz - cameraPosition.xz)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(0.5,0.56,0.4), grn*gnear*0.75);'].join('\n'))
        .replace('#include <normal_fragment_maps>', ['#include <normal_fragment_maps>',
          '{ vec2 bp = vWP.xz; float be = 0.22; float b0 = tn(bp*0.9)*0.5 + tn(bp*2.7)*0.25 + tn(bp*7.3)*0.12;',
          '  float bx = tn((bp+vec2(be,0.0))*0.9)*0.5 + tn((bp+vec2(be,0.0))*2.7)*0.25 + tn((bp+vec2(be,0.0))*7.3)*0.12;',
          '  float bz = tn((bp+vec2(0.0,be))*0.9)*0.5 + tn((bp+vec2(0.0,be))*2.7)*0.25 + tn((bp+vec2(0.0,be))*7.3)*0.12;',
          '  float bf = 1.0 - smoothstep(25.0, 90.0, length(vWP - cameraPosition));',
          '  vec3 bw = vec3(-(bx-b0)/be, 0.0, -(bz-b0)/be) * 0.55 * bf; if (cobM > 0.01) { float ce = 0.03; bw += vec3(-(cobH(vWP.xz+vec2(ce,0.0))-cobV)/ce, 0.0, -(cobH(vWP.xz+vec2(0.0,ce))-cobV)/ce)*0.05*cobM; } normal = normalize(normal + (viewMatrix*vec4(bw,0.0)).xyz); }'].join('\n'));
    };
    var terrain = new THREE.Mesh(geo, tmat); terrain.receiveShadow = true; scene.add(terrain);

    /* --- distant mountains: two craggy ranges (ridged noise) shaded with rock, forest, snow caps, sunlight and aerial haze */
    var rg = new THREE.BufferGeometry(), rp = [], ri = [], SEG = 480, RADS = []; for (var rr0 = 700; rr0 < 1180; rr0 += 30) RADS.push(rr0); for (; rr0 <= 1760; rr0 += 55) RADS.push(rr0);
    function ridge(x, z) { var n = K.fbm2(x, z, 5); return 1 - Math.abs(n * 2 - 1); }
    for (var s = 0; s <= SEG; s++) { var a = s / SEG * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), big = K.fbm2(ca * 2 + 9, sa * 2 + 1, 3);
      RADS.forEach(function (r) {
        var e1 = Math.exp(-Math.pow((r - 940) / 150, 2)), e2 = Math.exp(-Math.pow((r - 1400) / 230, 2)), x = ca * r, z = sa * r;
        var wx = K.fbm2(x * 0.002 + 7, z * 0.002, 2) * 260, rd = ridge(x * 0.0045 + 3 + wx * 0.0045, z * 0.0045), rd2 = ridge(x * 0.013, z * 0.013 + 5 + wx * 0.01), rd3 = ridge(x * 0.034 + 1, z * 0.034);
        var h = e1 * (20 + big * 150 + rd * rd * 210 + rd2 * 45 + rd3 * 12) + e2 * (80 + big * 250 + rd * rd * 380 + rd2 * 70 + rd3 * 18) + (r < 720 ? -10 : 0);
        rp.push(x, Math.max(h, 8) + (r === 700 ? -20 : 0), z);
      }); }
    var NR = RADS.length;
    for (s = 0; s < SEG; s++) for (var r = 0; r < NR - 1; r++) { var A = s * NR + r, B = A + NR; ri.push(A, B, A + 1, B, B + 1, A + 1); }
    rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setIndex(ri); rg.computeVertexNormals();
    var mtnU = { uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Vector3(1, 1, 1) }, uTop: { value: new THREE.Vector3() }, uHor: { value: new THREE.Vector3() }, uNight: { value: 0 }, uSnow: { value: 0 } };
    var ringMat = new THREE.ShaderMaterial({ uniforms: mtnU, fog: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vN; varying vec3 vP; varying vec3 vW; void main(){ vN = normal; vP = position; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: ['uniform vec3 uSunDir,uSun,uTop,uHor; uniform float uNight,uSnow; varying vec3 vN; varying vec3 vP; varying vec3 vW;',
        'float h1(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }',
        'float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x), mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x), f.y); }',
        'void main(){ vec3 n = normalize(vN); float slope = 1.0 - n.y; float y = vP.y; float nz = n2(vP.xz*0.02)*0.6 + n2(vP.xz*0.08)*0.3 + n2(vP.xz*0.3)*0.1;',
        '  float strata = 0.85 + 0.15*sin(y*0.12 + nz*6.0);',
        '  vec3 forest = mix(vec3(0.07,0.11,0.06), vec3(0.13,0.17,0.08), nz); vec3 rock = mix(vec3(0.26,0.25,0.24), vec3(0.4,0.38,0.35), nz)*strata; vec3 snow = vec3(0.9,0.93,1.0);',
        '  float rk = clamp(smoothstep(0.28, 0.5, slope + nz*0.15) + smoothstep(140.0, 230.0, y + nz*60.0), 0.0, 1.0); vec3 col = mix(forest, rock, rk);',
        '  float sn = smoothstep(290.0 - uSnow*60.0, 330.0 - uSnow*60.0, y + nz*90.0)*smoothstep(0.62, 0.3, slope + (nz - 0.5)*0.3); col = mix(col, snow, sn);',
        '  float dif = max(dot(n, normalize(uSunDir)), 0.0); dif = dif*dif*(3.0-2.0*dif); vec3 amb = mix(uHor*0.22, uTop*0.7 + 0.03, n.y*0.5 + 0.5)*(0.7 + 0.3*nz);',
        '  vec3 lit = col*(uSun*dif*1.35 + amb*0.85);',
        '  float d = length(vW - cameraPosition); float hz = clamp(1.0 - exp(-d/2100.0), 0.0, 1.0)*0.78 + 0.04; hz *= mix(1.0, 0.7, smoothstep(80.0, 400.0, y));',
        '  vec3 haze = uHor*(1.0 + pow(max(dot(normalize(vW - cameraPosition), normalize(uSunDir)), 0.0), 8.0)*0.4);',
        '  gl_FragColor = vec4(mix(lit, haze, hz), 1.0); }'].join('\n') }), ring = new THREE.Mesh(rg, ringMat); ring.renderOrder = -1; scene.add(ring);

    /* --- sky with sun, moon, stars, clouds */
    var skyU = { uSunDir: { value: new THREE.Vector3() }, uTop: { value: new THREE.Vector3() }, uHor: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3() }, uNight: { value: 0 }, uTime: { value: 0 }, uCloud: { value: 0 } };
    var sky = new THREE.Mesh(new THREE.SphereGeometry(2200, 48, 24), new THREE.ShaderMaterial({
      uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }',
      fragmentShader: [
        'uniform vec3 uSunDir,uTop,uHor,uSun; uniform float uNight,uTime,uCloud; varying vec3 vDir;',
        'float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }',
        'float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }',
        'float fbm(vec2 p){ float v=0.0,a=0.5; for(int i=0;i<5;i++){ v+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return v; }',
        'void main(){ vec3 d = normalize(vDir); float y = d.y;',
        '  vec3 col = mix(uHor, uTop, pow(max(y,0.0), 0.5)); col = mix(col, uHor*0.6, smoothstep(0.0,-0.25,y));',
        '  float sd = max(dot(d, uSunDir), 0.0); col += uSun*(pow(sd,1600.0)*30.0 + pow(sd,30.0)*0.5 + pow(sd,5.0)*0.18);',
        '  vec3 md = normalize(-uSunDir + vec3(0.0,0.35,0.0)); float mdd = max(dot(d, md),0.0); col += vec3(0.8,0.85,1.0)*uNight*(smoothstep(0.9993,0.9996,mdd)*2.5 + pow(mdd,60.0)*0.25);',
        '  if(y>0.0){ vec2 sp = d.xz/(y+0.05)*60.0; float st = step(0.9965, h(floor(sp))) * smoothstep(0.0,0.3,y); col += vec3(0.9,0.95,1.0)*st*uNight*(0.6+0.4*sin(uTime*3.0+h(floor(sp))*40.0));',
        '    vec2 p = d.xz/(y+0.12)*1.3; float t=uTime*0.01; float c = fbm(p+vec2(t,t*0.3)); float cov = smoothstep(0.55-uCloud*0.35,0.86-uCloud*0.3,c); float c2 = fbm(p+vec2(t,t*0.3)+uSunDir.xz*0.18); float lit = clamp(0.55 + (c - c2)*3.5, 0.15, 1.35);',
        '    vec3 cb = mix(uHor*1.05 + 0.1, vec3(1.0), 0.45); vec3 cl = mix(cb*0.5, cb*1.12 + uSun*0.12, lit)*(0.7+0.6*pow(sd,3.0))*(1.0-uNight*0.8)*(1.0-uCloud*0.4); col = mix(col, cl, cov*smoothstep(0.0,0.2,y)*(1.0-uNight*0.4)); col = mix(col, vec3(0.42,0.45,0.5)*(1.0-uNight*0.85), uCloud*0.55*smoothstep(-0.05,0.3,y)); }',
        '  gl_FragColor = vec4(col,1.0); }'
      ].join('\n')
    }));
    sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

    /* --- lake */
    var waterU = { uTime: { value: 0 }, uSky: { value: new THREE.Vector3() }, uHor: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3() }, uFogC: { value: new THREE.Color() }, uFogD: { value: 0.002 } };
    var water = new THREE.Mesh(new THREE.CircleGeometry(PL.lake.r + 22, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: waterU, transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vWP; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vWP=w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: ['uniform float uTime,uFogD; uniform vec3 uSky,uHor,uSunDir,uSun,uFogC; varying vec3 vWP;',
        'void main(){ vec2 p=vWP.xz; float t=uTime; vec3 nrm = normalize(vec3(sin(p.x*0.8+t*1.1)*0.04+sin(p.x*2.3-p.y*1.4+t*1.9)*0.025, 1.0, cos(p.y*0.9-t)*0.04+cos(p.y*2.9+p.x*1.3+t*2.2)*0.02));',
        '  vec3 v = normalize(cameraPosition - vWP); float fr = 0.04 + 0.96*pow(1.0-max(dot(v,nrm),0.0),5.0); vec3 r = reflect(-v,nrm);',
        '  vec3 sky = mix(uHor, uSky, pow(max(r.y,0.0),0.5)); vec3 col = mix(vec3(0.03,0.1,0.12), sky, fr*0.9) + uSun*pow(max(dot(r,uSunDir),0.0),240.0)*5.0;',
        '  float d = length(cameraPosition - vWP); col = mix(col, uFogC, 1.0-exp(-uFogD*uFogD*d*d)); gl_FragColor = vec4(col, 0.86); }'].join('\n')
    }));
    water.position.set(PL.lake.x, CL.WATER, PL.lake.z); scene.add(water);

    /* --- materials */
    var mat = K.mergedMaterial({ roughness: 0.85 }), stoneMat = K.mergedMaterial({ roughness: 0.92, flat: true });
    var winMat = new THREE.MeshStandardMaterial({ color: 0x2a2018, emissive: 0xffb050, emissiveIntensity: 0.1, roughness: 0.6 });
    function box(w, h, d, x, y, z, ry) { var g = new THREE.BoxGeometry(w, h, d); return K.xf(g, x, y, z, 0, ry || 0, 0); }
    function place(items, ox, oz, yaw, y0) {   // rotate a list of {geo} around (0,0) by yaw and move to (ox, y0, oz)
      var m = new THREE.Matrix4().compose(new THREE.Vector3(ox, y0, oz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(1, 1, 1));
      items.forEach(function (it) { it.geo = it.geo.clone().applyMatrix4(m); }); return items;
    }

    var S_ = CL.S, SURF_TABLE = {};
    [0xe8dcc0, 0xe8e0c8, 0xf0e8d0].forEach(function (c) { SURF_TABLE[c] = S_.PLASTER; });
    [0x4a3020, 0x3a2618, 0x5a4030, 0x6a4a30, 0x7a5a3a, 0x2a2018, 0x1e1812, 0x3a2a20].forEach(function (c) { SURF_TABLE[c] = S_.WOOD; });
    [0x6a645c, 0x8a8478, 0x5a5450, 0x7a7a80, 0x6a6a70, 0x5a5a60, 0x4e4e56, 0x4a4440].forEach(function (c) { SURF_TABLE[c] = S_.ROUGH; });
    [0x8a3a28, 0x6a4a3a, 0x7a2e24, 0x5a5a62, 0x7a3a28, 0x4a4e5a, 0x3e4048].forEach(function (c) { SURF_TABLE[c] = S_.TILES; });
    [0x9a968c, 0x8a867c, 0x8e8a80, 0x7a766c, 0x9a9286, 0x7a7268].forEach(function (c) { SURF_TABLE[c] = S_.ASHLAR; });
    [0x8a2a20, 0x7a6a50, 0xa01e1e, 0x7a1e1e, 0x7a2a24, 0xc83a3a, 0x3a6ac8, 0xd8a030, 0x3a9a5a].forEach(function (c) { SURF_TABLE[c] = S_.CLOTH; });
    [0x2a2a2e].forEach(function (c) { SURF_TABLE[c] = S_.METAL; });
    var houseItems = [], winItems = [], stoneItems = [], lanterns = [];
    function roof(w, d, h, y) { var sh = new THREE.Shape(); sh.moveTo(-w / 2 - 0.5, 0); sh.lineTo(w / 2 + 0.5, 0); sh.lineTo(0, h); sh.closePath(); var g = new THREE.ExtrudeGeometry(sh, { depth: d + 1.0, bevelEnabled: false }); g.translate(0, y, -d / 2 - 0.5); return g; }
    function house(x, z, yaw, w, d, floors, rc) {
      var y0 = CL.height(x, z) - 0.3, hh = 3.3 * floors, it = [], wi = [];
      it.push({ geo: box(w + 0.4, 0.8, d + 0.4, 0, 0.4, 0), color: 0x6a645c });                          // stone footing
      it.push({ geo: box(w, hh, d, 0, 0.8 + hh / 2, 0), color: 0xe8dcc0 });                               // plaster
      var beam = 0x4a3020;
      [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sz) { it.push({ geo: box(0.3, hh, 0.3, sx * w / 2, 0.8 + hh / 2, sz * d / 2), color: beam }); }); });
      for (var f = 0; f <= floors; f++) { it.push({ geo: box(w + 0.1, 0.25, 0.32, 0, 0.8 + f * 3.3, d / 2), color: beam }); it.push({ geo: box(w + 0.1, 0.25, 0.32, 0, 0.8 + f * 3.3, -d / 2), color: beam }); it.push({ geo: box(0.32, 0.25, d + 0.1, w / 2, 0.8 + f * 3.3, 0), color: beam }); it.push({ geo: box(0.32, 0.25, d + 0.1, -w / 2, 0.8 + f * 3.3, 0), color: beam }); }
      for (f = 0; f < floors; f++) { var by = 0.8 + f * 3.3 + 1.65; it.push({ geo: K.xf(new THREE.BoxGeometry(0.22, 3.6, 0.2), -w / 4, by, d / 2 + 0.05, 0, 0, 0.75), color: beam }); it.push({ geo: K.xf(new THREE.BoxGeometry(0.22, 3.6, 0.2), w / 4, by, d / 2 + 0.05, 0, 0, -0.75), color: beam });
        [-1, 1].forEach(function (sx) { wi.push({ geo: box(1.0, 1.2, 0.12, sx * (w / 2 - 1.3), 0.8 + f * 3.3 + 1.8, d / 2 + 0.06) }); wi.push({ geo: box(0.12, 1.2, 1.0, sx * (w / 2 + 0.06), 0.8 + f * 3.3 + 1.8, 0) }); }); }
      it.push({ geo: box(1.3, 2.3, 0.15, 0, 1.95, d / 2 + 0.08), color: 0x3a2618 });
      it.push({ geo: roof(w, d, Math.max(2.4, w * 0.45), 0.8 + hh), color: rc || 0x8a3a28 });
      it.push({ geo: box(0.9, 2.6, 0.9, w * 0.25, 0.8 + hh + 1.6, -d * 0.2), color: 0x6a645c });
      place(it, x, z, yaw, y0).forEach(function (q2) { houseItems.push(q2); }); place(wi, x, z, yaw, y0).forEach(function (q2) { winItems.push(q2); });
      CL.addBox(x, z, w / 2 + 0.3, d / 2 + 0.3, yaw);
      lanterns.push(new THREE.Vector3(x + Math.sin(yaw) * (d / 2 + 0.7), y0 + 3.0, z + Math.cos(yaw) * (d / 2 + 0.7)));
    }
    // Hearthmoor: houses around the square, facing in
    var V0 = PL.village, rnd = K.rng(1187);
    var ringA = [[0, 26], [0.5, 30], [1.05, 27], [1.6, 33], [2.2, 28], [2.75, 31], [3.3, 27], [3.85, 34], [4.4, 28], [5.0, 31], [5.55, 27], [0.25, 46], [1.3, 48], [2.5, 46], [3.6, 49], [4.7, 47], [5.8, 46]];
    ringA.forEach(function (h0, n) {
      var x = V0.x + Math.sin(h0[0]) * h0[1], z = V0.z + Math.cos(h0[0]) * h0[1];
      if (CL.roadD(x, z) < 7) return;
      house(x, z, h0[0] + Math.PI, 7 + rnd() * 3, 6 + rnd() * 2, rnd() < 0.4 ? 2 : 1, [0x8a3a28, 0x6a4a3a, 0x7a2e24, 0x5a5a62][n % 4]);
    });
    // chapel tower, well, smithy, market
    var cx = V0.x + 14, cz = V0.z - 12, cy = CL.height(cx, cz) - 0.3;
    place([{ geo: box(6.6, 1.2, 6.6, 0, 0.6, 0), color: 0x6a645c }, { geo: box(6, 14, 6, 0, 7, 0), color: 0x9a9286 }, { geo: box(6.3, 0.5, 6.3, 0, 10.2, 0), color: 0x7a7268 }, { geo: K.xf(new THREE.ConeGeometry(4.8, 7, 4), 0, 17.5, 0, 0, Math.PI / 4, 0), color: 0x4a4e5a }, { geo: box(1.6, 2.6, 0.2, 0, 12, 3.05), color: 0x1e1812 }, { geo: box(0.2, 2.6, 1.6, 3.05, 12, 0), color: 0x1e1812 }, { geo: box(0.2, 2.6, 1.6, -3.05, 12, 0), color: 0x1e1812 }, { geo: box(1.8, 3.2, 0.2, 0, 1.6, 3.05), color: 0x3a2618 }, { geo: box(0.9, 1.8, 0.15, 0, 6.5, 3.05), color: 0x2a2018 }], cx, cz, 0.3, cy).forEach(function (q2) { houseItems.push(q2); });
    CL.addBox(cx, cz, 3.2, 3.2, 0.3);
    var wy = CL.height(V0.x, V0.z);
    place([{ geo: new THREE.CylinderGeometry(1.5, 1.6, 1.1, 14).translate(0, 0.55, 0), color: 0x8a8478 }, { geo: box(0.2, 2.6, 0.2, -1.3, 1.3, 0), color: 0x4a3020 }, { geo: box(0.2, 2.6, 0.2, 1.3, 1.3, 0), color: 0x4a3020 }, { geo: K.xf(new THREE.ConeGeometry(2.0, 1.2, 4), 0, 3.0, 0, 0, Math.PI / 4, 0), color: 0x7a3a28 }], V0.x, V0.z, 0, wy).forEach(function (q2) { houseItems.push(q2); });
    CL.addCircle(V0.x, V0.z, 1.7);
    // smithy (the blacksmith stands here)
    var smx = V0.x - 16, smz = V0.z - 8, smy = CL.height(smx, smz);
    place([{ geo: box(6, 0.3, 5, 0, 0.15, 0), color: 0x6a645c }, { geo: box(0.3, 3.4, 0.3, -2.8, 1.7, -2.3), color: 0x4a3020 }, { geo: box(0.3, 3.4, 0.3, 2.8, 1.7, -2.3), color: 0x4a3020 }, { geo: box(0.3, 3.4, 0.3, -2.8, 1.7, 2.3), color: 0x4a3020 }, { geo: box(0.3, 3.4, 0.3, 2.8, 1.7, 2.3), color: 0x4a3020 },
      { geo: K.xf(new THREE.BoxGeometry(6.8, 0.3, 5.8), 0, 3.6, 0, 0.12, 0, 0), color: 0x5a4030 }, { geo: box(2.2, 1.4, 2, -1.6, 0.7, -1.4), color: 0x5a5450 }, { geo: box(1.2, 0.5, 0.5, 1.4, 0.9, 0.6), color: 0x2a2a2e }, { geo: box(0.4, 0.6, 0.4, 1.4, 0.4, 0.6), color: 0x3a2a20 }], smx, smz, 0.8, smy).forEach(function (q2) { houseItems.push(q2); });
    CL.addBox(smx - 1.6 * Math.cos(0.8), smz + 1.6 * Math.sin(0.8), 1.2, 1.1, 0.8);
    CL.smithy = new THREE.Vector3(smx, smy, smz);
    var forge = new THREE.PointLight(0xff7030, 2.5, 14, 2); forge.position.set(smx - 1, smy + 1.6, smz - 1); scene.add(forge);
    // quest board
    var qbx = V0.x + 6, qbz = V0.z + 9, qby = CL.height(qbx, qbz);
    place([{ geo: box(0.2, 2.6, 0.2, -1.2, 1.3, 0), color: 0x4a3020 }, { geo: box(0.2, 2.6, 0.2, 1.2, 1.3, 0), color: 0x4a3020 }, { geo: box(2.6, 1.6, 0.12, 0, 1.9, 0), color: 0x7a5a3a }, { geo: box(0.6, 0.8, 0.02, -0.6, 2.0, 0.08), color: 0xe8e0c8 }, { geo: box(0.7, 0.6, 0.02, 0.5, 1.8, 0.08), color: 0xf0e8d0 }, { geo: K.xf(new THREE.ConeGeometry(1.8, 0.8, 4), 0, 3.0, 0, 0, Math.PI / 4, 0, 1, 1, 0.4), color: 0x7a3a28 }], qbx, qbz, -0.5, qby).forEach(function (q2) { houseItems.push(q2); });
    CL.board = new THREE.Vector3(qbx, qby, qbz);
    // market stalls
    for (var st = 0; st < 4; st++) { var sa = st * 0.6 - 2.4, sx2 = V0.x + Math.sin(sa) * 15, sz2 = V0.z + Math.cos(sa) * 15, sy2 = CL.height(sx2, sz2);
      place([{ geo: box(3, 0.9, 1.4, 0, 0.45, 0), color: 0x6a4a30 }, { geo: box(0.12, 2.4, 0.12, -1.4, 1.2, -0.6), color: 0x4a3020 }, { geo: box(0.12, 2.4, 0.12, 1.4, 1.2, -0.6), color: 0x4a3020 }, { geo: K.xf(new THREE.BoxGeometry(3.4, 0.08, 2.0), 0, 2.4, 0.2, -0.25, 0, 0), color: [0xc83a3a, 0x3a6ac8, 0xd8a030, 0x3a9a5a][st] }, { geo: box(0.4, 0.3, 0.4, -0.7, 1.05, 0), color: 0xd86a30 }, { geo: box(0.5, 0.25, 0.4, 0.6, 1.02, 0.1), color: 0x8ac040 }], sx2, sz2, sa + Math.PI, sy2).forEach(function (q2) { houseItems.push(q2); });
      CL.addBox(sx2, sz2, 1.6, 0.8, sa + Math.PI); }
    // palisade with two gates (toward the castle road and the camp road)
    var posts = new THREE.InstancedMesh(K.merge([{ geo: new THREE.CylinderGeometry(0.32, 0.36, 5, 6).translate(0, 2.5, 0), color: 0x5a4030 }, { geo: new THREE.ConeGeometry(0.34, 0.8, 6).translate(0, 5.4, 0), color: 0x5a4030 }]), CL.surface(K.mergedMaterial({ roughness: 0.85 }), { id: CL.S.WOOD, scale: 1.4, bump: 0.03 }), 420), pn = 0, M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), S4 = new THREE.Vector3(1, 1, 1), P4 = new THREE.Vector3();
    var gates = [];
    ROADS.forEach(function (rd) { var b = rd[1]; gates.push(Math.atan2(b[0] - V0.x, b[1] - V0.z)); });
    for (var pa = 0; pa < Math.PI * 2; pa += 0.7 / PL.village.r) {
      var gate = gates.some(function (g) { var d = Math.atan2(Math.sin(pa - g), Math.cos(pa - g)); return Math.abs(d) < 0.09; }); if (gate) continue;
      var px = V0.x + Math.sin(pa) * PL.village.r, pz = V0.z + Math.cos(pa) * PL.village.r; P4.set(px, CL.height(px, pz) - 0.4, pz); Q4.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.08, 0, (rnd() - 0.5) * 0.08)); S4.set(1, 0.85 + rnd() * 0.3, 1); M4.compose(P4, Q4, S4); posts.setMatrixAt(pn++, M4); if (pn % 2 === 0) CL.addCircle(px, pz, 0.8);
    }
    posts.count = pn; posts.castShadow = true; posts.receiveShadow = true; scene.add(posts);
    // gate arches
    gates.forEach(function (g) { var gx = V0.x + Math.sin(g) * PL.village.r, gz = V0.z + Math.cos(g) * PL.village.r, gy = CL.height(gx, gz); place([{ geo: box(0.6, 7, 0.6, -3.4, 3.5, 0), color: 0x4a3020 }, { geo: box(0.6, 7, 0.6, 3.4, 3.5, 0), color: 0x4a3020 }, { geo: box(8, 0.7, 0.8, 0, 6.6, 0), color: 0x4a3020 }, { geo: box(3, 1.2, 0.12, 0, 5.6, 0.45), color: 0x7a2a24 }], gx, gz, g, gy).forEach(function (q2) { houseItems.push(q2); }); lanterns.push(new THREE.Vector3(gx + Math.cos(g) * 3.4, gy + 5.5, gz - Math.sin(g) * 3.4)); });

    /* --- Greywatch: curtain walls, towers, keep (one corner ruined) */
    var C0 = PL.castle, cyy = CL.height(C0.x, C0.z) - 0.5, W2 = 26, wallH = 9;
    var cyaw = Math.atan2(PL.village.x - C0.x, PL.village.z - C0.z);   // the gate faces the village
    var sItems = [];
    function wall(x0, z0, x1, z1, h, ruined) {
      var L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      sItems.push({ geo: K.xf(new THREE.BoxGeometry(2.4, h, L), mx, h / 2, mz, 0, yaw, 0), color: 0x9a968c });
      var nC = Math.floor(L / 1.6); for (var c = 0; c < nC; c += 2) { if (ruined && c > nC * 0.4) break; var t = (c + 0.5) / nC; sItems.push({ geo: K.xf(new THREE.BoxGeometry(2.5, 1.1, 0.8), x0 + (x1 - x0) * t, h + 0.55, z0 + (z1 - z0) * t, 0, yaw, 0), color: 0x8a867c }); }
    }
    function tower(x, z, r, h, ruined) { sItems.push({ geo: new THREE.CylinderGeometry(r, r * 1.08, h, 14).translate(x, h / 2, z), color: 0x8e8a80 }); if (!ruined) sItems.push({ geo: new THREE.ConeGeometry(r * 1.25, r * 2.2, 14).translate(x, h + r * 1.1, z), color: 0x3e4048 }); else for (var c = 0; c < 6; c++) { var a = c / 6 * 6.28; sItems.push({ geo: K.xf(new THREE.BoxGeometry(1.4, 1.2 + (c % 3) * 0.8, 1.0), x + Math.cos(a) * r * 0.9, h + 0.5, z + Math.sin(a) * r * 0.9, 0, -a, 0), color: 0x8a867c }); } CL.addCircle(C0.x + 0, C0.z + 0, 0); }
    var corners = [[-W2, -W2], [W2, -W2], [W2, W2], [-W2, W2]];
    for (var cI = 0; cI < 4; cI++) {
      var a0 = corners[cI], a1 = corners[(cI + 1) % 4];
      if (cI === 2) {   // front wall with the gatehouse gap
        wall(a0[0], a0[1], 4.5, W2, wallH); wall(-4.5, W2, a1[0], a1[1], wallH);
        sItems.push({ geo: K.xf(new THREE.BoxGeometry(13, 3, 3), 0, wallH + 1.0, W2, 0, 0, 0), color: 0x8a867c });
        sItems.push({ geo: new THREE.CylinderGeometry(3, 3.2, 14, 12).translate(-7, 7, W2), color: 0x8e8a80 }); sItems.push({ geo: new THREE.CylinderGeometry(3, 3.2, 14, 12).translate(7, 7, W2), color: 0x8e8a80 });
      } else wall(a0[0], a0[1], a1[0], a1[1], cI === 1 ? wallH * 0.6 : wallH, cI === 1);
      tower(a0[0], a0[1], 4.2, cI === 1 ? 8 : 16, cI === 1);
    }
    sItems.push({ geo: box(18, 16, 14, 0, 8, -W2 + 9), color: 0x8a867c }); sItems.push({ geo: box(19, 1.2, 15, 0, 16.6, -W2 + 9), color: 0x7a766c });
    sItems.push({ geo: box(3.6, 5, 0.4, 0, 2.5, -W2 + 16.1), color: 0x2a2018 });
    for (var bn = 0; bn < 3; bn++) sItems.push({ geo: box(1.6, 4.2, 0.1, -5 + bn * 5, 11, -W2 + 16.2), color: 0x7a1e1e });
    var castleGeo = CL.surfMerge(place(sItems, C0.x, C0.z, cyaw, cyy), SURF_TABLE, S_.ASHLAR); var castleMat = CL.surface(K.mergedMaterial({ roughness: 0.92 }), { attr: true, bump: 0.035 }); castleMat.color.setScalar(0.72); CL.surface(stoneMat, { id: S_.ROUGH, scale: 1.4, bump: 0.04 });
    stoneMat.color.setScalar(0.72); var castle = new THREE.Mesh(castleGeo, castleMat); castle.castShadow = true; castle.receiveShadow = true; scene.add(castle);
    // castle colliders (in world space)
    function cw(lx0, lz0, lx1, lz1) { var cs = Math.cos(cyaw), sn = Math.sin(cyaw); function T(x, z) { return [C0.x + x * cs + z * sn, C0.z - x * sn + z * cs]; } var A1 = T(lx0, lz0), B1 = T(lx1, lz1), L = Math.hypot(B1[0] - A1[0], B1[1] - A1[1]); CL.addBox((A1[0] + B1[0]) / 2, (A1[1] + B1[1]) / 2, 1.3, L / 2, Math.atan2(B1[0] - A1[0], B1[1] - A1[1])); }
    cw(-W2, -W2, W2, -W2); cw(W2, -W2, W2, W2); cw(-W2, W2, -W2, -W2); cw(W2, W2, 4.5, W2); cw(-4.5, W2, -W2, W2);
    (function () { var cs = Math.cos(cyaw), sn = Math.sin(cyaw); corners.forEach(function (c) { CL.addCircle(C0.x + c[0] * cs + c[1] * sn, C0.z - c[0] * sn + c[1] * cs, 4.4); }); [[-7, W2], [7, W2]].forEach(function (c) { CL.addCircle(C0.x + c[0] * cs + c[1] * sn, C0.z - c[0] * sn + c[1] * cs, 3.2); }); var kx = 0, kz = -W2 + 9; CL.addBox(C0.x + kx * cs + kz * sn, C0.z - kx * sn + kz * cs, 9.2, 7.2, cyaw); })();
    CL.castleYaw = cyaw;
    CL.arena = new THREE.Vector3(C0.x + Math.sin(cyaw) * 2, cyy + 0.5, C0.z + Math.cos(cyaw) * 2);
    // torches on the gatehouse
    [-1, 1].forEach(function (s2) { lanterns.push(new THREE.Vector3(C0.x + Math.sin(cyaw) * (W2 + 2) + Math.cos(cyaw) * s2 * 4.6, cyy + 5, C0.z + Math.cos(cyaw) * (W2 + 2) - Math.sin(cyaw) * s2 * 4.6)); });

    /* --- Redfang bandit camp */
    var BC = PL.camp, campItems = [];
    for (var tn = 0; tn < 6; tn++) { var ta = tn / 6 * 6.28 + 0.3, tx = BC.x + Math.cos(ta) * 13, tz = BC.z + Math.sin(ta) * 13, ty = CL.height(tx, tz);
      campItems.push({ geo: K.xf(new THREE.ConeGeometry(3, 3.6, 4, 1, true), tx, ty + 1.8, tz, 0, ta, 0), color: tn % 2 ? 0x8a2a20 : 0x7a6a50 }); campItems.push({ geo: K.xf(new THREE.CylinderGeometry(0.06, 0.06, 4.4, 4), tx, ty + 2.2, tz), color: 0x4a3020 }); CL.addCircle(tx, tz, 2.4); }
    for (tn = 0; tn < 40; tn++) { var sa3 = tn / 40 * 6.28; if (Math.abs(Math.atan2(Math.sin(sa3 - Math.atan2(PL.village.z - BC.z, PL.village.x - BC.x)), Math.cos(sa3 - Math.atan2(PL.village.z - BC.z, PL.village.x - BC.x)))) < 0.3) continue; var sx3 = BC.x + Math.cos(sa3) * 24, sz3 = BC.z + Math.sin(sa3) * 24; campItems.push({ geo: K.xf(new THREE.ConeGeometry(0.3, 3.4, 5), sx3, CL.height(sx3, sz3) + 1.2, sz3, Math.sin(sa3) * 0.5, 0, -Math.cos(sa3) * 0.5), color: 0x5a4030 }); }
    var by2 = CL.height(BC.x, BC.z); campItems.push({ geo: new THREE.CylinderGeometry(1.2, 1.4, 0.3, 10).translate(BC.x, by2 + 0.15, BC.z), color: 0x4a4440 });
    campItems.push({ geo: K.xf(new THREE.BoxGeometry(0.15, 7, 0.15), BC.x + 4, by2 + 3.5, BC.z - 3), color: 0x4a3020 }); campItems.push({ geo: K.xf(new THREE.BoxGeometry(0.05, 2.0, 1.6), BC.x + 4, by2 + 6, BC.z - 2.2), color: 0xa01e1e });
    var campMesh = new THREE.Mesh(CL.surfMerge(campItems, SURF_TABLE, S_.CLOTH), CL.surface(K.mergedMaterial({ roughness: 0.85, side: THREE.DoubleSide }), { attr: true, scale: 0.7 })); campMesh.castShadow = true; scene.add(campMesh);
    var campFire = new THREE.PointLight(0xff8030, 3, 22, 2); campFire.position.set(BC.x, by2 + 1.2, BC.z); scene.add(campFire);
    CL.campFire = new THREE.Vector3(BC.x, by2 + 0.5, BC.z);

    /* --- the Hollow crypt: broken columns, arches, graves, dead trees */
    var CR = PL.crypt, cr = [], cry = CL.height(CR.x, CR.z);
    for (var cn = 0; cn < 14; cn++) { var ca = cn / 14 * 6.28, ch = 2 + rnd() * 6; var ccx = CR.x + Math.cos(ca) * 16, ccz = CR.z + Math.sin(ca) * 16; cr.push({ geo: new THREE.CylinderGeometry(0.8, 0.9, ch, 8).translate(ccx, CL.height(ccx, ccz) + ch / 2 - 0.3, ccz), color: 0x7a7a80 }); CL.addCircle(ccx, ccz, 1.0); }
    for (cn = 0; cn < 34; cn++) { var gx2 = CR.x + (rnd() - 0.5) * 50, gz2 = CR.z + (rnd() - 0.5) * 50; if (Math.hypot(gx2 - CR.x, gz2 - CR.z) < 9) continue; cr.push({ geo: K.xf(new THREE.BoxGeometry(1, 1.4, 0.25), gx2, CL.height(gx2, gz2) + 0.6, gz2, (rnd() - 0.5) * 0.3, rnd() * 6, (rnd() - 0.5) * 0.3), color: 0x6a6a70 }); }
    cr.push({ geo: box(10, 1.2, 10, CR.x, cry + 0.3, CR.z), color: 0x5a5a60 }); cr.push({ geo: box(6, 6, 0.9, CR.x, cry + 3.5, CR.z - 3), color: 0x4e4e56 }); cr.push({ geo: box(2.2, 3.6, 1.0, CR.x, cry + 2.3, CR.z - 2.6), color: 0x16141c });
    for (cn = 0; cn < 5; cn++) cr.push({ geo: K.xf(new THREE.OctahedronGeometry(0.7, 0), CR.x + (cn - 2) * 1.6, cry + 1.6 + (cn % 2) * 0.6, CR.z - 1.2, 0, cn, 0, 1, 1.8, 1), color: 0xa070ff, emissive: 1 });
    var cryptMesh = new THREE.Mesh(CL.surfMerge(cr, SURF_TABLE, S_.ROUGH), CL.surface(K.mergedMaterial({ roughness: 0.9, glow: 2.5 }), { attr: true, bump: 0.04 })); cryptMesh.castShadow = true; cryptMesh.receiveShadow = true; scene.add(cryptMesh);
    CL.addBox(CR.x, CR.z - 3, 3.2, 0.6, 0);
    var cryptLight = new THREE.PointLight(0x9a6aff, 2, 30, 2); cryptLight.position.set(CR.x, cry + 3, CR.z); scene.add(cryptLight);

    /* --- Thornwood Lodge: an abandoned hunters' lodge deep in the western woods, now a wolf den */
    var TH = PL.thorn, thy = CL.height(TH.x, TH.z) - 0.2, th = [];
    for (var lg = 0; lg < 9; lg++) { th.push({ geo: K.xf(new THREE.CylinderGeometry(0.28, 0.3, 9, 8), 0, 0.3 + lg * 0.55, -3.2, 0, 0, Math.PI / 2), color: 0x4a3020 }); if (lg < 7) th.push({ geo: K.xf(new THREE.CylinderGeometry(0.28, 0.3, 6.4, 8), -4.3, 0.3 + lg * 0.55, 0, Math.PI / 2, 0, 0), color: 0x3a2618 }); if (lg < 4) th.push({ geo: K.xf(new THREE.CylinderGeometry(0.28, 0.3, 6.4, 8), 4.3, 0.3 + lg * 0.55, 0, Math.PI / 2, 0, 0), color: 0x4a3020 }); }
    th.push({ geo: K.xf(new THREE.BoxGeometry(5.2, 0.18, 7), -2.2, 5.1, -0.2, 0, 0, 0.5), color: 0x6a4a3a }, { geo: K.xf(new THREE.BoxGeometry(3.6, 0.18, 4), 2.6, 2.0, 0.6, 0.3, 0.2, -0.6), color: 0x6a4a3a });
    th.push({ geo: K.xf(new THREE.BoxGeometry(1.4, 6, 1.4), -3.6, 3, -2.6), color: 0x6a645c }, { geo: new THREE.CylinderGeometry(1.1, 1.3, 0.3, 10).translate(3, 0.15, 5), color: 0x4a4440 });
    for (var tt = 0; tt < 5; tt++) { var ta2 = tt / 5 * 6.28 + 0.4, tx2 = Math.cos(ta2) * 14, tz2 = Math.sin(ta2) * 14; th.push({ geo: K.xf(new THREE.CylinderGeometry(0.12, 0.16, 3.2, 6), tx2, 1.6, tz2), color: 0x3a2618 }); for (var an = 0; an < 2; an++) th.push({ geo: K.xf(new THREE.CylinderGeometry(0.03, 0.05, 0.9, 5), tx2 + (an ? 0.25 : -0.25), 3.4, tz2, 0, 0, an ? -0.7 : 0.7), color: 0xd8d0c0 }); }
    for (tt = 0; tt < 18; tt++) { var pa2 = tt / 18 * 6.28; if (tt % 4 === 0) continue; var px2 = Math.cos(pa2) * 22, pz2 = Math.sin(pa2) * 22; th.push({ geo: K.xf(new THREE.ConeGeometry(0.3, 2.6 + (tt % 3) * 0.6, 5), px2, 1.1, pz2, (tt % 2 ? 0.25 : -0.15), 0, (tt % 3 - 1) * 0.2), color: 0x4a3020 }); }
    var thMesh = new THREE.Mesh(CL.surfMerge(place(th, TH.x, TH.z, 0.6, thy), SURF_TABLE, S_.WOOD), houseMat2()); thMesh.castShadow = thMesh.receiveShadow = true; scene.add(thMesh);
    (function () { var cs = Math.cos(0.6), sn = Math.sin(0.6); function T(x, z) { return [TH.x + x * cs + z * sn, TH.z - x * sn + z * cs]; } var b1 = T(0, -3.2); CL.addBox(b1[0], b1[1], 4.6, 0.4, 0.6); var b2 = T(-4.3, 0); CL.addBox(b2[0], b2[1], 0.4, 3.3, 0.6); var b3 = T(-3.6, -2.6); CL.addBox(b3[0], b3[1], 0.8, 0.8, 0.6); })();
    var thFire = new THREE.PointLight(0xff8030, 1.8, 16, 2); thFire.position.set(TH.x, thy + 1.2, TH.z); scene.add(thFire);
    CL.thornFire = (function () { var cs = Math.cos(0.6), sn = Math.sin(0.6); return new THREE.Vector3(TH.x + 3 * cs + 5 * sn, thy + 0.5, TH.z - 3 * sn + 5 * cs); })(); thFire.position.copy(CL.thornFire).add(new THREE.Vector3(0, 0.8, 0));

    /* --- Saltcliff Watch: a cliff-top stone watchtower the Redfang have taken as an outpost */
    var SA = PL.salt, say = CL.height(SA.x, SA.z) - 0.4, sw = [];
    sw.push({ geo: new THREE.CylinderGeometry(4.2, 4.8, 18, 16).translate(0, 9, 0), color: 0x8e8a80 }, { geo: new THREE.CylinderGeometry(5, 5, 1, 16).translate(0, 18.5, 0), color: 0x7a766c });
    for (var mc = 0; mc < 10; mc++) { var ma = mc / 10 * 6.28; sw.push({ geo: K.xf(new THREE.BoxGeometry(1.3, 1.3, 0.8), Math.cos(ma) * 4.6, 19.6, Math.sin(ma) * 4.6, 0, -ma, 0), color: 0x8a867c }); }
    sw.push({ geo: box(2.2, 3.4, 0.6, 0, 1.7, 4.4), color: 0x2a2018 }, { geo: K.xf(new THREE.BoxGeometry(0.08, 8, 0.08), 0, 23, 0), color: 0x3a2618 }, { geo: K.xf(new THREE.BoxGeometry(0.05, 2.2, 3.2), 0, 25.6, 1.6), color: 0xa01e1e });
    for (mc = 0; mc < 4; mc++) { var ta3 = mc / 4 * 6.28 + 0.7, tx3 = Math.cos(ta3) * 15, tz3 = Math.sin(ta3) * 15; sw.push({ geo: K.xf(new THREE.ConeGeometry(2.6, 3.2, 4, 1, true), tx3, 1.6, tz3, 0, ta3, 0), color: mc % 2 ? 0x8a2a20 : 0x7a6a50 }); }
    for (mc = 0; mc < 34; mc++) { var sa4 = mc / 34 * 6.28; if (mc % 9 === 0) continue; sw.push({ geo: K.xf(new THREE.ConeGeometry(0.3, 3.4, 5), Math.cos(sa4) * 26, 1.2, Math.sin(sa4) * 26, Math.sin(sa4) * 0.4, 0, -Math.cos(sa4) * 0.4), color: 0x5a4030 }); }
    sw.push({ geo: new THREE.CylinderGeometry(1.2, 1.4, 0.3, 10).translate(8, 0.15, 6), color: 0x4a4440 });
    var swMesh = new THREE.Mesh(CL.surfMerge(place(sw, SA.x, SA.z, 0, say), SURF_TABLE, S_.ASHLAR), houseMat2()); swMesh.castShadow = swMesh.receiveShadow = true; scene.add(swMesh);
    CL.addCircle(SA.x, SA.z, 5.0); for (mc = 0; mc < 4; mc++) { var ta5 = mc / 4 * 6.28 + 0.7; CL.addCircle(SA.x + Math.cos(ta5) * 15, SA.z + Math.sin(ta5) * 15, 2.2); }
    CL.saltFire = new THREE.Vector3(SA.x + 8, say + 0.6, SA.z + 6); var saFire = new THREE.PointLight(0xff8030, 2.4, 20, 2); saFire.position.copy(CL.saltFire).add(new THREE.Vector3(0, 0.8, 0)); scene.add(saFire);
    lanterns.push(new THREE.Vector3(SA.x, say + 20.5, SA.z + 4.4));
    function houseMat2() { if (!CL._hm2) { CL._hm2 = CL.surface(K.mergedMaterial({ roughness: 0.85, side: THREE.DoubleSide }), { attr: true, bump: 0.03 }); CL._hm2.color.setScalar(0.85); } return CL._hm2; }

    /* --- waystones: carved standing stones at every landmark; touch one to travel to any other you've found */
    CL.WAYS = {};
    Object.keys(PL).forEach(function (k) {
      if (k === 'lake') return;
      var p = PL[k], a = Math.atan2(-p.x, -p.z), d = k === 'village' ? 20 : p.r + 6, wx2 = p.x + Math.sin(a) * d, wz2 = p.z + Math.cos(a) * d;
      if (k === 'castle') { wx2 = p.x + Math.sin(CL.castleYaw) * (p.r + 12); wz2 = p.z + Math.cos(CL.castleYaw) * (p.r + 12); }
      if (CL.roadD(wx2, wz2) < 3) { wx2 += 4; }
      var wy2 = CL.height(wx2, wz2) - 0.2;
      CL.WAYS[k] = new THREE.Vector3(wx2, wy2, wz2);
      var it = [{ geo: K.xf(new THREE.CylinderGeometry(1.1, 1.3, 0.4, 7), 0, 0.2, 0), color: 0x6a645c }, { geo: K.xf(new THREE.BoxGeometry(0.8, 3.2, 0.5), 0, 1.9, 0, 0.04, 0, 0.03, 1, 1, 1), color: 0x9a968c }, { geo: K.xf(new THREE.BoxGeometry(0.5, 0.5, 0.06), 0, 2.4, 0.27, 0, 0, Math.PI / 4), color: 0x7ac8ff, emissive: 1 }, { geo: K.xf(new THREE.BoxGeometry(0.5, 0.5, 0.06), 0, 2.4, -0.27, 0, 0, Math.PI / 4), color: 0x7ac8ff, emissive: 1 }];
      var m = new THREE.Mesh(CL.surfMerge(place(it, wx2, wz2, a, wy2), SURF_TABLE, S_.ASHLAR), houseMat2()); m.castShadow = true; scene.add(m); CL.addCircle(wx2, wz2, 0.7);
    });

    // houses + windows as two draw calls
    var houseMat = K.mergedMaterial({ roughness: 0.82, side: THREE.DoubleSide }); houseMat.color.setScalar(0.9); CL.surface(houseMat, { attr: true, bump: 0.03 }); var houses = new THREE.Mesh(CL.surfMerge(houseItems, SURF_TABLE, S_.WOOD), houseMat); houses.castShadow = true; houses.receiveShadow = true; scene.add(houses);
    var wins = new THREE.Mesh(K.merge(winItems), winMat); scene.add(wins);
    // lanterns: glow sprites (cheap) + a few real lights near the square
    var lampMat = new THREE.SpriteMaterial({ map: K.glowTex(), color: 0xffb860, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    var lamps = lanterns.map(function (p) { var sp = new THREE.Sprite(lampMat); sp.position.copy(p); sp.scale.setScalar(2.2); scene.add(sp); var post = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.35, 0.25), new THREE.MeshStandardMaterial({ color: 0x2a2a2e, emissive: 0xffb050, emissiveIntensity: 1 })); post.position.copy(p); scene.add(post); return sp; });
    var squareLight = new THREE.PointLight(0xffb060, 0, 40, 2); squareLight.position.set(V0.x, wy + 6, V0.z); scene.add(squareLight);

    /* --- trees, rocks */
    function okTree(x, z) {
      if (!CL.inBounds(x, z) || CL.height(x, z) < 1 || CL.slope(x, z) > 0.6 || CL.roadD(x, z) < 6) return false;
      for (var k2 in PL) if (dist(x, z, PL[k2]) < PL[k2].r + (k2 === 'village' ? 10 : 8)) return false;
      return true;
    }
    // trees: bark-shaded trunks and limbs + alpha-cut leaf cards (a painted leaf atlas) with crown-shaped normals,
    // the way production foliage is built, instead of solid blobs
    var leafTex = K.canvasTex(512, 256, function (g) {
      var lr = K.rng(77), i, x, y, a, v;
      for (i = 0; i < 170; i++) {   // broadleaf cluster (left half)
        a = lr() * 6.283; var rr = Math.sqrt(lr()) * 104; x = 128 + Math.cos(a) * rr; y = 128 + Math.sin(a) * rr; v = 150 + lr() * 105;
        g.save(); g.translate(x, y); g.rotate(a + (lr() - 0.5) * 1.6); g.fillStyle = 'rgb(' + Math.round(v * (0.86 + lr() * 0.1)) + ',' + Math.round(v) + ',' + Math.round(v * (0.72 + lr() * 0.15)) + ')';
        g.beginPath(); g.moveTo(-13, 0); g.quadraticCurveTo(-2, -7, 13, 0); g.quadraticCurveTo(-2, 7, -13, 0); g.fill();
        g.strokeStyle = 'rgba(40,50,20,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-12, 0); g.lineTo(12, 0); g.stroke(); g.restore();
      }
      for (i = 0; i < 9; i++) {      // needle sprays (right half)
        var y0 = 20 + i * 27, x0 = 268, len = 210 + lr() * 20; v = 140 + lr() * 80;
        g.fillStyle = 'rgba(' + Math.round(v * 0.7) + ',' + Math.round(v * 0.85) + ',' + Math.round(v * 0.65) + ',0.75)'; g.beginPath(); g.ellipse(x0 + len / 2, y0 + 2, len / 2, 9, 0, 0, 6.283); g.fill();
        g.strokeStyle = 'rgb(' + Math.round(v * 0.7) + ',' + Math.round(v * 0.62) + ',' + Math.round(v * 0.5) + ')'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + len, y0 + (lr() - 0.5) * 6); g.stroke();
        for (var t2 = 0; t2 < 70; t2++) { var px = x0 + t2 / 70 * len, sd = t2 % 2 ? 1 : -1, nl = 9 + lr() * 6 * (1 - t2 / 90); v = 150 + lr() * 100;
          g.strokeStyle = 'rgb(' + Math.round(v * 0.8) + ',' + Math.round(v) + ',' + Math.round(v * 0.78) + ')'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(px, y0); g.lineTo(px + 5, y0 + sd * nl); g.stroke(); }
      }
    });
    leafTex.anisotropy = 8;
    function card(items, cx, cy, cz, sz, rx, ry, rz, color, crown, needle, w2) {
      var g = new THREE.PlaneGeometry(sz * (w2 || 1), sz), uv = g.attributes.uv, nm = g.attributes.normal, ps = g.attributes.position, v3 = new THREE.Vector3();
      for (var q = 0; q < uv.count; q++) uv.setX(q, uv.getX(q) * 0.5 + (needle ? 0.5 : 0));
      g = K.xf(g, cx, cy, cz, rx, ry, rz); ps = g.attributes.position; nm = g.attributes.normal;
      for (q = 0; q < ps.count; q++) { v3.set(ps.getX(q) - crown.x, (ps.getY(q) - crown.y) * 1.3, ps.getZ(q) - crown.z).normalize(); v3.y = v3.y * 0.7 + 0.3; v3.normalize(); nm.setXYZ(q, v3.x, v3.y, v3.z); }
      items.push({ geo: g, color: color });
    }
    function oak() {
      var r = K.rng(5), wd = [{ geo: new THREE.CylinderGeometry(0.3, 0.62, 5, 10).translate(0, 2.5, 0), color: 0x4e3826 }], lf = [], C = new THREE.Vector3(0, 6.2, 0);
      [[1.2, 4.2, 0.4, -0.9], [-1.1, 4.6, -0.3, 0.8], [0.2, 4.9, 1.1, 0.2], [-0.3, 5.3, -1.0, -0.3]].forEach(function (b) { wd.push({ geo: K.xf(new THREE.CylinderGeometry(0.08, 0.18, 2.8, 6), b[0] * 0.55, b[1], b[2] * 0.55, b[2] * 0.6, 0, b[3]), color: 0x4e3826 }); });
      var greens = [0x4e8a34, 0x5a9a3c, 0x68a844, 0x4a8030, 0x74b04a, 0x44782e];
      for (var q = 0; q < 16; q++) { var a = r() * 6.28, rr = q < 2 ? r() * 0.6 : 1.0 + r() * 2.0, y = 5.0 + r() * 3.2 - rr * 0.25, sz = 2.2 + r() * 1.3;
        for (var c2 = 0; c2 < 3; c2++) card(lf, Math.cos(a) * rr, y, Math.sin(a) * rr, sz, r() * 6.28, r() * 6.28, r() * 6.28, greens[(q + c2) % greens.length], C); }
      return { wood: wd, leaf: lf };
    }
    function birch() {
      var r = K.rng(9), wd = [{ geo: new THREE.CylinderGeometry(0.14, 0.24, 8, 9).translate(0, 4, 0), color: 0xd8d4c8 }], lf = [], C = new THREE.Vector3(0, 6.6, 0);
      for (var b = 0; b < 3; b++) wd.push({ geo: K.xf(new THREE.CylinderGeometry(0.04, 0.08, 1.8, 5), Math.cos(b * 2.1) * 0.4, 5 + b * 0.8, Math.sin(b * 2.1) * 0.4, Math.sin(b * 2.1) * 0.7, 0, -Math.cos(b * 2.1) * 0.7), color: 0xd8d4c8 });
      for (var q = 0; q < 12; q++) { var a = r() * 6.28, rr = 0.3 + r() * 1.3; for (var c2 = 0; c2 < 2; c2++) card(lf, Math.cos(a) * rr, 5.0 + r() * 3.6, Math.sin(a) * rr, 1.5 + r() * 0.9, r() * 6.28, r() * 6.28, r() * 6.28, [0x8ab448, 0x9cc054, 0x7aa43e][q % 3], C); }
      return { wood: wd, leaf: lf };
    }
    function pine() {
      var r = K.rng(13), wd = [{ geo: new THREE.CylinderGeometry(0.1, 0.38, 9.5, 8).translate(0, 4.75, 0), color: 0x4a3226 }], lf = [];
      for (var t3 = 0; t3 < 9; t3++) { var y = 2.2 + t3 * 0.85, rad = 2.7 - t3 * 0.27, nb = 9 - Math.floor(t3 / 3), C = new THREE.Vector3(0, y + 1.5, 0);
        for (var q = 0; q < nb; q++) { var a = q / nb * 6.28 + t3 * 0.7 + r() * 0.3, dr = rad * 0.5;
          // a drooping branch card pointing outward, plus a crossed copy so it has volume
          card(lf, Math.cos(a) * dr, y - 0.15, Math.sin(a) * dr, rad * 0.75, -Math.PI / 2 + 0.35, -a, 0, [0x2e5a34, 0x34623a, 0x2a5230][q % 3], C, true, 1.4);
          card(lf, Math.cos(a) * dr, y - 0.1, Math.sin(a) * dr, rad * 0.55, 0, -a + Math.PI / 2, 0.35, [0x2a5230, 0x305c36][q % 2], C, true, 1.4); } }
      for (var t4 = 0; t4 < 6; t4++) { var cg = new THREE.ConeGeometry(2.1 - t4 * 0.3, 2.3, 10, 2, true), cp = cg.attributes.position; for (var q4 = 0; q4 < cp.count; q4++) { if (cp.getY(q4) < -1.1) { var j4 = 0.8 + ((q4 * 7919) % 13) / 13 * 0.45; cp.setX(q4, cp.getX(q4) * j4); cp.setZ(q4, cp.getZ(q4) * j4); cp.setY(q4, cp.getY(q4) - (j4 - 0.8) * 0.8); } } cg.computeVertexNormals();
        lf.push({ geo: K.xf(cg, 0, 2.9 + t4 * 1.2, 0, 0, t4 * 0.5, 0), color: [0x1e4026, 0x22462a][t4 % 2] }); }
      lf.push({ geo: K.xf(new THREE.ConeGeometry(0.5, 1.6, 6), 0, 10.2, 0), color: 0x2a5230 });
      return { wood: wd, leaf: lf };
    }
    function bush() {
      var r = K.rng(3), lf = [], C = new THREE.Vector3(0, 0.2, 0);
      for (var q = 0; q < 7; q++) { var a = q * 0.9, rr = q ? 0.5 : 0; for (var c2 = 0; c2 < 2; c2++) card(lf, Math.cos(a) * rr, 0.55 + r() * 0.35, Math.sin(a) * rr, 1.0 + r() * 0.4, r() * 6.28, r() * 6.28, r() * 6.28, [0x4e8a34, 0x5a9a3c, 0x44782e][q % 3], C); }
      for (var f = 0; f < 7; f++) lf.push({ geo: K.xf(new THREE.IcosahedronGeometry(0.06, 0), Math.cos(f) * 0.6, 0.95, Math.sin(f) * 0.6), color: [0xe8e0f0, 0xd84a5a, 0xf0c840][f % 3] });
      return { leaf: lf };
    }
    function fern() { var it = []; for (var q = 0; q < 7; q++) { var a = q / 7 * 6.28; it.push({ geo: K.xf(new THREE.BoxGeometry(0.16, 0.02, 0.9), Math.cos(a) * 0.38, 0.3, Math.sin(a) * 0.38, 0, -a + Math.PI / 2, 0).applyMatrix4(new THREE.Matrix4()), color: q % 2 ? 0x3a7a2c : 0x46862e }); } it.forEach(function (o, q) { var a = q / 7 * 6.28; o.geo = K.xf(new THREE.BoxGeometry(0.16, 0.02, 0.95).translate(0, 0, 0.45), 0, 0.12, 0, 0.55, a, 0); }); return K.merge(it); }
    function rock() { var g = new THREE.DodecahedronGeometry(1, 1), p2 = g.attributes.position, v3 = new THREE.Vector3(); for (var q2 = 0; q2 < p2.count; q2++) { v3.fromBufferAttribute(p2, q2); v3.multiplyScalar(0.75 + K.noise2(v3.x * 2 + 1, v3.z * 2 + v3.y) * 0.5); v3.y *= 0.7; p2.setXYZ(q2, v3.x, v3.y, v3.z); } g.computeVertexNormals(); return K.merge([{ geo: g, color: 0x8a8880 }]); }
    function scatter(geoFn, m, count, test, colR) {
      var src = geoFn(), ims = [];
      if (src.isBufferGeometry) ims.push(new THREE.InstancedMesh(src, m, count));
      else { if (src.wood) ims.push(new THREE.InstancedMesh(CL.surfMerge(src.wood, null, CL.S.BARK), barkMat, count)); if (src.leaf) ims.push(new THREE.InstancedMesh(K.merge(src.leaf), foliage, count)); }
      var im = { setMatrixAt: function (i, M) { ims.forEach(function (o) { o.setMatrixAt(i, M); }); } }, n = 0, tries = 0, E = new THREE.Euler();
      while (n < count && tries++ < count * 30) { var x = (rnd() - 0.5) * 1180, z = (rnd() - 0.5) * 1180, sc2 = test(x, z); if (!sc2) continue; P4.set(x, CL.height(x, z) - 0.2, z); Q4.setFromEuler(E.set((rnd() - 0.5) * 0.06, rnd() * 6.28, (rnd() - 0.5) * 0.06)); S4.set(sc2, sc2 * (0.85 + rnd() * 0.3), sc2); M4.compose(P4, Q4, S4); im.setMatrixAt(n++, M4); if (colR) CL.addCircle(x, z, colR * sc2); }
      ims.forEach(function (o) { o.count = n; o.castShadow = true; o.receiveShadow = true; scene.add(o); }); return ims[0];
    }
    var nT = tier === 'low' ? 0.5 : 1;
    // foliage sways in the wind (stronger in storms). Shared uniform object, so every instanced tree reads it.
    var windU = CL.windU = { value: 0 }, gustU = CL.gustU = { value: 0 };
    function sway(m2, foliageCard) {
      var obc = m2.onBeforeCompile;
      m2.onBeforeCompile = function (sh, rr) {
        obc.call(this, sh, rr); sh.uniforms.uWind = windU; sh.uniforms.uGust = gustU;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind; uniform float uGust;')
          .replace('#include <begin_vertex>', ['#include <begin_vertex>', '#ifdef USE_INSTANCING', ' vec2 ip = vec2(instanceMatrix[3].x, instanceMatrix[3].z);', '#else', ' vec2 ip = vec2(0.0);', '#endif',
            '{ float sw = max(0.0, transformed.y - 1.2); float wp = uWind*1.3 + ip.x*0.13 + ip.y*0.11; float k = 0.035 + uGust*0.06;',
            '  transformed.x += (sin(wp) + 0.4*sin(wp*2.7 + transformed.y)) * k * sw; transformed.z += cos(wp*0.8) * k * 0.7 * sw;',
            foliageCard ? '  transformed += vec3(sin(uWind*4.0 + transformed.y*3.0 + ip.x), cos(uWind*3.3 + transformed.x*3.0), sin(uWind*3.7 + transformed.z*3.0)) * (0.02 + uGust*0.04) * min(sw, 3.0) * 0.3; }' : '}'].join('\n'));
        if (foliageCard) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 geometryNormal = normal;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb*0.06;');
      };
      var pk = m2.customProgramCacheKey ? m2.customProgramCacheKey.bind(m2) : null; m2.customProgramCacheKey = function () { return (pk ? pk() : '') + (foliageCard ? 'swayF' : 'sway'); };
      return m2;
    }
    var leaf = sway(K.mergedMaterial({ roughness: 0.85 }));
    var foliage = sway(K.mergedMaterial({ roughness: 0.8, side: THREE.DoubleSide }), true); foliage.map = leafTex; foliage.alphaTest = 0.36;
    var barkMat = sway(CL.surface(K.mergedMaterial({ roughness: 0.95 }), { id: CL.S.BARK, scale: 2.2, bump: 0.05, fade: 60 }));
    mat = leaf;
    scatter(oak, mat, Math.round(1100 * nT), function (x, z) { if (!okTree(x, z)) return 0; var f = K.fbm2(x * 0.007 + 20, z * 0.007, 3); return rnd() < ss(0.42, 0.62, f) ? 0.75 + rnd() * 0.55 : 0; }, 0.6);
    scatter(pine, mat, Math.round(1000 * nT), function (x, z) { if (!okTree(x, z)) return 0; var f = K.fbm2(x * 0.006 - 30, z * 0.006 + 8, 3); return rnd() < ss(0.48, 0.66, f) || Math.max(Math.abs(x), Math.abs(z)) > 280 && rnd() < 0.5 ? 0.8 + rnd() * 0.6 : 0; }, 0.45);
    scatter(birch, leaf, Math.round(420 * nT), function (x, z) { if (!okTree(x, z)) return 0; var f = K.fbm2(x * 0.009 + 50, z * 0.009 - 11, 3); return rnd() < ss(0.5, 0.66, f) * 0.8 ? 0.8 + rnd() * 0.4 : 0; }, 0.35);
    function okSmall(x, z) { if (!CL.inBounds(x, z) || CL.height(x, z) < 0.6 || CL.roadD(x, z) < 4) return false; for (var k2 in PL) if (dist(x, z, PL[k2]) < PL[k2].r + 2) return false; return true; }
    scatter(bush, foliage, Math.round(2200 * nT), function (x, z) { if (!okSmall(x, z)) return 0; var f = K.fbm2(x * 0.012 + 3, z * 0.012 + 9, 3); return rnd() < 0.15 + ss(0.45, 0.65, f) * 0.6 ? 0.7 + rnd() * 0.7 : 0; });
    scatter(fern, leaf, Math.round(2600 * nT), function (x, z) { if (!okSmall(x, z)) return 0; var f = K.fbm2(x * 0.007 + 20, z * 0.007, 3); return rnd() < ss(0.38, 0.6, f) ? 0.8 + rnd() * 0.8 : 0; });
    scatter(rock, stoneMat, Math.round(1600 * nT), function (x, z) { if (!okSmall(x, z)) return 0; return rnd() < 0.5 ? 0.15 + Math.pow(rnd(), 2) * 0.5 : 0; });
    scatter(rock, stoneMat, 520, function (x, z) { if (!CL.inBounds(x, z) || CL.roadD(x, z) < 5) return 0; for (var k2 in PL) if (dist(x, z, PL[k2]) < PL[k2].r) return 0; return rnd() < 0.4 + CL.slope(x, z) ? 0.4 + Math.pow(rnd(), 2.5) * 3 : 0; }, 0.8);

    /* --- GPU grass with wildflowers */
    var hm = new Float32Array(P * P * 4); for (k = 0; k < P * P; k++) { hm[k * 4] = H[k]; hm[k * 4 + 1] = G[k]; }
    var hmTex = new THREE.DataTexture(hm, P, P, THREE.RGBAFormat, THREE.FloatType); hmTex.minFilter = hmTex.magFilter = THREE.NearestFilter; hmTex.needsUpdate = true;
    var GN = tier === 'high' ? 52000 : tier === 'balanced' ? 30000 : 12000, GS = tier === 'low' ? 54 : 70;
    var bl = new THREE.InstancedBufferGeometry();
    // each instance is a clump of 6 curved blades (blade 0 can carry a flower): far denser and softer than single blades
    (function () {
      var P2 = [], B2 = [], I2 = [], cr2 = K.rng(17), NBL = 6;
      for (var b = 0; b < NBL; b++) {
        var ox = (cr2() - 0.5) * 0.34, oz = (cr2() - 0.5) * 0.34, a = cr2() * 6.283, w = 0.028 + cr2() * 0.022, hh = 0.7 + cr2() * 0.5, lean = 0.12 + cr2() * 0.3, la = cr2() * 6.283, base = P2.length / 3;
        var ca = Math.cos(a), sa = Math.sin(a);
        [[0, 1], [0.35, 0.86], [0.68, 0.58], [1, 0]].forEach(function (r, j) {
          var y = r[0], ww = w * r[1], lx = Math.cos(la) * lean * y * y, lz = Math.sin(la) * lean * y * y;
          if (j < 3) { P2.push(ox - ca * ww + lx, y * hh, oz - sa * ww + lz, ox + ca * ww + lx, y * hh, oz + sa * ww + lz); B2.push(b, b); }
          else { P2.push(ox + lx, y * hh, oz + lz); B2.push(b); }
        });
        I2.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4, base + 3, base + 5, base + 4, base + 4, base + 5, base + 6);
      }
      bl.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); bl.setAttribute('blade', new THREE.Float32BufferAttribute(B2, 1)); bl.setIndex(I2);
    })();
    var inst = new Float32Array(GN * 4), gr = K.rng(91); for (k = 0; k < GN * 4; k++) inst[k] = gr();
    bl.setAttribute('inst', new THREE.InstancedBufferAttribute(inst, 4)); bl.instanceCount = GN;
    var grassU = { uHM: { value: hmTex }, uCenter: { value: new THREE.Vector3() }, uTime: { value: 0 }, uSize: { value: GS }, uLight: { value: new THREE.Vector3(1, 1, 1) }, uFogC: { value: new THREE.Color() }, uFogD: { value: 0.002 }, uSunDir: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3() } };
    var grass = new THREE.Mesh(bl, new THREE.ShaderMaterial({
      uniforms: grassU, side: THREE.DoubleSide,
      vertexShader: ['attribute vec4 inst; attribute float blade; uniform sampler2D uHM; uniform vec3 uCenter; uniform float uTime,uSize;', 'varying float vT; varying float vFogD; varying float vR; varying float vF; varying vec3 vWP; varying float vPatch;',
        'vec4 tx(vec2 ij){ return texture2D(uHM, (ij+0.5)/' + P.toFixed(1) + '); }',
        'vec2 hm(vec2 w){ vec2 p=(w+' + HALF.toFixed(1) + ')/' + STEP.toFixed(4) + '; p=clamp(p,vec2(0.0),vec2(' + (N - 0.01).toFixed(2) + ')); vec2 i=floor(p), f=p-i; vec2 a=tx(i).rg, b=tx(i+vec2(1,0)).rg, c=tx(i+vec2(0,1)).rg, d=tx(i+vec2(1,1)).rg; return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }',
        'float gh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*14375.5); }',
        'float gn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(gh(i),gh(i+vec2(1,0)),f.x), mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x), f.y); }',
        'void main(){ vec2 wp = inst.xy*uSize; wp = mod(wp - uCenter.xz + uSize*0.5, uSize) - uSize*0.5 + uCenter.xz;',
        '  vec2 hg = hm(wp); float dist = length(wp-uCenter.xz); float g = hg.y*(1.0-smoothstep(uSize*0.3, uSize*0.48, dist));',
        '  vPatch = gn(wp*0.08)*0.65 + gn(wp*0.3)*0.35;',
        '  vF = step(0.93, inst.z)*step(blade, 0.5); float hgt = (0.2 + inst.z*0.28 + vPatch*0.22)*g*(1.0+vF*0.45); vT = position.y/1.2; vR = fract(inst.w*7.0 + blade*0.37);',
        '  vec3 p = position; p.y *= hgt; p.xz *= 0.8 + inst.z*0.6; float an = inst.w*6.2831; float cs=cos(an), sn=sin(an); p.xz = vec2(p.x*cs-p.z*sn, p.x*sn+p.z*cs);',
        '  float w = sin(uTime*1.4 + wp.x*0.11 + wp.y*0.08)*0.55 + sin(uTime*2.9 + wp.x*0.6 - wp.y*0.35 + blade)*0.2 + gn(wp*0.05 + vec2(uTime*0.25, 0.0))*0.6; vec2 bend = vec2(0.7,-0.5)*(w*0.2+0.08)*vT*vT*hgt*2.2;',
        '  vec2 dp = wp-uCenter.xz; float dl=length(dp); if(dl<1.3 && dl>0.001) bend += dp/dl*(1.3-dl)*0.8*vT; p.xz += bend;',
        '  vec3 world = vec3(wp.x, hg.x, wp.y) + p; if(g < 0.04) world.y -= 100.0; vWP = world; vec4 mv = viewMatrix*vec4(world,1.0); vFogD = length(mv.xyz); gl_Position = projectionMatrix*mv; }'].join('\n'),
      fragmentShader: ['uniform float uFogD; uniform vec3 uLight,uFogC,uSunDir,uSun; varying float vT; varying float vFogD; varying float vR; varying float vF; varying vec3 vWP; varying float vPatch;',
        'void main(){ vec3 base = vec3(0.09,0.16,0.04); vec3 lush = mix(vec3(0.3,0.52,0.14), vec3(0.42,0.6,0.18), vR); vec3 dry = mix(vec3(0.46,0.46,0.2), vec3(0.55,0.5,0.26), vR);',
        '  vec3 tip = mix(lush, dry, smoothstep(0.55, 0.85, vPatch)*0.8); vec3 col = mix(base, tip, smoothstep(0.0, 0.9, vT)); col *= 0.82 + vR*0.3;',
        '  if(vF>0.5 && vT>0.78){ col = vR<0.25 ? vec3(0.95,0.8,0.22) : vR<0.5 ? vec3(0.95,0.95,0.98) : vR<0.75 ? vec3(0.62,0.42,0.92) : vec3(0.9,0.28,0.3); }',
        '  vec3 v = normalize(cameraPosition - vWP); float sss = pow(max(dot(-v, uSunDir),0.0),3.0)*vT*vT; float ao = mix(0.7, 1.05, vT);',
        '  col = col*uLight*ao + uSun*sss*0.55*tip;',
        '  float fd = 1.0-exp(-uFogD*uFogD*vFogD*vFogD); col = mix(col, uFogC, fd); gl_FragColor = vec4(col,1.0); }'].join('\n')
    }));
    grass.frustumCulled = false; scene.add(grass);

    CL.fx = K.Particles(scene, tier === 'low' ? 600 : 1400);
    CL.dust = K.Particles(scene, 600, { normal: true });

    /* --- day / night: 12-minute day, starts mid-morning. Night: moonlight, lanterns, glowing windows */
    var DAY = 720, LOOK = {
      day: { sun: [1.0, 0.93, 0.8], sunI: 1.6, hemi: [0.55, 0.68, 0.92], hemiG: [0.26, 0.24, 0.16], hemiI: 0.3, top: [0.12, 0.3, 0.7], hor: [0.62, 0.72, 0.84], fog: 0.0017 },
      gold: { sun: [1.0, 0.6, 0.3], sunI: 1.45, hemi: [0.62, 0.5, 0.5], hemiG: [0.26, 0.18, 0.12], hemiI: 0.3, top: [0.16, 0.22, 0.48], hor: [0.95, 0.58, 0.36], fog: 0.0022 },
      night: { sun: [0.55, 0.65, 1.0], sunI: 0.26, hemi: [0.22, 0.3, 0.5], hemiG: [0.06, 0.06, 0.08], hemiI: 0.22, top: [0.01, 0.02, 0.06], hor: [0.06, 0.08, 0.16], fog: 0.0034 }
    };
    var skyS = CL.sky = { t: DAY * 0.3, night: 0, get hour() { return (skyS.t / DAY * 24 + 6) % 24; } };
    var sunDir = new THREE.Vector3(), fogC = new THREE.Color(), tmpA = [0, 0, 0];
    function mix3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
    var envMats = null, lastEnvK = -1;

    /* --- weather: clear / overcast / rain, drifting every few minutes. Rain = GPU streaks around the camera */
    var WX = CL.weather = { state: 'clear', next: 150, wet: 0, cloud: 0.1, flash: 0, bolt: 0 };
    CL.weatherWet = 0;
    var RN = tier === 'low' ? 1400 : 3200, rpos = new Float32Array(RN * 6), rseed = new Float32Array(RN * 6);
    for (var ri = 0; ri < RN; ri++) { var sx = Math.random(), sy = Math.random(), sz = Math.random(); for (var e2 = 0; e2 < 2; e2++) { rseed[ri * 6 + e2 * 3] = sx; rseed[ri * 6 + e2 * 3 + 1] = sy; rseed[ri * 6 + e2 * 3 + 2] = sz; rpos[ri * 6 + e2 * 3 + 1] = e2; } }
    var rgeo = new THREE.BufferGeometry(); rgeo.setAttribute('position', new THREE.BufferAttribute(rpos, 3)); rgeo.setAttribute('aSeed', new THREE.BufferAttribute(rseed, 3));
    var rainU = { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uWet: { value: 0 }, uCol: { value: new THREE.Vector3(0.7, 0.75, 0.85) } };
    var rain = new THREE.LineSegments(rgeo, new THREE.ShaderMaterial({
      uniforms: rainU, transparent: true, depthWrite: false, fog: false,
      vertexShader: 'attribute vec3 aSeed; uniform vec3 uCam; uniform float uTime; varying float vA;' +
        'void main(){ vec3 b = vec3(36.0, 24.0, 36.0); vec3 o = aSeed*b; o.y = mod(o.y - uTime*(17.0+aSeed.x*5.0), b.y);' +
        ' vec3 w = uCam + vec3(mod(o.x - uCam.x, b.x) - b.x*0.5, o.y - b.y*0.45, mod(o.z - uCam.z, b.z) - b.z*0.5);' +
        ' w += vec3(0.9, 0.55 + aSeed.z*0.25, 0.45)*position.y; vA = step(aSeed.y, 0.999)*(0.25 + position.y*0.75);' +
        ' gl_Position = projectionMatrix*viewMatrix*vec4(w,1.0); }',
      fragmentShader: 'uniform float uWet; uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(uCol, vA*uWet*0.33); }'
    }));
    rain.frustumCulled = false; rain.renderOrder = 5; rain.visible = false; scene.add(rain);
    function pickWeather() { var r = Math.random(); WX.state = r < 0.45 ? 'clear' : r < 0.72 ? 'overcast' : 'rain'; WX.next = 240 + Math.random() * 180; }
    CL.setWeather = function (st) { WX.state = st; WX.next = 300; };
    realm.update = function (dt, t, focus, camera) {
      skyS.t = (skyS.t + dt) % DAY;
      WX.next -= dt; if (WX.next <= 0) pickWeather();
      var wT = WX.state === 'rain' ? 1 : 0, cT = WX.state === 'rain' ? 1 : WX.state === 'overcast' ? 0.62 : 0.1;
      WX.wet += (wT - WX.wet) * Math.min(1, dt * 0.07); WX.cloud += (cT - WX.cloud) * Math.min(1, dt * 0.09); var wet = CL.weatherWet = WX.wet, cloud = WX.cloud;
      CL.windU.value = t; CL.gustU.value = 0.25 + Math.max(0, Math.sin(t * 0.31) * Math.sin(t * 0.13)) * 0.6 + wet * 0.9;
      WX.flash = Math.max(0, WX.flash - dt * 3.2);
      if (wet > 0.7 && Math.random() < dt * 0.035) { WX.flash = 1; WX.bolt = 0.6 + Math.random() * 2.2; }
      if (WX.bolt > 0) { WX.bolt -= dt; if (WX.bolt <= 0) { WX.bolt = 0; if (K.audio) { K.audio.noise(3.2, { vol: 0.32, type: 'lowpass', freq: 420, slide: 60, bus: 'amb' }); K.audio.tone(48, 2.4, { type: 'sine', vol: 0.12, slide: 30, bus: 'amb' }); } } }
      var ph = skyS.t / DAY * Math.PI * 2, el = Math.sin(ph);   // el > 0 = day
      var gold = 1 - ss(0.0, 0.35, Math.abs(el)), night = ss(0.02, -0.18, el);
      skyS.night = night;
      var L = {}; ['sun', 'hemi', 'hemiG', 'top', 'hor'].forEach(function (k2) { var a = mix3(LOOK.day[k2], LOOK.gold[k2], gold * (1 - night)); L[k2] = mix3(a, LOOK.night[k2], night); });
      var sunI = (LOOK.day.sunI + (LOOK.gold.sunI - LOOK.day.sunI) * gold) * (1 - night) + LOOK.night.sunI * night, hemiI = LOOK.day.hemiI * (1 - night) + LOOK.night.hemiI * night, fogD = LOOK.day.fog + (LOOK.gold.fog - LOOK.day.fog) * gold + (LOOK.night.fog - LOOK.day.fog) * night;
      // the sun arcs east -> west; at night the same light becomes the moon (from the opposite side)
      sunDir.set(Math.cos(ph) * 0.8, Math.max(0.08, Math.abs(el)), -0.45).normalize(); if (night > 0.5) sunDir.x *= -1;
      var dim = 1 - cloud * 0.55 - wet * 0.15; sunI *= dim; hemiI *= 1 + cloud * 0.35 + WX.flash * 2.5; fogD *= 1 + cloud * 0.4 + wet * 1.6;
      var grey = cloud * 0.6; ['hor', 'top'].forEach(function (k2) { var g = (L[k2][0] + L[k2][1] + L[k2][2]) / 3; for (var c = 0; c < 3; c++) L[k2][c] = (L[k2][c] + (g * 0.9 - L[k2][c]) * grey) * (1 - wet * 0.25) + WX.flash * 0.5; });
      sun.color.setRGB(L.sun[0], L.sun[1], L.sun[2]); sun.intensity = sunI;
      hemi.color.setRGB(L.hemi[0], L.hemi[1], L.hemi[2]); hemi.groundColor.setRGB(L.hemiG[0], L.hemiG[1], L.hemiG[2]); hemi.intensity = hemiI;
      var snap = 120 / (sun.shadow ? sun.shadow.mapSize.x : 1024); sun.target.position.set(Math.round(focus.x / snap) * snap, focus.y, Math.round(focus.z / snap) * snap); sun.position.copy(sun.target.position).addScaledVector(sunDir, 200);
      fogC.setRGB(L.hor[0], L.hor[1], L.hor[2]).multiplyScalar(0.92); scene.fog.color.copy(fogC); scene.fog.density = fogD;
      var sdv = new THREE.Vector3().set(Math.cos(ph) * 0.8, el, -0.45).normalize(); if (night > 0.5) sdv.set(-sdv.x, Math.abs(sdv.y) + 0.2, sdv.z).normalize();
      FOGX.sun.x = sdv.x; FOGX.sun.y = sdv.y; FOGX.sun.z = sdv.z;
      var glow = (1 - night * 0.75) * (0.75 + gold * 0.6);
      FOGX.sunCol.x = Math.min(2, L.sun[0] * glow + fogC.r * 0.3); FOGX.sunCol.y = Math.min(2, L.sun[1] * glow * 0.92 + fogC.g * 0.3); FOGX.sunCol.z = Math.min(2, L.sun[2] * glow * 0.75 + fogC.b * 0.3);
      FOGX.sunCol.w = 0.0006 + gold * 0.004 + night * 0.003 + (CL.weatherWet || 0) * 0.009 + (CL.weather ? CL.weather.cloud : 0) * 0.002;
      var sd = new THREE.Vector3().set(Math.cos(ph) * 0.8, el, -0.45).normalize();
      skyU.uSunDir.value.copy(sd); skyU.uTop.value.set(L.top[0], L.top[1], L.top[2]); skyU.uHor.value.set(L.hor[0], L.hor[1], L.hor[2]); skyU.uSun.value.set(L.sun[0], L.sun[1], L.sun[2]).multiplyScalar(Math.max(0, el) > 0 ? sunI / 2 : 0); skyU.uNight.value = night; skyU.uTime.value = t; skyU.uCloud.value = cloud;
      rain.visible = wet > 0.02; rainU.uWet.value = ss(0.15, 0.85, wet); rainU.uTime.value = t; rainU.uCam.value.copy(camera.position); rainU.uCol.value.set(0.55 + L.hor[0] * 0.4, 0.58 + L.hor[1] * 0.4, 0.65 + L.hor[2] * 0.4).multiplyScalar(1 - night * 0.7);
      sky.position.copy(camera.position); ring.position.set(camera.position.x * 0.6, 0, camera.position.z * 0.6);
      mtnU.uSunDir.value.copy(sdv); mtnU.uSun.value.set(L.sun[0], L.sun[1], L.sun[2]).multiplyScalar(sunI * 0.85); mtnU.uTop.value.set(L.top[0], L.top[1], L.top[2]); mtnU.uHor.value.set(L.hor[0], L.hor[1], L.hor[2]).multiplyScalar(0.95); mtnU.uNight.value = night;
      waterU.uTime.value = t; waterU.uSky.value.copy(skyU.uTop.value); waterU.uHor.value.copy(skyU.uHor.value); waterU.uSunDir.value.copy(sd); waterU.uSun.value.copy(skyU.uSun.value); waterU.uFogC.value.copy(fogC); waterU.uFogD.value = fogD;
      grassU.uCenter.value.copy(focus); grassU.uTime.value = t; grassU.uFogC.value.copy(fogC); grassU.uFogD.value = fogD; grassU.uSunDir.value.copy(sunDir); grassU.uSun.value.set(L.sun[0], L.sun[1], L.sun[2]);
      grassU.uLight.value.set(L.sun[0] * sunI * 0.42 + L.hemi[0] * hemiI * 0.8, L.sun[1] * sunI * 0.42 + L.hemi[1] * hemiI * 0.8, L.sun[2] * sunI * 0.42 + L.hemi[2] * hemiI * 0.8);
      var lampOn = ss(0.25, 0.0, el) ; winMat.emissiveIntensity = 0.05 + lampOn * 1.8; lampMat.opacity = lampOn; squareLight.intensity = lampOn * 3;
      forge.intensity = 2 + Math.sin(t * 11) * 0.5 + lampOn; campFire.intensity = 2.5 + Math.sin(t * 13) * 0.4 + Math.sin(t * 7.1) * 0.3 + lampOn * 1.5;
      if (Math.random() < dt * 30) CL.fx.spawn(CL.campFire.x + (Math.random() - 0.5) * 0.8, CL.campFire.y + 0.3, CL.campFire.z + (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.4, 1.6 + Math.random(), (Math.random() - 0.5) * 0.4, Math.random() < 0.5 ? 0xff8a30 : 0xffc060, 0.9, 0.22, -0.5, 0.5);
      [CL.thornFire, CL.saltFire].forEach(function (fp) { if (Math.abs(fp.x - focus.x) + Math.abs(fp.z - focus.z) < 120 && Math.random() < dt * 22) CL.fx.spawn(fp.x + (Math.random() - 0.5) * 0.8, fp.y + 0.2, fp.z + (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.4, 1.5 + Math.random(), (Math.random() - 0.5) * 0.4, Math.random() < 0.5 ? 0xff8a30 : 0xffc060, 0.9, 0.22, -0.5, 0.5); });
      thFire.intensity = 1.6 + Math.sin(t * 12) * 0.4 + lampOn * 1.2; saFire.intensity = 2.2 + Math.sin(t * 9.3) * 0.4 + lampOn * 1.5;
      if (Math.random() < dt * 8) CL.fx.spawn(PL.crypt.x + (Math.random() - 0.5) * 30, cry + Math.random() * 2, PL.crypt.z + (Math.random() - 0.5) * 30, 0, 0.3, 0, 0x9a6aff, 3, 0.4, -0.05, 0.2);
      if (night > 0.3 && Math.random() < dt * 10) { var fx2 = focus.x + (Math.random() - 0.5) * 40, fz2 = focus.z + (Math.random() - 0.5) * 40; CL.fx.spawn(fx2, CL.height(fx2, fz2) + 0.5 + Math.random() * 2, fz2, (Math.random() - 0.5) * 0.5, 0.1, (Math.random() - 0.5) * 0.5, 0xd8ff70, 3, 0.1, 0, 0.1); }   // fireflies
      CL.fx.update(dt, stage.height * 0.9); CL.dust.update(dt, stage.height * 0.9);
      stage.grade.uniforms.uExposure.value = 1.0 + night * 0.2;
      if (!envMats) { envMats = []; scene.traverse(function (o) { var m = o.material; if (m && m.isMeshStandardMaterial && envMats.indexOf(m) < 0) { m.userData.env0 = m.envMapIntensity; envMats.push(m); } }); }
      var envK = 1 - night * 0.82; if (Math.abs(envK - lastEnvK) > 0.01) { lastEnvK = envK; envMats.forEach(function (m) { m.envMapIntensity = m.userData.env0 * envK; }); }
    };
    return realm;
  };
})();
