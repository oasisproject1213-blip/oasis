/* =====================================================================================
   BALEMARCH · units: every soldier, giant and vehicle, built from parts in the rest pose
   (arms out along x, facing +z). Each function returns a geometry for BM.Crowd or BM.Actor.

   Free Companies (yours):  warden-carbine 'trooper', sword and shield 'blade', heavy gunner 'heavy'
   The Forgeborn (theirs):  iron rifleman 'husk', twin-blade runner 'reaver', hammer carrier 'brute'
   Giants:                  'colossus' (yours, you can pilot one), 'forgetitan', 'warden' (the Kiln's master)
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, BM = window.BM, T = THREE, V3 = T.Vector3, PI = Math.PI, U = BM.Units = {};
  function v(x, y, z) { return new V3(x, y, z); }
  function J(n) { return BM.Bones.at(n); }
  function between(a, b, t) { return new V3().lerpVectors(a, b, t); }
  // hand frame: a gun modelled along +z with +y up is gripped with the barrel following the forearm
  var GRIP_R = new T.Matrix4().set(0, 0, -1, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1);
  function hold(B, bone, m, f, off) {
    var p = J(bone), M = new T.Matrix4().makeTranslation(p.x + (off ? off[0] : 0), p.y + (off ? off[1] : 0), p.z + (off ? off[2] : 0)).multiply(m), sub = BM.Build(B.q);
    sub.mat({}); f(sub);
    sub.parts.forEach(function (q) { q.m.premultiply(M); q.c = Object.assign({}, q.c, { bone: BM.Bones.index[bone] }); B.parts.push(q); });
  }
  function sides(f) { [['l', 1], ['r', -1]].forEach(function (s) { f(s[0], s[1]); }); }

  var STEEL = { color: 0x9aa0a4, metal: 0.92, rough: 0.42 }, BONE = { color: 0xbab19f, metal: 0.2, rough: 0.5 }, SUIT = { color: 0x2b3036, metal: 0.05, rough: 0.85 }, CLOTH = { color: 0xb8b8b8, metal: 0, rough: 0.92, tint: 1 },
    DARK = { color: 0x33363b, metal: 0.85, rough: 0.45 }, BRASS = { color: 0xb08a4c, metal: 0.95, rough: 0.35 }, TEAL = { color: 0x7df0e2, metal: 0, rough: 0.3, glow: 0.8 }, IRON = { color: 0x5b5654, metal: 0.9, rough: 0.46 }, RUST = { color: 0x7d5240, metal: 0.65, rough: 0.7 }, COAL = { color: 0x35312f, metal: 0.8, rough: 0.5 }, EMBER = { color: 0xff7a2a, metal: 0, rough: 0.5, glow: 0.9 }, LEATHER = { color: 0x5a4232, metal: 0, rough: 0.8 };
  U.PAL = { STEEL: STEEL, BONE: BONE, SUIT: SUIT, CLOTH: CLOTH, DARK: DARK, BRASS: BRASS, TEAL: TEAL, IRON: IRON, RUST: RUST, COAL: COAL, EMBER: EMBER, LEATHER: LEATHER };

  /* ---------------------------------------------------------------- weapons */
  function carbine(B, glow, body) {
    B.mat(body || DARK).box(0.05, 0.09, 0.42, 0, 0.055, 0.12).box(0.042, 0.13, 0.05, 0, -0.02, 0.0, 0.25).box(0.045, 0.11, 0.2, 0, 0.03, -0.19, 0.12);
    B.cyl(0.016, 0.014, 0.36, 0, 0.07, 0.5, PI / 2, 0, 0, 8).mat(STEEL).cyl(0.026, 0.026, 0.09, 0, 0.07, 0.66, PI / 2, 0, 0, 8);
    B.mat(body || DARK).box(0.04, 0.15, 0.07, 0, -0.03, 0.2, -0.25);
    B.fine(function () { B.mat(STEEL).cyl(0.02, 0.02, 0.15, 0, 0.125, 0.1, PI / 2, 0, 0, 10).box(0.02, 0.03, 0.04, 0, 0.105, 0.1).mat(glow).box(0.055, 0.02, 0.16, 0, 0.06, 0.14).cyl(0.015, 0.015, 0.01, 0, 0.125, 0.18, PI / 2, 0, 0, 10); });
  }
  function sword(B, glow, len) {
    len = len || 0.95;
    B.mat(LEATHER).cyl(0.017, 0.017, 0.2, 0, -0.02, 0, 0, 0, 0, 8).mat(BRASS).box(0.2, 0.03, 0.045, 0, 0.09, 0).ball(0.03, 0, -0.14, 0);
    B.mat(STEEL).box(0.062, len, 0.016, 0, 0.1 + len / 2, 0, 0, 0, 0, 0.007).geo(new T.ConeBufferGeometry(0.036, 0.14, 4), 0, 0.17 + len, 0, 0, PI / 4, 0, 1, 1, 0.3);
    B.mat(glow).box(0.014, len * 0.86, 0.02, 0, 0.1 + len * 0.47, 0, 0, 0, 0, 0.003);
  }
  // a blade modelled along +y is gripped like a hammer: it follows the thumb side of the fist (+z in the rest pose)
  var GRIP_SWORD = new T.Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);

  /* ---------------------------------------------------------------- the human-sized base */
  function body(B, o) {
    var w = o.bulk || 1, S = o.suit || SUIT, P = o.plate || BONE;
    // under-suit
    B.bone('pelvis').mat(S).ball(0.15 * w, 0, 0.93, -0.01, 1, 0.82, 0.78);
    B.bone('spine_01').limb(v(0, 0.96, -0.02), v(0, 1.18, -0.02), 0.128 * w, 0.138 * w, 0.8);
    B.bone('spine_03').limb(v(0, 1.14, -0.02), v(0, 1.4, -0.03), 0.142 * w, 0.168 * w, 0.74).ball(0.165 * w, 0, 1.38, -0.035, 1, 0.62, 0.72);
    B.bone('neck_01').limb(v(0, 1.42, -0.04), v(0, 1.58, 0), 0.062, 0.054);
    sides(function (s, k) {
      var ua = J('upperarm_' + s), la = J('lowerarm_' + s), h = J('hand_' + s), th = J('thigh_' + s), ca = J('calf_' + s), fo = J('foot_' + s), ba = J('ball_' + s);
      B.bone('upperarm_' + s).mat(S).ball(0.068 * w, ua.x, ua.y, ua.z).limb(ua, la, 0.058 * w, 0.046 * w).ball(0.047 * w, la.x, la.y, la.z);
      B.bone('lowerarm_' + s).limb(la, h, 0.046 * w, 0.034 * w);
      // hand: palm, curled fingers and thumb around a grip
      B.bone('hand_' + s).mat(o.glove || LEATHER).box(0.085, 0.034, 0.08, h.x + k * 0.05, h.y, h.z + 0.005);
      B.box(0.05, 0.06, 0.078, h.x + k * 0.1, h.y - 0.024, h.z + 0.005, 0, 0, 0, 0.016).box(0.045, 0.03, 0.028, h.x + k * 0.045, h.y - 0.018, h.z + 0.055, 0, k * 0.5, 0);
      B.bone('thigh_' + s).mat(S).ball(0.088 * w, th.x, th.y - 0.01, th.z, 1, 1, 0.95).limb(th, ca, 0.09 * w, 0.06 * w).ball(0.06 * w, ca.x, ca.y, ca.z);
      B.bone('calf_' + s).limb(ca, v(fo.x, fo.y, fo.z), 0.06 * w, 0.042 * w).ball(0.056 * w, ca.x, ca.y - 0.12, ca.z - 0.03, 0.9, 1.7, 0.85);
      B.bone('foot_' + s).mat(o.boot || LEATHER).box(0.092, 0.1, 0.2, fo.x, 0.062, 0.02, 0, 0, 0, 0.03).cyl(0.056, 0.05, 0.1, fo.x, 0.14, -0.03, 0, 0, 0, 10);
      B.bone('ball_' + s).box(0.096, 0.07, 0.11, ba.x, 0.042, ba.z + 0.03, 0, 0, 0, 0.028);
    });
  }
  function skirtCape(B, mat, top, bot, width) {         // cloth strips that follow hips and legs
    B.mat(mat).bone('spine_03').box(width, 0.34, 0.02, 0, top - 0.17, -0.19, 0.12, 0, 0, 0.006);
    B.bone('spine_01').box(width * 1.06, 0.3, 0.02, 0, top - 0.46, -0.235, 0.1, 0, 0, 0.006);
    B.bone('pelvis').box(width * 1.12, 0.32, 0.02, 0, top - 0.74, -0.265, 0.08, 0, 0, 0.006);
    if (bot < 0.5) sides(function (s, k) { B.bone('thigh_' + s).box(width * 0.56, 0.3, 0.02, k * width * 0.29, top - 1.02, -0.285, 0.06, 0, 0, 0.006); });
  }

  U.trooper = function (q) {
    var B = BM.Build(q); body(B, {});
    B.bone('spine_03').mat(BONE).box(0.3, 0.24, 0.1, 0, 1.33, 0.085, -0.1).box(0.16, 0.1, 0.06, 0, 1.17, 0.105, 0.05).mat(CLOTH).box(0.12, 0.3, 0.02, 0.09, 1.3, 0.14, -0.1, 0, 0, 0.004);
    B.mat(BONE).box(0.28, 0.3, 0.07, 0, 1.33, -0.15).mat(DARK).box(0.22, 0.26, 0.11, 0, 1.3, -0.22).fine(function () { B.mat(TEAL).box(0.03, 0.14, 0.01, 0.06, 1.3, -0.279).mat(STEEL).cyl(0.03, 0.03, 0.24, -0.075, 1.3, -0.275, 0, 0, 0, 10).cyl(0.007, 0.004, 0.5, 0.09, 1.62, -0.24, 0, 0, 0, 6); });
    B.bone('pelvis').mat(LEATHER).cyl(0.155, 0.15, 0.06, 0, 1.0, -0.01, 0, 0, 0, 14).fine(function () { [-0.1, -0.03, 0.05, 0.12].forEach(function (x) { B.box(0.055, 0.075, 0.04, x, 0.965, 0.125); }); });
    B.mat(CLOTH).box(0.16, 0.34, 0.018, 0, 0.8, 0.125, -0.05, 0, 0, 0.004).box(0.24, 0.36, 0.018, 0, 0.8, -0.14, 0.08, 0, 0, 0.004);
    // helmet: rounded shell, brow, visor slit, cheek guards
    B.bone('head').mat(BONE).ball(0.118, 0, 1.655, -0.005, 0.95, 1.12, 1.08).mat(STEEL).box(0.2, 0.03, 0.16, 0, 1.69, 0.055, 0.12).mat(COAL).box(0.17, 0.055, 0.05, 0, 1.655, 0.1).mat(TEAL).box(0.15, 0.02, 0.012, 0, 1.655, 0.127, 0, 0, 0, 0.004);
    B.mat(DARK).box(0.12, 0.07, 0.07, 0, 1.585, 0.085, 0.2).fine(function () { sides(function (s, k) { B.mat(STEEL).box(0.022, 0.1, 0.09, k * 0.112, 1.62, 0.03).cyl(0.03, 0.03, 0.03, k * 0.118, 1.66, -0.02, 0, 0, PI / 2, 10); }); B.mat(CLOTH).box(0.022, 0.06, 0.22, 0, 1.79, -0.02); });
    sides(function (s, k) {
      var ua = J('upperarm_' + s), la = J('lowerarm_' + s), h = J('hand_' + s), ca = J('calf_' + s);
      B.bone('upperarm_' + s).mat(BONE).dome(0.115, ua.x + k * 0.02, ua.y, ua.z, 0, 0, -k * 0.35, 1.05, 0.85, 1).mat(CLOTH).box(0.09, 0.012, 0.1, ua.x + k * 0.13, ua.y + 0.062, ua.z);
      B.bone('lowerarm_' + s).mat(BONE).limb(between(la, h, 0.22), between(la, h, 0.85), 0.056, 0.046, 1, 8);
      B.bone('thigh_' + s).mat(BONE).box(0.115, 0.22, 0.05, k * 0.1, 0.75, 0.075, -0.04);
      B.bone('calf_' + s).mat(BONE).box(0.1, 0.27, 0.055, ca.x, 0.33, 0.052, -0.12).box(0.1, 0.09, 0.05, ca.x, 0.52, 0.075);
    });
    hold(B, 'hand_r', GRIP_R, function (b) { carbine(b, TEAL); }, [-0.085, -0.02, 0.0]);
    return B.build();
  };

  U.blade = function (q) {
    var B = BM.Build(q); body(B, { suit: { color: 0x3d4044, metal: 0.85, rough: 0.5 }, glove: STEEL, boot: STEEL });
    B.bone('spine_03').mat(STEEL).ball(0.19, 0, 1.31, 0.005, 1, 0.95, 0.72).box(0.05, 0.22, 0.05, 0, 1.3, 0.135, -0.1).mat(CLOTH).box(0.2, 0.18, 0.014, 0, 1.24, 0.152, 0.02, 0, 0, 0.004).mat(BRASS).torus(0.105, 0.018, 0, 1.45, -0.03, PI / 2, 0, 0);
    B.bone('pelvis').mat(LEATHER).cyl(0.16, 0.155, 0.055, 0, 1.0, -0.01, 0, 0, 0, 14).mat(CLOTH).box(0.2, 0.42, 0.018, 0, 0.77, 0.135, -0.05, 0, 0, 0.004);
    sides(function (s, k) { B.mat(STEEL).box(0.13, 0.17, 0.03, k * 0.125, 0.89, 0.085, -0.15, k * 0.6).box(0.13, 0.17, 0.03, k * 0.12, 0.89, -0.1, 0.15, -k * 0.6); });
    skirtCape(B, CLOTH, 1.46, 0.6, 0.36);
    // great helm with a crest
    B.bone('head').mat(STEEL).cyl(0.105, 0.112, 0.17, 0, 1.63, 0.005, 0, 0, 0, 14).dome(0.113, 0, 1.71, 0.005, 0, 0, 0, 1, 0.75, 1).box(0.026, 0.2, 0.03, 0, 1.64, 0.115).mat(COAL).box(0.17, 0.02, 0.03, 0, 1.675, 0.1, 0, 0, 0, 0.003).mat(TEAL).box(0.13, 0.009, 0.034, 0, 1.675, 0.1, 0, 0, 0, 0.002);
    B.mat(CLOTH).box(0.028, 0.13, 0.27, 0, 1.83, -0.03).fine(function () { B.mat(BRASS).box(0.2, 0.014, 0.05, 0, 1.7, 0.098); });
    sides(function (s, k) {
      var ua = J('upperarm_' + s), la = J('lowerarm_' + s), h = J('hand_' + s), ca = J('calf_' + s);
      B.bone('upperarm_' + s).mat(STEEL).dome(0.128, ua.x + k * 0.015, ua.y, ua.z, 0, 0, -k * 0.4, 1.05, 0.9, 1.05).dome(0.108, ua.x + k * 0.07, ua.y - 0.02, ua.z, 0, 0, -k * 0.7).mat(BRASS).torus(0.12, 0.009, ua.x + k * 0.02, ua.y + 0.005, ua.z, PI / 2, 0, 0).mat(STEEL).ball(0.062, la.x, la.y, la.z);
      B.bone('lowerarm_' + s).mat(STEEL).limb(between(la, h, 0.15), between(la, h, 0.9), 0.06, 0.05);
      B.bone('thigh_' + s).mat(STEEL).limb(v(k * 0.095, 0.86, 0.01), v(ca.x, 0.6, 0.02), 0.102, 0.078);
      B.bone('calf_' + s).mat(STEEL).ball(0.072, ca.x, ca.y, 0.035).limb(v(ca.x, 0.46, 0.01), v(ca.x, 0.16, -0.03), 0.074, 0.056);
    });
    hold(B, 'hand_r', GRIP_SWORD, function (b) { sword(b, TEAL, 0.92); }, [-0.09, -0.025, 0]);
    var la = J('lowerarm_l');
    B.bone('lowerarm_l').mat(STEEL).push(la.x + 0.17, la.y + 0.075, la.z, 0, 0, 0).box(0.42, 0.035, 0.66, 0, 0, 0, 0, 0, 0, 0.02).mat(CLOTH).box(0.32, 0.04, 0.54, 0, 0.004, 0, 0, 0, 0, 0.01).mat(BRASS).dome(0.075, 0, 0.018, 0).box(0.03, 0.05, 0.6, 0, 0.004, 0).box(0.4, 0.05, 0.03, 0, 0.004, 0).pop();
    return B.build();
  };

  U.heavy = function (q) {
    var B = BM.Build(q); body(B, { bulk: 1.22, glove: DARK, boot: DARK });
    B.bone('spine_03').mat(BONE).box(0.46, 0.34, 0.3, 0, 1.3, 0.02, -0.04, 0, 0, 0.06).mat(CLOTH).box(0.2, 0.2, 0.02, -0.08, 1.32, 0.175, -0.04, 0, 0, 0.004).mat(DARK).box(0.42, 0.42, 0.2, 0, 1.33, -0.25, 0, 0, 0, 0.05).mat(STEEL).cyl(0.075, 0.075, 0.34, 0.12, 1.33, -0.37, 0, 0, 0, 12).cyl(0.075, 0.075, 0.34, -0.12, 1.33, -0.37, 0, 0, 0, 12).mat(TEAL).box(0.1, 0.02, 0.02, 0.12, 1.2, 0.175);
    B.bone('spine_01').mat(DARK).cyl(0.18, 0.2, 0.16, 0, 1.08, 0, 0, 0, 0, 12);
    B.bone('pelvis').mat(BONE).box(0.36, 0.14, 0.27, 0, 0.95, 0, 0, 0, 0, 0.04).mat(CLOTH).box(0.2, 0.3, 0.02, 0, 0.77, 0.14, -0.05, 0, 0, 0.004);
    B.bone('head').mat(BONE).ball(0.13, 0, 1.63, 0, 1, 1, 1.05).mat(DARK).box(0.2, 0.1, 0.1, 0, 1.6, 0.08).mat(TEAL).cyl(0.026, 0.026, 0.02, 0.045, 1.64, 0.135, PI / 2, 0, 0, 10).cyl(0.026, 0.026, 0.02, -0.045, 1.64, 0.135, PI / 2, 0, 0, 10);
    sides(function (s, k) {
      var ua = J('upperarm_' + s), la = J('lowerarm_' + s), h = J('hand_' + s), ca = J('calf_' + s);
      B.bone('upperarm_' + s).mat(BONE).box(0.25, 0.17, 0.27, ua.x + k * 0.06, ua.y + 0.055, ua.z, 0, 0, -k * 0.2, 0.05).mat(CLOTH).box(0.15, 0.02, 0.2, ua.x + k * 0.08, ua.y + 0.145, ua.z, 0, 0, -k * 0.2, 0.005);
      B.bone('lowerarm_' + s).mat(BONE).limb(between(la, h, 0.05), between(la, h, 0.92), 0.085, 0.07);
      B.bone('thigh_' + s).mat(BONE).box(0.19, 0.27, 0.2, k * 0.115, 0.74, 0.02, 0, 0, 0, 0.05);
      B.bone('calf_' + s).mat(BONE).box(0.17, 0.33, 0.18, ca.x, 0.32, 0, 0, 0, 0, 0.045).box(0.13, 0.1, 0.06, ca.x, 0.53, 0.09);
      B.bone('foot_' + s).mat(DARK).box(0.17, 0.12, 0.3, ca.x, 0.07, 0.04, 0, 0, 0, 0.04);
    });
    hold(B, 'hand_r', GRIP_R, function (b) {            // rotary cannon
      b.mat(DARK).box(0.13, 0.16, 0.34, 0, 0.05, 0.06, 0, 0, 0, 0.03).mat(STEEL).cyl(0.075, 0.075, 0.06, 0, 0.07, 0.3, PI / 2, 0, 0, 12).cyl(0.07, 0.07, 0.04, 0, 0.07, 0.74, PI / 2, 0, 0, 12);
      for (var i = 0; i < 6; i++) b.cyl(0.016, 0.016, 0.54, Math.cos(i * PI / 3) * 0.045, 0.07 + Math.sin(i * PI / 3) * 0.045, 0.55, PI / 2, 0, 0, 7);
      b.mat(BRASS).cyl(0.08, 0.08, 0.13, 0.12, 0, 0.06, 0, 0, PI / 2, 12);
    }, [-0.09, -0.03, 0]);
    return B.build();
  };

  /* ---- the Forgeborn: iron frames around a furnace */
  function ironMan(B, w, plate) {
    B.bone('pelvis').mat(IRON).box(0.26 * w, 0.12, 0.2, 0, 0.95, -0.02).box(0.1, 0.2, 0.12, 0, 0.87, 0, 0.1);
    B.bone('spine_01').mat(COAL).cyl(0.055 * w, 0.065 * w, 0.24, 0, 1.08, -0.04, 0, 0, 0, 8).fine(function () { [1.0, 1.06, 1.12].forEach(function (y) { B.mat(RUST).torus(0.062 * w, 0.014, 0, y, -0.04, PI / 2, 0, 0); }); });
    B.bone('spine_03').mat(EMBER).ball(0.105 * w, 0, 1.3, 0.0, 1, 1.05, 0.85).mat(IRON).box(0.36 * w, 0.1, 0.26, 0, 1.44, -0.03, 0, 0, 0, 0.03).box(0.27 * w, 0.32, 0.08, 0, 1.31, -0.14);
    for (var i = 0; i < (B.q > 1 ? 2 : 4); i++) { B.mat(i % 2 ? IRON : RUST).torus(0.142 * w, 0.018, 0, 1.2 + i * 0.065 * (B.q > 1 ? 2 : 1), -0.02, PI / 2 + 0.12, 0, 0); }
    B.bone('spine_03').mat(COAL).cyl(0.035, 0.03, 0.26, 0.09 * w, 1.55, -0.17, -0.25, 0, 0, 8).cyl(0.035, 0.03, 0.2, -0.09 * w, 1.52, -0.17, -0.25, 0, 0, 8).fine(function () { B.mat(EMBER).cyl(0.024, 0.024, 0.012, 0.09 * w, 1.675, -0.202, -0.25, 0, 0, 8).cyl(0.024, 0.024, 0.012, -0.09 * w, 1.617, -0.194, -0.25, 0, 0, 8); });
    B.bone('neck_01').mat(COAL).limb(v(0, 1.44, -0.04), v(0, 1.58, 0), 0.04, 0.036);
    sides(function (s, k) {
      var ua = J('upperarm_' + s), la = J('lowerarm_' + s), h = J('hand_' + s), th = J('thigh_' + s), ca = J('calf_' + s), fo = J('foot_' + s);
      B.bone('upperarm_' + s).mat(COAL).ball(0.06 * w, ua.x, ua.y, ua.z).limb(ua, la, 0.036 * w, 0.034 * w, 1, 8).ball(0.05 * w, la.x, la.y, la.z).mat(plate).dome(0.115 * w, ua.x + k * 0.03, ua.y + 0.01, ua.z, 0, 0, -k * 0.5, 1.1, 0.8, 1);
      B.bone('lowerarm_' + s).mat(COAL).limb(la, h, 0.036 * w, 0.03 * w, 1, 8).mat(plate).limb(between(la, h, 0.12), between(la, h, 0.8), 0.058 * w, 0.044 * w, 1, 7).fine(function () { B.mat(EMBER).box(0.1, 0.01, 0.012, between(la, h, 0.45).x, la.y + 0.053 * w, la.z); });
      B.bone('hand_' + s).mat(COAL).box(0.08, 0.04, 0.075, h.x + k * 0.05, h.y, h.z).box(0.05, 0.065, 0.075, h.x + k * 0.1, h.y - 0.025, h.z, 0, 0, 0, 0.014);
      B.bone('thigh_' + s).mat(COAL).ball(0.07 * w, th.x, th.y, th.z).limb(th, ca, 0.045 * w, 0.038 * w, 1, 8).ball(0.056 * w, ca.x, ca.y, ca.z).mat(plate).box(0.11 * w, 0.26, 0.05, th.x + k * 0.012, 0.75, 0.05, -0.04);
      B.bone('calf_' + s).mat(COAL).limb(ca, fo, 0.04 * w, 0.032 * w, 1, 8).mat(plate).box(0.095 * w, 0.32, 0.06, ca.x, 0.33, 0.035, -0.12).fine(function () { B.mat(STEEL).limb(v(ca.x, 0.48, -0.045), v(ca.x, 0.14, -0.085), 0.014, 0.014); });
      B.bone('foot_' + s).mat(plate).box(0.11 * w, 0.08, 0.21, fo.x, 0.05, 0.01, 0, 0, 0, 0.02);
      B.bone('ball_' + s).box(0.1 * w, 0.06, 0.1, fo.x, 0.035, 0.14, 0.1);
    });
  }
  U.husk = function (q) {
    var B = BM.Build(q); ironMan(B, 1, IRON);
    B.bone('head').mat(IRON).box(0.17, 0.2, 0.2, 0, 1.65, 0.0, 0, 0, 0, 0.045).box(0.19, 0.045, 0.23, 0, 1.73, 0.01, 0.14).mat(EMBER).box(0.13, 0.02, 0.02, 0, 1.675, 0.1, 0, 0, 0, 0.003).mat(COAL).box(0.1, 0.08, 0.06, 0, 1.585, 0.08).fine(function () { [-0.03, 0, 0.03].forEach(function (x) { B.mat(EMBER).box(0.01, 0.045, 0.01, x, 1.585, 0.112, 0, 0, 0, 0.002); }); B.mat(RUST).box(0.03, 0.1, 0.14, 0, 1.79, -0.03); });
    hold(B, 'hand_r', GRIP_R, function (b) { carbine(b, EMBER, IRON); b.mat(RUST).box(0.02, 0.17, 0.1, 0, 0.0, 0.62, -0.4); }, [-0.085, -0.02, 0]);
    return B.build();
  };
  U.reaver = function (q) {
    var B = BM.Build(q); ironMan(B, 0.94, RUST);
    B.bone('head').mat(COAL).box(0.14, 0.17, 0.21, 0, 1.65, 0.01, 0.1, 0, 0, 0.04).mat(EMBER).box(0.03, 0.015, 0.02, 0.035, 1.67, 0.108, 0, 0, 0.4, 0.002).box(0.03, 0.015, 0.02, -0.035, 1.67, 0.108, 0, 0, -0.4, 0.002);
    sides(function (s, k) {
      B.bone('head').mat(IRON).geo(new T.ConeBufferGeometry(0.03, 0.3, 6), k * 0.08, 1.78, -0.06, -0.7, 0, -k * 0.35);
      hold(B, 'hand_' + s, GRIP_SWORD, function (b) {
        b.mat(COAL).cyl(0.018, 0.018, 0.2, 0, 0, 0, 0, 0, 0, 7).mat(IRON).box(0.1, 0.62, 0.018, 0.02, 0.42, 0, 0, 0, -0.05, 0.007).geo(new T.ConeBufferGeometry(0.06, 0.26, 4), 0.045, 0.85, 0, 0, PI / 4, -0.2, 1, 1, 0.22).mat(EMBER).box(0.014, 0.6, 0.022, -0.03, 0.42, 0, 0, 0, -0.05, 0.002);
      }, [k * 0.09, -0.025, 0]);
    });
    return B.build();
  };
  U.brute = function (q) {
    var B = BM.Build(q); ironMan(B, 1.5, IRON);
    B.bone('spine_03').mat(IRON).box(0.52, 0.3, 0.14, 0, 1.4, 0.13, -0.25, 0, 0, 0.04).box(0.56, 0.34, 0.2, 0, 1.4, -0.17, 0, 0, 0, 0.05).mat(EMBER).box(0.2, 0.02, 0.02, 0, 1.33, 0.2).box(0.16, 0.02, 0.02, 0, 1.28, 0.2);
    B.bone('head').mat(IRON).box(0.2, 0.17, 0.2, 0, 1.6, 0.05, 0.15, 0, 0, 0.05).mat(EMBER).box(0.12, 0.022, 0.02, 0, 1.61, 0.15);
    sides(function (s, k) { var ua = J('upperarm_' + s); B.bone('upperarm_' + s).mat(RUST).box(0.27, 0.2, 0.3, ua.x + k * 0.07, ua.y + 0.07, ua.z, 0, 0, -k * 0.25, 0.05).mat(IRON).geo(new T.ConeBufferGeometry(0.05, 0.2, 6), ua.x + k * 0.1, ua.y + 0.24, ua.z, 0, 0, -k * 0.25); });
    hold(B, 'hand_r', GRIP_SWORD, function (b) { b.mat(COAL).cyl(0.026, 0.026, 1.25, 0, 0.36, 0, 0, 0, 0, 8).mat(IRON).box(0.46, 0.26, 0.26, 0, 1.03, 0, 0, 0, 0, 0.04).mat(RUST).box(0.06, 0.3, 0.3, 0.14, 1.03, 0).box(0.06, 0.3, 0.3, -0.14, 1.03, 0).mat(EMBER).box(0.1, 0.04, 0.27, 0, 1.03, 0); }, [-0.09, -0.025, 0]);
    return B.build();
  };

  /* ---------------------------------------------------------------- the player */
  U.hero = function (q) {
    var B = BM.Build(0); body(B, { suit: { color: 0x23282d, metal: 0.1, rough: 0.75 }, glove: DARK, boot: DARK });
    var PL = { color: 0xe0dacb, metal: 0.25, rough: 0.38 };
    B.bone('spine_03').mat(PL).box(0.17, 0.2, 0.1, 0.085, 1.36, 0.09, -0.12, 0.2, 0, 0.03).box(0.17, 0.2, 0.1, -0.085, 1.36, 0.09, -0.12, -0.2, 0, 0.03).mat(BRASS).box(0.02, 0.22, 0.02, 0, 1.34, 0.15, -0.12).mat(TEAL).cyl(0.026, 0.026, 0.02, 0, 1.4, 0.15, PI / 2 - 0.12, 0, 0, 16);
    B.mat(DARK).box(0.24, 0.08, 0.08, 0, 1.2, 0.09).box(0.2, 0.06, 0.07, 0, 1.12, 0.095).mat(PL).box(0.3, 0.26, 0.07, 0, 1.36, -0.15, 0, 0, 0, 0.03);
    // jump-jet pack
    B.mat(DARK).box(0.16, 0.26, 0.1, 0, 1.31, -0.22, 0, 0, 0, 0.03);
    sides(function (s, k) { B.mat(STEEL).cyl(0.05, 0.062, 0.26, k * 0.12, 1.29, -0.235, 0.08, 0, 0, 14).mat(BRASS).torus(0.06, 0.008, k * 0.12, 1.4, -0.226, PI / 2, 0, 0).mat(TEAL).cyl(0.036, 0.036, 0.02, k * 0.12, 1.158, -0.245, 0.08, 0, 0, 14); });
    B.bone('pelvis').mat(LEATHER).cyl(0.158, 0.152, 0.055, 0, 1.0, -0.01, 0, 0, 0, 18).mat(BRASS).box(0.07, 0.05, 0.03, 0, 1.0, 0.13).mat(LEATHER).box(0.06, 0.08, 0.04, 0.13, 0.96, 0.08, 0, 0.8).box(0.06, 0.08, 0.04, -0.13, 0.96, 0.08, 0, -0.8);
    // teal half-cloak over the left shoulder
    B.mat(CLOTH).bone('spine_03').box(0.3, 0.05, 0.28, 0.06, 1.475, -0.05, 0.1, 0, -0.12, 0.02).torus(0.12, 0.034, 0, 1.462, -0.035, PI / 2 + 0.15, 0, 0); skirtCape(B, CLOTH, 1.47, 0.6, 0.3);
    B.bone('head').mat(PL).ball(0.116, 0, 1.66, -0.008, 0.93, 1.12, 1.08).box(0.024, 0.05, 0.22, 0, 1.775, -0.02, -0.05).mat(DARK).ball(0.1, 0, 1.64, 0.034, 0.9, 0.95, 0.95).mat({ color: 0x0c1c20, metal: 0.9, rough: 0.12 }).ball(0.092, 0, 1.658, 0.048, 0.92, 0.62, 0.86).mat(TEAL).box(0.12, 0.007, 0.01, 0, 1.692, 0.12, 0, 0, 0, 0.002);
    sides(function (s, k) {
      var ua = J('upperarm_' + s), la = J('lowerarm_' + s), h = J('hand_' + s), ca = J('calf_' + s), th = J('thigh_' + s);
      B.bone('head').mat(DARK).cyl(0.034, 0.034, 0.03, k * 0.106, 1.655, -0.01, 0, 0, PI / 2, 14);
      B.bone('upperarm_' + s).mat(PL).dome(0.115, ua.x + k * 0.015, ua.y, ua.z, 0, 0, -k * 0.35, 1.05, 0.9, 1).dome(0.098, ua.x + k * 0.065, ua.y - 0.012, ua.z, 0, 0, -k * 0.6).mat(BRASS).torus(0.108, 0.006, ua.x + k * 0.017, ua.y + 0.01, ua.z, PI / 2, 0, 0);
      B.bone('lowerarm_' + s).mat(PL).limb(between(la, h, 0.18), between(la, h, 0.88), 0.057, 0.046).mat(TEAL).box(0.09, 0.008, 0.02, between(la, h, 0.55).x, la.y + 0.052, la.z);
      B.bone('thigh_' + s).mat(PL).box(0.12, 0.24, 0.05, th.x + k * 0.01, 0.75, 0.078, -0.04, 0, 0, 0.02).mat(DARK).box(0.04, 0.16, 0.1, th.x + k * 0.085, 0.76, 0.01);
      B.bone('calf_' + s).mat(PL).box(0.105, 0.27, 0.06, ca.x, 0.33, 0.05, -0.12, 0, 0, 0.022).box(0.105, 0.1, 0.055, ca.x, 0.53, 0.076, 0, 0, 0, 0.022).mat(BRASS).box(0.06, 0.01, 0.01, ca.x, 0.455, 0.075);
      B.bone('foot_' + s).mat(PL).box(0.1, 0.05, 0.12, ca.x, 0.115, 0.06, 0.3);
    });
    return B.build();
  };
  U.gunGeo = function (kind) {                          // the hero's weapons are separate meshes in the hand frame
    var B = BM.Build(0); B.bone(0);
    if (kind === 'blade') sword(B, TEAL, 1.05);
    else if (kind === 'breaker') { B.mat(DARK).box(0.1, 0.13, 0.4, 0, 0.05, 0.05, 0, 0, 0, 0.025).box(0.045, 0.14, 0.055, 0, -0.05, 0, 0.25).mat(STEEL).cyl(0.062, 0.062, 0.5, 0, 0.08, 0.38, PI / 2, 0, 0, 18).mat(BRASS).torus(0.066, 0.01, 0, 0.08, 0.62, 0, 0, 0).torus(0.066, 0.01, 0, 0.08, 0.3, 0, 0, 0).mat(TEAL).cyl(0.045, 0.045, 0.01, 0, 0.08, 0.632, PI / 2, 0, 0, 16).box(0.105, 0.02, 0.2, 0, 0.07, 0.04).mat(DARK).cyl(0.075, 0.075, 0.12, 0, -0.03, 0.2, 0, 0, PI / 2, 12); }
    else { carbine(B, TEAL, { color: 0xd8d2c4, metal: 0.3, rough: 0.4 }); B.mat(DARK).box(0.058, 0.05, 0.2, 0, 0.1, 0.02).box(0.048, 0.06, 0.18, 0, 0.055, 0.36).mat(BRASS).cyl(0.03, 0.03, 0.03, 0, 0.07, 0.6, PI / 2, 0, 0, 12); }
    return B.build();
  };
  U.GRIP = GRIP_R; U.GRIP_SWORD = GRIP_SWORD;

  /* ---------------------------------------------------------------- giants. Same skeleton, 15 to 25 times taller, so every
     centimetre here is 15 to 25 cm of plating: layered armour, pistons, vents, ladders and lights set the scale. */
  function studs(B, a, b, r, n, seed, mats, sz) {       // plating and machinery scattered around a limb
    var R = K.rng(seed), d = new V3().subVectors(b, a), L = d.length(), ax = d.clone().normalize(), px = new V3(0, 0, 1).cross(ax); if (px.lengthSq() < 0.01) px.set(1, 0, 0); px.normalize(); var pz = new V3().crossVectors(ax, px);
    var e = new T.Euler(), M = new T.Matrix4(), Q = new T.Quaternion();
    for (var i = 0; i < n; i++) {
      var t = 0.08 + R() * 0.84, an = R() * 6.283, c = Math.cos(an), s = Math.sin(an), out = px.clone().multiplyScalar(c).addScaledVector(pz, s), p = new V3().lerpVectors(a, b, t).addScaledVector(out, r * (0.97 + R() * 0.1));
      M.makeBasis(new V3().crossVectors(ax, out), ax, out); Q.setFromRotationMatrix(M); e.setFromQuaternion(Q, 'YXZ');
      var h = (0.4 + R()) * sz, w = (0.35 + R() * 0.8) * sz; B.mat(mats[Math.floor(R() * mats.length)]).box(w, h, sz * (0.25 + R() * 0.3), p.x, p.y, p.z, e.x, e.y, e.z);
    }
  }
  function giantFrame(B, o) {
    var w = o.w, A = o.armour, D = o.dark, ACC = o.accent, G = o.glow, R = K.rng(o.seed);
    // hips
    B.bone('pelvis').mat(D).cyl(0.13 * w, 0.15 * w, 0.14, 0, 0.94, -0.01, 0, 0, 0, 18).mat(A).box(0.26 * w, 0.13, 0.24, 0, 0.93, 0, 0, 0, 0, 0.03).box(0.13, 0.2, 0.07, 0, 0.84, 0.12, -0.12, 0, 0, 0.02).mat(ACC).box(0.07, 0.07, 0.03, 0, 0.88, 0.165, -0.12);
    // waist: stacked rings and pistons
    B.bone('spine_01'); [1.02, 1.07, 1.12].forEach(function (y, i) { B.mat(i % 2 ? ACC : D).cyl((0.115 - i * 0.003) * w, (0.115 - i * 0.003) * w, 0.042, 0, y, -0.01, 0, 0, 0, 20); });
    B.mat(STEEL); [[0.1, 0.07], [-0.1, 0.07], [0.1, -0.09], [-0.1, -0.09]].forEach(function (p) { B.limb(v(p[0] * w, 0.99, p[1]), v(p[0] * w * 1.15, 1.2, p[1] * 1.1), 0.014, 0.014, 1, 8).limb(v(p[0] * w, 0.99, p[1]), v(p[0] * w * 1.08, 1.1, p[1] * 1.05), 0.021, 0.021, 1, 8); });
    // legs
    sides(function (s, k) {
      var th = J('thigh_' + s), ca = J('calf_' + s), fo = J('foot_' + s), ba = J('ball_' + s), x = ca.x;
      B.bone('thigh_' + s).mat(D).ball(0.085 * w, th.x + k * 0.01, th.y, th.z).cyl(0.06 * w, 0.06 * w, 0.05, th.x + k * 0.07 * w, th.y, th.z, 0, 0, PI / 2, 18).limb(th, ca, 0.062 * w, 0.05 * w, 1, 14);
      B.mat(A).box(0.12 * w, 0.27, 0.075, x + k * 0.012, 0.735, 0.062 * w, -0.05, 0, 0, 0.02).box(0.045, 0.25, 0.13, x + k * 0.066 * w, 0.74, 0, 0, 0, k * 0.05, 0.014).box(0.11 * w, 0.2, 0.05, x, 0.72, -0.07 * w, 0.05, 0, 0, 0.015);
      B.mat(ACC).box(0.05, 0.02, 0.01, x + k * 0.012, 0.83, 0.062 * w + 0.043, -0.05).mat(STEEL).limb(v(x, 0.8, -0.05 * w), v(x, 0.5, -0.075), 0.015, 0.015, 1, 8);
      studs(B, v(x, 0.88, 0), v(x, 0.6, 0.01), 0.075 * w, o.det, o.seed + 1 + k, [A, D, D, ACC], 0.035);
      B.bone('calf_' + s).mat(D).cyl(0.06 * w, 0.06 * w, 0.13 * w, x, ca.y, ca.z, 0, 0, PI / 2, 20).mat(ACC).cyl(0.03, 0.03, 0.14 * w, x, ca.y, ca.z, 0, 0, PI / 2, 14).mat(D).limb(ca, fo, 0.05 * w, 0.045 * w, 1, 14);
      B.mat(A).box(0.12 * w, 0.32, 0.085, x, 0.315, 0.045 * w, -0.13, 0, 0, 0.022).box(0.11 * w, 0.12, 0.065, x, ca.y + 0.02, 0.07 * w, 0.05, 0, 0, 0.022).box(0.115 * w, 0.24, 0.09, x, 0.33, -0.065 * w, 0.16, 0, 0, 0.02);
      B.mat(G).box(0.01, 0.14, 0.006, x + 0.035, 0.33, 0.045 * w + 0.047, -0.13, 0, 0, 0.001).box(0.01, 0.14, 0.006, x - 0.035, 0.33, 0.045 * w + 0.047, -0.13, 0, 0, 0.001).mat(STEEL).limb(v(x, 0.44, -0.075), v(x, 0.1, -0.09), 0.016, 0.016, 1, 8);
      studs(B, v(x, 0.46, 0), v(x, 0.18, -0.02), 0.07 * w, o.det, o.seed + 5 + k, [A, D, D, ACC], 0.032);
      B.bone('foot_' + s).mat(D).cyl(0.05 * w, 0.06 * w, 0.06, x, 0.1, -0.03, 0, 0, 0, 16).mat(A).box(0.15 * w, 0.07, 0.24, x, 0.055, 0.005, 0, 0, 0, 0.02).box(0.12 * w, 0.06, 0.12, x, 0.1, 0.05, 0.35, 0, 0, 0.02).mat(D).box(0.17 * w, 0.025, 0.27, x, 0.013, 0.005, 0, 0, 0, 0.006);
      B.bone('ball_' + s); [-1, 1].forEach(function (t) { B.mat(A).box(0.075 * w, 0.06, 0.11, x + t * 0.04 * w, 0.034, ba.z + 0.035, 0.18, t * 0.05, 0, 0.01); }); B.mat(D).box(0.15 * w, 0.03, 0.12, x, 0.015, ba.z + 0.035, 0, 0, 0, 0.006);
    });
    // arms
    sides(function (s, k) {
      var ua = J('upperarm_' + s), la = J('lowerarm_' + s), h = J('hand_' + s), y = ua.y, z = ua.z;
      B.bone('upperarm_' + s).mat(D).ball(0.092 * w, ua.x + k * 0.02, y, z).limb(ua, la, 0.058 * w, 0.05 * w, 1, 14).mat(A).box(0.17, 0.05, 0.11 * w, ua.x + k * 0.17, y + 0.052 * w, z, 0, 0, 0, 0.014).box(0.17, 0.09 * w, 0.04, ua.x + k * 0.17, y, z + 0.056 * w, 0, 0, 0, 0.012).mat(STEEL).limb(v(ua.x + k * 0.06, y - 0.05, z - 0.03), v(la.x, y - 0.055, z - 0.03), 0.014, 0.014, 1, 8);
      studs(B, ua, la, 0.062 * w, o.det * 0.7, o.seed + 9 + k, [A, D, D, ACC], 0.03);
      B.bone('lowerarm_' + s).mat(D).cyl(0.057 * w, 0.057 * w, 0.115 * w, la.x, la.y, la.z, PI / 2, 0, 0, 18).mat(ACC).cyl(0.028, 0.028, 0.125 * w, la.x, la.y, la.z, PI / 2, 0, 0, 12);
      B.mat(D).limb(la, h, 0.05 * w, 0.042 * w, 1, 14);
      B.bone('hand_' + s).mat(D).ball(0.045 * w, h.x, h.y, h.z).mat(A).box(0.09, 0.045, 0.105 * w, h.x + k * 0.065, h.y + 0.01, h.z, 0, 0, 0, 0.014);
      for (var f = 0; f < 4; f++) { var fz = h.z + (f - 1.5) * 0.026 * w; B.mat(D).box(0.05, 0.026, 0.021 * w, h.x + k * 0.125, h.y - 0.005, fz, 0, 0, -k * 0.5).mat(A).box(0.045, 0.028, 0.022 * w, h.x + k * 0.14, h.y - 0.045, fz, 0, 0, -k * 1.5); }
      B.mat(D).box(0.055, 0.03, 0.028, h.x + k * 0.06, h.y - 0.025, h.z + 0.068 * w, 0, -k * 0.5, 0);
    });
  }

  U.colossus = function () {
    var A = { color: 0xb9b2a4, metal: 0.45, rough: 0.42 }, TR = { color: 0x9a9a9a, metal: 0.4, rough: 0.45, tint: 1 }, G = TEAL, B = BM.Build(0);
    giantFrame(B, { w: 1.15, armour: A, dark: DARK, accent: BRASS, glow: G, seed: 41, det: 16 });
    // torso: cockpit chest, layered collar, reactor back
    B.bone('spine_03').mat(DARK).cyl(0.135, 0.18, 0.22, 0, 1.27, -0.02, 0, 0, 0, 22);
    B.mat(A).box(0.19, 0.19, 0.16, 0.115, 1.35, 0.075, -0.18, 0.28, 0, 0.03).box(0.19, 0.19, 0.16, -0.115, 1.35, 0.075, -0.18, -0.28, 0, 0.03).box(0.15, 0.12, 0.1, 0, 1.22, 0.115, 0.15, 0, 0, 0.022).mat(TR).box(0.1, 0.12, 0.02, 0.135, 1.36, 0.165, -0.18, 0.28, 0, 0.006).box(0.1, 0.12, 0.02, -0.135, 1.36, 0.165, -0.18, -0.28, 0, 0.006);
    B.mat(BRASS).torus(0.046, 0.012, 0, 1.33, 0.162, -0.15, 0, 0).mat(G).cyl(0.038, 0.038, 0.02, 0, 1.33, 0.157, PI / 2 - 0.15, 0, 0, 20).mat(DARK).box(0.03, 0.15, 0.1, 0, 1.34, 0.1);
    B.mat(A).box(0.34, 0.07, 0.24, 0, 1.47, -0.03, 0, 0, 0, 0.024).box(0.36, 0.24, 0.11, 0, 1.36, -0.15, 0, 0, 0, 0.03).mat(DARK).cyl(0.09, 0.11, 0.1, 0, 1.36, -0.23, PI / 2, 0, 0, 20).mat(BRASS).torus(0.098, 0.014, 0, 1.36, -0.275, 0, 0, 0).mat(G).cyl(0.07, 0.07, 0.02, 0, 1.36, -0.278, PI / 2, 0, 0, 20);
    sides(function (s, k) { B.mat(DARK).cyl(0.036, 0.045, 0.24, k * 0.13, 1.5, -0.2, -0.3, 0, k * 0.1, 14).mat(BRASS).torus(0.038, 0.008, k * 0.142, 1.61, -0.235, PI / 2 - 0.3, 0, 0).mat(STEEL).box(0.02, 0.1, 0.02, k * 0.16, 1.24, 0.12); for (var i = 0; i < 4; i++) B.mat(COAL).box(0.075, 0.009, 0.02, k * 0.12, 1.235 + i * 0.018, 0.145, 0, k * 0.28); });
    studs(B, v(0, 1.2, -0.03), v(0, 1.46, -0.05), 0.19, 34, 77, [A, DARK, DARK, BRASS, STEEL], 0.036);
    // head: low, forward-set, twin visor
    B.bone('neck_01').mat(DARK).cyl(0.06, 0.055, 0.12, 0, 1.51, -0.01, 0.2, 0, 0, 14);
    B.bone('head').mat(A).box(0.125, 0.11, 0.15, 0, 1.62, 0.03, 0, 0, 0, 0.03).box(0.14, 0.035, 0.13, 0, 1.672, 0.045, 0.16, 0, 0, 0.014).mat(COAL).box(0.112, 0.036, 0.03, 0, 1.632, 0.1).mat(G).box(0.098, 0.014, 0.012, 0, 1.635, 0.114, 0, 0, 0, 0.003).mat(DARK).box(0.08, 0.05, 0.06, 0, 1.58, 0.085, 0.2).mat(TR).box(0.022, 0.07, 0.14, 0, 1.71, 0.005, -0.1, 0, 0, 0.008);
    sides(function (s, k) {
      B.bone('head').mat(BRASS).box(0.012, 0.13, 0.03, k * 0.075, 1.7, -0.02, -0.35, 0, -k * 0.12);
      var ua = J('upperarm_' + s), la = J('lowerarm_' + s), h = J('hand_' + s);
      // great layered pauldrons
      B.bone('upperarm_' + s).mat(A).box(0.22, 0.1, 0.27, ua.x + k * 0.045, ua.y + 0.115, ua.z, 0, 0, -k * 0.16, 0.032).box(0.18, 0.07, 0.24, ua.x + k * 0.11, ua.y + 0.055, ua.z, 0, 0, -k * 0.4, 0.024).mat(TR).box(0.13, 0.012, 0.19, ua.x + k * 0.05, ua.y + 0.17, ua.z, 0, 0, -k * 0.16, 0.004).mat(BRASS).box(0.225, 0.014, 0.275, ua.x + k * 0.04, ua.y + 0.072, ua.z, 0, 0, -k * 0.16, 0.005).mat(G).box(0.05, 0.01, 0.012, ua.x + k * 0.06, ua.y + 0.12, ua.z + 0.137, 0, 0, -k * 0.16);
      B.bone('lowerarm_' + s).mat(A).box(0.24, 0.12, 0.14, la.x + k * 0.15, la.y + 0.02, la.z, 0, 0, 0, 0.03).mat(TR).box(0.14, 0.012, 0.09, la.x + k * 0.15, la.y + 0.084, la.z, 0, 0, 0, 0.004).mat(BRASS).box(0.02, 0.13, 0.15, la.x + k * 0.255, la.y + 0.02, la.z).mat(G).box(0.13, 0.008, 0.006, la.x + k * 0.15, la.y + 0.03, la.z + 0.072);
      studs(B, la, h, 0.07, 14, 91 + k, [A, DARK, BRASS], 0.026);
      if (s === 'l') { B.mat(DARK).box(0.2, 0.06, 0.1, la.x + 0.14, la.y + 0.115, la.z, 0, 0, 0, 0.016); [-1, 1].forEach(function (t) { B.mat(STEEL).cyl(0.018, 0.018, 0.3, la.x + 0.24, la.y + 0.12, la.z + t * 0.026, 0, 0, PI / 2, 12).mat(BRASS).cyl(0.023, 0.023, 0.03, la.x + 0.385, la.y + 0.12, la.z + t * 0.026, 0, 0, PI / 2, 12); }); }
    });
    return B.build();
  };

  U.forgetitan = function () {
    var P = IRON, B = BM.Build(0); giantFrame(B, { w: 1.3, armour: P, dark: COAL, accent: RUST, glow: EMBER, seed: 23, det: 18 });
    // furnace belly behind a grille
    B.bone('spine_03').mat(COAL).cyl(0.17, 0.215, 0.32, 0, 1.27, -0.03, 0, 0, 0, 20).mat(EMBER).ball(0.135, 0, 1.24, 0.065, 1, 0.92, 0.8);
    for (var i = -3; i <= 3; i++) B.mat(P).box(0.014, 0.25, 0.03, i * 0.036, 1.24, 0.172 - Math.abs(i) * 0.012, 0, 0, 0, 0.004);
    B.mat(RUST).torus(0.15, 0.024, 0, 1.24, 0.125, 0, 0, 0).mat(P).box(0.46, 0.14, 0.34, 0, 1.44, -0.03, -0.1, 0, 0, 0.04).box(0.42, 0.3, 0.14, 0, 1.34, -0.18, 0, 0, 0, 0.03);
    [[0.12, 0.42, -0.22], [-0.05, 0.56, -0.25], [-0.17, 0.34, -0.2]].forEach(function (c) { B.mat(COAL).cyl(0.055, 0.042, c[1], c[0], 1.45 + c[1] / 2, c[2], -0.12, 0, 0, 14).mat(RUST).torus(0.046, 0.011, c[0], 1.44 + c[1], c[2] - c[1] * 0.06, PI / 2, 0, 0).torus(0.052, 0.008, c[0], 1.5 + c[1] * 0.3, c[2] - 0.01, PI / 2, 0, 0).mat(EMBER).cyl(0.034, 0.034, 0.01, c[0], 1.45 + c[1], c[2] - c[1] * 0.06, -0.12, 0, 0, 12); });
    studs(B, v(0, 1.18, -0.05), v(0, 1.48, -0.06), 0.225, 40, 55, [P, COAL, RUST, STEEL], 0.042);
    B.bone('head').mat(P).box(0.14, 0.12, 0.17, 0, 1.56, 0.09, 0.15, 0, 0, 0.03).box(0.15, 0.05, 0.1, 0, 1.51, 0.12, 0.3).mat(EMBER).box(0.09, 0.016, 0.014, 0, 1.575, 0.175).mat(RUST).box(0.04, 0.06, 0.18, 0, 1.63, 0.06, 0.1);
    sides(function (s, k) {
      var ua = J('upperarm_' + s), la = J('lowerarm_' + s), h = J('hand_' + s);
      B.bone('head').mat(P).geo(new T.ConeBufferGeometry(0.026, 0.24, 7), k * 0.1, 1.64, 0.03, 0.4, 0, -k * 0.9);
      B.bone('upperarm_' + s).mat(P).box(0.24, 0.13, 0.3, ua.x + k * 0.06, ua.y + 0.1, ua.z, 0, 0, -k * 0.22, 0.03).mat(RUST).box(0.25, 0.024, 0.31, ua.x + k * 0.06, ua.y + 0.06, ua.z, 0, 0, -k * 0.22, 0.008);
      for (var j = -1; j <= 1; j++) B.mat(COAL).geo(new T.ConeBufferGeometry(0.028, 0.16, 7), ua.x + k * 0.08, ua.y + 0.23, ua.z + j * 0.09, 0, 0, -k * 0.22);
      B.bone('lowerarm_' + s).mat(P).box(0.27, 0.15, 0.17, la.x + k * 0.16, la.y + 0.01, la.z, 0, 0, 0, 0.03).mat(EMBER).box(0.16, 0.01, 0.01, la.x + k * 0.16, la.y + 0.02, la.z + 0.088).mat(RUST).box(0.03, 0.165, 0.185, la.x + k * 0.25, la.y + 0.01, la.z).box(0.03, 0.165, 0.185, la.x + k * 0.07, la.y + 0.01, la.z);
      studs(B, la, h, 0.085, 14, 31 + k, [P, COAL, RUST], 0.03);
      for (var f = -1; f <= 1; f++) B.bone('hand_' + s).mat(RUST).geo(new T.ConeBufferGeometry(0.02, 0.13, 6), h.x + k * 0.18, h.y - 0.05, h.z + f * 0.045, 0, 0, k * 2.2);
    });
    return B.build();
  };

  U.warden = function () {
    var P = { color: 0x2c2827, metal: 0.95, rough: 0.42 }, GD = { color: 0x9c6b36, metal: 0.95, rough: 0.4 }, B = BM.Build(0); giantFrame(B, { w: 1.25, armour: P, dark: COAL, accent: GD, glow: EMBER, seed: 67, det: 22 });
    B.bone('spine_03').mat(COAL).cyl(0.15, 0.21, 0.3, 0, 1.28, -0.03, 0, 0, 0, 22).mat(EMBER).ball(0.095, 0, 1.31, 0.12, 1, 1, 0.6).mat(GD).torus(0.105, 0.022, 0, 1.31, 0.14, 0, 0, 0).torus(0.07, 0.007, 0, 1.31, 0.175, 0, 0, 0);
    for (var i = 0; i < 8; i++) B.mat(GD).box(0.012, 0.045, 0.02, Math.cos(i * PI / 4) * 0.088, 1.31 + Math.sin(i * PI / 4) * 0.088, 0.17, 0, 0, i * PI / 4 - PI / 2, 0.003);
    B.mat(P).box(0.44, 0.12, 0.32, 0, 1.46, -0.03, -0.05, 0, 0, 0.035).box(0.16, 0.24, 0.08, 0.17, 1.31, 0.12, -0.06, 0.4, 0, 0.02).box(0.16, 0.24, 0.08, -0.17, 1.31, 0.12, -0.06, -0.4, 0, 0.02).box(0.4, 0.34, 0.12, 0, 1.33, -0.18, 0, 0, 0, 0.03);
    // the crown of chimneys fanned behind the shoulders
    for (i = -3; i <= 3; i++) { var L = 0.62 - Math.abs(i) * 0.09, a = -i * 0.24; B.push(i * 0.062, 1.46, -0.22, -0.16, 0, a).mat(P).cyl(0.036, 0.024, L, 0, L / 2, 0, 0, 0, 0, 12).mat(GD).torus(0.03, 0.007, 0, L * 0.6, 0, PI / 2, 0, 0).torus(0.027, 0.008, 0, L, 0, PI / 2, 0, 0).mat(EMBER).cyl(0.02, 0.02, 0.01, 0, L, 0, 0, 0, 0, 10).pop(); }
    studs(B, v(0, 1.18, -0.05), v(0, 1.48, -0.06), 0.215, 44, 15, [P, COAL, GD, STEEL], 0.036);
    // robe of iron plates
    for (i = 0; i < 9; i++) { var an = (i - 4) * 0.36 + PI; B.bone('pelvis').mat(i % 2 ? P : COAL).box(0.085, 0.4, 0.018, Math.sin(an) * 0.19, 0.76, Math.cos(an) * 0.17, 0, an, 0, 0.005).mat(GD).box(0.085, 0.014, 0.022, Math.sin(an) * 0.19, 0.57, Math.cos(an) * 0.17, 0, an, 0, 0.003); }
    // masked head
    B.bone('neck_01').mat(COAL).cyl(0.065, 0.055, 0.12, 0, 1.52, 0, 0.2, 0, 0, 14);
    B.bone('head').mat(P).ball(0.1, 0, 1.645, 0.0, 0.92, 1.25, 1.05).mat(GD).box(0.1, 0.17, 0.05, 0, 1.63, 0.08, 0.05, 0, 0, 0.02).mat(COAL).box(0.075, 0.03, 0.03, 0, 1.66, 0.098).mat(EMBER).box(0.026, 0.012, 0.02, 0.021, 1.66, 0.108, 0, 0, 0.25, 0.002).box(0.026, 0.012, 0.02, -0.021, 1.66, 0.108, 0, 0, -0.25, 0.002).box(0.006, 0.06, 0.01, 0, 1.59, 0.106, 0, 0, 0, 0.002);
    for (i = -2; i <= 2; i++) B.mat(GD).geo(new T.ConeBufferGeometry(0.013, 0.15 - Math.abs(i) * 0.025, 5), i * 0.034, 1.8 - Math.abs(i) * 0.02, 0.03, 0, 0, -i * 0.2);
    sides(function (s, k) {
      var ua = J('upperarm_' + s), la = J('lowerarm_' + s);
      B.bone('upperarm_' + s).mat(P).dome(0.17, ua.x + k * 0.03, ua.y + 0.02, ua.z, 0, 0, -k * 0.3, 1.1, 0.9, 1.05).mat(GD).torus(0.168, 0.012, ua.x + k * 0.035, ua.y + 0.035, ua.z, PI / 2, 0, 0).mat(P).dome(0.14, ua.x + k * 0.1, ua.y - 0.01, ua.z, 0, 0, -k * 0.7).mat(EMBER).ball(0.034, ua.x + k * 0.07, ua.y + 0.165, ua.z, 1, 0.5, 1);
      B.bone('lowerarm_' + s).mat(P).box(0.25, 0.13, 0.15, la.x + k * 0.15, la.y + 0.012, la.z, 0, 0, 0, 0.03).mat(GD).box(0.022, 0.145, 0.165, la.x + k * 0.26, la.y + 0.012, la.z).box(0.022, 0.145, 0.165, la.x + k * 0.05, la.y + 0.012, la.z).mat(EMBER).box(0.13, 0.008, 0.008, la.x + k * 0.155, la.y + 0.03, la.z + 0.077);
    });
    hold(B, 'hand_r', GRIP_SWORD, function (b) {        // the anvil hammer
      b.mat(COAL).cyl(0.024, 0.024, 1.15, 0, 0.24, 0, 0, 0, 0, 14).mat(GD); [-0.25, 0.0, 0.3, 0.6].forEach(function (y) { b.torus(0.027, 0.007, 0, y, 0, PI / 2, 0, 0); });
      b.mat(P).box(0.44, 0.22, 0.22, 0, 0.88, 0, 0, 0, 0, 0.035).mat(GD).box(0.03, 0.245, 0.245, 0.17, 0.88, 0).box(0.03, 0.245, 0.245, -0.17, 0.88, 0).mat(EMBER).box(0.12, 0.05, 0.228, 0, 0.88, 0).box(0.02, 0.17, 0.17, 0.223, 0.88, 0).box(0.02, 0.17, 0.17, -0.223, 0.88, 0);
    }, [-0.1, -0.03, 0]);
    return B.build();
  };

  /* ---------------------------------------------------------------- vehicles (forward = +z) */
  U.hovertank = function () {
    var B = BM.Build(0), A = BONE, TR = CLOTH; B.bone(0);
    B.mat(DARK).box(3.0, 0.6, 5.6, 0, 1.0, 0, 0, 0, 0, 0.2).mat(A).box(3.3, 0.5, 5.0, 0, 1.45, -0.15, 0, 0, 0, 0.16).box(2.9, 0.4, 1.8, 0, 1.4, 2.5, 0.32, 0, 0, 0.1).mat(TR).box(0.7, 0.04, 3.2, 1.0, 1.72, -0.5, 0, 0, 0, 0.01);
    [-1, 1].forEach(function (k) { [-1.7, 0.2, 2.0].forEach(function (z) { B.mat(DARK).cyl(0.78, 0.66, 0.55, k * 1.75, 0.95, z, 0, 0, 0, 18).mat(BRASS).torus(0.76, 0.05, k * 1.75, 1.2, z, PI / 2, 0, 0).mat(TEAL).cyl(0.5, 0.5, 0.05, k * 1.75, 0.66, z, 0, 0, 0, 16); }); B.mat(A).box(0.3, 0.5, 5.4, k * 2.35, 1.35, 0, 0, 0, k * 0.2, 0.1).mat(DARK).cyl(0.26, 0.3, 0.8, k * 0.9, 1.5, -2.9, PI / 2, 0, 0, 14).mat(TEAL).cyl(0.2, 0.2, 0.05, k * 0.9, 1.5, -3.31, PI / 2, 0, 0, 14); });
    B.mat(STEEL).box(0.7, 0.3, 0.7, -1.0, 1.8, -1.6).box(0.5, 0.25, 0.9, 1.1, 1.8, 1.0); return B.build();
  };
  U.tankTurret = function () {
    var B = BM.Build(0); B.bone(0).mat(BONE).box(2.0, 0.75, 2.4, 0, 0.45, -0.1, 0, 0, 0, 0.22).box(1.5, 0.5, 0.9, 0, 0.42, 1.2, 0.15, 0, 0, 0.14).mat(CLOTH).box(0.5, 0.03, 1.6, 0.5, 0.84, -0.2).mat(DARK).cyl(0.2, 0.16, 3.2, 0, 0.48, 3.0, PI / 2, 0, 0, 16).cyl(0.26, 0.26, 0.5, 0, 0.48, 4.5, PI / 2, 0, 0, 16).cyl(0.35, 0.35, 0.2, -0.45, 0.9, -0.4, 0, 0, 0, 16).mat(TEAL).box(0.4, 0.06, 0.04, -0.45, 0.65, 1.62).mat(STEEL).cyl(0.02, 0.012, 1.6, 0.8, 1.5, -1.0, 0, 0, 0, 6); return B.build();
  };
  U.crawler = function () {                             // Forgeborn furnace tank
    var B = BM.Build(0); B.bone(0);
    [-1, 1].forEach(function (k) { B.mat(COAL).box(0.95, 1.25, 6.2, k * 1.75, 0.8, 0, 0, 0, 0, 0.42).mat(RUST).box(1.05, 0.16, 6.0, k * 1.75, 1.5, 0).mat(IRON); for (var i = 0; i < 6; i++) B.cyl(0.42, 0.42, 1.02, k * 1.75, 0.62, -2.3 + i * 0.92, 0, 0, PI / 2, 14); for (i = 0; i < 16; i++) B.mat(IRON).box(1.0, 0.09, 0.2, k * 1.75, 1.42, -2.8 + i * 0.37); });
    B.mat(IRON).box(2.6, 1.3, 5.2, 0, 1.35, 0, 0, 0, 0, 0.25).box(2.9, 1.1, 0.5, 0, 1.2, 2.9, -0.3, 0, 0, 0.12).mat(EMBER).box(1.6, 0.35, 0.1, 0, 1.35, 3.12).mat(COAL); for (var j = -3; j <= 3; j++) B.box(0.08, 0.5, 0.2, j * 0.25, 1.35, 3.12);
    [-0.7, 0.7].forEach(function (x) { B.mat(COAL).cyl(0.3, 0.22, 1.7, x, 2.6, -2.0, -0.1, 0, 0, 14).mat(EMBER).cyl(0.18, 0.18, 0.05, x, 3.45, -2.09, -0.1, 0, 0, 12); });
    for (j = -1; j <= 1; j++) B.mat(RUST).geo(new T.ConeBufferGeometry(0.16, 1.0, 6), j * 0.9, 1.1, 3.6, PI / 2, 0, 0); return B.build();
  };
  U.crawlerTurret = function () { var B = BM.Build(0); B.bone(0).mat(IRON).cyl(1.25, 1.0, 0.85, 0, 0.42, 0, 0, 0, 0, 10).mat(RUST).torus(1.15, 0.08, 0, 0.25, 0, PI / 2, 0, 0).mat(COAL).cyl(0.3, 0.25, 2.6, 0, 0.5, 2.0, PI / 2, 0, 0, 14).cyl(0.42, 0.42, 0.5, 0, 0.5, 3.2, PI / 2, 0, 0, 14).mat(EMBER).cyl(0.24, 0.24, 0.04, 0, 0.5, 3.46, PI / 2, 0, 0, 12).box(0.8, 0.08, 0.05, 0, 0.62, 1.12); return B.build(); };
  U.gunship = function (foe) {
    var B = BM.Build(0), A = foe ? IRON : BONE, G = foe ? EMBER : TEAL, D = foe ? COAL : DARK, X = foe ? RUST : CLOTH; B.bone(0);
    B.mat(A).box(1.9, 1.5, 4.6, 0, 0, 0, 0, 0, 0, 0.45).box(1.5, 1.1, 2.6, 0, -0.05, 2.9, 0.12, 0, 0, 0.4).box(1.0, 0.6, 1.6, 0, 0.55, 2.2, 0.28, 0, 0, 0.2).box(1.7, 0.5, 3.4, 0, 0.75, -1.0, 0, 0, 0, 0.18).mat(D).box(1.2, 0.8, 3.0, 0, -0.9, 0.2, 0, 0, 0, 0.2).mat(G).box(1.0, 0.12, 0.3, 0, 0.35, 3.3).mat(A).box(0.5, 0.6, 4.2, 0, 0.5, -4.4, 0.05, 0, 0, 0.12);
    [-1, 1].forEach(function (k) {
      B.mat(A).box(4.4, 0.22, 1.7, k * 2.9, 0.35, -0.5, 0, -k * 0.16, k * (foe ? -0.2 : 0.06), 0.07).mat(X).box(1.2, 0.24, 1.75, k * 3.6, 0.36, -0.6, 0, -k * 0.16, k * (foe ? -0.2 : 0.06), 0.07).mat(D).cyl(0.72, 0.6, 2.2, k * 4.9, foe ? -0.1 : 0.55, -0.7, PI / 2, 0, 0, 18).mat(G).cyl(0.5, 0.5, 0.1, k * 4.9, foe ? -0.1 : 0.55, -1.82, PI / 2, 0, 0, 16).mat(X).box(0.12, 1.5, 1.1, k * 0.9, 1.2, -5.9, -0.35, 0, -k * 0.35, 0.04).box(1.6, 0.1, 0.9, k * 1.0, 0.6, -6.1, 0, -k * 0.2, 0, 0.04);
      B.mat(STEEL).cyl(0.09, 0.07, 1.6, k * 1.0, -0.8, 2.3, PI / 2, 0, 0, 10);
    }); return B.build();
  };
  U.skimmer = function () {                             // your hover-bike
    var B = BM.Build(0), PL = { color: 0xd8d2c4, metal: 0.35, rough: 0.35 }; B.bone(0);
    B.mat(DARK).box(0.34, 0.3, 2.0, 0, 0.62, 0, 0, 0, 0, 0.08).mat(PL).box(0.42, 0.26, 0.9, 0, 0.8, 0.75, 0.25, 0, 0, 0.1).box(0.3, 0.22, 0.8, 0, 0.72, 1.35, 0.45, 0, 0, 0.08).mat(LEATHER).box(0.3, 0.12, 0.8, 0, 0.84, -0.3, 0, 0, 0, 0.05).mat(CLOTH).box(0.24, 0.05, 0.6, 0, 0.95, 0.75, 0.25).mat(STEEL).cyl(0.02, 0.02, 0.8, 0, 1.1, 0.5, 0, 0, PI / 2, 8);
    [-1, 1].forEach(function (k) { B.mat(PL).box(0.22, 0.2, 1.5, k * 0.4, 0.55, -0.55, 0.05, 0, 0, 0.07).mat(DARK).cyl(0.17, 0.2, 0.6, k * 0.4, 0.55, -1.4, PI / 2, 0, 0, 16).mat(BRASS).torus(0.19, 0.02, k * 0.4, 0.55, -1.65, 0, 0, 0).mat(TEAL).cyl(0.14, 0.14, 0.03, k * 0.4, 0.55, -1.7, PI / 2, 0, 0, 14).box(0.05, 0.03, 0.2, k * 0.12, 0.83, 1.5, 0.45).mat(DARK).cyl(0.05, 0.05, 0.12, k * 0.42, 1.1, 0.5, 0, 0, PI / 2, 10).cyl(0.03, 0.025, 0.9, k * 0.24, 0.52, 1.5, PI / 2, 0, 0, 8); });
    B.mat(TEAL).box(0.2, 0.03, 0.9, 0, 0.44, 0.2); return B.build();
  };
})();
