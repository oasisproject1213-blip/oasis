/* =====================================================================================
   PELAGIC FRONTIER · garden: the reef itself, the kelp, the wrecks' hulls and the bait balls.

   PF.Garden.geo       coral and plant shapes (staghorn, table, brain, fan, tube, barrel, lettuce,
                       whip, anemone, kelp, head). Vertex colours carry the shading: dark at the
                       foot, pale at the growing tips. The instance colour gives the hue
   PF.Garden.growOn(mesh, n, fn)   picks n upward-facing spots on any mesh (wrecks grow reefs)
   PF.Garden.buildMaiden / buildGull   the two wrecks
   PF.Garden.buildBait(scene)          thousands of silver fish, moved entirely on the graphics chip
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, PF = window.PF, PI = Math.PI, V3 = THREE.Vector3, X = K.xf, ss = PF.ss, C = new THREE.Color();
  var G = PF.Garden = { geo: {}, heads: [] };
  function cyl(a, b, h, s) { return new THREE.CylinderGeometry(a, b, h, s || 8); }
  function box(w, h, d) { return new THREE.BoxGeometry(w, h, d); }
  function rng(s) { return K.rng(s); }

  /* a tapered tube through points [[x,y,z,r], ...] */
  function tube(pts, seg, open) {
    var n = pts.length, pos = [], idx = [], T = new V3(), A = new V3(0.31, 0.12, 0.94), N = new V3(), B = new V3();
    for (var i = 0; i < n; i++) {
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      N.crossVectors(T, A).normalize(); if (N.lengthSq() < 0.5) N.set(1, 0, 0); B.crossVectors(T, N);
      for (var s = 0; s < seg; s++) { var q = s / seg * PI * 2, c = Math.cos(q) * pts[i][3], d = Math.sin(q) * pts[i][3]; pos.push(pts[i][0] + N.x * c + B.x * d, pts[i][1] + N.y * c + B.y * d, pts[i][2] + N.z * c + B.z * d); }
    }
    for (i = 0; i < n - 1; i++) for (s = 0; s < seg; s++) { var e = i * seg + s, f = i * seg + (s + 1) % seg; idx.push(e, f, e + seg, f, f + seg, e + seg); }
    if (!open) { var l = (n - 1) * seg; for (s = 1; s < seg - 1; s++) idx.push(l, l + s, l + s + 1); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  /* round shading for r128's icosahedrons, whose faces share no vertices */
  function smooth(g) {
    g.computeVertexNormals(); var p = g.attributes.position, n = g.attributes.normal, M = {}, k = [];
    for (var i = 0; i < p.count; i++) { var q = Math.round(p.getX(i) * 2e3) + '_' + Math.round(p.getY(i) * 2e3) + '_' + Math.round(p.getZ(i) * 2e3), m = M[q] || (M[q] = [0, 0, 0]); k.push(m); m[0] += n.getX(i); m[1] += n.getY(i); m[2] += n.getZ(i); }
    for (i = 0; i < p.count; i++) { var v = k[i], l = Math.hypot(v[0], v[1], v[2]) || 1; n.setXYZ(i, v[0] / l, v[1] / l, v[2] / l); }
    return g;
  }
  PF.smoothGeo = smooth;
  G.smooth = smooth;
  /* fn(x, y, z) -> grey or [r,g,b] multiplier (may pass 1) */
  function shade(g, fn) { var p = g.attributes.position, c = g.attributes.color; for (var i = 0; i < p.count; i++) { var v = fn(p.getX(i), p.getY(i), p.getZ(i), i); if (v.length) c.setXYZ(i, v[0], v[1], v[2]); else c.setXYZ(i, v, v, v); } return g; }
  function up(h, tip) { return function (x, y) { var t = Math.min(1, Math.max(0, y / h)), b = 0.34 + 0.72 * ss(0, 0.6, t), k = ss(0.72, 1, t) * (tip == null ? 0.5 : tip); return [b + k, b + k * 0.92, b + k * 0.8]; }; }

  G.geo.staghorn = function (seed) {
    var r = rng(seed || 3), items = [];
    function limb(x, y, z, dx, dy, dz, len, rad, dep) {
      var bx = (r() - 0.5) * 0.25, bz = (r() - 0.5) * 0.25, mx = x + dx * len * 0.5 + bx * len, my = y + dy * len * 0.5, mz = z + dz * len * 0.5 + bz * len;
      var ex = x + dx * len, ey = y + dy * len + 0.12 * len, ez = z + dz * len;
      items.push({ geo: tube([[x, y, z, rad], [mx, my, mz, rad * 0.86], [ex, ey, ez, rad * (dep ? 0.7 : 0.42)]], 5) });
      if (dep) for (var k = 0, n = 2 + (r() < 0.45 ? 1 : 0); k < n; k++) { var a = r() * 6.28, q = 0.55 + r() * 0.35, vx = dx + Math.cos(a) * q, vy = dy + 0.35, vz = dz + Math.sin(a) * q, l = Math.hypot(vx, vy, vz); limb(k ? mx : ex, k ? my : ey, k ? mz : ez, vx / l, vy / l, vz / l, len * (0.62 + r() * 0.2), rad * 0.72, dep - 1); }
    }
    for (var i = 0; i < 8; i++) { var a = i / 8 * 6.28 + r() * 0.5, t = 0.25 + r() * 0.8, l = Math.hypot(t, 1); limb(Math.cos(a) * 0.12, -0.05, Math.sin(a) * 0.12, Math.cos(a) * t / l, 1 / l, Math.sin(a) * t / l, 0.5 + r() * 0.15, 0.062, 2); }
    return shade(K.merge(items), up(1.25, 0.75));
  };
  G.geo.table = function () {
    var items = [], r = rng(5);
    [[0, 0.62, 0, 1.35], [0.35, 0.98, 0.2, 0.85], [-0.5, 0.36, 0.45, 0.75]].forEach(function (T, k) {
      var top = new THREE.CylinderGeometry(T[3], T[3] * 0.62, 0.13, 26, 2), p = top.attributes.position, sd = k * 9;
      for (var i = 0; i < p.count; i++) { var x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), l = Math.hypot(x, z), w = 1 + 0.13 * Math.sin(a * 5 + sd) + 0.07 * Math.sin(a * 13 + sd); p.setXYZ(i, x * w, p.getY(i) + l * l * 0.10 / T[3], z * w); }
      top.computeVertexNormals(); items.push({ geo: X(top, T[0], T[1], T[2]) });
      for (i = 0; i < 26; i++) { var b = r() * 6.28, d = Math.sqrt(r()) * T[3] * 0.92, h = 0.08 + r() * 0.07; items.push({ geo: X(new THREE.ConeGeometry(0.045, h, 4), T[0] + Math.cos(b) * d, T[1] + 0.09 + d * d * 0.1 / T[3] + h * 0.3, T[2] + Math.sin(b) * d) }); }
      items.push({ geo: tube([[0, -0.1, 0, 0.2], [T[0] * 0.5, T[1] * 0.5, T[2] * 0.5, 0.12], [T[0], T[1], T[2], 0.24]], 7) });
    });
    return shade(K.merge(items), function (x, y, z) { var l = Math.hypot(x, z), e = ss(0.75, 1.4, l) * 0.55, b = 0.4 + ss(0.15, 0.9, y) * 0.5; return [b + e, b + e * 0.95, b + e * 0.85]; });
  };
  G.geo.brain = function () {
    var g = new THREE.IcosahedronGeometry(1, 11), p = g.attributes.position, cl = [];
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = K.noise2(x * 1.3 + 4, z * 1.3 + y) - 0.5, w = Math.sin(x * 15 + Math.sin(z * 8 + y * 5) * 2.3) * Math.sin(z * 9 + Math.sin(x * 7) * 2), k = 1 + n * 0.28 + Math.abs(w) * 0.05;
      p.setXYZ(i, x * k, Math.max(-0.15, y * k * 0.68), z * k); cl.push((0.4 + 0.6 * ss(-0.1, 0.45, y)) * (0.62 + 0.55 * Math.abs(w)));
    }
    smooth(g); var m = K.merge([{ geo: g }]); return shade(m, function (x, y, z, i) { return cl[i]; });
  };
  G.geo.fan = function () {   // gorgonian: a net of fine branches in one plane
    var items = [], r = rng(17);
    function br(x, y, a, len, rad, dep) {
      var ex = x + Math.sin(a) * len, ey = y + Math.cos(a) * len; items.push({ geo: tube([[x, y, Math.sin(x * 3) * 0.08, rad], [ex, ey, Math.sin(ex * 3) * 0.08, rad * 0.7]], 3, true) });
      if (dep) for (var k = -1; k <= 1; k++) if (k || r() < 0.65) br(ex, ey, a * 0.92 + k * (0.36 + r() * 0.16), len * (0.74 + r() * 0.12), rad * 0.72, dep - 1);
    }
    br(0, -0.05, 0, 0.3, 0.05, 4); return shade(K.merge(items), function (x, y) { return 0.45 + 0.75 * ss(0, 1.1, Math.hypot(x, y)); });
  };
  G.geo.tube = function () {
    var items = [], r = rng(8);
    for (var i = 0; i < 8; i++) { var a = r() * 6.28, d = 0.08 + r() * 0.24, h = 0.45 + r() * 0.95, lx = Math.cos(a) * 0.22, lz = Math.sin(a) * 0.22, x = Math.cos(a) * d, z = Math.sin(a) * d, w = 0.085 + r() * 0.05;
      items.push({ geo: tube([[x, -0.05, z, w * 0.7], [x + lx * h * 0.35, h * 0.4, z + lz * h * 0.35, w], [x + lx * h * 0.9, h * 0.92, z + lz * h * 0.9, w * 1.18], [x + lx * h, h, z + lz * h, w * 1.02], [x + lx * h * 0.95, h * 0.93, z + lz * h * 0.95, w * 0.72], [x + lx * h * 0.7, h * 0.66, z + lz * h * 0.7, w * 0.5]], 9, true) }); }
    return shade(K.merge(items), up(1.2, 0.3));
  };
  G.geo.barrel = function () {
    var pts = [[0.42, -0.1], [0.62, 0.15], [0.78, 0.55], [0.8, 0.95], [0.7, 1.25], [0.6, 1.28], [0.52, 1.1], [0.48, 0.7], [0.1, 0.5]].map(function (q) { return new THREE.Vector2(q[0], q[1]); });
    var g = new THREE.LatheGeometry(pts, 36), p = g.attributes.position; for (var i = 0; i < p.count; i++) { var x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + 0.07 * Math.sin(a * 14) + 0.05 * Math.sin(a * 5 + p.getY(i) * 3); p.setX(i, x * k); p.setZ(i, z * k); }
    g.computeVertexNormals(); return shade(K.merge([{ geo: g }]), function (x, y, z) { var l = Math.hypot(x, z), a = Math.atan2(z, x); return (l < 0.56 ? 0.28 : 0.5 + 0.5 * ss(0, 1.1, y)) * (0.8 + 0.2 * Math.sin(a * 14)); });
  };
  G.geo.lettuce = function () {
    var items = [], r = rng(29);
    for (var i = 0; i < 11; i++) {
      var a = i * 2.4, g = new THREE.PlaneGeometry(0.75, 0.62, 9, 4), p = g.attributes.position;
      for (var j = 0; j < p.count; j++) { var x = p.getX(j), v = p.getY(j) + 0.31, b = x * 1.6; p.setXYZ(j, Math.sin(b) * (0.24 + v * 0.62), v * (0.85 - v * 0.3) + Math.sin(x * 21 + i) * 0.05 * v, Math.cos(b) * (0.24 + v * 0.62) - 0.22 + Math.cos(x * 17) * 0.05 * v); }
      g.computeVertexNormals(); items.push({ geo: X(g, Math.sin(a) * i * 0.03, -0.04 + r() * 0.04, Math.cos(a) * i * 0.03, 0, a, 0, 0.7 + i * 0.05) });
    }
    return shade(K.merge(items), up(0.62, 0.6));
  };
  G.geo.whip = function () { var items = [], r = rng(31); for (var i = 0; i < 9; i++) { var a = r() * 6.28, b = r() * 0.5, h = 1 + r() * 1.1, pts = []; for (var k = 0; k <= 6; k++) { var t = k / 6; pts.push([Math.cos(a) * (0.05 + b * t * t) + Math.sin(t * 5 + i) * 0.05, h * t, Math.sin(a) * (0.05 + b * t * t), 0.028 * (1 - t * 0.55)]); } items.push({ geo: tube(pts, 4) }); } return shade(K.merge(items), up(1.8, 0.5)); };
  G.geo.anemone = function () {
    var items = [{ geo: X(cyl(0.3, 0.24, 0.2, 12), 0, 0.08, 0) }], r = rng(37);
    for (var i = 0; i < 46; i++) { var a = i * 2.4, d = Math.sqrt(i / 46) * 0.3, o = 0.25 + d * 1.6, h = 0.3 + r() * 0.12; items.push({ geo: tube([[Math.cos(a) * d, 0.16, Math.sin(a) * d, 0.026], [Math.cos(a) * (d + o * 0.13), 0.16 + h * 0.6, Math.sin(a) * (d + o * 0.13), 0.023], [Math.cos(a) * (d + o * 0.32), 0.16 + h, Math.sin(a) * (d + o * 0.32), 0.03]], 4) }); }
    return shade(K.merge(items), up(0.5, 0.9));
  };
  G.geo.kelp = function () {   // one metre tall here; the instance stretches it to 10-35 m
    var items = [], r = rng(21), N = 46;
    for (var i = 0; i < N; i++) {
      var y = 0.05 + Math.pow(i / N, 0.9) * 0.93, top = ss(0.8, 1, y), L = 0.75 + r() * 0.35 + top * 1.1, g = new THREE.PlaneGeometry(1, 1, 5, 1), p = g.attributes.position, tw = (r() - 0.5) * 1.4, dr = 0.018 + r() * 0.02 - top * 0.03;
      for (var j = 0; j < p.count; j++) { var u = p.getX(j) + 0.5, v = p.getY(j); p.setXYZ(j, u * L * (1 - u * 0.12), y + v * 0.017 * Math.cos(tw) - u * u * dr + Math.sin(u * 6 + i) * 0.0018, v * 0.32 * Math.sin(tw) + Math.sin(u * 4 + i) * 0.06); }
      g.computeVertexNormals(); g.rotateY(r() * 6.28); var b = 0.62 + 0.38 * y; C.setRGB(0.8 * b, 0.66 * b, 0.24 * b); items.push({ geo: g, color: '#' + C.getHexString() });
    }
    return K.merge(items);
  };
  G.geo.head = function (seed) {   // a coral head: old limestone, undercut at the foot
    var g = new THREE.IcosahedronGeometry(1, 13), p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = K.noise2(x * 1.5 + seed, z * 1.5 + y * 1.1 - seed) - 0.5, m = K.noise2(x * 4.1 - seed, z * 4.1 + y * 3.3) - 0.5, f = K.noise2(x * 10 + seed, z * 10 + y * 9) - 0.5, k = 1 + n * 0.75 + m * 0.28 + f * 0.1, w = 0.72 + 0.38 * ss(-0.5, 0.35, y);
      p.setXYZ(i, x * k * w, y * k * 0.78, z * k * w);
    }
    smooth(g); var q = K.merge([{ geo: g }]), nn = q.attributes.normal;
    return shade(q, function (x, y, z, i) {
      var u = nn.getY(i), a = K.noise2(x * 3 + seed, z * 3 + y * 2), b = K.noise2(x * 5 - seed, z * 5 - y * 4), d = 0.3 + 0.7 * ss(-0.5, 0.5, y + u * 0.35), c = [0.62, 0.56, 0.48];
      if (a > 0.56) c = PF.mixC(c, [0.66, 0.44, 0.48], ss(0.56, 0.66, a) * 0.85); if (b > 0.58) c = PF.mixC(c, [0.52, 0.52, 0.34], ss(0.58, 0.68, b) * 0.8); if (a < 0.36) c = PF.mixC(c, [0.46, 0.38, 0.48], ss(0.36, 0.28, a) * 0.8);
      return [c[0] * d, c[1] * d, c[2] * d];
    });
  };

  /* n random spots on a mesh's upper faces (world space): fn(pos, normal) */
  G.growOn = function (o, n, fn, r, minUp) {
    r = r || rng(5); o.updateMatrixWorld(true); var L = [];
    o.traverse(function (m) { if (m.isMesh && !m.isInstancedMesh) L.push(m); });
    L.forEach(function (m) {
      var p = m.geometry.attributes.position, ix = m.geometry.index, T = (ix ? ix.count : p.count) / 3, a = new V3(), b = new V3(), c = new V3(), e = new V3(), f = new V3(), cum = [], sum = 0, at = function (i) { return ix ? ix.getX(i) : i; };
      for (var t = 0; t < T; t++) { a.fromBufferAttribute(p, at(t * 3)); b.fromBufferAttribute(p, at(t * 3 + 1)); c.fromBufferAttribute(p, at(t * 3 + 2)); var ar = e.subVectors(b, a).cross(f.subVectors(c, a)).length(); sum += ar < (o.isMesh ? 0 : 0.02) ? 0 : ar; cum.push(sum); }
      var want = Math.round(n / L.length), tries = want * 8, nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
      while (want > 0 && tries-- > 0) {
        var s = r() * sum, lo = 0, hi = T - 1; while (lo < hi) { var md = (lo + hi) >> 1; if (cum[md] < s) lo = md + 1; else hi = md; }
        a.fromBufferAttribute(p, at(lo * 3)); b.fromBufferAttribute(p, at(lo * 3 + 1)); c.fromBufferAttribute(p, at(lo * 3 + 2));
        e.subVectors(b, a).cross(f.subVectors(c, a)).normalize().applyMatrix3(nm).normalize(); if (e.y < (minUp == null ? 0.2 : minUp)) continue;
        var u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; } var q = new V3().copy(a).addScaledVector(b.sub(a), u).addScaledVector(c.sub(a), v).applyMatrix4(m.matrixWorld);
        fn(q, e.clone()); want--;
      }
    });
  };

  /* ---------------------------------------------------------------- wrecks: a hull with holes, broken open */
  var NOISE3 = 'float gH(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }\n' +
    'float gN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(gH(i), gH(i + vec3(1,0,0)), f.x), mix(gH(i + vec3(0,1,0)), gH(i + vec3(1,1,0)), f.x), f.y), mix(mix(gH(i + vec3(0,0,1)), gH(i + vec3(1,0,1)), f.x), mix(gH(i + vec3(0,1,1)), gH(i + vec3(1,1,1)), f.x), f.y), f.z); }\n';
  function hullMat(tex, s, o) {   // o: cut (z of the break), side (+1 keep z > cut), hole (0..1), sc
    var f = function (body) {
      return body.replace('void main() {', NOISE3 + 'void main() {').replace('#include <color_fragment>', '#include <color_fragment>\n{ vec3 q = vPfL; float br = gN(q * 0.9) * 1.6 + gN(q * 3.1) * 0.7;\n' +
        (o.cut == null ? 'float e1 = 9.0;\n' : 'float e1 = (q.z - ' + o.cut.toFixed(2) + ') * ' + o.side.toFixed(1) + ' + br - 1.2;\n') +
        'float hn = gN(q * ' + o.sc.toFixed(2) + ' + 7.3) * 0.7 + gN(q * ' + (o.sc * 3.3).toFixed(2) + ') * 0.3; float e2 = (' + o.hole.toFixed(3) + ' - hn) * 9.0;\n' +
        'if (min(e1, e2) < 0.0) discard;\n diffuseColor.rgb *= mix(0.25, 1.0, smoothstep(0.0, 0.5, min(e1, e2)));\n' +
        'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.2, 0.12), smoothstep(0.48, 0.7, gN(q * 0.55 + 2.0)) * 0.55); if (!gl_FrontFacing) diffuseColor.rgb *= 0.7; }');
    };
    return PF.mat({ vertexColors: true, roughness: 0.93, metalness: o.metal || 0, side: THREE.DoubleSide, tri: { t: tex, s: s, k: 1, g: 1.3, local: true }, fragment: f, key: 'wk' + [o.cut, o.side, o.hole, o.sc].join('_') });
  }
  function shipMesh(L, B, D, op, mat) { var H = PF.hullParts(L, B, D, op), g = new THREE.Group(); [H.hull, H.deck].forEach(function (q, i) { if (i && op.noDeck) return; var m = new THREE.Mesh(q, mat); m.castShadow = m.receiveShadow = true; g.add(m); }); g.userData.H = H; return g; }
  function rail(list, pts, h, col) {   // posts and two rails along a polyline
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / 1.6)), gone = Math.sin(i * 7.3 + a[2]) > 0.55; if (gone) continue;
      for (var k = 0; k < n; k++) { var t = k / n; list.push({ geo: X(cyl(0.04, 0.045, h, 5), a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + h / 2, a[2] + (b[2] - a[2]) * t), color: col }); }
      [h, h * 0.55].forEach(function (y) { list.push({ geo: tube([[a[0], a[1] + y, a[2], 0.035], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + y - 0.06, (a[2] + b[2]) / 2, 0.035], [b[0], b[1] + y, b[2], 0.035]], 4, true), color: col }); });
    }
  }
  G.buildMaiden = function (merged) {
    var s = PF.SITES.maiden, y = PF.height(s.x, s.z), r = rng(5), out = [];
    var op = { free: 4.4, wl: -1.6, bulw: 1.0, rake: 4.2, full: 0.34, side: 0x8a8478, bottom: 0xa8523c, stripe: 0xb0a890, deck: 0x6e5a48, inner: 0x5a4a40 }, L = 72, B = 12, D = 4.6;
    function half(cut, side, off, px, py, pz, rx, ry, rz) {
      var g = shipMesh(L, B, D, op, hullMat('rust', 5, { cut: cut, side: side, hole: 0.66, sc: 0.42, metal: 0.15 })), H = g.userData.H, it = [], RUST = [0xa86a4a, 0x96604a, 0xb07a58, 0x7e6454];
      function dy(z) { return H.deckY(z / L + 0.5); }
      function wd(z) { return H.b(z / L + 0.5); }
      // frames and stringers seen through the holes and at the break
      for (var z = side > 0 ? cut + 0.8 : -L / 2 + 2; side > 0 ? z < L / 2 - 6 : z < cut - 0.6; z += 2.2) {
        var w = wd(z) - 0.18, d0 = H.dk(z / L + 0.5), tp = dy(z), pts = []; for (var k = 0; k <= 12; k++) { var a = (k / 6 - 1) * PI / 2; pts.push([w * Math.sin(a), tp - (tp + d0 - 0.2) * Math.pow(Math.cos(a), op.full), z, 0.13]); }
        it.push({ geo: tube(pts, 4, true), color: 0x9a6246 }); it.push({ geo: X(box(w * 1.9, 0.2, 0.2), 0, tp - 0.25, z), color: 0x8a6046 });
      }
      var z0 = side > 0 ? cut + 1 : -L / 2 + 3, z1 = side > 0 ? L / 2 - 8 : cut - 1; it.push({ geo: X(box(w * 1.7 || 8, 0.18, (z1 - z0)), 0, -1.2, (z0 + z1) / 2), color: 0x4a342a });
      [1, -1].forEach(function (sd) { var pl = []; for (var q = z0; q < z1; q += 4) pl.push([sd * (wd(q) - 0.1), H.sh(q / L + 0.5), q]); rail(it, pl, 1.0, 0x8a6a50); });
      if (side > 0) {   // foredeck: hatches, derricks, windlass, anchors, chain
        [-1, 9].forEach(function (hz, i) { it.push({ geo: X(box(7, 1.1, 6.4), 0, dy(hz) + 0.5, hz), color: RUST[i] }); for (var c = 0; c < 4; c++) if (!(i === 0 && c === 2)) it.push({ geo: X(box(7.3, 0.18, 1.45), i ? 0 : c * 0.3, dy(hz) + 1.15, hz - 2.4 + c * 1.6, 0, i ? 0 : c * 0.12, i ? 0 : c === 3 ? 0.35 : 0), color: 0x7c7058 }); });
        it.push({ geo: tube([[0, dy(4), 4, 0.42], [0, dy(4) + 7, 4, 0.34], [0.2, dy(4) + 13, 4.2, 0.22]], 10), color: 0x7a5a44 }); it.push({ geo: X(box(4.4, 0.28, 0.5), 0, dy(4) + 8.6, 4), color: 0x6a4a3a });
        [[1.7, 11, 1.9], [-1.7, -4.6, 2.6]].forEach(function (q) { var a = [q[0], dy(4) + 1.6, 4.2], b = [q[0] * 1.6, dy(4) + 7.4, 4 + q[1] * 0.8]; it.push({ geo: tube([[a[0], a[1], a[2], 0.2], [b[0], b[1], b[2], 0.13]], 7), color: 0x8a6a4a }); it.push({ geo: tube([[b[0], b[1], b[2], 0.03], [q[0] * 0.8, dy(4) + 9.6, 4.1, 0.03]], 3, true), color: 0x3a2e28 }); it.push({ geo: tube([[b[0], b[1], b[2], 0.03], [b[0], b[1] - 4, b[2] + 0.4, 0.03]], 3, true), color: 0x3a2e28 }); it.push({ geo: X(new THREE.TorusGeometry(0.22, 0.06, 6, 10, 4.6), b[0], b[1] - 4.2, b[2] + 0.4), color: 0x4a3a30 }); });
        for (var g2 = 0; g2 < 2; g2++) { it.push({ geo: X(cyl(0.55, 0.55, 1.4, 12), g2 ? 1.6 : -1.6, dy(22) + 0.7, 22, 0, 0, PI / 2), color: 0x4a4038 }); it.push({ geo: X(cyl(0.25, 0.3, 0.9, 10), g2 ? 2.4 : -2.4, dy(25) + 0.45, 25), color: 0x3a3430 }); }
        [1, -1].forEach(function (sd) { var ax = sd * (wd(28) + 0.55), ay = dy(28) - 1.6; it.push({ geo: tube([[ax, ay + 1.4, 28, 0.14], [ax * 1.06, ay - 0.9, 28, 0.17]], 7), color: 0x3e3630 }); it.push({ geo: X(new THREE.TorusGeometry(0.95, 0.17, 7, 14, PI), ax * 1.06, ay - 0.1, 28, 0, PI / 2, PI), color: 0x3e3630 }); });
        for (var ch = 0; ch < 26; ch++) { var ct = ch / 26; it.push({ geo: X(new THREE.TorusGeometry(0.17, 0.05, 5, 8), -wd(28) - 0.8 - ct * 5, dy(28) - 2.4 - ct * 5 - Math.sin(ct * PI) * 1.4, 28 + ct * 2, ch % 2 ? PI / 2 : 0, 0.6, 0.8), color: 0x4a3a30 }); }
      } else {          // aft: the bridge tower, funnel, lifeboats, screw and rudder
        var bz = -22, by = dy(bz);
        [[9.6, 2.7, 13, 0], [8.8, 2.6, 10.5, 0.5], [8.2, 2.5, 7.5, 1.4]].forEach(function (q, i) {
          var fy = by + 1.35 + i * 2.75; it.push({ geo: X(box(q[0], q[1], q[2]), 0, fy, bz + q[3]), color: [0xb4ab98, 0xbdb4a2, 0xc6beac][i] }); it.push({ geo: X(box(q[0] + 1.5, 0.16, q[2] + 1.4), 0, fy + 1.38, bz + q[3]), color: 0x7a6a58 });
          for (var a = 0; a < 7; a++) { var wx = (a / 6 - 0.5) * (q[0] - 1.6), big = i === 2; it.push({ geo: X(big ? box(0.95, 0.95, 0.1) : cyl(0.28, 0.28, 0.1, 12).rotateX(PI / 2), wx, fy + 0.25, bz + q[3] + q[2] / 2 + 0.03), color: 0x10181c }); }
          for (a = 0; a < 6; a++) [1, -1].forEach(function (sd) { it.push({ geo: X(cyl(0.28, 0.28, 0.1, 12).rotateZ(PI / 2), sd * (q[0] / 2 + 0.03), fy + 0.25, bz + q[3] + (a / 5 - 0.5) * (q[2] - 1.6)), color: 0x10181c }); });
          var hx = q[0] / 2 + 0.65, hz2 = q[2] / 2 + 0.6, yy = fy + 1.45, zz = bz + q[3]; rail(it, [[hx, yy, zz - hz2], [hx, yy, zz], [hx, yy, zz + hz2], [0, yy, zz + hz2], [-hx, yy, zz + hz2], [-hx, yy, zz], [-hx, yy, zz - hz2]], 0.95, 0x9a8a74);
        });
        [1, -1].forEach(function (sd) { it.push({ geo: X(box(2.4, 1.1, 2.2), sd * 5.3, by + 7.2, bz + 4), color: 0xb0a690 }); });
        it.push({ geo: tube([[0, by + 7, bz - 4.5, 1.55], [0.1, by + 11, bz - 5.2, 1.5], [0.15, by + 13.4, bz - 5.6, 1.45], [0.15, by + 13.2, bz - 5.6, 1.2], [0.1, by + 10, bz - 5, 1.1]], 20, true), color: 0x39424c }); it.push({ geo: X(cyl(1.6, 1.62, 1.2, 20, 1), 0.1, by + 11.6, bz - 5.3, -0.17, 0, 0), color: 0xb8492e });
        it.push({ geo: tube([[0, by + 8, bz + 2, 0.2], [0, by + 15, bz + 1.8, 0.13], [0.6, by + 18, bz + 1.6, 0.07]], 7), color: 0x7a6048 }); it.push({ geo: X(box(2.8, 0.14, 0.14), 0.1, by + 14, bz + 1.8, 0, 0, 0.12), color: 0x7a6048 });
        [0.9, -0.9].forEach(function (q) { it.push({ geo: tube([[q * 1.4, by + 14, bz + 1.8, 0.025], [q * 4, by + 1, bz + 12, 0.025]], 3, true), color: 0x3a2e28 }); });
        [1, -1].forEach(function (sd) { for (var a = 0; a < 2; a++) { var lz = bz - 3 + a * 5; [-1.5, 1.5].forEach(function (o2) { it.push({ geo: tube([[sd * 4.6, by + 4, lz + o2, 0.09], [sd * 5.4, by + 6.6, lz + o2, 0.08], [sd * 6.4, by + 6.6, lz + o2, 0.06]], 5), color: 0x8a7a64 }); }); if (sd > 0 || a) { var lb = new THREE.SphereGeometry(1, 14, 8, 0, PI * 2, PI / 2, PI / 2); lb.scale(0.75, 0.75, 2.2); it.push({ geo: X(lb, sd * 6.2, by + 5.8 - (sd < 0 ? 1 : 0), lz, sd < 0 ? 0.4 : 0, 0, 0), color: 0xc8b48a }); } } });
        it.push({ geo: X(cyl(0.6, 0.35, 1.6, 12).rotateX(PI / 2), 0, -2.2, -L / 2 - 0.7), color: 0x6a5a3a });
        for (k = 0; k < 4; k++) it.push({ geo: X(PF.fin({ root: [0, 0.3, 0.3], span: [0.35, 1.9, -0.1], c0: 0.9, c1: 0.7, thick: 0.16 }), 0, -2.2, -L / 2 - 0.9, 0, 0, k * PI / 2 + 0.3), color: 0x9a7a3a });
        it.push({ geo: X(box(0.35, 4.4, 2), 0, -1.6, -L / 2 - 2.4), color: 0x5a3a2e });
      }
      // rusticles hanging off the rails
      for (k = 0; k < 150; k++) { var qz = z0 + r() * (z1 - z0), sd2 = r() < 0.5 ? 1 : -1, h2 = 0.4 + r() * r() * 2.2; it.push({ geo: X(new THREE.ConeGeometry(0.07 + r() * 0.08, h2, 5).rotateX(PI), sd2 * (wd(qz) + 0.03), H.sh(qz / L + 0.5) - 0.3 - h2 / 2 - r() * 1.6, qz), color: r() < 0.5 ? 0x9a4e22 : 0x6e3a20 }); }
      var bits = merged(it, { roughness: 0.95, m: 'rust', side: THREE.DoubleSide }); g.add(bits);
      var piv = new THREE.Group(); g.position.z = off; piv.add(g); piv.position.set(px, py, pz); piv.rotation.set(rx, ry, rz); PF.scene.add(piv); out.push(piv); return piv;
    }
    half(-4, 1, -16, s.x + 12, y + 3.4, s.z + 16, 0.04, 0.5, 0.3);
    half(-6, -1, 21, s.x - 18, y + 3.8, s.z - 12, -0.06, 0.62, -0.08);
    // spilled cargo: ribbed containers and drums
    var items = [];
    for (var i = 0; i < 14; i++) {
      var a = r() * 6.28, d = 8 + r() * 30, cx = s.x + Math.cos(a) * d, cz = s.z + Math.sin(a) * d, M = new THREE.Matrix4().compose(new V3(cx, PF.height(cx, cz) + 1.0, cz), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.4, r() * 6, (r() - 0.5) * 0.6)), new V3(1, 1, 1)), col = [0xc05a40, 0x4a8ab0, 0x96a85a, 0xd8a448, 0x8a8a86][Math.floor(r() * 5)];
      items.push({ geo: box(2.3, 2.5, 5.9).applyMatrix4(M), color: col });
      for (var q = 0; q < 15; q++) { items.push({ geo: X(box(2.42, 2.4, 0.16), 0, 0, -2.75 + q * 0.39).applyMatrix4(M), color: col }); }
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (c) { items.push({ geo: X(box(0.16, 0.16, 6), c[0] * 1.15, c[1] * 1.25, 0).applyMatrix4(M), color: 0x3a2e28 }); });
    }
    for (i = 0; i < 26; i++) { a = r() * 6.28; d = 6 + r() * 26; cx = s.x + Math.cos(a) * d; cz = s.z + Math.sin(a) * d; items.push({ geo: X(cyl(0.32, 0.32, 0.95, 14), cx, PF.height(cx, cz) + 0.25, cz, PI / 2 - 0.2, r() * 6, 0), color: [0x8a4a2a, 0x3a5a6a, 0x9a8a3a][i % 3] }); }
    var deb = merged(items, { roughness: 0.9, m: 'rust' }); PF.scene.add(deb); out.push(deb); G.maiden = out;
  };
  G.buildGull = function (merged) {
    var s = PF.SITES.gull, y = PF.height(s.x, s.z), r = rng(9), it = [], op = { free: 2.6, wl: -9, bulw: 0.7, rake: 2.6, full: 0.55, side: 0x6a4c36, bottom: 0x4a3a2c, stripe: 0x8a6a48, deck: 0x7a5e42, inner: 0x5e4632 }, L = 31, B = 8.6, D = 3.4;
    var g = shipMesh(L, B, D, op, hullMat('wood', 2.6, { hole: 0.56, sc: 0.62 })), H = g.userData.H;
    for (var z = -13; z < 12; z += 1.25) { var t = z / L + 0.5, w = H.b(t) - 0.12, tp = H.sh(t) + (Math.sin(z * 5) > 0.2 ? 0.5 : -0.3), d = H.dk(t), pts = []; for (var k = 0; k <= 12; k++) { var a = (k / 6 - 1) * PI / 2; pts.push([w * Math.sin(a), tp - (tp + d - 0.15) * Math.pow(Math.cos(a), 0.55), z, 0.15]); } it.push({ geo: tube(pts, 5), color: 0x5a4230 }); }
    it.push({ geo: X(box(0.4, 0.4, 28), 0, -2.9, -0.5), color: 0x4a3626 }); it.push({ geo: X(box(5.4, 2.3, 5), 0, H.deckY(0.12) + 1.1, -12), color: 0x7a5a40 }); it.push({ geo: X(box(6, 0.2, 5.6), 0, H.deckY(0.12) + 2.35, -12, 0, 0, 0.05), color: 0x8a6a48 });
    for (k = 0; k < 4; k++) it.push({ geo: X(box(0.8, 0.8, 0.1), -1.9 + k * 1.27, H.deckY(0.12) + 1.3, -14.55), color: 0x181410 });
    it.push({ geo: tube([[0, 1, -3.5, 0.36], [0.4, 6, -3.3, 0.32], [1.4, 11.5, -3, 0.22]], 10), color: 0x6a4e38 }); it.push({ geo: tube([[-2.6, 8.6, -3.2, 0.13], [0.8, 9, -3.1, 0.17], [4.2, 9.8, -3, 0.12]], 7), color: 0x6a4e38 });
    it.push({ geo: tube([[0, 1.6, 4.5, 0.36], [2.6, 3.4, 5.4, 0.34], [9.5, 0.4, 8, 0.24], [14, -1.2, 9.6, 0.16]], 10), color: 0x5e4632 });   // the fore mast, down over the side
    it.push({ geo: tube([[0, 2.4, 14.5, 0.24], [0, 4.4, 20.5, 0.12]], 8), color: 0x6a4e38 });
    [[2.6, 1], [-2.6, 1], [3.2, -1], [-3.2, -1]].forEach(function (q) { it.push({ geo: tube([[1, 9.2, -3.1, 0.025], [q[0] * 1.35, 1.8, -3 + q[1] * 2.5, 0.025]], 3, true), color: 0x3a2e24 }); });
    for (k = 0; k < 5; k++) { it.push({ geo: tube([[3.0, H.deckY(0.4) + 0.4, -6 + k * 2.6, 0.24], [4.7, H.deckY(0.4) + 0.5, -6 + k * 2.6, 0.17]], 10), color: 0x30302e }); it.push({ geo: X(new THREE.TorusGeometry(0.9, 0.08, 6, 18), -2.9, H.deckY(0.4) + 0.2, -5 + k * 2.4, 1.2, 0.2, 0), color: 0x8a7a58 }); }
    // torn sail still on its yard
    var sg = new THREE.PlaneGeometry(6, 5, 14, 12), p = sg.attributes.position; for (k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 1.4) * 0.3 + Math.sin(p.getY(k) * 1.1) * 0.5); sg.computeVertexNormals(); var sq = K.merge([{ geo: sg, color: 0xb8ab8a }]);
    var sail = new THREE.Mesh(sq, hullMat('skin', 2, { hole: 0.5, sc: 0.7 })); sail.position.set(0.9, 6.4, -2.9); g.add(sail);
    g.add(merged(it, { roughness: 0.95, m: 'wood', side: THREE.DoubleSide })); g.position.set(s.x, y + 1.3, s.z); g.rotation.set(0.05, 2.1, 0.36); PF.scene.add(g); G.gull = [g];
  };

  /* ---------------------------------------------------------------- bait balls: every fish is moved in the vertex shader */
  G.buildBait = function (scene) {
    var S = PF.SITES, n = (OASIS.deviceTier && OASIS.deviceTier() === 'low') ? 500 : 1500;
    var fish = new THREE.OctahedronGeometry(1, 1); fish.scale(0.055, 0.1, 0.34); smooth(fish); var tail = new THREE.BufferGeometry(); tail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.28, 0, 0.13, -0.5, 0, 0.0, -0.4, 0, 0, -0.28, 0, 0, -0.4, 0, -0.13, -0.5], 3)); tail.computeVertexNormals();
    var geo = shade(K.merge([{ geo: fish }, { geo: tail }]), function (x, y) { return y > 0.045 ? [0.16, 0.32, 0.42] : y > 0.015 ? [0.5, 0.72, 0.78] : [0.92, 0.97, 1]; });
    var FN = 'attribute vec4 aS; uniform vec4 uPfPush; uniform float uBk;\n' +
      'vec3 bPos(float t, vec4 s, vec3 o){ float a = s.x * 6.2832 + t * (0.34 + 0.16 * s.y); float la = asin(s.z * 2.0 - 1.0) + 0.35 * sin(t * 0.21 + s.x * 6.28); float rr = (3.4 + 3.2 * s.w) * (1.0 + 0.32 * sin(a * 2.0 + t * 0.35) + 0.22 * sin(la * 3.0 - t * 0.5)) * uBk;\n' +
      '  vec3 p = vec3(cos(la) * cos(a) * rr * 1.25, sin(la) * rr * 0.8 + sin(a + t * 0.17) * 1.2, cos(la) * sin(a) * rr); vec3 d = p + o - uPfPush.xyz; float l = max(length(d), 0.01); return p + d / l * pow(max(0.0, 1.0 - l / 9.0), 1.5) * 8.0; }\n' +
      'mat3 bRot(float t, vec4 s, vec3 o){ vec3 f = normalize(bPos(t + 0.06, s, o) - bPos(t, s, o)), r = normalize(cross(vec3(0.0, 1.0, 0.0), f)); return mat3(r, cross(f, r), f); }\n';
    var UB = { value: 1 }, spots = [[S.reef.x + 46, -9, S.reef.z - 52, 0.8], [S.maiden.x + 2, PF.height(S.maiden.x, S.maiden.z) + 19, S.maiden.z + 2, 1.05], [S.kelp.x + 120, -11, S.kelp.z + 60, 1.0], [S.haven.x + 190, -8, S.haven.z - 30, 0.7]];
    var r = rng(99), list = [];
    var mat = PF.mat({ merged: true, glow: 0, roughness: 0.22, metalness: 0.65, env: 2.2, side: THREE.DoubleSide, key: 'bait', vhead: FN, vnormal: 'objectNormal = bRot(uPfTime, aS, modelMatrix[3].xyz) * objectNormal;', vertex: 'transformed.x += sin(uPfTime * 13.0 + aS.x * 40.0 + transformed.z * 7.0) * 0.05 * smoothstep(0.2, -0.5, transformed.z); transformed = bRot(uPfTime, aS, modelMatrix[3].xyz) * transformed * (0.75 + aS.w * 0.5) + bPos(uPfTime, aS, modelMatrix[3].xyz);' });
    mat.userData.uBk = UB; var pre = mat.onBeforeCompile; mat.onBeforeCompile = function (sh) { sh.uniforms.uBk = UB; pre(sh); };
    spots.forEach(function (q) {
      if (PF.height(q[0], q[2]) > q[1] - 5) q[1] = Math.min(-5.5, PF.height(q[0], q[2]) + 7);
      var g = new THREE.InstancedBufferGeometry(); ['position', 'normal', 'uv', 'color', 'emissive'].forEach(function (k) { g.setAttribute(k, geo.attributes[k]); });
      var A = new Float32Array(n * 4); for (var i = 0; i < A.length; i++) A[i] = r(); g.setAttribute('aS', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = Math.round(n * q[3]);
      var m = new THREE.Mesh(g, mat); m.position.set(q[0], q[1], q[2]); m.frustumCulled = false; m.userData.noCull = true; scene.add(m); list.push({ m: m, home: new V3(q[0], q[1], q[2]), pos: m.position });
    });
    G.bait = list;
    G.updateBait = function (t, cam) { list.forEach(function (b, i) { b.pos.set(b.home.x + Math.sin(t * 0.05 + i * 2) * 9, b.home.y + Math.sin(t * 0.09 + i) * 1.2, b.home.z + Math.cos(t * 0.043 + i) * 9); b.m.visible = b.pos.distanceTo(cam) < 130 && cam.y < 3; }); };
    return list;
  };
})();
