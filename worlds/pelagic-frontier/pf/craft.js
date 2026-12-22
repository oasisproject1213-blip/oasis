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
    // hull: a lathe teardrop, warm white over graphite with an orange belt
    var pts = []; for (var k = 0; k <= 24; k++) { var t = k / 24, rad = Math.pow(Math.sin(t * PI), 0.62) * 1.12 * (t < 0.5 ? 1 : 1 - (t - 0.5) * 0.55); pts.push(new THREE.Vector2(Math.max(rad, 0.05), (t - 0.5) * 6.0)); }
    var hull = new THREE.LatheGeometry(pts, 48); hull.rotateX(PI / 2); hull.rotateY(PI); hull = hull.toNonIndexed();
    var hp = hull.attributes.position, hc = [], he = [], C = new THREE.Color();
    for (var i = 0; i < hp.count; i++) { var y = hp.getY(i), z = hp.getZ(i); C.set(y < -0.45 ? 0x2c343e : Math.abs(z + 0.4) < 0.25 && y > -0.45 ? 0xe8742a : 0xefebe2); if (z > 2.3) C.set(0x2c343e); hc.push(C.r, C.g, C.b); he.push(0); }
    hull.setAttribute('color', new THREE.Float32BufferAttribute(hc, 3)); hull.setAttribute('emissive', new THREE.Float32BufferAttribute(he, 1)); hull.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(hp.count * 2), 2));
    var parts = [{ geo: hull }];
    function P(geo, col, em) { parts.push({ geo: geo, color: col, emissive: em || 0 }); }
    // canopy frame + seats
    P(X(new THREE.TorusGeometry(0.98, 0.07, 8, 28), 0, 0.12, 1.75), 0x2c343e);
    P(X(new THREE.BoxGeometry(0.5, 0.6, 0.5), -0.32, -0.15, 1.9), 0x3a3a3a); P(X(new THREE.BoxGeometry(0.5, 0.6, 0.5), 0.32, -0.15, 1.9), 0x3a3a3a);
    P(X(new THREE.SphereGeometry(0.17, 10, 8), 0.32, 0.38, 2.0), 0xd8a070);   // the pilot
    P(X(new THREE.BoxGeometry(1.1, 0.25, 0.3), 0, -0.25, 2.55), 0x20262c);
    P(X(new THREE.BoxGeometry(0.9, 0.12, 0.05), 0, -0.05, 2.45), 0x6ff0e0, 1.2);   // dash
    // side thruster pods
    [-1, 1].forEach(function (sd) {
      P(X(new THREE.BoxGeometry(0.9, 0.18, 0.8), sd * 1.15, -0.25, -0.3), 0xefebe2);
      P(X(new THREE.CylinderGeometry(0.42, 0.42, 1.5, 18).rotateX(PI / 2), sd * 1.75, -0.25, -0.3), 0xe8742a);
      P(X(new THREE.CylinderGeometry(0.3, 0.3, 1.52, 18, 1, true).rotateX(PI / 2), sd * 1.75, -0.25, -0.3), 0x1a1e22);
      P(X(new THREE.SphereGeometry(0.16, 10, 8), sd * 1.75, -0.25, 0.48), 0xfff4d8, 2.5);   // pod lamps
      P(X(new THREE.SphereGeometry(0.07, 6, 5), sd * 2.18, -0.05, -0.3), sd < 0 ? 0xff3a2a : 0x3aff6a, 2.5);  // nav lights
    });
    // tail: shroud ring, fins
    P(X(new THREE.TorusGeometry(0.62, 0.09, 8, 24), 0, 0, -2.95), 0xe8742a);
    P(X(new THREE.BoxGeometry(0.08, 1.4, 0.9), 0, 0.55, -2.55), 0xefebe2); P(X(new THREE.BoxGeometry(1.9, 0.08, 0.8), 0, 0, -2.5), 0xefebe2);
    P(X(new THREE.BoxGeometry(0.1, 0.5, 0.1), 0, 1.08, 0.3), 0x2c343e); P(X(new THREE.SphereGeometry(0.09, 8, 6), 0, 1.35, 0.3), 0xffb050, 2.5);   // mast + beacon
    P(X(new THREE.BoxGeometry(0.9, 0.12, 1.6), 0, 1.0, -0.6), 0xd8d4ca);    // deck hatch
    var body = new THREE.Mesh(K.merge(parts), PF.mat({ merged: true, roughness: 0.36, metalness: 0.2, glow: 3, env: 1.2, tri: { t: 'panel', s: 1.6, k: 0.9, g: 1.12, local: true } }));
    var src = hull.attributes.color.array, dst = body.geometry.attributes.color.array; for (i = 0; i < src.length; i++) dst[i] = src[i];
    body.castShadow = true; model.add(body);
    var glass = new THREE.Mesh(new THREE.SphereGeometry(0.98, 28, 18, 0, PI * 2, 0, PI * 0.62).rotateX(PI / 2.3), PF.mat({ color: 0xbfe8ff, roughness: 0.02, metalness: 0.6, transparent: true, opacity: 0.32, depthWrite: false, env: 2 }));
    glass.position.set(0, 0.12, 1.85); glass.renderOrder = 6; model.add(glass);
    // propellers
    function prop(n, rad) { var it = []; for (var b = 0; b < n; b++) it.push({ geo: X(new THREE.BoxGeometry(0.12, rad, 0.03), 0, rad / 2, 0, 0.35, 0, b / n * PI * 2), color: 0x9aa0a6 }); it.push({ geo: new THREE.SphereGeometry(0.1, 8, 6), color: 0x2c343e }); return new THREE.Mesh(K.merge(it), PF.mat({ merged: true, metalness: 0.7, roughness: 0.3 })); }
    var mainProp = prop(5, 0.52); mainProp.position.set(0, 0, -2.95); model.add(mainProp);
    var sideProps = [-1, 1].map(function (sd) { var pr = prop(4, 0.27); pr.position.set(sd * 1.75, -0.25, -1.0); model.add(pr); return pr; });
    // lamps: one spot for the beam, a soft fill around the hull
    var spot = new THREE.SpotLight(0xfff0d8, 0, 110, 0.48, 0.55, 1.4); spot.position.set(0, -0.2, 2.6); spot.target.position.set(0, -2.2, 22); model.add(spot); model.add(spot.target);
    var fill = new THREE.PointLight(0xbfe8ff, 0, 14, 2); fill.position.set(0, 1.2, 0); model.add(fill);
    // a faint visible cone for the beam in murky water
    var cone = new THREE.Mesh(new THREE.ConeGeometry(4.6, 26, 24, 1, true).translate(0, -13, 0).rotateX(-PI / 2 + 0.08), new THREE.ShaderMaterial({
      uniforms: { uK: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying float vZ; varying vec3 vN, vV; void main(){ vZ = position.z; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uK; varying float vZ; varying vec3 vN, vV; void main(){ float e = pow(abs(dot(vN, vV)), 1.5); float a = e * smoothstep(26.0, 2.0, vZ) * smoothstep(0.0, 2.5, vZ) * uK * 0.09; gl_FragColor = vec4(vec3(1.0, 0.95, 0.85) * a, 1.0); }'
    }));
    cone.position.set(0, -0.2, 2.6); cone.renderOrder = 7; model.add(cone);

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
        var spin = (mv.y * 22 + (boost ? 10 : 0)) * power; mainProp.rotation.z += spin * dt; sideProps.forEach(function (p, j) { p.rotation.z += (mv.x * (j ? -1 : 1) * 18 + up * 10 + spin * 0.4) * dt; });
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
        spot.distance = 70 + st.lamp * 50; cone.material.uniforms.uK.value = spot.intensity / 9 * (w.depth > 2 ? 1 : 0);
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
    var suit = PF.mat({ color: 0x1f3a44, roughness: 0.55, tri: { t: 'skin', s: 0.35, k: 0.8, local: true } }), trim = PF.mat({ color: 0xe8742a, roughness: 0.5 }), skin = PF.mat({ color: 0xc89a7a, roughness: 0.7 }), dark = PF.mat({ color: 0x15191c, roughness: 0.4 });
    function part(geo, mat, x, y, z, parent) { var m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; (parent || g).add(m); return m; }
    var root = new THREE.Group(); g.add(root); root.position.y = 0.95;   // hips
    var hood = PF.mat({ color: 0x182a32, roughness: 0.6 });
    part(new THREE.SphereGeometry(0.17, 12, 10).scale(1.05, 0.7, 0.8), suit, 0, 0.0, 0, root);   // pelvis
    var torso = part(new THREE.CylinderGeometry(0.19, 0.16, 0.5, 14).scale(1, 1, 0.72), suit, 0, 0.3, 0, root);
    part(new THREE.SphereGeometry(0.2, 14, 10).scale(1.08, 0.62, 0.78), suit, 0, 0.27, 0, torso);   // chest
    part(new THREE.CylinderGeometry(0.205, 0.2, 0.2, 14, 1, true).scale(1, 1, 0.76), trim, 0, 0.06, 0, torso);   // dive vest
    part(new THREE.BoxGeometry(0.05, 0.36, 0.02), trim, 0.09, 0.12, 0.15, torso); part(new THREE.BoxGeometry(0.05, 0.36, 0.02), trim, -0.09, 0.12, 0.15, torso);
    part(new THREE.CylinderGeometry(0.07, 0.08, 0.08, 10), hood, 0, 0.4, 0, torso);   // neck
    var head = part(new THREE.SphereGeometry(0.125, 16, 12).scale(0.95, 1.05, 1), hood, 0, 0.53, 0.0, torso);
    part(new THREE.SphereGeometry(0.1, 12, 10).scale(1, 0.95, 0.6), skin, 0, -0.03, 0.065, head);   // face
    var mask = part(new THREE.SphereGeometry(0.105, 14, 10, 0, PI * 2, 0, PI * 0.5).rotateX(PI / 2), PF.mat({ color: 0x9fe8f4, roughness: 0.05, metalness: 0.7, emissive: 0x0a2a30 }), 0, 0.015, 0.085, head); mask.scale.set(1.08, 0.7, 0.75);
    part(new THREE.TorusGeometry(0.1, 0.012, 6, 18).scale(1.08, 0.7, 1), trim, 0, 0.015, 0.11, head);
    part(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 6), dark, 0.03, -0.09, 0.12, head).rotation.z = 0.6;   // regulator
    var tank = part(new THREE.CylinderGeometry(0.1, 0.1, 0.56, 14), PF.mat({ color: 0xe8c03a, roughness: 0.3, metalness: 0.45 }), 0, 0.12, -0.21, torso);
    part(new THREE.SphereGeometry(0.1, 12, 8, 0, PI * 2, 0, PI / 2), PF.mat({ color: 0xe8c03a, roughness: 0.3, metalness: 0.45 }), 0, 0.28, 0, tank);
    part(new THREE.CylinderGeometry(0.035, 0.035, 0.08, 8), dark, 0, 0.36, 0, tank);
    var lamp = part(new THREE.CylinderGeometry(0.025, 0.03, 0.08, 8).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff4d8 }), 0.11, 0.06, 0.06, head);
    function limb(len, rad, mat, parent, x, y, z, endGeo, endMat) {
      var pv = new THREE.Group(); pv.position.set(x, y, z); parent.add(pv);
      part(new THREE.SphereGeometry(rad * 1.05, 10, 8), mat, 0, 0, 0, pv);
      part(new THREE.CylinderGeometry(rad, rad * 0.78, len, 10), mat, 0, -len / 2, 0, pv);
      part(new THREE.SphereGeometry(rad * 0.82, 10, 8), mat, 0, -len, 0, pv);
      if (endGeo) part(endGeo, endMat || mat, 0, -len - 0.04, 0, pv);
      return pv;
    }
    var armL = limb(0.56, 0.05, suit, torso, -0.24, 0.3, 0, new THREE.SphereGeometry(0.048, 8, 6).scale(0.9, 1.3, 0.7), dark), armR = limb(0.56, 0.05, suit, torso, 0.24, 0.3, 0, new THREE.SphereGeometry(0.048, 8, 6).scale(0.9, 1.3, 0.7), dark);
    var legL = limb(0.82, 0.075, suit, root, -0.1, 0, 0), legR = limb(0.82, 0.075, suit, root, 0.1, 0, 0);
    var finG = new THREE.CylinderGeometry(0.11, 0.07, 0.56, 8, 1).scale(1, 1, 0.2); finG.rotateX(PI / 2); finG.translate(0, 0, 0.2);
    var finL = part(finG, trim, 0, -0.87, 0.04, legL), finR = part(finG, trim, 0, -0.87, 0.04, legR);
    part(new THREE.BoxGeometry(0.11, 0.07, 0.22), dark, 0, -0.86, 0.04, legL); part(new THREE.BoxGeometry(0.11, 0.07, 0.22), dark, 0, -0.86, 0.04, legR);
    var light = new THREE.SpotLight(0xfff0d8, 0, 30, 0.5, 0.6, 1.5); light.position.set(0, 0, 0.1); head.add(light); var lt = new THREE.Object3D(); lt.position.set(0, -0.3, 4); head.add(lt); light.target = lt;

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
          d.mode = 'swim';
          var spd = st.swim * (sprint ? 1.6 : 1);
          fwd.set(-Math.sin(cy) * Math.cos(cp), -Math.sin(cp), -Math.cos(cy) * Math.cos(cp)); right.set(Math.cos(cy), 0, -Math.sin(cy));
          tmp.set(0, 0, 0).addScaledVector(fwd, mv.y * spd).addScaledVector(right, mv.x * spd * 0.8); tmp.y += upk * spd * 0.7;
          d.vel.lerp(tmp, 1 - Math.exp(-dt * 2.2));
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
          d.mode = 'walk'; d.canClimb = null;
          fwd.set(-Math.sin(cy), 0, -Math.cos(cy)); right.set(Math.cos(cy), 0, -Math.sin(cy));
          var ws = (sprint ? 5.2 : 2.6) * (d.pos.y < wave ? 0.6 : 1);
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
        g.rotation.set(0, d.yaw, 0); root.rotation.x = d.body;
        root.position.y = d.mode === 'swim' ? 0.55 : 0.95;
        var k = Math.sin(d.kick), swim = d.mode === 'swim';
        legL.rotation.x = swim ? k * 0.45 : k * 0.6; legR.rotation.x = swim ? -k * 0.45 : -k * 0.6;
        armL.rotation.x = swim ? 0.25 + Math.sin(d.kick * 0.5) * 0.08 : -k * 0.5; armR.rotation.x = swim ? 0.25 - Math.sin(d.kick * 0.5) * 0.08 : k * 0.5;
        armL.rotation.z = swim ? 0.2 : 0.08; armR.rotation.z = swim ? -0.2 : -0.08;
        finL.visible = finR.visible = swim || d.pos.y < wave;
        head.rotation.x = swim ? -d.body * 0.55 : 0;
        // head lamp in the dark
        var dark = U.clamp((d.depth - 15) / 25, 0, 1) + PF.env.night; light.intensity = K.damp(light.intensity, swim && dark > 0.1 ? 3.5 : 0, 4, dt);
        return { inWater: inWater, headUnder: headUnder };
      },
      place: function (x, y, z, yaw) { d.pos.set(x, y, z); d.vel.set(0, 0, 0); d.yaw = yaw || 0; d.climbing = 0; },
      show: function (on) { g.visible = on; d.visible = on; }
    };
    d.show(false);
    return d;
  };
})();
