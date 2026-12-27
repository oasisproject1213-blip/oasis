/* =====================================================================================
   THE LAND OF THE GODS · armour that is cut to the body.

   Every plate is laid out on the measured torso of the person who wears it (LG.People geometry): the outline of each
   height is taken as one smooth convex curve, so a breastplate is a single clean form for men and women alike, and each
   point of it is then checked against the body and stands clear of it. Under it people wear a woven tunic instead of
   bare skin, and whatever lies hidden beneath the metal is not drawn at all: nothing can show through.

   LG.Armour.coat(per, o)      char-aina: a mail or scale coat with four mirror plates, a collar, waist lames, tassets
                               o: { base, plate, trim, gem, royal, light }
   LG.Armour.pauldrons(per, o) three lapped plates over each shoulder that move with the arm
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, PI = Math.PI, TAU = PI * 2, NA = 72, Y0 = -0.36, DY = 0.02, NY = 40, S = {};
  function sm(a, b, v) { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); }

  function shape(kind) {
    if (S[kind]) return S[kind];
    var g = LG.People.geometry(kind, 'body', 0), J = LG.PEOPLE_DATA[kind].joints, c = J.chest, p = g.attributes.position, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array;
    var rows = [], i, j, k, zc = -0.012, arm = J.sh[1] - c[1] - 0.1, ax = J.sh[0] - 0.028; for (i = 0; i < NY; i++) rows.push([]);
    for (i = 0; i < p.count; i++) {
      var w = 0; for (k = 0; k < 4; k++) if (si[i * 4 + k] < 4) w += sw[i * 4 + k]; if (w < 128) continue;
      var x = p.getX(i), y = p.getY(i) - c[1], z = p.getZ(i) - zc; if (y > arm && Math.abs(x) > ax) continue;
      var f = (y - Y0) / DY; for (j = Math.max(0, Math.floor(f) - 1); j <= Math.min(NY - 1, Math.floor(f) + 2); j++) if (Math.abs(f - j) < 1.3) rows[j].push(x, z);
    }
    var H = new Float32Array(NA), R = new Float32Array(NY * NA), O = new Float32Array(NY * NA), last = -1;
    for (j = 0; j < NY; j++) {
      var q = rows[j]; if (q.length < 24) { if (last >= 0) for (i = 0; i < NA; i++) R[j * NA + i] = R[last * NA + i]; continue; } last = j;
      for (i = 0; i < NA; i++) { var s = Math.sin(i / NA * TAU), co = Math.cos(i / NA * TAU), h = 0; for (k = 0; k < q.length; k += 2) h = Math.max(h, q[k] * s + q[k + 1] * co); H[i] = h; }
      for (i = 0; i < NA; i++) { var r = 9; for (k = -17; k <= 17; k++) r = Math.min(r, H[(i + k + NA) % NA] / Math.cos(k / NA * TAU)); R[j * NA + i] = r; }
    }
    for (var pass = 0; pass < 3; pass++) { O.set(R); for (j = 1; j < NY - 1; j++) for (i = 0; i < NA; i++) { var a = O[j * NA + i], b = (O[(j - 1) * NA + i] + O[(j + 1) * NA + i] + O[j * NA + (i + 1) % NA] + O[j * NA + (i + NA - 1) % NA]) / 4; R[j * NA + i] = Math.max(a, a * 0.4 + b * 0.6); } }
    // body points of the coarser mesh, to test plates against
    var gl = LG.People.geometry(kind, 'body', 1), P = gl.attributes.position.array, N = gl.attributes.normal.array;
    var T = S[kind] = { R: R, zc: zc, arm: arm, J: J, c: c, sh: J.sh[0], shy: J.sh[1] - c[1], P: P, N: N, kind: kind, m: J.sh[0] / 0.2 };
    T.r = function (a, y) { var fy = Math.max(0, Math.min(NY - 1.001, (y - Y0) / DY)), fa = (a / TAU + 4) * NA, i0 = Math.floor(fy), j0 = Math.floor(fa), u = fy - i0, v = fa - j0, m = j0 % NA, n = (j0 + 1) % NA; return (R[i0 * NA + m] * (1 - v) + R[i0 * NA + n] * v) * (1 - u) + (R[(i0 + 1) * NA + m] * (1 - v) + R[(i0 + 1) * NA + n] * v) * u; };
    T.at = function (a, y, off) { var r1 = T.r(a, y) + (off || 0); return [Math.sin(a) * r1, y, zc + Math.cos(a) * r1]; };
    // upper edge of the coat: high at the breast and the back, cut away under the arms
    T.top = function (a) { return T.shy - 0.012 + (arm - 0.004 - T.shy + 0.012) * sm(0.5, 0.88, Math.abs(Math.sin(a))); };
    return T;
  }

  /* move points (chest space, or any frame given by the 12 numbers of fr) out of the body until they clear it by m */
  function clear(T, pts, m, lo, hi) {
    var P = T.P, N = T.N, cy = T.c[1], i, k, sel = [];
    for (i = 0; i < P.length; i += 3) { var y = P[i + 1] - cy; if (y > lo && y < hi && Math.abs(P[i]) < T.sh + 0.2) sel.push(i); }
    for (var pass = 0; pass < 2; pass++) for (k = 0; k < pts.length; k++) {
      var q = pts[k], best = 9, bi = -1; for (i = 0; i < sel.length; i++) { var s = sel[i], dx = q[0] - P[s], dy = q[1] - (P[s + 1] - cy), dz = q[2] - P[s + 2], d = dx * dx + dy * dy + dz * dz; if (d < best) { best = d; bi = s; } }
      if (bi < 0) continue; var h = (q[0] - P[bi]) * N[bi] + (q[1] - P[bi + 1] + cy) * N[bi + 1] + (q[2] - P[bi + 2]) * N[bi + 2]; if (h < m) { h = m - h; q[0] += N[bi] * h; q[1] += N[bi + 1] * h; q[2] += N[bi + 2] * h; }
    }
    return pts;
  }
  /* a sheet of rows x cols points; closed: the last column joins the first */
  function sheet(pts, rows, cols, closed, flip) {
    var P = [], I = [], i, j, n = closed ? cols : cols - 1; pts.forEach(function (q) { P.push(q[0], q[1], q[2]); });
    for (i = 0; i < rows - 1; i++) for (j = 0; j < n; j++) { var a = i * cols + j, b = i * cols + (j + 1) % cols, c = a + cols, d = b + cols; if (flip) I.push(a, d, b, a, c, d); else I.push(a, b, d, a, d, c); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  /* how far the silk wrapped round the hips stands out, all the way round: the tassets hang over it */
  function drape(T) {
    var g = LG.People.geometry(T.kind, T.kind === 'f' ? 'cloth_long' : 'cloth_mid', 1), H = new Float32Array(NA), O = new Float32Array(NA), i, k; if (!g) return H; var p = g.attributes.position.array;
    for (i = 0; i < p.length; i += 3) { var y = p[i + 1] - T.c[1]; if (y < -0.47 || y > -0.24) continue; var b = Math.round((Math.atan2(p[i], p[i + 2] - T.zc) / TAU + 1) * NA) % NA; O[b] = Math.max(O[b], Math.hypot(p[i], p[i + 2] - T.zc)); }
    for (i = 0; i < NA; i++) for (k = -2; k <= 2; k++) H[i] = Math.max(H[i], O[(i + k + NA) % NA]); return H;
  }
  function rim(pts, r, closed) { var q = pts.slice(); if (closed) q.push(q[0], q[1]); return LG.tube(q, function () { return r; }, Math.min(120, q.length * 2), 7); }
  function lift(pts, k, y) { return pts.map(function (q) { var l = Math.hypot(q[0], q[2]) || 1; return [q[0] + q[0] / l * k, q[1] + (y || 0), q[2] + q[2] / l * k]; }); }

  /* a domed plate laid on the torso around (a0, y0): superellipse outline, raised middle, a rolled gilt rim and a lotus */
  function mirror(c, T, a0, y0, da, dy, off, plate, trim, gem, lotus) {
    var i, j, RI = 9, SE = 44, pts = [], edge = [], ring = [];
    function spot(ro, t, o) { var cs = Math.cos(t), sn = Math.sin(t), n = 2 / 2.9, u = Math.sign(cs) * Math.pow(Math.abs(cs), n) * ro, v = Math.sign(sn) * Math.pow(Math.abs(sn), n) * ro; return T.at(a0 + u * da, y0 + v * dy, off + o); }
    for (i = 0; i <= RI; i++) for (j = 0; j < SE; j++) { var ro = i / RI; pts.push(spot(ro, j / SE * TAU, 0.013 * (1 - ro * ro) + (ro > 0.99 ? -0.004 : 0))); }
    for (j = 0; j < SE; j++) { edge.push(spot(1, j / SE * TAU, 0.002)); ring.push(spot(0.82, j / SE * TAU, 0.0052)); }
    c.add2(sheet(pts, RI + 1, SE, true, false), plate); c.add2(rim(edge, 0.0058, true), trim); c.add2(rim(ring, 0.0022, true), trim);
    // studs between the two rims
    for (j = 0; j < SE; j += 4) { var s = spot(0.91, j / SE * TAU, 0.003); c.add2(new THREE.SphereGeometry(0.0042, 6, 5), trim, s[0], s[1], s[2]); }
    if (!lotus) { var m0 = T.at(a0, y0, off + 0.012); c.add2(LG.lathe([[0.03, 0], [0.027, 0.006], [0.012, 0.01], [0.001, 0.016]], 18), trim, m0[0], m0[1], m0[2], PI / 2, 0, -a0); return; }
    // an open lotus in relief, two rows of petals about a jewel
    var ctr = T.at(a0, y0, 0); [[8, 0.62, 0.3, 0.0068], [8, 0.36, 0.22, 0.0092]].forEach(function (L, n) {
      for (i = 0; i < L[0]; i++) {
        var t = (i + n * 0.5) / L[0] * TAU, pet = [], ce = L[1] * lotus; for (var u = 0; u <= 6; u++) for (var v = 0; v <= 4; v++) { var along = u / 6, wide = (v / 4 - 0.5) * 2, w = Math.sin(Math.pow(along, 0.75) * PI) * 0.0155 * lotus * (1 - n * 0.2) + 0.0006, rr = (ce - L[2] * lotus + along * L[2] * 2 * lotus) * 0.056, dx = Math.cos(t) * rr - Math.sin(t) * wide * w, dv = Math.sin(t) * rr + Math.cos(t) * wide * w; var R0 = T.r(a0, y0); pet.push(T.at(a0 + dx / R0, y0 + dv, off + 0.0105 + L[3] * (1 - wide * wide) * Math.sin((0.15 + along * 0.8) * PI) - (dx * dx + dv * dv) * 1.2)); }
        c.add2(sheet(pet, 7, 5, false, true), trim);
      }
    });
    var g0 = T.at(a0, y0, off + 0.0155); c.add2(new THREE.SphereGeometry(0.0105, 14, 10), gem || trim, g0[0], g0[1], g0[2], 0, a0, 0, 1, 1, 0.7); c.add2(new THREE.TorusGeometry(0.0125, 0.0024, 6, 20), trim, g0[0], g0[1], g0[2], 0, a0, 0);
  }

  function collar(c, T, o) {
    // the mantle: from the neck out over the collar bones to the points of the shoulders
    var rows = 8, cols = 64, pts = [], i, j, f = T.kind === 'f', rn = f ? 0.056 : 0.073, ox = T.sh + (f ? 0.004 : 0.0), oz = f ? 0.098 : 0.115, low = [], hiE = [];
    for (i = 0; i < rows; i++) for (j = 0; j < cols; j++) {
      var a = j / cols * TAU, k = i / (rows - 1), s = Math.sin(a), co = Math.cos(a), y0 = T.shy + (co > 0 ? 0.052 : 0.078) + (1 - Math.abs(co)) * 0.012, y1 = T.shy - 0.055 + 0.082 * s * s - (co > 0 ? 0.012 * co * co : 0), e = Math.pow(k, 0.85), bow = Math.sin(k * PI) * 0.014;
      pts.push([s * (rn + (ox - rn) * e), y0 + (y1 - y0) * k + bow * Math.abs(s), -0.018 + co * (rn + 0.004 + (oz - rn) * e) + (co > 0 ? k * 0.014 : -k * 0.008)]);
    }
    clear(T, pts, 0.0125, 0.05, 0.62);
    // clear of the coat underneath as well
    pts.forEach(function (q) { if (q[1] > T.arm + 0.1 && Math.abs(q[0]) > T.sh * 0.75) return; var a = Math.atan2(q[0], q[2] - T.zc), r = Math.hypot(q[0], q[2] - T.zc), need = T.r(a, q[1]) + 0.017; if (q[1] < T.top(a) + 0.01 && r < need) { q[0] *= need / r; q[2] = T.zc + (q[2] - T.zc) * need / r; } });
    c.add2(sheet(pts, rows, cols, true, true), o.plate);
    low = pts.slice((rows - 1) * cols); hiE = pts.slice(0, cols); c.add2(rim(low, 0.0062, true), o.trim); c.add2(rim(hiE, 0.0066, true), o.trim); c.add2(rim(lift(pts.slice(4 * cols, 5 * cols), 0.001, 0.002), 0.0026, true), o.trim);
    // drops hang along the edge, a jewel at the throat
    for (j = 0; j < cols; j += o.royal ? 2 : 4) { var q = low[j]; if (Math.abs(Math.sin(j / cols * TAU)) > 0.8) continue; c.add2(LG.lathe([[0.001, -0.02], [0.0062, -0.012], [0.004, -0.003], [0.002, 0.002]], 8), o.trim, q[0] * 1.03, q[1] - 0.004, q[2] + (q[2] > 0 ? 0.004 : -0.004)); }
    if (o.gem) { var g = pts[5 * cols], g2 = pts[6 * cols]; c.add2(new THREE.SphereGeometry(0.0125, 14, 10), o.gem, 0, (g[1] + g2[1]) / 2, (g[2] + g2[2]) / 2 + 0.006, 0.9, 0, 0, 1, 1.25, 0.6); }
  }

  var Armour = LG.Armour = { shape: shape };
  Armour.coat = function (per, o) {
    if (!per.sculpted) return; var T = shape(per.sculpted.kind), M = LG.outfit.mats(), c = LG.Kit(), w = LG.Kit(), h = LG.Kit(), i, j, a;
    o = Object.assign({ base: M.mail2 || (M.mail2 = LG.m(0x73737c, { r: 0.42, m: 0.85, s: LG.S.SCALES, sc: 30, b: 0.007, fade: 10 })), plate: M.steel, trim: M.brass, gem: null }, o);
    // the coat itself
    var RW = 16, pts = [], bot = [], top = [], lowY = -0.12;
    for (i = 0; i < RW; i++) for (j = 0; j < NA; j++) { a = j / NA * TAU; var tp = T.top(a), y = lowY + (tp - lowY) * i / (RW - 1), q = T.at(a, y, 0.0105); pts.push(q); if (i === 0) bot.push(T.at(a, y, 0.0115)); if (i === RW - 1) top.push(T.at(a, y, 0.0115)); }
    c.add2(sheet(pts, RW, NA, true, false), o.base); c.add2(rim(bot, 0.006, true), o.trim); c.add2(rim(top, 0.0062, true), o.trim);
    if (!o.light) {
      mirror(c, T, 0, 0.075, 0.62, 0.118, 0.0125, o.plate, o.trim, o.gem, 1.25); mirror(c, T, PI, 0.075, 0.62, 0.118, 0.0125, o.plate, o.trim, null, 0);
      [-1, 1].forEach(function (k) { mirror(c, T, k * PI / 2, 0.02, 0.4, 0.085, 0.0125, o.plate, o.trim, null, 0); });
      // straps and buckles between the plates
      [0.055, -0.02].forEach(function (y) { [[0.6, 1.2], [1.94, 2.54], [-1.2, -0.6], [-2.54, -1.94]].forEach(function (r) { var l = []; for (var z = 0; z < 2; z++) for (i = 0; i <= 6; i++) l.push(T.at(r[0] + (r[1] - r[0]) * i / 6, y + (z ? 0.011 : -0.011), 0.0145)); c.add2(sheet(l, 2, 7, false, false), M.leather); var b = T.at((r[0] + r[1]) / 2, y, 0.016); c.add2(new THREE.TorusGeometry(0.0125, 0.0024, 5, 4), o.trim, b[0], b[1], b[2], 0, (r[0] + r[1]) / 2, PI / 4); }); });
    } else {
      // a scale coat laced down the front with a disc on the breast
      mirror(c, T, 0, 0.085, 0.4, 0.082, 0.0125, o.plate, o.trim, o.gem, 0.9); mirror(c, T, PI, 0.085, 0.4, 0.082, 0.0125, o.plate, o.trim, null, 0);
      for (i = 0; i < 4; i++) { var e1 = [], e2 = []; for (j = 0; j < NA; j++) { a = j / NA * TAU; e1.push(T.at(a, -0.09 + i * 0.03, 0.0112)); } if (i < 1) c.add2(rim(e1, 0.0028, true), o.trim); }
    }
    per.chest.children.slice().forEach(function (m) { if (m.userData.neckwear) per.chest.remove(m); });   // necklaces and the sacred thread go under the plates
    collar(c, T, o); c.done(); per.chest.add(c); LG.People.coated(per, o.cloth);
    // three lames round the waist, one lapped over the other; they bend with the back
    var up = T.c[1] - T.J.spine[1], uh = T.c[1] - T.J.hips[1];
    [0, 1, 2].forEach(function (n) { var L = [], e = []; for (i = 0; i < 4; i++) for (j = 0; j < NA; j++) { a = j / NA * TAU; var yy = -0.17 - n * 0.045 + i / 3 * 0.075, q = T.at(a, yy, 0.0085 + n * 0.0022 + (1 - i / 3) * 0.0055); q[1] += up; L.push(q); if (i === 0) e.push(q); } w.add2(sheet(L, 4, NA, true, false), n % 2 ? o.base : o.plate); w.add2(rim(e, 0.0036, true), o.trim); });
    w.done(); per.spine.add(w);
    // a belt over the wrap and hanging tassets
    var belt = []; for (i = 0; i < 4; i++) for (j = 0; j < NA; j++) { a = j / NA * TAU; var b2 = T.at(a, -0.262 - i / 3 * -0.05 - 0.02, 0.022 + Math.sin(i / 3 * PI) * 0.005); b2[1] += uh; belt.push(b2); }
    h.add2(sheet(belt, 4, NA, true, false), M.leather); [0, 3].forEach(function (n) { h.add2(rim(belt.slice(n * NA, n * NA + NA), 0.0038, true), o.trim); });
    var bk = T.at(0, -0.257, 0.03); h.add2(LG.lathe([[0.036, 0], [0.033, 0.007], [0.018, 0.011], [0.012, 0.018], [0.001, 0.022]], 24), o.trim, bk[0], bk[1] + uh, bk[2], PI / 2); if (o.gem) h.add2(new THREE.SphereGeometry(0.0095, 12, 8), o.gem, bk[0], bk[1] + uh, bk[2] + 0.02);
    var HR = T.wrap || (T.wrap = drape(T)), NT = o.light ? 14 : 12, TS = { '1': LG.Kit(), '-1': LG.Kit() }; for (i = 0; i < NT; i++) {
      a = (i + 0.5) / NT * TAU; var fr = Math.abs(Math.cos(a)), tw = T.r(a, -0.3) * TAU / NT * 0.5 * 0.94, ln = 0.13 + 0.03 * (1 - fr), tp2 = [], col = 5, rw = 6;
      for (var r2 = 0; r2 < rw; r2++) for (j = 0; j < col; j++) { var v = r2 / (rw - 1), u = (j / (col - 1) - 0.5) * 2, wd = tw * (1 - 0.12 * v) * (v > 0.8 ? Math.sqrt(1 - Math.pow((v - 0.8) / 0.2, 2) * 0.75) : 1), R1 = Math.max(T.r(a, -0.3) + 0.026, HR[Math.round((a + Math.atan2(u * wd, 0.2)) / TAU * NA + NA) % NA] + 0.014) + v * (0.018 + 0.02 * (1 - fr)) - u * u * 0.004; tp2.push([Math.sin(a) * R1 + Math.cos(a) * u * wd, uh - 0.285 - v * ln, T.zc + Math.cos(a) * R1 - Math.sin(a) * u * wd]); }
      // they hang from each side of the belt and swing with the thigh, so the leg never comes through them
      var sg = Math.sin(a) > 0 ? 1 : -1, tk = TS[sg], jp = (sg > 0 ? per.legL : per.legR).thigh.position; tp2 = tp2.map(function (q) { return [q[0] - jp.x, q[1] - jp.y, q[2] - jp.z]; });
      tk.add2(sheet(tp2, rw, col, false, true), i % 2 ? o.plate : o.base); var ed = []; for (r2 = 0; r2 < rw; r2++) ed.push(tp2[r2 * col]); for (j = 1; j < col; j++) ed.push(tp2[(rw - 1) * col + j]); for (r2 = rw - 2; r2 >= 0; r2--) ed.push(tp2[r2 * col + col - 1]); tk.add2(rim(ed, 0.0032, false), o.trim);
      var st = tp2[2 * col + 2]; tk.add2(new THREE.SphereGeometry(0.0065, 8, 6), o.trim, st[0], st[1], st[2]);
    }
    h.done(); per.hips.add(h); [1, -1].forEach(function (s) { var g = TS[s], t = (s > 0 ? per.legL : per.legR).thigh; g.done(); g.position.copy(t.position); per.hips.add(g); }); per.tass = TS;
    per.armoured = true;
  };

  /* three lapped plates on each shoulder. They hang from the upper arm, so the arm can never lift out from under them */
  Armour.pauldrons = function (per, o) {
    if (!per.sculpted) return; var T = shape(per.sculpted.kind), M = LG.outfit.mats(), f = T.kind === 'f', aA = T.J.aA, sh = [T.J.sh[0], T.J.sh[1] - T.c[1]]; o = Object.assign({ plate: M.steel, trim: M.brass }, o);
    [1, -1].forEach(function (k) {
      var c = LG.Kit(), base = f ? 0.063 : 0.08, uy = f ? 0.0 : 0.0;
      [2, 1, 0].forEach(function (n) {
        var rows = 7, cols = 17, pts = [], i, j, t0 = n === 0 ? 0.05 : 0.02 - n * 0.04, t1 = -0.045 - n * 0.045, span = n === 0 ? 1.95 : 1.75;
        for (i = 0; i < rows; i++) for (j = 0; j < cols; j++) {
          var v = i / (rows - 1), u = (j / (cols - 1) - 0.5) * 2, y = t0 + (t1 - t0) * v, r = base + 0.002 * (2 - n) * 2, dome = n === 0 ? Math.sqrt(Math.max(0.02, 1 - Math.pow(Math.max(0, y) / 0.066, 2) * 0.95)) : 1, an = u * span; r = r * dome + v * v * 0.006;
          // the arm frame (y down the arm, x outwards) into chest space, where the body stands in its sculpted pose
          var lx = Math.cos(an) * r, lz = Math.sin(an) * r, X = lx * Math.cos(aA) - y * Math.sin(aA), Y = lx * Math.sin(aA) + y * Math.cos(aA); pts.push([k * (sh[0] + X), sh[1] - 0.02 + Y, lz]);
        }
        clear(T, pts, 0.012 + (2 - n) * 0.0032, 0.0, 0.6);
        // back into the arm's own frame
        pts = pts.map(function (q) { var X = q[0] * k - sh[0], Y = q[1] - sh[1] + 0.02; return [k * (X * Math.cos(aA) + Y * Math.sin(aA)), -X * Math.sin(aA) + Y * Math.cos(aA), q[2]]; });
        c.add2(sheet(pts, rows, cols, false, k < 0), n === 1 ? (o.mid || o.plate) : o.plate);
        var e = []; for (i = 0; i < rows; i++) e.push(pts[i * cols]); for (j = 1; j < cols; j++) e.push(pts[(rows - 1) * cols + j]); for (i = rows - 2; i >= 0; i--) e.push(pts[i * cols + cols - 1]); c.add2(rim(e, 0.0042, false), o.trim); if (n === 0) c.add2(rim(pts.slice(0, cols), 0.004, false), o.trim);
        for (j = 2; j < cols - 1; j += 3) { var q = pts[(rows - 2) * cols + j]; c.add2(new THREE.SphereGeometry(0.0046, 7, 5), o.trim, q[0] * 1.01, q[1], q[2] * 1.01); }
        if (n === 0) { var b = pts[4 * cols + 8]; c.add2(LG.lathe([[0.026, 0], [0.024, 0.006], [0.011, 0.01], [0.001, 0.017]], 18), o.trim, b[0], b[1], b[2], 0, 0, -k * PI / 2); if (o.gem) c.add2(new THREE.SphereGeometry(0.0085, 12, 8), o.gem, b[0] + k * 0.013, b[1], b[2]); }
      });
      c.done(); (k > 0 ? per.armL : per.armR).upper.add(c);
    });
  };
  /* a mala of rudraksha beads laid over the breastplate */
  Armour.mala = function (per, mat) {
    var T = shape(per.sculpted.kind), n = 54, g = [], b = LG.Kit(), f = T.kind === 'f'; for (var i = 0; i < n; i++) { var t = i / n * TAU, s = Math.sin(t), c = Math.cos(t), x, y; if (c < -0.55) continue; var a = s * 0.52, yy = T.shy - 0.05 - (0.5 + 0.5 * c) * 0.17, p = T.at(a, yy, 0.031); g.push(p); b.add2(new THREE.SphereGeometry(0.0062, 7, 6), mat, p[0], p[1], p[2]); } b.done(); per.chest.add(b);
  };
  /* laid on the skin: a run of points finds the body and rests on it, m clear of it */
  function rest(T, pts, m) {
    for (var pass = 0; pass < 3; pass++) {
      pts.forEach(function (q) {
        var best = [[9, 0], [9, 0], [9, 0]], i, s, d; for (i = 0; i < T.P.length; i += 3) { var dx = q[0] - T.P[i], dy = q[1] - (T.P[i + 1] - T.c[1]), dz = q[2] - T.P[i + 2]; d = dx * dx + dy * dy + dz * dz; if (d < best[2][0]) { best[2] = [d, i]; best.sort(function (a, b) { return a[0] - b[0]; }); } }
        var h = 0, nx = 0, ny = 0, nz = 0; best.forEach(function (b) { s = b[1]; h += ((q[0] - T.P[s]) * T.N[s] + (q[1] - T.P[s + 1] + T.c[1]) * T.N[s + 1] + (q[2] - T.P[s + 2]) * T.N[s + 2]) / 3; nx += T.N[s] / 3; ny += T.N[s + 1] / 3; nz += T.N[s + 2] / 3; });
        q[0] += nx * (m - h); q[1] += ny * (m - h); q[2] += nz * (m - h);
      });
      if (pass < 2) { var o = pts.map(function (q) { return q.slice(); }); for (var i = 1; i < pts.length - 1; i++) for (var k = 0; k < 3; k++) pts[i][k] = o[i][k] * 0.4 + (o[i - 1][k] + o[i + 1][k]) * 0.3; }
    }
    return pts;
  }
  /* a gold necklace with a pendant, or the sacred thread, worn on the skin */
  Armour.necklace = function (per, gold, gem) {
    var T = shape(per.sculpted.kind), f = T.kind === 'f', p = [], c = LG.Kit(), i, n = 44, rn = f ? 0.062 : 0.08; for (i = 0; i <= n; i++) { var t = -PI + i / n * TAU, k = 0.5 + 0.5 * Math.cos(t); p.push([Math.sin(t) * (rn + 0.012), T.shy + 0.075 - k * k * (f ? 0.115 : 0.135), -0.018 + Math.cos(t) * (rn + 0.03 * k)]); }
    p = T.neck || (T.neck = rest(T, p, f ? 0.0085 : 0.005)); c.add2(LG.tube(p, function (t) { return 0.0022 + 0.0022 * Math.pow(Math.sin(t * PI), 6); }, 110, 6), gold);
    var m = p[n / 2]; c.add2(LG.lathe([[0.001, -0.02], [0.009, -0.012], [0.0105, 0], [0.004, 0.008], [0.002, 0.012]], 12), gold, m[0], m[1] - 0.012, m[2] + 0.003, 0.15, 0, 0, 1, 1, 0.6); c.add2(new THREE.SphereGeometry(0.0052, 10, 8), gem, m[0], m[1] - 0.013, m[2] + 0.009); c.done(); c.userData.neckwear = 1; per.chest.add(c);
  };
  Armour.thread = function (per, mat) {
    var T = shape(per.sculpted.kind), a = [], b = [], c = LG.Kit(), i, n = 26; for (i = 0; i <= n; i++) { var k = i / n, x = 0.115 - 0.29 * k, y = T.shy + 0.045 - 0.42 * k; a.push([x, y, 0.13 * Math.pow(Math.sin(PI * (0.06 + 0.86 * k)), 0.5)]); b.push([x, y, -0.15 * Math.pow(Math.sin(PI * (0.06 + 0.86 * k)), 0.5)]); }
    [a, b].forEach(function (p, j) { p = T['th' + j] || (T['th' + j] = rest(T, p, 0.003)); [0, 0.004].forEach(function (d) { c.add2(LG.tube(p.map(function (q) { return [q[0] + d, q[1], q[2]]; }), function () { return 0.0013; }, 70, 5), mat); }); }); c.done(); c.userData.neckwear = 1; per.chest.add(c);
  };
  /* is this point of the sculpted body (rest pose) hidden under a coat? used to leave it out of the drawn mesh */
  Armour.hides = function (kind, light) {
    var T = shape(kind), cy = T.c[1]; return function (x, y, z) { y -= cy; if (y < -0.20 || y > T.shy - 0.03) return false; var a = Math.atan2(x, z - T.zc); return y < T.top(a) - 0.022 && Math.hypot(x, z - T.zc) < T.r(a, y) + 0.004; };
  };
})();
