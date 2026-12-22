/* =====================================================================================
   AETHERREACH · isles: the floating islands (terrain + cliff undersides), the world layout,
   the towns of the Vellani and the Kith of Orrow, the Ascendant ruins, aether shards,
   skyposts, the gate course, and the queries the player and the skiff use to stand and bump.

   EXPAND
   - New island:  add an entry to WORLD (x, y = top height, z, r = radius, biome, plan()).
   - New town:    write plan(I) that pushes pads/paths and returns a decorate(B, group, r) step.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, U = OASIS.util, AR = window.AR, P = AR.props, V3 = THREE.Vector3, PI = Math.PI, C = P.C;
  AR.isles = []; AR.sites = {}; AR.skyposts = []; AR.shards = []; AR.gates = []; AR.npcSpots = []; AR.wander = []; AR.moored = [];
  var smooth = function (a, b, x) { var t = U.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  var BIOMES = {
    vellani: { g1: 0x557f3c, g2: 0x8fa85a, dirt: 0x8a6a48, rA: 0xbca385, rB: 0x8f8780, fl: [0xf2d36b, 0xffffff, 0xe88aa0], trees: ['bellcrown', 'bellcrown', 'spirefir', 'amber'], td: 0.0016, grass: 0.03 },
    meadow: { g1: 0x4f8538, g2: 0x98ae5e, dirt: 0x8a6a48, rA: 0xb8a183, rB: 0x8a8a86, fl: [0xf2d36b, 0xffffff, 0xb89af0], trees: ['bellcrown', 'spirefir', 'bellcrown', 'rose'], td: 0.003, grass: 0.035 },
    grove: { g1: 0x3f7f3a, g2: 0x7fb050, dirt: 0x6a5038, rA: 0x9a9488, rB: 0x6f7a6a, fl: [0x9ad0ff, 0xffffff, 0xf0e08a], trees: ['sailwillow', 'spirefir', 'bellcrown', 'sailwillow'], td: 0.005, grass: 0.04 },
    kith: { g1: 0x7a8f48, g2: 0xb3b064, dirt: 0x8b6b4a, rA: 0xa8805e, rB: 0x7a6a5e, fl: [0xf0b050, 0xe0603a], trees: ['amber', 'bellcrown'], td: 0.0008, grass: 0.022 },
    crystal: { g1: 0x6f9a8e, g2: 0xb8d0c0, dirt: 0x7a7088, rA: 0x9a90b0, rB: 0x6a6480, fl: [0xc890ff, 0x7fe6ff], trees: ['bloom', 'bloom', 'spirefir'], td: 0.0025, grass: 0.03, veins: 0x9a7cff },
    ruin: { g1: 0x7f8c50, g2: 0xb5ab70, dirt: 0x8a7656, rA: 0xb8ab94, rB: 0x857e72, fl: [0xffffff, 0xf2d36b], trees: ['amber', 'bloom'], td: 0.001, grass: 0.03, veins: 0x7fe6ff },
    rock: { g1: 0x6a7a50, g2: 0x9aa070, dirt: 0x7a6a58, rA: 0x9a948c, rB: 0x6e6a66, fl: [0xffffff], trees: ['spirefir'], td: 0.0012, grass: 0.012 }
  };
  AR.BIOMES = BIOMES;

  /* ---------------------------------------------------------------- one island */
  function Isle(o) {
    var I = { pads: [], paths: [], hills: 3, biome: 'meadow', trees: 1, name: null };
    for (var k in o) I[k] = o[k];
    I.seed = I.seed || (Math.abs(I.x * 0.013 + I.z * 0.029) % 97) + 1;
    I.depth = I.depth || I.r * 1.15;
    I.B = BIOMES[I.biome];
    I.edgeR = function (a) { return I.r * (0.8 + 0.42 * (K.fbm2(Math.cos(a) * 1.3 + I.seed * 3.1, Math.sin(a) * 1.3 + I.seed * 1.7, 3) - 0.25)); };
    I.raw = function (lx, lz) {
      var d = Math.sqrt(lx * lx + lz * lz) / I.r;
      return I.hills * ((K.fbm2(lx * 0.012 + I.seed, lz * 0.012 - I.seed, 4) - 0.45) * 2.4 + 0.7 * (1 - d * d)) + I.hills * Math.max(0, K.fbm2(lx * 0.035 + 9, lz * 0.035 + I.seed, 3) - 0.55) * 5;
    };
    I.topL = function (lx, lz) {
      var y = I.raw(lx, lz);
      for (var i = 0; i < I.pads.length; i++) { var p = I.pads[i], dx = lx - p.x, dz = lz - p.z, d = Math.sqrt(dx * dx + dz * dz); if (d < p.r + 7) { var w = smooth(p.r + 7, p.r, d); y += (p.h - y) * w; } }
      return y;
    };
    I.pad = function (x, z, r, o2) { var p = { x: x, z: z, r: r }; for (var k2 in (o2 || {})) p[k2] = o2[k2]; if (p.h == null) p.h = I.raw(x, z) + (p.dh || 0); I.pads.push(p); return p; };
    I.path = function (x1, z1, x2, z2, w) { I.paths.push([x1, z1, x2, z2, w || 2.2]); };
    I.inside = function (wx, wz, m) { var lx = wx - I.x, lz = wz - I.z, rr = Math.sqrt(lx * lx + lz * lz); return rr < I.edgeR(Math.atan2(lz, lx)) * (m || 1); };
    I.topY = function (wx, wz) {
      var lx = wx - I.x, lz = wz - I.z, rr = Math.sqrt(lx * lx + lz * lz); if (rr > I.r * 1.25) return null;
      var R = I.edgeR(Math.atan2(lz, lx)); if (rr > R) return null;
      var y = I.topL(lx, lz), f = rr / R; if (f > 0.9) y -= Math.pow((f - 0.9) / 0.1, 2) * 1.6;
      return I.y + y;
    };
    /* world point on the rim at angle a (for docks, waterfalls, bridges) */
    I.rim = function (a, inset) { var R = I.edgeR(a) - (inset || 0); var x = I.x + Math.cos(a) * R, z = I.z + Math.sin(a) * R; return new V3(x, I.topY(x, z) || I.y, z); };
    I.local = function (lx, lz) { var x = I.x + lx, z = I.z + lz; return new V3(x, I.topY(x, z) || I.y + I.topL(lx, lz), z); };
    return I;
  }

  /* terrain + cliff geometry */
  function isleGeometry(I, r) {
    var B = I.B, NS = Math.round(U.clamp(I.r * 0.55, 36, 120)), NT = Math.round(U.clamp(I.r / 6, 7, 32)), ND = Math.round(U.clamp(I.r / 7, 12, 30));
    var pos = [], col = [], glow = [], idx = [], c = new THREE.Color();
    var g1 = C(B.g1), g2 = C(B.g2), dirt = C(B.dirt), rA = C(B.rA), rB = C(B.rB), moss = C(0x4f7a34), cob = C(0xb8ad98), field1 = C(0xd8b85a), field2 = C(0x7a9a40), vein = B.veins ? C(B.veins) : null;
    var tilt = new V3((K.hash2(I.seed, 1) - 0.5) * I.r * 0.3, 0, (K.hash2(I.seed, 2) - 0.5) * I.r * 0.3);
    var Rs = []; for (var j = 0; j < NS; j++) Rs.push(I.edgeR(j / NS * PI * 2));
    function pathD(lx, lz) {
      var best = 1e9, w = 2;
      for (var i = 0; i < I.paths.length; i++) { var q = I.paths[i], ax = q[2] - q[0], az = q[3] - q[1], L2 = ax * ax + az * az, t = L2 ? U.clamp(((lx - q[0]) * ax + (lz - q[1]) * az) / L2, 0, 1) : 0; var dx = lx - q[0] - ax * t, dz = lz - q[1] - az * t, d = Math.sqrt(dx * dx + dz * dz) - q[4]; if (d < best) { best = d; w = q[4]; } }
      for (var p = 0; p < I.pads.length; p++) { var pd = I.pads[p]; if (pd.plaza) { var d2 = Math.hypot(lx - pd.x, lz - pd.z) - pd.r; if (d2 < best) best = d2; } }
      return best;
    }
    function topColor(lx, lz, f) {
      var n = K.fbm2(lx * 0.03 + I.seed, lz * 0.03, 3), n2 = K.noise2(lx * 0.25, lz * 0.25);
      c.copy(g1).lerp(g2, U.clamp(n * 1.4 - 0.2 + n2 * 0.2, 0, 1));
      var fl = K.noise2(lx * 0.09 + 30, lz * 0.09); if (fl > 0.72) c.lerp(C(B.fl[Math.floor(K.hash2(Math.floor(lx * 0.05), Math.floor(lz * 0.05)) * B.fl.length)]), (fl - 0.72) * 1.6);
      for (var i = 0; i < I.pads.length; i++) { var pd = I.pads[i]; if (pd.field) { var d = Math.hypot(lx - pd.x, lz - pd.z); if (d < pd.r) { var stripe = Math.sin((lx * 0.7 + lz * 0.7) * 1.1) > 0 ? field1 : field2; c.lerp(stripe, smooth(pd.r, pd.r - 4, d) * 0.85); } } }
      var pdd = pathD(lx, lz); if (pdd < 1.2) { var k = smooth(1.2, -0.6, pdd); var cc = cob.clone().multiplyScalar(0.85 + K.hash2(Math.floor(lx * 1.6), Math.floor(lz * 1.6)) * 0.25); c.lerp(cc, k * 0.92); }
      if (f > 0.86) c.lerp(dirt, smooth(0.86, 1.0, f) * 0.7);
      return c;
    }
    function cliffColor(wx, wy, wz, s, a) {
      var n = K.fbm2(a * 4 + I.seed, wy * 0.04, 3), band = 0.84 + 0.16 * Math.sin(wy * 0.45 + n * 5);
      c.copy(rA).lerp(rB, U.clamp(n * 1.6 - 0.4, 0, 1)).multiplyScalar(band);
      if (s < 0.12) c.lerp(moss, U.clamp((0.12 - s) * 7 * (K.noise2(a * 9, wy * 0.2) * 1.3 - 0.1), 0, 0.85));
      c.multiplyScalar(1 - s * 0.35); c.b += s * 0.03;
      return c;
    }
    // rings: top rings 0..NT (t: centre -> rim), then cliff rings 1..ND
    var rows = [];
    for (var i = 0; i <= NT; i++) {
      var t = 1 - Math.pow(1 - i / NT, 1.35), row = [];
      for (var j2 = 0; j2 < NS; j2++) {
        var a = j2 / NS * PI * 2, R = Rs[j2], lx = Math.cos(a) * R * t, lz = Math.sin(a) * R * t;
        var y = I.topL(lx, lz); if (t > 0.9) y -= Math.pow((t - 0.9) / 0.1, 2) * 1.6;
        pos.push(I.x + lx, I.y + y, I.z + lz);
        var cc = topColor(lx, lz, t); col.push(cc.r, cc.g, cc.b); glow.push(0);
        row.push(pos.length / 3 - 1);
      }
      rows.push(row);
    }
    var edgeY = []; for (var e = 0; e < NS; e++) edgeY.push(pos[rows[NT][e] * 3 + 1]);
    for (var k = 1; k <= ND; k++) {
      var s = k / ND, row2 = [];
      for (var j3 = 0; j3 < NS; j3++) {
        var a2 = j3 / NS * PI * 2, R2 = Rs[j3];
        var prof = (1 - Math.pow(s, 1.15)) * (1 + 0.12 * Math.sin(s * PI)) + (s < 0.06 ? 0.015 : 0);
        var rn = 1 + 0.2 * (K.fbm2(a2 * 2.4 + I.seed, s * 5.5 + I.seed, 3) - 0.5) * 2 + 0.035 * (Math.sin(s * 38 + a2 * 3) > 0.6 ? 1 : 0);
        var rad = k === ND ? 0 : R2 * prof * rn;
        var dep = I.depth * (0.8 + 0.4 * K.fbm2(Math.cos(a2) * 1.7 + I.seed, Math.sin(a2) * 1.7, 2));
        var yy = edgeY[j3] - s * dep - (s < 0.08 ? 0 : 0);
        var wx = I.x + Math.cos(a2) * rad + tilt.x * s * s, wz = I.z + Math.sin(a2) * rad + tilt.z * s * s;
        if (k === ND) { wx = I.x + tilt.x; wz = I.z + tilt.z; yy = I.y - I.depth * 1.02; }
        pos.push(wx, yy, wz);
        var cc2 = cliffColor(wx, yy, wz, s, a2), gl = 0;
        if (vein && K.noise2(a2 * 6 + I.seed, yy * 0.08) > 0.74 && s > 0.15) { cc2.copy(vein); gl = 1.6; }
        col.push(cc2.r, cc2.g, cc2.b); glow.push(gl);
        row2.push(pos.length / 3 - 1);
      }
      rows.push(row2);
    }
    for (var q = 0; q < rows.length - 1; q++) {
      var A = rows[q], Bq = rows[q + 1];
      for (var j4 = 0; j4 < NS; j4++) { var j5 = (j4 + 1) % NS; idx.push(A[j4], A[j5], Bq[j4], A[j5], Bq[j5], Bq[j4]); }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(AR.lin(col), 3));
    g.setAttribute('glow', new THREE.Float32BufferAttribute(glow, 1)); g.setAttribute('sway', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1));
    g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    // top ring 0 is a degenerate fan centre: force its normal up
    var nr = g.attributes.normal; for (var z0 = 0; z0 < NS; z0++) nr.setXYZ(rows[0][z0], 0, 1, 0);
    // the cliff-side of the rim keeps a clean break between grass and rock
    I.rows = rows; I.NS = NS;
    return g;
  }

  /* hanging rock spurs under the isle: break up the smooth cone so the underside reads as rock */
  function spurs(I, SB, r) {
    var B = I.B, rA = C(B.rA), rB = C(B.rB), moss = C(0x4f7a34), n = Math.round(U.clamp(3 + I.r * 0.07, 3, 16));
    for (var k = 0; k < n; k++) {
      var a = r() * PI * 2, s = 0.15 + r() * 0.55, R = I.edgeR(a);
      var prof = (1 - Math.pow(s, 1.15)) * (1 + 0.12 * Math.sin(s * PI)), rad = R * prof * (0.7 + r() * 0.15);
      var L = I.depth * (0.12 + r() * 0.3) * (1 - s * 0.6), w = Math.max(2, Math.min(rad * 0.45, L * (0.22 + r() * 0.12)));
      var x = I.x + Math.cos(a) * rad, z = I.z + Math.sin(a) * rad, y = I.y - s * I.depth;
      var seg = 9, pr = []; for (var q = 0; q <= seg; q++) { var t = q / seg; pr.push([w * Math.pow(1 - t, 0.8) * (0.85 + 0.3 * K.hash2(k * 13 + q, I.seed | 0)) + (q === seg ? 0 : 0.02), -t * L]); }
      pr[seg][0] = 0; pr = pr.reverse().concat([[w * 0.9, w * 0.6], [0, w * 1.1]]);   // ascending y: outward normals
      var g = AR.lathe(pr, 7);
      var pp = g.attributes.position; for (var vi = 0; vi < pp.count; vi++) { var vx = pp.getX(vi), vy = pp.getY(vi), vz = pp.getZ(vi), nn = AR.n3(vx * 0.15 + k, vy * 0.08, vz * 0.15) - 0.5; pp.setXYZ(vi, vx * (1 + nn * 0.7), vy, vz * (1 + nn * 0.7)); }
      g.computeVertexNormals();
      var tilt = (r() - 0.5) * 0.3;
      SB.add(AR.T(g, x, y, z, tilt, r() * 6, -tilt), function (px, py, pz, nx, ny) {
        var nb = K.fbm2(px * 0.05 + I.seed, py * 0.04, 2), band = 0.84 + 0.16 * Math.sin(py * 0.45 + nb * 5);
        var c = rA.clone().lerp(rB, U.clamp(nb * 1.6 - 0.4, 0, 1)).multiplyScalar(band * 0.82);
        if (ny > 0.5) c.lerp(moss, 0.5);
        return c;
      });
    }
  }

  /* ---------------------------------------------------------------- grass: one InstancedMesh per isle */
  var tuftGeo = null, grassMat = null;
  function makeTuft() {
    var pos = [], col = [], sw = [], gl = [], idx = [], r = K.rng(5);
    for (var b = 0; b < 5; b++) {
      var a = r() * PI * 2, h = 0.35 + r() * 0.45, lean = 0.15 + r() * 0.3, ox = (r() - 0.5) * 0.3, oz = (r() - 0.5) * 0.3, w = 0.05 + r() * 0.03, base = pos.length / 3;
      var ca = Math.cos(a), sa = Math.sin(a), px = -sa, pz = ca;
      for (var s = 0; s <= 3; s++) {
        var t = s / 3, ww = w * (1 - t), x = ox + ca * lean * t * t, z = oz + sa * lean * t * t, y = h * t;
        pos.push(x - px * ww, y, z - pz * ww, x + px * ww, y, z + pz * ww);
        var k = 0.45 + t * 0.75; col.push(k, k, k, k, k, k); sw.push(t * t * 0.4, t * t * 0.4); gl.push(0, 0);
      }
      for (var s2 = 0; s2 < 3; s2++) { var q = base + s2 * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('sway', new THREE.Float32BufferAttribute(sw, 1)); g.setAttribute('glow', new THREE.Float32BufferAttribute(gl, 1));
    g.setIndex(idx); g.computeVertexNormals();
    var n = g.attributes.normal; for (var i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.3, 1, n.getZ(i) * 0.3);
    return g;
  }
  function grassFor(I, group, r, q) {
    if (!tuftGeo) { tuftGeo = makeTuft(); grassMat = AR.material({ instanced: true, detail: 0.15, scale: 0.3, side: THREE.DoubleSide, rough: 0.95 }); }
    var area = PI * I.r * I.r, n = Math.floor(area * I.B.grass * q * 0.8);
    if (n < 10) return;
    var m = new THREE.InstancedMesh(tuftGeo.clone(), grassMat, n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new V3(), Pp = new V3(), c = new THREE.Color(), placed = 0;
    var g1 = C(I.B.g1), g2 = C(I.B.g2);
    for (var i = 0; i < n * 2 && placed < n; i++) {
      var a = r() * PI * 2, d = Math.sqrt(r()) * I.r, lx = Math.cos(a) * d, lz = Math.sin(a) * d, x = I.x + lx, z = I.z + lz;
      if (!I.inside(x, z, 0.93)) continue;
      var bad = false; for (var p = 0; p < I.pads.length; p++) { var pd = I.pads[p]; if ((pd.plaza || pd.bare || pd.field) && Math.hypot(lx - pd.x, lz - pd.z) < pd.r + 1) { bad = true; break; } } if (bad) continue;
      var y = I.topY(x, z); if (y == null) continue;
      var s = 0.8 + r() * 0.9; Pp.set(x, y - 0.05, z); Q.setFromAxisAngle(new V3(0, 1, 0), r() * 6.28); S.set(s, s * (0.8 + r() * 0.6), s);
      M.compose(Pp, Q, S); m.setMatrixAt(placed, M);
      c.copy(g1).lerp(g2, U.clamp(K.fbm2(lx * 0.03 + I.seed, lz * 0.03, 3) * 1.4 - 0.2, 0, 1)).multiplyScalar(1.05 + (r() - 0.5) * 0.25); c.convertSRGBToLinear(); m.setColorAt(placed, c);
      placed++;
    }
    m.count = placed; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.geometry.boundingSphere = new THREE.Sphere(new V3(I.x, I.y, I.z), I.r * 1.2);
    m.receiveShadow = true; m.castShadow = false; group.add(m);
  }

  /* ---------------------------------------------------------------- generic dressing: trees, rocks, roots, flowers, debris */
  function dress(I, B, group, r, q) {
    var b = I.B, nTrees = Math.floor(PI * I.r * I.r * b.td * I.trees * q), tries = 0, placed = 0;
    while (placed < nTrees && tries++ < nTrees * 6) {
      var a = r() * PI * 2, d = Math.sqrt(r()) * I.r * 0.9, lx = Math.cos(a) * d, lz = Math.sin(a) * d, x = I.x + lx, z = I.z + lz;
      if (!I.inside(x, z, 0.88)) continue;
      var bad = false; for (var p = 0; p < I.pads.length; p++) { var pd = I.pads[p]; if (Math.hypot(lx - pd.x, lz - pd.z) < pd.r + 3) { bad = true; break; } }
      for (var pp = 0; pp < I.paths.length && !bad; pp++) { var qq = I.paths[pp], ax = qq[2] - qq[0], az = qq[3] - qq[1], L2 = ax * ax + az * az, t = L2 ? U.clamp(((lx - qq[0]) * ax + (lz - qq[1]) * az) / L2, 0, 1) : 0; if (Math.hypot(lx - qq[0] - ax * t, lz - qq[1] - az * t) < qq[4] + 2.5) bad = true; }
      if (bad) continue;
      // trees cluster: skip some by noise
      if (K.fbm2(lx * 0.02 + I.seed, lz * 0.02, 2) < 0.38 && r() < 0.7) continue;
      var y = I.topY(x, z); if (y == null) continue;
      var kind = b.trees[Math.floor(r() * b.trees.length)];
      P.tree(B, x, y, z, kind, 0.8 + r() * 0.7, r);
      AR.cols.push({ x: x, z: z, r: 0.6, y0: y - 1, y1: y + 8 });
      placed++;
    }
    var nRocks = Math.floor(3 + I.r * 0.08 * q);
    for (var k = 0; k < nRocks; k++) {
      var a2 = r() * PI * 2, d2 = (0.5 + r() * 0.48) * I.edgeR(a2), x2 = I.x + Math.cos(a2) * d2, z2 = I.z + Math.sin(a2) * d2, y2 = I.topY(x2, z2); if (y2 == null) continue;
      var lx2 = x2 - I.x, lz2 = z2 - I.z, bad2 = false; for (var p2 = 0; p2 < I.pads.length; p2++) if (Math.hypot(lx2 - I.pads[p2].x, lz2 - I.pads[p2].z) < I.pads[p2].r + 2) bad2 = true; if (bad2) continue;
      var s = 0.6 + r() * 1.6; P.rock(B, x2, y2 - 0.3, z2, s, r, true); if (s > 1.2) AR.cols.push({ x: x2, z: z2, r: s, y0: y2 - 1, y1: y2 + s });
    }
    // flowers: small bright blobs on stems in the grass
    var nf = Math.floor(PI * I.r * I.r * 0.0025 * q);
    for (var f = 0; f < nf; f++) {
      var a3 = r() * PI * 2, d3 = Math.sqrt(r()) * I.r * 0.85, x3 = I.x + Math.cos(a3) * d3, z3 = I.z + Math.sin(a3) * d3, y3 = I.topY(x3, z3); if (y3 == null) continue;
      if (K.noise2((x3 - I.x) * 0.09 + 30, (z3 - I.z) * 0.09) < 0.55) continue;
      var fc = C(b.fl[Math.floor(r() * b.fl.length)]);
      B.leaf.add(AR.T(new THREE.IcosahedronBufferGeometry(0.11, 0), x3, y3 + 0.45, z3), fc, { sway: 0.3, y0: y3, h: 0.5, glow: b.veins ? 0.4 : 0 });
    }
    // hanging roots under the rim
    var nr = Math.floor(6 + I.r * 0.12 * q);
    for (var h = 0; h < nr; h++) {
      var a4 = r() * PI * 2, R4 = I.edgeR(a4) * (0.86 + r() * 0.1), x4 = I.x + Math.cos(a4) * R4, z4 = I.z + Math.sin(a4) * R4, y4 = I.y - 1 - r() * 6, L = 6 + r() * 16;
      B.wood.add(AR.tube([new V3(x4, y4 + 1, z4), new V3(x4 + Math.cos(a4) * 0.8, y4 - L * 0.4, z4 + Math.sin(a4) * 0.8), new V3(x4 + Math.cos(a4) * 0.4 + (r() - 0.5), y4 - L, z4 + Math.sin(a4) * 0.4)], function (t) { return 0.22 * (1 - t * 0.85); }, 4, 7), C(0x5a4a34), { sway: 0.7, y0: y4, h: -L });
      if (r() < 0.5) B.leaf.add(AR.tube([new V3(x4 + 0.5, y4 + 1, z4), new V3(x4 + 0.7, y4 - L * 0.3, z4 + 0.3), new V3(x4 + 0.6, y4 - L * 0.55, z4 + 0.4)], function (t) { return 0.12 * (1 - t * 0.6); }, 4, 6), C(0x4f7a34), { sway: 0.9, y0: y4, h: -L * 0.5 });
    }
    // debris: little rocks that orbit the isle slowly
    if (I.debris !== false) {
      var dg = new THREE.Group(); dg.position.set(I.x, 0, I.z); var DB = new AR.Builder(), nd = 3 + Math.floor(r() * 5 + I.r * 0.03);
      for (var dbi = 0; dbi < nd; dbi++) {
        var a5 = r() * PI * 2, R5 = I.r * (1.12 + r() * 0.45), y5 = I.y - I.depth * (r() * 0.45) + r() * 8, s5 = 1 + r() * (I.r * 0.05);
        var rc = AR.T(AR.blob(1, 0.6, 1.1, dbi + I.seed, 1), Math.cos(a5) * R5, y5, Math.sin(a5) * R5, r(), r(), r(), s5, s5 * 1.2, s5);
        var p5 = rc.attributes.position; for (var vi = 0; vi < p5.count; vi++) if (p5.getY(vi) > y5 + s5 * 0.4) p5.setY(vi, y5 + s5 * 0.4 + (p5.getY(vi) - y5 - s5 * 0.4) * 0.2);
        rc.computeVertexNormals();
        DB.add(rc, function (px, py, pz, nx, ny) { return ny > 0.6 ? C(I.B.g1) : C(I.B.rA).lerp(C(I.B.rB), 0.5).multiplyScalar(0.7 + (py - y5 + s5) / (s5 * 2) * 0.4); });
      }
      var dm = DB.mesh(AR.mats.stone); dm.castShadow = true; dg.add(dm); group.add(dg);
      AR.spinners.push({ obj: dg, axis: 'y', speed: 0.008 + r() * 0.01 });
    }
  }

  /* ---------------------------------------------------------------- towns */
  function npc(id, name, culture, I, lx, lz, yaw, extra) {
    var p = I.local(lx, lz); var o = { id: id, name: name, culture: culture, p: p, yaw: yaw || 0, isle: I.id }; for (var k in (extra || {})) o[k] = extra[k];
    AR.npcSpots.push(o); return o;
  }
  var TOWNS = {
    halcyon: function (I, r) {
      I.pad(0, 0, 30, { plaza: true });
      I.pad(-6, -60, 10, { plaza: true });
      I.pad(-78, 58, 32, { field: true });
      var houses = [], rings = [[54, 8], [80, 10], [106, 11], [132, 8]];
      rings.forEach(function (rg, ri) {
        for (var i = 0; i < rg[1]; i++) {
          var a = i / rg[1] * PI * 2 + ri * 0.37 + (r() - 0.5) * 0.18, rad = rg[0] + (r() - 0.5) * 8, x = Math.cos(a) * rad, z = Math.sin(a) * rad;
          if (Math.abs(a % (PI * 2)) < 0.22 || Math.abs((a % (PI * 2)) - PI * 2) < 0.22) continue;  // the leap avenue east
          if (Math.abs((a % (PI * 2)) - PI) < 0.2) continue;  // the dock avenue west
          if (Math.hypot(x + 78, z - 58) < 40 || Math.hypot(x + 6, z + 60) < 16) continue;
          if (Math.hypot(x, z) > I.edgeR(a) - 14) continue;
          houses.push(I.pad(x, z, 6.5, { bare: true })); I.path(x, z, Math.cos(a) * (rad - 24), Math.sin(a) * (rad - 24), 1.3);
        }
      });
      I.path(0, 0, 0, -60, 2.8);
      var ea = 0, er = I.edgeR(0) - 4, wa = PI, wr = I.edgeR(PI) - 4;
      I.path(0, 0, er, 0, 3); I.path(0, 0, -wr, 0, 3);
      [[54, 1.1], [80, -0.8], [106, 2.4]].forEach(function (q) { I.path(Math.cos(q[1]) * 20, Math.sin(q[1]) * 20, Math.cos(q[1]) * q[0] * 1.2, Math.sin(q[1]) * q[0] * 1.2, 2); });
      var mills = [[96, -84], [-118, -30], [40, 118]].map(function (m) { return I.pad(m[0], m[1], 6, { bare: true }); });
      var pa = -2.05, pr = I.edgeR(pa) - 13, pond = I.pad(Math.cos(pa) * pr, Math.sin(pa) * pr, 9, { dh: -0.9, bare: true });
      var skp = I.pad(22, 20, 4, { plaza: true });
      return function (B, group) {
        var c = I.local(0, 0);
        // plaza: fountain of aether in the middle
        B.stone.add(AR.T(AR.lathe([[6, -0.4], [6, 0.5], [5.4, 0.7], [5.2, 0.3], [0, 0.3]], 32), c.x, c.y, c.z), C(0xe6dcc6), { jit: 0.06 });
        B.stone.add(AR.T(AR.lathe([[0.9, 0], [0.7, 1.4], [1.6, 2.2], [1.7, 2.5], [0.4, 2.6], [0.3, 3.4], [0, 3.6]], 16), c.x, c.y, c.z), C(0xd8ccb2));
        B.glow.add(AR.T(AR.lathe([[0, 0], [0.5, 0.6], [0.6, 1.6], [0, 2.6]], 6), c.x, c.y + 3.3, c.z), C(0x7fe6ff), { glow: 1.8 });
        P.pond(group, c.x, c.y + 0.42, c.z, 5.3);
        AR.cols.push({ x: c.x, z: c.z, r: 6, y0: c.y - 1, y1: c.y + 1 });
        AR.emitters.push({ p: new V3(c.x, c.y + 6, c.z), kind: 'spark' });
        // market around the plaza
        for (var i = 0; i < 6; i++) { var a = i / 6 * PI * 2 + 0.5; if (Math.abs(Math.sin(a)) < 0.2) continue; var p = I.local(Math.cos(a) * 21, Math.sin(a) * 21); P.awning(B, p.x, p.y, p.z, a + PI / 2, [0xd9a441, 0x4f6f9a, 0xc2643a, 0x6a8a5a][i % 4]); AR.cols.push({ x: p.x, z: p.z, r: 2.4, y0: p.y - 1, y1: p.y + 3 }); }
        for (var bn = 0; bn < 10; bn++) { var ba = bn / 10 * PI * 2, bp = I.local(Math.cos(ba) * 29, Math.sin(ba) * 29); P.banner(B, bp.x, bp.y, bp.z, 6, [0xd9a441, 0x3f6fae][bn % 2], ba + PI / 2); }
        // the windkeep
        var wk = I.local(-6, -60); P.windkeep(B, wk.x, wk.y, wk.z, 1);
        houses.forEach(function (h) { var p = I.local(h.x, h.z); P.house(B, p.x, p.y, p.z, 0.9 + r() * 0.4, r, Math.atan2(-h.z, -h.x)); });
        mills.forEach(function (m) { var p = I.local(m.x, m.z); P.mill(B, group, p.x, p.y, p.z, 1, Math.atan2(m.z, m.x)); });
        // field: haystacks + scarecrow-ish wind chimes
        for (var hs = 0; hs < 7; hs++) { var ha = r() * PI * 2, hd = r() * 24, hp = I.local(-78 + Math.cos(ha) * hd, 58 + Math.sin(ha) * hd); B.leaf.add(AR.T(AR.lathe([[0, 0], [1.3, 0.1], [1.4, 0.9], [0.9, 1.8], [0, 2.2]], 12), hp.x, hp.y - 0.1, hp.z, 0, r() * 6, 0), C(0xd8b85a), { jit: 0.3 }); }
        // pond + waterfall off the north rim
        var pp = I.local(pond.x, pond.z); pp.y = I.y + pond.h + 0.5; P.pond(group, pp.x, pp.y, pp.z, 9.5);
        var lip = I.rim(pa, 0.5); P.waterfall(group, lip.x, pp.y - 0.2, lip.z, pa, 3.2, 170);
        for (var st = 0; st < 10; st++) { var sa = st / 10 * PI * 2; P.rock(B, pp.x + Math.cos(sa) * 9.8, pp.y - 0.4, pp.z + Math.sin(sa) * 9.8, 0.7 + r() * 0.6, r, true); }
        // the Leap: a pier off the east rim, toward the Orchard Drifts
        var leap = I.rim(0, 2); var d = P.dock(B, leap.x - 1, leap.y + 0.25, leap.z, 0, 24, 3.2);
        AR.sites.leap = { name: "Halcyon's Leap", p: d.end.clone().add(new V3(0, 1, 0)) };
        P.banner(B, d.end.x - 1, d.end.y, d.end.z - 2, 5, 0xd9a441, 0); P.banner(B, d.end.x - 1, d.end.y, d.end.z + 2, 5, 0xd9a441, 0);
        // the west dock with moored skiffs
        var wd = I.rim(PI, 2); var d2 = P.dock(B, wd.x + 1, wd.y + 0.25, wd.z, PI, 22, 4);
        AR.moored.push({ p: new V3(wd.x - 12, wd.y - 0.2, wd.z + 4.5), yaw: PI, tint: 0x3f6fae }, { p: new V3(wd.x - 18, wd.y - 0.2, wd.z - 4.5), yaw: PI, tint: 0xc2643a });
        var sp = I.local(skp.x, skp.z); AR.skyposts.push(P.skypost(B, group, sp.x, sp.y, sp.z, 'halcyon'));
        AR.sites.halcyon = { name: 'Halcyon Moor', p: c.clone() };
        AR.sites.windkeep = { name: 'The Windkeep', p: wk.clone().add(new V3(7, 0, 0)) };
        // people
        npc('saffi', 'Elder Saffi Vey', 'vellani', I, 3, -60, PI / 2, { role: 'windkeeper' });
        npc('dov', 'Dov Ashlark', 'vellani', I, 12, 6, -2.2, { role: 'trader' });
        npc('pell', 'Pell', 'vellani', I, er - 10, 3, PI, { role: 'kid' });
        AR.wander.push({ isle: I, culture: 'vellani', n: 26, r: 120, plazas: [[0, 0], [-6, -60], [-78, 58]] });
      };
    },
    orchard: function (I, r) {
      var cabin = I.pad(0, 0, 7, { bare: true });
      return function (B, group) {
        // fruit trees in rows
        for (var i = 0; i < 18; i++) { var a = r() * PI * 2, d = 10 + r() * (I.r * 0.6), x = I.x + Math.cos(a) * d, z = I.z + Math.sin(a) * d, y = I.topY(x, z); if (y == null) continue; P.tree(B, x, y, z, i % 3 ? 'rose' : 'amber', 0.75 + r() * 0.3, r); AR.cols.push({ x: x, z: z, r: 0.6, y0: y - 1, y1: y + 7 }); }
        var p = I.local(0, 0); if (I.id === 'orchardA') { P.house(B, p.x, p.y, p.z, 0.85, r, PI); AR.sites.orchard = { name: 'The Orchard Drifts', p: p.clone() }; }
        else for (var k = 0; k < 5; k++) { var hp = I.local((r() - 0.5) * 10, (r() - 0.5) * 10); B.wood.add(AR.T(new THREE.BoxBufferGeometry(1.2, 0.7, 0.8), hp.x, hp.y + 0.35, hp.z, 0, r() * 3, 0), C(0x8a6440)); }
      };
    },
    quietfall: function (I, r) {
      I.pad(0, 0, 16, { plaza: true });
      var loom = I.pad(-34, 20, 7, { bare: true }), hut2 = I.pad(30, 36, 6, { bare: true }), hut3 = I.pad(-10, -42, 6, { bare: true });
      var ponds = [[1.0, 18], [2.6, 16], [-1.0, 16]].map(function (q) { var R = I.edgeR(q[0]) - q[1] - 6; return { a: q[0], pad: I.pad(Math.cos(q[0]) * R, Math.sin(q[0]) * R, q[1] * 0.55, { dh: -0.8, bare: true }) }; });
      I.path(0, 0, -34, 20, 1.6); I.path(0, 0, 30, 36, 1.6); I.path(0, 0, -10, -42, 1.6);
      var skp = I.pad(12, -10, 4, { plaza: true });
      return function (B, group) {
        var c = I.local(0, 0);
        // the shrine of still air: three stacked flared roofs on white posts
        for (var t = 0; t < 3; t++) {
          var R = 8 - t * 2.2, y0 = c.y + t * 4.2;
          for (var i = 0; i < 8; i++) { var a = i / 8 * PI * 2; B.stone.add(AR.T(new THREE.CylinderBufferGeometry(0.25, 0.3, 4.2, 8), c.x + Math.cos(a) * R * 0.75, y0 + 2.1, c.z + Math.sin(a) * R * 0.75), C(0xeee6d6)); }
          B.stone.add(AR.T(AR.lathe([[0, 4.6], [R * 0.5, 4.5], [R * 1.12, 3.9], [R * 1.2, 4.1], [R * 0.6, 5.0], [0, 5.3]], 20), c.x, y0, c.z), C(t % 2 ? 0x3f6fae : 0x5a8a6a));
        }
        B.stone.add(AR.T(AR.lathe([[8.5, -0.5], [8.5, 0.35], [0, 0.35]], 28), c.x, c.y, c.z), C(0xe6dcc6));
        B.glow.add(AR.T(AR.lathe([[0, 0], [0.7, 0.9], [0.8, 2.4], [0, 3.6]], 6), c.x, c.y + 0.4, c.z), C(0x9fe6ff), { glow: 1.8 });
        AR.cols.push({ x: c.x, z: c.z, r: 1.2, y0: c.y - 1, y1: c.y + 4 });
        // Tamsin's loom house + two huts
        [loom, hut2, hut3].forEach(function (h, k) { var p = I.local(h.x, h.z); P.house(B, p.x, p.y, p.z, k ? 0.85 : 1.15, r, Math.atan2(-h.z, -h.x)); });
        var lp = I.local(-34, 20); for (var cl = 0; cl < 4; cl++) P.banner(B, lp.x + 7 + cl * 1.6, lp.y, lp.z - 6, 3.5, [0xd9a441, 0xc2643a, 0x3f6fae, 0x9a7cff][cl], 0.3);
        ponds.forEach(function (q) { var pp = I.local(q.pad.x, q.pad.z); pp.y = I.y + q.pad.h + 0.5; P.pond(group, pp.x, pp.y, pp.z, q.pad.r + 1.5); var lip = I.rim(q.a, 0.5); P.waterfall(group, lip.x, pp.y - 0.2, lip.z, q.a, 2.6 + r() * 1.5, 220); for (var s = 0; s < 8; s++) { var sa = s / 8 * PI * 2; P.rock(B, pp.x + Math.cos(sa) * (q.pad.r + 1.8), pp.y - 0.4, pp.z + Math.sin(sa) * (q.pad.r + 1.8), 0.6 + r() * 0.6, r, true); } });
        var sp = I.local(skp.x, skp.z); AR.skyposts.push(P.skypost(B, group, sp.x, sp.y, sp.z, 'quietfall'));
        AR.sites.quietfall = { name: 'Quietfall', p: c.clone() };
        npc('tamsin', 'Tamsin Orle', 'vellani', I, -26, 18, -0.3, { role: 'weaver' });
        npc('brother', 'Hollis of the Still Air', 'vellani', I, 6, 9, 2.4, { role: 'monk' });
        AR.wander.push({ isle: I, culture: 'vellani', n: 7, r: 50, plazas: [[0, 0], [-34, 20]] });
      };
    },
    brasswind: function (I, r) {
      I.pad(0, 0, 24, { plaza: true, dh: 0 });
      var domes = [], ring = [[52, 7], [86, 9], [118, 7]];
      ring.forEach(function (rg, ri) { for (var i = 0; i < rg[1]; i++) { var a = i / rg[1] * PI * 2 + ri * 0.5 + (r() - 0.5) * 0.2, rad = rg[0] + (r() - 0.5) * 8, x = Math.cos(a) * rad, z = Math.sin(a) * rad; if (Math.abs(Math.sin(a - 2.3)) < 0.25 && Math.cos(a - 2.3) > 0) continue; if (Math.hypot(x, z) > I.edgeR(a) - 14) continue; domes.push(I.pad(x, z, 7.5, { bare: true })); I.path(x, z, x * 0.6, z * 0.6, 1.4); } });
      var hangarPad = I.pad(0, 0, 24, { plaza: true });
      var ga = 2.3, gr = I.edgeR(ga) - 4; I.path(0, 0, Math.cos(ga) * gr, Math.sin(ga) * gr, 3.2);
      var skp = I.pad(-28, -16, 4, { plaza: true });
      return function (B, group) {
        var c = I.local(0, 0);
        P.hangar(B, c.x, c.y, c.z, 0.3, 1);
        domes.forEach(function (h) { var p = I.local(h.x, h.z); P.dome(B, p.x, p.y, p.z, 0.9 + r() * 0.35, r, Math.atan2(-h.z, -h.x)); });
        // pipes running between some domes and the hangar
        for (var k = 0; k < 6; k++) { var h = domes[k * 3 % domes.length], p0 = I.local(h.x * 0.88, h.z * 0.88), p1 = I.local(h.x * 0.55, h.z * 0.55); P.pipe(B, [p0.clone().add(new V3(0, 0.4, 0)), p0.clone().lerp(p1, 0.5).add(new V3(0, 2.6, 0)), p1.clone().add(new V3(0, 0.4, 0))], 0.32); }
        // cranes + fans along the rim
        [0.8, 3.6, 5.2].forEach(function (a) { var p = I.rim(a, 12); P.crane(B, p.x, p.y, p.z, a, 1); });
        [1.6, 4.4].forEach(function (a) { var p = I.rim(a, 22); P.fan(B, group, p.x, p.y, p.z, a, 1.2); });
        // the gate dock (Ilka's course starts here) + the shipwright's dock
        var gd = I.rim(ga, 2); var d = P.dock(B, gd.x - Math.cos(ga), gd.y + 0.25, gd.z - Math.sin(ga), ga, 26, 5);
        AR.sites.gateDock = { name: 'Gate Dock', p: d.end.clone() };
        var sd = I.rim(-0.5, 2); var d2 = P.dock(B, sd.x - Math.cos(-0.5), sd.y + 0.25, sd.z - Math.sin(-0.5), -0.5, 24, 5);
        AR.sites.shipDock = { name: "Gorrick's dock", p: d2.end.clone(), yaw: -0.5, base: sd.clone() };
        AR.moored.push({ p: new V3(d2.end.x - Math.cos(-0.5) * 6 + Math.sin(-0.5) * 6, d2.end.y - 0.2, d2.end.z - Math.sin(-0.5) * 6 - Math.cos(-0.5) * 6), yaw: -0.5 + PI / 2, tint: 0x8a5a3a, big: true });
        for (var bn = 0; bn < 8; bn++) { var ba = bn / 8 * PI * 2, bp = I.local(Math.cos(ba) * 26, Math.sin(ba) * 26); P.banner(B, bp.x, bp.y, bp.z, 6, [0x4f9a86, 0xb8863a][bn % 2], ba + PI / 2); }
        var sp = I.local(skp.x, skp.z); AR.skyposts.push(P.skypost(B, group, sp.x, sp.y, sp.z, 'brasswind'));
        AR.sites.brasswind = { name: 'Brasswind Roost', p: c.clone() };
        npc('gorrick', 'Gorrick Bellweather', 'kith', I, Math.cos(0.3) * 17, Math.sin(0.3) * 17, 0.3 + PI, { role: 'shipwright' });
        var gdl = d.end.clone().sub(new V3(Math.cos(ga) * 4, 0, Math.sin(ga) * 4));
        AR.npcSpots.push({ id: 'ilka', name: 'Ilka Thrane', culture: 'kith', p: gdl, yaw: ga + PI, isle: I.id, role: 'racer' });
        AR.wander.push({ isle: I, culture: 'kith', n: 22, r: 110, plazas: [[0, 0], [Math.cos(ga) * 60, Math.sin(ga) * 60]] });
      };
    },
    thornrest: function (I, r) {
      I.pad(0, 0, 12, { plaza: true });
      var camp = I.pad(28, 14, 7, { bare: true });
      var skp = I.pad(-14, 18, 4, { plaza: true });
      return function (B, group) {
        // the great crystal heart
        var c = I.local(0, 0);
        for (var i = 0; i < 7; i++) { var a = i / 7 * PI * 2, h = 14 + r() * 10, w = 1.6 + r() * 0.8; B.glow.add(AR.T(AR.lathe([[0, 0], [w, h * 0.1], [w * 0.9, h * 0.8], [0, h]], 6), c.x + Math.cos(a) * 3, c.y - 1, c.z + Math.sin(a) * 3, Math.sin(a) * 0.35, r() * 6, -Math.cos(a) * 0.35), C(i % 2 ? 0x9a7cff : 0xc890ff), { glow: 1.6 }); }
        B.glow.add(AR.T(AR.lathe([[0, 0], [3, 3], [2.6, 20], [0, 26]], 6), c.x, c.y - 1, c.z), C(0xb8a0ff), { glow: 1.7 });
        AR.cols.push({ x: c.x, z: c.z, r: 6, y0: c.y - 2, y1: c.y + 26 });
        for (var k = 0; k < 16; k++) { var a2 = r() * PI * 2, d2 = 20 + r() * (I.r * 0.6), x = I.x + Math.cos(a2) * d2, z = I.z + Math.sin(a2) * d2, y = I.topY(x, z); if (y != null) P.crystals(B, x, y, z, 0.8 + r() * 1.6, r); }
        // the scholar's camp: a cloth tent, a desk, lanterns
        var cp = I.local(camp.x, camp.z);
        B.cloth.add(AR.T(AR.lathe([[0, 5], [0.4, 4.6], [3.6, 1.2], [4.4, 0.2]], 10), cp.x, cp.y, cp.z), function (px, py, pz) { return Math.floor((Math.atan2(pz - cp.z, px - cp.x) + PI) * 10 / (PI * 2)) % 2 ? C(0xe8dcc0) : C(0x9a4a3a); }, { sway: 0.15, y0: cp.y, h: 5 });
        B.wood.add(AR.T(new THREE.CylinderBufferGeometry(0.1, 0.1, 5.4, 6), cp.x, cp.y + 2.7, cp.z), C(0x5a4030));
        P.lantern(B, cp.x + 5, cp.y, cp.z + 1, 2.2); P.lantern(B, cp.x - 4, cp.y, cp.z - 3, 2.2);
        AR.cols.push({ x: cp.x, z: cp.z, r: 4.2, y0: cp.y - 1, y1: cp.y + 5 });
        P.monolith(B, I.local(-30, -20).x, I.local(-30, -20).y, I.local(-30, -20).z, 0.4, 1.2);
        var sp = I.local(skp.x, skp.z); AR.skyposts.push(P.skypost(B, group, sp.x, sp.y, sp.z, 'thornrest'));
        AR.sites.thornrest = { name: 'Thornrest', p: c.clone() };
        npc('ammon', 'Ammon Vale, scholar', 'vellani', I, 23, 12, -2.6, { role: 'scholar' });
        AR.lodes.push({ x: c.x, y: c.y + 12, z: c.z, r: 30 });
      };
    },
    hollowmere: function (I, r) {
      var lake = I.pad(0, 0, 34, { dh: -1.4, bare: true });
      var huts = [[44, 10], [-40, 22], [10, -46]].map(function (q) { return I.pad(q[0], q[1], 6, { bare: true }); });
      var skp = I.pad(36, -26, 4, { plaza: true });
      var fallA = 2.2, fr = I.edgeR(fallA) - 12; var fpad = I.pad(Math.cos(fallA) * fr, Math.sin(fallA) * fr, 7, { dh: -1.0, bare: true });
      return function (B, group) {
        var c = I.local(0, 0); c.y = I.y + lake.h + 0.6; P.pond(group, c.x, c.y, c.z, 37);
        huts.forEach(function (h) { var p = I.local(h.x, h.z); P.house(B, p.x, p.y, p.z, 0.8, r, Math.atan2(-h.z, -h.x)); });
        // a fishing pier into the lake
        var pp = I.local(30, 0); P.dock(B, pp.x, c.y + 0.5, pp.z, PI, 14, 2.4);
        var fp = I.local(fpad.x, fpad.z); fp.y = I.y + fpad.h + 0.5; P.pond(group, fp.x, fp.y, fp.z, 8); var lip = I.rim(fallA, 0.5); P.waterfall(group, lip.x, fp.y - 0.2, lip.z, fallA, 4, 240);
        for (var i = 0; i < 26; i++) { var a = i / 26 * PI * 2, d = 36 + r() * 3; P.rock(B, I.x + Math.cos(a) * d, c.y - 0.6, I.z + Math.sin(a) * d, 0.6 + r() * 0.9, r, true); }
        var sp = I.local(skp.x, skp.z); AR.skyposts.push(P.skypost(B, group, sp.x, sp.y, sp.z, 'hollowmere'));
        AR.sites.hollowmere = { name: 'Hollowmere', p: c.clone() };
        npc('mira', 'Mira Fenn', 'vellani', I, 40, 6, PI, { role: 'fisher' });
        AR.wander.push({ isle: I, culture: 'vellani', n: 5, r: 50, plazas: [[44, 10], [-40, 22]] });
      };
    },
    cindral: function (I, r) {
      I.pad(0, 0, 22, { plaza: true });
      var skp = I.pad(30, 30, 4, { plaza: true });
      return function (B, group) {
        var c = I.local(0, 0), lv = c.y;
        // the Spire: four broken tiers of colonnade climbing into the sky
        for (var t = 0; t < 4; t++) {
          var R = 16 - t * 3.2, H = 9 - t;
          B.stone.add(AR.T(AR.lathe([[R + 1.2, -1.5], [R + 1.2, 0], [R + 0.8, 0.6], [0, 0.6]], 32), c.x, lv, c.z), C(MARB()), { jit: 0.08 });
          var n = 10 + 2 * (3 - t);
          for (var i = 0; i < n; i++) { var a = i / n * PI * 2; if (t > 0 && (i % 5 === 2)) continue; P.column(B, c.x + Math.cos(a) * R, lv + 0.6, c.z + Math.sin(a) * R, H, 0.9 - t * 0.1, r, t === 3 && i % 3 === 0); }
          // stairs spiral to the next tier
          for (var s = 0; s < 14 && t < 3; s++) { var sa = t * 1.7 + s * 0.16, sx = c.x + Math.cos(sa) * (R - 2.2), sz = c.z + Math.sin(sa) * (R - 2.2), sy = lv + 0.6 + (s + 1) * (H + 0.6) / 14; B.stone.add(AR.T(new THREE.BoxBufferGeometry(2.6, 0.4, 1.3), sx, sy - 0.2, sz, 0, -sa, 0), C(MARB())); AR.plats.push({ x: sx, z: sz, y: sy, hw: 1.3, hl: 0.7, yaw: sa }); }
          if (t < 3) { B.stone.add(AR.T(AR.lathe([[R + 0.6, 0], [R + 0.6, 0.6], [0, 0.6]], 32), c.x, lv + H + 0.6, c.z), C(MARB())); AR.plats.push({ x: c.x, z: c.z, y: lv + H + 1.2, hw: (R - 3.2 + 1.2) * 0.72, hl: (R - 3.2 + 1.2) * 0.72, yaw: 0, round: R - 3.2 + 1.4 }); }
          lv += H + 0.6;
        }
        // the beacon brazier on top
        var bt = new V3(c.x, lv + 0.6, c.z);
        B.metal.add(AR.T(AR.lathe([[0.6, 0], [0.4, 1.2], [1.8, 2.2], [2.2, 2.6], [1.9, 2.7], [0, 2.4]], 16), bt.x, bt.y, bt.z), C(0xc9a24a));
        AR.cols.push({ x: bt.x, z: bt.z, r: 2.2, y0: bt.y - 0.5, y1: bt.y + 3 });
        AR.sites.beacon = { name: 'The High Light', p: bt.clone().add(new V3(0, 2.8, 0)) };
        // arches + a ring of monoliths on the lower plaza
        [0.4, 2.5, 4.6].forEach(function (a) { var p = I.local(Math.cos(a) * 40, Math.sin(a) * 40); P.arch(B, p.x, p.y + 6, p.z, a + PI / 2, 6.5, 1); });
        for (var m = 0; m < 6; m++) { var ma = m / 6 * PI * 2 + 0.25, mp = I.local(Math.cos(ma) * 58, Math.sin(ma) * 58); if (I.inside(mp.x, mp.z, 0.9)) P.monolith(B, mp.x, mp.y, mp.z, ma, 1); }
        // fallen column drums lying in the grass
        for (var f = 0; f < 6; f++) { var fa = r() * PI * 2, fp = I.local(Math.cos(fa) * (26 + r() * 20), Math.sin(fa) * (26 + r() * 20)); B.stone.add(AR.T(new THREE.CylinderBufferGeometry(0.6, 0.6, 1.8, 14), fp.x, fp.y + 0.3, fp.z, PI / 2, r() * 6, 0), C(MARB()), { jit: 0.15 }); }
        var sp = I.local(skp.x, skp.z); AR.skyposts.push(P.skypost(B, group, sp.x, sp.y, sp.z, 'cindral'));
        AR.sites.cindral = { name: 'Cindral Spire', p: c.clone() };
        AR.cindralTop = bt.clone();
      };
    },
    ruin: function (I, r) {
      return function (B) {
        var n = 1 + Math.floor(r() * 3);
        for (var i = 0; i < n; i++) { var a = r() * PI * 2, d = r() * I.r * 0.5, p = I.local(Math.cos(a) * d, Math.sin(a) * d); if (r() < 0.5) P.arch(B, p.x, p.y + 5, p.z, r() * PI, 5, 0.8); else P.column(B, p.x, p.y, p.z, 4 + r() * 6, 0.9, r, r() < 0.6); }
        if (r() < 0.6) { var mp = I.local(0, 0); P.monolith(B, mp.x, mp.y, mp.z, r() * 6, 1); }
      };
    },
    crystalWild: function (I, r) { return function (B) { for (var k = 0; k < 5; k++) { var a = r() * PI * 2, d = r() * I.r * 0.7, p = I.local(Math.cos(a) * d, Math.sin(a) * d); P.crystals(B, p.x, p.y, p.z, 0.8 + r() * 1.4, r); } }; },
    lode: function (I, r) { return function (B) { var p = I.local(0, 0); P.crystals(B, p.x, p.y, p.z, 1.6, r, 3); AR.lodes.push({ x: p.x, y: p.y + 10, z: p.z, r: 34 }); }; }
  };
  function MARB() { return 0xe9e1d0; }

  /* ---------------------------------------------------------------- the world layout */
  var WORLD = [
    { id: 'halcyon', name: 'Halcyon Moor', x: 0, y: 300, z: 0, r: 190, depth: 230, biome: 'vellani', hills: 4, town: 'halcyon', trees: 0.8 },
    { id: 'sill', name: 'The Sill', x: -60, y: 304, z: 250, r: 36, biome: 'meadow', hills: 2 },
    { id: 'orchardA', name: 'Orchard Drifts', x: 280, y: 262, z: -110, r: 56, biome: 'meadow', hills: 2, town: 'orchard', trees: 0.3 },
    { id: 'orchardB', name: 'Orchard Drifts', x: 368, y: 254, z: -40, r: 42, biome: 'meadow', hills: 2, town: 'orchard', trees: 0.3 },
    { id: 'orchardC', name: 'Orchard Drifts', x: 352, y: 248, z: -190, r: 38, biome: 'meadow', hills: 2, town: 'orchard', trees: 0.3 },
    { id: 'quietfall', name: 'Quietfall', x: 520, y: 520, z: -260, r: 120, depth: 280, biome: 'grove', hills: 5, town: 'quietfall' },
    { id: 'brasswind', name: 'Brasswind Roost', x: 1050, y: 330, z: 480, r: 170, depth: 200, biome: 'kith', hills: 3, town: 'brasswind', trees: 0.6 },
    { id: 'thornrest', name: 'Thornrest', x: -720, y: 430, z: -520, r: 115, depth: 200, biome: 'crystal', hills: 6, town: 'thornrest' },
    { id: 'hollowmere', name: 'Hollowmere', x: -900, y: 260, z: 320, r: 135, depth: 190, biome: 'grove', hills: 3, town: 'hollowmere' },
    { id: 'cindral', name: 'Cindral Spire', x: -220, y: 780, z: -1020, r: 92, depth: 260, biome: 'ruin', hills: 2, town: 'cindral' },
    // the Gale Teeth: tall narrow rock spires
    { id: 'tooth1', name: 'The Gale Teeth', x: 640, y: 420, z: -820, r: 28, depth: 300, biome: 'rock', hills: 2 },
    { id: 'tooth2', x: 700, y: 380, z: -740, r: 22, depth: 260, biome: 'rock', hills: 1 },
    { id: 'tooth3', x: 590, y: 470, z: -700, r: 24, depth: 330, biome: 'rock', hills: 1 },
    { id: 'tooth4', x: 760, y: 450, z: -870, r: 20, depth: 300, biome: 'rock', hills: 1 },
    // Lodestone Reef: a scatter of small low-gravity rocks
    { id: 'reef1', name: 'Lodestone Reef', x: -360, y: 450, z: 600, r: 24, biome: 'crystal', hills: 1, town: 'lode', debris: true },
    { id: 'reef2', x: -300, y: 490, z: 660, r: 16, biome: 'crystal', hills: 1, town: 'lode' },
    { id: 'reef3', x: -420, y: 520, z: 680, r: 14, biome: 'crystal', hills: 1 },
    { id: 'reef4', x: -330, y: 560, z: 560, r: 18, biome: 'crystal', hills: 1, town: 'lode' },
    { id: 'reef5', x: -440, y: 600, z: 590, r: 12, biome: 'crystal', hills: 1 },
    { id: 'reef6', x: -380, y: 650, z: 640, r: 15, biome: 'crystal', hills: 1, town: 'lode' }
  ];
  /* wild isles scattered between, kept clear of the named ones */
  function scatterWild(r) {
    var biomes = ['meadow', 'meadow', 'grove', 'rock', 'ruin', 'crystal', 'meadow', 'grove'], n = 0, tries = 0;
    while (n < 26 && tries++ < 600) {
      var x = (r() - 0.5) * 2900, z = (r() - 0.5) * 2900, rad = 22 + r() * 60, y = 160 + r() * 520;
      var ok = WORLD.every(function (w) { return Math.hypot(w.x - x, w.z - z) > w.r + rad + 70 || Math.abs(w.y - y) > Math.max(w.depth || w.r * 1.15, rad * 1.2) + 60; });
      if (!ok) continue;
      var bi = biomes[Math.floor(r() * biomes.length)];
      WORLD.push({ id: 'wild' + n, x: x, y: y, z: z, r: rad, biome: bi, hills: 1 + r() * 4, town: bi === 'ruin' ? 'ruin' : bi === 'crystal' ? 'crystalWild' : null });
      n++;
    }
  }

  /* ---------------------------------------------------------------- build it all */
  AR.buildIsles = function (scene, quality) {
    var q = quality || 1, r = K.rng(1337);
    scatterWild(r);
    var root = new THREE.Group(); scene.add(root); AR.isleRoot = root;
    var SB = new AR.Builder(), sr = K.rng(4711);
    WORLD.forEach(function (o) {
      var I = Isle(o); AR.isles.push(I);
      var rr = K.rng(Math.floor(I.seed * 1000) + 7);
      var decorate = I.town && TOWNS[I.town] ? TOWNS[I.town](I, rr) : null;
      var group = new THREE.Group(); group.name = I.id; root.add(group); I.group = group;
      var terrain = new THREE.Mesh(isleGeometry(I, rr), AR.mats.ground); terrain.castShadow = true; terrain.receiveShadow = true; group.add(terrain); I.mesh = terrain;
      var B = P.buckets(), detail = new THREE.Group(), grass = new THREE.Group(); group.add(detail); group.add(grass); I.detail = detail; I.grass = grass;
      if (decorate) decorate(B, group);
      dress(I, B, detail, rr, q);
      P.flush(B, detail);
      grassFor(I, grass, rr, q);
      spurs(I, SB, sr);
    });
    var spm = SB.mesh(AR.mats.ground); spm.castShadow = true; spm.receiveShadow = true; spm.frustumCulled = false; root.add(spm);
    // rope bridges through the orchard and to the Sill
    var g = new THREE.Group(); root.add(g); var BB = P.buckets();
    function link(a, b, sag) { var A = AR.isle(a), Bi = AR.isle(b); var ang = Math.atan2(Bi.z - A.z, Bi.x - A.x); var pa = A.rim(ang, 3), pb = Bi.rim(ang + PI, 3); P.bridge(BB, pa, pb, sag); }
    link('orchardA', 'orchardB', 4); link('orchardA', 'orchardC', 3.5); link('halcyon', 'sill', 3);
    P.flush(BB, g);
    buildShards(scene, r);
    buildGates(scene);
    buildAir();
  };
  /* distance culling: trees, houses and grass only draw near the camera (terrain always draws) */
  var lodT = 0;
  AR.updateLOD = function (dt, cam, far) {
    lodT -= dt; if (lodT > 0) return; lodT = 0.25;
    var F = far || 950;
    for (var i = 0; i < AR.isles.length; i++) {
      var I = AR.isles[i], d = Math.sqrt((cam.x - I.x) * (cam.x - I.x) + (cam.y - I.y) * (cam.y - I.y) * 0.5 + (cam.z - I.z) * (cam.z - I.z)) - I.r;
      I.detail.visible = d < F; I.grass.visible = d < F * 0.24;
    }
  };
  AR.isle = function (id) { for (var i = 0; i < AR.isles.length; i++) if (AR.isles[i].id === id) return AR.isles[i]; return null; };

  /* ---------------------------------------------------------------- the air: thermals, wind rivers, lodestones */
  function buildAir() {
    var orc = AR.isle('orchardB');
    AR.addThermal(448, -130, 34, 150, 560, 24);          // Orchard -> Quietfall
    AR.addThermal(-110, -880, 40, 380, 840, 30);         // up to Cindral
    AR.addThermal(-620, -380, 30, 250, 520, 20);         // Thornrest's skirt
    AR.addThermal(860, 640, 30, 180, 420, 18);
    AR.addThermal(-760, 160, 30, 120, 330, 18);
    AR.addThermal(220, 330, 26, 120, 380, 18);
    AR.addThermal(660, -790, 26, 200, 520, 22);           // inside the Gale Teeth
    AR.addRiver('The Long Breath', [[600, 540, -230], [720, 500, -150], [860, 450, 20], [950, 400, 220], [980, 370, 360]], 16, 46);
    AR.addRiver('The Westward Reel', [[-190, 320, 60], [-420, 320, 200], [-700, 300, 280], [-860, 360, 80], [-780, 440, -300], [-560, 560, -620], [-320, 720, -880]], 16, 44);
    AR.addRiver('The Low Loop', [[860, 360, 560], [620, 300, 700], [300, 260, 560], [120, 250, 300], [200, 270, 160]], 14, 40);
    AR.buildAirFx(AR.isleRoot);
  }

  /* ---------------------------------------------------------------- aether shards (collectibles) */
  var shardMesh = null, shardM = new THREE.Matrix4(), shardQ = new THREE.Quaternion(), shardS = new V3(1, 1, 1), shardE = new THREE.Euler();
  function buildShards(scene, r) {
    var list = [];
    function add(x, y, z, tag) { list.push({ p: new V3(x, y, z), tag: tag || '' }); }
    AR.isles.forEach(function (I) {
      // on top, away from the middle
      var n = I.r > 100 ? 2 : 1;
      for (var i = 0; i < n; i++) { var a = r() * PI * 2, d = (0.4 + r() * 0.45) * I.edgeR(a), x = I.x + Math.cos(a) * d, z = I.z + Math.sin(a) * d, y = I.topY(x, z); if (y != null) add(x, y + 1.4, z, 'top'); }
      // under the isle, near the tip of the rock (vertical exploration)
      if (I.r > 30 && r() < 0.55) add(I.x + (r() - 0.5) * 6, I.y - I.depth * (0.55 + r() * 0.2), I.z + (r() - 0.5) * 6, 'under');
    });
    AR.thermals.forEach(function (t) { add(t.x, t.top - 10, t.z, 'thermal'); add(t.x + 8, (t.top + t.bottom) / 2, t.z - 6, 'thermal'); });
    AR.rivers.forEach(function (R) { for (var k = 1; k < 5; k++) { var p = R.curve.getPointAt(k / 5); add(p.x, p.y, p.z, 'river'); } });
    if (AR.cindralTop) add(AR.cindralTop.x + 4, AR.cindralTop.y + 3, AR.cindralTop.z, 'top');
    AR.shards = list.map(function (s, i) { s.id = i; s.taken = false; s.phase = r() * 6; return s; });
    var g = AR.lathe([[0, -0.9], [0.32, -0.25], [0.3, 0.3], [0, 1.0]], 6);
    var b = new AR.Builder(); b.add(g, C(0x9ff2ff), { glow: 1.8 }); b.add(AR.T(AR.lathe([[0, -0.5], [0.16, -0.1], [0.15, 0.2], [0, 0.55]], 5), 0.35, -0.3, 0.1, 0.3, 0, 0.5), C(0xc8a0ff), { glow: 1.8 });
    shardMesh = new THREE.InstancedMesh(b.geometry(), AR.material({ instanced: true, detail: 0, glow: 2.6, rough: 0.1 }), list.length);
    shardMesh.frustumCulled = false; scene.add(shardMesh);
    AR.shardMesh = shardMesh;
    AR.updateShards(0, 0);
  }
  AR.updateShards = function (dt, t) {
    if (!shardMesh) return;
    for (var i = 0; i < AR.shards.length; i++) {
      var s = AR.shards[i];
      if (s.taken) { shardM.makeScale(0, 0, 0); shardMesh.setMatrixAt(i, shardM); continue; }
      shardE.set(0.2, t * 1.4 + s.phase, 0.15); shardQ.setFromEuler(shardE);
      var sc = 1.2 + Math.sin(t * 3 + s.phase) * 0.08; shardS.set(sc, sc, sc);
      shardM.compose(new V3(s.p.x, s.p.y + Math.sin(t * 1.7 + s.phase) * 0.35, s.p.z), shardQ, shardS); shardMesh.setMatrixAt(i, shardM);
    }
    shardMesh.instanceMatrix.needsUpdate = true;
  };

  /* ---------------------------------------------------------------- the Gale Circuit: Ilka's gate course */
  var GATE_PTS = [[930, 352, 330], [760, 330, 520], [560, 300, 470], [400, 285, 270], [250, 300, 210], [300, 330, 60], [448, 360, -40], [448, 470, -130], [620, 560, -330], [740, 500, -150], [870, 450, 20], [960, 395, 240], [985, 365, 390]];
  function buildGates(scene) {
    var geo = P.gateGeo(), mat = AR.mats.stone;
    var glowGeo = new THREE.TorusBufferGeometry(8.1, 0.18, 6, 64);
    GATE_PTS.forEach(function (q, i) {
      var p = new V3(q[0], q[1], q[2]), nx = GATE_PTS[Math.min(i + 1, GATE_PTS.length - 1)], pv = GATE_PTS[Math.max(i - 1, 0)];
      var dir = new V3(nx[0] - pv[0], nx[1] - pv[1], nx[2] - pv[2]).normalize();
      var g = new THREE.Group(); g.position.copy(p); g.lookAt(p.clone().add(dir));
      var m = new THREE.Mesh(geo, mat); m.castShadow = true; g.add(m);
      var gm = new THREE.MeshBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
      var ring = new THREE.Mesh(glowGeo, gm); g.add(ring);
      g.visible = false; scene.add(g);
      AR.gates.push({ p: p, dir: dir, g: g, ring: ring, mat: gm });
    });
  }

  /* ---------------------------------------------------------------- queries */
  /* the highest walkable surface under (x, z) that is no more than `step` above yRef */
  var groundOut = { y: -1e9, kind: null, isle: null, plat: null, mover: null };
  AR.groundProviders = [];
  AR.ground = function (x, y, z, step) {
    var best = -1e9, kind = null, isle = null, mover = null, lim = y + (step == null ? 1.2 : step);
    for (var i = 0; i < AR.isles.length; i++) {
      var I = AR.isles[i], dx = x - I.x, dz = z - I.z; if (dx * dx + dz * dz > I.r * I.r * 1.6) continue;
      var ty = I.topY(x, z); if (ty != null && ty <= lim && ty > best) { best = ty; kind = 'isle'; isle = I; }
    }
    for (var p = 0; p < AR.plats.length; p++) {
      var pl = AR.plats[p], ex = x - pl.x, ez = z - pl.z, inside;
      if (pl.round) inside = ex * ex + ez * ez < pl.round * pl.round;
      else { var c = Math.cos(pl.yaw), s = Math.sin(pl.yaw), u = ex * c + ez * s, v = -ex * s + ez * c; inside = Math.abs(u) < pl.hw && Math.abs(v) < pl.hl; }
      if (inside && pl.y <= lim && pl.y > best) { best = pl.y; kind = 'plat'; }
    }
    for (var b = 0; b < AR.bridges.length; b++) {
      var br = AR.bridges[b], ax = br.b.x - br.a.x, az = br.b.z - br.a.z, L2 = ax * ax + az * az, t = ((x - br.a.x) * ax + (z - br.a.z) * az) / L2;
      if (t < 0 || t > 1) continue;
      var px = br.a.x + ax * t, pz = br.a.z + az * t; if ((x - px) * (x - px) + (z - pz) * (z - pz) > br.w * br.w) continue;
      var by = br.a.y + (br.b.y - br.a.y) * t - br.sag * 4 * t * (1 - t);
      if (by <= lim && by > best) { best = by; kind = 'bridge'; }
    }
    for (var gp = 0; gp < AR.groundProviders.length; gp++) { var gr = AR.groundProviders[gp](x, z, lim); if (gr && gr.y > best) { best = gr.y; kind = 'mover'; mover = gr; } }
    groundOut.y = best; groundOut.kind = kind; groundOut.isle = isle; groundOut.mover = mover;
    return groundOut;
  };
  /* push a sphere (p, rad) out of cylinders; returns true if it hit */
  AR.pushCols = function (p, rad, h) {
    var hit = false;
    for (var i = 0; i < AR.cols.length; i++) {
      var c = AR.cols[i]; if (p.y + (h || 0) < c.y0 || p.y > c.y1) continue;
      var dx = p.x - c.x, dz = p.z - c.z, d2 = dx * dx + dz * dz, rr = c.r + rad;
      if (d2 < rr * rr) { var d = Math.sqrt(d2) || 0.001; p.x = c.x + dx / d * rr; p.z = c.z + dz / d * rr; hit = true; }
    }
    return hit;
  };
  /* push a sphere out of island rock (top surface + cliff underside). Returns the push normal or null */
  var pushN = new V3();
  AR.pushIsles = function (p, rad) {
    var hit = null;
    for (var i = 0; i < AR.isles.length; i++) {
      var I = AR.isles[i], dx = p.x - I.x, dz = p.z - I.z, rr = Math.sqrt(dx * dx + dz * dz);
      if (rr > I.r * 1.3 + rad) continue;
      var a = Math.atan2(dz, dx), R = I.edgeR(a), topY = I.topY(p.x, p.z);
      if (topY != null && p.y < topY + rad && p.y > I.y - 6) { var push = topY + rad - p.y; if (push < rad * 2.5 + 4) { p.y += push; pushN.set(0, 1, 0); hit = pushN; continue; } }
      var s = (I.y - p.y) / I.depth;
      if (s > -0.02 && s < 1) {
        var prof = (1 - Math.pow(Math.max(0, s), 1.15)) * (1 + 0.12 * Math.sin(s * PI)) * 0.92, Rb = R * prof;
        if (rr < Rb + rad) {
          if (s < 0.04 && topY != null) { p.y = topY + rad; pushN.set(0, 1, 0); }
          else { var k = (Rb + rad) / (rr || 0.01); p.x = I.x + dx * k; p.z = I.z + dz * k; pushN.set(dx, 0, dz).normalize(); }
          hit = pushN;
        }
      }
    }
    return hit;
  };
  /* is there clear sky straight down to the cloud sea? (for the altimeter / fall warnings) */
  AR.nearestIsle = function (p) { var best = null, bd = 1e9; AR.isles.forEach(function (I) { if (!I.name) return; var d = Math.hypot(p.x - I.x, p.z - I.z) - I.r; if (d < bd) { bd = d; best = I; } }); return best; };
})();
