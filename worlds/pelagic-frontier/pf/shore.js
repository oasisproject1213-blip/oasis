/* =====================================================================================
   PELAGIC FRONTIER · shore: what the tide and the wind left on the islands. Reef rock and boulders along the waterline,
   weathered trees, ferns, scrub and grass on the high ground, driftwood and shells on the sand, and the clutter of a
   working harbour on the decks of Saltmere Haven. Everything comes from props.js (scanned models).
     PF.buildShore()   runs last: it keeps clear of docks, decks, houses, paths and everything in PF.Garden.clear
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, PF = window.PF, S = PF.SITES, PI = Math.PI;
  function pick(r, a) { return a[Math.floor(r() * a.length)]; }
  /* is this spot free? pad: metres kept around decks and docks */
  function free(x, z, pad) {
    var i, q; for (i = 0; i < PF.platforms.length; i++) { q = PF.platforms[i]; var dx = x - q.x, dz = z - q.z; if (Math.abs(dx * q.c - dz * q.s) < q.hw + pad && Math.abs(dx * q.s + dz * q.c) < q.hd + pad) return false; }
    for (i = 0; i < PF.docks.length; i++) { q = PF.docks[i]; if (Math.hypot(q.x - x, q.z - z) < q.r + 12 + pad) return false; }
    q = PF.Garden.clear || []; for (i = 0; i < q.length; i++) if (Math.hypot(q[i].x - x, q[i].z - z) < (q[i].rad || 2) + pad + 1.5) return false;
    return (PF.shoreClear || []).every(function (c) { return Math.hypot(c.x - x, c.z - z) > c.r + pad; });
  }
  PF.buildShore = function () {
    var r = K.rng(90210), L = {}, H = PF.height, i, k; function put(n, it) { (L[n] = L[n] || []).push(it); }
    function solid(x, y, z, rad) { PF.solids.push({ x: x, y: y, z: z, r: rad }); }
    var isles = PF.ISLES.map(function (I) { return { x: I.x, z: I.z, r: I.r, rock: I.rock }; }).concat([{ x: S.haven.x, z: S.haven.z, r: 118, ring: true }]);
    isles.forEach(function (I, n) {
      var a, d, x, z, h, m = I.r * 2 * PI;
      // rock at the waterline: in stretches, so there is open beach between them
      for (i = 0; i < m * (I.rock ? 0.5 : 0.34); i++) {
        a = r() * PI * 2; if (!I.rock && K.noise2(Math.cos(a) * 2.1 + n * 9, Math.sin(a) * 2.1) < 0.52) continue;
        if (I.ring) { if (Math.abs(PF.angDiff(a, 0)) < 0.62) continue; d = 92 + 14 + r() * 26; } else { for (d = I.r * 0.35; d < I.r * 2 && H(I.x + Math.cos(a) * d, I.z + Math.sin(a) * d) > 0.4; d += 1.5); d += (r() - 0.35) * 9; }
        x = I.x + Math.cos(a) * d; z = I.z + Math.sin(a) * d; h = H(x, z); if (h > 1.6 || h < -3.4) continue;
        var big = r() < 0.36, s = big ? 1.1 + r() * 1.5 : 0.7 + Math.pow(r(), 2) * 2.0, nm = big ? pick(r, ['skerry1', 'skerry2', 'skerry3', 'skerry1', 'stone1']) : pick(r, ['boulder2', 'boulder3', 'boulder4', 'boulder5', 'boulder6', 'stone3', 'stone5']), w = PF.Props.info(nm), rad = Math.max(w.sz[0], w.sz[2]) / 2 * s;
        if (!free(x, z, rad)) continue; put(nm, { x: x, y: h - 0.22 * s, z: z, ry: r() * 6.28, rx: (r() - 0.5) * 0.16, rz: (r() - 0.5) * 0.16, s: s, color: nm === 'boulder4' || nm === 'boulder3' ? 0xa8b4c4 : pick(r, [0xffffff, 0xf0ece6, 0xe2e4e6]) });
        if (s * w.sz[1] > 1.2) solid(x, h + 0.2, z, Math.min(rad * 0.62, 2.8));
      }
      // driftwood along the last high tide, shells below it
      for (i = 0; i < I.r * (I.rock ? 0 : 0.9); i++) { a = r() * PI * 2; d = I.ring ? 60 + r() * 70 : I.r * (0.4 + r() * 1.2); x = I.x + Math.cos(a) * d; z = I.z + Math.sin(a) * d; h = H(x, z); if (h < 0.45 || h > 1.5 || PF.normalY(x, z) < 0.86) continue; if (r() < 0.16 && free(x, z, 2)) put(r() < 0.75 ? 'log' : 'roots', { x: x, y: h - 0.12, z: z, ry: r() * 6.28, s: 0.6 + r() * 0.7, color: 0xe8e2d8 }); else if (free(x, z, 0.3)) put('shell', { x: x, y: h - 0.01, z: z, ry: r() * 6.28, rz: r() < 0.4 ? 2.6 : 0, s: 1 + r() * 0.9 }); }
      // the green part of the island
      if (I.rock) return;
      var spread = I.ring ? 118 : I.r * 1.15, area = spread * spread;
      for (i = 0; i < area * 0.55; i++) {
        a = r() * PI * 2; d = Math.sqrt(r()) * spread; x = I.x + Math.cos(a) * d; z = I.z + Math.sin(a) * d; h = H(x, z); if (h < 1.55 || PF.normalY(x, z) < 0.78) continue;
        var cl = K.fbm2(x * 0.045 + 3, z * 0.045, 3), q = r(), col = pick(r, [0xffffff, 0xf4f8e8, 0xe8f0d8, 0xfff6e0]);
        if (q < 0.0125 * (cl > 0.5 ? 1.8 : 0.4) && h > 2.3 && free(x, z, 2.6)) { var t = pick(r, ['tree1', 'tree1', 'tree2', 'tree3']), ts = 0.95 + r() * 0.75; put(t, { x: x, y: h - 0.12, z: z, ry: r() * 6.28, s: ts, color: col }); solid(x, h + 0.8, z, 0.5); }
        else if (q < 0.10 * (cl > 0.46 ? 1.4 : 0.35) && free(x, z, 0.8)) put(pick(r, ['bush3', 'bush3', 'bush1', 'bush2']), { x: x, y: h - 0.05, z: z, ry: r() * 6.28, s: 0.9 + r() * 0.9, color: col });
        else if (q < 0.19 && cl > 0.5 && free(x, z, 0.5)) put(pick(r, ['fern1', 'fern2']), { x: x, y: h - 0.04, z: z, ry: r() * 6.28, s: 0.7 + r() * 0.8, color: col });
        else if (cl > 0.36 + r() * 0.2 && free(x, z, 0.1)) put(pick(r, ['grass1', 'grass3', 'grass3', 'grass2']), { x: x, y: h - 0.03, z: z, ry: r() * 6.28, s: 0.9 + r() * 1.0, color: col });
      }
    });
    harbour(r, put); (PF.loose || []).forEach(function (q) { put(q.n, q); });
    var FAR = { shell: 60, grass1: 70, grass2: 60, grass3: 70, fern1: 150, fern2: 150, bush1: 130, bush2: 130, bush3: 260 };
    for (k in L) PF.Props.put(k, L[k], { far: FAR[k], cast: !/grass|shell/.test(k) });
    PF.shoreCount = Object.keys(L).map(function (q) { return q + ' ' + L[q].length; }).join(', ');
  };

  /* barrels, crates, fish tubs, buckets, baskets, lifebuoys and lanterns where people would leave them */
  function harbour(r, put) {
    var kinds = ['barrel', 'crate', 'crate2', 'tub', 'bucket', 'basket', 'keg', 'lantern'];
    (PF.havenHouses || []).forEach(function (h, i) {
      var yaw = -Math.atan2(h.z - S.haven.z, h.x - S.haven.x) + PI / 2, c = Math.cos(yaw), s = Math.sin(yaw);
      function at(lx, lz, n, o) { put(n, Object.assign({ x: h.x + lx * c + lz * s, y: h.y, z: h.z - lx * s + lz * c, ry: r() * 6.28, s: 1 }, o)); }
      for (var k = 0; k < 4; k++) at((k < 2 ? -1 : 1) * (2.7 + r() * 0.35), (k % 2 ? -1 : 1) * (0.8 + r() * 1.7), pick(r, kinds), {});
      if (i % 2) { at(2.9, -0.2, 'crate', { ry: yaw }); at(2.9, -0.2, 'tub', { y: h.y + 0.36, ry: yaw + 0.3 }); }
    });
    for (var i = 0; i < 4; i++) { var ax = PF.MARKET.x - 8 + i * 5.2, az = PF.MARKET.z + 6, ah = PF.height(ax, az); [['basket', -1.2, 0.95, 0.35], ['tub', 0.9, 0.95, 0.3], ['basket', -0.2, 0.95, 0.4], ['crate', -2.3, 0, 0.8], ['tub', 2.35, 0, 0.5], ['barrel', 2.4, 0, -0.7]].forEach(function (q, k) { if ((k + i) % 6 === 5) return; var X0 = ax + q[1], Z0 = az + q[3]; put(q[0], { x: X0, y: (q[2] ? ah : PF.height(X0, Z0)) + q[2], z: Z0, ry: r() * 6, s: q[2] ? 0.8 : 1 }); }); }
    var D = PF.HAVEN_DOCK, y = 2.45, x0 = D.x - 8, z0 = D.z - 14;
    [[-4.0, -5.6, 'crate'], [-4.0, -4.7, 'crate2'], [-3.9, -5.5, 'tub', 0.37], [-2.7, -6.1, 'barrel'], [-1.9, -6.6, 'barrel'], [-2.3, -5.4, 'keg'], [-4.2, 2.2, 'tub'], [-4.2, 2.9, 'tub'], [-4.2, 2.5, 'tub', 0.3], [-3.4, 3.4, 'basket'], [2.9, 6.6, 'barrel'], [3.6, 5.9, 'bucket'], [-4.3, 6.9, 'crate2'], [3.9, -6.9, 'lantern'], [-4.4, 0.6, 'bucket']].forEach(function (q) { put(q[2], { x: x0 + q[0], y: y + (q[3] || 0), z: z0 + q[1], ry: r() * 0.8 + (q[1] > 0 ? 1 : 0), s: 1 }); });
  }

  /* tall ships lying at anchor: off Saltmere Haven, off Palmcrest, and the raiders' prize at Crow's Rest */
  var tall = [];
  PF.buildTallShips = function (scene) {
    [['galleon', 128, 142, 0.9, -2.6, 0], ['fluyt', -402, 332, 2.3, -1.9, 0], ['pinnace', -640, -140, 0.5, -2.3, 1]].forEach(function (q) {
      var lv = PF.Props.levels(q[0]), I = PF.Props.info(q[0]), m = PF.Props.mesh(q[0]), long = I.sz[0] > I.sz[2] ? 0 : 2, half = I.sz[long] / 2, wide = I.sz[2 - long] / 2, yaw = q[3];
      m.position.set(q[1], q[4], q[2]); m.rotation.order = 'YXZ'; scene.add(m); tall.push({ m: m, lv: lv, x: q[1], y: q[4], z: q[2], yaw: yaw, r: half, long: long, ph: q[1] });
      for (var i = -3; i <= 3; i++) { var f = i / 3 * half * 0.68, dx = long ? Math.sin(yaw) * f : Math.cos(yaw) * f, dz = long ? Math.cos(yaw) * f : -Math.sin(yaw) * f; PF.solids.push({ x: q[1] + dx, y: 0.6, z: q[2] + dz, r: Math.min(3.6, half * 0.24) }); }
      // the anchor cable, from the bow down to the sand
      var e = half * 0.66 * (long ? -1 : 1), ax = q[1] + (long ? Math.sin(yaw) : Math.cos(yaw)) * e, az = q[2] + (long ? Math.cos(yaw) : -Math.sin(yaw)) * e, bx = q[1] + (ax - q[1]) * 1.9, bz = q[2] + (az - q[2]) * 1.9, by = PF.height(bx, bz);
      var cur = new THREE.QuadraticBezierCurve3(new THREE.Vector3(ax, 2.9, az), new THREE.Vector3((ax + bx) / 2, by * 0.6, (az + bz) / 2), new THREE.Vector3(bx, by, bz)); scene.add(new THREE.Mesh(new THREE.TubeGeometry(cur, 24, 0.07, 6), PF.mat({ color: 0x8a7a60, roughness: 0.95 })));
    });
  };
  PF.updateTallShips = function (t, cam) {
    tall.forEach(function (s) {
      var d = Math.hypot(cam.x - s.x, cam.z - s.z), k = d < 120 ? 0 : d < 420 ? 1 : 2, g = s.lv[Math.min(k, s.lv.length - 1)]; if (s.m.geometry !== g) s.m.geometry = g; if (d > 900) return;
      var c = Math.cos(s.yaw), n = Math.sin(s.yaw), a = s.r * 0.7, fx = s.long ? n : c, fz = s.long ? c : -n, h0 = PF.waveH(s.x + fx * a, s.z + fz * a, t), h1 = PF.waveH(s.x - fx * a, s.z - fz * a, t), p = (h0 - h1) / (2 * a) * 0.6, r = Math.sin(t * 0.55 + s.ph) * 0.018 + (h0 + h1) * 0.012;
      s.m.position.y = s.y + (h0 + h1) * 0.3; if (s.long) s.m.rotation.set(-p, s.yaw, r); else s.m.rotation.set(r, s.yaw, p);
    });
  };
})();
