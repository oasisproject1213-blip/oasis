/* =====================================================================================
   PELAGIC FRONTIER · reef: everything that stays put. Coral gardens, kelp, sea grass, rocks,
   palms, Saltmere Haven (stilt village, piers, sub dock, wind turbine, lighthouse), Fathom
   Station, the two wrecks, the Drowned Gate, the Ember Vents, salvage crates.

   PF.platforms   walkable decks [{x,z,hw,hd,c,s,y}] (oriented boxes). PF.groundAt(x,z,y) uses them
   PF.solids      spheres that push vehicles and divers out [{x,y,z,r}]
   PF.crates      salvage pickups [{id, pos, value, taken, mesh}]
   PF.pois        places to discover [{id, name, x,y,z, r, oc, note}]
   PF.docks       where the Wren can recharge / upgrade [{id, name, x,y,z, r}]

   EXPAND: a new place = a build function below + a PF.pois entry (and SITES in ocean.js).
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, PF = window.PF, S = PF.SITES, ss = PF.ss;
  var V3 = THREE.Vector3, PI = Math.PI;
  PF.platforms = []; PF.solids = []; PF.crates = []; PF.pois = []; PF.docks = []; PF.boats = []; PF.spinners = []; PF.beacons = [];

  /* ---------------------------------------------------------------- helpers */
  function box(w, h, d) { return new THREE.BoxGeometry(w, h, d); }
  function cyl(rt, rb, h, seg) { return new THREE.CylinderGeometry(rt, rb, h, seg || 8); }
  var X = K.xf;
  /* surface presets: each part of a model says what it is made of (item.m) and gets that texture */
  var PRE = {
    wood: { tri: { t: 'wood', s: 2.2, k: 1 }, roughness: 0.85 }, thatch: { tri: { t: 'thatch', s: 1.4, k: 1, g: 1.35 }, roughness: 0.95 },
    paint: { tri: { t: 'plaster', s: 2.6, k: 0.8 }, roughness: 0.7 }, metal: { tri: { t: 'panel', s: 3, k: 0.7, g: 1.15 }, roughness: 0.38, metalness: 0.45 },
    rust: { tri: { t: 'rust', s: 4.5, k: 1, g: 1.2 }, roughness: 0.9, metalness: 0.2 }, stone: { tri: { t: 'stone', s: 4, k: 1 }, roughness: 0.9 },
    rock: { tri: { t: 'rock', s: 5, k: 1 }, roughness: 0.95 }, plain: {}, glow: {}
  };
  PF.PRE = PRE;
  function merged(items, op) {
    op = op || {}; var groups = {}, g = new THREE.Group();
    items.forEach(function (it) { var k = it.emissive > 0 ? 'glow' : (it.m || op.m || 'plain'); (groups[k] = groups[k] || []).push(it); });
    Object.keys(groups).forEach(function (k) {
      var o = Object.assign({ merged: true, roughness: 0.8 }, op, PRE[k]); delete o.m;
      var m = new THREE.Mesh(K.merge(groups[k]), PF.mat(o)); m.castShadow = k !== 'glow'; m.receiveShadow = true; g.add(m);
    });
    return g;
  }
  function deck(x, z, hw, hd, yaw, y) { PF.platforms.push({ x: x, z: z, hw: hw, hd: hd, c: Math.cos(yaw), s: Math.sin(yaw), y: y }); }
  function solid(x, y, z, r) { PF.solids.push({ x: x, y: y, z: z, r: r }); }
  PF.groundAt = function (x, z, y) {
    var g = PF.height(x, z);
    for (var i = 0; i < PF.platforms.length; i++) {
      var p = PF.platforms[i], dx = x - p.x, dz = z - p.z, lx = dx * p.c - dz * p.s, lz = dx * p.s + dz * p.c;
      if (Math.abs(lx) <= p.hw && Math.abs(lz) <= p.hd && p.y > g && p.y <= y + 0.7) g = p.y;
    }
    return g;
  };
  /* instanced scatter. list: [{x,y,z,ry,rx,rz,s,sy,color}] */
  var M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P3 = new V3(), SC = new V3(), C = new THREE.Color();
  function inst(geo, mat, list, o) {
    o = o || {};
    var m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach(function (it, i) {
      E.set(it.rx || 0, it.ry || 0, it.rz || 0); if (it.q) Q.copy(it.q); else Q.setFromEuler(E); P3.set(it.x, it.y, it.z); SC.set(it.s || 1, it.sy || it.s || 1, it.sz || it.s || 1);
      M4.compose(P3, Q, SC); m.setMatrixAt(i, M4); if (it.color != null) { C.set(it.color); if (it.cv) C.offsetHSL(0, 0, it.cv); m.setColorAt(i, C); }
    });
    m.count = list.length; m.castShadow = !!o.cast; m.receiveShadow = o.receive !== false; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.frustumCulled = false;   // r128 culls instanced meshes by the base geometry only
    // AAA perf pass: far instances draw a decimated copy (kit K.decimate), and small props stop drawing past ~220 m
    // (deep in the fog either way). Both distances scale with the graphics tier.
    if (OASIS.Kit.instLOD) OASIS.Kit.instLOD(m, { far: o.far || 220, dist: o.lodDist === 0 ? 0 : o.lodDist || 45, keep: o.keep });
    PF.scene.add(m); return m;
  }
  PF.inst = inst;
  function pick(r, arr) { return arr[Math.floor(r() * arr.length)]; }
  function nightGlow(m, k) {   // instanced colour gently fluoresces at night
    var prev = m.onBeforeCompile;
    m.onBeforeCompile = function (sh) { prev(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (0.06 + uPfNight * ' + k.toFixed(2) + ');'); };
    var key = m.customProgramCacheKey(); m.customProgramCacheKey = function () { return key + 'ng' + k; };
    return m;
  }
  PF.nightGlow = nightGlow;
  function displace(g, amt, f, seed) {
    var p = g.attributes.position;
    for (var i = 0; i < p.count; i++) { var x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = K.noise2(x * f + seed, z * f + y * f * 0.7 - seed) - 0.5; var l = Math.sqrt(x * x + y * y + z * z) || 1; p.setXYZ(i, x + x / l * n * amt, y + y / l * n * amt, z + z / l * n * amt); }
    g.computeVertexNormals(); return g;
  }

  /* ---------------------------------------------------------------- geometry kits */
  function grassClump() { var items = [], r = K.rng(12); for (var i = 0; i < 9; i++) { var g = new THREE.PlaneGeometry(0.06, 1, 1, 4); g.translate(0, 0.5, 0); var pp = g.attributes.position; for (var j = 0; j < pp.count; j++) { var y = pp.getY(j); pp.setX(j, pp.getX(j) * (1 - y * 0.6)); } items.push({ geo: X(g, (r() - 0.5) * 0.7, 0, (r() - 0.5) * 0.7, 0, r() * PI, (r() - 0.5) * 0.3, 1, 0.6 + r() * 0.6) }); } return K.merge(items); }
  function kelpStem() { var stem = new THREE.CylinderGeometry(0.03, 0.055, 1, 6, 14); stem.translate(0, 0.5, 0); return stem;
  }
  function rockGeo(seed) { var g = new THREE.IcosahedronGeometry(1, 7); displace(g, 0.55, 1.1, seed); displace(g, 0.18, 3.7, seed + 5); var p = g.attributes.position; for (var i = 0; i < p.count; i++) if (p.getY(i) < -0.35) p.setY(i, -0.35 + (p.getY(i) + 0.35) * 0.3); return PF.Garden.smooth(g); }
  function palmGeo(part) {
    var items = [], fr = [], r = K.rng(41), x = 0, y = 0, z = 0, lean = 0.22;
    for (var i = 0; i < 9; i++) { var h = 1.0; var g = cyl(0.17 - i * 0.008, 0.19 - i * 0.008, h + 0.05, 12); g.translate(0, h / 2, 0); items.push({ geo: X(g, x, y, z, 0, 0, -lean * i / 9), color: i % 2 ? 0x8a6a48 : 0x7a5c3e }); x += Math.sin(lean * i / 9) * h; y += Math.cos(lean * i / 9) * h; }
    for (var f = 0; f < 9; f++) {
      var a = f / 9 * PI * 2 + r() * 0.3, fg = new THREE.PlaneGeometry(4.2, 1.5, 12, 2); fg.translate(2.1, 0, 0);
      var pp = fg.attributes.position; for (var j = 0; j < pp.count; j++) { var fx = pp.getX(j), w = 1 - fx / 4.4; pp.setZ(j, pp.getY(j) * w); pp.setY(j, -fx * fx * 0.07 + Math.abs(pp.getY(j)) * 0.35 * w); }
      fg.computeVertexNormals(); fr.push({ geo: X(fg, x, y, z, 0, a, 0.18), color: f % 2 ? 0x4f8a2e : 0x3f7a28 });
    }
    for (var c = 0; c < 4; c++) items.push({ geo: X(new THREE.SphereGeometry(0.17, 10, 8), x + Math.cos(c * 1.6) * 0.25, y - 0.25, z + Math.sin(c * 1.6) * 0.25), color: 0x5a4a20 });
    return K.merge(part === 'fronds' ? fr : items);
  }

  /* ---------------------------------------------------------------- scatter nature */
  function scatterNature() {
    var r = K.rng(1234), lists = { branch: [], brain: [], table: [], fan: [], tube: [], barrel: [], lettuce: [], whip: [], anem: [], heads: [], grass: [], kelp: [], rock: [], palm: [], lrock: [] };
    var REEF = [0xe07a8c, 0xe8954a, 0x9a72c8, 0xd8b850, 0x58b0a0, 0xc8564e, 0xdccaa8, 0xf09a84, 0x7a86c8, 0xa8a24c, 0xb06a8e, 0xc88a5a];
    function tryPlace(cx, cz, rad, n, fn) { for (var i = 0; i < n; i++) { var a = r() * PI * 2, d = Math.sqrt(r()) * rad, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; fn(x, z, PF.height(x, z), PF.normalY(x, z)); } }
    function plant(r, it) {   // pick a species for a spot
      var t = r();
      if (t < 0.27) lists.branch.push(it);
      else if (t < 0.4) { it.s *= 0.8; lists.brain.push(it); }
      else if (t < 0.5) { it.s *= 0.85; lists.table.push(it); }
      else if (t < 0.62) { it.s *= 0.9 + r() * 0.5; if (!it.q) it.rx = (r() - 0.5) * 0.3; lists.fan.push(it); }
      else if (t < 0.73) lists.tube.push(it);
      else if (t < 0.86) { it.s *= 1.1; lists.lettuce.push(it); }
      else if (t < 0.93) { it.s *= 0.9; lists.whip.push(it); }
      else if (t < 0.985) lists.anem.push(it);
      else { it.s = 0.45 + r() * 0.6; it.color = pick(r, [0xc87868, 0xc09a68, 0x9a789a]); lists.barrel.push(it); }
    }
    var UP = new V3(0, 1, 0), tq = new THREE.Quaternion();
    function onSurface(r, pos, nrm, s) { nrm.lerp(UP, 0.35).normalize(); return { x: pos.x - nrm.x * 0.05, y: pos.y - nrm.y * 0.05, z: pos.z - nrm.z * 0.05, q: new THREE.Quaternion().setFromUnitVectors(UP, nrm).multiply(tq.setFromAxisAngle(UP, r() * 6.28)), s: s, color: pick(r, REEF), cv: (r() - 0.5) * 0.14 }; }
    // coral heads: limestone towers completely grown over
    var hg = [PF.Garden.geo.head(3), PF.Garden.geo.head(11), PF.Garden.geo.head(23)], hr = K.rng(808), heads = PF.Garden.heads, crateSpots = crateList();
    [[S.reef.x, S.reef.z, 150, 260, 46], [S.haven.x + 60, S.haven.z - 40, 190, 160, 18], [S.gull.x, S.gull.z, 55, 60, 7], [S.maiden.x, S.maiden.z, 70, 60, 6], [S.hole.x, S.hole.z, 100, 80, 10]].forEach(function (Z) {
      for (var i = 0, n = 0; i < Z[3] && n < Z[4]; i++) {
        var a = hr() * PI * 2, d = Math.sqrt(hr()) * Z[2], x = Z[0] + Math.cos(a) * d, z = Z[1] + Math.sin(a) * d, h = PF.height(x, z), s = 1.6 + Math.pow(hr(), 1.6) * 3.6; s = Math.min(s, (-h - 2.2) / 1.35);
        if (s < 1.3 || h < -44 || PF.normalY(x, z) < 0.7 || Math.abs(z - (S.haven.z - 14)) < 16 && x > S.haven.x && x < S.haven.x + 210) continue;
        if (Z[0] === S.hole.x && Math.hypot(x - Z[0], z - Z[1]) < 56 || Z[0] === S.gull.x && d < 16 || Z[0] === S.maiden.x && d < 40) continue;
        if (heads.some(function (q) { return Math.hypot(q.x - x, q.z - z) < (q.r + s) * 1.35; }) || crateSpots.some(function (q) { return Math.hypot(q.x - x, q.z - z) < s * 1.5 + 2; })) continue;
        n++; var kind = Math.floor(hr() * 3), sy = s * (0.8 + hr() * 0.5), ry = hr() * 6.28, H = { x: x, y: h + sy * 0.28, z: z, r: s, ry: ry, s: s, sy: sy, k: kind, corals: [] }; heads.push(H);
        var tm = new THREE.Mesh(hg[kind]); tm.position.set(x, H.y, z); tm.rotation.y = ry; tm.scale.set(s, sy, s);
        PF.Garden.growOn(tm, Math.round(24 + s * s * 7), function (p, nr) { if (p.y > PF.height(p.x, p.z) - 0.1 && p.y < -1.6) H.corals.push(onSurface(hr, p, nr, 0.35 + hr() * 0.55)); }, hr, -0.3);
      }
    });
    PF.Garden.plantAll = function () {   // called once every place is built, so nothing grows where something else stands
      var pts = PF.Garden.clear || [];
      heads.forEach(function (H) {
        if (pts.some(function (q) { return Math.hypot(q.x - H.x, q.z - H.z) < H.r * 1.35 + (q.rad || 2) && Math.abs(q.y - H.y) < H.sy * 1.4 + (q.rad || 2); })) { H.off = true; return; }
        solid(H.x, H.y, H.z, H.r * 0.92); H.corals.forEach(function (it) { plant(hr, it); }); lists.heads.push(H);
      });
      [[PF.Garden.maiden, 420, 0.5], [PF.Garden.gull, 240, 0.4]].forEach(function (W) { if (W[0]) W[0].forEach(function (o) { PF.Garden.growOn(o, W[1] / W[0].length, function (p, nr) { if (p.y > PF.height(p.x, p.z) + 0.1) plant(hr, onSurface(hr, p, nr, W[2] * (0.5 + hr() * 0.9))); }, hr, 0.35); }); });
      var headM = PF.mat({ merged: true, glow: 0, roughness: 0.95, tri: { t: 'rock', s: 2.2, k: 1, g: 1.5 } });
      hg.forEach(function (g, k) { inst(g, headM, lists.heads.filter(function (H) { return H.k === k; }).map(function (H) { return { x: H.x, y: H.y, z: H.z, ry: H.ry, s: H.s, sy: H.sy }; }), { cast: true, far: 260, lodDist: 60 }); });
      corals();
    };
    // coral gardens: Lumen Reef, the Haven shallows, the Gull wreck, the blue-hole rim
    [[S.reef.x, S.reef.z, 170, 900], [S.haven.x, S.haven.z, 230, 420], [S.gull.x, S.gull.z, 60, 90], [S.hole.x, S.hole.z, 110, 160], [S.maiden.x, S.maiden.z, 70, 50]].forEach(function (Z) {
      tryPlace(Z[0], Z[1], Z[2], Z[3], function (x0, z0, h0, ny0) {
        if (h0 > -2.2 || h0 < -40 || ny0 < 0.72) return;
        if (K.fbm2(x0 * 0.02 + 4, z0 * 0.02 - 2, 3) < 0.4) return;
        var n = 5 + Math.floor(r() * 12), base = pick(r, REEF), rad = 2 + r() * 4;
        for (var k = 0; k < n; k++) {
          var a = r() * 6.28, d = Math.sqrt(r()) * rad, x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d, h = PF.height(x, z);
          if (h > -1.8) continue;
          var col = r() < 0.55 ? base : pick(r, REEF), s = 0.45 + r() * 0.9;
          plant(r, { x: x, y: h - 0.05, z: z, ry: r() * 6.28, s: s, color: col, cv: (r() - 0.5) * 0.14 });
        }
      });
    });
    // sea grass meadows in the shallows
    tryPlace(S.haven.x, S.haven.z, 420, 5200, function (x, z, h, ny) { if (h > -1.6 || h < -22 || ny < 0.85) return; if (K.fbm2(x * 0.03, z * 0.03 + 9, 3) < 0.5) return; lists.grass.push({ x: x, y: h, z: z, ry: r() * 6.3, s: 0.7 + r() * 0.6, sy: 0.6 + r() * 0.9, color: r() < 0.5 ? 0x6e8f3c : 0x5d8038, cv: (r() - 0.5) * 0.1 }); });
    // the kelp forest + a few scattered strands
    tryPlace(S.kelp.x, S.kelp.z, 165, 1100, function (x, z, h, ny) { if (h > -14 || ny < 0.6) return; var top = -1.5 - r() * 4; lists.kelp.push({ x: x, y: h, z: z, ry: r() * 6.3, s: 1 + r() * 0.5, sy: top - h, color: 0xffffff, cv: (r() - 0.5) * 0.15 }); });
    tryPlace(S.haven.x + 150, S.haven.z - 220, 220, 220, function (x, z, h, ny) { if (h > -12 || h < -45 || ny < 0.7) return; if (K.fbm2(x * 0.015, z * 0.015, 2) < 0.55) return; lists.kelp.push({ x: x, y: h, z: z, ry: r() * 6.3, s: 1, sy: -2 - r() * 3 - h, color: 0xffffff }); });
    // rocks everywhere underwater, boulders on the islands
    tryPlace(0, 0, 900, 2600, function (x, z, h, ny) { if (h > -2 || ny < 0.55) return; var s = 0.6 + Math.pow(r(), 3) * 6; lists.rock.push({ x: x, y: h + s * 0.1, z: z, ry: r() * 6.3, rx: r() * 0.5, s: s, sy: s * (0.5 + r() * 0.4), color: h < -80 ? 0x3e4044 : pick(r, [0x7a7268, 0x6a665e, 0x8a8070]), cv: (r() - 0.5) * 0.08 }); });
    PF.ISLES.concat([{ x: S.haven.x, z: S.haven.z, r: 120 }]).forEach(function (I) {
      tryPlace(I.x, I.z, I.r * 1.2, I.r * 3, function (x, z, h, ny) {
        if (h < 1.3 || ny < 0.82) return;
        if (Math.hypot(x - S.haven.x, z - S.haven.z) < 130) { var aa = Math.atan2(z - S.haven.z, x - S.haven.x); if (Math.abs(PF.angDiff(aa, 0)) < 0.75) return; }   // keep the village clear
        if (r() < 0.82) lists.palm.push({ x: x, y: h - 0.2, z: z, ry: r() * 6.3, s: 0.8 + r() * 0.5 });
        else lists.lrock.push({ x: x, y: h, z: z, ry: r() * 6.3, s: 0.4 + r() * 1.2, sy: 0.5, color: 0x8a8070 });
      });
    });
    var GG = PF.Garden.geo, POLYP = { t: 'polyp', s: 0.4, k: 1, g: 1.3 };
    function corals() {
      var FAR = { far: 150, lodDist: 26, keep: 0.12 };   // the water hides them long before that
      var hard = nightGlow(PF.mat({ merged: true, glow: 0, roughness: 0.72, tri: POLYP }), 0.35), thin = nightGlow(PF.mat({ merged: true, glow: 0, roughness: 0.75, side: THREE.DoubleSide, leaf: 0.5, tri: { t: 'polyp', s: 0.25, k: 0.6 } }), 0.4);
      var soft = nightGlow(PF.mat({ merged: true, glow: 0, roughness: 0.7, side: THREE.DoubleSide, leaf: 0.6, swell: [0.09, 1.1, 1.2] }), 0.45), spg = nightGlow(PF.mat({ merged: true, glow: 0, roughness: 0.8, side: THREE.DoubleSide, tri: { t: 'skin', s: 0.4, k: 1 } }), 0.4);
      inst(GG.staghorn(3), hard, lists.branch.filter(function (q, i) { return i % 2; }), FAR); inst(GG.staghorn(44), hard, lists.branch.filter(function (q, i) { return !(i % 2); }), FAR);
      inst(GG.brain(), hard, lists.brain, FAR); inst(GG.table(), hard, lists.table, FAR); inst(GG.lettuce(), thin, lists.lettuce, FAR); inst(GG.fan(), soft, lists.fan, FAR); inst(GG.whip(), soft, lists.whip, FAR);
      lists.anem.forEach(function (q) { q.color = pick(r, [0xd8e0b0, 0xc8a8d8, 0xa8d8c0, 0xe8b8a0]); }); inst(GG.anemone(), nightGlow(PF.mat({ merged: true, glow: 0, roughness: 0.5, leaf: 0.8, swell: [0.12, 1.6, 1.0] }), 0.6), lists.anem, FAR);
      inst(GG.tube(), spg, lists.tube, FAR); inst(GG.barrel(), spg, lists.barrel, FAR);
    }
    inst(grassClump(), PF.mat({ roughness: 0.9, side: THREE.DoubleSide, leaf: 0.5, swell: [0.2, 1.2, 1.0] }), lists.grass, { receive: false });
    inst(GG.kelp(), PF.mat({ merged: true, glow: 0, roughness: 0.6, side: THREE.DoubleSide, swell: [1.5, 0.5, 2.6], leaf: 1.5, near: 2.2, map: PF.TEX.kelp, alphaTest: 0.45 }), lists.kelp, { receive: false, lodDist: 60, keep: 0.6 });
    inst(kelpStem(), PF.mat({ color: 0x7a6a2c, roughness: 0.7, swell: [1.5, 0.5, 2.6], near: 1.2 }), lists.kelp, { receive: false });
    var rockM = PF.mat({ roughness: 0.95, tri: { t: 'rock', s: 3.5, k: 1, g: 1.25 } });
    inst(rockGeo(1), rockM, lists.rock.filter(function (x, i) { return i % 2; })); inst(rockGeo(7), rockM, lists.rock.filter(function (x, i) { return !(i % 2); }));
    inst(rockGeo(4), rockM, lists.lrock, { cast: true, far: 700 });
    inst(palmGeo('trunk'), PF.mat({ merged: true, glow: 0, roughness: 0.9, sway: 0.012, tri: { t: 'bark', s: 1.2, k: 1 } }), lists.palm, { cast: true, far: 1400, lodDist: 0 });
    inst(palmGeo('fronds'), PF.mat({ merged: true, glow: 0, roughness: 0.75, side: THREE.DoubleSide, sway: 0.012, map: PF.TEX.leaf, alphaTest: 0.5 }), lists.palm, { cast: true, far: 1400, lodDist: 0 });
    // island undergrowth: ferns, shrubs and long grass
    var ferns = [], tufts = [], ir = K.rng(515);
    PF.ISLES.concat([{ x: S.haven.x, z: S.haven.z, r: 125 }]).forEach(function (I) { for (var i = 0; i < I.r * 70; i++) { var a = ir() * 6.28, d = Math.sqrt(ir()) * I.r * 1.2, x = I.x + Math.cos(a) * d, z = I.z + Math.sin(a) * d, h = PF.height(x, z); if (h < 1.7 || PF.normalY(x, z) < 0.8) continue; var cl = K.fbm2(x * 0.06, z * 0.06, 2); if (ir() < 0.08 && cl > 0.42) ferns.push({ x: x, y: h - 0.05, z: z, ry: ir() * 6.3, s: 0.28 + ir() * 0.3, color: ir() < 0.5 ? 0xffffff : 0xc8d8a0 }); else if (cl > 0.36) tufts.push({ x: x, y: h - 0.05, z: z, ry: ir() * 6.3, s: 0.55 + ir() * 0.3, sy: 0.35 + ir() * 0.4, color: ir() < 0.6 ? 0x3f6a1c : 0x5a7426, cv: (ir() - 0.5) * 0.08 }); } });
    var fg = palmGeo('fronds'); fg.computeBoundingBox(); fg.translate(-(fg.boundingBox.min.x + fg.boundingBox.max.x) / 2, -fg.boundingBox.max.y + 1.3, 0);
    inst(fg, PF.mat({ merged: true, glow: 0, roughness: 0.7, side: THREE.DoubleSide, map: PF.TEX.leaf, alphaTest: 0.5, leaf: 0.6 }), ferns, { cast: true, far: 420, lodDist: 0 });
    inst(grassClump(), PF.mat({ roughness: 0.9, side: THREE.DoubleSide, leaf: 0.5, swell: [0.1, 1.9, 0.6] }), tufts, { far: 110, lodDist: 0 });
    PF.kelpList = lists.kelp;
    lists.lrock.forEach(function (it) { solid(it.x, it.y, it.z, it.s * 0.9); });
    lists.rock.forEach(function (it) { if (it.s > 2.5) solid(it.x, it.y, it.z, it.s * 0.8); });
  }

  /* ---------------------------------------------------------------- Saltmere Haven */
  var WOOD = 0x8a6a4a, WOOD2 = 0x6e5238, THATCH = 0xc9a868, PAINT = [0xe8efe8, 0x8fc6c4, 0xe9b08a, 0xf2d9a2, 0x9fb8d8, 0xd88a7a];
  function stiltHouse(items, x, z, yaw, r, ground) {
    var deckY = 2.6, w = 5.2 + r() * 1.6, d = 5 + r() * 1.4, hw = 3.6 + r() * 0.6, paint = pick(r, PAINT), floors = ground < -0.5 ? 1 : (r() < 0.25 ? 2 : 1);
    function add(g, col, em, mt) { items.push({ geo: X(g, 0, 0, 0, 0, 0, 0).applyMatrix4(new THREE.Matrix4().makeRotationY(yaw)).translate(x, 0, z), color: col, emissive: em || 0, m: mt || 'wood' }); }
    add(X(box(w + 1.6, 0.25, d + 1.6), 0, deckY, 0), WOOD);
    [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1]].forEach(function (q) { var py = (deckY + Math.max(ground, -9)) / 2, ph = deckY - Math.max(ground, -9) + 0.5; add(X(cyl(0.16, 0.2, ph, 6), q[0] * (w / 2 + 0.6), py - 0.25, q[1] * (d / 2 + 0.6)), WOOD2); });
    var wallH = 2.7 * floors;
    add(X(box(hw * 1.25, wallH, hw), 0, deckY + wallH / 2 + 0.12, 0), paint, 0, 'paint');
    add(X(box(hw * 1.25 + 0.12, 0.22, hw + 0.12), 0, deckY + 0.2, 0), 0xe8e4da, 0, 'paint'); add(X(box(hw * 1.25 + 0.12, 0.16, hw + 0.12), 0, deckY + wallH + 0.05, 0), 0xe8e4da, 0, 'paint');
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { add(X(box(0.16, wallH, 0.16), q[0] * (hw * 0.625 + 0.02), deckY + wallH / 2 + 0.12, q[1] * (hw / 2 + 0.02)), 0xe8e4da, 0, 'paint'); });
    // planks
    add(X(box(0.9, 1.9, 0.08), 0, deckY + 1.05, hw / 2 + 0.03), 0x3a2a20);
    [-1, 1].forEach(function (sd) { add(X(box(1.0, 0.9, 0.1), sd * hw * 0.38, deckY + 1.6, hw / 2 + 0.02), 0x3a5a6a, 0, 'paint'); add(X(box(1.1, 0.08, 0.25), sd * hw * 0.38, deckY + 1.08, hw / 2 + 0.1), 0xe8e4da, 0, 'paint'); add(X(box(0.8, 0.7, 0.08), sd * hw * 0.38, deckY + 1.6, hw / 2 + 0.06), 0xffc878, 1.2); add(X(box(0.08, 0.7, 0.8), sd * (hw * 0.625 + 0.03), deckY + 1.6 + (floors - 1) * 2.7, 0), 0xffc878, 1.2); });
    var roof = new THREE.ConeGeometry(hw * 1.05, 2.4, 4, 1, false, PI / 4); roof.scale(1.25, 1, 1);
    add(X(roof, 0, deckY + wallH + 1.3, 0), THATCH, 0, 'thatch');
    add(X(new THREE.ConeGeometry(hw * 1.1, 0.3, 4, 1, true, PI / 4).scale(1.25, 1, 1), 0, deckY + wallH + 0.25, 0), 0xa88848, 0, 'thatch');
    // railing
    [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(function (q) { var L = q[0] ? d + 1.6 : w + 1.6; var g = box(q[0] ? 0.08 : L, 0.08, q[0] ? L : 0.08); add(X(g, q[0] * (w / 2 + 0.75), deckY + 0.9, q[1] * (d / 2 + 0.75)), WOOD2); });
    // lantern by the door
    add(X(new THREE.SphereGeometry(0.16, 8, 6), hw * 0.3, deckY + 2.3, hw / 2 + 0.35), 0xffb860, 3);
    deck(x, z, (w + 1.6) / 2, (d + 1.6) / 2, yaw, deckY + 0.13);
    solid(x, deckY + 1.8, z, Math.max(w, d) * 0.55);
    return { x: x, z: z, y: deckY + 0.13 };
  }
  function walk(items, ax, az, bx, bz, y, wdt) {
    var L = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az), cx = (ax + bx) / 2, cz = (az + bz) / 2;
    var g = box(wdt || 2, 0.18, L); items.push({ geo: X(g, cx, y - 0.09, cz, 0, yaw, 0), color: WOOD, m: 'wood' });
    for (var t = 0; t <= L; t += 3.2) { var px = ax + (bx - ax) * t / L, pz = az + (bz - az) * t / L, gr = Math.max(PF.height(px, pz), -9); if (gr < y - 0.4) [-1, 1].forEach(function (sd) { var ox = Math.cos(yaw) * sd * (wdt || 2) * 0.45, oz = -Math.sin(yaw) * sd * (wdt || 2) * 0.45; items.push({ geo: X(cyl(0.12, 0.14, y - gr + 0.4, 5), px + ox, (y + gr) / 2 - 0.1, pz + oz), color: WOOD2 }); }); }
    for (var t2 = 0; t2 < L; t2 += 0.55) items.push({ geo: X(box((wdt || 2) + 0.02, 0.02, 0.05), ax + (bx - ax) * t2 / L, y + 0.005, az + (bz - az) * t2 / L, 0, yaw, 0), color: 0x5e4630 });
    deck(cx, cz, (wdt || 2) / 2, L / 2 + 0.3, yaw, y);
  }
  function buildHaven() {
    var A = PF.ATOLL, items = [], r = K.rng(77), cx = A.x, cz = A.z;
    // the pier runs east through the reef gap to the sub dock
    var landX = cx + A.r - 8, y = 2.4;
    var dock = { id: 'haven', name: 'Saltmere Haven dock', x: cx + A.r + 52, y: 0, z: cz, r: 9 };
    PF.docks.push(dock); PF.HAVEN_DOCK = dock;
    walk(items, cx + A.r - 34, cz - 22, dock.x - 6, cz - 22, y, 2.6);
    // dock head: a wide T with a crane and the berth
    items.push({ geo: X(box(10, 0.3, 16), dock.x - 8, y - 0.1, cz - 14), color: WOOD });
    deck(dock.x - 8, cz - 14, 5, 8, 0, y + 0.05);
    for (var pl = 0; pl < 16; pl += 0.6) items.push({ geo: X(box(10.02, 0.02, 0.05), dock.x - 8, y + 0.055, cz - 22 + pl), color: 0x6a4e34 });
    for (var i = 0; i < 6; i++) items.push({ geo: X(cyl(0.22, 0.26, y + 9, 6), dock.x - 12.5 + (i % 2) * 9, (y - 9) / 2, cz - 21 + Math.floor(i / 2) * 7), color: WOOD2 });
    // crane
    items.push({ geo: X(cyl(0.35, 0.45, 9, 12), dock.x - 10, y + 4.5, cz - 8), color: 0xd9a03a, m: 'metal' });
    items.push({ geo: X(box(0.5, 0.5, 9), dock.x - 10, y + 8.8, cz - 4.2, 0.12, 0, 0), color: 0xd9a03a, m: 'metal' });
    items.push({ geo: X(cyl(0.03, 0.03, 4.5, 4), dock.x - 10, y + 6.4, cz + 0.1), color: 0x222222 });
    // bollards, crates, nets, lantern posts
    for (i = 0; i < 4; i++) items.push({ geo: X(cyl(0.2, 0.25, 0.6, 8), dock.x - 3.4, y + 0.3, cz - 20 + i * 4), color: 0x333333, m: 'metal' });
    for (i = 0; i < 7; i++) items.push({ geo: X(box(1, 0.9, 1), dock.x - 11.5 + (i % 3) * 1.05, y + 0.45 + Math.floor(i / 3) * 0.9, cz - 18.5 + (i % 2) * 0.3, 0, r() * 0.3, 0), color: pick(r, [0x8a6a3a, 0x6a7a5a, 0x9a5a3a]) });
    for (i = 0; i < 9; i++) { var lx = cx + A.r - 30 + i * 9.5; items.push({ geo: X(cyl(0.06, 0.08, 2.6, 8), lx, y + 1.3, cz - 23.4), color: 0x2a2a2a, m: 'metal' }); items.push({ geo: X(new THREE.SphereGeometry(0.2, 8, 6), lx, y + 2.7, cz - 23.4), color: 0xffbf6a, emissive: 3 }); }
    // stilt houses on the lagoon edge and on the sand
    var houses = [];
    [[-0.55, -10], [-0.35, -13], [-0.15, -16], [0.42, -12], [0.62, -11], [0.82, -9], [-0.78, -6], [1.05, -4], [-1.0, -2]].forEach(function (q, k) {
      var a = q[0], rad = A.r + q[1], hx = cx + Math.cos(a) * rad, hz = cz + Math.sin(a) * rad;
      houses.push(stiltHouse(items, hx, hz, -a + PI / 2 + (r() - 0.5) * 0.2, r, PF.height(hx, hz)));
    });
    // boardwalk ring linking the houses, plus a spur to the pier
    for (i = 0; i < houses.length - 1; i++) { var h0 = houses[i], h1 = houses[i + 1]; if (Math.hypot(h1.x - h0.x, h1.z - h0.z) < 30) walk(items, h0.x, h0.z, h1.x, h1.z, 2.65, 1.8); }
    walk(items, houses[2].x, houses[2].z, cx + A.r - 34, cz - 22, 2.5, 1.8);
    walk(items, houses[3].x, houses[3].z, cx + A.r - 34, cz - 22, 2.5, 1.8);
    // market: awnings on the sand by the pier root
    var mx = cx + Math.cos(-0.1) * (A.r + 4), mz = cz + Math.sin(-0.1) * (A.r + 4), gH = Math.max(0.5, PF.height(mx, mz));
    for (i = 0; i < 4; i++) {
      var ax = mx - 8 + i * 5.2, az = mz + 6, ah = PF.height(ax, az);
      items.push({ geo: X(box(3.6, 0.9, 1.6), ax, ah + 0.45, az), color: WOOD });
      [[-1.7, -0.8], [1.7, -0.8], [-1.7, 0.8], [1.7, 0.8]].forEach(function (p) { items.push({ geo: X(cyl(0.06, 0.06, 2.6, 4), ax + p[0], ah + 1.3, az + p[1]), color: WOOD2 }); });
      var aw = box(4.0, 0.06, 2.2); items.push({ geo: X(aw, ax, ah + 2.65, az, 0.18, 0, 0), color: pick(r, [0xd86a5a, 0x5aa8b8, 0xe8c86a, 0xf0ece0]), m: 'paint' });
      for (var f = 0; f < 5; f++) items.push({ geo: X(new THREE.SphereGeometry(0.16, 6, 5), ax - 1.2 + f * 0.6, ah + 1.0, az - 0.2), color: pick(r, [0xff9a3a, 0xe8d040, 0x7ac040, 0xd04040]), m: 'plain' });
    }
    // the wind turbine that powers the Haven
    var tx = cx + Math.cos(-0.95) * A.r, tz = cz + Math.sin(-0.95) * A.r, th = PF.height(tx, tz);
    items.push({ geo: X(cyl(0.5, 0.9, 26, 20), tx, th + 13, tz), color: 0xeef0ee, m: 'metal' });
    items.push({ geo: X(box(1.2, 1.2, 3), tx, th + 26.3, tz), color: 0xeef0ee, m: 'metal' });
    solid(tx, th + 5, tz, 1.4);
    var rotor = new THREE.Group(); rotor.position.set(tx, th + 26.3, tz + 1.7);
    var blades = []; for (i = 0; i < 3; i++) { var bl = box(0.6, 11, 0.12); bl.translate(0, 5.6, 0); blades.push({ geo: X(bl, 0, 0, 0, 0, 0, i * PI * 2 / 3), color: 0xf4f4f0 }); }
    blades.push({ geo: X(new THREE.SphereGeometry(0.6, 10, 8), 0, 0, 0.1), color: 0xd86a4a });
    var rm = merged(blades, { roughness: 0.5, m: 'paint' }); rotor.add(rm); PF.scene.add(rotor); PF.spinners.push({ o: rotor, axis: 'z', speed: 0.9 });
    // boats moored in the lagoon (they bob on the swell in main.js)
    for (i = 0; i < 6; i++) {
      var ba = -0.7 + i * 0.28, br = A.r - 22 - (i % 2) * 8, bx = cx + Math.cos(ba) * br, bz = cz + Math.sin(ba) * br;
      var boat = new THREE.Group(), bi = [], col = pick(r, [0xe8e0d0, 0x5a8ab8, 0xd8694a, 0x4a9a88]);
      var hull = new THREE.SphereGeometry(1, 14, 8, 0, PI * 2, PI / 2, PI / 2); hull.scale(0.9, 0.7, 3.4); bi.push({ geo: hull, color: col });
      bi.push({ geo: X(box(1.5, 0.06, 5.6), 0, -0.02, 0), color: WOOD, m: 'wood' });
      if (i % 2 === 0) { bi.push({ geo: X(cyl(0.05, 0.07, 6, 5), 0, 3, 0.6), color: WOOD2 }); var sail = new THREE.BufferGeometry(); sail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.7, 0.75, 0, 5.8, 0.7, 0, 0.9, -2.2], 3)); sail.computeVertexNormals(); bi.push({ geo: sail, color: 0xf0e8d8 }); }
      else { bi.push({ geo: X(cyl(0.06, 0.06, 4, 5), 1.6, -0.3, 0, PI / 2, 0, 0), color: WOOD2 }); bi.push({ geo: X(cyl(0.12, 0.12, 3.2, 6), 2.7, -0.35, 0, PI / 2, 0, 0), color: 0xd8d0c0 }); }
      var bm = merged(bi, { side: THREE.DoubleSide, m: 'paint' }); boat.add(bm); boat.position.set(bx, 0, bz); boat.rotation.y = ba + PI / 2; PF.scene.add(boat);
      PF.boats.push({ o: boat, x: bx, z: bz, yaw: ba + PI / 2, ph: r() * 6 });
    }
    PF.scene.add(merged(items, { glow: 2.2, m: 'wood' }));
    PF.pois.push({ id: 'haven', name: 'Saltmere Haven', x: cx, y: 2, z: cz, r: 70, oc: 0, note: 'Home port. Recharge and upgrade the Wren at the dock.' });
    PF.havenHouses = houses;
  }

  /* ---------------------------------------------------------------- Gannet Rock lighthouse */
  function buildLighthouse() {
    var g = S.gannet, best = { h: -99 };
    for (var a = 0; a < 40; a++) { var x = g.x + Math.cos(a) * a * 0.6, z = g.z + Math.sin(a * 1.7) * a * 0.6, h = PF.height(x, z); if (h > best.h) best = { x: x, z: z, h: h }; }
    var items = [], y0 = best.h - 0.5;
    for (var i = 0; i < 7; i++) items.push({ geo: X(cyl(1.75 - i * 0.12, 1.85 - i * 0.12, 2.2, 16), best.x, y0 + 1.1 + i * 2.2, best.z), color: i % 2 ? 0xc8433a : 0xf2efe8 });
    items.push({ geo: X(cyl(1.4, 1.4, 0.3, 16), best.x, y0 + 15.6, best.z), color: 0x2a2a2a });
    items.push({ geo: X(cyl(0.95, 0.95, 1.8, 12), best.x, y0 + 16.7, best.z), color: 0xfff0c0, emissive: 2.5 });
    items.push({ geo: X(new THREE.ConeGeometry(1.25, 1.4, 12), best.x, y0 + 18.3, best.z), color: 0x2a2a2a });
    var keeper = { x: best.x + 5, z: best.z + 2 }; items.push({ geo: X(box(5, 3, 4), keeper.x, PF.height(keeper.x, keeper.z) + 1.3, keeper.z), color: 0xf2efe8 }); items.push({ geo: X(new THREE.ConeGeometry(3.8, 1.8, 4, 1, false, PI / 4).scale(1, 1, 0.8), keeper.x, PF.height(keeper.x, keeper.z) + 3.7, keeper.z), color: 0x5a4a44 });
    PF.scene.add(merged(items, { glow: 3, m: 'paint' }));
    solid(best.x, y0 + 8, best.z, 2.2);
    var beam = new THREE.Mesh(new THREE.ConeGeometry(6, 70, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true }));
    beam.geometry.translate(0, -35, 0); beam.geometry.rotateZ(PI / 2); var piv = new THREE.Group(); piv.position.set(best.x, y0 + 16.7, best.z); piv.add(beam); PF.scene.add(piv);
    PF.lighthouse = { piv: piv, beam: beam };
    PF.pois.push({ id: 'gannet', name: 'Gannet Rock', x: best.x, y: y0, z: best.z, r: 70, oc: 15, note: 'A lighthouse keeper\'s rock. The beam sweeps the shoals at night.' });
  }

  /* ---------------------------------------------------------------- Fathom Station */
  function buildStation() {
    var s = S.station, y = PF.height(s.x, s.z), items = [], glass = [];
    function dome(x, z, r, h) {
      items.push({ geo: X(cyl(r, r * 1.04, 1.6, 24), x, y + h, z), color: 0xd8dcd8 });
      items.push({ geo: X(cyl(r * 1.06, r * 1.06, 0.25, 24), x, y + h + 0.9, z), color: 0xe8a040 });
      for (var i = 0; i < 4; i++) { var a = i / 4 * PI * 2 + 0.4; items.push({ geo: X(cyl(0.3, 0.4, h + 0.5, 6), x + Math.cos(a) * r * 0.7, y + h / 2 - 0.2, z + Math.sin(a) * r * 0.7), color: 0x6a6e70 }); }
      for (var w = 0; w < 10; w++) { var aw = w / 10 * PI * 2; items.push({ geo: X(box(0.9, 0.4, 0.08), x + Math.cos(aw) * r * 1.03, y + h + 0.1, z + Math.sin(aw) * r * 1.03, 0, -aw + PI / 2, 0), color: 0x9fe8ff, emissive: 2.2 }); }
      var gl = new THREE.SphereGeometry(r, 28, 14, 0, PI * 2, 0, PI / 2); glass.push(X(gl, x, y + h + 0.8, z));
      items.push({ geo: X(new THREE.SphereGeometry(r * 0.25, 10, 8), x, y + h + 1.2, z), color: 0xfff0c0, emissive: 2 });
      solid(x, y + h + 1, z, r * 1.05);
    }
    dome(s.x, s.z, 7, 4); dome(s.x + 22, s.z + 6, 5, 3.4); dome(s.x - 6, s.z + 20, 4.5, 3);
    // tubes between domes
    [[s.x, s.z, s.x + 22, s.z + 6], [s.x, s.z, s.x - 6, s.z + 20]].forEach(function (t) { var L = Math.hypot(t[2] - t[0], t[3] - t[1]), g = cyl(1.1, 1.1, L, 12); g.rotateX(PI / 2); items.push({ geo: X(g, (t[0] + t[2]) / 2, y + 4.2, (t[1] + t[3]) / 2, 0, Math.atan2(t[2] - t[0], t[3] - t[1]), 0), color: 0xc8ccc8 }); for (var k = 0.2; k < 0.9; k += 0.2) items.push({ geo: X(cyl(1.25, 1.25, 0.3, 12).rotateX(PI / 2), t[0] + (t[2] - t[0]) * k, y + 4.2, t[1] + (t[3] - t[1]) * k, 0, Math.atan2(t[2] - t[0], t[3] - t[1]), 0), color: 0xe8a040 }); });
    // docking ring + beacon mast
    var dx = s.x - 4, dz = s.z - 16;
    items.push({ geo: X(new THREE.TorusGeometry(4.2, 0.35, 8, 28).rotateX(PI / 2), dx, y + 2.2, dz), color: 0xe8a040 });
    items.push({ geo: X(new THREE.TorusGeometry(4.2, 0.12, 6, 28).rotateX(PI / 2), dx, y + 2.6, dz), color: 0x9fe8ff, emissive: 2.5 });
    items.push({ geo: X(cyl(0.2, 0.25, 22, 6), s.x + 10, y + 11, s.z - 8), color: 0x888c90 });
    PF.scene.add(merged(items, { roughness: 0.4, metalness: 0.3, glow: 2.5, m: 'metal' }));
    var gm = new THREE.Mesh(K.merge(glass.map(function (g) { return { geo: g, color: 0xbfeaff }; })), PF.mat({ merged: true, glow: 0, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.32, depthWrite: false }));
    gm.renderOrder = 2; PF.scene.add(gm);
    var beacon = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff6a4a })); beacon.position.set(s.x + 10, y + 22.4, s.z - 8); PF.scene.add(beacon); PF.beacons.push(beacon);
    var light = PF.siteLight(0x9fe8ff, 2.2, 40, 2, s.x, y + 9, s.z);
    PF.docks.push({ id: 'station', name: 'Fathom Station', x: dx, y: y + 3, z: dz, r: 7 });
    PF.pois.push({ id: 'station', name: 'Fathom Station', x: s.x, y: y + 4, z: s.z, r: 60, oc: 25, note: 'A research habitat. Recharge here without surfacing.' });
  }

  /* ---------------------------------------------------------------- wrecks */
  function buildMaiden() {
    var s = S.maiden, y = PF.height(s.x, s.z);
    PF.Garden.buildMaiden(merged);
    [[12, 16, 0.5, 40], [-18, -12, 0.62, 30]].forEach(function (q) { for (var k = -2; k <= 2; k++) solid(s.x + q[0] + Math.sin(q[2]) * k * q[3] / 5, y + 4, s.z + q[1] + Math.cos(q[2]) * k * q[3] / 5, 6.2); });
    PF.pois.push({ id: 'maiden', name: 'Wreck of the Ferrous Maiden', x: s.x, y: y + 4, z: s.z, r: 55, oc: 30, note: 'A cargo freighter that broke its back on the reef in a storm. Salvage everywhere.' });
  }
  function buildGull() {
    var s = S.gull, y = PF.height(s.x, s.z);
    PF.Garden.buildGull(merged);
    for (var k = -2; k <= 2; k++) solid(s.x + Math.sin(2.1) * k * 5.5, y + 3, s.z + Math.cos(2.1) * k * 5.5, 4.4);
    PF.pois.push({ id: 'gull', name: 'Wreck of the Gull\'s Lament', x: s.x, y: y + 3, z: s.z, r: 45, oc: 20, note: 'An old trading schooner, ribs open to the reef fish.' });
  }

  /* ---------------------------------------------------------------- the Drowned Gate */
  function buildGate() {
    var s = S.gate, y = PF.height(s.x, s.z), items = [], r = K.rng(31), STONE = [0x8a9088, 0x7a827a, 0x9aa096, 0x6e766e];
    // a great arch of fitted blocks
    for (var sd = -1; sd <= 1; sd += 2) for (var i = 0; i < 9; i++) items.push({ geo: X(box(3.4, 2.3, 3.4), sd * 8, y + 1.15 + i * 2.32, 0, 0, (r() - 0.5) * 0.06, 0), color: pick(r, STONE), emissive: 0 });
    items.push({ geo: X(box(21, 3, 4), 0, y + 22.2, 0), color: 0x868e86 });
    items.push({ geo: X(box(4.5, 2, 4.4), 0, y + 24.6, 0), color: 0x7a827a });
    // glyph band that glows faintly at night
    for (i = 0; i < 9; i++) items.push({ geo: X(box(1.1, 1.1, 0.1), -8 + i * 2, y + 22.2, 2.06), color: 0x7ff0d8, emissive: 1.6 });
    // a ring of broken columns + a stair
    for (i = 0; i < 12; i++) { var a = i / 12 * PI * 2, rr = 26, h = 3 + r() * 10, cx = s.x + Math.cos(a) * rr, cz = s.z + 20 + Math.sin(a) * rr; items.push({ geo: X(cyl(1.1, 1.2, h, 12), Math.cos(a) * rr, PF.height(cx, cz) - y + h / 2, 20 + Math.sin(a) * rr), color: pick(r, STONE) }); solid(cx, PF.height(cx, cz) + h / 2, cz, 1.6); if (r() < 0.5) items.push({ geo: X(cyl(1.1, 1.1, 4, 12), Math.cos(a) * (rr + 4), PF.height(cx, cz) - y + 1, 20 + Math.sin(a) * (rr + 4), PI / 2, a, 0), color: pick(r, STONE) }); }
    for (i = 0; i < 6; i++) items.push({ geo: X(box(16 - i * 1.6, 0.8, 3), 0, 0.4 + i * 0.8, -6 - i * 3 + 18), color: 0x8a9088 });
    // the fallen head of a guardian statue
    var head = new THREE.SphereGeometry(5, 18, 14); head.scale(0.85, 1.1, 0.9); items.push({ geo: X(head, -18, 3.6, 32, 0.4, 0.8, 1.3), color: 0x8a948a });
    items.push({ geo: X(box(2.4, 0.6, 1.2), -16.2, 7.2, 34.3, 0.4, 0.8, 1.3), color: 0x2a3030 });
    var g = merged(items, { roughness: 0.92, glow: 2.2, m: 'stone' }); g.position.set(s.x, y, s.z); g.rotation.y = 0.3; PF.scene.add(g);
    var c3 = Math.cos(0.3), s3 = Math.sin(0.3);
    for (var sd2 = -1; sd2 <= 1; sd2 += 2) for (var k = 0; k < 4; k++) solid(s.x + sd2 * 8 * c3, y + 2 + k * 5, s.z - sd2 * 8 * s3, 2.6);
    solid(s.x, y + 22.5, s.z, 4); solid(s.x - 6, y + 22.5, s.z + 2, 3); solid(s.x + 6, y + 22.5, s.z - 2, 3);
    PF.pois.push({ id: 'gate', name: 'The Drowned Gate', x: s.x, y: y + 12, z: s.z, r: 55, oc: 30, note: 'Who built a gate this size at the bottom of the sea? The glyphs only glow at night.' });
  }

  /* ---------------------------------------------------------------- the Ember Vents */
  function buildVents() {
    var s = S.vents, items = [], worms = [], r = K.rng(61);
    PF.ventSpots = [];
    for (var i = 0; i < 16; i++) {
      var a = r() * 6.28, d = r() * 80, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d, y = PF.height(x, z), h = 4 + r() * 12;
      for (var k = 0; k < 5; k++) items.push({ geo: X(new THREE.CylinderGeometry(1.4 - k * 0.22 + r() * 0.2, 1.9 - k * 0.22, h / 5 + 0.3, 7), x + (r() - 0.5) * 0.3, y + h / 10 + k * h / 5, z + (r() - 0.5) * 0.3), color: k % 2 ? 0x2e2a2a : 0x3a302c });
      items.push({ geo: X(new THREE.TorusGeometry(0.55, 0.16, 6, 12).rotateX(PI / 2), x, y + h + 0.15, z), color: 0xff7a2a, emissive: 3.2 });
      PF.ventSpots.push({ x: x, y: y + h + 0.3, z: z });
      solid(x, y + h * 0.5, z, 1.8);
      for (var w = 0; w < 14; w++) { var wa = r() * 6.28, wd = 2 + r() * 4, wx = x + Math.cos(wa) * wd, wz = z + Math.sin(wa) * wd; worms.push({ x: wx, y: PF.height(wx, wz), z: wz, ry: r() * 6, s: 0.6 + r() * 0.8, color: 0xffffff }); }
    }
    PF.scene.add(merged(items, { roughness: 0.95, glow: 3, m: 'rock' }));
    var wg = K.merge([{ geo: X(cyl(0.06, 0.08, 1.2, 5), 0, 0.6, 0), color: 0xe8e0d0 }, { geo: X(new THREE.SphereGeometry(0.11, 6, 5), 0, 1.25, 0), color: 0xe83a3a, emissive: 1 }]);
    inst(wg, PF.mat({ merged: true, roughness: 0.6, glow: 1.5, sway: 0.15 }), worms);
    var gl = PF.siteLight(0xff7a3a, 2.5, 60, 2, s.x, PF.height(s.x, s.z) + 10, s.z);
    PF.pois.push({ id: 'vents', name: 'The Ember Vents', x: s.x, y: PF.height(s.x, s.z) + 6, z: s.z, r: 70, oc: 35, note: 'Hot springs in the deep. Life here eats heat, not sunlight.' });
  }

  /* ---------------------------------------------------------------- the trench floor + the blue hole */
  function buildDeep() {
    var T = PF.TRENCH, items = [], r = K.rng(71), cr = [];
    for (var i = 0; i < 120; i++) { var t = r(), x = T.ax + (T.bx - T.ax) * t + (r() - 0.5) * 40, z = T.az + (T.bz - T.az) * t + (r() - 0.5) * 40, y = PF.height(x, z); if (y > -250) continue; cr.push({ x: x, y: y, z: z, ry: r() * 6, rx: (r() - 0.5) * 0.6, s: 0.6 + r() * 2.2, color: pick(r, [0x6ad8ff, 0x9a7aff, 0x5affc8]) }); }
    var crystal = new THREE.OctahedronGeometry(1, 0); crystal.scale(0.5, 2.2, 0.5); crystal.translate(0, 1.6, 0);
    var cm = PF.mat({ roughness: 0.2, metalness: 0.1 }); var pre = cm.onBeforeCompile; cm.onBeforeCompile = function (sh) { pre(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (1.6 + 0.6 * sin(uPfTime * 1.3 + vPfW.x * 0.2));'); }; var ck = cm.customProgramCacheKey(); cm.customProgramCacheKey = function () { return ck + 'cry'; };
    inst(crystal, cm, cr);
    // the spiral relic at the trench's end
    var end = { x: T.bx - 40, z: T.bz + 40 }, ey = PF.height(end.x, end.z);
    var shell = []; for (i = 0; i < 40; i++) { var a = i * 0.42, rad = 0.5 + i * 0.22; shell.push({ geo: X(new THREE.TorusGeometry(rad, 0.18 + i * 0.03, 6, 12, 0.5).rotateX(PI / 2), Math.cos(a) * rad * 0.5, i * 0.18, Math.sin(a) * rad * 0.5, 0, -a, 0), color: i % 4 ? 0xd8c8a8 : 0x7ff0d8, emissive: i % 4 ? 0 : 1.5 }); }
    var sm = merged(shell, { roughness: 0.6, glow: 2, m: 'stone' }); sm.position.set(end.x, ey, end.z); sm.scale.setScalar(1.6); sm.rotation.z = 0.9; PF.scene.add(sm);
    solid(end.x, ey + 5, end.z, 8);
    PF.RELIC = { x: end.x, y: ey + 5, z: end.z };
    PF.pois.push({ id: 'trench', name: 'The Sunless Trench', x: (T.ax + T.bx) / 2, y: -300, z: (T.az + T.bz) / 2, r: 110, oc: 50, minDepth: 230, note: 'No light has reached this floor in a very long time.' });
    PF.pois.push({ id: 'relic', name: 'The Spiral Relic', x: end.x, y: ey + 5, z: end.z, r: 30, oc: 60, minDepth: 200, note: 'A shell the size of a house, older than the islands.' });
    PF.pois.push({ id: 'hole', name: 'The Eye of Saltmere', x: S.hole.x, y: -60, z: S.hole.z, r: 46, oc: 20, minDepth: 30, note: 'A blue hole. The light gives up about halfway down.' });
    PF.pois.push({ id: 'reef', name: 'Lumen Reef', x: S.reef.x, y: -10, z: S.reef.z, r: 90, oc: 10, note: 'The richest coral on the frontier.' });
    PF.pois.push({ id: 'kelp', name: 'The Swaying Halls', x: S.kelp.x, y: -20, z: S.kelp.z, r: 90, oc: 15, note: 'A kelp forest tall enough to lose a submarine in.' });
    PF.pois.push({ id: 'palm', name: 'Palmcrest Isle', x: S.palm.x, y: 4, z: S.palm.z, r: 120, oc: 10, note: 'The biggest island. Good beaches, no people.' });
  }

  /* ---------------------------------------------------------------- salvage crates */
  function crateList(r) {
    r = r || K.rng(404); var spots = [];
    function around(site, n, rad, val) { for (var i = 0; i < n; i++) { var a = i / n * 6.28 + r() * 0.6, d = rad * (0.4 + r() * 0.7), x = site.x + Math.cos(a) * d, z = site.z + Math.sin(a) * d; spots.push({ x: x, z: z, v: val, site: site.name }); } }
    around(S.maiden, 7, 34, 30); around(S.gull, 5, 18, 20); around(S.gate, 4, 30, 40); around(S.kelp, 4, 100, 20); around(S.reef, 4, 110, 15);
    around(S.vents, 4, 70, 50); around({ x: (PF.TRENCH.ax + PF.TRENCH.bx) / 2, z: (PF.TRENCH.az + PF.TRENCH.bz) / 2, name: 'the Sunless Trench' }, 4, 40, 80); around(S.hole, 3, 10, 40);
    return spots;
  }
  function buildCrates() {
    var r = K.rng(404), spots = crateList(r);
    var g = K.merge([{ geo: box(1.1, 0.8, 0.8), color: 0x5a6a5a }, { geo: X(box(1.14, 0.12, 0.84), 0, 0.2, 0), color: 0xffc04a, emissive: 2.6 }, { geo: X(box(0.2, 0.3, 0.86), 0, -0.05, 0), color: 0x2a2a2a }]);
    var mat = PF.mat({ merged: true, roughness: 0.5, metalness: 0.4, glow: 3, tri: { t: 'panel', s: 1.2, k: 0.8 } });
    spots.forEach(function (s, i) {
      var y = PF.height(s.x, s.z), m = new THREE.Mesh(g, mat); m.position.set(s.x, y + 0.45, s.z); m.rotation.set((r() - 0.5) * 0.3, r() * 6, (r() - 0.5) * 0.3); PF.scene.add(m);
      PF.crates.push({ id: 'c' + i, pos: m.position, value: s.v, site: s.site, mesh: m, taken: false });
    });
  }

  PF.buildReef = function () {
    scatterNature(); buildHaven(); buildLighthouse(); buildStation(); buildMaiden(); buildGull(); buildGate(); buildVents(); buildDeep(); buildCrates();
  };
  var bob = new THREE.Euler();
  PF.updateReef = function (dt, t) {
    PF.boats.forEach(function (b) { var h = PF.waveH(b.x, b.z, t), h2 = PF.waveH(b.x + Math.sin(b.yaw) * 3, b.z + Math.cos(b.yaw) * 3, t), h3 = PF.waveH(b.x + Math.cos(b.yaw) * 1.2, b.z - Math.sin(b.yaw) * 1.2, t); b.o.position.y = h * 0.8 + 0.2; b.o.rotation.set((h - h2) * 0.25, b.yaw + Math.sin(t * 0.2 + b.ph) * 0.15, (h3 - h) * 0.5); });
    PF.spinners.forEach(function (s) { s.o.rotation[s.axis] += dt * s.speed; });
    PF.beacons.forEach(function (b, i) { b.visible = Math.sin(t * 3 + i) > 0.2; });
    if (PF.lighthouse) { var n = PF.env.night; PF.lighthouse.piv.rotation.y += dt * 0.6; PF.lighthouse.beam.material.opacity = 0.12 * n; PF.lighthouse.beam.visible = n > 0.05; }
    PF.crates.forEach(function (c) { if (!c.taken) c.mesh.rotation.y += dt * 0.2; });
  };
})();
