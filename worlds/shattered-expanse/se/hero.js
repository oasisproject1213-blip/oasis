/* =====================================================================================
   SHATTERED EXPANSE · the Wanderer and the Sandreed.
   The Wanderer: hooded long-coat, brass sand goggles, a scarf that streams in the wind (verlet), a curved
   sun-blade. Procedural animation: walk, run, jump, three-hit combo, dodge roll, drink, ride.
   The Sandreed: a sand-sailer with twin runners, a lateen sail that fills with the wind, cargo baskets.
   Rides the dunes, launches off crests, faster with the wind at your back.
   ===================================================================================== */
(function () {
  'use strict';
  var SE = window.SE, K = OASIS.Kit, S = SE.S, PI = Math.PI, V3 = THREE.Vector3;
  var G = function () { return SE.geo; };

  function mat(color, surf, o) {
    o = o || {};
    var m = new THREE.MeshStandardMaterial({ color: color, roughness: o.rough == null ? 0.8 : o.rough, metalness: o.metal || 0, side: o.side || THREE.FrontSide, emissive: o.em || 0x000000, emissiveIntensity: o.emI || 1 });
    if (surf) SE.surface(m, { id: surf, local: true, bump: o.bump == null ? 0.6 : o.bump, scale: o.scale || (surf === S.CLOTH ? 0.9 : 2.5), fade: 12 });
    return m;
  }
  function tube(pts, r0, r1, seg) {
    var c = new THREE.CatmullRomCurve3(pts.map(function (p) { return new V3(p[0], p[1], p[2]); }));
    var g = new THREE.TubeGeometry(c, seg || 8, 1, 8, false), p = g.attributes.position, cp = new V3(), v = new V3();
    for (var i = 0; i < p.count; i++) { var t = Math.floor(i / 9) / (seg || 8); c.getPoint(t, cp); v.fromBufferAttribute(p, i).sub(cp).multiplyScalar(r0 + (r1 - r0) * t); p.setXYZ(i, cp.x + v.x, cp.y + v.y, cp.z + v.z); }
    g.computeVertexNormals(); return g;
  }
  function limb(len, r0, r1) { var g = tube([[0, 0, 0], [0, -len * 0.5, 0.01], [0, -len, 0]], r0, r1, 6); return g; }

  /* ---------------------------------------------------------------- the Wanderer */
  SE.Hero = function (scene, o) {
    o = o || {};
    var C = { coat: o.coat || 0x3c4c68, wrap: o.wrap || 0xcdbb98, scarf: o.scarf || 0xb2502c, leather: 0x5a3a26, brass: 0xc89a48, skin: o.skin || 0xa8764e, trousers: 0x4a3e34 };
    // the body, coat, turban and harness come from the cast (people.js); here is what the hands hold
    var cast = SE.cast, J = cast.joints.m, P = cast.add({ mould: 'wanderer', face: 'king', skin: C.skin, top: C.wrap, coat: C.coat, hatColor: C.scarf }); P.manual = true;
    var M = { scarf: mat(C.scarf, S.CLOTH, { side: THREE.DoubleSide }), brass: mat(C.brass, S.BRASS, { metal: 0.85, rough: 0.35 }), leather: mat(C.leather, S.LEATHER, { rough: 0.7 }), skin: mat(0x7a4a2c, S.LEATHER, { rough: 0.6 }),
      blade: new THREE.MeshStandardMaterial({ color: 0xc9c4ba, roughness: 0.24, metalness: 0.96 }) };
    var root = new THREE.Group(), blade = new THREE.Group(), steel = new THREE.Group(), canteen = new THREE.Group();
    [blade, canteen].forEach(function (g) { g.matrixAutoUpdate = false; scene.add(g); }); blade.add(steel);
    function mesh(g, m, parent, x, y, z) { var me = new THREE.Mesh(g, m); me.position.set(x || 0, y || 0, z || 0); me.castShadow = true; me.receiveShadow = true; parent.add(me); return me; }
    // the sun-blade: a long curved shamshir, hollow ground, with a fuller, a brass cross-guard and a wrapped grip
    (function () {
      var n = 34, V = [], I = [], i, q; for (i = 0; i <= n; i++) { var t = i / n, cz = -0.13 * Math.pow(t, 2.1), y = 0.03 + t * 0.86, w = (0.021 + 0.006 * Math.sin(Math.min(1, t * 1.2) * PI)) * (t > 0.86 ? Math.sqrt(Math.max(0.0004, 1 - Math.pow((t - 0.86) / 0.14, 2))) : 1), h = 0.0042 * (1 - t * 0.55); [[-w, 0.55], [-w * 0.35, 1], [0, 0.62], [w * 0.35, 0.95], [w, 0.0]].forEach(function (e) { V.push([h * e[1], y, cz + e[0]]); }); [[w, 0], [w * 0.35, 0.95], [0, 0.62], [-w * 0.35, 1], [-w, 0.55]].forEach(function (e) { V.push([-h * e[1], y, cz + e[0]]); }); }
      for (i = 0; i < n; i++) for (q = 0; q < 10; q++) { var a = i * 10 + q, b = i * 10 + (q + 1) % 10; I.push(a, a + 10, b, b, a + 10, b + 10); }
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([].concat.apply([], V), 3)); g.setIndex(I); g.computeVertexNormals(); M.blade.side = THREE.DoubleSide; mesh(g, M.blade, steel);
    })();
    mesh(tube([[0, 0.052, -0.095], [0, 0.030, -0.05], [0, 0.024, 0], [0, 0.030, 0.05], [0, 0.010, 0.085]], 0.0095, 0.0075, 18), M.brass, blade); [[0.052, -0.098], [0.008, 0.088]].forEach(function (e) { mesh(new THREE.SphereGeometry(0.0125, 10, 8), M.brass, blade, 0, e[0], e[1]); });
    mesh(G().lathe([[0.0, -0.105], [0.0155, -0.10], [0.0165, -0.06], [0.0145, -0.02], [0.0165, 0.02], [0.0, 0.021]], 12), M.leather, blade); for (var gr = 0; gr < 6; gr++) mesh(new THREE.TorusGeometry(0.0158, 0.0022, 5, 14), M.brass, blade, 0, -0.088 + gr * 0.018, 0).rotation.x = PI / 2 + 0.22;
    mesh(tube([[0, -0.10, 0], [0, -0.128, 0.004], [0, -0.140, 0.026]], 0.0165, 0.010, 10), M.brass, blade);
    mesh(G().lathe([[0, -0.10], [0.055, -0.09], [0.078, -0.03], [0.072, 0.03], [0.035, 0.075], [0.018, 0.085], [0.016, 0.115], [0, 0.116]], 16), M.skin, canteen).scale.set(1, 1, 0.55); mesh(new THREE.TorusGeometry(0.074, 0.007, 6, 24), M.brass, canteen, 0, -0.01, 0).scale.set(1, 1.1, 0.8); canteen.visible = false;
    var RX = new THREE.Matrix4().makeRotationX(PI / 2), GRIP = new THREE.Matrix4().fromArray(J.grip).multiply(RX), HAND = new THREE.Matrix4().fromArray(J.gripL).multiply(new THREE.Matrix4().compose(new V3(0, -0.02, 0.05), new THREE.Quaternion().setFromEuler(new THREE.Euler(1.5, 0, 0)), new V3(1, 1, 1)));
    var SIDE = new THREE.Matrix4().compose(new V3(0.205, 1.155, 0.10), new THREE.Quaternion().setFromEuler(new THREE.Euler(PI - 0.42, PI, 0)), new V3(1, 1, 1));   // at rest: the hilt stands in the scabbard on the left hip
    var NAPE = new THREE.Matrix4().makeTranslation(0.05, 1.60, -0.155), nape = new THREE.Matrix4(), drawn = 0, landT = 1, wasAir = 0;
    var trailPts = [];
    // the scarf: a verlet chain rendered as a ribbon
    var SN = 10, sc = { p: [], q: [] };
    for (var s = 0; s < SN; s++) { sc.p.push(new V3()); sc.q.push(new V3()); }
    var ribbon = new THREE.BufferGeometry(), rPos = new Float32Array(SN * 2 * 3), rIdx = [];
    for (var k = 0; k < SN - 1; k++) { var a = k * 2; rIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    ribbon.setAttribute('position', new THREE.BufferAttribute(rPos, 3)); ribbon.setIndex(rIdx);
    var uv = new Float32Array(SN * 4); for (var u = 0; u < SN; u++) { uv[u * 4] = 0; uv[u * 4 + 1] = u / SN; uv[u * 4 + 2] = 1; uv[u * 4 + 3] = u / SN; } ribbon.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    function loose() { M.scarf.color.r *= 0.74; M.scarf.color.g *= 0.62; M.scarf.color.b *= 0.62; }      // the same dye as the wrapped part, which lies in its own shade
    loose();
    var scarfMesh = new THREE.Mesh(ribbon, M.scarf); scarfMesh.frustumCulled = false; scarfMesh.castShadow = true; scene.add(scarfMesh);
    // slash trail
    var trailG = new THREE.BufferGeometry(), TN = 14, tPos = new Float32Array(TN * 2 * 3), tA = new Float32Array(TN * 2), tIdx = [];
    for (var t = 0; t < TN - 1; t++) { var b2 = t * 2; tIdx.push(b2, b2 + 1, b2 + 2, b2 + 1, b2 + 3, b2 + 2); }
    trailG.setAttribute('position', new THREE.BufferAttribute(tPos, 3)); trailG.setAttribute('alpha', new THREE.BufferAttribute(tA, 1)); trailG.setIndex(tIdx);
    var trailM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(vec3(1.0,0.72,0.35)*1.6*vA, vA); }' });
    var trail = new THREE.Mesh(trailG, trailM); trail.frustumCulled = false; scene.add(trail);
    var tipW = new V3(), baseW = new V3(), trailHist = [];
    scene.add(root);

    var H = {
      root: root, pos: root.position, vel: new V3(), yaw: 0, onGround: true, state: 'idle', stT: 0, phase: 0, speedNow: 0,
      hp: 100, maxHp: 100, st: 100, maxSt: 100, water: 100, maxWater: 100, riding: false,
      combo: 0, comboT: 0, attackT: 0, attackDur: 0.42, hitDone: false, dodgeT: 0, inv: 0, drinkT: 0, stagger: 0, dmgMul: 1, armour: 0,
      mats: M, blade: blade, trail: trail, person: P, alert: 0
    };
    H.bladeTip = function (out) { return out.set(0, 0.86, 0).applyMatrix4(blade.matrixWorld); };
    H.setCoat = function (hex) { P.dye[2] = new THREE.Color(hex).getHex(); };
    H.setScarf = function (hex) { M.scarf.color.set(hex); P.dye[3] = M.scarf.color.getHex(); loose(); };
    H.setBladeGlow = function (hex) { M.blade.emissive = new THREE.Color(hex || 0); M.blade.emissiveIntensity = hex ? 0.6 : 0; };

    /* attack: returns true if a swing started */
    H.attack = function () {
      if (H.riding || H.dodgeT > 0 || H.drinkT > 0) return false;
      if (H.attackT > 0 && H.attackT < H.attackDur * 0.55) return false;
      if (H.st < 8) return false;
      H.combo = H.comboT > 0 ? (H.combo + 1) % 3 : 0; H.attackDur = [0.42, 0.42, 0.62][H.combo];
      H.attackT = H.attackDur; H.comboT = H.attackDur + 0.35; H.hitDone = false; H.st -= 10; trailHist.length = 0;
      K.audio.noise(0.16, { vol: 0.08, type: 'bandpass', freq: 1800 + H.combo * 300, slide: 600, q: 0.9 });
      return true;
    };
    H.dodge = function (dir) {
      if (H.riding || H.dodgeT > 0 || H.st < 18 || !H.onGround) return false;
      H.dodgeT = 0.55; H.inv = 0.4; H.st -= 18; H.dodgeDir = dir.clone(); H.attackT = 0;
      K.audio.noise(0.3, { vol: 0.06, type: 'lowpass', freq: 800, slide: 200 });
      return true;
    };
    H.drink = function () { if (H.drinkT > 0 || H.riding) return false; H.drinkT = 1.4; return true; };
    H.hurt = function (dmg, from) {
      if (H.inv > 0 || H.dead) return false;
      dmg = dmg * (1 - H.armour);
      H.hp = Math.max(0, H.hp - dmg); H.inv = 0.45; H.stagger = 0.3;
      if (from) { var d = H.pos.clone().sub(from).setY(0).normalize(); H.vel.addScaledVector(d, 6); }
      K.audio.thud(0.6);
      if (H.hp <= 0) H.dead = true;
      return true;
    };

    var tmp = new V3(), tmp2 = new V3(), nrm = new V3();
    H.update = function (dt, ctl, wind) {
      H.stT += dt; H.comboT = Math.max(0, H.comboT - dt); H.inv = Math.max(0, H.inv - dt); H.stagger = Math.max(0, H.stagger - dt);
      if (!H.riding) {
        var mv = ctl.move, len = Math.min(1, Math.hypot(mv.x, mv.y));
        var running = ctl.sprint && len > 0.1 && H.st > 1, speed = (running ? 7.4 : 3.6) * len;
        if (H.attackT > 0) speed *= 0.25; if (H.drinkT > 0) speed *= 0.3; if (H.stagger > 0) speed = 0;
        if (running) H.st = Math.max(0, H.st - dt * 9); else H.st = Math.min(H.maxSt, H.st + dt * (H.attackT > 0 ? 6 : 22));
        // camera-relative move
        var cy = ctl.camYaw, fx = -Math.sin(cy), fz = -Math.cos(cy);
        var dx = fx * mv.y + -fz * -mv.x * -1, dz = fz * mv.y + fx * -mv.x * -1;
        dx = fx * mv.y + Math.cos(cy) * mv.x; dz = fz * mv.y - Math.sin(cy) * mv.x;
        var dl = Math.hypot(dx, dz);
        if (H.dodgeT > 0) {
          H.dodgeT -= dt; var dd = H.dodgeDir; H.pos.x += dd.x * 9 * dt * Math.min(1, H.dodgeT * 3); H.pos.z += dd.z * 9 * dt * Math.min(1, H.dodgeT * 3);
          H.yaw = K.dampAngle(H.yaw, Math.atan2(dd.x, dd.z), 20, dt);
        } else if (dl > 0.01) {
          var want = Math.atan2(dx, dz); H.yaw = K.dampAngle(H.yaw, want, H.attackT > 0 ? 4 : 12, dt);
          // slope slows you uphill, sand slows a little more than packed ground
          var gx = H.pos.x + dx / dl * 0.6, gz = H.pos.z + dz / dl * 0.6, rise = SE.stand(gx, gz, H.pos.y) - SE.stand(H.pos.x, H.pos.z, H.pos.y);
          var slopeK = rise > 0 ? Math.max(rise > 0.62 ? 0.14 : 0.45, 1 - rise * 1.6) : 1;                      // cliffs are a slow scramble
          H.pos.x += dx / dl * speed * slopeK * dt; H.pos.z += dz / dl * speed * slopeK * dt;
        }
        if (H.attackT > 0 && H.attackT > H.attackDur * 0.5) { H.pos.x += Math.sin(H.yaw) * 2.2 * dt; H.pos.z += Math.cos(H.yaw) * 2.2 * dt; }
        H.speedNow += ((dl > 0.01 && H.dodgeT <= 0 ? speed : 0) - H.speedNow) * Math.min(1, dt * 10);
        // knockback velocity
        H.pos.x += H.vel.x * dt; H.pos.z += H.vel.z * dt; H.vel.x *= Math.exp(-dt * 6); H.vel.z *= Math.exp(-dt * 6);
        // gravity + jump
        var g = SE.stand(H.pos.x, H.pos.z, H.pos.y), wl = SE.water(H.pos.x, H.pos.z);
        if (wl) g = Math.max(g, wl.lvl - 1.1);
        if (ctl.jump && H.onGround && H.dodgeT <= 0 && H.attackT <= 0) { H.vel.y = 5.6; H.onGround = false; }
        H.vel.y -= 18 * dt; H.pos.y += H.vel.y * dt;
        if (H.pos.y <= g) { if (!H.onGround && H.vel.y < -9) K.audio.thud(0.3); H.pos.y = g; H.vel.y = 0; H.onGround = true; }
        else if (H.pos.y - g > 0.35) H.onGround = false;
        else if (H.onGround) H.pos.y = g;
        // walls
        SE.collide(H.pos, 0.38, H.pos.y + 0.5);
        var E = SE.EDGE; H.pos.x = Math.max(-E, Math.min(E, H.pos.x)); H.pos.z = Math.max(-E, Math.min(E, H.pos.z));
        H.wading = !!wl;
        // footsteps
        if (H.onGround && H.speedNow > 0.5) { var ph0 = H.phase; H.phase += dt * (2.3 + H.speedNow * 0.95); if (Math.floor(ph0 / PI) !== Math.floor(H.phase / PI)) { if (wl) K.audio.splash(); else K.audio.step(true); if (ctl.onStep) ctl.onStep(H.speedNow); } }
        if (H.attackT > 0) H.attackT -= dt;
        if (H.drinkT > 0) H.drinkT -= dt;
      }
      root.rotation.y = H.yaw;
      animate(dt, wind);
    };

    /* ------------------------------------------------ animation */
    function animate(dt, wind) {
      var swinging = H.attackT > 0, sp = H.riding ? 0 : H.speedNow; P.k = null; P.speed = 0; wasAir = H.onGround || H.riding ? 0 : wasAir + dt;
      P.pos.copy(H.pos); P.yaw = H.yaw; P.rx = root.rotation.x; P.rz = root.rotation.z;
      if (H.dead) P.pose = 'fall';
      else if (H.dodgeT > 0) { P.pose = 'roll'; P.k = 1 - H.dodgeT / 0.55; }
      else if (H.riding) P.pose = 'ride';
      else if (swinging) { P.pose = 'attack'; P.swing = ['cut', 'back', 'smash'][H.combo]; P.k = 1 - H.attackT / H.attackDur; if (H.combo === 2) P.k = Math.min(1, P.k * 1.12); }
      else if (H.drinkT > 0) { P.pose = 'drink'; P.k = 1 - H.drinkT / 1.4; }
      else if (H.stagger > 0.05) { P.pose = 'hurt'; P.k = 1 - H.stagger / 0.3; }
      else if (wasAir > 0.09) { P.pose = 'air'; P.k = Math.max(0, Math.min(1, 0.5 - H.vel.y / 12)); }
      else { P.speed = sp > 0.2 ? sp : 0; P.pose = 'idle'; if (H.alert > 0 && sp < 0.2) P.pose = 'guard'; }
      if (swinging) { drawn = 7; if (P.lastSwing !== H.combo || P.k < P.lastK) { P.old = P.row; P.mix = 1; } P.lastSwing = H.combo; P.lastK = P.k; } else { P.lastSwing = -1; drawn = Math.max(H.alert > 0 ? 2 : 0, drawn - dt); }
      H.alert = Math.max(0, (H.alert || 0) - dt);
      cast.advance(P, dt); if (P.speed) P.phase = H.phase + PI * 0.5;
      cast.bone(P, drawn > 0 && !H.riding ? 'hdR' : 'hips', drawn > 0 && !H.riding ? GRIP : SIDE, blade.matrix); steel.visible = drawn > 0 && !H.riding; blade.matrixWorldNeedsUpdate = true; blade.updateMatrixWorld(true);
      canteen.visible = H.drinkT > 0 && root.visible; if (canteen.visible) { cast.bone(P, 'hdL', HAND, canteen.matrix); canteen.matrixWorldNeedsUpdate = true; }
      cast.bone(P, 'chest', NAPE, nape); P.visible = blade.visible = root.visible;
      root.updateMatrixWorld(true);
      updateScarf(dt, wind || 0);
      updateTrail(swinging && H.attackT < H.attackDur * 0.72 && H.attackT > H.attackDur * 0.30);
    }
    var anchor = new V3(), anchor2 = new V3(), gravity = new V3(0, -3.5, 0), windV = new V3(), side = new V3(), up = new V3(0, 1, 0);
    function updateScarf(dt, wind) {
      anchor.setFromMatrixPosition(nape);
      windV.set(SE.WIND.x, 0.15, SE.WIND.y).multiplyScalar(2.5 + wind * 10);
      var st = Math.min(dt, 1 / 30);
      if (sc.p[1].distanceTo(anchor) > 2.5 || sc.p[1].lengthSq() === 0) { for (var r0 = 0; r0 < SN; r0++) { sc.p[r0].set(anchor.x - Math.sin(H.yaw) * r0 * 0.1, anchor.y - r0 * 0.05, anchor.z - Math.cos(H.yaw) * r0 * 0.1); sc.q[r0].copy(sc.p[r0]); } }
      for (var i = 0; i < SN; i++) {
        var p = sc.p[i], q = sc.q[i];
        if (i === 0) { p.copy(anchor); q.copy(anchor); continue; }
        if (p.lengthSq() === 0) { p.copy(anchor); q.copy(anchor); }
        tmp.copy(p).sub(q).multiplyScalar(0.94); q.copy(p);
        p.add(tmp).addScaledVector(gravity, st * st).addScaledVector(windV, st * st * (0.6 + 0.4 * Math.sin(H.stT * 7 + i)));
      }
      for (var it = 0; it < 3; it++) for (var j = 1; j < SN; j++) {
        var a = sc.p[j - 1], b = sc.p[j]; tmp.copy(b).sub(a); var d = tmp.length(), L = 0.11;
        if (d > 1e-5) { tmp.multiplyScalar((d - L) / d); if (j === 1) b.sub(tmp); else { a.addScaledVector(tmp, 0.5); b.addScaledVector(tmp, -0.5); } }
        var gy = SE.ground(b.x, b.z) + 0.03; if (b.y < gy) b.y = gy;
        // it hangs over the coat, never through it: an oval round the body that widens towards the hem
        if (it === 2 || j < 4) { var sy = Math.sin(H.yaw), cy = Math.cos(H.yaw), ox = b.x - H.pos.x, oz = b.z - H.pos.z, oy = b.y - H.pos.y, lx = ox * cy - oz * sy, lz = ox * sy + oz * cy, fl = Math.max(0, Math.min(1, (1.05 - oy) / 0.8)) * 0.13, ex = lx / (0.31 + fl), ez = lz / (0.235 + fl), e2 = ex * ex + ez * ez;
          if (e2 < 1 && oy > 0 && oy < 1.55) { if (e2 < 1e-4) { ex = 0; ez = -1; e2 = 1; } var es = 1 / Math.sqrt(e2); lx *= es; lz *= es; if (es > 1e3) { lx = 0; lz = -0.235 - fl; } b.x = H.pos.x + lx * cy + lz * sy; b.z = H.pos.z - lx * sy + lz * cy; } }
      }
      for (var j2 = 1; j2 < SN; j2++) { var a2 = sc.p[j2 - 1], b2 = sc.p[j2]; tmp.copy(b2).sub(a2); var d2 = tmp.length(); if (d2 > 0.13) b2.copy(a2).addScaledVector(tmp, 0.13 / d2); }
      for (var k = 0; k < SN; k++) {
        var pp = sc.p[k], nx = sc.p[Math.min(SN - 1, k + 1)], pv = sc.p[Math.max(0, k - 1)];
        tmp2.copy(nx).sub(pv); side.copy(tmp2).cross(up).normalize().multiplyScalar(0.075 * (1 - k / SN * 0.4));
        if (!isFinite(side.x)) side.set(0.07, 0, 0);
        rPos[k * 6] = pp.x - side.x; rPos[k * 6 + 1] = pp.y - side.y; rPos[k * 6 + 2] = pp.z - side.z;
        rPos[k * 6 + 3] = pp.x + side.x; rPos[k * 6 + 4] = pp.y + side.y; rPos[k * 6 + 5] = pp.z + side.z;
      }
      ribbon.attributes.position.needsUpdate = true; ribbon.computeVertexNormals(); ribbon.computeBoundingSphere();
    }
    function updateTrail(on) {
      if (on) { tipW.set(0, 0.84, 0).applyMatrix4(blade.matrixWorld); baseW.set(0, 0.2, 0).applyMatrix4(blade.matrixWorld); trailHist.unshift([tipW.clone(), baseW.clone()]); }
      else if (trailHist.length) trailHist.pop();
      if (trailHist.length > TN) trailHist.length = TN;
      for (var i = 0; i < TN; i++) {
        var h = trailHist[Math.min(i, trailHist.length - 1)];
        if (!h) { tA[i * 2] = tA[i * 2 + 1] = 0; continue; }
        tPos[i * 6] = h[0].x; tPos[i * 6 + 1] = h[0].y; tPos[i * 6 + 2] = h[0].z; tPos[i * 6 + 3] = h[1].x; tPos[i * 6 + 4] = h[1].y; tPos[i * 6 + 5] = h[1].z;
        var a = i < trailHist.length ? (1 - i / TN) * 0.7 : 0; tA[i * 2] = a; tA[i * 2 + 1] = a * 0.1;
      }
      trailG.attributes.position.needsUpdate = true; trailG.attributes.alpha.needsUpdate = true;
    }
    H.setVisible = function (v) { root.visible = v; scarfMesh.visible = v; P.visible = blade.visible = v; };
    return H;
  };

  /* ---------------------------------------------------------------- the Sandreed sand-sailer */
  SE.Skiff = function (scene) {
    var root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.rotation.order = 'YXZ';
    var W = [], H = [], M = [], X = [[], [], []], I0 = new THREE.Matrix4(), r = K.rng(77);
    function add(g, c, s, list) { (list || W).push({ geo: g, color: c, surf: s }); return g; }
    function at(g, x, y, z, rx, ry, rz) { return K.xf(g, x, y, z, rx || 0, ry || 0, rz || 0); }
    /* ---- hull: clinker planks lofted from a sharp raised bow to a narrow stern */
    var L = 7.2, NS = 30;
    function half(t) { return 0.02 + 0.80 * Math.pow(Math.sin(PI * Math.pow(Math.min(1, Math.max(0, t)), 0.92)), 0.62); }
    function keel(t) { return 0.20 + 0.95 * Math.pow(Math.max(0, t - 0.72) / 0.28, 2.3) + 0.55 * Math.pow(Math.max(0, 0.20 - t) / 0.20, 2.2); }
    function sheer(t) { return 0.80 + 0.95 * Math.pow(Math.max(0, t - 0.55) / 0.45, 2.2) + 0.48 * Math.pow(Math.max(0, 0.38 - t) / 0.38, 2); }
    function skin(t, s, off) { var w = half(t), k = keel(t), h = sheer(t), f = Math.pow(Math.sin(s * PI / 2), 0.80) * (1 + 0.06 * s), g = Math.pow(s, 1.9) * 0.85 + s * 0.15; return [w * f + off * (0.55 + 0.45 * s), k + (h - k) * g - off * (1 - s) * 0.8, (t - 0.5) * L]; }
    var PLK = [0x8d6844, 0x7c5a3a, 0x96704a, 0x6f5034, 0x86603c, 0x795738];
    for (var sd = -1; sd <= 1; sd += 2) for (var k = 0; k < 6; k++) {
      var s0 = k / 6, s1 = (k + 1) / 6 + 0.028, P = [], Q = [], idx = [], C = [];
      for (var i = 0; i <= NS; i++) { var t = 0.002 + i / NS * 0.996, a = skin(t, s0, 0.030), b = skin(t, s1, 0.004), c = skin(t, s1, -0.022), d = skin(t, s0, -0.004); [a, b, b, c, c, d, d, a].forEach(function (p, n) { P.push(p[0] * sd, p[1], p[2]); var v = n > 1 && n < 6 ? 0.8 : n % 7 ? 1 : 0.72; C.push(v, v, v); }); }
      for (i = 0; i < NS; i++) for (var e0 = 0; e0 < 8; e0 += 2) { var q0 = i * 8 + e0, q1 = q0 + 1, q2 = q0 + 8, q3 = q2 + 1; if (sd > 0) idx.push(q0, q1, q2, q1, q3, q2); else idx.push(q0, q2, q1, q1, q2, q3); }
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(idx); g.computeVertexNormals(); add(g, PLK[(k * 5 + (sd > 0 ? 2 : 0)) % 6], S.WOOD, H);
      for (i = 1; i < 15; i++) { var np = skin(0.05 + i / 15 * 0.88, s1 - 0.045, 0.020); add(at(new THREE.SphereBufferGeometry(0.013, 5, 4), np[0] * sd, np[1], np[2]), 0xa07838, S.BRASS, M); }
    }
    function run(f, r0, r1, n) { var p = []; for (var i = 0; i <= n; i++) p.push(f(i / n)); return tube(p, r0, r1 == null ? r0 : r1, n * 2); }
    // rubbing rails, keel, ribs and the carved stem that curls over the bow
    [-1, 1].forEach(function (sd) {
      add(run(function (u) { var p = skin(0.015 + u * 0.97, 1, 0.012); return [p[0] * sd, p[1] + 0.012, p[2]]; }, 0.040, 0.040, 18), 0x4e3422, S.WOOD); add(run(function (u) { var p = skin(0.03 + u * 0.94, 0.82, 0.030); return [p[0] * sd, p[1], p[2]]; }, 0.020, 0.020, 18), 0x5a3e28, S.WOOD);
      for (var n = 0; n < 11; n++) add(run(function (u) { var p = skin(0.14 + n * 0.071, 0.06 + u * 0.92, -0.050); return [p[0] * sd, p[1], p[2]]; }, 0.030, 0.024, 7), 0x5c412a, S.WOOD);
    });
    add(run(function (u) { return [0, keel(u) - 0.02, (u - 0.5) * L]; }, 0.055, 0.050, 20), 0x4e3422, S.WOOD);
    var bow = [[0, keel(0.9), 0.40 * L], [0, 1.02, 0.475 * L], [0, 1.60, 0.515 * L]]; for (i = 0; i <= 12; i++) { var an = i / 12 * PI * 1.9, rr = 0.24 * (1 - i / 12 * 0.72); bow.push([0, 2.02 + Math.sin(an) * rr + 0.02 * i, 0.545 * L - 0.20 + Math.cos(an) * rr]); }
    add(tube(bow, 0.085, 0.030, 60), 0x5a3c26, S.WOOD); add(at(new THREE.SphereBufferGeometry(0.055, 12, 10), bow[14][0], bow[14][1], bow[14][2]), 0xc89a48, S.BRASS, M);
    [[0.462, 1.22], [0.474, 1.38], [0.487, 1.55]].forEach(function (b) { add(at(new THREE.TorusBufferGeometry(0.092, 0.017, 7, 18), 0, b[1], b[0] * L + 0.09, PI / 2 - 0.35), 0xc89a48, S.BRASS, M); });
    add(tube([[0, keel(0.1), -0.40 * L], [0, 0.95, -0.485 * L], [0, 1.45, -0.505 * L], [0, 1.78, -0.485 * L]], 0.075, 0.035, 16), 0x5a3c26, S.WOOD);
    // deck boards, side benches, the helmsman's seat with a rug over it, chest under the mast
    for (var d = 0; d < 21; d++) { var dz = -2.55 + d * 0.262, dt = dz / L + 0.5, ds = 0.04, dw; while (ds < 1 && skin(dt, ds, 0)[1] < 0.35) ds += 0.02; dw = Math.max(0.1, skin(dt, ds, -0.03)[0] * 2); if (keel(dt) > 0.32) continue; add(at(new THREE.BoxBufferGeometry(dw, 0.032, 0.248), 0, 0.345 + (r() - 0.5) * 0.008, dz, 0, (r() - 0.5) * 0.012), PLK[Math.floor(r() * 6)], S.WOOD); }
    add(at(new THREE.BoxBufferGeometry(half(0.44) * 1.92, 0.05, 0.36), 0, 0.60, -0.62), 0x6f5034, S.WOOD); add(at(new THREE.BoxBufferGeometry(half(0.72) * 1.9, 0.05, 0.30), 0, 0.66, 1.62), 0x6f5034, S.WOOD); add(at(new THREE.BoxBufferGeometry(half(0.19) * 1.9, 0.05, 0.34), 0, 0.72, -2.2), 0x6f5034, S.WOOD);
    (function () { var g = new THREE.PlaneBufferGeometry(0.62, 1.05, 6, 16), p = g.attributes.position; for (var i = 0; i < p.count; i++) { var x = p.getX(i), l = p.getY(i) + 0.525, y = 0.650, z; if (l < 0.33) { y = 0.36 + l * 0.86; z = -0.405 + Math.sin(l * 9) * 0.012; } else if (l < 0.72) { z = -0.41 - (l - 0.33); y = 0.655 + Math.sin(x * 9) * 0.006; } else { y = 0.65 - (l - 0.72) * 0.85; z = -0.815 - Math.sin(l * 8) * 0.01; } p.setXYZ(i, x, y, z); } g.computeVertexNormals(); add(g, 0xffffff, S.RUG); })();
    /* ---- runners: two long curved skis shod with bronze, on ash beams lashed through the hull */
    [-1, 1].forEach(function (sd) {
      function ski(h0, h1, w, list, col, surf) { var P = [], id = [], n = 26; for (var i = 0; i <= n; i++) { var u = i / n, z = -2.75 + u * 6.0, up = Math.pow(Math.max(0, u - 0.74) / 0.26, 2.2) * 0.62 + Math.pow(Math.max(0, 0.10 - u) / 0.10, 2) * 0.08, ww = w * (u > 0.9 ? 1 - (u - 0.9) * 6 : 1); [[-ww, h0], [ww, h0], [ww, h0], [ww, h1], [ww, h1], [-ww, h1], [-ww, h1], [-ww, h0]].forEach(function (c) { P.push(sd * 1.22 + c[0], c[1] + up, z); }); } for (i = 0; i < n; i++) for (var e = 0; e < 8; e += 2) { var a = i * 8 + e; id.push(a, a + 8, a + 1, a + 1, a + 8, a + 9); } var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(id); g.computeVertexNormals(); add(g, col, surf, list); }
      ski(0.035, 0.105, 0.085, H, 0x8a6440, S.WOOD); ski(-0.01, 0.034, 0.100, M, 0xb0853c, S.BRASS);
      add(run(function (u) { return [sd * 1.22, 0.13 + Math.pow(Math.max(0, u - 0.80) / 0.2, 2) * 0.42, -2.0 + u * 4.7]; }, 0.022, 0.022, 14), 0x5a3e28, S.WOOD);
      [-1.45, 1.15].forEach(function (z) {
        add(tube([[sd * 1.22, 0.12, z - 0.34], [sd * 1.16, 0.40, z - 0.10], [sd * 1.10, 0.66, z]], 0.036, 0.034, 8), 0x6a4a2e, S.WOOD); add(tube([[sd * 1.22, 0.12, z + 0.34], [sd * 1.16, 0.40, z + 0.10], [sd * 1.10, 0.66, z]], 0.036, 0.034, 8), 0x6a4a2e, S.WOOD);
        add(tube([[sd * 1.20, 0.14, z], [sd * 0.98, 0.24, z], [sd * 0.62, 0.42, z]], 0.026, 0.026, 6), 0x6a4a2e, S.WOOD);
        for (var q = 0; q < 6; q++) { add(at(new THREE.TorusBufferGeometry(0.058, 0.011, 5, 12), sd * (1.04 + q * 0.021), 0.675, z, 0, PI / 2), 0xb8a078, S.CLOTH); add(at(new THREE.TorusBufferGeometry(0.056, 0.010, 5, 12), sd * (0.74 + q * 0.019), 0.71, z, 0, PI / 2), 0xb8a078, S.CLOTH); }
      });
    });
    [-1.45, 1.15].forEach(function (z) { add(tube([[-1.26, 0.64, z], [-0.7, 0.72, z], [0, 0.755, z], [0.7, 0.72, z], [1.26, 0.64, z]], 0.044, 0.044, 16), 0x7c5a3a, S.WOOD); });
    /* ---- mast, yard and rigging */
    var MT = [0, 4.55, 0.86], TK = [0.09, 1.62, 3.16], HD = [0.09, 6.35, -1.75], CL = [0.05, 1.98, -2.75];
    add(tube([[0, 0.3, 1.16], [0, 2.4, 1.0], MT], 0.085, 0.055, 14), 0x8a6440, S.WOOD); add(at(new THREE.CylinderBufferGeometry(0.16, 0.20, 0.16, 12), 0, 0.42, 1.15), 0x5a3e28, S.WOOD);
    [0.9, 1.05, 2.3, 3.45, 3.52].forEach(function (y) { add(at(new THREE.TorusBufferGeometry(0.084 - y * 0.004, 0.013, 6, 16), 0, y, 1.15 - (y - 0.3) * 0.068, PI / 2 - 0.07), 0xb8893c, S.BRASS, M); });
    add(at(G().lathe([[0, 0], [0.07, 0.01], [0.05, 0.05], [0.085, 0.12], [0.03, 0.20], [0.012, 0.34], [0, 0.36]], 12), 0, 4.53, 0.86), 0xc89a48, S.BRASS, M);
    function yard(v) { var b = Math.sin(v * PI) * 0.26; return [0.09, TK[1] + (HD[1] - TK[1]) * v + b * 0.72, TK[2] + (HD[2] - TK[2]) * v + b * 0.70]; }
    add(run(function (u) { return yard(u * 1.06 - 0.03); }, 0.052, 0.024, 22), 0x7c5a3a, S.WOOD);
    for (i = 0; i < 15; i++) { var y0 = yard(0.03 + i / 15 * 0.95); add(at(new THREE.TorusBufferGeometry(0.052 - i * 0.0012, 0.008, 5, 12), y0[0], y0[1], y0[2], 0.85), 0xc8b48c, S.CLOTH); }
    var ROPE = 0xb59c70; function rope(a, b, sag, th) { add(tube([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - (sag || 0), (a[2] + b[2]) / 2], b], th || 0.011, th || 0.011, 12), ROPE, S.CLOTH); }
    [-1, 1].forEach(function (sd) { [1.75, 0.3].forEach(function (z) { var h = skin(z / L + 0.5, 1, 0); rope([0, 4.42, 0.87], [sd * h[0], h[1] + 0.05, z], 0.03); add(at(new THREE.SphereBufferGeometry(0.045, 8, 6), sd * h[0] * 0.93, h[1] + 0.32, z * 0.95 + 0.045), 0x5a3e28, S.WOOD); }); });
    rope([0, 4.42, 0.87], [0, 1.86, 3.62], 0.10); rope([0, 4.40, 0.86], [0, 1.72, -3.48], 0.12); rope(TK, [0, 1.30, 3.42], 0); rope([0, 4.42, 0.87], [0.09, yard(0.5)[1], yard(0.5)[2]], 0); rope(CL, [0, 1.45, -3.55], 0.14, 0.014); rope(CL, [0.52, 1.0, -2.0], 0.08, 0.012);
    for (i = 0; i < 4; i++) add(at(new THREE.TorusBufferGeometry(0.17 - i * 0.022, 0.017, 6, 20), 0.34, 0.385 + i * 0.024, 0.55, PI / 2, 0, r()), ROPE, S.CLOTH);
    // steering oar over the stern quarter
    add(tube([[0.10, 1.12, -1.75], [0.34, 1.02, -2.7], [0.62, 0.45, -4.05]], 0.026, 0.030, 10), 0x7c5a3a, S.WOOD); (function () { var g = new THREE.BoxBufferGeometry(0.035, 0.72, 0.26, 1, 4, 3); add(at(g, 0.66, 0.36, -4.2, 0.95, -0.12, 0.1), 0x8d6844, S.WOOD); })();
    /* ---- things aboard: a rolled rug, baskets, a water jar; sold upgrades add bales and chests */
    function thing(n, h, x, y, z, ry, surf, col, list) { var g = SE.item(n, 0); g.computeBoundingBox(); var b = g.boundingBox, s = h / (b.max.y - b.min.y); g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.scale(s, s, s); g.rotateY(ry); g.translate(x, y, z); add(g, col || 0xffffff, surf, list); }
    function bale(x, y, z, ry, c, w, list) { var g = new THREE.BoxBufferGeometry(w, w * 0.66, w * 1.25, 5, 4, 6), p = g.attributes.position, v = new V3(); for (var i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); var q = Math.pow(Math.pow(Math.abs(v.x / (w * 0.5)), 5) + Math.pow(Math.abs(v.y / (w * 0.33)), 5) + Math.pow(Math.abs(v.z / (w * 0.625)), 5), 0.2) || 1, pin = 1 - 0.07 * Math.exp(-Math.pow(Math.abs(v.z) - w * 0.3, 2) * 260); p.setXYZ(i, v.x / q * pin, v.y / q * pin, v.z / q); } g.computeVertexNormals(); add(at(g, x, y + w * 0.33, z, 0, ry), c, S.CLOTH, list); [-1, 1].forEach(function (k) { var tg = new THREE.TorusBufferGeometry(w * 0.48, 0.012, 5, 24); tg.scale(1, 0.68, 1); add(at(at(tg, 0, 0, k * w * 0.3), x, y + w * 0.33, z, 0, ry), ROPE, S.CLOTH, list); }); }
    thing('basket', 0.34, 0.30, 0.36, -1.30, 0.4, S.CLOTH, 0xd8b880); thing('basket', 0.28, -0.32, 0.36, -1.55, 1.9, S.CLOTH, 0xc09a60); thing('jug', 0.42, -0.36, 0.36, 0.62, 0.3, S.CLAY);
    var roll = new THREE.CylinderBufferGeometry(0.13, 0.13, 0.95, 18, 6); add(at(roll, 0, 0.87, -2.22, 0, 0, PI / 2), 0xffffff, S.RUG); [-0.3, 0.3].forEach(function (x) { add(at(new THREE.TorusBufferGeometry(0.134, 0.012, 5, 20), x, 0.87, -2.22, 0, PI / 2), 0x5a3a24, S.LEATHER); });
    bale(0.02, 0.36, 2.15, 0.2, 0xa8845a, 0.50, X[0]); bale(-0.30, 0.36, -1.02, 1.5, 0x7a4a34, 0.36, X[1]); bale(0.22, 0.36, 1.98, 1.4, 0x5c6a62, 0.36, X[1]); thing('chest', 0.36, 0.02, 0.36, 0.30, PI / 2, S.NONE, null, X[2]);
    var Mw = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 }); SE.surface(Mw, { attr: true, local: true, bump: 1.1, scale: 1.7, fade: 30 }); Mw.side = THREE.DoubleSide;
    var Mb = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.86, envMapIntensity: 1.2 }); SE.surface(Mb, { attr: true, local: true, scale: 3, bump: 0.6 });
    function mesh(g, m, p) { var me = new THREE.Mesh(g, m); me.castShadow = me.receiveShadow = true; (p || body).add(me); return me; }
    mesh(SE.surfMerge(W, S.WOOD), Mw); H.forEach(function (h) { h.geo.rotateX(-PI / 2); }); mesh(SE.surfMerge(H, S.WOOD), Mw).rotation.x = PI / 2;   // laid along y so that the grain runs along the planks
    mesh(SE.surfMerge(M, S.BRASS), Mb); var extra = X.map(function (x) { var m = mesh(SE.surfMerge(x, S.CLOTH), Mw); m.visible = false; return m; });
    /* ---- the sail: sewn from strips, sun-bleached and patched, light glows through it, and the wind shapes it */
    var tex = [];
    function sailTex(lv) {
      if (tex[lv]) return tex[lv]; var q = K.rng(5 + lv), cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024; var c = cv.getContext('2d'), i, base = ['#d9c7a0', '#dccaa4', '#e0cfa9', '#e2d2ae'][lv]; c.fillStyle = base; c.fillRect(0, 0, 1024, 1024);
      for (i = 0; i < 11; i++) { c.fillStyle = 'rgba(' + (q() < 0.5 ? '120,86,48,' : '255,244,214,') + (0.05 + q() * 0.11) + ')'; c.fillRect(0, i * 93, 1024, 93); }
      if (lv > 0) { var cc = ['#a4442a', '#a4442a', '#94382a'][lv - 1]; c.globalAlpha = 0.86; c.fillStyle = cc; [2, 5, 8].slice(0, lv + 1).forEach(function (b) { c.fillRect(0, b * 93 + 6, 1024, 81); }); if (lv > 1) { c.fillStyle = '#28606a'; [3, 6].forEach(function (b) { c.fillRect(0, b * 93 + 34, 1024, 24); }); } c.globalAlpha = 1; }
      // the sun of Ashwell, block printed
      c.save(); c.translate(400, 300); c.scale(0.62, 1); c.globalAlpha = 0.80; c.fillStyle = lv > 0 ? '#e0b45c' : '#a8502e'; c.beginPath(); c.arc(0, 0, 92, 0, 7); c.fill(); for (i = 0; i < 16; i++) { c.save(); c.rotate(i / 16 * PI * 2); c.beginPath(); c.moveTo(-16, 106); c.lineTo(16, 106); c.lineTo(0, i % 2 ? 176 : 150); c.fill(); c.restore(); } c.restore(); c.globalAlpha = 1;
      for (i = 0; i < 7000; i++) { c.fillStyle = 'rgba(' + (q() < 0.55 ? '90,64,36,' : '255,246,220,') + q() * 0.10 + ')'; var x = q() * 1024, y = q() * 1024; if (q() < 0.5) c.fillRect(x, y, 8 + q() * 60, 1); else c.fillRect(x, y, 1, 8 + q() * 40); }
      for (i = 0; i < 26; i++) { var gx = q() * 1024, gy = q() * 1024, R = 40 + q() * 150, g = c.createRadialGradient(gx, gy, 0, gx, gy, R); g.addColorStop(0, 'rgba(96,66,36,' + (0.06 + q() * 0.10) + ')'); g.addColorStop(1, 'rgba(96,66,36,0)'); c.fillStyle = g; c.fillRect(gx - R, gy - R, R * 2, R * 2); }
      for (i = 1; i < 11; i++) { c.fillStyle = 'rgba(70,46,24,0.42)'; c.fillRect(0, i * 93 - 3, 1024, 3); c.fillStyle = 'rgba(255,240,205,0.30)'; c.fillRect(0, i * 93, 1024, 6); c.fillStyle = 'rgba(70,46,24,0.5)'; for (var k = 0; k < 1024; k += 11) c.fillRect(k, i * 93 + 8, 6, 1.5); }
      [[620, 520, 90, 74, '#b89a68'], [250, 720, 74, 96, '#8f6a48'], [760, 210, 80, 60, '#c8b084']].forEach(function (p) { c.save(); c.translate(p[0], p[1]); c.rotate((q() - 0.5) * 0.3); c.fillStyle = p[4]; c.fillRect(0, 0, p[2], p[3]); c.strokeStyle = 'rgba(60,38,20,0.8)'; c.lineWidth = 2; c.setLineDash([7, 5]); c.strokeRect(4, 4, p[2] - 8, p[3] - 8); c.restore(); });
      c.fillStyle = 'rgba(90,60,32,0.55)'; c.fillRect(0, 0, 14, 1024); c.fillRect(1008, 0, 16, 1024); c.fillRect(0, 1010, 1024, 14);
      var t = new THREE.CanvasTexture(cv); t.anisotropy = 8; return (tex[lv] = t);
    }
    var Ms = new THREE.MeshStandardMaterial({ map: sailTex(0), roughness: 0.95, side: THREE.DoubleSide }); SE.surface(Ms, { id: S.CLOTH, local: true, scale: 2.2, bump: 0.7, fade: 20 });
    (function () { var prev = Ms.onBeforeCompile; Ms.onBeforeCompile = function (sh, rd) { prev.call(this, sh, rd); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunV, uSunL;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse += diffuseColor.rgb*uSunL*vec3(1.0, 0.86, 0.62)*(0.02 + 0.17*max(0.0, dot(-normal, uSunV)));'); }; Ms.customProgramCacheKey = function () { return 'se-sail'; }; })();
    var SW = 16, SH = 22, sailG = new THREE.BufferGeometry(), sp = new Float32Array((SW + 1) * (SH + 1) * 3), uv = [], si = [];
    for (var y = 0; y <= SH; y++) for (var x = 0; x <= SW; x++) uv.push(x / SW, y / SH);
    for (y = 0; y < SH; y++) for (x = 0; x < SW; x++) { var a0 = y * (SW + 1) + x, b0 = a0 + SW + 1; si.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
    sailG.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sailG.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); sailG.setIndex(si); var sail = mesh(sailG, Ms); sail.frustumCulled = false; sailG.boundingSphere = new THREE.Sphere(new V3(0, 3.5, 0), 5);
    var penG = new THREE.PlaneBufferGeometry(1, 1, 12, 1), pen = mesh(penG, new THREE.MeshStandardMaterial({ color: 0xa4442a, roughness: 0.95, side: THREE.DoubleSide })); SE.surface(pen.material, { id: S.CLOTH, local: true, scale: 2 }); pen.frustumCulled = false;
    var side = 1, Y0 = []; for (y = 0; y <= SH; y++) Y0.push(yard(0.02 + y / SH * 0.96));
    function shapeSail(fill, flap, tm) {
      var p = sailG.attributes.position, n = 0, u, v;
      for (var yy = 0; yy <= SH; yy++) { v = yy / SH; var A = Y0[yy], hol = Math.sin(v * PI) * 0.34, lz = CL[2] + (HD[2] - CL[2]) * v + hol, ly = CL[1] + (HD[1] - CL[1]) * v - hol * 0.25, drop = Math.pow(1 - v, 6) * 0.22, bv = Math.pow(Math.sin(Math.min(1, v * 0.88 + 0.12) * PI), 0.8);
        for (var xx = 0; xx <= SW; xx++) { u = xx / SW; var su = Math.sin(Math.pow(u, 0.75) * PI), b = su * bv * fill * 1.25 + u * fill * 0.25 * (1 - v) + Math.sin(tm * 9 - u * 7 + v * 5) * flap * u * u * 0.10 + Math.sin(u * 26 + v * 9) * 0.010 * (1 - u) * (1 - v); sp[n++] = A[0] + b * side; sp[n++] = A[1] + (ly - A[1]) * u - drop * Math.sin(u * PI); sp[n++] = A[2] + (lz - A[2]) * u - su * fill * 0.18; } }
      p.needsUpdate = true; sailG.computeVertexNormals();
      var q = penG.attributes.position; for (var i = 0; i < q.count; i++) { var k = (i % 13) / 12, e = i < 13 ? 1 : -1; q.setXYZ(i, Math.sin(tm * 7 - k * 8) * 0.16 * k + side * k * 0.25, 4.72 + e * 0.13 * (1 - k * 0.85) - k * k * 0.12 + Math.sin(tm * 5 - k * 6) * 0.05 * k, 0.85 - k * 1.05); } q.needsUpdate = true; penG.computeVertexNormals();
    }
    // the stern lantern
    var LP = [0, 1.66, -3.36], lampM = []; thing('hanglamp', 0.42, LP[0], LP[1] - 0.30, LP[2], 0.3, S.NONE, 0xffffff, lampM); mesh(SE.surfMerge(lampM, S.NONE), Mb);
    var lampGlow = new THREE.PointLight(0xffb060, 0, 14, 2); lampGlow.position.set(LP[0], LP[1], LP[2] + 0.1); body.add(lampGlow);
    var lampSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTex(), color: 0xffb060, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); lampSprite.scale.setScalar(0.7); lampSprite.position.set(LP[0], LP[1] - 0.08, LP[2]); body.add(lampSprite);
    scene.add(root);

    var dust = null;
    var B = { root: root, pos: root.position, yaw: 0, speed: 0, vy: 0, air: false, pitch: 0, roll: 0, boost: 0, maxSpeed: 24, cargoCap: 6, sailFill: 0, mounted: false, t: 0 };
    B.setDust = function (p) { dust = p; };
    B.setUpgrades = function (lvSail, lvHull) { B.maxSpeed = 24 + lvSail * 3.5; B.cargoCap = 6 + lvHull * 4; Ms.map = sailTex(Math.max(0, Math.min(3, lvSail | 0))); extra.forEach(function (m, i) { m.visible = lvHull > i; }); };
    var eng = K.audio.loop({ type: 'bandpass', freq: 600, q: 1.2, vol: 0.22 });
    var nrm = new V3(), q = new THREE.Quaternion(), e = new THREE.Euler();
    B.update = function (dt, ctl, wind, storm) {
      B.t += dt;
      var tailwind = Math.sin(B.yaw) * SE.WIND.x + Math.cos(B.yaw) * SE.WIND.y;    // +1 = running with the wind
      if (B.mounted) {
        var thr = ctl.move.y, steer = -ctl.move.x;
        var top = B.maxSpeed * (0.82 + 0.28 * tailwind) * (1 + (ctl.sprint && B.boost > 0 ? 0.35 : 0));
        if (ctl.sprint && B.boost > 0 && thr > 0) B.boost = Math.max(0, B.boost - dt * 0.25); else B.boost = Math.min(1, B.boost + dt * 0.08);
        if (thr > 0) B.speed += (top - B.speed) * Math.min(1, dt * 0.55 * thr);
        else if (thr < 0) B.speed = Math.max(-4, B.speed - dt * 14);
        else B.speed *= Math.exp(-dt * 0.45);
        B.yaw += steer * dt * (1.6 - Math.min(0.9, Math.abs(B.speed) / 40)) * (B.air ? 0.3 : 1);
      } else B.speed *= Math.exp(-dt * 2);
      // slope: downhill speeds you up
      var fx = Math.sin(B.yaw), fz = Math.cos(B.yaw), g0 = SE.ground(B.pos.x, B.pos.z), gA = SE.ground(B.pos.x + fx * 2, B.pos.z + fz * 2);
      if (!B.air) B.speed += -(gA - g0) / 2 * 9.8 * dt * 0.9;
      B.speed = Math.max(-6, Math.min(B.maxSpeed * 1.6, B.speed));
      var nx = B.pos.x + fx * B.speed * dt, nz = B.pos.z + fz * B.speed * dt;
      var p2 = new V3(nx, 0, nz); if (SE.collide(p2, 1.2, B.pos.y + 0.5)) { B.speed *= 0.3; K.audio.thud(0.4); }
      var E = SE.EDGE; B.pos.x = Math.max(-E, Math.min(E, p2.x)); B.pos.z = Math.max(-E, Math.min(E, p2.z));
      var g = SE.ground(B.pos.x, B.pos.z), wl = SE.water(B.pos.x, B.pos.z); if (wl) { g = Math.max(g, wl.lvl - 0.2); B.speed *= Math.exp(-dt * 2); }
      // crest launch: if the ground falls away faster than gravity, we fly
      if (!B.air) {
        var slopeV = (g - g0) / Math.max(1e-3, dt);
        if (B.vy > slopeV + 3.5 && B.speed > 12) { B.air = true; }
        B.vy = slopeV;
        if (ctl.jump && B.mounted) { B.vy += 6.5; B.air = true; K.audio.noise(0.3, { vol: 0.08, freq: 900, slide: 300 }); }
      }
      if (B.air) { B.vy -= 16 * dt; B.pos.y += B.vy * dt; if (B.pos.y <= g) { B.air = false; if (B.vy < -6) { K.audio.thud(Math.min(1, -B.vy / 14)); if (B.onLand) B.onLand(-B.vy); } B.vy = 0; B.pos.y = g; } }
      else B.pos.y = g;
      // orientation follows the ground
      SE.normal(B.pos.x + fx * 1.5, B.pos.z + fz * 1.5, nrm);
      var tp = B.air ? Math.max(-0.4, Math.min(0.4, -B.vy * 0.03)) : Math.atan2(gA - g0, 2) * -1, tr = B.air ? 0 : -nrm.x * Math.cos(B.yaw) + nrm.z * Math.sin(B.yaw);
      tr += (B.mounted ? -ctl.move.x * 0.18 * Math.min(1, Math.abs(B.speed) / 15) : 0);
      B.pitch += (tp - B.pitch) * Math.min(1, dt * 6); B.roll += (tr - B.roll) * Math.min(1, dt * 5);
      root.rotation.set(0, B.yaw, 0); body.rotation.set(B.pitch, 0, B.roll);
      // sail
      var fill = Math.max(0.15, 0.4 + tailwind * 0.5) * (B.mounted ? 1 : 0.3) * (1 + (storm || 0) * 0.5);
      B.sailFill += (fill - B.sailFill) * Math.min(1, dt * 3);
      var cw = Math.cos(B.yaw) * SE.WIND.x - Math.sin(B.yaw) * SE.WIND.y; side += ((cw < -0.12 ? -1 : cw > 0.12 ? 1 : side < 0 ? -1 : 1) - side) * Math.min(1, dt * 3);   // the sail swings to the lee side
      if (!SE.eye || SE.eye.distanceToSquared(B.pos) < 160 * 160) shapeSail(B.sailFill, 1 - B.sailFill + (storm || 0), B.t);
      // spray of sand behind the runners
      if (dust && !B.air && Math.abs(B.speed) > 4) {
        for (var i = 0; i < Math.min(6, Math.abs(B.speed) * 0.3); i++) { var sd = Math.random() < 0.5 ? -1 : 1; var bx = B.pos.x - fx * 2.6 + Math.cos(B.yaw) * sd * 1.0, bz = B.pos.z - fz * 2.6 - Math.sin(B.yaw) * sd * 1.0; dust.spawn(bx, g + 0.1, bz, -fx * B.speed * 0.15 + (Math.random() - 0.5) * 2, 1 + Math.random() * 2, -fz * B.speed * 0.15 + (Math.random() - 0.5) * 2, 0xe0c090, 0.9 + Math.random(), 0.5 + Math.random() * 0.6, 2, 1.5); }
      }
      eng.set(B.mounted ? Math.min(1.2, Math.abs(B.speed) / 20) * (B.air ? 0.3 : 1) : 0, 300 + Math.abs(B.speed) * 30);
      var night = SE.skyNight || 0; lampGlow.intensity = night * 2.4; lampSprite.material.opacity = 0.15 + night * 0.85;
    };
    B.seat = function (out) { return out.set(0.15, 0.36, -0.4).applyMatrix4(body.matrixWorld); };
    return B;
  };
})();
