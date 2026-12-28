/* =====================================================================================
   PELAGIC FRONTIER · places: the hero landmarks. Gannet Rock's cliffs and lighthouse, the Drowned
   Gate and its guardians, Fathom Station, the Ember Vents and the crystal beds of the Sunless Trench.
   Each PF.Places.x(h) gets reef.js's helpers: { merged, solid, inst, pick }.
   Items are { geo, color, m: surface preset, emissive }; big sculpted rock is coloured per vertex.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, PF = window.PF, S = PF.SITES, ss = PF.ss, X = K.xf, PI = Math.PI, V3 = THREE.Vector3;
  function box(w, h, d) { return new THREE.BoxGeometry(w, h, d); }
  function cyl(a, b, h, n) { return new THREE.CylinderGeometry(a, b, h, n || 12); }
  function ball(r, a, b) { return new THREE.SphereGeometry(r, a || 14, b || 10); }
  function mix(a, b, t) { return a + (b - a) * t; }
  function n3(x, y, z, o) { return (K.fbm2(x + z * 0.61, y - z * 0.37, o || 3) + K.fbm2(z - y * 0.53 + 7.1, x * 0.47 + y * 0.31 - 3.3, o || 3)) * 0.5; }
  /* a beam between two points */
  function rod(a, b, r, n) { var d = new V3().subVectors(b, a), L = d.length(), g = cyl(r, r, L, n || 6); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()))); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return g; }

  /* a crag in world space: a tall rock with ledges and cracks, coloured by height (weed, wet rock, bare rock, white tops) */
  function crag(o) {
    var g = new THREE.IcosahedronGeometry(1, o.detail || 14), p = g.attributes.position, i, j, x, y, z, rr = K.rng(Math.round(o.seed * 97) + 3), PL = [];
    // cut by random, mostly upright planes, so it breaks into slabs and corners instead of swelling like dough
    for (i = 0; i < 15; i++) { var an = i / 15 * PI * 2 * 1.618 * 3 + rr() * 0.5, ty = (rr() - 0.32) * 0.75, q = Math.sqrt(1 - ty * ty); PL.push([Math.cos(an) * q, ty, Math.sin(an) * q, 0.62 + rr() * 0.34]); }
    PL.push([(rr() - 0.5) * 0.5, 0.95, (rr() - 0.5) * 0.5, 0.84], [(rr() - 0.5) * 0.9, 0.8, (rr() - 0.5) * 0.9, 0.8 + rr() * 0.1]);
    for (i = 0; i < p.count; i++) {
      x = p.getX(i); y = p.getY(i); z = p.getZ(i); var t = 1.25; for (j = 0; j < PL.length; j++) { var dt = x * PL[j][0] + y * PL[j][1] + z * PL[j][2]; if (dt > 0.05) t = Math.min(t, PL[j][3] / dt); }
      var hy = y * t, wx = o.x + x * t * o.r, wy = o.y + hy * o.h, wz = o.z + z * t * o.r, big = n3(wx * 0.09 + o.seed, wy * 0.05, wz * 0.09, 4) - 0.5;
      var led = wy * 0.21 + big * 1.6 + o.seed, fr = led - Math.floor(led), step = (ss(0, 0.12, fr) - fr) * 0.075, crk = Math.abs(n3(wx * 0.17 + 3, wy * 0.025 + 5, wz * 0.17, 2) - 0.5), fine = n3(wx * 0.45, wy * 0.3, wz * 0.45, 3) - 0.5;
      var push = 1 + big * 0.42 + step + fine * 0.13 - (1 - ss(0, 0.035, crk)) * 0.12;
      p.setXYZ(i, o.x + x * t * o.r * push + (o.lean ? o.lean[0] * hy * o.h : 0), wy + big * 3 * Math.max(0, hy), o.z + z * t * o.r * push + (o.lean ? o.lean[1] * hy * o.h : 0));
    }
    PF.smoothGeo(g); var n = g.attributes.normal, col = new Float32Array(p.count * 3), c;
    for (i = 0; i < p.count; i++) {
      x = p.getX(i); y = p.getY(i); z = p.getZ(i); var up = n.getY(i), a = n3(x * 0.16, y * 0.1, z * 0.16, 3), st = K.noise2(y * 0.55 + a * 3, o.seed);
      c = PF.mixC([0.30, 0.27, 0.235], [0.44, 0.39, 0.32], ss(0.35, 0.65, a)); c = PF.mixC(c, [0.21, 0.19, 0.175], ss(0.55, 0.75, st) * 0.7);
      if (o.sea) { c = PF.mixC(c, [0.80, 0.78, 0.71], ss(0.35, 0.75, up) * ss(4, 11, y) * ss(0.4, 0.55, a)); c = PF.mixC(c, [0.13, 0.13, 0.11], (1 - ss(1.2, 3.4, y + a * 2)) * 0.8); c = PF.mixC(c, [0.20, 0.25, 0.10], (1 - ss(-0.8, 1.2, y)) * 0.6); }
      else c = PF.mixC(c, [0.34, 0.36, 0.30], ss(0.4, 0.9, up) * 0.6);
      var d = 0.62 + 0.38 * ss(-0.5, 0.4, up); col[i * 3] = c[0] * d; col[i * 3 + 1] = c[1] * d; col[i * 3 + 2] = c[2] * d;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
  }
  function rocks(list, tri) { var g = new THREE.Group(), mat = PF.mat({ merged: true, glow: 0, roughness: 0.96, tri: { t: 'cliff', s: tri || 7, k: 1, g: 1.7 } }); list.forEach(function (q) { var m = new THREE.Mesh(PF.mergeC([q]), mat); m.castShadow = m.receiveShadow = true; g.add(m); }); PF.scene.add(g); return g; }   // one mesh each: only those in view are drawn
  PF.crag = crag;

  var P = PF.Places = {};

  /* ---------------------------------------------------------------- Gannet Rock */
  P.gannet = function (h) {
    var g = S.gannet, GAP = Math.atan2(260 - g.z, 120 - g.x), best = { h: -99 }, r = K.rng(812), list = [], tops = [], i, a;
    for (var ix = -30; ix <= 30; ix += 3) for (var iz = -30; iz <= 30; iz += 3) { var hh = PF.height(g.x + ix, g.z + iz); if (hh > best.h) best = { x: g.x + ix, z: g.z + iz, h: hh }; }
    function add(x, z, y0, y1, rad, det, lean) { list.push(crag({ x: x, y: (y0 + y1) / 2, z: z, r: rad, h: (y1 - y0) / 2, seed: r() * 50, detail: det, sea: 1, lean: lean })); h.solid(x, Math.max(0, y1 - rad), z, rad * 0.86); h.solid(x, -5, z, rad * 0.9); tops.push([x, y1, z, rad]); }
    // a broken wall of cliffs around the rock; the gap faces the jetty, where the steps come up
    for (i = 0; i < 17; i++) {
      a = i / 17 * PI * 2; if (Math.abs(PF.angDiff(a, GAP)) < 0.24) continue;
      var d = 16; while (d < 80 && PF.height(g.x + Math.cos(a) * d, g.z + Math.sin(a) * d) > 5) d += 1.5;
      var x = g.x + Math.cos(a) * (d - 3), z = g.z + Math.sin(a) * (d - 3); add(x, z, -20, 16 + r() * 13, 12 + r() * 5, 22); if (i % 2) add(g.x + Math.cos(a + 0.12) * (d - 15), g.z + Math.sin(a + 0.12) * (d - 15), 0, 25 + r() * 11, 9 + r() * 4, 18);
    }
    // sea stacks standing off the rock, and a natural arch
    [[1.0, 92, 27, 9], [1.25, 108, 15, 7], [-0.75, 96, 34, 10], [-2.3, 100, 20, 8]].forEach(function (q) { add(g.x + Math.cos(q[0]) * q[1], g.z + Math.sin(q[0]) * q[1], -34, q[2], q[3], 14, [(r() - 0.5) * 0.12, (r() - 0.5) * 0.12]); });
    var A = new V3(g.x - 74, 0, g.z - 34), B = new V3(g.x - 92, 0, g.z - 16); add(A.x, A.z, -34, 19, 8, 14, [-0.16, 0.16]); add(B.x, B.z, -34, 18, 7.5, 14, [0.16, -0.16]);
    var br = crag({ x: 0, y: 0, z: 0, r: 4.6, h: 17, seed: 9, detail: 16 }); br.rotateZ(PI / 2); br.rotateY(-Math.atan2(B.z - A.z, B.x - A.x)); br.translate((A.x + B.x) / 2, 14.5, (A.z + B.z) / 2); list.push(br);
    rocks(list, 6);
    // fallen blocks at the foot
    [['skerry1', 14], ['skerry3', 12], ['boulder4', 16], ['stone1', 14], ['boulder6', 12]].forEach(function (q) { var L = []; for (var i = 0; i < q[1]; i++) { var a = r() * PI * 2; if (Math.abs(PF.angDiff(a, GAP)) < 0.3) continue; var d = 16; while (d < 80 && PF.height(g.x + Math.cos(a) * d, g.z + Math.sin(a) * d) > 5) d += 1.5; d += 13 + r() * 9; var x = g.x + Math.cos(a) * d, z = g.z + Math.sin(a) * d, s = 1.4 + r() * 2.2; L.push({ x: x, y: Math.max(PF.height(x, z), -3 - r() * 2) - 0.3, z: z, ry: r() * 6.28, rx: (r() - 0.5) * 0.4, s: s, color: q[0] === 'boulder4' ? 0x8a949e : 0xc8c4bc }); } PF.Props.put(q[0], L, { cast: true, far: 700 }); });

    // cut steps with a rope rail, from the jetty up to the light
    var st = [], sd = 60, py = -9, ca = Math.cos(GAP), sa = Math.sin(GAP), posts = []; while (sd > 20 && PF.height(g.x + ca * sd, g.z + sa * sd) < 0.8) sd -= 0.2;
    for (i = 0; sd > 24 && i < 90; i++, sd -= 0.34) { var sx = g.x + ca * sd, sz = g.z + sa * sd, sh = PF.height(sx, sz); st.push({ geo: X(box(2.1 + r() * 0.3, 0.7, 0.62), sx, sh - 0.12, sz, (r() - 0.5) * 0.03, PI / 2 - GAP + (r() - 0.5) * 0.06, (r() - 0.5) * 0.03), color: [0xa8a298, 0x98928a, 0xb4aea2][i % 3], m: 'stone' });
      if (i % 7 === 0) [-1, 1].forEach(function (e) { var qx = sx - sa * e * 1.25, qz = sz + ca * e * 1.25; st.push({ geo: X(cyl(0.05, 0.07, 1.5, 7), qx, sh + 0.55, qz), color: 0x8a7a66, m: 'wood' }); posts.push([e, new V3(qx, sh + 1.18, qz)]); }); }
    [-1, 1].forEach(function (e) { var L = posts.filter(function (q) { return q[0] === e; }).map(function (q) { return q[1]; }); for (var j = 1; j < L.length; j++) { var m = L[j].clone().add(L[j - 1]).multiplyScalar(0.5); m.y -= 0.16; st.push({ geo: new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(L[j - 1], m, L[j]), 5, 0.022, 5), color: 0xb09a70, m: 'plain' }); } });
    // nothing you can bump into may lean over the steps
    PF.solids.forEach(function (q) { var dx = q.x - g.x, dz = q.z - g.z, al = dx * ca + dz * sa, ac = Math.abs(dz * ca - dx * sa); if (al > 12 && al < 75 && ac < q.r + 1.9 && Math.hypot(dx, dz) < 80) q.r = Math.max(0.2, ac - 1.9); });
    PF.scene.add(h.merged(st, { m: 'stone' })); (PF.shoreClear = PF.shoreClear || []).push({ x: g.x + ca * 36, z: g.z + sa * 36, r: 14 });

    // the lighthouse: a tapering stone tower with a gallery, lantern room and real windows
    var it = [], y0 = best.h - 0.8, T = 24, bx = best.x, bz = best.z, bands = 6, prof = function (t) { return 3.1 - 1.35 * Math.pow(t, 0.75) + (t < 0.06 ? 0.5 * (1 - t / 0.06) : 0); };
    for (i = 0; i < bands; i++) { var pts = []; for (var q = 0; q <= 6; q++) { var tt = (i + q / 6) / bands; pts.push(new THREE.Vector2(prof(tt), y0 + tt * T)); } it.push({ geo: X(new THREE.LatheGeometry(pts, 36), bx, 0, bz), color: i % 2 ? 0xb83a30 : 0xf0ece2 }); }
    for (i = 0; i < 5; i++) { a = 0.6 + i * 1.9; var wy = y0 + 4 + i * 4.1, wr = prof((wy - y0) / T); it.push({ geo: X(box(0.75, 1.25, 0.3), bx + Math.cos(a) * wr, wy, bz + Math.sin(a) * wr, 0, -a + PI / 2, 0), color: 0x5a544c }); it.push({ geo: X(box(0.5, 0.95, 0.34), bx + Math.cos(a) * (wr + 0.02), wy, bz + Math.sin(a) * (wr + 0.02), 0, -a + PI / 2, 0), color: 0xffd890, emissive: 0.9 }); }
    var ty = y0 + T; it.push({ geo: X(cyl(3.0, 2.0, 0.9, 36), bx, ty + 0.2, bz), color: 0xe4dfd2 }, { geo: X(cyl(3.05, 3.05, 0.22, 36), bx, ty + 0.75, bz), color: 0x2c2e30, m: 'metal' });
    for (i = 0; i < 22; i++) { a = i / 22 * PI * 2; it.push({ geo: X(cyl(0.035, 0.035, 1.1, 5), bx + Math.cos(a) * 2.9, ty + 1.4, bz + Math.sin(a) * 2.9), color: 0x26282a, m: 'metal' }); }
    [1.45, 1.95].forEach(function (yy) { it.push({ geo: X(new THREE.TorusGeometry(2.9, 0.04, 5, 40).rotateX(PI / 2), bx, ty + yy, bz), color: 0x26282a, m: 'metal' }); });
    it.push({ geo: X(cyl(1.6, 1.6, 0.9, 12), bx, ty + 1.25, bz), color: 0xb83a30 }, { geo: X(cyl(0.6, 0.6, 1.7, 16), bx, ty + 2.8, bz), color: 0xfff0c0, emissive: 3.4 });
    for (i = 0; i < 12; i++) { a = i / 12 * PI * 2; it.push({ geo: X(cyl(0.05, 0.05, 2.4, 5), bx + Math.cos(a) * 1.52, ty + 2.9, bz + Math.sin(a) * 1.52), color: 0x26282a, m: 'metal' }); }
    it.push({ geo: X(new THREE.SphereGeometry(1.75, 24, 10, 0, PI * 2, 0, PI / 2).scale(1, 0.85, 1), bx, ty + 4.05, bz), color: 0x9c2f28, m: 'metal' }, { geo: X(ball(0.26), bx, ty + 5.75, bz), color: 0x26282a }, { geo: X(cyl(0.03, 0.05, 1.8, 5), bx, ty + 6.6, bz), color: 0x26282a });
    it.push({ geo: X(box(1.3, 2.3, 0.5), bx, y0 + 2.0, bz + 3.35), color: 0x3a5a6a, m: 'wood' }, { geo: X(box(1.8, 0.3, 1.1), bx, y0 + 0.8, bz + 3.7), color: 0x8a8478, m: 'stone' });
    // the keeper's cottage, with a pitched roof, a chimney and lit windows
    var kx = g.x + ca * 13 - sa * 11, kz = g.z + sa * 13 + ca * 11, ky = Math.min(PF.height(kx - 3, kz - 2), PF.height(kx + 3, kz + 2), PF.height(kx, kz)) - 0.3;
    it.push({ geo: X(box(7.4, 1.6, 5.4), kx, ky + 0.1, kz), color: 0xa09a90, m: 'stone' }); PF.cottage(it, { x: kx, y: ky + 0.9, z: kz, yaw: 0, w: 7, d: 5, paint: 0xece7da, shut: 0x3f5a68, iron: 0x7a8088, roof: 'iron', porch: 1.6, r: K.rng(52) });
    it.push({ geo: X(box(0.8, 2.6, 0.8), kx + 2.2, ky + 5.0, kz - 0.9), color: 0xa88070, m: 'blocks' }, { geo: X(box(1.0, 0.16, 1.0), kx + 2.2, ky + 6.3, kz - 0.9), color: 0x9a948a, m: 'stone' });
    PF.scene.add(h.merged(it, { glow: 3, m: 'paint' }));
    for (i = 0; i < 5; i++) h.solid(bx, y0 + 2 + i * 5, bz, 2.8); h.solid(kx, ky + 2, kz, 3.6);
    // gannets sitting on the ledges, all facing into the wind
    var bird = K.merge([{ geo: X(ball(0.3, 8, 6).scale(0.75, 0.85, 1.5), 0, 0.34, 0, -0.35, 0, 0), color: 0xf4f2ea }, { geo: X(ball(0.15, 7, 5).scale(0.9, 1, 1.2), 0, 0.74, 0.32), color: 0xf0dca0 }, { geo: X(new THREE.ConeGeometry(0.05, 0.3, 5).rotateX(PI / 2), 0, 0.72, 0.6), color: 0x9ab0c0 }, { geo: X(new THREE.ConeGeometry(0.12, 0.5, 5).rotateX(-PI / 2), 0, 0.3, -0.55), color: 0x22201e }]), birds = [];

    list.forEach(function (gg, k) { var p = gg.attributes.position, n = gg.attributes.normal; for (var t = 0; t < 26; t++) { var v = Math.floor(r() * p.count); if (n.getY(v) > 0.72 && p.getY(v) > 6) birds.push({ x: p.getX(v), y: p.getY(v) - 0.08, z: p.getZ(v), ry: 0.6 + (r() - 0.5) * 1.6, s: 0.9 + r() * 0.35 }); } });
    h.inst(bird, PF.mat({ merged: true, glow: 0, roughness: 0.8 }), birds, { far: 260, lodDist: 0 });
    return { x: bx, y: y0, z: bz, lamp: ty + 2.8 };
  };

  /* ---------------------------------------------------------------- the Drowned Gate */
  function block(w, hh, d, r) {   // a worn block: slightly crooked, corners eaten away
    var g = new THREE.BoxGeometry(w, hh, d, 3, 3, 3), p = g.attributes.position, e = Math.min(w, hh, d) * 0.09, q = r() * 50;
    for (var i = 0; i < p.count; i++) { var x = p.getX(i), y = p.getY(i), z = p.getZ(i), ex = (Math.abs(x) > w * 0.49) + (Math.abs(y) > hh * 0.49) + (Math.abs(z) > d * 0.49), k = ex > 1 ? e * (0.5 + K.noise2(x * 2 + q + z, y * 2 + z * 3) * 1.4) : 0; p.setXYZ(i, x - Math.sign(x) * k * (Math.abs(x) > w * 0.49), y - Math.sign(y) * k * (Math.abs(y) > hh * 0.49), z - Math.sign(z) * k * (Math.abs(z) > d * 0.49)); }
    g.computeVertexNormals(); return g;
  }
  /* a robed, hooded guardian, about 17 m tall, hands folded over a bowl of light */
  function guardian() {
    var L = [], C = 0x7f8a80;
    var body = PF.loft({ seg: 44, rings: 60, st: [[0, 3.6, 2.6, 2.8, 0], [1.2, 3.3, 2.4, 2.6, 0], [5, 2.6, 1.9, 2.2, 0], [9, 2.4, 1.7, 1.9, 0], [11.4, 2.9, 1.5, 1.7, 0], [12.7, 2.2, 1.2, 1.3, 0], [13.5, 0.9, 0.8, 0.9, 0]], shape: function (x, y, z, a) { var f = Math.sin(a * 13 + Math.sin(z * 0.5) * 0.8) * 0.13 * ss(11.5, 3, z); return [x * (1 + f), y * (1 + f), z]; }, paint: function (x, y, z, a) { var f = Math.sin(a * 13 + Math.sin(z * 0.5) * 0.8), d = 0.8 + 0.2 * f, m = n3(x * 0.4, z * 0.3, y * 0.4); return [0.47 * d * (0.7 + m * 0.6), 0.51 * d * (0.75 + m * 0.5), 0.46 * d * (0.7 + m * 0.6)]; } });
    body.rotateX(-PI / 2); L.push({ geo: body });
    var hood = PF.loft({ seg: 30, rings: 26, st: [[-0.6, 1.6, 1.3, 1.3, 0], [0.6, 1.5, 1.5, 1.5, 0], [2.0, 1.35, 1.5, 1.45, 0], [3.1, 0.8, 0.95, 0.9, -0.1], [3.6, 0.1, 0.12, 0.12, -0.2]] }); hood.rotateX(-PI / 2); hood.translate(0, 13.3, 0); L.push({ geo: hood, color: C });
    L.push({ geo: X(ball(1.02, 18, 14).scale(0.92, 1.25, 0.6), 0, 14.7, 1.05), color: 0x141a1a }, { geo: X(ball(0.13, 8, 6), -0.34, 15.0, 1.62), color: 0x7ff0d8, emissive: 2.4 }, { geo: X(ball(0.13, 8, 6), 0.34, 15.0, 1.62), color: 0x7ff0d8, emissive: 2.4 });
    [-1, 1].forEach(function (s) { var c = new THREE.CatmullRomCurve3([new V3(s * 2.5, 11.6, 0.2), new V3(s * 3.0, 9.4, 1.2), new V3(s * 1.7, 8.1, 2.9), new V3(s * 0.7, 8.2, 3.3)]); L.push({ geo: new THREE.TubeGeometry(c, 18, 0.82, 12), color: 0x768176 }, { geo: X(ball(0.55, 10, 8), s * 0.75, 8.35, 3.45), color: 0x8f998e }); });
    L.push({ geo: X(new THREE.SphereGeometry(1.25, 22, 10, 0, PI * 2, PI / 2, PI / 2), 0, 9.5, 3.5), color: 0x6a746a }, { geo: X(ball(0.72, 16, 12), 0, 9.75, 3.5), color: 0x7ff0d8, emissive: 1.8 });
    return PF.mergeC(L);
  }
  P.gate = function (h) {
    var s = S.gate, y = PF.height(s.x, s.z), r = K.rng(31), it = [], ST = [0x8a9088, 0x7a827a, 0x9aa096, 0x6e766e, 0x858a7c], yaw = 0.3, c3 = Math.cos(yaw), s3 = Math.sin(yaw), i, k, a;
    function W(lx, lz) { return [s.x + lx * c3 + lz * s3, s.z - lx * s3 + lz * c3]; }
    function G(lx, lz) { var w = W(lx, lz); return PF.height(w[0], w[1]) - y; }
    function sol(lx, ly, lz, rad) { var w = W(lx, lz); h.solid(w[0], y + ly, w[1], rad); }
    function glow(geo, e) { it.push({ geo: geo, color: 0x7ff0d8, emissive: e || 1.6 }); }
    // two stepped piers and a true arch of wedge blocks: 34 m tall, wide enough to fly the Wren through
    var R = 11, PH = 17;
    [-1, 1].forEach(function (sd) {
      it.push({ geo: X(block(9.4, 2.4, 9.4, r), sd * 14, 0.6, 0), color: ST[3] }, { geo: X(block(8.2, 1.6, 8.2, r), sd * 14, 2.4, 0), color: ST[1] });
      for (i = 0; i < 7; i++) for (k = 0; k < 2; k++) for (var j = 0; j < 2; j++) { if (sd > 0 && i > 4 && k && j) continue; it.push({ geo: X(block(3.1, 1.98, 3.1, r), sd * 14 + (k - 0.5) * 3.14 + (r() - 0.5) * 0.12, 4.2 + i * 2.02, (j - 0.5) * 3.14 + (r() - 0.5) * 0.12, 0, (r() - 0.5) * 0.03, 0), color: h.pick(r, ST) }); }
      it.push({ geo: X(block(8, 1.1, 8, r), sd * 14, PH + 1.1, 0), color: ST[2] });
      for (i = 0; i < 5; i++) glow(X(box(0.9, 0.9, 0.12), sd * 14, 5.4 + i * 2.4, 3.2, 0, 0, PI / 4), 1.3);
      for (i = 0; i < 4; i++) sol(sd * 14, 2 + i * 4.6, 0, 4.2);
    });
    for (i = 0; i < 15; i++) { a = (i + 0.5) / 15 * PI; if (i === 3) continue; var rm = R + 3; it.push({ geo: X(block(6, 2.75, 6.4 + (i === 7 ? 1 : 0), r), Math.cos(a) * rm, PH + 1.6 + Math.sin(a) * rm, 0, 0, 0, a), color: i === 7 ? ST[2] : h.pick(r, ST) }); glow(X(box(0.14, 1.0, 1.0), Math.cos(a) * (R - 0.05), PH + 1.6 + Math.sin(a) * (R - 0.05), 0, 0, 0, a), 1.8); sol(Math.cos(a) * rm, PH + 1.6 + Math.sin(a) * rm, 0, 3.1); }
    it.push({ geo: X(block(6, 2.75, 6.4, r), 17, G(17, 13) + 1.4, 13, 0.3, 0.7, 1.2), color: ST[0] });
    // the processional way: worn slabs, paired columns, steps up to the threshold
    for (i = 0; i < 13; i++) for (k = -2; k <= 2; k++) { if (r() < 0.16) continue; var lz = 16 + i * 4.2, lx = k * 4.1; it.push({ geo: X(block(3.9, 0.6, 4, r), lx + (r() - 0.5) * 0.3, G(lx, lz) + 0.12 + r() * 0.16, lz, (r() - 0.5) * 0.07, (r() - 0.5) * 0.06, (r() - 0.5) * 0.07), color: h.pick(r, ST) }); }
    for (i = 0; i < 6; i++) it.push({ geo: X(block(19 - i * 0.8, 0.7, 2.2, r), 0, 0.2 + i * 0.55, 13.6 - i * 1.7), color: ST[i % 3] });
    for (i = 0; i < 6; i++) [-1, 1].forEach(function (sd) {
      var lx = sd * 14.5, lz = 20 + i * 9, gy = G(lx, lz), full = r() < 0.55, hh = full ? 15 : 3 + r() * 8, fl = cyl(1.15, 1.35, hh, 28), p = fl.attributes.position;
      for (var q = 0; q < p.count; q++) { var an = Math.atan2(p.getZ(q), p.getX(q)), f = 1 - 0.07 * Math.pow(Math.abs(Math.sin(an * 7)), 0.6); p.setXYZ(q, p.getX(q) * f, p.getY(q) + (p.getY(q) > 0 && !full ? K.noise2(an * 2, i + sd) * 1.6 : 0), p.getZ(q) * f); } fl.computeVertexNormals();
      it.push({ geo: X(block(4, 1.1, 4, r), lx, gy + 0.3, lz), color: ST[3] }, { geo: X(fl, lx, gy + 0.8 + hh / 2, lz), color: h.pick(r, ST) }); for (var q2 = 0; q2 < hh; q2 += 4) sol(lx, gy + 1 + q2, lz, 1.9);
      if (full) { it.push({ geo: X(cyl(2, 1.2, 1.2, 20), lx, gy + 1.3 + hh, lz), color: ST[2] }, { geo: X(block(4, 0.8, 4, r), lx, gy + 2.3 + hh, lz), color: ST[1] }); glow(X(ball(0.5, 12, 8), lx, gy + 3.3 + hh, lz), 1.5); }
      else it.push({ geo: X(cyl(1.15, 1.15, 5, 20), lx + sd * 4, G(lx + sd * 4, lz + 2) + 0.9, lz + 2, PI / 2, r() * 3, 0), color: h.pick(r, ST) });
    });
    // two guardians beside the gate; a third lies in the sand, its head broken off
    var gg = guardian(), mat = PF.mat({ merged: true, glow: 2.4, roughness: 0.92, tri: { t: 'rock', s: 3, k: 0.8, g: 1.25 } }), grp = new THREE.Group();
    [[-25, 5, 0.22, 0], [25, 5, -0.22, 0]].forEach(function (q) { var m = new THREE.Mesh(gg, mat); m.position.set(q[0], G(q[0], q[1]) + 1.2, q[1]); m.rotation.y = q[2]; m.scale.setScalar(1.25); m.castShadow = m.receiveShadow = true; grp.add(m); it.push({ geo: X(block(10.5, 2.4, 9, r), q[0], G(q[0], q[1]) + 0.3, q[1], 0, q[2], 0), color: ST[1] }); for (var u = 0; u < 5; u++) sol(q[0], 3 + u * 4, q[1], 3.6); });
    var f = new THREE.Mesh(gg, mat); f.position.set(-28, G(-30, 34) + 1.6, 26); f.rotation.set(PI / 2 - 0.1, 0.25, 0.5, 'YXZ'); f.castShadow = f.receiveShadow = true; grp.add(f);
    var g = h.merged(it, { roughness: 0.92, glow: 2.2, m: 'rock' }); grp.add(g); grp.position.set(s.x, y, s.z); grp.rotation.y = yaw; PF.scene.add(grp); PF.hideFar(grp, s.x, s.z, 80);
    PF.siteLight(0x7ff0d8, 1.7, 55, 1.7, s.x, y + 17, s.z);
    return { y: y };
  };

  /* ---------------------------------------------------------------- Fathom Station */
  P.station = function (h) {
    var s = S.station, y = PF.height(s.x, s.z), it = [], glass = [], WH = 0xdfe3e0, OR = 0xe08a34, DK = 0x4a5258, r = K.rng(440), i, a;
    function leg(x, z, yy) { var g = PF.height(x, z); it.push({ geo: X(cyl(0.28, 0.34, yy - g, 10), x, (yy + g) / 2, z), color: DK }, { geo: X(cyl(0.9, 1.15, 0.5, 14), x, g + 0.2, z), color: OR }); }
    function dome(x, z, R, hh, kind) {
      var fy = y + hh, prof = [[R * 0.55, -1.7], [R * 0.96, -0.9], [R * 1.05, 0], [R * 1.05, 1.0], [R * 1.1, 1.15], [R * 1.1, 1.5], [R * 1.0, 1.6]].map(function (q) { return new THREE.Vector2(q[0], q[1]); });
      it.push({ geo: X(new THREE.LatheGeometry(prof, 48), x, fy, z), color: WH }, { geo: X(cyl(R * 1.115, R * 1.115, 0.16, 48), x, fy + 1.32, z), color: OR }, { geo: X(cyl(R * 0.99, R * 0.99, 0.1, 40), x, fy + 1.55, z), color: 0x8a8272, m: 'wood' });
      var wn = Math.round(R * 3); for (i = 0; i < wn; i++) { a = i / wn * PI * 2; it.push({ geo: X(cyl(0.3, 0.3, 0.16, 14).rotateX(PI / 2), x + Math.cos(a) * R * 1.05, fy + 0.52, z + Math.sin(a) * R * 1.05, 0, -a + PI / 2, 0), color: 0xffe2a8, emissive: 1.8 }, { geo: X(new THREE.TorusGeometry(0.36, 0.07, 6, 16), x + Math.cos(a) * R * 1.06, fy + 0.52, z + Math.sin(a) * R * 1.06, 0, -a + PI / 2, 0), color: DK }); }
      for (i = 0; i < 5; i++) { a = i / 5 * PI * 2 + 0.4; leg(x + Math.cos(a) * R * 0.78, z + Math.sin(a) * R * 0.78, fy - 0.6); }
      glass.push(X(new THREE.SphereGeometry(R * 0.985, 40, 18, 0, PI * 2, 0, PI / 2), x, fy + 1.55, z));
      // the frame: ribs and hoops
      for (i = 0; i < 6; i++) it.push({ geo: X(new THREE.TorusGeometry(R, 0.09, 6, 30, PI), x, fy + 1.55, z, 0, i * PI / 6, 0), color: WH });
      [0.42, 0.8].forEach(function (q) { it.push({ geo: X(new THREE.TorusGeometry(R * Math.cos(q), 0.075, 6, 40).rotateX(PI / 2), x, fy + 1.55 + R * Math.sin(q), z), color: WH }); });
      it.push({ geo: X(cyl(0.7, 0.95, 0.5, 16), x, fy + 1.6 + R, z), color: OR });
      // life inside
      var fl = fy + 1.6; it.push({ geo: X(cyl(0.12, 0.12, R * 0.85, 8), x, fl + R * 0.42, z), color: DK }, { geo: X(new THREE.TorusGeometry(0.7, 0.1, 6, 20).rotateX(PI / 2), x, fl + R * 0.8, z), color: 0xfff0c8, emissive: 2.8 });
      if (kind === 'garden') for (i = 0; i < 46; i++) { a = r() * 6.28; var d = Math.sqrt(r()) * R * 0.8, gh = 0.5 + r() * R * 0.35 * (1 - d / R); it.push({ geo: X(ball(0.45 + r() * 0.5, 7, 5), x + Math.cos(a) * d, fl + gh, z + Math.sin(a) * d), color: h.pick(r, [0x4a8a3a, 0x6aa04a, 0x3a7a4a, 0x8ab050]), m: 'plain' }, { geo: X(cyl(0.05, 0.07, gh, 5), x + Math.cos(a) * d, fl + gh / 2, z + Math.sin(a) * d), color: 0x5a4a34, m: 'plain' }); }
      else for (i = 0; i < 9; i++) { a = i / 9 * PI * 2; var dd = R * 0.7; it.push({ geo: X(box(1.5, 0.95, 0.7), x + Math.cos(a) * dd, fl + 0.48, z + Math.sin(a) * dd, 0, -a + PI / 2, 0), color: 0xb8bec0 }, { geo: X(box(1.2, 0.7, 0.08), x + Math.cos(a) * dd, fl + 1.4, z + Math.sin(a) * dd, 0, -a + PI / 2, 0), color: h.pick(r, [0x7fd8ff, 0x9affc8, 0xffc87a]), emissive: 1.5 }); }
      h.solid(x, fy + 1.5, z, R * 1.08);
    }
    dome(s.x, s.z, 8.5, 4.4, 'garden'); dome(s.x + 24, s.z + 7, 5.6, 4, 'lab'); dome(s.x - 7, s.z + 22, 5, 4, 'lab');
    // walkway tubes with ribs and a strip of light
    [[s.x, s.z, s.x + 24, s.z + 7], [s.x, s.z, s.x - 7, s.z + 22]].forEach(function (t) { var L = Math.hypot(t[2] - t[0], t[3] - t[1]), yw = Math.atan2(t[2] - t[0], t[3] - t[1]); it.push({ geo: X(cyl(1.25, 1.25, L, 20).rotateX(PI / 2), (t[0] + t[2]) / 2, y + 5, (t[1] + t[3]) / 2, 0, yw, 0), color: WH }); for (var k = 0.3; k < 0.85; k += 0.08) { var tx = t[0] + (t[2] - t[0]) * k, tz = t[1] + (t[3] - t[1]) * k; it.push({ geo: X(new THREE.TorusGeometry(1.3, 0.12, 6, 22), tx, y + 5, tz, 0, yw, 0), color: OR }); [-1, 1].forEach(function (sd) { it.push({ geo: X(box(0.1, 0.35, 0.9), tx + Math.cos(yw) * sd * 1.24 + (t[2] - t[0]) * 0.04, y + 5.2, tz - Math.sin(yw) * sd * 1.24 + (t[3] - t[1]) * 0.04, 0, yw, 0), color: 0xffe2a8, emissive: 1.6 }); }); } h.solid((t[0] + t[2]) / 2, y + 5, (t[1] + t[3]) / 2, 2); });
    // the tank hall: a long pressure cylinder on trestles
    var hx = s.x - 21, hz = s.z - 5; it.push({ geo: X(cyl(3, 3, 15, 32).rotateX(PI / 2), hx, y + 5.2, hz), color: WH }); [-1, 1].forEach(function (sd) { it.push({ geo: X(ball(3, 28, 14).scale(1, 1, 0.55), hx, y + 5.2, hz + sd * 7.5), color: WH }, { geo: X(new THREE.TorusGeometry(3.05, 0.2, 8, 36), hx, y + 5.2, hz + sd * 5), color: OR }); for (i = 0; i < 5; i++) it.push({ geo: X(cyl(0.45, 0.45, 0.2, 16).rotateZ(PI / 2), hx + sd * 2.97, y + 5.7, hz - 4 + i * 2), color: 0xffe2a8, emissive: 1.8 }, { geo: X(new THREE.TorusGeometry(0.52, 0.09, 6, 18).rotateY(PI / 2), hx + sd * 3.0, y + 5.7, hz - 4 + i * 2), color: DK }); leg(hx - 1.9, hz + sd * 5, y + 3.4); leg(hx + 1.9, hz + sd * 5, y + 3.4); h.solid(hx, y + 5, hz + sd * 4, 3.6); });
    it.push({ geo: X(cyl(1.1, 1.1, 11, 18).rotateZ(PI / 2), s.x - 13, y + 5.2, s.z - 3), color: WH });
    // the docking ring
    var dx = s.x - 4, dz = s.z - 17; it.push({ geo: X(new THREE.TorusGeometry(4.4, 0.42, 12, 44).rotateX(PI / 2), dx, y + 2.2, dz), color: OR }, { geo: X(new THREE.TorusGeometry(4.4, 0.13, 6, 44).rotateX(PI / 2), dx, y + 2.72, dz), color: 0x9fe8ff, emissive: 2.6 }, { geo: X(cyl(4.2, 4.2, 0.2, 36), dx, y + 0.75, dz), color: DK }); for (i = 0; i < 6; i++) { a = i / 6 * PI * 2; leg(dx + Math.cos(a) * 4.4, dz + Math.sin(a) * 4.4, y + 2); }
    it.push({ geo: rod(new V3(dx + 5.4, y + 0.3, dz + 3), new V3(dx + 5.4, y + 8, dz + 3), 0.3, 10), color: OR }, { geo: rod(new V3(dx + 5.4, y + 8, dz + 3), new V3(dx + 0.4, y + 9, dz), 0.22, 8), color: OR }, { geo: rod(new V3(dx + 0.4, y + 9, dz), new V3(dx + 0.4, y + 6.8, dz), 0.04, 5), color: DK });
    // lattice mast
    var mx = s.x + 11, mz = s.z - 10, mb = PF.height(mx, mz); for (i = 0; i < 3; i++) { a = i / 3 * PI * 2; var b = (i + 1) / 3 * PI * 2; it.push({ geo: rod(new V3(mx + Math.cos(a) * 1.7, mb - 0.4, mz + Math.sin(a) * 1.7), new V3(mx + Math.cos(a) * 0.25, y + 25, mz + Math.sin(a) * 0.25), 0.13, 6), color: WH }); for (var q = 0; q < 9; q++) { var f0 = q / 9, f1 = (q + 1) / 9, r0 = mix(1.7, 0.25, f0), r1 = mix(1.7, 0.25, f1), h0 = mix(mb, y + 25, f0), h1 = mix(mb, y + 25, f1); it.push({ geo: rod(new V3(mx + Math.cos(a) * r0, h0, mz + Math.sin(a) * r0), new V3(mx + Math.cos(b) * r1, h1, mz + Math.sin(b) * r1), 0.06, 4), color: WH }); } }
    // work lights around the site, sample racks and cable runs
    [[17, -12], [-30, 10], [12, 26], [33, 16], [-14, -22]].forEach(function (q) { var x = s.x + q[0], z = s.z + q[1], g = PF.height(x, z), to = Math.atan2(-q[0], -q[1]); it.push({ geo: X(cyl(0.12, 0.16, 6, 8), x, g + 3, z), color: OR }, { geo: X(box(1.7, 0.7, 0.5), x, g + 6.2, z, 0.35, to, 0), color: DK }, { geo: X(box(1.5, 0.5, 0.1), x + Math.sin(to) * 0.28, g + 6.12, z + Math.cos(to) * 0.28, 0.35, to, 0), color: 0xf4fbff, emissive: 4 }); var c = new THREE.CatmullRomCurve3([new V3(x, g + 0.1, z), new V3(x - q[0] * 0.3 + 2, PF.height(x - q[0] * 0.3 + 2, z - q[1] * 0.3) + 0.1, z - q[1] * 0.3), new V3(s.x + q[0] * 0.3, PF.height(s.x + q[0] * 0.3, s.z + q[1] * 0.3) + 0.1, s.z + q[1] * 0.3)]); it.push({ geo: new THREE.TubeGeometry(c, 20, 0.11, 6), color: 0x22262a }); });
    for (i = 0; i < 12; i++) { var cx = s.x + 8 + (i % 4) * 1.7, cz = s.z + 17 + Math.floor(i / 4) * 1.6; it.push({ geo: X(box(1.4, 1, 1.2), cx, PF.height(cx, cz) + 0.5, cz, 0, r() * 0.2, 0), color: h.pick(r, [0xe08a34, 0xd8dcd8, 0x5a7a8a]) }); }
    var body = h.merged(it, { roughness: 0.4, metalness: 0.3, glow: 2.5, m: 'metal' }); PF.scene.add(body); PF.hideFar(body, s.x, s.z, 50);
    var gm = new THREE.Mesh(K.merge(glass.map(function (g) { return { geo: g, color: 0xbfeaff }; })), PF.mat({ merged: true, glow: 0, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.16, depthWrite: false })); gm.renderOrder = 2; PF.scene.add(gm);
    var beacon = new THREE.Mesh(ball(0.5, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff6a4a })); beacon.position.set(mx, y + 25.4, mz); PF.scene.add(beacon); PF.beacons.push(beacon);
    PF.siteLight(0xcfeaff, 2.4, 48, 1.8, s.x + 3, y + 15, s.z + 3);
    return { y: y, dx: dx, dz: dz };
  };

  /* ---------------------------------------------------------------- the Ember Vents */
  P.vents = function (h) {
    var s = S.vents, r = K.rng(61), list = [], it = [], worms = [], i, k, a; PF.ventSpots = [];
    function chimney(x, z, H, R) {
      var y = PF.height(x, z) - 1, seg = 22, rg = Math.round(12 + H), g = new THREE.CylinderGeometry(R * 0.36, R, H, seg, rg, true), p = g.attributes.position, col = new Float32Array(p.count * 3), sd = r() * 60;
      for (var q = 0; q < p.count; q++) { var px = p.getX(q), py = p.getY(q) + H / 2, pz = p.getZ(q), t = py / H, an = Math.atan2(pz, px), n = n3(Math.cos(an) * 1.3 + sd, py * 0.32, Math.sin(an) * 1.3, 4), bulge = 1 + (n - 0.5) * 1.5 + Math.sin(py * 0.9 + sd) * 0.12 + ss(0.86, 1, t) * 0.25, bx = Math.sin(py * 0.16 + sd) * 0.5, bz = Math.cos(py * 0.13 + sd) * 0.5; p.setXYZ(q, x + px * bulge + bx, y + py, z + pz * bulge + bz);
        var c = PF.mixC([0.10, 0.085, 0.08], [0.24, 0.19, 0.155], ss(0.4, 0.62, n)); c = PF.mixC(c, [0.50, 0.34, 0.14], ss(0.6, 0.72, n3(px * 0.9 + sd, py * 0.7, pz * 0.9)) * 0.75); c = PF.mixC(c, [0.62, 0.55, 0.44], ss(0.9, 1, t) * 0.5); col.set(c, q * 3); }
      g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); list.push(g);
      var tx = x + Math.sin(H * 0.16 + sd) * 0.5, tz = z + Math.cos(H * 0.13 + sd) * 0.5; it.push({ geo: X(cyl(R * 0.4, R * 0.4, 0.12, 16), tx, y + H - 0.5, tz), color: 0xff6a20, emissive: 3.6 }); PF.ventSpots.push({ x: tx, y: y + H + 0.2, z: tz }); for (var u = 1; u < H; u += 4) h.solid(x, y + u, z, R * 1.05);
    }
    for (i = 0; i < 13; i++) {   // clusters: one tall chimney with smaller ones leaning on it
      a = i * 2.4; var d = 9 + Math.sqrt(i) * 19, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d, H = 11 + r() * 17; chimney(x, z, H, 2 + H * 0.05);
      var n = 2 + Math.floor(r() * 3); for (k = 0; k < n; k++) { var b = r() * 6.28, dd = 3 + r() * 2.4; chimney(x + Math.cos(b) * dd, z + Math.sin(b) * dd, H * (0.25 + r() * 0.4), 1.1 + r() * 0.7); }
      for (k = 0; k < 34; k++) { b = r() * 6.28; dd = 3.4 + r() * 5; var wx = x + Math.cos(b) * dd, wz = z + Math.sin(b) * dd; worms.push({ x: wx, y: PF.height(wx, wz) - 0.1, z: wz, ry: r() * 6, rx: (r() - 0.5) * 0.4, s: 0.7 + r() * 1.3 }); }
    }
    for (i = 0; i < 9; i++) { a = i * 0.7 + 0.3; x = s.x + Math.cos(a) * (58 + r() * 26); z = s.z + Math.sin(a) * (58 + r() * 26); var gy = PF.height(x, z), hh = 7 + r() * 9; list.push(crag({ x: x, y: gy + hh * 0.3, z: z, r: 5 + r() * 5, h: hh, seed: r() * 40, detail: 10 })); h.solid(x, gy + 2, z, 6); }
    PF.hideFar(rocks(list, 5), s.x, s.z, 100);
    // cracks in the crust with fire under them
    var pos = [], idx = [], heat = []; for (i = 0; i < 26; i++) { var ang = r() * 6.28, cx = s.x + (r() - 0.5) * 120, cz = s.z + (r() - 0.5) * 120, N = 22 + Math.floor(r() * 22), w0 = 0.25 + r() * 0.5; for (k = 0; k <= N; k++) { ang += (r() - 0.5) * 0.7; cx += Math.cos(ang) * 1.1; cz += Math.sin(ang) * 1.1; var w = w0 * Math.sin(k / N * PI) * (0.5 + r()), nx = -Math.sin(ang) * w, nz = Math.cos(ang) * w, vb = pos.length / 3; pos.push(cx + nx, PF.height(cx + nx, cz + nz) + 0.09, cz + nz, cx, PF.height(cx, cz) + 0.1, cz, cx - nx, PF.height(cx - nx, cz - nz) + 0.09, cz - nz); heat.push(0.5, 0.05, 0.01, 3.2, 0.8, 0.14, 0.5, 0.05, 0.01); if (k < N) idx.push(vb, vb + 3, vb + 1, vb + 1, vb + 3, vb + 4, vb + 1, vb + 4, vb + 2, vb + 2, vb + 4, vb + 5); } }
    var cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setAttribute('color', new THREE.Float32BufferAttribute(heat, 3)); cg.setIndex(idx); PF.scene.add(new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    PF.scene.add(h.merged(it, { glow: 3 }));
    // tube worms in clumps: white tubes, red plumes
    var W = []; for (i = 0; i < 6; i++) { a = i * 1.05; var lx = Math.cos(a) * 0.16 * (i ? 1 : 0), lz = Math.sin(a) * 0.16 * (i ? 1 : 0), th = 0.8 + (i * 37 % 5) * 0.14; W.push({ geo: X(cyl(0.05, 0.065, th, 6), lx, th / 2, lz, lz * 0.8, 0, -lx * 0.8), color: 0xe4dccb }, { geo: X(new THREE.ConeGeometry(0.1, 0.34, 7).rotateX(PI), lx * 1.5, th + 0.12, lz * 1.5), color: 0xd8302c, emissive: 0.5 }); }
    h.inst(K.merge(W), PF.mat({ merged: true, roughness: 0.6, glow: 1.5, sway: 0.15 }), worms, { far: 130 });
    PF.siteLight(0xff9050, 9, 95, 1.5, s.x, PF.height(s.x, s.z) + 14, s.z);
    // smoke and embers pouring out of every chimney, moved entirely on the GPU
    var PN = 18, sp = [], sd = []; PF.ventSpots.forEach(function (v) { for (var q = 0; q < PN; q++) { sp.push(v.x, v.y, v.z); sd.push(q / PN + r() * 0.04, r(), r(), q % 3 === 0 ? 1 : 0); } });
    var pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); pg.setAttribute('aS', new THREE.Float32BufferAttribute(sd, 4));
    var pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: PF.U.uPfTime }, vertexShader: 'attribute vec4 aS; uniform float uT; varying float vL; varying float vE; varying float vF;\nvoid main(){ float l = fract(aS.x + uT * (0.055 + aS.w * 0.05)); vL = l; vE = aS.w; vec3 p = position; float h = l * (aS.w > 0.5 ? 15.0 : 20.0); p.y += h; p.x += sin(h * 0.35 + uT * 0.4 + aS.y * 6.28) * (0.25 + h * 0.11) + h * 0.12; p.z += cos(h * 0.31 + uT * 0.33 + aS.z * 6.28) * (0.25 + h * 0.11); vec4 m = modelViewMatrix * vec4(p, 1.0); vF = exp(m.z * 0.018); gl_Position = projectionMatrix * m; gl_PointSize = clamp((aS.w > 0.5 ? 0.16 : 1.3 + h * 0.34) * 620.0 / max(1.0, -m.z), 1.0, 220.0); }', fragmentShader: 'varying float vL; varying float vE; varying float vF;\nvoid main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float s = pow(1.0 - d, 1.4); vec3 c = mix(vec3(0.95, 0.30, 0.07), vec3(0.075, 0.07, 0.072), smoothstep(0.0, 0.3, vL)); float a = s * 0.42 * (1.0 - vL) * smoothstep(0.0, 0.05, vL); if (vE > 0.5) { c = vec3(3.2, 1.1, 0.25); a = s * (1.0 - vL); } gl_FragColor = vec4(c, a * vF); }' });
    var pts = new THREE.Points(pg, pm); pts.frustumCulled = false; pts.renderOrder = 3; pts.onBeforeRender = function () {}; PF.scene.add(pts); PF.ventSmoke = pts;
  };

  /* ---------------------------------------------------------------- crystal beds of the Sunless Trench */
  P.crystalGeo = function () {   // a cluster of pointed six-sided columns, about 4 units tall
    var r = K.rng(5), L = []; for (var i = 0; i < 9; i++) { var a = i * 2.4, t = i ? 0.25 + r() * 0.4 : 0.03, H = i ? 1.3 + r() * 1.7 : 4, R = 0.18 + H * 0.085, b = cyl(R, R * 0.85, H, 6), c = new THREE.ConeGeometry(R, R * 2, 6); c.translate(0, H / 2 + R, 0); var g = K.merge([{ geo: b }, { geo: c }]); g.translate(0, H / 2 - 0.15, 0); g.rotateZ(-t); g.rotateY(a); L.push({ geo: g }); }
    return K.merge(L);
  };
  P.trench = function (h, mat) {
    var T = PF.TRENCH, r = K.rng(717), big = [], small = [], C = [0x4ab8ff, 0x8a62ff, 0x46f0b4], lights = [];
    for (var i = 0; i < 760; i++) { var t = 0.04 + r() * 0.92, w = (r() - 0.5) * 74, L = Math.hypot(T.bx - T.ax, T.bz - T.az), x = T.ax + (T.bx - T.ax) * t - (T.bz - T.az) / L * w, z = T.az + (T.bz - T.az) * t + (T.bx - T.ax) / L * w, y = PF.height(x, z); if (y > -235) continue; var c = C[Math.floor(t * 5 + r() * 0.7) % 3], g = i % 9 === 0; (g ? big : small).push({ x: x, y: y - 0.3, z: z, ry: r() * 6, rx: (r() - 0.5) * 0.5, rz: (r() - 0.5) * 0.5, s: g ? 3 + r() * 4.5 : 0.35 + r() * 0.9, color: c }); if (g) h.solid(x, y + 3, z, 2.6); }
    var geo = P.crystalGeo(); h.inst(geo, mat, big, { far: 420, lodDist: 0 }); h.inst(geo, mat, small, { far: 220, lodDist: 0 });
    [0.2, 0.45, 0.7].forEach(function (t, k) { var x = T.ax + (T.bx - T.ax) * t, z = T.az + (T.bz - T.az) * t; PF.siteLight(C[Math.floor(t * 5) % 3], 2.6, 95, 1.6, x, PF.height(x, z) + 14, z); });
  };
})();
