/* =====================================================================================
   BALEMARCH · main: the campaign. Five lines to take, from the Ashfield to the heart of the Kiln,
   plus the title, the cinematics, the HUD, the armoury, the music and saving.
     phase 1 Ashfield · 2 Broken Spine · 3 Cinderbridge · 4 the Gate · 5 the Kilnwarden · 6 the Kiln is cold
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, BM = window.BM, WAR = BM.WAR, FX = BM.FX, P = BM.player, T = THREE, V3 = T.Vector3, PI = Math.PI, R = Math.random, A = K.audio, U = OASIS.universe, doc = document;
  var $ = function (s, r) { return (r || doc).querySelector(s); }, esc = OASIS.util.esc, TEAL = 0x58d6c8, FIRE = 0xff7a2e, PL = BM.PLACES;
  var G = BM.G = { cine: null, phase: 1, cap: 0, over: false, title: true, won: false }, ctx, hud, sv, cam, bars = {}, el = {}, look, boss = null, ally = null, frontTo = 474, evt = {}, clock = 0, fury = 1, bestStreak = 0, streak = 0, streakT = 0, hurtDirs = [], pod = null, slow = 0, panel = null, gateT = null, musicOn = 0, saveT = 0, nearShop = false, dead = 0;
  var LINES = [null,
    { id: 'ash', name: 'Ashfield', front: 474, spawn: [0, 640], task: 'Stand in the ring and take the Ashfield' },
    { id: 'spine', name: 'The Broken Spine', front: 136, spawn: [10, 460], task: 'Take the ground beneath the fallen giant' },
    { id: 'bridge', name: 'Cinderbridge', front: -304, spawn: [30, 130], task: 'Cross the river of slag and hold the far bank' },
    { id: 'gate', name: 'The Gate', front: -560, spawn: [0, -345], task: 'Silence the two slag cannons on the Wall' },
    { id: 'kiln', name: 'The Kiln', front: -790, spawn: [0, -640], task: 'Bring down the Kilnwarden' }];
  var UPS = [['carbine', 'Carbine and blade', 'Shots and cuts hit 25% harder'], ['breaker', 'Breaker charges', 'Rockets and grenades hit harder, wider'], ['armour', 'Plate and shield', '+20 health and +20 shield'], ['jets', 'Jump jets', 'Burn 35% longer'], ['colossus', 'Colossus drive', 'Your giant is tougher and hits harder'], ['charge', 'Field dynamo', 'The colossus charges 25% faster']];
  var MARSHAL = 'Marshal Tovre', ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  function roman(n) { return ROMAN[n] || String(n); }
  function save() { K.save.set('campaign', sv); }
  function load() { sv = Object.assign({ phase: 1, tour: 1, marks: 0, kills: 0, giants: 0, seen: false, won: 0, up: {} }, K.save.get('campaign', null) || {}); sv.phase = Math.max(1, Math.min(5, sv.phase | 0)); P.up = sv.up; }
  function mods() { return U && U.mods ? U.mods('balemarch') : null; }
  function applyStats() {
    var m = mods(), d = m && m.danger || 1, tr = sv.tour - 1; P.boons = U && U.boons ? U.boons() : {}; P.up = sv.up;
    WAR.foeDmg = (0.62 + tr * 0.22) * (0.7 + 0.3 * d); WAR.foeHp = 1 + tr * 0.25; WAR.foeScale = 1 + tr * 0.15; P.maxHp = 100 + 20 * (sv.up.armour || 0); P.maxSh = 80 + 20 * (sv.up.armour || 0); P.hp = Math.min(P.hp, P.maxHp);
  }
  function marks(n) { n = Math.round(n * (1 + (P.boons.fortune || 0))); sv.marks += n; return n; }
  function charge(n) { if (sv.phase < 2 && !sv.won || P.mech || P.pending) return; var was = P.charge; P.charge = Math.min(1, P.charge + n * (1 + 0.25 * (sv.up.charge || 0))); if (was < 1 && P.charge >= 1) { hud.toast('<b>Colossus ready</b> · press X to call it down', 'good'); A.success(); } }
  function say(who, line, ms) { if (G.title) return; hud.say(who, line, ms); A.tone(900, 0.04, { type: 'square', vol: 0.025, verb: false }); A.noise(0.1, { vol: 0.03, type: 'bandpass', freq: 1800, verb: false }); }

  /* ---------------------------------------------------------------- the page on top of the world */
  function dom() {
    var d = doc.createElement('div'); d.id = 'bm'; d.innerHTML =
      '<div class="bm-hurt"></div><div class="bm-dirs"></div>' +
      '<div class="bm-front"><div class="line"><i></i>' + LINES.slice(1).map(function (l, i) { return '<span data-n="' + (i + 1) + '"><b></b></span>'; }).join('') + '</div><em></em></div>' +
      '<div class="bm-boss"><b>The Kilnwarden</b><div><i></i><u></u></div><small></small></div>' +
      '<div class="bm-mark"><i></i><span></span></div>' +
      '<div class="bm-arms"><div class="gun"><small></small><b></b></div><div class="row"><span class="ab nade"><kbd>G</kbd><u></u><em>Grenade</em></span><span class="ab strike"><kbd>Q</kbd><u></u><em>Skyfall</em></span><span class="ab colo"><kbd>X</kbd><u></u><em>Colossus</em></span></div></div>' +
      '<div class="bm-streak"></div><div class="bm-bars"><i></i><i></i></div><div class="bm-skip"><kbd>Space</kbd>Skip</div>' +
      '<div class="bm-title"><div class="in"><small>A permanent war</small><h1>Battle World</h1><p>The Kiln has never gone out. It pours iron soldiers into this valley, day and night. The Free Companies, volunteers from every other world, are here to put it out.</p><div class="btns"></div><div class="keys"><span><kbd>W A S D</kbd>Move</span><span><kbd>Mouse</kbd>Aim, fire, right button to steady</span><span><kbd>Shift</kbd>Sprint</span><span><kbd>Space</kbd>Jump, hold in the air for jets</span><span><kbd>C</kbd>Dodge</span><span><kbd>1 2 3</kbd>Carbine, breaker, arc blade</span><span><kbd>F</kbd>Quick cut</span><span><kbd>G</kbd>Grenade</span><span><kbd>Q</kbd>Skyfall strike</span><span><kbd>V</kbd>Skimmer bike</span><span><kbd>X</kbd>Call your colossus</span><span><kbd>E</kbd>Armoury, board, use</span></div></div></div>' +
      '<div class="bm-shop"></div>';
    doc.body.appendChild(d); ['hurt', 'dirs', 'front', 'boss', 'mark', 'arms', 'streak', 'bars', 'skip', 'title', 'shop'].forEach(function (k) { el[k] = $('.bm-' + k, d); }); el.root = d; el.nodes = d.querySelectorAll('.line span'); el.fill = $('.line i', d); el.cap = $('.bm-front em', d); el.gunS = $('.gun small', d); el.gunB = $('.gun b', d); el.nade = $('.nade', d); el.strike = $('.strike', d); el.colo = $('.colo', d); el.bossI = $('.bm-boss i', d); el.bossU = $('.bm-boss u', d); el.bossS = $('.bm-boss small', d);
  }
  function text(e, s) { if (e._t !== s) { e._t = s; e.textContent = s; } }
  function cls(e, c, on) { on = !!on; if (e['_' + c] !== on) { e['_' + c] = on; e.classList.toggle(c, on); } }

  /* ---------------------------------------------------------------- cinematics: a list of shots, always skippable */
  function cine(shots, done, o) { o = o || {}; G.cine = { s: shots, i: 0, t: 0, done: done, title: o.title, o: o, off: null }; P.control = false; doc.body.classList.toggle('bm-cine', !o.title); if (shots[0].on) shots[0].on(); }
  function endCine() { var c = G.cine; if (!c) return; G.cine = null; doc.body.classList.remove('bm-cine'); P.control = true; P.resetCam(); cam.up.set(0, 1, 0); hud.fade(0); if (c.done) c.done(); }
  var pa = new V3(), pb = new V3(), la = new V3(), lb = new V3();
  function at(a, o) { if (typeof a === 'function') return o.copy(a()); return o.set(a[0], a[1] + Math.max(BM.LAVA_Y, BM.height(a[0], a[2])), a[2]); }
  function runCine(dt, t) {
    var c = G.cine, s = c.s[c.i]; c.t += dt; var k = Math.min(1, c.t / s.d), e = s.lin ? k : k * k * (3 - 2 * k); at(s.p[0], pa); at(s.p[1] || s.p[0], pb); pa.lerp(pb, e); at(s.l[0], la); at(s.l[1] || s.l[0], lb); la.lerp(lb, e);
    var gy = BM.height(pa.x, pa.z) + 1; if (pa.y < gy) pa.y = gy; P.shake = Math.max(0, Math.min(1, P.shake) - dt * 1.5); var sh = P.shake * P.shake * 0.8; cam.position.copy(pa); cam.position.y += Math.sin(t * 60) * sh; cam.position.x += Math.sin(t * 49) * sh + Math.sin(t * 0.9) * 0.08; cam.lookAt(la); var fv = s.f || 50; if (cam.fov !== fv) { cam.fov = fv; cam.updateProjectionMatrix(); }
    if (!c.title) hud.fade(c.t < 0.35 && c.i > 0 && !s.cut ? 1 - c.t / 0.35 : s.d - c.t < 0.35 && !(c.s[c.i + 1] && c.s[c.i + 1].cut) ? 1 - (s.d - c.t) / 0.35 : 0);
    if (!c.title && c.t > 0.3 && (ctx.input.hit('Space') || ctx.input.hit('Enter') || ctx.input.padHit(0))) { if (c.o.skip) c.o.skip(); endCine(); return; }
    if (c.t >= s.d) { c.i++; c.t = 0; if (c.i >= c.s.length) { if (c.title) { c.i = 0; } else { endCine(); return; } } if (c.s[c.i].on) c.s[c.i].on(); }
  }
  var FLY = [{ d: 17, lin: 1, f: 46, p: [[70, 34, 640], [-40, 26, 500]], l: [[-10, 8, 430], [10, 12, 380]] }, { d: 16, lin: 1, f: 44, p: [[-110, 40, -120], [60, 52, -210]], l: [[0, 26, -520], [0, 40, -760]] }, { d: 16, lin: 1, f: 48, p: [[-46, 9, 545], [30, 12, 515]], l: [[30, 6, 430], [0, 9, 400]] }];

  function intro() {
    var x = 6, z = 806, fall = 0;
    cine([
      { d: 7, f: 48, p: [[-30, 130, 930], [0, 62, 690]], l: [[0, 30, 300], [0, 14, 380]], on: function () { hud.say('', 'Every world in the OASIS has a sky. This one has a lid.', 6200); } },
      { d: 6.5, f: 42, p: [[-58, 7, 545], [36, 8, 505]], l: [[20, 5, 430], [0, 6, 425]], on: function () { hud.say('', 'Under it, the Forgeborn march. Nobody is inside the armour. There never was.', 6000); } },
      { d: 7, f: 46, p: [[90, 34, -170], [20, 58, -430]], l: [[0, 30, -640], [0, 60, -900]], on: function () { hud.say('', 'They are poured in the Kiln, and the Kiln does not sleep.', 6000); } },
      { d: 6, f: 50, p: [[-60, 30, 900], [-24, 10, 872]], l: [[10, 12, 800], [0, 12, 700]], on: function () { hud.say('', 'So the Free Companies do not sleep either. Welcome to the line.', 5600); } },
      { d: 4.6, f: 52, cut: 0, p: [[x - 11, 2.2, z + 13], [x - 8.5, 1.9, z + 10]], l: [[x, 26, z], function () { return pod.position; }], on: function () { P.pos.set(x, BM.floor(x, z, 60), z); fall = 1; dropPod(x, z, 1.5); } }
    ], begin, { skip: function () { pod.position.y = BM.height(x, z); pod.userData.t = -1; } });
  }
  function dropPod(x, z, delay) { pod.visible = true; pod.position.set(x, BM.height(x, z) + 420, z); pod.userData.t = delay; pod.userData.x = x; }
  function podTick(dt) {
    var u = pod.userData; if (u.t < 0 || !pod.visible) return; u.t -= dt; if (u.t < 0) u.t = 0; var gy = BM.height(pod.position.x, pod.position.z); if (u.t > 0) return; pod.position.y -= 330 * dt; FX.jet(pod.position.x, pod.position.y + 4, pod.position.z, 0, 40, 0, 3.4, false);
    if (pod.position.y <= gy) { pod.position.y = gy; u.t = -1; FX.explode(pod.position.x, gy, pod.position.z, 7); FX.dust(pod.position.x, gy, pod.position.z, 13, 28); FX.stomp(pod.position.x, pod.position.z, 3); P.shake = 1; }
  }

  /* ---------------------------------------------------------------- the campaign */
  function begin() {                                    // put the player on the ground, in the current phase
    G.title = false; if (!sv.seen) { sv.seen = true; save(); } var first = G.phase === 1 && !sv.won && G.cap === 0; if (first) P.spawn(6, 800, PI); else respawn(true); doc.body.classList.add('bm-play'); hud.compass(true); hud.crosshair(true); objective(); applyStats(); P.hp = P.maxHp; P.sh = P.maxSh;
    hud.center(first ? 'The Free Companies' : 'Tour ' + roman(sv.tour), first ? 'Battle World' : LINES[G.phase].name, 3400);
    if (first) { BM.later(1.2, function () { say(MARSHAL, 'Another volunteer. Good. Your skimmer is keyed to you: press V, ride north, and find the ring of light on the Ashfield.'); }); BM.later(8, function () { hud.toast('<b>V</b> Skimmer &nbsp; <b>Shift</b> Boost'); }); }
    ctx.setUI(false);
  }
  function setPhase(n, quiet) {
    G.phase = sv.phase = n; G.cap = 0; evt = {}; save(); var L = LINES[n]; frontTo = L.front; WAR.arena = null; WAR.spawnFoe = null; WAR.hold = false;
    ['ash', 'spine', 'bridge'].forEach(function (id, i) { BM.World.beacons[id].set(new T.Color(i + 1 < n ? TEAL : FIRE)); }); if (n < 5) BM.resetGate(); else BM.breachGate(); setupBatteries(n === 4); if (quiet) WAR.deploy(L.front, true); objective();
    if (n === 5) { WAR.arena = { z: -806 }; } if (n >= 2 && n < 5 && !ally && !quiet) BM.later(6, callAlly); if (n >= 3 && quiet) BM.later(1, callAlly);
  }
  function objective() { if (G.title) return; var L = LINES[G.phase], tx = L.task; if (G.phase === 4) { var n = BM.World.batteries.filter(function (b) { return b.alive; }).length; tx = n ? 'Silence the slag cannons on the Wall (' + (2 - n) + ' of 2)' : 'Break the Gate. Rockets, skyfall and giants all count'; } if (G.won) { hud.objective('The Kiln is cold', 'Walk the valley, or start the next tour at the armoury'); return; } hud.objective(L.name, tx); }
  function callAlly() { if (ally || G.phase < 2 || G.phase > 4 || G.title) return; var z = WAR.front + 60, x = R() < 0.5 ? -46 : 46; if (Math.abs(z - BM.riverZ(x)) < 45) z = BM.riverZ(x) + 60; ally = BM.giant({ kind: 'colossus', x: x, z: z, yaw: PI, hp: 5200 }); ally.speedK = 1; ally.pos.y = 380; ally.drop = { v: 90 }; ally.onDie = function () { ally = null; BM.later(45, callAlly); }; if (!evt.ally) { evt.ally = 1; say(MARSHAL, 'Colossus coming down on your left. Give it room.'); } }
  function titan(x, z, hp) { var g = BM.giant({ kind: 'forgetitan', x: x, z: z, yaw: 0, hp: (hp || 3600) * WAR.foeHp }); FX.explode(x, g.pos.y + 6, z, 12, { hot: true }); FX.dust(x, g.pos.y, z, 20, 26); return g; }
  function titans() { return WAR.giants.filter(function (g) { return g.team && g.alive && !g.boss; }).length; }
  function respawn(first) {
    var L = LINES[G.phase], s = L.spawn, x = s[0] + (R() - 0.5) * 14, z = s[1]; if (G.phase === 5) { z = -726; } else if (!first) z = Math.min(z, WAR.front + 150); if (P.bike) P.dismount(); P.spawn(x, z, PI); P.god = true; setTimeout(function () { P.god = false; }, 2500); FX.glow(x, P.pos.y + 1, z, 9, 0.6, 2.2, 2, 0.6); FX.dust(x, P.pos.y, z, 5, 10); dead = 0; hud.fade(0); if (boss && boss.alive && !first) boss.hp = Math.min(boss.max, boss.hp + boss.max * 0.08);
  }
  function capture() {
    var n = G.phase, L = LINES[n]; BM.World.beacons[L.id].set(new T.Color(TEAL)); hud.center('Ground taken', L.name, 3600); A.success(); horn(); FX.ring(PL[L.id].x, PL[L.id].y + 1, PL[L.id].z, 40, 0.3, 2, 1.8, 1.6);
    var m = marks(120 + n * 60); K.oc.earn(20 + n * 5, 'BATTLE WORLD: took ' + L.name, 'point:' + n); hud.toast('<b>+' + m + '</b> war marks', 'good'); charge(0.4); setPhase(n + 1);
    var lines = [null, 'The Ashfield is ours. That beacon is yours too: stop there any time to spend your marks. Now look up.', 'They will be telling that one for years. The river is next, and there is only one bridge that matters.', 'We are across! Nobody has been across in a hundred days. Those cannons on the Wall, take them out.'];
    BM.later(4.2, function () { say(MARSHAL, lines[n], 6500); }); if (n === 1 && !sv.colossus) { sv.colossus = 1; BM.later(11, function () { P.charge = 1; say(MARSHAL, 'One of those giants answers to you now. Press X and step back.', 6000); hud.center('New command', 'Call your colossus', 3600); hud.toast('<b>X</b> Call it down &nbsp; <b>E</b> Climb in', 'good'); A.success(); }); }
  }
  function captureTick(dt) {
    var L = LINES[G.phase], C = PL[L.id], d = Math.hypot(P.pos.x - C.x, P.pos.z - C.z), inside = P.alive && d < C.r && frontTo === WAR.front, fr = 0, fo = 0; G.inside = inside; G.ct = (G.ct || 0) - dt; if (G.ct <= 0) { G.ct = 0.4; G.fr = WAR.count(C.x, C.z, C.r, 0); G.fo = WAR.count(C.x, C.z, C.r, 1); } fr = G.fr; fo = G.fo; var tit = G.phase > 1 && titans() ? 0.45 : 1;
    var v = inside ? K.clamp(0.012 + (fr + (P.mech ? 10 : 3) - fo) * 0.0016, 0.004, 0.019) * tit : G.cap > 0.02 ? -0.004 : 0; G.cap = K.clamp(G.cap + v * dt, evt.t2 ? 0.66 : evt.t1 ? 0.33 : 0, 1);
    WAR.push = K.damp(WAR.push, 2 + G.cap * 14 + (inside ? 4 : 0), 0.5, dt); WAR.press = inside ? 16 : 6;
    if (inside && !evt.t0) { evt.t0 = 1; say(MARSHAL, G.phase === 1 ? 'You are in the ring. Hold it and thin them out.' : G.phase === 2 ? 'Stay under the ribs. They hate the ribs.' : 'Far bank! Dig in and do not give them the bridge.'); }
    if (G.cap > 0.33 && !evt.t1) { evt.t1 = 1; if (G.phase === 1) { wave(); say(MARSHAL, 'Brutes in the smoke. Big hammers, slow hands. Dodge late.'); } else { titan(G.phase === 2 ? -30 : 40, WAR.front - 130); say(MARSHAL, G.phase === 2 ? 'The ground is shaking. Forge Titan, walking straight at you!' : 'Titan at the far end of the road!'); horn(true); } }
    if (G.cap > 0.66 && !evt.t2) { evt.t2 = 1; wave(); if (G.phase === 3) { titan(-60, WAR.front - 140); horn(true); say(MARSHAL, 'Another titan! Get a colossus down if you have one.'); } else say(MARSHAL, 'They are breaking. One more push!'); }
    if (G.cap >= 1) capture();
  }
  function wave() { var n = 0; WAR.men.forEach(function (m) { if (m.team && m.st === 'gone' && n < 26) { m.t = 0; n++; } }); var b = 0; WAR.men.forEach(function (m) { if (m.team && m.k === 'husk' && b < 5 && m.st === 'go' && Math.abs(m.x) < 90) { m.k = 'brute'; m.hp = 340 * WAR.foeHp; m.s = 1.55; b++; } }); }

  /* the Wall */
  function setupBatteries(live) { BM.World.batteries.forEach(function (b, i) { b.alive = live || G.phase < 4; b.live = live; b.hp = b.max = 2200 * WAR.foeHp; b.t = 2 + i * 2.2; b.team = 1; b.r = 6; b.mesh.rotation.x = 0; b.hurt = function (d, by) { if (!b.alive || !b.live) return false; b.hp -= d; if (b.hp > 0) return false; b.alive = false; FX.explode(b.pos.x, b.pos.y, b.pos.z, 15, { hot: true, air: true }); P.shake += 0.4; b.mesh.rotation.x = 0.35; hud.toast('<b>Slag cannon destroyed</b> · +' + marks(90) + ' marks', 'good'); charge(0.25); objective(); if (!BM.World.batteries.some(function (x) { return x.alive; })) { say(MARSHAL, 'Both guns are quiet. Now the Gate. Hit it with everything that explodes.'); horn(); } return true; }; });
    if (!gateT) gateT = { team: 1, alive: false, r: 9, pos: new V3(0, BM.World.gate.y + 9, BM.World.gate.z + 5), hurt: function (d, by) { if (!gateT.alive || BM.World.batteries.some(function (b) { return b.alive; })) return false; gateT.hp -= d; gateT.flash = 1; if (gateT.hp > 0) return false; gateT.alive = false; gateFall(); return true; } }; gateT.hp = gateT.max = 5200 * WAR.foeHp; gateT.alive = live; WAR.extraTargets = live ? BM.World.batteries.concat([gateT]) : []; }
  function gateFall() { var y = gateT.pos.y; for (var i = 0; i < 7; i++) (function (i) { BM.later(i * 0.16, function () { FX.explode((R() - 0.5) * 18, y - 6 + R() * 14, -676, 9, { hot: true, air: true }); P.shake += 0.35; }); })(i); BM.later(0.9, function () { BM.breachGate(); horn(); }); hud.center('The Gate is down', 'Into the Kiln', 3600); K.oc.earn(40, 'BATTLE WORLD: broke the Gate', 'point:4'); hud.toast('<b>+' + marks(360) + '</b> war marks', 'good'); charge(1); WAR.arena = null; frontTo = -640; evt.gate = 1; hud.objective('The Gate', 'Walk through the breach'); say(MARSHAL, 'It is open. It is actually open. Go!'); }
  function gatePhase(dt) {
    if (gateT.alive) { BM.World.batteries.forEach(function (b) { if (!b.alive) { if (R() < dt * 9) FX.puff(b.pos.x, b.pos.y, b.pos.z, 3, 0.04, 3.4); return; } b.t -= dt; if (b.t < 0) { b.t = 5.5 + R() * 2; var close = P.alive && P.pos.z < -360 && R() < 0.7, m = close ? { x: P.pos.x + P.vel.x * 1.4, z: P.pos.z + P.vel.z * 1.4 } : WAR.foeSpot(1, b.pos.x, b.pos.z, 260); if (m) for (var i = 0; i < 3; i++) (function (i) { BM.later(i * 0.28, function () { if (!b.alive) return; var x = m.x + (R() - 0.5) * 13, z = m.z + (R() - 0.5) * 13, y = BM.height(x, z); WAR.lob({ x: b.pos.x, y: b.pos.y + 2, z: b.pos.z + 5, team: 1, r: 7, dmg: 90, size: 7, g: 26 }, x, y, z, 62); FX.ring(x, y + 0.5, z, 8, 2.6, 0.5, 0.1, 1.8); FX.muzzle(b.pos.x, b.pos.y, b.pos.z + 6, true, 7); FX.gun(b.pos.x, b.pos.y, b.pos.z, true, true); }); })(i); } }); if (!evt.t1 && P.pos.z < -470) { evt.t1 = 1; titan(-60, -600, 3000); horn(true); say(MARSHAL, 'Titan under the Wall. Red rings mean slag: do not stand in them.'); } }
    if (evt.gate && P.alive && P.pos.z < -712 && !G.cine) bossStart();
  }

  /* the Kilnwarden */
  function bossStart() {
    if (P.bike) P.dismount(); if (P.mech) { P.mech.pos.x = 0; P.mech.pos.z = Math.max(P.mech.pos.z, -724); } setPhase(5); makeBoss(); boss.frozen = true; G.safeB = boss.safe = true; WAR.men.forEach(function (m) { if (m.team) { m.st = 'gone'; m.y = -99; m.t = 6 + R() * 8; } }); horn(true);
    cine([{ d: 4.2, f: 56, p: [[-34, 4, -792], [-24, 5, -800]], l: [[0, 10, -862], [0, 24, -862]], on: function () { boss.actor.play('chest-open', { once: true, speed: 0.3, fade: 0.2 }); } }, { d: 4.4, f: 44, cut: 1, p: [[26, 9, -800], [17, 11, -808]], l: [[0, 27, -862], [0, 30, -862]], on: function () { boss.open = 3; hud.center('Keeper of the fire', 'The Kilnwarden', 4000); boss.actor.play('idle-sword', { speed: 0.5, fade: 0.8 }); P.shake = 0.9; A.tone(48, 3.5, { type: 'sawtooth', vol: 0.3, slide: 30 }); A.noise(3, { vol: 0.3, freq: 300, slide: 60 }); } }], function () { boss.frozen = false; boss.safe = false; objective(); say(MARSHAL, 'Its chest is sealed until that hammer lands. Jump the wave, then shoot the heart!', 7000); });
  }
  function makeBoss() { if (boss) boss.remove(); boss = BM.giant({ kind: 'warden', x: 0, z: -862, yaw: 0, hp: 15000 * (1 + (sv.tour - 1) * 0.3) }); boss.onDie = victory; boss.dmgK = 1; boss.keep = true; boss.stage = 0; }
  function bossTick(dt) {
    if (!boss) { if (!G.cine) { makeBoss(); } return; } if (!boss.alive) return; var k = boss.hp / boss.max; if (boss.stage < 1 && k < 0.66 || boss.stage < 2 && k < 0.33) { boss.stage++; boss.speedK = 1 + boss.stage * 0.16; boss.open = 2; horn(true); wave(); FX.explode(boss.pos.x, boss.pos.y + 34, boss.pos.z, 16, { hot: true, air: true }); say(MARSHAL, boss.stage === 1 ? 'It is calling more of them. Keep moving!' : 'It is cracking! Everything you have left, now!'); charge(0.5); if (boss.stage === 2) titan(70, -880, 2400); }
    if (boss.open > 0 && !boss.wasOpen) { hud.toast('<b>The heart is open</b> · shoot the core', 'good'); } boss.wasOpen = boss.open > 0; if (R() < dt * 2) FX.flame(boss.pos.x + (R() - 0.5) * 12, boss.pos.y + 30, boss.pos.z, 3);
  }
  function victory() {
    G.won = true; sv.won++; WAR.hold = true; WAR.hot = false; slow = 2.2; BM.waves.length = 0; WAR.giants.forEach(function (g) { if (g.team && g !== boss && g.alive) g.die(null); }); K.oc.earn(150, 'BATTLE WORLD: felled the Kilnwarden', 'warden'); K.oc.earn(60 + sv.tour * 20, 'BATTLE WORLD: finished tour ' + sv.tour, 'tour:' + sv.tour); if (U && U.deed) U.deed('kiln-cold-' + sv.tour, 'Put out the Kiln in Battle World', { weight: 8, peace: 8, vigor: 2 }); marks(900); sv.tour++; sv.phase = 1; save();
    BM.later(4.2, function () { WAR.men.concat(WAR.extras).forEach(function (m) { if (m.team && m.st !== 'gone' && m.st !== 'dead') WAR.hurtMan(m, 9999, null, 0, 0); }); if (P.mech) P.eject(); });
    BM.later(5.2, function () { cine([{ d: 6.5, f: 46, p: [function () { return vv.set(boss.pos.x - 62, boss.pos.y + 13, boss.pos.z + 46); }, function () { return vv.set(boss.pos.x - 48, boss.pos.y + 24, boss.pos.z + 58); }], l: [function () { return boss.pos; }, [0, 50, -1010]], on: function () { hud.say('', 'The Kiln goes quiet. For the first time in a hundred years, you can hear the wind.', 6000); } }, { d: 8, f: 50, p: [[-20, 60, -600], [40, 130, -420]], l: [[0, 60, -900], [0, 90, -1000]], on: function () { hud.center('Tour ' + roman(sv.tour - 1) + ' complete', 'The Kiln is cold', 6500); A.success(); } }], function () { objective(); say(MARSHAL, 'Go home, volunteer. Or stay. It always lights again, and there is always another tour.', 7000); BM.later(5, shop); }); });
  }
  function newTour() { closeShop(); hud.fade(1); setTimeout(function () { reset(); hud.fade(0); begin(); hud.center('Tour ' + roman(sv.tour), 'The Kiln is lit again', 3600); }, 500); }
  function reset() { if (P.mech) P.eject(); if (P.pending) { P.pending.remove(); P.pending = null; } BM.clearLater(); WAR.giants.slice().forEach(function (g) { g.remove(); }); boss = ally = null; G.won = false; WAR.hold = false; WAR.hot = true; WAR.shells.length = 0; WAR.push = 0; BM.waves.length = 0; P.charge = 0; applyStats(); setPhase(sv.phase, true); WAR.front = frontTo; }

  /* ---------------------------------------------------------------- the armoury */
  function cost(k) { return Math.round((90 + 110 * (sv.up[k] || 0)) / 10) * 10; }
  function shop() {
    if (G.cine || G.title || !P.alive) return; panel = 'shop'; ctx.setUI(true); P.control = false; var h = '<div class="box"><header><div><small>Quartermaster Bex</small><h2>The armoury</h2></div><p><b>' + Math.floor(sv.marks).toLocaleString('en-IN') + '</b> war marks</p></header><div class="ups">' + UPS.map(function (u) { var l = sv.up[u[0]] || 0, c = cost(u[0]); return '<button data-u="' + u[0] + '"' + (l >= 5 || sv.marks < c ? ' disabled' : '') + '><b>' + u[1] + '</b><span>' + u[2] + '</span><i>' + [0, 1, 2, 3, 4].map(function (i) { return '<u class="' + (i < l ? 'on' : '') + '"></u>'; }).join('') + '</i><em>' + (l >= 5 ? 'Finished' : c + ' marks') + '</em></button>'; }).join('') + '</div><footer><span>' + sv.kills.toLocaleString('en-IN') + ' Forgeborn broken · ' + sv.giants + ' giants felled · tour ' + roman(sv.tour) + '</span>' + (G.won ? '<button data-tour>Begin tour ' + roman(sv.tour) + '</button>' : '') + '<button data-x>' + (G.won ? 'Stay a while' : 'Back to the line') + '</button></footer></div>'; el.shop.innerHTML = h; el.shop.classList.add('on');
  }
  function closeShop() { panel = null; el.shop.classList.remove('on'); P.control = true; ctx.setUI(false); }
  function shopClick(e) { var b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.u) { var k = b.dataset.u, c = cost(k); if (sv.marks < c) return; sv.marks -= c; sv.up[k] = (sv.up[k] || 0) + 1; A.success(); applyStats(); P.hp = P.maxHp; save(); shop(); } else if (b.hasAttribute('data-tour')) newTour(); else closeShop(); }

  /* ---------------------------------------------------------------- what the war tells us */
  WAR.on.hit = function (h, k) { hud.hitmarker(k || h && h.weak); A.tone(k ? 1500 : 2100, 0.035, { type: 'square', vol: k ? 0.05 : 0.025, verb: false }); };
  WAR.on.kill = function (m, by) { var v = { brute: 18, tank: 30, ship: 35 }[m.k] || 4; if (by === 'player' && !m.extra || by === 'colossus' && !m.extra || m.k === 'tank' || m.k === 'ship') { sv.kills++; marks(v); streak++; streakT = 3.2; charge(({ brute: 0.05, tank: 0.12, ship: 0.14 }[m.k] || 0.014) * (P.mech ? 0 : 1)); if (m.k === 'tank' || m.k === 'ship') hud.toast('<b>' + (m.k === 'tank' ? 'Crawler' : 'Gunship') + ' destroyed</b> · +' + v + ' marks', 'good'); } };
  WAR.on.giantDown = function (g, by) { if (!g.team || g.boss) return; sv.giants++; var m = marks(140); hud.center('Giant down', 'Forge Titan', 2600); hud.toast('<b>+' + m + '</b> war marks', 'good'); charge(0.35); slow = Math.max(slow, by ? 0.7 : 0); if (U && U.deed && by) U.deed('titan', 'Felled a Forge Titan in Battle World', { weight: 3, vigor: 2 }); save(); };
  WAR.on.blast = function (x, y, z, r, d, by) { (WAR.extraTargets || []).forEach(function (e) { if (e.alive) { var q = Math.hypot(e.pos.x - x, e.pos.y - y, e.pos.z - z); if (q < r + e.r) e.hurt(d * (by ? 1 : 0.15), by); } }); };
  WAR.on.playerHurt = function (d, x, z, deep) { hurtDirs.push({ x: x, z: z, t: 1 }); if (hurtDirs.length > 4) hurtDirs.shift(); if (deep) A.noise(0.12, { vol: 0.12, freq: 700, slide: 200 }); else A.tone(1300, 0.08, { type: 'sawtooth', vol: 0.035, slide: 700 }); };
  WAR.on.playerDown = function () { dead = 0.001; hud.center('', 'You are down', 2600); A.tone(180, 1.4, { type: 'sawtooth', vol: 0.12, slide: 40 }); };
  WAR.on.board = function (on) { hud.crosshair(true, on ? 'ring' : ''); hud.hint(''); if (on) { hud.center('Colossus', 'All yours', 2200); hud.toast('<b>Left</b> Arm cannon &nbsp; <b>Right</b> Fists &nbsp; <b>Space</b> Ground pound &nbsp; <b>E</b> Eject'); } };
  WAR.on.note = function (s, k) { if (k === 'strike') say('Orbital battery', 'Skyfall on your mark.', 1800); else if (s) hud.toast(s); };

  /* ---------------------------------------------------------------- music: drums that listen to the fight, and a low choir of saws */
  var beat = 0, nextB = 0, CH = [[41.2, 61.7, 98], [36.7, 55, 92.5], [32.7, 49, 77.8], [36.7, 58.3, 87.3]], BO = [[55, 82.4, 110], [51.9, 77.8, 103.8], [49, 73.4, 98], [58.3, 87.3, 116.5]];
  function music(dt) { if (!A.ready || ctx.paused || S0('music') === false) return; var now = A.ctx.currentTime, b = 60 / (boss && boss.alive ? 118 : 96) / 2; if (nextB < now - 0.5) nextB = now + 0.05; while (nextB < now + 0.12) { note(beat, nextB - now, b); beat++; nextB += b; } }
  function S0(k) { return OASIS.settings.get(k); }
  function drum(v, f, dl) { A.tone(f, 0.42, { vol: v, slide: f * 0.5, delay: dl, bus: 'music', attack: 0.003 }); A.noise(0.09, { vol: v * 0.5, freq: 700, slide: 120, delay: dl, bus: 'music' }); }
  function note(i, dl, b) {
    var s = i % 16, bar = Math.floor(i / 16) % 4, calm = G.won || G.title, bb = boss && boss.alive, hot = bb ? 1 : musicOn, c = (bb ? BO : CH)[bar];
    if (s === 0) c.forEach(function (f, j) { A.tone(f * (calm ? 2 : 1), b * 17, { type: calm ? 'triangle' : 'sawtooth', vol: (calm ? 0.05 : 0.028 + hot * 0.02) / (1 + j * 0.3), attack: b * 3, delay: dl, bus: 'music' }); }); if (calm) { if (s % 4 === 0 && R() < 0.7) A.tone(c[(s / 4) % 3] * 8, 1.6, { type: 'sine', vol: 0.03, attack: 0.02, delay: dl, bus: 'music' }); return; }
    if (hot < 0.15) { if (s === 0 || s === 11) drum(0.14, 60, dl); return; }
    if ([0, 3, 6, 8, 11, 14].indexOf(s) >= 0) drum(0.22 + (s === 0 || s === 8 ? 0.14 : 0), s === 0 ? 58 : 74, dl); if (s % 2 && hot > 0.45) A.noise(0.05, { vol: 0.04 + 0.03 * (s % 4 === 3), type: 'bandpass', freq: 2600, delay: dl, bus: 'music', verb: false }); if ((s === 4 || s === 12) && hot > 0.35) A.noise(0.2, { vol: 0.12, type: 'bandpass', freq: 1300, slide: 500, delay: dl, bus: 'music' });
    if (hot > 0.55 && s % 2 === 0) A.tone(c[0] * (s % 8 === 6 ? 2.4 : 2), b * 1.1, { type: 'sawtooth', vol: 0.04, delay: dl, bus: 'music', verb: false }); if (bb && (s === 0 || s === 10) && bar % 2 === 0) [2, 3, 4].forEach(function (k) { A.tone(c[0] * k, b * 6, { type: 'sawtooth', vol: 0.035, attack: 0.05, delay: dl, bus: 'music' }); });
  }
  function horn(foe) { (foe ? [55, 58.3, 82.4] : [98, 147, 196]).forEach(function (f, i) { A.tone(f, 2.6, { type: 'sawtooth', vol: 0.09, attack: 0.18, delay: foe ? 0 : i * 0.16, slide: foe ? f * 0.94 : f }); }); }

  /* ---------------------------------------------------------------- HUD */
  var vv = new V3();
  function target() { if (G.won) return null; var n = G.phase; if (P.pending && !P.pending.drop) return { p: vv.copy(P.pending.pos).setY(P.pending.pos.y + 22), t: 'Your colossus' }; if (n < 4) { var C = PL[LINES[n].id]; return G.inside ? null : { p: vv.set(C.x, C.y + 9, C.z), t: LINES[n].name }; } if (n === 4) { var b = BM.World.batteries.filter(function (x) { return x.alive; }).sort(function (a, c) { return a.pos.distanceTo(P.pos) - c.pos.distanceTo(P.pos); })[0]; return b ? { p: vv.copy(b.pos), t: 'Slag cannon' } : { p: vv.set(0, gateT.pos.y, evt.gate ? -720 : -676), t: evt.gate ? 'Breach' : 'Gate' }; } if (boss && boss.alive) return { p: boss.chest(vv), t: boss.open > 0 ? 'Core' : 'Kilnwarden' }; return null; }
  function hudTick(dt) {
    bars.hp.set(P.mech ? P.mech.hp / P.mech.max : P.hp / P.maxHp, P.mech ? Math.ceil(P.mech.hp) + '' : Math.ceil(P.hp) + ''); bars.sh.set(P.mech ? P.mech.power / 80 : P.sh / P.maxSh, P.mech ? Math.ceil(P.mech.power) + ' s' : Math.ceil(P.sh) + ''); if (bars.m !== !!P.mech) { bars.m = !!P.mech; bars.hp.label(P.mech ? 'Hull' : 'Health'); bars.sh.label(P.mech ? 'Power' : 'Shield'); } bars.hp.tick(dt); bars.sh.tick(dt); bars.jet.set(P.fuel, ''); bars.jet.el.style.opacity = P.fuel < 0.99 && !P.mech ? 1 : 0;
    var w = P.WEP[P.wep], ry = P.reloading(); text(el.gunS, P.mech ? 'Colossus' : P.bike ? 'Skimmer' : w.name); text(el.gunB, P.mech ? 'Arm cannon' : P.bike ? 'Twin guns' : w.mag ? (ry ? 'Reloading' : w.ammo + ' / ' + w.mag) : 'Ready'); cls(el.gunB, 'low', w.mag && !P.bike && !P.mech && w.ammo <= w.mag * 0.25);
    function ab(e, k, on) { k = Math.round(K.clamp(k, 0, 1) * 50) / 50; if (e._k !== k) { e._k = k; e.style.setProperty('--k', k); } cls(e, 'on', on); } ab(el.nade, P.nades >= 3 ? 1 : (P.nades + 1 - P.nadeCd / 9) / 3, P.nades > 0); ab(el.strike, 1 - P.strikeCd / 32, P.strikeCd <= 0); ab(el.colo, P.mech || P.pending ? 1 : P.charge, P.charge >= 1 || P.pending); cls(el.colo, 'off', sv.phase < 2 && !sv.won && !sv.colossus);
    var n = G.phase; for (var i = 0; i < 5; i++) { cls(el.nodes[i], 'done', i + 1 < n || G.won); cls(el.nodes[i], 'now', i + 1 === n && !G.won); } var c = n < 4 ? G.cap : n === 4 ? gateProgress() : boss ? 1 - boss.hp / boss.max : 0, f = G.won ? 1 : Math.min(1, (n - 1 + c * 0.999) / 4); if (Math.abs((el.fill._v || -1) - f) > 0.002) { el.fill._v = f; el.fill.style.transform = 'scaleX(' + f + ')'; }
    text(el.cap, G.won ? '' : n < 4 && (G.inside || G.cap > 0) ? LINES[n].name + ' ' + Math.floor(G.cap * 100) + '%' + (G.inside && titans() && n > 1 ? ' · titan on the field' : !G.inside && G.cap > 0 ? ' · get back in the ring' : '') : ''); cls(el.boss, 'on', n === 5 && boss && !G.cine && boss.alive); if (boss) { var bk = Math.max(0, boss.hp / boss.max); el.bossI.style.transform = 'scaleX(' + bk + ')'; el.bossU._v = Math.max(bk, (el.bossU._v == null ? 1 : el.bossU._v) - dt * 0.12); el.bossU.style.transform = 'scaleX(' + el.bossU._v + ')'; text(el.bossS, boss.open > 0 ? 'The heart is open' : 'Armoured'); cls(el.boss, 'open', boss.open > 0); }
    var tg = target(); if (tg && !G.cine) { var dst = tg.p.distanceTo(P.pos), dx = tg.p.x - P.pos.x, dz = tg.p.z - P.pos.z, yw = Math.atan2(dx, -dz); G.markYaw = yw; vv.copy(tg.p).project(cam); var beh = vv.z > 1, x = beh ? -vv.x : vv.x, y = beh ? -1 : vv.y, lim = 0.86; if (Math.abs(x) > lim || Math.abs(y) > 0.78 || beh) { x = K.clamp(x, -lim, lim); if (beh) x = x < 0 ? -lim : lim; y = K.clamp(y, -0.6, 0.62); } el.mark.style.transform = 'translate(' + ((x * 0.5 + 0.5) * innerWidth).toFixed(1) + 'px,' + ((0.5 - y * 0.5) * innerHeight).toFixed(1) + 'px)'; text(el.mark.lastChild, tg.t + ' · ' + Math.round(dst) + ' m'); cls(el.mark, 'on', true); } else { cls(el.mark, 'on', false); G.markYaw = null; }
    G.cmp = (G.cmp || 0) - dt; if (G.cmp <= 0) { G.cmp = 0.05; hud.setCompass(Math.atan2(Math.sin(P.yaw), -Math.cos(P.yaw)), G.markYaw == null ? [] : [{ yaw: G.markYaw, color: '#58d6c8' }]); }
    var hk = Math.max(0, 1 - P.hp / P.maxHp * 1.6), flash = 0; hurtDirs = hurtDirs.filter(function (h) { h.t -= dt * 1.3; flash = Math.max(flash, h.t); return h.t > 0; }); var ho = Math.round(Math.min(1, hk * (0.75 + Math.sin(clock * 5) * 0.12) + flash * 0.3) * 40) / 40; if (el.hurt._o !== ho) { el.hurt._o = ho; el.hurt.style.opacity = ho; } while (el.dirs.childElementCount < 4) el.dirs.appendChild(doc.createElement('i')); for (i = 0; i < 4; i++) { var q = el.dirs.children[i], h = hurtDirs[i]; q.style.opacity = h ? h.t : 0; if (h) { var a = Math.atan2(h.x - P.pos.x, -(h.z - P.pos.z)) - Math.atan2(Math.sin(P.yaw), -Math.cos(P.yaw)); q.style.transform = 'rotate(' + a + 'rad) translateY(-150px)'; } }
    streakT -= dt; if (streakT <= 0 && streak) { bestStreak = Math.max(bestStreak, streak); streak = 0; } text(el.streak, streak >= 5 ? streak + ' broken' : ''); cls(el.streak, 'on', streak >= 5);
  }
  function gateProgress() { var B = BM.World.batteries, s = 0; B.forEach(function (b) { s += b.alive ? 1 - b.hp / b.max : 1; }); return s / 4 + (gateT.alive ? 1 - gateT.hp / gateT.max : 1) * 0.5; }
  function prompts() {
    var pr = null, d; nearShop = false; if (P.alive && !P.mech && !G.cine) { if (P.pending && !P.pending.drop && P.pending.alive && P.pending.pos.distanceTo(P.pos) < 26) pr = '<kbd>E</kbd>Climb into the colossus'; else { var sh = BM.World.armoury, sp = sh && (sh.pos || sh), near = sp && Math.hypot(P.pos.x - sp.x, P.pos.z - sp.z) < 6; ['ash', 'spine', 'bridge'].forEach(function (id, i) { if ((i + 1 < G.phase || G.won) && Math.hypot(P.pos.x - PL[id].x, P.pos.z - PL[id].z) < 7) near = true; }); if (near) { nearShop = true; pr = '<kbd>E</kbd>Armoury: spend ' + Math.floor(sv.marks) + ' war marks'; } } } hud.prompt(pr); if (nearShop && ctx.input.hit('KeyE')) shop();
  }

  /* ---------------------------------------------------------------- build */
  function build(c) {
    ctx = c; hud = c.hud; cam = c.camera; load(); dom(); var st = c.stage; look = K.Look(st, { sky: {}, ao: true, godrays: true, godrayStrength: 0.3, sun: { dir: [-0.78, 0.34, -0.36], intensity: 3.4, range: 75, color: 0xffc890, ambient: 0.5 }, fog: { color: 0x6e5c54, density: 0.0011, height: 0, falloff: 0.012 }, autoExposure: 0.6, exposureKey: 0.2 }); BM.look = look; BM.buildSky(look); BM.bake(WAR.CLIPS); BM.buildLand(c.scene); BM.buildWorld(c.scene); FX.init(c.scene, c.camera, function (s) { P.shake = Math.min(1.2, P.shake + s); }); WAR.init(c.scene); P.init(c.scene, c.camera, c.input);
    var SC = BM.Units.PAL; pod = new T.Mesh(BM.Build(1).bone(0).mat(SC.STEEL).cyl(1.05, 1.35, 3.1, 0, 1.9, 0, 0, 0, 0, 12).mat(SC.DARK).cyl(1.5, 1.7, 0.5, 0, 0.3, 0, 0, 0, 0, 12).dome(1.05, 0, 3.4, 0).mat(SC.BONE).box(0.5, 2.2, 0.5, 1.5, 1.3, 0, 0.08).box(0.5, 2.2, 0.5, -1.5, 1.3, 0, 0.08).box(0.5, 2.2, 0.5, 0, 1.3, -1.5, 0.08).build(), BM.material({ detail: 'hull', scale: 0.8, dust: 0.5 })); pod.castShadow = true; pod.visible = false; pod.userData.t = -1; pod.userData.noSurface = true; c.scene.add(pod);
    bars.sh = hud.bar('sh', 'Shield', '#58d6c8'); bars.hp = hud.bar('hp', 'Health', '#f0ece2'); bars.jet = hud.bar('jet', 'Jets', '#9fb4c8'); K.Ambient({ type: 'ash', scene: c.scene }); K.Ambient({ type: 'embers', scene: c.scene, density: 0.5 });
    G.phase = sv.phase; applyStats(); setPhase(sv.phase, true); WAR.front = frontTo; if (sv.phase === 5) setupBatteries(false); P.spawn(6, 800, PI); P.god = true; P.control = false; look.setSun([-0.78, 0.341, -0.36], 3.41); look.setSun([-0.78, 0.34, -0.36], 3.4, 0xffc890);
    G.wind = A.loop({ type: 'bandpass', freq: 300, q: 0.6, vol: 0.10, lfo: 0.07 }); G.rumble = A.loop({ type: 'lowpass', freq: 95, q: 0.8, vol: 0.34 }); G.wind.set(1); G.rumble.set(1); G.motor = A.engine({ base: 52, range: 190, vol: 0.05 });
    if (U) { U.playerPos = function () { return P.pos; }; try { U.gate({ x: -20, y: BM.height(-20, 868), z: 868, yaw: PI * 0.82 }); } catch (e) { console.warn(e); } OASIS.on('universe', applyStats); }
    el.shop.addEventListener('click', shopClick);
  }
  function titleCard() {
    G.title = true; doc.body.classList.add('bm-titled'); ctx.setUI(true); var prog = sv.seen && (sv.phase > 1 || sv.won), b = $('.btns', el.title); b.innerHTML = prog ? '<button data-go>Return to ' + esc(LINES[sv.phase].name) + '</button><button class="q" data-new>Restart this tour</button>' : '<button data-go>Drop in</button>' + (sv.seen ? '<button class="q" data-film>Watch the opening</button>' : ''); el.title.classList.add('on'); cine(sv.phase >= 4 ? [FLY[1]] : [FLY[2], FLY[0], FLY[1]], null, { title: true });
    b.onclick = function (e) { var t = e.target.closest('button'); if (!t) return; A.ensure(); el.title.classList.remove('on'); doc.body.classList.remove('bm-titled'); G.cine = null; hud.fade(1); if (t.hasAttribute('data-new')) { sv.phase = 1; reset(); } P.god = false; ctx.setUI(false); horn(); setTimeout(function () { hud.fade(0); G.title = false; if (t.hasAttribute('data-film') || !sv.seen) intro(); else { P.control = true; begin(); } }, 350); };
  }

  /* ---------------------------------------------------------------- the frame */
  function update(dt, t) {
    var real = dt; if (WAR.hitstop > 0) { WAR.hitstop -= dt; dt *= 0.12; } if (slow > 0) { slow -= real; dt *= 0.32; } clock += dt; BM.shared.uTime.value = clock; if (panel) dt = Math.min(dt, 0.05) * 0.25;
    BM.runLater(dt); var gap = frontTo - WAR.front; if (Math.abs(gap) > 0.01) WAR.front += Math.sign(gap) * Math.min(Math.abs(gap), 11 * dt);
    if (!G.title) P.update(dt, clock, G); if (G.cine) runCine(real, clock); podTick(dt); BM.updateGiants(dt, clock); WAR.update(dt, clock, cam); BM.updateWorld(dt); if (G.won && G.fade !== 0) { fury = Math.max(0, fury - real * 0.12); } else fury = K.damp(fury, 1, 0.8, real); BM.skyU.uFury.value = fury; var gk = 0.05 + 0.95 * fury; [BM.World.stoneMat, BM.World.ironMat].forEach(function (m) { var u = m.userData.u.uGlowK; if (m._g == null) m._g = u.value; u.value = m._g * gk; }); if (BM.lava) BM.lava.material.uniforms.uK.value = 0.3 + 0.7 * fury; if (BM.World.plumeU && BM.World.plumeU.uK) BM.World.plumeU.uK.value = fury;
    if (!G.title && !G.cine && !G.won) { if (G.phase < 4) captureTick(dt); else if (G.phase === 4) gatePhase(dt); else bossTick(dt); }
    if (!P.alive) { dead += real; if (dead > 2.7 && dead < 9) hud.fade(1); if (dead > 3.4) respawn(); }
    if (gateT && gateT.flash > 0) gateT.flash -= dt; BM.updateLand(cam); BM.flushScorch(ctx.stage.renderer); FX.update(dt, clock);
    if (!G.title) { if (!G.cine) prompts(); else hud.prompt(null); hudTick(real); } musicOn = K.damp(musicOn, G.won || G.title ? 0 : Math.min(1, 0.25 + P.attackers * 0.1 + (G.inside ? 0.35 : 0) + (titans() ? 0.4 : 0) + (P.mech ? 0.4 : 0)), 0.6, real); music(real);
    if (G.motor.set) G.motor.set(P.bike ? Math.min(1, P.speed / 46) : 0, P.bike ? 0.7 : 0, !!P.bike && P.alive); G.rumble.set(G.won ? 0.1 : 1); saveT += real; if (saveT > 20) { saveT = 0; save(); }
  }
  K.start({ id: 'balemarch', name: 'BATTLE WORLD', root: '../../', canvas: $('#view'), stage: { fov: 70, near: 0.15, far: 3200, shadows: true, bloom: { strength: 0.42, radius: 0.6, threshold: 1 }, grade: { uVignette: 0.28, uSat: 1.06, uContrast: 1.06, uGrain: 0.02 } },
    controls: '<kbd>W A S D</kbd> move &nbsp; <kbd>Shift</kbd> sprint &nbsp; <kbd>Space</kbd> jump, hold for jets &nbsp; <kbd>C</kbd> dodge<br><kbd>1 2 3</kbd> carbine, breaker, arc blade &nbsp; <kbd>R</kbd> reload &nbsp; <kbd>F</kbd> quick cut &nbsp; <kbd>G</kbd> grenade<br><kbd>Q</kbd> skyfall strike &nbsp; <kbd>V</kbd> skimmer &nbsp; <kbd>X</kbd> colossus &nbsp; <kbd>E</kbd> use, board, eject', build: build, update: update, ready: titleCard,
    onEscape: function () { if (panel) { closeShop(); return true; } return false; }, onPause: function (p) { if (p) save(); } });
  BM.dev = { setPhase: setPhase, reset: reset, begin: begin, intro: intro, bossStart: bossStart, victory: function () { if (boss) boss.hurt(1e9, 'player', true); }, titan: titan, capture: capture, shop: shop, callAlly: callAlly, get boss() { return boss; }, get sv() { return sv; }, endCine: endCine, el: el, charge: function () { P.charge = 1; } };
  window.addEventListener('beforeunload', save);
})();
