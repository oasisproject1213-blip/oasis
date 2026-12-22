/* =====================================================================================
   FARPOINT · main: flight (space, drift, atmospheric entry, VTOL), walking, scanning,
   mining, combat, docking, the economy, refits, the quest of the four stones, and saves.
   Frame order: input -> ship / surveyor -> world (space or surface) -> camera -> HUD -> audio.

   EXPAND
   - New refit:       UPG (+ read it with L('key') where it matters)
   - New quest step:  QUESTS (title, text, target(), done())
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, FP = window.FP, S = OASIS.settings, U = OASIS.util, PI = Math.PI, HUD = FP.HUD;
  var V3 = THREE.Vector3, Q4 = THREE.Quaternion;
  var X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);
  var t1 = new V3(), t2 = new V3(), t3 = new V3(), tq = new Q4(), tq2 = new Q4();

  var ctx, scene, camera, look, space, surf = null, surfs = {}, ship, me, save, pmrem, envSpace;
  var mode = 'space', onFoot = false, docked = null, dockAnim = null, trans = null, entry = null, started = false;
  var sh = { pos: new V3(), vel: new V3(), q: new Q4(), aim: new Q4(), hull: 1, shield: 1, throttle: 0, gear: false, gearAuto: true, landed: false, planet: null, cool: 0 };
  var ft = { pos: new V3(), vel: new V3(), yaw: 0, pitch: 0.15, o2: 1, suit: 1, jet: 1, ground: true, face: 0 };
  var drift = { on: false, spool: 0, v: 0 };
  var cam = { zoom: 1, pos: new V3(), shake: 0, fov: 70 };
  var navTarget = null, scanT = 0, scanKey = null, mineT = 0, panel = null, warnT = 0;
  var bolts = [], drones = [], fxAnchor = new V3(), dust, sparks, flames;
  var amb = {}, engine, lastQuest = -1;

  /* ---------------------------------------------------------------- refits */
  var UPG = [
    { key: 'drive', name: 'Drift Drive', lv: ['Mk I', 'Mk II'], cost: [0, 900], what: 'Mk II holds a drift field past the Scatter: Maelis, Ossyra and the Lantern.' },
    { key: 'heat', name: 'Heat shielding', lv: ['None', 'Ceramic'], cost: [0, 700], what: 'Lets the Larkspur survive the plunge into Pyre.' },
    { key: 'suit', name: 'Thermal lining', lv: ['Standard', 'Arctic', 'Furnace'], cost: [0, 350, 800], what: 'Arctic keeps you warm on Ossyra. Furnace keeps you alive on Pyre.' },
    { key: 'thrust', name: 'Thrusters', lv: ['Stock', 'Tuned', 'Racing'], cost: [0, 300, 700], what: 'A faster Larkspur in space and in the air.' },
    { key: 'shields', name: 'Deflector', lv: ['Stock', 'Mk II', 'Mk III'], cost: [0, 300, 700], what: 'Stronger shields against scrapper fire and rocks.' },
    { key: 'scanner', name: 'Scanner', lv: ['Field', 'Survey', 'Deep'], cost: [0, 250, 600], what: 'Longer range and quicker scans.' },
    { key: 'beam', name: 'Mining beam', lv: ['Stock', 'Hot', 'Cutter'], cost: [0, 250, 600], what: 'Pulls ore out of rock faster.' },
    { key: 'jet', name: 'Jetpack', lv: ['Stock', 'Extended', 'Long-haul'], cost: [0, 200, 500], what: 'More fuel for longer flights on foot.' },
    { key: 'o2', name: 'Oxygen tanks', lv: ['Stock', 'Twin', 'Deep'], cost: [0, 200, 450], what: 'Longer walks before you need to refill.' }
  ];
  function L(k) { return (save.up && save.up[k]) || 0; }
  function st() {
    return { thrust: [1, 1.25, 1.55][L('thrust')], range: [70, 130, 220][L('scanner')], scanTime: [2.4, 1.7, 1.1][L('scanner')], jet: [3, 5, 8][L('jet')], o2: [150, 260, 420][L('o2')],
      beam: [1, 1.8, 2.8][L('beam')], shield: [1, 1.6, 2.4][L('shields')] };
  }
  var VALUE = { species: 120, site: 200, stone: 500, poi: 250, planet: 150, station: 60, sample: 40 };

  /* ---------------------------------------------------------------- the codex */
  var CODEX = [];
  (function () {
    CODEX.push({ id: 'p-auric', name: 'Auric', kind: 'star', where: 'system', text: 'A steady yellow-white star, a little younger than the one humans came from.' });
    FP.BODIES.forEach(function (b) { if (b.kind === 'planet') CODEX.push({ id: 'p-' + b.id, name: b.name.charAt(0) + b.name.slice(1).toLowerCase(), kind: 'planet', where: 'system', text: b.blurb }); if (b.kind === 'station') CODEX.push({ id: 's-' + b.id, name: b.name, kind: 'station', where: 'system', text: b.blurb }); });
    Object.keys(FP.SURF).forEach(function (pid) {
      var R = FP.SURF[pid];
      R.FAUNA.forEach(function (f) { CODEX.push({ id: 'f-' + f.id, name: f.name, kind: 'species', where: pid, text: f.text }); });
      R.SITES.forEach(function (s) { CODEX.push({ id: 'x-' + s.id, name: s.name, kind: 'site', where: pid, text: s.text }); });
      CODEX.push({ id: 'q-' + pid, name: R.QUIET.name, kind: 'stone', where: pid, text: 'A resonance stone of the Quiet. It hums one line of a longer song, and the line points across the system.' });
    });
    ['tamsin', 'buoy', 'comet'].forEach(function (id) { CODEX.push({ id: 'o-' + id, kind: 'poi', where: 'system', name: '', text: '' }); });
  })();
  function codexEntry(id) { return CODEX.find(function (c) { return c.id === id; }); }
  function codexCount(where) { return Object.keys(save.codex).filter(function (k) { var c = codexEntry(k); return c && (!where || c.where === where); }).length; }

  /* ---------------------------------------------------------------- quests: the four stones */
  function onPlanet(id) { return mode === 'surface' && surf && surf.id === id; }
  var QUESTS = [
    { title: 'FIRST FLIGHT', text: 'Undocked from Farpoint. Fly down to Calder and land on the pad at Landfall. (W throttle · mouse to steer)', target: function () { return mode === 'space' ? { body: 'calder' } : { surf: 'pad' }; }, done: function () { return onPlanet('calder') && sh.landed && onPad(); }, oc: 20 },
    { title: 'CHECK IN', text: 'Step out of the Larkspur (F) and check in at the Landfall survey terminal (E).', target: function () { return mode === 'surface' ? { surf: 'terminal' } : { body: 'calder' }; }, done: function () { return !!save.flags.terminal; }, oc: 15 },
    { title: 'FIELD WORK', text: 'Scan three discoveries on Calder: creatures or sites. Hold right mouse on them until the ring fills.', target: function () { return mode === 'surface' ? null : { body: 'calder' }; }, done: function () { return codexCount('calder') >= 3; }, oc: 25 },
    { title: 'THE STONE OF DAWN', text: 'Old stones stand on Calder\'s western ridge. Find the ruin of the Quiet and scan its resonance stone.', target: function () { return mode === 'surface' && surf.id === 'calder' ? { surf: 'quiet' } : { body: 'calder' }; }, done: function () { return !!save.frags.calder; }, oc: 40 },
    { title: 'THE RED WORLD', text: 'The stone sang of a red world. Drift to Vask (J with Vask targeted) and find the Stone of Rust.', target: function () { return mode === 'surface' && surf.id === 'vask' ? { surf: 'quiet' } : { body: 'vask' }; }, done: function () { return !!save.frags.vask; }, oc: 45 },
    { title: 'OUTBOUND', text: 'The next stones are past the Scatter. Mine ore there (hold right mouse on bronze-veined rock), sell it at Tollgate Depot and fit the Drift Drive Mk II.', target: function () { return L('drive') ? null : (save.ore >= 20 || save.scrip >= 900) ? { body: 'tollgate' } : { body: 'scatter' }; }, done: function () { return L('drive') >= 1; }, oc: 40 },
    { title: 'WHITE SILENCE', text: 'Fit Arctic thermal lining, then fly out to Ossyra, the ice moon of Maelis, and scan the Stone of Frost.', target: function () { return mode === 'surface' && surf.id === 'ossyra' ? { surf: 'quiet' } : { body: 'ossyra' }; }, done: function () { return !!save.frags.ossyra; }, oc: 50 },
    { title: 'THE FURNACE', text: 'Pyre burns close to Auric. Fit ceramic heat shielding and Furnace lining, then scan the Stone of Embers.', target: function () { return mode === 'surface' && surf.id === 'pyre' ? { surf: 'quiet' } : { body: 'pyre' }; }, done: function () { return !!save.frags.pyre; }, oc: 60 },
    { title: 'THE LANTERN', text: 'Four stones, one song. It points at the derelict behind Maelis. Drive off the scrappers and dock with the Lantern.', target: function () { return { body: 'lantern' }; }, done: function () { return !!save.flags.lantern; }, oc: 120 },
    { title: 'FARPOINT', text: 'The way is open. Fill the codex, chart every site, max the Larkspur. The frontier is yours.', target: function () { return null; }, done: function () { return false; }, oc: 0 }
  ];

  var CONTROLS = {
    ship: '<b>Mouse</b><span>steer</span><b>W / S</b><span>throttle up / down</span><b>A / D</b><span>strafe</span><b>Space / C</b><span>rise / sink</span><b>Q / E</b><span>roll</span><b>Shift</b><span>boost</span>' +
      '<b>J</b><span>drift drive to the target</span><b>T</b><span>next nav target</span><b>Left mouse</b><span>pulse cannons</span><b>Right mouse</b><span>hold: scan or mine</span><b>F</b><span>dock · leave the ship when landed</span><b>G</b><span>landing gear</span>',
    foot: '<b>W A S D</b><span>walk</span><b>Shift</b><span>run</span><b>Space</b><span>jump · hold for jetpack</span><b>Right mouse</b><span>hold to scan</span><b>E</b><span>collect samples · talk · terminals</span><b>F</b><span>board the Larkspur</span>' +
      '<b>B</b><span>journal, codex and refits</span><b>M</b><span>map (click to set a waypoint)</span><b>Wheel</b><span>camera distance</span><b>Esc</b><span>pause</span>'
  };
  var pauseControls = '<b>Mouse</b><span>steer ship · look on foot</span><b>W / S</b><span>throttle (ship) · walk</span><b>A / D</b><span>strafe</span><b>Space / C</b><span>rise / sink · jetpack</span><b>Q / E</b><span>roll</span><b>Shift</b><span>boost · run</span>' +
    '<b>J</b><span>drift drive</span><b>T</b><span>next target</span><b>Left mouse</b><span>cannons</span><b>Right mouse (hold)</b><span>scan / mine</span><b>E</b><span>collect · talk · use</span><b>F</b><span>dock · board · leave ship</span><b>G</b><span>landing gear</span><b>B</b><span>journal</span><b>M</b><span>map</span>';

  ctx = K.start({
    id: 'farpoint', name: 'FARPOINT', root: '../../',
    stage: { fov: S.get('fov') || 70, near: 0.3, far: 60000, clear: 0x000000, shadows: true, bloom: { strength: 0.45, radius: 0.6, threshold: 0.95 }, grade: { uExposure: 1.0, uSat: 1.06, uContrast: 1.06, uLift: [0.004, 0.006, 0.012], uVignette: 0.3, uCA: 0.0011, uGrain: 0.016 } },
    controls: pauseControls,
    onEscape: function () { if (panel) { closePanel(); return true; } return false; },
    build: build, update: update, ready: ready
  });

  /* ---------------------------------------------------------------- build */
  function build(c) {
    ctx = c; scene = c.scene; camera = c.camera;
    save = K.save.get('fp', null) || {};
    ['up', 'codex', 'frags', 'flags', 'visited', 'samples'].forEach(function (k) { save[k] = save[k] || {}; });
    save.scrip = save.scrip || 0; save.ore = save.ore || 0; save.data = save.data || 0; save.quest = save.quest || 0; save.kills = save.kills || 0;
    HUD.init();
    if (OASIS.Kit.Look) look = OASIS.Kit.Look(c.stage, { sky: false, sun: { dir: [1, 0.2, 0], intensity: 3.2, color: 0xfff1dc, range: 60, ambient: 0.22 }, ao: true, godrays: true, autoExposure: 0.55, godrayStrength: 0.4 });
    else { var dl = new THREE.DirectionalLight(0xfff1dc, 3); scene.add(dl); scene.add(new THREE.HemisphereLight(0xbfd6ff, 0x222222, 0.3)); look = { sunLight: dl, setSun: function (d, i, cl) { dl.position.set(d[0], d[1], d[2]).multiplyScalar(100); if (i != null) dl.intensity = i; if (cl != null) dl.color.set(cl); }, setFog: function () {}, shadows: function () {}, passes: null }; }
    pmrem = new THREE.PMREMGenerator(c.stage.renderer);
    space = FP.Space(scene);
    var es = new THREE.Scene(), esky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), space.sky.material); es.add(esky);
    var sunCard = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(30, 24, 18) })); sunCard.position.set(80, 20, 0); es.add(sunCard);
    envSpace = pmrem.fromScene(es, 0.02).texture;
    ship = FP.buildShip(); scene.add(ship);
    me = FP.buildSurveyor(); me.traverse(function (m) { if (m.isMesh) m.castShadow = true; }); me.visible = false; scene.add(me);
    dust = makeDust(); sparks = K.Particles(scene, 1500, {}); flames = K.Particles(scene, 600, {});
    buildBolts(); FP.droneGeo = droneGeo();
    // start: a few hundred metres off Farpoint Station, Calder below
    var fpS = FP.byId.farpoint, cal = FP.byId.calder;
    if (save.space && save.space.pos) { sh.pos.fromArray(save.space.pos); sh.aim.fromArray(save.space.aim); }
    else { sh.pos.copy(fpS.p).add(t1.set(-260, 140, 760)); lookQ(sh.aim, t2.subVectors(cal.p, sh.pos).normalize(), Y); sh.aim.multiply(tq.setFromAxisAngle(Y, 0.55)); }
    sh.q.copy(sh.aim);
    enterSpaceLook();
    // HUD bars
    c.hud.compass(false);
    var bars = c.hud;
    FP.bars = { a: bars.bar('a', 'HULL', '#8fd8ff'), b: bars.bar('b', 'SHIELD', '#c8b4ff'), c: bars.bar('c', 'O2', '#7dffb2') };
    c.stage.renderer.domElement.addEventListener('wheel', function (e) { cam.zoom = U.clamp(cam.zoom + Math.sign(e.deltaY) * 0.1, 0.6, 2.2); }, { passive: true });
    HUD.onAct = onAct;
    amb.space = K.audio.loop({ freq: 140, type: 'lowpass', lfo: 0.05, vol: 0.4 });
    amb.wind = K.audio.loop({ freq: 600, type: 'bandpass', lfo: 0.11, vol: 0.4, q: 0.6 });
    amb.thrust = K.audio.loop({ freq: 900, type: 'lowpass', vol: 0.35, bus: 'sfx' });
    engine = K.audio.engine({ base: 34, range: 60, vol: 0.05, type: 'sawtooth' });
    window.FPDBG = { sh: sh, ft: ft, save: save, ctx: c, space: space, get surf() { return surf; }, get mode() { return mode; }, get onFoot() { return onFoot; }, get docked() { return docked; }, get dockAnim() { return dockAnim; }, get panel() { return panel; }, openPanel: openPanel, land: debugLand, toSpace: function () { toSpace(); }, drones: drones, quests: QUESTS, go: startPlay, look: function () { return look; } };
    setInterval(persist, 5000); window.addEventListener('beforeunload', persist);
  }
  function persist() { if (mode === 'space' && !docked && !trans) save.space = { pos: sh.pos.toArray(), aim: sh.aim.toArray() }; K.save.set('fp', save); }

  function ready(c) {
    c.setUI(true);
    HUD.intro(CONTROLS, startPlay);
  }
  function startPlay() {
    if (started) return; started = true; ctx.setUI(false);
    ctx.hud.center('interplanetary frontier', 'FARPOINT', 3800);
    setTimeout(showQuest, 4000);
    var tips = ['<kbd>W</kbd> throttle up · mouse to steer · <kbd>S</kbd> to slow down', 'The diamond markers are worlds and stations. <kbd>T</kbd> picks a target · <kbd>J</kbd> drift drive for long hops', 'Hold <kbd>RMB</kbd> on anything new to scan it · <kbd>B</kbd> journal · <kbd>M</kbd> map'];
    tips.forEach(function (tp, i) { setTimeout(function () { ctx.hud.hint(tp); }, 1600 + i * 5600); });
    setTimeout(function () { ctx.hud.hint(null); }, 1600 + tips.length * 5600);
  }
  function showQuest() { var q = QUESTS[Math.min(save.quest, QUESTS.length - 1)]; ctx.hud.objective(q.title, q.text); lastQuest = save.quest; }

  /* ---------------------------------------------------------------- helpers */
  function lookQ(out, fwd, up) { var m = new THREE.Matrix4(), r = new V3().crossVectors(up, fwd).normalize(), u = new V3().crossVectors(fwd, r); m.makeBasis(r, u, fwd); return out.setFromRotationMatrix(m); }
  function fwdOf(q, out) { return (out || new V3()).copy(Z).applyQuaternion(q); }
  function upOf(q, out) { return (out || new V3()).copy(Y).applyQuaternion(q); }
  function warn(t, s) { HUD.warn(t); warnT = s || 2.5; }
  function toast(h) { ctx.hud.toast(h); }
  function earnOC(n, why, key) { if (n > 0) K.oc.earn(n, why, key); }
  function scrip(n, why) { save.scrip = Math.max(0, save.scrip + n); if (n > 0) { toast('+' + n + ' scrip · ' + why); K.audio.coin(); } }
  function onPad() { return surf && surf.pad && Math.hypot(sh.pos.x - surf.pad.x, sh.pos.z - surf.pad.z) < surf.pad.r + 4; }
  function render2screen(p) {
    var v = t3.copy(p).project(camera), W = ctx.stage.width, H = ctx.stage.height, behind = v.z > 1;
    var x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H;
    if (behind) { x = W - x; y = H - y; }
    var m = 40, out = behind || x < m || x > W - m || y < m || y > H - m;
    if (out) { var cx = W / 2, cy = H / 2, dx = x - cx, dy = y - cy, k = Math.min((cx - m) / Math.max(1e-3, Math.abs(dx)), (cy - m) / Math.max(1e-3, Math.abs(dy))); if (behind || k < 1) { x = cx + dx * Math.min(k, 1e4); y = cy + dy * Math.min(k, 1e4); } }
    return { x: x, y: y, behind: out };
  }

  /* ---------------------------------------------------------------- looks per mode */
  function enterSpaceLook() {
    scene.environment = envSpace;
    if (look.setFog) look.setFog(null);
    if (look.hemi) { look.hemi.color.set(0x8090a8); look.hemi.groundColor.set(0x101014); }
    camera.far = 60000; camera.near = 0.3; camera.updateProjectionMatrix();
    ctx.stage.grade.uniforms.uExposure.value = 1.0;
    if (look.passes) { var cu = look.passes.composite.uniforms; cu.uKey.value = 0.3; cu.uAEMax.value = 1.25; cu.uAEMin.value = 0.5; }
  }
  function surfaceEnv(sf) {
    if (sf.env) return sf.env;
    var es = new THREE.Scene(), m = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), sf.sky.material); es.add(m);
    var gnd = new THREE.Mesh(new THREE.CircleGeometry(100, 24).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color().fromArray(sf.R.ground).multiplyScalar(0.6) })); gnd.position.y = -8; es.add(gnd);
    sf.env = pmrem.fromScene(es, 0.02).texture; return sf.env;
  }
  function enterSurfaceLook(sf) {
    var R = sf.R, d = new V3().fromArray(R.sun).normalize();
    scene.environment = surfaceEnv(sf);
    look.setSun([d.x, d.y, d.z], R.sunI, R.sunCol);
    if (look.sunLight) look.sunLight.visible = true;
    if (look.hemi) { look.hemi.color.setRGB(R.zen[0] * 1.6 + 0.2, R.zen[1] * 1.6 + 0.2, R.zen[2] * 1.6 + 0.2); look.hemi.groundColor.setRGB(R.ground[0], R.ground[1], R.ground[2]); look.hemi.intensity = 0.45; }
    look.setFog({ color: new THREE.Color().setRGB(R.hor[0] * 0.8, R.hor[1] * 0.8, R.hor[2] * 0.8).getHex(), density: R.fog * 0.45, height: 0, falloff: 0.003 });
    ctx.stage.grade.uniforms.uExposure.value = 0.82;
    camera.far = 20000; camera.near = 0.15; camera.updateProjectionMatrix();
    if (look.passes) { var cu = look.passes.composite.uniforms; cu.uKey.value = 0.18; cu.uAEMax.value = 1.2; cu.uAEMin.value = 0.4; }
  }
  /* point the look's sun at Auric from wherever the ship is (space can put the star below you) */
  function spaceSun() {
    var d = space.sunDir; look.setSun([d.x, d.y, d.z], 3.4, 0xfff0dc);
    if (look.sunLight) look.sunLight.visible = true;
    if (look.passes) look.passes.composite.uniforms.uSunCol.value.setRGB(1, 0.92, 0.8);
    if (look.hemi) look.hemi.intensity = 0.16;
  }

  /* ---------------------------------------------------------------- space dust (speed cue) */
  /* space dust: GPU field that wraps around the camera (kit fx.js). World-static motes give the same sense of speed the
     old CPU loop did (900 points moved and re-uploaded every frame), with no per-frame CPU work. */
  function makeDust() {
    if (K.Ambient) { var f = K.Ambient({ type: 'dust', color: 0x9fb4c8, count: 1100, size: 0.45, box: [400, 400, 400], speed: [0, 0, 0], turb: 0, opacity: 0.55, wind: 0, scene: scene }); return { pts: f.points, f: f }; }
    var n = 900, p = new Float32Array(n * 3); for (var i = 0; i < n * 3; i++) p[i] = (Math.random() - 0.5) * 400;
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    var pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x9fb4c8, size: 0.35, transparent: true, opacity: 0.6, depthWrite: false, map: K.glowTex() })); pts.frustumCulled = false; scene.add(pts);
    return { pts: pts, p: p, n: n };
  }
  function updateDust(dt, vel) {
    if (dust.f) return;
    var p = dust.p, dx = vel.x * dt, dy = vel.y * dt, dz = vel.z * dt;
    var big = Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 150;
    for (var i = 0; i < dust.n; i++) {
      var x = p[i * 3] - dx, y = p[i * 3 + 1] - dy, z = p[i * 3 + 2] - dz;
      if (big) { x = (Math.random() - 0.5) * 400; y = (Math.random() - 0.5) * 400; z = (Math.random() - 0.5) * 400; }
      if (x > 200) x -= 400; else if (x < -200) x += 400; if (y > 200) y -= 400; else if (y < -200) y += 400; if (z > 200) z -= 400; else if (z < -200) z += 400;
      p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
    }
    dust.pts.geometry.attributes.position.needsUpdate = true;
  }

  /* ---------------------------------------------------------------- bolts (player + scrappers) */
  var boltGeo, boltMatP, boltMatE;
  function buildBolts() {
    boltGeo = FP.lathe([[0.01, 1.6], [0.16, 1.2], [0.2, 0], [0.16, -1.2], [0.01, -1.6]], 8); boltGeo.rotateX(PI / 2);
    boltMatP = FP.glow(0x8fe0ff, 6); boltMatE = FP.glow(0xff5a3a, 6);
  }
  function fire(from, dir, vel, enemy) {
    var m = new THREE.Mesh(boltGeo, enemy ? boltMatE : boltMatP); scene.add(m);
    var b = { m: m, p: from.clone(), v: dir.clone().multiplyScalar(enemy ? 420 : 950).add(vel), life: enemy ? 3 : 1.6, enemy: enemy };
    m.quaternion.setFromUnitVectors(Z, dir); bolts.push(b);
    K.audio.tone(enemy ? 300 : 780, 0.12, { type: 'square', vol: enemy ? 0.025 : 0.035, slide: enemy ? 120 : 260, verb: false });
  }
  function updateBolts(dt, origin) {
    for (var i = bolts.length - 1; i >= 0; i--) {
      var b = bolts[i]; b.life -= dt; b.p.addScaledVector(b.v, dt); b.m.position.copy(b.p).sub(origin);
      var hit = false;
      if (b.enemy) {
        if (!onFoot && b.p.distanceTo(sh.pos) < 7) { hit = true; damageShip(0.09, 'fire'); }
      } else {
        for (var d = 0; d < drones.length; d++) if (b.p.distanceTo(drones[d].p) < 7) { hit = true; hitDrone(drones[d]); break; }
        if (!hit && mode === 'space') { var rr = space.rayRock(b.p, t1.copy(b.v).normalize(), b.v.length() * dt + 1); if (rr && rr.dist < b.v.length() * dt) hit = true; }
        if (!hit && mode === 'surface' && surf && b.p.y < surf.ground(b.p.x, b.p.z)) hit = true;
      }
      if (hit) spark(b.p, b.enemy ? 0xff7a4a : 0x9fe8ff, 14);
      if (hit || b.life <= 0) { scene.remove(b.m); bolts.splice(i, 1); }
    }
  }
  function spark(worldP, col, n) {
    var o = mode === 'space' ? sh.pos : FP.ORIGIN;
    sparks.mesh.position.copy(fxAnchor).sub(o);
    for (var i = 0; i < n; i++) sparks.spawn(worldP.x - fxAnchor.x, worldP.y - fxAnchor.y, worldP.z - fxAnchor.z, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, col, 0.4 + Math.random() * 0.6, 0.5 + Math.random() * 0.8, 0, 2);
  }

  /* ---------------------------------------------------------------- scrapper drones */
  function droneGeo() {
    var it = [{ geo: FP.rbox(2.2, 1.6, 2.6, 0.45), color: 0x3a3632 }];
    for (var a = 0; a < 3; a++) {
      var an = a / 3 * PI * 2, arm = FP.strut(new V3(0, 0, 0), new V3(Math.cos(an) * 2.6, Math.sin(an) * 2.6, -1.2), 0.18, 6); it.push({ geo: arm, color: 0x6a645a });
      var claw = FP.lathe([[0.01, 0], [0.3, 0.2], [0.2, 0.9], [0.01, 1.2]], 6); claw.rotateX(-PI / 2); claw.translate(Math.cos(an) * 2.6, Math.sin(an) * 2.6, -1.2); it.push({ geo: claw, color: 0x8a7a5a });
    }
    var eye = new THREE.SphereGeometry(0.42, 14, 10); eye.translate(0, 0, 1.25); it.push({ geo: eye, color: 0xff3020, emissive: 2.4 });
    var thr = new THREE.CircleGeometry(0.5, 12); thr.rotateY(PI); thr.translate(0, 0, -1.32); it.push({ geo: thr, color: 0xffa060, emissive: 2 });
    for (var p = 0; p < 4; p++) { var pl = FP.rbox(0.9, 0.12, 1.4, 0.05); pl.translate(p < 2 ? (p ? 1 : -1) * 1.1 : 0, p >= 2 ? (p === 2 ? 1 : -1) * 0.82 : 0, 0); it.push({ geo: pl, color: 0xd8662a }); }
    return K.merge(it);
  }
  var droneMat;
  function spawnDrone(p) {
    droneMat = droneMat || FP.hullMat({ panel: 3, rough: 0.6, metal: 0.5, grime: 0.8 });
    var m = new THREE.Mesh(FP.droneGeo, droneMat); m.castShadow = true; m.scale.setScalar(1.3); scene.add(m);
    drones.push({ m: m, p: p.clone(), v: new V3(), hp: 4, cd: 2 + Math.random() * 2, orb: Math.random() * 6, home: p.clone() });
  }
  function hitDrone(d) {
    d.hp--; ctx.hud.hitmarker(d.hp <= 0); K.audio.tone(200, 0.08, { type: 'square', vol: 0.03 });
    if (d.hp <= 0) {
      spark(d.p, 0xffb060, 60); spark(d.p, 0xffffff, 20); K.audio.thud(1.2); K.audio.noise(0.9, { vol: 0.15, freq: 900, slide: 80 });
      scene.remove(d.m); drones.splice(drones.indexOf(d), 1); save.kills++; scrip(60, 'scrapper salvage');
      if (save.kills === 1) earnOC(15, 'FARPOINT · first scrapper down', 'first-kill');
      if (save.kills === 10) earnOC(40, 'FARPOINT · ten scrappers', 'kills-10');
    }
  }
  var droneSpawnT = 0;
  function updateDrones(dt, t) {
    if (mode !== 'space') { drones.slice().forEach(function (d) { scene.remove(d.m); }); drones.length = 0; return; }
    // spawn rules: the Scatter after you've been told to mine there, and the Lantern before it wakes
    droneSpawnT -= dt;
    var belt = FP.byId.scatter, lan = FP.byId.lantern;
    if (droneSpawnT <= 0) {
      droneSpawnT = 6;
      if (save.quest >= 5 && sh.pos.distanceTo(belt.p) < belt.radius && drones.length < 3) { spawnDrone(t1.copy(sh.pos).add(t2.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(1400))); droneSpawnT = 25; warn('SCRAPPER DRONES INBOUND', 3); }
      if (save.quest >= 8 && !save.flags.lantern && sh.pos.distanceTo(lan.p) < 4000 && drones.length === 0 && !save.flags.lanternClear) { for (var i = 0; i < 6; i++) spawnDrone(t1.copy(lan.p).add(t2.set(Math.cos(i) * 500, (i % 3 - 1) * 150, Math.sin(i) * 500))); warn('THE LANTERN IS GUARDED', 3); save.flags.lanternWave = true; droneSpawnT = 9999; }
    }
    if (save.flags.lanternWave && !save.flags.lanternClear && drones.length === 0) { save.flags.lanternClear = true; toast('The Lantern\'s guard is down. <b>Dock with it (F)</b>'); }
    drones.forEach(function (d) {
      d.orb += dt * 0.4;
      var want = t1.copy(sh.pos).add(t2.set(Math.cos(d.orb) * 220, Math.sin(d.orb * 0.7) * 80, Math.sin(d.orb) * 220));
      var dist = d.p.distanceTo(sh.pos);
      if (dist > 3500) want.copy(d.home);
      var acc = t2.subVectors(want, d.p).normalize().multiplyScalar(120);
      d.v.addScaledVector(acc, dt); d.v.multiplyScalar(Math.exp(-dt * 0.6)); if (d.v.length() > 240) d.v.setLength(240);
      d.p.addScaledVector(d.v, dt);
      d.m.position.copy(d.p).sub(sh.pos);
      var toP = t3.subVectors(sh.pos, d.p).normalize();
      tq.setFromUnitVectors(Z, toP); d.m.quaternion.slerp(tq, Math.min(1, dt * 4));
      d.cd -= dt;
      if (d.cd <= 0 && dist < 1100 && !docked && !onFoot) {
        d.cd = 1.6 + Math.random() * 1.6;
        var lead = t2.copy(sh.pos).addScaledVector(sh.vel, dist / 420).sub(d.p).normalize();
        lead.x += (Math.random() - 0.5) * 0.04; lead.y += (Math.random() - 0.5) * 0.04; lead.normalize();
        fire(d.p.clone().addScaledVector(lead, 3), lead, d.v.clone().multiplyScalar(0.3), true);
      }
    });
  }
  function damageShip(v, why) {
    var s = st(); if (sh.shield > 0) { var take = Math.min(sh.shield, v / s.shield); sh.shield -= take; v -= take * s.shield; }
    sh.hull -= v; sh.cool = 3; cam.shake = Math.min(1, cam.shake + 0.5); ctx.stage.grade.uniforms.uDamage.value = 0.6;
    if (sh.hull <= 0) shipLost(why);
  }
  function shipLost() {
    if (trans) return;
    trans = { t: 0, dur: 2.4, mid: function () {
      var lostOre = Math.floor(save.ore / 2); save.ore -= lostOre;
      if (mode === 'surface') leaveSurface();
      drift.on = false; sh.hull = 1; sh.shield = 1; sh.vel.set(0, 0, 0); sh.throttle = 0;
      var fpS = FP.byId.farpoint; sh.pos.copy(fpS.p).add(t1.set(-260, 140, 760)); lookQ(sh.aim, t2.subVectors(FP.byId.calder.p, sh.pos).normalize(), Y); sh.q.copy(sh.aim);
      ctx.hud.center('the larkspur was towed home', 'HULL BREACH', 3400); if (lostOre) toast('Lost ' + lostOre + ' ore in the salvage');
    } };
  }

  /* ---------------------------------------------------------------- ship flight */
  function steer(dt, atmo) {
    var inp = ctx.input, lk = inp.look(dt);
    if (atmo) { tq.setFromAxisAngle(Y, -lk.x); sh.aim.premultiply(tq); }
    else sh.aim.multiply(tq.setFromAxisAngle(Y, -lk.x));
    sh.aim.multiply(tq.setFromAxisAngle(X, lk.y));
    var roll = (inp.down('KeyE') ? 1 : 0) - (inp.down('KeyQ') ? 1 : 0);
    if (roll) sh.aim.multiply(tq.setFromAxisAngle(Z, roll * 1.6 * dt));
    if (atmo && !roll) {        // keep the wings level in the air
      var f = fwdOf(sh.aim, t1), r = t2.crossVectors(Y, f).normalize(), u = upOf(sh.aim, t3);
      var want = new V3().crossVectors(f, r).normalize(), ang = Math.atan2(t3.crossVectors(u, want).dot(f), u.dot(want));
      sh.aim.multiply(tq.setFromAxisAngle(Z, ang * Math.min(1, dt * 2.5)));
      var fy = fwdOf(sh.aim, t1).y; if (Math.abs(fy) > 0.92) sh.aim.multiply(tq.setFromAxisAngle(X, Math.sign(fy) * (Math.abs(fy) - 0.92) * 2));
    }
    sh.aim.normalize();
    sh.q.slerp(sh.aim, Math.min(1, dt * 5));
  }
  function flyShip(dt, atmo) {
    var inp = ctx.input, s = st(), boost = inp.down('ShiftLeft') || inp.down('ShiftRight');
    if (sh.landed) {
      sh.vel.set(0, 0, 0);
      if (inp.down('Space') || inp.down('KeyW')) { sh.landed = false; sh.vel.y = 6; toast('Lift off'); K.audio.noise(1.2, { vol: 0.08, freq: 500, slide: 1500 }); }
      else { var lk = inp.look(dt); sh.aim.premultiply(tq.setFromAxisAngle(Y, -lk.x * 0.5)); return; }
    }
    steer(dt, atmo);
    var thr = (inp.down('KeyW') ? 1 : 0) - (inp.down('KeyS') ? 1 : 0); if (inp.down('KeyX')) sh.throttle = 0;
    sh.throttle = U.clamp(sh.throttle + thr * dt * 0.7, atmo ? -0.25 : -0.3, 1);
    if (inp.padDown(7)) sh.throttle = Math.min(1, sh.throttle + dt); if (inp.padDown(6)) sh.throttle = Math.max(-0.3, sh.throttle - dt);
    var mv = inp.move(), maxF = (atmo ? 170 : 280) * s.thrust * (boost ? 1.9 : 1);
    var vert = (inp.down('Space') ? 1 : 0) - (inp.down('KeyC') || inp.down('ControlLeft') ? 1 : 0);
    var local = t1.set(-mv.x * maxF * 0.35, vert * maxF * 0.35, sh.throttle * maxF);
    var want = local.applyQuaternion(sh.q);
    var acc = drift.on ? 0 : (atmo ? 1.6 : 1.1);
    sh.vel.lerp(want, 1 - Math.exp(-acc * dt));
    if (drift.on) driftFly(dt);
    sh.pos.addScaledVector(sh.vel, dt);
    var load = Math.abs(sh.throttle) + Math.abs(vert) * 0.5 + (boost ? 0.6 : 0);
    ship.userData.plumeMat.uniforms.uP.value = K.damp(ship.userData.plumeMat.uniforms.uP.value, drift.on ? 1.6 : 0.15 + Math.max(0, sh.throttle) * (boost ? 1.4 : 0.9), 6, dt);
    engine.set(Math.min(1, sh.vel.length() / 600), Math.min(1, load), !onFoot);
    amb.thrust.set(Math.min(1, load) * 0.5 + (drift.on ? 0.4 : 0), 400 + load * 900);
    // weapons
    sh.fireT = (sh.fireT || 0) - dt;
    if ((ctx.input.mouse.down[0] || inp.padDown(5)) && sh.fireT <= 0 && !drift.on && !ctx.uiMode) {
      sh.fireT = 0.14; sh.side = -(sh.side || 1);
      var f = fwdOf(sh.q, t2), o = t3.set(sh.side * 2.45, 0, 7).applyQuaternion(sh.q).add(sh.pos);
      fire(o, f, sh.vel, false);
    }
    // shields recharge
    sh.cool -= dt; if (sh.cool < 0) sh.shield = Math.min(1, sh.shield + dt * 0.08);
  }

  /* ---------------------------------------------------------------- drift drive */
  function clearance() {
    var best = 1e12, who = null;
    FP.BODIES.forEach(function (b) { if (b.kind === 'belt') return; var d = b.p.distanceTo(sh.pos) - (b.kind === 'planet' ? b.radius : 300); if (d < best) { best = d; who = b; } });
    var ds = sh.pos.length() - FP.STAR.radius * 1.6; if (ds < best) { best = ds; who = { name: 'AURIC', id: 'auric' }; }
    return { d: best, b: who };
  }
  function toggleDrift() {
    if (mode !== 'space' || docked) return;
    if (drift.on || drift.spool > 0) { dropDrift('Drift disengaged'); return; }
    var c = clearance();
    if (c.d < 1400) { warn('TOO CLOSE TO ' + c.b.name + ' TO DRIFT', 2.5); K.audio.tone(180, 0.3, { type: 'square', vol: 0.04 }); return; }
    if (!L('drive') && sh.pos.length() > 135000) { warn('DRIFT DRIVE MK II NEEDED OUT HERE', 3); return; }
    drift.spool = 1.4; K.audio.tone(110, 1.4, { type: 'sawtooth', vol: 0.05, slide: 440 }); toast('Drift drive spooling');
  }
  function dropDrift(msg) {
    if (!drift.on && drift.spool <= 0) return;
    drift.on = false; drift.spool = 0; sh.vel.copy(fwdOf(sh.q, t1)).multiplyScalar(260); sh.throttle = 0.9; if (msg) toast(msg);
    K.audio.noise(0.8, { vol: 0.12, freq: 2000, slide: 200 }); cam.shake = 0.6;
  }
  function driftFly(dt) {
    var c = clearance(), f = fwdOf(sh.q, t1);
    var want = U.clamp(c.d * 0.55, 600, L('drive') >= 2 ? 60000 : 32000);
    drift.v = K.damp(drift.v, want, drift.v < want ? 0.8 : 4, dt);
    sh.vel.copy(f).multiplyScalar(drift.v);
    if (c.d < 1200) { dropDrift('Dropped out near ' + c.b.name); return; }
    if (!L('drive') && sh.pos.length() > 135000) { dropDrift(); warn('DRIFT FIELD COLLAPSED · DRIVE MK II NEEDED PAST THE SCATTER', 4); return; }
    var tb = navTarget && FP.byId[navTarget];
    if (tb) { var dt2 = tb.p.distanceTo(sh.pos) - (tb.kind === 'planet' ? tb.radius : 0), toward = t2.subVectors(tb.p, sh.pos).normalize().dot(f); if (dt2 < Math.max(2500, (tb.radius || 0) * 1.2) && toward > 0.5) dropDrift('Arrived: ' + tb.name); }
  }

  /* ---------------------------------------------------------------- space step */
  function spaceStep(dt, t) {
    if (dockAnim) { stepDock(dt); }
    else if (!docked && !entry) {
      if (drift.spool > 0) { drift.spool -= dt; cam.shake = Math.max(cam.shake, 0.25); if (drift.spool <= 0) { drift.on = true; drift.v = Math.max(600, sh.vel.length()); K.audio.noise(1.4, { vol: 0.14, freq: 300, slide: 3000 }); } }
      flyShip(dt, false);
      // bodies: entry, hazards, collisions
      FP.BODIES.forEach(function (b) {
        var d = b.p.distanceTo(sh.pos);
        if (b.kind === 'planet') {
          var alt = d - b.radius;
          if (b.land && alt < b.radius * 0.22 && !trans) beginEntry(b);
          else if (!b.land && alt < b.radius * 0.06) { warn('MAELIS: CRUSHING ATMOSPHERE · PULL UP', 1); damageShip(dt * 0.3, 'giant'); sh.vel.addScaledVector(t1.subVectors(sh.pos, b.p).normalize(), dt * 400); }
        } else if (b.kind === 'station') {
          var rr = b.style === 'hub' ? 150 : b.style === 'depot' ? 110 : 160;
          if (d < rr) { sh.pos.copy(b.p).add(t1.subVectors(sh.pos, b.p).setLength(rr)); if (sh.vel.length() > 60) damageShip(0.08, 'collision'); sh.vel.multiplyScalar(-0.3); }
        }
      });
      var ds = sh.pos.length(); if (ds < FP.STAR.radius * 1.5) { warn('AURIC: HULL TEMPERATURE CRITICAL', 1); damageShip(dt * 0.25, 'star'); sh.vel.addScaledVector(t1.copy(sh.pos).normalize(), dt * 600); }
      // asteroids
      var belt = FP.byId.scatter;
      if (sh.pos.distanceTo(belt.p) < belt.radius + 400) space.rocks.forEach(function (r) {
        var w = space.rockWorld(r, t1), d = w.distanceTo(sh.pos);
        if (d < r.r + 6) { var n = t2.subVectors(sh.pos, w).normalize(); sh.pos.copy(w).addScaledVector(n, r.r + 6); var vn = sh.vel.dot(n); if (vn < 0) { if (-vn > 40) damageShip(Math.min(0.3, -vn / 600), 'rock'); sh.vel.addScaledVector(n, -vn * 1.4); } if (drift.on) dropDrift(); }
      });
    }
    if (entry) stepEntry(dt);
    space.update(sh.pos, camera, dt, t);
    spaceSun();
    updateDust(dt, sh.vel);
    if (ctx && ctx.stage.look) ctx.stage.look.motionBlur = onFoot || sh.landed ? 0 : Math.max(0, Math.min(0.5, (sh.vel.length() - 120) / 900)) + (drift.on ? 0.25 : 0);
    // the Lantern awakening
    if (save.flags.lantern) { var ln = space.nodeOf('lantern').obj.userData; ln.glyphMat.color.setRGB(2.6, 1.6, 0.6); ln.heart.material.color.setRGB(3.2, 1.9, 0.8); space.nodeOf('lantern').spin = 0.03; }
    // docking prompt
    var near = nearestStation();
    if (!docked && !dockAnim && !entry && near && !drift.on) ctx.hud.prompt('<kbd>F</kbd> dock with ' + near.name);
    else if (!docked) ctx.hud.prompt(null);
    if (ctx.input.hit('KeyF') && near && !docked && !dockAnim && !drift.on && !entry) startDock(near);
    if (ctx.input.hit('KeyJ')) toggleDrift();
    // ship rendered at the origin
    ship.position.set(0, 0, 0); ship.quaternion.copy(sh.q); ship.visible = true; ship.userData.gear.visible = false;
  }
  function nearestStation() {
    var best = null;
    FP.BODIES.forEach(function (b) { if (b.kind === 'station' && b.dock && b.p.distanceTo(sh.pos) < 900 && sh.vel.length() < 140) best = b; });
    return best;
  }
  function dockWorld(b, out) {
    var e = space.nodeOf(b.id), o = e.obj;
    o.updateMatrixWorld(true);
    var p = o.localToWorld(b.dockLocal.clone());           // render space (k = 1 when this close)
    return (out || new V3()).copy(p).divideScalar(e.k || 1).add(sh.pos);
  }
  function startDock(b) {
    if (b.id === 'lantern' && save.quest < 8) { warn('NO RESPONSE FROM THE LANTERN', 2.5); return; }
    if (b.id === 'lantern' && !save.flags.lanternClear && !save.flags.lantern) { warn('CLEAR THE SCRAPPERS FIRST', 2.5); return; }
    dockAnim = { b: b, t: 0, from: sh.pos.clone(), q0: sh.q.clone() }; sh.vel.set(0, 0, 0); sh.throttle = 0;
    K.audio.tone(440, 0.2, { type: 'triangle', vol: 0.05 }); K.audio.tone(660, 0.3, { type: 'triangle', vol: 0.05, delay: 0.15 }); toast('Docking clamps engaged');
  }
  function stepDock(dt) {
    var a = dockAnim; a.t += dt / 3; var k = a.t * a.t * (3 - 2 * a.t);
    var dp = dockWorld(a.b, t1); sh.pos.lerpVectors(a.from, dp, Math.min(1, k));
    lookQ(tq2, t2.subVectors(a.b.p, sh.pos).normalize(), Y); sh.q.slerpQuaternions(a.q0, tq2, Math.min(1, k)); sh.aim.copy(sh.q);
    if (a.t >= 1) {
      dockAnim = null; docked = a.b;
      if (a.b.id === 'lantern') awakenLantern(); else openPanel('station', 'trade');
      scanFree('s-' + a.b.id);
    }
  }
  function undock() {
    if (!docked) return; var b = docked; docked = null; closePanel(true);
    var out = t1.subVectors(sh.pos, b.p).normalize(); sh.pos.addScaledVector(out, 120); sh.vel.copy(out).multiplyScalar(40); lookQ(sh.aim, out, Y); sh.q.copy(sh.aim); sh.throttle = 0.25;
    sh.hull = 1; sh.shield = 1; toast('Undocked from ' + b.name);
  }

  /* ---------------------------------------------------------------- the Lantern */
  function awakenLantern() {
    if (save.flags.lantern) { openPanel('station', 'codex'); return; }
    ctx.setUI(true);
    var lines = [
      ['THE LANTERN', 'Four stones sang, and you followed the song. We hear you.'],
      ['THE LANTERN', 'We were the Quiet. We built this light, and then we went ahead into the dark.'],
      ['THE LANTERN', 'We left the stones so that whoever came after would not be alone out here.'],
      ['THE LANTERN', 'Your drive is open now. Go as far as you like. The frontier does not end at Maelis.']
    ];
    lines.forEach(function (l, i) { setTimeout(function () { ctx.hud.say(l[0], l[1], 5200); K.audio.voice(77, l[1], { pitch: 95 }); }, 600 + i * 5600); });
    var t0 = performance.now();
    (function glow() { var k = Math.min(1, (performance.now() - t0) / 20000), ln = space.nodeOf('lantern').obj.userData; ln.glyphMat.color.setRGB(0.25 + k * 2.4, 0.18 + k * 1.4, 0.07 + k * 0.5); ln.heart.material.color.setRGB(0.3 + k * 2.9, 0.18 + k * 1.7, 0.08 + k * 0.7); if (k < 1) requestAnimationFrame(glow); })();
    setTimeout(function () {
      save.flags.lantern = true; save.up.drive = 2; K.audio.success();
      ctx.hud.center('the signal is answered', 'THE LANTERN WAKES', 4200);
      toast('<b>Lantern Drive</b> fitted: drift anywhere, twice as fast');
      ctx.setUI(false); undock();
    }, 600 + lines.length * 5600);
  }

  /* ---------------------------------------------------------------- atmospheric entry and leaving */
  function beginEntry(b) {
    if (b.need.heat && L('heat') < b.need.heat) { warn('HEAT SHIELDING NEEDED FOR ' + b.name, 3); sh.vel.addScaledVector(t1.subVectors(sh.pos, b.p).normalize(), 220); sh.throttle = 0; return; }
    if (b.need.drive && L('drive') < b.need.drive && !save.visited[b.id]) { /* reaching it is the test; landing is fine */ }
    if (drift.on) dropDrift();
    entry = { b: b, t: 0 };
    K.audio.noise(2.6, { vol: 0.2, freq: 400, slide: 2400 }); toast('Entering the atmosphere of <b>' + b.name + '</b>');
  }
  function stepEntry(dt) {
    entry.t += dt; var k = entry.t / 2.4;
    HUD.heat(Math.min(1, k * 1.4) * (1 - Math.max(0, k - 0.8) * 5));
    cam.shake = Math.max(cam.shake, 0.5 * Math.min(1, k * 2));
    var f = fwdOf(sh.q, t1);
    flames.mesh.position.set(0, 0, 0);
    for (var i = 0; i < 10; i++) flames.spawn(f.x * 7 + (Math.random() - 0.5) * 3, f.y * 7 + (Math.random() - 0.5) * 3, f.z * 7 + (Math.random() - 0.5) * 3, -f.x * 60 + (Math.random() - 0.5) * 10, -f.y * 60, -f.z * 60, Math.random() > 0.5 ? 0xff8a3a : 0xffd080, 0.3, 1.2 + Math.random(), 0, 1);
    ctx.hud.fade(Math.max(0, (k - 0.7) / 0.3));
    if (entry.t >= 2.4) { var b = entry.b; entry = null; HUD.heat(0); toSurface(b); }
  }
  function toSurface(b) {
    ctx.hud.fade(1);
    setTimeout(function () {
      if (!surfs[b.id]) { surfs[b.id] = FP.Surface(scene, b.id); }
      surf = surfs[b.id]; Object.keys(surfs).forEach(function (k) { surfs[k].show(k === b.id); });
      mode = 'surface'; sh.planet = b; space.show(false); dust.pts.visible = false;
      enterSurfaceLook(surf);
      var gx = -200, gz = -1300, gy = 0; for (var gi = 0; gi <= 10; gi++) gy = Math.max(gy, surf.ground(gx + (surf.pad.x - gx) * gi / 10, gz + (surf.pad.z - gz) * gi / 10));
      sh.pos.set(gx, Math.max(gy + 160, surf.ground(gx, gz) + 300), gz);
      lookQ(sh.aim, t1.set(surf.pad.x - gx, 0, surf.pad.z - gz).normalize(), Y); sh.q.copy(sh.aim); sh.vel.copy(fwdOf(sh.q, t2)).multiplyScalar(70); sh.throttle = 0.3;
      sh.landed = false; drones.forEach(function (d) { scene.remove(d.m); }); drones.length = 0;
      ctx.stage.warm();
      ctx.hud.center(b.name.toLowerCase(), surf.R.settle, 3600);
      if (!save.visited[b.id]) { save.visited[b.id] = true; earnOC(10, 'FARPOINT · first landing on ' + b.name, 'land-' + b.id); }
      setTimeout(function () { ctx.hud.fade(0); }, 200);
    }, 60);
  }
  function leaveSurface() {
    if (!surf) return; surf.show(false); var b = sh.planet; mode = 'space'; space.show(true); dust.pts.visible = true; onFoot = false; me.visible = false;
    enterSpaceLook();
    var dir = b.siteDir || t1.set(0, 1, 0);
    sh.pos.copy(b.p).addScaledVector(dir, b.radius + Math.max(1800, b.radius * 0.45));
    lookQ(sh.aim, dir, Math.abs(dir.y) > 0.9 ? X : Y); sh.q.copy(sh.aim); sh.vel.copy(dir).multiplyScalar(160); sh.throttle = 0.6; sh.landed = false;
    surf = null; ship.userData.spot.intensity = 0;
  }
  function toSpace() {
    if (trans) return;
    trans = { t: 0, dur: 1.6, mid: function () { leaveSurface(); toast('Orbit of <b>' + sh.planet.name + '</b>'); } };
  }
  function debugLand(id) { var b = FP.byId[id || 'calder']; toSurface(b); }

  /* ---------------------------------------------------------------- surface: the ship in the air */
  function surfaceShipStep(dt, t) {
    var R = surf.R;
    if (!onFoot) {
      flyShip(dt, true);
      var g = surf.ground(sh.pos.x, sh.pos.z), alt = sh.pos.y - g, spd = sh.vel.length();
      var padTop = onPad() ? surf.pad.y : -1e9; var floor = Math.max(g, padTop);
      if (sh.gearAuto) sh.gear = alt < 45 && spd < 60;
      var clear = sh.gear ? 2.15 : 1.0;
      if (sh.pos.y < floor + clear) {
        var vy = sh.vel.y; sh.pos.y = floor + clear;
        if (!sh.landed && (vy < -18 || spd > 60)) { damageShip(Math.min(0.5, (Math.abs(vy) + spd * 0.3) / 160), 'crash'); spark(sh.pos, 0xffc080, 30); K.audio.thud(1.4); sh.vel.multiplyScalar(-0.2); sh.vel.y = Math.abs(vy) * 0.3; }
        else if (!sh.landed && sh.gear && spd < 22) { sh.landed = true; sh.vel.set(0, 0, 0); sh.throttle = 0; var f = fwdOf(sh.aim, t1); f.y = 0; f.normalize(); lookQ(sh.aim, f, Y); K.audio.thud(0.6); toast(onPad() ? 'Landed at <b>' + R.settle + '</b>' : 'Touchdown'); }
        else if (!sh.landed) { sh.vel.y = Math.max(0, sh.vel.y); }
      }
      if (sh.landed) { sh.q.slerp(sh.aim, Math.min(1, dt * 4)); sh.pos.y = floor + 2.15; }
      surf.colliders.forEach(function (c) { var dx = sh.pos.x - c.x, dz = sh.pos.z - c.z, d = Math.hypot(dx, dz), rr = c.r + 5; if (d < rr && sh.pos.y < c.y + c.h + 1) { sh.pos.x = c.x + dx / (d || 1) * rr; sh.pos.z = c.z + dz / (d || 1) * rr; if (spd > 40) damageShip(0.1, 'crash'); sh.vel.multiplyScalar(0.4); } });
      var lim = surf.HALF - 80; if (Math.abs(sh.pos.x) > lim || Math.abs(sh.pos.z) > lim) { warn('EDGE OF THE SURVEY ZONE · CLIMB TO LEAVE ORBIT', 1.5); sh.pos.x = U.clamp(sh.pos.x, -lim - 40, lim + 40); sh.pos.z = U.clamp(sh.pos.z, -lim - 40, lim + 40); sh.vel.x *= 0.9; sh.vel.z *= 0.9; }
      if (alt > 1300 && !trans) toSpace(); else if (alt > 950) warn('CLIMBING TO ORBIT', 0.3);
      if (R.lava != null && sh.pos.y < R.lava + 2) { sh.pos.y = R.lava + 2; damageShip(dt * 0.4, 'lava'); }
      if (sh.landed && ctx.input.hit('KeyF')) exitShip();
      else if (sh.landed) ctx.hud.prompt('<kbd>F</kbd> step outside · <kbd>Space</kbd> lift off');
      else ctx.hud.prompt(alt < 60 && spd < 30 ? '<kbd>C</kbd> sink to land' + (sh.gear ? '' : ' · <kbd>G</kbd> gear') : null);
      if (ctx.input.hit('KeyG')) { sh.gearAuto = false; sh.gear = !sh.gear; toast('Landing gear ' + (sh.gear ? 'down' : 'up')); }
      if (ctx.input.hit('KeyJ')) warn('NO DRIFT IN AN ATMOSPHERE · CLIMB TO ORBIT', 2);
    } else {
      engine.set(0, 0, false); amb.thrust.set(0);
      ship.userData.plumeMat.uniforms.uP.value = K.damp(ship.userData.plumeMat.uniforms.uP.value, 0, 3, dt);
    }
    ship.position.copy(sh.pos); ship.quaternion.copy(sh.q); ship.userData.gear.visible = sh.gear || sh.landed;
    var dark = surf.R.sun[1] < 0.25; ship.userData.spot.intensity = dark && !onFoot ? 2.5 : 0;
  }
  function exitShip() {
    onFoot = true; me.visible = true; var r = t1.set(-1, 0, 0).applyQuaternion(sh.q); r.y = 0; r.normalize();
    ft.pos.copy(sh.pos).addScaledVector(r, 5.5); ft.pos.y = surf.ground(ft.pos.x, ft.pos.z); ft.vel.set(0, 0, 0); ft.o2 = 1; ft.jet = 1;
    var f = fwdOf(sh.q, t2); ft.yaw = Math.atan2(f.x, f.z); ft.face = ft.yaw; ft.pitch = 0.2;
    K.audio.noise(0.5, { vol: 0.08, type: 'highpass', freq: 1500 }); ctx.hud.prompt(null);
  }
  function boardShip() { onFoot = false; me.visible = false; ft.vel.set(0, 0, 0); K.audio.tone(520, 0.12, { type: 'triangle', vol: 0.05 }); K.audio.tone(780, 0.18, { type: 'triangle', vol: 0.05, delay: 0.08 }); sh.hull = Math.max(sh.hull, sh.hull); }

  /* ---------------------------------------------------------------- surface: on foot */
  function footStep(dt, t) {
    var inp = ctx.input, R = surf.R, s = st(), lk = inp.look(dt), mv = inp.move();
    ft.yaw -= lk.x; ft.pitch = U.clamp(ft.pitch + lk.y, -0.6, 1.25);
    var f = t1.set(Math.sin(ft.yaw), 0, Math.cos(ft.yaw)), r = t2.set(-Math.cos(ft.yaw), 0, Math.sin(ft.yaw));
    var run = inp.down('ShiftLeft') || inp.down('ShiftRight'), sp = (run ? 8.5 : 4.6) * (R.g < 6 ? 1.1 : 1);
    var wish = t3.copy(f).multiplyScalar(mv.y).addScaledVector(r, mv.x);
    var ground = surf.ground(ft.pos.x, ft.pos.z), inWater = R.water != null && surf.height(ft.pos.x, ft.pos.z) < R.water - 0.3;
    if (inWater) sp *= 0.55;
    var ctrl = ft.ground ? 12 : 2.5;
    ft.vel.x = K.damp(ft.vel.x, wish.x * sp, ctrl, dt); ft.vel.z = K.damp(ft.vel.z, wish.z * sp, ctrl, dt);
    if (wish.lengthSq() > 0.01) ft.face = K.dampAngle(ft.face, Math.atan2(wish.x, wish.z), 10, dt);
    // jump + jetpack
    if (inp.hit('Space') && ft.ground) { ft.vel.y = 4.2 + (10 - R.g) * 0.35; ft.ground = false; ft.jetDelay = 0.25; }
    ft.jetDelay = (ft.jetDelay || 0) - dt;
    var jetting = inp.down('Space') && !ft.ground && ft.jetDelay <= 0 && ft.jet > 0;
    if (jetting) { ft.vel.y += R.g * 1.55 * dt; ft.jet -= dt / s.jet; var bp = t2.set(0, 1.1, -0.3).applyAxisAngle(Y, ft.face).add(ft.pos); flames.mesh.position.set(0, 0, 0); flames.spawn(bp.x, bp.y, bp.z, (Math.random() - 0.5) * 2, -8, (Math.random() - 0.5) * 2, 0x9fe0ff, 0.3, 0.35, 0, 1); }
    if (ft.ground) ft.jet = Math.min(1, ft.jet + dt * 0.4);
    amb.thrust.set(jetting ? 0.35 : 0, 1600);
    ft.vel.y -= R.g * dt;
    ft.pos.addScaledVector(ft.vel, dt);
    ground = surf.ground(ft.pos.x, ft.pos.z);
    surf.colliders.forEach(function (c) { var dx = ft.pos.x - c.x, dz = ft.pos.z - c.z, d = Math.hypot(dx, dz), rr = c.r + 0.4; if (d < rr && ft.pos.y < c.y + c.h - 0.2) { ft.pos.x = c.x + dx / (d || 1) * rr; ft.pos.z = c.z + dz / (d || 1) * rr; } });
    // stand on the ship's back? no: stand beside it
    var dsx = ft.pos.x - sh.pos.x, dsz = ft.pos.z - sh.pos.z, dss = Math.hypot(dsx, dsz); if (dss < 4.2 && ft.pos.y < sh.pos.y + 1) { ft.pos.x = sh.pos.x + dsx / (dss || 1) * 4.2; ft.pos.z = sh.pos.z + dsz / (dss || 1) * 4.2; }
    if (onPadFoot()) ground = Math.max(ground, surf.pad.y);
    if (ft.pos.y <= ground) { if (!ft.ground && ft.vel.y < -14) { ft.suit -= Math.min(0.4, (-ft.vel.y - 14) / 30); K.audio.thud(0.8); } ft.pos.y = ground; ft.vel.y = 0; ft.ground = true; } else if (ft.pos.y > ground + 0.3) ft.ground = false;
    var lim = surf.HALF - 30; ft.pos.x = U.clamp(ft.pos.x, -lim, lim); ft.pos.z = U.clamp(ft.pos.z, -lim, lim);
    // footsteps
    var hs = Math.hypot(ft.vel.x, ft.vel.z); ft.stepT = (ft.stepT || 0) + dt * hs * 0.55; if (ft.ground && ft.stepT > 1) { ft.stepT = 0; K.audio.step(R.snow); }
    // life support
    var home = Math.hypot(ft.pos.x, ft.pos.z) < 90;
    ft.o2 = home ? Math.min(1, ft.o2 + dt * 0.3) : ft.o2 - dt / s.o2;
    var hazard = null;
    if (R.temp < 0 && L('suit') < 1 && !home) { ft.suit -= dt / 70; hazard = 'TOO COLD · FIT ARCTIC THERMAL LINING'; }
    if (R.temp > 0 && L('suit') < 2 && !home) { ft.suit -= dt / 35; hazard = 'SUIT OVERHEATING · FIT FURNACE LINING'; }
    if (R.lava != null && surf.height(ft.pos.x, ft.pos.z) < R.lava + 0.4) { ft.suit -= dt * 0.5; hazard = 'LAVA'; ft.vel.y = 5; }
    if (ft.o2 <= 0) { ft.o2 = 0; ft.suit -= dt / 8; hazard = 'OXYGEN OUT · GET BACK TO THE SHIP'; } else if (ft.o2 < 0.2) hazard = hazard || 'OXYGEN LOW';
    if (hazard) warn(hazard, 0.4);
    if (home) ft.suit = Math.min(1, ft.suit + dt * 0.1);
    if (ft.suit <= 0 && !trans) {
      trans = { t: 0, dur: 2.4, mid: function () { ft.suit = 1; ft.o2 = 1; ft.pos.set(8, 0, 4); ft.pos.y = surf.ground(8, 4); ft.vel.set(0, 0, 0); ctx.hud.center('recovered by the settlers', 'SUIT FAILURE', 3200); } };
    }
    // pose + place
    me.position.copy(ft.pos); me.rotation.y = ft.face;
    FP.poseSurveyor(me, ft.ground ? hs : 0, !ft.ground, dt, scanT > 0 ? 'scan' : null);
    interactFoot();
  }
  function onPadFoot() { return surf.pad && Math.hypot(ft.pos.x - surf.pad.x, ft.pos.z - surf.pad.z) < surf.pad.r; }
  function interactFoot() {
    var p = ft.pos, prompt = null, act = null;
    var ds = Math.hypot(p.x - sh.pos.x, p.z - sh.pos.z);
    if (ds < 9) { prompt = '<kbd>F</kbd> board the Larkspur'; }
    if (ctx.input.hit('KeyF') && ds < 9) { boardShip(); return; }
    var tm = surf.terminal; if (tm && Math.hypot(p.x - tm.x, p.z - tm.z) < 3) { prompt = '<kbd>E</kbd> ' + surf.R.settle.toLowerCase().replace(/^./, function (c) { return c.toUpperCase(); }) + ' survey terminal'; act = function () { if (!save.flags.terminal) { save.flags.terminal = true; } openPanel('terminal', 'trade'); }; }
    surf.settlers.forEach(function (s) { if (!act && Math.hypot(p.x - s.obj.position.x, p.z - s.obj.position.z) < 3.2) { prompt = '<kbd>E</kbd> talk to ' + s.name; act = function () { ctx.hud.say(s.name, s.line, 5200); K.audio.voice(s.name.length, s.line); s.said = 0.01; }; } });
    if (!act) for (var i = 0; i < surf.minerals.length; i++) { var m = surf.minerals[i]; if (!m.taken && Math.hypot(p.x - m.x, p.z - m.z) < 3.4) { prompt = '<kbd>E</kbd> take a mineral sample'; act = (function (mm) { return function () { mm.taken = true; mm.mesh.visible = false; save.samples[surf.id] = (save.samples[surf.id] || 0) + 1; toast('+1 mineral sample · ' + surf.R.town); K.audio.tone(1200, 0.15, { type: 'triangle', vol: 0.05 }); K.audio.tone(1600, 0.2, { type: 'triangle', vol: 0.04, delay: 0.06 }); flames.mesh.position.set(0, 0, 0); for (var k = 0; k < 24; k++) flames.spawn(mm.x, mm.mesh.position.y + 0.8, mm.z, (Math.random() - 0.5) * 4, Math.random() * 4, (Math.random() - 0.5) * 4, 0x9ff0ff, 0.8, 0.25, 4, 1); }; })(m); break; } }
    ctx.hud.prompt(prompt);
    if (act && ctx.input.hit('KeyE')) act();
  }

  /* ---------------------------------------------------------------- scanning and mining */
  function scanFree(id) { if (!save.codex[id]) completeScan(id); }
  function completeScan(id, silent) {
    if (save.codex[id]) return; save.codex[id] = true;
    var c = codexEntry(id), v = VALUE[c.kind] || 100; save.data += v;
    if (!silent) { HUD.card(c.kind === 'stone' ? 'RESONANCE STONE' : 'CODEX ENTRY · ' + codexCount() + ' / ' + CODEX.length, c.name, c.kind + (c.where !== 'system' ? ' · ' + c.where : ''), c.text); K.audio.success(); }
    toast('+' + v + ' scrip of survey data');
    if (c.kind === 'stone') { save.frags[c.where] = true; earnOC(25, 'FARPOINT · ' + c.name, 'stone-' + c.where); ctx.hud.center('the quiet', c.name.toUpperCase(), 3800); }
    if (c.kind === 'species' || c.kind === 'site') earnOC(4, 'FARPOINT · codex: ' + c.name, 'codex-' + id);
    if (codexCount() >= CODEX.length) earnOC(80, 'FARPOINT · codex complete', 'codex-full');
  }
  function scanCandidates() {
    var list = [], s = st();
    if (mode === 'space') {
      var f = fwdOf(sh.q, t1);
      FP.BODIES.concat([{ id: 'auric', kind: 'star', p: FP.ORIGIN, radius: FP.STAR.radius }]).forEach(function (b) {
        var id = b.kind === 'planet' || b.kind === 'star' ? 'p-' + b.id : b.kind === 'station' ? 's-' + b.id : null; if (!id) return;
        var d = b.p.distanceTo(sh.pos), ang = Math.acos(U.clamp(t2.subVectors(b.p, sh.pos).normalize().dot(f), -1, 1)), size = Math.asin(Math.min(1, (b.radius || 200) / d));
        var range = b.kind === 'star' ? 90000 : b.kind === 'planet' ? b.radius * 8 : 3000;
        if (d < range && ang < size + 0.08) list.push({ id: id, d: d, ang: ang, label: b.name });
      });
      space.pois.forEach(function (pi) { var d = pi.p.distanceTo(sh.pos), ang = Math.acos(U.clamp(t2.subVectors(pi.p, sh.pos).normalize().dot(f), -1, 1)); if (d < 2500 && ang < 0.2) list.push({ id: 'o-' + pi.id, d: d, ang: ang, label: pi.name }); });
    } else {
      var eye = onFoot ? t1.copy(camera.position) : t1.copy(sh.pos), dir = camera.getWorldDirection(t2).clone();
      var near = function (p, rad, id, label) { var v = t3.subVectors(p, eye), d = v.length(); if (d > s.range + rad) return; var ang = Math.acos(U.clamp(v.normalize().dot(dir), -1, 1)); if (ang < Math.max(0.12, Math.atan2(rad, d))) list.push({ id: id, d: d, ang: ang, label: label }); };
      surf.fauna.forEach(function (fl) { fl.list.forEach(function (a) { near(a.p, a.s * 1.4, 'f-' + fl.F.id, fl.F.name); }); });
      surf.sites.forEach(function (x) { near(new V3(x.x, x.y + 6, x.z), 30, 'x-' + x.s.id, x.s.name); });
      near(new V3(surf.quiet.x, surf.quiet.y, surf.quiet.z), 6, 'q-' + surf.id, surf.quiet.name);
    }
    list.sort(function (a, b) { return a.ang - b.ang; });
    return list[0] || null;
  }
  function scanStep(dt) {
    var hold = ctx.input.mouse.down[2] && !ctx.uiMode && !docked && !dockAnim && !entry && !drift.on;
    // mining takes priority when a vein is in the crosshair
    if (hold && mode === 'space') {
      var f = fwdOf(sh.q, t1), hit = space.rayRock(sh.pos, f, 650);
      if (hit && hit.rock.ore > 0) { mineStep(dt, hit); return; }
    }
    mineBeam(false);
    if (!hold) { scanT = 0; scanKey = null; HUD.scan(null); return; }
    var c = scanCandidates();
    if (!c) { HUD.scan(0, 'NOTHING TO SCAN'); scanT = 0; scanKey = null; return; }
    if (save.codex[c.id]) { HUD.scan(1, c.label.toUpperCase() + ' · IN CODEX'); scanT = 0; return; }
    if (scanKey !== c.id) { scanKey = c.id; scanT = 0; }
    scanT += dt; var k = scanT / st().scanTime;
    HUD.scan(Math.min(1, k), 'SCANNING ' + c.label.toUpperCase());
    if (Math.random() < dt * 8) K.audio.tone(900 + k * 900, 0.05, { type: 'sine', vol: 0.02, verb: false });
    if (k >= 1) { completeScan(c.id); scanT = 0; }
  }
  var beam = null;
  function mineBeam(on, from, to) {
    if (!beam) { beam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.5, 1, 8, 1, true).translate(0, 0.5, 0), FP.glow(0xffb060, 5)); beam.material.transparent = true; beam.material.blending = THREE.AdditiveBlending; beam.material.depthWrite = false; scene.add(beam); }
    beam.visible = !!on; if (!on) return;
    var d = t3.subVectors(to, from); beam.position.copy(from); beam.scale.set(1, d.length(), 1); beam.quaternion.setFromUnitVectors(Y, d.normalize());
  }
  function mineStep(dt, hit) {
    var r = hit.rock, w = space.rockWorld(r, t2), f = fwdOf(sh.q, t1);
    var from = t3.set(0, -0.8, 7).applyQuaternion(sh.q), to = f.clone().multiplyScalar(hit.dist);
    mineBeam(true, from.clone(), to);
    HUD.scan(Math.min(1, mineT), 'MINING · ORE ' + r.ore);
    mineT += dt * 0.6 * st().beam;
    if (Math.random() < dt * 30) spark(t1.copy(sh.pos).add(to), 0xffc070, 2);
    if (mineT >= 1) {
      mineT = 0; r.ore--; save.ore++; toast('+1 ore · hold ' + save.ore); K.audio.tone(520, 0.12, { type: 'triangle', vol: 0.05 }); K.audio.tone(1040, 0.16, { type: 'triangle', vol: 0.04, delay: 0.05 });
      if (r.ore <= 0) { space.deplete(r); toast('Vein exhausted'); setTimeout(function () { space.restore(r); }, 240000); }
      if (save.ore === 10) earnOC(10, 'FARPOINT · first ore haul', 'ore-10');
    }
    amb.thrust.set(0.3, 2400);
  }

  /* ---------------------------------------------------------------- camera */
  function cameraStep(dt) {
    var c = camera, sp = sh.vel.length();
    var fovT = (S.get('fov') || 70) + (drift.on ? 14 : 0) + Math.min(10, sp / 60);
    cam.fov = K.damp(cam.fov, fovT, 3, dt); if (Math.abs(c.fov - cam.fov) > 0.05) { c.fov = cam.fov; c.updateProjectionMatrix(); }
    var want = new V3(), lookAt = new V3(), up = new V3();
    if (!onFoot) {
      var base = mode === 'space' ? FP.ORIGIN : sh.pos;
      var q = sh.landed ? sh.q : sh.aim;
      want.set(0, 4.6, -19 * cam.zoom - Math.min(8, sp / 80)).applyQuaternion(q).add(base);
      lookAt.set(0, 2.2, 30).applyQuaternion(q).add(base);
      up.copy(Y).applyQuaternion(q);
      if (mode === 'surface') { var g = surf.ground(want.x, want.z); if (want.y < g + 2) want.y = g + 2; up.lerp(Y, 0.7).normalize(); }
      cam.pos.lerp(want, 1 - Math.exp(-dt * (mode === 'space' ? 14 : 10)));
      if (mode === 'space') cam.pos.copy(want);
    } else {
      var tgt = t1.copy(ft.pos).add(t2.set(0, 1.65, 0)), d = 4.6 * cam.zoom;
      var r = t2.set(-Math.cos(ft.yaw), 0, Math.sin(ft.yaw));
      want.set(-Math.sin(ft.yaw) * Math.cos(ft.pitch) * d, Math.sin(ft.pitch) * d, -Math.cos(ft.yaw) * Math.cos(ft.pitch) * d).add(tgt).addScaledVector(r, -0.7);
      var gg = surf.ground(want.x, want.z); if (want.y < gg + 0.5) want.y = gg + 0.5;
      lookAt.copy(tgt).addScaledVector(r, -0.7); up.copy(Y);
      cam.pos.lerp(want, 1 - Math.exp(-dt * 18));
    }
    c.position.copy(cam.pos); c.up.copy(up); c.lookAt(lookAt);
    if (cam.shake > 0 && S.get('cameraShake') !== false) { var k = cam.shake * cam.shake * 0.35; c.position.x += (Math.random() - 0.5) * k; c.position.y += (Math.random() - 0.5) * k; cam.shake = Math.max(0, cam.shake - dt * 1.6); }
  }

  /* ---------------------------------------------------------------- markers, readouts, quest */
  function questTarget() { var q = QUESTS[Math.min(save.quest, QUESTS.length - 1)]; return q.target ? q.target() : null; }
  function hudStep(dt) {
    var marks = [], W = ctx.stage.width, qt = questTarget();
    if (mode === 'space') {
      if (!navTarget && qt && qt.body) navTarget = qt.body;
      FP.BODIES.forEach(function (b) {
        var e = space.nodeOf(b.id); if (!e) return;
        var p = render2screen(e.n.position), d = b.p.distanceTo(sh.pos) - (b.kind === 'planet' ? b.radius : 0);
        var cls = b.kind === 'station' ? 'station' : b.kind === 'belt' ? 'poi' : 'planet';
        if (qt && qt.body === b.id) cls += ' quest'; if (navTarget === b.id) cls += ' target';
        marks.push({ key: b.id, x: p.x, y: p.y, behind: p.behind, label: b.name, dist: Math.max(0, d), cls: cls });
      });
      space.pois.forEach(function (pi) { var d = pi.p.distanceTo(sh.pos); if (d > 60000 && !save.codex['o-' + pi.id]) return; var p = render2screen(pi.node.n.position); marks.push({ key: pi.id, x: p.x, y: p.y, behind: p.behind, label: save.codex['o-' + pi.id] ? pi.name.toUpperCase() : 'UNKNOWN SIGNAL', dist: d, cls: 'poi' + (navTarget === pi.id ? ' target' : '') }); });
      drones.forEach(function (d, i) { var p = render2screen(d.m.position); if (!p.behind) marks.push({ key: 'dr' + i, x: p.x, y: p.y, label: '', dist: d.p.distanceTo(sh.pos), cls: 'hostile' }); });
      // target card
      var tb = FP.byId[navTarget] || (space.pois.find(function (x) { return x.id === navTarget; }));
      if (tb) {
        var need = []; if (tb.need) { if (tb.need.heat && L('heat') < tb.need.heat) need.push('Needs ceramic heat shielding to land'); if (tb.need.drive && L('drive') < tb.need.drive) need.push('Needs Drift Drive Mk II to reach'); if (tb.need.cold && L('suit') < 1) need.push('Needs Arctic thermal lining to walk'); }
        if (tb.id === 'pyre' && L('suit') < 2) need.push('Needs Furnace lining to walk');
        HUD.target('<small>NAV TARGET · ' + HUD.fmtDist(tb.p.distanceTo(sh.pos)) + '</small><b>' + HUD.esc(tb.name) + '</b><p>' + HUD.esc(tb.blurb || (save.codex['o-' + tb.id] ? tb.scan : 'An unidentified signal. Fly close and scan it.')) + '</p>' + need.map(function (n) { return '<p class="need">' + n + '</p>'; }).join(''));
      } else HUD.target(null);
      var c = clearance();
      var modeTxt = drift.spool > 0 ? '<span class="drift">DRIFT SPOOLING</span>' : drift.on ? '<span class="drift">DRIFT ' + (L('drive') >= 2 ? 'LANTERN' : L('drive') ? 'MK II' : 'MK I') + '</span>' : docked ? 'DOCKED · ' + docked.name : 'THROTTLE ' + Math.round(sh.throttle * 100) + '%';
      HUD.flight({ show: true, speed: sh.vel.length(), alt: c.d < 20000 ? c.d : null, mode: modeTxt, reticle: !docked });
      HUD.streaks(drift.on ? Math.min(1, drift.v / 8000) : 0);
    } else {
      var R = surf.R;
      function sm(key, p, label, cls) { var v = t1.copy(p); var s = render2screen(v); marks.push({ key: key, x: s.x, y: s.y, behind: s.behind, label: label, dist: (onFoot ? ft.pos : sh.pos).distanceTo(p), cls: cls }); }
      sm('pad', new V3(surf.pad.x, surf.pad.y + 4, surf.pad.z), R.settle, 'station' + (qt && qt.surf === 'pad' ? ' quest' : ''));
      if (qt && qt.surf === 'terminal') sm('term', new V3(surf.terminal.x, surf.terminal.y + 2, surf.terminal.z), 'TERMINAL', 'quest');
      if (onFoot) sm('ship', new V3(sh.pos.x, sh.pos.y + 3, sh.pos.z), 'LARKSPUR', 'ship');
      surf.sites.forEach(function (x) { var done = save.codex['x-' + x.s.id]; var known = done || (onFoot ? ft.pos : sh.pos).distanceTo(t2.set(x.x, x.y, x.z)) < 900; sm('s' + x.s.id, new V3(x.x, x.y + 10, x.z), known ? x.s.name.toUpperCase() : 'SIGNAL', done ? 'done' : known ? 'poi' : 'unknown' + (navTarget === 's' + x.s.id ? ' target' : '')); });
      var qd = save.codex['q-' + surf.id];
      if (save.quest >= 3 || qd || (qt && qt.surf === 'quiet')) sm('quiet', new V3(surf.quiet.x, surf.quiet.y + 6, surf.quiet.z), qd ? surf.quiet.name.toUpperCase() : 'THE QUIET', qd ? 'done' : 'quest');
      if (navTarget && navTarget.wp) sm('wp', navTarget.wp, 'WAYPOINT', 'target');
      HUD.target(null);
      var alt = onFoot ? null : sh.pos.y - surf.ground(sh.pos.x, sh.pos.z);
      HUD.flight({ show: !onFoot, speed: sh.vel.length(), alt: alt, mode: sh.landed ? 'LANDED' : (sh.gear ? 'GEAR DOWN · ' : '') + 'THROTTLE ' + Math.round(sh.throttle * 100) + '%', reticle: !onFoot });
      HUD.streaks(0);
    }
    HUD.markers(marks);
    // bars
    var B = FP.bars;
    if (onFoot) { B.a.label('SUIT'); B.a.set(ft.suit); B.b.label('JETPACK'); B.b.set(ft.jet); B.c.show(true); B.c.set(ft.o2, Math.round(ft.o2 * st().o2) + ' s'); }
    else { B.a.label('HULL'); B.a.set(sh.hull); B.b.label('SHIELD'); B.b.set(sh.shield); B.c.show(false); }
    B.a.tick(dt); B.b.tick(dt); B.c.tick(dt);
    var samples = Object.keys(save.samples).reduce(function (a, k) { return a + save.samples[k]; }, 0);
    HUD.cargo('<span><b>' + save.scrip.toLocaleString('en-IN') + '</b>scrip</span><span><b>' + save.data + '</b>unsold survey data</span>' + (save.ore ? '<span><b>' + save.ore + '</b>ore</span>' : '') + (samples ? '<span><b>' + samples + '</b>mineral samples</span>' : '') + '<span><b>' + codexCount() + '/' + CODEX.length + '</b>codex · <b>' + Object.keys(save.frags).length + '/4</b>stones</span>');
    warnT -= dt; if (warnT <= 0) HUD.warn(null);
    ctx.stage.grade.uniforms.uDamage.value = K.damp(ctx.stage.grade.uniforms.uDamage.value, 0, 3, dt);
  }
  function questStep() {
    var q = QUESTS[save.quest];
    if (q && q.done()) {
      if (q.oc) earnOC(q.oc, 'FARPOINT · ' + q.title, 'q-' + save.quest);
      ctx.hud.center('mission complete', q.title, 3200); K.audio.success();
      save.quest++; navTarget = null; setTimeout(showQuest, 3400);
      if (save.quest === 5) setTimeout(function () { ctx.hud.say('FARPOINT CONTROL', 'Larkspur, Tollgate Depot sells the Drift Drive Mk II. Watch out for scrapper drones in the Scatter.', 6000); }, 3800);
    }
  }
  function cycleTarget() {
    var list = FP.BODIES.filter(function (b) { return b.kind !== 'belt' || true; }).map(function (b) { return { id: b.id, d: b.p.distanceTo(sh.pos) }; });
    space.pois.forEach(function (p) { list.push({ id: p.id, d: p.p.distanceTo(sh.pos) }); });
    list.sort(function (a, b) { return a.d - b.d; });
    var i = list.findIndex(function (x) { return x.id === navTarget; }); navTarget = list[(i + 1) % list.length].id;
    var b = FP.byId[navTarget]; toast('Target: <b>' + (b ? b.name : space.pois.find(function (x) { return x.id === navTarget; }).name) + '</b>'); K.audio.ui();
  }

  /* ---------------------------------------------------------------- panels: station, terminal, journal, map */
  function openPanel(kind, tab) { panel = { kind: kind, tab: tab || 'trade' }; ctx.setUI(true); renderPanel(); }
  function closePanel(silent) {
    if (!panel) return; var wasStation = panel.kind === 'station'; panel = null; HUD.closePanel(); ctx.setUI(false);
    if (wasStation && docked && !silent) undock();
  }
  function where() { return panel.kind === 'station' && docked ? docked.id : surf ? surf.id : 'field'; }
  function canRefit() { var w = where(); return w === 'farpoint' || w === 'tollgate' || w === 'calder' || w === 'lantern'; }
  function renderPanel() {
    if (!panel) return;
    var title = panel.kind === 'station' ? docked.name : panel.kind === 'terminal' ? surf.R.settle + ' TERMINAL' : panel.kind === 'map' ? (mode === 'space' ? 'THE AURIC SYSTEM' : surf.R.settle + ' SURVEY ZONE') : 'JOURNAL';
    var sub = panel.kind === 'station' ? 'DOCKED' : panel.kind === 'terminal' ? 'SURVEY TERMINAL' : panel.kind === 'map' ? 'MAP · CLICK TO SET A TARGET' : 'LARKSPUR LOG';
    var tabs = panel.kind === 'map' ? [] : panel.kind === 'journal' ? ['quest', 'codex', 'refit'] : ['trade'].concat(canRefit() ? ['refit'] : []).concat(['codex', 'quest']);
    var h = '<div class="fp-box"><header><div><small>' + sub + '</small><h2>' + HUD.esc(title) + '</h2></div><div class="wallet"><i>◆</i> ' + save.scrip.toLocaleString('en-IN') + ' scrip</div></header>';
    if (tabs.length) h += '<div class="fp-tabs">' + tabs.map(function (t) { return '<button data-act="tab" data-arg="' + t + '" class="' + (panel.tab === t ? 'on' : '') + '">' + { trade: 'SELL', refit: 'REFIT', codex: 'CODEX', quest: 'MISSION' }[t] + '</button>'; }).join('') + '</div>';
    var tab = panel.kind === 'map' ? 'map' : panel.tab;
    if (tab === 'trade') {
      var samples = Object.keys(save.samples).reduce(function (a, k) { return a + save.samples[k]; }, 0), oreP = where() === 'tollgate' ? 32 : 22;
      h += '<div class="fp-rows">' +
        row('Survey data', 'Everything you have scanned since your last sale. Science pays well out here.', save.data + ' scrip', 'sell', 'data', save.data <= 0) +
        row('Mineral samples', samples + ' samples at ' + VALUE.sample + ' scrip each.', samples * VALUE.sample + ' scrip', 'sell', 'samples', samples <= 0) +
        row('Ore', save.ore + ' units at ' + oreP + ' scrip each' + (where() === 'tollgate' ? ' (Tollgate pays best).' : '. Tollgate Depot pays more.'), save.ore * oreP + ' scrip', 'sell', 'ore', save.ore <= 0) +
        (panel.kind === 'station' ? row('Repairs', 'Hull ' + Math.round(sh.hull * 100) + '% · shields recharged on undock.', sh.hull < 1 ? '40 scrip' : 'Free', 'sell', 'repair', sh.hull >= 1) : '') + '</div>';
    } else if (tab === 'refit') {
      h += '<div class="fp-rows">' + UPG.map(function (u) {
        var l = L(u.key), next = l + 1, max = next >= u.lv.length, cost = max ? 0 : u.cost[next];
        if (u.key === 'drive' && l >= 2) max = true;
        var lvls = '<span class="lv">' + u.lv.map(function (_, i) { return '<i class="' + (i <= l ? 'on' : '') + '"></i>'; }).join('') + '</span>';
        var btn = max ? '<button class="fp-btn" disabled>' + (u.key === 'drive' && l >= 2 ? 'LANTERN DRIVE' : 'MAXED') + '</button>' : '<button class="fp-btn hi" data-act="buy" data-arg="' + u.key + '"' + (save.scrip < cost || !canRefit() || panel.kind === 'journal' ? ' disabled' : '') + '>' + u.lv[next].toUpperCase() + ' · ' + cost + '</button>';
        return '<div class="fp-row"><div><b>' + u.name + '</b>' + lvls + '<p>' + u.lv[Math.min(l, u.lv.length - 1)] + ' · ' + u.what + '</p></div>' + btn + '</div>';
      }).join('') + '</div>' + (panel.kind === 'journal' ? '<p style="color:var(--ink2);margin-top:10px">Refits are fitted at Farpoint Station, Tollgate Depot or the Landfall terminal.</p>' : '');
    } else if (tab === 'codex') {
      h += '<div class="fp-codex">' + CODEX.map(function (c) {
        var got = save.codex[c.id], nm = c.name || (space.pois.find(function (p) { return 'o-' + p.id === c.id; }) || {}).name || '';
        var tx = c.text || (space.pois.find(function (p) { return 'o-' + p.id === c.id; }) || {}).scan || '';
        return '<div class="' + (got ? '' : 'no') + '"><em>' + c.kind + ' · ' + c.where + '</em><b>' + HUD.esc(got ? nm : '???') + '</b><p>' + HUD.esc(got ? tx : 'Not yet scanned.') + '</p></div>';
      }).join('') + '</div>';
    } else if (tab === 'quest') {
      var q = QUESTS[Math.min(save.quest, QUESTS.length - 1)];
      h += '<div class="fp-quest"><b>' + q.title + '</b><p>' + HUD.esc(q.text) + '</p></div><div class="fp-rows">' + ['calder', 'vask', 'ossyra', 'pyre'].map(function (p) {
        var R = FP.SURF[p]; return row(R.QUIET.name, 'On ' + FP.byId[p].name + '. ' + (save.frags[p] ? 'Scanned. Its line of the song is in your log.' : 'Not yet found.'), save.frags[p] ? '✓' : '—', null, null, true);
      }).join('') + '</div>';
    } else if (tab === 'map') {
      h += '<div class="fp-map"><canvas width="1280" height="800"></canvas></div>';
    }
    h += '<div class="fp-foot">' + (panel.kind === 'station' ? '<button class="fp-btn hi" data-act="close">UNDOCK</button>' : '<button class="fp-btn" data-act="close">CLOSE</button>') + '</div></div>';
    HUD.panel(h);
    if (tab === 'map') drawMap(HUD.el.panel.querySelector('canvas'));
    function row(name, desc, val, act, arg, dis) { return '<div class="fp-row"><div><b>' + name + '</b><p>' + desc + '</p></div>' + (act ? '<button class="fp-btn hi" data-act="' + act + '" data-arg="' + arg + '"' + (dis ? ' disabled' : '') + '>' + val + '</button>' : '<b>' + val + '</b>') + '</div>'; }
  }
  function onAct(act, arg) {
    if (act === 'close') { closePanel(); return; }
    if (act === 'tab') { panel.tab = arg; renderPanel(); return; }
    if (act === 'sell') {
      if (arg === 'data') { scrip(save.data, 'survey data'); save.data = 0; }
      if (arg === 'samples') { var n = Object.keys(save.samples).reduce(function (a, k) { return a + save.samples[k]; }, 0); scrip(n * VALUE.sample, 'mineral samples'); save.samples = {}; }
      if (arg === 'ore') { scrip(save.ore * (where() === 'tollgate' ? 32 : 22), 'ore'); save.ore = 0; }
      if (arg === 'repair') { if (save.scrip >= 40 || sh.hull >= 1) { if (sh.hull < 1) save.scrip -= 40; sh.hull = 1; toast('Hull repaired'); } }
      renderPanel(); return;
    }
    if (act === 'buy') {
      var u = UPG.find(function (x) { return x.key === arg; }), l = L(arg), c = u.cost[l + 1];
      if (save.scrip >= c) { save.scrip -= c; save.up[arg] = l + 1; K.audio.success(); toast('<b>' + u.name + '</b> refitted: ' + u.lv[l + 1]); if (!save.flags['upg-' + arg + (l + 1)]) { save.flags['upg-' + arg + (l + 1)] = 1; earnOC(5, 'FARPOINT · refit ' + u.name, 'upg-' + arg + '-' + (l + 1)); } }
      renderPanel(); return;
    }
  }
  function drawMap(cv) {
    var g = cv.getContext('2d'), W = cv.width, H = cv.height; g.fillStyle = '#03060b'; g.fillRect(0, 0, W, H);
    var pts = [];
    if (mode === 'space') {
      var sc = Math.min(W, H) / 2 / 220000, cx = W / 2 + 40000 * sc, cy = H / 2;
      var P = function (p) { return [cx + p.x * sc, cy + p.z * sc]; };
      g.strokeStyle = 'rgba(160,210,255,.08)'; g.lineWidth = 1;
      FP.BODIES.forEach(function (b) { if (b.kind === 'planet' && !b.orbit) { g.beginPath(); g.arc(cx, cy, Math.hypot(b.p.x, b.p.z) * sc, 0, PI * 2); g.stroke(); } });
      g.strokeStyle = 'rgba(255,180,120,.25)'; g.setLineDash([6, 8]); g.beginPath(); g.arc(cx, cy, 135000 * sc, 0, PI * 2); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(255,180,120,.6)'; g.font = '500 16px Pixelify Sans, monospace'; g.fillText('DRIFT MK I LIMIT', cx + 135000 * sc * 0.7, cy - 135000 * sc * 0.72);
      var gr = g.createRadialGradient(cx, cy, 0, cx, cy, 30); gr.addColorStop(0, '#fff6dc'); gr.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 30, 0, PI * 2); g.fill();
      FP.BODIES.forEach(function (b) {
        var p = P(b.p), r = b.kind === 'planet' ? Math.max(5, Math.sqrt(b.radius) * 0.18) : 4;
        g.fillStyle = b.kind === 'station' ? '#ffd08a' : b.kind === 'belt' ? '#9a8a78' : 'rgb(' + b.c2.map(function (v) { return Math.round(Math.min(1, v * 1.4) * 255); }).join(',') + ')';
        if (b.kind === 'belt') { g.globalAlpha = 0.35; g.beginPath(); g.arc(p[0], p[1], b.radius * sc * 3, 0, PI * 2); g.fill(); g.globalAlpha = 1; }
        g.beginPath(); g.arc(p[0], p[1], r, 0, PI * 2); g.fill();
        if (b.rings) { g.strokeStyle = 'rgba(220,200,170,.6)'; g.beginPath(); g.ellipse(p[0], p[1], r * 2.1, r * 0.7, -0.3, 0, PI * 2); g.stroke(); }
        g.fillStyle = navTarget === b.id ? '#7dffb2' : '#cfe6ff'; g.font = '500 15px Pixelify Sans, monospace'; g.fillText(b.name, p[0] + r + 6, p[1] + (b.kind === 'station' ? 16 : 4));
        pts.push({ id: b.id, x: p[0], y: p[1] });
      });
      space.pois.forEach(function (pi) { var p = P(pi.p); g.fillStyle = '#c8b4ff'; g.fillRect(p[0] - 3, p[1] - 3, 6, 6); if (save.codex['o-' + pi.id]) g.fillText(pi.name, p[0] + 8, p[1] + 4); pts.push({ id: pi.id, x: p[0], y: p[1] }); });
      var sp = P(sh.pos), f = fwdOf(sh.q, t1); g.save(); g.translate(sp[0], sp[1]); g.rotate(Math.atan2(f.z, f.x)); g.fillStyle = '#8fd8ff'; g.beginPath(); g.moveTo(12, 0); g.lineTo(-7, 6); g.lineTo(-4, 0); g.lineTo(-7, -6); g.fill(); g.restore();
    } else {
      var R = surf.R, N = 200, img = g.createImageData(N, N), c = new THREE.Color(), half = surf.HALF;
      for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) { var wx = (x / N * 2 - 1) * half, wz = (y / N * 2 - 1) * half, hh = surf.height(wx, wz), nn = surf.normal(wx, wz, t1); R.col(hh, 1 - nn.y, 0.5, c); var sh2 = 0.55 + 0.45 * Math.max(0, nn.dot(t2.set(R.sun[0], R.sun[1], R.sun[2]).normalize())); if (R.water != null && hh < R.water) c.setRGB(0.06, 0.18, 0.26); if (R.lava != null && hh < R.lava) c.setRGB(0.9, 0.3, 0.06); var i = (y * N + x) * 4; img.data[i] = Math.min(255, c.r * sh2 * 300); img.data[i + 1] = Math.min(255, c.g * sh2 * 300); img.data[i + 2] = Math.min(255, c.b * sh2 * 300); img.data[i + 3] = 255; }
      var tmpc = document.createElement('canvas'); tmpc.width = tmpc.height = N; tmpc.getContext('2d').putImageData(img, 0, 0);
      var S2 = Math.min(W, H), ox = (W - S2) / 2; g.imageSmoothingEnabled = true; g.drawImage(tmpc, ox, 0, S2, S2);
      var P2 = function (x, z) { return [ox + (x / half + 1) / 2 * S2, (z / half + 1) / 2 * S2]; };
      g.font = '500 15px Pixelify Sans, monospace';
      var lab = function (x, z, txt, col, id) { var p = P2(x, z); g.fillStyle = col; g.beginPath(); g.arc(p[0], p[1], 5, 0, PI * 2); g.fill(); g.fillStyle = '#fff'; g.fillText(txt, p[0] + 9, p[1] + 5); if (id) pts.push({ id: id, x: p[0], y: p[1], wp: new V3(x, surf.height(x, z) + 4, z) }); };
      lab(surf.pad.x, surf.pad.z, R.settle, '#ffd08a');
      surf.sites.forEach(function (s) { var done = save.codex['x-' + s.s.id]; lab(s.x, s.z, done ? s.s.name : '?', done ? '#7dffb2' : '#c8b4ff', 's' + s.s.id); });
      if (save.quest >= 3) lab(surf.quiet.x, surf.quiet.z, save.codex['q-' + surf.id] ? surf.quiet.name : 'THE QUIET', '#ffcf6a', 'quiet');
      var me2 = onFoot ? ft.pos : sh.pos, mp = P2(me2.x, me2.z); g.fillStyle = '#8fd8ff'; g.beginPath(); g.arc(mp[0], mp[1], 7, 0, PI * 2); g.fill(); g.strokeStyle = '#fff'; g.stroke();
    }
    cv.onclick = function (e) {
      var r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H, best = null, bd = 60;
      pts.forEach(function (p) { var d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } });
      if (!best) return;
      if (mode === 'space') { navTarget = best.id; toast('Target set'); } else { navTarget = { wp: best.wp, id: best.id }; toast('Waypoint set'); }
      K.audio.ui(); closePanel();
    };
  }

  /* ---------------------------------------------------------------- frame */
  function update(dt, t) {
    if (!started) { space.update(sh.pos, camera, dt, t); spaceSun(); ship.quaternion.copy(sh.q); ship.position.set(0, 0, 0); cameraStep(dt); orbitIntro(t); return; }
    var inp = ctx.input;
    if (!ctx.uiMode) {
      if (inp.hit('KeyB')) { openPanel('journal', 'quest'); }
      else if (inp.hit('KeyM')) { openPanel('map'); }
      else if (inp.hit('KeyT') && mode === 'space') cycleTarget();
    }
    if (trans) {
      trans.t += dt; var k = trans.t / trans.dur; ctx.hud.fade(k < 0.5 ? k * 2 : Math.max(0, 2 - k * 2));
      if (k >= 0.5 && trans.mid) { var f = trans.mid; trans.mid = null; f(); }
      if (k >= 1) { trans = null; ctx.hud.fade(0); }
    }
    if (mode === 'space') spaceStep(dt, t);
    else { var wasFoot = onFoot; surfaceShipStep(dt, t); if (onFoot && wasFoot) footStep(dt, t); else if (onFoot) { me.position.copy(ft.pos); me.rotation.y = ft.face; } surf.update(dt, t, camera.position, onFoot ? ft.pos : sh.pos); surf.updateSettlers(dt, onFoot ? ft.pos : null); FP._plantMats && FP._plantMats.forEach(function (m) { m.userData.uT.value = t; }); }
    if (!docked) scanStep(dt);
    updateBolts(dt, mode === 'space' ? sh.pos : FP.ORIGIN);
    updateDrones(dt, t);
    var o = mode === 'space' ? sh.pos : FP.ORIGIN; sparks.mesh.position.copy(fxAnchor).sub(o); sparks.update(dt, 700); flames.update(dt, 700);
    ship.userData.plumeMat.uniforms.uT.value = t;
    ship.userData.nav.forEach(function (n, i) { n.visible = i < 2 || Math.sin(t * 5) > 0.5; });
    cameraStep(dt);
    hudStep(dt);
    questStep();
    amb.space.set(mode === 'space' ? 0.5 : 0); amb.wind.set(mode === 'surface' ? (surf.R.dust ? 0.9 : 0.55) : 0, mode === 'surface' ? 500 + Math.min(1, sh.vel.length() / 150) * 900 : 600);
    if (onFoot) engine.set(0, 0, false);
  }
  /* the title view before LAUNCH: the camera drifts round the Larkspur */
  function orbitIntro(t) {
    var a = t * 0.08; camera.position.set(Math.sin(a) * 26, 7 + Math.sin(t * 0.2) * 2, Math.cos(a) * 26).applyQuaternion(sh.q); camera.up.copy(upOf(sh.q, t1)); camera.lookAt(0, 0, 0);
    ship.userData.plumeMat.uniforms.uP.value = 0.25; ship.userData.plumeMat.uniforms.uT.value = t;
  }
})();
