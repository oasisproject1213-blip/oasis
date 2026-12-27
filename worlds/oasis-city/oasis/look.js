/* =====================================================================================
   OASIS CITY · look: dresses the finished NEON DRIVE city in the new materials, puts up a real sky and drives the light.
   Loaded after every add-on. game.js is never edited; if a piece fails, that piece keeps its old look and the game runs on.
   ===================================================================================== */
(function () {
  'use strict';
  var C = window.OC, U = C.U, log = C.log = []; C.ticks = [];
  function part(name, fn) { try { return fn(); } catch (e) { log.push(name + ': ' + e.message); console.error('[oasis-city] ' + name, e); } }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function avg(img) { try { var c = document.createElement('canvas'); c.width = c.height = 8; var x = c.getContext('2d'); x.drawImage(img, 0, 0, 8, 8); var d = x.getImageData(0, 0, 8, 8).data, s = [0, 0, 0]; for (var i = 0; i < 256; i += 4) for (var k = 0; k < 3; k++) s[k] += d[i + k] / 64 / 255; return s.map(function (v) { return Math.pow(v, 2.2); }); } catch (e) { return [0.2, 0.2, 0.2]; } }

  /* ---------- materials ---------- */
  part('materials', function () {
    var swap = new Map(), hide = new Set(), k;
    BM.forEach(function (m, i) { var L = C.LOOKS[i / 6 | 0]; swap.set(m, C.facade(L.s, L.p[i % 6], 0)); });
    CYM.forEach(function (m, i) { var L = C.LOOKS[[4, 1, 3][i / 4 | 0]]; swap.set(m, C.facade(L.s, L.p[i % 4], 1)); });
    var tapM = CYM.map(function (m, i) { var L = C.LOOKS[[4, 1, 3][i / 4 | 0]]; return C.facade(L.s, L.p[i % 4], 2); });
    swap.set(RM, C.asphalt()); var pv = C.pavement(); gnd.position.y -= 0.02; swap.set(gnd.material, pv);
    var shop = C.shopM = C.shopfront(), zeb = C.zebra(), jun = C.junction();
    sc.traverse(function (o) {
      var m = o.material; if (!m || Array.isArray(m)) return;
      if (m.map === PT || m.map === LP) { hide.add(o); return; }                                  // painted light pools: the lamps now really light the ground
      if (o.geometry === TPG && CYM.indexOf(m) >= 0) { o.material = tapM[CYM.indexOf(m)]; return; }
      if (m.map === SHT) { o.material = shop; return; }
      if (m.isMeshBasicMaterial && m.color.getHex() === 0xdfe9ff && o.isInstancedMesh) { o.material = zeb; o.receiveShadow = true; return; }
      if (m.isMeshStandardMaterial && o.isInstancedMesh && m.color.getHex() === 0x11111a && o.geometry.type === 'PlaneGeometry') { o.material = jun; return; }
      if (!swap.has(m) && o.isInstancedMesh && o.geometry.type === 'BoxGeometry' && m.isMeshStandardMaterial && m.map && m.emissiveMap && m.map.image && m.map.image.height >= 256 && m !== window.SKM_) {
        var a = avg(m.map.image), l = a[0] * .3 + a[1] * .59 + a[2] * .11, glassy = m.metalness > 0.45; swap.set(m, C.facade(glassy ? [2, 3, 11] : l > 0.18 ? [5, 5, 5] : [6, 10, 10], a.map(function (v) { return clamp(v * 1.3 + 0.05, 0.05, 0.6); }), 0)); }
      var n = swap.get(m); if (n) o.material = n;
    });
    CONE.visible = false; if (CONE.parent) CONE.parent.remove(CONE);
    // painted-on glow: neon kerb lines and lane dashes become quiet markings, paper lanterns lose their searchlight look
    sc.traverse(function (o) { var m = o.material; if (!m || !m.isMeshBasicMaterial) return; if (m.color.getHex() === 0xff4fd8 && m.transparent) m.opacity = 0.16; if (m.transparent && o.isInstancedMesh && o.geometry.type === 'BoxGeometry' && m.opacity > 0.9) m.color.setRGB(0.5, 0.5, 0.5); });
    hide.forEach(function (o) { o.visible = false; if (o.parent) o.parent.remove(o); }); TILES.forEach(function (t, i) { if (hide.has(t.m)) TILES[i] = null; }); for (k = TILES.length; k--;) if (!TILES[k]) TILES.splice(k, 1);
    sc.children.forEach(function (o) { var q = o.geometry && o.geometry.parameters; if (o.isMesh && !o.isInstancedMesh && o.geometry.type === 'PlaneGeometry' && q.width === 3136 && q.height === 64 && o.material.isMeshStandardMaterial) { o.material = C.promenade(); o.receiveShadow = true; } });
    C.swapped = swap.size;
  });

  /* ---------- the garage beside the start: a real building with lit windows instead of a dark painted box ---------- */
  part('garage', function () {
    var g = null, wall = null; sc.children.forEach(function (o) { var c = o.children[0], q = c && c.geometry && c.geometry.parameters; if (o.isGroup && q && q.width === 57 && q.depth === 57 && q.height === 12) { g = o; wall = c; } }); if (!g) return;
    var sg = null; sc.traverse(function (o) { if (!sg && o.isInstancedMesh && o.material === C.shopM) sg = o.geometry; }); if (!sg) return; if (!sg.boundingBox) sg.computeBoundingBox();
    var M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), I = new THREE.InstancedMesh(BG, C.facade([5, 5, 10], [0.30, 0.31, 0.33], 0), 1), X = g.position.x, Z = g.position.z, L = [], cy = (sg.boundingBox.min.y + sg.boundingBox.max.y) / 2;
    M.makeScale(57, 12, 57); M.setPosition(X, 6, Z); I.setMatrixAt(0, M); I.castShadow = I.receiveShadow = true; I.frustumCulled = false; sc.add(I); wall.visible = false;
    var dark = new THREE.MeshStandardMaterial({ color: 0x1c1f28, roughness: 0.45, metalness: 0.6 }), cream = new THREE.MeshBasicMaterial({ color: 0xffe2b0 });
    function box(w, h, d, m, x, y, z) { var o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = m === dark; o.receiveShadow = true; g.add(o); }
    for (var f = 0; f < 4; f++) { // west, east, south, north; the west side keeps its roller door
      var side = f < 2, s = f % 2 ? 1 : -1, ry = side ? s * Math.PI / 2 : s > 0 ? 0 : Math.PI, west = f === 0;
      for (var k = 0; k < 10; k++) { var u = (k - 4.5) * 5.6; if (west && Math.abs(u) < 9.5) continue; var x = side ? s * 28.56 : u, z = side ? u : s * 28.56; Q.setFromAxisAngle(UP, ry); L.push([X + x, 2.75, Z + z, Q.clone()]);
        if (k % 2 === 0) C.light(X + x + (side ? s * 1.2 : 0), 3.6, Z + z + (side ? 0 : s * 1.2), { r: 4.6, g: 3.5, b: 2.3 }, 13, { ax: side ? [0, 0, 2.4] : [2.4, 0, 0] });
        var px = u - 2.8; box(side ? 0.36 : 0.5, 4.1, side ? 0.5 : 0.36, dark, side ? s * 28.62 : px, 2.75, side ? px : s * 28.62); }
      (west ? [[-18.6, 19.4], [18.6, 19.4]] : [[0, 57]]).forEach(function (q) { box(side ? 1.5 : q[1], 0.16, side ? q[1] : 1.5, dark, side ? s * 29.2 : q[0], 4.95, side ? q[0] : s * 29.2); box(side ? 0.06 : q[1], 0.07, side ? q[1] : 0.06, cream, side ? s * 29.9 : q[0], 4.84, side ? q[0] : s * 29.9); });
    }
    var bb = sg.boundingBox, W = new THREE.InstancedMesh(sg, C.shopM, L.length), S = new THREE.Vector3(5.0 / (bb.max.x - bb.min.x), 3.7 / (bb.max.y - bb.min.y), 1); L.forEach(function (q, i) { M.compose(new THREE.Vector3(q[0], q[1] - cy * S.y, q[2]), q[3], S); W.setMatrixAt(i, M); }); W.frustumCulled = false; sc.add(W);
  });

  /* ---------- lights: every lamp and shop ---------- */
  part('plaza plan', function () { C.planPlaza(); });
  part('homes plan', function () { C.planHomes(); });
  part('lights', function () {
    var r = C.rng(5);
    lp.forEach(function (q) { var dx = q[3] ? -q[2] : 0, dz = q[3] ? 0 : -q[2], c = r() < 0.72 ? [1, 0.66, 0.36] : [0.86, 0.92, 1], k = 26; C.light(q[0] + dx * 2.1, 6.75, q[1] + dz * 2.1, { r: c[0] * k, g: c[1] * k, b: c[2] * k }, 24, { hood: 0.85 }); });
    SHOPS.forEach(function (s, i) { if (Math.abs(s[0]) > 1500 || Math.abs(s[1]) > 1500) return; var t = r(), c = t < 0.5 ? [1, 0.72, 0.44] : t < 0.72 ? [1, 0.88, 0.72] : t < 0.8 ? [0.6, 0.82, 1] : t < 0.87 ? [1, 0.28, 0.42] : t < 0.94 ? [0.3, 0.9, 1] : [1, 0.55, 0.2], k = 3.4; if (i % 2 && t < 0.72) return; C.light(s[0] + s[2] * 0.5, 2.7, s[1] + s[3] * 0.5, { r: c[0] * k, g: c[1] * k, b: c[2] * k }, 11, { ax: s[2] ? [0, 0, s[5] * 0.4] : [s[5] * 0.4, 0, 0] }); });
    C.planSigns(); if (C.planParks) C.planParks();
    B.forEach(function (b) { if (b.h > 3) C.solids.push({ x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2, h: b.h }); });
    C.bakeLights(); C.bakeHeights();
  });

  /* ---------- sky ---------- */
  // hour, sun intensity, sun colour, zenith, horizon, glow, fog colour, fog density, exposure   (linear colours)
  var KEYS = [
    [0,    0.0, [0.5, 0.6, 1.0],   [0.006, 0.010, 0.026], [0.024, 0.025, 0.042], [0.05, 0.03, 0.04], [0.020, 0.022, 0.036], 0.00115, 1.38],
    [5.0,  0.0, [0.5, 0.6, 1.0],   [0.008, 0.013, 0.034], [0.034, 0.034, 0.054], [0.08, 0.05, 0.05], [0.026, 0.028, 0.044], 0.00115, 1.38],
    [6.1,  1.3, [1.0, 0.48, 0.24], [0.045, 0.085, 0.190], [0.420, 0.250, 0.210], [0.95, 0.42, 0.20], [0.260, 0.200, 0.200], 0.00120, 0.95],
    [7.6,  2.6, [1.0, 0.78, 0.54], [0.080, 0.190, 0.440], [0.480, 0.540, 0.600], [0.90, 0.65, 0.42], [0.360, 0.420, 0.480], 0.00085, 1.00],
    [12.5, 3.1, [1.0, 0.93, 0.83], [0.060, 0.190, 0.500], [0.420, 0.560, 0.700], [0.80, 0.80, 0.80], [0.330, 0.430, 0.540], 0.00065, 1.00],
    [16.6, 2.9, [1.0, 0.84, 0.62], [0.070, 0.180, 0.440], [0.500, 0.540, 0.580], [0.95, 0.70, 0.44], [0.380, 0.400, 0.430], 0.00075, 1.05],
    [18.3, 2.6, [1.0, 0.53, 0.25], [0.060, 0.105, 0.250], [0.560, 0.320, 0.210], [1.15, 0.48, 0.18], [0.380, 0.250, 0.190], 0.00115, 0.90],
    [19.2, 0.3, [1.0, 0.36, 0.20], [0.026, 0.044, 0.130], [0.200, 0.110, 0.130], [0.62, 0.22, 0.14], [0.085, 0.066, 0.092], 0.00115, 1.15],
    [20.2, 0.0, [0.5, 0.6, 1.0],   [0.009, 0.016, 0.050], [0.045, 0.042, 0.072], [0.14, 0.07, 0.07], [0.034, 0.034, 0.055], 0.00115, 1.38],
    [24,   0.0, [0.5, 0.6, 1.0],   [0.006, 0.010, 0.026], [0.024, 0.025, 0.042], [0.05, 0.03, 0.04], [0.020, 0.022, 0.036], 0.00115, 1.38]
  ];
  var SKY = [
    'uniform vec3 uSun, uZenith, uHorizon, uGlow, uMoon, uSunCol; uniform float uTime, uTurb, uClouds, uDisc, uNight, uCity; uniform sampler2D tNoise; varying vec3 vD;',
    'float hh(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
    'float cl(vec2 p){ float a = textureLod(tNoise, p * 0.05, 0.0).r, b = textureLod(tNoise, p * 0.17 + 0.3, 0.0).r, c = textureLod(tNoise, p * 0.6 + 0.7, 0.0).g; return a * 0.62 + b * 0.27 + c * 0.11; }',
    'void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.0), mu = dot(d, uSun);',
    '  float hz = exp(-h * 5.2); vec3 c = mix(uZenith, uHorizon, hz); float side = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), normalize(uSun.xz + 1e-4));',
    '  float low = smoothstep(0.42, 0.02, abs(uSun.y)); c = mix(c, uGlow, low * exp(-h * 7.0) * (0.12 + 0.88 * pow(max(side, 0.0), 2.2)) * smoothstep(-0.22, -0.02, uSun.y));',
    '  float up = smoothstep(-0.09, 0.0, uSun.y); c += uSunCol * (pow(max(mu, 0.0), 10.0) * 0.10 + pow(max(mu, 0.0), 90.0) * 0.45) * up; c += uSunCol * smoothstep(0.99985, 0.99994, mu) * 60.0 * up * uDisc;',
    '  if (uNight > 0.01) { vec3 q = d * 230.0; vec2 g = floor(q.xz + q.y * 2.0); float s = hh(g); c += vec3(0.8, 0.88, 1.0) * step(0.9972, s) * smoothstep(0.12, 0.5, h) * uNight * 0.30; float m = dot(d, uMoon); vec3 mc = vec3(0.85, 0.88, 0.95); c += mc * smoothstep(0.99960, 0.99968, m) * uNight * (0.65 + 0.35 * textureLod(tNoise, d.xy * 9.0, 0.0).r) * 1.6 * uDisc + mc * pow(max(m, 0.0), 300.0) * 0.10 * uNight; }',
    '  if (d.y > 0.004) { vec2 p = d.xz / (d.y + 0.11) * 1.9 + vec2(uTime * 0.006, uTime * 0.002); vec2 wp = p + (textureLod(tNoise, p * 0.03, 0.0).rg - 0.5) * 2.4; float th = mix(0.70, 0.26, uClouds); float dn = cl(wp); float a = smoothstep(th, th + 0.20, dn);',
    '    vec2 ld = normalize(uSun.xz + 1e-4) * 0.55; float dl = cl(wp + ld); float lit = clamp(0.62 + (dn - dl) * 3.6, 0.12, 1.25); float thick = smoothstep(th, th + 0.42, dn);',
    '    vec3 amb = mix(uZenith, uHorizon, 0.55) * 1.05 + uCity * vec3(0.070, 0.036, 0.066) * (0.4 + 0.9 * exp(-h * 3.0)); vec3 cc = amb * mix(1.05, 0.55, thick) + uSunCol * lit * (0.16 + 0.5 * pow(max(mu, 0.0), 6.0) * (1.0 - thick)) * smoothstep(-0.14, 0.05, uSun.y);',
    '    cc = mix(cc, uGlow * lit * 0.95 + amb * 0.3, low * 0.55 * smoothstep(-0.2, 0.0, uSun.y) * (0.3 + 0.7 * side)); c = mix(c, cc, a * smoothstep(0.0, 0.10, d.y) * 0.94); }',
    '  c += uCity * vec3(0.095, 0.040, 0.088) * exp(-h * 5.0); if (d.y < 0.0) c = mix(c, uHorizon * 0.35, smoothstep(0.0, -0.12, d.y)); gl_FragColor = vec4(c, 1.0);\n#include <encodings_fragment>\n',
    '}'].join('\n');
  // what glass and paint reflect at street level: a ring of buildings with lit windows under the sky
  var RING = [
    'uniform float uNight, uSeed; uniform vec3 uHorizon, uSunCol, uSun; varying vec3 vP; float hh(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
    'void main(){ float a = atan(vP.z, vP.x) * 14.0, el = normalize(vP).y; float id = floor(a), top = 0.10 + 0.42 * pow(hh(vec2(id, 3.0)), 1.8); if (el > top) discard; vec2 w = vec2(fract(a) * 7.0, el * 60.0); float on = step(0.52, hh(floor(w) + id * 7.0)); float in_ = step(0.2, fract(w.x)) * step(0.3, fract(w.y));',
    '  float sun = 0.35 + 0.65 * max(dot(normalize(-vP.xz), normalize(uSun.xz + 1e-4)), 0.0); vec3 wall = (uHorizon * 0.30 + uSunCol * 0.10 * sun * smoothstep(0.0, 0.2, uSun.y)) * (0.45 + 0.5 * hh(vec2(id, 9.0))); vec3 c = wall + in_ * on * mix(vec3(1.0, 0.62, 0.32), vec3(0.7, 0.85, 1.0), step(0.75, hh(vec2(id, 5.0)))) * 0.75 * uNight; float sg = hh(vec2(floor(a * 3.0), 11.0)), sy = hh(vec2(floor(a * 3.0), 12.0)) * 0.30 + 0.03; vec3 nc = 0.5 + 0.5 * cos(6.283 * (vec3(0.0, 0.36, 0.68) + hh(vec2(floor(a * 3.0), 13.0)))); nc *= nc; c += uNight * nc * 3.6 * step(0.52, sg) * step(sy, el) * step(el, sy + 0.09) * step(0.25, fract(a * 3.0)); c += uNight * vec3(0.8, 0.35, 0.65) * exp(-max(el, 0.0) * 22.0) * 0.22; if (el < 0.0) c = mix(vec3(0.03), uHorizon * 0.12, 0.5) + uNight * vec3(0.05, 0.035, 0.028); gl_FragColor = vec4(c, 1.0);\n#include <encodings_fragment>\n',
    '}'].join('\n');


  var sky, SU, es, ring, pm, envRT, sunDir = new THREE.Vector3(), moonDir = new THREE.Vector3(0.42, 0.62, -0.66).normalize(), W = C.weather = { cloud: 0.5, rain: 0, wet: 0.5, dim: 1, fog: 1 }, bakedKey = '', col = new THREE.Color(), hour = C.hour = 19.7;
  part('sky', function () {
    [STARS, DISC, SUNSP].forEach(function (o) { o.visible = false; if (o.parent) o.parent.remove(o); });
    // the old painted skyline: keep its towers, give them real facades; drop its sky dome and floating ads
    sc.children.slice().forEach(function (g) {
      if (g.isMesh && g.material !== HBW && g.material.isShaderMaterial && g.material.uniforms.uS0) sc.remove(g);
      if (g.isGroup && g.children.length > 100 && g.children[0].isMesh && g.children[0].material.onBeforeCompile && Math.hypot(g.children[0].position.x, g.children[0].position.z) > 1200) { var L = []; g.children.forEach(function (m) { if (m.isMesh && m.geometry.parameters && m.geometry.parameters.depth) L.push(m); }); if (L.length < 60) return;
        // never where you can fly, sail or drive: airfield and outlands (east), bay (south), the ridge road (north-west)
        var RP = window.__ridge ? __ridge.link.concat(__ridge.loop) : []; L = L.filter(function (m) { var x = m.position.x * 1.35, z = m.position.z * 1.35; if (x > 1400 || z > 1400) return false; for (var i = 0; i < RP.length; i++) { var q = RP[i], dx = (q.x == null ? q[0] : q.x) - x, dz = (q.z == null ? q[q.length > 2 ? 2 : 1] : q.z) - z; if (dx * dx + dz * dz < 14400) return false; } return true; });
        [[3, 3, 3], [10, 10, 10], [11, 11, 11]].forEach(function (s, k) { var l = L.filter(function (_, i) { return i % 3 === k; }), I = new THREE.InstancedMesh(BG, C.facade(s, [[0.1, 0.15, 0.2], [0.10, 0.11, 0.13], [0.07, 0.085, 0.11]][k], 0), l.length), M = new THREE.Matrix4(); l.forEach(function (m, i) { var p = m.geometry.parameters, f = 1.35; M.makeScale(p.width, p.height, p.depth); M.setPosition(m.position.x * f, m.position.y, m.position.z * f); I.setMatrixAt(i, M); }); I.frustumCulled = false; sc.add(I); }); sc.remove(g); }
    });
    SU = { uSun: { value: sunDir }, uTime: U.uTime, uDisc: { value: 1 }, uTurb: { value: 1 }, uClouds: { value: 0.5 }, uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uMoon: { value: moonDir }, uSunCol: { value: new THREE.Color() }, uNight: U.uNight, uCity: { value: 0 }, tNoise: U.tNoise };
    var mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }', fragmentShader: SKY, uniforms: SU }), geo = new THREE.SphereGeometry(1, 48, 32);
    sky = C.sky = new THREE.Mesh(geo, mat); sky.scale.setScalar(2000); sky.frustumCulled = false; sky.renderOrder = -10; sc.add(sky);
    es = new THREE.Scene(); var s2 = new THREE.Mesh(geo, mat); s2.scale.setScalar(100); es.add(s2);
    ring = new THREE.Mesh(new THREE.SphereGeometry(80, 96, 48), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: RING, uniforms: { uNight: U.uNight, uHorizon: SU.uHorizon, uSunCol: SU.uSunCol, uSun: SU.uSun, uSeed: { value: 1 } } })); es.add(ring); pm = new THREE.PMREMGenerator(ren);
    // cars carried their own neon reflection picture: they now mirror the real sky and skyline
    sc.traverse(function (o) { [].concat(o.material || []).forEach(function (m) { if (m.envMap && m.isMeshStandardMaterial) m.envMap = null; }); });
  });
  C.dbg = { get es() { return es; } };
  C.rebake = function () { bakedKey = ''; };                         // the first reflection picture was taken before anything could be drawn
  function bake() { SU.uDisc.value = 0.02; var rt = pm.fromScene(es, 0, 0.1, 1000); SU.uDisc.value = 1; if (envRT) envRT.dispose(); envRT = rt; sc.environment = rt.texture; }
  function sample(h) { var i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= h) i++; var a = KEYS[i], b = KEYS[i + 1], t = (h - a[0]) / (b[0] - a[0]); t = t * t * (3 - 2 * t); var m = function (x, y) { return x + (y - x) * t; }, v = function (j) { return [0, 1, 2].map(function (k) { return m(a[j][k], b[j][k]); }); }; return [h, m(a[1], b[1]), a[1] === 0 ? b[2] : b[1] === 0 ? a[2] : v(2), v(3), v(4), v(5), v(6), m(a[7], b[7]), m(a[8], b[8])]; }
  var HOURS = { night: 19.75, mid: 0.5, dusk: 18.5, dawn: 6.5, day: 13.5 };
  function light(dt) {
    var want = tdMode === 'auto' ? tdH : HOURS[tdMode] == null ? 19.75 : HOURS[tdMode], dh = ((want - hour) % 24 + 36) % 24 - 12; hour = Math.abs(dh) < 0.02 || dt === 0 ? want : (hour + clamp(dh, -dt * 1.2, dt * 1.2) + 24) % 24; C.hour = hour;
    var r = dt === 0 ? 1 : 1 - Math.exp(-dt * 0.4), rain = S.rain ? 1 : 0; W.rain += (rain * 0.8 - W.rain) * r; W.wet += ((rain ? 1 : 0.35) - W.wet) * (dt === 0 ? 1 : 1 - Math.exp(-dt * 0.1)); W.cloud += ((rain ? 0.72 : 0.42) - W.cloud) * r; W.dim += ((rain ? 0.55 : 1) - W.dim) * r; W.fog += ((rain ? 1.25 : 1) - W.fog) * r;
    var k = sample(hour), a = (hour - 5.9) / 12.9 * Math.PI; sunDir.set(Math.cos(a) * 0.93, Math.sin(a) * 0.92, 0.30 + 0.18 * Math.sin(a)).normalize(); if (hour < 4 || hour > 21) sunDir.set(0.2, -0.9, 0.3).normalize();
    var el = sunDir.y, night = clamp(1 - (el + 0.10) / 0.24, 0, 1); night = night * night * (3 - 2 * night); C.night = U.uNight.value = Math.max(night, (1 - W.dim) * 0.4); U.uLampOn.value = clamp((C.night - 0.12) / 0.4, 0, 1); U.uWet.value = W.wet; U.uRain.value = W.rain; U.uTime.value = performance.now() / 1000 % 3600;
    var ov = 1 - W.dim, g = function (c) { var l = c[0] * 0.3 + c[1] * 0.5 + c[2] * 0.2; col.setRGB(c[0] + (l * 0.8 - c[0]) * ov, c[1] + (l * 0.83 - c[1]) * ov, c[2] + (l * 0.9 - c[2]) * ov); return col.multiplyScalar(1 - ov * 0.35); };
    SU.uZenith.value.copy(g(k[3])); SU.uHorizon.value.copy(g(k[4])); SU.uGlow.value.copy(g(k[5])); SU.uSunCol.value.setRGB(k[2][0], k[2][1], k[2][2]).multiplyScalar(Math.min(1, k[1] / 2.5) * W.dim); SU.uClouds.value = W.cloud; SU.uCity.value = C.night * (0.7 + 0.5 * W.cloud);
    var moon = k[1] < 0.02, under = UGH.on; U.uSunOn.value = under ? 0 : 1; U.uSunW.value.copy(moon ? moonDir : sunDir);
    if (moon) { mo.color.setRGB(0.55, 0.68, 1.0); mo.intensity = 0.05 * W.dim * night; } else { mo.color.setRGB(k[2][0], k[2][1], k[2][2]); mo.intensity = k[1] * W.dim * clamp((el + 0.03) / 0.08, 0, 1) * 0.42; }
    var d = moon ? moonDir : sunDir; mo.position.set(mo.target.position.x + d.x * 180, mo.target.position.y + Math.max(d.y, 0.12) * 180, mo.target.position.z + d.z * 180);
    var bn = Math.min(1, k[1] / 3) * W.dim * clamp(el * 3 + 0.25, 0, 1); U.uBounce.value.setRGB(0.62 * k[2][0], 0.56 * k[2][1], 0.50 * k[2][2]).multiplyScalar(bn * 1.15).add(col.setRGB(0.055, 0.040, 0.070).multiplyScalar(C.night));
    if (under) { HEM.color.setHex(UGH.hs).convertSRGBToLinear(); HEM.groundColor.setHex(UGH.hg).convertSRGBToLinear(); HEM.intensity = UGH.hi * 0.45; mo.intensity = 0; sc.fog.color.setHex(UGH.fg).convertSRGBToLinear(); sc.fog.density = UGH.fd; }
    else { HEM.intensity = 0; sc.fog.color.copy(g(k[6])); sc.fog.density = k[7] * W.fog; }
    U.uGlowK.value = 0.55 + 1.05 * C.night; C.exposure = k[8] * 1.05; if (FLR.on || GAR.on || inShop || C.studio) { U.uGlowK.value = 0.5; C.exposure = 1.0; }
    var key = Math.round(hour * (el > -0.15 && el < 0.3 ? 9 : 2.5)) + ':' + Math.round(W.cloud * 5) + ':' + Math.round(W.dim * 5); if (key !== bakedKey) { bakedKey = key; bake(); }
    if (BP) { BP.threshold = 1.0; BP.strength = ubl * (inShop || C.studio ? 0.25 : 0.62); BP.radius = 0.55; }
  }

  // the bay: its water was written for display colours; same waves, now in linear light like everything else
  part('sea', function () {
    var u = HBW.uniforms, oz = u.uOz = { value: new THREE.Color() }, oh = u.uOh = { value: new THREE.Color() }, f = HBW.fragmentShader, i = f.indexOf('vec3 skyc(float y){'), j = f.indexOf('\n', i);
    f = f.slice(0, i) + 'vec3 skyc(float y){return mix(uOh,uOz,1.-exp(-max(y,0.)*4.5));}' + f.slice(j);
    var put = function (a, b) { if (f.indexOf(a) < 0) { C.log('sea: ' + a.slice(0, 24)); return; } f = f.replace(a, function () { return b; }); }; u.tNz = { value: C.U.tNoise.value };
    put('vec3 n=normalize(vec3(-g.x*sc_-G.x*1.35,1.,-g.y*sc_-G.y*1.35));', ['float rk=1.-smoothstep(18.,150.,D),rk2=1.-smoothstep(5.,42.,D);vec2 rp=vec2(0.);',
      'if(rk>0.){vec2 a1=texture2D(tNz,p*.043+vec2(uT*.011,uT*.017)).rg-.5,a2=texture2D(tNz,p.yx*.079-vec2(uT*.021,uT*.009)).gb-.5;rp+=(a1+a2)*.42*rk;if(rk2>0.){vec2 a3=texture2D(tNz,p*.21+vec2(-uT*.03,uT*.043)).rg-.5,a4=texture2D(tNz,p.yx*.37+vec2(uT*.05,uT*.026)).br-.5;rp+=(a3+a4)*.36*rk2;}}',
      'vec3 n=normalize(vec3(-g.x*sc_-G.x*1.35-rp.x*(.55+.45*uSea),1.,-g.y*sc_-G.y*1.35-rp.y*(.55+.45*uSea)));'].join('\n'));
    put('col=mix(col,fc,fm*.5);', 'if(D<220.){float b1=texture2D(tNz,p*.17+rp*.25+vec2(uT*.012,-uT*.008)).r,b2=texture2D(tNz,p*.53-rp*.3).g;float lace=smoothstep(.10,.0,abs(b1-.5))*.6+smoothstep(.55,.75,b2)*.6;float cap=smoothstep(.20,.52,cr)*smoothstep(.46,.72,texture2D(tNz,p*.021+uT*.004).b);fm=mix(fm,clamp(max(fm*(.35+lace),cap*lace*1.3),0.,1.),1.-smoothstep(120.,220.,D));}col=mix(col,fc,fm*.62);');
    HBW.fragmentShader = 'uniform sampler2D tNz;uniform vec3 uOz,uOh;\n' + f.replace('gl_FragColor=vec4(col,1.);', 'col=max(col,vec3(0.));col=pow(col,vec3(2.2));{float wl=dot(col,vec3(.25,.6,.15));col=mix(col,vec3(wl)*vec3(.52,.98,1.16),.62*(1.-uNg));}col*=mix(.92,1.6,uNg)+vec3(.002,.009,.013)*(1.+4.*(1.-uNg));gl_FragColor=vec4(col,1.);'); HBW.needsUpdate = true;
    C.ticks.push(function () { ['r', 'g', 'b'].forEach(function (k, n) { var c = [0.030, 0.012, 0.030][n] * C.night; oz.value[k] = Math.pow(SU.uZenith.value[k] + c * 0.4, 0.4545); oh.value[k] = Math.pow(SU.uHorizon.value[k] * 0.9 + c, 0.4545); }); });
  });
  part('signs', function () { C.buildSigns(); });
  part('trees', function () { C.buildTrees(); });
  part('plaza', function () { C.buildPlaza(); });
  part('people', function () { C.startPeople(); C.ticks.unshift(C.placeStep); C.startAvatar(); });
  part('cars', function () { C.buildCars(); });
  /* ---------- the old overlays, calmed down ---------- */
  part('calm', function () {
    sc.traverse(function (o) {
      var m = o.material, g = o.geometry, p = g && g.parameters || {}; if (!m || Array.isArray(m)) return;
      if (m.isMeshBasicMaterial && m.color.getHex() === 0x5a5480 && !o.isInstancedMesh) { // utility cables: black and a third as thick
        var a = g.attributes.position, A = new THREE.Vector3(), B_ = new THREE.Vector3(), v = new THREE.Vector3(); m.color.setHex(0x050507);
        for (var i = 0; i < a.count; i += 12) { A.fromBufferAttribute(a, i).add(v.fromBufferAttribute(a, i + 1)).multiplyScalar(0.5); B_.fromBufferAttribute(a, i + 2).add(v.fromBufferAttribute(a, i + 5)).multiplyScalar(0.5); for (var k = 0; k < 12; k++) { v.fromBufferAttribute(a, i + k); var c = v.distanceToSquared(A) < v.distanceToSquared(B_) ? A : B_; v.sub(c).multiplyScalar(0.3).add(c); a.setXYZ(i + k, v.x, v.y, v.z); } } a.needsUpdate = true; }
      if (m.isMeshStandardMaterial && m.emissiveMap && m.map === m.emissiveMap && m.roughness === 0.28 && m.metalness === 0.35 && Math.abs(m.emissiveIntensity - 0.55) < 0.01) m.emissiveIntensity = 0.10;       // alley floors were glowing pools
      if (m.isMeshBasicMaterial && m.map && Math.abs(m.opacity - 0.34) < 0.005 && m.blending === THREE.AdditiveBlending) m.opacity = 0.05;
      if (m.isMeshBasicMaterial && m.transparent && o.isInstancedMesh && m.opacity === 0.95) {
        if (g.type === 'SphereGeometry' && p.radius === 0.34) { m.visible = false; }  // street lantern strings
        if (g.type === 'BoxGeometry' && p.width === 2.2) m.visible = false;                                                                        // blue lane dashes: the road has real markings
        if (g.type === 'BoxGeometry' && p.width === 6) { o.geometry = new THREE.BoxGeometry(6, 0.05, 0.07); m.color.setRGB(0.9, 0.9, 0.9); } }          // kerb light: one thin line
    });
    sc.traverse(function (o) { var m = o.material; if (m && m.isMeshBasicMaterial && m.color.getHex() === 0x8f8062) m.color.setHex(0x37302a); });
    sc.traverse(function (o) { var m = o.material; if (o.isInstancedMesh && m && m.isMeshBasicMaterial && m.map && o.geometry.type === 'BoxGeometry' && o.geometry.parameters.height === 1.75) { m.ocGlow = 0.55; m.needsUpdate = true; } });
    if (ATM.vents) { ATM.vents.material.fragmentShader = ATM.vents.material.fragmentShader.replace('vec4(vC.rgb,a)', 'vec4(mix(vC.rgb, vec3(0.8), 0.35) * 0.22, a)'); ATM.vents.material.needsUpdate = true; ATM.haze.material.fragmentShader = ATM.haze.material.fragmentShader.replace('vec4(vC.rgb,a)', 'vec4(vC.rgb * 0.45, a)'); ATM.haze.material.needsUpdate = true; }
    if (window.__rain && __rain.cv) C.ticks.push(function () { __rain.cv.style.opacity = mode === 1 ? 1 : 0; });
  });

  /* ---------- the picture chain never reads a depth texture that belongs to the target it is drawing into ----------
     (haze and motion blur read the scene's depth; without anti-aliasing the browser refuses such a draw and the screen goes black) */
  part('targets', function () {
    if (!comp || !GFXM.rtS) return; var B = C.rtB = GFXM.rtA.clone(), sw = comp.swapBuffers, ss = comp.setSize; B.setSize(GFXM.rtA.width, GFXM.rtA.height);
    comp.swapBuffers = function () { sw.call(comp); if (comp.writeBuffer === GFXM.rtS) comp.writeBuffer = B; };
    comp.setSize = function (w, h) { ss.call(comp, w, h); B.setSize(comp.renderTarget1.width, comp.renderTarget1.height); };
  });

  /* ---------- final picture ---------- */
  part('grade', function () {
    if (!comp || !GFXM.gp) return; var m = GFXM.gp.material;
    m.uniforms.uExp2 = { value: 1 }; GFXM.gp.uniforms.uExp2 = m.uniforms.uExp2; C.expU = m.uniforms.uExp2; C.satU = m.uniforms.uSat = GFXM.gp.uniforms.uSat = { value: 1.2 };
    m.fragmentShader = [
      'uniform sampler2D tDiffuse, tRefl; uniform float t, uSh, uRf, uExp2, uSat; uniform vec2 px, uRfPx; varying vec2 vUv;',
      'vec3 ok3(vec3 c){ return dot(c, vec3(1.0)) >= 0.0 && dot(c, vec3(1.0)) < 1e6 ? c : vec3(0.0); }',
      'float hh(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
      // ACES fitted RRT+ODT (Stephen Hill, BakingLab, MIT)
      'vec3 aces(vec3 c){ c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c; vec3 a = c * (c + 0.0245786) - 0.000090537, b = c * (0.983729 * c + 0.4329510) + 0.238081; return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * (a / b), 0.0, 1.0); }',
      'vec3 tone(vec3 c){ c = aces(c * uExp2 * 1.75); return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0031308)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }',
      'vec4 rf(vec2 u){ vec4 r = texture2D(tRefl, u); return vec4(ok3(r.rgb), r.a >= 0.0 && r.a <= 1.0 ? r.a : 1.0); }',
      'void main(){ vec4 R = uRf > 0.5 ? (rf(vUv) * 4.0 + (rf(vUv + vec2(uRfPx.x, 0.0)) + rf(vUv - vec2(uRfPx.x, 0.0)) + rf(vUv + vec2(0.0, uRfPx.y)) + rf(vUv - vec2(0.0, uRfPx.y))) * 2.0 + rf(vUv + uRfPx) + rf(vUv - uRfPx) + rf(vUv + vec2(uRfPx.x, -uRfPx.y)) + rf(vUv + vec2(-uRfPx.x, uRfPx.y))) / 16.0 : vec4(0.0, 0.0, 0.0, 1.0);',
      '  vec3 c = tone(ok3(texture2D(tDiffuse, vUv).rgb) * R.a + R.rgb);',
      '  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, uSat); gl_FragColor = vec4(max(c, 0.0), 1.0); }'].join('\n'); m.needsUpdate = true;
    // bloom: nothing broken may enter the blur
    var h = BP.materialHighPassFilter; h.fragmentShader = h.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = texture2D( tDiffuse, vUv ); if (!(dot(texel.rgb, vec3(1.0)) >= 0.0 && dot(texel.rgb, vec3(1.0)) < 1e6)) texel = vec4(0.0);').replace('min( texel, vec4( 2.5 ) )', 'min( texel, vec4( 6.0 ) )'); h.needsUpdate = true;
    if (GFXM.rp) { // lawns and gravel soak the rain up: only streets, paving and roofs mirror the neon
      var sd = new Uint8Array(40 * 40 * 4), cellOf = function (v) { return Math.round((v - 40) / 80) + 20; }, put = function (x, z, v) { var a = cellOf(x), b = cellOf(z); if (a >= 0 && b >= 0 && a < 40 && b < 40) sd[(b * 40 + a) * 4] = v; };
      PKS.forEach(function (p) { put(p[0], p[1], 255); }); HPAD.forEach(function (p) { put(p[0], p[1], 0); }); if (C.homes) C.homes.blocks.forEach(function (b) { put(b[0], b[1], 128); });
      var st = new THREE.DataTexture(sd, 40, 40, THREE.RGBAFormat); st.magFilter = st.minFilter = THREE.NearestFilter; st.needsUpdate = true; GFXM.rp.mat.uniforms.tSoft = { value: st };
      GFXM.rp.mat.fragmentShader = 'uniform sampler2D tSoft;\nfloat soft_(vec2 w){ vec2 c = floor(w / 80.0), l = abs(w - c * 80.0 - 40.0); float k = texture2D(tSoft, (c + 20.5) / 40.0).r; return k > 0.2 && max(l.x, l.y) < 28.6 && (k > 0.8 || l.y > 3.7) ? 1.0 : 0.0; }\n' + GFXM.rp.mat.fragmentShader.replace('if(gm>.01&&uWet>.01){', 'gm*=1.-.93*soft_(Pw.xz);if(gm>.01&&uWet>.01){'); }
    if (GFXM.rp) { var s = GFXM.rp.mat; s.fragmentShader = s.fragmentShader.replace(/vec3 hc=uFog\*1\.2\+mix\(.*?\)\*\.16\*nt_;/, 'vec3 hc=uFog*1.1;').replace('hz=clamp(hz,0.,.5);', 'hz=0.;').replace('float lum=dot(base,vec3(.299,.587,.114));', 'float lum=0.;').replace('ao=mix(ao,1.,smoothstep(.3,.65,max(max(base.r,base.g),base.b)));', 'ao=mix(ao,1.,smoothstep(.8,2.,max(max(base.r,base.g),base.b)));'); s.needsUpdate = true; }
    if (GFXM.haze) { var z = GFXM.haze.material; z.uniforms.uTint = GFXM.haze.uniforms.uTint = C.hazeU = { value: new THREE.Color(0.1, 0.1, 0.14) }; z.fragmentShader = 'uniform vec3 uTint;\n' + z.fragmentShader.replace('vec3(.10,.05,.20)', 'uTint'); z.fragmentShader = z.fragmentShader.replace('uHI*.08', 'uHI*.018'); z.uniforms.uMax.value = 0.22; z.uniforms.uGlow.value = 0.9; z.needsUpdate = true; }
    if (GFXM.cp) { var cr = GFXM.cp.render; GFXM.cp.render = function () { GFXM.cp.uniforms.uQ.value = 0.18; return cr.apply(this, arguments); }; var q = GFXM.cp.material; q.fragmentShader = q.fragmentShader.replace('mix(1.,.7,smoothstep(.3,.9,v))', 'mix(1.,.82,smoothstep(.35,.95,v))'); q.needsUpdate = true; }
  });

  /* ---------- per frame: runs after the game placed the camera, just before drawing ---------- */
  var last = performance.now(), bad = 0, first = true, head = new THREE.Vector3(), hd = new THREE.Vector3(), HC = { r: 34, g: 31, b: 25 }, TC = { r: 2.2, g: 0.05, b: 0.03 };
  var tc0 = tileCull; tileCull = function () {
    var fd = sc.fog.density; sc.fog.density = 0.0017; try { tc0.apply(this, arguments); } finally { sc.fog.density = fd; }
    if (bad > 5) return; var n = performance.now(), dt = clamp((n - last) / 1000, 0, 0.1); last = n;
    try {
      light(first ? 0 : dt); first = false; if (sky) { sky.position.copy(cam.position); sky.visible = !UGH.on; }
      if (C.expU) C.expU.value = C.exposure; if (U.uPix) U.uPix.value = 2 * Math.tan(cam.fov * Math.PI / 360) / (C.pictureHeight ? C.pictureHeight() : ren.domElement.height); if (C.hazeU) C.hazeU.value.copy(sc.fog.color).convertLinearToSRGB().multiplyScalar(0.8);
      if (!onFoot && C.night > 0.1) { var fx = Math.sin(pl.h), fz = -Math.cos(pl.h), y = (typeof TER !== 'undefined' ? TER.cy : 0); hd.set(fx * 0.985, -0.13, fz * 0.985).normalize(); [-0.7, 0.7].forEach(function (s) { C.addDyn({ x: pl.x + fx * 2.1 - fz * s, y: y + 0.72, z: pl.z + fz * 2.1 + fx * s, distanceToSquared: dsq }, HC, 62, { x: hd.x, y: hd.y, z: hd.z }, 0.86); }); C.addDyn({ x: pl.x - fx * 2.6, y: y + 0.7, z: pl.z - fz * 2.6, distanceToSquared: dsq }, TC, 7); }
      HL.intensity = 0; C.tickN = (C.tickN || 0) + 1; for (var i = 0; i < C.ticks.length; i++) C.ticks[i](dt, n / 1000); C.passLights(); C.flushDyn(cam.position);
    } catch (e) { if (++bad > 5) console.error('[oasis-city] look stopped', e); else log.push('frame: ' + e.message); }
  };
  function dsq(p) { var a = this.x - p.x, b = this.y - p.y, c = this.z - p.z; return a * a + b * b + c * c; }
})();
