/* =====================================================================================
   BALEMARCH · hero: you. On foot (carbine, breaker launcher, arc blade, grenades, jump jets, dodge),
   on the skimmer hover-bike, or inside a colossus. Also the camera.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, BM = window.BM, WAR = BM.WAR, FX = BM.FX, T = THREE, V3 = T.Vector3, PI = Math.PI, R = Math.random, S = OASIS.settings;
  var tmp = new V3(), tmp2 = new V3(), f = new V3(), rt = new V3(), mz = new V3(), aimP = new V3();
  var P = BM.player = { pos: new V3(0, 0, 850), vel: new V3(), yaw: PI, pitch: 0.04, alive: true, hp: 100, maxHp: 100, sh: 80, maxSh: 80, attackers: 0, speed: 0, grounded: true, wep: 0, charge: 0, fuel: 1, mech: null, fighter: 'colossus', bike: null, shake: 0, strikeCd: 0, nades: 3, nadeCd: 0, up: {}, boons: {}, god: false, deadT: 0, control: true, zoom: 0, team: 0 };
  var WEP = P.WEP = [
    { id: 'carbine', name: 'Warden carbine', mag: 40, ammo: 40, rate: 0.092, dmg: 24, reload: 1.5 },
    { id: 'breaker', name: 'Breaker', mag: 4, ammo: 4, rate: 0.75, dmg: 230, reload: 2.0 },
    { id: 'blade', name: 'Arc blade', mag: 0, ammo: 0, rate: 0, dmg: 120, reload: 0 }];
  var A, guns = [], cd = 0, rel = 0, swing = 0, combo = 0, swHit = null, dodge = 0, dv = new V3(), regen = 0, bloom = 0, cam, input, fovK = 0, camP = new V3(), look = new V3(), bikeM, sub, recoil = 0, step = 0, kick = 0, camInit = false, landT = 0, trail;

  /* a volunteer: body, three weapons in the hand and a hover bike. You are one; so is every friend who joins online */
  var hGeo, gGeo, bGeo, HUE = BM.SIDE_TINT = [0x2f8f8a, 0xc93a10];
  BM.heroBody = function (scene, team) {
    var A = BM.Actor({ geo: hGeo || (hGeo = BM.Units.hero()), mat: BM.material({ mode: 'skin', scale: 2.4, detail: 'paint', normal: 0.7, tint: HUE[team || 0], dust: 0.12, glow: 5 }), scale: 1.04 }), guns = []; scene.add(A.root);
    var hand = A.bones.hand_r, inv = A.mesh.skeleton.boneInverses[BM.Bones.index.hand_r], hp = BM.Bones.at('hand_r'), gm = BM.material({ detail: 'metal', scale: 3, dust: 0.05, normal: 0.5, glow: 5 });
    gGeo = gGeo || ['carbine', 'breaker', 'blade'].map(BM.Units.gunGeo); gGeo.forEach(function (gg, i) { var m = new T.Mesh(gg, gm); m.castShadow = true; m.matrixAutoUpdate = false; m.matrix.copy(inv).multiply(new T.Matrix4().makeTranslation(hp.x - 0.088, hp.y - 0.022, hp.z)).multiply(i === 2 ? BM.Units.GRIP_SWORD : BM.Units.GRIP); hand.add(m); guns.push(m); });
    var bike = new T.Mesh(bGeo || (bGeo = BM.Units.skimmer()), BM.material({ detail: 'paint', scale: 1.4, tint: HUE[team || 0], dust: 0.25 })); bike.castShadow = true; bike.visible = false; scene.add(bike);
    return { A: A, guns: guns, bike: bike, side: function (t) { A.mesh.material.userData.u.uTint.value.set(HUE[t]); bike.material.userData.u.uTint.value.set(HUE[t]); }, remove: function () { scene.remove(A.root); scene.remove(bike); A.mesh.material.dispose(); bike.material.dispose(); gm.dispose(); } };
  };
  P.setSide = function (t) { P.team = t; body.side(t); };
  var body;
  P.init = function (scene, camera, inp) {
    cam = camera; input = inp; body = BM.heroBody(scene, 0); A = P.actor = body.A; guns = body.guns; bikeM = body.bike;
    // the ribbon of light behind the arc blade
    var tg = new T.BufferGeometry(); tg.setAttribute('position', new T.BufferAttribute(new Float32Array(20 * 6), 3)); tg.setAttribute('k', new T.BufferAttribute(new Float32Array(40).map(function (_, i) { return Math.floor(i / 2) / 19; }), 1)); var ix = []; for (var i = 0; i < 19; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); tg.setIndex(ix); trail = new T.Mesh(tg, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { o: { value: 0 } }, vertexShader: 'attribute float k; varying float v; void main(){ v = k; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float v; uniform float o; void main(){ gl_FragColor = vec4(vec3(.35, 1.5, 1.35) * pow(1. - v, 2.) * o, 1.); }' })); trail.frustumCulled = false; scene.add(trail);
    WAR.setPlayer(P); P.setWep(0);
  };
  P.setWep = function (i) { if (P.wep !== i) { rel = 0; swing = 0; K.audio.tone(420, 0.05, { type: 'square', vol: 0.04, verb: false }); } P.wep = i; guns.forEach(function (g, j) { g.visible = i === j; }); };
  P.reloading = function () { return rel > 0 ? 1 - rel / WEP[P.wep].reload : 0; };
  P.bloom = function () { return bloom; };
  P.spawn = function (x, z, yaw) { P.pos.set(x, BM.floor(x, z, 60) + 0.05, z); P.vel.set(0, 0, 0); P.yaw = yaw == null ? PI : yaw; P.pitch = 0.04; P.hp = P.maxHp; P.sh = P.maxSh; P.alive = true; P.fuel = 1; P.deadT = 0; P.nades = 3; WEP.forEach(function (w) { w.ammo = w.mag; }); swing = dodge = rel = 0; A.root.visible = true; A.key = null; camInit = false; if (P.bike) P.dismount(); };

  P.hurt = function (d, x, z, hard, knock, by) {
    if (!P.alive || P.god || dodge > 0.12 || !P.control) return; d *= (1 - (P.boons.guard || 0));
    if (P.mech) { if (!hard) P.mech.hurt(d, by || null); return; } if (by && (by[0] === '~' || by[0] === '^')) { P.lastBy = by; P.lastAt = performance.now(); }
    regen = 4.5; var s = Math.min(P.sh, d); P.sh -= s; P.hp -= d - s; P.shake = Math.min(1, P.shake + d * 0.012); if (WAR.on.playerHurt) WAR.on.playerHurt(d, x, z, s < d);
    if (knock) { var dx = P.pos.x - x, dz = P.pos.z - z, l = Math.hypot(dx, dz) || 1; P.vel.x += dx / l * knock; P.vel.z += dz / l * knock; P.vel.y += knock * 0.55; P.grounded = false; if (P.bike) P.dismount(); }
    if (P.hp <= 0) { P.hp = 0; P.alive = false; P.deadT = 0; if (P.bike) P.dismount(); A.upper(null); A.play('death-c', { once: true, fade: 0.1 }); if (WAR.on.playerDown) WAR.on.playerDown(); }
  };

  /* ---------------------------------------------------------------- weapons */
  function aim(max) {                                   // the point under the crosshair, ignoring things behind you
    var o = cam.position, back = tmp2.copy(P.mech ? P.mech.pos : P.pos).sub(o).dot(f); o = tmp.copy(o).addScaledVector(f, Math.max(0, back)); var h = WAR.rayHit(o, f, max, P.team, P.mech ? 0.8 : 0.05), w = BM.ray(o, f, max), d = h && h.d < w ? h.d : w; aimP.copy(o).addScaledVector(f, d); return h && h.d < w ? h : null;
  }
  P.aimPoint = function (max) { aim(max || 300); return aimP; };
  function muzzle(out) { return out.set(0, 0.07, 0.72).applyMatrix4(guns[P.wep].matrixWorld); }
  function dmgK(up) { return (1 + 0.25 * (P.up[up] || 0)) * (1 + (P.boons.might || 0)); }
  function fireCarbine() {
    var w = WEP[0]; w.ammo--; cd = w.rate; bloom = Math.min(1, bloom + 0.11); recoil += 0.0045; aim(260); muzzle(mz); if (mz.distanceTo(P.pos) > 3) mz.copy(P.pos).setY(P.pos.y + 1.4); var sp = (0.004 + bloom * 0.016) * (P.zoom > 0.5 ? 0.35 : 1), d = tmp.copy(aimP).sub(mz).normalize(); d.x += (R() - 0.5) * sp * 2; d.y += (R() - 0.5) * sp * 2; d.z += (R() - 0.5) * sp * 2; d.normalize(); d = { x: d.x, y: d.y, z: d.z };
    var h = WAR.rayHit(mz, d, 260, P.team, 0.06), W = BM.ray(mz, d, 260), L = h && h.d < W ? h.d : W, x = mz.x + d.x * L, y = mz.y + d.y * L, z = mz.z + d.z * L; FX.tracer(mz.x, mz.y, mz.z, x, y, z, P.team, 420, 1.3); FX.muzzle(mz.x, mz.y, mz.z, 0, 0.55); FX.light(mz.x, mz.y, mz.z, 0x9ffcf0, 1.6, 9, 0.06); K.audio.noise(0.07, { vol: 0.13, type: 'bandpass', freq: 2100, slide: 600, q: 0.7 }); K.audio.tone(210, 0.07, { type: 'square', vol: 0.06, slide: 80, verb: false });
    if (h && h.d < W) { var k = WAR.hurt(h, w.dmg * dmgK('carbine'), 'player', d); FX.hit(x, y, z, 0, 5); WAR.on.hit(h, k); } else if (W < 259) { FX.earth(x, y, z); FX.hit(x, y, z, 1, 2); }
  }
  function fireBreaker() { P.nRk = (P.nRk || 0) + 1; var w = WEP[1]; w.ammo--; cd = w.rate; recoil += 0.03; P.shake += 0.12; aim(300); muzzle(mz); var d = tmp.copy(aimP).sub(mz).normalize(); WAR.shell({ x: mz.x, y: mz.y, z: mz.z, vx: d.x * 95, vy: d.y * 95 + 0.6, vz: d.z * 95, g: 3, team: P.team, r: 6.2 + 0.6 * (P.up.breaker || 0), dmg: w.dmg * dmgK('breaker'), size: 5, by: 'player', trail: 0.02 }); FX.muzzle(mz.x, mz.y, mz.z, 0, 1.6); K.audio.noise(0.3, { vol: 0.3, freq: 900, slide: 90 }); K.audio.tone(95, 0.3, { vol: 0.25, slide: 38 }); }
  function startSwing() { P.nSw = (P.nSw || 0) + 1; combo = swing > 0 || cd > -0.45 ? (combo + 1) % 3 : 0; var c = [['sword-regular-a', 1.0, 0.42, 0.14], ['sword-regular-b', 1.1, 0.5, 0.2], ['two-handed-horizontal-swing', 1.75, 0.72, 0.36]][combo]; A.play(c[0], { once: true, speed: c[1], fade: 0.07 }); A.upper(null); swing = c[2]; swHit = { at: swing - c[3], r: combo === 2 ? 4.4 : 3.4, dmg: WEP[2].dmg * dmgK('blade') * (combo === 2 ? 1.8 : 1) }; P.lunge = 7.5; K.audio.noise(0.2, { vol: 0.14, type: 'bandpass', freq: 700, slide: 2400, q: 1.6 }); }
  function strike() { var n = 0, top = null; WAR.men.forEach(function (m) { if (m.team === P.team || m.st === 'dead' || m.st === 'gone') return; var dx = m.x - P.pos.x, dz = m.z - P.pos.z, d = Math.hypot(dx, dz); if (d < swHit.r && (dx * f.x + dz * f.z) / (d || 1) > 0.05 && Math.abs(m.y - P.pos.y) < 2.6) { n++; top = m; FX.hit(m.x, m.y + 1.2, m.z, 0, 10); FX.clang(m.x, m.y, m.z); WAR.hurtMan(m, swHit.dmg, 'player', dx / d, dz / d, 5); } }); var h = WAR.rayHit(tmp.copy(P.pos).setY(P.pos.y + 1.3), f, 4.6, P.team, 0.5); if (h && h.kind !== 'man') { WAR.hurt(h, swHit.dmg, 'player', f); n++; } if (n) { WAR.on.hit({ s: top || {}, kind: 'man' }, false); P.shake += 0.16; WAR.hitstop = 0.05; } }

  /* ---------------------------------------------------------------- mounts */
  P.mount = function () { if (P.bike || P.mech || !P.alive) return; P.bike = { v: P.speed, lean: 0, y: P.pos.y, cd: 0 }; bikeM.visible = true; guns.forEach(function (g) { g.visible = false; }); A.upper(null); A.play('driving', { fade: 0.15 }); K.audio.tone(120, 0.5, { type: 'sawtooth', vol: 0.08, slide: 420 }); };
  P.dismount = function () { if (!P.bike) return; P.bike = null; bikeM.visible = false; A.inner.position.set(0, 0, 0); A.root.rotation.set(0, P.yaw, 0); P.setWep(P.wep); };
  P.callMech = function () {
    if (P.mech || P.charge < 1 || P.pending) return false; P.charge = 0; var x = P.pos.x + Math.sin(P.yaw) * 20, z = P.pos.z + Math.cos(P.yaw) * 20; if (BM.ground(x, z) < -4 || Math.abs(x) > BM.halfWidth(z) - 16) { x = P.pos.x; z = P.pos.z + 16; }
    var g = BM.spawnAlly(P.fighter, x, z, P.yaw, P.team, P.tag); g.speedK = 1.25; g.mine = true; g.guard = 0.55; g.power = g.powerMax = g.beast ? g.F.power : 80; P.pending = g; g.onLand = function () { g.waitT = 0; }; return true;
  };
  BM.spawnAlly = function (id, x, z, yaw, tm, by) { tm = tm || 0; var up = P.up.colossus || 0, bst = id !== 'colossus' && BM.FIGHTERS[id], hp = (bst ? bst.hp : 5200) * (1 + 0.25 * up), g = bst ? BM.beast({ id: id, x: x, z: z, yaw: yaw == null ? PI : yaw, hp: hp, team: tm, by: by }) : BM.giant({ kind: 'colossus', x: x, z: z, yaw: yaw == null ? PI : yaw, hp: hp, team: tm, by: by }); if (!g.F) g.F = BM.FIGHTERS.colossus; g.pos.y = bst && bst.air ? 260 : 420; g.drop = { v: bst && bst.air ? 60 : 90 }; g.dmgK = 1 + 0.2 * up + (P.boons.might || 0); return g; };
  P.board = function () { var g = P.pending; if (!g || g.drop) return; P.ride(g); };
  P.ride = function (g) { if (P.bike) P.dismount(); P.pending = null; P.mech = g; g.ctrl = { x: 0, z: 0, yaw: P.yaw, pitch: 0, up: 0, fwd: 0, aim: new V3().copy(g.pos).addScaledVector(f, 60) }; g.frozen = false; A.upper(null); A.root.visible = !!(g.beast && g.F.saddle); if (g.beast) { P.setWep(P.wep); guns.forEach(function (q) { q.visible = false; }); A.play('driving', { fade: 0 }); BM.roar(g.F.voice, 0.8); if (g.F.air) { g.air = true; g.vel.y = 14; } } g.fireT = 0; K.audio.tone(70, 1.2, { type: 'sawtooth', vol: 0.14, slide: 160 }); if (WAR.on.board) WAR.on.board(true); g.onDie = function (by) { if (P.onMechDown && P.onMechDown(g, by || g.lastBy)) return; P.eject(); }; };
  P.eject = function () { var g = P.mech; if (!g) return; P.mech = null; g.ctrl = null; P.pos.set(g.pos.x - Math.sin(P.yaw) * 3, Math.max(g.pos.y, BM.ground(g.pos.x, g.pos.z)) + g.scale * 1.75, g.pos.z - Math.cos(P.yaw) * 3); if (g.beast) { P.setWep(P.wep); A.root.rotation.set(0, P.yaw, 0); A.key = null; g.beamT = 0; if (g.dive > 0) g.dive = 0.001; } P.vel.set(-Math.sin(P.yaw) * 7, 15, -Math.cos(P.yaw) * 7); P.grounded = false; P.sh = P.maxSh; A.root.visible = true; A.key = null; P.god = true; setTimeout(function () { P.god = false; }, 1600); if (g.alive) { g.max = g.hp = Math.min(g.hp, 1500); g.speedK = 1; } if (WAR.on.board) WAR.on.board(false); };

  /* ---------------------------------------------------------------- the frame */
  P.update = function (dt, t, G) {
    var mv = input.move(), lk = input.look(dt), ctl = P.control && P.alive && !P.still, sens = 1 - P.zoom * 0.45; if (P.control && !P.still) { P.yaw -= lk.x * sens; P.pitch = K.clamp(P.pitch + lk.y * sens - recoil * dt * 9, -1.25, 1.2); } recoil *= Math.exp(-dt * 12);
    f.set(Math.sin(P.yaw) * Math.cos(P.pitch), -Math.sin(P.pitch), Math.cos(P.yaw) * Math.cos(P.pitch)); rt.set(-Math.cos(P.yaw), 0, Math.sin(P.yaw));
    var fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), wx = fx * mv.y + rt.x * mv.x, wz = fz * mv.y + rt.z * mv.x; if (!ctl) wx = wz = 0;
    var fire = ctl && (input.mouse.down[0] && !input.suspended || input.pad.rt > 0.4), fireHit = ctl && (input.mouse.hit[0] && !input.suspended || (input.pad.rt > 0.4 && !P._rt)), alt = ctl && (input.mouse.down[2] && !input.suspended || input.pad.lt > 0.4); P._rt = input.pad.rt > 0.4;
    cd -= dt; bloom = Math.max(0, bloom - dt * 2.4); regen -= dt; if (P.alive && regen <= 0) { P.sh = Math.min(P.maxSh, P.sh + dt * 30); if (P.sh >= P.maxSh) P.hp = Math.min(P.maxHp, P.hp + dt * 7); } P.strikeCd = Math.max(0, P.strikeCd - dt); if (P.nades < 3) { P.nadeCd -= dt; if (P.nadeCd <= 0) { P.nades++; P.nadeCd = 9; } }
    if (P.pending && !P.pending.drop && P.pending.alive) { P.pending.waitT = (P.pending.waitT || 0) + dt; P.pending.frozen = true; }

    if (P.mech) return mechFrame(dt, t, wx, wz, fire, fireHit, alt, ctl);
    if (ctl) {
      if (input.hit('Digit1')) P.setWep(0); if (input.hit('Digit2')) P.setWep(1); if (input.hit('Digit3')) P.setWep(2); if (input.mouse.wheel && !input.suspended) P.setWep((P.wep + (input.mouse.wheel > 0 ? 1 : 2)) % 3); if (input.padHit(3)) P.setWep((P.wep + 1) % 3);
      if (input.hit('KeyV') || input.padHit(12)) { if (P.bike) P.dismount(); else P.mount(); }
      if (input.hit('KeyX') || input.padHit(13)) { if (P.pending) { if (P.pending.pos.distanceTo(P.pos) < 60) P.board(); } else if (!P.callMech() && WAR.on.note) WAR.on.note('Your ' + BM.FIGHTERS[P.fighter].name + ' is still charging. Win ground and break Forgeborn to charge it.'); }
      if (P.pending && !P.pending.drop && input.hit('KeyE') && P.pending.pos.distanceTo(P.pos) < 26) { P.board(); return; }
      if ((input.hit('KeyQ') || input.padHit(5)) && P.strikeCd <= 0) { aim(260); P.strikeCd = 32; BM.skyfall(aimP.x, aimP.z); }
      if ((input.hit('KeyG') || input.padHit(4)) && P.nades > 0) { P.nades--; P.nGr = (P.nGr || 0) + 1; if (P.nadeCd <= 0) P.nadeCd = 9; aim(60); mz.copy(P.pos).setY(P.pos.y + 1.6).addScaledVector(f, 0.8); if (!P.bike) A.upper('grenade-throw', { once: true, from: 0.75, speed: 1.5, fade: 0.05 }), P.throwT = 0.55; WAR.lob({ x: mz.x, y: mz.y, z: mz.z, team: P.team, r: 6, dmg: 170 * dmgK('breaker'), size: 5, by: 'player', g: 14 }, aimP.x, aimP.y, aimP.z, 26); }
    }
    P.live = { fire: !!fire, raise: !!alt, sprint: false }; if (P.bike) return bikeFrame(dt, t, mv, fire, ctl);
    P.zoom = K.damp(P.zoom, alt && P.wep !== 2 ? 1 : 0, 12, dt);

    /* ---- on foot */
    var sprint = ctl && (input.down('ShiftLeft') || input.padDown(10)) && mv.y > 0.3 && !alt && !(fire && P.wep !== 2), haste = 1 + 0.5 * (P.boons.haste || 0), lv = P.live.sprint = sprint, sp = (sprint ? 8.4 : alt ? 3.1 : 5.4) * haste, ac = P.grounded ? 13 : 3.2;
    if (ctl && dodge <= -0.25 && (input.hit('KeyC') || input.hit('AltLeft') || input.padHit(1))) { var l = Math.hypot(wx, wz); dv.set(l > 0.1 ? wx / l : fx, 0, l > 0.1 ? wz / l : fz); dodge = 0.62; P.nDo = (P.nDo || 0) + 1; A.upper(null); swing = 0; rel = 0; A.play('roll', { once: true, from: 0.25, speed: 2.35, fade: 0.06 }); K.audio.noise(0.2, { vol: 0.09, freq: 900, slide: 300 }); }
    dodge -= dt; if (dodge > 0) { P.vel.x = dv.x * 11.5 * haste; P.vel.z = dv.z * 11.5 * haste; } else if (swing > 0) { P.lunge = Math.max(0, (P.lunge || 0) - dt * 26); P.vel.x = K.damp(P.vel.x, fx * P.lunge + wx * 1.5, 14, dt); P.vel.z = K.damp(P.vel.z, fz * P.lunge + wz * 1.5, 14, dt); } else { P.vel.x = K.damp(P.vel.x, wx * sp, ac, dt); P.vel.z = K.damp(P.vel.z, wz * sp, ac, dt); }
    if (ctl && P.grounded && (input.hit('Space') || input.padHit(0))) { P.vel.y = 7.2; P.grounded = false; P.jetWait = 0.22; K.audio.step(); }
    P.jetWait = (P.jetWait || 0) - dt; var jet = ctl && !P.grounded && P.jetWait <= 0 && P.fuel > 0.02 && (input.down('Space') || input.padDown(0)); if (jet) { P.fuel -= dt * 0.62 / (1 + 0.35 * (P.up.jets || 0)); P.vel.y = Math.min(8.5, P.vel.y + 34 * dt); P.vel.x += wx * 11 * dt; P.vel.z += wz * 11 * dt; ['upperarm_l', 'upperarm_r'].forEach(function (b, i) { A.bonePos('spine_03', mz); mz.addScaledVector(rt, i ? 0.14 : -0.14); FX.jet(mz.x - fx * 0.26, mz.y - 0.2, mz.z - fz * 0.26, (R() - 0.5) * 2, -9, (R() - 0.5) * 2, 0.32, true); }); if (R() < 0.3) K.audio.noise(0.12, { vol: 0.07, freq: 1300, type: 'bandpass', verb: false }); }
    P.vel.y -= 19 * dt; tmp.copy(P.vel).multiplyScalar(dt); var stp = Math.max(1, Math.ceil(tmp.length() / 0.35)); for (var i = 0; i < stp; i++) { P.pos.x += tmp.x / stp; P.pos.z += tmp.z / stp; BM.collide(P.pos, 0.42, 1.8); }
    P.pos.y += tmp.y; var hw = BM.halfWidth(P.pos.z) + 14; P.pos.x = K.clamp(P.pos.x, -hw, hw); P.pos.z = K.clamp(P.pos.z, BM.World.gate.open || P.pos.z < -690 ? -935 : -664, 935);
    var gy = BM.floor(P.pos.x, P.pos.z, P.pos.y + 0.3), was = P.grounded; if (P.pos.y <= gy || (was && P.vel.y <= 0 && P.pos.y - gy < 0.5)) { if (!was && P.vel.y < -7) { landT = 0.22; P.shake += Math.min(0.3, -P.vel.y * 0.014); FX.dust(P.pos.x, gy, P.pos.z, 1.2, 6); K.audio.thud(0.4); } P.pos.y = was ? K.damp(P.pos.y, gy, 24, dt) : gy; if (P.pos.y < gy - 0.4) P.pos.y = gy; P.vel.y = 0; P.grounded = true; P.fuel = Math.min(1, P.fuel + dt * 0.55); } else P.grounded = false;
    if (P.pos.y < BM.LAVA_Y + 0.8 && Math.abs(P.pos.z - BM.riverZ(P.pos.x)) < 42) { P.hurt(60, P.pos.x + 0.1, P.pos.z, true, 0); P.vel.y = 13; P.grounded = false; FX.explode(P.pos.x, P.pos.y, P.pos.z, 2.4, { air: true }); var c = BM.riverZ(P.pos.x); P.vel.z += (P.pos.z > c ? 1 : -1) * 12; }
    P.speed = Math.hypot(P.vel.x, P.vel.z);

    /* weapons */
    var w = WEP[P.wep]; if (rel > 0) { rel -= dt; if (rel <= 0) w.ammo = w.mag; } P.throwT = (P.throwT || 0) - dt;
    if (ctl && dodge <= 0) {
      if (P.wep === 2 || input.hit('KeyF') || input.padHit(11)) { if ((input.hit('KeyF') || input.padHit(11)) && P.wep !== 2) { P.back = P.wep; P.setWep(2); startSwing(); } else if (P.wep === 2 && fireHit && swing < 0.16) startSwing(); }
      else { if ((input.hit('KeyR') || input.padHit(2) || (fire && w.ammo <= 0)) && rel <= 0 && w.ammo < w.mag) { rel = w.reload; A.upper('rifle-reload', { once: true, speed: 2.7083 / w.reload, fade: 0.12 }); K.audio.tone(500, 0.05, { type: 'square', vol: 0.05 }); K.audio.tone(760, 0.05, { type: 'square', vol: 0.05, delay: w.reload * 0.8 }); }
        if (fire && rel <= 0 && cd <= 0 && w.ammo > 0 && !sprint) { if (P.wep === 0) fireCarbine(); else if (fireHit || cd < -0.1) fireBreaker(); P.lastFire = t; } }
    }
    if (swing > 0) { swing -= dt; if (swHit && swing <= swHit.at) { strike(); swHit = null; } if (swing <= 0) { cd = 0; if (P.back != null) { P.setWep(P.back); P.back = null; } } }

    /* body */
    if (P.alive) {
      if (dodge <= 0 && swing <= 0) {
        var spd = P.speed, raise = P.wep !== 2 && rel <= 0 && P.throwT <= 0 && (alt || fire || t - (P.lastFire || -9) < 0.9) && !sprint, fwd = spd > 0.3 ? (P.vel.x * fx + P.vel.z * fz) / spd : 1, sd = spd > 0.3 ? (P.vel.x * rt.x + P.vel.z * rt.z) / spd : 0;
        if (!P.grounded) A.play('jump-air', { fade: 0.16 }); else if (spd < 0.5) A.play(P.wep === 2 ? 'idle-sword' : 'rifle-idle', { fade: 0.2 }); else if (sprint || spd > 6.6) A.play('sprint', { speed: spd / 6.4, fade: 0.18 }); else if (fwd > 0.5) A.play(P.wep === 2 || raise ? 'jog' : 'rifle-run', { speed: P.wep === 2 || raise ? spd / 4.6 : spd / 2.92 * 0.72, fade: 0.18 }); else if (fwd < -0.5) A.play('walk-backwards', { speed: spd / 1.9, fade: 0.18 }); else A.play(sd > 0 ? 'strafe-right' : 'strafe-left', { speed: spd / 3.4, fade: 0.18 });
        if (raise) A.upper('rifle-fire', { speed: fire && P.wep === 0 ? 2.2 : 0.02, fade: 0.09 }); else if (rel <= 0 && P.throwT <= 0) A.upper(!P.grounded && P.wep !== 2 ? 'rifle-idle' : null, { fade: 0.2 });
        A.pitch = K.damp(A.pitch, raise ? P.pitch * 0.95 : P.pitch * 0.25, 16, dt); P.face = K.dampAngle(P.face == null ? P.yaw : P.face, sprint ? Math.atan2(P.vel.x, P.vel.z) : P.yaw, 16, dt);
        if (P.grounded && spd > 1) { step += dt * spd; if (step > (sprint ? 3.1 : 2.3)) { step = 0; K.audio.step(true); if (sprint) FX.puff(P.pos.x, P.pos.y + 0.1, P.pos.z, 0.35, 0.24, 0.8); } }
      } else { A.pitch = K.damp(A.pitch, 0, 10, dt); P.face = K.dampAngle(P.face == null ? P.yaw : P.face, dodge > 0 ? Math.atan2(dv.x, dv.z) : P.yaw, 20, dt); }
    } else { P.deadT += dt; A.pitch = 0; }
    A.root.position.copy(P.pos); A.root.rotation.set(0, P.face == null ? P.yaw : P.face, 0); A.update(dt); A.root.updateMatrixWorld(true); ribbon(dt);
    P.cover = P.grounded && BM.height(P.pos.x, P.pos.z) < BM.height(P.pos.x, P.pos.z - 7) - 1; P.away = false;
    if (!G.cine) camera(dt, t, 0);
  };
  var rib = []; function ribbon(dt) { var on = swing > 0, o = trail.material.uniforms.o; o.value = K.damp(o.value, on ? 1 : 0, on ? 30 : 10, dt); trail.visible = o.value > 0.02; if (!trail.visible) { rib.length = 0; return; } var m = guns[2].matrixWorld; rib.unshift([new V3(0, 0.35, 0).applyMatrix4(m), new V3(0, 1.28, 0).applyMatrix4(m)]); if (rib.length > 20) rib.pop(); var p = trail.geometry.attributes.position; for (var i = 0; i < 20; i++) { var r = rib[Math.min(i, rib.length - 1)]; p.setXYZ(i * 2, r[0].x, r[0].y, r[0].z); p.setXYZ(i * 2 + 1, r[1].x, r[1].y, r[1].z); } p.needsUpdate = true; }

  function bikeFrame(dt, t, mv, fire, ctl) {
    var b = P.bike, boost = ctl && input.down('ShiftLeft'), thr = ctl ? mv.y : 0; b.v = K.damp(b.v, thr > 0 ? (boost ? 46 : 31) * thr * (1 + 0.5 * (P.boons.haste || 0)) : thr < 0 ? -8 : 0, thr > 0 ? 0.9 : thr < 0 ? 2.4 : 0.7, dt); P.dir = P.dir == null ? P.yaw : P.dir; var od = P.dir; P.dir = K.dampAngle(P.dir, P.yaw - (ctl ? mv.x : 0) * 0.5, 3.4, dt); var turn = K.lerpAngle(od, P.dir, 1) - od; b.lean = K.damp(b.lean, K.clamp(-turn / Math.max(dt, 0.004) * 0.45, -0.75, 0.75), 5, dt);
    P.vel.set(Math.sin(P.dir) * b.v, P.vel.y, Math.cos(P.dir) * b.v); var n = Math.max(1, Math.ceil(Math.abs(b.v) * dt / 0.6)), hit = false; for (var i = 0; i < n; i++) { P.pos.x += P.vel.x * dt / n; P.pos.z += P.vel.z * dt / n; if (BM.collide(P.pos, 1.0, 1.6)) hit = true; } if (hit && Math.abs(b.v) > 16) { P.shake += 0.3; K.audio.thud(0.8); FX.hit(P.pos.x, P.pos.y + 0.8, P.pos.z, 1, 14); P.hurt(Math.abs(b.v) * 0.5, P.pos.x, P.pos.z); b.v *= -0.25; }
    var hw = BM.halfWidth(P.pos.z) + 8; P.pos.x = K.clamp(P.pos.x, -hw, hw); P.pos.z = K.clamp(P.pos.z, BM.World.gate.open || P.pos.z < -690 ? -935 : -664, 935); var g = Math.max(BM.floor(P.pos.x, P.pos.z, P.pos.y + 0.6), BM.LAVA_Y + 1.2); P.vel.y -= 21 * dt; P.pos.y += P.vel.y * dt; if (ctl && input.hit('Space') && P.pos.y - g < 0.6) P.vel.y = 9; if (P.pos.y < g) { var up = (g - P.pos.y) / Math.max(dt, 0.008); P.pos.y = K.damp(P.pos.y, g, 22, dt); if (P.vel.y < 0 || up > 2) P.vel.y = Math.min(11, Math.max(0, up * 0.32)); } P.grounded = P.pos.y - g < 0.5; P.speed = Math.abs(b.v);
    if (!P.alive) return; WAR.men.forEach(function (m) { if (m.team !== P.team && m.st !== 'dead' && m.st !== 'gone' && Math.abs(b.v) > 12) { var dx = m.x - P.pos.x, dz = m.z - P.pos.z; if (dx * dx + dz * dz < 3.4 && Math.abs(m.y - P.pos.y) < 2) { WAR.hurtMan(m, 160, 'player', Math.sin(P.dir), Math.cos(P.dir), 9); FX.hit(m.x, m.y + 1, m.z, 0, 10); P.shake += 0.12; b.v *= 0.93; K.audio.thud(0.5); } } });
    BM.normal(P.pos.x, P.pos.z, tmp); tmp.lerp(tmp2.set(0, 1, 0), P.grounded ? 0.25 : 1).normalize(); var q = new T.Quaternion().setFromUnitVectors(tmp2.set(0, 1, 0), tmp).multiply(new T.Quaternion().setFromEuler(new T.Euler(P.grounded ? -b.v * 0.0016 : -P.vel.y * 0.02, P.dir, b.lean, 'YXZ'))); bikeM.position.copy(P.pos).y += 0.2 + Math.sin(t * 5) * 0.04; bikeM.quaternion.copy(q);
    A.play('driving'); A.pitch = 0; A.root.quaternion.copy(q); A.root.position.copy(bikeM.position).add(tmp.set(0, 0.36, -0.36).applyQuaternion(q)); A.update(dt); A.root.updateMatrixWorld(true);
    [-0.4, 0.4].forEach(function (x) { mz.set(x, 0.55, -1.75).applyQuaternion(q).add(bikeM.position); FX.jet(mz.x, mz.y, mz.z, P.vel.x * 0.5, 0, P.vel.z * 0.5, 0.3 + Math.abs(b.v) * 0.012, true); }); if (P.grounded && Math.abs(b.v) > 9 && R() < dt * 45) FX.dust(P.pos.x - Math.sin(P.dir) * 1.6, P.pos.y, P.pos.z - Math.cos(P.dir) * 1.6, 1.3 + Math.abs(b.v) * 0.02, 2);
    b.cd -= dt; if (fire && b.cd <= 0) { b.cd = 0.085; b.k = !b.k; aim(260); mz.set(b.k ? 0.24 : -0.24, 0.55, 2).applyQuaternion(q).add(bikeM.position); var d = tmp.copy(aimP).sub(mz).normalize(); d = { x: d.x + (R() - 0.5) * 0.014, y: d.y + (R() - 0.5) * 0.014, z: d.z + (R() - 0.5) * 0.014 }; var h = WAR.rayHit(mz, d, 260, P.team, 0.25), W = BM.ray(mz, d, 260), L = h && h.d < W ? h.d : W; FX.tracer(mz.x, mz.y, mz.z, mz.x + d.x * L, mz.y + d.y * L, mz.z + d.z * L, P.team, 420, 1.4); FX.muzzle(mz.x, mz.y, mz.z, 0, 0.7); K.audio.noise(0.06, { vol: 0.11, type: 'bandpass', freq: 1500, slide: 500 }); if (h && h.d < W) { WAR.on.hit(h, WAR.hurt(h, 22 * dmgK('carbine'), 'player', d)); FX.hit(mz.x + d.x * L, mz.y + d.y * L, mz.z + d.z * L, 0, 4); } else FX.earth(mz.x + d.x * L, mz.y + d.y * L, mz.z + d.z * L); }
    P.away = false; if (!BM.G.cine) camera(dt, t, 1);
  }

  function beastFrame(dt, t, wx, wz, fire, alt, ctl) {
    var g = P.mech, c = g.ctrl, F = g.F, mv = input.move(); c.x = wx; c.z = wz; c.fwd = ctl ? mv.y : 0; c.yaw = P.yaw; c.pitch = K.clamp(P.pitch, -1, 1.1); c.run = ctl && (input.down('ShiftLeft') || input.padDown(10)); if (!P.locked) g.power -= dt; P.speed = g.v; P.zoom = 0;
    aim(F.range * 3.2); c.aim.copy(aimP); c.fire = fire; c.punch = ctl && ((input.mouse.hit[2] && !input.suspended) || input.pad.lt > 0.5); c.special = ctl && (input.hit('KeyF') || input.padHit(2)); var sp = ctl && (input.down('Space') || input.padDown(0)), dn = ctl && (input.down('KeyC') || input.down('AltLeft') || input.padDown(1)); c.pound = !F.air && ctl && (input.hit('Space') || input.padHit(0)); c.up = F.air ? (sp ? 1 : 0) - (dn ? 1 : 0) : 0; if (fire && F.rate) P.shake += dt * 0.5; if (fire && !F.rate) P.shake = Math.max(P.shake, 0.22);
    P.pos.copy(g.pos); var gy = BM.ground(g.pos.x, g.pos.z); if (P.pos.y < gy) P.pos.y = gy; if (!P.locked && ctl && (input.hit('KeyQ') || input.padHit(5)) && P.strikeCd <= 0) { P.strikeCd = 32; BM.skyfall(aimP.x, aimP.z); }
    if (!P.locked && ctl && (input.hit('KeyE') || input.hit('KeyX')) || g.power <= 0) { P.eject(); return; }
    if (F.saddle) { g.actor.at(F.saddle[0], F.saddle[1], F.saddle[2], F.saddle[3], mz); A.play('driving'); A.pitch = 0; A.root.quaternion.copy(g.actor.root.quaternion); A.root.position.copy(mz).add(tmp.set(0, -0.15, -0.2).applyQuaternion(A.root.quaternion)); A.update(dt); A.root.updateMatrixWorld(true); A.root.visible = !(g.dive > 0); }
    P.away = g.pos.y > gy + 45; if (!BM.G.cine) { M[2] = F.cam; camera(dt, t, 2); }
  }
  function mechFrame(dt, t, wx, wz, fire, fireHit, alt, ctl) {
    if (P.mech.beast) return beastFrame(dt, t, wx, wz, fire, alt, ctl); M[2] = MC;
    var g = P.mech, c = g.ctrl; c.x = wx; c.z = wz; c.yaw = P.yaw; c.pitch = K.clamp(P.pitch, -0.5, 0.7); c.run = ctl && input.down('ShiftLeft'); c.punch = ctl && ((input.mouse.hit[2] && !input.suspended) || input.pad.lt > 0.5 || input.hit('KeyF')); c.pound = ctl && (input.hit('Space') || input.padHit(0)); if (!P.locked) g.power -= dt; g.fireT -= dt; P.speed = g.v; P.zoom = 0;
    if (fire && g.fireT <= 0) { g.fireT = 0.21; aim(420); aimP.x += (R() - 0.5) * 1.5; aimP.z += (R() - 0.5) * 1.5; g.fire(aimP.x, aimP.y, aimP.z); P.shake += 0.05; }
    P.pos.copy(g.pos); if (!P.locked && ctl && (input.hit('KeyQ') || input.padHit(5)) && P.strikeCd <= 0) { aim(320); P.strikeCd = 32; BM.skyfall(aimP.x, aimP.z); }
    if (!P.locked && ctl && (input.hit('KeyE') || input.hit('KeyX')) || g.power <= 0) { P.eject(); return; } if (!BM.G.cine) camera(dt, t, 2);
  }

  /* ---------------------------------------------------------------- camera: shoulder, chase and giant */
  var M = [{ h: 1.62, back: 3.1, side: 0.62, up: 0.12 }, { h: 1.7, back: 7.2, side: 0, up: 0.9 }, { h: 23, back: 34, side: 11, up: 5 }], blend = { h: 1.62, back: 3.1, side: 0.62, up: 0.12 }, MC = M[2];
  function camera(dt, t, mode) {
    var m = M[mode], k = camInit ? 1 - Math.exp(-dt * (mode === 2 ? 2.4 : 5)) : 1; ['h', 'back', 'side', 'up'].forEach(function (n) { blend[n] += (m[n] - blend[n]) * k; }); var z = P.zoom, back = blend.back * (1 - z * 0.52), side = blend.side * (1 - z * 0.12);
    tmp.copy(P.pos); tmp.y += blend.h * (P.alive ? 1 : 0.5) - (landT > 0 ? landT * 0.6 : 0); landT -= dt; if (camInit) { look.x = tmp.x; look.z = tmp.z; look.y = K.damp(look.y, tmp.y, mode === 2 ? 6 : 18, dt); } else look.copy(tmp);
    var d = tmp2.copy(rt).multiplyScalar(side).addScaledVector(f, -back); d.y += blend.up; var L = d.length(); d.multiplyScalar(1 / L); var w = mode === 2 ? L : Math.min(L, Math.max(0.5, BM.ray(look, d, L + 0.4) - 0.35)); P.camL = P.camL == null || !camInit || w < P.camL ? w : K.damp(P.camL, w, 5, dt); camP.copy(look).addScaledVector(d, P.camL); var gh = BM.height(camP.x, camP.z) + 0.3; if (camP.y < gh) camP.y = gh; camInit = true;
    P.shake = Math.max(0, Math.min(1.2, P.shake) - dt * 1.9); var s = S.get('cameraShake') === false ? 0 : P.shake * P.shake; cam.position.copy(camP); cam.position.x += Math.sin(t * 61) * s * 0.22; cam.position.y += Math.sin(t * 73 + 1) * s * 0.22; tmp.copy(cam.position).add(f); cam.lookAt(tmp); cam.rotateZ(Math.sin(t * 47) * s * 0.03 + (mode === 1 && P.bike ? P.bike.lean * -0.12 : 0));
    var base = S.get('fov') || 70, fv = base * (1 - z * 0.36) + (mode === 1 ? Math.min(16, P.speed * 0.34) : mode === 2 && P.mech && P.mech.beast ? Math.min(14, P.speed * 0.2) : 0) + (mode === 0 && P.speed > 7.4 ? 5 : 0); fovK = fovK ? K.damp(fovK, fv, 9, dt) : fv; if (Math.abs(cam.fov - fovK) > 0.02) { cam.fov = fovK; cam.updateProjectionMatrix(); }
  }
  P.resetCam = function () { camInit = false; };

  /* orbital strike: eleven rods of light walk across the target */
  BM.skyfall = function (x, z, tm, by) { if (tm == null) { tm = P.team; if (P.onCall) P.onCall('sky', x, z); } var y = BM.height(x, z); FX.ring(x, y + 0.6, z, 16, 0.4, 2, 1.8, 1.4); K.audio.tone(880, 0.9, { vol: 0.08, slide: 440 }); if (WAR.on.note && !by) WAR.on.note(null, 'strike'); for (var i = 0; i < 11; i++) (function (i) { BM.later(1.3 + i * 0.13, function () { var a = i * 2.4, r = Math.sqrt(i / 11) * 13, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, Y = BM.height(X, Z); FX.tracer(X + 40, Y + 330, Z + 60, X, Y, Z, tm, 1500, 5); FX.glow(X, Y + 2, Z, 14, 0.8, 2.6, 2.4, 0.25); FX.explode(X, Y, Z, 8); WAR.blast(X, Y + 0.5, Z, 8.5, 330 * (by ? 1 : 1 + (P.boons.might || 0)), tm, by || 'player'); }); })(i); };
  var Lq = []; BM.later = function (s, fn) { Lq.push({ t: s, f: fn }); }; BM.runLater = function (dt) { for (var i = Lq.length - 1; i >= 0; i--) { Lq[i].t -= dt; if (Lq[i].t <= 0) { var q = Lq.splice(i, 1)[0]; q.f(); } } }; BM.clearLater = function () { Lq.length = 0; };
})();
