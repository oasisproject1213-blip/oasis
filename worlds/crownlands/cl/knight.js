/* =====================================================================================
   CROWNLANDS · the knight. Procedural rig (no model files), sword + kite shield.

   LMB          sword combo (3 strikes)       hold LMB   heavy overhead (charge, breaks guards)
   RMB (hold)   raise the shield. Raise it just before a hit = PARRY (staggers the attacker)
   Space        dodge roll (brief invulnerability)          Shift  sprint
   1 / 2 / 3    Whirlwind · Fireball · War Cry (cost Arcana, have cooldowns)
   R            drink a potion

   The knight never decides what an enemy is: it sweeps an arc in front of it during each
   strike's active window and calls onHit(foe, damage, kind, point). main.js does the rest.
   EXPAND: new strike -> MOVES. New skill -> SKILLS + a branch in startSkill().
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, CL = window.CL;
  var V3 = THREE.Vector3, PI = Math.PI;
  function ease(t) { return t * t * (3 - 2 * t); }
  function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
  function mat(c, o) { o = o || {}; return new THREE.MeshStandardMaterial({ color: c, roughness: o.r == null ? 0.6 : o.r, metalness: o.m || 0, emissive: o.e || 0x000000, emissiveIntensity: o.ei == null ? 1 : o.ei, side: o.side || THREE.FrontSide }); }
  function mesh(g, m, x, y, z, parent) { var o = new THREE.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = true; if (parent) parent.add(o); return o; }
  function limb(len, r0, r1, m, parent) { var g = new THREE.CylinderGeometry(r1, r0, len, 8); g.translate(0, -len / 2, 0); return mesh(g, m, 0, 0, 0, parent); }

  /* sword pivot keys: [t, rx, ry, roll]. rx 0 = blade up, PI/2 = forward, PI = down. ry swings it sideways
     (+ = toward the knight's left). active = hit window, reach in metres, arc = half angle, lunge = [t0, t1, speed] */
  var MOVES = {
    cut1: { dur: 0.56, keys: [[0, 1.05, -1.2, 1.4], [0.12, 1.0, -1.95, 1.5], [0.27, 1.62, 1.25, 1.6], [0.56, 1.5, 0.9, 1.5]], active: [0.13, 0.28], dmg: 1.0, reach: 2.5, arc: 1.25, poise: 14, lunge: [0.08, 0.24, 4.2], next: 0.26, swing: 0.12, st: 0.09 },
    cut2: { dur: 0.58, keys: [[0, 1.45, 1.0, -1.5], [0.12, 1.35, 1.75, -1.6], [0.28, 1.75, -1.4, -1.6], [0.58, 1.55, -1.0, -1.5]], active: [0.13, 0.29], dmg: 1.05, reach: 2.5, arc: 1.25, poise: 14, lunge: [0.08, 0.24, 4.2], next: 0.28, swing: 0.12, st: 0.09 },
    cut3: { dur: 0.78, keys: [[0, 0.6, 0.2, 0], [0.2, -0.75, 0.1, 0], [0.36, 2.25, 0, 0], [0.78, 2.0, 0, 0]], active: [0.27, 0.42], dmg: 1.6, reach: 2.8, arc: 0.85, poise: 34, lunge: [0.2, 0.38, 6.0], next: 0.5, swing: 0.26, st: 0.12 },
    heavy: { dur: 0.86, keys: [[0, -0.9, 0.1, 0], [0.16, 2.45, 0, 0], [0.86, 2.2, 0, 0]], active: [0.07, 0.22], dmg: 2.3, reach: 3.0, arc: 0.75, poise: 70, lunge: [0.04, 0.2, 5.0], swing: 0.06, st: 0 }
  };
  var COMBO = ['cut1', 'cut2', 'cut3'];
  function keyAt(mv, t) {
    var k = mv.keys; if (t <= k[0][0]) return k[0];
    for (var i = 0; i < k.length - 1; i++) if (t < k[i + 1][0]) { var a = k[i], b = k[i + 1], f = ease((t - a[0]) / (b[0] - a[0])); return [t, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f]; }
    return k[k.length - 1];
  }
  /* skills: key, Arcana cost, cooldown, the level that unlocks it */
  var SKILLS = [
    { id: 'whirl', name: 'Whirlwind', key: 'Digit1', cost: 28, cd: 6, lvl: 1, desc: 'Spin with your blade out, striking everything around you.' },
    { id: 'fire', name: 'Fireball', key: 'Digit2', cost: 34, cd: 4, lvl: 3, desc: 'Hurl a ball of flame that bursts on impact. Hollows burn for double.' },
    { id: 'cry', name: 'War Cry', key: 'Digit3', cost: 40, cd: 22, lvl: 5, desc: 'Stagger nearby foes and fight harder for 12 seconds.' }
  ];
  CL.SKILLS = SKILLS;

  /* gear looks by tier (index = tier) */
  var ARMOUR = [
    { plate: 0x5c3b24, pm: 0.05, pr: 0.75, cloth: 0x34442a, trim: 0x7a5a30 },
    { plate: 0x7c8188, pm: 0.6, pr: 0.55, cloth: 0x2c3d64, trim: 0x8a8070 },
    { plate: 0x6a2e2a, pm: 0.2, pr: 0.6, cloth: 0x2a3a62, trim: 0xa89060 },
    { plate: 0xb4bac2, pm: 0.85, pr: 0.32, cloth: 0x223468, trim: 0xc8a050 },
    { plate: 0xd2d6dc, pm: 0.9, pr: 0.25, cloth: 0x1c2c66, trim: 0xffcf6a }
  ];
  var BLADES = [
    { c: 0x8a6e58, m: 0.45, r: 0.75, e: 0x000000, ei: 0 },
    { c: 0x9ca2aa, m: 0.8, r: 0.45, e: 0x000000, ei: 0 },
    { c: 0xc8d0d8, m: 0.9, r: 0.3, e: 0x000000, ei: 0 },
    { c: 0xdde6f2, m: 0.95, r: 0.2, e: 0x5a8aff, ei: 0.35 },
    { c: 0xffe4a8, m: 0.95, r: 0.18, e: 0xffa830, ei: 1.1 }
  ];

  function buildKnight(scene) {
    var M = {
      plate: mat(0x7c8188, { r: 0.5, m: 0.6 }), trim: mat(0xc8a050, { r: 0.3, m: 0.9 }), cloth: mat(0x2c3d64, { r: 0.85 }),
      leather: mat(0x4a3324, { r: 0.7 }), mail: mat(0x55595e, { r: 0.55, m: 0.7 }), dark: mat(0x16181c, { r: 0.5, m: 0.4 }),
      blade: mat(0xc8d0d8, { r: 0.3, m: 0.9 }), plume: mat(0xb02a2a, { r: 0.9 }), shield: mat(0x24386e, { r: 0.6, m: 0.15 }), visor: mat(0x050506, { r: 0.4 })
    };
    var S = CL.S;
    CL.surface(M.plate, { id: S.METAL, local: true, scale: 5, bump: 0.02, fade: 30 }); CL.surface(M.trim, { id: S.METAL, local: true, scale: 9, bump: 0.012, albedo: 0.6, fade: 25 });
    CL.surface(M.mail, { id: S.MAIL, local: true, scale: 1.3, bump: 0.012, fade: 18 }); CL.surface(M.cloth, { id: S.CLOTH, local: true, scale: 1.6, bump: 0.02, fade: 25 });
    CL.surface(M.leather, { id: S.LEATHER, local: true, scale: 3, bump: 0.02, fade: 25 }); CL.surface(M.blade, { id: S.METAL, local: true, scale: 3, bump: 0.008, albedo: 0.5, fade: 20 });
    CL.surface(M.shield, { id: S.WOOD, local: true, scale: 2.2, bump: 0.02, albedo: 0.7, fade: 30 }); CL.surface(M.plume, { id: S.CLOTH, local: true, scale: 3, bump: 0.02 });
    var root = new THREE.Group(); scene.add(root);
    var spin = new THREE.Group(); root.add(spin);
    var body = new THREE.Group(); body.position.y = 0.95; spin.add(body);
    mesh(new THREE.SphereGeometry(0.17, 12, 8).scale(1.15, 0.7, 0.9), M.mail, 0, 0, 0, body);
    var belt = mesh(new THREE.TorusGeometry(0.175, 0.03, 6, 18), M.leather, 0, 0.03, 0, body); belt.rotation.x = PI / 2;
    mesh(new THREE.BoxGeometry(0.07, 0.06, 0.03), M.trim, 0, 0.03, 0.17, body);
    // tabard skirt front/back (cloth) + tassets
    var skirtG = new THREE.PlaneGeometry(0.3, 0.46, 1, 3); skirtG.translate(0, -0.23, 0);
    M.cloth.side = THREE.DoubleSide; var skirtF = mesh(skirtG, M.cloth, 0, 0.0, 0.16, body);
    var skirtB = mesh(skirtG, M.cloth, 0, 0.0, -0.15, body);
    [-1, 1].forEach(function (s) { var t = mesh(new THREE.BoxGeometry(0.14, 0.22, 0.05), M.plate, s * 0.15, -0.1, 0.1, body); t.rotation.set(-0.12, s * 0.4, s * 0.16); });
    var chest = new THREE.Group(); chest.position.y = 0.08; body.add(chest);
    mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.5, 10).translate(0, 0.27, 0).scale(1.12, 1, 0.8), M.mail, 0, 0, 0, chest);
    mesh(new THREE.SphereGeometry(0.235, 16, 10, 0, PI * 2, 0, PI * 0.62).scale(1.08, 1.12, 0.86), M.plate, 0, 0.3, 0.01, chest);
    mesh(new THREE.BoxGeometry(0.3, 0.36, 0.02), M.cloth, 0, 0.2, 0.2, chest);                          // tabard
    mesh(new THREE.BoxGeometry(0.05, 0.22, 0.012), M.trim, 0, 0.24, 0.215, chest);                      // gold cross on the tabard
    mesh(new THREE.BoxGeometry(0.16, 0.05, 0.012), M.trim, 0, 0.28, 0.215, chest);
    mesh(new THREE.TorusGeometry(0.15, 0.03, 6, 16), M.mail, 0, 0.56, 0, chest).rotation.x = PI / 2;   // gorget
    [-1, 1].forEach(function (s) {
      var pd = mesh(new THREE.SphereGeometry(0.135, 12, 8, 0, PI * 2, 0, PI * 0.55).scale(1.2, 0.95, 1.12), M.plate, s * 0.27, 0.52, 0, chest); pd.rotation.z = -s * 0.5;
      var pd2 = mesh(new THREE.SphereGeometry(0.12, 12, 8, 0, PI * 2, 0, PI * 0.45).scale(1.15, 0.8, 1.05), M.plate, s * 0.3, 0.46, 0, chest); pd2.rotation.z = -s * 0.75;
      mesh(new THREE.TorusGeometry(0.115, 0.011, 4, 14, PI), M.trim, s * 0.28, 0.5, 0, chest).rotation.set(0, PI / 2, -s * 0.5);
    });
    var head = new THREE.Group(); head.position.y = 0.6; chest.add(head);
    // great helm: flat-topped barrel with a visor slit and breaths, a crest ridge and a plume
    mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.3, 14), M.plate, 0, 0.15, 0, head);
    mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.03, 14), M.plate, 0, 0.31, 0, head);
    mesh(new THREE.BoxGeometry(0.19, 0.025, 0.02), M.visor, 0, 0.19, 0.13, head);
    mesh(new THREE.BoxGeometry(0.02, 0.14, 0.03), M.trim, 0, 0.13, 0.135, head);
    for (var b = 0; b < 3; b++) mesh(new THREE.BoxGeometry(0.012, 0.012, 0.02), M.visor, 0.05, 0.1 - b * 0.025, 0.13, head);
    mesh(new THREE.BoxGeometry(0.02, 0.05, 0.26), M.trim, 0, 0.335, 0, head);
    var plume = new THREE.Group(); plume.position.set(0, 0.35, -0.02); head.add(plume);
    for (var p = 0; p < 5; p++) { var pf = mesh(new THREE.ConeGeometry(0.035, 0.36, 5), M.plume, 0, 0.08, -p * 0.035, plume); pf.rotation.x = -0.9 - p * 0.22; }
    // cape
    var capeG = new THREE.PlaneGeometry(0.46, 0.78, 4, 8); capeG.translate(0, -0.39, 0);
    var cape = mesh(capeG, CL.surface(mat(0x7a1e24, { r: 0.9, side: THREE.DoubleSide }), { id: CL.S.CLOTH, local: true, scale: 1.4, bump: 0.025 }), 0, 0.55, -0.19, chest);
    var capeBase = capeG.attributes.position.array.slice(0);
    function arm(s) {
      var sh = new THREE.Group(); sh.position.set(s * 0.27, 0.5, 0); sh.rotation.order = 'YXZ'; chest.add(sh);
      limb(0.29, 0.055, 0.065, M.mail, sh);
      mesh(new THREE.CylinderGeometry(0.07, 0.065, 0.16, 8), M.plate, 0, -0.12, 0, sh);
      var el = new THREE.Group(); el.position.y = -0.29; sh.add(el);
      mesh(new THREE.SphereGeometry(0.06, 8, 6), M.plate, 0, 0, 0.01, el);
      limb(0.26, 0.045, 0.055, M.mail, el);
      mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.18, 8), M.plate, 0, -0.14, 0, el);
      mesh(new THREE.BoxGeometry(0.09, 0.1, 0.1), M.plate, 0, -0.3, 0, el);
      return { sh: sh, el: el };
    }
    function leg(s) {
      var hp = new THREE.Group(); hp.position.set(s * 0.1, -0.04, 0); body.add(hp);
      limb(0.44, 0.07, 0.09, M.mail, hp);
      mesh(new THREE.CylinderGeometry(0.095, 0.082, 0.26, 8), M.plate, 0, -0.16, 0.012, hp);
      var kn = new THREE.Group(); kn.position.y = -0.44; hp.add(kn);
      mesh(new THREE.SphereGeometry(0.065, 8, 6), M.plate, 0, 0, 0.05, kn);
      limb(0.43, 0.06, 0.07, M.mail, kn);
      mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.28, 8), M.plate, 0, -0.24, 0.008, kn);
      mesh(new THREE.BoxGeometry(0.11, 0.08, 0.27), M.plate, 0, -0.45, 0.05, kn);
      return { hp: hp, kn: kn };
    }
    var R = { root: root, spin: spin, body: body, chest: chest, head: head, cape: cape, capeBase: capeBase, plume: plume, skirtF: skirtF, skirtB: skirtB, M: M, armL: arm(1), armR: arm(-1), legL: leg(1), legR: leg(-1) };
    // sword pivot at the right shoulder; the arm follows it so the blade reads as an extension of the swing
    var wp = new THREE.Group(); wp.position.set(-0.27, 0.5, 0); wp.rotation.order = 'YXZ'; chest.add(wp);
    var roll = new THREE.Group(); wp.add(roll);
    var sword = new THREE.Group(); roll.add(sword);
    mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.18, 8).translate(0, 0.6, 0), M.leather, 0, 0, 0, sword);
    mesh(new THREE.SphereGeometry(0.035, 8, 6), M.trim, 0, 0.5, 0, sword);
    mesh(new THREE.BoxGeometry(0.26, 0.035, 0.05), M.trim, 0, 0.7, 0, sword);
    var bs = new THREE.Shape(); bs.moveTo(-0.032, 0); bs.lineTo(0.032, 0); bs.lineTo(0.026, 0.82); bs.lineTo(0, 0.95); bs.lineTo(-0.026, 0.82); bs.closePath();
    var bg = new THREE.ExtrudeGeometry(bs, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.008, bevelSegments: 1 }); bg.translate(0, 0.72, -0.006);
    mesh(bg, M.blade, 0, 0, 0, sword);
    mesh(new THREE.BoxGeometry(0.008, 0.7, 0.026), M.dark, 0, 1.08, 0, sword);   // fuller
    R.wp = wp; R.roll = roll; R.sword = sword;
    // kite shield on a pivot that moves between the arm (rest) and in front of the chest (block)
    var sp = new THREE.Group(); chest.add(sp); sp.position.set(0.36, 0.26, 0.04);
    var ks = new THREE.Shape(); ks.moveTo(0, 0.42); ks.quadraticCurveTo(0.3, 0.42, 0.3, 0.28); ks.lineTo(0.27, 0.02); ks.quadraticCurveTo(0.2, -0.32, 0, -0.56); ks.quadraticCurveTo(-0.2, -0.32, -0.27, 0.02); ks.lineTo(-0.3, 0.28); ks.quadraticCurveTo(-0.3, 0.42, 0, 0.42);
    var kg = new THREE.ExtrudeGeometry(ks, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.02, bevelSegments: 2, curveSegments: 8 });
    var shield = mesh(kg, M.shield, 0, 0, 0, sp);
    var rim = new THREE.Shape(); rim.moveTo(-0.05, 0.42); rim.lineTo(0.05, 0.42); rim.lineTo(0.05, -0.5); rim.lineTo(0, -0.55); rim.lineTo(-0.05, -0.5); rim.closePath();
    mesh(new THREE.ExtrudeGeometry(rim, { depth: 0.01, bevelEnabled: false }), M.trim, 0, 0, 0.065, sp);
    mesh(new THREE.BoxGeometry(0.5, 0.08, 0.01), M.trim, 0, 0.18, 0.068, sp);
    mesh(new THREE.SphereGeometry(0.06, 10, 8, 0, PI * 2, 0, PI / 2).rotateX(PI / 2), M.trim, 0, 0.18, 0.07, sp);
    R.shieldPivot = sp; R.shield = shield;
    return R;
  }

  /* sword trail ribbon */
  function Trail(scene) {
    var N = 14, pos = new Float32Array(N * 2 * 3), al = new Float32Array(N * 2), idx = [];
    for (var i = 0; i < N - 1; i++) { var a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('a', new THREE.BufferAttribute(al, 1)); g.setIndex(idx);
    var m = new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(1.6, 1.5, 1.3) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'attribute float a; varying float vA; void main(){ vA=a; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uC; varying float vA; void main(){ gl_FragColor = vec4(uC*vA, vA); }' });
    var mesh2 = new THREE.Mesh(g, m); mesh2.frustumCulled = false; mesh2.renderOrder = 5; scene.add(mesh2);
    var pts = [], on = 0;
    return {
      color: m.uniforms.uC.value,
      push: function (b, t, live) {
        on = live ? 1 : Math.max(0, on - 0.12);
        pts.unshift([b.x, b.y, b.z, t.x, t.y, t.z]); if (pts.length > N) pts.pop();
        for (var i = 0; i < N; i++) { var p = pts[Math.min(i, pts.length - 1)]; pos.set(p, i * 6); var f = (1 - i / (N - 1)) * on; al[i * 2] = f * 0.05; al[i * 2 + 1] = f * 0.55; }
        g.attributes.position.needsUpdate = true; g.attributes.a.needsUpdate = true; mesh2.visible = on > 0.01;
      }
    };
  }

  CL.Knight = function (scene) {
    var R = buildKnight(scene), trail = Trail(scene);
    var H = {
      R: R, pos: new V3(), vel: new V3(), yaw: 0, vy: 0, grounded: true,
      R0: 0.42, hp: 100, maxHp: 100, st: 1, stWait: 0, mana: 60, maxMana: 60, state: 'move', st0: 0, t: 0,
      combo: -1, queued: false, move: null, hitSet: null, charge: 0, iframe: 0, potions: 3, maxPotions: 3,
      blocking: false, blockT: 0, buff: 0, cd: [0, 0, 0], level: 1, speed: 0, phase: 0, sprinting: false, knockT: 0,
      stats: { str: 0, vit: 0, arc: 0 }, sword: 0, armour: 0, onHit: null, onNote: null, onParry: null, onSkill: null
    };
    var tmp = new V3(), tmp2 = new V3(), tipW = new V3(), baseW = new V3(), handW = new V3();
    var fireballs = [], fbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 2.6, 0.8) });
    for (var i = 0; i < 6; i++) { var fm = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), fbMat); fm.visible = false; scene.add(fm); fireballs.push({ m: fm, on: false, pos: new V3(), vel: new V3(), life: 0 }); }
    var fbLight = new THREE.PointLight(0xff8030, 0, 14, 2); scene.add(fbLight);

    /* ------------------------------------------------ derived stats */
    H.setGear = function (sword, armour) {
      H.sword = sword; H.armour = armour;
      var A = ARMOUR[armour], B = BLADES[sword];
      R.M.plate.color.setHex(A.plate); R.M.plate.metalness = A.pm; R.M.plate.roughness = A.pr;
      R.M.cloth.color.setHex(A.cloth); R.M.trim.color.setHex(A.trim);
      R.M.trim.emissive.setHex(armour >= 4 ? 0x6a4010 : 0); R.M.trim.emissiveIntensity = armour >= 4 ? 0.6 : 0;
      R.M.mail.color.setHex(armour === 0 ? 0x4a4236 : 0x55595e); R.M.mail.metalness = armour === 0 ? 0.05 : 0.7; R.M.mail.roughness = armour === 0 ? 0.9 : 0.55;
      R.M.blade.color.setHex(B.c); R.M.blade.metalness = B.m; R.M.blade.roughness = B.r; R.M.blade.emissive.setHex(B.e); R.M.blade.emissiveIntensity = B.ei;
      trail.color.setRGB(sword >= 4 ? 2.2 : 1.4, sword >= 4 ? 1.4 : 1.4, sword >= 4 ? 0.5 : sword >= 3 ? 1.9 : 1.25);
      H.recalc();
    };
    H.setStats = function (s, level) { H.stats = s; H.level = level || H.level; H.recalc(); };
    H.recalc = function () {
      var rh = H.hp / H.maxHp, rm = H.mana / H.maxMana;
      H.maxHp = Math.round(100 + H.stats.vit * 14 + H.armour * 22 + (H.level - 1) * 4);
      H.maxMana = Math.round(60 + H.stats.arc * 10);
      H.hp = Math.max(1, Math.min(H.maxHp, H.maxHp * (isFinite(rh) ? rh : 1))); H.mana = H.maxMana * (isFinite(rm) ? rm : 1);
    };
    H.dmgMul = function () { return (1 + H.stats.str * 0.08) * [1, 1.3, 1.65, 2.05, 2.55][H.sword] * (H.buff > 0 ? 1.35 : 1); };
    H.arcMul = function () { return (1 + H.stats.arc * 0.1) * (1 + H.level * 0.03) * (H.buff > 0 ? 1.2 : 1); };
    H.armourCut = function () { return Math.min(0.55, H.armour * 0.1 + H.stats.vit * 0.01); };
    H.skillReady = function (i) { var s = SKILLS[i]; return H.level >= s.lvl && H.cd[i] <= 0 && H.mana >= s.cost; };

    /* sword points in world space */
    H.bladeTip = function () { R.sword.updateMatrixWorld(true); baseW.set(0, 0.78, 0).applyMatrix4(R.sword.matrixWorld); tipW.set(0, 1.62, 0).applyMatrix4(R.sword.matrixWorld); return tipW; };

    /* ------------------------------------------------ taking hits. returns 'miss' | 'parry' | 'block' | 'break' | 'hit' */
    H.hurt = function (dmg, from, power, o) {
      o = o || {};
      if (H.state === 'dead' || H.iframe > 0) return 'miss';
      var toA = Math.atan2(from.x - H.pos.x, from.z - H.pos.z), facing = Math.abs(wrap(toA - H.yaw)) < 1.3;
      if (H.blocking && facing && !o.unblockable) {
        R.shieldPivot.updateMatrixWorld(true); handW.set(0, 0.1, 0.1).applyMatrix4(R.shieldPivot.matrixWorld);
        if (H.blockT < 0.2) {   // perfect parry
          CL.fx.burst(handW, 30, 7, 0xffe0a0, 0.45, 0.13, 6); K.audio.tone(1568, 0.5, { type: 'triangle', vol: 0.12, slide: 1900 }); K.audio.noise(0.2, { vol: 0.15, type: 'highpass', freq: 3000 });
          H.st = Math.min(1, H.st + 0.15); if (H.onParry) H.onParry(o.foe); return 'parry';
        }
        var cost = (0.1 + dmg * 0.009) * (power >= 2 ? 1.6 : 1) * (1 - H.armour * 0.06);
        CL.fx.burst(handW, 14, 5, 0xffc070, 0.35, 0.1, 8); K.audio.noise(0.18, { vol: 0.16, type: 'bandpass', freq: 1800, q: 2 }); K.audio.tone(320, 0.18, { type: 'square', vol: 0.05, slide: 200 });
        tmp.set(H.pos.x - from.x, 0, H.pos.z - from.z).normalize(); H.vel.addScaledVector(tmp, power >= 2 ? 6 : 3); H.knockT = 0.15;
        if (H.st >= cost) { H.st -= cost; H.stWait = 0.8; H.hp = Math.max(1, H.hp - dmg * 0.12); return 'block'; }
        H.st = 0; H.stWait = 1.2; H.blocking = false; H.state = 'stagger'; H.st0 = 0; H.hp = Math.max(0, H.hp - dmg * 0.5);
        K.audio.tone(140, 0.4, { type: 'sawtooth', vol: 0.06, slide: 60 }); if (H.hp <= 0) { H.state = 'dead'; H.st0 = 0; } return 'break';
      }
      dmg *= 1 - H.armourCut();
      H.hp = Math.max(0, H.hp - dmg); H.knockT = 0.3;
      tmp.set(H.pos.x - from.x, 0, H.pos.z - from.z); if (tmp.lengthSq() < 1e-4) tmp.set(0, 0, 1); tmp.normalize();
      H.vel.copy(tmp).multiplyScalar(power >= 2 ? 10 : 4.5); if (power >= 2) { H.vy = 5; H.grounded = false; }
      H.move = null; H.combo = -1; H.charge = 0; H.blocking = false;
      if (H.hp <= 0) { H.state = 'dead'; H.st0 = 0; } else if (H.state !== 'whirl') { H.state = power >= 2 ? 'down' : 'hurt'; H.st0 = 0; }
      K.audio.thud(power >= 2 ? 1 : 0.55); K.audio.tone(150, 0.2, { type: 'square', vol: 0.05, slide: 80 });
      return 'hit';
    };
    H.heal = function (v) { H.hp = Math.min(H.maxHp, H.hp + v); };
    H.revive = function (x, z) { H.pos.set(x, CL.ground(x, z), z); H.vel.set(0, 0, 0); H.hp = H.maxHp; H.st = 1; H.mana = H.maxMana; H.state = 'move'; H.st0 = 0; H.move = null; R.body.rotation.set(0, 0, 0); R.body.position.y = 0.95; };

    function startMove(name, mul) { H.move = { name: name, mv: MOVES[name], t: 0, mul: mul || 1, swung: false }; H.hitSet = {}; H.state = 'attack'; H.queued = false; }
    function spendSt(v) { if (H.st < v * 0.6) return false; H.st = Math.max(0, H.st - v); H.stWait = 0.7; return true; }
    function sfxSwing(heavy) { K.audio.noise(heavy ? 0.4 : 0.24, { vol: heavy ? 0.13 : 0.09, type: 'bandpass', freq: heavy ? 450 : 700, slide: heavy ? 1800 : 2600, q: 1.5 }); }

    /* hit everything in an arc in front of the knight */
    function sweep(io, reach, arc, dmg, kind, poise, all) {
      var foes = io.foes, hits = 0;
      for (var i = 0; i < foes.length; i++) {
        var f = foes[i]; if (!f.alive || (!all && H.hitSet[f.id])) continue;
        var dx = f.pos.x - H.pos.x, dz = f.pos.z - H.pos.z, d = Math.hypot(dx, dz) - f.r;
        if (d > reach || Math.abs(f.pos.y - H.pos.y) > 2.5 * f.scale) continue;
        if (arc < PI && d > 0.3 && Math.abs(wrap(Math.atan2(dx, dz) - H.yaw)) > arc) continue;
        H.hitSet[f.id] = true; hits++;
        var pt = tmp2.set(f.pos.x - dx / (d + f.r) * f.r * 0.8, f.pos.y + f.h * 0.6, f.pos.z - dz / (d + f.r) * f.r * 0.8).clone();
        if (H.onHit) H.onHit(f, dmg, kind, pt, poise);
      }
      if (hits) H.mana = Math.min(H.maxMana, H.mana + 2.5 * hits);
      return hits;
    }
    /* turn toward a sensible target when attacking without input */
    function softTarget(io) {
      if (io.lock && io.lock.alive) return Math.atan2(io.lock.pos.x - H.pos.x, io.lock.pos.z - H.pos.z);
      var best = null, bd = 6;
      io.foes.forEach(function (f) { if (!f.alive) return; var dx = f.pos.x - H.pos.x, dz = f.pos.z - H.pos.z, d = Math.hypot(dx, dz) - f.r; if (d < bd && Math.abs(wrap(Math.atan2(dx, dz) - H.yaw)) < 1.6) { bd = d; best = f; } });
      return best ? Math.atan2(best.pos.x - H.pos.x, best.pos.z - H.pos.z) : null;
    }

    /* ------------------------------------------------ skills */
    function startSkill(i, io) {
      var s = SKILLS[i];
      if (H.level < s.lvl) { if (H.onNote) H.onNote(s.name + ' unlocks at level ' + s.lvl); return; }
      if (H.cd[i] > 0) return;
      if (H.mana < s.cost) { if (H.onNote) H.onNote('Not enough Arcana'); K.audio.tone(200, 0.1, { type: 'square', vol: 0.04 }); return; }
      H.mana -= s.cost; H.cd[i] = s.cd; H.st0 = 0; H.move = null; H.combo = -1; H.blocking = false; H.hitSet = {};
      if (s.id === 'whirl') { H.state = 'whirl'; H.whirlTick = 0; K.audio.noise(1.3, { vol: 0.12, type: 'bandpass', freq: 600, slide: 1400, q: 2 }); }
      if (s.id === 'fire') { H.state = 'cast'; H.cast = false; var ty = softTarget(io); if (ty != null) H.yaw = ty; else H.yaw = io.camYaw + PI; K.audio.noise(0.5, { vol: 0.06, type: 'lowpass', freq: 400, slide: 1800 }); }
      if (s.id === 'cry') { H.state = 'cry'; H.cried = false; }
      if (H.onSkill) H.onSkill(s.id);
    }
    function launchFireball(io) {
      var fb = null; for (var k = 0; k < fireballs.length; k++) if (!fireballs[k].on) { fb = fireballs[k]; break; } if (!fb) fb = fireballs[0];
      R.armL.el.updateMatrixWorld(true); fb.pos.set(0, -0.35, 0.1).applyMatrix4(R.armL.el.matrixWorld);
      var tgt = io.lock && io.lock.alive ? io.lock : null;
      if (!tgt) { var ty = softTarget({ foes: io.foes, lock: null }); }
      if (tgt) fb.vel.set(tgt.pos.x - fb.pos.x, tgt.pos.y + tgt.h * 0.5 - fb.pos.y, tgt.pos.z - fb.pos.z).normalize().multiplyScalar(30);
      else fb.vel.set(Math.sin(H.yaw), Math.max(-0.1, Math.min(0.3, -(io.camPitch || 0) * 0.6 + 0.05)), Math.cos(H.yaw)).normalize().multiplyScalar(30);
      fb.on = true; fb.life = 2.2; fb.m.visible = true; fb.m.position.copy(fb.pos);
      K.audio.noise(0.6, { vol: 0.14, type: 'lowpass', freq: 2200, slide: 300 }); K.audio.tone(180, 0.5, { type: 'sawtooth', vol: 0.05, slide: 90 });
    }
    function explode(p, io) {
      CL.fx.burst(p, 60, 11, 0xff8a30, 0.8, 0.4, -1); CL.fx.burst(p, 30, 6, 0xffd060, 0.5, 0.25, 2); CL.dust.burst(p, 16, 4, 0x3a302a, 1.6, 1.0, -0.5);
      K.audio.noise(0.9, { vol: 0.3, type: 'lowpass', freq: 1400, slide: 80 }); K.audio.tone(60, 0.6, { vol: 0.2, slide: 35 });
      io.foes.forEach(function (f) { if (!f.alive) return; var d = Math.hypot(f.pos.x - p.x, f.pos.z - p.z) - f.r; if (d < 4.5 && Math.abs(f.pos.y + f.h * 0.5 - p.y) < 4) { var k = 1 - Math.max(0, d) / 4.5 * 0.5; if (H.onHit) H.onHit(f, 46 * H.arcMul() * k, 'fire', new V3(f.pos.x, f.pos.y + f.h * 0.6, f.pos.z), 45); } });
      if (io.onBlast) io.onBlast(p);
    }
    function updateFireballs(dt, io) {
      var lit = null;
      fireballs.forEach(function (b) {
        if (!b.on) return; lit = b;
        b.pos.addScaledVector(b.vel, dt); b.vel.y -= 2 * dt; b.life -= dt; b.m.position.copy(b.pos); b.m.scale.setScalar(1 + Math.sin(H.t * 40) * 0.12);
        for (var q = 0; q < 3; q++) CL.fx.spawn(b.pos.x, b.pos.y, b.pos.z, (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 1.5 + 0.5, (Math.random() - 0.5) * 1.5, Math.random() < 0.5 ? 0xff7a20 : 0xffc050, 0.45, 0.35, -1, 2);
        var hit = b.life <= 0 || b.pos.y < CL.height(b.pos.x, b.pos.z) + 0.1;
        if (!hit) for (var i = 0; i < io.foes.length; i++) { var f = io.foes[i]; if (f.alive && Math.hypot(f.pos.x - b.pos.x, f.pos.z - b.pos.z) < f.r + 0.5 && b.pos.y > f.pos.y - 0.3 && b.pos.y < f.pos.y + f.h + 0.4) { hit = true; break; } }
        if (!hit && io.blocked && io.blocked(b.pos)) hit = true;
        if (hit) { b.on = false; b.m.visible = false; explode(b.pos.clone(), io); }
      });
      if (lit) { fbLight.position.copy(lit.pos); fbLight.intensity = 4; } else fbLight.intensity = Math.max(0, fbLight.intensity - dt * 20);
    }

    /* ------------------------------------------------ per frame. io: { input, camYaw, camPitch, foes, lock, ui } */
    var stepPh = 0;
    H.update = function (dt, io) {
      var inp = io.input, mv = inp.move(), mouse = inp.mouse;
      H.t += dt; H.st0 += dt; H.iframe = Math.max(0, H.iframe - dt); H.knockT = Math.max(0, H.knockT - dt); H.buff = Math.max(0, H.buff - dt);
      for (var c = 0; c < 3; c++) H.cd[c] = Math.max(0, H.cd[c] - dt);
      H.stWait -= dt; if (H.stWait <= 0 && !H.sprinting && !H.blocking) H.st = Math.min(1, H.st + dt * (H.buff > 0 ? 0.55 : 0.36));
      if (H.blocking) H.st = Math.min(1, H.st + dt * 0.08);
      H.mana = Math.min(H.maxMana, H.mana + dt * (1.6 + H.stats.arc * 0.15));
      updateFireballs(dt, io);

      var cy = io.camYaw, fx = -Math.sin(cy), fz = -Math.cos(cy), rx = Math.cos(cy), rz = -Math.sin(cy);
      var wx = fx * mv.y + rx * mv.x, wz = fz * mv.y + rz * mv.x, wl = Math.hypot(wx, wz);
      var free = !inp.suspended;
      var lmbHit = free && mouse.hit[0], lmbDown = free && mouse.down[0], rmbDown = free && (mouse.down[2] || inp.pad.lt > 0.5);
      var want = 0, faceTo = null, lockYaw = io.lock && io.lock.alive ? Math.atan2(io.lock.pos.x - H.pos.x, io.lock.pos.z - H.pos.z) : null;
      H.sprinting = false;
      var wasBlocking = H.blocking; H.blocking = false;

      if (H.state === 'dead') { H.vel.multiplyScalar(Math.exp(-4 * dt)); }
      else if (H.state === 'hurt') { if (H.st0 > 0.42) H.state = 'move'; }
      else if (H.state === 'stagger') { if (H.st0 > 0.9) H.state = 'move'; }
      else if (H.state === 'down') { if (H.st0 > 1.2) { H.state = 'move'; H.iframe = 0.5; } }
      else if (H.state === 'dodge') {
        if (H.st0 > 0.55) H.state = 'move';
        var dsp = H.st0 < 0.4 ? 8.8 : 3; H.vel.x = H.dodgeDir.x * dsp; H.vel.z = H.dodgeDir.z * dsp;
      }
      else if (H.state === 'potion') { want = 1.4; if (H.st0 > 0.75 && !H.drank) { H.drank = true; H.heal(H.maxHp * 0.45); K.audio.success(); for (var q = 0; q < 24; q++) CL.fx.spawn(H.pos.x, H.pos.y + 0.3 + Math.random() * 1.6, H.pos.z, (Math.random() - 0.5) * 2, 1.5, (Math.random() - 0.5) * 2, 0xff6a6a, 0.9, 0.12, -1, 1); } if (H.st0 > 1.05) H.state = 'move'; }
      else if (H.state === 'charge') {
        H.charge += dt; faceTo = lockYaw != null ? lockYaw : softTarget(io);
        if (H.charge > 0.55 && !H.chargeFull) { H.chargeFull = true; K.audio.tone(880, 0.25, { type: 'triangle', vol: 0.09 }); CL.fx.burst(H.bladeTip(), 14, 2, 0xffe0a0, 0.4, 0.12, 0); }
        H.st = Math.max(0, H.st - dt * 0.1); H.stWait = 0.5;
        if (!lmbDown || H.charge > 1.4) { if (spendSt(0.16)) { startMove('heavy', 1 + Math.min(1, H.charge / 0.55) * 0.55); sfxSwing(true); } else H.state = 'move'; }
      }
      else if (H.state === 'attack') {
        var m = H.move, md = m.mv; m.t += dt;
        if (!m.swung && m.t >= md.swing) { m.swung = true; sfxSwing(m.name === 'heavy' || m.name === 'cut3'); }
        if (md.lunge && m.t > md.lunge[0] && m.t < md.lunge[1]) {
          var ls = md.lunge[2], tgt = io.lock && io.lock.alive ? io.lock : null;
          if (tgt && Math.hypot(tgt.pos.x - H.pos.x, tgt.pos.z - H.pos.z) - tgt.r < 1.6) ls = 0.5;
          H.vel.x = Math.sin(H.yaw) * ls; H.vel.z = Math.cos(H.yaw) * ls;
        } else { H.vel.x *= Math.exp(-12 * dt); H.vel.z *= Math.exp(-12 * dt); }
        if (m.t > md.active[0] && m.t < md.active[1]) {
          var n = sweep(io, md.reach, md.arc, 13 * md.dmg * m.mul * H.dmgMul(), m.name === 'heavy' ? 'heavy' : m.name === 'cut3' ? 'cut3' : 'cut', md.poise * m.mul);
          if (m.name === 'heavy' && !m.quake) { m.quake = true; var tp = H.bladeTip(); CL.dust.burst(new V3(tp.x, CL.height(tp.x, tp.z) + 0.1, tp.z), 18, 4, 0x8a7a60, 1.2, 0.7, -0.4); K.audio.thud(0.8); if (io.shake) io.shake(0.35); }
        }
        if (lmbHit && m.t > md.next * 0.35 && H.combo >= 0) H.queued = true;
        if (m.t >= md.dur || (H.queued && m.t >= md.next && H.combo >= 0)) {
          if (H.queued && H.combo >= 0 && H.combo < COMBO.length - 1 && spendSt(MOVES[COMBO[H.combo + 1]].st)) { H.combo++; var ty2 = wl > 0.1 ? Math.atan2(wx, wz) : softTarget(io); if (ty2 != null) H.yaw = ty2; startMove(COMBO[H.combo]); }
          else { H.state = 'move'; H.move = null; H.combo = -1; }
        }
        if (inp.hit('Space') && m.t > md.active[1] && spendSt(0.2)) dodge(wl > 0.1 ? tmp2.set(wx / wl, 0, wz / wl) : tmp2.set(-Math.sin(H.yaw), 0, -Math.cos(H.yaw)));
      }
      else if (H.state === 'whirl') {
        H.whirlTick -= dt; want = 3.4;
        if (H.whirlTick <= 0) { H.whirlTick = 0.22; H.hitSet = {}; var n2 = sweep(io, 3.1, PI * 2, 11 * H.arcMul() * (1 + H.stats.str * 0.04), 'whirl', 12, true); if (n2) K.audio.noise(0.1, { vol: 0.1, type: 'bandpass', freq: 2200 }); }
        if (Math.random() < 0.7) { var tp2 = H.bladeTip(); CL.fx.spawn(tp2.x, tp2.y, tp2.z, 0, 0.3, 0, H.sword >= 4 ? 0xffc050 : 0xc8e0ff, 0.25, 0.18, 0, 1); }
        if (H.st0 > 1.35) { H.state = 'move'; R.spin.rotation.y = 0; }
      }
      else if (H.state === 'cast') {
        if (H.st0 > 0.28 && !H.cast) { H.cast = true; launchFireball(io); }
        if (H.st0 > 0.6) H.state = 'move';
        H.vel.x *= Math.exp(-10 * dt); H.vel.z *= Math.exp(-10 * dt);
      }
      else if (H.state === 'cry') {
        H.vel.x *= Math.exp(-10 * dt); H.vel.z *= Math.exp(-10 * dt);
        if (H.st0 > 0.32 && !H.cried) {
          H.cried = true; H.buff = 12; H.st = 1;
          K.audio.noise(1.0, { vol: 0.2, type: 'bandpass', freq: 380, slide: 220, q: 1.5 }); K.audio.tone(130, 1.1, { type: 'sawtooth', vol: 0.07, slide: 98 }); K.audio.tone(196, 1.1, { type: 'sawtooth', vol: 0.05, slide: 147 });
          for (var r2 = 0; r2 < 48; r2++) { var a2 = r2 / 48 * PI * 2; CL.dust.spawn(H.pos.x, H.pos.y + 0.2, H.pos.z, Math.cos(a2) * 12, 0.5, Math.sin(a2) * 12, 0xc8a060, 0.7, 0.6, 0, 2.5); }
          io.foes.forEach(function (f) { if (f.alive && Math.hypot(f.pos.x - H.pos.x, f.pos.z - H.pos.z) < 9.5) f.stagger(f.boss ? 0.5 : 1.6, H.pos); });
          if (io.shake) io.shake(0.3);
        }
        if (H.st0 > 0.95) H.state = 'move';
      }
      if (H.state === 'move') {
        var sprint = inp.down('ShiftLeft') || inp.down('ShiftRight') || inp.padDown(10);
        H.blocking = rmbDown;
        if (H.blocking && !wasBlocking) { H.blockT = 0; K.audio.noise(0.1, { vol: 0.05, type: 'lowpass', freq: 900 }); } else if (H.blocking) H.blockT += dt;
        if (sprint && wl > 0.1 && H.st > 0.02 && !H.blocking) { H.sprinting = true; H.st = Math.max(0, H.st - dt * 0.15); H.stWait = 0.5; }
        want = H.blocking ? 2.3 : H.sprinting ? 8.4 : lockYaw != null ? 4.2 : 5.2;
        if (H.wading) want *= 0.55;
        if (wl > 0.1) faceTo = Math.atan2(wx, wz);
        if (lockYaw != null && !H.sprinting) faceTo = lockYaw;
        else if (H.blocking && wl < 0.1) faceTo = io.camYaw + PI;
        if (lmbHit) { H.holdT = 0; H.pendingAtk = true; }
        if (H.pendingAtk) {
          H.holdT += dt;
          if (!lmbDown) { H.pendingAtk = false; if (spendSt(MOVES.cut1.st)) { var ty3 = wl > 0.1 && lockYaw == null ? Math.atan2(wx, wz) : softTarget(io); if (ty3 != null) H.yaw = ty3; H.combo = 0; startMove(COMBO[0]); } }
          else if (H.holdT > 0.24) { H.pendingAtk = false; H.state = 'charge'; H.charge = 0; H.chargeFull = false; H.combo = -1; }
        }
        if (H.state === 'move') {
          if (inp.hit('Space') && spendSt(0.2)) dodge(wl > 0.1 ? tmp2.set(wx / wl, 0, wz / wl) : tmp2.set(-Math.sin(H.yaw), 0, -Math.cos(H.yaw)));
          else if (inp.hit('KeyR')) { if (H.potions > 0 && H.hp < H.maxHp) { H.potions--; H.state = 'potion'; H.st0 = 0; H.drank = false; K.audio.tone(520, 0.3, { type: 'sine', vol: 0.05, slide: 380 }); } else if (H.onNote) H.onNote(H.potions > 0 ? 'Already at full health' : 'No potions left. Buy more from Bryn at the smithy'); }
          else for (var s = 0; s < SKILLS.length; s++) if (inp.hit(SKILLS[s].key) || (s === 0 && inp.padHit(4)) || (s === 1 && inp.padHit(5)) || (s === 2 && inp.padHit(3))) { startSkill(s, io); break; }
        }
        var acc = H.grounded ? 14 : 3;
        tmp.set(wl > 0.1 ? wx / Math.max(1, wl) * want : 0, 0, wl > 0.1 ? wz / Math.max(1, wl) * want : 0);
        if (H.knockT <= 0) { H.vel.x += (tmp.x - H.vel.x) * Math.min(1, acc * dt); H.vel.z += (tmp.z - H.vel.z) * Math.min(1, acc * dt); }
        else { H.vel.x *= Math.exp(-6 * dt); H.vel.z *= Math.exp(-6 * dt); }
      }
      if (H.state === 'potion' || H.state === 'charge' || H.state === 'whirl') {
        var slow = H.state === 'whirl' ? 3.4 : H.state === 'potion' ? 1.4 : 0.6;
        tmp.set(wl > 0.1 ? wx / Math.max(1, wl) * slow : 0, 0, wl > 0.1 ? wz / Math.max(1, wl) * slow : 0);
        H.vel.x += (tmp.x - H.vel.x) * Math.min(1, 10 * dt); H.vel.z += (tmp.z - H.vel.z) * Math.min(1, 10 * dt);
      }
      if (faceTo != null) H.yaw = K.dampAngle(H.yaw, faceTo, H.state === 'charge' ? 7 : 13, dt);

      // integrate: steep slopes push back, water slows, gravity, walls
      var nx = H.pos.x + H.vel.x * dt, nz = H.pos.z + H.vel.z * dt;
      var gNow = CL.ground(H.pos.x, H.pos.z), gNext = CL.ground(nx, nz), rise = gNext - gNow, run = Math.hypot(nx - H.pos.x, nz - H.pos.z);
      if (H.grounded && run > 1e-4 && rise / run > 1.1) { nx = H.pos.x; nz = H.pos.z; H.vel.x *= 0.2; H.vel.z *= 0.2; }
      if (!CL.inBounds(nx, nz)) { nx = H.pos.x; nz = H.pos.z; }
      H.pos.x = nx; H.pos.z = nz;
      CL.collide(H.pos, 0.42);
      if (io.pushFoes) io.pushFoes(H.pos, 0.42);
      var g = CL.ground(H.pos.x, H.pos.z);
      H.wading = CL.height(H.pos.x, H.pos.z) < CL.WATER - 0.35;
      if (H.grounded) { if (g < H.pos.y - 0.6 && H.state !== 'dodge') { H.grounded = false; H.vy = 0; } else H.pos.y = K.damp(H.pos.y, g, 30, dt); }
      if (!H.grounded) { H.vy -= 22 * dt; H.pos.y += H.vy * dt; if (H.pos.y <= g) { var fall = -H.vy; H.pos.y = g; H.grounded = true; H.vy = 0; if (fall > 17 && H.state !== 'dead') H.hurt((fall - 17) * 4, tmp.copy(H.pos).add(H.vel), 1, { unblockable: true }); else if (fall > 5) K.audio.step(); } }
      if (H.wading && Math.random() < Math.hypot(H.vel.x, H.vel.z) * dt * 3) CL.dust.spawn(H.pos.x, CL.WATER + 0.1, H.pos.z, (Math.random() - 0.5) * 2, 2.5, (Math.random() - 0.5) * 2, 0xd8eef0, 0.6, 0.25, 9, 1);
      animate(dt, io);
    };
    function dodge(dir) {
      H.state = 'dodge'; H.st0 = 0; H.dodgeDir = dir.clone(); H.iframe = 0.38; H.move = null; H.combo = -1; H.pendingAtk = false; H.charge = 0; H.blocking = false;
      H.yaw = Math.atan2(dir.x, dir.z); K.audio.noise(0.3, { vol: 0.08, freq: 600, slide: 200 }); K.audio.noise(0.12, { vol: 0.05, type: 'highpass', freq: 2600, delay: 0.25 });
      for (var q = 0; q < 10; q++) CL.dust.spawn(H.pos.x, H.pos.y + 0.2, H.pos.z, (Math.random() - 0.5) * 3, Math.random() * 1.5, (Math.random() - 0.5) * 3, 0x9a8a6a, 0.9, 0.6, 0, 1.5);
    }

    /* ------------------------------------------------ animation */
    var cur = { wrx: 0.5, wry: -0.2, wroll: 0 };
    function animate(dt, io) {
      var sp = Math.hypot(H.vel.x, H.vel.z), st = H.state;
      R.root.position.copy(H.pos); R.root.rotation.y = H.yaw;
      if (st === 'whirl') R.spin.rotation.y += dt * 15; else R.spin.rotation.y = K.dampAngle(R.spin.rotation.y, 0, 20, dt);
      var prevPh = H.phase;
      H.phase += dt * (sp > 0.2 ? 2.4 + sp * 1.05 : 0);
      if (H.grounded && sp > 1 && Math.floor(prevPh / PI) !== Math.floor(H.phase / PI)) K.audio.step(sp < 3);
      var amp = Math.min(1, sp / 5) * (H.sprinting ? 1.25 : 0.85), s = Math.sin(H.phase), c = Math.cos(H.phase);
      // body
      var bodyY = 0.95 + Math.abs(c) * 0.05 * amp - (st === 'charge' ? 0.1 : 0) - (H.blocking ? 0.06 : 0), bodyRx = (H.sprinting ? 0.2 : 0.05 * amp) + (H.blocking ? 0.12 : 0);
      if (st === 'dodge') { var k = Math.min(1, H.st0 / 0.5); bodyRx = ease(k) * PI * 2; bodyY = 0.95 - Math.sin(k * PI) * 0.45; }
      if (st === 'down') { var kd = Math.min(1, H.st0 / 0.25), up = H.st0 > 0.8 ? Math.min(1, (H.st0 - 0.8) / 0.4) : 0; bodyRx = -1.45 * kd * (1 - up); bodyY = 0.95 - 0.7 * kd * (1 - up); }
      if (st === 'dead') { bodyRx = -1.5 * Math.min(1, H.st0 / 0.4); bodyY = 0.95 - 0.72 * Math.min(1, H.st0 / 0.4); }
      if (st === 'hurt') bodyRx = -0.35 * Math.sin(Math.min(1, H.st0 / 0.42) * PI);
      if (st === 'stagger') { bodyRx = -0.3 + Math.sin(H.st0 * 14) * 0.05; bodyY = 0.9; }
      if (st === 'cry') { bodyRx = -0.25 * Math.sin(Math.min(1, H.st0 / 0.9) * PI); }
      if (st === 'attack' && H.move) bodyRx += Math.sin(Math.min(1, H.move.t / H.move.mv.dur) * PI) * (H.move.name === 'heavy' || H.move.name === 'cut3' ? 0.3 : 0.1);
      R.body.position.y = K.damp(R.body.position.y, bodyY, st === 'dodge' ? 40 : 14, dt);
      R.body.rotation.x = st === 'dodge' ? bodyRx : K.damp(R.body.rotation.x, bodyRx, 12, dt);
      // legs
      var lL = -s * 0.85 * amp, lR = s * 0.85 * amp, kL = Math.max(0, -c) * 1.1 * amp + 0.05, kR = Math.max(0, c) * 1.1 * amp + 0.05;
      if (st === 'charge' || (st === 'attack' && H.move && H.move.t > H.move.mv.swing)) { lL = -0.55; lR = 0.4; kL = 0.6; kR = 0.2; }
      if (H.blocking && sp < 0.5) { lL = -0.3; lR = 0.3; kL = 0.35; kR = 0.35; }
      if (st === 'dodge') { lL = lR = -1.4; kL = kR = 2.0; }
      if (st === 'whirl') { lL = -0.35; lR = 0.35; kL = kR = 0.45; }
      if (st === 'down' || st === 'dead') { lL = -0.3; lR = 0.1; kL = 0.5; kR = 0.2; }
      R.legL.hp.rotation.x = K.damp(R.legL.hp.rotation.x, lL, 20, dt); R.legR.hp.rotation.x = K.damp(R.legR.hp.rotation.x, lR, 20, dt);
      R.legL.kn.rotation.x = K.damp(R.legL.kn.rotation.x, kL, 20, dt); R.legR.kn.rotation.x = K.damp(R.legR.kn.rotation.x, kR, 20, dt);
      // sword pose
      var tx = 0.55 + s * 0.08 * amp, ty = -0.15, troll = 0.2, lam = 14;   // low guard, blade forward-up
      if (H.sprinting) { tx = 2.4; ty = -0.4; troll = 0; }
      if (H.blocking) { tx = 0.9; ty = -0.55; troll = 1.4; }
      if (st === 'attack' && H.move) { var kf = keyAt(H.move.mv, H.move.t); tx = kf[1]; ty = kf[2]; troll = kf[3]; lam = 60; }
      if (st === 'charge') { tx = -0.95 - Math.sin(H.t * 30) * 0.02 * (H.chargeFull ? 1 : 0); ty = 0.1; troll = 0; lam = 10; }
      if (st === 'whirl') { tx = PI / 2; ty = -PI / 2; troll = 1.57; lam = 30; }
      if (st === 'cry') { tx = -0.2; ty = 0; troll = 0; lam = 18; }
      if (st === 'cast') { tx = 0.4; ty = -0.6; }
      if (st === 'down' || st === 'dead' || st === 'stagger') { tx = 2.2; ty = -0.8; }
      if (st === 'attack' && H.move) { cur.wrx = tx; cur.wry = ty; cur.wroll = troll; }
      else { cur.wrx = K.damp(cur.wrx, tx, lam, dt); cur.wry = K.damp(cur.wry, ty, lam, dt); cur.wroll = K.damp(cur.wroll, troll, lam, dt); }
      R.wp.rotation.set(cur.wrx, cur.wry, 0); R.roll.rotation.y = cur.wroll;
      var aR = [cur.wrx + PI - 0.08, cur.wry, 0];
      R.armR.sh.rotation.set(aR[0], aR[1], aR[2]); R.armR.el.rotation.x = K.damp(R.armR.el.rotation.x, -0.12, 20, dt);
      // shield arm + shield pivot
      var shieldUp = H.blocking || st === 'stagger';
      var aL, elL, spx, spy, spz, sry, srx = 0;
      if (shieldUp) { aL = [-1.15, 0.2, -0.35]; elL = -1.1; spx = 0.1; spy = 0.36; spz = 0.4; sry = 0.12; srx = -0.08; }
      else if (st === 'cast') { aL = [-1.6 + Math.sin(Math.min(1, H.st0 / 0.3) * PI) * -0.3, 0, -0.1]; elL = -0.1; spx = 0.4; spy = 0.24; spz = 0.0; sry = PI / 2 - 0.2; }
      else if (st === 'potion') { aL = [-2.3, 0.4, -0.2]; elL = -1.6; spx = 0.38; spy = 0.24; spz = 0.0; sry = PI / 2 - 0.2; }
      else if (st === 'cry') { aL = [-2.7, 0, 0.35]; elL = -0.2; spx = 0.42; spy = 0.5; spz = 0.0; sry = PI / 2 - 0.25; }
      else { aL = [s * 0.5 * amp - 0.25, 0, 0.18]; elL = -0.45; spx = 0.38; spy = 0.24 - (s * 0.5 * amp) * 0.06; spz = 0.04 + (s * 0.5 * amp) * 0.08; sry = PI / 2 - 0.28; }
      if (st === 'dodge' || st === 'down' || st === 'dead') { aL = [-0.4, 0, 0.3]; elL = -0.6; }
      var la = shieldUp ? 28 : 14;
      R.armL.sh.rotation.set(K.damp(R.armL.sh.rotation.x, aL[0], la, dt), K.damp(R.armL.sh.rotation.y, aL[1], la, dt), K.damp(R.armL.sh.rotation.z, aL[2], la, dt));
      R.armL.el.rotation.x = K.damp(R.armL.el.rotation.x, elL, la, dt);
      var spv = R.shieldPivot; spv.position.set(K.damp(spv.position.x, spx, la, dt), K.damp(spv.position.y, spy, la, dt), K.damp(spv.position.z, spz, la, dt));
      spv.rotation.y = K.damp(spv.rotation.y, sry, la, dt); spv.rotation.x = K.damp(spv.rotation.x, srx, la, dt);
      // chest twist, head, cape, plume
      var twist = st === 'attack' && H.move ? -cur.wry * 0.3 : H.blocking ? 0.25 : -s * 0.07 * amp;
      R.chest.rotation.y = K.damp(R.chest.rotation.y, twist, 18, dt);
      R.chest.rotation.x = K.damp(R.chest.rotation.x, st === 'attack' && H.move ? Math.max(-0.12, Math.min(0.3, (cur.wrx - 1) * 0.12)) : st === 'cry' ? -0.25 : 0, 14, dt);
      R.head.rotation.x = K.damp(R.head.rotation.x, st === 'cry' ? -0.45 : 0, 10, dt);
      R.cape.rotation.x = K.damp(R.cape.rotation.x, 0.12 + Math.min(1.0, sp * 0.1) + (st === 'whirl' ? 0.9 : 0), 6, dt);
      var cp = R.cape.geometry.attributes.position, cb = R.capeBase;
      for (var v = 0; v < cp.count; v++) { var yv = cb[v * 3 + 1], xv = cb[v * 3]; cp.array[v * 3 + 2] = cb[v * 3 + 2] + Math.sin(H.t * 4 + yv * 5 + xv * 3) * 0.035 * (-yv) * (0.4 + sp * 0.12); }
      cp.needsUpdate = true;
      R.skirtF.rotation.x = K.damp(R.skirtF.rotation.x, -Math.max(0, -lL, -lR) * 0.6, 14, dt); R.skirtB.rotation.x = K.damp(R.skirtB.rotation.x, Math.max(0, lL, lR) * 0.5, 14, dt);
      R.plume.rotation.x = K.damp(R.plume.rotation.x, -Math.min(0.5, sp * 0.06) + Math.sin(H.t * 5) * 0.04, 6, dt);
      // trail + buff glow
      var live = (st === 'attack' && H.move && H.move.t > H.move.mv.active[0] - 0.06 && H.move.t < H.move.mv.active[1] + 0.06) || st === 'whirl';
      H.bladeTip(); trail.push(baseW, tipW, live);
      if (H.buff > 0 && Math.random() < 0.4) CL.fx.spawn(H.pos.x + (Math.random() - 0.5) * 0.8, H.pos.y + Math.random() * 1.8, H.pos.z + (Math.random() - 0.5) * 0.8, 0, 1.2, 0, 0xffb040, 0.6, 0.1, -0.5, 1);
      if (st === 'charge' && H.chargeFull && Math.random() < 0.5) CL.fx.spawn(tipW.x, tipW.y, tipW.z, (Math.random() - 0.5), Math.random(), (Math.random() - 0.5), 0xffe0a0, 0.3, 0.1, 0, 1);
    }
    H.setGear(0, 0);
    return H;
  };
})();
