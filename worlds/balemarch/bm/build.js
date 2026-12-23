/* =====================================================================================
   BALEMARCH · build: the Kiln and its wall, the slag bridge, the fallen giant, the company camp,
   bunkers, wrecks, banners and the three signal beacons you fight over.
   Everything is merged per area, so each area is one draw call.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, BM = window.BM, T = THREE, V3 = T.Vector3, PI = Math.PI;
  var W = BM.World = { gate: null, batteries: [], beacons: {}, plumes: [] };
  var BASALT = { color: 0x7a706c, metal: 0.05, rough: 0.8 }, BASALT2 = { color: 0x675d5a, metal: 0.05, rough: 0.72 }, STONE = { color: 0x8a7d6e, metal: 0, rough: 0.88 }, SLIT = { color: 0xff6a1e, metal: 0, rough: 0.6, glow: 0.75 }, CANVAS = { color: 0x8c8268, metal: 0, rough: 0.95 }, WOOD = { color: 0x6b5038, metal: 0, rough: 0.9 };

  /* a large still area, cut into blocks: blocks out of view are skipped, and each has simpler versions for a distance
     at which the difference is smaller than a pixel */
  var ERR = [0.12, 0.45, 1.5], blocks = [];
  function area(scene, B, o) {
    var cells = {}, v = new V3(); B.parts.forEach(function (p) { if (!p.g.boundingSphere) p.g.computeBoundingSphere(); v.copy(p.g.boundingSphere.center).applyMatrix4(p.m); var k = Math.floor(v.x / 200) + ':' + Math.floor(v.z / 200); (cells[k] = cells[k] || []).push(p); });
    Object.keys(cells).forEach(function (k) {
      var C = BM.Build(0); C.parts.push.apply(C.parts, cells[k]); var m = add(scene, C, o), g = [m.geometry]; ERR.forEach(function (e) { var f = C.farBuild(e), last = g[g.length - 1]; g.push(f && f.index.count < last.index.count * 0.9 ? f : last); });
      m.matrixAutoUpdate = false; m.updateMatrix(); m.updateMatrixWorld(true); blocks.push({ m: m, g: g, s: m.geometry.boundingSphere.clone().applyMatrix4(m.matrixWorld) });
    });
  }
  BM.statics = function (cam) {
    var px = 2 * Math.tan(cam.fov * PI / 360) / Math.max(720, innerHeight * Math.min(2, window.devicePixelRatio || 1));
    blocks.forEach(function (b) { var d = Math.max(0, b.s.center.distanceTo(cam.position) - b.s.radius), l = 0; while (l < 3 && ERR[l] < d * px) l++; if (b.m.geometry !== b.g[l]) b.m.geometry = b.g[l]; });
  };
  function add(scene, B, o) { var m = new T.Mesh(B.build(), o.mat); m.name = o.name; m.castShadow = o.cast !== false; m.receiveShadow = true; scene.add(m); return m; }
  /* one flat side of a giant building: pilasters, bands, machinery, burning slits. Faces +z, foot at y 0 */
  function facade(B, w, h, seed, o) {
    o = o || {}; var P = BM.Units.PAL, R = K.rng(seed), step = o.step || 11, n = Math.max(1, Math.round(w / step)), i, x;
    for (i = 0; i <= n; i++) { x = -w / 2 + i * w / n; B.mat(BASALT2).box(2.6, h * 0.98, 2.6, x, h * 0.49, 0.6, 0, 0, 0, 0.5).box(3.6, 3.2, 4, x, 1.6, 0.9, 0, 0, 0, 0.6).mat(P.RUST).box(3.0, 0.5, 3.0, x, h * 0.72, 0.6); }
    [0.03, 0.36, 0.72, 0.985].forEach(function (k, q) { B.mat(q % 2 ? P.IRON : BASALT2).box(w, 1.6 + (q === 3 ? 1.2 : 0), 2.2 + q * 0.4, 0, h * k, 0.4, 0, 0, 0, 0.4); });
    for (i = 0; i < n; i++) {
      x = -w / 2 + (i + 0.5) * w / n; var bw = w / n - 3.4;
      if (R() < 0.72) for (var r = 0; r < 2; r++) { var y0 = h * (r ? 0.76 : 0.42), sh = h * (r ? 0.16 : 0.22), ns = 1 + Math.floor(R() * 3); for (var s = 0; s < ns; s++) { var sx = x + (s - (ns - 1) / 2) * 1.9; B.mat(P.COAL).box(1.3, sh + 0.8, 0.7, sx, y0 + sh / 2, 0.15).mat(SLIT).box(0.55, sh, 0.35, sx, y0 + sh / 2, 0.42, 0, 0, 0, 0.05); } }
      if (R() < 0.6) { var ph = h * (0.3 + R() * 0.4), px = x + (R() - 0.5) * bw * 0.6; B.mat(R() < 0.5 ? P.RUST : P.IRON).cyl(0.55, 0.55, ph, px, ph / 2, 1.0, 0, 0, 0, 12); for (var f = 1; f < 4; f++) B.torus(0.7, 0.16, px, ph * f / 4, 1.0, PI / 2, 0, 0); }
      for (var g = 0; g < 5; g++) { var gw = 0.8 + R() * bw * 0.5, gh = 0.8 + R() * 4; B.mat(R() < 0.6 ? BASALT : P.IRON).box(gw, gh, 0.6 + R() * 1.2, x + (R() - 0.5) * (bw - gw), 2 + R() * (h - 6), 0.1, 0, 0, 0, 0.18); }
    }
  }
  W.facade = facade;
  function chimney(B, x, y, z, r, h, tilt) {
    var P = BM.Units.PAL; B.push(x, y, z, tilt || 0, 0, 0).mat(BASALT2).cyl(r * 1.35, r, h, 0, h / 2, 0, 0, 0, 0, 20).mat(P.IRON); for (var i = 1; i < 6; i++) B.torus(r * (1.36 - 0.35 * i / 6), r * 0.09, 0, h * i / 6, 0, PI / 2, 0, 0); B.mat(P.RUST).cyl(r * 1.25, r * 1.32, r * 1.1, 0, h, 0, 0, 0, 0, 20).mat(SLIT).cyl(r * 0.95, r * 0.95, 0.4, 0, h + r * 0.52, 0, 0, 0, 0, 16).pop();
  }

  BM.buildWorld = function (scene) {
    var P = BM.Units.PAL, R = K.rng(417), stoneMat = BM.material({ detail: 'stone', scale: 0.16, normal: 1.1, glow: 4.5, dust: 0.45, pulse: 0.08, env: 1.0 }), ironMat = BM.material({ detail: 'hull', scale: 0.4, normal: 1, glow: 5, dust: 0.45 }), B, i, k, y;
    W.stoneMat = stoneMat; W.ironMat = ironMat;

    /* ---------------- the Wall and the Gate */
    var wz = -680, wy = BM.height(0, wz) - 1, WH = 46, GW = 24, half = 275; B = BM.Build(0).bone(0);
    [-1, 1].forEach(function (s) {
      var x0 = GW / 2 + 22, len = half - x0, cx = s * (x0 + len / 2); B.push(cx, wy - 6, wz, 0, 0, 0).mat(BASALT).box(len, WH + 6, 20, 0, (WH + 6) / 2, 0, 0, 0, 0, 1.2).pop();
      B.push(cx, wy, wz + 10, 0, 0, 0); facade(B, len, WH, 71 + s, { step: 13 }); B.pop();
      for (var c = 0; c < len / 7; c++) B.mat(BASALT2).box(4, 5, 5, s * (x0 + 3 + c * 7), wy + WH + 2, wz + 8, 0, 0, 0, 0.7);
      for (c = 0; c < 6; c++) { var bx = s * (x0 + 18 + c * 38); B.push(bx, wy, wz + 14, 0, 0, 0).mat(BASALT2).box(8, WH * 0.8, 13, 0, WH * 0.36, 0, -0.16, 0, 0, 1).mat(P.IRON).box(9, 2, 14, 0, WH * 0.45, -0.6, -0.16).pop(); BM.solid(bx, wz + 14, 4, 6, 0, wy - 5, wy + WH); }
      BM.solid(cx, wz, len / 2, 10.5, 0, wy - 10, wy + WH);
      // gate towers
      var tx = s * (GW / 2 + 12); B.push(tx, wy - 4, wz + 3, 0, 0, 0).mat(BASALT).box(24, 86, 32, 0, 43, 0, 0, 0, 0, 2).push(0, 4, 16); facade(B, 23, 80, 31 + s, { step: 8 }); B.pop().push(-s * 12, 4, 0, 0, -s * PI / 2, 0); facade(B, 30, 80, 41 + s, { step: 10 }); B.pop().mat(BASALT2).box(29, 6, 37, 0, 86, 0, 0, 0, 0, 1.4).mat(P.IRON).box(20, 9, 26, 0, 93, 0, 0, 0, 0, 2).mat(SLIT).box(12, 1.6, 0.5, 0, 93, 13.1); for (var q = -1; q <= 1; q++) B.mat(P.IRON).geo(new T.ConeBufferGeometry(1.6, 15, 7), q * 9, 104, 0, 0, 0, -q * 0.1); B.pop();
      BM.solid(tx, wz + 3, 12, 16, 0, wy - 10, wy + 90);
    });
    // lintel with the Kiln's mark
    B.push(0, wy, wz, 0, 0, 0).mat(BASALT).box(GW + 4, 20, 22, 0, 46, 0, 0, 0, 0, 1.4).mat(BASALT2).box(GW + 2, 3, 25, 0, 36.5, 0, 0, 0, 0, 0.6).mat(P.IRON).torus(6.2, 0.9, 0, 47, 11.6, 0, 0, 0).mat(SLIT).torus(4.6, 0.35, 0, 47, 11.7, 0, 0, 0); for (i = 0; i < 7; i++) B.mat(P.RUST).geo(new T.ConeBufferGeometry(0.7, 4.4, 5), Math.cos(PI * i / 6) * 8.4, 47 + Math.sin(PI * i / 6) * 8.4, 11.6, 0, 0, PI * i / 6 - PI / 2); B.pop();
    area(scene, B, { mat: stoneMat, name: 'wall' });
    // doors
    W.gate = { hp: 1, open: false, doors: [], solid: BM.solid(0, wz, GW / 2, 3, 0, wy - 5, wy + 40), z: wz, y: wy };
    [-1, 1].forEach(function (s) {
      var D = BM.Build(0).bone(0), dw = GW / 2; D.mat(P.IRON).box(dw, 36, 3, -s * dw / 2, 18, 0, 0, 0, 0, 0.4); for (var a = 0; a < 5; a++) D.mat(P.RUST).box(dw - 0.6, 1.4, 4, -s * dw / 2, 4 + a * 7.2, 0, 0, 0, 0, 0.3); for (a = 0; a < 3; a++) D.mat(P.IRON).box(1.2, 35, 4.2, -s * (1.4 + a * 4.4), 18, 0, 0, 0, 0, 0.3); for (a = 0; a < 4; a++) D.mat(SLIT).box(2.4, 0.7, 0.4, -s * 5.8, 7.8 + a * 7.2, 1.7); for (a = 0; a < 16; a++) D.mat(P.STEEL).ball(0.4, -s * (1.4 + (a % 2) * 8.8), 2 + a * 2.1, 2.1);
      var m = add(scene, D, { mat: ironMat, name: 'gate' }); m.position.set(s * GW / 2, wy, wz + 6); W.gate.doors.push({ m: m, s: s, v: 0 });
    });
    // slag cannons on the towers: phase four targets
    [-1, 1].forEach(function (s) {
      var C = BM.Build(0).bone(0); C.mat(P.IRON).cyl(6, 5, 4, 0, 2, 0, 0, 0, 0, 14).box(7, 6, 8, 0, 6, 0, 0, 0, 0, 1).mat(P.COAL).cyl(1.7, 1.3, 15, 0, 7, 9, PI / 2 + 0.16, 0, 0, 16).mat(P.RUST).torus(1.8, 0.4, 0, 6.2, 14, 0.16, 0, 0).torus(1.8, 0.4, 0, 7, 9, 0.16, 0, 0).mat(SLIT).cyl(1.05, 1.05, 0.3, 0, 5.75, 16.6, PI / 2 + 0.16, 0, 0, 14).ball(1.6, 3.4, 7, 0).ball(1.6, -3.4, 7, 0);
      var bx = s * 52, m = add(scene, C, { mat: ironMat, name: 'slag cannon' }); m.position.set(bx, wy + WH, wz + 2); W.batteries.push({ mesh: m, pos: new V3(bx, wy + WH + 6, wz + 4), hp: 1, alive: true, t: 3 + s });
    });

    /* ---------------- the courtyard and the Kiln */
    B = BM.Build(0).bone(0); var cy = BM.height(0, -820);
    [-1, 1].forEach(function (s) {
      for (var a = 0; a < 3; a++) { var hz = -745 - a * 72, hx = s * (128 + a * 6), hy = BM.height(hx, hz) - 3, hh = 42 + a * 12; B.push(hx, hy, hz, 0, -s * PI / 2, 0).mat(BASALT).box(58, hh, 44, 0, hh / 2, -22, 0, 0, 0, 1.4).push(0, 0, 0); facade(B, 56, hh, 200 + a * 7 + s, { step: 10 }); B.pop().mat(BASALT2); for (var t = 0; t < 3; t++) B.box(16, 12, 40, -19 + t * 19, hh + 2, -20, 0, 0, PI / 4, 1.2); B.pop(); BM.solid(hx + s * 22, hz, 22, 30, 0, hy - 5, hy + hh); chimney(B, hx + s * 30, hy + hh, hz + 10, 4, 46 + a * 14); W.plumes.push([hx + s * 30, hy + hh + 48 + a * 14, hz + 10, 24, 1]); }
      for (a = 0; a < 5; a++) { var px = s * 62, pz = -720 - a * 48, py = BM.height(px, pz); B.push(px, py, pz, 0, 0, 0).mat(BASALT2).box(5, 2, 5, 0, 0.6, 0).cyl(1.7, 1.2, 15, 0, 8, 0, 0, 0, 0, 10).mat(P.IRON).cyl(1.6, 3, 2.4, 0, 16.4, 0, 0, 0, 0, 12).mat(SLIT).cyl(2.6, 2.6, 0.4, 0, 17.5, 0, 0, 0, 0, 12).pop(); BM.solid(px, pz, 2.4, 2.4, 0, py - 2, py + 17); W.beacons['fire' + s + a] = null; }
    });
    var kz = -1035, tiers = [[210, 52, 150], [164, 46, 118], [122, 44, 90], [84, 46, 64], [50, 60, 42]], ty = BM.height(0, -960) - 4;
    tiers.forEach(function (t, a) {
      B.push(0, ty, kz, 0, 0, 0).mat(a % 2 ? BASALT2 : BASALT).box(t[0], t[1] + 2, t[2], 0, t[1] / 2, 0, 0, 0, 0, 2.4).push(0, 0, t[2] / 2); facade(B, t[0] - 4, t[1], 500 + a * 11, { step: 12 }); B.pop();
      [-1, 1].forEach(function (s) { B.push(s * t[0] / 2, 0, 0, 0, s * PI / 2, 0); facade(B, t[2] - 4, t[1], 560 + a * 3 + s, { step: 15 }); B.pop(); B.push(s * (t[0] / 2 - 3), t[1], t[2] / 2 - 3).mat(P.IRON).cyl(3.4, 2.6, 16, 0, 6, 0, 0, 0, 0, 10).geo(new T.ConeBufferGeometry(3.2, 16, 8), 0, 21, 0).mat(SLIT).box(0.8, 7, 0.4, 0, 6, 3.2).pop(); });
      B.pop(); ty += t[1] - 1;
    });
    W.kilnTop = ty;
    [[-78, 40, 84, 7], [78, 40, 98, 7], [-54, 88, 92, 6], [54, 88, 112, 6], [-30, 132, 88, 5], [32, 132, 74, 5], [0, 236, 60, 7]].forEach(function (c, a) { var by = BM.height(0, -960) + c[1]; chimney(B, c[0], by, kz - 14, c[3], c[2]); W.plumes.push([c[0], by + c[2] + 4, kz - 14, 34 + c[3] * 5, 1]); });
    // the furnace mouth
    var my = BM.height(0, -955) - 2; B.push(0, my, kz + 82, 0, 0, 0).mat(BASALT2).box(12, 52, 16, -29, 26, 0, 0, 0, 0, 2).box(12, 52, 16, 29, 26, 0, 0, 0, 0, 2).box(74, 12, 18, 0, 54, 0, 0, 0, 0, 2).mat(P.IRON).box(80, 3, 20, 0, 61, 0).mat({ color: 0xff8a30, metal: 0, rough: 0.6, glow: 1 }).box(46, 44, 1, 0, 22, -3); for (i = -4; i <= 4; i++) B.mat(P.COAL).box(1.3, 46, 2.4, i * 5.2, 23, 1.2); for (i = 0; i < 4; i++) B.mat(P.COAL).box(48, 1.3, 2.8, 0, 8 + i * 11, 1.4); B.pop();
    BM.solid(0, kz, 105, 76, 0, -20, 400);
    area(scene, B, { mat: stoneMat, name: 'kiln' });

    /* ---------------- the slag bridge */
    B = BM.Build(0).bone(0); var by = 3.2; B.mat(STONE).box(23, 2.2, 64, 0, by - 1.1, -250, 0, 0, 0, 0.3);
    for (i = 0; i < 14; i++) B.mat({ color: 0x766a5d, metal: 0, rough: 0.9 }).box(22.4 - (i % 2), 0.16, 4.1, 0, by - 0.02 + (i % 3) * 0.02, -279.5 + i * 4.5);
    [-1, 1].forEach(function (s) { for (var a = 0; a < 15; a++) { if ((a * 7 + s) % 5 === 2) continue; var z = -281 + a * 4.4; B.mat(STONE).box(1.3, 1.3 + ((a * 3) % 4) * 0.12, 4.1, s * 10.9, by + 0.6, z, 0, 0, 0, 0.14); BM.solid(s * 10.9, z, 0.7, 2.1, 0, by - 2, by + 1.25); } [-272, -250, -228].forEach(function (z) { B.mat(BASALT).box(5, 26, 7, s * 8, by - 14, z, 0, 0, 0, 0.7); }); [-283, -217].forEach(function (z) { B.mat(STONE).box(3.6, 11, 3.6, s * 11.6, by + 4, z, 0, 0, 0, 0.4).mat(BASALT2).box(4.4, 1.2, 4.4, s * 11.6, by + 9.9, z).mat(P.BRASS).geo(new T.ConeBufferGeometry(1, 3.4, 6), s * 11.6, by + 12, z); BM.solid(s * 11.6, z, 1.8, 1.8, 0, by - 3, by + 10); }); });
    add(scene, B, { mat: stoneMat, name: 'bridge' }); BM.solid(0, -250, 11.5, 32, 0, by - 2, by, { deck: true });

    /* ---------------- the fallen giant: an old colossus, five times the size of today's */
    var g0 = BM.Units.colossus(), wreckMat = BM.material({ detail: 'hull', scale: 0.3, normal: 1.1, glow: 0, dust: 0.95, mul: 0x8d8174, tint: 0x6b5a48 });
    function fallen(clip, time, s, x, z, yaw, sink, roll, colR) {
      var a = BM.Actor({ geo: g0, mat: wreckMat, scale: 1 }); a.play(clip); a.mixer.setTime(time); a.root.updateMatrixWorld(true); var g = g0.clone(), p = g.attributes.position = g0.attributes.position.clone(), n = g.attributes.normal = g0.attributes.normal.clone(), si = g.attributes.skinIndex, M = BM.Bones.names.map(function (nm, i) { return new T.Matrix4().multiplyMatrices(a.bones[nm].matrixWorld, a.mesh.skeleton.boneInverses[i]); }), v = new V3(), q = new T.Vector3();
      for (var i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M[si.getX(i)]); p.setXYZ(i, v.x * s, v.y * s, v.z * s); q.set(n.getX(i), n.getY(i), n.getZ(i)).transformDirection(M[si.getX(i)]); n.setXYZ(i, q.x * 127, q.y * 127, q.z * 127); }
      g.computeBoundingSphere(); var m = new T.Mesh(g, wreckMat); m.position.set(x, BM.height(x, z) - sink, z); m.rotation.set(0, yaw, roll || 0); m.castShadow = m.receiveShadow = true; m.name = 'fallen giant'; scene.add(m); m.updateMatrixWorld(true);
      if (colR) [['pelvis', 'spine_03', 0.2], ['spine_03', 'head', 0.17], ['upperarm_l', 'lowerarm_l', 0.1], ['lowerarm_l', 'hand_l', 0.09], ['upperarm_r', 'lowerarm_r', 0.1], ['lowerarm_r', 'hand_r', 0.09], ['thigh_l', 'calf_l', 0.1], ['calf_l', 'foot_l', 0.09], ['thigh_r', 'calf_r', 0.1], ['calf_r', 'foot_r', 0.09]].forEach(function (b) {
        var A = a.bonePos(b[0], new V3()).multiplyScalar(s).applyMatrix4(m.matrixWorld), C = a.bonePos(b[1], new V3()).multiplyScalar(s).applyMatrix4(m.matrixWorld), dx = C.x - A.x, dz = C.z - A.z, l = Math.hypot(dx, dz), r = b[2] * s; BM.solid((A.x + C.x) / 2, (A.z + C.z) / 2, r, l / 2 + r * 0.3, Math.atan2(dx, dz), Math.min(A.y, C.y) - r, Math.max(A.y, C.y) + r * 0.8);
      }); return m;
    }
    fallen('death-a', 4.4, 46, -58, 150, 1.15, 3.2, 0, true);
    fallen('death-d', 2.1, 15, 120, 330, 2.2, 1.2, 0, true); fallen('death-b', 1.95, 15, -150, -90, 0.4, 1, 0, true); fallen('death-c', 2.4, 15, 96, -410, -1.2, 1.2, 0, true);

    /* ---------------- bunkers, walls and tank traps */
    B = BM.Build(0).bone(0);
    function bunker(x, z, yaw, w) { var h = BM.height(x, z) - 0.8; B.push(x, h, z, 0, yaw, 0).mat(STONE).box(w, 3.4, 6, 0, 1.7, 0, 0, 0, 0, 0.5).box(w + 1.4, 0.8, 7.4, 0, 3.7, 0, 0, 0, 0, 0.3).mat(P.COAL).box(w * 0.66, 0.6, 0.3, 0, 2.5, -2.95).box(w * 0.66, 0.6, 0.3, 0, 2.5, 2.95).mat(P.IRON).box(w * 0.7, 0.16, 0.6, 0, 2.95, -3.1).pop(); BM.solid(x, z, w / 2 + 0.4, 3.4, yaw, h - 2, h + 4.1); }
    function low(x, z, yaw, len, mat) { var h = BM.height(x, z) - 0.4; B.push(x, h, z, 0, yaw, 0); for (var a = 0; a < len; a++) for (var b = 0; b < 3; b++) if (b < 2 || (a * 5 + Math.floor(x)) % 3) B.mat(mat || CANVAS).box(1.02, 0.42, 0.7, (a - (len - 1) / 2) * 1.0 + (b % 2) * 0.35, 0.3 + b * 0.38, (R() - 0.5) * 0.1, 0, (R() - 0.5) * 0.14, 0, 0.13); B.pop(); BM.solid(x, z, len / 2, 0.45, yaw, h - 1, h + 1.35); }
    bunker(-46, 474, 0.12, 13); bunker(48, 470, -0.1, 13); bunker(-24, 402, 0, 10); bunker(30, 398, 0, 10); bunker(74, 96, 0.5, 11); bunker(56, 176, -0.3, 11); bunker(-34, -330, 0.3, 11); bunker(36, -336, -0.3, 11); bunker(-60, -560, 0, 13); bunker(62, -566, 0, 13);
    for (i = 0; i < 74; i++) { var lx = (R() - 0.5) * 260, lz = 640 - R() * 1250; if (Math.abs(lz + 250) < 60 || Math.abs(lx) < 7) continue; low(lx, lz, (R() - 0.5) * 0.7, 4 + Math.floor(R() * 5)); }
    // broken walls of the towns that stood here
    for (i = 0; i < 30; i++) { var rx = (R() < 0.5 ? -1 : 1) * (40 + R() * 210), rz = 620 - R() * 1200; if (Math.abs(rz - BM.riverZ(rx)) < 50) continue; var ry = BM.height(rx, rz) - 1, ya = R() * PI, wl = 6 + R() * 10; B.push(rx, ry, rz, 0, ya, 0); for (k = 0; k < 6; k++) { var hh2 = 2 + R() * 7 * (1 - Math.abs(k - 2.5) / 5); B.mat(STONE).box(wl / 6 + 0.1, hh2, 1.1, (k - 2.5) * wl / 6, hh2 / 2, 0, 0, 0, (R() - 0.5) * 0.05, 0.16); if (R() < 0.35) B.mat(P.COAL).box(0.7, 1.2, 1.2, (k - 2.5) * wl / 6, 2.2, 0); } B.pop(); BM.solid(rx, rz, wl / 2, 0.6, ya, ry - 1, ry + 4.5); }
    area(scene, B, { mat: stoneMat, name: 'fieldworks' });
    B = BM.Build(0).bone(0); for (i = 0; i < 3; i++) B.mat(P.RUST).box(0.24, 3.2, 0.24, 0, 0.9, 0, [0.95, -0.95, 0][i], [0.4, 0.4, 1.3][i], i === 2 ? 1.1 : 0, 0.03);
    var hedge = new T.InstancedMesh(B.build(), ironMat, 130), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), one = new V3(1, 1, 1), n = 0; hedge.userData.lod = null; hedge.castShadow = hedge.receiveShadow = true;
    [[380, 190], [330, 200], [30, 180], [-40, 170], [-400, 170], [-540, 180]].forEach(function (r) { for (var a = 0; a < 22 && n < 130; a++) { var x = -r[1] + a * r[1] * 2 / 21 + (R() - 0.5) * 6, z = r[0] + (R() - 0.5) * 12; if (Math.abs(x) < 9) continue; M.compose(new V3(x, BM.height(x, z), z), Q.setFromEuler(E.set(R(), R() * 6, 0)), one); hedge.setMatrixAt(n++, M); } }); hedge.count = n; scene.add(hedge);
    // burnt-out tanks
    var burnt = BM.material({ detail: 'hull', scale: 0.4, normal: 1, glow: 0, dust: 0.8, mul: 0x4a4038, tint: 0x4a3a30 }), wt = [BM.Units.hovertank(), BM.Units.crawler()]; wt.forEach(function (g, a) { var im = new T.InstancedMesh(g, burnt, 11); im.userData.lod = null; im.castShadow = im.receiveShadow = true; for (var b = 0; b < 11; b++) { var x, z; do { x = (R() - 0.5) * 300; z = 600 - R() * 1160; } while (Math.abs(z - BM.riverZ(x)) < 46 || Math.abs(x) < 10); var ya = R() * 6.3, hy = BM.height(x, z); M.compose(new V3(x, hy - 0.6, z), Q.setFromEuler(E.set((R() - 0.5) * 0.3, ya, (R() - 0.5) * 0.4)), one); im.setMatrixAt(b, M); BM.solid(x, z, 2.2, 2.9, ya, hy - 1, hy + 1.7); if (b % 3 === 0) W.plumes.push([x, hy + 1, z, 9, 0]); } scene.add(im); });

    /* ---------------- the company camp */
    B = BM.Build(0).bone(0); var CY = function (x, z) { return BM.height(x, z); };
    function crate(x, z, s, ya) { var h = CY(x, z); B.push(x, h, z, 0, ya, 0).mat(P.BONE).box(s, s * 0.8, s, 0, s * 0.4, 0, 0, 0, 0, 0.07).mat(P.DARK).box(s * 1.03, 0.1, s * 1.03, 0, s * 0.62, 0).box(0.12, s * 0.82, s * 1.03, s * 0.3, s * 0.4, 0).box(0.12, s * 0.82, s * 1.03, -s * 0.3, s * 0.4, 0).pop(); BM.solid(x, z, s / 2, s / 2, ya, h - 1, h + s * 0.8); }
    function tent(x, z, ya) { var h = CY(x, z); B.push(x, h, z, 0, ya, 0).mat(CANVAS); [-1, 1].forEach(function (s) { B.box(9, 0.12, 4.6, 0, 2.15, s * 1.75, s * 0.88, 0, 0, 0.03).mat(CLOTHX).box(9.05, 0.13, 0.7, 0, 0.75, s * 3.05, s * 0.88, 0, 0, 0.03).mat(CANVAS); }); B.mat(P.STEEL).cyl(0.07, 0.07, 3.9, 4.3, 1.95, 0, 0, 0, 0, 8).cyl(0.07, 0.07, 3.9, -4.3, 1.95, 0, 0, 0, 0, 8).pop(); BM.solid(x, z, 4.6, 2.9, ya, h - 1, h + 3.2); }
    var CLOTHX = P.CLOTH; [[-34, 838, 0.3], [-46, 856, 0.5], [-38, 876, 0.2], [40, 846, -0.4], [48, 866, -0.6]].forEach(function (t) { tent(t[0], t[1], t[2]); });
    for (i = 0; i < 26; i++) { var sd = i % 2 ? 1 : -1; crate(sd * (15 + R() * 13), 806 + R() * 70, 1 + R() * 1.1, R() * 3); }
    for (i = 0; i < 15; i++) { var wx = -98 + i * 14; if (Math.abs(wx) < 12) continue; var hy = CY(wx, 780); B.push(wx, hy - 1, 780, 0, (R() - 0.5) * 0.1, 0).mat(P.BONE).box(12.4, 5.4, 1.6, 0, 2.6, 0, -0.08, 0, 0, 0.25).mat(P.DARK).box(1, 6.4, 2.6, -6, 3, 0.2).mat(P.CLOTH).box(5, 2.2, 0.1, 0, 3.4, -0.98, -0.08).pop(); BM.solid(wx, 780, 6.4, 1.1, 0, hy - 3, hy + 4.4); }
    // quartermaster's armoury
    var ah = CY(18, 826); B.push(18, ah, 826, 0, -0.7, 0).mat(P.DARK).box(6, 0.4, 5, 0, 0.1, 0).mat(P.BONE).box(6, 3, 0.4, 0, 1.6, -2.3).box(6.6, 0.3, 5.4, 0, 3.3, -0.1, 0.06).mat(P.STEEL).cyl(0.1, 0.1, 3.2, 2.8, 1.6, 2.2, 0, 0, 0, 8).cyl(0.1, 0.1, 3.2, -2.8, 1.6, 2.2, 0, 0, 0, 8).mat(P.DARK).box(4.4, 1, 1, 0, 0.7, 1.5, 0, 0, 0, 0.1).mat(P.TEAL).box(4.2, 0.05, 0.7, 0, 1.23, 1.5).box(5, 0.08, 0.05, 0, 3.0, 2.5); for (i = 0; i < 5; i++) B.mat(P.STEEL).box(0.08, 1.2, 0.1, -1.6 + i * 0.8, 1.7, -2.05).mat(P.BRASS).box(0.14, 0.3, 0.12, -1.6 + i * 0.8, 1.5, -2.02); B.pop(); BM.solid(18, 826, 3, 2.5, -0.7, ah - 1, ah + 3.3); W.armoury = new V3(18 - 4.2 * Math.sin(0.7), ah, 826 + 4.2 * Math.cos(0.7));
    // gantry with a colossus in its cradle
    var gx = -78, gz = 826, gh = CY(gx, gz); B.push(gx, gh, gz, 0, 0.5, 0); [-1, 1].forEach(function (s) { [-1, 1].forEach(function (t) { B.mat(P.DARK).box(1.2, 30, 1.2, s * 10, 15, t * 5 - 3); for (var a = 0; a < 6; a++) B.mat(P.STEEL).box(0.4, 7, 0.4, s * 10, 2.5 + a * 5, -3, t * 0.95, 0, 0); }); [9, 18, 27].forEach(function (h2) { B.mat(P.DARK).box(3, 0.3, 12, s * 9, h2, -3).mat(P.BRASS).box(0.1, 1, 12, s * 7.5, h2 + 0.6, -3); }); B.mat(P.TEAL).box(0.2, 24, 0.2, s * 9.3, 15, 2.7); }); B.mat(P.DARK).box(22, 1.4, 11, 0, 30, -3).box(20, 0.8, 14, 0, 0.3, 0).pop(); BM.solid(gx, gz, 11, 7, 0.5, gh - 1, gh + 31);
    W.gantry = new V3(gx, gh + 0.7, gz);
    var camp = add(scene, B, { mat: BM.material({ detail: 'paint', scale: 0.55, normal: 0.8, glow: 3.5, dust: 0.5, tint: 0x2f8f8a }), name: 'camp' });
    // landed troopships
    var gs = BM.Units.gunship(false); W.shipMat = BM.material({ detail: 'hull', scale: 0.35, tint: 0x2f8f8a, dust: 0.3, glow: 4 }); [[-24, 905, 0.4, 2.2], [36, 912, -0.5, 2.2]].forEach(function (s) { var m = new T.Mesh(gs, W.shipMat); m.position.set(s[0], CY(s[0], s[1]) + 2.8, s[1]); m.rotation.y = PI + s[2]; m.scale.setScalar(s[3]); m.castShadow = m.receiveShadow = true; scene.add(m); BM.solid(s[0], s[1], 4, 12, PI + s[2], CY(s[0], s[1]) - 1, CY(s[0], s[1]) + 5); });

    /* ---------------- signal beacons: hold the ring, light the beacon */
    ['ash', 'spine', 'bridge'].forEach(function (id) {
      var p = BM.PLACES[id], h = BM.floor(p.x, p.z, 50), Bc = BM.Build(0).bone(0); Bc.mat(STONE).cyl(4.4, 3.8, 1.2, 0, 0.3, 0, 0, 0, 0, 12).mat(P.DARK).cyl(1.3, 0.7, 13, 0, 7, 0, 0, 0, 0, 12).mat(P.BRASS); [3, 6.5, 10].forEach(function (y) { Bc.torus(1.25 - y * 0.05, 0.14, 0, y, 0, PI / 2, 0, 0); }); for (var a = 0; a < 3; a++) { Bc.push(0, 13.6, 0, 0, a * 2.094, 0).mat(P.IRON).box(0.34, 4.4, 0.5, 1.7, 1.4, 0, 0, 0, -0.34).pop(); } 
      var m = add(scene, Bc, { mat: ironMat, name: 'beacon' }); m.position.set(p.x, h, p.z); BM.solid(p.x, p.z, 1.6, 1.6, 0, h - 1, h + 13); p.y = h;
      var core = new T.Mesh(new T.IcosahedronBufferGeometry(1.15, 1), new T.MeshBasicMaterial({ color: 0xff7a2a })); core.position.set(p.x, h + 15.6, p.z); scene.add(core);
      var beam = new T.Mesh(new T.CylinderBufferGeometry(1, 1.5, 260, 20, 1, true), new T.ShaderMaterial({ uniforms: { c: { value: new T.Color(0xff7a2a) }, k: { value: 0.2 }, t: BM.shared.uTime }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: 'varying vec2 u; varying vec3 n, v; void main(){ u = uv; vec4 m = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -m.xyz; gl_Position = projectionMatrix * m; }', fragmentShader: 'varying vec2 u; varying vec3 n, v; uniform vec3 c; uniform float k, t; void main(){ float f = pow(abs(dot(normalize(n.xz), normalize(v.xz))), 3.); gl_FragColor = vec4(c * k * f * pow(1. - u.y, 1.6) * (.85 + .15 * sin(u.y * 60. - t * 4.)), 1.); }' })); beam.position.set(p.x, h + 145, p.z); scene.add(beam);
      var ring = new T.Mesh(new T.RingBufferGeometry(p.r - 0.5, p.r, 96, 1), new T.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.55, depthWrite: false, side: T.DoubleSide })); ring.geometry.rotateX(-PI / 2); var rp = ring.geometry.attributes.position; for (var b = 0; b < rp.count; b++) rp.setY(b, BM.floor(p.x + rp.getX(b), p.z + rp.getZ(b), h + 20) + 0.22); ring.position.set(p.x, 0, p.z); scene.add(ring);
      W.beacons[id] = { core: core, beam: beam, ring: ring, set: function (col) { core.material.color.copy(col).multiplyScalar(3); beam.material.uniforms.c.value.copy(col); ring.material.color.copy(col); } };
    });

    /* ---------------- banners */
    function flagTex(bg, fg, foe) { return K.canvasTex(128, 256, function (g) { g.fillStyle = bg; g.fillRect(0, 0, 128, 256); g.fillStyle = 'rgba(0,0,0,.25)'; for (var i = 0; i < 60; i++) g.fillRect(R() * 128, R() * 256, R() * 18, 1.5); g.strokeStyle = g.fillStyle = fg; g.lineWidth = 7; g.strokeRect(9, 9, 110, 238); g.beginPath(); if (foe) { g.arc(64, 110, 30, 0, 7); g.stroke(); for (i = 0; i < 5; i++) g.fillRect(36 + i * 12, 62 - (2 - Math.abs(i - 2)) * 9, 7, 30); g.fillRect(52, 98, 24, 24); } else { g.moveTo(64, 60); g.lineTo(98, 110); g.lineTo(64, 176); g.lineTo(30, 110); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(64, 84); g.lineTo(64, 214); g.moveTo(40, 118); g.lineTo(88, 118); g.stroke(); } }); }
    function flags(tex, list, w, h) {
      var g = new T.PlaneBufferGeometry(w, h, 8, 12); g.translate(w / 2, 0, 0); var mt = new T.MeshStandardMaterial({ map: tex, side: T.DoubleSide, roughness: 0.9 }); mt.userData.noSurface = true;
      var wave = function (sh) { sh.uniforms.uBT = BM.shared.uTime; sh.vertexShader = 'uniform float uBT;\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position; { float k = uv.x, ph = instanceMatrix[3].x * .7 + instanceMatrix[3].z; transformed.z += (sin(uBT * 4.2 + ph - k * 6.) * .17 + sin(uBT * 7. + ph + uv.y * 4. - k * 9.) * .06) * k * ' + w.toFixed(1) + '; transformed.y -= k * k * ' + (w * 0.18).toFixed(2) + '; }'); };
      mt.onBeforeCompile = wave; mt.customProgramCacheKey = function () { return 'bmflag' + w; }; var im = new T.InstancedMesh(g, mt, list.length); im.castShadow = true; im.userData.noCull = true; im.frustumCulled = false;
      var poles = BM.Build(1).bone(0); list.forEach(function (f, i) { M.compose(new V3(f[0], f[1], f[2]), Q.setFromEuler(E.set(0, f[3], 0)), one); im.setMatrixAt(i, M); poles.mat(P.STEEL).cyl(0.07, 0.05, h + 5, f[0], f[1] - 2.4, f[2], 0, 0, 0, 8).mat(P.BRASS).ball(0.16, f[0], f[1] + h / 2 + 0.2, f[2]); }); scene.add(im); add(scene, poles, { mat: ironMat, name: 'poles' });
    }
    var fl = []; for (i = 0; i < 9; i++) { fl.push([-11, CY(-11, 790 + i * 13) + 6, 790 + i * 13, 0.5]); fl.push([11, CY(11, 790 + i * 13) + 6, 790 + i * 13, 0.5]); } [[-40, 500], [44, 505], [-80, 497], [84, 499]].forEach(function (q) { fl.push([q[0], CY(q[0], q[1]) + 6, q[1], 0.5]); }); flags(flagTex('#1f6a68', '#e6d3a0', false), fl, 2.4, 4.4);
    var ff = []; for (i = 0; i < 6; i++) { ff.push([-13 - i * 0.6, CY(-14, -600 - i * 12) + 8, -590 - i * 12, 0.5]); ff.push([13 + i * 0.6, CY(14, -600 - i * 12) + 8, -590 - i * 12, 0.5]); } [[-30, -345], [30, -350], [60, 60], [-20, 60]].forEach(function (q) { ff.push([q[0], CY(q[0], q[1]) + 7, q[1], 0.5]); }); flags(flagTex('#2a1614', '#ff8436', true), ff, 3, 5.6);

    /* ---------------- smoke that stands over the field for good */
    for (i = 0; i < 11; i++) { var sx = (i % 2 ? 1 : -1) * (180 + R() * 190), sz = 520 - i * 105; W.plumes.push([sx, BM.height(sx, sz), sz, 14 + R() * 12, 0]); }
    var pg = new T.InstancedBufferGeometry(), base = new T.PlaneBufferGeometry(1, 1, 1, 1); pg.index = base.index; pg.setAttribute('position', base.attributes.position); pg.setAttribute('uv', base.attributes.uv);
    var a1 = [], a2 = []; W.plumes.sort(function (a, b) { return a[2] - b[2]; }).forEach(function (p, i) { a1.push(p[0], p[1], p[2], p[3]); a2.push(p[4], i * 3.7); }); pg.setAttribute('aP', new T.InstancedBufferAttribute(new Float32Array(a1), 4)); pg.setAttribute('aQ', new T.InstancedBufferAttribute(new Float32Array(a2), 2)); pg.instanceCount = W.plumes.length;
    var pm = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: BM.shared.uTime, uK: { value: 1 }, uSunD: { value: new V3(-0.7, 0.3, -0.3) } },
      vertexShader: 'attribute vec4 aP; attribute vec2 aQ; varying vec2 u, vq; varying float dst, sideL; uniform vec3 uSunD; void main(){ u = uv; vq = aQ; vec3 c = aP.xyz; vec3 toC = cameraPosition - c; vec3 r = normalize(vec3(toC.z, 0., -toC.x)); float H = aP.w * 5.5; float lean = pow(uv.y, 1.5) * H * .55; vec3 p = c + r * position.x * aP.w * 2.6 + vec3(.8 * lean, uv.y * H, .35 * lean); sideL = dot(r, normalize(vec3(uSunD.x, 0., uSunD.z))); vec4 m = viewMatrix * vec4(p, 1.); dst = -m.z; gl_Position = projectionMatrix * m; }',
      fragmentShader: ['varying vec2 u, vq; varying float dst, sideL; uniform float uT, uK; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); } float fb(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++){ s += a * n(p); p = p * 2.1 + 3.1; a *= .5; } return s; }',
        'void main(){ float y = u.y, x = (u.x - .5) * 2.; float w = mix(.2, .92, pow(y, .6)); vec2 p = vec2(x * 1.5 / max(w, .2) * .6, y * 4.6 - uT * .085) + vq.y; vec2 q = vec2(fb(p * 1.4), fb(p * 1.4 + 7.)); float d = fb(p * 1.7 + q * 1.3); float e = abs(x + (q.x - .5) * .55) / w; float a = smoothstep(1., .25, e + (.55 - d) * 1.1) * smoothstep(1., .55, y) * smoothstep(0., .04, y);',
        ' float l = clamp(.5 + sideL * x * .7 + (d - fb(p * 1.7 + q * 1.3 + vec2(sideL * .22, .12))) * 2.6, 0., 1.3); vec3 c = mix(vec3(.028, .025, .027), vec3(.33, .235, .175), l * .8); c = mix(c, vec3(.26, .22, .22), clamp(dst / 1500., 0., .6)); c += vec3(1.7, .42, .07) * exp(-y * mix(16., 9., vq.x)) * (.4 + d) * uK; a *= mix(.93, .5, y) * mix(.85, 1., vq.x); gl_FragColor = vec4(c, a); }'].join('\n') });
    var plume = new T.Mesh(pg, pm); plume.frustumCulled = false; plume.renderOrder = 4; scene.add(plume); W.plumeU = pm.uniforms;
    return W;
  };

  /* the gate is broken open */
  BM.breachGate = function () { var g = W.gate; if (g.open) return; g.open = true; g.solid.on = false; g.doors.forEach(function (d) { d.v = 0.05; }); };
  BM.resetGate = function () { var g = W.gate; g.open = false; g.solid.on = true; g.doors.forEach(function (d) { d.v = 0; d.m.rotation.set(0, 0, 0); d.m.position.y = g.y; d.m.position.z = g.z + 6; }); };
  BM.updateWorld = function (dt) {                     // each door is blown inward and slams against the side of the passage
    var g = W.gate, E = 1.62; if (!g.open) return; g.doors.forEach(function (d) { var a = Math.abs(d.m.rotation.y); if (a >= E) return; d.v += dt * 2.6; a = Math.min(E, a + d.v * dt); d.m.rotation.y = -d.s * a; d.m.rotation.z = -d.s * 0.05 * a / E; if (a >= E && BM.FX) { BM.FX.dust(d.m.position.x, g.y + 1, g.z - 4, 12); BM.FX.stomp(d.m.position.x, g.z, 2); } });
  };
})();
