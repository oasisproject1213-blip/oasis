/* =====================================================================================
   MÖBIUS MINI · a tiny live Möbius strip (same look as the OASIS dock: a twisted band whose
   colours flow along it) drawn on a small 2D canvas. Used for the Home buttons.
   OASISMobiusMini(canvas, {size}) -> {stop()}. ~40 quads per frame, pauses when hidden.
   ===================================================================================== */
(function (g) {
  'use strict';
  g.OASISMobiusMini = function (cv, o) {
    o = o || {};
    var S = o.size || 64, dpr = Math.min(2, g.devicePixelRatio || 1), ctx = cv.getContext('2d');
    cv.width = cv.height = Math.round(S * dpr); cv.style.width = cv.style.height = S + 'px';
    var N = 44, W = 0.42, raf = 0, t0 = performance.now(), alive = true;
    var still = !!o.still || (g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches);
    function pt(u, v, a, b) {                                   // Möbius surface, then spin (a) and tilt (b)
      var r = 1 + v * Math.cos(u / 2), x = r * Math.cos(u), y = r * Math.sin(u), z = v * Math.sin(u / 2);
      var ca = Math.cos(a), sa = Math.sin(a), x1 = x * ca - y * sa, y1 = x * sa + y * ca;
      var cb = Math.cos(b), sb = Math.sin(b), y2 = y1 * cb - z * sb, z2 = y1 * sb + z * cb;
      return [x1, y2, z2];
    }
    function draw(now) {
      var t = (now - t0) / 1000, a = t * 0.9, b = 0.8 + Math.sin(t * 0.7) * 0.2, hue = t * 40;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, S, S);
      var sc = S * 0.3, cx = S / 2, cy = S / 2, q = [];
      for (var i = 0; i < N; i++) {
        var u0 = i / N * Math.PI * 2, u1 = (i + 1) / N * Math.PI * 2;
        var p = [pt(u0, -W, a, b), pt(u1, -W, a, b), pt(u1, W, a, b), pt(u0, W, a, b)];
        var ex = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], ey = [p[3][0] - p[0][0], p[3][1] - p[0][1], p[3][2] - p[0][2]];
        var nz = ex[0] * ey[1] - ex[1] * ey[0], nl = Math.hypot(ex[1] * ey[2] - ex[2] * ey[1], ex[2] * ey[0] - ex[0] * ey[2], nz) || 1;
        q.push({ p: p, z: (p[0][2] + p[1][2] + p[2][2] + p[3][2]) / 4, lit: Math.abs(nz / nl), h: (i / N * 360 + hue) % 360 });
      }
      q.sort(function (m, n) { return m.z - n.z; });
      for (var k = 0; k < q.length; k++) {
        var f = q[k], P = f.p, l = 42 + f.lit * 28;
        ctx.beginPath();
        for (var j = 0; j < 4; j++) { var s = 1 + P[j][2] * 0.12; ctx.lineTo(cx + P[j][0] * sc * s, cy + P[j][1] * sc * s); }
        ctx.closePath(); ctx.fillStyle = 'hsl(' + f.h + ',95%,' + l + '%)'; ctx.fill();
        ctx.strokeStyle = 'hsla(' + f.h + ',95%,' + (l + 8) + '%,.9)'; ctx.lineWidth = 0.6; ctx.stroke();
      }
    }
    function loop(now) { raf = 0; if (!alive) return; if (!document.hidden && cv.isConnected) draw(now); if (!still) raf = requestAnimationFrame(loop); }
    raf = requestAnimationFrame(loop);
    return { stop: function () { alive = false; cancelAnimationFrame(raf); }, still: function (v) { still = v; if (!v && !raf) raf = requestAnimationFrame(loop); } };
  };
})(window);
