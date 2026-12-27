/* LAND OF THE GODS: small things made well. Sculpted and scanned models (scan-data-4.js), fluted columns and hung cloth,
   shrubs of real leaf sprays, flowers, heaps of fruit, and stone foundations that carry buildings down to the land.
     LG.model(name, plain)          geometry of a packed model, standing on y = 0 (plain: without its own colours)
     LG.put(b, name, look, x, y, z, ry, height, rx, rz)   add a model to a Builder, scaled to a height in metres
     LG.flute(profile, lobes, depth, seg)   a turned shape [[r, y]...] with flutes or folds
     LG.bush(x, y, z, r, o)         a shrub in world coordinates; LG.buildGreens(scene) draws them all together
     LG.doorLeaf(b, w, h, o)        one joined door leaf, its hinge edge on x = 0 (o.heavy: iron-bound, o.lite: for houses)
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, S = LG.S, PI = Math.PI, D = window.LG_MODELS, cache = {};

  function bytes(s) { var t = atob(s), a = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a.buffer; }
  LG.model = function (name, plain) {
    var key = name + (plain ? '|p' : ''); if (cache[key]) return cache[key];
    var d = D[name], q = new Uint16Array(bytes(d.p)), n = new Int8Array(bytes(d.n)), c = new Uint8Array(bytes(d.c)), ix = new Uint16Array(bytes(d.i));
    var N = ix.length, P = new Float32Array(N * 3), M = new Float32Array(N * 3), C = new Float32Array(N * 3), top = 0;
    for (var i = 0; i < N; i++) for (var k = 0; k < 3; k++) { var j = ix[i] * 3 + k; P[i * 3 + k] = d.o[k] + q[j] * d.s; M[i * 3 + k] = n[j] / 127; C[i * 3 + k] = c[j] / 255; if (k === 1) top = Math.max(top, P[i * 3 + 1]); }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(M, 3));
    if (!plain) g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.userData.h = top; return (cache[key] = g);
  };
  LG.put = function (b, name, lk, x, y, z, ry, h, rx, rz) {
    var g = LG.model(name, lk.plain), s = h ? h / g.userData.h : 1;
    return b.add(g, lk, x, y, z, rx || 0, ry || 0, rz || 0, s, s, s);
  };

  /* a campaign tent: pleated walls, a sagging roof on a centre pole and eave poles, a scalloped valance, door flaps tied
     back over a dark inside, guy ropes and pegs. (0, 0) is the middle of the floor; the door faces ry. o: c cloth, c2 trim, pole, flag */
  LG.warTent = function (b, x, z, r, h, ry, o) {
    var S = LG.S, C = { c: o.c, s: S.SILK, r: 0.92 }, T = { c: o.c2, s: S.SILK, r: 0.85 }, W = { c: o.pole || 0x4a3322, s: S.BARK, r: 0.9 }, Rp = { c: 0xa08a60, s: S.SILK, r: 0.95 }, y = LG.groundY(x, z), eave = h * 0.4, PI2 = Math.PI * 2, n = Math.max(8, Math.round(r * 2.4)), i, a, gap = Math.min(0.5, 1.1 / r), cs = Math.cos(ry), sn = Math.sin(ry);
    function put(g, lk, px, py, pz, rx, qy, rz, sx, sy, sz) { b.add(g, lk, x + px * cs + pz * sn, y + py, z - px * sn + pz * cs, rx || 0, (qy || 0) + ry, rz || 0, sx, sy, sz); }
    // walls: cloth hung in folds from the eave, open at the door (local +z)
    var P = [], I = [], seg = n * 8, rows = [[-0.25, 1.035], [eave * 0.5, 0.985], [eave, 1]], q, m;
    for (q = 0; q < rows.length; q++) for (m = 0; m <= seg; m++) { a = gap + (PI2 - gap * 2) * m / seg; var f = r * rows[q][1] * (1 + 0.026 * Math.sin(a * n * 3.0) * (q === 2 ? 0.35 : 1) + 0.012 * Math.sin(a * 5 + q)); P.push(Math.sin(a) * f, rows[q][0], Math.cos(a) * f); }
    for (q = 0; q < rows.length - 1; q++) for (m = 0; m < seg; m++) { var A = q * (seg + 1) + m, B = A + seg + 1; I.push(A, A + 1, B, B, A + 1, B + 1, A, B, A + 1, B, B + 1, A + 1); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); var gn = g.toNonIndexed(); gn.computeVertexNormals(); put(gn, C, 0, 0, 0);
    // the roof hangs between the poles: concave panels meeting at the seams
    var prof = [[1.09, 0], [0.8, 0.19], [0.55, 0.42], [0.33, 0.68], [0.15, 0.9], [0.05, 1]], RP = [], RI = [], rs = n * 6;
    for (q = 0; q < prof.length; q++) for (m = 0; m <= rs; m++) { a = m / rs * PI2; var sag = 0.5 - 0.5 * Math.cos(a * n), rr = r * prof[q][0] * (1 - 0.035 * sag * prof[q][0]); RP.push(Math.sin(a) * rr, eave - 0.02 + (h - eave) * prof[q][1] - sag * 0.09 * r * prof[q][0] * (1 - prof[q][1]) * 0.6, Math.cos(a) * rr); }
    for (q = 0; q < prof.length - 1; q++) for (m = 0; m < rs; m++) { A = q * (rs + 1) + m; B = A + rs + 1; RI.push(A, A + 1, B, B, A + 1, B + 1); }
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(RP, 3)); g.setIndex(RI); g.computeVertexNormals(); put(g, C, 0, 0, 0);
    for (i = 0; i < n; i++) {
      a = i / n * PI2; var ca = Math.sin(a), sa = Math.cos(a), er = r * 1.09;
      // seams, eave poles, scallops, ropes to pegs
      put(LG.tube(prof.map(function (v) { return [ca * r * v[0], eave + 0.015 + (h - eave) * v[1], sa * r * v[0]]; }), function () { return 0.028; }, 14, 5), T, 0, 0, 0);
      put(LG.cyl(0.035, 0.045, eave + 0.3, 6), W, ca * r * 1.0, eave / 2 - 0.12, sa * r * 1.0);
      for (m = 0; m < 3; m++) { var a2 = a + (m + 0.5) / 3 * PI2 / n, sc = PI2 * er / n / 6 * 0.98; put(new THREE.CircleGeometry(sc, 8, Math.PI, Math.PI), T, Math.sin(a2) * er * 0.985, eave - 0.05, Math.cos(a2) * er * 0.985, 0, a2, 0); }
      if (Math.abs(sa) < 0.93 || sa < 0) { put(LG.tube([[ca * er, eave, sa * er], [ca * (er + 0.9), eave * 0.42, sa * (er + 0.9)], [ca * (er + 1.7), 0, sa * (er + 1.7)]], function () { return 0.014; }, 6, 4), Rp, 0, 0, 0); put(LG.cyl(0.02, 0.035, 0.4, 5), W, ca * (er + 1.72), 0.08, sa * (er + 1.72), sa * 0.4, 0, -ca * 0.4); }
    }
    put(new THREE.TorusGeometry(r * 1.09, 0.035, 5, n * 4).rotateX(Math.PI / 2), T, 0, eave - 0.02, 0);
    // door flaps gathered to the sides, darkness and a mat within
    [-1, 1].forEach(function (k) { put(LG.flute([[0.26, 0], [0.2, eave * 0.25], [0.11, eave * 0.42], [0.17, eave * 0.62], [0.3, eave * 0.98]], 7, 0.35, 42), T, k * Math.sin(gap) * r * 1.0, 0, Math.cos(gap) * r * 1.01, 0, 0, 0, 1, 1, 0.6); });
    put(LG.cyl(r * 0.93, r * 0.93, 0.03, 20), { c: 0x2a1a12, s: S.SILK, r: 0.98 }, 0, 0.04, 0); put(LG.cyl(0.07, 0.09, h + 0.5, 8), W, 0, (h + 0.5) / 2 - 0.1, 0);
    put(LG.lathe([[0.03, 0], [0.13, 0.05], [0.15, 0.13], [0.05, 0.22], [0.08, 0.3], [0.02, 0.4], [0.001, 0.62]], 14), { c: 0xb08a40, s: S.GOLD, m: 1, r: 0.4 }, 0, h + 0.15, 0);
    if (o.flag) { var pf = new THREE.PlaneGeometry(1.5, 0.55, 8, 1), pp = pf.attributes.position; for (i = 0; i < pp.count; i++) { var u = pp.getX(i) / 1.5 + 0.5; pp.setY(i, pp.getY(i) * (1 - u * 0.8)); pp.setZ(i, Math.sin(u * 7) * 0.13 * u); } pf.computeVertexNormals(); var bk = pf.clone().rotateY(Math.PI).translate(-1.5, 0, 0).scale(1, 1, 1); [pf.translate(0.75, 0, 0), null].forEach(function (G1) { if (G1) put(G1, { c: o.flag, s: S.SILK, r: 0.8, w: 0.2 }, 0.05, h + 1.0, 0); }); put(LG.cyl(0.02, 0.025, 1.0, 6), W, 0, h + 0.8, 0); }
  };
  /* a campfire: a ring of stones, charred logs leaning together, a bed of embers */
  LG.campfire = function (b, x, z, r, seed) {
    var S = LG.S, y = LG.groundY(x, z), q = LG.rng(seed || 5), i, a;
    for (i = 0; i < 13; i++) { a = i / 13 * Math.PI * 2; var s = 0.24 + q() * 0.14, g = new THREE.IcosahedronGeometry(s, 1), p = g.attributes.position; for (var k = 0; k < p.count; k++) { var f = 0.86 + 0.2 * Math.abs(Math.sin(p.getX(k) * 19 + i) * Math.cos(p.getZ(k) * 23 + p.getY(k) * 11)); p.setXYZ(k, p.getX(k) * f, p.getY(k) * f * 0.8, p.getZ(k) * f); } g.computeVertexNormals(); b.add(g, { c: i % 3 ? 0x7a7068 : 0x5a524c, s: S.ROCK, r: 0.95 }, x + Math.cos(a) * r, y + s * 0.35, z + Math.sin(a) * r, 0, q() * 6, 0); }
    for (i = 0; i < 8; i++) { a = i / 8 * Math.PI * 2 + q() * 0.4; b.add(LG.tube([[Math.cos(a) * r * 0.74, 0.02, Math.sin(a) * r * 0.74], [Math.cos(a) * r * 0.34, r * 0.38, Math.sin(a) * r * 0.34], [-Math.cos(a) * r * 0.1, r * 0.86, -Math.sin(a) * r * 0.1]], function (t) { return r * (0.085 - t * 0.02); }, 6, 7), { c: i % 2 ? 0x3a2a1e : 0x241a14, s: S.BARK, r: 1 }, x, y, z); }
    for (i = 0; i < 26; i++) { a = i * 2.4; var d = Math.sqrt(i / 26) * r * 0.7; b.add(new THREE.DodecahedronGeometry(0.1 + q() * 0.07, 0), i % 3 ? { c: 0xff4a12, e: 1.1, r: 1 } : { c: 0x1c1512, r: 1 }, x + Math.cos(a) * d, y + 0.05, z + Math.sin(a) * d, a, a * 2, 0); }
  };
  /* a rakshasa totem: a post wound with rope, carved rings, a horned skull and a brazier of coals */
  LG.totem = function (b, x, z, ry) {
    var S = LG.S, W = { c: 0x4a3626, s: S.BARK, r: 0.92 }, B = { c: 0xd8ccb0, s: S.MARBLE, r: 0.6 }, y = LG.groundY(x, z), Rp = { c: 0x8a744c, s: S.SILK, r: 0.95 }, D = { c: 0x120c08, r: 0.9 }, cs = Math.cos(ry), sn = Math.sin(ry), i;
    function put(g, lk, px, py, pz, rx, qy, rz, sx, sy, sz) { b.add(g, lk, x + px * cs + pz * sn, y + py, z - px * sn + pz * cs, rx || 0, (qy || 0) + ry, rz || 0, sx, sy, sz); }
    put(LG.flute([[0.44, -0.4], [0.38, 0.4], [0.33, 2.2], [0.36, 2.4], [0.3, 2.6], [0.28, 4.3], [0.36, 4.5], [0.3, 4.7]], 7, 0.12, 28), W, 0, 0, 0);
    [0.9, 1.0, 1.1, 3.3, 3.4].forEach(function (v) { put(new THREE.TorusGeometry(0.36 - v * 0.012, 0.045, 6, 18).rotateX(Math.PI / 2), Rp, 0, v, 0, 0.05, 0, 0.04); });
    // the skull: cranium, muzzle, sockets, sweeping horns
    put(new THREE.SphereGeometry(0.27, 18, 14), B, 0, 3.0, 0.36, -0.2, 0, 0, 0.95, 1.05, 0.8); put(LG.lathe([[0.17, 0], [0.15, 0.2], [0.1, 0.42], [0.06, 0.5], [0.001, 0.52]], 14), B, 0, 2.95, 0.5, Math.PI - 0.55, 0, 0, 1, 1, 0.75);
    [-1, 1].forEach(function (k) { put(new THREE.SphereGeometry(0.075, 10, 8), D, k * 0.11, 3.0, 0.555, 0, 0, 0, 1, 1.15, 0.5); put(new THREE.SphereGeometry(0.03, 8, 6), D, k * 0.04, 2.6, 0.71); put(LG.tube([[k * 0.2, 3.12, 0.3], [k * 0.62, 3.2, 0.3], [k * 0.95, 3.62, 0.36], [k * 0.86, 4.15, 0.5]], function (t) { return 0.085 * (1 - t * 0.92); }, 20, 9), B, 0, 0, 0); });
    // iron basket of embers on top
    put(LG.lathe([[0.1, 0], [0.3, 0.06], [0.42, 0.26], [0.45, 0.44], [0.4, 0.42], [0.3, 0.2]], 14), { c: 0x2a2624, s: S.PLATE, m: 0.7, r: 0.6 }, 0, 4.68, 0); for (i = 0; i < 9; i++) { var a = i * 2.4, q = Math.sqrt(i / 9) * 0.3; put(new THREE.DodecahedronGeometry(0.12, 0), i % 3 ? { c: 0xff5a1a, e: 1.6, r: 0.9 } : { c: 0x2a1a14, r: 1 }, Math.cos(a) * q, 5.0 + (i % 2) * 0.05, Math.sin(a) * q, a, a, 0); }
    for (i = 0; i < 5; i++) put(LG.lathe([[0.012, 0], [0.03, 0.03], [0.008, 0.2]], 6), B, (i - 2) * 0.13, 2.15 - Math.abs(i - 2) * -0.06, 0.37 - Math.abs(i - 2) * 0.03, Math.PI, 0, 0);
  };

  /* a turned shape whose radius swells and dips round it: fluted shafts, gathered curtains, tied drapes */
  LG.flute = function (prof, lobes, depth, seg) {
    var g = new THREE.LatheGeometry(prof.map(function (p) { return new THREE.Vector2(Math.max(1e-4, p[0]), p[1]); }), seg || lobes * 4), p = g.attributes.position;
    for (var i = 0; i < p.count; i++) { var x = p.getX(i), z = p.getZ(i), k = 1 - depth * (0.5 + 0.5 * Math.cos(Math.atan2(x, z) * lobes)); p.setX(i, x * k); p.setZ(i, z * k); }
    g.computeVertexNormals();
    // close the seam: the first and last columns share their normals
    var n = g.attributes.normal, m = prof.length, last = p.count - m;
    for (i = 0; i < m; i++) { var ax = n.getX(i) + n.getX(last + i), ay = n.getY(i) + n.getY(last + i), az = n.getZ(i) + n.getZ(last + i), l = Math.hypot(ax, ay, az) || 1; n.setXYZ(i, ax / l, ay / l, az / l); n.setXYZ(last + i, ax / l, ay / l, az / l); }
    return g;
  };

  /* several geometries as one (positions and normals only) */
  LG.joinGeo = function (list) {
    var p = [], n = [];
    list.forEach(function (g) { g = g.index ? g.toNonIndexed() : g; if (!g.attributes.normal) g.computeVertexNormals(); var a = g.attributes.position.array, b = g.attributes.normal.array; for (var i = 0; i < a.length; i++) { p.push(a[i]); n.push(b[i]); } });
    var o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return o;
  };

  /* flowers: an open five-petalled bloom, and a full marigold head */
  var _bloom, _mari;
  function petals(rings) {
    var P = [], N = [];
    rings.forEach(function (R) {
      for (var i = 0; i < R.n; i++) {
        var a = i / R.n * PI * 2 + (R.a || 0), w = PI / R.n * 1.15, c = function (t, r, y) { return [Math.cos(t) * r, y, Math.sin(t) * r]; };
        var o = c(a, 0.12, R.y0), l = c(a - w, R.r * 0.72, R.y1), m = c(a + w, R.r * 0.72, R.y1), e = c(a, R.r, R.y2);
        [o, m, l, l, m, e].forEach(function (v) { P.push(v[0], v[1], v[2]); var q = [v[0] * 0.7, 0.75, v[2] * 0.7], h = Math.hypot(q[0], q[1], q[2]); N.push(q[0] / h, q[1] / h, q[2] / h); });
      }
    });
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
  }
  LG.bloom = function () { return _bloom || (_bloom = petals([{ n: 5, r: 1, y0: 0, y1: 0.3, y2: 0.22 }, { n: 5, r: 0.45, a: 0.6, y0: 0.05, y1: 0.42, y2: 0.5 }])); };
  LG.marigold = function () { return _mari || (_mari = petals([{ n: 9, r: 1, y0: 0.1, y1: 0.15, y2: -0.05 }, { n: 8, r: 0.82, a: 0.3, y0: 0.2, y1: 0.45, y2: 0.36 }, { n: 6, r: 0.55, a: 0.1, y0: 0.35, y1: 0.7, y2: 0.72 }])); };

  /* a heap of fruit (or anything else) on a tray: rows that narrow as they rise, each piece turned its own way */
  LG.heap = function (b, name, lk, x, y, z, nx, nz, h, r, rot, layers) {
    var g = LG.model(name), s = h / g.userData.h, c = Math.cos(rot || 0), sn = Math.sin(rot || 0), step = h * 1.02;
    for (var L = 0; L < (layers || 2); L++) for (var i = 0; i < nx - L; i++) for (var j = 0; j < nz - L; j++) {
      if (nx - L < 1 || nz - L < 1) return;
      var lx = (i - (nx - L - 1) / 2) * step + (r() - 0.5) * h * 0.14, lz = (j - (nz - L - 1) / 2) * step + (r() - 0.5) * h * 0.14, sc = s * (0.9 + r() * 0.2);
      b.add(g, lk, x + lx * c + lz * sn, y + L * h * 0.72, z - lx * sn + lz * c, (r() - 0.5) * 1.1, r() * 6.28, (r() - 0.5) * 1.1, sc, sc, sc);
    }
  };

  /* ---------------------------------------------------------------- shrubs */
  var greens = {};
  LG.bush = function (x, y, z, rad, o) {
    o = o || {}; var kind = o.kind || 'small', G = greens[kind] || (greens[kind] = { b: LG.Builder(), out: [] }), r = OASIS.Kit.rng(Math.floor(x * 131 + z * 71 + y * 17) >>> 0);
    var card = new THREE.PlaneGeometry(1, 1), H = o.h || rad, n = o.n || Math.round(16 + rad * 18), cc = new THREE.Color();
    for (var i = 0; i < n; i++) {
      var u = r() * 1.7 - 0.7, a = r() * PI * 2, s = Math.sqrt(Math.max(0, 1 - u * u)), k = 0.55 + 0.45 * Math.sqrt(r()), px = Math.cos(a) * s * k, py = u * k, pz = Math.sin(a) * s * k, sz = rad * (0.75 + r() * 0.5);
      cc.set(o.c || 0x3a6a2a).offsetHSL((r() - 0.5) * 0.03, (r() - 0.5) * 0.1, (r() - 0.5) * 0.07 + py * 0.05);
      G.b.add(card, { c: cc.getHex(), r: 0.8, w: 0.06 + 0.1 * r() }, x + px * rad, y + H * 0.6 + py * H, z + pz * rad, r() * 3, r() * 3, r() * 3, sz, sz, sz);
      var l = Math.hypot(px, py + 0.5, pz) || 1; G.out.push([px / l, (py + 0.5) / l, pz / l]);
    }
    if (o.flower != null && o.b) for (i = 0; i < (o.nf || 14); i++) {
      a = r() * PI * 2; u = r() * 0.95; s = Math.sqrt(1 - u * u); var f = (o.fs || 0.07) * (0.8 + r() * 0.5);
      o.b.add(o.mari ? LG.marigold() : LG.bloom(), { c: o.flower, r: 0.75, e: 0.03 }, (o.lx == null ? x : o.lx) + Math.cos(a) * s * rad * 1.04, (o.ly == null ? y : o.ly) + H * 0.6 + u * H * 1.04, (o.lz == null ? z : o.lz) + Math.sin(a) * s * rad * 1.04, Math.sin(a) * s * 1.1, 0, -Math.cos(a) * s * 1.1, f, f, f);
    }
  };
  LG.buildGreens = function (scene) {
    Object.keys(greens).forEach(function (k) {
      var G = greens[k], g = G.b.build(), n = g.attributes.normal; g.setAttribute('uv', LG.cardUV(g));
      for (var i = 0; i < n.count; i++) { var o = G.out[(i / 6) | 0]; n.setXYZ(i, o[0], o[1], o[2]); }
      var m = new THREE.Mesh(g, LG.leafMat(LG.leafTexture(k))); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'greens.' + k; scene.add(m);
    });
    greens = {};
  };

  /* ---------------------------------------------------------------- doors: joined leaves, as a carpenter makes them */
  var TEAK = { c: 0x74431f, s: S.WOOD, r: 0.55 }, TEAKD = { c: 0x5c3216, s: S.WOOD, r: 0.6 }, TCARV = { c: 0x7c4a24, s: S.CARVED, r: 0.62 };
  var DBRASS = { c: 0xd8a24a, s: S.GOLD, m: 1, r: 0.34 }, DIRON = { c: 0x4a4642, s: S.PLATE, m: 0.85, r: 0.5 }, DIRON2 = { c: 0x2e2b29, s: S.PLATE, m: 0.85, r: 0.42 };
  /* flat triangles -> geometry. T: [[a, b, c]...] wound so that the normal faces out */
  function facets(T) {
    var P = [], N = [];
    T.forEach(function (t) {
      var a = t[0], b = t[1], c = t[2], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
      t.forEach(function (v) { P.push(v[0], v[1], v[2]); N.push(nx / l, ny / l, nz / l); });
    });
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
  }
  /* a raised field with bevelled edges, standing d proud of z = 0, facing +z */
  function field(w, h, d, bev) {
    var X = w / 2, Y = h / 2, x = X - bev, y = Y - bev, A = [-X, -Y, 0], B = [X, -Y, 0], C = [X, Y, 0], E = [-X, Y, 0], a = [-x, -y, d], b = [x, -y, d], c = [x, y, d], e = [-x, y, d];
    return facets([[a, b, c], [a, c, e], [A, B, b], [A, b, a], [B, C, c], [B, c, b], [C, E, e], [C, e, c], [E, A, a], [E, a, e]]);
  }
  /* a strap hinge lying on z = 0: a tapering band with a leaf-shaped end */
  function strap(L, h0, h1, d) {
    var top = [[0, h0], [L * 0.72, h1], [L * 0.8, h1 * 2.1], [L * 0.9, h1 * 1.5], [L, 0]], T = [];
    for (var i = 0; i < top.length - 1; i++) {
      var p = top[i], q = top[i + 1], a = [p[0], -p[1], d], b = [q[0], -q[1], d], c = [q[0], q[1], d], e = [p[0], p[1], d], a0 = [p[0], -p[1], 0], b0 = [q[0], -q[1], 0], c0 = [q[0], q[1], 0], e0 = [p[0], p[1], 0];
      T.push([a, b, c], [a, c, e], [e, c, c0], [e, c0, e0], [b, a, a0], [b, a0, b0]);
    }
    return facets(T);
  }
  /* a lotus carved on the panel: a boss and a ring of petals, facing +z */
  function lotus(b, lk, x, y, z, r, f, n) {
    var pet = new THREE.SphereGeometry(1, 6, 4), k = n || 10;
    for (var i = 0; i < k; i++) { var a = i / k * PI * 2; b.add(pet, lk, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, z, 0, 0, a, r * 0.36, r * 0.17, r * 0.13); }
    b.add(new THREE.SphereGeometry(1, 8, 5), lk, x, y, z + f * r * 0.04, 0, 0, 0, r * 0.3, r * 0.3, r * 0.2);
  }
  /* the same lotus cut simply, for house doors: eight ridged petals */
  var _star;
  function star() {
    if (_star) return _star; var T = [], c = [0, 0, 1];
    for (var i = 0; i < 16; i++) { var a = i / 16 * PI * 2, b = (i + 1) / 16 * PI * 2, ra = i % 2 ? 0.5 : 1, rb = i % 2 ? 1 : 0.5; T.push([c, [Math.cos(a) * ra, Math.sin(a) * ra, 0], [Math.cos(b) * rb, Math.sin(b) * rb, 0]]); }
    return (_star = facets(T));
  }
  /* a ring handle hanging from a boss */
  function pull(b, lk, x, y, z, r, f, big) {
    if (big) {   // a lion's face holds the ring in its mouth
      LG.put(b, 'lionhead', { c: 0xffd890, s: S.GOLD, m: 1, r: 0.36, plain: true }, x, y - r * 0.4, z - f * 0.06, f > 0 ? 0 : PI, r * 2.4);
      b.add(new THREE.TorusGeometry(r, r * 0.13, 8, 22), lk, x, y - r * 0.75, z + f * r * 0.62, 0.12 * f, 0, 0);
      return;
    }
    var lo = r < 0.06;
    b.add(new THREE.CylinderGeometry(r * 0.78, r * 0.9, 0.02, lo ? 8 : 14), lk, x, y, z + f * 0.008, PI / 2, 0, 0);
    if (!lo) b.add(new THREE.SphereGeometry(r * 0.32, 8, 5), lk, x, y, z + f * 0.03);
    b.add(new THREE.TorusGeometry(r, r * 0.14, lo ? 4 : 6, lo ? 10 : 16), lk, x, y - r * 0.8, z + f * 0.045, 0.1 * f, 0, 0);
  }
  LG.doorLeaf = function (b, w, h, o) {
    o = o || {}; var T = 0.09, f, i, j, big = h > 4.6, st = Math.min(0.2, w * 0.14) * (big ? 1.25 : 1), stud = new THREE.SphereGeometry(1, 7, 4), faces = o.lite ? [1] : [1, -1];
    function box(lk, x0, x1, y0, y1, t) { b.add(LG.box(x1 - x0, y1 - y0, t), lk, (x0 + x1) / 2, (y0 + y1) / 2, 0); }
    if (o.heavy) {   // the treasury: iron plates riveted in bands, a great bolt and its keyhole
      box(DIRON, 0, w, 0, h, 0.12);
      var nb = Math.max(4, Math.round(h / 0.62));
      for (i = 0; i <= nb; i++) { var by = 0.09 + i * (h - 0.18) / nb; box(DIRON2, 0, w, by - 0.075, by + 0.075, 0.17); }
      box(DIRON2, 0, 0.13, 0, h, 0.18); box(DIRON2, w - 0.13, w, 0, h, 0.18); box(DIRON2, w * 0.5 - 0.06, w * 0.5 + 0.06, 0, h, 0.165);
      faces.forEach(function (f) {
        for (i = 0; i <= nb; i++) for (j = 0; j < 7; j++) b.add(stud, DBRASS, 0.07 + j * (w - 0.14) / 6, 0.09 + i * (h - 0.18) / nb, f * 0.09, 0, 0, 0, 0.026, 0.026, 0.02);
        b.add(LG.box(0.34, 0.4, 0.06), DBRASS, w - 0.34, h * 0.46, f * 0.1); b.add(LG.box(0.05, 0.12, 0.02), { c: 0x080605, r: 1 }, w - 0.34, h * 0.43, f * 0.135); b.add(stud, { c: 0x080605, r: 1 }, w - 0.34, h * 0.46 + 0.05, f * 0.128, 0, 0, 0, 0.045, 0.045, 0.012);
        b.add(new THREE.CylinderGeometry(0.035, 0.035, w * 0.62, 10), DBRASS, w * 0.56, h * 0.62, f * 0.13, 0, 0, PI / 2);
        [0.36, 0.76].forEach(function (u) { b.add(LG.box(0.07, 0.15, 0.08), DIRON2, w * u, h * 0.62, f * 0.12); });
        pull(b, DBRASS, w - 0.34, h * 0.38, f * 0.09, 0.1, f);
      });
    } else {
      // the frame: two stiles, a deep bottom rail, a lock rail and a top rail; between them panels set back in the frame
      var rails = [[0, 0.34 * (big ? 1.25 : 1)]], np = big ? 4 : h > 3.2 ? 3 : 2, top = h - 0.2 * (big ? 1.2 : 1), y0 = rails[0][1], ph = (top - y0 - (np - 1) * 0.17) / np;
      for (i = 1; i < np; i++) { var ry = y0 + i * ph + (i - 1) * 0.17; rails.push([ry, ry + 0.17]); }
      rails.push([top, h]);
      box(TEAK, 0, st, 0, h, T); box(TEAK, w - st, w, 0, h, T);
      rails.forEach(function (q) { box(TEAK, st, w - st, q[0], q[1], T - 0.008); });
      for (i = 0; i < np; i++) {
        var a0 = rails[i][1], a1 = rails[i + 1][0], cy = (a0 + a1) / 2, pw = w - st * 2, hh = a1 - a0;
        box(TEAKD, st, w - st, a0, a1, 0.03);
        faces.forEach(function (f) {
          // moulding round the panel, a raised field, and a carved lotus on it
          var fl = field(pw - 0.1, hh - 0.1, 0.022, 0.045), m = 0.022;
          b.add(fl, o.lite || i % 2 ? TCARV : TEAK, st + pw / 2, cy, f * 0.015, 0, f > 0 ? 0 : PI, 0);
          [[st, st + m, a0, a1], [w - st - m, w - st, a0, a1]].forEach(function (q) { b.add(new THREE.BoxGeometry(q[1] - q[0], q[3] - q[2], 0.02), TEAKD, (q[0] + q[1]) / 2, (q[2] + q[3]) / 2, f * 0.034); });
          [[a0, a0 + m], [a1 - m, a1]].forEach(function (q) { b.add(new THREE.BoxGeometry(pw, q[1] - q[0], 0.02), TEAKD, w / 2, (q[0] + q[1]) / 2, f * 0.034); });
          var lr = Math.min(pw, hh) * (o.lite ? 0.24 : 0.27);
          if (o.lite) b.add(star(), TEAK, w / 2, cy, 0.036, 0, 0, 0, lr, lr, 0.03); else lotus(b, i % 2 === 0 && big ? DBRASS : TEAK, w / 2, cy, f * 0.037, lr, f, 12);
          if (!o.lite) [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) { b.add(stud, DBRASS, w / 2 + q[0] * (pw / 2 - 0.085), cy + q[1] * (hh / 2 - 0.085), f * 0.034, 0, 0, 0, 0.018, 0.018, 0.012); });
        });
      }
      box(TEAKD, w - 0.03, w - 0.002, 0.01, h - 0.01, T + 0.024);                                       // the meeting edge
      faces.forEach(function (f) {
        var zf = f * T / 2;
        if (!o.lite) {
          b.add(LG.box(w - 0.05, rails[0][1] * 0.62, 0.012), { c: 0xc89a4a, s: S.GOLD, m: 0.95, r: 0.42 }, w / 2, rails[0][1] * 0.42, zf + f * 0.004);   // a brass kick plate
          for (j = 0; j < 9; j++) b.add(stud, DBRASS, 0.07 + j * (w - 0.14) / 8, rails[0][1] * 0.8, zf + f * 0.004, 0, 0, 0, 0.014, 0.014, 0.01);
        }
        // strap hinges, nailed on, with the pin at the edge
        var hs = big ? [0.62, h * 0.36, h * 0.66, h - 0.42] : h > 3 ? [0.5, h * 0.5, h - 0.4] : [0.45, h - 0.4], L = w * (big ? 0.62 : 0.68), sg = strap(L, 0.055 * (big ? 1.4 : 1), 0.022 * (big ? 1.4 : 1), 0.012);
        hs.forEach(function (y) {
          b.add(sg, o.lite ? DIRON2 : DBRASS, 0, y, zf, f > 0 ? 0 : PI, 0, 0);
          if (!o.lite) for (j = 0; j < 4; j++) b.add(stud, DBRASS, 0.08 + j * L * 0.2, y, zf + f * 0.013, 0, 0, 0, 0.016, 0.016, 0.012);
          if (f > 0) b.add(new THREE.CylinderGeometry(0.028, 0.028, 0.2, 8), o.lite ? DIRON2 : DBRASS, -0.005, y, 0.0);
        });
        pull(b, DBRASS, w - st * 0.5 - (big ? 0.1 : 0), Math.min(1.25, h * 0.45), zf + f * 0.006, big ? 0.13 : o.lite ? 0.055 : 0.08, f, big);
      });
    }
    return b;
  };

  /* ---------------------------------------------------------------- foundations */
  /* the lowest and highest ground under a rectangle w x d turned by rot */
  LG.groundSpan = function (x, z, rot, w, d) {
    var c = Math.cos(rot), s = Math.sin(rot), lo = 1e9, hi = -1e9, nx = Math.max(2, Math.ceil(w / 4)), nz = Math.max(2, Math.ceil(d / 4));
    for (var i = 0; i <= nx; i++) for (var j = 0; j <= nz; j++) { var lx = (i / nx - 0.5) * w, lz = (j / nz - 0.5) * d, h = LG.height(x + lx * c + lz * s, z - lx * s + lz * c); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    return [lo, hi];
  };
  /* a battered stone base from y down into the land, in local coordinates of a builder whose origin is world height gy.
     It is only built as deep as the slope needs. */
  LG.foundation = function (b, look, lx, lz, w, d, y, x, z, rot, gy) {
    var c = Math.cos(rot), s = Math.sin(rot), sp = LG.groundSpan(x + lx * c + lz * s, z - lx * s + lz * c, rot, w, d), bottom = sp[0] - gy - 0.8;
    if (bottom > y - 0.1) return 0;
    var h = y - bottom, n = Math.max(1, Math.ceil(h / 1.6));
    for (var i = 0; i < n; i++) { var o = i * 0.14, y1 = y - i * h / n, y0 = y - (i + 1) * h / n; b.add(LG.box(w + o * 2, y1 - y0, d + o * 2), look, lx, (y0 + y1) / 2, lz); }
    return h;
  };
})();
