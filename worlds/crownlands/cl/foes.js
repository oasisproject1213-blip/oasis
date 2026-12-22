/* =====================================================================================
   CROWNLANDS · foes. Redfang bandits, the crypt's Hollows, and the Ashen Warden.

   Every foe is a procedural rig (one merged mesh per bone, so ~12 draw calls each) driven by a
   small state machine:  idle -> chase -> windup -> strike -> recover   (+ stagger, collapse, dead)
   Windups are readable on purpose: the weapon glows (red = unblockable, dodge it).
   Only two foes may swing at the knight at once (attack tokens), so crowds stay fair.

   EXPAND: new foe -> TYPES (+ a look in LOOKS). New attack -> ATTACKS and add it to a type.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, CL = window.CL;
  var V3 = THREE.Vector3, PI = Math.PI;
  function ease(t) { return t * t * (3 - 2 * t); }
  function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

  /* attacks. keys: weapon pivot [t, rx, ry]. act = hit window. lunge = [t0, t1, speed] */
  var ATTACKS = {
    slash: { dur: 1.0, keys: [[0, 0.6, -0.2], [0.42, 1.0, -2.0], [0.58, 1.65, 1.2], [1.0, 1.3, 0.6]], act: [0.44, 0.6], range: 2.3, arc: 1.1, mul: 1, power: 1, lunge: [0.38, 0.58, 4.5], cd: 1.4 },
    slash2: { dur: 0.95, keys: [[0, 1.2, 1.0], [0.4, 1.2, 1.8], [0.56, 1.7, -1.3], [0.95, 1.4, -0.8]], act: [0.42, 0.58], range: 2.3, arc: 1.1, mul: 1, power: 1, lunge: [0.36, 0.56, 4.5], cd: 1.4 },
    chop: { dur: 1.35, keys: [[0, 0.6, 0], [0.62, -0.85, 0.1], [0.8, 2.35, 0], [1.35, 2.15, 0]], act: [0.66, 0.82], range: 2.6, arc: 0.7, mul: 1.5, power: 2, lunge: [0.6, 0.8, 5], cd: 2.4 },
    lunge: { dur: 1.1, keys: [[0, 1.2, 0], [0.5, 0.75, 0.2], [0.62, 1.57, 0], [1.1, 1.5, 0]], act: [0.55, 0.78], range: 2.5, arc: 0.6, mul: 1.3, power: 1, lunge: [0.52, 0.76, 13], cd: 2.2, red: true, unblockable: true },
    shoot: { dur: 1.5, keys: [[0, 1.4, 0.3], [1.5, 1.4, 0.3]], shoot: 0.95, cd: 2.2 },
    // the Warden
    sweep: { dur: 1.45, keys: [[0, 1.2, -0.6], [0.6, 1.25, -2.4], [0.82, 1.6, 1.9], [1.45, 1.4, 1.4]], act: [0.62, 0.84], range: 4.6, arc: 1.7, mul: 1, power: 1, lunge: [0.55, 0.8, 4], cd: 1.6 },
    slam: { dur: 1.9, keys: [[0, 0.8, 0], [0.85, -0.95, 0.1], [1.02, 2.4, 0], [1.9, 2.2, 0]], act: [0.88, 1.04], range: 3.6, arc: 0.6, mul: 1.6, power: 2, quake: 7, lunge: [0.85, 1.0, 6], cd: 2.4, red: true },
    combo: { dur: 2.3, keys: [[0, 0.6, -0.4], [0.45, 1.0, -2.1], [0.62, 1.6, 1.4], [0.98, 1.2, 1.9], [1.15, 1.7, -1.4], [1.55, -0.8, 0.1], [1.75, 2.35, 0], [2.3, 2.15, 0]], acts: [[0.46, 0.64], [1.0, 1.17], [1.58, 1.78]], range: 3.8, arc: 1.3, mul: 0.85, power: 1, lunges: [[0.4, 0.62, 5], [0.95, 1.15, 5], [1.55, 1.76, 6]], cd: 2.2 },
    charge: { dur: 1.9, keys: [[0, 1.4, -0.6], [0.7, 1.3, -0.8], [1.5, 1.5, -0.6], [1.9, 1.5, -0.4]], act: [0.7, 1.5], range: 2.4, arc: PI, mul: 1.3, power: 2, dash: [0.7, 1.5, 15], cd: 2.6, red: true, unblockable: true },
    // wolves: a snapping bite and a leaping pounce (the pounce can't be blocked, dodge it)
    bite: { dur: 0.8, keys: [[0, 0, 0]], act: [0.32, 0.46], range: 1.9, arc: 0.9, mul: 1, power: 1, lunge: [0.24, 0.46, 8], cd: 1.1 },
    pounce: { dur: 1.25, keys: [[0, 0, 0]], act: [0.55, 0.85], range: 2.2, arc: 0.8, mul: 1.5, power: 2, dash: [0.5, 0.85, 13], cd: 2.6, red: true, unblockable: true },
    howl: { dur: 1.6, keys: [[0, 0, 0]], howl: 0.5, cd: 4 },
    nova: { dur: 2.2, keys: [[0, 1.0, 0], [1.25, -0.4, 0], [1.4, 2.4, 0], [2.2, 2.2, 0]], nova: 1.4, radius: 7.5, mul: 1.8, cd: 3, red: true }
  };
  var TYPES = {
    cutthroat: { name: 'Redfang Cutthroat', hp: 60, dmg: 11, speed: 4.4, scale: 1.0, weapon: 'sword', look: 'bandit', xp: 32, crowns: [5, 11], poise: 30, attacks: ['slash', 'slash2'], aggro: 20 },
    brute: { name: 'Redfang Brute', hp: 150, dmg: 20, speed: 3.4, scale: 1.2, weapon: 'axe', look: 'brute', xp: 70, crowns: [12, 22], poise: 90, attacks: ['chop', 'slash'], aggro: 18 },
    bowman: { name: 'Redfang Bowman', hp: 45, dmg: 9, speed: 4.2, scale: 1.0, weapon: 'bow', look: 'bowman', xp: 36, crowns: [6, 12], poise: 25, attacks: ['shoot'], ranged: true, aggro: 30 },
    chief: { name: 'Varga Redfang', hp: 460, dmg: 17, speed: 4.9, scale: 1.12, weapon: 'sword', look: 'chief', xp: 320, crowns: [90, 90], poise: 140, attacks: ['slash', 'slash2', 'lunge'], elite: true, aggro: 24 },
    hollow: { name: 'Hollow', hp: 72, dmg: 14, speed: 3.3, scale: 1.0, weapon: 'sword', look: 'hollow', xp: 42, crowns: [4, 10], poise: 40, attacks: ['slash', 'chop'], undead: true, reassemble: true, aggro: 18 },
    gravewarden: { name: 'The Gravewarden', hp: 700, dmg: 22, speed: 3.8, scale: 1.45, weapon: 'axe', look: 'gravewarden', xp: 480, crowns: [140, 140], poise: 220, attacks: ['chop', 'slash', 'lunge'], undead: true, elite: true, aggro: 26 },
    warden: { name: 'The Ashen Warden', hp: 2000, dmg: 26, speed: 4.4, scale: 1.8, weapon: 'greatsword', look: 'warden', xp: 1400, crowns: [400, 400], poise: 420, attacks: ['sweep', 'slam', 'combo', 'charge'], boss: true, aggro: 15 }
  };
  TYPES.wolf = { name: 'Grey Wolf', hp: 48, dmg: 9, speed: 6.4, scale: 1.0, weapon: 'none', look: 'wolf', xp: 26, crowns: [2, 5], poise: 22, attacks: ['bite', 'bite', 'pounce'], aggro: 22, beast: true, night: true, h: 1.0 };
  TYPES.direwolf = { name: 'Dire Wolf', hp: 140, dmg: 15, speed: 6.8, scale: 1.4, weapon: 'none', look: 'direwolf', xp: 80, crowns: [8, 14], poise: 70, attacks: ['bite', 'pounce', 'pounce'], aggro: 26, beast: true, night: true, h: 1.3 };
  TYPES.greymane = { name: 'Old Greymane', hp: 900, dmg: 21, speed: 7.2, scale: 2.0, weapon: 'none', look: 'greymane', xp: 650, crowns: [180, 180], poise: 260, attacks: ['bite', 'pounce', 'pounce', 'howl'], aggro: 24, beast: true, night: true, elite: true, h: 1.8 };
  TYPES.captain = { name: 'Captain Hask', hp: 820, dmg: 21, speed: 5.0, scale: 1.18, weapon: 'axe', look: 'captain', xp: 720, crowns: [220, 220], poise: 220, attacks: ['chop', 'slash', 'lunge', 'slash2'], elite: true, aggro: 24 };
  CL.FOE_TYPES = TYPES;
  var LOOKS = {
    bandit: { skin: 0xb88a6a, tunic: 0x6a4a32, pants: 0x3a3028, boots: 0x2a2018, hood: 0x8a2420, sash: 0xa02a22, metal: 0x8a8a88 },
    brute: { skin: 0xa87a5a, tunic: 0x4a3a2a, pants: 0x2e2a24, boots: 0x22180e, fur: 0x5a4430, sash: 0x8a2420, metal: 0x7a7a78, bald: true, beard: 0x3a2618 },
    bowman: { skin: 0xc8987a, tunic: 0x4a5032, pants: 0x3a3428, boots: 0x2a2018, hood: 0x5a4a30, sash: 0x8a2420, metal: 0x8a8a88, quiver: true },
    chief: { skin: 0xb88a6a, tunic: 0x3a2a22, pants: 0x2a2420, boots: 0x1a120c, fur: 0x6a5a4a, sash: 0xc02a22, metal: 0xa0a4a8, cape: 0x9a1e1a, pauldron: true, hood: 0x5a4a3a },
    hollow: { skin: 0x7a8088, tunic: 0x2e2a30, pants: 0x26242a, boots: 0x1a181e, eyes: 0xb070ff, metal: 0x6a5a4a, ribs: true, rags: 0x3a3440 },
    gravewarden: { skin: 0x6a7078, tunic: 0x1e1a24, pants: 0x1a1820, boots: 0x121016, eyes: 0xc080ff, metal: 0x4a4450, ribs: true, rags: 0x2a2234, horns: 0x4a4450, crown: 0x9a70ff },
    captain: { skin: 0xa87a5a, tunic: 0x2a2a30, pants: 0x221e1c, boots: 0x16100a, fur: 0x8a8278, sash: 0x2a4a8a, metal: 0xb0b4b8, cape: 0x1e2e5a, pauldron: true, plate: 0x6a6e74, beard: 0x5a3a22, bald: true },
    wolf: { fur: 0x6a625a, belly: 0xa89c8a, dark: 0x3a342e, eyes: 0xffb040 },
    direwolf: { fur: 0x3e3a38, belly: 0x6a625a, dark: 0x1e1a18, eyes: 0xff7020 },
    greymane: { fur: 0x9a9a98, belly: 0xc8c4bc, dark: 0x4a4848, eyes: 0x8ad0ff },
    warden: { skin: 0x3a3634, tunic: 0x2a2624, pants: 0x221e1c, boots: 0x161210, eyes: 0xff7a30, metal: 0x5a5654, plate: 0x4e4a48, embers: 0xff6a20, cape: 0x1a1414, horns: 0x2a2624, pauldron: true }
  };

  var mergedMat = null;
  var curTable = {};
  function lookTable(L) {   // which surface each part colour gets: cloth, leather, metal (skin stays smooth)
    var S = CL.S, t = {}, roles = { tunic: S.CLOTH, pants: S.CLOTH, hood: S.CLOTH, sash: S.CLOTH, rags: S.CLOTH, cape: S.CLOTH, boots: S.LEATHER, fur: S.LEATHER, beard: S.LEATHER, metal: S.METAL, plate: S.METAL, horns: S.ROUGH };
    Object.keys(roles).forEach(function (k) { if (L[k] != null && t[L[k]] == null) t[L[k]] = roles[k]; });
    t[0x3a2418] = t[0x4a3020] = t[0x5a3a22] = S.WOOD; t[0x1a1210] = S.LEATHER; t[0x3a3230] = t[0x3a3634] = S.METAL; t[0xc8c0b0] = S.ROUGH;
    return t;
  }
  function part(items, parent, x, y, z) { var m = new THREE.Mesh(CL.surfMerge(items, curTable, 0), mergedMat); m.castShadow = true; m.position.set(x || 0, y || 0, z || 0); parent.add(m); return m; }
  function cyl(rt, rb, h, seg) { var g = new THREE.CylinderGeometry(rt, rb, h, seg || 8); g.translate(0, -h / 2, 0); return g; }
  function boxAt(w, h, d, x, y, z, rx, ry, rz) { return K.xf(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz); }
  function sph(r, x, y, z, sx, sy, sz) { return K.xf(new THREE.SphereGeometry(r, 10, 8), x, y, z, 0, 0, 0, sx || 1, sy || 1, sz || 1); }

  /* a quadruped: torso, neck + head with jaw, four two-part legs, a tail. Same R shape as the humanoid rig so the AI can drive it */
  function buildWolf(scene, T, L) {
    var S = CL.S; curTable = {}; curTable[L.fur] = S.LEATHER; curTable[L.belly] = S.LEATHER; curTable[L.dark] = S.LEATHER;
    var root = new THREE.Group(); root.scale.setScalar(T.scale); scene.add(root);
    var body = new THREE.Group(); body.position.y = 0.62; root.add(body);
    var tor = [{ geo: sph(0.2, 0, 0.02, 0.18, 1.0, 1.08, 1.5), color: L.fur }, { geo: sph(0.17, 0, 0.0, -0.22, 0.95, 0.95, 1.4), color: L.fur }, { geo: sph(0.13, 0, -0.1, 0.0, 1.0, 0.7, 2.4), color: L.belly }];
    for (var r = 0; r < 7; r++) tor.push({ geo: K.xf(new THREE.ConeGeometry(0.05, 0.16, 4), (r % 3 - 1) * 0.06, 0.2 - Math.abs(r % 3 - 1) * 0.03, 0.3 - r * 0.07, -1.2, 0, 0), color: L.dark });   // hackles
    part(tor, body);
    var chest = new THREE.Group(); chest.position.set(0, 0.06, 0.38); body.add(chest);
    var neck = new THREE.Group(); neck.position.set(0, 0.05, 0.05); chest.add(neck); neck.rotation.x = -0.5;
    part([{ geo: K.xf(new THREE.CylinderGeometry(0.1, 0.14, 0.32, 9), 0, 0.12, 0.04, 0.5, 0, 0), color: L.fur }, { geo: sph(0.13, 0, 0.0, -0.02, 1.15, 1.0, 1.0), color: L.fur }], neck);
    var head = new THREE.Group(); head.position.set(0, 0.26, 0.12); neck.add(head);
    var hd = [{ geo: sph(0.12, 0, 0, 0, 1.0, 0.9, 1.05), color: L.fur }, { geo: K.xf(new THREE.CylinderGeometry(0.045, 0.085, 0.24, 8), 0, -0.03, 0.17, Math.PI / 2 + 0.15, 0, 0), color: L.fur }, { geo: sph(0.028, 0, -0.005, 0.3), color: 0x141210 }];
    [-1, 1].forEach(function (sd) { hd.push({ geo: K.xf(new THREE.ConeGeometry(0.045, 0.12, 4), sd * 0.065, 0.12, -0.03, -0.25, 0, sd * 0.2), color: L.dark }, { geo: sph(0.018, sd * 0.055, 0.035, 0.09), color: L.eyes, emissive: 1 }); });
    part(hd, head);
    var jaw = new THREE.Group(); jaw.position.set(0, -0.07, 0.07); head.add(jaw);
    part([{ geo: K.xf(new THREE.BoxGeometry(0.08, 0.03, 0.2), 0, -0.01, 0.1), color: L.belly }, { geo: K.xf(new THREE.ConeGeometry(0.008, 0.03, 4), 0.025, 0.015, 0.17), color: 0xeae4d8 }, { geo: K.xf(new THREE.ConeGeometry(0.008, 0.03, 4), -0.025, 0.015, 0.17), color: 0xeae4d8 }], jaw);
    var tail = new THREE.Group(); tail.position.set(0, 0.08, -0.48); body.add(tail);
    part([{ geo: K.xf(new THREE.ConeGeometry(0.075, 0.5, 7), 0, 0, -0.22, -Math.PI / 2, 0, 0), color: L.fur }, { geo: K.xf(new THREE.ConeGeometry(0.04, 0.12, 6), 0, 0, -0.46, -Math.PI / 2, 0, 0), color: L.dark }], tail);
    function leg(x, z, front) {
      var hp = new THREE.Group(); hp.position.set(x, -0.04, z); body.add(hp);
      part([{ geo: cyl(front ? 0.065 : 0.085, 0.045, 0.3), color: L.fur }], hp);
      var kn = new THREE.Group(); kn.position.y = -0.3; hp.add(kn);
      part([{ geo: cyl(0.04, 0.032, 0.28), color: L.fur }, { geo: K.xf(new THREE.BoxGeometry(0.07, 0.04, 0.1), 0, -0.29, 0.03), color: L.dark }], kn);
      kn.rotation.x = front ? -0.15 : 0.4; hp.rotation.x = front ? 0.1 : -0.35;
      return { hp: hp, kn: kn, front: front };
    }
    var legs = [leg(0.11, 0.3, true), leg(-0.11, 0.3, true), leg(0.11, -0.3, false), leg(-0.11, -0.3, false)];
    var wmat = { emissive: new THREE.Color() };
    var dummy = new THREE.Group(); body.add(dummy);
    var nop = { sh: dummy, el: dummy };
    return { root: root, body: body, chest: chest, head: head, neck: neck, jaw: jaw, tail: tail, legs: legs, wolf: true, cape: null, armL: nop, armR: nop, legL: legs[2], legR: legs[3], wp: dummy, wmat: wmat };
  }

  function buildRig(scene, type) {
    var T = TYPES[type], L = LOOKS[T.look]; curTable = lookTable(L);
    if (T.beast) return buildWolf(scene, T, L);
    var root = new THREE.Group(); root.scale.setScalar(T.scale); scene.add(root);
    var body = new THREE.Group(); body.position.y = 0.95; root.add(body);
    var chest = new THREE.Group(); chest.position.y = 0.08; body.add(chest);
    var head = new THREE.Group(); head.position.y = 0.6; chest.add(head);
    var E = function (c) { return { geo: null, color: c, emissive: 1 }; };
    // pelvis + skirt
    var pel = [{ geo: sph(0.17, 0, 0, 0, 1.15, 0.7, 0.9), color: L.pants }, { geo: K.xf(new THREE.TorusGeometry(0.17, 0.03, 6, 14), 0, 0.03, 0, PI / 2), color: L.sash || L.tunic }];
    if (L.rags || L.cape) pel.push({ geo: K.xf(new THREE.CylinderGeometry(0.18, 0.27, 0.42, 9, 1, true), 0, -0.2, 0), color: L.rags || L.tunic });
    else pel.push({ geo: K.xf(new THREE.CylinderGeometry(0.18, 0.23, 0.3, 9, 1, true), 0, -0.12, 0), color: L.tunic });
    if (L.plate) pel.push({ geo: boxAt(0.36, 0.26, 0.06, 0, -0.12, 0.14, -0.15), color: L.plate }, { geo: boxAt(0.36, 0.26, 0.06, 0, -0.12, -0.14, 0.15), color: L.plate });
    part(pel, body);
    // torso
    var tor = [{ geo: K.xf(new THREE.CylinderGeometry(0.2, 0.16, 0.5, 10), 0, 0.27, 0, 0, 0, 0, 1.1, 1, 0.8), color: L.ribs ? L.skin : L.tunic }];
    if (L.ribs) { for (var r = 0; r < 4; r++) tor.push({ geo: K.xf(new THREE.TorusGeometry(0.17 - r * 0.01, 0.014, 4, 12, PI), 0, 0.42 - r * 0.07, 0.02, 0, 0, PI, 1, 1, 0.9), color: 0xc8c0b0 }); tor.push({ geo: boxAt(0.32, 0.18, 0.2, 0, 0.12, 0, 0, 0, 0.1), color: L.rags }); }
    if (L.plate) { tor.push({ geo: K.xf(new THREE.SphereGeometry(0.24, 12, 8, 0, PI * 2, 0, PI * 0.62), 0, 0.3, 0.01, 0, 0, 0, 1.1, 1.12, 0.88), color: L.plate }); for (var e = 0; e < 4; e++) tor.push({ geo: boxAt(0.012, 0.16, 0.01, -0.1 + e * 0.065, 0.28 + (e % 2) * 0.05, 0.2, 0, 0, (e - 1.5) * 0.3), color: L.embers, emissive: 1 }); }
    else if (!L.ribs) tor.push({ geo: boxAt(0.26, 0.04, 0.3, 0, 0.12, 0, 0, 0, 0.5), color: L.sash });
    if (L.fur) tor.push({ geo: K.xf(new THREE.TorusGeometry(0.2, 0.09, 6, 12), 0, 0.52, 0, PI / 2, 0, 0, 1, 1, 0.8), color: L.fur });
    if (L.pauldron) [-1, 1].forEach(function (s) { tor.push({ geo: K.xf(new THREE.SphereGeometry(0.15, 10, 8, 0, PI * 2, 0, PI * 0.55), s * 0.28, 0.52, 0, 0, 0, -s * 0.5, 1.2, 1, 1.1), color: L.plate || L.metal }); });
    if (L.quiver) tor.push({ geo: K.xf(new THREE.CylinderGeometry(0.07, 0.06, 0.55, 8), 0.1, 0.32, -0.2, 0.3, 0, -0.3), color: 0x5a3a22 }, { geo: K.xf(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 8), 0.16, 0.6, -0.27, 0.3, 0, -0.3), color: 0xd8d0c0 });
    part(tor, chest);
    var cape = null;
    if (L.cape) { var cg = new THREE.PlaneGeometry(0.5, 0.9, 2, 4); cg.translate(0, -0.45, 0); cape = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: L.cape, roughness: 0.9, side: THREE.DoubleSide })); cape.position.set(0, 0.55, -0.2); cape.castShadow = true; chest.add(cape); }
    // head
    var hd = [{ geo: K.xf(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 8), 0, 0.02, 0), color: L.skin }, { geo: sph(0.115, 0, 0.15, 0.01, 0.95, 1.08, 1), color: L.skin }];
    if (L.hood) hd.push({ geo: K.xf(new THREE.SphereGeometry(0.14, 12, 8, 0, PI * 2, 0, PI * 0.6), 0, 0.16, -0.015, -0.2, 0, 0, 1, 1.1, 1.05), color: L.hood }, { geo: K.xf(new THREE.ConeGeometry(0.06, 0.16, 6), 0, 0.22, -0.13, -1.9), color: L.hood });
    if (T.look === 'bandit' || T.look === 'chief') hd.push({ geo: boxAt(0.2, 0.08, 0.06, 0, 0.1, 0.09), color: L.sash });   // face scarf
    if (L.beard) hd.push({ geo: boxAt(0.16, 0.12, 0.08, 0, 0.07, 0.08), color: L.beard });
    if (L.eyes) { [-1, 1].forEach(function (s) { hd.push({ geo: sph(0.018, s * 0.04, 0.17, 0.105), color: L.eyes, emissive: 1 }); }); hd.push({ geo: boxAt(0.14, 0.06, 0.04, 0, 0.07, 0.085), color: 0x2a2428 }); }
    if (T.look === 'warden') { hd.push({ geo: K.xf(new THREE.CylinderGeometry(0.135, 0.145, 0.32, 12), 0, 0.15, 0), color: L.plate }, { geo: boxAt(0.18, 0.025, 0.02, 0, 0.18, 0.138), color: L.eyes, emissive: 1 }); }
    if (L.horns) [-1, 1].forEach(function (s) { hd.push({ geo: K.xf(new THREE.ConeGeometry(0.035, 0.32, 6), s * 0.15, 0.32, -0.02, 0, 0, -s * 0.7), color: L.horns }); });
    if (L.crown) for (var cn = 0; cn < 5; cn++) { var ca = cn / 5 * PI * 2; hd.push({ geo: K.xf(new THREE.ConeGeometry(0.02, 0.12, 4), Math.sin(ca) * 0.11, 0.3, Math.cos(ca) * 0.11), color: L.crown, emissive: 1 }); }
    part(hd, head);
    function arm(s) {
      var sh = new THREE.Group(); sh.position.set(s * 0.27, 0.5, 0); sh.rotation.order = 'YXZ'; chest.add(sh);
      var up = [{ geo: cyl(0.065, 0.055, 0.29), color: L.ribs ? L.skin : L.tunic }];
      if (L.plate) up.push({ geo: K.xf(new THREE.CylinderGeometry(0.075, 0.07, 0.18, 8), 0, -0.12, 0), color: L.plate });
      part(up, sh);
      var el = new THREE.Group(); el.position.y = -0.29; sh.add(el);
      part([{ geo: cyl(0.055, 0.045, 0.26), color: L.ribs || L.plate ? L.skin : L.skin }, { geo: K.xf(new THREE.CylinderGeometry(0.065, 0.055, 0.14, 8), 0, -0.15, 0), color: L.plate || L.boots }, { geo: sph(0.05, 0, -0.3, 0), color: L.plate ? L.plate : L.skin }], el);
      return { sh: sh, el: el };
    }
    function leg(s) {
      var hp = new THREE.Group(); hp.position.set(s * 0.1, -0.04, 0); body.add(hp);
      part([{ geo: cyl(0.09, 0.07, 0.44), color: L.pants }].concat(L.plate ? [{ geo: K.xf(new THREE.CylinderGeometry(0.1, 0.085, 0.24, 8), 0, -0.16, 0.01), color: L.plate }] : []), hp);
      var kn = new THREE.Group(); kn.position.y = -0.44; hp.add(kn);
      part([{ geo: cyl(0.07, 0.06, 0.43), color: L.ribs ? L.skin : L.pants }, { geo: K.xf(new THREE.CylinderGeometry(0.078, 0.07, 0.22, 8), 0, -0.3, 0), color: L.boots }, { geo: boxAt(0.11, 0.08, 0.26, 0, -0.45, 0.05), color: L.boots }], kn);
      return { hp: hp, kn: kn };
    }
    var R = { root: root, body: body, chest: chest, head: head, cape: cape, armL: arm(1), armR: arm(-1), legL: leg(1), legR: leg(-1) };
    // weapon on a pivot at the right shoulder (own material so the windup can glow)
    var wmat = CL.surface(K.mergedMaterial({ roughness: 0.45, metalness: 0.6, glow: 2.5 }), { attr: true, local: true, scale: 3.5, bump: 0.02 }); wmat.emissive = new THREE.Color(0x000000);
    var wp = new THREE.Group(); wp.position.set(-0.27, 0.5, 0); wp.rotation.order = 'YXZ'; chest.add(wp);
    var w = [], wc = L.metal;
    if (T.weapon === 'sword') w.push({ geo: K.xf(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 6), 0, 0.6, 0), color: 0x3a2418 }, { geo: boxAt(0.2, 0.03, 0.04, 0, 0.69, 0), color: wc }, { geo: boxAt(0.06, 0.8, 0.014, 0, 1.1, 0), color: wc });
    if (T.weapon === 'axe') w.push({ geo: K.xf(new THREE.CylinderGeometry(0.025, 0.028, 1.1, 6), 0, 0.95, 0), color: 0x4a3020 }, { geo: K.xf(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 12, 1, false, 0, PI), 0, 1.35, -0.02, 0, 0, PI / 2), color: wc }, { geo: boxAt(0.05, 0.12, 0.08, 0, 1.38, 0), color: wc });
    if (T.weapon === 'greatsword') w.push({ geo: K.xf(new THREE.CylinderGeometry(0.028, 0.028, 0.34, 6), 0, 0.62, 0), color: 0x1a1210 }, { geo: boxAt(0.36, 0.05, 0.07, 0, 0.8, 0), color: 0x3a3230 }, { geo: boxAt(0.12, 1.5, 0.025, 0, 1.58, 0), color: 0x3a3634 }, { geo: boxAt(0.02, 1.4, 0.03, 0.05, 1.56, 0), color: 0xff6a20, emissive: 1 }, { geo: boxAt(0.02, 1.4, 0.03, -0.05, 1.56, 0), color: 0xff6a20, emissive: 1 });
    var weapon = w.length ? new THREE.Mesh(CL.surfMerge(w, curTable, CL.S.METAL), wmat) : null; if (weapon) { weapon.castShadow = true; wp.add(weapon); }
    R.wp = wp; R.wmat = wmat;
    if (T.weapon === 'bow') {
      var bow = new THREE.Group(); bow.position.set(0, -0.3, 0.05); R.armL.el.add(bow);
      var bc = new THREE.TorusGeometry(0.55, 0.018, 5, 18, PI * 0.8); bc.rotateZ(PI * 0.6);
      var bm = new THREE.Mesh(K.merge([{ geo: K.xf(bc, 0, 0, 0, PI / 2, 0, 0), color: 0x5a3a22 }, { geo: boxAt(0.005, 0.005, 1.05, 0.3, 0, 0), color: 0xe8e0d0 }]), wmat); bm.rotation.set(0, 0, 0); bow.add(bm); bm.rotation.y = PI / 2; bm.rotation.x = PI / 2;
      R.bow = bow;
    } else if (T.look === 'bandit' || T.look === 'chief') {
      part([{ geo: K.xf(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 14), 0, 0, 0, PI / 2), color: 0x5a3a22 }, { geo: K.xf(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 8), 0, 0, 0.03, PI / 2), color: L.metal }], R.armL.el, 0.06, -0.24, 0.06).rotation.y = PI / 2;
    }
    return R;
  }

  function howlSfx(sc) { var f0 = 520 / Math.sqrt(sc || 1); K.audio.tone(f0, 1.6, { type: 'sine', vol: 0.05, slide: f0 * 1.35 }); K.audio.tone(f0 * 1.5, 1.3, { type: 'triangle', vol: 0.02, slide: f0 * 1.2, delay: 0.25 }); }

  /* ---------------------------------------------------------------- a foe */
  var nextId = 1;
  function Foe(scene, type, x, z, opts) {
    var T = TYPES[type], R = buildRig(scene, type), S = T.scale;
    var f = {
      id: nextId++, type: type, T: T, name: (opts && opts.name) || T.name, R: R, pos: new V3(x, CL.ground(x, z), z), home: new V3(x, 0, z), yaw: Math.random() * 6.28, vel: new V3(),
      r: (T.beast ? 0.5 : 0.45) * S, h: (T.h || 1.8 * S), scale: S, hp: T.hp, maxHp: T.hp, poise: T.poise, alive: true, boss: !!T.boss, elite: !!T.elite || !!T.boss, state: 'idle', st0: 0, t: Math.random() * 10,
      aggro: false, cd: 1 + Math.random(), atk: null, token: false, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: 0, phase: 0, deadT: 0, respawn: 0, rose: false, phase2: false, wanderT: 0, wander: null, lastHitT: 0, dormant: false
    };
    f.pos.y = CL.ground(x, z); R.root.position.copy(f.pos);
    var tmp = new V3();
    var aPose = { rx: 0.6, ry: -0.2 };
    f.stagger = function (t, from) {
      if (!f.alive || f.state === 'dead' || f.state === 'collapse') return;
      endAttack(); f.state = 'stagger'; f.st0 = 0; f.stagT = t * (f.boss ? 0.6 : 1);
      if (from) { tmp.set(f.pos.x - from.x, 0, f.pos.z - from.z).normalize(); f.vel.copy(tmp).multiplyScalar(f.boss ? 1.5 : 4); }
      f.aggro = true;
    };
    /* damage. returns { dmg, crit, killed, collapsed, broke } */
    f.hurt = function (dmg, kind, from, poiseDmg) {
      if (!f.alive) return null;
      f.aggro = true; f.lastHitT = f.t;
      if (f.dormant) { f.dormant = false; f.state = 'intro'; f.st0 = 0; }
      var res = { dmg: 0, crit: false, killed: false, collapsed: false, broke: false };
      if (f.state === 'collapse') { res.dmg = Math.round(dmg); f.hp = 0; die(); res.killed = true; return res; }
      if (T.undead && kind === 'fire') dmg *= 2;
      var back = Math.abs(wrap(Math.atan2(from.x - f.pos.x, from.z - f.pos.z) - f.yaw)) > 2.2;
      if (back && !f.boss) { dmg *= 1.5; res.crit = true; }
      if (f.state === 'stagger') { dmg *= 1.25; }
      if (f.state === 'windup' && kind !== 'whirl') { dmg *= 1.15; }   // interrupt bonus
      dmg = Math.round(dmg * (0.92 + Math.random() * 0.16)); res.dmg = dmg;
      f.hp -= dmg;
      if (f.hp <= 0) {
        if (T.reassemble && !f.rose && kind !== 'fire' && kind !== 'heavy' && Math.random() < 0.55) { f.hp = 1; endAttack(); f.state = 'collapse'; f.st0 = 0; res.collapsed = true; return res; }
        f.hp = 0; die(); res.killed = true; return res;
      }
      f.poise -= poiseDmg || 10;
      if (f.poise <= 0) { f.poise = T.poise; f.stagger(f.boss ? 1.3 : 1.1, from); res.broke = true; }
      else if (!f.elite && (f.state === 'idle' || f.state === 'chase' || f.state === 'recover')) { f.state = 'flinch'; f.st0 = 0; tmp.set(f.pos.x - from.x, 0, f.pos.z - from.z).normalize(); f.vel.copy(tmp).multiplyScalar(2.5); }
      if (f.boss && !f.phase2 && f.hp < f.maxHp * 0.5) { f.phase2 = true; res.phase2 = true; }
      return res;
    };
    function die() { endAttack(); f.alive = false; f.state = 'dead'; f.st0 = 0; f.deadT = 0; }
    function endAttack() { if (f.token) { CL.foeTokens = Math.max(0, CL.foeTokens - 1); f.token = false; } f.atk = null; R.wmat.emissive.setHex(0); }
    f.reset = function (full) {
      endAttack(); f.alive = true; f.hp = f.maxHp; f.poise = T.poise; f.state = 'idle'; f.aggro = false; f.rose = false; f.phase2 = false; f.st0 = 0; f.deadT = 0;
      if (full) { f.pos.set(f.home.x, CL.ground(f.home.x, f.home.z), f.home.z); }
      R.root.visible = true; R.body.rotation.set(0, 0, 0); R.body.position.y = 0.95; R.root.position.copy(f.pos);
    };
    f.free = function () { endAttack(); };

    function startAttack(name) {
      var A = ATTACKS[name]; f.atk = { name: name, A: A, t: 0, hit: false, hits: {}, shot: false, novaed: false, quaked: false }; f.state = 'attack'; f.st0 = 0;
      if (A.red) R.wmat.emissive.setRGB(1.0, 0.12, 0.05); else R.wmat.emissive.setRGB(0.5, 0.42, 0.3);
      if (f.boss) K.audio.tone(70, 0.6, { type: 'sawtooth', vol: 0.05, slide: 50 });
    }
    function pick() {
      var list = T.attacks.slice();
      if (f.boss && f.phase2) list.push('nova', 'combo');
      return list[Math.floor(Math.random() * list.length)];
    }

    /* per frame: io = { knight, dt, foes, onEvent, shake, arrows } */
    f.update = function (dt, io) {
      var kn = io.knight; f.t += dt; f.st0 += dt; f.cd -= dt;
      var dx = kn.pos.x - f.pos.x, dz = kn.pos.z - f.pos.z, dist = Math.hypot(dx, dz), toK = Math.atan2(dx, dz);
      var near = dist < 120;
      R.root.visible = near && (f.state !== 'gone');
      if (!near && f.state !== 'dead') { return; }
      var nightK = T.night && CL.sky ? CL.sky.night : 0, want = 0, face = null, spd = T.speed * (f.phase2 ? 1.2 : 1) * (1 + nightK * 0.2), kAlive = kn.state !== 'dead';
      var homeD = Math.hypot(f.pos.x - f.home.x, f.pos.z - f.home.z), leash = f.boss ? 26 : f.elite ? 34 : 40;
      if (f.state === 'dead') {
        f.deadT += dt; f.vel.multiplyScalar(Math.exp(-5 * dt));
        if (f.deadT > 7) { R.root.position.y -= dt * 0.4; if (f.deadT > 10) { R.root.visible = false; f.state = 'gone'; } }
        animate(dt, 0); if (f.deadT <= 7) R.root.position.copy(f.pos); return;
      }
      if (f.state === 'gone') return;
      if (f.dormant) { animate(dt, 0); if (kAlive && dist < 13) { f.dormant = false; f.state = 'intro'; f.st0 = 0; if (io.onEvent) io.onEvent('wake', f); } R.root.position.copy(f.pos); R.root.rotation.y = f.yaw; return; }
      if (f.state === 'intro') { face = toK; if (f.st0 > 2.6) { f.state = 'chase'; f.aggro = true; f.cd = 0.6; } }
      else if (f.state === 'collapse') { f.vel.multiplyScalar(Math.exp(-6 * dt)); if (f.st0 > 4.2) { f.rose = true; f.hp = Math.round(f.maxHp * 0.5); f.state = 'chase'; f.cd = 1; if (io.onEvent) io.onEvent('rise', f); } }
      else if (f.state === 'stagger') { f.vel.multiplyScalar(Math.exp(-5 * dt)); if (f.st0 > f.stagT) { f.state = 'chase'; f.cd = Math.max(f.cd, 0.4); } }
      else if (f.state === 'flinch') { f.vel.multiplyScalar(Math.exp(-8 * dt)); if (f.st0 > 0.32) f.state = 'chase'; }
      else if (f.state === 'attack') {
        var a = f.atk, A = a.A; a.t += dt;
        if (a.t < (A.act ? A.act[0] : A.acts ? A.acts[0][0] : A.shoot || A.nova || 0.5) - 0.05) face = K.lerpAngle(f.yaw, toK, 1) ;
        var lunges = A.lunges || (A.lunge ? [A.lunge] : []), lv = 0;
        lunges.forEach(function (l) { if (a.t > l[0] && a.t < l[1]) lv = l[2]; });
        if (lv && dist - kn.R0 < 1.3 && !A.dash) lv *= 0.2;
        if (A.dash && a.t > A.dash[0] && a.t < A.dash[1]) lv = A.dash[2];
        if (lv) { f.vel.x = Math.sin(f.yaw) * lv; f.vel.z = Math.cos(f.yaw) * lv; if (A.dash && Math.random() < 0.6) CL.dust.spawn(f.pos.x, f.pos.y + 0.2, f.pos.z, (Math.random() - 0.5) * 2, 0.8, (Math.random() - 0.5) * 2, 0x6a5a4a, 0.8, 0.8, 0, 2); }
        else { f.vel.x *= Math.exp(-10 * dt); f.vel.z *= Math.exp(-10 * dt); }
        var wins = A.acts || (A.act ? [A.act] : []);
        for (var wi = 0; wi < wins.length; wi++) {
          var W = wins[wi];
          if (a.t > W[0] && a.t < W[1] && !a.hits[wi]) {
            var reach = A.range * (f.boss ? 1 : 1) + kn.R0, ang = Math.abs(wrap(toK - f.yaw));
            if (dist < reach && ang < A.arc && Math.abs(kn.pos.y - f.pos.y) < 2.5) {
              a.hits[wi] = true;
              var res = kn.hurt(T.dmg * A.mul, f.pos, A.power, { unblockable: A.unblockable, foe: f });
              if (io.onEvent) io.onEvent('struck', f, res);
              if (res === 'parry') { f.stagger(f.boss ? 1.2 : 1.6, kn.pos); return; }
              if (res === 'block' && !f.elite) { f.vel.set(-Math.sin(f.yaw) * 2, 0, -Math.cos(f.yaw) * 2); }
            }
          }
        }
        if (A.quake && !a.quaked && a.t > A.act[0] + 0.05) {
          a.quaked = true; var qx = f.pos.x + Math.sin(f.yaw) * 2.6 * S, qz = f.pos.z + Math.cos(f.yaw) * 2.6 * S, qy = CL.height(qx, qz);
          for (var q = 0; q < 40; q++) { var qa = q / 40 * PI * 2; CL.dust.spawn(qx, qy + 0.2, qz, Math.cos(qa) * 9, 0.6, Math.sin(qa) * 9, 0x5a4a40, 0.8, 0.9, 0, 2.2); CL.fx.spawn(qx, qy + 0.3, qz, Math.cos(qa) * 7, 1.5, Math.sin(qa) * 7, 0xff7a30, 0.5, 0.25, 2, 2); }
          K.audio.thud(1.2); if (io.shake) io.shake(0.7);
          if (Math.hypot(kn.pos.x - qx, kn.pos.z - qz) < A.quake && kn.grounded) { var r2 = kn.hurt(T.dmg * 0.8, { x: qx, z: qz }, 2, { unblockable: true, foe: f }); if (io.onEvent) io.onEvent('struck', f, r2); }
        }
        if (A.nova && !a.novaed) {
          if (Math.random() < 0.8) { var na = Math.random() * PI * 2, nr = Math.random() * A.radius; CL.fx.spawn(f.pos.x + Math.cos(na) * nr, f.pos.y + 0.1, f.pos.z + Math.sin(na) * nr, 0, 2, 0, 0xff5a20, 0.6, 0.3, -1, 1); }
          if (a.t > A.nova) {
            a.novaed = true; K.audio.noise(1.2, { vol: 0.3, type: 'lowpass', freq: 1800, slide: 60 }); K.audio.tone(55, 1, { vol: 0.2, slide: 30 }); if (io.shake) io.shake(0.8);
            for (var n = 0; n < 90; n++) { var a2 = n / 90 * PI * 2; CL.fx.spawn(f.pos.x, f.pos.y + 0.5, f.pos.z, Math.cos(a2) * 16, 1 + Math.random() * 3, Math.sin(a2) * 16, Math.random() < 0.5 ? 0xff6a20 : 0xffb040, 0.6, 0.45, 2, 1.5); }
            if (dist < A.radius) { var r3 = kn.hurt(T.dmg * A.mul, f.pos, 2, { unblockable: true, foe: f }); if (io.onEvent) io.onEvent('struck', f, r3); }
          }
        }
        if (A.howl && !a.howled && a.t > A.howl) { a.howled = true; howlSfx(T.scale * 1.3); if (io.onEvent) io.onEvent('howl', f); io.foes.forEach(function (o) { if (o.T.beast && o !== f && o.alive && Math.hypot(o.pos.x - f.pos.x, o.pos.z - f.pos.z) < 40) { o.aggro = true; o.cd = Math.min(o.cd, 0.3); } }); }
        if (A.shoot && !a.shot && a.t > A.shoot) { a.shot = true; if (io.arrows) io.arrows.fire(f, kn); }
        if (a.t >= A.dur) { endAttack(); f.state = 'recover'; f.st0 = 0; f.cd = A.cd * (f.phase2 ? 0.7 : 1) * (0.8 + Math.random() * 0.5); }
      }
      else if (f.state === 'recover') { f.vel.multiplyScalar(Math.exp(-8 * dt)); face = toK; if (f.st0 > (f.boss ? 0.35 : 0.5)) f.state = 'chase'; }
      else {
        // idle / chase / return
        if (!f.aggro && kAlive && dist < T.aggro * (1 + nightK * 0.6) && (dist < T.aggro * 0.5 || T.beast || Math.abs(wrap(toK - f.yaw)) < 1.4)) { f.aggro = true; if (io.onEvent) io.onEvent('aggro', f); if (T.beast) { howlSfx(T.scale); io.foes.forEach(function (o) { if (o !== f && o.group && o.group === f.group && o.alive && Math.hypot(o.pos.x - f.pos.x, o.pos.z - f.pos.z) < 30) o.aggro = true; }); } }
        var kHome = Math.hypot(kn.pos.x - f.home.x, kn.pos.z - f.home.z);
        if (f.aggro && (!kAlive || (f.boss ? kHome > 34 : (kHome > leash && homeD > leash * 0.6) || homeD > leash * 1.6) || (dist > T.aggro * 2.2 && !f.boss))) { f.aggro = false; f.state = 'return'; }
        if (f.state === 'return') {
          face = Math.atan2(f.home.x - f.pos.x, f.home.z - f.pos.z); want = spd * 0.9;
          f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.15 * dt);
          if (homeD < 2) { f.state = 'idle'; f.hp = f.maxHp; if (f.boss && io.onEvent) io.onEvent('reset', f); }
          if (kAlive && dist < T.aggro * 0.6 && kHome < leash * 0.8) { f.aggro = true; f.state = 'chase'; }
        } else if (f.aggro) {
          f.state = 'chase';
          var range = T.ranged ? 16 : ATTACKS[T.attacks[0]].range * 0.85 + kn.R0;
          f.strafeT -= dt; if (f.strafeT <= 0) { f.strafeT = 1.5 + Math.random() * 2; f.strafe = -f.strafe; }
          var canAtk = f.cd <= 0 && (f.elite || CL.foeTokens < 2 || f.token);
          if (T.ranged) {
            face = toK;
            if (dist < 8) { want = -spd * 0.8; } else if (dist > 22) want = spd; else want = 0;
            f.side = f.strafe * 1.6;
            if (canAtk && dist < 30) { startAttack('shoot'); }
          } else if (canAtk && (f.nextAtk || (f.nextAtk = pick())) && (dist < ATTACKS[f.nextAtk].range + kn.R0 + 1.2 || (f.nextAtk === 'charge' && dist > 7 && dist < 22) || (f.nextAtk === 'lunge' && dist < 6.5) || (f.nextAtk === 'nova' && dist < 6) || (f.nextAtk === 'howl' && dist < 18))) {
            var nm = f.nextAtk; f.nextAtk = null;
            if (nm === 'lunge' && dist < 2) nm = T.attacks[0];
            if (!f.elite) { CL.foeTokens++; f.token = true; }
            startAttack(nm); face = toK;
          } else {
            face = toK;
            var hold = f.cd > 0 || (!f.elite && CL.foeTokens >= 2);
            if (hold) { var ring = f.elite ? range * 0.8 : range + 1.4; want = dist > ring + 0.6 ? spd * (f.elite ? 0.8 : 0.7) : dist < ring - 0.6 && !f.elite ? -spd * 0.4 : 0; f.side = f.strafe * (f.boss ? 1.0 : 1.8); }
            else { var rr = f.nextAtk && ATTACKS[f.nextAtk].range ? ATTACKS[f.nextAtk].range + kn.R0 + 0.6 : range; if (f.nextAtk === 'charge') rr = 9; want = dist > rr ? spd : 0; f.side = 0; }
          }
        } else {
          // idle: wander near home, sit by the fire, etc.
          f.wanderT -= dt;
          if (f.wanderT <= 0) { f.wanderT = 4 + Math.random() * 6; var wa = Math.random() * 6.28, wr = Math.random() * 6; f.wander = Math.random() < 0.5 ? null : new V3(f.home.x + Math.cos(wa) * wr, 0, f.home.z + Math.sin(wa) * wr); }
          if (f.wander) { var wdx = f.wander.x - f.pos.x, wdz = f.wander.z - f.pos.z; if (Math.hypot(wdx, wdz) > 0.8) { face = Math.atan2(wdx, wdz); want = 1.3; } else f.wander = null; }
          if (T.undead && !f.wander) face = f.yaw + Math.sin(f.t * 0.7) * 0.01;
        }
      }
      // locomotion
      if (f.state === 'chase' || f.state === 'idle' || f.state === 'return' || f.state === 'intro') {
        if (face != null) f.yaw = K.dampAngle(f.yaw, face, f.boss ? 5 : 8, dt);
        var fx = Math.sin(f.yaw), fz = Math.cos(f.yaw), sx = Math.cos(f.yaw), sz = -Math.sin(f.yaw), side = f.state === 'chase' ? (f.side || 0) : 0;
        if (f.state === 'chase' && face != null) { fx = Math.sin(face); fz = Math.cos(face); sx = Math.cos(face); sz = -Math.sin(face); }
        var tvx = fx * want + sx * side, tvz = fz * want + sz * side;
        f.vel.x += (tvx - f.vel.x) * Math.min(1, 8 * dt); f.vel.z += (tvz - f.vel.z) * Math.min(1, 8 * dt);
      } else if (face != null) f.yaw = K.dampAngle(f.yaw, face, f.boss ? 6 : 10, dt);
      // separation from other foes + the knight
      var foes = io.foes;
      for (var i = 0; i < foes.length; i++) { var o = foes[i]; if (o === f || !o.alive || o.state === 'gone') continue; var ox = f.pos.x - o.pos.x, oz = f.pos.z - o.pos.z, od = Math.hypot(ox, oz), m = f.r + o.r + 0.3; if (od < m && od > 1e-3) { f.pos.x += ox / od * (m - od) * 0.5; f.pos.z += oz / od * (m - od) * 0.5; } }
      if (dist < f.r + kn.R0 + 0.1 && dist > 1e-3 && kn.state !== 'dodge') { var pm = f.r + kn.R0 + 0.1 - dist; f.pos.x -= dx / dist * pm; f.pos.z -= dz / dist * pm; }
      // integrate
      var nx = f.pos.x + f.vel.x * dt, nz = f.pos.z + f.vel.z * dt, g0 = CL.ground(f.pos.x, f.pos.z), g1 = CL.ground(nx, nz), run = Math.hypot(nx - f.pos.x, nz - f.pos.z);
      if (run > 1e-4 && (g1 - g0) / run > 1.1) { nx = f.pos.x; nz = f.pos.z; }
      f.pos.x = nx; f.pos.z = nz; CL.collide(f.pos, f.r);
      f.pos.y = K.damp(f.pos.y, CL.ground(f.pos.x, f.pos.z), 20, dt);
      R.root.position.copy(f.pos); R.root.rotation.y = f.yaw;
      animate(dt, Math.hypot(f.vel.x, f.vel.z));
      if (f.boss && f.phase2 && Math.random() < 0.5) CL.fx.spawn(f.pos.x + (Math.random() - 0.5) * 1.5, f.pos.y + Math.random() * 3, f.pos.z + (Math.random() - 0.5) * 1.5, 0, 1.5, 0, 0xff6a20, 0.8, 0.14, -0.6, 1);
      if (T.undead && Math.random() < dt * 3) CL.fx.spawn(f.pos.x, f.pos.y + f.h * 0.9, f.pos.z, 0, 0.6, 0, 0x9a6aff, 0.8, 0.1, -0.3, 1);
    };

    /* ------------------------------------------------ animation */
    function animate(dt, sp) {
      if (R.wolf) return animateWolf(dt, sp);
      var st = f.state, sc = f.scale;
      f.phase += dt * (sp > 0.2 ? 2.4 + sp / sc * 1.05 : 0);
      var amp = Math.min(1, sp / (4 * sc)), s = Math.sin(f.phase), c = Math.cos(f.phase);
      var bodyY = 0.95 + Math.abs(c) * 0.04 * amp, bodyRx = 0.06 * amp, bodyRz = 0;
      if (T.undead && st !== 'dead' && st !== 'collapse') { bodyRx += 0.18; bodyRz = Math.sin(f.t * 1.3) * 0.06; }
      if (st === 'dead' || st === 'collapse') { var k = Math.min(1, f.st0 / 0.5); bodyRx = st === 'collapse' ? 0.3 : -1.5 * k; bodyY = 0.95 - (st === 'collapse' ? 0.75 : 0.72) * k; if (st === 'collapse' && f.st0 > 3.4) { var up = Math.min(1, (f.st0 - 3.4) / 0.8); bodyY = 0.2 + up * 0.75; bodyRx = 0.3 * (1 - up); } }
      if (st === 'stagger') { bodyRx = -0.35 + Math.sin(f.st0 * 12) * 0.06; bodyRz = Math.sin(f.st0 * 7) * 0.12; }
      if (st === 'flinch') bodyRx = -0.3 * Math.sin(Math.min(1, f.st0 / 0.32) * PI);
      if (f.dormant) { bodyY = 0.55; bodyRx = 0.35; }
      if (st === 'intro') { var ki = Math.min(1, f.st0 / 1.2); bodyY = 0.55 + ki * 0.4; bodyRx = 0.35 * (1 - ki) - (f.st0 > 1.4 && f.st0 < 2.4 ? 0.3 : 0); }
      R.body.position.y = K.damp(R.body.position.y, bodyY, 12, dt);
      R.body.rotation.x = K.damp(R.body.rotation.x, bodyRx, 10, dt); R.body.rotation.z = K.damp(R.body.rotation.z, bodyRz, 10, dt);
      var lL = -s * 0.8 * amp, lR = s * 0.8 * amp, kL = Math.max(0, -c) * amp + 0.05, kR = Math.max(0, c) * amp + 0.05;
      if (st === 'attack') { lL = -0.45; lR = 0.35; kL = 0.5; kR = 0.2; }
      if (f.dormant || (st === 'intro' && f.st0 < 1.2)) { lL = -1.4; lR = 0.2; kL = 1.6; kR = 1.4; }
      if (st === 'collapse' && f.st0 < 3.4) { lL = -1.5; lR = -1.5; kL = kR = 2.2; }
      R.legL.hp.rotation.x = K.damp(R.legL.hp.rotation.x, lL, 16, dt); R.legR.hp.rotation.x = K.damp(R.legR.hp.rotation.x, lR, 16, dt);
      R.legL.kn.rotation.x = K.damp(R.legL.kn.rotation.x, kL, 16, dt); R.legR.kn.rotation.x = K.damp(R.legR.kn.rotation.x, kR, 16, dt);
      var tx = T.ranged ? 1.3 : 0.7 + s * 0.06 * amp, ty = T.ranged ? 0.2 : -0.25, lam = 10;
      if (f.aggro && !T.ranged && st === 'chase') { tx = 1.0; ty = -0.5; }
      if (st === 'attack' && f.atk) {
        var kk = f.atk.A.keys, t = f.atk.t, kf = kk[kk.length - 1];
        for (var i = 0; i < kk.length - 1; i++) if (t < kk[i + 1][0]) { var a = kk[i], b = kk[i + 1], e = ease((t - a[0]) / (b[0] - a[0])); kf = [t, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e]; break; }
        if (t <= kk[0][0]) kf = kk[0];
        tx = kf[1]; ty = kf[2]; lam = 50;
        var A = f.atk.A, nextAct = A.act ? A.act[0] : A.acts ? A.acts[0][0] : A.nova || A.shoot || 0;
        if (t < nextAct) { var g = 0.5 + 0.5 * Math.sin(f.t * 22); if (A.red) R.wmat.emissive.setRGB(1.2 + g, 0.15, 0.05); else R.wmat.emissive.setRGB(0.5 + g * 0.4, 0.42 + g * 0.3, 0.3); } else R.wmat.emissive.setRGB(0, 0, 0);
      }
      if (st === 'dead' || st === 'stagger' || st === 'collapse' || f.dormant) { tx = 2.4; ty = -0.6; }
      if (st === 'intro' && f.st0 > 1.4 && f.st0 < 2.4) { tx = -0.4; ty = 0; }
      aPose.rx = st === 'attack' ? tx : K.damp(aPose.rx, tx, lam, dt); aPose.ry = st === 'attack' ? ty : K.damp(aPose.ry, ty, lam, dt);
      R.wp.rotation.set(aPose.rx, aPose.ry, 0);
      R.armR.sh.rotation.set(aPose.rx + PI - 0.08, aPose.ry, 0); R.armR.el.rotation.x = -0.12;
      if (T.ranged) { var draw = st === 'attack' && f.atk && f.atk.t < f.atk.A.shoot ? Math.min(1, f.atk.t / 0.7) : 0; R.armL.sh.rotation.set(-1.5, 0.15, -0.1); R.armL.el.rotation.x = 0; R.armR.sh.rotation.set(-1.5, -0.3 - draw * 0.2, 0.3 + draw * 0.4); R.armR.el.rotation.x = -1.2 * draw - 0.3; R.wp.visible = false; }
      else { R.armL.sh.rotation.x = K.damp(R.armL.sh.rotation.x, st === 'attack' ? -0.6 : s * 0.5 * amp - (f.aggro ? 0.5 : 0.1), 10, dt); R.armL.sh.rotation.z = 0.15; R.armL.el.rotation.x = K.damp(R.armL.el.rotation.x, f.aggro ? -1.0 : -0.3, 10, dt); }
      R.chest.rotation.y = K.damp(R.chest.rotation.y, st === 'attack' ? -aPose.ry * 0.3 : 0, 14, dt);
      if (R.cape) R.cape.rotation.x = K.damp(R.cape.rotation.x, 0.15 + Math.min(1, sp * 0.12) + Math.sin(f.t * 2.5) * 0.05, 5, dt);
    }
    function animateWolf(dt, sp) {
      var st = f.state, sc = f.scale, run = sp / sc;
      f.phase += dt * (run > 0.2 ? 3 + run * 1.25 : 0);
      var amp = Math.min(1, run / 5), s = Math.sin(f.phase), c = Math.cos(f.phase), gallop = run > 3.5;
      var by = 0.62 + Math.abs(s) * 0.06 * amp, brx = gallop ? s * 0.12 * amp : 0, brz = 0, neckX = -0.5 + (f.aggro ? 0.35 : 0), jaw = f.aggro ? 0.15 + Math.max(0, Math.sin(f.t * 9)) * 0.1 : 0.02, tailX = f.aggro ? 0.2 : -0.5 + Math.sin(f.t * 2) * 0.1;
      if (st === 'attack' && f.atk) {
        var t = f.atk.t, A = f.atk.A;
        if (A.howl) { neckX = -1.3 * Math.min(1, t / 0.4); jaw = 0.4; by = 0.58; brx = -0.2; }
        else { var w0 = A.act[0], k1 = Math.min(1, t / w0); brx = -0.15 * k1; by = 0.62 - 0.12 * k1; neckX = 0.05; jaw = 0.1 + k1 * 0.5;
          if (t > w0) { var k2 = Math.min(1, (t - w0) / 0.15); brx = A.dash ? -0.35 * (1 - k2) + 0.1 : 0.15; by = A.dash && t < A.act[1] ? 0.95 : 0.62; neckX = 0.35; jaw = 0.55 * (1 - k2) + 0.02; } }
      }
      if (st === 'stagger' || st === 'flinch') { brz = Math.sin(f.st0 * 18) * 0.15; brx = 0.2; neckX = -0.1; }
      if (st === 'dead') { var kd = Math.min(1, f.st0 / 0.45); brz = 1.45 * kd; by = 0.62 - 0.38 * kd; neckX = 0.3; jaw = 0.2; tailX = 0; }
      if (st === 'return' || st === 'idle') { if (run < 0.3) { neckX = -0.75 + Math.sin(f.t * 0.6) * 0.15; } }
      R.body.position.y = K.damp(R.body.position.y, by, 14, dt); R.body.rotation.x = K.damp(R.body.rotation.x, brx, 12, dt); R.body.rotation.z = K.damp(R.body.rotation.z, brz, 10, dt);
      R.neck.rotation.x = K.damp(R.neck.rotation.x, neckX, 10, dt); R.jaw.rotation.x = K.damp(R.jaw.rotation.x, jaw, 20, dt);
      R.tail.rotation.x = K.damp(R.tail.rotation.x, tailX, 6, dt); R.tail.rotation.y = Math.sin(f.t * (f.aggro ? 3 : 1.5)) * 0.25;
      R.legs.forEach(function (L2, i) {
        var ph = gallop ? (L2.front ? 0 : 1.2) + (i % 2) * 0.35 : (i === 0 || i === 3 ? 0 : PI), sw = Math.sin(f.phase + ph), cw = Math.cos(f.phase + ph);
        var hx = (L2.front ? 0.1 : -0.35) + sw * 0.55 * amp, kx = (L2.front ? -0.15 : 0.4) + Math.max(0, cw) * 0.7 * amp * (L2.front ? -1 : 1);
        if (st === 'dead') { hx = L2.front ? 0.9 : -0.9; kx = 0.2; }
        if (st === 'attack' && f.atk && f.atk.A.dash && f.atk.t > f.atk.A.act[0] && f.atk.t < f.atk.A.act[1]) { hx = L2.front ? 1.1 : -1.0; kx = 0.1; }
        L2.hp.rotation.x = K.damp(L2.hp.rotation.x, hx, 18, dt); L2.kn.rotation.x = K.damp(L2.kn.rotation.x, kx, 18, dt);
      });
    }
    return f;
  }

  /* ---------------------------------------------------------------- arrows */
  function Arrows(scene) {
    var pool = [], g = K.merge([{ geo: K.xf(new THREE.CylinderGeometry(0.012, 0.012, 0.8, 4), 0, 0, 0, PI / 2), color: 0x6a4a2a }, { geo: K.xf(new THREE.ConeGeometry(0.03, 0.1, 4), 0, 0, 0.44, PI / 2), color: 0x9a9a9a }, { geo: boxAt(0.004, 0.06, 0.14, 0, 0, -0.34), color: 0xe8e0d0 }]);
    var m = K.mergedMaterial({ roughness: 0.7 });
    for (var i = 0; i < 10; i++) { var a = new THREE.Mesh(g, m); a.visible = false; scene.add(a); pool.push({ m: a, on: false, pos: new V3(), vel: new V3(), life: 0, from: null, dmg: 0 }); }
    var tmp = new V3();
    return {
      fire: function (f, kn) {
        var a = null; for (var i = 0; i < pool.length; i++) if (!pool[i].on) { a = pool[i]; break; } if (!a) return;
        a.pos.set(f.pos.x + Math.sin(f.yaw) * 0.5, f.pos.y + 1.45, f.pos.z + Math.cos(f.yaw) * 0.5);
        var tx = kn.pos.x + kn.vel.x * 0.35, tz = kn.pos.z + kn.vel.z * 0.35, ty = kn.pos.y + 1.1, d = Math.hypot(tx - a.pos.x, tz - a.pos.z), sp = 34;
        a.vel.set(tx - a.pos.x, ty - a.pos.y + d * d * 0.5 * 6 / (sp * sp), tz - a.pos.z).normalize().multiplyScalar(sp);
        a.on = true; a.life = 2.5; a.from = f; a.dmg = f.T.dmg; a.m.visible = true;
        K.audio.noise(0.25, { vol: 0.06, type: 'highpass', freq: 2200, slide: 900 });
      },
      update: function (dt, kn, onStruck) {
        pool.forEach(function (a) {
          if (!a.on) return;
          a.vel.y -= 6 * dt; a.pos.addScaledVector(a.vel, dt); a.life -= dt;
          a.m.position.copy(a.pos); a.m.lookAt(tmp.copy(a.pos).add(a.vel));
          var dx = kn.pos.x - a.pos.x, dz = kn.pos.z - a.pos.z, dy = kn.pos.y + 1.0 - a.pos.y;
          if (Math.hypot(dx, dz) < 0.55 && Math.abs(dy) < 1.0 && kn.state !== 'dead') { a.on = false; a.m.visible = false; var r = kn.hurt(a.dmg, a.from.pos, 1, { foe: a.from, arrow: true }); if (r === 'miss') { a.on = true; a.m.visible = true; return; } if (onStruck) onStruck(a.from, r); return; }
          if (a.life <= 0 || a.pos.y < CL.height(a.pos.x, a.pos.z)) { a.on = false; setTimeout(function () { a.m.visible = false; }, 3000); }
        });
      }
    };
  }

  /* ---------------------------------------------------------------- the host: spawns, respawns, per-frame */
  CL.Foes = function (scene, save) {
    mergedMat = CL.surface(K.mergedMaterial({ roughness: 0.72, glow: 3.0 }), { attr: true, local: true, scale: 3.2, bump: 0.025, fade: 40 });
    CL.foeTokens = 0;
    var list = [], arrows = Arrows(scene), P = CL.PLACES;
    var host = { list: list, onEvent: null, chief: null, gravewarden: null, warden: null };
    function add(type, x, z, o) { var f = Foe(scene, type, x, z, o); f.group = o && o.group; list.push(f); return f; }
    // Redfang Camp: a ring of fighters around the fire, bowmen on the edge
    var C = P.camp;
    [[0.4, 7], [1.5, 8], [2.6, 7], [3.9, 8]].forEach(function (p) { add('cutthroat', C.x + Math.cos(p[0]) * p[1], C.z + Math.sin(p[0]) * p[1], { group: 'camp' }); });
    [[1.0, 5], [3.3, 5]].forEach(function (p) { add('brute', C.x + Math.cos(p[0]) * p[1], C.z + Math.sin(p[0]) * p[1], { group: 'camp' }); });
    [[0.0, 17], [2.2, 17], [4.6, 16]].forEach(function (p) { add('bowman', C.x + Math.cos(p[0]) * p[1], C.z + Math.sin(p[0]) * p[1], { group: 'camp' }); });
    if (!save.chiefDead) host.chief = add('chief', C.x + 2, C.z - 2, { group: 'camp' });
    // a patrol on the east road
    add('cutthroat', 120, 140, { group: 'road' }); add('cutthroat', 124, 136, { group: 'road' });
    add('bowman', 70, -80, { group: 'road' }); add('cutthroat', 74, -84, { group: 'road' });
    // the Hollow crypt
    var Y = P.crypt;
    for (var i = 0; i < 7; i++) { var a = i / 7 * PI * 2 + 0.3, r = 9 + (i % 3) * 4; add('hollow', Y.x + Math.cos(a) * r, Y.z + Math.sin(a) * r, { group: 'crypt' }); }
    add('hollow', -170, -100, { group: 'crypt' }); add('hollow', -176, -96, { group: 'crypt' });
    // wolf packs roam the wilds (bolder and faster at night); the Thornwood den has a dire wolf and the old alpha
    function pack(x, z, n, dire, grp) { for (var w = 0; w < n; w++) { var wa = w / n * PI * 2; add('wolf', x + Math.cos(wa) * 3, z + Math.sin(wa) * 3, { group: grp }); } if (dire) add('direwolf', x, z, { group: grp }); }
    [[-300, 200, 3, false], [-380, -400, 4, true], [390, 330, 4, false], [60, 480, 3, true], [-520, -80, 3, false], [320, -20, 3, false], [-120, -420, 3, false], [520, 80, 4, true]].forEach(function (pk, i) { pack(pk[0], pk[1], pk[2], pk[3], 'pack' + i); });
    var TW = P.thorn; pack(TW.x + 6, TW.z + 4, 4, true, 'thorn');
    if (!save.greymaneDead) { host.greymane = add('greymane', TW.x - 4, TW.z - 2, { group: 'thorn' }); }
    // Saltcliff Watch: the Redfang's cliff-top outpost and its captain
    var SW = P.salt;
    [[0.3, 10], [1.6, 11], [3.0, 10], [4.4, 11]].forEach(function (p2) { add('cutthroat', SW.x + Math.cos(p2[0]) * p2[1], SW.z + Math.sin(p2[0]) * p2[1], { group: 'salt' }); });
    [[1.0, 7], [3.8, 7]].forEach(function (p2) { add('brute', SW.x + Math.cos(p2[0]) * p2[1], SW.z + Math.sin(p2[0]) * p2[1], { group: 'salt' }); });
    [[0.0, 20], [2.1, 20], [4.2, 20]].forEach(function (p2) { add('bowman', SW.x + Math.cos(p2[0]) * p2[1], SW.z + Math.sin(p2[0]) * p2[1], { group: 'salt' }); });
    if (!save.captainDead) host.captain = add('captain', SW.x + 6, SW.z + 8, { group: 'salt' });
    // the Ashen Warden kneels in Greywatch's courtyard
    if (!save.wardenDead || save.wardenRematch) { host.warden = add('warden', CL.arena.x, CL.arena.z); host.warden.dormant = true; host.warden.yaw = CL.castleYaw; }
    host.spawnGravewarden = function () {
      if (host.gravewarden && host.gravewarden.alive) return host.gravewarden;
      host.gravewarden = add('gravewarden', Y.x, Y.z + 4, { group: 'crypt' }); host.gravewarden.aggro = false; host.gravewarden.yaw = 0;
      for (var q = 0; q < 60; q++) CL.fx.spawn(Y.x + (Math.random() - 0.5) * 3, CL.height(Y.x, Y.z) + Math.random() * 3, Y.z + 4 + (Math.random() - 0.5) * 3, 0, 2, 0, 0xa070ff, 1.4, 0.3, -0.5, 1);
      return host.gravewarden;
    };
    host.removeChief = function () { host.chief = null; };
    host.update = function (dt, knight, shake) {
      var io = { knight: knight, foes: list, onEvent: host.onEvent, shake: shake, arrows: arrows };
      for (var i = 0; i < list.length; i++) {
        var f = list[i]; f.update(dt, io);
        // respawn the rank and file a while after they fall, out of sight
        if ((f.state === 'gone' || f.state === 'dead') && !f.elite) { f.respawn += dt; if (f.respawn > 150 && Math.hypot(knight.pos.x - f.home.x, knight.pos.z - f.home.z) > 70) { f.respawn = 0; f.reset(true); } }
      }
      arrows.update(dt, knight, function (f, r) { if (host.onEvent) host.onEvent('struck', f, r); });
    };
    host.near = function (p, r) { return list.filter(function (f) { return f.alive && f.state !== 'gone' && !f.dormant && Math.hypot(f.pos.x - p.x, f.pos.z - p.z) < r; }); };
    host.push = function (p, r) { list.forEach(function (f) { if (!f.alive || f.state === 'gone') return; var dx = p.x - f.pos.x, dz = p.z - f.pos.z, d = Math.hypot(dx, dz), m = r + f.r; if (d < m && d > 1e-3) { p.x += dx / d * (m - d); p.z += dz / d * (m - d); } }); };
    return host;
  };
})();
