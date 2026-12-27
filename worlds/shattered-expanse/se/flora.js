/* =====================================================================================
   SHATTERED EXPANSE · dressing the land: scanned cliffs along every steep face, boulders and scree at their feet,
   thorn bushes, dry grass, umbrella acacias, quiver trees, date palms round the water.
   SE.dress(scene, land, tools) fills one SE.Field. Big stones and trunks also become colliders.
   ===================================================================================== */
(function () {
  'use strict';
  var SE = window.SE, K = OASIS.Kit, S = SE.S, PI = Math.PI, P = SE.PLACES;
  SE.dress = function (scene, land, T) {
    var F = SE.Field(scene), r = K.rng(1234), N = land.coarseN, H = land.coarse, ST = SE.SIZE / N, near = SE.nearPlace, i, n, j, k;
    var rock = SE.surface(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.95 }), { id: S.ROCK, strata: true, bump: 1.3, scale: 1.4, fade: 70 });
    var prop = SE.propMat = SE.buildMat({ roughness: 0.85 }), bush = SE.plantMat({ base: 0, amp: 0.05 }), grass = SE.plantMat({ base: 0, amp: 0.12 }), tree = SE.plantMat({ base: 5, amp: 0.010 });
    land.field = F; F.wild = true; land.sway = [bush, grass, tree]; land.rockMat = rock;
    // the coarse map answers "how steep, and which way down" cheaply
    function hc(ix, iz) { return H[Math.max(0, Math.min(N - 1, iz)) * N + Math.max(0, Math.min(N - 1, ix))]; }
    function fall(x, z) { var ix = Math.floor((x + SE.HALF) / ST), iz = Math.floor((z + SE.HALF) / ST), gx = (hc(ix + 1, iz) - hc(ix - 1, iz)) / (2 * ST), gz = (hc(ix, iz + 1) - hc(ix, iz - 1)) / (2 * ST); return [gx, gz, Math.hypot(gx, gz)]; }
    var stones = [];                                     // for spacing
    function clear(x, z, d) { for (var k = stones.length - 1; k >= 0; k--) { var s = stones[k], dx = s[0] - x, dz = s[1] - z; if (dx * dx + dz * dz < d * d) return false; } return true; }
    function onRamp(x, z, m) { return T.ramps.some(function (R) { var ex = R.bx - R.ax, ez = R.bz - R.az, t = Math.max(-0.15, Math.min(1.15, ((x - R.ax) * ex + (z - R.az) * ez) / (ex * ex + ez * ez))); return Math.hypot(R.ax + ex * t - x, R.az + ez * t - z) < R.w + m; }); }

    /* ---- cliffs */
    ['cliff1', 'cliff2'].forEach(function (k) { F.scan(k, rock, { lod: [5, 16], far: 260 }); });
    ['boulder2', 'boulder3', 'boulder4', 'boulder5', 'boulder6', 'round0', 'round1'].forEach(function (k) { F.scan(k, rock, { lod: [7, 22], far: 190 }); });
    ['stone0', 'stone1', 'stone2', 'stone3'].forEach(function (k) { F.scan(k, rock, { lod: [16, 60], far: 110, shadow: false }); });
    F.scan('pebbles', rock, { lod: [5, 16], far: 26, shadow: false });
    var BIG = ['boulder2', 'boulder3', 'boulder4', 'boulder6', 'boulder5'];
    function boulder(x, z, size, solid) {
      var k = BIG[Math.floor(r() * 5)], t = F.types[k], s = size / t.h, y = SE.height(x, z), sy = 0.8 + r() * 0.35; F.put(k, x, y - size * 0.16, z, r() * 6.28, s, { sy: sy, tilt: (r() - 0.5) * 0.5, dir: r() * 6.28 });
      if (solid !== false && size > 1.3) SE.addCircle(x, z, size * 0.52, size * 0.72, y);
    }
    var cl = [];
    for (n = 0; n < 16000 && cl.length < 700; n++) {
      var M = n < 5000 ? SE.MESAS[n % 9] : null, ma = r() * 6.283, x = M ? M.x + Math.cos(ma) * M.r * (0.86 + r() * 0.42) : (r() - 0.5) * 2340, z = M ? M.z + Math.sin(ma) * M.r * (0.86 + r() * 0.42) : (r() - 0.5) * 2340, f = fall(x, z); if (f[2] < 0.62) continue; var rim = Math.max(Math.abs(x), Math.abs(z)) > 1010; if (T.masks(x, z, 0)[0] < 0.55 && f[2] < 1.1 || rim && r() < 0.6) continue;
      var tall = Math.min(rim ? 2.6 : 1.8, (0.55 + f[2] * 0.42 + r() * 0.35) * (rim ? 1.7 : 1)); if (onRamp(x, z, 5) || near(x, z, 0.62) && !(Math.hypot(x - P.kesh.x, z - P.kesh.z) > 88) || !clear(x, z, (M ? 7 : 9.5) * tall)) continue;
      stones.push([x, z]); cl.push([x, z, f, tall]);
    }
    cl.forEach(function (c) {
      var x = c[0], z = c[1], f = c[2], two = r() < 0.68, s = c[3] * (two ? 1 : 1.5), y = SE.height(x, z), h = (two ? 7.2 : 5) * s, sy = 0.95 + r() * 0.4, dx = -f[0] / f[2], dz = -f[1] / f[2];
      F.put(two ? 'cliff2' : 'cliff1', x + dx * 1.2, Math.min(y - h * 0.5, SE.height(x + f[0] / f[2] * 9, z + f[1] / f[2] * 9) + 0.8 - h * sy), z + dz * 1.2, Math.atan2(dx, dz) + (r() - 0.5) * 0.3, s, { sy: sy });
      if (r() < 0.5) { var d = 9 + r() * 12, bx = x + dx * d + (r() - 0.5) * 9, bz = z + dz * d + (r() - 0.5) * 9; if (!near(bx, bz, 0.95) && !onRamp(bx, bz, 3)) boulder(bx, bz, 1 + Math.pow(r(), 2) * 3.6); }
    });

    /* ---- boulders where the ground is rocky, hoodoos in the Redstone hills */
    for (n = 0, i = 0; n < 4000 && i < 520; n++) { x = (r() - 0.5) * 2250; z = (r() - 0.5) * 2250; var rm = T.masks(x, z, 0)[0]; if (r() > rm * 0.9 + 0.05 || near(x, z, 0.95) || onRamp(x, z, 3)) continue; boulder(x, z, 0.7 + Math.pow(r(), 3) * 5.5); i++; }
    for (n = 0; n < 40; n++) {
      x = T.hills.x + (r() - 0.5) * 460; z = T.hills.z + (r() - 0.5) * 460; if (near(x, z, 1)) continue; var y0 = SE.height(x, z), sz = 2.6 + r() * 2.6, yy = y0 - sz * 0.15, cnt = 3 + Math.floor(r() * 3), w = 1; SE.addCircle(x, z, sz * 0.5, sz * 3, y0);
      for (i = 0; i < cnt; i++) { var cap = i === cnt - 1, kk = cap ? 'boulder5' : i % 2 ? 'boulder4' : 'boulder3', q = sz * w * (cap ? 1.25 : 0.95), th = F.types[kk].h; F.put(kk, x + (r() - 0.5) * 0.35, yy, z + (r() - 0.5) * 0.35, r() * 6.28, q / th, { sy: cap ? 1 : 1.15 }); yy += q * (kk === 'boulder3' ? 0.52 : 0.74); w *= 0.84; }
    }
    // loose stones and gravel
    for (n = 0, i = 0; n < 9000 && i < 2600; n++) { x = (r() - 0.5) * 2250; z = (r() - 0.5) * 2250; rm = T.masks(x, z, 0)[0]; if (r() > rm * 0.95 + 0.10 || near(x, z, 0.55)) continue; var c4 = 1 + Math.floor(r() * 3); for (var j = 0; j < c4; j++) { var ox = x + (r() - 0.5) * 5, oz = z + (r() - 0.5) * 5; k = r() < 0.25 ? 'round' + Math.floor(r() * 2) : 'stone' + Math.floor(r() * 4); var ss = (0.2 + Math.pow(r(), 2) * 0.7) / F.types[k].h; F.put(k, ox, SE.height(ox, oz) - 0.05, oz, r() * 6.28, ss, { tilt: r() * 0.5, dir: r() * 6 }); } i++; }
    for (n = 0, i = 0; n < 4000 && i < 420; n++) { x = (r() - 0.5) * 2250; z = (r() - 0.5) * 2250; if (T.masks(x, z, 0)[0] < 0.4 && r() < 0.8 || near(x, z, 0.6)) continue; var nn = SE.normal(x, z); if (nn.y < 0.9) continue; F.put('pebbles', x, SE.height(x, z) - 0.10, z, r() * 6.28, 0.9 + r() * 0.9, { tilt: Math.acos(Math.min(1, nn.y)), dir: Math.atan2(-nn.x, nn.z) }); i++; }

    /* ---- trees */
    var palms = land.palmSpots = [], W = T.pools;
    function ring(cx, cz, a, b, m, seed) { var q = K.rng(seed); for (var i = 0; i < m; i++) { var g = q() * PI * 2, d = a + q() * (b - a); palms.push([cx + Math.cos(g) * d, cz + Math.sin(g) * d, q()]); } }
    ring(W[0].x, W[0].z, W[0].r + 3, W[0].r + 28, 34, 3); ring(W[2].x, W[2].z, W[2].r + 2, W[2].r + 16, 14, 4); ring(P.meridan.x, P.meridan.z, 10, 26, 10, 5); ring(P.meridan.x, P.meridan.z, 44, 50, 9, 15); ring(P.meridan.x, P.meridan.z, 68, 74, 12, 16); ring(P.kettle.x, P.kettle.z, 6, 34, 9, 6);
    for (i = 0; i < 26; i++) palms.push([P.ashwell.x + 70 + (i % 6) * 9 + r() * 3, P.ashwell.z - 20 + Math.floor(i / 6) * 10 + r() * 3, r()]);
    for (i = 0; i < 4; i++) { var pg = SE.palm(11 + i * 13); F.type('palm' + i, { parts: [{ mat: prop, geos: pg.wood }, { mat: tree, geos: pg.leaf }], h: pg.h, lod: [2.4, 7.5], far: 130 }); }
    land.plantPalms = function (blocked) {              // after the towns are built, so that none grows through a wall
      palms.forEach(function (s, i) { var a = s[2] * 6.28, x = s[0], z = s[1], ok = false; for (var t = 0; t < 14 && !(ok = !blocked(x, z, 1.5)); t++) { a += 1.1; x = s[0] + Math.cos(a) * (2 + t); z = s[1] + Math.sin(a) * (2 + t); } if (!ok || SE.water(x, z)) return; F.put('palm' + i % 4, x, SE.height(x, z), z, s[2] * 6.28, 0.85 + s[2] * 0.4); SE.addCircle(x, z, 0.3, 6, SE.height(x, z)); });
    };
    for (i = 0; i < 4; i++) { var ag = SE.acacia(3 + i * 7); F.type('acacia' + i, { parts: [{ mat: prop, geos: ag.wood }, { mat: tree, geos: ag.leaf }], h: ag.h, lod: [4, 12], far: 170 }); }
    var trees = land.trees = [];
    for (n = 0; n < 1500 && trees.length < 170; n++) { x = (r() - 0.5) * 2100; z = (r() - 0.5) * 2100; if (T.plateau(x, z) > 0.3 || T.dune(x, z) > 0.6 || near(x, z, 1) || SE.normal(x, z).y < 0.95) continue; var b0 = Math.hypot(x - P.basin.x, z - P.basin.z); if (b0 < 150) continue; y0 = SE.ground(x, z); var sc = 0.9 + r() * 0.6; F.put('acacia' + trees.length % 4, x, y0, z, r() * 6.28, sc); SE.addCircle(x, z, 0.3 * sc, 5, y0); trees.push([x, y0, z, r()]); }
    F.scan('quiver1', prop, { gain: 1.45, surf: S.NONE, lod: [4, 13], far: 170 }); F.scan('quiver2', prop, { gain: 1.25, surf: S.NONE, lod: [4, 13], far: 170 }); F.scan('log', prop, { surf: S.NONE, lod: [5, 16], far: 90 });
    for (n = 0, i = 0; n < 3000 && i < 130; n++) { x = (r() - 0.5) * 2100; z = (r() - 0.5) * 2100; if (T.masks(x, z, 0)[0] < 0.35 || near(x, z, 0.9) || onRamp(x, z, 2) || SE.normal(x, z).y < 0.86) continue; k = r() < 0.62 ? 'quiver1' : 'quiver2'; var th2 = (k === 'quiver1' ? 3.4 : 2.3) + r() * 1.9; y0 = SE.height(x, z); F.put(k, x, y0 - 0.08, z, r() * 6.28, th2 / F.types[k].h); SE.addCircle(x, z, 0.28, th2, y0); i++; }
    for (n = 0, i = 0; n < 900 && i < 46; n++) { x = (r() - 0.5) * 2100; z = (r() - 0.5) * 2100; if (near(x, z, 1) || SE.normal(x, z).y < 0.95 || T.dune(x, z) > 0.7) continue; F.put('log', x, SE.height(x, z) - 0.12, z, r() * 6.28, 0.9 + r() * 0.8); i++; }

    /* ---- bushes and grass: thick by water, thin in the dune sea, almost nothing on the salt */
    for (i = 0; i < 4; i++) F.scan('thorn' + i, bush, { lod: [6, 20], far: 120 });
    for (i = 0; i < 5; i++) F.scan('rooibos' + i, bush, { lod: [7, 24], far: 130, shadow: false });
    F.scan('leafy', bush, { lod: [6, 18], far: 90, shadow: false }); for (i = 0; i < 4; i++) F.scan('tuft' + i, grass, { lod: [7, 22], far: 90, shadow: false });
    for (i = 0; i < 3; i++) { var tg = SE.tuft(40 + i); F.type('straw' + i, { parts: [{ mat: grass, geos: tg }], h: 0.9, lod: [16, 50], far: 150, shadow: false }); }
    function grow(x, z, wet) {
      var y = SE.height(x, z), u = r();
      if (wet) { if (SE.water(x, z)) return; if (u < 0.42) F.put('tuft' + Math.floor(r() * 4), x, y - 0.02, z, r() * 6.28, 2.6 + r() * 2.2); else if (u < 0.7) F.put('leafy', x, y - 0.03, z, r() * 6.28, 2 + r() * 2); else if (u < 0.88) F.put('straw' + Math.floor(r() * 3), x, y, z, r() * 6.28, 0.8 + r() * 0.9); else F.put('thorn' + Math.floor(r() * 4), x, y - 0.05, z, r() * 6.28, 0.7 + r() * 0.5); return; }
      if (u < 0.60) F.put('straw' + Math.floor(r() * 3), x, y, z, r() * 6.28, 0.45 + r() * 0.75); else if (u < 0.86) F.put('rooibos' + Math.floor(r() * 5), x, y - 0.04, z, r() * 6.28, 1.2 + r() * 1.6); else F.put('thorn' + Math.floor(r() * 4), x, y - 0.06, z, r() * 6.28, 0.65 + r() * 0.75);
    }
    for (n = 0, i = 0; n < 20000 && i < 2600; n++) {
      x = (r() - 0.5) * 2200; z = (r() - 0.5) * 2200; if (r() < T.amp(x, z) / 27 || Math.hypot(x - P.basin.x, z - P.basin.z) < 165 || T.plateau(x, z) > 0.5 && r() < 0.6 || near(x, z, 0.72)) continue;
      if (SE.normal(x, z).y < 0.9) continue; var g = r() < 0.4 ? 2 + Math.floor(r() * 6) : 1; for (j = 0; j < g; j++) { var gx = x + (r() - 0.5) * 7, gz = z + (r() - 0.5) * 7; grow(gx, gz); } i++;
    }
    land.plantGreen = function (blocked) { W.forEach(function (p) { if (p.well || p.basin) return; for (var i = 0; i < p.r * 26; i++) { var a = r() * 6.28, d = p.r - 2 + Math.pow(r(), 1.7) * 26, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (!blocked(x, z, 0.5)) grow(x, z, true); } }); };
    F.wild = false; return F;
  };
})();
