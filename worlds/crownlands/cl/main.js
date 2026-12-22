/* =====================================================================================
   CROWNLANDS · main: wiring, camera + lock-on, HUD, progression, quests, smithy, villagers.
   Frame order: realm (sky, grass) -> knight -> foes -> villagers -> camera -> HUD.

   Progression: XP -> levels -> 2 points each into STR (damage) / VIT (health, armour) / ARC
   (Arcana, skill power). Crowns (the realm's coin, never OC) buy steel at Bryn's smithy.
   OASIS Credits are paid only on milestones, each with a unique key, so they can't be farmed.

   EXPAND
   - New quest:   QUESTS + a check in onKill() / the place it completes
   - New gear:    SWORDS / ARMOURS (+ a look in knight.js BLADES / ARMOUR)
   - New villager line: LINES
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, CL = window.CL, S = OASIS.settings, U = OASIS.util, PI = Math.PI;
  var V3 = THREE.Vector3, tmp = new V3(), tmp2 = new V3(), camTarget = new V3();
  var realm, knight, foes, crowd, save, bars = {}, ui = {}, cam = { yaw: 0, pitch: 0.26, dist: 5.4, zoom: 1, shoulder: 0 };
  var folk = [], npcs = {};
  var lock = null, hitstop = 0, deadT = 0, ctxRef = null, tutCollapse = false, music = null;

  var CONTROLS = '<b>W A S D</b><span>move</span><b>Mouse</b><span>camera</span><b>Shift</b><span>sprint</span><b>Space</b><span>dodge roll</span>' +
    '<b>Left mouse</b><span>sword combo · hold for a heavy blow</span><b>Right mouse</b><span>raise shield · just before a hit = parry</span>' +
    '<b>1 2 3</b><span>Whirlwind · Fireball · War Cry</span><b>Q</b><span>lock on to a foe</span><b>R</b><span>drink a potion</span>' +
    '<b>E</b><span>talk · use</span><b>C</b><span>character sheet</span><b>M</b><span>map</span><b>Mouse wheel</b><span>camera distance</span><b>Esc / P</b><span>pause</span>';

  var SWORDS = [
    { name: 'Rusted Blade', cost: 0 }, { name: 'Iron Longsword', cost: 90 }, { name: 'Steel Arming Sword', cost: 240 },
    { name: 'Knightsteel Blade', cost: 560 }, { name: 'Crownforged Blade', cost: 1150 }
  ];
  var ARMOURS = [
    { name: 'Padded Gambeson', cost: 0 }, { name: 'Mail Hauberk', cost: 110 }, { name: 'Brigandine', cost: 280 },
    { name: 'Plate Harness', cost: 620 }, { name: 'Crownguard Plate', cost: 1250 }
  ];
  var QUESTS = [
    { id: 'redfang', title: 'The Redfang Raiders', place: 'camp', text: 'Bandits from Redfang Camp have been raiding the east road. Break their camp and bring down their chief, Varga Redfang.', obj: 'Defeat Varga Redfang at Redfang Camp, east of Hearthmoor.', reward: { crowns: 150, xp: 320, oc: 25 } },
    { id: 'crypt', title: 'Lights in the Crypt', place: 'crypt', text: 'Purple lights burn in the old crypt to the north-west and the dead walk again. Lay six Hollows to rest, then face whatever wakes.', obj: '', reward: { crowns: 280, xp: 600, oc: 35 } },
    { id: 'warden', title: 'The Ashen Warden', place: 'castle', text: 'Greywatch fell when its last lord swore an oath to the ash. Something still kneels in the courtyard. End it, and the hill fort is yours.', obj: 'Defeat the Ashen Warden in the courtyard of Greywatch, on the north-east hill.', reward: { crowns: 650, xp: 1600, oc: 100 } },
    { id: 'greymane', title: 'The Thornwood Howl', place: 'thorn', text: 'Hunters who went west to Thornwood Lodge never came back, and every night the howling comes closer. An old alpha the trappers called Greymane leads the packs. Hunt it down in its den.', obj: 'Slay Old Greymane at Thornwood Lodge, far to the west. Dodge its pounce.', reward: { crowns: 420, xp: 1500, oc: 50 } },
    { id: 'salt', title: 'Saltcliff Watch', place: 'salt', text: 'The Redfang were never only one camp. Their captain, Hask, holds the old watchtower on the south-east cliffs and taxes every cart on the coast road. Take the tower back.', obj: 'Defeat Captain Hask at Saltcliff Watch, beyond Greywatch to the south-east.', reward: { crowns: 900, xp: 2600, oc: 80 } }
  ];
  var BOUNTIES = [
    { kind: 'bandit', label: 'Redfang bandits', need: 5, crowns: 55, xp: 160 },
    { kind: 'hollow', label: 'Hollows', need: 6, crowns: 65, xp: 190 },
    { kind: 'brute', label: 'Redfang Brutes', need: 2, crowns: 70, xp: 200 },
    { kind: 'bowman', label: 'Redfang Bowmen', need: 3, crowns: 50, xp: 150 },
    { kind: 'wolf', label: 'wolves', need: 6, crowns: 60, xp: 180 }
  ];
  var NAMES = ['Edda', 'Tomlin', 'Wren', 'Osric', 'Maud', 'Hob', 'Linnet', 'Ansel', 'Gilly', 'Corwin', 'Petra', 'Bram', 'Sela', 'Dunstan', 'Ivy', 'Rook', 'Agnes', 'Fenn', 'Tilda', 'Garrick'];
  var LINES = {
    0: ['The east road isn\'t safe. Redfang cutthroats took my cart and my mule.', 'You look like you\'ve never held a proper sword. Bryn can fix that, for a price.', 'The quest board by the well. Aldous pins the work there.'],
    1: ['They say the Redfang camp is scattered! Was that you?', 'My grandmother is buried at the crypt. I hope she is resting, not walking.', 'At night you can see purple light over the north-west hills.'],
    2: ['The dead are quiet again. The whole village slept last night.', 'Greywatch used to fly our banners. Now nobody goes up that hill.', 'Bryn\'s been working the forge all night since you came back.'],
    3: ['Bow to the Knight of Greywatch!', 'The ash has stopped falling on the north fields. Thank you.', 'Children play knights now, and every one of them wants to be you.']
  };
  function need(L) { return Math.round(120 * Math.pow(L, 1.45)); }

  /* AAA pass: GPU ambient life (pollen drifting by day, fireflies after dark), built with the world so the loader
     compiles it; faded by CL's own day/night. No per-particle CPU work. */
  var aaa = {};
  function aaaBuild(c) {
    build(c);
    if (K.Ambient) { aaa.pollen = K.Ambient({ type: 'pollen', count: 600, scene: c.scene }); aaa.flies = K.Ambient({ type: 'fireflies', count: 180, box: [50, 5, 50], scene: c.scene }); }
  }
  function aaaUpdate(dt, t, c) {
    update(dt, t, c);
    if (aaa.pollen) { var n = CL.sky ? CL.sky.night : 0; aaa.pollen.uniforms.uFade.value = 1 - n; aaa.flies.uniforms.uFade.value = n; aaa.flies.visible = n > 0.05; aaa.pollen.visible = n < 0.95; }
  }
  var ctx = K.start({
    id: 'crownlands', name: 'CROWNLANDS', root: '../../',
    stage: { fov: S.get('fov') || 70, near: 0.1, far: 3200, clear: 0x9ab0c8, shadows: true, bloom: { strength: 0.32, radius: 0.5, threshold: 1.3 }, grade: { uExposure: 0.95, uSat: 1.14, uContrast: 1.1, uLift: [0.004, 0.003, 0.008], uVignette: 0.3, uCA: 0.001, uGrain: 0.018 } },
    controls: CONTROLS, build: aaaBuild, update: aaaUpdate, ready: ready,
    onEscape: function () { if (ui.sheetOpen) { sheet(false); return true; } if (ui.mapOpen) { map(false); return true; } return false; }
  });

  /* ---------------------------------------------------------------- build */
  function build(c) {
    ctxRef = c;
    var d = { v: 1, lvl: 1, xp: 0, pts: 0, str: 0, vit: 0, arc: 0, crowns: 25, sword: 0, armour: 0, potions: 3, belt: 3, q: 0, qs: 'none', cryptKills: 0, chiefDead: false, wardenDead: false, kills: { bandit: 0, hollow: 0, brute: 0, bowman: 0, wolf: 0 }, bounty: null, bountiesDone: 0, sky: null, playT: 0, greymaneDead: false, captainDead: false, ways: ['village'], finishers: 0 };
    save = K.save.get('cl', null) || d; Object.keys(d).forEach(function (k) { if (save[k] === undefined) save[k] = d[k]; });
    realm = CL.buildRealm(c);
    if (save.sky != null) CL.sky.t = save.sky;
    knight = CL.Knight(c.scene);
    knight.setStats({ str: save.str, vit: save.vit, arc: save.arc }, save.lvl); knight.setGear(save.sword, save.armour);
    knight.hp = knight.maxHp; knight.mana = knight.maxMana; knight.potions = save.potions; knight.maxPotions = save.belt;
    var sp = spawnPoint(); knight.pos.set(sp.x, CL.ground(sp.x, sp.z), sp.z); knight.yaw = sp.yaw; cam.yaw = sp.yaw + PI;
    knight.onHit = onHit; knight.onNote = function (t) { c.hud.toast(U.esc(t)); }; knight.onParry = onParry;
    knight.onSkill = function (id) { if (id === 'cry') c.hud.toast('<b>War Cry</b> · +35% damage for 12 s', 'good'); };
    foes = CL.Foes(c.scene, save); foes.onEvent = foeEvent;
    // shared OASIS rendering layer: ambient occlusion + FXAA + quality levels (our own sky, sun, fog and grading stay)
    if (K.Look) { try { K.Look(c.stage, { sky: false, sun: false, environment: false, autoExposure: false, godrays: false, aoRadius: 1.0, aoStrength: 0.7 }); } catch (e) { console.warn('Look unavailable', e); } }
    if (save.q === 1 && save.qs === 'active' && save.cryptKills >= 6) foes.spawnGravewarden();
    buildVillagers(c.scene);
    window.CLDBG = { knight: knight, foes: foes, cam: cam, ctx: c, save: save, crowd: crowd };

    bars.hp = c.hud.bar('hp', 'HEALTH', '#ff6a5a'); bars.st = c.hud.bar('st', 'STAMINA', '#ffcf6a'); bars.mp = c.hud.bar('mp', 'ARCANA', '#7aa8ff');
    c.hud.compass(true);
    var w = document.createElement('div'); w.id = 'cl-hud';
    w.innerHTML = '<div id="cl-boss"><div class="n"><b></b><em></em></div><div class="hp"><u></u><i></i></div></div>' +
      '<div id="cl-skills"></div><div id="cl-me"><div class="lv"><b></b><small>LEVEL</small></div><div class="col"><div class="xp"><i></i></div><div class="row"><span class="cr"></span><span class="pt"></span><span class="pot"></span></div></div></div>' +
      '<div id="cl-clock"></div><div id="cl-bars"></div><div id="cl-nums"></div><div id="cl-lock"></div><div id="cl-buff"></div>' +
      '<div id="cl-sheet"></div><div id="cl-map"><canvas width="640" height="640"></canvas><div class="lg"></div></div>';
    document.body.appendChild(w);
    ['boss', 'skills', 'me', 'clock', 'bars', 'nums', 'lock', 'buff', 'sheet', 'map'].forEach(function (k) { ui[k] = document.getElementById('cl-' + k); });
    ui.skills.innerHTML = CL.SKILLS.map(function (s, i) { return '<div class="sk s-' + s.id + '"><i class="cdw"></i><span class="ic"></span><kbd>' + (i + 1) + '</kbd><small>' + s.name + '</small><em></em></div>'; }).join('') + '<div class="sk s-pot"><i class="cdw"></i><span class="ic"></span><kbd>R</kbd><small>Potion</small><em></em></div>';
    ui.fbars = []; for (var i = 0; i < 8; i++) { var b = document.createElement('div'); b.className = 'fb'; b.innerHTML = '<small></small><div><i></i></div>'; ui.bars.appendChild(b); ui.fbars.push(b); }
    c.stage.renderer.domElement.addEventListener('wheel', function (e) { cam.zoom = U.clamp(cam.zoom + Math.sign(e.deltaY) * 0.1, 0.6, 1.7); }, { passive: true });
    ui.sheet.addEventListener('click', function (e) { var b = e.target.closest('[data-pt]'); if (b) spend(b.dataset.pt); var x = e.target.closest('[data-close]'); if (x) sheet(false); });
    ambience();
    window.addEventListener('keydown', function (e) {   // C / M work while the mouse is free too
      if (e.repeat || c.paused || c.hud.choicesOpen() || (e.target && e.target.tagName === 'INPUT')) return;
      if (e.code === 'KeyC' && !ui.mapOpen && (ui.sheetOpen || !c.uiMode)) sheet(!ui.sheetOpen);
      if (e.code === 'KeyM' && !ui.sheetOpen && (ui.mapOpen || !c.uiMode)) map(!ui.mapOpen);
    });
    setInterval(persist, 5000); window.addEventListener('beforeunload', persist);
  }
  function spawnPoint() { var b = CL.board, V = CL.PLACES.village; var a = Math.atan2(b.x - V.x, b.z - V.z); return { x: b.x + Math.sin(a) * 3, z: b.z + Math.cos(a) * 3, yaw: a + PI }; }
  function persist() {
    save.potions = knight.potions; save.belt = knight.maxPotions; save.sky = CL.sky.t;
    K.save.set('cl', save);
  }
  function ready(c) {
    c.hud.center('the kingdom of', 'CROWNLANDS', 3800);
    setTimeout(function () { objective(); }, 3900);
    var tips = ['Click to look around · <kbd>WASD</kbd> move · <kbd>Shift</kbd> sprint · <kbd>Space</kbd> dodge roll',
      '<kbd>LMB</kbd> sword combo · hold <kbd>LMB</kbd> heavy blow · hold <kbd>RMB</kbd> shield (tap it just before a hit to parry)',
      '<kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> skills · <kbd>Q</kbd> lock on · <kbd>E</kbd> talk / use · <kbd>C</kbd> character · <kbd>M</kbd> map'];
    tips.forEach(function (tp, i) { setTimeout(function () { c.hud.hint(tp); }, 1200 + i * 5600); });
    setTimeout(function () { c.hud.hint(null); }, 1200 + tips.length * 5600);
  }

  /* ---------------------------------------------------------------- villagers */
  function buildVillagers(scene) {
    crowd = K.Crowd(scene, 34, { shadows: true, drawDistance: 110 });
    var V = CL.PLACES.village, r = K.rng(77), tunics = ['#6a4a32', '#5a6a3a', '#7a3a2a', '#4a5a7a', '#8a7a5a', '#5a3a4a', '#6a6a5a', '#3a4a3a'], skins = ['#e0b896', '#c8986e', '#a87452', '#f0c8a8', '#8a5a3a'];
    function person(o) { var p = crowd.add(o); return p; }
    for (var i = 0; i < 22; i++) {
      var a = r() * PI * 2, d = 6 + r() * 30, x = V.x + Math.sin(a) * d, z = V.z + Math.cos(a) * d, dress = r() < 0.4;
      var p = person({ skin: skins[i % skins.length], top: tunics[i % tunics.length], bottom: dress ? tunics[(i + 3) % tunics.length] : '#3a3028', hair: ['#2a1a10', '#6a4a2a', '#c8a060', '#1a1410', '#8a8070'][i % 5], shoes: '#2a1a10', coat: dress ? tunics[(i + 3) % tunics.length] : null, hat: r() < 0.25, hatColor: '#6a5a3a', height: 0.9 + r() * 0.15 });
      p.pos.set(x, CL.ground(x, z), z); p.yaw = r() * 6.28;
      folk.push({ p: p, name: NAMES[i % NAMES.length], seed: i + 3, goal: null, wait: r() * 4, home: new V3(x, 0, z) });
    }
    function npc(key, name, x, z, yaw, look, line) { var p = person(look); p.pos.set(x, CL.ground(x, z), z); p.yaw = yaw; npcs[key] = { p: p, name: name, seed: 100 + Object.keys(npcs).length, line: line }; return npcs[key]; }
    var sm = CL.smithy; npc('smith', 'Bryn the Smith', sm.x + 2.2, sm.z + 1.6, -2.2, { skin: '#b88a6a', top: '#3a3028', bottom: '#2a2420', hair: '#1a1410', coat: '#4a3020', height: 1.08 });
    var b = CL.board; npc('reeve', 'Reeve Aldous', b.x - 1.6, b.z + 1.2, 2.5, { skin: '#e0b896', top: '#2a3a6a', bottom: '#2a2a3a', hair: '#c8c0b0', coat: '#2a3a6a', hat: true, hatColor: '#3a2a2a', height: 0.98 });
    // two gate guards with spears, toward the castle road
    var g = Math.atan2(-10 - V.x, 20 - V.z);
    [-1, 1].forEach(function (s, k) { var gx = V.x + Math.sin(g) * (V.r - 3) + Math.cos(g) * s * 4.5, gz = V.z + Math.cos(g) * (V.r - 3) - Math.sin(g) * s * 4.5; npc('guard' + k, 'Hearthmoor Guard', gx, gz, g, { skin: '#c8986e', top: '#7a8088', bottom: '#2a3a6a', hair: '#2a1a10', hat: true, hatColor: '#8a9098', prop: true, propColor: '#8a7a6a', height: 1.04 }); });
  }
  function updateVillagers(dt) {
    var night = CL.sky.night, V = CL.PLACES.village;
    folk.forEach(function (f, i) {
      var p = f.p, indoors = night > 0.65 && i % 4 !== 0;
      p.visible = !indoors;
      if (indoors) return;
      if (f.talk > 0) { f.talk -= dt; p.speed = 0; p.pose = 'talk'; p.yaw = K.dampAngle(p.yaw, Math.atan2(knight.pos.x - p.pos.x, knight.pos.z - p.pos.z), 6, dt); return; }
      if (!f.goal) { f.wait -= dt; p.speed = K.damp(p.speed, 0, 6, dt); p.pose = f.wait > 2 && i % 3 === 0 ? 'talk' : 'idle'; if (f.wait <= 0) { var a = Math.random() * PI * 2, d = 5 + Math.random() * 34; f.goal = new V3(V.x + Math.sin(a) * d, 0, V.z + Math.cos(a) * d); } return; }
      var dx = f.goal.x - p.pos.x, dz = f.goal.z - p.pos.z, dd = Math.hypot(dx, dz);
      if (dd < 0.8 || f.stuck > 3) { f.goal = null; f.wait = 2 + Math.random() * 7; f.stuck = 0; return; }
      p.pose = 'walk'; p.speed = K.damp(p.speed, 1.3, 4, dt); p.yaw = K.dampAngle(p.yaw, Math.atan2(dx, dz), 5, dt);
      var ox = p.pos.x, oz = p.pos.z; p.pos.x += Math.sin(p.yaw) * p.speed * dt; p.pos.z += Math.cos(p.yaw) * p.speed * dt;
      if (CL.collide(p.pos, 0.35)) f.stuck = (f.stuck || 0) + dt;
      var kd = Math.hypot(p.pos.x - knight.pos.x, p.pos.z - knight.pos.z); if (kd < 0.8) { p.pos.x += (p.pos.x - knight.pos.x) / kd * (0.8 - kd); p.pos.z += (p.pos.z - knight.pos.z) / kd * (0.8 - kd); }
      p.pos.y = CL.ground(p.pos.x, p.pos.z);
    });
    Object.keys(npcs).forEach(function (k) { var n = npcs[k]; n.p.speed = 0; if (n.talk > 0) { n.talk -= dt; n.p.pose = 'talk'; } else n.p.pose = k === 'smith' && Math.sin(ctxRef.time * 2) > 0.3 ? 'attack' : 'idle'; if (k === 'smith' && n.p.pose === 'attack' && Math.random() < dt * 4) { CL.fx.spawn(CL.smithy.x + 1.4, CL.smithy.y + 1.1, CL.smithy.z + 0.6, (Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3, 0xffa040, 0.4, 0.06, 9, 1); } });
    crowd.update(dt, ctxRef.camera.position);
  }

  /* ---------------------------------------------------------------- combat feedback */
  // impact flashes: a short-lived light + an expanding glow at the point of contact (pooled, no allocations per hit)
  var impacts = null;
  function impact(p, color, size) {
    if (!impacts) { impacts = []; for (var i = 0; i < 4; i++) { var L = new THREE.PointLight(0xffc070, 0, 7, 2), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); sp.visible = false; ctxRef.scene.add(L); ctxRef.scene.add(sp); impacts.push({ L: L, sp: sp, t: 0, s: 1 }); } }
    var im = impacts.reduce(function (a, b) { return a.t < b.t ? a : b; });
    im.t = 1; im.s = size || 1; im.L.color.setHex(color); im.sp.material.color.setHex(color); im.L.position.copy(p); im.sp.position.copy(p); im.sp.visible = true;
  }
  function updateImpacts(dt) {
    if (!impacts) return;
    impacts.forEach(function (im) { if (im.t <= 0) return; im.t = Math.max(0, im.t - dt * 7); var k = im.t; im.L.intensity = k * k * 6 * im.s; im.sp.scale.setScalar((1.6 - k) * 1.6 * im.s); im.sp.material.opacity = k; if (im.t <= 0) im.sp.visible = false; });
  }
  function onHit(f, dmg, kind, point, poise) {
    // FINISHER: a heavy or combo-ender into a staggered foe (after a parry or a guard break) hits for triple damage in slow motion
    var fin = f.state === 'stagger' && kind !== 'whirl' && kind !== 'fire' && f.alive;
    if (fin) dmg *= f.boss ? 1.8 : f.elite ? 2.2 : 3;
    var r = f.hurt(dmg, kind, knight.pos, poise); if (!r) return;
    if (fin) {
      hitstop = Math.max(hitstop, 0.34); ctx.shake = Math.max(ctx.shake, 0.6); ctx.stage.grade.uniforms.uFlash.value = 0.22;
      number(tmp.copy(point).add(tmp2.set(0, 0.7, 0)), 'FINISHER', 'tag'); save.finishers = (save.finishers || 0) + 1;
      CL.fx.burst(point, 40, 10, 0xfff0c0, 0.5, 0.18, 6); K.audio.tone(196, 0.5, { type: 'sawtooth', vol: 0.08, slide: 98 }); K.audio.noise(0.5, { vol: 0.2, type: 'lowpass', freq: 900, slide: 120 });
      if (save.finishers === 1) setTimeout(function () { ctx.hud.hint('<b>Finisher!</b> Parry an attack or break a guard, then strike the staggered foe for triple damage'); setTimeout(function () { ctx.hud.hint(null); }, 6000); }, 600);
    }
    var heavy = kind === 'heavy' || kind === 'cut3' || r.crit || r.broke;
    hitstop = Math.max(hitstop, kind === 'whirl' ? 0.02 : kind === 'fire' ? 0.03 : heavy ? 0.1 : 0.055);
    ctx.shake = Math.max(ctx.shake, kind === 'whirl' ? 0.08 : heavy ? 0.4 : 0.16);
    var und = f.T.undead, armoured = f.type === 'warden' || f.type === 'gravewarden' || f.type === 'chief';
    CL.fx.burst(point, heavy ? 30 : 14, heavy ? 9 : 6, und ? 0xc8a0ff : 0xffc070, 0.45, heavy ? 0.16 : 0.11, 9);
    impact(point, kind === 'fire' ? 0xff7a30 : und ? 0xc8a0ff : armoured ? 0xfff0d0 : 0xffb070, heavy ? 1.5 : 0.9);
    if (!und && !armoured) CL.dust.burst(point, heavy ? 8 : 4, 2.5, 0x6a5040, 0.6, 0.12, 5);
    if (und) CL.dust.burst(point, 6, 2, 0xd8d0c0, 0.8, 0.14, 4);
    if (armoured) { K.audio.noise(0.22, { vol: 0.16, type: 'bandpass', freq: 2600, q: 3 }); K.audio.tone(heavy ? 520 : 760, 0.35, { type: 'triangle', vol: 0.06, slide: heavy ? 380 : 620 }); }
    else { K.audio.noise(heavy ? 0.26 : 0.14, { vol: heavy ? 0.22 : 0.14, freq: 900, slide: 200 }); K.audio.tone(heavy ? 95 : 150, 0.18, { type: 'square', vol: heavy ? 0.08 : 0.05, slide: 60 }); }
    ctx.hud.hitmarker(heavy);
    number(point, r.dmg, kind === 'fire' ? 'fire' : r.crit ? 'crit' : kind === 'whirl' ? 'small' : '');
    if (r.broke) number(tmp.copy(point).add(tmp2.set(0, 0.5, 0)), 'STAGGER', 'tag');
    if (r.crit && !r.broke) number(tmp.copy(point).add(tmp2.set(0, 0.5, 0)), 'BACKSTAB', 'tag');
    if (r.collapsed && !tutCollapse) { tutCollapse = true; ctx.hud.hint('The Hollow <b>collapsed</b> but will rise again. Strike the bones now, or finish Hollows with <b>Fireball</b> or a <b>heavy blow</b>'); setTimeout(function () { ctx.hud.hint(null); }, 6500); }
    if (r.phase2) { ctx.hud.center('the ash ignites', 'THE WARDEN BURNS', 3000); K.audio.noise(1.4, { vol: 0.25, type: 'lowpass', freq: 600, slide: 3000 }); }
    if (r.killed) onKill(f);
  }
  function onParry(f) {
    hitstop = 0.16; ctx.shake = Math.max(ctx.shake, 0.3);
    if (f) number(tmp.set(f.pos.x, f.pos.y + f.h, f.pos.z), 'PARRY', 'parry');
    ctx.stage.grade.uniforms.uFlash.value = 0.12;
    if (knight) impact(knight.bladeTip().clone(), 0xfff4d0, 2.2);
  }
  var nums = [];
  function number(p, v, cls) {
    var el = document.createElement('i'); el.className = cls || ''; el.textContent = v; ui.nums.appendChild(el);
    nums.push({ el: el, p: p.clone().add(tmp2.set((Math.random() - 0.5) * 0.6, 0.3, (Math.random() - 0.5) * 0.6)), t: 0 });
  }
  function foeEvent(n, f, res) {
    var h = ctx.hud;
    if (n === 'aggro' && f.type === 'chief') { h.center('chief of the redfang', 'VARGA REDFANG', 3000); }
    if (n === 'aggro' && f.type === 'gravewarden') { h.center('the crypt\'s keeper', 'THE GRAVEWARDEN', 3000); }
    if (n === 'aggro' && f.type === 'greymane') { h.center('alpha of the thornwood', 'OLD GREYMANE', 3000); startMusic(); }
    if (n === 'aggro' && f.type === 'captain') { h.center('captain of the redfang', 'CAPTAIN HASK', 3000); }
    if (n === 'howl') h.toast('Greymane howls. The pack answers', 'warn');
    if (n === 'wake') { h.center('sworn to the ash', 'THE ASHEN WARDEN', 3600); K.audio.noise(2.4, { vol: 0.2, type: 'lowpass', freq: 200, slide: 900 }); K.audio.tone(55, 2.2, { type: 'sawtooth', vol: 0.08, slide: 41 }); startMusic(); }
    if (n === 'reset' && f.boss) { h.toast('The Warden kneels again. Its wounds close.'); f.dormant = true; stopMusic(); }
    if (n === 'rise') h.toast('A Hollow pulls itself back together', 'warn');
    if (n === 'struck') {
      if (res === 'hit') { ctx.shake = Math.max(ctx.shake, f.boss ? 0.55 : 0.3); ctx.stage.grade.uniforms.uDamage.value = 0.75; }
      if (res === 'block') ctx.shake = Math.max(ctx.shake, 0.12);
      if (res === 'break') { h.toast('<b>Guard broken!</b> Your stamina ran out', 'warn'); ctx.shake = Math.max(ctx.shake, 0.4); }
    }
  }

  /* ---------------------------------------------------------------- progression */
  function gainXP(v, where) {
    save.xp += Math.round(v);
    if (where) number(where, '+' + Math.round(v) + ' XP', 'xp');
    while (save.xp >= need(save.lvl) && save.lvl < 40) {
      save.xp -= need(save.lvl); save.lvl++; save.pts += 2;
      knight.setStats({ str: save.str, vit: save.vit, arc: save.arc }, save.lvl); knight.hp = knight.maxHp; knight.mana = knight.maxMana;
      ctx.hud.center('+2 skill points · press C', 'LEVEL ' + save.lvl, 3200); K.audio.success();
      for (var i = 0; i < 50; i++) CL.fx.spawn(knight.pos.x, knight.pos.y + 0.2, knight.pos.z, Math.cos(i) * 2.5, 3 + Math.random() * 3, Math.sin(i) * 2.5, 0xffd070, 1.2, 0.14, 2, 1);
      CL.SKILLS.forEach(function (s) { if (s.lvl === save.lvl) setTimeout(function () { ctx.hud.toast('New skill: <b>' + s.name + '</b> on <kbd>' + (CL.SKILLS.indexOf(s) + 1) + '</kbd>. ' + s.desc, 'good'); }, 1500); });
      var mil = { 5: 15, 10: 25, 15: 40, 20: 60 }[save.lvl]; if (mil) K.oc.earn(mil, 'Reached level ' + save.lvl + ' in CROWNLANDS', 'lvl-' + save.lvl);
    }
    persist();
  }
  function addCrowns(v, where) { save.crowns += v; if (where) number(where, '+' + v + ' crowns', 'cr'); K.audio.tone(1320, 0.12, { type: 'triangle', vol: 0.05 }); K.audio.tone(1760, 0.16, { type: 'triangle', vol: 0.04, delay: 0.07 }); }
  function onKill(f) {
    var T = f.T, at = new V3(f.pos.x, f.pos.y + f.h + 0.2, f.pos.z);
    gainXP(T.xp * (1 + (save.lvl - 1) * 0.02), at);
    var cr = T.crowns[0] + Math.floor(Math.random() * (T.crowns[1] - T.crowns[0] + 1)); dropLoot(f, cr);
    if (f.T.undead) for (var i = 0; i < 30; i++) CL.fx.spawn(f.pos.x, f.pos.y + Math.random() * f.h, f.pos.z, (Math.random() - 0.5) * 2, 1 + Math.random() * 2, (Math.random() - 0.5) * 2, 0xa070ff, 1.2, 0.15, -0.5, 1);
    var kind = f.type === 'hollow' ? 'hollow' : f.type === 'brute' ? 'brute' : f.type === 'bowman' ? 'bowman' : f.type === 'cutthroat' ? 'bandit' : f.type === 'wolf' || f.type === 'direwolf' ? 'wolf' : null;
    if (kind) save.kills[kind] = (save.kills[kind] || 0) + 1;
    if (!save.firstBlood) { save.firstBlood = true; K.oc.earn(5, 'First victory in CROWNLANDS', 'first-blood'); }
    // bounty
    var b = save.bounty;
    if (b && (b.kind === kind || (b.kind === 'bandit' && (kind === 'brute' || kind === 'bowman')))) {
      b.have++; if (b.have >= b.need) { ctx.hud.toast('Bounty complete: <b>' + b.label + '</b> · +' + b.crowns + ' crowns', 'good'); addCrowns(b.crowns); gainXP(b.xp); save.bountiesDone++; K.oc.earn(4, 'CROWNLANDS bounty', 'bounty-' + save.bountiesDone); save.bounty = null; }
      else ctx.hud.toast('Bounty: ' + b.label + ' ' + b.have + ' / ' + b.need);
    }
    // quests
    if (f.type === 'chief') { save.chiefDead = true; foes.removeChief(); if (save.q === 0) { save.qs = 'done'; ctx.hud.center('the camp is broken', 'VARGA REDFANG FALLS', 3600); K.audio.success(); } }
    if (f.type === 'hollow' && save.q === 1 && save.qs === 'active') {
      save.cryptKills++;
      if (save.cryptKills === 6) { foes.spawnGravewarden(); ctx.hud.center('the crypt shakes', 'SOMETHING WAKES', 3200); K.audio.noise(2, { vol: 0.2, type: 'lowpass', freq: 160, slide: 700 }); }
      else if (save.cryptKills < 6) ctx.hud.toast('Hollows laid to rest: ' + save.cryptKills + ' / 6');
    }
    if (f.type === 'gravewarden' && save.q === 1) { save.qs = 'done'; ctx.hud.center('the crypt falls silent', 'THE GRAVEWARDEN IS DESTROYED', 3600); K.audio.success(); }
    if (f.type === 'greymane') { save.greymaneDead = true; stopMusic(); if (save.q === 3) save.qs = 'done'; ctx.hud.center('the thornwood falls quiet', 'GREYMANE IS SLAIN', 3800); K.audio.success(); }
    if (f.type === 'captain') { save.captainDead = true; if (save.q === 4) save.qs = 'done'; ctx.hud.center('the coast road is free', 'CAPTAIN HASK FALLS', 3800); K.audio.success(); }
    if (f.type === 'warden') { save.wardenDead = true; if (save.q === 2) save.qs = 'done'; stopMusic(); ctx.hud.center('greywatch is yours', 'THE ASHEN WARDEN FALLS', 4800); K.audio.success(); setTimeout(K.audio.success, 700); }
    objective(); persist();
  }
  function spend(k) {
    if (save.pts <= 0 || ['str', 'vit', 'arc'].indexOf(k) < 0) return;
    save.pts--; save[k]++; knight.setStats({ str: save.str, vit: save.vit, arc: save.arc }, save.lvl); K.audio.ui(); persist(); sheet(true);
  }

  /* ---------------------------------------------------------------- quests */
  function questObj() {
    if (save.q >= QUESTS.length) return ['THE CROWNLANDS', 'The realm is at peace. Take bounties from the board, hunt the wild packs and forge the finest steel.'];
    var Q = QUESTS[save.q];
    if (save.qs === 'none') return ['NEW WORK', 'Read the quest board in Hearthmoor\'s square (E).'];
    if (save.qs === 'done') return [Q.title.toUpperCase(), 'Done. Return to the quest board in Hearthmoor for your reward.'];
    if (Q.id === 'crypt') return [Q.title.toUpperCase(), save.cryptKills < 6 ? 'Lay Hollows to rest at the crypt, north-west (' + save.cryptKills + ' / 6).' : 'Destroy the Gravewarden in the crypt.'];
    return [Q.title.toUpperCase(), Q.obj];
  }
  function objective() { var o = questObj(); ctx.hud.objective(o[0], o[1]); }
  function openBoard() {
    var h = ctx.hud, opts = [], acts = [];
    ctx.setUI(true);
    var Q = QUESTS[save.q];
    if (Q && save.qs === 'none') { opts.push({ label: 'Take the work: ' + Q.title }); acts.push(function () { save.qs = 'active'; if (Q.id === 'crypt') save.cryptKills = 0; h.toast('Quest accepted: <b>' + Q.title + '</b>', 'good'); K.audio.ui(); objective(); persist(); }); }
    if (Q && save.qs === 'done') { opts.push({ label: 'Claim the reward for ' + Q.title + ' (' + Q.reward.crowns + ' crowns)' }); acts.push(function () { claim(Q); }); }
    if (save.q >= 1) {
      if (!save.bounty) { var b = BOUNTIES[(save.bountiesDone + save.lvl) % BOUNTIES.length]; opts.push({ label: 'Bounty: slay ' + b.need + ' ' + b.label + ' (' + b.crowns + ' crowns)' }); acts.push(function () { save.bounty = { kind: b.kind, label: b.label, need: b.need, have: 0, crowns: b.crowns, xp: b.xp }; h.toast('Bounty taken: <b>' + b.need + ' ' + b.label + '</b>'); persist(); }); }
      else { opts.push({ label: 'Current bounty: ' + save.bounty.label + ' ' + save.bounty.have + ' / ' + save.bounty.need + ' (give it up)' }); acts.push(function () { save.bounty = null; h.toast('Bounty abandoned'); }); }
    }
    opts.push({ label: 'Leave' }); acts.push(null);
    var text = Q ? (save.qs === 'active' ? 'Pinned: ' + Q.text : Q.text) : 'Hearthmoor owes you its peace. The board still lists bounties.';
    h.choices('QUEST BOARD · HEARTHMOOR', text, opts, function (i) { ctx.setUI(false); if (i >= 0 && acts[i]) acts[i](); });
    say(npcs.reeve, save.qs === 'done' ? 'You did it! The village is in your debt, sir knight.' : Q ? 'Work for a blade, if you have the stomach for it.' : 'The Knight of Greywatch! Look around, there\'s always work.');
  }
  function claim(Q) {
    save.qs = 'none'; save.q++;
    addCrowns(Q.reward.crowns); gainXP(Q.reward.xp);
    K.oc.earn(Q.reward.oc, 'CROWNLANDS quest: ' + Q.title, 'q-' + Q.id);
    ctx.hud.center('quest complete', Q.title.toUpperCase(), 3400); K.audio.success();
    if (save.q === 1) setTimeout(function () { ctx.hud.toast('Bounties are now posted on the board', 'good'); }, 2400);
    if (save.q >= QUESTS.length) setTimeout(function () { ctx.hud.center('the realm remembers', 'KNIGHT OF GREYWATCH', 4200); }, 3600);
    objective(); persist();
  }

  /* ---------------------------------------------------------------- smithy */
  function openSmith() {
    var h = ctx.hud, opts = [], acts = [];
    ctx.setUI(true);
    function buy(cost, fn) { return function () { if (save.crowns < cost) { h.toast('Not enough crowns. You need ' + cost + '.'); say(npcs.smith, 'Steel isn\'t free, friend. Come back with more crowns.'); return; } save.crowns -= cost; fn(); K.audio.success(); for (var i = 0; i < 30; i++) CL.fx.spawn(CL.smithy.x, CL.smithy.y + 1.2, CL.smithy.z, (Math.random() - 0.5) * 5, Math.random() * 5, (Math.random() - 0.5) * 5, 0xffa040, 0.7, 0.1, 9, 1); persist(); }; }
    var ns = SWORDS[save.sword + 1], na = ARMOURS[save.armour + 1];
    if (ns) { opts.push({ label: 'Forge the ' + ns.name + ' · ' + ns.cost + ' crowns' }); acts.push(buy(ns.cost, function () { save.sword++; knight.setGear(save.sword, save.armour); h.toast('<b>' + ns.name + '</b> forged · more damage', 'good'); say(npcs.smith, 'Balance it in your hand. Good, isn\'t it?'); })); }
    else { opts.push({ label: 'Your blade is the finest I can make' }); acts.push(null); }
    if (na) { opts.push({ label: 'Fit the ' + na.name + ' · ' + na.cost + ' crowns' }); acts.push(buy(na.cost, function () { save.armour++; knight.setGear(save.sword, save.armour); knight.hp = knight.maxHp; h.toast('<b>' + na.name + '</b> fitted · more health, less damage taken', 'good'); say(npcs.smith, 'Fits like it was poured on you.'); })); }
    else { opts.push({ label: 'Your armour is the finest I can make' }); acts.push(null); }
    opts.push({ label: 'Buy a potion · 20 crowns (' + knight.potions + ' / ' + knight.maxPotions + ')' }); acts.push(function () { if (knight.potions >= knight.maxPotions) { h.toast('Your potion belt is full'); return; } buy(20, function () { knight.potions++; h.toast('+1 potion'); })(); });
    if (knight.maxPotions < 7) { var bc = knight.maxPotions === 3 ? 160 : 380; opts.push({ label: 'Bigger potion belt (' + (knight.maxPotions + 2) + ' potions) · ' + bc + ' crowns' }); acts.push(buy(bc, function () { knight.maxPotions += 2; h.toast('Potion belt holds <b>' + knight.maxPotions + '</b>', 'good'); })); }
    opts.push({ label: 'Leave' }); acts.push(null);
    h.choices('BRYN\'S SMITHY', 'You have ' + save.crowns + ' crowns. Blade: ' + SWORDS[save.sword].name + ' · Armour: ' + ARMOURS[save.armour].name, opts, function (i) { ctx.setUI(false); if (i >= 0 && acts[i]) acts[i](); });
    say(npcs.smith, save.sword === 0 ? 'That rusted thing? Let me make you a real sword.' : 'The forge is hot. What will it be?');
  }
  function say(n, line) { if (!n) return; ctx.hud.say(n.name, line); K.audio.voice(n.seed, line); n.talk = 3; }
  function rest() {
    knight.hp = knight.maxHp; knight.mana = knight.maxMana; knight.st = 1; knight.potions = Math.max(knight.potions, Math.min(2, knight.maxPotions));
    ctx.hud.toast('You drink from the well and rest a while. Health and Arcana restored'); K.audio.tone(392, 0.6, { type: 'sine', vol: 0.06 }); K.audio.tone(523, 0.8, { type: 'sine', vol: 0.06, delay: 0.2 }); persist();
  }

  /* ---------------------------------------------------------------- frame */
  function update(dt, t, c) {
    var inp = c.input, camera = c.camera;
    var dtG = hitstop > 0 ? dt * 0.06 : dt; hitstop = Math.max(0, hitstop - dt); updateImpacts(dt);
    save.playT += dt;
    if (!c.uiMode) { var lk = inp.look(dt); cam.yaw -= lk.x; cam.pitch = U.clamp(cam.pitch + lk.y, -0.45, 1.2); }
    if (!c.uiMode && (inp.hit('KeyQ') || inp.padHit(11) || inp.mouse.hit[1])) toggleLock();
    if (lock && (!lock.alive || lock.state === 'collapse' || lock.pos.distanceTo(knight.pos) > 32)) lock = null;
    interact(inp, c);
    if (knight.state === 'dead') { deadT += dt; if (deadT > 2.4) faint(); } else deadT = 0;
    realm.update(dt, t, knight.pos, camera); updateLoot(dt); if (Math.random() < dt * 2) discoverWays();
    var io = { input: inp, camYaw: cam.yaw, camPitch: cam.pitch, foes: foes.list, lock: lock, shake: function (v) { c.shake = Math.max(c.shake, v); }, pushFoes: foes.push };
    knight.update(dtG, io);
    foes.update(dtG, knight, function (v) { c.shake = Math.max(c.shake, v * (1 - Math.min(1, knight.pos.distanceTo(foes.warden ? foes.warden.pos : knight.pos) / 40) * 0.6)); });
    updateVillagers(dt);
    updateCamera(dt, c);
    hud(dt, t, c);
  }
  function toggleLock() {
    if (lock) { lock = null; K.audio.tone(440, 0.06, { type: 'triangle', vol: 0.04 }); return; }
    var best = null, bs = 1e9, cf = new V3(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
    foes.near(knight.pos, 26).forEach(function (f) { var d = tmp.set(f.pos.x - knight.pos.x, 0, f.pos.z - knight.pos.z), dl = d.length(); d.normalize(); var s = dl * (2 - d.dot(cf)); if (s < bs) { bs = s; best = f; } });
    if (best) { lock = best; K.audio.tone(880, 0.08, { type: 'triangle', vol: 0.05 }); } else ctx.hud.toast('No foe close enough to lock on');
  }
  function interact(inp, c) {
    if (c.uiMode || knight.state === 'dead' || ui.sheetOpen || ui.mapOpen) { c.hud.prompt(null); return; }
    var p = knight.pos, prompt = null, act = null;
    if (knight.state === 'move' && !knight.blocking) {
      var near = function (v, r) { return Math.hypot(p.x - v.x, p.z - v.z) < r; };
      var tv = null, td = 2.6;
      folk.forEach(function (f) { if (!f.p.visible) return; var d = Math.hypot(f.p.pos.x - p.x, f.p.pos.z - p.z); if (d < td) { td = d; tv = f; } });
      if (near(CL.board, 3.2)) { prompt = '<kbd>E</kbd> Quest board' + (save.qs === 'done' ? ' · <b>claim reward</b>' : save.qs === 'none' && save.q < QUESTS.length ? ' · <b>new work</b>' : ''); act = openBoard; }
      else if (near(npcs.smith.p.pos, 3.4) || near(CL.smithy, 3.4)) { prompt = '<kbd>E</kbd> Talk to Bryn the Smith'; act = openSmith; }
      else if (near(CL.PLACES.village, 3.2)) { prompt = '<kbd>E</kbd> Rest at the well'; act = rest; }
      else if (nearWay()) { var wk = nearWay(); prompt = '<kbd>E</kbd> Waystone · ' + U.esc(CL.PLACES[wk].name) + ' · <b>travel</b>'; act = function () { openWays(wk); }; }
      else if (near(npcs.reeve.p.pos, 2.4)) { prompt = '<kbd>E</kbd> Talk to Reeve Aldous'; act = openBoard; }
      else if (tv) { prompt = '<kbd>E</kbd> Talk to ' + tv.name; act = function () { var L = LINES[Math.min(3, save.q)]; var line = L[(tv.seed + Math.floor(c.time / 9)) % L.length]; say(tv, line); tv.talk = 3.5; }; }
      else ['guard0', 'guard1'].forEach(function (k) { if (near(npcs[k].p.pos, 2.4)) { prompt = '<kbd>E</kbd> Talk to the guard'; act = function () { say(npcs[k], save.q === 0 ? 'Mind the east road, sir. Redfang knives everywhere.' : save.q < 3 ? 'Safe travels. Keep your shield up.' : 'My lord of Greywatch!'); }; } });
    }
    c.hud.prompt(prompt);
    if (act && inp.hit('KeyE')) act();
  }
  /* ---------------------------------------------------------------- waystones (fast travel) */
  function nearWay() { var p = knight.pos, hit = null; Object.keys(CL.WAYS).forEach(function (k) { var w = CL.WAYS[k]; if (Math.hypot(p.x - w.x, p.z - w.z) < 2.6) hit = k; }); return hit; }
  function discoverWays() {
    Object.keys(CL.WAYS).forEach(function (k) { if (save.ways.indexOf(k) >= 0) return; var w = CL.WAYS[k]; if (Math.hypot(knight.pos.x - w.x, knight.pos.z - w.z) < 14) { save.ways.push(k); ctx.hud.toast('Waystone found: <b>' + U.esc(CL.PLACES[k].name) + '</b>. Touch any waystone to travel here', 'good'); K.audio.tone(660, 0.5, { type: 'sine', vol: 0.06 }); K.audio.tone(990, 0.7, { type: 'sine', vol: 0.05, delay: 0.15 }); for (var i = 0; i < 30; i++) CL.fx.spawn(w.x, w.y + 2.4, w.z, (Math.random() - 0.5) * 3, Math.random() * 3, (Math.random() - 0.5) * 3, 0x7ac8ff, 1.2, 0.12, -0.5, 1); persist(); } });
  }
  function openWays(here) {
    if (save.ways.indexOf(here) < 0) save.ways.push(here);
    var opts = [], acts = [];
    ctx.setUI(true);
    save.ways.forEach(function (k) { if (k === here || !CL.WAYS[k]) return; opts.push({ label: 'Travel to ' + CL.PLACES[k].name }); acts.push(function () { travel(k); }); });
    opts.push({ label: 'Stay' }); acts.push(null);
    ctx.hud.choices('WAYSTONE · ' + CL.PLACES[here].name.toUpperCase(), opts.length > 1 ? 'The carved stone hums. Choose a waystone you have found.' : 'The stone hums, but you have found no other waystones yet. Explore the realm to find more.', opts, function (i) { ctx.setUI(false); if (i >= 0 && acts[i]) acts[i](); });
  }
  function travel(k) {
    if (foes.list.some(function (f) { return f.alive && f.aggro && f.pos.distanceTo(knight.pos) < 30; })) { ctx.hud.toast('You cannot travel with enemies nearby', 'warn'); return; }
    ctx.hud.fade(1); lock = null; K.audio.noise(1.2, { vol: 0.12, type: 'bandpass', freq: 1400, slide: 300 });
    setTimeout(function () { var w = CL.WAYS[k], a = Math.atan2(-w.x, -w.z); knight.pos.set(w.x + Math.sin(a) * 3, CL.ground(w.x + Math.sin(a) * 3, w.z + Math.cos(a) * 3), w.z + Math.cos(a) * 3); knight.vel.set(0, 0, 0); knight.yaw = a; cam.yaw = a + PI; ctx.hud.fade(0); ctx.hud.toast('You arrive at <b>' + U.esc(CL.PLACES[k].name) + '</b>'); persist(); }, 900);
  }

  /* ---------------------------------------------------------------- loot: coins and flasks spill from the fallen and fly to you */
  var loot = [], coinGeo = null, coinMat = null, flaskMat = null;
  function dropLoot(f, crowns) {
    if (!coinGeo) { coinGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.018, 12); coinMat = new THREE.MeshStandardMaterial({ color: 0xffc848, metalness: 1, roughness: 0.25, emissive: 0x6a4a10, emissiveIntensity: 0.5 }); flaskMat = new THREE.MeshStandardMaterial({ color: 0xe02a3a, roughness: 0.15, emissive: 0x801020, emissiveIntensity: 0.9, transparent: true, opacity: 0.92 }); }
    var n = Math.min(14, Math.max(1, Math.ceil(crowns / 3))), each = crowns / n, given = 0;
    for (var i = 0; i < n; i++) {
      var v = i === n - 1 ? crowns - given : Math.round(each); given += v;
      var m = new THREE.Mesh(coinGeo, coinMat); m.position.set(f.pos.x, f.pos.y + f.h * 0.6, f.pos.z); ctxRef.scene.add(m);
      var a = Math.random() * 6.28, sp = 1.5 + Math.random() * 2.5;
      loot.push({ m: m, kind: 'coin', v: v, vel: new V3(Math.cos(a) * sp, 4 + Math.random() * 3, Math.sin(a) * sp), t: 0, spin: 6 + Math.random() * 10 });
    }
    var pc = f.elite || f.boss ? 1 : f.T.beast ? 0.1 : 0.16;
    if (Math.random() < pc) { var fm = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), flaskMat); fm.position.set(f.pos.x, f.pos.y + 0.6, f.pos.z); ctxRef.scene.add(fm); var nk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.12, 8), coinMat); nk.position.y = 0.15; fm.add(nk); loot.push({ m: fm, kind: 'flask', vel: new V3((Math.random() - 0.5) * 2, 4, (Math.random() - 0.5) * 2), t: 0, spin: 2 }); }
  }
  function updateLoot(dt) {
    for (var i = loot.length - 1; i >= 0; i--) {
      var L = loot[i], p = L.m.position; L.t += dt; L.m.rotation.y += L.spin * dt; if (L.kind === 'coin') L.m.rotation.x = 1.2;
      var dx = knight.pos.x - p.x, dy = knight.pos.y + 1.0 - p.y, dz = knight.pos.z - p.z, d = Math.hypot(dx, dy, dz);
      var magnet = L.kind === 'coin' ? (L.t > 0.7 && d < 9) || L.t > 6 : d < 1.6;
      if (magnet && knight.state !== 'dead') { var k = Math.min(1, dt * (L.kind === 'coin' ? 9 : 6)); L.vel.lerp(new V3(dx, dy, dz).normalize().multiplyScalar(14 + L.t * 4), k); }
      else { L.vel.y -= 14 * dt; var g = CL.ground(p.x, p.z) + 0.06; if (p.y < g) { p.y = g; L.vel.y = Math.abs(L.vel.y) * 0.35; L.vel.x *= 0.6; L.vel.z *= 0.6; } }
      p.addScaledVector(L.vel, dt);
      if (L.kind === 'flask' && L.t > 2 && !magnet) p.y += Math.sin(L.t * 3) * 0.004;
      var got = d < 0.7 || (L.kind === 'coin' && L.t > 9);
      if (got) {
        if (L.kind === 'coin') { save.crowns += L.v; K.audio.tone(1500 + Math.random() * 600, 0.08, { type: 'triangle', vol: 0.035 }); coinTally += L.v; coinTallyT = 0.6; }
        else if (knight.potions < knight.maxPotions) { knight.potions++; ctx.hud.toast('+1 potion', 'good'); K.audio.tone(880, 0.2, { type: 'sine', vol: 0.06 }); }
        else { if (L.t < 60) continue; }
        ctxRef.scene.remove(L.m); loot.splice(i, 1);
      } else if (L.t > 90) { ctxRef.scene.remove(L.m); loot.splice(i, 1); }
    }
    if (coinTallyT > 0) { coinTallyT -= dt; if (coinTallyT <= 0 && coinTally) { number(tmp.set(knight.pos.x, knight.pos.y + 2.2, knight.pos.z), '+' + coinTally + ' crowns', 'cr'); coinTally = 0; persist(); } }
  }
  var coinTally = 0, coinTallyT = 0;

  function faint() {
    deadT = -99; ctx.hud.fade(1); lock = null;
    var lost = Math.floor(save.crowns * 0.1);
    setTimeout(function () {
      var sp = spawnPoint(); knight.revive(sp.x, sp.z); knight.yaw = sp.yaw; cam.yaw = sp.yaw + PI; knight.potions = Math.max(knight.potions, Math.min(2, knight.maxPotions));
      save.crowns -= lost; ctx.hud.fade(0); deadT = 0;
      foes.list.forEach(function (f) { if (f.alive && f.aggro) { f.aggro = false; f.state = 'return'; } });
      ctx.hud.toast('You wake by the well in Hearthmoor' + (lost ? '. You lost ' + lost + ' crowns' : ''), 'warn');
      persist();
    }, 1000);
  }

  /* ---------------------------------------------------------------- camera */
  var camPos = new V3();
  function updateCamera(dt, c) {
    var camera = c.camera;
    if (lock && lock.alive) {
      var mx = (lock.pos.x + knight.pos.x) / 2, mz = (lock.pos.z + knight.pos.z) / 2;
      var want = Math.atan2(-(lock.pos.x - knight.pos.x), -(lock.pos.z - knight.pos.z));
      cam.yaw = K.dampAngle(cam.yaw, want, 4, dt);
      var dd = Math.hypot(lock.pos.x - knight.pos.x, lock.pos.z - knight.pos.z), wp = U.clamp(0.22 + (lock.boss ? 0.1 : 0) - dd * 0.004, 0.05, 0.5); cam.pitch = K.damp(cam.pitch, wp, 2.5, dt);
    }
    var base = (lock ? (lock.boss ? 7.6 : 6.0) : 5.4) + (knight.state === 'whirl' ? 0.8 : 0);
    cam.dist = K.damp(cam.dist, base * cam.zoom, 5, dt);
    cam.shoulder = K.damp(cam.shoulder, lock ? 0.0 : 0.35, 6, dt);
    camTarget.set(knight.pos.x, knight.pos.y + 1.6, knight.pos.z);
    var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
    var back = tmp.set(Math.sin(cam.yaw) * cp, sp, Math.cos(cam.yaw) * cp), dist = cam.dist;
    for (var s = 0.6; s <= cam.dist; s += 0.4) { var px = camTarget.x + back.x * s + rx * cam.shoulder, pz = camTarget.z + back.z * s + rz * cam.shoulder, py = camTarget.y + back.y * s; if (py < CL.height(px, pz) + 0.45) { dist = Math.max(0.6, s - 0.4); break; } }
    camPos.set(camTarget.x + back.x * dist + rx * cam.shoulder, camTarget.y + back.y * dist, camTarget.z + back.z * dist + rz * cam.shoulder);
    camPos.y = Math.max(camPos.y, CL.height(camPos.x, camPos.z) + 0.4, CL.WATER + 0.3);
    camera.position.copy(camPos);
    camera.rotation.set(-cam.pitch, cam.yaw, 0, 'YXZ');
    var sk = c.shake * (S.get('cameraShake') === false ? 0 : 1);
    if (sk > 0) { camera.position.x += (Math.random() - 0.5) * sk * 0.4; camera.position.y += (Math.random() - 0.5) * sk * 0.4; camera.rotation.z += (Math.random() - 0.5) * sk * 0.025; }
    c.shake = Math.max(0, c.shake - dt * 2.4);
    var fov = (S.get('fov') || 70) + (knight.sprinting ? 5 : 0) + (lock && lock.boss ? 4 : 0);
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = K.damp(camera.fov, fov, 6, dt); camera.updateProjectionMatrix(); }
    var gu = c.stage.grade.uniforms;
    gu.uDamage.value = Math.max(0, gu.uDamage.value - dt * 1.6, knight.hp / knight.maxHp < 0.25 ? 0.25 + Math.sin(c.time * 6) * 0.1 : 0);
    gu.uFlash.value = Math.max(0, gu.uFlash.value - dt * 1.5);
    gu.uFocus.value = K.damp(gu.uFocus.value, knight.buff > 0 ? 0.3 : 0, 4, dt);
  }

  /* ---------------------------------------------------------------- HUD */
  var hudT = 0, V = new V3();
  function toScreen(p, c) { V.copy(p).project(c.camera); if (V.z > 1) return null; return [(V.x * 0.5 + 0.5) * c.stage.width, (-V.y * 0.5 + 0.5) * c.stage.height]; }
  function hud(dt, t, c) {
    var h = c.hud;
    bars.hp.set(knight.hp / knight.maxHp, Math.ceil(knight.hp) + ' / ' + knight.maxHp); bars.hp.tick(dt);
    bars.st.set(knight.st, ''); bars.st.tick(dt);
    bars.mp.set(knight.mana / knight.maxMana, Math.floor(knight.mana) + ''); bars.mp.tick(dt);
    // floating numbers
    for (var i = nums.length - 1; i >= 0; i--) {
      var n = nums[i]; n.t += dt; n.p.y += dt * 1.1;
      var sc = toScreen(n.p, c);
      if (!sc || n.t > 1.2) { if (n.t > 1.2) { n.el.remove(); nums.splice(i, 1); } else n.el.style.opacity = 0; continue; }
      n.el.style.transform = 'translate(' + sc[0].toFixed(1) + 'px,' + sc[1].toFixed(1) + 'px) scale(' + (n.t < 0.1 ? 1.4 - n.t * 4 : 1).toFixed(2) + ')';
      n.el.style.opacity = n.t > 0.8 ? (1.2 - n.t) / 0.4 : 1;
    }
    // foe health bars + lock marker
    var shown = 0, boss = null;
    foes.list.forEach(function (f) {
      if (!f.alive || f.dormant || f.state === 'gone') return;
      if ((f.elite) && f.aggro && f.pos.distanceTo(knight.pos) < 45) { if (!boss || f.boss) boss = f; return; }
      if (shown >= ui.fbars.length || !(f.aggro || f === lock || f.hp < f.maxHp) || f.pos.distanceTo(knight.pos) > 28) return;
      var sc2 = toScreen(tmp.set(f.pos.x, f.pos.y + f.h + 0.35, f.pos.z), c); if (!sc2) return;
      var b = ui.fbars[shown++]; b.style.display = 'block'; b.style.transform = 'translate(' + sc2[0].toFixed(0) + 'px,' + sc2[1].toFixed(0) + 'px)';
      b.querySelector('i').style.transform = 'scaleX(' + Math.max(0, f.hp / f.maxHp).toFixed(3) + ')'; b.classList.toggle('lk', f === lock); b.classList.toggle('und', !!f.T.undead);
      var nm = f === lock ? f.name : ''; var sm = b.querySelector('small'); if (sm.textContent !== nm) sm.textContent = nm;
    });
    for (var j = shown; j < ui.fbars.length; j++) if (ui.fbars[j].style.display !== 'none') ui.fbars[j].style.display = 'none';
    var ls = lock && lock.alive ? toScreen(tmp.set(lock.pos.x, lock.pos.y + lock.h * 0.55, lock.pos.z), c) : null;
    ui.lock.style.display = ls ? 'block' : 'none'; if (ls) ui.lock.style.transform = 'translate(' + ls[0].toFixed(0) + 'px,' + ls[1].toFixed(0) + 'px) rotate(' + (t * 40 % 360).toFixed(0) + 'deg)';
    // boss / elite bar
    ui.boss.classList.toggle('on', !!boss);
    if (boss) { ui.boss.querySelector('b').textContent = boss.name.toUpperCase(); var em = ui.boss.querySelector('em'), tag = boss.state === 'stagger' ? 'STAGGERED' : boss.phase2 ? 'ABLAZE' : ''; if (em.textContent !== tag) { em.textContent = tag; em.className = tag ? 'on' : ''; } ui.boss.querySelector('.hp i').style.transform = 'scaleX(' + Math.max(0, boss.hp / boss.maxHp).toFixed(4) + ')'; ui.boss.classList.toggle('boss', !!boss.boss); }
    // skills (every frame for smooth cooldown sweeps)
    var sks = ui.skills.children;
    CL.SKILLS.forEach(function (s, k) {
      var el = sks[k], locked = save.lvl < s.lvl, cdf = knight.cd[k] / s.cd, poor = knight.mana < s.cost;
      el.classList.toggle('locked', locked); el.classList.toggle('poor', !locked && poor && cdf <= 0); el.classList.toggle('ready', !locked && !poor && cdf <= 0);
      el.querySelector('.cdw').style.background = cdf > 0 ? 'conic-gradient(rgba(0,0,0,.62) ' + (cdf * 360).toFixed(0) + 'deg, transparent 0)' : 'none';
      var lab = locked ? 'LV ' + s.lvl : cdf > 0 ? Math.ceil(knight.cd[k]) + '' : '';
      var e = el.querySelector('em'); if (e.textContent !== lab) e.textContent = lab;
    });
    var pe = sks[3].querySelector('em'), pt = knight.potions + ''; if (pe.textContent !== pt) pe.textContent = pt; sks[3].classList.toggle('poor', knight.potions <= 0);
    ui.buff.classList.toggle('on', knight.buff > 0); if (knight.buff > 0) ui.buff.textContent = 'WAR CRY ' + Math.ceil(knight.buff);
    hudT += dt; if (hudT < 0.12) return; hudT = 0;
    // me panel
    ui.me.querySelector('.lv b').textContent = save.lvl;
    ui.me.querySelector('.xp i').style.transform = 'scaleX(' + Math.min(1, save.xp / need(save.lvl)).toFixed(3) + ')';
    ui.me.querySelector('.cr').innerHTML = '<i></i>' + save.crowns.toLocaleString('en-IN') + ' crowns';
    ui.me.querySelector('.pt').innerHTML = save.pts ? '<b>' + save.pts + ' points · C</b>' : '';
    ui.me.querySelector('.pot').textContent = SWORDS[save.sword].name;
    // clock
    var hr = CL.sky.hour, hh = Math.floor(hr), mm = Math.floor((hr - hh) * 60);
    ui.clock.textContent = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm + (CL.sky.night > 0.5 ? ' · NIGHT' : '') + (CL.weather && CL.weather.state !== 'clear' ? ' · ' + (CL.weather.wet > 0.5 ? 'RAIN' : 'CLOUDY') : '');
    // compass
    var marks = [];
    function mk(x, z, col, label) { marks.push({ yaw: Math.atan2(x - knight.pos.x, -(z - knight.pos.z)), color: col, label: label }); }
    var Q = QUESTS[save.q], P = CL.PLACES, vd = Math.hypot(knight.pos.x - P.village.x, knight.pos.z - P.village.z);
    if (Q && save.qs === 'active') { var tp = P[Q.place]; mk(tp.x, tp.z, '#ffcf6a', tp.name.toUpperCase() + ' ' + Math.round(Math.hypot(tp.x - knight.pos.x, tp.z - knight.pos.z)) + 'm'); }
    if ((save.qs !== 'active' || !Q) && vd > 50) mk(P.village.x, P.village.z, '#9ad0ff', 'HEARTHMOOR');
    if (save.qs === 'done' && vd > 50) mk(P.village.x, P.village.z, '#7dffb2', 'REWARD');
    if (lock && lock.alive) mk(lock.pos.x, lock.pos.z, '#ff6a5a', '');
    h.setCompass(-cam.yaw, marks);
    if (ui.mapOpen) drawMapDots();
  }

  /* ---------------------------------------------------------------- character sheet */
  function sheet(on) {
    ui.sheetOpen = on; ui.sheet.classList.toggle('on', on); ctx.setUI(on);
    if (!on) return;
    var s = save, k = knight, st = function (key, label, desc, v) { return '<div class="st"><div><b>' + label + '</b><small>' + desc + '</small></div><span>' + v + '</span><button data-pt="' + key + '"' + (s.pts ? '' : ' disabled') + '>+</button></div>'; };
    var Q = QUESTS[s.q], o = questObj();
    ui.sheet.innerHTML = '<div class="card"><button class="x" data-close>×</button>' +
      '<header><div class="lv">' + s.lvl + '</div><div><h2>KNIGHT OF ' + (s.wardenDead ? 'GREYWATCH' : 'HEARTHMOOR') + '</h2><div class="xp"><i style="transform:scaleX(' + Math.min(1, s.xp / need(s.lvl)).toFixed(3) + ')"></i></div><small>' + s.xp + ' / ' + need(s.lvl) + ' XP to level ' + (s.lvl + 1) + '</small></div></header>' +
      '<section><h3>ATTRIBUTES <em>' + (s.pts ? s.pts + ' points to spend' : 'level up for more points') + '</em></h3>' +
      st('str', 'STRENGTH', '+8% sword damage each', s.str) + st('vit', 'VITALITY', '+14 health, +1% armour each', s.vit) + st('arc', 'ARCANA', '+10 Arcana, +10% skill power each', s.arc) + '</section>' +
      '<section class="two"><div><h3>KNIGHT</h3><p>Health <b>' + k.maxHp + '</b></p><p>Arcana <b>' + k.maxMana + '</b></p><p>Damage <b>×' + k.dmgMul().toFixed(2) + '</b></p><p>Armour <b>' + Math.round(k.armourCut() * 100) + '%</b></p><p>Potions <b>' + k.potions + ' / ' + k.maxPotions + '</b></p><p>Crowns <b>' + s.crowns + '</b></p></div>' +
      '<div><h3>GEAR</h3><p>' + SWORDS[s.sword].name + '</p><p>' + ARMOURS[s.armour].name + '</p><h3>SKILLS</h3>' + CL.SKILLS.map(function (x, i) { return '<p class="' + (s.lvl >= x.lvl ? '' : 'off') + '"><kbd>' + (i + 1) + '</kbd> ' + x.name + (s.lvl >= x.lvl ? '' : ' · level ' + x.lvl) + '</p>'; }).join('') + '</div></section>' +
      '<section><h3>QUEST · ' + U.esc(o[0]) + '</h3><p>' + U.esc(o[1]) + '</p>' + (s.bounty ? '<p>Bounty: ' + s.bounty.label + ' ' + s.bounty.have + ' / ' + s.bounty.need + '</p>' : '') +
      '<p class="dim">Foes slain: ' + (s.kills.bandit + s.kills.brute + s.kills.bowman) + ' Redfang · ' + s.kills.hollow + ' Hollows · Bounties done: ' + s.bountiesDone + '</p></section>' +
      '<footer>Press <kbd>C</kbd> or <kbd>Esc</kbd> to close</footer></div>';
  }

  /* ---------------------------------------------------------------- map */
  var mapDrawn = false, mapBase = null;
  function map(on) {
    ui.mapOpen = on; ui.map.classList.toggle('on', on); ctx.setUI(on);
    if (on) { if (!mapDrawn) drawMap(); drawMapDots(); }
  }
  function drawMap() {
    mapDrawn = true;
    var cv = ui.map.querySelector('canvas'), g = cv.getContext('2d'), W = cv.width, img = g.createImageData(W, W), d = img.data;
    for (var y = 0; y < W; y++) for (var x = 0; x < W; x++) {
      var wx = (x / W - 0.5) * 1400, wz = (y / W - 0.5) * 1400, hh = CL.height(wx, wz), rd = CL.roadD(wx, wz), k = (y * W + x) * 4;
      var hx = CL.height(wx + 2, wz) - hh, shade = U.clamp(1 - hx * 0.25, 0.6, 1.3);
      var r = 86, gg = 120, b = 70;
      if (hh < CL.WATER) { r = 50; gg = 82; b = 98; } else if (hh > 50) { r = 140; gg = 136; b = 128; } else { r = 86 + hh * 0.6; gg = 116 + hh * 0.3; b = 66 + hh * 0.4; }
      if (rd < 3) { r = 168; gg = 144; b = 108; }
      d[k] = r * shade; d[k + 1] = gg * shade; d[k + 2] = b * shade; d[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // parchment wash + places
    g.fillStyle = 'rgba(240,220,180,0.16)'; g.fillRect(0, 0, W, W);
    g.font = '600 15px "Space Grotesk", sans-serif'; g.textAlign = 'center';
    Object.keys(CL.PLACES).forEach(function (k) { var p = CL.PLACES[k], x = (p.x / 1400 + 0.5) * W, y = (p.z / 1400 + 0.5) * W; g.fillStyle = 'rgba(20,14,8,0.65)'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.fillStyle = '#ffe8b0'; g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); g.lineWidth = 4; g.strokeStyle = 'rgba(20,14,8,0.7)'; g.strokeText(p.name, x, y - 12); g.fillText(p.name, x, y - 12); });
    mapBase = g.getImageData(0, 0, W, W);
  }
  function drawMapDots() {
    var cv = ui.map.querySelector('canvas'), g = cv.getContext('2d'), W = cv.width; if (!mapBase) return;
    g.putImageData(mapBase, 0, 0);
    var Q = QUESTS[save.q];
    if (Q && save.qs === 'active') { var tp = CL.PLACES[Q.place], qx = (tp.x / 1400 + 0.5) * W, qy = (tp.z / 1400 + 0.5) * W; g.strokeStyle = '#ffcf6a'; g.lineWidth = 3; g.beginPath(); g.arc(qx, qy, 16 + Math.sin(ctxRef.time * 4) * 3, 0, 7); g.stroke(); }
    var x = (knight.pos.x / 1400 + 0.5) * W, y = (knight.pos.z / 1400 + 0.5) * W;
    g.save(); g.translate(x, y); g.rotate(-knight.yaw + PI); g.fillStyle = '#fff'; g.strokeStyle = '#1a1208'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -11); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fill(); g.stroke(); g.restore();
    ui.map.querySelector('.lg').innerHTML = '<b>THE CROWNLANDS</b><span>' + U.esc(questObj()[1]) + '</span><small>Press <kbd>M</kbd> to close</small>';
  }

  /* ---------------------------------------------------------------- ambience + boss music */
  function ambience() {
    var wind = K.audio.loop({ type: 'bandpass', freq: 420, vol: 0.22, q: 0.5, lfo: 0.09 });
    var village = K.audio.loop({ type: 'bandpass', freq: 700, vol: 0.06, q: 1.2, lfo: 0.4 });
    var rainL = K.audio.loop({ type: 'highpass', freq: 1800, vol: 0.2, q: 0.3 });
    setInterval(function () {
      if (!knight) return;
      var night = CL.sky.night, vd = Math.hypot(knight.pos.x - CL.PLACES.village.x, knight.pos.z - CL.PLACES.village.z);
      wind.set(0.6 + night * 0.4 + Math.min(1, knight.pos.y / 40) * 0.6); village.set(Math.max(0, 1 - vd / 70) * (1 - night * 0.7) * (1 - (CL.weatherWet || 0) * 0.6)); rainL.set(CL.weatherWet || 0);
      if (night < 0.3 && Math.random() < 0.35) { var f = 2200 + Math.random() * 1600; K.audio.tone(f, 0.09, { type: 'sine', vol: 0.018, slide: f * 1.25, bus: 'amb' }); K.audio.tone(f * 1.1, 0.07, { type: 'sine', vol: 0.014, slide: f * 0.9, delay: 0.12, bus: 'amb' }); }
      if (night > 0.6 && Math.random() < 0.5) for (var i = 0; i < 3; i++) K.audio.tone(4200 + Math.random() * 200, 0.03, { type: 'square', vol: 0.006, delay: i * 0.06, bus: 'amb', verb: false });
    }, 900);
  }
  function startMusic() {
    if (music) return;
    var beat = 0; music = setInterval(function () {
      var b = beat++ % 8, w = foes.warden, ph = w && w.phase2;
      K.audio.tone(b % 4 === 0 ? 55 : 41, 0.5, { type: 'sawtooth', vol: b % 4 === 0 ? 0.06 : 0.035, slide: 38, bus: 'music' });
      if (b === 0 || b === 3 || b === 6) K.audio.noise(0.25, { vol: 0.1, freq: 160, slide: 50, bus: 'music' });
      if (ph && b % 2 === 1) K.audio.tone([220, 233, 262, 247][b >> 1], 0.3, { type: 'triangle', vol: 0.025, bus: 'music' });
    }, 340);
  }
  function stopMusic() { if (music) { clearInterval(music); music = null; } }
})();
