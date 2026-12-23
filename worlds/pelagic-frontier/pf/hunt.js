/* =====================================================================================
   PELAGIC FRONTIER · hunt: things to fight, things to ride, and the weather's voice.
   - The Wren's arc darts (hold left mouse): bolts of current that short out machines. Living
     animals are never targets
   - Crow drones: scrap-built sentries that nest near four deep sites
   - THE IRON MAW: an old dredging machine that never stopped, in the Dredger's Pit (south-east,
     about 140 m down). Break the lit joint on every raised arm, then shoot the open core. Three rounds
   - Riding: swim up to a Veilwing or a Mossback and hold on (E). It goes where you look

   Easy by design: shots are slow and glow red, slams are announced by a white arm, and the Wren's
   hull knits itself together when nothing has hit it for a few seconds.

   main.js calls: PF.buildHunt(scene, api) -> { update, interact, marks, onPing, journal }
   OC only on unique keys: nest-<id>, nests-all, maw-1, ride-first.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, PF = window.PF, S = PF.SITES, U = OASIS.util, X = K.xf, PI = Math.PI, V3 = THREE.Vector3;
  var a = new V3(), b = new V3(), c = new V3(), UP = new V3(0, 1, 0), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), SC = new V3(), HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
  function cyl(p, q, h, s) { return new THREE.CylinderGeometry(p, q, h, s || 10); }
  function box(w, h, d) { return new THREE.BoxGeometry(w, h, d); }
  function glow(color, size, op) { var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTex(), color: color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(size); return s; }

  PF.DEN = { x: 540, z: 640 };
  PF.buildHunt = function (scene, api) {
    var save = api.save, hud = api.hud, H = {}, SV = save.hunt = save.hunt || {}; SV.nests = SV.nests || {}; SV.maw = SV.maw || 0; SV.kills = SV.kills || 0;
    var hurtT = 99;
    function vol(p, r) { return U.clamp(1 - p.distanceTo(api.camPos()) / r, 0, 1); }
    function hurt(k, why) {   // what an enemy hit costs; never the last sliver of hull in one blow
      var w = api.wren, d = api.diver; hurtT = 0; api.shake(0.7); api.flash(0.5); K.audio.thud(0.7); K.audio.noise(0.3, { vol: 0.1, type: 'lowpass', freq: 700, slide: 120 });
      if (api.piloting()) w.hull = Math.max(0, w.hull - k); else d.hp = Math.max(0, d.hp - k * 1.4);
      if (why && api.piloting()) hud.toast(why + ' Hull <b>' + Math.round(w.hull * 100) + '%</b>');
    }

    /* ---------------------------------------------------------------- bolts: ours blue, theirs red */
    var bolts = [], NB = 90, boltM = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), NB); boltM.frustumCulled = false; boltM.userData.noCull = true; boltM.count = 0; scene.add(boltM);
    boltM.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NB * 3), 3);
    var muz = glow(0x8fe8ff, 3, 0); scene.add(muz); var hitL = new THREE.PointLight(0x9fe8ff, 0, 26, 2); scene.add(hitL);
    var rings = [], ringG = new THREE.RingGeometry(0.86, 1, 40);
    for (var i = 0; i < 8; i++) { var rm = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); rm.visible = false; scene.add(rm); rings.push({ m: rm, t: 9, s: 1 }); }
    function pop(p, s, col) { var r = rings.shift(); rings.push(r); r.m.position.copy(p); r.m.material.color.set(col || 0x9fe8ff); r.t = 0; r.s = s; r.m.visible = true; }
    function boom(p, s) { pop(p, s * 3, 0xffc890); pop(p, s * 5, 0x9fe8ff); api.bubble(p, Math.round(40 * s), s * 2.2, 0.16); hitL.position.copy(p); hitL.color.set(0xffc080); hitL.intensity = 5 * s; var v = vol(p, 160); if (v > 0.02) { K.audio.thud(v); K.audio.noise(0.9, { vol: 0.2 * v, type: 'lowpass', freq: 420, slide: 50 }); } api.shake(0.5 * v * s); }

    var fireT = 0, dmgOf = function () { return api.darts() * (SV.maw ? 1.5 : 1); };
    function targets() { var L = []; drones.forEach(function (d) { if (d.alive && d.near) L.push({ p: d.g.position, r: 1.3, hit: function (n) { hitDrone(d, n); } }); }); maw.targets(L); return L; }
    function fire(cam) {
      var w = api.wren; if (w.battery < 0.03) { hud.toast('Battery too low for the darts'); fireT = 1; return; }
      fireT = 0.2; w.battery = Math.max(0, w.battery - 0.0012);
      var dir = a.set(0, 0, -1).applyQuaternion(cam.quaternion), org = b.set(Math.sin(w.yaw) * 2.6, 0.1, Math.cos(w.yaw) * 2.6).add(w.pos), best = null, bs = 0.2;
      targets().forEach(function (t) { c.subVectors(t.p, cam.position); var L = c.length(); if (L > 95) return; var an = Math.acos(U.clamp(c.dot(dir) / L, -1, 1)) - Math.atan(t.r / L); if (an < bs) { bs = an; best = t; } });
      var aim = best ? c.copy(best.p) : c.copy(cam.position).addScaledVector(dir, 80), v = aim.sub(org).normalize().multiplyScalar(62);
      bolts.push({ p: org.clone(), v: v.clone().add(w.vel), ours: true, life: 1.7, tg: best }); muz.position.copy(org); muz.material.opacity = 0.9;
      K.audio.tone(1250, 0.12, { type: 'triangle', vol: 0.045, slide: 320 }); K.audio.noise(0.08, { vol: 0.03, type: 'highpass', freq: 2600, verb: false });
    }
    function orb(p, dir, sp, dmg) { if (bolts.length < NB) bolts.push({ p: p.clone(), v: dir.clone().normalize().multiplyScalar(sp), ours: false, life: 7, dmg: dmg }); }
    function updateBolts(dt, me) {
      var T = null, n = 0;
      for (var i = bolts.length - 1; i >= 0; i--) {
        var q = bolts[i], dead = false; q.life -= dt;
        if (q.ours && q.tg) { c.subVectors(q.tg.p, q.p).normalize().multiplyScalar(q.v.length()); q.v.lerp(c, Math.min(1, dt * 7)); }
        q.p.addScaledVector(q.v, dt);
        if (q.life <= 0 || q.p.y > 0) dead = true; else if (q.p.y < PF.height(q.p.x, q.p.z) + 0.1) { dead = true; pop(q.p, 1, q.ours ? 0x9fe8ff : 0xff6a4a); }
        if (!dead && q.ours) { T = T || targets(); for (var j = 0; j < T.length; j++) if (T[j].p.distanceTo(q.p) < T[j].r + 0.9) { dead = true; pop(q.p, 1.6); hitL.position.copy(q.p); hitL.color.set(0x9fe8ff); hitL.intensity = 2.5; K.audio.tone(760, 0.07, { type: 'square', vol: 0.025, slide: 300 }); T[j].hit(dmgOf()); T = null; break; } }
        else if (!dead && q.p.distanceTo(me) < (api.piloting() ? 2.1 : 0.9)) { dead = true; pop(q.p, 2, 0xff7a5a); hurt(q.dmg, 'Hit!'); }
        if (dead) bolts.splice(i, 1);
      }
      bolts.forEach(function (q) { var o = q.ours; Q.setFromUnitVectors(UP, a.copy(q.v).normalize()); SC.set(o ? 0.075 : 0.3, o ? 0.85 : 0.3, o ? 0.075 : 0.3); boltM.setMatrixAt(n, M4.compose(q.p, Q, SC)); boltM.instanceColor.setXYZ(n, o ? 1.4 : 5.5, o ? 4.6 : 0.9, o ? 6.5 : 0.5); n++; });
      boltM.count = n; boltM.instanceMatrix.needsUpdate = true; boltM.instanceColor.needsUpdate = true;
      rings.forEach(function (r) { if (!r.m.visible) return; r.t += dt * 2.6; if (r.t > 1) { r.m.visible = false; return; } r.m.scale.setScalar(r.s * (0.2 + r.t)); r.m.material.opacity = (1 - r.t) * 0.9; r.m.quaternion.copy(api.camera().quaternion); });
      muz.material.opacity = Math.max(0, muz.material.opacity - dt * 9); hitL.intensity = Math.max(0, hitL.intensity - dt * 14);
    }

    /* ---------------------------------------------------------------- Crow drones */
    var droneG = (function () {
      var it = [{ geo: PF.loft({ st: [[1.05, 0.5, 0.42, 0.42, 0], [0.8, 0.66, 0.56, 0.56, 0], [0.2, 0.74, 0.62, 0.6, 0], [-0.5, 0.5, 0.44, 0.44, 0], [-1.0, 0.2, 0.2, 0.2, 0]], rings: 16, seg: 18 }), color: 0x3a3d40, m: 'metal' }];
      it.push({ geo: X(new THREE.TorusGeometry(0.52, 0.09, 8, 22), 0, 0, 1.0), color: 0x8a5a34 }); it.push({ geo: X(new THREE.SphereGeometry(0.36, 14, 10), 0, 0, 0.86), color: 0xff3a22, emissive: 1.6 });
      it.push({ geo: X(new THREE.TorusGeometry(0.76, 0.05, 6, 24), 0, 0, 0.15), color: 0xa8442c });
      [0, 1, 2, 3].forEach(function (k) { var an = k * PI / 2 + PI / 4; it.push({ geo: X(new THREE.TorusGeometry(0.3, 0.06, 6, 16), Math.cos(an) * 0.98, Math.sin(an) * 0.86, -0.35), color: 0x7a5232 }); for (var q = 0; q < 3; q++) it.push({ geo: X(box(0.54, 0.06, 0.02), Math.cos(an) * 0.98, Math.sin(an) * 0.86, -0.35, 0, 0, q * PI / 3), color: 0x202224 }); it.push({ geo: X(box(0.5, 0.08, 0.12), Math.cos(an) * 0.66, Math.sin(an) * 0.6, -0.3, 0, 0, an), color: 0x4a4a48 }); });
      it.push({ geo: X(cyl(0.02, 0.03, 0.8, 5), 0.15, 0.95, -0.2, -0.3, 0, 0), color: 0x2a2a2a }); it.push({ geo: X(new THREE.SphereGeometry(0.06, 8, 6), 0.15, 1.33, -0.32), color: 0xff5a3a, emissive: 1.4 });
      [-1, 1].forEach(function (s) { it.push({ geo: X(cyl(0.05, 0.07, 0.9, 7).rotateX(PI / 2), s * 0.42, -0.5, 0.8), color: 0x2a2c2e }); it.push({ geo: X(new THREE.ConeGeometry(0.12, 0.4, 6).rotateX(PI / 2), s * 0.42, -0.5, 1.35), color: 0x8a8a86 }); });
      return PF.mergeC(it);
    })(), droneM = PF.mat({ merged: true, glow: 3.2, roughness: 0.5, metalness: 0.55, env: 1.4, rim: [0.03, 0.06, 0.07], tri: { t: 'rust', s: 1.4, k: 0.8, g: 1.25, local: true } });
    var T0 = PF.TRENCH, NESTS = [{ id: 'gate', name: 'the Drowned Gate', x: S.gate.x + 34, z: S.gate.z - 26, up: 12, n: 2 }, { id: 'ostrel', name: 'Ostrel', x: S.ostrel.x + 62, z: S.ostrel.z + 40, up: 15, n: 3 }, { id: 'vents', name: 'the Ember Vents', x: S.vents.x + 50, z: S.vents.z + 45, up: 14, n: 3 }, { id: 'trench', name: 'the Trench lip', x: T0.ax - 25, z: T0.az + 25, up: 16, n: 4 }], drones = [];
    NESTS.forEach(function (n) { n.y = Math.max(PF.height(n.x, n.z) + n.up, -190); n.pos = new V3(n.x, n.y, n.z); for (var i = 0; i < n.n; i++) { var g = new THREE.Group(), m = new THREE.Mesh(droneG, droneM); m.scale.setScalar(1.15); m.castShadow = true; g.add(m); var gl = glow(0xff5030, 3.4, 0.5); gl.position.z = 1.1; g.add(gl); g.visible = false; scene.add(g); drones.push({ g: g, nest: n, ph: i * 2.1, hp: 30, alive: true, vel: new V3(), fireT: 3 + i * 1.6, hot: 0, flash: 0, gl: gl, near: false }); } });
    function quiet(n) { return SV.nests[n.id] === save.day; }
    drones.forEach(function (d) { d.alive = !quiet(d.nest); d.g.position.copy(d.nest.pos); });
    function hitDrone(d, n) {
      d.hp -= n; d.hot = 12; d.flash = 1; d.vel.addScaledVector(a.subVectors(d.g.position, api.wren.pos).normalize(), 4);
      if (d.hp > 0) return; d.alive = false; d.g.visible = false; boom(d.g.position, 1); SV.kills++; save.sv += 6; hud.toast('Drone scrapped: <b>+6</b> salvage');
      if (!drones.some(function (q) { return q.nest === d.nest && q.alive; })) { SV.nests[d.nest.id] = save.day; SV['c_' + d.nest.id] = 1; save.sv += 20; hud.center('+20 salvage', 'NEST CLEARED', 2600); K.audio.success(); K.oc.earn(10, 'Cleared the drone nest at ' + d.nest.name, 'nest-' + d.nest.id); if (NESTS.every(function (q) { return SV['c_' + q.id]; })) K.oc.earn(30, 'Cleared every Crow drone nest', 'nests-all'); }
      api.persist();
    }
    function updateDrones(dt, t, me, under) {
      var alert = 0;
      drones.forEach(function (d) {
        if (!d.alive) { if (!quiet(d.nest) && d.nest.pos.distanceTo(me) > 220) { d.alive = true; d.hp = 30; d.g.position.copy(d.nest.pos); d.hot = 0; } return; }
        var p = d.g.position, L = p.distanceTo(me); d.near = L < 150; d.g.visible = p.distanceTo(api.camPos()) < 170; if (L > 260) return;
        if (under && L < 40 && !api.sailing()) d.hot = Math.max(d.hot, 5); d.hot -= dt; if (L > 90 || !under) d.hot = Math.min(d.hot, 0);
        var an = t * 0.35 + d.ph; if (d.hot > 0) { alert++; a.set(me.x + Math.cos(an) * 17, me.y + 2.5 + Math.sin(an * 1.7) * 4, me.z + Math.sin(an) * 17); } else a.set(d.nest.x + Math.cos(an * 0.6) * 13, d.nest.y + Math.sin(an) * 2.5, d.nest.z + Math.sin(an * 0.6) * 13);
        a.y = Math.min(-3, Math.max(a.y, PF.height(a.x, a.z) + 3)); b.subVectors(a, p); var bl = b.length(); b.multiplyScalar(Math.min(1, 7.5 / Math.max(bl, 0.01)) * (d.hot > 0 ? 1 : 0.45)); d.vel.lerp(b, 1 - Math.exp(-dt * 1.8)); p.addScaledVector(d.vel, dt); if (PF.pushOutSolids) PF.pushOutSolids(p, 1.2);
        drones.forEach(function (o) { if (o === d || !o.alive || o.nest !== d.nest) return; a.subVectors(p, o.g.position); var q = a.length(); if (q < 4 && q > 0.01) p.addScaledVector(a, (4 - q) / q * 0.5); });
        if (d.hot > 0) a.subVectors(me, p); else a.copy(d.vel); var yaw = Math.atan2(a.x, a.z), pit = -Math.atan2(a.y, Math.hypot(a.x, a.z) || 1);
        d.yaw = K.dampAngle(d.yaw || 0, yaw, 4, dt); d.g.rotation.set(pit, d.yaw, Math.sin(t * 1.3 + d.ph) * 0.15, 'YXZ'); d.flash = Math.max(0, d.flash - dt * 4);
        d.gl.material.opacity = 0.35 + d.flash; if (d.hot <= 0) return;
        d.fireT -= dt; if (d.fireT < 0.7) d.gl.material.opacity = 0.5 + 0.5 * Math.sin(t * 30); d.gl.scale.setScalar(d.fireT < 0.7 ? 6 : 3.4);
        if (d.fireT <= 0 && L < 60) { d.fireT = 4.2 + Math.random() * 2.4; orb(b.set(0, 0, 1.6).applyQuaternion(d.g.quaternion).add(p), a.subVectors(me, p), 13, 0.045); K.audio.tone(210, 0.25, { type: 'sawtooth', vol: 0.035 * vol(p, 90), slide: 90 }); }
      });
      return alert;
    }

    /* ---------------------------------------------------------------- the Iron Maw */
    var maw = (function () {
      var D = PF.DEN, fy = PF.height(D.x, D.z), NA = 8, NS = 20, g = new THREE.Group(); g.position.set(D.x, fy, D.z); scene.add(g);
      var it = [], r = K.rng(666);
      var prof = [[9.2, -1.2], [9.6, 0.4], [8.8, 2.4], [7.2, 4.6], [6.2, 6.4], [5.6, 7.2], [4.9, 7.1], [4.4, 5.2], [3.6, 3.2], [0.1, 2.4]].map(function (q) { return new THREE.Vector2(q[0], q[1]); });
      it.push({ geo: new THREE.LatheGeometry(prof, 48), color: 0x8a6048, m: 'rust' });
      for (var i = 0; i < 16; i++) { var an = i / 16 * PI * 2; it.push({ geo: X(box(0.5, 6.6, 0.7), Math.cos(an) * 8.0, 3.0, Math.sin(an) * 8.0, 0, -an, 0.42), color: 0x5a4436 }); for (var q = 0; q < 5; q++) it.push({ geo: X(new THREE.SphereGeometry(0.17, 6, 5), Math.cos(an + 0.13) * (9.55 - q * 0.72), 0.6 + q * 1.35, Math.sin(an + 0.13) * (9.55 - q * 0.72)), color: 0xa88868 }); }
      for (i = 0; i < 22; i++) { an = i / 22 * PI * 2; it.push({ geo: X(new THREE.ConeGeometry(0.42, 2.6, 5), Math.cos(an) * 5.0, 7.9, Math.sin(an) * 5.0, Math.sin(an) * 0.5, 0, -Math.cos(an) * -0.5), color: 0xb0a89a }); }
      for (i = 0; i < 6; i++) { an = i * 1.05 + 0.3; it.push({ geo: X(cyl(0.5, 0.6, 5 + r() * 3, 10), Math.cos(an) * 7.4, 7 + r() * 1.5, Math.sin(an) * 7.4, Math.sin(an) * 0.3, 0, -Math.cos(an) * 0.3), color: 0x4a4440 }); }
      for (i = 0; i < 40; i++) { an = r() * 6.28; var d = 14 + r() * 26, hx = Math.cos(an) * d, hz = Math.sin(an) * d, hy = PF.height(D.x + hx, D.z + hz) - fy; it.push({ geo: X(i % 3 ? box(0.6 + r() * 3, 0.3 + r(), 1 + r() * 5) : cyl(0.5 + r() * 0.8, 0.5 + r() * 0.8, 2 + r() * 5, 10), hx, hy + 0.4, hz, r() * 0.7, r() * 6, r() * 0.8), color: [0x8a5a40, 0x6a5a50, 0x7a6a58, 0x5a6a70][i % 4] }); }
      for (i = 0; i < 5; i++) { an = i * 1.256; hx = Math.cos(an) * 36; hz = Math.sin(an) * 36; hy = PF.height(D.x + hx, D.z + hz) - fy; it.push({ geo: X(cyl(0.25, 0.4, 13, 8), hx, hy + 6, hz, 0.12 * Math.sin(an), 0, 0.1), color: 0x6a4a3a }); it.push({ geo: X(new THREE.SphereGeometry(0.5, 10, 8), hx, hy + 12.7, hz), color: 0xffb050, emissive: 1.4 }); }
      var body = new THREE.Mesh(PF.mergeC(it), PF.mat({ merged: true, glow: 3, roughness: 0.75, metalness: 0.35, side: THREE.DoubleSide, tri: { t: 'rust', s: 5, k: 1, g: 1.35, local: true } })); body.castShadow = body.receiveShadow = true; g.add(body);
      var coreM = new THREE.MeshBasicMaterial({ color: 0x331008 }), core = new THREE.Mesh(new THREE.IcosahedronGeometry(2.7, 3), coreM), coreP = new V3(D.x, fy + 5.2, D.z); core.position.y = 5.2; g.add(core); var coreG = glow(0xff7a3a, 22, 0); coreG.position.y = 6; g.add(coreG);
      var coreL = PF.siteLight(0xff8a4a, 0.8, 75, 1.6, D.x, fy + 10, D.z);
      // lids that close over the core
      var lids = [], lidG = PF.mergeC([{ geo: new THREE.SphereGeometry(5.1, 14, 10, 0, PI / 2, 0, PI / 2.15), color: 0x7a5a48 }, { geo: new THREE.TorusGeometry(5.1, 0.22, 6, 14, PI / 2).rotateX(PI / 2).rotateY(PI / 2).rotateY(-PI / 2), color: 0xa88868 }]), lidM = PF.mat({ merged: true, glow: 0, roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide, tri: { t: 'rust', s: 3, k: 1, g: 1.3, local: true } });
      for (i = 0; i < 4; i++) { var h = new THREE.Group(); h.position.y = 5.6; h.rotation.y = i * PI / 2; var l = new THREE.Mesh(lidG, lidM); l.castShadow = true; h.add(l); g.add(h); lids.push(l); }
      // arms: hydraulic links along a curve
      var link = K.merge([{ geo: cyl(0.78, 0.92, 1.05, 12), color: 0x86644e }, { geo: X(new THREE.TorusGeometry(0.98, 0.16, 6, 14).rotateX(PI / 2), 0, -0.42, 0), color: 0x4e4640 }, { geo: X(cyl(0.16, 0.16, 1.2, 6), 0.95, 0, 0), color: 0xa8a49a }, { geo: X(cyl(0.16, 0.16, 1.2, 6), -0.95, 0, 0), color: 0xa8a49a }, { geo: X(new THREE.ConeGeometry(0.2, 0.7, 5).rotateX(PI / 2), 0, 0, 1.05), color: 0x9a9488 }]);
      var arms = new THREE.InstancedMesh(link, PF.mat({ merged: true, glow: 0, roughness: 0.6, metalness: 0.4, tri: { t: 'rust', s: 2.5, k: 0.9, g: 1.35, local: true } }), NA * NS); arms.frustumCulled = false; arms.userData.noCull = true; arms.castShadow = true; scene.add(arms);
      var claw = K.merge([0, 1, 2].map(function (k) { var an = k * 2.094; return { geo: X(new THREE.ConeGeometry(0.4, 3.2, 6), Math.cos(an) * 0.75, 1.3, Math.sin(an) * 0.75, Math.sin(an) * 0.35, 0, -Math.cos(an) * -0.35), color: 0xb0a898 }; }).concat([{ geo: cyl(0.9, 0.7, 0.8, 12), color: 0x5e4c42 }]));
      var claws = new THREE.InstancedMesh(claw, PF.mat({ merged: true, glow: 0, roughness: 0.45, metalness: 0.6, tri: { t: 'rust', s: 2, k: 0.8, g: 1.35, local: true } }), NA); claws.frustumCulled = false; claws.userData.noCull = true; claws.castShadow = true; scene.add(claws);
      var A = []; for (i = 0; i < NA; i++) { var nm = new THREE.MeshBasicMaterial({ color: 0x220a06 }), nd = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 10), nm), ng = glow(0xffa040, 9, 0); nd.add(ng); scene.add(nd); an = (i + 0.5) / NA * PI * 2; A.push({ an: an, node: nd, nm: nm, ng: ng, on: false, hp: 0, st: 'rest', t: 0, tip: new V3(D.x + Math.cos(an) * 20, fy + 1, D.z + Math.sin(an) * 20), goal: new V3(), aim: new V3(), P0: new V3(D.x + Math.cos(an) * 8.4, fy + 1.4, D.z + Math.sin(an) * 8.4), P1: new V3(), flash: 0 }); }
      var B = { on: false, round: 0, open: 0, hp: 0, max: 0, slamT: 3, orbT: 6, flash: 0, lid: 0, defeated: false, far: 0 };
      var ui = document.createElement('div'); ui.id = 'pf-boss'; ui.innerHTML = '<b>THE IRON MAW</b><div><i></i></div><small></small>'; document.getElementById('pf-hud').appendChild(ui);
      function solids() { for (var k = 0; k < 6; k++) { var q = k * 1.047; PF.solids.push({ x: D.x + Math.cos(q) * 4.8, y: fy + 1.8, z: D.z + Math.sin(q) * 4.8, r: 4.6 }); } }
      solids();
      function armsUp(n) { A.forEach(function (m, k) { m.on = k * n % NA < n; m.hp = 34; m.st = 'idle'; m.t = Math.random() * 6; }); }
      function start() { B.on = true; B.round = 0; B.max = 3; B.hp = 3; armsUp(3); B.open = 0; B.slamT = 4; B.orbT = 8; B.far = 0; hud.center('the old dredger wakes', 'THE IRON MAW', 3200); hud.toast('Hold <b>left mouse</b>: arc darts. Break the <b>glowing joints</b> on its arms'); K.audio.tone(55, 3, { type: 'sawtooth', vol: 0.09, slide: 38 }); K.audio.tone(82, 3.4, { type: 'sawtooth', vol: 0.06, slide: 55 }); api.shake(1.2); }
      function stop() { B.on = false; B.open = 0; A.forEach(function (m) { m.on = false; m.st = 'rest'; }); ui.className = ''; }
      function win() {
        stop(); B.defeated = true; var first = !SV.maw; SV.maw++; SV.mawDay = save.day; var pay = first ? 250 : 120; save.sv += pay; for (var k = 0; k < 5; k++) (function (k) { setTimeout(function () { boom(a.set(D.x + (Math.random() - 0.5) * 12, fy + 3 + Math.random() * 7, D.z + (Math.random() - 0.5) * 12).clone(), 1.8); }, k * 380); })(k);
        setTimeout(function () { hud.center('+' + pay + ' salvage', 'THE IRON MAW IS STILL', 4600); K.audio.success(); if (first) setTimeout(function () { hud.toast('You fitted a piece of its core to the Wren: arc darts hit <b>half again as hard</b>', 'good'); }, 4800); }, 1900);
        K.oc.earn(75, 'Stopped the Iron Maw', 'maw-1'); api.persist();
      }
      function hitCore(n) { B.hp -= n / 130; B.flash = 1; if (B.hp <= B.max - B.round - 1) { B.hp = B.max - B.round - 1; B.round++; B.open = 0; boom(coreP, 2); if (B.round >= B.max) { win(); return; } armsUp(3 + B.round * 2); hud.center('it raises more arms', 'ROUND ' + (B.round + 1), 2200); } }
      function hitArm(m, n) { m.hp -= n; m.flash = 1; if (m.hp > 0) return; m.on = false; m.st = 'limp'; boom(m.node.position, 1.2); if (!A.some(function (q) { return q.on; })) { B.open = 16; hud.center('shoot the core', 'IT IS OPEN', 2000); K.audio.tone(330, 0.5, { type: 'triangle', vol: 0.08, slide: 660 }); } }
      return {
        S: B, A: A, pos: coreP, start: start, win: win,
        targets: function (L) { if (!B.on) return; A.forEach(function (m) { if (m.on) L.push({ p: m.node.position, r: 1.5, hit: function (n) { hitArm(m, n); } }); }); if (B.open > 0) L.push({ p: coreP, r: 3.4, hit: hitCore }); },
        update: function (dt, t, me, under) {
          var L = coreP.distanceTo(me), vis = coreP.distanceTo(api.camPos()) < 230; g.visible = arms.visible = claws.visible = vis; A.forEach(function (m) { m.node.visible = vis; }); if (!vis) { if (B.on) stop(); return; }
          if (B.defeated && SV.mawDay !== save.day && L > 150) B.defeated = false;
          if (!B.on && !B.defeated && SV.mawDay !== save.day && L < 52 && under && api.piloting()) start();
          if (B.on) { B.far = L > 85 || !api.piloting() ? B.far + dt : 0; if (B.far > 6) { stop(); hud.toast('The Iron Maw settles back into the silt'); } }
          if (B.open > 0) { B.open -= dt; if (B.open <= 0 && B.on) { armsUp(2 + B.round); hud.toast('The core closed. Break the arms again'); } }
          B.lid = K.damp(B.lid, B.open > 0 ? 1 : 0, 3, dt); lids.forEach(function (l) { l.rotation.set(-B.lid * 1.15, 0, B.lid * 1.15); });
          B.flash = Math.max(0, B.flash - dt * 5); var pu = 0.6 + 0.4 * Math.sin(t * (B.on ? 5 : 1.2)), hot = B.on ? 1 : B.defeated ? 0.04 : 0.35; coreM.color.setRGB((2.6 * pu + B.flash * 5) * hot + 0.05, (0.9 * pu + B.flash * 4) * hot + 0.02, (0.25 * pu + B.flash * 3) * hot); core.rotation.y = t * 0.6; coreG.material.opacity = hot * (0.25 + B.lid * 0.5) * pu; coreL.intensity = hot * (1.2 + B.lid * 3) + 0.15;
          // choose a slam
          if (B.on && B.open <= 0) {
            B.slamT -= dt; if (B.slamT <= 0) { var best = null, bd = 1e9; A.forEach(function (m) { if (!m.on || m.st !== 'idle') return; var q = m.tip.distanceTo(me); if (q < bd) { bd = q; best = m; } }); if (best && L < 42) { best.st = 'aim'; best.t = 0; B.slamT = 5.2 - B.round * 0.7; K.audio.tone(120, 1.1, { type: 'sawtooth', vol: 0.05, slide: 320 }); } else B.slamT = 1; }
            B.orbT -= dt; if (B.orbT <= 0) { B.orbT = 8 - B.round; for (var k = 0, n = 6 + B.round * 2; k < n; k++) { var q = k / n * 6.28 + t; a.subVectors(me, coreP).normalize(); b.set(Math.cos(q), Math.sin(q * 2) * 0.4, Math.sin(q)).multiplyScalar(0.55).add(a); orb(c.copy(coreP).setY(coreP.y + 5), b, 11, 0.04); } K.audio.tone(95, 0.7, { type: 'square', vol: 0.05, slide: 60 }); }
          }
          A.forEach(function (m, k) {
            var ca = Math.cos(m.an), sa = Math.sin(m.an), up2 = 13; m.t += dt; m.flash = Math.max(0, m.flash - dt * 5);
            if (m.st === 'idle') { m.goal.set(D.x + ca * (19 + Math.sin(t * 0.5 + k) * 3) + Math.cos(t * 0.7 + k * 2) * 3, fy + 13 + Math.sin(t * 0.8 + k * 1.7) * 4, D.z + sa * (19 + Math.sin(t * 0.5 + k) * 3) + Math.sin(t * 0.7 + k * 2) * 3); m.tip.lerp(m.goal, 1 - Math.exp(-dt * 1.6)); up2 = 15; }
            else if (m.st === 'aim') { m.aim.subVectors(me, m.P0); var al = Math.min(28, m.aim.length()); m.aim.normalize().multiplyScalar(al).add(m.P0); m.goal.copy(m.aim); m.goal.y += 14; m.tip.lerp(m.goal, 1 - Math.exp(-dt * 3)); up2 = 20; if (m.t > 1.5) { m.st = 'slam'; m.t = 0; m.hit = false; } }
            else if (m.st === 'slam') { m.goal.copy(m.aim); m.goal.y = Math.max(fy, m.goal.y - 5); m.tip.lerp(m.goal, 1 - Math.exp(-dt * 9)); up2 = 11; if (!m.hit && m.t < 0.6 && m.tip.distanceTo(me) < 3.8) { m.hit = true; hurt(0.09, 'Slammed!'); api.wren.vel.addScaledVector(a.subVectors(me, coreP).normalize(), 13); } if (m.t > 0.35 && !m.boomed) { m.boomed = true; api.shake(0.5 * vol(m.tip, 70)); K.audio.thud(0.7 * vol(m.tip, 90)); api.bubble(m.tip, 14, 2.5, 0.12); } if (m.t > 1.6) { m.st = m.on ? 'idle' : 'limp'; m.boomed = false; } }
            else { m.goal.set(D.x + ca * 25, PF.height(D.x + ca * 25, D.z + sa * 25) + 1, D.z + sa * 25); m.tip.lerp(m.goal, 1 - Math.exp(-dt * 1.1)); up2 = 4; }
            m.P1.set((m.P0.x + m.tip.x) / 2 + ca * 5, Math.max(m.P0.y, m.tip.y * 0.5 + m.P0.y * 0.5) + up2 * 0.55, (m.P0.z + m.tip.z) / 2 + sa * 5);
            var len = m.P0.distanceTo(m.P1) + m.P1.distanceTo(m.tip);
            for (var s = 0; s <= NS; s++) {
              var u = s / NS, v = 1 - u, wob = Math.sin(t * 2 + u * 7 + k) * u * v * 1.6; a.set(v * v * m.P0.x + 2 * u * v * m.P1.x + u * u * m.tip.x - sa * wob, v * v * m.P0.y + 2 * u * v * m.P1.y + u * u * m.tip.y, v * v * m.P0.z + 2 * u * v * m.P1.z + u * u * m.tip.z + ca * wob);
              b.set(2 * v * (m.P1.x - m.P0.x) + 2 * u * (m.tip.x - m.P1.x), 2 * v * (m.P1.y - m.P0.y) + 2 * u * (m.tip.y - m.P1.y), 2 * v * (m.P1.z - m.P0.z) + 2 * u * (m.tip.z - m.P1.z)).normalize(); Q.setFromUnitVectors(UP, b);
              var th = 1.25 * (1 - u * 0.62); SC.set(th, len / NS * 1.02, th); if (s < NS) arms.setMatrixAt(k * NS + s, M4.compose(a, Q, SC)); else claws.setMatrixAt(k, M4.compose(a, Q, SC.set(0.9, 0.9, 0.9)));
              if (s === Math.round(NS * 0.72)) m.node.position.copy(a);
            }
            var w = m.st === 'aim' ? 1 : 0, on = m.on ? 1 : 0, f = m.flash; m.nm.color.setRGB(0.12 + on * (3.2 + w * 3) + f * 5, 0.05 + on * (1.5 + w * 4.5) + f * 5, 0.03 + on * (0.3 + w * 5) + f * 5); m.ng.material.opacity = on * (0.45 + w * 0.4 * (0.5 + 0.5 * Math.sin(t * 26))); m.node.scale.setScalar(1 + f * 0.25 + on * 0.06 * Math.sin(t * 6 + k));
          });
          arms.instanceMatrix.needsUpdate = claws.instanceMatrix.needsUpdate = true;
          if (B.on) { ui.className = 'on'; ui.querySelector('i').style.width = (B.hp / B.max * 100).toFixed(1) + '%'; var nA = A.filter(function (m) { return m.on; }).length; ui.querySelector('small').textContent = B.open > 0 ? 'CORE OPEN · ' + Math.ceil(B.open) + ' s' : nA + (nA === 1 ? ' joint left' : ' joints left'); }
        }
      };
    })();
    PF.pois.push({ id: 'den', name: 'The Dredger\'s Pit', x: PF.DEN.x, y: maw.pos.y, z: PF.DEN.z, r: 75, oc: 30, minDepth: 60, note: 'Wreckage raked into circles. Something down here is still digging.' });

    /* ---------------------------------------------------------------- riding */
    var ride = null;
    function letGo(msg) { if (!ride) return; ride.rider = null; ride = null; api.diver.riding = false; if (msg) hud.toast(msg); }
    H.riding = function () { return ride; }; H.letGo = letGo;
    function updateRide(dt, io) {
      var d = api.diver; if (!ride) return; if (api.piloting() || api.sailing() || d.hp <= 0) { letGo(); return; }
      var inp = io.input, R = ride.rider, fast = !io.suspended && (inp.down('ShiftLeft') || inp.down('ShiftRight')), go = io.suspended ? 0.4 : inp.down('KeyS') ? 0.15 : inp.down('KeyW') ? 1 : 0.55;
      R.yaw = K.dampAngle(R.yaw, io.camYaw + PI, 1.5, dt); R.pitch = K.damp(R.pitch, U.clamp((io.camPitch - 0.15) * 1.1, -0.9, 0.9), 1.8, dt); R.speed = K.damp(R.speed, ride.rideV * go * (fast ? 1.5 : 1), 1.2, dt);
      if (!io.suspended && inp.hit('Space')) letGo('You let go');
    }
    H.placeRider = function (dt) { var d = api.diver; if (!ride) return; var o = ride.seat; a.set(0, o[0], o[1]).applyEuler(ride.mesh.rotation); d.pos.copy(ride.pos).add(a); d.pos.y -= 0.35; d.vel.set(Math.sin(ride.rider.yaw), 0, Math.cos(ride.rider.yaw)).multiplyScalar(ride.rider.speed); d.yaw = ride.rider.yaw; d.body = K.damp(d.body, 1.35 + ride.rider.pitch * 0.8, 5, dt); d.o2 = Math.min(1, d.o2 + dt * 0.006); };

    /* ---------------------------------------------------------------- hooks for main.js */
    H.interact = function (p) {
      if (api.piloting() || api.sailing()) return null;
      if (ride) return { prompt: '<kbd>E</kbd> / <kbd>Space</kbd> Let go · look to steer · <kbd>Shift</kbd> faster', act: function () { letGo('You let go'); } };
      if (api.diver.mode !== 'swim') return null; var best = null, bd = 5.2;
      api.life.swimmers.forEach(function (s) { if (s.sp !== 'veilwing' && s.sp !== 'mossback') return; var d = s.pos.distanceTo(p); if (d < bd) { bd = d; best = s; } });
      if (!best) return null; var ray = best.sp === 'veilwing';
      return { prompt: '<kbd>E</kbd> Hold on to the ' + (ray ? 'Veilwing' : 'Mossback'), act: function () { ride = best; best.rider = { yaw: best.yaw, pitch: 0, speed: 2 }; best.rideV = ray ? 7.5 : 4.2; best.seat = ray ? [0.55, 0.1] : [0.75, -0.1]; api.diver.riding = true; hud.toast(ray ? 'The Veilwing carries you. Look where you want to go' : 'The Mossback does not mind. Look where you want to go'); K.audio.tone(262, 0.9, { type: 'sine', vol: 0.05, slide: 392 }); K.oc.earn(10, 'Rode a sea creature', 'ride-first'); } };
    };
    H.marks = function (p) { var m = []; if (maw.S.on) maw.A.forEach(function (q) { if (q.on) m.push({ x: q.node.position.x, z: q.node.position.z, c: '#ff9a4a', l: '' }); }); return m; };
    H.onPing = function (p, R) { var m = []; NESTS.forEach(function (n) { if (!quiet(n) && n.pos.distanceTo(p) < R) m.push({ x: n.x, z: n.z, c: '#ff6a5a', l: 'DRONES ' + Math.round(n.pos.distanceTo(p)) + 'm', ttl: 25 }); }); if (SV.mawDay !== save.day && maw.pos.distanceTo(p) < R * 1.6) m.push({ x: maw.pos.x, z: maw.pos.z, c: '#ff9a4a', l: 'SOMETHING BIG ' + Math.round(maw.pos.distanceTo(p)) + 'm', ttl: 25 }); return m; };
    H.journal = function () { return '<h4>MACHINES</h4><ul class="ups"><li>Drones scrapped<span>' + SV.kills + '</span></li><li>Nests cleared<span>' + NESTS.filter(function (n) { return SV['c_' + n.id]; }).length + ' / ' + NESTS.length + '</span></li><li>The Iron Maw<span>' + (SV.maw ? 'stopped ' + SV.maw + (SV.maw > 1 ? ' times' : ' time') : 'still digging') + '</span></li></ul>'; };
    H.nestsDone = function () { return NESTS.filter(function (n) { return SV['c_' + n.id]; }).length; }; H.mawDone = function () { return SV.maw > 0; };
    H.nearestNest = function (p) { var L = NESTS.filter(function (n) { return !SV['c_' + n.id]; }); L.sort(function (x, y) { return x.pos.distanceTo(p) - y.pos.distanceTo(p); }); return L[0] ? L[0].pos : null; };
    H.maw = maw; H.drones = drones; H.NESTS = NESTS; H.bolts = bolts;

    H.update = function (dt, t, io) {
      var me = a.copy(api.piloting() ? api.wren.pos : api.diver.pos).clone(); if (!api.piloting()) me.y += 0.8; var under = me.y < -1.5;
      hurtT += dt; fireT -= dt;
      if (api.piloting() && hurtT > 7 && api.wren.overDepth <= 0 && api.wren.hull < 1) api.wren.hull = Math.min(1, api.wren.hull + dt * 0.02);   // the hull knits itself
      if (api.piloting() && !api.wren.surfaced && !io.suspended && fireT <= 0 && (io.input.mouse.down[0] || io.input.pad.rt > 0.9)) fire(io.camera);
      updateRide(dt, io); var al = updateDrones(dt, t, me, under); maw.update(dt, t, me, under); updateBolts(dt, me);
      H.threat = maw.S.on || al > 0; H.aim = api.piloting() && !api.wren.surfaced && (H.threat || fireT > -3);
    };
    return H;
  };

  /* ---------------------------------------------------------------- squalls you can hear, rain you can see */
  PF.buildStorm = function (scene) {
    var N = 1400, g = new THREE.BufferGeometry(), p = new Float32Array(N * 6), s = new Float32Array(N * 2), r = K.rng(4);
    for (var i = 0; i < N; i++) { var x = r(), y = r(), z = r(); p.set([x, y, z, x, y, z], i * 6); s[i * 2] = 0; s[i * 2 + 1] = 1; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aE', new THREE.BufferAttribute(s, 1));
    var m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uCam: { value: new V3() }, uA: { value: 0 }, uW: { value: new THREE.Vector2() } },
      vertexShader: 'attribute float aE; uniform float uT; uniform vec3 uCam; uniform vec2 uW; varying float vA; void main(){ vec3 B = vec3(44.0, 26.0, 44.0), v = vec3(uW.x, -27.0, uW.y); vec3 q = position * B + v * uT; vec3 rel = mod(q - uCam + B * 0.5, B) - B * 0.5; vec3 w = uCam + rel - v * 0.026 * aE; vA = (1.0 - smoothstep(0.7, 1.0, length(rel.xz) / 22.0)) * step(0.0, w.y) * (0.4 + 0.6 * aE); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
      fragmentShader: 'uniform float uA; varying float vA; void main(){ gl_FragColor = vec4(0.75, 0.84, 0.9, vA * uA * 0.42); }' })); m.frustumCulled = false; m.visible = false; m.renderOrder = 7; scene.add(m);
    var rain = K.audio.loop({ freq: 1500, type: 'highpass', lfo: 0.3, vol: 0.16 });
    PF.weather.onBolt = function () { var d = 0.4 + Math.random() * 2.2, v = (PF.env.under ? 0.35 : 1) * (1.2 - d * 0.35); setTimeout(function () { K.audio.noise(2.6, { vol: 0.24 * v, type: 'lowpass', freq: 260, slide: 45 }); K.audio.thud(0.8 * v); }, d * 1000); };
    PF.updateStorm = function (t, cam) { var k = PF.ss(0.3, 0.9, PF.weather.k), on = k > 0.02 && cam.y > -0.5; m.visible = on; var u = m.material.uniforms; u.uT.value = t % 1000; u.uCam.value.copy(cam); u.uA.value = k; if (PF.wind) u.uW.value.set(-Math.sin(PF.wind.from) * PF.wind.spd * 0.7, -Math.cos(PF.wind.from) * PF.wind.spd * 0.7); rain.set(cam.y > -0.5 ? k : k * 0.12, cam.y > -0.5 ? 1500 : 400); };
  };
})();
