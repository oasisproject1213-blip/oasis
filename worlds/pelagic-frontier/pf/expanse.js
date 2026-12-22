/* =====================================================================================
   PELAGIC FRONTIER · expanse: the bigger frontier.
   - Ostrel, the Drowned City (south-west): streets, a glyph tower, four pylons that open a vault
   - The Leviathan Fall (far north-east): a whale skeleton with a ribcage tunnel and a hoard
   - Current Runs: three timed ring courses for the Wren, with medals
   - The Haven job board: courier, survey, specimen and lost-cargo jobs that pay salvage
   - Captain Merrow's chart: six fragments in bottles that lead to the hoard
   - Pearl clams that refill every day
   - Four more species: Vastback, Glassjelly, Spirecrab, Marrowfeeder

   main.js talks to this through the object PF.buildExpanse returns:
     update(dt,t,p,piloting)  interact(p,piloting) -> {prompt, act}  openBoard()  onPing(p,r) -> marks
     onScan(sp)  marks(p) -> compass marks  journal() -> html
   OC only on unique keys: run-<id>, run-<id>-gold, job-first, jobs-5/15/30, chart-<i>, hoard,
   pylon-<i>, ostrel-vault, pearls-25. Salvage (in-world) is the repeatable reward.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, PF = window.PF, S = PF.SITES, U = OASIS.util, X = K.xf, PI = Math.PI, V3 = THREE.Vector3;
  var tmp = new V3(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P3 = new V3(), SC = new V3(), C = new THREE.Color();

  Object.assign(PF.SPECIES, {
    vastback: { name: 'Vastback', where: 'Open water, circling the frontier', desc: 'A filter-feeder longer than the Haven pier. It sieves the sea for drifting life and never seems to sleep.', oc: 40 },
    glassjelly: { name: 'Glassjelly', where: 'Above the streets of Ostrel', desc: 'Clear as a window until it turns, then it flashes every colour at once. They gather where the old glyph-light still shines.', oc: 15 },
    spirecrab: { name: 'Spirecrab', where: 'The streets of Ostrel', desc: 'Wears a broken piece of the city as a shell. The biggest ones carry whole chimney pots.', oc: 15 },
    marrowfeeder: { name: 'Marrowfeeder', where: 'The Leviathan Fall', desc: 'Feathery red worms that live only on great bones. One fall can feed them for fifty years.', oc: 20 }
  });
  PF.SPECIES_ORDER = Object.keys(PF.SPECIES);

  /* ---------------------------------------------------------------- helpers */
  function box(w, h, d) { return new THREE.BoxGeometry(w, h, d); }
  function cyl(rt, rb, h, seg) { return new THREE.CylinderGeometry(rt, rb, h, seg || 10); }
  function pick(r, a) { return a[Math.floor(r() * a.length)]; }
  function solid(x, y, z, r) { PF.solids.push({ x: x, y: y, z: z, r: r }); }
  var BONE = { tri: { t: 'plaster', s: 1.6, k: 1, g: 1.1 }, roughness: 0.75 };
  function merged(items, op) {
    var groups = {}, g = new THREE.Group();
    items.forEach(function (it) { var k = it.emissive > 0 ? 'glow' : (it.m || op.m || 'plain'); (groups[k] = groups[k] || []).push(it); });
    Object.keys(groups).forEach(function (k) {
      var o = Object.assign({ merged: true, roughness: 0.85 }, op, k === 'bone' ? BONE : PF.PRE[k] || {}); delete o.m;
      var m = new THREE.Mesh(K.merge(groups[k]), PF.mat(o)); m.castShadow = k !== 'glow'; m.receiveShadow = true; g.add(m);
    });
    return g;
  }
  /* K.merge, but parts without an explicit colour keep their own vertex colours */
  function mergeKC(items) {
    var g = K.merge(items), col = g.attributes.color, o = 0;
    items.forEach(function (it) { var src = it.geo.index ? it.geo.toNonIndexed() : it.geo, n = src.attributes.position.count, sc = src.attributes.color; if (sc && it.color == null) for (var i = 0; i < n; i++) col.setXYZ(o + i, sc.getX(i), sc.getY(i), sc.getZ(i)); o += n; });
    return g;
  }
  function displace(g, amt, f, seed) {
    var p = g.attributes.position, v = new V3();
    for (var i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); var n = K.fbm2(v.x * f + seed, v.z * f + v.y * f * 0.7 - seed, 3) - 0.5; v.multiplyScalar(1 + n * amt); p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); return g;
  }
  /* instanced mesh that is culled as one region (centre + radius), not as a single copy */
  function instAt(geo, mat, n, cx, cy, cz, rad) {
    var g = geo.clone(); g.boundingSphere = new THREE.Sphere(new V3(0, 0, 0), rad);
    var m = new THREE.InstancedMesh(g, mat, Math.max(1, n)); m.position.set(cx, cy, cz); m.castShadow = false; m.receiveShadow = true;
    if (OASIS.Kit.instLOD) OASIS.Kit.instLOD(m, { far: 260, dist: 50 });
    m.userData.c = new V3(cx, cy, cz); return m;
  }
  function setInst(m, i, x, y, z, rx, ry, rz, s, sy, sz) {
    E.set(rx || 0, ry || 0, rz || 0); Q.setFromEuler(E); var c = m.userData.c; P3.set(x - c.x, y - c.y, z - c.z); SC.set(s, sy == null ? s : sy, sz == null ? s : sz);
    M4.compose(P3, Q, SC); m.setMatrixAt(i, M4);
  }
  function glowSprite(color, size, op) {
    var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTex(), color: color, transparent: true, opacity: op == null ? 0.7 : op, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(size); return s;
  }

  PF.buildExpanse = function (scene, life, api) {
    var ex = {}, save = api.save, hud = api.hud, r = K.rng(2026);
    save.runs = save.runs || {}; save.jobs = save.jobs || { done: 0, today: {} }; save.charts = save.charts || {}; save.clams = save.clams || {};
    save.pylons = save.pylons || {}; save.day = save.day || 0; save.pearls = save.pearls || 0;
    var regions = [];   // groups hidden when far away
    function region(g, x, z, rad) { regions.push({ g: g, x: x, z: z, r: rad }); scene.add(g); return g; }

    /* ============================================================ OSTREL, the Drowned City */
    var OS = S.ostrel, oy = PF.height(OS.x, OS.z), oYaw = 0.35, oc = Math.cos(oYaw), osn = Math.sin(oYaw);
    function ow(lx, lz) { return { x: OS.x + lx * oc + lz * osn, z: OS.z - lx * osn + lz * oc }; }
    function oh(lx, lz) { var w = ow(lx, lz); return PF.height(w.x, w.z) - oy; }
    var ostrel = new THREE.Group(); ostrel.position.set(OS.x, oy, OS.z); ostrel.rotation.y = oYaw;
    var PYLON_L = [[-62, -50], [62, -50], [-62, 52], [62, 52]];
    (function buildCity() {
      var it = [], STONE = [0xa8a294, 0x958f80, 0xb4ab98, 0x8a8a7e, 0x9e9482, 0xbcb2a0];
      function nearPylon(lx, lz, d) { return PYLON_L.some(function (p) { return Math.hypot(p[0] - lx, p[1] - lz) < d; }); }
      // buildings on a street grid; the avenue (i = 0) and the plaza stay open
      for (var i = -3; i <= 3; i++) for (var j = -3; j <= 3; j++) {
        if (i === 0 || (Math.abs(i) <= 1 && Math.abs(j) <= 1)) continue;
        var lx = i * 22 + (r() - 0.5) * 3, lz = j * 22 + (r() - 0.5) * 3;
        if (nearPylon(lx, lz, 16) || r() < 0.12) continue;
        var w = 8 + r() * 6, d = 8 + r() * 6, h = 6 + r() * 16, gy = oh(lx, lz) - 0.6, col = pick(r, STONE), ruin = r() < 0.3, by = gy;
        var tilt = ruin ? (r() - 0.5) * 0.25 : 0, floors = Math.max(1, Math.floor(h / 4.2));
        if (ruin) h *= 0.55;
        var parts = [];
        parts.push({ geo: box(w, h, d), y: h / 2, color: col });
        parts.push({ geo: box(w + 0.8, 0.7, d + 0.8), y: 0.35, color: 0x7e786c });                          // plinth
        for (var f = 1; f <= floors && f * 4.2 < h; f++) parts.push({ geo: box(w + 0.5, 0.35, d + 0.5), y: f * 4.2, color: 0x8a8478 });   // floor bands
        if (!ruin) parts.push({ geo: box(w + 0.9, 0.6, d + 0.9), y: h + 0.3, color: 0x847e72 });            // cornice
        // arched windows on all four faces
        for (var fl = 0; fl < floors && fl * 4.2 + 3 < h; fl++) for (var side = 0; side < 4; side++) {
          var along = side % 2 ? d : w, nW = Math.max(1, Math.floor(along / 3.2));
          for (var k = 0; k < nW; k++) {
            var off = -along / 2 + (k + 0.5) * along / nW, wy = fl * 4.2 + 2.1, wx, wz, ry = side * PI / 2;
            if (side === 0) { wx = off; wz = d / 2; } else if (side === 1) { wx = w / 2; wz = off; } else if (side === 2) { wx = off; wz = -d / 2; } else { wx = -w / 2; wz = off; }
            var win = new THREE.CylinderGeometry(0.62, 0.62, 0.3, 10, 1, false, 0, PI); win.rotateX(PI / 2); win.rotateZ(PI / 2); win.rotateY(PI / 2);
            parts.push({ geo: X(box(1.24, 1.7, 0.3), 0, 0, 0), x: wx, y: wy - 0.3, z: wz, ry: ry, color: 0x141c1e });
            parts.push({ geo: X(new THREE.CylinderGeometry(0.62, 0.62, 0.3, 10, 1, false, -PI / 2, PI).rotateX(PI / 2), 0, 0, 0), x: wx, y: wy + 0.55, z: wz, ry: ry, color: 0x141c1e });
          }
        }
        var roof = r();
        if (!ruin && roof < 0.3) { var dome = new THREE.SphereGeometry(Math.min(w, d) * 0.42, 18, 10, 0, PI * 2, 0, PI / 2); parts.push({ geo: dome, y: h + 0.6, color: pick(r, [0x5f8a86, 0x6e8c7a, 0xa89a7a]) }); parts.push({ geo: cyl(0.12, 0.2, 3, 6), y: h + 0.6 + Math.min(w, d) * 0.42 + 1.4, color: 0x5a5a50 }); }
        else if (!ruin && roof < 0.55) for (var c4 = 0; c4 < 4; c4++) parts.push({ geo: box(1.2, 1.4, 1.2), x: (c4 % 2 ? 1 : -1) * (w / 2 - 0.6), y: h + 1.3, z: (c4 < 2 ? 1 : -1) * (d / 2 - 0.6), color: col });
        if (ruin) for (var rb = 0; rb < 7; rb++) it.push({ geo: X(box(1 + r() * 2, 0.8 + r() * 1.4, 1 + r() * 2), lx + (r() - 0.5) * (w + 6), gy + 0.5, lz + (r() - 0.5) * (d + 6), r(), r() * 6, r()), color: pick(r, STONE), m: 'stone' });
        var yawB = (r() < 0.2 ? (r() - 0.5) * 0.3 : 0);
        parts.forEach(function (p) {
          var g = p.geo.clone(); if (p.ry) g.rotateY(p.ry); g.translate(p.x || 0, p.y, p.z || 0); g.rotateZ(tilt); g.rotateY(yawB); g.translate(lx, by, lz);
          it.push({ geo: g, color: p.color, m: 'stone' });
        });
        var wp = ow(lx, lz), rad = Math.max(w, d) * 0.62;
        for (var hy = 2; hy < h; hy += rad * 1.4) solid(wp.x, oy + by + hy, wp.z, rad);
      }
      // the avenue arches
      for (var a = -3; a <= 3; a++) {
        if (a === 0 || a === -1 || a === 1) continue;
        var az = a * 22, gy2 = oh(0, az) - 0.4, broken = r() < 0.35;
        it.push({ geo: X(cyl(0.9, 1.1, 9, 12), -6, gy2 + 4.5, az), color: 0xa49e8e, m: 'stone' });
        it.push({ geo: X(cyl(0.9, 1.1, broken ? 4 : 9, 12), 6, gy2 + (broken ? 2 : 4.5), az), color: 0xa49e8e, m: 'stone' });
        if (!broken) it.push({ geo: X(new THREE.TorusGeometry(6, 0.9, 8, 24, PI), 0, gy2 + 9, az), color: 0xb0a898, m: 'stone' });
        else it.push({ geo: X(new THREE.TorusGeometry(6, 0.9, 8, 14, PI * 0.45), 0, gy2 + 9, az, 0, 0, PI * 0.55), color: 0xb0a898, m: 'stone' });
        [-6, 6].forEach(function (sx) { var wp = ow(sx, az); solid(wp.x, oy + gy2 + 3, wp.z, 1.5); solid(wp.x, oy + gy2 + 7, wp.z, 1.5); });
      }
      // paving of the plaza + avenue
      for (var pz = -70; pz <= 70; pz += 4.5) for (var px = -5; px <= 5; px += 4.5) it.push({ geo: X(box(4.3, 0.4, 4.3), px, oh(px, pz) - 0.05, pz, 0, (r() - 0.5) * 0.06, (r() - 0.5) * 0.04), color: pick(r, [0x8e887a, 0x9a9282, 0x847e70]), m: 'stone' });
      for (var q = 0; q < 60; q++) { var qa = r() * 6.28, qd = 8 + r() * 22; it.push({ geo: X(box(4.3, 0.4, 4.3), Math.cos(qa) * qd, oh(Math.cos(qa) * qd, Math.sin(qa) * qd) - 0.05, Math.sin(qa) * qd, (r() - 0.5) * 0.08, r() * 3, (r() - 0.5) * 0.08), color: pick(r, [0x8e887a, 0x9a9282]), m: 'stone' }); }
      // the glyph tower at the south end of the plaza
      var tz = 30, tg = oh(0, tz);
      it.push({ geo: X(box(11, 18, 11), 0, tg + 9, tz), color: 0xa49c8a, m: 'stone' });
      it.push({ geo: X(box(12, 1, 12), 0, tg + 18.5, tz), color: 0x8a8478, m: 'stone' });
      it.push({ geo: X(box(7.5, 15, 7.5), 0, tg + 26, tz), color: 0xaca492, m: 'stone' });
      it.push({ geo: X(cyl(3, 3.6, 10, 16), 0, tg + 38.5, tz), color: 0xb4ac9a, m: 'stone' });
      it.push({ geo: X(new THREE.ConeGeometry(3.4, 7, 16), 0, tg + 47, tz), color: 0x6a8c86, m: 'stone' });
      it.push({ geo: X(new THREE.TorusGeometry(3.3, 0.28, 8, 32).rotateX(PI / 2), 0, tg + 36, tz), color: 0x7ff0d8, emissive: 2.2 });
      it.push({ geo: X(new THREE.TorusGeometry(3.3, 0.2, 8, 32).rotateX(PI / 2), 0, tg + 41, tz), color: 0x7ff0d8, emissive: 1.6 });
      for (var gl = 0; gl < 8; gl++) it.push({ geo: X(box(1.2, 1.6, 0.15), Math.cos(gl * PI / 4) * 5.6, tg + 14, tz + Math.sin(gl * PI / 4) * 5.6, 0, -gl * PI / 4 + PI / 2, 0), color: 0x7ff0d8, emissive: 1.4 });
      var twp = ow(0, tz); for (var th = 4; th < 46; th += 7) solid(twp.x, oy + tg + th, twp.z, th < 18 ? 7.6 : 5.2);
      // the vault: a stepped temple at the north end, door facing the plaza
      var vz = -44, vg = oh(0, vz);
      for (var st = 0; st < 4; st++) it.push({ geo: X(box(34 - st * 7, 4, 26 - st * 5), 0, vg + 2 + st * 4, vz - st * 1.5), color: pick(r, [0x9e9684, 0xa8a090]), m: 'stone' });
      it.push({ geo: X(box(10, 9, 2.2), 0, vg + 4.5, vz + 12.4), color: 0x8a8274, m: 'stone' });     // door frame
      it.push({ geo: X(box(6.4, 1.2, 2.6), 0, vg + 9.4, vz + 12.4), color: 0x7a7266, m: 'stone' });
      it.push({ geo: X(box(5.8, 0.4, 0.3), 0, vg + 8.7, vz + 13.6), color: 0x7ff0d8, emissive: 1.8 });
      for (var sx = -1; sx <= 1; sx += 2) it.push({ geo: X(box(1.6, 7.6, 2.8), sx * 3.9, vg + 3.8, vz + 12.4), color: 0x948c7e, m: 'stone' });
      var vw = ow(0, vz); solid(vw.x, oy + vg + 5, vw.z, 13); solid(vw.x, oy + vg + 12, vw.z - 3, 9);
      var lw = ow(-12, vz + 2), rw = ow(12, vz + 2); solid(lw.x, oy + vg + 4, lw.z, 7); solid(rw.x, oy + vg + 4, rw.z, 7);
      // the glowing alcove behind the door
      it.push({ geo: X(box(5.4, 7, 0.4), 0, vg + 3.6, vz + 9.5), color: 0x3ac8b8, emissive: 1.2 });
      ostrel.add(merged(it, { roughness: 0.9, glow: 2.4, m: 'stone' }));
      // overgrowth: sponges and fans on the city
      var spG = K.merge([{ geo: X(cyl(0.22, 0.3, 1.6, 9).translate(0, 0.8, 0), 0, 0, 0), color: 0xffffff }, { geo: X(cyl(0.18, 0.26, 1.1, 9).translate(0, 0.55, 0), 0.35, 0, 0.1, 0, 0, -0.25), color: 0xffffff }, { geo: X(cyl(0.16, 0.22, 0.8, 9).translate(0, 0.4, 0), -0.3, 0, -0.1, 0, 0, 0.3), color: 0xffffff }]);
      var spList = [];
      for (var sp = 0; sp < 260; sp++) { var sa = r() * 6.28, sd = Math.sqrt(r()) * 95, slx = Math.cos(sa) * sd, slz = Math.sin(sa) * sd; spList.push({ x: slx, y: oh(slx, slz) - 0.1, z: slz, s: 0.6 + r() * 1.4, ry: r() * 6, color: pick(r, [0xe8743a, 0xc84a8a, 0xf0c040, 0x6a7ae0, 0xe85a4a, 0x8ad0a0]) }); }
      var spM = new THREE.InstancedMesh(spG, PF.mat({ merged: true, roughness: 0.85, glow: 0.6, sway: 0.04, tri: { t: 'polyp', s: 3, k: 0.8, local: true } }), spList.length);
      spList.forEach(function (o, i) { E.set(0, o.ry, 0); Q.setFromEuler(E); M4.compose(P3.set(o.x, o.y, o.z), Q, SC.set(o.s, o.s, o.s)); spM.setMatrixAt(i, M4); C.set(o.color); spM.setColorAt(i, C); });
      spM.geometry.boundingSphere = new THREE.Sphere(new V3(), 130); spM.receiveShadow = true; ostrel.add(spM);
    })();
    region(ostrel, OS.x, OS.z, 140);
    // the four pylons + the vault door (own meshes so they can change)
    var pylons = PYLON_L.map(function (p, i) {
      var w = ow(p[0], p[1]), gy = PF.height(w.x, w.z);
      var g = new THREE.Group(); g.position.set(w.x, gy, w.z);
      var body = new THREE.Mesh(K.merge([{ geo: X(cyl(1.6, 2.4, 2, 4), 0, 1, 0, 0, PI / 4, 0), color: 0x8a8476 }, { geo: X(cyl(0.7, 1.5, 15, 4), 0, 9.5, 0, 0, PI / 4, 0), color: 0xa8a090 }, { geo: X(new THREE.ConeGeometry(0.75, 2.2, 4), 0, 18.1, 0, 0, PI / 4, 0), color: 0x948c7e }]),
        PF.mat({ merged: true, roughness: 0.9, tri: { t: 'stone', s: 3, k: 1 } }));
      body.castShadow = true; g.add(body);
      var bandMat = new THREE.MeshBasicMaterial({ color: 0x24383a });
      var band = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.32, 1.4, 4, 1, true), bandMat); band.rotation.y = PI / 4; band.position.y = 7; g.add(band);
      var band2 = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.12, 0.8, 4, 1, true), bandMat); band2.rotation.y = PI / 4; band2.position.y = 11.5; g.add(band2);
      var halo = glowSprite(0x7ff0d8, 14, 0); halo.position.y = 9; g.add(halo);
      region(g, w.x, w.z, 30);
      solid(w.x, gy + 4, w.z, 2.4); solid(w.x, gy + 11, w.z, 1.5);
      return { i: i, g: g, mat: bandMat, halo: halo, pos: new V3(w.x, gy + 3, w.z), lit: !!save.pylons[i] };
    });
    var vz0 = -44, vg0 = oh(0, vz0), door = new THREE.Mesh(box(6.2, 7.6, 1.2), PF.mat({ roughness: 0.9, color: 0x9a9282, tri: { t: 'stone', s: 3, k: 1 } }));
    var dw = ow(0, vz0 + 13.2); door.position.set(dw.x, oy + vg0 + 3.8, dw.z); door.rotation.y = oYaw; door.castShadow = true; scene.add(door);
    var doorSolid = { x: dw.x, y: oy + vg0 + 3.8, z: dw.z, r: 3.4 }; PF.solids.push(doorSolid);
    var crownW = ow(0, vz0 + 10.5), crown = new THREE.Group(); crown.position.set(crownW.x, oy + vg0 + 1.6, crownW.z);
    (function () {
      var ci = [{ geo: X(cyl(0.9, 1.1, 1.2, 16), 0, 0, 0), color: 0x8a8476 }, { geo: X(new THREE.TorusGeometry(0.55, 0.12, 8, 24).rotateX(PI / 2), 0, 1.0, 0), color: 0xffd36e, emissive: 1.2 }];
      for (var k = 0; k < 8; k++) ci.push({ geo: X(new THREE.ConeGeometry(0.09, 0.42, 6), Math.cos(k * PI / 4) * 0.55, 1.28, Math.sin(k * PI / 4) * 0.55), color: 0xffd36e, emissive: 1 });
      crown.add(new THREE.Mesh(K.merge(ci), PF.mat({ merged: true, roughness: 0.3, metalness: 0.6, glow: 2.5 })));
      var gs = glowSprite(0xffd890, 5, 0.6); gs.position.y = 1.1; crown.add(gs);
    })();
    scene.add(crown); crown.visible = !save.vault;
    var doorT = save.vaultOpen ? 1 : 0;
    function doorPose() { door.position.y = oy + vg0 + 3.8 - doorT * 7.4; doorSolid.y = doorT >= 1 ? -9999 : door.position.y; }
    doorPose();

    /* ============================================================ the Leviathan Fall */
    var FS = S.fall, fy = PF.height(FS.x, FS.z), fYaw = -0.6, fc = Math.cos(fYaw), fsn = Math.sin(fYaw);
    function fw(lx, lz) { return { x: FS.x + lx * fc + lz * fsn, z: FS.z - lx * fsn + lz * fc }; }
    function fh(lx, lz) { var w = fw(lx, lz); return PF.height(w.x, w.z) - fy; }
    var fall = new THREE.Group(); fall.position.set(FS.x, fy, FS.z); fall.rotation.y = fYaw;
    var wormSpots = [];
    (function buildFall() {
      var it = [], N = 44, prev = null;
      for (var i = 0; i < N; i++) {
        var t = i / (N - 1), lz = -30 + t * 72, lx = Math.sin(t * 3.4) * 6, ly = fh(lx, lz) + 1.2 - t * 0.5;
        var tx = Math.cos(t * 3.4) * 3.4 * 6 / 72, ang = Math.atan2(tx, 1), rad = 1.25 * (1 - t * 0.72);
        var v = new THREE.CylinderGeometry(rad, rad * 1.05, 1.15, 12); v.rotateX(PI / 2); v.rotateY(ang);
        it.push({ geo: X(v, lx, ly, lz), m: 'bone', color: 0xe4dccb });
        it.push({ geo: X(new THREE.ConeGeometry(rad * 0.35, rad * 2.2, 6), lx, ly + rad * 1.5, lz, -0.3, ang, 0), m: 'bone', color: 0xdcd2bf });
        it.push({ geo: X(box(rad * 4.2, rad * 0.35, rad * 0.5), lx, ly, lz, 0, ang, (i % 2 ? 0.1 : -0.1)), m: 'bone', color: 0xd8cebb });
        // ribs: an arching cage over the front half, some fallen
        if (i >= 3 && i <= 22 && i % 1 === 0) {
          var R = 7.4 - Math.abs(i - 10) * 0.22, fallen = r() < 0.22, arc = fallen ? PI * 0.5 : PI * (0.82 + r() * 0.16);
          var rib = new THREE.TorusGeometry(R, 0.32 * (1 - t * 0.5), 7, 22, arc);
          var start = fallen ? (r() < 0.5 ? 0 : PI * 0.5) : (PI - arc) / 2;
          rib.rotateZ(start); rib.rotateY(ang);
          it.push({ geo: X(rib, lx, ly - 0.4, lz), m: 'bone', color: 0xe8e0cf });
        }
        var wp = fw(lx, lz); solid(wp.x, fy + ly, wp.z, rad + 0.8);
        if (i % 3 === 0) wormSpots.push({ lx: lx, ly: ly, lz: lz, rad: rad });
      }
      // the skull
      var sk = new THREE.SphereGeometry(1, 32, 20); sk.scale(5.2, 3.4, 9.5); displace(sk, 0.14, 0.35, 11);
      var p = sk.attributes.position; for (var k = 0; k < p.count; k++) { var y = p.getY(k); if (y < -1.4) p.setY(k, -1.4 + (y + 1.4) * 0.25); } sk.computeVertexNormals();
      var sz = -38, sg = fh(0, sz);
      it.push({ geo: X(sk, 0, sg + 2.2, sz, 0.08, 0, 0), m: 'bone', color: 0xe8e0d0 });
      [-1, 1].forEach(function (sd) {
        it.push({ geo: X(new THREE.SphereGeometry(1.4, 14, 10), sd * 4.1, sg + 3.2, sz - 2, 0, 0, 0), color: 0x141414 });
        var jaw = new THREE.CylinderGeometry(0.45, 0.75, 22, 10); jaw.rotateX(PI / 2);
        var bp = jaw.attributes.position; for (var q = 0; q < bp.count; q++) { var zz = bp.getZ(q); bp.setX(q, bp.getX(q) + Math.pow((zz + 11) / 22, 2) * sd * -2.4); } jaw.computeVertexNormals();
        it.push({ geo: X(jaw, sd * 5.4, fh(sd * 5.4, sz - 6) + 0.5, sz - 6, 0, sd * 0.16, sd * 0.4), m: 'bone', color: 0xdcd4c2 });
      });
      var skw = fw(0, sz); solid(skw.x, fy + sg + 2.4, skw.z, 5); var skw2 = fw(0, sz - 6); solid(skw2.x, fy + sg + 2, skw2.z, 4.2); var skw3 = fw(0, sz + 5); solid(skw3.x, fy + sg + 2, skw3.z, 4.2);
      // flipper bones fanned on the sand
      [-1, 1].forEach(function (sd) {
        for (var fgi = 0; fgi < 5; fgi++) { var fa = sd * (0.7 + fgi * 0.18), fl = 9 - fgi * 0.8, cx = sd * 6 + Math.sin(fa) * fl * 0.5, cz = -18 + Math.cos(fa) * fl * 0.5; it.push({ geo: X(cyl(0.22, 0.38, fl, 8), cx, fh(cx, cz) + 0.3, cz, PI / 2, fa, 0), m: 'bone', color: 0xd8cfbc }); }
      });
      // the hoard: chests and spilled gold by the skull
      var hx = 9, hz = -42, hg = fh(hx, hz);
      for (var cI = 0; cI < 3; cI++) { var cxx = hx + (cI - 1) * 2.4, czz = hz + (cI % 2) * 1.2; it.push({ geo: X(box(2, 1.3, 1.3), cxx, hg + 0.6, czz, 0, cI * 0.4, (cI - 1) * 0.12), color: 0x6a4a2a, m: 'wood' }); it.push({ geo: X(box(2.06, 0.18, 1.36), cxx, hg + 0.9, czz, 0, cI * 0.4, (cI - 1) * 0.12), color: 0xa88a4a, m: 'metal' }); }
      for (var gI = 0; gI < 60; gI++) { var ga = r() * 6.28, gd = r() * 3.4; it.push({ geo: X(cyl(0.18, 0.18, 0.05, 10), hx + Math.cos(ga) * gd, hg + 0.05 + r() * 0.3, hz + Math.sin(ga) * gd, r() * 1.2, r() * 3, r() * 1.2), color: 0xffcf5a, emissive: 0.35 }); }
      fall.add(merged(it, { roughness: 0.8, glow: 2 }));
      // the marrowfeeder worms on the bones
      var wg = K.merge([{ geo: X(cyl(0.03, 0.05, 0.7, 5), 0, 0.35, 0), color: 0xf0e6d8 }, { geo: X(new THREE.ConeGeometry(0.16, 0.36, 7).rotateX(PI), 0, 0.78, 0), color: 0xe8402a, emissive: 0.8 }]);
      var wl = [];
      wormSpots.forEach(function (s) { for (var n = 0; n < 26; n++) { var a = r() * 6.28, d2 = s.rad * (0.6 + r() * 0.7); wl.push({ x: s.lx + Math.cos(a) * d2, y: s.ly + s.rad * 0.4 + r() * 0.3, z: s.lz + Math.sin(a) * d2 * 0.7, ry: r() * 6, rx: (r() - 0.5) * 0.7, rz: (r() - 0.5) * 0.7, s: 0.6 + r() * 0.9 }); } });
      var wm = new THREE.InstancedMesh(wg, PF.mat({ merged: true, roughness: 0.6, glow: 2.2, sway: 0.22 }), wl.length);
      wl.forEach(function (o, i) { E.set(o.rx, o.ry, o.rz); Q.setFromEuler(E); M4.compose(P3.set(o.x, o.y, o.z), Q, SC.set(o.s, o.s, o.s)); wm.setMatrixAt(i, M4); });
      wm.geometry.boundingSphere = new THREE.Sphere(new V3(), 60); fall.add(wm);
      ex.hoardPos = (function () { var w = fw(hx, hz); return new V3(w.x, fy + hg + 1, w.z); })();
    })();
    region(fall, FS.x, FS.z, 110);
    for (var ws = 0; ws < wormSpots.length; ws += 4) { var wsw = fw(wormSpots[ws].lx, wormSpots[ws].lz); life.targets.push({ sp: 'marrowfeeder', pos: new V3(wsw.x, fy + wormSpots[ws].ly + 1, wsw.z), r: 3 }); }
    var hoardGlow = glowSprite(0xffd36e, 12, 0.0); hoardGlow.position.copy(ex.hoardPos); scene.add(hoardGlow);
    var fallLight = new THREE.PointLight(0xa8e0ff, 1.2, 90, 1.5); fallLight.position.copy(ex.hoardPos); fallLight.position.y += 14; scene.add(fallLight);

    // extra salvage at the new sites (ids x0.. so older saves keep theirs)
    (function () {
      var g = K.merge([{ geo: box(1.1, 0.8, 0.8), color: 0x5a6a5a }, { geo: X(box(1.14, 0.12, 0.84), 0, 0.2, 0), color: 0xffc04a, emissive: 2.6 }, { geo: X(box(0.2, 0.3, 0.86), 0, -0.05, 0), color: 0x2a2a2a }]);
      var mat = PF.mat({ merged: true, roughness: 0.5, metalness: 0.4, glow: 3, tri: { t: 'panel', s: 1.2, k: 0.8 } }), n = 0;
      function add(x, z, v, site) { var y = PF.height(x, z), m = new THREE.Mesh(g, mat); m.position.set(x, y + 0.45, z); m.rotation.set((r() - 0.5) * 0.3, r() * 6, (r() - 0.5) * 0.3); scene.add(m); PF.crates.push({ id: 'x' + (n++), pos: m.position, value: v, site: site, mesh: m, taken: false }); }
      [[-30, 10], [36, -20], [-48, 40], [50, 66], [-20, -66], [70, -10]].forEach(function (q) { var w = ow(q[0], q[1]); add(w.x, w.z, 45, OS.name); });
      [[-12, 0], [14, 20], [-6, 34], [16, -26]].forEach(function (q) { var w = fw(q[0], q[1]); add(w.x, w.z, 60, FS.name); });
    })();
    PF.pois.push({ id: 'ostrel', name: 'Ostrel, the Drowned City', x: OS.x, y: oy + 10, z: OS.z, r: 95, oc: 40, note: 'A whole city, streets and all. Four pylons stand at its corners, dark.' });
    PF.pois.push({ id: 'fall', name: 'The Leviathan Fall', x: FS.x, y: fy + 4, z: FS.z, r: 70, oc: 40, minDepth: 80, note: 'The bones of something enormous. The whole deep comes here to eat.' });

    /* ============================================================ new life */
    // Glassjellies over Ostrel
    var jelly = (function () {
      var bell = new THREE.SphereGeometry(0.5, 16, 10, 0, PI * 2, 0, PI * 0.55); bell.scale(1, 0.8, 1);
      var items = [{ geo: bell, color: 0x9ae8ff, emissive: 0.7 }, { geo: X(new THREE.TorusGeometry(0.42, 0.04, 6, 20).rotateX(PI / 2), 0, 0.05, 0), color: 0xd890ff, emissive: 1.6 }];
      for (var k = 0; k < 6; k++) { var tg = new THREE.CylinderGeometry(0.012, 0.004, 1.6, 4, 6); items.push({ geo: X(tg, Math.cos(k) * 0.3, -0.75, Math.sin(k) * 0.3), color: 0xc8f0ff, emissive: 0.8 }); }
      var g = K.merge(items), n = 90, list = [];
      var m = instAt(g, PF.mat({ merged: true, transparent: true, opacity: 0.55, roughness: 0.15, glow: 2.6, depthWrite: false, side: THREE.DoubleSide, sway: 0.35 }), n, OS.x, oy + 20, OS.z, 120);
      m.renderOrder = 3;
      for (var i = 0; i < n; i++) { var a = r() * 6.28, d = Math.sqrt(r()) * 70; list.push({ x: OS.x + Math.cos(a) * d, y: oy + 10 + r() * 30, z: OS.z + Math.sin(a) * d, ph: r() * 6.28, s: 0.7 + r() * 0.9, vx: (r() - 0.5) * 0.3, vz: (r() - 0.5) * 0.3 }); }
      scene.add(m); regions.push({ g: m, x: OS.x, z: OS.z, r: 140 });
      for (i = 0; i < n; i += 15) life.targets.push({ sp: 'glassjelly', pos: new V3(list[i].x, list[i].y, list[i].z), r: 3, ref: list[i] });
      return { m: m, list: list };
    })();
    // Spirecrabs walking Ostrel's streets
    var crabs = (function () {
      var items = [{ geo: (function () { var b = new THREE.SphereGeometry(0.6, 14, 10); b.scale(1, 0.45, 0.8); return b; })(), color: 0xc8552a },
        { geo: X(new THREE.ConeGeometry(0.42, 1.5, 5), 0, 0.9, -0.05, 0, 0.4, 0.12), color: 0xb0a894 }, { geo: X(box(0.5, 0.4, 0.5), 0.1, 0.35, -0.2, 0.2, 0.3, 0), color: 0x9a9282 }];
      [-1, 1].forEach(function (sd) {
        for (var l = 0; l < 4; l++) { var lz = -0.3 + l * 0.2; items.push({ geo: X(cyl(0.04, 0.03, 0.8, 5), sd * 0.7, -0.05, lz, 0, 0, sd * 1.05), color: 0xd06a3a }); items.push({ geo: X(cyl(0.03, 0.015, 0.6, 5), sd * 1.08, -0.3, lz, 0, 0, sd * 0.2), color: 0xe08a4a }); }
        items.push({ geo: X(new THREE.SphereGeometry(0.22, 10, 8).scale(1, 0.7, 1.4), sd * 0.42, 0.02, 0.72), color: 0xe0602a });
        items.push({ geo: X(new THREE.SphereGeometry(0.06, 6, 5), sd * 0.18, 0.26, 0.5), color: 0x101010 });
      });
      var g = K.merge(items), n = 16, list = [];
      var m = instAt(g, PF.mat({ merged: true, roughness: 0.55, tri: { t: 'scales', s: 2, k: 0.5, local: true } }), n, OS.x, oy, OS.z, 130);
      for (var i = 0; i < n; i++) { var lx = (r() < 0.5 ? 0 : pick(r, [-11, 11, -33, 33])), lz = (r() - 0.5) * 120; list.push({ lx: lx, lz: lz, dir: r() < 0.5 ? 1 : -1, sp: 0.6 + r() * 0.7, s: 0.8 + r() * 0.9, ph: r() * 6, pos: new V3() }); }
      scene.add(m); regions.push({ g: m, x: OS.x, z: OS.z, r: 140 });
      list.forEach(function (c, i) { if (i % 3 === 0) life.targets.push({ sp: 'spirecrab', pos: c.pos, r: 2 }); });
      return { m: m, list: list };
    })();
    // the Vastback: a slow giant that circles the whole frontier
    var vast = (function () {
      var pts = [], L = 30;
      var prof = [[0, -15], [1.2, -14.6], [2.6, -13.2], [3.6, -10.5], [4.1, -6], [4.2, -1], [3.8, 4], [3, 8], [2, 11], [1.1, 13], [0.55, 14.5], [0.4, 15.4]];
      prof.forEach(function (q) { pts.push(new THREE.Vector2(q[0], q[1])); });
      var body = new THREE.LatheGeometry(pts, 40); body.rotateX(-PI / 2); body = body.toNonIndexed();
      var p = body.attributes.position, cols = [];
      for (var i = 0; i < p.count; i++) {
        var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        if (y < 0) p.setY(i, y * 0.72);
        var under = y < -0.6, groove = under && z < 2 && Math.sin(x * 7) > 0.2;
        C.set(under ? (groove ? 0x9aa4a8 : 0xc8d0d0) : 0x2e3c48); if (!under && K.fbm2(x * 0.6, z * 0.4, 2) > 0.62) C.set(0x8a98a0);
        cols.push(C.r, C.g, C.b);
      }
      body.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); body.computeVertexNormals();
      var mat = PF.mat({ vertexColors: true, roughness: 0.55, tri: { t: 'skin', s: 0.5, k: 0.6, local: true }, wiggle: 0.08, wiggleF: 0.7 });
      var g = new THREE.Group(), bm = new THREE.Mesh(body, mat); bm.castShadow = true; g.add(bm);
      var finG = new THREE.SphereGeometry(1, 16, 8); finG.scale(5.2, 0.25, 1.4); finG.translate(4.6, 0, 0);
      var fins = [-1, 1].map(function (sd) { var piv = new THREE.Group(); piv.position.set(sd * 3.4, -1.2, 5); var f = new THREE.Mesh(finG, PF.mat({ color: 0x3a4854, roughness: 0.6 })); f.scale.x = sd; f.castShadow = true; piv.add(f); g.add(piv); return piv; });
      var fluke = new THREE.Mesh((function () { var f = new THREE.SphereGeometry(1, 16, 8); f.scale(5, 0.22, 1.6); return f; })(), PF.mat({ color: 0x2e3c48, roughness: 0.6 }));
      var tail = new THREE.Group(); tail.position.set(0, 0, -14.6); fluke.position.z = -1; tail.add(fluke); g.add(tail);
      scene.add(g);
      var st = { g: g, fins: fins, tail: tail, a: r() * 6.28, cx: 60, cz: -60, R: 430, pos: new V3(), song: 4 };
      life.targets.push({ sp: 'vastback', pos: st.pos, r: 14 });
      return st;
    })();

    /* ============================================================ Current Runs */
    var ringGeo = new THREE.TorusGeometry(4, 0.24, 10, 56);
    function ringMat() {
      return new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(0x7fe8dc) }, uA: { value: 0.3 }, uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec3 vN, vV; varying vec2 vU; void main(){ vU = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform vec3 uC; uniform float uA, uT; varying vec3 vN, vV; varying vec2 vU; void main(){ float f = 0.45 + pow(1.0 - abs(dot(vN, vV)), 2.0); float s = 0.65 + 0.35 * sin(vU.x * 62.83 - uT * 6.0); gl_FragColor = vec4(uC * f * s * uA * 2.0, 1.0); }' });
    }
    function makeCourse(id, name, pts) {
      var rings = [], L = 0;
      pts.forEach(function (q, i) {
        var y = q[1], g = PF.height(q[0], q[2]); y = Math.max(y, g + 4.6); y = Math.min(y, -4.6);
        var m = new THREE.Mesh(ringGeo, ringMat()); m.position.set(q[0], y, q[2]); m.renderOrder = 6; scene.add(m);
        if (i) L += m.position.distanceTo(rings[i - 1].m.position);
        rings.push({ m: m, pos: m.position });
      });
      rings.forEach(function (rg, i) { var nx = rings[Math.min(i + 1, rings.length - 1)].pos, pv = rings[Math.max(i - 1, 0)].pos; tmp.subVectors(nx, pv).normalize(); rg.m.lookAt(tmp.add(rg.pos)); });
      var beacon = glowSprite(0x7fe8dc, 16, 0.5); beacon.position.copy(rings[0].pos); scene.add(beacon);
      var gold = Math.round(L / 9.2), silver = Math.round(L / 7.2), bronze = Math.round(L / 5.4);
      return { id: id, name: name, rings: rings, len: L, medals: [gold, silver, bronze], beacon: beacon };
    }
    var COURSES = [];
    (function () {
      var rs = S.reef, pts = [];
      for (var i = 0; i < 10; i++) { var a = i / 10 * PI * 2 + 0.3, rad = 70 + Math.sin(i * 2.1) * 18, x, z, k = 0; do { x = rs.x + Math.cos(a) * rad; z = rs.z + Math.sin(a) * rad; rad += 6; k++; } while (PF.height(x, z) > -9.5 && k < 14); pts.push([x, -6 - Math.sin(i * 1.7) * 2, z]); }
      pts.push(pts[0].slice()); pts[pts.length - 1][0] += 0.01;
      COURSES.push(makeCourse('reef', 'Lumen Sprint', pts));
      var kp = S.kelp, kpts = [];
      for (i = 0; i < 12; i++) kpts.push([kp.x - 130 + i * 24, -14 - (i % 3) * 4, kp.z + (i % 2 ? 26 : -26) + Math.sin(i) * 8]);
      COURSES.push(makeCourse('kelp', 'Halls Slalom', kpts));
      var hl = S.hole, hpts = [[hl.x + 56, -5, hl.z]];
      for (i = 0; i < 11; i++) { var a2 = i * 0.9; hpts.push([hl.x + Math.cos(a2) * 22, -10 - i * 7.5, hl.z + Math.sin(a2) * 22]); }
      COURSES.push(makeCourse('eye', 'The Plunge', hpts));
    })();
    var run = null, runCool = 0;   // {c, next, t, idle}
    var runEl = document.createElement('div'); runEl.id = 'pf-run'; document.getElementById('pf-hud').appendChild(runEl);
    var jobEl = document.createElement('div'); jobEl.id = 'pf-job'; document.getElementById('pf-hud').appendChild(jobEl);
    function fmt(s) { var m = Math.floor(s / 60), x = s - m * 60; return m + ':' + (x < 10 ? '0' : '') + x.toFixed(1); }
    function medalOf(c, t) { return t <= c.medals[0] ? 0 : t <= c.medals[1] ? 1 : t <= c.medals[2] ? 2 : 3; }
    var MEDAL = ['GOLD', 'SILVER', 'BRONZE', 'FINISHED'], MEDAL_SV = [40, 25, 15, 5];
    function updateRuns(dt, t, p, piloting) {
      COURSES.forEach(function (c) {
        var best = save.runs[c.id], showAll = run && run.c === c;
        c.rings.forEach(function (rg, i) {
          var u = rg.m.material.uniforms; u.uT.value = t;
          if (showAll) { var d = i - run.next; rg.m.visible = d >= 0 && d < 4; u.uC.value.set(d === 0 ? 0xffc46a : 0x7fe8dc); u.uA.value = d === 0 ? 0.9 + Math.sin(t * 6) * 0.15 : 0.35 - d * 0.07; }
          else { rg.m.visible = !run && i === 0 && rg.pos.distanceTo(p) < 380; u.uC.value.set(best != null && medalOf(c, best) === 0 ? 0xffd36e : 0x7fe8dc); u.uA.value = 0.55; }
        });
        c.beacon.visible = !run && piloting && c.rings[0].pos.distanceTo(p) < 380; c.beacon.material.opacity = 0.35 + Math.sin(t * 2) * 0.1;
      });
      runCool = Math.max(0, runCool - dt);
      if (!run) {
        if (!piloting) { runEl.className = ''; return; }
        var near = null; COURSES.forEach(function (c) { if (runCool <= 0 && c.rings[0].pos.distanceTo(p) < 4.6) near = c; });
        if (near) { run = { c: near, next: 1, t: 0, idle: 0 }; K.audio.tone(660, 0.15, { type: 'square', vol: 0.04 }); K.audio.tone(990, 0.3, { type: 'square', vol: 0.04, delay: 0.12 }); hud.center('current run', near.name.toUpperCase(), 1800); }
        var nb = null, nd = 60; COURSES.forEach(function (c) { var d = c.rings[0].pos.distanceTo(p); if (d < nd) { nd = d; nb = c; } });
        if (nb && !run) { runEl.className = 'on'; var b = save.runs[nb.id]; runEl.innerHTML = '<b>' + nb.name.toUpperCase() + '</b><span>Fly through the ring to start · gold ' + fmt(nb.medals[0]) + (b != null ? ' · best ' + fmt(b) : '') + '</span>'; }
        else if (!run) runEl.className = '';
        if (!run) return;
      }
      if (!piloting) { failRun('You left the Wren'); return; }
      run.t += dt; run.idle += dt;
      var c = run.c, rg = c.rings[run.next];
      if (rg.pos.distanceTo(p) < 4.6) {
        run.idle = 0; run.next++; K.audio.tone(520 + run.next * 40, 0.12, { type: 'triangle', vol: 0.06 });
        if (run.next >= c.rings.length) { finishRun(); return; }
      }
      if (run.idle > 35) { failRun('Lost the current'); return; }
      var md = medalOf(c, run.t);
      runEl.className = 'on live'; runEl.innerHTML = '<b>' + c.name.toUpperCase() + ' · ' + fmt(run.t) + '</b><span>ring ' + run.next + ' / ' + (c.rings.length - 1) + ' · ' + (md < 3 ? 'on pace for ' + MEDAL[md].toLowerCase() : 'past bronze') + ' · gold ' + fmt(c.medals[0]) + '</span>';
    }
    function failRun(why) { hud.toast('<b>' + run.c.name + '</b>: ' + why); run = null; runCool = 4; runEl.className = ''; }
    function finishRun() {
      var c = run.c, tm = run.t, md = medalOf(c, tm), prev = save.runs[c.id], prevMd = prev == null ? 4 : medalOf(c, prev);
      run = null; runCool = 6; runEl.className = '';
      hud.center(fmt(tm) + (prev == null || tm < prev ? ' · new best' : ''), c.name.toUpperCase() + ' · ' + MEDAL[md], 3600);
      K.audio.success();
      if (prev == null || tm < prev) save.runs[c.id] = tm;
      if (md < prevMd) { var sv = 0; for (var m = md; m < Math.min(prevMd, 4); m++) sv += MEDAL_SV[Math.min(m, 3)]; save.sv += sv; hud.toast('Run purse: <b>+' + sv + '</b> salvage'); }
      K.oc.earn(10, 'Finished the ' + c.name + ' current run', 'run-' + c.id);
      if (md === 0) K.oc.earn(20, 'Gold on the ' + c.name, 'run-' + c.id + '-gold');
      api.persist();
    }
    ex.runsDone = function () { return COURSES.every(function (c) { return save.runs[c.id] != null; }); };
    ex.COURSES = COURSES;

    /* ============================================================ chart fragments */
    var CHART = [
      { x: -470, z: 232, surf: true, text: '"Day one. The Merrow\'s hold is full and the sea is kind. I am hiding my share where nothing will ever disturb it." (fragment 1 of 6)' },
      { x: -284, z: 376, text: '"The Gull went down with half the crew\'s pay. Not mine. Mine sleeps with something bigger." (fragment 2 of 6)' },
      { x: S.hole.x + 52, z: S.hole.z + 8, text: '"Follow the old bones north and east, past the rock where the gannets nest." (fragment 3 of 6)' },
      { x: 446, z: 392, surf: true, text: '"From Gannet Rock, sail toward the morning star until the sea goes dark below you." (fragment 4 of 6)' },
      { x: S.ostrel.x + 30, z: S.ostrel.z + 58, text: '"The drowned city keeps its own treasures. Mine is plainer, and it is near a skull." (fragment 5 of 6)' },
      { x: S.station.x - 44, z: S.station.z + 36, text: '"A skull as big as a boat, its jaw open on the sand. Look to its right cheek." (fragment 6 of 6)' }
    ];
    var bottleGeo = (function () {
      var pts = [[0, 0], [0.14, 0], [0.16, 0.05], [0.16, 0.36], [0.1, 0.46], [0.055, 0.52], [0.055, 0.62], [0, 0.62]].map(function (q) { return new THREE.Vector2(q[0], q[1]); });
      var g = new THREE.LatheGeometry(pts, 16); g.translate(0, -0.31, 0); g.rotateZ(PI / 2); return g;
    })();
    var glassMat = PF.mat({ color: 0x7ad8a8, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.6, env: 2.4 });
    var paperMat = new THREE.MeshBasicMaterial({ color: 0xffe8b0 });
    CHART.forEach(function (c, i) {
      var g = new THREE.Group(), b = new THREE.Mesh(bottleGeo, glassMat); b.scale.setScalar(1.6); g.add(b);
      var pp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 8).rotateZ(PI / 2), paperMat); pp.scale.setScalar(1.6); g.add(pp);
      var cork = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8).rotateZ(PI / 2), PF.mat({ color: 0x8a6a40, roughness: 0.9 })); cork.position.x = 0.55; g.add(cork);
      var gs = glowSprite(0xffe0a0, 3.2, 0.55); g.add(gs);
      var y = c.surf ? 0 : PF.height(c.x, c.z) + 0.25; g.position.set(c.x, y, c.z); g.rotation.y = r() * 6; scene.add(g);
      c.g = g; c.pos = g.position; c.got = !!save.charts[i]; g.visible = !c.got;
    });
    function chartCount() { return Object.keys(save.charts).length; }
    ex.chartCount = chartCount;

    /* ============================================================ pearl clams */
    var clams = (function () {
      var spots = [], CS = 0.72;
      function around(cx, cz, n, rad, seed) { var rr = K.rng(seed); for (var i = 0; i < n; i++) { for (var k = 0; k < 12; k++) { var a = rr() * 6.28, d = rad * (0.25 + rr() * 0.75), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, y = PF.height(x, z); if (y < -4 && y > -150 && PF.normalY(x, z) > 0.85) { spots.push({ x: x, y: y, z: z, ry: rr() * 6 }); break; } } } }
      around(S.reef.x, S.reef.z, 10, 120, 5); around(S.haven.x + 40, S.haven.z - 60, 5, 60, 6); around(S.ostrel.x, S.ostrel.z, 6, 90, 7); around(S.gate.x, S.gate.z, 4, 60, 8); around(S.gull.x, S.gull.z, 4, 40, 9);
      var shell = new THREE.SphereGeometry(1, 40, 10, 0, PI * 2, 0, PI / 2); shell.scale(1.1, 0.42, 0.8);
      var sp = shell.attributes.position, scol = [];
      for (var i = 0; i < sp.count; i++) {   // fluted, wavy-rimmed giant clam valve
        var x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i), a = Math.atan2(z, x), fl = Math.sin(a * 7), k = 1 + fl * 0.07 * (1 - y / 0.42);
        sp.setX(i, x * k); sp.setZ(i, z * k); sp.setY(i, y + Math.max(0, fl) * 0.05 * (1 - y / 0.42));
        C.set(fl > 0.2 ? 0xe6dcc4 : 0xb8aa90); if (y < 0.05) C.set(0x6a8aa0); scol.push(C.r, C.g, C.b);
      }
      shell.setAttribute('color', new THREE.Float32BufferAttribute(scol, 3)); shell.computeVertexNormals();
      var lower = shell.clone(); lower.rotateX(PI);
      var mantle = new THREE.CylinderGeometry(1.0, 1.0, 0.06, 24); mantle.scale(1, 1, 0.72);
      var baseG = mergeKC([{ geo: lower }, { geo: X(mantle, 0, 0.02, 0), color: 0x2ab4e8, emissive: 1.3 }]);
      var lidG = mergeKC([{ geo: shell.clone().translate(0, 0, 0.8) }]);   // hinge on the back edge
      var mb = PF.mat({ merged: true, roughness: 0.6, glow: 1.6, tri: { t: 'stone', s: 5, k: 0.35, local: true } });
      var base = new THREE.InstancedMesh(baseG, mb, spots.length), lid = new THREE.InstancedMesh(lidG, PF.mat({ merged: true, roughness: 0.6, tri: { t: 'stone', s: 5, k: 0.35, local: true } }), spots.length);
      var pearl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 14, 10), PF.mat({ color: 0xf8f4f0, roughness: 0.12, metalness: 0.2, env: 3 }), spots.length);
      [base, lid, pearl].forEach(function (m) { m.frustumCulled = false; scene.add(m); });
      spots.forEach(function (s, i) { s.id = 'k' + i; s.open = 0.4; s.pos = new V3(s.x, s.y + 0.2, s.z); E.set(0, s.ry, 0); Q.setFromEuler(E); M4.compose(P3.set(s.x, s.y + 0.1, s.z), Q, SC.set(CS, CS, CS)); base.setMatrixAt(i, M4); });
      return { spots: spots, base: base, lid: lid, pearl: pearl };
    })();
    var clamS = 0.72;
    function clamReady(s) { return save.clams[s.id] !== save.day; }
    function updateClams(dt, t, p) {
      var lid = clams.lid, pr = clams.pearl;
      clams.spots.forEach(function (s, i) {
        var near = Math.abs(s.x - p.x) < 260 && Math.abs(s.z - p.z) < 260;
        var target = clamReady(s) ? 0.42 + Math.sin(t * 0.8 + i) * 0.06 : 0.03;
        if (!near && Math.abs(s.open - target) < 0.2) return;
        s.open += (target - s.open) * Math.min(1, dt * 3);
        E.set(-s.open, s.ry, 0, 'YXZ'); Q.setFromEuler(E);
        tmp.set(-0.8 * clamS * Math.sin(s.ry), 0, -0.8 * clamS * Math.cos(s.ry));
        M4.compose(P3.set(s.x + tmp.x, s.y + 0.1, s.z + tmp.z), Q, SC.set(clamS, clamS, clamS)); lid.setMatrixAt(i, M4);
        var k = clamReady(s) ? 1 : 0.001; M4.compose(P3.set(s.x, s.y + 0.18, s.z), Q.identity(), SC.set(k, k, k)); pr.setMatrixAt(i, M4);
      });
      lid.instanceMatrix.needsUpdate = true; pr.instanceMatrix.needsUpdate = true;
    }
    E.order = 'YXZ';

    /* ============================================================ the Haven job board */
    var SURVEY = [['gate', 30], ['maiden', 25], ['vents', 50], ['ostrel', 55], ['station', 30], ['gull', 20], ['fall', 70], ['kelp', 20]];
    var SPEC = ['veilwing', 'mossback', 'reefhound', 'skipback', 'kelpweaver', 'lanternbell', 'sunstripe', 'embertang', 'glassjelly', 'spirecrab', 'cinder'];
    var CARGO = ['reef', 'kelp', 'gate', 'maiden', 'gull', 'palm', 'station'];
    function jobsFor(day) {
      var rr = K.rng(1000 + day * 7), out = [];
      out.push(rr() < 0.5 ? { type: 'courier', id: 'med', to: 'station', title: 'Medical run', text: 'Rush a crate of medicine to Fathom Station.', time: 170, pay: 45 }
                          : { type: 'courier', id: 'oil', to: 'gannet', title: 'Lamp oil', text: 'Take lamp oil out to the keeper at Gannet Rock.', time: 140, pay: 35 });
      var sv = SURVEY[Math.floor(rr() * SURVEY.length)]; out.push({ type: 'survey', id: 'sv-' + sv[0], site: sv[0], title: 'Sonar survey', text: 'Ping the sonar (Q) over ' + S[sv[0]].name + ' for the Haven charts.', pay: sv[1] });
      var spc = SPEC[Math.floor(rr() * SPEC.length)]; out.push({ type: 'specimen', id: 'sp-' + spc, sp: spc, title: 'Fresh scan', text: 'The Haven naturalist wants a fresh scan of a ' + PF.SPECIES[spc].name + '.', pay: 25 });
      var cg = CARGO[Math.floor(rr() * CARGO.length)]; out.push({ type: 'cargo', id: 'cg-' + cg, site: cg, title: 'Lost cargo', text: 'A supply drop sank near ' + S[cg].name + '. Find it and bring it home.', pay: 40, seed: Math.floor(rr() * 1e6) });
      return out;
    }
    var cargoMesh = (function () {
      var g = K.merge([{ geo: box(1.4, 1, 1), color: 0x2a6a8a }, { geo: X(box(1.44, 0.14, 1.04), 0, 0.25, 0), color: 0x7fe8dc, emissive: 2.6 }, { geo: X(cyl(0.04, 0.04, 2.4, 5), 0, 1.6, 0), color: 0x7fe8dc, emissive: 1.5 }]);
      var m = new THREE.Mesh(g, PF.mat({ merged: true, roughness: 0.5, metalness: 0.4, glow: 3, tri: { t: 'panel', s: 1.2, k: 0.8 } })); m.visible = false; scene.add(m);
      var gs = glowSprite(0x7fe8dc, 6, 0.6); gs.position.y = 1.2; m.add(gs); return m;
    })();
    function placeCargo(j) {
      var s = S[j.site], rr = K.rng(j.seed), x, z;
      for (var k = 0; k < 30; k++) { var a = rr() * 6.28, d = 30 + rr() * 60; x = s.x + Math.cos(a) * d; z = s.z + Math.sin(a) * d; if (PF.height(x, z) < -5) break; }
      cargoMesh.position.set(x, PF.height(x, z) + 0.5, z); cargoMesh.visible = !j.carry;
    }
    var job = save.jobs.active || null; if (job && job.type === 'cargo') placeCargo(job);
    function jobTarget() {
      if (!job) return null;
      if (job.type === 'courier') return job.to === 'station' ? PF.docks.filter(function (d) { return d.id !== 'haven'; })[0] || S.station : S.gannet;
      if (job.type === 'survey') return S[job.site];
      if (job.type === 'cargo') return job.carry ? PF.HAVEN_DOCK : cargoMesh.position;
      return null;
    }
    ex.openBoard = function (done) {
      var list = jobsFor(save.day).filter(function (j) { return !save.jobs.today[j.id + '-' + save.day]; });
      var opts = [], acts = [];
      if (job) { opts.push({ label: 'Abandon: ' + job.title }); acts.push(function () { job = null; save.jobs.active = null; cargoMesh.visible = false; hud.toast('Job abandoned'); api.persist(); }); }
      else list.forEach(function (j) { opts.push({ label: j.title + ' · ' + j.pay + ' salvage' + (j.time ? ' · ' + j.time + ' s' : '') + ': ' + j.text }); acts.push(function () { takeJob(j); }); });
      if (!job && !list.length) opts.push({ label: 'Nothing left today. New jobs at dawn.' }), acts.push(null);
      opts.push({ label: 'Back' }); acts.push(null);
      hud.choices('HAVEN JOB BOARD', job ? 'Current job: ' + job.text : 'Pays in salvage. New jobs every morning. Jobs done: ' + save.jobs.done, opts, function (i) { if (i >= 0 && acts[i]) acts[i](); done && done(); });
    };
    function takeJob(j) {
      job = JSON.parse(JSON.stringify(j)); job.day = save.day; job.left = j.time || 0; save.jobs.active = job;
      if (j.type === 'courier') { job.carry = true; hud.toast('Cargo loaded. <b>' + j.time + ' s</b> to deliver'); }
      if (j.type === 'cargo') placeCargo(job);
      hud.objective('JOB · ' + j.title.toUpperCase(), j.text);
      setTimeout(function () { api.showQuest(); }, 6000);
      K.audio.tone(520, 0.12, { type: 'triangle', vol: 0.05 }); api.persist();
    }
    function finishJob(late) {
      var pay = late ? Math.round(job.pay * 0.5) : job.pay;
      save.sv += pay; save.jobs.done++; save.jobs.today[job.id + '-' + job.day] = 1;
      hud.center(late ? 'delivered late · half pay' : 'job done', job.title.toUpperCase() + ' · +' + pay + ' SALVAGE', 3200); K.audio.success();
      K.oc.earn(10, 'First Haven job in PELAGIC FRONTIER', 'job-first');
      [[5, 20], [15, 40], [30, 60]].forEach(function (q) { if (save.jobs.done >= q[0]) K.oc.earn(q[1], q[0] + ' Haven jobs done', 'jobs-' + q[0]); });
      job = null; save.jobs.active = null; cargoMesh.visible = false; api.persist();
    }
    function updateJob(dt, p, piloting) {
      if (!job) { jobEl.className = ''; return; }
      if (job.type === 'courier') {
        job.left -= dt;
        var tg = jobTarget(), d = Math.hypot(tg.x - p.x, tg.z - p.z);
        if (job.to === 'station' ? p.distanceTo(tmp.set(tg.x, tg.y || PF.height(tg.x, tg.z) + 4, tg.z)) < (tg.r || 10) + 8 : d < 75 && p.y > -4) finishJob(job.left < 0);
      }
      if (job && job.type === 'cargo' && job.carry && p.distanceTo(tmp.set(PF.HAVEN_DOCK.x, 0, PF.HAVEN_DOCK.z - 12)) < 22) finishJob(false);
      if (!job) { jobEl.className = ''; return; }
      jobEl.className = 'on'; jobEl.innerHTML = '<b>JOB · ' + job.title.toUpperCase() + '</b><span>' + U.esc(job.text) + (job.type === 'courier' ? ' · ' + (job.left > 0 ? Math.ceil(job.left) + ' s' : 'late') : '') + (job.type === 'cargo' && job.carry ? ' · cargo aboard, head home' : '') + '</span>';
    }

    /* ============================================================ interaction hooks */
    ex.interact = function (p, piloting) {
      var reach = piloting ? 6.5 : 3.4, best = null;
      function offer(d, prompt, act) { if (d < reach && (!best || d < best.d)) best = { d: d, prompt: prompt, act: act }; }
      CHART.forEach(function (c, i) { if (c.got) return; offer(c.pos.distanceTo(p) - (c.surf ? 1.5 : 0), '<kbd>E</kbd> Pick up the bottle', function () { takeChart(c, i); }); });
      clams.spots.forEach(function (s) { if (!clamReady(s)) return; var d = s.pos.distanceTo(p); if (d < reach + 1) offer(d, '<kbd>E</kbd> Take the pearl', function () { takePearl(s); }); });
      pylons.forEach(function (py) { if (py.lit) return; var d = Math.hypot(py.pos.x - p.x, py.pos.z - p.z); if (d < reach + 2.5 && p.y < py.pos.y + 14) offer(d - 2.5, '<kbd>E</kbd> Wake the pylon', function () { wakePylon(py); }); });
      if (doorT >= 1 && !save.vault) offer(crown.position.distanceTo(p) - 1, '<kbd>E</kbd> Take the Crown of Ostrel', takeCrown);
      if (job && job.type === 'cargo' && !job.carry && cargoMesh.visible) offer(cargoMesh.position.distanceTo(p), '<kbd>E</kbd> Hook the lost cargo', function () { job.carry = true; cargoMesh.visible = false; hud.toast('Cargo aboard. Bring it to the <b>Haven dock</b>'); api.bubble(cargoMesh.position, 30, 1.2); api.persist(); });
      var hd = ex.hoardPos.distanceTo(p);
      if (!save.hoard && hd < reach + 2) offer(hd - 2, chartCount() >= CHART.length ? '<kbd>E</kbd> Open Captain Merrow\'s hoard' : 'Sealed chests. Captain Merrow\'s chart (' + chartCount() + ' / 6) will tell you more', chartCount() >= CHART.length ? openHoard : null);
      return best;
    };
    function takeChart(c, i) {
      c.got = true; c.g.visible = false; save.charts[i] = 1; api.bubble(c.pos, 16, 0.8);
      K.audio.tone(740, 0.2, { type: 'sine', vol: 0.05 }); K.audio.tone(1110, 0.35, { type: 'sine', vol: 0.04, delay: 0.12 });
      hud.center('chart fragment ' + chartCount() + ' / 6', 'CAPTAIN MERROW\'S CHART', 2600);
      setTimeout(function () { hud.toast(U.esc(c.text)); }, 900);
      K.oc.earn(3, 'Found a chart fragment', 'chart-' + i);
      if (chartCount() >= CHART.length) setTimeout(function () { hud.toast('The chart is whole. The hoard lies at <b>the Leviathan Fall</b>, far to the north-east'); }, 5200);
      api.persist();
    }
    function takePearl(s) {
      save.clams[s.id] = save.day; save.pearls++;
      var black = Math.random() < 0.12, v = black ? 30 : 4 + Math.floor(Math.random() * 9);
      save.sv += v; api.bubble(s.pos, 14, 0.5);
      K.audio.tone(black ? 1320 : 990, 0.25, { type: 'sine', vol: 0.05 });
      hud.toast((black ? 'A <b>black pearl</b>! ' : 'Pearl: ') + '+' + v + ' salvage');
      if (save.pearls >= 25) K.oc.earn(15, 'Collected 25 pearls', 'pearls-25');
      api.persist();
    }
    function wakePylon(py) {
      py.lit = true; save.pylons[py.i] = 1;
      K.audio.tone(220, 1.6, { type: 'sine', vol: 0.07, slide: 330 }); K.audio.tone(440, 1.8, { type: 'triangle', vol: 0.04, delay: 0.3 });
      var n = pylons.filter(function (x) { return x.lit; }).length;
      hud.center(n + ' of 4 pylons awake', 'OSTREL STIRS', 2600);
      K.oc.earn(5, 'Woke an Ostrel pylon', 'pylon-' + py.i);
      if (n >= 4) { save.vaultOpen = 1; setTimeout(function () { hud.toast('A deep grinding from the north of the city. <b>The vault is open</b>'); K.audio.thud(1); api.shake(1.2); }, 2400); }
      api.persist();
    }
    function takeCrown() {
      save.vault = 1; crown.visible = false; save.sv += 150; api.bubble(crown.position, 40, 1.5);
      hud.center('+150 salvage', 'THE CROWN OF OSTREL', 4000); K.audio.success();
      K.oc.earn(60, 'Opened the vault of Ostrel', 'ostrel-vault'); api.persist();
    }
    function openHoard() {
      save.hoard = 1; save.sv += 250; api.bubble(ex.hoardPos, 60, 2.5);
      hud.center('+250 salvage', 'MERROW\'S HOARD', 4200); K.audio.success();
      K.oc.earn(80, 'Found Captain Merrow\'s hoard', 'hoard'); api.persist();
    }
    ex.onPing = function (p, R) {
      var marks = [];
      pylons.forEach(function (py) { if (!py.lit && py.pos.distanceTo(p) < R * 1.4) marks.push({ x: py.pos.x, z: py.pos.z, c: '#7ff0d8', l: 'PYLON ' + Math.round(py.pos.distanceTo(p)) + 'm', ttl: 25 }); });
      CHART.forEach(function (c) { if (!c.got && c.pos.distanceTo(p) < R) marks.push({ x: c.pos.x, z: c.pos.z, c: '#ffe0a0', l: 'BOTTLE ' + Math.round(c.pos.distanceTo(p)) + 'm', ttl: 25 }); });
      var nc = 0; clams.spots.forEach(function (s) { if (clamReady(s) && s.pos.distanceTo(p) < R * 0.5) nc++; });
      if (nc) marks.clams = nc;
      if (job && job.type === 'survey') { var s = S[job.site]; if (Math.hypot(s.x - p.x, s.z - p.z) < 90) setTimeout(function () { finishJob(false); }, 1400); }
      return marks;
    };
    ex.onScan = function (sp) { if (job && job.type === 'specimen' && job.sp === sp) setTimeout(function () { finishJob(false); }, 800); };
    ex.marks = function (p) {
      var m = [], tg = jobTarget();
      if (tg) m.push({ x: tg.x, z: tg.z, c: '#9ad8ff', l: 'JOB ' + Math.round(Math.hypot(tg.x - p.x, tg.z - p.z)) + 'm' });
      if (run) { var rp = run.c.rings[run.next].pos; m.push({ x: rp.x, z: rp.z, c: '#ffc46a', l: 'RING' }); }
      if (chartCount() >= CHART.length && !save.hoard) m.push({ x: ex.hoardPos.x, z: ex.hoardPos.z, c: '#ffd36e', l: 'HOARD ' + Math.round(Math.hypot(ex.hoardPos.x - p.x, ex.hoardPos.z - p.z)) + 'm' });
      if (save.found.ostrel && !save.vault && Math.hypot(OS.x - p.x, OS.z - p.z) < 220) pylons.forEach(function (py) { if (!py.lit) m.push({ x: py.pos.x, z: py.pos.z, c: '#7ff0d8', l: 'PYLON' }); });
      if (save.vaultOpen && !save.vault && Math.hypot(OS.x - p.x, OS.z - p.z) < 220) m.push({ x: crown.position.x, z: crown.position.z, c: '#ffd36e', l: 'VAULT' });
      return m;
    };
    ex.pylonsLit = function () { return pylons.filter(function (x) { return x.lit; }).length; };
    ex.journal = function () {
      var runs = COURSES.map(function (c) { var b = save.runs[c.id]; return '<li>' + c.name + '<span>' + (b == null ? 'gold ' + fmt(c.medals[0]) : fmt(b) + ' · ' + MEDAL[medalOf(c, b)].toLowerCase()) + '</span></li>'; }).join('');
      return '<h4>ACTIVITIES</h4><ul class="ups">' + runs +
        '<li>Haven jobs done<span>' + save.jobs.done + '</span></li>' +
        '<li>Merrow\'s chart<span>' + chartCount() + ' / 6' + (save.hoard ? ' · hoard found' : '') + '</span></li>' +
        '<li>Ostrel pylons<span>' + ex.pylonsLit() + ' / 4' + (save.vault ? ' · crown taken' : '') + '</span></li>' +
        '<li>Pearls<span>' + save.pearls + '</span></li></ul>';
    };

    /* ============================================================ frame */
    var lastTod = PF.env.tod, songT = 6;
    ex.update = function (dt, t, p, piloting, camPos) {
      if (PF.env.tod < lastTod - 12) { save.day++; hud.toast('A new day: the clams have refilled and the job board has new work'); }
      lastTod = PF.env.tod;
      regions.forEach(function (rg) { rg.g.visible = Math.hypot(rg.x - camPos.x, rg.z - camPos.z) < 520 + rg.r; });
      // pylons glow when awake
      pylons.forEach(function (py) { var on = py.lit; py.mat.color.setHex(on ? 0x7ff0d8 : 0x24383a); py.halo.material.opacity = on ? 0.45 + Math.sin(t * 2 + py.i) * 0.12 : 0; });
      if (save.vaultOpen && doorT < 1) { doorT = Math.min(1, doorT + dt * 0.22); doorPose(); if (Math.random() < 0.3) api.bubble(door.position, 2, 6); }
      crown.rotation.y += dt * 0.6;
      // hoard + bottle glints
      hoardGlow.material.opacity = !save.hoard && chartCount() >= CHART.length ? 0.5 + Math.sin(t * 3) * 0.15 : 0;
      fallLight.intensity = !save.hoard && chartCount() >= CHART.length ? 2.2 : 1.2;
      CHART.forEach(function (c, i) { if (c.got) return; if (c.surf) { c.g.position.y = PF.waveH(c.x, c.z, t) + 0.05; c.g.rotation.z = Math.sin(t * 1.3 + i) * 0.25; } else c.g.rotation.z = Math.sin(t * 0.6 + i) * 0.08; });
      // glassjellies
      var jm = jelly.m; if (jm.visible) { jelly.list.forEach(function (j, i) {
        var pulse = Math.sin(t * 1.8 + j.ph); j.y += (0.12 + Math.max(0, pulse) * 0.25) * dt - 0.08 * dt; j.x += j.vx * dt; j.z += j.vz * dt;
        if (j.y > oy + 44) j.y = oy + 8; if (Math.hypot(j.x - OS.x, j.z - OS.z) > 80) { j.vx = (OS.x - j.x) * 0.004; j.vz = (OS.z - j.z) * 0.004; }
        setInst(jm, i, j.x, j.y, j.z, Math.sin(t * 0.5 + j.ph) * 0.15, j.ph, 0, j.s * (1 + pulse * 0.12), j.s * (1 - pulse * 0.1), j.s * (1 + pulse * 0.12));
      }); jm.instanceMatrix.needsUpdate = true; life.targets.forEach(function (tg) { if (tg.ref) tg.pos.set(tg.ref.x, tg.ref.y, tg.ref.z); }); }
      // spirecrabs
      var cm = crabs.m; if (cm.visible) { crabs.list.forEach(function (c, i) {
        c.lz += c.dir * c.sp * dt; if (Math.abs(c.lz) > 66) c.dir *= -1;
        var w = ow(c.lx, c.lz), y = PF.height(w.x, w.z) + 0.3 * c.s; c.pos.set(w.x, y, w.z);
        var ry = oYaw + (c.dir > 0 ? 0 : PI) + PI / 2 + Math.sin(t * 0.7 + c.ph) * 0.3;
        setInst(cm, i, w.x, y + Math.abs(Math.sin(t * 9 * c.sp + c.ph)) * 0.05, w.z, 0, ry, Math.sin(t * 9 * c.sp + c.ph) * 0.06, c.s);
      }); cm.instanceMatrix.needsUpdate = true; }
      // the Vastback
      var V = vast; V.a += dt * 2.2 / V.R;
      var vx = V.cx + Math.cos(V.a) * V.R, vz = V.cz + Math.sin(V.a) * V.R, gy = PF.height(vx, vz), vy = Math.min(-9, Math.max(-24 + Math.sin(V.a * 5) * 6, gy + 12));
      V.pos.set(vx, V.g.position.y ? K.damp(V.g.position.y, vy, 0.6, dt) : vy, vz); V.g.position.copy(V.pos);
      V.g.rotation.set(Math.sin(t * 0.3) * 0.04, Math.atan2(-Math.sin(V.a), Math.cos(V.a)) + PI, Math.sin(t * 0.25) * 0.05, 'YXZ');
      V.fins.forEach(function (f, i) { f.rotation.z = (i ? -1 : 1) * (0.18 + Math.sin(t * 0.7) * 0.22); });
      V.tail.rotation.x = Math.sin(t * 0.7) * 0.28;
      songT -= dt; if (songT < 0) { songT = 14 + Math.random() * 8; var dv = V.pos.distanceTo(p); if (dv < 220) { var vol = 0.06 * (1 - dv / 220); K.audio.tone(98, 2.6, { type: 'sine', vol: vol, slide: 82 }); K.audio.tone(147, 2.2, { type: 'sine', vol: vol * 0.6, delay: 1.6, slide: 196 }); } }
      updateRuns(dt, t, p, piloting);
      updateJob(dt, p, piloting);
      updateClams(dt, t, p);
    };
    ex.vast = vast; ex.pylons = pylons; ex.CHART = CHART; ex.clams = clams;
    return ex;
  };
})();
