/* =====================================================================================
   FARPOINT · space: the Auric system. Starfield and nebula sky, the star, planets drawn by
   one procedural shader (oceans, deserts, ice, lava, gas bands, clouds, atmosphere), Maelis's
   rings, the Scatter asteroid field, three stations, wrecks and a comet.

   Floating origin: everything lives in FP.space.root and is moved so the ship sits at the
   origin. Bodies far away are pulled closer and shrunk by the same factor (same angular size),
   which keeps the depth buffer precise from 1 m to 300 km.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, FP = window.FP, V3 = THREE.Vector3, PI = Math.PI;
  var NEAR = 14000, SQUASH = 0.05;

  /* ---------------------------------------------------------------- sky: stars + dust lanes */
  FP.spaceSkyMat = function () {
    return new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uBright: { value: 1 } }, side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: FP.GLSL_NOISE + [
        'uniform float uT, uBright; varying vec3 vD;',
        'vec3 stars(vec3 d, float sc, float th){ vec3 p = d * sc; vec3 i = floor(p); vec3 f = fract(p) - 0.5; float h = fpH(i); if (h < th) return vec3(0.0);',
        '  vec3 o = vec3(fpH(i + 3.1), fpH(i + 7.7), fpH(i + 1.3)) - 0.5; float dd = length(f - o * 0.7); float b = (h - th) / (1.0 - th);',
        '  float tw = 0.75 + 0.25 * sin(uT * (1.0 + h * 4.0) + h * 40.0);',
        '  vec3 c = mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.85, 0.65), fpH(i + 9.0)); return c * smoothstep(0.08, 0.0, dd) * b * b * 9.0 * tw; }',
        'void main(){',
        '  vec3 d = normalize(vD);',
        '  float band = exp(-pow(dot(d, normalize(vec3(0.25, 1.0, 0.35))) * 3.2, 2.0));',      // the galactic plane
        '  float n = fpF(d * 3.0 + 4.0), n2 = fpF(d * 7.0 - 2.0);',
        '  vec3 col = vec3(0.004, 0.005, 0.009);',
        '  col += band * (vec3(0.05, 0.045, 0.06) * n + vec3(0.07, 0.05, 0.035) * pow(n2, 3.0) * 2.0);',
        '  col -= band * vec3(0.04) * smoothstep(0.55, 0.75, fpF(d * 11.0));',            // dark dust lanes
        '  col += vec3(0.06, 0.02, 0.05) * pow(fpF(d * 2.0 + 9.0), 4.0) * 3.0;',          // a faint violet nebula
        '  col += vec3(0.01, 0.04, 0.05) * pow(fpF(d * 2.4 - 5.0), 5.0) * 4.0;',
        '  col = max(col, 0.0);',
        '  col += stars(d, 160.0, 0.86) * (0.6 + band) + stars(d, 420.0, 0.93) * (0.4 + band * 1.5) * 0.7;',
        '  gl_FragColor = vec4(col * uBright, 1.0);',
        '  #include <encodings_fragment>',
        '}'
      ].join('\n')
    });
  };

  /* ---------------------------------------------------------------- planets */
  var TYPES = { garden: 0, desert: 1, ice: 2, lava: 3, giant: 4 };
  function planetMat(b) {
    return new THREE.ShaderMaterial({
      defines: { TYPE: TYPES[b.type] },
      uniforms: { uSun: { value: new V3(1, 0, 0) }, uC1: { value: new V3().fromArray(b.c1) }, uC2: { value: new V3().fromArray(b.c2) }, uC3: { value: new V3().fromArray(b.c3) },
        uAtmo: { value: new V3().fromArray(b.atmo) }, uAK: { value: b.atmoK || 1 }, uT: { value: 0 }, uSeed: { value: b.radius * 0.0137 % 7 }, uClouds: { value: b.clouds || 0 },
        uRingIn: { value: b.rings ? 1.35 : 0 }, uRingOut: { value: 2.3 } },
      vertexShader: 'varying vec3 vL; varying vec3 vN; varying vec3 vW; void main(){ vL = normalize(position); vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: FP.GLSL_NOISE + [
        'uniform vec3 uSun, uC1, uC2, uC3, uAtmo; uniform float uAK, uT, uSeed, uClouds, uRingIn, uRingOut; varying vec3 vL; varying vec3 vN; varying vec3 vW;',
        'float ridge(vec3 p){ return 1.0 - abs(fpN(p) * 2.0 - 1.0); }',
        'void main(){',
        '  vec3 p = vL + uSeed; vec3 n = normalize(vN); vec3 v = normalize(cameraPosition - vW);',
        '  float ndl = dot(n, uSun); float lit = smoothstep(-0.12, 0.5, ndl) * (0.25 + 0.75 * max(ndl, 0.0));',
        '  vec3 col; vec3 emit = vec3(0.0); float spec = 0.0;',
        '#if TYPE == 0',
        '  float h = fpF(p * 2.3) + fpN(p * 9.0) * 0.08;',
        '  float sea = 0.52; float land = smoothstep(sea, sea + 0.012, h);',
        '  vec3 ocean = mix(uC1 * 0.45, uC1, smoothstep(0.35, sea, h));',
        '  vec3 ground = mix(uC2, uC3, smoothstep(0.6, 0.78, h)); ground = mix(ground, uC2 * 0.6, smoothstep(0.5, 0.8, fpN(p * 14.0)) * 0.4);',
        '  col = mix(ocean, ground, land);',
        '  float pole = smoothstep(0.78, 0.86, abs(vL.y) + fpN(p * 6.0) * 0.08); col = mix(col, vec3(0.9, 0.93, 0.96), pole);',
        '  spec = (1.0 - land) * (1.0 - pole) * pow(max(dot(reflect(-uSun, n), v), 0.0), 220.0) * 0.9;',
        '  float cl = smoothstep(0.48, 0.72, fpF(vL * 3.2 + vec3(uT * 0.004, 0.0, uT * 0.002)) + fpN(vL * 14.0) * 0.12) * uClouds;',
        '  col = mix(col, vec3(1.0), cl); spec *= 1.0 - cl;',
        '  emit += vec3(1.0, 0.7, 0.35) * smoothstep(0.995, 1.0, fpH(floor(vL * 160.0))) * land * (1.0 - pole) * smoothstep(0.1, -0.15, ndl) * 1.5;',
        '#elif TYPE == 1',
        '  float h = fpF(p * 2.6); float r = pow(ridge(p * 5.0), 5.0);',
        '  col = mix(uC1, uC2, smoothstep(0.3, 0.7, h)); col = mix(col, uC3, smoothstep(0.62, 0.8, fpF(p * 6.0 + 2.0)) * 0.7);',
        '  col *= 1.0 - r * 0.45; col = mix(col, uC1 * 0.5, smoothstep(0.7, 0.9, ridge(p * 2.0)) * 0.5);',
        '  float pole = smoothstep(0.9, 0.95, abs(vL.y)); col = mix(col, vec3(0.85, 0.8, 0.75), pole * 0.7);',
        '#elif TYPE == 2',
        '  float h = fpF(p * 2.4); float r = pow(ridge(p * 4.0 + fpN(p * 9.0) * 0.4), 14.0);',
        '  col = mix(uC1, uC2, smoothstep(0.3, 0.7, h)); col = mix(col, uC3, r * 0.8);',
        '  spec = pow(max(dot(reflect(-uSun, n), v), 0.0), 30.0) * 0.5;',
        '#elif TYPE == 3',
        '  float h = fpF(p * 3.0); float r = pow(ridge(p * 3.5 + fpN(p * 8.0) * 0.5), 9.0);',
        '  col = mix(uC1, uC2, smoothstep(0.35, 0.75, h)) * (1.0 - r * 0.6);',
        '  emit = uC3 * (r * 1.6 + smoothstep(0.66, 0.8, fpF(p * 5.0 + 3.0)) * 0.8) * (0.7 + 0.3 * sin(uT * 0.8 + h * 20.0));',
        '#else',
        '  float lat = vL.y + (fpF(vL * vec3(2.0, 7.0, 2.0) + vec3(uT * 0.003, 0.0, 0.0)) - 0.5) * 0.16;',
        '  float bands = sin(lat * 22.0) * 0.5 + 0.5; float b2 = sin(lat * 9.0 + 1.3) * 0.5 + 0.5;',
        '  col = mix(uC1, uC2, bands); col = mix(col, uC3, smoothstep(0.6, 1.0, b2) * 0.55);',
        '  vec3 sp = vec3(0.6, -0.28, 0.75); float storm = smoothstep(0.17, 0.0, length((vL - normalize(sp)) * vec3(1.0, 2.2, 1.0)));',
        '  col = mix(col, vec3(0.75, 0.4, 0.28), storm * (0.6 + 0.4 * fpN(vL * 30.0)));',
        '  if (uRingIn > 0.0) {',          // the ring casts a shadow band
        '    vec3 ro = vL; vec3 rd = uSun; if (abs(rd.y) > 0.001) { float t = -ro.y / rd.y; if (t > 0.0) { float rr = length((ro + rd * t).xz); if (rr > uRingIn && rr < uRingOut) lit *= 0.35 + 0.65 * smoothstep(0.0, 0.5, fpN(vec3(rr * 30.0))); } }',
        '  }',
        '#endif',
        '  float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);',
        '  vec3 atm = uAtmo * uAK;',
        '  vec3 o = col * lit + col * 0.012 + spec * vec3(1.0, 0.95, 0.85) * max(ndl, 0.0) + emit;',
        '  o = mix(o, atm * (lit + 0.05), fres * 0.7 * smoothstep(-0.25, 0.3, ndl));',
        '  gl_FragColor = vec4(o * 1.4, 1.0);',
        '}'
      ].join('\n')
    });
  }
  function atmoMat(b) {
    return new THREE.ShaderMaterial({
      uniforms: { uSun: { value: new V3(1, 0, 0) }, uAtmo: { value: new V3().fromArray(b.atmo) }, uAK: { value: b.atmoK || 1 } },
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'uniform vec3 uSun, uAtmo; uniform float uAK; varying vec3 vN; varying vec3 vW; void main(){ vec3 v = normalize(cameraPosition - vW); vec3 n = normalize(vN); float f = pow(max(0.0, 1.0 - abs(dot(n, v)) ), 1.0); float rim = smoothstep(0.0, 1.0, f) * pow(max(0.0, dot(-n, v) + 0.55), 2.5); float l = smoothstep(-0.35, 0.4, dot(n, uSun)); gl_FragColor = vec4(uAtmo * uAK * rim * l * 1.6, 1.0); }'
    });
  }
  function ringMat(b) {
    return new THREE.ShaderMaterial({
      uniforms: { uSun: { value: new V3(1, 0, 0) }, uIn: { value: 1.35 }, uOut: { value: 2.3 } }, side: THREE.DoubleSide, transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vP; varying vec3 vW; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: FP.GLSL_NOISE + 'uniform vec3 uSun; uniform float uIn, uOut; varying vec3 vP; varying vec3 vW; void main(){ float r = length(vP.xy); float t = (r - uIn) / (uOut - uIn); if (t < 0.0 || t > 1.0) discard;' +
        ' float d = fpN(vec3(r * 40.0, 0.0, 0.0)) * 0.6 + fpN(vec3(r * 160.0, 1.0, 0.0)) * 0.4; float gap = smoothstep(0.02, 0.0, abs(t - 0.62)) + smoothstep(0.01, 0.0, abs(t - 0.31)) * 0.7;' +
        ' float a = d * smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.9, t) * (1.0 - gap) * 0.85;' +
        ' vec3 col = mix(vec3(0.75, 0.62, 0.5), vec3(0.55, 0.5, 0.6), fpN(vec3(r * 9.0, 2.0, 0.0)));' +
        ' vec3 ro = vec3(vP.x, 0.0, vP.y); vec3 sd = uSun; float bb = dot(ro, sd); float cc = dot(ro, ro) - 1.0; float sh = (bb < 0.0 && bb * bb - cc > 0.0) ? 0.08 : 1.0;' +
        ' gl_FragColor = vec4(col * (0.25 + sh * 1.1), a); }'
    });
  }

  /* ---------------------------------------------------------------- stations */
  function buildHub() {
    var g = new THREE.Group(), it = [], X = K.xf;
    var white = 0xc9ccd0, grey = 0x6a7078, dark = 0x2a2e34, orange = 0xd8662a;
    // spindle
    it.push({ geo: FP.lathe([[1, 140], [10, 136], [18, 124], [22, 110], [22, 96], [30, 90], [30, 60], [26, 54], [42, 48], [42, 22], [30, 16], [30, -30], [50, -38], [50, -64], [36, -72], [28, -110], [14, -128], [4, -138]], 40), color: white });
    for (var w = 0; w < 6; w++) it.push({ geo: FP.lathe([[30.4, 58 - w * 14], [30.4, 56 - w * 14]], 40), color: 0xffd9a0, emissive: 1.6 });
    it.push({ geo: FP.lathe([[42.4, 40], [42.4, 37]], 40), color: 0x9fe6ff, emissive: 1.6 }); it.push({ geo: FP.lathe([[50.4, -48], [50.4, -51]], 40), color: 0xffd9a0, emissive: 1.4 });
    // docking collar on top
    it.push({ geo: new THREE.TorusGeometry(16, 2.2, 10, 40).rotateX(PI / 2).translate(0, 132, 0), color: orange });
    for (var a = 0; a < 8; a++) { var aa = a / 8 * PI * 2; it.push({ geo: FP.rbox(3, 6, 3, 0.8).translate(Math.cos(aa) * 19, 128, Math.sin(aa) * 19), color: grey }); }
    // habitat ring of modules (radius 175)
    var R = 175, N = 28;
    for (var i = 0; i < N; i++) {
      var an = i / N * PI * 2, seg = FP.rbox(38, 18, 24, 5, 5), m = new THREE.Matrix4().compose(new V3(Math.cos(an) * R, 30, Math.sin(an) * R), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -an + PI / 2, 0)), new V3(1, 1, 1));
      it.push({ geo: seg.applyMatrix4(m), color: i % 7 === 0 ? 0x9aa3ad : white });
      var win = FP.rbox(30, 2.2, 0.6, 0.3).translate(0, 2, 12.1).applyMatrix4(new THREE.Matrix4().makeRotationY(PI)); win.applyMatrix4(m); it.push({ geo: win, color: 0xffe2b0, emissive: 1.4 });
      var win2 = FP.rbox(30, 2.2, 0.6, 0.3).translate(0, -3, 12.1).applyMatrix4(new THREE.Matrix4().makeRotationY(PI)); win2.applyMatrix4(m); it.push({ geo: win2, color: 0xffe2b0, emissive: i % 3 ? 1.2 : 0.2 });
      var top = FP.rbox(26, 3, 14, 1.2).translate(0, 10, 0).applyMatrix4(m); it.push({ geo: top, color: grey });
    }
    it.push({ geo: new THREE.TorusGeometry(R, 4.5, 10, 120).rotateX(PI / 2).translate(0, 30, 0), color: grey });
    // spokes (tubes + truss)
    for (var s = 0; s < 4; s++) {
      var sa = s / 4 * PI * 2 + PI / 4, dir = new V3(Math.cos(sa), 0, Math.sin(sa));
      it.push({ geo: FP.strut(new V3(0, 32, 0).addScaledVector(dir, 38), new V3(0, 30, 0).addScaledVector(dir, R - 12), 4.2, 14), color: white });
      for (var k = 1; k < 5; k++) it.push({ geo: FP.strut(new V3(0, 30, 0).addScaledVector(dir, 38 + k * 26), new V3(0, 30, 0).addScaledVector(dir, 38 + k * 26 + 2.5), 5.4, 14), color: orange });
    }
    // solar wings
    [1, -1].forEach(function (sd) {
      it.push({ geo: FP.strut(new V3(sd * 50, -50, 0), new V3(sd * 300, -50, 0), 2.5, 8), color: grey });
      for (var p = 0; p < 5; p++) it.push({ geo: FP.strut(new V3(sd * (90 + p * 44), -50, -2), new V3(sd * (90 + p * 44), -50, 2), 3.4, 8), color: dark });
    });
    // comm dishes
    [[60, -60, 30, 1], [-50, 100, -10, -1]].forEach(function (d) {
      var dish = FP.lathe([[0.5, 0], [6, 1.2], [11, 4.2], [11.4, 4.6], [0.5, 0.6]], 32); dish.rotateZ(d[3] * PI / 3); dish.translate(d[0], d[1], d[2]); it.push({ geo: dish, color: white });
    });
    var hull = FP.mesh(it, FP.hullMat({ panel: 0.18, rough: 0.45, metal: 0.35, grime: 0.4 }));
    g.add(hull);
    // solar panels (separate material)
    var sm = FP.solarMat(), pg = [];
    [1, -1].forEach(function (sd) { for (var p = 0; p < 5; p++) { var pl = new THREE.PlaneGeometry(40, 70); pl.rotateX(-PI / 2); pl.rotateX(0.35); pl.translate(sd * (90 + p * 44), -50, 0); pg.push(pl); } });
    pg.forEach(function (pl) { var mm = new THREE.Mesh(pl, sm); mm.castShadow = true; g.add(mm); });
    // ring spin: separate the ring? the whole station turns slowly instead (cheaper, same feel)
    g.userData.spin = 0.02;
    g.userData.dock = new V3(0, 175, 0);           // approach point above the docking collar
    g.userData.beacons = [new V3(0, 142, 0), new V3(300, -50, 0), new V3(-300, -50, 0), new V3(0, -140, 0)];
    return g;
  }
  function buildDepot() {
    var g = new THREE.Group(), it = [];
    var rockG = FP.rock(7, { detail: 4, sx: 1, sy: 0.8, sz: 1.1, strata: true }); rockG.scale(90, 90, 90);
    var rock = new THREE.Mesh(rockG, FP.relief(new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.95, metalness: 0.1 }), 'rock', 0.08)); rock.castShadow = rock.receiveShadow = true; g.add(rock);
    var white = 0xbfc2c4, grey = 0x5b6068, orange = 0xd8662a, yellow = 0xe0b23a;
    // refinery towers and tanks pinned to the rock
    [[40, 60, 30], [-30, 66, 40], [10, 70, -40]].forEach(function (t, i) {
      it.push({ geo: FP.lathe([[9, 0], [9, 40], [7, 44], [7, 60], [3, 64], [3, 70]], 24).translate(t[0], t[1] - 10, t[2]), color: i === 1 ? yellow : white });
      it.push({ geo: FP.lathe([[9.3, 18], [9.3, 16]], 24).translate(t[0], t[1] - 10, t[2]), color: 0xffcf80, emissive: 1.5 });
    });
    for (var k = 0; k < 4; k++) { var sp = new THREE.SphereGeometry(10, 24, 16).translate(-60 + k * 22, 40, -50 + k * 6); it.push({ geo: sp, color: k % 2 ? white : orange }); }
    // gantry and dock arm
    FP.truss(140, 6, 0.9, 12).forEach(function (tg) { it.push({ geo: tg.rotateZ(-PI / 2).translate(80, 10, 0), color: grey }); });
    it.push({ geo: FP.rbox(26, 10, 26, 3).translate(222, 10, 0), color: white });
    it.push({ geo: new THREE.TorusGeometry(10, 1.5, 8, 30).rotateY(PI / 2).translate(236, 10, 0), color: orange });
    for (var m = 0; m < 6; m++) { it.push({ geo: FP.rbox(30, 12, 14, 3).translate(-20 + m * 14, 85 + (m % 2) * 10, 10 - m * 6), color: white }); it.push({ geo: FP.rbox(24, 1.6, 0.6, 0.3).translate(-20 + m * 14, 87 + (m % 2) * 10, 17.2 - m * 6), color: 0xffe2b0, emissive: 1.3 }); }
    var hull = FP.mesh(it, FP.hullMat({ panel: 0.3, rough: 0.5, metal: 0.35, grime: 0.6 })); g.add(hull);
    g.userData.spin = 0.008; g.userData.dock = new V3(262, 10, 0);
    g.userData.beacons = [new V3(236, 22, 0), new V3(40, 125, 30), new V3(-30, 125, 40)];
    return g;
  }
  /* the Lantern: an ark of the Quiet, built of dark glass-stone, half its vanes torn away */
  function buildLantern() {
    var g = new THREE.Group(), it = [], glyph = [];
    var stone = 0x24212b, stone2 = 0x34303d;
    var core = FP.lathe([[1, 150], [10, 140], [18, 110], [30, 60], [34, 20], [34, -20], [30, -60], [18, -110], [10, -140], [1, -150]], 48);
    it.push({ geo: core, color: stone2 });
    for (var b = 0; b < 7; b++) glyph.push(FP.lathe([[18 + Math.sin(b / 6 * PI) * 16.6, -90 + b * 30], [18 + Math.sin(b / 6 * PI) * 16.6, -88 + b * 30]], 48));
    var R = 210, N = 18, broken = { 4: 1, 5: 1, 11: 1 };
    for (var i = 0; i < N; i++) {
      if (broken[i]) continue;
      var a = i / N * PI * 2;
      var vane = FP.loft([{ z: -30, w: 3, h: 8, p: 2 }, { z: -10, w: 6, h: 22, p: 2.5 }, { z: 10, w: 6, h: 22, p: 2.5 }, { z: 30, w: 3, h: 8, p: 2 }], 16);
      var m = new THREE.Matrix4().compose(new V3(Math.cos(a) * R, 0, Math.sin(a) * R), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, 0)), new V3(1, 1, 1));
      it.push({ geo: vane.applyMatrix4(m), color: stone });
      var vg = new THREE.BoxGeometry(1, 18, 30).translate(-6.3, 0, 0).applyMatrix4(m); glyph.push(vg);
      if (i % 3 === 0) it.push({ geo: FP.strut(new V3(Math.cos(a) * 34, (i % 2 ? 1 : -1) * 20, Math.sin(a) * 34), new V3(Math.cos(a) * (R - 8), 0, Math.sin(a) * (R - 8)), 2.6, 8), color: stone2 });
    }
    // torn vane fragments drifting nearby
    var frags = new THREE.Group();
    [[4, 30, 10], [5, -40, -20], [11, 20, 40]].forEach(function (f, k) {
      var a = f[0] / N * PI * 2, vg = FP.loft([{ z: -14, w: 3, h: 6 }, { z: 0, w: 6, h: 20, p: 2.5 }, { z: 12, w: 2, h: 4 }], 12);
      var mm = new THREE.Mesh(vg, FP.hullMat({ panel: 0.25, rough: 0.3, metal: 0.7 }));
      mm.geometry = K.merge([{ geo: vg, color: stone }]);
      mm.position.set(Math.cos(a) * (R + 60 + k * 30), f[1], Math.sin(a) * (R + 60 + k * 30)); mm.rotation.set(k, k * 2, k * 0.5); frags.add(mm);
    });
    g.add(frags);
    var hull = FP.mesh(it, FP.hullMat({ panel: 0.05, rough: 0.28, metal: 0.75, seam: 0.2 })); g.add(hull);
    // glyph light: dim until the Lantern wakes
    var gm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.72, 0.3).multiplyScalar(0.25), toneMapped: false });
    var gl = new THREE.Mesh(K.merge(glyph.map(function (x) { return { geo: x }; })), gm); g.add(gl);
    var heart = new THREE.Mesh(new THREE.SphereGeometry(16, 32, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.6, 0.25).multiplyScalar(0.3), toneMapped: false }));
    heart.scale.set(1, 2.2, 1); g.add(heart);
    g.userData.glyphMat = gm; g.userData.heart = heart; g.userData.frags = frags;
    g.userData.spin = 0.004; g.userData.dock = new V3(0, 0, 70);
    g.userData.beacons = [];
    return g;
  }
  /* a broken freighter, the Tamsin Hale */
  function buildWreck() {
    var g = new THREE.Group(), it = [];
    var fore = FP.loft([{ z: 40, w: 1, h: 1 }, { z: 34, w: 9, h: 7, p: 3 }, { z: 10, w: 12, h: 10, p: 4 }, { z: -4, w: 12, h: 10, p: 4 }], 24);
    it.push({ geo: fore, color: 0x7a6a55 });
    var aft = FP.loft([{ z: -16, w: 12, h: 10, p: 4 }, { z: -40, w: 12, h: 10, p: 4 }, { z: -48, w: 8, h: 7, p: 3 }], 24);
    aft.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.3, 0.2, 0.6))); aft.translate(8, -10, -14); it.push({ geo: aft, color: 0x6a5c4a });
    for (var c = 0; c < 9; c++) { var bx = FP.rbox(5, 5, 12, 0.6).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(c, c * 1.7, c * 0.4))); bx.translate(Math.sin(c * 2.1) * 40, Math.cos(c * 1.3) * 25, Math.sin(c * 0.7) * 50); it.push({ geo: bx, color: [0xd8662a, 0x2b6f8a, 0x9aa0a6][c % 3] }); }
    var hull = FP.mesh(it, FP.hullMat({ panel: 0.5, rough: 0.7, metal: 0.4, grime: 0.9 })); g.add(hull);
    var spark = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), FP.glow(0xffb060, 6)); spark.position.set(4, -2, -8); g.add(spark); g.userData.spark = spark;
    g.userData.spin = 0.01; return g;
  }
  function buildBuoy() {
    var g = new THREE.Group(), it = [];
    FP.truss(30, 3, 0.35, 8).forEach(function (t) { it.push({ geo: t.translate(0, -15, 0), color: 0x9aa0a6 }); });
    it.push({ geo: FP.lathe([[0.3, 0], [5, 1], [9, 3.4], [9.3, 3.8], [0.3, 0.5]], 28).translate(0, 15, 0), color: 0xe6e6e6 });
    it.push({ geo: FP.rbox(6, 6, 6, 1.2).translate(0, -16, 0), color: 0xd8662a });
    var hull = FP.mesh(it, FP.hullMat({ panel: 1, rough: 0.5 })); g.add(hull);
    var l = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), FP.glow(0xff4040, 8)); l.position.y = 20; g.add(l); g.userData.blink = l;
    g.userData.spin = 0.05; return g;
  }
  function buildComet() {
    var g = new THREE.Group();
    var rg = FP.rock(3, { detail: 4, sx: 1.3, sy: 0.9, sz: 1 }); rg.scale(160, 160, 160);
    var nucleus = new THREE.Mesh(rg, FP.relief(new THREE.MeshStandardMaterial({ color: 0x8a96a0, roughness: 0.8 }), 'ice', 0.12)); nucleus.castShadow = true; g.add(nucleus);
    var tailMat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: FP.GLSL_NOISE + 'uniform float uT; varying vec2 vUv; void main(){ float x = abs(vUv.x - 0.5) * 2.0; float l = vUv.y; float n = fpF(vec3(vUv.x * 6.0, l * 4.0 - uT * 0.3, 0.0)); float a = pow(1.0 - x, 2.0) * pow(l, 1.5) * (0.5 + n); gl_FragColor = vec4(vec3(0.45, 0.75, 1.0) * a * 0.9, 1.0); }' });
    var tg = new THREE.CylinderGeometry(260, 30, 6000, 24, 1, true); tg.translate(0, 3000, 0);
    var tail = new THREE.Mesh(tg, tailMat); g.add(tail); g.userData.tail = tail; g.userData.tailMat = tailMat; g.userData.spin = 0.02;
    return g;
  }
  FP.buildHub = buildHub;

  /* ---------------------------------------------------------------- the space scene */
  FP.Space = function (scene) {
    var S = { root: new THREE.Group(), nodes: [], rocks: [], drones: [], ship: new V3(), sunDir: new V3(1, 0, 0) };
    scene.add(S.root);
    // sky
    var sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), FP.spaceSkyMat()); sky.scale.setScalar(30000); sky.frustumCulled = false; sky.renderOrder = -100;
    scene.add(sky); S.sky = sky;
    function node(b, obj, scaleWith) { var n = new THREE.Group(); n.add(obj); S.root.add(n); var e = { b: b, n: n, obj: obj, r: b.radius || 100 }; S.nodes.push(e); return e; }
    // the star: granulated surface, a soft corona and a far glow card
    var starMat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, vertexShader: 'varying vec3 vL; varying vec3 vN; varying vec3 vW; void main(){ vL = normalize(position); vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: FP.GLSL_NOISE + 'uniform float uT; varying vec3 vL; varying vec3 vN; varying vec3 vW; void main(){ float g = fpF(vL * 9.0 + vec3(uT * 0.02)); float g2 = fpN(vL * 40.0 - uT * 0.05); vec3 v = normalize(cameraPosition - vW); float limb = pow(max(dot(normalize(vN), v), 0.0), 0.45); vec3 c = mix(vec3(4.0, 1.9, 0.7), vec3(7.0, 5.6, 3.6), g * 0.7 + g2 * 0.3); gl_FragColor = vec4(c * (0.55 + 0.45 * limb), 1.0); }' });
    var star = new THREE.Mesh(new THREE.SphereGeometry(FP.STAR.radius, 64, 32), starMat);
    var corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTex(), color: new THREE.Color(3.2, 2.0, 1.1), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
    corona.scale.setScalar(FP.STAR.radius * 7); star.add(corona);
    S.star = node({ id: 'auric', name: 'AURIC', p: new V3(0, 0, 0), radius: FP.STAR.radius, kind: 'star' }, star); S.starMat = starMat;
    // planets, stations, belt
    FP.BODIES.forEach(function (b) {
      if (b.kind === 'planet') {
        var gp = new THREE.Group(), seg = b.radius > 5000 ? 128 : 112;
        var pm = planetMat(b), pl = new THREE.Mesh(new THREE.SphereGeometry(b.radius, seg, seg / 2), pm); gp.add(pl);
        var am = atmoMat(b), at = new THREE.Mesh(new THREE.SphereGeometry(b.radius * (b.type === 'giant' ? 1.035 : 1.07), 96, 48), am); gp.add(at);
        var e = node(b, gp); e.mats = [pm, am]; e.planet = pl;
        if (b.rings) { var rm = ringMat(b), rg = new THREE.Mesh(new THREE.RingGeometry(b.radius * 1.35, b.radius * 2.3, 160, 1), rm); rg.rotation.x = -PI / 2; rg.scale.setScalar(1); gp.add(rg); rg.geometry.scale(1 / b.radius, 1 / b.radius, 1); rg.scale.set(b.radius, b.radius, 1); e.mats.push(rm); }
        gp.rotation.z = (b.id.length % 3 - 1) * 0.25; gp.rotation.x = b.rings ? 0.22 : 0;
        e.tilt = gp; e.spin = 0.004 + (b.radius % 7) * 0.001;
        // a landing beacon over the settlement
        if (b.land) { b.siteDir = new V3().subVectors(FP.ORIGIN, b.p).normalize().add(new V3().fromArray(b.site).multiplyScalar(0.45)).normalize(); }
      } else if (b.kind === 'station') {
        var obj = b.style === 'hub' ? buildHub() : b.style === 'depot' ? buildDepot() : buildLantern();
        var e2 = node(b, obj); e2.station = obj; e2.spin = obj.userData.spin;
        obj.rotation.x = b.style === 'hub' ? 0.25 : 0.1;
        // blinking beacons
        e2.blink = (obj.userData.beacons || []).map(function (p) { var l = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), FP.glow(0xff3030, 10)); l.position.copy(p); obj.add(l); return l; });
        b.dockLocal = obj.userData.dock;
      }
    });
    // the Scatter: 700 rocks in 4 shapes; some carry ore veins
    var belt = FP.byId.scatter, bg = new THREE.Group(); var beltNode = node(belt, bg); S.belt = beltNode;
    var shapes = [0, 1, 2, 3].map(function (i) { var gg = FP.rock(i * 5 + 2, { detail: 3, sx: 1 + i * 0.1, sy: 0.75 + (i % 2) * 0.2, sz: 1, strata: i % 2 === 0 }); return gg; });
    var rmat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.15 });
    rmat.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FP.GLSL_NOISE + '\nvarying vec3 vOP;')
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat rn = fpF(vOP * 3.0); diffuseColor.rgb *= 0.65 + 0.6 * rn; float vein = smoothstep(0.62, 0.7, fpF(vOP * 5.0 + 3.0)); vec3 vcol = vColor.r > vColor.b * 1.6 ? vec3(0.9, 0.55, 0.25) : vec3(0.4);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.25, vein * step(vColor.b * 1.6, vColor.r));')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.9, vein * step(vColor.b * 1.6, vColor.r));');
    };
    FP.relief(rmat, 'rock', 0.25);

    var rr = K.rng(77), count = [200, 180, 170, 150], mats = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), c = new THREE.Color();
    shapes.forEach(function (gg, si) {
      var im = new THREE.InstancedMesh(gg, rmat, count[si]); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count[si] * 3), 3);
      im.castShadow = true; im.receiveShadow = true;
      for (var i = 0; i < count[si]; i++) {
        var a = rr() * PI * 2, d = Math.pow(rr(), 0.6) * belt.radius, y = (rr() - 0.5) * 900 * (1 - d / belt.radius * 0.5);
        var s = 6 + Math.pow(rr(), 3) * 140, p = new V3(Math.cos(a) * d, y, Math.sin(a) * d);
        e3.set(rr() * 6, rr() * 6, rr() * 6); q.setFromEuler(e3); mats.compose(p, q, new V3(s, s, s)); im.setMatrixAt(i, mats);
        var ore = s < 70 && rr() < 0.45 ? 3 + Math.floor(rr() * 6) : 0;
        if (ore) c.setRGB(0.62, 0.5, 0.38); else c.setRGB(0.42 + rr() * 0.1, 0.4, 0.38 + rr() * 0.04);
        im.setColorAt(i, c);
        S.rocks.push({ im: im, i: i, p: p, r: s * 0.85, ore: ore, ore0: ore, spin: new V3(rr() - 0.5, rr() - 0.5, rr() - 0.5).multiplyScalar(0.1), q: q.clone(), s: s });
      }
      im.instanceMatrix.needsUpdate = true; bg.add(im);
    });
    // dust in the belt (a soft shell of points)
    var dp = [], dc = 2500; for (var di = 0; di < dc; di++) { var aa = rr() * PI * 2, dd = rr() * belt.radius * 1.1; dp.push(Math.cos(aa) * dd, (rr() - 0.5) * 900, Math.sin(aa) * dd); }
    var dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3));
    bg.add(new THREE.Points(dg, new THREE.PointsMaterial({ color: 0x8a8070, size: 3, sizeAttenuation: true, transparent: true, opacity: 0.5, depthWrite: false })));
    // points of interest
    S.pois = [
      { id: 'tamsin', name: 'Wreck of the Tamsin Hale', p: new V3(96000, -900, 31000), obj: buildWreck(), scan: 'A bulk freighter that lost a fight with a rock in the Scatter. Her logs mention "the light behind Maelis".' },
      { id: 'buoy', name: 'Survey buoy K-11', p: new V3(-60000, 9000, -60000), obj: buildBuoy(), scan: 'A first-wave survey buoy, still pinging on the old band. Its last reading points at the Lantern.' },
      { id: 'comet', name: 'Comet Ilse', p: new V3(-30000, 14000, -95000), obj: buildComet(), scan: 'A dirty snowball on a long orbit. The tail is ionised gas pushed away by Auric\'s wind.' }
    ];
    S.pois.forEach(function (pi) { var e = node({ id: pi.id, name: pi.name, p: pi.p, radius: 160, kind: 'poi' }, pi.obj); e.spin = pi.obj.userData.spin; pi.node = e; });
    // star light direction helper
    S.update = function (shipPos, camera, dt, t) {
      S.ship.copy(shipPos);
      var tmp = new V3();
      S.nodes.forEach(function (e) {
        tmp.subVectors(e.b.p, shipPos); var d = tmp.length(), k = 1;
        if (d > NEAR) { var d2 = NEAR + (d - NEAR) * SQUASH; k = d2 / d; }
        e.n.position.copy(tmp).multiplyScalar(k); e.n.scale.setScalar(k); e.k = k; e.d = d;
        e.n.visible = !(e.b.kind === 'belt' && d > 60000) && !(e.b.kind === 'poi' && d > 80000) && !(e.b.kind === 'station' && d > 120000);
        if (e.spin && e.tilt) e.tilt.children[0].rotation.y += e.spin * dt * 0.2;
        else if (e.spin && e.obj) e.obj.rotation.y += e.spin * dt;
        if (e.blink) e.blink.forEach(function (l, i) { l.visible = Math.sin(t * 3 + i) > 0.6; });
      });
      // star direction (from ship)
      S.sunDir.copy(S.star.b.p).sub(shipPos).normalize();
      S.nodes.forEach(function (e) {
        if (!e.mats) return; var sd = tmp.subVectors(FP.ORIGIN, e.b.p).normalize();
        e.mats.forEach(function (m) { if (m.uniforms.uSun) m.uniforms.uSun.value.copy(sd); if (m.uniforms.uT) m.uniforms.uT.value = t; });
      });
      starMat.uniforms.uT.value = t;
      S.pois.forEach(function (pi) { var u = pi.obj.userData; if (u.blink) u.blink.visible = Math.sin(t * 4) > 0.5; if (u.spark) u.spark.visible = Math.random() > 0.7; if (u.tail) { u.tailMat.uniforms.uT.value = t; u.tail.quaternion.setFromUnitVectors(new V3(0, 1, 0), tmp.subVectors(pi.p, FP.ORIGIN).normalize()); } });
      sky.position.copy(camera.position); sky.material.uniforms.uT.value = t;
    };
    /* ray vs the asteroid field (mining / gunnery). returns {rock, dist} */
    S.rayRock = function (o, dir, maxD) {
      var best = null, bd = maxD, lp = new V3(), oc = new V3();
      if (!S.belt.n.visible) return null;
      S.rocks.forEach(function (r) {
        lp.copy(belt.p).add(r.p); oc.subVectors(lp, o); var t = oc.dot(dir); if (t < 0 || t > bd + r.r) return;
        var d2 = oc.lengthSq() - t * t; if (d2 > r.r * r.r) return; var th = t - Math.sqrt(r.r * r.r - d2); if (th < bd) { bd = th; best = r; }
      });
      return best ? { rock: best, dist: bd } : null;
    };
    S.rockWorld = function (r, out) { return (out || new V3()).copy(belt.p).add(r.p); };
    S.deplete = function (r) { var c2 = new THREE.Color(); c2.setRGB(0.36, 0.34, 0.33); r.im.setColorAt(r.i, c2); r.im.instanceColor.needsUpdate = true; };
    S.restore = function (r) { if (!r.ore0) return; r.ore = r.ore0; var c2 = new THREE.Color(0.62, 0.5, 0.38); r.im.setColorAt(r.i, c2); r.im.instanceColor.needsUpdate = true; };
    S.show = function (on) { S.root.visible = on; sky.visible = on; };
    S.nodeOf = function (id) { return S.nodes.find(function (e) { return e.b.id === id; }); };
    return S;
  };
  FP.ORIGIN = new V3(0, 0, 0);
})();
