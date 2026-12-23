/* =====================================================================================
   PELAGIC FRONTIER · model: the sculpting tools and every hero model (diver, Wren, animals).
   Everything is generated here: no model files.

   PF.loft(o)      a smooth body from cross-sections, nose at +z (sharks, whales, hulls, pods)
   PF.fin(o)       a tapered foil: fins, flukes, wings, rudders
   PF.sculpt(o)    clay modelling: blends rounded limbs into one skin (surface nets), with bone weights
   PF.mergeC(l)    merge that keeps each part's own vertex colours and glow
   PF.Models       shark, dolphin, manta, turtle, angler, fish, thalassid, vastback, diver, wren
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, PF = window.PF, PI = Math.PI, V3 = THREE.Vector3, X = K.xf, C = new THREE.Color();
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ss(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  function mix(a, b, t) { return a + (b - a) * t; }
  var hexC = {}; function rgb(h) { return hexC[h] || (hexC[h] = (C.set(h), [C.r, C.g, C.b])); }
  function mixC(a, b, t) { a = a.length ? a : rgb(a); b = b.length ? b : rgb(b); return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]; }
  PF.mixC = mixC;

  /* st: [[z, halfWidth, up, down, yOffset], ...] any order along z. paint(x, y, z, angle, t) -> hex | [r,g,b] | [r,g,b,glow] */
  PF.loft = function (o) {
    var st = o.st, n = st.length, rings = o.rings || 48, seg = o.seg || 32, pw = o.pow || 1, pos = [], col = [], em = [], uv = [], idx = [];
    function cr(k, t) {   // Catmull-Rom through the stations
      var f = t * (n - 1), i = Math.min(n - 2, Math.floor(f)), u = f - i, a = st[Math.max(0, i - 1)][k] || 0, b = st[i][k] || 0, c = st[i + 1][k] || 0, d = st[Math.min(n - 1, i + 2)][k] || 0;
      return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
    }
    for (var r = 0; r <= rings; r++) {
      var t = r / rings, z = cr(0, t), w = Math.max(0.0008, cr(1, t)), up = Math.max(0.0008, cr(2, t)), dn = Math.max(0.0008, cr(3, t)), yo = cr(4, t);
      for (var s = 0; s <= seg; s++) {
        var a = s / seg * PI * 2, ca = Math.cos(a), sa = Math.sin(a), x = w * Math.sign(ca) * Math.pow(Math.abs(ca), pw), y = (sa > 0 ? up : dn) * Math.sign(sa) * Math.pow(Math.abs(sa), pw) + yo, zz = z;
        if (o.shape) { var q = o.shape(x, y, zz, a, t); x = q[0]; y = q[1]; zz = q[2]; }
        pos.push(x, y, zz); uv.push(s / seg, t);
        var c = o.paint ? o.paint(x, y, zz, a, t) : 0xffffff; if (!c.length) c = rgb(c); col.push(c[0], c[1], c[2]); em.push(c[3] || 0);
      }
    }
    var W = seg + 1, flip = st[0][0] > st[n - 1][0];
    for (r = 0; r < rings; r++) for (s = 0; s < seg; s++) { var A = r * W + s, B = A + 1, D = A + W, E = D + 1; if (flip) idx.push(A, D, B, B, D, E); else idx.push(A, B, D, B, E, D); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('emissive', new THREE.Float32BufferAttribute(em, 1)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    var nn = g.attributes.normal; for (r = 0; r <= rings; r++) { var i0 = r * W, i1 = i0 + seg, nx = nn.getX(i0) + nn.getX(i1), ny = nn.getY(i0) + nn.getY(i1), nz = nn.getZ(i0) + nn.getZ(i1), l = Math.hypot(nx, ny, nz) || 1; nn.setXYZ(i0, nx / l, ny / l, nz / l); nn.setXYZ(i1, nx / l, ny / l, nz / l); }
    return g;
  };

  /* root (leading edge at the body), span (vector to the tip), chord at root and tip, sweep (how far the tip drifts back, extra curve) */
  PF.fin = function (o) {
    var R = o.root, S = o.span, nS = o.ns || 10, nC = o.nc || 8, th = o.thick || 0.06, pos = [], col = [], em = [], uv = [], idx = [], sv = new V3(S[0], S[1], S[2]), back = new V3(0, 0, -1), nrm = new V3().crossVectors(sv, back).normalize();
    var W = (nC + 1) * 2;
    for (var i = 0; i <= nS; i++) {
      var s = i / nS, ch = mix(o.c0, o.c1, Math.pow(s, o.cp || 1)) * (s > 0.8 ? Math.sqrt(Math.max(0.0, 1 - Math.pow((s - 0.8) / 0.2, 2) * 0.92)) : 1), sw = (o.curve || 0) * s * s, tk = th * (1 - s * 0.82), dr = (o.droop || 0) * s * s;
      for (var side = 0; side < 2; side++) for (var j = 0; j <= nC; j++) {
        var u = j / nC, prof = (1.35 * Math.sqrt(u) - 0.55 * u - 0.8 * u * u) * tk * ch / Math.max(o.c0, 0.001) * (side ? -1 : 1), notch = o.notch ? Math.sin(s * PI) * u * o.notch : 0;
        var x = R[0] + S[0] * s + nrm.x * prof, y = R[1] + S[1] * s + nrm.y * prof - dr, z = R[2] + S[2] * s - sw - u * ch + notch;
        pos.push(x, y, z); uv.push(u, s); var c = o.paint ? o.paint(x, y, z, s, u) : (o.color == null ? 0xffffff : o.color); if (!c.length) c = rgb(c); col.push(c[0], c[1], c[2]); em.push(c[3] || 0);
      }
    }
    for (i = 0; i < nS; i++) for (side = 0; side < 2; side++) for (j = 0; j < nC; j++) { var a = i * W + side * (nC + 1) + j, b = a + 1, c2 = a + W, d = c2 + 1; if (side) idx.push(a, b, c2, b, d, c2); else idx.push(a, c2, b, b, c2, d); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('emissive', new THREE.Float32BufferAttribute(em, 1)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };

  PF.mergeC = function (items) {
    var L = items.map(function (it) { return it.geo ? it : { geo: it }; }), g = K.merge(L), col = g.attributes.color, em = g.attributes.emissive, o = 0;
    L.forEach(function (it) {
      var G = it.geo, ix = G.index, n = ix ? ix.count : G.attributes.position.count, sc = G.attributes.color, se = G.attributes.emissive;
      if (it.color == null && sc) for (var i = 0; i < n; i++) { var v = ix ? ix.getX(i) : i; col.setXYZ(o + i, sc.getX(v), sc.getY(v), sc.getZ(v)); if (se) em.setX(o + i, se.getX(v)); }
      o += n;
    });
    return g;
  };
  function mirror(g) { var m = g.clone(); m.scale(-1, 1, 1); if (m.index) { var a = m.index.array; for (var i = 0; i < a.length; i += 3) { var t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } } m.computeVertexNormals(); return m; }
  PF.mirrorGeo = mirror;
  function both(g) { return [{ geo: g }, { geo: mirror(g) }]; }
  function eye(x, y, z, r, iris) { return [-1, 1].reduce(function (l, sd) { l.push({ geo: X(new THREE.SphereGeometry(r, 14, 10), sd * x, y, z), color: iris || 0x0a0c0e }); return l; }, []); }

  /* clay: prims [{a:[x,y,z], b:[x,y,z], r1, r2, k, fz, bone, sub}] ; box [x0,y0,z0,x1,y1,z1]; h = cell size */
  PF.sculpt = function (o) {
    var B = o.box, h = o.h, nx = Math.ceil((B[3] - B[0]) / h) + 1, ny = Math.ceil((B[4] - B[1]) / h) + 1, nz = Math.ceil((B[5] - B[2]) / h) + 1, N = nx * ny * nz, D = new Float32Array(N).fill(9);
    function dist(p, x, y, z) {
      var fz = p.fz || 1, ax = p.a[0], ay = p.a[1], az = p.a[2], bx = p.b[0] - ax, by = p.b[1] - ay, bz = (p.b[2] - az) / fz, px = x - ax, py = y - ay, pz = (z - az) / fz, q = bx * bx + by * by + bz * bz, t = q > 1e-9 ? clamp((px * bx + py * by + pz * bz) / q, 0, 1) : 0;
      px -= bx * t; py -= by * t; pz -= bz * t; return (Math.sqrt(px * px + py * py + pz * pz) - mix(p.r1, p.r2, t)) * Math.min(1, fz * 0.5 + 0.5);
    }
    o.prims.forEach(function (p) {
      var m = Math.max(p.r1, p.r2) + (p.k || 0.03) + h * 3, lo = [0, 1, 2].map(function (i) { return Math.min(p.a[i], p.b[i]) - m; }), hi = [0, 1, 2].map(function (i) { return Math.max(p.a[i], p.b[i]) + m; });
      var i0 = Math.max(0, Math.floor((lo[0] - B[0]) / h)), i1 = Math.min(nx - 1, Math.ceil((hi[0] - B[0]) / h)), j0 = Math.max(0, Math.floor((lo[1] - B[1]) / h)), j1 = Math.min(ny - 1, Math.ceil((hi[1] - B[1]) / h)), k0 = Math.max(0, Math.floor((lo[2] - B[2]) / h)), k1 = Math.min(nz - 1, Math.ceil((hi[2] - B[2]) / h)), kk = p.k || 0.03;
      for (var k = k0; k <= k1; k++) for (var j = j0; j <= j1; j++) for (var i = i0; i <= i1; i++) {
        var at = (k * ny + j) * nx + i, d = dist(p, B[0] + i * h, B[1] + j * h, B[2] + k * h), c = D[at];
        if (p.sub) { var q2 = clamp(0.5 - 0.5 * (c + d) / kk, 0, 1); D[at] = mix(c, -d, q2) + kk * q2 * (1 - q2); }
        else { var q1 = clamp(0.5 + 0.5 * (d - c) / kk, 0, 1); D[at] = mix(d, c, q1) - kk * q1 * (1 - q1); }
      }
    });
    // surface nets: one vertex per crossed cell, quads across crossed edges
    var vid = new Int32Array(N).fill(-1), pos = [], idx = [], OFF = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1], ED = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    for (var k = 0; k < nz - 1; k++) for (var j = 0; j < ny - 1; j++) for (var i = 0; i < nx - 1; i++) {
      var at = (k * ny + j) * nx + i, m = 0; for (var c = 0; c < 8; c++) if (D[at + OFF[c]] < 0) m |= 1 << c; if (m === 0 || m === 255) continue;
      var sx = 0, sy = 0, sz = 0, n = 0;
      for (var e = 0; e < 12; e++) { var a = ED[e][0], b = ED[e][1]; if (((m >> a) & 1) === ((m >> b) & 1)) continue; var da = D[at + OFF[a]], db = D[at + OFF[b]], t = da / (da - db); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
      vid[at] = pos.length / 3; pos.push(B[0] + (i + sx / n) * h, B[1] + (j + sy / n) * h, B[2] + (k + sz / n) * h);
    }
    function quad(a, b, c, d, f) { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c); }
    var sX = 1, sY = nx, sZ = nx * ny;
    for (k = 1; k < nz - 1; k++) for (j = 1; j < ny - 1; j++) for (i = 1; i < nx - 1; i++) {
      at = (k * ny + j) * nx + i; var s0 = D[at] < 0;
      if (s0 !== D[at + sX] < 0) quad(vid[at - sY - sZ], vid[at - sZ], vid[at], vid[at - sY], s0);
      if (s0 !== D[at + sY] < 0) quad(vid[at - sX - sZ], vid[at - sX], vid[at], vid[at - sZ], s0);
      if (s0 !== D[at + sZ] < 0) quad(vid[at - sX - sY], vid[at - sY], vid[at], vid[at - sX], s0);
    }
    var g = new THREE.BufferGeometry(), nv = pos.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    var col = new Float32Array(nv * 3), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), nr = g.attributes.normal;
    for (var v = 0; v < nv; v++) {
      var x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], cc = o.paint ? o.paint(x, y, z, nr.getX(v), nr.getY(v), nr.getZ(v)) : 0xffffff; if (!cc.length) cc = rgb(cc); col[v * 3] = cc[0]; col[v * 3 + 1] = cc[1]; col[v * 3 + 2] = cc[2];
      if (!o.bones) continue;
      var w = {}; o.prims.forEach(function (p) { if (p.sub || p.bone == null) return; var q = Math.exp(-Math.max(dist(p, x, y, z), -0.03) / (o.soft || 0.016)); if (!(w[p.bone] > q)) w[p.bone] = q; });
      var top = Object.keys(w).map(function (kk) { return [o.bones[kk], w[kk]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 4), sum = top.reduce(function (t, q) { return t + q[1]; }, 0) || 1;
      top.forEach(function (q, ii) { si[v * 4 + ii] = q[0]; sw[v * 4 + ii] = q[1] / sum; });
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (o.bones) { g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); }
    return g;
  };

  var M = PF.Models = {};

  /* ================================================================ animals */
  M.shark = function (o) {
    o = o || {}; var top = o.top || 0x4f626e, belly = o.belly || 0xe9ece8, tipC = o.tip || 0x39464f;
    function paint(x, y, z, a, t) {
      var c = mixC(belly, top, ss(-0.05, 0.06, y + 0.03 * Math.sin(z * 5)));
      var n = K.noise2(x * 9 + z * 6, y * 9 + z * 2); c = mixC(c, 0x2f3b44, y > 0.02 ? ss(0.62, 0.8, n) * 0.35 : 0);
      if (z > 0.52 && z < 0.80 && y > -0.12 && y < 0.09 && Math.abs(x) > 0.12) { var g = Math.abs(((z - 0.52) / 0.056) % 1 - 0.5); if (g < 0.16) c = mixC(c, 0x1a2024, 0.75); }   // gills
      if (y < -0.07 && z > 0.92 && z < 1.32 && Math.abs(y + 0.105 + Math.abs(x) * 0.12 - (z - 1.1) * 0.02) < 0.014) c = mixC(c, 0x3a1e20, 0.85);   // mouth line
      return c;
    }
    var body = PF.loft({ seg: 40, rings: 90, pow: 0.94, paint: paint, st: [[1.62, 0.012, 0.01, 0.012, 0.015], [1.5, 0.10, 0.055, 0.05, 0.0], [1.22, 0.185, 0.13, 0.12, -0.005], [0.85, 0.235, 0.215, 0.185, 0], [0.4, 0.26, 0.275, 0.22, 0], [-0.1, 0.225, 0.24, 0.20, 0], [-0.6, 0.145, 0.16, 0.14, 0.01], [-1.05, 0.072, 0.082, 0.075, 0.02], [-1.32, 0.045, 0.05, 0.045, 0.03], [-1.42, 0.02, 0.03, 0.03, 0.03]] });
    function fp(x, y, z, s) { return mixC(top, tipC, ss(0.55, 0.95, s)); }
    var L = [{ geo: body }];
    L.push({ geo: PF.fin({ root: [0, 0.2, 0.38], span: [0, 0.5, -0.28], c0: 0.46, c1: 0.10, curve: 0.12, thick: 0.05, notch: 0.05, paint: fp }) });
    L.push({ geo: PF.fin({ root: [0, 0.1, -0.78], span: [0, 0.15, -0.12], c0: 0.17, c1: 0.05, thick: 0.02, paint: fp }) });
    L.push({ geo: PF.fin({ root: [0, -0.07, -0.74], span: [0, -0.13, -0.1], c0: 0.15, c1: 0.04, thick: 0.02, paint: fp }) });
    L.push({ geo: PF.fin({ root: [0, 0.03, -1.22], span: [0, 0.66, -0.52], c0: 0.30, c1: 0.10, curve: 0.08, thick: 0.035, notch: 0.12, paint: fp }) });
    L.push({ geo: PF.fin({ root: [0, 0.03, -1.22], span: [0, -0.36, -0.22], c0: 0.28, c1: 0.06, curve: 0.05, thick: 0.03, notch: 0.06, paint: fp }) });
    both(PF.fin({ root: [0.18, -0.10, 0.52], span: [0.68, -0.20, -0.32], c0: 0.34, c1: 0.08, curve: 0.18, thick: 0.045, droop: 0.05, notch: 0.05, paint: function (x, y, z, s) { return y < -0.12 && 0 ? belly : fp(x, y, z, s); } })).forEach(function (f) { L.push(f); });
    both(PF.fin({ root: [0.09, -0.12, -0.42], span: [0.18, -0.10, -0.12], c0: 0.17, c1: 0.05, thick: 0.02, paint: fp })).forEach(function (f) { L.push(f); });
    eye(0.172, 0.035, 1.18, 0.026).forEach(function (e) { L.push(e); });
    return PF.mergeC(L);
  };
  M.dolphin = function () {
    var T = 0x4a6072, S = 0x8fa3b0, B = 0xeef0ee;
    function paint(x, y, z) { var c = mixC(B, S, ss(-0.16, -0.05, y + 0.04 * Math.sin(z * 3 + 1))); c = mixC(c, T, ss(0.03, 0.13, y - 0.05 * Math.sin(z * 2.2 + 0.6))); if (z > 0.72 && Math.abs(y + 0.045 - (z - 1.0) * -0.08) < 0.008 && Math.abs(x) > 0.02) c = mixC(c, 0x26323a, 0.8); if (z > 0.6 && z < 0.98 && Math.abs(y - 0.035 - (z - 0.8) * 0.02) < 0.03) c = mixC(c, 0x2c3a44, 0.55); return c; }
    var body = PF.loft({ seg: 36, rings: 80, paint: paint, st: [[1.34, 0.02, 0.016, 0.02, -0.05], [1.22, 0.05, 0.035, 0.04, -0.05], [1.02, 0.068, 0.045, 0.055, -0.045], [0.93, 0.12, 0.13, 0.08, -0.03], [0.68, 0.2, 0.225, 0.18, 0], [0.25, 0.27, 0.30, 0.27, 0], [-0.25, 0.235, 0.27, 0.23, 0.005], [-0.75, 0.125, 0.175, 0.14, 0.01], [-1.12, 0.05, 0.10, 0.08, 0.01], [-1.32, 0.03, 0.045, 0.04, 0.01], [-1.4, 0.01, 0.015, 0.015, 0.01]] });
    var L = [{ geo: body }, { geo: PF.fin({ root: [0, 0.25, 0.08], span: [0, 0.34, -0.26], c0: 0.40, c1: 0.06, curve: 0.13, thick: 0.05, notch: 0.09, color: T }) }];
    both(PF.fin({ root: [0.18, -0.13, 0.48], span: [0.36, -0.24, -0.22], c0: 0.20, c1: 0.05, curve: 0.12, thick: 0.035, color: T })).forEach(function (f) { L.push(f); });
    both(PF.fin({ root: [0.0, 0.01, -1.16], span: [0.44, 0, -0.24], c0: 0.26, c1: 0.05, curve: 0.1, thick: 0.035, notch: 0.08, color: T })).forEach(function (f) { L.push(f); });
    eye(0.168, 0.012, 0.84, 0.02).forEach(function (e) { L.push(e); });
    return PF.mergeC(L);
  };
  M.manta = function () {
    var T = 0x1c2734, B = 0xf0f2ee;
    function wing(x, y, z, s, u) { var ax = Math.abs(x), c = rgb(T); if (Math.hypot(ax - 0.75, z - 0.95) < 0.34 + 0.05 * Math.sin(ax * 20)) c = mixC(c, 0xdfe5e4, 0.75); return mixC(c, 0x3c4a58, 0.35 * K.noise2(x * 5, z * 5)); }
    var body = PF.loft({ seg: 36, rings: 50, paint: function (x, y, z) { var c = mixC(B, wing(x, y, z), ss(-0.03, 0.02, y)); if (y < -0.04 && z > 0.2 && z < 0.9 && Math.abs(x) > 0.12 && Math.abs(x) < 0.42 && Math.abs(((z - 0.2) / 0.13) % 1 - 0.5) < 0.14) c = mixC(c, 0x55606a, 0.8); return c; }, st: [[1.34, 0.45, 0.02, 0.02, 0], [1.22, 0.52, 0.09, 0.09, 0], [0.8, 0.62, 0.23, 0.17, 0], [0.2, 0.62, 0.28, 0.18, 0], [-0.5, 0.42, 0.18, 0.12, 0], [-1.1, 0.12, 0.08, 0.06, 0], [-1.35, 0.03, 0.03, 0.03, 0]] });
    function lower(g) { var p = g.attributes.position, c = g.attributes.color, n = g.attributes.normal; for (var i = 0; i < p.count; i++) if (n.getY(i) < -0.1) { var q = mixC(B, 0x4a5662, ss(2.2, 2.9, Math.abs(p.getX(i))) + ss(-0.5, -1.0, p.getZ(i)) * 0.6 * ss(1, 2, Math.abs(p.getX(i)))); c.setXYZ(i, q[0], q[1], q[2]); } return g; }
    var L = [{ geo: body }];
    var w = lower(PF.fin({ root: [0.36, 0.02, 1.12], span: [2.75, 0.05, -0.55], c0: 1.95, c1: 0.12, cp: 0.72, curve: 0.75, thick: 0.17, ns: 26, nc: 14, notch: 0.35, paint: wing }));
    L.push({ geo: w }, { geo: lower(mirror(w)) });
    both(PF.fin({ root: [0.42, 0.0, 1.30], span: [0.02, -0.14, 0.46], c0: 0.24, c1: 0.12, thick: 0.05, color: T })).forEach(function (f) { L.push(f); });
    L.push({ geo: PF.loft({ seg: 8, rings: 24, st: [[-1.2, 0.035, 0.035, 0.035, 0.01], [-2.2, 0.02, 0.02, 0.02, 0.0], [-3.6, 0.007, 0.007, 0.007, 0.02]], paint: function () { return T; } }) }, { geo: PF.fin({ root: [0, 0.05, -1.0], span: [0, 0.16, -0.14], c0: 0.2, c1: 0.05, thick: 0.03, color: T }) });
    eye(0.55, 0.03, 1.12, 0.035).forEach(function (e) { L.push(e); });
    return PF.mergeC(L);
  };
  /* turtle: shell + head as one mesh, four flippers separately so they can stroke */
  M.turtle = function () {
    var SK = 0x9aa878, SD = 0x46543a;
    function scute(x, z) { var gx = x * 2.4, gz = z * 2.1, row = Math.round(gz), ox = gx + (row % 2 ? 0.5 : 0), fx = Math.abs(ox - Math.round(ox)), fz = Math.abs(gz - row); return Math.max(fx, fz); }
    var shell = PF.loft({ seg: 44, rings: 40, pow: 0.96, shape: function (x, y, z) { if (y > 0.02) { var e = scute(x, z), k = 1 + 0.035 * (1 - ss(0.3, 0.5, e)); return [x * k, y * k, z]; } return [x, y, z]; },
      paint: function (x, y, z) { if (y < 0) return mixC(0xe0cf9a, 0xb09a62, K.noise2(x * 7, z * 7)); var e = scute(x, z), rad = K.noise2(Math.atan2(x, z) * 9, e * 9), c = mixC(0x6e5a2e, 0x3d4a26, rad); c = mixC(c, 0xb08a44, (1 - ss(0.05, 0.3, e)) * 0.45); return mixC(c, 0x20261a, ss(0.42, 0.49, e) * 0.8); },
      st: [[1.0, 0.1, 0.05, 0.03, 0], [0.92, 0.36, 0.13, 0.08, 0], [0.55, 0.66, 0.31, 0.14, 0], [0, 0.76, 0.40, 0.17, 0], [-0.5, 0.62, 0.32, 0.14, 0], [-0.88, 0.3, 0.12, 0.07, 0], [-1.05, 0.05, 0.02, 0.02, 0]] });
    function sk(x, y, z) { var n = K.noise2(x * 26, z * 26 + y * 20); return mixC(y > 0 ? 0x5c6b48 : SK, SD, ss(0.45, 0.6, n) * 0.8); }
    var head = PF.loft({ seg: 22, rings: 26, paint: sk, st: [[1.62, 0.03, 0.03, 0.05, 0.03], [1.54, 0.10, 0.09, 0.09, 0.04], [1.36, 0.155, 0.13, 0.11, 0.05], [1.18, 0.14, 0.11, 0.11, 0.03], [0.9, 0.14, 0.10, 0.12, 0.0], [0.7, 0.16, 0.08, 0.1, 0]] });
    var main = PF.mergeC([{ geo: shell }, { geo: head }].concat(eye(0.135, 0.085, 1.4, 0.028)));
    var fr = PF.fin({ root: [0, 0, 0.12], span: [1.05, -0.05, -0.38], c0: 0.36, c1: 0.10, curve: 0.38, thick: 0.07, ns: 14, paint: sk }), bk = PF.fin({ root: [0, 0, 0.1], span: [0.42, -0.04, -0.3], c0: 0.26, c1: 0.12, curve: 0.1, thick: 0.05, paint: sk });
    return { main: main, front: fr, back: bk, frontL: mirror(fr), backL: mirror(bk) };
  };
  M.angler = function () {
    var body = PF.loft({ seg: 30, rings: 40, shape: function (x, y, z) { var n = (K.noise2(x * 7 + z * 5, y * 7 + z * 3) - 0.5) * 0.07; return [x * (1 + n), y * (1 + n), z]; }, paint: function (x, y, z) { return mixC(0x3a2a34, 0x120e14, K.noise2(x * 6 + z * 4, y * 6)); },
      st: [[0.62, 0.36, 0.05, 0.05, -0.14], [0.6, 0.42, 0.26, 0.24, -0.08], [0.35, 0.52, 0.46, 0.42, 0], [-0.1, 0.46, 0.42, 0.4, 0], [-0.5, 0.2, 0.2, 0.19, 0], [-0.78, 0.07, 0.1, 0.1, 0], [-0.85, 0.02, 0.02, 0.02, 0]] });
    var L = [{ geo: body }, { geo: X(new THREE.SphereGeometry(0.4, 22, 12).scale(0.98, 0.52, 0.42), 0, -0.1, 0.5), color: 0x2a0c12 }];
    for (var i = 0; i < 15; i++) { var a = (i / 14 - 0.5) * 2.5, tl = 0.13 + (i % 3) * 0.06, x = Math.sin(a) * 0.38, z = 0.47 + Math.cos(a) * 0.17; L.push({ geo: X(new THREE.ConeGeometry(0.014, tl, 5), x, 0.09 - tl / 2, z, PI + 0.15, 0, 0), color: 0xe6e8dc }, { geo: X(new THREE.ConeGeometry(0.016, tl * 1.25, 5), x * 1.05, -0.29 + tl / 2, z + 0.03, -0.12, 0, 0), color: 0xe6e8dc }); }
    L.push({ geo: PF.fin({ root: [0, 0, -0.72], span: [0, 0.34, -0.2], c0: 0.34, c1: 0.2, thick: 0.02, color: 0x2c2028 }) }, { geo: PF.fin({ root: [0, 0, -0.72], span: [0, -0.3, -0.18], c0: 0.34, c1: 0.18, thick: 0.02, color: 0x2c2028 }) }, { geo: PF.fin({ root: [0, 0.38, -0.05], span: [0, 0.22, -0.2], c0: 0.36, c1: 0.1, thick: 0.02, color: 0x2c2028 }) });
    both(PF.fin({ root: [0.42, -0.05, 0.05], span: [0.3, -0.05, -0.18], c0: 0.22, c1: 0.16, thick: 0.02, color: 0x2c2028 })).forEach(function (f) { L.push(f); });
    var path = new THREE.CatmullRomCurve3([new V3(0, 0.36, 0.36), new V3(0, 0.72, 0.5), new V3(0, 0.95, 0.8), new V3(0, 0.88, 1.05)]); L.push({ geo: new THREE.TubeGeometry(path, 14, 0.015, 5), color: 0x4a3a44 });
    [-1, 1].forEach(function (s) { L.push({ geo: X(new THREE.SphereGeometry(0.05, 10, 8), s * 0.36, 0.26, 0.42), color: 0xbfe8d8 }); });
    return PF.mergeC(L);
  };
  /* small fish: body, tail, fins and an eye, painted per species. l = length, w/h = half sizes */
  /* far: the same fish with a quarter of the triangles, for schools more than a few body lengths away */
  M.fish = function (o, far) {
    var l = o.l, w = o.w, h = o.h, body = PF.loft({ seg: far ? 7 : 14, rings: far ? 7 : 16, paint: function (x, y, z) { return o.paint(x, y, z / l); }, st: [[0.5 * l, w * 0.08, h * 0.06, h * 0.08, 0], [0.43 * l, w * 0.45, h * 0.32, h * 0.36, 0], [0.25 * l, w * 0.95, h * 0.82, h * 0.8, 0], [0.02 * l, w, h, h, 0], [-0.22 * l, w * 0.62, h * 0.66, h * 0.66, 0], [-0.38 * l, w * 0.22, h * 0.24, h * 0.24, 0], [-0.44 * l, w * 0.06, h * 0.22, h * 0.22, 0]] });
    var fc = o.finC || function (x, y, z) { return o.paint(x, y, z / l); }, L = [{ geo: body }];
    function F(p) { p.ns = far ? 1 : 4; p.nc = far ? 1 : 3; p.paint = fc; p.thick = 0.012; L.push({ geo: PF.fin(p) }); }
    F({ root: [0, 0, -0.4 * l], span: [0, h * (o.tail || 1.1), -0.2 * l], c0: 0.16 * l, c1: 0.09 * l }); F({ root: [0, 0, -0.4 * l], span: [0, -h * (o.tail || 1.1), -0.2 * l], c0: 0.16 * l, c1: 0.09 * l });
    F({ root: [0, h * 0.85, 0.16 * l], span: [0, h * (o.fin || 0.5), -0.14 * l], c0: 0.38 * l, c1: 0.12 * l }); F({ root: [0, -h * 0.8, -0.02 * l], span: [0, -h * (o.fin || 0.5) * 0.8, -0.1 * l], c0: 0.22 * l, c1: 0.08 * l });
    if (!far) [-1, 1].forEach(function (s) { L.push({ geo: X(new THREE.SphereGeometry(h * 0.17, 7, 5), s * w * 0.62, h * 0.2, 0.33 * l), color: 0x0a0c10 }); F({ root: [s * w * 0.85, -h * 0.1, 0.2 * l], span: [s * w * 1.3, -h * 0.25, -0.12 * l], c0: 0.1 * l, c1: 0.05 * l }); });
    return PF.mergeC(L);
  };
  /* a slow filter-feeding giant, 30 m */
  M.vastback = function () {
    var body = PF.loft({ seg: 72, rings: 130, pow: 0.92, st: [[15.2, 0.6, 0.12, 0.3, -0.7], [14.6, 1.7, 0.5, 0.9, -0.5], [12.5, 2.5, 1.2, 1.9, -0.25], [9, 3.1, 1.9, 2.8, 0], [4, 3.5, 2.6, 3.0, 0], [-2, 3.0, 2.5, 2.4, 0.05], [-7, 1.7, 1.7, 1.5, 0.15], [-11, 0.75, 1.0, 0.85, 0.2], [-13.6, 0.42, 0.45, 0.42, 0.2], [-14.2, 0.1, 0.1, 0.1, 0.2]],
      shape: function (x, y, z, a) { if (y < -0.5 && z > 0 && z < 14) { var g = Math.sin(a * 46) * 0.05 * ss(-0.4, -1.4, y) * ss(0, 2.5, z); return [x * (1 + g * 0.25), y * (1 + g * 0.45), z]; } return [x, y, z]; },
      paint: function (x, y, z, a) { var n = K.fbm2(x * 0.7 + z * 0.35, y * 0.7 - z * 0.2, 3), c = mixC(0xc9d2d0, 0x33454f, ss(-1.5, -0.3, y + (n - 0.5) * 1.4)); c = mixC(c, 0x8ea1a8, ss(0.56, 0.7, n) * 0.55 * (y > -0.3 ? 1 : 0)); if (y < -0.5 && z > 0) c = mixC(c, 0x58666c, ss(0.2, 0.9, Math.sin(a * 46)) * 0.6); if (z > 6.5 && Math.abs(y + 0.55 - (z - 11) * 0.09) < 0.07 && Math.abs(x) > 0.6) c = mixC(c, 0x1a2226, 0.85); if (z > 11 && y > 0 && K.noise2(x * 5, z * 5) > 0.74) c = mixC(c, 0xe0ddd0, 0.7); return c; } });
    var L = [{ geo: body }, { geo: PF.fin({ root: [0, 1.7, -6.4], span: [0, 0.95, -0.9], c0: 1.5, c1: 0.3, curve: 0.5, thick: 0.2, color: 0x33454f }) }];
    both(PF.fin({ root: [0.1, 0.2, -12.9], span: [4.5, 0.1, -1.6], c0: 2.2, c1: 0.4, curve: 1.3, thick: 0.28, notch: 0.8, ns: 18, color: 0x33454f })).forEach(function (f) { L.push(f); });
    eye(2.62, -0.35, 9.6, 0.13).forEach(function (e) { L.push(e); });
    return PF.mergeC(L);
  };
  M.vastFin = function () { return PF.fin({ root: [0, 0, 0.8], span: [6.4, -0.6, -1.5], c0: 1.7, c1: 0.5, curve: 2.2, thick: 0.3, droop: 0.5, ns: 20, nc: 10, paint: function (x, y, z, s) { return mixC(0x33454f, 0xb8c4c4, ss(0.55, 1, s) * 0.5); } }); };
  /* the Thalassid, 46 m: long calm body, three pairs of wings, a crest of filaments, rivers of light */
  M.thalassid = function () {
    var DARK = 0x101a2c, MID = 0x2b4058, GL = [0.40, 1.0, 0.93];
    function paint(x, y, z, a) {
      var u = z / 23, n = K.fbm2(z * 0.22 + 3, a * 1.6, 3), c = mixC(0x55708a, DARK, ss(-2.4, 1.2, y)); c = mixC(c, MID, ss(0.5, 0.7, n) * 0.7);
      var side = Math.abs(Math.cos(a)), g = 0;
      var l1 = Math.abs(Math.sin(a) - 0.32 - 0.16 * Math.sin(z * 0.42)), l2 = Math.abs(Math.sin(a) + 0.12 - 0.13 * Math.sin(z * 0.36 + 2));
      if (side > 0.3) { if (l1 < 0.035) g = 1.5; if (l2 < 0.028) g = Math.max(g, 1.1); }
      var cz = z * 0.75, ca = a * 7, dx = cz - Math.round(cz), dy = ca - Math.round(ca), h = Math.abs(Math.sin(Math.round(cz) * 12.9 + Math.round(ca) * 78.2) * 43758.5) % 1; if (y > -1.2 && h > 0.62 && dx * dx + dy * dy < 0.035 + h * 0.03) g = Math.max(g, 1.9);
      if (g) return [mix(c[0], GL[0], 0.9), mix(c[1], GL[1], 0.9), mix(c[2], GL[2], 0.9), g]; return c;
    }
    var body = PF.loft({ seg: 110, rings: 230, pow: 0.95, paint: paint, st: [[23, 0.8, 0.25, 0.3, -0.2], [22.2, 2.3, 0.9, 0.9, -0.15], [19.5, 3.5, 1.9, 1.8, 0], [15, 3.9, 2.9, 2.6, 0], [9, 4.1, 3.5, 3.0, 0], [2, 3.4, 3.1, 2.6, 0], [-5, 2.3, 2.3, 1.9, 0], [-12, 1.25, 1.4, 1.15, 0], [-18, 0.6, 0.75, 0.6, 0], [-22, 0.3, 0.35, 0.3, 0], [-23, 0.05, 0.05, 0.05, 0]] });
    function wp(x, y, z, s, u) { var c = mixC(MID, DARK, s * 0.6), v = Math.abs((u * 5 + s * 1.2) % 1 - 0.5); if (v < 0.05 && u > 0.12 && s > 0.08) return [GL[0], GL[1], GL[2], 0.9 * (1 - s * 0.3)]; if (s > 0.93) return [GL[0], GL[1], GL[2], 1.6]; return c; }
    var L = [{ geo: body }];
    [[3.3, -0.6, 13, 11.5, 6.0, 3.2], [2.3, -0.4, 1, 7.5, 4.2, 2.4], [1.2, -0.2, -9.5, 4.6, 2.8, 1.6]].forEach(function (w) { both(PF.fin({ root: [w[0], w[1], w[2]], span: [w[3], w[3] * 0.10, -w[3] * 0.42], c0: w[4], c1: w[4] * 0.12, curve: w[3] * 0.42, thick: 0.5, ns: 44, nc: 34, notch: w[5] * 0.35, paint: wp })).forEach(function (f) { L.push(f); }); });
    both(PF.fin({ root: [0, 0, -20.6], span: [6.2, 0.2, -3.2], c0: 3.2, c1: 0.3, curve: 2.6, thick: 0.3, ns: 30, nc: 22, notch: 1.0, paint: wp })).forEach(function (f) { L.push(f); });
    for (var i = 0; i < 15; i++) { var z = 16 - i * 1.9, top = 3.4 - Math.abs(z - 9) * 0.1, len = 2.6 + Math.sin(i * 1.3) * 0.7, pth = new THREE.CatmullRomCurve3([new V3(0, top - 0.4, z), new V3(0, top + len * 0.6, z - 0.9), new V3(0, top + len, z - 2.6)]); L.push({ geo: new THREE.TubeGeometry(pth, 10, 0.07, 6), color: 0x24425a }, { geo: X(new THREE.SphereGeometry(0.17, 10, 8), 0, top + len, z - 2.6), color: 0x7ffff0, emissive: 2.4 }); }
    [-1, 1].forEach(function (s) {
      L.push({ geo: X(new THREE.SphereGeometry(0.42, 18, 14), s * 3.35, 0.45, 18.4), color: 0x05080c }, { geo: X(new THREE.TorusGeometry(0.5, 0.07, 8, 26).rotateY(PI / 2), s * 3.42, 0.45, 18.4), color: 0x9ffff4, emissive: 1.8 });
      for (var b = 0; b < 2; b++) { var bp = new THREE.CatmullRomCurve3([new V3(s * (1.4 + b), -0.8, 21.6 - b), new V3(s * (2 + b), -3.2, 19.5), new V3(s * (2.4 + b * 1.4), -4.6, 13), new V3(s * (2.2 + b * 1.6), -4.0, 6)]); L.push({ geo: new THREE.TubeGeometry(bp, 30, 0.08, 6), color: 0x3a6a80, emissive: 0.35 }); }
    });
    return PF.mergeC(L);
  };

  /* ================================================================ the diver */
  /* a sculpted, skinned figure on Unreal-style bone names, so the shared motion clips fit it */
  M.diver = function (o) {
    o = o || {}; var root = new THREE.Group(), BP = { pelvis: [0, 0.96, 0], spine_01: [0, 1.06, 0.005], spine_02: [0, 1.18, 0.005], spine_03: [0, 1.31, 0], neck_01: [0, 1.49, -0.015], head: [0, 1.58, 0.0] }, PAR = { spine_01: 'pelvis', spine_02: 'spine_01', spine_03: 'spine_02', neck_01: 'spine_03', head: 'neck_01' };
    ['l', 'r'].forEach(function (s) { var k = s === 'l' ? 1 : -1;
      BP['clavicle_' + s] = [k * 0.03, 1.435, 0]; BP['upperarm_' + s] = [k * 0.185, 1.42, -0.015]; BP['lowerarm_' + s] = [k * 0.365, 1.205, -0.02]; BP['hand_' + s] = [k * 0.53, 1.005, 0.0]; BP['middle_01_' + s] = [k * 0.59, 0.93, 0.01];
      BP['thigh_' + s] = [k * 0.095, 0.92, 0]; BP['calf_' + s] = [k * 0.105, 0.51, 0.005]; BP['foot_' + s] = [k * 0.11, 0.095, -0.025]; BP['ball_' + s] = [k * 0.12, 0.03, 0.10];
      PAR['clavicle_' + s] = 'spine_03'; PAR['upperarm_' + s] = 'clavicle_' + s; PAR['lowerarm_' + s] = 'upperarm_' + s; PAR['hand_' + s] = 'lowerarm_' + s; PAR['middle_01_' + s] = 'hand_' + s; PAR['thigh_' + s] = 'pelvis'; PAR['calf_' + s] = 'thigh_' + s; PAR['foot_' + s] = 'calf_' + s; PAR['ball_' + s] = 'foot_' + s; });
    var names = Object.keys(BP), bones = {}, list = [], bi = {};
    names.forEach(function (n, i) { var b = new THREE.Bone(); b.name = n; bones[n] = b; list.push(b); bi[n] = i; });
    names.forEach(function (n) { var p = BP[n], q = PAR[n] ? BP[PAR[n]] : [0, 0, 0]; bones[n].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); (PAR[n] ? bones[PAR[n]] : root).add(bones[n]); });
    var P = []; function add(a, b, r1, r2, k, bone, fz) { P.push({ a: a, b: b, r1: r1, r2: r2, k: k, bone: bone, fz: fz }); }
    add([-0.055, 0.945, -0.005], [0.055, 0.945, -0.005], 0.118, 0.118, 0.05, 'pelvis', 0.88); add([0, 1.03, 0], [0, 1.12, 0], 0.13, 0.128, 0.06, 'spine_01', 0.74); add([0, 1.14, 0.004], [0, 1.24, 0.004], 0.13, 0.148, 0.06, 'spine_02', 0.74);
    add([-0.07, 1.33, 0.0], [0.07, 1.33, 0.0], 0.13, 0.13, 0.07, 'spine_03', 0.82); add([-0.13, 1.425, -0.012], [0.13, 1.425, -0.012], 0.068, 0.068, 0.07, 'spine_03'); add([0, 1.44, -0.015], [0, 1.56, 0.0], 0.062, 0.058, 0.04, 'neck_01');
    add([0, 1.66, -0.008], [0, 1.70, -0.01], 0.098, 0.096, 0.03, 'head'); add([0, 1.605, 0.035], [0, 1.64, 0.03], 0.058, 0.076, 0.04, 'head');
    ['l', 'r'].forEach(function (s) { var k = s === 'l' ? 1 : -1, ua = BP['upperarm_' + s], la = BP['lowerarm_' + s], ha = BP['hand_' + s];
      add(ua, [k * 0.30, 1.285, -0.018], 0.064, 0.052, 0.045, 'upperarm_' + s); add([k * 0.30, 1.285, -0.018], la, 0.05, 0.042, 0.03, 'upperarm_' + s); add(la, [k * 0.43, 1.125, -0.012], 0.043, 0.046, 0.03, 'lowerarm_' + s); add([k * 0.43, 1.125, -0.012], ha, 0.045, 0.03, 0.03, 'lowerarm_' + s);
      add(ha, [k * 0.575, 0.95, 0.006], 0.032, 0.036, 0.025, 'hand_' + s, 1.15); add([k * 0.585, 0.94, 0.006], [k * 0.625, 0.88, 0.02], 0.027, 0.018, 0.02, 'hand_' + s, 1.5); add([k * 0.55, 0.985, 0.03], [k * 0.565, 0.935, 0.066], 0.017, 0.013, 0.015, 'hand_' + s);
      add(BP['thigh_' + s], [k * 0.10, 0.70, 0.004], 0.092, 0.074, 0.05, 'thigh_' + s); add([k * 0.10, 0.70, 0.004], BP['calf_' + s], 0.073, 0.056, 0.03, 'thigh_' + s); add(BP['calf_' + s], [k * 0.107, 0.36, -0.018], 0.055, 0.057, 0.03, 'calf_' + s); add([k * 0.107, 0.36, -0.018], BP['foot_' + s], 0.055, 0.037, 0.03, 'calf_' + s);
      add([k * 0.11, 0.055, -0.055], [k * 0.115, 0.045, 0.06], 0.038, 0.037, 0.03, 'foot_' + s, 1); add([k * 0.115, 0.043, 0.06], [k * 0.12, 0.036, 0.135], 0.037, 0.028, 0.02, 'ball_' + s); });
    var SUIT = o.suit || 0x15222b, PANEL = o.panel || 0x1f6f78, LINE = o.line || 0xff7a2e, SKIN = 0xc48a66;
    var geo = PF.sculpt({ prims: P, bones: bi, box: [-0.70, -0.02, -0.20, 0.70, 1.84, 0.22], h: 0.0125, soft: 0.017, paint: function (x, y, z) {
      var ax = Math.abs(x), c = rgb(SUIT);
      if (y > 1.50 && z > 0.045 && Math.pow(x / 0.062, 2) + Math.pow((y - 1.635) / 0.082, 2) < 1) return mixC(SKIN, 0xa86a50, ss(0.4, 0.8, K.noise2(x * 60, y * 60)) * 0.3);
      if (y > 1.18 && y < 1.46 && ax > 0.10 && ax < 0.27 && y > 1.62 - ax * 1.7) c = rgb(PANEL);                          // shoulders
      if (y < 0.93 && y > 0.53 && ax > 0.135) c = rgb(PANEL); if (y > 0.96 && y < 1.3 && ax > 0.112) c = rgb(PANEL);      // flanks
      if (Math.abs(ax - 0.135) < 0.008 && y < 0.93 && y > 0.53) c = rgb(LINE); if (Math.abs(y - (1.62 - ax * 1.7)) < 0.011 && ax > 0.10 && ax < 0.27) c = rgb(LINE);
      if (y > 0.44 && y < 0.58 && z > 0.02 && ax < 0.2) c = mixC(SUIT, 0x000000, 0.4); if (y < 0.13 || (ax > 0.50 && y < 1.03)) c = rgb(0x0c1013); if (y > 0.13 && y < 0.145 || (ax > 0.42 && Math.abs(y - 1.045) < 0.008)) c = rgb(LINE);
      if (y > 1.495 && y < 1.51) c = rgb(PANEL); return c; } });
    var mat = PF.mat({ vertexColors: true, skinning: true, roughness: 0.46, env: 1.1, rim: [0.10, 0.20, 0.22], tri: { t: 'skin', s: 0.22, k: 0.55, g: 1.12, local: true } });
    var body = new THREE.SkinnedMesh(geo, mat); body.castShadow = true; body.frustumCulled = false; root.add(body); root.updateMatrixWorld(true); body.bind(new THREE.Skeleton(list)); 
    /* gear, fixed to bones. Positions are written in standing-pose metres */
    function gear(bone, items, op) { var b = BP[bone], g = PF.mergeC(items); g.translate(-b[0], -b[1], -b[2]); var m = new THREE.Mesh(g, PF.mat(Object.assign({ merged: true, roughness: 0.42, metalness: 0.15, glow: 2.5, env: 1.2 }, op || {}))); m.castShadow = true; bones[bone].add(m); return m; }
    function tube(pts, r) { return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(function (p) { return new V3(p[0], p[1], p[2]); })), 22, r, 7); }
    var tk = [], TC = o.tank || 0xf2b632;
    [-1, 1].forEach(function (s) { var x = s * 0.078; tk.push({ geo: X(new THREE.CylinderGeometry(0.07, 0.07, 0.40, 24), x, 1.23, -0.215), color: TC }, { geo: X(new THREE.SphereGeometry(0.07, 24, 10, 0, PI * 2, 0, PI / 2), x, 1.43, -0.215), color: TC }, { geo: X(new THREE.SphereGeometry(0.07, 24, 8, 0, PI * 2, PI / 2, PI / 2), x, 1.03, -0.215), color: 0x1a1d20 }, { geo: X(new THREE.CylinderGeometry(0.0715, 0.0715, 0.035, 24), x, 1.35, -0.215), color: 0x15181a }, { geo: X(new THREE.CylinderGeometry(0.0715, 0.0715, 0.035, 24), x, 1.13, -0.215), color: 0x15181a }, { geo: X(new THREE.CylinderGeometry(0.02, 0.026, 0.05, 12), x, 1.52, -0.215), color: 0xb8bec4 }, { geo: X(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 10).rotateZ(PI / 2), s * 0.115, 1.525, -0.215), color: 0x1a1d20 }); });
    tk.push({ geo: X(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 8).rotateZ(PI / 2), 0, 1.525, -0.215), color: 0xb8bec4 }, { geo: X(new THREE.BoxGeometry(0.24, 0.34, 0.03), 0, 1.24, -0.135), color: 0x20272c }, { geo: X(new THREE.SphereGeometry(0.013, 8, 6), 0, 1.545, -0.215), color: 0x6ffff0, emissive: 2 });
    [-1, 1].forEach(function (s) { tk.push({ geo: tube([[s * 0.09, 1.38, -0.12], [s * 0.105, 1.495, -0.03], [s * 0.095, 1.43, 0.10], [s * 0.09, 1.28, 0.128], [s * 0.10, 1.12, 0.09]], 0.017), color: 0x23292d }, { geo: X(new THREE.BoxGeometry(0.05, 0.065, 0.035), s * 0.092, 1.30, 0.132, -0.1, 0, 0), color: 0x2f373c }, { geo: X(new THREE.BoxGeometry(0.03, 0.014, 0.037), s * 0.092, 1.315, 0.134, -0.1, 0, 0), color: LINE }); });
    tk.push({ geo: tube([[0.04, 1.52, -0.2], [0.17, 1.52, -0.10], [0.17, 1.55, 0.06], [0.055, 1.585, 0.125]], 0.0105), color: 0x101315 }, { geo: tube([[-0.04, 1.52, -0.2], [-0.19, 1.44, -0.12], [-0.17, 1.22, 0.02], [-0.10, 1.10, 0.12]], 0.009), color: 0x101315 }, { geo: X(new THREE.CylinderGeometry(0.027, 0.027, 0.02, 14).rotateX(PI / 2), -0.10, 1.09, 0.125), color: 0x9fe8ff, emissive: 0.5 });
    gear('spine_03', tk);
    gear('pelvis', [{ geo: X(new THREE.TorusGeometry(0.128, 0.018, 8, 30).rotateX(PI / 2).scale(1.02, 1.5, 0.92), 0, 1.01, 0), color: 0x23292d }, { geo: X(new THREE.BoxGeometry(0.05, 0.04, 0.02), 0, 1.01, 0.125), color: 0xb8bec4 }, { geo: X(new THREE.BoxGeometry(0.06, 0.09, 0.05), 0.15, 0.99, 0.0), color: 0x2f373c }, { geo: X(new THREE.BoxGeometry(0.06, 0.09, 0.05), -0.15, 0.99, 0.0), color: 0x2f373c }]);
    gear('head', [{ geo: X(new THREE.TorusGeometry(0.055, 0.0095, 8, 30).scale(1.32, 0.82, 1), 0, 1.668, 0.106), color: 0x14181b }, { geo: X(new THREE.TorusGeometry(0.0565, 0.004, 6, 30).scale(1.34, 0.84, 1), 0, 1.668, 0.114), color: LINE }, { geo: X(new THREE.TorusGeometry(0.102, 0.008, 6, 26).rotateX(PI / 2).scale(1, 1.7, 1.04), 0, 1.668, 0.0), color: 0x14181b },
      { geo: X(new THREE.CylinderGeometry(0.03, 0.026, 0.035, 16).rotateX(PI / 2), 0, 1.588, 0.122), color: 0x1a1e21 }, { geo: X(new THREE.CylinderGeometry(0.018, 0.018, 0.006, 14).rotateX(PI / 2), 0, 1.588, 0.142), color: LINE }, { geo: X(new THREE.BoxGeometry(0.075, 0.018, 0.022), 0, 1.572, 0.115), color: 0x1a1e21 },
      { geo: X(new THREE.CylinderGeometry(0.018, 0.021, 0.055, 12).rotateX(PI / 2), 0.106, 1.735, 0.03), color: 0x23292d }, { geo: X(new THREE.CylinderGeometry(0.015, 0.015, 0.004, 12).rotateX(PI / 2), 0.106, 1.735, 0.059), color: 0xfff4d8, emissive: 2 }]);
    var lens = new THREE.Mesh(new THREE.SphereGeometry(0.056, 20, 12, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).scale(1.3, 0.8, 0.35), PF.mat({ color: 0x4fc8d8, roughness: 0.04, metalness: 0.75, env: 2.6, transparent: true, opacity: 0.62 })); lens.position.set(0, 1.668 - 1.58, 0.106); bones.head.add(lens);
    gear('lowerarm_l', [{ geo: X(new THREE.BoxGeometry(0.062, 0.05, 0.03), 0.487, 1.06, 0.036, 0, 0.2, 0.68), color: 0x15181a }, { geo: X(new THREE.BoxGeometry(0.046, 0.034, 0.004), 0.49, 1.06, 0.053, 0, 0.2, 0.68), color: 0x6ff0e0, emissive: 0.9 }]);
    gear('calf_r', [{ geo: X(new THREE.BoxGeometry(0.028, 0.17, 0.03), -0.172, 0.33, -0.01), color: 0x101315 }, { geo: X(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 8), -0.172, 0.45, -0.01), color: LINE }]);
    var fins = ['l', 'r'].map(function (s) { var k = s === 'l' ? 1 : -1, piv = new THREE.Group(), blade, F = BP['foot_' + s]; piv.position.set(k * 0.115 - F[0], 0.035 - F[1], 0.10 - F[2]); bones['foot_' + s].add(piv);
      var g = new THREE.PlaneBufferGeometry(1, 1, 12, 18); g.rotateX(-PI / 2); var p = g.attributes.position, col = []; for (var i = 0; i < p.count; i++) { var u = p.getX(i) * 2, v = 0.5 - p.getZ(i); v = p.getZ(i) + 0.5; var hw = mix(0.052, 0.118, ss(0, 0.75, v)) * (1 - 0.1 * ss(0.85, 1, v)), split = Math.abs(u) < 0.12 ? ss(0.45, 1, v) * 0.05 : 0; p.setXYZ(i, u * hw, 0.006 + 0.014 * (Math.abs(u) > 0.86 ? 1 : 0) + Math.cos(u * 9) * 0.003 * v, v * 0.52 * (1 - 0.07 * u * u) - split); var c = Math.abs(u) > 0.86 || v < 0.16 ? rgb(0x14181b) : mixC(LINE, 0xc84a12, v * 0.5); col.push(c[0], c[1], c[2]); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); blade = new THREE.Mesh(g, PF.mat({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide, env: 1 })); blade.castShadow = true; piv.add(blade);
      var pocket = new THREE.Mesh(PF.loft({ seg: 16, rings: 14, paint: function () { return 0x14181b; }, st: [[0.10, 0.045, 0.022, 0.02, 0], [0.04, 0.05, 0.04, 0.026, 0.01], [-0.05, 0.05, 0.056, 0.03, 0.02], [-0.12, 0.047, 0.05, 0.03, 0.02]] }), PF.mat({ vertexColors: true, roughness: 0.6 })); piv.add(pocket); return piv; });
    /* a hand-made scuba kick: body long, arms trailing, legs scissoring from the hip */
    var Q0 = new THREE.Quaternion(), E0 = new THREE.Euler(), rest = {}; names.forEach(function (n) { rest[n] = bones[n].quaternion.clone(); });
    function set(n, x, y, z, w) { E0.set(x, y, z, 'XYZ'); Q0.setFromEuler(E0); bones[n].quaternion.slerp(Q0, w); }
    return { root: root, bones: bones, fins: fins, body: body, lens: lens, BP: BP,
      kick: function (ph, amp, w, look, reach) {   // reach 0..1: arms forward (riding, holding on)
        if (w < 0.002) return; reach = reach || 0;
        var a = Math.sin(ph) * amp, b = -a, la = Math.max(0, Math.sin(ph - 1.1)) * amp, lb = Math.max(0, -Math.sin(ph - 1.1)) * amp;
        set('pelvis', 0, Math.sin(ph) * 0.05 * amp, Math.sin(ph) * 0.03, w); bones.pelvis.position.y += (0.96 - bones.pelvis.position.y) * w; bones.pelvis.position.x *= 1 - w; bones.pelvis.position.z *= 1 - w; set('spine_01', -0.05, -Math.sin(ph) * 0.03, 0, w); set('spine_02', -0.06, 0, 0, w); set('spine_03', -0.08, -Math.sin(ph) * 0.05 * amp, 0, w);
        set('neck_01', -look * 0.45, 0, 0, w); set('head', -look * 0.55, 0, 0, w);
        set('thigh_l', -0.10 + a * 0.52, 0, 0.03, w); set('thigh_r', -0.10 + b * 0.52, 0, -0.03, w); set('calf_l', 0.16 + la * 0.75, 0, 0, w); set('calf_r', 0.16 + lb * 0.75, 0, 0, w); set('foot_l', 1.02 + a * 0.32, 0, 0, w); set('foot_r', 1.02 + b * 0.32, 0, 0, w);
        ['l', 'r'].forEach(function (s) { var k = s === 'l' ? 1 : -1; set('clavicle_' + s, 0, 0, 0, w); set('upperarm_' + s, mix(0.28, -2.35, reach), mix(0, k * 0.3, reach), k * mix(-0.46, -0.3, reach), w); set('lowerarm_' + s, mix(-0.32, -0.35, reach), 0, 0, w); set('hand_' + s, 0.05, 0, 0, w); });
        fins[0].rotation.x = -Math.cos(ph) * 0.42 * amp * w; fins[1].rotation.x = Math.cos(ph) * 0.42 * amp * w; } };
  };

  /* ================================================================ the Wren */
  M.wren = function () {
    var g = new THREE.Group(), W = 0xf3f0e8, GR = 0x20282f, OR = 0xf0702a, ST = 0x8f989f, L = [];
    function P(geo, col, em) { L.push({ geo: geo, color: col, emissive: em || 0 }); }
    // pressure hull
    L.push({ geo: PF.loft({ seg: 72, rings: 90, pow: 0.9, st: [[1.30, 1.02, 0.98, 0.92, 0.1], [1.0, 1.08, 1.06, 1.0, 0.1], [0.3, 1.12, 1.12, 1.02, 0.08], [-0.6, 1.02, 1.02, 0.92, 0.08], [-1.5, 0.74, 0.76, 0.66, 0.12], [-2.25, 0.38, 0.40, 0.34, 0.18], [-2.62, 0.16, 0.17, 0.15, 0.2], [-2.7, 0.02, 0.02, 0.02, 0.2]],
      paint: function (x, y, z) { var belt = 0.02 + z * 0.06; if (z > 1.18) return GR; if (y < belt - 0.40) return GR; if (Math.abs(y - belt + 0.33) < 0.065) return OR; if (Math.abs(z + 1.02) < 0.05 || Math.abs(z + 1.16) < 0.02) return OR; return W; } }) });
    // canopy ring, bolts, ribs
    P(X(new THREE.TorusGeometry(1.0, 0.085, 14, 64), 0, 0.12, 1.32), GR); P(X(new THREE.TorusGeometry(1.0, 0.03, 8, 64), 0, 0.12, 1.42), OR);
    for (var i = 0; i < 20; i++) { var a = i / 20 * PI * 2; P(X(new THREE.CylinderGeometry(0.026, 0.026, 0.05, 8).rotateX(PI / 2), Math.cos(a) * 1.0, 0.12 + Math.sin(a) * 1.0, 1.41), ST); }
    // cockpit: floor, seats, dash, two crew
    P(X(new THREE.BoxGeometry(1.3, 0.08, 1.1), 0, -0.52, 1.5), 0x2b3238); P(X(new THREE.BoxGeometry(1.35, 1.35, 0.06), 0, 0.1, 1.08), 0x343c42);
    P(X(new THREE.BoxGeometry(1.0, 0.2, 0.2), 0, -0.36, 1.98, -0.4, 0, 0), 0x1a2025); [[-0.32, 0x6ff0e0], [0, 0xffb060], [0.32, 0x6fc8ff]].forEach(function (q) { P(X(new THREE.BoxGeometry(0.24, 0.13, 0.015), q[0], -0.27, 1.90, -0.9, 0, 0), q[1], 0.9); });
    [-0.34, 0.34].forEach(function (x, k) { P(X(new THREE.BoxGeometry(0.42, 0.12, 0.42), x, -0.34, 1.42), 0x8a4a2a); P(X(new THREE.BoxGeometry(0.42, 0.62, 0.1), x, 0.0, 1.2, -0.12, 0, 0), 0x8a4a2a);
      L.push({ geo: X(PF.loft({ seg: 14, rings: 12, paint: function (px, y) { return k ? 0x2a6a72 : 0x35506a; }, st: [[0.17, 0.1, 0.06, 0.06, 0], [0.05, 0.19, 0.1, 0.1, 0], [-0.14, 0.17, 0.11, 0.1, 0], [-0.3, 0.15, 0.1, 0.1, 0]] }).rotateX(-PI / 2), x, -0.02, 1.38) }); P(X(new THREE.SphereGeometry(0.105, 16, 12).scale(0.9, 1.1, 1), x, 0.30, 1.40), k ? 0xb87a58 : 0xe0b090); P(X(new THREE.SphereGeometry(0.112, 16, 10, 0, PI * 2, 0, PI * 0.52).scale(0.95, 1.1, 1.05), x, 0.32, 1.385, -0.25, 0, 0), k ? 0x2a1c16 : 0xf0702a);
      P(X(new THREE.CylinderGeometry(0.035, 0.04, 0.4, 8), x - 0.16, -0.06, 1.56, 1.1, 0, 0.1), k ? 0x2a6a72 : 0x35506a); P(X(new THREE.CylinderGeometry(0.035, 0.04, 0.4, 8), x + 0.16, -0.06, 1.56, 1.1, 0, -0.1), k ? 0x2a6a72 : 0x35506a); });
    // ballast pods, struts, skids
    [-1, 1].forEach(function (s) {
      L.push({ geo: X(PF.loft({ seg: 30, rings: 40, paint: function (x, y, z) { return z > 1.05 ? OR : z < -1.25 ? GR : Math.abs(z - 0.86) < 0.03 ? GR : W; }, st: [[1.55, 0.03, 0.03, 0.03, 0], [1.42, 0.19, 0.19, 0.19, 0], [1.0, 0.33, 0.33, 0.33, 0], [0, 0.36, 0.36, 0.36, 0], [-1.1, 0.31, 0.31, 0.31, 0], [-1.6, 0.16, 0.16, 0.16, 0], [-1.72, 0.02, 0.02, 0.02, 0]] }), s * 1.32, -0.55, -0.1) });
      [0.55, -0.75].forEach(function (z) { L.push({ geo: PF.fin({ root: [s * 0.86, -0.36, z + 0.2], span: [s * 0.36, -0.12, 0], c0: 0.42, c1: 0.4, thick: 0.1, ns: 3, color: GR }) }); });
      P(X(new THREE.CylinderGeometry(0.045, 0.045, 2.5, 10).rotateX(PI / 2), s * 0.8, -1.22, 0.1), ST); [0.9, -0.7].forEach(function (z) { P(X(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8), s * 0.72, -1.05, z, 0, 0, s * 0.35), ST); }); P(X(new THREE.SphereGeometry(0.045, 8, 6), s * 0.8, -1.22, 1.35), ST);
      P(X(new THREE.SphereGeometry(0.05, 10, 8), s * 1.68, -0.48, 0.55), s < 0 ? 0xff3a2a : 0x3aff6a, 2.6);
      // folded arms with claws
      var sh = new V3(s * 0.62, -0.72, 1.28), el = new V3(s * 0.98, -0.88, 1.86), wr = new V3(s * 0.52, -0.82, 2.36); [[sh, el, 0.065], [el, wr, 0.05]].forEach(function (q) { var c = new THREE.LineCurve3(q[0], q[1]); P(new THREE.TubeGeometry(c, 1, q[2], 10), OR); }); [sh, el, wr].forEach(function (q) { P(X(new THREE.SphereGeometry(0.085, 12, 10), q.x, q.y, q.z), GR); }); [-0.35, 0.35].forEach(function (r) { P(X(new THREE.BoxGeometry(0.035, 0.05, 0.22), wr.x + r * 0.18, wr.y, wr.z + 0.13, 0, r, 0), ST); });
    });
    // sail: hatch, mast, sonar, snorkel light
    L.push({ geo: X(PF.loft({ seg: 28, rings: 20, pow: 0.8, paint: function (x, y, z) { return y > 0.26 ? OR : W; }, st: [[0.62, 0.04, 0.24, 0.1, 0], [0.4, 0.26, 0.34, 0.1, 0], [0, 0.34, 0.38, 0.1, 0], [-0.5, 0.26, 0.34, 0.1, 0], [-0.95, 0.05, 0.18, 0.1, 0]] }), 0, 1.12, -0.35) });
    P(X(new THREE.CylinderGeometry(0.22, 0.24, 0.06, 24), 0, 1.51, -0.32), GR); P(X(new THREE.TorusGeometry(0.13, 0.018, 8, 20).rotateX(PI / 2), 0, 1.57, -0.32), ST); P(X(new THREE.CylinderGeometry(0.02, 0.03, 0.75, 8), 0, 1.75, -0.85, -0.2, 0, 0), ST); P(X(new THREE.SphereGeometry(0.055, 10, 8), 0, 2.13, -0.93), 0xffb050, 3); P(X(new THREE.SphereGeometry(0.13, 16, 12), 0, 1.36, 0.32), 0x2a3238);
    // light bar under the dome
    P(X(new THREE.BoxGeometry(1.5, 0.09, 0.12), 0, 1.16, 1.28), GR); [-0.6, -0.2, 0.2, 0.6].forEach(function (x) { P(X(new THREE.CylinderGeometry(0.105, 0.085, 0.16, 18).rotateX(PI / 2), x, 1.22, 1.38), GR); P(X(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 18).rotateX(PI / 2), x, 1.22, 1.465), 0xfff2d2, 2.2); });
    // tail: X fins
    [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(function (q) { L.push({ geo: PF.fin({ root: [q[0] * 0.18, 0.2 + q[1] * 0.14, -1.78], span: [q[0] * 0.72, q[1] * 0.60, -0.42], c0: 0.62, c1: 0.34, thick: 0.07, paint: function (x, y, z, s) { return s > 0.78 ? OR : W; } }) }); });
    // two ducted main thrusters
    var ducts = [], props = [], glows = [], ductG = (function () { var pts = []; [[0.40, 0.30], [0.455, 0.27], [0.475, 0.1], [0.45, -0.2], [0.415, -0.32], [0.40, -0.3], [0.385, 0], [0.38, 0.2], [0.40, 0.30]].forEach(function (q) { pts.push(new THREE.Vector2(q[0], q[1])); }); return new THREE.LatheGeometry(pts, 44).rotateX(PI / 2); })();
    [-1, 1].forEach(function (s) { var x = s * 1.10, y = 0.34, z = -1.72; P(X(ductG, x, y, z), GR); P(X(new THREE.TorusGeometry(0.462, 0.018, 8, 44), x, y, z + 0.12), OR); L.push({ geo: PF.fin({ root: [s * 0.52, 0.28, -1.36], span: [s * 0.2, 0.03, -0.06], c0: 0.5, c1: 0.42, thick: 0.12, ns: 3, color: W }) });
      for (var k = 0; k < 5; k++) { var a = k / 5 * PI * 2 + 0.3; P(X(new THREE.BoxGeometry(0.03, 0.36, 0.12), x + Math.cos(a) * 0.21, y + Math.sin(a) * 0.21, z + 0.12, 0, 0, a - PI / 2), ST); } P(X(new THREE.SphereGeometry(0.1, 14, 10).scale(1, 1, 2.2), x, y, z + 0.08), W); ducts.push([x, y, z]); });
    var body = new THREE.Mesh(PF.mergeC(L), PF.mat({ merged: true, roughness: 0.34, metalness: 0.14, glow: 3, env: 1.5, rim: [0.05, 0.12, 0.14], tri: { t: 'panel', s: 2.4, k: 0.55, g: 1.1, local: true } })); body.castShadow = true; body.receiveShadow = true; g.add(body);
    function prop(n, rad) { var it = []; for (var b = 0; b < n; b++) { var f = PF.fin({ root: [0.03, 0.05, 0.05], span: [0.02, rad - 0.05, 0], c0: 0.12, c1: 0.15, thick: 0.025, ns: 6, color: 0xc89a4a }); f.rotateY(0.65); f.rotateZ(b / n * PI * 2); it.push({ geo: f }); } it.push({ geo: new THREE.SphereGeometry(0.075, 12, 10).scale(1, 1, 1.6), color: 0xc89a4a }); return new THREE.Mesh(PF.mergeC(it), PF.mat({ merged: true, metalness: 0.75, roughness: 0.28, env: 1.6 })); }
    ducts.forEach(function (d) { var p = prop(6, 0.37); p.position.set(d[0], d[1], d[2] - 0.12); g.add(p); props.push(p); var rm = new THREE.MeshBasicMaterial({ color: 0x5fe8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.2 }), ring = new THREE.Mesh(new THREE.TorusGeometry(0.385, 0.012, 8, 44), rm); ring.position.set(d[0], d[1], d[2] - 0.29); g.add(ring); var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTex(), color: 0x58dcff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); sp.position.set(d[0], d[1], d[2] - 0.45); sp.scale.setScalar(1.3); g.add(sp); glows.push({ ring: rm, sp: sp.material }); });
    var sides = [-1, 1].map(function (s) { var p = prop(4, 0.2); p.position.set(s * 1.32, -0.55, -1.86); g.add(p); return p; });
    var glass = new THREE.Mesh(new THREE.SphereGeometry(0.97, 48, 28, 0, PI * 2, 0, PI * 0.5).rotateX(PI / 2), PF.mat({ color: 0xcdeeff, roughness: 0.02, metalness: 0.35, transparent: true, opacity: 0.2, depthWrite: false, env: 3.2, rim: [0.25, 0.42, 0.48] })); glass.position.set(0, 0.12, 1.36); glass.renderOrder = 6; g.add(glass);
    // name on the pods
    var tx = K.canvasTex(512, 96, function (c, w, h) { c.clearRect(0, 0, w, h); c.fillStyle = '#20282f'; c.font = '700 66px "Space Grotesk", Arial, sans-serif'; c.textBaseline = 'middle'; c.fillText('WREN', 12, h / 2 + 2); c.fillStyle = '#f0702a'; c.fillRect(238, 22, 7, 52); c.fillStyle = '#20282f'; c.font = '500 26px "Space Grotesk", Arial, sans-serif'; c.fillText('SALTMERE HAVEN', 262, 34); c.fillText('RESEARCH 07', 262, 66); });
    [-1, 1].forEach(function (s) { var dm = PF.mat({ map: tx, transparent: true, roughness: 0.4, depthWrite: false });
      var q = new THREE.PlaneGeometry(1.7, 0.32, 1, 6), p = q.attributes.position; for (var i = 0; i < p.count; i++) { var y = p.getY(i); p.setZ(i, Math.sqrt(Math.max(0, 0.366 * 0.366 - y * y)) - 0.366); } q.computeVertexNormals(); var m = new THREE.Mesh(q, dm); m.position.set(s * (1.32 + 0.366), -0.52, -0.2); m.rotation.y = s * PI / 2; g.add(m); });
    return { group: g, body: body, glass: glass, props: props, sides: sides, glows: glows };
  };
})();
