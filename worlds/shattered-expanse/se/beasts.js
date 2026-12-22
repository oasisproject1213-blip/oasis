/* =====================================================================================
   SHATTERED EXPANSE · creatures.
   Dromal      long-necked, shell-backed pack beasts that carry the caravans along the trade roads
   Glassback   burrowing desert crabs with fused-glass spines; they erupt from the sand when you come close
   The Duneborn a colossal sand wyrm that breaches in the Ember Sea (the tall dunes in the east). It can't be
               fought, only outrun.
   The Hollow Sentinel  the guardian of the Vault of Rain: carved stone blocks orbiting a violet core.
   ===================================================================================== */
(function () {
  'use strict';
  var SE = window.SE, K = OASIS.Kit, S = SE.S, PI = Math.PI, P = SE.PLACES, V3 = THREE.Vector3;
  function G() { return SE.geo; }
  function sm(color, surf, o) { o = o || {}; var m = new THREE.MeshStandardMaterial({ color: color, roughness: o.rough == null ? 0.8 : o.rough, metalness: o.metal || 0, emissive: o.em || 0, emissiveIntensity: o.emI || 1, transparent: !!o.transparent, opacity: o.opacity == null ? 1 : o.opacity }); if (surf) SE.surface(m, { id: surf, local: true, scale: o.scale || 2, bump: o.bump || 1.5, fade: 40 }); return m; }
  function tube(pts, r0, r1, seg, rad) {
    var c = new THREE.CatmullRomCurve3(pts.map(function (p) { return new V3(p[0], p[1], p[2]); })), sgs = seg || 10, rs = rad || 8;
    var g = new THREE.TubeGeometry(c, sgs, 1, rs, false), pa = g.attributes.position, cp = new V3(), v = new V3();
    for (var i = 0; i < pa.count; i++) { var t = Math.floor(i / (rs + 1)) / sgs; c.getPoint(t, cp); v.fromBufferAttribute(pa, i).sub(cp).multiplyScalar(r0 + (r1 - r0) * t); pa.setXYZ(i, cp.x + v.x, cp.y + v.y, cp.z + v.z); }
    g.computeVertexNormals(); return g;
  }
  function addM(g, m, parent, x, y, z) { var me = new THREE.Mesh(g, m); me.position.set(x || 0, y || 0, z || 0); me.castShadow = true; me.receiveShadow = true; parent.add(me); return me; }

  /* ---------------------------------------------------------------- Dromal */
  var DM = null;
  function dromalMats() {
    if (DM) return DM;
    DM = { hide: sm(0xb08a62, S.HIDE, { scale: 1.6 }), belly: sm(0xd8c0a0, S.HIDE, { scale: 2 }), shell: sm(0x6a5a48, S.ROCK, { scale: 1.2, bump: 2.4, rough: 0.7 }), cloth: [0xc8502a, 0x2c4a8c, 0xd89a2a, 0x2a9a98].map(function (c) { return sm(c, S.CLOTH, { scale: 3 }); }), wood: sm(0x7a5a3e, S.WOOD, { scale: 2 }), brass: sm(0xc89a48, S.BRASS, { metal: 0.85, rough: 0.35, scale: 4 }), eye: new THREE.MeshStandardMaterial({ color: 0x1a1008, roughness: 0.1 }) };
    return DM;
  }
  function makeDromal(scene, seed) {
    var M = dromalMats(), r = K.rng(seed), root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.position.y = 2.2;
    // barrel body: a lathe along z
    var bg = G().lathe([[0.0, -1.5], [0.5, -1.35], [0.85, -0.9], [0.95, 0], [0.9, 0.7], [0.7, 1.2], [0.4, 1.45], [0.0, 1.55]], 18); bg.rotateX(PI / 2);
    var bp = bg.attributes.position; for (var i = 0; i < bp.count; i++) { var y = bp.getY(i); bp.setY(i, y * (y < 0 ? 0.95 : 0.85)); } bg.computeVertexNormals();
    addM(bg, M.hide, body);
    // the shell-hump: a ribbed carapace plate over the back
    var sh = G().dome(1.0, 'ribbed', 16); sh.scale(1.05, 0.7, 1.45); addM(sh, M.shell, body, 0, 0.45, -0.05);
    // neck + head
    var neck = addM(tube([[0, 0.2, 1.2], [0, 1.0, 1.75], [0, 1.9, 1.95]], 0.36, 0.2, 10), M.hide, body);
    var head = new THREE.Group(); head.position.set(0, 1.95, 2.0); body.add(head);
    var hg = new THREE.SphereGeometry(0.28, 14, 10); hg.scale(0.8, 0.75, 1.6); hg.translate(0, -0.02, 0.28); addM(hg, M.hide, head);
    addM(new THREE.SphereGeometry(0.15, 10, 8).scale(1, 0.8, 1.2), M.belly, head, 0, -0.1, 0.62);
    [-1, 1].forEach(function (sd) { addM(new THREE.SphereGeometry(0.045, 8, 6), M.eye, head, sd * 0.17, 0.08, 0.38); var ear = addM(new THREE.ConeGeometry(0.07, 0.32, 6), M.hide, head, sd * 0.16, 0.2, 0.0); ear.rotation.set(-0.8, 0, sd * 0.9); });
    void neck;
    // legs: long, double-jointed
    var legs = [];
    [[-0.55, 0.95], [0.55, 0.95], [-0.55, -0.95], [0.55, -0.95]].forEach(function (lp, li) {
      var hip = new THREE.Group(); hip.position.set(lp[0], -0.2, lp[1]); body.add(hip);
      addM(tube([[0, 0.2, 0], [0, -0.5, 0.08], [0, -1.05, 0]], 0.24, 0.13, 6), M.hide, hip);
      var kn = new THREE.Group(); kn.position.y = -1.05; hip.add(kn);
      addM(tube([[0, 0, 0], [0, -0.5, -0.05], [0, -0.95, 0]], 0.11, 0.08, 6), M.hide, kn);
      addM(G().lathe([[0, 0], [0.16, 0], [0.13, 0.12], [0.08, 0.18], [0, 0.18]], 10), M.shell, kn, 0, -1.05, 0.02);
      legs.push({ hip: hip, kn: kn, ph: li < 2 ? 0 : PI, sd: li % 2 ? 1 : -1 });
    });
    // tail
    addM(tube([[0, 0.1, -1.4], [0, -0.3, -1.8], [0, -0.8, -1.9]], 0.12, 0.03, 8), M.hide, body);
    // cargo: saddle blanket, panniers, rolled rugs, jars
    var cl = M.cloth[seed % 4];
    var blanket = G().cloth(2.2, 2.0, 0.6, 5); blanket.rotateY(PI / 2); addM(blanket, cl, body, 0, 1.25, 0);
    [-1, 1].forEach(function (sd) { var pan = addM(G().lathe([[0, 0], [0.32, 0], [0.38, 0.6], [0.34, 0.66], [0, 0.66]], 12), M.wood, body, sd * 1.05, -0.1, 0.1); pan.scale.set(1, 1, 1.5); addM(G().pot(seed + sd), M.cloth[(seed + 1) % 4], body, sd * 1.0, 0.55, -0.5); });
    var rug = addM(new THREE.CylinderGeometry(0.2, 0.2, 2.2, 12), M.cloth[(seed + 2) % 4], body, 0, 1.45, -0.6); rug.rotation.z = PI / 2;
    // brass bell at the neck
    addM(G().lathe([[0, 0], [0.1, 0], [0.08, 0.12], [0.03, 0.2], [0, 0.2]], 10), M.brass, body, 0, 0.9, 1.5).rotation.x = PI;
    root.scale.setScalar(0.95 + r() * 0.15);
    scene.add(root);
    return { root: root, body: body, head: head, legs: legs, phase: r() * 6 };
  }
  function animDromal(d, dt, speed, t) {
    d.phase += dt * speed * 1.9;
    var s = speed > 0.05 ? 1 : 0;
    d.legs.forEach(function (L) { var a = Math.sin(d.phase + L.ph + (L.sd > 0 ? PI * 0.5 : 0)); L.hip.rotation.x = a * 0.45 * s; L.kn.rotation.x = Math.max(0, -Math.cos(d.phase + L.ph + (L.sd > 0 ? PI * 0.5 : 0))) * 0.8 * s; });
    d.body.position.y = 2.2 + Math.abs(Math.sin(d.phase)) * 0.06 * s;
    d.body.rotation.z = Math.sin(d.phase) * 0.04 * s;
    d.head.rotation.x = Math.sin(t * 0.7 + d.phase * 0.1) * 0.15 + (s ? Math.sin(d.phase * 2) * 0.05 : 0.2);
    d.head.rotation.y = Math.sin(t * 0.4 + d.phase) * 0.3 * (1 - s * 0.7);
  }

  /* caravans walk the trade roads, with handlers on foot */
  SE.Caravans = function (c, folk) {
    var scene = c.scene;
    var ROUTES = [
      [P.ashwell, P.kettle, P.meridan], [P.meridan, P.kettle, P.ashwell], [P.kettle, { x: -480, z: -120 }, { x: -700, z: 100 }, P.ashwell], [P.meridan, P.arch, { x: 760, z: 280 }, P.meridan]
    ].map(function (pts) { return pts.map(function (p) { return new V3(p.x, 0, p.z); }); });
    var list = [];
    ROUTES.forEach(function (route, ri) {
      var beasts = []; for (var b = 0; b < 3; b++) beasts.push(makeDromal(scene, ri * 7 + b));
      var handlers = [folk.crowd.add({ skin: '#a8744e', top: '#8a7a5a', bottom: '#5a4a3a', coat: '#7a6a50', hat: true, hatColor: '#c8b898', prop: true, propColor: '#7a5a3e' }), folk.crowd.add({ skin: '#c89670', top: '#a89a7a', bottom: '#4a5a6a', coat: '#4a5a6a', hat: true, hatColor: '#d8c8a8' })];
      list.push({ route: route, seg: 0, t: ri * 0.3, beasts: beasts, handlers: handlers, dir: 1, pause: 0, trail: [], name: ['The Saffir salt caravan', 'The Wellkeeper water train', 'The glass-traders', 'The spice road caravan'][ri] });
    });
    var tmp = new V3();
    function pointAt(cv, dist) {
      // walk back along the route from the leader by "dist" metres using the recorded trail
      var tr = cv.trail; var acc = 0;
      for (var i = tr.length - 1; i > 0; i--) { var a = tr[i], b = tr[i - 1], l = a.distanceTo(b); if (acc + l >= dist) { return tmp.copy(a).lerp(b, (dist - acc) / l); } acc += l; }
      return tmp.copy(tr[0] || cv.lead);
    }
    return {
      list: list,
      update: function (dt, t, hero) {
        list.forEach(function (cv) {
          var A = cv.route[cv.seg], B = cv.route[(cv.seg + 1) % cv.route.length];
          if (!cv.lead) { cv.lead = A.clone(); cv.lead.x += 20; cv.lead.z += 20; }
          var speed = 2.4;
          if (cv.pause > 0) { cv.pause -= dt; speed = 0; }
          else {
            tmp.copy(B).sub(cv.lead).setY(0); var d = tmp.length();
            if (d < 30) { cv.seg = (cv.seg + 1) % cv.route.length; cv.pause = 25; }
            else { tmp.normalize(); cv.lead.addScaledVector(tmp, speed * dt); var probe = cv.lead.clone(); if (SE.collide(probe, 2.0)) { cv.lead.x += tmp.z * speed * dt * 2; cv.lead.z -= tmp.x * speed * dt * 2; } }
          }
          var last = cv.trail[cv.trail.length - 1];
          if (!last || last.distanceTo(cv.lead) > 0.5) { cv.trail.push(cv.lead.clone()); if (cv.trail.length > 80) cv.trail.shift(); }
          var dh = cv.lead.distanceTo(hero.pos);
          var vis = dh < 260;
          cv.beasts.forEach(function (b, i) {
            b.root.visible = vis; if (!vis) return;
            var p = pointAt(cv, 3 + i * 5.5).clone(), ahead = pointAt(cv, 1 + i * 5.5).clone();
            b.root.position.set(p.x, SE.ground(p.x, p.z), p.z);
            var yaw = Math.atan2(ahead.x - p.x, ahead.z - p.z); if (isFinite(yaw) && ahead.distanceTo(p) > 0.1) b.root.rotation.y = K.dampAngle(b.root.rotation.y, yaw, 4, dt);
            animDromal(b, dt, speed, t);
          });
          cv.handlers.forEach(function (h, i) { if (!h) return; var p = pointAt(cv, i === 0 ? 0 : 19).clone(); var side = i === 0 ? 1.6 : -1.6; var yaw = cv.beasts[0].root.rotation.y; h.pos.set(p.x + Math.cos(yaw) * side, 0, p.z - Math.sin(yaw) * side); h.pos.y = SE.ground(h.pos.x, h.pos.z); h.yaw = yaw; h.speed = speed; h.pose = speed > 0 ? 'walk' : 'idle'; h.visible = vis; });
          cv.pos = cv.beasts[1].root.position;
        });
      }
    };
  };

  /* ---------------------------------------------------------------- Glassbacks */
  SE.Glassbacks = function (c) {
    var scene = c.scene, list = [];
    var M = { shell: sm(0x8a6a4a, S.ROCK, { scale: 2.4, bump: 2, rough: 0.6 }), leg: sm(0x5a4434, S.HIDE, { scale: 3 }), glass: new THREE.MeshStandardMaterial({ color: 0x8adcf0, roughness: 0.05, metalness: 0.2, emissive: 0x2a8aa8, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }), eye: new THREE.MeshBasicMaterial({ color: 0xffb040, toneMapped: false }) };
    var bodyG = new THREE.SphereGeometry(1, 20, 14); (function () { var p = bodyG.attributes.position; for (var i = 0; i < p.count; i++) { var y = p.getY(i); p.setY(i, y > 0 ? y * 0.55 : y * 0.3); p.setZ(i, p.getZ(i) * 1.25); p.setX(i, p.getX(i) * (1 + (K.noise2(p.getX(i) * 3, p.getZ(i) * 3) - 0.5) * 0.15)); } bodyG.computeVertexNormals(); })();
    var spineG = []; for (var s = 0; s < 4; s++) { var g = new THREE.ConeGeometry(0.16, 1.1, 5); g.translate(0, 0.55, 0); spineG.push(g); }
    var dust = K.Particles(scene, 600, { normal: true });
    function make(x, z, size, tag) {
      var root = new THREE.Group(), body = new THREE.Group(); root.add(body);
      addM(bodyG, M.shell, body);
      for (var i = 0; i < 9; i++) { var sp = addM(spineG[i % 4], M.glass, body, (i % 3 - 1) * 0.45, 0.35, (Math.floor(i / 3) - 1) * 0.5); sp.rotation.set(-0.5 + Math.floor(i / 3) * 0.1, 0, (i % 3 - 1) * -0.5); sp.scale.setScalar(0.6 + (i * 37 % 10) / 15); }
      [-1, 1].forEach(function (sd) { addM(new THREE.SphereGeometry(0.08, 8, 6), M.eye, body, sd * 0.28, 0.2, 1.15); });
      var legs = [];
      for (var l = 0; l < 6; l++) {
        var sd = l < 3 ? -1 : 1, zz = (l % 3 - 1) * 0.55, hip = new THREE.Group(); hip.position.set(sd * 0.8, 0, zz); body.add(hip);
        addM(tube([[0, 0, 0], [sd * 0.6, 0.45, 0], [sd * 1.2, -0.5, 0]], 0.09, 0.04, 6, 6), M.leg, hip);
        legs.push({ hip: hip, sd: sd, ph: l * 1.1 });
      }
      var claws = [];
      [-1, 1].forEach(function (sd) { var cg = new THREE.Group(); cg.position.set(sd * 0.55, 0, 1.15); body.add(cg); addM(tube([[0, 0, 0], [sd * 0.3, 0.2, 0.5], [sd * 0.15, 0.1, 1.0]], 0.12, 0.06, 6, 6), M.leg, cg); var pin = new THREE.SphereGeometry(0.28, 10, 8); pin.scale(0.7, 0.45, 1.3); addM(pin, M.shell, cg, sd * 0.15, 0.1, 1.2); claws.push(cg); });
      root.scale.setScalar(size); scene.add(root);
      var e = { root: root, body: body, legs: legs, claws: claws, pos: root.position, home: new V3(x, 0, z), size: size, hp: 60 * size, maxHp: 60 * size, alive: true, r: 1.1 * size, name: size > 1.6 ? 'Elder Glassback' : 'Glassback', kind: 'glassback', st: 'buried', t: 0, cd: 0, yaw: Math.random() * 6, stagger: 0, tag: tag || '', phase: 0, boss: false, leash: 50 };
      root.position.set(x, SE.ground(x, z) - 1.5 * size, z); root.visible = false;
      e.hit = function (dmg, from, heavy) {
        if (!e.alive || e.st === 'buried') return; e.hp -= dmg; e.stagger = heavy ? 0.5 : 0.15; if (e.st === 'buried' || e.st === 'rise') e.st = 'chase';
        for (var i = 0; i < 8; i++) dust.spawn(e.pos.x, e.pos.y + 1, e.pos.z, (Math.random() - 0.5) * 6, Math.random() * 5, (Math.random() - 0.5) * 6, 0x8adcf0, 0.6, 0.18, 9, 1);
        if (e.hp <= 0) { e.alive = false; e.st = 'dead'; e.t = 0; if (SE.onBeastKill) SE.onBeastKill(e); K.audio.noise(0.6, { vol: 0.12, type: 'highpass', freq: 3000, slide: 6000 }); }
      };
      list.push(e); SE.enemies.push(e); return e;
    }
    // nests: the glass basin, the bone field, the eastern dunes and the plateau rifts
    var r = K.rng(66);
    [[P.basin.x, P.basin.z, 7, 70], [P.bones.x, P.bones.z, 4, 60], [700, 300, 3, 90], [-200, -650, 3, 60], [180, -300, 3, 70], [-760, -460, 3, 60], [960, -420, 2, 40]].forEach(function (n, ni) {
      for (var i = 0; i < n[2]; i++) { var a = r() * 6.28, d = 10 + r() * n[3]; var x = n[0] + Math.cos(a) * d, z = n[1] + Math.sin(a) * d; if (SE.nearPlace(x, z, 0.8) && ni > 1) continue; make(x, z, i === 0 && ni < 2 ? 1.9 : 0.9 + r() * 0.5, 'nest' + ni); }
    });
    var tmp = new V3();
    return {
      list: list,
      update: function (dt, t, hero) {
        list.forEach(function (e) {
          var hp = hero.pos, dx = hp.x - e.pos.x, dz = hp.z - e.pos.z, dist = Math.sqrt(dx * dx + dz * dz);
          if (dist > 200 && e.st !== 'dead') { e.root.visible = e.st !== 'buried' && dist < 300; return; }
          e.t += dt; e.cd -= dt; e.stagger = Math.max(0, e.stagger - dt);
          var g = SE.ground(e.pos.x, e.pos.z), sz = e.size, speed = 0;
          if (e.st === 'buried') {
            e.root.visible = false;
            if (!hero.riding && dist < 16 + sz * 4 && !hero.dead) { e.st = 'rise'; e.t = 0; e.root.visible = true; K.audio.noise(0.9, { vol: 0.14, type: 'lowpass', freq: 500, slide: 120 }); for (var i = 0; i < 40; i++) dust.spawn(e.pos.x + (Math.random() - 0.5) * 3 * sz, g, e.pos.z + (Math.random() - 0.5) * 3 * sz, (Math.random() - 0.5) * 5, 4 + Math.random() * 6, (Math.random() - 0.5) * 5, 0xd8b080, 1.4, 1.2 + Math.random(), 7, 1.2); if (SE.onBeastAggro) SE.onBeastAggro(e); }
          } else if (e.st === 'rise') {
            e.pos.y = g - 1.5 * sz * Math.max(0, 1 - e.t / 0.9); e.body.rotation.x = -0.4 * (1 - e.t / 0.9); if (e.t > 0.9) e.st = 'chase';
          } else if (e.st === 'dead') {
            e.body.rotation.z = Math.min(PI, e.t * 4); e.pos.y = g - Math.max(0, e.t - 3) * 0.4; if (e.t > 8) { e.root.visible = false; }
            return;
          } else {
            var want = Math.atan2(dx, dz);
            var homeD = Math.hypot(e.pos.x - e.home.x, e.pos.z - e.home.z);
            if (homeD > e.leash || hero.dead) { want = Math.atan2(e.home.x - e.pos.x, e.home.z - e.pos.z); speed = 4; if (homeD < 3) { e.st = 'buried'; e.hp = e.maxHp; } }
            else if (e.stagger > 0) speed = 0;
            else if (e.st === 'wind') { speed = 0; e.claws.forEach(function (cl, i) { cl.rotation.x = -0.9 * (1 - e.wind / 0.6); }); e.wind -= dt; if (e.wind <= 0) { e.st = 'chase'; e.cd = 1.4; e.claws.forEach(function (cl) { cl.rotation.x = 0.4; }); if (dist < 2.6 * sz + 0.6) { if (hero.hurt(8 + sz * 7, e.pos)) { if (SE.onPlayerHit) SE.onPlayerHit(8 + sz * 7, e); } } K.audio.noise(0.12, { vol: 0.08, type: 'bandpass', freq: 2600 }); } }
            else if (dist > 2.2 * sz) speed = 5.2 + (sz < 1.3 ? 1 : 0);
            else if (e.cd <= 0) { e.st = 'wind'; e.wind = 0.6; K.audio.tone(600, 0.12, { type: 'square', vol: 0.03, slide: 900 }); }
            e.yaw = K.dampAngle(e.yaw, want, 6, dt);
            e.pos.x += Math.sin(e.yaw) * speed * dt; e.pos.z += Math.cos(e.yaw) * speed * dt; SE.collide(e.pos, 0.8 * sz, e.pos.y + 0.5);
            e.pos.y = g; e.body.rotation.x = 0;
            if (speed > 0 && Math.random() < dt * 8) dust.spawn(e.pos.x, g + 0.1, e.pos.z, (Math.random() - 0.5) * 2, 0.8, (Math.random() - 0.5) * 2, 0xd8b890, 0.8, 0.6, 1, 2);
          }
          e.phase += dt * (speed > 0 ? 12 : 1.5);
          e.legs.forEach(function (L) { L.hip.rotation.y = Math.sin(e.phase + L.ph) * 0.35 * (speed > 0 ? 1 : 0.15); L.hip.rotation.z = Math.max(0, Math.cos(e.phase + L.ph)) * 0.3 * L.sd * (speed > 0 ? 1 : 0); });
          e.body.position.y = 0.55 + Math.abs(Math.sin(e.phase * 2)) * 0.03;
          e.root.rotation.y = e.yaw;
          e.telegraph = e.st === 'wind' ? 1 - e.wind / 0.6 : 0;
        });
        dust.update(dt, c.stage.height * 0.9);
      }
    };
  };

  /* ---------------------------------------------------------------- the Duneborn (sand wyrm) */
  SE.Wyrm = function (c) {
    var scene = c.scene, N = 44, segs = [];
    var M = sm(0x9a6a4a, S.HIDE, { scale: 0.6, bump: 2.5, rough: 0.6 }), Mspine = sm(0x4a3a30, S.ROCK, { scale: 1 }), Mmaw = new THREE.MeshStandardMaterial({ color: 0x3a1210, roughness: 0.5, emissive: 0x401008 });
    var segG = new THREE.SphereGeometry(1, 18, 12); segG.scale(1, 1, 1.4);
    var plateG = G().dome(1, 'ribbed', 12); plateG.scale(1.05, 0.6, 1.3);
    var root = new THREE.Group(); scene.add(root);
    for (var i = 0; i < N; i++) {
      var r = 4.2 * (1 - Math.pow(i / N, 1.6) * 0.75) * (i < 3 ? 0.85 + i * 0.05 : 1);
      var g = new THREE.Group(); addM(segG, M, g).scale.setScalar(r); var pl = addM(plateG, Mspine, g, 0, r * 0.55, 0); pl.scale.setScalar(r);
      if (i % 2 === 0) { var sp = addM(new THREE.ConeGeometry(r * 0.18, r * 0.9, 5), Mspine, g, 0, r * 1.25, 0); sp.rotation.x = -0.4; }
      root.add(g); segs.push({ g: g, r: r });
    }
    // head: a ring maw with inward teeth
    var maw = addM(new THREE.TorusGeometry(3.4, 1.0, 10, 20), Mmaw, segs[0].g, 0, 0, 3.6); void maw;
    for (var t = 0; t < 16; t++) { var a = t / 16 * PI * 2, tooth = addM(new THREE.ConeGeometry(0.3, 1.6, 5), Mspine, segs[0].g, Math.cos(a) * 3, Math.sin(a) * 3, 4.0); tooth.rotation.set(PI / 2, 0, 0); tooth.lookAt(segs[0].g.localToWorld(new V3(0, 0, 3))); }
    root.visible = false;
    var dust = K.Particles(scene, 900, { normal: true });
    var W = { active: false, t: 0, cd: 90, center: new V3(), dir: new V3(), path: [], dangerous: false, warned: false };
    function deepDunes(x, z) { return x + z * 0.35 > 380 && Math.abs(x) < 1100 && Math.abs(z) < 1100 && !SE.nearPlace(x, z, 1.4); }
    W.update = function (dt, hero) {
      W.cd -= dt;
      if (!W.active) {
        if (W.cd <= 0 && deepDunes(hero.pos.x, hero.pos.z) && Math.random() < dt * 0.15) {
          W.active = true; W.t = 0; W.warned = false;
          var yaw = Math.random() * 6.28; W.dir.set(Math.sin(yaw), 0, Math.cos(yaw));
          W.center.copy(hero.pos).addScaledVector(W.dir, -40 - Math.random() * 25); W.center.x += (Math.random() - 0.5) * 30; W.center.z += (Math.random() - 0.5) * 30;
          root.visible = true; if (W.onRumble) W.onRumble();
        }
        return;
      }
      W.t += dt;
      var dur = 9, Lpath = 150;
      // the head travels along an arc that rises from the sand, and dives back in
      for (var i = 0; i < N; i++) {
        var s = W.t * 22 - i * 3.0;                         // distance along path
        var u = s / Lpath, px = W.center.x + W.dir.x * s, pz = W.center.z + W.dir.z * s, gy = SE.ground(px, pz);
        var h = Math.sin(Math.max(0, Math.min(1, u)) * PI) * 26 - 8 + (u < 0 || u > 1 ? -20 : 0);
        var s2 = s + 1, u2 = s2 / Lpath, h2 = Math.sin(Math.max(0, Math.min(1, u2)) * PI) * 26 - 8;
        var seg = segs[i]; seg.g.position.set(px, gy + h, pz);
        seg.g.lookAt(px + W.dir.x, gy + h2, pz + W.dir.z);
        seg.g.visible = gy + h + seg.r > SE.ground(px, pz) - 1;
        // sand spray where the body breaks the surface
        if (Math.abs(h) < seg.r && Math.random() < 0.35) dust.spawn(px + (Math.random() - 0.5) * 6, gy, pz + (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 8, 6 + Math.random() * 10, (Math.random() - 0.5) * 8, 0xd8b080, 2.2, 2.5 + Math.random() * 2, 6, 0.6);
        // danger to the player
        if (i % 3 === 0 && !hero.dead) { var dx = hero.pos.x - px, dz = hero.pos.z - pz, dy = hero.pos.y + 1 - (gy + h); if (dx * dx + dz * dz + dy * dy < (seg.r + 1.6) * (seg.r + 1.6)) { if (hero.hurt(30, seg.g.position)) { if (W.onHit) W.onHit(); if (hero.riding && W.onThrow) W.onThrow(); } } }
      }
      if (W.t > dur + 6) { W.active = false; root.visible = false; W.cd = 120 + Math.random() * 120; }
      dust.update(dt, c.stage.height * 0.9);
    };
    W.root = root;
    return W;
  };

  /* ---------------------------------------------------------------- the Hollow Sentinel */
  SE.Sentinel = function (c, at) {
    var scene = c.scene;
    var Ms = sm(0xc8a882, S.CARVED, { scale: 1.2, bump: 1.6 }), Mc = new THREE.MeshStandardMaterial({ color: 0x8a6aff, emissive: 0x6a4aff, emissiveIntensity: 3, roughness: 0.2, toneMapped: false });
    var root = new THREE.Group(); scene.add(root); root.position.set(at.x, at.y, at.z);
    var core = addM(new THREE.IcosahedronGeometry(0.9, 2), Mc, root, 0, 4.2, 0);
    var light = new THREE.PointLight(0x8a6aff, 0, 30, 2); light.position.set(0, 4.2, 0); root.add(light);
    var blocks = [];
    // a crude giant built from carved stones: head, shoulders, two fists, a ring around the core
    var layout = [[0, 7.2, 0, 1.6, 1.4, 1.4], [-2.6, 5.6, 0, 1.6, 1.3, 1.3], [2.6, 5.6, 0, 1.6, 1.3, 1.3], [-3.4, 3.4, 0.4, 1.1, 1.8, 1.1], [3.4, 3.4, 0.4, 1.1, 1.8, 1.1], [-3.6, 1.4, 0.8, 1.5, 1.4, 1.5], [3.6, 1.4, 0.8, 1.5, 1.4, 1.5], [-1.2, 1.2, 0, 1.2, 2.0, 1.2], [1.2, 1.2, 0, 1.2, 2.0, 1.2]];
    for (var i = 0; i < 6; i++) { var a = i / 6 * PI * 2; layout.push([Math.cos(a) * 2.0, 4.2 + Math.sin(a) * 2.0, 0, 0.8, 0.8, 0.8]); }
    layout.forEach(function (L, i) { var g = G().block(L[3], L[4], L[5], { wob: 0.08, batter: 0.05, seed: i }); g.translate(0, -L[4] / 2, 0); var m = addM(g, Ms, root, L[0], L[1], L[2]); blocks.push({ m: m, home: new V3(L[0], L[1], L[2]), vel: new V3(), flying: false }); });
    var glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTex(), color: 0x8a6aff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); glow.scale.setScalar(5); glow.position.set(0, 4.2, 0); root.add(glow);
    var dust = K.Particles(scene, 500, { normal: true });
    var thrown = [];
    var E = { root: root, pos: root.position, hp: 900, maxHp: 900, alive: true, r: 3.2, name: 'The Hollow Sentinel', boss: true, kind: 'sentinel', st: 'dormant', t: 0, cd: 3, yaw: 0, exposed: 0, faction: 'ruin', awake: false };
    E.hit = function (dmg, from, heavy) {
      if (!E.alive || !E.awake) return;
      var mul = E.exposed > 0 ? 1.6 : 0.35;
      E.hp -= dmg * mul; core.scale.setScalar(1.25);
      for (var i = 0; i < 6; i++) dust.spawn(E.pos.x, E.pos.y + 4, E.pos.z, (Math.random() - 0.5) * 8, Math.random() * 6, (Math.random() - 0.5) * 8, E.exposed > 0 ? 0xb09aff : 0xc8a882, 0.6, 0.3, 6, 1);
      if (E.hp <= 0) { E.alive = false; E.st = 'dead'; E.t = 0; if (E.onDeath) E.onDeath(); }
      return mul;
    };
    E.wake = function () { if (E.awake) return; E.awake = true; E.st = 'rise'; E.t = 0; light.intensity = 3; SE.enemies.push(E); };
    var tmp = new V3();
    E.update = function (dt, hero, t) {
      E.t += dt; E.cd -= dt; E.exposed = Math.max(0, E.exposed - dt);
      core.scale.multiplyScalar(0.92).max(new V3(1, 1, 1));
      core.rotation.y += dt * 1.2; core.rotation.x += dt * 0.5;
      var hp = hero.pos, dx = hp.x - E.pos.x, dz = hp.z - E.pos.z, dist = Math.sqrt(dx * dx + dz * dz);
      if (E.st === 'dormant') { blocks.forEach(function (b) { b.m.position.copy(b.home).multiplyScalar(1); b.m.position.y = Math.min(b.home.y, 0.4 + b.home.y * 0.1); }); glow.material.opacity = 0.2; return; }
      if (E.st === 'dead') { blocks.forEach(function (b, i) { b.vel.y -= 9.8 * dt; b.m.position.addScaledVector(b.vel, dt); if (b.m.position.y < 0.3) { b.m.position.y = 0.3; b.vel.set(0, 0, 0); } if (E.t < dt * 2) b.vel.set((Math.random() - 0.5) * 8, 4 + Math.random() * 4, (Math.random() - 0.5) * 8); }); core.visible = E.t < 1.5; light.intensity = Math.max(0, 3 - E.t * 2); glow.material.opacity = Math.max(0, 1 - E.t); return; }
      glow.material.opacity = 0.6 + Math.sin(t * 4) * 0.2 + (E.exposed > 0 ? 0.6 : 0);
      E.yaw = K.dampAngle(E.yaw, Math.atan2(dx, dz), E.st === 'slam' ? 0.5 : 2, dt); root.rotation.y = E.yaw;
      var bob = Math.sin(t * 1.4) * 0.3;
      if (E.st === 'rise') { var k = Math.min(1, E.t / 2.5); blocks.forEach(function (b) { b.m.position.lerpVectors(new V3(b.home.x, 0.4, b.home.z), b.home, k * k); }); if (E.t > 2.5) { E.st = 'idle'; } return; }
      // drift toward the player inside the hall
      if (E.st === 'idle') {
        if (dist > 6) { var sp = 2.2 * dt; var nx = E.pos.x + Math.sin(E.yaw) * sp, nz = E.pos.z + Math.cos(E.yaw) * sp; if (Math.hypot(nx - E.home.x, nz - E.home.z) < 11) { E.pos.x = nx; E.pos.z = nz; } }
        blocks.forEach(function (b, i) { b.m.position.lerp(tmp.copy(b.home).setY(b.home.y + bob + Math.sin(t * 2 + i) * 0.1), Math.min(1, dt * 4)); });
        if (E.cd <= 0) { E.st = dist < 8 ? 'slam' : (Math.random() < 0.5 ? 'throw' : 'slam'); E.t = 0; K.audio.tone(70, 1.2, { type: 'sawtooth', vol: 0.09, slide: 140 }); }
      } else if (E.st === 'slam') {
        // both fists rise (telegraph) then crash down in front; the core is left open afterwards
        var p = E.t;
        blocks.forEach(function (b, i) {
          var fist = i === 5 || i === 6 || i === 3 || i === 4;
          var target = b.home.clone();
          if (fist) { if (p < 1.1) target.y += p * 6; else { target.z += 4.5; target.y = 0.5 + (i < 5 ? 1.5 : 0); target.x *= 0.5; } }
          b.m.position.lerp(target, Math.min(1, dt * (p < 1.1 ? 3 : 14)));
        });
        if (p > 1.15 && !E.slammed) {
          E.slammed = true; K.audio.thud(1.4); if (E.onShake) E.onShake(0.8);
          var fx = E.pos.x + Math.sin(E.yaw) * 4.5, fz = E.pos.z + Math.cos(E.yaw) * 4.5;
          for (var q = 0; q < 50; q++) dust.spawn(fx + (Math.random() - 0.5) * 4, E.pos.y + 0.3, fz + (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 12, Math.random() * 5, (Math.random() - 0.5) * 12, 0xd8b890, 1.4, 1.3, 4, 1);
          if (Math.hypot(hp.x - fx, hp.z - fz) < 4.8 && hero.pos.y < E.pos.y + 2) { if (hero.hurt(34, new V3(fx, 0, fz))) { if (SE.onPlayerHit) SE.onPlayerHit(34, E); } }
          E.exposed = 3.5;
        }
        if (p > 4.6) { E.st = 'idle'; E.cd = 2.5 + Math.random() * 2; E.slammed = false; }
      } else if (E.st === 'throw') {
        var hb = blocks[0];
        if (E.t < 1.0) hb.m.position.lerp(tmp.set(0, 10, 0), Math.min(1, dt * 4));
        else if (!E.thrown) { E.thrown = true; var w = hb.m.getWorldPosition(new V3()), tgt = hp.clone(); tgt.y += 1; var fl = 1.1; var v = tgt.sub(w).divideScalar(fl); v.y += 4.9 * fl; thrown.push({ p: w, v: v, t: 0 }); hb.m.visible = false; K.audio.noise(0.4, { vol: 0.1, freq: 600, slide: 200 }); }
        if (E.t > 2.6) { hb.m.visible = true; hb.m.position.copy(hb.home); E.st = 'idle'; E.cd = 2.5; E.thrown = false; E.exposed = 2; }
      }
      for (var j = thrown.length - 1; j >= 0; j--) {
        var s = thrown[j]; s.t += dt; s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt);
        dust.spawn(s.p.x, s.p.y, s.p.z, 0, 0, 0, 0xb09aff, 0.25, 1.0, 0, 0);
        var hit = s.p.distanceTo(tmp.set(hp.x, hp.y + 1, hp.z)) < 1.6;
        if (hit || s.p.y < SE.ground(s.p.x, s.p.z) + 0.5) { if (hit && hero.hurt(26, s.p)) { if (SE.onPlayerHit) SE.onPlayerHit(26, E); } for (var k2 = 0; k2 < 30; k2++) dust.spawn(s.p.x, s.p.y, s.p.z, (Math.random() - 0.5) * 9, Math.random() * 6, (Math.random() - 0.5) * 9, 0xc8a882, 1, 0.9, 7, 1); K.audio.thud(0.8); thrown.splice(j, 1); }
      }
      E.telegraph = (E.st === 'slam' && E.t < 1.1) ? E.t / 1.1 : (E.st === 'throw' && E.t < 1) ? E.t : 0;
      dust.update(dt, c.stage.height * 0.9);
    };
    E.home = new V3(at.x, 0, at.z);
    return E;
  };
})();
