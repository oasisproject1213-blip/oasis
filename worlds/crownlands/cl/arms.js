/* CROWNLANDS arms: swords, axes, spears, bows, shields, capes. Everything is modelled in metres with the grip at the origin,
   blade along +Y and the cutting edge along +Z, so it drops straight into h.gripR / h.gripL / h.armL.
     CL.arms.weapon('sword', tier)  -> { obj, tip, base, mat }
     CL.arms.shield('kite', opts)   -> { obj, mat }
     CL.arms.Cape(human, colour)    -> { update(dt) }   cloth that collides with the wearer's back and legs */
(function () {
  'use strict';
  var CL = window.CL, PI = Math.PI, V3 = THREE.Vector3;
  var CLOTH = 14, LEATHER = 15, PLATE = 16, MAIL = 17, WOOD = 8, GLOW = 31, PLAIN = 33;
  var A = CL.arms = {};
  /* merge parts: {geo, s: surface id, p: palette slot} */
  function build(items) {
    var pos = [], nor = [], am = [], uv = [];
    items.forEach(function (it) { var g = it.geo.index ? it.geo.toNonIndexed() : it.geo, P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv; for (var i = 0; i < P.length; i++) { pos.push(P[i]); nor.push(N[i]); } for (i = 0; i < P.length / 3; i++) { am.push(it.s, it.p, it.ao == null ? 255 : it.ao, 0); uv.push(0, 0); } });
    var o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); o.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(am), 4)); return o;
  }
  A.build = build;
  function xf(g, x, y, z, rx, ry, rz, sx, sy, sz) { g.applyMatrix4(new THREE.Matrix4().compose(new V3(x || 0, y || 0, z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new V3(sx || 1, sy || 1, sz || 1))); return g; }
  /* loft of cross sections [[ [x,z].. ] at y]; hard = flat facets */
  function loft(secs, hard, capA, capB) {
    var P = [], n = secs[0].p.length;
    for (var s = 0; s < secs.length - 1; s++) for (var i = 0; i < n; i++) { var j = (i + 1) % n, a = secs[s], b = secs[s + 1]; var q = [[a.p[i][0], a.y, a.p[i][1]], [a.p[j][0], a.y, a.p[j][1]], [b.p[j][0], b.y, b.p[j][1]], [b.p[i][0], b.y, b.p[i][1]]]; P.push(q[0], q[3], q[2], q[0], q[2], q[1]); }
    [[capA, secs[0], 1], [capB, secs[secs.length - 1], 0]].forEach(function (c) { if (!c[0]) return; for (var i = 1; i < n - 1; i++) { var p = c[1].p, y = c[1].y, t = [[p[0][0], y, p[0][1]], [p[i][0], y, p[i][1]], [p[i + 1][0], y, p[i + 1][1]]]; if (c[2]) t.reverse(); P.push(t[0], t[2], t[1]); } });
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([].concat.apply([], P), 3)); g.computeVertexNormals();
    // the winding of a section list is caller-dependent: make normals point away from the axis
    var N = g.attributes.normal, Q = g.attributes.position, d = 0, y0 = 0; for (i = 0; i < Q.count; i += 3) d += N.getX(i) * (Q.getX(i) + Q.getX(i + 1) + Q.getX(i + 2)) + N.getZ(i) * (Q.getZ(i) + Q.getZ(i + 1) + Q.getZ(i + 2)); if (d < 0) { var ar = Q.array; for (i = 0; i < ar.length; i += 9) for (var k = 0; k < 3; k++) { var tt = ar[i + k]; ar[i + k] = ar[i + 3 + k]; ar[i + 3 + k] = tt; } g.computeVertexNormals(); }
    return g;
  }
  /* double-edged blade: diamond section with a sunken fuller; w half width along z, t half thickness along x */
  function blade(y0, len, w, t, o) {
    o = o || {}; var S = [], n = 12;
    for (var i = 0; i <= n; i++) { var k = i / n, tip = k > .86 ? (k - .86) / .14 : 0, ww = w * (1 - k * (o.taper == null ? .32 : o.taper)) * (1 - Math.pow(tip, 1.7) * .97), tt = t * (1 - k * .45) * (1 - tip * .7), f = k < (o.fuller || .62) ? .45 : 1, fl = ww * .30; if (o.wave) ww *= 1 + .1 * Math.sin(k * 24); S.push({ y: y0 + len * k, p: [[0, ww], [tt * .95, fl], [tt * f, 0], [tt * .95, -fl], [0, -ww], [-tt * .95, -fl], [-tt * f, 0], [-tt * .95, fl]] }); }
    return loft(S, true, true, true);
  }
  function round(y0, y1, r0, r1, n) { var a = [], b = []; n = n || 12; for (var i = 0; i < n; i++) { var q = i / n * 2 * PI; a.push([Math.cos(q) * r0, Math.sin(q) * r0]); b.push([Math.cos(q) * r1, Math.sin(q) * r1]); } var g = new THREE.CylinderGeometry(r1, r0, y1 - y0, n, 1); return xf(g, 0, (y0 + y1) / 2, 0); }
  function wrap(y0, y1, r, turns) { var c = [], n = turns * 10; for (var i = 0; i <= n; i++) { var q = i / 10 * 2 * PI; c.push(new V3(Math.cos(q) * r, y0 + (y1 - y0) * i / n, Math.sin(q) * r)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), n, r * .2, 4); }
  function bar(pts, r, seg) { return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg || 16, r, 8); }
  function sph(r, x, y, z, sx, sy, sz) { return xf(new THREE.SphereGeometry(r, 14, 10), x, y, z, 0, 0, 0, sx, sy, sz); }

  /* palette slots for arms: 0 cloth/paint, 1 steel, 2 fittings, 3 dark iron, 4 leather, 6 second paint, 8 wood, 12 glow */
  function hilt(it, gl, gw, o) {
    o = o || {}; it.push({ geo: round(-gl * .55, gl * .45, .0125, .0155), s: LEATHER, p: 4 }, { geo: wrap(-gl * .53, gl * .43, .0145, o.turns || 7), s: LEATHER, p: o.wrapP || 4 });
    var gy = gl * .45 + .012; it.gy = gy;
    if (o.guard === 'curved') it.push({ geo: bar([new V3(0, gy + .045, -gw), new V3(0, gy + .006, -gw * .55), new V3(0, gy, 0), new V3(0, gy + .006, gw * .55), new V3(0, gy + .045, gw)], .0105), s: PLATE, p: 2 }, { geo: sph(.016, 0, gy + .047, -gw), s: PLATE, p: 2 }, { geo: sph(.016, 0, gy + .047, gw), s: PLATE, p: 2 });
    else it.push({ geo: loft([{ y: -gw, p: [[.007, .007], [-.007, .007], [-.007, -.007], [.007, -.007]] }, { y: 0, p: [[.013, .011], [-.013, .011], [-.013, -.011], [.013, -.011]] }, { y: gw, p: [[.007, .007], [-.007, .007], [-.007, -.007], [.007, -.007]] }], true, true, true).rotateX(PI / 2).translate(0, gy, 0), s: PLATE, p: 2 });
    it.push({ geo: xf(new THREE.CylinderGeometry(.028, .028, .016, 18), 0, -gl * .55 - .022, 0, 0, 0, PI / 2), s: PLATE, p: 2 }, { geo: sph(.017, 0, -gl * .55 - .022, 0, 1.1, 1, 1), s: PLATE, p: o.gem ? 12 : 1 });
  }
  var SW = [
    { len: .74, w: .023, t: .0048, gl: .13, gw: .075, pal: { 1: 0x8d8478, 2: 0x5c4a38, 4: 0x3a2a1c, 12: 0x553322 } },
    { len: .82, w: .025, t: .0050, gl: .14, gw: .095, pal: { 1: 0xb4bac2, 2: 0x6d6f74, 4: 0x4a3222, 12: 0x6a2020 } },
    { len: .86, w: .027, t: .0052, gl: .15, gw: .105, guard: 'curved', pal: { 1: 0xcdd4dc, 2: 0xa07c40, 4: 0x3c2016, 12: 0x7a1c1c } },
    { len: .90, w: .028, t: .0052, gl: .16, gw: .115, guard: 'curved', rune: 1, pal: { 1: 0xdfe8f4, 2: 0x9aa6b8, 4: 0x1e2636, 12: 0x5a9cff } },
    { len: .96, w: .031, t: .0056, gl: .17, gw: .125, guard: 'curved', rune: 1, pal: { 1: 0xfff0d0, 2: 0xe0b04c, 4: 0x4a1c14, 12: 0xffb040 } }
  ];
  function pack(it, pal, tip, base, o) {
    var m = CL.ML.char(CL.palette(pal), { skinning: false, mud: 0 }), g = build(it), me = new THREE.Mesh(g, m); me.castShadow = true; me.receiveShadow = true; g.computeBoundingSphere();
    return { obj: me, tip: tip, base: base, mat: m, glow: m.userData.u.uGlow.value };
  }
  A.weapon = function (kind, tier) {
    var it = [], i, T;
    if (kind === 'sword') { T = SW[tier || 0]; hilt(it, T.gl, T.gw, { guard: T.guard, gem: tier >= 2 }); it.push({ geo: blade(it.gy + .006, T.len, T.w, T.t), s: PLATE, p: 1 }); if (T.rune) for (i = 0; i < 7; i++) [-1, 1].forEach(function (s) { it.push({ geo: xf(new THREE.OctahedronGeometry(.0065, 0), s * T.t * .62, it.gy + .10 + i * .065, 0, 0, 0, 0, .3, 1.7, .55), s: GLOW, p: 12 }); }); return pack(it, T.pal, it.gy + T.len, it.gy + .1); }
    if (kind === 'greatsword') { hilt(it, .34, .19, { guard: 'curved', turns: 14, gem: true }); it.push({ geo: blade(it.gy + .006, 1.28, .056, .009, { taper: .22, fuller: .8 }), s: PLATE, p: 1 }); for (i = 0; i < 9; i++) [-1, 1].forEach(function (s) { it.push({ geo: xf(new THREE.OctahedronGeometry(.013, 0), s * .0056, it.gy + .13 + i * .1, 0, 0, 0, 0, .3, 2.0, .6), s: GLOW, p: 12 }); }); return pack(it, { 1: 0x5a5654, 2: 0x2e2a28, 4: 0x1a1210, 12: 0xff6a20 }, it.gy + 1.28, it.gy + .2); }
    if (kind === 'axe' || kind === 'greataxe') {
      var L = kind === 'axe' ? .78 : 1.25, sc = kind === 'axe' ? 1 : 1.5, hy = L * .72;
      it.push({ geo: bar([new V3(0, -L * .28, 0), new V3(0, L * .1, .008), new V3(0, L * .5, -.004), new V3(0, L * .78, 0)], .0155 * Math.sqrt(sc), 14), s: WOOD, p: 8 }, { geo: wrap(-.09, .10, .0165 * Math.sqrt(sc), 7), s: LEATHER, p: 4 });
      var sh = [], n = 10; for (i = 0; i <= n; i++) { var k = i / n; sh.push(k); }
      var P = [], bw = .085 * sc, sp = .20 * sc; for (i = 0; i < n; i++) { var a = sh[i], b = sh[i + 1], f = function (k, v) { var ang = (v - .5) * 1.5, r0 = .018, R = sp; var y = (v - .5) * (.05 + .20 * k * k) * sc, z = r0 + (R - r0) * k * (1 + .12 * Math.cos(ang * 2)) - (k > .5 ? Math.pow(Math.abs(v - .5) * 2, 2) * .03 * sc : 0); return [y, z, .012 * sc * (1 - k) + .0012]; }; for (var v = 0; v < 6; v++) { [1, -1].forEach(function (s) { var q = [f(a, v / 6), f(a, (v + 1) / 6), f(b, (v + 1) / 6), f(b, v / 6)].map(function (p) { return [s * p[2], hy + p[0], p[1]]; }); if (s < 0) q.reverse(); P.push(q[0], q[1], q[2], q[0], q[2], q[3]); }); } }
      var ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.Float32BufferAttribute([].concat.apply([], P), 3)); ag.computeVertexNormals(); it.push({ geo: ag, s: PLATE, p: 1 }, { geo: xf(new THREE.BoxGeometry(.036 * sc, .062 * sc, .058 * sc), 0, hy, 0), s: PLATE, p: 3 }, { geo: xf(new THREE.ConeGeometry(.016 * sc, .10 * sc, 6), 0, hy, -.07 * sc, -PI / 2), s: PLATE, p: 3 });
      return pack(it, { 1: 0x9a9ea4, 3: 0x4a4a4e, 4: 0x3a2818, 8: 0x5e4630 }, hy + .1, hy - .1);
    }
    if (kind === 'spear' || kind === 'pike') { L = kind === 'spear' ? 2.1 : 2.6; it.push({ geo: round(-L * .45, L * .45, .015, .0135), s: WOOD, p: 8 }, { geo: blade(L * .45 + .06, .24, .026, .007, { taper: .1, fuller: 0 }), s: PLATE, p: 1 }, { geo: round(L * .40, L * .45 + .08, .019, .012), s: PLATE, p: 3 }, { geo: round(-L * .45 - .05, -L * .45, .003, .016), s: PLATE, p: 3 }); return pack(it, { 1: 0xb4bac2, 3: 0x5a5c60, 8: 0x6a4e34 }, L * .45 + .3, L * .4); }
    if (kind === 'bow') {
      [1, -1].forEach(function (s) { it.push({ geo: bar([new V3(0, 0, 0), new V3(0, s * .2, .01), new V3(0, s * .45, -.05), new V3(0, s * .66, -.16), new V3(0, s * .72, -.155)], .0115, 16), s: WOOD, p: 8 }); }); it.push({ geo: round(-.07, .07, .0165, .0165), s: LEATHER, p: 4 });
      var w = pack(it, { 4: 0x3a2818, 8: 0x7a5432 }, .7, .1), sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute([0, .72, -.155, 0, 0, -.155, 0, -.72, -.155], 3)); var line = new THREE.Line(sg, new THREE.LineBasicMaterial({ color: 0xcfc4a8 })); w.obj.add(line);
      var ar = A.arrow(); ar.visible = false; w.obj.add(ar); w.arrow = ar;
      w.draw = function (d) { sg.attributes.position.setZ(1, -.155 - d * .5); sg.attributes.position.needsUpdate = true; ar.position.set(.012, 0, .24 - d * .5); }; w.draw(0); return w;
    }
    if (kind === 'hammer') { it.push({ geo: round(-.12, .26, .013, .014), s: WOOD, p: 8 }, { geo: xf(new THREE.BoxGeometry(.05, .05, .12), 0, .27, 0), s: PLATE, p: 3 }); return pack(it, { 3: 0x55565a, 8: 0x6a4e34 }, .3, .1); }
    if (kind === 'torch') { it.push({ geo: round(-.15, .32, .012, .017), s: WOOD, p: 8 }, { geo: round(.27, .40, .024, .030), s: CLOTH, p: 4 }, { geo: sph(.030, 0, .42, 0, 1, 1.6, 1), s: GLOW, p: 12 }); return pack(it, { 4: 0x2a1c12, 8: 0x4e3a28, 12: 0xffa040 }, .45, .1); }
  };
  var arG = null, arM = null;
  A.arrow = function () {
    if (!arG) { var it = [{ geo: round(-.4, .36, .0042, .0042, 6).rotateX(PI / 2), s: WOOD, p: 8 }, { geo: blade(.36, .06, .010, .004, { fuller: 0 }).rotateX(PI / 2), s: PLATE, p: 1 }]; for (var i = 0; i < 3; i++) it.push({ geo: xf(new THREE.PlaneGeometry(.022, .10), 0, .012, -.33, PI / 2, 0, 0).rotateX(0).applyMatrix4(new THREE.Matrix4().makeRotationZ(i * 2.094)), s: CLOTH, p: 9 }); arG = build(it); arM = CL.ML.char(CL.palette({ 8: 0x8a6a46, 9: 0xe0d6c0, 1: 0x9a9ea4 }), { skinning: false, mud: 0 }); }
    var m = new THREE.Mesh(arG, arM); m.castShadow = true; return m;
  };

  /* shields: curved plates in the xy plane facing +Z, held at the origin */
  A.shield = function (kind, o) {
    o = o || {}; var it = [], N = 20, M = 22, P = [], pos = [], F = [], am = [];
    function outline(v) { if (kind === 'round') return Math.sqrt(Math.max(0, 1 - (v * 2 - 1) * (v * 2 - 1))) * .30; var t = v; return t < .72 ? .27 * Math.pow(Math.max(0, Math.sin(Math.min(1, (t + .015) / .72) * PI / 2)), .85) : .27 * (1 - Math.pow((t - .72) / .28, 2.6) * .55); }
    var H0 = kind === 'round' ? -.30 : -.60, H1 = kind === 'round' ? .30 : .38;
    function pt(u, v, off) { var w = outline(v), x = u * w, y = H0 + (H1 - H0) * v, c = kind === 'round' ? .05 * (1 - (x * x + y * y) / .09) : .075 * (1 - x * x / .075) - .02 * Math.pow((v - .5) * 2, 2); return [x, y, c + off]; }
    function emblem(x, y) {   // painted device, returns palette slot
      var d = o.device || 'cross', s;
      if (d === 'cross') return Math.abs(x) < .032 || Math.abs(y - .12) < .032 ? 2 : 0;
      if (d === 'pale') return Math.abs(x) < .09 ? 6 : 0;
      if (d === 'chevron') { s = y + Math.abs(x) * .9; return s > .02 && s < .12 || s > -.2 && s < -.12 ? 6 : 0; }
      if (d === 'quarter') return (x > 0) === (y > .08) ? 6 : 0;
      if (d === 'sun') { var r = Math.hypot(x, y - .08), a = Math.atan2(y - .08, x); return r < .075 + .06 * Math.pow(Math.abs(Math.cos(a * 4)), 3) ? 2 : 0; }
      if (d === 'planks') return Math.floor((x + 2) / .085) % 2 ? 0 : 6; return 0;
    }
    function face(off, s, back) { for (var j = 0; j < M * 2; j++) for (var i = 0; i < N * 2; i++) { var u0 = i / N - 1, u1 = (i + 1) / N - 1, v0 = j / M / 2, v1 = (j + 1) / M / 2, q = [pt(u0, v0, off), pt(u1, v0, off), pt(u1, v1, off), pt(u0, v1, off)]; if (back) q.reverse(); var cx = (q[0][0] + q[2][0]) / 2, cy = (q[0][1] + q[2][1]) / 2, p = back ? 8 : emblem(cx, cy); [0, 1, 2, 0, 2, 3].forEach(function (k) { pos.push(q[k][0], q[k][1], q[k][2]); am.push(s, p, 255, 0); }); } }
    face(.012, o.steel ? PLATE : WOOD, false); face(0, WOOD, true);
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    // smooth the facets: normals from the analytic surface
    for (var i = 0, nn = g.attributes.normal, pp = g.attributes.position; i < pp.count; i++) { var x = pp.getX(i), y = pp.getY(i), s = nn.getZ(i) < 0 ? -1 : 1, nx = kind === 'round' ? x * 1.1 : x * 2, ny = kind === 'round' ? y * 1.1 : (y + .1) * .16, l = Math.hypot(nx, ny, 1); nn.setXYZ(i, nx / l * s, ny / l * s, s / l); }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(am), 4));
    var rimP = []; for (i = 0; i <= M * 2; i++) rimP.push(new V3().fromArray(pt(1, i / M / 2, .006))); for (i = M * 2; i >= 0; i--) rimP.push(new V3().fromArray(pt(-1, i / M / 2, .006)));
    var ex = [{ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimP, true), 90, .0085, 6), s: PLATE, p: 3 }, { geo: xf(new THREE.SphereGeometry(.055, 16, 8, 0, PI * 2, 0, PI / 2), 0, kind === 'round' ? 0 : .12, kind === 'round' ? .058 : .082, PI / 2, 0, 0, 1, .75, 1), s: PLATE, p: 1 }];
    for (i = 0; i < 10; i++) { var pa = pt(i % 2 ? .82 : -.82, .1 + .08 * i, .016); ex.push({ geo: sph(.008, pa[0], pa[1], pa[2]), s: PLATE, p: 1 }); }
    var g2 = build(ex), all = new THREE.Group(), m = CL.ML.char(CL.palette(o.pal || {}), { skinning: false, mud: 0 }); m.userData.u.uMud.value = 0;
    [g, g2].forEach(function (q) { var me = new THREE.Mesh(q, m); me.castShadow = me.receiveShadow = true; all.add(me); }); return { obj: all, mat: m };
  };

  /* cloth cape: verlet grid pinned to the shoulders, pushed out of the back, hips and legs */
  A.Cape = function (scene, H, col, o) {
    o = o || {}; var NX = 9, NY = 13, len = (o.len || 1.12) * H.scale, wd = (o.w || .44) * H.scale, n = NX * NY, P = new Float32Array(n * 3), Q = new Float32Array(n * 3), g = new THREE.PlaneGeometry(1, 1, NX - 1, NY - 1), am = new Uint8Array(n * 4);
    for (var i = 0; i < n; i++) { am[i * 4] = CLOTH; am[i * 4 + 1] = 0; am[i * 4 + 2] = 235; }
    g.setAttribute('aM', new THREE.BufferAttribute(am, 4)); var rest = new Float32Array(n * 3); for (i = 0; i < n; i++) { rest[i * 3] = (i % NX) / (NX - 1) * wd * 1.5; rest[i * 3 + 1] = Math.floor(i / NX) / (NY - 1) * len; }
    var m = CL.ML.char(CL.palette({ 0: col }), { skinning: false, mud: 0 }), U = m.userData.u;
    // detail follows the cloth, not the world: feed the rest pose as the texture position
    g.setAttribute('aR', new THREE.BufferAttribute(rest, 3)); var obc = m.onBeforeCompile; m.onBeforeCompile = function (sh) { obc(sh); sh.vertexShader = 'attribute vec3 aR;\n' + sh.vertexShader.replace('vBP = position; vBN = normal;', 'vBP = aR + vec3(0.,1.5,0.); vBN = vec3(0.,0.,1.); vSx = normalize(cross(vec3(0.,1.,0.), transformedNormal)); vSz = normalize(transformedNormal); vSy = cross(vSz, vSx);'); }; m.customProgramCacheKey = function () { return 'cl-cape'; };
    var mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
    var pin = new V3(), a = new V3(), b = new V3(), c = new V3(), ready = false, acc = 0, dx = wd / (NX - 1), dy = len / (NY - 1), caps = [['chest', 'hips', .185], ['legL', 'shinL', .125], ['legR', 'shinR', .125], ['shinL', 'footL', .10], ['shinR', 'footR', .10], ['uarmL', 'farmL', .08], ['uarmR', 'farmR', .08]], cw = caps.map(function () { return [new V3(), new V3()]; }), T = 0, back = new V3();
    function pins() { var ch = H.B.chest; ch.updateWorldMatrix(true, false); for (var i = 0; i < NX; i++) { var u = i / (NX - 1) * 2 - 1; pin.set(u * .185, (.135 - Math.abs(u) * .030 + (o.lift || 0)) * 1, -.125 + u * u * .055).applyMatrix4(ch.matrixWorld); P[i * 3] = pin.x; P[i * 3 + 1] = pin.y; P[i * 3 + 2] = pin.z; } }
    function step(h, ground) {
      T += h; var w = .6 + .4 * Math.sin(T * 1.3) + .3 * Math.sin(T * 3.1), k = Math.pow(.985, h * 60);
      for (var i = NX; i < n; i++) { var o3 = i * 3; for (var j = 0; j < 3; j++) { var v = (P[o3 + j] - Q[o3 + j]) * k; Q[o3 + j] = P[o3 + j]; P[o3 + j] += v + (j === 1 ? -9 * h * h : (j ? .5 : .8) * w * (.4 + .6 * Math.sin(T * 2.3 + i * .37)) * h * h); } }
      for (var it = 0; it < 5; it++) {
        for (i = 0; i < n; i++) { var x = i % NX, y = (i / NX) | 0; if (x < NX - 1) link(i, i + 1, dx * (1 + .45 * y / NY)); if (y < NY - 1) link(i, i + NX, dy); if (y < NY - 2 && it > 2) link(i, i + 2 * NX, dy * 1.96, 1); }
        for (i = NX; i < n; i++) { var p = i * 3; for (var q = 0; q < caps.length; q++) { var A0 = cw[q][0], B0 = cw[q][1], r = caps[q][2] * H.scale, ex = B0.x - A0.x, ey = B0.y - A0.y, ez = B0.z - A0.z, t = ((P[p] - A0.x) * ex + (P[p + 1] - A0.y) * ey + (P[p + 2] - A0.z) * ez) / (ex * ex + ey * ey + ez * ez); t = t < 0 ? 0 : t > 1 ? 1 : t; var qx = P[p] - A0.x - ex * t, qy = P[p + 1] - A0.y - ey * t, qz = P[p + 2] - A0.z - ez * t, d = Math.sqrt(qx * qx + qy * qy + qz * qz); if (d < r && d > 1e-5) { var s = (r - d) / d; P[p] += qx * s; P[p + 1] += qy * s; P[p + 2] += qz * s; } }
          var bx = P[p] - back.x, bz = P[p + 2] - back.z, side = bx * c.x + bz * c.z; if (side > -.10 * H.scale) { var f = side + .10 * H.scale; P[p] -= c.x * f; P[p + 2] -= c.z * f; }   // never pass through to the front
          if (P[p + 1] < ground + .03) P[p + 1] = ground + .03; }
      }
    }
    function link(i, j, L, soft) { var a3 = i * 3, b3 = j * 3, x = P[b3] - P[a3], y = P[b3 + 1] - P[a3 + 1], z = P[b3 + 2] - P[a3 + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-6; if (soft && d > L) return; var f = (d - L) / d * .5, wa = i < NX ? 0 : 1, wb = j < NX ? 0 : 1; if (!wa) f *= 2; P[a3] += x * f * wa; P[a3 + 1] += y * f * wa; P[a3 + 2] += z * f * wa; P[b3] -= x * f * wb; P[b3 + 1] -= y * f * wb; P[b3 + 2] -= z * f * wb; }
    var C = { mesh: mesh, mat: m, setColor: function (h) { U.uPal.value[0].copy(CL.ML.col(h)); }, reset: function () { ready = false; }, update: function (dt) {
      mesh.visible = H.root.visible && H.lod < 2 && (!o.max || H.camD == null || H.camD < o.max); if (!mesh.visible) { ready = false; return; }
      H.root.updateMatrixWorld(true); pins(); var ch = H.B.chest; back.setFromMatrixPosition(ch.matrixWorld); c.set(0, 0, 1).transformDirection(ch.matrixWorld); c.y = 0; c.normalize();
      if (!ready || Math.abs(P[NX * 3] - P[0]) > 3) { ready = true; for (var i = NX; i < n; i++) { var t = i % NX, y = (i / NX) | 0; P[i * 3] = P[t * 3] - c.x * y * .02; P[i * 3 + 1] = P[t * 3 + 1] - y * dy; P[i * 3 + 2] = P[t * 3 + 2] - c.z * y * .02; } Q.set(P); }
      caps.forEach(function (k, i) { cw[i][0].setFromMatrixPosition(H.B[k[0]].matrixWorld); cw[i][1].setFromMatrixPosition(H.B[k[1]].matrixWorld); });
      acc = Math.min(acc + dt, .05); while (acc > 0) { step(Math.min(acc, 1 / 60), H.root.position.y); acc -= 1 / 60; } acc = 0;
      g.attributes.position.array.set(P); g.attributes.position.needsUpdate = true; g.computeVertexNormals(); } };
    return C;
  };
})();
