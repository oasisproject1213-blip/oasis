/* =====================================================================================
   SHATTERED EXPANSE · main: wiring, camera, survival (water, heat, storms), trade, factions, quests, journal,
   map + sunstone travel, combat glue, the Sandreed, the controls popup, HUD and OASIS Credits.

   Marks (the Expanse's coin) are earned in the world and never become OC.
   OASIS Credits are paid only on milestones, each with a unique key, so they can't be farmed.

   EXPAND
   - New trade good:  GOODS + a column in MARKETS
   - New quest:       QUESTS + its checks in questTick() / onKill()
   - New upgrade:     UPGRADES
   - New echo lore:   ECHOES (and a spot in build.js SE.ECHO_SPOTS)
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, SE = window.SE, S = OASIS.settings, U = OASIS.util, PI = Math.PI, P = SE.PLACES;
  var V3 = THREE.Vector3, tmp = new V3(), tmp2 = new V3();
  var land, towns, sky, look, hero, skiff, folk, caravans, glass, wyrm, sentinel, shimmer, doors, lamps, indoors = null, save, ctxRef, fx, rain = null;
  var bars = {}, ui = {}, cam = { yaw: 0, pitch: 0.22, dist: 5, zoom: 1, shake: 0 };
  var hitstop = 0, deadT = 0, near = null, ambushT = 120, regenBlock = 0, discoverT = 0;

  var CONTROLS = '<b>W A S D</b><span>walk · steer the Sandreed</span><b>Mouse</b><span>look around</span><b>Shift</b><span>run · sail boost</span><b>Space</b><span>jump · hop off a dune crest</span>' +
    '<b>Left mouse</b><span>sun-blade combo (3rd hit is heavy)</span><b>Right mouse / Ctrl</b><span>dodge roll</span><b>E</b><span>talk · trade · use · board / leave the Sandreed</span>' +
    '<b>Q</b><span>whistle for the Sandreed</span><b>R</b><span>drink from your canteen</span><b>M</b><span>map · sunstone travel</span><b>J</b><span>journal · quests · factions</span><b>Mouse wheel</b><span>camera distance</span><b>Esc / P</b><span>pause</span>';

  var GOODS = [
    { id: 'dates', name: 'Dates', base: 12, icon: '◖' }, { id: 'salt', name: 'Salt', base: 18, icon: '◇' }, { id: 'spice', name: 'Ember Spice', base: 40, icon: '✶' },
    { id: 'silk', name: 'Dune Silk', base: 55, icon: '≋' }, { id: 'glass', name: 'Basin Glass', base: 66, icon: '◆' }, { id: 'relics', name: 'Relic Shards', base: 110, icon: '◈' }
  ];
  var MARKETS = {
    ashwell: { name: 'Ashwell Market', fac: 'well', m: { dates: 0.55, salt: 1.35, spice: 1.2, silk: 1.3, glass: 1.35, relics: 0.95 } },
    meridan: { name: 'The Grand Bazaar', fac: 'saffir', m: { dates: 1.45, salt: 0.65, spice: 1.15, silk: 0.7, glass: 1.55, relics: 1.6 } },
    kettle: { name: 'Kettle Rest Traders', fac: 'kettle', m: { dates: 1.15, salt: 1.5, spice: 0.6, silk: 1.5, glass: 1.1, relics: 1.25 } },
    kesh: { name: 'Tarn Kesh Black Market', fac: 'vey', m: { dates: 1.6, salt: 1.2, spice: 1.7, silk: 1.1, glass: 0.6, relics: 0.8 } }
  };
  var UPGRADES = {
    sail: { name: 'Sail', who: 'shipwright', lv: ['Patched Lateen', 'Silk Lateen', 'Twin-Reed Rig', 'Storm-Runner Sail'], cost: [0, 150, 400, 900], fx: 'Top speed +3.5 m/s' },
    hull: { name: 'Hull', who: 'shipwright', lv: ['Reed Hull', 'Braced Hull', 'Cargo Outriggers', 'Caravan Hull'], cost: [0, 120, 350, 800], fx: 'Cargo +4' },
    blade: { name: 'Sun-blade', who: 'outfitter', lv: ['Worn Sun-blade', 'Tempered Sun-blade', 'Glass-edged Blade', 'Twin-Sun Blade'], cost: [0, 140, 380, 850], fx: 'Damage +35%' },
    coat: { name: 'Desert Coat', who: 'outfitter', lv: ['Traveller\'s Coat', 'Wellkeeper Wrap', 'Saffir Stormcoat'], cost: [0, 160, 480], fx: 'Thirst -20%, armour +10%' },
    canteen: { name: 'Canteen', who: 'outfitter', lv: ['Gourd (3 sips)', 'Leather Skin (4)', 'Brass Flask (5)', 'Wellkeeper Urn (6)'], cost: [0, 90, 260, 600], fx: '+1 sip' }
  };
  var QUESTS = [
    { id: 'water', title: 'Water for Ashwell', giver: 'imra', reward: { marks: 60, oc: 20, rep: ['well', 20] } },
    { id: 'gully', title: 'The Red Gully Toll', giver: 'talun', reward: { marks: 220, oc: 30, rep: ['saffir', 25] } },
    { id: 'echoes', title: 'Voices in the Stone', giver: 'ysolde', reward: { marks: 180, oc: 30, rep: ['well', 10] } },
    { id: 'kesh', title: 'The Iron Mesa', giver: 'talun', reward: { marks: 400, oc: 60, rep: ['saffir', 30] } },
    { id: 'vault', title: 'The Vault of Rain', giver: 'imra', reward: { marks: 600, oc: 100, rep: ['well', 40] } }
  ];
  var ECHOES = [
    'We were Ul-Varesh, the city of a thousand cisterns. Rain came every spring and we gave thanks by the Rain Hall.',
    'The Sunwrights learned to call water out of the deep stone. Their engines drank the aquifers in a single generation.',
    'When the wells failed, the Sunwrights said: we will keep the last rain safe, until we are wise enough to share it.',
    'They built the Vault beneath the Rain Hall and sealed it with a key of brass and six songs of stone.',
    'The houses of the plain went to war over the last cistern. The plateau cracked from the shaking of their engines.',
    'The Hollow was made to guard the Vault. It does not hate. It only waits for someone who carries every song.',
    'The key was given to the most honest of the houses. Honesty did not last. The key was stolen and carried east.',
    'Whoever opens the Vault must give the water away. If it is hoarded, the sky will close again.'
  ];
  var REPS = { well: 'Wellkeepers', saffir: 'House Saffir', vey: 'Vey Corsairs' };


  /* ---------------------------------------------------------------- build */
  function build(c) {
    ctxRef = c;
    var d = { v: 1, marks: 50, hp: 100, water: 100, sips: 3, cargo: { dates: 6, salt: 0, spice: 0, silk: 0, glass: 0, relics: 0 }, q: 0, qs: 'new', step: 0, echoes: [0, 0, 0, 0, 0, 0, 0, 0],
      ways: ['ashwell'], rep: { well: 0, saffir: 0, vey: -30 }, upg: { sail: 0, hull: 0, blade: 0, coat: 0, canteen: 0 }, kills: { vey: 0, glass: 0 }, contract: null, contractsDone: 0, poi: {},
      t: 0.3, pos: null, skiff: null, riding: false, profit: 0, trades: 0, keshFree: false, gullyFree: false, rainDone: false, hasValve: false, hasKey: false, relicTaken: {}, glassTaken: {}, day: 0, playT: 0, intro: false, ending: false };
    save = K.save.get('se', null) || d; Object.keys(d).forEach(function (k) { if (save[k] === undefined) save[k] = JSON.parse(JSON.stringify(d[k])); });
    SE.Scan.start(c.stage.renderer);
    land = SE.buildLand(c);
    look = K.Look ? K.Look(c.stage, { sky: { turbidity: 3.5, clouds: 0.12, zenith: 0x3a78c8, horizon: 0xe8d4b0, glow: 0xffa060 }, sun: { dir: [0.4, 0.7, 0.3], intensity: 3.2, color: 0xfff0d8, range: 70, ambient: 0.42 }, ao: true, godrays: true, autoExposure: 0.5, exposureKey: 0.2, aoRadius: 1.1, aoStrength: 0.75, godrayStrength: 0.25, fog: { color: 0xe0c8a0, density: 0.0012, height: 0, falloff: 0.012 } }) : null;
    c.land = land; towns = SE.buildTowns(c, look);
    SE.indexColliders(); (function () { var v = new V3(), blocked = function (x, z, r) { v.set(x, 0, z); return SE.collide(v, r); }; land.plantPalms(blocked); land.plantGreen(blocked); SE.indexColliders(); land.field.sweep(SE.builtOver); SE.placeProps(land.field, SE.propMat); land.field.build(); })(); doors = SE.Doors(c.scene, towns.mat); lamps = SE.LampLights(c.scene);
    sky = SE.Sky(c, look, land); sky.t = save.t;
    sky.onWeather = function (w) { if (w === 'haze') c.hud.toast('The horizon is turning brown. <b>A sandstorm may be coming.</b>'); if (w === 'storm') { c.hud.toast('<b>Sandstorm!</b> Get under a roof or behind rock.', 'bad'); } if (w === 'clear') c.hud.toast('The storm has passed.'); };
    shimmer = SE.Shimmer(c.stage);
    SE.cast = SE.Cast(c.scene, { max: 190, drawDistance: 170 }); hero = SE.Hero(c.scene); applyGear();
    skiff = SE.Skiff(c.scene); skiff.setUpgrades(save.upg.sail, save.upg.hull);
    folk = SE.Folk(c);
    buildPeople();
    caravans = SE.Caravans(c, folk);
    glass = SE.Glassbacks(c);
    wyrm = SE.Wyrm(c);
    wyrm.onRumble = function () { c.hud.toast('<b>The ground is shaking.</b> Something huge is moving under the dunes.', 'bad'); cam.shake = Math.max(cam.shake, 0.5); K.audio.tone(40, 3, { type: 'sawtooth', vol: 0.12, slide: 30 }); };
    wyrm.onHit = function () { cam.shake = 1; damageFlash(1); };
    wyrm.onThrow = function () { dismount(true); };
    var vc = SE.vault; sentinel = SE.Sentinel(c, { x: vc.x, y: SE.ground(vc.x, vc.z + 10.5), z: vc.z + 10.5 });
    sentinel.onShake = function (v) { cam.shake = Math.max(cam.shake, v); };
    sentinel.onDeath = function () { c.hud.center('the guardian rests', 'THE HOLLOW FALLS', 3600); K.audio.success(); setObjective(); };
    fx = K.Particles(c.scene, 900, {});
    skiff.setDust(K.Particles(c.scene, 700, { normal: true }));
    skiff.onLand = function (v) { cam.shake = Math.max(cam.shake, Math.min(0.6, v / 25)); };
    // corsair camps
    if (!save.gullyFree) folk.camp(P.gully, ['cutter', 'cutter', 'slinger', 'cutter', 'brute', 'slinger', 'cutter', 'lieutenant'], 'gully');
    if (!save.keshFree) { folk.camp({ x: P.kesh.x, z: P.kesh.z }, ['cutter', 'cutter', 'slinger', 'slinger', 'brute', 'cutter', 'brute', 'slinger', 'cutter', 'cutter'], 'kesh'); var wk = SE.keshKeep || P.kesh; folk.spawnVey('warlord', wk.x, wk.z, wk, 'kesh'); var g = SE.keshGate || P.kesh; folk.camp({ x: g.x, z: g.z }, ['cutter', 'slinger', 'cutter'], 'kesh'); }
    folk.onKill = onKill; SE.onBeastKill = onKill;
    folk.onPlayerHit = SE.onPlayerHit = function (dmg) { damageFlash(dmg / 30); regenBlock = 6; };
    folk.onAggro = function (e) { regenBlock = 6; if (e.boss && !e.barked) { e.barked = true; bark(e, e.kind === 'warlord' ? 'The Saffir dog comes to die on my mesa.' : 'Another hero for the sand to eat.'); } };
    folk.onBark = bark; SE.onBeastAggro = function (e) { regenBlock = 6; if (!save.poi.firstGlass) { save.poi.firstGlass = 1; c.hud.toast('A <b>Glassback</b> bursts from the sand!', 'bad'); } };
    relicCaches(c.scene);
    // spawn
    // a saved place may lie inside something that was built later: step to the nearest free ground
    function free(p) {
      var v = new V3(), k, n, a, x, z;
      for (k = 0; k < 40; k++) for (n = k ? 12 : 1, a = 0; a < n; a++) { x = p[0] + Math.cos(a / n * PI * 2) * k * 0.7; z = p[1] + Math.sin(a / n * PI * 2) * k * 0.7; v.set(x, SE.ground(x, z), z); if (!SE.collide(v, 0.45, v.y + 0.5)) return [x, z]; }
      return p;
    }
    if (save.pos) save.pos = free(save.pos); if (save.skiff) save.skiff = free(save.skiff);
    if (save.pos) { hero.pos.set(save.pos[0], 0, save.pos[1]); } else { var A = P.ashwell; hero.pos.set(A.x + 6, 0, A.z - 32); hero.yaw = PI * 0.8; }
    hero.pos.y = SE.ground(hero.pos.x, hero.pos.z); hero.hp = save.hp; hero.water = save.water;
    if (save.skiff) skiff.pos.set(save.skiff[0], 0, save.skiff[1]); else { skiff.pos.set(P.ashwell.x + 22, 0, P.ashwell.z - 46); skiff.yaw = 1.2; }
    skiff.pos.y = SE.ground(skiff.pos.x, skiff.pos.z);
    cam.yaw = hero.yaw + PI;
    land.warmLOD(hero.pos.x, hero.pos.z);
    if (save.rainDone) SE.rainDone = true;
    buildHud(c);
    window.SEDBG = { towns: towns, caravans: caravans, hero: hero, skiff: skiff, sky: sky, save: save, folk: folk, ctx: c, glass: glass, wyrm: wyrm, sentinel: sentinel, land: land, cam: cam, quest: questTick, finishQuest: finishQuest };
    SE.quicken(c.stage, land);
    setInterval(persist, 5000); window.addEventListener('beforeunload', persist);
    window.addEventListener('keydown', function (e) {
      if (e.repeat || c.paused || c.hud.choicesOpen() || ui.intro || (e.target && e.target.tagName === 'INPUT')) return;
      if (e.code === 'KeyM' && !ui.panel && !ui.journalOpen && (ui.mapOpen || !c.uiMode)) map(!ui.mapOpen);
      if (e.code === 'KeyJ' && !ui.panel && !ui.mapOpen && (ui.journalOpen || !c.uiMode)) journal(!ui.journalOpen);
    });
    c.stage.renderer.domElement.addEventListener('wheel', function (e) { cam.zoom = U.clamp(cam.zoom + Math.sign(e.deltaY) * 0.1, 0.55, 1.8); }, { passive: true });
    music();
  }
  function persist() {
    if (!save || !hero) return;
    save.hp = Math.max(30, hero.hp); save.water = hero.water; save.t = sky.t; save.pos = [hero.pos.x, hero.pos.z]; save.skiff = [skiff.pos.x, skiff.pos.z];
    K.save.set('se', save);
  }

  /* ---------------------------------------------------------------- people */
  var NPC = {};
  function buildPeople() {
    var A = P.ashwell, M = P.meridan, C = P.kettle, wh = towns.ashwell.wellhouse, pal = towns.meridan.palace;
    NPC.imra = folk.named.add('imra', 'Elder Imra', wh.x, wh.z, 0.35, 'wellkeeper', 1, { coat: '#3d6f74', top: '#e8dcc4', hatColor: '#f0e8d8', height: 0.94, prop: true, propColor: '#8a6a4a' }, 'Wellkeeper Elder');
    NPC.talun = folk.named.add('talun', 'Talun Saffir', pal.x, pal.z, -0.2, 'saffir', 2, { coat: '#8a5a34', top: '#f0e0c0', hatColor: '#c09a58', glow: '#ffcc66', height: 1.04 }, 'Merchant-Prince of House Saffir');
    var cs = { x: C.x - 3, z: C.z + 2 };
    NPC.ysolde = folk.named.add('ysolde', 'Scholar Ysolde', cs.x, cs.z, 2.6, 'traveller', 3, { mould: 'keeperF', face: 'f2', coat: '#46506a', top: '#c8c0a8', hatColor: '#5a6480', height: 0.98 }, 'Scholar of the old cities');
    var gw = towns.meridan.gateW; var sw = { x: M.x + (gw.x - M.x) * 0.78 + 6, z: M.z + (gw.z - M.z) * 0.78 + 8 };
    NPC.bako = folk.named.add('bako', 'Bako the Shipwright', sw.x, sw.z, 1, 'saffir', 5, { coat: '#6a4a2a', top: '#c8a070', hatColor: '#8a6a3a', height: 1.08, prop: true, propColor: '#7a5a3e' }, 'Shipwright');
    NPC.orrin = folk.named.add('orrin', 'Orrin the Outfitter', C.x + 6, C.z + 4, -2, 'traveller', 6, { coat: '#5a3a2a', top: '#a89a7a', hatColor: '#4a3a2a', height: 1.0 }, 'Outfitter');
    NPC.board = { name: 'Contract Board', x: C.x + 1, z: C.z - 14 };
    // the contract board: a carved post with notices
    var items = [], f = SE.Frame(items, NPC.board.x, SE.ground(NPC.board.x, NPC.board.z), NPC.board.z, 0.1);
    f.add(SE.geo.block(2.4, 2.2, 0.2, { wob: 0.02, batter: 0 }), 0, 0.4, 0, 0, 0, 0, 0x7a5a3e, SE.S.WOOD);
    for (var i = 0; i < 5; i++) f.add(new THREE.PlaneGeometry(0.42, 0.55), -0.8 + i * 0.4, 1.4 + (i % 2) * 0.25, 0.11, 0, 0, (i - 2) * 0.05, 0xe8dcc0, SE.S.CLOTH);
    [-1, 1].forEach(function (s) { f.add(SE.geo.cyl(0.08, 0.1, 2.8, 6), s * 1.1, 0, 0, 0, 0, 0, 0x6a4a2e, SE.S.WOOD); });
    var mesh = new THREE.Mesh(SE.surfMerge(items), towns.mat); mesh.castShadow = true; mesh.receiveShadow = true; ctxRef.scene.add(mesh);
    SE.addBox(NPC.board.x, NPC.board.z, 2.4, 0.4, 0.1, 3); SE.indexColliders();
    if (save.keshFree) { NPC.mara = folk.named.add('mara', 'Mara of the Free Vey', P.kesh.x - 8, P.kesh.z + 8, 0.5, 'vey', 7, { mould: 'lieutenant', face: 'f1', coat: '#8a3a2a', height: 1.0 }, 'Black-market dealer'); }
  }

  /* ---------------------------------------------------------------- relic caches + glass */
  var caches = [];
  function relicCaches(scene) {
    var spots = [], r = K.rng(77);
    [['varesh', 8, 120], ['colonnade', 3, 40], ['spire', 3, 30], ['obs', 2, 14], ['bones', 2, 40]].forEach(function (s) { var p = P[s[0]]; for (var i = 0; i < s[1]; i++) { var a = r() * 6.28, d = 8 + r() * s[2], v = new V3(p.x + Math.cos(a) * d, 0, p.z + Math.sin(a) * d); SE.collide(v, 1); spots.push(v); } });
    var items = [], glow = [];
    spots.forEach(function (v, i) {
      var y = SE.ground(v.x, v.z) - 0.35, f = SE.Frame(items, v.x, y, v.z, r() * 6);
      f.add(SE.geo.block(1.0, 0.6, 0.7, { wob: 0.02, batter: 0 }), 0, 0, 0, 0.12, 0, 0.08, 0x6a4a30, SE.S.WOOD);
      f.add(new THREE.CylinderGeometry(0.36, 0.36, 1.02, 14, 1, true, 0, PI), 0, 0.6, 0, 0, 0, PI / 2, 0x6a4a30, SE.S.WOOD);
      [-0.35, 0.35].forEach(function (bx) { f.add(new THREE.TorusGeometry(0.37, 0.03, 5, 16, PI), bx, 0.6, 0, 0, PI / 2, 0, 0xb08840, SE.S.BRASS); });
      caches.push({ x: v.x, z: v.z, y: y + 0.6, key: 'r' + i });
    });
    var mesh = new THREE.Mesh(SE.surfMerge(items), towns.mat); mesh.castShadow = true; scene.add(mesh);
    // glints above untaken caches
    caches.forEach(function (cch) { var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTex(), color: 0xffd080, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); s.scale.setScalar(1.2); s.position.set(cch.x, cch.y + 0.6, cch.z); scene.add(s); cch.spr = s; });
  }

  /* ---------------------------------------------------------------- HUD */
  function buildHud(c) {
    var h = c.hud;
    bars.hp = h.bar('hp', 'HEALTH', '#ff7a5a'); bars.st = h.bar('st', 'STAMINA', '#ffd27a'); bars.wa = h.bar('wa', 'WATER', '#5ad0e8');
    h.compass(true);
    var w = document.createElement('div'); w.id = 'se-hud';
    w.innerHTML = '<div id="se-boss"><div class="n"><b></b><em></em></div><div class="hp"><u></u><i></i></div></div>' +
      '<div id="se-me"><div class="mk"><i></i><b></b><small>MARKS</small></div><div class="row"><span class="sips"></span><span class="cargo"></span></div></div>' +
      '<div id="se-sun"><i class="s1"></i><i class="s2"></i><b></b><small></small></div><div id="se-heat"><i></i><span></span></div>' +
      '<div id="se-nums"></div><div id="se-skiff"><b></b><div class="spd"><i></i></div><small></small></div><div id="se-dmg"></div>' +
      '<div id="se-panel"></div><div id="se-map"><div class="mbox"><canvas width="720" height="720"></canvas><div class="lg"></div></div></div><div id="se-journal"></div><div id="se-intro"></div>';
    document.body.appendChild(w);
    ['boss', 'me', 'sun', 'heat', 'nums', 'skiff', 'dmg', 'panel', 'map', 'journal', 'intro'].forEach(function (k) { ui[k] = document.getElementById('se-' + k); });
    ui.panelEl = ui.panel; ui.panel = null;
    ui.panelEl.addEventListener('click', panelClick);
    ui.map.addEventListener('click', mapClick);
    ui.journal.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) journal(false); });
  }
  function hudTick(dt) {
    var h = ctxRef.hud;
    bars.hp.set(hero.hp / hero.maxHp, Math.ceil(hero.hp)); bars.st.set(hero.st / hero.maxSt); bars.wa.set(hero.water / hero.maxWater, Math.ceil(hero.water));
    bars.hp.tick(dt); bars.st.tick(dt); bars.wa.tick(dt);
    ui.me.querySelector('.mk b').textContent = Math.floor(save.marks).toLocaleString('en-IN');
    var sips = ''; for (var i = 0; i < maxSips(); i++) sips += '<i class="' + (i < save.sips ? 'on' : '') + '"></i>';
    ui.me.querySelector('.sips').innerHTML = '<kbd>R</kbd>' + sips;
    ui.me.querySelector('.cargo').textContent = 'CARGO ' + cargoCount() + '/' + skiff.cargoCap;
    // the twin suns clock
    var sunUp = sky.sunDir.y;
    ui.sun.querySelector('b').textContent = sky.clock(); ui.sun.querySelector('small').textContent = sky.weather === 'storm' ? 'SANDSTORM' : sky.weather === 'haze' ? 'DUST HAZE' : sky.night > 0.5 ? 'NIGHT' : sunUp > 0.7 ? 'TWIN NOON' : 'CLEAR';
    ui.sun.querySelector('.s1').style.opacity = Math.max(0.15, Math.min(1, sunUp * 3 + 0.4)); ui.sun.querySelector('.s2').style.opacity = Math.max(0.1, Math.min(1, sunUp * 3));
    var heat = heatLevel();
    ui.heat.querySelector('i').style.transform = 'scaleX(' + heat.toFixed(3) + ')'; ui.heat.className = heat > 0.7 ? 'hot' : heat > 0.35 ? 'warm' : '';
    ui.heat.querySelector('span').textContent = shade() ? 'SHADE' : heat > 0.7 ? 'SCORCHING' : heat > 0.35 ? 'HOT' : sky.night > 0.5 ? 'COLD NIGHT' : 'MILD';
    // the Sandreed gauge
    ui.skiff.classList.toggle('on', hero.riding);
    if (hero.riding) { ui.skiff.querySelector('b').textContent = Math.round(Math.abs(skiff.speed) * 3.6) + ' km/h'; ui.skiff.querySelector('.spd i').style.transform = 'scaleX(' + (skiff.boost).toFixed(2) + ')'; var tw = Math.sin(skiff.yaw) * SE.WIND.x + Math.cos(skiff.yaw) * SE.WIND.y; ui.skiff.querySelector('small').textContent = tw > 0.5 ? 'WIND AT YOUR BACK' : tw < -0.3 ? 'SAILING INTO THE WIND' : 'CROSSWIND'; }
    // boss / target bar
    var tgt = null, bd = 30;
    SE.enemies.forEach(function (e) { if (!e.alive || !(e.boss || e.aggro || e.st === 'chase' || e.st === 'wind')) return; var d = e.pos.distanceTo(hero.pos); if (e.boss && d < 45) { if (!tgt || !tgt.boss || d < bd) { tgt = e; bd = d; } } else if (!tgt || (!tgt.boss && d < bd)) { if (d < 14) { tgt = e; bd = d; } } });
    if (tgt && (tgt.awake !== false)) { ui.boss.classList.add('on'); ui.boss.classList.toggle('big', !!tgt.boss); ui.boss.querySelector('b').textContent = tgt.name; ui.boss.querySelector('em').textContent = tgt.exposed > 0 ? 'CORE EXPOSED' : ''; ui.boss.querySelector('.hp i').style.transform = 'scaleX(' + Math.max(0, tgt.hp / tgt.maxHp).toFixed(3) + ')'; }
    else ui.boss.classList.remove('on');
    // compass marks: objective + discovered places
    var marks = [], obj = objectiveTarget();
    if (obj) marks.push({ yaw: Math.atan2(obj.x - hero.pos.x, obj.z - hero.pos.z), color: '#ffd27a', label: Math.round(Math.hypot(obj.x - hero.pos.x, obj.z - hero.pos.z)) + 'm' });
    if (!hero.riding) { var sd = Math.hypot(skiff.pos.x - hero.pos.x, skiff.pos.z - hero.pos.z); if (sd > 15) marks.push({ yaw: Math.atan2(skiff.pos.x - hero.pos.x, skiff.pos.z - hero.pos.z), color: '#e8d8b8', label: 'SANDREED' }); }
    Object.keys(P).forEach(function (k) { if (save.poi[k]) { var p = P[k], d = Math.hypot(p.x - hero.pos.x, p.z - hero.pos.z); if (d < 700 && d > 40) marks.push({ yaw: Math.atan2(p.x - hero.pos.x, p.z - hero.pos.z), color: p.icon, label: '' }); } });
    h.setCompass(-cam.yaw, marks.map(function (m) { return { yaw: PI - m.yaw, color: m.color, label: m.label }; }));
  }
  function damageFlash(k) { ctxRef.stage.grade.uniforms.uDamage.value = Math.min(1, ctxRef.stage.grade.uniforms.uDamage.value + 0.35 * (k || 1)); cam.shake = Math.max(cam.shake, 0.25 * (k || 1)); }
  function num(pos, text, cls) {
    var v = pos.clone(); v.y += 2.2; v.project(ctxRef.camera); if (v.z > 1) return;
    var el = document.createElement('div'); el.className = 'n ' + (cls || ''); el.textContent = text;
    el.style.left = ((v.x * 0.5 + 0.5) * innerWidth + (Math.random() - 0.5) * 30) + 'px'; el.style.top = ((-v.y * 0.5 + 0.5) * innerHeight) + 'px';
    ui.nums.appendChild(el); setTimeout(function () { el.remove(); }, 900);
  }
  function bark(e, line) { ctxRef.hud.say(e.name, line, 3200); K.audio.voice(e.p ? e.p.idx + 50 : 9, line, { pitch: 90 }); }

  /* ---------------------------------------------------------------- survival */
  function maxSips() { return 3 + save.upg.canteen; }
  function cargoCount() { var n = 0; for (var k in save.cargo) n += save.cargo[k]; return n; }
  function inTown() { for (var k in P) { var p = P[k]; if (p.kind !== 'town' && p.kind !== 'city' && !(k === 'kesh' && save.keshFree)) continue; if (Math.hypot(hero.pos.x - p.x, hero.pos.z - p.z) < p.r + 6) return k; } return null; }
  var shadeCache = 0, shadeT = 0;
  function shade() {
    if (shadeT > 0) return shadeCache; shadeT = 0.5;
    // under a roof or awning, or with stone between you and the sun
    var L = sky.sunDir; if (L.y < 0.05) { shadeCache = false; return false; }
    if (indoors) { shadeCache = true; return true; }
    var p = hero.pos, blocked = false;
    for (var s = 1.5; s < 14 && !blocked; s += 1.5) { tmp.set(p.x + L.x / L.y * 0 + L.x * s, 0, p.z + L.z * s); var y = p.y + 1.2 + L.y * s; if (SE.ground(tmp.x, tmp.z) > y) blocked = true; else { tmp2.copy(tmp); if (SE.collide(tmp2, 0.1, y)) blocked = true; } }
    shadeCache = blocked || (inTown() && sky.storm < 0.5 && Math.random() < 0); return shadeCache;
  }
  function heatLevel() { return Math.max(0, sky.heat * (shade() ? 0.3 : 1)); }
  function survival(dt) {
    shadeT -= dt;
    var heat = heatLevel(), coat = 1 - save.upg.coat * 0.2;
    var drain = (0.05 + heat * 0.22 + (hero.speedNow > 5 ? 0.08 : 0) + sky.storm * 0.08) * coat * (hero.riding ? 0.75 : 1) * (inTown() ? 0.35 : 1);
    if (hero.wading) { hero.water = Math.min(hero.maxWater, hero.water + dt * 8); }
    hero.water = Math.max(0, hero.water - drain * dt);
    if (hero.water <= 0) { hero.hp -= dt * 1.6; ctxRef.stage.grade.uniforms.uDamage.value = Math.max(ctxRef.stage.grade.uniforms.uDamage.value, 0.15 + Math.sin(ctxRef.time * 3) * 0.05); if (!ui.thirstWarned) { ui.thirstWarned = true; ctxRef.hud.toast('<b>You are dying of thirst.</b> Drink (R) or find a well.', 'bad'); } }
    else ui.thirstWarned = false;
    if (hero.water < 25 && hero.water > 0 && !ui.lowWarned) { ui.lowWarned = true; ctxRef.hud.toast('Water is running low. Press <b>R</b> to drink, or refill at a well.'); } if (hero.water > 40) ui.lowWarned = false;
    // sandstorm: exposed travellers take a beating
    var sheltered = inTown() || shade() || SE.isRocky(hero.pos.x, hero.pos.z);
    if (sky.storm > 0.6 && !sheltered) { hero.hp -= dt * 0.7 * sky.storm; if (!ui.stormHint) { ui.stormHint = true; ctxRef.hud.hint('<b>Sandstorm</b> · find shelter: a town, a roof, or rock. The wind is stripping your health.'); setTimeout(function () { ctxRef.hud.hint(null); ui.stormHint = false; }, 7000); } }
    // healing: rest when not fighting and not parched
    regenBlock = Math.max(0, regenBlock - dt);
    if (regenBlock <= 0 && hero.water > 20 && hero.hp < hero.maxHp) hero.hp = Math.min(hero.maxHp, hero.hp + dt * (inTown() ? 6 : 1.2));
    if (hero.hp <= 0 && !hero.dead) { hero.dead = true; }
  }
  function drink() {
    if (hero.water >= hero.maxWater - 2) { ctxRef.hud.toast('You are not thirsty.'); return; }
    if (save.sips <= 0) { ctxRef.hud.toast('Your canteen is empty. Refill it at a <b>well</b>.', 'bad'); return; }
    if (!hero.drink()) return;
    save.sips--; setTimeout(function () { hero.water = Math.min(hero.maxWater, hero.water + 38); hero.hp = Math.min(hero.maxHp, hero.hp + 10); K.audio.splash(); }, 600);
  }

  /* ---------------------------------------------------------------- camera */
  var camPos = new V3(), camLook = new V3(), camFree = 1, talkTo = null, talkK = 0, tkP = new V3(), tkL = new V3();
  function updateCamera(dt, c) {
    var lk = c.input.look(dt);
    cam.yaw -= lk.x; cam.pitch = U.clamp(cam.pitch + lk.y, -0.55, 1.1);
    var riding = hero.riding, base = riding ? 8.5 + Math.min(4, Math.abs(skiff.speed) * 0.12) : 3.7 + Math.min(0.7, Math.max(0, hero.speedNow - 3) * 0.2) + (hero.alert > 0 ? 0.9 : 0);
    cam.dist += (base * cam.zoom - cam.dist) * Math.min(1, dt * 3);
    var focus = riding ? skiff.pos : hero.pos;
    var sh = riding ? 0 : 0.42 * Math.min(1, camFree * 1.4); camLook.set(focus.x + Math.cos(cam.yaw) * sh, focus.y + (riding ? 2.5 : 1.52), focus.z - Math.sin(cam.yaw) * sh);   // over the right shoulder on foot
    if (cam.fy == null || Math.abs(cam.fy - camLook.y) > 3) cam.fy = camLook.y; cam.fy += (camLook.y - cam.fy) * Math.min(1, dt * (riding ? 7 : 11)); camLook.y = cam.fy;
    // gentle auto-follow behind the Sandreed
    if (riding && Math.abs(skiff.speed) > 6 && Math.abs(lk.x) < 1e-4) cam.yaw = K.dampAngle(cam.yaw, skiff.yaw + PI, 1.2, dt);
    var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    camPos.set(camLook.x + Math.sin(cam.yaw) * cp * cam.dist, camLook.y + sp * cam.dist, camLook.z + Math.cos(cam.yaw) * cp * cam.dist);
    // stay above the sand and out of walls
    var gy = SE.ground(camPos.x, camPos.z) + 0.5; if (camPos.y < gy) camPos.y = gy;
    for (var s = 0.25; s <= 1.0; s += 0.25) { tmp.lerpVectors(camLook, camPos, s); var g2 = SE.ground(tmp.x, tmp.z) + 0.3; if (tmp.y < g2) { camPos.y += (g2 - tmp.y); } }
    if (indoors) { camPos.y = Math.min(camPos.y, indoors.y1 - 0.25); camLook.y = Math.min(camLook.y, indoors.y1 - 0.5); }
    var free = 1, n = Math.ceil(camLook.distanceTo(camPos) / 0.22); for (var q = 1; q <= n; q++) { tmp.lerpVectors(camLook, camPos, q / n); var ty = tmp.y; if (SE.collide(tmp, 0.22, ty)) { free = Math.max(0.12, (q - 1.4) / n); break; } }
    camFree = free < camFree ? free : camFree + (free - camFree) * Math.min(1, dt * 3.5); if (camFree < 0.999) camPos.lerpVectors(camLook, camPos, camFree);
    // in conversation the camera moves in beside the Wanderer's shoulder and frames the speaker
    if (talkTo && !c.uiMode) talkTo = null;
    talkK += ((talkTo ? 1 : 0) - talkK) * Math.min(1, dt * 5);
    if (talkTo) {
      var hx = hero.pos.x - talkTo.pos.x, hz = hero.pos.z - talkTo.pos.z, hd = Math.max(1.1, Math.hypot(hx, hz)), ta = Math.atan2(hx, hz) - 0.42, td = hd + 1.35, eye = talkTo.pos.y + 1.50 * (talkTo.h || 1);
      hero.yaw = K.dampAngle(hero.yaw, Math.atan2(-hx, -hz), 6, dt); hero.root.rotation.y = hero.yaw;
      tkL.set(talkTo.pos.x + hx * 0.16, eye - 0.10, talkTo.pos.z + hz * 0.16); tkP.set(talkTo.pos.x + Math.sin(ta) * td, eye + 0.16, talkTo.pos.z + Math.cos(ta) * td);
      for (var ts = 0; ts < 4; ts++) {                    // the first side from which nothing stands between the camera and the face
        var clear = SE.ground(tkP.x, tkP.z) + 0.3 < tkP.y; for (var tq = 0.25; tq <= 1 && clear; tq += 0.125) { tmp.lerpVectors(tkL, tkP, tq); clear = !SE.collide(tmp, 0.12, tmp.y); }
        if (clear) break; var tb = Math.atan2(hx, hz) + [0.42, -0.75, 0.75, 0.2][ts]; tkP.set(talkTo.pos.x + Math.sin(tb) * td, eye + 0.16, talkTo.pos.z + Math.cos(tb) * td);
      }
    }
    if (talkK > 0.002) { var tk = talkK * talkK * (3 - 2 * talkK); camPos.lerp(tkP, tk); camLook.lerp(tkL, tk); }
    c.camera.position.copy(camPos);
    if (cam.shake > 0 && S.get('cameraShake') !== false) { cam.shake = Math.max(0, cam.shake - dt * 1.5); c.camera.position.x += (Math.random() - 0.5) * cam.shake * 0.5; c.camera.position.y += (Math.random() - 0.5) * cam.shake * 0.5; }
    c.camera.lookAt(camLook);
    var fov = (S.get('fov') || 68) + (riding ? Math.min(14, Math.abs(skiff.speed) * 0.35) : 0) + (hero.speedNow > 6 ? 3 : 0) - talkK * 22;
    if (Math.abs(c.camera.fov - fov) > 0.05) { c.camera.fov += (fov - c.camera.fov) * Math.min(1, dt * 3); c.camera.updateProjectionMatrix(); }
    // horizon line for the heat shimmer
    tmp.set(c.camera.position.x - Math.sin(cam.yaw) * 1000, c.camera.position.y, c.camera.position.z - Math.cos(cam.yaw) * 1000).project(c.camera);
    shimmer.uniforms.uHorizon.value = tmp.y * 0.5 + 0.5; shimmer.uniforms.uAmt.value = sky.shimmer * (riding ? 1.3 : 1); shimmer.uniforms.uTime.value = c.time;
  }

  /* ---------------------------------------------------------------- update */
  function update(dt, t, c) {
    if (hitstop > 0) { hitstop -= dt; dt *= 0.08; }
    save.playT += dt;
    var inp = c.input, blocked = c.uiMode || ui.intro;
    var mv = blocked ? { x: 0, y: 0 } : inp.move();
    var ctl = { move: mv, sprint: !blocked && (inp.down('ShiftLeft') || inp.down('ShiftRight') || inp.padDown(10)), jump: !blocked && (inp.hit('Space') || inp.padHit(0)), camYaw: cam.yaw };
    sky.update(dt); SE.skyNight = sky.night;
    if (!hero.dead) {
      if (!blocked) {
        if ((inp.mouse.hit[0] || inp.padHit(2)) && !hero.riding) { autoFace(); if (hero.attack()) { } }
        if ((inp.mouse.hit[2] || inp.hit('ControlLeft') || inp.padHit(1)) && !hero.riding) { var dd = new V3(-Math.sin(cam.yaw) * mv.y + Math.cos(cam.yaw) * mv.x, 0, -Math.cos(cam.yaw) * mv.y - Math.sin(cam.yaw) * mv.x); if (dd.lengthSq() < 0.01) dd.set(Math.sin(hero.yaw), 0, Math.cos(hero.yaw)); hero.dodge(dd.normalize()); }
        if (inp.hit('KeyR') || inp.padHit(3)) drink();
        if (inp.hit('KeyE') || inp.padHit(4)) interact();
        if (inp.hit('KeyQ')) whistle();
      }
      if (hero.riding) {
        skiff.mounted = true; skiff.update(dt, ctl, sky.haze, sky.storm);
        skiff.seat(hero.pos); hero.yaw = skiff.yaw; hero.root.rotation.set(skiff.pitch * 0.5, skiff.yaw, skiff.roll * 0.6); hero.update(dt, { move: { x: 0, y: 0 }, camYaw: cam.yaw }, sky.storm);
        hero.root.rotation.x = skiff.pitch * 0.5; hero.root.rotation.z = skiff.roll * 0.6;
      } else {
        skiff.mounted = false; skiff.update(dt, { move: { x: 0, y: 0 } }, sky.haze, sky.storm);
        hero.update(dt, ctl, sky.storm);
        hero.root.rotation.x = 0; hero.root.rotation.z = 0;
        if (hero.attackT > 0 && !hero.hitDone && hero.attackT < hero.attackDur * 0.62) { hero.hitDone = true; meleeHit(); }
      }
      survival(dt);
    } else deathTick(dt);
    // the world
    land.updateLOD(hero.pos.x, hero.pos.z, 3); land.field.update(ctxRef.camera); towns.cull(ctxRef.camera.position); doors.update(dt, hero.pos); indoors = SE.roofOver(hero.pos.x, hero.pos.z, hero.pos.y); lamps.update(dt, hero.pos, sky.night, !!indoors); sky.indoors = !!indoors;
    folk.update(dt, hero, sky); caravans.update(dt, t, hero); glass.update(dt, t, hero); wyrm.update(dt, hero); sentinel.update(dt, hero, t);
    if (rain) rainTick(dt);
    fires(dt);
    fx.update(dt, c.stage.height * 0.9);
    caches.forEach(function (cc) { if (cc.spr) { cc.spr.visible = !save.relicTaken[cc.key]; cc.spr.material.opacity = 0.5 + Math.sin(t * 3 + cc.x) * 0.3; } });
    ambush(dt); discover(dt); questTick(dt);
    // night lights in glow meshes
    if (towns.sunGlow) towns.sunGlow.material.emissiveIntensity = 1;
    updateCamera(dt, c);
    nearTick();
    var gu = c.stage.grade.uniforms; gu.uDamage.value = Math.max(0, gu.uDamage.value - dt * 0.8);
    hudTick(dt);
    // a new day: markets shift, glass regrows
    var day = Math.floor(save.playT / sky.DAY); if (day !== save.day) { save.day = day; save.glassTaken = {}; }
  }
  function autoFace() {
    var best = null, bd = 4.5;
    SE.enemies.forEach(function (e) { if (!e.alive || (e.awake === false) || e.st === 'buried') return; var d = e.pos.distanceTo(hero.pos); if (d < bd + (e.r || 0)) { bd = d; best = e; } });
    if (best) hero.yaw = Math.atan2(best.pos.x - hero.pos.x, best.pos.z - hero.pos.z);
  }
  function meleeHit() {
    var heavy = hero.combo === 2, dmg = (heavy ? 22 : 14) * (1 + save.upg.blade * 0.35) * (0.9 + Math.random() * 0.2), any = false;
    var fx0 = Math.sin(hero.yaw), fz0 = Math.cos(hero.yaw);
    SE.enemies.forEach(function (e) {
      if (!e.alive || e.awake === false || e.st === 'buried' || e.st === 'dead') return;
      var dx = e.pos.x - hero.pos.x, dz = e.pos.z - hero.pos.z, d = Math.hypot(dx, dz), reach = 2.3 + (e.r || 0.5);
      if (d > reach + (heavy ? 0.5 : 0)) return;
      var dot = (dx * fx0 + dz * fz0) / Math.max(0.01, d); if (dot < (heavy ? -0.1 : 0.25) && d > 1) return;
      var mul = e.hit(dmg, hero.pos, heavy); any = true;
      var shown = Math.round(dmg * (typeof mul === 'number' ? mul : 1));
      num(e.pos, shown, heavy ? 'crit' : (typeof mul === 'number' && mul < 1 ? 'weak' : ''));
      tmp.copy(e.pos); tmp.y += 1.2; fx.burst(tmp, heavy ? 16 : 8, 6, 0xffc070, 0.35, 0.12, 4);
    });
    if (any) { hitstop = heavy ? 0.09 : 0.05; ctxRef.hud.hitmarker(heavy); K.audio.noise(0.12, { vol: 0.16, type: 'bandpass', freq: 900, q: 0.8 }); K.audio.tone(heavy ? 120 : 180, 0.15, { type: 'square', vol: 0.05, slide: 60 }); cam.shake = Math.max(cam.shake, heavy ? 0.35 : 0.15); regenBlock = 5; }
  }
  var fireT = 0;
  function fires(dt) { fireT += dt; if (fireT < 0.05) return; fireT = 0; (SE.fires || []).forEach(function (f) { if (f.distanceTo(hero.pos) > 120) return; fx.spawn(f.x + (Math.random() - 0.5) * 0.8, f.y, f.z + (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.4, 1.5 + Math.random(), (Math.random() - 0.5) * 0.4, Math.random() < 0.5 ? 0xff8a2a : 0xffc050, 0.7 + Math.random() * 0.5, 0.5 + Math.random() * 0.4, -1.5, 0.5); }); }

  /* ---------------------------------------------------------------- death */
  function deathTick(dt) {
    deadT += dt; hero.riding = false;
    if (deadT < dt * 2) { ctxRef.hud.center('the sand takes you', 'YOU FELL', 3000); K.audio.tone(110, 1.6, { type: 'sine', vol: 0.12, slide: 55 }); }
    ctxRef.hud.fade(Math.min(1, Math.max(0, deadT - 2) / 1.2));
    if (deadT > 3.6) {
      deadT = 0; hero.dead = false; hero.hp = hero.maxHp * 0.7; hero.water = Math.max(hero.water, 60);
      var lost = Math.floor(save.marks * 0.1); save.marks -= lost;
      var way = nearestWay(); var p = respawnAt(way); hero.pos.set(p.x, SE.ground(p.x, p.z), p.z);
      skiff.pos.set(p.x + 6, 0, p.z + 4); skiff.pos.y = SE.ground(skiff.pos.x, skiff.pos.z); skiff.speed = 0;
      SE.enemies.forEach(function (e) { if (e.alive && e.aggro) { e.aggro = false; e.st = 'return'; } });
      ctxRef.hud.fade(0); ctxRef.hud.toast('You wake at the ' + (P[way] ? P[way].name : 'sunstone') + ' sunstone. ' + (lost ? 'You lost ' + lost + ' marks.' : ''), 'bad');
    }
  }
  function nearestWay() { var best = save.ways[0], bd = 1e9; save.ways.forEach(function (k) { var s = sunstoneOf(k); if (!s) return; var d = Math.hypot(s.x - hero.pos.x, s.z - hero.pos.z); if (d < bd) { bd = d; best = k; } }); return best; }
  function sunstoneOf(key) { for (var i = 0; i < SE.spots.length; i++) if (SE.spots[i].type === 'sunstone' && SE.spots[i].key === key) return SE.spots[i]; return null; }
  function respawnAt(key) { var s = sunstoneOf(key) || P.ashwell; return { x: s.x + 3, z: s.z + 3 }; }

  /* ---------------------------------------------------------------- the Sandreed */
  function mount() { if (hero.attackT > 0) return; hero.riding = true; skiff.mounted = true; ctxRef.hud.toast('Aboard the <b>Sandreed</b>. <kbd>W</kbd> sail · <kbd>A</kbd>/<kbd>D</kbd> steer · <kbd>Shift</kbd> boost · <kbd>Space</kbd> hop · <kbd>E</kbd> step off'); K.audio.tone(330, 0.2, { type: 'triangle', vol: 0.06 }); }
  function dismount(thrown) {
    if (!hero.riding) return; hero.riding = false; skiff.mounted = false;
    var side = new V3(Math.cos(skiff.yaw), 0, -Math.sin(skiff.yaw)).multiplyScalar(thrown ? 4 : 1.8);
    hero.pos.add(side); SE.collide(hero.pos, 0.5); hero.pos.y = SE.ground(hero.pos.x, hero.pos.z) + (thrown ? 2 : 0.2); hero.vel.set(side.x * (thrown ? 2 : 0), thrown ? 4 : 0, side.z * (thrown ? 2 : 0)); hero.onGround = false;
    if (thrown) { skiff.speed *= 0.2; ctxRef.hud.toast('<b>Thrown from the Sandreed!</b>', 'bad'); }
  }
  function whistle() {
    if (hero.riding) return;
    var d = skiff.pos.distanceTo(hero.pos);
    K.audio.tone(1500, 0.18, { type: 'sine', vol: 0.05, slide: 2200 }); K.audio.tone(2200, 0.25, { type: 'sine', vol: 0.05, slide: 1600, delay: 0.2 });
    if (d < 12) { ctxRef.hud.toast('The Sandreed is right here.'); return; }
    if (d > 500) { ctxRef.hud.toast('The Sandreed is too far away to hear you. Find it on the map (M).', 'bad'); return; }
    var a = hero.yaw + PI * 0.6, x = hero.pos.x + Math.sin(a) * 7, z = hero.pos.z + Math.cos(a) * 7, v = new V3(x, 0, z); SE.collide(v, 2);
    skiff.pos.set(v.x, SE.ground(v.x, v.z), v.z); skiff.yaw = hero.yaw; skiff.speed = 0;
    for (var i = 0; i < 40; i++) fx.spawn(v.x + (Math.random() - 0.5) * 6, skiff.pos.y + 0.3, v.z + (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, 0xe0c8a0, 1.2, 0.6, 1, 1);
    ctxRef.hud.toast('The Sandreed glides in on the wind.');
  }

  /* ---------------------------------------------------------------- interaction */
  function nearTick() {
    if (hero.dead || ctxRef.uiMode || ui.intro) { ctxRef.hud.prompt(null); near = null; return; }
    var p = hero.pos, best = null, bd = 1e9;
    function cand(o, r, label, act) { var d = Math.hypot(o.x - p.x, o.z - p.z); if (d < r && d < bd) { bd = d; best = { label: label, act: act }; } }
    if (hero.riding) { if (Math.abs(skiff.speed) < 6) cand(skiff.pos, 99, 'Step off the Sandreed', dismount); }
    else {
      cand(skiff.pos, 4.2, 'Board the Sandreed', mount);
      Object.keys(NPC).forEach(function (k) { var n = NPC[k]; var pos = n.p ? n.p.pos : n; cand(pos, 3.2, (k === 'board' ? 'Read the ' : 'Talk to ') + n.name, function () { talk(k); }); });
      towns.ashwell.stalls.concat(towns.meridan.stalls, towns.kettle.stalls).forEach(function (s, i) { var mk = i < towns.ashwell.stalls.length ? 'ashwell' : i < towns.ashwell.stalls.length + towns.meridan.stalls.length ? 'meridan' : 'kettle'; cand(s, 2.6, 'Trade at the ' + MARKETS[mk].name, function () { market(mk); }); });
      if (save.keshFree && NPC.mara) cand(NPC.mara.p.pos, 3.2, 'Trade with Mara', function () { market('kesh'); });
      SE.spots.forEach(function (s) {
        if (s.type === 'well') cand(s, s.r + 1, 'Refill your canteen at the ' + s.name, refill);
        else if (s.type === 'sunstone') cand(s, s.r, save.ways.indexOf(s.key) >= 0 ? 'Travel from the sunstone' : 'Attune to the sunstone', function () { sunstone(s); });
        else if (s.type === 'echo') cand(s, s.r, save.echoes[s.idx] ? 'Listen to the Echo Stone again' : 'Touch the Echo Stone', function () { echo(s.idx); });
      });
      caches.forEach(function (cc) { if (!save.relicTaken[cc.key]) cand(cc, 2.4, 'Dig up the relic cache', function () { dig(cc); }); });
      (SE.glassSpots || []).forEach(function (g, i) { if (!save.glassTaken['g' + i]) cand(g, 2.6, 'Break off Basin Glass', function () { takeGlass(i); }); });
      var V = SE.vault; if (save.q === 4 && save.qs === 'active' && !sentinel.alive) cand(V, 4, 'Open the Vault of Rain', openVault);
      // drink straight from an oasis
      if (hero.wading) cand(p, 1, 'Drink from the oasis', function () { hero.water = hero.maxWater; K.audio.splash(); ctxRef.hud.toast('Cool, sweet water.'); });
    }
    near = best;
    ctxRef.hud.prompt(best ? '<kbd>E</kbd>' + best.label : null);
  }
  function interact() { if (near) { K.audio.ui(); near.act(); } }
  function refill() { save.sips = maxSips(); hero.water = hero.maxWater; K.audio.splash(); K.audio.tone(520, 0.3, { type: 'sine', vol: 0.05 }); ctxRef.hud.toast('Canteen full: <b>' + save.sips + ' sips</b>. Water topped up.', 'good'); }
  function dig(cc) {
    if (cargoCount() >= skiff.cargoCap) { ctxRef.hud.toast('Your cargo is full (' + skiff.cargoCap + '). Sell something first.', 'bad'); return; }
    save.relicTaken[cc.key] = 1; save.cargo.relics++; K.audio.noise(0.5, { vol: 0.08, freq: 500, slide: 200 }); K.audio.coin();
    ctxRef.hud.toast('Found <b>Relic Shards</b>. They fetch a fine price in Qasr Meridan.', 'good');
    for (var i = 0; i < 20; i++) fx.spawn(cc.x, cc.y, cc.z, (Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4, 0xffd080, 0.8, 0.15, 6, 1);
    if (!save.poi.firstRelic) { save.poi.firstRelic = 1; K.oc.earn(5, 'First relic found in SHATTERED EXPANSE', 'first-relic'); }
  }
  function takeGlass(i) {
    if (cargoCount() >= skiff.cargoCap) { ctxRef.hud.toast('Your cargo is full (' + skiff.cargoCap + ').', 'bad'); return; }
    save.glassTaken['g' + i] = 1; save.cargo.glass++; K.audio.noise(0.3, { vol: 0.1, type: 'highpass', freq: 4000 }); K.audio.tone(1800, 0.4, { type: 'sine', vol: 0.04 });
    ctxRef.hud.toast('You break off a spar of <b>Basin Glass</b>. It grows back with the next day.', 'good');
    if (!save.poi.firstGlassTake) { save.poi.firstGlassTake = 1; K.oc.earn(5, 'First Basin Glass in SHATTERED EXPANSE', 'first-glass'); }
  }
  function sunstone(s) {
    if (save.ways.indexOf(s.key) < 0) { save.ways.push(s.key); K.audio.success(); ctxRef.hud.toast('Sunstone attuned: <b>' + (P[s.key] ? P[s.key].name : s.key) + '</b>. You can travel here from any sunstone.', 'good'); K.oc.earn(3, 'Sunstone attuned in SHATTERED EXPANSE', 'way-' + s.key); return; }
    map(true);
  }
  function echo(i) {
    var first = !save.echoes[i]; save.echoes[i] = 1;
    ctxRef.setUI(true);
    ctxRef.hud.choices('ECHO STONE · ' + (i + 1) + ' OF 8', '"' + ECHOES[i] + '"', ['Let the voice fade'], function () { ctxRef.setUI(false); });
    K.audio.tone(220, 2.5, { type: 'sine', vol: 0.08 }); K.audio.tone(330, 2.5, { type: 'sine', vol: 0.05, delay: 0.3 }); K.audio.tone(440 * 1.06, 2.2, { type: 'triangle', vol: 0.03, delay: 0.6 });
    if (first) { var n = save.echoes.reduce(function (a, b) { return a + b; }, 0); K.oc.earn(3, 'Echo Stone ' + (i + 1) + ' in SHATTERED EXPANSE', 'echo-' + i); ctxRef.hud.toast('Echo Stones heard: <b>' + n + ' / 8</b>', 'good'); setObjective(); }
  }

  /* ---------------------------------------------------------------- dialogue + quests */
  function talk(k) {
    var n = NPC[k], h = ctxRef.hud; if (n.p) { n.talk = 4; if (k !== 'bako' && k !== 'orrin' && k !== 'mara') talkTo = n.p; }
    var Q = QUESTS[save.q], opts = [], acts = [], text = '';
    function opt(label, fn) { opts.push(label); acts.push(fn); }
    if (k === 'imra') {
      if (save.q === 0 && save.qs === 'new') { text = 'You came in with the dawn, traveller, and the well gave less again. Its brass valve has cracked, and only House Saffir in Qasr Meridan still casts them. Take my late husband\'s sand-sailer, the Sandreed. Sell our dates in the Grand Bazaar and buy a valve from Talun Saffir. Ashwell will remember it.'; opt('I\'ll bring the valve.', function () { startQuest(); }); }
      else if (save.q === 0 && save.qs === 'active' && save.hasValve) { text = 'The Saffir seal! Feel how heavy it is. Tonight the well will sing again. You have a Wellkeeper\'s heart, whatever you were before.'; opt('Hand over the valve.', function () { save.hasValve = false; finishQuest(); }); }
      else if (save.q === 0) { text = 'Qasr Meridan lies east, past Kettle Rest. Follow the caravan road. Sell the dates in your cargo at the Grand Bazaar, then find Talun at the palace.'; }
      else if (save.q === 4 && save.qs === 'new') { text = 'The scholar\'s stones, the warlord\'s key... you carry the Rain Key and the six songs. The Vault lies under the Rain Hall in Ul-Varesh, on the plateau to the north-west. Whatever guards it has waited a long time. Go gently. And if there is water inside, it belongs to everyone.'; opt('I\'ll open the Vault.', function () { startQuest(); }); }
      else if (save.q === 4 && save.qs === 'active') { text = 'Ul-Varesh. The broken dome on the north-west plateau. Six songs and the key.'; }
      else if (save.ending) { text = 'Listen. Do you hear the well? It hasn\'t sounded like that since I was a girl. Rest here as long as you like, Rainbringer.'; }
      else { text = 'Water is life, traveller. Fill your canteen before you leave Ashwell.'; }
    } else if (k === 'talun') {
      if (save.q === 0 && save.qs === 'active' && !save.hasValve) { text = 'A Wellkeeper valve? Cast brass, Saffir seal, 120 marks. Ashwell is poor, so the price is the price. House Saffir is not a charity.'; opt(save.marks >= 120 ? 'Buy the valve (120 marks)' : 'I don\'t have 120 marks yet', function () { if (save.marks >= 120) { save.marks -= 120; save.hasValve = true; K.audio.coin(); ctxRef.hud.toast('You bought the <b>Brass Valve</b>. Take it to Elder Imra in Ashwell.', 'good'); setObjective(); } else ctxRef.hud.toast('Sell cargo at the Grand Bazaar stalls to raise the marks.', 'bad'); }); }
      else if (save.q === 1 && save.qs === 'new') { text = 'You get things done, I hear. Then hear this: the Vey corsairs at Red Gully, south-east of here, take a toll on every caravan on the salt road. Their lieutenant is Ossa. Break the camp, and House Saffir pays 220 marks.'; opt('Consider it done.', function () { startQuest(); }); }
      else if (save.q === 1 && save.qs === 'active') { text = 'Red Gully is south-east, in the red hills. Ossa leads them.'; }
      else if (save.q === 3 && save.qs === 'new') { text = 'The scholar tells me the Vey warlord, Saric, carries an old brass key. A key that opens a vault of water. Water is worth more than every caravan I own. Tarn Kesh sits on the iron mesa in the far north-east. The ramp is on its south-west face. Bring me Saric\'s head... or at least the key.'; opt('I\'ll take Tarn Kesh.', function () { startQuest(); }); }
      else if (save.q === 3 && save.qs === 'active' && save.hasKey) { text = 'The Rain Key. You actually did it. Keep it, then. Imra will know what to do with it, and House Saffir will be first in line when the water comes.'; opt('Report the victory', function () { finishQuest(); }); }
      else if (save.q === 3 && save.qs === 'active') { text = 'Tarn Kesh: the mesa in the far north-east. The ramp is on the south-west side.'; }
      else { text = 'Buy low, sell high, and never sail into a storm. That\'s all the wisdom House Saffir needs.'; }
    } else if (k === 'ysolde') {
      var heard = save.echoes.reduce(function (a, b) { return a + b; }, 0);
      if (save.q === 2 && save.qs === 'new') { text = 'You\'ve heard them too, haven\'t you? The humming stones. They are memories of Ul-Varesh, the city that hoarded the rain. Find four of them and touch them. They are carved monoliths that glow violet, mostly in the ruins.'; opt('I\'ll find them.', function () { startQuest(); }); }
      else if (save.q === 2 && save.qs === 'active' && heard >= 4) { text = 'Four voices... "a key of brass and six songs of stone". The key was carried east. That can only mean the Vey. If the warlord at Tarn Kesh has it, Talun will want to know. Tell him.'; opt('Share what the stones said', function () { finishQuest(); }); }
      else if (save.q === 2) { text = 'Stones heard: ' + heard + ' of 4. Try Ul-Varesh on the north-west plateau, the Sunken Colonnade beyond it, the Spire of Hours in the north, and the wild places.'; }
      else { text = 'Stones heard: ' + heard + ' of 8. Every one tells a little more.'; }
    } else if (k === 'bako' || k === 'orrin') {
      shop(k === 'bako' ? 'shipwright' : 'outfitter'); return;
    } else if (k === 'board') { contracts(); return; }
    else if (k === 'mara') { market('kesh'); return; }
    K.audio.voice(n.seed || 5, text);
    ctxRef.setUI(true);
    if (!opts.length) { opts.push('Farewell'); acts.push(null); }
    h.choices((n.name + (n.role ? ' · ' + n.role : '')).toUpperCase(), text, opts, function (i) { ctxRef.setUI(false); if (i >= 0 && acts[i]) acts[i](); });
  }
  function startQuest() { save.qs = 'active'; var Q = QUESTS[save.q]; ctxRef.hud.center('new quest', Q.title.toUpperCase(), 3000); K.audio.success(); setObjective(); if (Q.id === 'water' && !save.poi.taughtSkiff) { save.poi.taughtSkiff = 1; setTimeout(function () { ctxRef.hud.hint('Your <b>Sandreed</b> waits at the edge of Ashwell · walk up and press <kbd>E</kbd> to board · <kbd>Q</kbd> whistles for it'); setTimeout(function () { ctxRef.hud.hint(null); }, 8000); }, 3200); } }
  function finishQuest() {
    var Q = QUESTS[save.q], R = Q.reward;
    save.marks += R.marks; save.rep[R.rep[0]] += R.rep[1];
    K.oc.earn(R.oc, 'SHATTERED EXPANSE quest: ' + Q.title, 'q-' + Q.id);
    ctxRef.hud.center('quest complete', Q.title.toUpperCase(), 3200); K.audio.success();
    ctxRef.hud.toast('+' + R.marks + ' marks · ' + REPS[R.rep[0]] + ' +' + R.rep[1], 'good');
    save.q++; save.qs = save.q < QUESTS.length ? 'new' : 'done';
    if (Q.id === 'kesh') save.rep.vey = Math.max(save.rep.vey, 0);
    setObjective(); persist();
  }
  function questTick() {
    if (!save) return;
    var Q = QUESTS[save.q]; if (!Q || save.qs !== 'active') return;
    if (Q.id === 'vault' && save.ending && !questTick.wait) { finishQuest(); return; }
    if (Q.id === 'gully' && save.gullyFree && !questTick.wait) { finishQuest(); return; }     // saved between the last blow and the reward
    if (Q.id === 'gully' && !save.gullyFree) {
      var left = folk.vey.filter(function (e) { return e.tag === 'gully' && e.alive; }).length;
      if (left === 0) { save.gullyFree = questTick.wait = true; ctxRef.hud.center('red gully', 'THE TOLL IS BROKEN', 3000); K.audio.success(); setTimeout(function () { questTick.wait = false; if (save && QUESTS[save.q] === Q && save.qs === 'active') finishQuest(); }, 1500); }
    }
    if (Q.id === 'kesh' && !save.hasKey) { var wl = folk.vey.filter(function (e) { return e.kind === 'warlord'; })[0]; if (wl && !wl.alive) { save.hasKey = true; save.keshFree = true; ctxRef.hud.center('you took', 'THE RAIN KEY', 3200); K.audio.success(); setObjective(); folk.vey.forEach(function (e) { if (e.tag === 'kesh' && e.alive) { e.aggro = false; e.hp = 0; e.alive = false; e.p.pose = 'cower'; e.p.visible = false; } }); ctxRef.hud.toast('The last corsairs throw down their blades and flee into the dunes.', 'good'); } }
    if (Q.id === 'vault' && !sentinel.awake && sentinel.alive) { var V = SE.vault; if (Math.hypot(hero.pos.x - V.x, hero.pos.z - (V.z + 10.5)) < 14) { sentinel.wake(); ctxRef.hud.center('the guardian wakes', 'THE HOLLOW SENTINEL', 3200); K.audio.tone(55, 3, { type: 'sawtooth', vol: 0.14, slide: 110 }); ctxRef.hud.hint('Its stone body shrugs off your blade. Strike the <b>violet core</b> when it is exposed after a slam or a throw.'); setTimeout(function () { ctxRef.hud.hint(null); }, 8000); } }
  }
  function echoesHeard() { return save.echoes.reduce(function (a, b) { return a + b; }, 0); }
  function objectiveTarget() {
    var Q = QUESTS[save.q]; if (!Q) return null;
    var giver = NPC[Q.giver] && NPC[Q.giver].p ? NPC[Q.giver].p.pos : null;
    if (save.qs === 'new') return giver;
    if (Q.id === 'water') return save.hasValve ? NPC.imra.p.pos : NPC.talun.p.pos;
    if (Q.id === 'gully') return P.gully;
    if (Q.id === 'echoes') { if (echoesHeard() >= 4) return NPC.ysolde.p.pos; var best = null, bd = 1e9; SE.spots.forEach(function (s) { if (s.type === 'echo' && !save.echoes[s.idx]) { var d = Math.hypot(s.x - hero.pos.x, s.z - hero.pos.z); if (d < bd) { bd = d; best = s; } } }); return best; }
    if (Q.id === 'kesh') return save.hasKey ? NPC.talun.p.pos : (SE.keshGate || P.kesh);
    if (Q.id === 'vault') { if (echoesHeard() < 6) { var b2 = null, d2 = 1e9; SE.spots.forEach(function (s) { if (s.type === 'echo' && !save.echoes[s.idx]) { var d = Math.hypot(s.x - hero.pos.x, s.z - hero.pos.z); if (d < d2) { d2 = d; b2 = s; } } }); return b2; } return SE.vault; }
    return null;
  }
  function setObjective() {
    var h = ctxRef.hud, Q = QUESTS[save.q];
    if (!Q) { h.objective('THE EXPANSE IS YOURS', save.ending ? 'Rain has returned. Trade, explore, take contracts at Kettle Rest.' : ''); return; }
    var txt = '';
    if (save.qs === 'new') txt = 'Talk to ' + ({ imra: 'Elder Imra in Ashwell (the Wellhouse)', talun: 'Talun Saffir at the palace in Qasr Meridan', ysolde: 'Scholar Ysolde at Kettle Rest' })[Q.giver] + '.';
    else if (Q.id === 'water') txt = save.hasValve ? 'Bring the Brass Valve to Elder Imra in Ashwell.' : 'Sail to Qasr Meridan (east). Sell dates at the Grand Bazaar and buy the valve from Talun Saffir (120 marks).';
    else if (Q.id === 'gully') txt = 'Break the Vey camp at Red Gully (south-east of Qasr Meridan) and defeat Lieutenant Ossa.';
    else if (Q.id === 'echoes') txt = echoesHeard() >= 4 ? 'Return to Scholar Ysolde at Kettle Rest.' : 'Touch four Echo Stones (' + echoesHeard() + '/4). They glow violet in the ruins.';
    else if (Q.id === 'kesh') txt = save.hasKey ? 'Bring news of the Rain Key to Talun Saffir.' : 'Storm Tarn Kesh on the iron mesa (far north-east) and defeat Warlord Saric Vey.';
    else if (Q.id === 'vault') txt = echoesHeard() < 6 ? 'Hear six Echo Stones (' + echoesHeard() + '/6), then go to the Rain Hall in Ul-Varesh.' : sentinel.alive ? 'Enter the Rain Hall in Ul-Varesh (north-west plateau) and open the Vault.' : 'Open the Vault of Rain.';
    h.objective(Q.title.toUpperCase(), txt);
  }
  function onKill(e) {
    if (e.faction === 'vey' || e.kind in folk.KINDS) { save.kills.vey++; var bounty = { cutter: 12, slinger: 10, brute: 25, lieutenant: 60, warlord: 150 }[e.kind] || 8; save.marks += bounty; num(e.pos, '+' + bounty + ' marks', 'gold'); }
    if (e.kind === 'glassback') { save.kills.glass++; var m = Math.round(14 * e.size); save.marks += m; num(e.pos, '+' + m + ' marks', 'gold'); if (cargoCount() < skiff.cargoCap && Math.random() < 0.5) { save.cargo.glass++; ctxRef.hud.toast('Salvaged <b>Basin Glass</b> from its spines.'); } }
    if (!save.poi.firstBlood) { save.poi.firstBlood = 1; K.oc.earn(5, 'First victory in SHATTERED EXPANSE', 'first-blood'); }
    var C = save.contract; if (C && C.kind === (e.kind === 'glassback' ? 'glass' : 'vey')) { C.have++; if (C.have >= C.need) completeContract(); }
    if (e.kind === 'lieutenant') ctxRef.hud.toast('<b>Lieutenant Ossa</b> falls.', 'good');
  }

  /* ---------------------------------------------------------------- markets */
  function dayDrift(town, good) { var d = save.day || 0; return 0.88 + K.hash2(d * 3.1 + town.length, good.length * 7.7 + d) * 0.26; }
  function repOf(fac) { if (fac === 'kettle') return (save.rep.well + save.rep.saffir) / 2; return save.rep[fac] || 0; }
  function price(town, g) { var M = MARKETS[town], base = g.base * M.m[g.id] * dayDrift(town, g.id), disc = 1 - Math.max(0, Math.min(0.12, repOf(M.fac) / 500)); return { buy: Math.max(1, Math.round(base * disc)), sell: Math.max(1, Math.round(base * 0.86 * (1 + Math.max(0, repOf(M.fac)) / 1000))) }; }
  function market(town) {
    ui.market = town; openPanel(renderMarket());
  }
  function renderMarket() {
    var town = ui.market, M = MARKETS[town];
    var rows = GOODS.map(function (g) { var pr = price(town, g), have = save.cargo[g.id]; var cheap = M.m[g.id] < 0.8, dear = M.m[g.id] > 1.35;
      return '<tr><td><i class="gi">' + g.icon + '</i>' + g.name + (cheap ? '<em class="cheap">cheap here</em>' : dear ? '<em class="dear">in demand</em>' : '') + '</td><td>' + pr.buy + '</td><td>' + pr.sell + '</td><td>' + have + '</td>' +
        '<td><button data-buy="' + g.id + '"' + (save.marks < pr.buy || cargoCount() >= skiff.cargoCap ? ' disabled' : '') + '>BUY</button><button data-sell="' + g.id + '"' + (have ? '' : ' disabled') + '>SELL</button><button data-sellall="' + g.id + '"' + (have > 1 ? '' : ' disabled') + '>ALL</button></td></tr>'; }).join('');
    return '<h3>' + M.name.toUpperCase() + '</h3><p class="sub">Marks <b>' + Math.floor(save.marks) + '</b> · Cargo <b>' + cargoCount() + '/' + skiff.cargoCap + '</b> · Prices shift every day. Buy where it\'s cheap, sell where it\'s in demand.</p>' +
      '<table class="mk"><thead><tr><th>Good</th><th>Buy</th><th>Sell</th><th>Held</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p class="sub">Trade profit so far: <b>' + Math.floor(save.profit) + '</b> marks</p><button class="close" data-close>CLOSE <kbd>Esc</kbd></button>';
  }
  function trade(kind, id, all) {
    var g = GOODS.filter(function (x) { return x.id === id; })[0], pr = price(ui.market, g);
    if (kind === 'buy') { if (save.marks < pr.buy || cargoCount() >= skiff.cargoCap) return; save.marks -= pr.buy; save.cargo[id]++; save.paid = save.paid || {}; save.paid[id] = ((save.paid[id] || 0) * (save.cargo[id] - 1) + pr.buy) / save.cargo[id]; K.audio.coin(); }
    else {
      var n = all ? save.cargo[id] : 1; if (!n) return;
      for (var i = 0; i < n; i++) { save.cargo[id]--; save.marks += pr.sell; var cost = (save.paid && save.paid[id]) || 0; var gain = pr.sell - cost; if (gain > 0) { save.profit += gain; if (save.contract && save.contract.kind === 'profit') { save.contract.have += gain; } } }
      save.trades++; K.audio.coin();
      if (!save.poi.firstTrade) { save.poi.firstTrade = 1; K.oc.earn(5, 'First trade in SHATTERED EXPANSE', 'first-trade'); }
      [[500, 10], [2000, 20], [5000, 40]].forEach(function (m) { if (save.profit >= m[0] && !save.poi['profit' + m[0]]) { save.poi['profit' + m[0]] = 1; K.oc.earn(m[1], 'Trade profit ' + m[0] + ' marks in SHATTERED EXPANSE', 'profit-' + m[0]); ctxRef.hud.toast('Merchant milestone: <b>' + m[0] + ' marks profit</b>', 'good'); } });
      if (save.contract && save.contract.kind === 'profit' && save.contract.have >= save.contract.need) completeContract();
    }
    ui.panelEl.innerHTML = '<div class="pbox">' + renderMarket() + '</div>';
  }
  /* upgrades */
  function shop(who) { ui.shop = who; openPanel(renderShop()); }
  function renderShop() {
    var who = ui.shop, title = who === 'shipwright' ? 'BAKO\'S SAND-YARD' : 'ORRIN\'S OUTFITTERS', rows = '';
    Object.keys(UPGRADES).forEach(function (k) { var U2 = UPGRADES[k]; if (U2.who !== who) return; var lv = save.upg[k], max = U2.lv.length - 1;
      rows += '<div class="up"><div><b>' + U2.name + '</b><span>' + U2.lv[lv] + (lv < max ? ' → <em>' + U2.lv[lv + 1] + '</em>' : ' · <em>finest</em>') + '</span><small>' + U2.fx + '</small></div>' + (lv < max ? '<button data-up="' + k + '"' + (save.marks < U2.cost[lv + 1] ? ' disabled' : '') + '>' + U2.cost[lv + 1] + ' marks</button>' : '<button disabled>MAX</button>') + '</div>'; });
    return '<h3>' + title + '</h3><p class="sub">Marks <b>' + Math.floor(save.marks) + '</b></p>' + rows + '<button class="close" data-close>CLOSE <kbd>Esc</kbd></button>';
  }
  function buyUpgrade(k) {
    var U2 = UPGRADES[k], lv = save.upg[k]; if (lv >= U2.lv.length - 1 || save.marks < U2.cost[lv + 1]) return;
    save.marks -= U2.cost[lv + 1]; save.upg[k]++; K.audio.success(); applyGear();
    K.oc.earn(3, 'SHATTERED EXPANSE upgrade: ' + U2.lv[save.upg[k]], 'upg-' + k + '-' + save.upg[k]);
    ctxRef.hud.toast('Upgraded: <b>' + U2.lv[save.upg[k]] + '</b>', 'good');
    ui.panelEl.innerHTML = '<div class="pbox">' + renderShop() + '</div>';
  }
  function applyGear() {
    if (!hero) return;
    hero.armour = save.upg.coat * 0.1;
    hero.setCoat(['#3b4556', '#2f5f64', '#7f6438'][save.upg.coat]);
    hero.setBladeGlow([0, 0, 0x2a6a7a, 0x8a4a10][save.upg.blade]);
    if (skiff) skiff.setUpgrades(save.upg.sail, save.upg.hull);
    if (save.sips > maxSips()) save.sips = maxSips();
  }
  /* contracts */
  function contracts() {
    var C = save.contract;
    if (C) { openPanel('<h3>CONTRACT BOARD · KETTLE REST</h3><div class="up"><div><b>Current contract</b><span>' + C.label + '</span><small>Progress ' + Math.floor(C.have) + ' / ' + C.need + ' · Reward ' + C.marks + ' marks</small></div><button data-drop>DROP</button></div><button class="close" data-close>CLOSE <kbd>Esc</kbd></button>'); return; }
    var r = K.rng(save.contractsDone * 13 + 5), list = [
      { kind: 'vey', label: 'Break ' + (4 + Math.floor(r() * 4)) + ' Vey corsairs (camps and road raiders)', marks: 0 },
      { kind: 'glass', label: 'Cull ' + (3 + Math.floor(r() * 3)) + ' Glassbacks in the wild', marks: 0 },
      { kind: 'profit', label: 'Make ' + (150 + Math.floor(r() * 4) * 50) + ' marks of trade profit', marks: 0 }
    ];
    list.forEach(function (o) { o.need = parseInt(o.label.match(/\d+/)[0], 10); o.marks = o.kind === 'profit' ? Math.round(o.need * 0.6) : o.need * (o.kind === 'vey' ? 22 : 30); o.have = 0; });
    ui.offers = list;
    openPanel('<h3>CONTRACT BOARD · KETTLE REST</h3><p class="sub">Pick one contract. Pay is in marks, collected the moment it\'s done.</p>' + list.map(function (o, i) { return '<div class="up"><div><b>' + ({ vey: 'Corsair bounty', glass: 'Glassback cull', profit: 'Trade run' })[o.kind] + '</b><span>' + o.label + '</span><small>Reward ' + o.marks + ' marks</small></div><button data-take="' + i + '">TAKE</button></div>'; }).join('') + '<button class="close" data-close>CLOSE <kbd>Esc</kbd></button>');
  }
  function completeContract() {
    var C = save.contract; save.marks += C.marks; save.contractsDone++; save.contract = null;
    ctxRef.hud.toast('Contract complete: <b>+' + C.marks + ' marks</b>', 'good'); K.audio.success();
    K.oc.earn(4, 'SHATTERED EXPANSE contract', 'contract-' + save.contractsDone);
  }
  /* panels */
  function openPanel(html) { ui.panel = true; ui.panelEl.innerHTML = '<div class="pbox">' + html + '</div>'; ui.panelEl.classList.add('on'); ctxRef.setUI(true); }
  function closePanel() { ui.panel = null; ui.panelEl.classList.remove('on'); ctxRef.setUI(false); }
  function panelClick(e) {
    var b = e.target.closest('button'); if (!b) { if (e.target === ui.panelEl) closePanel(); return; }
    K.audio.ui();
    if (b.dataset.close != null) return closePanel();
    if (b.dataset.buy) trade('buy', b.dataset.buy);
    if (b.dataset.sell) trade('sell', b.dataset.sell);
    if (b.dataset.sellall) trade('sell', b.dataset.sellall, true);
    if (b.dataset.up) buyUpgrade(b.dataset.up);
    if (b.dataset.take != null) { save.contract = ui.offers[+b.dataset.take]; closePanel(); ctxRef.hud.toast('Contract taken: <b>' + save.contract.label + '</b>', 'good'); }
    if (b.dataset.drop != null) { save.contract = null; closePanel(); }
  }

  /* ---------------------------------------------------------------- map + travel */
  var mapBase = null;
  function drawMapBase() {
    var cv = document.createElement('canvas'), N = 360; cv.width = cv.height = N; var g = cv.getContext('2d'), img = g.createImageData(N, N);
    for (var j = 0; j < N; j++) for (var i = 0; i < N; i++) {
      var x = -1200 + (i + 0.5) / N * 2400, z = -1200 + (j + 0.5) / N * 2400, h = SE.ground(x, z), hx = SE.ground(x + 6, z), hz = SE.ground(x, z + 6);
      var shadeV = 0.75 + (h - hx) * 0.06 + (h - hz) * 0.04, rock = SE.isRocky(x, z);
      var r = rock ? 150 : 222, gg = rock ? 104 : 178, b = rock ? 76 : 120;
      if (Math.hypot(x - P.basin.x, z - P.basin.z) < P.basin.r - 10) { r = 236; gg = 232; b = 224; }
      if (SE.water(x, z)) { r = 40; gg = 120; b = 140; }
      var k = (j * N + i) * 4; img.data[k] = U.clamp(r * shadeV, 0, 255); img.data[k + 1] = U.clamp(gg * shadeV, 0, 255); img.data[k + 2] = U.clamp(b * shadeV, 0, 255); img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0); return cv;
  }
  function w2m(x, z, W) { return [(x + 1200) / 2400 * W, (z + 1200) / 2400 * W]; }
  function map(on) {
    ui.mapOpen = on; ui.map.classList.toggle('on', on); ctxRef.setUI(on);
    if (!on) return;
    if (!mapBase) mapBase = drawMapBase();
    var cv = ui.map.querySelector('canvas'), g = cv.getContext('2d'), W = cv.width;
    g.imageSmoothingEnabled = true; g.drawImage(mapBase, 0, 0, W, W);
    g.fillStyle = 'rgba(30,18,10,0.15)'; g.fillRect(0, 0, W, W);
    g.font = '600 13px "Space Grotesk", sans-serif'; g.textAlign = 'center';
    Object.keys(P).forEach(function (k) { var p = P[k], m = w2m(p.x, p.z, W), known = save.poi[k]; g.fillStyle = known ? p.icon : 'rgba(255,255,255,0.25)'; g.beginPath(); g.arc(m[0], m[1], known ? 6 : 4, 0, 7); g.fill(); g.fillStyle = known ? '#fff8ea' : 'rgba(255,255,255,0.4)'; g.fillText(known ? p.name : '?', m[0], m[1] - 10); });
    ui.mapWays = [];
    SE.spots.forEach(function (s) { if (s.type !== 'sunstone') return; var m = w2m(s.x, s.z, W), have = save.ways.indexOf(s.key) >= 0; g.strokeStyle = have ? '#ffc070' : 'rgba(255,192,112,0.35)'; g.lineWidth = 2; g.beginPath(); g.arc(m[0], m[1], 9, 0, 7); g.stroke(); if (have) { g.fillStyle = '#ffc070'; g.beginPath(); g.arc(m[0], m[1], 3.5, 0, 7); g.fill(); ui.mapWays.push({ key: s.key, x: m[0], y: m[1] }); } });
    SE.spots.forEach(function (s) { if (s.type !== 'echo') return; var m = w2m(s.x, s.z, W); g.fillStyle = save.echoes[s.idx] ? '#b89cff' : 'rgba(184,156,255,0.0)'; g.beginPath(); g.arc(m[0], m[1], 3, 0, 7); g.fill(); });
    var o = objectiveTarget(); if (o) { var mo = w2m(o.x, o.z, W); g.strokeStyle = '#ffd27a'; g.lineWidth = 2; g.setLineDash([4, 4]); g.beginPath(); g.arc(mo[0], mo[1], 13, 0, 7); g.stroke(); g.setLineDash([]); }
    var ms = w2m(skiff.pos.x, skiff.pos.z, W); g.fillStyle = '#e8d8b8'; g.fillRect(ms[0] - 3, ms[1] - 3, 6, 6);
    var mh = w2m(hero.pos.x, hero.pos.z, W); g.save(); g.translate(mh[0], mh[1]); g.rotate(-hero.yaw + PI); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 6); g.lineTo(0, 3); g.lineTo(-6, 6); g.closePath(); g.fill(); g.restore();
    var atStone = SE.spots.some(function (s) { return s.type === 'sunstone' && Math.hypot(s.x - hero.pos.x, s.z - hero.pos.z) < 6; });
    ui.map.querySelector('.lg').innerHTML = '<b>THE SHATTERED EXPANSE</b><span>' + (atStone ? 'Click an attuned sunstone (gold ring) to travel there.' : 'Travel from any attuned sunstone. Gold rings = sunstones you have attuned.') + '</span><span><i style="background:#ffd27a"></i>objective <i style="background:#e8d8b8"></i>Sandreed <i style="background:#b89cff"></i>echo stone heard</span><kbd>M</kbd> close';
    ui.mapAtStone = atStone;
  }
  function mapClick(e) {
    var cv = ui.map.querySelector('canvas'); if (e.target !== cv) { if (e.target === ui.map) map(false); return; }
    if (!ui.mapAtStone) return;
    var rc = cv.getBoundingClientRect(), x = (e.clientX - rc.left) / rc.width * cv.width, y = (e.clientY - rc.top) / rc.height * cv.height;
    var hit = (ui.mapWays || []).filter(function (w) { return Math.hypot(w.x - x, w.y - y) < 16; })[0]; if (!hit) return;
    map(false); travel(hit.key);
  }
  function travel(key) {
    var s = sunstoneOf(key); if (!s) return;
    ctxRef.hud.fade(1); K.audio.tone(440, 1.2, { type: 'sine', vol: 0.06, slide: 880 });
    setTimeout(function () {
      if (hero.riding) dismount();
      var p = respawnAt(key); hero.pos.set(p.x, SE.ground(p.x, p.z), p.z);
      skiff.pos.set(p.x + 7, 0, p.z + 5); skiff.pos.y = SE.ground(skiff.pos.x, skiff.pos.z); skiff.speed = 0;
      land.warmLOD(hero.pos.x, hero.pos.z);
      ctxRef.hud.fade(0); ctxRef.hud.toast('You travelled to <b>' + (P[key] ? P[key].name : key) + '</b>.');
    }, 500);
  }
  /* ---------------------------------------------------------------- journal */
  function journal(on) {
    ui.journalOpen = on; ui.journal.classList.toggle('on', on); ctxRef.setUI(on); if (!on) return;
    var qs = QUESTS.map(function (Q, i) { var st = i < save.q ? 'done' : i === save.q ? save.qs : 'locked'; return '<li class="' + st + '"><b>' + (st === 'locked' ? '???' : Q.title) + '</b><span>' + (st === 'done' ? 'Complete' : st === 'active' ? 'In progress' : st === 'new' ? 'Talk to the quest giver' : 'Locked') + '</span></li>'; }).join('');
    function rank(v) { return v <= -40 ? 'Hostile' : v < 0 ? 'Wary' : v < 20 ? 'Neutral' : v < 50 ? 'Friendly' : 'Honoured'; }
    var reps = Object.keys(REPS).map(function (k) { var v = save.rep[k]; return '<li><b>' + REPS[k] + '</b><span>' + rank(v) + ' (' + v + ')</span><div class="rb"><i style="transform:scaleX(' + U.clamp((v + 60) / 160, 0, 1) + ')"></i></div></li>'; }).join('');
    var lore = save.echoes.map(function (h, i) { return '<li' + (h ? '' : ' class="locked"') + '>' + (h ? '"' + ECHOES[i] + '"' : 'An Echo Stone you have not heard.') + '</li>'; }).join('');
    var gear = Object.keys(UPGRADES).map(function (k) { return '<li><b>' + UPGRADES[k].name + '</b><span>' + UPGRADES[k].lv[save.upg[k]] + '</span></li>'; }).join('');
    ui.journal.innerHTML = '<div class="jbox"><h3>JOURNAL</h3><div class="cols"><div><h4>Quests</h4><ul class="q">' + qs + '</ul><h4>Factions</h4><ul class="r">' + reps + '</ul><h4>Gear</h4><ul class="g">' + gear + '</ul>' +
      '<h4>Record</h4><ul class="g"><li><b>Corsairs broken</b><span>' + save.kills.vey + '</span></li><li><b>Glassbacks</b><span>' + save.kills.glass + '</span></li><li><b>Trade profit</b><span>' + Math.floor(save.profit) + ' marks</span></li><li><b>Contracts</b><span>' + save.contractsDone + '</span></li></ul></div>' +
      '<div><h4>Echoes of Ul-Varesh (' + echoesHeard() + '/8)</h4><ul class="lore">' + lore + '</ul></div></div><button class="close" data-close>CLOSE <kbd>J</kbd></button></div>';
  }

  /* ---------------------------------------------------------------- the world reacts */
  function discover(dt) {
    discoverT -= dt; if (discoverT > 0) return; discoverT = 0.6;
    Object.keys(P).forEach(function (k) { if (save.poi[k]) return; var p = P[k]; if (Math.hypot(hero.pos.x - p.x, hero.pos.z - p.z) < p.r + 10) { save.poi[k] = 1; ctxRef.hud.center(p.desc, p.name.toUpperCase(), 3200); K.oc.earn(2, 'Discovered ' + p.name + ' in SHATTERED EXPANSE', 'poi-' + k); var all = Object.keys(P).every(function (q) { return save.poi[q]; }); if (all) K.oc.earn(25, 'Discovered every place in SHATTERED EXPANSE', 'poi-all'); } });
  }
  function ambush(dt) {
    ambushT -= dt; if (ambushT > 0 || save.q < 1 || hero.riding || SE.nearPlace(hero.pos.x, hero.pos.z, 1.5) || sky.storm > 0.5) return;
    ambushT = 150 + Math.random() * 150;
    var alive = folk.vey.filter(function (e) { return e.tag === 'raid' && e.alive; }).length; if (alive > 2) return;
    var a = Math.random() * 6.28, cx = hero.pos.x + Math.sin(a) * 45, cz = hero.pos.z + Math.cos(a) * 45; if (Math.abs(cx) > 1100 || Math.abs(cz) > 1100) return;
    var kinds = Math.random() < 0.5 ? ['cutter', 'cutter', 'slinger'] : ['cutter', 'slinger', 'brute'];
    kinds.forEach(function (k, i) { var e = folk.spawnVey(k, cx + (i - 1) * 3, cz + (i % 2) * 3, { x: cx, z: cz }, 'raid'); if (e) { e.aggro = true; e.leash = 90; } });
    ctxRef.hud.toast('<b>Vey raiders</b> come over the dune!', 'bad');
  }

  /* ---------------------------------------------------------------- the vault and the rain */
  function openVault() {
    if (!save.hasKey || echoesHeard() < 6) { ctxRef.hud.toast('The seal needs the Rain Key and six songs of stone (' + echoesHeard() + '/6).', 'bad'); return; }
    ctxRef.setUI(true);
    ctxRef.hud.choices('THE VAULT OF RAIN', 'You set the brass key in the seal and the six sockets light, one for each song you carry. Behind the door, something vast and cold breathes out. "Whoever opens the Vault must give the water away."', ['Give it to the sky'], function () {
      ctxRef.setUI(false); questTick.wait = true; save.ending = true; save.rainDone = true; SE.rainDone = true;
      ctxRef.hud.center('the vault is open', 'RAIN RETURNS', 4200); K.audio.success();
      startRain(160);
      setTimeout(function () { questTick.wait = false; if (save.q === 4 && save.qs === 'active') finishQuest(); ctxRef.hud.toast('Elder Imra will want to hear about this.', 'good'); }, 4300);
    });
  }
  function startRain(dur) {
    if (rain) return;
    rain = { t: 0, dur: dur, p: K.Particles(ctxRef.scene, 3000, { normal: true, map: streakTex() }), loop: K.audio.loop({ type: 'highpass', freq: 1800, q: 0.3, vol: 0.3 }) };
    sky.wTimer = dur + 60; sky.weather = 'clear';
  }
  function rainTick(dt) {
    rain.t += dt; var k = Math.min(1, rain.t / 8) * Math.min(1, (rain.dur - rain.t) / 10);
    if (rain.t > rain.dur) { rain.loop.set(0); rain = null; return; }
    var cp = ctxRef.camera.position;
    for (var i = 0; i < 120 * k; i++) rain.p.spawn(cp.x + (Math.random() - 0.5) * 50, cp.y + 14 + Math.random() * 6, cp.z + (Math.random() - 0.5) * 50, SE.WIND.x * 2, -24, SE.WIND.y * 2, 0xc8d8e8, 1.0, 0.25, 0, 0);
    rain.p.update(dt, ctxRef.stage.height * 0.9);
    rain.loop.set(k);
    if (look) look.setFog({ density: 0.004 * k + 0.0012, color: new THREE.Color(0x8a96a0) });
    var su = look && look.sky ? look.sky.material.uniforms : null; if (su) { su.uClouds.value = 0.12 + k * 0.7; }
    if (look && look.sunLight) look.sunLight.intensity *= (1 - k * 0.6);
  }
  function streakTex() { return K.canvasTex(16, 64, function (g) { var gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(6, 0, 4, 64); }); }

  /* ---------------------------------------------------------------- music: a slow desert scale over a drone */
  function music() {
    var scale = [146.8, 155.6, 185, 196, 220, 233.1, 277.2, 293.7], step = 0, drone = null;
    setInterval(function () {
      if (!K.audio.ready || ctxRef.paused) return;
      var night = sky ? sky.night : 0;
      if (Math.random() < 0.55) { var n = scale[(step + Math.floor(Math.random() * 3)) % scale.length] * (Math.random() < 0.3 ? 2 : 1); K.audio.tone(n, 1.6, { type: 'triangle', vol: 0.022 + night * 0.01, bus: 'music', attack: 0.02 }); K.audio.tone(n * 2.01, 0.8, { type: 'sine', vol: 0.008, bus: 'music', delay: 0.02 }); step = (step + (Math.random() < 0.5 ? 1 : 6)) % scale.length; }
      if (!drone && K.audio.ready) { drone = K.audio.loop({ type: 'lowpass', freq: 160, q: 4, vol: 0.05, bus: 'music', lfo: 0.05 }); drone.set(1); }
    }, 900);
  }

  /* ---------------------------------------------------------------- controls popup, then play */
  function ready(c) {
    ui.intro = true; c.setUI(true);
    var I = ui.intro_el = ui.intro;
    I = document.getElementById('se-intro');
    I.innerHTML = '<div class="ibox"><div class="kick">OASIS ORIGINAL WORLD</div><h1>SHATTERED EXPANSE</h1><p class="lead">Twin suns, a desert that drinks men whole, and the buried city that stole the rain. Trade between the oases, sail the dunes on your Sandreed, break the Vey corsairs, and find the songs that open the Vault.</p>' +
      '<div class="ctl">' + CONTROLS + '</div>' +
      '<div class="tips"><span><i class="w"></i>Watch your <b>WATER</b>. Drink with R, refill at wells. Shade and towns slow your thirst.</span><span><i class="s"></i>When a <b>sandstorm</b> hits, get under a roof or behind rock.</span><span><i class="m"></i><b>Marks</b> buy upgrades. Buy goods cheap, sell where they\'re in demand.</span></div>' +
      '<button class="go">BEGIN <kbd>Enter</kbd></button></div>';
    I.classList.add('on');
    function go() {
      if (!ui.intro) return; ui.intro = false; I.classList.remove('on'); c.setUI(false); K.audio.ui();
      c.hud.center(save.intro ? 'welcome back to the' : 'the desert world of', 'SHATTERED EXPANSE', 3600);
      setTimeout(setObjective, 3700);
      if (!save.intro) { save.intro = true; setTimeout(function () { c.hud.hint('Elder Imra waits in the <b>Wellhouse</b>, the blue-domed building by the oasis · walk up and press <kbd>E</kbd>'); setTimeout(function () { c.hud.hint(null); }, 9000); }, 4000); }
      window.removeEventListener('keydown', key);
    }
    function key(e) { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); go(); } }
    I.querySelector('.go').addEventListener('click', go); window.addEventListener('keydown', key);
  }
  /* AAA pass: drifting sand motes and heat dust that ride the shared wind (GPU, no CPU per particle), wind follows the
     weather, and a light camera motion blur when the Sandreed is flying across the dunes */
  var motes = null, grit = null;
  function fxBuild(c) {
    build(c);
    // created during build so the loader compiles their shaders with everything else (no mid-play compile)
    if (K.Ambient) {
      motes = K.Ambient({ type: 'dust', color: 0xffe2b0, count: 700, size: 0.05, box: [36, 10, 36], opacity: 0.3, scene: c.scene });
      grit = K.Ambient({ type: 'dust', color: 0xd8b088, count: 1400, size: 0.035, box: [30, 4, 30], speed: [0, -0.05, 0], turb: 0.15, opacity: 0.45, wind: 9, add: false, scene: c.scene });
      // a mote right in front of the eye would be a ball as big as a hand: it fades out there
      [motes, grit].forEach(function (q) { var sm = q.material; sm.vertexShader = sm.vertexShader.replace('vS = aSeed;', 'vS = aSeed; vA *= smoothstep(1.2, 5.0, -mv.z);'); sm.needsUpdate = true; });
    }
  }
  function fxUpdate(dt, t, c) {
    update(dt, t, c);
    if (K.Wind) { K.Wind.dir = Math.atan2(SE.WIND.y, SE.WIND.x); K.Wind.strength = 0.35 + sky.storm * 1.8 + sky.haze * 0.4; K.Wind.gust = 0.3 + sky.storm * 0.6; }
    if (grit) { grit.uniforms.uOpacity.value = 0.12 + sky.storm * 0.6 + sky.haze * 0.25; grit.uniforms.uFade.value = 1 - sky.night * 0.7; motes.uniforms.uFade.value = (1 - sky.storm) * (1 - sky.night * 0.85); }
    var lk = c.stage.look; if (lk) lk.motionBlur = hero.riding ? Math.max(0, Math.min(0.55, (Math.abs(skiff.speed) - 12) / 40)) : 0;
  }
  /* start last, so every module-level variable above is initialised before build() runs */
  K.start({
    id: 'shattered-expanse', name: 'SHATTERED EXPANSE', root: '../../',
    stage: { fov: S.get('fov') || 68, near: 0.15, far: 3000, clear: 0xd8b890, shadows: true, bloom: { strength: 0.28, radius: 0.5, threshold: 1.25 }, cull: false, grade: { uExposure: 0.5, uGamma: 2.2, uSat: 1.08, uContrast: 1.06, uLift: [0, 0, 0], uTint: [1.02, 1.0, 0.98], uVignette: 0.2, uCA: 0.0005, uGrain: 0.012 } },
    controls: CONTROLS, build: fxBuild, update: fxUpdate, ready: ready,
    onEscape: function () { if (ui.panel) { closePanel(); return true; } if (ui.mapOpen) { map(false); return true; } if (ui.journalOpen) { journal(false); return true; } return false; }
  });
})();
