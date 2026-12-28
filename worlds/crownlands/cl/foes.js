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
    function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

  /* attacks. keys: weapon pivot [t, rx, ry]. act = hit window. lunge = [t0, t1, speed] */
  var ATTACKS = {
    slash: { dur: 1.0, act: [0.44, 0.6], range: 2.3, arc: 1.1, mul: 1, power: 1, lunge: [0.38, 0.58, 4.5], cd: 1.4 },
    slash2: { dur: 0.95, act: [0.42, 0.58], range: 2.3, arc: 1.1, mul: 1, power: 1, lunge: [0.36, 0.56, 4.5], cd: 1.4 },
    chop: { dur: 1.35, act: [0.66, 0.82], range: 2.6, arc: 0.7, mul: 1.5, power: 2, lunge: [0.6, 0.8, 5], cd: 2.4 },
    lunge: { dur: 1.1, act: [0.55, 0.78], range: 2.5, arc: 0.6, mul: 1.3, power: 1, lunge: [0.52, 0.76, 13], cd: 2.2, red: true, unblockable: true },
    shoot: { dur: 1.5, shoot: 0.95, cd: 2.2 },
    // the Warden
    sweep: { dur: 1.45, act: [0.62, 0.84], range: 4.6, arc: 1.7, mul: 1, power: 1, lunge: [0.55, 0.8, 4], cd: 1.6 },
    slam: { dur: 1.9, act: [0.88, 1.04], range: 3.6, arc: 0.6, mul: 1.6, power: 2, quake: 7, lunge: [0.85, 1.0, 6], cd: 2.4, red: true },
    combo: { dur: 2.3, acts: [[0.46, 0.64], [1.0, 1.17], [1.58, 1.78]], range: 3.8, arc: 1.3, mul: 0.85, power: 1, lunges: [[0.4, 0.62, 5], [0.95, 1.15, 5], [1.55, 1.76, 6]], cd: 2.2 },
    charge: { dur: 1.9, act: [0.7, 1.5], range: 2.4, arc: PI, mul: 1.3, power: 2, dash: [0.7, 1.5, 15], cd: 2.6, red: true, unblockable: true },
    // wolves: a snapping bite and a leaping pounce (the pounce can't be blocked, dodge it)
    bite: { dur: 0.8, act: [0.32, 0.46], range: 1.9, arc: 0.9, mul: 1, power: 1, lunge: [0.24, 0.46, 8], cd: 1.1 },
    pounce: { dur: 1.25, act: [0.55, 0.85], range: 2.2, arc: 0.8, mul: 1.5, power: 2, dash: [0.5, 0.85, 13], cd: 2.6, red: true, unblockable: true },
    howl: { dur: 1.6, howl: 0.5, cd: 4 },
    nova: { dur: 2.2, nova: 1.4, radius: 7.5, mul: 1.8, cd: 3, red: true }
  };
  /* difficulty, chosen in the hero book. took = damage the knight takes, dealt = damage the knight deals,
     pace = how quickly foes attack again, crowd = how many may swing at once, parry / roll = seconds of forgiveness */
  CL.DIFFS = {
    squire: { name: 'Squire', d: 'Relaxed. Foes hit softly, wounds close by themselves and nothing is lost when you fall.', took: .4, dealt: 1.55, pace: .66, crowd: 1, parry: .34, roll: .5, heal: 1, keep: 1 },
    knight: { name: 'Knight', d: 'A fair fight. Parry, roll and drink in time.', took: .8, dealt: 1.1, pace: .9, crowd: 2, parry: .24, roll: .42 },
    warlord: { name: 'Warlord', d: 'For those who have already killed a queen.', took: 1.3, dealt: .9, pace: 1.15, crowd: 3, parry: .18, roll: .36 }
  };
  CL.diff = CL.DIFFS.squire;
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
  /* looks: outfits from cl/data with a palette (slots in human.js), weapon and shield. Several entries = random variety */
  var LOOKS = {
    bandit: [
      { c: 'bandit', pal: { 0: 0x6a5236, 6: 0x7a2420, 4: 0x4a3222 }, w: 'sword', t: 0, sh: { k: 'round', device: 'planks', pal: { 0: 0x6a4a30, 6: 0x7a2a22 } } },
      { c: 'bandit2', pal: { 0: 0x5a5440, 6: 0x8a2a22, 4: 0x3e2a1c }, w: 'axe', hair: 0x3a2a1c },
      { c: 'bandit', pal: { 0: 0x4e4634, 6: 0x5e2220, 4: 0x3a281a }, w: 'axe', sh: { k: 'round', device: 'quarter', pal: { 0: 0x7a2a22, 6: 0x2a2420 } } },
      { c: 'bandit2', pal: { 0: 0x7a6a4c, 6: 0x6e2420, 4: 0x503824 }, w: 'sword', t: 0, hair: 0x7a5a34, tint: 0xe8d8cc }],
    brute: [{ c: 'brute', pal: { 0: 0x4a3c2c, 4: 0x3c2819, 8: 0x4a3826 }, w: 'greataxe' }],
    bowman: [{ c: 'bowman', pal: { 0: 0x4a5236, 6: 0x5a4a32, 4: 0x4a3222 }, w: 'bow' }, { c: 'bowman', pal: { 0: 0x5a4a38, 6: 0x6e2c24 }, w: 'bow' }],
    chief: [{ c: 'chief', pal: { 0: 0x5a1c18, 4: 0x2c1c14, 6: 0x9a2a20, 8: 0x5a4a3a, 1: 0x9aa0a6, 3: 0x5c6066 }, w: 'sword', t: 2, cape: 0x7a1a16, hair: 0x5a3a24, sh: { k: 'round', device: 'chevron', pal: { 0: 0x2a2020, 6: 0xa02a20 } } }],
    captain: [{ c: 'captain', pal: { 0: 0x22335c, 1: 0x9ea4ac, 2: 0x8a7a54, 3: 0x6a6e76, 8: 0x8a8278 }, w: 'greataxe', cape: 0x1e2c52, hair: 0xa09a90 }],
    hollow: [{ c: 'hollow', pal: { 0: 0x4a4450, 3: 0x5a4a3e, 1: 0x6a5a4c, 4: 0x2e2622 }, w: 'sword', t: 0, und: 1 }, { c: 'hollow2', pal: { 0: 0x3e3e4a, 6: 0x36303c, 3: 0x5c4e42, 1: 0x6a5c50, 4: 0x2e2622 }, w: 'axe', und: 1 }],
    gravewarden: [{ c: 'gravewarden', pal: { 0: 0x2c2440, 6: 0x241e34, 1: 0x6a6472, 2: 0x7a6a9a, 3: 0x4a4654, 11: 0x9a90a0, 12: 0x9a60ff }, w: 'greataxe', cape: 0x241c38, eyes: 0xa060ff, und: 1 }],
    warden: [{ c: 'warden', pal: { 0: 0x2a2422, 1: 0x4c4846, 2: 0x6a5038, 3: 0x3a3634, 11: 0x3c3632, 12: 0xff5a18, 7: 0x1c1816 }, w: 'greatsword', cape: 0x1c1412 }],
    guard: [{ c: 'guard', pal: { 0: 0x2f4468, 1: 0xa8aeb6, 3: 0x8a9097 }, w: 'spear', sh: { device: 'pale', pal: { 0: 0x2f4468, 6: 0xb8a888 } } }],
    wolf: { fur: .05, eyes: 0xffb040 },
    direwolf: { fur: .06, eyes: 0xff7020 },
    greymane: { fur: .075, eyes: 0x8ad0ff }
  };
  CL.FOE_LOOKS = LOOKS;
  /* each attack as motion capture: c = clip, m = [attack time, clip time] so the clip's impact meets the hit window */
  var ANIM = {
    slash: { c: 'one-hand-slash-combo', m: [[0, 0], [.34, .34], [.44, .40], [.52, .46], [.6, .55], [1, .66]] },
    slash2: { c: 'sword-regular-b', m: [[0, 0], [.34, .17], [.42, .2], [.5, .27], [.58, .35], [.95, .54]] },
    chop: { c: 'two-handed-overhead-slam', m: [[0, .02], [.55, .52], [.66, .62], [.74, .72], [.82, .8], [1.35, 1.2]] },
    lunge: { c: 'sword-dash-rm', m: [[0, 0], [.3, .2], [.5, .28], [.58, .34], [.78, .5], [1.1, 1.0]] },
    sweep: { c: 'two-handed-horizontal-swing', m: [[0, 0], [.52, .42], [.62, .47], [.74, .58], [.84, .68], [1.45, 1.1]] },
    slam: { c: 'two-handed-overhead-slam', m: [[0, 0], [.6, .44], [.86, .58], [.95, .68], [1.04, .8], [1.4, 1.05], [1.9, 1.5]] },
    combo: { c: 'one-hand-slash-combo', m: [[0, 0], [.46, .38], [.64, .55], [1, .97], [1.17, 1.12], [1.58, 1.18], [1.78, 1.34], [2.3, 1.6]] },
    charge: { c: 'shield-dash-rm', m: [[0, 0], [.5, .06], [.7, .1], [1.5, .42], [1.9, .8]] },
    nova: { c: 'attack-ground-pound', m: [[0, 0], [.9, 1.15], [1.25, 1.45], [1.4, 1.6], [1.8, 2.0], [2.2, 2.6]] },
    shoot: { c: 'bow-pull', m: [[0, .2], [.85, 2.1], [.95, 2.3], [1.5, 2.45]], up: true }
  };
  var SETS = {
    calm: { idle: 'idle-a', walk: 'walk', run: 'jog', sprint: 'sprint', back: 'walk-backwards' }, fight: { idle: 'idle-sword', walk: 'walk', run: 'jog', sprint: 'sprint', back: 'walk-backwards' },
    big: { idle: 'polearm-idle', walk: 'walk-large', run: 'jog', sprint: 'sprint', back: 'walk-backwards' }, dead: { idle: 'zombie-idle', walk: 'zombie-walk', run: 'zombie-run', back: 'walk-backwards' }, bow: { idle: 'idle-subtle', walk: 'walk-cautious', run: 'jog', back: 'walk-backwards' }
  };

  /* wolves: cl/beasts.js body. R keeps the fields the AI reads */
  function buildWolf(scene, T, L) {
    var b = CL.Beast('wolf', { coat: T.look, scale: T.scale, eye: L.eyes, eyeK: T.elite ? 2.5 : .5, fur: L.fur }), d = new THREE.Group(), glow = new THREE.Color();
    glow.setHex = function () { b.glow(0, 0, 0); }; glow.setRGB = function (r, g, c) { b.glow(r, g, c); }; scene.add(b.root);
    return { root: b.root, body: d, beast: b, wolf: true, cape: null, wmat: { emissive: glow }, seed: Math.random() };
  }

  /* a person: cl/human.js body + weapon. R keeps the fields the AI reads */
  function buildRig(scene, type) {
    var T = TYPES[type], L = LOOKS[T.look];
    if (T.beast) return buildWolf(scene, T, L);
    var k = L[Math.floor(Math.random() * L.length)], man = CL.Human(k.c, { pal: k.pal, scale: T.scale, hair: k.hair, eyes: k.eyes, tint: k.tint, mud: .8 }), R = { man: man, root: man.root, body: new THREE.Group(), look: k, wmat: { emissive: null } };
    scene.add(man.root); var w = CL.arms.weapon(k.w, k.t || 0); (k.w === 'bow' ? man.gripL : man.gripR).add(w.obj); R.weapon = w; R.wmat.emissive = w.glow;
    if (k.sh) { var s = CL.arms.shield(k.sh.k || 'kite', k.sh); man.armL.add(s.obj); R.shield = s; }
    if (k.cape) R.cape = CL.arms.Cape(scene, man, k.cape);
    if (T.ice) rime(man, T.boss);
    R.set = k.und ? SETS.dead : k.w === 'bow' ? SETS.bow : /great/.test(k.w) ? SETS.big : SETS.fight; R.calm = k.und ? SETS.dead : SETS.calm;
    return R;
  }

  /* ice that has grown over the dead of the long winter: on the shoulders and back, and as a crown on their king */
  var rimeG = null;
  function rime(man, king) {
    if (!rimeG) {
      var build = function (n, f, seed) { var b = CL.Mason(seed); b.clean = true; for (var i = 0; i < n; i++) f(b, i, function (x, y, z, r, h, rx, rz) { b.push(x, y, z, 0, rx, rz); b.geo(new THREE.ConeGeometry(r, h, 5, 1, true), 0, h / 2, 0, { L: 'snow', c: 0x9cd6f0, glow: 20.14, flat: 1, vary: .3 }); b.pop(); }); return b.build(); };
      rimeG = {
        back: build(15, function (b, i, c) { var s = i % 2 ? 1 : -1, k = Math.floor(i / 2) / 7; c(s * (.07 + k * .16), .10 + k * .07 + b.r() * .03, -.10 - (1 - k) * .03, .022 + b.r() * .022, .11 + b.r() * .19, -.95 + k * .5, -s * (.25 + k * .7)); }, 981),
        crown: build(13, function (b, i, c) { var a = (i / 12 - .5) * 5.2 + PI, h = .13 + (i % 3 === 0 ? .20 : i % 2 ? .08 : .02) + b.r() * .04; c(Math.sin(a) * .125, .185, Math.cos(a) * .135 + .015, .026, h, Math.cos(a) * .30, -Math.sin(a) * .30); }, 982),
        plates: build(16, function (b, i, c) { var s = i % 2 ? 1 : -1, k = Math.floor(i / 2) / 7; c(s * (.16 + k * .10), .17 - Math.abs(k - .5) * .06, -.10 + b.r() * .13, .028 + b.r() * .03, .16 + b.r() * .22, -.4 + b.r() * .3, -s * (.35 + k * .55)); }, 983) };
    }
    function wear(bone, g) { var m = new THREE.Mesh(g, CL.T.mat()); m.castShadow = true; man.B[bone].add(m); }
    if (king) { wear('head', rimeG.crown); wear('chest', rimeG.plates); } else wear('chest', rimeG.back);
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
      if (R.man) { var hy = Math.atan2(f.pos.x - from.x, f.pos.z - from.z) - f.yaw; R.man.hitFrom(Math.sin(hy), Math.cos(hy), Math.min(9, 3 + (poiseDmg || 10) * .12)); }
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
      R.root.visible = true; akey = ''; if (R.man) R.man.stop(0); if (R.beast) R.beast.stop(0); R.body.rotation.set(0, 0, 0); R.body.position.y = 0.95; R.root.position.copy(f.pos); f.yelled = false;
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
      var kn = f.foe && f.foe.alive ? f.foe : io.knight; f.t += dt; f.st0 += dt; f.cd -= dt * CL.diff.pace;
      var dx = kn.pos.x - f.pos.x, dz = kn.pos.z - f.pos.z, dist = Math.hypot(dx, dz), toK = Math.atan2(dx, dz);
      var near = dist < 150; f.camD = CL.camPos ? Math.hypot(CL.camPos.x - f.pos.x, CL.camPos.z - f.pos.z) : dist;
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
          for (var q = 0; q < 40; q++) { var qa = q / 40 * PI * 2; CL.dust.spawn(qx, qy + 0.2, qz, Math.cos(qa) * 9, 0.6, Math.sin(qa) * 9, T.ice ? 0x9ab0c0 : 0x5a4a40, 0.8, 0.9, 0, 2.2); CL.fx.spawn(qx, qy + 0.3, qz, Math.cos(qa) * 7, 1.5, Math.sin(qa) * 7, T.ice ? 0x80d0ff : 0xff7a30, 0.5, 0.25, 2, 2); }
          K.audio.thud(1.2); if (io.shake) io.shake(0.7);
          if (Math.hypot(kn.pos.x - qx, kn.pos.z - qz) < A.quake && kn.grounded) { var r2 = kn.hurt(T.dmg * 0.8, { x: qx, z: qz }, 2, { unblockable: true, foe: f }); if (io.onEvent) io.onEvent('struck', f, r2); }
        }
        if (A.nova && !a.novaed) {
          if (Math.random() < 0.8) { var na = Math.random() * PI * 2, nr = Math.random() * A.radius; CL.fx.spawn(f.pos.x + Math.cos(na) * nr, f.pos.y + 0.1, f.pos.z + Math.sin(na) * nr, 0, 2, 0, T.ice ? 0x60c0ff : 0xff5a20, 0.6, 0.3, -1, 1); }
          if (a.t > A.nova) {
            a.novaed = true; K.audio.noise(1.2, { vol: 0.3, type: 'lowpass', freq: 1800, slide: 60 }); K.audio.tone(55, 1, { vol: 0.2, slide: 30 }); if (io.shake) io.shake(0.8);
            for (var n = 0; n < 90; n++) { var a2 = n / 90 * PI * 2; CL.fx.spawn(f.pos.x, f.pos.y + 0.5, f.pos.z, Math.cos(a2) * 16, 1 + Math.random() * 3, Math.sin(a2) * 16, Math.random() < 0.5 ? (T.ice ? 0x60c0ff : 0xff6a20) : T.ice ? 0xd0f0ff : 0xffb040, 0.6, 0.45, 2, 1.5); }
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
          var canAtk = f.cd <= 0 && (f.elite || CL.foeTokens < CL.diff.crowd || f.token);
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
        // a wall between it and where it wants to be: it walks round, one way and then the other
        if (want > 1) { f.goT = (f.goT || 0) + dt; if (f.goT > .5) { if (f.goP && Math.hypot(f.pos.x - f.goP[0], f.pos.z - f.goP[1]) < want * f.goT * .35) { f.detS = f.detT > 0 ? -f.detS : f.t - (f.detAt || -9) < 3 ? f.detS : Math.random() < .5 ? -1 : 1; f.detT = 1.3 + Math.random() * .9; f.detAt = f.t + f.detT; } f.goP = [f.pos.x, f.pos.z]; f.goT = 0; } } else { f.goT = 0; f.goP = null; }
        if (f.detT > 0) { f.detT -= dt; var dc = Math.cos(1.3), ds = Math.sin(1.3) * f.detS, tx0 = tvx; tvx = tvx * dc + tvz * ds; tvz = tvz * dc - tx0 * ds; }
        f.vel.x += (tvx - f.vel.x) * Math.min(1, 8 * dt); f.vel.z += (tvz - f.vel.z) * Math.min(1, 8 * dt);
      } else if (face != null) f.yaw = K.dampAngle(f.yaw, face, f.boss ? 6 : 10, dt);
      // separation from other foes + the knight
      var foes = io.foes;
      for (var i = 0; i < foes.length; i++) { var o = foes[i]; if (o === f || !o.alive || o.state === 'gone') continue; var ox = f.pos.x - o.pos.x, oz = f.pos.z - o.pos.z, od = Math.hypot(ox, oz), m = f.r + o.r + 0.3; if (od < m && od > 1e-3) { f.pos.x += ox / od * (m - od) * 0.5; f.pos.z += oz / od * (m - od) * 0.5; } }
      if (dist < f.r + kn.R0 + 0.1 && dist > 1e-3 && kn.state !== 'dodge') { var pm = f.r + kn.R0 + 0.1 - dist; f.pos.x -= dx / dist * pm; f.pos.z -= dz / dist * pm; }
      // integrate
      var nx = f.pos.x + f.vel.x * dt, nz = f.pos.z + f.vel.z * dt, g0 = CL.ground(f.pos.x, f.pos.z, f.pos.y), g1 = CL.ground(nx, nz, f.pos.y), run = Math.hypot(nx - f.pos.x, nz - f.pos.z);
      if (run > 1e-4 && (g1 - g0) / run > 1.1) { nx = f.pos.x; nz = f.pos.z; }
      f.pos.x = nx; f.pos.z = nz; CL.collide(f.pos, f.r);
      f.pos.y = K.damp(f.pos.y, CL.ground(f.pos.x, f.pos.z, f.pos.y), 20, dt);
      R.root.position.copy(f.pos); R.root.rotation.y = f.yaw;
      animate(dt, Math.hypot(f.vel.x, f.vel.z));
      if (f.boss && f.phase2 && Math.random() < 0.5) CL.fx.spawn(f.pos.x + (Math.random() - 0.5) * 1.5, f.pos.y + Math.random() * 3, f.pos.z + (Math.random() - 0.5) * 1.5, 0, 1.5, 0, 0xff6a20, 0.8, 0.14, -0.6, 1);
      if (T.undead && Math.random() < dt * 3) CL.fx.spawn(f.pos.x, f.pos.y + f.h * 0.9, f.pos.z, 0, 0.6, 0, 0x9a6aff, 0.8, 0.1, -0.3, 1);
    };

    /* ------------------------------------------------ animation */
    var akey = '', atkN = 0, turnLod = 0;
    function animate(dt, sp) {
      if (R.wolf) return animateWolf(dt, sp);
      var man = R.man, st = f.state, cs = Math.cos(f.yaw), sn = Math.sin(f.yaw), vf = f.vel.x * sn + f.vel.z * cs, vs = f.vel.x * cs - f.vel.z * sn, key = f.dormant ? 'dormant' : st;
      var dist = f.camD == null ? 20 : f.camD; man.camD = dist; man.setLod(dist < 26 * Math.max(1, f.scale) ? 0 : 1);
      if (st === 'attack' && f.atk) { if (!f.atk.id) f.atk.id = ++atkN; key = 'attack' + f.atk.id; } else if (st === 'chase' || st === 'idle' || st === 'return' || st === 'recover') key = 'go';
      if (key !== akey) {
        var was = akey; akey = key;
        if (st === 'attack' && f.atk) { var A = ANIM[f.atk.name] || ANIM.slash; man.act(A.c, { map: A.m, hold: true, upper: A.up, fade: .14 }); }
        else if (key === 'go') man.stop(.25);
        else if (key === 'dormant') man.act('kneel', { map: [[0, 1.9], [9, 1.9]], hold: true, fade: 0 });
        else if (st === 'intro') man.act('kneel', { map: [[0, 1.9], [1.2, .1]], hold: true, fade: .1 });
        else if (st === 'dead') man.act(T.undead ? 'death-b' : ['death-a', 'death-b', 'death-c', 'death-d'][f.id % 4], { hold: true, fade: .12, rate: 1.3 });
        else if (st === 'collapse') man.act('death-b', { hold: true, fade: .1, rate: 1.5 });
        else if (st === 'stagger') man.act('idle-shield-break', { map: [[0, 0], [.35, .4], [Math.max(.6, f.stagT), 1.0]], hold: true, fade: .07 });
        else if (st === 'flinch') man.act('hit-head', { map: [[0, .05], [.32, .42]], hold: true, fade: .05 });
      }
      if (st === 'intro' && f.st0 > 1.25 && !f.yelled) { f.yelled = true; man.act('zombie-yell', { map: [[0, .6], [1.35, 2.6]], hold: true, fade: .2 }); }
      if (st === 'collapse' && f.st0 > 2.2 && !f.rising) { f.rising = true; man.act('zombie-rise', { map: [[0, 1.2], [2.0, 3.7]], hold: true, fade: .45 }); } else if (st !== 'collapse') f.rising = false;
      if (st === 'attack' && f.atk) {
        var t = f.atk.t, AA = f.atk.A, nextAct = AA.act ? AA.act[0] : AA.acts ? AA.acts[0][0] : AA.nova || AA.shoot || 0;
        if (t < nextAct) { var g = 0.5 + 0.5 * Math.sin(f.t * 22), ks = Math.min(1, t / .2); if (AA.red) R.wmat.emissive.setRGB((1.0 + g) * ks, 0.08 * ks, 0.03 * ks); else R.wmat.emissive.setRGB((0.16 + g * 0.12) * ks, (0.11 + g * 0.08) * ks, 0.06 * ks); } else R.wmat.emissive.setRGB(0, 0, 0);
      }
      if (R.weapon.draw) { var dr = st === 'attack' && f.atk && f.atk.t < f.atk.A.shoot ? Math.min(1, Math.max(0, f.atk.t - .15) / 0.6) : 0; R.weapon.draw(dr); R.weapon.arrow.visible = dr > 0; }
      if (T.undead && man.mat.e) man.mat.e.emissiveIntensity = f.alive && st !== 'collapse' ? 5 : 0;
      if (f.boss) man.mat.g.userData.u.uHeat.value = f.phase2 ? 2.2 : f.dormant ? -.85 : 0;
      man.spinePitch = f.aggro && f.knightPitch ? f.knightPitch : 0;
      if (st !== 'dead' || f.st0 < 5) { man.loco(dt, vf, vs, f.aggro ? R.set : R.calm); man.update(dt, st === 'dead' || st === 'collapse' ? null : CL.ground); }
      if (R.cape) R.cape.update(dt);
    }
    function animateWolf(dt, sp) {
      var b = R.beast, st = f.state, key = st, D = f.camD == null ? 20 : f.camD; b.setLod(D < 15 * Math.max(1, f.scale) ? 0 : 1);
      if (st === 'attack' && f.atk) { if (!f.atk.id) f.atk.id = ++atkN; key = 'attack' + f.atk.id; } else if (st === 'chase' || st === 'idle' || st === 'return' || st === 'recover') key = 'go';
      if (key !== akey) {
        akey = key; if (st === 'attack' && f.atk) { var A = f.atk.A; if (A.howl) b.act('howl', { map: [[0, 0], [.4, .9], [1.6, 2.3]], hold: true, fade: .15 }); else if (A.dash) b.act('jump', { map: [[0, .1], [A.dash[0], .55], [A.dash[1], 1.25], [A.dur, 1.95]], hold: true, fade: .1 }); else b.act('bite', { map: [[0, 0], [A.act[0], .32], [A.act[1], .5], [A.dur, .83]], hold: true, fade: .08 }); }
        else if (st === 'dead') b.act('death', { hold: true, fade: .1, rate: 1.4 }); else if (st === 'stagger') b.act('shake-off', { map: [[0, .3], [Math.max(.6, f.stagT), 1.3]], hold: true, fade: .08 }); else if (st === 'flinch') b.act('sneak', { map: [[0, .1], [.3, .3]], hold: true, fade: .05 }); else b.stop(.18);
      }
      if (key === 'go' && !f.aggro && sp < .3 && !b.action && f.t % 23 > 14 && R.seed > .45) b.act(R.seed > .75 ? 'sit' : 'sleep', { map: [[0, 0], [1.4, R.seed > .75 ? 1.4 : 3.6]], hold: true, fade: .5 }); else if (key === 'go' && b.action && (f.aggro || sp > .3 || f.t % 23 <= 14)) b.stop(.3);
      if (st === 'attack' && f.atk && f.atk.A.act) { var A2 = f.atk.A, k = f.atk.t < A2.act[0] ? Math.min(1, f.atk.t / .2) * (.7 + .3 * Math.sin(f.t * 22)) : 0; if (A2.red) b.glow(1.3 * k, .1 * k, .04 * k); else b.glow(.1 * k, .07 * k, .04 * k); }
      b.alert = f.aggro; b.jaw = st === 'attack' ? .15 : f.aggro ? .12 + Math.max(0, Math.sin(f.t * 9)) * .1 : .02;
      if (st === 'dead' && f.st0 > 4) return; b.loco(dt, sp); R.skip = (R.skip || 0) + dt; if (D > 50 && R.skip < .05) return; b.update(R.skip, st === 'attack' && f.atk && f.atk.A.dash ? null : CL.ground); R.skip = 0;
    }
    return f;
  }

  /* ---------------------------------------------------------------- arrows */
  function Arrows(scene) {
    var pool = [];
    for (var n = 0; n < 24; n++) { var am = CL.arms.arrow(); am.visible = false; scene.add(am); pool.push({ m: am, on: false, pos: new V3(), vel: new V3(), life: 0, from: null, dmg: 0 }); }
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
    CL.foeTokens = 0;
    var list = [], arrows = Arrows(scene), P = CL.PLACES;
    var host = { add: add, arrows: arrows, list: list, onEvent: null, chief: null, gravewarden: null, warden: null };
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
        var f = list[i]; f.update(dt, io); if (f.temp && f.state === 'gone') { list.splice(i--, 1); f.R.root.parent && f.R.root.parent.remove(f.R.root); if (f.R.man) f.R.man.dispose(); if (f.R.cape) scene.remove(f.R.cape.mesh); continue; }
        // respawn the rank and file a while after they fall, out of sight
        if ((f.state === 'gone' || f.state === 'dead') && !f.elite) { f.respawn += dt; if (f.respawn > 150 && Math.hypot(knight.pos.x - f.home.x, knight.pos.z - f.home.z) > 70) { f.respawn = 0; f.reset(true); } }
      }
      arrows.update(dt, knight, function (f, r) { if (host.onEvent) host.onEvent('struck', f, r); });
    };
    host.near = function (p, r) { return list.filter(function (f) { return f.alive && f.state !== 'gone' && !f.dormant && Math.hypot(f.pos.x - p.x, f.pos.z - p.z) < r; }); };
    host.push = function (p, r) { list.forEach(function (f) { if (!f.alive || f.state === 'gone' || Math.abs(p.y - f.pos.y) > 4) return; var dx = p.x - f.pos.x, dz = p.z - f.pos.z, d = Math.hypot(dx, dz), m = r + f.r; if (d < m && d > 1e-3) { p.x += dx / d * (m - d); p.z += dz / d * (m - d); } }); };
    return host;
  };
})();
