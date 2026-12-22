/* =====================================================================================
   AETHERREACH · main: wiring, camera, controls popup, HUD, quests and dialogue, shards,
   skyposts + fast travel, the gate course, upgrades, the map, OC milestones, saving.

   EXPAND
   - New quest step:   QUESTS (title, text, target(), done())
   - New upgrade:      UPGRADES (who sells it, costs, what it changes)
   - New person:       isles.js npc(...) + a TALK entry here
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, AR = window.AR, S = OASIS.settings, U = OASIS.util, PI = Math.PI, V3 = THREE.Vector3;
  var ctx, save, player, skiff, life, fx = {}, ui = {}, bars = {}, amb = {}, engine, mooredTick;
  var cam = { yaw: PI / 2, pitch: 0.18, zoom: 1, shake: 0, pos: new V3(), fov: 70 };
  var tmp = new V3(), tmp2 = new V3(), camTarget = new V3();
  var overlay = null, raceState = null, introOpen = false, mapOpen = false, labels = {}, discoverT = 0, stormT = 0, lastIsle = null, rescueT = 0;

  var QUESTS = [
    { title: 'THE WINDKEEP', text: 'Elder Saffi Vey waits at the foot of the Windkeep, the tall tower north of the plaza. Talk to her (E).', target: function () { return AR.sites.windkeep.p; }, done: function () { return !!save.f.metSaffi; }, oc: 15 },
    { title: "HALCYON'S LEAP", text: 'Walk east to the end of the Leap pier. Jump off, then press Space in the air to open your drift-cloak and glide to the Orchard Drifts.', target: function () { return save.f.leapSeen ? AR.sites.orchard.p : AR.sites.leap.p; }, done: function () { return !!save.f.orchard; }, oc: 25 },
    { title: 'RISING AIR', text: 'East of the orchard a column of rising air shimmers. Glide into it and let it lift you up to Quietfall, the waterfall isle.', target: function () { return new V3(448, 420, -130); }, done: function () { return !!save.f.quietfall; }, oc: 25 },
    { title: 'THE LONG BREATH', text: "Quietfall's weaver Tamsin can strengthen your cloak. Then dive off the east rim into the Long Breath, a river of wind that runs to Brasswind Roost.", target: function () { return save.f.quietfall && !save.f.riverRode ? new V3(600, 540, -230) : AR.sites.brasswind.p; }, done: function () { return !!save.f.brasswind; }, oc: 25 },
    { title: 'A SHIP OF YOUR OWN', text: 'Gorrick Bellweather, shipwright of the Kith, has a skiff no one flies. Bring him 5 aether shards (the glowing crystals all over the sky) and talk to him.', target: function () { return AR.sites.brasswind.p.clone().add(new V3(16, 0, 5)); }, done: function () { return !!save.owned; }, oc: 40 },
    { title: 'THE GALE CIRCUIT', text: 'Ilka Thrane runs the gate course off the Gate Dock. Talk to her and fly all 13 sky gates.', target: function () { return AR.sites.gateDock.p; }, done: function () { return !!save.best; }, oc: 40 },
    { title: 'THE DRIFTING GARDEN', text: 'Mournbacks, the great garden-backed leviathans, drift on slow loops through the sky. Land on one and stand in its garden.', target: function () { var w = nearestWhale(); return w ? w.pos : null; }, done: function () { return !!save.f.whale; }, oc: 35 },
    { title: 'THE HIGH LIGHT', text: "The beacon on Cindral Spire, highest isle of the Ascendants, has been dark for a hundred years. Ride the great thermal north of Thornrest's sky, climb the Spire and relight it (E).", target: function () { return AR.sites.beacon.p; }, done: function () { return !!save.f.beacon; }, oc: 80 },
    { title: 'AETHERREACH', text: 'The sky is yours. Find every shard, attune every skypost, take gold on the Gale Circuit, and fit out the Thistledown.', target: function () { return null; }, done: function () { return false; }, oc: 0 }
  ];
  var UPGRADES = {
    sail: { who: 'gorrick', name: 'Storm-cloth sail', costs: [6, 10, 16], what: '+7 m/s top speed' },
    keel: { who: 'gorrick', name: 'Lodestone keel', costs: [5, 9], what: 'faster climb and dive' },
    tank: { who: 'gorrick', name: 'Aether reservoir', costs: [5, 9, 14], what: 'longer boost' },
    cloak: { who: 'tamsin', name: 'Drift-cloak weave', costs: [4, 8, 12], what: 'longer, faster glides' }
  };

  var CONTROLS = [
    ['General', [['Mouse', 'look around (click the world to capture the mouse)'], ['Esc / P', 'pause'], ['M', 'map + journal, fast travel between skyposts'], ['E', 'talk, use, light'], ['Mouse wheel', 'camera distance']]],
    ['On foot', [['W A S D', 'walk (camera-relative)'], ['Shift', 'run'], ['Space', 'jump · in the air: open / close the drift-cloak']]],
    ['Gliding', [['Mouse / A D', 'steer and bank'], ['W', 'nose down: trade height for speed'], ['S', 'flare: trade speed for height'], ['Shift', 'dive'], ['Q', 'aether surge: a burst of speed (uses cloak charge; thermals, wind rivers and wisps refill it)'], ['Space', 'close the cloak and drop']]],
    ['Thistledown (skiff)', [['F', 'board / leave (leave in mid-air and you fall: open your cloak!)'], ['W / S', 'throttle up / down'], ['Mouse', 'steer and pitch'], ['Space / C', 'lodestone lift up / down'], ['A / D', 'side-slip'], ['Shift', 'aether boost'], ['G', 'whistle: call the Thistledown to you']]]
  ];
  var controlsHTML = CONTROLS.map(function (g) { return '<h4 style="grid-column:1/-1;margin:.6em 0 .1em;opacity:.7">' + g[0] + '</h4>' + g[1].map(function (r) { return '<b>' + r[0] + '</b><span>' + r[1] + '</span>'; }).join(''); }).join('');

  /* AAA pass: GPU pollen and high-altitude ice motes that ride the island winds, plus camera motion blur when gliding
     or flying a skiff fast. All GPU; created during build so their shaders compile behind the loader. */
  var aaa = {};
  function aaaBuild(c) {
    build(c);
    if (K.Ambient) { aaa.pollen = K.Ambient({ type: 'pollen', count: 500, box: [50, 20, 50], scene: c.scene }); aaa.motes = K.Ambient({ type: 'dust', color: 0xdff0ff, count: 900, size: 0.04, box: [60, 30, 60], turb: 0.6, wind: 1.5, scene: c.scene }); }
  }
  function aaaUpdate(dt, t, c) {
    update(dt, t, c);
    var n = AR.U && AR.U.uNight ? AR.U.uNight.value : 0;
    if (K.Wind && AR.env) { K.Wind.dir = Math.atan2(AR.env.wind.z, AR.env.wind.x); K.Wind.strength = 0.4 + AR.env.storm * 1.5 + (AR.env.gale || 0); }
    if (aaa.pollen) { aaa.pollen.uniforms.uFade.value = (1 - n) * (1 - AR.env.storm); aaa.motes.uniforms.uFade.value = 0.5 + n * 0.5; }
    var sp = skiff.piloted ? Math.abs(skiff.speed) : (player.state === 'glide' ? player.glideSpeed : 0);
    if (c.stage.look) c.stage.look.motionBlur = Math.max(0, Math.min(0.5, (sp - 22) / 60));
  }
  ctx = K.start({
    id: 'aetherreach', name: 'AETHERREACH', root: '../../',
    stage: { fov: S.get('fov') || 70, near: 0.15, far: 9000, clear: 0x000000, shadows: true, bloom: { strength: 0.34, radius: 0.6, threshold: 1.0 }, grade: { uExposure: 1.0, uSat: 0.98, uContrast: 1.03, uLift: [0.004, 0.006, 0.012], uVignette: 0.22, uCA: 0.0007, uGrain: 0.012 } },
    controls: controlsHTML,
    onEscape: function () { if (introOpen) { closeIntro(); return true; } if (mapOpen) { toggleMap(false); return true; } return false; },
    build: aaaBuild, update: aaaUpdate, ready: ready
  });

  /* ---------------------------------------------------------------- build */
  function quality() { var g = S.get('gfx') || 'auto'; if (g === 'auto') g = ctx.stage.tier === 'low' ? 'low' : ctx.stage.tier === 'balanced' ? 'medium' : 'high'; return { low: 0.45, medium: 0.7, high: 1, ultra: 1.2 }[g] || 1; }
  function build(c) {
    ctx = c;
    save = K.save.get('ar', null) || {};
    save.q = save.q || 0; save.f = save.f || {}; save.shards = save.shards || {}; save.spent = save.spent || 0; save.posts = save.posts || {}; save.upg = save.upg || {}; save.isles = save.isles || {};
    AR.buildSky(c);
    AR.buildIsles(c.scene, quality());
    life = AR.buildLife(c.scene);
    mooredTick = AR.buildMoored(c.scene);
    AR.buildWisps(c.scene);
    player = AR.Player(c.scene); skiff = AR.Skiff(c.scene);
    player.upgGlide = save.upg.cloak || 0;
    skiff.upg = { sail: save.upg.sail || 0, keel: save.upg.keel || 0, tank: save.upg.tank || 0 };
    AR.shards.forEach(function (s) { if (save.shards[s.id]) s.taken = true; });
    AR.skyposts.forEach(function (sp) { setPostLit(sp, !!save.posts[sp.id]); });
    // where things start
    var sd = AR.sites.shipDock;
    if (save.owned && save.skiff) skiff.place(new V3(save.skiff[0], save.skiff[1], save.skiff[2]), save.skiff[3]);
    else skiff.place(sd.p.clone().add(new V3(Math.sin(sd.yaw) * 5, 0.9, -Math.cos(sd.yaw) * 5)).add(new V3(Math.cos(sd.yaw) * -6, 0, Math.sin(sd.yaw) * -6)), sd.yaw + PI / 2);
    if (save.pos) { player.place(new V3(save.pos[0], save.pos[1], save.pos[2]), save.pos[3]); if (save.piloting && save.owned) board(true); }
    else { var st = AR.isle('halcyon').local(6, 22); player.place(st, PI); cam.yaw = PI - 0.4; }
    if (save.tod != null) AR.env.tod = save.tod;
    if (save.f.beacon) setBeacon(true);
    player.onLand = onLand; player.onGlide = function () { if (!save.f.firstGlide) { save.f.firstGlide = true; ctx.hud.toast('Drift-cloak open. <b>W</b> dive for speed · <b>S</b> flare to climb'); } };
    player.onBump = function () { cam.shake = 0.5; };
    skiff.onBump = function (s) { cam.shake = Math.min(1, s / 25); };
    // particles: sparks/glints (additive), mist + steam (soft), speed streaks
    fx.glow = K.Particles(c.scene, 900, { normal: false });
    fx.soft = K.Particles(c.scene, 900, { normal: true });
    // ribbon trails: cloak wingtips (warm) and the Thistledown's wingtips (aether blue)
    fx.cloakTr = [AR.Trail(c.scene, 40, 0.07, 0xffe6b8), AR.Trail(c.scene, 40, 0.07, 0xffe6b8)];
    fx.skiffTr = [AR.Trail(c.scene, 48, 0.12, 0xa8ecff), AR.Trail(c.scene, 48, 0.12, 0xa8ecff)];
    save.wisps = save.wisps || 0;
    player.onSurge = function (empty) { if (empty) { ctx.hud.toast('Cloak charge low: ride a thermal, a wind river or a wisp'); return; } cam.shake = Math.max(cam.shake, 0.25); cam.kick = 1; for (var k = 0; k < 24; k++) fx.glow.spawn(player.pos.x, player.pos.y + 0.8, player.pos.z, -player.vel.x * 0.2 + (Math.random() - 0.5) * 4, -player.vel.y * 0.2 + (Math.random() - 0.5) * 4, -player.vel.z * 0.2 + (Math.random() - 0.5) * 4, 0xffd890, 0.7, 0.35, 0, 1.5); if (!save.f.surged) { save.f.surged = true; ctx.hud.toast('<b>Aether surge</b>: thermals, wind rivers and wisps recharge the cloak'); } };
    // HUD
    bars.a = c.hud.bar('a', 'AETHER', '#7fe6ff'); bars.a.show(false);
    bars.c = c.hud.bar('c', 'CLOAK', '#ffd27a'); bars.c.show(false);
    c.hud.compass(true);
    var w = document.createElement('div'); w.id = 'ar-hud';
    w.innerHTML = '<div id="ar-alt"><small>ALTITUDE</small><b>0</b><em>m</em><div class="ar-ladder"><i></i></div><span class="spd"></span></div>' +
      '<div id="ar-mode"><b></b><small></small></div>' +
      '<div id="ar-stats"><span class="sh"><i></i><b>0</b> shards</span><span class="wx"></span><span class="tm"></span></div>' +
      '<div id="ar-race"><small>GALE CIRCUIT</small><b>0.0</b><span></span></div>' +
      '<div id="ar-labels"></div><div id="ar-warn"></div><div id="ar-chain"><small>WISP CHAIN</small><b></b></div>';
    document.body.appendChild(w);
    ['alt', 'mode', 'stats', 'race', 'labels', 'warn', 'chain'].forEach(function (k) { ui[k] = document.getElementById('ar-' + k); });
    overlay = document.createElement('div'); overlay.id = 'ar-overlay'; document.body.appendChild(overlay);
    overlay.addEventListener('click', onOverlayClick);
    c.stage.renderer.domElement.addEventListener('wheel', function (e) { cam.zoom = U.clamp(cam.zoom + Math.sign(e.deltaY) * 0.1, 0.5, 2.4); }, { passive: true });
    // ambience
    amb.wind = K.audio.loop({ freq: 500, type: 'bandpass', q: 0.6, lfo: 0.09, vol: 0.5 });
    amb.rush = K.audio.loop({ freq: 1400, type: 'highpass', vol: 0.4 });
    amb.rain = K.audio.loop({ freq: 2400, type: 'highpass', vol: 0.35 });
    amb.falls = K.audio.loop({ freq: 900, type: 'lowpass', vol: 0.4 });
    engine = K.audio.engine({ base: 34, range: 60, vol: 0.04, type: 'triangle' });
    AR.onWeather = function (id) { if (ctx.hud) ctx.hud.toast({ CLEAR: 'The sky clears', DRIFT: 'Cloud-drift rolls in', GALE: '<b>Gale</b>: strong winds push everything that flies', TEMPEST: '<b>Tempest</b>: lightning in the cloud sea' }[id]); };
    if (save.wx) AR.setWeather(save.wx, true); else AR.setWeather('CLEAR', true);
    window.ARDBG = { AR: AR, player: player, skiff: skiff, life: life, cam: cam, save: save, ctx: c, board: board, leave: leave, travel: travel, quests: QUESTS, talk: talk, toggleMap: toggleMap, startRace: startRace, lightBeacon: lightBeacon, finishRace: function () { raceState.i = AR.gates.length; finishRace(); }, checkQuests: checkQuests };
    setInterval(persist, 5000); window.addEventListener('beforeunload', persist);
  }
  function persist() {
    if (!save) return;
    save.tod = AR.env.tod; save.wx = AR.env.weather;
    var p = player.state === 'walk' && player.ground && player.ground.kind !== 'mover' ? player.pos : player.lastSafe;
    save.pos = [p.x, p.y + 0.2, p.z, player.yaw]; save.piloting = skiff.piloted;
    if (save.owned) save.skiff = [skiff.pos.x, skiff.pos.y, skiff.pos.z, skiff.yaw];
    if (skiff.piloted) save.pos = [skiff.pos.x, skiff.pos.y + 1, skiff.pos.z, skiff.yaw];
    K.save.set('ar', save);
  }

  /* ---------------------------------------------------------------- intro / controls popup */
  function ready(c) {
    openIntro();
  }
  function openIntro() {
    introOpen = true; ctx.setUI(true);
    overlay.className = 'on intro';
    overlay.innerHTML = '<div class="ar-card ar-intro"><div class="ar-kick">OASIS ORIGINAL · SKY WORLD</div><h1>AETHERREACH</h1>' +
      '<p class="ar-lede">A thousand isles drift above an endless sea of cloud. The Vellani farm the windward slopes, the Kith of Orrow build ships that sail on lodestone, and far above them all the Ascendants left a beacon that went dark a hundred years ago.<br>You are a <b>Windwright</b>: one of the few who can fly on a drift-cloak.</p>' +
      '<div class="ar-controls k-controls">' + controlsHTML + '</div>' +
      '<div class="ar-row"><button class="ar-btn hi" data-a="begin">' + (save.q > 0 ? 'CONTINUE' : 'BEGIN') + '</button><span class="ar-tip">Press <kbd>Enter</kbd> to start · controls are also in the pause menu</span></div></div>';
  }
  function closeIntro() {
    if (!introOpen) return; introOpen = false; overlay.className = ''; overlay.innerHTML = ''; ctx.setUI(false);
    K.audio.ensure(); K.audio.success();
    ctx.hud.center(AR.isle('halcyon') && player.pos.distanceTo(AR.sites.halcyon.p) < 220 ? 'the windward isles' : 'AETHERREACH', nearName() || 'AETHERREACH', 3600);
    setTimeout(showQuest, 3800);
    if (!save.f.tips) {
      save.f.tips = true;
      var tips = ['<kbd>WASD</kbd> walk · <kbd>Shift</kbd> run · <kbd>Space</kbd> jump', 'Jump off any edge and press <kbd>Space</kbd> again to open your drift-cloak', 'Glowing crystals are <b>aether shards</b>. Collect them: shipwrights and weavers trade in them', '<kbd>M</kbd> map and journal · <kbd>E</kbd> talk'];
      tips.forEach(function (tp, i) { setTimeout(function () { ctx.hud.hint(tp); }, 4500 + i * 5200); });
      setTimeout(function () { ctx.hud.hint(null); }, 4500 + tips.length * 5200);
    }
  }
  window.addEventListener('keydown', function (e) { if (introOpen && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); closeIntro(); } });
  function onOverlayClick(e) {
    var b = e.target.closest('[data-a]'); if (!b) return; K.audio.ui();
    var a = b.dataset.a;
    if (a === 'begin') closeIntro();
    if (a === 'close') toggleMap(false);
    if (a === 'travel') { toggleMap(false); travel(b.dataset.id); }
  }

  /* ---------------------------------------------------------------- quests */
  function showQuest() { var q = QUESTS[Math.min(save.q, QUESTS.length - 1)]; ctx.hud.objective(q.title, q.text); }
  function checkQuests() {
    var q = QUESTS[save.q]; if (!q || !q.done()) return;
    if (q.oc) K.oc.earn(q.oc, 'AETHERREACH: ' + q.title, 'q-' + save.q);
    K.audio.success(); ctx.hud.center('chapter complete', q.title, 3000);
    save.q++;
    // skip chapters already done out of order
    while (QUESTS[save.q] && QUESTS[save.q].done() && save.q < QUESTS.length - 1) { var q2 = QUESTS[save.q]; if (q2.oc) K.oc.earn(q2.oc, 'AETHERREACH: ' + q2.title, 'q-' + save.q); save.q++; }
    setTimeout(showQuest, 3200); persist();
  }
  function questTarget() { var q = QUESTS[Math.min(save.q, QUESTS.length - 1)]; return q.target ? q.target() : null; }

  /* ---------------------------------------------------------------- dialogue */
  function shardsHave() { return Object.keys(save.shards).length - save.spent; }
  function talk(n) {
    var id = n.id, P = n.person; P.pose = 'talk'; P.yaw = Math.atan2(player.pos.x - P.pos.x, player.pos.z - P.pos.z);
    var say = function (line) { K.audio.voice(n.seed, line, { pitch: n.culture === 'kith' ? 95 : 160 }); };
    var done = function () { ctx.setUI(false); P.pose = 'idle'; };
    ctx.setUI(true);
    if (id === 'saffi') {
      var first = !save.f.metSaffi, line = first
        ? 'So the wind brought you after all. A Windwright, with a real drift-cloak on your shoulders. We have not seen one in Halcyon for a long age. The High Light on Cindral Spire went dark a hundred years ago, and the sky has been restless ever since. Learn to fly, child. Start with the Leap, east of the plaza.'
        : save.f.beacon ? 'The High Light burns again. Listen: even the gales sound kinder. Thank you, Windwright.' : 'The Leap is east of the plaza. Off the edge, then open your cloak. Trust the cloak. The air will hold you.';
      say(line);
      ctx.hud.choices('Elder Saffi Vey', line, [{ label: first ? 'I will. Where do I start?' : 'About the High Light…' }, { label: 'Goodbye' }], function (i) {
        save.f.metSaffi = true; done();
        if (i === 0 && !first) ctx.hud.say('Elder Saffi Vey', 'The Ascendants built the Spire above every isle. Ride the great thermal near Thornrest and you might reach it. Ammon the scholar camps there.', 6000);
      });
    } else if (id === 'tamsin') {
      var lv = save.upg.cloak || 0, cost = UPGRADES.cloak.costs[lv];
      var l2 = 'Your cloak is good Vellani weave, but loose. Give me aether shards and I will thread them in: it will hold more air. Then take the Long Breath off our east rim. It will carry you to the Kith.';
      say(l2);
      var opts = cost ? [{ label: 'Weave the cloak (' + cost + ' shards · you have ' + shardsHave() + ')' }] : [];
      opts.push({ label: 'Goodbye' });
      ctx.hud.choices('Tamsin Orle · weaver', l2, opts, function (i) { done(); if (cost && i === 0) buyUpgrade('cloak'); });
    } else if (id === 'gorrick') {
      if (!save.owned) {
        var l3 = "A Windwright! Good. See her, by the dock? The Thistledown. Lodestone keel, storm-cloth sail, wings off a Vellani racer. Nobody's flown her in years, she wants a pilot. Bring me 5 aether shards for her keel and she's yours.";
        say(l3);
        ctx.hud.choices('Gorrick Bellweather · shipwright', l3, [{ label: shardsHave() >= 5 ? 'Here are 5 shards. Fit her out.' : 'I have ' + shardsHave() + ' shards. I will find more.' }, { label: 'Goodbye' }], function (i) {
          done();
          if (i === 0 && shardsHave() >= 5) { save.spent += 5; save.owned = true; K.audio.success(); ctx.hud.center('yours now', 'THE THISTLEDOWN', 3200); ctx.hud.toast('Board her with <b>F</b> · <b>G</b> whistles her to you anywhere'); checkQuests(); persist(); }
        });
      } else {
        var l4 = "How's she flying? Bring shards and I'll tune her.";
        say(l4);
        var keys = ['sail', 'keel', 'tank'], opts2 = keys.map(function (k) { var u = UPGRADES[k], lvl = skiff.upg[k] || 0, c2 = u.costs[lvl]; return { label: c2 ? u.name + ' Lv ' + (lvl + 1) + ': ' + u.what + ' (' + c2 + ' shards)' : u.name + ' · fully tuned', k: k, cost: c2 }; });
        opts2.push({ label: 'Goodbye (you have ' + shardsHave() + ' shards)' });
        ctx.hud.choices('Gorrick Bellweather · shipwright', l4, opts2, function (i) { done(); if (i >= 0 && i < 3 && opts2[i].cost) buyUpgrade(opts2[i].k); });
      }
    } else if (id === 'ilka') {
      var l5 = save.best ? 'Back for more? Your best is ' + save.best.toFixed(1) + ' s. Gold is under ' + medals().gold.toFixed(0) + '.' : "Thirteen gates, from here through the orchard, up the thermal, past Quietfall and home on the Long Breath. Skiff or cloak, I don't care. Gold is under " + medals().gold.toFixed(0) + ' seconds.';
      say(l5);
      ctx.hud.choices('Ilka Thrane · gate runner', l5, [{ label: 'Run the Gale Circuit' }, { label: 'Not now' }], function (i) { done(); if (i === 0) startRace(); });
    } else if (id === 'ammon') {
      var l6 = save.f.beacon ? 'You lit it! I watched it catch from here. A hundred years of notes, and you simply flew up there.' : "The Spire's beacon drew the Long Breath and the Westward Reel into their courses. Since it went dark the winds wander and the tempests come more often. North of here a great thermal climbs almost to Cindral itself. Ride it, then the stairs.";
      say(l6); ctx.hud.choices('Ammon Vale · scholar', l6, [{ label: 'Thank you' }], done);
    } else {
      var LINES = {
        dov: ['Saffron cloth, wind-chimes, orchard plums! No? A Windwright needs nothing, I suppose.', 'Gales come on fast out here. If the banners snap flat, get low.'],
        pell: ["You're going to jump off the Leap? Everybody says you just open the cloak. I'm not allowed yet.", 'I saw a Mournback once, right under the Leap. It had trees on it!'],
        brother: ['Quietfall is a place for listening. Hear the falls? They never reach anything. They just become cloud.'],
        mira: ['Fish? No, skyfry. They swim in the Hollowmere at dusk. Best eating in the Reach.']
      };
      var ls = LINES[id] || ['Fair winds, Windwright.'], l7 = ls[Math.floor(Math.random() * ls.length)];
      say(l7); ctx.hud.choices(n.name, l7, [{ label: 'Fair winds' }], done);
    }
  }
  function buyUpgrade(k) {
    var u = UPGRADES[k], lvl = k === 'cloak' ? (save.upg.cloak || 0) : (skiff.upg[k] || 0), cost = u.costs[lvl];
    if (!cost) return;
    if (shardsHave() < cost) { ctx.hud.toast('Not enough shards: need <b>' + cost + '</b>, you have ' + shardsHave()); return; }
    save.spent += cost; lvl++; save.upg[k] = lvl;
    if (k === 'cloak') player.upgGlide = lvl; else skiff.upg[k] = lvl;
    K.audio.success(); ctx.hud.toast('<b>' + u.name + '</b> Lv ' + lvl + ': ' + u.what);
    K.oc.earn(5, 'AETHERREACH: ' + u.name + ' Lv ' + lvl, 'upg-' + k + '-' + lvl); persist();
  }

  /* ---------------------------------------------------------------- skiff: board / leave / summon */
  function board(silent) {
    if (skiff.piloted || !save.owned) return;
    skiff.piloted = true; player.seated = true; skiff.summonTo = null;
    bars.a.show(true); cam.zoom = Math.max(cam.zoom, 1);
    if (!silent) { ctx.hud.toast('Aboard the <b>Thistledown</b> · <b>W</b> throttle'); K.audio.tone(392, 0.15, { type: 'triangle', vol: 0.05 }); K.audio.tone(587, 0.2, { type: 'triangle', vol: 0.05, delay: 0.08 }); }
    if (!save.f.flewSkiff) { save.f.flewSkiff = true; ctx.hud.hint('<kbd>W</kbd>/<kbd>S</kbd> throttle · mouse steers · <kbd>Space</kbd>/<kbd>C</kbd> lift · <kbd>Shift</kbd> boost · <kbd>F</kbd> leave'); setTimeout(function () { ctx.hud.hint(null); }, 9000); }
  }
  function leave() {
    if (!skiff.piloted) return;
    skiff.piloted = false; player.seated = false; bars.a.show(false);
    var side = tmp.set(-Math.cos(skiff.yaw), 0, Math.sin(skiff.yaw)).multiplyScalar(2.4);
    player.pos.copy(skiff.pos).add(side); player.pos.y += 0.6; player.yaw = skiff.yaw;
    var g = AR.ground(player.pos.x, player.pos.y + 1, player.pos.z, 1.5);
    if (g.y > -1e8 && player.pos.y - g.y < 3) { player.pos.y = g.y; player.state = 'walk'; }
    else { player.state = 'air'; player.airT = 0; player.vel.copy(skiff.vel).multiplyScalar(0.8); ctx.hud.toast('Over the side! <b>Space</b> opens the cloak'); }
  }
  function whistle() {
    if (!save.owned || skiff.piloted) return;
    var d = skiff.pos.distanceTo(player.pos);
    K.audio.tone(1568, 0.18, { type: 'sine', vol: 0.06 }); K.audio.tone(2093, 0.25, { type: 'sine', vol: 0.06, delay: 0.16 });
    if (d < 8) return;
    if (d > 2200) { ctx.hud.toast('Too far for the Thistledown to hear'); return; }
    var off = tmp.set(Math.sin(player.yaw + 1.2), 0, Math.cos(player.yaw + 1.2)).multiplyScalar(5);
    skiff.summonTo = player.pos.clone().add(off); skiff.summonTo.y = Math.max(player.pos.y + (player.state === 'walk' ? 1.4 : -2), 40);
    ctx.hud.toast('The Thistledown is on her way');
  }

  /* ---------------------------------------------------------------- shards, skyposts, sites */
  function collectShards(p, rad) {
    for (var i = 0; i < AR.shards.length; i++) {
      var s = AR.shards[i]; if (s.taken) continue;
      var dx = s.p.x - p.x, dy = s.p.y - p.y, dz = s.p.z - p.z; if (dx * dx + dy * dy + dz * dz > rad * rad) continue;
      s.taken = true; save.shards[s.id] = 1;
      var n = Object.keys(save.shards).length;
      K.audio.tone(1318, 0.3, { type: 'triangle', vol: 0.07 }); K.audio.tone(1976, 0.4, { type: 'sine', vol: 0.05, delay: 0.07 });
      for (var k = 0; k < 28; k++) fx.glow.spawn(s.p.x, s.p.y, s.p.z, (Math.random() - 0.5) * 8, Math.random() * 6, (Math.random() - 0.5) * 8, k % 2 ? 0x9ff2ff : 0xc8a0ff, 0.9 + Math.random() * 0.6, 0.4 + Math.random() * 0.4, -1, 2);
      ctx.hud.toast('Aether shard · <b>' + n + '</b> / ' + AR.shards.length);
      [[10, 15], [25, 25], [50, 40], [75, 50]].forEach(function (m) { if (n === m[0]) K.oc.earn(m[1], 'AETHERREACH: ' + m[0] + ' aether shards', 'shards-' + m[0]); });
      if (n === AR.shards.length) { K.oc.earn(100, 'AETHERREACH: every aether shard', 'shards-all'); ctx.hud.center('every last one', 'ALL SHARDS', 3500); }
    }
  }
  function setPostLit(sp, on) { sp.crystal.material = on ? AR.mats.glass : postDim(); sp.lit = on; }
  var dimMat = null; function postDim() { return dimMat || (dimMat = AR.material({ rough: 0.2, glow: 0.4, detail: 0 })); }
  function checkPosts() {
    AR.skyposts.forEach(function (sp) {
      if (save.posts[sp.id]) return;
      if (player.pos.distanceTo(sp.p) < 6) {
        save.posts[sp.id] = 1; setPostLit(sp, true); K.audio.success();
        ctx.hud.toast('Skypost attuned: <b>' + postName(sp.id) + '</b> · fast travel from the map (M)');
        K.oc.earn(6, 'AETHERREACH: skypost ' + postName(sp.id), 'skypost-' + sp.id);
        for (var k = 0; k < 40; k++) fx.glow.spawn(sp.p.x, sp.p.y + 5, sp.p.z, (Math.random() - 0.5) * 6, Math.random() * 5, (Math.random() - 0.5) * 6, 0x9ff2ff, 1.2, 0.5, -1, 1.5);
      }
    });
  }
  function postName(id) { return { halcyon: 'Halcyon Moor', quietfall: 'Quietfall', brasswind: 'Brasswind Roost', thornrest: 'Thornrest', hollowmere: 'Hollowmere', cindral: 'Cindral Spire' }[id] || id; }
  function travel(id) {
    var sp = AR.skyposts.filter(function (s) { return s.id === id; })[0]; if (!sp || !save.posts[id]) return;
    ctx.hud.fade(1);
    setTimeout(function () {
      if (skiff.piloted) leave();
      player.place(sp.p.clone().add(new V3(3, 0.2, 3)), 0);
      var g = AR.ground(player.pos.x, player.pos.y + 2, player.pos.z, 2); if (g.y > -1e8) player.pos.y = g.y;
      if (save.owned) skiff.place(player.pos.clone().add(new V3(-6, 1.5, 4)), 0);
      ctx.hud.fade(0); ctx.hud.center('skypost', postName(id), 2400);
    }, 450);
  }
  function nearName() { var I = currentIsle(); return I && I.name; }
  function currentIsle() { var p = skiff.piloted ? skiff.pos : player.pos; for (var i = 0; i < AR.isles.length; i++) { var I = AR.isles[i]; if (I.inside(p.x, p.z, 1.05) && p.y > I.y - 10 && p.y < I.y + 120) return I; } return null; }
  function onLand(gr, impact) {
    if (impact > 5) { var n = Math.min(26, 6 + impact * 1.2) | 0, P0 = player.pos; for (var k = 0; k < n; k++) { var a = Math.random() * PI * 2, v = 1.5 + Math.random() * 2.5; fx.soft.spawn(P0.x + Math.cos(a) * 0.4, P0.y + 0.15, P0.z + Math.sin(a) * 0.4, Math.cos(a) * v, 0.4 + Math.random() * 0.8, Math.sin(a) * v, gr.kind === 'isle' ? 0xcbbd9e : 0xe0d8c8, 0.9 + Math.random() * 0.6, 0.5 + Math.random() * 0.5, 0.6, 2.2); } if (impact > 14) cam.shake = Math.max(cam.shake, 0.3); }
    if (gr.kind === 'mover' && !save.f.whale) { save.f.whale = true; ctx.hud.center('on the back of a', 'MOURNBACK', 3000); K.oc.earn(10, 'AETHERREACH: rode a Mournback', 'mournback'); }
    var I = gr.isle; if (!I) return;
    if (/^orchard/.test(I.id)) save.f.orchard = true;
    if (I.id === 'quietfall') save.f.quietfall = true;
    if (I.id === 'brasswind') save.f.brasswind = true;
  }
  function discover() {
    var I = currentIsle(); if (I === lastIsle) return; lastIsle = I; if (!I || !I.name) return;
    var key = I.name.toLowerCase().replace(/[^a-z]+/g, '-');
    if (!save.isles[key]) { save.isles[key] = 1; ctx.hud.center('discovered', I.name, 2800); K.oc.earn(8, 'AETHERREACH: discovered ' + I.name, 'isle-' + key); }
  }

  /* ---------------------------------------------------------------- the High Light */
  var beaconFx = null;
  function setBeacon(on) {
    if (!on || beaconFx) return;
    var b = AR.sites.beacon.p, g = new THREE.Group(); g.position.copy(b);
    var flame = new THREE.Mesh(AR.lathe([[0, 0], [1.2, 0.8], [1.0, 2.6], [0, 4.8]], 8), new THREE.MeshBasicMaterial({ color: 0x9ff2ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); g.add(flame);
    var core = new THREE.Mesh(new THREE.IcosahedronBufferGeometry(1.1, 1), AR.mats.glass); core.position.y = 1.6; g.add(core);
    var beam = new THREE.Mesh(new THREE.CylinderBufferGeometry(0.6, 3.5, 900, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.y = 452; g.add(beam);
    ctx.scene.add(g); beaconFx = { g: g, flame: flame, core: core };
  }

  /* ---------------------------------------------------------------- the Gale Circuit */
  function courseLen() { var L = 0; for (var i = 1; i < AR.gates.length; i++) L += AR.gates[i].p.distanceTo(AR.gates[i - 1].p); return L + (AR.sites.gateDock ? AR.sites.gateDock.p.distanceTo(AR.gates[0].p) : 0); }
  function medals() { var L = courseLen(); return { gold: L / 40, silver: L / 31, bronze: L / 24 }; }
  function startRace() {
    raceState = { i: 0, t: -3, count: 3 };
    AR.gates.forEach(function (g, i) { g.g.visible = true; g.mat.color.set(i === 0 ? 0x9ff2ff : 0x445566); g.mat.opacity = i === 0 ? 0.95 : 0.4; });
    ui.race.classList.add('on'); ctx.hud.center('get ready', '3', 900); K.audio.tone(660, 0.2, { type: 'square', vol: 0.05 });
  }
  function updateRace(dt) {
    if (!raceState) return;
    var R = raceState, p = skiff.piloted ? skiff.pos : player.pos;
    R.t += dt;
    if (R.t < 0) { var c = Math.ceil(-R.t); if (c !== R.count) { R.count = c; ctx.hud.center('get ready', String(c), 900); K.audio.tone(660, 0.2, { type: 'square', vol: 0.05 }); } }
    else if (!R.go) { R.go = true; ctx.hud.center('', 'GO!', 900); K.audio.tone(1320, 0.4, { type: 'square', vol: 0.06 }); }
    ui.race.querySelector('b').textContent = Math.max(0, R.t).toFixed(1);
    ui.race.querySelector('span').textContent = 'gate ' + Math.min(R.i + 1, AR.gates.length) + ' / ' + AR.gates.length;
    if (R.t < 0) return;
    var G = AR.gates[R.i];
    if (G && p.distanceTo(G.p) < 9.5) {
      G.g.visible = false; R.i++; K.audio.tone(880 + R.i * 40, 0.25, { type: 'triangle', vol: 0.07 });
      for (var k = 0; k < 30; k++) fx.glow.spawn(G.p.x + (Math.random() - 0.5) * 14, G.p.y + (Math.random() - 0.5) * 14, G.p.z + (Math.random() - 0.5) * 14, 0, 0, 0, 0x9ff2ff, 0.8, 0.6, 0, 1);
      var nx = AR.gates[R.i]; if (nx) { nx.mat.color.set(0x9ff2ff); nx.mat.opacity = 0.95; }
      if (R.i >= AR.gates.length) finishRace();
    }
    if (R.t > 400) { endRace(); ctx.hud.toast('The Gale Circuit timed out'); }
  }
  function finishRace() {
    var t = raceState.t, M = medals(), medal = t < M.gold ? 'gold' : t < M.silver ? 'silver' : t < M.bronze ? 'bronze' : null;
    var pb = !save.best || t < save.best; if (pb) save.best = t;
    endRace(); K.audio.success();
    ctx.hud.center(medal ? medal + ' time' + (pb ? ' · personal best' : '') : 'finished', t.toFixed(1) + ' s', 4200);
    if (medal) { K.oc.earn(20, 'AETHERREACH: Gale Circuit bronze', 'gate-bronze'); if (medal !== 'bronze') K.oc.earn(30, 'AETHERREACH: Gale Circuit silver', 'gate-silver'); if (medal === 'gold') K.oc.earn(50, 'AETHERREACH: Gale Circuit gold', 'gate-gold'); }
    persist();
  }
  function endRace() { raceState = null; ui.race.classList.remove('on'); AR.gates.forEach(function (g) { g.g.visible = false; }); }

  /* ---------------------------------------------------------------- map + journal */
  function toggleMap(on) {
    mapOpen = on == null ? !mapOpen : on;
    if (!mapOpen) { overlay.className = ''; overlay.innerHTML = ''; ctx.setUI(false); return; }
    ctx.setUI(true); overlay.className = 'on map';
    var qn = QUESTS[Math.min(save.q, QUESTS.length - 1)], M = medals();
    var posts = AR.skyposts.map(function (sp) { return '<button class="ar-post' + (save.posts[sp.id] ? '' : ' off') + '" data-a="' + (save.posts[sp.id] ? 'travel' : '') + '" data-id="' + sp.id + '">' + postName(sp.id) + (save.posts[sp.id] ? '' : ' · not attuned') + '</button>'; }).join('');
    var up = ['cloak', 'sail', 'keel', 'tank'].map(function (k) { var u = UPGRADES[k], lv = k === 'cloak' ? (save.upg.cloak || 0) : (skiff.upg[k] || 0); return '<div class="ar-up"><span>' + u.name + '</span><b>' + '●'.repeat(lv) + '<i>' + '○'.repeat(u.costs.length - lv) + '</i></b></div>'; }).join('');
    overlay.innerHTML = '<div class="ar-card ar-map"><div class="ar-mapwrap"><canvas width="900" height="900"></canvas></div><div class="ar-side">' +
      '<div class="ar-kick">JOURNAL</div><h3>' + qn.title + '</h3><p>' + qn.text + '</p>' +
      '<div class="ar-facts"><div><b>' + Object.keys(save.shards).length + '</b>/ ' + AR.shards.length + ' shards found</div><div><b>' + shardsHave() + '</b> shards to spend</div><div><b>' + Object.keys(save.isles).length + '</b> isles discovered</div><div><b>' + (save.best ? save.best.toFixed(1) + ' s' : '–') + '</b>Gale Circuit best (gold &lt; ' + M.gold.toFixed(0) + ' s)</div></div>' +
      '<h4>Skyposts · fast travel</h4><div class="ar-posts">' + posts + '</div><h4>Upgrades</h4>' + up +
      '<button class="ar-btn" data-a="close">CLOSE (M)</button></div></div>';
    drawMap(overlay.querySelector('canvas'));
  }
  var BIOCOL = { vellani: '#7fae55', meadow: '#86b55a', grove: '#4f8f48', kith: '#a59a5a', crystal: '#9c94c8', ruin: '#cbbf86', rock: '#8d8a7c' };
  function drawMap(cv) {
    var g = cv.getContext('2d'), W = cv.width, sc = W / 3400, ox = W / 2, oz = W / 2;
    var X = function (x) { return ox + x * sc; }, Z = function (z) { return oz + z * sc; };
    var bg = g.createRadialGradient(W / 2, W / 2, 50, W / 2, W / 2, W * 0.7); bg.addColorStop(0, '#dfe9f3'); bg.addColorStop(1, '#9fb6cf'); g.fillStyle = bg; g.fillRect(0, 0, W, W);
    for (var i = 0; i < 400; i++) { g.fillStyle = 'rgba(255,255,255,' + (0.05 + Math.random() * 0.08) + ')'; g.beginPath(); g.arc(Math.random() * W, Math.random() * W, 10 + Math.random() * 40, 0, 7); g.fill(); }
    // wind rivers + thermals
    g.lineWidth = 6; g.strokeStyle = 'rgba(90,200,255,.35)'; g.setLineDash([12, 10]);
    AR.rivers.forEach(function (R) { g.beginPath(); R.s.forEach(function (s, k) { if (k === 0) g.moveTo(X(s.p.x), Z(s.p.z)); else g.lineTo(X(s.p.x), Z(s.p.z)); }); g.stroke(); });
    g.setLineDash([]);
    AR.thermals.forEach(function (t) { g.strokeStyle = 'rgba(255,200,90,.7)'; g.lineWidth = 2; g.beginPath(); g.arc(X(t.x), Z(t.z), t.r * sc + 3, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,200,90,.85)'; g.font = '600 13px Space Grotesk, sans-serif'; g.fillText('↑', X(t.x) - 4, Z(t.z) + 5); });
    // isles, lower ones drawn first
    AR.isles.slice().sort(function (a, b) { return a.y - b.y; }).forEach(function (I) {
      g.beginPath(); for (var k = 0; k <= 48; k++) { var a = k / 48 * PI * 2, R = I.edgeR(a); var x = X(I.x + Math.cos(a) * R), z = Z(I.z + Math.sin(a) * R); if (k) g.lineTo(x, z); else g.moveTo(x, z); }
      g.closePath(); g.fillStyle = 'rgba(40,50,70,.25)'; g.save(); g.translate(4, 6); g.fill(); g.restore();
      var shade = 0.75 + (I.y - 150) / 900; g.fillStyle = BIOCOL[I.biome] || '#8a9'; g.globalAlpha = Math.min(1, shade); g.fill(); g.globalAlpha = 1; g.strokeStyle = 'rgba(60,50,40,.5)'; g.lineWidth = 1.5; g.stroke();
    });
    // labels
    var drawn = {};
    AR.isles.forEach(function (I) { if (!I.name || drawn[I.name]) return; drawn[I.name] = 1; var known = save.isles[I.name.toLowerCase().replace(/[^a-z]+/g, '-')]; g.font = '700 15px Space Grotesk, sans-serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText(known ? I.name : '?', X(I.x), Z(I.z) - I.r * sc - 8 + 1); g.fillStyle = known ? '#1d2a3c' : '#5a6a7c'; g.fillText(known ? I.name : '?', X(I.x), Z(I.z) - I.r * sc - 8); g.font = '500 11px Space Grotesk, sans-serif'; if (known) g.fillText(Math.round(I.y) + ' m', X(I.x), Z(I.z) - I.r * sc + 6); });
    // wind wisps
    g.strokeStyle = 'rgba(120,220,255,.8)'; g.lineWidth = 1.5; AR.wisps.forEach(function (w) { g.beginPath(); g.arc(X(w.p.x), Z(w.p.z), 2.5, 0, 7); g.stroke(); });
    // skyposts
    AR.skyposts.forEach(function (sp) { g.fillStyle = save.posts[sp.id] ? '#3fd0ff' : '#7a8a9a'; g.beginPath(); g.moveTo(X(sp.p.x), Z(sp.p.z) - 8); g.lineTo(X(sp.p.x) + 6, Z(sp.p.z)); g.lineTo(X(sp.p.x), Z(sp.p.z) + 8); g.lineTo(X(sp.p.x) - 6, Z(sp.p.z)); g.fill(); });
    // mournbacks
    life.whales.forEach(function (w) { g.fillStyle = '#4a5a72'; g.beginPath(); g.ellipse(X(w.pos.x), Z(w.pos.z), 9, 4, -w.yaw + PI / 2, 0, 7); g.fill(); });
    // quest target
    var qt = questTarget(); if (qt) { g.fillStyle = '#ffb547'; g.strokeStyle = '#7a4a00'; g.lineWidth = 2; star(g, X(qt.x), Z(qt.z), 11); }
    // skiff + player
    if (save.owned && !skiff.piloted) { g.fillStyle = '#d9a441'; g.beginPath(); g.arc(X(skiff.pos.x), Z(skiff.pos.z), 5, 0, 7); g.fill(); }
    var pp = skiff.piloted ? skiff.pos : player.pos, py = skiff.piloted ? skiff.yaw : player.yaw;
    g.save(); g.translate(X(pp.x), Z(pp.z)); g.rotate(-py + PI); g.fillStyle = '#fff'; g.strokeStyle = '#c2643a'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -12); g.lineTo(8, 9); g.lineTo(0, 4); g.lineTo(-8, 9); g.closePath(); g.stroke(); g.fill(); g.restore();
    g.fillStyle = 'rgba(20,30,45,.7)'; g.font = '600 12px Space Grotesk, sans-serif'; g.textAlign = 'left'; g.fillText('N ↑   ·   dashed: wind rivers   ·   ↑ thermals   ·   ◆ skyposts   ·   ○ wind wisps   ·   ★ objective', 14, W - 14);
  }
  function star(g, x, y, r) { g.beginPath(); for (var i = 0; i < 10; i++) { var a = i / 10 * PI * 2 - PI / 2, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); g.stroke(); }
  function nearestWhale() { var best = null, bd = 1e9, p = player.pos; life.whales.forEach(function (w) { var d = w.pos.distanceTo(p); if (d < bd) { bd = d; best = w; } }); return best; }

  /* ---------------------------------------------------------------- per-frame */
  function update(dt, t, c) {
    var inp = c.input, camera = c.camera;
    if (introOpen || mapOpen) { AR.updateSky(dt, t, camera.position); AR.updateLOD(dt, camera.position, 650 + quality() * 350); life.update(dt, t, camera.position, null); AR.updateShards(dt, t); spin(dt); mooredTick(t); placeCamera(dt, c); return; }
    if (!c.uiMode) { var lk = inp.look(dt); cam.yaw -= lk.x; cam.pitch = U.clamp(cam.pitch + lk.y, -1.2, 1.3); }
    if (inp.hit('KeyM')) { toggleMap(); return; }
    // player / skiff
    if (skiff.piloted) {
      skiff.update(dt, inp, cam.yaw, cam.pitch);
      var seat = skiff.seat(); player.pos.copy(seat); player.yaw = skiff.yaw; player.vel.copy(skiff.vel);
      player.root.position.copy(seat); player.root.rotation.set(-skiff.pitch, skiff.yaw, skiff.roll, 'YXZ');
      player.update(0.0001, { move: function () { return { x: 0, y: 0 }; }, down: function () { return false; }, hit: function () { return false; } }, cam.yaw);
      player.root.position.copy(seat); player.root.rotation.set(-skiff.pitch, skiff.yaw, skiff.roll, 'YXZ');
      if (inp.hit('KeyF')) leave();
    } else {
      player.update(dt, inp, cam.yaw);
      skiff.update(dt, inp, cam.yaw, cam.pitch);
      if (inp.hit('KeyF') && save.owned && skiff.pos.distanceTo(player.pos) < 6) board();
      if (inp.hit('KeyG')) whistle();
    }
    var me = skiff.piloted ? skiff.pos : player.pos;
    // falling into the cloud sea: caught and carried back
    if (me.y < 22 && rescueT <= 0) rescue();
    rescueT = Math.max(0, rescueT - dt);
    // world
    AR.updateSky(dt, t, camera.position);
    life.update(dt, t, camera.position, me);
    AR.updateShards(dt, t); AR.updateLOD(dt, camera.position, 650 + quality() * 350);
    spin(dt); mooredTick(t);
    collectShards(me, skiff.piloted ? 5.5 : 2.6);
    AR.updateWisps(dt, t);
    if (skiff.piloted || player.state === 'glide' || player.state === 'air') { var wh = AR.hitWisp(me, skiff.piloted ? 2.5 : 0.8); if (wh) rideWisp(wh); }
    checkPosts();
    discoverT -= dt; if (discoverT <= 0) { discoverT = 0.5; discover(); checkQuests(); }
    if (AR.sites.leap && !save.f.leapSeen && player.pos.distanceTo(AR.sites.leap.p) < 10) save.f.leapSeen = true;
    if (!save.f.riverRode && player.air && player.air.river) { save.f.riverRode = true; ctx.hud.toast('Riding <b>' + player.air.river.name + '</b>'); }
    if (skiff.piloted && skiff.pos.y > 0) { var a2 = AR.air(skiff.pos); if (a2.river && !save.f['river_' + a2.river.name]) { save.f['river_' + a2.river.name] = 1; ctx.hud.toast('Riding <b>' + a2.river.name + '</b>'); } }
    // storm flight
    if (AR.env.weather === 'TEMPEST' && (player.state === 'glide' || skiff.piloted)) { stormT += dt; if (stormT > 30 && !save.f.stormRider) { save.f.stormRider = true; K.oc.earn(25, 'AETHERREACH: flew through a tempest', 'storm'); ctx.hud.toast('<b>Storm rider</b>: 30 s aloft in a tempest'); } }
    // interaction prompt
    interact(inp);
    updateRace(dt);
    if (beaconFx) { beaconFx.core.rotation.y += dt; beaconFx.flame.scale.set(1 + Math.sin(t * 7) * 0.08, 1 + Math.sin(t * 5.3) * 0.12, 1 + Math.cos(t * 6.1) * 0.08); }
    updateFx(dt, t, camera);
    placeCamera(dt, c);
    updateHud(dt, t, camera);
    updateAudio(dt);
  }
  var chain = 0, chainT = -99, chainHide = null;
  function rideWisp(w) {
    if (skiff.piloted) { skiff.speed = Math.min(skiff.maxSpeed() * 1.9, Math.abs(skiff.speed) + 14); skiff.aether = Math.min(1, skiff.aether + 0.25); }
    else { if (player.state === 'air') player.startGlide(); player.glideSpeed = Math.min(62, player.glideSpeed + 10); player.cloakE = Math.min(1, player.cloakE + 0.34); }
    // chaining wisps within a few seconds stacks the boost
    var now = performance.now() / 1000; chain = now - chainT < 5 ? chain + 1 : 1; chainT = now;
    if (chain > 1) { var extra = Math.min(chain - 1, 6) * 2; if (skiff.piloted) skiff.speed += extra; else player.glideSpeed = Math.min(62, player.glideSpeed + extra); ui.chain.querySelector('b').textContent = '×' + chain; ui.chain.classList.add('on'); clearTimeout(chainHide); chainHide = setTimeout(function () { ui.chain.classList.remove('on'); }, 2600); }
    if (chain > (save.chainBest || 0)) { save.chainBest = chain; if (chain === 6) K.oc.earn(20, 'AETHERREACH: a chain of 6 wind wisps', 'wisp-chain-6'); }
    cam.kick = 0.7 + Math.min(chain, 6) * 0.08;
    K.audio.tone(990 + Math.random() * 200, 0.3, { type: 'sine', vol: 0.05 }); K.audio.tone(1480, 0.35, { type: 'triangle', vol: 0.03, delay: 0.05 });
    for (var k = 0; k < 26; k++) { var a = k / 26 * PI * 2, cx = Math.cos(a) * 3.2, cy = Math.sin(a) * 3.2; tmp.set(cx, cy, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), w.d)); fx.glow.spawn(w.p.x + tmp.x, w.p.y + tmp.y, w.p.z + tmp.z, tmp.x * 1.5, tmp.y * 1.5, tmp.z * 1.5, 0xbff4ff, 0.6, 0.3, 0, 2); }
    save.wisps++;
    if (save.wisps === 1) ctx.hud.toast('<b>Wind wisp</b>: a burst of speed and cloak charge. Chain them!');
    [[25, 10, 'wisps-25'], [100, 25, 'wisps-100']].forEach(function (m) { if (save.wisps === m[0]) K.oc.earn(m[1], 'AETHERREACH: rode ' + m[0] + ' wind wisps', m[2]); });
  }
  function rescue() {
    rescueT = 4; ctx.hud.fade(1);
    setTimeout(function () {
      if (skiff.piloted) { skiff.pos.copy(player.lastSafe).add(new V3(0, 30, 0)); skiff.vel.set(0, 0, 0); skiff.speed = 0; }
      else { player.place(player.lastSafe.clone(), player.yaw); }
      ctx.hud.fade(0); ctx.hud.toast('The cloud sea is thick as wool: a warden kite fished you out and brought you back');
    }, 600);
  }
  function spin(dt) { AR.spinners.forEach(function (s) { var k = s.wind ? 0.5 + AR.env.wind.length() * 0.12 : 1; s.obj.rotation[s.axis] += s.speed * k * dt; }); }

  var nearNpc = null;
  function interact(inp) {
    var me = player.pos, msg = null, act = null;
    nearNpc = null;
    if (!skiff.piloted) {
      var bd = 3.6;
      life.people.named.forEach(function (n) { var d = n.person.pos.distanceTo(me); if (d < bd) { bd = d; nearNpc = n; } });
      if (nearNpc) { msg = '<kbd>E</kbd> talk to <b>' + nearNpc.name + '</b>'; act = function () { talk(nearNpc); }; }
      else if (save.owned && skiff.pos.distanceTo(me) < 6) { msg = '<kbd>F</kbd> board the <b>Thistledown</b>'; }
      else if (AR.sites.beacon && me.distanceTo(AR.sites.beacon.p) < 6 && !save.f.beacon) { msg = '<kbd>E</kbd> relight <b>the High Light</b>'; act = lightBeacon; }
    }
    ctx.hud.prompt(msg);
    if (act && inp.hit('KeyE')) act();
  }
  function lightBeacon() {
    save.f.beacon = true; setBeacon(true); K.audio.success();
    ctx.hud.center('after a hundred years', 'THE HIGH LIGHT BURNS', 4500);
    var b = AR.sites.beacon.p; for (var k = 0; k < 160; k++) fx.glow.spawn(b.x, b.y + 2, b.z, (Math.random() - 0.5) * 20, Math.random() * 18, (Math.random() - 0.5) * 20, k % 2 ? 0x9ff2ff : 0xffe2a0, 2 + Math.random() * 2, 0.8, -2, 0.5);
    AR.setWeather('CLEAR'); checkQuests(); persist();
  }

  /* ---------------------------------------------------------------- particles */
  var emitT = 0;
  function updateFx(dt, t, camera) {
    var cp = camera.position;
    emitT -= dt;
    if (emitT <= 0) {
      emitT = 0.08;
      AR.emitters.forEach(function (e) {
        var dx = e.p.x - cp.x, dy = e.p.y - cp.y, dz = e.p.z - cp.z; if (dx * dx + dy * dy + dz * dz > 300 * 300) return;
        if (e.kind === 'steam') fx.soft.spawn(e.p.x, e.p.y, e.p.z, (Math.random() - 0.5) * 0.6 + AR.env.wind.x * 0.1, 1.6 + Math.random(), (Math.random() - 0.5) * 0.6 + AR.env.wind.z * 0.1, 0xe8ecef, 3 + Math.random() * 2, 1.4 + Math.random(), -0.2, 0.3);
        else if (e.kind === 'mist') fx.soft.spawn(e.p.x + (Math.random() - 0.5) * 4, e.p.y - Math.random() * 6, e.p.z + (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 1.5, -2 - Math.random() * 3, (Math.random() - 0.5) * 1.5, 0xf4f8fa, 2.5, 2.4 + Math.random() * 2, 1, 0.4);
        else if (e.kind === 'mistlow') { if (Math.random() < 0.6) fx.soft.spawn(e.p.x + (Math.random() - 0.5) * 16, e.p.y + (Math.random() - 0.5) * 20, e.p.z + (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 2, -1, (Math.random() - 0.5) * 2, 0xf4f8fa, 3.5, 6 + Math.random() * 5, 0.1, 0.3); }
        else if (e.kind === 'spark' && Math.random() < 0.5) fx.glow.spawn(e.p.x + (Math.random() - 0.5) * 2, e.p.y, e.p.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5), 0.8 + Math.random(), (Math.random() - 0.5), 0x9ff2ff, 2.5, 0.18, -0.3, 0.2);
      });
      // thermals: motes spiralling upward
      AR.thermals.forEach(function (th) {
        var dx = th.x - cp.x, dz = th.z - cp.z; if (dx * dx + dz * dz > 500 * 500) return;
        for (var k = 0; k < 2; k++) { var a = Math.random() * 6.28, r = Math.random() * th.r * 0.7, y = cp.y + (Math.random() - 0.5) * 120; if (y < th.bottom || y > th.top) continue; fx.glow.spawn(th.x + Math.cos(a) * r, y, th.z + Math.sin(a) * r, -Math.sin(a) * 3, th.s * 0.6, Math.cos(a) * 3, 0xfff0c0, 3, 0.25, 0, 0.1); }
      });
    }
    // speed streaks + cloak trail when flying fast
    var me = skiff.piloted ? skiff : player, sp = skiff.piloted ? Math.abs(skiff.speed) : (player.state === 'glide' ? player.glideSpeed : 0);
    if (sp > 22) {
      var v = me.vel; for (var s = 0; s < Math.min(6, (sp - 22) * 0.25); s++) { var off = tmp.set((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 16); fx.glow.spawn(cp.x + v.x * 0.5 + off.x, cp.y + v.y * 0.5 + off.y, cp.z + v.z * 0.5 + off.z, -v.x * 0.15, -v.y * 0.15, -v.z * 0.15, 0xd8f0ff, 0.35, 0.07, 0, 0); }
    }
    if (player.state === 'glide' && !skiff.piloted && Math.random() < 0.6) { [-1, 1].forEach(function (sd) { var hx = player.pos.x - Math.cos(player.yaw) * 0.95 * sd, hz = player.pos.z + Math.sin(player.yaw) * 0.95 * sd; fx.glow.spawn(hx, player.pos.y + 0.9, hz, 0, 0, 0, 0xffe0a0, 0.6, 0.12, 0, 0); }); }
    if (skiff.piloted && skiff.boosting) for (var b = 0; b < 3; b++) { var q = tmp.set((Math.random() - 0.5) * 0.4, 0, -4.4).applyEuler(skiff.model.rotation).add(skiff.pos); fx.glow.spawn(q.x, q.y, q.z, -skiff.vel.x * 0.2, -skiff.vel.y * 0.2, -skiff.vel.z * 0.2, 0x9ff2ff, 0.6, 0.35, 0, 1); }
    // ribbon trails
    var gl = player.state === 'glide' && !skiff.piloted, tOn = gl && player.glideSpeed > 14;
    fx.cloakTr.forEach(function (tr, i) { tr.strength = U.clamp((player.glideSpeed - 12) / 25, 0, 1) * (player.surgeT > 0 ? 1.6 : 1); tr.push(player.tip(i ? 1 : -1, tmp), tOn, dt); tr.draw(cp); });
    var sOn = skiff.piloted && Math.abs(skiff.speed) > 16;
    fx.skiffTr.forEach(function (tr, i) { tr.strength = U.clamp((Math.abs(skiff.speed) - 14) / 30, 0, 1) * (skiff.boosting ? 1.5 : 1); tr.push(tmp.set(i ? 4.85 : -4.85, 0.9, -0.75).applyEuler(skiff.model.rotation).add(skiff.model.position), sOn, dt); tr.draw(cp); });
    fx.glow.update(dt, ctx.stage.height * 0.9); fx.soft.update(dt, ctx.stage.height * 0.9);
  }

  /* ---------------------------------------------------------------- camera */
  function placeCamera(dt, c) {
    var camera = c.camera, piloting = skiff.piloted, gliding = player.state === 'glide';
    if (window.ARDBG && ARDBG.camOverride) { camera.position.copy(ARDBG.camOverride.pos); camera.lookAt(ARDBG.camOverride.look); return; }
    var dist = (piloting ? 13 : gliding ? 7.5 : 5.2) * cam.zoom, h = piloting ? 2.6 : gliding ? 0.9 : 1.55;
    var src = piloting ? skiff.pos : player.pos;
    var tgt = tmp2.set(src.x, src.y + h, src.z);
    camTarget.lerp(tgt, 1 - Math.exp(-dt * (piloting || gliding ? 14 : 22)));
    if (camTarget.distanceTo(tgt) > 30) camTarget.copy(tgt);
    if (introOpen) { cam.yaw += dt * 0.05; }
    var cy = Math.cos(cam.pitch), px = -Math.sin(cam.yaw) * cy * dist, pz = -Math.cos(cam.yaw) * cy * dist, py = Math.sin(cam.pitch) * dist;
    cam.pos.set(camTarget.x + px, camTarget.y + py, camTarget.z + pz);
    // keep the camera out of the ground
    var g = AR.ground(cam.pos.x, cam.pos.y + 4, cam.pos.z, 4); if (g.y > -1e8 && cam.pos.y < g.y + 0.6) cam.pos.y = g.y + 0.6;
    camera.position.copy(cam.pos);
    cam.shake = Math.max(0, cam.shake - dt * 1.5);
    if (cam.shake > 0 && S.get('cameraShake') !== false) camera.position.add(tmp.set((Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5)).multiplyScalar(cam.shake * 0.5));
    camera.lookAt(camTarget);
    // bank the view with the flier, punch the FOV on surges and wisps
    var bank = piloting ? -skiff.roll * 0.45 : gliding ? -player.roll * 0.3 : 0;
    cam.roll = U.damp(cam.roll || 0, bank, 3, dt); if (cam.roll) camera.rotateZ(cam.roll);
    cam.kick = Math.max(0, (cam.kick || 0) - dt * 1.6);
    // speed widens the view
    var sp = piloting ? Math.abs(skiff.speed) : gliding ? player.glideSpeed : 0, base = S.get('fov') || 70;
    var fov = base + U.clamp((sp - 10) * 0.35, 0, 16) + (cam.kick || 0) * 8;
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = U.damp(camera.fov, fov, 3, dt); camera.updateProjectionMatrix(); }
    if (AR.env.storm > 0.7 && (gliding || piloting)) cam.shake = Math.max(cam.shake, 0.08);
    // lightning flash
    ctx.stage.grade.uniforms.uFlash.value = AR.env.flash * 0.35;
  }

  /* ---------------------------------------------------------------- HUD */
  var hudT = 0;
  function updateHud(dt, t, camera) {
    hudT -= dt; bars.a.tick(dt);
    if (skiff.piloted) bars.a.set(skiff.aether, Math.round(skiff.aether * 100) + '%');
    bars.c.tick(dt); var showC = !skiff.piloted && (player.state !== 'walk' || player.cloakE < 0.99); bars.c.show(showC); if (showC) bars.c.set(player.cloakE, Math.floor(player.cloakE * 3 + 0.001) + ' / 3');
    // compass: quest target, nearest unattuned skypost, owned skiff, next gate
    var marks = [], me = skiff.piloted ? skiff.pos : player.pos, qt = questTarget();
    if (qt) marks.push({ yaw: Math.atan2(qt.x - me.x, qt.z - me.z), color: '#ffb547', label: Math.round(qt.distanceTo(me)) + ' m' });
    if (raceState && AR.gates[raceState.i]) { var gp = AR.gates[raceState.i].p; marks.push({ yaw: Math.atan2(gp.x - me.x, gp.z - me.z), color: '#7fe6ff', label: 'GATE' }); }
    if (save.owned && !skiff.piloted && skiff.pos.distanceTo(me) > 20) marks.push({ yaw: Math.atan2(skiff.pos.x - me.x, skiff.pos.z - me.z), color: '#d9a441', label: 'SKIFF' });
    ctx.hud.setCompass(PI - cam.yaw, marks.map(function (m) { return { yaw: -m.yaw + PI, color: m.color, label: m.label }; }));
    if (hudT > 0) { labelsUpdate(camera); return; }
    hudT = 0.1;
    var alt = me.y, spd = skiff.piloted ? Math.abs(skiff.speed) : player.state === 'glide' ? player.glideSpeed : Math.hypot(player.vel.x, player.vel.z);
    ui.alt.querySelector('b').textContent = Math.round(alt);
    ui.alt.querySelector('.ar-ladder i').style.transform = 'translateY(' + (100 - U.clamp(alt / 900, 0, 1) * 100) + '%)';
    ui.alt.querySelector('.spd').textContent = Math.round(spd * 3.6) + ' km/h';
    var air = player.air || {}, modeTxt = skiff.piloted ? 'THISTLEDOWN' : player.state === 'glide' ? 'GLIDING' : player.state === 'air' ? 'FALLING' : 'ON FOOT';
    var sub = skiff.piloted ? 'throttle ' + Math.round(skiff.throttle * 100) + '%' : player.state === 'air' ? 'Space: open cloak' : player.state === 'glide' ? (air.thermal ? 'rising air' : air.river ? air.river.name : 'W dive · S flare') : (nearName() || '');
    ui.mode.querySelector('b').textContent = modeTxt; ui.mode.querySelector('small').textContent = sub;
    ui.mode.classList.toggle('lift', !!(air.thermal || (air.river && !skiff.piloted)));
    ui.stats.querySelector('.sh b').textContent = shardsHave();
    ui.stats.querySelector('.wx').textContent = AR.env.weather;
    ui.stats.querySelector('.tm').textContent = AR.clockText();
    var warn = '';
    if (player.state === 'air' && !skiff.piloted && player.vel.y < -18) warn = 'SPACE · OPEN YOUR CLOAK';
    else if (me.y < 70) warn = 'CLOUD SEA BELOW';
    ui.warn.textContent = warn; ui.warn.classList.toggle('on', !!warn);
    labelsUpdate(camera);
  }
  function labelsUpdate(camera) {
    var me = player.pos;
    life.people.named.forEach(function (n) {
      var el = labels[n.id]; if (!el) { el = labels[n.id] = document.createElement('div'); el.className = 'ar-label'; el.innerHTML = '<b>' + n.name + '</b>'; ui.labels.appendChild(el); }
      var d = n.person.pos.distanceTo(me);
      if (d > 28 || skiff.piloted) { el.style.display = 'none'; return; }
      tmp.copy(n.person.pos); tmp.y += 2.25 * (n.person.h || 1); tmp.project(camera);
      if (tmp.z > 1) { el.style.display = 'none'; return; }
      var hasQuest = (n.id === 'saffi' && !save.f.metSaffi) || (n.id === 'gorrick' && !save.owned && save.q >= 4) || (n.id === 'ilka' && !save.best && save.q >= 5) || (n.id === 'tamsin' && save.q >= 3 && !(save.upg.cloak > 0));
      el.style.display = 'block'; el.classList.toggle('quest', hasQuest);
      el.style.transform = 'translate(' + ((tmp.x * 0.5 + 0.5) * window.innerWidth).toFixed(0) + 'px,' + ((-tmp.y * 0.5 + 0.5) * window.innerHeight).toFixed(0) + 'px) translate(-50%,-100%)';
      el.style.opacity = U.clamp((28 - d) / 8, 0, 1);
    });
  }

  /* ---------------------------------------------------------------- audio */
  function updateAudio(dt) {
    var sp = skiff.piloted ? Math.abs(skiff.speed) : player.state === 'glide' ? player.glideSpeed : player.state === 'air' ? Math.abs(player.vel.y) : 0;
    var w = AR.env.wind.length();
    amb.wind.set(0.25 + w * 0.03 + AR.env.gale * 0.3, 380 + w * 25);
    amb.rush.set(U.clamp((sp - 8) / 40, 0, 1) * 0.9, 900 + sp * 30);
    amb.rain.set(U.clamp((AR.env.storm - 0.35) * 1.5, 0, 1));
    // waterfalls nearby
    var fd = 1e9, me = player.pos; AR.emitters.forEach(function (e) { if (e.kind === 'mist') { var d = e.p.distanceTo(me); if (d < fd) fd = d; } });
    amb.falls.set(U.clamp(1 - fd / 120, 0, 1) * 0.9);
    if (skiff.piloted) engine.set(U.clamp(Math.abs(skiff.speed) / 50, 0, 1), skiff.boosting ? 1 : Math.abs(skiff.throttle), true); else engine.set(0, 0, false);
  }
})();
