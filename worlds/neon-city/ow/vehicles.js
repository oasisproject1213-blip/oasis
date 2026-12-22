/* =====================================================================================
   NEON CITY · vehicles
   - NC.makeCar(style, paint, neon): procedural car models from extruded side profiles,
     merged so a whole car is 3-4 draw calls. Styles: coupe, sedan, taxi, van, truck, muscle.
   - NC.PlayerCar: the VANTA-7. Arcade physics with real weight: throttle curve, speed-sensitive
     steering, lateral grip that lets go under the handbrake (drift), nitro, curbs, crashes.
     Two cameras (chase / cockpit with a holographic dash). C switches, mouse looks around.
   - NC.Traffic: AI cars on a lane graph. They obey the traffic lights, keep their distance,
     brake for pedestrians and for you, honk when you block them, and get shoved when hit.
   EXPAND: add a style to PROFILES; add a drivable car by calling NC.PlayerCar with other stats.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, NC = window.NC, C = NC.C;

  /* ---------- environment map for glossy paint: a tiny neon city in a sphere ---------- */
  NC.makeEnv = function (renderer) {
    var s = new THREE.Scene();
    var m = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vD; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }' +
        'void main(){ float y = vD.y; vec3 c = mix(vec3(0.25,0.05,0.22), vec3(0.01,0.012,0.03), smoothstep(-0.1, 0.6, y)); c = mix(c, vec3(0.01), smoothstep(0.0, -0.4, y));' +
        ' float a = atan(vD.z, vD.x); vec2 g = vec2(a*6.0, y*14.0); vec2 id = floor(g); float r = h(id); if (r > 0.82 && y > -0.05 && y < 0.5) { vec3 nc = r > 0.94 ? vec3(0.2,1.0,1.4) : r > 0.88 ? vec3(1.6,0.3,1.2) : vec3(1.2,0.8,0.5); vec2 f = fract(g); c += nc * step(0.15,f.x)*step(f.x,0.85)*step(0.3,f.y)*step(f.y,0.7) * 2.0; }' +
        ' c += vec3(0.6,0.7,1.0) * pow(max(y,0.0), 12.0) * 0.4; gl_FragColor = linearToOutputTexel(vec4(c, 1.0)); }'
    });
    s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), m));
    var pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(s, 0.02); pm.dispose();
    return rt.texture;
  };

  /* ---------- profiles: side silhouette (x = length, front is -x), belt height, glasshouse ---------- */
  var PROFILES = {
    coupe: { L: 4.6, W: 1.95, body: [[-2.3, 0.28], [-2.33, 0.55], [-1.5, 0.74], [-0.6, 0.86], [1.5, 0.92], [2.3, 0.88], [2.32, 0.36], [1.9, 0.26], [-1.9, 0.26]], glass: [[-0.62, 0.84], [0.05, 1.2], [0.78, 1.18], [1.5, 0.9]], gw: 1.5, wheel: 0.36, wx: 1.45, ride: 0.06 },
    sedan: { L: 4.8, W: 1.9, body: [[-2.4, 0.32], [-2.42, 0.66], [-1.6, 0.86], [-0.85, 0.92], [1.5, 0.95], [2.4, 0.92], [2.42, 0.42], [2.0, 0.3], [-2.0, 0.3]], glass: [[-0.85, 0.9], [-0.15, 1.42], [1.0, 1.42], [1.55, 0.94]], gw: 1.62, wheel: 0.36, wx: 1.5, ride: 0.08 },
    taxi: { L: 4.6, W: 1.9, body: [[-2.3, 0.32], [-2.32, 0.7], [-1.5, 0.9], [-0.8, 0.95], [1.5, 0.98], [2.3, 0.94], [2.32, 0.42], [1.9, 0.3], [-1.9, 0.3]], glass: [[-0.8, 0.93], [-0.1, 1.48], [1.0, 1.48], [1.5, 0.97]], gw: 1.62, wheel: 0.36, wx: 1.45, ride: 0.08, roofSign: true },
    van: { L: 5.0, W: 2.0, body: [[-2.5, 0.35], [-2.52, 1.0], [-1.9, 1.25], [2.5, 1.3], [2.52, 0.42], [2.1, 0.34], [-2.1, 0.34]], glass: [[-1.9, 1.22], [-1.3, 2.05], [2.45, 2.1], [2.45, 1.28]], gw: 1.85, wheel: 0.4, wx: 1.6, ride: 0.1 },
    truck: { L: 6.6, W: 2.3, body: [[-3.3, 0.45], [-3.32, 1.5], [-2.2, 1.6], [-2.2, 2.7], [3.3, 2.8], [3.3, 0.5], [-3.0, 0.45]], glass: [[-3.3, 1.5], [-3.0, 2.4], [-2.25, 2.45], [-2.25, 1.55]], gw: 2.1, wheel: 0.5, wx: 2.2, ride: 0.12 },
    muscle: { L: 4.9, W: 2.0, body: [[-2.45, 0.3], [-2.47, 0.72], [-1.2, 0.84], [-0.4, 0.88], [1.6, 0.9], [2.45, 0.86], [2.47, 0.34], [2.0, 0.28], [-2.0, 0.28]], glass: [[-0.45, 0.86], [0.2, 1.24], [1.0, 1.22], [1.6, 0.9]], gw: 1.55, wheel: 0.38, wx: 1.55, ride: 0.05 }
  };
  NC.PROFILES = PROFILES;
  function extrude(pts, width, bevel) {
    var sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]); sh.closePath();
    var g = new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 3, steps: 1 });
    g.translate(0, 0, -(width - bevel * 2) / 2); g.rotateY(-Math.PI / 2); return g;
  }
  NC.makeCar = function (style, paint, neon, o) {
    o = o || {}; var P = PROFILES[style] || PROFILES.sedan, W = P.W, L = P.L;
    var body = extrude(P.body, W, 0.09); body.translate(0, P.ride, 0);
    var glassPts = P.glass.concat([[P.glass[P.glass.length - 1][0], P.glass[0][1] - 0.02]]);
    var glass = extrude(glassPts, P.gw, 0.05); glass.translate(0, P.ride, 0);
    var nose = -L / 2 - 0.02, tail = L / 2 + 0.02, hy = P.body[1][1] * 0.8 + P.ride;
    var lights = [
      { geo: K.xf(new THREE.BoxGeometry(W * 0.86, 0.06, 0.06), 0, hy, nose), color: 0xdff6ff, emissive: 1 },
      { geo: K.xf(new THREE.BoxGeometry(W * 0.9, 0.07, 0.06), 0, P.body[P.body.length - 4][1] * 0.75 + P.ride, tail), color: 0xff1030, emissive: 1 },
      { geo: K.xf(new THREE.BoxGeometry(0.03, 0.035, L * 0.62), W / 2 + 0.01, P.ride + 0.42, 0), color: neon, emissive: 1 },
      { geo: K.xf(new THREE.BoxGeometry(0.03, 0.035, L * 0.62), -W / 2 - 0.01, P.ride + 0.42, 0), color: neon, emissive: 1 }
    ];
    if (P.roofSign) lights.push({ geo: K.xf(new THREE.BoxGeometry(0.9, 0.22, 0.3), 0, 1.6 + P.ride, 0.4), color: 0xffd34a, emissive: 1 });
    var parts = [{ geo: body, color: paint }];
    // wheels (static for traffic, separate for the player car)
    var wheelG = new THREE.CylinderGeometry(P.wheel, P.wheel, 0.3, 16); wheelG.rotateZ(Math.PI / 2);
    var rimG = new THREE.TorusGeometry(P.wheel * 0.72, 0.025, 4, 18); rimG.rotateY(Math.PI / 2);
    var wpos = [[W / 2 - 0.08, -P.wx], [-W / 2 + 0.08, -P.wx], [W / 2 - 0.08, P.wx], [-W / 2 + 0.08, P.wx]];
    if (!o.wheels) wpos.forEach(function (w) { parts.push({ geo: K.xf(wheelG, w[0], P.wheel, w[1]), color: 0x0a0a0c }); lights.push({ geo: K.xf(rimG, w[0] + Math.sign(w[0]) * 0.16, P.wheel, w[1]), color: neon, emissive: 0.7 }); });
    var gBody = K.merge(parts), gLights = K.merge(lights);
    var grp = new THREE.Group();
    var paintM = o.paintMaterial || new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.75, roughness: 0.3, envMap: o.env || null, envMapIntensity: 1.2 });
    var bm = new THREE.Mesh(gBody, paintM); grp.add(bm);
    var gm = new THREE.Mesh(glass, o.glassMaterial || new THREE.MeshStandardMaterial({ color: 0x05070d, metalness: 1, roughness: 0.06, envMap: o.env || null, envMapIntensity: 1.5 })); grp.add(gm);
    var lm = new THREE.Mesh(gLights, o.lightMaterial || new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: new THREE.Color(2.6, 2.6, 2.6) })); grp.add(lm);
    var wheels = [];
    if (o.wheels) {
      var wm = new THREE.MeshStandardMaterial({ color: 0x0b0b0e, roughness: 0.6, metalness: 0.3 }), rm = new THREE.MeshBasicMaterial({ color: new THREE.Color(neon).multiplyScalar(2.5), toneMapped: false });
      wpos.forEach(function (w) { var pv = new THREE.Group(); pv.position.set(w[0], P.wheel, w[1]); var spin = new THREE.Group(); pv.add(spin); spin.add(new THREE.Mesh(wheelG, wm)); var r = new THREE.Mesh(rimG, rm); r.position.x = Math.sign(w[0]) * 0.16; spin.add(r); grp.add(pv); wheels.push({ pivot: pv, spin: spin, front: w[1] < 0 }); });
    }
    return { group: grp, body: bm, glass: gm, lights: lm, wheels: wheels, P: P, paintMaterial: paintM };
  };

  /* ================================================================ player car */
  NC.PlayerCar = function (scene, env, o) {
    o = o || {};
    var paint = o.paint || 0x101018, neon = o.neon || 0x38f2ff;
    var model = NC.makeCar('coupe', paint, neon, { env: env, wheels: true, paintMaterial: new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04, envMap: env, envMapIntensity: 2.2 }) });
    var root = new THREE.Group(), tilt = new THREE.Group(); root.add(tilt); tilt.add(model.group); scene.add(root);
    // underglow
    var glowM = new THREE.MeshBasicMaterial({ map: K.glowTex(), color: new THREE.Color(neon).multiplyScalar(1.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    var glow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 6), glowM); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.03; root.add(glow);
    // cockpit (only drawn in the cockpit view): dash, wheel, holo display, pillars, roof edge, door cards
    var cockpit = new THREE.Group(); tilt.add(cockpit);
    var dashM = new THREE.MeshStandardMaterial({ color: 0x2a2d38, roughness: 0.5, metalness: 0.3, envMap: env, envMapIntensity: 0.8 });
    var trimM = new THREE.MeshBasicMaterial({ color: new THREE.Color(neon).multiplyScalar(1.6), toneMapped: false });
    var dash = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.07, 0.62), dashM); dash.position.set(0, 0.9, -0.66); dash.rotation.x = 0.06; cockpit.add(dash);
    var lip = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.16, 0.05), dashM); lip.position.set(0, 0.84, -0.36); cockpit.add(lip);
    var trim = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.012, 0.012), trimM); trim.position.set(0, 0.925, -0.37); cockpit.add(trim);
    var hood = trim;
    var binn = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.2), dashM); binn.position.set(-0.36, 0.955, -0.5); cockpit.add(binn);
    var sw = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 8, 32), new THREE.MeshStandardMaterial({ color: 0x101116, roughness: 0.45, metalness: 0.5 }));
    var swPivot = new THREE.Group(); swPivot.position.set(-0.36, 0.95, -0.3); swPivot.rotation.x = -0.32; swPivot.add(sw); cockpit.add(swPivot);
    var spoke = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.025, 0.02), sw.material); sw.add(spoke);
    var swGlow = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.005, 4, 28, Math.PI * 0.5), trimM); swGlow.rotation.z = Math.PI * 0.25; sw.add(swGlow);
    var holoC = document.createElement('canvas'); holoC.width = 512; holoC.height = 192; var hctx = holoC.getContext('2d'), holoT = new THREE.CanvasTexture(holoC);
    var holo = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.158), new THREE.MeshBasicMaterial({ map: holoT, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    holo.position.set(-0.36, 1.035, -0.56); holo.rotation.x = -0.12; cockpit.add(holo);
    [-1, 1].forEach(function (sd) {
      var a = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1.0), dashM); a.position.set(sd * 0.72, 1.16, -0.62); a.rotation.x = 0.62; a.rotation.y = -sd * 0.08; cockpit.add(a);
      var door = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 1.3), dashM); door.position.set(sd * 0.86, 0.8, 0.1); cockpit.add(door);
      var dl = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 1.1), trimM); dl.position.set(sd * 0.83, 0.93, 0.1); cockpit.add(dl);
    });
    var cabinLight = new THREE.PointLight(neon, 1.2, 2.6, 2); cabinLight.position.set(0, 1.0, -0.2); cockpit.add(cabinLight);
    var roofEdge = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.12), dashM); roofEdge.position.set(0, 1.42, -0.2); cockpit.add(roofEdge);
    cockpit.visible = false;

    var car = {
      root: root, model: model, pos: root.position, yaw: 0, vel: new THREE.Vector2(), yawRate: 0, steer: 0, nitro: 1, boosting: false,
      damage: 0, speed: 0, vF: 0, vR: 0, rpm: 0, gear: 1, driving: false, lights: true, cam: 'chase', camYawOff: 0, camPitchOff: 0, lookIdle: 0, drift: 0,
      top: 66, accel: 17, neon: neon, curbY: 0, pitch: 0, roll: 0, bump: 0, crashT: 0
    };
    var engine = K.audio.engine({ base: 34, range: 150, vol: 0.075 });
    var skid = K.audio.loop({ type: 'bandpass', freq: 1400, q: 2, vol: 0.18, bus: 'sfx' });
    var fwd = new THREE.Vector2(), right = new THREE.Vector2(), tmp = new THREE.Vector3(), before = new THREE.Vector3();
    car.forward = function (out) { return (out || new THREE.Vector3()).set(-Math.sin(car.yaw), 0, -Math.cos(car.yaw)); };
    car.place = function (x, z, yaw) { root.position.set(x, NC.groundY(x, z), z); car.yaw = yaw || 0; car.vel.set(0, 0); car.yawRate = 0; };
    car.setPaint = function (hex, neonHex) {
      var col = model.body.geometry.attributes.color, c = new THREE.Color(hex);
      for (var i = 0; i < col.count; i++) col.setXYZ(i, c.r, c.g, c.b);
      col.needsUpdate = true;
      if (neonHex != null) { car.neon = neonHex; glowM.color.set(neonHex).multiplyScalar(1.2); trimM.color.set(neonHex).multiplyScalar(1.6); }
    };

    car.update = function (dt, input, ctx, sfxOn) {
      var drive = car.driving && input && !input.suspended;
      var mv = drive ? input.move() : { x: 0, y: 0 };
      var throttle = Math.max(0, mv.y) + (drive && input.pad.rt ? input.pad.rt : 0), brake = Math.max(0, -mv.y) + (drive && input.pad.lt ? input.pad.lt : 0);
      var hand = drive && (input.down('Space') || input.padDown(0));
      car.boosting = drive && (input.down('ShiftLeft') || input.down('ShiftRight') || input.padDown(1)) && car.nitro > 0.02 && throttle > 0.1;
      fwd.set(-Math.sin(car.yaw), -Math.cos(car.yaw)); right.set(Math.cos(car.yaw), -Math.sin(car.yaw));
      var vF = car.vel.dot(fwd), vR = car.vel.dot(right);
      // engine & brakes
      var top = car.top * (car.boosting ? 1.35 : 1) * (1 - car.damage * 0.3);
      var a = 0;
      if (throttle > 0) a += throttle * car.accel * (car.boosting ? 1.9 : 1) * Math.max(0.12, 1 - Math.pow(Math.max(0, vF) / top, 2));
      if (brake > 0) a -= vF > 0.5 ? brake * 30 : brake * 9 * (vF > -14 ? 1 : 0);
      a -= vF * Math.abs(vF) * 0.0011 + Math.sign(vF) * 0.6 * (throttle > 0 ? 0 : 1);
      if (hand) a -= Math.sign(vF) * 6;
      vF += a * dt; if (Math.abs(vF) < 0.05 && throttle === 0) vF = 0;
      // grip: lateral slip bleeds off fast normally, slowly under the handbrake (drift)
      var grip = hand ? 1.6 : 9.5 - Math.min(4, Math.abs(vF) / 20);
      vR *= Math.exp(-grip * dt);
      // steering: smooth input, less lock at speed
      var sIn = drive ? -mv.x : 0;
      car.steer = K.damp(car.steer, sIn, sIn === 0 ? 6 : 8, dt);
      var lock = 0.62 / (1 + Math.abs(vF) / 22);
      var targetYaw = car.steer * lock * vF / 2.6 * (hand ? 1.5 : 1);
      car.yawRate = K.damp(car.yawRate, targetYaw, hand ? 3 : 10, dt);
      car.yaw += car.yawRate * dt;
      if (hand && Math.abs(vF) > 6) vR += -car.steer * Math.abs(vF) * 0.9 * dt;
      // rebuild velocity in the new heading
      fwd.set(-Math.sin(car.yaw), -Math.cos(car.yaw)); right.set(Math.cos(car.yaw), -Math.sin(car.yaw));
      car.vel.set(fwd.x * vF + right.x * vR, fwd.y * vF + right.y * vR);
      before.copy(root.position);
      root.position.x += car.vel.x * dt; root.position.z += car.vel.y * dt;
      // buildings: two circles along the body
      var impact = 0;
      for (var c = -1; c <= 1; c += 2) {
        tmp.set(root.position.x + fwd.x * 1.35 * c, 0, root.position.z + fwd.y * 1.35 * c);
        var ox = tmp.x, oz = tmp.z, h = NC.collide(tmp, 1.05, 0.5);
        if (h.hit) {
          root.position.x += tmp.x - ox; root.position.z += tmp.z - oz;
          var vn = car.vel.x * h.x + car.vel.y * h.z;
          if (vn < 0) { car.vel.x -= 1.35 * vn * h.x; car.vel.y -= 1.35 * vn * h.z; car.vel.multiplyScalar(0.86); impact = Math.max(impact, -vn); car.yawRate += c * vn * 0.04; }
        }
      }
      if (impact > 5 && car.crashT <= 0) { car.crashT = 0.4; car.damage = Math.min(0.8, car.damage + impact * 0.004); K.audio.thud(Math.min(1.5, impact / 20)); K.audio.noise(0.4, { vol: 0.25, type: 'highpass', freq: 3000 }); if (car.onCrash) car.onCrash(impact); }
      car.crashT -= dt;
      // curbs: lift onto the sidewalk with a jolt
      var gy = NC.groundY(root.position.x, root.position.z);
      if (gy > car.curbY + 0.05 && Math.abs(vF) > 3) { car.bump = 0.12; if (car.onCurb) car.onCurb(); }
      car.curbY = K.damp(car.curbY, gy, 18, dt); root.position.y = car.curbY;
      car.bump = K.damp(car.bump, 0, 7, dt);
      // nitro
      if (car.boosting) { car.nitro = Math.max(0, car.nitro - dt * 0.28); } else car.nitro = Math.min(1, car.nitro + dt * (Math.abs(vF) > 20 ? 0.07 : 0.035));
      // visuals: lean, pitch, wheels
      car.vF = vF; car.vR = vR; car.speed = Math.abs(vF);
      car.roll = K.damp(car.roll, -car.yawRate * vF * 0.0035 + vR * 0.006, 6, dt);
      car.pitch = K.damp(car.pitch, -a * 0.0028 + car.bump, 6, dt);
      root.rotation.y = car.yaw; tilt.rotation.set(car.pitch, 0, car.roll);
      model.wheels.forEach(function (w) { w.spin.rotation.x -= vF * dt / model.P.wheel; if (w.front) w.pivot.rotation.y = car.steer * lock; });
      swPivot.rotation.z = car.steer * 2.4; sw.rotation.z = 0;
      car.drift = Math.abs(vR) > 3 && car.speed > 6 ? Math.min(1, (Math.abs(vR) - 3) / 6) : 0;
      // gears + engine note
      var gears = [0, 12, 24, 37, 50, 64, 99], g = 1; while (g < 6 && car.speed > gears[g]) g++;
      car.gear = vF < -0.5 ? -1 : g; var lo = gears[g - 1], hi = gears[g];
      var rpmT = car.speed < 0.3 ? 0.08 : 0.18 + 0.82 * (car.speed - lo) / (hi - lo);
      car.rpm = K.damp(car.rpm, Math.min(1.05, rpmT + (throttle > 0 && car.speed < 2 ? 0.3 : 0)), 10, dt);
      engine.set(car.rpm, Math.min(1, throttle + (car.boosting ? 0.5 : 0)), sfxOn !== false);
      skid.set(car.drift * (car.driving ? 1 : 0), 1200 + car.speed * 10);
      glowM.opacity = 0.5 + 0.12 * Math.sin(ctx.time * 3);
      return impact;
    };

    /* camera pose for the active view. Returns {pos, look, fov} in world space */
    var camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), chasePos = new THREE.Vector3(), firstChase = true, Q = new THREE.Quaternion(), E = new THREE.Euler();
    car.cameraPose = function (dt, input) {
      var lk = input && !input.suspended ? input.look(dt) : { x: 0, y: 0 };
      if (Math.abs(lk.x) + Math.abs(lk.y) > 0.0005) { car.camYawOff -= lk.x; car.camPitchOff = K.clamp(car.camPitchOff - lk.y, -0.5, 0.6); car.lookIdle = 0; }
      else { car.lookIdle += dt; if (car.lookIdle > 1.4) { car.camYawOff = K.damp(car.camYawOff, 0, 3, dt); car.camPitchOff = K.damp(car.camPitchOff, 0, 3, dt); } }
      var f = car.forward(tmp);
      var fovKick = Math.min(14, car.speed * 0.16) + (car.boosting ? 10 : 0);
      if (car.cam === 'cockpit') {
        cockpit.visible = true; model.glass.visible = false;
        camPos.set(-0.36, 1.17, 0.2); camPos.applyMatrix4(tilt.matrixWorld);
        car.camYawOff = K.clamp(car.camYawOff, -1.9, 1.9);
        E.set(car.pitch + car.camPitchOff * 0.8 - 0.04, car.yaw + car.camYawOff, car.roll, 'YXZ'); Q.setFromEuler(E);
        camLook.set(0, 0, -10).applyQuaternion(Q).add(camPos);
        firstChase = true;
        return { pos: camPos, look: camLook, fov: (OASIS.settings.get('fov') || 75) + fovKick * 0.6 - 4 };
      }
      cockpit.visible = false; model.glass.visible = true;
      var dist = 6.4 + car.speed * 0.035 + (car.boosting ? 0.8 : 0), height = 2.05 + car.camPitchOff * 3;
      // behind the car is +sin/+cos of its yaw (forward is -sin/-cos)
      var target = tmp.set(root.position.x + Math.sin(car.yaw + car.camYawOff) * dist, root.position.y + height, root.position.z + Math.cos(car.yaw + car.camYawOff) * dist);
      if (firstChase) { chasePos.copy(target); firstChase = false; }
      var lam = 7;
      chasePos.x = K.damp(chasePos.x, target.x, lam, dt); chasePos.y = K.damp(chasePos.y, target.y, lam, dt); chasePos.z = K.damp(chasePos.z, target.z, lam, dt);
      // keep the camera out of buildings
      var probe = camPos.copy(chasePos); NC.collide(probe, 0.4); chasePos.x = probe.x; chasePos.z = probe.z;
      var fw = car.forward(new THREE.Vector3());
      camLook.set(root.position.x + fw.x * 3.5, root.position.y + 0.9, root.position.z + fw.z * 3.5);
      return { pos: camPos.copy(chasePos), look: camLook, fov: (OASIS.settings.get('fov') || 75) + fovKick };
    };
    car.updateHolo = function () {
      var g = hctx; g.clearRect(0, 0, 512, 192);
      var c = '#' + new THREE.Color(car.neon).getHexString();
      g.fillStyle = c; g.font = '700 92px "Pixelify Sans", monospace'; g.textAlign = 'left'; g.fillText(String(Math.round(car.speed * 3.6)).padStart(3, ' '), 14, 104);
      g.font = '500 24px "Pixelify Sans", monospace'; g.fillStyle = 'rgba(255,255,255,.7)'; g.fillText('KM/H', 196, 100);
      g.fillText(car.gear < 0 ? 'R' : 'G' + car.gear, 196, 60);
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(14, 132, 300, 10); g.fillStyle = '#ffd36e'; g.fillRect(14, 132, 300 * car.nitro, 10);
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(14, 154, 300, 6); g.fillStyle = car.damage > 0.5 ? '#ff5a7a' : '#7dffb2'; g.fillRect(14, 154, 300 * (1 - car.damage), 6);
      g.fillStyle = 'rgba(255,255,255,.55)'; g.font = '500 18px "Space Grotesk", sans-serif'; g.fillText('NITRO', 324, 143); g.fillText('HULL', 324, 162);
      for (var i = 0; i < 12; i++) { g.fillStyle = i / 12 < car.rpm ? (i > 9 ? '#ff5a7a' : c) : 'rgba(255,255,255,.12)'; g.fillRect(330 + i * 14, 30, 10, 40); }
      holoT.needsUpdate = true;
    };
    car.exitSide = function () {
      var r = new THREE.Vector3(Math.cos(car.yaw), 0, -Math.sin(car.yaw));
      for (var s = -1; s <= 1; s += 2) { var p = root.position.clone().addScaledVector(r, 1.9 * s); var q = p.clone(); NC.collide(q, 0.4); if (q.distanceTo(p) < 0.05) return p; }
      return root.position.clone().addScaledVector(r, -1.9);
    };
    return car;
  };

  /* ================================================================ traffic */
  NC.Traffic = function (scene, env, count) {
    var styles = ['sedan', 'sedan', 'taxi', 'coupe', 'van', 'muscle', 'truck', 'sedan', 'taxi'];
    var paints = [0x1a1c24, 0x2a0f18, 0x0e1a2a, 0xd8d4c8, 0x101010, 0x3a3f48, 0x5a1020, 0x0d2a22, 0xe0b830, 0x24104a];
    var neons = [0x38f2ff, 0xff3fd2, 0x7dffb2, 0xffd36e, 0x9a7dff, 0xff5a3a];
    var shared = { paint: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.3, envMap: env, envMapIntensity: 1.5 }), glass: new THREE.MeshStandardMaterial({ color: 0x05070d, metalness: 1, roughness: 0.08, envMap: env }), light: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: new THREE.Color(2.2, 2.2, 2.2) }) };
    var cars = [], STOP = 10, SEG = C.CELL - STOP * 2, rng = K.rng(424242);
    function node(a, b, out) { return out.set(NC.roadLine(a), 0, NC.roadLine(b)); }
    function pick(a, b, da, db) {
      var opts = [];
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        if (d[0] === -da && d[1] === -db) return;   // no U-turns
        var na = a + d[0], nb = b + d[1]; if (na < 0 || nb < 0 || na > C.N || nb > C.N) return;
        var w = d[0] === da && d[1] === db ? 3 : 1; for (var k = 0; k < w; k++) opts.push(d);
      });
      if (!opts.length) return [-da, -db];
      return opts[Math.floor(rng() * opts.length)];
    }
    for (var i = 0; i < count; i++) {
      var st = styles[i % styles.length];
      var m = NC.makeCar(st, paints[Math.floor(rng() * paints.length)], neons[Math.floor(rng() * neons.length)], { env: env, paintMaterial: shared.paint, glassMaterial: shared.glass, lightMaterial: shared.light });
      scene.add(m.group);
      var a = Math.floor(rng() * (C.N + 1)), b = Math.floor(rng() * (C.N + 1)), d = pick(a, b, 0, 0);
      var c = { m: m, a: a, b: b, da: d[0], db: d[1], s: rng() * SEG, lane: rng() < 0.5 ? 2 : 6, v: 8, cruise: 9 + rng() * 6, turning: false, t: 0, p0: new THREE.Vector3(), p1: new THREE.Vector3(), p2: new THREE.Vector3(), tl: 0, ndir: null,
        pos: m.group.position, yaw: 0, push: new THREE.Vector3(), spin: 0, blocked: 0, honked: 0, r: m.P.L / 2 };
      cars.push(c);
    }
    var A = new THREE.Vector3(), B = new THREE.Vector3(), dir = new THREE.Vector3(), rt = new THREE.Vector3(), rel = new THREE.Vector3(), prev = new THREE.Vector3();
    function placeStraight(c) {
      node(c.a, c.b, A); dir.set(c.da, 0, c.db); rt.set(-dir.z, 0, dir.x);
      c.pos.copy(A).addScaledVector(dir, STOP + c.s).addScaledVector(rt, c.lane);
      c.fwd = c.fwd || new THREE.Vector3(); c.fwd.copy(dir);
    }
    function startTurn(c) {
      var na = c.a + c.da, nb = c.b + c.db, nd = pick(na, nb, c.da, c.db);
      node(na, nb, B); dir.set(c.da, 0, c.db); rt.set(-dir.z, 0, dir.x);
      c.p0.copy(B).addScaledVector(dir, -STOP).addScaledVector(rt, c.lane);
      var d2 = new THREE.Vector3(nd[0], 0, nd[1]), r2 = new THREE.Vector3(-d2.z, 0, d2.x);
      c.p2.copy(B).addScaledVector(d2, STOP).addScaledVector(r2, c.lane);
      if (nd[0] === c.da && nd[1] === c.db) c.p1.copy(c.p0).add(c.p2).multiplyScalar(0.5);
      else if (c.da !== 0) c.p1.set(c.p2.x, 0, c.p0.z); else c.p1.set(c.p0.x, 0, c.p2.z);
      c.turnLen = c.p0.distanceTo(c.p1) + c.p1.distanceTo(c.p2); c.t = 0; c.turning = true; c.ndir = nd; c.na = na; c.nb = nb;
    }
    function bez(c, t, out) { var u = 1 - t; return out.set(u * u * c.p0.x + 2 * u * t * c.p1.x + t * t * c.p2.x, 0, u * u * c.p0.z + 2 * u * t * c.p1.z + t * t * c.p2.z); }
    cars.forEach(placeStraight);
    var T = {
      cars: cars,
      /* obstacles: [{pos, r}] things cars must brake for (player, player car, pedestrians on the road) */
      update: function (dt, t, obstacles, player) {
        for (var i = 0; i < cars.length; i++) {
          var c = cars[i];
          // desired speed: cruise, then brake for whatever is ahead
          var want = c.cruise;
          var f = c.fwd;
          for (var j = 0; j < cars.length; j++) {
            if (j === i) continue; var o = cars[j]; rel.subVectors(o.pos, c.pos); var ah = rel.x * f.x + rel.z * f.z;
            if (ah > 0 && ah < 16) { var lat = Math.abs(rel.x * f.z - rel.z * f.x); if (lat < 2.4) want = Math.min(want, Math.max(0, (ah - 6.5) * 1.4)); }
          }
          var blockedByPlayer = false;
          for (var k = 0; k < obstacles.length; k++) {
            var ob = obstacles[k]; rel.subVectors(ob.pos, c.pos); var ah2 = rel.x * f.x + rel.z * f.z;
            if (ah2 > -1 && ah2 < 14) { var lat2 = Math.abs(rel.x * f.z - rel.z * f.x); if (lat2 < 1.6 + (ob.r || 0.5)) { want = Math.min(want, Math.max(0, (ah2 - 3.2 - (ob.r || 0)) * 1.3)); if (ob.player) blockedByPlayer = true; } }
          }
          // red light: stop at the line
          if (!c.turning) {
            var na = c.a + c.da, nb = c.b + c.db, sig = NC.signal(na, nb, t), green = c.db !== 0 ? sig === 1 : sig === -1;
            var left = SEG - c.s; if (!green && left < 22 && left > 0.5) want = Math.min(want, Math.max(0, (left - 1.5) * 0.9));
          }
          // never deadlock: a car stuck for 6 s ignores other cars for a moment and creeps on
          if (c.v < 0.3 && !blockedByPlayer) c.stuck = (c.stuck || 0) + dt; else c.stuck = 0;
          if (c.stuck > 6) { c.ghost = 2; c.stuck = 0; }
          if (c.ghost > 0) { c.ghost -= dt; want = Math.max(want, 4); }
          c.v = c.v < want ? Math.min(want, c.v + 4.5 * dt) : Math.max(want, c.v - 11 * dt);
          if (blockedByPlayer && c.v < 0.5) { c.blocked += dt; if (c.blocked > 1.8 && t - c.honked > 4) { c.honked = t; var d2 = player ? c.pos.distanceTo(player) : 99; if (d2 < 30) { K.audio.tone(392, 0.35, { type: 'square', vol: 0.05 * (1 - d2 / 30) }); K.audio.tone(494, 0.35, { type: 'square', vol: 0.04 * (1 - d2 / 30) }); } if (T.onHonk) T.onHonk(c); } } else c.blocked = 0;
          // move
          prev.copy(c.pos);
          if (!c.turning) {
            c.s += c.v * dt; if (c.s >= SEG) startTurn(c); else placeStraight(c);
          }
          if (c.turning) {
            c.t += c.v * dt / Math.max(1, c.turnLen); var tt = Math.min(1, c.t); bez(c, tt, c.pos);
            if (c.t >= 1) { c.turning = false; c.a = c.na; c.b = c.nb; c.da = c.ndir[0]; c.db = c.ndir[1]; c.s = 0; placeStraight(c); }
            else { rel.subVectors(c.pos, prev); if (rel.lengthSq() > 1e-6) c.fwd.copy(rel).normalize(); }
          }
          // shoves from collisions decay away
          c.push.multiplyScalar(Math.exp(-3 * dt)); c.pos.addScaledVector(c.push, dt); c.spin *= Math.exp(-3 * dt);
          c.yaw = Math.atan2(-c.fwd.x, -c.fwd.z) + c.spin;
          c.m.group.rotation.y = c.yaw; c.pos.y = 0;
        }
      },
      /* player car vs traffic. Returns the strongest impact speed */
      collidePlayer: function (pc) {
        var worst = 0, pf = pc.forward(new THREE.Vector3());
        for (var i = 0; i < cars.length; i++) {
          var c = cars[i]; rel.subVectors(c.pos, pc.pos); if (rel.lengthSq() > 64) continue;
          for (var a = -1; a <= 1; a += 2) for (var b = -1; b <= 1; b += 2) {
            var px = pc.pos.x + pf.x * 1.3 * a, pz = pc.pos.z + pf.z * 1.3 * a, cx = c.pos.x + c.fwd.x * (c.r - 1) * b, cz = c.pos.z + c.fwd.z * (c.r - 1) * b;
            var dx = px - cx, dz = pz - cz, d = Math.hypot(dx, dz), R = 2.05;
            if (d < R && d > 1e-3) {
              var nx = dx / d, nz = dz / d, pen = R - d;
              pc.pos.x += nx * pen * 0.6; pc.pos.z += nz * pen * 0.6;
              var vn = pc.vel.x * nx + pc.vel.y * nz - (c.fwd.x * c.v * nx + c.fwd.z * c.v * nz);
              if (vn < 0) { pc.vel.x -= 1.2 * vn * nx; pc.vel.y -= 1.2 * vn * nz; c.push.x += vn * nx * 0.9; c.push.z += vn * nz * 0.9; c.spin += vn * 0.02 * a; c.v *= 0.3; worst = Math.max(worst, -vn); }
            }
          }
        }
        return worst;
      }
    };
    return T;
  };
})();
