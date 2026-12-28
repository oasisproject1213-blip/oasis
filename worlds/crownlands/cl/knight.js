/* =====================================================================================
   CROWNLANDS · the knight. Procedural rig (no model files), sword + kite shield.

   LMB          sword combo (3 strikes)       hold LMB   heavy overhead (charge, breaks guards)
   RMB (hold)   raise the shield. Raise it just before a hit = PARRY (staggers the attacker)
   Space        dodge roll (brief invulnerability)          Shift  sprint
   1 / 2 / 3    Whirlwind · Fireball · War Cry (cost Arcana, have cooldowns)
   R            drink a potion
   B            bow in hand / sword in hand. With the bow: hold RMB (or LMB) to aim and draw, LMB to loose
   G            whistle for the horse (steed.js). Riding: sword and bow both work from the saddle

   The knight never decides what an enemy is: it sweeps an arc in front of it during each
   strike's active window and calls onHit(foe, damage, kind, point). main.js does the rest.
   EXPAND: new strike -> MOVES. New skill -> SKILLS + a branch in startSkill().
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, CL = window.CL;
  var V3 = THREE.Vector3, PI = Math.PI;
  function ease(t) { return t * t * (3 - 2 * t); }
  var moveN = 0;
  function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

  /* sword pivot keys: [t, rx, ry, roll]. rx 0 = blade up, PI/2 = forward, PI = down. ry swings it sideways
     (+ = toward the knight's left). active = hit window, reach in metres, arc = half angle, lunge = [t0, t1, speed] */
  var MOVES = {
    cut1: { dur: 0.56, active: [0.13, 0.28], dmg: 1.0, reach: 2.5, arc: 1.25, poise: 14, lunge: [0.08, 0.24, 4.2], next: 0.26, swing: 0.12, st: 0.09 },
    cut2: { dur: 0.58, active: [0.13, 0.29], dmg: 1.05, reach: 2.5, arc: 1.25, poise: 14, lunge: [0.08, 0.24, 4.2], next: 0.28, swing: 0.12, st: 0.09 },
    cut3: { dur: 0.78, active: [0.27, 0.42], dmg: 1.6, reach: 2.8, arc: 0.85, poise: 34, lunge: [0.2, 0.38, 6.0], next: 0.5, swing: 0.26, st: 0.12 },
    heavy: { dur: 0.86, active: [0.07, 0.22], dmg: 2.3, reach: 3.0, arc: 0.75, poise: 70, lunge: [0.04, 0.2, 5.0], swing: 0.06, st: 0 }
  };
  var COMBO = ['cut1', 'cut2', 'cut3'];
  /* skills: key, Arcana cost, cooldown, the level that unlocks it */
  var SKILLS = [
    { id: 'whirl', name: 'Whirlwind', key: 'Digit1', cost: 28, cd: 6, lvl: 1, desc: 'Spin with your blade out, striking everything around you.' },
    { id: 'fire', name: 'Fireball', key: 'Digit2', cost: 34, cd: 4, lvl: 3, desc: 'Hurl a ball of flame that bursts on impact. Hollows burn for double.' },
    { id: 'cry', name: 'War Cry', key: 'Digit3', cost: 40, cd: 22, lvl: 5, desc: 'Stagger nearby foes and fight harder for 12 seconds.' }
  ];
  CL.SKILLS = SKILLS;

  /* gear looks by tier: outfit in cl/data, palette, cape and shield */
  var LOOK = [
    { c: 'knight0', pal: { 0: 0x5a5138, 4: 0x4a3222, 8: 0x4a3322 }, sh: { k: 'round', device: 'planks', pal: { 0: 0x5a4a34, 6: 0x4a3a28, 3: 0x5a5652, 1: 0x8a8680 } } },
    { c: 'knight1', pal: { 0: 0x2f4468, 1: 0xaab0b8, 3: 0x8a9097, 8: 0x4a3322 }, sh: { device: 'pale', pal: { 0: 0x2f4468, 6: 0xb8a888, 3: 0x6a6c70 } } },
    { c: 'knight2', pal: { 0: 0x6e2822, 1: 0xb8bec6, 2: 0x9a7a44, 3: 0x8a9097, 7: 0x3a3a42 }, cape: 0x5a1e1c, sh: { device: 'chevron', pal: { 0: 0x6e2822, 6: 0xcbb98e, 3: 0x7a6a48 } } },
    { c: 'knight3', pal: { 0: 0x2a3c6c, 1: 0xc4cad2, 2: 0xb48a48, 3: 0x90969e }, cape: 0x24345e, sh: { device: 'cross', pal: { 0: 0x24345e, 2: 0xc8a050, 3: 0x9a7a40 } } },
    { c: 'knight4', pal: { 0: 0x7a1c20, 1: 0xdce2ea, 2: 0xe0b04c, 3: 0xa0a6ae }, cape: 0x7a1c20, sh: { device: 'sun', pal: { 0: 0x7a1c20, 2: 0xe6b858, 3: 0xc89840 } } }
  ];
  CL.KNIGHT_LOOKS = LOOK;
  /* the strikes as motion capture: [strike time, clip time]. The clip's own impact lines up with MOVES.active */
  var ANIM = {
    cut1: { c: 'sword-regular-a', m: [[0, .10], [.13, .185], [.21, .26], [.28, .33], [.42, .42], [.56, .42]], f: .07 },
    cut2: { c: 'sword-regular-b', m: [[0, .10], [.13, .19], [.22, .26], [.29, .34], [.44, .46], [.58, .54]], f: .06 },
    cut3: { c: 'sword-regular-c', m: [[0, .42], [.2, .56], [.27, .61], [.34, .67], [.42, .76], [.6, .95], [.78, 1.2]], f: .08 },
    heavy: { c: 'sword-attack', m: [[0, .42], [.07, .47], [.14, .54], [.22, .62], [.45, .85], [.86, 1.12]], f: .05 }
  };
  var IDLE_CALM = { idle: 'idle-a', walk: 'walk', run: 'jog', sprint: 'sprint', back: 'walk-backwards' }, IDLE_FIGHT = { idle: 'idle-sword', walk: 'walk', run: 'jog', sprint: 'sprint', back: 'walk-backwards' }, IDLE_RIDE = { idle: 'mount-idle' };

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
    var R = { root: new THREE.Group(), body: new THREE.Group(), shieldPivot: null, sword: null, armL: { el: null } }, trail = Trail(scene), man = null, cape = null, blade = null, shield = null, bow = null;
    var H = {
      R: R, pos: new V3(), vel: new V3(), yaw: 0, vy: 0, grounded: true,
      R0: 0.42, hp: 100, maxHp: 100, st: 1, stWait: 0, mana: 60, maxMana: 60, state: 'move', st0: 0, t: 0,
      combo: -1, queued: false, move: null, hitSet: null, charge: 0, iframe: 0, potions: 3, maxPotions: 3,
      blocking: false, blockT: 0, buff: 0, cd: [0, 0, 0], level: 1, speed: 0, phase: 0, sprinting: false, knockT: 0,
      stats: { str: 0, vit: 0, arc: 0 }, sword: 0, armour: 0, onHit: null, onNote: null, onParry: null, onSkill: null,
      perk: {}, bowOut: false, draw: 0, aiming: false, arrows: 20, bow: 0, mount: null, undyingT: 0
    };
    function pk(k) { return H.perk[k] || 0; }          // talents, relics and boons, summed by saga.js
    var tmp = new V3(), tmp2 = new V3(), tipW = new V3(), baseW = new V3(), handW = new V3();
    var fireballs = [], fbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 2.6, 0.8) });
    for (var i = 0; i < 6; i++) { var fm = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), fbMat); fm.visible = false; scene.add(fm); fireballs.push({ m: fm, on: false, pos: new V3(), vel: new V3(), life: 0 }); }
    var fbLight = new THREE.PointLight(0xff8030, 0, 14, 2); scene.add(fbLight);

    /* ------------------------------------------------ derived stats */
    H.setGear = function (sword, armour) {
      var L = LOOK[armour];
      if (!man || H.armour !== armour || !H.dressed) {
        var old = man; man = H.man = CL.Human(L.c, { pal: L.pal, hair: 0x6a5038 }); scene.add(man.root); man.root.position.copy(H.pos); man.root.rotation.y = H.yaw;
        if (old) { old.dispose(); } if (cape) { scene.remove(cape.mesh); cape = null; } blade = null;
        shield = CL.arms.shield(L.sh.k || 'kite', L.sh); man.armL.add(shield.obj); if (L.cape) cape = CL.arms.Cape(scene, man, L.cape);
        bow = CL.arms.weapon('bow'); bow.obj.visible = false; man.gripL.add(bow.obj);
        R.root = man.root; R.shieldPivot = shield.obj; R.armL.el = man.B.handL; H.dressed = true; akey = '';
      }
      if (!blade || H.sword !== sword) { if (blade) man.gripR.remove(blade.obj); blade = CL.arms.weapon('sword', sword); man.gripR.add(blade.obj); R.sword = blade.obj; }
      gearVis(); H.sword = sword; H.armour = armour; H.blade = blade; H.cape = cape;
      trail.color.setRGB(sword >= 4 ? 2.2 : 1.4, sword >= 4 ? 1.4 : 1.4, sword >= 4 ? 0.5 : sword >= 3 ? 1.9 : 1.25);
      H.recalc();
    };
    H.setStats = function (s, level) { H.stats = s; H.level = level || H.level; H.recalc(); };
    H.recalc = function () {
      var rh = H.hp / H.maxHp, rm = H.mana / H.maxMana;
      H.maxHp = Math.round(100 + H.stats.vit * 14 + H.armour * 22 + (H.level - 1) * 4 + pk('hp'));
      H.maxMana = Math.round(60 + H.stats.arc * 10 + pk('mana'));
      H.hp = Math.max(1, Math.min(H.maxHp, H.maxHp * (isFinite(rh) ? rh : 1))); H.mana = H.maxMana * (isFinite(rm) ? rm : 1);
    };
    H.dmgMul = function () { return (1 + H.stats.str * 0.08) * [1, 1.3, 1.65, 2.05, 2.55][H.sword] * (H.buff > 0 ? 1.35 : 1) * (1 + pk('might')); };
    H.bowMul = function () { return (1 + H.stats.str * 0.03 + H.stats.arc * 0.04 + H.level * 0.03) * [1, 1.35, 1.75, 2.2][H.bow] * (H.buff > 0 ? 1.35 : 1) * (1 + pk('bow') + pk('might') * .5); };
    H.arcMul = function () { return (1 + H.stats.arc * 0.1) * (1 + H.level * 0.03) * (H.buff > 0 ? 1.2 : 1) * (1 + pk('arcp')); };
    H.armourCut = function () { return Math.min(0.72, Math.min(0.55, H.armour * 0.1 + H.stats.vit * 0.01) + pk('cut') + (pk('ironwill') && H.hp < H.maxHp * .25 ? .3 : 0)); };
    H.skillReady = function (i) { var s = SKILLS[i]; return knows(s) && !(H.cd[i] > 0) && H.mana >= s.cost; };
    function knows(s) { return CL.knows ? CL.knows(s) : H.level >= s.lvl; }

    /* sword points in world space */
    H.bladeTip = function () { R.sword.updateWorldMatrix(true, false); baseW.set(0, blade.base + .12, 0).applyMatrix4(R.sword.matrixWorld); tipW.set(0, blade.tip, 0).applyMatrix4(R.sword.matrixWorld); return tipW; };

    /* ------------------------------------------------ taking hits. returns 'miss' | 'parry' | 'block' | 'break' | 'hit' */
    H.hurt = function (dmg, from, power, o) {
      o = o || {};
      if (H.state === 'dead' || H.iframe > 0) return 'miss'; var riding = !!H.mount;
      var toA = Math.atan2(from.x - H.pos.x, from.z - H.pos.z), facing = Math.abs(wrap(toA - H.yaw)) < 1.3;
      dmg *= CL.diff.took; H.hurtT = H.t;
      if (H.blocking && facing && !o.unblockable) {
        R.shieldPivot.updateWorldMatrix(true, false); handW.set(0, 0.1, 0.1).applyMatrix4(R.shieldPivot.matrixWorld);
        if (H.blockT < CL.diff.parry) {   // perfect parry
          CL.fx.burst(handW, 30, 7, 0xffe0a0, 0.45, 0.13, 6); K.audio.tone(1568, 0.5, { type: 'triangle', vol: 0.12, slide: 1900 }); K.audio.noise(0.2, { vol: 0.15, type: 'highpass', freq: 3000 });
          H.st = Math.min(1, H.st + 0.15); if (H.onParry) H.onParry(o.foe); return 'parry';
        }
        var cost = (0.1 + dmg * 0.009) * (power >= 2 ? 1.6 : 1) * (1 - H.armour * 0.06) * (1 - pk('wall'));
        CL.fx.burst(handW, 14, 5, 0xffc070, 0.35, 0.1, 8); K.audio.noise(0.18, { vol: 0.16, type: 'bandpass', freq: 1800, q: 2 }); K.audio.tone(320, 0.18, { type: 'square', vol: 0.05, slide: 200 });
        tmp.set(H.pos.x - from.x, 0, H.pos.z - from.z).normalize(); H.vel.addScaledVector(tmp, power >= 2 ? 6 : 3); H.knockT = 0.15;
        if (H.st >= cost) { H.st -= cost; H.stWait = 0.8; H.hp = Math.max(1, H.hp - dmg * 0.12); return 'block'; }
        H.st = 0; H.stWait = 1.2; H.blocking = false; H.state = 'stagger'; H.st0 = 0; H.hp = Math.max(0, H.hp - dmg * 0.5);
        K.audio.tone(140, 0.4, { type: 'sawtooth', vol: 0.06, slide: 60 }); if (H.hp <= 0) { H.state = 'dead'; H.st0 = 0; } return 'break';
      }
      dmg *= 1 - H.armourCut(); if (H.hp - dmg <= 0 && pk('undying') && H.t > H.undyingT) { H.undyingT = H.t + 180; dmg = Math.max(0, H.hp - 1); H.hp = 1; H.heal(H.maxHp * .35); H.iframe = 1.5; dmg = 0; if (H.onNote) H.onNote('Undying: you refuse to fall'); CL.fx.burst(tmp.copy(H.pos).setY(H.pos.y + 1), 50, 6, 0xffe0a0, .8, .2, -1); }
      H.hp = Math.max(0, H.hp - dmg); H.knockT = 0.3;
      tmp.set(H.pos.x - from.x, 0, H.pos.z - from.z); if (tmp.lengthSq() < 1e-4) tmp.set(0, 0, 1); tmp.normalize();
      if (riding && H.hp > 0 && !(power >= 2 && Math.random() < .5)) { man.hitFrom(0, -1, 6); K.audio.thud(.5); return 'hit'; } if (riding && H.dismount) H.dismount(true); H.draw = 0;
      H.vel.copy(tmp).multiplyScalar(power >= 2 ? 10 : 4.5); if (power >= 2) { H.vy = 5; H.grounded = false; }
      man.hitFrom(Math.sin(Math.atan2(tmp.x, tmp.z) - H.yaw), Math.cos(Math.atan2(tmp.x, tmp.z) - H.yaw), power >= 2 ? 9 : 6);
      H.move = null; H.combo = -1; H.charge = 0; H.blocking = false;
      if (H.hp <= 0) { H.state = 'dead'; H.st0 = 0; } else if (H.state !== 'whirl') { H.state = power >= 2 ? 'down' : 'hurt'; H.st0 = 0; }
      K.audio.thud(power >= 2 ? 1 : 0.55); K.audio.tone(150, 0.2, { type: 'square', vol: 0.05, slide: 80 });
      return 'hit';
    };
    H.heal = function (v) { H.hp = Math.min(H.maxHp, H.hp + v); };
    H.revive = function (x, z) { H.pos.set(x, CL.ground(x, z), z); H.vel.set(0, 0, 0); H.hp = H.maxHp; H.st = 1; H.mana = H.maxMana; H.state = 'move'; H.st0 = 0; H.move = null; akey = ''; man.stop(0); if (cape) cape.reset(); };

    function startMove(name, mul) { H.move = { id: ++moveN, name: name, mv: MOVES[name], t: 0, mul: mul || 1, swung: false }; H.hitSet = {}; H.state = 'attack'; H.queued = false; }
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
      if (!knows(s)) { if (H.onNote) H.onNote(s.need ? s.name + ' has to be taught to you. Its name is spoken at ' + s.need : s.name + ' unlocks at level ' + s.lvl); return; }
      if (H.cd[i] > 0) return;
      if (H.mana < s.cost) { if (H.onNote) H.onNote('Not enough Arcana'); K.audio.tone(200, 0.1, { type: 'square', vol: 0.04 }); return; }
      H.mana -= s.cost; H.cd[i] = s.cd; H.st0 = 0; H.move = null; H.combo = -1; H.blocking = false; H.hitSet = {};
      if (s.id === 'whirl') { H.state = 'whirl'; H.whirlTick = 0; K.audio.noise(1.3, { vol: 0.12, type: 'bandpass', freq: 600, slide: 1400, q: 2 }); }
      if (s.id === 'fire') { H.state = 'cast'; H.cast = false; var ty = softTarget(io); if (ty != null) H.yaw = ty; else H.yaw = io.camYaw + PI; K.audio.noise(0.5, { vol: 0.06, type: 'lowpass', freq: 400, slide: 1800 }); }
      if (s.id === 'cry') { H.state = 'cry'; H.cried = false; }
      H.castFn = s.id === 'fire' ? launchFireball : null;
      if (s.need && CL.magic && CL.magic.cast[s.id]) { H.state = 'cast'; H.cast = false; H.castFn = CL.magic.cast[s.id]; var tz = s.id === 'mend' ? null : softTarget(io); if (tz != null) H.yaw = tz; else if (s.id !== 'mend') H.yaw = io.camYaw + PI; }
      if (H.onSkill) H.onSkill(s.id);
    }
    function launchFireball(io) {
      var fb = null; for (var k = 0; k < fireballs.length; k++) if (!fireballs[k].on) { fb = fireballs[k]; break; } if (!fb) fb = fireballs[0];
      man.gripL.updateWorldMatrix(true, false); fb.pos.set(0, 0, 0.15).applyMatrix4(man.gripL.matrixWorld);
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
    H.soar = function (to) { if (H.fly || H.state === 'dead') return; H.fly = { a: [H.pos.x, H.pos.y, H.pos.z], to: to, t: 0, T: Math.max(2.6, Math.hypot(to[0] - H.pos.x, to[1] - H.pos.y, to[2] - H.pos.z) / 26) }; K.audio.noise(2.6, { vol: .12, type: 'bandpass', freq: 380, slide: 1500, q: .8 }); };
    H.update = function (dt, io) {
      var inp = io.input, mv = inp.move(), mouse = inp.mouse;
      H.t += dt; H.st0 += dt; H.iframe = Math.max(0, H.iframe - dt); H.knockT = Math.max(0, H.knockT - dt); H.buff = Math.max(0, H.buff - dt);
      for (var c = 0; c < SKILLS.length; c++) H.cd[c] = Math.max(0, (H.cd[c] || 0) - dt);
      H.stWait -= dt; if (H.stWait <= 0 && !H.sprinting && !H.blocking) H.st = Math.min(1, H.st + dt * (H.buff > 0 ? 0.55 : 0.36) * (1 + pk('wind')));
      if (H.blocking) H.st = Math.min(1, H.st + dt * 0.08);
      H.mana = Math.min(H.maxMana, H.mana + dt * (1.6 + H.stats.arc * 0.15) * (1 + pk('well')));
      if (CL.diff.heal && H.state !== 'dead' && H.t - (H.hurtT || -9) > 5) H.hp = Math.min(H.maxHp, H.hp + H.maxHp * .05 * dt);
      if (pk('regen') && H.state !== 'dead') H.hp = Math.min(H.maxHp, H.hp + pk('regen') * dt);
      updateFireballs(dt, io); updateArrows(dt, io);

      var cy = io.camYaw, fx = -Math.sin(cy), fz = -Math.cos(cy), rx = Math.cos(cy), rz = -Math.sin(cy);
      var wx = fx * mv.y + rx * mv.x, wz = fz * mv.y + rz * mv.x, wl = Math.hypot(wx, wz);
      var free = !inp.suspended;
      var lmbHit = free && mouse.hit[0], lmbDown = free && mouse.down[0], rmbDown = free && (mouse.down[2] || inp.pad.lt > 0.5);
      var want = 0, faceTo = null, lockYaw = io.lock && io.lock.alive ? Math.atan2(io.lock.pos.x - H.pos.x, io.lock.pos.z - H.pos.z) : null;
      H.sprinting = false;
      var wasBlocking = H.blocking; H.blocking = false;

      H.aiming = false;
      if (free && inp.hit('KeyB') && (H.state === 'move' || H.state === 'ride')) H.setBow(!H.bowOut);
      if (H.bowOut && (H.state === 'move' || H.state === 'aim' || H.state === 'ride')) {
        var rmb = rmbDown, hold = rmb || lmbDown, was = H.draw;
        if (hold && H.arrows > 0 && H.nockT <= 0) { H.aiming = true; H.draw = Math.min(1, H.draw + dt / .75 * (1 + pk('quick'))); if (was < 1 && H.draw >= 1) K.audio.tone(620, .06, { type: 'triangle', vol: .03 }); if (was === 0) K.audio.noise(.5, { vol: .04, type: 'bandpass', freq: 500, slide: 900, q: 3 }); }
        else if (hold && H.arrows <= 0 && (lmbHit || mouse.hit[2]) && H.onNote) H.onNote('No arrows left. Bryn sells more, and spent arrows can be picked up');
        else if (hold) H.aiming = true;
        if (H.draw > .22 && ((rmb && lmbHit) || (!rmb && !lmbDown))) { loose(io); }
        else if (!hold) H.draw = Math.max(0, H.draw - dt * 4);
        H.nockT = Math.max(0, (H.nockT || 0) - dt);
        if (H.state !== 'ride') { if (H.aiming || H.nockT > .15) H.state = 'aim'; else if (H.state === 'aim') H.state = 'move'; }
        lmbHit = false; lmbDown = false; rmbDown = false;
      } else H.draw = 0;
      if (H.state === 'ride') {                       // the horse does the walking; the rider still fights
        if (H.mount) H.mount.drive(dt, io, wx, wz, wl, free);
        if (H.st <= 0) H.st = 0;
        if (lmbHit && !H.rideCut && spendSt(.07)) { H.rideCut = { t: 0, side: (H.rideSide = -(H.rideSide || 1)) }; H.hitSet = {}; sfxSwing(true); man.act(H.rideSide > 0 ? 'sword-regular-a' : 'sword-regular-b', { map: [[0, .10], [.16, .19], [.3, .34], [.55, .46]], upper: true, fade: .08 }); }
        if (H.rideCut) { H.rideCut.t += dt; if (H.rideCut.t > .14 && H.rideCut.t < .34) sweep(io, 3.0, 2.2, 13 * 1.35 * (1 + Math.min(1, H.speedNow / 13)) * H.dmgMul(), 'cut3', 34); if (H.rideCut.t > .58) H.rideCut = null; }
        if (free && inp.hit('KeyR') && H.potions > 0 && H.hp < H.maxHp) { H.potions--; H.heal(H.maxHp * .45); K.audio.success(); }
        animate(dt, io); return;
      }
      if (H.state === 'aim') {
        want = 2.4; faceTo = null; H.yaw = K.dampAngle(H.yaw, io.camYaw + PI, 18, dt);
        tmp.set(wl > .1 ? wx / Math.max(1, wl) * want : 0, 0, wl > .1 ? wz / Math.max(1, wl) * want : 0); H.vel.x += (tmp.x - H.vel.x) * Math.min(1, 12 * dt); H.vel.z += (tmp.z - H.vel.z) * Math.min(1, 12 * dt);
        if (inp.hit('Space') && spendSt(.2)) { H.draw = 0; dodge(wl > .1 ? tmp2.set(wx / wl, 0, wz / wl) : tmp2.set(-Math.sin(H.yaw), 0, -Math.cos(H.yaw))); }
      }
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
          var n = sweep(io, md.reach * (1 + pk('reach')), md.arc, 13 * md.dmg * m.mul * H.dmgMul(), m.name === 'heavy' ? 'heavy' : m.name === 'cut3' ? 'cut3' : 'cut', md.poise * m.mul);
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
        if (H.whirlTick <= 0) { H.whirlTick = 0.22; H.hitSet = {}; var n2 = sweep(io, 3.1 * (1 + pk('storm')), PI * 2, 11 * H.arcMul() * (1 + H.stats.str * 0.04), 'whirl', 12, true); if (n2) K.audio.noise(0.1, { vol: 0.1, type: 'bandpass', freq: 2200 }); }
        if (Math.random() < 0.7) { var tp2 = H.bladeTip(); CL.fx.spawn(tp2.x, tp2.y, tp2.z, 0, 0.3, 0, H.sword >= 4 ? 0xffc050 : 0xc8e0ff, 0.25, 0.18, 0, 1); }
        if (H.st0 > 1.35) { H.state = 'move'; }
      }
      else if (H.state === 'cast') {
        if (H.st0 > 0.28 && !H.cast) { H.cast = true; (H.castFn || launchFireball)(io); }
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
        want = (H.blocking ? 2.3 : H.sprinting ? 8.4 : lockYaw != null ? 4.2 : 5.2) * (1 + pk('haste'));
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

      /* carried by a rising wind: a long arc, no walls, no harm */
      if (H.fly) { var F = H.fly; F.t = Math.min(1, F.t + dt / F.T); var e = F.t * F.t * (3 - 2 * F.t); H.pos.set(F.a[0] + (F.to[0] - F.a[0]) * e, F.a[1] + (F.to[1] - F.a[1]) * Math.min(1, e * 1.25) + Math.sin(F.t * PI) * 9, F.a[2] + (F.to[2] - F.a[2]) * e); H.vel.set(0, 0, 0); H.grounded = false; H.iframe = .3; H.yaw = Math.atan2(F.to[0] - F.a[0], F.to[2] - F.a[2]); for (var fi = 0; fi < 2; fi++) CL.fx.spawn(H.pos.x + Math.sin(H.t * 9 + fi * 3) * 1.1, H.pos.y + .3, H.pos.z + Math.cos(H.t * 9 + fi * 3) * 1.1, 0, 2.4, 0, 0x90d8ff, 1.0, .35, 0, .4); if (F.t >= 1) { H.fly = null; H.vy = 0; } animate(dt, io); return; }
      // integrate: steep slopes push back, water slows, gravity, walls
      var nx = H.pos.x + H.vel.x * dt, nz = H.pos.z + H.vel.z * dt;
      var gNow = CL.ground(H.pos.x, H.pos.z, H.pos.y), gNext = CL.ground(nx, nz, H.pos.y), rise = gNext - gNow, run = Math.hypot(nx - H.pos.x, nz - H.pos.z);
      if (H.grounded && run > 1e-4 && rise > .5 && rise / run > 1.1) { nx = H.pos.x; nz = H.pos.z; H.vel.x *= 0.2; H.vel.z *= 0.2; }
      if (!CL.inBounds(nx, nz)) { nx = H.pos.x; nz = H.pos.z; }
      H.pos.x = nx; H.pos.z = nz;
      CL.collide(H.pos, 0.42);
      if (io.pushFoes) io.pushFoes(H.pos, 0.42);
      var g = CL.ground(H.pos.x, H.pos.z, H.pos.y);
      H.wading = H.pos.y < CL.WATER + .6 && CL.height(H.pos.x, H.pos.z) < CL.WATER - 0.35;
      if (H.grounded) { if (g < H.pos.y - 0.6 && H.state !== 'dodge') { H.grounded = false; H.vy = 0; } else H.pos.y = K.damp(H.pos.y, g, 30, dt); }
      if (!H.grounded) { H.vy -= 22 * dt; H.pos.y += H.vy * dt; if (H.pos.y <= g) { var fall = -H.vy; H.pos.y = g; H.grounded = true; H.vy = 0; if (H.wading || CL.height(H.pos.x, H.pos.z) < -.6 && g < 1) { if (fall > 6) { CL.dust.burst(new V3(H.pos.x, .2, H.pos.z), 26, 6, 0xd8eef0, 1.1, .8, 4); K.audio.noise(.7, { vol: .16, type: 'lowpass', freq: 900, slide: 200 }); } } else if (fall > 17 && H.state !== 'dead') H.hurt((fall - 17) * 4, tmp.copy(H.pos).add(H.vel), 1, { unblockable: true }); else if (fall > 5) K.audio.step(); } }
      if (H.wading && Math.random() < Math.hypot(H.vel.x, H.vel.z) * dt * 3) CL.dust.spawn(H.pos.x, CL.WATER + 0.1, H.pos.z, (Math.random() - 0.5) * 2, 2.5, (Math.random() - 0.5) * 2, 0xd8eef0, 0.6, 0.25, 9, 1);
      animate(dt, io);
    };
    /* ------------------------------------------------ archery */
    var quiver = [], ray = new V3();
    for (i = 0; i < 28; i++) { var am = CL.arms.arrow(); am.visible = false; scene.add(am); quiver.push({ m: am, on: false, stuck: 0, pos: new V3(), vel: new V3(), life: 0, draw: 1 }); }
    H.setBow = function (on) { if (on === H.bowOut) return; H.bowOut = on; H.draw = 0; H.move = null; H.combo = -1; gearVis(); K.audio.noise(.18, { vol: .06, type: 'bandpass', freq: on ? 700 : 2400, q: 2 }); man.act('weapon-draw', { map: [[0, .3], [.35, .8]], upper: true, fade: .1 }); if (H.onNote) H.onNote(on ? 'Bow in hand · hold right mouse to aim, left mouse to loose' : 'Sword and shield'); };
    function gearVis() { if (!man) return; bow.obj.visible = H.bowOut; shield.obj.visible = !H.bowOut; blade.obj.visible = !H.bowOut; }
    H.gearVis = gearVis;
    function loose(io) {
      var a = quiver[0]; for (var i = 0; i < quiver.length; i++) { if (!quiver[i].on && !quiver[i].stuck) { a = quiver[i]; break; } if (quiver[i].stuck > a.stuck) a = quiver[i]; }
      H.arrows--; a.draw = H.draw; H.nockT = .42; bow.obj.updateWorldMatrix(true, false); a.pos.set(0, 0, .1).applyMatrix4(bow.obj.matrixWorld);
      // aim where the crosshair looks
      var cp = Math.cos(io.camPitch), dir = ray.set(-Math.sin(io.camYaw) * cp, -Math.sin(io.camPitch), -Math.cos(io.camYaw) * cp), c = CL.camPos, far = 90;
      (io.foes || []).concat(CL.shootables || []).forEach(function (f) { if (f.alive === false) return; var ox = f.pos.x - c.x, oy = f.pos.y + (f.h || 1) * .5 - c.y, oz = f.pos.z - c.z, t = ox * dir.x + oy * dir.y + oz * dir.z; if (t < 3 || t > far) return; var dx = ox - dir.x * t, dy = oy - dir.y * t, dz = oz - dir.z * t; if (Math.hypot(dx, dz) < (f.r || .5) * 1.1 && Math.abs(dy) < (f.h || 1) * .6) far = t; });
      for (var g = 4; g < far; g += 2) if (c.y + dir.y * g < CL.height(c.x + dir.x * g, c.z + dir.z * g)) { far = g; break; }
      var sp = 28 + 40 * H.draw, tx = c.x + dir.x * far - a.pos.x, ty = c.y + dir.y * far - a.pos.y, tz = c.z + dir.z * far - a.pos.z, tt = Math.hypot(tx, ty, tz) / sp;
      a.vel.set(tx, ty + 4.9 * tt * tt * .9, tz).normalize().multiplyScalar(sp); if (H.mount) a.vel.addScaledVector(H.vel, .5);
      a.on = true; a.stuck = 0; a.life = 5; a.m.visible = true; a.m.position.copy(a.pos); a.m.lookAt(ray.copy(a.pos).add(a.vel)); H.draw = 0;
      man.act('bow-release', { map: [[0, 0], [.4, .4]], upper: true, fade: .04 }); K.audio.noise(.22, { vol: .1, type: 'highpass', freq: 1800, slide: 700 }); K.audio.tone(210, .16, { type: 'triangle', vol: .08, slide: 120 }); if (io.shake) io.shake(.06);
    }
    function updateArrows(dt, io) {
      quiver.forEach(function (a) {
        if (a.stuck) { a.stuck += dt; if (Math.hypot(a.pos.x - H.pos.x, a.pos.z - H.pos.z) < 1.3 && Math.abs(a.pos.y - H.pos.y) < 2 && a.stuck > .6 && H.arrows < CL.maxArrows()) { H.arrows++; a.stuck = 0; a.m.visible = false; K.audio.tone(940, .07, { type: 'triangle', vol: .04 }); } else if (a.stuck > 60) { a.stuck = 0; a.m.visible = false; } return; }
        if (!a.on) return; var n = 3, h = dt / n;
        for (var q = 0; q < n && a.on; q++) {
          a.vel.y -= 9.8 * h; a.pos.addScaledVector(a.vel, h); a.life -= h;
          var L = io.foes, k, f, hit = null; for (k = 0; k < L.length; k++) { f = L[k]; if (!f.alive || f.state === 'gone') continue; if (f.arrowTest ? f.arrowTest(a.pos) : Math.hypot(f.pos.x - a.pos.x, f.pos.z - a.pos.z) < f.r + (CL.diff.heal ? .3 : .12) && a.pos.y > f.pos.y && a.pos.y < f.pos.y + f.h + .1) { hit = f; break; } }
          if (hit) { a.on = false; a.m.visible = false; var head = !hit.boss && a.pos.y > hit.pos.y + hit.h * .8, sneak = !hit.aggro; if (H.onHit) H.onHit(hit, 24 * (.35 + .65 * a.draw) * H.bowMul() * (head ? 1.8 : 1) * (sneak ? 1.6 : 1), 'arrow', a.pos.clone(), 16 * a.draw * (head ? 2 : 1), { head: head, sneak: sneak }); break; }
          var S = CL.shootables || []; for (k = 0; k < S.length; k++) { f = S[k]; if (f.alive === false) continue; if (Math.hypot(f.pos.x - a.pos.x, f.pos.z - a.pos.z) < f.r && a.pos.y > f.pos.y - .1 && a.pos.y < f.pos.y + f.h) { f.hit(a.pos.clone(), a.draw, a.vel); if (f.sticks) { a.on = false; a.stuck = .01; } else { a.on = false; a.m.visible = false; } break; } }
          if (!a.on) break;
          if (a.pos.y < CL.ground(a.pos.x, a.pos.z)) { a.on = false; if (CL.height(a.pos.x, a.pos.z) < CL.WATER - .2) { a.m.visible = false; if (CL.ripple) CL.ripple(a.pos.x, a.pos.z, .5); } else { a.stuck = .01; CL.dust.burst(a.pos, 5, 1.5, 0x8a7a60, .5, .15, 1); K.audio.noise(.07, { vol: .04, type: 'lowpass', freq: 900 }); } }
          else if (a.life <= 0) { a.on = false; a.m.visible = false; }
        }
        if (a.m.visible) { a.m.position.copy(a.pos); if (a.on) a.m.lookAt(ray.copy(a.pos).add(a.vel)); }
      });
    }
    function dodge(dir) {
      H.state = 'dodge'; H.st0 = 0; H.dodgeDir = dir.clone(); H.iframe = CL.diff.roll; H.move = null; H.combo = -1; H.pendingAtk = false; H.charge = 0; H.blocking = false;
      H.yaw = Math.atan2(dir.x, dir.z); K.audio.noise(0.3, { vol: 0.08, freq: 600, slide: 200 }); K.audio.noise(0.12, { vol: 0.05, type: 'highpass', freq: 2600, delay: 0.25 });
      for (var q = 0; q < 10; q++) CL.dust.spawn(H.pos.x, H.pos.y + 0.2, H.pos.z, (Math.random() - 0.5) * 3, Math.random() * 1.5, (Math.random() - 0.5) * 3, 0x9a8a6a, 0.9, 0.6, 0, 1.5);
    }

    /* ------------------------------------------------ animation: states pick motion-capture clips, the body blends */
    var akey = '', spinY = 0, stride = 0, lastYaw = 0, turn = 0, spd0 = 0;
    function animate(dt, io) {
      var st = H.state, cs = Math.cos(H.yaw), sn = Math.sin(H.yaw), f = H.vel.x * sn + H.vel.z * cs, s = H.vel.x * cs - H.vel.z * sn, sp = Math.hypot(f, s);
      man.root.position.copy(H.pos); man.root.rotation.y = H.yaw;
      var ride = st === 'ride' && H.mount, fight = (io.lock && io.lock.alive) || H.danger > 0, key = st; if (ride) { f = s = 0; key = H.aiming || H.nockT > .2 ? 'rideaim' : 'ride'; } H.speedNow = Math.hypot(H.vel.x, H.vel.z);
      if (st === 'attack' && H.move) key = 'attack' + H.move.id; else if (st === 'move') key = H.blocking ? 'block' : 'move';
      if (key !== akey) {
        var was = akey; akey = key;
        if (st === 'attack' && H.move) { var A = ANIM[H.move.name]; man.act(A.c, { map: A.m, hold: true, fade: A.f }); }
        else if (key === 'move') man.stop(/attack/.test(was) ? .26 : .2);
        else if (key === 'block') man.act('idle-shield', { upper: true, loop: true, fade: .1 });
        else if (st === 'charge') man.act('sword-attack', { map: [[0, .1], [.3, .40], [9, .43]], hold: true, fade: .14 });
        else if (st === 'whirl') man.act('two-handed-horizontal-swing', { map: [[0, .42], [.12, .60], [1.1, .66], [9, .7]], hold: true, fade: .1 });
        else if (st === 'dodge') man.act('roll', { map: [[0, .16], [.42, 1.12], [.62, 1.5]], hold: true, fade: .05 });
        else if (st === 'cast') man.act('spell-simple-shoot', { map: [[0, 0], [.25, .1], [.32, .22], [.7, .58]], hold: true, upper: true, fade: .12 });
        else if (st === 'cry') man.act('cheer-one-arms', { map: [[0, .1], [.3, .5], [.95, 1.15]], hold: true, upper: true, fade: .14 });
        else if (st === 'potion') man.act('consume', { map: [[0, 0], [1.05, 1.29]], hold: true, upper: true, fade: .15 });
        else if (st === 'hurt') man.act('hit-chest', { map: [[0, .04], [.42, .38]], hold: true, fade: .05 });
        else if (st === 'stagger') man.act('idle-shield-break', { map: [[0, 0], [.9, 1.0]], hold: true, fade: .06 });
        else if (st === 'down') man.act('hit-knockback', { map: [[0, .08], [.4, .62], [9, .62]], hold: true, fade: .06 });
        else if (st === 'dead') man.act(['death-a', 'death-b', 'death-c', 'death-d'][Math.floor(Math.random() * 4)], { hold: true, fade: .12, rate: 1.25 });
        else if (st === 'aim' || key === 'rideaim') man.act('bow-pull-hold', { upper: true, loop: true, fade: .16 });
        else if (key === 'ride') man.stop(.2);
      }
      if (st === 'down' && H.st0 > .55 && !H.gotUp) { H.gotUp = true; man.act('laytoidle', { map: [[0, .15], [.65, 1.4]], hold: true, fade: .12 }); } else if (st !== 'down') H.gotUp = false;
      // whirlwind spins the whole rig
      if (st === 'whirl') spinY += dt * 15; else spinY = K.dampAngle(spinY, 0, 16, dt);
      man.rig.rotation.y = spinY;
      // lean into turns and speed changes
      var dy = wrap(H.yaw - lastYaw) / Math.max(dt, 1e-3); lastYaw = H.yaw; turn += (Math.max(-6, Math.min(6, dy)) - turn) * Math.min(1, dt * 7); var ac = (sp - spd0) / Math.max(dt, 1e-3); spd0 = sp;
      man.lean = -turn * Math.min(1, sp / 7) * .035; man.leanF += (Math.max(-.12, Math.min(.16, ac * .006)) + (H.sprinting ? .06 : 0) - man.leanF) * Math.min(1, dt * 6);
      man.headYaw += ((io.lock && io.lock.alive ? 0 : Math.max(-.9, Math.min(.9, wrap(io.camYaw + PI - H.yaw)))) * (st === 'move' ? .7 : 0) - man.headYaw) * Math.min(1, dt * 5);
      var pp = man.phase; man.spinePitch += ((H.aiming ? io.camPitch * .85 : 0) - man.spinePitch) * Math.min(1, dt * 12); man.spineYaw += ((ride && H.aiming ? Math.max(-1.7, Math.min(1.7, wrap(io.camYaw + PI - H.yaw))) : 0) - man.spineYaw) * Math.min(1, dt * 10);
      man.loco(dt, f, s, ride ? IDLE_RIDE : fight || H.blocking ? IDLE_FIGHT : IDLE_CALM); if (bow.draw) { bow.draw(H.draw); bow.arrow.visible = H.bowOut && H.aiming && H.arrows > 0 && H.nockT <= 0; } man.update(dt, H.grounded && st !== 'dodge' && st !== 'dead' && st !== 'down' && st !== 'ride' ? CL.ground : null);
      if (H.grounded && sp > 1 && st !== 'dodge' && st !== 'ride' && Math.floor(pp * 2) !== Math.floor(man.phase * 2)) K.audio.step(sp < 3);
      if (ride) H.mount.seat(man, dt);
      if (cape) cape.update(dt);
      // trail + buff glow
      var live = (st === 'attack' && H.move && H.move.t > H.move.mv.active[0] - 0.06 && H.move.t < H.move.mv.active[1] + 0.06) || st === 'whirl' || (H.rideCut && H.rideCut.t > .06 && H.rideCut.t < .4);
      H.bladeTip(); trail.push(baseW, tipW, live);
      if (H.buff > 0 && Math.random() < 0.4) CL.fx.spawn(H.pos.x + (Math.random() - 0.5) * 0.8, H.pos.y + Math.random() * 1.8, H.pos.z + (Math.random() - 0.5) * 0.8, 0, 1.2, 0, 0xffb040, 0.6, 0.1, -0.5, 1);
      if (st === 'charge' && H.chargeFull && Math.random() < 0.5) CL.fx.spawn(tipW.x, tipW.y, tipW.z, (Math.random() - 0.5), Math.random(), (Math.random() - 0.5), 0xffe0a0, 0.3, 0.1, 0, 1);
    }
    H.setGear(0, 0);
    return H;
  };
})();
