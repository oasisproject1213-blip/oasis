/* =====================================================================================
   PELAGIC FRONTIER · ships: life on the surface.
   - The Kestrel: your two-masted schooner. Sail with the wind (W/S trim, A/D helm), fire
     broadsides (left click / Space, the side you look at), carry the Wren on the stern davits
   - Traffic: trading schooners, the Saltmere Packet steamer, trawlers
   - The Drowned Crows: raider sloops out of Crow's Rest that hunt the Kestrel. Sunk raiders pay a
     bounty, leave floating cargo and drop a strongbox to the seabed for the Wren to fetch
   - Ports: Saltmere Haven, Gannet Rock jetty, Palmcrest Landing. Trade goods between them
   - The shipwright at the Haven (hull, sails, guns, hold) and the Atoll Cup regatta

   main.js calls: PF.buildShips(scene, api) -> sh with update(), interact(), marks(), hudInfo(),
   fire(side), takeHelm(), moor(), launchWren(), hoistWren(), journal().
   OC only on unique keys: sail-first, raider-1, raiders-10, raiders-25, trade-first, trade-500,
   regatta, regatta-gold, port-<id>, ship-<key>-<lv>, strongbox-first.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, PF = window.PF, S = PF.SITES, U = OASIS.util, X = K.xf, PI = Math.PI, V3 = THREE.Vector3;
  var tmp = new V3(), tmp2 = new V3(), C = new THREE.Color();
  function box(w, h, d) { return new THREE.BoxGeometry(w, h, d); }
  function cyl(rt, rb, h, seg) { return new THREE.CylinderGeometry(rt, rb, h, seg || 10); }
  function mergedMesh(items, op) {
    var groups = {}, g = new THREE.Group();
    items.forEach(function (it) { var k = it.emissive > 0 && it.m !== 'pane' ? 'glow' : (it.m || op.m || 'plain'); (groups[k] = groups[k] || []).push(it); });
    Object.keys(groups).forEach(function (k) {
      var pre = Object.assign({}, PF.PRE[k] || {}); if (pre.tri && op.local) pre.tri = Object.assign({}, pre.tri, { local: true, s: pre.tri.s * 1.4 });
      var o = Object.assign({ merged: true, roughness: 0.8 }, op, pre); delete o.m; delete o.local;
      var m = new THREE.Mesh(K.merge(groups[k]), PF.mat(o)); m.castShadow = k !== 'glow'; m.receiveShadow = true; g.add(m);
    });
    return g;
  }
  function glowSprite(color, size, op) { var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTex(), color: color, transparent: true, opacity: op == null ? 0.7 : op, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(size); return s; }

  /* ---------------------------------------------------------------- wind */
  PF.wind = { from: 0.8, spd: 7 };   // the world yaw the wind blows FROM; m/s
  var POINTS = [[0.62, 'IN IRONS'], [1.2, 'CLOSE-HAULED'], [1.95, 'BEAM REACH'], [2.6, 'BROAD REACH'], [9, 'RUNNING']];
  function windRel(yaw) { return Math.abs(PF.angDiff(yaw, PF.wind.from)); }
  function sailFactor(rel) {
    // forgiving on purpose: straight into the wind she still makes over a third of her speed, so nobody has to know how to tack
    if (rel < 0.4) return 0.44;
    if (rel < 1.3) return 0.44 + 0.56 * PF.ss(0.4, 1.3, rel);
    if (rel < 2.4) return 1 - 0.05 * PF.ss(1.3, 2.4, rel);
    return 0.95 - 0.15 * PF.ss(2.4, PI, rel);
  }
  function pointName(rel) { for (var i = 0; i < POINTS.length; i++) if (rel < POINTS[i][0]) return POINTS[i][1]; return 'RUNNING'; }
  var COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  function compassOf(yaw) { var a = ((-yaw + PI) % (2 * PI) + 2 * PI) % (2 * PI); return COMPASS[Math.round(a / (PI / 4)) % 8]; }

  /* ---------------------------------------------------------------- hull loft */
  /* a real hull: stations from stern (t=0) to stem (t=1), sections from port sheer through the keel to
     starboard sheer. Fuller bilges, a raked stem, a transom, sheer that springs up at the bow. */
  function hullParts(L, B, D, o) {
    var NI = 40, NJ = 20, hp = [], hc = [], dp = [], dc = [];
    function b(t) { return B / 2 * (t < 0.45 ? 0.8 + 0.2 * Math.sin(t / 0.45 * PI / 2) : Math.pow(Math.max(0, Math.cos((t - 0.45) / 0.55 * PI / 2)), 0.72)); }
    function sh(t) { return o.free + 0.9 * Math.pow(t, 2.4) + 0.22 * Math.pow(1 - t, 3); }
    function dk(t) { var d = D * (t < 0.8 ? 1 : 1 - Math.pow((t - 0.8) / 0.2, 1.3) * 0.8); return d * (0.78 + 0.22 * Math.min(1, t / 0.14)); }
    function pt(t, s) {
      var a = s * PI / 2, bb = b(t), top = sh(t), d = dk(t), x = bb * Math.sin(a), y = top - (top + d) * Math.pow(Math.cos(a), o.full || 0.5);
      return [x, y, (t - 0.5) * L + Math.pow(t, 5) * (o.rake || 1.6) * (y + d) / (top + d)];
    }
    function col(y, top) { return y < o.wl ? o.bottom : y < o.wl + 0.16 ? 0xeee8da : (y > top - 0.42 && y < top - 0.3) ? o.stripe : o.side; }
    function tri(arr, carr, a, b2, c, ca, cb, cc) { arr.push(a[0], a[1], a[2], b2[0], b2[1], b2[2], c[0], c[1], c[2]); [ca, cb, cc].forEach(function (h) { C.set(h); carr.push(C.r, C.g, C.b); }); }
    for (var i = 0; i < NI; i++) {
      var t0 = i / NI, t1 = (i + 1) / NI;
      for (var j = 0; j < NJ; j++) {
        var s0 = j / NJ * 2 - 1, s1 = (j + 1) / NJ * 2 - 1, A = pt(t0, s0), Bq = pt(t1, s0), Cq = pt(t1, s1), Dq = pt(t0, s1);
        var ca = col(A[1], sh(t0)), cb = col(Bq[1], sh(t1)), cc = col(Cq[1], sh(t1)), cd = col(Dq[1], sh(t0));
        tri(hp, hc, A, Cq, Bq, ca, cc, cb); tri(hp, hc, A, Dq, Cq, ca, cd, cc);
      }
      // deck, bulwark inner walls, cap rails
      var bw = o.bulw || 0.6, in0 = Math.max(0, b(t0) - 0.14), in1 = Math.max(0, b(t1) - 0.14), z0 = (t0 - 0.5) * L, z1 = (t1 - 0.5) * L, y0 = sh(t0), y1 = sh(t1);
      var DK = o.deck || 0xa89478, BW = o.inner || 0xe8e2d2, CAP = 0x6e5a48;
      tri(dp, dc, [-in0, y0 - bw, z0], [-in1, y1 - bw, z1], [in1, y1 - bw, z1], DK, DK, DK); tri(dp, dc, [-in0, y0 - bw, z0], [in1, y1 - bw, z1], [in0, y0 - bw, z0], DK, DK, DK);
      [1, -1].forEach(function (sd) {
        var a = [sd * in0, y0 - bw, z0], b2 = [sd * in1, y1 - bw, z1], c = [sd * in1, y1, z1], d = [sd * in0, y0, z0];
        if (sd > 0) { tri(dp, dc, a, b2, c, BW, BW, BW); tri(dp, dc, a, c, d, BW, BW, BW); } else { tri(dp, dc, a, c, b2, BW, BW, BW); tri(dp, dc, a, d, c, BW, BW, BW); }
        var oa = [sd * b(t0), y0, z0], ob = [sd * b(t1), y1, z1];
        if (sd > 0) { tri(dp, dc, d, c, ob, CAP, CAP, CAP); tri(dp, dc, d, ob, oa, CAP, CAP, CAP); } else { tri(dp, dc, d, ob, c, CAP, CAP, CAP); tri(dp, dc, d, oa, ob, CAP, CAP, CAP); }
      });
    }
    // transom
    var cy = (sh(0) - dk(0)) / 2;
    for (j = 0; j < NJ; j++) { var p0 = pt(0, j / NJ * 2 - 1), p1 = pt(0, (j + 1) / NJ * 2 - 1); tri(hp, hc, [0, cy, -L / 2], p1, p0, o.side, col(p1[1], sh(0)), col(p0[1], sh(0))); }
    function geo(p, c) { var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); var uv = new Float32Array(p.length / 3 * 2); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeVertexNormals(); return g; }
    return { hull: geo(hp, hc), deck: geo(dp, dc), b: b, sh: sh, dk: dk, deckY: function (t) { return sh(t) - (o.bulw || 0.6); } };
  }

  PF.hullParts = hullParts;

  /* ---------------------------------------------------------------- sails */
  function gaffSail(foot, luff, gaff, rise, color, seams) {
    var NU = 20, NV = 22, pos = [], cols = [], idx = [];
    for (var v = 0; v <= NV; v++) for (var u = 0; u <= NU; u++) {
      var fu = u / NU, fv = v / NV, bz = -foot * fu, tz = -gaff * fu, ty = luff + rise * fu;
      var z = bz + (tz - bz) * fv, y = ty * fv, x = Math.sin(fu * PI) * (0.35 + 0.65 * Math.sin(Math.min(1, fv * 1.1) * PI * 0.9)) * foot * 0.11;
      pos.push(x, y, z); C.set(color); C.offsetHSL(0, -0.02, (K.noise2(fu * 5 + foot, fv * 6) - 0.5) * 0.07 - 0.05 * Math.max(0, 1 - fv * 5) - (fu > 0.97 || fv > 0.985 ? 0.10 : 0)); cols.push(C.r, C.g, C.b);
    }
    for (v = 0; v < NV; v++) for (u = 0; u < NU; u++) { var a = v * (NU + 1) + u, b2 = a + 1, c = a + NU + 1, d = c + 1; idx.push(a, b2, d, a, d, c); }
    var g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.computeVertexNormals(); return g;
  }
  function jibSail(tack, head, clew, color) {
    var N = 10, pos = [], cols = [], idx = [];
    for (var v = 0; v <= N; v++) for (var u = 0; u <= N; u++) {
      var fv = v / N, fu = u / N, L = [tack[0] + (head[0] - tack[0]) * fv, tack[1] + (head[1] - tack[1]) * fv, tack[2] + (head[2] - tack[2]) * fv], R = [clew[0] + (head[0] - clew[0]) * fv, clew[1] + (head[1] - clew[1]) * fv, clew[2] + (head[2] - clew[2]) * fv];
      pos.push(L[0] + (R[0] - L[0]) * fu + Math.sin(fu * PI) * (1 - fv) * 0.7, L[1] + (R[1] - L[1]) * fu, L[2] + (R[2] - L[2]) * fu);
      C.set(color); if ((fv * 6) % 1 < 0.08) C.offsetHSL(0, 0, -0.07); cols.push(C.r, C.g, C.b);
    }
    for (v = 0; v < N; v++) for (u = 0; u < N; u++) { var a = v * (N + 1) + u, b2 = a + 1, c = a + N + 1, d = c + 1; idx.push(a, b2, d, a, d, c); }
    var g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.computeVertexNormals(); return g;
  }
  function figure(col, hat) {   // a sailor at the wheel
    return [{ geo: X(cyl(0.2, 0.24, 0.85, 10), 0, 1.05, 0), color: col }, { geo: X(cyl(0.11, 0.12, 0.8, 8), -0.12, 0.4, 0), color: 0x2a3040 }, { geo: X(cyl(0.11, 0.12, 0.8, 8), 0.12, 0.4, 0), color: 0x2a3040 },
      { geo: X(new THREE.SphereGeometry(0.16, 12, 10), 0, 1.66, 0), color: 0xd8a07a }, { geo: X(cyl(0.06, 0.07, 0.65, 6), -0.28, 1.1, 0.12, 0.5, 0, 0.2), color: col }, { geo: X(cyl(0.06, 0.07, 0.65, 6), 0.28, 1.1, 0.12, 0.5, 0, -0.2), color: col },
      { geo: X(hat ? cyl(0.1, 0.24, 0.12, 12) : new THREE.SphereGeometry(0.17, 10, 6, 0, PI * 2, 0, PI / 2), 0, hat ? 1.82 : 1.72, 0), color: hat || 0x3a3a3a }];
  }

  var TYPES = {
    kestrel: { L: 22, B: 5.6, D: 2.0, free: 1.3, side: 0x1d3a58, stripe: 0xd8b04a, bottom: 0x7a2a22, wl: 0.15, sail: 0xf2eadb, guns: 4, jib: true, sprit: 4.2, davits: true, hp: 100, crew: 0x2a5a8a, flag: 0x7fe8dc,
      masts: [{ z: 4.4, h: 15, foot: 7.4, luff: 9.2, gaff: 5.4, rise: 2.4 }, { z: -3.4, h: 17.5, foot: 9.4, luff: 10.8, gaff: 6.4, rise: 2.8 }] },
    trader: { L: 20, B: 5.4, D: 1.9, free: 1.25, side: 0x2e5a3e, stripe: 0xeae2c8, bottom: 0x6a3a2a, wl: 0.15, sail: 0xd8c29a, guns: 0, jib: true, sprit: 3.6, cargo: true, hp: 80, crew: 0x8a5a2a, flag: 0xe8c040,
      masts: [{ z: 4, h: 14, foot: 6.8, luff: 8.6, gaff: 5, rise: 2.2 }, { z: -3.2, h: 16, foot: 8.6, luff: 10, gaff: 6, rise: 2.6 }] },
    raider: { L: 16.5, B: 4.6, D: 1.7, free: 1.0, side: 0x1b1b20, stripe: 0x9a2a26, bottom: 0x2a2626, wl: 0.12, sail: 0x3e3438, guns: 3, jib: true, sprit: 3.6, hp: 90, crew: 0x5a1a1a, flag: 0x111111, crow: true,
      masts: [{ z: 0.8, h: 15.5, foot: 8.8, luff: 10.4, gaff: 6, rise: 2.8 }] },
    trawler: { L: 15, B: 5, D: 1.8, free: 1.5, side: 0xc4452c, stripe: 0xf0ece0, bottom: 0x2a2a2a, wl: 0.15, motor: true, hp: 70, crew: 0xe8c040, flag: 0x3a7ad8, masts: [] },
    packet: { L: 36, B: 8, D: 3, free: 2.4, side: 0x2a2e36, stripe: 0xd8d0c0, bottom: 0x8a2a22, wl: 0.2, motor: true, steamer: true, hp: 300, crew: 0x2a2a3a, flag: 0xe85a3a, bulw: 0.9, full: 0.35, rake: 2.4, masts: [] }
  };

  /* sailcloth: seams every panel, stitches beside them, three rows of reef points, light glowing through from behind */
  function canvas(panel, jib) {
    var f = function (body) { return body.replace('#include <color_fragment>', '{ float q = ' + (jib ? 'vPfL.y' : '-vPfL.z') + ' / ' + panel.toFixed(3) + ', w = fwidth(q) + 0.003, e = abs(fract(q) - 0.5); float seam = smoothstep(0.478 - w, 0.478, e), edge = smoothstep(0.455 - w, 0.455, e) - seam; diffuseColor.rgb *= 1.0 - 0.20 * seam - 0.07 * edge;' + (jib ? '' : ' for (int i = 1; i < 4; i++) { float y = float(i) * 0.95 + 0.25, wy = fwidth(vPfL.y); float band = 1.0 - smoothstep(0.05, 0.05 + wy, abs(vPfL.y - y)); vec2 pt = vec2((fract(-vPfL.z * 1.25) - 0.5) * 0.8, vPfL.y - y + 0.14); diffuseColor.rgb *= 1.0 - 0.10 * band - 0.45 * (1.0 - smoothstep(0.014, 0.03 + wy, abs(pt.x))) * step(abs(pt.y), 0.17); }') + ' }\n#include <color_fragment>'); };
    return PF.mat({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, leaf: 0.5, fragment: f, key: 'canvas' + (jib ? 'j' : panel.toFixed(2)), tri: { t: 'sail', s: 1.3, k: 0.9, local: true } });
  }
  function rope(a, b, r) { var A = new V3().fromArray(a), d = new V3().fromArray(b).sub(A), L = d.length(), g = new THREE.CylinderGeometry(r, r, L, 5, 1, true); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()))); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return g; }
  function makeShip(scene, type) {
    var T = TYPES[type], H = hullParts(T.L, T.B, T.D, T), g = new THREE.Group(), model = new THREE.Group(); g.add(model); scene.add(g);
    var steel = !!T.steamer;
    // hull paint is drawn per pixel so the waterline and the sheer stripe stay crisp lines
    function v3(h) { C.set(h); return 'vec3(' + C.r.toFixed(3) + ',' + C.g.toFixed(3) + ',' + C.b.toFixed(3) + ')'; }
    var paint = function (body) { return body.replace('#include <color_fragment>', '{ float ht = clamp(vPfL.z / ' + T.L.toFixed(2) + ' + 0.5, 0.0, 1.0), sy = ' + T.free.toFixed(2) + ' + 0.9 * pow(ht, 2.4) + 0.22 * pow(1.0 - ht, 3.0) - vPfL.y, w = fwidth(vPfL.y) + 0.004;\n vec3 hc = mix(' + v3(T.side) + ', ' + v3(T.stripe) + ', smoothstep(0.26 - w, 0.26 + w, sy) * (1.0 - smoothstep(0.42 - w, 0.42 + w, sy)));\n hc = mix(' + v3(0xeee8da) + ', hc, smoothstep(' + (T.wl + 0.16).toFixed(2) + ' - w, ' + (T.wl + 0.16).toFixed(2) + ' + w, vPfL.y)); hc = mix(' + v3(T.bottom) + ', hc, smoothstep(' + T.wl.toFixed(2) + ' - w, ' + T.wl.toFixed(2) + ' + w, vPfL.y)); diffuseColor.rgb = hc; }'); };
    var hull = new THREE.Mesh(H.hull, PF.mat({ vertexColors: true, fragment: paint, key: 'hull' + type, roughness: steel ? 0.45 : 0.55, metalness: steel ? 0.3 : 0, env: 1.3, tri: { t: steel ? 'panel' : 'board', s: steel ? 1.6 : 2.2, k: steel ? 0.45 : 0.7, local: true } }));
    hull.castShadow = true; hull.receiveShadow = true; model.add(hull);
    var dk = new THREE.Mesh(H.deck, PF.mat({ vertexColors: true, roughness: 0.75, tri: { t: steel ? 'panel' : 'wood', s: 1.1, k: 0.9, local: true } })); dk.receiveShadow = true; dk.castShadow = true; model.add(dk);
    var it = [], L = T.L, dY = function (z) { return H.deckY(z / L + 0.5); }, bAt = function (z) { return H.b(z / L + 0.5); };
    var crew = [];
    // masts, bowsprit, rigging points
    var rig = [], sails = [];
    T.masts.forEach(function (m, k) {
      var y0 = dY(m.z);
      it.push({ geo: X(cyl(0.11, 0.2, m.h, 10), 0, y0 + m.h / 2, m.z), color: 0x9a8464, m: 'wood' });
      it.push({ geo: X(cyl(0.24, 0.24, 0.3, 10), 0, y0 + m.h * 0.8, m.z), color: 0x2a2a2a });
      it.push({ geo: X(new THREE.SphereGeometry(0.16, 8, 6), 0, y0 + m.h + 0.1, m.z), color: 0x6e5a48 });
      // the sail hangs on a pivot at the mast so the boom swings to leeward
      var piv = new THREE.Group(); piv.position.set(0, y0 + 1.3, m.z); model.add(piv);
      var sg = gaffSail(m.foot, m.luff, m.gaff, m.rise, T.sail, 6), sm = new THREE.Mesh(sg, canvas(m.foot / 6, 0));
      sm.castShadow = true; piv.add(sm);
      var spars = K.merge([{ geo: X(cyl(0.09, 0.11, m.foot + 0.4, 8).rotateX(PI / 2), 0, -0.05, -m.foot / 2), color: 0x9a8464 },
        { geo: (function () { var gg = cyl(0.07, 0.09, Math.hypot(m.gaff, m.rise) + 0.3, 8); gg.rotateX(PI / 2 - Math.atan2(m.rise, m.gaff)); gg.translate(0, m.luff + m.rise / 2, -m.gaff / 2); return gg; })(), color: 0x9a8464 }]);
      var spm = new THREE.Mesh(spars, PF.mat({ merged: true, roughness: 0.7, tri: { t: 'wood', s: 3, k: 0.8, local: true } })); spm.castShadow = true; piv.add(spm);
      sails.push({ piv: piv, mesh: sm, foot: m.foot });
      // shrouds
      [-1, 1].forEach(function (sd) { for (var q = -1; q <= 1; q++) rig.push(0, y0 + m.h * 0.8, m.z, sd * (bAt(m.z + q * 0.9) - 0.05), dY(m.z + q * 0.9) + (T.bulw || 0.6), m.z + q * 0.9); });
      if (k > 0) rig.push(0, y0 + m.h, m.z, 0, dY(T.masts[k - 1].z) + T.masts[k - 1].h * 0.8, T.masts[k - 1].z);
    });
    if (T.jib) {
      var fm = T.masts[0], bz = L / 2 + T.sprit, by = dY(L / 2 - 0.5) + 0.4;
      it.push({ geo: X(cyl(0.07, 0.13, T.sprit + 1.5, 8).rotateX(PI / 2 - 0.12), 0, by, L / 2 + T.sprit / 2 - 0.6), color: 0x9a8464, m: 'wood' });
      var head = [0, dY(fm.z) + fm.h * 0.86, fm.z], jg = jibSail([0, by + 0.5, bz - 0.2], head, [0, dY(fm.z) + 2.6, fm.z + 1.6], T.sail);
      var jm = new THREE.Mesh(jg, canvas(1.1, 1)); jm.castShadow = true; model.add(jm);
      sails.push({ jib: jm });
      rig.push(0, by + 0.3, bz, head[0], head[1], head[2]);
      rig.push(0, by, bz, 0, -0.6, L / 2 + 0.3);
    }
    for (var ri = 0; ri < rig.length; ri += 6) it.push({ geo: rope(rig.slice(ri, ri + 3), rig.slice(ri + 3, ri + 6), 0.026), color: 0x4a3d30 });
    // ratlines to climb, deadeyes along the rail
    T.masts.forEach(function (m) { var y0 = dY(m.z); [-1, 1].forEach(function (sd) { var P = [-1, 0, 1].map(function (q) { return [sd * (bAt(m.z + q * 0.9) - 0.05), dY(m.z + q * 0.9) + (T.bulw || 0.6), m.z + q * 0.9]; }), Tp = [0, y0 + m.h * 0.8, m.z]; for (var y = 0.05; y < 0.9; y += 0.034) { var at = function (p) { return [p[0] + (Tp[0] - p[0]) * y, p[1] + (Tp[1] - p[1]) * y, p[2] + (Tp[2] - p[2]) * y]; }; it.push({ geo: rope(at(P[0]), at(P[2]), 0.014), color: 0x5a4c3c }); } P.forEach(function (p) { it.push({ geo: X(cyl(0.085, 0.085, 0.07, 12).rotateZ(PI / 2), p[0] * 0.995, p[1] + 0.12, p[2]), color: 0x4a3a2c, m: 'wood' }, { geo: X(cyl(0.085, 0.085, 0.07, 12).rotateZ(PI / 2), p[0] * 0.97, p[1] + 0.42, p[2]), color: 0x4a3a2c, m: 'wood' }); }); }); });
    // deck furniture
    var sz = -L / 2 + 2.2, wy = dY(sz);
    if (!T.motor) {
      var cz = T.masts.length > 1 ? (T.masts[0].z + T.masts[1].z) / 2 : -2.6;
      var cw = T.B * 0.42, cy = dY(cz); it.push({ geo: X(box(cw, 1.0, 3.2), 0, cy + 0.5, cz), color: 0xe4dece, m: 'board' }); it.push({ geo: X(box(cw + 0.12, 0.1, 3.32), 0, cy + 0.05, cz), color: 0x6e5a48, m: 'wood' });
      it.push({ geo: X(box(cw + 0.34, 0.12, 3.6), 0, cy + 1.07, cz), color: 0x7a6650, m: 'wood' }); [-1, 1].forEach(function (sd) { it.push({ geo: X(cyl(0.028, 0.028, 3.2, 6).rotateX(PI / 2), sd * (cw / 2 + 0.06), cy + 1.27, cz), color: 0x9a8464, m: 'wood' }); for (var hq = -1; hq < 2; hq++) it.push({ geo: X(cyl(0.02, 0.02, 0.14, 6), sd * (cw / 2 + 0.06), cy + 1.2, cz + hq * 1.4), color: 0xb89a5a, m: 'metal' }); });
      for (var wq = 0; wq < 3; wq++) [-1, 1].forEach(function (sd) { it.push({ geo: X(new THREE.TorusGeometry(0.17, 0.028, 8, 20).rotateY(PI / 2), sd * (cw / 2 + 0.015), cy + 0.62, cz - 1 + wq), color: 0xc09a4a, m: 'metal' }); it.push({ geo: X(cyl(0.16, 0.16, 0.02, 18).rotateZ(PI / 2), sd * (cw / 2 + 0.012), cy + 0.62, cz - 1 + wq), color: 0x1a2a34, m: 'pane', emissive: 1 }); });
      it.push({ geo: X(box(0.8, 0.95, 0.06), 0, cy + 0.5, cz - 1.62), color: 0x6e5a48, m: 'board' }, { geo: X(box(0.86, 0.08, 1.0), 0, cy + 1.17, cz - 1.1), color: 0x6e5a48, m: 'wood' });
      [-1, 1].forEach(function (sd) { it.push({ geo: X(box(0.62, 0.05, 0.95), sd * 0.26, cy + 1.3, cz + 0.6, 0, 0, sd * -0.5), color: 0x24343c, m: 'pane', emissive: 1 }); for (var g9 = 0; g9 < 4; g9++) it.push({ geo: X(box(0.6, 0.03, 0.03), sd * 0.26, cy + 1.335, cz + 0.2 + g9 * 0.27, 0, 0, sd * -0.5), color: 0xb89a5a, m: 'metal' }); });
      var hz = T.masts.length > 1 ? T.masts[0].z + 2.2 : 3.4, hy = dY(hz); it.push({ geo: X(box(1.5, 0.3, 1.5), 0, hy + 0.15, hz), color: 0x6e5a48, m: 'wood' }, { geo: X(box(1.26, 0.02, 1.26), 0, hy + 0.301, hz), color: 0x14110e }); for (var gq = 0; gq < 8; gq++) it.push({ geo: X(box(1.3, 0.035, 0.045), 0, hy + 0.32, hz - 0.58 + gq * 0.165), color: 0x8a745a, m: 'wood' }, { geo: X(box(0.045, 0.035, 1.3), -0.58 + gq * 0.165, hy + 0.33, hz), color: 0x8a745a, m: 'wood' });
      // capstan, coils of rope on the pins, an anchor at the cathead, fenders
      var az = L * 0.36; it.push({ geo: X(cyl(0.2, 0.3, 0.6, 16), 0, dY(az) + 0.3, az), color: 0x6e5a48, m: 'wood' }, { geo: X(cyl(0.32, 0.32, 0.12, 16), 0, dY(az) + 0.65, az), color: 0x8a745a, m: 'wood' });
      T.masts.forEach(function (m) { [-1, 1].forEach(function (sd) { for (var c9 = 0; c9 < 3; c9++) it.push({ geo: X(new THREE.TorusGeometry(0.17 - c9 * 0.02, 0.035, 6, 16).rotateX(PI / 2), sd * 0.55, dY(m.z) + 0.04 + c9 * 0.055, m.z + 0.5), color: 0xb8a684, m: 'sail' }); }); });
      [-1, 1].forEach(function (sd) { var bz2 = L * 0.40, bx2 = sd * (bAt(bz2) + 0.12), by2 = H.sh(bz2 / L + 0.5) - 0.2; it.push({ geo: X(cyl(0.045, 0.045, 1.2, 8), bx2, by2 - 0.35, bz2), color: 0x34373a, m: 'rust' }, { geo: X(new THREE.TorusGeometry(0.42, 0.05, 8, 16, PI).rotateZ(PI).rotateY(PI / 2), bx2, by2 - 0.52, bz2), color: 0x34373a, m: 'rust' }, { geo: X(cyl(0.035, 0.035, 0.8, 8).rotateX(PI / 2), bx2, by2 + 0.12, bz2), color: 0x6e5a48, m: 'wood' }); });
      if (type === 'kestrel') [['lifebuoy', 0, cy + 0.02, cz + 1.68, 0], ['barrel', 1.0, dY(-0.2), -0.2, 0], ['bucket', -1.2, dY(1.2), 1.2, 1], ['lantern', 0.7, cy + 1.13, cz - 1.3, 0]].forEach(function (q) { var e = PF.Props.mesh(q[0], { level: 1 }); e.position.set(q[1], q[2] + 0.15 * 0, q[3]); e.rotation.y = q[4]; model.add(e); });
      // the wheel
      it.push({ geo: X(cyl(0.12, 0.16, 1.0, 8), 0, wy + 0.5, sz + 0.6), color: 0x6e5a48, m: 'wood' });
      it.push({ geo: X(new THREE.TorusGeometry(0.55, 0.05, 6, 18), 0, wy + 1.05, sz + 0.82), color: 0x7c6450, m: 'wood' });
      for (var sp = 0; sp < 8; sp++) it.push({ geo: X(cyl(0.025, 0.025, 1.4, 4), 0, wy + 1.05, sz + 0.82, 0, 0, sp * PI / 8), color: 0x7c6450 });
      crew.push({ kind: type === 'raider' ? 'raider' : type === 'trader' ? 'fisher' : 'sailor', at: [0, wy, sz + 0.02], ry: 0, clip: 'driving' }, { kind: type === 'raider' ? 'raider' : 'docker', at: [T.B * 0.2, dY(L * 0.28), L * 0.28], ry: 0.7, clip: 'idle-foldarms' });
    } else {
      // wheelhouse (+ steamer superstructure)
      var whz = T.steamer ? -L / 2 + 8 : -L / 2 + 5.4, whw = T.B * 0.66;
      // a band of windows: dark frame, panes that glow at night, white posts between them
      function band(w, y, z, ln, n) { it.push({ geo: X(box(w + 0.03, 0.86, ln + 0.03), 0, y, z), color: 0x2a3034, m: 'metal' }); it.push({ geo: X(box(w + 0.06, 0.74, ln - 0.2), 0, y, z), color: 0xffffff, m: 'pane' }); it.push({ geo: X(box(w - 0.2, 0.74, ln + 0.06), 0, y, z), color: 0xffffff, m: 'pane' }); for (var q = 0; q <= n; q++) [-1, 1].forEach(function (sd) { it.push({ geo: X(box(0.09, 0.9, 0.05), (q / n - 0.5) * w, y, z + sd * (ln / 2 + 0.03)), color: 0xf0ece2, m: 'paint' }); }); for (q = 0; q <= 3; q++) [-1, 1].forEach(function (sd) { it.push({ geo: X(box(0.05, 0.9, 0.09), sd * (w / 2 + 0.03), y, z + (q / 3 - 0.5) * ln), color: 0xf0ece2, m: 'paint' }); }); }
      function rail(w, y, z, ln) { [0.45, 0.85].forEach(function (ry) { [-1, 1].forEach(function (sd) { it.push({ geo: X(cyl(0.025, 0.025, ln, 6).rotateX(PI / 2), sd * w / 2, y + ry, z), color: 0xe8e4da }); it.push({ geo: X(cyl(0.025, 0.025, w, 6).rotateZ(PI / 2), 0, y + ry, z + sd * ln / 2), color: 0xe8e4da }); }); }); var np = Math.round(ln / 1.2); for (var q = 0; q <= np; q++) [-1, 1].forEach(function (sd) { it.push({ geo: X(cyl(0.03, 0.03, 0.9, 6), sd * w / 2, y + 0.45, z + (q / np - 0.5) * ln), color: 0xe8e4da }); }); }
      if (!T.steamer) { it.push({ geo: X(box(whw, 2.2, 3.2), 0, dY(whz) + 1.1, whz), color: 0xf0ece0, m: 'paint' }); band(whw, dY(whz) + 1.55, whz, 3.2, 4); it.push({ geo: X(box(whw + 0.4, 0.14, 3.8), 0, dY(whz) + 2.27, whz), color: 0x5a3a30, m: 'metal' }); it.push({ geo: X(cyl(0.05, 0.05, 1.5, 6), 0, dY(whz) + 3, whz - 0.9), color: 0xe8e4da }); }
      if (T.steamer) {
        var wi, Y = dY(whz), W1 = T.B * 0.8, z1 = whz - 3.4;
        it.push({ geo: X(box(W1, 2.6, 11), 0, Y + 1.3, z1), color: 0xeeeae0, m: 'paint' }, { geo: X(box(W1 + 1.1, 0.14, 12), 0, Y + 2.66, z1), color: 0x9a8a70, m: 'board' });
        it.push({ geo: X(box(W1 * 0.78, 2.3, 7.4), 0, Y + 3.9, z1 + 0.9), color: 0xf2eee4, m: 'paint' }, { geo: X(box(W1 * 0.78 + 0.9, 0.12, 8.2), 0, Y + 5.1, z1 + 0.9), color: 0x9a8a70, m: 'board' });
        it.push({ geo: X(box(W1 * 0.7, 2.2, 3), 0, Y + 6.2, z1 + 3), color: 0x7a4a30, m: 'board' }, { geo: X(box(W1 * 0.7 + 0.7, 0.14, 3.8), 0, Y + 7.36, z1 + 3), color: 0xf2eee4, m: 'paint' });
        band(W1 * 0.7, Y + 6.6, z1 + 3, 3, 7); rail(W1 + 0.9, Y + 2.7, z1, 11.8); rail(W1 * 0.78 + 0.7, Y + 5.14, z1 + 0.9, 8);
        for (wi = 0; wi < 8; wi++) [-1, 1].forEach(function (sd) { it.push({ geo: X(new THREE.TorusGeometry(0.27, 0.055, 8, 18).rotateY(PI / 2), sd * (W1 / 2 + 0.01), Y + 1.55, z1 - 4.4 + wi * 1.24), color: 0xb89a58, m: 'metal' }, { geo: X(cyl(0.25, 0.25, 0.04, 16).rotateZ(PI / 2), sd * (W1 / 2 + 0.01), Y + 1.55, z1 - 4.4 + wi * 1.24), color: 0xffffff, m: 'pane' }); if (wi < 5) it.push({ geo: X(box(0.05, 0.75, 0.7), sd * (W1 * 0.39 + 0.02), Y + 4.15, z1 - 1.7 + wi * 1.25), color: 0xffffff, m: 'pane' }, { geo: X(box(0.03, 0.9, 0.86), sd * (W1 * 0.39 + 0.01), Y + 4.15, z1 - 1.7 + wi * 1.25), color: 0x5a3a28, m: 'plain' }); });
        // boats on their davits, cowl vents, a row of lifebuoys
        [-1, 1].forEach(function (sd) {
          var bg = new THREE.SphereGeometry(1, 16, 9, 0, PI * 2, PI / 2, PI / 2); bg.scale(0.62, 0.62, 2.1); it.push({ geo: X(bg, sd * (W1 / 2 + 0.1), Y + 4.0, z1 - 2.4), color: 0xf0ece2, m: 'paint' }, { geo: X(new THREE.SphereGeometry(1, 16, 8, 0, PI * 2, 0, PI / 2).scale(0.63, 0.22, 2.12), sd * (W1 / 2 + 0.1), Y + 4.0, z1 - 2.4), color: 0xc86a34, m: 'sail' });
          [-1.3, 1.3].forEach(function (dz) { it.push({ geo: X(cyl(0.05, 0.06, 2.1, 7), sd * (W1 / 2 - 0.55), Y + 3.7, z1 - 2.4 + dz), color: 0xe8e4da }, { geo: X(cyl(0.05, 0.05, 1.0, 7).rotateZ(PI / 2), sd * (W1 / 2 - 0.1), Y + 4.75, z1 - 2.4 + dz), color: 0xe8e4da }, { geo: X(cyl(0.015, 0.015, 0.8, 5), sd * (W1 / 2 + 0.1), Y + 4.4, z1 - 2.4 + dz), color: 0x9a8a6a }); });
          it.push({ geo: X(cyl(0.22, 0.26, 1.5, 12), sd * 1.5, Y + 5.8, z1 - 1.2), color: 0xf0ece2, m: 'paint' }, { geo: X(new THREE.SphereGeometry(0.42, 14, 10, 0, PI * 2, 0, PI * 0.55).rotateX(PI / 2 - 0.2), sd * 1.5, Y + 6.6, z1 - 1.1), color: 0xc84a34, m: 'paint' });
        });
        it.push({ geo: X(cyl(1.05, 1.2, 5.6, 16), 0, dY(whz) + 7.4, whz - 5.6), color: 0x2a2a2a, m: 'metal' });
        it.push({ geo: X(cyl(1.08, 1.08, 1.2, 16), 0, dY(whz) + 8.6, whz - 5.6), color: 0xc84a34, m: 'paint' });
        it.push({ geo: X(cyl(1.08, 1.08, 0.3, 16), 0, dY(whz) + 9.7, whz - 5.6), color: 0x1a1a1a });
        for (var cg = 0; cg < 6; cg++) it.push({ geo: X(box(2.4, 2.4, 5.6), (cg % 2 ? 1.3 : -1.3), dY(4 + Math.floor(cg / 2) * 6) + 1.2 + (cg === 2 ? 2.4 : 0), 1 + Math.floor(cg / 2) * 6), color: [0xa8482e, 0x3a6684, 0x68803e, 0xc09848, 0x7e4254, 0x44706e][cg], m: 'corr' });
        [6, -2].forEach(function (mz) { it.push({ geo: X(cyl(0.18, 0.26, 9, 10), 0, dY(mz) + 4.5, mz), color: 0x3a3a3a, m: 'metal' }); it.push({ geo: X(cyl(0.08, 0.1, 7, 8).rotateX(-1.0), 0, dY(mz) + 4.6, mz + 2.9), color: 0x3a3a3a }); });
      } else {
        // trawler: A-frame, net drum, mast with work lights
        it.push({ geo: X(cyl(0.12, 0.14, 4.2, 8), -1.6, dY(-L / 2 + 1) + 2, -L / 2 + 1, 0, 0, 0.25), color: 0xe8a030, m: 'metal' });
        it.push({ geo: X(cyl(0.12, 0.14, 4.2, 8), 1.6, dY(-L / 2 + 1) + 2, -L / 2 + 1, 0, 0, -0.25), color: 0xe8a030, m: 'metal' });
        it.push({ geo: X(cyl(0.1, 0.1, 3.4, 8).rotateZ(PI / 2), 0, dY(-L / 2 + 1) + 4, -L / 2 + 1), color: 0xe8a030, m: 'metal' });
        it.push({ geo: X(cyl(0.7, 0.7, 2.6, 16).rotateZ(PI / 2), 0, dY(-L / 2 + 3.2) + 0.8, -L / 2 + 3.2), color: 0x3a6a4a });
        it.push({ geo: X(cyl(0.08, 0.12, 6, 8), 0, dY(whz + 3) + 3, whz + 3), color: 0xf0ece0, m: 'metal' });
        it.push({ geo: X(box(0.5, 0.2, 0.3), 0, dY(whz + 3) + 5.6, whz + 3.2), color: 0xfff0c0, emissive: 2 });
      }
      crew.push({ kind: 'fisher', at: [0.9, dY(whz + 3.4), whz + 3.2], ry: 0.4, clip: 'idle-subtle' });
    }
    // cargo on deck
if (T.cargo) [['crate', -0.7, 0, 6.3, 0.1], ['crate2', 0.65, 0, 6.5, -0.2], ['crate', -0.6, 0.5, 6.35, 0.4], ['barrel', 0.1, 0, 7.6, 0], ['keg', -1.0, 0, 7.5, 1], ['tub', 1.1, 0, 7.4, 0.3]].forEach(function (q) { var e = PF.Props.mesh(q[0], { level: 1 }); e.position.set(q[1], dY(q[3]) + q[2], q[3]); e.rotation.y = q[4]; model.add(e); });
    // cannons
    var guns = [];
    if (T.guns) [-1, 1].forEach(function (sd) {
      for (var q = 0; q < T.guns; q++) {
        var gz = (T.masts.length > 1 ? 0.4 : -2.8) + (q - (T.guns - 1) / 2) * 2.3, gx = sd * (bAt(gz) - 0.75), gy = dY(gz) + 0.32;
        var gm = PF.Props.mesh('cannon', { level: 1, s: 0.78 }); gm.position.set(gx - sd * 0.15, dY(gz) + 0.02, gz); gm.rotation.y = sd * PI / 2; model.add(gm);
        guns.push({ side: sd, x: gx + sd * 1.1, y: gy + 0.1, z: gz });
      }
    });
    // davits for the Wren
    if (T.davits) [-1, 1].forEach(function (sd) {
      var dg = new THREE.TorusGeometry(1.4, 0.07, 6, 12, PI / 2); dg.rotateY(PI / 2);
      it.push({ geo: X(dg, sd * 1.4, dY(-L / 2 + 0.6) + 0.4, -L / 2 + 0.6 + 1.4, 0, 0, 0), color: 0xb0b0b0, m: 'metal' });
    });
    // lanterns + flag
    it.push({ geo: X(new THREE.SphereGeometry(0.16, 10, 8), 0, dY(-L / 2) + (T.bulw || 0.6) + 0.9, -L / 2 + 0.3), color: 0xffc46a, emissive: 3 });
    it.push({ geo: X(cyl(0.03, 0.03, 0.9, 5), 0, dY(-L / 2) + (T.bulw || 0.6) + 0.45, -L / 2 + 0.3), color: 0x2a2a2a });
    model.add(mergedMesh(it.filter(function (q) { return q.geo; }), { roughness: 0.8, glow: 2.5, local: true }));
    var topM = T.masts.length ? T.masts[T.masts.length - 1] : { z: T.steamer ? -L / 2 + 8 : -L / 2 + 5.4, h: T.steamer ? 9 : 6 };
    var flagG = new THREE.PlaneGeometry(1.6, 1.0, 6, 2); flagG.translate(-0.8, 0, 0);
    var fp = flagG.attributes.position, fc = []; for (var f = 0; f < fp.count; f++) { C.set(T.flag); if (T.crow && Math.hypot(fp.getX(f) + 0.8, fp.getY(f)) < 0.3) C.set(0xb02a26); fc.push(C.r, C.g, C.b); } flagG.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
    var flag = new THREE.Mesh(flagG, PF.mat({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, leaf: 0.5, tri: { t: 'sail', s: 0.8, k: 0.9, local: true } })); flag.position.set(0, dY(topM.z) + topM.h + 0.2, topM.z); model.add(flag);
    var ship = { type: type, T: T, g: g, model: model, pos: g.position, yaw: 0, speed: 0, trim: 0, rudder: 0, hp: T.hp, maxHp: T.hp, roll: 0, pitch: 0, sails: sails, guns: guns, flag: flag, reload: [0, 0], alive: true, sink: 0, H: H, L: L, B: T.B, heel: 0, ph: Math.random() * 6 };
    crew.forEach(function (q) { PF.post(Object.assign(q, { parent: model, when: function () { return g.visible && ship.alive && ship.sink < 0.5 && (!q.when2 || q.when2()); } })); });
    return ship;
  }

  /* pose on the swell, heel with the wind, swing the booms */
  function poseShip(s, dt, t) {
    var fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), rx = Math.cos(s.yaw), rz = -Math.sin(s.yaw), hl = s.L * 0.4, hb = s.B * 0.45;
    var hf = PF.waveH(s.pos.x + fx * hl, s.pos.z + fz * hl, t), ha = PF.waveH(s.pos.x - fx * hl, s.pos.z - fz * hl, t), hr = PF.waveH(s.pos.x + rx * hb, s.pos.z + rz * hb, t), hL = PF.waveH(s.pos.x - rx * hb, s.pos.z - rz * hb, t);
    var y = (hf + ha + hr + hL) * 0.25 - s.sink * 1.0;
    s.pos.y = K.damp(s.pos.y, y, 4, dt);
    var pitch = Math.atan2(ha - hf, hl * 2) * 0.8, rel = windRel(s.yaw), lee = PF.angDiff(s.yaw, PF.wind.from) > 0 ? 1 : -1;
    var heelW = s.T.motor ? 0 : s.trim * Math.sin(Math.min(rel, PI - 0.4)) * 0.11 * PF.wind.spd / 7;
    var roll = Math.atan2(hL - hr, hb * 2) * 0.7 + heelW * lee + s.rudder * s.speed * 0.006 + s.sink * 0.06;
    s.pitch = K.damp(s.pitch, pitch, 3, dt); s.roll = K.damp(s.roll, roll, 2, dt);
    s.g.rotation.set(s.pitch + Math.sin(t * 0.7 + s.ph) * 0.006, s.yaw, s.roll, 'YXZ');
    // booms to leeward; billow follows trim and the wind
    var swing = Math.max(0.12, (PI - rel) * 0.5) * lee * -1, fill = s.trim * Math.max(0.25, sailFactor(rel));
    s.sails.forEach(function (sl) {
      if (sl.jib) { sl.jib.scale.x = (0.25 + fill) * -lee; return; }
      sl.piv.rotation.y = K.damp(sl.piv.rotation.y, swing * Math.max(0.35, s.trim), 1.5, dt);
      sl.mesh.scale.x = K.damp(sl.mesh.scale.x, (0.2 + fill * 0.9) * -lee + Math.sin(t * 3 + s.ph) * 0.03 * (1 - s.trim), 3, dt);
      sl.piv.scale.y = K.damp(sl.piv.scale.y, 0.35 + 0.65 * Math.min(1, s.trim * 2 + 0.05), 2, dt);   // reefed when trim is low
    });
    s.flag.rotation.y = K.lerpAngle(s.flag.rotation.y, PF.angDiff(PF.wind.from + PI, s.yaw) + PI / 2 + Math.sin(t * 6 + s.ph) * 0.15, 0.2);
  }

  /* ---------------------------------------------------------------- the frontier's surface */
  PF.buildShips = function (scene, api) {
    var sh = {}, save = api.save, hud = api.hud;
    save.ship = save.ship || {}; var SV = save.ship;
    SV.up = SV.up || {}; SV.hold = SV.hold || {}; SV.cost = SV.cost || {}; SV.raiders = SV.raiders || 0; SV.profit = SV.profit || 0; SV.ports = SV.ports || {};
    var D = PF.HAVEN_DOCK, MOOR = { x: D.x - 6, z: D.z + 9, yaw: PI / 2 };
    var UPG = [
      { key: 'hull', name: 'Oak hull planking', levels: [100, 160, 240], cost: [0, 70, 160], unit: 'hull' },
      { key: 'sails', name: 'New sail cloth', levels: [1, 1.15, 1.3], cost: [0, 60, 140], unit: '× speed' },
      { key: 'guns', name: 'Gun deck', levels: [2, 3, 4], cost: [0, 80, 170], unit: 'guns a side' },
      { key: 'hold', name: 'Bigger hold', levels: [4, 6, 8], cost: [0, 40, 100], unit: 'cargo lots' }
    ];
    function lv(k) { return SV.up[k] || 0; }
    function st(k) { var u = UPG.filter(function (x) { return x.key === k; })[0]; return u.levels[lv(k)]; }

    /* ---- ports: Haven dock, Gannet jetty, Palmcrest Landing (jetties built here) */
    function clearing(x, z, r) { (PF.bare = PF.bare || []).push({ x: x, z: z, r: r }); (PF.shoreClear = PF.shoreClear || []).push({ x: x, z: z, r: r }); }
    function jetty(from, dir, name, col) {
      // walk from land toward the sea until it's deep enough, build a pier along that line
      var x = from.x, z = from.z, shore = null, end = null;
      for (var k = 0; k < 400; k++) { var h = PF.height(x, z); if (!shore && h < 0.8) shore = { x: x, z: z }; if (shore && h < -3.2) { end = { x: x, z: z }; break; } x += dir.x; z += dir.z; }
      if (!shore || !end) return null;
      var len = Math.hypot(end.x - shore.x, end.z - shore.z) + 6, yaw = Math.atan2(dir.x, dir.z), mx = (shore.x + end.x) / 2 + dir.x * 3, mz = (shore.z + end.z) / 2 + dir.z * 3, y = 1.9, it = [];
      var c = Math.cos(yaw), s = Math.sin(yaw);
      it.push({ geo: X(box(3, 0.3, len), mx, y, mz, 0, yaw, 0), color: 0x8c7a66, m: 'wood' });
      for (var p = 0; p < len; p += 3) { var px = shore.x + dir.x * p, pz = shore.z + dir.z * p; [-1, 1].forEach(function (sd) { var qx = px + c * sd * 1.4, qz = pz - s * sd * 1.4, gh = PF.height(qx, qz); it.push({ geo: X(cyl(0.16, 0.2, y - gh + 0.4, 6), qx, (y + gh) / 2, qz), color: 0x6a5c50, m: 'wood' }); }); }
      var ex = end.x + dir.x * 3, ez = end.z + dir.z * 3;
      it.push({ geo: X(box(7, 0.3, 6), ex, y, ez, 0, yaw, 0), color: 0x8c7a66, m: 'wood' });
      it.push({ geo: X(cyl(0.07, 0.09, 2.6, 6), ex + c * 3, y + 1.3, ez - s * 3), color: 0x2a2a2a, m: 'metal' }); it.push({ geo: X(new THREE.SphereGeometry(0.2, 8, 6), ex + c * 3, y + 2.7, ez - s * 3), color: 0xffbf6a, emissive: 3 });
      [['crate', -2.4, 1.6, 0], ['crate2', -2.5, 0.5, 0], ['crate', -2.4, 1.5, 0.5], ['barrel', -1.3, 2.2, 0], ['keg', -2.6, -0.9, 0], ['tub', -1.5, 1.2, 0], ['basket', -2.3, -1.9, 0], ['bucket', 2.4, -2.1, 0]].forEach(function (q, i) { (PF.loose = PF.loose || []).push({ n: q[0], x: ex + c * q[1] + dir.x * q[2], y: y + 0.15 + q[3], z: ez - s * q[1] + dir.z * q[2], ry: yaw + (i * 1.7) % 1 - 0.5, s: 1 }); });
      for (var pk = 0; pk < len; pk += 0.34) it.push({ geo: X(box(3.02, 0.02, 0.03), shore.x + dir.x * pk, y + 0.155, shore.z + dir.z * pk, 0, yaw, 0), color: 0x4a4038, m: 'wood' }); for (pk = -2.9; pk < 3; pk += 0.34) it.push({ geo: X(box(7.02, 0.02, 0.03), ex + dir.x * pk, y + 0.155, ez + dir.z * pk, 0, yaw, 0), color: 0x4a4038, m: 'wood' });
      // a little harbour shack at the landward end
      var hx = shore.x - dir.x * 6, hz = shore.z - dir.z * 6, hy = PF.height(hx, hz);
      if (!/Gannet/.test(name)) {   // steps go up from the jetty at Gannet Rock; no room for a hut
      hy = Math.max(hy, PF.height(hx + 2, hz + 2), PF.height(hx - 2, hz - 2), PF.height(hx + 2, hz - 2), PF.height(hx - 2, hz + 2)) + 0.25; it.push({ geo: X(box(5.4, 1.4, 4.4), hx, hy - 0.68, hz, 0, yaw, 0), color: 0xb0aca4, m: 'stone' });
      PF.cottage(it, { x: hx, y: hy, z: hz, yaw: yaw, w: 5, d: 4, paint: col, roof: /Crow|Gannet/.test(name) ? 'iron' : 'thatch', porch: 1.5, r: K.rng(Math.abs(hx * 7 | 0) + 3) }); clearing(hx, hz, 4.2);
      }
      scene.add(mergedMesh(it, { roughness: 0.85, glow: 3 }));
      PF.platforms.push({ x: mx, z: mz, hw: 1.5, hd: len / 2, c: Math.cos(yaw), s: Math.sin(yaw), y: y + 0.15 });
      PF.platforms.push({ x: ex, z: ez, hw: 3.5, hd: 3, c: Math.cos(yaw), s: Math.sin(yaw), y: y + 0.15 });
      (PF.jetties = PF.jetties || []).push({ x: ex, z: ez, yaw: yaw, name: name });
      return { x: ex + dir.x * 10, z: ez + dir.z * 10, name: name };
    }
    function towards(a, b) { var dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); return { x: dx / d, z: dz / d }; }
    var gannetJ = jetty({ x: S.gannet.x, z: S.gannet.z }, towards(S.gannet, { x: 120, z: 260 }), 'Gannet Rock', 0xf2efe8);
    var palmJ = jetty({ x: S.palm.x, z: S.palm.z }, towards(S.palm, { x: -260, z: 120 }), 'Palmcrest Landing', 0xe8d8b0);
    var PORTS = [{ id: 'haven', name: 'Saltmere Haven', x: MOOR.x + 6, z: MOOR.z, mods: { fish: 0.7, oil: 1.1, coral: 1.4, timber: 1.3, spice: 1.0 } }];
    if (gannetJ) PORTS.push({ id: 'gannet', name: 'Gannet Rock', x: gannetJ.x, z: gannetJ.z, mods: { fish: 1.3, oil: 0.7, coral: 1.0, timber: 1.2, spice: 1.4 } });
    if (palmJ) PORTS.push({ id: 'palm', name: 'Palmcrest Landing', x: palmJ.x, z: palmJ.z, mods: { fish: 1.2, oil: 1.35, coral: 0.8, timber: 0.6, spice: 0.75 } });
    if (palmJ) PF.pois.push({ id: 'landing', name: 'Palmcrest Landing', x: palmJ.x, y: 2, z: palmJ.z, r: 50, oc: 10, note: 'A timber jetty and a spice shed. Cheap palm timber, and they pay well for lamp oil.' });
    var GOODS = [{ id: 'fish', name: 'Salted fish', base: 9 }, { id: 'oil', name: 'Lamp oil', base: 15 }, { id: 'coral', name: 'Coral glass', base: 26 }, { id: 'timber', name: 'Palm timber', base: 12 }, { id: 'spice', name: 'Reef spice', base: 20 }];

    /* ---- Crow's Rest: the raiders' camp on the south-west isle */
    var CROW = { x: -700, z: -200 };
    (function () {
      var cy = PF.height(CROW.x, CROW.z), it = [], r = K.rng(919);
      for (var i = 0; i < 128; i++) { var a = i / 128 * PI * 2; if (Math.abs(PF.angDiff(a, 0)) < 0.25) continue; var px = CROW.x + Math.cos(a) * 21, pz = CROW.z + Math.sin(a) * 21, gh = PF.height(px, pz); if (gh < 0.3) continue; var hh = 3.4 + r() * 0.8; it.push({ geo: X(cyl(0.28, 0.32, hh, 7), px, gh + hh / 2 - 0.3, pz, (r() - 0.5) * 0.06, 0, (r() - 0.5) * 0.06), color: [0x75675a, 0x6a5c50, 0x7d7064][i % 3], m: 'wood' }); it.push({ geo: X(new THREE.ConeGeometry(0.3, 0.6, 7), px, gh + hh, pz), color: 0x6a5c50, m: 'wood' }); }
      [[-8, -6, 0.4], [6, -9, 2.2], [-4, 8, 4.0]].forEach(function (q) { var hx = CROW.x + q[0], hz = CROW.z + q[1], hy = PF.height(hx, hz); it.push({ geo: X(box(5.3, 1.2, 4.3), hx, hy - 0.35, hz, 0, q[2], 0), color: 0x8a8680, m: 'stone' }); PF.cottage(it, { x: hx, y: hy + 0.2, z: hz, yaw: q[2], w: 5, d: 4, paint: 0x6a5c50, trim: 0x54483e, shut: 0x3a3230, door: 0x3c302a, iron: 0x8a7264, roof: 'iron', r: r }); clearing(hx, hz, 4); });
      var tx = CROW.x + 4, tz = CROW.z + 4, ty = PF.height(tx, tz);
      for (var k = 0; k < 4; k++) it.push({ geo: X(cyl(0.18, 0.22, 9, 6), tx + (k % 2 ? 1.3 : -1.3), ty + 4.5, tz + (k < 2 ? 1.3 : -1.3)), color: 0x5c5046, m: 'wood' });
      it.push({ geo: X(box(3.6, 0.3, 3.6), tx, ty + 8.6, tz), color: [0x75675a, 0x6a5c50, 0x7d7064][i % 3], m: 'wood' }); it.push({ geo: X(new THREE.ConeGeometry(2.8, 1.6, 4, 1, false, PI / 4), tx, ty + 10.6, tz), color: 0x2a2a2a, m: 'thatch' });
      it.push({ geo: X(new THREE.SphereGeometry(0.3, 10, 8), tx, ty + 9.4, tz), color: 0xff3a2a, emissive: 3.5 });
      it.push({ geo: X(cyl(0.06, 0.06, 5, 6), tx, ty + 13, tz), color: 0x2a2a2a }); it.push({ geo: X(box(0.05, 1.1, 1.8), tx, ty + 14.8, tz + 0.9), color: 0x111111 }); it.push({ geo: X(box(0.06, 0.5, 0.5), tx, ty + 14.8, tz + 0.9), color: 0xb02a26 });
      it.push({ geo: X(cyl(1.1, 1.3, 0.5, 10), CROW.x - 1, PF.height(CROW.x - 1, CROW.z + 1) + 0.2, CROW.z + 1), color: 0x3a3a3a, m: 'stone' }); it.push({ geo: X(new THREE.ConeGeometry(0.6, 1.2, 8), CROW.x - 1, PF.height(CROW.x - 1, CROW.z + 1) + 0.9, CROW.z + 1), color: 0xff8a3a, emissive: 2.6 });
      scene.add(mergedMesh(it, { roughness: 0.9, glow: 3 }));
      var j = jetty({ x: CROW.x, z: CROW.z }, { x: 1, z: 0 }, 'Crow\'s Rest', 0x5c5046);
      CROW.jx = j ? j.x : CROW.x + 70; CROW.jz = j ? j.z : CROW.z;
      PF.pois.push({ id: 'crows', name: 'Crow\'s Rest', x: CROW.x, y: 4, z: CROW.z, r: 70, oc: 20, note: 'The Drowned Crows\' hideout. Their sloops come and go from the jetty on the east side.' });
    })();

    /* ---- the Kestrel */
    var kes = makeShip(scene, 'kestrel'); kes.pos.set(MOOR.x, 0, MOOR.z); kes.yaw = MOOR.yaw; kes.maxHp = st('hull'); kes.hp = kes.maxHp; kes.moored = true;
    sh.kestrel = kes; sh.wrenAboard = false;
    // only the guns you have fitted are live
    function liveGuns() { var n = st('guns'); return kes.guns.filter(function (g, i) { return (i % kes.T.guns) < n; }); }

    /* ---- traffic */
    var ships = [kes], ai = [];
    function route(type, pts, spd) { var s = makeShip(scene, type); s.pos.set(pts[0].x, 0, pts[0].z); s.yaw = Math.atan2(pts[1].x - pts[0].x, pts[1].z - pts[0].z); s.trim = 0.8; var a = { s: s, pts: pts, wi: 1, spd: spd, kind: 'route' }; ships.push(s); ai.push(a); return a; }
    var HP = { x: D.x + 40, z: D.z - 8 }, GP = gannetJ || { x: 330, z: 420 }, PP = palmJ || { x: -440, z: 290 };
    route('trader', [HP, { x: 160, z: 300 }, GP, { x: 200, z: 260 }], 6.5);
    route('trader', [PP, { x: -260, z: 60 }, { x: -30, z: 60 }, HP, { x: -30, z: 60 }, { x: -260, z: 60 }], 6);
    route('packet', [HP, GP, { x: 520, z: 150 }, { x: 300, z: -60 }, { x: 60, z: 60 }], 5);
    [{ x: 250, z: 120, r: 80 }, { x: -300, z: -250, r: 90 }].forEach(function (c, i) { var pts = []; for (var k = 0; k < 6; k++) pts.push({ x: c.x + Math.cos(k * 1.05 + i) * c.r, z: c.z + Math.sin(k * 1.05 + i) * c.r }); route('trawler', pts, 2.6); });
    // raiders
    var RZONES = [{ x: -560, z: -260, r: 150 }, { x: -380, z: -420, r: 140 }, { x: 560, z: 40, r: 130 }];
    var raiders = [];
    function spawnRaider(a, far) {
      var z = RZONES[a.zone], p = { x: CROW.jx, z: CROW.jz };
      if (a.zone !== 0 || far) { var ang = Math.random() * 6.28; p = { x: z.x + Math.cos(ang) * z.r * 0.6, z: z.z + Math.sin(ang) * z.r * 0.6 }; }
      var s = a.s; s.pos.set(p.x, 0, p.z); s.hp = s.maxHp; s.alive = true; s.sink = 0; s.g.visible = true; s.trim = 0.7; s.speed = 3; a.state = 'patrol'; a.goal = null; a.respawn = 0;
    }
    for (var ri = 0; ri < 3; ri++) { var rs = makeShip(scene, 'raider'), ra = { s: rs, kind: 'raider', zone: ri, state: 'patrol', fireT: 2 + ri }; ships.push(rs); ai.push(ra); raiders.push(ra); spawnRaider(ra, true); }

    /* ---- cannonballs */
    var BALLS = [], ballMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 10, 8), PF.mat({ color: 0x1a1a1a, roughness: 0.4, metalness: 0.6 }), 60);
    ballMesh.frustumCulled = false; ballMesh.count = 0; scene.add(ballMesh);
    var M4 = new THREE.Matrix4();
    /* easy gunnery: if a raider is anywhere on the side you fire at, the crew lays the guns on her, leading her course */
    function lay(s, side) {
      if (s !== kes) return null; var best = null, bd = 190, rx = Math.cos(s.yaw) * side, rz = -Math.sin(s.yaw) * side;
      raiders.forEach(function (a) { if (!a.s.alive) return; var dx = a.s.pos.x - s.pos.x, dz = a.s.pos.z - s.pos.z, d = Math.hypot(dx, dz); if (d < bd && (dx * rx + dz * rz) / d > 0.45) { bd = d; best = a.s; } }); return best;
    }
    function fireFrom(s, side, dmg) {
      var mark = lay(s, side);
      var fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), rx = Math.cos(s.yaw), rz = -Math.sin(s.yaw), n = 0, guns = s === kes ? liveGuns() : s.guns;
      guns.forEach(function (g, i) {
        if (g.side !== side || BALLS.length > 58) return; n++;
        var wx = s.pos.x + rx * g.x + fx * g.z, wz = s.pos.z + rz * g.x + fz * g.z, wy = s.pos.y + g.y;
        var sp = 62 + Math.random() * 6, spread = (Math.random() - 0.5) * 0.06;
        var dx = rx * side * Math.cos(spread) + fx * Math.sin(spread), dz = rz * side * Math.cos(spread) + fz * Math.sin(spread);
        var vel = new V3(dx * sp + fx * s.speed, 4.2 + Math.random(), dz * sp + fz * s.speed);
        if (mark) { var tf = Math.hypot(mark.pos.x - wx, mark.pos.z - wz) / sp + i * 0.02, mx = mark.pos.x + Math.sin(mark.yaw) * (mark.speed * tf + (Math.random() - 0.5) * mark.L * 0.7), mz = mark.pos.z + Math.cos(mark.yaw) * (mark.speed * tf + (Math.random() - 0.5) * mark.L * 0.7); vel.set((mx - wx) / tf, (mark.pos.y + 0.9 + Math.random() - wy) / tf + 4.9 * tf, (mz - wz) / tf); }
        BALLS.push({ p: new V3(wx, wy, wz), v: vel, owner: s, dmg: dmg, life: 4, delay: i * 0.08 });
        for (var k = 0; k < 6; k++) api.spray.spawn(wx + dx * 0.8, wy, wz + dz * 0.8, dx * (3 + Math.random() * 4) + (Math.random() - 0.5), 0.6 + Math.random(), dz * (3 + Math.random() * 4) + (Math.random() - 0.5), k < 2 ? 0xffb050 : 0x9a9a96, k < 2 ? 0.25 : 1.6, k < 2 ? 0.9 : 1.6 + Math.random(), -0.4, 1.6);
      });
      if (!n) return false;
      var d = s.pos.distanceTo(api.camPos());
      if (d < 400) { var v = Math.max(0.15, 1 - d / 400); K.audio.noise(0.6, { vol: 0.22 * v, type: 'lowpass', freq: 380, slide: 70 }); K.audio.thud(0.9 * v); if (s === kes) api.shake(0.5); }
      return true;
    }
    sh.fire = function (side) {
      var k = side > 0 ? 1 : 0;
      if (kes.reload[k] > 0) { hud.toast((side > 0 ? 'Starboard' : 'Port') + ' guns reloading'); return; }
      if (fireFrom(kes, side, 16)) kes.reload[k] = 2.8;
    };
    function hitShip(s, b) {
      var dx = b.p.x - s.pos.x, dz = b.p.z - s.pos.z, lx = dx * Math.cos(s.yaw) - dz * Math.sin(s.yaw), lz = dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw);
      return Math.abs(lx) < s.B / 2 + 0.6 && Math.abs(lz) < s.L / 2 + 0.5 && b.p.y < s.pos.y + 4.5 && b.p.y > s.pos.y - 2;
    }
    function updateBalls(dt, t) {
      for (var i = BALLS.length - 1; i >= 0; i--) {
        var b = BALLS[i]; if (b.delay > 0) { b.delay -= dt; continue; }
        b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt); b.life -= dt;
        var dead = b.life <= 0, wv = PF.waveH(b.p.x, b.p.z, t);
        for (var j = 0; j < ships.length && !dead; j++) {
          var s = ships[j]; if (s === b.owner || !s.alive || !s.g.visible) continue;
          if (hitShip(s, b)) {
            dead = true; s.hp -= b.dmg;
            for (var k = 0; k < 10; k++) api.spray.spawn(b.p.x, b.p.y, b.p.z, (Math.random() - 0.5) * 7, Math.random() * 5, (Math.random() - 0.5) * 7, k < 3 ? 0xffa040 : 0x7c6450, 0.9, 0.35, 9, 0.6);
            var dc = s.pos.distanceTo(api.camPos()); if (dc < 300) { K.audio.thud(0.8 * (1 - dc / 300)); K.audio.noise(0.25, { vol: 0.12 * (1 - dc / 300), type: 'highpass', freq: 900 }); }
            if (s === kes) { api.shake(0.9); hud.toast('Hit! Hull <b>' + Math.max(0, Math.round(kes.hp / kes.maxHp * 100)) + '%</b>'); }
            else if (b.owner === kes) onHit(s);
          }
        }
        if (!dead && b.p.y < wv) { dead = true; if (b.p.distanceTo(api.camPos()) < 350) api.splash(b.p.x, b.p.z, 0.7); }
        if (dead) BALLS.splice(i, 1);
      }
      ballMesh.count = 0;
      BALLS.forEach(function (b) { if (b.delay > 0) return; M4.makeTranslation(b.p.x, b.p.y, b.p.z); ballMesh.setMatrixAt(ballMesh.count++, M4); });
      ballMesh.instanceMatrix.needsUpdate = true;
    }

    /* ---- raider sinking, bounty, loot */
    var barrels = [], boxes = [];
    var barrelGeo = K.merge([{ geo: cyl(0.45, 0.45, 1.1, 14), color: 0x7c6450 }, { geo: X(new THREE.TorusGeometry(0.46, 0.04, 5, 16).rotateX(PI / 2), 0, 0.35, 0), color: 0x2a2a2a }, { geo: X(new THREE.TorusGeometry(0.46, 0.04, 5, 16).rotateX(PI / 2), 0, -0.35, 0), color: 0x2a2a2a }]);
    var barrelMat = PF.mat({ merged: true, roughness: 0.8, tri: { t: 'wood', s: 3, k: 0.9, local: true } });
    var boxGeo = K.merge([{ geo: box(1.3, 0.8, 0.9), color: 0x3a2a1e }, { geo: X(box(1.34, 0.12, 0.94), 0, 0.2, 0), color: 0xd8a83a, emissive: 1.4 }, { geo: X(box(0.24, 0.3, 0.06), 0, 0.05, 0.47), color: 0xd8a83a, emissive: 1.2 }]);
    var boxMat = PF.mat({ merged: true, roughness: 0.6, glow: 2.6, tri: { t: 'wood', s: 3, k: 0.9, local: true } });
    function onHit(s) { var a = ai.filter(function (q) { return q.s === s; })[0]; if (a && a.kind === 'route') { a.angry = 6; hud.toast('That was a <b>trader</b>. Hold your fire'); } if (a && a.kind === 'raider') a.state = 'attack'; }
    function sinkRaider(a) {
      var s = a.s; s.alive = false; a.state = 'sinking'; a.respawn = 160;
      SV.raiders++; save.sv += 60; api.persist();
      hud.center('+60 salvage bounty', 'RAIDER SUNK', 3000); K.audio.success();
      K.oc.earn(15, 'Sank a Drowned Crows raider', 'raider-1');
      if (SV.raiders >= 10) K.oc.earn(40, 'Sank 10 raiders', 'raiders-10');
      if (SV.raiders >= 25) K.oc.earn(60, 'Sank 25 raiders', 'raiders-25');
      for (var k = 0; k < 2; k++) { var m = new THREE.Mesh(barrelGeo, barrelMat); m.position.set(s.pos.x + (Math.random() - 0.5) * 8, 0, s.pos.z + (Math.random() - 0.5) * 8); m.rotation.z = PI / 2; scene.add(m); barrels.push({ m: m, ttl: 150, v: 15 + Math.floor(Math.random() * 15), ph: Math.random() * 6 }); }
      var gy = PF.height(s.pos.x, s.pos.z);
      if (gy < -3 && gy > -380) { var bm = new THREE.Mesh(boxGeo, boxMat); bm.position.set(s.pos.x, gy + 0.4, s.pos.z); bm.rotation.set(0.1, Math.random() * 6, 0.12); var gs = glowSprite(0xffd36e, 5, 0.5); gs.position.y = 0.8; bm.add(gs); scene.add(bm); boxes.push({ m: bm, pos: bm.position, v: 40 + Math.floor(Math.random() * 30) }); if (boxes.length > 6) { var old = boxes.shift(); scene.remove(old.m); } setTimeout(function () { hud.toast('Her strongbox went down. Bring the <b>Wren</b> to fetch it (sonar shows it)'); }, 3500); }
    }

    /* ---- regatta: the Atoll Cup */
    var buoys = (function () {
      var out = [], A = PF.ATOLL, geo = K.merge([{ geo: cyl(0.5, 0.75, 1.4, 12), color: 0xd83a2a }, { geo: X(cyl(0.52, 0.52, 0.35, 12), 0, 0.4, 0), color: 0xf2efe8 }, { geo: X(cyl(0.05, 0.05, 2.4, 6), 0, 1.8, 0), color: 0x2a2a2a }, { geo: X(new THREE.SphereGeometry(0.16, 8, 6), 0, 3.05, 0), color: 0xffe08a, emissive: 3 }]);
      var mat = PF.mat({ merged: true, roughness: 0.5, glow: 3, env: 1.4 });
      for (var i = 0; i < 9; i++) {
        var a = 0.12 - i / 9 * PI * 2, rad = 178, x, z, k = 0;
        do { x = A.x + Math.cos(a) * rad; z = A.z + Math.sin(a) * rad; rad += 8; k++; } while (PF.height(x, z) > -4 && k < 20);
        var m = new THREE.Mesh(geo, mat); m.position.set(x, 0, z); scene.add(m);
        var bc = glowSprite(0xffc46a, 14, 0); bc.position.set(0, 4, 0); m.add(bc);
        out.push({ m: m, pos: m.position, bc: bc });
      }
      out.push({ m: out[0].m, pos: out[0].pos, bc: out[0].bc });
      return out;
    })();
    var regLen = 0; for (var bi = 1; bi < buoys.length; bi++) regLen += buoys[bi].pos.distanceTo(buoys[bi - 1].pos);
    var REG = { medals: [Math.round(regLen / 8.2), Math.round(regLen / 6.6), Math.round(regLen / 5.2)] }, reg = null, regCool = 0, startReg = false;
    var MED = ['GOLD', 'SILVER', 'BRONZE', 'FINISHED'];
    function fmt(s) { var m = Math.floor(s / 60), x = s - m * 60; return m + ':' + (x < 10 ? '0' : '') + x.toFixed(1); }
    function medalOf(tm) { return tm <= REG.medals[0] ? 0 : tm <= REG.medals[1] ? 1 : tm <= REG.medals[2] ? 2 : 3; }

    /* ---- helm, mooring, the Wren on the davits */
    sh.sailing = false;
    sh.takeHelm = function () { sh.sailing = true; kes.moored = false; hud.toast('At the helm of the <b>Kestrel</b>. <kbd>W</kbd>/<kbd>S</kbd> trim sails · <kbd>A</kbd>/<kbd>D</kbd> steer'); K.oc.earn(10, 'Took the helm of the Kestrel', 'sail-first'); if (!SV.sailed) { SV.sailed = 1; api.persist(); } };
    sh.moor = function () { sh.sailing = false; kes.moored = true; kes.speed = 0; kes.trim = 0; kes.pos.set(MOOR.x, kes.pos.y, MOOR.z); kes.yaw = MOOR.yaw; kes.hp = kes.maxHp; reg = null; };
    sh.nearMooring = function (p) { return Math.hypot(p.x - MOOR.x, p.z - MOOR.z) < 45; };
    sh.davit = function (out) { var fx = Math.sin(kes.yaw), fz = Math.cos(kes.yaw); return out.set(kes.pos.x - fx * (kes.L / 2 + 0.9), kes.pos.y + kes.H.deckY(0) + 0.9, kes.pos.z - fz * (kes.L / 2 + 0.9)); };
    sh.launchWren = function (wren) { sh.wrenAboard = false; var rx = Math.cos(kes.yaw), rz = -Math.sin(kes.yaw); wren.reset(kes.pos.x + rx * 6, -0.3, kes.pos.z + rz * 6, kes.yaw); api.splash(wren.pos.x, wren.pos.z, 1); };
    sh.hoistWren = function () { sh.wrenAboard = true; };

    /* ---- trade + shipwright menus */
    function price(port, gid) { var g = GOODS.filter(function (x) { return x.id === gid; })[0], rr = K.rng(save.day * 131 + port.id.length * 17 + gid.length * 7 + gid.charCodeAt(0)); return Math.max(2, Math.round(g.base * (port.mods[gid] || 1) * (0.85 + rr() * 0.3))); }
    function holdCount() { var n = 0; Object.keys(SV.hold).forEach(function (k) { n += SV.hold[k]; }); return n; }
    function openMarket(port, back) {
      var opts = [], acts = [], cap = st('hold');
      GOODS.forEach(function (g) {
        var have = SV.hold[g.id] || 0, p = price(port, g.id), sell = Math.round(p * 0.92);
        if (have) { opts.push({ label: 'Sell ' + g.name + ' · ' + sell + ' each (' + have + ' aboard, paid ' + Math.round(SV.cost[g.id] || 0) + ')' }); acts.push(function () { SV.hold[g.id]--; var gain = sell - (SV.cost[g.id] || 0); SV.profit += gain; save.sv += sell; if (!SV.hold[g.id]) { delete SV.hold[g.id]; delete SV.cost[g.id]; } K.audio.tone(880, 0.1, { type: 'triangle', vol: 0.05 }); if (gain > 0) K.oc.earn(10, 'First profitable trade', 'trade-first'); if (SV.profit >= 500) K.oc.earn(25, 'Made 500 salvage trading', 'trade-500'); api.persist(); }); }
      });
      GOODS.forEach(function (g) { var p = price(port, g.id); opts.push({ label: 'Buy ' + g.name + ' · ' + p + (holdCount() >= cap ? ' (hold full)' : save.sv < p ? ' (need salvage)' : '') }); acts.push(function () { if (holdCount() >= cap || save.sv < p) { hud.toast(holdCount() >= cap ? 'The hold is full' : 'Not enough salvage'); return; } var have = SV.hold[g.id] || 0; SV.cost[g.id] = ((SV.cost[g.id] || 0) * have + p) / (have + 1); SV.hold[g.id] = have + 1; save.sv -= p; K.audio.tone(520, 0.1, { type: 'triangle', vol: 0.05 }); api.persist(); }); });
      opts.push({ label: 'Done' }); acts.push(null);
      hud.choices(port.name.toUpperCase() + ' MARKET', 'Salvage ' + save.sv + ' · hold ' + holdCount() + ' / ' + cap + ' · trade profit so far ' + Math.round(SV.profit) + '. Prices change every day.', opts, function (i) { if (i >= 0 && acts[i]) { acts[i](); setTimeout(function () { openMarket(port, back); }, 30); } else back(); });
    }
    function openWright(back) {
      var opts = [], acts = [];
      UPG.forEach(function (u) {
        var L = lv(u.key); if (L >= u.levels.length - 1) { opts.push({ label: u.name + ': done (' + u.levels[L] + ' ' + u.unit + ')' }); acts.push(null); return; }
        var cost = u.cost[L + 1]; opts.push({ label: u.name + ' → ' + u.levels[L + 1] + ' ' + u.unit + ' · ' + cost + ' salvage' + (save.sv >= cost ? '' : ' (need more)') });
        acts.push(function () { if (save.sv < cost) { hud.toast('Not enough salvage'); return; } save.sv -= cost; SV.up[u.key] = L + 1; kes.maxHp = st('hull'); kes.hp = kes.maxHp; K.audio.success(); hud.toast('<b>' + u.name + '</b> fitted', 'good'); K.oc.earn(5, 'Refitted the Kestrel: ' + u.name, 'ship-' + u.key + '-' + (L + 1)); api.persist(); });
      });
      opts.push({ label: 'Done' }); acts.push(null);
      hud.choices('HAVEN SHIPWRIGHT', 'The Kestrel is repaired for free whenever she docks.  Salvage: ' + save.sv, opts, function (i) { if (i >= 0 && acts[i]) { acts[i](); setTimeout(function () { openWright(back); }, 30); } else back(); });
    }
    function openPort(port) {
      api.setUI(true); kes.hp = kes.maxHp; kes.speed *= 0.3;
      if (!SV.ports[port.id]) { SV.ports[port.id] = 1; K.oc.earn(5, 'Sailed into ' + port.name, 'port-' + port.id); }
      var opts = [{ label: 'Market: buy and sell cargo' }], acts = [function () { openMarket(port, function () { openPort(port); }); }];
      if (port.id === 'haven') { opts.push({ label: 'Shipwright: refit the Kestrel' }); acts.push(function () { openWright(function () { openPort(port); }); }); }
      opts.push({ label: 'Cast off' }); acts.push(null);
      hud.choices(port.name.toUpperCase(), 'Hull repaired. Hold ' + holdCount() + ' / ' + st('hold') + '.', opts, function (i) { if (i >= 0 && acts[i]) setTimeout(acts[i], 30); else api.setUI(false); });
    }

    /* ---- interaction (E) */
    sh.interact = function (p, mode) {
      var best = null;
      function offer(d, r, prompt, act) { if (d < r && (!best || d < best.d)) best = { d: d, prompt: prompt, act: act }; }
      if (mode === 'sail') {
        if (!reg && regCool <= 0) offer(buoys[0].pos.distanceTo(p), 34, '<kbd>E</kbd> Start the Atoll Cup regatta', function () { startReg = true; });
        PORTS.forEach(function (pt) { offer(Math.hypot(pt.x - p.x, pt.z - p.z), 45, '<kbd>E</kbd> Dock at ' + pt.name + ': market' + (pt.id === 'haven' ? ', shipwright' : ''), function () { openPort(pt); }); });
        barrels.forEach(function (b) { offer(b.m.position.distanceTo(p), 11, '<kbd>E</kbd> Haul in the floating cargo (+' + b.v + ')', function () { save.sv += b.v; scene.remove(b.m); barrels.splice(barrels.indexOf(b), 1); hud.toast('Cargo hauled aboard: <b>+' + b.v + '</b> salvage'); K.audio.tone(660, 0.12, { type: 'triangle', vol: 0.05 }); api.persist(); }); });
      } else {
        var reach = mode === 'wren' ? 6 : 3.4;
        boxes.forEach(function (b) { offer(b.pos.distanceTo(p), reach, '<kbd>E</kbd> Open the raiders\' strongbox (+' + b.v + ')', function () { save.sv += b.v; scene.remove(b.m); boxes.splice(boxes.indexOf(b), 1); hud.center('+' + b.v + ' salvage', 'STRONGBOX', 2400); K.oc.earn(10, 'Recovered a raider strongbox', 'strongbox-first'); api.bubble(b.pos, 30, 1.2); api.persist(); }); });
      }
      return best;
    };
    sh.onPing = function (p, R) {
      var m = [];
      boxes.forEach(function (b) { if (b.pos.distanceTo(p) < R * 1.5) m.push({ x: b.pos.x, z: b.pos.z, c: '#ffd36e', l: 'STRONGBOX ' + Math.round(b.pos.distanceTo(p)) + 'm', ttl: 25 }); });
      raiders.forEach(function (a) { if (a.s.alive && a.s.pos.distanceTo(p) < R * 2) m.push({ x: a.s.pos.x, z: a.s.pos.z, c: '#ff6a5a', l: 'RAIDER', ttl: 12 }); });
      return m;
    };
    sh.marks = function (p, sailing) {
      var m = [];
      if (!sailing && !sh.wrenAboard && !kes.moored && Math.hypot(kes.pos.x - p.x, kes.pos.z - p.z) > 40) m.push({ x: kes.pos.x, z: kes.pos.z, c: '#e8d8b0', l: 'KESTREL' });
      if (sailing) {
        PORTS.forEach(function (pt) { var d = Math.hypot(pt.x - p.x, pt.z - p.z); if (d > 60) m.push({ x: pt.x, z: pt.z, c: '#9ad8ff', l: pt.name.split(' ')[0].toUpperCase() + ' ' + Math.round(d) + 'm' }); });
        raiders.forEach(function (a) { if (a.s.alive && a.s.pos.distanceTo(p) < 420) m.push({ x: a.s.pos.x, z: a.s.pos.z, c: '#ff6a5a', l: 'CROWS ' + Math.round(a.s.pos.distanceTo(p)) + 'm' }); });
        if (reg) { var bp = buoys[reg.next].pos; m.push({ x: bp.x, z: bp.z, c: '#ffc46a', l: 'BUOY' }); }
        else { var d0 = buoys[0].pos.distanceTo(p); if (d0 < 500) m.push({ x: buoys[0].pos.x, z: buoys[0].pos.z, c: '#ffc46a', l: 'ATOLL CUP ' + Math.round(d0) + 'm' }); }
      }
      return m;
    };
    sh.hudInfo = function () {
      var rel = windRel(kes.yaw), bow = PF.height(kes.pos.x + Math.sin(kes.yaw) * kes.L * 0.5, kes.pos.z + Math.cos(kes.yaw) * kes.L * 0.5), threat = raiders.some(function (a) { return a.s.alive && a.state === 'attack'; });
      return { kn: kes.speed * 1.944, trim: kes.trim, point: pointName(rel), wind: compassOf(PF.wind.from) + ' ' + Math.round(PF.wind.spd * 1.944) + ' kn', shallow: bow > -4.5, hp: kes.hp / kes.maxHp, reload: [kes.reload[0], kes.reload[1]], threat: threat, reg: reg ? reg : null, regMed: REG.medals, regBest: SV.regBest };
    };
    sh.journal = function () {
      return '<h4>THE KESTREL</h4><ul class="ups">' + UPG.map(function (u) { var L = lv(u.key); return '<li>' + u.name + '<span>' + u.levels[L] + ' ' + u.unit + ' · Lv ' + (L + 1) + '/' + u.levels.length + '</span></li>'; }).join('') +
        '<li>Raiders sunk<span>' + SV.raiders + '</span></li><li>Trade profit<span>' + Math.round(SV.profit) + ' salvage</span></li><li>Atoll Cup<span>' + (SV.regBest ? fmt(SV.regBest) + ' · ' + MED[medalOf(SV.regBest)].toLowerCase() : 'gold ' + fmt(REG.medals[0])) + '</span></li></ul>';
    };
    sh.raidersSunk = function () { return SV.raiders; };
    sh.PORTS = PORTS; sh.ships = ships; sh.raiders = raiders; sh.buoys = buoys; sh.boxes = boxes;

    /* ---- per frame */
    var wakeT = 0, creakT = 3, M = { x: 0 };
    sh.update = function (dt, t, io) {
      // the wind wanders slowly
      PF.wind.from += Math.sin(t * 0.013) * dt * 0.012; PF.wind.spd = 7.4 + Math.sin(t * 0.021 + 1) * 1.6 + PF.env.night * 1.2;
      var sailing = sh.sailing, inp = io.input;
      // the Kestrel; her crew patches the hull whenever nobody is shooting
      if (sailing && kes.hp < kes.maxHp && kes.hp > 0 && !raiders.some(function (a) { return a.s.alive && a.state === 'attack'; })) kes.hp = Math.min(kes.maxHp, kes.hp + dt * 1.2);
      if (sailing) {
        var mv = io.suspended ? { x: 0, y: 0 } : inp.move();
        kes.trim = U.clamp(kes.trim + mv.y * dt * 0.55, 0, 1);
        kes.rudder = K.damp(kes.rudder, mv.x, 3, dt);
        var rel = windRel(kes.yaw), top = 9.2 * st('sails') * PF.wind.spd / 7;
        var want = kes.trim * top * sailFactor(rel);
        kes.speed = K.damp(kes.speed, want, want > kes.speed ? 0.6 : 0.5, dt);
        kes.yaw -= kes.rudder * dt * (0.14 + Math.min(1, kes.speed / 4) * 0.22);
        kes.reload[0] = Math.max(0, kes.reload[0] - dt); kes.reload[1] = Math.max(0, kes.reload[1] - dt);
      } else if (!kes.moored) { kes.trim = K.damp(kes.trim, 0, 0.5, dt); kes.speed = K.damp(kes.speed, 0, 0.3, dt); kes.rudder = 0; }
      if (!kes.moored) moveShip(kes, dt, true);
      // AI ships
      ai.forEach(function (a) { updateAI(a, dt, t, io); });
      // far ships are posed every sixth frame: each pose reads the wave height four times
      sh.fr = (sh.fr || 0) + 1; ships.forEach(function (s, i) { if (!s.g.visible) return; var far = s !== kes && s.pos.distanceTo(api.camPos()) > 260; if (!far) poseShip(s, dt, t); else if ((sh.fr + i) % 6 === 0) poseShip(s, dt * 6, t); });
      // the Kestrel with the Wren on its davits
      if (sailing || !kes.moored) { wakeT -= dt; if (wakeT < 0 && kes.speed > 1.5 && kes.pos.distanceTo(api.camPos()) < 200) { wakeT = 0.05; var fx = Math.sin(kes.yaw), fz = Math.cos(kes.yaw); for (var q = 0; q < 2; q++) { var sd = q ? 1 : -1; api.spray.spawn(kes.pos.x + fx * kes.L * 0.45 + Math.cos(kes.yaw) * sd * 1.2, 0.3, kes.pos.z + fz * kes.L * 0.45 - Math.sin(kes.yaw) * sd * 1.2, Math.cos(kes.yaw) * sd * kes.speed * 0.4, 1 + kes.speed * 0.15, -Math.sin(kes.yaw) * sd * kes.speed * 0.4, 0xf2fafc, 0.9, 0.5, 9, 0.6); } } }
      if (sailing) { creakT -= dt; if (creakT < 0) { creakT = 4 + Math.random() * 5; K.audio.tone(140 + Math.random() * 60, 0.5, { type: 'triangle', vol: 0.012, slide: 120 }); } }
      // regatta
      regCool = Math.max(0, regCool - dt);
      buoys.forEach(function (b, i) { if (i === buoys.length - 1) return; b.m.position.y = PF.waveH(b.pos.x, b.pos.z, t) - 0.3; b.m.rotation.z = Math.sin(t * 1.4 + i) * 0.12; b.bc.material.opacity = sailing && ((reg && i === reg.next % (buoys.length - 1)) || (!reg && i === 0)) ? 0.6 + Math.sin(t * 4) * 0.2 : 0; });
      if (sailing) {
        if (!reg && startReg) { startReg = false; reg = { next: 1, t: 0 }; hud.center('the Atoll Cup', 'REGATTA', 1800); K.audio.tone(660, 0.15, { type: 'square', vol: 0.04 }); }
        else if (reg) { reg.t += dt; if (buoys[reg.next].pos.distanceTo(kes.pos) < 24) { reg.next++; K.audio.tone(520 + reg.next * 40, 0.12, { type: 'triangle', vol: 0.06 }); if (reg.next >= buoys.length) finishReg(); } if (reg && reg.t > 600) { reg = null; hud.toast('Regatta abandoned'); } }
      } else if (reg) reg = null;
      // floating loot
      barrels.forEach(function (b) { b.ttl -= dt; b.m.position.y = PF.waveH(b.m.position.x, b.m.position.z, t) + 0.05; b.m.rotation.x = Math.sin(t + b.ph) * 0.2; });
      for (var bi2 = barrels.length - 1; bi2 >= 0; bi2--) if (barrels[bi2].ttl <= 0) { scene.remove(barrels[bi2].m); barrels.splice(bi2, 1); }
      boxes.forEach(function (b) { b.m.rotation.y += dt * 0.15; });
      updateBalls(dt, t);
      // the player's ship sinks
      if (kes.hp <= 0 && !sh.towing) { sh.towing = true; api.onShipLost(); }
    };
    function finishReg() {
      var tm = reg.t, md = medalOf(tm), prev = SV.regBest; reg = null; regCool = 8;
      hud.center(fmt(tm) + (!prev || tm < prev ? ' · new best' : ''), 'ATOLL CUP · ' + MED[md], 3600); K.audio.success();
      var prevMd = prev ? medalOf(prev) : 4; if (md < prevMd) { var pay = [80, 50, 30, 10][md]; save.sv += pay; hud.toast('Regatta purse: <b>+' + pay + '</b> salvage'); }
      if (!prev || tm < prev) SV.regBest = tm;
      K.oc.earn(15, 'Finished the Atoll Cup regatta', 'regatta'); if (md === 0) K.oc.earn(25, 'Gold in the Atoll Cup', 'regatta-gold');
      api.persist();
    }
    sh.towed = function () { sh.towing = false; sh.moor(); kes.hp = kes.maxHp * 0.6; Object.keys(SV.hold).forEach(function (k) { SV.hold[k] = Math.floor(SV.hold[k] / 2); if (!SV.hold[k]) { delete SV.hold[k]; delete SV.cost[k]; } }); };

    function moveShip(s, dt, player) {
      var fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
      var nx = s.pos.x + fx * s.speed * dt, nz = s.pos.z + fz * s.speed * dt;
      var bowH = PF.height(nx + fx * s.L * 0.45, nz + fz * s.L * 0.45), midH = PF.height(nx, nz);
      if (Math.max(bowH, midH) > -(s.T.D + 0.4)) {
        if (player && s.speed > 2.5) { s.hp -= Math.min(4, s.speed * 0.4); api.shake(0.7); K.audio.thud(0.8); hud.toast('Ran aground! Hull <b>' + Math.max(0, Math.round(s.hp / s.maxHp * 100)) + '%</b>'); }
        if (!player) { s.speed = 0; return; }
        // slide off towards deeper water and let the bow swing that way, so she can never stay stuck
        var gx = PF.height(s.pos.x + 9, s.pos.z) - PF.height(s.pos.x - 9, s.pos.z), gz = PF.height(s.pos.x, s.pos.z + 9) - PF.height(s.pos.x, s.pos.z - 9), gl = Math.hypot(gx, gz);
        if (gl > 0.05) { s.pos.x -= gx / gl * 2.4 * dt; s.pos.z -= gz / gl * 2.4 * dt; s.yaw = K.dampAngle(s.yaw, Math.atan2(-gx, -gz), 0.7, dt); }
        s.speed = Math.min(s.speed, 1.2); s.speed = K.damp(s.speed, 0, 2, dt); return;
      }
      s.pos.x = nx; s.pos.z = nz;
      // keep ships apart
      ships.forEach(function (o) { if (o === s || !o.alive || !o.g.visible) return; var dx = s.pos.x - o.pos.x, dz = s.pos.z - o.pos.z, d = Math.hypot(dx, dz), min = (s.L + o.L) * 0.32; if (d < min && d > 0.01) { s.pos.x += dx / d * (min - d) * 0.5; s.pos.z += dz / d * (min - d) * 0.5; if (player && s.speed > 3) { s.hp -= 4; s.speed *= 0.5; api.shake(0.5); K.audio.thud(0.7); } } });
      tmp.set(s.pos.x, 0, s.pos.z); if (PF.pushOutSolids && PF.pushOutSolids(tmp, s.B * 0.6)) { s.pos.x = tmp.x; s.pos.z = tmp.z; s.speed *= 0.8; }
      var dO = Math.hypot(s.pos.x, s.pos.z); if (dO > PF.LIMIT - 20) { s.pos.x *= (PF.LIMIT - 20) / dO; s.pos.z *= (PF.LIMIT - 20) / dO; s.speed *= 0.6; }
    }
    function steerTo(s, x, z, spd, dt, rate) {
      var want = Math.atan2(x - s.pos.x, z - s.pos.z), d = PF.angDiff(want, s.yaw);
      s.rudder = U.clamp(-d * 2, -1, 1); s.yaw = K.dampAngle(s.yaw, want, rate || 0.35, dt);
      s.speed = K.damp(s.speed, spd * (Math.abs(d) > 1.2 ? 0.5 : 1), 0.4, dt);
    }
    function updateAI(a, dt, t, io) {
      var s = a.s;
      if (a.kind === 'route') {
        var w = a.pts[a.wi]; if (Math.hypot(w.x - s.pos.x, w.z - s.pos.z) < 28) { a.wi = (a.wi + 1) % a.pts.length; w = a.pts[a.wi]; }
        var slow = sh.sailing && kes.pos.distanceTo(s.pos) < s.L + 22 ? 0.3 : 1;
        steerTo(s, w.x, w.z, a.spd * slow, dt); s.trim = 0.8; moveShip(s, dt, false); return;
      }
      // raiders
      if (a.state === 'sinking') { s.sink = Math.min(14, s.sink + dt * 1.3); s.speed = K.damp(s.speed, 0, 1, dt); if (s.sink >= 14) { s.g.visible = false; a.state = 'dead'; } return; }
      if (a.state === 'dead') { a.respawn -= dt; if (a.respawn <= 0) { var far = kes.pos.distanceTo(new V3(CROW.jx, 0, CROW.jz)) > 300; spawnRaider(a, !far); } return; }
      if (s.hp <= 0) { sinkRaider(a); return; }
      var dK = Math.hypot(kes.pos.x - s.pos.x, kes.pos.z - s.pos.z), Z = RZONES[a.zone];
      if (sh.sailing && dK < 260 && !kes.moored && Math.hypot(kes.pos.x - D.x, kes.pos.z - D.z) > 260) a.state = 'attack';
      else if (a.state === 'attack' && (dK > 420 || !sh.sailing)) a.state = 'patrol';
      if (a.state === 'patrol') {
        if (!a.goal || Math.hypot(a.goal.x - s.pos.x, a.goal.z - s.pos.z) < 30) { var ang = Math.random() * 6.28, rr = Math.random() * Z.r; a.goal = { x: Z.x + Math.cos(ang) * rr, z: Z.z + Math.sin(ang) * rr }; if (PF.height(a.goal.x, a.goal.z) > -6) a.goal = { x: Z.x, z: Z.z }; }
        steerTo(s, a.goal.x, a.goal.z, 4.2, dt); s.trim = 0.6;
      } else {
        // come alongside: aim for a point 70 m off the Kestrel's beam, then hold a parallel course
        var rx = Math.cos(kes.yaw), rz = -Math.sin(kes.yaw), side = ((s.pos.x - kes.pos.x) * rx + (s.pos.z - kes.pos.z) * rz) > 0 ? 1 : -1;
        var gx = kes.pos.x + rx * side * 65 + Math.sin(kes.yaw) * 10, gz = kes.pos.z + rz * side * 65 + Math.cos(kes.yaw) * 10;
        if (dK > 140) steerTo(s, kes.pos.x, kes.pos.z, 7.2, dt, 0.4);
        else if (Math.hypot(gx - s.pos.x, gz - s.pos.z) > 25) steerTo(s, gx, gz, 6.8, dt, 0.5);
        else { s.yaw = K.dampAngle(s.yaw, kes.yaw, 0.6, dt); s.speed = K.damp(s.speed, Math.max(3, kes.speed), 0.5, dt); s.rudder = 0; }
        s.trim = 0.9;
        // fire when the Kestrel is abeam
        a.fireT -= dt;
        var rxs = Math.cos(s.yaw), rzs = -Math.sin(s.yaw), dx = (kes.pos.x - s.pos.x) / Math.max(dK, 1), dz = (kes.pos.z - s.pos.z) / Math.max(dK, 1), beam = dx * rxs + dz * rzs;
        if (a.fireT <= 0 && dK < 140 && Math.abs(beam) > 0.8) { a.fireT = 7.5 + Math.random() * 3.5; fireFrom(s, beam > 0 ? 1 : -1, 4); }
      }
      moveShip(s, dt, false);
    }
    return sh;
  };
})();
