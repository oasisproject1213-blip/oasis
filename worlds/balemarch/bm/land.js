/* =====================================================================================
   BALEMARCH · land: the valley, its lava river, the sky and scattered rocks.

   The ground is one height grid (1.6 m). The graphics card draws it from a height texture in
   patches of falling detail, so the whole 1.3 x 2.2 km valley costs a handful of draw calls.
   BM.height(x, z)     ground height            BM.normal(x, z, out)
   BM.floor(x, z, y)   ground or the top of anything you can stand on below y
   BM.scorch(x, z, r)  burn a mark into the ground (kept until you leave)
   South is +z (the camp), north is -z (the Kiln).
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, BM = window.BM, T = THREE, V3 = T.Vector3, PI = Math.PI;
  var CELL = 1.6, NX = 800, NZ = 1376, X0 = -NX * CELL / 2, Z0 = -1200, W = NX + 1, H = NZ + 1;
  BM.map = { x0: X0, z0: Z0, x1: X0 + NX * CELL, z1: Z0 + NZ * CELL };
  BM.PLACES = { camp: { x: 0, z: 850 }, ash: { x: 0, z: 470, r: 34 }, spine: { x: 30, z: 130, r: 36 }, bridge: { x: 0, z: -318, r: 34 }, gate: { x: 0, z: -668 }, court: { x: 0, z: -800 }, kiln: { x: 0, z: -1010 } };
  function ss(a, b, x) { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
  BM.ss = ss;
  BM.riverZ = function (x) { return -250 + 34 * Math.sin(x * 0.011) + 12 * Math.sin(x * 0.031); };
  BM.halfWidth = function (z) { return 410 - 170 * ss(-420, -660, z) - 40 * ss(-700, -900, z) - 190 * ss(700, 960, z) - 210 * ss(-1040, -1190, z); };
  BM.CROSSINGS = [{ x: 0, hw: 11, bridge: true }, { x: -165, hw: 13 }, { x: 165, hw: 13 }];
  var HG = new Float32Array(W * H), MASK = new Uint8Array(W * H);   // MASK: wetness of crater floors and trenches

  function elev(z) { return 20 * ss(560, 760, z) + 24 * ss(-470, -640, z) + 5 * Math.sin(z * 0.006); }
  function stamp(cx, cz, r, f) {
    var i0 = Math.max(0, Math.floor((cx - r - X0) / CELL)), i1 = Math.min(NX, Math.ceil((cx + r - X0) / CELL)), j0 = Math.max(0, Math.floor((cz - r - Z0) / CELL)), j1 = Math.min(NZ, Math.ceil((cz + r - Z0) / CELL));
    for (var j = j0; j <= j1; j++) for (var i = i0; i <= i1; i++) { var x = X0 + i * CELL, z = Z0 + j * CELL, d = Math.hypot(x - cx, z - cz); if (d < r) f(j * W + i, d / r, x, z); }
  }
  function crater(cx, cz, r, deep, wet) {
    stamp(cx, cz, r * 1.7, function (k, d) { d *= 1.7; HG[k] += d < 1 ? -deep * (1 - d * d) + deep * 0.28 * d * d : deep * 0.28 * Math.pow(1 - (d - 1) / 0.7, 2); if (d < 0.75) MASK[k] = Math.max(MASK[k], 255 * wet * (1 - d / 0.75)); });
  }
  function trench(pts, w, deep) {
    var bz = 1e9, az = -1e9, bx = 1e9, ax = -1e9; pts.forEach(function (p) { bx = Math.min(bx, p[0]); ax = Math.max(ax, p[0]); bz = Math.min(bz, p[1]); az = Math.max(az, p[1]); });
    for (var z = bz - 8; z < az + 8; z += CELL) for (var x = bx - 8; x < ax + 8; x += CELL) {
      var i = Math.round((x - X0) / CELL), j = Math.round((z - Z0) / CELL), px = X0 + i * CELL, pz = Z0 + j * CELL, best = 1e9;
      for (var s = 0; s < pts.length - 1; s++) { var a = pts[s], b = pts[s + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz))); best = Math.min(best, Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t)); }
      var kk = j * W + i; if (best < w * 0.5 + 1.6) { HG[kk] -= deep * (1 - ss(w * 0.5 - 0.3, w * 0.5 + 1.4, best)); MASK[kk] = Math.max(MASK[kk], 90); } else if (best < w * 0.5 + 5.5) HG[kk] += 0.75 * (1 - ss(w * 0.5 + 2, w * 0.5 + 5.5, best));
    }
  }

  BM.height = function (x, z) {
    var fx = (x - X0) / CELL, fz = (z - Z0) / CELL; fx = fx < 0 ? 0 : fx > NX - 0.001 ? NX - 0.001 : fx; fz = fz < 0 ? 0 : fz > NZ - 0.001 ? NZ - 0.001 : fz;
    var i = fx | 0, j = fz | 0, k = j * W + i, u = fx - i, v = fz - j; return (HG[k] * (1 - u) + HG[k + 1] * u) * (1 - v) + (HG[k + W] * (1 - u) + HG[k + W + 1] * u) * v;
  };
  BM.normal = function (x, z, o) { var e = 1.2; return (o || new V3()).set(BM.height(x - e, z) - BM.height(x + e, z), 2 * e, BM.height(x, z - e) - BM.height(x, z + e)).normalize(); };

  BM.buildLand = function (scene) {
    var i, j, k = 0, R = K.rng(9021);
    for (j = 0; j < H; j++) {
      var z = Z0 + j * CELL, el = elev(z), hw = BM.halfWidth(z), flat = ss(-600, -650, z), camp = ss(740, 800, z);
      for (i = 0; i < W; i++, k++) {
        var x = X0 + i * CELL, ax = Math.abs(x), h = el;
        h += ((K.fbm2(x * 0.0065 + 40, z * 0.0065, 4) - 0.47) * 26 + (K.noise2(x * 0.06, z * 0.06) - 0.5) * 1.5) * (1 - flat * 0.97) * (1 - camp * 0.85) * (0.45 + 0.55 * ss(20, 140, ax));
        var c = ax - hw + (K.fbm2(z * 0.012 + (x > 0 ? 50 : 0), x * 0.012, 3) - 0.45) * 90;
        if (c > 0) { var rg = 1 - Math.abs(K.fbm2(x * 0.011, z * 0.011, 5) * 2.1 - 1), t = ss(0, 150, c); h += t * (70 + rg * 120) + Math.min(c, 40) * 0.4 + ss(0, 26, c) * (K.noise2(x * 0.045, z * 0.045) * 16); }
        if (z > 930) h += ss(930, 1000, z) * (40 + 60 * K.fbm2(x * 0.01, z * 0.01, 4));
        if (h < -1) h = -1 + (h + 1) * 0.25;                // banks and plains always stand well above the slag
        // the river of slag
        var d = Math.abs(z - BM.riverZ(x)); if (d < 60) { var cr = 1; for (var q = 1; q < 3; q++) cr = Math.min(cr, ss(BM.CROSSINGS[q].hw, BM.CROSSINGS[q].hw + 12, Math.abs(x - BM.CROSSINGS[q].x))); var bed = 1 - ss(15, 27, d + (K.noise2(x * 0.09, z * 0.09) - 0.5) * 9), lvl = h * (1 - bed) + (-15) * bed; h = h + (lvl - h) * cr; if (cr < 1 && d < 40) h = h * cr + (1 - cr) * Math.max(h, 2.2); }
        if (ax < 15 && d < 55) { h = h + (3.0 - h) * ss(55, 30, d) * (1 - ss(11, 15, ax)) * (d > 24 ? 1 : 0); }
        HG[k] = h;
      }
    }
    // shell craters, thicker near the fighting
    for (i = 0; i < 560; i++) { var cx = (R() - 0.5) * 720, cz = 640 - R() * 1190, r = 2 + Math.pow(R(), 3) * 12; if (Math.abs(cz - BM.riverZ(cx)) < 45 || Math.abs(cx) > BM.halfWidth(cz) - 10) continue; if (Math.hypot(cx - 0, cz - 470) < 20 && r > 5) continue; crater(cx, cz, r, r * 0.3, r > 4 ? 0.95 : 0.4); }
    var zig = function (x0, x1, z, a, st) { var p = []; for (var x = x0, s = 1; x <= x1; x += st, s = -s) p.push([x, z + a * s]); return p; };
    trench(zig(-190, -26, 500, 7, 18), 3.4, 2.3); trench(zig(26, 190, 500, 7, 18), 3.4, 2.3); trench(zig(-170, 170, 428, 8, 20), 3.6, 2.4); trench([[-90, 495], [-84, 462], [-92, 430]], 3, 2.2); trench([[96, 495], [88, 462], [94, 430]], 3, 2.2); trench(zig(-150, 150, 40, 9, 22), 3.4, 2.2);

    for (j = 0, k = 0; j < H; j++) for (i = 0; i < W; i++, k++) if (HG[k] < -4.5 && Math.abs(Z0 + j * CELL - BM.riverZ(X0 + i * CELL)) > 34) HG[k] = -4.5 + (HG[k] + 4.5) * 0.15;
    var tex = new T.DataTexture(HG, W, H, T.RedFormat, T.FloatType); tex.minFilter = tex.magFilter = T.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
    var N = new Uint8Array(W * H * 4);
    for (j = 0, k = 0; j < H; j++) for (i = 0; i < W; i++, k++) {
      var l = HG[i ? k - 1 : k], rr = HG[i < NX ? k + 1 : k], u = HG[j ? k - W : k], dn = HG[j < NZ ? k + W : k], nx = l - rr, nz = u - dn, ny = 2 * CELL, L = Math.hypot(nx, ny, nz);
      var a4 = HG[Math.max(0, k - 4)] + HG[Math.min(W * H - 1, k + 4)] + HG[Math.max(0, k - 4 * W)] + HG[Math.min(W * H - 1, k + 4 * W)], cav = (a4 / 4 - HG[k]) * 0.16;
      N[k * 4] = 127.5 + 127.5 * nx / L; N[k * 4 + 1] = 127.5 + 127.5 * nz / L; N[k * 4 + 2] = 255 * Math.max(0.25, Math.min(1, 1 - Math.max(0, cav))); N[k * 4 + 3] = MASK[k];
    }
    var ntex = new T.DataTexture(N, W, H, T.RGBAFormat); ntex.minFilter = T.LinearMipmapLinearFilter; ntex.magFilter = T.LinearFilter; ntex.generateMipmaps = true; ntex.anisotropy = 8; ntex.needsUpdate = true;

    /* burn marks are painted into this picture on the graphics card */
    var sc = new T.WebGLRenderTarget(1024, 1792, { minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, depthBuffer: false }); sc.texture.generateMipmaps = true;
    var scScene = new T.Scene(), scCam = new T.OrthographicCamera(X0, X0 + NX * CELL, Z0 + NZ * CELL, Z0, -1, 1), scMat = new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, uniforms: { uS: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 v; uniform float uS; float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)) + uS) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); } void main(){ float r = length(v), a = atan(v.y, v.x); float e = r + (n(vec2(a * 3.5, uS)) - .5) * .5 + (n(v * 5.) - .5) * .35; float s = smoothstep(1., .3, e); gl_FragColor = vec4(s, s * s, 0., 1.); }' });
    var scQuad = new T.Mesh(new T.PlaneBufferGeometry(1, 1), scMat); scScene.add(scQuad); var queue = [], cleared = false;
    BM.scorch = function (x, z, r) { if (queue.length < 24) queue.push([x, z, r]); };
    BM.flushScorch = function (rn) {
      if (cleared && !queue.length) return; var pr = rn.getRenderTarget(), ac = rn.autoClear; rn.autoClear = false; rn.setRenderTarget(sc);
      if (!cleared) { var oc = rn.getClearColor(new T.Color()).clone(), oa = rn.getClearAlpha(); rn.setClearColor(0, 1); rn.clear(); rn.setClearColor(oc, oa); cleared = true; }
      sc.texture.generateMipmaps = false; queue.splice(0, 8).forEach(function (q, i, a) { if (i === a.length - 1) sc.texture.generateMipmaps = true; scQuad.position.set(q[0], q[1], 0); scQuad.scale.setScalar(q[2] * 2); scQuad.rotation.z = q[0]; scMat.uniforms.uS.value = (q[0] * 7.3 + q[1]) % 40; rn.render(scScene, scCam); });
      rn.setRenderTarget(pr); rn.autoClear = ac;
    };

    /* ---- the ground material */
    var mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 1 }); mat.userData.noSurface = true;
    var gu = BM.groundUniforms = { uH: { value: tex }, uN: { value: ntex }, uSc: { value: sc.texture }, uSoil: { value: K.Surface.texture('soil') }, uRock: { value: K.Surface.texture('rock') }, uGrit: { value: K.Surface.texture('ground') }, uBTime: BM.shared.uTime };
    var VTX = 'uniform highp sampler2D uH; vec3 bmG(vec3 p){ vec2 w = (instanceMatrix * vec4(p.x, 0.0, p.z, 1.0)).xz; ivec2 q = ivec2(clamp((w - vec2(' + X0.toFixed(1) + ',' + Z0.toFixed(1) + ')) / ' + CELL + ' + 0.5, vec2(0.0), vec2(' + NX + '.0,' + NZ + '.0))); return vec3(w.x, texelFetch(uH, q, 0).r - p.y, w.y); }\n';
    mat.onBeforeCompile = function (sh) {
      Object.assign(sh.uniforms, gu);
      sh.vertexShader = VTX + 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 bmW = bmG(position); vW = bmW; vec3 transformed = bmW;')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);').replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * objectNormal;')
        .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(transformed, 1.0); gl_Position = projectionMatrix * mvPosition;').replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(transformed, 1.0);')
        .replace('#include <shadowmap_vertex>', '#include <shadowmap_vertex>');
      sh.fragmentShader = [
        'varying vec3 vW; uniform sampler2D uN, uSc, uSoil, uRock, uGrit; uniform float uBTime;',
        'float gh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(gh(i), gh(i+vec2(1,0)), f.x), mix(gh(i+vec2(0,1)), gh(i+vec2(1,1)), f.x), f.y); }',
        'float riverZ(float x){ return -250.0 + 34.0 * sin(x * 0.011) + 12.0 * sin(x * 0.031); }',
        'vec3 gN; float gRough, gAO, gEm;'
      ].join('\n') + '\n' + sh.fragmentShader
        .replace('#include <color_fragment>', [
          'vec2 guv = (vW.xz - vec2(' + X0.toFixed(1) + ',' + Z0.toFixed(1) + ') + ' + (CELL / 2) + ') / vec2(' + (W * CELL).toFixed(2) + ',' + (H * CELL).toFixed(2) + ');',
          'vec4 nm = texture2D(uN, guv); vec3 N = vec3(nm.r * 2.0 - 1.0, 0.0, nm.g * 2.0 - 1.0); N.y = sqrt(max(0.02, 1.0 - N.x * N.x - N.z * N.z)); N = normalize(N);',
          'float dist = length(vViewPosition), nearK = 1.0 - smoothstep(30.0, 110.0, dist), midK = 1.0 - smoothstep(200.0, 700.0, dist);',
          'float n1 = gn(vW.xz * 0.018), n2 = gn(vW.xz * 0.11 + 7.0), n3 = gn(vW.xz * 0.6);',
          'float slope = 1.0 - N.y, cliff = smoothstep(0.2, 0.42, slope + (n2 - 0.5) * 0.14);',
          'vec2 rw = mat2(0.8, 0.6, -0.6, 0.8) * vW.xz; vec4 s1a = texture2D(uSoil, vW.xz * 0.19), s1b = texture2D(uGrit, rw * 0.43 + 0.2); vec4 s1 = mix(s1b, s1a, smoothstep(0.35, 0.65, n2 * 0.6 + n1 * 0.4)); vec4 s2 = texture2D(uGrit, vW.xz * 0.083 + 0.4), s3 = texture2D(uSoil, vW.zx * 0.021);',
          'vec3 aw = pow(abs(N), vec3(3.0)); aw /= aw.x + aw.y + aw.z;',
          'vec4 rx = texture2D(uRock, (vW.yz + n1 * 14.0) * vec2(0.021, 0.027)), rz = texture2D(uRock, (vW.yx + n1 * 14.0) * vec2(0.021, 0.027)), ry = texture2D(uRock, vW.xz * 0.06); vec4 rk = rx * aw.x + rz * aw.z + ry * aw.y;',
          'vec4 rf = texture2D(uRock, (aw.x > aw.z ? vW.yz : vW.yx) * 0.13);',
          'vec3 ash = mix(vec3(0.112, 0.102, 0.096), vec3(0.178, 0.134, 0.096), smoothstep(0.3, 0.75, n1 + (s3.b - 0.5) * 0.7)); ash = mix(ash, vec3(0.058, 0.052, 0.050), smoothstep(0.5, 0.8, n2 * 0.7 + s2.b * 0.4));',
          'ash *= 0.72 + 0.56 * s1.a * mix(1.0, s2.a, 0.7) + (n3 - 0.5) * 0.12;',
          'float strata = 0.5 + 0.5 * sin(vW.y * 0.09 + n1 * 11.0 + n2 * 1.5); vec3 rock = mix(vec3(0.070, 0.062, 0.062), vec3(0.150, 0.118, 0.096), strata * 0.6 + n1 * 0.3) * (0.45 + 0.75 * rk.a) * (0.75 + 0.35 * rf.a);',
          'rock = mix(rock, ash * 0.8, smoothstep(0.66, 0.88, N.y) * 0.5); rock *= mix(1.0, 0.72, smoothstep(40.0, 150.0, vW.y));',
          'vec3 alb = mix(ash, rock, cliff);',
          'float wet = nm.a * (1.0 - cliff); float pud = smoothstep(0.52, 0.62, wet + (s1.a - 0.8) * 0.25 + (n3 - 0.5) * 0.12);',
          'alb *= 1.0 - 0.45 * smoothstep(0.05, 0.5, wet); alb = mix(alb, vec3(0.03, 0.028, 0.028), pud * 0.8);',
          'vec4 scv = texture2D(uSc, vec2((vW.x - ' + X0.toFixed(1) + ') / ' + (NX * CELL).toFixed(1) + ', 1.0 - (vW.z - ' + Z0.toFixed(1) + ') / ' + (NZ * CELL).toFixed(1) + '));',
          'alb = mix(alb, vec3(0.022, 0.019, 0.018), scv.r * 0.78);',
          'float rd = abs(vW.z - riverZ(vW.x)), heat = exp(-max(0.0, rd - 14.0) / 12.0) * step(vW.y, 12.0);',
          'float crack = heat > 0.19 ? smoothstep(0.13, 0.0, abs(gn(vW.xz * 0.33) - 0.5) + (1.0 - heat) * 0.16) * heat : 0.0;',
          'alb = mix(alb, vec3(0.03, 0.026, 0.026), heat * 0.75);',
          'gEm = crack * (0.7 + 0.3 * sin(uBTime * 1.3 + vW.x * 0.4)) * 3.0 + heat * heat * 0.16 * clamp(0.35 - N.z * sign(vW.z - riverZ(vW.x)) * 0.9, 0.0, 1.0) * 2.4;',
          'vec2 dn = (s1.xy * 2.0 - 1.0) * nearK * 0.9 + (s2.xy * 2.0 - 1.0) * midK * 0.8 + (s3.xy * 2.0 - 1.0) * 0.35; dn *= 1.0 - pud;',
          'vec3 Ng = normalize(vec3(N.x + dn.x, N.y, N.z + dn.y));',
          'vec2 rn = (rk.yx * 2.0 - 1.0) * 1.5 + (rf.yx * 2.0 - 1.0) * 0.9 * nearK; vec3 Nr = normalize(N + (aw.x > aw.z ? vec3(0.0, rn.y, rn.x) : vec3(rn.x, rn.y, 0.0)) * 0.8);',
          'gN = mix(normalize(mix(Ng, Nr, cliff)), vec3(0.0, 1.0, 0.0), pud * 0.96);',
          'gRough = mix(mix(0.93, 0.8, cliff) - 0.12 * (1.0 - s1.a), 0.07, pud); gRough = mix(gRough, 0.6, smoothstep(0.1, 0.5, wet) * (1.0 - pud) * 0.6); gAO = nm.b * mix(1.0, mix(s1.a * s2.a, rk.a, cliff), 0.6);',
          'diffuseColor.rgb = alb * 1.25;'
        ].join('\n'))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.0;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(1.0, 0.26, 0.045) * gEm;')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= gAO; reflectedLight.indirectSpecular *= gAO;'); sh.fragmentShader = BM.skipDark(sh.fragmentShader);
    };
    mat.customProgramCacheKey = function () { return 'bm-ground'; };
    var dep = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); dep.onBeforeCompile = function (sh) { sh.uniforms.uH = gu.uH; sh.vertexShader = VTX + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = bmG(position);').replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(transformed, 1.0); gl_Position = projectionMatrix * mvPosition;'); }; dep.customProgramCacheKey = function () { return 'bm-ground-depth'; };

    /* ---- patches: 32 cells wide, four levels of detail, with skirts that hide the seams */
    var PC = 32, PS = PC * CELL, cols = NX / PC, rows = NZ / PC, patches = [], lodMesh = [];
    function patchGeo(step) {
      var n = PC / step, P = [], I = [], a, b; var add = function (x, y, z) { P.push(x, y, z); return P.length / 3 - 1; };
      for (b = 0; b <= n; b++) for (a = 0; a <= n; a++) add(a * step * CELL, 0, b * step * CELL);
      for (b = 0; b < n; b++) for (a = 0; a < n; a++) { var o = b * (n + 1) + a; I.push(o, o + n + 1, o + 1, o + 1, o + n + 1, o + n + 2); }
      var edge = function (f, flip) { var pv = -1, pd = -1; for (var e = 0; e <= n; e++) { var xy = f(e), top = xy[1] * (n + 1) + xy[0], low = add(xy[0] * step * CELL, 1.5 * step + 0.5, xy[1] * step * CELL); if (e) { if (flip) I.push(pv, pd, top, top, pd, low); else I.push(pv, top, pd, top, low, pd); } pv = top; pd = low; } };
      edge(function (e) { return [e, 0]; }, false); edge(function (e) { return [e, n]; }, true); edge(function (e) { return [0, e]; }, true); edge(function (e) { return [n, e]; }, false);
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(P.length).fill(0).map(function (_, i) { return i % 3 === 1 ? 1 : 0; }), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); return g;
    }
    [1, 2, 4, 8].forEach(function (st, li) { var m = new T.InstancedMesh(patchGeo(st), mat, cols * rows); m.frustumCulled = false; m.userData.noCull = true; m.userData.noSurface = true; m.receiveShadow = true; m.castShadow = li === 0; m.renderOrder = 10; m.customDepthMaterial = dep; m.count = 0; m.instanceMatrix.setUsage(T.DynamicDrawUsage); for (var q = 0; q < cols * rows; q++) m.setMatrixAt(q, new T.Matrix4()); scene.add(m); lodMesh.push(m); });
    for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) { var lo = 1e9, hi = -1e9; for (var b = 0; b <= PC; b += 2) for (var a = 0; a <= PC; a += 2) { var hh = HG[(j * PC + b) * W + i * PC + a]; if (hh < lo) lo = hh; if (hh > hi) hi = hh; } patches.push({ x: X0 + i * PS, z: Z0 + j * PS, box: new T.Box3(new V3(X0 + i * PS, lo - 2, Z0 + j * PS), new V3(X0 + (i + 1) * PS, hi + 1, Z0 + (j + 1) * PS)) }); }
    var F = new T.Frustum(), pm = new T.Matrix4();
    BM.updateLand = function (cam) {
      pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); F.setFromProjectionMatrix(pm); var n = [0, 0, 0, 0], q = K.quality ? K.quality.view : 1, cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
      patches.forEach(function (p) { p.d = p.box.distanceToPoint(cam.position); }); patches.sort(function (a, b) { return a.d - b.d; });      // nearest first: hidden ground is never shaded
      for (var i = 0; i < patches.length; i++) {
        var p = patches[i], d = p.d, near = d < 70; if (!near && !F.intersectsBox(p.box)) continue;
        var l = d < 85 * q ? 0 : d < 240 * q ? 1 : d < 560 * q ? 2 : 3, e = lodMesh[l].instanceMatrix.array, o = n[l]++ * 16; e[o + 12] = p.x; e[o + 14] = p.z;
      }
      lodMesh.forEach(function (m, l) { m.count = n[l]; m.visible = n[l] > 0; m.instanceMatrix.updateRange.count = n[l] * 16; m.instanceMatrix.needsUpdate = true; });
    };

    /* ---- the slag river */
    var LG = new T.PlaneBufferGeometry(1, 1, 220, 10), lp = LG.attributes.position; for (i = 0; i < lp.count; i++) { var lx = lp.getX(i) * NX * CELL, lz = lp.getY(i); lp.setXYZ(i, lx, 0, BM.riverZ(lx) - lz * 74); }
    LG.setAttribute('normal', new T.BufferAttribute(new Float32Array(lp.count * 3).map(function (_, i) { return i % 3 === 1 ? 1 : 0; }), 3));
    var lava = new T.Mesh(LG, new T.ShaderMaterial({ uniforms: { uT: BM.shared.uTime, uK: { value: 1 } }, vertexShader: 'varying vec3 w; varying float d; void main(){ w = (modelMatrix * vec4(position, 1.0)).xyz; vec4 m = viewMatrix * vec4(w, 1.0); d = -m.z; gl_Position = projectionMatrix * m; }',
      fragmentShader: ['varying vec3 w; varying float d; uniform float uT, uK;', 'float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }',
        'float fb(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++){ s += a * n(p); p = p * 2.03 + vec2(1.7, 9.2); a *= .5; } return s; }',
        'void main(){ vec2 p = vec2(w.x - uT * 1.6, w.z) * 0.085; vec2 q = vec2(fb(p + uT * .02), fb(p + vec2(5.2, 1.3) - uT * .015)); float f = fb(p * 1.6 + q * 2.4); float cr = abs(f - .5) * 2.; float plate = smoothstep(.03, .24, cr + (fb(p * 6.) - .5) * .22);',
        '  vec3 hot = mix(vec3(1.7, .27, .025), vec3(4.6, 1.35, .2), smoothstep(.12, .0, cr)); vec3 cool = vec3(.05, .018, .014) + vec3(.5, .07, .01) * smoothstep(.5, .12, cr) * .6; vec3 c = mix(hot, cool, plate) * uK; gl_FragColor = vec4(c, 1.); }'].join('\n') }));
    lava.renderOrder = 11; lava.position.y = -7.5; lava.frustumCulled = false; scene.add(lava); BM.lava = lava; BM.LAVA_Y = -7.5;

    /* ---- rocks and rubble */
    function rockGeo(seed, det) {
      var g = new T.IcosahedronBufferGeometry(1, det), p = g.attributes.position, v = new V3(), r = K.rng(seed), planes = []; for (var i = 0; i < 9; i++) planes.push([new V3(r() - 0.5, r() - 0.35, r() - 0.5).normalize(), 0.62 + r() * 0.28]);
      for (i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); var s = 1; planes.forEach(function (q) { var d = v.dot(q[0]); if (d > q[1]) s = Math.min(s, q[1] / d); }); s *= 0.94 + K.noise2(v.x * 4 + seed, v.y * 4 + v.z * 3) * 0.12; p.setXYZ(i, v.x * s, v.y * s * 0.85, v.z * s); } g.computeVertexNormals(); return g;
    }
    var PAL = BM.Units.PAL, stone = function (g) { return BM.Build(0).bone(0).mat({ color: 0x6f635a, metal: 0, rough: 0.88 }).geo(g).build(); }, rm = BM.rockMat = BM.material({ detail: 'rock', scale: 0.7, normal: 1.4, dust: 0.55, env: 0.9 });
    [[31, 3, 150, 1.2, 5.5], [32, 3, 150, 1, 4], [33, 1, 1500, 0.12, 0.5], [34, 1, 1500, 0.1, 0.42]].forEach(function (d, di) {
      var m = new T.InstancedMesh(stone(rockGeo(d[0], d[1])), rm, d[2]), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = new V3(), S = new V3(); m.castShadow = di < 2; m.receiveShadow = true; m.name = 'rocks'; m.userData.lod = { geometry: stone(rockGeo(d[0], di < 2 ? 1 : 0)), dist: di < 2 ? 240 : 130 };
      for (var i = 0; i < d[2]; i++) { var x, z, t = 0; do { x = (R() - 0.5) * 820; z = 900 - R() * 1520; t++; } while (t < 20 && (Math.abs(z - BM.riverZ(x)) < 32 || (di < 2 && (Math.abs(x) < 26 || Math.abs(x) > BM.halfWidth(z) + 40 || Math.hypot(x, z - 850) < 90)))); var s = d[3] + Math.pow(R(), di < 2 ? 3 : 1.5) * d[4]; E.set(R() * 0.5, R() * 6.3, R() * 0.5); S.set(s * (0.8 + R() * 0.5), s * (0.7 + R() * 0.5), s); P.set(x, BM.height(x, z) - s * 0.25, z); M.compose(P, Q.setFromEuler(E), S); m.setMatrixAt(i, M); if (di < 2 && s > 1.1) BM.solid(x, z, s * 0.72, s * 0.72, 0, P.y - s, P.y + s * 0.62); }
      scene.add(m);
    });
  };

  /* ---------------------------------------------------------------- things you can bump into or stand on */
  var GS = 24, grid = {}, boxes = BM.boxes = [];
  function each(x, z, r, f) { for (var a = Math.floor((x - r) / GS); a <= Math.floor((x + r) / GS); a++) for (var b = Math.floor((z - r) / GS); b <= Math.floor((z + r) / GS); b++) { var l = grid[(a + 200) * 1000 + b + 200]; if (l) for (var i = 0; i < l.length; i++) f(l[i]); } }
  BM.solid = function (x, z, hw, hd, yaw, y0, y1, o) {
    var b = Object.assign({ x: x, z: z, hw: hw, hd: hd, c: Math.cos(yaw || 0), s: Math.sin(yaw || 0), y0: y0, y1: y1, on: true }, o), r = Math.hypot(hw, hd); boxes.push(b);
    for (var i = Math.floor((x - r) / GS); i <= Math.floor((x + r) / GS); i++) for (var j = Math.floor((z - r) / GS); j <= Math.floor((z + r) / GS); j++) { var key = (i + 200) * 1000 + j + 200; (grid[key] = grid[key] || []).push(b); }; return b;
  };
  BM.floor = function (x, z, y) {
    var h = BM.height(x, z); each(x, z, 0.1, function (b) { if (!b.on || b.y1 > y + 0.75 || b.y1 <= h) return; var dx = x - b.x, dz = z - b.z; if (Math.abs(dx * b.c - dz * b.s) <= b.hw && Math.abs(dx * b.s + dz * b.c) <= b.hd) h = b.y1; }); return h;
  };
  /* push a standing body of radius r, feet at p.y, head at p.y + tall, out of every solid */
  BM.collide = function (p, r, tall) {
    var hit = false; each(p.x, p.z, r, function (b) {
      if (!b.on || b.y1 <= p.y + 0.7 || b.y0 >= p.y + tall) return; var dx = p.x - b.x, dz = p.z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c, qx = Math.max(-b.hw, Math.min(b.hw, lx)), qz = Math.max(-b.hd, Math.min(b.hd, lz)), ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
      if (d >= r) return; if (d < 1e-4) { var px = b.hw - Math.abs(lx), pz = b.hd - Math.abs(lz); if (px < pz) { ex = lx < 0 ? -1 : 1; ez = 0; d = -px; } else { ex = 0; ez = lz < 0 ? -1 : 1; d = -pz; } } else { ex /= d; ez /= d; }
      var m = r - d, wx = ex * b.c + ez * b.s, wz = -ex * b.s + ez * b.c; p.x += wx * m; p.z += wz * m; hit = true;
    }); return hit;
  };
  /* first thing a ray meets: solids and ground. Returns the distance (max if nothing) */
  BM.ray = function (o, d, max) {
    var best = max, step = 2, seen = new Set(), t;
    for (t = 0; t < max; t += GS * 0.9) each(o.x + d.x * t, o.z + d.z * t, 2, function (b) {
      if (seen.has(b) || !b.on) return; seen.add(b); var ox = o.x - b.x, oz = o.z - b.z, lx = ox * b.c - oz * b.s, lz = ox * b.s + oz * b.c, dx = d.x * b.c - d.z * b.s, dz = d.x * b.s + d.z * b.c, a = 0, e = best;
      function slab(p, v, lo, hi) { if (Math.abs(v) < 1e-7) return p >= lo && p <= hi; var u = (lo - p) / v, w = (hi - p) / v; if (u > w) { var q = u; u = w; w = q; } if (u > a) a = u; if (w < e) e = w; return a <= e; }
      if (slab(lx, dx, -b.hw, b.hw) && slab(lz, dz, -b.hd, b.hd) && slab(o.y, d.y, b.y0, b.y1) && a < best) best = a;
    });
    for (t = 1; t < best; t += step) { step = t < 60 ? 1.5 : 4; if (o.y + d.y * t < BM.height(o.x + d.x * t, o.z + d.z * t)) { var lo = Math.max(0, t - step), hi = t; for (var i = 0; i < 6; i++) { var m = (lo + hi) / 2; if (o.y + d.y * m < BM.height(o.x + d.x * m, o.z + d.z * m)) hi = m; else lo = m; } return Math.min(best, hi); } }
    return best;
  };

  /* ---------------------------------------------------------------- the sky: storm deck lit from below, a shattered moon.
     It replaces the shader of the sky dome that look.js made, so reflections follow it. */
  BM.skyU = { uFury: { value: 1 }, uFlash: { value: 0 }, uFlashD: { value: new V3(0, 0.3, -1) } };
  BM.buildSky = function (look) {
    look.sky.renderOrder = 50;                             // after everything solid, so hidden sky costs nothing
    var m = look.sky.material; Object.assign(m.uniforms, BM.skyU);
    m.fragmentShader = [
      'uniform vec3 uSun, uFlashD; uniform float uTime, uDisc, uFury, uFlash; varying vec3 vD;',
      'float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
      'float n2(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), u.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), u.x), u.y); }',
      'float fbm(vec2 p){ float a = .5, s = 0.; mat2 r = mat2(.8, .6, -.6, .8); for (int i = 0; i < 6; i++) { s += a * n2(p); p = r * p * 2.03 + 11.3; a *= .5; } return s; }',
      'void main(){',
      '  vec3 d = normalize(vD); float h = max(d.y, 0.0), mu = max(dot(d, uSun), 0.0);',
      '  vec2 sd = normalize(uSun.xz), dd = normalize(d.xz + 1e-5); float side = dot(sd, dd) * .5 + .5;',
      // clear air behind the clouds: cold violet above, amber where the sun is
      '  vec3 zen = mix(vec3(.105, .125, .185), vec3(.2, .3, .46), 1. - uFury); vec3 hor = mix(vec3(.30, .235, .235), vec3(1.05, .62, .30), pow(side, 2.2)); hor = mix(hor, mix(vec3(.55, .58, .62), vec3(1.2, .85, .5), side), 1. - uFury);',
      '  vec3 col = mix(hor, zen, pow(smoothstep(0., .6, h), .55)); col += vec3(1., .62, .3) * pow(mu, 9.) * .5 + vec3(1., .8, .5) * pow(mu, 160.) * 2.2; col += vec3(1., .86, .62) * smoothstep(.9993, .9997, mu) * 26. * uDisc;',
      // the shattered moon
      '  vec3 M = normalize(vec3(.52, .47, -.72)), mx = normalize(cross(vec3(0., 1., 0.), M)), my = cross(M, mx); vec2 q = vec2(dot(d, mx), dot(d, my)) / .17; float front = step(0., dot(d, M));',
      '  if (front > 0. && dot(q, q) < 14.) { float r = length(q); vec2 cr = q * 3.; float crack = (fbm(q * 2.2 + 3.) - .5) * 1.1; float bite = q.x * .8 + q.y * .55 + crack * .5; float body = smoothstep(1., .985, r) * smoothstep(.40, .37, bite);',
      '    vec3 nn = vec3(q, sqrt(max(0., 1. - r * r))); float lit = clamp(dot(nn, normalize(vec3(-.75, .25, .5))), 0., 1.); float cra = fbm(q * 5. + 9.) * .6 + fbm(q * 14.) * .4; vec3 mc = vec3(.62, .60, .60) * (.45 + .8 * cra) * (lit * 1.1 + .05);',
      '    float edge = smoothstep(.30, .37, bite) * step(bite, .39) * smoothstep(1., .9, r); mc += vec3(1., .42, .12) * edge * .55;',
      '    vec2 f = q - vec2(.62, .42); vec2 fr = mat2(.86, .5, -.5, .86) * f; vec2 cell = floor(fr * 4.2), fc = fract(fr * 4.2) - .5; float rnd = h21(cell + 3.); float inR = smoothstep(1.7, .3, length(fr * vec2(.62, 1.35))); vec2 jit = (vec2(h21(cell + 7.), h21(cell + 13.)) - .5) * .5; float sh = max(abs(fc.x - jit.x) * (1. + rnd) + abs(fc.y - jit.y) * .8, abs(fc.y - jit.y)); float fragm = step(sh + (fbm(q * 9.) - .5) * .32, .24 * rnd * inR) * step(.38, bite) * step(.25, rnd);',
      '    float ring = smoothstep(.055, .0, abs(dot(q, normalize(vec2(-.34, 1.))) - .1)) * smoothstep(3.6, .8, length(q)); float rd = n2(q * vec2(26., 40.)) * n2(q * vec2(9., 60.) + 4.); vec3 rc = vec3(.62, .55, .5) * ring * smoothstep(.12, .5, rd) * (1. - body * step(0., q.y)) * .75;',
      '    float haze = mix(.72, .95, smoothstep(.1, .5, h)); col = mix(col, col * .45 + mc * 1.15, body * front * haze); col = mix(col, vec3(.46, .42, .42) * (.5 + rnd * .7), fragm * front * .85); col += rc * front; }',
      // two cloud decks: high streaks, and the heavy storm shelf that hangs over the Kiln
      '  vec2 cp = d.xz / (d.y + .13); float t = uTime * .006;',
      '  float kiln = exp(-pow(length(d.xz / max(d.y, .06) - vec2(0., -3.4)) * .42, 2.)) + .8 * exp(-pow(abs(d.x) * 2.6, 2.)) * smoothstep(.42, .02, d.y) * step(d.z, 0.);',
      '  float c1 = d.y > -.01 ? fbm(cp * .9 + vec2(t, t * .4)) : 0.; float cover = mix(.62, .4, uFury) - .10 * smoothstep(.3, -1., dd.y); float a1 = smoothstep(cover, cover + .26, c1) * smoothstep(-.01, .10, d.y);',
      '  if (a1 > 0.) { float c1b = fbm(cp * .9 + uSun.xz * .16 + vec2(t, t * .4)); float thick = smoothstep(cover, cover + .5, c1); float rim = clamp((c1 - c1b) * 5. + .32, 0., 1.);',
      '  vec3 under = mix(vec3(.098, .090, .108), vec3(.20, .155, .15), side); vec3 lit = mix(vec3(.42, .31, .30), vec3(1.5, .82, .40), pow(side, 1.6)); vec3 cc = mix(lit, under, thick * .85) * (.62 + .7 * rim); cc += vec3(1.2, .6, .26) * pow(mu, 5.) * (1. - thick) * .9;',
      '  cc += vec3(1., .27, .07) * kiln * uFury * (.35 + .5 * c1b) * (.92 + .08 * sin(uTime * 2.1));',
      '  float fl = uFlash * pow(max(dot(d, normalize(uFlashD)), 0.), 6.); cc += vec3(.85, .85, 1.1) * fl * (.3 + 1.6 * c1);',
      '  col = mix(col, cc, a1 * mix(.72, .96, uFury)); }',
      '  vec3 low = mix(hor * .62, vec3(.55, .2, .1), clamp(kiln, 0., 1.) * uFury * .45); col = mix(col, low, smoothstep(.10, -.02, d.y) * .85);',
      '  gl_FragColor = vec4(max(col, 0.), 1.);',
      '  #include <encodings_fragment>',
      '}'
    ].join('\n');
    m.needsUpdate = true;
  };
})();
