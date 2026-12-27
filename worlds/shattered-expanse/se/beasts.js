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

  /* ---------------------------------------------------------------- sculpted bodies (beasts-data.js) */
  var D = SE.BEASTS, geos = {};
  //          hide               shell              cloth              rug                leather            brass              hair              bone              wicker             trim              stone              glow                maw
  var LOOK = [[0xb08c64, S.HIDE], [0x6f604c, S.HIDE], [0xffffff, S.CLOTH], [0xb8a890, S.RUG], [0x6e4830, S.LEATHER], [0xb8893c, S.BRASS], [0x3c2d22, S.HIDE], [0xd8c9a4, S.BONE], [0xb0925c, S.CLOTH], [0xc4ad80, S.CLOTH], [0xb89c74, S.FINE], [0xffffff, 0], [0x4a1a18, S.HIDE]];
  function bytes(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  /* kind, level, ink: {tag: colour} replaces the colours above */
  function sculpt(o, ink, key) {
    if (key && geos[key]) return geos[key]; var n = o.n, q = new Uint16Array(bytes(o.p).buffer), P = new Float32Array(n * 3), C = new Uint8Array(n * 3), F = new Int16Array(n * 2), t = o.t && bytes(o.t), ao = o.a && bytes(o.a), i, c, pal = LOOK.map(function (l, k) { var h = ink && ink[k] != null ? ink[k] : l[0]; return [h >> 16 & 255, h >> 8 & 255, h & 255, ink && ink.soft && l[1] === S.HIDE ? S.FINE : l[1], k === 11 ? 3200 : 600]; });
    for (i = 0; i < n; i++) { for (c = 0; c < 3; c++) P[i * 3 + c] = o.lo[c] + q[i * 3 + c] * o.sc[c]; var L = pal[t ? t[i] : 10], k = ao ? ao[i] / 255 : 1; for (c = 0; c < 3; c++) C[i * 3 + c] = L[c] * (L[4] > 3000 ? 1 : Math.sqrt(k)); F[i * 2] = L[3]; F[i * 2 + 1] = L[4]; }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bytes(o.q).buffer), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 3, true)); g.setAttribute('surf', new THREE.BufferAttribute(F, 2));
    if (o.j) { var j = bytes(o.j), w = bytes(o.w), J = new Uint8Array(n * 4), W = new Uint8Array(n * 4); for (i = 0; i < n; i++) { J[i * 4] = j[i * 2]; J[i * 4 + 1] = j[i * 2 + 1]; W[i * 4 + 1] = w[i]; W[i * 4] = 255 - w[i]; } g.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true)); }
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(o.i).buffer), 1)); g.computeBoundingSphere(); if (o.j) g.boundingSphere.radius *= 1.3; if (key) geos[key] = g; return g;
  }
  var skins = {};
  function hideMat(o) {
    var key = JSON.stringify(o); if (skins[key]) return skins[key]; var m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough || 0.88, metalness: 0, skinning: !!o.skin }); SE.surface(m, { attr: true, local: true, scale: o.scale || 1.5, bump: o.bump || 1.2, fade: o.fade || 26 });
    var prev = m.onBeforeCompile; m.onBeforeCompile = function (sh, r) {
      prev.call(this, sh, r); sh.vertexShader = sh.vertexShader.replace('vSP = transformed; vSN = objectNormal;', 'vSP = position; vSN = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (seK > 7.5 && seK < 8.5) { metalnessFactor = 0.86; roughnessFactor *= 0.42; }').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vSI.y > 31.0) { float gf = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0); totalEmissiveRadiance += seLin4(vColor)*GLOWK*(0.12 + 0.88*gf*gf*gf); diffuseColor.rgb *= 0.08; roughnessFactor = 0.15; }');
    };
    m.defines.GLOWK = (o.glow || 2).toFixed(1); m.customProgramCacheKey = function () { return 'se-beast' + (o.skin ? 's' : ''); }; return (skins[key] = m);
  }
  var TREE = { neckA: 'body', neckB: 'neckA', head: 'neckB', tail: 'body', clawL: 'armL', clawR: 'armR', finL: 'clawL', finR: 'clawR' };
  function parentOf(n) { return n === 'body' ? null : TREE[n] || (/^[fh]l/.test(n) ? n[0] + 'u' + n[2] : /^l\d/.test(n) ? 'u' + n.slice(1) : 'body'); }
  /* a living sculpture: one skinned mesh, two levels of detail, joints where the sculpture's bones begin */
  function creature(scene, kind, mat, near, ink, tag) {
    var root = new THREE.Group(), g0 = sculpt(D[kind].lod[0], ink, kind + 0 + (tag || '')), g1 = sculpt(D[kind].lod[1], ink, kind + 1 + (tag || '')), list = [], by = {}, at = {}, wp = new V3(), m = new THREE.SkinnedMesh(g0, mat);
    D[kind].bones.forEach(function (b) { var o = new THREE.Bone(); list.push(o); by[b.n] = o; at[b.n] = b.a; }); D[kind].bones.forEach(function (b) { var p = parentOf(b.n), q = p ? at[p] : [0, 0, 0]; by[b.n].position.set(b.a[0] - q[0], b.a[1] - q[1], b.a[2] - q[2]); if (p) by[p].add(by[b.n]); });
    root.add(m); m.add(by.body); root.updateMatrixWorld(true); m.bind(new THREE.Skeleton(list)); m.castShadow = m.receiveShadow = true; m.name = 'beast.' + kind;
    m.onBeforeRender = function (r, sc, cam) { var g = wp.setFromMatrixPosition(this.matrixWorld).distanceTo(cam.position) < near ? g0 : g1; if (this.geometry !== g) this.geometry = g; };
    scene.add(root); return { root: root, mesh: m, j: by, at: at, y0: at.body[1] };
  }
  function plain(g) { var n = g.attributes.normal.array, f = new Float32Array(n.length); for (var i = 0; i < n.length; i++) f[i] = n[i] / 127; g = g.clone(); g.setAttribute('normal', new THREE.BufferAttribute(f, 3)); g.deleteAttribute('surf'); g.deleteAttribute('color'); return g; }
  /* statues for the ruins: the head of the drowned kings and an open hand */
  SE.colossusHead = function () { return plain(sculpt(D.shead.lod[0])); };
  SE.colossusHand = function () { var T = D.statue, g = plain(sculpt(T.hand)); g.translate(-T.wrist[0], -T.wrist[1], 0); g.rotateZ(PI / 2 - Math.atan2(T.dir[1], T.dir[0])); return g; };

  /* ---------------------------------------------------------------- Dromal */
  var COATS = [{ 0: 0xb58e64, 2: 0x8a3f2c, 6: 0x5a4230, soft: 1 }, { 0: 0x9c7850, 2: 0x3f5560, 6: 0x5a4230, soft: 1 }, { 0: 0xc9a67c, 2: 0x8f6a34, 6: 0x5a4230, soft: 1 }, { 0: 0x7e6046, 2: 0x476a5e, 6: 0x5a4230, soft: 1 }];
  function makeDromal(scene, seed) {
    var r = K.rng(seed), d = creature(scene, 'dromal', hideMat({ skin: true, scale: 1.5, bump: 1.1, fade: 22 }), 16, COATS[seed % 4], 'c' + seed % 4); d.root.scale.setScalar(1.0 + r() * 0.12); d.phase = r() * 6; d.seed = r() * 10; return d;
  }
  /* the walk of a camel: both legs of one side swing nearly together, the body rolls, the head stays level and nods */
  function animDromal(d, dt, speed, t) {
    d.go = (d.go || 0) + ((speed > 0.05 ? 1 : 0) - (d.go || 0)) * Math.min(1, dt * 3); d.phase += dt * speed * 1.55; var s = d.go, j = d.j, ph = d.phase, q = t + d.seed;
    [['fuL', 'flL', 0], ['huL', 'hlL', -0.75], ['fuR', 'flR', PI], ['huR', 'hlR', PI - 0.75]].forEach(function (L, i) {
      var a = Math.sin(ph + L[2]), up = Math.max(0, Math.cos(ph + L[2])), hind = i % 2; j[L[0]].rotation.x = -a * (hind ? 0.36 : 0.40) * s - up * 0.10 * s; j[L[1]].rotation.x = (hind ? 0.62 : 0.85) * up * s;
    });
    j.body.position.y = d.y0 - 0.02 * s + Math.sin(ph * 2) * 0.022 * s; j.body.rotation.z = Math.sin(ph + 0.4) * 0.035 * s; j.body.rotation.x = Math.sin(ph * 2 + 1) * 0.012 * s;
    var chew = Math.sin(q * 0.31) > 0.2 && s < 0.3 ? 1 : 0; d.dip = (d.dip || 0) + (chew * 0.55 - (d.dip || 0)) * Math.min(1, dt * 0.8);
    j.neckA.rotation.x = Math.sin(ph * 2 + 0.6) * 0.06 * s + d.dip * 0.5 + Math.sin(q * 0.6) * 0.02; j.neckB.rotation.x = -Math.sin(ph * 2 + 0.2) * 0.05 * s + d.dip * 0.35; j.neckB.rotation.y = Math.sin(q * 0.27) * 0.35 * (1 - s * 0.75); j.head.rotation.x = -d.dip * 0.5 + Math.sin(q * 1.9) * 0.03; j.head.rotation.y = Math.sin(q * 0.27 + 0.5) * 0.25 * (1 - s * 0.7); j.tail.rotation.z = Math.sin(q * 1.7) * 0.25; j.tail.rotation.x = 0.1 + Math.sin(q * 1.1) * 0.08;
  }

  /* caravans walk the trade roads, with handlers on foot */
  SE.Caravans = function (c, folk) {
    var scene = c.scene;
    // caravans camp at the edge of a town, by its road, not in its streets
    var AW = { x: -478, z: 462 }, KT = { x: -84, z: 122 }, MW = { x: 330, z: 158 }, ROUTES = [
      [AW, KT, MW], [MW, KT, AW], [KT, { x: -480, z: -120 }, { x: -700, z: 100 }, AW], [MW, { x: 600, z: 110 }, { x: 760, z: 280 }, { x: 470, z: 190 }]
    ].map(function (pts) { return pts.map(function (p) { return new V3(p.x, 0, p.z); }); });
    var list = [];
    ROUTES.forEach(function (route, ri) {
      var beasts = []; for (var b = 0; b < 3; b++) beasts.push(makeDromal(scene, ri * 7 + b));
      var handlers = [folk.crowd.add({ mould: 'nomadM', face: ['m1', 'm3', 'm4', 'm2'][ri], skin: '#a8744e', top: '#8a7a5a', coat: '#6d604a', hatColor: '#c8b898' }), folk.crowd.add({ mould: ri % 2 ? 'keeperM' : 'nomadM', face: ['m2', 'm4', 'm1', 'm3'][ri], skin: '#b98a64', top: '#a89a7a', coat: '#4d5560', hatColor: '#a8906a' })];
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
            var p = pointAt(cv, 4 + i * 5.2).clone(), ahead = pointAt(cv, 2 + i * 5.2).clone();
            b.root.position.set(p.x, SE.ground(p.x, p.z) - 0.02, p.z);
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
    var hide = hideMat({ skin: true, scale: 1.7, bump: 1.5, fade: 24, glow: 1.6, rough: 0.74 }), glassM = new THREE.MeshStandardMaterial({ color: 0x3f8f8c, roughness: 0.04, metalness: 0.35, emissive: 0x0c3a40, emissiveIntensity: 0.35, transparent: true, opacity: 0.80, envMapIntensity: 1.9, flatShading: true });
    var INK = [{ 0: 0x8a6446, 1: 0x7a6650, 11: 0xffa030 }, { 0: 0x6a4c3a, 1: 0x5c5650, 11: 0xff7a28 }];
    // lightning-fused glass grows out of the shell in hexagonal spires
    var spires = (function () {
      var items = [], r = K.rng(12); for (var i = 0; i < 17; i++) { var a = r() * 6.28, d = Math.sqrt(r()) * 0.62, x = Math.sin(a) * d * 0.95, z = Math.cos(a) * d * 1.1 - 0.12, h = (0.55 + r() * 0.75) * (1.15 - d), w = 0.05 + h * 0.085, g = G().lathe([[0, -0.1], [w * 0.8, -0.1], [w, h * 0.55], [w * 0.82, h * 0.82], [0, h]], 6).toNonIndexed(); g.computeVertexNormals(); var e = new THREE.Euler(z * 0.75, r() * 3, -x * 0.85); g.applyMatrix4(new THREE.Matrix4().compose(new V3(x, 0.98 - d * d * 0.5, z), new THREE.Quaternion().setFromEuler(e), new V3(1, 1, 1))); items.push({ geo: g, matrix: new THREE.Matrix4(), color: 0xffffff }); }
      return K.merge(items);
    })();
    var dust = K.Particles(scene, 600, { normal: true });
    function make(x, z, size, tag) {
      var C = creature(scene, 'crab', hide, 18, INK[size > 1.6 ? 1 : 0], size > 1.6 ? 'e' : 'n'), root = C.root, body = C.j.body, gl = addM(spires, glassM, body, -C.at.body[0], -C.at.body[1], -C.at.body[2]); gl.castShadow = false;
      var legs = [], claws = []; ['L', 'R'].forEach(function (sd) { for (var l = 0; l < 3; l++) legs.push({ u: C.j['u' + l + sd], l: C.j['l' + l + sd], sd: sd === 'L' ? 1 : -1, ph: ((l + (sd === 'L' ? 0 : 1)) % 2) * PI + l * 0.35 }); claws.push({ arm: C.j['arm' + sd], claw: C.j['claw' + sd], fin: C.j['fin' + sd], sd: sd === 'L' ? 1 : -1, up: 0 }); });
      root.scale.setScalar(size);
      var e = { root: root, body: body, y0: C.y0, legs: legs, claws: claws, pos: root.position, home: new V3(x, 0, z), size: size, hp: 60 * size, maxHp: 60 * size, alive: true, r: 1.1 * size, name: size > 1.6 ? 'Elder Glassback' : 'Glassback', kind: 'glassback', st: 'buried', t: 0, cd: 0, yaw: Math.random() * 6, stagger: 0, tag: tag || '', phase: 0, boss: false, leash: 50 };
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
            else if (e.st === 'wind') { speed = 0; e.claws.forEach(function (cl) { cl.to = 1 - e.wind / 0.6; }); e.wind -= dt; if (e.wind <= 0) { e.st = 'chase'; e.cd = 1.4; e.claws.forEach(function (cl) { cl.to = -0.6; cl.up = Math.min(cl.up, 0.2); }); if (dist < 2.6 * sz + 0.6) { if (hero.hurt(8 + sz * 7, e.pos)) { if (SE.onPlayerHit) SE.onPlayerHit(8 + sz * 7, e); } } K.audio.noise(0.12, { vol: 0.08, type: 'bandpass', freq: 2600 }); } }
            else if (dist > 2.2 * sz) speed = 5.2 + (sz < 1.3 ? 1 : 0);
            else if (e.cd <= 0) { e.st = 'wind'; e.wind = 0.6; K.audio.tone(600, 0.12, { type: 'square', vol: 0.03, slide: 900 }); }
            e.yaw = K.dampAngle(e.yaw, want, 6, dt);
            e.pos.x += Math.sin(e.yaw) * speed * dt; e.pos.z += Math.cos(e.yaw) * speed * dt; SE.collide(e.pos, 0.8 * sz, e.pos.y + 0.5);
            e.pos.y = g; e.body.rotation.x = 0;
            if (speed > 0 && Math.random() < dt * 8) dust.spawn(e.pos.x, g + 0.1, e.pos.z, (Math.random() - 0.5) * 2, 0.8, (Math.random() - 0.5) * 2, 0xd8b890, 0.8, 0.6, 1, 2);
          }
          e.phase += dt * (speed > 0 ? 12 : 1.5);
          var mv = speed > 0 ? 1 : 0.06;
          e.legs.forEach(function (L) { var a = Math.sin(e.phase + L.ph), up = Math.max(0, Math.cos(e.phase + L.ph)); L.u.rotation.y = a * 0.34 * mv * L.sd * -1; L.u.rotation.z = up * 0.34 * mv * L.sd; L.l.rotation.z = -up * 0.30 * mv * L.sd; });
          e.claws.forEach(function (cl, i) { var idle = Math.sin(e.t * 1.7 + i * 2) * 0.08; cl.to = e.st === 'wind' ? cl.to : (cl.to || 0) * Math.exp(-dt * 4); cl.up += ((cl.to || 0) - cl.up) * Math.min(1, dt * 16); cl.arm.rotation.x = -0.95 * cl.up + idle; cl.arm.rotation.y = cl.sd * (0.35 * cl.up - 0.1); cl.claw.rotation.x = -0.5 * cl.up; cl.fin.rotation.x = -0.35 - 0.5 * Math.max(0, cl.up) - Math.max(0, Math.sin(e.t * 2.3 + i)) * 0.2; });
          e.body.position.y = e.y0 + Math.abs(Math.sin(e.phase)) * 0.035 * mv + (e.st === 'wind' ? (1 - e.wind / 0.6) * 0.16 : 0) - (e.stagger > 0 ? 0.12 : 0);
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
    var M = hideMat({ scale: 0.8, bump: 2.2, fade: 130, glow: 3 }), INK = { 0: 0x9a7250, 1: 0x6b5846, 7: 0xcbb890, 11: 0xffb040, 12: 0x5a1c16 };
    var seg0 = sculpt(D.wseg.lod[0], INK, 'wseg0'), seg1 = sculpt(D.wseg.lod[1], INK, 'wseg1'), headG = sculpt(D.whead.lod[0], INK, 'whead'), root = new THREE.Group(); scene.add(root);
    for (var i = 0; i < N; i++) { var r = 5.2 * (1 - Math.pow(i / N, 1.6) * 0.80) * (i < 3 ? 0.90 + i * 0.05 : 1), g = new THREE.Group(), me = addM(i ? seg0 : headG, M, g); me.scale.set(r, r, i ? Math.max(r, 2.6) : r); me.rotation.z = i ? Math.sin(i * 0.5) * 0.12 : 0; root.add(g); segs.push({ g: g, r: r, me: me }); }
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
      var dur = 9, Lpath = 150, C0 = W.center, g0 = SE.ground(C0.x, C0.z), g1 = SE.ground(C0.x + W.dir.x * Lpath, C0.z + W.dir.z * Lpath), gm = SE.ground(C0.x + W.dir.x * Lpath / 2, C0.z + W.dir.z * Lpath / 2);
      function arc(u) { var k = Math.max(-0.35, Math.min(1.35, u)), top = Math.max(26, gm - (g0 + g1) / 2 + 22); return g0 + (g1 - g0) * k + (k < 0 || k > 1 ? -8 - 90 * (k < 0 ? -k : k - 1) : Math.sin(k * PI) * top - 8); }
      // the head travels along an arc that rises from the sand, and dives back in
      for (var i = 0; i < N; i++) {
        var s = W.t * 22 - i * 3.0;                         // distance along path
        var u = s / Lpath, px = W.center.x + W.dir.x * s, pz = W.center.z + W.dir.z * s, gy = SE.ground(px, pz);
        var h = arc(u) - gy;
        var h2 = arc((s + 1) / Lpath) - gy;
        var seg = segs[i]; seg.g.position.set(px, gy + h, pz);
        seg.g.lookAt(px + W.dir.x, gy + h2, pz + W.dir.z);
        seg.g.visible = h + seg.r * 1.5 > -1; if (i) seg.me.geometry = seg.g.position.distanceTo(c.camera.position) < 60 ? seg0 : seg1; seg.g.rotateZ(Math.sin(W.t * 1.3 - i * 0.22) * 0.25);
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
    var Ms = hideMat({ scale: 0.75, bump: 1.3, fade: 60, glow: 3.2 }), INK = { 10: 0xb89a72, 11: 0x8f78ff }, Mc = new THREE.MeshStandardMaterial({ color: 0x8a6aff, emissive: 0x5a30ff, emissiveIntensity: 1.25, roughness: 0.08, metalness: 0.2, envMapIntensity: 1.6, flatShading: true });
    var gB = sculpt(D.sblock.lod[0], INK, 'sblock'), gH = sculpt(D.shead.lod[0], INK, 'shead'), gF = sculpt(D.sfist.lod[0], INK, 'sfist');
    var root = new THREE.Group(); scene.add(root); root.position.set(at.x, at.y, at.z);
    var core = addM(new THREE.IcosahedronGeometry(0.9, 1), Mc, root, 0, 4.2, 0);
    var light = new THREE.PointLight(0x8a6aff, 0, 30, 2); light.position.set(0, 4.2, 0); root.add(light);
    var blocks = [];
    // a crude giant built from carved stones: head, shoulders, two fists, a ring around the core
    var layout = [[0, 7.2, 0, 1.6, 1.4, 1.4], [-2.6, 5.6, 0, 1.6, 1.3, 1.3], [2.6, 5.6, 0, 1.6, 1.3, 1.3], [-3.4, 3.4, 0.4, 1.1, 1.8, 1.1], [3.4, 3.4, 0.4, 1.1, 1.8, 1.1], [-3.6, 1.4, 0.8, 1.5, 1.4, 1.5], [3.6, 1.4, 0.8, 1.5, 1.4, 1.5], [-1.2, 1.2, 0, 1.2, 2.0, 1.2], [1.2, 1.2, 0, 1.2, 2.0, 1.2]];
    for (var i = 0; i < 6; i++) { var a = i / 6 * PI * 2; layout.push([Math.cos(a) * 2.0, 4.2 + Math.sin(a) * 2.0, 0, 0.8, 0.8, 0.8]); }
    // the king's mask, two shoulders, forearms, fists, legs and a ring of ribs round the core
    layout.forEach(function (L, i) { var fist = i === 5 || i === 6, m = addM(i === 0 ? gH : fist ? gF : gB, Ms, root, L[0], L[1], L[2]); if (i === 0) m.scale.setScalar(1.12); else if (fist) m.scale.set(i === 5 ? -1.25 : 1.25, 1.25, 1.25); else m.scale.set(L[3] / 1.4, L[4] / 1.42, L[5] / 1.4); if (i > 8) m.rotation.z = Math.atan2(L[1] - 4.2, L[0]) - PI / 2; blocks.push({ m: m, home: new V3(L[0], L[1], L[2]), vel: new V3(), flying: false }); });
    var glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTex(), color: 0x8a6aff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); glow.scale.setScalar(5); glow.position.set(0, 4.2, 0); root.add(glow);
    var dust = K.Particles(scene, 500, { normal: true });
    var thrown = [], rock = addM(gB, Ms, scene); rock.scale.setScalar(1.0); rock.visible = false;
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
        else if (!E.thrown) { E.thrown = true; var w = hb.m.getWorldPosition(new V3()), tgt = hp.clone(); tgt.y += 1; var fl = 1.1; var v = tgt.sub(w).divideScalar(fl); v.y += 4.9 * fl; rock.visible = true; thrown.push({ p: w, v: v, t: 0 }); hb.m.visible = false; K.audio.noise(0.4, { vol: 0.1, freq: 600, slide: 200 }); }
        if (E.t > 2.6) { hb.m.visible = true; hb.m.position.copy(hb.home); E.st = 'idle'; E.cd = 2.5; E.thrown = false; E.exposed = 2; }
      }
      for (var j = thrown.length - 1; j >= 0; j--) {
        var s = thrown[j]; s.t += dt; s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt); rock.position.copy(s.p); rock.rotation.x += dt * 6; rock.rotation.z += dt * 3;
        dust.spawn(s.p.x, s.p.y, s.p.z, 0, 0, 0, 0xb09aff, 0.25, 1.0, 0, 0);
        var hit = s.p.distanceTo(tmp.set(hp.x, hp.y + 1, hp.z)) < 1.6;
        if (hit || s.p.y < SE.ground(s.p.x, s.p.z) + 0.5) { if (hit && hero.hurt(26, s.p)) { if (SE.onPlayerHit) SE.onPlayerHit(26, E); } for (var k2 = 0; k2 < 30; k2++) dust.spawn(s.p.x, s.p.y, s.p.z, (Math.random() - 0.5) * 9, Math.random() * 6, (Math.random() - 0.5) * 9, 0xc8a882, 1, 0.9, 7, 1); K.audio.thud(0.8); thrown.splice(j, 1); rock.visible = thrown.length > 0; }
      }
      E.telegraph = (E.st === 'slam' && E.t < 1.1) ? E.t / 1.1 : (E.st === 'throw' && E.t < 1) ? E.t : 0;
      dust.update(dt, c.stage.height * 0.9);
    };
    E.home = new V3(at.x, 0, at.z);
    return E;
  };
})();
