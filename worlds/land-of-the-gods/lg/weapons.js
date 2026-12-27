/* =====================================================================================
   THE LAND OF THE GODS · the divine armoury. 36 weapons of the gods, each with its own
   model, moveset, power and rarity, and the astras: invoked weapons that reshape a battle.

   LG.WEAPONS[id] = {name, god, cls, rar, dmg, power, desc, where}
   LG.weaponMesh(id)        -> THREE.Group (held along +Y from the grip)
   LG.FX(scene)             -> effects: lightning, fire rain, torrents, storms, discs, arrows, astras
   Rarity: Mortal < Celestial < Divine < Supreme < Mahadeva (only the Trishul)
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, K = OASIS.Kit, PI = Math.PI, S = LG.S;
  var V3 = THREE.Vector3;

  LG.RARITY = {
    mortal: { name: 'Mortal', color: '#d8d2c4', mult: 1 },
    celestial: { name: 'Celestial', color: '#6fc8ff', mult: 1.6 },
    divine: { name: 'Divine', color: '#c58aff', mult: 2.4 },
    supreme: { name: 'Supreme', color: '#ffc85a', mult: 3.4 },
    mahadeva: { name: 'Mahadeva', color: '#e8f6ff', mult: 6 }
  };
  /* weapon classes: moveset, reach, speed. combo = list of swings from LG.SWINGS */
  LG.CLASSES = {
    blade: { name: 'Sword', combo: ['slash1', 'slash2', 'thrust'], reach: 2.7, arc: 1.3, dur: [0.5, 0.5, 0.6], hit: [0.32, 0.3, 0.34], mult: [1, 1, 1.35] },
    mace: { name: 'Mace', combo: ['smash', 'slash1'], reach: 2.8, arc: 1.2, dur: [0.85, 0.65], hit: [0.48, 0.36], mult: [1.9, 1.2], quake: 0 },
    spear: { name: 'Spear', combo: ['thrust', 'slash2', 'thrust'], reach: 3.8, arc: 0.6, dur: [0.55, 0.55, 0.6], hit: [0.34, 0.33, 0.35], mult: [1.1, 0.9, 1.4] },
    trident: { name: 'Trident', combo: ['thrust', 'spin', 'smash'], reach: 3.6, arc: 0.9, dur: [0.55, 0.8, 0.85], hit: [0.34, 0.45, 0.5], mult: [1.2, 1.0, 1.8], quake: 2 },
    axe: { name: 'Axe', combo: ['slash1', 'smash'], reach: 2.8, arc: 1.2, dur: [0.6, 0.85], hit: [0.36, 0.5], mult: [1.3, 2.0], quake: 2 },
    thunder: { name: 'Thunderbolt', combo: ['slash1', 'smash', 'hurl'], reach: 2.6, arc: 1.3, dur: [0.5, 0.8, 0.6], hit: [0.32, 0.48, 0.42], mult: [1.1, 1.6, 1.4], bolt: 2 },
    disc: { name: 'Discus', combo: ['hurl'], reach: 2.4, arc: 1.2, dur: [0.6], hit: [0.4], mult: [1.4], thrown: true },
    staff: { name: 'Staff', combo: ['slash1', 'spin', 'smash'], reach: 3.2, arc: 1.4, dur: [0.55, 0.8, 0.85], hit: [0.34, 0.45, 0.5], mult: [1, 1, 1.6] },
    bow: { name: 'Bow', combo: [], reach: 80, ranged: true },
    astra: { name: 'Astra', combo: [], invoked: true },
    noose: { name: 'Noose', combo: [], tool: true }
  };
  function W(id, name, god, cls, rar, desc, power, where, extra) { var w = Object.assign({ id: id, name: name, god: god, cls: cls, rar: rar, desc: desc, power: power, where: where }, extra || {}); LG.WEAPONS[id] = w; LG.WEAPON_LIST.push(w); return w; }
  LG.WEAPONS = {}; LG.WEAPON_LIST = [];
  // --- mortal arms of the royal armoury
  W('khadga', 'Royal Khadga', 'The House of Vajrapuri', 'blade', 'mortal', 'The broad, curved sword of the kings of Vajrapuri.', 'A fast three-cut combo.', 'Yours from the start');
  W('gada', 'Iron Gada', 'Vajrapuri armoury', 'mace', 'mortal', 'A war-mace of black iron with a gilded head.', 'Heavy blows that stagger rakshasas.', 'Barracks of Vajrapuri');
  W('bhala', 'Bhala', 'Vajrapuri armoury', 'spear', 'mortal', 'A long cavalry spear with a leaf blade.', 'Reach: strike before they reach you.', 'Barracks of Vajrapuri');
  W('dhanush', 'Hunter\'s Dhanush', 'Vajrapuri armoury', 'bow', 'mortal', 'A recurved bow of horn and bamboo.', 'Arrows at range. Hold right mouse to aim.', 'Barracks of Vajrapuri');
  // --- Indra, the father
  W('vajra', 'Vajra', 'Indra', 'thunder', 'supreme', 'The thunderbolt of Indra, forged from the bones of the sage Dadhichi. Your father\'s gift.', 'Every third strike calls lightning that leaps between foes.', 'Gift of Indra (Chapter 1)', { glow: 0x9fd8ff });
  W('indradhanush', 'Indradhanush', 'Indra', 'bow', 'divine', 'The rainbow bow of the king of the gods.', 'Arrows of seven colours that pierce through every foe in a line.', 'Gift of Indra (Chapter 1)', { glow: 0xff8aff });
  W('vijaya', 'Vijaya', 'Indra', 'bow', 'supreme', 'The bow Vishwakarma built for Indra. Its string never fails.', 'Rapid volleys of three arrows.', 'Treasury of Marudesha', { glow: 0xffe08a });
  W('indrastra', 'Indrastra', 'Indra', 'astra', 'divine', 'Indra\'s own astra: a storm of arrows from a clear sky.', 'Arrows rain on every foe around you.', 'Gift of Indra (Chapter 1)', { cost: 45, glow: 0x9fd8ff });
  W('vasavi', 'Vasavi Shakti', 'Indra', 'astra', 'supreme', 'The never-missing spear of Indra. Even the gods fear it.', 'One spear of lightning that destroys the strongest foe on the field.', 'Indra\'s blessing (Chapter 7)', { cost: 70, glow: 0xbfe8ff });
  // --- Shiva
  W('trishul', 'Trishul of Mahadeva', 'Shiva', 'trident', 'mahadeva', 'The trident of Shiva: its three points are creation, preservation and dissolution. It cannot be taken, only given.', 'Every strike is a storm of blue fire. Press F to unleash Tandava.', 'The summit of Kailasa', { glow: 0x9fe8ff, cost: 60 });
  W('pinaka', 'Pinaka', 'Shiva', 'bow', 'supreme', 'The great bow of Shiva, with which he burned the three cities of the asuras.', 'Charged arrows that burst into blue flame.', 'The Kirata\'s test (Chapter 8)', { glow: 0x7fd8ff });
  W('pashupatastra', 'Pashupatastra', 'Shiva', 'astra', 'supreme', 'Shiva\'s most terrible weapon, granted only to the purest devotee. It can end any foe.', 'A serpent of blue fire that devours every foe in sight.', 'The Kirata\'s test (Chapter 8)', { cost: 90, glow: 0x8fe0ff });
  W('parashu', 'Parashu of Shiva', 'Shiva', 'axe', 'divine', 'The axe Shiva gave to his greatest student. It parts mountains.', 'The heavy strike splits the earth in a line.', 'Himavat: the sadhus\' trial', { glow: 0xa0d0ff });
  W('chandrahas', 'Chandrahas', 'Shiva', 'blade', 'divine', 'The moon-bladed sword of Shiva, curved like the crescent in his hair.', 'Cuts leave silver crescents that keep cutting.', 'Himavat: the sadhus\' trial', { glow: 0xdfe8ff });
  // --- Vishnu
  W('sudarshana', 'Sudarshana Chakra', 'Vishnu', 'disc', 'supreme', 'The spinning wheel of Vishnu with a hundred and eight serrated edges. It returns to the hand that throws it.', 'Thrown, it seeks foe after foe and returns.', 'Kshira Tirtha (Chapter 7)', { glow: 0xffd06a });
  W('kaumodaki', 'Kaumodaki', 'Vishnu', 'mace', 'supreme', 'The mace of Vishnu, whose sound is the thunder of clouds.', 'The smash sends a shockwave ring through the ground.', 'Kshira Tirtha (Chapter 7)', { glow: 0xffd06a });
  W('sharanga', 'Sharanga', 'Vishnu', 'bow', 'supreme', 'The horn bow of Vishnu.', 'Arrows that home in on the target you lock.', 'Kshira Tirtha (Chapter 7)', { glow: 0x8ab8ff });
  W('nandaka', 'Nandaka', 'Vishnu', 'blade', 'supreme', 'The sword of Vishnu, which cuts through ignorance.', 'Each combo ends in a wave of light.', 'Kshira Tirtha (Chapter 7)', { glow: 0x9fc8ff });
  W('narayanastra', 'Narayanastra', 'Vishnu', 'astra', 'supreme', 'Vishnu\'s astra: a thousand discs and arrows. Only surrender stops it.', 'Countless spinning discs fall on every foe.', 'Kshira Tirtha (Chapter 7)', { cost: 80, glow: 0xffd06a });
  // --- Brahma
  W('brahmastra', 'Brahmastra', 'Brahma', 'astra', 'supreme', 'The weapon of the creator. Invoked with a single blade of grass, it can unmake an army.', 'A falling star that erases everything in a wide circle.', 'Pushkara (Chapter 6)', { cost: 100, glow: 0xfff0c0 });
  W('brahmashira', 'Brahmashira Astra', 'Brahma', 'astra', 'supreme', 'Four times the Brahmastra: it bears the four heads of Brahma. Use it only to save the world.', 'Four falling stars across the whole battlefield.', 'Pushkara, after the trial of restraint', { cost: 100, glow: 0xffe0a0, dharma: 60 });
  W('brahmadanda', 'Brahmadanda', 'Brahma', 'staff', 'divine', 'The staff of the creator, carved with the Vedas.', 'The spin creates a ward of golden script that pushes foes away.', 'Pushkara (Chapter 6)', { glow: 0xffe0a0 });
  // --- Durga
  W('durga_trishula', 'Trishula of Durga', 'Durga', 'trident', 'divine', 'The trident the Mother received from Shiva to slay Mahishasura.', 'Thrusts pin foes in place.', 'Vindhyavasini temple', { glow: 0xff6a6a });
  W('durga_khadga', 'Khadga of Durga', 'Durga', 'blade', 'divine', 'The sword of the warrior goddess, given by Kala.', 'Fast cuts that drain enemy courage.', 'Vindhyavasini temple', { glow: 0xff7a5a });
  W('durga_dhanush', 'Bow of Durga', 'Durga', 'bow', 'celestial', 'Vayu\'s gift to the goddess, with an inexhaustible quiver.', 'Arrows never run out.', 'Vindhyavasini temple');
  W('durga_chakra', 'Chakra of Durga', 'Durga', 'disc', 'celestial', 'A discus that Vishnu shaped from his own.', 'Thrown, it returns.', 'Vindhyavasini temple', { glow: 0xffb06a });
  W('durga_shakti', 'Spear of Durga', 'Durga', 'spear', 'divine', 'The spear of Agni, carried by the Mother.', 'The thrust ends in a lance of fire.', 'Vindhyavasini temple', { glow: 0xff8a3a });
  // --- Kartikeya
  W('vel', 'Vel of Kartikeya', 'Kartikeya', 'spear', 'supreme', 'The divine lance the commander of the gods received from his mother Parvati.', 'Its thrust pierces any armour and the strongest foes.', 'Skandagiri', { glow: 0x7dffb0 });
  W('skanda_shakti', 'Shakti of Skanda', 'Kartikeya', 'astra', 'divine', 'The power-spear of the war god.', 'A spear of light that bursts in a ring of green fire.', 'Skandagiri', { cost: 50, glow: 0x7dffb0 });
  // --- Varuna, Agni, Vayu, Yama, Surya, the Nagas and Garuda
  W('varunastra', 'Varunastra', 'Varuna', 'astra', 'divine', 'The astra of the lord of the waters.', 'A torrent bursts from the earth and sweeps foes away.', 'Nagahrada (Chapter 4)', { cost: 45, glow: 0x6ad8ff });
  W('varuna_pasha', 'Varuna Pasha', 'Varuna', 'noose', 'divine', 'The noose of Varuna, which no being can escape.', 'Press G to bind a foe. Bound commanders can be judged.', 'Nagahrada (Chapter 4)', { glow: 0x6ad8ff });
  W('agneyastra', 'Agneyastra', 'Agni', 'astra', 'divine', 'The fire-astra of Agni, lord of flame.', 'Meteors of fire fall around your target.', 'Agnigiri (Chapter 3)', { cost: 45, glow: 0xff7a2a });
  W('vayavyastra', 'Vayavyastra', 'Vayu', 'astra', 'divine', 'The wind astra: a storm that lifts armies from the ground.', 'A whirlwind that hurls every foe in its path.', 'Vayu Shikhara (Chapter 2)', { cost: 40, glow: 0xdfefff });
  W('kaladanda', 'Kaladanda', 'Yama', 'staff', 'supreme', 'The staff of death of Yama. Whoever it strikes cannot escape their hour.', 'Weakened foes die at its touch.', 'Yamadvara (Chapter 5)', { glow: 0x8a9bff });
  W('suryastra', 'Suryastra', 'Surya', 'astra', 'divine', 'The light of the sun, focused into a weapon.', 'A blinding sunburst that stuns and burns.', 'Vayu Shikhara at dawn', { cost: 40, glow: 0xffe060 });
  W('nagastra', 'Nagastra', 'The Nagas', 'astra', 'celestial', 'Serpent arrows that bind and poison.', 'Serpents of light seek out five foes.', 'Nagahrada (Chapter 4)', { cost: 30, glow: 0x6aff9a });
  W('garudastra', 'Garudastra', 'Garuda', 'astra', 'celestial', 'The eagle astra, the bane of serpents.', 'A golden eagle of fire dives across the field.', 'Kshira Tirtha', { cost: 35, glow: 0xffc040 });
  W('parvatastra', 'Parvatastra', 'Himavat', 'astra', 'celestial', 'Summons the weight of mountains.', 'Boulders fall from the sky on your foes.', 'Himavat', { cost: 35, glow: 0xc8b8a0 });
  W('sammohana', 'Sammohana Astra', 'The Gandharvas', 'astra', 'celestial', 'An astra of enchanted sleep.', 'Every foe near you falls into a trance.', 'Pushkara', { cost: 30, glow: 0xff9ad0 });

  /* damage of one normal strike */
  LG.weaponDamage = function (id) { var w = LG.WEAPONS[id]; return 14 * LG.RARITY[w.rar].mult; };

  /* ---------------------------------------------------------------- weapon models */
  var cache = {};
  function gm(c, o) { o = o || {}; return LG.m(c, { r: o.r == null ? 0.25 : o.r, m: o.m == null ? 1 : o.m, s: o.s || S.GOLD, sc: o.sc || 12, b: 0.006, fade: 10, e: o.e, ei: o.ei }); }
  function add(g, geo, mat, x, y, z, rx, ry, rz) { var m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.rotation.set(rx || 0, ry || 0, rz || 0); m.castShadow = true; g.add(m); return m; }
  function glowM(c, i) { return new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i == null ? 2.2 : i, roughness: 0.3, metalness: 0.2, toneMapped: true }); }
  function bladeShape(len, w, curve) {
    var s = new THREE.Shape(); s.moveTo(-w * 0.5, 0);
    s.bezierCurveTo(-w * 0.55, len * 0.4, -w * 0.4 + curve, len * 0.8, curve * 1.4, len);
    s.bezierCurveTo(w * 0.35 + curve, len * 0.75, w * 0.6, len * 0.4, w * 0.5, 0); s.lineTo(-w * 0.5, 0);
    var g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1, curveSegments: 10 });
    g.translate(0, 0, -0.006); return g;
  }
  function grip(g, len, M, guard) {
    add(g, new THREE.CylinderGeometry(0.022, 0.024, len, 10), M.wrap, 0, -len / 2, 0);
    for (var i = 0; i < 4; i++) add(g, new THREE.TorusGeometry(0.024, 0.005, 4, 12), M.gold, 0, -i * len / 4 - 0.02, 0, PI / 2);
    add(g, new THREE.SphereGeometry(0.04, 12, 8), M.gold, 0, -len - 0.02, 0);
    if (guard) { add(g, new THREE.BoxGeometry(guard, 0.035, 0.05), M.gold, 0, 0.01, 0); [-1, 1].forEach(function (k) { add(g, new THREE.SphereGeometry(0.025, 8, 6), M.gold, k * guard / 2, 0.01, 0); }); }
  }
  LG.weaponMesh = function (id) {
    var w = LG.WEAPONS[id]; if (!w) return new THREE.Group();
    var g = new THREE.Group(); g.name = id;
    var M = { gold: gm(0xffc45a), steel: gm(0xd8dde4, { s: S.PLATE, r: 0.2 }), dark: gm(0x2a2a30, { r: 0.4, s: S.PLATE }), wrap: LG.m(0x5a1a14, { r: 0.7, s: S.SILK, sc: 20 }), wood: LG.m(0x5a3a20, { r: 0.6, s: S.WOOD, sc: 8 }), gem: LG.m(0xd0102a, { r: 0.1, m: 0.2, e: 0x800010, ei: 0.6 }), gemB: LG.m(0x2a60ff, { r: 0.1, m: 0.2, e: 0x1030a0, ei: 0.8 }) };
    var GL = w.glow ? glowM(w.glow, 1.6) : null;
    var c = w.cls;
    if (id === 'khadga' || id === 'durga_khadga' || id === 'nandaka' || id === 'chandrahas') {
      grip(g, 0.2, M, 0.2);
      var curve = id === 'chandrahas' ? 0.28 : id === 'khadga' ? 0.08 : 0.04;
      var bl = add(g, bladeShape(id === 'nandaka' ? 1.0 : 0.88, id === 'khadga' ? 0.1 : 0.085, curve), id === 'durga_khadga' ? gm(0xe8d8d0, { s: S.PLATE, r: 0.18 }) : M.steel, 0, 0.03, 0);
      if (GL) { var edge = add(g, bladeShape(id === 'nandaka' ? 1.0 : 0.88, 0.03, curve), GL, 0.0, 0.05, 0.012); edge.scale.set(1, 0.98, 0.2); }
      add(g, new THREE.SphereGeometry(0.028, 10, 8), id === 'nandaka' ? M.gemB : M.gem, 0, 0.03, 0.03);
    } else if (c === 'mace') {
      add(g, new THREE.CylinderGeometry(0.026, 0.03, 0.9, 10), id === 'gada' ? M.dark : M.gold, 0, 0.3, 0);
      for (var i = 0; i < 6; i++) add(g, new THREE.TorusGeometry(0.032, 0.007, 4, 12), M.gold, 0, -0.05 + i * 0.14, 0, PI / 2);
      var head = LG.lathe([[0.04, 0], [0.16, 0.06], [0.2, 0.16], [0.18, 0.26], [0.1, 0.32], [0.05, 0.36], [0.07, 0.4], [0.01, 0.48]], 16);
      var hp = head.attributes.position; for (i = 0; i < hp.count; i++) { var a = Math.atan2(hp.getZ(i), hp.getX(i)), kk = 1 + Math.pow(Math.abs(Math.cos(a * 4)), 6) * 0.12; hp.setX(i, hp.getX(i) * kk); hp.setZ(i, hp.getZ(i) * kk); }
      head.computeVertexNormals();
      add(g, head, id === 'gada' ? M.dark : M.gold, 0, 0.72, 0);
      add(g, new THREE.TorusGeometry(0.2, 0.012, 6, 24), M.gold, 0, 0.88, 0, PI / 2);
      if (GL) add(g, new THREE.SphereGeometry(0.05, 10, 8), GL, 0, 1.2, 0);
      add(g, new THREE.SphereGeometry(0.035, 8, 6), M.gold, 0, -0.17, 0);
    } else if (c === 'spear' || c === 'trident' || c === 'staff') {
      var long = c === 'staff' ? 1.9 : 2.2;
      add(g, new THREE.CylinderGeometry(0.022, 0.026, long, 10), c === 'staff' && id === 'kaladanda' ? M.dark : id === 'bhala' ? M.wood : M.gold, 0, long / 2 - 0.7, 0);
      for (i = 0; i < 5; i++) add(g, new THREE.TorusGeometry(0.03, 0.007, 4, 12), M.gold, 0, -0.5 + i * 0.45, 0, PI / 2);
      var top = long - 0.7;
      if (c === 'trident') {
        var tm = id === 'trishul' ? gm(0xdfe8f0, { s: S.PLATE, r: 0.12 }) : M.steel;
        add(g, LG.lathe([[0.03, 0], [0.07, 0.05], [0.05, 0.12], [0.035, 0.16]], 12), M.gold, 0, top, 0);
        // the three prongs: the centre straight, the outer two curving out then in
        var prong = function (side) {
          var pts = side === 0 ? [[0, 0, 0], [0, 0.3, 0], [0, 0.55, 0]] : [[0, 0, 0], [side * 0.14, 0.12, 0], [side * 0.17, 0.3, 0], [side * 0.11, 0.48, 0]];
          add(g, LG.tube(pts, function (t) { return 0.022 * (1 - t * 0.6); }, 12, 6), tm, 0, top + 0.15, 0);
          var tip = new THREE.ConeGeometry(0.035, 0.16, 4); var e = pts[pts.length - 1];
          add(g, tip, tm, e[0], top + 0.15 + e[1] + 0.07, 0, 0, PI / 4, side * -0.25);
        };
        prong(0); prong(-1); prong(1);
        if (id === 'trishul') {
          // the damaru drum tied below the prongs, a serpent coil, blue fire
          var dm = LG.lathe([[0.07, -0.08], [0.02, 0], [0.07, 0.08]], 12); add(g, dm, LG.m(0x8a5a2a, { r: 0.5, s: S.WOOD }), 0.08, top - 0.08, 0, 0, 0, PI / 2);
          add(g, new THREE.TorusGeometry(0.04, 0.012, 6, 16, PI * 3.6), LG.m(0x2a4a3a, { r: 0.3, s: S.SCALES, sc: 30, m: 0.4 }), 0, top - 0.3, 0, PI / 2);
          add(g, new THREE.SphereGeometry(0.06, 12, 8), GL, 0, top + 0.5, 0);
        }
        if (GL && id !== 'trishul') add(g, new THREE.SphereGeometry(0.04, 10, 8), GL, 0, top + 0.12, 0);
      } else if (c === 'spear') {
        var leaf = new THREE.SphereGeometry(0.09, 12, 8); leaf.scale(0.7, 3.2, 0.18);
        add(g, leaf, id === 'vel' ? gm(0xffd060, { r: 0.15 }) : M.steel, 0, top + 0.28, 0);
        if (id === 'vel') { leaf = new THREE.SphereGeometry(0.15, 14, 10); leaf.scale(1, 2.6, 0.2); add(g, leaf, gm(0xffd060, { r: 0.15 }), 0, top + 0.38, 0); add(g, new THREE.SphereGeometry(0.035, 10, 8), GL, 0, top + 0.26, 0.04); }
        add(g, new THREE.ConeGeometry(0.05, 0.12, 8), M.gold, 0, top + 0.02, 0, PI);
        if (id !== 'bhala') add(g, new THREE.TorusGeometry(0.06, 0.01, 6, 16), M.gold, 0, top + 0.03, 0, PI / 2);
        if (GL && id !== 'vel') add(g, new THREE.ConeGeometry(0.02, 0.4, 6), GL, 0, top + 0.3, 0);
      } else {
        // staffs: Kaladanda's skull-crowned black rod / Brahmadanda's lotus crown
        if (id === 'kaladanda') { add(g, new THREE.SphereGeometry(0.1, 14, 10), LG.m(0x1a1a24, { r: 0.3, m: 0.6, s: S.PLATE }), 0, top + 0.1, 0); [-1, 1].forEach(function (k) { add(g, LG.tube([[0, 0, 0], [k * 0.12, 0.05, 0], [k * 0.2, 0.18, 0]], 0.02, 8, 5), M.dark, 0, top + 0.14, 0); }); add(g, new THREE.SphereGeometry(0.05, 10, 8), GL, 0, top + 0.26, 0); }
        else { for (i = 0; i < 8; i++) { var p = new THREE.SphereGeometry(0.06, 10, 8, 0, PI * 2, 0, PI / 2); p.scale(0.7, 1.8, 0.35); add(g, p, M.gold, Math.cos(i / 8 * PI * 2) * 0.05, top, Math.sin(i / 8 * PI * 2) * 0.05, 0.5 * Math.sin(i / 8 * PI * 2), 0, -0.5 * Math.cos(i / 8 * PI * 2)); } add(g, new THREE.SphereGeometry(0.05, 10, 8), GL, 0, top + 0.06, 0); }
      }
    } else if (c === 'axe') {
      add(g, new THREE.CylinderGeometry(0.024, 0.028, 1.2, 10), M.wood, 0, 0.3, 0);
      var ax = new THREE.Shape(); ax.moveTo(0, 0); ax.quadraticCurveTo(0.3, -0.05, 0.36, -0.2); ax.quadraticCurveTo(0.4, 0.1, 0.36, 0.36); ax.quadraticCurveTo(0.3, 0.2, 0, 0.16); ax.lineTo(0, 0);
      var ag = new THREE.ExtrudeGeometry(ax, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 });
      add(g, ag, gm(0xdfe6ee, { s: S.PLATE, r: 0.15 }), 0.02, 0.62, -0.01);
      add(g, new THREE.TorusGeometry(0.04, 0.012, 6, 12), M.gold, 0, 0.7, 0, PI / 2);
      if (GL) add(g, new THREE.SphereGeometry(0.035, 10, 8), GL, 0.02, 0.75, 0.03);
    } else if (c === 'thunder') {
      // the Vajra: a central grip and two five-pronged lotus heads that close like claws
      add(g, new THREE.CylinderGeometry(0.03, 0.03, 0.16, 12), M.gold, 0, 0, 0);
      add(g, new THREE.SphereGeometry(0.05, 14, 10), M.gold, 0, 0, 0);
      [-1, 1].forEach(function (k) {
        add(g, LG.lathe([[0.03, 0], [0.065, 0.04], [0.07, 0.08], [0.04, 0.11]], 12), M.gold, 0, k * 0.08, 0, k < 0 ? PI : 0);
        for (var j = 0; j < 5; j++) { var a2 = j / 5 * PI * 2, x = Math.cos(a2) * 0.06, z = Math.sin(a2) * 0.06; var pr = j === 0 ? [[0, 0, 0], [0, k * 0.18, 0], [0, k * 0.32, 0]] : [[x, 0, z], [x * 1.9, k * 0.12, z * 1.9], [x * 1.2, k * 0.25, z * 1.2], [0, k * 0.32, 0]]; add(g, LG.tube(pr, 0.012, 12, 5), M.gold, 0, k * 0.17, 0); }
        add(g, new THREE.ConeGeometry(0.025, 0.08, 6), M.gold, 0, k * 0.53, 0, k < 0 ? PI : 0);
        add(g, new THREE.SphereGeometry(0.045, 10, 8), GL, 0, k * 0.37, 0);
      });
      g.userData.center = true;
    } else if (c === 'disc') {
      // the wheel: a ring of serrated teeth with spokes, spun about its axis
      var spin = new THREE.Group(); g.add(spin);
      var R = id === 'sudarshana' ? 0.32 : 0.26;
      add(spin, new THREE.TorusGeometry(R, 0.03, 8, 48), M.gold, 0, 0, 0);
      add(spin, new THREE.TorusGeometry(R * 0.4, 0.02, 6, 24), M.gold, 0, 0, 0);
      for (i = 0; i < (id === 'sudarshana' ? 24 : 16); i++) { var aa = i / (id === 'sudarshana' ? 24 : 16) * PI * 2; add(spin, new THREE.ConeGeometry(0.03, 0.09, 4), M.steel, Math.cos(aa) * (R + 0.05), Math.sin(aa) * (R + 0.05), 0, 0, 0, aa - PI / 2); }
      for (i = 0; i < 8; i++) { var ab = i / 8 * PI * 2; add(spin, new THREE.BoxGeometry(0.015, R * 0.6, 0.012), M.gold, Math.cos(ab) * R * 0.7, Math.sin(ab) * R * 0.7, 0, 0, 0, ab - PI / 2); }
      add(spin, new THREE.SphereGeometry(0.06, 12, 8), GL || M.gold, 0, 0, 0);
      if (GL) { var fire = new THREE.Mesh(new THREE.RingGeometry(R * 1.05, R * 1.5, 48), new THREE.MeshBasicMaterial({ map: LG.fireRingTex(), color: w.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); spin.add(fire); }
      g.userData.spin = spin;
      spin.position.y = 0.06; g.userData.center = true;
    } else if (c === 'bow') {
      // a recurve bow along +Y with a taut string and a gold grip
      var len = id === 'pinaka' || id === 'sharanga' ? 1.5 : 1.3;
      var pts = []; for (i = 0; i <= 12; i++) { var t = i / 12 * 2 - 1; pts.push([Math.pow(Math.abs(t), 1.6) * -0.14 + (Math.abs(t) > 0.85 ? (Math.abs(t) - 0.85) * 0.9 : 0), t * len / 2, 0]); }
      var bm = id === 'dhanush' ? M.wood : id === 'indradhanush' ? LG.m(0xffffff, { r: 0.2, m: 0.5, e: 0x5a3a8a, ei: 0.6 }) : id === 'pinaka' ? gm(0x9ab8d8, { s: S.PLATE }) : M.gold;
      add(g, LG.tube(pts, function (t) { return 0.022 * (1 - Math.abs(t - 0.5) * 0.9); }, 30, 6), bm, 0, 0, 0);
      add(g, new THREE.CylinderGeometry(0.003, 0.003, len * 0.96, 3), LG.m(0xf0f0e0, { r: 0.4, e: w.glow || 0, ei: 0.8 }), 0.06, 0, 0);
      add(g, new THREE.CylinderGeometry(0.03, 0.03, 0.16, 10), M.gold, -0.005, 0, 0);
      if (id === 'indradhanush') { var cols = [0xff3030, 0xff9a20, 0xffe030, 0x40e050, 0x30a0ff, 0x5050ff, 0xb050ff]; cols.forEach(function (cc, k) { var arc = new THREE.TorusGeometry(len * 0.48, 0.006, 4, 32, PI * 0.8); add(g, arc, glowM(cc, 1.2), -0.12 - k * 0.012, 0, 0, 0, 0, PI * 0.6); }); }
      if (GL) [-1, 1].forEach(function (k) { add(g, new THREE.SphereGeometry(0.03, 8, 6), GL, -0.08, k * len * 0.48, 0); });
      g.userData.bow = true;
    } else if (c === 'noose') {
      add(g, new THREE.TorusGeometry(0.16, 0.014, 8, 32), LG.m(0x5ac8d8, { r: 0.3, m: 0.4, e: 0x2a6a8a, ei: 0.7, s: S.SCALES, sc: 40 }), 0, 0.15, 0);
      add(g, LG.tube([[0, 0, 0], [0.05, -0.15, 0.02], [0, -0.3, 0]], 0.012, 10, 5), LG.m(0x5ac8d8, { r: 0.3, m: 0.4 }), 0, 0, 0);
    } else {
      // astras have no body: a sphere of light gathered in the palm
      add(g, new THREE.SphereGeometry(0.07, 12, 10), glowM(w.glow || 0xffffff, 3), 0, 0.05, 0);
      g.userData.astra = true;
    }
    return g;
  };
  /* an icon for the inventory: a little canvas drawing per class, tinted by rarity */
  LG.weaponIcon = function (id) {
    if (cache['ic' + id]) return cache['ic' + id];
    var w = LG.WEAPONS[id], col = LG.RARITY[w.rar].color, c = document.createElement('canvas'); c.width = c.height = 96;
    var g = c.getContext('2d'); g.translate(48, 48); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round';
    g.shadowColor = col; g.shadowBlur = 10;
    var cl = w.cls;
    g.beginPath();
    if (cl === 'blade') { g.rotate(-PI / 4); g.moveTo(0, 34); g.lineTo(0, 18); g.moveTo(-10, 18); g.lineTo(10, 18); g.moveTo(-5, 16); g.quadraticCurveTo(-7, -14, w.id === 'chandrahas' ? 14 : 2, -36); g.quadraticCurveTo(7, -14, 5, 16); }
    else if (cl === 'mace') { g.rotate(-PI / 4); g.moveTo(0, 36); g.lineTo(0, -8); g.stroke(); g.beginPath(); g.ellipse(0, -20, 12, 15, 0, 0, PI * 2); }
    else if (cl === 'spear') { g.rotate(-PI / 4); g.moveTo(0, 38); g.lineTo(0, -12); g.moveTo(0, -12); g.quadraticCurveTo(-9, -22, 0, -40); g.quadraticCurveTo(9, -22, 0, -12); }
    else if (cl === 'trident') { g.moveTo(0, 40); g.lineTo(0, -20); g.moveTo(0, -20); g.lineTo(0, -40); g.moveTo(-16, -38); g.quadraticCurveTo(-18, -14, 0, -12); g.quadraticCurveTo(18, -14, 16, -38); }
    else if (cl === 'axe') { g.rotate(-PI / 6); g.moveTo(0, 38); g.lineTo(0, -30); g.stroke(); g.beginPath(); g.moveTo(0, -28); g.quadraticCurveTo(26, -34, 24, -12); g.quadraticCurveTo(20, -6, 0, -10); }
    else if (cl === 'thunder') { g.moveTo(0, -38); g.lineTo(0, 38); [-1, 1].forEach(function (k) { g.moveTo(-12, k * 12); g.quadraticCurveTo(-16, k * 28, 0, k * 38); g.moveTo(12, k * 12); g.quadraticCurveTo(16, k * 28, 0, k * 38); }); }
    else if (cl === 'disc') { g.arc(0, 0, 26, 0, PI * 2); g.moveTo(10, 0); g.arc(0, 0, 10, 0, PI * 2); for (var i = 0; i < 12; i++) { var a = i / 12 * PI * 2; g.moveTo(Math.cos(a) * 26, Math.sin(a) * 26); g.lineTo(Math.cos(a + 0.2) * 36, Math.sin(a + 0.2) * 36); } }
    else if (cl === 'bow') { g.moveTo(-6, -38); g.quadraticCurveTo(30, 0, -6, 38); g.moveTo(-6, -38); g.lineTo(-6, 38); g.moveTo(-26, 0); g.lineTo(26, 0); g.moveTo(26, 0); g.lineTo(18, -6); g.moveTo(26, 0); g.lineTo(18, 6); }
    else if (cl === 'staff') { g.rotate(-PI / 5); g.moveTo(0, 40); g.lineTo(0, -26); g.stroke(); g.beginPath(); g.arc(0, -32, 9, 0, PI * 2); }
    else if (cl === 'noose') { g.arc(0, -8, 20, 0, PI * 2); g.moveTo(0, 12); g.quadraticCurveTo(10, 26, 0, 40); }
    else { for (i = 0; i < 8; i++) { var b = i / 8 * PI * 2; g.moveTo(Math.cos(b) * 10, Math.sin(b) * 10); g.lineTo(Math.cos(b) * 36, Math.sin(b) * 36); } g.stroke(); g.beginPath(); g.arc(0, 0, 12, 0, PI * 2); g.fill(); }
    g.stroke();
    return (cache['ic' + id] = c.toDataURL());
  };

  /* ---------------------------------------------------------------- effects */
  LG.FX = function (scene) {
    var P = K.Particles(scene, 5000, {});
    var Psmoke = K.Particles(scene, 1200, { normal: true });
    var live = [], tmp = new V3(), tmp2 = new V3();
    var boltMat = new THREE.LineBasicMaterial({ color: 0xcfe8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    var fx = { P: P, Psmoke: Psmoke, hurt: null, flash: 0, shake: 0, light: new THREE.PointLight(0xbfdfff, 0, 60, 2) };
    scene.add(fx.light);
    var flashCol = new THREE.Color();
    function flashAt(p, c, i, d) { fx.light.position.copy(p); fx.light.position.y += 3; fx.light.color.set(c); fx.light.intensity = Math.max(fx.light.intensity, i); fx.light.distance = d || 60; }
    fx.flashAt = flashAt;
    /* a forked bolt from a to b */
    fx.bolt = function (a, b, color, width) {
      var pts = [], n = 14, dir = tmp.copy(b).sub(a), len = dir.length();
      for (var i = 0; i <= n; i++) { var t = i / n, j = (i === 0 || i === n) ? 0 : len * 0.06; pts.push(new V3(a.x + dir.x * t + (Math.random() - 0.5) * j, a.y + dir.y * t + (Math.random() - 0.5) * j, a.z + dir.z * t + (Math.random() - 0.5) * j)); }
      var geo = new THREE.BufferGeometry().setFromPoints(pts), line = new THREE.Line(geo, boltMat.clone()); line.material.color.set(color || 0xcfe8ff); line.frustumCulled = false; scene.add(line);
      // a glow core along the same path (a thin tube) for real thickness
      var tube = new THREE.Mesh(LG.tube(pts.map(function (p) { return [p.x, p.y, p.z]; }), width || 0.08, n * 2, 4), new THREE.MeshBasicMaterial({ color: color || 0xcfe8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      tube.frustumCulled = false; scene.add(tube);
      live.push({ t: 0, life: 0.28, update: function (e, dt) { var k = 1 - e.t / e.life; line.material.opacity = k; tube.material.opacity = k * 0.9; }, done: function () { scene.remove(line); scene.remove(tube); geo.dispose(); tube.geometry.dispose(); } });
      P.burst(b, 18, 9, color || 0xcfe8ff, 0.5, 0.3, 4);
      flashAt(b, color || 0xbfdfff, 6, 40);
    };
    // a ring that is bright along one line and fades away on both sides of it (additive, so black is clear)
    function softRing(r0, r1, seg, t0, len) {
      var K0 = [0, 0.1, 0.28, 0.62, 1, 0.3, 0], n = K0.length - 1, g = new THREE.RingGeometry(r0, r1, seg, n, t0, len), p = g.attributes.position, C = new Float32Array(p.count * 3);
      for (var i = 0; i < p.count; i++) { var row = Math.floor(i / (seg + 1)), u = (i % (seg + 1)) / seg, e = len < 6 ? Math.sin(u * PI) : 1, v = K0[row] * e; C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = v * v; }
      g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g;
    }
    LG.fxWarm = function () { var o = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }, g = new THREE.Group(); g.add(new THREE.Mesh(softRing(0.8, 1, 8, 0, PI * 2), new THREE.MeshBasicMaterial(Object.assign({ vertexColors: true }, o)))); g.add(new THREE.Mesh(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshBasicMaterial(o))); return g; };
    fx.ring = function (p, color, r0, r1, life, height) {
      var m = new THREE.Mesh(softRing(0.8, 1.03, 72, 0, PI * 2), new THREE.MeshBasicMaterial({ color: color, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      m.rotation.x = -PI / 2; m.position.copy(p); m.position.y += height || 0.2; scene.add(m);
      live.push({ t: 0, life: life || 0.6, update: function (e) { var k = e.t / e.life; m.scale.setScalar(r0 + (r1 - r0) * LG.easeOut(k)); m.material.opacity = 1 - k; }, done: function () { scene.remove(m); m.geometry.dispose(); } });
    };
    fx.dome = function (p, color, r, life) {
      var m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial({ color: color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      m.position.copy(p); scene.add(m);
      live.push({ t: 0, life: life || 1.4, update: function (e) { var k = e.t / e.life; m.scale.setScalar(r * LG.easeOut(k)); m.material.opacity = (1 - k) * 0.6; }, done: function () { scene.remove(m); } });
    };
    fx.slash = function (p, yaw, color, big) {
      // a crescent arc of light where the blade passed
      var m = new THREE.Mesh(softRing(1.2, big ? 2.6 : 2.0, 32, -0.9, 1.8), new THREE.MeshBasicMaterial({ vertexColors: true, color: color || 0xffe8c0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, opacity: 0.7 }));
      m.position.copy(p); m.rotation.set(-PI / 2 + 0.3, 0, yaw + PI / 2); scene.add(m);
      live.push({ t: 0, life: 0.22, update: function (e) { var k = e.t / e.life; m.material.opacity = 0.7 * (1 - k); m.scale.setScalar(1 + k * 0.3); }, done: function () { scene.remove(m); m.geometry.dispose(); } });
    };
    /* one arrow for everyone: a shaft with a leaf head and three vanes; the arrows of the gods burn at the tip */
    var AR = null, tipM = {};
    function arrowMesh(c, lit) {
      if (!AR) {
        var vane = new THREE.BoxGeometry(0.002, 0.055, 0.17).translate(0, 0.034, -0.44), v2 = vane.clone().rotateZ(2.094), v3 = vane.clone().rotateZ(-2.094);
        AR = { shaft: new THREE.CylinderGeometry(0.009, 0.009, 1.0, 7).rotateX(PI / 2), vanes: LG.joinGeo([vane, v2, v3]), head: new THREE.ConeGeometry(0.026, 0.13, 4).rotateY(PI / 4).scale(1, 1, 0.4).rotateX(PI / 2).translate(0, 0, 0.56),
          wood: new THREE.MeshStandardMaterial({ color: 0x8a6a40, roughness: 0.6 }), feather: new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 0.9 }) };
      }
      var g = new THREE.Group(), k = lit ? c : 'steel', m = tipM[k] || (tipM[k] = lit ? new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.4 }) : new THREE.MeshStandardMaterial({ color: 0xc8ccd4, roughness: 0.3, metalness: 0.8 }));
      g.add(new THREE.Mesh(AR.shaft, AR.wood), new THREE.Mesh(AR.vanes, AR.feather), new THREE.Mesh(AR.head, m)); return g;
    }
    function ballMesh(c) { var g = new THREE.Group(), k = 'b' + c, m = tipM[k] || (tipM[k] = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.2, roughness: 0.4 })); g.add(new THREE.Mesh(AR && AR.ball || (AR = AR || {}, AR.ball = new THREE.SphereGeometry(0.13, 12, 9)), m), LG.glowSprite(c, 0.9, 0.8)); return g; }
    /* a blow lands at p, travelling along dir: a flash, sparks thrown on past the target, dust. o: {metal, heavy, crit, small, color} */
    var pops = [], popN = 0; for (var pi = 0; pi < 6; pi++) { var ps = LG.glowSprite(0xfff0d0, 1, 0); ps.visible = false; scene.add(ps); pops.push({ s: ps, t: 1, r: 1 }); }
    fx.hit = function (p, dir, o) {
      o = o || {}; var n = o.small ? 5 : o.heavy ? 26 : 13, c = o.color || (o.metal ? 0xffe2a0 : 0xffc890), sp = o.heavy ? 11 : 7.5, q = pops[popN = (popN + 1) % pops.length];
      q.s.position.copy(p); q.t = 0; q.r = o.small ? 0.5 : o.heavy ? 1.7 : 1.0; q.s.material.color.set(o.color || 0xfff0d0); q.s.material.rotation = Math.random() * 6; q.s.visible = true;
      for (var i = 0; i < n; i++) { var v = sp * (0.35 + Math.random() * 0.8), sx = (Math.random() - 0.5) * 1.5, sy = Math.random() * 0.9 - 0.15, sz = (Math.random() - 0.5) * 1.5; P.spawn(p.x, p.y, p.z, (dir.x + sx) * v, (0.25 + sy) * v, (dir.z + sz) * v, i % 4 ? c : 0xffffff, 0.22 + Math.random() * 0.3, o.metal ? 0.065 : 0.09, o.metal ? 13 : 7, 2.2); }
      if (!o.small) Psmoke.burst(p, o.heavy ? 7 : 3, o.heavy ? 2.4 : 1.3, o.metal ? 0xb8b0a4 : 0x8a6a58, 0.45, o.heavy ? 0.7 : 0.42, -0.3);
      if (o.heavy || o.crit) flashAt(p, c, 3, 14);
    };
    /* projectile: {pos, vel, color, mesh?, life, r, dmg, kind, pierce, home(target), onHit} */
    fx.shoot = function (o) {
      var mesh = o.mesh;
      if (!mesh) mesh = o.ball ? ballMesh(o.color || 0xffffff) : arrowMesh(o.color || 0xffffff, !o.enemy || o.edmg == null);
      mesh.position.copy(o.pos); scene.add(mesh);
      var hit = {};
      live.push({ t: 0, life: o.life || 2.2, update: function (e, dt) {
        if (o.home && o.home.alive) { tmp.copy(o.home.pos); tmp.y += 1.2; tmp.sub(mesh.position).normalize().multiplyScalar(o.vel.length()); o.vel.lerp(tmp, Math.min(1, dt * 6)); }
        if (o.returnTo && e.t > (o.out || 0.7)) { tmp.copy(o.returnTo.pos || o.returnTo); tmp.y += 1.3; var d = tmp.sub(mesh.position); var L = d.length(); if (L < 1.2) { e.t = e.life; if (o.onReturn) o.onReturn(); return; } o.vel.copy(d.multiplyScalar(1 / L * Math.max(26, o.vel.length()))); }
        if (o.grav) o.vel.y -= o.grav * dt;
        mesh.position.addScaledVector(o.vel, dt);
        if (o.spin) mesh.rotation.y += dt * o.spin; else { tmp2.copy(mesh.position).add(o.vel); mesh.lookAt(tmp2); }
        if (Math.random() < 0.9) P.spawn(mesh.position.x, mesh.position.y, mesh.position.z, 0, 0, 0, o.color || 0xfff0d0, 0.25, o.trail || 0.25, 0, 1);
        var gy = LG.ground(mesh.position.x, mesh.position.z);
        if (mesh.position.y < gy && !o.returnTo) { if (o.onGround) o.onGround(mesh.position.clone()); e.t = e.life; P.burst(mesh.position, 8, 4, o.color || 0xffffff, 0.4, 0.2); return; }
        if (o.enemy) { if (fx.hitPlayer && fx.hitPlayer(mesh.position, o.r || 1, o.edmg || 22)) e.t = e.life; } else if (fx.hurtPoint) { var f = fx.hurtPoint(mesh.position, o.r || 0.9, o.dmg, o.kind || 'arrow', hit); if (f) { if (o.onHit) o.onHit(f, mesh.position.clone()); if (!o.pierce && !o.returnTo) e.t = e.life; } }
      }, done: function () { scene.remove(mesh); } });
      return mesh;
    };
    /* sustained area effects (astras): calls fx.hurtArea each tick */
    fx.area = function (o) { live.push({ t: 0, life: o.life, tick: 0, update: function (e, dt) { o.update(e, dt); e.tick -= dt; if (e.tick <= 0 && o.dps && fx.hurtArea) { e.tick = 0.25; fx.hurtArea(o.center(), o.r, o.dps * 0.25, o.kind, o); } }, done: o.done || function () {} }); };

    /* ---- the astras ---- */
    fx.astra = function (id, from, target, ctx) {
      var w = LG.WEAPONS[id], col = w.glow || 0xffffff, c = target ? target.clone() : from.clone();
      fx.shake = Math.max(fx.shake, 0.6);
      if (id === 'agneyastra') {
        // meteors of fire fall around the target for 4 seconds
        var n = 0;
        fx.area({ life: 4.5, r: 0, update: function (e, dt) { if (Math.random() < dt * 9) { var a = Math.random() * PI * 2, d = Math.random() * 14; var p = new V3(c.x + Math.cos(a) * d, c.y + 60, c.z + Math.sin(a) * d); var m = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffa040, toneMapped: false })); fx.shoot({ pos: p, vel: new V3((Math.random() - 0.5) * 6, -48, (Math.random() - 0.5) * 6), mesh: m, color: 0xff7a2a, trail: 1.4, r: 3, dmg: 0, life: 3, onGround: function (q) { P.burst(q, 40, 14, 0xff7a2a, 0.9, 0.6, 6); Psmoke.burst(q, 10, 3, 0x2a2420, 2.5, 2.2, -1.2); fx.ring(q, 0xff8a3a, 0.5, 7, 0.5); flashAt(q, 0xff7a2a, 8, 40); if (fx.hurtArea) fx.hurtArea(q, 5, 60 * (ctx && ctx.power || 1), 'fire'); K.audio.thud(0.7); } }); } } });
      } else if (id === 'varunastra') {
        // a torrent: a rising column of water that sweeps outward as a wave
        fx.area({ life: 3.2, r: 9, dps: 55, kind: 'water', push: 18, center: function () { return c; }, update: function (e, dt) {
          for (var i = 0; i < 40; i++) { var a = Math.random() * PI * 2, d = Math.random() * (3 + e.t * 4); P.spawn(c.x + Math.cos(a) * d, c.y + Math.random() * 2, c.z + Math.sin(a) * d, Math.cos(a) * 6, 8 + Math.random() * 16, Math.sin(a) * 6, 0x7ad8ff, 1.4, 0.5, 14, 0.5); }
          if (Math.random() < dt * 3) fx.ring(c, 0x8ae0ff, 2, 16, 0.9);
        } });
        flashAt(c, 0x6ad8ff, 6, 50);
      } else if (id === 'vayavyastra') {
        // a whirlwind that moves forward from the hero and lifts foes
        var dir = c.clone().sub(from).setY(0).normalize(), pos = from.clone().addScaledVector(dir, 4);
        fx.area({ life: 5, r: 6, dps: 30, kind: 'wind', lift: 9, center: function () { return pos; }, update: function (e, dt) {
          pos.addScaledVector(dir, dt * 9); pos.y = LG.ground(pos.x, pos.z);
          for (var i = 0; i < 30; i++) { var h = Math.random() * 16, a = Math.random() * PI * 2 + e.t * 8, r = 0.8 + h * 0.35; P.spawn(pos.x + Math.cos(a) * r, pos.y + h, pos.z + Math.sin(a) * r, -Math.sin(a) * 14, 3, Math.cos(a) * 14, 0xe8f2ff, 0.5, 0.45, 0, 2); }
          if (Math.random() < 0.4) Psmoke.spawn(pos.x, pos.y + 0.5, pos.z, (Math.random() - 0.5) * 6, 4, (Math.random() - 0.5) * 6, 0xa89880, 1.5, 2.5, -1, 1);
        } });
      } else if (id === 'brahmastra' || id === 'brahmashira') {
        // a star falls from the zenith: silence, then a white dome that erases
        var stars = id === 'brahmashira' ? 4 : 1;
        for (var s = 0; s < stars; s++) (function (s) {
          var sc = c.clone(); if (stars > 1) { sc.x += Math.cos(s / 4 * PI * 2) * 22; sc.z += Math.sin(s / 4 * PI * 2) * 22; sc.y = LG.ground(sc.x, sc.z); }
          var star = LG.glowSprite(0xfff6e0, 8); star.position.set(sc.x, sc.y + 220, sc.z); scene.add(star);
          var t0 = 0;
          live.push({ t: 0, life: 1.4 + s * 0.3, update: function (e, dt) { var k = LG.easeIn(e.t / e.life); star.position.y = sc.y + 220 * (1 - k); star.scale.setScalar(8 + k * 20); P.spawn(star.position.x, star.position.y, star.position.z, 0, 20, 0, 0xffe8c0, 0.8, 3, 0, 1); }, done: function () {
            scene.remove(star);
            fx.dome(sc, 0xfff2d8, 40, 1.8); fx.ring(sc, 0xffe0a0, 2, 70, 1.6); fx.ring(sc, 0xffffff, 2, 50, 1.0, 1);
            P.burst(sc, 300, 40, 0xfff0d0, 1.6, 1.2, 2); Psmoke.burst(sc, 60, 14, 0x8a7a6a, 4, 6, -0.6);
            fx.flash = 1; fx.shake = 2.2; flashAt(sc, 0xfff0d0, 30, 200);
            if (fx.hurtArea) fx.hurtArea(sc, 34, 2200, 'brahma');
            K.audio.thud(2); K.audio.noise(3.5, { vol: 0.6, freq: 900, slide: 40 });
          } });
        })(s);
      } else if (id === 'pashupatastra' || id === 'trishul') {
        // a serpent of blue fire coils outward from the hero, devouring every foe
        var head = from.clone(); head.y += 2; var ang = 0;
        fx.area({ life: id === 'trishul' ? 4 : 5.5, r: 7, dps: id === 'trishul' ? 220 : 160, kind: 'shiva', center: function () { return head; }, update: function (e, dt) {
          ang += dt * 2.2; var rr = 4 + e.t * 7; head.set(from.x + Math.cos(ang) * rr, from.y + 2 + Math.sin(e.t * 3) * 1.5, from.z + Math.sin(ang) * rr);
          for (var i = 0; i < 40; i++) P.spawn(head.x + (Math.random() - 0.5) * 2, head.y + (Math.random() - 0.5) * 2, head.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 3, 2 + Math.random() * 3, (Math.random() - 0.5) * 3, Math.random() < 0.3 ? 0xffffff : 0x6ad8ff, 1.2, 0.9, -2, 1);
          flashAt(head, 0x7ad8ff, 10, 50);
          if (Math.random() < dt * 4) { var t2 = head.clone(); t2.x += (Math.random() - 0.5) * 16; t2.z += (Math.random() - 0.5) * 16; t2.y = LG.ground(t2.x, t2.z); fx.bolt(head.clone(), t2, 0x9fe8ff, 0.12); }
        } });
        fx.dome(from, 0x8ad8ff, 18, 1.2); fx.flash = 0.6;
      } else if (id === 'narayanastra') {
        fx.area({ life: 5, r: 0, update: function (e, dt) {
          if (Math.random() < dt * 14) { var a = Math.random() * PI * 2, d = 4 + Math.random() * 26; var p = new V3(c.x + Math.cos(a) * d, c.y + 40, c.z + Math.sin(a) * d); var dm = LG.weaponMesh('durga_chakra'); dm.scale.setScalar(2); fx.shoot({ pos: p, vel: new V3(0, -38, 0), mesh: dm, spin: 30, color: 0xffd06a, r: 4, dmg: 0, life: 2.4, onGround: function (q) { P.burst(q, 26, 10, 0xffd06a, 0.6, 0.4, 5); fx.ring(q, 0xffd06a, 0.5, 6, 0.4); if (fx.hurtArea) fx.hurtArea(q, 4.5, 90, 'vishnu'); } }); }
        } });
        fx.dome(from, 0xffd06a, 12, 1.0);
      } else if (id === 'indrastra') {
        fx.area({ life: 3.5, r: 0, update: function (e, dt) { if (Math.random() < dt * 30) { var a = Math.random() * PI * 2, d = Math.random() * 22; var p = new V3(from.x + Math.cos(a) * d, from.y + 45, from.z + Math.sin(a) * d); fx.shoot({ pos: p, vel: new V3(0, -70, 0), color: 0x9fd8ff, r: 1.4, dmg: 45, kind: 'arrow', life: 1.4, onGround: function (q) { P.burst(q, 6, 4, 0x9fd8ff, 0.3, 0.2); } }); } } });
        for (var b = 0; b < 4; b++) fx.bolt(new V3(from.x + (Math.random() - 0.5) * 30, from.y + 60, from.z + (Math.random() - 0.5) * 30), new V3(from.x + (Math.random() - 0.5) * 20, from.y, from.z + (Math.random() - 0.5) * 20));
      } else if (id === 'vasavi') {
        var spear = LG.weaponMesh('vel'); spear.scale.setScalar(2.2);
        var tgt = ctx && ctx.target;
        fx.shoot({ pos: from.clone().add(new V3(0, 3, 0)), vel: c.clone().sub(from).normalize().multiplyScalar(60), mesh: spear, home: tgt, color: 0xbfe8ff, trail: 0.8, r: 2.2, dmg: 4000, kind: 'vasavi', life: 3, onHit: function (f, p) { fx.dome(p, 0xbfe8ff, 10, 0.8); fx.bolt(new V3(p.x, p.y + 60, p.z), p, 0xffffff, 0.3); fx.flash = 0.7; } });
      } else if (id === 'skanda_shakti') {
        fx.shoot({ pos: from.clone().add(new V3(0, 2, 0)), vel: c.clone().sub(from).setY(0).normalize().multiplyScalar(40), color: 0x7dffb0, trail: 1, r: 2, dmg: 120, kind: 'skanda', pierce: true, life: 1.2, onGround: function (q) { fx.ring(q, 0x7dffb0, 1, 14, 0.8); if (fx.hurtArea) fx.hurtArea(q, 8, 140, 'skanda'); } });
        setTimeout(function () { var q = c.clone(); fx.ring(q, 0x7dffb0, 1, 16, 0.9); P.burst(q, 120, 16, 0x7dffb0, 1, 0.6, 3); if (fx.hurtArea) fx.hurtArea(q, 10, 160, 'skanda'); }, 350);
      } else if (id === 'suryastra') {
        var sun = LG.glowSprite(0xfff0a0, 2); sun.position.copy(from).add(new V3(0, 5, 0)); scene.add(sun);
        live.push({ t: 0, life: 1.2, update: function (e) { sun.scale.setScalar(2 + e.t * 60); sun.material.opacity = 1 - e.t / e.life; }, done: function () { scene.remove(sun); } });
        fx.flash = 0.9; if (fx.hurtArea) fx.hurtArea(from, 24, 110, 'sun', { stun: 5 });
      } else if (id === 'nagastra') {
        var k2 = 0; for (var i2 = 0; i2 < 5; i2++) { var tg2 = ctx && ctx.targets && ctx.targets[i2]; fx.shoot({ pos: from.clone().add(new V3((Math.random() - 0.5) * 2, 2.5, (Math.random() - 0.5) * 2)), vel: new V3((Math.random() - 0.5) * 20, 14, (Math.random() - 0.5) * 20), home: tg2, color: 0x6aff9a, trail: 0.6, r: 1.4, dmg: 90, kind: 'naga', life: 3 }); }
      } else if (id === 'garudastra') {
        var gdir = c.clone().sub(from).setY(0).normalize(), gp = from.clone().addScaledVector(gdir, -10); gp.y += 14;
        var eagle = new THREE.Group(); [-1, 1].forEach(function (k) { var wing = new THREE.Mesh(new THREE.ConeGeometry(1.2, 7, 3), new THREE.MeshBasicMaterial({ color: 0xffb040, toneMapped: false, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending })); wing.rotation.z = k * PI / 2; wing.position.x = k * 3.5; eagle.add(wing); }); eagle.add(LG.glowSprite(0xffd060, 6));
        fx.shoot({ pos: gp, vel: gdir.multiplyScalar(36).add(new V3(0, -4, 0)), mesh: eagle, color: 0xffb040, trail: 2, r: 5, dmg: 120, pierce: true, kind: 'garuda', life: 2.5 });
      } else if (id === 'parvatastra') {
        fx.area({ life: 3, r: 0, update: function (e, dt) { if (Math.random() < dt * 8) { var a = Math.random() * PI * 2, d = Math.random() * 16; var rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.2 + Math.random(), 0), LG.m(0x7a7064, { r: 0.9, s: S.ROCK, sc: 1, b: 0.06 })); fx.shoot({ pos: new V3(c.x + Math.cos(a) * d, c.y + 50, c.z + Math.sin(a) * d), vel: new V3(0, -40, 0), mesh: rock, spin: 3, color: 0xc8b8a0, trail: 0.1, r: 2.6, dmg: 0, life: 3, onGround: function (q) { Psmoke.burst(q, 14, 5, 0x9a8a78, 2, 2.4, -1); fx.ring(q, 0xc8b8a0, 0.5, 6, 0.4); if (fx.hurtArea) fx.hurtArea(q, 4, 80, 'rock'); K.audio.thud(0.8); } }); } } });
      } else if (id === 'sammohana') {
        fx.ring(from, 0xff9ad0, 1, 26, 1.6); fx.ring(from, 0xffd0f0, 1, 20, 1.2, 1.5);
        for (var j = 0; j < 160; j++) { var aa = Math.random() * PI * 2, dd = Math.random() * 22; P.spawn(from.x + Math.cos(aa) * dd, from.y + 0.5 + Math.random() * 3, from.z + Math.sin(aa) * dd, 0, 0.6, 0, 0xffb0e0, 3, 0.4, -0.2, 0.5); }
        if (fx.hurtArea) fx.hurtArea(from, 22, 5, 'trance', { stun: 8 });
      }
      K.audio.tone(110, 2.5, { type: 'sawtooth', vol: 0.12, slide: 55 }); K.audio.tone(220, 1.8, { type: 'triangle', vol: 0.1, delay: 0.05 });
    };

    fx.update = function (dt, pxScale) {
      for (var i = live.length - 1; i >= 0; i--) { var e = live[i]; e.t += dt; e.update(e, dt); if (e.t >= e.life) { if (e.done) e.done(); live.splice(i, 1); } }
      for (var pj = 0; pj < pops.length; pj++) { var q = pops[pj]; if (q.t >= 1) continue; q.t += dt / 0.13; if (q.t >= 1) { q.s.visible = false; continue; } q.s.scale.setScalar(q.r * (0.5 + q.t * 0.9)); q.s.material.opacity = (1 - q.t) * 0.95; }
      P.update(dt, pxScale); Psmoke.update(dt, pxScale);
      fx.light.intensity *= Math.exp(-dt * 6);
      fx.flash *= Math.exp(-dt * 3.5); fx.shake *= Math.exp(-dt * 4);
    };
    fx.clear = function () { for (var i = live.length - 1; i >= 0; i--) { if (live[i].done) live[i].done(); } live.length = 0; };
    return fx;
  };
})();
