/* =====================================================================================
   BATTLE WORLD · net: friends in the same battle. Built on OASIS.rooms (os/js/world-rooms.js), which
   decides who may meet; positions then go straight between the players' computers.
     Every player owns their own body and their own war machines. Everyone else sees a full copy that is
     steered by what the owner sends, so all attacks are played for real on every screen.
     Who decides a hit: explosions, claws, fire and beams are decided by the one who is hit.
     Rifle and blade hits on another person are decided by the shooter. The host also owns the Forgeborn
     giants, the Kilnwarden, the line, the clock and the score.
     The hundreds of ordinary soldiers are not shared: each screen has its own.
   Nothing that arrives here ever pays OASIS Credits.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, BM = window.BM, WAR = BM.WAR, FX = BM.FX, P = BM.player, T = THREE, V3 = T.Vector3, R = Math.random, doc = document;
  var N = BM.Net = { room: null, on: false, host: false, guest: false, mode: null, me: '', bid: '', clk: 0, team: {}, h: null, onHost: null };
  var CH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_', IX = {}, i; for (i = 0; i < 64; i++) IX[CH[i]] = i;
  var KINDS = N.KINDS = ['colossus', 'stormhart', 'galefin', 'loomstrider', 'cinderwing', 'rimewing', 'irontide', 'forgetitan', 'warden'], ATKS = ['jab', 'cross', 'hook', 'pound', 'spit', 'hslam', 'hsweep', 'rain'], TAU = Math.PI * 2;

  /* ---------------------------------------------------------------- numbers as short text */
  function Out() { var s = ''; return { u: function (v, n) { v = Math.max(0, Math.min(Math.pow(64, n) - 1, Math.round(v) || 0)); var t = ''; while (n--) { t = CH[v % 64] + t; v = Math.floor(v / 64); } s += t; return this; }, f: function (v, lo, hi, n) { return this.u((v - lo) / (hi - lo) * (Math.pow(64, n) - 1), n); }, a: function (v, n) { return this.f(((v % TAU) + TAU) % TAU, 0, TAU, n); }, p: function (q) { return this.f(q.x, -520, 520, 3).f(q.y, -80, 700, 3).f(q.z, -1300, 1300, 3); }, c: function (n) { return this.u((n || 0) % 64, 1); }, get s() { return s; } }; }
  function In(s) { var i = 0; return { u: function (n) { var v = 0; while (n--) { var q = IX[s[i++]]; if (q === undefined) throw 0; v = v * 64 + q; } return v; }, f: function (lo, hi, n) { return lo + this.u(n) / (Math.pow(64, n) - 1) * (hi - lo); }, a: function (n) { return this.f(0, TAU, n); }, p: function () { return { x: this.f(-520, 520, 3), y: this.f(-80, 700, 3), z: this.f(-1300, 1300, 3) }; } }; }
  N.Out = Out; N.In = In;
  function bits() { var v = 0; for (var i = 0; i < arguments.length; i++) if (arguments[i]) v |= 1 << i; return v; }
  function since(now, was) { return was == null ? 0 : (now - was + 64) % 64; }      // how often a counter ticked, however many messages were lost

  /* ---------------------------------------------------------------- war machines */
  var serial = 0;
  function packMachine(g) {
    var c = g.cNow || g.ctrl || {}, aim = g.beast ? g.aim : g.aimF || g.tg || g.pos; if (g.ctrl && !g.beast && g.ctrl.aim && !g.aimF) aim = g.ctrl.aim; if (aim.y == null) aim = { x: aim.x, y: BM.height(aim.x, aim.z), z: aim.z };
    return Out().u(KINDS.indexOf(g.kind), 1).c(g.sn).u(bits(g.alive, g.drop, g.air, c.fire && !(g.dive > 0), c.run, g.team), 1).p(g.pos).a(g.yaw, 2).f(c.pitch || 0, -1.6, 1.6, 1).p(aim).f(g.hp / g.max, 0, 1, 2).c(g.ev.p).c(g.ev.s).c(g.ev.j).c(g.ev.a).u(Math.max(0, ATKS.indexOf(g.ev.n)), 1).c(g.ev.f).s;
  }
  function readMachine(s) { var q = In(s), k = q.u(1), sn = q.u(1), b = q.u(1); if (!KINDS[k]) throw 0; return { kind: KINDS[k], sn: sn, alive: b & 1, drop: b & 2, air: b & 4, fire: b & 8, run: b & 16, team: b & 32 ? 1 : 0, pos: q.p(), yaw: q.a(2), pitch: q.f(-1.6, 1.6, 1), aim: q.p(), hp: q.f(0, 1, 2), n: { p: q.u(1), s: q.u(1), j: q.u(1), a: q.u(1), i: q.u(1), f: q.u(1) } }; }
  /* what we have to tell the others about: everything we own that is alive or has just died */
  function mine() { return WAR.giants.filter(function (g) { return !g.net && (g.alive || g.dead < 2.5); }); }

  function Driver(g, who) {                               // steers a copy from what its owner sends
    var d = { who: who, sp: 0, r: null, vx: 0, vy: 0, vz: 0, at: N.clk, c: { x: 0, z: 0, vy: 0, yaw: g.yaw, pitch: 0, up: 0, fwd: 0, run: false, fire: false, aim: new V3().copy(g.pos), shots: 0, atk: null } };
    d.take = function (r) {
      var o = d.r, dt = N.clk - d.at; if (o && dt > 0.02) { var k = 0.7, jump = Math.hypot(r.pos.x - o.pos.x, r.pos.z - o.pos.z) > 60; if (!jump) { d.vx += ((r.pos.x - o.pos.x) / dt - d.vx) * k; d.vy += ((r.pos.y - o.pos.y) / dt - d.vy) * k; d.vz += ((r.pos.z - o.pos.z) / dt - d.vz) * k; } }
      if (o) { d.p = (d.p || 0) + since(r.n.p, o.n.p); d.s = (d.s || 0) + since(r.n.s, o.n.s); d.j = (d.j || 0) + since(r.n.j, o.n.j); if (since(r.n.a, o.n.a)) d.c.atk = ATKS[r.n.i]; d.c.shots = Math.min(5, d.c.shots + since(r.n.f, o.n.f)); }
      d.r = r; d.at = N.clk; g.hp = r.alive ? Math.max(1, r.hp * g.max) : 0; if (!r.alive && g.alive) { g.die(null); }
    };
    d.drive = function (q, dt) {
      var r = d.r, c = d.c, F = g.F; c.punch = c.special = c.pound = false; if (!r) return c; var age = Math.min(0.4, N.clk - d.at) + 0.06, quiet = N.clk - d.at > 1.2; if (quiet) d.vx = d.vy = d.vz = 0;
      var tx = r.pos.x + d.vx * age, ty = r.pos.y + d.vy * age, tz = r.pos.z + d.vz * age, ex = tx - g.pos.x, ey = ty - g.pos.y, ez = tz - g.pos.z, far = Math.hypot(ex, ez) > 55 || Math.abs(ey) > 70, k = far ? 1 : 1 - Math.exp(-dt * (g.beast ? 5 : 7)); d.sp = Math.hypot(d.vx, d.vz);
      g.pos.x += ex * k; g.pos.z += ez * k; if (!g.hop && !(g.dive > 0) && (g.air || far)) g.pos.y += ey * k; if (F && F.air && F.air !== 'always') g.air = !!r.air;
      if (F) { var top = r.run ? F.run : F.speed; c.x = d.vx / top; c.z = d.vz / top; } else { c.x = d.sp > 1 ? d.vx / d.sp : 0; c.z = d.sp > 1 ? d.vz / d.sp : 0; g.mvx = c.x; g.mvz = c.z; }
      c.vy = d.vy; c.yaw = r.yaw; c.pitch = r.pitch; c.run = !!r.run; c.fire = !!r.fire && !quiet; c.aim.x += (r.aim.x - c.aim.x) * Math.min(1, dt * 14); c.aim.y += (r.aim.y - c.aim.y) * Math.min(1, dt * 14); c.aim.z += (r.aim.z - c.aim.z) * Math.min(1, dt * 14); if (!g.beast) g.tg = c.aim;
      if (d.p > 0) { d.p = 0; g.atk = null; g.lockT = 0; c.punch = true; } if (d.s > 0) { d.s = 0; g.spT = 0; g.lockT = 0; if (!(g.dive > 0)) c.special = true; } if (d.j > 0) { d.j = 0; g.jT = 0; g.lockT = 0; c.pound = true; } return c;
    };
    return d;
  }
  function machineFor(m, r) {                             // the copy of one of a friend's machines, made when it first shows up
    var key = r.kind + r.sn, g = m.mechs[key]; if (g && WAR.giants.indexOf(g) >= 0) return g; if (!r.alive) return null;
    if (r.kind === 'warden') { g = BM.MAIN.boss(); if (!g || g.net && g.net.who !== m) return null; } else {
      if (Object.keys(m.mechs).length > 14) m.mechs = {}; if (WAR.giants.length > 24) return null; var o = { x: r.pos.x, z: r.pos.z, yaw: r.yaw, team: r.team, by: '~' + m.id }; if (r.kind === 'colossus' || r.kind === 'forgetitan') { o.kind = r.kind; g = BM.giant(o); if (r.kind === 'colossus') g.F = BM.FIGHTERS.colossus; } else { o.id = r.kind; g = BM.beast(o); }
      g.pos.y = r.pos.y; if (r.drop) g.drop = { v: 70 }; g.tag = '~' + m.id; g.by = '~' + m.id; g.dmgK = m.might; }
    g.net = Driver(g, m); g.sn = r.sn; if (N.mode !== 'campaign') g.who = N.nameOf ? N.nameOf(g, m) : m.name; m.mechs[key] = g; g.wake = 0; if (N.tune && r.kind !== 'warden') N.tune(g, m); return g;
  }

  /* ---------------------------------------------------------------- people on foot */
  var a = new V3(), b = new V3(), qn = new T.Quaternion(), qe = new T.Quaternion(), eu = new T.Euler(0, 0, 0, 'YXZ'), UP = new V3(0, 1, 0);
  function packBody() {
    var I = P.live || {}, w = P.WEP[P.wep], aim = P.aimed || P.pos, hit = N.slot(P.hitWho);
    return Out().u(bits(P.alive, P.mech, P.bike, P.grounded, I.sprint, I.fire && w.ammo > 0 && !P.reloading()), 1).u(bits(I.raise, P.reloading(), P.away, P.god, P.wep & 1, P.wep & 2), 1).p(P.pos).a(P.bike ? P.dir : P.face == null ? P.yaw : P.face, 2).f(P.pitch, -1.6, 1.6, 2).p(aim).f(P.hp / P.maxHp, 0, 1, 1).f(P.sh / P.maxSh, 0, 1, 1).c(P.nRk).c(P.nGr).c(P.nSw).c(P.nDo).u(hit, 1).c(P.hits && P.hits[P.hitWho]).s;
  }
  function readBody(s) { var q = In(s), f = q.u(1), k = q.u(1); return { alive: !!(f & 1), mech: !!(f & 2), bike: !!(f & 4), ground: !!(f & 8), sprint: !!(f & 16), fire: !!(f & 32), raise: !!(k & 1), rel: !!(k & 2), away: !!(k & 4), god: !!(k & 8), wep: Math.min(2, k >> 4), pos: q.p(), yaw: q.a(2), pitch: q.f(-1.6, 1.6, 2), aim: q.p(), hp: q.f(0, 1, 1), sh: q.f(0, 1, 1), n: { r: q.u(1), g: q.u(1), s: q.u(1), d: q.u(1) }, hit: q.u(1), hits: q.u(1) }; }

  function Mate(p) {                                      // one friend: their body, bike, machines and name
    var m = { id: p.id, handle: p.handle, name: p.name || p.handle, hue: p.hue, side: 0, team: 0, role: 's', pos: new V3(0, -200, 0), vel: new V3(), yaw: 0, face: 0, alive: false, away: false, mech: false, god: false, r: null, at: N.clk, mechs: {}, body: null, cd: 0, swing: 0, roll: 0, thr: 0, hp: 1, sh: 1, host: false, might: 1, aim: new V3(), up: 0, flash: 0, evN: null, lastHit: null };
    m.setSide = function (t) { if (m.team === t && m.body) return; m.side = m.team = t; if (m.body) m.body.side(t); };
    m.take = function (r) {
      var o = m.r, dt = N.clk - m.at; if (!m.body) { m.body = BM.heroBody(WAR.scene, m.team); m.pos.copy(r.pos); }
      if (o && dt > 0.02) { var jump = Math.hypot(r.pos.x - o.pos.x, r.pos.z - o.pos.z) > 25; m.vel.set(jump ? 0 : (r.pos.x - o.pos.x) / dt, jump ? 0 : (r.pos.y - o.pos.y) / dt, jump ? 0 : (r.pos.z - o.pos.z) / dt); if (jump) m.pos.copy(r.pos); }
      if (o) { if (since(r.n.r, o.n.r) && r.alive) rocket(m, r); if (since(r.n.g, o.n.g) && r.alive) grenade(m, r); if (since(r.n.s, o.n.s) && r.alive) swing(m); if (since(r.n.d, o.n.d) && r.alive) { m.roll = 0.6; m.body.A.upper(null); m.body.A.play('roll', { once: true, from: 0.25, speed: 2.35, fade: 0.06 }); } }
      // their rifle and blade found us
      if (r.hit === N.slot(N.me) && r.hit < 63) { var k = m.lastHit == null ? 0 : since(r.hits, m.lastHit); m.lastHit = r.hits; if (k && m.team !== P.team && P.alive && !P.mech) P.hurt(Math.min(k, 40) * 5, m.pos.x, m.pos.z, false, 0, '^' + m.id); }
      if (o && o.alive && !r.alive) { m.body.A.upper(null); m.body.A.play('death-c', { once: true, fade: 0.1 }); } if (o && !o.alive && r.alive) { m.body.A.key = null; m.pos.copy(r.pos); FX.glow(r.pos.x, r.pos.y + 1, r.pos.z, 9, 0.6, 2.2, 2, 0.6); FX.dust(r.pos.x, r.pos.y, r.pos.z, 5, 10); }
      m.r = r; m.at = N.clk; m.alive = r.alive; m.mech = r.mech; m.away = r.away; m.god = r.god; m.hp = r.hp; m.sh = r.sh;
    };
    m.hurt = function (d, by, weak) { if (!m.alive || m.god || by !== 'player') return false; P.hitWho = m.id; P.hits = P.hits || {}; P.hits[m.id] = (P.hits[m.id] || 0) + Math.max(1, Math.round(d * (weak ? 1.5 : 1) * 0.6 / 5)); m.flash = 1; return false; };
    m.remove = function () { if (m.body) m.body.remove(); m.body = null; m.alive = false; Object.keys(m.mechs).forEach(function (k) { var g = m.mechs[k]; if (g.net && !g.boss) g.remove(); }); m.mechs = {}; };
    m.update = function (dt, t) { body(m, dt, t); };
    return m;
  }
  function muzzle(m, out) { return out.set(0, 0.07, 0.72).applyMatrix4(m.body.guns[m.r ? m.r.wep : 0].matrixWorld); }
  function rocket(m, r) { muzzle(m, a); if (a.distanceTo(m.pos) > 4) a.copy(m.pos).setY(m.pos.y + 1.4); b.copy(r.aim).sub(a).normalize(); WAR.shell({ x: a.x, y: a.y, z: a.z, vx: b.x * 95, vy: b.y * 95 + 0.6, vz: b.z * 95, g: 3, team: m.team, r: 6.2, dmg: 230 * m.might, size: 5, by: '^' + m.id, trail: 0.02 }); FX.muzzle(a.x, a.y, a.z, m.team, 1.6); if (FX.dist(a.x, a.y, a.z) < 160) { K.audio.noise(0.3, { vol: 0.2, freq: 900, slide: 90 }); } }
  function grenade(m, r) { a.copy(m.pos).setY(m.pos.y + 1.6); m.body.A.upper('grenade-throw', { once: true, from: 0.75, speed: 1.5, fade: 0.05 }); m.thr = 0.55; WAR.lob({ x: a.x, y: a.y, z: a.z, team: m.team, r: 6, dmg: 170 * m.might, size: 5, by: '^' + m.id, g: 14 }, r.aim.x, r.aim.y, r.aim.z, 26); }
  function swing(m) { m.sw = ((m.sw == null ? -1 : m.sw) + 1) % 3; var c = [['sword-regular-a', 1.0, 0.42], ['sword-regular-b', 1.1, 0.5], ['two-handed-horizontal-swing', 1.75, 0.72]][m.sw]; m.body.A.upper(null); m.body.A.play(c[0], { once: true, speed: c[1], fade: 0.07 }); m.swing = c[2]; m.cut = c[2] - 0.2; }

  function body(m, dt, t) {
    var B = m.body, r = m.r; if (r && !r.mech && N.mode === 'campaign') for (var q in m.mechs) m.mechs[q].who = ''; if (!B || !r) return; var A = B.A, age = Math.min(0.35, N.clk - m.at) + 0.05, quiet = N.clk - m.at > 1.5; if (quiet) m.vel.set(0, 0, 0);
    var show = !r.away && !(r.mech && !m.ride); A.root.visible = show; if (!show && !r.mech) { m.pos.copy(r.pos); B.bike.visible = false; return; }
    m.flash = Math.max(0, m.flash - dt * 5); A.mesh.material.userData.u.uHit.value = m.flash * 0.5; B.guns.forEach(function (g, i) { g.visible = !r.bike && !r.mech && i === (m.swing > 0 ? 2 : r.wep); });
    if (r.mech) { m.pos.copy(r.pos); B.bike.visible = false; ride(m, dt); return; }
    a.set(r.pos.x + m.vel.x * age, r.pos.y + m.vel.y * age, r.pos.z + m.vel.z * age); m.pos.lerp(a, m.pos.distanceTo(a) > 12 ? 1 : 1 - Math.exp(-dt * 11)); m.face = K.dampAngle(m.face, r.yaw, 14, dt); var gy = BM.floor(m.pos.x, m.pos.z, m.pos.y + 0.5); if (r.ground && Math.abs(m.pos.y - gy) < 1.2) m.pos.y = K.damp(m.pos.y, gy, 20, dt);
    var spd = Math.hypot(m.vel.x, m.vel.z), fx = Math.sin(m.face), fz = Math.cos(m.face); m.aim.lerp(b.set(r.aim.x, r.aim.y, r.aim.z), Math.min(1, dt * 16)); m.swing -= dt; m.roll -= dt; m.thr -= dt;
    if (r.bike) {
      B.bike.visible = true; BM.normal(m.pos.x, m.pos.z, a); a.lerp(UP, r.ground ? 0.25 : 1).normalize(); qn.setFromUnitVectors(UP, a).multiply(qe.setFromEuler(eu.set(-spd * 0.0016, m.face, 0))); B.bike.position.copy(m.pos).y += 0.2 + Math.sin(t * 5) * 0.04; B.bike.quaternion.copy(qn); A.upper(null); A.play('driving'); A.pitch = 0; A.root.quaternion.copy(qn); A.root.position.copy(B.bike.position).add(a.set(0, 0.36, -0.36).applyQuaternion(qn)); A.update(dt); A.root.updateMatrixWorld(true);
      if (FX.dist(m.pos.x, m.pos.y, m.pos.z) < 220) [-0.4, 0.4].forEach(function (x) { a.set(x, 0.55, -1.75).applyQuaternion(qn).add(B.bike.position); FX.jet(a.x, a.y, a.z, m.vel.x * 0.5, 0, m.vel.z * 0.5, 0.3 + spd * 0.012, true); });
    } else {
      B.bike.visible = false;
      if (r.alive && m.roll <= 0 && m.swing <= 0) {
        var fwd = spd > 0.3 ? (m.vel.x * fx + m.vel.z * fz) / spd : 1, sd = spd > 0.3 ? (-m.vel.x * fz + m.vel.z * fx) / spd : 0, blade = r.wep === 2, raise = (r.raise || r.fire) && !blade && !r.rel;
        if (!r.ground) A.play('jump-air', { fade: 0.16 }); else if (spd < 0.6) A.play(blade ? 'idle-sword' : 'rifle-idle', { fade: 0.2 }); else if (r.sprint || spd > 6.6) A.play('sprint', { speed: spd / 6.4, fade: 0.18 }); else if (fwd > 0.5) A.play(blade || raise ? 'jog' : 'rifle-run', { speed: blade || raise ? spd / 4.6 : spd / 2.92 * 0.72, fade: 0.18 }); else if (fwd < -0.5) A.play('walk-backwards', { speed: spd / 1.9, fade: 0.18 }); else A.play(sd > 0 ? 'strafe-right' : 'strafe-left', { speed: spd / 3.4, fade: 0.18 });
        if (raise) A.upper('rifle-fire', { speed: r.fire && r.wep === 0 ? 2.2 : 0.02, fade: 0.09 }); else if (r.rel && !m.rl) A.upper('rifle-reload', { once: true, speed: 1.8, fade: 0.12 }); else if (!r.rel && m.thr <= 0) A.upper(null, { fade: 0.2 }); m.rl = r.rel; A.pitch = K.damp(A.pitch, raise ? r.pitch * 0.95 : r.pitch * 0.25, 14, dt);
        if (!r.ground && m.vel.y > 1 && R() < dt * 40) { A.bonePos('spine_03', a); FX.jet(a.x - fx * 0.26, a.y - 0.2, a.z - fz * 0.26, 0, -9, 0, 0.32, true); }
      } else A.pitch = K.damp(A.pitch, 0, 10, dt);
      A.root.position.copy(m.pos); A.root.rotation.set(0, m.face, 0); A.update(dt); A.root.updateMatrixWorld(true);
      if (m.cut != null && m.swing <= m.cut && r.alive) { m.cut = null; WAR.men.forEach(function (q) { if (q.team === m.team || q.st === 'dead' || q.st === 'gone') return; var dx = q.x - m.pos.x, dz = q.z - m.pos.z, d = Math.hypot(dx, dz) || 1; if (d < 3.6 && (dx * fx + dz * fz) / d > 0 && Math.abs(q.y - m.pos.y) < 2.6) { FX.hit(q.x, q.y + 1.2, q.z, m.team, 10); WAR.hurtMan(q, 130, '^' + m.id, dx / d, dz / d, 5); } }); }
    }
    // rifle and bike guns: real shots against soldiers, machines and the Kiln. Hits on you are the shooter's call and arrive on their own
    m.cd -= dt; if (r.fire && r.alive && !quiet && (r.bike || r.wep === 0) && m.cd <= 0 && m.swing <= 0) { m.cd = 0.092; if (r.bike) a.set(R() < 0.5 ? 0.24 : -0.24, 0.55, 2).applyQuaternion(B.bike.quaternion).add(B.bike.position); else muzzle(m, a); if (a.distanceTo(m.pos) > 5) a.copy(m.pos).setY(m.pos.y + 1.4); b.copy(m.aim).sub(a).normalize(); var d = { x: b.x + (R() - 0.5) * 0.014, y: b.y + (R() - 0.5) * 0.014, z: b.z + (R() - 0.5) * 0.014 }, h = WAR.rayHit(a, d, 260, m.team, 0.08), W = BM.ray(a, d, 260), L = h && h.d < W ? h.d : W; FX.tracer(a.x, a.y, a.z, a.x + d.x * L, a.y + d.y * L, a.z + d.z * L, m.team, 420, 1.3); FX.muzzle(a.x, a.y, a.z, m.team, 0.55); FX.gun(a.x, a.y, a.z, m.team); if (h && h.d < W) { if (h.kind !== 'player' && h.kind !== 'person') WAR.hurt(h, 24 * m.might, '^' + m.id, d); FX.hit(a.x + d.x * L, a.y + d.y * L, a.z + d.z * L, m.team, 4); } else if (W < 259) FX.earth(a.x + d.x * L, a.y + d.y * L, a.z + d.z * L); }
  }
  function ride(m, dt) {                                  // in the saddle of a machine that has one
    var g = null; var bd = 45; for (var k in m.mechs) { var q = m.mechs[k], e = Math.hypot(q.pos.x - m.r.pos.x, q.pos.z - m.r.pos.z); if (N.mode === 'campaign') q.who = ''; if (q.alive && q.net && q.team === m.team && !q.bot && e < bd) { bd = e; g = q; } } if (g) g.who = m.name; m.riding = g; var F = g && g.F, A = m.body.A; if (!F || !F.saddle || g.drop) { A.root.visible = false; m.ride = !!(F && F.saddle); return; } m.ride = true; g.actor.at(F.saddle[0], F.saddle[1], F.saddle[2], F.saddle[3], a); A.upper(null); A.play('driving'); A.pitch = 0; A.root.quaternion.copy(g.actor.root.quaternion); A.root.position.copy(a).add(b.set(0, -0.15, -0.2).applyQuaternion(A.root.quaternion)); A.update(dt); A.root.updateMatrixWorld(true); A.root.visible = !(g.dive > 0);
  }

  /* ---------------------------------------------------------------- who is where. Everyone in Battle World shares one meeting place; a battle is known by its host */
  N.state = { b: '', s: 0, f: 0, r: 's', e: [] }; var evN = 0;
  N.list = function () { return Object.keys(N.team).map(function (k) { return N.team[k]; }); };
  N.slot = function (id) { var w = N.who || []; var i = w.indexOf(id); return i < 0 ? 63 : i; };
  N.push = function () { if (N.room) try { N.room.state(N.state); } catch (e) { console.warn(e); } };
  N.event = function (k, x, z, y, s) { if (!N.on || !N.room) return; evN = evN % 9999 + 1; N.state.e = N.state.e.concat([[evN, k, Math.round(x * 10) / 10 || 0, Math.round(z * 10) / 10 || 0, Math.round((y || 0) * 10) / 10, s || '', '']]).slice(-10); N.push(); };
  N.connect = function () {
    if (N.room) return Promise.resolve(N.room); if (!OASIS.rooms) return Promise.reject({ code: 'server', message: 'The online part of OASIS did not load. Check that os/js/world-rooms.js is next to this copy.' });
    return OASIS.rooms.join('balemarch', 'muster').then(function (r) {
      N.room = r; N.me = r.me.id; N.push(); function ui() { if (N.onRoster) N.onRoster(); }
      r.on('join', ui); r.on('leave', function (p) { var m = N.team[p.id]; if (m) drop(m, 'left'); ui(); });
      r.on('state', function (p, s) { heard(p, s); ui(); }); r.on('move', moved);
      r.on('say', function (p, x) { if (N.onSay) N.onSay(p, x); });
      r.on('status', function (s) { if (s === 'off' || s === 'kicked' || s === 'elsewhere') { N.room = null; if (N.onLost) N.onLost(s === 'kicked' ? 'The game master has asked you to leave for a while.' : s === 'elsewhere' ? 'You opened Battle World in another window, so this one left the battle.' : ''); } ui(); }); return r;
    });
  };
  N.disconnect = function () { var r = N.room; N.room = null; if (r) r.leave(); };
  N.people = function () { return N.room ? N.room.people() : []; };
  function valid(s) { return s && typeof s === 'object' && !Array.isArray(s); }
  function drop(m, why) { m.remove(); delete N.team[m.id]; var i = WAR.others.indexOf(m); if (i >= 0) WAR.others.splice(i, 1); if (N.onMate) N.onMate(m, why || 'left'); if (m.id === N.bid && N.guest && N.onLost) N.onLost(m.name + ' was hosting and has left, so this battle is over.'); }
  /* the slow, reliable things: which battle, which side, called strikes, orders, and what the host decides */
  function heard(p, s) {
    if (!valid(s)) return; var m = N.team[p.id], here = N.on && s.b === N.bid; if (!here) { if (m) drop(m, 'left'); return; }
    if (!m) { m = N.team[p.id] = Mate(p); m.host = p.id === N.bid; WAR.others.push(m); if (N.onMate) N.onMate(m, 'join'); }
    m.role = s.r === 'c' ? 'c' : 's'; m.setSide(s.s === 1 && N.mode !== 'campaign' ? 1 : 0); m.might = K.clamp(+s.g || 1, 1, 2.6);
    if (m.host && N.onHost) N.onHost(s.d, m); if (N.host && N.onGuest) N.onGuest(m, s);
    if (m.role === 'c' && Array.isArray(s.o)) N.orders = { by: m, o: s.o }; else if (N.orders && N.orders.by === m) N.orders = null;
    var top = m.evN; (Array.isArray(s.e) ? s.e : []).forEach(function (e) { if (!Array.isArray(e) || typeof e[0] !== 'number') return; if (m.evN != null && (e[0] - m.evN + 9999) % 9999 < 5000 && e[0] !== m.evN) act(m, e); top = e[0]; }); m.evN = top == null ? 0 : top;
  }
  function act(m, e) { var x = K.clamp(+e[2] || 0, -500, 500), z = K.clamp(+e[3] || 0, -1000, 950); if (e[1] === 'sky') BM.skyfall(x, z, m.team, '^' + m.id); else if (e[1] === 'bar' && N.mode === 'campaign') BM.barrage(x, z, '^' + m.id); else if (e[1] === 'men' && N.mode === 'campaign') BM.reinforce(x, z, '^' + m.id); else if (N.onEvent) N.onEvent(m, String(e[1]), x, z, +e[4] || 0, String(e[5] || '')); }
  /* the fast things: ten times a second */
  function moved(p, d) {
    var m = N.team[p.id]; if (!m || !N.on || d.b !== N.bid.slice(0, 8)) return;
    try {
      if (m.host && typeof d.h === 'string') { N.h = d.h; N.hAt = N.clk; if (N.onClock) N.onClock(In(d.h.slice(1)), d.h[0]); }
      if (typeof d.p === 'string') m.take(readBody(d.p)); else m.at = N.clk;
      if (Array.isArray(d.m)) d.m.slice(0, 10).forEach(function (s) { if (typeof s !== 'string') return; var r = readMachine(s); if ((r.kind === 'warden' || r.kind === 'forgetitan') && !m.host) return; var g = machineFor(m, r); if (g && g.net) g.net.take(r); });
    } catch (e) { if (e !== 0) console.warn('[battle net]', e); }
    Object.keys(m.mechs).forEach(function (k) { var g = m.mechs[k]; if (g.alive && !g.boss && g.net && N.clk - g.net.at > 1.6) { g.remove(); delete m.mechs[k]; } else if (WAR.giants.indexOf(g) < 0) delete m.mechs[k]; });
  }
  var sendT = 0;
  function send() {
    if (!N.room) return; if (P.alive && !P.mech && !P.away && !BM.G.cine) P.aimed = P.aimPoint(260); var o = { b: N.bid.slice(0, 8), p: packBody(), m: [] }; if (N.host && N.header) o.h = N.header(); var L = mine(); if (N.guest) L = L.filter(function (g) { return !g.boss; }); L.forEach(function (g) { if (g.sn == null) g.sn = serial++ % 64; }); L.sort(function (x, y) { return (y === P.mech) - (x === P.mech) || !!y.boss - !!x.boss || y.alive - x.alive; }); for (var i = 0; i < L.length && i < 10; i++) { o.m.push(packMachine(L[i])); if (JSON.stringify(o).length > 590) { o.m.pop(); break; } } try { N.room.move(o); N.sent = (N.sent || 0) + 1; N.size = JSON.stringify(o).length; } catch (e) { console.warn('[battle net]', e.message); }
  }

  /* ---------------------------------------------------------------- joining and leaving a battle */
  N.enter = function (mode, id, host) { N.mode = mode; N.bid = id; N.on = true; N.host = host; N.guest = !host; N.team = {}; WAR.others.length = 0; P.tag = '~' + N.me; P.hits = {}; P.hitWho = ''; N.orders = null; N.h = null; N.state.b = id; N.state.e = []; evN = 0; P.onCall = function (k, x, z, y) { N.event(k, x, z, y); }; N.push(); N.people().forEach(function (p) { if (p.state) heard(p, p.state); }); };
  N.exit = function () { N.list().forEach(function (m) { m.remove(); }); N.team = {}; WAR.others.length = 0; N.on = N.host = N.guest = false; N.mode = null; N.bid = ''; N.orders = null; N.who = null; N.state.b = ''; N.state.e = []; N.state.d = undefined; N.state.o = undefined; N.state.r = 's'; P.tag = null; P.onCall = null; N.push(); };
  N.forget = function () { N.list().forEach(function (m) { m.mechs = {}; }); };      // the world was cleared: copies are made again from the next message
  N.update = function (dt, t) {
    N.clk += dt; if (!N.on) return; N.list().forEach(function (m) { m.update(dt, t); }); sendT -= dt; if (sendT <= 0) { sendT = 0.1; if (N.live !== false) send(); }
    if (N.orders && !WAR.command) { var o = N.orders.o, k = function (q) { return Array.isArray(q) ? { x: K.clamp(+q[0] || 0, -300, 300), z: K.clamp(+q[1] || 0, -940, 900), r: 20 } : null; }, l = [0, 1, 2, 3].map(function (i) { return k(o[i]); }); if (l.every(Boolean)) WAR.orders = l; WAR.tankOrder = k(o[4]); WAR.shipOrder = k(o[5]); } else if (!WAR.command && WAR.orders) WAR.orders = WAR.tankOrder = WAR.shipOrder = null;
    if (WAR.command) { var q = WAR.orders.concat([WAR.tankOrder, WAR.shipOrder]).map(function (e) { return [Math.round(e.x), Math.round(e.z)]; }), s = JSON.stringify(q); N.ordT = (N.ordT || 0) - dt; if (N.ordT <= 0 && N._ord !== s) { N.ordT = 0.4; N._ord = s; N.state.o = q; N.push(); } }
  };

  /* ---------------------------------------------------------------- names over heads */
  var tagBox = null, pool = [], v = new V3();
  N.tags = function (cam, hide) {
    if (!tagBox) { tagBox = doc.createElement('div'); tagBox.className = 'bm-names'; doc.getElementById('bm').appendChild(tagBox); } var L = [];
    if (!hide) { N.list().forEach(function (m) { if (!m.r || m.away || !m.alive || m.mech) return; L.push({ x: m.pos.x, y: m.pos.y + 2.25, z: m.pos.z, t: m.name, foe: m.team !== P.team, hp: m.hp, far: m.team !== P.team ? 90 : 900 }); }); WAR.giants.forEach(function (g) { if (!g.who || !g.alive || g.drop || g === P.mech) return; L.push({ x: g.pos.x, y: g.pos.y + (g.beast ? g.F.tall + 3 : g.scale * 2.05), z: g.pos.z, t: g.who, foe: g.team !== P.team, hp: g.hp / g.max, far: 900 }); }); }
    while (pool.length < L.length) { var d = doc.createElement('div'); d.innerHTML = '<b></b><i><u></u></i>'; tagBox.appendChild(d); pool.push(d); }
    pool.forEach(function (d, i) { var q = L[i], vis = false; if (q) { v.set(q.x, q.y, q.z); var D = v.distanceTo(cam.position); v.project(cam); vis = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && D < q.far; } if (d._v !== vis) { d._v = vis; d.style.display = vis ? '' : 'none'; } if (!vis) return; d.style.transform = 'translate(' + ((v.x + 1) / 2 * innerWidth).toFixed(1) + 'px,' + ((1 - v.y) / 2 * innerHeight).toFixed(1) + 'px) translate(-50%,-100%)'; if (d._t !== q.t) { d._t = q.t; d.firstChild.textContent = q.t; } if (d._f !== q.foe) { d._f = q.foe; d.className = q.foe ? 'foe' : ''; } var h = Math.max(0, Math.min(1, q.hp)).toFixed(2); if (d._h !== h) { d._h = h; d.lastChild.firstChild.style.transform = 'scaleX(' + h + ')'; } });
  };
  N.dev = { packBody: packBody, readBody: readBody, packMachine: packMachine, readMachine: readMachine, Mate: Mate, send: send, moved: moved, heard: heard };
})();
