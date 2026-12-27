/* =====================================================================================
   THE LAND OF THE GODS · foes and armies.

   Champions (full rigs, from LG.buildPerson, with horns, tusks, armour and their own AI):
     rakshasa, asura, soldier, wraith (Vayu), flame (Agni), yamaduta (Yama), and the bosses
     Ghoravaktra the rakshasa lord, King Durjaya, the Flame Warden, the Makara of the lake,
     the Kirata (a hunter who is more than he seems).
   Within a type they fight in different ways (LG.ROLES): swordsmen who step in and out, shield bearers, spearmen,
   archers or casters who keep their distance, and brutes who charge. They surround you and take turns.
   Armies: dozens of soldiers per side on LG.Cast (sculpted, armoured men drawn by instancing), in ranks, with shields, spears,
   swords and archers. Defeated commanders kneel: you judge them.
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, K = OASIS.Kit, PI = Math.PI, S = LG.S;
  var V3 = THREE.Vector3;

  LG.FOE_TYPES = {
    rakshasa: { name: 'Rakshasa', hp: 140, dmg: 16, speed: 4.6, scale: 1.32, reach: 2.8, weapon: 'gada', palette: { skin: 0x3e5a52, silk: 0x2a1a14, silk2: 0x6a2a1a, armour: 0x4a3a2a, gold: 0x9a7a3a, hair: 0x6a1a0c }, horns: true, tusks: true, xp: 30 },
    asura: { name: 'Asura warrior', hp: 110, dmg: 14, speed: 5, scale: 1.16, reach: 3.4, weapon: 'bhala', palette: { skin: 0x7a2a26, silk: 0x1a1016, silk2: 0x3a1020, armour: 0x2a2228, gold: 0x8a6a30, hair: 0x0a0606 }, horns: true, xp: 24, armour: true },
    soldier: { name: 'Marudesha soldier', hp: 80, dmg: 11, speed: 5.2, scale: 1.0, reach: 2.6, weapon: 'khadga', palette: { skin: 0xb07a52, silk: 0x7a1a2a, silk2: 0xd8b070, armour: 0x9a8a70 }, crown: 'turban', xp: 16, armour: true },
    wraith: { name: 'Storm wraith', hp: 90, dmg: 13, speed: 7, scale: 1.1, reach: 2.6, weapon: null, ghost: 0xdfefff, xp: 22, float: 1.2 },
    flame: { name: 'Child of Agni', hp: 110, dmg: 15, speed: 5.4, scale: 1.15, reach: 2.6, weapon: 'khadga', ghost: 0xff7a2a, xp: 26 },
    yamaduta: { name: 'Yamaduta', hp: 140, dmg: 17, speed: 4.8, scale: 1.25, reach: 3.2, weapon: 'kaladanda', palette: { skin: 0x2a3456, silk: 0x0a0a14, silk2: 0x1a1a3a, armour: 0x1a1a24, gold: 0x5a6aa0, hair: 0x050508 }, horns: true, xp: 32 },
    asura_raider: { name: 'Asura raider', hp: 90, dmg: 12, speed: 5.4, scale: 1.12, reach: 2.6, weapon: 'khadga', palette: { skin: 0x5a2a3a, silk: 0x1a1016, silk2: 0x3a1020, armour: 0x2a2228, gold: 0x8a6a30 }, horns: true, xp: 20 },
    // bosses
    ghoravaktra: { name: 'Ghoravaktra, Lord of Rakshasas', hp: 1100, dmg: 26, speed: 5, scale: 1.95, reach: 4.2, weapon: 'gada', boss: true, palette: { skin: 0x2e4a40, silk: 0x1a0a08, silk2: 0x8a1a12, armour: 0x3a2a1a, gold: 0xb08a3a, hair: 0x8a200c }, horns: true, tusks: true, crown: 'kirita', xp: 300 },
    durjaya: { name: 'Durjaya, King of Marudesha', hp: 1300, dmg: 22, speed: 6, scale: 1.08, reach: 3, weapon: 'durga_khadga', boss: true, palette: { skin: 0xa8744c, silk: 0x5a0a1a, silk2: 0xffc060, armour: 0xc8a050, gold: 0xffc04a }, crown: 'turban', beard: true, xp: 400, armour: true },
    warden: { name: 'The Flame Warden of Agni', hp: 1500, dmg: 24, speed: 5, scale: 2.3, reach: 4.6, weapon: 'parashu', boss: true, ghost: 0xff6a20, xp: 450 },
    makara: { name: 'The Makara of Varuna', hp: 1800, dmg: 28, speed: 6, scale: 1, reach: 6, boss: true, beast: 'makara', xp: 500 },
    storm: { name: 'Marut, the Storm Spirit', hp: 1200, dmg: 22, speed: 8, scale: 2.0, reach: 4, weapon: null, boss: true, ghost: 0xcfe8ff, float: 2, xp: 380 },
    kirata: { name: 'The Kirata', hp: 2600, dmg: 30, speed: 6.5, scale: 1.25, reach: 3.2, weapon: 'pinaka', boss: true, palette: { skin: 0x3a3440, silk: 0xc89040, silk2: 0x2a1a10, armour: 0x5a4a30, gold: 0xa08040, hair: 0x0a0808 }, kirata: true, xp: 900 },
    yama: { name: 'The Messenger of Yama', hp: 1600, dmg: 26, speed: 5.2, scale: 1.9, reach: 4, weapon: 'kaladanda', boss: true, palette: { skin: 0x1a2446, silk: 0x0a0a14, silk2: 0x2a2a5a, armour: 0x14141e, gold: 0x6a7ab0 }, horns: true, crown: 'kirita', xp: 500 }
  };

  /* ways of fighting. ar: how much armour turns aside, poise: how hard a blow it takes to stagger them */
  LG.ROLES = {
    blade: { hp: 1, dmg: 1, sp: 1.06, ar: 0.05, poise: 1, heavy: 0.18, dodge: 0.3 },
    shield: { hp: 1.05, dmg: 0.9, sp: 0.86, ar: 0.12, poise: 1.6, heavy: 0.15, guard: 4 },
    spear: { hp: 0.95, dmg: 1.05, sp: 0.98, ar: 0.05, poise: 1, heavy: 0.2, weapon: 'bhala', reach: 3.5 },
    archer: { hp: 0.7, dmg: 0.85, sp: 1, ar: 0, poise: 0.8, heavy: 0, weapon: 'dhanush', ranged: true },
    caster: { hp: 0.8, dmg: 0.95, sp: 1, ar: 0, poise: 0.8, heavy: 0, weapon: null, ranged: true },
    brute: { hp: 1.45, dmg: 1.25, sp: 0.9, ar: 0.18, poise: 2.6, heavy: 0.42, weapon: 'gada', scale: 1.08, charge: true }
  };
  /* who turns up in a band of each type, in order; the first fights of the story leave out the harder ways */
  var BANDS = {
    rakshasa: ['brute', 'blade', 'brute', 'shield', 'blade'], asura: ['spear', 'shield', 'blade', 'spear', 'archer'], asura_raider: ['blade', 'archer', 'blade', 'shield', 'spear'], soldier: ['shield', 'blade', 'archer', 'spear', 'blade', 'shield'],
    yamaduta: ['brute', 'blade', 'shield', 'blade'], flame: ['blade', 'caster', 'blade', 'brute'], wraith: ['blade', 'caster', 'blade']
  };

  function decorate(per, T) {
    var head = per.head, M = per.M;
    var sc = per.sculpted && per.sculpted.kind === 'b';
    if (T.horns && !sc) [-1, 1].forEach(function (k) {
      var h = new THREE.Mesh(LG.tube([[0, 0, 0], [k * 0.05, 0.08, -0.02], [k * 0.11, 0.12, -0.06], [k * 0.13, 0.2, -0.03]], function (t) { return 0.024 * (1 - t * 0.8); }, 10, 6), LG.m(0xd8ccb0, { r: 0.4, s: S.MARBLE }));
      h.position.set(k * 0.06, 0.2, 0.0); head.add(h);
    });
    if (T.tusks && !sc) [-1, 1].forEach(function (k) { var t = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.05, 5), LG.m(0xf0e8d8, { r: 0.3 })); t.position.set(k * 0.024, 0.035, 0.108); t.rotation.x = PI; head.add(t); });
    if ((T.horns || T.tusks) && !sc) {
      // glowing eyes for the demon-born
      [-1, 1].forEach(function (k) { var e = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffa020, toneMapped: false })); e.position.set(k * 0.038, 0.113, 0.108); head.add(e); });
      // wild mane
      for (var i = 0; i < 10; i++) { var a = PI * 0.5 + i / 9 * PI; var mh = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.2, 5), M.hair); mh.position.set(Math.cos(a) * 0.1, 0.1, Math.sin(a) * 0.1 - 0.03); mh.rotation.set(-0.6 + Math.sin(a) * 0.4, 0, Math.cos(a) * 0.9); head.add(mh); }
    }
    if (T.kirata) {
      // the hunter: matted locks heaped high, a tiger skin, ash-grey skin, the face lost in shadow
      var jata = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), per.M.hair); jata.scale.set(0.9, 1.6, 0.9); jata.position.set(0, 0.28, -0.02); head.add(jata);
      var cr = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 6, 16, PI), new THREE.MeshBasicMaterial({ color: 0xeaf4ff, toneMapped: false })); cr.position.set(0.05, 0.36, 0.05); cr.rotation.set(0, 0.4, 0.4); head.add(cr);
      var shade = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12, 0, PI * 2, 0, PI * 0.55), new THREE.MeshBasicMaterial({ color: 0x050508 })); shade.position.set(0, 0.1, 0.012); shade.rotation.x = 0.6; head.add(shade);   // shadow veil over the face
      var tiger = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.4, 16, 1, true), LG.m(0xd8902a, { r: 0.8, s: S.SCALES, sc: 6 })); tiger.position.y = -0.18; per.hips.add(tiger);
    }
    if (T.ghost) {
      // spirits: every surface becomes light
      var gm = new THREE.MeshStandardMaterial({ color: T.ghost, emissive: T.ghost, emissiveIntensity: 1.2, transparent: true, opacity: 0.62, roughness: 0.4, depthWrite: false });
      var gs = gm.clone(); gs.skinning = true;
      per.root.traverse(function (m) { if (m.isMesh) { m.material = m.isSkinnedMesh ? gs : gm; m.castShadow = false; } });
      // their glow comes from main.js's fixed light pool: a light per spirit changed the light count and recompiled every lit shader in the scene
    }
  }

  LG.Foes = function (scene, fx, look) {
    // fairness: only a few ordinary foes swing at once (the rest circle and wait their turn); dmgMul eases a fight the player keeps losing
    var list = [], api = { list: list, onKill: null, onCommanderDown: null, onPlayerHit: null, maxAttackers: 2, dmgMul: 1, onHeavy: null, level: 0 }, bandN = {}, Sfx = LG.Sfx;
    var tmp = new V3(), tmp2 = new V3();

    /* a makara (sea beast) body: a long scaled serpent-crocodile with a curling snout */
    function makaraRig() {
      var root = new THREE.Group(), segs = [], mat = LG.m(0x3a7a6a, { r: 0.35, m: 0.3, s: S.SCALES, sc: 2, b: 0.03, fade: 40 }), belly = LG.m(0xd8c890, { r: 0.5, s: S.SCALES, sc: 3 });
      for (var i = 0; i < 14; i++) {
        var r = 1.6 * Math.sin(0.25 + i / 14 * 2.6) + 0.3, g = new THREE.Group();
        var m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), mat); m.scale.set(1, 0.85, 1.25); m.castShadow = true; g.add(m);
        if (i % 2 === 0 && i < 11) { var fin = new THREE.Mesh(new THREE.ConeGeometry(0.4 * r, 1.4 * r, 4), LG.m(0x6ac8b0, { r: 0.3, m: 0.4, e: 0x0a3a30 })); fin.position.y = r * 0.9; fin.rotation.x = -0.4; g.add(fin); }
        g.position.z = -i * 1.4; root.add(g); segs.push(g);
      }
      var head = new THREE.Group(); segs[0].add(head); head.position.set(0, 0.4, 1.6);
      var jaw = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.2, 10), mat); jaw.rotation.x = PI / 2; jaw.position.z = 1.4; head.add(jaw);
      var low = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.6, 10), belly); low.rotation.x = PI / 2; low.position.set(0, -0.6, 1.2); head.add(low);
      var trunk = new THREE.Mesh(LG.tube([[0, 0, 0], [0, 0.6, 0.6], [0, 1.4, 0.4], [0, 1.6, -0.2]], function (t) { return 0.35 * (1 - t * 0.6); }, 16, 8), mat); trunk.position.z = 2.8; head.add(trunk);
      [-1, 1].forEach(function (k) { var e = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd040, toneMapped: false })); e.position.set(k * 0.6, 0.6, 0.6); head.add(e); });
      return { root: root, segs: segs, head: head, low: low, beast: true };
    }

    /* everything the enemies wear and carry is built once, hidden, while the world loads, so its shaders are ready
       before the first fight and nobody waits for them in the middle of one */
    var rack = new THREE.Group(); rack.visible = false; rack.name = 'armoury'; scene.add(rack);
    (function () {
      var A = LG.FOE_TYPES.asura, W = Object.keys(LG.WEAPONS);
      ['shield', 'spear', 'blade', 'archer', 'brute', 'caster'].forEach(function (role, i) {
        var demon = i !== 2, per = LG.buildPerson({ gender: 'm', hero: false, armour: true, scale: 1, palette: A.palette, crown: ['none', 'turban', 'kirita'][i % 3], beard: i === 2, scarf: i === 3, kind: demon ? 'b' : null, warpaint: 1, glowEyes: demon, cloth: demon ? 'short' : undefined });
        decorate(per, demon ? A : LG.FOE_TYPES.kirata); LG.outfit(per, role, A, demon); rack.add(per.root);
      });
      if (LG.fxWarm) rack.add(LG.fxWarm());
      rack.add(LG.shieldMesh(true)); W.forEach(function (id) { try { rack.add(LG.weaponMesh(id)); } catch (e) {} });
      var g = makaraRig(); rack.add(g.root);
      ['wraith', 'flame'].forEach(function (t) { var T = LG.FOE_TYPES[t], per = LG.buildPerson({ gender: 'm', hero: false, scale: 1, crown: 'none' }); decorate(per, T); rack.add(per.root); });
    })();
    api.spawn = function (type, x, z, o) {
      o = o || {};
      var T0 = LG.FOE_TYPES[type], T = T0, role = null;
      if (!T0.boss && BANDS[type]) {
        var bd = BANDS[type], n0 = bandN[type] = (bandN[type] == null ? -1 : bandN[type]) + 1; role = o.role || bd[n0 % bd.length];
        if (api.level < 1 && role !== 'blade' && role !== 'brute') role = 'blade';                      // the first raid: swords and clubs only
        var RL = LG.ROLES[role]; T = Object.assign({}, T0, { dmg: T0.dmg * RL.dmg * (1 + 0.05 * api.level), speed: T0.speed * RL.sp, scale: T0.scale * (RL.scale || 1), reach: RL.reach ? Math.max(RL.reach, T0.reach) : T0.reach, weapon: T0.ghost && T0.weapon === null ? null : RL.weapon !== undefined ? RL.weapon : role === 'blade' || role === 'shield' ? (T0.weapon === 'kaladanda' ? 'kaladanda' : 'khadga') : T0.weapon });
        if (T0.weapon === 'kaladanda' && role === 'brute') T.weapon = 'kaladanda';
      }
      var RO = role ? LG.ROLES[role] : { hp: 1.3, ar: T0.kirata ? 0 : 0.18, poise: 5, heavy: 0.4, charge: !T0.kirata && !T0.beast, dodge: 0 }, hp0 = (T0.hp * RO.hp * (T0.kirata ? 1 / 1.3 : 1) * (T0.boss ? 1 + 0.04 * api.level : 1 + 0.2 * api.level) * (o.hpMul || 1)) * (role ? (api.level < 1 ? 1.15 : 1.5) : 2);
      var f = { type: type, T: T, role: role, RO: RO, hp: hp0, max: hp0, pos: new V3(x, LG.ground(x, z), z), yaw: o.yaw || 0, vel: new V3(), alive: true, state: 'idle', t: 0, atk: 0, cd: 1 + Math.random() * 1.5, stun: 0, bound: 0, commander: !!o.commander, home: new V3(x, 0, z), aggro: o.aggro || 26, id: Math.random(), boss: !!T.boss, team: 'foe', lift: 0, flash: 0, invuln: 0, pz: 0, guard: RO.guard || 0, turn: 0, back: 0, ranged: !!RO.ranged, side: Math.random() < 0.5 ? -1 : 1 };
      if (T.beast === 'makara') { f.rig = makaraRig(); f.rig.root.position.copy(f.pos); scene.add(f.rig.root); f.radius = 3; }
      else {
        var brute = !!(T.horns || T.tusks);
        var fem = o.gender ? o.gender === 'f' : !brute && !T.boss && !o.commander && !T.beard && !T.ghost && T.men !== false && Math.random() < 0.4;
        var per = LG.buildPerson({ gender: fem ? 'f' : 'm', hero: false, armour: T.boss || (T.armour && role === 'blade'), scale: T.scale, palette: T.palette, crown: T.crown || 'none', beard: T.beard, scarf: T.boss, kind: brute ? 'b' : null, warpaint: brute ? 1 : 0, glowEyes: brute, cloth: brute ? 'short' : undefined, face: (fem ? ['f1', 'f2', 'f3', 'f4'] : T.beard ? ['m1', 'm2', 'm4'] : ['m1', 'm2', 'm3', 'm4'])[Math.floor(Math.random() * (fem || !T.beard ? 4 : 3))], cap: role === 'shield' || role === 'spear' || role === 'blade' });
        decorate(per, T);
        LG.outfit(per, role, T, brute);
        if (role === 'shield') { var sh = LG.shieldMesh(brute); sh.rotation.set(0.92, -0.23, 0.44); sh.position.set(0, 0, 0.04).applyEuler(sh.rotation); sh.scale.setScalar(1.18); per.handL.add(sh); per.shielded = true; f.sh = sh; }
        if (T.weapon) { var wm = LG.weaponMesh(T.weapon); wm.rotation.x = PI / 2; if (wm.userData.bow) { per.handL.add(wm); } else per.hand.add(wm); if (LG.WEAPONS[T.weapon].cls === 'spear' || LG.WEAPONS[T.weapon].cls === 'staff' || LG.WEAPONS[T.weapon].cls === 'trident') wm.position.z = -0.35 * 0; f.wm = wm; }
        f.per = per; per.root.position.copy(f.pos); scene.add(per.root);
        f.radius = 0.5 * T.scale;
        if (look) look.shadows(per.root, { cast: true, receive: false });
        if (LG.People && LG.People.compact) LG.People.compact(per);
      }
      list.push(f);
      return f;
    };
    // the weapons of whoever is striking leave a ribbon of light (shared by the few who strike at once)
    var trails = LG.Trail ? [LG.Trail(scene), LG.Trail(scene), LG.Trail(scene)] : [], tn = 0; trails.forEach(function (t) { t.gain = 0.55; });
    function lendTrail(f) { if (!trails.length || !f.wm || f.wm.userData.bow) return; f.trail = trails[tn = (tn + 1) % trails.length]; f.trail.color(f.T.ghost || (f.boss ? 0xffa070 : 0xffd8a8)); }
    api.remove = function (f) { var i = list.indexOf(f); if (i >= 0) list.splice(i, 1); scene.remove(f.per ? f.per.root : f.rig.root); };
    api.clear = function () { list.slice().forEach(api.remove); };
    api.alive = function () { return list.filter(function (f) { return f.alive; }); };

    function T1(f) { return f.T.scale || 1; }
    /* damage a foe */
    api.damage = function (f, dmg, from, kind, o) {
      if (!f.alive || f.invuln > 0) return 0;
      o = o || {};
      if (f.T.kirata && f.hp - dmg < f.max * 0.45) { f.hp = f.max * 0.45; f.immortal = true; if (api.onImmortal) api.onImmortal(f); fx.ring(f.pos, 0x9fe8ff, 1, 6, 0.5); return 0; }
      if (kind === 'death' && f.hp < f.max * 0.3 && !f.boss) dmg = f.hp + 1;   // Kaladanda: their hour has come
      // power: how hard the blow is (1 a sword cut, 2 a finisher, 3 a mace or an astra)
      var RO = f.RO, pw = o.power == null ? (kind === 'arrow' || kind === 'army' ? 0.4 : kind === 'blade' ? 1 : 2.5) : o.power, steel = kind === 'blade' || kind === 'arrow' || kind === 'army' || kind === 'disc'; f.blocked = false;
      if (steel && !o.final) {
        // a shield that faces you turns the blow until the arm behind it gives way; a heavy blow beats it down at once
        if (f.guard > 0 && from && f.stun <= 0 && f.bound <= 0 && f.state !== 'attack' && f.state !== 'down' && Math.abs(LG.wrap(Math.atan2(from.x - f.pos.x, from.z - f.pos.z) - f.yaw)) < 1.15) {
          f.guard -= pw; f.blocked = true; dmg *= 0.14; tmp.set(Math.sin(f.yaw), 0, Math.cos(f.yaw)); f.vel.addScaledVector(tmp, -2.2);
          tmp2.copy(f.pos).addScaledVector(tmp, 0.55); tmp2.y += 1.25 * T1(f); if (fx.hit) fx.hit(tmp2, tmp, { metal: true, small: pw < 1 });
          if (f.guard <= 0) { f.stun = Math.max(f.stun, 1.5); f.guard = RO.guard; f.blocked = 'broken'; }
        } else dmg *= 1 - RO.ar * (pw >= 2 ? 0.4 : 1);
      }
      f.hp -= dmg; f.flash = 1;
      if (o.stun) f.stun = Math.max(f.stun, o.stun);
      if (from && !f.boss && !f.blocked) { tmp.copy(f.pos).sub(from).setY(0).normalize(); f.vel.addScaledVector(tmp, (o.push || 4) * (f.T.beast ? 0.1 : 1) / (0.6 + RO.poise * 0.4)); }
      if (o.lift && !f.boss) f.lift = Math.max(f.lift, o.lift);
      // blows add up until they stagger; the hardest ones knock a fighter off their feet
      f.pz += pw; f.pzT = 0;
      if (!f.blocked && dmg > 5 && f.state !== 'down') {
        if (!f.boss && pw >= 2.4 && pw >= RO.poise * 0.9 && !f.T.float) { f.state = 'down'; f.t = 0; f.pz = 0; f.turn = 0; }
        else if (f.pz >= RO.poise && !(f.boss && f.state === 'attack')) { f.state = f.state === 'charge' && f.boss ? f.state : 'hit'; f.t = 0; f.pz = 0; f.turn = 0; }
      }
      if (!f.blocked) { tmp2.copy(f.pos).setY(f.pos.y + 1.25 * (f.T.scale || 1)); if (kind === 'fire' || kind === 'shiva' || kind === 'thunder' || !fx.hit || !from) fx.P.burst(tmp2, Math.min(30, 6 + dmg * 0.2), 5, kind === 'fire' ? 0xff7a2a : kind === 'shiva' ? 0x8ae0ff : 0xffd88a, 0.4, 0.15, 6); }
      if (f.hp <= 0) {
        if (f.commander && !o.final) { f.hp = 1; f.state = 'kneel'; f.t = 0; f.surrender = true; f.invuln = 999; if (api.onCommanderDown) api.onCommanderDown(f); return dmg; }
        f.alive = false; f.state = 'dead'; f.t = 0;
        if (api.onKill) api.onKill(f, kind);
      }
      return dmg;
    };
    /* everything within r of point p */
    api.inRadius = function (p, r) { return list.filter(function (f) { return f.alive && !f.surrender && f.pos.distanceTo(p) < r + (f.radius || 0.5); }); };
    api.nearest = function (p, maxD, filter) { var best = null, bd = maxD || 1e9; list.forEach(function (f) { if (!f.alive || f.surrender || (filter && !filter(f))) return; var d = f.pos.distanceTo(p); if (d < bd) { bd = d; best = f; } }); return best; };

    var _q = new THREE.Quaternion();
    api.update = function (dt, player, time) { if (rack) { scene.remove(rack); rack = null; }
      var attackers = 0, a0, q0, wait = null, wd = 1e9;
      // turns: only maxAttackers ordinary fighters come in at once; the next is whoever is ready and close
      for (a0 = 0; a0 < list.length; a0++) { q0 = list[a0]; if (!q0.alive || q0.ranged) continue; if (q0.boss) continue; if (q0.turn > 0) { q0.turn -= dt; } if (q0.turn > 0 || q0.state === 'attack' || q0.state === 'charge') attackers++; else if (q0.state === 'fight' && q0.cd <= 0 && q0.back <= 0 && q0.stun <= 0) { var qd = q0.pos.distanceTo(player.pos) + (q0.last || 0) * 0; if (qd < wd) { wd = qd; wait = q0; } } }
      if (wait && attackers < api.maxAttackers && wd < 9) wait.turn = 4;
      // a brave swordsman reads your swing and slips aside
      if (player.state === 'attack' && player.swing && !player.swing.seen) { player.swing.seen = true; list.forEach(function (f) { if (f.alive && f.RO.dodge && f.state === 'fight' && f.stun <= 0 && f.dodgeCd <= 0 && Math.random() < Math.min(0.42, f.RO.dodge * (0.4 + api.level * 0.12))) { var d = f.pos.distanceTo(player.pos); if (d < 4) { f.dodgeCd = 5; f.slip = 0.32; f.side = Math.random() < 0.5 ? -1 : 1; } } }); }
      for (var ti = 0; ti < trails.length; ti++) trails[ti].update(dt);
      for (var i = list.length - 1; i >= 0; i--) {
        var f = list[i], T = f.T; f.t += dt; f.flash = Math.max(0, f.flash - dt * 4); f.invuln = Math.max(0, f.invuln - dt);
        if (f.state === 'dead') {
          // the slain dissolve into motes of light and are gone (no gore)
          if (f.per) { f.per.pose('dead', dt, { rate: 8 }); f.per.root.position.copy(f.pos); if (f.t > 1.2) { var k = (f.t - 1.2) / 1.5; f.per.root.scale.setScalar(Math.max(0.001, 1 - k)); if (Math.random() < 0.6) fx.P.spawn(f.pos.x + (Math.random() - 0.5), f.pos.y + Math.random() * 1.5, f.pos.z + (Math.random() - 0.5), 0, 1.5, 0, 0xffe0a0, 1, 0.2, -0.5, 1); } }
          else if (f.rig) { f.rig.root.position.y -= dt * 2; }
          if (f.t > 2.8) api.remove(f);
          continue;
        }
        var toP = tmp.copy(player.pos).sub(f.pos), toP0 = toP.y; toP.y = 0; var dist = toP.length();
        var speed = 0, poseName = 'idle', poseO = {};
        f.stun = Math.max(0, f.stun - dt); f.bound = Math.max(0, f.bound - dt);
        f.cd -= dt; f.back = Math.max(0, f.back - dt); f.dodgeCd = (f.dodgeCd || 0) - dt; f.pzT = (f.pzT || 0) + dt; if (f.pzT > 2.2) f.pz = 0; if (f.RO.guard && f.guard < f.RO.guard && f.pzT > 5) f.guard = f.RO.guard;
        if (f.surrender) { poseName = 'kneel'; }
        else if (f.stun > 0 || f.bound > 0) { poseName = f.bound > 0 ? 'block' : 'hit'; if (Math.random() < dt * 6) fx.P.spawn(f.pos.x, f.pos.y + 2.2, f.pos.z, 0, 0.5, 0, f.bound > 0 ? 0x6ad8ff : 0xffb0e0, 0.6, 0.15, 0, 1); }
        else if (f.state === 'hit') { poseName = 'hit'; poseO = { rate: 26 }; if (f.t > 0.42) { f.state = 'fight'; f.cd = Math.max(f.cd, 0.35); } }
        else if (f.state === 'down') { poseName = f.t < 1.15 ? 'dead' : 'kneel'; poseO = { rate: 11 }; if (f.t > 1.7) { f.state = 'fight'; f.cd = Math.max(f.cd, 0.6); } }
        else if (f.state === 'draw') {
          // an archer draws and the point glints; then the arrow flies at where you are going
          poseName = f.role === 'caster' ? 'cast' : 'aim'; poseO = { draw: Math.min(1, f.t / 0.75), k: Math.min(1, f.t / 0.75) }; f.yaw = K.dampAngle(f.yaw, Math.atan2(toP.x, toP.z), 9, dt); f.vel.multiplyScalar(Math.exp(-dt * 8));
          var col = f.T.ghost || 0xffd080, hh = (f.role === 'caster' ? f.per.hand : f.per.handL).getWorldPosition(tmp2);
          if (Math.random() < 0.6) fx.P.spawn(hh.x, hh.y, hh.z, 0, 0.2, 0, col, 0.22, 0.12 + f.t * (f.role === 'caster' ? 0.35 : 0.12), 0, 1);
          if (f.t > 0.95) {
            f.state = 'fight'; f.t = 0; f.cd = 2.4 + Math.random() * 1.8; var vv = f.role === 'caster' ? 21 : 38, tt = dist / vv, aim = new V3(player.pos.x + (player.vel ? player.vel.x : 0) * tt * 0.55, player.pos.y + 1.1, player.pos.z + (player.vel ? player.vel.z : 0) * tt * 0.55).sub(hh).normalize().multiplyScalar(vv);
            fx.shoot({ pos: hh.clone(), vel: aim, color: f.role === 'caster' ? col : 0xe8d8b0, trail: f.role === 'caster' ? 0.55 : 0.05, ball: f.role === 'caster', r: 0.85, dmg: 0, edmg: T.dmg * 0.9 * api.dmgMul, life: 2.4, enemy: true, grav: f.role === 'caster' ? 0 : 1.6 }); if (Sfx) Sfx.bow(LG.clamp(1.2 - dist / 40, 0.2, 1));
          }
        }
        else if (f.state === 'charge') {
          // a brute lowers his head and runs you down; sidestep, and he staggers past
          if (f.t < 0.6) { poseName = 'block'; f.yaw = K.dampAngle(f.yaw, Math.atan2(toP.x, toP.z), 7, dt); f.vel.multiplyScalar(Math.exp(-dt * 8)); if (Math.random() < 0.5) fx.Psmoke.spawn(f.pos.x + (Math.random() - 0.5), f.pos.y + 0.1, f.pos.z + (Math.random() - 0.5), 0, 0.5, 0, 0xa89878, 0.7, 0.7, -0.2, 1); }
          else {
            f.vel.x = Math.sin(f.yaw) * 12.5; f.vel.z = Math.cos(f.yaw) * 12.5; poseName = 'walk'; poseO = { amp: 1.25, run: 1 };
            if (Math.random() < 0.7) fx.Psmoke.spawn(f.pos.x, f.pos.y + 0.1, f.pos.z, (Math.random() - 0.5) * 2, 0.8, (Math.random() - 0.5) * 2, 0xa89878, 0.8, 0.9, -0.3, 1);
            if (!f.hitDone && dist < (f.radius || 0.5) + 1.25) { f.hitDone = true; if (api.onPlayerHit) api.onPlayerHit(T.dmg * 1.5 * api.dmgMul, f, true); fx.shake = Math.max(fx.shake, 0.5); f.t = 1.6; }
            if (f.t > 1.5) { f.state = 'hit'; f.t = -0.55; f.cd = 1.6; f.turn = 0; }
          }
        }
        else if (f.state === 'attack') {
          var sw = f.swing, dur = f.swingDur;
          poseName = 'attack'; poseO = { move: LG.SWINGS[sw], k: f.t / dur };
          // telegraph: glow on the windup so the player can read it and block / dodge
          if (f.trail && f.wm) { tmp2.set(0, 0.25, 0); f.wm.localToWorld(tmp2); var tb = new V3(0, f.wm.userData.tip || 1, 0); f.wm.localToWorld(tb); if (f.t > dur * 0.2 && f.t < dur * 0.75) f.trail.push(tmp2, tb); }
          if (f.t < dur * 0.45 && f.per && Math.random() < 0.5) { var hp2 = f.per.hand.getWorldPosition(tmp2); fx.P.spawn(hp2.x, hp2.y, hp2.z, 0, 0, 0, T.boss ? 0xff4a2a : 0xffa040, 0.3, 0.25, 0, 1); }
          if (!f.hitDone && f.t > dur * 0.55) {
            f.hitDone = true;
            if (dist < T.reach + 0.6 && Math.abs(toP0) < 2.6 && api.onPlayerHit) {
              var ang = Math.abs(LG.wrap(Math.atan2(toP.x, toP.z) - f.yaw));
              if (ang < 1.2) api.onPlayerHit(T.dmg * (f.heavy ? 1.6 : 1) * api.dmgMul, f, f.heavy);
            }
            if (f.heavy) { fx.ring(f.pos, T.boss ? 0xff6a3a : 0xffb060, 0.5, T.reach + 2, 0.5); fx.shake = Math.max(fx.shake, 0.4); if (Sfx) Sfx.hit(true, false, 0.8); fx.Psmoke.burst(f.pos, 8, 3, 0xa89878, 1, 1.1, -0.5); }
          }
          if (f.t > dur) { f.state = 'fight'; f.t = 0; f.turn = 0; f.cd = (T.boss ? (f.hp < f.max * 0.5 ? 0.35 : 0.7) : 1.0) + Math.random() * 1.1; if (!T.boss && f.role !== 'shield') f.back = 0.5 + Math.random() * 0.5; if (T.boss && f.hp < f.max * 0.5 && !f.combo && dist < T.reach + 2) { f.combo = 1; f.cd = 0.12; } else f.combo = 0; }
        }
        else if (T.beast === 'makara') {
          // the makara circles in the shallows, lunges and bites
          f.state = 'fight';
        }
        else {
          var engaged = dist < f.aggro || f.state === 'fight' || f.forced;
          if (engaged) {
            f.state = 'fight';
            var want = Math.atan2(toP.x, toP.z);
            f.yaw = K.dampAngle(f.yaw, want, 8, dt);
            var stop = T.reach * 0.8, ord = !T.boss && !f.ranged, mine = !ord || f.turn > 0;
            if (T.kirata) stop = 14; else if (f.ranged) stop = 13; else if (!mine) stop = T.reach + 1.7 + f.id * 1.6;     // the rest hold a ring just out of reach
            // someone stands on a platform above or below: come right up to the edge (and leap, see below)
            var up = player.pos.y - f.pos.y; if (Math.abs(up) > 1.3 && Math.abs(up) < 9 && !f.ranged && !T.kirata && f.lift < 0.2) { stop = 0.2; ord = false; }
            if (dist > stop) { speed = T.speed * (dist > stop + 6 ? 1 : 0.7); }
            else if (dist < stop * (f.ranged ? 0.62 : mine ? 0.5 : 0.82) && !T.kirata) speed = f.ranged ? -T.speed * 0.75 : mine ? -1.2 : -2.2;
            if (f.back > 0 && dist < T.reach + 2.6) speed = -3.4;
            // spread round you: each one drifts away from the neighbour nearest in bearing, so the band closes a circle
            var side = 0;
            if (dist < 14 && !T.kirata) {
              var ba = Math.atan2(-toP.x, -toP.z), nb = 9, bs = f.side; for (var m = 0; m < list.length; m++) { var g2 = list[m]; if (g2 === f || !g2.alive || g2.surrender) continue; var da = LG.wrap(Math.atan2(g2.pos.x - player.pos.x, g2.pos.z - player.pos.z) - ba); if (Math.abs(da) < nb) { nb = Math.abs(da); bs = da > 0 ? 1 : -1; } }
              side = nb < 1.5 ? bs * (mine ? 0.8 : 2.3) : Math.sin(time * 0.7 + f.id * 20) * (dist < 6 ? 1.5 : 0.8);
            }
            if (f.slip > 0) { f.slip -= dt; side = f.side * 9; speed = -1.5; }
            f.vel.x += (Math.sin(f.yaw) * speed + Math.cos(f.yaw) * side - f.vel.x) * Math.min(1, dt * (f.slip > 0 ? 16 : 6));
            f.vel.z += (Math.cos(f.yaw) * speed - Math.sin(f.yaw) * side - f.vel.z) * Math.min(1, dt * (f.slip > 0 ? 16 : 6));
            if (f.cd <= 0 && f.ranged && dist < 26) { if (dist > 4.5 || Math.random() < 0.3) { f.state = 'draw'; f.t = 0; } else f.cd = 0.4; }
            else if (f.cd <= 0 && f.RO.charge && mine && dist > 6.5 && dist < 17 && Math.random() < dt * 1.6) { f.state = 'charge'; f.t = 0; f.hitDone = false; f.turn = 4; fx.ring(f.pos, 0xff3a20, 0.6, 3.4, 0.6); if (Sfx) Sfx.growl(1.1, true); if (api.onHeavy) api.onHeavy(f); }
            else if (f.cd <= 0 && mine && !f.ranged && Math.abs(up) < 2.2 && dist < T.reach + 0.4 && !(T.kirata)) {
              f.state = 'attack'; f.t = 0; f.hitDone = false; f.heavy = Math.random() < f.RO.heavy;
              f.swing = f.heavy ? 'smash' : f.role === 'spear' ? LG.pick(Math.random, ['thrust', 'thrust', 'slash2']) : LG.pick(Math.random, ['slash1', 'slash2', 'rise', 'thrust']); f.swingDur = f.heavy ? 1.2 : f.boss && f.combo ? 0.7 : 0.88;
              lendTrail(f);
              if (Sfx) { Sfx.swing(f.heavy ? 0.9 : 0.4, 0.55); if (f.heavy && dist < 12) Sfx.growl(0.9, T.scale > 1.25); }
              // a heavy blow is announced: a red ring closes on the ground where it will land
              if (f.heavy) { fx.ring(f.pos, 0xff3a20, T.reach + 1, 0.4, f.swingDur * 0.55); K.audio.tone(330, 0.25, { type: 'sawtooth', vol: 0.05, slide: 520 }); if (api.onHeavy) api.onHeavy(f); }
            }
            if (T.kirata && f.cd <= 0) {
              // the hunter shoots arrows of blue fire and closes in for a strike now and then
              f.cd = f.immortal ? 0.9 : 1.6;
              tmp2.copy(f.pos); tmp2.y += 2;
              var v = tmp.copy(player.pos).add(new V3(0, 1.2, 0)).sub(tmp2).normalize().multiplyScalar(48);
              fx.shoot({ pos: tmp2.clone(), vel: v.clone(), color: 0x8ae0ff, trail: 0.5, r: 1.2, dmg: 0, edmg: T.dmg * (f.immortal ? 1.3 : 1), life: 2, enemy: true });
              if (api.onArrow) api.onArrow(f, tmp2.clone(), v.clone());
            }
            poseName = speed > 2 ? 'walk' : speed < -0.5 ? 'walk' : T.kirata ? 'aim' : 'block';
            poseO = { amp: Math.min(1.2, Math.abs(speed) / 3), run: speed > 4 ? 1 : 0.3, draw: 0.8 }; if (Math.abs(speed) <= 2.4 && Math.abs(side) > 1.4) { poseName = 'walk'; poseO = { amp: 0.55, run: 0 }; }
            if (speed <= 2 && speed >= -0.5 && Math.abs(side) <= 1.4 && !T.kirata) poseName = dist < 6 ? 'block' : 'idle';
          } else {
            // patrol around home, idle
            var hd = Math.hypot(f.home.x - f.pos.x, f.home.z - f.pos.z);
            if (hd > 6) { var wa = Math.atan2(f.home.x - f.pos.x, f.home.z - f.pos.z); f.yaw = K.dampAngle(f.yaw, wa, 3, dt); f.vel.x = Math.sin(f.yaw) * 1.5; f.vel.z = Math.cos(f.yaw) * 1.5; poseName = 'walk'; poseO = { amp: 0.6 }; }
            else { f.vel.multiplyScalar(Math.exp(-dt * 4)); poseName = Math.sin(time * 0.3 + f.id * 9) > 0.6 ? 'talk' : 'idle'; }
          }
        }
        if (f.stun > 0 || f.bound > 0 || f.surrender) f.vel.multiplyScalar(Math.exp(-dt * 8));
        f.vel.multiplyScalar(Math.exp(-dt * 1.5));
        if (!f.leap) { f.pos.x += f.vel.x * dt; f.pos.z += f.vel.z * dt; }
        // separation from other foes
        for (var j = 0; j < list.length; j++) { var o2 = list[j]; if (o2 === f || !o2.alive) continue; var dx = f.pos.x - o2.pos.x, dz = f.pos.z - o2.pos.z, d2 = dx * dx + dz * dz, rr = (f.radius || 0.5) + (o2.radius || 0.5); if (d2 < rr * rr && d2 > 1e-4) { var d = Math.sqrt(d2), push = (rr - d) * 0.5; f.pos.x += dx / d * push; f.pos.z += dz / d * push; } }
        if (!T.beast && !f.leap) {
          var c = LG.collide(f.pos.x, f.pos.z, f.radius || 0.5, f.pos.y), px = c[0] - f.pos.x, pz = c[1] - f.pos.z; f.pos.x = c[0]; f.pos.z = c[1];
          // held up by the side of a platform with the enemy on top: leap onto it
          f.press = px * px + pz * pz > 1e-6 && toP0 > 0.9 && f.state === 'fight' && px * toP.x + pz * toP.z < 0 ? (f.press || 0) + dt : 0;
          if (f.press > 0.18 && !T.float) { var lg = LG.ledge(f.pos.x, f.pos.z, f.pos.y, -px, -pz, 3.8); if (lg) { f.leap = { t: 0, d: 0.7, a: [f.pos.x, f.pos.y, f.pos.z], b: lg }; f.vel.set(0, 0, 0); if (Sfx && dist < 18) Sfx.growl(0.6, T.scale > 1.25); } f.press = 0; }
        }
        var gy = T.beast ? Math.max(LG.height(f.pos.x, f.pos.z), -1.5) - 1.2 : LG.ground(f.pos.x, f.pos.z);
        f.lift = Math.max(0, f.lift - dt * 6);
        if (f.leap) { poseName = 'jump'; poseO = {}; if (!LG.leap(f.leap, f.pos, dt)) { f.leap = null; if (dist < 20) fx.Psmoke.burst(f.pos, 5, 1.6, 0xb8a888, 0.8, 0.6, -0.5); } }
        else f.pos.y += (gy + f.lift + (T.float ? T.float + Math.sin(time * 2 + f.id * 9) * 0.3 : 0) - f.pos.y) * Math.min(1, dt * 10);
        if (f.per) {
          f.per.pose(poseName, dt, Object.assign({ speed: Math.hypot(f.vel.x, f.vel.z) }, poseO));
          f.per.root.position.copy(f.pos); f.per.root.rotation.y = f.yaw;
        } else if (f.rig) {
          // makara: undulate the body, face the player, lunge
          var want2 = Math.atan2(toP.x, toP.z), lunge = 0;
          f.yaw = K.dampAngle(f.yaw, want2 + Math.sin(time * 0.5) * 0.6, 1.5, dt);
          if (f.cd <= 0 && dist < 18) { f.cd = 2.6; f.lungeT = 0.9; }
          if (f.lungeT > 0) { f.lungeT -= dt; lunge = Math.sin((0.9 - f.lungeT) / 0.9 * PI); if (f.lungeT < 0.45 && !f.bit) { f.bit = true; if (dist < 7 && api.onPlayerHit) api.onPlayerHit(T.dmg, f, true); fx.ring(f.pos, 0x8ae0ff, 1, 8, 0.5); } } else f.bit = false;
          var mv = (dist > 9 ? 3.5 : 1) + lunge * 14;
          f.pos.x += Math.sin(f.yaw) * mv * dt; f.pos.z += Math.cos(f.yaw) * mv * dt;
          f.rig.root.position.copy(f.pos); f.rig.root.rotation.y = f.yaw;
          f.rig.segs.forEach(function (s2, si) { s2.position.x = Math.sin(time * 2.2 - si * 0.55) * 0.5 * (si / 6); s2.position.y = Math.sin(time * 1.4 - si * 0.4) * 0.4 + (si === 0 ? lunge * 1.6 : 0); s2.rotation.y = Math.cos(time * 2.2 - si * 0.55) * 0.12; });
          f.rig.low.rotation.x = PI / 2 + lunge * 0.5;
          if (Math.random() < 0.3) fx.P.spawn(f.pos.x + (Math.random() - 0.5) * 6, -1.2, f.pos.z + (Math.random() - 0.5) * 6, 0, 2, 0, 0xcfefff, 0.8, 0.5, 4, 1);
        }
      }
    };
    return api;
  };

  /* ---------------------------------------------------------------- armies on LG.Cast
     Both hosts stand in ranks: shields in front, spears behind them, swords on the wings, archers at the back.
     They march in step, loose volleys while they close, then the horn sounds and the lines meet. The wings swing
     round to the enemy's flank; a host that has lost half its men falls back on its captain once, dresses its
     ranks and comes on again. */
  LG.Army = function (scene, look, fx) {
    var MAX = 130, NAMES = { shield: 'shield', spear: 'spear', sword: 'blade', archer: 'archer', brute: 'brute' };
    /* the moulds: each way of fighting, once in men's armour and once for the demon-born, weapon in hand */
    ['shield', 'spear', 'blade', 'archer', 'brute'].forEach(function (role) {
      [0, 1, 2].forEach(function (who) {   // men, the demon-born, and women
        var demon = who === 1, woman = who === 2;
        if (role === 'brute' && !demon) return;
        LG.mould((demon ? 'demon.' : woman ? 'woman.' : 'man.') + role, demon ? 'b' : woman ? 'f' : 'm', function (rig) {
          var per = rig(demon ? { palette: { gold: 0x8a6a34 }, warpaint: 1 } : { crown: 'none', beard: !woman && role !== 'spear', face: (woman ? { shield: 'f3', spear: 'f2', blade: 'f1', archer: 'f4' } : { shield: 'm2', spear: 'm3', blade: 'm1', archer: 'm2' })[role], cap: role !== 'archer' || !woman, mark: woman ? 2 : 1 });
          LG.outfit(per, role, LG.FOE_TYPES[demon ? 'rakshasa' : 'soldier'], !!demon);
          if (role === 'shield') { var sh = LG.shieldMesh(!!demon); sh.rotation.set(0.92, -0.23, 0.44); sh.position.set(0, 0, 0.04).applyEuler(sh.rotation); sh.scale.setScalar(1.18); per.handL.add(sh); }
          var id = role === 'spear' ? 'bhala' : role === 'archer' ? 'dhanush' : role === 'brute' ? 'gada' : 'khadga', wm = LG.weaponMesh(id); wm.rotation.x = PI / 2; (wm.userData.bow ? per.handL : per.hand).add(wm); return per;
        }, { helm: role === 'shield' || role === 'spear' || (role === 'blade' && !demon), hair: demon ? [0.36, 0.1, 0.05] : null });
      });
    });
    var crowd = LG.Cast(scene, { max: MAX, drawDistance: 420, moulds: ['man.shield', 'man.spear', 'man.blade', 'man.archer', 'woman.shield', 'woman.spear', 'woman.blade', 'woman.archer', 'demon.shield', 'demon.spear', 'demon.blade', 'demon.archer', 'demon.brute'] });
    var units = [], arrows = [], hosts = {}, api = { units: units, crowd: crowd, hosts: hosts, onKill: null, onPlayerHit: null, level: 0, dmgMul: 1 };
    /* arrows in flight */
    var steel = [0.74, 0.76, 0.8], wood = [0.36, 0.22, 0.11], armM = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.4 });
    function paint(list) { var g = LG.joinGeo(list.map(function (q) { return q[0]; })), C = []; list.forEach(function (q) { var n = q[0].index ? q[0].index.count : q[0].attributes.position.count; for (var i = 0; i < n; i++) C.push(q[1][0], q[1][1], q[1][2]); }); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g; }
    var arrowG = paint([[new THREE.CylinderGeometry(0.009, 0.009, 0.78, 5).rotateX(PI / 2), wood], [new THREE.ConeGeometry(0.022, 0.1, 5).rotateX(PI / 2).translate(0, 0, 0.43), steel], [new THREE.BoxGeometry(0.075, 0.003, 0.13).translate(0, 0, -0.33), [0.8, 0.75, 0.65]], [new THREE.BoxGeometry(0.003, 0.075, 0.13).translate(0, 0, -0.33), [0.8, 0.75, 0.65]]]);
    var arrowI = new THREE.InstancedMesh(arrowG, armM, 90); arrowI.instanceMatrix.setUsage(THREE.DynamicDrawUsage); arrowI.frustumCulled = false; arrowI.castShadow = false; arrowI.count = 0; scene.add(arrowI);

    var COLORS = {
      ally: { top: 0x8a2a1c, bottom: 0x7a2a1e, plate: 0xf0c070 },
      foe_rakshasa: { top: 0x3a4a34, bottom: 0x4a3424, skin: 0x3c5548, plate: 0xffffff },
      foe_soldier: { top: 0x7a1a2a, bottom: 0xc8a468, plate: 0xc4c8d0 },
      foe_asura: { top: 0x3a1a28, bottom: 0x2a1820, skin: 0x6e2a24, plate: 0xb4a8b4 },
      foe_spirit: { top: 0xdfefff, bottom: 0xbfd8ff, skin: 0xdfefff, plate: 0xffffff }
    };
    /* what each man is good for: life, blow, reach, how much a shield turns, pace */
    var ROLE = { shield: { hp: 1.35, dmg: 0.9, reach: 1.7, guard: 0.35, pace: 0.92, arm: 'sword' }, spear: { hp: 1.0, dmg: 1.1, reach: 2.5, guard: 1, pace: 1, arm: 'spear' }, sword: { hp: 1.0, dmg: 1.15, reach: 1.7, guard: 1, pace: 1.12, arm: 'sword' }, archer: { hp: 0.65, dmg: 0.8, reach: 40, guard: 1, pace: 1.05, arm: 'bow' }, brute: { hp: 2.1, dmg: 1.7, reach: 2.0, guard: 0.8, pace: 0.9, arm: 'mace' } };
    api.spawn = function (team, kind, x, z, yaw, role) {
      role = role || 'sword'; var ck = team === 'ally' ? 'ally' : 'foe_' + (kind || 'soldier'), C = COLORS[ck] || COLORS.foe_soldier, A = ROLE[role], demon = kind === 'rakshasa' && team !== 'ally';
      var men = !demon && kind !== 'asura', woman = men && Math.random() < 0.42, p = crowd.add({ female: woman, mould: (woman ? 'woman.' : men ? 'man.' : 'demon.') + (men && role === 'brute' ? 'blade' : NAMES[role]), skin: C.skin || [0xb07a52, 0xa06a42, 0x8a5a3a][Math.floor(Math.random() * 3)], top: C.top, bottom: C.bottom, plate: C.plate, shield: role === 'shield', armed: true, height: (demon ? 1.22 : kind === 'asura' ? 1.12 : 1.0) * (role === 'brute' ? 1.12 : 1) * (0.96 + Math.random() * 0.08) });
      if (!p) return null;
      p.pos.set(x, LG.ground(x, z), z); p.yaw = yaw || 0; p.phase = 0;
      var hp = (team === 'ally' ? 78 : demon ? 95 : 74) * A.hp * (1 + 0.12 * api.level);
      var u = { p: p, team: team, kind: kind, role: role, A: A, hp: hp, max: hp, alive: true, target: null, cd: Math.random() * 1.4, pos: p.pos, t: 0, radius: 0.45, isUnit: true, sx: 0, sz: 0, flank: 0, vx: 0, vz: 0 };
      units.push(u); return u;
    };
    /* raise a host of n: ranks across the line of march, facing yaw */
    api.host = function (team, kind, n, x, z, yaw, o) {
      o = o || {}; var H = hosts[team] = { team: team, x: x, z: z, yaw: yaw, state: o.state || 'march', t: 0, n0: n, broke: false, follow: !!o.follow, volley: 1.5 + Math.random() * 2 };
      var cols = Math.max(4, Math.min(14, Math.round(Math.sqrt(n * 2.6)))), rows = Math.ceil(n / cols), c = Math.cos(yaw), s = Math.sin(yaw);
      for (var i = 0; i < n; i++) {
        var r = Math.floor(i / cols), k = i % cols, wide = Math.min(cols, n - r * cols), last = r >= rows - (n > 24 ? 1 : 0) && r > 1, wing = k === 0 || k === wide - 1;
        var role = last || (n > 12 && r === rows - 1 && rows > 2) ? 'archer' : r === 0 ? 'shield' : wing ? 'sword' : r % 2 ? 'spear' : 'sword';
        if (kind === 'rakshasa' && role !== 'archer' && (i % 6 === 2)) role = 'brute'; if (kind === 'rakshasa' && role === 'shield' && i % 2) role = 'sword';
        var sx = (k - (wide - 1) / 2) * 1.55 + (r % 2 ? 0.4 : 0), sz = -r * 1.75, u = api.spawn(team, kind, x + sx * c + sz * s, z - sx * s + sz * c, yaw, role);
        if (!u) break; u.sx = sx; u.sz = sz; if (wing && r > 0 && role === 'sword') u.flank = k === 0 ? -1 : 1;
      }
      return H;
    };
    api.clear = function () { units.forEach(function (u) { crowd.remove(u.p); }); units.length = 0; arrows.length = 0; arrowI.count = 0; delete hosts.ally; delete hosts.foe; };
    api.count = function (team) { var n = 0; for (var i = 0; i < units.length; i++) if (units[i].alive && units[i].team === team) n++; return n; };
    api.charge = function (team) { var H = hosts[team]; if (H && H.state !== 'melee') { H.state = 'melee'; H.t = 0; if (LG.Sfx) { LG.Sfx.roar(1); } } };
    api.damage = function (u, d, from, o) {
      if (!u.alive) return 0; o = o || {};
      if (from && u.A.guard < 1 && !o.pierce) { var a = Math.abs(LG.wrap(Math.atan2(from.x - u.pos.x, from.z - u.pos.z) - u.p.yaw)); if (a < 1.1) { d *= u.A.guard; u.blocked = u.t; } }
      u.hp -= d; u.p.pose = 'cower'; u.p.poseT = 0; u.cd = Math.max(u.cd, 0.45);
      if (from && d > 12) { var dx = u.pos.x - from.x, dz = u.pos.z - from.z, l = Math.hypot(dx, dz) || 1, k = Math.min(7, 1.5 + d * 0.05) * (o.push || 1); u.vx += dx / l * k; u.vz += dz / l * k; }
      if (u.hp <= 0) { u.alive = false; u.p.pose = 'fall'; u.p.poseT = 0; u.t = 0; if (api.onKill) api.onKill(u); }
      return d;
    };
    api.inRadius = function (p, r, team) { return units.filter(function (u) { return u.alive && (!team || u.team === team) && u.pos.distanceTo(p) < r; }); };
    function loose(u, tx, ty, tz) {
      if (arrows.length >= 90) return; var x = u.pos.x, y = u.pos.y + 1.45, z = u.pos.z, d = Math.hypot(tx - x, tz - z), T = LG.clamp(d / 24, 0.35, 2.1);
      arrows.push({ x: x, y: y, z: z, vx: (tx - x) / T, vy: (ty - y) / T + 4.9 * T, vz: (tz - z) / T, team: u.team, dmg: 11 * u.A.dmg, t: 0, stuck: 0 });
    }
    var am = new THREE.Matrix4(), ao = new THREE.Object3D(), hitN = 0, frameN = 0, foeT = 0;
    api.update = function (dt, player, cam, foes, time) {
      if (!units.length && !arrows.length) { if (arrowI.count) arrowI.count = 0; return; }
      var i, j, u, H, atk = 0, near = 0; hitN = Math.max(0, hitN - dt); foeT -= dt; frameN++;
      ['ally', 'foe'].forEach(function (tm) {
        H = hosts[tm]; if (!H) return; H.t += dt; var E = hosts[tm === 'ally' ? 'foe' : 'ally'], n = 0, cx = 0, cz = 0;
        for (i = 0; i < units.length; i++) if (units[i].alive && units[i].team === tm) { n++; cx += units[i].pos.x; cz += units[i].pos.z; } H.n = n; if (n) { H.cx = cx / n; H.cz = cz / n; }
        var ex = E && E.n ? E.cx : player.pos.x, ez = E && E.n ? E.cz : player.pos.z, dx = ex - H.x, dz = ez - H.z, d = Math.hypot(dx, dz) || 1;
        if (H.state === 'march') {
          H.yaw = K.dampAngle(H.yaw, Math.atan2(dx, dz), 1.2, dt); H.pace = H.t < 1.6 ? 0 : 2.1; H.x += Math.sin(H.yaw) * H.pace * dt; H.z += Math.cos(H.yaw) * H.pace * dt;
          if (H.pace && Math.floor(H.t * 1.6) !== H.beat) { H.beat = Math.floor(H.t * 1.6); if (LG.Sfx && tm === 'foe') LG.Sfx.drum(LG.clamp(1.1 - Math.hypot(H.x - player.pos.x, H.z - player.pos.z) / 90, 0.08, 0.8) * (H.beat % 4 ? 0.5 : 1)); }
          if (d < 21 || (tm === 'foe' && Math.hypot(player.pos.x - H.x, player.pos.z - H.z) < 10)) { api.charge('ally'); api.charge('foe'); if (LG.Sfx) LG.Sfx.horn(0.9, tm === 'foe'); if (api.onCharge) api.onCharge(); }
        } else if (H.state === 'melee' && !H.broke && H.n0 > 10 && n < H.n0 * 0.5 && n > 5) {
          H.broke = true; H.state = 'rally'; H.t = 0; var back = foes && tm === 'foe' && foes.list.filter(function (f) { return f.alive && (f.commander || f.boss); })[0], a = Math.atan2(H.cx - ex, H.cz - ez);
          H.x = back ? back.pos.x + Math.sin(a) * 5 : H.cx + Math.sin(a) * 12; H.z = back ? back.pos.z + Math.cos(a) * 5 : H.cz + Math.cos(a) * 12; H.yaw = a + PI; var q = 0, w = Math.max(4, Math.round(Math.sqrt(n * 2)));
          units.forEach(function (v) { if (v.alive && v.team === tm) { v.sx = (q % w - (w - 1) / 2) * 1.6; v.sz = -Math.floor(q / w) * 1.7; v.target = null; q++; } });
          if (LG.Sfx) LG.Sfx.horn(0.8, tm === 'foe'); if (api.onRally) api.onRally(tm);
        } else if (H.state === 'rally' && H.t > 5.5) { H.state = 'melee'; H.t = 0; if (LG.Sfx) { LG.Sfx.horn(0.7, tm === 'foe'); LG.Sfx.roar(0.8); } }
        H.volley -= dt;
      });
      for (i = 0; i < units.length; i++) { u = units[i]; if (u.alive && u.team === 'foe' && u.target === player) near++; }
      for (i = units.length - 1; i >= 0; i--) {
        u = units[i]; u.t += dt; var A = u.A;
        if (!u.alive) { u.p.speed = 0; u.pos.x += u.vx * dt; u.pos.z += u.vz * dt; u.vx *= Math.exp(-dt * 5); u.vz *= Math.exp(-dt * 5); if (u.t > 3) { u.p.pos.y -= dt * 0.5; } if (u.t > 5) { crowd.remove(u.p); units.splice(i, 1); } continue; }
        H = hosts[u.team]; u.cd -= dt; var ranks = H && H.state !== 'melee', pace = 0, face = null, busy = (u.p.pose === 'cower' && u.p.poseT < 0.4) || (u.p.pose === 'attack' && u.p.poseT < (u.role === 'brute' ? 0.9 : 0.66));
        u.pos.x += u.vx * dt; u.pos.z += u.vz * dt; u.vx *= Math.exp(-dt * 6); u.vz *= Math.exp(-dt * 6);
        // whom to fight: the nearest enemy; a foe host leaves the hero to a handful so that the rest hold their line
        if (!ranks || u.role === 'archer') if (!u.target || !u.target.alive || Math.random() < dt * 0.4) {
          var best = null, bd = u.role === 'archer' ? 46 : 60;
          for (j = 0; j < units.length; j++) { var o = units[j]; if (!o.alive || o.team === u.team) continue; var d0 = o.pos.distanceTo(u.pos) * (u.role === 'archer' ? 0.8 + Math.random() * 0.5 : 1); if (d0 < bd) { bd = d0; best = o; } }
          if (u.team === 'foe' && player.alive && (near < 3 || u.target === player || !best)) { var dp = player.pos.distanceTo(u.pos) * (u.role === 'archer' ? 1.35 : 0.85); if (dp < bd) { if (u.target !== player) near++; best = player; } }
          if (u.team === 'ally' && foes) { var fn = foes.nearest(u.pos, bd); if (fn) best = fn; }
          u.target = best;
        }
        var tg = u.target;
        if (ranks) {   // keep the slot in the line
          var hc = Math.cos(H.yaw), hs = Math.sin(H.yaw), gx = H.x + u.sx * hc + u.sz * hs - u.pos.x, gz = H.z - u.sx * hs + u.sz * hc - u.pos.z, gd = Math.hypot(gx, gz);
          if (gd > 0.3) { pace = Math.min(H.state === 'rally' ? 5.2 : H.pace * 1.35 + 0.8, gd * 2.2); u.pos.x += gx / gd * pace * dt; u.pos.z += gz / gd * pace * dt; } face = gd > 1.6 ? Math.atan2(gx, gz) : H.yaw;
          if (H.pace && gd < 1) { pace = Math.max(pace, H.pace); u.p.phase = H.t * (2.2 + H.pace * 1.9); }                          // in step
        }
        if (tg) {
          var dx2 = tg.pos.x - u.pos.x, dz2 = tg.pos.z - u.pos.z, d2 = Math.hypot(dx2, dz2);
          if (u.role === 'archer') {
            if (!ranks) { if (d2 < 9) { pace = 3.2 * A.pace; u.pos.x -= dx2 / d2 * pace * dt; u.pos.z -= dz2 / d2 * pace * dt; face = Math.atan2(-dx2, -dz2); } else if (d2 > 30) { pace = 3; u.pos.x += dx2 / d2 * pace * dt; u.pos.z += dz2 / d2 * pace * dt; face = Math.atan2(dx2, dz2); } else face = Math.atan2(dx2, dz2); }
            if (d2 < 44 && d2 > 6 && pace < 2.6 && u.cd <= 0) { u.cd = 2.6 + Math.random() * 1.6; loose(u, tg.pos.x + (Math.random() - 0.5) * d2 * 0.09, tg.pos.y + 1.1, tg.pos.z + (Math.random() - 0.5) * d2 * 0.09); if (LG.Sfx && hitN < 0.3) { hitN += 0.09; LG.Sfx.bow(LG.clamp(1 - u.pos.distanceTo(cam) / 60, 0, 0.6)); } u.p.pose = 'aim'; u.p.poseT = 0; }
            if (pace < 0.5) u.p.pose = 'aim'; if (d2 < 44) face = pace > 2.5 ? face : Math.atan2(dx2, dz2);
          } else if (!ranks) {
            face = Math.atan2(dx2, dz2);
            if (u.flank && d2 > 7 && H.t < 5) {   // the wings swing wide first
              var E2 = hosts[u.team === 'ally' ? 'foe' : 'ally'], fx0 = (E2 && E2.n ? E2.cx : tg.pos.x), fz0 = (E2 && E2.n ? E2.cz : tg.pos.z), px = Math.cos(H.yaw) * u.flank, pz = -Math.sin(H.yaw) * u.flank, wx = fx0 + px * 13 - u.pos.x, wz = fz0 + pz * 13 - u.pos.z; if (Math.hypot(wx, wz) > 4) face = Math.atan2(wx, wz); else u.flank = 0;
            }
            var rch = A.reach * (tg === player ? 0.95 : 1);
            if (d2 > rch) { if (!busy) { pace = (d2 > 5 ? 4.5 : 2.1) * A.pace; u.pos.x += Math.sin(u.p.yaw) * pace * dt; u.pos.z += Math.cos(u.p.yaw) * pace * dt; } }
            else if (u.cd <= 0 && !(tg === player && (atk > 0 || foeT > 0))) {
              u.cd = (u.role === 'brute' ? 1.7 : 1.05) + Math.random() * 0.9; if (tg === player) { u.cd += 1.4; foeT = api.level < 2 ? 1.4 : 1.1; } u.p.pose = 'attack'; u.p.poseT = 0; if (tg === player) atk++;
              u.p.swing = u.role === 'brute' ? 'smash' : u.role === 'spear' ? 'thrust' : Math.random() < 0.6 ? 'cut' : 'back'; u.hit = { tg: tg, at: u.role === 'brute' ? 0.46 : 0.33, d: (u.team === 'ally' ? 10 : 9) * A.dmg * (1 + 0.06 * api.level) };
            }
          }
        } else if (!ranks) { u.p.pose = u.team === 'ally' ? 'cheer' : 'idle'; }
        // the blow lands a moment after it starts, if the other is still there
        if (u.hit && (u.hit.at -= dt) <= 0) {
          var h = u.hit, d3 = Math.hypot(h.tg.pos.x - u.pos.x, h.tg.pos.z - u.pos.z); u.hit = null;
          if (h.tg.alive !== false && d3 < A.reach + 0.9) {
            if (h.tg === player) { if (api.onPlayerHit) api.onPlayerHit(h.d * 0.85 * api.dmgMul, u); }
            else if (h.tg.isUnit) { var md = api.damage(h.tg, h.d * (0.6 + Math.random() * 0.8), u.pos); if (fx && u.pos.distanceTo(cam) < 26) { var mx = (u.pos.x + h.tg.pos.x) / 2, my = u.pos.y + 1.25, mz = (u.pos.z + h.tg.pos.z) / 2; for (j = 0; j < 4; j++) fx.P.spawn(mx, my, mz, (Math.random() - 0.5) * 5, Math.random() * 3, (Math.random() - 0.5) * 5, 0xffdc90, 0.28, 0.07, 9, 1); if (LG.Sfx && hitN < 0.35) { hitN += 0.12; if (h.tg.A.guard < 0.5 && md < h.d * 0.6) LG.Sfx.clang(0.35 * LG.clamp(1 - u.pos.distanceTo(cam) / 28, 0, 1)); else LG.Sfx.hit(false, Math.random() < 0.5, 0.35 * LG.clamp(1 - u.pos.distanceTo(cam) / 28, 0, 1)); } } }
            else if (foes && h.tg.T) foes.damage(h.tg, h.d * 0.55, u.pos, 'army');
          }
        }
        if (face != null) u.p.yaw = K.dampAngle(u.p.yaw, face, pace > 3 ? 7 : 9, dt);
        u.p.speed = pace; if (!busy && u.role !== 'archer') u.p.pose = pace > 0.4 ? 'walk' : u.p.pose === 'cheer' || u.p.pose === 'idle' ? u.p.pose : ranks ? 'idle' : 'guard'; else if (!busy && pace > 2) u.p.pose = 'walk';
        u.p.ranks = ranks;
        // elbow room
        for (j = 0; j < units.length; j++) { var o2 = units[j]; if (o2 === u || !o2.alive) continue; var ex2 = u.pos.x - o2.pos.x, ez2 = u.pos.z - o2.pos.z, e2 = ex2 * ex2 + ez2 * ez2; if (e2 < 0.9 && e2 > 1e-4) { var e = Math.sqrt(e2); u.pos.x += ex2 / e * (0.95 - e) * 0.5; u.pos.z += ez2 / e * (0.95 - e) * 0.5; } }
        if (u.leap) { if (!LG.leap(u.leap, u.pos, dt)) u.leap = null; continue; }
        if (LG.collide && (i + frameN) % 2 === 0) {
          var cc = LG.collide(u.pos.x, u.pos.z, 0.4, u.pos.y), qx = cc[0] - u.pos.x, qz = cc[1] - u.pos.z; u.pos.x = cc[0]; u.pos.z = cc[1];
          if (qx * qx + qz * qz > 1e-6 && tg && !ranks && tg.pos.y - u.pos.y > 0.9) { var le = LG.ledge(u.pos.x, u.pos.z, u.pos.y, -qx, -qz, 3.8); if (le) u.leap = { t: 0, d: 0.7, a: [u.pos.x, u.pos.y, u.pos.z], b: le }; }
        }
        var gy2 = LG.ground(u.pos.x, u.pos.z); u.pos.y = gy2 < u.pos.y - 0.5 ? Math.max(gy2, u.pos.y - dt * 9) : gy2;
      }
      crowd.update(dt, cam); fly(dt, player, foes);
    };
    function fly(dt, player, foes) {
      for (var i = arrows.length - 1; i >= 0; i--) {
        var a = arrows[i]; a.t += dt;
        if (a.stuck) { a.stuck -= dt; if (a.stuck <= 0) { arrows.splice(i, 1); continue; } }
        else {
          a.vy -= 9.8 * dt; a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt; var hit = null, g = LG.ground(a.x, a.z), h = a.y - g;
          if (h < 1.9 && a.t > 0.12) {
            if (a.team === 'foe' && player.alive && Math.hypot(player.pos.x - a.x, player.pos.z - a.z) < 0.55) { hit = player; if (api.onPlayerHit) api.onPlayerHit(a.dmg * api.dmgMul, { pos: { x: a.x - a.vx, z: a.z - a.vz } }, false); }
            else for (var j = 0; j < units.length; j++) { var u = units[j]; if (u.alive && u.team !== a.team && Math.abs(u.pos.x - a.x) < 0.5 && Math.abs(u.pos.z - a.z) < 0.5) { hit = u; api.damage(u, a.dmg * 1.6, { x: a.x - a.vx, z: a.z - a.vz }, { push: 0.3 }); break; } }
            if (!hit && a.team === 'ally' && foes) { ao.position.set(a.x, a.y - 1.2, a.z); var f = foes.nearest(ao.position, 0.9); if (f) { hit = f; foes.damage(f, a.dmg, null, 'army'); } }
          }
          if (hit) { arrows.splice(i, 1); continue; }
          if (h < 0.05) { a.stuck = 4; a.y = g + 0.1; }
          if (a.t > 6) { arrows.splice(i, 1); continue; }
        }
      }
      for (i = 0; i < arrows.length; i++) { a = arrows[i]; ao.position.set(a.x, a.y, a.z); ao.lookAt(a.x + a.vx, a.y + a.vy, a.z + a.vz); ao.updateMatrix(); arrowI.setMatrixAt(i, ao.matrix); }
      arrowI.count = arrows.length; arrowI.instanceMatrix.needsUpdate = true;
    }
    return api;
  };
})();
