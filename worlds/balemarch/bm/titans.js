/* =====================================================================================
   BALEMARCH · titans: the walking giants. One class drives the allied colossus, the colossus you pilot,
   the Forgeborn titans and the Kilnwarden. They use human motion played slowly, so weight reads true.
     BM.giant({kind, x, z, yaw, hp})   -> g   (added to WAR.giants)
     g.ctrl = {...}                    -> piloted: movement, aim and attacks come from the player
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, BM = window.BM, WAR = BM.WAR, FX = BM.FX, T = THREE, V3 = T.Vector3, PI = Math.PI, R = Math.random;
  var KIND = {
    colossus: { team: 0, scale: 15, hp: 5200, tint: 0x2f8f8a, detail: 'hull', walk: 'walk-large', walkV: 0.68, idle: 'fighting-idle', tf: 0.62, reach: 15, glow: 5 },
    forgetitan: { team: 1, scale: 16, hp: 3600, detail: 'hull', walk: 'walk-large', walkV: 0.68, idle: 'fighting-idle', tf: 0.52, reach: 16, glow: 6 },
    warden: { team: 1, scale: 23, hp: 15000, detail: 'hull', walk: 'walk-large', walkV: 0.68, idle: 'idle-sword', tf: 0.48, reach: 27, glow: 6 }
  };
  /* clip, seconds into the clip when it lands, speed, what it does */
  var ATK = {
    jab: { clip: 'fighting-left-jab', at: [0.36], tf: 0.75, bone: 'hand_l', r: 9, dmg: 330, side: 1 },
    cross: { clip: 'punch-cross', at: [0.5], tf: 0.75, bone: 'hand_r', r: 10, dmg: 420 },
    hook: { clip: 'melee-hook', at: [0.26], tf: 0.42, bone: 'hand_r', r: 11, dmg: 520 },
    pound: { clip: 'attack-ground-pound', at: [1.3], tf: 0.85, bone: 'mid', r: 17, dmg: 760, ground: true, wave: 34 },
    spit: { clip: 'chest-open', at: [0.55, 0.68, 0.8, 0.92, 1.04], tf: 0.6, spit: 1 },
    hslam: { clip: 'two-handed-overhead-slam', at: [0.92], tf: 0.5, bone: 'hammer', r: 15, dmg: 420, ground: true, wave: 95, open: 3.4 },
    hsweep: { clip: 'two-handed-horizontal-swing', at: [0.62, 0.72, 0.82], tf: 0.48, bone: 'hammer', r: 14, dmg: 300 },
    rain: { clip: 'power-burst', at: [1.7, 1.9, 2.1, 2.3, 2.5, 2.7, 2.9, 3.1], tf: 0.95, spit: 2 }
  };
  var geoC = {}, tmp = new V3(), tmp2 = new V3(), way = { x: 0, z: 0 };
  var SPH = [['head', 0.13, 0.05], ['spine_03', 0.24, 0.05], ['pelvis', 0.2, 0], ['thigh_l', 0.13, -0.2], ['thigh_r', 0.13, -0.2], ['calf_l', 0.12, -0.15], ['calf_r', 0.12, -0.15], ['lowerarm_l', 0.12, 0], ['lowerarm_r', 0.12, 0], ['upperarm_l', 0.15, 0], ['upperarm_r', 0.15, 0], ['foot_l', 0.13, 0], ['foot_r', 0.13, 0]];
  BM.waves = [];                                        // shockwaves running along the ground: jump over them

  BM.giant = function (o) {
    var C = KIND[o.kind], S = C.scale, geo = geoC[o.kind] || (geoC[o.kind] = BM.Units[o.kind]()), tm = o.team == null ? C.team : o.team, mat = BM.material({ mode: 'skin', scale: 2.6, detail: C.detail, normal: 1.1, tint: tm !== C.team ? 0xa8482a : C.tint, glow: C.glow, dust: 0.22, pulse: tm ? 0.18 : 0.05 });
    if (tm !== C.team) geo = geoC[o.kind + 1] || (geoC[o.kind + 1] = BM.forged(geo)); var A = BM.Actor({ geo: geo, mat: mat, scale: S }); WAR.scene.add(A.root);
    var g = { kind: o.kind, team: tm, tag: o.by || null, ev: { p: 0, s: 0, j: 0, a: 0, f: 0 }, net: null, scale: S, actor: A, mat: mat, pos: new V3(o.x, BM.ground(o.x, o.z), o.z), yaw: o.yaw == null ? (tm ? 0 : PI) : o.yaw, hp: o.hp || C.hp, max: o.hp || C.hp, alive: true, st: 'idle', cd: 1.5 + R() * 2, atk: null, ctrl: null, v: 0, open: 0, foot: [1, 1], hitF: 0, speedK: 1, boss: o.kind === 'warden', dead: 0, tz: o.z };
    A.root.position.copy(g.pos); A.play(C.idle, { speed: C.tf });
    function by() { return g.tag || (g.ctrl || WAR.command && !g.team ? 'colossus' : null); }
    g.bone = function (n, out) {
      if (n === 'hammer') { var h = BM.Bones.at('hand_r'), b = A.bones.hand_r; return out.set(h.x - 0.1, h.y - 0.03, h.z + 0.88).applyMatrix4(A.mesh.skeleton.boneInverses[BM.Bones.index.hand_r]).applyMatrix4(b.matrixWorld); }
      if (n === 'mid') { A.bonePos('hand_l', out); A.bonePos('hand_r', tmp2); return out.add(tmp2).multiplyScalar(0.5); }
      return A.bonePos(n, out);
    };
    g.chest = function (out) { return out.set(0, 1.31, 0.13).applyMatrix4(A.mesh.skeleton.boneInverses[BM.Bones.index.spine_03]).applyMatrix4(A.bones.spine_03.matrixWorld); };
    g.ray = function (O, d, max, fat) {
      if (WAR.sphere(O, d, g.pos.x, g.pos.y + S * 0.9, g.pos.z, S * 1.35, max) < 0) return null; var b = null, bd = max, c = g.chest(tmp), t = WAR.sphere(O, d, c.x, c.y, c.z, S * 0.105, max);
      for (var i = 0; i < SPH.length; i++) { A.bonePos(SPH[i][0], tmp2); var u = WAR.sphere(O, d, tmp2.x, tmp2.y + SPH[i][2] * S, tmp2.z, SPH[i][1] * S + fat, bd); if (u >= 0 && u < bd) { bd = u; b = { s: g, d: u, kind: 'giant', weak: SPH[i][0] === 'head' && !g.boss }; } }
      if (t >= 0 && t <= bd + S * 0.12 && (g.open > 0 || !g.boss) && g.team) b = { s: g, d: Math.min(t, bd), kind: 'giant', weak: true }; return b;
    };
    g.hurt = function (d, by, weak) {
      if (!g.alive || g.safe) return false; if (g.net) { g.hitF = Math.min(1, g.hitF + d / 250); return false; } if (g.guard) d *= g.guard; if (g.boss && !weak && !BM.isMachine(by)) d *= g.open > 0 ? 0.7 : 0.35; if (g.boss && BM.isMachine(by) && d < 1e6) { d = Math.min(d, Math.max(0, g.bud)); g.bud -= d; } g.hp -= d; g.hitF = Math.min(1, g.hitF + d / 250); if (g.onHurt) g.onHurt(d, by); if (g.hp > 0) return false; g.die(by); return true;
    };
    g.die = function (by) { g.alive = false; g.hp = 0; g.dead = 0.001; g.atk = null; A.upper(null); A.play('death-a', { once: true, speed: 0.75, fade: 0.4 }); if (WAR.on.giantDown) WAR.on.giantDown(g, by); if (g.onDie) g.onDie(by); };
    g.remove = function () { WAR.scene.remove(A.root); var i = WAR.giants.indexOf(g); if (i >= 0) WAR.giants.splice(i, 1); };
    g.attack = function (n) { if (g.atk) return false; var a = ATK[n]; g.ev.a++; g.ev.n = n; g.atk = { n: n, a: a, t: 0, i: 0, dur: 0 }; g.atk.dur = 0; A.play(a.clip, { once: true, speed: a.tf, fade: 0.25 }); g.atk.dur = A.dur; return true; };

    function land(a, n) {
      if (a.spit) {
        g.chest(tmp); var foe = g.tg || null, k = a.spit === 2 ? 2 : 1; for (var q = 0; q < k; q++) { var tx, tz; if (foe) { var sp = a.spit === 2 ? 26 : 9; tx = foe.x + (R() - 0.5) * 2 * sp; tz = foe.z + (R() - 0.5) * 2 * sp; } else { tx = g.pos.x + Math.sin(g.yaw) * (40 + R() * 40) + (R() - 0.5) * 40; tz = g.pos.z + Math.cos(g.yaw) * (40 + R() * 40) + (R() - 0.5) * 40; }
          var ty = BM.height(tx, tz), y0 = a.spit === 2 ? g.pos.y + S * 1.95 : tmp.y; WAR.lob({ x: tmp.x, y: y0, z: tmp.z, team: g.team, r: 6, dmg: 70, size: 6, g: 22 }, tx, ty, tz, 26); FX.ring(tx, ty + 0.5, tz, 7, 2.4, 0.5, 0.1, 1.6); }
        FX.muzzle(tmp.x, tmp.y, tmp.z, true, 9); K.audio.noise(0.5, { vol: 0.25, freq: 500, slide: 120 }); return;
      }
      g.bone(a.bone, tmp); if (a.ground) tmp.y = BM.ground(tmp.x, tmp.z) + 0.5;
      if (a.ground || tmp.y < g.pos.y + S * 0.5) { FX.explode(tmp.x, a.ground ? tmp.y : BM.ground(tmp.x, tmp.z), tmp.z, a.r * 0.62, { hot: g.team }); FX.dust(tmp.x, tmp.y, tmp.z, a.r, 18); } else { FX.hit(tmp.x, tmp.y, tmp.z, g.team, 20); FX.glow(tmp.x, tmp.y, tmp.z, S * 0.5, 2, 1.2, 0.6, 0.25); FX.clang(tmp.x, tmp.y, tmp.z); K.audio.tone(90, 0.5, { vol: 0.25, slide: 40, type: 'sawtooth' }); }
      FX.stomp(tmp.x, tmp.z, 2.6); WAR.blast(tmp.x, a.ground ? tmp.y : Math.min(tmp.y, g.pos.y + S * 0.35), tmp.z, a.r, a.dmg * (g.dmgK || 1), g.team, by(), false, null);
      WAR.giants.forEach(function (e) { if (e.team === g.team || !e.alive) return; var d = Math.hypot(e.pos.x - tmp.x, e.pos.z - tmp.z); if (d < a.r * 0.6 + e.scale * 0.35 && e.pos.y - g.pos.y < S * 1.6) { e.hurt(a.dmg * (g.dmgK || 1), by()); FX.hit(tmp.x, e.pos.y + e.scale * 1.2, tmp.z, e.team, 24); } });
      if (a.wave) BM.waves.push({ x: tmp.x, y: tmp.y, z: tmp.z, r: 3, max: a.wave, v: 30, team: g.team, dmg: a.dmg * 0.22, hit: false, by: by() }); if (a.open) { g.open = a.open; }
    }

    g.update = function (dt, t) {
      if (g.ice > 0 && g.alive) { g.ice -= dt; if (Math.random() < dt * 14) { A.bonePos(SPH[Math.floor(R() * SPH.length)][0], tmp); FX.glow(tmp.x, tmp.y, tmp.z, S * 0.3, 0.3, 0.9, 1.4, 0.5); FX.spawn('smoke', tmp.x, tmp.y, tmp.z, 0, -1, 0, 1.6, S * 0.1, S * 0.3, 0.6, 0.75, 0.85, -0.6); } dt *= g.boss ? 0.6 : 0.1; }
      var nt = g.net, ctl = nt ? nt.drive(g, dt, t) : g.ctrl, moving = 0, tf = C.tf * g.speedK; if (g.boss) g.bud = Math.min(1500, (g.bud == null ? 1500 : g.bud) + dt * (WAR.command ? 340 : 900) * (g.open > 0 ? 1.4 : 1)); g.hitF = Math.max(0, g.hitF - dt * 2.5); mat.userData.u.uHit.value = g.hitF * 0.35; g.open = Math.max(0, g.open - dt); mat.userData.u.uHeat.value = K.damp(mat.userData.u.uHeat.value, g.alive ? Math.max(g.open > 0 ? 0.28 : 0, (1 - g.hp / g.max) * (g.team ? 0.42 : 0.15)) : 0, 3, dt);
      if (!g.alive) {
        var pd = g.dead; g.dead += dt; if (pd < 3 && R() < dt * 9) { A.bonePos(SPH[Math.floor(R() * SPH.length)][0], tmp); FX.explode(tmp.x, tmp.y, tmp.z, S * 0.28 + R() * 3, { air: true, hot: true }); }
        if (pd < 3.1 && g.dead >= 3.1) { A.bonePos('spine_03', tmp); FX.dust(tmp.x, g.pos.y, tmp.z, S * 1.1, 26); FX.explode(tmp.x, g.pos.y + 2, tmp.z, S * 0.7, { hot: g.team }); FX.stomp(tmp.x, tmp.z, 4); } if (g.dead > 16) A.root.position.y -= dt * 1.6; if (g.dead > 26 && !g.keep) g.remove(); A.update(dt); return;
      }
      if (g.drop) {                                     // arriving from orbit
        g.drop.v += 60 * dt; g.pos.y -= g.drop.v * dt; var gy = BM.ground(g.pos.x, g.pos.z); for (var f = 0; f < 3; f++) FX.jet(g.pos.x + (R() - 0.5) * 6, g.pos.y + S * 0.4, g.pos.z + (R() - 0.5) * 6, 0, 30, 0, 7, true); if (g.pos.y <= gy) { g.pos.y = gy; g.drop = null; FX.explode(g.pos.x, gy, g.pos.z, 12); FX.dust(g.pos.x, gy, g.pos.z, 24, 34); FX.stomp(g.pos.x, g.pos.z, 4); WAR.blast(g.pos.x, gy + 1, g.pos.z, 17, 900, g.team, by() || 'colossus'); A.play('land-three-point', { once: true, speed: 0.6, fade: 0.05 }); g.wake = 1.7; if (g.onLand) g.onLand(); } A.root.position.copy(g.pos); A.update(dt); return;
      }
      if (g.wake > 0) { g.wake -= dt; A.root.position.copy(g.pos); A.update(dt); return; }
      if (g.atk) {
        if (nt) ctl.atk = null; var a = g.atk; a.t += dt * a.a.tf; while (a.i < a.a.at.length && a.t >= a.a.at[a.i]) { land(a.a, a.n); a.i++; }
        if (a.a.bone === 'hammer' && a.t < a.a.at[a.a.at.length - 1]) { g.bone('hammer', tmp); FX.flame(tmp.x, tmp.y, tmp.z, 4); }
        if (g.tg && a.t < a.a.at[0] * 0.7) g.yaw = K.dampAngle(g.yaw, Math.atan2(g.tg.x - g.pos.x, g.tg.z - g.pos.z), 2, dt); if (ctl) g.yaw = K.dampAngle(g.yaw, ctl.yaw, 2.5, dt);
        if (a.t >= a.dur - 0.05) { g.atk = null; g.cd = (g.boss ? 1.1 : 1.6) + R() * 1.6; }
      } else if (ctl) {
        var l = Math.hypot(ctl.x, ctl.z); g.yaw = K.dampAngle(g.yaw, ctl.yaw, 3.2, dt); moving = l > 0.1 ? (ctl.run ? 2.1 : 1.3) : 0; g.mvx = ctl.x / (l || 1); g.mvz = ctl.z / (l || 1);
        if (nt) { moving = nt.sp > 1 ? 1 : 0; if (ctl.atk) g.attack(ctl.atk); ctl.atk = null; if (ctl.shots > 0) { g.cannonT = (g.cannonT || 0) - dt; if (g.cannonT <= 0) { g.cannonT = 0.12; ctl.shots--; g.fire(ctl.aim.x, ctl.aim.y, ctl.aim.z); } } } else if (ctl.pound) g.attack('pound'); else if (ctl.punch) { g.combo = ((g.combo || 0) + 1) % 3; g.attack(['jab', 'cross', 'hook'][g.combo]); }
      } else if (!g.frozen) {
        g.cd -= dt; g.think = (g.think || 0) - dt;
        if (g.think <= 0 || !g.tg) { g.think = 0.6; var best = null, bd = g.order ? 90 : 210; WAR.giants.forEach(function (e) { if (e.team !== g.team && e.alive && !e.drop) { var d = Math.hypot(e.pos.x - g.pos.x, e.pos.z - g.pos.z); if (d < bd) { bd = d; best = e; } } }); g.foe = best; if (best) g.tg = best.pos; else { var P = WAR.person(g.pos.x, g.pos.z, g.team), pdist = P ? Math.hypot(P.pos.x - g.pos.x, P.pos.z - g.pos.z) : 1e9; if (P && (pdist < 130 || g.boss)) g.tg = P.pos; else g.tg = (g.order && Math.hypot(g.order.x - g.pos.x, g.order.z - g.pos.z) > 40 ? g.order : null) || WAR.foeSpot(g.team, g.pos.x, g.pos.z, 150) || g.order || { x: g.pos.x * 0.6, z: WAR.front + (g.team ? 8 : -8) }; } }
        var dx = g.tg.x - g.pos.x, dz = g.tg.z - g.pos.z, D = Math.hypot(dx, dz), near = D < C.reach + (g.foe ? g.foe.scale * 0.35 : 0);
        if (g.cd <= 0) { if (g.boss) { var ph = g.hp / g.max, r0 = R(); if (near) g.attack(r0 < 0.6 ? 'hslam' : 'hsweep'); else if (r0 < (ph < 0.6 ? 0.6 : 0.35)) g.attack('rain'); else if (D < 75) g.attack('hslam'); else g.cd = 0.8; if (g.onAttack) g.onAttack(); } else if (near) g.attack(['jab', 'cross', 'hook', 'pound'][Math.floor(R() * 4)]); else if (g.team && D < 130 && R() < 0.5) g.attack('spit'); else if (!g.team && D < 170) { g.cannon = 6; g.cd = 4 + R() * 3; } else g.cd = 1; }
        if (!g.atk) { if (!near) { BM.route(g.pos.x, g.pos.z, g.tg.x, g.tg.z, way); if (WAR.arena) { way.x = g.tg.x; way.z = g.tg.z; } dx = way.x - g.pos.x; dz = way.z - g.pos.z; D = Math.hypot(dx, dz) || 1; g.mvx = dx / D; g.mvz = dz / D; moving = g.boss ? 1.35 : 1.15; } g.yaw = K.dampAngle(g.yaw, Math.atan2(dx, dz), 1.3, dt); }
        if (g.cannon > 0) { g.cannonT = (g.cannonT || 0) - dt; if (g.cannonT <= 0) { g.cannonT = 0.24; g.cannon--; g.fire(g.tg.x + (R() - 0.5) * 8, (g.foe ? g.foe.pos.y + g.foe.scale * (0.6 + R() * 0.7) : BM.height(g.tg.x, g.tg.z)), g.tg.z + (R() - 0.5) * 8); } }
      }
      var want = moving ? C.walkV * S * tf * moving : 0; g.v = K.damp(g.v, g.atk ? 0 : want, 2.2, dt);
      if (g.v > 0.3 && g.mvx != null && !nt) { var nx = g.pos.x + g.mvx * g.v * dt, nz = g.pos.z + g.mvz * g.v * dt, hw = BM.halfWidth(nz) - 6, W = BM.World, block = (Math.abs(nz + 680) < 22 && Math.abs(nx) > 9) || (Math.abs(nz + 680) < 22 && !W.gate.open) || nz < -930 || nz > 890; if (Math.abs(nx) < hw && !block) { g.pos.x = nx; g.pos.z = nz; }
        WAR.giants.forEach(function (e) { if (e === g || !e.alive || e.drop) return; var ex = g.pos.x - e.pos.x, ez = g.pos.z - e.pos.z, d = Math.hypot(ex, ez), m = (S + e.scale) * 0.36; if (d < m && d > 0.1) { g.pos.x += ex / d * (m - d); g.pos.z += ez / d * (m - d); } }); }
      if (nt) g.v = g.atk ? 0 : nt.sp; if (!g.atk) { if (g.v > 0.8) { var back = ctl && (ctl.x * Math.sin(ctl.yaw) + ctl.z * Math.cos(ctl.yaw)) < -0.2; A.play(back ? 'walk-backwards' : C.walk, { speed: g.v / (C.walkV * S) * (back ? 0.9 : 1), fade: 0.4 }); } else A.play(C.idle, { speed: C.tf, fade: 0.5 }); }
      g.pos.y = K.damp(g.pos.y, BM.ground(g.pos.x, g.pos.z), 5, dt); A.root.position.copy(g.pos); A.root.rotation.y = g.yaw; if (ctl) { A.pitch = K.damp(A.pitch, ctl.pitch * 0.5, 6, dt); } A.update(dt);
      A.root.updateMatrixWorld(true);
      ['foot_l', 'foot_r'].forEach(function (b, i) { A.bonePos(b, tmp); var h = (tmp.y - g.pos.y) / S; if (g.foot[i] && h < 0.118 && g.v > 1) { g.foot[i] = 0; FX.dust(tmp.x, BM.ground(tmp.x, tmp.z), tmp.z, S * 0.42, 9); FX.stomp(tmp.x, tmp.z, 1); BM.scorch(tmp.x, tmp.z, S * 0.1); WAR.blast(tmp.x, g.pos.y + 0.5, tmp.z, S * 0.16, 500, g.team, by(), true); } else if (h > 0.15) g.foot[i] = 1; });
      if (g.team && R() < dt * 8) { A.bonePos('spine_03', tmp); FX.puff(tmp.x - Math.sin(g.yaw) * S * 0.25, tmp.y + S * 0.5, tmp.z - Math.cos(g.yaw) * S * 0.25, S * 0.16, 0.05, 2.6); }
    };
    g.fire = function (tx, ty, tz) { g.ev.f++; g.aimF = { x: tx, y: ty, z: tz }; var s = (g.shot = (g.shot || 0) + 1) % 2; A.bonePos('hand_l', tmp); tmp.y += 0.6; WAR.lob({ x: tmp.x + (s ? 0.5 : -0.5), y: tmp.y, z: tmp.z, team: g.team, r: 5.5, dmg: 150 * (g.dmgK || 1), size: 4.4, g: 2, by: by() }, tx, ty, tz, 150); FX.muzzle(tmp.x, tmp.y, tmp.z, g.team, 4); FX.gun(tmp.x, tmp.y, tmp.z, false, true); K.audio.tone(120, 0.16, { vol: 0.12, slide: 45 }); };
    WAR.giants.push(g); return g;
  };

  BM.updateGiants = function (dt, t) {
    WAR.giants.slice().forEach(function (g) { g.update(dt, t); });
    for (var i = BM.waves.length - 1; i >= 0; i--) {
      var w = BM.waves[i]; w.r += w.v * dt; w.tick = (w.tick || 0) - dt; if (w.tick <= 0) { w.tick = 0.05; var n = Math.min(26, 6 + w.r * 0.5); for (var k = 0; k < n; k++) { var a = R() * 6.283, x = w.x + Math.cos(a) * w.r, z = w.z + Math.sin(a) * w.r, y = BM.ground(x, z); if (w.team) FX.flame(x, y + 0.4, z, 1.5); else FX.spawn('smoke', x, y, z, Math.cos(a) * 5, 3, Math.sin(a) * 5, 0.8, 0.6, 2.2, 0.3, 0.25, 0.2, -4); } }
      var P = BM.player; if (w.team !== P.team && P && P.alive && !w.hit && !P.mech) { var d = Math.hypot(P.pos.x - w.x, P.pos.z - w.z); if (Math.abs(d - w.r) < 2 && P.pos.y - BM.floor(P.pos.x, P.pos.z, P.pos.y) < 1.1) { w.hit = true; P.hurt(w.dmg * WAR.foeDmg, w.x, w.z, true, 9, w.by); } } if (w.r > w.max) BM.waves.splice(i, 1);
    }
  };
})();
