/* CROWNLANDS building blocks: a town is hundreds of houses, so each design is modelled once at three levels of detail
   and stamped wherever it is needed. Only what the eye (or the sun's shadow) can see is sent to the graphics card.
     B = CL.Blocks(scene)
     B.def('cottage', [near, middle, far], {near: 48, mid: 230, far: 1500, r: 6, h: 9})   geometries from CL.Mason
     B.put('cottage', x, y, z, yaw, scale, [r, g, b])       tint colours the plaster
     B.big(near, far, x, y, z, yaw, distance, radius)       one-off landmarks with a simple far twin
     B.done()   B.update(camera)                                                                                        */
(function () {
  'use strict';
  var CL = window.CL, K = OASIS.Kit, ML = CL.ML, W = CL.T, V3 = THREE.Vector3, PI = Math.PI;

  CL.Blocks = function (scene) {
    var D = {}, list = [], bigs = [], fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sp = new THREE.Sphere(), Q = new THREE.Quaternion(), up = new V3(0, 1, 0), M = new THREE.Matrix4(), ls = new V3(1e9, 0, 0), ld = new V3(), dir = new V3(), fresh = true, B = { n: 0 };
    B.def = function (name, geos, o) { D[name] = { name: name, g: geos, o: Object.assign({ near: 46, mid: 230, far: 1700, r: 7, h: 9 }, o), at: [], mesh: [], shade: [] }; };
    B.has = function (n) { return !!D[n]; };
    B.put = function (name, x, y, z, yaw, s, tint) { if (name === 'crates') return CL.Royal.heap(B, x, y, z, yaw || 0); var d = D[name], t = tint || [1, 1, 1], i = { d: d, x: x, y: y, z: z, c: t, k: d.o.prop ? s || 1 : 1, m: new Float32Array(16) }; s = s || 1; M.compose(new V3(x, y, z), Q.setFromAxisAngle(up, yaw || 0), new V3(s, s, s)); M.toArray(i.m); d.at.push(i); B.n++; return i; };
    B.big = function (near, far, x, y, z, yaw, dist, r, h) { function mk(g, sh) { if (!g) return null; var m = new THREE.Mesh(g, W.mat()); m.position.set(x, y, z); m.rotation.y = yaw; m.castShadow = sh; m.receiveShadow = true; m.userData.lod = false; m.updateMatrixWorld(); scene.add(m); return m; } var o = { a: mk(near, true), b: mk(far, false), x: x, y: y + (h || r) / 2, z: z, d: dist, r: Math.max(r, h || 0) }; bigs.push(o); return o; };
    B.done = function () {
      Object.keys(D).forEach(function (k) { var d = D[k], n = d.at.length; if (!n) return; d.g.forEach(function (g, i) { var cap = i ? n : Math.min(n, 60), m = new THREE.InstancedMesh(g, d.o.prop ? CL.Props.mat(d.o.mat) : W.matI(), cap); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.castShadow = i < 2 && d.o.cast !== false; m.receiveShadow = true; m.frustumCulled = false; m.userData.lod = false; m.userData.noCull = true; m.count = 0; m.name = 'block-' + k; scene.add(m); d.mesh.push(m); if (m.castShadow) d.shade.push(CL.twin(m, Math.min(n, 400))); }); list.push(d); });
    };
    B.update = function (cam) {
      cam.getWorldDirection(dir); if (!fresh && ls.distanceToSquared(cam.position) < .25 && ld.dot(dir) > .9998 && CL.shade.n % 90) return; fresh = false; ls.copy(cam.position); ld.copy(dir);
      pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm); var cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, i, k;
      for (k = 0; k < list.length; k++) {
        var d = list[k], o = d.o, c = [0, 0, 0], cs = [0, 0], G = d.mesh, TW = d.shade, nl = G.length; var rad = Math.max(o.r * 1.25, o.h * .62);
        for (i = 0; i < d.at.length; i++) {
          var a = d.at[i], dx = a.x - cx, dz = a.z - cz, r = Math.sqrt(dx * dx + dz * dz), rk = r / a.k; if (rk > o.far) continue; sp.center.set(a.x, a.y + o.h * a.k / 2, a.z); sp.radius = rad * a.k; 
          var l = rk < o.near ? 0 : rk < o.mid ? 1 : 2; if (l >= nl) l = nl - 1; if (l < TW.length && r < 230 && CL.shade.test(sp.center.x, sp.center.y, sp.center.z, sp.radius) && cs[l] < TW[l].instanceMatrix.count) TW[l].instanceMatrix.array.set(a.m, cs[l]++ * 16); sp.radius += .6; if (!fr.intersectsSphere(sp)) continue; var m = G[l], q = c[l]; if (q >= m.instanceMatrix.count) { l++; if (l >= nl) continue; m = G[l]; q = c[l]; } c[l]++; m.instanceMatrix.array.set(a.m, q * 16); var C = m.instanceColor.array; C[q * 3] = a.c[0]; C[q * 3 + 1] = a.c[1]; C[q * 3 + 2] = a.c[2];
        }
        for (i = 0; i < nl; i++) { G[i].count = c[i]; G[i].visible = c[i] > 0; if (c[i]) { G[i].instanceMatrix.updateRange.count = c[i] * 16; G[i].instanceMatrix.needsUpdate = true; G[i].instanceColor.updateRange.count = c[i] * 3; G[i].instanceColor.needsUpdate = true; } }
        for (i = 0; i < TW.length; i++) { TW[i].count = cs[i]; if (cs[i]) { TW[i].instanceMatrix.updateRange.count = cs[i] * 16; TW[i].instanceMatrix.needsUpdate = true; } }
      }
      for (i = 0; i < bigs.length; i++) { var b = bigs[i], e = Math.hypot(b.x - cx, b.z - cz, (b.y - cy) * .5), n = e < b.d, v = n && e < 140; if (!v) { sp.center.set(b.x, b.y, b.z); sp.radius = b.r; v = fr.intersectsSphere(sp); } b.a.visible = v && (n || !b.b); if (b.b) b.b.visible = v && !n; }
    };
    B.touch = function () { fresh = true; };
    return B;
  };

  /* ---------------------------------------------------------------- cheap shapes for the middle and far versions */
  function bx(b, w, h, d, x, y, z, o) { return b.geo(new THREE.BoxGeometry(w, h, d), x, y, z, Object.assign({ g: h >= w && h >= d ? 'y' : w >= d ? 'x' : 'z' }, o)); }
  function pane(b, w, h, x, y, z, ry, o) { b.push(x, y, z, ry); b.geo(new THREE.PlaneGeometry(w, h), 0, 0, 0, Object.assign({ L: 'metal', c: 0xffb86a, glow: 1.6, noSplash: 1 }, o)); b.pop(); }
  function prism(b, w, d, y, rise, o) {      // plain ridged roof with gables, ridge along z
    var ov = o.over == null ? .5 : o.over, D = d / 2 + ov, hw = w / 2 + ov, sl = rise / (w / 2), e = y + rise - sl * hw;
    [-1, 1].forEach(function (s) { b.sheet(1, 1, function (u, v) { return [s * hw * v, y + rise + .16 - (y + rise - e) * v, (u - .5) * 2 * D * s, u * 2 * D, v * hw * 1.3]; }, { L: o.L || 'shingle', c: o.c, vary: .08 }); b.sheet(1, 1, function (u, v) { return [s * hw * v, y + rise - .02 - (y + rise - e) * v, (.5 - u) * 2 * D * s, u * 2 * D, v * hw]; }, { L: 'planks', c: W.OAKD, ao: .5 });
      if (o.wall) b.sheet(1, 1, function (u, v) { var x = (u - .5) * w * (1 - v) * s; return [x, y + v * rise, s * (d / 2 - .05), x, v * rise]; }, { L: o.gable || 'plaster', c: o.wall }); });
  }
  function cone(b, r, h, seg, x, y, z, o) { return b.geo(new THREE.ConeGeometry(r, h, seg, 1, true), x, y + h / 2, z, Object.assign({ L: 'shingle', c: 0x3a4a68, uv: 'cyl', rad: r }, o)); }
  function tube(b, r, h, seg, x, y, z, o) { return b.geo(new THREE.CylinderGeometry(r, r * ((o && o.k) || 1), h, seg, 1, true), x, y + h / 2, z, Object.assign({ L: 'ashlar', c: W.STONE, uv: 'cyl', rad: r, g: 'x' }, o)); }
  W.bx = bx; W.pane = pane; W.prism = prism; W.cone = cone; W.tube = tube;

  /* the same house as W.house, drawn with a twentieth of the triangles; far = walls, roof and lit windows only */
  function plainHouse(b, w, d, floors, o, far) {
    var FH = 2.7, wall = o.wall || 0xd2c4a2, y = .35, f, W2 = w, D2 = d, oak = { L: 'beam', c: W.OAK }; b.base = 0; bx(b, w + .3, far ? 3 : 4.4, d + .3, 0, far ? -1.15 : -1.85, 0, { L: 'fieldstone', c: W.STONE });
    for (f = 0; f < floors; f++) {
      var jet = f ? .42 : 0, ww = w + jet * 2, dd = d + jet * 2, st = o.stone && !f; W2 = ww; D2 = dd; if (!far || !f || f === 1) bx(b, ww - .1, far ? FH * (f ? floors - 1 : 1) : FH, dd - .1, 0, y + (far ? FH * (f ? floors - 1 : 1) : FH) / 2, 0, st ? { L: 'fieldstone', c: W.STONE } : { L: 'plaster', c: wall, vary: .05 });
      if (!far && !st) for (var sd = 0; sd < 4; sd++) { var ax = sd < 2, sg = sd % 2 ? 1 : -1, L = ax ? ww : dd, off = (ax ? dd : ww) / 2, bays = Math.max(2, Math.round(L / 1.75)); b.push(ax ? 0 : sg * off, y, ax ? sg * off : 0, ax ? (sg > 0 ? 0 : PI) : sg * PI / 2); bx(b, L, .22, .1, 0, .1, 0, oak); bx(b, L, .22, .1, 0, FH - .1, 0, oak); for (var i = 0; i <= bays; i++) bx(b, .18, FH, .1, -L / 2 + i * L / bays + (i ? i === bays ? -.1 : 0 : .1), FH / 2, 0, oak); if (f || !ax) bx(b, L, .13, .1, 0, FH / 2, 0, oak); [-1, 1].forEach(function (s) { b.geo(new THREE.BoxGeometry(.15, FH * .95, .09), s * (L / 2 - L / bays / 2), FH / 2, 0, { L: 'beam', c: W.OAK, r: [0, 0, s * Math.atan2(L / bays, FH)], g: 'y' }); }); b.pop(); }
      var nw = Math.max(2, Math.round(w / 2.6)); for (i = 0; i < nw; i++) { var ux = -ww / 2 + (i + .5) * ww / nw; if (!f && Math.abs(ux - (o.door || 0)) < 1.25) continue; pane(b, far ? .8 : .95, far ? 1 : 1.15, ux, y + FH * .56, dd / 2 + .07, 0); if (!far) { [-1, 1].forEach(function (s) { bx(b, .4, 1.1, .05, ux + s * .7, y + FH * .56, dd / 2 + .08, { c: o.paint || W.OAKL }); }); pane(b, .9, 1.05, ux, y + FH * .56, -dd / 2 - .07, PI); } }
      if (!f) { bx(b, 1.1, 2.1, .1, o.door || 0, y + 1.05, d / 2 + .06, { c: W.OAKD }); if (!far) bx(b, 2.1, .1, 1, o.door || 0, y + 2.75, d / 2 + .45, { L: 'shingle', c: o.roofc || W.TILE[0] }); }
      y += FH;
    }
    var rise = o.thatch ? W2 * .52 : W2 * .56; prism(b, W2, D2, y, rise + (o.thatch ? .3 : 0), { L: o.thatch ? 'thatch' : 'shingle', c: o.thatch ? W.THATCH : o.roofc || W.TILE[0], wall: o.stone && floors === 1 ? W.OAKL : wall, gable: o.stone && floors === 1 ? 'planks' : 'plaster' });
    if (!far) [-1, 1].forEach(function (s) { bx(b, .17, rise, .1, 0, y + rise / 2, s * (D2 / 2), oak); [-1, 1].forEach(function (t) { b.beam(t * W2 * .28, y, s * D2 / 2, t * .1, y + rise * .55, s * D2 / 2, .13); }); });
    bx(b, .85, rise + 1.2, .85, w * .28, y + rise * .5 + .1, -d * .18, { L: 'fieldstone', c: W.STONED }); b.top = y + rise;
  }
  /* near / middle / far of one house design. extra(b, level) adds a shop front, a porch, washing... */
  CL.houseSet = function (B, name, w, d, floors, o, extra, oo) {
    var a = CL.Mason(o.seed || 500), m = CL.Mason(o.seed || 500), f = CL.Mason(o.seed || 500); o = Object.assign({ wall: 0xd8c8a8 }, o); W.house(a, w, d, floors, o); a.box(w + .3, 3.4, d + .3, 0, -2.4, 0, { L: 'fieldstone', c: W.STONE, ch: .06 }); plainHouse(m, w, d, floors, o, false); plainHouse(f, w, d, floors, o, true); if (extra) { extra(a, 0); extra(m, 1); extra(f, 2); }
    B.def(name, [a.build(), m.build(), f.build()], Object.assign({ r: Math.hypot(w, d) / 2 + 1, h: a.top + 1, w: w, d: d, top: a.top, chim: a.smokes[0], lamp: W.lanternAt && W.lanternAt.clone() }, oo)); W.lanternAt = null; return CL.HD[name] = { w: w, d: d, fr: w + (floors > 1 ? .9 : .4), top: a.top, chim: a.smokes[0] ? a.smokes[0].clone() : null, shop: o.shop, lamp: new V3((o.door || 0) + .95, 2.3, d / 2 + .5) };
  };
  CL.HD = {};
  function awning(b, x, y, z, w, c1, c2, lv) { var n = lv > 1 ? 1 : Math.round(w / .42); for (var k = 0; k < n; k++) b.sheet(1, lv ? 1 : 4, function (u, v) { return [x - w / 2 + (k + u) * w / n, y - v * .6 - Math.sin(v * PI) * .06, z + v * 1.35, (k + u) * .4, v * 1.4]; }, { L: 'cloth', c: k % 2 ? c1 : c2, vary: .06 }); if (lv < 2) [-1, 1].forEach(function (s) { b.beam(x + s * w / 2, y - .75, z, x + s * w / 2, y - .58, z + 1.3, .05); }); }
  W.awning = awning;
  function sign(b, x, y, z, c, lv, shape) { if (lv > 1) return; b.beam(x, y + .55, z, x, y + .55, z + 1.25, .07, { L: 'metal', c: W.IRON }); b.box(.07, .72, .92, x, y, z + .72, { c: 0x4a3422 }); if (!lv) { [-1, 1].forEach(function (s) { b.box(.02, .5, .66, x + s * .045, y, z + .72, { L: 'plaster', c: c }); }); var g = shape === 'round' ? new THREE.TorusGeometry(.15, .035, 6, 16) : shape === 'cup' ? new THREE.CylinderGeometry(.13, .1, .26, 10) : new THREE.OctahedronGeometry(.17, 0); [-1, 1].forEach(function (s) { b.geo(g, x + s * .07, y, z + .72, { L: 'metal', c: 0xd8a848, r: [0, PI / 2, 0] }); }); } }
  W.sign = sign;

  /* every design used in the villages and in Highcrown */
  CL.designs = function (B) {
    var P = [0x4a5a4a, 0x5a3428, 0x3a4a5c, 0x6a5232], T = W.TILE, H = CL.houseSet, slate = 0x46505e, terra = 0x7e3f28, moss = 0x55583c;
    H(B, 'cot1', 6.2, 7.2, 1, { thatch: 1, seed: 501, paint: P[0], door: .9 }); H(B, 'cot2', 8.2, 6.2, 1, { thatch: 1, seed: 502, paint: P[2], door: -1.2 }); H(B, 'cot3', 6.6, 8.6, 1, { stone: 1, seed: 503, roofc: moss, paint: P[1], door: 1 });
    H(B, 'farm', 7.4, 10.4, 2, { stone: 1, seed: 504, thatch: 1, paint: P[0], door: -1.4 }); H(B, 'vil1', 6.6, 7.6, 2, { seed: 505, roofc: T[0], paint: P[3], door: 1 }); H(B, 'vil2', 7.4, 6.8, 2, { stone: 1, seed: 506, roofc: T[1], paint: P[2], door: -1.1 });
    H(B, 'hall', 7.6, 14.5, 1, { seed: 507, roofc: slate, stone: 1, paint: P[2], door: 0 }, function (b, l) { if (l < 2) [-1, 1].forEach(function (s) { for (var q = -1; q < 2; q += 2) b.beam(s * .2, 6.2, s * 7.6, s * .2 + q * 1.1, 8.6, s * 7.75, .16); }); });
    H(B, 'inn', 11, 8.2, 2, { stone: 1, seed: 508, roofc: T[0], paint: P[1], door: 0 }, function (b, l) { sign(b, 4.6, 3.6, 4.2, 0x3a5a40, l, 'cup'); if (!l) for (var i = 0; i < 2; i++) { b.box(1.8, .08, .7, -3.2 + i * 6.2, .75, 6.6, { c: W.OAKL }); b.box(1.8, .07, .28, -3.2 + i * 6.2, .45, 6, {}); b.box(1.8, .07, .28, -3.2 + i * 6.2, .45, 7.2, {}); [-1, 1].forEach(function (s) { b.box(.1, .75, .6, -3.2 + i * 6.2 + s * .75, .37, 6.6, {}); }); W.barrel(b, -4.8, 0, 4.8); W.barrel(b, -4.1, 0, 4.75); } });
    /* town houses: narrow, tall, gable to the street */
    var c = [[0x8a2c24, 0xd0c098], [0x34507a, 0xd0c098], [0xa87a28, 0x5a3a24], [0x3c6a48, 0xd0c098], [0x6a3a5a, 0xc8a868]], S = [0xa83a2a, 0x2c4a7a, 0x3a6a48, 0x7a5a28, 0x5a3460], sh = ['round', 'cup', 'gem'];
    [[5.2, 9.6, 3, terra], [5.8, 9, 3, slate], [6.4, 10, 2, T[1]], [5, 8.6, 2, terra], [6.8, 9.4, 3, T[2]], [5.4, 9.8, 4, slate], [7.2, 8.6, 2, terra]].forEach(function (t, i) { H(B, 'town' + i, t[0], t[1], t[2], { stone: i % 3 !== 1, seed: 520 + i, roofc: t[3], paint: P[i % 4], door: (i % 2 ? 1 : -1) * (t[0] * .18) }, i === 5 ? null : function (b, l) { if (!l) { W.barrel(b, (i % 2 ? -1 : 1) * t[0] * .36, .05, t[1] / 2 + .5); } }); });
    [[6.4, 9.4, 3, slate], [7, 9, 2, terra], [6, 9.8, 3, T[0]], [7.4, 9.2, 3, slate], [6.6, 9, 2, T[2]]].forEach(function (t, i) { H(B, 'shop' + i, t[0], t[1], t[2], { stone: 1, seed: 540 + i, roofc: t[3], paint: P[(i + 1) % 4], door: -t[0] * .26, shop: 1 }, function (b, l) {
      var x = t[0] * .2, z = t[1] / 2, w = t[0] * .46; bx(b, w, 1.15, .08, x, 1.75, z + .05, { L: 'metal', c: 0xffb86a, glow: 1.9, noSplash: 1 }); awning(b, x, 3.15, z + .1, w + .5, c[i][0], c[i][1], l); bx(b, w + .1, .1, .8, x, 1.08, z + .45, { c: W.OAKL }); bx(b, w, .8, .1, x, .6, z + .78, { c: W.OAK }); sign(b, -t[0] * .46, 3.9, z + .3, S[i], l, sh[i % 3]);
      if (!l) for (var k = 0; k < 22; k++) b.geo(k % 2 ? new THREE.SphereGeometry(.08 + b.r() * .03, 6, 5) : new THREE.BoxGeometry(.16, .14 + b.r() * .1, .14), x + (b.r() - .5) * (w - .2), 1.2 + b.r() * .05, z + .45 + (b.r() - .5) * .55, { L: 'leather', c: [0xa8281c, 0xc87a20, 0x7a9a30, 0xd8b060, 0x5a6a8a, 0x8a4a6a][(k + i) % 6], vary: .4 }); }); });
    H(B, 'manor', 9.6, 11, 3, { stone: 1, seed: 560, roofc: slate, paint: P[2], door: 0 }, function (b, l) { var R = 1.75; tube(b, R, 13.4, l ? 8 : 16, -4.9, -2, 5.4, { c: 0xa09a88 }); cone(b, R * 1.35, 4.6, l ? 8 : 16, -4.9, 11.4, 5.4, { c: 0x3a4a68 }); if (l < 2) for (var i = 0; i < 3; i++) pane(b, .5, 1.1, -4.9, 2.6 + i * 3, 5.4 + R + .03, 0); });
    H(B, 'bridgeh', 5.4, 3.7, 2, { seed: 561, roofc: terra, paint: P[1], door: -1.1 }, function (b, l) { if (l < 2) for (var i = -1; i < 2; i += 2) b.beam(i * 2, -.3, -2, i * 2, -2.4, -1.2, .22); });

    /* barns, sheds, stalls, street furniture */
    function duo(name, f, o) { var a = CL.Mason(600), m = CL.Mason(600), z = o && o.three ? CL.Mason(600) : null; f(a, 0); f(m, 1); if (z) f(z, 2); B.def(name, z ? [a.build(), m.build(), z.build()] : [a.build(), m.build()], Object.assign({ near: 40, mid: 200, far: 500, r: 3, h: 4 }, o)); }
    CL.duo = duo;
    duo('barn', function (b, l) { var w = 9, d = 14, h = 4.2; bx(b, w + .3, 4, d + .3, 0, -1.6, 0, { L: 'fieldstone', c: W.STONE }); bx(b, w, h, d, 0, .3 + h / 2, 0, { c: 0x7a4a34, g: 'y' }); if (l < 2) for (var i = 0; i < 8; i++) [-1, 1].forEach(function (s) { bx(b, .16, h, .2, s * (w / 2 + .03), .3 + h / 2, -d / 2 + i * d / 7, { L: 'beam', c: W.OAKD }); }); bx(b, 3.6, 3.7, .14, 0, 2.1, d / 2 + .05, { c: W.OAKD, g: 'y' }); if (l < 2) { [-1, 1].forEach(function (s) { b.beam(-1.7 * s, .4, d / 2 + .16, 1.7 * s, 3.8, d / 2 + .16, .16, { c: W.OAKL }); }); bx(b, 1.2, 1.2, .12, 0, h + 2, d / 2, { c: 0x1a120c }); } if (l) prism(b, w, d, h + .3, w * .5, { c: W.THATCH, L: 'thatch', wall: 0x7a4a34, gable: 'planks' }); else { W.roof(b, w, d, h + .3, w * .5, { thatch: 1, sag: .25 }); [-1, 1].forEach(function (s) { b.sheet(1, 1, function (u, v) { var x = (u - .5) * w * (1 - v) * s; return [x, h + .3 + v * w * .5, s * (d / 2 - .05), v * w * .5, x]; }, { c: 0x7a4a34 }); }); W.hay(b, 5.8, 0, 3, 1.5); } }, { near: 50, mid: 230, far: 1500, r: 9, h: 10, three: 1 });
    [0, 1, 2, 3, 4].forEach(function (st) { duo('stall' + st, function (b, l) {
      bx(b, 3, .08, 1.2, 0, .92, .2, { c: W.OAKL }); bx(b, 2.9, .8, .06, 0, .5, .76, { c: W.OAK }); [-1.35, 1.35].forEach(function (s) { b.beam(s, -.6, -.6, s, 2.7, -.6, .1); b.beam(s, -.6, .8, s, 2.25, .8, .1); }); var n = 8; for (var k = 0; k < n; k++) b.sheet(1, l ? 2 : 6, function (u, v) { return [-1.6 + (k + u) * .4, 2.75 - v * .55 - Math.sin(v * PI) * .09, -.75 + v * 2.05, (k + u) * .4, v * 2]; }, { L: 'cloth', c: k % 2 ? c[st][0] : c[st][1], vary: .06 });
      if (l) return; for (k = 0; k < 8; k++) b.sheet(1, 2, function (u, v) { return [-1.6 + (k + u) * .4, 2.2 - v * (.14 + .12 * Math.sin(u * PI)), 1.3 + v * .02]; }, { L: 'cloth', c: k % 2 ? c[st][0] : c[st][1], vary: .06 }); for (k = 0; k < 4; k++) { b.box(.62, .16, .8, -1.1 + k * .73, 1.05, .22, { c: W.OAK }); for (var i = 0; i < 14; i++) b.geo(new THREE.SphereGeometry(.07 + b.r() * .02, 6, 5), -1.1 + k * .73 + (b.r() - .5) * .46, 1.15 + b.r() * .05, .22 + (b.r() - .5) * .62, { L: 'leather', c: [0xa8281c, 0xc87a20, 0x7a9a30, 0xb89a50, 0x6a2a4a, 0xd8b060][(k + st * 2) % 6], vary: .4 }); } W.sack(b, -1.9, 0, .3, 1.2); W.crate(b, 1.95, 0, .1, .6, .2);
    }, { near: 34, mid: 240, far: 240 }); });
    duo('lamp', function (b, l) { bx(b, .5, .7, .5, 0, -.05, 0, { L: 'ashlar', c: 0x9a9484 }); bx(b, .13, 3.1, .13, 0, 1.6, 0, { L: 'metal', c: W.IRON }); if (l) bx(b, .2, .3, .2, 0, 3.35, 0, { L: 'metal', c: 0xffa648, glow: 5 }); else W.lantern(b, 0, 3.3, 0); }, { near: 30, mid: 300, far: 300, r: 1 });
    duo('cart', function (b, l) { if (l) { bx(b, 1.3, .5, 2.3, 0, .95, 0, { c: W.OAKL }); [-1, 1].forEach(function (s) { bx(b, .08, 1, 1, s * .8, .5, -.1, { c: W.OAKD }); }); } else W.cart(b, 0, 0, 0, 0); }, { near: 36, mid: 170, far: 170 });
    duo('hay', function (b, l) { W.hay(b, 0, -.1, 0, 1.6); if (!l) b.beam(0, 0, 0, 0, 2.3, 0, .1); }, { near: 60, mid: 420, far: 420, r: 2 });
    duo('crates', function (b, l) { if (l) { bx(b, .7, .7, .7, 0, .35, 0, { c: W.OAKL }); bx(b, .6, .9, .6, .8, .4, .2, { c: W.OAK }); } else { W.crate(b, 0, 0, 0, .7, .2); W.crate(b, .1, .7, .05, .55, .6); W.barrel(b, .85, 0, .2); W.barrel(b, .5, 0, .9); W.sack(b, -.7, 0, .5, 1.2); } }, { near: 30, mid: 130, far: 130, r: 1.4, h: 1.4 });
    duo('trough', function (b, l) { bx(b, 2.2, .6, .8, 0, .3, 0, { L: 'fieldstone', c: W.STONE }); bx(b, 1.9, .02, .55, 0, .585, 0, { L: 'metal', c: 0x16262c }); if (!l) [-1.4, 1.4].forEach(function (x) { b.beam(x, 0, .7, x, 1.1, .7, .11); }); b.beam(-1.6, 1, .7, 1.6, 1, .7, .09); }, { near: 30, mid: 130, far: 130, r: 1.6 });
    duo('fence', function (b, l) { [-1.5, 1.5].forEach(function (x) { bx(b, .13, 1.6, .13, x, .25, 0, { L: 'beam', c: W.OAK }); }); [.42, .85].forEach(function (y) { b.beam(-1.6, y, 0, 1.6, y + .03, 0, .075, { c: W.OAKL }); }); if (l) return; }, { near: 40, mid: 260, far: 260, r: 1.8, h: 1.2 });
    duo('statue', function (b, l) { var S = { L: 'ashlar', c: 0xb4ac98 }, sg = l ? 6 : 14; bx(b, 2.6, .5, 2.6, 0, .1, 0, S); bx(b, 1.7, 2.4, 1.7, 0, 1.5, 0, S); bx(b, 2, .25, 2, 0, 2.8, 0, S); var BR = { L: 'metal', c: 0x6a7a62 }; b.geo(new THREE.CylinderGeometry(.28, .62, 1.9, sg), 0, 3.85, 0, BR); b.geo(new THREE.SphereGeometry(.42, sg, 8), 0, 4.95, 0, BR); b.geo(new THREE.SphereGeometry(.24, sg, 8), 0, 5.55, .02, BR); b.geo(new THREE.CylinderGeometry(.24, .2, .14, sg), 0, 5.78, 0, { L: 'metal', c: 0xd8a848 }); b.beam(.4, 5, .1, .85, 5.9, .35, .16, BR); b.beam(.85, 5.6, .35, .85, 7.5, .35, .09, { L: 'metal', c: 0xc8ccd4 }); b.beam(-.4, 5, .1, -.62, 4.1, .35, .15, BR); b.geo(new THREE.CylinderGeometry(.5, .5, .08, sg), -.72, 3.9, .42, { L: 'metal', c: 0x6a7a62, r: [PI / 2, 0, 0] }); }, { near: 50, mid: 260, far: 260, r: 2, h: 7 });
    duo('bench', function (b, l) { bx(b, 1.9, .1, .5, 0, .48, 0, { L: 'ashlar', c: 0xa8a08c }); [-.7, .7].forEach(function (x) { bx(b, .2, .45, .42, x, .22, 0, { L: 'ashlar', c: W.STONE }); }); }, { near: 30, mid: 110, far: 110, r: 1, h: 1 });
  };
  CL.plainHouse = plainHouse;
})();
