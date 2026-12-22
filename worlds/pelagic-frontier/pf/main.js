/* =====================================================================================
   PELAGIC FRONTIER · main: wiring, camera, HUD, the expedition chain, scanning, sonar,
   salvage, the dock refit, rewards.
   Frame order: sea/time -> reef props -> life -> Wren / diver -> camera -> HUD -> audio.

   EXPAND
   - New upgrade:     UPGRADES (cost per level + what it sets in stats())
   - New quest step:  QUESTS (text, target for the compass, done() test)
   - New species:     life.js SPECIES + a spawn that pushes a scan target
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, PF = window.PF, S = OASIS.settings, U = OASIS.util, PI = Math.PI;
  var V3 = THREE.Vector3, tmp = new V3(), tmp2 = new V3(), camTarget = new V3(), camPos = new V3();
  var wren, diver, life, bubbles, spray, save, ui = {}, bars = {}, cam = { yaw: -PI / 2, pitch: 0.12, dist: 6, zoom: 1 };
  var piloting = false, scanT = 0, scanTarget = null, pingT = 0, pingMarks = [], pingFx = null, journalOpen = false, deathT = 0, lastDepthMark = 0;
  var amb = {}, engine, ex;

  var UPGRADES = [
    { key: 'hull', name: 'Hull plating', levels: [90, 160, 260, 400], cost: [0, 60, 140, 260], unit: 'm rating', what: 'deeper dives without hull stress' },
    { key: 'battery', name: 'Battery cells', levels: [1, 1.5, 2.2], cost: [0, 50, 120], unit: '× capacity', what: 'longer trips between charges' },
    { key: 'speed', name: 'Thrusters', levels: [7, 8.6, 10.5], cost: [0, 40, 110], unit: 'm/s', what: 'a faster Wren' },
    { key: 'lamp', name: 'Floodlamps', levels: [1, 1.45, 1.9], cost: [0, 30, 80], unit: '× beam', what: 'see further in the dark' },
    { key: 'o2', name: 'Rebreather', levels: [70, 140, 240], cost: [0, 35, 100], unit: 's of air', what: 'longer and deeper dives on foot' },
    { key: 'fins', name: 'Fins', levels: [2.3, 2.9, 3.5], cost: [0, 25, 70], unit: 'm/s swim', what: 'a faster diver' },
    { key: 'sonar', name: 'Sonar array', levels: [1, 1.5, 2.2], cost: [0, 40, 100], unit: '× range', what: 'sonar that reaches further and finds bottles and pylons' }
  ];
  function lv(k) { return save.up[k] || 0; }
  function stats() {
    var u = {}; UPGRADES.forEach(function (x) { u[x.key] = x.levels[lv(x.key)]; });
    return { depth: u.hull, battery: u.battery, speed: u.speed, lamp: u.lamp, o2: u.o2, swim: u.fins, sonar: u.sonar, diveDepth: [40, 70, 110][lv('o2')] };
  }

  var QUESTS = [
    { title: 'FIRST DIVE', text: 'Board the Wren at the dock (F), head out through the reef gap and dive below 10 m.', target: function () { return piloting ? PF.SITES.reef : PF.HAVEN_DOCK; }, done: function () { return piloting && wren.depth > 10; }, oc: 20 },
    { title: 'THE CODEX', text: 'Scan 3 different species. Hold right mouse on a creature until the ring fills.', target: function () { return PF.SITES.reef; }, done: function () { return Object.keys(save.codex).length >= 3; }, oc: 25 },
    { title: 'SALVAGE', text: 'Find the wreck of the Ferrous Maiden to the south-east and recover 3 salvage crates (E).', target: function () { return PF.SITES.maiden; }, done: function () { return save.maidenCrates >= 3; }, oc: 30 },
    { title: 'REFIT', text: 'Take the salvage home to Saltmere Haven and upgrade the Wren\'s hull at the dock.', target: function () { return PF.HAVEN_DOCK; }, done: function () { return lv('hull') >= 1; }, oc: 25 },
    { title: 'THE DEEP', text: 'Something sings in the Sunless Trench, far to the south-east. Rate the hull for 260 m and go find it.', target: function () { return PF.SITES.trench; }, done: function () { return !!save.codex.thalassid; }, oc: 60 },
    { title: 'THE DROWNED CITY', text: 'Fathom Station hears glyph-song far to the south-west. Find Ostrel and wake its four pylons, then claim what the vault keeps.', target: function () { return PF.SITES.ostrel; }, done: function () { return !!save.vault; }, oc: 40 },
    { title: 'MERROW\'S CHART', text: 'Six bottles hold the pieces of an old smuggler\'s chart: on beaches, wrecks and ruins. Find them all (sonar shows bottles) and follow it to the hoard.', target: function () { var c = ex.CHART.filter(function (b) { return !b.got; }); if (!c.length) return ex.hoardPos; var p = piloting ? wren.pos : diver.pos; c.sort(function (a, b) { return a.pos.distanceTo(p) - b.pos.distanceTo(p); }); return c[0].pos; }, done: function () { return !!save.hoard; }, oc: 40 },
    { title: 'CURRENT RIDER', text: 'Finish all three Current Runs in the Wren: the Lumen Sprint, the Halls Slalom and the Plunge down the Eye. Fly through the glowing start ring.', target: function () { var c = ex.COURSES.filter(function (k) { return save.runs[k.id] == null; })[0]; return c ? c.rings[0].pos : null; }, done: function () { return ex.runsDone(); }, oc: 40 },
    { title: 'FRONTIER', text: 'Fill the Codex, find every site and recover every crate. The ocean is yours.', target: function () { return null; }, done: function () { return false; }, oc: 0 }
  ];

  var CONTROLS = '<b>Mouse</b><span>look / steer</span><b>W A S D</b><span>thrust and strafe (sub) · swim or walk (diver)</span><b>Space / C</b><span>rise / dive · climb onto a pier from the water</span>' +
    '<b>Shift</b><span>boost (battery) · sprint (air)</span><b>F</b><span>board or leave the Wren</span><b>E</b><span>salvage crates · dock menu</span>' +
    '<b>Right mouse (hold)</b><span>scan a creature into the Codex</span><b>Q</b><span>sonar ping: shows crates and sites nearby</span><b>L</b><span>lamps auto / on / off</span><b>J</b><span>journal: Codex, sites, upgrades</span>' +
    '<b>Mouse wheel</b><span>camera distance</span><b>Esc / P</b><span>pause</span>';

  /* AAA pass: underwater marine snow (plankton) and rising bubbles, faded in by camera depth; GPU only, compiled with
     the world. Light motion blur when the Wren is running fast on the surface. */
  var aaa = {};
  function aaaBuild(c) {
    build(c);
    if (K.Ambient) { aaa.snow = K.Ambient({ type: 'plankton', scene: c.scene }); aaa.bub = K.Ambient({ type: 'bubbles', count: 260, box: [18, 14, 18], scene: c.scene }); }
  }
  function aaaUpdate(dt, t, c) {
    update(dt, t, c);
    var y = c.camera.position.y, u = Math.max(0, Math.min(1, (-y - 0.2) / 2));
    if (aaa.snow) { aaa.snow.uniforms.uFade.value = u; aaa.bub.uniforms.uFade.value = u; aaa.snow.visible = aaa.bub.visible = u > 0.01; }
    if (c.stage.look) c.stage.look.motionBlur = piloting && u < 0.01 && wren ? Math.max(0, Math.min(0.35, (Math.abs(wren.speed || 0) - 9) / 30)) : 0;
  }
  var ctx = K.start({
    id: 'pelagic-frontier', name: 'PELAGIC FRONTIER', root: '../../',
    stage: { fov: S.get('fov') || 70, near: 0.1, far: 6000, clear: 0x000000, shadows: true, bloom: { strength: 0.32, radius: 0.55, threshold: 1.05 }, grade: { uExposure: 1.0, uSat: 1.1, uContrast: 1.05, uLift: [0.0, 0.006, 0.012], uVignette: 0.26, uCA: 0.0009, uGrain: 0.014 } },
    controls: CONTROLS,
    onEscape: function () { if (journalOpen) { closeJournal(); return true; } return false; },
    build: aaaBuild, update: aaaUpdate, ready: ready
  });

  /* ---------------------------------------------------------------- build */
  function build(c) {
    save = K.save.get('pf', null) || {};
    save.sv = save.sv || 0; save.up = save.up || {}; save.codex = save.codex || {}; save.found = save.found || {}; save.crates = save.crates || {};
    save.quest = save.quest || 0; save.maidenCrates = save.maidenCrates || 0; save.maxDepth = save.maxDepth || 0;
    if (save.tod != null) PF.env.tod = save.tod;
    PF.buildSea(c); PF.buildReef(); life = PF.buildLife(c.scene);
    wren = PF.Wren(c.scene); diver = PF.Diver(c.scene);
    var D = PF.HAVEN_DOCK;
    wren.reset(D.x + 1.5, -0.12, D.z - 12, 0);
    diver.place(D.x - 6, 2.45, D.z - 12, PI / 2); diver.show(true);
    cam.yaw = -PI / 2 + 0.5;
    PF.crates.forEach(function (cr) { if (save.crates[cr.id]) { cr.taken = true; cr.mesh.visible = false; } });
    bubbles = K.Particles(c.scene, 700, { normal: false });
    spray = K.Particles(c.scene, 500, { normal: true });
    life.splash = splash;
    // sonar ring
    pingFx = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({ uniforms: { uA: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vN, vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uA; varying vec3 vN, vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 3.0); gl_FragColor = vec4(vec3(0.45, 1.0, 0.9) * f * uA, 1.0); }' }));
    pingFx.visible = false; pingFx.renderOrder = 8; c.scene.add(pingFx);
    // HUD
    bars.a = c.hud.bar('a', 'HEALTH', '#7fe8dc'); bars.b = c.hud.bar('b', 'AIR', '#ffd36e');
    c.hud.compass(true);
    var w = document.createElement('div'); w.id = 'pf-hud';
    w.innerHTML = '<div id="pf-depth"><small>DEPTH</small><b>0</b><em>m</em><div class="rate"><i></i></div><span class="sub"></span></div>' +
      '<div id="pf-mode"><b></b><small></small></div>' +
      '<div id="pf-stats"><span class="sv"><i></i><b>0</b> salvage</span><span class="cx"><i></i><b>0</b> / ' + PF.SPECIES_ORDER.length + ' codex</span><span class="tm"></span></div>' +
      '<div id="pf-scan"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="27" class="bg"/><circle cx="32" cy="32" r="27" class="fg"/></svg><small></small></div>' +
      '<div id="pf-card"><small>CODEX ENTRY</small><b></b><em></em><p></p></div>' +
      '<div id="pf-warn"></div><div id="pf-journal"></div>';
    document.body.appendChild(w);
    ['depth', 'mode', 'stats', 'scan', 'card', 'warn', 'journal'].forEach(function (k) { ui[k] = document.getElementById('pf-' + k); });
    ex = PF.buildExpanse(c.scene, life, { save: save, hud: c.hud, persist: persist, bubble: bubble, showQuest: function () { showQuest(); }, shake: function (k) { ctx.shake = Math.max(ctx.shake, k); } });
    c.stage.renderer.domElement.addEventListener('wheel', function (e) { cam.zoom = U.clamp(cam.zoom + Math.sign(e.deltaY) * 0.12, 0.55, 2.2); }, { passive: true });
    ui.journal.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeJournal(); });
    // ambience
    amb.surf = K.audio.loop({ freq: 700, type: 'lowpass', lfo: 0.13, vol: 0.32 });
    amb.under = K.audio.loop({ freq: 180, type: 'lowpass', lfo: 0.07, vol: 0.5 });
    engine = K.audio.engine({ base: 26, range: 44, vol: 0.045, type: 'sawtooth' });
    // shared OASIS look layer: ambient occlusion, FXAA, gentle eye adaptation and the Low..Ultra quality menu.
    // PELAGIC FRONTIER keeps its own sky, sun, IBL, fog and light shafts (they are tuned for the surface/underwater split).
    if (K.Look) { try { c.look = K.Look(c.stage, { sky: false, sun: false, godrays: false, environment: false, autoExposure: 0.3, aoRadius: 1.0, aoStrength: 0.7 }); } catch (e) { console.warn('[pf] look layer skipped', e); } }
    window.PFDBG = { ex: ex, wren: wren, diver: diver, life: life, cam: cam, save: save, ctx: c, board: board, leave: leave, PF: PF };
    setInterval(persist, 5000); window.addEventListener('beforeunload', persist);
  }
  function persist() { save.tod = PF.env.tod; K.save.set('pf', save); }

  /* how-to-play card shown before the dive; the game waits behind it */
  function intro(c, go) {
    var el = document.createElement('div'); el.id = 'pf-intro';
    el.innerHTML = '<div class="card"><small>OASIS · OCEAN WORLD</small><h1>PELAGIC FRONTIER</h1>' +
      '<p>Pilot the <b>Wren</b>, a two-seat research sub, out of Saltmere Haven. Scan sea life into the Codex, salvage wrecks to refit the sub, and dive deeper each time: a drowned city, a whale fall, a trench where something sings.</p>' +
      '<div class="k-controls">' + CONTROLS + '</div>' +
      '<p class="also">Also out there: three <b>Current Runs</b> to race, the <b>Haven job board</b> (at the dock), pearl clams that refill daily, and six bottles holding a smuggler\'s chart.</p>' +
      '<button class="k-btn" data-go>DIVE IN</button></div>';
    document.body.appendChild(el); c.setUI(true);
    function close() { if (!el.parentNode) return; el.remove(); window.removeEventListener('keydown', key); c.setUI(false); go(); }
    function key(e) { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); close(); } }
    el.querySelector('[data-go]').addEventListener('click', close); window.addEventListener('keydown', key);
  }
  function ready(c) { intro(c, function () { start(c); }); }
  function start(c) {
    c.hud.center('the open ocean', 'SALTMERE HAVEN', 3800);
    setTimeout(showQuest, 4000);
    var tips = ['Click to look around · <kbd>WASD</kbd> walk · <kbd>F</kbd> board the Wren, she is moored right beside you',
      'In the Wren: <kbd>W</kbd> thrust where you look · <kbd>Space</kbd> / <kbd>C</kbd> rise and dive · <kbd>Shift</kbd> boost',
      'Hold <kbd>RMB</kbd> on a creature to scan it · <kbd>Q</kbd> sonar · <kbd>J</kbd> journal'];
    tips.forEach(function (tp, i) { setTimeout(function () { c.hud.hint(tp); }, 1400 + i * 5600); });
    setTimeout(function () { c.hud.hint(null); }, 1400 + tips.length * 5600);
  }
  function showQuest() { var q = QUESTS[Math.min(save.quest, QUESTS.length - 1)]; ctx.hud.objective(q.title, q.text); }

  /* ---------------------------------------------------------------- effects */
  function splash(x, z, s) {
    for (var i = 0; i < 26 * s; i++) spray.spawn(x + (Math.random() - 0.5) * 1.5, 0.2, z + (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 4, 2 + Math.random() * 4 * s, (Math.random() - 0.5) * 4, 0xeef8fa, 0.9 + Math.random() * 0.5, 0.25 + Math.random() * 0.3, 9, 0.6);
    if (ctx.camera.position.distanceTo(tmp.set(x, 0, z)) < 60) K.audio.noise(0.5, { vol: 0.08 * s, type: 'highpass', freq: 1800, slide: 600 });
  }
  function bubble(p, n, spread, size) { for (var i = 0; i < n; i++) bubbles.spawn(p.x + (Math.random() - 0.5) * spread, p.y + (Math.random() - 0.5) * spread, p.z + (Math.random() - 0.5) * spread, (Math.random() - 0.5) * 0.4, 0.4 + Math.random() * 0.8, (Math.random() - 0.5) * 0.4, 0xcff4ff, 2 + Math.random() * 2, size || 0.05 + Math.random() * 0.05, -1.6, 0.6); }

  /* ---------------------------------------------------------------- board / leave */
  function board() {
    if (piloting) return; piloting = true; diver.show(false); ctx.hud.toast('Aboard the <b>Wren</b>');
    K.audio.tone(520, 0.12, { type: 'triangle', vol: 0.05 }); K.audio.tone(780, 0.18, { type: 'triangle', vol: 0.05, delay: 0.08 });
    bars.a.label('HULL'); bars.b.label('BATTERY'); cam.zoom = Math.max(cam.zoom, 1);
  }
  function leave() {
    if (!piloting) return;
    var D = PF.HAVEN_DOCK, atDock = wren.pos.distanceTo(tmp.set(D.x, 0, D.z - 12)) < 12 && wren.surfaced;
    piloting = false; diver.show(true); diver.o2 = Math.max(diver.o2, 0.5);
    if (atDock) diver.place(D.x - 6, 2.45, D.z - 12, PI / 2);
    else { var side = tmp.set(Math.cos(wren.yaw), 0, -Math.sin(wren.yaw)); diver.place(wren.pos.x + side.x * 2.6, wren.pos.y + (wren.surfaced ? 0.4 : 0), wren.pos.z + side.z * 2.6, wren.yaw); diver.vel.set(side.x * 1.5, 0, side.z * 1.5); bubble(diver.pos, 20, 1); }
    bars.a.label('HEALTH'); bars.b.label('AIR');
    ctx.hud.toast(atDock ? 'Stepped onto the dock' : 'Out of the hatch. Watch your <b>air</b>');
  }

  /* ---------------------------------------------------------------- frame */
  function update(dt, t, c) {
    var inp = c.input, camera = c.camera, st = stats();
    if (!c.uiMode) { var lk = inp.look(dt); cam.yaw -= lk.x; cam.pitch = U.clamp(cam.pitch + lk.y, -1.2, 1.35); }
    if (inp.hit('KeyJ') || inp.hit('Tab')) toggleJournal();
    var playerPos = piloting ? wren.pos : diver.pos;
    PF.updateSea(dt, t, camera, playerPos);
    PF.updateReef(dt, t);
    life.update(dt, t, camera.position, { pos: playerPos, noisy: piloting ? wren.speed > 4 : diver.noisy });
    var wr = wren.update(dt, { input: inp, camYaw: cam.yaw, camPitch: cam.pitch, t: t, piloted: piloting, stats: st });
    if (!piloting) diver.update(dt, { input: inp, camYaw: cam.yaw, camPitch: cam.pitch, t: t, active: true, stats: st });
    ex.update(dt, t, piloting ? wren.pos : diver.pos, piloting, camera.position);
    interact(inp, c, st);
    scan(dt, inp, camera);
    sonar(dt, inp);
    effects(dt, t, wr);
    checkProgress(dt);
    survive(dt);
    updateCamera(dt, c);
    hud(dt, t, c, st);
    audio(dt);
    bubbles.update(dt, c.stage.height * 0.9); spray.update(dt, c.stage.height * 0.9);
  }

  function interact(inp, c, st) {
    if (c.uiMode) { c.hud.prompt(null); return; }
    var prompt = null, act = null, p = piloting ? wren.pos : diver.pos;
    if (inp.hit('KeyF')) { if (piloting) leave(); else if (diver.pos.distanceTo(wren.pos) < 7.5) board(); }
    if (inp.hit('KeyL') && piloting) { if (wren.lampAuto) { wren.lampAuto = false; wren.lamps = true; c.hud.toast('Lamps <b>ON</b>'); } else if (wren.lamps) { wren.lamps = false; c.hud.toast('Lamps <b>OFF</b>'); } else { wren.lamps = true; wren.lampAuto = true; c.hud.toast('Lamps <b>AUTO</b>'); } }
    // crates
    var reach = piloting ? 5.5 : 3.2, best = null, bd = reach;
    PF.crates.forEach(function (cr) { if (cr.taken) return; var d = cr.pos.distanceTo(p); if (d < bd) { bd = d; best = cr; } });
    if (best) { prompt = '<kbd>E</kbd> Recover salvage crate (+' + best.value + ')'; act = function () { takeCrate(best); }; }
    if (!best) { var xb = ex.interact(p, piloting); if (xb) { prompt = xb.prompt; act = xb.act; best = xb; } }
    // docks
    PF.docks.forEach(function (D) {
      if (best) return;
      var near = D.id === 'haven' ? (piloting ? wren.pos.distanceTo(tmp.set(D.x, 0, D.z - 12)) < 14 && wren.surfaced : diver.pos.distanceTo(tmp.set(D.x - 8, 2.4, D.z - 14)) < 10)
        : p.distanceTo(tmp.set(D.x, D.y, D.z)) < D.r + 3;
      if (near) { prompt = '<kbd>E</kbd> ' + D.name + (D.id === 'haven' ? ': recharge, repair, refit' : ': recharge and refill air'); act = function () { openDock(D); }; }
    });
    if (!prompt && !piloting && diver.pos.distanceTo(wren.pos) < 7.5) prompt = '<kbd>F</kbd> Board the Wren';
    if (!prompt && !piloting && diver.canClimb) prompt = '<kbd>Space</kbd> Climb out';
    if (!prompt && piloting && !wren.surfaced && wren.depth < 3) prompt = null;
    c.hud.prompt(prompt);
    if (act && inp.hit('KeyE')) act();
  }
  function takeCrate(cr) {
    cr.taken = true; cr.mesh.visible = false; save.crates[cr.id] = 1; save.sv += cr.value;
    if (cr.site === PF.SITES.maiden.name) save.maidenCrates++;
    bubble(cr.pos, 30, 1.2); K.audio.tone(660, 0.12, { type: 'triangle', vol: 0.06 }); K.audio.tone(990, 0.2, { type: 'triangle', vol: 0.05, delay: 0.1 });
    ctx.hud.toast('Salvage <b>+' + cr.value + '</b> from ' + U.esc(cr.site));
    K.oc.earn(2, 'Recovered salvage in PELAGIC FRONTIER', 'crate-' + cr.id);
    var left = PF.crates.filter(function (x) { return !x.taken; }).length;
    if (!left) { ctx.hud.center('every crate recovered', 'SALVAGE MASTER', 3600); K.oc.earn(60, 'Recovered every crate in PELAGIC FRONTIER', 'all-crates'); }
    persist();
  }

  /* ---------------------------------------------------------------- dock: recharge, repair, refit */
  function openDock(D) {
    var h = ctx.hud; ctx.setUI(true);
    wren.battery = 1; wren.hull = 1; diver.o2 = 1; diver.hp = 1;
    K.audio.tone(392, 0.4, { type: 'sine', vol: 0.05 }); K.audio.tone(587, 0.5, { type: 'sine', vol: 0.05, delay: 0.15 });
    if (D.id !== 'haven') { h.choices(D.name.toUpperCase(), 'Battery charged, hull checked, air topped up. Refits are only done at Saltmere Haven.', [{ label: 'Thanks' }], function () { ctx.setUI(false); }); return; }
    var opts = [], acts = [];
    UPGRADES.forEach(function (u) {
      var L = lv(u.key);
      if (L >= u.levels.length - 1) { opts.push({ label: u.name + ': fully refitted (' + u.levels[L] + ' ' + u.unit + ')' }); acts.push(null); return; }
      var cost = u.cost[L + 1];
      opts.push({ label: u.name + ' → ' + u.levels[L + 1] + ' ' + u.unit + ' · ' + cost + ' salvage' + (save.sv >= cost ? '' : ' (need more)') });
      acts.push(function () {
        if (save.sv < cost) { h.toast('Not enough salvage. Wrecks and ruins have crates (sonar: <kbd>Q</kbd>)'); return; }
        save.sv -= cost; save.up[u.key] = L + 1; persist(); K.audio.success();
        h.toast('<b>' + u.name + '</b> refitted: ' + u.what, 'good');
        K.oc.earn(5, 'Refitted the Wren: ' + u.name, 'upg-' + u.key + '-' + (L + 1));
      });
    });
    opts.push({ label: 'Job board: salvage for courier, survey and recovery work' }); acts.push(function () { setTimeout(function () { ctx.setUI(true); ex.openBoard(function () { ctx.setUI(false); }); }, 60); });
    var night = PF.env.night > 0.5;
    opts.push({ label: night ? 'Sleep until morning' : 'Wait for nightfall (the reef glows)' }); acts.push(function () { ctx.hud.fade(1); setTimeout(function () { PF.env.tod = night ? 7.2 : 20.2; ctx.hud.fade(0); ctx.hud.toast(night ? 'Morning over Saltmere Haven' : 'Night falls. The reef lights up'); }, 500); });
    opts.push({ label: 'Leave' }); acts.push(null);
    h.choices('SALTMERE HAVEN DOCK', 'Charged and repaired, free of charge.  Salvage: ' + save.sv, opts, function (i) { ctx.setUI(false); if (i >= 0 && acts[i]) acts[i](); });
  }

  /* ---------------------------------------------------------------- scanning */
  function scan(dt, inp, camera) {
    var holding = !ctx.uiMode && (inp.mouse.down[2] || inp.pad.lt > 0.5);
    var el = ui.scan;
    if (!holding) { scanT = 0; scanTarget = null; el.classList.remove('on'); return; }
    el.classList.add('on');
    var o = camera.position, d = tmp.set(0, 0, -1).applyQuaternion(camera.quaternion), best = null, bs = 0.24;
    var range = piloting ? 45 + (wren.lamps ? 15 : 0) : 30;
    life.targets.forEach(function (tg) {
      tmp2.subVectors(tg.pos, o); var dist = tmp2.length(); if (dist > range + tg.r) return;
      var ang = Math.acos(U.clamp(tmp2.dot(d) / Math.max(dist, 0.01), -1, 1)) - Math.atan(tg.r / Math.max(dist, 1));
      if (ang < bs) { bs = ang; best = tg; }
    });
    var lab = el.querySelector('small');
    if (!best) { scanT = Math.max(0, scanT - dt * 2); scanTarget = null; lab.textContent = 'SCANNING…'; setRing(scanT / 1.4); return; }
    if (best !== scanTarget) { scanTarget = best; scanT = 0; }
    var known = !!save.codex[best.sp];
    lab.textContent = known ? PF.SPECIES[best.sp].name.toUpperCase() : 'UNKNOWN LIFEFORM';
    scanT += dt; setRing(scanT / 1.4);
    if (scanT >= 1.4) {
      scanT = 0; ex.onScan(best.sp);
      if (!known) {
        save.codex[best.sp] = 1; var sp = PF.SPECIES[best.sp];
        var card = ui.card; card.querySelector('b').textContent = sp.name; card.querySelector('em').textContent = sp.where; card.querySelector('p').textContent = sp.desc;
        card.classList.remove('on'); void card.offsetWidth; card.classList.add('on'); clearTimeout(card._t); card._t = setTimeout(function () { card.classList.remove('on'); }, 7000);
        K.audio.tone(880, 0.15, { type: 'sine', vol: 0.06 }); K.audio.tone(1320, 0.3, { type: 'sine', vol: 0.05, delay: 0.12 });
        K.oc.earn(sp.oc, 'Codex: ' + sp.name, 'scan-' + best.sp);
        var n = Object.keys(save.codex).length;
        if (n >= PF.SPECIES_ORDER.length) { ctx.hud.center('every species logged', 'CODEX COMPLETE', 4200); K.oc.earn(100, 'Completed the PELAGIC FRONTIER Codex', 'codex-full'); }
        persist();
      } else ctx.hud.toast(PF.SPECIES[best.sp].name + ' is already in your Codex');
    }
  }
  function setRing(f) { var fg = ui.scan.querySelector('.fg'); fg.style.strokeDashoffset = (170 * (1 - U.clamp(f, 0, 1))).toFixed(1); }

  /* ---------------------------------------------------------------- sonar */
  function sonar(dt, inp) {
    pingT = Math.max(0, pingT - dt);
    var p = piloting ? wren.pos : diver.pos;
    if (inp.hit('KeyQ') && !ctx.uiMode) {
      if (pingT > 0) ctx.hud.toast('Sonar recharging');
      else {
        pingT = 6; pingFx.visible = true; pingFx.userData.t = 0; pingFx.position.copy(p);
        K.audio.tone(1240, 1.6, { type: 'sine', vol: 0.07, slide: 1180 }); K.audio.tone(620, 1.2, { type: 'sine', vol: 0.03, delay: 0.02 });
        pingMarks = []; var r = (piloting ? 320 : 180) * stats().sonar;
        PF.crates.forEach(function (cr) { if (!cr.taken && cr.pos.distanceTo(p) < r) pingMarks.push({ x: cr.pos.x, z: cr.pos.z, c: '#ffc04a', l: 'CRATE ' + Math.round(cr.pos.distanceTo(p)) + 'm', ttl: 25 }); });
        PF.pois.forEach(function (po) { if (!save.found[po.id] && Math.hypot(po.x - p.x, po.z - p.z) < r * 1.8) pingMarks.push({ x: po.x, z: po.z, c: '#7fe8dc', l: '? ' + Math.round(Math.hypot(po.x - p.x, po.z - p.z)) + 'm', ttl: 25 }); });
        var xm = ex.onPing(p, r); xm.forEach(function (m) { pingMarks.push(m); });
        var nearLife = 0; life.targets.forEach(function (tg) { if (!save.codex[tg.sp] && tg.pos.distanceTo(p) < 120) nearLife++; });
        ctx.hud.toast('Sonar: <b>' + pingMarks.filter(function (m) { return m.c === '#ffc04a'; }).length + '</b> crates in range' + (xm.length ? ', <b>' + xm.length + '</b> other contacts' : '') + (xm.clams ? ', pearls nearby' : '') + (nearLife ? ', unknown life nearby' : ''));
      }
    }
    if (pingFx.visible) { var u = pingFx.userData; u.t += dt; var R = u.t * 90; pingFx.scale.setScalar(R); pingFx.material.uniforms.uA.value = Math.max(0, 1 - u.t / 2.2) * 0.8; if (u.t > 2.2) pingFx.visible = false; }
    pingMarks.forEach(function (m) { m.ttl -= dt; }); pingMarks = pingMarks.filter(function (m) { return m.ttl > 0; });
  }

  /* ---------------------------------------------------------------- discovery + quests */
  var progT = 0;
  function checkProgress(dt) {
    progT += dt; if (progT < 0.25) return; progT = 0;
    var p = piloting ? wren.pos : diver.pos, depth = Math.max(0, -p.y);
    PF.pois.forEach(function (po) {
      if (save.found[po.id]) return;
      var d = Math.hypot(po.x - p.x, po.z - p.z); if (d > po.r) return;
      if (po.minDepth && depth < po.minDepth) return;
      save.found[po.id] = 1;
      ctx.hud.center('discovered', po.name.toUpperCase(), 3600);
      setTimeout(function () { ctx.hud.toast(U.esc(po.note)); }, 1200);
      if (po.oc) K.oc.earn(po.oc, 'Discovered ' + po.name, 'poi-' + po.id);
      K.audio.tone(330, 1.2, { type: 'sine', vol: 0.06, slide: 495 }); K.audio.tone(495, 1.4, { type: 'triangle', vol: 0.04, delay: 0.3 });
      persist();
    });
    if (depth > save.maxDepth) save.maxDepth = depth;
    [100, 200, 300].forEach(function (m) { if (save.maxDepth >= m && lastDepthMark < m) { lastDepthMark = m; K.oc.earn(10 + m / 10, 'Reached ' + m + ' m in PELAGIC FRONTIER', 'depth-' + m); } });
    var q = QUESTS[save.quest];
    if (q && save.quest < QUESTS.length - 1 && q.done()) {
      ctx.hud.center('expedition log', q.title + ' · COMPLETE', 3400); K.audio.success();
      if (q.oc) K.oc.earn(q.oc, 'PELAGIC FRONTIER: ' + q.title, 'q-' + save.quest);
      save.quest++; persist(); setTimeout(showQuest, 3600);
    }
  }

  /* ---------------------------------------------------------------- danger */
  function survive(dt) {
    if (deathT > 0) { deathT -= dt; return; }
    var D = PF.HAVEN_DOCK;
    if (piloting && wren.hull <= 0) {
      deathT = 3; ctx.hud.fade(1);
      setTimeout(function () { wren.reset(D.x + 1.5, -0.12, D.z - 12, 0); wren.hull = 0.6; wren.battery = Math.max(wren.battery, 0.5); ctx.hud.fade(0); ctx.hud.center('towed home', 'HULL BREACH', 3000); ctx.hud.toast('The Haven salvage tug hauled the Wren back. Refit the hull for deeper water.'); }, 900);
    }
    if (!piloting && diver.hp <= 0) {
      deathT = 3; ctx.hud.fade(1);
      setTimeout(function () { diver.hp = 0.6; diver.o2 = 1; board(); ctx.hud.fade(0); ctx.hud.center('blacked out', 'PULLED ABOARD', 3000); ctx.hud.toast('The Wren\'s recovery line reeled you in. Keep an eye on your air.'); }, 900);
    }
  }

  /* ---------------------------------------------------------------- effects */
  var bubT = 0, wasUnder = false;
  function effects(dt, t, wr) {
    bubT -= dt;
    if (piloting && !wren.surfaced && wren.throttle > 0.1 && bubT < 0) { bubT = 0.05; tmp.set(-Math.sin(wren.yaw) * 3.2, 0, -Math.cos(wren.yaw) * 3.2).add(wren.pos); bubble(tmp, wr.boost ? 4 : 2, 0.6); }
    if (piloting && wren.surfaced && wren.speed > 2 && bubT < 0) { bubT = 0.06; var bx = wren.pos.x - Math.sin(wren.yaw) * 3, bz = wren.pos.z - Math.cos(wren.yaw) * 3; for (var i = 0; i < 3; i++) spray.spawn(bx + (Math.random() - 0.5), 0.2, bz + (Math.random() - 0.5), (Math.random() - 0.5) * 2, 1 + Math.random() * 2, (Math.random() - 0.5) * 2, 0xf0fafc, 0.8, 0.3, 9, 0.8); }
    if (!piloting && diver.mode === 'swim' && diver.depth > 0.6) { if (bubT < 0) { bubT = 2.6 + Math.random(); tmp.copy(diver.pos); tmp.y += 1.0; bubble(tmp, 10, 0.25, 0.06); K.audio.noise(0.6, { vol: 0.03, type: 'bandpass', freq: 600, slide: 1400, verb: false }); } }
    // crossing the surface
    var under = PF.env.under;
    if (under !== wasUnder) { K.audio.noise(0.35, { vol: 0.07, type: under ? 'lowpass' : 'highpass', freq: under ? 900 : 2200, slide: under ? 200 : 900 }); wasUnder = under; }
    if (wr.hitFloor && wren.speed > 1.5) bubble(wren.pos, 4, 2);
    if (wren.bump > 0.25) { ctx.shake = Math.max(ctx.shake, wren.bump * 0.6); K.audio.thud(Math.min(1, wren.bump)); ctx.hud.toast('Hull impact'); }
    wren.bump = 0;
  }

  /* ---------------------------------------------------------------- camera */
  function updateCamera(dt, c) {
    var camera = c.camera, target = piloting ? wren.pos : diver.pos;
    var base = piloting ? 11 : diver.mode === 'swim' ? 4.6 : 4.2;
    cam.dist = K.damp(cam.dist, base * cam.zoom, 5, dt);
    var h = piloting ? 1.9 : diver.mode === 'swim' ? 0.7 : 1.6;
    camTarget.set(target.x, target.y + h, target.z);
    var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    var back = tmp.set(Math.sin(cam.yaw) * cp, sp, Math.cos(cam.yaw) * cp);
    var dist = cam.dist;
    for (var s = 0.6; s <= cam.dist; s += 0.4) { var px = camTarget.x + back.x * s, pz = camTarget.z + back.z * s, py = camTarget.y + back.y * s; if (py < PF.groundAt(px, pz, py) + 0.5) { dist = Math.max(0.6, s - 0.4); break; } }
    camPos.set(camTarget.x + back.x * dist, camTarget.y + back.y * dist, camTarget.z + back.z * dist);
    camPos.y = Math.max(camPos.y, PF.height(camPos.x, camPos.z) + 0.5);
    // never sit exactly on the water line: pick the side the player is on
    var wv = PF.waveH(camPos.x, camPos.z, ctx.time), tw = PF.waveH(target.x, target.z, ctx.time), pu = target.y + h * 0.5 < tw;
    if (Math.abs(camPos.y - wv) < 0.45) camPos.y = pu ? wv - 0.45 : wv + 0.45;
    camera.position.copy(camPos);
    camera.rotation.set(-cam.pitch, cam.yaw, 0, 'YXZ');
    var sk = c.shake * (S.get('cameraShake') === false ? 0 : 1);
    if (sk > 0) { camera.position.x += (Math.random() - 0.5) * sk * 0.4; camera.position.y += (Math.random() - 0.5) * sk * 0.4; }
    c.shake = Math.max(0, c.shake - dt * 2.2);
    var fov = (S.get('fov') || 70) + (piloting ? Math.min(9, wren.speed * 0.5) : 0) + (PF.env.under ? 4 : 0);
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = K.damp(camera.fov, fov, 4, dt); camera.updateProjectionMatrix(); }
    var gu = c.stage.grade.uniforms;
    var lowAir = !piloting && diver.o2 < 0.25 && PF.env.under, lowHull = piloting && wren.hull < 0.3;
    gu.uDamage.value = Math.max(0, gu.uDamage.value - dt * 1.6, lowAir || lowHull ? 0.22 + Math.sin(c.time * 5) * 0.08 : 0);
    gu.uVignette.value = 0.26 + (PF.env.under ? 0.12 : 0);
    gu.uSat.value = PF.env.under ? 1.15 : 1.1;
  }

  /* ---------------------------------------------------------------- HUD */
  var hudT = 0;
  function hud(dt, t, c, st) {
    var h = c.hud;
    if (piloting) { bars.a.set(wren.hull, Math.round(wren.hull * 100) + '%'); bars.b.set(wren.battery, Math.round(wren.battery * 100) + '%'); }
    else { bars.a.set(diver.hp, Math.round(diver.hp * 100) + '%'); bars.b.set(diver.o2, Math.ceil(diver.o2 * st.o2) + 's'); }
    bars.a.tick(dt); bars.b.tick(dt);
    h.crosshair(!!ui.scan.classList.contains('on'), 'ring');
    hudT += dt; if (hudT < 0.1) return; hudT = 0;
    var p = piloting ? wren.pos : diver.pos, depth = Math.max(0, -p.y), lim = piloting ? st.depth : st.diveDepth;
    var dEl = ui.depth; dEl.querySelector('b').textContent = depth < 10 ? depth.toFixed(1) : Math.round(depth);
    dEl.querySelector('.rate i').style.transform = 'scaleX(' + U.clamp(depth / lim, 0, 1).toFixed(3) + ')';
    dEl.classList.toggle('over', depth > lim); dEl.classList.toggle('near', depth > lim * 0.85 && depth <= lim);
    dEl.querySelector('.sub').textContent = (piloting ? 'HULL RATED ' : 'SAFE DIVE ') + lim + ' m';
    var m = ui.mode; m.querySelector('b').textContent = piloting ? 'THE WREN' : diver.mode === 'swim' ? 'DIVING' : 'ON FOOT';
    m.querySelector('small').textContent = piloting ? Math.round(wren.speed * 3.6) + ' km/h · lamps ' + (!wren.lamps ? 'off' : wren.lampAuto ? 'auto' : 'on') : diver.mode === 'swim' ? 'air ' + Math.ceil(diver.o2 * st.o2) + ' s' : 'Wren ' + Math.round(diver.pos.distanceTo(wren.pos)) + ' m';
    ui.stats.querySelector('.sv b').textContent = save.sv; ui.stats.querySelector('.cx b').textContent = Object.keys(save.codex).length;
    var hh = Math.floor(PF.env.tod), mm = Math.floor((PF.env.tod - hh) * 60); ui.stats.querySelector('.tm').textContent = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
    // warnings
    var warn = '';
    if (piloting && wren.overDepth > 0) warn = 'HULL STRESS · ' + Math.round(depth) + ' m is past the ' + st.depth + ' m rating';
    else if (piloting && wren.battery < 0.15) warn = 'BATTERY LOW · surface to trickle-charge or dock';
    else if (!piloting && diver.o2 < 0.3 && PF.env.under) warn = 'AIR LOW · surface now';
    else if (!piloting && depth > st.diveDepth) warn = 'TOO DEEP FOR YOUR GEAR';
    if (ui.warn.textContent !== warn) { ui.warn.textContent = warn; ui.warn.classList.toggle('on', !!warn); }
    // compass
    var marks = [];
    function mk(x, z, col, label) { marks.push({ yaw: Math.atan2(x - p.x, -(z - p.z)), color: col, label: label }); }
    var q = QUESTS[save.quest], tg = q && q.target();
    if (tg) mk(tg.x, tg.z, '#ffb07a', q.title + ' ' + Math.round(Math.hypot(tg.x - p.x, tg.z - p.z)) + 'm');
    var D = PF.HAVEN_DOCK; if (Math.hypot(D.x - p.x, D.z - p.z) > 60 && tg !== D) mk(D.x, D.z, '#7fe8dc', 'HAVEN');
    if (!piloting && diver.pos.distanceTo(wren.pos) > 12) mk(wren.pos.x, wren.pos.z, '#ffd36e', 'WREN');
    pingMarks.forEach(function (pm) { mk(pm.x, pm.z, pm.c, pm.l); });
    ex.marks(p).forEach(function (em) { mk(em.x, em.z, em.c, em.l); });
    h.setCompass(-cam.yaw, marks);
  }

  /* ---------------------------------------------------------------- journal */
  function toggleJournal() { if (journalOpen) closeJournal(); else openJournal(); }
  function openJournal() {
    journalOpen = true; ctx.setUI(true);
    var sp = PF.SPECIES_ORDER.map(function (k) { var s = PF.SPECIES[k], got = save.codex[k]; return '<div class="sp ' + (got ? 'got' : '') + '"><b>' + (got ? U.esc(s.name) : '? ? ?') + '</b><em>' + U.esc(s.where) + '</em>' + (got ? '<p>' + U.esc(s.desc) + '</p>' : '') + '</div>'; }).join('');
    var sites = PF.pois.map(function (po) { var got = save.found[po.id]; return '<li class="' + (got ? 'got' : '') + '">' + (got ? U.esc(po.name) : 'Uncharted') + '</li>'; }).join('');
    var ups = UPGRADES.map(function (u) { var L = lv(u.key); return '<li>' + u.name + '<span>' + u.levels[L] + ' ' + u.unit + ' · Lv ' + (L + 1) + '/' + u.levels.length + '</span></li>'; }).join('');
    var crates = PF.crates.filter(function (c) { return c.taken; }).length;
    ui.journal.innerHTML = '<div class="pane"><header><b>EXPEDITION JOURNAL</b><button data-close>Close <kbd>J</kbd></button></header>' +
      '<div class="cols"><section><h4>CODEX · ' + Object.keys(save.codex).length + ' / ' + PF.SPECIES_ORDER.length + '</h4><div class="grid">' + sp + '</div></section>' +
      '<section><h4>SITES · ' + Object.keys(save.found).length + ' / ' + PF.pois.length + '</h4><ul class="sites">' + sites + '</ul>' +
      '<h4>THE WREN</h4><ul class="ups">' + ups + '</ul><h4>SALVAGE</h4><p class="sv">' + save.sv + ' in the hold · ' + crates + ' / ' + PF.crates.length + ' crates recovered · deepest ' + Math.round(save.maxDepth) + ' m</p>' + ex.journal() + '</section></div></div>';
    ui.journal.classList.add('on');
  }
  function closeJournal() { journalOpen = false; ui.journal.classList.remove('on'); ctx.setUI(false); }

  /* ---------------------------------------------------------------- audio */
  function audio(dt) {
    var under = PF.env.under, d = PF.env.camDepth;
    amb.surf.set(under ? 0 : 1, 600 + Math.random() * 30);
    amb.under.set(under ? 0.8 : 0, 140 + Math.max(0, 260 - d * 2));
    engine.set(U.clamp(wren.throttle, 0, 1.4) * 0.8, wren.throttle, piloting);
  }
})();
