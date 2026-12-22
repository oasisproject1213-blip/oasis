/* =====================================================================================
   PELAGIC FRONTIER · ocean: seabed + islands, sky, Gerstner ocean surface, the underwater
   look (caustics, light absorption, fog, god rays, marine snow), time of day.
   Everything is procedural: no textures or model files.

   PF.height(x, z)       seabed / ground height in metres (sea level is y = 0)
   PF.waveH(x, z)        height of the ocean surface at a point right now (matches the shader)
   PF.mat(opts)          MeshStandardMaterial that knows it is underwater (caustics, absorption,
                         optional sway / fish tail wiggle / wing flap). Use it for everything.
   PF.env                time of day, light, fog. PF.env.tod = 0..24
   PF.SITES              named places (wrecks, reefs, station...) used by reef.js / main.js

   EXPAND: new region -> rawH() + a SITES entry. New look -> KEYS (time-of-day palette).
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, U = OASIS.util;
  var PF = window.PF = window.PF || {};
  var N = 400, SIZE = 2000, HALF = 1000, STEP = SIZE / N, P = N + 1;
  PF.SIZE = SIZE; PF.HALF = HALF; PF.LIMIT = 900;
  function ss(a, b, x) { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
  function mix(a, b, t) { return a + (b - a) * t; }
  PF.ss = ss; PF.mix = mix;

  /* ---------------------------------------------------------------- places */
  var S = PF.SITES = {
    haven:   { x: -120, z: 180, name: 'Saltmere Haven', r: 120 },
    reef:    { x: 110, z: 30, name: 'Lumen Reef', r: 160, depth: 12 },
    kelp:    { x: -400, z: -120, name: 'the Swaying Halls', r: 140, depth: 32 },
    hole:    { x: -40, z: -280, name: 'the Eye of Saltmere', r: 44, depth: 170 },
    maiden:  { x: 270, z: -250, name: 'wreck of the Ferrous Maiden', r: 50, depth: 46 },
    gull:    { x: -300, z: 360, name: 'wreck of the Gull\'s Lament', r: 36, depth: 22 },
    gate:    { x: 430, z: 190, name: 'the Drowned Gate', r: 55, depth: 58 },
    station: { x: 150, z: -500, name: 'Fathom Station', r: 50, depth: 72 },
    vents:   { x: -240, z: -590, name: 'the Ember Vents', r: 110, depth: 140 },
    trench:  { x: 640, z: -660, name: 'the Sunless Trench', r: 90, depth: 330 },
    gannet:  { x: 400, z: 450, name: 'Gannet Rock', r: 55 },
    palm:    { x: -560, z: 300, name: 'Palmcrest Isle', r: 120 },
    ostrel:  { x: -610, z: -440, name: 'Ostrel, the Drowned City', r: 110, depth: 64 },
    fall:    { x: 290, z: 690, name: 'the Leviathan Fall', r: 60, depth: 118 }
  };
  PF.TRENCH = { ax: 420, az: -420, bx: 860, bz: -900 };
  var ISLES = [
    { x: S.gannet.x, z: S.gannet.z, r: 52, h: 44, rock: 1 },
    { x: S.palm.x, z: S.palm.z, r: 118, h: 19 },
    { x: 590, z: -70, r: 26, h: 5 }, { x: -330, z: -400, r: 20, h: 4 }, { x: 120, z: 660, r: 32, h: 7 }, { x: -700, z: -200, r: 40, h: 9 }
  ];
  PF.ISLES = ISLES;
  PF.ATOLL = { x: S.haven.x, z: S.haven.z, r: 92, w: 17, gap: Math.PI * 0.62 };   // ring island, gap faces the reef
  function segD(x, z, ax, az, bx, bz) { var dx = bx - ax, dz = bz - az, t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz); t = t < 0 ? 0 : t > 1 ? 1 : t; return { d: Math.hypot(x - ax - dx * t, z - az - dz * t), t: t }; }
  function dS(s, x, z) { return Math.hypot(x - s.x, z - s.z); }
  PF.angDiff = function (a, b) { var d = ((a - b + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return d; };

  function rawH(x, z, o) {
    var f1 = K.fbm2(x * 0.0028 + 3.1, z * 0.0028 - 7.2, 5), f2 = K.fbm2(x * 0.019 + 1.7, z * 0.019 + 4.4, 3);
    var h = -52 + (f1 - 0.5) * 46 + (f2 - 0.5) * 5;
    var zone = 0;   // 0 sand, 1 reef, 2 kelp, 3 silt, 4 basalt, 5 vents
    var dH = dS(S.haven, x, z);
    h = mix(h, -17 + (K.fbm2(x * 0.011, z * 0.011, 3) - 0.5) * 12, 1 - ss(260, 540, dH));
    var dr = dS(S.reef, x, z), rf = 1 - ss(90, 175, dr);
    if (rf > 0) { h = mix(h, -10 + (K.fbm2(x * 0.035 + 9, z * 0.035, 3) - 0.5) * 11 + Math.max(0, K.fbm2(x * 0.09, z * 0.09, 2) - 0.55) * 14, rf); if (rf > 0.3) zone = 1; }
    var dk = dS(S.kelp, x, z), kf = 1 - ss(100, 170, dk);
    if (kf > 0) { h = mix(h, -33 + (K.fbm2(x * 0.03, z * 0.03 + 5, 3) - 0.5) * 12, kf); if (kf > 0.35) zone = 2; }
    // the deep: everything falls away toward the edge of the map
    var dO = Math.hypot(x + 60, z - 40);
    h -= ss(560, 980, dO) * 115;
    if (dO > 600) zone = 3;
    // flat-ish beds for the set pieces
    function bed(s, depth, r0, r1) { var t = 1 - ss(r0, r1, dS(s, x, z)); h = mix(h, -depth + (f2 - 0.5) * 3, t); return t; }
    bed(S.maiden, S.maiden.depth, 40, 95);
    bed(S.gull, S.gull.depth, 26, 70);
    if (bed(S.gate, S.gate.depth, 46, 110) > 0.4) zone = 4;
    bed(S.station, S.station.depth, 46, 105);
    if (bed(S.ostrel, S.ostrel.depth, 120, 210) > 0.4) zone = 4;
    bed(S.fall, S.fall.depth, 60, 130);
    var ve = bed(S.vents, S.vents.depth, 85, 175); if (ve > 0.3) zone = 5;
    if (ve > 0) h += ve * Math.max(0, K.fbm2(x * 0.05, z * 0.05 + 3, 3) - 0.5) * 30;
    // the Sunless Trench: a long steep rift
    var tr = segD(x, z, PF.TRENCH.ax, PF.TRENCH.az, PF.TRENCH.bx, PF.TRENCH.bz);
    var tw = 62 + 22 * Math.sin(tr.t * 9.0) + (f2 - 0.5) * 20, tf = 1 - ss(tw * 0.45, tw * 1.35, tr.d);
    if (tf > 0) { h = mix(h, -340 + (K.fbm2(x * 0.02, z * 0.02, 3) - 0.5) * 30 + ss(0.85, 1.0, tr.t) * 40, tf * tf * (3 - 2 * tf)); if (tf > 0.2) zone = 4; }
    // the Eye of Saltmere: a blue hole in a sandy plateau
    var dh = dS(S.hole, x, z);
    h = mix(h, -11 + (f2 - 0.5) * 2, 1 - ss(70, 140, dh));
    var hf = 1 - ss(S.hole.r - 8, S.hole.r + 4, dh);
    if (hf > 0) { h = mix(h, -S.hole.depth + dh * 0.9 + (f2 - 0.5) * 6, hf); if (hf > 0.5) zone = 4; }
    // islands
    var land = 0;
    for (var i = 0; i < ISLES.length; i++) {
      var I = ISLES[i], d = dS(I, x, z); if (d > I.r * 2.2) continue;
      var rr = I.r * (0.72 + 0.56 * K.fbm2(x * 0.012 + i * 7, z * 0.012 - i * 3, 3)), t = 1 - d / rr;
      var ih = I.rock ? mix(-22, I.h, ss(-0.35, 0.55, t)) + ss(0.0, 0.4, t) * (K.fbm2(x * 0.05, z * 0.05, 3) - 0.4) * 18
                      : mix(-20, I.h, ss(-0.7, 0.95, t)) + ss(0.25, 0.9, t) * (K.fbm2(x * 0.03, z * 0.03, 2) - 0.5) * 8;
      if (ih > h) { h = ih; if (I.rock && t > 0) land = 2; }
    }
    // the atoll that shelters Saltmere Haven
    var A = PF.ATOLL, ang = Math.atan2(z - A.z, x - A.x), gapD = Math.abs(PF.angDiff(ang, 0)), ringW = A.w * (0.75 + 0.5 * K.fbm2(ang * 3 + 5, 1.3, 2));
    var ringT = 1 - Math.abs(dH - A.r) / ringW, gapK = ss(0.12, 0.3, gapD);
    var ringH = mix(-3.5, 3.0, ss(-0.4, 0.6, ringT)) * 1 + ss(0.4, 1, ringT) * 1.6;
    ringH = mix(-6, ringH, gapK);
    if (dH < A.r) h = Math.max(h, mix(-5.5, -2.5, ss(A.r - 30, A.r, dH)));      // lagoon floor
    if (dH < A.r + ringW * 2.5) h = Math.max(h, ringH);
    if (o) { o.zone = zone; o.land = land; }
    return h;
  }
  PF.rawH = rawH;

  var H = new Float32Array(P * P), Z = new Uint8Array(P * P), L = new Uint8Array(P * P), o = {};
  for (var j = 0; j < P; j++) for (var i = 0; i < P; i++) { var k = j * P + i; H[k] = rawH(-HALF + i * STEP, -HALF + j * STEP, o); Z[k] = o.zone; L[k] = o.land; }
  PF.height = function (x, z) {
    var fx = (x + HALF) / STEP, fz = (z + HALF) / STEP;
    if (fx < 0 || fz < 0 || fx >= N || fz >= N) return -260;
    var i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, a = H[j * P + i], b = H[j * P + i + 1], c = H[(j + 1) * P + i], d = H[(j + 1) * P + i + 1];
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  };
  PF.zone = function (x, z) { var i = Math.round((x + HALF) / STEP), j = Math.round((z + HALF) / STEP); if (i < 0 || j < 0 || i > N || j > N) return 3; return Z[j * P + i]; };
  PF.normalY = function (x, z) { var e = 2, hx = PF.height(x + e, z) - PF.height(x - e, z), hz = PF.height(x, z + e) - PF.height(x, z - e); return 1 / Math.sqrt(1 + (hx * hx + hz * hz) / (4 * e * e)); };

  /* ---------------------------------------------------------------- shared uniforms */
  var PU = PF.U = {
    uPfTime: { value: 0 }, uPfCaus: { value: 1 }, uPfAbs: { value: new THREE.Vector3(0.095, 0.036, 0.022) }, uPfNight: { value: 0 }
  };
  var CAUSTIC = [
    'float pfC(vec2 p, float t){',
    '  vec2 i = p; float c = 1.0; float inten = 0.005;',
    '  for (int n = 0; n < 4; n++) { float tt = t * (1.0 - (3.5 / float(n + 1)));',
    '    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));',
    '    c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten))); }',
    '  c /= 4.0; c = 1.17 - pow(c, 1.4); return clamp(pow(abs(c), 8.0), 0.0, 2.0); }'
  ].join('\n');
  PF.CAUSTIC = CAUSTIC;
  var LFB = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );', 'getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );\n\t\tdirectLight.color *= pfSun;');

  /* triplanar detail: albedo + whiteout-blended normals sampled on the three world (or object) planes,
     so every surface gets texture without hand-made UVs */
  var TRI_FN = [
    'void pfTri(sampler2D tc, sampler2D tn, vec3 p, vec3 n, vec3 bw, out vec3 alb, out vec3 nrm){',
    '  vec2 ux = p.zy, uy = p.xz, uz = p.xy;',
    '  alb = texture2D(tc, ux).rgb * bw.x + texture2D(tc, uy).rgb * bw.y + texture2D(tc, uz).rgb * bw.z;',
    '  vec3 tx = texture2D(tn, ux).xyz * 2.0 - 1.0, ty = texture2D(tn, uy).xyz * 2.0 - 1.0, tz = texture2D(tn, uz).xyz * 2.0 - 1.0;',
    '  tx = vec3(tx.xy + n.zy, abs(tx.z) * n.x); ty = vec3(ty.xy + n.xz, abs(ty.z) * n.y); tz = vec3(tz.xy + n.xy, abs(tz.z) * n.z);',
    '  nrm = normalize(tx.zyx * bw.x + ty.xzy * bw.y + tz.xyz * bw.z); }'
  ].join('\n') + '\n';
  function triCode(op, sh) {
    var T = op.tri, c = '';
    function uni(name, set) { sh.uniforms[name] = { value: set.map }; sh.uniforms[name + 'n'] = { value: set.nrm }; c = 'uniform sampler2D ' + name + ', ' + name + 'n;\n' + c; }
    uni('pfT1', PF.TEX[T.t]); if (op.tri2) uni('pfT2', PF.TEX[op.tri2.t]); if (op.tri3) uni('pfT3', PF.TEX[op.tri3.t]);
    triCode.decl = c;
    var f = '{\n vec3 pfAx, pfAy, pfAz, pfP;\n';
    f += T.local ? ' pfAx = normalize(vPfAx); pfAy = normalize(vPfAy); pfAz = normalize(vPfAz); pfP = vPfL;\n'
                 : ' pfAx = normalize((viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz); pfAy = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); pfAz = normalize((viewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz); pfP = vPfW;\n';
    f += ' vec3 nB = normalize(vec3(dot(normal, pfAx), dot(normal, pfAy), dot(normal, pfAz)));\n vec3 bw = pow(abs(nB), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);\n';
    f += ' vec3 alb, nN; pfTri(pfT1, pfT1n, pfP / ' + T.s.toFixed(2) + ', nB, bw, alb, nN);\n';
    if (op.tri2) f += ' float w2 = 1.0 - smoothstep(' + (op.tri2.lo || 0.6).toFixed(2) + ', ' + (op.tri2.hi || 0.8).toFixed(2) + ', nB.y);\n if (w2 > 0.01) { vec3 a2, n2; pfTri(pfT2, pfT2n, pfP / ' + op.tri2.s.toFixed(2) + ', nB, bw, a2, n2); alb = mix(alb, a2, w2); nN = normalize(mix(nN, n2, w2)); }\n';
    if (op.tri3) f += ' float w3 = smoothstep(1.0, 2.4, pfP.y) * smoothstep(0.7, 0.85, nB.y);\n if (w3 > 0.01) { vec3 a3, n3; pfTri(pfT3, pfT3n, pfP / ' + op.tri3.s.toFixed(2) + ', nB, bw, a3, n3); alb = mix(alb, a3, w3); nN = normalize(mix(nN, n3, w3)); }\n';
    if (T.macro) f += ' alb *= 0.82 + 0.36 * texture2D(pfT1, pfP.xz / 61.0).r * texture2D(pfT1, pfP.zx / 23.0 + 0.3).g;\n';
    f += ' float pfFar = 1.0 - smoothstep(60.0, 260.0, length(vViewPosition));\n';
    f += ' diffuseColor.rgb *= mix(vec3(1.0), alb * ' + (T.g || 1.3).toFixed(2) + ', ' + (T.c == null ? 1 : T.c).toFixed(2) + ');\n';
    f += ' roughnessFactor = clamp(roughnessFactor * (1.25 - dot(alb, vec3(0.33)) * 0.4), 0.04, 1.0);\n';
    f += ' vec3 nP = normalize(mix(nB, nN, ' + (T.k == null ? 1 : T.k).toFixed(2) + ' * (0.35 + 0.65 * pfFar)));\n normal = normalize(nP.x * pfAx + nP.y * pfAy + nP.z * pfAz);\n}\n';
    return f;
  }

  /* the one material: standard PBR + the ocean's light. opts:
     color, roughness, metalness, merged (reads K.merge colours + emissive), glow, emissive, emissiveIntensity,
     sway (kelp/grass, metres of bend per metre of height), wiggle (fish tail), flap (ray wings), ripple (sand ripples),
     transparent, opacity, side, flat */
  PF.mat = function (op) {
    op = op || {};
    var m = new THREE.MeshStandardMaterial({ color: op.color == null ? 0xffffff : op.color, roughness: op.roughness == null ? 0.8 : op.roughness, metalness: op.metalness || 0,
      vertexColors: !!op.merged || !!op.vertexColors, flatShading: !!op.flat, side: op.side || THREE.FrontSide, transparent: !!op.transparent, opacity: op.opacity == null ? 1 : op.opacity,
      emissive: op.emissive || 0x000000, emissiveIntensity: op.emissiveIntensity == null ? 1 : op.emissiveIntensity, map: op.map || null, alphaTest: op.alphaTest || 0,
      envMapIntensity: op.env == null ? 0.45 : op.env * 0.45 });
    if (op.depthWrite === false) m.depthWrite = false;
    var glow = op.glow == null ? 2.5 : op.glow;
    m.onBeforeCompile = function (sh) {
      Object.keys(PU).forEach(function (k) { sh.uniforms[k] = PU[k]; });
      var vHead = '#include <common>\nuniform float uPfTime; varying vec3 vPfW;\n' + (op.merged ? 'attribute float emissive; varying float vEm;\n' : '');
      var vBody = '#include <begin_vertex>\n' + (op.merged ? 'vEm = emissive;\n' : '') +
        'vec3 pfIp = modelMatrix[3].xyz;\n#ifdef USE_INSTANCING\n pfIp += instanceMatrix[3].xyz;\n#endif\n';
      if (op.sway) vBody += 'float pfSw = max(transformed.y, 0.0) * ' + op.sway.toFixed(3) + ';\n transformed.x += sin(uPfTime * 0.9 + pfIp.x * 0.21 + pfIp.z * 0.13 + transformed.y * 0.18) * pfSw;\n transformed.z += cos(uPfTime * 0.7 + pfIp.z * 0.19 + transformed.y * 0.15) * pfSw * 0.8;\n';
      if (op.wiggle) vBody += 'float pfTail = smoothstep(0.15, -0.6, transformed.z);\n transformed.x += sin(uPfTime * ' + (op.wiggleF || 9).toFixed(2) + ' + pfIp.x * 1.7 + pfIp.z * 1.3 + transformed.z * 3.2) * ' + op.wiggle.toFixed(3) + ' * (0.25 + pfTail);\n';
      if (op.flap) vBody += 'float pfWing = abs(transformed.x);\n transformed.y += sin(uPfTime * ' + (op.flapF || 1.3).toFixed(2) + ' + pfIp.x * 0.05 - pfWing * 0.35) * pfWing * pfWing * ' + op.flap.toFixed(3) + ';\n';
      sh.vertexShader = sh.vertexShader.replace('#include <common>', vHead).replace('#include <begin_vertex>', vBody)
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 pfw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n pfw = instanceMatrix * pfw;\n#endif\nvPfW = (modelMatrix * pfw).xyz;');
      if (op.tri && op.tri.local) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPfL, vPfAx, vPfAy, vPfAz;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPfL = transformed;\n{ mat3 pfIm = mat3(1.0);\n#ifdef USE_INSTANCING\n pfIm = mat3(instanceMatrix);\n#endif\n mat3 pfMv = mat3(modelViewMatrix) * pfIm; vPfAx = pfMv[0]; vPfAy = pfMv[1]; vPfAz = pfMv[2]; }');
      var fHead = '#include <common>\nuniform float uPfTime, uPfCaus, uPfNight; uniform vec3 uPfAbs; varying vec3 vPfW;\n' + CAUSTIC + '\n' + (op.merged ? 'varying float vEm;\n' : '');
      var pre = 'float pfD = max(-vPfW.y, 0.0);\nvec3 pfAtt = exp(-pfD * uPfAbs);\nfloat pfCa = pfD > 0.05 ? pfC(vPfW.xz * 0.21 - 250.0, uPfTime * 0.55) * exp(-pfD * 0.035) * smoothstep(0.05, 1.0, pfD) : 0.0;\n' +
        'vec3 pfSun = pfAtt * (0.6 + pfCa * 1.1 * uPfCaus) ;\nif (pfD <= 0.05) pfSun = vec3(1.0);\n';
      var body = sh.fragmentShader.replace('#include <common>', fHead)
        .replace('#include <lights_fragment_begin>', pre + LFB)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= mix(vec3(1.0), pfAtt, step(0.05, pfD));\nreflectedLight.indirectSpecular *= pfAtt;');
      if (op.merged) body = body.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vEm * ' + glow.toFixed(2) + ' * (0.35 + uPfNight * 0.65);');
      if (op.tri) { var tcode = triCode(op, sh); body = body.replace('#include <common>', '#include <common>\n' + triCode.decl + TRI_FN + (op.tri.local ? 'varying vec3 vPfL, vPfAx, vPfAy, vPfAz;\n' : '')).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + tcode); }
      if (op.ripple) body = body.replace('#include <color_fragment>', '#include <color_fragment>\n{ float pfR = sin(vPfW.x * 1.9 + sin(vPfW.z * 0.55) * 2.6) * 0.5 + 0.5; float pfN = fract(sin(dot(floor(vPfW.xz * 3.0), vec2(12.9898, 78.233))) * 43758.5453);\n  diffuseColor.rgb *= mix(1.0, 0.9 + 0.14 * pfR + pfN * 0.05, smoothstep(0.5, 3.0, -vPfW.y)); }');
      sh.fragmentShader = body;
    };
    var triKey = op.tri ? ['t', op.tri.t, op.tri.s, op.tri.k, op.tri.local ? 'L' : 'W', op.tri2 ? op.tri2.t + op.tri2.s : '', op.tri3 ? op.tri3.t + op.tri3.s : '', op.tri.macro ? 'M' : ''].join('|') : '';
    m.customProgramCacheKey = function () { return 'pf' + (op.merged ? 'm' : '') + (op.sway || 0) + (op.wiggle || 0) + (op.flap || 0) + (op.ripple ? 'r' : '') + glow + triKey + (op.map ? 'map' : ''); };
    return m;
  };

  /* ---------------------------------------------------------------- textures */
  // tileable ocean detail normals (rgb) + foam noise (a): sums of waves with whole-number frequencies tile exactly
  PF.normalTex = (function () {
    var n = 256, d = new Uint8Array(n * n * 4), h = new Float32Array(n * n), f = new Float32Array(n * n), r = K.rng(77), W = [], Fw = [];
    for (var w = 0; w < 26; w++) { var a = r() * 6.283, fr = 2 + Math.floor(r() * 9) + (w > 16 ? 6 : 0); W.push([Math.round(Math.cos(a) * fr), Math.round(Math.sin(a) * fr), r() * 6.28, 1 / (fr + 1)]); }
    for (w = 0; w < 14; w++) { var a2 = r() * 6.283, fr2 = 4 + Math.floor(r() * 14); Fw.push([Math.round(Math.cos(a2) * fr2), Math.round(Math.sin(a2) * fr2), r() * 6.28]); }
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var s = 0, s2 = 0, u = x / n * 6.2832, v = y / n * 6.2832;
      for (w = 0; w < W.length; w++) s += Math.sin(W[w][0] * u + W[w][1] * v + W[w][2]) * W[w][3];
      for (w = 0; w < Fw.length; w++) s2 += Math.sin(Fw[w][0] * u + Fw[w][1] * v + Fw[w][2]);
      h[y * n + x] = s; f[y * n + x] = s2;
    }
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
      var hx = h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n], hy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x];
      var nx = -hx * 3.2, ny = -hy * 3.2, l = Math.sqrt(nx * nx + ny * ny + 1), i4 = (y * n + x) * 4;
      d[i4] = (nx / l * 0.5 + 0.5) * 255; d[i4 + 1] = (ny / l * 0.5 + 0.5) * 255; d[i4 + 2] = (1 / l * 0.5 + 0.5) * 255; d[i4 + 3] = U.clamp(f[y * n + x] * 0.09 + 0.5, 0, 1) * 255;
    }
    var t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return t;
  })();
  // seabed height for the water shader (shore foam, see-through shallows): -40..+10 m in 8 bits
  PF.depthTex = (function () {
    var d = new Uint8Array(P * P * 4);
    for (var k = 0; k < P * P; k++) { var v = U.clamp((H[k] + 40) / 50, 0, 1) * 255; d[k * 4] = v; d[k * 4 + 1] = v; d[k * 4 + 2] = v; d[k * 4 + 3] = 255; }
    var t = new THREE.DataTexture(d, P, P, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t;
  })();

  /* ---------------------------------------------------------------- waves (shader and CPU agree) */
  // [dirX, dirZ, wavelength, amplitude, speed scale]
  var WAVES = [[0.82, 0.57, 46, 0.36, 1], [0.32, 0.95, 29, 0.24, 1], [-0.55, 0.84, 17, 0.14, 1], [0.96, -0.28, 10.5, 0.08, 1], [-0.2, 0.98, 6.2, 0.045, 1]];
  PF.WAVES = WAVES; PF.waveScale = 1;
  function waveDisp(x, z, t, out) {
    var dx = 0, dy = 0, dz = 0, sc = PF.waveScale;
    for (var i = 0; i < WAVES.length; i++) {
      var w = WAVES[i], kk = 6.2832 / w[2], c = Math.sqrt(9.8 / kk), ph = kk * (w[0] * x + w[1] * z - c * t), a = w[3] * sc, q = 0.55 / (kk * a * WAVES.length + 1e-4);
      q = Math.min(q, 1.4); var cs = Math.cos(ph);
      dx += q * a * w[0] * cs; dz += q * a * w[1] * cs; dy += a * Math.sin(ph);
    }
    out.x = dx; out.y = dy; out.z = dz; return out;
  }
  var wtmp = { x: 0, y: 0, z: 0 };
  PF.waveH = function (x, z, t) {
    t = t == null ? PF.U.uPfTime.value : t; var px = x, pz = z;
    for (var it = 0; it < 2; it++) { waveDisp(px, pz, t, wtmp); px = x - wtmp.x; pz = z - wtmp.z; }
    return waveDisp(px, pz, t, wtmp).y;
  };
  var GLSL_WAVES = (function () {
    var s = 'vec3 pfWave(vec2 p, float t, float sc, inout vec3 nrm, inout float crest){ vec3 d = vec3(0.0); vec3 tx = vec3(1.0,0.0,0.0), tz = vec3(0.0,0.0,1.0);\n';
    WAVES.forEach(function (w) {
      var kk = 6.2832 / w[2], c = Math.sqrt(9.8 / kk), q = Math.min(1.4, 0.55 / (kk * w[3] * WAVES.length));
      s += ' { vec2 D = vec2(' + w[0].toFixed(4) + ',' + w[1].toFixed(4) + '); float k = ' + kk.toFixed(5) + '; float a = ' + w[3].toFixed(4) + ' * sc; float q = ' + q.toFixed(4) + ';\n' +
        '   float ph = k * (dot(D, p) - ' + c.toFixed(4) + ' * t); float cs = cos(ph), sn = sin(ph);\n' +
        '   d += vec3(q * a * D.x * cs, a * sn, q * a * D.y * cs);\n' +
        '   float wa = k * a; tx += vec3(-q * D.x * D.x * wa * sn, D.x * wa * cs, -q * D.x * D.y * wa * sn); tz += vec3(-q * D.x * D.y * wa * sn, D.y * wa * cs, -q * D.y * D.y * wa * sn);\n' +
        '   crest += max(0.0, sn) * q * wa; }\n';
    });
    s += ' nrm = normalize(cross(tz, tx)); return d; }\n';
    return s;
  })();

  /* ---------------------------------------------------------------- the sky (shared by water reflections) */
  var SKY_FN = [
    'uniform vec3 uTop, uHor, uSunDir, uSunCol, uMoonDir; uniform float uNightK;',
    'vec3 pfSky(vec3 d){ float y = max(d.y, 0.0);',
    '  vec3 c = mix(uHor, uTop, pow(y, 0.42));',
    '  float s = max(dot(d, uSunDir), 0.0);',
    '  c += uSunCol * (pow(s, 6.0) * 0.22 + pow(s, 64.0) * 0.5) * (1.0 - uNightK * 0.8);',
    '  c = mix(c, uHor * 0.92, smoothstep(0.02, -0.12, d.y));',
    '  return c; }'
  ].join('\n');

  PF.buildSea = function (c) {
    var scene = PF.scene = c.scene, env = PF.env;
    /* --- sky dome */
    var skyU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uMoonDir: { value: new THREE.Vector3() },
      uNightK: { value: 0 }, uTime: { value: 0 }, uUnder: { value: 0 }, uFogC: { value: new THREE.Color() }, uCloud: { value: 0.5 } };
    var sky = new THREE.Mesh(new THREE.SphereGeometry(4600, 40, 20), new THREE.ShaderMaterial({
      uniforms: skyU, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: [SKY_FN,
        'uniform float uTime, uUnder, uCloud; uniform vec3 uFogC; varying vec3 vD;',
        'float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
        'float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }',
        'float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * n2(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }',
        'void main(){ vec3 d = normalize(vD);',
        '  if (uUnder > 0.5) { gl_FragColor = vec4(uFogC, 1.0); return; }',
        '  vec3 c = pfSky(d);',
        '  float s = max(dot(d, uSunDir), 0.0); c += uSunCol * smoothstep(0.9993, 0.9997, s) * 30.0 * step(0.0, uSunDir.y + 0.03);',
        '  float m = max(dot(d, uMoonDir), 0.0); c += vec3(0.85, 0.9, 1.0) * smoothstep(0.9994, 0.9997, m) * 4.0 * uNightK + vec3(0.2, 0.3, 0.5) * pow(m, 40.0) * 0.4 * uNightK;',
        // stars
        '  vec2 sp = vec2(atan(d.z, d.x) * 120.0, d.y * 220.0); float st = h2(floor(sp)); c += vec3(0.8, 0.85, 1.0) * step(0.9975, st) * uNightK * smoothstep(0.05, 0.3, d.y) * (0.6 + 0.4 * sin(uTime * 3.0 + st * 80.0));',
        // clouds: a soft deck projected on a plane
        '  if (d.y > 0.0) { vec2 uv = d.xz / (d.y + 0.12) * 1.6 + vec2(uTime * 0.006, uTime * 0.003);',
        '    float cl = fbm(uv) * 0.75 + fbm(uv * 3.1 + 4.0) * 0.25; cl = smoothstep(0.62 - uCloud * 0.2, 0.86, cl) * smoothstep(0.0, 0.22, d.y);',
        '    vec3 lit = mix(uHor * 1.05, uSunCol * 0.9 + uTop * 0.3, 0.45 + 0.35 * pow(s, 3.0));',
        '    vec3 shade = mix(uTop * 0.75, uHor * 0.8, 0.5);',
        '    vec3 cc = mix(shade, lit, smoothstep(0.0, 1.0, fbm(uv * 2.0 + vec2(0.4, 0.2)))) * (1.0 - uNightK * 0.85);',
        '    c = mix(c, cc, cl * 0.85); }',
        '  gl_FragColor = vec4(c, 1.0); }'].join('\n')
    }));
    sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

    /* --- ocean surface: polar grid that follows the camera, dense near, sparse far */
    var RING = 150, SEG = 160, pos = [], idx = [];
    for (var r = 0; r <= RING; r++) {
      var rad = r === 0 ? 0 : 0.6 * Math.pow(1.058, r) - 0.55 + r * 0.32;
      for (var s = 0; s < SEG; s++) { var a = s / SEG * Math.PI * 2; pos.push(Math.cos(a) * rad, 0, Math.sin(a) * rad); }
    }
    for (r = 0; r < RING; r++) for (s = 0; s < SEG; s++) { var a0 = r * SEG + s, a1 = r * SEG + (s + 1) % SEG, b0 = a0 + SEG, b1 = a1 + SEG; idx.push(a0, a1, b0, a1, b1, b0); }
    var wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wg.setIndex(idx);
    PF.oceanRadius = 0.6 * Math.pow(1.058, RING) + RING * 0.32;
    var wU = PF.waterU = {
      uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uTop: skyU.uTop, uHor: skyU.uHor, uSunDir: skyU.uSunDir, uSunCol: skyU.uSunCol, uMoonDir: skyU.uMoonDir, uNightK: skyU.uNightK,
      uDeep: { value: new THREE.Color(0x06324a) }, uShallow: { value: new THREE.Color(0x2fc4c0) }, uFogC: { value: new THREE.Color() }, uFogD: { value: 0.0008 }, uUnder: { value: 0 },
      uDepthTex: { value: PF.depthTex }, uNrm: { value: PF.normalTex }, uSize: { value: SIZE }, uLight: { value: 1 }, uWaveSc: { value: 1 }
    };
    var water = new THREE.Mesh(wg, new THREE.ShaderMaterial({
      uniforms: wU, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: ['uniform float uTime, uWaveSc; uniform vec3 uCam; varying vec3 vW, vN; varying float vCrest, vFade;', GLSL_WAVES,
        'void main(){ vec3 p = position + vec3(uCam.x, 0.0, uCam.z); float r = length(position.xz);',
        '  float fade = 1.0 - smoothstep(180.0, 900.0, r); vFade = fade; vec3 n = vec3(0.0, 1.0, 0.0); float cr = 0.0;',
        '  vec3 d = pfWave(p.xz, uTime, uWaveSc * fade, n, cr); p += d; vW = p; vN = n; vCrest = cr;',
        '  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }'].join('\n'),
      fragmentShader: [SKY_FN,
        'uniform float uTime, uFogD, uUnder, uSize, uLight; uniform vec3 uCam, uDeep, uShallow, uFogC; uniform sampler2D uDepthTex, uNrm; varying vec3 vW, vN; varying float vCrest, vFade;',
        'void main(){',
        '  vec3 V = normalize(uCam - vW); float dist = length(uCam - vW);',
        '  float df = 1.0 - smoothstep(60.0, 700.0, dist);',
        '  vec4 nA = texture2D(uNrm, vW.xz / 31.0 + uTime * vec2(0.011, 0.007)); vec4 nB = texture2D(uNrm, vW.xz / 9.0 + uTime * vec2(-0.017, 0.012));',
        '  vec2 dn = (nA.xy * 2.0 - 1.0) * 0.55 + (nB.xy * 2.0 - 1.0) * 0.35;',
        '  vec3 N = normalize(vN + vec3(dn.x, 0.0, dn.y) * (0.25 + 0.75 * df));',
        '  vec3 L = uSunDir.y > -0.05 ? uSunDir : uMoonDir; vec3 Lc = uSunDir.y > -0.05 ? uSunCol : vec3(0.5, 0.6, 0.85) * 0.5;',
        '  vec2 duv = (vW.xz + uSize * 0.5) / uSize; float bed = (duv.x < 0.0 || duv.y < 0.0 || duv.x > 1.0 || duv.y > 1.0) ? -60.0 : texture2D(uDepthTex, duv).r * 50.0 - 40.0;',
        '  float wd = max(vW.y - bed, 0.0);',
        '  float foamN = nB.a * 0.6 + nA.a * 0.4;',
        '  if (gl_FrontFacing) {',
        '    float ndv = max(dot(N, V), 0.0); float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);',
        '    vec3 R = reflect(-V, N); R.y = abs(R.y); vec3 sky = pfSky(R);',
        '    vec3 body = mix(uShallow, uDeep, 1.0 - exp(-wd * 0.075)) * uLight;',
        '    float sss = pow(max(dot(V, -L + N * 0.3), 0.0), 3.0) * (0.25 + vCrest * 2.0);',
        '    body += vec3(0.05, 0.42, 0.38) * sss * uLight * 0.6;',
        '    vec3 col = mix(body, sky, fres * 0.9);',
        '    float sp = max(dot(R, L), 0.0); col += Lc * (pow(sp, 700.0) * 14.0 + pow(sp, 80.0) * 0.5) * step(-0.02, L.y);',
        '    float shore = 1.0 - smoothstep(0.0, 1.9 + sin(uTime * 0.9 + vW.x * 0.08 + vW.z * 0.05) * 0.6, wd);',
        '    float foam = smoothstep(0.42, 0.72, foamN + shore * 0.55) * shore + smoothstep(0.55, 1.0, vCrest * 2.4) * smoothstep(0.5, 0.75, foamN) * 0.5;',
        '    foam *= vFade; col = mix(col, vec3(0.92, 0.96, 0.97) * (uLight * 0.8 + 0.2), clamp(foam, 0.0, 1.0) * 0.85);',
        '    float a = mix(0.58, 0.97, smoothstep(0.5, 14.0, wd)); a = max(a, fres); a = max(a, foam);',
        '    a *= mix(0.72, 1.0, smoothstep(6.0, 45.0, dist)); a = max(a, foam);',
        '    float fog = 1.0 - exp(-uFogD * uFogD * dist * dist); col = mix(col, uFogC, fog);',
        '    gl_FragColor = vec4(col, mix(a, 1.0, fog));',
        '  } else {',
        '    vec3 Nd = -N; float up = max(dot(-V, vec3(0.0, 1.0, 0.0)), 0.0);',
        '    float win = smoothstep(0.55, 0.8, dot(-V, normalize(-Nd + vec3(0.0, 1.5, 0.0))));',
        '    vec3 T = refract(-V, Nd, 1.33); vec3 above = pfSky(normalize(T + vec3(0.0, 0.001, 0.0)));',
        '    float g = pow(max(dot(normalize(T), L), 0.0), 24.0) * step(0.0, L.y);',
        '    vec3 tir = uFogC * 1.25 + vec3(0.0, 0.03, 0.04) * uLight;',
        '    vec3 col = mix(tir, above * 0.9 + Lc * g * 2.5, win);',
        '    col += vec3(0.6, 0.9, 1.0) * smoothstep(0.6, 0.95, foamN) * 0.06 * uLight;',
        '    float fog = 1.0 - exp(-uFogD * uFogD * dist * dist); col = mix(col, uFogC, fog);',
        '    gl_FragColor = vec4(col, 0.96);',
        '  } }'].join('\n')
    }));
    water.frustumCulled = false; water.renderOrder = 5; scene.add(water);

    /* --- seabed and islands */
    var tg = new THREE.BufferGeometry(), tp = new Float32Array(P * P * 3), tc = new Float32Array(P * P * 3), ti = [];
    var col = new THREE.Color(), cA = new THREE.Color();
    var SAND = new THREE.Color(0xd8c69c), WSAND = new THREE.Color(0xb9a47a), GRASS = new THREE.Color(0x5b8f3a), GRASS2 = new THREE.Color(0x3f7a33), ROCK = new THREE.Color(0x857868), DROCK = new THREE.Color(0x5d5a55),
      SEAG = new THREE.Color(0x6d8443), SILT = new THREE.Color(0x8a8f8c), BASALT = new THREE.Color(0x3a3a40), VENT = new THREE.Color(0x4a3a36), REEFB = new THREE.Color(0xc9b48e), KELPB = new THREE.Color(0x7a7458), CLIFF = new THREE.Color(0x9a948a);
    for (var j = 0; j < P; j++) for (var i = 0; i < P; i++) {
      var k = j * P + i, x = -HALF + i * STEP, z = -HALF + j * STEP, h = H[k];
      tp[k * 3] = x; tp[k * 3 + 1] = h; tp[k * 3 + 2] = z;
      var hx = H[j * P + Math.min(N, i + 1)] - H[j * P + Math.max(0, i - 1)], hz = H[Math.min(N, j + 1) * P + i] - H[Math.max(0, j - 1) * P + i];
      var slope = Math.hypot(hx, hz) / (2 * STEP), n1 = K.fbm2(x * 0.04, z * 0.04, 3), n2 = K.noise2(x * 0.17, z * 0.17);
      var wet = ss(1.1, 0.2, h) * ss(-1.5, -0.2, h);
      if (h > 0.2) {
        var g = ss(1.0, 2.6, h) * (1 - ss(0.45, 0.8, slope));
        col.copy(SAND).lerp(GRASS, g).lerp(GRASS2, g * ss(0.4, 0.7, n1));
        col.lerp(L[k] === 2 ? CLIFF : ROCK, ss(0.55, 0.95, slope) * (L[k] === 2 ? 1 : 0.9));
        if (L[k] === 2 && h > 6) col.lerp(CLIFF, 0.6 + 0.3 * n2);
      } else {
        var zn = Z[k];
        col.copy(SAND).lerp(WSAND, ss(-1, -8, h) * 0.4);
        if (zn === 1) col.lerp(REEFB, 0.5);
        if (zn === 2) col.lerp(KELPB, 0.55 + n1 * 0.3);
        col.lerp(SEAG, ss(0.52, 0.68, n1) * ss(-3, -6, h) * (1 - ss(-24, -36, h)) * (zn === 0 || zn === 1 ? 1 : 0.4));
        col.lerp(SILT, ss(-60, -120, h) * 0.7);
        if (zn === 4) col.lerp(BASALT, 0.75);
        if (zn === 5) col.lerp(VENT, 0.8);
        col.lerp(zn >= 4 ? BASALT : DROCK, ss(0.55, 1.1, slope) * 0.85);
      }
      cA.setScalar(0.9 + n2 * 0.2); col.multiply(cA); col.multiplyScalar(1 - wet * 0.28);
      tc[k * 3] = col.r; tc[k * 3 + 1] = col.g; tc[k * 3 + 2] = col.b;
    }
    for (j = 0; j < N; j++) for (i = 0; i < N; i++) { var q0 = j * P + i, q1 = q0 + 1, q2 = q0 + P, q3 = q2 + 1; ti.push(q0, q2, q1, q1, q2, q3); }
    tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setAttribute('color', new THREE.BufferAttribute(tc, 3)); tg.setIndex(ti); tg.computeVertexNormals();
    var ground = new THREE.Mesh(tg, PF.mat({ vertexColors: true, roughness: 0.95, ripple: true, tri: { t: 'sand', s: 4.5, k: 0.9, macro: true, g: 1.28 }, tri2: { t: 'rock', s: 8, lo: 0.55, hi: 0.82 }, tri3: { t: 'grass', s: 3.5 } }));
    ground.receiveShadow = true; scene.add(ground);
    // a dark floor out to the horizon so the deep never shows a gap
    var abyss = new THREE.Mesh(new THREE.RingGeometry(HALF * 0.98, 6000, 48, 1).rotateX(-Math.PI / 2), PF.mat({ color: 0x40464a, roughness: 1 }));
    abyss.position.y = -262; scene.add(abyss);

    /* --- lights */
    var sun = PF.sun = new THREE.DirectionalLight(0xffffff, 2.6);
    sun.castShadow = c.stage.tier !== 'low'; sun.shadow.mapSize.set(2048, 2048); var sc = sun.shadow.camera; sc.left = sc.bottom = -70; sc.right = sc.top = 70; sc.near = 1; sc.far = 600; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
    scene.add(sun); scene.add(sun.target);
    var hemi = PF.hemi = new THREE.HemisphereLight(0xbfe4ff, 0x6a7a60, 0.75); scene.add(hemi);
    scene.fog = new THREE.FogExp2(0xbfd8ea, 0.0008);

    /* --- god rays: soft shafts of light hanging under the surface */
    var GR = 34, gp = [], gu = [], go = [];
    var gquad = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 0], [0.5, 1], [-0.5, 1]];
    var rr = K.rng(91);
    for (var gi = 0; gi < GR; gi++) {
      var ox = (rr() - 0.5) * 140, oz = (rr() - 0.5) * 140, wdt = 3 + rr() * 9, hh = 38 + rr() * 30, sd = rr();
      gquad.forEach(function (q) { gp.push(q[0] * wdt, -q[1] * hh, 0); gu.push(q[0] + 0.5, q[1]); go.push(ox, oz, sd); });
    }
    var rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(gu, 2)); rg.setAttribute('aOff', new THREE.Float32BufferAttribute(go, 3));
    var rayU = PF.rayU = { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uK: { value: 0 }, uTilt: { value: new THREE.Vector2() }, uCol: { value: new THREE.Color(0x9fe8ff) } };
    var rays = new THREE.Mesh(rg, new THREE.ShaderMaterial({
      uniforms: rayU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      vertexShader: ['attribute vec3 aOff; uniform vec3 uCam; uniform vec2 uTilt; uniform float uTime; varying vec2 vUv; varying float vA, vY, vS;',
        'void main(){ vUv = uv; vS = aOff.z; vec2 c = mod(aOff.xy - uCam.xz + 70.0, 140.0) - 70.0 + uCam.xz;',
        '  vec3 toC = vec3(c.x, 0.0, c.y) - uCam; vec3 rt = normalize(vec3(-toC.z, 0.0, toC.x) + 1e-4);',
        '  vec3 p = vec3(c.x, 0.4, c.y) + rt * position.x + vec3(uTilt.x, 1.0, uTilt.y) * position.y;',
        '  vY = p.y; vA = smoothstep(4.0, 22.0, length(toC.xz)) * (1.0 - smoothstep(55.0, 70.0, length(toC.xz)));',
        '  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }'].join('\n'),
      fragmentShader: ['uniform float uTime, uK; uniform vec3 uCol; varying vec2 vUv; varying float vA, vY, vS;',
        'void main(){ float edge = sin(vUv.x * 3.14159); edge *= edge; float len = (1.0 - vUv.y) * smoothstep(0.0, 0.15, vUv.y);',
        '  float fl = 0.55 + 0.45 * sin(uTime * (0.4 + vS * 0.5) + vS * 40.0);',
        '  float a = edge * len * fl * vA * uK * 0.075; gl_FragColor = vec4(uCol * a, 1.0); }'].join('\n')
    }));
    rays.frustumCulled = false; rays.renderOrder = 3; scene.add(rays);

    /* --- marine snow: drifting motes that wrap around the camera */
    var SN = 2600, sp2 = new Float32Array(SN * 3), sr = K.rng(5);
    for (var si = 0; si < SN; si++) { sp2[si * 3] = sr() * 60; sp2[si * 3 + 1] = sr() * 60; sp2[si * 3 + 2] = sr() * 60; }
    var sgeo = new THREE.BufferGeometry(); sgeo.setAttribute('position', new THREE.BufferAttribute(sp2, 3));
    var snowU = PF.snowU = { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uK: { value: 0 }, uCol: { value: new THREE.Color(0xbfe6f0) }, uScale: { value: 400 } };
    var snow = new THREE.Points(sgeo, new THREE.ShaderMaterial({
      uniforms: snowU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: ['uniform vec3 uCam; uniform float uTime, uScale; varying float vA;',
        'void main(){ vec3 p = position + vec3(sin(uTime * 0.2 + position.y) * 1.5, -uTime * 0.25, cos(uTime * 0.17 + position.x) * 1.5);',
        '  p = mod(p - uCam + 30.0, 60.0) - 30.0; float d = length(p); p += uCam;',
        '  vA = smoothstep(30.0, 12.0, d) * smoothstep(0.3, 1.5, d) * step(p.y, -0.6);',
        '  vec4 mv = viewMatrix * vec4(p, 1.0); gl_PointSize = 0.09 * uScale / max(0.3, -mv.z); gl_Position = projectionMatrix * mv; }'].join('\n'),
      fragmentShader: ['uniform vec3 uCol; uniform float uK; varying float vA;',
        'void main(){ vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.1, length(c)) * vA * uK; if (a < 0.01) discard; gl_FragColor = vec4(uCol * a * 0.55, 1.0); }'].join('\n')
    }));
    snow.frustumCulled = false; snow.renderOrder = 4; scene.add(snow);

    /* --- underwater screen pass: gentle wobble, depth darkening toward the bottom of the frame */
    var uwPass = new THREE.ShaderPass({
      uniforms: { tDiffuse: { value: null }, uUnder: { value: 0 }, uTime: { value: 0 }, uDark: { value: 0 }, uLine: { value: -2 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: ['uniform sampler2D tDiffuse; uniform float uUnder, uTime, uDark, uLine; varying vec2 vUv;',
        'void main(){ vec2 uv = vUv;',
        '  if (uUnder > 0.001) uv += vec2(sin(uv.y * 22.0 + uTime * 1.7), cos(uv.x * 18.0 + uTime * 1.3)) * 0.0016 * uUnder;',
        '  vec3 c = texture2D(tDiffuse, uv).rgb;',
        '  c *= mix(1.0, mix(1.0 - uDark, 1.0, smoothstep(0.0, 0.9, vUv.y)), uUnder);',
        // the waterline when the lens is half in, half out
        '  float wl = smoothstep(0.006, 0.0, abs(vUv.y - uLine)); c = mix(c, vec3(0.75, 0.9, 0.95), wl * 0.35);',
        '  gl_FragColor = vec4(c, 1.0); }'].join('\n')
    });
    c.stage.insertPass(uwPass); PF.uwPass = uwPass;

    PF.sky = sky; PF.water = water; PF.ground = ground; PF.skyU = skyU;
    /* --- image-based lighting: the live sky baked into a prefiltered cube map for reflections */
    var envScene = new THREE.Scene(), envSky = new THREE.Mesh(sky.geometry, sky.material); envSky.frustumCulled = false; envScene.add(envSky);
    var cubeRT = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, generateMipmaps: false }), cubeCam = new THREE.CubeCamera(1, 10000, cubeRT);
    var pmrem = new THREE.PMREMGenerator(c.stage.renderer), envRT = null;
    PF.bakeEnv = function () {
      var u = skyU.uUnder.value; skyU.uUnder.value = 0;
      try { cubeCam.update(c.stage.renderer, envScene); var next = pmrem.fromCubemap(cubeRT.texture); if (envRT) envRT.dispose(); envRT = next; scene.environment = envRT.texture; } catch (e) { }
      skyU.uUnder.value = u;
    };
    /* --- sun shafts: radial blur of the brightest pixels away from the sun (above water) */
    var shaftPass = new THREE.ShaderPass({
      uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uK: { value: 0 }, uAspect: { value: 1.7 }, uCol: { value: new THREE.Color(1, 0.9, 0.75) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: ['uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uK, uAspect; uniform vec3 uCol; varying vec2 vUv;',
        'void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; if (uK < 0.002) { gl_FragColor = vec4(c, 1.0); return; }',
        '  vec2 d = (vUv - uSun) / 40.0 * 0.85; vec2 uv = vUv; float il = 1.0, acc = 0.0;',
        '  float j = fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453); uv -= d * j;',
        '  for (int i = 0; i < 40; i++) { uv -= d; vec3 s = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).rgb; float l = max(dot(s, vec3(0.3, 0.59, 0.11)) - 0.95, 0.0); acc += min(l, 4.0) * il; il *= 0.955; }',
        '  acc /= 40.0; float fall = 1.0 - smoothstep(0.0, 1.0, length((vUv - uSun) * vec2(uAspect, 1.0)));',
        '  c += uCol * acc * uK * fall * 1.1; gl_FragColor = vec4(c, 1.0); }'].join('\n')
    });
    c.stage.insertPass(shaftPass); PF.shaftPass = shaftPass;
    c.stage.onResize(function (W, H) { shaftPass.uniforms.uAspect.value = W / H; });
    env.apply(0);
  };

  /* ---------------------------------------------------------------- time of day + the medium */
  // [hour, sky top, horizon, sun colour, sun intensity, hemi sky, hemi ground, hemi intensity, shallow water, deep water, underwater fog]
  var KEYS = [
    [0, 0x040a1a, 0x0d1d36, 0x8aa6ff, 0.2, 0x2a3c66, 0x0b1018, 0.32, 0x0d4c5a, 0x031322, 0x010a12],
    [4.6, 0x0a1430, 0x1a2848, 0x8aa6ff, 0.2, 0x2a3c66, 0x0b1018, 0.32, 0x0d4c5a, 0x031322, 0x010a12],
    [5.8, 0x2c3d70, 0xf09a6a, 0xff9a5a, 0.7, 0x7a86b0, 0x4a3a40, 0.5, 0x2a8a98, 0x0a2a44, 0x0a3a50],
    [7.5, 0x3e7cc8, 0xcfe2ee, 0xffe2b8, 1.7, 0xbcdcff, 0x7a8068, 0.5, 0x30c6c2, 0x06345a, 0x0c5a74],
    [12, 0x2a6ed2, 0xbfe0f2, 0xfff6ea, 2.0, 0xc4e4ff, 0x80866c, 0.55, 0x34d0c6, 0x05385e, 0x0d6680],
    [16.5, 0x3768b6, 0xf3d2a0, 0xffd2a0, 1.8, 0xc0d4f0, 0x86765a, 0.5, 0x34c4bc, 0x07345a, 0x0c5a74],
    [18.4, 0x31407e, 0xf6905a, 0xff8a48, 1.0, 0x9a90b8, 0x6a4a40, 0.55, 0x2a9aa0, 0x0a2c4a, 0x0b4a60],
    [19.6, 0x111a3c, 0x4a3a5a, 0xc07090, 0.28, 0x4a5078, 0x1a1820, 0.38, 0x145a68, 0x041a2c, 0x041824],
    [21, 0x040a1a, 0x0d1d36, 0x8aa6ff, 0.2, 0x2a3c66, 0x0b1018, 0.32, 0x0d4c5a, 0x031322, 0x010a12],
    [24, 0x040a1a, 0x0d1d36, 0x8aa6ff, 0.2, 0x2a3c66, 0x0b1018, 0.32, 0x0d4c5a, 0x031322, 0x010a12]
  ];
  var cA2 = new THREE.Color(), cB2 = new THREE.Color(), tmpC = new THREE.Color(), V3 = new THREE.Vector3();
  function lerpHex(a, b, t, out) { cA2.setHex(a); cB2.setHex(b); return out.copy(cA2).lerp(cB2, t); }
  var env = PF.env = {
    tod: 9.5, rate: 1 / 50, under: false, camDepth: 0, night: 0, light: 1, sunDir: new THREE.Vector3(), sunElev: 0,
    top: new THREE.Color(), hor: new THREE.Color(), sunC: new THREE.Color(), hs: new THREE.Color(), hg: new THREE.Color(), shallow: new THREE.Color(), deep: new THREE.Color(), uwFog: new THREE.Color(),
    sunI: 1, hemiI: 1, lampBoost: 0,
    apply: function (dt) {
      env.tod = (env.tod + dt * env.rate) % 24;
      var t = env.tod, a = KEYS[0], b = KEYS[1];
      for (var i = 0; i < KEYS.length - 1; i++) if (t >= KEYS[i][0] && t <= KEYS[i + 1][0]) { a = KEYS[i]; b = KEYS[i + 1]; break; }
      var f = (t - a[0]) / Math.max(0.001, b[0] - a[0]); f = f * f * (3 - 2 * f);
      lerpHex(a[1], b[1], f, env.top); lerpHex(a[2], b[2], f, env.hor); lerpHex(a[3], b[3], f, env.sunC); env.sunI = mix(a[4], b[4], f);
      lerpHex(a[5], b[5], f, env.hs); lerpHex(a[6], b[6], f, env.hg); env.hemiI = mix(a[7], b[7], f);
      lerpHex(a[8], b[8], f, env.shallow); lerpHex(a[9], b[9], f, env.deep); lerpHex(a[10], b[10], f, env.uwFog);
      // the sun arcs east to west, tilted to the south; the moon opposite
      var ang = (t - 6) / 12 * Math.PI;
      env.sunDir.set(Math.cos(ang) * 0.9, Math.sin(ang), 0.42).normalize(); env.sunElev = env.sunDir.y;
      env.night = 1 - ss(-0.12, 0.12, env.sunDir.y);
      env.light = U.clamp(env.sunI / 2.0, 0.12, 1);
    }
  };

  var camPrev = new THREE.Vector3();
  PF.updateSea = function (dt, t, camera, focus) {
    env.apply(dt);
    var cp = camera.position, wh = PF.waveH(cp.x, cp.z, t), under = cp.y < wh - 0.02;
    env.under = under; env.camDepth = Math.max(0, -cp.y); env.waterAtCam = wh;
    PU.uPfTime.value = t; PU.uPfNight.value = env.night; PU.uPfCaus.value = (1 - env.night) * U.clamp(env.sunI / 1.7, 0, 1);
    var skyU = PF.skyU, wU = PF.waterU;
    skyU.uTop.value.copy(env.top); skyU.uHor.value.copy(env.hor); skyU.uSunCol.value.copy(env.sunC).multiplyScalar(Math.min(1.4, env.sunI / 1.4));
    skyU.uSunDir.value.copy(env.sunDir); skyU.uMoonDir.value.copy(env.sunDir).negate(); skyU.uMoonDir.value.y = Math.abs(skyU.uMoonDir.value.y) * 0.8 + 0.1; skyU.uMoonDir.value.normalize();
    skyU.uNightK.value = env.night; skyU.uTime.value = t; skyU.uUnder.value = under ? 1 : 0;
    PF.sky.position.copy(cp);
    // the medium the camera is in decides the fog
    var fog = PF.fogC || (PF.fogC = new THREE.Color()), fd;
    if (under) {
      var dk = Math.exp(-env.camDepth * 0.022);
      fog.copy(env.uwFog).multiplyScalar(0.18 + 0.82 * dk);
      fd = mix(0.0105, 0.018, Math.exp(-env.camDepth * 0.02));   // the deep is clear, just dark
    } else { fog.copy(env.hor).lerp(env.top, 0.08); fd = 0.00075; }
    c3(PF.scene.fog.color, fog); PF.scene.fog.density = fd;
    wU.uFogC.value.copy(fog); wU.uFogD.value = fd; skyU.uFogC.value.copy(fog);
    wU.uTime.value = t; wU.uCam.value.copy(cp); wU.uUnder.value = under ? 1 : 0; wU.uShallow.value.copy(env.shallow); wU.uDeep.value.copy(env.deep); wU.uLight.value = Math.max(0.12, env.light);
    PF.water.renderOrder = under ? -1 : 5;
    // lights
    var sun = PF.sun, lit = env.sunDir.y > -0.05;
    var L = lit ? env.sunDir : skyU.uMoonDir.value;
    sun.color.copy(lit ? env.sunC : tmpC.setHex(0x9fb4ff)); sun.intensity = lit ? env.sunI : 0.32;
    sun.position.set(focus.x + L.x * 300, focus.y + L.y * 300, focus.z + L.z * 300); sun.target.position.copy(focus);
    PF.hemi.color.copy(env.hs); PF.hemi.groundColor.copy(env.hg); PF.hemi.intensity = env.hemiI * 0.6;
    // god rays and marine snow only exist below the surface
    var rk = under ? (1 - ss(10, 45, env.camDepth)) * (1 - env.night) * U.clamp(env.sunI / 1.6, 0, 1) : 0;
    PF.rayU.uK.value = K.damp(PF.rayU.uK.value, rk, 3, dt); PF.rayU.uCam.value.copy(cp); PF.rayU.uTime.value = t;
    var rf = V3.copy(L).multiplyScalar(-1); PF.rayU.uTilt.value.set(-L.x * 0.35, -L.z * 0.35);
    PF.rayU.uCol.value.copy(env.shallow).lerp(tmpC.setHex(0xffffff), 0.45);
    PF.snowU.uK.value = K.damp(PF.snowU.uK.value, under ? 1 : 0, 4, dt); PF.snowU.uCam.value.copy(cp); PF.snowU.uTime.value = t;
    PF.snowU.uCol.value.copy(env.shallow).lerp(tmpC.setHex(0xffffff), 0.5).multiplyScalar(0.25 + 0.75 * Math.exp(-env.camDepth * 0.02) + env.lampBoost * 0.4);
    var up = PF.uwPass.uniforms; up.uUnder.value = K.damp(up.uUnder.value, under ? 1 : 0, 10, dt); up.uTime.value = t; up.uDark.value = U.clamp(env.camDepth / 120, 0, 0.55);
    // waterline across the lens when the camera sits right at the surface
    up.uLine.value = Math.abs(cp.y - wh) < 0.35 ? 0.5 + (cp.y - wh) * 0.8 : -2;
    PF._envT = (PF._envT || 0) - dt; if (PF._envT <= 0 && PF.bakeEnv) { PF._envT = 3; PF.bakeEnv(); }
    var sp = PF.shaftPass; if (sp) {
      var sv = V3.copy(env.sunDir).multiplyScalar(4000).add(cp).project(camera), on = !under && env.sunDir.y > -0.02 && sv.z < 1 && Math.abs(sv.x) < 1.6 && Math.abs(sv.y) < 1.6;
      sp.uniforms.uSun.value.set(sv.x * 0.5 + 0.5, sv.y * 0.5 + 0.5);
      sp.uniforms.uK.value = K.damp(sp.uniforms.uK.value, on ? (1 - env.night) * 0.9 : 0, 4, dt);
      sp.uniforms.uCol.value.copy(env.sunC);
    }
    camPrev.copy(cp);
  };
  function c3(a, b) { a.copy(b); }
})();
