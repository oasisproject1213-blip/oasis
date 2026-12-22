/* =====================================================================================
   THE LAND OF THE GODS · dance: authored, curve-blended motion for the gods of the cinematic.

   LG.Dance.track(keys)         keyframes -> smooth channels (monotone cubic: through every key, no overshoot,
                                still between equal keys, so a held pose holds and a planted foot stays planted)
   LG.Dance.legIK(per, leg, ankle, pole, yaw, pitch)   two-bone leg: the ankle reaches its target, the knee points
                                along the pole, the foot is set flat (or pitched) in the figure's root space
   LG.Dance.aim(per, bone, dir, flex)   points a limb bone along dir (chest space) with its joint bending toward flex
   LG.Dance.tandava(per)        Shiva's Ananda Tandava: returns pose(u) for u in beats (u = 0 at beat 118, t 76.1 s)

   The Tandava is phrased on the drum: settle into aramandi (half-seated, knees turned out), four flat stamps
   alternating feet on the beats, the weight carried over the standing leg before each foot leaves the ground,
   a rise into the Nataraja pose (left leg lifted across, front left arm in gaja hasta, front right in abhaya, the
   damaru and the fire held high behind), a pivot on the standing foot and a strong landing on the down-beat,
   a three-step turn and its return, and the final Nataraja held through the fade. Feet never slide: each
   foot is either planted at a fixed spot or travelling between two spots; the pelvis is carried over the feet
   that bear weight; stamps strike the ground accelerating and the body sinks with the impact.
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, PI = Math.PI, V3 = THREE.Vector3, Q = THREE.Quaternion;
  var Dn = LG.Dance = {};

  function mono(xs, ys) {
    var n = xs.length, d = [], m = new Array(n), i;
    if (n === 1) return function () { return ys[0]; };
    for (i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
    m[0] = 0; m[n - 1] = 0;
    for (i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (i = 0; i < n - 1; i++) {
      if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
      var a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
      if (s > 9) { var t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
    }
    return function (x) {
      if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
      var k = 0; while (x > xs[k + 1]) k++;
      var h = xs[k + 1] - xs[k], t = (x - xs[k]) / h, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * ys[k] + (t3 - 2 * t2 + t) * h * m[k] + (-2 * t3 + 3 * t2) * ys[k + 1] + (t3 - t2) * h * m[k + 1];
    };
  }
  /* keys: [{u, name: number | [numbers], ...}] in increasing u; a channel a key leaves out keeps its last value */
  Dn.track = function (keys) {
    var names = {}, ch = {};
    keys.forEach(function (k) { for (var n in k) if (n !== 'u') names[n] = 1; });
    Object.keys(names).forEach(function (n) {
      var first = null; keys.forEach(function (k) { if (first == null && k[n] != null) first = k[n]; });
      var arr = Array.isArray(first), L = arr ? first.length : 1, xs = [], ys = [], prev = first, c;
      for (c = 0; c < L; c++) ys.push([]);
      keys.forEach(function (k) { var v = k[n] != null ? k[n] : prev; prev = v; xs.push(k.u); for (var c2 = 0; c2 < L; c2++) ys[c2].push(arr ? v[c2] : v); });
      ch[n] = { arr: arr, f: ys.map(function (y) { return mono(xs, y); }) };
    });
    return function (u, out) {
      out = out || {};
      for (var n in ch) { var c = ch[n]; if (c.arr) { var a = out[n] || (out[n] = []); for (var i = 0; i < c.f.length; i++) a[i] = c.f[i](u); } else out[n] = c.f[0](u); }
      return out;
    };
  };

  /* ---------------------------------------------------------------- solvers (all in the figure's root space) */
  var _H = new V3(), _n = new V3(), _p = new V3(), _T = new V3(), _X = new V3(), _Y = new V3(), _Z = new V3(), _A = new V3();
  var _m = new THREE.Matrix4(), _q = new Q(), _q2 = new Q(), _q3 = new Q(), _qr = new Q(), _e = new THREE.Euler(), AX = new V3(1, 0, 0);
  function rootQ(per, o, out) { o.getWorldQuaternion(out); per.root.getWorldQuaternion(_qr); return out.premultiply(_qr.invert()); }
  function basisQ(out) {
    if (_Z.lengthSq() < 1e-8) { _Z.set(0, 0, 1).addScaledVector(_Y, -_Y.z); if (_Z.lengthSq() < 1e-8) _Z.set(1, 0, 0); }
    _Z.normalize(); _X.crossVectors(_Y, _Z).normalize(); _Z.crossVectors(_X, _Y);
    _m.makeBasis(_X, _Y, _Z); return out.setFromRotationMatrix(_m);
  }
  Dn.legIK = function (per, leg, ankle, pole, yaw, pitch) {
    var bs = per.body.scale.x, L1 = Math.abs(leg.shin.position.y) * bs, L2 = Math.abs(leg.foot.position.y) * bs;
    leg.thigh.updateWorldMatrix(true, false);
    leg.thigh.getWorldPosition(_H); per.root.worldToLocal(_H);
    _n.subVectors(ankle, _H); var d = LG.clamp(_n.length(), 0.05, (L1 + L2) * 0.9995); _n.normalize();
    var a = Math.acos(LG.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    var bend = PI - Math.acos(LG.clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
    _p.copy(pole).addScaledVector(_n, -_n.dot(pole)); if (_p.lengthSq() < 1e-8) _p.set(0, 0, 1); _p.normalize();
    _T.copy(_n).multiplyScalar(Math.cos(a)).addScaledVector(_p, Math.sin(a));
    _Y.copy(_T).negate(); _Z.copy(_p).addScaledVector(_T, -_T.dot(_p));
    basisQ(_q);                                                    // thigh in root space
    rootQ(per, leg.thigh.parent, _q2);
    leg.thigh.quaternion.copy(_q2.invert().multiply(_q));
    leg.shin.rotation.set(bend, 0, 0);
    _q3.setFromAxisAngle(AX, bend); _q.multiply(_q3);              // shin in root space
    _q2.setFromEuler(_e.set(pitch || 0, yaw || 0, 0, 'YXZ'));
    leg.foot.quaternion.copy(_q.invert().multiply(_q2));
    return bend;
  };
  Dn.aim = function (per, bone, dir, flex) {
    var qc = rootQ(per, per.chest, _q3);
    _Y.set(-dir[0], -dir[1], -dir[2]).normalize().applyQuaternion(qc);
    _Z.set(flex[0], flex[1], flex[2]).applyQuaternion(qc); _Z.addScaledVector(_Y, -_Y.dot(_Z));
    basisQ(_q);
    bone.parent.updateWorldMatrix(true, false); rootQ(per, bone.parent, _q2);
    bone.quaternion.copy(_q2.invert().multiply(_q));
  };
  /* an arm from a 13-number pose: upper dir (3), elbow flex hint (3), elbow bend, wrist euler (3), fingers, thumb, thumb opposition */
  Dn.arm = function (per, A, v) {
    Dn.aim(per, A.upper, [v[0], v[1], v[2]], [v[3], v[4], v[5]]);
    A.fore.rotation.set(-v[6], 0, 0);
    A.hand.rotation.set(v[7], v[8], v[9]);
    LG.People.curl(A, v[10], v[11], v[12]);
  };

  /* ---------------------------------------------------------------- the Ananda Tandava */
  function rotY(x, z, th) { return [x * Math.cos(th) + z * Math.sin(th), -x * Math.sin(th) + z * Math.cos(th)]; }
  function home(f, th, wide) { var x0 = (f === 'L' ? 1 : -1) * (wide == null ? 0.25 : wide), r = rotY(x0, 0.02, th); return { p: [r[0], 0.06, r[1]], yaw: (f === 'L' ? 0.6 : -0.6) * (wide == null ? 1 : wide / 0.25) + th }; }
  function raised(th) { var r = rotY(-0.05, 0.3, th), pl = rotY(0.85, 0.42, th); return { p: [r[0], 0.5, r[1]], yaw: -0.75 + th, pitch: 0.95, pole: [pl[0], 0.3, pl[1]] }; }

  // arm poses: [upper dir xyz, flex xyz, bend, wrist xyz, fingers, thumb, opposition]
  var ARM = {
    RISE: { aR: [-0.9, -0.3, 0.3, 0, 0.4, 1, 0.3, 0, 0, 0, 1.25, 0.9, 0.7], aL: [0.9, -0.3, 0.3, 0, 0.4, 1, 0.3, 0, 0, 0, 0.12, 0.15, 0.1],
      xR: [-0.75, 0.4, -0.3, 0, 1, 0.4, 0.45, 0, 0, 0, 1.15, 0.9, 0.6], xL: [0.75, 0.4, -0.3, 0, 1, 0.4, 0.45, 0, 0, 0, 0.45, 0.3, 0.3] },
    NATYA: { aR: [-0.95, 0.02, 0.28, 0, 0.2, 1, 0.55, 0, 0, 0, 0.05, 0.15, 0.3], aL: [0.95, 0.02, 0.28, 0, 0.2, 1, 0.55, 0, 0, 0, 0.05, 0.15, 0.3],
      xR: [-0.8, 0.45, -0.35, 0, 1, 0, 1.45, 0, 0, 0, 1.15, 0.9, 0.6], xL: [0.85, 0.3, -0.35, 0, 1, -0.2, 0.9, 0, 0, 0, 0.45, 0.3, 0.3] },
    NATA: { aR: [-0.7, -0.5, 0.5, 0, 1, 0.3, 1.55, -0.15, 0, 0, 0.0, 0.1, 0.0], aL: [-0.45, -0.3, 0.84, 0, -1, 0.2, 0.3, 0.55, 0, 0, 0.25, 0.2, 0.2],
      xR: [-0.85, 0.5, -0.2, 0, 1, 0, 1.55, 0, 0, 0, 1.15, 0.9, 0.6], xL: [0.9, 0.35, -0.25, 0, 1, -0.2, 0.75, 0, 0, 0, 0.45, 0.3, 0.3] },
    TURN: { aR: [-0.5, 0.25, 0.8, 0, 1, 0, 0.9, 0, 0, 0, 0.05, 0.15, 0.3], aL: [0.95, 0.1, -0.2, 0, 0, 1, 0.3, 0, 0, 0, 0.05, 0.15, 0.3],
      xR: [-0.8, 0.45, -0.35, 0, 1, 0, 1.45, 0, 0, 0, 1.15, 0.9, 0.6], xL: [0.85, 0.3, -0.35, 0, 1, -0.2, 0.9, 0, 0, 0, 0.45, 0.3, 0.3] }
  };
  var BODY = {
    RISE: { sp: [-0.04, 0, 0], ch: [-0.08, 0, 0], hd: [0.08, 0, 0], flair: 0.25 },
    NATYA: { sp: [0.05, 0, 0], ch: [-0.03, 0, 0], hd: [0.02, 0, 0], flair: 0.55 },
    NATA: { sp: [0.0, 0.12, -0.07], ch: [-0.04, 0.1, 0.06], hd: [0.06, -0.12, 0.13], flair: 0.95 },
    TURN: { sp: [0.06, 0.3, 0.02], ch: [0.0, 0.2, 0.05], hd: [0.0, 0.25, -0.05], flair: 1.0 }
  };
  function key(u, name, o) { var k = Object.assign({ u: u }, ARM[name], BODY[name]); return Object.assign(k, o || {}); }

  Dn.tandava = function () {
    // the steps: which foot, liftoff, landing, where to, how high (mid: hand-placed keys while in the air)
    var narrowL = home('L', 0, 0.12), narrowR = home('R', 0, 0.12);
    narrowL.yaw = 0.12; narrowR.yaw = -0.12;
    var steps = [
      { f: 'L', u0: -1.0, u1: -0.2, to: home('L', 0), h: 0.08 }, { f: 'R', u0: -0.2, u1: 0.6, to: home('R', 0), h: 0.08 },
      { f: 'R', u0: 1.45, u1: 2, to: home('R', 0), h: 0.17 }, { f: 'L', u0: 2.45, u1: 3, to: home('L', 0), h: 0.17 },
      { f: 'R', u0: 3.45, u1: 4, to: home('R', 0), h: 0.17 }, { f: 'L', u0: 4.45, u1: 5, to: home('L', 0), h: 0.17 },
      { f: 'L', u0: 5.45, u1: 10, to: home('L', -0.35), mid: [[6.4, raised(0)], [7.5, raised(-0.35)], [9.2, raised(-0.35)], [9.6, (function () { var r = raised(-0.35); r.p = [r.p[0] * 0.5 + home('L', -0.35).p[0] * 0.5, 0.3, r.p[2] * 0.5 + home('L', -0.35).p[2] * 0.5]; r.pitch = 0.3; return r; })()]] },
      { f: 'R', u0: 10.45, u1: 11, to: home('R', 0), h: 0.15 }, { f: 'L', u0: 11.45, u1: 12, to: home('L', 0), h: 0.15 },
      { f: 'R', u0: 12.4, u1: 13.3, to: home('R', 0.8), h: 0.2 }, { f: 'L', u0: 13.5, u1: 14, to: home('L', 0.8), h: 0.15 },
      { f: 'R', u0: 14.45, u1: 15, to: home('R', 0.3), h: 0.14 }, { f: 'L', u0: 15.45, u1: 16, to: home('L', 0), h: 0.15 },
      { f: 'R', u0: 16.45, u1: 17, to: home('R', 0), h: 0.15 },
      { f: 'L', u0: 17.4, u1: 99, to: raised(0.12), mid: [[18.3, raised(0.12)]] }
    ];
    var feet = { L: [{ u: -40, p: narrowL.p, yaw: narrowL.yaw }], R: [{ u: -40, p: narrowR.p, yaw: narrowR.yaw }] };
    steps.forEach(function (s) {
      var F = feet[s.f], cur = F[F.length - 1];
      F.push({ u: s.u0, p: cur.p, yaw: cur.yaw, pitch: 0, pole: cur.pole });
      if (s.mid) s.mid.forEach(function (m) { F.push(Object.assign({ u: m[0] }, m[1])); });
      else F.push({ u: s.u0 + (s.u1 - s.u0) * 0.55, p: [(cur.p[0] + s.to.p[0]) / 2, 0.06 + s.h, (cur.p[2] + s.to.p[2]) / 2], yaw: (cur.yaw + s.to.yaw) / 2, pitch: 0.3 });
      if (s.u1 < 90) F.push({ u: s.u1, p: s.to.p, yaw: s.to.yaw, pitch: 0, land: true });
    });
    var body = Dn.track([
      key(-40, 'RISE', { yaw: 0, dip: 0.03 }), key(-1.6, 'RISE', { dip: 0.03 }), key(0.8, 'NATYA', { dip: 0.15 }), key(5.3, 'NATYA', { dip: 0.15, yaw: 0 }),
      key(6.6, 'NATA', { dip: 0.1 }), key(7.5, 'NATA', { yaw: -0.35 }), key(9.0, 'NATA', { dip: 0.1, yaw: -0.35 }), key(10.4, 'NATYA', { dip: 0.16 }), key(11.2, 'NATYA', { yaw: 0 }),
      key(12.3, 'NATYA', { yaw: 0 }), key(13.3, 'TURN', { yaw: 0.8 }), key(14.2, 'TURN', { yaw: 0.8 }), key(15.4, 'NATYA', { yaw: 0.35 }), key(16.6, 'NATYA', { yaw: 0.03 }),
      key(17.2, 'NATYA', { yaw: 0, dip: 0.16 }), key(18.4, 'NATA', { yaw: 0.12, dip: 0.1 }), key(40, 'NATA', { yaw: 0.12, dip: 0.1 })
    ]);
    // weight: a foot about to leave the ground hands the body to the other; pulses rise before liftoff, fall after landing
    function pulse(u, a, b, c, d) { return u < a || u > d ? 0 : u < b ? LG.ease((u - a) / (b - a)) : u <= c ? 1 : 1 - LG.ease((u - c) / (d - c)); }
    function lifts(f, u) { var s = 0; steps.forEach(function (st) { if (st.f === f && st.h !== 0.08) s = Math.max(s, pulse(u, st.u0 - 0.4, st.u0, st.u1, st.u1 + 0.35)); }); return s; }
    function impact(u) { var s = 0; steps.forEach(function (st) { var x = u - st.u1; if (x > 0 && x < 2 && st.u1 < 90) s += (x / 0.12) * Math.exp(1 - x / 0.12) * (st.mid ? 1.5 : 1); }); return s; }
    function footAt(f, u, out) {
      var K = feet[f], a = K[0], b = K[0], i;
      if (u >= K[K.length - 1].u) a = b = K[K.length - 1];
      else if (u > K[0].u) for (i = 0; i < K.length - 1; i++) if (u < K[i + 1].u) { a = K[i]; b = K[i + 1]; break; }
      var p = a === b ? 0 : (u - a.u) / (b.u - a.u), sm = p * p * (3 - 2 * p), ey = b.land ? p * p : sm;
      out.x = a.p[0] + (b.p[0] - a.p[0]) * sm; out.z = a.p[2] + (b.p[2] - a.p[2]) * sm; out.y = a.p[1] + (b.p[1] - a.p[1]) * ey;
      out.yaw = a.yaw + (b.yaw - a.yaw) * sm; out.pitch = (a.pitch || 0) + ((b.pitch || 0) - (a.pitch || 0)) * sm;
      var pa = a.pole || [Math.sin(a.yaw), 0, Math.cos(a.yaw)], pb = b.pole || [Math.sin(b.yaw), 0, Math.cos(b.yaw)];
      out.pole = out.pole || new V3(); out.pole.set(pa[0] + (pb[0] - pa[0]) * sm, pa[1] + (pb[1] - pa[1]) * sm + 0.05, pa[2] + (pb[2] - pa[2]) * sm);
      out.ankle = out.ankle || new V3(); out.ankle.set(out.x, out.y, out.z);
      return out;
    }
    var fL = {}, fR = {}, B = {};
    return {
      steps: steps,
      /* the pose at beat u: {body channels, feet, pelvis (root space), roll, impact} */
      pose: function (u) {
        body(u, B); footAt('L', u, fL); footAt('R', u, fR);
        var lL = lifts('L', u), lR = lifts('R', u), wL = 1 - 0.85 * lL, wR = 1 - 0.85 * lR, w = wL + wR;
        var im = impact(u);
        B.pel = B.pel || [0, 0, 0];
        B.pel[0] = (fL.x * wL + fR.x * wR) / w; B.pel[2] = (fL.z * wL + fR.z * wR) / w - 0.02;
        B.pel[1] = 1.02 - B.dip - 0.03 * im + 0.012 * Math.max(lL, lR) * (1 - Math.max(lL, lR));
        B.roll = 0.07 * (lL - lR); B.impact = im; B.fL = fL; B.fR = fR;
        return B;
      }
    };
  };
})();
