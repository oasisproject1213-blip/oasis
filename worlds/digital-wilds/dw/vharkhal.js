/* =====================================================================================
   DIGITAL WILDS · VHARKHAL, the flagship monster (original design): a crested, plated wyvern
   that walks on its wing-arms, with a chain of spurred tail segments ending in a blade.

   Body:     procedural rig. Legs and wing-arms use 2-bone IK with planted feet (procedural
             stepping), so it walks on the real terrain. Wing membranes are rebuilt per frame.
   AI:       ROAM -> ROAR -> HUNT -> ATTACK (bite, tail sweep, wing slam, charge, storm call)
             -> ENRAGE (TEMPEST or < 50 %) -> FLEE (< 30 %) -> NEST (sleeps, heals) -> DOWN.
   Parts:    head (crest breaks), wings (membranes tear), tail (severs). Damage opens WOUNDS,
             which glow in Focus Mode and take extra damage.

   EXPAND: new attack -> ATTACKS table + a branch in pose(). New monster -> copy this file,
   change build() and the numbers in CFG.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, DW = window.DW, V3 = THREE.Vector3, PI = Math.PI;
  var CFG = { hp: 2600, speedWalk: 3.4, speedHunt: 7.2, notice: 58, lose: 110 };
  var ATTACKS = {
    bite: { wind: 0.62, act: 0.36, rec: 0.75, dmg: 20, power: 1 },
    sweep: { wind: 0.75, act: 0.8, rec: 0.8, dmg: 24, power: 2 },
    slam: { wind: 0.95, act: 0.22, rec: 1.1, dmg: 30, power: 2 },
    charge: { wind: 0.95, act: 2.3, rec: 1.1, dmg: 26, power: 2 },
    storm: { wind: 1.3, act: 0.35, rec: 1.0, dmg: 0, power: 0 }
  };
  function mat(c, o) { o = o || {}; return new THREE.MeshStandardMaterial({ color: c, roughness: o.r == null ? 0.55 : o.r, metalness: o.m || 0, emissive: o.e || 0, emissiveIntensity: o.ei == null ? 1 : o.ei, side: o.side || THREE.FrontSide, flatShading: !!o.flat }); }
  function add(g, m, x, y, z, p) { var o = new THREE.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = true; o.receiveShadow = true; p.add(o); return o; }
  function bone(len, r0, r1, m, p) { var g = new THREE.CylinderGeometry(r1, r0, len, 18, 3); g.translate(0, -len / 2, 0); return add(g, m, 0, 0, 0, p); }
  var UPV = new V3(0, -1, 0), qA = new THREE.Quaternion(), qB = new THREE.Quaternion();
  /* 2-bone IK in the parent's space. upper/lower bones point down their local -Y. */
  function ik(upper, lower, a, b, T, pole, outE) {
    var S = upper.position, d = new V3().subVectors(T, S), dist = d.length();
    dist = Math.min(dist, (a + b) * 0.995); dist = Math.max(dist, Math.abs(a - b) + 0.01); d.normalize();
    var n = pole.clone().sub(d.clone().multiplyScalar(pole.dot(d))); if (n.lengthSq() < 1e-6) n.set(0, 1, 0); n.normalize();
    var ca = (a * a + dist * dist - b * b) / (2 * a * dist), al = Math.acos(Math.max(-1, Math.min(1, ca)));
    var E = S.clone().addScaledVector(d, Math.cos(al) * a).addScaledVector(n, Math.sin(al) * a);
    var Tc = S.clone().addScaledVector(d, dist);
    var u = E.clone().sub(S).normalize(), l = Tc.clone().sub(E).normalize();
    qA.setFromUnitVectors(UPV, u); upper.quaternion.copy(qA);
    qB.setFromUnitVectors(UPV, l); lower.quaternion.copy(qA.invert()).multiply(qB);
    if (outE) outE.copy(E);
    return E;
  }

  DW.Vharkhal = function (scene) {
    /* LOOK: a storm-grey apex wyvern. Layered scales over real musculature (sculpted, fused skins), charcoal
       keratin armour plates, a bone-white swept crest, dark veined wing membranes that glow warm when the sun is
       behind them, ivory teeth and claws, wet amber eyes. Shock-blue light lives only in the glands and runes. */
    var CK = DW.CharKit, E = CK.E, C = CK.C, DS = THREE.DoubleSide;
    var SUN = { uSunDir: { value: new V3(0, 1, 0) }, uSunCol: { value: new THREE.Color(0, 0, 0) } };
    /* hide pattern, applied after lighting normals are known: countershading (charcoal back fading to storm-grey
       flanks), dark dorsal saddle bands, broad blotchy mottling and pale scale-edge flecks in object space (so the
       pattern rides with each body part instead of swimming through it) */
    var HIDE_GLSL = '\n{ vec3 vkW = normalize((vec4(geometryNormal, 0.0) * viewMatrix).xyz); float vkUp = vkW.y;' +
      ' vec3 vkP = vCkP; float vkM = sin(vkP.x * 1.9 + sin(vkP.z * 1.3) * 1.7) * sin(vkP.z * 2.3 + vkP.y * 1.4 + sin(vkP.x * 3.1)) * 0.5 + 0.5;' +
      ' float vkM2 = sin(vkP.x * 5.3 + vkP.z * 4.1 + sin(vkP.y * 6.0)) * sin(vkP.z * 6.7 - vkP.y * 3.9) * 0.5 + 0.5;' +
      ' float vkB = smoothstep(0.62, 0.9, sin(vkP.z * 2.4 + abs(vkP.x) * 0.9 + vkM * 0.8) * 0.5 + 0.5) * smoothstep(0.15, 0.75, vkUp);' +
      ' diffuseColor.rgb *= mix(1.0, 0.66, smoothstep(-0.05, 0.85, vkUp)) * mix(1.18, 1.0, smoothstep(-0.7, -0.05, vkUp)) * (0.8 + 0.32 * vkM) * (0.93 + 0.14 * vkM2) * (1.0 - 0.38 * vkB);' +
      ' diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 0.97, 1.08), smoothstep(0.3, 0.8, vkM2)); }';
    var M = {
      hide: CK.mat(0x787d82, { r: 0.6, kind: 'scale', sc: 1.5, sc2: CK.tier() === 'low' ? null : 0.42, k2: 0.85, bump: 2.6, vary: 0.85, rough: 0.45, key: 'vkhide', frag: HIDE_GLSL }),
      belly: CK.mat(0x8f8a80, { r: 0.68, kind: 'skin', sc: 1.1, bump: 1.6, vary: 0.7, rough: 0.3 }),
      plate: CK.mat(0x45484d, { r: 0.34, m: 0.3, kind: 'horn', sc: 1.4, bump: 1.4, vary: 0.8, rough: 0.5, env: 1.4 }),
      bone: CK.mat(0xd8d0bb, { r: 0.42, kind: 'horn', sc: 2.6, bump: 1.0, vary: 0.7, rough: 0.4 }),
      seam: mat(0x05080c, { e: 0x4ab8ff, ei: 2.0 }), eye: CK.eyeMat({ e: 0xc0781a, ei: 1, spec: 1.1 }),
      dark: CK.mat(0x1b1b1d, { r: 0.32, kind: 'horn', sc: 5, bump: 0.8 }), mouth: CK.mat(0x4a2222, { r: 0.35, kind: 'skin', sc: 3, bump: 0.6 }),
      mem: CK.mat(0x2f2a29, { r: 0.7, side: DS, kind: 'membrane', sc: 0.55, bump: 1.4, vary: 0.9, rough: 0.2, uniforms: SUN, key: 'mem', decl: '\nuniform vec3 uSunDir; uniform vec3 uSunCol;',
        frag: 'float ckBl = pow(max(0.0, dot(normalize(-vViewPosition), uSunDir)), 2.5); totalEmissiveRadiance += uSunCol * ckBl * mix(0.12, 1.0, smoothstep(0.3, 0.52, ckS.g)) * vec3(0.2, 0.095, 0.065);' })
    };
    var root = new THREE.Group(); scene.add(root);
    var bodyP = new THREE.Group(); bodyP.position.y = 3.0; bodyP.rotation.order = 'YXZ'; root.add(bodyP);
    var cols = [];
    function col(obj, x, y, z, r, part) { var o = new THREE.Object3D(); o.position.set(x, y, z); obj.add(o); var c = { id: cols.length, obj: o, r: r, part: part, wp: new V3() }; cols.push(c); return c; }
    function gland(B, x, y, z, l, w, rx, ry) { B.add(new THREE.SphereGeometry(1, 10, 6), M.seam, x, y, z, rx || 0, ry || 0, 0, [w, 0.03, l]); }
    /* keratin scute: a closed, leaf-shaped armour plate (drop-in for CK.shell(rx, ry, rz)): domed across, keeled down
       the middle, swept to a lifted point at the rear (-Z), thin underside. Overlapped in rows it reads as real
       imbricate armour instead of round buttons. */
    var scuteCache = {};
    function scute(rx, ry, rz, lift) {
      var key = [rx, ry, rz, lift].join(); if (scuteCache[key]) return scuteCache[key].clone();
      var NU = 10, NV = 12, pos = [], idx = [], L = rz * 2.2, lf = lift == null ? 0.35 : lift;
      for (var side = 0; side < 2; side++) for (var j = 0; j <= NV; j++) for (var i = 0; i <= NU; i++) {
        var v = j / NV, u = i / NU * 2 - 1, wv = rx * 1.15 * Math.pow(Math.sin(PI * Math.pow(v, 0.62)), 0.75), x = u * wv;
        var dome = Math.sqrt(Math.max(0, 1 - u * u)), keel = Math.exp(-u * u * 14) * 0.35, along = 1 - 0.55 * v;
        var y = side === 0 ? ry * (dome * 0.75 + keel) * along * Math.min(1, v * 6 + 0.3) : -ry * 0.12 * dome;
        y += lf * ry * v * v * 1.6;   // rear edge lifts off the hide
        pos.push(x, y, L * 0.42 - v * L);
      }
      var S = (NU + 1) * (NV + 1);
      for (j = 0; j < NV; j++) for (i = 0; i < NU; i++) { var a = j * (NU + 1) + i, b = a + NU + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); idx.push(S + a, S + b, S + a + 1, S + a + 1, S + b, S + b + 1); }
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      scuteCache[key] = g; return g.clone();
    }
    // limb scute: same plate turned to face outward (+X for s = 1) with its point running down the limb (-Y)
    function limbScute(rx, ry, rz, lift, s) { var g = scute(rx, ry, rz, lift); g.rotateX(-PI / 2); g.rotateY(-s * PI / 2); return g; }
    function claw(B, base, dir, len, r, m) { var d = new V3().fromArray(dir).normalize(), b = new V3().fromArray(base); B.add(CK.tube([b, b.clone().addScaledVector(d, len * 0.55).add(new V3(0, -len * 0.08, 0)), b.clone().addScaledVector(d, len).add(new V3(0, -len * 0.35, 0))], r, r * 0.08, { seg: 8, rad: 7, pow: 0.8 }), m || M.bone); }

    // torso: fused chest, haunches, shoulder masses and the roots of neck and tail
    var TB = new CK.Batch(bodyP, { receive: true });
    var torsoG = CK.sculpt([E(0, 0.3, 1.4, 1.72, 1.45, 2.2), E(0, 0.05, -0.7, 1.42, 1.18, 1.65), E(1.28, 0.55, 2.0, 0.78, 0.82, 0.92), E(-1.28, 0.55, 2.0, 0.78, 0.82, 0.92), E(1.12, -0.15, -0.6, 0.72, 0.95, 1.05), E(-1.12, -0.15, -0.6, 0.72, 0.95, 1.05),
      C([0, 0.75, 2.9], [0, 1.0, 3.8], 1.0, 0.82), C([0, 0.15, -1.6], [0, 0.18, -2.75], 0.98, 0.76), E(0.75, -0.35, 2.55, 0.7, 0.6, 0.6), E(-0.75, -0.35, 2.55, 0.7, 0.6, 0.6)], 44, 0.7);
    function topY(zq) { var p = torsoG.attributes.position, best = 0; for (var q = 0; q < p.count; q++) if (Math.abs(p.getX(q)) < 0.2 && Math.abs(p.getZ(q) - zq) < 0.25 && p.getY(q) > best) best = p.getY(q); return best; }
    function sideX(yq, zq) { var p = torsoG.attributes.position, best = 0; for (var q = 0; q < p.count; q++) if (Math.abs(p.getY(q) - yq) < 0.15 && Math.abs(p.getZ(q) - zq) < 0.2 && p.getX(q) > best) best = p.getX(q); return best || 1.4; }
    TB.add(torsoG, M.hide);
    TB.add(CK.sculpt([E(0, -0.5, 1.0, 1.25, 0.95, 1.95), E(0, -0.35, -0.6, 1.0, 0.85, 1.25)], 30, 0.5), M.belly);
    for (var i = 0; i < 10; i++) {   // overlapping dorsal plates down the spine, each with a gland slit in front
      var z = 3.3 - i * 0.6, y = topY(z) - 0.16, sc = 1 - Math.abs(z - 1.2) * 0.07;
      TB.add(scute(0.5 * sc, 0.2, 0.55 * sc, 0.3), M.plate, 0, y + 0.06, z, -0.08, 0, 0);
      TB.add(CK.tube([[0, y + 0.18, z + 0.1], [0, y + 0.45 * sc, z - 0.35], [0, y + 0.55 * sc, z - 0.75]], 0.13 * sc, 0.02, { seg: 6, rad: 6, flat: 0.45, w: 1 }), i % 2 ? M.plate : M.bone);
      gland(TB, 0, y + 0.07, z + 0.42, 0.16, 0.2);
    }
    [-1, 1].forEach(function (s) { for (var k = 0; k < 7; k++) for (var q = 0; q < 2; q++) { var sy = 0.75 - k * 0.07 - q * 0.42, sz = 2.35 - k * 0.6 + q * 0.3; TB.add(scute(0.27 - q * 0.04, 0.12, 0.42 - q * 0.06, 0.35), q || (k & 1) ? M.hide : M.plate, s * (sideX(sy, sz) - 0.04), sy, sz, 0, 0, -s * (1.05 + q * 0.4 + k * 0.03)); } gland(TB, s * 1.55, 0.2, 1.2, 0.5, 0.06, 0, s * 0.2); gland(TB, s * 1.6, 0.4, 0.6, 0.4, 0.05, 0, s * 0.2); });
    TB.done();
    col(bodyP, 0, 0.3, 1.6, 1.85, 'body'); col(bodyP, 0, 0, -0.8, 1.55, 'body');

    // neck + head
    var neck = [], prev = bodyP, np = [[0, 0.9, 3.4], [0, 0.28, 0.85], [0, 0.28, 0.85], [0, 0.22, 0.8]];
    np.forEach(function (p, k) {
      var g = new THREE.Group(); g.position.set(p[0], p[1], p[2]); g.rotation.order = 'YXZ'; prev.add(g);
      var r = 0.85 - k * 0.07, NB = new CK.Batch(g);
      // long overlapping, tapering sleeves (no pinched "sausage" joints when the neck bends) + throat muscle cords
      NB.add(CK.sculpt([C([0, 0, -0.62], [0, 0, 1.12], r * 1.02, r * 0.9), E(0, 0.18 * r, 0.25, r * 0.78, r * 0.7, 0.9), E(0.45 * r, -0.12 * r, 0.3, r * 0.42, r * 0.5, 0.85), E(-0.45 * r, -0.12 * r, 0.3, r * 0.42, r * 0.5, 0.85)], 22, 0.3), M.hide, 0, 0, 0, 0, 0, 0, [1, 0.95, 1]);
      NB.add(CK.sculpt([C([0, -0.4 * r, -0.45], [0, -0.4 * r, 1.0], 0.5 * r, 0.45 * r)], 18, 0.4), M.belly, 0, 0, 0, 0, 0, 0, [1.15, 0.85, 1]);
      NB.add(scute(0.4 * r, 0.13, 0.55, 0.3), M.plate, 0, 0.84 * r, 0.25, -0.1, 0, 0);
      NB.add(CK.tube([[0, r * 0.95, 0.3], [0, r * 1.25, -0.05], [0, r * 1.35, -0.35]], 0.12, 0.02, { seg: 6, rad: 6, flat: 0.45 }), M.bone);
      gland(NB, 0, r * 0.86, 0.68, 0.14, 0.16);
      // two staggered rows of small overlapping flank scutes per side instead of one big sticker-like plate
      [-1, 1].forEach(function (s) { for (var q = 0; q < 3; q++) { NB.add(scute(0.12, 0.07, 0.19, 0.35), M.hide, s * r * 0.9, r * 0.42, 0.62 - q * 0.36, 0, 0, -s * 0.95); NB.add(scute(0.1, 0.06, 0.16, 0.35), M.hide, s * r * 0.97, r * 0.08, 0.44 - q * 0.36, 0, 0, -s * 1.35); } });
      NB.done();
      if (k >= 1) col(g, 0, 0, 0.35, 0.82, 'neck');
      neck.push(g); prev = g;
    });
    var head = new THREE.Group(); head.position.set(0, 0.15, 0.8); head.rotation.order = 'YXZ'; prev.add(head);
    var HB = new CK.Batch(head), eyeShut = [];
    // dark scaly eye mask baked into the head's vertex colour: a ring round each socket that runs back as a stripe toward
    // the jaw hinge, so the eye still reads as a dark mark at 20-60 m where the eyeball itself is a pixel or two
    HB.add((function (g) {
      var p = g.attributes.position, c = g.attributes.color; if (!c) return g;
      for (var i = 0; i < p.count; i++) {
        var x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i);
        var d1 = Math.pow((x - 0.44) / 0.2, 2) + Math.pow((y - 0.2) / 0.15, 2) + Math.pow((z - 0.99) / 0.22, 2);
        var zs = Math.max(0, Math.min(1, (1.0 - z) / 0.5)), d2 = Math.pow((x - 0.47) / 0.18, 2) + Math.pow((y - 0.18 + zs * 0.12) / (0.07 + zs * 0.03), 2) + (z > 1.0 || z < 0.45 ? 9 : 0);
        var w = Math.max(Math.exp(-d1 * 1.6), Math.exp(-d2 * 1.4) * 0.8), k = 1 - 0.62 * w;
        c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
      }
      c.needsUpdate = true; return g;
    })(CK.sculpt([E(0, 0.1, 0.45, 0.72, 0.58, 0.85), E(0.4, 0.33, 0.95, 0.24, 0.17, 0.45, 0, 0.25, -0.2), E(-0.4, 0.33, 0.95, 0.24, 0.17, 0.45, 0, -0.25, 0.2), C([0, 0.02, 0.9], [0, -0.06, 2.15], 0.5, 0.29),
      E(0.46, -0.12, 0.75, 0.3, 0.3, 0.45), E(-0.46, -0.12, 0.75, 0.3, 0.3, 0.45), E(0, 0.12, 1.85, 0.2, 0.12, 0.32), E(0.16, 0.05, 2.08, 0.1, 0.08, 0.1), E(-0.16, 0.05, 2.08, 0.1, 0.08, 0.1), E(0, -0.25, 1.5, 0.42, 0.12, 0.75),
      // carved eye sockets: the eyeball sits in a real pit under the brow instead of being swallowed by the hide
      (function () { var q = E(0.57, 0.22, 1.0, 0.15, 0.105, 0.17); q.sub = true; return q; })(), (function () { var q = E(-0.57, 0.22, 1.0, 0.15, 0.105, 0.17); q.sub = true; return q; })()], 46, 0.8)), M.hide);
    HB.add(scute(0.3, 0.12, 0.75, 0.2), M.plate, 0, 0.24, 1.45, 0.08, 0, 0);
    [-1, 1].forEach(function (s) {
      // wet amber reptile eye with a vertical slit, set deep under a heavy bony brow, scaly lids with rolled rims
      var ey = CK.eye(HB, { at: [s * 0.475, 0.215, 1.0], dir: [s * 0.88, 0.14, 0.45], r: 0.118, pupil: 'v', iris: 0xc8862a, sclera: 0x4a3420, ia: 1.05, bulge: 0.04,
        w: 0.98, hu: 0.6, hl: 0.5, tilt: s * 0.22, lidT: 0.13, tone: 0.45, eyeM: M.eye, lidM: M.hide, browM: M.plate, bs: 1.5, bh: 1.0 });
      eyeShut.push(ey.closed);
      HB.add(CK.tube([[s * 0.28, 0.38, 0.72], [s * 0.46, 0.37, 0.9], [s * 0.53, 0.33, 1.08], [s * 0.5, 0.27, 1.22]], 0.075, 0.03, { seg: 10, rad: 7 }), M.plate);   // supraorbital ridge
      for (var t = 0; t < 7; t++) { var tz = 1.0 + t * 0.16, tx = s * (0.38 - t * 0.032); HB.add(CK.tube([[tx, -0.3, tz], [tx, -0.42, tz + 0.02], [tx * 0.97, -0.56 - (t < 2 ? 0.07 : 0), tz - 0.02]], 0.05 - t * 0.003, 0.004, { seg: 4, rad: 6 }), M.bone); }
      gland(HB, s * 0.62, 0.0, 0.45, 0.3, 0.05, 0, s * 0.3);
      // upper lip: a fleshy gum line over the tooth roots and a row of pale supralabial scales along the jaw margin
      HB.add(CK.tube([[s * 0.4, -0.27, 0.92], [s * 0.36, -0.29, 1.3], [s * 0.29, -0.29, 1.7], [s * 0.18, -0.27, 2.04]], 0.05, 0.035, { seg: 12, rad: 6, flat: 0.6 }), M.mouth);
      for (var lb = 0; lb < 10; lb++) {
        var lz = 0.92 + lb * 0.12, lx = s * (0.445 - Math.pow((lz - 0.92) / 1.15, 1.6) * 0.25);
        HB.add(scute(0.065 - lb * 0.002, 0.03, 0.075, 0.12), lb & 1 ? M.belly : M.hide, lx, -0.215 + lb * 0.004, lz, 0, 0, -s * 1.45);
      }
      // interleaved small teeth between the fangs (a full, uneven tooth row instead of a picket fence)
      for (var t2 = 0; t2 < 6; t2++) { var tz2 = 1.08 + t2 * 0.16, tx2 = s * (0.36 - t2 * 0.032); HB.add(CK.tube([[tx2, -0.3, tz2], [tx2, -0.37, tz2 + 0.01], [tx2 * 0.98, -0.43, tz2]], 0.028, 0.003, { seg: 3, rad: 5 }), M.bone); }
      // nostril slit, a scaly brow-to-snout ridge and bony tubercles at the crest roots
      HB.add(new THREE.SphereGeometry(1, 10, 6), M.dark, s * 0.2, 0.1, 2.1, 0.3, s * 0.5, 0, [0.03, 0.022, 0.075]);
      for (var sr = 0; sr < 5; sr++) HB.add(scute(0.07, 0.04, 0.09, 0.3), M.plate, s * (0.3 - sr * 0.03), 0.3 - sr * 0.025, 1.2 + sr * 0.17, 0.1, 0, -s * 0.35);
      for (var tb = 0; tb < 4; tb++) { var bxp = s * (0.22 + tb * 0.09), bzp = 0.62 - tb * 0.1, byp = 0.52 - tb * 0.06; HB.add(CK.tube([[bxp, byp - 0.05, bzp], [bxp * 1.04, byp + 0.04, bzp - 0.03], [bxp * 1.06, byp + 0.1, bzp - 0.08]], 0.055, 0.008, { seg: 4, rad: 6 }), M.bone); }
    });
    HB.done();
    var jaw = new THREE.Group(); jaw.position.set(0, -0.3, 0.55); head.add(jaw);
    var JB = new CK.Batch(jaw);
    JB.add(CK.sculpt([C([0, -0.1, 0.0], [0, -0.12, 1.55], 0.32, 0.17), E(0, -0.18, 0.35, 0.4, 0.22, 0.6), E(0.3, -0.05, 0.0, 0.18, 0.22, 0.3), E(-0.3, -0.05, 0.0, 0.18, 0.22, 0.3)], 32, 0.7), M.hide);
    JB.add(CK.sculpt([E(0, 0.04, 0.8, 0.25, 0.06, 0.6)], 16, 0.5), M.mouth);
    [-1, 1].forEach(function (s) {
      for (var t = 0; t < 6; t++) { var tz = 0.45 + t * 0.19, tx = s * (0.3 - t * 0.028); JB.add(CK.tube([[tx, 0.02, tz], [tx, 0.14, tz - 0.02], [tx * 0.97, 0.22 + (t > 3 ? 0.04 : 0), tz + 0.02]], 0.045, 0.004, { seg: 4, rad: 6 }), M.bone); }
      // lower lip: gum line and pale infralabial scales along the jaw margin
      JB.add(CK.tube([[s * 0.31, 0.0, 0.38], [s * 0.28, 0.01, 0.9], [s * 0.18, 0.0, 1.5]], 0.04, 0.03, { seg: 10, rad: 6, flat: 0.6 }), M.mouth);
      for (var lb = 0; lb < 9; lb++) { var lz = 0.35 + lb * 0.14, lx = s * (0.345 - Math.pow(lb / 8, 1.5) * 0.17); JB.add(scute(0.06, 0.028, 0.075, 0.12), lb & 1 ? M.belly : M.hide, lx, -0.04, lz, 0, 0, -s * 1.7); }
    });
    JB.done();
    var crest = new THREE.Group(); head.add(crest);
    var horns = [];
    // horns are standalone (breakable) meshes, not batched: they need their own white vertex-colour attribute or the
    // vertexColors material renders them pitch black (the "black blades" behind the eyes)
    function horn(pts, r0, m) { var hg = CK.tube(pts, r0, r0 * 0.08, { seg: 18, rad: 9, pow: 0.9 }), hp = hg.attributes.position, hc = new Float32Array(hp.count * 3);
      for (var q = 0; q < hp.count; q++) { var u = Math.min(1, Math.floor(q / 10) / 18), tn = 0.62 + 0.38 * Math.pow(u, 0.7); hc[q * 3] = tn; hc[q * 3 + 1] = tn * 0.97; hc[q * 3 + 2] = tn * 0.92; }   // darker horn root -> pale tip
      hg.setAttribute('color', new THREE.BufferAttribute(hc, 3));
      var h = new THREE.Mesh(hg, m || M.bone); h.castShadow = true; crest.add(h); horns.push(h); return h; }
    for (i = 0; i < 5; i++) { var hx = (i - 2) * 0.2, L2 = 1 - Math.abs(i - 2) * 0.16; horn([[hx, 0.5, 0.5], [hx * 1.2, 0.85, -0.1], [hx * 1.45, 1.0 * L2 + 0.05, -0.85 * L2], [hx * 1.7, 0.95 * L2 + 0.05, -1.65 * L2]], 0.16 - Math.abs(i - 2) * 0.02); }
    [-1, 1].forEach(function (s) { horn([[s * 0.55, 0.15, 0.35], [s * 0.85, 0.22, -0.15], [s * 1.15, 0.2, -0.7], [s * 1.28, 0.05, -1.05]], 0.15); });
    var crestFin = new THREE.Group(); crest.add(crestFin);
    (function () { var fs = new THREE.Shape(); fs.moveTo(0, 0); fs.quadraticCurveTo(0.55, 0.3, 1.5, 0.55); fs.quadraticCurveTo(1.1, 0.25, 1.5, 0.05); fs.quadraticCurveTo(0.8, -0.05, 0, -0.12); fs.closePath(); var fg = new THREE.ExtrudeGeometry(fs, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1, curveSegments: 10 }); fg.translate(0, 0, -0.02); fg.rotateY(PI / 2); fg.deleteAttribute('uv'); fg.computeVertexNormals(); var FB = new CK.Batch(crestFin); FB.add(fg, M.plate, 0, 0.72, 0.25, -0.25, 0, 0); FB.add(new THREE.SphereGeometry(1, 10, 6), M.seam, 0, 0.82, -0.25, -0.5, 0, 0, [0.05, 0.04, 0.55]); FB.done(); })();
    var cHead = col(head, 0, 0.05, 0.7, 1.0, 'head'); col(head, 0, -0.05, 1.7, 0.62, 'head');

    // wing-arms (front "legs" when folded): muscled upper arm and forearm, knuckle claws, three long finger bones
    var wings = [-1, 1].map(function (s) {
      var sh = new THREE.Group(); sh.position.set(s * 1.45, 0.45, 2.1); bodyP.add(sh);
      var AB = new CK.Batch(sh);
      // upper wing-arm: deltoid cap, biceps in front, a heavy triceps behind, bony elbow
      AB.add(CK.sculpt([C([0, 0, 0], [0, -2.5, 0], 0.42, 0.28), E(0, -0.95, 0.18, 0.36, 0.85, 0.32), E(0, -1.05, -0.18, 0.38, 0.95, 0.34), E(s * 0.08, -0.15, 0, 0.58, 0.55, 0.58), E(s * 0.2, -0.45, 0, 0.3, 0.5, 0.42), E(0, -2.45, -0.06, 0.34, 0.36, 0.38)], 30, 0.75), M.hide);
      for (var k = 0; k < 5; k++) for (var q = 0; q < 2; q++) AB.add(limbScute(0.2 - k * 0.015, 0.09, 0.27 - k * 0.02, 0.45, s), q || (k & 1) ? M.hide : M.plate, s * (0.45 - k * 0.03), -0.05 - k * 0.4 - q * 0.2, 0.15 - q * 0.3 + (k & 1) * 0.08, 0, q ? -0.2 : 0.2, s * 0.25);
      AB.done();
      var el = new THREE.Group(); el.position.y = -2.5; sh.add(el);
      var EB = new CK.Batch(el);
      EB.add(CK.sculpt([C([0, 0.05, 0], [0, -3.1, 0], 0.35, 0.2), E(0, -0.7, 0.06, 0.34, 0.75, 0.3), E(0, -3.05, 0, 0.24, 0.24, 0.24)], 30, 0.7), M.hide);
      EB.add(CK.tube([[0, 0.1, -0.05], [0, 0.45, -0.25], [0, 0.7, -0.6]], 0.17, 0.02, { seg: 8, rad: 7 }), M.bone);
      [0, 1, 2, 3, 4].forEach(function (k) { EB.add(limbScute(0.16 - k * 0.012, 0.08, 0.24 - k * 0.018, 0.45, s), M.plate, s * (0.32 - k * 0.025), -0.35 - k * 0.42, 0.06 * (k & 1), 0, 0, s * 0.15); });
      EB.done();
      var hand = new THREE.Group(); hand.rotation.order = 'YXZ'; bodyP.add(hand);
      var KB = new CK.Batch(hand);
      KB.add(CK.sculpt([E(0, 0, 0, 0.3, 0.26, 0.34), E(0, -0.15, 0.12, 0.26, 0.15, 0.26)], 20, 0.6), M.hide);
      [-0.35, 0, 0.35].forEach(function (a) { claw(KB, [Math.sin(a) * 0.2, -0.18, Math.cos(a) * 0.2 + 0.05], [Math.sin(a) * 0.4, -0.3, 1], 0.55, 0.09); });
      var fingers = [3.4, 2.9, 2.3].map(function (L, k) {
        var f = new THREE.Group(); f.rotation.z = s * (0.2 + k * 0.42); f.rotation.x = -0.15 * k; hand.add(f);
        var FB2 = new CK.Batch(f); FB2.add(CK.tube([[0, 0, 0], [s * 0.06, L * 0.35, 0], [s * 0.05, L * 0.7, 0], [0, L, 0]], 0.13, 0.035, { seg: 12, rad: 8 }), M.hide);
        FB2.add(CK.sculpt([E(0, 0.02, 0, 0.16, 0.16, 0.16), E(s * 0.04, L * 0.48, 0, 0.1, 0.13, 0.1)], 14, 0.5), M.hide); FB2.done();
        var tip = new THREE.Object3D(); tip.position.y = L; f.add(tip); return { g: f, tip: tip, L: L };
      });
      // membrane: a 6-spoke grid rebuilt from bone positions each frame (scalloped trailing edge, billow between fingers)
      var NS = 6, NC = 5 * 4 + 1, mg = new THREE.BufferGeometry(), mIdx = [];
      mg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NC * (NS + 1) * 3), 3));
      for (var c2 = 0; c2 < NC - 1; c2++) for (var r2 = 0; r2 < NS; r2++) { var a0 = c2 * (NS + 1) + r2, b0 = a0 + NS + 1; mIdx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
      mg.setIndex(mIdx); CK.white(mg);
      var memb = new THREE.Mesh(mg, M.mem); memb.castShadow = true; memb.frustumCulled = false; bodyP.add(memb);
      var w = { s: s, sh: sh, el: el, hand: hand, fingers: fingers, memb: memb, E: new V3(), T: new V3(), plant: new V3(), from: new V3(), to: new V3(), stepT: 1, spread: 0, torn: false, NS: NS, NC: NC };
      w.cWrist = col(hand, 0, 0.6, 0, 1.0, s < 0 ? 'wingR' : 'wingL'); w.cElbow = col(el, 0, 0, 0, 0.9, s < 0 ? 'wingR' : 'wingL');
      return w;
    });
    // hind legs: heavy thighs with armour, digitigrade shins, three-toed feet with hooked claws
    var legs = [-1, 1].map(function (s) {
      var hp = new THREE.Group(); hp.position.set(s * 1.15, -0.35, -0.7); bodyP.add(hp);
      var LB = new CK.Batch(hp);
      // thigh: femur core, quadriceps sweep in front, hamstring mass behind, outer vastus bulge, knee cap
      LB.add(CK.sculpt([C([0, 0.15, 0], [0, -2.0, 0], 0.7, 0.42), E(0, -0.55, 0.26, 0.62, 1.05, 0.52, 0.12, 0, 0), E(s * 0.08, -0.5, -0.3, 0.58, 1.0, 0.5, -0.1, 0, 0), E(s * 0.3, -0.9, 0.05, 0.36, 0.75, 0.45, 0, 0, -s * 0.12),
        E(0, -1.35, 0.2, 0.42, 0.6, 0.38), E(0, -1.98, 0.08, 0.44, 0.42, 0.46), E(0, -1.95, 0.36, 0.22, 0.2, 0.16)], 32, 0.75), M.hide);
      for (var k = 0; k < 5; k++) for (var q = 0; q < 2; q++) LB.add(limbScute(0.24 - k * 0.02, 0.1, 0.32 - k * 0.025, 0.45, s), q || (k & 1) ? M.hide : M.plate, s * (0.76 - k * 0.04), 0.05 - k * 0.34 - q * 0.17, 0.2 - q * 0.36 + (k & 1) * 0.1, 0, q ? -0.25 : 0.2, s * 0.2);
      LB.done();
      var kn = new THREE.Group(); kn.position.y = -2.0; hp.add(kn);
      var SB = new CK.Batch(kn);
      // shin: calf muscle bellies high at the back tapering into a tendon cord and a bony ankle
      SB.add(CK.sculpt([C([0, 0, 0], [0, -1.75, 0], 0.4, 0.25), E(0, -0.42, -0.2, 0.4, 0.66, 0.4), E(s * 0.12, -0.3, -0.05, 0.3, 0.5, 0.32), C([0, -0.8, -0.3], [0, -1.6, -0.2], 0.12, 0.09), E(0, -1.72, 0, 0.29, 0.22, 0.3)], 28, 0.7), M.hide);
      for (var k2 = 0; k2 < 4; k2++) SB.add(limbScute(0.17, 0.08, 0.22, 0.45, s), M.plate, s * (0.34 - k2 * 0.03), -0.35 - k2 * 0.3, 0.12 - k2 * 0.03, 0, 0.15, s * 0.15);
      SB.add(CK.tube([[0, -0.05, 0.25], [0, -0.35, 0.42], [0, -0.75, 0.38]], 0.12, 0.02, { seg: 6, rad: 6, flat: 0.5 }), M.plate);
      SB.done();
      var foot = new THREE.Group(); root.add(foot);
      var FB3 = new CK.Batch(foot);
      FB3.add(CK.sculpt([E(0, 0.22, 0.3, 0.42, 0.22, 0.62), E(0, 0.45, -0.05, 0.32, 0.3, 0.32), C([-0.25, 0.17, 0.6], [-0.42, 0.12, 1.1], 0.15, 0.11), C([0, 0.18, 0.7], [0, 0.13, 1.25], 0.16, 0.12), C([0.25, 0.17, 0.6], [0.42, 0.12, 1.1], 0.15, 0.11), C([0, 0.2, -0.15], [0, 0.12, -0.5], 0.13, 0.09)], 26, 0.6), M.hide);
      [[-0.43, 1.12, -0.35], [0, 1.27, 0], [0.43, 1.12, 0.35]].forEach(function (t) { claw(FB3, [t[0], 0.16, t[1]], [Math.sin(t[2]) * 0.5, -0.2, 1], 0.5, 0.1, M.dark); });
      claw(FB3, [0, 0.12, -0.5], [0, -0.3, -1], 0.3, 0.07, M.dark);
      FB3.done();
      var L = { s: s, hp: hp, kn: kn, foot: foot, plant: new V3(), from: new V3(), to: new V3(), stepT: 1 };
      L.cKnee = col(kn, 0, 0, 0, 0.75, 'leg');
      return L;
    });
    // tail: tapered overlapping segments with plates, glands and lateral spurs, ending in a serrated bone blade
    function tailSeg(B, r, i) {
      B.add(CK.sculpt([C([0, 0, 0.42], [0, 0, -1.08], r * 1.02, r * 0.9), E(0, 0.2 * r, -0.3, r * 0.75, r * 0.6, 0.75)], 18, 0.3), M.hide, 0, 0, 0, 0, 0, 0, [1, 0.9, 1]);
      [-1, 1].forEach(function (s) { B.add(scute(0.13 * (r + 0.3), 0.06, 0.2 * (r + 0.3) + 0.05, 0.35), M.hide, s * r * 0.86, r * 0.42, -0.2, 0, 0, -s * 0.9); });
      B.add(scute(0.46 * r, 0.1 * r + 0.05, 0.6, 0.3), M.plate, 0, 0.86 * r, -0.4, -0.05, 0, 0);
      if (i % 2 === 1) [-1, 1].forEach(function (s) { B.add(CK.tube([[s * r * 0.8, 0.1 * r, -0.3], [s * (r + 0.25), 0.15 * r, -0.65], [s * (r + 0.35), 0.1 * r, -0.95]], 0.09 * (r + 0.3), 0.01, { seg: 6, rad: 6, flat: 0.5 }), M.bone); });
      else gland(B, 0, r * 0.95, -0.05, 0.14, 0.12);
    }
    function bladeGeo() { var b = new THREE.Shape(); b.moveTo(0, 0.25); b.quadraticCurveTo(0.55, 0.0, 0.62, -0.9); for (var q = 0; q < 4; q++) { b.lineTo(0.5 - q * 0.1, -1.0 - q * 0.22); b.lineTo(0.52 - q * 0.11, -1.12 - q * 0.22); } b.quadraticCurveTo(0.2, -2.0, 0, -2.3); b.quadraticCurveTo(-0.2, -2.0, -0.4, -1.8); for (q = 0; q < 4; q++) { b.lineTo(-0.52 + q * 0.03, -1.5 + q * 0.22); b.lineTo(-0.45 + q * 0.03, -1.6 + q * 0.22); } b.quadraticCurveTo(-0.55, 0.0, 0, 0.25);
      var g = new THREE.ExtrudeGeometry(b, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2, curveSegments: 8 }); g.translate(0, 0, -0.03); g.rotateX(PI / 2); g.deleteAttribute('uv'); g.computeVertexNormals(); return g; }
    var tail = [], tp = bodyP, tailTip;
    for (i = 0; i < 11; i++) {
      var tg = new THREE.Group(); tg.position.set(0, i ? 0 : 0.15, i ? -0.95 : -2.2); tg.rotation.order = 'YXZ'; tp.add(tg);
      var r = 0.75 - i * 0.05, TS = new CK.Batch(tg); tailSeg(TS, r, i); TS.done();
      if (i % 2 === 1 || i === 10) col(tg, 0, 0, -0.45, Math.max(0.45, r + 0.1), 'tail');
      tail.push(tg); tp = tg;
    }
    tailTip = new THREE.Group(); tailTip.position.z = -0.9; tp.add(tailTip);
    var BB = new CK.Batch(tailTip); BB.add(bladeGeo(), M.bone, 0, 0, -0.1); BB.add(CK.tube([[0, 0, 0.1], [0, 0, -0.5]], 0.25, 0.12, { seg: 2, rad: 10 }), M.hide); BB.add(new THREE.SphereGeometry(1, 10, 6), M.seam, 0, 0.09, -0.9, 0, 0, 0, [0.04, 0.03, 0.75]); BB.done();
    col(tailTip, 0, 0, -0.6, 0.6, 'tail');
    var tailCut = 6;   // segments from here on fall off when the tail is severed

    /* skinning: the neck and tail segments become one skinned mesh per material. The bones ARE the existing segment
       groups (the rig code is untouched), weights blend across every joint so the neck and tail bend as one continuous
       body instead of a stack of rigid sleeves, and ~40 draw calls (plus their shadow passes) collapse into ~12.
       The severable tail end is hosted under tail[tailCut], so hiding that group still hides it. */
    var SKM = [];
    function skinMat(m) { for (var i = 0; i < SKM.length; i++) if (SKM[i][0] === m) return SKM[i][1]; var c = m.clone(); c.skinning = true; c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.extensions = m.extensions; c.emissive = m.emissive; c.color = m.color; SKM.push([m, c]); return c; }
    function smooth(a, b, x) { var f = Math.max(0, Math.min(1, (x - a) / (b - a))); return f * f * (3 - 2 * f); }
    function skinChain(bones, hosts, R) {
      root.updateMatrixWorld(true);
      var sk = new THREE.Skeleton(bones), hostInv = new THREE.Matrix4(), v = new V3();
      hosts.forEach(function (hs) {
        var host = hs.host, byMat = new Map(); hostInv.copy(host.matrixWorld).invert();
        hs.idx.forEach(function (bi) {
          bones[bi].children.slice().forEach(function (o) {
            if (!o.isMesh) return;
            if (!byMat.has(o.material)) byMat.set(o.material, []);
            byMat.get(o.material).push({ g: o.geometry, M: new THREE.Matrix4().multiplyMatrices(hostInv, o.matrixWorld), bi: bi });
            bones[bi].remove(o);
          });
        });
        byMat.forEach(function (list, m) {
          var g = CK.merge(list), n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), off = 0;
          list.forEach(function (e) {
            var P = e.g.attributes.position, cnt = P.count, b = bones[e.bi], par = e.bi > 0 && bones[e.bi - 1] === b.parent, nx = bones[e.bi + 1] && bones[e.bi + 1].parent === b ? bones[e.bi + 1].position : null;
            var up = par ? b.position.clone().normalize().negate() : null, cd = nx ? nx.clone().normalize() : null, cd0 = nx ? nx.dot(cd) : 0;
            for (var i = 0; i < cnt; i++) {
              v.fromBufferAttribute(P, i);   // batch meshes sit at identity, so this is bone-local
              var wp = up ? 0.5 * smooth(-R, R, v.dot(up)) : 0, wc = cd ? 0.5 * smooth(-R, R, v.dot(cd) - cd0) : 0, k = (off + i) * 4;
              si[k] = e.bi; sw[k] = 1 - wp - wc; si[k + 1] = par ? e.bi - 1 : e.bi; sw[k + 1] = wp; si[k + 2] = cd ? e.bi + 1 : e.bi; sw[k + 2] = wc;
            }
            off += cnt; e.g.dispose();
          });
          g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
          var sm = new THREE.SkinnedMesh(g, skinMat(m)); sm.castShadow = true; sm.receiveShadow = true; sm.frustumCulled = false; host.add(sm); sm.bind(sk, host.matrixWorld);
        });
      });
    }
    skinChain(neck, [{ host: bodyP, idx: [0, 1, 2, 3] }], 0.3);
    skinChain(tail, [{ host: bodyP, idx: [0, 1, 2, 3, 4, 5] }, { host: tail[tailCut], idx: [6, 7, 8, 9, 10] }], 0.32);
    // everything else that is static per rig group (torso, head, jaw, wing arms, hands, finger bones, legs, feet) becomes
    // rigid skinned meshes too (one per material). Kept separate: the live membranes, the breakable crest horns/fin
    // (own groups) and the severable tail blade (under tail[10]).
    (function () {
      var bb = [bodyP, head, jaw]; wings.forEach(function (w) { bb.push(w.sh, w.el, w.hand); w.fingers.forEach(function (f) { bb.push(f.g); }); }); legs.forEach(function (l) { bb.push(l.hp, l.kn, l.foot); });
      CK.skinRig(root, bb, function (o) { return o.material === M.mem; }, 1.4).forEach(function (p) { SKM.push(p); });
      root.children.forEach(function (o) { if (o.isSkinnedMesh) o.receiveShadow = true; });
    })();
    // shut eyelids (blinks, sleep, death): one small mesh riding the head bone, hidden while the eyes are open
    var lidShut = new THREE.Mesh(CK.merge(eyeShut.map(function (g) { return { g: g, M: new THREE.Matrix4() }; })), M.hide); lidShut.visible = false; head.add(lidShut);
    var blinkT = 3, blinkOn = 0;

    // wounds pool
    var woundMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.7, 0.35), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.35 });
    var woundRing = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 1.6, 0.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.0, side: THREE.DoubleSide });

    /* ---------------------------------------------------------------- state */
    var X = {
      root: root, pos: new V3(40, 0, -60), yaw: 0, vel: new V3(), hp: CFG.hp, maxHp: CFG.hp, state: 'roam', st: 0, alive: true, cols: cols, wounds: [],
      parts: { head: { hp: 300, broken: false, mult: 1.3, label: 'crest' }, wingL: { hp: 220, broken: false, mult: 1.0, label: 'left wing' }, wingR: { hp: 220, broken: false, mult: 1.0, label: 'right wing' }, tail: { hp: 360, broken: false, mult: 1.0, label: 'tail' }, body: { mult: 0.9 }, neck: { mult: 1.05 }, leg: { mult: 0.85 } },
      enraged: false, enrageT: 0, enragedOnce: false, fled: 0, spotted: false, atk: null, cool: 1.5, stagger: 0, staggerMax: 200, ko: 0, koMax: 260, flinchT: 0, carves: 0, maxCarves: 3, sleepBonus: false,
      woundDmg: {}, wp: new V3(), onEvent: null, lastSeen: 0, waypoint: new V3(), speed: 0, lockPt: new V3(), heal: 0, hitFlash: 0, inTempest: false, wasHit: 0
    };
    var tmp = new V3(), tmp2 = new V3(), tmp3 = new V3(), Mx = new THREE.Matrix4(), inv = new THREE.Matrix4();
    function ev(n, d) { if (X.onEvent) X.onEvent(n, d); }

    X.reset = function (x, z) {
      DW.findLand(x, z, X.pos); X.pos.y = Math.max(DW.height(x, z), DW.WATER - 2); X.hp = X.maxHp; X.state = 'roam'; X.st = 0; X.alive = true; X.enraged = false; X.enragedOnce = false; X.fled = 0; X.spotted = false; X.atk = null; X.carves = 0; X.stagger = 0; X.ko = 0; X.heal = 0;
      Object.keys(X.parts).forEach(function (k) { var p = X.parts[k]; if (p.hp != null) { p.broken = false; p.hp = { head: 300, wingL: 220, wingR: 220, tail: 360 }[k]; } });
      X.woundDmg = {}; X.wounds.forEach(function (w) { w.mesh.parent.remove(w.mesh); }); X.wounds.length = 0;
      horns.forEach(function (h) { h.visible = true; }); crestFin.visible = true; wings.forEach(function (w) { w.torn = false; });
      for (var k = tailCut; k < tail.length; k++) tail[k].visible = true; tailTip.visible = true;
      if (X.cutTail) { scene.remove(X.cutTail); X.cutTail = null; }
      root.rotation.set(0, 0, 0); bodyP.rotation.set(0, 0, 0); bodyP.position.y = 3.0;
      plantAll();
    };
    function plantAll() {
      root.position.copy(X.pos); root.rotation.y = X.yaw; root.updateMatrixWorld(true);
      legs.forEach(function (L) { L.plant.set(L.s * 1.35, 0, -0.5).applyMatrix4(root.matrixWorld); L.plant.y = DW.height(L.plant.x, L.plant.z); L.stepT = 1; });
      wings.forEach(function (w) { w.plant.set(w.s * 2.6, 0, 2.6).applyMatrix4(root.matrixWorld); w.plant.y = DW.height(w.plant.x, w.plant.z); w.stepT = 1; });
    }

    /* ---------------------------------------------------------------- hits */
    function segSphere(a, b, c, r) {
      var abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z, l2 = abx * abx + aby * aby + abz * abz;
      var t = l2 > 0 ? ((c.x - a.x) * abx + (c.y - a.y) * aby + (c.z - a.z) * abz) / l2 : 0; t = Math.max(0, Math.min(1, t));
      var px = a.x + abx * t - c.x, py = a.y + aby * t - c.y, pz = a.z + abz * t - c.z;
      return px * px + py * py + pz * pz <= r * r ? t : -1;
    }
    X.updateCols = function () { root.updateMatrixWorld(true); cols.forEach(function (c) { c.obj.getWorldPosition(c.wp); c.on = c.obj.parent.visible !== false && isVisible(c.obj); }); X.wounds.forEach(function (w) { w.mesh.getWorldPosition(w.pos); }); };
    function isVisible(o) { while (o) { if (o.visible === false) return false; o = o.parent; } return true; }
    X.hitSegment = function (a, b, rad, skip) {
      if (!X.alive && X.state !== 'dead') return null;
      var best = null, bt = 2;
      for (var k = 0; k < X.wounds.length; k++) { var w = X.wounds[k], t = segSphere(a, b, w.pos, 0.6 + rad); if (t >= 0 && t < bt && !(skip && skip['w' + w.id])) { bt = t; best = { c: w.c, wound: w }; } }
      if (best) { best.point = new V3().lerpVectors(a, b, bt); if (skip) skip['w' + best.wound.id] = true; return best; }
      for (k = 0; k < cols.length; k++) { var c = cols[k]; if (!c.on || (skip && skip[c.id])) continue; t = segSphere(a, b, c.wp, c.r + rad); if (t >= 0 && t < bt) { bt = t; best = { c: c }; } }
      if (best) best.point = new V3().lerpVectors(a, b, bt);
      return best;
    };
    X.nearestWound = function (p, maxD) { var best = null, bd = maxD || 6; X.wounds.forEach(function (w) { var d = w.pos.distanceTo(p); if (d < bd) { bd = d; best = w; } }); return best; };
    X.sphereNear = function (p, r) { for (var k = 0; k < cols.length; k++) { var c = cols[k]; if (c.on && c.wp.distanceTo(p) < c.r + r) return c; } return null; };
    /* apply damage from a hit. returns {dmg, wound, crit, part} */
    X.damage = function (hit, base, kind) {
      if (X.state === 'dead') return null;
      var part = X.parts[hit.c.part] || X.parts.body, dmg = base * part.mult, wound = !!hit.wound, crit = false;
      if (wound) { dmg *= kind === 'focus' ? 3 : 1.6; crit = true; }
      if (X.state === 'sleep' && !X.sleepBonus) { dmg *= 2; X.sleepBonus = true; ev('sleepHit'); }
      dmg = Math.round(dmg);
      X.hp = Math.max(0, X.hp - dmg); X.hitFlash = 1; X.wasHit = 4;
      if (part.hp != null && !part.broken) { part.hp -= dmg; if (part.hp <= 0) breakPart(hit.c.part); }
      // wounds open where a part keeps getting hit
      var wk = hit.c.part; X.woundDmg[wk] = (X.woundDmg[wk] || 0) + dmg;
      if (!wound && X.woundDmg[wk] > 90 && X.wounds.length < 4 && hit.point) { X.woundDmg[wk] = 0; openWound(hit.c, hit.point); }
      if (wound && kind === 'focus') { closeWound(hit.wound); X.stagger += 80; ev('popped'); }
      X.stagger += dmg; if (hit.c.part === 'head') X.ko += dmg * (kind === 'charged3' || kind === 'charged2' ? 1.6 : 1);
      if (X.state === 'sleep' || X.state === 'nest') { X.state = 'roar'; X.st = 0; }
      else if (X.state === 'roam') { X.state = 'roar'; X.st = 0; }
      if (X.ko >= X.koMax && canFlinch()) { X.ko = 0; X.koMax *= 1.35; setState('topple'); ev('topple'); }
      else if (X.stagger >= X.staggerMax && canFlinch()) { X.stagger = 0; X.staggerMax *= 1.25; setState('flinch'); }
      if (X.hp <= 0) die();
      return { dmg: dmg, wound: wound, crit: crit, part: hit.c.part };
    };
    function canFlinch() { return X.state !== 'topple' && X.state !== 'dead' && X.state !== 'roar'; }
    function openWound(c, point) {
      var m = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 20), woundMat.clone()), ring = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.06, 6, 20), woundRing.clone());
      m.add(ring); var local = c.obj.worldToLocal(point.clone()); if (local.lengthSq() < 1e-4) local.set(0, 1, 0); local.setLength(c.r * 0.88); m.position.copy(local); c.obj.add(m);
      var w = { id: Math.random().toString(36).slice(2, 7), c: c, mesh: m, ring: ring, pos: new V3(), t: 0 }; X.wounds.push(w); ev('wound', w);
    }
    function closeWound(w) { var i2 = X.wounds.indexOf(w); if (i2 >= 0) X.wounds.splice(i2, 1); w.mesh.parent.remove(w.mesh); }
    function breakPart(k) {
      var p = X.parts[k]; p.broken = true;
      if (k === 'head') { horns.forEach(function (h, i3) { if (i3 % 2 === 0 || i3 >= 5) h.visible = false; }); crestFin.visible = false; }
      if (k === 'wingL' || k === 'wingR') wings[k === 'wingR' ? 0 : 1].torn = true;
      if (k === 'tail') {
        tail[tailCut].updateMatrixWorld(true);
        var piece = new THREE.Group(); tail[tailCut].getWorldPosition(piece.position); piece.position.y = DW.height(piece.position.x, piece.position.z) + 0.6; piece.rotation.y = X.yaw + 0.4;
        for (var q = 0; q < 4; q++) { var pg = new THREE.Group(); pg.position.z = -q * 0.9; piece.add(pg); var PB = new CK.Batch(pg); tailSeg(PB, 0.5 - q * 0.05, q + 7); PB.done(); }
        var bl = new THREE.Group(); bl.position.z = -3.6; piece.add(bl); var PB2 = new CK.Batch(bl); PB2.add(bladeGeo(), M.bone, 0, 0, -0.1); PB2.done();
        scene.add(piece); X.cutTail = piece; X.cutTail.userData.carves = 2;
        for (q = tailCut; q < tail.length; q++) tail[q].visible = false; tailTip.visible = false;
      }
      setState('flinch'); ev('break', { part: k, label: p.label });
    }
    function die() { X.alive = false; X.state = 'dead'; X.st = 0; X.atk = null; X.wounds.slice().forEach(closeWound); ev('dead'); }
    function setState(s) { X.state = s; X.st = 0; X.atk = null; if (s === 'flinch') X.flinchT = 1.1; }

    /* ---------------------------------------------------------------- AI */
    var plr = null;
    function startAttack(name) {
      var A = ATTACKS[name], sp = X.enraged ? 0.78 : 1;
      X.atk = { name: name, A: A, t: 0, wind: A.wind * sp, act: A.act, rec: A.rec * sp, done: false, hit: false, dist: 0, warn: null };
      X.state = 'attack'; X.st = 0;
      var f = tmp.set(Math.sin(X.yaw), 0, Math.cos(X.yaw));
      if (name === 'sweep') X.atk.warn = DW.warn(X.pos.x - f.x * 1, X.pos.z - f.z * 1, 9.5, X.atk.wind, 0xff5a3a, 'ring');
      if (name === 'slam') X.atk.warn = DW.warn(X.pos.x + f.x * 6, X.pos.z + f.z * 6, 6.5, X.atk.wind + 0.05, 0xff5a3a, 'ring');
      if (name === 'charge') X.atk.warn = DW.warn(X.pos.x + f.x * 3, X.pos.z + f.z * 3, 2.8, X.atk.wind, 0xff7a30, 'rect', X.yaw, 38);
      if (name === 'storm') X.atk.warn = DW.warn(X.pos.x, X.pos.z, 4, X.atk.wind, 0xb8a0ff, 'ring');
      if (X.atk.warn) X.atk.warn.auto = true;
      growl(name === 'charge' || name === 'storm' ? 1.2 : 0.6);
    }
    function growl(v) { K.audio.tone(70, 0.6 * v, { type: 'sawtooth', vol: 0.09 * v, slide: 52 }); K.audio.noise(0.6 * v, { vol: 0.08 * v, freq: 420, slide: 160 }); }
    function roarSound() {
      [[95, 62], [142, 90], [63, 44]].forEach(function (f, i) { K.audio.tone(f[0], 1.9, { type: 'sawtooth', vol: 0.12, slide: f[1], attack: 0.12, delay: i * 0.03 }); });
      K.audio.noise(2.0, { vol: 0.28, freq: 900, slide: 200, attack: 0.15 }); K.audio.noise(1.6, { vol: 0.1, type: 'highpass', freq: 2600, attack: 0.1 });
    }
    function facing(p) { return Math.atan2(p.x - X.pos.x, p.z - X.pos.z); }
    function angTo(p) { var d = facing(p) - X.yaw; return Math.atan2(Math.sin(d), Math.cos(d)); }

    X.update = function (dt, io) {
      plr = io.hunter; var t = io.t;
      X.st += dt; X.cool -= dt; X.hitFlash = Math.max(0, X.hitFlash - dt * 5); X.wasHit = Math.max(0, X.wasHit - dt);
      var dp = Math.hypot(plr.pos.x - X.pos.x, plr.pos.z - X.pos.z), tem = io.tempest;
      var want = 0, turn = 2.4, faceY = null;
      if (X.alive) {
        // enrage
        if (!X.enraged && X.state !== 'nest' && X.state !== 'sleep' && X.state !== 'flee' && X.spotted && ((tem && X.enrageT <= 0) || (X.hp < X.maxHp * 0.5 && !X.enragedOnce)) && (X.state === 'hunt')) { X.enraged = true; X.enragedOnce = true; X.enrageT = 55; setState('roar'); X.enrageRoar = true; }
        if (X.enraged) { X.enrageT -= dt; if (X.enrageT <= 0 && !tem) { X.enraged = false; X.enrageT = 25; ev('calm'); } }
        else if (X.enrageT > 0) X.enrageT -= dt;
        // flee when badly hurt
        if (X.fled < 1 && X.hp < X.maxHp * 0.3 && (X.state === 'hunt' || X.state === 'attack' && X.atk && X.atk.t > X.atk.wind + X.atk.act)) { X.fled = 1; X.enraged = false; setState('flee'); ev('flee'); }
      }
      switch (X.state) {
        case 'roam':
          if (X.waypoint.lengthSq() === 0 || Math.hypot(X.waypoint.x - X.pos.x, X.waypoint.z - X.pos.z) < 6 || X.st > 40) { X.st = 0; var a = Math.random() * 6.283, r = 30 + Math.random() * 110; DW.findLand(20 + Math.cos(a) * r, -60 + Math.sin(a) * r, X.waypoint); }
          faceY = facing(X.waypoint); want = Math.abs(angTo(X.waypoint)) < 0.8 ? CFG.speedWalk : 1; turn = 1.2;
          if (dp < CFG.notice || X.wasHit > 0) { setState('roar'); }
          break;
        case 'roar':
          want = 0; faceY = facing(plr.pos); turn = 3;
          if (X.st < dt * 1.5) { ev(X.spotted ? (X.enrageRoar ? 'enrage' : 'roar') : 'spotted'); X.spotted = true; }
          if (X.st > 0.45 && !X.roared) { X.roared = true; roarSound(); io.shake(0.7); if (dp < 13 && plr.state !== 'dodge' && !plr.riding) plr.hurt(0, X.pos, 1); }
          if (X.st > 2.1) { X.roared = false; X.enrageRoar = false; setState('hunt'); X.cool = 0.4; }
          break;
        case 'hunt':
          faceY = facing(plr.pos); var ang = angTo(plr.pos);
          want = Math.abs(ang) < 1.0 ? (dp > 9 ? CFG.speedHunt * (X.enraged ? 1.22 : 1) : 1.5) : 1.2; turn = X.enraged ? 2.8 : 2.1;
          if (plr.state === 'dead') { want = 0; if (X.st > 4) setState('roam'); break; }
          if (dp > CFG.lose) { X.lastSeen += dt; if (X.lastSeen > 6) { X.lastSeen = 0; setState('roam'); } } else X.lastSeen = 0;
          if (X.cool <= 0) {
            var rr = Math.random();
            if (X.enraged && tem && rr < 0.12 && dp < 40) startAttack('storm');
            else if (dp < 8.5) { if (Math.abs(ang) > 1.3) startAttack('sweep'); else if (rr < 0.42) startAttack('bite'); else if (rr < 0.75) startAttack('slam'); else startAttack('sweep'); }
            else if (dp < 14 && Math.abs(ang) < 0.5) startAttack(rr < 0.6 ? 'bite' : 'slam');
            else if (dp > 16 && dp < 48 && Math.abs(ang) < 0.25 && rr < 0.5) startAttack('charge');
          }
          break;
        case 'attack': attack(dt, io, dp); want = X.speed; turn = X.turn; faceY = X.faceY; break;
        case 'flinch': want = 0; if (X.st > X.flinchT) setState('hunt'); break;
        case 'topple': want = 0; if (X.st > 3.6) { setState('hunt'); X.cool = 0.5; } break;
        case 'flee':
          faceY = facing(tmp3.set(DW.NEST.x, 0, DW.NEST.z)); want = 7.8; turn = 1.8;
          if (Math.hypot(DW.NEST.x - X.pos.x, DW.NEST.z - X.pos.z) < 7) { setState('nest'); ev('nest'); }
          break;
        case 'nest':
          want = 0; if (X.st > 2.5) { setState('sleep'); X.sleepBonus = false; ev('sleep'); }
          break;
        case 'sleep':
          want = 0; X.hp = Math.min(X.maxHp * 0.55, X.hp + X.maxHp * 0.01 * dt);
          if (Math.random() < dt * 1.2) DW.fx.spawn(X.lockPt.x, X.lockPt.y + 1, X.lockPt.z, 0.2, 0.8, 0, 0x9ab0ff, 2, 0.35, -0.2, 0.3);
          if (X.hp >= X.maxHp * 0.55 && X.st > 20) { setState('roar'); }
          break;
        case 'dead': want = 0; break;
      }
      // locomotion
      if (faceY != null) X.yaw = K.dampAngle(X.yaw, faceY, turn, dt);
      X.speed = K.damp(X.speed || 0, want, X.state === 'attack' ? 12 : 2.5, dt);
      if (X.state !== 'attack') X.speedNow = X.speed;
      var sp = X.state === 'attack' ? X.atkSpeed || 0 : X.speed;
      var nx = X.pos.x + Math.sin(X.yaw) * sp * dt, nz = X.pos.z + Math.cos(X.yaw) * sp * dt;
      if (DW.inBounds(nx, nz) && DW.slope(nx, nz) < 1.3) { X.pos.x = nx; X.pos.z = nz; } else if (X.state === 'attack' && X.atk && X.atk.name === 'charge') { X.atk.t = Math.max(X.atk.t, X.atk.wind + X.atk.act); }
      X.vel.set(Math.sin(X.yaw) * sp, 0, Math.cos(X.yaw) * sp);
      X.pos.y = K.damp(X.pos.y, Math.max(DW.height(X.pos.x, X.pos.z), DW.WATER - 2.2), 10, dt);
      // keep the hunter out of the body
      if (X.alive && !plr.riding) for (var q = 0; q < 2; q++) { var c = cols[q]; tmp.set(plr.pos.x - c.wp.x, 0, plr.pos.z - c.wp.z); var d = tmp.length(), m = c.r + 0.5; if (d < m && d > 1e-3 && plr.pos.y < c.wp.y + c.r) { plr.pos.x = c.wp.x + tmp.x / d * m; plr.pos.z = c.wp.z + tmp.z / d * m; } }
      if (!X.alive && X.st > 0.1) { /* stay put */ }
      pose(dt, t, io);
      X.updateCols();
      X.lockPt.copy(cHead.wp).lerp(cols[0].wp, 0.6);
      X.inTempest = tem;
      // wounds pulse; visible through the body in Focus Mode
      X.wounds.forEach(function (w) { w.t += dt; var f = io.focus ? 1 : 0.35, p = 0.75 + 0.25 * Math.sin(t * 6 + w.t); w.mesh.material.opacity = f * p; w.mesh.material.depthTest = !io.focus; w.ring.material.opacity = io.focus ? 0.9 * p : 0; w.ring.material.depthTest = !io.focus; w.ring.lookAt(io.camera.position); w.mesh.renderOrder = io.focus ? 20 : 0; });
      // hide glow: seams follow mood
      var seamC = X.state === 'sleep' ? 0.25 : X.enraged ? (tem ? 5.2 : 4) : X.state === 'attack' && X.atk && X.atk.t < X.atk.wind ? 3.6 : 2.0;
      M.seam.emissiveIntensity = K.damp(M.seam.emissiveIntensity, seamC + Math.sin(t * 8) * (X.enraged ? 0.8 : 0.15), 6, dt);
      M.seam.emissive.setHex(X.enraged && tem ? 0xb48cff : X.enraged ? 0x9adcff : 0x3aa4ff);
      M.hide.emissive.setRGB(X.hitFlash * 0.4, X.hitFlash * 0.3, X.hitFlash * 0.3);
      for (var sq = 0; sq < SKM.length; sq++) SKM[sq][1].emissiveIntensity = SKM[sq][0].emissiveIntensity;   // skinned twins follow
      M.eye.emissiveIntensity = X.state === 'sleep' ? 0 : X.enraged ? 2.4 : 0.8;
      blinkT -= dt; if (blinkT <= 0) { blinkOn = 0.16; blinkT = 2.5 + Math.random() * 5; } blinkOn -= dt;
      lidShut.visible = X.state === 'sleep' || !X.alive || blinkOn > 0;
      updSun(io);
      if (X.enraged && tem && Math.random() < dt * 10) { var cc = cols[(Math.random() * cols.length) | 0]; DW.fx.spawn(cc.wp.x + (Math.random() - 0.5) * 2, cc.wp.y + (Math.random() - 0.5) * 2, cc.wp.z + (Math.random() - 0.5) * 2, 0, 2, 0, 0xc8b0ff, 0.35, 0.3, 0, 1); }
    };

    function attack(dt, io, dp) {
      var A = X.atk, t = (A.t += dt), ph = t < A.wind ? 0 : t < A.wind + A.act ? 1 : 2, ta = t - A.wind, dmgMul = X.enraged ? 1.2 : 1;
      X.speed = 0; X.atkSpeed = 0; X.turn = 0; X.faceY = null;
      var f = tmp2.set(Math.sin(X.yaw), 0, Math.cos(X.yaw));
      if (A.name === 'bite') {
        if (ph === 0) { X.faceY = facing(plr.pos); X.turn = 4; }
        if (ph === 1) { X.atkSpeed = 15 * Math.sin(Math.min(1, ta / A.act) * PI) + 4; if (!A.hit && near(cHead, 1.0)) hitPlayer(A.A.dmg * dmgMul, A.A.power); }
        if (ph === 1 && !A.snd) { A.snd = true; K.audio.tone(180, 0.25, { type: 'square', vol: 0.08, slide: 60 }); K.audio.noise(0.2, { vol: 0.12, freq: 1800, slide: 400 }); }
      } else if (A.name === 'sweep') {
        if (ph === 1) { var k = ta / A.act, prevK = (ta - dt) / A.act; X.yaw += (easeIO(Math.min(1, k)) - easeIO(Math.max(0, prevK))) * PI * 2; if (!A.hit) for (var q = 0; q < cols.length; q++) if (cols[q].part === 'tail' && near(cols[q], 1.0)) { hitPlayer(A.A.dmg * dmgMul, A.A.power); break; } if (!A.snd) { A.snd = true; K.audio.noise(0.8, { vol: 0.16, type: 'bandpass', freq: 300, slide: 1400, q: 1.2 }); } }
      } else if (A.name === 'slam') {
        if (ph === 0) { X.faceY = facing(plr.pos); X.turn = 2; }
        if (ph === 1 && !A.done) { A.done = true; var cx = X.pos.x + f.x * 6, cz = X.pos.z + f.z * 6; io.shake(0.9); K.audio.thud(1.4); K.audio.noise(1.2, { vol: 0.25, freq: 500, slide: 60 });
          DW.dust.burst(tmp.set(cx, DW.height(cx, cz) + 0.5, cz), 50, 10, 0x8a7058, 1.2, 1.4, 1, 0.25); DW.fx.burst(tmp, 24, 9, X.enraged ? 0xff4a2a : 0xff8a3a, 0.6, 0.3, 8);
          if (Math.hypot(plr.pos.x - cx, plr.pos.z - cz) < 6.8 && plr.pos.y < DW.ground(plr.pos.x, plr.pos.z) + 1.5) hitPlayer(A.A.dmg * dmgMul, A.A.power, tmp.set(cx, 0, cz)); }
      } else if (A.name === 'charge') {
        if (ph === 0) { X.faceY = facing(plr.pos); X.turn = 1.2; if (Math.random() < dt * 8) DW.dust.spawn(X.pos.x + f.x * 2, X.pos.y + 0.3, X.pos.z + f.z * 2, (Math.random() - 0.5) * 3, 1.5, (Math.random() - 0.5) * 3, 0x8a7058, 0.8, 0.8, 0, 1); }
        if (ph === 1) {
          X.atkSpeed = 18 * (X.enraged ? 1.15 : 1); X.faceY = facing(plr.pos); X.turn = 0.35; A.dist += X.atkSpeed * dt;
          if (!A.hit && (near(cols[0], 0.8) || near(cHead, 0.8))) hitPlayer(A.A.dmg * dmgMul, A.A.power);
          if (A.dist > 40) A.t = A.wind + A.act;
          if (Math.random() < dt * 20) DW.dust.spawn(X.pos.x, X.pos.y + 0.3, X.pos.z, (Math.random() - 0.5) * 4, 2, (Math.random() - 0.5) * 4, 0x8a7058, 1.0, 1.2, 0, 1);
        }
        if (ph === 2) X.atkSpeed = Math.max(0, 12 - (t - A.wind - A.act) * 18);
      } else if (A.name === 'storm') {
        if (ph === 1 && !A.done) { A.done = true; roarSound(); io.shake(0.6); for (var s = 0; s < 4; s++) DW.weather.strike(plr.pos.x + (s ? (Math.random() - 0.5) * 14 : 0), plr.pos.z + (s ? (Math.random() - 0.5) * 14 : 0), 1.1 + s * 0.35); }
      }
      if (t > A.wind + A.act + A.rec) { X.atk = null; X.state = 'hunt'; X.st = 0; X.cool = (0.5 + Math.random() * 0.9) * (X.enraged ? 0.55 : 1); }
    }
    /* wing membranes glow warm when the sun shines through them: track the scene's sun in view space */
    var sunL = null, sunT = 0;
    function updSun(io) {
      if (!sunL && (sunT -= 1) <= 0) { sunT = 120; scene.traverse(function (o) { if (!sunL && o.isDirectionalLight) sunL = o; }); }
      if (!sunL || !io.camera) return;
      var d = SUN.uSunDir.value.copy(sunL.position); if (sunL.target) d.sub(sunL.target.position); d.normalize().transformDirection(io.camera.matrixWorldInverse);
      SUN.uSunCol.value.copy(sunL.color).multiplyScalar(sunL.visible ? sunL.intensity : 0);
    }
    function near(c, extra) { var cy = plr.pos.y + 0.9; return Math.hypot(plr.pos.x - c.wp.x, cy - c.wp.y, plr.pos.z - c.wp.z) < c.r + (extra || 0.5); }
    function hitPlayer(d, power, from) { if (plr.hurt(d, from || X.pos, power)) { X.atk.hit = true; if (X.onPlayerHit) X.onPlayerHit(d); } }
    function easeIO(x) { return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; }
    /* lightning that lands on it hurts and stuns it (lure it into the storm) */
    X.struck = function (x, z, r) {
      if (!X.alive) return false;
      for (var k = 0; k < cols.length; k++) if (Math.hypot(cols[k].wp.x - x, cols[k].wp.z - z) < r + cols[k].r) { var res = X.damage({ c: cols[0], point: cols[0].wp.clone() }, 55, 'storm'); if (X.alive) setState('topple'); return res; }
      return false;
    };

    /* ---------------------------------------------------------------- pose + feet */
    var ma = new V3(), mb = new V3(), mp = new V3(), mc = new V3(), mB = new V3(), mR = new V3(), mF = new V3(), mT = new V3();
    var gait = 0, look = { y: 0, p: 0 }, cur = { by: 3.0, bp: 0, br: 0, jaw: 0, spread: 0, neckP: 0, tailAmp: 0.15, curl: 0 };
    function pose(dt, t, io) {
      var st = X.state, A = X.atk, sp = Math.abs(X.state === 'attack' ? X.atkSpeed || 0 : X.speed);
      var tgt = { by: 3.0, bp: 0, br: 0, jaw: 0.05, spread: 0, neckP: 0, tailAmp: 0.25, curl: 0 };
      var lookAt = plr && (st === 'hunt' || st === 'attack' || st === 'roar') ? plr.pos : null;
      if (st === 'roar') { tgt.bp = -0.22; tgt.by = 3.25; tgt.jaw = X.st > 0.4 && X.st < 1.9 ? 0.9 : 0.1; tgt.spread = X.st > 0.3 && X.st < 1.9 ? 1 : 0; tgt.neckP = -0.3; }
      if (st === 'attack' && A) {
        var ta = A.t - A.wind, ph = A.t < A.wind ? 0 : ta < A.act ? 1 : 2;
        if (A.name === 'bite') { if (ph === 0) { tgt.neckP = -0.5; tgt.by = 2.8; tgt.jaw = 0.25; } else if (ph === 1) { tgt.neckP = 0.35; tgt.jaw = 0.85; tgt.bp = 0.12; } else { tgt.neckP = 0.1; tgt.jaw = 0.1; } }
        if (A.name === 'sweep') { tgt.by = 2.8; tgt.tailAmp = ph === 1 ? 0.05 : 0.45; tgt.curl = ph === 0 ? 0.6 : 0; tgt.br = ph === 1 ? 0.15 : 0; }
        if (A.name === 'slam') { if (ph === 0) { var k = A.t / A.wind; tgt.bp = -0.75 * k; tgt.by = 3.0 + 2.2 * k; tgt.spread = k; tgt.neckP = -0.4; tgt.jaw = 0.6; } else if (ph === 1) { tgt.bp = 0.25; tgt.by = 2.5; tgt.spread = 0.2; } else { tgt.bp = 0.12; tgt.by = 2.7; } }
        if (A.name === 'charge') { tgt.neckP = 0.35; tgt.by = 2.7; tgt.bp = 0.12; tgt.jaw = 0.3; }
        if (A.name === 'storm') { tgt.bp = -0.6; tgt.by = 3.8; tgt.spread = 1; tgt.neckP = -0.8; tgt.jaw = 0.9; }
      }
      if (st === 'flinch') { tgt.bp = -0.2; tgt.br = Math.sin(X.st * 20) * 0.08 * (1 - X.st); tgt.jaw = 0.6; tgt.neckP = -0.3; }
      if (st === 'topple') { tgt.br = 1.25; tgt.by = 1.5; tgt.jaw = 0.4 + Math.sin(X.st * 6) * 0.2; tgt.neckP = 0.3; tgt.spread = 0.3; }
      if (st === 'nest' || st === 'sleep') { tgt.by = 1.35; tgt.neckP = 0.5; tgt.jaw = 0; tgt.tailAmp = 0.04; tgt.curl = 1; }
      if (st === 'dead') { tgt.br = 1.35; tgt.by = 1.25; tgt.jaw = 0.5; tgt.neckP = 0.5; tgt.tailAmp = 0; tgt.spread = 0.2; }
      if (st === 'flee') { tgt.neckP = 0.15; tgt.by = 2.8; }
      ['by', 'bp', 'br', 'jaw', 'spread', 'neckP', 'tailAmp', 'curl'].forEach(function (k) { cur[k] = K.damp(cur[k], tgt[k], k === 'jaw' ? 14 : 7, dt); });
      gait += dt * (0.9 + sp * 0.32);
      // root
      root.position.copy(X.pos); root.rotation.y = X.yaw;
      var gy = DW.height(X.pos.x + Math.sin(X.yaw) * 2.5, X.pos.z + Math.cos(X.yaw) * 2.5), gb = DW.height(X.pos.x - Math.sin(X.yaw) * 2.5, X.pos.z - Math.cos(X.yaw) * 2.5);
      var slopeP = Math.atan2(gb - gy, 5) * 0.7;
      bodyP.position.y = cur.by + Math.sin(gait * 2) * 0.08 * Math.min(1, sp / 4) + Math.sin(t * 1.4) * 0.04;
      bodyP.rotation.set(cur.bp + slopeP, 0, cur.br);
      // neck + head look
      if (lookAt) { var la = angTo(lookAt); look.y = K.damp(look.y, Math.max(-1, Math.min(1, la)), 5, dt); var dy = (lookAt.y + 1) - (X.pos.y + 4.5), dh = Math.hypot(lookAt.x - X.pos.x, lookAt.z - X.pos.z); look.p = K.damp(look.p, Math.max(-0.4, Math.min(0.5, -Math.atan2(dy, dh))), 5, dt); }
      else { look.y = K.damp(look.y, Math.sin(t * 0.3) * 0.3, 2, dt); look.p = K.damp(look.p, 0.1, 2, dt); }
      var curlY = cur.curl * 0.55;
      neck.forEach(function (g, k) { g.rotation.set([-0.42, 0.06, 0.12, 0.16][k] + cur.neckP * 0.3 + look.p * 0.2 + Math.sin(t * 1.3 + k) * 0.02, look.y * 0.22 + curlY, 0); });
      head.rotation.set(0.12 + cur.neckP * 0.25 + look.p * 0.25 + cur.curl * 0.3, look.y * 0.15 + curlY * 0.6, 0);
      jaw.rotation.x = cur.jaw * 0.9;
      // tail: sway + drag through turns + curl around when sleeping
      var swing = Math.sin(t * 1.6) * cur.tailAmp, turnLag = (X.lastYaw != null ? Math.atan2(Math.sin(X.yaw - X.lastYaw), Math.cos(X.yaw - X.lastYaw)) / Math.max(dt, 1e-3) : 0) * 0.04; X.lastYaw = X.yaw;
      tail.forEach(function (g, k) { var kk = k / tail.length; g.rotation.set((k === 0 ? 0.2 : -0.04) - cur.curl * 0.05 + Math.sin(gait * 2 - k * 0.5) * 0.02, Math.sin(t * 1.6 - k * 0.45) * cur.tailAmp * (0.3 + kk) - turnLag * (0.4 + kk) + cur.curl * 0.3, 0); });
      // feet: hind legs and wing-arms step to keep up with the body
      root.updateMatrixWorld(true);
      var stepping = (st !== 'topple' && st !== 'dead' && st !== 'sleep' && st !== 'nest');
      var spreadW = cur.spread;
      legs.forEach(function (L, idx) {
        var ideal = tmp.set(L.s * 1.35, 0, -0.5 + Math.min(1.2, sp * 0.12)).applyMatrix4(root.matrixWorld); ideal.y = DW.height(ideal.x, ideal.z);
        if (!stepping) { ideal.set(L.s * 1.9, 0, -0.2).applyMatrix4(root.matrixWorld); ideal.y = DW.height(ideal.x, ideal.z); L.plant.lerp(ideal, Math.min(1, dt * 3)); L.stepT = 1; }
        stepFoot(L, ideal, dt, sp, idx === 0 ? wings[1] : wings[0], 2.0);
        var footW = L.stepT < 1 ? tmp3.lerpVectors(L.from, L.to, L.stepT) : tmp3.copy(L.plant); if (L.stepT < 1) footW.y += Math.sin(L.stepT * PI) * 0.8;
        L.foot.position.copy(root.worldToLocal(footW.clone())); L.foot.rotation.set(0, 0, 0);
        var ankle = bodyP.worldToLocal(footW.clone().add(tmp2.set(0, 0.55, 0)));
        ik(L.hp, L.kn, 2.0, 1.75, ankle, tmp2.set(L.s * 0.25, 0.1, 1));
      });
      wings.forEach(function (w, idx) {
        var ideal = tmp.set(w.s * 2.7, 0, 2.6 + Math.min(1.6, sp * 0.16)).applyMatrix4(root.matrixWorld); ideal.y = DW.height(ideal.x, ideal.z);
        if (!stepping) { ideal.set(w.s * 2.5, 0, 1.2).applyMatrix4(root.matrixWorld); ideal.y = DW.height(ideal.x, ideal.z); w.plant.lerp(ideal, Math.min(1, dt * 3)); w.stepT = 1; }
        stepFoot(w, ideal, dt, sp, idx === 0 ? legs[1] : legs[0], 2.4);
        var gw = w.stepT < 1 ? tmp3.lerpVectors(w.from, w.to, w.stepT) : tmp3.copy(w.plant); if (w.stepT < 1) gw.y += Math.sin(w.stepT * PI) * 1.0;
        var groundT = bodyP.worldToLocal(gw.clone().add(tmp2.set(0, 0.35, 0)));
        var air = tmp.set(w.s * 5.6, 3.2, 0.8);
        if (w.torn) air.y -= 0.8;
        w.T.copy(groundT).lerp(air, spreadW);
        ik(w.sh, w.el, 2.5, 3.1, w.T, tmp2.set(w.s * 0.4, 1, -0.8).normalize(), w.E);
        // hand: claws down when walking, fingers fanned out when spread
        w.hand.position.copy(w.T);
        w.hand.rotation.set(-0.3 * (1 - spreadW) - 0.2, w.s * (0.5 + spreadW * 0.6), w.s * (-0.4 - spreadW * 0.9));
        w.fingers.forEach(function (fg, k) { fg.g.rotation.z = w.s * ((0.1 + k * 0.18) + spreadW * (0.15 + k * 0.38)) * -1 + w.s * -0.0; fg.g.rotation.x = -0.6 * (1 - spreadW) - 0.12 * k; });
        // membrane
        w.hand.updateMatrixWorld(true); inv.copy(bodyP.matrixWorld).invert();
        // six spokes (base -> tip) taken from the bones; columns interpolate across them with billow and a scalloped edge
        var ft = w.fingers.map(function (fg) { return fg.tip.getWorldPosition(new V3()).applyMatrix4(inv); });
        if (w.torn) { ft[1].lerp(w.T, 0.45); ft[2].lerp(w.T, 0.3); }
        var flank = mF.set(w.s * 1.25, 0.35, -1.3), trail = mT.copy(ft[2]).lerp(flank, 0.5); trail.y -= 0.4 * (1 - spreadW);
        var SP = [[w.T, ft[0]], [w.T, ft[1]], [w.T, ft[2]], [w.E, trail], [w.sh.position, flank], [mB.set(w.s * 1.1, 0.45, 0.2), mR.set(w.s * 0.9, 0.5, -2.2)]];
        var arr = w.memb.geometry.attributes.position.array, NS = w.NS, n = 0;
        for (var c = 0; c < w.NC; c++) {
          var pk = Math.min(4, Math.floor(c / 4)), tt = (c - pk * 4) / 4, A0 = SP[pk], A1 = SP[pk + 1], sw = Math.sin(tt * PI), bill = (pk < 3 ? 0.14 : 0.08) * (1 - 0.45 * spreadW);
          for (var r = 0; r <= NS; r++) {
            var u = r / NS; ma.lerpVectors(A0[0], A0[1], u); mb.lerpVectors(A1[0], A1[1], u); mp.lerpVectors(ma, mb, tt);
            var gap = ma.distanceTo(mb);
            if (r === NS) { mc.lerpVectors(A0[0], A1[0], tt); mp.lerp(mc, 0.16 * sw); }
            mp.y -= gap * bill * sw * Math.sin(u * PI * 0.85 + 0.2);
            arr[n++] = mp.x; arr[n++] = mp.y; arr[n++] = mp.z;
          }
        }
        w.memb.geometry.attributes.position.needsUpdate = true; w.memb.geometry.computeVertexNormals(); w.memb.geometry.computeBoundingSphere();
      });
    }
    function stepFoot(F, ideal, dt, sp, partner, stride) {
      if (F.stepT < 1) { F.stepT = Math.min(1, F.stepT + dt / Math.max(0.22, 0.5 - sp * 0.02)); F.to.lerp(ideal, 0.2); if (F.stepT >= 1) { F.plant.copy(F.to); if (sp > 0.5 || X.state === 'attack') { K.audio.noise(0.2, { vol: Math.min(0.12, 0.25 * Math.max(0.15, 1 - Math.hypot(F.plant.x - plr.pos.x, F.plant.z - plr.pos.z) / 60)), freq: 260, slide: 60 }); } } return; }
      var d = Math.hypot(ideal.x - F.plant.x, ideal.z - F.plant.z);
      if (d > stride * (sp > 9 ? 1.6 : 1) && (!partner || partner.stepT >= 1 || d > stride * 2.2)) { F.from.copy(F.plant); F.to.copy(ideal).add(tmp2.copy(X.vel).multiplyScalar(0.18)); F.to.y = DW.height(F.to.x, F.to.z); F.stepT = 0; }
    }
    X.carvable = function (p) { return !X.alive && X.carves < X.maxCarves && Math.hypot(p.x - X.pos.x, p.z - X.pos.z) < 7; };
    X.tailCarvable = function (p) { return X.cutTail && X.cutTail.userData.carves > 0 && Math.hypot(p.x - X.cutTail.position.x, p.z - X.cutTail.position.z) < 4.5; };
    X.reset(40, -60);
    return X;
  };
})();
