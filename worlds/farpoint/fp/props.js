/* =====================================================================================
   FARPOINT · props: flora for each world, settlements, discovery sites and the ruins of the
   Quiet. Everything is generated: lofted trunks and fronds, ribbed pillars, struts and domes.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, FP = window.FP, V3 = THREE.Vector3, PI = Math.PI;
  var M4 = THREE.Matrix4;

  /* plant material: no hull seams, gentle wind sway by height (instanced) */
  FP.plantMat = function (o) {
    o = o || {}; var m = FP.hullMat({ panel: 0.001, seam: 0, rough: o.rough == null ? 0.75 : o.rough, metal: o.metal || 0, glow: o.glow || 2.6, side: o.side });
    var base = m.onBeforeCompile, sway = (o.sway == null ? 0.02 : o.sway).toFixed(3); m.userData.uT = { value: 0 }; FP._plantMats = FP._plantMats || []; FP._plantMats.push(m);
    m.onBeforeCompile = function (sh) {
      base(sh); sh.uniforms.uT = m.userData.uT;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n{ float ph = instanceMatrix[3].x * 0.05 + instanceMatrix[3].z * 0.03; float hy = max(transformed.y, 0.0); transformed.x += sin(uT * 1.1 + ph) * hy * hy * ' + sway + '; transformed.z += cos(uT * 0.9 + ph) * hy * hy * ' + sway + ' * 0.6; }\n#endif');
    };
    return m;
  };
  /* scatter an instanced model over the landing zone */
  function scatter(Sf, rng, away, geo, mat, n, o) {
    o = o || {}; var im = new THREE.InstancedMesh(geo, mat, n), m = new M4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new V3(), p = new V3(), k = 0, tries = 0;
    var nrm = new V3();
    while (k < n && tries++ < n * 8) {
      var x = (rng() * 2 - 1) * (o.range || 2850), z = (rng() * 2 - 1) * (o.range || 2850), y = Sf.height(x, z);
      if (!away(x, z, o.clear || 50)) continue;
      if (Sf.R.water != null && y < Sf.R.water + 1.5) continue; if (Sf.R.lava != null && y < Sf.R.lava + 3) continue;
      if (Sf.normal(x, z, nrm).y < (o.maxSlope || 0.86)) continue;
      if (o.density && K.noise2(x * o.density, z * o.density) < (o.thresh || 0.45)) continue;
      var sc = (o.min || 1) + rng() * ((o.max || 1.6) - (o.min || 1)); e.set((rng() - 0.5) * (o.tilt || 0.1), rng() * 6.28, (rng() - 0.5) * (o.tilt || 0.1)); q.setFromEuler(e); s.set(sc, sc * (0.85 + rng() * 0.3), sc);
      p.set(x, y - (o.sink || 0.2) * sc, z); m.compose(p, q, s); im.setMatrixAt(k, m);
      if (o.collide) Sf.colliders.push({ x: x, z: z, r: o.collide * sc, h: (o.ch || 6) * sc, y: y });
      k++;
    }
    im.count = k; im.castShadow = o.shadow !== false; im.receiveShadow = true; Sf.root.add(im); return im;
  }
  FP.scatter = scatter;

  /* ---------------------------------------------------------------- flora */
  function bentTrunk(h, r0, r1, bend, seg) {
    var secs = []; for (var i = 0; i <= 8; i++) { var t = i / 8; secs.push({ z: t * h, w: r0 + (r1 - r0) * t, h: r0 + (r1 - r0) * t, x: Math.sin(t * 1.4) * bend * t, p: 2.2 }); }
    var g = FP.loft(secs, seg || 10); g.rotateX(-PI / 2); return g;      // +Z becomes +Y
  }
  function frond(len, wid, droop, rot, y) {
    var secs = []; for (var i = 0; i <= 8; i++) { var t = i / 8; secs.push({ z: t * len, w: wid * Math.sin(Math.min(1, t * 1.15) * PI) + 0.02, h: 0.03, y: -droop * t * t * len, p: 1.6 }); }
    var g = FP.loft(secs, 8); g.rotateY(rot); g.translate(0, y, 0); return g;
  }
  FP.FLORA = {
    calder: function (Sf, rng, away) {
      // lanternwood: a leaning trunk, a crown of drooping fronds and glowing seed pods
      var it = [{ geo: bentTrunk(9, 0.42, 0.16, 1.4), color: 0x4a3a2a }];
      for (var f = 0; f < 9; f++) it.push({ geo: frond(4.5 + (f % 3), 0.75, 0.25, f / 9 * PI * 2, 8.6), color: f % 2 ? 0x55772a : 0x6b8a30 });
      for (var p = 0; p < 6; p++) { var pod = new THREE.SphereGeometry(0.16, 10, 8); pod.scale(1, 1.4, 1); var a = p / 6 * PI * 2; pod.translate(Math.cos(a) * 1.6 + 1.0, 7.6 - (p % 2) * 0.5, Math.sin(a) * 1.6); it.push({ geo: pod, color: 0xffd27a, emissive: 1.4 }); }
      scatter(Sf, rng, away, K.merge(it), FP.plantMat({ sway: 0.004 }), 420, { min: 0.8, max: 1.6, density: 0.0025, thresh: 0.48, collide: 0.5, ch: 9 });
      // fern-fans
      var fi = []; for (var j = 0; j < 7; j++) fi.push({ geo: frond(1.6, 0.35, 0.5, j / 7 * PI * 2, 0.15).rotateZ(0.0), color: j % 2 ? 0x5d7d28 : 0x77923a });
      scatter(Sf, rng, away, K.merge(fi), FP.plantMat({ sway: 0.08 }), 1400, { min: 0.7, max: 1.5, density: 0.004, thresh: 0.38, sink: 0.05, shadow: false });
      // bloom stalks with glowing heads
      var bi = [{ geo: bentTrunk(1.8, 0.05, 0.03, 0.3, 6), color: 0x3d5a22 }]; var hd = FP.lathe([[0.01, 0], [0.18, 0.1], [0.22, 0.25], [0.01, 0.32]], 10); hd.translate(0.25, 1.75, 0); bi.push({ geo: hd, color: 0x8ad8ff, emissive: 1.1 });
      scatter(Sf, rng, away, K.merge(bi), FP.plantMat({ sway: 0.12 }), 900, { min: 0.8, max: 1.4, density: 0.006, thresh: 0.55, sink: 0.05, shadow: false });
    },
    vask: function (Sf, rng, away) {
      // chimney pillars: ribbed columns with a flared crown
      var g = FP.lathe([[0.01, 0], [0.7, 0], [0.6, 2], [0.5, 4.5], [0.55, 5.2], [0.8, 5.6], [0.6, 5.9], [0.01, 5.95]], 24), p = g.attributes.position, v = new V3();
      for (var i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); var a = Math.atan2(v.z, v.x), k = 1 + Math.cos(a * 10) * 0.08; p.setXYZ(i, v.x * k, v.y, v.z * k); } g.computeVertexNormals();
      scatter(Sf, rng, away, K.merge([{ geo: g, color: 0x6b7a3a }]), FP.plantMat({ sway: 0.0005 }), 260, { min: 0.8, max: 2.2, density: 0.003, thresh: 0.5, collide: 0.6, ch: 6 });
      // dry scrub
      var si = []; for (var j = 0; j < 12; j++) { var pts = []; var a2 = j / 12 * PI * 2; for (var s = 0; s <= 5; s++) pts.push(new V3(Math.cos(a2) * s * 0.18, s * 0.16 + Math.sin(s + j) * 0.04, Math.sin(a2) * s * 0.18)); si.push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, 0.025, 4), color: 0x7a5a3a }); }
      scatter(Sf, rng, away, K.merge(si), FP.plantMat({ sway: 0.05 }), 900, { min: 0.8, max: 2, density: 0.005, thresh: 0.4, sink: 0.05, shadow: false });
    },
    ossyra: function (Sf, rng, away) {
      var g = FP.lathe([[0.01, -0.5], [1.4, -0.5], [1.0, 3], [0.5, 8], [0.15, 12], [0.01, 13]], 7), p = g.attributes.position, v = new V3();
      for (var i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); var n = FP.noise3(v.x * 0.6, v.y * 0.3, v.z * 0.6); p.setXYZ(i, v.x * (0.8 + n * 0.5), v.y, v.z * (0.8 + n * 0.5)); }
      g = g.toNonIndexed(); FP.smoothNormals(g);
      var ice = new THREE.MeshStandardMaterial({ color: 0x9fd0f0, roughness: 0.12, metalness: 0.05, envMapIntensity: 1.6, transparent: true, opacity: 0.92 });
      scatter(Sf, rng, away, g, ice, 320, { min: 0.6, max: 2.6, density: 0.003, thresh: 0.45, tilt: 0.35, collide: 1.0, ch: 12, maxSlope: 0.7 });
      var fs = []; for (var j = 0; j < 6; j++) { var c = FP.lathe([[0.01, 0], [0.08, 0.05], [0.05, 0.5 + j * 0.1], [0.01, 0.6 + j * 0.1]], 5); c.rotateZ((j - 3) * 0.25); c.rotateY(j); fs.push({ geo: c, color: 0xdff4ff, emissive: 0.15 }); }
      scatter(Sf, rng, away, K.merge(fs), FP.plantMat({ sway: 0, rough: 0.2 }), 700, { min: 0.8, max: 2, density: 0.005, thresh: 0.45, sink: 0.05, shadow: false });
    },
    pyre: function (Sf, rng, away) {
      // basalt columns: hex prisms in clusters
      var it = [], r = K.rng(4); for (var c = 0; c < 9; c++) { var h = 2 + r() * 6, cg = new THREE.CylinderGeometry(0.7, 0.75, h, 6); cg.translate((c % 3 - 1) * 1.25 + (Math.floor(c / 3) % 2) * 0.6, h / 2, (Math.floor(c / 3) - 1) * 1.1); it.push({ geo: cg, color: 0x22201f }); }
      scatter(Sf, rng, away, K.merge(it), FP.hullMat({ panel: 0.8, seam: 0.4, rough: 0.8, metal: 0.1 }), 160, { min: 0.8, max: 2.0, density: 0.003, thresh: 0.45, collide: 2.2, ch: 6, sink: 0.5 });
      // dead ash trees
      var at = [{ geo: bentTrunk(5, 0.28, 0.06, 0.8, 7), color: 0x2a2624 }];
      for (var b = 0; b < 5; b++) { var br = bentTrunk(2.2, 0.08, 0.02, 0.6, 5); br.rotateZ(0.9); br.rotateY(b * 1.3); br.translate(0.3, 2.5 + b * 0.5, 0); at.push({ geo: br, color: 0x2a2624 }); }
      scatter(Sf, rng, away, K.merge(at), FP.plantMat({ sway: 0.002 }), 220, { min: 0.8, max: 1.6, density: 0.004, thresh: 0.5, collide: 0.3, ch: 5 });
    }
  };

  /* ---------------------------------------------------------------- settlement */
  FP.buildSettlement = function (Sf, R) {
    var id = Sf.id, it = [], g = new THREE.Group(); Sf.root.add(g);
    var pal = { calder: [0xe6e2d8, 0x3d7a8c], vask: [0xd8c8b0, 0xa8552a], ossyra: [0xeef2f6, 0x2d5f9a], pyre: [0x9aa0a6, 0xd88a2a] }[id];
    var white = pal[0], accent = pal[1], grey = 0x5a6068, dark = 0x2a2e33;
    var y0 = Sf.height(0, 0);
    function H(x, z) { return Sf.height(x, z); }
    function add(geo, color, x, z, ry, em, dy) { geo.rotateY(ry || 0); geo.translate(x, H(x, z) + (dy || 0), z); it.push({ geo: geo, color: color, emissive: em || 0 }); return geo; }
    function col(x, z, r, h) { Sf.colliders.push({ x: x, z: z, r: r, h: h, y: H(x, z) }); }
    // landing pad
    var px = 70, pz = 10, py = H(px, pz) + 1.0;
    var pad = new THREE.CylinderGeometry(18, 19, 2.4, 6); pad.translate(px, py - 1.2, pz); it.push({ geo: pad, color: 0x3a3e44 });
    for (var a = 0; a < 6; a++) {
      var aa = a / 6 * PI * 2 + PI / 6, lx = px + Math.cos(aa) * 17, lz = pz + Math.sin(aa) * 17;
      var lg = new THREE.CylinderGeometry(0.3, 0.3, 0.3, 8); lg.translate(lx, py + 0.15, lz); it.push({ geo: lg, color: 0xffb040, emissive: 2.5 });
      var leg = new THREE.CylinderGeometry(0.8, 1.2, 40, 8); leg.translate(px + Math.cos(aa) * 16, py - 21, pz + Math.sin(aa) * 16); it.push({ geo: leg, color: grey });
    }
    var ring = new THREE.RingGeometry(9, 10, 6, 1); ring.rotateX(-PI / 2); ring.rotateY(PI / 6); ring.translate(px, py + 0.03, pz); it.push({ geo: ring, color: 0xf0f0f0, emissive: 0.4 });
    var bar = FP.rbox(10, 0.06, 1.2, 0.02); bar.translate(px, py + 0.03, pz); it.push({ geo: bar, color: accent, emissive: 0.3 });
    Sf.pad = { x: px, z: pz, y: py, r: 18 };
    // habitat modules: long ribbed cylinders with windows
    function hab(x, z, ry, len) {
      var y = H(x, z) + 2.8, body = FP.loft([{ z: -len / 2, w: 2.6, h: 2.6, p: 2.4 }, { z: -len / 2 + 0.5, w: 2.9, h: 2.9, p: 2.6 }, { z: len / 2 - 0.5, w: 2.9, h: 2.9, p: 2.6 }, { z: len / 2, w: 2.6, h: 2.6, p: 2.4 }], 24);
      var items = [{ geo: body, color: white }];
      for (var r = -len / 2 + 2; r < len / 2 - 1; r += 3) { var rib = new THREE.TorusGeometry(2.95, 0.12, 6, 24); items.push({ geo: rib.translate(0, 0, r), color: grey }); }
      [-1, 1].forEach(function (s) { var w = FP.rbox(0.2, 0.6, len - 4, 0.08); w.translate(s * 2.88, 0.6, 0); items.push({ geo: w, color: 0xffe0a8, emissive: 1.2 }); });
      [-1, 1].forEach(function (s) { var foot = FP.rbox(1, 2.2, 1, 0.2); foot.translate(s * 1.8, -2.4, -len / 3); items.push({ geo: foot, color: dark }); var f2 = foot.clone(); f2.translate(0, 0, len * 2 / 3); items.push({ geo: f2, color: dark }); });
      var door = FP.rbox(1.6, 2.2, 0.3, 0.2); door.translate(0, -0.3, len / 2 + 0.05); items.push({ geo: door, color: accent });
      var m = new M4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new V3(1, 1, 1));
      items.forEach(function (o) { o.geo.applyMatrix4(m); it.push(o); });
      for (var c = -len / 2; c <= len / 2; c += 5) col(x + Math.sin(ry) * c, z + Math.cos(ry) * c, 3.2, 6);
    }
    hab(-26, 18, 0.3, 18); hab(-12, -30, PI / 2 + 0.2, 16); hab(18, 34, -0.4, 14);
    // dome: glass hemisphere and a strut lattice
    var dx = -34, dz = -8, dy = H(dx, dz), dr = 13;
    var ico = new THREE.IcosahedronGeometry(dr, 1), pp = ico.attributes.position, seen = {};
    for (var i = 0; i < pp.count; i += 3) for (var e = 0; e < 3; e++) {
      var A = new V3().fromBufferAttribute(pp, i + e), B = new V3().fromBufferAttribute(pp, i + (e + 1) % 3); if (A.y < -0.5 && B.y < -0.5) continue;
      A.y = Math.max(A.y, 0); B.y = Math.max(B.y, 0);
      var key = [A.x.toFixed(1), A.y.toFixed(1), A.z.toFixed(1), B.x.toFixed(1), B.y.toFixed(1), B.z.toFixed(1)].sort().join(); if (seen[key]) continue; seen[key] = 1;
      it.push({ geo: FP.strut(A.clone().add(new V3(dx, dy, dz)), B.clone().add(new V3(dx, dy, dz)), 0.14, 5), color: grey });
    }
    var base = new THREE.CylinderGeometry(dr + 0.6, dr + 0.9, 1.2, 32); base.translate(dx, dy + 0.3, dz); it.push({ geo: base, color: white });
    var glass = new THREE.Mesh(new THREE.SphereGeometry(dr - 0.1, 32, 16, 0, PI * 2, 0, PI / 2), new THREE.MeshStandardMaterial({ color: 0x9fd6e0, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.28, envMapIntensity: 2, depthWrite: false }));
    glass.position.set(dx, dy, dz); g.add(glass);
    // a garden inside the dome (warm light)
    for (var t = 0; t < 7; t++) { var tr = FP.lathe([[0.01, 0], [1.2 + t % 3 * 0.3, 0.6], [1.4, 1.6], [0.9, 2.6], [0.01, 3.2]], 10); tr.translate(dx + Math.cos(t) * 6, dy + 0.9, dz + Math.sin(t * 1.7) * 6); it.push({ geo: tr, color: 0x4a8a3a }); }
    var dl = new THREE.PointLight(0xffd9a0, 1.4, 30, 2); dl.position.set(dx, dy + 8, dz); g.add(dl);
    col(dx, dz, dr, 12);
    // comm mast
    var mx = 26, mz = -22, my = H(mx, mz);
    FP.truss(38, 1.1, 0.12, 14).forEach(function (s) { it.push({ geo: s.translate(mx, my, mz), color: grey }); });
    var dish = FP.lathe([[0.2, 0], [2.2, 0.5], [3.6, 1.6], [3.7, 1.8], [0.2, 0.3]], 24); dish.rotateX(-1.0); dish.translate(mx, my + 30, mz + 1.5); it.push({ geo: dish, color: white });
    col(mx, mz, 2, 40);
    var mastLight = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), FP.glow(0xff3030, 8)); mastLight.position.set(mx, my + 38.6, mz); g.add(mastLight);
    // containers
    var ccols = [accent, 0x8a8f94, 0xd8a040, 0x4a6a8a];
    for (var c2 = 0; c2 < 9; c2++) { var cx = 34 + (c2 % 3) * 2.8, cz = 52 + Math.floor(c2 / 3) * 7, stack = c2 % 4 === 0 ? 1 : 0; var box = FP.rbox(2.5, 2.6, 6.2, 0.12, 3); add(box, ccols[c2 % 4], cx, cz, 0.1, 0, 1.3 + stack * 2.6); col(cx, cz, 2.2, 3 + stack * 2.6); }
    // solar field
    for (var s2 = 0; s2 < 8; s2++) { var sx = -64 + (s2 % 4) * 8, sz = 40 + Math.floor(s2 / 4) * 9; add(new THREE.CylinderGeometry(0.15, 0.15, 2.2, 6), grey, sx, sz, 0, 0, 1.1); var sp = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 4), FP.solarMat()); sp.rotation.x = -PI / 2 + 0.5; sp.position.set(sx, H(sx, sz) + 2.4, sz); sp.castShadow = true; g.add(sp); }
    // lamps along the path to the pad
    for (var l = 0; l < 6; l++) { var lx2 = 12 + l * 9, lz2 = 4 + Math.sin(l) * 2; add(new THREE.CylinderGeometry(0.08, 0.12, 4, 6), grey, lx2, lz2, 0, 0, 2); add(FP.rbox(0.5, 0.2, 0.3, 0.05), 0xffe0b0, lx2, lz2, 0, 2.5, 4.1); }
    // survey terminal
    var tx = 6, tz = -6, ty = H(tx, tz);
    var kiosk = FP.rbox(1.4, 1.7, 0.7, 0.15); kiosk.translate(tx, ty + 0.85, tz); it.push({ geo: kiosk, color: white });
    var scr = FP.rbox(1.0, 0.7, 0.08, 0.03); scr.rotateX(-0.35); scr.translate(tx, ty + 1.65, tz + 0.25); it.push({ geo: scr, color: 0x7fe0ff, emissive: 1.4 });
    Sf.terminal = { x: tx, z: tz, y: ty }; col(tx, tz, 0.9, 2);
    var mesh = FP.mesh(it, FP.hullMat({ panel: 1.1, rough: 0.5, metal: 0.3, grime: 0.35 })); g.add(mesh);
    var pl = new THREE.PointLight(0xffe2b0, 1.2, 60, 2); pl.position.set(30, y0 + 6, 6); g.add(pl);
    Sf.mastLight = mastLight;
    // settlers
    var suits = [[0xe9e4da, 0x3d7a8c], [0xd8cdb8, 0xd8662a], [0xc9d2da, 0x8a3a3a], [0xe2e2e2, 0x4a8a3a]];
    var names = ['Ines Okafor', 'Teodor Vash', 'Mira Calloway', 'Junpei Rask'];
    var lines = {
      calder: ['Welcome to Landfall. Mind the fronds, they bite back in a storm.', 'The terminal by the hab buys anything you scan. Science pays here.', 'Saw lights up on the western ridge last night. Old stones up there.', 'If you go to Vask, bring water. And then bring more water.'],
      vask: ['Rustwater. Population: stubborn.', 'The canyon glass sings when the wind turns. Spooky, but pretty.', 'Our processor died years back. Now we just sell dust and stories.', 'There is a stone out east the dust won\'t touch. Nobody likes going there.'],
      ossyra: ['Whitecap station. Keep your heater charged or the ice keeps you.', 'Look up. Maelis never sets here. You get used to it. Mostly.', 'The geysers go off every few minutes. Don\'t stand in them.', 'The probe still sends weather reports. We still read them.'],
      pyre: ['Cinder Post. We study the lava. The lava studies us back.', 'Shields up, always. Pyre doesn\'t forgive.', 'Those wisps? They burn out in a season. Beautiful while it lasts.', 'There\'s a Quiet stone in the west, standing in the fire like it\'s nothing.']
    }[id];
    Sf.settlers = [];
    var paths = [[[0, 8], [20, 2], [44, 6]], [[-20, -10], [-4, -16], [-24, 0]], [[12, 22], [30, 40], [8, 30]], [[-40, 22], [-56, 36], [-30, 30]]];
    paths.forEach(function (path, i) {
      var s = FP.buildSurveyor({ suit: suits[i][0], trim: suits[i][1] }); s.traverse(function (m) { if (m.isMesh) m.castShadow = true; }); g.add(s);
      Sf.settlers.push({ obj: s, path: path, k: 0, wait: i * 2, name: names[i], line: lines[i], said: 0 });
    });
    Sf.updateSettlers = function (dt, player) {
      Sf.settlers.forEach(function (st) {
        var o = st.obj, tgt = st.path[st.k], dx = tgt[0] - o.position.x, dz = tgt[1] - o.position.z, d = Math.hypot(dx, dz);
        var near = player && Math.hypot(player.x - o.position.x, player.z - o.position.z) < 4;
        var speed = 0;
        if (near) { o.rotation.y = K.dampAngle(o.rotation.y, Math.atan2(player.x - o.position.x, player.z - o.position.z), 6, dt); }
        else if (st.wait > 0) st.wait -= dt;
        else if (d < 0.5) { st.k = (st.k + 1) % st.path.length; st.wait = 2 + Math.random() * 5; }
        else { speed = 1.3; o.position.x += dx / d * speed * dt; o.position.z += dz / d * speed * dt; o.rotation.y = K.dampAngle(o.rotation.y, Math.atan2(dx, dz), 5, dt); }
        o.position.y = Sf.height(o.position.x, o.position.z);
        FP.poseSurveyor(o, speed, false, dt, near && st.said > 0 && st.said < 1.5 ? 'wave' : null);
        if (st.said > 0) st.said += dt;
      });
    };
    Sf.settlers.forEach(function (st) { st.obj.position.set(st.path[0][0], Sf.height(st.path[0][0], st.path[0][1]), st.path[0][1]); });
  };

  /* ---------------------------------------------------------------- the Quiet: obelisk ring + a floating resonance stone */
  FP.buildQuiet = function (Sf, Q, id) {
    var it = [], gl = [], y = Sf.height(Q.x, Q.z);
    for (var i = 0; i < 7; i++) {
      var a = i / 7 * PI * 2, r = 16, h = 14 + (i % 3) * 4;
      var ob = FP.loft([{ z: 0, w: 1.6, h: 1.1, p: 5 }, { z: h * 0.7, w: 1.3, h: 0.9, p: 5 }, { z: h, w: 0.4, h: 0.3, p: 4 }], 12);
      ob.rotateX(-PI / 2); ob.rotateZ((i % 2 ? 1 : -1) * 0.06); ob.rotateY(-a);
      var bx = Q.x + Math.cos(a) * r, bz = Q.z + Math.sin(a) * r, by = Sf.height(bx, bz) - 1;
      ob.translate(bx, by, bz); it.push({ geo: ob, color: 0x2c2933 });
      for (var k = 0; k < 4; k++) { var gs = new THREE.BoxGeometry(0.5, 0.12 + (k % 2) * 0.35, 0.08); gs.translate(0, 3 + k * 2.2, 1.12); gs.rotateY(-a + PI / 2); gs.translate(bx, by, bz); gl.push({ geo: gs }); }
      Sf.colliders.push({ x: bx, z: bz, r: 1.6, h: h, y: by });
    }
    var plat = FP.lathe([[0.01, 0.6], [6, 0.6], [7, 0], [7.5, -2], [0.01, -2]], 7); plat.translate(Q.x, y, Q.z); it.push({ geo: plat, color: 0x34303b });
    var m = FP.mesh(it, FP.hullMat({ panel: 0.25, seam: 0.15, rough: 0.35, metal: 0.6 })); Sf.root.add(m);
    var gm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.7, 0.3).multiplyScalar(1.6), toneMapped: false });
    Sf.root.add(new THREE.Mesh(K.merge(gl), gm));
    var stoneG = FP.loft([{ z: -2.6, w: 0.05, h: 0.05, p: 2 }, { z: -0.8, w: 1.4, h: 1.0, p: 1.4 }, { z: 0.6, w: 1.2, h: 0.9, p: 1.4 }, { z: 2.8, w: 0.05, h: 0.05, p: 2 }], 6);
    stoneG.rotateX(-PI / 2);
    var stone = new THREE.Mesh(K.merge([{ geo: stoneG, color: 0x2a2530 }]), FP.hullMat({ panel: 0.8, seam: 0.0, rough: 0.2, metal: 0.8 }));
    var halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTex(), color: new THREE.Color(2.2, 1.3, 0.5), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    halo.scale.setScalar(9); stone.add(halo);
    stone.position.set(Q.x, y + 4.5, Q.z); stone.castShadow = true; Sf.root.add(stone);
    var light = new THREE.PointLight(0xffb060, 1.5, 40, 2); light.position.set(Q.x, y + 4, Q.z); Sf.root.add(light);
    Sf.fx.push(function (dt, t) { stone.rotation.y += dt * 0.5; stone.position.y = y + 4.5 + Math.sin(t * 0.8) * 0.4; halo.material.opacity = 0.6 + Math.sin(t * 2) * 0.2; });
    return { stone: stone, x: Q.x, z: Q.z, y: y + 4.5, name: Q.name, halo: halo };
  };

  /* ---------------------------------------------------------------- discovery site builders */
  function rockArch(span, height, thick, seed, colr) {
    var pts = []; for (var i = 0; i <= 16; i++) { var a = i / 16 * PI; pts.push(new V3(Math.cos(a) * span / 2, Math.sin(a) * height, 0)); }
    var g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, thick, 14), p = g.attributes.position, v = new V3();
    for (var j = 0; j < p.count; j++) { v.fromBufferAttribute(p, j); var n = FP.noise3(v.x * 0.08 + seed, v.y * 0.08, v.z * 0.08) - 0.5; var b = Math.sin(v.y * 0.6) * 0.04; v.multiplyScalar(1); v.x += n * thick * 0.9; v.z += n * thick * 0.9 + b * thick; v.y += n * thick * 0.4; p.setXYZ(j, v.x, v.y, v.z); }
    g.computeVertexNormals(); return K.merge([{ geo: g, color: colr }]);
  }
  function grp(Sf, s) { var g = new THREE.Group(); g.position.set(s.x, Sf.height(s.x, s.z), s.z); Sf.root.add(g); return g; }
  function hm(items, o) { return FP.mesh(items, FP.hullMat(o || { panel: 0.6, seam: 0.2, rough: 0.7, metal: 0.1 })); }
  FP.PROPS = {
    fronds: function (Sf, s, rng) {
      var g = grp(Sf, s), it = [];
      for (var i = 0; i < 14; i++) {
        var a = rng() * 6.28, r = 4 + rng() * 22, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 8 + rng() * 10, pts = [];
        for (var k = 0; k <= 12; k++) { var t = k / 12; pts.push(new V3(x + Math.cos(t * 9 + i) * 0.7 * t, t * h, z + Math.sin(t * 9 + i) * 0.7 * t)); }
        it.push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.35, 8), color: 0x7a9a3a });
        var crown = new THREE.TorusGeometry(0.9, 0.12, 6, 16); crown.rotateX(PI / 2); crown.translate(x, h, z); it.push({ geo: crown, color: 0xb0ffd8, emissive: 1.4 });
        Sf.colliders.push({ x: s.x + x, z: s.z + z, r: 0.5, h: h, y: g.position.y });
      }
      g.add(hm(it, { panel: 3, seam: 0.15, rough: 0.6, metal: 0 })); return g;
    },
    pools: function (Sf, s, rng) {
      var g = grp(Sf, s), mat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, transparent: true, depthWrite: false,
        vertexShader: 'varying vec3 vWP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: FP.GLSL_NOISE + 'uniform float uT; varying vec3 vWP; void main(){ float n = fpF(vec3(vWP.xz * 0.2, uT * 0.2)); float w = 0.5 + 0.5 * sin(length(vWP.xz - vec2(' + s.x.toFixed(1) + ',' + s.z.toFixed(1) + ')) * 0.6 - uT * 2.0); gl_FragColor = vec4(vec3(0.1, 0.8, 1.4) * (0.3 + n * w * 1.4), 0.8); }' });
      for (var i = 0; i < 7; i++) { var a = i / 7 * 6.28, r = 6 + rng() * 18, x = Math.cos(a) * r, z = Math.sin(a) * r, pr = 3 + rng() * 4; var pool = new THREE.Mesh(new THREE.CircleGeometry(pr, 24), mat); pool.rotation.x = -PI / 2; pool.position.set(x, Sf.height(s.x + x, s.z + z) - g.position.y + 0.25, z); g.add(pool); }
      Sf.fx.push(function (dt, t) { mat.uniforms.uT.value = t; }); return g;
    },
    crater: function (Sf, s) {
      var g = grp(Sf, s), rg = FP.rock(9, { detail: 4, sx: 1.2, sy: 1, sz: 1.1 }); rg.scale(9, 9, 9);
      var core = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.35, metalness: 0.85 })); core.position.y = 3; core.castShadow = true; g.add(core);
      Sf.colliders.push({ x: s.x, z: s.z, r: 10, h: 12, y: g.position.y }); return g;
    },
    lander: function (Sf, s) {
      var g = grp(Sf, s), it = [];
      var body = FP.lathe([[0.01, 9], [3, 8.4], [5.5, 6], [6.5, 3], [6.2, 1], [4, 0], [0.01, 0]], 28); body.rotateZ(0.25); body.translate(0, 1.2, 0); it.push({ geo: body, color: 0xc0b8a8 });
      for (var l = 0; l < 4; l++) { var a = l / 4 * 6.28 + 0.4; it.push({ geo: FP.strut(new V3(Math.cos(a) * 5, 3, Math.sin(a) * 5), new V3(Math.cos(a) * 8, 0, Math.sin(a) * 8), 0.3, 8), color: 0x6a6a6a }); }
      var hatch = FP.rbox(2.2, 2.8, 0.5, 0.3); hatch.translate(6.3, 3, 0); it.push({ geo: hatch, color: 0xd8662a });
      for (var f = 0; f < 8; f++) { var fl = new THREE.SphereGeometry(0.15, 6, 5); fl.translate(7.3 + Math.sin(f) * 0.6, 0.2, Math.cos(f * 2) * 1.2); it.push({ geo: fl, color: [0xffd040, 0xff7090, 0xffffff][f % 3], emissive: 0.4 }); }
      g.add(hm(it, { panel: 0.6, seam: 0.5, rough: 0.6, metal: 0.4, grime: 0.9 })); Sf.colliders.push({ x: s.x, z: s.z, r: 6.5, h: 10, y: g.position.y }); return g;
    },
    glass: function (Sf, s, rng) {
      var g = grp(Sf, s), it = [];
      for (var i = 0; i < 40; i++) { var a = rng() * 6.28, r = rng() * 30, h = 2 + rng() * 9, c = FP.lathe([[0.01, 0], [0.6 + rng(), 0.2], [0.3, h * 0.8], [0.01, h]], 5); c.rotateZ((rng() - 0.5) * 0.9); c.rotateX((rng() - 0.5) * 0.9); c.translate(Math.cos(a) * r, Sf.height(s.x + Math.cos(a) * r, s.z + Math.sin(a) * r) - g.position.y - 0.3, Math.sin(a) * r); it.push({ geo: c, color: 0x6fe0ff, emissive: 0.25 }); }
      var m = FP.mesh(it, FP.hullMat({ panel: 0.001, seam: 0, rough: 0.05, metal: 0.3, glow: 2 })); m.material.transparent = true; m.material.opacity = 0.85; g.add(m); return g;
    },
    arch: function (Sf, s) { var g = grp(Sf, s); var m = new THREE.Mesh(rockArch(90, 70, 9, 2, 0x8a4a2a), FP.hullMat({ panel: 0.001, seam: 0, rough: 0.9, metal: 0, grime: 0.5 })); m.castShadow = m.receiveShadow = true; m.position.y = -4; m.rotation.y = 0.6; g.add(m); [-1, 1].forEach(function (k) { Sf.colliders.push({ x: s.x + Math.cos(0.6) * 45 * k, z: s.z - Math.sin(0.6) * 45 * k, r: 10, h: 40, y: g.position.y }); }); return g; },
    icearch: function (Sf, s) { var g = grp(Sf, s); var m = new THREE.Mesh(rockArch(60, 40, 7, 5, 0x8fc8ee), FP.hullMat({ panel: 0.001, seam: 0, rough: 0.12, metal: 0.05, glow: 2 })); m.position.y = -3; g.add(m); var l = new THREE.PointLight(0x7fc8ff, 2, 50, 2); l.position.y = 10; g.add(l); return g; },
    tower: function (Sf, s) {
      var g = grp(Sf, s), it = [];
      it.push({ geo: FP.lathe([[16, 0], [16, 6], [12, 9], [12, 50], [9, 56], [9, 70], [11, 72], [0.01, 73]], 32), color: 0x9a8a78 });
      for (var b = 0; b < 5; b++) it.push({ geo: new THREE.TorusGeometry(12.3, 0.5, 6, 32).rotateX(PI / 2).translate(0, 14 + b * 8, 0), color: 0x5a4a3a });
      for (var v = 0; v < 6; v++) { var a = v / 6 * 6.28; it.push({ geo: FP.lathe([[2.2, 0], [2.2, 10], [3, 12], [0.01, 12.2]], 16).translate(Math.cos(a) * 20, 0, Math.sin(a) * 20), color: 0x7a6a58 }); }
      FP.truss(76, 2, 0.25, 20).forEach(function (t) { it.push({ geo: t.translate(18, 0, -10), color: 0x5a5a5a }); });
      g.add(hm(it, { panel: 0.3, seam: 0.4, rough: 0.8, metal: 0.4, grime: 1 })); Sf.colliders.push({ x: s.x, z: s.z, r: 16, h: 72, y: g.position.y }); return g;
    },
    shells: function (Sf, s, rng) {
      var g = grp(Sf, s), it = [];
      for (var i = 0; i < 9; i++) { var pts = [], sc = 1 + rng() * 2.5; for (var k = 0; k <= 40; k++) { var t = k / 40, a = t * 12; pts.push(new V3(Math.cos(a) * t * 1.6 * sc, t * 2.2 * sc, Math.sin(a) * t * 1.6 * sc)); }
        var sh = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.5 * sc, 10); sh.rotateZ(PI / 2 + (rng() - 0.5)); var a2 = rng() * 6.28, r2 = 5 + rng() * 25; sh.translate(Math.cos(a2) * r2, 1.2 * sc, Math.sin(a2) * r2); it.push({ geo: sh, color: 0xe8d8c0, emissive: 0.04 }); }
      var m = FP.mesh(it, FP.hullMat({ panel: 0.001, seam: 0, rough: 0.2, metal: 0.2 })); g.add(m); return g;
    },
    geysers: function (Sf, s, rng) {
      var g = grp(Sf, s), it = [], vents = [];
      for (var i = 0; i < 6; i++) { var a = i / 6 * 6.28 + rng(), r = 10 + rng() * 30, x = Math.cos(a) * r, z = Math.sin(a) * r, y = Sf.height(s.x + x, s.z + z) - g.position.y; var c = FP.lathe([[0.01, 2.2], [1.2, 2], [3.5, 0.6], [5, -0.5]], 18); c.translate(x, y, z); it.push({ geo: c, color: 0xbfd8ea }); vents.push({ x: s.x + x, y: g.position.y + y + 2, z: s.z + z, t: rng() * 8, on: 0 }); }
      g.add(hm(it, { panel: 0.001, seam: 0, rough: 0.3, metal: 0 }));
      var P = K.Particles(Sf.root, 1600, { normal: true });
      Sf.fx.push(function (dt) { vents.forEach(function (v) { v.t -= dt; if (v.t < 0) { v.on = 4; v.t = 7 + Math.random() * 7; } if (v.on > 0) { v.on -= dt; for (var k = 0; k < 8; k++) P.spawn(v.x + (Math.random() - 0.5), v.y, v.z + (Math.random() - 0.5), (Math.random() - 0.5) * 3, 30 + Math.random() * 25, (Math.random() - 0.5) * 3, 0xe8f4ff, 3 + Math.random() * 2, 1.2 + Math.random() * 1.4, 7, 0.4); } }); P.update(dt, 700); });
      Sf.geysers = vents; return g;
    },
    bones: function (Sf, s) {
      var g = grp(Sf, s), it = [];
      var spine = []; for (var k = 0; k <= 20; k++) spine.push(new V3(-60 + k * 6, Math.sin(k * 0.3) * 2 + 2, Math.sin(k * 0.2) * 4)); it.push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spine), 80, 1.4, 10), color: 0xe8e2d0 });
      for (var r = 0; r < 14; r++) { var x = -40 + r * 5.5, h = 14 - Math.abs(r - 6) * 0.9; [-1, 1].forEach(function (sd) { var pts = []; for (var j = 0; j <= 8; j++) { var a = j / 8 * PI * 0.62; pts.push(new V3(x, 2 + Math.sin(a) * h, sd * (Math.cos(a) * -h * 0.1 + Math.sin(a * 0.9) * h * 0.8))); } it.push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.6, 8), color: 0xddd6c2 }); }); }
      var skull = FP.rock(3, { detail: 3, sx: 1.6, sy: 0.8, sz: 1 }); skull.scale(8, 8, 8); skull.translate(66, 4, 0); it.push({ geo: skull, color: 0xe0d8c4 });
      var m = FP.mesh(it, FP.hullMat({ panel: 0.001, seam: 0, rough: 0.6, metal: 0 })); m.rotation.y = 0.8; m.position.y = -3; g.add(m); return g;
    },
    probe: function (Sf, s) {
      var g = grp(Sf, s), it = [];
      it.push({ geo: FP.lathe([[0.01, 3.6], [1.2, 3.4], [1.6, 2.2], [1.4, 1.2], [0.01, 1.1]], 20), color: Sf.id === 'pyre' ? 0x4a3a32 : 0xd8d8d0 });
      for (var l = 0; l < 3; l++) { var a = l / 3 * 6.28; it.push({ geo: FP.strut(new V3(Math.cos(a) * 1.2, 1.6, Math.sin(a) * 1.2), new V3(Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6), 0.08, 6), color: 0x6a6a6a }); }
      it.push({ geo: FP.lathe([[0.1, 0], [0.8, 0.2], [1.3, 0.6], [0.1, 0.1]], 16).rotateX(-0.6).translate(0, 4, 0.4), color: 0xd8d8d0 });
      var m = FP.mesh(it, FP.hullMat({ panel: 2, seam: 0.4, rough: 0.6, metal: 0.4, grime: Sf.id === 'pyre' ? 1 : 0.3 })); if (Sf.id === 'pyre') m.rotation.z = 0.5; g.add(m);
      var l2 = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), FP.glow(0x40ff80, 6)); l2.position.y = 3.7; g.add(l2); Sf.fx.push(function (dt, t) { l2.visible = Math.sin(t * 3) > 0.7; }); return g;
    },
    lavafall: function (Sf, s) {
      var g = grp(Sf, s), it = [], rg = FP.rock(11, { detail: 4, sx: 2.2, sy: 1.1, sz: 1.2, strata: true }); rg.scale(22, 22, 22); rg.translate(0, 4, -30); it.push({ geo: rg, color: 0x1e1a19 });
      g.add(hm(it, { panel: 0.001, seam: 0, rough: 0.85, metal: 0.1 }));
      var fm = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, side: THREE.DoubleSide, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: FP.GLSL_NOISE + 'uniform float uT; varying vec2 vUv; void main(){ float n = fpF(vec3(vUv.x * 6.0, vUv.y * 3.0 + uT * 0.9, 0.0)); float edge = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x); vec3 c = mix(vec3(3.5, 0.9, 0.12), vec3(7.0, 3.5, 0.9), n) * (0.4 + n); gl_FragColor = vec4(c * edge + vec3(0.06, 0.03, 0.02) * (1.0 - edge), 1.0); }' });
      var fall = new THREE.Mesh(new THREE.PlaneGeometry(16, 40, 1, 8), fm); fall.position.set(0, 4, -10); fall.rotation.x = -0.35; g.add(fall);
      var l = new THREE.PointLight(0xff6020, 3, 90, 2); l.position.set(0, 8, -2); g.add(l);
      Sf.fx.push(function (dt, t) { fm.uniforms.uT.value = t; l.intensity = 2.6 + Math.sin(t * 5) * 0.3; }); Sf.colliders.push({ x: s.x, z: s.z - 30, r: 30, h: 30, y: g.position.y }); return g;
    },
    obsidian: function (Sf, s, rng) {
      var g = grp(Sf, s), it = [];
      for (var i = 0; i < 26; i++) { var a = rng() * 6.28, r = rng() * 28, h = 3 + rng() * 12, c = FP.lathe([[0.01, -1], [1 + rng() * 1.2, -1], [0.5, h * 0.7], [0.01, h]], 4); c.rotateZ((rng() - 0.5) * 0.8); c.rotateY(rng() * 3); c.translate(Math.cos(a) * r, Sf.height(s.x + Math.cos(a) * r, s.z + Math.sin(a) * r) - g.position.y, Math.sin(a) * r); it.push({ geo: c, color: 0x0e0c10 }); }
      g.add(FP.mesh(it, FP.hullMat({ panel: 0.001, seam: 0, rough: 0.06, metal: 0.4, flat: true }))); return g;
    },
    vents: function (Sf, s, rng) {
      var g = grp(Sf, s), it = [], vents = [];
      for (var i = 0; i < 7; i++) { var a = rng() * 6.28, r = 6 + rng() * 26, x = Math.cos(a) * r, z = Math.sin(a) * r, y = Sf.height(s.x + x, s.z + z) - g.position.y; var c = FP.lathe([[0.4, 3], [1.2, 2.6], [3, 0.6], [4, -0.6]], 14); c.translate(x, y, z); it.push({ geo: c, color: 0x5a4a2a }); var rim = new THREE.TorusGeometry(0.6, 0.18, 6, 14); rim.rotateX(PI / 2); rim.translate(x, y + 3, z); it.push({ geo: rim, color: 0xffc060, emissive: 1.6 }); vents.push({ x: s.x + x, y: g.position.y + y + 3, z: s.z + z, ph: rng() * 6 }); }
      g.add(hm(it, { panel: 0.001, seam: 0, rough: 0.8, metal: 0.1 }));
      var P = K.Particles(Sf.root, 900, { normal: true });
      Sf.fx.push(function (dt, t) { vents.forEach(function (v) { if (Math.sin(t * 0.9 + v.ph) > 0.2) for (var k = 0; k < 2; k++) P.spawn(v.x, v.y, v.z, (Math.random() - 0.5), 3 + Math.random() * 3, (Math.random() - 0.5), 0x8a7a70, 5, 2.2 + Math.random() * 2, -0.4, 0.3); }); P.update(dt, 700); });
      return g;
    }
  };
})();
