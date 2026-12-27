/* =====================================================================================
   OASIS CITY · parks: every green block becomes a small Japanese garden. A gravel walk (drawn in street.js, 'lawns'),
   tall maples, cherries and pines, azalea beds, stone lanterns with a warm light, boulders set in moss, wooden benches.
   planParks runs before the lights are baked and the trees are planted; buildParks once the leaves exist.
   Loaded before look.js.
   ===================================================================================== */
(function () {
  'use strict';
  var C = window.OC; if (!C || typeof PKS === 'undefined') return;
  var G = [];                                                           // the gardens: {x, z, L: lanterns, B: benches, S: stones, A: azaleas}
  C.planParks = function () {
    var taken = {}; if (typeof HPAD !== 'undefined') HPAD.forEach(function (p) { taken[Math.round(p[0]) + ':' + Math.round(p[1])] = 1; }); if (C.homes) C.homes.blocks.forEach(function (b) { taken[Math.round(b[0]) + ':' + Math.round(b[1])] = 1; });
    PKS.forEach(function (p, n) {
      var x = p[0], z = p[1]; if (taken[Math.round(x) + ':' + Math.round(z)]) return; var r = C.rng(900 + n * 7), g = { x: x, z: z, L: [], B: [], S: [], A: [] }, i, a, near = tp.filter(function (t) { return Math.abs(t[0] - x) < 30 && Math.abs(t[1] - z) < 30; });
      function free(px, pz, d) { return near.every(function (t) { return Math.hypot(t[0] - px, t[1] - pz) > d; }); }
      // tall trees in the four corners and two along the sides
      for (i = 0; i < 9; i++) { var sx = i & 1 ? 1 : -1, sz = i & 2 ? 1 : -1, px = x + sx * (i < 8 ? 19 + r() * 6 : 2), pz = z + sz * (19 + r() * 6); if (!free(px, pz, 3.6)) continue; var k = r(), t = [px, pz, 0, k < 0.34 ? 1 : k < 0.6 ? 3 : k < 0.8 ? 0 : 2, 7.5 + r() * 4.5]; tp.push(t); near.push(t); }
      for (i = 0; i < 4; i++) { a = i * 1.5708 + 0.5 + r() * 0.5; var lx = x + Math.cos(a) * 19.6, lz = z + Math.sin(a) * 19.6; if (free(lx, lz, 1.2)) { g.L.push([lx, 0.1, lz, 1, 1, 1, -a]); C.light(lx, 1.35, lz, { r: 13, g: 7.6, b: 3.4 }, 11); } }
      for (i = 0; i < 4; i++) { a = i * 1.5708 + 1.25 + r() * 0.3; var bx = x + Math.cos(a) * 24.2, bz = z + Math.sin(a) * 24.2; if (free(bx, bz, 1.5)) g.B.push([bx, 0.1, bz, 1, 1, 1, Math.PI / 2 - a]); }
      for (i = 0; i < 5; i++) { a = r() * 6.283; var d = 24.5 + r() * 2, cx = x + Math.cos(a) * d * 0.98, cz = z + Math.sin(a) * d * 0.98; if (Math.abs(cx - x) > 26 || Math.abs(cz - z) > 26 || !free(cx, cz, 1.4)) continue; for (var j = 0, m = 2 + r() * 3 | 0; j < m; j++) { var s = 0.5 + r() * 0.9; g.S.push([cx + (r() - 0.5) * 2, 0.06 + s * 0.18, cz + (r() - 0.5) * 2, s, s * (0.55 + r() * 0.4), s * (0.7 + r() * 0.4), r() * 6.28]); } }
      for (i = 0; i < 16; i++) { a = i / 16 * 6.283 + r() * 0.25; d = i & 1 ? 25.1 : 18.9; var ax = x + Math.cos(a) * d, az = z + Math.sin(a) * d; if (p[2] && !(i & 1)) continue; if (!free(ax, az, 1.0) || g.L.concat(g.B).some(function (q) { return Math.hypot(q[0] - ax, q[2] - az) < 1.5; })) continue; var c = r() * 4 | 0; for (j = 0; j < 4; j++) { s = 0.8 + r() * 0.6; g.A.push([ax + (r() - 0.5) * 1.7, 0.1 + s * 0.36, az + (r() - 0.5) * 1.7, s, s * 0.8, s, r() * 6.28, c]); } }
      G.push(g);
    });
    C.parks = G.length;
  };
  /* one shape from coloured boxes, stones and roofs */
  function join(parts) {
    var P = [], N = [], K = []; parts.forEach(function (q) { var g = q[0].index ? q[0].toNonIndexed() : q[0]; g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(q[1], q[2], q[3]), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, q[5] || 0, 0)), new THREE.Vector3(1, 1, 1))); g.computeVertexNormals(); var p = g.attributes.position.array, n = g.attributes.normal.array; for (var i = 0; i < p.length; i += 3) { P.push(p[i], p[i + 1], p[i + 2]); N.push(n[i], n[i + 1], n[i + 2]); K.push(q[4][0], q[4][1], q[4][2]); } });
    var o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); return o;
  }
  C.buildParks = function (leaf) {
    if (!G.length) return; var T = THREE, st = [0.40, 0.39, 0.36], sd = [0.31, 0.31, 0.29], wd = [0.36, 0.22, 0.13], ir = [0.07, 0.07, 0.08];
    function box(w, h, d) { return new T.BoxGeometry(w, h, d); } function cyl(a, b, h, n) { return new T.CylinderGeometry(a, b, h, n); }
    var lamp = join([[cyl(0.42, 0.48, 0.16, 6), 0, 0.08, 0, sd], [cyl(0.13, 0.17, 0.72, 8), 0, 0.52, 0, st], [cyl(0.36, 0.2, 0.16, 6), 0, 0.96, 0, st], [box(0.07, 0.36, 0.07), 0.19, 1.22, 0.19, st], [box(0.07, 0.36, 0.07), -0.19, 1.22, 0.19, st], [box(0.07, 0.36, 0.07), 0.19, 1.22, -0.19, st], [box(0.07, 0.36, 0.07), -0.19, 1.22, -0.19, st], [cyl(0.12, 0.56, 0.26, 6), 0, 1.53, 0, sd], [cyl(0.02, 0.1, 0.2, 6), 0, 1.76, 0, st]]);
    var seat = []; [-0.18, 0, 0.18].forEach(function (z) { seat.push([box(1.7, 0.05, 0.15), 0, 0.45, z, wd]); }); [0.68, 0.86].forEach(function (y) { seat.push([box(1.7, 0.13, 0.04), 0, y, 0.27, wd]); }); [-0.7, 0.7].forEach(function (x) { seat.push([box(0.06, 0.45, 0.42), x, 0.22, 0, ir], [box(0.06, 0.5, 0.05), x, 0.7, 0.3, ir]); }); seat = join(seat);
    var rk = new T.IcosahedronGeometry(0.6, 1), q = rk.attributes.position, v = new T.Vector3(); for (var i = 0; i < q.count; i++) { v.fromBufferAttribute(q, i); var f = 1 + 0.17 * Math.sin(v.x * 7.1 + v.y * 3.3) + 0.13 * Math.sin(v.z * 8.7 - v.y * 5.1); q.setXYZ(i, v.x * f, v.y * f, v.z * f); } rk.computeVertexNormals();
    var A = { L: [], B: [], S: [], A: [[], [], [], []] }; G.forEach(function (g) { A.L = A.L.concat(g.L); A.B = A.B.concat(g.B); A.S = A.S.concat(g.S); g.A.forEach(function (a) { A.A[a[7]].push(a); }); });
    var vc = new T.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85 });
    C.tiled(lamp, vc, A.L, 240, false, true); C.tiled(seat, vc, A.B, 240, false, true);
    C.tiled(new T.BoxGeometry(0.31, 0.3, 0.31), new T.MeshBasicMaterial({ color: 0xffb45e }), A.L.map(function (l) { return [l[0], l[1] + 1.22, l[2], 1, 1, 1, l[6]]; }), 240);
    var rm = C.lit(new T.MeshStandardMaterial({ color: 0xffffff }), { key: 'boulder', diffuse: 'vec4 b0 = texture2D(tNoise, vWP.xz * 0.37 + vWP.y * 0.21), b1 = texture2D(tNoise, vec2(vWP.x + vWP.y, vWP.z - vWP.y) * 1.3); vec3 bn = normalize(inverseTransformDirection(vNormal, viewMatrix)); diffuseColor.rgb = mix(vec3(0.10, 0.10, 0.098), vec3(0.23, 0.225, 0.21), b0.r * 0.5 + b1.g * 0.5) * (0.6 + 0.6 * b1.b); float ms = smoothstep(0.35, 0.8, bn.y + (b0.g - 0.5) * 0.9); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.085, 0.018) * (0.6 + b1.r), ms * 0.75); cityRough = mix(0.85, 0.45, uWet * (1.0 - ms)); cityN = normalize(bn + (b1.rgb - 0.5) * 0.7);' });
    C.tiled(rk, rm, A.S, 240, false, true);
    [0xd95c8c, 0xe79ab8, 0x4f7a34, 0xc8437a].forEach(function (c, k) { C.tiled(leaf.small, leaf.mat(c), A.A[k], 240); });
  };
})();
