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
    var C = { coat: o.coat || 0x3a4a6a, wrap: o.wrap || 0xd8c8a8, scarf: o.scarf || 0xc8502a, leather: 0x5a3a26, brass: 0xc89a48, skin: o.skin || 0xb88a68, trousers: 0x4a3e34 };
    var M = {
      coat: mat(C.coat, S.CLOTH, { side: THREE.DoubleSide, rough: 0.92 }), wrap: mat(C.wrap, S.CLOTH, { rough: 0.95 }), scarf: mat(C.scarf, S.CLOTH, { side: THREE.DoubleSide }),
      leather: mat(C.leather, S.LEATHER, { rough: 0.7 }), brass: mat(C.brass, S.BRASS, { metal: 0.85, rough: 0.35 }), skin: mat(C.skin, null, { rough: 0.6 }),
      trousers: mat(C.trousers, S.CLOTH), lens: new THREE.MeshStandardMaterial({ color: 0x2a5a6a, roughness: 0.05, metalness: 0.6, emissive: 0x0a2a3a }),
      blade: new THREE.MeshStandardMaterial({ color: 0xe8e0d0, roughness: 0.22, metalness: 0.95 }), glow: new THREE.MeshBasicMaterial({ color: 0xffb060, toneMapped: false, transparent: true, opacity: 0.9 })
    };
    var root = new THREE.Group(), hips = new THREE.Group(), chest = new THREE.Group(), head = new THREE.Group();
    root.add(hips); hips.position.y = 0.98; hips.add(chest); chest.position.y = 0.06; chest.add(head); head.position.y = 0.6;
    function mesh(g, m, parent, x, y, z) { var me = new THREE.Mesh(g, m); me.position.set(x || 0, y || 0, z || 0); me.castShadow = true; me.receiveShadow = true; parent.add(me); return me; }
    // torso: a tapered lathe under the coat, chest wrap, belt with pouches
    mesh(G().lathe([[0.15, -0.04], [0.19, 0.06], [0.21, 0.28], [0.22, 0.45], [0.17, 0.56], [0.08, 0.62], [0, 0.62]], 14), M.coat, chest).scale.set(1, 1, 0.74);
    mesh(G().lathe([[0.2, 0.0], [0.215, 0.05], [0.215, 0.12], [0.2, 0.14]], 14), M.leather, chest, 0, -0.02, 0).scale.set(1.05, 1, 0.8);
    mesh(new THREE.TorusGeometry(0.035, 0.012, 6, 12), M.brass, chest, 0, 0.04, 0.17);
    [[-0.17, 0.03], [0.17, 0.03], [0.0, -0.17]].forEach(function (pp) { var pg = new THREE.BoxGeometry(0.09, 0.1, 0.06, 2, 2, 2); G().wobble(pg, 0.008, pp[0]); mesh(pg, M.leather, chest, pp[0], 0.02, pp[1]); });
    // diagonal strap + scabbard on the back
    var strap = mesh(new THREE.TorusGeometry(0.22, 0.016, 5, 20, PI * 1.2), M.leather, chest, 0, 0.3, 0); strap.rotation.set(0, PI / 2, 0.8); strap.scale.set(1, 1.15, 0.8);
    var scab = mesh(tube([[0, 0, 0], [0.02, -0.35, -0.02], [0.08, -0.7, -0.06]], 0.035, 0.028, 8), M.leather, chest, -0.12, 0.55, -0.16); scab.rotation.z = 0.45;
    // head: wrapped hood with goggles and a face veil
    mesh(new THREE.SphereGeometry(0.11, 14, 12), M.skin, head, 0, 0.08, 0.01).scale.set(0.92, 1.08, 1);
    var hood = new THREE.SphereGeometry(0.15, 18, 14, 0, PI * 2, 0, PI * 0.62), hp = hood.attributes.position;
    for (var i = 0; i < hp.count; i++) { var hz = hp.getZ(i), hy = hp.getY(i); if (hz > 0.06 && hy < 0.06) hp.setZ(i, hz * 0.55); hp.setY(i, hy * 1.12 + (hz < -0.05 ? -0.03 : 0)); hp.setZ(i, hp.getZ(i) - 0.012); }
    hood.computeVertexNormals(); mesh(hood, M.wrap, head, 0, 0.1, 0);
    mesh(G().lathe([[0.155, 0], [0.165, -0.06], [0.15, -0.16], [0.11, -0.2], [0.0, -0.21]], 14, PI * 1.25), M.wrap, head, 0, 0.1, 0).rotation.y = -PI * 0.12 + PI;
    var veil = new THREE.SphereGeometry(0.118, 14, 8, -PI * 0.42, PI * 0.84, PI * 0.5, PI * 0.28); mesh(veil, M.scarf, head, 0, 0.09, 0.012);
    // goggles: brass rims and teal lenses on a strap pushed up on the hood
    [-1, 1].forEach(function (sd) { var rim = mesh(new THREE.TorusGeometry(0.035, 0.011, 8, 16), M.brass, head, sd * 0.05, 0.19, 0.105); rim.rotation.x = -0.5; var lens = mesh(new THREE.CircleGeometry(0.03, 14), M.lens, head, sd * 0.05, 0.19, 0.11); lens.rotation.x = -0.5; });
    mesh(new THREE.TorusGeometry(0.155, 0.012, 5, 24), M.leather, head, 0, 0.17, 0).rotation.x = PI / 2 - 0.4;
    // arms: sleeves flare, leather bracers, wrapped hands
    function arm(sd) {
      var sh = new THREE.Group(); sh.position.set(sd * 0.25, 0.5, 0); chest.add(sh);
      mesh(new THREE.SphereGeometry(0.085, 10, 8), M.coat, sh).scale.set(1.15, 1, 1);
      mesh(limb(0.3, 0.07, 0.06), M.coat, sh);
      var el = new THREE.Group(); el.position.y = -0.3; sh.add(el);
      mesh(limb(0.27, 0.05, 0.04), M.wrap, el);
      mesh(G().lathe([[0.056, 0], [0.06, 0.06], [0.058, 0.13], [0.052, 0.15]], 10), M.leather, el, 0, -0.24, 0);
      var hand = new THREE.Group(); hand.position.y = -0.29; el.add(hand);
      mesh(new THREE.SphereGeometry(0.045, 8, 7), M.wrap, hand, 0, -0.03, 0).scale.set(0.9, 1.25, 0.7);
      return { sh: sh, el: el, hand: hand };
    }
    var aL = arm(1), aR = arm(-1);
    // the sun-blade: a curved single edge with a brass guard and wrapped grip
    var blade = new THREE.Group(); aR.hand.add(blade); blade.position.set(0, -0.06, 0.02); blade.rotation.x = PI / 2;
    var bs = new THREE.Shape(); bs.moveTo(0, 0); bs.quadraticCurveTo(0.05, 0.4, 0.0, 0.82); bs.quadraticCurveTo(0.02, 0.86, -0.035, 0.84); bs.quadraticCurveTo(-0.01, 0.42, -0.04, 0.02); bs.lineTo(0, 0);
    var bg = new THREE.ExtrudeGeometry(bs, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.006, bevelSegments: 1, curveSegments: 14 }); bg.translate(0.02, 0.06, -0.003);
    mesh(bg, M.blade, blade);
    mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 14), M.brass, blade, 0, 0.055, 0).rotation.x = PI / 2;
    mesh(limb(0.13, 0.018, 0.02), M.leather, blade, 0, 0.05, 0);
    mesh(new THREE.SphereGeometry(0.022, 8, 6), M.brass, blade, 0, -0.085, 0);
    var trailPts = [];
    // legs: trousers, wrapped shins, soft boots
    function leg(sd) {
      var hip = new THREE.Group(); hip.position.set(sd * 0.1, 0, 0); hips.add(hip);
      mesh(limb(0.46, 0.085, 0.065), M.trousers, hip);
      var kn = new THREE.Group(); kn.position.y = -0.46; hip.add(kn);
      mesh(limb(0.44, 0.06, 0.045), M.wrap, kn);
      var boot = mesh(G().lathe([[0.0, 0], [0.06, 0], [0.065, 0.04], [0.055, 0.12], [0.05, 0.16], [0, 0.16]], 10), M.leather, kn, 0, -0.46, 0.0);
      var toe = mesh(new THREE.SphereGeometry(0.055, 8, 6), M.leather, kn, 0, -0.44, 0.07); toe.scale.set(0.9, 0.6, 1.5);
      void boot;
      return { hip: hip, kn: kn };
    }
    var lL = leg(1), lR = leg(-1);
    // the long coat skirt: an open lathe whose panels follow the legs (deformed per frame)
    var skirtG = G().lathe([[0.2, 0.06], [0.23, -0.05], [0.28, -0.3], [0.33, -0.55], [0.37, -0.74]], 22);
    skirtG = skirtG.toNonIndexed ? skirtG : skirtG;
    var skirt = mesh(skirtG, M.coat, hips); skirt.scale.set(1, 1, 0.82);
    var skirtBase = skirtG.attributes.position.array.slice();
    // the scarf: a verlet chain rendered as a ribbon
    var SN = 10, sc = { p: [], q: [] };
    for (var s = 0; s < SN; s++) { sc.p.push(new V3()); sc.q.push(new V3()); }
    var ribbon = new THREE.BufferGeometry(), rPos = new Float32Array(SN * 2 * 3), rIdx = [];
    for (var k = 0; k < SN - 1; k++) { var a = k * 2; rIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    ribbon.setAttribute('position', new THREE.BufferAttribute(rPos, 3)); ribbon.setIndex(rIdx);
    var uv = new Float32Array(SN * 4); for (var u = 0; u < SN; u++) { uv[u * 4] = 0; uv[u * 4 + 1] = u / SN; uv[u * 4 + 2] = 1; uv[u * 4 + 3] = u / SN; } ribbon.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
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
      mats: M, blade: blade, trail: trail
    };
    H.bladeTip = function (out) { return out.set(0, 0.86, 0).applyMatrix4(blade.matrixWorld); };
    H.setCoat = function (hex) { M.coat.color.set(hex); };
    H.setScarf = function (hex) { M.scarf.color.set(hex); };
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
          var gx = H.pos.x + dx / dl * 0.6, gz = H.pos.z + dz / dl * 0.6, rise = SE.ground(gx, gz) - SE.ground(H.pos.x, H.pos.z);
          var slopeK = rise > 0 ? Math.max(0.45, 1 - rise * 1.6) : 1;
          H.pos.x += dx / dl * speed * slopeK * dt; H.pos.z += dz / dl * speed * slopeK * dt;
        }
        if (H.attackT > 0 && H.attackT > H.attackDur * 0.5) { H.pos.x += Math.sin(H.yaw) * 2.2 * dt; H.pos.z += Math.cos(H.yaw) * 2.2 * dt; }
        H.speedNow += ((dl > 0.01 && H.dodgeT <= 0 ? speed : 0) - H.speedNow) * Math.min(1, dt * 10);
        // knockback velocity
        H.pos.x += H.vel.x * dt; H.pos.z += H.vel.z * dt; H.vel.x *= Math.exp(-dt * 6); H.vel.z *= Math.exp(-dt * 6);
        // gravity + jump
        var g = SE.ground(H.pos.x, H.pos.z), wl = SE.water(H.pos.x, H.pos.z);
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
    var lean = 0;
    function animate(dt, wind) {
      var t = H.stT, sp = H.riding ? 0 : H.speedNow, walk = Math.min(1, sp / 3.6), run = Math.max(0, Math.min(1, (sp - 3.6) / 3.8));
      var s = Math.sin(H.phase), c = Math.cos(H.phase);
      var amp = 0.55 * walk + 0.35 * run;
      lean += ((run * 0.22 + walk * 0.05) - lean) * Math.min(1, dt * 6);
      hips.position.y = 0.98 - Math.abs(c) * 0.04 * walk - run * 0.05 + (H.riding ? -0.2 : 0);
      hips.rotation.set(0, s * 0.12 * walk, 0);
      chest.rotation.set(lean, -s * 0.18 * walk, 0);
      head.rotation.set(-lean * 0.6, s * 0.08 * walk, 0);
      lL.hip.rotation.set(-s * amp, 0, 0.02); lR.hip.rotation.set(s * amp, 0, -0.02);
      lL.kn.rotation.x = Math.max(0, c) * amp * 1.4 + 0.05; lR.kn.rotation.x = Math.max(0, -c) * amp * 1.4 + 0.05;
      aL.sh.rotation.set(s * amp * 0.9, 0, 0.12 + run * 0.1); aR.sh.rotation.set(-s * amp * 0.9, 0, -0.12 - run * 0.1);
      aL.el.rotation.x = -0.25 - run * 0.9; aR.el.rotation.x = -0.25 - run * 0.9;
      // breathing idle
      if (sp < 0.2 && !H.riding) { chest.rotation.x = Math.sin(t * 1.6) * 0.025; aL.sh.rotation.z = 0.12 + Math.sin(t * 1.6) * 0.02; }
      if (!H.onGround && !H.riding) { lL.hip.rotation.x = -0.6; lL.kn.rotation.x = 1.0; lR.hip.rotation.x = 0.2; lR.kn.rotation.x = 0.5; aL.sh.rotation.x = -0.8; aR.sh.rotation.x = -0.8; aL.sh.rotation.z = 0.5; aR.sh.rotation.z = -0.5; }
      // riding the skiff: braced stance, one hand on the boom
      if (H.riding) {
        lL.hip.rotation.set(-0.5, 0, 0.15); lL.kn.rotation.x = 0.8; lR.hip.rotation.set(0.25, 0, -0.15); lR.kn.rotation.x = 0.6;
        chest.rotation.set(0.15, 0.5, 0); aR.sh.rotation.set(-2.2, 0.3, -0.4); aR.el.rotation.x = -0.4; aL.sh.rotation.set(-0.4, 0, 0.6); aL.el.rotation.x = -0.6; hips.rotation.y = -0.6;
      }
      // dodge roll: tuck and spin forward
      if (H.dodgeT > 0) { var k = 1 - H.dodgeT / 0.55; hips.rotation.x = k * PI * 2; hips.position.y = 0.6 + Math.sin(k * PI) * 0.15; lL.hip.rotation.x = lR.hip.rotation.x = -1.4; lL.kn.rotation.x = lR.kn.rotation.x = 2; aL.sh.rotation.x = aR.sh.rotation.x = -1.2; }
      else hips.rotation.x = 0;
      // drinking from the canteen
      if (H.drinkT > 0) { aL.sh.rotation.set(-2.3, 0, 0.4); aL.el.rotation.x = -1.3; head.rotation.x = -0.4; }
      // the three swings: right-to-left, left-to-right, overhead
      var swinging = H.attackT > 0;
      if (swinging) {
        var p = 1 - H.attackT / H.attackDur, e = p < 0.3 ? p / 0.3 : 1, f = p < 0.3 ? 0 : Math.min(1, (p - 0.3) / 0.25);
        var ease = 1 - Math.pow(1 - f, 3);
        if (H.combo === 0) { aR.sh.rotation.set(-1.4, 0, -1.4 + ease * 2.0); aR.el.rotation.x = -0.6 + ease * 0.4; chest.rotation.y = 0.6 - ease * 1.3; blade.rotation.set(PI / 2, 0, 0); }
        else if (H.combo === 1) { aR.sh.rotation.set(-1.4, 0, 0.7 - ease * 2.2); aR.el.rotation.x = -0.3 - (1 - ease) * 0.5; chest.rotation.y = -0.6 + ease * 1.3; blade.rotation.set(PI / 2, 0, 0); }
        else { aR.sh.rotation.set(-2.9 + ease * 2.4, 0, -0.2); aR.el.rotation.x = -0.4; chest.rotation.x = -0.2 + ease * 0.5; aL.sh.rotation.set(-2.6 + ease * 2.2, 0, 0.2); }
        void e;
      } else blade.rotation.set(PI / 2, 0, 0);
      // the coat skirt follows the legs
      var pa = skirtG.attributes.position, arr = pa.array;
      var lAng = lL.hip.rotation.x, rAng = lR.hip.rotation.x;
      for (var i = 0; i < arr.length; i += 3) {
        var bx = skirtBase[i], by = skirtBase[i + 1], bz = skirtBase[i + 2], depth = Math.max(0, -by);
        var side = bx > 0 ? lAng : rAng, w = Math.abs(bx) / (Math.hypot(bx, bz) + 1e-4);
        var flare = 1 + run * 0.15 * depth + (H.dodgeT > 0 ? 0.3 : 0);
        var swing = -Math.sin(side) * depth * (0.35 + 0.65 * w) * 0.9;
        var flutter = Math.sin(t * 9 + bx * 10) * 0.012 * depth * (1 + (wind || 0));
        arr[i] = bx * flare; arr[i + 1] = by + Math.abs(swing) * 0.25; arr[i + 2] = bz * flare + swing - run * depth * 0.25 + flutter;
      }
      pa.needsUpdate = true; skirtG.computeVertexNormals();
      root.updateMatrixWorld(true);
      updateScarf(dt, wind || 0);
      updateTrail(swinging && H.attackT < H.attackDur * 0.72 && H.attackT > H.attackDur * 0.2);
    }
    var anchor = new V3(), anchor2 = new V3(), gravity = new V3(0, -3.5, 0), windV = new V3(), side = new V3(), up = new V3(0, 1, 0);
    function updateScarf(dt, wind) {
      anchor.set(0, 0.02, -0.1).applyMatrix4(head.matrixWorld);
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
    H.setVisible = function (v) { root.visible = v; scarfMesh.visible = v; };
    return H;
  };

  /* ---------------------------------------------------------------- the Sandreed sand-sailer */
  SE.Skiff = function (scene) {
    var Mw = new THREE.MeshStandardMaterial({ color: 0x8a6440, roughness: 0.75 }); SE.surface(Mw, { id: S.WOOD, local: true, bump: 1.4, scale: 1.5 });
    var Mdark = new THREE.MeshStandardMaterial({ color: 0x4a3424, roughness: 0.7 }); SE.surface(Mdark, { id: S.WOOD, local: true, scale: 1.5 });
    var Mb = new THREE.MeshStandardMaterial({ color: 0xc89a48, roughness: 0.3, metalness: 0.9 }); SE.surface(Mb, { id: S.BRASS, local: true, scale: 3 });
    var Ms = new THREE.MeshStandardMaterial({ color: 0xe8d8b8, roughness: 0.9, side: THREE.DoubleSide }); SE.surface(Ms, { id: S.CLOTH, local: true, scale: 1.4 });
    var Mstripe = new THREE.MeshStandardMaterial({ color: 0xc8502a, roughness: 0.9, side: THREE.DoubleSide }); SE.surface(Mstripe, { id: S.CLOTH, local: true, scale: 1.4 });
    var Mrope = new THREE.MeshStandardMaterial({ color: 0xb8a078, roughness: 1 });
    var root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    function mesh(g, m, p, x, y, z) { var me = new THREE.Mesh(g, m); me.position.set(x || 0, y || 0, z || 0); me.castShadow = true; me.receiveShadow = true; (p || body).add(me); return me; }
    // hull: a lofted canoe shape with a raised prow
    var hull = new THREE.BufferGeometry(), L = 6.2, NS = 18, NR = 10, hp = [], hi = [];
    for (var i = 0; i <= NS; i++) {
      var t = i / NS, z = (t - 0.5) * L, w = Math.pow(Math.sin(Math.min(1, t * 1.08) * PI), 0.6) * 0.62 + 0.02, dep = 0.38 * Math.sin(t * PI) + 0.06, rise = Math.pow(Math.max(0, t - 0.75) / 0.25, 2) * 0.5 + Math.pow(Math.max(0, 0.15 - t) / 0.15, 2) * 0.2;
      for (var j = 0; j <= NR; j++) { var a = j / NR * PI; hp.push(Math.cos(a) * w, -Math.sin(a) * dep + rise + 0.45, z); }
    }
    for (var i2 = 0; i2 < NS; i2++) for (var j2 = 0; j2 < NR; j2++) { var a0 = i2 * (NR + 1) + j2, a1 = a0 + 1, b0 = a0 + NR + 1, b1 = b0 + 1; hi.push(a0, b0, a1, a1, b0, b1); }
    hull.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); hull.setIndex(hi); hull.computeVertexNormals();
    var hm = mesh(hull, Mw); hm.material = Mw; hm.material.side = THREE.DoubleSide;
    // gunwale rails + deck slats
    [-1, 1].forEach(function (sd) { var pts = []; for (var i3 = 1; i3 < NS; i3++) { var t3 = i3 / NS; pts.push([sd * (Math.pow(Math.sin(Math.min(1, t3 * 1.08) * PI), 0.6) * 0.62 + 0.02), 0.45 + Math.pow(Math.max(0, t3 - 0.75) / 0.25, 2) * 0.5 + Math.pow(Math.max(0, 0.15 - t3) / 0.15, 2) * 0.2, (t3 - 0.5) * L]); } mesh(tube(pts, 0.035, 0.035, 30), Mdark); });
    for (var d = 0; d < 9; d++) { var dz = -2.0 + d * 0.48, dw = Math.pow(Math.sin(Math.min(1, (dz / L + 0.5) * 1.08) * PI), 0.6) * 1.1; var sl = new THREE.BoxGeometry(dw, 0.04, 0.4); mesh(sl, Mdark, body, 0, 0.32, dz); }
    // runners: two long curved skis on struts, and an outrigger
    [-1, 1].forEach(function (sd) {
      var pts = []; for (var r = 0; r <= 12; r++) { var tr = r / 12; pts.push([sd * 1.0, 0.06 + Math.pow(Math.max(0, tr - 0.8) / 0.2, 2) * 0.35, (tr - 0.5) * 5.4]); }
      mesh(tube(pts, 0.05, 0.05, 24), Mb);
      [-1.5, 0.9].forEach(function (zz) { mesh(tube([[sd * 1.0, 0.08, zz], [sd * 0.78, 0.3, zz], [sd * 0.5, 0.45, zz]], 0.04, 0.03, 6), Mdark); });
    });
    mesh(tube([[0, 0.5, -0.3], [-1.8, 0.4, -0.3], [-2.4, 0.15, -0.3]], 0.04, 0.03, 8), Mdark);
    var outr = mesh(G().lathe([[0, -0.9], [0.1, -0.7], [0.14, 0], [0.1, 0.7], [0, 0.9]], 8), Mw, body, -2.45, 0.15, -0.3); outr.rotation.x = PI / 2;
    // mast, boom and the lateen sail (vertex-animated cloth that fills with wind)
    mesh(G().cyl(0.07, 0.1, 5.4, 8), Mdark, body, 0, 0.35, 0.9);
    var yard = mesh(tube([[0, 0, 0], [0, 2.4, -1.4], [0, 4.6, -3.0]], 0.05, 0.03, 10), Mdark, body, 0, 1.2, 2.3);
    var boom = mesh(tube([[0, 0, 0], [0, 0, -3.4]], 0.05, 0.04, 4), Mdark, body, 0, 1.35, 1.0);
    void yard; void boom;
    var sailG = new THREE.BufferGeometry(), SW = 10, SH = 12, sp = [], si = [], suv = [];
    // triangle: luff along the yard, foot along the boom
    for (var y = 0; y <= SH; y++) for (var x = 0; x <= SW; x++) { sp.push(0, 0, 0); suv.push(x / SW, y / SH); }
    for (var y2 = 0; y2 < SH; y2++) for (var x2 = 0; x2 < SW; x2++) { var q0 = y2 * (SW + 1) + x2, q1 = q0 + 1, q2 = q0 + SW + 1, q3 = q2 + 1; si.push(q0, q2, q1, q1, q2, q3); }
    sailG.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sailG.setAttribute('uv', new THREE.Float32BufferAttribute(suv, 2)); sailG.setIndex(si);
    var sail = mesh(sailG, Ms, body); sail.frustumCulled = false;
    var stripe = mesh(new THREE.BufferGeometry().copy(sailG), Mstripe, body); stripe.frustumCulled = false; stripe.visible = false;
    function shapeSail(fill, flap, tm) {
      var p = sailG.attributes.position;
      for (var yy = 0; yy <= SH; yy++) for (var xx = 0; xx <= SW; xx++) {
        var u = xx / SW, v = yy / SH;                       // v: foot (0) to head (1); u: luff (0) to leech (1)
        var lu = new V3(0, 1.2 + v * 4.6 - v * v * 0.1, 2.3 - v * 3.0 - v * v * 0.2), foot = new V3(0, 1.35, 1.0 - u * 3.4);
        var pt = lu.clone().lerp(foot, u * (1 - v));
        var belly = Math.sin(u * PI) * Math.sin(Math.min(1, (1 - v) * 1.2) * PI * 0.9) * fill * 0.9;
        var fl = Math.sin(tm * 11 + u * 6 + v * 4) * flap * u * 0.08;
        p.setXYZ(yy * (SW + 1) + xx, pt.x + belly + fl, pt.y, pt.z);
      }
      p.needsUpdate = true; sailG.computeVertexNormals();
    }
    // a red band painted across the sail: reuse the same mesh with a vertex-colour free trick (second sail slice)
    // cargo baskets and brass lamp
    [[0.35, -1.6], [-0.35, -1.6], [0.0, -2.2]].forEach(function (cp, ci) { mesh(G().lathe([[0, 0], [0.26, 0], [0.32, 0.36], [0.3, 0.4], [0, 0.4]], 12), new THREE.MeshStandardMaterial({ color: [0xb8955a, 0xa8854a, 0xc8a56a][ci], roughness: 0.95 }), body, cp[0], 0.34, cp[1]); });
    var lamp = mesh(G().lathe([[0, 0], [0.08, 0], [0.12, 0.12], [0.06, 0.24], [0.02, 0.32], [0, 0.32]], 10), Mb, body, 0.0, 0.95, 2.9);
    var lampGlow = new THREE.PointLight(0xffb060, 0, 14, 2); lampGlow.position.set(0, 1.15, 2.9); body.add(lampGlow);
    var lampSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTex(), color: 0xffb060, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); lampSprite.scale.setScalar(0.8); lampSprite.position.set(0, 1.15, 2.9); body.add(lampSprite);
    void lamp;
    scene.add(root);

    var dust = null;
    var B = { root: root, pos: root.position, yaw: 0, speed: 0, vy: 0, air: false, pitch: 0, roll: 0, boost: 0, maxSpeed: 24, cargoCap: 6, sailFill: 0, mounted: false, t: 0 };
    B.setDust = function (p) { dust = p; };
    B.setUpgrades = function (lvSail, lvHull) { B.maxSpeed = 24 + lvSail * 3.5; B.cargoCap = 6 + lvHull * 4; stripe.visible = lvSail > 0; };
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
      shapeSail(B.sailFill, 1 - B.sailFill + (storm || 0), B.t);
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
