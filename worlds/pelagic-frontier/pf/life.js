/* =====================================================================================
   PELAGIC FRONTIER · life: everything that swims. Schools of reef fish (instanced, steered as
   flocks that scatter from you), rays, turtles, reefhounds, a skipback pod that leaps at the
   surface, lanternbell jellies, kelpweaver eels, cinder shrimp, gloamlure anglers and the
   Thalassid in the Sunless Trench. Every species can be scanned into the Codex.

   PF.SPECIES      the Codex: id -> {name, desc, where, oc}
   PF.life.targets scan / sonar targets [{sp, pos, r}]
   EXPAND: new species -> SPECIES entry + a spawn below that pushes to targets.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, PF = window.PF, S = PF.SITES, U = OASIS.util;
  var V3 = THREE.Vector3, PI = Math.PI, X = K.xf;

  PF.SPECIES = {
    glintfin:    { name: 'Glintfin', where: 'Shallows around the Haven', desc: 'Schools by the hundred and turns as one body. Every scale is a little mirror.', oc: 5 },
    sunstripe:   { name: 'Sunstripe Wrasse', where: 'Lumen Reef', desc: 'Cleans parasites off bigger fish, which line up and wait their turn.', oc: 5 },
    embertang:   { name: 'Ember Tang', where: 'Coral gardens', desc: 'Flat as a coin and the colour of a coal. Grazes algae off coral all day.', oc: 5 },
    veilwing:    { name: 'Veilwing Ray', where: 'Open water near the reef', desc: 'Flies through the water on wings six metres across. Curious about submarines.', oc: 10 },
    mossback:    { name: 'Mossback Turtle', where: 'Sea grass meadows', desc: 'Old enough to have a garden growing on its shell. Surfaces to breathe every few minutes.', oc: 10 },
    reefhound:   { name: 'Reefhound', where: 'Reef edges', desc: 'A small reef shark that patrols the same loop every day. More nosy than dangerous.', oc: 10 },
    skipback:    { name: 'Skipback', where: 'The surface near Saltmere Haven', desc: 'Playful pod mammals that leap the swell. Haven kids name every one of them.', oc: 10 },
    lanternbell: { name: 'Lanternbell', where: 'The Eye of Saltmere and the deep', desc: 'A jelly that glows brighter the darker it gets. Drifts, pulses, never hurries.', oc: 10 },
    kelpweaver:  { name: 'Kelpweaver Eel', where: 'The Swaying Halls', desc: 'Threads itself through the kelp like a needle. Almost never leaves the forest.', oc: 15 },
    cinder:      { name: 'Cinder Shrimp', where: 'The Ember Vents', desc: 'Swarms over the hot chimneys, farming the bacteria that grow on the vents.', oc: 15 },
    gloamlure:   { name: 'Gloamlure', where: 'The deep basins', desc: 'Dangles a light in the dark and waits. Most things that see it never see anything else.', oc: 20 },
    thalassid:   { name: 'The Thalassid', where: 'The Sunless Trench', desc: 'Forty-six metres of slow, glowing calm. It sings, and the song carries for kilometres.', oc: 80 }
  };
  PF.SPECIES_ORDER = Object.keys(PF.SPECIES);

  var tmp = new V3(), tmp2 = new V3(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), SC = new V3(), C = new THREE.Color();
  function rnd(r, a, b) { return a + r() * (b - a); }
  /* pick a wander point inside a region that is water at the right depth */
  function waterPoint(r, reg, out) {
    for (var i = 0; i < 20; i++) {
      var a = r() * 6.283, d = Math.sqrt(r()) * reg.r, x = reg.x + Math.cos(a) * d, z = reg.z + Math.sin(a) * d, g = PF.height(x, z);
      var top = Math.min(reg.ymax, -1.2), bot = Math.max(reg.ymin, g + (reg.clear || 2));
      if (bot < top) { out.set(x, rnd(r, bot, top), z); return out; }
    }
    out.set(reg.x, Math.max(reg.ymin, PF.height(reg.x, reg.z) + 3), reg.z); return out;
  }

  /* ---------------------------------------------------------------- geometry */
  function fishGeo(o) {
    var body = new THREE.SphereGeometry(0.5, 16, 12); body.scale(o.w, o.h, o.l);
    var p = body.attributes.position, items = [];
    var tail = new THREE.BufferGeometry(); tail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -o.l * 0.42, 0, o.h * 0.55, -o.l * 0.78, 0, -o.h * 0.55, -o.l * 0.78], 3)); tail.computeVertexNormals();
    var dors = new THREE.BufferGeometry(); dors.setAttribute('position', new THREE.Float32BufferAttribute([0, o.h * 0.4, o.l * 0.15, 0, o.h * 0.4 + o.fin, -o.l * 0.1, 0, o.h * 0.35, -o.l * 0.3], 3)); dors.computeVertexNormals();
    items.push({ geo: body, color: 0xffffff }, { geo: tail, color: 0xffffff }, { geo: dors, color: 0xffffff });
    var g = K.merge(items), cp = g.attributes.color, pp = g.attributes.position;
    for (var i = 0; i < pp.count; i++) { var c = o.paint(pp.getX(i), pp.getY(i), pp.getZ(i)); C.set(c); cp.setXYZ(i, C.r, C.g, C.b); }
    return g;
  }
  var SPECIES_LOOK = {
    glintfin: { w: 0.11, h: 0.16, l: 0.5, fin: 0.06, paint: function (x, y, z) { return y > 0.03 ? 0x3a6a8a : y > -0.02 ? 0xc8e0ea : 0xf2f6f8; } },
    sunstripe: { w: 0.13, h: 0.2, l: 0.55, fin: 0.08, paint: function (x, y, z) { var b = Math.sin(z * 34) > 0.3; return b ? 0x2ab8b0 : 0xf2c838; } },
    embertang: { w: 0.08, h: 0.42, l: 0.5, fin: 0.14, paint: function (x, y, z) { return z < -0.3 ? 0xffe070 : y > 0.15 ? 0xd84a1a : 0xf47a2a; } }
  };

  PF.buildLife = function (scene) {
    var r = K.rng(2024), targets = [], schools = [], fish = [];
    var life = PF.life = { targets: targets, schools: schools, update: null };

    /* ---- schooling reef fish */
    var FISHDEF = [
      { sp: 'glintfin', n: 7, size: [18, 30], reg: { x: S.haven.x + 60, z: S.haven.z - 40, r: 260, ymin: -16, ymax: -1.5 }, s: [0.7, 1.1], speed: 2.8 },
      { sp: 'sunstripe', n: 8, size: [6, 12], reg: { x: S.reef.x, z: S.reef.z, r: 150, ymin: -18, ymax: -2 }, s: [0.8, 1.2], speed: 1.8 },
      { sp: 'embertang', n: 7, size: [5, 10], reg: { x: S.reef.x - 60, z: S.reef.z + 60, r: 190, ymin: -20, ymax: -2 }, s: [0.8, 1.3], speed: 1.5 },
      { sp: 'glintfin', n: 3, size: [20, 30], reg: { x: S.maiden.x, z: S.maiden.z, r: 60, ymin: -40, ymax: -10 }, s: [0.8, 1.1], speed: 2.5 },
      { sp: 'sunstripe', n: 2, size: [8, 12], reg: { x: S.gull.x, z: S.gull.z, r: 40, ymin: -20, ymax: -4 }, s: [0.8, 1.2], speed: 1.6 }
    ];
    var counts = {}; FISHDEF.forEach(function (d) { counts[d.sp] = (counts[d.sp] || 0) + d.n * d.size[1]; });
    var meshes = {};
    Object.keys(counts).forEach(function (sp) {
      var m = new THREE.InstancedMesh(fishGeo(SPECIES_LOOK[sp]), PF.mat({ merged: true, glow: 0, roughness: sp === 'glintfin' ? 0.25 : 0.45, metalness: sp === 'glintfin' ? 0.55 : 0.08, wiggle: 0.045, wiggleF: 15, side: THREE.DoubleSide, env: 1.4, tri: { t: 'scales', s: 0.35, k: 1, g: 1.15, local: true } }), counts[sp]);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; scene.add(m); meshes[sp] = m;
    });
    FISHDEF.forEach(function (d) {
      for (var i = 0; i < d.n; i++) {
        var sc = { sp: d.sp, reg: d.reg, c: waterPoint(r, d.reg, new V3()), goal: new V3(), v: new V3(), speed: d.speed, spread: 2 + r() * 2, members: [], scared: 0 };
        waterPoint(r, d.reg, sc.goal); schools.push(sc);
        var n = Math.floor(rnd(r, d.size[0], d.size[1]));
        for (var k = 0; k < n; k++) {
          var f = { sc: sc, mesh: meshes[d.sp], idx: meshes[d.sp].count++, p: sc.c.clone().add(tmp.set(rnd(r, -3, 3), rnd(r, -1, 1), rnd(r, -3, 3))), v: new V3(), off: new V3(rnd(r, -1, 1), rnd(r, -0.5, 0.5), rnd(r, -1, 1)).multiplyScalar(sc.spread), s: rnd(r, d.s[0], d.s[1]), ph: r() * 6 };
          sc.members.push(f); fish.push(f);
        }
        targets.push({ sp: d.sp, pos: sc.c, r: sc.spread + 2 });
      }
    });

    /* ---- single big animals: a small helper for "swim toward a wandering goal" */
    var swimmers = [];
    function swimmer(o) { o.goal = waterPoint(r, o.reg, new V3()); o.vel = new V3(); o.yaw = 0; o.pitch = 0; o.roll = 0; swimmers.push(o); targets.push({ sp: o.sp, pos: o.pos, r: o.rad || 2 }); return o; }

    // Veilwing rays
    function rayGeo() {
      var g = new THREE.PlaneGeometry(1, 1, 16, 10); g.rotateX(-PI / 2); var p = g.attributes.position;
      for (var i = 0; i < p.count; i++) { var x = p.getX(i), z = p.getZ(i); var halfW = 0.5 * (1 - Math.pow(Math.abs(z * 2 + 0.25), 1.5) * 0.85); var nx = x * 2 * Math.max(0.05, halfW) * 6.2; var y = (1 - Math.abs(nx) / 3.1) * 0.22 * (1 - Math.abs(z) * 1.6); p.setXYZ(i, nx, Math.max(0, y), -z * 3.4); }
      g.computeVertexNormals();
      var under = g.clone(); under.scale(1, -0.4, 1); var ip = under.index.array; for (var j = 0; j < ip.length; j += 3) { var t = ip[j]; ip[j] = ip[j + 1]; ip[j + 1] = t; }
      var tail = X(new THREE.CylinderGeometry(0.02, 0.06, 3.4, 5).rotateX(PI / 2), 0, 0, -2.9);
      var horn = new THREE.BoxGeometry(0.16, 0.08, 0.7);
      return K.merge([{ geo: g, color: 0x2a3440 }, { geo: under, color: 0xe8ecea }, { geo: tail, color: 0x1a2028 }, { geo: X(horn, 0.45, 0.02, 1.7, 0, -0.3, 0), color: 0x2a3440 }, { geo: X(horn, -0.45, 0.02, 1.7, 0, 0.3, 0), color: 0x2a3440 }]);
    }
    var rayG = rayGeo(), rayM = PF.mat({ merged: true, glow: 0, roughness: 0.55, flap: 0.11, flapF: 1.4, side: THREE.DoubleSide, tri: { t: 'skin', s: 1.4, k: 1, local: true } });
    for (var i = 0; i < 4; i++) { var rm = new THREE.Mesh(rayG, rayM); rm.castShadow = true; scene.add(rm); swimmer({ sp: 'veilwing', mesh: rm, pos: rm.position, reg: { x: S.reef.x + rnd(r, -80, 80), z: S.reef.z + rnd(r, -80, 80), r: 200, ymin: -26, ymax: -4, clear: 4 }, speed: 2.6, turn: 0.6, rad: 4, bank: 0.6, s: rnd(r, 0.9, 1.3) }); waterPoint(r, swimmers[swimmers.length - 1].reg, rm.position); rm.scale.setScalar(swimmers[swimmers.length - 1].s); }

    // Mossback turtles
    function turtle() {
      var g = new THREE.Group(), shell = new THREE.SphereGeometry(1, 16, 10); shell.scale(0.75, 0.32, 0.95);
      var cp = []; var p = shell.attributes.position; for (var j = 0; j < p.count; j++) { var x = p.getX(j), z = p.getZ(j), y = p.getY(j), h = Math.sin(x * 9) * Math.sin(z * 8); C.set(y < 0 ? 0xd8c890 : h > 0.2 ? 0x6a5a30 : 0x4a5a2a); cp.push(C.r, C.g, C.b); }
      shell.setAttribute('color', new THREE.Float32BufferAttribute(cp, 3));
      var body = new THREE.Mesh(shell, PF.mat({ vertexColors: true, roughness: 0.6, tri: { t: 'stone', s: 0.9, k: 1, g: 1.2, local: true } })); g.add(body); body.castShadow = true;
      var skin = PF.mat({ color: 0x8a9a6a, roughness: 0.8, tri: { t: 'scales', s: 0.5, k: 1, local: true } });
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8).scale(0.9, 0.8, 1.3), skin); head.position.set(0, 0.02, 1.02); g.add(head);
      var fl = [];
      [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(function (q) { var piv = new THREE.Group(); piv.position.set(q[0] * 0.55, -0.02, q[1] * 0.45); var f = new THREE.Mesh(new THREE.BoxGeometry(q[1] > 0 ? 0.9 : 0.45, 0.05, 0.28), skin); f.position.x = q[0] * (q[1] > 0 ? 0.45 : 0.22); piv.add(f); g.add(piv); fl.push({ p: piv, side: q[0], front: q[1] > 0 }); });
      g.userData.fl = fl; return g;
    }
    for (i = 0; i < 5; i++) { var tg = turtle(); scene.add(tg); var tsw = swimmer({ sp: 'mossback', mesh: tg, pos: tg.position, reg: { x: S.haven.x + rnd(r, -40, 120), z: S.haven.z + rnd(r, -120, 60), r: 160, ymin: -14, ymax: -1.5, clear: 1.5 }, speed: 1.1, turn: 0.5, rad: 2, bank: 0.3, turtle: true, breathe: rnd(r, 20, 60) }); waterPoint(r, tsw.reg, tg.position); }

    // Reefhounds
    function shark() {
      var b = new THREE.SphereGeometry(0.5, 24, 16); b.scale(0.5, 0.55, 3.0); b = b.toNonIndexed();
      var p = b.attributes.position, cp = []; for (var j = 0; j < p.count; j++) { var y = p.getY(j), z = p.getZ(j); C.set(y > 0.05 ? 0x6a7a84 : 0xe6e8e4); if (z > 1.3) C.set(0x5a6a74); cp.push(C.r, C.g, C.b); } b.setAttribute('color', new THREE.Float32BufferAttribute(cp, 3));
      function tri(a) { var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.computeVertexNormals(); return g; }
      var items = [{ geo: b }, { geo: tri([0, 0.25, 0.2, 0, 0.85, -0.25, 0, 0.22, -0.45]), color: 0x5a6a74 }, { geo: tri([0, 0, -1.4, 0, 0.7, -2.0, 0, -0.45, -1.85]), color: 0x5a6a74 },
        { geo: tri([0.2, -0.1, 0.5, 0.95, -0.35, -0.05, 0.2, -0.1, 0.0]), color: 0x6a7a84 }, { geo: tri([-0.2, -0.1, 0.5, -0.95, -0.35, -0.05, -0.2, -0.1, 0.0]), color: 0x6a7a84 }];
      var g = K.merge(items); var src = b.attributes.color.array, dst = g.attributes.color.array; for (var k = 0; k < src.length; k++) dst[k] = src[k];
      return new THREE.Mesh(g, PF.mat({ merged: true, glow: 0, roughness: 0.45, wiggle: 0.22, wiggleF: 3.2, side: THREE.DoubleSide, tri: { t: 'skin', s: 1.2, k: 0.8, local: true } }));
    }
    for (i = 0; i < 4; i++) { var sh = shark(); sh.castShadow = true; scene.add(sh); var ssw = swimmer({ sp: 'reefhound', mesh: sh, pos: sh.position, reg: { x: S.reef.x + rnd(r, -60, 60), z: S.reef.z + rnd(r, -60, 60), r: 200, ymin: -28, ymax: -4, clear: 3 }, speed: 3.2, turn: 0.9, rad: 2.5, bank: 0.4, s: rnd(r, 0.9, 1.25), shy: 9 }); waterPoint(r, ssw.reg, sh.position); sh.scale.setScalar(ssw.s); }

    // Kelpweaver eels: long sinuous bodies that live in the kelp
    var eelG = (function () { var g = new THREE.CylinderGeometry(0.5, 0.5, 1, 8, 40); g.rotateX(PI / 2); var p = g.attributes.position, cp = []; for (var j = 0; j < p.count; j++) { var z = p.getZ(j), w = Math.sin((z + 0.5) * PI) * 0.8 + 0.2; w *= z > 0.42 ? 0.7 : 1; p.setX(j, p.getX(j) * w * 0.07); p.setY(j, p.getY(j) * w * 0.09); C.set(p.getY(j) > 0 ? 0x4a6a2a : 0xc8c070); if (Math.sin(z * 60) > 0.6 && p.getY(j) > 0) C.set(0xd8c040); cp.push(C.r, C.g, C.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(cp, 3)); g.computeVertexNormals(); return g; })();
    var eelM = PF.mat({ vertexColors: true, roughness: 0.5 }); var eelPre = eelM.onBeforeCompile;
    eelM.onBeforeCompile = function (sh) { eelPre(sh); sh.vertexShader = sh.vertexShader.replace('vec3 pfIp = modelMatrix[3].xyz;', 'vec3 pfIp = modelMatrix[3].xyz;\n transformed.x += sin(uPfTime * 5.0 + transformed.z * 14.0 + pfIp.x) * 0.07 * (0.4 + (0.5 - transformed.z));'); };
    var ek = eelM.customProgramCacheKey(); eelM.customProgramCacheKey = function () { return ek + 'eel'; };
    for (i = 0; i < 5; i++) { var em = new THREE.Mesh(eelG, eelM); em.scale.set(1, 1, 3.6); scene.add(em); var esw = swimmer({ sp: 'kelpweaver', mesh: em, pos: em.position, reg: { x: S.kelp.x, z: S.kelp.z, r: 120, ymin: -32, ymax: -6, clear: 2 }, speed: 1.7, turn: 1.4, rad: 2, bank: 0.2, shy: 6 }); waterPoint(r, esw.reg, em.position); }

    // Gloamlure anglers: dark, with a lantern
    function angler() {
      var g = new THREE.Group(), b = new THREE.SphereGeometry(0.5, 14, 10); b.scale(1.0, 0.9, 1.3);
      var body = new THREE.Mesh(b, PF.mat({ color: 0x2a2228, roughness: 0.5 })); g.add(body);
      var jaw = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.35), PF.mat({ color: 0xe8e0d0, roughness: 0.4 })); jaw.position.set(0, -0.12, 0.55); g.add(jaw);
      var stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.9, 4), PF.mat({ color: 0x3a3036 })); stalk.position.set(0, 0.62, 0.45); stalk.rotation.x = 0.7; g.add(stalk);
      var lure = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0x9fffe8 })); lure.position.set(0, 0.95, 0.85); g.add(lure);
      var halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTex(), color: 0x7fffe0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.setScalar(1.6); lure.add(halo);
      return g;
    }
    var anglerHomes = [{ x: S.vents.x, z: S.vents.z, r: 90, ymin: -150, ymax: -100 }, { x: S.hole.x, z: S.hole.z, r: 30, ymin: -160, ymax: -80, clear: 3 }, { x: 640, z: -660, r: 60, ymin: -320, ymax: -180 }];
    for (i = 0; i < 7; i++) { var an = angler(); an.scale.setScalar(rnd(r, 1.2, 1.8)); scene.add(an); var asw = swimmer({ sp: 'gloamlure', mesh: an, pos: an.position, reg: anglerHomes[i % 3], speed: 0.6, turn: 0.4, rad: 2, bank: 0.1 }); waterPoint(r, asw.reg, an.position); }

    /* ---- Skipback pod: swims in loops around the Haven and leaps */
    var dolG = (function () {
      var b = new THREE.SphereGeometry(0.5, 16, 10); b.scale(0.55, 0.6, 2.4); b = b.toNonIndexed(); var p = b.attributes.position, cp = [];
      for (var j = 0; j < p.count; j++) { var z = p.getZ(j); if (z > 0.9) { p.setY(j, p.getY(j) * 0.75); } C.set(p.getY(j) > -0.05 ? 0x6a7e90 : 0xdfe4e6); cp.push(C.r, C.g, C.b); }
      b.setAttribute('color', new THREE.Float32BufferAttribute(cp, 3)); b.computeVertexNormals();
      function tri(a) { var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.computeVertexNormals(); return g; }
      var beak = X(new THREE.CylinderGeometry(0.06, 0.12, 0.5, 8).rotateX(PI / 2), 0, -0.08, 1.35);
      var g = K.merge([{ geo: b }, { geo: beak, color: 0x6a7e90 }, { geo: tri([0, 0.25, 0.1, 0, 0.7, -0.35, 0, 0.25, -0.5]), color: 0x5a6e80 }, { geo: tri([0, 0, -1.1, 0.7, 0.0, -1.5, -0.7, 0.0, -1.5]), color: 0x5a6e80 }, { geo: tri([0.2, -0.15, 0.4, 0.7, -0.35, 0.0, 0.2, -0.15, 0.0]), color: 0x5a6e80 }, { geo: tri([-0.2, -0.15, 0.4, -0.7, -0.35, 0.0, -0.2, -0.15, 0.0]), color: 0x5a6e80 }]);
      var src = b.attributes.color.array, dst = g.attributes.color.array; for (var k = 0; k < src.length; k++) dst[k] = src[k];
      return g;
    })();
    var dolM = PF.mat({ merged: true, glow: 0, roughness: 0.3, side: THREE.DoubleSide, env: 1.3, tri: { t: 'skin', s: 2.0, k: 0.5, local: true } });
    var pod = { c: new V3(S.haven.x + 150, -1.6, S.haven.z), ang: 0, members: [] };
    for (i = 0; i < 5; i++) { var dm = new THREE.Mesh(dolG, dolM); dm.castShadow = true; scene.add(dm); pod.members.push({ mesh: dm, off: i * 0.9 + r(), lane: rnd(r, -6, 6), leapT: rnd(r, 4, 14), leap: -1, pos: dm.position, s: rnd(r, 0.9, 1.15) }); dm.scale.setScalar(pod.members[i].s); }
    targets.push({ sp: 'skipback', pos: pod.c, r: 12 });
    life.splash = null;   // main.js plugs its particle splash in here

    /* ---- Lanternbell jellies (instanced, pulsing, glowing) */
    var bellG = (function () {
      var bell = new THREE.SphereGeometry(0.5, 16, 8, 0, PI * 2, 0, PI * 0.55), items = [{ geo: bell, color: 0xbfe8ff, emissive: 1 }];
      for (var k = 0; k < 8; k++) { var a = k / 8 * PI * 2, t = new THREE.CylinderGeometry(0.012, 0.005, 1.6, 3, 6); t.translate(0, -0.8, 0); var pp = t.attributes.position; for (var j = 0; j < pp.count; j++) { var y = pp.getY(j); pp.setX(j, pp.getX(j) + Math.sin(y * 4 + k) * 0.06); } items.push({ geo: X(t, Math.cos(a) * 0.35, 0.05, Math.sin(a) * 0.35), color: 0x9fd8ff, emissive: 1 }); }
      items.push({ geo: X(new THREE.SphereGeometry(0.16, 8, 6), 0, 0.12, 0), color: 0xffd0f0, emissive: 1 });
      return K.merge(items);
    })();
    var bellM = PF.mat({ merged: true, glow: 1.4, roughness: 0.2, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide });
    var bellPre = bellM.onBeforeCompile; bellM.onBeforeCompile = function (sh) { bellPre(sh); sh.fragmentShader = sh.fragmentShader.replace('* (0.35 + uPfNight * 0.65);', '* (0.5 + smoothstep(5.0, 60.0, -vPfW.y) * 1.2 + uPfNight * 0.5);'); };
    var bk = bellM.customProgramCacheKey(); bellM.customProgramCacheKey = function () { return bk + 'bell'; };
    var jellies = [], JN = 70, bells = new THREE.InstancedMesh(bellG, bellM, JN); bells.instanceMatrix.setUsage(THREE.DynamicDrawUsage); bells.frustumCulled = false; bells.renderOrder = 2; scene.add(bells);
    var JCOL = [0xbfe8ff, 0xd8b8ff, 0x9fffe0, 0xffc8e8];
    for (i = 0; i < JN; i++) {
      var home = i < 30 ? { x: S.hole.x, z: S.hole.z, r: 36, ymin: -150, ymax: -14, clear: 3 } : i < 50 ? { x: S.vents.x, z: S.vents.z, r: 120, ymin: -130, ymax: -60 } : { x: 520, z: -560, r: 140, ymin: -220, ymax: -40 };
      var jp = waterPoint(r, home, new V3()); jellies.push({ p: jp, base: jp.clone(), ph: r() * 6, s: rnd(r, 0.6, 1.6), drift: rnd(r, 0.1, 0.35) });
      C.set(JCOL[i % 4]); bells.setColorAt(i, C);
      if (i % 10 === 0) targets.push({ sp: 'lanternbell', pos: jp, r: 3 });
    }
    bells.instanceColor.needsUpdate = true;

    /* ---- Cinder shrimp swarms over the vents */
    var shrimpG = K.merge([{ geo: new THREE.SphereGeometry(0.06, 5, 4).scale(1, 0.8, 2.2), color: 0xff5a2a, emissive: 1 }]);
    var SH = 260, shrimp = new THREE.InstancedMesh(shrimpG, PF.mat({ merged: true, glow: 1.6, roughness: 0.5 }), SH); shrimp.instanceMatrix.setUsage(THREE.DynamicDrawUsage); shrimp.frustumCulled = false; scene.add(shrimp);
    var shrimps = [], vs = PF.ventSpots || [{ x: S.vents.x, y: -130, z: S.vents.z }];
    for (i = 0; i < SH; i++) { var v = vs[i % vs.length]; shrimps.push({ v: v, a: r() * 6.28, rad: rnd(r, 0.8, 3.5), h: rnd(r, -1, 4), sp: rnd(r, 0.6, 1.6) * (r() < 0.5 ? -1 : 1), s: rnd(r, 0.8, 1.6) }); }
    for (i = 0; i < vs.length; i += 4) targets.push({ sp: 'cinder', pos: new V3(vs[i].x, vs[i].y + 1.5, vs[i].z), r: 4 });

    /* ---- the Thalassid */
    var thal = (function () {
      var g = new THREE.Group(), L = 46;
      var pts = []; for (var k = 0; k <= 30; k++) { var t = k / 30, rad = Math.sin(Math.pow(t, 0.62) * PI) * 4.2 * (1 - t * 0.35) + 0.2; pts.push(new THREE.Vector2(rad, (t - 0.5) * L)); }
      var body = new THREE.LatheGeometry(pts, 28); body.rotateX(PI / 2); body.scale(1, 0.82, 1); body = body.toNonIndexed();
      var p = body.attributes.position, cp = [], em = [];
      for (var j = 0; j < p.count; j++) { var x = p.getX(j), y = p.getY(j), z = p.getZ(j), a = Math.atan2(y, x); var line = (Math.sin(z * 0.55 + Math.cos(a * 2) * 1.5) > 0.8 && y > -1.2) || (Math.abs(Math.abs(x) - 3.0) < 0.7 && Math.sin(z * 1.4) > 0.3 && y > -1.5) ? 1 : 0; C.set(y > 0 ? 0x23324a : 0x5a6a7a); if (line) C.set(0x6ffff0); cp.push(C.r, C.g, C.b); em.push(line ? 1.4 : 0); }
      body.setAttribute('color', new THREE.Float32BufferAttribute(cp, 3)); body.setAttribute('emissive', new THREE.Float32BufferAttribute(em, 1)); body.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.count * 2), 2));
      var fin = new THREE.SphereGeometry(1, 12, 6); fin.scale(9, 0.3, 2.6);
      var fluke = new THREE.SphereGeometry(1, 12, 6); fluke.scale(8, 0.35, 2.2);
      var items = [{ geo: body }, { geo: X(fin, 7.5, -1.5, 7, 0, -0.5, -0.25), color: 0x2a3a50 }, { geo: X(fin, -7.5, -1.5, 7, 0, 0.5, 0.25), color: 0x2a3a50 }, { geo: X(fin, 5, -1.2, -6, 0, -0.3, -0.2, 0.6), color: 0x2a3a50 }, { geo: X(fin, -5, -1.2, -6, 0, 0.3, 0.2, 0.6), color: 0x2a3a50 },
        { geo: X(fluke, 0, 0, -24), color: 0x2a3a50 }, { geo: X(new THREE.SphereGeometry(0.7, 10, 8), 2.6, 0.9, 18), color: 0xbfffff, emissive: 2 }, { geo: X(new THREE.SphereGeometry(0.7, 10, 8), -2.6, 0.9, 18), color: 0xbfffff, emissive: 2 }];
      var gm = K.merge(items); var src = body.attributes.color.array, dst = gm.attributes.color.array, se = body.attributes.emissive.array, de = gm.attributes.emissive.array; for (var q = 0; q < src.length; q++) dst[q] = src[q]; for (q = 0; q < se.length; q++) de[q] = se[q];
      var m = new THREE.Mesh(gm, PF.mat({ merged: true, glow: 2.2, roughness: 0.5, wiggle: 0.05, wiggleF: 0.9, tri: { t: 'skin', s: 5, k: 1, g: 1.2, local: true } }));
      var mPre = m.material.onBeforeCompile; m.material.onBeforeCompile = function (sh) { mPre(sh); sh.fragmentShader = sh.fragmentShader.replace('* (0.35 + uPfNight * 0.65);', '* (0.7 + 0.3 * sin(uPfTime * 0.8 + vPfW.z * 0.1));'); };
      var mk = m.material.customProgramCacheKey(); m.material.customProgramCacheKey = function () { return mk + 'thal'; };
      g.add(m); var light = new THREE.PointLight(0x6ffff0, 6, 110, 1.6); light.position.set(0, 7, 8); g.add(light);
      return g;
    })();
    scene.add(thal);
    var T = PF.TRENCH, thalS = { t: 0.3, dir: 1, pos: thal.position, sing: 8 };
    targets.push({ sp: 'thalassid', pos: thal.position, r: 22 });
    life.thalassid = thalS;

    /* ---------------------------------------------------------------- update */
    var near2 = 170 * 170, fwd = new V3();
    life.update = function (dt, t, camPos, player) {
      var pp = player.pos, flee = player.noisy ? 8 : 5.5;
      // schools
      for (var i = 0; i < schools.length; i++) {
        var sc = schools[i], dc = sc.c.distanceToSquared(camPos);
        sc.far = dc > near2;
        tmp.subVectors(sc.goal, sc.c); var dl = tmp.length();
        if (dl < 4) waterPoint(r, sc.reg, sc.goal);
        tmp.multiplyScalar(1 / (dl || 1)); sc.v.lerp(tmp.multiplyScalar(sc.speed * 0.7), Math.min(1, dt * 0.6));
        var dp = sc.c.distanceTo(pp);
        if (dp < 14) { tmp2.subVectors(sc.c, pp).normalize().multiplyScalar(2.5); sc.v.add(tmp2.multiplyScalar(dt)); sc.scared = 1; }
        sc.c.addScaledVector(sc.v, dt);
        var g = PF.height(sc.c.x, sc.c.z); if (sc.c.y < g + 2) sc.c.y = g + 2; if (sc.c.y > -1.2) sc.c.y = -1.2;
        sc.scared = Math.max(0, sc.scared - dt * 0.4);
      }
      // fish (skip the far ones entirely, they keep their last pose)
      for (i = 0; i < fish.length; i++) {
        var f = fish[i], s = f.sc; if (s.far) continue;
        var ang = t * 0.25 + f.ph;
        tmp.set(f.off.x * Math.cos(ang) - f.off.z * Math.sin(ang), f.off.y + Math.sin(t * 0.7 + f.ph) * 0.3, f.off.x * Math.sin(ang) + f.off.z * Math.cos(ang)).multiplyScalar(1 + s.scared * 1.5).add(s.c);
        tmp.sub(f.p); var want = tmp.multiplyScalar(1.6);
        var d = f.p.distanceTo(pp); if (d < flee) { tmp2.subVectors(f.p, pp).multiplyScalar((flee - d) / Math.max(d, 0.1) * 6); want.add(tmp2); }
        f.v.lerp(want.add(s.v), Math.min(1, dt * 3)); var sp = f.v.length(), mx = s.speed * (d < flee ? 3.2 : 1.6); if (sp > mx) f.v.multiplyScalar(mx / sp);
        f.p.addScaledVector(f.v, dt);
        var gy = PF.height(f.p.x, f.p.z) + 0.4; if (f.p.y < gy) f.p.y = gy; if (f.p.y > -0.6) f.p.y = -0.6;
        if (sp > 0.05) { E.set(-Math.asin(U.clamp(f.v.y / sp, -0.7, 0.7)), Math.atan2(f.v.x, f.v.z), 0, 'YXZ'); Q.setFromEuler(E); }
        SC.setScalar(f.s); M4.compose(f.p, Q, SC); f.mesh.setMatrixAt(f.idx, M4);
      }
      Object.keys(meshes).forEach(function (k) { meshes[k].instanceMatrix.needsUpdate = true; });
      // big swimmers
      for (i = 0; i < swimmers.length; i++) {
        var w = swimmers[i], p = w.pos;
        if (p.distanceToSquared(camPos) > 260 * 260 && !w.turtle) continue;
        tmp.subVectors(w.goal, p); var gl = tmp.length(); if (gl < 6) waterPoint(r, w.reg, w.goal);
        if (w.turtle) { w.breathe -= dt; if (w.breathe < 0) { w.goal.y = -0.3; if (p.y > -0.8) { w.breathe = rnd(r, 30, 70); waterPoint(r, w.reg, w.goal); } } }
        var dpl = p.distanceTo(pp);
        if (w.shy && dpl < w.shy) { tmp.subVectors(p, pp); w.goal.copy(p).addScaledVector(tmp.normalize(), 20); }
        var wantYaw = Math.atan2(w.goal.x - p.x, w.goal.z - p.z), dy = w.goal.y - p.y, hd = Math.hypot(w.goal.x - p.x, w.goal.z - p.z);
        var wantPitch = -Math.atan2(dy, Math.max(hd, 1)) * 0.8;
        var prevYaw = w.yaw; w.yaw = K.dampAngle(w.yaw, wantYaw, w.turn, dt); w.pitch = K.damp(w.pitch, U.clamp(wantPitch, -0.6, 0.6), 1.2, dt);
        var yawRate = PF.angDiff(w.yaw, prevYaw) / Math.max(dt, 1e-4); w.roll = K.damp(w.roll, -U.clamp(yawRate * w.bank, -0.6, 0.6), 2, dt);
        var spd = w.speed * (w.shy && dpl < w.shy ? 2 : 1);
        fwd.set(Math.sin(w.yaw) * Math.cos(w.pitch), -Math.sin(w.pitch), Math.cos(w.yaw) * Math.cos(w.pitch));
        p.addScaledVector(fwd, spd * dt);
        var floor = PF.height(p.x, p.z) + (w.reg.clear || 2) * 0.6; if (p.y < floor) p.y = K.damp(p.y, floor, 4, dt); if (p.y > -0.4) p.y = -0.4;
        w.mesh.rotation.set(w.pitch, w.yaw, w.roll, 'YXZ');
        if (w.turtle) { var fl = w.mesh.userData.fl, st = Math.sin(t * 1.6 + i); fl.forEach(function (q) { q.p.rotation.z = q.side * (q.front ? st * 0.5 : st * 0.25); q.p.rotation.y = q.front ? -q.side * 0.3 * Math.cos(t * 1.6 + i) : 0; }); }
        if (w.sp === 'gloamlure') p.y += Math.sin(t * 0.6 + i) * 0.01;
      }
      // skipback pod: circle the Haven at the surface, take turns leaping
      pod.ang += dt * 0.045; var pr = 175;
      pod.c.set(S.haven.x + Math.cos(pod.ang) * pr, -1.6, S.haven.z + Math.sin(pod.ang) * pr);
      for (i = 0; i < pod.members.length; i++) {
        var dm = pod.members[i], a2 = pod.ang - dm.off * 0.035, rr = pr + dm.lane;
        var x = S.haven.x + Math.cos(a2) * rr, z = S.haven.z + Math.sin(a2) * rr, yaw = Math.atan2(-Math.sin(a2), Math.cos(a2)), y = -1.6 + Math.sin(t * 1.3 + dm.off * 2) * 0.5, pitch = Math.cos(t * 1.3 + dm.off * 2) * 0.12;
        dm.leapT -= dt;
        if (dm.leap < 0 && dm.leapT < 0) { dm.leap = 0; if (life.splash) life.splash(x, z, 1); }
        if (dm.leap >= 0) { dm.leap += dt / 1.6; var lp = dm.leap; y = -1.0 + Math.sin(lp * PI) * 3.6; pitch = -Math.cos(lp * PI) * 0.9; if (lp >= 1) { dm.leap = -1; dm.leapT = rnd(r, 5, 16); if (life.splash) life.splash(x + Math.cos(yaw) * 0, z, 1.4); } }
        dm.pos.set(x, y + PF.waveH(x, z, t) * 0.5, z); dm.mesh.rotation.set(pitch, yaw, 0, 'YXZ');
      }
      // jellies
      for (i = 0; i < jellies.length; i++) {
        var j = jellies[i]; if (j.p.distanceToSquared(camPos) > 200 * 200) continue;
        var pulse = Math.sin(t * 1.4 + j.ph), push = Math.max(0, pulse);
        j.p.set(j.base.x + Math.sin(t * 0.05 + j.ph) * 6, j.base.y + Math.sin(t * 0.2 + j.ph) * 3 + push * 0.2, j.base.z + Math.cos(t * 0.04 + j.ph) * 6);
        E.set(Math.sin(t * 0.3 + j.ph) * 0.2, j.ph, Math.cos(t * 0.27 + j.ph) * 0.2, 'YXZ'); Q.setFromEuler(E);
        SC.set(j.s * (1 + pulse * 0.12), j.s * (1 - pulse * 0.15), j.s * (1 + pulse * 0.12)); M4.compose(j.p, Q, SC); bells.setMatrixAt(i, M4);
      }
      bells.instanceMatrix.needsUpdate = true;
      // shrimp
      if (camPos.distanceToSquared(tmp.set(S.vents.x, -120, S.vents.z)) < 260 * 260) {
        for (i = 0; i < shrimps.length; i++) { var sh = shrimps[i]; sh.a += dt * sh.sp / sh.rad; var sx = sh.v.x + Math.cos(sh.a) * sh.rad, sz = sh.v.z + Math.sin(sh.a) * sh.rad, sy = sh.v.y + sh.h + Math.sin(t * 2 + i) * 0.4; tmp.set(sx, sy, sz); E.set(0, sh.a + (sh.sp > 0 ? 0 : PI), 0, 'YXZ'); Q.setFromEuler(E); SC.setScalar(sh.s); M4.compose(tmp, Q, SC); shrimp.setMatrixAt(i, M4); }
        shrimp.instanceMatrix.needsUpdate = true;
      }
      // the Thalassid swims the length of the trench and back, slowly
      thalS.t += dt * thalS.dir * 0.0042; if (thalS.t > 0.92) thalS.dir = -1; if (thalS.t < 0.08) thalS.dir = 1;
      var tx = T.ax + (T.bx - T.ax) * thalS.t, tz = T.az + (T.bz - T.az) * thalS.t, side = Math.sin(t * 0.05) * 18;
      var nx = -(T.bz - T.az), nz = T.bx - T.ax, nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
      var ty = -235 + Math.sin(t * 0.07) * 25;
      var dirYaw = Math.atan2((T.bx - T.ax) * thalS.dir, (T.bz - T.az) * thalS.dir);
      thal.position.set(tx + nx * side, ty, tz + nz * side);
      thal.rotation.set(Math.cos(t * 0.07) * 0.08, K.dampAngle(thal.rotation.y, dirYaw + Math.cos(t * 0.05) * 0.25, 0.3, dt), Math.sin(t * 0.05) * 0.05, 'YXZ');
      var dT = thal.position.distanceTo(pp); thalS.dist = dT;
      thalS.sing -= dt; if (thalS.sing < 0 && dT < 220) { thalS.sing = rnd(r, 9, 16); var v = U.clamp(1 - dT / 220, 0.05, 1) * 0.12; K.audio.tone(70, 4.2, { type: 'sine', vol: v, slide: 52, attack: 0.8, bus: 'amb' }); K.audio.tone(140, 3.4, { type: 'triangle', vol: v * 0.4, slide: 95, delay: 0.6, attack: 0.6, bus: 'amb' }); K.audio.tone(210, 2.6, { type: 'sine', vol: v * 0.25, slide: 300, delay: 2.2, attack: 0.5, bus: 'amb' }); }
    };
    return life;
  };
})();
