/* =====================================================================================
   BALEMARCH · war: the two armies. Everyone here is computer-controlled.

   WAR.front is the contested line (a z value). Soldiers of both sides keep a place on it, pick targets,
   shoot, charge, die and are replaced from the rear. Tanks and gunships fight over the same line.
   Teams: 0 = Free Companies, 1 = Forgeborn.
     WAR.blast(x, y, z, r, dmg, team, by)   damage to everything hostile to `team` in a radius
     WAR.shell({...})                       a flying shell that ends in a blast
     WAR.rayHit(o, d, max, team)            nearest hostile thing on a line {s, d, kind, weak}
     WAR.hurt(hit, dmg, by, dir)            damage what rayHit returned
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, BM = window.BM, T = THREE, V3 = T.Vector3, FX = BM.FX, PI = Math.PI;
  var WAR = BM.WAR = { front: 560, men: [], extras: [], tanks: [], ships: [], shells: [], giants: [], push: 0, kills: 0, playerKills: 0, foeScale: 1, foeHp: 1, foeDmg: 1, on: {}, hot: true, max: [0, 0], paused: false };
  var RIFLE = 1, BLADE = 2;
  var TY = WAR.TYPES = {
    trooper: { team: 0, mode: RIFLE, hp: 60, dmg: 9, range: 72, speed: 3.6, run: 'run', runV: 2.92, idle: 'idle', atk: ['fire'], cd: [0.7, 1.9], burst: 3, share: 0.6 },
    blade: { team: 0, mode: BLADE, hp: 95, dmg: 34, range: 2.1, speed: 4.9, run: 'jog', runV: 4.6, idle: 'sidle', atk: ['sword', 'swordb'], cd: [0.9, 1.6], share: 0.27 },
    heavy: { team: 0, mode: RIFLE, hp: 190, dmg: 8, range: 80, speed: 1.9, run: 'walk', runV: 1.08, idle: 'idle', atk: ['fire'], cd: [0.3, 0.8], burst: 6, share: 0.13, s: 1.08 },
    husk: { team: 1, mode: RIFLE, hp: 48, dmg: 8, range: 68, speed: 3.2, run: 'run', runV: 2.92, idle: 'idle', atk: ['fire'], cd: [0.8, 2.2], burst: 3, share: 0.6 },
    reaver: { team: 1, mode: BLADE, hp: 42, dmg: 22, range: 2.0, speed: 6.4, run: 'sprint', runV: 6.4, idle: 'sidle', atk: ['dual', 'cross'], cd: [0.7, 1.3], share: 0.3 },
    brute: { team: 1, mode: BLADE, hp: 340, dmg: 70, range: 4.2, speed: 2.4, run: 'walkl', runV: 0.68 * 1.55 * 1.6, idle: 'sidle', atk: ['slam', 'swing'], cd: [1.6, 2.6], share: 0.1, s: 1.55, area: 3.6 }
  };
  WAR.CLIPS = { run: ['rifle-run'], idle: ['rifle-idle'], fire: ['rifle-fire', 0, 0.6], walk: ['rifle-walk'], jog: ['jog'], sprint: ['sprint'], walkl: ['walk-large'], sidle: ['idle-sword'], sword: ['sword-attack'], swordb: ['one-hand-slash-combo'], dual: ['dual-wield-combo'], cross: ['dual-wield-cross-slash'], slam: ['two-handed-overhead-slam'], swing: ['two-handed-horizontal-swing'], d0: ['death-a', 0, 3], d1: ['death-b'], d2: ['death-c'], d3: ['death-d'], hit: ['hit-knockback'], aim: ['pistol-aim-up'] };
  var COMPANY = ['#2f8f8a', '#2f8f8a', '#2b5c9e', '#b8862e', '#5f7d35'].map(function (c) { return new T.Color(c); }), FOE = new T.Color('#6a2a18');
  var crowds = {}, scene, R = Math.random, P = null;    // P: the player (set by hero.js) {pos, alive, body, hurt()}
  WAR.setPlayer = function (p) { P = p; };

  function rnd(a, b) { return a + R() * (b - a); }
  function pick(team) { var r = R(), k; for (k in TY) if (TY[k].team === team) { r -= TY[k].share; if (r <= 0) return k; } return team ? 'husk' : 'trooper'; }

  /* ---------------------------------------------------------------- barriers: the river and the Wall have only a few ways through */
  var BARS = [{ z: function (x) { return BM.riverZ(x); }, m: 30, ways: BM.CROSSINGS }, { z: function () { return -680; }, m: 20, ways: [{ x: 0, hw: 10 }] }];
  function route(x, z, gx, gz, o) {
    for (var i = 0; i < 2; i++) {
      var b = BARS[i], bz = b.z(x), side = z > bz ? 1 : -1, gs = gz > b.z(gx) ? 1 : -1, inside = Math.abs(z - bz) < b.m; if (side === gs && !inside) continue; if (side === gs && Math.abs(gz - z) < 4) continue;
      var w = b.ways[0], bd = 1e9; for (var j = 0; j < b.ways.length; j++) { var d = Math.abs(b.ways[j].x - x); if (d < bd) { bd = d; w = b.ways[j]; } }
      if (bd > w.hw - 2.6) { if (inside || Math.abs(z - bz) < b.m + 40) { o.x = w.x + (x > w.x ? 1 : -1) * (w.hw - 4); o.z = b.z(w.x) + side * (b.m + 6); } else { o.x = w.x; o.z = b.z(w.x) + side * (b.m + 8); } } else { o.x = Math.max(w.x - w.hw + 3, Math.min(w.x + w.hw - 3, x)); o.z = z + gs * 14; } return o;
    } o.x = gx; o.z = gz; return o;
  }
  BM.route = route;
  function ground(x, z) { return Math.abs(x) < 11.4 && Math.abs(z + 250) < 32 ? 3.2 : BM.height(x, z); }
  BM.ground = ground;

  /* ---------------------------------------------------------------- soldiers */
  function man(team, extra) { return { team: team, k: 'husk', x: 0, y: -99, z: 0, yaw: team ? 0 : PI, hp: 0, st: 'gone', t: R() * 6, lane: 0, off: 0, a: 'idle', at: R() * 3, pa: 0, pb: 0, tg: null, cd: 0, think: R(), burst: 0, bt: 0, hit: 0, tint: FOE, extra: !!extra, vx: 0, vz: 0, seed: R(), s: 1 }; }
  function tintOf(m) { return m.team ? FOE : WAR.command ? BM.Command.tint(m) : COMPANY[Math.floor(m.seed * COMPANY.length)]; }
  function place(m, first) {
    var T0 = TY[m.k = pick(m.team)], dir = m.team ? -1 : 1, x, z, tries = 0;
    if (m.extra) { m.lane = (m.seed < 0.5 ? -1 : 1) * rnd(170, 350); m.off = rnd(6, 34); } else { m.lane = (R() + R() - 1) * 125; m.off = T0.mode === RIFLE ? rnd(14, 44) : rnd(5, 18); }
    do {
      x = m.lane + rnd(-20, 20); z = WAR.front + dir * (first ? m.off + rnd(0, 70) : m.team ? rnd(72, 130) + (WAR.command ? 55 : 0) : rnd(95, 170));
      if (!m.extra && WAR.spawnFoe && m.team && !first) { x = WAR.spawnFoe.x + rnd(-WAR.spawnFoe.w, WAR.spawnFoe.w); z = WAR.spawnFoe.z + rnd(-10, 10); }
      if (!m.extra && WAR.arena) { x = rnd(-60, 60); z = WAR.arena.z + dir * rnd(50, 90); }
      var hw = BM.halfWidth(z) - 14; x = Math.max(-hw, Math.min(hw, x)); tries++;
    } while (tries < 8 && (BM.height(x, z) < -4 || (P && !first && Math.hypot(x - P.pos.x, z - P.pos.z) < 60) || Math.abs(z + 680) < 24 || (Math.abs(z - BM.riverZ(x)) < 26 && Math.abs(x) > 9)));
    m.x = x; m.z = z; m.y = ground(x, z); m.hp = T0.hp * (m.team ? WAR.foeHp : 1); m.st = 'go'; m.tg = null; m.s = (T0.s || 1) * (0.96 + m.seed * 0.08); m.tint = tintOf(m); m.sink = 0; m.iced = 0; m.hit = 0; m.burst = 0; anim(m, T0.run); m.at = R() * 2;
  }
  function anim(m, a, once) { if (m.a === a && !once) return; m.pa = BM.frame(m.a, m.at, m.once ? false : true); m.pb = 1; m.a = a; m.at = 0; m.once = !!once; }
  WAR.anim = anim; WAR.place = place;

  WAR.init = function (sc) {
    scene = WAR.scene = sc; var U = BM.Units, q = K.quality ? K.quality.detail : 1, mats = { f: BM.material({ mode: 'crowd', scale: 2.2, detail: 'paint', dust: 0.3 }), e: BM.material({ mode: 'crowd', scale: 2.2, detail: 'metal', dust: 0.2, glow: 6 }) };
    Object.keys(TY).forEach(function (k) { crowds[k] = BM.Crowd(sc, [0, 1, 2].map(function (l) { return U[k](l); }), TY[k].team ? mats.e : mats.f, k === 'trooper' || k === 'husk' ? 360 : 200, [34 * q, 110 * q]); });
    var n = Math.round(185 * Math.min(1.25, 0.45 + 0.55 * q)); WAR.max = [n, Math.round(n * 1.12)];
    for (var i = 0; i < WAR.max[0]; i++) WAR.men.push(man(0)); for (i = 0; i < WAR.max[1]; i++) WAR.men.push(man(1));
    var e = Math.round(150 * Math.min(1.3, 0.3 + 0.7 * q)); for (i = 0; i < e * 2; i++) WAR.extras.push(man(i % 2, true));
    initVehicles(U);
  };
  WAR.deploy = function (front, first) { WAR.front = front; if (first) { WAR.men.forEach(function (m) { place(m, true); }); WAR.extras.forEach(function (m) { place(m, true); }); WAR.tanks.forEach(placeTank); } };

  // a coarse grid of who stands where, rebuilt four times a second
  var GC = 16, cells = [new Map(), new Map()], cellT = 0;
  function key(x, z) { return (Math.floor(x / GC) + 100) * 1000 + Math.floor(z / GC) + 200; }
  function regrid() { cells[0].clear(); cells[1].clear(); for (var i = 0; i < WAR.men.length; i++) { var m = WAR.men[i]; if (m.st === 'dead' || m.st === 'gone') continue; var c = cells[m.team], k = key(m.x, m.z), l = c.get(k); if (l) l.push(m); else c.set(k, [m]); } }
  function nearest(x, z, team, range) {
    var c = cells[team], r = Math.ceil(range / GC), best = null, bd = range * range; if (r > 5) r = 5;
    for (var ring = 0; ring <= r; ring++) { if (best && (ring - 1) * GC * (ring - 1) * GC > bd) break; for (var a = -ring; a <= ring; a++) for (var b = -ring; b <= ring; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== ring) continue; var l = c.get(key(x + a * GC, z + b * GC)); if (l) for (var i = 0; i < l.length; i++) { var m = l[i]; if (m.st === 'dead' || m.st === 'gone') continue; var d = (m.x - x) * (m.x - x) + (m.z - z) * (m.z - z); if (d < bd) { bd = d; best = m; } } } }
    return best;
  }
  WAR.nearest = nearest;
  WAR.count = function (x, z, r, team) { var n = 0; WAR.men.forEach(function (m) { if (m.team === team && m.st !== 'dead' && m.st !== 'gone' && Math.hypot(m.x - x, m.z - z) < r) n++; }); return n; };

  function kill(m, by, dx, dz, hard) {
    if (m.st === 'dead' || m.st === 'gone') return; m.st = 'dead'; m.dt = 0; m.tg = null; anim(m, ['d0', 'd1', 'd2', 'd3'][Math.floor(R() * 4)], true); m.kx = (dx || 0) * (hard || 0); m.kz = (dz || 0) * (hard || 0); m.ky = hard ? 3 + hard * 0.35 : 0; m.air = hard ? 0.01 : 0;
    if (m.team) { WAR.kills++; if (!m.extra && FX.dist(m.x, m.y, m.z) < 90) { for (var i = 0; i < 5; i++) FX.spawn('spark', m.x, m.y + 1.2, m.z, rnd(-4, 4), rnd(1, 5), rnd(-4, 4), 0.5, 0.05, 0.02, 1.8, 0.7, 0.2, -12); FX.puff(m.x, m.y + 1.1, m.z, 0.7, 0.07, 1.2); } }
    if (by && WAR.on.kill) WAR.on.kill(m, by);
  }
  function hurtMan(m, d, by, dx, dz, hard) { if (m.st === 'dead' || m.st === 'gone') return false; m.hp -= d; m.hit = 1; if (m.hp <= 0) { kill(m, by, dx, dz, hard); return true; } if (hard && m.k !== 'brute' && m.st !== 'stun') { m.st = 'stun'; m.stT = 0.7; anim(m, 'hit', true); } return false; }
  WAR.hurtMan = hurtMan;
  /* cold: everyone hostile to `team` in the circle stops where they stand; titans slow to a crawl */
  var ICE = new T.Color('#bfe9ff'); function thaw(m) { m.iced = 0; m.tint = tintOf(m); }
  WAR.chill = function (x, z, r, sec, team, web) { WAR.men.forEach(function (m) { if (m.team === team || m.st === 'dead' || m.st === 'gone') return; var dx = m.x - x, dz = m.z - z; if (dx * dx + dz * dz > r * r) return; if (m.st !== 'stun') anim(m, web ? 'hit' : TY[m.k].idle, true); m.st = 'stun'; m.stT = Math.max(m.stT || 0, sec * (0.8 + R() * 0.4)); if (!web) { m.iced = 1; m.tint = ICE; } }); WAR.giants.forEach(function (g) { if (g.team !== team && g.alive && Math.hypot(g.pos.x - x, g.pos.z - z) < r + g.scale * 0.4) g.ice = Math.max(g.ice || 0, sec * (g.boss ? 0.5 : 0.8)); }); };

  function shoot(m, tx, ty, tz, big) {
    var s = Math.sin(m.yaw), c = Math.cos(m.yaw), x = m.x + s * 0.75 - c * 0.12, y = m.y + 1.36 * m.s, z = m.z + c * 0.75 + s * 0.12, d = FX.dist(x, y, z);
    FX.tracer(x, y, z, tx, ty, tz, m.team, 210); if (d < 130) { FX.muzzle(x, y, z, m.team, 0.55); FX.gun(x, y, z, m.team, big); }
  }
  var way = { x: 0, z: 0 };
  function updateMan(m, dt, near) {
    var Y = TY[m.k], i;
    if (m.pb > 0) m.pb = Math.max(0, m.pb - dt * 6.5); if (m.hit > 0) m.hit = Math.max(0, m.hit - dt * 5);
    if (m.st === 'dead') {
      m.dt += dt; m.at += dt * 1.25; if (m.air) { m.x += m.kx * dt; m.z += m.kz * dt; m.y += m.ky * dt; m.ky -= 16 * dt; var g = ground(m.x, m.z); if (m.y <= g) { m.y = g; m.air = 0; } }
      if (m.dt > 7) m.sink += dt * 0.35; if (m.dt > 9.5) { m.st = 'gone'; m.t = m.extra ? rnd(0, 2) : (m.team ? rnd(0.3, 2.5) / WAR.foeScale * (WAR.command ? 2.2 : 1) : WAR.command ? rnd(9, 22) : rnd(2, 6)); m.y = -99; } return;
    }
    if (m.st === 'gone') { m.t -= dt; if (m.t <= 0 && !WAR.hold) place(m); return; }
    if (m.st === 'stun') { m.stT -= dt; m.at += m.iced ? dt * 0.03 : dt; if (m.stT <= 0) { m.st = 'go'; if (m.iced) thaw(m); } return; }
    m.think -= dt; m.cd -= dt;
    var tg = m.tg, isP = tg === 'player'; if (isP && !(P && P.alive)) { tg = m.tg = null; isP = false; } if (tg && !isP && (tg.st === 'dead' || tg.st === 'gone')) tg = m.tg = null;
    if (m.think <= 0) {
      m.think = 0.35 + R() * 0.45;
      var rng = Y.mode === RIFLE ? Y.range : 34; tg = nearest(m.x, m.z, 1 - m.team, rng); isP = false;
      if (P && m.team !== P.team && P.alive && !P.away && !P.ghost) { var pd = Math.hypot(P.pos.x - m.x, P.pos.z - m.z), td = tg ? Math.hypot(tg.x - m.x, tg.z - m.z) : 1e9; if (pd < rng * 0.8 && Math.abs(P.pos.y - m.y) < 25 && (pd < td * 0.8 || R() < 0.16) && P.attackers < 9) { tg = 'player'; isP = true; } }
      m.tg = tg; if (isP) P.attackers++;
      // stay clear of friends
      m.sx = m.sz = 0; var l = cells[m.team].get(key(m.x, m.z)); if (l) for (i = 0; i < l.length && i < 14; i++) { var o = l[i]; if (o === m) continue; var ex = m.x - o.x, ez = m.z - o.z, e2 = ex * ex + ez * ez; if (e2 < 5 && e2 > 1e-4) { m.sx += ex / e2; m.sz += ez / e2; } }
    }
    var gx, gz, tx, tz, ty, d = 1e9, stop = false, od = !m.team && !m.extra && WAR.orders ? WAR.orders[Math.floor(m.seed * 4)] : null, ox0 = 0, oz0 = 0, gd = 0;
    if (od) { var oa = m.seed * 97.3, or = Math.sqrt(m.seed * 4 % 1) * (od.r || 20); ox0 = od.x + Math.cos(oa) * or; oz0 = od.z + Math.sin(oa) * or * 0.7; gd = Math.hypot(ox0 - m.x, oz0 - m.z); }
    if (tg) { tx = isP ? P.pos.x : tg.x; tz = isP ? P.pos.z : tg.z; ty = (isP ? P.pos.y : tg.y); d = Math.hypot(tx - m.x, tz - m.z); }
    if (m.atk > 0) {                                    // committed to a swing
      m.atk -= dt; m.at += dt * (m.k === 'brute' ? 0.95 : 1.35); if (tg) m.yaw = K.dampAngle(m.yaw, Math.atan2(tx - m.x, tz - m.z), 8, dt);
      if (!m.struck && m.atk < m.atkMid) { m.struck = true;
        if (Y.area) { var fx = m.x + Math.sin(m.yaw) * 2.6, fz = m.z + Math.cos(m.yaw) * 2.6; if (near) { FX.dust(fx, m.y, fz, 2.6, 8); FX.stomp(fx, fz, 0.5); } WAR.blast(fx, m.y + 0.6, fz, Y.area, Y.dmg, 1, null, true); }
        else if (tg && d < Y.range + 1.1) { if (isP) P.hurt(Y.dmg * 0.55 * WAR.foeDmg, m.x, m.z, true); else { if (near) { FX.hit(tx, ty + 1.2, tz, m.team, 5); FX.clang(tx, ty, tz); } hurtMan(tg, Y.dmg * rnd(0.7, 1.3), null, Math.sin(m.yaw), Math.cos(m.yaw)); } } }
      if (m.atk <= 0) { m.cd = rnd(Y.cd[0], Y.cd[1]); anim(m, Y.idle); } return;
    }
    if (tg && Y.mode === BLADE && !(od && gd > 30 && d > 9)) {
      if (d < Y.range) { stop = true; if (m.cd <= 0) { var a = Y.atk[Math.floor(R() * Y.atk.length)], L = BM.clips[a].dur / (m.k === 'brute' ? 0.95 : 1.35); m.atk = L; m.atkMid = L * (m.k === 'brute' ? 0.5 : 0.6); m.struck = false; anim(m, a, true); return; } }
      gx = tx; gz = tz;
    } else if (tg && Y.mode === RIFLE && d < Y.range && (od ? gd < 20 || d < 24 : !(m.off > 0 && Math.abs(m.z - (WAR.front + (m.team ? -1 : 1) * m.off)) > 60))) {
      stop = true;
      if (m.burst > 0) { m.bt -= dt; if (m.bt <= 0) { m.burst--; m.bt = m.k === 'heavy' ? 0.075 : 0.11; m.at = 0.02;
        var dst = d, hitP = isP ? 0.30 - Math.min(0.17, dst * 0.002) - (P.speed > 5 ? 0.11 : 0) - (P.cover ? 0.1 : 0) : 0.34, hit = R() < hitP, mi = hit ? 0.25 : 1.6;
        shoot(m, tx + rnd(-mi, mi), ty + 1.15 + rnd(-mi, mi) * 0.6, tz + rnd(-mi, mi), m.k === 'heavy');
        if (hit) { if (isP) P.hurt(Y.dmg * 0.62 * WAR.foeDmg, m.x, m.z); else { if (near) FX.hit(tx, ty + 1.2, tz, m.team, 3); hurtMan(tg, Y.dmg * rnd(0.8, 1.4), null, Math.sin(m.yaw), Math.cos(m.yaw)); } } else if (near) FX.earth(tx + rnd(-2, 2), ground(tx, tz), tz + rnd(-2, 2)); if (!m.burst) m.cd = rnd(Y.cd[0], Y.cd[1]); } }
      else if (m.cd <= 0) { m.burst = Y.burst; m.bt = 0.1; anim(m, 'fire', false); }
      m.yaw = K.dampAngle(m.yaw, Math.atan2(tx - m.x, tz - m.z), 7, dt);
    } else if (od) { gx = ox0; gz = oz0; if (gd < 2.5) stop = true; } else { var fz2 = WAR.arena ? WAR.arena.z : WAR.front; gx = m.lane * (WAR.arena ? 0.4 : 1); gz = fz2 + (m.team ? -1 : 1) * (m.off - (m.team ? WAR.press || 0 : WAR.push)); if (Math.abs(gz - m.z) < 2.5 && Math.abs(gx - m.x) < 7) stop = true; }
    if (stop) { if (!m.burst) anim(m, Y.idle === 'idle' && tg ? 'fire' : Y.idle); if (m.a === 'fire') m.at = Math.min(m.at + dt, 0.45); else m.at += dt; if (m.sx || m.sz) { m.x += (m.sx || 0) * dt * 0.5; m.z += (m.sz || 0) * dt * 0.5; m.y = ground(m.x, m.z); } return; }
    route(m.x, m.z, gx, gz, way); var wx = way.x - m.x, wz = way.z - m.z, wl = Math.hypot(wx, wz) || 1, sp = Y.speed * (0.9 + m.seed * 0.2) * (od && gd > 40 ? 1.7 : 1); wx = wx / wl + (m.sx || 0) * 0.35; wz = wz / wl + (m.sz || 0) * 0.35; wl = Math.hypot(wx, wz) || 1;
    m.vx = K.damp(m.vx, wx / wl * sp, 5, dt); m.vz = K.damp(m.vz, wz / wl * sp, 5, dt); var ox = m.x, oz = m.z; m.x += m.vx * dt; m.z += m.vz * dt;
    if (BM.height(m.x, m.z) < -4.5 && ground(m.x, m.z) < -4.5) { m.x = ox; m.z = oz; m.vx *= -0.5; m.vz *= -0.5; m.lane *= 0.9; }
    if (near || m.think < 0.05) if (BM.collide(m, 0.4, 1.7)) { var side = m.seed < 0.5 ? 1 : -1; m.x += -wz / wl * side * dt * sp; m.z += wx / wl * side * dt * sp; }
    m.y += (ground(m.x, m.z) - m.y) * Math.min(1, dt * 14); anim(m, Y.run); m.at += dt * sp / (Y.runV * m.s); m.yaw = K.dampAngle(m.yaw, Math.atan2(m.vx, m.vz), 8, dt);
  }
  /* the wings of the battle: too far to fight you, so they only need to look alive */
  function updateExtra(m, dt) {
    if (m.st === 'dead' || m.st === 'gone') return updateMan(m, dt, false); var Y = TY[m.k]; if (m.pb > 0) m.pb = Math.max(0, m.pb - dt * 6);
    var gz = WAR.front + (m.team ? -1 : 1) * m.off, hw = BM.halfWidth(gz) - 8, gx = Math.max(-hw, Math.min(hw, m.lane)), dz = gz - m.z, dx = gx - m.x, d = Math.hypot(dx, dz), rz = BM.riverZ(m.x);
    if (Math.abs(gz - BM.riverZ(gx)) < 24) { gz = BM.riverZ(gx) + (m.team ? -28 : 28); dz = gz - m.z; d = Math.hypot(dx, dz); }
    if (d > 6) { if (d > 260) { m.st = 'gone'; m.t = R() * 3; m.y = -99; return; } var sp = Y.speed; m.x += dx / d * sp * dt; m.z += dz / d * sp * dt; if (Math.abs(m.z - rz) < 24 && Math.abs(Math.abs(m.x) - 165) > 11) m.y = -99; else m.y = BM.height(m.x, m.z); m.yaw = K.dampAngle(m.yaw, Math.atan2(dx, dz), 5, dt); anim(m, Y.run); m.at += dt * sp / Y.runV; return; }
    if (m.y < -50) m.y = BM.height(m.x, m.z); m.yaw = K.dampAngle(m.yaw, m.team ? 0 : PI, 3, dt); m.cd -= dt; m.at += dt;
    if (Y.mode === RIFLE) { anim(m, 'fire'); m.at = Math.min(m.at, 0.45); if (m.cd <= 0) { m.cd = m.burst > 0 ? 0.11 : rnd(0.8, 3); m.burst = m.burst > 0 ? m.burst - 1 : 3; m.at = 0.02; if (FX.dist(m.x, m.y, m.z) < 420) shoot(m, m.x + rnd(-6, 6), m.y + rnd(0, 3), m.z + (m.team ? 1 : -1) * (m.off + rnd(8, 30))); } }
    else if (m.cd <= 0) { var a = Y.atk[Math.floor(R() * Y.atk.length)]; m.cd = BM.clips[a].dur + rnd(0.2, 1); anim(m, a, true); } else if (m.at > BM.clips[m.a].dur) anim(m, Y.idle);
    if (R() < dt * 0.045) kill(m);
  }

  /* ---------------------------------------------------------------- shells and blasts */
  WAR.shell = function (o) { WAR.shells.push(Object.assign({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 9.8, r: 5, dmg: 90, team: 0, by: null, t: 0, life: 9, size: 5, trail: 0.05, tt: 0 }, o)); };
  WAR.lob = function (o, tx, ty, tz, speed) { var dx = tx - o.x, dy = ty - o.y, dz = tz - o.z, d = Math.hypot(dx, dz), t = Math.max(0.35, d / speed), g = o.g == null ? 9.8 : o.g; o.vx = dx / t; o.vz = dz / t; o.vy = dy / t + 0.5 * g * t; WAR.shell(o); return t; };
  function updateShells(dt) {
    for (var i = WAR.shells.length - 1; i >= 0; i--) {
      var s = WAR.shells[i], ox = s.x, oy = s.y, oz = s.z; s.t += dt; s.vy -= s.g * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.tt -= dt;
      if (s.tt <= 0) { s.tt = s.trail; if (s.team) { FX.flame(s.x, s.y, s.z, s.size * 0.16); } else FX.glow(s.x, s.y, s.z, s.size * 0.2, 0.7, 2.1, 1.9, 0.2); FX.puff(s.x, s.y, s.z, s.size * 0.13, 0.16, 0.9); }
      var L = Math.hypot(s.x - ox, s.y - oy, s.z - oz) || 1e-3, hit = null, dir = { x: (s.x - ox) / L, y: (s.y - oy) / L, z: (s.z - oz) / L }, w = L; if (s.t > 0.04) { hit = WAR.rayHit({ x: ox, y: oy, z: oz }, dir, L + 0.4, s.team, 0.5); w = BM.ray({ x: ox, y: oy, z: oz }, dir, L); }
      if (hit || w < L || s.y < BM.floor(s.x, s.z, s.y + 1) || s.t > s.life) { var f = hit ? hit.d : w; WAR.shells.splice(i, 1); s.x = ox + dir.x * f; s.y = oy + dir.y * f; s.z = oz + dir.z * f; FX.explode(s.x, Math.max(s.y, BM.height(s.x, s.z)), s.z, s.size, { hot: s.team }); if (hit && hit.kind !== 'man' && hit.kind !== 'person') WAR.hurt(hit, s.dmg, s.by, dir); WAR.blast(s.x, s.y, s.z, s.r, s.dmg, s.team, s.by, false, hit); if (s.end) s.end(s); }
    }
  }
  WAR.blast = function (x, y, z, r, dmg, team, by, soft, skip) {
    var n = 0; WAR.men.concat(WAR.extras).forEach(function (m) { if (m.team === team || m.st === 'dead' || m.st === 'gone') return; var dx = m.x - x, dz = m.z - z, dy = m.y + 0.9 - y, d = Math.sqrt(dx * dx + dz * dz + dy * dy); if (d > r + 0.6) return; var k = 1 - 0.6 * d / (r + 0.6), l = Math.hypot(dx, dz) || 1; if (hurtMan(m, dmg * k, by, dx / l, dz / l, soft ? 3 : 5 + r * 0.7 * k)) n++; });
    WAR.tanks.forEach(function (t) { if (t.team === team || !t.alive || (skip && skip.s === t)) return; var d = Math.hypot(t.x - x, t.z - z, t.y + 1 - y) - 2.6; if (d < r) hurtTank(t, dmg * (1 - 0.5 * Math.max(0, d) / r), by); });
    WAR.giants.forEach(function (g) { if (g.team === team || !g.alive || (skip && skip.s === g)) return; var h = Math.max(g.pos.y, Math.min(g.pos.y + g.scale * 1.7, y)), d = Math.hypot(g.pos.x - x, g.pos.z - z, h - y) - g.scale * 0.2; if (d < r) g.hurt(dmg * 0.7, by); });
    if (P && team !== P.team && P.alive) { var pd = Math.hypot(P.pos.x - x, P.pos.y + 0.9 - y, P.pos.z - z); if (pd < r + 0.5) P.hurt(dmg * 0.62 * (by && by[0] === '~' ? 0.3 : by && by[0] === '^' ? 0.6 : WAR.foeDmg) * (1 - 0.65 * pd / (r + 0.5)), x, z, true, Math.min(12, (r - pd) * 1.4), by); }
    if (team === 0 && WAR.on.blast) WAR.on.blast(x, y, z, r, dmg, by); return n;
  };

  /* ---------------------------------------------------------------- aiming */
  function sphere(o, d, x, y, z, r, max) { var ox = x - o.x, oy = y - o.y, oz = z - o.z, t = ox * d.x + oy * d.y + oz * d.z; if (t < 0 || t > max + r) return -1; var q = ox * ox + oy * oy + oz * oz - t * t; if (q > r * r) return -1; return Math.max(0, t - Math.sqrt(r * r - q)); }
  WAR.sphere = sphere;
  WAR.rayHit = function (o, d, max, team, fat) {
    var best = null, bd = max, f = fat || 0, t;
    function test(l) { for (var i = 0; i < l.length; i++) { var m = l[i]; if (m.team === team || m.st === 'dead' || m.st === 'gone') continue; var s = m.s; t = sphere(o, d, m.x, m.y + 1.62 * s, m.z, 0.17 * s + f * 0.5, bd); if (t >= 0 && t < bd) { bd = t; best = { s: m, d: t, kind: 'man', weak: true }; } t = sphere(o, d, m.x, m.y + 1.12 * s, m.z, 0.42 * s + f, bd); if (t >= 0 && t < bd) { bd = t; best = { s: m, d: t, kind: 'man' }; } t = sphere(o, d, m.x, m.y + 0.5 * s, m.z, 0.36 * s + f, bd); if (t >= 0 && t < bd) { bd = t; best = { s: m, d: t, kind: 'man' }; } } }
    test(WAR.men); if (max > 120) test(WAR.extras);
    WAR.tanks.forEach(function (k) { if (k.team === team || !k.alive) return; t = sphere(o, d, k.x, k.y + 1.3, k.z, 2.5 + f, bd); if (t >= 0 && t < bd) { bd = t; best = { s: k, d: t, kind: 'tank' }; } });
    WAR.ships.forEach(function (k) { if (k.team === team || !k.alive) return; t = sphere(o, d, k.p.x, k.p.y, k.p.z, 5 + f, bd); if (t >= 0 && t < bd) { bd = t; best = { s: k, d: t, kind: 'ship' }; } });
    WAR.giants.forEach(function (g) { if (g.team === team || !g.alive) return; var h = g.ray(o, d, bd, f); if (h && h.d < bd) { bd = h.d; best = h; } });
    if (WAR.extraTargets) WAR.extraTargets.forEach(function (e) { if (e.team === team || !e.alive) return; t = sphere(o, d, e.pos.x, e.pos.y, e.pos.z, e.r + f, bd); if (t >= 0 && t < bd) { bd = t; best = { s: e, d: t, kind: 'thing' }; } });
    WAR.others.forEach(function (q) { if (q.team === team || !q.alive || q.mech || q.away) return; t = sphere(o, d, q.pos.x, q.pos.y + 1.66, q.pos.z, 0.2 + f, bd); if (t >= 0 && t < bd) { bd = t; best = { s: q, d: t, kind: 'person', weak: true }; } t = sphere(o, d, q.pos.x, q.pos.y + 1, q.pos.z, 0.55 + f, bd); if (t >= 0 && t < bd) { bd = t; best = { s: q, d: t, kind: 'person' }; } });
    if (P && team !== P.team && P.alive && !P.mech) { t = sphere(o, d, P.pos.x, P.pos.y + 1, P.pos.z, 0.7 + f, bd); if (t >= 0 && t < bd) best = { s: P, d: t, kind: 'player' }; }
    return best;
  };
  WAR.hurt = function (h, dmg, by, dir) { var s = h.s; if (h.kind === 'man') return hurtMan(s, dmg * (h.weak ? 2.2 : 1), by, dir.x, dir.z); if (h.kind === 'tank') return hurtTank(s, dmg, by); if (h.kind === 'ship') return hurtShip(s, dmg, by); if (h.kind === 'giant') return s.hurt(dmg * (h.weak ? 2.5 : 1), by, h.weak); if (h.kind === 'thing') return s.hurt(dmg, by); if (h.kind === 'person') return s.hurt(dmg, by, h.weak); return false; };

  /* ---------------------------------------------------------------- tanks and gunships */
  var veh = {}, MM = new T.Matrix4(), M2 = new T.Matrix4(), QQ = new T.Quaternion(), Q2 = new T.Quaternion(), VV = new V3(), ONE = new V3(1, 1, 1), NN = new V3(), UPV = new V3(0, 1, 0);
  function initVehicles(U) {
    var fm = BM.material({ detail: 'hull', scale: 0.38, tint: 0x2f8f8a, dust: 0.45, glow: 4 }), em = BM.material({ detail: 'hull', scale: 0.38, dust: 0.35, glow: 6 });
    [['h0', U.hovertank(), fm], ['t0', U.tankTurret(), fm], ['h1', U.crawler(), em], ['t1', U.crawlerTurret(), em], ['g0', U.gunship(false), fm], ['g1', U.gunship(true), em]].forEach(function (a) { var m = new T.InstancedMesh(a[1], a[2], 8); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.noCull = true; m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.count = 0; scene.add(m); veh[a[0]] = m; });
    for (var i = 0; i < 8; i++) WAR.tanks.push({ team: i % 2, alive: false, x: 0, y: -99, z: 0, yaw: 0, tur: 0, hp: 0, cd: 2 + R() * 4, wait: 0, lane: (i - 3.5) * 40 + rnd(-10, 10), off: rnd(18, 42), v: 0, n: new V3(0, 1, 0) });
    for (i = 0; i < 6; i++) WAR.ships.push({ team: i % 2, alive: true, p: new V3(0, 90, 0), v: new V3(), a: R() * 6.28, r: rnd(110, 230), h: rnd(52, 95), w: (i % 2 ? -1 : 1) * rnd(0.10, 0.17), hp: 260, cd: R() * 4, wait: 0, q: new T.Quaternion(), burst: 0 });
  }
  function placeTank(t) { var x, z, n = 0; do { x = t.lane + rnd(-20, 20); z = WAR.front + (t.team ? -1 : 1) * rnd(80, 140); n++; } while (n < 10 && (BM.height(x, z) < -3 || Math.abs(z - BM.riverZ(x)) < 34 || Math.abs(z + 680) < 40)); t.x = x; t.z = z; t.y = BM.height(x, z); t.hp = t.team ? 420 * WAR.foeHp : 520; t.alive = true; t.yaw = t.team ? 0 : PI; }
  function hurtTank(t, d, by) { if (!t.alive) return false; t.hp -= d; t.hit = 1; if (t.hp > 0) return false; t.alive = false; t.wait = rnd(14, 26); FX.explode(t.x, t.y + 1, t.z, 9, { hot: true }); for (var i = 0; i < 8; i++) FX.chunk(t.x, t.y + 2, t.z, rnd(-9, 9), rnd(8, 18), rnd(-9, 9), rnd(0.3, 0.9)); WAR.blast(t.x, t.y, t.z, 6, 60, 1 - t.team, by); if (by && WAR.on.kill) WAR.on.kill({ k: 'tank', team: t.team, x: t.x, y: t.y, z: t.z }, by); return true; }
  function hurtShip(s, d, by) { if (!s.alive || s.fall) return false; s.hp -= d; if (s.hp > 0) return false; s.fall = 0.01; if (by && WAR.on.kill) WAR.on.kill({ k: 'ship', team: s.team, x: s.p.x, y: s.p.y, z: s.p.z }, by); return true; }
  /* the nearest person on foot this side would call an enemy: you, or a friend playing online */
  WAR.others = []; WAR.person = function (x, z, team) { var b = null, bd = 1e9; (P ? [P] : []).concat(WAR.others).forEach(function (q) { if (!q.alive || q.away || q.ghost || q.team === team || (q !== P && q.mech)) return; var d = Math.hypot(q.pos.x - x, q.pos.z - z); if (d < bd) { bd = d; b = q; } }); return b; };
  function foeSpot(team, x, z, range) { var W = R() < 0.22 && WAR.person(x, z, team); if (W && Math.hypot(W.pos.x - x, W.pos.z - z) < range) return { x: W.pos.x + rnd(-5, 5), y: W.pos.y, z: W.pos.z + rnd(-5, 5) }; for (var i = 0; i < 24; i++) { var m = WAR.men[Math.floor(R() * WAR.men.length)]; if (m.team !== team && m.st !== 'dead' && m.st !== 'gone' && Math.hypot(m.x - x, m.z - z) < range) return m; } return null; }
  WAR.foeSpot = foeSpot;
  function updateVehicles(dt, t) {
    var n = { h0: 0, h1: 0, g0: 0, g1: 0 };
    WAR.tanks.forEach(function (k, i) {
      if (!k.alive) { k.wait -= dt; if (k.wait <= 0 && !WAR.hold && !WAR.arena) placeTank(k); return; } if (WAR.arena) { k.alive = false; k.wait = 5; return; }
      var gz = WAR.front + (k.team ? -1 : 1) * k.off, gx = k.lane; if (!k.team && WAR.tankOrder) { gx = WAR.tankOrder.x + (i - 3) * 9; gz = WAR.tankOrder.z + (i % 4) * 5; } route(k.x, k.z, gx, gz, way); var dx = way.x - k.x, dz = way.z - k.z, d = Math.hypot(dx, dz), want = d > 7 ? (k.team ? 4 : 5.5) : 0;
      k.v = K.damp(k.v, want, 1.4, dt); if (d > 4) k.yaw = K.dampAngle(k.yaw, Math.atan2(dx, dz), 0.9, dt); var nx = k.x + Math.sin(k.yaw) * k.v * dt, nz = k.z + Math.cos(k.yaw) * k.v * dt; if (ground(nx, nz) > -4) { k.x = nx; k.z = nz; } BM.collide(k, 2.6, 2);
      k.y = K.damp(k.y, ground(k.x, k.z) + (k.team ? 0.1 : 0.55 + Math.sin(t * 2 + i) * 0.08), 8, dt); BM.normal(k.x, k.z, NN); k.n.lerp(NN, Math.min(1, dt * 4)).normalize();
      k.cd -= dt; if (!k.tg || k.cd < 0.02 && k.tg.st === 'dead') k.tg = foeSpot(k.team, k.x, k.z, 150); if (k.tg) { k.tur = K.dampAngle(k.tur, Math.atan2(k.tg.x - k.x, k.tg.z - k.z), 2.4, dt); if (k.cd <= 0) { k.cd = rnd(3, 6); var s = Math.sin(k.tur), c = Math.cos(k.tur), o = { x: k.x + s * 5, y: k.y + 2.4, z: k.z + c * 5, team: k.team, r: 4.6, dmg: 75, size: 4.6, g: 9 }; WAR.lob(o, k.tg.x + rnd(-4, 4), k.tg.y + 0.4, k.tg.z + rnd(-4, 4), 85); FX.muzzle(o.x, o.y, o.z, k.team, 3.4); FX.dust(k.x, k.y, k.z, 3, 6); FX.gun(k.x, k.y, k.z, k.team, true); k.kick = 1; k.tg = null; } }
      if (k.hp < 160 && R() < dt * 9) FX.puff(k.x, k.y + 2, k.z, 1.4, 0.05, 1.8); if (k.team === 0 && k.v > 1 && R() < dt * 12) FX.dust(k.x - Math.sin(k.yaw) * 2, k.y - 0.3, k.z - Math.cos(k.yaw) * 2, 1.4, 2); if (k.team && R() < dt * 6) FX.puff(k.x - Math.sin(k.yaw) * 2, k.y + 3.6, k.z - Math.cos(k.yaw) * 2, 0.7, 0.05, 1.5);
      k.kick = Math.max(0, (k.kick || 0) - dt * 3); var j = n['h' + k.team]++; QQ.setFromUnitVectors(UPV, k.n); Q2.setFromAxisAngle(UPV, k.yaw); QQ.multiply(Q2); MM.compose(VV.set(k.x, k.y, k.z), QQ, ONE); veh['h' + k.team].setMatrixAt(j, MM); Q2.setFromAxisAngle(UPV, k.tur - k.yaw); M2.compose(new V3(0, k.team ? 2.0 : 1.7, (k.team ? 0.4 : -0.2) - k.kick * 0.35), Q2, ONE); M2.premultiply(MM); veh['t' + k.team].setMatrixAt(j, M2);
    });
    WAR.ships.forEach(function (s) {
      if (!s.alive) { s.wait -= dt; if (s.wait <= 0) { s.alive = true; s.hp = 260; s.fall = 0; s.p.set((s.team ? -1 : 1) * 380, 150, WAR.front + (s.team ? -260 : 260)); } return; }
      if (s.fall) { s.fall += dt; s.v.y -= 11 * dt; s.p.addScaledVector(s.v, dt); s.q.multiply(Q2.setFromAxisAngle(NN.set(0.3, 0.2, 1).normalize(), dt * 2.4)); if (R() < dt * 40) { FX.flame(s.p.x, s.p.y, s.p.z, 2.6); FX.puff(s.p.x, s.p.y, s.p.z, 3, 0.05, 2.6); } if (s.p.y < BM.height(s.p.x, s.p.z) + 1) { s.alive = false; s.wait = rnd(18, 34); FX.explode(s.p.x, BM.height(s.p.x, s.p.z), s.p.z, 13, { hot: true }); WAR.blast(s.p.x, s.p.y, s.p.z, 9, 160, 1 - s.team, null); WAR.blast(s.p.x, s.p.y, s.p.z, 7, 60, s.team, null); } }
      else {
        s.a += s.w * dt; var so = !s.team && WAR.shipOrder, sr = so ? s.r * 0.45 : s.r, cx = (so ? so.x : 0) + Math.cos(s.a) * sr, cz = (so ? so.z : WAR.front + (s.team ? -30 : 30)) + Math.sin(s.a * 2) * sr * 0.5, cy = s.h + Math.sin(s.a * 3) * 12 + 10, ox = s.p.x, oy = s.p.y, oz = s.p.z; VV.set(cx, cy, cz).sub(s.p); var L = VV.length(); VV.multiplyScalar(Math.min(1, 42 / (L + 1e-3))); s.v.lerp(VV, Math.min(1, dt * 0.9)); s.p.addScaledVector(s.v, dt); var yw = Math.atan2(s.v.x, s.v.z), turn = K.lerpAngle(s.yaw || yw, yw, 1) - (s.yaw || yw); s.yaw = yw; s.bank = K.damp(s.bank || 0, Math.max(-0.9, Math.min(0.9, -turn / Math.max(dt, 0.004) * 0.9)), 2.5, dt); s.q.setFromEuler(new T.Euler(-Math.atan2(s.v.y, 40) + 0.08, yw, s.bank, 'YXZ'));
        s.cd -= dt; if (s.cd <= 0) { if (!s.burst) { s.tg = foeSpot(s.team, s.p.x, s.p.z, 170); s.burst = s.tg ? 14 : 0; s.cd = s.tg ? 0.07 : 1; } else { s.burst--; s.cd = s.burst ? 0.07 : rnd(2, 5); if (s.tg) { var tx = s.tg.x + rnd(-4, 4), tz = s.tg.z + rnd(-4, 4), ty = BM.height(tx, tz); FX.tracer(s.p.x, s.p.y - 1.5, s.p.z, tx, ty, tz, s.team, 300, 1.3); if (R() < 0.5) FX.earth(tx, ty, tz); if (R() < 0.3) WAR.blast(tx, ty + 0.6, tz, 1.5, 32, s.team, null, true); FX.gun(s.p.x, s.p.y, s.p.z, s.team, true); } } } if (s.hp < 110 && R() < dt * 14) FX.puff(s.p.x, s.p.y, s.p.z, 2.4, 0.06, 2); if (R() < dt * 0.006) s.hp = 0, s.fall = 0.01;
      }
      var j = n['g' + s.team]++; MM.compose(s.p, s.q, ONE); veh['g' + s.team].setMatrixAt(j, MM);
    });
    ['h0', 'h1', 'g0', 'g1'].forEach(function (k) { veh[k].count = n[k]; veh[k].instanceMatrix.needsUpdate = true; if (k[0] === 'h') { veh['t' + k[1]].count = n[k]; veh['t' + k[1]].instanceMatrix.needsUpdate = true; } });
  }

  /* ---------------------------------------------------------------- the frame */
  var boomT = 1, flashT = 4;
  WAR.update = function (dt, t, cam) {
    cellT -= dt; if (cellT <= 0) { cellT = 0.25; regrid(); if (P) P.attackers = 0; }
    var i, m, l = WAR.men, cx = cam.position.x, cz = cam.position.z; if (!WAR.paused) { for (i = 0; i < l.length; i++) { m = l[i]; updateMan(m, dt, (m.x - cx) * (m.x - cx) + (m.z - cz) * (m.z - cz) < 9000); } for (i = 0; i < WAR.extras.length; i++) updateExtra(WAR.extras[i], dt); updateVehicles(dt, t); updateShells(dt); }
    // artillery falling somewhere on the line
    boomT -= dt; if (boomT <= 0 && WAR.hot) { boomT = rnd(0.35, 1.5); var bx = (R() < 0.55 ? (R() < 0.5 ? -1 : 1) * rnd(120, 360) : rnd(-120, 120)), bz = WAR.front + rnd(-90, 90), by = BM.height(bx, bz); if ((!P || Math.hypot(bx - P.pos.x, bz - P.pos.z) > 22) && by > -4 && Math.abs(bx) < BM.halfWidth(bz)) { var bs = rnd(3.5, 7.5); FX.explode(bx, by, bz, bs); WAR.blast(bx, by, bz, bs * 0.7, 80, R() < 0.5 ? 0 : 1, null); } }
    flashT -= dt; if (flashT <= 0) { flashT = rnd(3, 9); BM.skyU.uFlash.value = rnd(0.8, 2.4); BM.skyU.uFlashD.value.set(rnd(-1, 1), rnd(0.1, 0.5), rnd(-1, 0.1)); if (R() < 0.6) K.audio.noise(3.5, { vol: 0.12, freq: 160, slide: 40, delay: rnd(0.8, 2.6), bus: 'amb' }); } BM.skyU.uFlash.value *= Math.exp(-dt * (R() < 0.12 ? -9 : 6));  if (BM.skyU.uFlash.value > 3) BM.skyU.uFlash.value = 3;
    WAR.draw(cam);
  };
  WAR.draw = function (cam) {
    var k; for (k in crowds) crowds[k].begin(cam);
    function put(m, ml) { if (m.y < -50) return; var a = BM.frame(m.a, m.at, m.once ? false : true); crowds[m.k].put(m.x, m.y - (m.sink || 0), m.z, m.yaw, m.s, a, m.pa, m.pb, m.hit * 0.5, m.tint, ml); }
    for (var i = 0; i < WAR.men.length; i++) put(WAR.men[i], 0); for (i = 0; i < WAR.extras.length; i++) put(WAR.extras[i], 1);
    for (k in crowds) crowds[k].end();
  };
})();
