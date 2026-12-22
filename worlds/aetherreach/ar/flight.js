/* =====================================================================================
   AETHERREACH · flight: the Windwright (you) with a drift-cloak that opens into a wing,
   and the Thistledown, a lodestone-keeled sail skiff.
   Facing convention: models face +Z; yaw 0 = +Z, world forward = (sin yaw, 0, cos yaw).
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, U = OASIS.util, AR = window.AR, P = AR.props, V3 = THREE.Vector3, PI = Math.PI, C = P.C;
  var tmp = new V3(), tmp2 = new V3();

  /* ---------------------------------------------------------------- the Windwright */
  function capsule(r0, r1, len, seg) { return AR.lathe([[0, 0], [r0 * 0.7, 0.02], [r0, r0 * 0.5], [U.lerp(r0, r1, 0.5) * 1.04, len * 0.5], [r1, len - r1 * 0.5], [r1 * 0.7, len - 0.02], [0, len]], seg || 10); }
  function partMesh(build, mat) { var b = new AR.Builder(); build(b); var m = b.mesh(mat || AR.mats.std); m.castShadow = true; return m; }
  AR.Player = function (scene) {
    var root = new THREE.Group(); scene.add(root);
    var body = new THREE.Group(); root.add(body);            // pitches forward when gliding
    var skin = C(0xc8946c), tunic = C(0x2f4f7a), leather = C(0x5a3a24), brass = C(0xc9a24a), trouser = C(0x3a3430), hair = C(0x2a1a12);
    var hips = new THREE.Group(); hips.position.y = 0.95; body.add(hips);
    hips.add(partMesh(function (b) { b.add(AR.T(AR.lathe([[0.16, -0.08], [0.19, 0.0], [0.17, 0.16], [0, 0.18]], 12), 0, -0.02, 0, 0, 0, 0, 1, 1, 0.75), trouser); b.add(AR.T(new THREE.TorusBufferGeometry(0.175, 0.03, 6, 18), 0, 0.12, 0, PI / 2, 0, 0, 1, 0.75, 1), leather); b.add(AR.T(new THREE.BoxBufferGeometry(0.09, 0.07, 0.03), 0, 0.12, 0.135), brass); b.add(AR.T(new THREE.BoxBufferGeometry(0.12, 0.14, 0.08), 0.15, 0.02, 0.05, 0, 0.5, 0), leather); }));
    var chest = new THREE.Group(); chest.position.y = 0.14; hips.add(chest);
    chest.add(partMesh(function (b) {
      b.add(AR.T(AR.lathe([[0.15, 0], [0.17, 0.12], [0.21, 0.32], [0.2, 0.44], [0.12, 0.52], [0.06, 0.56], [0, 0.57]], 14), 0, 0, 0, 0, 0, 0, 1, 1, 0.72), tunic);
      b.add(AR.T(new THREE.TorusBufferGeometry(0.2, 0.025, 5, 16, PI), 0, 0.3, 0.0, 0, 0, 0, 1, 1.2, 0.8), leather);           // harness strap
      b.add(AR.T(new THREE.SphereBufferGeometry(0.095, 10, 8), 0.21, 0.44, 0, 0, 0, 0, 1, 0.75, 1), leather); b.add(AR.T(new THREE.SphereBufferGeometry(0.095, 10, 8), -0.21, 0.44, 0, 0, 0, 0, 1, 0.75, 1), leather);
      b.add(AR.T(AR.lathe([[0.07, 0], [0.13, 0.03], [0.12, 0.09], [0.06, 0.12]], 12), 0, 0.5, 0), C(0xd9a441));       // scarf
      b.add(AR.T(new THREE.CircleBufferGeometry(0.035, 8), 0, 0.33, 0.155), C(0x7fe6ff), { glow: 1.7 });                  // aether clasp
    }));
    var head = new THREE.Group(); head.position.y = 0.6; chest.add(head);
    head.add(partMesh(function (b) {
      b.add(AR.T(AR.lathe([[0, -0.02], [0.045, 0], [0.05, 0.06], [0.1, 0.1], [0.11, 0.18], [0.1, 0.25], [0.06, 0.29], [0, 0.3]], 14), 0, 0, 0, 0, 0, 0, 1, 1, 1.05), skin);
      b.add(AR.T(new THREE.SphereBufferGeometry(0.118, 14, 10, 0, PI * 2, 0, PI * 0.55), 0, 0.17, -0.012, -0.25, 0, 0), hair);
      b.add(AR.T(AR.lathe([[0.1, 0], [0.105, 0.0], [0.105, 0.04], [0.1, 0.04]], 16), 0, 0.2, 0, -0.15, 0, 0), leather);     // goggle band
      [-1, 1].forEach(function (sd) { b.add(AR.T(new THREE.TorusBufferGeometry(0.03, 0.01, 6, 12), sd * 0.042, 0.225, 0.095, -0.25, 0, 0), brass); b.add(AR.T(new THREE.CircleBufferGeometry(0.026, 10), sd * 0.042, 0.226, 0.098, -0.25, 0, 0), C(0x9ff2ff), { glow: 0.8 }); });
      b.add(AR.T(new THREE.SphereBufferGeometry(0.017, 6, 5), 0.04, 0.15, 0.1), C(0x1a1210)); b.add(AR.T(new THREE.SphereBufferGeometry(0.017, 6, 5), -0.04, 0.15, 0.1), C(0x1a1210));
      b.add(AR.T(new THREE.ConeBufferGeometry(0.018, 0.05, 6), 0, 0.12, 0.112, PI / 2 + 0.3, 0, 0), skin);
    }));
    function limb(parent, x, y, r0, r1, len, col, handOrFoot) {
      var g = new THREE.Group(); g.position.set(x, y, 0); parent.add(g);
      var up = partMesh(function (b) { b.add(AR.T(capsule(r0, r1 * 1.1, len * 0.52), 0, -len * 0.52, 0), col); }); g.add(up);
      var low = new THREE.Group(); low.position.y = -len * 0.5; g.add(low);
      low.add(partMesh(function (b) {
        b.add(AR.T(capsule(r1 * 1.05, r1 * 0.85, len * 0.5), 0, -len * 0.5, 0), handOrFoot === 'foot' ? trouser : col);
        if (handOrFoot === 'hand') { b.add(AR.T(new THREE.SphereBufferGeometry(r1 * 0.95, 8, 6), 0, -len * 0.53, 0, 0, 0, 0, 1, 1.2, 0.8), C(0x4a3020)); b.add(AR.T(AR.lathe([[r1 * 1.0, 0], [r1 * 1.25, 0.02], [r1 * 1.2, 0.1], [r1 * 1.0, 0.11]], 10), 0, -len * 0.4, 0), leather); }
        else { b.add(AR.T(AR.lathe([[0, 0], [0.06, 0.01], [0.065, 0.06], [0.055, 0.14], [0, 0.15]], 10), 0, -len * 0.53, 0.04, PI / 2, 0, 0, 1, 1, 0.7), leather); b.add(AR.T(AR.lathe([[r1 * 1.0, 0], [r1 * 1.35, 0.02], [r1 * 1.3, 0.16], [r1 * 1.05, 0.18]], 10), 0, -len * 0.42, 0), leather); }
      })); return { g: g, low: low };
    }
    var armL = limb(chest, 0.25, 0.46, 0.055, 0.045, 0.62, tunic, 'hand'), armR = limb(chest, -0.25, 0.46, 0.055, 0.045, 0.62, tunic, 'hand');
    var legL = limb(hips, 0.1, 0, 0.085, 0.06, 0.9, trouser, 'foot'), legR = limb(hips, -0.1, 0, 0.085, 0.06, 0.9, trouser, 'foot');
    // the drift-cloak: a cloth grid animated each frame between "hanging" and "wing"
    var CW = 10, CH = 12, cpos = new Float32Array((CW + 1) * (CH + 1) * 3), ccol = [], cidx = [];
    for (var j = 0; j <= CH; j++) for (var i = 0; i <= CW; i++) {
      var u = i / CW, v = j / CH, border = v > 0.9 || u < 0.05 || u > 0.95, band = Math.abs(v - 0.72) < 0.03;
      var cc = border ? C(0x2f4f7a) : band ? C(0xf0e6d0) : C(0xd9a441).lerp(C(0xc2643a), v * 0.5);
      if (!border && !band && Math.abs(Math.sin(u * PI * 5)) < 0.08 && v > 0.2) cc.multiplyScalar(0.85);
      ccol.push(cc.r, cc.g, cc.b);
    }
    for (var j2 = 0; j2 < CH; j2++) for (var i2 = 0; i2 < CW; i2++) { var k = j2 * (CW + 1) + i2; cidx.push(k, k + CW + 1, k + 1, k + 1, k + CW + 1, k + CW + 2); }
    var cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(cpos, 3)); cg.setAttribute('color', new THREE.Float32BufferAttribute(AR.lin(ccol), 3));
    cg.setAttribute('glow', new THREE.Float32BufferAttribute(new Float32Array((CW + 1) * (CH + 1)), 1)); cg.setAttribute('sway', new THREE.Float32BufferAttribute(new Float32Array((CW + 1) * (CH + 1)), 1)); cg.setIndex(cidx);
    var cloak = new THREE.Mesh(cg, AR.mats.cloth); cloak.castShadow = true; cloak.frustumCulled = false; body.add(cloak);
    // the cloak hangs from the shoulders: positions are in `body` space
    var flutterT = 0;
    function shapeCloak(open, speed, dt, swing) {
      flutterT += dt * (2 + speed * 0.35);
      for (var j = 0; j <= CH; j++) for (var i = 0; i <= CW; i++) {
        var u = i / CW - 0.5, v = j / CH, k = (j * (CW + 1) + i) * 3;
        var fl = Math.sin(flutterT * 3 + v * 5 + u * 3) * v * (0.03 + speed * 0.004);
        // hanging: from shoulders (y 1.66) down the back to the calves
        var hx = u * (0.42 + v * 0.36), hy = 1.66 - v * 1.15, hz = -0.16 - v * (0.08 + Math.min(speed, 9) * 0.05) - Math.cos(u * PI) * 0.04 + fl - swing * v * 0.2;
        // wing: wrists (x +-1.0 at the shoulder line) to ankles, billowing up (towards -z, the back)
        var span = 0.95 - v * 0.55, wx = u * 2 * span, wy = 1.6 - v * 1.3, wz = -0.12 - Math.cos(u * PI) * (0.18 + v * 0.06) + fl * 0.5;
        cpos[k] = hx + (wx - hx) * open; cpos[k + 1] = hy + (wy - hy) * open; cpos[k + 2] = hz + (wz - hz) * open;
      }
      cg.attributes.position.needsUpdate = true; cg.computeVertexNormals();
    }

    var pl = {
      root: root, pos: new V3(), vel: new V3(), yaw: 0, state: 'walk', ground: null, open: 0, glideSpeed: 0, glidePitch: -0.12, roll: 0,
      lastSafe: new V3(), safeT: 0, airT: 0, stepT: 0, landT: 0, anim: 0, visible: true, seated: false, upgGlide: 0, cloakE: 1, surgeT: 0, body: body,
      place: function (p, yaw) { pl.pos.copy(p); pl.vel.set(0, 0, 0); pl.yaw = yaw || 0; pl.state = 'walk'; pl.lastSafe.copy(p); },
      show: function (on) { root.visible = on; pl.visible = on; }
    };

    pl.update = function (dt, inp, camYaw, wantGlide) {
      var air = AR.air(pl.pos), g = 24 * air.grav, mv = inp.move(), sprint = inp.down('ShiftLeft') || inp.down('ShiftRight');
      var fwdX = Math.sin(camYaw), fwdZ = Math.cos(camYaw);
      var rX = -Math.cos(camYaw), rZ = Math.sin(camYaw);
      var wantX = fwdX * mv.y + rX * mv.x, wantZ = fwdZ * mv.y + rZ * mv.x;
      var gr = AR.ground(pl.pos.x, pl.pos.y, pl.pos.z, pl.state === 'walk' ? 0.7 : 0.05);
      pl.ground = gr;
      if (pl.state === 'walk') {
        var spd = sprint ? 8.5 : 5.2, len = Math.hypot(wantX, wantZ);
        var tvx = wantX * spd, tvz = wantZ * spd;
        pl.vel.x = U.damp(pl.vel.x, tvx, 12, dt); pl.vel.z = U.damp(pl.vel.z, tvz, 12, dt);
        if (gr.mover) { pl.pos.addScaledVector(gr.mover.vel, dt); pl.yaw += gr.mover.yawRate * dt; }
        pl.pos.x += pl.vel.x * dt; pl.pos.z += pl.vel.z * dt;
        if (len > 0.1) pl.yaw = K.dampAngle(pl.yaw, Math.atan2(wantX, wantZ), 12, dt);
        AR.pushCols(pl.pos, 0.38, 1.7);
        var g2 = AR.ground(pl.pos.x, pl.pos.y, pl.pos.z, 0.75);
        if (g2.y > -1e8 && pl.pos.y - g2.y < 0.9) { pl.pos.y = U.damp(pl.pos.y, g2.y, 30, dt); if (Math.abs(pl.pos.y - g2.y) < 0.05) pl.pos.y = g2.y; pl.vel.y = 0; pl.ground = g2;
          pl.cloakE = Math.min(1, pl.cloakE + dt * 0.3);
          pl.safeT -= dt; if (pl.safeT <= 0 && g2.kind !== 'mover') { pl.safeT = 1; pl.lastSafe.copy(pl.pos); }
          var hs = Math.hypot(pl.vel.x, pl.vel.z); pl.stepT -= dt * hs; if (pl.stepT <= 0) { pl.stepT = 1.5; K.audio.step(g2.kind === 'plat' || g2.kind === 'bridge'); }
          if (inp.hit('Space')) { pl.vel.y = 8.8; pl.state = 'air'; pl.airT = 0; K.audio.noise(0.15, { vol: 0.05, freq: 600, verb: false }); }
        } else { pl.state = 'air'; pl.airT = 0; }
      } else if (pl.state === 'air') {
        pl.airT += dt;
        pl.vel.y -= g * dt; pl.vel.y = Math.max(pl.vel.y, -48);
        pl.vel.x = U.damp(pl.vel.x, wantX * 6, 1.5, dt); pl.vel.z = U.damp(pl.vel.z, wantZ * 6, 1.5, dt);
        pl.vel.y += air.lift * dt * 0.6;
        pl.pos.addScaledVector(pl.vel, dt);
        pl.pos.addScaledVector(AR.env.wind, dt * 0.15 * (1 + AR.env.gale));
        if (air.river) pl.pos.addScaledVector(air.push, dt * 0.6);
        if (Math.hypot(wantX, wantZ) > 0.1) pl.yaw = K.dampAngle(pl.yaw, Math.atan2(wantX, wantZ), 5, dt);
        AR.pushCols(pl.pos, 0.38, 1.7); AR.pushIsles(pl.pos, 0.3);
        var g3 = AR.ground(pl.pos.x, pl.pos.y, pl.pos.z, 0.05);
        if (g3.y > -1e8 && pl.pos.y <= g3.y + 0.02 && pl.vel.y <= 0) land(g3, -pl.vel.y);
        else if ((inp.hit('Space') && pl.airT > 0.12) || wantGlide) startGlide();
      } else if (pl.state === 'glide') {
        var dive = sprint ? -0.95 : 0, base = -0.1 + pl.upgGlide * 0.015;
        var tp = base + (mv.y > 0.1 ? -0.55 * mv.y : 0) + (mv.y < -0.1 ? 0.38 * -mv.y : 0) + dive;
        pl.glidePitch = U.damp(pl.glidePitch, tp, 2.2, dt);
        var turn = -mv.x * 1.3 + K.lerpAngle(0, camYaw - pl.yaw, 1) * 1.6;
        turn = U.clamp(turn, -1.6, 1.6);
        pl.yaw += turn * dt; pl.roll = U.damp(pl.roll, -turn * 0.45, 4, dt);
        var drag = 0.0105 - pl.upgGlide * 0.0012;
        pl.glideSpeed += (-g * Math.sin(pl.glidePitch) - drag * pl.glideSpeed * pl.glideSpeed) * dt;
        pl.glideSpeed = U.clamp(pl.glideSpeed, 7, 62);
        var cp = Math.cos(pl.glidePitch);
        pl.vel.set(Math.sin(pl.yaw) * cp * pl.glideSpeed, Math.sin(pl.glidePitch) * pl.glideSpeed - (pl.glideSpeed < 11 ? (11 - pl.glideSpeed) * 0.6 : 0), Math.cos(pl.yaw) * cp * pl.glideSpeed);
        pl.pos.addScaledVector(pl.vel, dt);
        pl.pos.y += air.lift * dt;
        if (air.lift > 4) pl.glideSpeed = Math.max(pl.glideSpeed, 13);
        pl.pos.addScaledVector(AR.env.wind, dt * 0.35 * (1 + AR.env.gale * 0.8));
        if (air.river) { pl.pos.addScaledVector(air.push, dt * 0.85); pl.glideSpeed = U.damp(pl.glideSpeed, Math.max(pl.glideSpeed, 30), 1, dt); pl.yaw = K.dampAngle(pl.yaw, Math.atan2(air.push.x, air.push.z), 0.8, dt); }
        // aether surge (Q): spend cloak charge for a burst of speed and a lift kick
        if (inp.hit('KeyQ')) {
          if (pl.cloakE >= 0.33) { pl.cloakE -= 0.33; pl.surgeT = 0.9; pl.glideSpeed = Math.min(62, pl.glideSpeed + 14); pl.glidePitch = Math.max(pl.glidePitch, 0.05); K.audio.noise(0.6, { vol: 0.16, type: 'bandpass', freq: 500, slide: 1800, q: 0.9 }); K.audio.tone(330, 0.35, { type: 'triangle', vol: 0.04, slide: 660 }); if (pl.onSurge) pl.onSurge(); }
          else { K.audio.tone(180, 0.12, { type: 'square', vol: 0.025 }); if (pl.onSurge) pl.onSurge(true); }
        }
        if (pl.surgeT > 0) { pl.surgeT -= dt; pl.pos.y += pl.surgeT * 9 * dt; }
        pl.cloakE = Math.min(1, pl.cloakE + dt * (air.lift > 4 || air.river ? 0.22 : 0.012));
        var hitC = AR.pushCols(pl.pos, 0.6, 1.0), hitI = AR.pushIsles(pl.pos, 0.6);
        var g4 = AR.ground(pl.pos.x, pl.pos.y, pl.pos.z, 0.05);
        if (g4.y > -1e8 && pl.pos.y <= g4.y + 0.3) land(g4, pl.glideSpeed * 0.4);
        else if (hitC || (hitI && hitI.y < 0.5)) { pl.state = 'air'; pl.vel.multiplyScalar(-0.2); pl.airT = 0; K.audio.thud(0.6); if (pl.onBump) pl.onBump(); }
        else if (inp.hit('Space')) { pl.state = 'air'; pl.airT = 0; pl.vel.multiplyScalar(0.6); }
      }
      pl.open = U.damp(pl.open, pl.state === 'glide' ? 1 : 0, 8, dt);
      pl.air = air;
      animate(dt, inp);
    };
    function startGlide() {
      pl.state = 'glide';
      var hs = Math.hypot(pl.vel.x, pl.vel.z); pl.glideSpeed = Math.max(13, Math.hypot(hs, pl.vel.y) * 0.85); pl.glidePitch = -0.25;
      if (hs > 1) pl.yaw = Math.atan2(pl.vel.x, pl.vel.z);
      K.audio.noise(0.4, { vol: 0.12, type: 'bandpass', freq: 900, slide: 300, q: 0.8 }); if (pl.onGlide) pl.onGlide();
    }
    pl.startGlide = startGlide;
    /* world position of a cloak wingtip (sd = -1 left, 1 right) */
    pl.tip = function (sd, out) { body.updateMatrixWorld(true); return body.localToWorld(out.set(sd * 0.98, 1.58, -0.14)); };
    function land(gr, impact) {
      pl.pos.y = gr.y; pl.vel.y = 0; var wasGlide = pl.state === 'glide'; pl.state = 'walk'; pl.landT = 0.25;
      if (wasGlide) { pl.vel.x = Math.sin(pl.yaw) * Math.min(6, pl.glideSpeed * 0.3); pl.vel.z = Math.cos(pl.yaw) * Math.min(6, pl.glideSpeed * 0.3); }
      K.audio.thud(Math.min(1, impact / 18) * 0.6 + 0.1);
      if (pl.onLand) pl.onLand(gr, impact);
    }

    var walkPh = 0;
    function animate(dt, inp) {
      root.position.copy(pl.pos); root.rotation.set(0, pl.yaw, 0);
      var hs = Math.hypot(pl.vel.x, pl.vel.z), o = pl.open;
      pl.landT = Math.max(0, pl.landT - dt);
      if (pl.seated) {
        body.rotation.set(0, 0, 0); hips.position.y = 0.55; hips.rotation.set(0, 0, 0); chest.rotation.set(0.1, 0, 0); head.rotation.set(0, 0, 0);
        legL.g.rotation.set(-1.45, 0, 0.08); legL.low.rotation.set(1.35, 0, 0); legR.g.rotation.set(-1.45, 0, -0.08); legR.low.rotation.set(1.35, 0, 0);
        armL.g.rotation.set(-0.9, 0, 0.15); armL.low.rotation.set(-0.6, 0, 0); armR.g.rotation.set(-0.9, 0, -0.15); armR.low.rotation.set(-0.6, 0, 0);
        shapeCloak(0, 2, dt, 0); return;
      }
      hips.position.y = 0.95;
      if (pl.state === 'walk') {
        walkPh += dt * (2.5 + hs * 1.25); var amp = Math.min(1, hs / 5) * (hs > 7 ? 1.25 : 0.85), s = Math.sin(walkPh), c = Math.cos(walkPh);
        hips.position.y = 0.95 + Math.abs(c) * 0.05 * amp - pl.landT * 0.4;
        body.rotation.set(U.damp(body.rotation.x, 0, 10, dt), 0, 0);
        chest.rotation.set(0.06 * amp + (hs > 7 ? 0.12 : 0), -s * 0.12 * amp, 0); hips.rotation.set(0, s * 0.1 * amp, 0);
        legL.g.rotation.set(-s * 0.7 * amp, 0, 0); legL.low.rotation.set(Math.max(0, c) * 0.9 * amp + 0.05, 0, 0);
        legR.g.rotation.set(s * 0.7 * amp, 0, 0); legR.low.rotation.set(Math.max(0, -c) * 0.9 * amp + 0.05, 0, 0);
        armL.g.rotation.set(s * 0.6 * amp, 0, 0.1); armL.low.rotation.set(-0.25 - amp * 0.3, 0, 0);
        armR.g.rotation.set(-s * 0.6 * amp, 0, -0.1); armR.low.rotation.set(-0.25 - amp * 0.3, 0, 0);
        head.rotation.set(0, 0, 0);
      } else if (pl.state === 'air') {
        body.rotation.set(U.damp(body.rotation.x, 0.15, 6, dt), 0, 0);
        legL.g.rotation.set(-0.5, 0, 0.1); legL.low.rotation.set(0.9, 0, 0); legR.g.rotation.set(0.2, 0, -0.1); legR.low.rotation.set(0.4, 0, 0);
        armL.g.rotation.set(-0.4, 0, 0.9); armR.g.rotation.set(-0.4, 0, -0.9); armL.low.rotation.set(-0.3, 0, 0); armR.low.rotation.set(-0.3, 0, 0);
      } else {
        // glide: lie flat along the flight path, arms out, legs together, roll into turns
        var bp = PI / 2 - 0.12 - pl.glidePitch * 0.9;
        body.rotation.set(U.damp(body.rotation.x, bp, 6, dt), U.damp(body.rotation.y, pl.roll, 6, dt), 0);
        chest.rotation.set(-0.15, 0, 0); hips.rotation.set(0, 0, 0); head.rotation.set(-1.0, 0, 0);
        armL.g.rotation.set(0, 0, 1.45 - pl.roll * 0.3); armR.g.rotation.set(0, 0, -1.45 - pl.roll * 0.3); armL.low.rotation.set(0, 0, 0); armR.low.rotation.set(0, 0, 0);
        legL.g.rotation.set(0.05, 0, 0.16); legR.g.rotation.set(0.05, 0, -0.16); legL.low.rotation.set(0.1, 0, 0); legR.low.rotation.set(0.1, 0, 0);
      }
      if (pl.state !== 'glide') { body.rotation.y = U.damp(body.rotation.y, 0, 8, dt); body.rotation.z = 0; }
      // the body pivots around the hips so a gliding Windwright stays centred on pl.pos
      body.position.set(0, 0.95 - Math.cos(body.rotation.x) * 0.95, -Math.sin(body.rotation.x) * 0.95);
      shapeCloak(o, pl.state === 'glide' ? pl.glideSpeed : hs, dt, Math.sin(walkPh) * Math.min(1, hs / 5) * 0.3);
    }
    pl.place(new V3(0, 400, 0), 0);
    return pl;
  };

  /* ---------------------------------------------------------------- the Thistledown (sail skiff) */
  function hullGeo(L, W, D, tint) {
    var rows = 22, cols = 16, pos = [], col = [], idx = [];
    var wood1 = C(0x8a5a36), wood2 = C(0x6a4228), trim = C(tint || 0x3f6fae);
    for (var i = 0; i <= rows; i++) {
      var t = i / rows, z = -L * 0.45 + t * L;                       // stern .. bow
      var w = W * Math.pow(Math.sin(Math.min(1, t * 1.05 + 0.08) * PI), 0.55) * (t > 0.85 ? 1 - (t - 0.85) * 3.8 : 1), dep = D * (0.65 + 0.35 * Math.sin(t * PI));
      w = Math.max(w, 0.02); var deck = 0.55 + Math.pow(Math.max(0, t - 0.75) * 4, 2) * 0.35 + Math.pow(Math.max(0, 0.15 - t) * 6, 2) * 0.25;
      for (var j = 0; j <= cols; j++) {
        var a = j / cols * PI, x = -Math.cos(a) * w, yy = -Math.pow(Math.sin(a), 0.7) * dep;
        var y = yy + deck * (1 - Math.sin(a) * 0.0) * (Math.abs(Math.cos(a)) > 0.98 ? 1 : 1) - 0.0;
        pos.push(x * (1 + 0.08 * Math.sin(a)), y + deck * Math.pow(Math.abs(Math.cos(a)), 8) * 0.0, z);
        var band = Math.floor((1 - Math.sin(a)) * 7 + (Math.abs(Math.cos(a)) > 0.92 ? 0 : 0)), c = (band % 2 ? wood1 : wood2).clone();
        if (Math.abs(Math.cos(a)) > 0.96) c = trim.clone();
        c.multiplyScalar(0.9 + K.hash2(band, Math.floor(z * 1.3)) * 0.18);
        col.push(c.r, c.g, c.b);
      }
    }
    for (var r = 0; r < rows; r++) for (var c2 = 0; c2 < cols; c2++) { var k = r * (cols + 1) + c2; idx.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    return { g: g, rows: rows, cols: cols, pos: pos };
  }
  AR.skiffModel = function (tint, big) {
    var s = big ? 1.9 : 1, grp = new THREE.Group(), inner = new THREE.Group(); inner.scale.setScalar(s); grp.add(inner);
    var L = 9, W = 1.6, D = 1.1;
    var B = P.buckets(), hull = hullGeo(L, W, D, tint);
    B.wood.add(hull.g, null);
    // deck boards
    for (var i = 0; i < 12; i++) { var z = -3.4 + i * 0.6; var t = (z + L * 0.45) / L, w = W * Math.pow(Math.sin(Math.min(1, t * 1.05 + 0.08) * PI), 0.55) * 0.92; B.wood.add(AR.T(new THREE.BoxBufferGeometry(w * 2, 0.06, 0.56), 0, 0.42, z), C(0xa8784a).multiplyScalar(0.85 + (i % 3) * 0.08)); }
    // gunwale brass rails
    [-1, 1].forEach(function (sd) {
      var pts = []; for (var k = 0; k <= 14; k++) { var t = 0.04 + k / 14 * 0.9, z = -L * 0.45 + t * L, w = W * Math.pow(Math.sin(Math.min(1, t * 1.05 + 0.08) * PI), 0.55) * (t > 0.85 ? 1 - (t - 0.85) * 3.8 : 1); pts.push(new V3(sd * w * 1.0, 0.6 + Math.pow(Math.max(0, t - 0.75) * 4, 2) * 0.35, z)); }
      B.metal.add(AR.tube(pts, function () { return 0.05; }, 5, 40), C(0xc9a24a));
    });
    // seats, wheel, mast, boom
    B.wood.add(AR.T(new THREE.BoxBufferGeometry(1.2, 0.12, 0.6), 0, 0.72, -1.9), C(0x6a4228)); B.wood.add(AR.T(new THREE.BoxBufferGeometry(1.2, 0.5, 0.12), 0, 0.98, -2.2), C(0x6a4228));
    B.metal.add(AR.T(new THREE.TorusBufferGeometry(0.32, 0.03, 6, 18), 0, 1.25, -1.1, -0.5, 0, 0), C(0xc9a24a));
    for (var sp = 0; sp < 6; sp++) B.metal.add(AR.T(new THREE.BoxBufferGeometry(0.03, 0.62, 0.03), 0, 1.25, -1.1, -0.5, 0, sp / 6 * PI), C(0xc9a24a));
    B.wood.add(AR.T(new THREE.CylinderBufferGeometry(0.04, 0.06, 0.7, 6), 0, 0.9, -0.95, -0.5, 0, 0), C(0x5a3a24));
    B.wood.add(AR.tube([new V3(0, 0.4, 0.9), new V3(0, 3.5, 0.85), new V3(0, 6.6, 0.75)], function (t) { return 0.11 * (1 - t * 0.5); }, 7, 6), C(0x6a4228));
    B.wood.add(AR.tube([new V3(0, 1.4, 0.9), new V3(0, 1.45, -1.4), new V3(0, 1.5, -3.2)], function () { return 0.06; }, 5, 4), C(0x6a4228));
    // lateen sail: billowed cloth between mast top, mast foot and boom end
    var sg = new THREE.BufferGeometry(), spos = [], sidx = [], scol = [], N = 10;
    var A = new V3(0, 6.5, 0.75), Bp = new V3(0, 1.55, 0.85), Cp = new V3(0, 1.6, -3.1);
    for (var a = 0; a <= N; a++) for (var b = 0; b <= N - a; b++) {
      var u = a / N, v = b / N, w0 = 1 - u - v, p = new V3().addScaledVector(A, w0).addScaledVector(Bp, u).addScaledVector(Cp, v);
      p.x += Math.sin(Math.min(1, u + v) * PI) * w0 * 1.4 + u * v * 1.6; spos.push(p.x, p.y, p.z);
      var stripe = Math.floor((p.y + p.z * 0.4) * 1.3) % 2; var cc = stripe ? C(0xf3e8d0) : C(tint || 0x3f6fae); scol.push(cc.r, cc.g, cc.b);
    }
    var row = function (a) { var s0 = 0; for (var q = 0; q < a; q++) s0 += N - q + 1; return s0; };
    for (var a2 = 0; a2 < N; a2++) for (var b2 = 0; b2 < N - a2; b2++) { var i0 = row(a2) + b2, i1 = row(a2 + 1) + b2; sidx.push(i0, i1, i0 + 1); if (b2 < N - a2 - 1) sidx.push(i0 + 1, i1, i1 + 1); }
    sg.setAttribute('position', new THREE.Float32BufferAttribute(spos, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(scol, 3)); sg.setIndex(sidx); sg.computeVertexNormals();
    B.cloth.add(sg, null, { sway: 0.08, y0: 1.5, h: 5 });
    // dragonfly wings: brass ribs with cloth membranes
    [-1, 1].forEach(function (sd) {
      [[0.4, 0.9, 3.3], [-1.6, 0.75, 2.4]].forEach(function (wq) {
        var root = new V3(sd * W * 0.9, 0.35, wq[0]), tip = new V3(sd * (W + wq[2]), 0.35 + wq[1] * 0.6, wq[0] - 1.1), back = new V3(sd * W * 0.85, 0.3, wq[0] - 1.6);
        var mg = new THREE.BufferGeometry(); var mp = [root.x, root.y, root.z, tip.x, tip.y, tip.z, back.x, back.y, back.z, (root.x + tip.x) / 2, (root.y + tip.y) / 2 + 0.12, (root.z + tip.z) / 2 - 0.2];
        mg.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3)); mg.setIndex([0, 3, 2, 3, 1, 2]); mg.computeVertexNormals();
        B.cloth.add(mg, function (x, y, z) { var k = U.clamp((Math.abs(x) - W) / wq[2], 0, 1); return C(tint || 0x3f6fae).lerp(C(0xf3e8d0), 0.35 + k * 0.5); }); B.metal.add(AR.tube([root, tip], function () { return 0.04; }, 4, 3), C(0xc9a24a)); B.metal.add(AR.tube([tip, back], function () { return 0.03; }, 4, 3), C(0xc9a24a));
      });
    });
    // lodestone keel + lantern + figurehead
    B.glow.add(AR.T(AR.lathe([[0, -2.6], [0.22, -1.8], [0.26, 1.6], [0, 2.6]], 6), 0, -1.0, 0.2, PI / 2, 0, 0), C(0x7fe6ff), { glow: 1.7 });
    B.metal.add(AR.T(new THREE.BoxBufferGeometry(0.12, 0.5, 4.4), 0, -0.85, 0.2), C(0x8a6a3a));
    B.metal.add(AR.tube([new V3(0, 0.7, 4.1), new V3(0, 1.1, 4.6), new V3(0, 1.35, 4.5), new V3(0, 1.25, 4.25)], function (t) { return 0.08 * (1 - t * 0.6); }, 5, 10), C(0xc9a24a));
    P.lantern(B, 0.5, 0.5, 3.6, 0.9);
    var mats = {}; P.flush(B, inner);
    // stern propeller
    var prop = new THREE.Group(); prop.position.set(0, 0.0, -L * 0.47); inner.add(prop);
    var pb = new AR.Builder(); pb.add(AR.T(new THREE.SphereBufferGeometry(0.16, 8, 6), 0, 0, 0, 0, 0, 0, 1, 1, 1.6), C(0xc9a24a));
    for (var bl = 0; bl < 3; bl++) { var bg = new THREE.BoxBufferGeometry(0.16, 0.85, 0.04); bg.translate(0, 0.45, 0); bg.rotateY(0.5); bg.rotateZ(bl / 3 * PI * 2); pb.add(bg, C(0xb8863a)); }
    var pm = pb.mesh(AR.mats.metal); pm.castShadow = true; prop.add(pm);
    grp.userData = { prop: prop, inner: inner, scale: s };
    return grp;
  };

  AR.Skiff = function (scene) {
    var model = AR.skiffModel(0xd9a441); scene.add(model);
    var sk = {
      model: model, pos: new V3(), vel: new V3(), yaw: 0, pitch: 0, roll: 0, speed: 0, throttle: 0, aether: 1, owned: false, piloted: false,
      lift: 0, boosting: false, upg: { sail: 0, keel: 0, tank: 0 }, summonT: 0, summonTo: null, bumpT: 0,
      place: function (p, yaw) { sk.pos.copy(p); sk.yaw = yaw || 0; sk.vel.set(0, 0, 0); sk.speed = 0; sk.throttle = 0; },
      seat: function () { return tmp.set(0, 0.55, -1.9).applyEuler(new THREE.Euler(sk.pitch, sk.yaw, sk.roll, 'YXZ')).add(sk.pos); }
    };
    sk.maxSpeed = function () { return 32 + sk.upg.sail * 7; };
    sk.update = function (dt, inp, camYaw, camPitch) {
      var air = AR.air(sk.pos), st = sk;
      if (sk.piloted) {
        if (inp.down('KeyW') || inp.down('ArrowUp')) sk.throttle = Math.min(1, sk.throttle + dt * 0.7);
        if (inp.down('KeyS') || inp.down('ArrowDown')) sk.throttle = Math.max(-0.25, sk.throttle - dt * 0.9);
        var boost = (inp.down('ShiftLeft') || inp.down('ShiftRight')) && sk.aether > 0.02;
        sk.boosting = boost;
        var cap = 1 + sk.upg.tank * 0.6;
        if (boost) sk.aether = Math.max(0, sk.aether - dt * 0.16 / cap); else sk.aether = Math.min(1, sk.aether + dt * (air.river ? 0.2 : 0.06));
        var target = sk.throttle * sk.maxSpeed() * (boost ? 1.75 : 1);
        sk.speed = U.damp(sk.speed, target, boost ? 1.6 : 0.9, dt);
        // steer toward where the camera looks
        var dy = K.lerpAngle(0, camYaw - sk.yaw, 1), yawRate = U.clamp(dy * 1.8, -1.3, 1.3) * U.clamp(0.4 + Math.abs(sk.speed) / 20, 0.4, 1.2);
        sk.yaw += yawRate * dt;
        var tp = U.clamp(-camPitch * 0.7, -0.55, 0.55) * U.clamp(Math.abs(sk.speed) / 12, 0, 1);
        sk.pitch = U.damp(sk.pitch, tp, 2.5, dt);
        var strafe = (inp.down('KeyD') ? 1 : 0) - (inp.down('KeyA') ? 1 : 0);
        sk.roll = U.damp(sk.roll, -yawRate * 0.35 - strafe * 0.25, 3, dt);
        var up = (inp.down('Space') ? 1 : 0) - (inp.down('KeyC') || inp.down('ControlLeft') ? 1 : 0);
        sk.lift = U.damp(sk.lift, up * (9 + sk.upg.keel * 4), 3, dt);
        var cp = Math.cos(sk.pitch);
        sk.vel.set(Math.sin(sk.yaw) * cp * sk.speed, Math.sin(sk.pitch) * sk.speed + sk.lift, Math.cos(sk.yaw) * cp * sk.speed);
        sk.vel.x += -Math.cos(sk.yaw) * strafe * 6; sk.vel.z += Math.sin(sk.yaw) * strafe * 6;
      } else {
        // unpiloted: hold station, settle, or fly to a summoning whistle
        if (sk.summonTo) {
          tmp.subVectors(sk.summonTo, sk.pos); var d = tmp.length();
          if (d < 4) { sk.summonTo = null; sk.vel.set(0, 0, 0); }
          else { var sp2 = Math.min(45, d * 0.8); sk.vel.copy(tmp).multiplyScalar(sp2 / d); sk.yaw = K.dampAngle(sk.yaw, Math.atan2(tmp.x, tmp.z), 3, dt); }
        } else sk.vel.multiplyScalar(Math.exp(-dt * 2));
        sk.speed = U.damp(sk.speed, 0, 2, dt); sk.throttle = 0; sk.lift = 0; sk.pitch = U.damp(sk.pitch, 0, 2, dt); sk.roll = U.damp(sk.roll, 0, 2, dt);
        sk.aether = Math.min(1, sk.aether + dt * 0.08);
      }
      sk.pos.addScaledVector(sk.vel, dt);
      sk.pos.addScaledVector(AR.env.wind, dt * (sk.piloted ? 0.25 : 0.05) * (1 + AR.env.gale));
      sk.pos.y += air.lift * dt * 0.45;
      if (air.river && sk.piloted) { sk.pos.addScaledVector(air.push, dt * 0.75); }
      // the cloud sea is thick: it holds the skiff up
      if (sk.pos.y < 30) sk.pos.y = U.damp(sk.pos.y, 30, 2, dt);
      // collisions
      sk.bumpT -= dt;
      var hit = AR.pushIsles(sk.pos, 2.4), hc = AR.pushCols(sk.pos, 2.2, 2);
      if ((hit && hit.y < 0.5) || hc) { if (Math.abs(sk.speed) > 8 && sk.bumpT <= 0) { sk.bumpT = 0.6; K.audio.thud(Math.min(1, Math.abs(sk.speed) / 30)); if (sk.onBump) sk.onBump(Math.abs(sk.speed)); } sk.speed *= 0.55; }
      // rest on whatever is under the keel
      var g = AR.ground(sk.pos.x, sk.pos.y - 1.2, sk.pos.z, 0.3);
      if (g.y > -1e8 && sk.pos.y - 1.25 < g.y) { sk.pos.y = g.y + 1.25; if (sk.vel.y < 0) sk.vel.y = 0; }
      // pose
      var bob = Math.sin(performance.now() / 1000 * 1.3) * 0.08 * (sk.piloted ? 0.5 : 1);
      model.position.set(sk.pos.x, sk.pos.y + bob, sk.pos.z); model.rotation.set(-sk.pitch, sk.yaw, sk.roll, 'YXZ');
      model.userData.prop.rotation.z += dt * (4 + Math.abs(sk.speed) * 1.2) * (sk.speed < 0 ? -1 : 1);
    };
    return sk;
  };
  /* moored skiffs + barques in the towns (static props that sway on their lines) */
  AR.buildMoored = function (scene) {
    var list = [];
    AR.moored.forEach(function (m, i) { var g = AR.skiffModel(m.tint, m.big); g.position.copy(m.p); g.rotation.y = m.yaw; scene.add(g); list.push({ g: g, base: m.p.clone(), ph: i * 1.7 }); });
    return function (t) { list.forEach(function (m) { m.g.position.y = m.base.y + Math.sin(t * 1.1 + m.ph) * 0.12; m.g.rotation.z = Math.sin(t * 0.9 + m.ph) * 0.03; }); };
  };
})();
