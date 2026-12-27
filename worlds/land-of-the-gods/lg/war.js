/* =====================================================================================
   THE LAND OF THE GODS · the craft of war. Loaded after hero.js, weapons.js and before foes.js.

   LG.weaponMesh(id)     forged weapons: bevelled, fullered blades, fluted maces, leaf spears, crescent axes, horn bows
                         (the creation cinematic keeps the shapes it was filmed with: LG.weaponMesh0)
   LG.shieldMesh(kind)   the round dhal, bossed and rimmed
   LG.SWINGS             attack animations: wind up, whip through the target, follow through
   LG.Trail(scene)       the ribbon of light a blade leaves behind
   LG.Sfx                swings, steel on steel, blows, bowstrings, horns and drums (all synthesised)
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, K = OASIS.Kit, PI = Math.PI, S = LG.S, V3 = THREE.Vector3;
  LG.weaponMesh0 = LG.weaponMesh;

  /* ---------------------------------------------------------------- blades */
  /* a blade swept along a line in the xy plane. pts(t) -> [x, y], w(t) full width, th(t) thickness, sec: the cross
     section [[u, v]...] from one edge to the other on the +z side, u in -1..1 (of half the width), v in 0..1 (of half
     the thickness). Every long facet is its own strip, so the ground bevels catch the light as clean planes. */
  var FULLER = [[-1, 0], [-0.52, 1], [-0.24, 0.92], [-0.12, 0.4], [0.12, 0.4], [0.24, 0.92], [0.52, 1], [1, 0]], RIDGE = [[-1, 0], [-0.7, 0.42], [0, 1], [0.7, 0.42], [1, 0]], WEDGE = [[-1, 0.9], [-0.3, 1], [0.35, 0.7], [1, 0]];
  function sweep(pts, w, th, sec, n) {
    n = n || 26; var P = [], I = [], st = [], i, j, k;
    for (i = 0; i <= n; i++) {
      var t = i / n, a = pts(t), e = 0.004, b = pts(Math.min(1, t + e)), c = pts(Math.max(0, t - e)), dx = b[0] - c[0], dy = b[1] - c[1], l = Math.hypot(dx, dy) || 1;
      st.push([a[0], a[1], dy / l, -dx / l, w(t) / 2, th(t) / 2]);
    }
    for (var side = 1; side >= -1; side -= 2) for (j = 0; j < sec.length - 1; j++) {
      var base = P.length / 3;
      for (i = 0; i <= n; i++) for (k = 0; k < 2; k++) { var s = st[i], q = sec[j + k]; P.push(s[0] + s[2] * q[0] * s[4], s[1] + s[3] * q[0] * s[4], side * q[1] * s[5]); }
      for (i = 0; i < n; i++) { var o = base + i * 2; if (side > 0) I.push(o, o + 1, o + 3, o, o + 3, o + 2); else I.push(o, o + 3, o + 1, o, o + 2, o + 3); }
    }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  function sm(a, b, t) { t = Math.max(0, Math.min(1, (t - a) / (b - a))); return t * t * (3 - 2 * t); }

  /* ---------------------------------------------------------------- one set of metals for every weapon */
  LG.Kit = Kit;
  var MT = null;
  function mats() {
    if (MT) return MT;
    function gm(c, o) { return LG.m(c, { r: o.r, m: o.m == null ? 1 : o.m, s: o.s || S.GOLD, sc: o.sc || 12, b: o.b == null ? 0.004 : o.b, fade: 10, e: o.e, ei: o.ei }); }
    return (MT = {
      steel: gm(0xdfe4ea, { s: S.PLATE, r: 0.24, sc: 7, b: 0.0015 }), blade: gm(0xdfe4ea, { s: S.SMOOTH, r: 0.2, sc: 7, b: 0.0008 }), dark: gm(0x3a3a40, { r: 0.36, s: S.PLATE }), iron: gm(0x5a5854, { r: 0.42, s: S.PLATE, sc: 9 }), gold: gm(0xffc45a, { r: 0.24 }), brass: gm(0xe0a050, { r: 0.3 }),
      red: gm(0xf0ddd4, { s: S.SMOOTH, r: 0.16, sc: 7, b: 0.0015 }), blue: gm(0x9ab8d8, { s: S.SMOOTH, r: 0.2 }), moon: gm(0xe8f0ff, { s: S.SMOOTH, r: 0.1, sc: 5, b: 0.001 }),
      wrap: LG.m(0x5a1a14, { r: 0.75, s: S.SILK, sc: 24, b: 0.006 }), wood: LG.m(0x6a4424, { r: 0.55, s: S.WOOD, sc: 8 }), horn: LG.m(0x2c2018, { r: 0.35, s: S.WOOD, sc: 10, b: 0.003 }), tassel: LG.m(0xb01420, { r: 0.85, s: S.SILK, sc: 30 }),
      ruby: LG.m(0xd0102a, { r: 0.1, m: 0.2, e: 0x800010, ei: 0.6 }), saph: LG.m(0x2a60ff, { r: 0.1, m: 0.2, e: 0x1030a0, ei: 0.8 }), snake: LG.m(0x2a4a3a, { r: 0.3, s: S.SCALES, sc: 30, m: 0.4 }), string: LG.m(0xf0f0e0, { r: 0.4 }), leather: LG.m(0x4a2c1a, { r: 0.62, s: S.SILK, sc: 40, b: 0.003 })
    });
  }
  var glows = {};
  function glowOf(c, i) { var k = c + '|' + i; return glows[k] || (glows[k] = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: 0.3, metalness: 0.2 })); }

  /* parts are gathered by material and merged, so a whole weapon is only a few draws */
  function Kit() {
    var by = {}, g = new THREE.Group(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    g.add2 = function (geo, mat, x, y, z, rx, ry, rz, sx, sy, sz) {
      var u = geo.index ? geo.toNonIndexed() : geo.clone(); if (!u.attributes.normal) u.computeVertexNormals();
      e.set(rx || 0, ry || 0, rz || 0); q.setFromEuler(e); M.compose(new V3(x || 0, y || 0, z || 0), q, new V3(sx == null ? 1 : sx, sy == null ? (sx == null ? 1 : sx) : sy, sz == null ? (sx == null ? 1 : sx) : sz)); u.applyMatrix4(M);
      var b = by[mat.uuid] || (by[mat.uuid] = { m: mat, P: [], N: [] }), p = u.attributes.position.array, n = u.attributes.normal.array; for (var i = 0; i < p.length; i++) { b.P.push(p[i]); b.N.push(n[i]); } return g;
    };
    g.done = function (into) {
      Object.keys(by).forEach(function (k) { var b = by[k], o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(b.P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(b.N, 3)); if (g.twist) o.rotateY(g.twist); o.computeBoundingSphere(); o.computeBoundingBox(); var m = new THREE.Mesh(o, b.m); m.castShadow = true; (into || g).add(m); });
      by = {}; return g;
    };
    return g;
  }

  /* the Indian sword hilt: a swelling grip, quillons with bud ends, langets, a dished disc pommel, a knuckle bow */
  function hilt(g, M, metal, gem, bow) {
    g.add2(LG.lathe([[0.017, -0.13], [0.021, -0.105], [0.027, -0.07], [0.021, -0.03], [0.018, -0.012]], 16), M.wrap);
    [-0.128, -0.02].forEach(function (y) { g.add2(new THREE.TorusGeometry(0.021, 0.004, 5, 16), metal, 0, y, 0, PI / 2); });
    for (var i = 0; i < 7; i++) g.add2(new THREE.TorusGeometry(0.0235 - Math.abs(i - 3) * 0.0012, 0.0016, 4, 14), metal, 0, -0.04 - i * 0.0125, 0, PI / 2 + 0.25);
    g.add2(LG.lathe([[0.002, -0.004], [0.04, 0.002], [0.056, 0.014], [0.054, 0.018], [0.03, 0.012], [0.012, 0.016]], 22), metal, 0, -0.147, 0, PI);
    g.add2(LG.lathe([[0.012, 0], [0.016, 0.008], [0.007, 0.018], [0.011, 0.026], [0.001, 0.04]], 10), metal, 0, -0.146, 0, PI);
    g.add2(new THREE.SphereGeometry(0.03, 14, 10), metal, 0, 0, 0, 0, 0, 0, 1.15, 0.62, 0.62);
    [-1, 1].forEach(function (k) {
      g.add2(LG.tube([[0, 0, 0], [k * 0.05, -0.002, 0], [k * 0.085, 0.004, 0]], function (t) { return 0.0125 - t * 0.005; }, 8, 8), metal);
      g.add2(LG.lathe([[0.001, -0.016], [0.014, -0.004], [0.012, 0.008], [0.001, 0.02]], 10), metal, k * 0.092, 0.005, 0, 0, 0, -k * PI / 2);
      g.add2(new THREE.BoxGeometry(0.018, 0.075, 0.005), metal, 0, 0.035, k * 0.0125);                     // langets gripping the blade
      if (gem) g.add2(new THREE.SphereGeometry(0.0085, 10, 8), gem, 0, 0.0, k * 0.021);
    });
    if (bow) g.add2(LG.tube([[-0.082, 0, 0], [-0.098, -0.05, 0], [-0.085, -0.115, 0], [-0.04, -0.142, 0]], function (t) { return 0.0055 - Math.abs(t - 0.5) * 0.002; }, 14, 6), metal);
  }
  function shaft(g, M, body, metal, y0, y1, bands) {
    g.add2(new THREE.CylinderGeometry(0.0175, 0.0195, y1 - y0, 12), body, 0, (y0 + y1) / 2, 0);
    g.add2(new THREE.CylinderGeometry(0.0205, 0.0205, 0.3, 12), M.wrap, 0, 0, 0);                            // where the hand holds
    for (var i = 0; i < 9; i++) g.add2(new THREE.TorusGeometry(0.0212, 0.0018, 4, 14), metal, 0, -0.14 + i * 0.035, 0, PI / 2 + 0.2);
    for (i = 0; i < bands; i++) { var y = y0 + 0.1 + (y1 - y0 - 0.2) * i / Math.max(1, bands - 1); if (Math.abs(y) < 0.18) continue; g.add2(LG.lathe([[0.019, -0.02], [0.025, -0.012], [0.022, 0], [0.025, 0.012], [0.019, 0.02]], 14), metal, 0, y, 0); }
    g.add2(LG.lathe([[0.001, -0.1], [0.012, -0.075], [0.022, -0.03], [0.026, 0], [0.02, 0.03]], 12), metal, 0, y0, 0);   // the butt spike
  }
  function tassel(g, M, y) { g.add2(LG.flute([[0.052, -0.14], [0.046, -0.08], [0.03, -0.02], [0.02, 0]], 13, 0.3, 39), M.tassel, 0, y, 0); g.add2(new THREE.TorusGeometry(0.023, 0.006, 6, 16), M.gold, 0, y - 0.004, 0, PI / 2); }

  var LEN = {};
  LG.weaponMesh = function (id) {
    var w = LG.WEAPONS[id]; if (!w) return new THREE.Group();
    var M = mats(), g = Kit(), c = w.cls, GL = w.glow ? glowOf(w.glow, 1.5) : null, i, tip = 1; g.name = id;
    if (c === 'blade') {
      var D = { khadga: { l: 0.9, a: 0.062, b: 0.098, at: 0.72, cv: 0.075, m: M.blade }, durga_khadga: { l: 0.94, a: 0.056, b: 0.088, at: 0.7, cv: 0.13, m: M.red }, nandaka: { l: 1.04, a: 0.064, b: 0.056, at: 0.5, cv: 0, m: M.moon }, chandrahas: { l: 0.96, a: 0.05, b: 0.074, at: 0.62, cv: 0.3, m: M.moon } }[id];
      var line = function (t) { return [-D.cv * 0.32 * Math.sin(t * PI) + D.cv * t * t, 0.02 + t * D.l]; };
      var wd = function (t) { return (D.a + (D.b - D.a) * sm(0.15, D.at, t)) * (t > 0.8 ? Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.8) / 0.2, 1.7))) : 1) + 0.001; };
      g.add2(sweep(line, wd, function (t) { return 0.0115 * (1 - 0.55 * t); }, FULLER, 34), D.m);
      // gold laid into the forte, and light in the fuller of the blades the gods made
      g.add2(sweep(function (t) { return line(t * 0.16); }, function (t) { return wd(t * 0.16) * (0.78 - t * 0.5); }, function () { return 0.0136; }, [[-1, 0.9], [1, 0.9]], 8), M.gold);
      if (GL) g.add2(sweep(function (t) { return line(0.17 + t * 0.66); }, function (t) { return 0.011 * (1 - t * 0.6); }, function (t) { return 0.0068 * (1 - t * 0.3); }, [[-1, 0.86], [0, 1], [1, 0.86]], 22), GL);
      hilt(g, M, M.gold, id === 'nandaka' ? M.saph : M.ruby, id === 'khadga' || id === 'durga_khadga'); tip = 0.02 + D.l;
    } else if (c === 'mace') {
      var body = id === 'gada' ? M.iron : M.gold, trim = id === 'gada' ? M.brass : M.brass;
      g.add2(LG.lathe([[0.024, -0.2], [0.021, -0.1], [0.022, 0.14], [0.026, 0.4], [0.03, 0.62], [0.044, 0.7]], 18), id === 'gada' ? M.dark : M.gold);
      g.add2(new THREE.CylinderGeometry(0.0255, 0.0255, 0.24, 14), M.wrap, 0, -0.02, 0);
      for (i = 0; i < 8; i++) g.add2(new THREE.TorusGeometry(0.0262, 0.0022, 4, 16), trim, 0, -0.125 + i * 0.03, 0, PI / 2 + 0.24);
      [0.2, 0.36, 0.52].forEach(function (y) { g.add2(LG.lathe([[0.022, -0.022], [0.036, -0.01], [0.031, 0], [0.036, 0.01], [0.022, 0.022]], 16), trim, 0, y, 0); });
      // the head: a lotus bud of heavy lobes between two petalled collars, girdled and spiked
      g.add2(LG.flute([[0.05, 0], [0.13, 0.035], [0.178, 0.1], [0.186, 0.16], [0.168, 0.23], [0.12, 0.29], [0.06, 0.325]], 10, 0.13, 80), body, 0, 0.71, 0);
      g.add2(LG.flute([[0.03, -0.035], [0.075, -0.012], [0.112, 0.036], [0.118, 0.05]], 12, 0.22, 60), trim, 0, 0.7, 0);
      g.add2(LG.lathe([[0.183, -0.016], [0.199, -0.008], [0.2, 0.008], [0.184, 0.016]], 36), trim, 0, 0.862, 0);
      for (i = 0; i < 12; i++) { var a = i / 12 * PI * 2; g.add2(new THREE.ConeGeometry(0.0125, 0.034, 6), trim, Math.cos(a) * 0.207, 0.862, Math.sin(a) * 0.207, 0, -a, -PI / 2); }
      g.add2(LG.flute([[0.085, 0], [0.07, 0.03], [0.036, 0.05], [0.05, 0.07], [0.03, 0.1], [0.012, 0.135], [0.001, 0.17]], 10, 0.15, 40), trim, 0, 1.02, 0);
      g.add2(LG.lathe([[0.001, -0.075], [0.02, -0.055], [0.036, -0.03], [0.036, -0.016], [0.022, 0]], 14), trim, 0, -0.2, 0);
      if (GL) { g.add2(new THREE.TorusGeometry(0.1865, 0.004, 5, 40), GL, 0, 0.885, 0, PI / 2); g.add2(new THREE.TorusGeometry(0.1865, 0.004, 5, 40), GL, 0, 0.838, 0, PI / 2); g.add2(new THREE.SphereGeometry(0.024, 10, 8), GL, 0, 1.2, 0); }
      tip = 1.15;
    } else if (c === 'spear' || c === 'trident' || c === 'staff') {
      var L1 = c === 'staff' ? 1.2 : 1.5, sb = id === 'bhala' ? M.wood : id === 'kaladanda' ? M.dark : M.gold; shaft(g, M, sb, id === 'bhala' ? M.brass : M.gold, -0.7, L1, id === 'bhala' ? 4 : 7);
      if (c === 'spear') {
        var vel = id === 'vel', bl = vel ? 0.56 : 0.4, bw = vel ? 0.2 : 0.082;
        g.add2(LG.lathe([[0.019, 0], [0.03, 0.03], [0.024, 0.07], [0.02, 0.12], [0.014, 0.16]], 14), vel ? M.gold : M.brass, 0, L1 - 0.02, 0);
        g.add2(sweep(function (t) { return [0, L1 + 0.1 + t * bl]; }, function (t) { return bw * Math.pow(Math.sin(Math.pow(t, 0.62) * PI), 0.85) + 0.002; }, function (t) { return 0.02 * (1 - t * 0.7); }, RIDGE, 28), vel ? M.gold : M.blade);
        if (GL) g.add2(sweep(function (t) { return [0, L1 + 0.15 + t * bl * 0.74]; }, function (t) { return 0.012 * (1 - t); }, function (t) { return 0.0215 * (1 - t * 0.55); }, [[-1, 0.92], [0, 1], [1, 0.92]], 12), GL);
        if (id === 'bhala') tassel(g, M, L1 + 0.02); else g.add2(new THREE.TorusGeometry(0.045, 0.007, 6, 20), M.gold, 0, L1 + 0.05, 0, PI / 2);
        tip = L1 + 0.1 + bl;
      } else if (c === 'trident') {
        var tm = id === 'trishul' ? M.moon : M.blade;
        g.add2(LG.lathe([[0.019, -0.05], [0.036, -0.02], [0.05, 0.02], [0.034, 0.05], [0.04, 0.075], [0.026, 0.11]], 18), M.gold, 0, L1, 0);
        // the middle point stands straight; the outer two sweep out, back, and end in leaf blades
        g.add2(sweep(function (t) { return [0, L1 + 0.08 + t * 0.62]; }, function (t) { return 0.03 + 0.05 * sm(0.42, 0.66, t) * (1 - sm(0.7, 1, t)) - 0.029 * sm(0.72, 1, t); }, function (t) { return 0.024 * (1 - t * 0.7); }, RIDGE, 30), tm);
        [-1, 1].forEach(function (k) {
          g.add2(sweep(function (t) { var x = t < 0.5 ? Math.sin(t * PI) * 0.17 : 0.17 - 0.045 * sm(0.5, 0.86, t) + 0.05 * sm(0.86, 1, t); return [k * x, L1 + 0.075 + (t < 0.4 ? t * t * 0.7 : 0.112 + (t - 0.4) * 0.74)]; }, function (t) { return 0.032 + 0.034 * sm(0.55, 0.74, t) * (1 - sm(0.76, 1, t)) - 0.031 * sm(0.78, 1, t); }, function (t) { return 0.022 * (1 - t * 0.65); }, RIDGE, 34), tm);
        });
        if (GL) g.add2(sweep(function (t) { return [0, L1 + 0.16 + t * 0.42]; }, function (t) { return 0.01 * (1 - t * 0.6); }, function (t) { return 0.0255 * (1 - t * 0.55); }, [[-1, 0.9], [0, 1], [1, 0.9]], 12), GL);
        if (id === 'trishul') {
          // the damaru tied below the prongs with its red cord, and Vasuki coiled about the shaft
          g.add2(LG.lathe([[0.066, -0.075], [0.06, -0.066], [0.02, 0], [0.06, 0.066], [0.066, 0.075]], 20), M.wood, 0.085, L1 - 0.12, 0, 0, 0, PI / 2);
          [-1, 1].forEach(function (k) { g.add2(new THREE.CylinderGeometry(0.062, 0.062, 0.004, 20), M.leather, 0.085 + k * 0.075, L1 - 0.12, 0, 0, 0, PI / 2); g.add2(new THREE.TorusGeometry(0.063, 0.005, 6, 20), M.gold, 0.085 + k * 0.073, L1 - 0.12, 0, 0, PI / 2, 0); });
          g.add2(LG.tube([[0, 0.02, 0], [0.05, 0, 0.01], [0.085, 0, 0.022]], 0.004, 8, 5), M.tassel, 0, L1 - 0.12, 0); tassel(g, M, L1 - 0.16);
          var coil = []; for (i = 0; i <= 40; i++) { var ca = i / 40 * PI * 6.5; coil.push([Math.cos(ca) * 0.034, L1 - 0.62 + i * 0.0088, Math.sin(ca) * 0.034]); } coil.push([0.05, L1 - 0.23, 0.05], [0.07, L1 - 0.2, 0.085]);
          g.add2(LG.tube(coil, function (t) { return 0.0115 * Math.min(1, t * 6) * (t > 0.95 ? 1.5 : 1); }, 110, 7), M.snake);
          g.add2(new THREE.SphereGeometry(0.03, 12, 8), GL, 0, L1 + 0.05, 0);
        } else if (GL) g.add2(new THREE.SphereGeometry(0.02, 10, 8), GL, 0, L1 + 0.02, 0.045);
        tip = L1 + 0.7;
      } else {
        if (id === 'kaladanda') {
          g.add2(LG.lathe([[0.02, 0], [0.05, 0.03], [0.036, 0.06], [0.045, 0.08]], 16), M.dark, 0, L1, 0); g.add2(new THREE.SphereGeometry(0.078, 18, 14), M.iron, 0, L1 + 0.14, 0, 0, 0, 0, 0.85, 1.02, 1);
          [-1, 1].forEach(function (k) { g.add2(new THREE.SphereGeometry(0.019, 10, 8), GL, k * 0.03, L1 + 0.145, 0.063); g.add2(sweep(function (t) { return [k * (0.045 + Math.sin(t * PI * 0.62) * 0.19), L1 + 0.17 + t * t * 0.24]; }, function (t) { return 0.044 * (1 - t) + 0.002; }, function (t) { return 0.032 * (1 - t) + 0.002; }, RIDGE, 20), M.dark); });
          g.add2(new THREE.BoxGeometry(0.05, 0.034, 0.05), M.iron, 0, L1 + 0.075, 0.03); for (i = 0; i < 5; i++) g.add2(new THREE.BoxGeometry(0.007, 0.02, 0.01), M.moon, -0.018 + i * 0.009, L1 + 0.085, 0.056);
          g.add2(new THREE.ConeGeometry(0.02, 0.12, 8), GL, 0, L1 + 0.27, 0);
        } else {
          for (var ring = 0; ring < 2; ring++) for (i = 0; i < 8; i++) { var pa = (i + ring * 0.5) / 8 * PI * 2; g.add2(new THREE.SphereGeometry(0.05, 10, 8), M.gold, Math.cos(pa) * (0.045 + ring * 0.03), L1 + 0.06 - ring * 0.02, Math.sin(pa) * (0.045 + ring * 0.03), 0, -pa, -0.35 - ring * 0.4, 0.3, 1.45, 0.75); }
          g.add2(LG.lathe([[0.02, -0.03], [0.05, 0], [0.036, 0.03]], 16), M.gold, 0, L1, 0); g.add2(new THREE.SphereGeometry(0.042, 14, 10), GL, 0, L1 + 0.09, 0);
        }
        tip = L1 + 0.25;
      }
    } else if (c === 'axe') {
      g.add2(LG.lathe([[0.02, -0.3], [0.018, -0.1], [0.018, 0.5], [0.022, 0.86], [0.012, 0.9]], 14), M.wood); g.add2(new THREE.CylinderGeometry(0.0205, 0.0205, 0.28, 12), M.wrap, 0, -0.05, 0);
      for (i = 0; i < 8; i++) g.add2(new THREE.TorusGeometry(0.0212, 0.0018, 4, 14), M.gold, 0, -0.18 + i * 0.036, 0, PI / 2 + 0.2);
      // a crescent head: thick at the eye, drawn out to a ground edge
      var ax = [], rows = 4, m = 22, IX = [], prof = [[0.022, 0.05, 0.03], [0.11, 0.055, 0.021], [0.235, 0.135, 0.014], [0.315, 0.225, 0.009], [0.345, 0.252, 0.0]];
      for (var sd = 1; sd >= -1; sd -= 2) for (var r = 0; r < rows; r++) {
        var bs = ax.length / 3;
        for (i = 0; i <= m; i++) for (var k2 = 0; k2 < 2; k2++) { var p = prof[r + k2], u = i / m * 2 - 1; ax.push(p[0] - (r + k2 > 1 ? 0.075 * u * u * (r + k2 - 1) : 0), 0.7 + u * p[1] + (r + k2) * 0.004, sd * p[2] / 2); }
        for (i = 0; i < m; i++) { var o = bs + i * 2; if (sd < 0) IX.push(o, o + 1, o + 3, o, o + 3, o + 2); else IX.push(o, o + 3, o + 1, o, o + 2, o + 3); }
      }
      var ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.Float32BufferAttribute(ax, 3)); ag.setIndex(IX); ag.computeVertexNormals(); g.add2(ag, M.blue);
      g.add2(LG.lathe([[0.02, -0.075], [0.034, -0.05], [0.03, 0], [0.034, 0.05], [0.02, 0.075]], 16), M.gold, 0, 0.7, 0);
      g.add2(sweep(function (t) { return [-0.02 - t * 0.13, 0.7 - t * t * 0.05]; }, function (t) { return 0.05 * (1 - t) + 0.002; }, function (t) { return 0.03 * (1 - t) + 0.002; }, RIDGE, 10), M.blade);
      g.add2(LG.lathe([[0.02, 0], [0.024, 0.02], [0.001, 0.09]], 10), M.gold, 0, 0.88, 0);
      if (GL) [-1, 1].forEach(function (k) { g.add2(new THREE.TorusGeometry(0.026, 0.005, 6, 20), GL, 0.15, 0.7, k * 0.0105); }); tip = 0.85;
    } else if (c === 'thunder') {
      // the Vajra: five claws of the lotus closing on a point of light, at both ends of a waisted grip
      g.add2(LG.lathe([[0.03, -0.085], [0.022, -0.06], [0.03, -0.025], [0.036, 0], [0.03, 0.025], [0.022, 0.06], [0.03, 0.085]], 20), M.gold); g.add2(new THREE.TorusGeometry(0.036, 0.005, 6, 24), M.brass, 0, 0, 0, PI / 2);
      [-1, 1].forEach(function (k) {
        for (var j = 0; j < 8; j++) { var la = j / 8 * PI * 2; g.add2(new THREE.SphereGeometry(0.026, 8, 6), M.gold, Math.cos(la) * 0.036, k * 0.1, Math.sin(la) * 0.036, 0, -la, -k * 0.5, 0.4, 1.3, 0.8); }
        g.add2(LG.lathe([[0.026, 0], [0.05, 0.02], [0.056, 0.045], [0.034, 0.07]], 18), M.brass, 0, k * 0.09, 0, k < 0 ? PI : 0);
        for (j = 0; j < 5; j++) {
          var a2 = j / 5 * PI * 2, x = Math.cos(a2), z = Math.sin(a2);
          g.add2(sweep(function (t) { return [0.03 + Math.sin(Math.pow(t, 0.8) * PI) * 0.07 - 0.028 * t, k * (0.13 + t * 0.25)]; }, function (t) { return 0.022 * (1 - t * 0.7); }, function (t) { return 0.02 * (1 - t * 0.7); }, RIDGE, 18), M.gold, 0, 0, 0, 0, -a2, 0);
          g.add2(new THREE.SphereGeometry(0.0075, 6, 5), M.ruby, x * 0.056, k * 0.115, z * 0.056);
        }
        g.add2(sweep(function (t) { return [0, k * (0.13 + t * 0.34)]; }, function (t) { return 0.024 * (1 - t) + 0.002; }, function (t) { return 0.024 * (1 - t) + 0.002; }, RIDGE, 10), M.brass);
        g.add2(new THREE.SphereGeometry(0.03, 14, 10), GL, 0, k * 0.27, 0);
      });
      g.userData.center = true; tip = 0.45;
    } else if (c === 'disc') {
      var spin = Kit(), R = id === 'sudarshana' ? 0.32 : 0.26, nt = id === 'sudarshana' ? 36 : 22;
      spin.add2(LG.lathe([[R - 0.032, -0.007], [R + 0.018, -0.008], [R + 0.036, 0], [R + 0.018, 0.008], [R - 0.032, 0.007], [R - 0.038, 0], [R - 0.032, -0.007]], 72), M.gold, 0, 0, 0, PI / 2);
      for (i = 0; i < nt; i++) { var aa = i / nt * PI * 2; spin.add2(sweep(function (t) { return [t * t * 0.03, t * 0.062]; }, function (t) { return 0.034 * (1 - t) + 0.001; }, function (t) { return 0.009 * (1 - t) + 0.001; }, RIDGE, 6), M.blade, Math.cos(aa) * (R + 0.022), Math.sin(aa) * (R + 0.022), 0, 0, 0, aa - PI / 2); }
      for (i = 0; i < 12; i++) { var ab = i / 12 * PI * 2; spin.add2(LG.lathe([[0.004, -0.08], [0.0085, -0.05], [0.0045, 0], [0.0085, 0.05], [0.004, 0.08]], 8), i % 2 ? M.brass : M.gold, Math.cos(ab) * R * 0.6, Math.sin(ab) * R * 0.6, 0, 0, 0, ab - PI / 2, 1, R / 0.32 * 0.95, 1); }
      spin.add2(new THREE.TorusGeometry(R * 0.33, 0.009, 8, 36), M.gold); spin.add2(LG.lathe([[0.075, -0.004], [0.06, 0.012], [0.034, 0.018], [0.03, 0.03], [0.001, 0.036]], 24), M.gold, 0, 0, 0, PI / 2); spin.add2(LG.lathe([[0.075, -0.004], [0.06, 0.012], [0.034, 0.018], [0.03, 0.03], [0.001, 0.036]], 24), M.gold, 0, 0, 0, -PI / 2);
      if (GL) { spin.add2(new THREE.TorusGeometry(R - 0.005, 0.0055, 6, 60), GL, 0, 0, 0.004); spin.add2(new THREE.SphereGeometry(0.022, 12, 8), GL, 0, 0, 0.034); }
      spin.done();
      if (GL) { var fire = new THREE.Mesh(new THREE.RingGeometry(R * 1.05, R * 1.5, 48), new THREE.MeshBasicMaterial({ map: LG.fireRingTex(), color: w.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); spin.add(fire); }
      g.add(spin); g.userData.spin = spin; spin.position.y = 0.06; g.userData.center = true; tip = R + 0.1;
    } else if (c === 'bow') {
      // a recurved bow of horn and sinew: flat limbs, silk bindings, turned-back ears, a waisted grip
      var len = id === 'pinaka' || id === 'sharanga' ? 1.5 : 1.3, pts = []; for (i = 0; i <= 16; i++) { var t = i / 16 * 2 - 1, at = Math.abs(t); pts.push([Math.pow(at, 1.6) * -0.15 + (at > 0.8 ? Math.pow((at - 0.8) / 0.2, 1.5) * 0.12 : 0) + 0.02 * Math.cos(t * 9) * (1 - at), t * len / 2, 0]); }
      var bm = id === 'dhanush' ? M.horn : id === 'pinaka' ? M.blue : id === 'indradhanush' ? M.moon : M.gold;
      g.add2(LG.tube(pts, function (t) { var q = Math.abs(t - 0.5) * 2; return 0.0145 * (1.05 - q * 0.55); }, 48, 8).scale(1, 1, 1.9), bm);
      [0.24, 0.3, 0.52, 0.76].forEach(function (q) { [-1, 1].forEach(function (k) { var p = pts[Math.round(8 + k * q * 8)]; g.add2(new THREE.TorusGeometry(0.017, 0.0045, 6, 16), q > 0.6 || q < 0.28 ? M.gold : M.tassel, p[0], p[1], 0, PI / 2, 0, 0, 1, 1.7, 1.4); }); });
      g.add2(new THREE.CylinderGeometry(0.0022, 0.0022, len * 0.97, 4), GL || M.string, pts[0][0] + 0.005, 0, 0);
      g.add2(LG.lathe([[0.02, -0.085], [0.024, -0.05], [0.019, 0], [0.024, 0.05], [0.02, 0.085]], 14), M.wrap, pts[8][0], 0, 0, 0, 0, 0, 1, 1, 1.35);
      if (id === 'indradhanush') [0xff3030, 0xff9a20, 0xffe030, 0x40e050, 0x30a0ff, 0x5050ff, 0xb050ff].forEach(function (cc, k) { g.add2(new THREE.TorusGeometry(len * 0.48, 0.0045, 4, 40, PI * 0.8), glowOf(cc, 1.2), -0.12 - k * 0.011, 0, 0, 0, 0, PI * 0.6); });
      if (GL) [-1, 1].forEach(function (k) { g.add2(LG.lathe([[0.001, -0.03], [0.012, 0], [0.001, 0.045]], 8), GL, pts[k < 0 ? 0 : 16][0], k * len / 2, 0, k < 0 ? PI : 0); });
      g.userData.bow = true;
    } else return LG.weaponMesh0(id);
    // edge towards the blow: a blade is held with its cutting edge down, an axe with its bit down
    g.twist = c === 'blade' ? PI / 2 : c === 'axe' ? -PI / 2 : 0;
    g.done(); g.userData.tip = tip; return g;
  };

  /* the dhal: a domed hide shield with a rolled rim, four bosses and a sun at its heart. It faces +z */
  LG.shieldMesh = function (demon) {
    var M = mats(), g = Kit(), face = demon ? M.dark : M.leather, trim = demon ? M.iron : M.brass, i;
    g.add2(LG.lathe([[0.34, 0], [0.31, 0.022], [0.22, 0.058], [0.11, 0.078], [0.001, 0.084]], 40), face, 0, 0, 0, PI / 2);
    g.add2(LG.lathe([[0.001, 0.07], [0.12, 0.064], [0.24, 0.042], [0.33, 0]], 30), M.horn, 0, 0, 0, PI / 2, 0, 0, 1, 1, 1);
    g.add2(new THREE.TorusGeometry(0.336, 0.0125, 8, 48), trim, 0, 0, 0.004); g.add2(new THREE.TorusGeometry(0.2, 0.006, 6, 40), trim, 0, 0, 0.066);
    for (i = 0; i < 4; i++) { var a = i / 4 * PI * 2 + PI / 4; g.add2(LG.lathe([[0.034, 0], [0.028, 0.014], [0.012, 0.02], [0.001, 0.034]], 14), trim, Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.072, PI / 2); }
    for (i = 0; i < 16; i++) { a = i / 16 * PI * 2; g.add2(new THREE.SphereGeometry(0.009, 6, 5), trim, Math.cos(a) * 0.29, Math.sin(a) * 0.29, 0.031); }
    g.add2(LG.lathe(demon ? [[0.05, 0], [0.036, 0.02], [0.016, 0.07], [0.001, 0.13]] : [[0.055, 0], [0.045, 0.02], [0.02, 0.032], [0.001, 0.05]], 18), trim, 0, 0, 0.078, PI / 2);
    g.done(); return g;
  };

  /* ---------------------------------------------------------------- what each kind of fighter wears
     Plates follow the sculpted torso. Units are the person's own, about the chest and head joints. */
  /* a shell wrapped round the body: rows of [y, half width, front, back]; a0..a1 the arc it covers (0 = front) */
  function shell(rows, a0, a1, n, pw, bulge) {
    var P = [], I = [], R = rows.length, i, j; n = n || 36; pw = pw || 0.86;
    for (i = 0; i < R; i++) for (j = 0; j <= n; j++) {
      var a = a0 + (a1 - a0) * j / n, sa = Math.sin(a), ca = Math.cos(a), r = rows[i], x = (sa < 0 ? -1 : 1) * Math.pow(Math.abs(sa), pw) * r[1], z = (ca < 0 ? -1 : 1) * Math.pow(Math.abs(ca), pw) * (ca > 0 ? r[2] : r[3]);
      if (bulge && ca > 0) z += bulge * Math.exp(-Math.pow((Math.abs(x) - 0.075) / 0.05, 2) - Math.pow((r[0] - 0.13) / 0.06, 2));
      P.push(x, r[0], z);
    }
    for (i = 0; i < R - 1; i++) for (j = 0; j < n; j++) { var o = i * (n + 1) + j; I.push(o, o + 1, o + n + 2, o, o + n + 2, o + n + 1); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  function edge(row, a0, a1, r, pw) { var pts = []; for (var j = 0; j <= 28; j++) { var a = a0 + (a1 - a0) * j / 28, sa = Math.sin(a), ca = Math.cos(a), q = pw || 0.86; pts.push([(sa < 0 ? -1 : 1) * Math.pow(Math.abs(sa), q) * row[1], row[0], (ca < 0 ? -1 : 1) * Math.pow(Math.abs(ca), q) * (ca > 0 ? row[2] : row[3])]); } return LG.tube(pts, function () { return r; }, 40, 6); }
  /* how wide the sculpted torso really is, by height and direction, measured once from its own mesh: armour is laid on
     top of that, so no chest or back can come through it, whoever wears it */
  var TORSO = {}, TY0 = -0.3, TYS = 0.025, TYN = 26, TAN = 48;
  function torso(kind) {
    if (TORSO[kind]) return TORSO[kind];
    var g = LG.People.geometry(kind, 'body', 0), p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, ch = LG.PEOPLE_DATA[kind].joints.chest, R = new Float32Array(TYN * TAN), i, j, k;
    for (i = 0; i < p.count; i++) {
      var w = 0; for (k = 0; k < 4; k++) { var bn = k === 0 ? si.getX(i) : k === 1 ? si.getY(i) : k === 2 ? si.getZ(i) : si.getW(i); if (bn < 3) w += sw.array[i * 4 + k] / 255; }
      if (w < 0.5) continue; var x = p.getX(i) - ch[0], y = p.getY(i) - ch[1], z = p.getZ(i) - ch[2], yi = Math.round((y - TY0) / TYS); if (yi < 0 || yi >= TYN) continue;
      var ai = Math.round((Math.atan2(x, z) / (PI * 2) + 1) * TAN) % TAN, r = Math.hypot(x, z); if (r > R[yi * TAN + ai]) R[yi * TAN + ai] = r;
    }
    // the widest of the neighbouring cells: no gap between two measured points
    var O = new Float32Array(R.length); for (i = 0; i < TYN; i++) for (j = 0; j < TAN; j++) { var m = 0; for (var di = -1; di <= 1; di++) for (var dj = -1; dj <= 1; dj++) { var q = i + di; if (q >= 0 && q < TYN) m = Math.max(m, R[q * TAN + (j + dj + TAN) % TAN]); } O[i * TAN + j] = m; }
    return (TORSO[kind] = O);
  }
  function over(kind, x, y, z, m) {       // how much to widen a point at (x, y, z) so that it lies m outside the body
    var T = torso(kind), fy = LG.clamp((y - TY0) / TYS, 0, TYN - 1.001), fa = (Math.atan2(x, z) / (PI * 2) + 1) * TAN, i = Math.floor(fy), j = Math.floor(fa), u = fy - i, v = fa - j; j %= TAN; var k = (j + 1) % TAN;
    var R = (T[i * TAN + j] * (1 - v) + T[i * TAN + k] * v) * (1 - u) + (T[(i + 1) * TAN + j] * (1 - v) + T[(i + 1) * TAN + k] * v) * u, r = Math.hypot(x, z) || 1e-4;
    return Math.max(1, (R + m) / r);
  }
  function hug(g, kind, m) { var p = g.attributes.position; for (var i = 0; i < p.count; i++) { var k = over(kind, p.getX(i), p.getY(i), p.getZ(i), m); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); return g; }

  LG.outfit = function (per, role, T, demon) {
    var kind = (per.sculpted && per.sculpted.kind) || (demon ? 'b' : per.female ? 'f' : 'm');
    var M = mats(), plate = demon ? M.dark : M.steel, trim = demon ? M.iron : M.brass, w = demon ? 1 : 0.9, i, k, a;
    if (T.ghost || !role) return;
    var c = Kit(), h = Kit(), TAU = PI * 2;
    // men and women: a coat cut to the body (lg/armour.js). The demon-born keep their rough iron
    var cut = !!(LG.Armour && per.sculpted && kind !== 'b');
    if (cut) {
      var tone = per.M.silk2 ? per.M.silk2.color.clone().convertLinearToSRGB().getHex() : 0x7a2a1e, scale2 = M.lamel || (M.lamel = LG.m(0x9a7a4a, { r: 0.42, m: 0.7, s: S.SCALES, sc: 14, b: 0.01, fade: 14 }));
      if (role === 'shield') { LG.Armour.coat(per, { plate: M.steel, trim: M.brass, cloth: tone }); LG.Armour.pauldrons(per, { plate: M.steel, trim: M.brass }); }
      else if (role === 'spear') { LG.Armour.coat(per, { base: scale2, plate: M.steel, trim: M.brass, light: true, cloth: tone }); LG.Armour.pauldrons(per, { plate: scale2, mid: M.steel, trim: M.brass }); }
      else if (role === 'blade' && !per.armoured) { LG.Armour.coat(per, { base: scale2, plate: M.steel, trim: M.brass, cloth: tone }); LG.Armour.pauldrons(per, { plate: M.steel, trim: M.brass }); }
      else if (role === 'archer') { var hard = M.hard || (M.hard = LG.m(0x5a3520, { r: 0.6, s: S.SILK, sc: 26, b: 0.006, fade: 10 })); LG.Armour.coat(per, { base: hard, plate: M.brass, trim: M.brass, light: true, cloth: tone }); }
    }
    if (!cut && (role === 'shield' || role === 'spear')) {
      var body = role === 'shield' ? plate : (M.scale || (M.scale = LG.m(demon ? 0x4a4650 : 0x9a7a4a, { r: 0.42, m: 0.7, s: S.SCALES, sc: 14, b: 0.01, fade: 14 })));
      var rows = [[-0.17, 0.182, 0.136, 0.13], [-0.1, 0.178, 0.136, 0.13], [0.0, 0.196, 0.138, 0.136], [0.08, 0.212, 0.144, 0.144], [0.16, 0.206, 0.144, 0.15], [0.22, 0.178, 0.13, 0.148], [0.27, 0.135, 0.105, 0.138]].map(function (q) { return [q[0], q[1] * w, q[2] * w, q[3] * w]; });
      c.add2(hug(shell(rows, -PI, PI, 48, 0.86, role === 'shield' ? 0.012 : 0.006), kind, 0.016), body);
      [0, 3, 6].forEach(function (n) { if (n === 3 && role === 'spear') return; c.add2(hug(edge([rows[n][0], rows[n][1] + 0.002, rows[n][2] + 0.002, rows[n][3] + 0.002], -PI, PI, n === 3 ? 0.005 : 0.008), kind, 0.017), trim); });
      if (role === 'shield') { c.add2(LG.lathe([[0.056, 0], [0.05, 0.012], [0.026, 0.02], [0.016, 0.034], [0.001, 0.04]], 24), trim, 0, 0.055, 0.137 * w * over(kind, 0, 0.055, 0.137 * w, 0.014), PI / 2); for (i = 0; i < 12; i++) { a = i / 12 * TAU; c.add2(new THREE.SphereGeometry(0.007, 6, 5), trim, Math.cos(a) * 0.066, 0.055 + Math.sin(a) * 0.066, 0.138 * w); } }
      // a skirt of straps over the hips
      var sk = Kit(); for (i = 0; i < 14; i++) { a = i / 14 * TAU; sk.add2(LG.box(0.066, 0.2, 0.01), M.leather, Math.sin(a) * 0.226 * w, -0.085, Math.cos(a) * 0.176 * w, -0.1 * Math.cos(a), a, 0); sk.add2(LG.lathe([[0.016, 0], [0.012, 0.008], [0.001, 0.012]], 10), trim, Math.sin(a) * 0.238 * w, -0.14, Math.cos(a) * 0.188 * w, PI / 2, 0, -a); }
      sk.add2(edge([0.02, 0.196 * w, 0.15 * w, 0.15 * w], -PI, PI, 0.02), M.leather); sk.done(); per.hips.add(sk);
    }
    if (role === 'shield' || role === 'spear' || (role === 'blade' && !demon)) {
      // helm: ribbed dome with a spike, brow band and nose guard, and a curtain of mail
      var hy = demon ? 0.115 : 0.112, hs = demon ? 1.06 : 1.0, hx = demon ? 0.92 : 0.82; LG.People.cap(per);
      h.add2(LG.flute([[0.118, 0], [0.116, 0.035], [0.1, 0.08], [0.066, 0.118], [0.026, 0.14], [0.012, 0.15]], 12, 0.035, 48), plate, 0, hy, -0.006, -0.06, 0, 0, hs * hx, hs, hs * 1.08);
      h.add2(LG.lathe([[0.018, 0], [0.024, 0.012], [0.01, 0.024], [0.013, 0.036], [0.005, 0.06], [0.001, 0.11]], 12), trim, 0, hy + 0.142 * hs, -0.015, -0.06);
      h.add2(new THREE.TorusGeometry(0.12, 0.0085, 8, 40), trim, 0, hy + 0.006, -0.006, PI / 2 - 0.06, 0, 0, hs * (hx + 0.01), hs * 1.09, hs);
      if (demon) h.add2(LG.box(0.017, 0.07, 0.008), trim, 0, hy - 0.026, 0.121 * hs, -0.06);
      if (role !== 'blade') h.add2(shell([[-0.15, 0.132, 0.1, 0.135], [-0.07, 0.118, 0.1, 0.126], [0.0, 0.112, 0.1, 0.13]], PI * 0.36, PI * 1.64, 30, 1), M.mail || (M.mail = LG.m(0x6a6a70, { r: 0.45, m: 0.85, s: S.SCALES, sc: 34, b: 0.006, fade: 10, side: THREE.DoubleSide })), 0, hy + 0.004, 0, 0, 0, 0, demon ? 1 : 0.9, 1, 1);
      if (role === 'shield' && demon) [-1, 1].forEach(function (k) { h.add2(LG.tube([[k * 0.1, 0, 0], [k * 0.17, 0.02, 0], [k * 0.21, 0.085, 0.01], [k * 0.2, 0.16, 0.03]], function (t) { return 0.021 * (1 - t * 0.9); }, 16, 9), M.horn, 0, hy + 0.045, -0.004); });
      if (role === 'spear' || (role === 'shield' && !demon)) { for (i = 0; i < 16; i++) { a = i / 16 * TAU; h.add2(LG.tube([[0, 0, 0], [Math.cos(a) * 0.02, 0.04, Math.sin(a) * 0.02 - 0.01], [Math.cos(a) * 0.035, 0.02, Math.sin(a) * 0.035 - 0.05], [Math.cos(a) * 0.03, -0.06, Math.sin(a) * 0.03 - 0.085]], function (t) { return 0.006 * (1 - t * 0.6); }, 8, 4), M.tassel, 0, hy + 0.2 * hs, -0.02); } }
    }
    if (role === 'blade' || role === 'archer') {
      // crossed baldrics with bosses
      [1, -1].forEach(function (k) {
        if ((k < 0 && role === 'archer') || (cut && role === 'blade')) return;
        var pts = []; for (i = 0; i <= 24; i++) { a = i / 24 * TAU; var y = 0.07 + Math.sin(a) * 0.165 * k, r = y > 0.16 ? 0.94 : 1; pts.push([Math.sin(a) * 0.196 * w * r, y, Math.cos(a) * (Math.cos(a) > 0 ? 0.142 : 0.148) * w]); }
        pts.forEach(function (q) { var kk = over(kind, q[0], q[1], q[2], cut ? 0.03 : 0.012); q[0] *= kk; q[2] *= kk; });
        [-0.011, 0.011].forEach(function (d) { c.add2(LG.tube(pts.map(function (q) { return [q[0], q[1] + d * 1.6, q[2]]; }), function () { return 0.0135; }, 60, 6), M.leather); });
      });
      if (role === 'blade' && !cut) c.add2(LG.lathe([[0.04, 0], [0.036, 0.01], [0.016, 0.018], [0.001, 0.028]], 20), trim, 0, 0.07, 0.152 * w * over(kind, 0, 0.07, 0.152 * w, 0.022), PI / 2);
    }
    if (role === 'archer') {
      // a quiver across the back, full of fletched arrows, and a cloth tied round the brow
      c.add2(LG.lathe([[0.036, 0], [0.05, 0.02], [0.056, 0.36], [0.062, 0.38], [0.056, 0.4]], 16), M.leather, 0.1, -0.14, -0.2 * w, 0, 0, 0.42); c.add2(new THREE.TorusGeometry(0.059, 0.007, 6, 20).rotateX(PI / 2).translate(0, 0.39, 0), trim, 0.1, -0.14, -0.2 * w, 0, 0, 0.42);
      for (i = 0; i < 9; i++) { a = i * 2.4; var qx = Math.cos(a) * 0.03 * Math.sqrt(i / 9), qz = Math.sin(a) * 0.03 * Math.sqrt(i / 9), up = 0.4 + (i % 3) * 0.02; c.add2(new THREE.CylinderGeometry(0.004, 0.004, 0.2, 5).translate(qx, up, qz), M.wood, 0.1, -0.14, -0.2 * w, 0, 0, 0.42); for (k = 0; k < 3; k++) c.add2(LG.box(0.002, 0.07, 0.022).translate(0, 0, 0.012).rotateY(k * 2.09).translate(qx, up + 0.07, qz), i % 2 ? M.tassel : M.string, 0.1, -0.14, -0.2 * w, 0, 0, 0.42); }
      { var bj = LG.PEOPLE_DATA[kind].joints; h.add2(new THREE.TorusGeometry(0.1, 0.0085, 8, 40), M.tassel, 0, bj.headC[1] - bj.head[1] + (demon ? 0.075 : 0.062), bj.headC[2] - bj.head[2] - 0.006, PI / 2 - 0.2, 0, 0, demon ? 0.93 : 0.86, 1.1, 1.6); }     // across the forehead, below the hair: never over the eyes
    }
    if (role === 'brute') {
      // one great spiked shoulder, a harness, a war belt with a bronze face, and a string of skulls
      var pts2 = []; for (i = 0; i <= 24; i++) { a = i / 24 * TAU; pts2.push([Math.sin(a) * 0.196 * w, 0.07 + Math.sin(a) * 0.165, Math.cos(a) * (Math.cos(a) > 0 ? 0.144 : 0.148) * w]); } c.add2(LG.tube(pts2, function () { return 0.022; }, 60, 8), M.leather);
      for (i = 0; i < 9; i++) { a = -1.15 + i / 8 * 2.3; var sx = Math.sin(a) * 0.14, sy = 0.24 - Math.cos(a) * 0.13, sz = (0.115 + Math.cos(a) * 0.045) * w, sz2 = i === 4 ? 1.35 : 1; c.add2(new THREE.SphereGeometry(0.0235, 12, 9).scale(0.92, 1, 1), M.bone || (M.bone = LG.m(0xd8caa8, { r: 0.6, s: S.MARBLE, sc: 20 })), sx, sy, sz, 0, a, 0, sz2); c.add2(LG.box(0.022, 0.014, 0.022), M.bone, sx, sy - 0.021 * sz2, sz + 0.004, 0, a, 0, sz2); [-1, 1].forEach(function (k) { c.add2(new THREE.SphereGeometry(0.0062, 6, 5), M.horn, sx + k * 0.009 * sz2, sy + 0.001, sz + 0.0205 * sz2, 0, 0, 0, sz2); }); }
      var sh = Kit(); [0, 1, 2].forEach(function (n) { sh.add2(new THREE.SphereGeometry(0.135 - n * 0.008, 22, 10, 0, TAU, 0, PI * 0.46), plate, 0.02 + n * 0.018, 0.02 - n * 0.045, 0, 0, 0, -0.5 - n * 0.12, 1, 0.72, 1); }); sh.add2(new THREE.TorusGeometry(0.13, 0.008, 6, 30), trim, 0.052, -0.06, 0, PI / 2, 0.74, 0); [[0, 0.02], [-0.07, 0.0], [0.07, 0.0]].forEach(function (q) { sh.add2(LG.lathe([[0.017, 0], [0.011, 0.04], [0.001, 0.1]], 10), trim, 0.05, 0.1 + q[1], q[0], q[0] * 6, 0, -0.45); }); sh.done(); per.shL.add(sh);
      var bt = Kit(); bt.add2(shell([[0.0, 0.2 * w, 0.15 * w, 0.155 * w], [0.075, 0.194 * w, 0.146 * w, 0.15 * w]], -PI, PI, 40), M.leather); [0.0, 0.075].forEach(function (y) { bt.add2(edge([y, 0.2 * w, 0.151 * w, 0.156 * w], -PI, PI, 0.0065), trim); }); bt.add2(LG.lathe([[0.066, 0], [0.06, 0.014], [0.036, 0.02], [0.03, 0.04], [0.001, 0.05]], 26), trim, 0, 0.04, 0.147 * w, PI / 2); for (i = -3; i <= 3; i++) if (i) bt.add2(LG.lathe([[0.015, 0], [0.01, 0.01], [0.001, 0.014]], 10), trim, Math.sin(i * 0.4) * 0.2 * w, 0.04, Math.cos(i * 0.4) * 0.15 * w, PI / 2, 0, -i * 0.4); bt.done(); per.hips.add(bt);
    }
    if (role === 'caster') c.add2(new THREE.TorusGeometry(0.1, 0.012, 8, 30), trim, 0, 0.24, 0.05, 1.0);
    c.done(); h.done(); per.chest.add(c); per.head.add(h);
  };
  LG.outfit.mats = mats;

  /* ---------------------------------------------------------------- attack animations
     k runs 0..1. w: the wind-up, s: the cut (it accelerates into the target near k = 0.47), f: the follow-through that
     carries on past it, r: the return to guard */
  function set(tg, j, x, y, z) { var a = tg[j]; a[0] = x; a[1] = y; a[2] = z; }
  function ph(k, a, b, c) { var w = LG.ease(LG.clamp(k / a, 0, 1)), q = LG.clamp((k - a) / (b - a), 0, 1), s = q * q * (2.2 - 1.2 * q), f = Math.sin(LG.clamp((k - b) / (c - b), 0, 1) * PI) * 0.16, r = LG.ease(LG.clamp((k - c) / (1 - c), 0, 1)); return { w: w, s: s, x: s + f, r: r }; }
  function mix(a, b, c, P) { var v = a * P.w; v = v + (b - a) * P.x * P.w; return v + (c - v) * P.r; }   // rest(0) -> a -> b -> guard c
  function J(P, tg, j, a, b, c) { set(tg, j, mix(a[0], b[0], c[0], P), mix(a[1], b[1], c[1], P), mix(a[2], b[2], c[2], P)); }
  var G = { uaR: [-0.9, 0.2, -0.35], faR: [-1.2, 0, 0], uaL: [-0.6, 0, 0.45], faL: [-1.1, 0, 0], sp: [0.08, 0.1, 0], ch: [0, 0, 0], hip: [0, 0, 0], hd: [0, 0, 0] };
  function legs(P, tg, fwdL, d) { var a = P.s, s = 1 - P.r * 0.5; if (fwdL) { set(tg, 'thL', (-0.25 - 0.45 * a) * s, 0, 0.16); set(tg, 'snL', (0.4 + 0.3 * a) * s, 0, 0); set(tg, 'thR', (0.2 + 0.32 * a) * s, 0, -0.16); set(tg, 'snR', (0.3 - 0.05 * a) * s, 0, 0); set(tg, 'ftR', 0.35 * a * s, 0, 0); } else { set(tg, 'thR', (-0.25 - 0.45 * a) * s, 0, -0.16); set(tg, 'snR', (0.4 + 0.3 * a) * s, 0, 0); set(tg, 'thL', (0.2 + 0.32 * a) * s, 0, 0.16); set(tg, 'snL', (0.3 - 0.05 * a) * s, 0, 0); set(tg, 'ftL', 0.35 * a * s, 0, 0); } tg.y = -(0.05 + d * a) * s; }
  var SW = LG.SWINGS;
  SW.slash1 = function (H, k) {   // from over the right shoulder down across the body
    var P = ph(k, 0.32, 0.56, 0.76), t = H.tg; legs(P, t, true, 0.09);
    J(P, t, 'hips', [0, -0.28, 0], [0, 0.3, 0], G.hip); J(P, t, 'spine', [-0.08, -0.62, 0.06], [0.26, 0.72, -0.05], G.sp); J(P, t, 'chest', [-0.1, -0.24, 0], [0.08, 0.28, 0], G.ch); J(P, t, 'head', [0, 0.75, 0], [0, -0.85, 0], G.hd);
    J(P, t, 'uaR', [-2.55, 0.35, -0.95], [-0.95, -0.3, 0.5], G.uaR); J(P, t, 'faR', [-1.25, 0, 0], [-0.18, 0, 0], G.faR); J(P, t, 'hdR', [-0.35, 0, 0], [0.85, 0, 0], G.hd);
    J(P, t, 'uaL', [-0.7, 0, 0.35], [0.35, 0, 0.75], G.uaL); J(P, t, 'faL', [-1.3, 0, 0], [-0.9, 0, 0], G.faL); t.lean = 0.1 * P.s * (1 - P.r);
  };
  SW.slash2 = function (H, k) {   // the backhand: from the left hip up and out to the right
    var P = ph(k, 0.3, 0.55, 0.76), t = H.tg; legs(P, t, false, 0.08);
    J(P, t, 'hips', [0, 0.3, 0], [0, -0.26, 0], G.hip); J(P, t, 'spine', [0.18, 0.8, 0], [-0.02, -0.62, 0], G.sp); J(P, t, 'chest', [0.05, 0.22, 0], [-0.05, -0.24, 0], G.ch); J(P, t, 'head', [0, -0.85, 0], [0, 0.7, 0], G.hd);
    J(P, t, 'uaR', [-1.2, -0.35, 0.75], [-1.5, 0.3, -0.95], G.uaR); J(P, t, 'faR', [-1.3, 0, 0], [-0.15, 0, 0], G.faR); J(P, t, 'hdR', [0.1, 0, 0], [0.8, 0, 0], G.hd);
    J(P, t, 'uaL', [-0.5, 0, 0.4], [-0.35, 0, 0.95], G.uaL); J(P, t, 'faL', [-1.2, 0, 0], [-0.8, 0, 0], G.faL); t.lean = 0.07 * P.s * (1 - P.r);
  };
  SW.rise = function (H, k) {   // an upward cut from low on the right, body uncoiling
    var P = ph(k, 0.34, 0.56, 0.78), t = H.tg; legs(P, t, true, 0.02); t.y -= 0.16 * P.w * (1 - P.s);
    J(P, t, 'hips', [0, -0.35, 0], [0, 0.2, 0], G.hip); J(P, t, 'spine', [0.42, -0.7, 0.1], [-0.2, 0.45, 0], G.sp); J(P, t, 'chest', [0.12, -0.2, 0], [-0.18, 0.2, 0], G.ch); J(P, t, 'head', [-0.35, 0.7, 0], [0, -0.5, 0], G.hd);
    J(P, t, 'uaR', [0.35, 0.1, -0.6], [-2.45, -0.25, 0.42], G.uaR); J(P, t, 'faR', [-0.7, 0, 0], [-0.2, 0, 0], G.faR); J(P, t, 'hdR', [0.7, 0, 0], [0.6, 0, 0], G.hd);
    J(P, t, 'uaL', [-0.9, 0, 0.3], [0.4, 0, 0.6], G.uaL); J(P, t, 'faL', [-1.2, 0, 0], [-0.7, 0, 0], G.faL);
  };
  SW.smash = function (H, k) {   // both hands, from behind the head into the ground
    var P = ph(k, 0.42, 0.6, 0.82), t = H.tg; legs(P, t, true, 0.26); t.y += 0.07 * P.w * (1 - P.s);
    J(P, t, 'hips', [-0.12, 0, 0], [0.1, 0, 0], G.hip); J(P, t, 'spine', [-0.42, -0.12, 0], [0.82, 0.05, 0], G.sp); J(P, t, 'chest', [-0.24, 0, 0], [0.32, 0, 0], G.ch); J(P, t, 'head', [0.3, 0, 0], [-0.45, 0, 0], G.hd);
    J(P, t, 'uaR', [-3.05, 0, -0.1], [-0.85, 0, 0.12], G.uaR); J(P, t, 'uaL', [-3.0, 0, 0.12], [-0.95, 0, -0.18], G.uaL); J(P, t, 'faR', [-1.15, 0, 0], [-0.12, 0, 0], G.faR); J(P, t, 'faL', [-1.3, 0, 0], [-0.5, 0, 0], G.faL); J(P, t, 'hdR', [-0.4, 0, 0], [0.65, 0, 0], G.hd);
  };
  SW.cleave = function (H, k) {   // the finisher: a leaping full turn that ends in a two-handed cut
    var P = ph(k, 0.4, 0.62, 0.82), t = H.tg, a = LG.clamp(k / 0.56, 0, 1); legs(P, t, true, 0.24); t.y += Math.sin(LG.clamp(k / 0.5, 0, 1) * PI) * 0.34;
    J(P, t, 'spine', [-0.3, -0.55, 0], [0.7, 0.55, 0], G.sp); J(P, t, 'chest', [-0.2, -0.2, 0], [0.25, 0.2, 0], G.ch); J(P, t, 'head', [0.1, 0.3, 0], [-0.35, -0.4, 0], G.hd);
    J(P, t, 'uaR', [-2.9, 0.2, -0.45], [-0.9, -0.3, 0.22], G.uaR); J(P, t, 'uaL', [-2.6, 0, 0.1], [-0.9, 0.2, -0.2], G.uaL); J(P, t, 'faR', [-1.1, 0, 0], [-0.12, 0, 0], G.faR); J(P, t, 'faL', [-1.2, 0, 0], [-0.6, 0, 0], G.faL); J(P, t, 'hdR', [-0.45, 0, 0], [0.7, 0, 0], G.hd);
    t.spin = LG.ease(a) * PI * 2;
  };
  SW.thrust = function (H, k) {   // the lunge: the whole body behind the point
    var P = ph(k, 0.34, 0.54, 0.76), t = H.tg; legs(P, t, true, 0.17);
    J(P, t, 'hips', [0, -0.35, 0], [0, 0.2, 0], G.hip); J(P, t, 'spine', [0.05, -0.62, 0], [0.3, 0.42, 0], G.sp); J(P, t, 'chest', [0, -0.15, 0], [0.05, 0.18, 0], G.ch); J(P, t, 'head', [0, 0.75, 0], [-0.25, -0.5, 0], G.hd);
    J(P, t, 'uaR', [0.35, 0.3, -0.35], [-1.5, -0.12, -0.02], G.uaR); J(P, t, 'faR', [-2.0, 0, 0], [-0.06, 0, 0], G.faR); J(P, t, 'uaL', [-1.25, -0.35, 0.15], [0.45, 0, 0.6], G.uaL); J(P, t, 'faL', [-0.6, 0, 0], [-0.5, 0, 0], G.faL); J(P, t, 'hdR', [0.35, 0, 0], [1.3, 0, 0], G.hd); t.lean = 0.24 * P.s * (1 - P.r);
  };
  var c0 = LG.CLASSES;
  c0.blade.combo = ['slash1', 'slash2', 'rise', 'cleave']; c0.blade.dur = [0.46, 0.46, 0.52, 0.78]; c0.blade.hit = [0.23, 0.22, 0.26, 0.45]; c0.blade.mult = [1, 1, 1.2, 1.9];
  c0.mace.combo = ['slash1', 'smash', 'cleave']; c0.mace.dur = [0.66, 0.86, 0.95]; c0.mace.hit = [0.34, 0.49, 0.56]; c0.mace.mult = [1.3, 2.0, 2.4];
  c0.spear.hit = [0.27, 0.27, 0.3]; c0.trident.hit = [0.27, 0.4, 0.49]; c0.axe.combo = ['slash1', 'rise', 'smash']; c0.axe.dur = [0.6, 0.6, 0.85]; c0.axe.hit = [0.31, 0.31, 0.49]; c0.axe.mult = [1.3, 1.4, 2.1];
  c0.thunder.hit = [0.25, 0.47, 0.32]; c0.staff.hit = [0.28, 0.4, 0.49];

  /* ---------------------------------------------------------------- the ribbon behind a blade */
  LG.Trail = function (scene) {
    var N = 40, pos = new Float32Array(N * 6), col = new Float32Array(N * 6), idx = [], pts = [], g = new THREE.BufferGeometry(), c = new THREE.Color();
    for (var i = 0; i < N - 1; i++) { var a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
    var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); m.frustumCulled = false; m.renderOrder = 9; m.name = 'trail'; scene.add(m);
    var T = { mesh: m, life: 0.17, gain: 1 };
    /* a: near the hand, b: the tip. Between two frames the curve is filled in, so a fast cut stays round */
    T.push = function (a, b) {
      var n = pts.length, p = { a: a.clone(), b: b.clone(), t: 0 };
      if (n && pts[n - 1].b.distanceTo(b) > 6) pts.length = n = 0;
      if (n > 1) {
        var p0 = pts[n - 2], p1 = pts[n - 1];
        for (var i = 1; i < 4; i++) {
          var u = i / 4, q = { a: new V3(), b: new V3(), t: p1.t * (1 - u) };
          ['a', 'b'].forEach(function (k) { ['x', 'y', 'z'].forEach(function (x) { var m0 = (p[k][x] - p0[k][x]) * 0.5, m1 = p[k][x] - p1[k][x], u2 = u * u, u3 = u2 * u; q[k][x] = (2 * u3 - 3 * u2 + 1) * p1[k][x] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * p[k][x] + (u3 - u2) * m1; }); });
          pts.push(q);
        }
      }
      pts.push(p); while (pts.length > N) pts.shift();
    };
    T.color = function (h) { c.set(h); if (h === 0xffffff || h == null) c.set(0xfff0d8); };
    T.update = function (dt) {
      for (var i = pts.length - 1; i >= 0; i--) { pts[i].t += dt; if (pts[i].t > T.life) pts.splice(i, 1); }
      var n = pts.length; m.visible = n > 1 || !T.warm; T.warm = true; if (n < 2) { g.setDrawRange(0, 0); return; }
      for (i = 0; i < n; i++) {
        var p = pts[i], k = Math.pow(1 - p.t / T.life, 1.6) * T.gain, o = i * 6;
        pos[o] = p.a.x; pos[o + 1] = p.a.y; pos[o + 2] = p.a.z; pos[o + 3] = p.b.x; pos[o + 4] = p.b.y; pos[o + 5] = p.b.z;
        col[o] = c.r * k * 0.05; col[o + 1] = c.g * k * 0.05; col[o + 2] = c.b * k * 0.05; col[o + 3] = (c.r * 0.7 + 0.3) * k * 0.85; col[o + 4] = (c.g * 0.7 + 0.3) * k * 0.85; col[o + 5] = (c.b * 0.7 + 0.3) * k * 0.85;
      }
      g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; g.setDrawRange(0, (n - 1) * 6);
    };
    return T;
  };

  /* ---------------------------------------------------------------- sound */
  var Sfx = LG.Sfx = {}, R = function (a, b) { return a + Math.random() * (b - a); };
  /* w: weight 0 (a light sword) .. 1 (a great mace) */
  Sfx.swing = function (w, v) { var A = K.audio, d = 0.15 + w * 0.13; v = v == null ? 1 : v; A.noise(d, { vol: 0.13 * v, type: 'bandpass', freq: R(1500, 2100) - w * 1050, slide: 420 - w * 200, q: 1.1, attack: d * 0.4, verb: false }); A.noise(d * 0.8, { vol: 0.05 * v, type: 'highpass', freq: 4200 - w * 1800, attack: d * 0.5, verb: false }); if (w > 0.5) A.tone(92, d * 1.3, { type: 'sine', vol: 0.05 * v, slide: 54, attack: d * 0.4 }); };
  /* steel on steel: the struck partials of a plate, a click, a short scrape */
  Sfx.clang = function (v, dull) { var A = K.audio, f = R(560, 760) * (dull ? 0.62 : 1); [1, 1.51, 2.27, 2.94, 3.86, 5.1].forEach(function (p, i) { A.tone(f * p * R(0.995, 1.005), (dull ? 0.16 : 0.42) / (1 + i * 0.45), { type: i < 2 ? 'triangle' : 'sine', vol: 0.055 * v / (1 + i * 0.5), attack: 0.001 }); }); A.noise(0.035, { vol: 0.16 * v, type: 'highpass', freq: 2600, verb: false }); A.noise(0.12, { vol: 0.045 * v, type: 'bandpass', freq: 5200, slide: 2600, q: 3 }); };
  /* a blow that lands. h: heavy, m: on armour */
  Sfx.hit = function (h, m, v) {
    var A = K.audio; v = v == null ? 1 : v;
    A.noise(0.03, { vol: 0.24 * v, type: 'bandpass', freq: 1900, q: 0.9, verb: false }); A.noise(h ? 0.22 : 0.13, { vol: (h ? 0.42 : 0.28) * v, freq: h ? 620 : 900, slide: 85, attack: 0.001 });
    A.tone(h ? 92 : 128, h ? 0.3 : 0.17, { type: 'sine', vol: (h ? 0.42 : 0.26) * v, slide: h ? 32 : 48, attack: 0.001 }); if (h) A.tone(46, 0.42, { type: 'sine', vol: 0.24 * v, slide: 28, attack: 0.002 });
    if (m) Sfx.clang(0.55 * v, h);
  };
  Sfx.parry = function () { var A = K.audio; Sfx.clang(1.25); [1568, 2349, 3136].forEach(function (f, i) { A.tone(f, 0.75 - i * 0.15, { type: 'sine', vol: 0.05, attack: 0.002, delay: 0.015 }); }); A.tone(70, 0.3, { vol: 0.24, slide: 36 }); };
  Sfx.bow = function (v) { var A = K.audio; A.tone(196, 0.16, { type: 'triangle', vol: 0.11 * v, slide: 88, attack: 0.001, verb: false }); A.noise(0.05, { vol: 0.1 * v, type: 'bandpass', freq: 1300, q: 2, verb: false }); A.noise(0.24, { vol: 0.055 * v, type: 'highpass', freq: 3000, slide: 1300, attack: 0.03, verb: false }); };
  Sfx.thunk = function (v) { var A = K.audio; A.noise(0.05, { vol: 0.14 * v, freq: 1300, slide: 260 }); A.tone(240, 0.07, { type: 'triangle', vol: 0.09 * v, slide: 120 }); };
  Sfx.growl = function (v, deep) { var A = K.audio, f = (deep ? 58 : 88) * R(0.9, 1.12); [1, 1.03, 1.5].forEach(function (p) { A.tone(f * p, 0.55, { type: 'sawtooth', vol: 0.045 * v, slide: f * p * 0.62, attack: 0.07 }); }); A.noise(0.5, { vol: 0.09 * v, type: 'bandpass', freq: deep ? 340 : 560, slide: 220, q: 2.2, attack: 0.06 }); };
  /* the conch and the war drums */
  Sfx.horn = function (v, low) { var A = K.audio, f = low ? 87 : 131; [1, 2, 3, 4.02].forEach(function (p, i) { A.tone(f * p, 2.4, { type: i ? 'triangle' : 'sawtooth', vol: 0.075 * v / (1 + i * 0.8), attack: 0.35, slide: f * p * 1.06 }); }); A.noise(1.8, { vol: 0.018 * v, type: 'bandpass', freq: 700, q: 2, attack: 0.4 }); };
  Sfx.drum = function (v, d) { var A = K.audio; A.tone(98, 0.34, { type: 'sine', vol: 0.34 * v, slide: 40, attack: 0.001, delay: d || 0 }); A.noise(0.06, { vol: 0.1 * v, freq: 700, slide: 160, delay: d || 0 }); };
  Sfx.roar = function (v) { var A = K.audio; for (var i = 0; i < 7; i++) A.noise(1.3, { vol: 0.03 * v, type: 'bandpass', freq: R(380, 1100), slide: R(300, 700), q: 3.5, attack: 0.25, delay: R(0, 0.25) }); };
})();
