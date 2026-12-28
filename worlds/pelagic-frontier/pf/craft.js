/* =====================================================================================
   PELAGIC FRONTIER · craft: the Wren (a two-seat exploration submarine) and the diver.

   PF.Wren(scene)   pos/vel/yaw/pitch, battery, hull, lamps. update(dt, io) flies it:
                    io = { input, camYaw, camPitch, t, piloted, stats }
   PF.Diver(scene)  swims (3D, oxygen), floats at the surface, walks on beaches and decks,
                    climbs onto piers. update(dt, io)
   Both respect PF.height, PF.groundAt (decks), PF.solids, PF.waveH (the surface).

   EXPAND: new upgrade -> stats in main.js UPGRADES, read here through io.stats.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, PF = window.PF, U = OASIS.util;
  var V3 = THREE.Vector3, PI = Math.PI, X = K.xf;
  var tmp = new V3(), tmp2 = new V3(), fwd = new V3(), right = new V3();

  function pushOutSolids(p, rad) {
    var hit = false;
    for (var i = 0; i < PF.solids.length; i++) {
      var s = PF.solids[i], dx = p.x - s.x, dy = p.y - s.y, dz = p.z - s.z, rr = s.r + rad, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < rr * rr && d2 > 1e-6) { var d = Math.sqrt(d2), k = (rr - d) / d; p.x += dx * k; p.y += dy * k; p.z += dz * k; hit = true; }
    }
    return hit;
  }
  PF.pushOutSolids = pushOutSolids;

  /* ================================================================ the Wren */
  PF.Wren = function (scene) {
    var g = new THREE.Group(); scene.add(g);
    var model = new THREE.Group(); g.add(model);
    var mdl = PF.Models.wren(); model.add(mdl.group);
    var mainProps = mdl.props, sideProps = mdl.sides;
    // lamps: one spot for the beam, a soft fill around the hull
    var spot = new THREE.SpotLight(0xfff0d8, 0, 110, 0.48, 0.55, 1.4); spot.position.set(0, 1.15, 1.6); spot.target.position.set(0, -1.6, 24); model.add(spot); model.add(spot.target);
    var fill = new THREE.PointLight(0xbfe8ff, 0, 14, 2); fill.position.set(0, 1.2, 0); model.add(fill);
    var lampP = new V3(), lampT = new V3();

    var w = {
      group: g, pos: g.position, vel: new V3(), yaw: 0, pitch: 0, roll: 0, battery: 1, hull: 1, lamps: true, lampAuto: true, depth: 0, surfaced: true, speed: 0, throttle: 0,
      overDepth: 0, bump: 0, model: model,
      update: function (dt, io) {
        var inp = io.input, st = io.stats, piloted = io.piloted && !inp.suspended;
        var mv = piloted ? inp.move() : { x: 0, y: 0 }, up = piloted ? (inp.down('Space') ? 1 : 0) - (inp.down('KeyC') || inp.down('ControlLeft') ? 1 : 0) + (inp.pad.b[0] ? 1 : 0) - (inp.pad.b[1] ? 1 : 0) : 0;
        var boost = piloted && (inp.down('ShiftLeft') || inp.down('ShiftRight') || inp.pad.rt > 0.5) && w.battery > 0.05;
        var power = w.battery > 0.001 ? 1 : 0.25;
        var wave = PF.waveH(w.pos.x, w.pos.z, io.t);
        w.depth = Math.max(0, -w.pos.y); w.surfaced = w.pos.y > wave - 1.0;
        // heading follows the camera while you drive; A / D strafe on the side pods
        if (piloted && (Math.abs(mv.y) > 0.05 || Math.abs(mv.x) > 0.05)) {
          w.yaw = K.dampAngle(w.yaw, io.camYaw + PI, 2.2, dt);
          // the orbit camera rests a little above the hull, so "level" is a slight look down
          var wantPitch = U.clamp((io.camPitch - 0.18) * 1.3, -0.8, 0.8);
          if (w.surfaced) wantPitch = Math.max(0, wantPitch);
          w.pitch = K.damp(w.pitch, mv.y >= 0 ? wantPitch : 0, 2.0, dt);
        } else w.pitch = K.damp(w.pitch, 0, 1.2, dt);
        if (w.surfaced && w.pitch < 0) w.pitch = K.damp(w.pitch, 0, 6, dt);
        fwd.set(Math.sin(w.yaw) * Math.cos(w.pitch), -Math.sin(w.pitch), Math.cos(w.yaw) * Math.cos(w.pitch));
        right.set(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
        var top = st.speed * (boost ? 1.65 : 1) * power;
        var acc = tmp.set(0, 0, 0).addScaledVector(fwd, mv.y * top * (mv.y < 0 ? 0.5 : 1)).addScaledVector(right, mv.x * top * 0.55);
        acc.y += up * top * 0.6;
        w.vel.lerp(acc, 1 - Math.exp(-dt * 1.4));
        // buoyancy: the Wren trims slightly positive so it drifts up when idle near the surface
        if (!up && w.depth < 6) w.vel.y += dt * 0.25;
        w.pos.addScaledVector(w.vel, dt);
        // the surface: ride the swell
        var surf = wave - 0.12;
        if (w.pos.y > surf) { w.pos.y = K.damp(w.pos.y, surf, 6, dt); if (w.vel.y > 0) w.vel.y *= 0.5; }
        // seabed + structures
        var r2 = 1.25, nose = tmp2.set(w.pos.x + fwd.x * 2.6, 0, w.pos.z + fwd.z * 2.6);
        var floor = Math.max(PF.height(w.pos.x, w.pos.z), PF.height(nose.x, nose.z), PF.height(w.pos.x - fwd.x * 2.4, w.pos.z - fwd.z * 2.4)) + r2;
        var hitFloor = false;
        if (w.pos.y < floor) { var pen = floor - w.pos.y; w.pos.y = floor; if (w.vel.y < 0) { if (w.vel.y < -3) w.bump = Math.max(w.bump, -w.vel.y / 8); w.vel.y = 0; } hitFloor = pen > 0.02; }
        tmp.copy(w.pos); var before = tmp.clone();
        if (pushOutSolids(w.pos, 1.4)) { var push = before.sub(w.pos).length(); if (w.speed > 4) w.bump = Math.max(w.bump, w.speed / 14); w.vel.multiplyScalar(0.6); }
        tmp.copy(w.pos).addScaledVector(fwd, 2.4); before.copy(tmp); if (pushOutSolids(tmp, 0.9)) { w.pos.add(tmp.sub(before)); w.vel.multiplyScalar(0.7); }
        // keep inside the map
        var dO = Math.hypot(w.pos.x, w.pos.z); if (dO > PF.LIMIT) { w.pos.x *= PF.LIMIT / dO; w.pos.z *= PF.LIMIT / dO; w.vel.multiplyScalar(0.5); io.edge = true; }
        w.speed = w.vel.length();
        // bank into turns, rock on the swell when surfaced
        var yawRate = (w._py == null ? 0 : PF.angDiff(w.yaw, w._py) / Math.max(dt, 1e-4)); w._py = w.yaw;
        var wantRoll = -U.clamp(yawRate * 0.35 + mv.x * 0.18, -0.45, 0.45);
        var swayP = 0, swayR = 0;
        if (w.surfaced) { var hf = PF.waveH(w.pos.x + fwd.x * 2.5, w.pos.z + fwd.z * 2.5, io.t), hb = PF.waveH(w.pos.x - fwd.x * 2.5, w.pos.z - fwd.z * 2.5, io.t), hr = PF.waveH(w.pos.x + right.x * 1.5, w.pos.z + right.z * 1.5, io.t), hl = PF.waveH(w.pos.x - right.x * 1.5, w.pos.z - right.z * 1.5, io.t); swayP = -(hf - hb) / 5; swayR = (hr - hl) / 3; }
        w.roll = K.damp(w.roll, wantRoll + swayR, 2.5, dt);
        g.rotation.set(w.pitch + swayP, w.yaw, w.roll, 'YXZ');
        // props
        var spin = (mv.y * 22 + (boost ? 10 : 0)) * power; mainProps.forEach(function (p, j) { p.rotation.z += (spin + 0.6) * (j ? -1 : 1) * dt; }); var gl = Math.min(1, w.throttle * (boost ? 1.2 : 0.75)) * power; mdl.glows.forEach(function (q) { q.ring.opacity = K.damp(q.ring.opacity, 0.25 + gl * 0.75, 6, dt); q.sp.opacity = K.damp(q.sp.opacity, gl * 0.55, 6, dt); }); sideProps.forEach(function (p, j) { p.rotation.z += (mv.x * (j ? -1 : 1) * 18 + up * 10 + spin * 0.4) * dt; });
        w.throttle = Math.min(1, Math.abs(mv.y) + Math.abs(mv.x) * 0.5 + Math.abs(up) * 0.5) * (boost ? 1.4 : 1);
        // battery: thrust and lamps drain, the solar skin trickles it back at the surface by day
        var drain = (0.0016 + w.throttle * 0.004 * (boost ? 1.8 : 1) + (w.lamps && spot.intensity > 0 ? 0.0008 : 0)) / st.battery;
        if (piloted || w.throttle > 0) w.battery = Math.max(0, w.battery - drain * dt);
        if (w.surfaced) w.battery = Math.min(1, w.battery + dt * 0.004 * (1 - PF.env.night) / st.battery);
        // hull: the deeper past the rating, the faster it gives
        w.overDepth = Math.max(0, w.depth - st.depth);
        if (w.overDepth > 0) w.hull = Math.max(0, w.hull - dt * (0.012 + w.overDepth * 0.0012));
        if (w.bump > 0.25) { w.hull = Math.max(0, w.hull - w.bump * 0.03); }
        // lamps come on by themselves in the dark
        var dark = U.clamp((w.depth - 18) / 30, 0, 1) + PF.env.night; dark = U.clamp(dark, 0, 1);
        var lampOn = w.lamps && (w.lampAuto ? dark > 0.05 : true);
        var li = lampOn ? (w.lampAuto ? Math.max(0.35, dark) : 1) * st.lamp : 0;
        spot.intensity = K.damp(spot.intensity, li * 9, 5, dt); fill.intensity = K.damp(fill.intensity, li * 1.2, 5, dt);
        spot.distance = 70 + st.lamp * 50;
        var vol = PF.volume; if (vol && io.piloted !== false) { g.updateMatrixWorld(); lampP.setFromMatrixPosition(spot.matrixWorld); lampT.setFromMatrixPosition(spot.target.matrixWorld).sub(lampP).normalize(); vol.u.uLp.value.copy(lampP); vol.u.uLd.value.copy(lampT); vol.u.uLc.value.set(0.885, 0.965); vol.u.uLk.value = spot.intensity / 9 * (w.depth > 2 ? 1 : 0); }
        PF.env.lampBoost = spot.intensity / 9;
        return { boost: boost, hitFloor: hitFloor };
      },
      reset: function (x, y, z, yaw) { w.pos.set(x, y, z); w.vel.set(0, 0, 0); w.yaw = yaw || 0; w.pitch = 0; w.roll = 0; }
    };
    return w;
  };

  /* ================================================================ the diver */
  PF.Diver = function (scene) {
    var g = new THREE.Group(); scene.add(g);
    var fig = PF.Models.diver(), root = new THREE.Group(); root.position.y = 0.96; g.add(root); fig.root.position.y = -0.96; root.add(fig.root);
    // on land the figure plays shared motion clips; in the water it uses its own scuba kick
    var mixer = new THREE.AnimationMixer(fig.root), acts = {}, cur = null, swimW = 0, MO = K.Motion;
    ['idle-subtle', 'walk', 'jog', 'jump-air', 'swim-idle', 'climbup-1m-rm', 'interact'].forEach(function (n) { try { var a = mixer.clipAction(MO.retarget('human', n, fig.root)); a.enabled = true; a.setEffectiveWeight(0); a.play(); acts[n] = a; } catch (e) { console.warn('[pf] clip ' + n, e.message); } });
    function play(name, dt, rate) { Object.keys(acts).forEach(function (n) { var a = acts[n]; a.setEffectiveWeight(K.damp(a.getEffectiveWeight(), n === name ? 1 : 0, 9, dt)); }); if (acts[name]) acts[name].timeScale = rate || 1; cur = name; }
    var head = fig.bones.head;
    var light = new THREE.SpotLight(0xfff0d8, 0, 30, 0.5, 0.6, 1.5); var lt = new THREE.Object3D(), la = new THREE.Object3D(); la.position.set(0.1, 0.15, 0.1); lt.position.set(0, -0.3, 4); head.add(la); head.add(lt);
    // the lamp itself lives in the scene, not on the head: hiding the diver must not change the number of lights (that rebuilds every shader)
    scene.add(light); scene.add(light.target);

    var d = {
      group: g, pos: g.position, vel: new V3(), yaw: 0, body: 0, mode: 'swim', o2: 1, hp: 1, onGround: false, depth: 0, climbing: 0, visible: false, kick: 0, noisy: false,
      update: function (dt, io) {
        var inp = io.input, st = io.stats, ctl = !inp.suspended && io.active;
        var mv = ctl ? inp.move() : { x: 0, y: 0 }, upk = ctl ? (inp.down('Space') ? 1 : 0) - (inp.down('KeyC') || inp.down('ControlLeft') ? 1 : 0) : 0;
        var sprint = ctl && (inp.down('ShiftLeft') || inp.down('ShiftRight'));
        var wave = PF.waveH(d.pos.x, d.pos.z, io.t), ground = PF.groundAt(d.pos.x, d.pos.z, d.pos.y);
        var inWater = d.pos.y < wave - 0.2 && ground < wave - 0.9;
        d.depth = Math.max(0, wave - d.pos.y - 1.5);
        var cy = io.camYaw, cp = io.camPitch - 0.15;
        if (d.climbing > 0) {   // pulled up onto a deck
          d.climbing -= dt; d.pos.lerp(d.climbTo, 1 - Math.exp(-dt * 8)); if (d.climbing <= 0) { d.pos.copy(d.climbTo); d.mode = 'walk'; d.vel.set(0, 0, 0); }
        } else if (inWater) {
          var fresh = d.mode !== 'swim'; d.mode = 'swim';
          // water is thick: a fall is braked over a metre or two and carries you under, and the body then rises again
          if (fresh) { d.dive = Math.max(0, -d.vel.y); if (d.onWater) d.onWater('in', d.dive); d.vel.multiplyScalar(0.5); }
          d.dive = K.damp(d.dive || 0, 0, 1.5, dt);
          var spd = st.swim * (sprint ? 1.6 : 1), near = U.clamp(1 - (wave - d.pos.y) / 5, 0, 1);
          fwd.set(-Math.sin(cy) * Math.cos(cp), -Math.sin(cp), -Math.cos(cy) * Math.cos(cp)); right.set(Math.cos(cy), 0, -Math.sin(cy));
          tmp.set(0, 0, 0).addScaledVector(fwd, mv.y * spd).addScaledVector(right, mv.x * spd * 0.8); tmp.y += upk * spd * 0.7;
          // each kick pushes and the body glides between kicks: quick to start, slow to stop, faster on the beat of the fins
          var want = tmp.lengthSq() > 0.1; if (want) tmp.multiplyScalar(1 + Math.sin(d.kick * 2) * 0.10);
          d.vel.lerp(tmp, 1 - Math.exp(-dt * (want ? 2.6 : 0.95))); if (!want) d.vel.y *= Math.exp(-dt * 1.3);
          // the swell carries a swimmer round in slow circles, less and less with depth, and lungs full of air lift near the top
          var gx = (PF.waveH(d.pos.x + 1.5, d.pos.z, io.t) - PF.waveH(d.pos.x - 1.5, d.pos.z, io.t)) / 3, gz = (PF.waveH(d.pos.x, d.pos.z + 1.5, io.t) - PF.waveH(d.pos.x, d.pos.z - 1.5, io.t)) / 3;
          d.pos.x -= U.clamp(gx, -0.5, 0.5) * near * 1.6 * dt; d.pos.z -= U.clamp(gz, -0.5, 0.5) * near * 1.6 * dt; if (d._wv != null && near > 0) d.pos.y += U.clamp(wave - d._wv, -0.2, 0.2) * near * 0.8; d._wv = wave;
          if (!want && upk === 0) d.pos.y += dt * (near > 0 ? 0.25 + near * 0.35 : -0.02);
          if (d.pos.y > wave - 1.3 && Math.hypot(d.vel.x, d.vel.z) > 0.6) { d._st = (d._st || 0) + dt * (sprint ? 2.4 : 1.6); if (d._st > 1) { d._st = 0; if (d.onWater) d.onWater('stroke', sprint ? 1 : 0.5); } }
          d.pos.addScaledVector(d.vel, dt);
          var top = wave - 0.75; if (d.pos.y > top) { d.pos.y = K.damp(d.pos.y, top, 5, dt); if (d.vel.y > 0) d.vel.y = 0; }
          if (d.pos.y < ground + 0.35) d.pos.y = ground + 0.35;
          var moving = tmp.lengthSq() > 0.1;
          if (moving) d.yaw = K.dampAngle(d.yaw, Math.atan2(d.vel.x, d.vel.z), 5, dt);
          var hv = Math.hypot(d.vel.x, d.vel.z), pitchT = moving ? Math.atan2(-d.vel.y, Math.max(hv, 0.3)) * 0.9 + 1.35 : 0.2;
          d.body = K.damp(d.body, U.clamp(pitchT, -0.2, 2.4), 4, dt);
          d.kick += dt * (moving ? (sprint ? 9 : 6) : 1.6);
          d.onGround = false;
          // climb out onto a deck: surface next to it and press Space
          d.canClimb = null;
          if (d.pos.y > wave - 1.4) {
            for (var i = 0; i < 8; i++) { var a = d.yaw + (i - 3.5) * 0.25; tmp2.set(d.pos.x + Math.sin(a) * 1.4, 0, d.pos.z + Math.cos(a) * 1.4); var gh = PF.groundAt(tmp2.x, tmp2.z, wave + 4); if (gh > wave - 0.3 && gh < wave + 4.2) { d.canClimb = new V3(tmp2.x, gh, tmp2.z); break; } }
            if (d.canClimb && ctl && inp.hit('Space')) { d.climbing = 0.5; d.climbTo = d.canClimb; d.canClimb = null; }
          }
        } else {
          if (d.mode === 'swim' && d.onWater) d.onWater('out', 1); d.mode = 'walk'; d.canClimb = null; d._wv = null;
          fwd.set(-Math.sin(cy), 0, -Math.cos(cy)); right.set(Math.cos(cy), 0, -Math.sin(cy));
          var wade = U.clamp((wave - d.pos.y) / 0.95, 0, 1), ws = (sprint ? 5.2 : 2.6) * (1 - 0.52 * wade);   // the deeper you stand, the harder it is to push through
          tmp.set(0, 0, 0).addScaledVector(fwd, mv.y * ws).addScaledVector(right, mv.x * ws);
          d.vel.x = K.damp(d.vel.x, tmp.x, 10, dt); d.vel.z = K.damp(d.vel.z, tmp.z, 10, dt);
          d.vel.y -= 18 * dt;
          if (d.onGround && ctl && inp.hit('Space')) { d.vel.y = 5.8; d.onGround = false; }
          var ox = d.pos.x, oz = d.pos.z;
          d.pos.addScaledVector(d.vel, dt);
          var gnew = PF.groundAt(d.pos.x, d.pos.z, d.pos.y + 0.3);
          // don't walk up cliffs
          if (gnew > ground + 0.9 && d.onGround) { d.pos.x = ox; d.pos.z = oz; gnew = ground; }
          if (d.pos.y <= gnew) { d.pos.y = gnew; d.vel.y = Math.max(0, d.vel.y); d.onGround = true; } else d.onGround = d.pos.y - gnew < 0.05;
          var hs = Math.hypot(d.vel.x, d.vel.z);
          if (hs > 0.3) d.yaw = K.dampAngle(d.yaw, Math.atan2(d.vel.x, d.vel.z), 10, dt);
          d.body = K.damp(d.body, 0, 8, dt);
          d.kick += dt * hs * 2.2;
          if (wade > 0.04 && d.onGround && hs > 0.4) { d._st = (d._st || 0) + dt * hs * 0.75; if (d._st > 1) { d._st = 0; if (d.onWater) d.onWater('step', Math.min(1, hs / 4) * (0.4 + wade)); } }
        }
        pushOutSolids(tmp.copy(d.pos).setY(d.pos.y + 0.9), 0.4) && d.pos.set(tmp.x, tmp.y - 0.9, tmp.z);
        var dO = Math.hypot(d.pos.x, d.pos.z); if (dO > PF.LIMIT) { d.pos.x *= PF.LIMIT / dO; d.pos.z *= PF.LIMIT / dO; }
        // breath
        var headUnder = d.pos.y + (d.mode === 'swim' ? 0.4 : 1.6) < wave - 0.1;
        if (headUnder) d.o2 = Math.max(0, d.o2 - dt / st.o2 * (sprint ? 1.5 : 1)); else d.o2 = Math.min(1, d.o2 + dt * 0.25);
        if (d.o2 <= 0) d.hp = Math.max(0, d.hp - dt * 0.12); else if (!headUnder) d.hp = Math.min(1, d.hp + dt * 0.05);
        if (d.depth > st.diveDepth) d.hp = Math.max(0, d.hp - dt * 0.04 * (1 + (d.depth - st.diveDepth) / 10));
        d.noisy = sprint;
        // pose
        var swim = d.mode === 'swim', moving2 = d.vel.length(), ride = d.riding ? 1 : 0;
        g.rotation.set(0, d.yaw, 0); d.roll = K.damp(d.roll || 0, swim ? U.clamp(-PF.angDiff(d.yaw, d._y == null ? d.yaw : d._y) / Math.max(dt, 1e-3) * 0.3, -0.6, 0.6) : 0, 4, dt); d._y = d.yaw;
        root.rotation.set(d.body, 0, 0); fig.root.rotation.y = 0; root.rotation.order = 'YXZ'; root.rotation.z = d.roll; root.position.y = swim ? 0.62 : 0.96;
        var hs2 = Math.hypot(d.vel.x, d.vel.z), go = swim && (moving2 > 0.5 || d.body > 0.8 || ride) ? 1 : 0; swimW = K.damp(swimW, go, 6, dt); d.reach = K.damp(d.reach || 0, ride, 6, dt);
        if (swim) play('swim-idle', dt, 0.8); else if (d.climbing > 0) play('climbup-1m-rm', dt, 1.6); else if (!d.onGround && d.vel.y < -1.5 || d.vel.y > 1) play('jump-air', dt); else if (hs2 > 3.4) play('jog', dt, hs2 / 4.0); else if (hs2 > 0.25) play('walk', dt, hs2 / 1.55); else play('idle-subtle', dt);
        mixer.update(dt); fig.kick(d.kick, ride ? 0.35 : U.clamp(0.35 + moving2 * 0.28, 0.4, 1.15), swimW, U.clamp(d.body, 0, 1.5) * 0.75, d.reach);
        fig.fins.forEach(function (f) { f.visible = swim || d.pos.y < wave - 0.3; }); d.fig = fig;
        if (PF.volume && io.active) { head.updateMatrixWorld(); PF.volume.u.uLp.value.setFromMatrixPosition(la.matrixWorld); PF.volume.u.uLd.value.setFromMatrixPosition(lt.matrixWorld).sub(PF.volume.u.uLp.value).normalize(); PF.volume.u.uLc.value.set(0.87, 0.97); PF.volume.u.uLk.value = light.intensity / 3.5 * 0.5; }
        // head lamp in the dark
        light.position.setFromMatrixPosition(la.matrixWorld); light.target.position.setFromMatrixPosition(lt.matrixWorld); var dark = U.clamp((d.depth - 15) / 25, 0, 1) + PF.env.night; light.intensity = K.damp(light.intensity, swim && dark > 0.1 ? 3.5 : 0, 4, dt);
        return { inWater: inWater, headUnder: headUnder };
      },
      place: function (x, y, z, yaw) { d.pos.set(x, y, z); d.vel.set(0, 0, 0); d.yaw = yaw || 0; d.climbing = 0; },
      show: function (on) { g.visible = on; if (!on) light.intensity = 0; d.visible = on; }
    };
    d.show(false);
    return d;
  };
})();
