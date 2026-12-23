/* =====================================================================================
   BATTLE WORLD · beastmesh: the war machines you can buy, modelled in the rest pose of their skeletons.
   Living bodies are lofted along bone chains with blended joints; machines are plated part by part.
     BM.Rig(kind)                 rest pose of a creature skeleton {names, ix, p, inv, at(name)}
     BM.Beasts.<id>()             -> geometry   (irontide, cinderwing, rimewing, loomstrider, stormhart, galefin)
   All designs, names and lore are original. Skeletons and motion are CC0.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, BM = window.BM, T = THREE, V3 = T.Vector3, M4 = T.Matrix4, PI = Math.PI, rigs = {}, B3 = BM.Beasts = {};
  function v(x, y, z) { return new V3(x, y, z); }
  function mix(a, b, t) { return new V3().lerpVectors(a, b, t); }
  function rng(s) { return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

  BM.Rig = function (kind) {
    if (rigs[kind]) return rigs[kind]; var r = K.Motion.rig(kind), names = [], ix = {}, p = [], inv = []; r.updateMatrixWorld(true);
    r.userData.bones.forEach(function (b, i) { names.push(b.name); ix[b.name] = i; p.push(new V3().setFromMatrixPosition(b.matrixWorld)); inv.push(b.matrixWorld.clone().invert()); });
    return (rigs[kind] = { kind: kind, names: names, ix: ix, p: p, inv: inv, at: function (n) { if (ix[n] == null) throw new Error('no bone ' + n + ' in ' + kind); return p[ix[n]].clone(); } });
  };

  /* materials of soft parts are picked per vertex from a palette, so a belly can differ from a back */
  var _c = new T.Color();
  function pal(list) { return list.map(function (m) { _c.set(m.color); return Object.assign({ metal: 0.1, rough: 0.6, glow: 0 }, m, { r8: [_c.r, _c.g, _c.b].map(function (x) { return Math.pow(x, 1.1) * 255; }) }); }); }

  /* loft: a skin around a chain of joints. keys: [{p, b (bone index), r: [rx, ry]}], first to last.
     o: {seg, sub, pal, pick(u 0..1 along, a angle from the top, k ring) -> palette index, shape(a, u) -> radius factor, up} */
  function loft(B, keys, o) {
    o = o || {}; var seg = Math.max(6, o.seg || 18), sub = o.sub || 5, n = keys.length, rings = [], P = [], J = [], W = [], PI_ = [], ix = [], up0 = o.up || v(0, 1, 0), pts = keys.map(function (k) { return k.p; }), curve = new T.CatmullRomCurve3(pts, false, 'centripetal'), i, j;
    var total = (n - 1) * sub;
    for (i = 0; i <= total; i++) {
      var f = i / sub, s = Math.min(n - 2, Math.floor(f)), t = f - s, a = keys[s], b = keys[s + 1], c = curve.getPoint(f / (n - 1)), tg = curve.getTangent(Math.min(0.9999, Math.max(0.0001, f / (n - 1)))), side = new V3().crossVectors(up0, tg); if (side.lengthSq() < 1e-5) side.set(1, 0, 0); side.normalize();
      var up = new V3().crossVectors(tg, side).normalize(), e = t * t * (3 - 2 * t), rx = a.r[0] + (b.r[0] - a.r[0]) * e, ry = a.r[1] + (b.r[1] - a.r[1]) * e;
      // joint s sits between bone (s-1) and bone s: half and half at the joint, one bone alone mid-way
      var b0 = a.b, b1 = b0, w1 = 0; if (t < 0.4 && s > 0) { b1 = keys[s - 1].b; w1 = 0.5 * (1 - t / 0.4); } else if (t > 0.6) { b1 = b.b; w1 = 0.5 * (t - 0.6) / 0.4; } if (s === n - 2 && t > 0.6 && b.b === a.b) w1 = 0;
      rings.push({ c: c, up: up, side: side, rx: rx, ry: ry, u: i / total, b0: b0, b1: b1, w: w1 });
    }
    rings.forEach(function (r, k) { for (j = 0; j < seg; j++) { var an = j / seg * PI * 2, q = o.shape ? o.shape(an, r.u, k) : 1, x = Math.sin(an) * r.rx * q, y = Math.cos(an) * r.ry * q; P.push(r.c.x + r.side.x * x + r.up.x * y, r.c.y + r.side.y * x + r.up.y * y, r.c.z + r.side.z * x + r.up.z * y); J.push(r.b0, r.b1, 0, 0); W.push(1 - r.w, r.w, 0, 0); PI_.push(o.pick ? o.pick(r.u, an, k) : 0); } });
    for (i = 0; i < rings.length - 1; i++) for (j = 0; j < seg; j++) { var A = i * seg + j, C = i * seg + (j + 1) % seg, D = A + seg, E = C + seg; ix.push(A, D, C, C, D, E); }
    [0, rings.length - 1].forEach(function (k, z) { var r = rings[k], q = P.length / 3; P.push(r.c.x, r.c.y, r.c.z); J.push(r.b0, r.b1, 0, 0); W.push(1 - r.w, r.w, 0, 0); PI_.push(PI_[k * seg]); for (j = 0; j < seg; j++) { var a = k * seg + j, b = k * seg + (j + 1) % seg; if (z) ix.push(q, b, a); else ix.push(q, a, b); } });
    return soft(B, P, J, W, PI_, ix, o.pal, rings);
  }
  function soft(B, P, J, W, pi, ix, pl, rings) {
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setIndex(ix); g.computeVertexNormals();
    // make sure the skin faces outward (chains can run either way)
    if (rings) { var s = 0, na = g.attributes.normal.array, seg = (P.length / 3 - 2) / rings.length; rings.forEach(function (r, k) { var o = k * seg * 3; s += (P[o] - r.c.x) * na[o] + (P[o + 1] - r.c.y) * na[o + 1] + (P[o + 2] - r.c.z) * na[o + 2]; }); if (s < 0) { for (var i = 0; i < ix.length; i += 3) { var t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } g.setIndex(ix); g.computeVertexNormals(); } }
    g.userData.soft = { j: J, w: W, pi: pi, pal: pl }; B.geo(g); return B;
  }
  /* chain helper: names or [name, dx, dy, dz] with radii */
  function chain(R, list) { return list.map(function (e) { var p = R.at(e[0]); if (e[3]) p.add(v(e[3][0], e[3][1], e[3][2])); return { p: p, b: R.ix[e[4] || e[0]], r: [e[1], e[2]] }; }); }

  /* a plate: 2D outline extruded with a bevel. pts in (x, y); thickness along z, centred */
  function plate(pts, th, bev) { var s = new T.Shape(); pts.forEach(function (p, i) { if (i) s.lineTo(p[0], p[1]); else s.moveTo(p[0], p[1]); }); s.closePath(); bev = bev == null ? th * 0.25 : bev; var g = new T.ExtrudeBufferGeometry(s, { depth: Math.max(1e-4, th - bev * 2), bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1, steps: 1 }); g.translate(0, 0, -th / 2 + bev); g.deleteAttribute('uv'); return g; }
  /* push a frame at a with +y running to b and +z as close to `hint` as it can be; f(length) builds in it */
  function along(B, a, b, hint, f) {
    var y = b.clone().sub(a), L = y.length(); y.normalize(); var x = new V3().crossVectors(y, hint || v(0, 0, 1)); if (x.lengthSq() < 1e-5) x.set(1, 0, 0); x.normalize(); var z = new V3().crossVectors(x, y), e = new T.Euler().setFromRotationMatrix(new M4().makeBasis(x, y, z), 'YXZ');
    B.push(a.x, a.y, a.z, e.x, e.y, e.z); f(L); B.pop();
  }
  function cone(B, r, h, a, dir, seg, flat) { along(B, a, a.clone().add(dir), v(0, 0, 1), function () { B.geo(new T.ConeBufferGeometry(r, h, seg || 7), 0, h / 2, 0, 0, 0, 0, 1, 1, flat || 1); }); }
  function sides(f) { f('l', 1); f('r', -1); }

  /* ================================================================ IRONTIDE · the mechanical kaiju */
  B3.irontide = function () {
    var R = BM.Rig('kaiju'), B = BM.Build(0, R.ix), at = R.at, rnd = rng(77), i;
    var IV = { color: 0xc9c2b2, metal: 0.45, rough: 0.38 }, NV = { color: 0x27354a, metal: 0.8, rough: 0.4 }, DK = { color: 0x24272c, metal: 0.9, rough: 0.45 }, ST = { color: 0x8d949c, metal: 0.95, rough: 0.35 }, AM = { color: 0xffb03a, glow: 0.9, metal: 0, rough: 0.4 }, CY = { color: 0x5fe3ff, glow: 0.8, metal: 0, rough: 0.4 }, core = pal([{ color: 0x1e2126, metal: 0.9, rough: 0.5 }, { color: 0x343a42, metal: 0.9, rough: 0.42 }]);
    function ribbed(u, a, k) { return k % 2; } function rib(a, u, k) { return k % 2 ? 1 : 0.94; }
    // flexible core: neck, torso, tail
    loft(B, chain(R, [['spine_5', 0.085, 0.1, [0, 0.04, 0]], ['spine_4', 0.12, 0.14], ['spine_3', 0.19, 0.2], ['spine_2', 0.235, 0.24], ['spine_1', 0.23, 0.24], ['hips', 0.2, 0.22], ['tail_1', 0.17, 0.17], ['tail_2', 0.135, 0.135], ['tail_3', 0.1, 0.1], ['tail_4', 0.075, 0.075], ['tail_5', 0.05, 0.05], ['tail_tip', 0.03, 0.03, 0, 'tail_5']]), { seg: 20, sub: 8, pal: core, pick: ribbed, shape: rib });
    // chest: a prow of ivory armour round the reactor
    var s3 = at('spine_3'), s2 = at('spine_2'), s1 = at('spine_1'), hp = at('hips');
    B.bone('spine_3').push(0, 1.33, 0.42, 0.42, 0, 0);
    B.mat(DK).cyl(0.13, 0.15, 0.12, 0, 0, 0.09, PI / 2, 0, 0, 24).mat(CY).cyl(0.082, 0.082, 0.02, 0, 0, 0.155, PI / 2, 0, 0, 24).mat(ST).torus(0.112, 0.018, 0, 0, 0.15).torus(0.055, 0.008, 0, 0, 0.168);
    for (i = 0; i < 6; i++) B.mat(ST).box(0.016, 0.07, 0.02, Math.cos(i * PI / 3) * 0.075, Math.sin(i * PI / 3) * 0.075, 0.166, 0, 0, i * PI / 3 - PI / 2, 0.004);
    sides(function (s, k) { B.mat(IV).geo(plate([[0.1, 0.19], [0.3, 0.15], [0.31, -0.02], [0.2, -0.2], [0.09, -0.15], [0.15, 0]], 0.1, 0.022), 0, 0, 0.03, 0, k > 0 ? 0.3 : PI - 0.3, 0).mat(NV).box(0.12, 0.05, 0.16, k * 0.24, 0.2, -0.02, 0.2, 0, -k * 0.2, 0.012).mat(AM).box(0.06, 0.008, 0.012, k * 0.225, 0.1, 0.05, 0, k * 0.3, 0, 0.002); });
    B.mat(NV).box(0.2, 0.07, 0.14, 0, 0.2, 0.03, 0.15, 0, 0, 0.02).pop();
    // belly: overlapping bands
    for (i = 0; i < 5; i++) { var bt = i / 4, bp = mix(v(0, 1.1, 0.4), v(0, 0.66, -0.0), bt); B.bone(i < 2 ? 'spine_2' : i < 4 ? 'spine_1' : 'hips').mat(i % 2 ? IV : NV).box(0.3 - Math.abs(i - 1.5) * 0.02, 0.105, 0.09, bp.x, bp.y, bp.z, 0.75, 0, 0, 0.025).mat(DK).box(0.32, 0.02, 0.07, bp.x, bp.y - 0.055, bp.z - 0.03, 0.75, 0, 0, 0.006); }
    B.bone('spine_2').mat(NV).box(0.4, 0.3, 0.2, 0, 1.2, 0.02, 0.7, 0, 0, 0.05); B.bone('hips').mat(NV).box(0.36, 0.22, 0.3, 0, 0.92, -0.36, 0.25, 0, 0, 0.06).mat(IV).box(0.26, 0.05, 0.24, 0, 1.04, -0.36, 0.3, 0, 0, 0.018);
    // shoulders carry a rocket rack each
    sides(function (s, k) {
      var sh = at('front_leg_upper_' + s), el = at('front_leg_lower_' + s), h = at('hand_' + s);
      B.bone('spine_3').mat(DK).ball(0.12, sh.x, sh.y - 0.01, sh.z, 1, 1, 1.1).push(k * 0.27, 1.6, 0.2, -0.1, 0, -k * 0.12).mat(NV).box(0.19, 0.17, 0.32, 0, 0, 0, 0, 0, 0, 0.03).mat(IV).box(0.2, 0.03, 0.3, 0, 0.095, -0.01, 0, 0, 0, 0.01).box(0.025, 0.15, 0.3, k * 0.105, 0, 0, 0, 0, 0, 0.008);
      for (i = 0; i < 9; i++) B.mat(DK).cyl(0.024, 0.024, 0.03, (i % 3 - 1) * 0.055, (Math.floor(i / 3) - 1) * 0.048, 0.162, PI / 2, 0, 0, 10).mat(AM).cyl(0.012, 0.004, 0.03, (i % 3 - 1) * 0.055, (Math.floor(i / 3) - 1) * 0.048, 0.168, PI / 2, 0, 0, 8); B.pop();
      B.bone('front_leg_upper_' + s).mat(DK).limb(sh, el, 0.075, 0.06).mat(IV); along(B, sh, el, v(0, 1, 0), function (L) { B.dome(0.13, 0, 0.0, 0.02, PI / 2, 0, 0, 1, 1, 0.9).box(0.13, L * 0.6, 0.07, 0, L * 0.6, 0.055, 0, 0, 0, 0.02).mat(NV).box(0.15, 0.03, 0.12, 0, L * 0.92, 0, 0, 0, 0, 0.01); });
      B.bone('front_leg_lower_' + s).mat(DK).limb(el, h, 0.06, 0.05).mat(ST).ball(0.068, el.x, el.y, el.z); along(B, el, h, v(0, 1, 0), function (L) { B.mat(IV).cyl(0.085, 0.1, L * 0.8, 0, L * 0.52, 0, 0, 0, 0, 8).mat(NV).geo(plate([[-0.05, 0], [0.05, 0], [0.03, 0.2], [0, 0.24], [-0.03, 0.2]], 0.03), 0, L * 0.12, 0.1, -0.12, 0, 0).mat(AM).box(0.012, L * 0.4, 0.01, 0, L * 0.5, 0.122, 0.02, 0, 0, 0.002); });
      B.bone('hand_' + s).mat(NV).box(0.13, 0.08, 0.16, h.x + k * 0.06, h.y, h.z, 0, 0, 0, 0.02);
      [['index', 0], ['pinky', 0], ['thumb', 1]].forEach(function (f) { var a = at(f[0] + '_1_' + s), t = at(f[0] + '_tip_' + s), m = f[1] ? at('thumb_2_' + s) : a; B.bone(f[0] + (f[1] ? '_2_' : '_1_') + s).mat(DK).limb(f[1] ? m : h, a, 0.032, 0.03).mat(ST); cone(B, 0.036, t.distanceTo(m) * 1.7, m, t.clone().sub(m).add(v(0, -0.02, 0)), 6, 0.6); });
      // legs
      var hip = at('back_leg_upper_' + s), kn = at('back_leg_lower_' + s), an = at('back_leg_ankle_' + s), ft = at('back_leg_foot_' + s), toe = at('back_leg_toe_2_' + s), tip = at('back_leg_tip_' + s);
      B.bone('back_leg_upper_' + s).mat(DK).limb(hip, kn, 0.13, 0.1).mat(IV); along(B, hip, kn, v(k, 0, 0.2), function (L) { B.ball(0.175, 0, L * 0.28, 0.005, 0.95, 1.45, 0.85).mat(NV).box(0.2, 0.05, 0.22, 0, L * 0.86, 0, 0, 0, 0, 0.015).geo(plate([[-0.09, 0.02], [0.09, 0.02], [0.1, 0.2], [0, 0.3], [-0.1, 0.2]], 0.04), 0, -0.02, 0.15, -0.06, 0, 0); });
      B.bone('back_leg_lower_' + s).mat(ST).cyl(0.075, 0.075, 0.25, kn.x, kn.y, kn.z, 0, 0, PI / 2, 14).mat(DK).limb(kn, an, 0.095, 0.075); along(B, kn, an, v(0, -0.4, -1), function (L) { B.mat(IV).box(0.17, L * 0.9, 0.1, 0, L * 0.45, 0.06, 0, 0, 0, 0.03).mat(CY).box(0.07, 0.012, 0.012, 0, L * 0.35, 0.113).box(0.07, 0.012, 0.012, 0, L * 0.45, 0.113).box(0.07, 0.012, 0.012, 0, L * 0.55, 0.113); });
      B.bone('back_leg_ankle_' + s).mat(ST).ball(0.085, an.x, an.y, an.z).mat(DK).limb(an, ft, 0.075, 0.085); along(B, an, ft, v(0, 0, 1), function (L) { B.mat(NV).box(0.18, L * 0.85, 0.09, 0, L * 0.5, 0.055, 0, 0, 0, 0.025); });
      B.bone('back_leg_foot_' + s).mat(IV).box(0.24, 0.12, 0.26, ft.x, 0.13, ft.z + 0.04, 0.2, 0, 0, 0.035).mat(DK).box(0.26, 0.07, 0.3, ft.x, 0.05, ft.z + 0.03, 0, 0, 0, 0.02);
      B.bone('back_leg_toe_1_' + s); [-1, 0, 1].forEach(function (q) { B.mat(NV).box(0.075, 0.075, 0.2, toe.x + q * 0.09, 0.06, toe.z + 0.03 - Math.abs(q) * 0.03, 0.08, q * 0.22, 0, 0.02).mat(ST); cone(B, 0.04, 0.17, v(toe.x + q * 0.11, 0.055, toe.z + 0.11 - Math.abs(q) * 0.03), v(q * 0.25, -0.12, 1), 6, 0.8); }); cone(B, 0.03, 0.12, v(ft.x, 0.06, ft.z - 0.1), v(0, -0.1, -1), 6);
    });
    // neck collars and the head
    [['spine_4', 0.16, 0], ['spine_4', 0.145, 0.09], ['spine_5', 0.13, 0], ['spine_5', 0.12, 0.08]].forEach(function (q, z) { var p = at(q[0]); B.bone(q[0]).mat(z % 2 ? NV : IV).cyl(q[1] * 1.12, q[1], 0.07, p.x, p.y + q[2], p.z + q[2] * 0.15, 0.2, 0, 0, 10); });
    var hd = at('head'); B.bone('head').push(0, hd.y + 0.02, hd.z + 0.04);
    B.mat(NV).box(0.21, 0.17, 0.24, 0, 0.03, -0.01, 0, 0, 0, 0.045).mat(IV).geo(plate([[-0.13, 0.13], [0.06, 0.12], [0.24, 0.07], [0.24, -0.04], [0.1, -0.05], [-0.13, -0.02]], 0.15, 0.03), 0, 0, 0, 0, -PI / 2, 0).geo(plate([[0.16, 0.085], [0.33, 0.03], [0.375, -0.005], [0.36, -0.04], [0.16, -0.045]], 0.105, 0.028), 0, 0, 0, 0, -PI / 2, 0).mat(DK).box(0.02, 0.012, 0.03, 0.035, 0.03, 0.345, 0.4, 0.3).box(0.02, 0.012, 0.03, -0.035, 0.03, 0.345, 0.4, -0.3).mat(NV).geo(plate([[0.02, 0.135], [0.3, 0.07], [0.28, 0.045], [0.0, 0.09]], 0.06, 0.012), 0, 0, 0, 0, -PI / 2, 0);
    B.mat(DK).box(0.185, 0.05, 0.09, 0, 0.055, 0.115, 0, 0, 0, 0.012).mat(AM).box(0.192, 0.017, 0.05, 0, 0.057, 0.135, 0, 0, 0, 0.004); sides(function (s, k) { B.mat(IV).geo(plate([[0, -0.035], [0.05, -0.03], [-0.24, 0.17], [-0.34, 0.2], [-0.2, 0.06]], 0.03, 0.008), k * 0.1, 0.07, -0.04, 0, -PI / 2 - k * 0.22, 0).mat(ST).cyl(0.036, 0.036, 0.025, k * 0.115, 0.02, 0.0, 0, 0, PI / 2, 14).mat(CY).cyl(0.018, 0.018, 0.028, k * 0.117, 0.02, 0, 0, 0, PI / 2, 12); for (var q = 0; q < 6; q++) B.mat(ST).geo(new T.ConeBufferGeometry(0.012, 0.045, 5), k * (0.074 - q * 0.004), -0.055, 0.14 + q * 0.04, PI, 0, 0); });
    B.pop(); var mo = at('mouth'), mt = at('mouth_tip'); B.bone('mouth'); along(B, mo, mt, v(0, 1, 0), function (L) { B.mat(NV).box(0.15, 0.27, 0.06, 0, 0.055, -0.01, 0, 0, 0, 0.02).mat(IV).box(0.12, 0.14, 0.05, 0, 0.13, -0.03, 0.12, 0, 0, 0.018).mat(CY).box(0.06, 0.14, 0.012, 0, 0.06, 0.03); sides(function (s, k) { for (var q = 0; q < 5; q++) B.mat(ST).geo(new T.ConeBufferGeometry(0.011, 0.05, 5), k * 0.062, 0.03 + q * 0.035, 0.04, PI / 2, 0, 0); }); });
    // the fins: a rising sail of vanes, dark metal with a burning seam. They light up before the beam
    var FN = [['spine_5', 0.12, -0.02], ['spine_4', 0.22, 0], ['spine_3', 0.36, 0.02], ['spine_2', 0.46, 0.0], ['spine_1', 0.47, 0], ['hips', 0.4, 0], ['tail_1', 0.32, 0], ['tail_2', 0.25, 0], ['tail_3', 0.18, 0], ['tail_4', 0.12, 0]];
    FN.forEach(function (f, q) { var p = at(f[0]), nx = at(q ? FN[q - 1][0] : 'head'), d = nx.clone().sub(p).normalize(), out = new V3().crossVectors(d, v(1, 0, 0)).normalize(); if (out.y < 0 && q > 4) out.negate(); if (q <= 4 && out.z > 0) out.negate(); var base = p.clone().addScaledVector(out, [0.09, 0.13, 0.19, 0.22, 0.22, 0.2, 0.15, 0.12, 0.09, 0.065][q]), h = f[1];
      B.bone(f[0]); along(B, base, base.clone().add(out), d, function () { [0, 1, -1].forEach(function (k) { if (k && h < 0.2) return; var s = k ? 0.62 : 1; B.push(k * h * 0.22, 0, k ? -0.05 : 0, k ? 0.1 : 0, 0, -k * 0.34, s); var pts = [[-h * 0.3, -0.03], [h * 0.34, -0.03], [h * 0.22, h * 0.55], [-h * 0.2, h * 1.05], [-h * 0.42, h * 0.98], [-h * 0.3, h * 0.45]]; B.mat(NV).geo(plate(pts, 0.035, 0.012), 0, 0, 0, 0, -PI / 2, 0).mat(CY).geo(plate([[-h * 0.12, h * 0.08], [h * 0.1, h * 0.08], [h * 0.04, h * 0.45], [-h * 0.2, h * 0.86], [-h * 0.26, h * 0.8], [-h * 0.14, h * 0.4]], 0.042, 0.004), 0, 0, 0, 0, -PI / 2, 0); B.pop(); }); }); });
    // tail: armoured rings, ending in a flanged mace
    for (i = 1; i <= 5; i++) { var a = at('tail_' + i), b = at(i < 5 ? 'tail_' + (i + 1) : 'tail_tip'); B.bone('tail_' + i); along(B, a, b, v(0, 1, 0), function (L) { for (var q = 0; q < 3; q++) { var r = [0.2, 0.16, 0.12, 0.09, 0.065][i - 1] * (1 - q * 0.06), y = L * (0.16 + q * 0.33); B.mat(q % 2 ? NV : IV).cyl(r, r * 0.84, L * 0.27, 0, y, 0, 0, PI / 8, 0, 8).mat(DK).cyl(r * 0.86, r * 0.86, L * 0.06, 0, y + L * 0.16, 0, 0, PI / 8, 0, 8); } }); }
    var tt = at('tail_tip'); B.bone('tail_5').push(tt.x, tt.y, tt.z + 0.05, 0.1).mat(DK).ball(0.12, 0, 0, 0, 1, 1, 1.5); for (i = 0; i < 6; i++) B.push(0, 0, 0, 0, 0, i * PI / 3).mat(ST).geo(plate([[-0.18, 0.08], [0.16, 0.08], [0.02, 0.24], [-0.14, 0.28]], 0.028, 0.008), 0, 0, 0, 0, -PI / 2, 0).pop(); cone(B, 0.07, 0.24, v(0, 0, -0.14), v(0, 0, -1), 8); B.mat(CY).torus(0.115, 0.012, 0, 0, 0.08).pop();
    // rivets and hatches
    for (i = 0; i < 60; i++) { var an2 = rnd() * 6.28, zz = rnd(); B.bone('spine_2').mat(rnd() < 0.5 ? ST : DK).box(0.03 + rnd() * 0.05, 0.02 + rnd() * 0.04, 0.02, Math.sin(an2) * 0.215, 1.05 + zz * 0.3, -0.02 + zz * 0.2 + Math.cos(an2) * 0.13, 0.6, an2, 0, 0.004); }
    return B.build();
  };

  /* ================================================================ the dragons */
  function dragon(C) {
    var R = BM.Rig('dragon'), B = BM.Build(0, R.ix), at = R.at, i, rnd = rng(C.seed), P = pal([C.back, C.flank, C.belly, C.bellyGap, C.glow, C.wing, C.vein]);
    function skin(u, a, k) { var c = Math.cos(a); if (c < -0.62) return k % 3 ? 2 : 3; return c > 0.45 ? 0 : 1; }
    function muscle(a, u, k) { var c = Math.cos(a); return 1 + 0.05 * Math.sin(a * 2 + u * 9) * (1 - Math.abs(c)) + (c < -0.62 && k % 3 === 0 ? -0.05 : 0); }
    var body = chain(R, [['head', 0.1, 0.1, [0, -0.01, 0.02]], ['spine_4', 0.115, 0.13], ['spine_3', 0.135, 0.165], ['spine_2', 0.2, 0.24, [0, -0.02, 0]], ['spine_1', 0.285, 0.31, [0, -0.04, 0]], ['spine_0', 0.27, 0.29, [0, -0.03, 0]], ['hips', 0.23, 0.24], ['tail_1', 0.17, 0.18], ['tail_2', 0.12, 0.13], ['tail_3', 0.09, 0.095], ['tail_4', 0.065, 0.07], ['tail_5', 0.045, 0.05], ['tail_6', 0.028, 0.032], ['tail_tip', 0.01, 0.012, 0, 'tail_6']]);
    loft(B, body, { seg: 28, sub: 9, pal: P, pick: skin, shape: muscle });
    // shoulders and haunches
    sides(function (s, k) {
      loft(B, chain(R, [['front_leg_collar_' + s, 0.1, 0.13, [k * 0.1, 0.24, -0.05], 'spine_1'], ['front_leg_' + s, 0.105, 0.14, [-k * 0.02, -0.02, 0]], ['front_ankle_' + s, 0.062, 0.07], ['front_foot_' + s, 0.05, 0.055], ['front_toes_' + s, 0.07, 0.04, [0, 0.03, 0]], ['front_toes_tip_' + s, 0.05, 0.02, [0, 0.01, -0.06], 'front_toes_' + s]]), { seg: 14, sub: 6, pal: P, pick: function (u, a) { return u > 0.75 ? 0 : 1; }, up: v(0, 0.2, 1) });
      loft(B, chain(R, [['back_leg_hip_' + s, 0.12, 0.2, [k * 0.04, 0.2, 0], 'hips'], ['back_leg_' + s, 0.13, 0.2, [-k * 0.02, -0.04, 0.05]], ['back_ankle_' + s, 0.075, 0.09], ['back_foot_' + s, 0.05, 0.055], ['back_toes_' + s, 0.075, 0.042, [0, 0.02, 0]], ['back_toes_tip_' + s, 0.05, 0.02, [0, 0.01, -0.04], 'back_toes_' + s]]), { seg: 14, sub: 6, pal: P, pick: function (u) { return u > 0.7 ? 0 : 1; }, up: v(0, 0.2, 1) });
      ['front', 'back'].forEach(function (f) { var a = at(f + '_toes_' + s), t = at(f + '_toes_tip_' + s); B.bone(f + '_toes_' + s).mat(C.claw); [-1, 0, 1].forEach(function (q) { var o = v(a.x + q * 0.055, 0.045, t.z - 0.05 - Math.abs(q) * 0.03); cone(B, 0.022, 0.13, o, v(q * 0.35, -0.18, 1), 6, 0.8); }); cone(B, 0.018, 0.09, v(a.x, 0.05, at(f + '_foot_' + s).z - 0.03), v(0, -0.25, -1), 6); });
      // the wing: arm, fingers and skin
      var W = function (n) { return at(n + '_' + s); }, ext = function (n) { var m = W('wing_feather_' + n + '_1'), t = W('wing_feather_' + n + '_tip'); return t.clone().addScaledVector(t.clone().sub(m), n === 1 ? 0.35 : 0.85); };
      loft(B, [['shoulder', 0.11, 0.13, v(k * 0.1, 0.1, 0)], ['wing_1', 0.075, 0.08], ['wing_2', 0.062, 0.062], ['wing_3', 0.05, 0.05], ['wing_4', 0.042, 0.042], ['wing_5', 0.024, 0.024], ['wing_tip', 0.007, 0.007]].map(function (e) { var p = W(e[0]); if (e[3]) p.add(e[3]); return { p: p, b: R.ix[(e[0] === 'wing_tip' ? 'wing_5' : e[0]) + '_' + s], r: [e[1], e[2]] }; }), { seg: 12, sub: 6, pal: P, pick: function () { return 0; } });
      var ch = []; for (i = 1; i <= 5; i++) { var c = [W('wing_feather_' + i + '_0'), W('wing_feather_' + i + '_1'), ext(i)], bi = R.ix['wing_feather_' + i + '_0_' + s], bj = R.ix['wing_feather_' + i + '_1_' + s]; ch.push({ p: c, b: [bi, bj] }); if (i > 1) loft(B, [{ p: c[0], b: bi, r: [0.026, 0.026] }, { p: c[1], b: bj, r: [0.018, 0.018] }, { p: c[2], b: bj, r: [0.004, 0.004] }], { seg: 8, sub: 6, pal: P, pick: function () { return 0; } }); }
      ch.unshift({ p: [v(k * 0.17, 0.86, 0.3), v(k * 0.24, 0.84, 0.0), v(k * 0.19, 0.84, -0.42)], b: [R.ix.spine_0, R.ix.hips] }); ch.push({ p: [W('wing_5'), mix(W('wing_5'), W('wing_tip'), 0.5), W('wing_tip')], b: [R.ix['wing_5_' + s], R.ix['wing_5_' + s]] });
      for (i = 0; i < ch.length - 1; i++) web(B, ch[i], ch[i + 1], P, i);
      B.bone('wing_4_' + s).mat(C.claw); cone(B, 0.026, 0.2, W('wing_4'), v(k * 0.1, 0.25, 1), 6);
      // horns: long, ringed, swept back
      var h0 = W('horn_base').add(v(k * 0.055, 0.06, -0.02)), h1 = at('horn_' + s).add(v(k * 0.03, 0.02, -0.06)), h2 = at('horn_tip_' + (k > 0 ? 'L' : 'R')).add(v(k * 0.05, 0.05, -0.22)); loft(B, [{ p: h0, b: R.ix.head, r: [0.045, 0.045] }, { p: h1, b: R.ix.head, r: [0.036, 0.036] }, { p: h2, b: R.ix.head, r: [0.004, 0.004] }], { seg: 10, sub: 9, pal: pal([C.horn, C.claw]), pick: function (u, a, q) { return q % 3 ? 0 : 1; }, shape: function (a, u, q) { return q % 3 ? 1 : 1.12; } });
      B.bone('head').mat(C.horn); cone(B, 0.024, 0.2, at('head').add(v(k * 0.085, 0.0, -0.02)), v(k * 0.55, -0.05, -1), 7); cone(B, 0.018, 0.13, at('head').add(v(k * 0.085, -0.06, 0.02)), v(k * 0.5, -0.35, -1), 7);
    });
    // head: long wedge skull, brow, open-hinged jaw, teeth
    var hd = at('head'), mu = at('mouth_upper'), mut = at('mouth_upper_tip'), H = R.ix.head, ML = R.ix.mouth_lower, tipU = mut.clone().add(v(0, 0.05, 0.02)); tipU.x = 0;
    loft(B, [{ p: hd.clone().add(v(0, 0.0, -0.06)), b: H, r: [0.1, 0.1] }, { p: hd.clone().add(v(0, 0.02, 0.06)), b: H, r: [0.115, 0.095] }, { p: mu.clone().add(v(0, 0.03, 0.02)), b: H, r: [0.085, 0.066] }, { p: mix(mu, tipU, 0.6).add(v(0, 0.02, 0)), b: H, r: [0.062, 0.045] }, { p: tipU, b: H, r: [0.045, 0.034] }, { p: tipU.clone().add(v(0, -0.01, 0.05)), b: H, r: [0.012, 0.012] }], { seg: 18, sub: 6, pal: P, pick: function (u, a) { return Math.cos(a) > 0.1 ? 0 : 1; }, shape: function (a, u) { return 1 + 0.12 * Math.pow(Math.max(0, Math.cos(a - 0.9)), 6) + 0.12 * Math.pow(Math.max(0, Math.cos(a + 0.9)), 6); } });
    var jl = at('mouth_lower'), jt = at('mouth_lower_tip'); jl.x = jt.x = 0; jt = jl.clone().add(jt.clone().sub(jl).multiplyScalar(1.12)); loft(B, [{ p: jl.clone().add(v(0, 0.02, -0.06)), b: ML, r: [0.08, 0.05] }, { p: mix(jl, jt, 0.35), b: ML, r: [0.066, 0.036] }, { p: mix(jl, jt, 0.8), b: ML, r: [0.045, 0.026] }, { p: jt, b: ML, r: [0.012, 0.01] }], { seg: 14, sub: 5, pal: P, pick: function (u, a) { return Math.cos(a) > 0.2 ? 6 : 2; }, up: v(0, 0.5, 1) });
    var jd = jt.clone().sub(jl).normalize(), jn = new V3().crossVectors(jd, v(1, 0, 0)).normalize(); if (jn.z < 0) jn.negate();
    sides(function (s, k) { for (i = 0; i < 8; i++) { var u = i / 7, big = i === 6 ? 1.8 : 1; B.bone('head').mat(C.tooth); cone(B, 0.011 * big, 0.05 * big, mix(mu, tipU, 0.05 + u * 0.95).add(v(k * (0.066 - u * 0.03), -0.01, 0)), v(k * 0.1, -1, 0.1), 5); B.bone('mouth_lower'); cone(B, 0.01 * big, 0.045 * big, mix(jl, jt, 0.25 + u * 0.68).add(v(k * (0.056 - u * 0.028), 0, 0)).addScaledVector(jn, 0.02), jn, 5); }
      B.bone('head').mat(C.glow).ball(0.024, hd.x + k * 0.086, hd.y + 0.045, hd.z + 0.1, 0.55, 0.8, 1.3, 0, k * 0.25, 0).mat(C.horn).box(0.03, 0.022, 0.14, hd.x + k * 0.082, hd.y + 0.078, hd.z + 0.08, 0.25, k * 0.2, k * 0.4, 0.008); });
    // a row of spines from brow to tail, crest plates over the shoulders
    var SP = ['head', 'spine_4', 'spine_3', 'spine_2', 'spine_1', 'spine_0', 'hips', 'tail_1', 'tail_2', 'tail_3', 'tail_4', 'tail_5', 'tail_6'], top = [0.1, 0.125, 0.16, 0.22, 0.27, 0.26, 0.24, 0.18, 0.13, 0.095, 0.07, 0.05, 0.03];
    for (i = 0; i < SP.length - 1; i++) for (var q = 0; q < 3; q++) { var t = q / 3, a = mix(at(SP[i]), at(SP[i + 1]), t); a.y += top[i] + (top[i + 1] - top[i]) * t - 0.03; if (i === 4 || (i === 5 && q < 2)) { if (i === 5 || q) continue; } var h = (0.06 + 0.13 * Math.sin(Math.min(1, (i + t) / 7) * PI * 0.8) + (i > 7 ? 0.02 : 0)) * C.spine; B.bone(SP[t > 0.55 ? i + 1 : i]).mat(q === 1 ? C.horn : C.spike); cone(B, 0.045 * (0.6 + h * 3), h * 1.5, a, v(0, 0.8, -0.75), 5, 0.3); }
    // tail blade
    var tt = at('tail_tip'); B.bone('tail_6').mat(C.spike).geo(plate([[0, 0.12], [0.1, -0.02], [0.05, -0.18], [0, -0.34], [-0.05, -0.18], [-0.1, -0.02]], 0.03, 0.01), tt.x, tt.y, tt.z + 0.05, PI / 2, 0, 0);
    // scutes: raised plates scattered over neck, back and thighs
    for (i = 0; i < 240; i++) { var si = Math.floor(rnd() * 7) + 1, st = rnd(), pA = at(SP[si]), pB = at(SP[Math.min(SP.length - 1, si + 1)]), c0 = mix(pA, pB, st), an = (rnd() - 0.5) * 2.5, r = top[si] + (top[Math.min(12, si + 1)] - top[si]) * st, rr = r * 0.93, dir = v(Math.sin(an) * rr, Math.cos(an) * rr, 0); B.bone(SP[st > 0.55 ? si + 1 : si]).mat(rnd() < 0.7 ? C.back : C.spike); cone(B, 0.03 + rnd() * 0.022, 0.075 + rnd() * 0.03, c0.clone().add(dir), v(dir.x * 1.6, dir.y * 1.6, -r * 2.4), 5, 0.4); }
    // a saddle for the rider, glowing seams along the flank
    B.bone('spine_1').mat({ color: 0x3b2a20, metal: 0, rough: 0.8 }).box(0.17, 0.045, 0.26, 0, 0.985, 0.33, 0.12, 0, 0, 0.02).box(0.13, 0.08, 0.05, 0, 1.02, 0.21, -0.2, 0, 0, 0.02).mat({ color: 0xb08a4c, metal: 0.95, rough: 0.35 }).cyl(0.012, 0.012, 0.16, 0, 1.05, 0.44, 0, 0, PI / 2, 8).torus(0.3, 0.012, 0, 0.71, 0.33, 0, 0, 0);
    if (C.extra) C.extra(B, R, rnd); return B.build();
  }
  /* wing skin between two fingers: four-bone blend, scalloped trailing edge, both faces */
  function web(B, a, b, P, n) {
    var U = 9, S = 7, p = [], J = [], W = [], pi = [], ix = [], face = 0, i, j; function pt(c, u) { return u < 0.5 ? mix(c.p[0], c.p[1], u * 2) : mix(c.p[1], c.p[2], u * 2 - 1); }
    for (face = 0; face < 2; face++) for (i = 0; i <= U; i++) for (j = 0; j <= S; j++) {
      var s = j / S, u = i / U * (1 - 0.2 * Math.sin(s * PI)), q = mix(pt(a, u), pt(b, u), s); q.y -= Math.sin(s * PI) * 0.035 * u - (face ? -0.0035 : 0.0035); var k = Math.max(0, Math.min(1, (u - 0.3) / 0.4)); p.push(q.x, q.y, q.z); J.push(a.b[0], a.b[1], b.b[0], b.b[1]); W.push((1 - s) * (1 - k), (1 - s) * k, s * (1 - k), s * k); pi.push((i + j * 3 + n) % 7 === 0 && i > 1 && i < U ? 6 : 5);
    }
    var off = (U + 1) * (S + 1); for (i = 0; i < U; i++) for (j = 0; j < S; j++) { var A = i * (S + 1) + j, C = A + 1, D = A + S + 1, E = D + 1; ix.push(A, D, C, C, D, E, A + off, C + off, D + off, C + off, E + off, D + off); }
    // face 0 is the upper one: turn both round if the winding came out upside down
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setIndex(ix); g.computeVertexNormals(); if (g.attributes.normal.array[((U >> 1) * (S + 1) + (S >> 1)) * 3 + 1] < 0) for (i = 0; i < ix.length; i += 3) { var t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } soft(B, p, J, W, pi, ix, P);
  }
  B3.cinderwing = function () {
    return dragon({ seed: 41, spine: 1, back: { color: 0x2a1413, metal: 0.25, rough: 0.42 }, flank: { color: 0x5c1a14, metal: 0.2, rough: 0.46 }, belly: { color: 0xb5713c, metal: 0.1, rough: 0.5 }, bellyGap: { color: 0xff6a1c, glow: 0.35, rough: 0.6 }, glow: { color: 0xffc04a, glow: 1 }, wing: { color: 0x8a2415, glow: 0.035, rough: 0.55, metal: 0 }, vein: { color: 0xa8341a, glow: 0.07, rough: 0.5, metal: 0 }, claw: { color: 0x1a1513, metal: 0.4, rough: 0.3 }, horn: { color: 0x2b211d, metal: 0.3, rough: 0.4 }, spike: { color: 0x1d1110, metal: 0.3, rough: 0.4 }, tooth: { color: 0xe6dac0, metal: 0, rough: 0.4 } });
  };
  B3.rimewing = function () {
    var ICE = { color: 0xbfeaff, metal: 0.1, rough: 0.12, glow: 0.1 };
    return dragon({ seed: 97, spine: 1.35, back: { color: 0x8fa9bd, metal: 0.3, rough: 0.3 }, flank: { color: 0xb9cad6, metal: 0.25, rough: 0.34 }, belly: { color: 0xe6ecef, metal: 0.05, rough: 0.45 }, bellyGap: { color: 0x7fd4ff, glow: 0.3, rough: 0.4 }, glow: { color: 0x8fe8ff, glow: 1 }, wing: { color: 0x5d8fb4, glow: 0.03, rough: 0.35, metal: 0.1 }, vein: { color: 0x9fdcff, glow: 0.09, rough: 0.3, metal: 0 }, claw: { color: 0x2c4152, metal: 0.4, rough: 0.2 }, horn: ICE, spike: ICE, tooth: { color: 0xf2f7fa, metal: 0, rough: 0.3 }, extra: function (B, R, rnd) {
      // clusters of clear ice over the shoulders, elbows and tail
      ['spine_1', 'spine_1', 'spine_2', 'hips', 'tail_1', 'tail_2', 'wing_1_l', 'wing_1_r', 'wing_3_l', 'wing_3_r', 'back_leg_l', 'back_leg_r'].forEach(function (n, k) { var p = R.at(n), sx = /_l$/.test(n) ? 1 : /_r$/.test(n) ? -1 : k % 2 ? 1 : -1, big = /spine|hips/.test(n) ? 1 : 0.6; for (var i = 0; i < 6; i++) { B.bone(n).mat(i % 3 ? ICE : { color: 0xe9f8ff, metal: 0, rough: 0.15, glow: 0.05 }); cone(B, (0.02 + rnd() * 0.025) * big, (0.14 + rnd() * 0.22) * big, p.clone().add(v(sx * (big === 1 ? 0.17 : 0.03) + (rnd() - 0.5) * 0.06, big === 1 ? 0.17 : 0.03, (rnd() - 0.5) * 0.14)), v(sx * (0.5 + rnd() * 0.5), 0.8 + rnd() * 0.5, -0.5 - rnd()), 5); } });
    } });
  };

  /* ================================================================ LOOMSTRIDER · the walker. Authored for a body stretched 1.9 times in height */
  B3.loomstrider = function () {
    var R = BM.Rig('spider'), B = BM.Build(0, R.ix), at = R.at, i, Y = 1 / 1.9, SH = { color: 0x74886a, metal: 0.45, rough: 0.42 }, SD = { color: 0x46554a, metal: 0.8, rough: 0.45 }, BR = { color: 0xb8925a, metal: 0.95, rough: 0.34 }, DK = { color: 0x1f2224, metal: 0.9, rough: 0.45 }, GL = { color: 0xb6ff5e, glow: 0.85, metal: 0, rough: 0.4 }, ST = { color: 0x959b9a, metal: 0.95, rough: 0.35 };
    var cy = 0.3;                                      // the hull hangs above the skeleton's low spine
    B.bone('spine_1').mat(DK).ball(0.23, 0, cy - 0.02, 0.06, 1.15, 0.75 * Y, 1.25).mat(SH).dome(0.25, 0, cy, 0.06, 0, 0, 0, 1.18, 0.95 * Y, 1.3).mat(BR).torus(0.27, 0.014, 0, cy + 0.004, 0.06, PI / 2, 0, 0).mat(SD).box(0.16, 0.05 * Y, 0.42, 0, cy + 0.125, 0.04, 0, 0, 0, 0.012);
    for (i = 0; i < 4; i++) sides(function (s, k) { B.mat(i % 2 ? SD : SH).box(0.1, 0.05 * Y, 0.11, k * (0.19 + 0.02 * Math.sin(i)), cy + 0.075, -0.12 + i * 0.125, 0, 0, -k * 0.55, 0.012).mat(GL).box(0.05, 0.007, 0.007, k * 0.235, cy + 0.058, -0.12 + i * 0.125 + 0.03, 0, 0, -k * 0.55, 0.002); });
    // abdomen: the loom, a wound coil in a ribbed cage
    var ab = at('tail_2'); B.bone('tail_1').push(0, cy + 0.05, -0.55, 0.2).mat(DK).ball(0.2, 0, 0, 0, 1.05, 0.95 * Y, 1.35).mat(GL).ball(0.17, 0, 0, 0, 1.12, 1.08 * Y, 1.3); for (i = -3; i <= 3; i++) { var rr = 0.215 * Math.sqrt(1 - i * i / 14.5); B.push(0, 0, i * 0.075).mat(i % 2 ? SH : BR); for (var q = 0; q < 10; q++) { var a0 = q / 10 * 6.283; B.box(rr * 0.6, 0.045 * Y, 0.044, Math.cos(a0) * rr * 1.06, Math.sin(a0) * rr * Y * 1.02, 0, 0, 0, a0 + PI / 2, 0.006); } B.pop(); } B.mat(ST); cone(B, 0.05, 0.26, v(0, 0, -0.24), v(0, 0.1, -1), 8); B.pop().mat(DK).limb(v(0, cy, -0.18), v(0, cy + 0.04, -0.36), 0.09, 0.07);
    // head: a cluster of lenses under a hood
    B.bone('spine_2').push(0, cy - 0.01, 0.42, 0.12).mat(SH).ball(0.13, 0, 0, 0, 1.1, 0.85 * Y, 1.1).mat(SD).box(0.22, 0.03 * Y, 0.16, 0, 0.062, 0.03, 0.2, 0, 0, 0.01); [[0, 0.012, 0.03], [0.055, 0.02, 0.022], [-0.055, 0.02, 0.022], [0.095, 0.005, 0.016], [-0.095, 0.005, 0.016], [0.035, -0.022, 0.014], [-0.035, -0.022, 0.014]].forEach(function (e) { var z = Math.sqrt(Math.max(0, 1 - Math.pow(e[0] / 0.143, 2))) * 0.143; B.mat(DK).cyl(e[2] * 1.4, e[2] * 1.3, 0.03, e[0], e[1], z - 0.004, PI / 2, 0, 0, 12).mat(GL).ball(e[2], e[0], e[1], z + 0.01, 1, Y * 1.3, 0.6); }); B.pop();
    sides(function (s, k) { var t = at('teeth_' + s); B.bone('spine_2').mat(BR); cone(B, 0.035, 0.2, v(k * 0.07, cy - 0.05, 0.47), v(-k * 0.3, -0.55, 0.6), 6);
      // the lances
      B.bone('spine_1').push(k * 0.2, cy + 0.17, 0.12).mat(SD).box(0.09, 0.075 * Y, 0.3, 0, 0, -0.04, 0, 0, 0, 0.012).mat(ST).box(0.022, 0.03 * Y, 0.62, 0.022, 0, 0.3, 0, 0, 0, 0.004).box(0.022, 0.03 * Y, 0.62, -0.022, 0, 0.3, 0, 0, 0, 0.004).mat(GL).box(0.014, 0.012, 0.56, 0, 0, 0.3, 0, 0, 0, 0.002).mat(BR); for (i = 0; i < 4; i++) B.box(0.08, 0.05 * Y, 0.02, 0, 0, 0.12 + i * 0.13, 0, 0, 0, 0.004); B.pop();
      // eight legs
      'abcd'.split('').forEach(function (l) { var p1 = at('leg_' + l + '_1_' + s), p2 = at('leg_' + l + '_2_' + s), p3 = at('leg_' + l + '_3_' + s), p4 = at('leg_' + l + '_tip_' + s), hub = v(p1.x + k * 0.06, cy - 0.02, p1.z * 1.4 + (l === 'a' ? 0.06 : l === 'd' ? -0.06 : 0)), out = p2.clone().sub(p1).setY(0).normalize();
        B.bone('spine_1').mat(DK).ball(0.065, hub.x, hub.y, hub.z, 1, Y * 1.4, 1); B.bone('leg_' + l + '_1_' + s).mat(DK).limb(hub, p2, 0.045, 0.034).mat(SH); along(B, hub, p2, v(0, 1, 0), function (L) { B.box(0.085, L * 0.62, 0.05, 0, L * 0.5, 0.032, 0, 0, 0, 0.014).mat(BR).box(0.095, 0.02, 0.085, 0, L * 0.84, 0, 0, 0, 0, 0.005).mat(GL).box(0.01, L * 0.4, 0.008, 0, L * 0.5, 0.06, 0, 0, 0, 0.002); });
        B.bone('leg_' + l + '_2_' + s).mat(ST).ball(0.05, p2.x, p2.y, p2.z, 1, 0.7, 1).mat(DK).limb(p2, p3, 0.034, 0.026).mat(SD); along(B, p2, p3, v(0, 1, 0), function (L) { B.box(0.07, L * 0.7, 0.042, 0, L * 0.45, 0.024, 0, 0, 0, 0.012).mat(ST).cyl(0.01, 0.01, L * 0.8, 0, L * 0.5, -0.032, 0, 0, 0, 6); });
        B.bone('leg_' + l + '_3_' + s).mat(BR).ball(0.036, p3.x, p3.y, p3.z, 1, 0.7, 1).mat(SH).limb(p3, mix(p3, p4, 0.6), 0.034, 0.024).mat(ST); along(B, mix(p3, p4, 0.45), p4, v(0, 0, 1), function (L) { B.geo(new T.ConeBufferGeometry(0.024, L * 1.02, 6), 0, L * 0.5, 0); }); }); });
    return B.build();
  };

  /* ================================================================ STORMHART · the thunder stag */
  B3.stormhart = function () {
    var R = BM.Rig('horse'), B = BM.Build(0, R.ix), at = R.at, i, HD = { color: 0x2f3a55, metal: 0.1, rough: 0.5 }, H2 = { color: 0x62718f, metal: 0.12, rough: 0.55 }, MN = { color: 0xc9d3df, metal: 0, rough: 0.7 }, BR = { color: 0xb9975c, metal: 0.95, rough: 0.32 }, IR = { color: 0x3a3f49, metal: 0.9, rough: 0.4 }, GL = { color: 0x9fc4ff, glow: 0.95, metal: 0, rough: 0.3 }, HF = { color: 0x15171c, metal: 0.4, rough: 0.35 }, P = pal([HD, H2, MN, GL]), rnd = rng(9);
    loft(B, chain(R, [['head', 0.075, 0.1, [0, 0, 0.0]], ['spine_6', 0.105, 0.17], ['spine_5', 0.15, 0.25, [0, -0.02, -0.0]], ['spine_4', 0.215, 0.33, [0, -0.1, 0.02]], ['spine_3', 0.245, 0.33, [0, -0.07, 0]], ['spine_2', 0.235, 0.28, [0, -0.04, 0]], ['spine_1', 0.215, 0.24, [0, -0.01, 0]], ['hips', 0.215, 0.24, [0, -0.02, 0]], ['tail_1', 0.12, 0.13, [0, -0.03, 0.03]], ['tail_1', 0.03, 0.04, [0, -0.02, -0.12]]]), { seg: 22, sub: 7, pal: P, pick: function (u, a) { return Math.cos(a) > 0.15 ? 0 : 1; }, shape: function (a, u) { return 1 + 0.03 * Math.sin(a * 3 + u * 14); } });
    // skull and muzzle
    var hd = at('head'), ns = at('nose'), nt = at('head_leaf'); loft(B, [{ p: hd.clone().add(v(0, 0.03, -0.06)), b: R.ix.head, r: [0.08, 0.09] }, { p: hd.clone().add(v(0, 0.0, 0.05)), b: R.ix.head, r: [0.09, 0.105] }, { p: ns.clone().add(v(0, 0.08, -0.07)), b: R.ix.head, r: [0.056, 0.064] }, { p: nt.clone().add(v(0, 0.08, -0.05)), b: R.ix.head, r: [0.048, 0.048] }, { p: nt.clone().add(v(0, 0.05, -0.01)), b: R.ix.head, r: [0.02, 0.02] }], { seg: 16, sub: 6, pal: P, pick: function () { return 0; } });
    var f = ns.clone().sub(hd).normalize(); along(B, hd.clone().add(v(0, 0.07, 0.05)), ns.clone().add(v(0, 0.09, 0.0)), v(0, 1, 1), function (L) { B.bone('head').mat(BR).geo(plate([[-0.055, -0.04], [0.055, -0.04], [0.035, L * 0.7], [0, L * 1.05], [-0.035, L * 0.7]], 0.03, 0.01), 0, 0, 0.02).mat(GL).box(0.012, L * 0.6, 0.012, 0, L * 0.35, 0.036, 0, 0, 0, 0.003); });
    sides(function (s, k) {
      B.bone('head').mat(GL).ball(0.02, hd.x + k * 0.076, hd.y + 0.0, hd.z + 0.09, 0.6, 0.8, 1.3).mat(HD).geo(plate([[0, 0], [0.035, 0.08], [0.01, 0.2], [-0.03, 0.08]], 0.02, 0.005), hd.x + k * 0.08, hd.y + 0.07, hd.z - 0.04, -0.4, 0, -k * 0.95);
      // antlers: a branching crown, bone at the root and lightning at the tips
      var H = R.ix.head, root = hd.clone().add(v(k * 0.045, 0.1, -0.02)), pts = [root, root.clone().add(v(k * 0.2, 0.2, -0.12)), root.clone().add(v(k * 0.44, 0.46, -0.13)), root.clone().add(v(k * 0.5, 0.8, 0.02)), root.clone().add(v(k * 0.4, 1.08, 0.2))], ap = pal([{ color: 0x5b4d3c, metal: 0.1, rough: 0.6 }, { color: 0x9d8f78, metal: 0.1, rough: 0.5 }, GL]);
      function horn(ps, r) { loft(B, ps.map(function (p, i) { var q = 1 - i / (ps.length - 1); return { p: p, b: H, r: [r * (0.12 + q * 0.88), r * (0.12 + q * 0.88)] }; }), { seg: 9, sub: 6, pal: ap, pick: function (u) { return u > 0.74 ? 2 : u > 0.4 ? 1 : 0; }, shape: function (a, u) { return 1 + 0.08 * Math.sin(a * 4 + u * 20); } }); }
      horn(pts, 0.042); [[0.6, [k * 0.02, 0.16, 0.24], 0.026], [1.5, [k * 0.22, 0.2, 0.18], 0.028], [2.1, [k * 0.28, 0.26, -0.06], 0.028], [2.6, [-k * 0.04, 0.26, 0.26], 0.026], [3.1, [k * 0.2, 0.3, 0.0], 0.024], [3.5, [-k * 0.16, 0.2, 0.16], 0.02]].forEach(function (b) { var s0 = Math.floor(b[0]), q = mix(pts[s0], pts[s0 + 1], b[0] - s0), d = v(b[1][0], b[1][1], b[1][2]); horn([q, q.clone().addScaledVector(d, 0.5).add(v(k * 0.03, -0.02, 0)), q.clone().add(d)], b[2]); });
      // legs
      loft(B, chain(R, [['back_leg_pelvis_' + s, 0.13, 0.16, [k * 0.03, -0.02, -0.12], 'hips'], ['back_leg_upper_' + s, 0.11, 0.18, [-k * 0.02, 0.02, 0.03]], ['back_leg_lower_' + s, 0.07, 0.11], ['back_leg_ankle_' + s, 0.042, 0.055], ['back_leg_foot_' + s, 0.036, 0.042], ['back_leg_toe_' + s, 0.045, 0.05, 0, 'back_leg_foot_' + s]]), { seg: 14, sub: 6, pal: P, pick: function (u) { return u < 0.6 ? 0 : 1; }, up: v(0, 0, 1) });
      loft(B, chain(R, [['front_scapula_' + s, 0.08, 0.15, [k * 0.02, -0.1, 0.02], 'spine_4'], ['front_humerus_' + s, 0.095, 0.14, [-k * 0.02, 0.04, -0.06], 'front_humerus_' + s], ['front_leg_upper_' + s, 0.065, 0.085], ['front_leg_lower_' + s, 0.042, 0.05], ['front_leg_ankle_' + s, 0.034, 0.04], ['front_leg_foot_' + s, 0.044, 0.05, 0, 'front_leg_ankle_' + s]]), { seg: 14, sub: 6, pal: P, pick: function (u) { return u < 0.6 ? 0 : 1; }, up: v(0, 0, 1) });
      [['back_leg_toe_', 'back_leg_foot_', 'back_leg_ankle_'], ['front_leg_foot_', 'front_leg_ankle_', 'front_leg_lower_']].forEach(function (n) { var t = at(n[0] + s), a = at(n[1] + s), c = at(n[2] + s); B.bone(n[0] + s).mat(HF).cyl(0.075, 0.05, 0.1, t.x, 0.05, t.z + 0.02, -0.12, 0, 0, 12).mat(GL).torus(0.06, 0.008, t.x, 0.105, t.z + 0.012, PI / 2 - 0.12, 0, 0); B.bone(n[2] + s).mat(BR); along(B, a, c, v(0, 0, 1), function (L) { B.box(0.085, L * 0.62, 0.035, 0, L * 0.5, 0.045, 0, 0, 0, 0.012).mat(GL).box(0.01, L * 0.4, 0.008, 0, L * 0.5, 0.066, 0, 0, 0, 0.002); }); });
      // barding: overlapping bronze and iron over shoulder and haunch
      for (i = 0; i < 4; i++) { B.bone('spine_4').mat(i % 2 ? IR : BR).geo(plate([[-0.1, 0], [0.1, 0], [0.09, -0.15], [0, -0.21], [-0.09, -0.15]], 0.022, 0.007), k * (0.225 + i * 0.022 - (i === 3 ? 0.012 : 0)), 1.56 - i * 0.1, 0.42 - i * 0.02, 0, k * PI / 2, 0); B.bone('hips').mat(i % 2 ? IR : BR).geo(plate([[-0.12, 0], [0.12, 0], [0.1, -0.13], [0, -0.18], [-0.1, -0.13]], 0.022, 0.007), k * (0.225 + i * 0.016), 1.5 - i * 0.1, -0.52, 0, k * PI / 2, 0); }
      B.bone('spine_4').mat(GL).box(0.008, 0.02, 0.16, k * 0.262, 1.33, 0.42).box(0.008, 0.12, 0.014, k * 0.262, 1.4, 0.42).box(0.008, 0.02, 0.18, k * 0.262, 1.32, -0.52);
    });
    // mane and tail: long pale strands
    ['spine_4', 'spine_5', 'spine_6', 'head'].forEach(function (n, q) { var p = at(n); for (i = 0; i < 16; i++) { var k = i % 2 ? 1 : -1, z = (rnd() - 0.5) * 0.2; B.bone(n).mat(rnd() < 0.18 ? GL : MN); cone(B, 0.022, 0.3 + rnd() * 0.2, p.clone().add(v(k * 0.03, [0.2, 0.17, 0.12, 0.08][q], z - 0.04)), v(k * (0.35 + rnd() * 0.5), -0.35 - rnd() * 0.5, -0.7), 5, 0.35); } });
    for (i = 0; i < 26; i++) { var n = 'tail_' + (1 + (i % 4)), p = at(n); B.bone(n).mat(i % 6 ? MN : GL); cone(B, 0.03, 0.42 + rnd() * 0.2, p.clone().add(v((rnd() - 0.5) * 0.07, (rnd() - 0.5) * 0.05, 0.03)), v((rnd() - 0.5) * 0.3, -0.22 - rnd() * 0.2, -1), 5, 0.4); }
    for (i = 0; i < 46; i++) { var ra = (i / 45 - 0.5) * 2.6, rp = at('spine_5').add(v(Math.sin(ra) * 0.15, -0.1 - Math.cos(ra) * 0.1, 0.02 + Math.cos(ra) * 0.13 + rnd() * 0.04)); B.bone('spine_5').mat(i % 9 ? (i % 2 ? MN : { color: 0x9aa9bd, metal: 0, rough: 0.7 }) : GL); cone(B, 0.03, 0.3 + rnd() * 0.16, rp, v(Math.sin(ra) * 0.5, -0.9, 0.25 - rnd() * 0.5), 5, 0.4); }
    // saddle
    B.bone('spine_2').mat({ color: 0x4a2f22, metal: 0, rough: 0.8 }).box(0.26, 0.06, 0.4, 0, 1.535, 0.0, 0, 0, 0, 0.025).box(0.2, 0.1, 0.06, 0, 1.56, -0.18, -0.2, 0, 0, 0.02).mat(BR).torus(0.27, 0.013, 0, 1.25, 0.05, 0, 0, 0).box(0.1, 0.09, 0.05, 0, 1.56, 0.18, 0.2, 0, 0, 0.02);
    return B.build();
  };

  /* ================================================================ GALEFIN · the sky shark */
  B3.galefin = function () {
    var R = BM.Rig('shark'), B = BM.Build(0, R.ix), at = R.at, i, SK = { color: 0x35505e, metal: 0.55, rough: 0.3 }, S2 = { color: 0x52717f, metal: 0.5, rough: 0.33 }, WH = { color: 0xdad8ce, metal: 0.15, rough: 0.4 }, OR = { color: 0xe06a22, metal: 0.3, rough: 0.4 }, DK = { color: 0x1b1f23, metal: 0.9, rough: 0.4 }, ST = { color: 0x9aa3a8, metal: 0.95, rough: 0.3 }, GL = { color: 0x6fe9ff, glow: 1, metal: 0, rough: 0.3 }, RD = { color: 0x5b1a1a, metal: 0, rough: 0.5 }, P = pal([SK, S2, WH, OR, RD]);
    function pick(u, a, k) { var c = Math.cos(a); if (c < -0.25) return 2; if (u > 0.42 && u < 0.5 || u > 0.53 && u < 0.55) return 3; return c > 0.4 ? 0 : 1; }
    loft(B, [{ p: at('head').add(v(0, 0.02, -0.1)), b: R.ix.neck, r: [0.33, 0.33] }, { p: at('pelvis').add(v(0, 0.06, -0.1)), b: R.ix.pelvis, r: [0.4, 0.43] }].concat(chain(R, [['tail_1', 0.43, 0.46], ['tail_2', 0.42, 0.45, [0, 0, -0.1]], ['tail_3', 0.36, 0.39], ['tail_4', 0.265, 0.3], ['tail_5', 0.18, 0.21], ['tail_6', 0.115, 0.13], ['tail_7', 0.075, 0.08], ['tail_8', 0.05, 0.06], ['tail_tip', 0.02, 0.03, 0, 'tail_8']])), { seg: 28, sub: 7, pal: P, pick: pick });
    // upper head: blunt cone over the mouth
    var hd = at('head'), ht = at('head_tip'); loft(B, [{ p: hd.clone().add(v(0, 0.08, -0.16)), b: R.ix.head, r: [0.335, 0.28] }, { p: hd.clone().add(v(0, 0.12, 0.14)), b: R.ix.head, r: [0.31, 0.215] }, { p: hd.clone().add(v(0, 0.1, 0.45)), b: R.ix.head, r: [0.24, 0.155] }, { p: ht.clone().add(v(0, 0.1, -0.16)), b: R.ix.head, r: [0.13, 0.095] }, { p: ht.clone().add(v(0, 0.09, 0.02)), b: R.ix.head, r: [0.02, 0.02] }], { seg: 26, sub: 7, pal: P, pick: function (u, a) { var c = Math.cos(a); return c < -0.72 ? 4 : c < -0.35 ? 2 : c > 0.45 ? 0 : 1; }, shape: function (a) { return Math.cos(a) < -0.6 ? 0.86 : 1; } });
    // jaw, hanging open in the rest pose
    var j0 = at('mouth_base').add(v(0, -0.14, 0)), j1 = at('mouth_1').add(v(0, -0.02, 0)), j2 = at('mouth_tip').add(v(0, 0.06, -0.06)); loft(B, [{ p: j0, b: R.ix.mouth_1, r: [0.28, 0.13] }, { p: j1, b: R.ix.mouth_1, r: [0.25, 0.1] }, { p: mix(j1, j2, 0.55), b: R.ix.mouth_1, r: [0.18, 0.075] }, { p: j2, b: R.ix.mouth_1, r: [0.05, 0.03] }], { seg: 22, sub: 6, pal: P, up: v(0, 0.6, 1), pick: function (u, a) { return Math.cos(a) > 0.3 ? 4 : 2; } });
    var jd = j2.clone().sub(j1).normalize(), jn = v(0, 0.75, 0.66);
    sides(function (s, k) {
      for (i = 0; i < 11; i++) { var u = i / 10, w = Math.sqrt(1 - u * u * 0.92); B.bone('head').mat(WH); cone(B, 0.026, 0.1, v(k * 0.235 * w, hd.y - 0.03 + u * -0.0, hd.z + 0.12 + u * 0.6), v(k * -0.1, -1, 0.05), 5, 0.5); B.bone('mouth_1'); cone(B, 0.024, 0.09, mix(j1, j2, u * 0.93).add(v(k * 0.205 * w, 0, 0)).addScaledVector(jn, 0.05), jn, 5, 0.5); if (i < 8) { B.bone('head'); cone(B, 0.02, 0.07, v(k * 0.19 * w, hd.y - 0.03, hd.z + 0.13 + u * 0.55), v(0, -1, -0.4), 5, 0.5); } }
      B.bone('head').mat(DK).ball(0.05, k * 0.268, hd.y + 0.15, hd.z + 0.22, 0.5, 1, 1.2).mat(GL).ball(0.03, k * 0.282, hd.y + 0.152, hd.z + 0.235, 0.5, 0.8, 1.3).mat(OR).box(0.03, 0.02, 0.2, k * 0.262, hd.y + 0.21, hd.z + 0.2, 0.1, k * -0.25, k * 0.3, 0.008);
      for (i = 0; i < 5; i++) B.bone('pelvis').mat(DK).box(0.02, 0.3 - i * 0.02, 0.022, k * (0.385 + i * 0.006), 0.12, 0.52 - i * 0.075, 0, 0, k * -0.1, 0.006).mat(GL).box(0.012, 0.2 - i * 0.02, 0.008, k * (0.396 + i * 0.006), 0.12, 0.512 - i * 0.075);
      // pectoral wings
      loft(B, chain(R, [['front_fin_0_' + s, 0.07, 0.34, [k * 0.3, -0.12, 0.06], 'tail_1'], ['front_fin_1_' + s, 0.052, 0.27, [k * 0.05, 0.03, 0]], ['front_fin_2_' + s, 0.034, 0.18, [k * 0.1, 0.03, -0.08]], ['front_fin_tip_' + s, 0.008, 0.04, [k * 0.3, 0.02, -0.3], 'front_fin_2_' + s]]), { seg: 14, sub: 6, pal: P, up: v(0, 0, 1), pick: function (u, a) { return u > 0.84 ? 3 : Math.sin(a) * k > 0 ? 0 : 2; } });
      loft(B, chain(R, [['back_fin_0_' + s, 0.04, 0.14, [k * 0.1, -0.08, 0], 'tail_4'], ['back_fin_1_' + s, 0.025, 0.09], ['back_fin_tip_' + s, 0.006, 0.02, 0, 'back_fin_1_' + s]]), { seg: 10, sub: 5, pal: P, up: v(0, 0, 1), pick: function () { return 0; } });
      // jets
      B.bone('tail_2').push(k * 0.47, 0.22, -0.35, 0, k * 0.04, 0).mat(ST).cyl(0.12, 0.14, 0.52, 0, 0, 0, PI / 2, 0, 0, 20).mat(OR).cyl(0.143, 0.143, 0.05, 0, 0, 0.1, PI / 2, 0, 0, 20).mat(DK).cyl(0.115, 0.115, 0.03, 0, 0, 0.255, PI / 2, 0, 0, 20).cyl(0.095, 0.115, 0.12, 0, 0, -0.3, PI / 2, 0, 0, 18).mat(GL).cyl(0.08, 0.08, 0.02, 0, 0, -0.35, PI / 2, 0, 0, 16).mat(ST).geo(new T.ConeBufferGeometry(0.06, 0.12, 12), 0, 0, 0.29, PI / 2, 0, 0); for (i = 0; i < 9; i++) B.box(0.012, 0.09, 0.02, Math.cos(i * 0.698) * 0.08, Math.sin(i * 0.698) * 0.08, 0.265, 0, 0.5, i * 0.698 - PI / 2, 0.003); B.pop().mat(DK).box(0.16, 0.05, 0.3, k * 0.4, 0.18, -0.36, 0, 0, k * 0.2, 0.015);
      // torpedo tubes under the chest
      B.bone('tail_1').push(k * 0.24, -0.36, 0.1).mat(DK).cyl(0.07, 0.07, 0.5, 0, 0, 0, PI / 2, 0, 0, 14).mat(OR).cyl(0.05, 0.012, 0.09, 0, 0, 0.28, PI / 2, 0, 0, 12).pop();
    });
    // fins
    B.bone('tail_2').mat(SK).geo(plate([[-0.42, -0.06], [0.34, -0.06], [0.0, 0.34], [-0.3, 0.72], [-0.46, 0.78], [-0.36, 0.36]], 0.075, 0.03), 0, 0.5, -0.36, 0, -PI / 2, 0).mat(OR).geo(plate([[-0.31, 0.5], [-0.13, 0.5], [-0.28, 0.7], [-0.4, 0.74]], 0.082, 0.004), 0, 0.5, -0.36, 0, -PI / 2, 0);
    B.bone('tail_5').mat(SK).geo(plate([[-0.16, 0], [0.1, 0], [-0.08, 0.17], [-0.2, 0.2]], 0.035, 0.012), 0, 0.16, -2.15, 0, -PI / 2, 0);
    B.bone('tail_7').mat(SK).geo(plate([[0.24, 0.0], [0.02, 0.24], [-0.34, 0.86], [-0.5, 0.95], [-0.36, 0.42], [-0.22, 0.04], [-0.32, -0.3], [-0.42, -0.58], [-0.3, -0.56], [0.02, -0.18]], 0.06, 0.022), 0, -0.03, -2.86, 0, -PI / 2, 0).mat(GL).geo(plate([[-0.08, 0.12], [-0.3, 0.6], [-0.36, 0.74], [-0.24, 0.38], [-0.14, 0.08]], 0.066, 0.003), 0, -0.03, -2.86, 0, -PI / 2, 0);
    // a rider's rail
    B.bone('tail_1').mat({ color: 0x3b2a20, metal: 0, rough: 0.8 }).box(0.2, 0.05, 0.34, 0, 0.565, 0.18, -0.04, 0, 0, 0.02).mat(ST).cyl(0.014, 0.014, 0.22, 0, 0.68, 0.34, 0, 0, PI / 2, 8).cyl(0.012, 0.012, 0.13, 0.08, 0.62, 0.34, 0, 0, 0, 8).cyl(0.012, 0.012, 0.13, -0.08, 0.62, 0.34, 0, 0, 0, 8);
    return B.build();
  };
  /* overlapping scales as a packed detail map: xy normal, z roughness, w cavity */
  var scaleT = null;
  BM.scaleTexture = function () {
    if (scaleT) return scaleT; var N = 256, C = 8, H = new Float32Array(N * N), D = new Uint8Array(N * N * 4), x, y, r = rng(5), tone = []; for (x = 0; x < C * C * 4; x++) tone.push(r());
    function h(u, w) { var best = 0, id = 0; for (var row = Math.floor(w) - 1; row <= Math.floor(w) + 1; row++) { var o = (row & 1) * 0.5, col = Math.floor(u - o + 0.5), dx = u - o - col, dy = w - row, d = Math.sqrt(dx * dx * 3.2 + dy * dy * 1.05); if (d < 1) { var z = (1 - d * d) * 0.55 + (dy + 1) * 0.28; if (z > best) { best = z; id = ((row + C * 2) % (C * 2)) * C + ((col + C) % C); } } } return [best, id]; }
    var ids = new Uint16Array(N * N); for (y = 0; y < N; y++) for (x = 0; x < N; x++) { var q = h(x / N * C, y / N * C * 2); H[y * N + x] = q[0]; ids[y * N + x] = q[1]; }
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) { var i = y * N + x, gx = H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N], gy = H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x]; D[i * 4] = Math.max(0, Math.min(255, 127 - gx * 420)); D[i * 4 + 1] = Math.max(0, Math.min(255, 127 - gy * 420)); D[i * 4 + 2] = 96 + tone[ids[i] % tone.length] * 64; D[i * 4 + 3] = 255 * Math.min(1, 0.5 + H[i] * 0.85); }
    scaleT = new T.DataTexture(D, N, N, T.RGBAFormat); scaleT.wrapS = scaleT.wrapT = T.RepeatWrapping; scaleT.magFilter = T.LinearFilter; scaleT.minFilter = T.LinearMipmapLinearFilter; scaleT.generateMipmaps = true; scaleT.anisotropy = 8; scaleT.needsUpdate = true; return scaleT;
  };
  BM.beastKit = { loft: loft, plate: plate, along: along, cone: cone, pal: pal };
})();
