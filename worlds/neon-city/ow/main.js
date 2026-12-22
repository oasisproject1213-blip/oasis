/* =====================================================================================
   NEON CITY · HALCYON WARD  ·  main: on-foot player, the walk <-> drive hand-off, camera,
   HUD and the frame order. Everything else lives in city / weather / vehicles / npc / missions.

   Frame order: weather -> player or car -> traffic -> people -> jobs -> camera -> reflection
   -> post grade -> HUD. The kit then renders and adapts resolution to hold the frame rate.

   EXPAND
   - New job:            ow/missions.js  JOBS
   - New character:      ow/npc.js       CAST
   - New car or style:   ow/vehicles.js  PROFILES / NC.PlayerCar options
   - Weapons / combat:   add an 'equipment' module that reads input in updateFoot() below
                         (K.Particles + K.audio already cover muzzle flashes and impacts).
   - New district:       ow/city.js      NC.C.N (grid size) and SPECIAL blocks
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, NC = window.NC, C = NC.C, S = OASIS.settings;

  var mode = 'foot', blend = 1, blendFrom = null, weather, car, traffic, people, missions, music, env, acts = null;
  var me = { pos: new THREE.Vector3(6, C.CURB, -26), vel: new THREE.Vector3(), yaw: 2.91, pitch: 0.22, ground: true, health: 1, stamina: 1, phase: 0, dip: 0, eye: 1.65, lastStepPhase: 0, hurtT: 0 };
  NC.playerPos = new THREE.Vector3();
  NC.me = me;   // handy for debugging from the console (F12): NC.me.pos.set(x, 0.2, z)
  var bars = {}, roadObs = [], obstacles = [], tmp = new THREE.Vector3(), camFrom = { pos: new THREE.Vector3(), q: new THREE.Quaternion() }, Q = new THREE.Quaternion(), E = new THREE.Euler(), M4 = new THREE.Matrix4();

  var CONTROLS = '<b>W A S D</b><span>walk / drive</span><b>Mouse</b><span>look around</span><b>Shift</b><span>sprint · nitro in a car</span><b>Space</b><span>jump · handbrake drift</span>' +
    '<b>F</b><span>get in / out of the VANTA-7</span><b>E</b><span>talk to someone (then 1-9, or type anything)</span><b>C</b><span>cockpit / chase camera</span>' +
    '<b>Teal shards</b><span>walk or drive through to collect (Kasimir tracks them)</span><b>Gantries</b><span>speed traps clock you; hold a slide for drift points</span>' +
    '<b>G</b><span>call your car to you</span><b>L</b><span>headlights</span><b>H</b><span>horn</span><b>Esc / P</b><span>pause</span><b>Gamepad</b><span>sticks, A jump/handbrake, B nitro, X enter, Y talk, RT/LT drive</span>';

  /* AAA pass: camera motion blur at driving speed (depth-reprojected, kit look.js), and floating street haze motes */
  var aaa = {};
  function aaaBuild(c) {
    build(c);
    if (K.Ambient) aaa.motes = K.Ambient({ type: 'dust', color: 0xb8c8ff, count: 500, size: 0.05, box: [40, 12, 40], opacity: 0.25, scene: c.scene });
  }
  function aaaUpdate(dt, t, c) {
    update(dt, t, c);
    if (c.stage.look) c.stage.look.motionBlur = car && car.driving ? Math.max(0, Math.min(0.5, (Math.abs(car.speed) - 14) / 40)) : 0;
  }
  var ctx = K.start({
    id: 'neon-city', name: 'NEON CITY', root: '../../',
    stage: { fov: S.get('fov') || 75, near: 0.08, far: 2600, clear: 0x020208, bloom: { strength: 0.85, radius: 0.6, threshold: 0.72 }, grade: { uExposure: 1.18, uSat: 1.12, uContrast: 1.06, uLift: [0.012, 0.004, 0.022], uVignette: 0.38, uCA: 0.0016, uGrain: 0.03 } },
    controls: CONTROLS,
    links: [{ label: 'NEON DRIVE CLASSIC (353 VEHICLES)', go: function () { K.hud.fade(1); setTimeout(function () { location.href = 'play.html'; }, 350); } }],
    onEscape: function () { if (NC.inConversation && NC.inConversation()) { NC.endConversation(); return true; } return false; },
    build: aaaBuild, update: aaaUpdate, ready: ready
  });

  function build(c) {
    var scene = c.scene, stage = c.stage; NC.ctx = c;
    scene.fog = new THREE.FogExp2(0x160a1e, 0.0038);
    scene.add(new THREE.HemisphereLight(0x8a70c8, 0x1a0c22, 1.5));
    env = NC.makeEnv(stage.renderer); scene.environment = null;
    NC.build(scene, stage);
    // OASIS Look: moonlight with soft shadows that follow you, ambient occlusion in every corner,
    // anti-aliasing and Low to Ultra quality. The city keeps its own night sky, fog and neon.
    if (K.Look) {
      NC.look = K.Look(stage, { sky: false, godrays: false, autoExposure: false, aoRadius: 1.6, aoStrength: 0.9,
        sun: { dir: [-0.45, 0.8, 0.3], color: 0x9aa8ff, intensity: 0.9, range: 55, ambient: false, bias: -0.0006, normalBias: 0.05 } });
      NC.look.shadows(scene, { cast: true, receive: true });
    } else { var key = new THREE.DirectionalLight(0x9aa8ff, 0.9); key.position.set(-60, 120, 40); scene.add(key); }
    weather = NC.weather = NC.Weather(scene, stage);
    weather.onChange = function (s) { c.hud.toast(s === 'storm' ? 'Storm warning for Halcyon Ward' : s === 'drizzle' ? 'The rain is easing off' : 'Rain picking up again'); };
    car = NC.car = NC.PlayerCar(scene, env, { paint: 0x1c2436, neon: 0x38f2ff });
    var paint = K.save.get('carPaint', null); if (paint) car.setPaint(paint[0], paint[1]);
    var cp = K.save.get('carPos', null);
    if (cp) car.place(cp[0], cp[1], cp[2]); else car.place(10, -36, -Math.PI / 2);
    car.onCrash = function (impact) { c.shake = Math.min(1, impact / 20); if (impact > 12) { NC.event('crash', car.pos); missions.crash(); if (acts) acts.crash(); } burstSparks(car.pos, impact); };
    car.onCurb = function () { c.shake = Math.max(c.shake, 0.15); };
    traffic = NC.Traffic(scene, env, stage.tier === 'high' ? 46 : stage.tier === 'balanced' ? 32 : 18);
    people = NC.People(scene, c, {});
    missions = NC.missions = NC.Missions(scene, c);
    music = NC.music = NC.Music();
    if (NC.Activities) acts = NC.activities = NC.Activities(scene, c);   // shards, speed traps, drift score (ow/activities.js)
    NC.sparks = K.Particles(scene, 500);
    var save = K.save.get('me', null); if (save) { me.pos.set(save[0], save[1], save[2]); me.yaw = save[3]; }
    NC.heal = function (v) { me.health = Math.min(1, me.health + v); };
    NC.health = function () { return me.health; };
    bars.hp = c.hud.bar('hp', 'HEALTH', '#ff6a8a'); bars.st = c.hud.bar('st', 'STAMINA', '#7dffb2'); bars.ni = c.hud.bar('ni', 'NITRO', '#ffd36e'); bars.hull = c.hud.bar('hull', 'HULL', '#6fd6ff');
    c.hud.compass(true);
    var sp = document.createElement('div'); sp.id = 'nc-speed'; sp.innerHTML = '<b>0</b><small>KM/H</small><i></i>'; document.body.appendChild(sp); bars.speed = sp;
    setInterval(persist, 4000); window.addEventListener('beforeunload', persist);
  }
  function persist() { K.save.set('me', [me.pos.x, me.pos.y, me.pos.z, me.yaw]); K.save.set('carPos', [car.pos.x, car.pos.z, car.yaw]); }
  function burstSparks(p, impact) { for (var i = 0; i < Math.min(60, impact * 3); i++) NC.sparks.spawn(p.x + (Math.random() - 0.5) * 2, 0.5 + Math.random(), p.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 9, Math.random() * 6, (Math.random() - 0.5) * 9, Math.random() < 0.5 ? 0xffc070 : 0xffffff, 0.6, 0.12, 14, 0.5); }

  function ready(c) {
    c.hud.center('halcyon ward', 'NEON CITY', 3600);
    var name = NC.player.name || (OASIS.account && !OASIS.account.isGuest() ? OASIS.account.current().name : null);
    setTimeout(function () { c.hud.objective('TONIGHT', NC.player.jobs ? 'Halcyon remembers you. Find work, or just drive.' : 'Meet the locals in Halcyon Square, or take the VANTA-7 for a drive'); }, 3800);
    setTimeout(function () { if (acts) c.hud.toast('Data shards found: <b>' + acts.shards() + '</b> · look for teal beams'); }, 9000);
    setTimeout(function () { c.hud.hint('Click to look around · <kbd>F</kbd> car · <kbd>E</kbd> talk · <kbd>Esc</kbd> menu'); setTimeout(function () { c.hud.hint(null); }, 7000); }, 1200);
    if (name && !NC.player.name) NC.player.nameHint = name;
  }

  /* ---------------------------------------------------------------- on foot */
  function updateFoot(dt, c) {
    var inp = c.input, lk = inp.look(dt), mv = inp.move();
    me.yaw -= lk.x; me.pitch = K.clamp(me.pitch - lk.y, -1.45, 1.45);
    var sprint = (inp.down('ShiftLeft') || inp.down('ShiftRight') || inp.padDown(10)) && mv.y > 0.2 && me.stamina > 0.05;
    var speed = sprint ? 7.4 : 4.3;
    me.stamina = sprint ? Math.max(0, me.stamina - dt * 0.16) : Math.min(1, me.stamina + dt * 0.22);
    var fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
    var wx = (fx * mv.y + rx * mv.x) * speed, wz = (fz * mv.y + rz * mv.x) * speed, lam = me.ground ? 12 : 2.2;
    me.vel.x = K.damp(me.vel.x, wx, lam, dt); me.vel.z = K.damp(me.vel.z, wz, lam, dt);
    if (me.ground && (inp.hit('Space') || inp.padHit(0))) { me.vel.y = 5.4; me.ground = false; K.audio.noise(0.1, { vol: 0.04, type: 'bandpass', freq: 700 }); }
    me.vel.y -= 18 * dt;
    me.pos.addScaledVector(me.vel, dt);
    NC.collide(me.pos, 0.35);
    // cars are solid
    pushOut(me.pos, car.pos, 2.1);
    traffic.cars.forEach(function (tc) {
      var d = me.pos.distanceTo(tc.pos);
      if (d < 2.3) { pushOut(me.pos, tc.pos, 2.3); if (tc.v > 4 && me.hurtT <= 0) { me.hurtT = 1.2; me.health = Math.max(0, me.health - 0.22); me.vel.x += tc.fwd.x * tc.v * 0.6; me.vel.z += tc.fwd.z * tc.v * 0.6; me.vel.y = 3; c.shake = 0.8; K.audio.thud(1); c.hud.toast('You got clipped by traffic', 'bad'); } }
    });
    var gy = NC.groundY(me.pos.x, me.pos.z), wasAir = !me.ground;
    if (me.pos.y <= gy + 0.001 || (me.ground && gy - me.pos.y < 0.45 && gy > me.pos.y)) {
      if (wasAir && me.vel.y < -4) { me.dip = Math.min(0.25, -me.vel.y * 0.025); K.audio.step(false); }
      me.pos.y = gy; me.vel.y = Math.max(0, me.vel.y); me.ground = true;
    } else if (me.pos.y > gy + 0.05) me.ground = false;
    me.hurtT -= dt;
    // head bob and footsteps
    var hs = Math.hypot(me.vel.x, me.vel.z);
    if (me.ground && hs > 0.5) { me.phase += dt * hs * 1.75; if (Math.floor(me.phase / Math.PI) !== Math.floor(me.lastStepPhase / Math.PI)) { K.audio.step(!sprint); if (NC.U.rain.value > 0.3 && Math.random() < 0.4) K.audio.splash(); } }
    me.lastStepPhase = me.phase;
    me.dip = K.damp(me.dip, 0, 8, dt); me.eye = K.damp(me.eye, 1.65, 14, dt);
    var bobK = Math.min(1, hs / 5) * (OASIS.settings.get('cameraShake') === false ? 0.3 : 1);
    var bob = Math.sin(me.phase * 2) * 0.045 * bobK, sway = Math.cos(me.phase) * 0.028 * bobK;
    me.roll = K.damp(me.roll || 0, -mv.x * 0.025 - sway * 0.4, 6, dt);
    if (me.health <= 0) respawn(c);
    return { pos: tmp.set(me.pos.x + rx * sway, me.pos.y + me.eye + bob - me.dip, me.pos.z + rz * sway), yaw: me.yaw, pitch: me.pitch, roll: me.roll };
  }
  function pushOut(p, o, r) { var dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz); if (d < r && d > 1e-4) { p.x = o.x + dx / d * r; p.z = o.z + dz / d * r; } }
  function respawn(c) {
    c.hud.center('flatlined', 'DOC IMANI PATCHED YOU UP', 3600); me.pos.set(-47, C.CURB, 10); me.vel.set(0, 0, 0); me.health = 1; me.yaw = -Math.PI / 2;
    K.oc.spend(Math.min(10, Math.floor(OASIS.wallet.balance())), 'Clinic bill'); NC.remember('imani', 'healed');
  }

  /* ---------------------------------------------------------------- frame */
  var camPos = new THREE.Vector3(), camQ = new THREE.Quaternion(), look = new THREE.Vector3(), lastHolo = 0, nearCarPrompt = false;
  function update(dt, t, c) {
    NC.U.time.value = t;
    var inp = c.input, cam = c.camera, hud = c.hud;
    var inCar = mode === 'car' || mode === 'toCar';
    var shelter = (Math.abs(me.pos.x - NC.railX) < 2.6 && mode === 'foot') || (mode === 'car' && car.cam === 'cockpit');
    weather.update(dt, t, cam, shelter && mode === 'foot');

    // ------- mode switching
    var dCar = me.pos.distanceTo(car.pos);
    if (!c.uiMode) {
      if (mode === 'foot' && dCar < 3.4 && (inp.hit('KeyF') || inp.padHit(2))) { mode = 'toCar'; blend = 0; capture(cam); car.driving = true; K.audio.noise(0.15, { vol: 0.08, freq: 900 }); K.audio.tone(180, 0.3, { type: 'sawtooth', vol: 0.04, slide: 60, delay: 0.1 }); hud.prompt(null); }
      else if (mode === 'car' && (inp.hit('KeyF') || inp.padHit(2)) && car.speed < 4) { mode = 'toFoot'; blend = 0; capture(cam); car.driving = false; var ex = car.exitSide(); me.pos.copy(ex); me.yaw = car.yaw; me.pitch = 0.05; me.vel.set(0, 0, 0); K.audio.noise(0.12, { vol: 0.07, freq: 1100 }); }
      if (inCar && inp.hit('KeyC')) { car.cam = car.cam === 'chase' ? 'cockpit' : 'chase'; K.audio.ui(); }
      if (inp.hit('KeyL')) { car.lights = !car.lights; K.audio.ui(); }
      if (inCar && inp.hit('KeyH')) { K.audio.tone(330, 0.4, { type: 'square', vol: 0.06 }); K.audio.tone(415, 0.4, { type: 'square', vol: 0.05 }); people.people.forEach(function (p) { if (p.pos.distanceTo(car.pos) < 12 && !p.named) { p.lookYaw = 0.6; } }); }
      if (mode === 'foot' && inp.hit('KeyG') && dCar > 22) summon(c);
      if (mode === 'foot' && (inp.hit('KeyE') || inp.padHit(3)) && people.near) { people.talk(people.near); hud.prompt(null); }
    }

    // ------- simulate
    inCar = mode === 'car' || mode === 'toCar';
    var footPose = null;
    if (mode === 'foot' || mode === 'toFoot') footPose = c.uiMode ? { pos: tmp.set(me.pos.x, me.pos.y + me.eye, me.pos.z), yaw: me.yaw, pitch: me.pitch, roll: 0 } : updateFoot(dt, c);
    if (c.uiMode && NC.inConversation()) { // face whoever you are talking to
      var tp = people.people.find(function (p) { return p.pose === 'talk' && p.pos.distanceTo(me.pos) < 4; });
      if (tp) { var want = Math.atan2(-(tp.pos.x - me.pos.x), -(tp.pos.z - me.pos.z)); me.yaw = K.dampAngle(me.yaw, want, 5, dt); me.pitch = K.damp(me.pitch, -0.05, 5, dt); }
    }
    car.update(dt, inCar ? inp : null, c, true);
    if (inCar) { me.pos.copy(car.pos); }
    var hitV = traffic.collidePlayer(car);
    if (hitV > 5) { c.shake = Math.min(1, hitV / 15); K.audio.thud(hitV / 15); burstSparks(car.pos, hitV); if (hitV > 10) { NC.event('crash', car.pos); missions.crash(); if (acts) acts.crash(); } }

    obstacles.length = 0;
    people.onRoad(roadObs); for (var i = 0; i < roadObs.length; i++) obstacles.push(roadObs[i]);
    obstacles.push({ pos: car.pos, r: 1.2, player: inCar });
    if (!inCar) obstacles.push({ pos: me.pos, r: 0.5, player: true });
    traffic.update(dt, t, obstacles, me.pos);

    var pp = inCar ? car.pos : me.pos; NC.playerPos.copy(pp);
    people.update(dt, t, pp, car, !inCar, cam.position);
    missions.update(dt, pp);
    if (acts) acts.update(dt, t, pp, car, inCar && mode === 'car');
    music.update(dt, pp.distanceTo(people.people[1].pos));
    NC.sparks.update(dt, c.stage.height * 0.9);

    // ------- camera
    var target;
    if (inCar) { var cp = car.cameraPose(dt, c.uiMode ? null : inp); target = { pos: cp.pos, look: cp.look, fov: cp.fov }; }
    var fov = S.get('fov') || 75;
    if (mode === 'foot' || mode === 'toFoot') {
      E.set(footPose.pitch, footPose.yaw, footPose.roll, 'YXZ'); camQ.setFromEuler(E); camPos.copy(footPose.pos);
    } else {
      camPos.copy(target.pos); M4.lookAt(target.pos, target.look, cam.up); camQ.setFromRotationMatrix(M4); fov = target.fov;
      if (car.cam === 'cockpit') { E.set(car.pitch + car.camPitchOff * 0.8 - 0.04, car.yaw + car.camYawOff, car.roll, 'YXZ'); camQ.setFromEuler(E); }
    }
    if (blend < 1) {
      blend = Math.min(1, blend + dt / 0.75); var k = K.clamp(blend, 0, 1), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      camPos.lerpVectors(camFrom.pos, camPos, e); Q.copy(camQ); camQ.copy(camFrom.q).slerp(Q, e);
      if (blend >= 1) mode = mode === 'toCar' ? 'car' : mode === 'toFoot' ? 'foot' : mode;
    }
    cam.position.copy(camPos); cam.quaternion.copy(camQ);
    // shake
    c.shake = K.damp(c.shake || 0, 0, 5, dt);
    var sh = (c.shake + (car.boosting && inCar ? 0.06 : 0) + (inCar ? Math.min(0.05, car.speed * 0.0006) : 0)) * (S.get('cameraShake') === false ? 0.2 : 1);
    if (sh > 0.001) { cam.position.x += (Math.random() - 0.5) * sh * 0.25; cam.position.y += (Math.random() - 0.5) * sh * 0.25; cam.rotateZ((Math.random() - 0.5) * sh * 0.02); }
    cam.fov = K.damp(cam.fov, fov, 6, dt); cam.updateProjectionMatrix();
    cam.updateMatrixWorld();

    // ------- world animation
    NC.updateLights(dt, t); NC.updateTrain(t); NC.updateSky(dt, t);
    if (NC.mobius) { NC.mobius.rotation.y = t * 0.15; NC.mobius.position.y = 26 + Math.sin(t * 0.6) * 0.8; NC.mobius.material.uniforms.uTime.value = t; }
    var gu = NC.ground.material.uniforms;
    gu.uCarPos.value.copy(car.pos); car.forward(gu.uCarDir.value); gu.uCarGlow.value.set(car.neon).multiplyScalar(0.55); gu.uLights.value = car.lights ? 1 : 0;
    NC.renderReflection(c.stage.renderer, c.scene, cam);

    // ------- post grade
    var gr = c.stage.grade.uniforms;
    gr.uDrops.value = K.damp(gr.uDrops.value, inCar && car.cam === 'cockpit' && blend >= 1 ? NC.U.rain.value * 0.9 : 0, 3, dt);
    gr.uCA.value = K.damp(gr.uCA.value, car.boosting && inCar ? 0.006 : 0.0016, 6, dt);
    gr.uFlash.value = NC.U.flash.value * 0.18;
    gr.uDamage.value = K.damp(gr.uDamage.value, me.hurtT > 0 ? 0.8 : me.health < 0.35 ? 0.35 : 0, 4, dt);

    // ------- HUD
    var prompt = null;
    if (!c.uiMode) {
      if (mode === 'foot') {
        if (people.near) prompt = '<kbd>E</kbd> Talk to ' + OASIS.util.esc(people.near.name) + (people.near.def ? ' <span style="opacity:.6">· ' + people.near.def.role + '</span>' : '');
        else if (dCar < 3.4) prompt = '<kbd>F</kbd> Get in the VANTA-7';
      } else if (mode === 'car' && car.speed < 4) prompt = '<kbd>F</kbd> Get out · <kbd>C</kbd> ' + (car.cam === 'chase' ? 'cockpit' : 'chase') + ' view';
    }
    hud.prompt(prompt);
    hud.crosshair(mode === 'foot' && !c.uiMode);
    bars.hp.set(me.health, Math.round(me.health * 100)); bars.hp.show(!inCar && me.health < 0.999); bars.hp.tick(dt);
    bars.st.set(me.stamina); bars.st.show(!inCar && me.stamina < 0.999); bars.st.tick(dt);
    bars.ni.set(car.nitro, Math.round(car.nitro * 100) + '%'); bars.ni.show(inCar && car.cam === 'chase'); bars.ni.tick(dt);
    bars.hull.set(1 - car.damage, Math.round((1 - car.damage) * 100) + '%'); bars.hull.show(inCar && car.cam === 'chase' && car.damage > 0.01); bars.hull.tick(dt);
    bars.speed.classList.toggle('on', inCar && car.cam === 'chase' && blend >= 1);
    if (inCar) { bars.speed.querySelector('b').textContent = Math.round(car.speed * 3.6); bars.speed.querySelector('i').style.transform = 'scaleX(' + car.rpm.toFixed(3) + ')'; }
    if (inCar && car.cam === 'cockpit' && t - lastHolo > 0.08) { lastHolo = t; car.updateHolo(); }
    // compass: heading + job/waypoint markers + your car when you are on foot
    var fw = tmp.set(0, 0, -1).applyQuaternion(cam.quaternion), heading = Math.atan2(fw.x, -fw.z);
    var marks = missions.markers().concat(acts ? acts.markers(pp) : []).map(function (m) { return { yaw: Math.atan2(m.at.x - cam.position.x, -(m.at.z - cam.position.z)), color: m.color, label: m.label + ' ' + Math.round(m.at.distanceTo(pp)) + 'm' }; });
    if (!inCar && dCar > 15) marks.push({ yaw: Math.atan2(car.pos.x - cam.position.x, -(car.pos.z - cam.position.z)), color: '#38f2ff', label: 'VANTA-7' });
    marks.push({ yaw: Math.atan2(0 - cam.position.x, -(0 - cam.position.z)), color: '#ff6ad5', label: pp.length() > 60 ? 'SQUARE' : '' });
    hud.setCompass(heading, marks);
  }
  function capture(cam) { camFrom.pos.copy(cam.position); camFrom.q.copy(cam.quaternion); }
  function summon(c) {
    var r = NC.snapToRoad(me.pos.x, me.pos.z);
    car.place(r.x, r.z, r.yaw); K.audio.tone(660, 0.5, { type: 'sine', vol: 0.08, slide: 1320 }); K.audio.noise(0.6, { vol: 0.08, type: 'highpass', freq: 2000 });
    for (var i = 0; i < 70; i++) NC.sparks.spawn(r.x + (Math.random() - 0.5) * 4, Math.random() * 2, r.z + (Math.random() - 0.5) * 4, 0, 1 + Math.random() * 2, 0, 0x38f2ff, 1, 0.18, -1, 1);
    c.hud.toast('The VANTA-7 is on its way to you');
  }
})();
