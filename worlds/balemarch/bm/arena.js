/* =====================================================================================
   BATTLE WORLD · arena: battles with two sides.
     clash     war machine against war machine inside a ring of light, first side to the target wins.
               Alone against computer-controlled rivals, or online with up to four on each side.
     skirmish  online only: soldiers with everything they carry, fighting over one ring on the ground.
   The host runs the clock, the score and the computer-controlled rivals; everyone reports their own losses.
     BM.Versus.start(d, side) / stop() / update(dt, t)
     d = { m: mode, g: ground, n: machines per side, k: skill 0-2, t: [[id, takedowns, losses, name, side]], b: [[machine, bot]] }
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, BM = window.BM, WAR = BM.WAR, FX = BM.FX, P = BM.player, N = BM.Net, T = THREE, V3 = T.Vector3, PI = Math.PI, R = Math.random, A = K.audio, doc = document, esc = OASIS.util.esc;
  var V = BM.Versus = { on: false, mode: null, score: [0, 0], ph: 0, time: 0, d: null, SIDES: ['Free Companies', 'Forgeborn'] };
  var G = V.GROUNDS = { ash: { name: 'The Ashfield', x: 0, z: 470, R: 165, tip: 'Open ground, nowhere to hide' }, spine: { name: 'The Broken Spine', x: 20, z: 130, R: 150, tip: 'Under the ribs of the fallen giant' }, bridge: { name: 'Cinderbridge', x: 0, z: -318, R: 60, foot: true, tip: 'The far bank, with the river of slag at your back' }, kiln: { name: 'The Kiln', x: 0, z: -806, R: 104, mech: true, tip: 'Inside the forge itself, close and hot' } };
  /* every machine is evened out here, so a dragon and your free colossus are a fair fight: [damage, share of damage taken] */
  var EVEN = V.EVEN = { colossus: [2.3, 0.18], stormhart: [0.95, 0.3], galefin: [1.5, 0.24], loomstrider: [0.8, 0.32], cinderwing: [1.1, 0.3], rimewing: [1.05, 0.3], irontide: [0.72, 0.36] };
  var NAMES = ['Vesper', 'Halloran', 'Juno', 'Tarn', 'Bexley', 'Orrin', 'Sable', 'Moth'], KINDS = Object.keys(EVEN), SKILL = [0.5, 0.8, 1.1], el = {}, bots = [], cores = [], wall = null, dead = 0, killer = null, wreck = new V3(), v = new V3(), hudT = 0, cam, hud, ctx, tellT = 0, warned = {}, spawnN = 0;
  function goal() { return V.mode === 'clash' ? V.d.n * 3 + 2 : 200; }
  function clean(t) { return String(t || '').slice(1); }
  function row(id) { return V.d.t.filter(function (r) { return r[0] === id; })[0]; }
  V.nameOf = function (id) { var r = V.d && row(id); return id === (N.me || 'me') ? 'You' : r ? r[3] : ''; };

  /* ---------------------------------------------------------------- the ring of light, and what is lying in it */
  function build() {
    var m = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 96, 1, true), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uT: { value: 0 }, uP: { value: new V3() } }, vertexShader: 'varying vec3 w; varying float h; void main(){ h = position.y + .5; vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: 'uniform float uT; uniform vec3 uP; varying vec3 w; varying float h; void main(){ float d = distance(w, uP), n = smoothstep(70., 12., d); float b = pow(1. - h, 3.) * .16 + smoothstep(.02, 0., abs(h - .012)) * .5; float g = smoothstep(.93, 1., sin(w.y * .8 - uT * 2.)) * n * .5 * (1. - h); gl_FragColor = vec4(vec3(.35, 1.1, 1.) * (b + g + n * .12 * (1. - h)), 1.); }' })); m.frustumCulled = false; m.visible = false; m.userData.noSurface = true; m.renderOrder = 8; WAR.scene.add(m); wall = m;
    for (var i = 0; i < 3; i++) { var c = new T.Mesh(new T.TorusGeometry(5, 0.35, 8, 40), new T.MeshBasicMaterial({ color: new T.Color(0.5, 2.4, 1.1) })); c.rotation.x = PI / 2; c.visible = false; c.userData.noSurface = true; WAR.scene.add(c); cores.push({ m: c, t: 0, x: 0, z: 0 }); }
    var d = doc.createElement('div'); d.className = 'bm-score'; d.innerHTML = '<div class="s0"><small></small><b></b></div><div class="mid"><b></b><small></small></div><div class="s1"><b></b><small></small></div>'; doc.getElementById('bm').appendChild(d); el.box = d; el.n0 = d.querySelector('.s0 small'); el.b0 = d.querySelector('.s0 b'); el.n1 = d.querySelector('.s1 small'); el.b1 = d.querySelector('.s1 b'); el.time = d.querySelector('.mid b'); el.goal = d.querySelector('.mid small');
    d = doc.createElement('div'); d.className = 'bm-feed'; doc.getElementById('bm').appendChild(d); el.feed = d; d = doc.createElement('div'); d.className = 'bm-table'; doc.getElementById('bm').appendChild(d); el.table = d;
  }
  V.feed = function (html, cls) { if (!el.feed) build(); var d = doc.createElement('div'); d.innerHTML = html; if (cls) d.className = cls; el.feed.appendChild(d); while (el.feed.children.length > 5) el.feed.removeChild(el.feed.firstChild); setTimeout(function () { d.classList.add('go'); setTimeout(function () { d.remove(); }, 500); }, cls === 'say' ? 9000 : 5200); };
  V.table = function () { var r = V.d ? V.d.t.slice() : []; return [0, 1].map(function (s) { return '<div class="side s' + s + '"><h4>' + V.SIDES[s] + ' <b>' + Math.floor(V.score[s]) + '</b></h4>' + r.filter(function (x) { return x[4] === s; }).sort(function (a, b) { return b[1] - a[1] || a[2] - b[2]; }).map(function (x) { return '<p class="' + (x[0] === (N.me || 'me') ? 'me' : '') + '"><span>' + esc(x[3]) + (x[0][0] === 'b' && x[0].length < 4 ? ' <em>computer</em>' : '') + '</span><b>' + x[1] + '</b><i>' + x[2] + '</i></p>'; }).join('') + '</div>'; }).join(''); };

  /* ---------------------------------------------------------------- start and stop */
  V.start = function (d, side, c) {
    ctx = c; hud = c.hud; cam = c.camera; if (!wall) build(); V.on = true; V.mode = d.m; V.d = d; V.side = side; V.score = [0, 0]; V.ph = 0; V.time = V.mode === 'clash' ? 360 : 480; V.wait = 4; V.over = 0; dead = 0; bots = []; warned = {}; spawnN = 0; var g = G[d.g], cl = V.mode === 'clash';
    P.setSide(side); P.locked = P.ghost = cl; WAR.duel = cl; P.onMechDown = mechDown; N.tune = tune; N.onEvent = heardEvent; N.nameOf = cl ? botName : null; WAR.foeDmg = 0.5; WAR.foeHp = WAR.foeScale = 1; WAR.press = 0; WAR.push = 0; P.charge = 0; P.boons = {}; P.maxHp = 100; P.maxSh = 80;
    wall.visible = cl; wall.position.set(g.x, 26, g.z); wall.scale.set(g.R, 70, g.R); cores.forEach(function (q, i) { var a = i * 2.094 + 0.5; q.x = g.x + Math.cos(a) * g.R * 0.52; q.z = g.z + Math.sin(a) * g.R * 0.52; q.t = 8 + i * 2; q.m.visible = false; });
    doc.body.classList.add('bm-versus', 'bm-play'); doc.body.classList.toggle('bm-clash', cl); el.feed.innerHTML = ''; hud.compass(!cl); hud.crosshair(true, cl ? 'ring' : ''); hud.prompt(null); if (V.host()) { if (cl) fill(); share(); }
    hud.center(V.SIDES[side], g.name, 3000); hud.objective(cl ? 'Machine clash' : 'Soldier battle', cl ? 'Take down ' + goal() + ' rival machines before they take down yours' : 'Hold the ring and break the other side. First to 200'); V.respawn();
  };
  V.host = function () { return !N.on || N.host; };
  V.stop = function () { if (!V.on) return; V.on = false; V.mode = null; dead = 0; wall.visible = false; cores.forEach(function (c) { c.m.visible = false; }); P.locked = P.ghost = false; WAR.duel = false; P.onMechDown = null; N.tune = N.onEvent = N.nameOf = null; N.header = null; P.setSide(0); P.actor.root.visible = true; P.control = true; doc.body.classList.remove('bm-versus', 'bm-clash'); el.table.classList.remove('on'); bots = []; };

  /* ---------------------------------------------------------------- arriving */
  function spot(side, i) { var g = G[V.d.g], k = V.mode === 'clash' ? 0.62 : 1, off = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (V.mode === 'clash' ? 34 : 7), z = g.z + (side ? -1 : 1) * (V.mode === 'clash' ? g.R * k : 105 + R() * 12); if (V.d.g === 'bridge' && !side) z = g.z + 62; var hw = BM.halfWidth(z) - 20; return { x: K.clamp(g.x + off + (R() - 0.5) * 6, -hw, hw), z: z, yaw: side ? 0 : PI }; }
  function tune(g, m) { var e = EVEN[g.kind]; if (!e) { g.dmgK = m ? m.might : 1; return; } if (V.mode === 'clash') { g.dmgK = e[0] * (g.bot ? SKILL[V.d.k] : 1); g.guard = e[1]; } else { g.dmgK = 0.8; g.guard = 0.55; } }
  function ready(g) { g.max = g.hp = g.beast ? g.F.hp : 5200; g.speedK = 1.25; tune(g); g.power = g.powerMax = g.beast ? g.F.power : 80; }
  V.respawn = function () {
    dead = 0; killer = null; hud.fade(0); var s = spot(V.side, V.d.t.filter(function (r) { return r[4] === V.side; }).map(function (r) { return r[0]; }).indexOf(N.me || 'me') + 1); P.yaw = s.yaw; P.control = true;
    if (V.mode === 'clash') { if (P.mech) return; var id = P.fighter, g; P.spawn(s.x, s.z, s.yaw); g = BM.spawnAlly(id, s.x, s.z, s.yaw, V.side, P.tag || '~me'); g.mine = true; ready(g); g.pos.y = 190; P.ride(g); P.pitch = 0.25; P.resetCam(); if (!spawnN++) hud.toast(g.F.help.map(function (h) { return '<b>' + h[0] + '</b> ' + h[1]; }).join(' &nbsp; ')); }
    else { P.spawn(s.x, s.z, s.yaw); P.god = true; BM.later(2.5, function () { P.god = false; }); FX.dust(s.x, P.pos.y, s.z, 5, 10); }
  };
  V.kind = function () { return P.fighter; };

  /* ---------------------------------------------------------------- losses and score */
  function mechDown(g, by) {
    var clash = V.mode === 'clash', k = by || lastBy(g); if (V.ph === 1) lost(N.me || 'me', clean(k), clash ? '' : 'm'); if (!clash) return false;
    P.mech = null; g.ctrl = null; wreck.copy(g.pos); killer = clean(k); dead = 4.5; P.control = false; P.actor.root.visible = false; P.shake = 1; P.pos.copy(g.pos); return true;
  }
  function lastBy(g) { return g.hitBy && N.clk - g.hitAt < 8 ? g.hitBy : null; }
  V.down = function () { if (V.mode === 'skirmish' && V.ph === 1) lost(N.me || 'me', P.lastBy && performance.now() - P.lastAt < 8000 ? clean(P.lastBy) : '', ''); };
  function lost(who, by, what) { if (by === who) by = ''; N.event('kill', what === 'm' ? 1 : 0, 0, who[0] === 'b' && who.length < 4 ? +who.slice(1) + 1 : 0, by); tally(who, by, what); }
  function heardEvent(m, k, x, z, y, s) { if (k !== 'kill') return BM.Lobby.event(m, k, x, z, y); if (k === 'kill') tally(m.host && y ? 'b' + (y - 1) : m.id, s, x ? 'm' : ''); }
  function tally(who, by, what) {
    var a = row(who), b = by && row(by), me = N.me || 'me'; if (!a) return; if (b && b[4] === a[4]) b = null; V.feed((b ? '<b class="s' + b[4] + '">' + esc(by === me ? 'You' : b[3]) + '</b> took down ' : '') + '<b class="s' + a[4] + '">' + esc(who === me ? 'you' : a[3]) + (what === 'm' ? (who === me ? 'r' : '’s') + ' machine' : '') + '</b>' + (b ? '' : ' went down'), who === me || by === me ? 'me' : '');
    if (by === me && who !== me) { A.success(); hud.hitmarker(true); hud.center('Takedown', a[3], 1500); if (V.mode === 'skirmish') P.charge = Math.min(1, P.charge + 0.34); }
    if (!V.host() || V.ph !== 1) return; if (b) b[1]++; a[2]++; V.score[1 - a[4]] += V.mode === 'clash' ? 1 : what === 'm' ? 10 : 5; share(); if (V.score[1 - a[4]] >= goal()) finish();
  }
  function share() { if (N.on && N.host) { V.d.b = bots.filter(function (q) { return q.g && q.g.sn != null; }).map(function (q) { return [q.g.sn, q.id]; }); N.state.d = V.d; N.push(); } }
  function finish() { V.ph = 2; V.over = 0; share(); }
  V.header = function () { return 'v' + N.Out().u(V.ph, 1).u(V.score[0], 2).u(V.score[1], 2).u(Math.max(0, V.time), 2).u(V.wait * 10, 1).s; };
  V.clock = function (q) { V.ph = q.u(1); V.score = [q.u(2), q.u(2)]; V.time = q.u(2); V.wait = q.u(1) / 10; };

  /* ---------------------------------------------------------------- computer-controlled rivals and wingmen */
  function fill() {                                       // keep both sides even: a friend who joins takes a computer's place
    var c = [0, 0]; V.d.t = V.d.t.filter(function (r) { if (r[0] === (N.me || 'me') || N.team[r[0]]) { c[r[4]]++; return true; } return bots.some(function (b) { return b.id === r[0]; }); });
    [0, 1].forEach(function (s) { var mine = bots.filter(function (b) { return b.side === s; }), want = Math.max(0, V.d.n - c[s]); while (mine.length > want) { var b = mine.pop(); bots.splice(bots.indexOf(b), 1); if (b.g) { b.g.onDie = null; b.g.remove(); } V.d.t = V.d.t.filter(function (r) { return r[0] !== b.id; }); } while (mine.length < want) { var n = 0; while (bots.some(function (q) { return q.id === 'b' + n; })) n++; var q = { id: 'b' + n, side: s, name: NAMES[n], kind: KINDS[Math.floor(R() * KINDS.length)], g: null, wait: 0.3 + mine.length * 0.7 }; bots.push(q); mine.push(q); V.d.t.push([q.id, 0, 0, q.name, s]); } });
  }
  V.refill = function () { if (V.on && V.mode === 'clash' && V.host()) { fill(); share(); } };
  function botName(g, m) { var b = m && m.host && V.d.b ? V.d.b.filter(function (q) { return q[0] === g.sn; })[0] : null; g.bot = b ? b[1] : null; var r = row(g.bot || m.id); return r ? r[3] : m.name; }
  function runBots(dt) {
    bots.forEach(function (b, i) { if (b.g && b.g.alive) { var g = b.g; if (!g.order) g.order = { x: G[V.d.g].x, z: G[V.d.g].z }; if (g.hp < g.max * 0.45 && b.think <= 0) { var c = cores.filter(function (q) { return q.t <= 0; })[0]; g.order = c ? { x: c.x, z: c.z } : { x: G[V.d.g].x, z: G[V.d.g].z }; b.think = 4; } b.think = (b.think || 0) - dt; return; }
      b.wait -= dt; if (b.wait > 0 || V.ph === 2) return; var s = spot(b.side, V.d.t.filter(function (r) { return r[4] === b.side; }).map(function (r) { return r[0]; }).indexOf(b.id) + 1), g = b.g = BM.spawnAlly(b.kind, s.x, s.z, s.yaw, b.side, '~' + b.id); g.bot = b.id; g.who = b.name; ready(g); g.pos.y = 230; g.speedK = 1; b.wait = 5;
      g.onDie = function (by) { b.wait = 5; b.kind = KINDS[Math.floor(R() * KINDS.length)]; if (V.ph === 1) lost(b.id, clean(by || lastBy(g)), ''); }; BM.later(0.5, share); });
  }

  /* ---------------------------------------------------------------- every frame */
  V.busy = function () { return V.on && dead > 0; };
  V.update = function (dt, t) {
    if (!V.on) return; var g = G[V.d.g], cl = V.mode === 'clash', i;
    if (V.host()) {
      if (V.ph === 0) { V.wait -= dt; if (V.wait <= 0) { V.ph = 1; V.wait = 0; } }
      else if (V.ph === 1) { V.time -= dt; if (V.time <= 0) { V.time = 0; finish(); }
        if (!cl) { var n = [0, 0], c = BM.PLACES[V.d.g]; [P].concat(N.list()).forEach(function (q) { if (q.alive && !q.away && Math.hypot(q.pos.x - c.x, q.pos.z - c.z) < c.r) n[q.team]++; }); V.hold = n[0] > n[1] ? 0 : n[1] > n[0] ? 1 : -1; if (V.hold >= 0) { V.score[V.hold] += Math.min(3, Math.abs(n[0] - n[1])) * dt; if (V.score[V.hold] >= goal()) finish(); } } }
      if (cl) runBots(dt);
    } else if (!cl) { var c2 = BM.PLACES[V.d.g], n2 = [0, 0]; [P].concat(N.list()).forEach(function (q) { if (q.alive && !q.away && Math.hypot(q.pos.x - c2.x, q.pos.z - c2.z) < c2.r) n2[q.team]++; }); V.hold = n2[0] > n2[1] ? 0 : n2[1] > n2[0] ? 1 : -1; }
    if (V.go !== V.ph) { if (V.ph === 1) { hud.center('', cl ? 'Fight' : 'Take the ring', 1500); A.success(); } V.go = V.ph; }
    if (V.ph === 2) { V.over += dt; if (V.over > 0.4 && !V.shown) { V.shown = 1; var w = V.score[0] === V.score[1] ? -1 : V.score[0] > V.score[1] ? 0 : 1; hud.center(w < 0 ? 'Neither side broke' : V.SIDES[w] + ' take the field', w < 0 ? 'A draw' : w === V.side ? 'Victory' : 'Defeat', 3600); if (w === V.side) A.success(); else A.tone(160, 1.6, { type: 'sawtooth', vol: 0.1, slide: 50 }); } if (V.over > 4 && V.shown === 1) { V.shown = 2; if (V.onOver) V.onOver(); } } else V.shown = 0;
    if (cl) {
      wall.material.uniforms.uT.value = t; wall.material.uniforms.uP.value.copy(P.pos);
      WAR.giants.forEach(function (q) { if (!q.alive || q.net) return; if (!q._w) { q._w = 1; q.onHurt = function (d, by) { if (by) { q.hitBy = by; q.hitAt = N.clk; } }; } var dx = q.pos.x - g.x, dz = q.pos.z - g.z, l = Math.hypot(dx, dz); if (l > g.R - 4) { q.pos.x = g.x + dx / l * (g.R - 4); q.pos.z = g.z + dz / l * (g.R - 4); if (q.vel) { var o = (q.vel.x * dx + q.vel.z * dz) / l; if (o > 0) { q.vel.x -= dx / l * o; q.vel.z -= dz / l * o; } } if (q === P.mech && !(q._e > t)) { q._e = t + 1.5; A.tone(240, 0.3, { type: 'triangle', vol: 0.08, slide: 480 }); } } });
      if (P.mech && P.mech.power != null) P.mech.power = P.mech.powerMax;
      cores.forEach(function (c) { c.t -= dt; var on = c.t <= 0; c.m.visible = on; if (!on) return; var y = BM.ground(c.x, c.z); c.m.position.set(c.x, y + 4 + Math.sin(t * 2 + c.x) * 0.8, c.z); c.m.rotation.z += dt; if (R() < dt * 10) FX.spawn('glow', c.x + (R() - 0.5) * 8, y + 1, c.z + (R() - 0.5) * 8, 0, 9, 0, 1.4, 1.1, 0.2, 0.3, 1.5, 0.7, 0); WAR.giants.forEach(function (q) { if (c.t > 0 || !q.alive || q.drop || q.pos.y - y > 48 || Math.hypot(q.pos.x - c.x, q.pos.z - c.z) > 15) return; c.t = 24; FX.ring(c.x, y + 1, c.z, 24, 0.4, 2, 0.9, 1); FX.glow(c.x, y + 6, c.z, 26, 0.4, 2, 0.9, 0.5); if (!q.net) q.hp = Math.min(q.max, q.hp + q.max * 0.35); if (q === P.mech) { hud.toast('<b>Repair core</b> · hull restored', 'good'); A.success(); } }); });
    } else { P.charge = P.mech || P.pending ? P.charge : Math.min(1, P.charge + dt / 70); if (P.charge >= 1 && !warned.m && !P.mech) { warned.m = 1; hud.toast('<b>' + esc(BM.FIGHTERS[P.fighter].name) + ' ready</b> · press X to call it down', 'good'); } if (P.charge < 0.5) warned.m = 0; WAR.giants.forEach(function (q) { if (q._w || q.net) return; q._w = 1; q.onHurt = function (d, by) { if (by && by !== 'player') { q.hitBy = by; q.hitAt = N.clk; } }; tune(q); }); var col = V.hold === V.side ? 1 : V.hold == null || V.hold < 0 ? 0 : 2; if (V._c !== col) { V._c = col; BM.World.beacons[V.d.g].set(new T.Color([0xd9cfc0, 0x58d6c8, 0xff7a2e][col])); } }
    if (dead > 0) { dead -= dt; var kg = null; WAR.giants.forEach(function (q) { if (q.alive && (q.bot === killer || q.net && !q.bot && q.net.who.id === killer)) kg = q; }); var a = t * 0.25, h = 26; cam.position.set(wreck.x + Math.sin(a) * 46, Math.max(wreck.y, BM.height(wreck.x, wreck.z)) + h, wreck.z + Math.cos(a) * 46); v.copy(wreck); if (kg) v.lerp(kg.pos, 0.55); v.y += 9; cam.lookAt(v); if (cam.fov !== 60) { cam.fov = 60; cam.updateProjectionMatrix(); } if (dead <= 0 && V.ph !== 2) V.respawn(); else if (V.ph === 2 && dead <= 0) dead = 0.1; }
    tellT -= dt; if (tellT <= 0) { tellT = 1; if (N.on) WAR.giants.forEach(function (q) { if (q.net && !q.boss) { if (N.nameOf) q.who = q.net.who.host ? N.nameOf(q, q.net.who) : q.net.who.name; tune(q, q.net.who); } }); }
    hudT -= dt; if (hudT <= 0) { hudT = 0.1; draw(); } var tb = ctx.input.down('Tab') && V.ph !== 2; if (tb !== V._tb) { V._tb = tb; el.table.classList.toggle('on', tb); if (tb) el.table.innerHTML = V.table(); }
  };
  function set(e, s) { if (e._t !== s) { e._t = s; e.textContent = s; } }
  function draw() { var s = Math.ceil(V.time), m = V.side; set(el.n0, V.SIDES[m]); set(el.b0, Math.floor(V.score[m]) + ''); set(el.n1, V.SIDES[1 - m]); set(el.b1, Math.floor(V.score[1 - m]) + ''); if (el.box._m !== m) { el.box._m = m; el.box.classList.toggle('flip', !!m); } set(el.time, V.ph === 0 ? String(Math.max(1, Math.ceil(V.wait))) : Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2)); set(el.goal, dead > 0 && V.ph === 1 ? 'Back in ' + Math.ceil(dead) : V.mode === 'clash' ? 'First to ' + goal() : V.hold == null || V.hold < 0 ? 'Nobody holds the ring' : V.hold === V.side ? 'You hold the ring' : 'They hold the ring'); }
  V.special = function () { return P.mech; };
  V.dev = { get bots() { return bots; }, cores: cores, finish: finish, goal: goal, tally: tally, get dead() { return dead; } };
})();
