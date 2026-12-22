/* =====================================================================================
   AETHERREACH · props: every hand-shaped thing that sits on an isle. Trees, rocks, Vellani
   houses and sail-mills, Kith domes and hangars, Ascendant ruins, crystals, docks, bridges,
   waterfalls, skyposts and sky gates. All of it is built into AR.Builder buckets and merged,
   so a whole town is a handful of draw calls.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, U = OASIS.util, AR = window.AR, V3 = THREE.Vector3, PI = Math.PI;
  var P = AR.props = {};
  AR.cols = [];      // cylinders the player and the skiff bump into: {x,z,r,y0,y1}
  AR.plats = [];     // walkable boxes: {x,z,y,hw,hl,yaw}
  AR.spinners = [];  // {obj, axis, speed}
  AR.emitters = [];  // {p, kind}: steam, mist, sparks
  AR.bridges = [];   // walkable catenaries

  /* ---------------------------------------------------------------- template caches */
  var tpl = {};
  function blobT(i, detail) { var k = 'b' + i + '_' + detail; return tpl[k] || (tpl[k] = AR.blob(detail, 0.5, 1.35, i * 7.31 + 1, 1)); }
  function rockT(i) { var k = 'r' + i; return tpl[k] || (tpl[k] = AR.blob(1, 0.75, 0.9, i * 3.7 + 11, 0.7)); }
  var C = function (h) { return new THREE.Color(h); };
  var LC = new THREE.Color();   // scratch colour for per-vertex leaf tint (read immediately by Builder.add)
  P.C = C;

  /* buckets: one Builder per material for an isle */
  P.buckets = function () { return { stone: new AR.Builder(), wood: new AR.Builder(), leaf: new AR.Builder(), cloth: new AR.Builder(), metal: new AR.Builder(), glow: new AR.Builder(), ground: new AR.Builder() }; };
  P.flush = function (B, group) {
    var map = { stone: 'stone', wood: 'wood', leaf: 'leaf', cloth: 'cloth', metal: 'metal', glow: 'glass', ground: 'ground' };
    Object.keys(B).forEach(function (k) {
      if (B[k].empty()) return;
      var m = B[k].mesh(AR.mats[map[k]]); m.castShadow = k !== 'glow'; m.receiveShadow = true; group.add(m);
    });
  };

  /* ---------------------------------------------------------------- trees */
  var LEAF = {
    bellcrown: [0x4f8a36, 0x8fbf4a], spirefir: [0x2f5d3a, 0x5d8a4a], sailwillow: [0x5f9a52, 0xb5d77a],
    bloom: [0xb59ae0, 0xf0d8ff], amber: [0xc0782e, 0xf2c25a], rose: [0xc8607a, 0xf7b3c0]
  };
  P.tree = function (B, x, y, z, kind, s, r) {
    var lean = (r() - 0.5) * 0.3, la = r() * PI * 2, h = (kind === 'spirefir' ? 9 : kind === 'sailwillow' ? 6 : 6.5) * s;
    var bark = kind === 'bloom' ? 0xd8d0c8 : kind === 'spirefir' ? 0x4a3628 : 0x5d4330;
    var top = new V3(x + Math.cos(la) * lean * h, y + h, z + Math.sin(la) * lean * h);
    var mid = new V3(x + Math.cos(la) * lean * h * 0.3 + (r() - 0.5) * 0.4 * s, y + h * 0.5, z + Math.sin(la) * lean * h * 0.3 + (r() - 0.5) * 0.4 * s);
    var r0 = (kind === 'spirefir' ? 0.32 : 0.42) * s;
    B.wood.add(AR.tube([new V3(x, y - 0.6, z), mid, top], function (t) { return r0 * (1.25 - t * 0.85) * (t < 0.08 ? 1.5 - t * 6 : 1); }, 7, 8), C(bark), { jit: 0.25, shade: 0.4 });
    var lc = LEAF[kind] || LEAF.bellcrown, c1 = C(lc[0]), c2 = C(lc[1]);
    var leafCol = function (base) { return function (px, py, pz, nx, ny) { var k = U.clamp(0.5 + ny * 0.5, 0, 1) * 0.8 + 0.2 * K.noise2(px * 0.7, pz * 0.7); return LC.copy(c1).lerp(c2, U.clamp(k, 0, 1)).multiplyScalar(0.75 + 0.35 * U.clamp((py - base) / (h * 0.8), 0, 1)); }; };
    if (kind === 'spirefir') {
      for (var i = 0; i < 5; i++) {
        var t = i / 4, rr = (2.6 - t * 1.9) * s, yy = y + h * (0.32 + t * 0.62);
        B.leaf.add(AR.T(blobT((i + Math.floor(r() * 5)) % 6, 2), top.x * t + mid.x * (1 - t), yy, top.z * t + mid.z * (1 - t), 0, r() * 6, 0, rr, rr * 0.42, rr), leafCol(y + h * 0.3), { sway: 0.5 * s, y0: y + h * 0.3, h: h * 0.7 });
      }
      B.leaf.add(AR.T(blobT(2, 1), top.x, top.y + 1.2 * s, top.z, 0, 0, 0, 0.5 * s, 1.2 * s, 0.5 * s), leafCol(y), { sway: 0.6 * s, y0: y + h * 0.3, h: h * 0.7 });
      return;
    }
    // a few branches
    var nb = 2 + Math.floor(r() * 2), crowns = [top.clone()];
    for (var b = 0; b < nb; b++) {
      var ba = la + b * 2.3 + r(), bl = (1.6 + r() * 1.4) * s, by = y + h * (0.55 + r() * 0.25);
      var b0 = new V3(mid.x + (top.x - mid.x) * 0.4, by, mid.z + (top.z - mid.z) * 0.4), b1 = new V3(b0.x + Math.cos(ba) * bl, by + bl * 0.6, b0.z + Math.sin(ba) * bl);
      B.wood.add(AR.tube([b0, b0.clone().lerp(b1, 0.5).add(new V3(0, 0.2 * s, 0)), b1], function (t) { return r0 * 0.45 * (1 - t * 0.6); }, 5, 5), C(bark), { jit: 0.2 });
      crowns.push(b1);
    }
    var nBlob = kind === 'sailwillow' ? 3 : 4 + Math.floor(r() * 2);
    for (var k = 0; k < nBlob; k++) {
      var cc = crowns[k % crowns.length], rs = (kind === 'sailwillow' ? 2.6 : 2.0 + r() * 0.9) * s;
      var ox = (r() - 0.5) * 2.2 * s, oy = (r() - 0.2) * 1.4 * s, oz = (r() - 0.5) * 2.2 * s;
      B.leaf.add(AR.T(blobT(Math.floor(r() * 6), 2), cc.x + ox, cc.y + oy + rs * 0.35, cc.z + oz, r() * 6, r() * 6, 0, rs, rs * 0.78, rs), leafCol(y + h * 0.5), { sway: 0.45 * s, y0: y + h * 0.4, h: h });
    }
    if (kind === 'sailwillow') {
      for (var w = 0; w < 14; w++) {
        var wa = w / 14 * PI * 2 + r() * 0.3, wr = (2.2 + r() * 1.2) * s, wx = top.x + Math.cos(wa) * wr, wz = top.z + Math.sin(wa) * wr, wy = top.y + 0.6 * s, L = (3.5 + r() * 3) * s;
        B.leaf.add(AR.tube([new V3(wx, wy, wz), new V3(wx + Math.cos(wa) * 0.6, wy - L * 0.5, wz + Math.sin(wa) * 0.6), new V3(wx + Math.cos(wa) * 0.7, wy - L, wz + Math.sin(wa) * 0.7)], function (t) { return 0.16 * s * (1 - t * 0.5); }, 4, 6), function (px, py) { return AR.mix(c1, c2, 0.4 + (py - wy) / L * 0.4); }, { sway: 1.1 * s, y0: wy - L, h: -L });
      }
    }
  };

  /* ---------------------------------------------------------------- rocks */
  P.rock = function (B, x, y, z, s, r, moss) {
    var mc = C(0x5f7f3a), rc = C(0x9a948c).lerp(C(0xb49a7a), r());
    B.stone.add(AR.T(rockT(Math.floor(r() * 5)), x, y + s * 0.2, z, r() * 0.4, r() * 6, r() * 0.4, s * (1 + r() * 0.6), s, s * (0.8 + r() * 0.5)), function (px, py, pz, nx, ny) { var k = moss && ny > 0.55 ? U.clamp((ny - 0.55) * 4 + K.noise2(px * 0.8, pz * 0.8) - 0.5, 0, 1) : 0; return AR.mix(rc, mc, k); }, { jit: 0.2 });
  };

  /* ---------------------------------------------------------------- Vellani: whitewashed round houses, flared roofs */
  var ROOFS = [0xc2643a, 0xd98d3a, 0x4f6f9a, 0x9a4a3a, 0xb8833a, 0x6a8a5a];
  function windowAt(B, x, y, z, a, R, w, h) {
    var nx = Math.cos(a), nz = Math.sin(a), ry = -a + PI / 2;
    B.wood.add(AR.T(new THREE.BoxBufferGeometry(w + 0.22, h + 0.22, 0.16), x + nx * (R + 0.02), y, z + nz * (R + 0.02), 0, ry, 0), C(0x4a3424));
    B.glow.add(AR.T(new THREE.BoxBufferGeometry(w, h, 0.18), x + nx * (R + 0.05), y, z + nz * (R + 0.05), 0, ry, 0), C(0xffc47a), { glow: 1 });
    B.wood.add(AR.T(new THREE.BoxBufferGeometry(0.06, h, 0.2), x + nx * (R + 0.08), y, z + nz * (R + 0.08), 0, ry, 0), C(0x4a3424));
  }
  P.house = function (B, x, y, z, s, r, face) {
    var R = (2.6 + r() * 1.4) * s, H = (3.2 + r() * 1.6) * s, roofC = ROOFS[Math.floor(r() * ROOFS.length)], wall = C(0xece4d2).lerp(C(0xe0cfae), r() * 0.6);
    B.stone.add(AR.T(AR.lathe([[R * 1.1, -1.2], [R * 1.06, 0], [R, 0.4], [R * 0.97, H], [R * 1.04, H + 0.05], [R * 1.04, H + 0.35], [0, H + 0.35]], 18), x, y, z), wall, { jit: 0.08 });
    B.wood.add(AR.T(AR.lathe([[R * 1.0, 0], [R * 1.035, 0], [R * 1.035, 0.28], [R * 1.0, 0.28]], 18), x, y + H * 0.55, z), C(0x6a4a30));
    var rh = (2.4 + r() * 1.6) * s;
    B.stone.add(AR.T(AR.lathe([[0, H + rh + 0.4], [R * 0.25, H + rh * 0.78], [R * 0.7, H + rh * 0.35], [R * 1.12, H + 0.5], [R * 1.42, H + 0.15], [R * 1.4, H + 0.05], [R * 1.05, H + 0.3], [0, H + 0.3]].reverse(), 18), x, y, z), function (px, py, pz) { var c = C(roofC); var band = Math.sin(py * 7.5) * 0.06; return c.multiplyScalar(0.9 + band + (K.hash2(Math.floor(Math.atan2(pz - z, px - x) * 9), Math.floor(py * 3)) - 0.5) * 0.16); });
    B.metal.add(AR.T(AR.lathe([[0.12, 0], [0.18, 0.3], [0.06, 0.6], [0.14, 0.9], [0, 1.6]], 8), x, y + H + rh + 0.3, z, 0, 0, 0, s, s, s), C(0xc9a24a));
    var nw = 3 + Math.floor(r() * 3);
    for (var i = 0; i < nw; i++) { var a = face + 0.9 + i * (PI * 2 - 1.8) / nw; windowAt(B, x, y + H * (0.32 + (i % 2) * 0.3), z, a, R * 0.985, 0.5 * s, 0.75 * s); }
    // door facing `face`
    var dx = Math.cos(face), dz = Math.sin(face);
    B.wood.add(AR.T(new THREE.BoxBufferGeometry(1.1 * s, 2.0 * s, 0.25), x + dx * (R * 0.98), y + 1.0 * s, z + dz * (R * 0.98), 0, -face + PI / 2, 0), C(0x5a3a24));
    B.stone.add(AR.T(new THREE.BoxBufferGeometry(1.5 * s, 0.25, 1.2), x + dx * (R + 0.4), y + 0.05, z + dz * (R + 0.4), 0, -face + PI / 2, 0), C(0xcfc3ad));
    // flower boxes + a lantern by the door
    P.lantern(B, x + dx * (R + 0.6) + dz * 1.1 * s, y, z + dz * (R + 0.6) - dx * 1.1 * s, 2.1 * s);
    AR.cols.push({ x: x, z: z, r: R * 1.05 + 0.3, y0: y - 2, y1: y + H + rh });
    return { R: R, H: H + rh };
  };
  P.lantern = function (B, x, y, z, h) {
    B.wood.add(AR.tube([new V3(x, y - 0.3, z), new V3(x, y + h * 0.6, z), new V3(x + 0.05, y + h, z)], function (t) { return 0.07 * (1.2 - t * 0.4); }, 5, 4), C(0x3a2a1e));
    B.wood.add(AR.T(new THREE.BoxBufferGeometry(0.5, 0.06, 0.06), x + 0.2, y + h, z), C(0x3a2a1e));
    B.metal.add(AR.T(AR.lathe([[0, 0], [0.16, 0.02], [0.2, 0.2], [0.12, 0.44], [0.04, 0.5], [0, 0.56]], 6), x + 0.38, y + h - 0.62, z), C(0x8a6a3a));
    B.glow.add(AR.T(new THREE.SphereBufferGeometry(0.13, 8, 6), x + 0.38, y + h - 0.42, z), C(0xffb85a), { glow: 1.6 });
  };

  P.banner = function (B, x, y, z, h, col, a) {
    B.wood.add(AR.T(new THREE.CylinderBufferGeometry(0.07, 0.1, h, 6), x, y + h / 2 - 0.3, z), C(0x4a3424));
    B.metal.add(AR.T(new THREE.SphereBufferGeometry(0.14, 8, 6), x, y + h - 0.2, z), C(0xc9a24a));
    var g = new THREE.PlaneBufferGeometry(1.1, h * 0.5, 2, 8); g.translate(0.55 + 0.08, 0, 0);
    var c1 = C(col), c2 = C(0xf3ead6);
    B.cloth.add(AR.T(g, x, y + h * 0.68, z, 0, a, 0), function (px, py) { var k = Math.sin((py - y) * 3.2) > 0.75 ? 1 : 0; return k ? c2 : c1; }, { sway: 1.2, y0: y + h, h: -h * 0.5 });
  };

  P.awning = function (B, x, y, z, a, col) {
    var w = 4.2, d = 3.2, ca = Math.cos(a), sa = Math.sin(a);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { var px = x + ca * q[0] * w / 2 - sa * q[1] * d / 2, pz = z + sa * q[0] * w / 2 + ca * q[1] * d / 2; B.wood.add(AR.T(new THREE.CylinderBufferGeometry(0.08, 0.1, 2.8 + (q[1] < 0 ? 0.4 : 0), 6), px, y + 1.4 + (q[1] < 0 ? 0.2 : 0), pz), C(0x5a4030)); });
    var g = new THREE.PlaneBufferGeometry(w + 0.6, d + 0.8, 8, 6), p = g.attributes.position;
    for (var i = 0; i < p.count; i++) { var px = p.getX(i), py = p.getY(i); p.setZ(i, -Math.cos(px / (w + 0.6) * PI) * 0.25 + py * 0.16); }
    g.rotateX(-PI / 2); g.computeVertexNormals();
    var c1 = C(col), c2 = C(0xf6efe0);
    B.cloth.add(AR.T(g, x, y + 3.1, z, 0, -a, 0), function (px, py, pz) { var u = (px - x) * ca + (pz - z) * sa; return Math.floor(u * 1.4 + 10) % 2 ? c1 : c2; }, { sway: 0.25, y0: y + 2.8, h: 0.5 });
    // a counter with goods
    B.wood.add(AR.T(new THREE.BoxBufferGeometry(w * 0.85, 0.9, 1.0), x + sa * d * 0.15, y + 0.45, z - ca * d * 0.15, 0, -a, 0), C(0x7a5a3a), { jit: 0.2 });
    for (var k = 0; k < 6; k++) { var u = (k / 5 - 0.5) * w * 0.7; B.leaf.add(AR.T(blobT(k % 6, 1), x + ca * u + sa * d * 0.15, y + 1.0, z + sa * u - ca * d * 0.15, 0, k, 0, 0.17, 0.13, 0.17), C([0xe0a030, 0xc84a3a, 0x8ab84a, 0xe8d07a, 0xa060c0, 0xf09a50][k])); }
  };

  /* sail-mill: stone tower, cap, and a spinning wheel of cloth sails */
  P.mill = function (B, group, x, y, z, s, a) {
    var H = 13 * s;
    B.stone.add(AR.T(AR.lathe([[3.2 * s, -1], [3.1 * s, 0], [2.4 * s, H], [2.6 * s, H + 0.2], [2.6 * s, H + 0.5], [0, H + 0.5]], 16), x, y, z), C(0xe6dcc6), { jit: 0.1 });
    B.wood.add(AR.T(AR.lathe([[0, H + 4.4 * s], [1.0 * s, H + 3.5 * s], [2.6 * s, H + 1.0], [2.9 * s, H + 0.4], [0, H + 0.4]].reverse(), 14), x, y, z), C(0x8a4a2e));
    windowAt(B, x, y + H * 0.35, z, a + 0.6, 2.95 * s, 0.5, 0.8); windowAt(B, x, y + H * 0.7, z, a - 0.8, 2.6 * s, 0.5, 0.8);
    AR.cols.push({ x: x, z: z, r: 3.3 * s, y0: y - 2, y1: y + H + 4 * s });
    var hub = new THREE.Group(); hub.position.set(x + Math.cos(a) * 3.0 * s, y + H + 0.6 * s, z + Math.sin(a) * 3.0 * s); hub.rotation.y = -a + PI / 2;
    var sb = new AR.Builder(), sw = new AR.Builder();
    sw.add(new THREE.CylinderBufferGeometry(0.35 * s, 0.45 * s, 0.9 * s, 10).rotateX(PI / 2), C(0x5a3a24));
    for (var i = 0; i < 5; i++) {
      var ang = i / 5 * PI * 2, L = 9 * s;
      sw.add(AR.T(new THREE.BoxBufferGeometry(0.22 * s, L, 0.22 * s), Math.sin(ang) * L / 2, Math.cos(ang) * L / 2, 0.25, 0, 0, -ang), C(0x6a4a30));
      var g = new THREE.PlaneBufferGeometry(1.8 * s, L * 0.78, 2, 6), p = g.attributes.position;
      for (var k = 0; k < p.count; k++) p.setZ(k, Math.sin((p.getX(k) / (1.8 * s) + 0.5) * PI) * 0.35 * s);
      g.translate(1.0 * s, L * 0.55, 0.15); g.rotateZ(-ang); g.computeVertexNormals();
      sb.add(g, i % 2 ? C(0xf3e8d0) : C(0xd9a441));
    }
    hub.add(sw.mesh(AR.mats.wood)); var cl = sb.mesh(AR.mats.cloth); cl.castShadow = true; hub.add(cl);
    group.add(hub); AR.spinners.push({ obj: hub, axis: 'z', speed: 0.35 + Math.random() * 0.2, wind: true });
  };

  /* the Windkeep: a tall Vellani tower with an open gallery and a crystal brazier */
  P.windkeep = function (B, x, y, z, s) {
    var H = 22 * s;
    B.stone.add(AR.T(AR.lathe([[5.5 * s, -1.5], [5.3 * s, 0], [4.2 * s, H * 0.6], [4.4 * s, H * 0.6 + 0.4], [3.6 * s, H], [4.6 * s, H + 0.3], [4.6 * s, H + 0.9], [0, H + 0.9]], 20), x, y, z), C(0xeee6d6), { jit: 0.08 });
    for (var i = 0; i < 8; i++) { var a = i / 8 * PI * 2; B.stone.add(AR.T(new THREE.CylinderBufferGeometry(0.28, 0.32, 4.2 * s, 8), x + Math.cos(a) * 4.1 * s, y + H + 0.9 + 2.1 * s, z + Math.sin(a) * 4.1 * s), C(0xe8dcc6)); }
    B.stone.add(AR.T(AR.lathe([[0, H + 12 * s], [1.6 * s, H + 9.4 * s], [4.4 * s, H + 6 * s], [5.4 * s, H + 5.1 * s], [5.2 * s, H + 5.0 * s], [0, H + 5.0 * s]].reverse(), 20), x, y, z), C(0x4f6f9a));
    B.glow.add(AR.T(AR.lathe([[0, 0], [0.6, 0.8], [0.8, 2.2], [0, 3.6]], 6), x, y + H + 1.2, z, 0, 0.3, 0, s, s, s), C(0x8fe8ff), { glow: 1.8 });
    for (var w = 0; w < 6; w++) windowAt(B, x, y + H * (0.2 + (w % 3) * 0.22), z, w * 1.05, 4.4 * s * (1 - (w % 3) * 0.06), 0.6, 1.0);
    var dx = 1, dz = 0;
    B.wood.add(AR.T(new THREE.BoxBufferGeometry(1.6, 2.8, 0.3), x + dx * 5.2 * s, y + 1.4, z, 0, PI / 2, 0), C(0x5a3a24));
    AR.cols.push({ x: x, z: z, r: 5.6 * s, y0: y - 3, y1: y + H + 12 * s });
    AR.emitters.push({ p: new V3(x, y + H + 4.5, z), kind: 'spark' });
  };

  /* ---------------------------------------------------------------- Kith of Orrow: verdigris domes, brass, steam */
  P.dome = function (B, x, y, z, s, r, face) {
    var R = (3.4 + r() * 1.6) * s, H = 2.6 * s, cop = r() < 0.5 ? 0x4f9a86 : 0xb87a4a, brick = C(0x9a6248).lerp(C(0x7a5040), r());
    B.stone.add(AR.T(AR.lathe([[R * 1.06, -1.2], [R, 0], [R, H], [R * 1.08, H + 0.1], [R * 1.08, H + 0.4], [0, H + 0.4]], 20), x, y, z), function (px, py, pz) { var row = Math.floor(py * 3.2), col = Math.floor((Math.atan2(pz - z, px - x) + PI) * R * 1.6 + row * 0.5); return brick.clone().multiplyScalar(0.82 + K.hash2(row, col) * 0.3 - (Math.abs(((py * 3.2) % 1)) < 0.12 ? 0.25 : 0)); });
    var prof = []; for (var i = 0; i <= 10; i++) { var t = i / 10 * PI / 2; prof.push([Math.cos(t) * R * 1.02, H + 0.4 + Math.sin(t) * R * 0.92]); }
    B.metal.add(AR.T(AR.lathe(prof, 24), x, y, z), function (px, py, pz) { var c = C(cop); var a = Math.atan2(pz - z, px - x); return c.multiplyScalar(0.85 + 0.25 * Math.pow(Math.abs(Math.cos(a * 6)), 30) + (K.noise2(px * 0.9, py * 0.9) - 0.5) * 0.25); });
    for (var k = 0; k < 6; k++) {
      var a = k / 6 * PI * 2, pts = []; for (var j = 0; j <= 8; j++) { var tt = j / 8 * PI / 2; pts.push(new V3(x + Math.cos(a) * Math.cos(tt) * R * 1.05, y + H + 0.4 + Math.sin(tt) * R * 0.95, z + Math.sin(a) * Math.cos(tt) * R * 1.05)); }
      B.metal.add(AR.tube(pts, function () { return 0.07 * s; }, 4, 10), C(0xc9a24a));
    }
    B.metal.add(AR.T(AR.lathe([[0, 0], [0.5, 0.1], [0.3, 0.6], [0.32, 1.2], [0, 1.3]], 8), x, y + H + R * 0.92 + 0.3, z, 0, 0, 0, s, s, s), C(0xc9a24a));
    for (var w = 0; w < 4; w++) {
      var wa = face + 0.9 + w * 1.2, nx = Math.cos(wa), nz = Math.sin(wa);
      B.metal.add(AR.T(new THREE.TorusBufferGeometry(0.42 * s, 0.09 * s, 6, 14), x + nx * R * 1.0, y + H * 0.55, z + nz * R * 1.0, 0, -wa + PI / 2, 0), C(0xc9a24a));
      B.glow.add(AR.T(new THREE.CircleBufferGeometry(0.4 * s, 14), x + nx * R * 1.01, y + H * 0.55, z + nz * R * 1.01, 0, -wa + PI / 2, 0), C(0xffb46a), { glow: 1 });
    }
    var dx = Math.cos(face), dz = Math.sin(face);
    B.wood.add(AR.T(new THREE.BoxBufferGeometry(1.2 * s, 2.0 * s, 0.3), x + dx * R, y + 1.0 * s, z + dz * R, 0, -face + PI / 2, 0), C(0x3e2c20));
    // chimney with steam
    var ca = face + PI, cx = x + Math.cos(ca) * R * 0.6, cz = z + Math.sin(ca) * R * 0.6, ch = H + R * 0.9 + 2.5 * s;
    B.metal.add(AR.T(new THREE.CylinderBufferGeometry(0.32 * s, 0.38 * s, ch, 10), cx, y + ch / 2, cz), C(0x6a5040));
    B.metal.add(AR.T(AR.lathe([[0.3 * s, 0], [0.6 * s, 0.15], [0.55 * s, 0.6], [0.3 * s, 0.7]], 10), cx, y + ch, cz), C(0xc9a24a));
    AR.emitters.push({ p: new V3(cx, y + ch + 0.8, cz), kind: 'steam' });
    AR.cols.push({ x: x, z: z, r: R * 1.08 + 0.3, y0: y - 2, y1: y + H + R });
  };
  P.pipe = function (B, pts, r) { B.metal.add(AR.tube(pts, function () { return r || 0.3; }, 8, pts.length * 4), C(0xa8803a)); };
  P.hangar = function (B, x, y, z, a, s) {
    var R = 11 * s, L = 30 * s, ca = Math.cos(a), sa = Math.sin(a), n = 7;
    for (var i = 0; i < n; i++) {
      var u = (i / (n - 1) - 0.5) * L, cx = x + ca * u, cz = z + sa * u;
      B.metal.add(AR.T(new THREE.TorusBufferGeometry(R, 0.35 * s, 6, 28, PI), cx, y, cz, 0, -a + PI / 2, 0), C(0x8a6a3a));
    }
    var roof = new THREE.CylinderBufferGeometry(R - 0.1, R - 0.1, L, 28, 6, true, 0, PI);
    roof.rotateZ(PI / 2); roof.rotateY(-a);
    B.metal.add(AR.T(roof, x, y, z), function (px, py, pz) { var u = (px - x) * ca + (pz - z) * sa; var c = C(0x4f8a7a); var seam = Math.abs(Math.sin(Math.atan2(py - y, ((px - x) * -sa + (pz - z) * ca)) * 18)); return c.multiplyScalar(0.8 + 0.2 * (seam > 0.95 ? 0.3 : 1) + (K.hash2(Math.floor(u * 0.7), Math.floor(py)) - 0.5) * 0.2); });
    // back wall with a big round window
    var bx = x - ca * L / 2, bz = z - sa * L / 2;
    B.stone.add(AR.T(new THREE.CircleBufferGeometry(R, 28, 0, PI), bx, y, bz, 0, -a - PI / 2, 0), C(0x8a5a40));
    B.glow.add(AR.T(new THREE.CircleBufferGeometry(R * 0.35, 20), bx - ca * 0.1, y + R * 0.45, bz - sa * 0.1, 0, -a - PI / 2, 0), C(0xffc27a), { glow: 1 });
    B.ground.add(AR.T(new THREE.BoxBufferGeometry(L + 4, 0.5, R * 2 + 2), x, y - 0.2, z, 0, -a, 0), C(0x6a6058), { jit: 0.2 });
    AR.plats.push({ x: x, z: z, y: y + 0.05, hw: (L + 4) / 2, hl: R + 1, yaw: a });
    // walls of the hangar collide along its sides (a few cylinders)
    for (var k = 0; k < 5; k++) { var uu = (k / 4 - 0.5) * L; [-1, 1].forEach(function (sd) { AR.cols.push({ x: x + ca * uu - sa * sd * R, z: z + sa * uu + ca * sd * R, r: 1.6, y0: y - 1, y1: y + R * 0.5 }); }); }
  };
  P.crane = function (B, x, y, z, a, s) {
    var H = 16 * s, ca = Math.cos(a), sa = Math.sin(a);
    for (var i = 0; i < 4; i++) { var ox = (i % 2 - 0.5) * 1.6, oz = (Math.floor(i / 2) - 0.5) * 1.6; B.metal.add(AR.T(new THREE.BoxBufferGeometry(0.22, H, 0.22), x + ox, y + H / 2, z + oz), C(0x7a5a3a)); }
    for (var j = 0; j < 7; j++) { var yy = y + j * H / 7 + 1; B.metal.add(AR.T(new THREE.BoxBufferGeometry(1.9, 0.12, 0.12), x, yy, z - 0.8), C(0x7a5a3a)); B.metal.add(AR.T(new THREE.BoxBufferGeometry(0.12, 0.12, 1.9), x - 0.8, yy + 0.5, z), C(0x7a5a3a)); }
    var L = 14 * s;
    B.metal.add(AR.T(new THREE.BoxBufferGeometry(L, 0.5, 0.6), x + ca * L * 0.35, y + H, z + sa * L * 0.35, 0, -a, 0), C(0xb8863a));
    var hx = x + ca * L * 0.75, hz = z + sa * L * 0.75;
    B.metal.add(AR.tube([new V3(hx, y + H, hz), new V3(hx, y + H - 6, hz)], function () { return 0.04; }, 4, 3), C(0x2a2a2a));
    B.metal.add(AR.T(new THREE.TorusBufferGeometry(0.4, 0.1, 6, 12, PI * 1.4), hx, y + H - 6.4, hz), C(0x5a5a5a));
    AR.cols.push({ x: x, z: z, r: 1.4, y0: y - 1, y1: y + H });
  };
  P.fan = function (B, group, x, y, z, a, s) {
    B.metal.add(AR.T(new THREE.CylinderBufferGeometry(0.18 * s, 0.25 * s, 7 * s, 8), x, y + 3.5 * s, z), C(0x6a5040));
    var hub = new THREE.Group(); hub.position.set(x, y + 7.2 * s, z); hub.rotation.y = -a;
    var b = new AR.Builder();
    b.add(new THREE.SphereBufferGeometry(0.35 * s, 10, 8), C(0xc9a24a));
    for (var i = 0; i < 4; i++) { var g = new THREE.BoxBufferGeometry(0.5 * s, 2.6 * s, 0.06); g.translate(0, 1.4 * s, 0); g.rotateY(0.35); g.rotateZ(i * PI / 2); b.add(g, C(0xb8863a)); }
    hub.add(b.mesh(AR.mats.metal)); group.add(hub); AR.spinners.push({ obj: hub, axis: 'z', speed: 2.4, wind: true });
  };

  /* ---------------------------------------------------------------- Ascendant ruins */
  var MARBLE = 0xe9e1d0;
  P.column = function (B, x, y, z, h, s, r, broken) {
    B.stone.add(AR.T(AR.lathe([[0.9 * s, -0.8], [0.9 * s, 0], [0.7 * s, 0.35], [0.6 * s, 0.5]], 14), x, y, z), C(MARBLE), { jit: 0.1 });
    var g = new THREE.CylinderBufferGeometry(0.5 * s, 0.56 * s, h, 16, 6), p = g.attributes.position;
    for (var i = 0; i < p.count; i++) { var a = Math.atan2(p.getZ(i), p.getX(i)), f = 1 - 0.05 * Math.pow(Math.abs(Math.cos(a * 8)), 3); p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); }
    g.computeVertexNormals();
    B.stone.add(AR.T(g, x, y + 0.5 * s + h / 2, z), function (px, py, pz) { return C(MARBLE).multiplyScalar(0.86 + K.noise2(px * 1.3, py * 1.3) * 0.2 - (py - y < 1.4 ? 0.1 : 0)); });
    if (!broken) B.stone.add(AR.T(AR.lathe([[0.5 * s, 0], [0.85 * s, 0.4], [0.95 * s, 0.55], [0.95 * s, 0.8], [0, 0.8]], 14), x, y + 0.5 * s + h, z), C(MARBLE));
    else B.stone.add(AR.T(rockT(Math.floor(r() * 5)), x, y + 0.5 * s + h, z, r(), r(), r(), 0.55 * s, 0.35 * s, 0.55 * s), C(MARBLE));
    AR.cols.push({ x: x, z: z, r: 0.95 * s, y0: y - 1, y1: y + h + 1 });
  };
  P.arch = function (B, x, y, z, a, R, s) {
    var n = 13, ca = Math.cos(a), sa = Math.sin(a);
    for (var i = 0; i < n; i++) {
      var t = i / (n - 1) * PI, cx = Math.cos(t) * R, cy = Math.sin(t) * R;
      var g = new THREE.BoxBufferGeometry(1.3 * s, R * PI / n * 0.96, 1.4 * s); g.rotateZ(t - PI / 2 + PI / 2);
      B.stone.add(AR.T(g, x + ca * cx, y + cy, z + sa * cx, 0, -a, 0), i === (n - 1) / 2 ? C(0xd8c89a) : C(MARBLE), { jit: 0.12 });
    }
    B.glow.add(AR.T(new THREE.TorusBufferGeometry(R - 0.75 * s, 0.06, 4, 40, PI), x, y, z, 0, -a, 0), C(0x9fe6ff), { glow: 1.6 });
    [-1, 1].forEach(function (sd) { B.stone.add(AR.T(new THREE.BoxBufferGeometry(1.6 * s, 2.4, 1.7 * s), x + ca * sd * R, y - 1.2, z + sa * sd * R, 0, -a, 0), C(MARBLE)); AR.cols.push({ x: x + ca * sd * R, z: z + sa * sd * R, r: 1.1 * s, y0: y - 3, y1: y + 0.5 }); });
  };
  P.monolith = function (B, x, y, z, a, s) {
    var g = new THREE.BoxBufferGeometry(1.6 * s, 5 * s, 0.8 * s, 1, 4, 1); var p = g.attributes.position;
    for (var i = 0; i < p.count; i++) { var yy = p.getY(i); p.setX(i, p.getX(i) * (1 - (yy / (5 * s) + 0.5) * 0.25)); }
    g.computeVertexNormals();
    B.stone.add(AR.T(g, x, y + 2.3 * s, z, 0, -a, 0), C(0x6a6a78), { jit: 0.15 });
    for (var k = 0; k < 5; k++) B.glow.add(AR.T(new THREE.BoxBufferGeometry((0.3 + (k % 3) * 0.25) * s, 0.08 * s, 0.05), x + Math.sin(a) * 0.42 * s, y + (1.2 + k * 0.7) * s, z - Math.cos(a) * 0.42 * s, 0, -a, 0), C(0x9fe6ff), { glow: 1.7 });
    AR.cols.push({ x: x, z: z, r: 1.0 * s, y0: y - 1, y1: y + 5 * s });
  };

  /* ---------------------------------------------------------------- aether crystals */
  var CRYS = [0x9a7cff, 0x7fe6ff, 0xc890ff, 0x6ad0ff];
  P.crystals = function (B, x, y, z, s, r, ci) {
    var col = C(CRYS[ci == null ? Math.floor(r() * CRYS.length) : ci]);
    var n = 3 + Math.floor(r() * 4);
    for (var i = 0; i < n; i++) {
      var h = (1.5 + r() * 3.5) * s * (i ? 0.7 : 1.2), w = h * (0.16 + r() * 0.08);
      var g = AR.lathe([[0, 0], [w, h * 0.1], [w * 0.92, h * 0.78], [0, h]], 6);
      B.glow.add(AR.T(g, x + (r() - 0.5) * s * 1.6, y - 0.3, z + (r() - 0.5) * s * 1.6, (r() - 0.5) * 0.9, r() * 6, (r() - 0.5) * 0.9), function (px, py) { return col.clone().multiplyScalar(0.55 + U.clamp((py - y) / h, 0, 1) * 0.7); }, { glow: 1.6 });
    }
    AR.cols.push({ x: x, z: z, r: 1.2 * s, y0: y - 1, y1: y + 4 * s });
  };

  /* ---------------------------------------------------------------- docks */
  P.dock = function (B, x, y, z, a, L, w) {
    var ca = Math.cos(a), sa = Math.sin(a), n = Math.ceil(L / 0.62);
    for (var i = 0; i < n; i++) {
      var u = i * 0.62 + 0.3, px = x + ca * u, pz = z + sa * u;
      B.wood.add(AR.T(new THREE.BoxBufferGeometry(0.58, 0.16, w + (K.hash2(i, 3) - 0.5) * 0.3), px, y - 0.08 + (K.hash2(i, 7) - 0.5) * 0.03, pz, 0, -a, (K.hash2(i, 9) - 0.5) * 0.02), C(0x8a6440).multiplyScalar(0.8 + K.hash2(i, 1) * 0.35));
    }
    for (var k = 0; k <= L / 4; k++) {
      var uu = k * 4, bx = x + ca * uu, bz = z + sa * uu;
      [-1, 1].forEach(function (sd) {
        var qx = bx - sa * sd * w / 2, qz = bz + ca * sd * w / 2;
        B.wood.add(AR.T(new THREE.CylinderBufferGeometry(0.12, 0.14, 1.4, 6), qx, y + 0.55, qz), C(0x5a4030));
        B.wood.add(AR.tube([new V3(qx, y - 0.2, qz), new V3(qx - ca * 2.5, y - 4, qz - sa * 2.5)], function () { return 0.12; }, 5, 2), C(0x4a3424));
      });
      if (k < L / 4) [-1, 1].forEach(function (sd) {
        var q0 = new V3(bx - sa * sd * w / 2, y + 1.15, bz + ca * sd * w / 2), q1 = new V3(bx + ca * 4 - sa * sd * w / 2, y + 1.15, bz + sa * 4 + ca * sd * w / 2);
        B.wood.add(AR.tube([q0, q0.clone().lerp(q1, 0.5).add(new V3(0, -0.25, 0)), q1], function () { return 0.035; }, 4, 6), C(0xb8a070));
      });
    }
    // two keel beams underneath
    [-1, 1].forEach(function (sd) { B.wood.add(AR.T(new THREE.BoxBufferGeometry(L, 0.3, 0.3), x + ca * L / 2 - sa * sd * w * 0.3, y - 0.3, z + sa * L / 2 + ca * sd * w * 0.3, 0, -a, 0), C(0x4a3424)); });
    P.lantern(B, x + ca * L - sa * w / 2, y, z + sa * L + ca * w / 2, 2.4);
    AR.plats.push({ x: x + ca * L / 2, z: z + sa * L / 2, y: y, hw: L / 2, hl: w / 2, yaw: a });
    return { end: new V3(x + ca * L, y, z + sa * L) };
  };

  /* ---------------------------------------------------------------- rope bridge between two points */
  P.bridge = function (B, a, b, sag) {
    var d = new V3().subVectors(b, a), L = d.length(), n = Math.ceil(L / 0.72), yaw = Math.atan2(d.z, d.x);
    var perp = new V3(-d.z, 0, d.x).normalize(), pt = function (t) { return new V3(a.x + d.x * t, a.y + d.y * t - sag * 4 * t * (1 - t), a.z + d.z * t); };
    for (var i = 0; i < n; i++) {
      var t = (i + 0.5) / n, p = pt(t), p2 = pt(Math.min(1, t + 0.01)), slope = Math.atan2(p2.y - p.y, Math.hypot(p2.x - p.x, p2.z - p.z));
      B.wood.add(AR.T(new THREE.BoxBufferGeometry(0.6, 0.1, 1.8), p.x, p.y - 0.05, p.z, 0, -yaw, slope), C(0x8a6440).multiplyScalar(0.75 + K.hash2(i, 5) * 0.4));
    }
    [-1, 1].forEach(function (sd) {
      var lo = [], hi = [];
      for (var k = 0; k <= 16; k++) { var t = k / 16, p = pt(t); lo.push(p.clone().addScaledVector(perp, sd * 0.95).add(new V3(0, 0.05, 0))); hi.push(p.clone().addScaledVector(perp, sd * 0.95).add(new V3(0, 1.1 + sag * 0.15 * Math.sin(t * PI), 0))); }
      B.wood.add(AR.tube(lo, function () { return 0.04; }, 4, 32), C(0xb8a070)); B.wood.add(AR.tube(hi, function () { return 0.05; }, 4, 32), C(0xb8a070));
      for (var k2 = 1; k2 < 16; k2 += 1) B.wood.add(AR.tube([lo[k2], hi[k2]], function () { return 0.025; }, 3, 2), C(0xa89060));
      [a, b].forEach(function (e) { var q = e.clone().addScaledVector(perp, sd * 1.0); B.wood.add(AR.T(new THREE.CylinderBufferGeometry(0.16, 0.2, 2.4, 7), q.x, q.y + 0.6, q.z), C(0x5a4030)); });
    });
    AR.bridges.push({ a: a.clone(), b: b.clone(), sag: sag, w: 1.0 });
  };

  /* ---------------------------------------------------------------- waterfalls + ponds */
  var waterMat = null, fallMat = null;
  P.waterMats = function () {
    if (waterMat) return;
    waterMat = new THREE.MeshStandardMaterial({ color: 0x3f8fae, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.86, envMapIntensity: 1.3 });
    waterMat.onBeforeCompile = function (sh) {
      sh.uniforms.uTime = AR.U.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP2;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP2 = (modelMatrix*vec4(transformed,1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vWP2;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n vec2 q = vWP2.xz; float w1 = sin(q.x*1.3+uTime*1.7)+sin(q.y*1.1-uTime*1.3)+sin((q.x+q.y)*2.3+uTime*2.1)*0.5; float w2 = cos(q.x*1.7-uTime*1.1)+cos(q.y*1.9+uTime*1.5); normal = normalize(normal + vec3(w1, 0.0, w2)*0.05);');
    };
    fallMat = new THREE.ShaderMaterial({
      uniforms: { uTime: AR.U.uTime, uSun: AR.U.uSun, uNight: AR.U.uNight },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: [
        'uniform float uTime, uNight; uniform vec3 uSun; varying vec2 vUv; varying vec3 vW;',
        AR.GLSL_NOISE,
        'void main(){ float v = vUv.y*30.0 - uTime*2.6; float n1 = arN(vec3(vUv.x*14.0, v, 0.0)); float n2 = arN(vec3(vUv.x*31.0, v*2.2, 3.0));',
        '  float streak = smoothstep(0.35, 0.9, n1*0.65 + n2*0.45);',
        '  float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);',
        '  float fade = smoothstep(1.0, 0.55, vUv.y) * smoothstep(0.0, 0.02, vUv.y);',
        '  float foam = smoothstep(0.03, 0.0, vUv.y) + smoothstep(0.5, 1.0, vUv.y)*0.6;',
        '  float day = smoothstep(-0.15, 0.2, uSun.y);',
        '  vec3 col = mix(vec3(0.55,0.72,0.82), vec3(1.0), streak*0.8 + foam*0.5) * (0.25 + 0.85*day);',
        '  float a = (0.35 + streak*0.55 + foam*0.3) * edge * fade;',
        '  gl_FragColor = vec4(col, a); }'
      ].join('\n')
    });
  };
  P.pond = function (group, x, y, z, r) {
    P.waterMats();
    var g = new THREE.CircleBufferGeometry(r, 40); g.rotateX(-PI / 2);
    var m = new THREE.Mesh(g, waterMat); m.position.set(x, y, z); m.receiveShadow = true; group.add(m);
  };
  /* falls from (x,y,z) heading out along angle a, dropping `drop` metres */
  P.waterfall = function (group, x, y, z, a, w, drop) {
    P.waterMats();
    var ca = Math.cos(a), sa = Math.sin(a), rows = 40, cols = 6, pos = [], uv = [], idx = [];
    for (var i = 0; i <= rows; i++) {
      var t = i / rows, fallT = Math.max(0, t - 0.04), out = 2 + Math.sqrt(fallT) * 9 + t * 3, yy = y - (t < 0.04 ? t * 4 : 0.16 + fallT * fallT * drop * 0.4 + fallT * drop * 0.6), ww = w * (1 + t * 1.6);
      for (var j = 0; j <= cols; j++) {
        var u = j / cols - 0.5, wob = Math.sin(t * 9 + j) * t * 1.2;
        pos.push(x + ca * (out - 2) - sa * (u * ww + wob), yy, z + sa * (out - 2) + ca * (u * ww + wob)); uv.push(j / cols, t);
      }
    }
    for (var r2 = 0; r2 < rows; r2++) for (var c2 = 0; c2 < cols; c2++) { var k = r2 * (cols + 1) + c2; idx.push(k, k + cols + 1, k + 1, k + 1, k + cols + 1, k + cols + 2); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere();
    var m = new THREE.Mesh(g, fallMat); m.renderOrder = 4; group.add(m);
    AR.emitters.push({ p: new V3(x + ca * 3, y - 2, z + sa * 3), kind: 'mist' });
    AR.emitters.push({ p: new V3(x + ca * 12, y - drop * 0.75, z + sa * 12), kind: 'mistlow' });
  };

  /* ---------------------------------------------------------------- skyposts: attunement shrines for fast travel */
  P.skypost = function (B, group, x, y, z, id) {
    B.stone.add(AR.T(AR.lathe([[2.4, -0.8], [2.4, 0], [2.0, 0.4], [1.6, 0.5], [1.2, 0.9], [0, 0.9]], 18), x, y, z), C(0xe6dcc6), { jit: 0.08 });
    for (var i = 0; i < 3; i++) { var a = i / 3 * PI * 2; B.stone.add(AR.T(new THREE.BoxBufferGeometry(0.4, 4.2, 0.4), x + Math.cos(a) * 1.0, y + 2.7, z + Math.sin(a) * 1.0, Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12), C(0xd8ccb2)); }
    var top = new THREE.Group(); top.position.set(x, y + 5.2, z);
    var tb = new AR.Builder();
    tb.add(AR.lathe([[0, -0.9], [0.55, -0.2], [0.55, 0.2], [0, 0.9]], 6), C(0x7fe6ff), { glow: 1.6 });
    var cm = tb.mesh(AR.mats.glass); top.add(cm);
    var ring = new AR.Builder(); ring.add(new THREE.TorusBufferGeometry(1.25, 0.06, 6, 40), C(0xc9a24a)); ring.add(new THREE.TorusBufferGeometry(1.25, 0.06, 6, 40).rotateX(PI / 2), C(0xc9a24a));
    var rm = ring.mesh(AR.mats.metal); top.add(rm); group.add(top);
    AR.spinners.push({ obj: top, axis: 'y', speed: 0.6 });
    AR.cols.push({ x: x, z: z, r: 1.6, y0: y - 1, y1: y + 6 });
    return { id: id, p: new V3(x, y, z), crystal: cm, top: top };
  };

  /* ---------------------------------------------------------------- a sky gate ring (time-trial course) */
  P.gateGeo = function () {
    if (tpl.gate) return tpl.gate;
    var b = new AR.Builder(), R = 9, n = 18;
    for (var i = 0; i < n; i++) {
      var t = i / n * PI * 2, g = new THREE.BoxBufferGeometry(1.2, R * PI * 2 / n * 0.92, 1.4); g.rotateZ(t);
      b.add(AR.T(g, Math.cos(t) * R, Math.sin(t) * R, 0), i % 3 ? C(MARBLE) : C(0xd8b060), { jit: 0.1 });
    }
    return (tpl.gate = b.geometry());
  };
})();
