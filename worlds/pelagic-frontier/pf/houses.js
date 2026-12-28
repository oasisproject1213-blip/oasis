/* =====================================================================================
   PELAGIC FRONTIER · houses: board-clad cottages with soft thatch or iron roofs, deep eaves, porches, shutters and panes
   that light up after dark. Pure geometry: it only adds parts to an item list (reef.js `merged`).
     PF.cottage(items, {x, y, z, yaw, w, d, floors, paint, trim, roof: 'thatch'|'iron', porch, r})   y = floor height; +z is the front
     returns {ridge: height of the ridge}
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, PF = window.PF, X = K.xf, PI = Math.PI;
  function box(w, h, d) { return new THREE.BoxGeometry(w, h, d); }
  function cyl(a, b, h, s) { return new THREE.CylinderGeometry(a, b, h, s || 10); }
  /* a hipped thatch roof as one soft, slightly uneven skin with thick eaves */
  function thatch(w, d, H, rl, th, r) {
    var nx = 22, nz = 18, P = [], I = [], i, j, hw = w / 2, hd = d / 2, sd = r() * 50, W = nx + 1;
    function top(x, z) { var a = (hw - Math.abs(x)) / (hw - rl), b = (hd - Math.abs(z)) / hd, k = 0.10, h = Math.max(0, Math.min(1, 0.5 + 0.5 * (b - a) / k)), m = b * (1 - h) + a * h - k * h * (1 - h); return H * (m - 0.07 * Math.sin(Math.max(0, m) * PI)) + (K.noise2(x * 1.3 + sd, z * 1.3) - 0.5) * 0.12 - Math.pow(1 - Math.min(1, Math.min(a, b) * 6), 2) * 0.10; }
    for (j = 0; j <= nz; j++) for (i = 0; i <= nx; i++) { var x = -hw + w * i / nx, z = -hd + d * j / nz; P.push(x, top(x, z), z); }
    for (j = 0; j < nz; j++) for (i = 0; i < nx; i++) { var a = j * W + i; I.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
    var ring = []; for (i = 0; i < nx; i++) ring.push(i); for (j = 0; j < nz; j++) ring.push(j * W + nx); for (i = nx; i > 0; i--) ring.push(nz * W + i); for (j = nz; j > 0; j--) ring.push(j * W);
    var g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g0.setIndex(I); g0.computeVertexNormals();
    var Q = [], J = [], n = ring.length; ring.forEach(function (v, k) { var x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], jag = (r() - 0.5) * 0.09; Q.push(x, y, z, x * 0.965, y - th + jag, z * 0.965, x * 0.8, y - th * 0.45, z * 0.8); var a = k * 3, b = (k + 1) % n * 3; J.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2); });
    var c = Q.length / 3; Q.push(0, -th * 0.3, 0); for (var k = 0; k < n; k++) J.push(k * 3 + 2, (k + 1) % n * 3 + 2, c);
    var g1 = new THREE.BufferGeometry(); g1.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g1.setIndex(J); g1 = g1.toNonIndexed(); g1.computeVertexNormals();
    return [g0, g1];
  }
  PF.cottage = function (items, o) {
    var r = o.r || Math.random, M = new THREE.Matrix4().makeRotationY(o.yaw || 0).setPosition(o.x, o.y, o.z), w = o.w, d = o.d, fl = o.floors || 1, H = 2.65, wallH = H * fl, trim = o.trim || 0xe9e4d8, hw = w / 2, hd = d / 2, iron = o.roof === 'iron';
    function add(g, col, m, em) { items.push({ geo: g.applyMatrix4(M), color: col, m: m || 'wood', emissive: em || 0 }); }
    add(X(box(w, wallH, d), 0, wallH / 2, 0), o.paint, 'board');
    add(X(box(w + 0.14, 0.24, d + 0.14), 0, 0.12, 0), 0x9a9288, 'wood');
    for (var f = 1; f <= fl; f++) add(X(box(w + 0.1, 0.16, d + 0.1), 0, H * f - 0.08, 0), trim, 'wood');
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { add(X(box(0.2, wallH, 0.2), q[0] * hw, wallH / 2, q[1] * hd), trim, 'wood'); });
    // a window: frame, dark pane that glows after dark, bars, sill and two slatted shutters
    var shut = o.shut || [0x4d6f78, 0x5d7a5c, 0x8a5a48, 0x56667e][Math.floor(r() * 4)];
    function win(side, u, y) {
      var R = new THREE.Matrix4().makeRotationY(side * PI / 2), off = side % 2 ? hw : hd;
      function p(g, x, yy, z, c, m, em) { g.translate(u + x, y + yy, off + z); g.applyMatrix4(R); add(g, c, m, em); }
      p(box(0.94, 1.12, 0.04), 0, 0, 0.03, 0x1c2a30, 'pane', 1);
      p(box(1.12, 0.1, 0.12), 0, 0.6, 0.05, trim); p(box(1.26, 0.09, 0.2), 0, -0.6, 0.08, trim); p(box(0.1, 1.2, 0.12), -0.51, 0, 0.05, trim); p(box(0.1, 1.2, 0.12), 0.51, 0, 0.05, trim); p(box(0.04, 1.1, 0.05), 0, 0, 0.05, trim); p(box(0.94, 0.04, 0.05), 0, 0.12, 0.05, trim);
      [-1, 1].forEach(function (s) { p(box(0.46, 1.2, 0.05), s * 0.82, 0, 0.045, shut); for (var k = 0; k < 7; k++) p(box(0.36, 0.035, 0.03), s * 0.82, -0.46 + k * 0.153, 0.08, shut); });
    }
    for (f = 0; f < fl; f++) { var y = H * f + 1.42; [-1, 1].forEach(function (s) { win(0, s * Math.min(hw - 0.95, hw * 0.62), y); }); if (f) win(0, 0, y); win(1, 0, y); win(3, 0, y); win(2, -hw * 0.4, y); win(2, hw * 0.4, y); }
    // door: boards, frame, latch
    add(X(box(0.98, 2.04, 0.07), 0, 1.14, hd + 0.03), o.door || 0x6d7f7a, 'board'); [-1, 1].forEach(function (s) { add(X(box(0.13, 2.18, 0.15), s * 0.55, 1.2, hd + 0.05), trim); }); add(X(box(1.24, 0.13, 0.15), 0, 2.26, hd + 0.05), trim); add(X(new THREE.SphereGeometry(0.045, 8, 6), 0.36, 1.1, hd + 0.1), 0xb08a4a, 'metal');
    var ov = 0.62, top;
    if (iron) {      // a gable of ribbed iron with barge boards
      var rise = d * 0.34, run = hd + ov, sl = Math.hypot(rise, run), an = Math.atan2(rise, run); top = wallH + rise * (hd / run) + 0.2;
      [-1, 1].forEach(function (s) { add(X(box(w + ov * 2, 0.05, sl), 0, wallH + 0.12 + rise / 2 - 0.05, s * run / 2, s * an, 0, 0), o.iron || 0xb9b6ae, 'corr'); [-1, 1].forEach(function (e) { add(X(box(0.07, 0.2, sl), e * (hw + ov), wallH + 0.04 + rise / 2 - 0.05, s * run / 2, s * an, 0, 0), trim); }); });
      add(X(cyl(0.11, 0.11, w + ov * 2 + 0.06, 10), 0, wallH + rise + 0.08, 0, 0, 0, PI / 2), 0x9a978f, 'corr');
      [-1, 1].forEach(function (s) { var g = new THREE.BufferGeometry(), yy = rise * hd / run; g.setAttribute('position', new THREE.Float32BufferAttribute(s > 0 ? [hw, wallH, hd, hw, wallH, -hd, hw, wallH + yy, 0] : [-hw, wallH, -hd, -hw, wallH, hd, -hw, wallH + yy, 0], 3)); g.setIndex([0, 1, 2]); g.computeVertexNormals(); add(g, o.paint, 'board'); });
    } else {
      var rh = Math.min(w, d) * 0.52, T = thatch(w + ov * 2, d + ov * 2, rh, hw * 0.42, 0.34, r); top = wallH + rh;
      T.forEach(function (g, k) { add(X(g, 0, wallH + 0.02, 0), k ? 0x857558 : 0xb7a684, 'thatch'); });
      var L = hw * 0.84 + 0.5; add(X(cyl(0.17, 0.17, L, 10), 0, wallH + rh * 0.96, 0, 0, 0, PI / 2), 0x9a8662, 'thatch');
      for (var q = -2; q <= 2; q++) add(X(new THREE.TorusGeometry(0.185, 0.025, 6, 14), q * L * 0.21, wallH + rh * 0.96, 0, 0, PI / 2, 0), 0x5e4e38, 'wood');
      for (q = 0; q < 6; q++) [-1, 1].forEach(function (s) { add(X(cyl(0.045, 0.045, 0.9, 6), -hw + 0.3 + q * (w - 0.6) / 5, wallH - 0.05, s * (hd + 0.22), s * (PI / 2 - 0.55), 0, 0), 0x6f6252, 'wood'); });
    }
    if (o.porch) {   // a lean-to over the door on two posts
      var pd = o.porch; [-1, 1].forEach(function (s) { add(X(cyl(0.07, 0.085, 2.2, 8), s * (hw - 0.3), 1.1, hd + pd - 0.12), 0x7c6e5e, 'wood'); add(X(box(0.08, 0.08, 0.8), s * (hw - 0.3), 2.02, hd + pd - 0.42, 0.7, 0, 0), 0x7c6e5e, 'wood'); });
      add(X(box(w - 0.3, 0.12, 0.12), 0, 2.2, hd + pd - 0.12), 0x7c6e5e, 'wood'); add(X(box(w + 0.1, 0.05, pd + 0.45), 0, 2.36, hd + pd / 2 + 0.05, 0.13, 0, 0), iron ? (o.iron || 0xb9b6ae) : 0xa89674, iron ? 'corr' : 'thatch');
    }
    add(X(cyl(0.09, 0.11, 0.24, 8), 0.85, 2.02, hd + 0.24), 0xffbe70, 'glow', 2.6); add(X(cyl(0.02, 0.13, 0.1, 8), 0.85, 2.19, hd + 0.24), 0x2c2c2c, 'metal'); add(X(box(0.03, 0.03, 0.26), 0.85, 2.26, hd + 0.13), 0x2c2c2c, 'metal');
    return { ridge: o.y + top };
  };
})();
