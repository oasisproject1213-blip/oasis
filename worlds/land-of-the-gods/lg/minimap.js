/* =====================================================================================
   THE LAND OF THE GODS · the travel strip. A thin map across the top of the screen.

   It is a real map seen in perspective from just behind the player, facing where the camera
   faces: the near ground is at the bottom edge, the horizon at the top, so a strip 44 px tall
   still shows the road ahead for several hundred metres. Drawn from the world's own data:
   the roads and the river, every building and wall the player can collide with, the towns
   and shrines, the landmarks, foes nearby, the objective, and the route to it from LG.Nav
   (which re-plans when the player strays). The compass bearings sit on the horizon.
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, PI = Math.PI;

  LG.Minimap = function () {
    var api = { on: false }, cv = document.createElement('canvas'), g = cv.getContext('2d');
    cv.className = 'lg-strip';
    var label = document.createElement('div'); label.className = 'lg-strip-d'; label.innerHTML = '<b></b><small></small>';
    var host = document.querySelector('.lg-ui') || document.body; host.appendChild(cv); host.appendChild(label);
    var W = 0, H = 0, dpr = 1, acc = 0, bucket = null, bucketN = 0, BK = 40, flash = 0, lastReplans = 0;
    var D0 = 70, NEAR = 55;     // perspective depth, half-width of the near edge in metres

    function size() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      var w = Math.round(Math.min(640, Math.max(300, window.innerWidth * 0.4))), h = 44;
      if (w !== W || h !== H) { W = w; H = h; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; cv.style.marginLeft = (-W / 2) + 'px'; label.style.marginLeft = (W / 2 - 4) + 'px'; }
    }
    // spatial buckets of the colliders (walls, buildings), rebuilt when the list grows
    function buckets() {
      if (bucket && bucketN === LG.colliders.length) return;
      bucket = {}; bucketN = LG.colliders.length;
      LG.colliders.forEach(function (c) { var k = Math.floor(c.x / BK) + ',' + Math.floor(c.z / BK); (bucket[k] || (bucket[k] = [])).push(c); });
    }

    var px = 0, pz = 0, sn = 0, cs = 1, S = 1, y0 = 7, yp = 0;
    function F(x, z) { return (x - px) * sn + (z - pz) * cs; }
    function R(x, z) { return -(x - px) * cs + (z - pz) * sn; }
    function P(f, r) { var k = D0 / (f + D0); return [W / 2 + r * S * k, yp - (yp - y0) * (1 - k), k]; }
    var FMIN = -30;
    // a world polyline -> screen, clipped at the near plane; width in metres (0 = hairline)
    function line(pts, wm, minW, style, maxD, maxW) {
      g.strokeStyle = style;
      for (var i = 0; i < pts.length - 1; i++) {
        var a = pts[i], b = pts[i + 1];
        if (maxD && Math.abs(a[0] - px) > maxD && Math.abs(b[0] - px) > maxD) continue;
        if (maxD && Math.abs(a[1] - pz) > maxD && Math.abs(b[1] - pz) > maxD) continue;
        var fa = F(a[0], a[1]), fb = F(b[0], b[1]), ra = R(a[0], a[1]), rb = R(b[0], b[1]);
        if (fa < FMIN && fb < FMIN) continue;
        if (fa < FMIN) { var t = (FMIN - fa) / (fb - fa); fa = FMIN; ra = ra + (rb - ra) * t; }
        if (fb < FMIN) { var t2 = (FMIN - fb) / (fa - fb); fb = FMIN; rb = rb + (ra - rb) * t2; }
        var A = P(fa, ra), B = P(fb, rb);
        if ((A[0] < -40 && B[0] < -40) || (A[0] > W + 40 && B[0] > W + 40)) continue;
        g.lineWidth = Math.min(maxW || 3, Math.max(minW, wm * S * (A[2] + B[2]) * 0.25));
        g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke();
      }
    }
    function icon(kind, x, y, s, col) {
      g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 1;
      g.beginPath();
      if (kind === 'temple') { g.moveTo(x, y - s * 1.4); g.lineTo(x + s * 0.8, y + s * 0.2); g.lineTo(x - s * 0.8, y + s * 0.2); g.closePath(); g.fill(); g.fillRect(x - s * 0.9, y + s * 0.2, s * 1.8, s * 0.5); return; }
      if (kind === 'gate') { g.moveTo(x - s, y + s * 0.6); g.lineTo(x - s, y - s * 0.4); g.quadraticCurveTo(x, y - s * 1.5, x + s, y - s * 0.4); g.lineTo(x + s, y + s * 0.6); g.stroke(); return; }
      if (kind === 'palace') { g.fillRect(x - s, y - s * 0.4, s * 2, s); g.moveTo(x - s * 0.6, y - s * 0.4); g.arc(x, y - s * 0.4, s * 0.6, PI, 0); g.fill(); return; }
      if (kind === 'water') { g.moveTo(x - s, y); g.quadraticCurveTo(x - s * 0.5, y - s * 0.6, x, y); g.quadraticCurveTo(x + s * 0.5, y + s * 0.6, x + s, y); g.stroke(); return; }
      g.arc(x, y, s * 0.55, 0, PI * 2); g.fill();
    }
    var SPOTS = { 'palace.gate': ['gate', 'Palace gate'], throne: ['palace', 'Throne'], court: ['palace', 'Court'], 'rudra.altar': ['temple', 'Rudreshwara'], ghat: ['water', 'Ghat'], market: ['dot', 'Market'], barracks: ['palace', 'Barracks'],
      'kanakavana.fire': ['dot', 'Fire'], 'marudesha.court': ['palace', 'Marudesha'], 'nagahrada.altar': ['temple', ''], 'agnigiri.altar': ['temple', ''], 'yamadvara.gate': ['gate', ''], 'pushkara.altar': ['temple', ''], 'kshira.altar': ['temple', ''], 'vayu.altar': ['temple', ''], 'himavat.camp': ['dot', 'Camp'], 'kailasa.summit': ['temple', 'Kailasa'], 'durga.altar': ['temple', ''], 'skanda.altar': ['temple', ''] };

    /* o: {px, pz, yaw (player), cy (camera yaw), goal {x,z}, route {pts,len}, foes [], replans, dt} */
    api.update = function (o) {
      if (!api.on) return;
      acc += o.dt; flash = Math.max(0, flash - o.dt);
      if (o.replans !== lastReplans) { if (o.strayed) flash = 1.2; lastReplans = o.replans; }
      if (acc < 1 / 30) return; acc = 0;
      size(); buckets();
      px = o.px; pz = o.pz; sn = Math.sin(o.cy); cs = Math.cos(o.cy); S = (W / 2) / NEAR; yp = H - 9;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      // ground: darker far away, a warm earth tint near
      var bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, 'rgba(8,7,12,0.66)'); bg.addColorStop(0.35, 'rgba(16,13,10,0.62)'); bg.addColorStop(1, 'rgba(26,20,13,0.7)');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      g.lineCap = 'round';
      // the river and lakes
      line(LG.RIVER, 26, 1.5, 'rgba(80,160,200,0.5)', 900, 7);
      // roads
      LG.ROADS.forEach(function (rd) { line(rd, 7, 1, 'rgba(226,196,140,0.6)', 1000, 3.5); });
      // buildings and walls
      var reach = 260, i0 = Math.floor((px - reach) / BK), i1 = Math.floor((px + reach) / BK), j0 = Math.floor((pz - reach) / BK), j1 = Math.floor((pz + reach) / BK);
      g.fillStyle = 'rgba(238,220,182,0.14)'; g.strokeStyle = 'rgba(255,236,200,0.42)'; g.lineWidth = 0.6;
      for (var bj = j0; bj <= j1; bj++) for (var bi = i0; bi <= i1; bi++) {
        var L = bucket[bi + ',' + bj]; if (!L) continue;
        for (var n = 0; n < L.length; n++) {
          var c = L[n], f = F(c.x, c.z); if (f < 3) continue;
          if (c.r) { var q = P(f, R(c.x, c.z)); if (q[0] < -10 || q[0] > W + 10) continue; g.beginPath(); g.arc(q[0], q[1], Math.min(2.2, Math.max(0.6, c.r * S * q[2] * 0.3)), 0, PI * 2); g.fill(); g.stroke(); continue; }
          g.beginPath();
          for (var k = 0; k < 4; k++) {
            var lx = (k === 0 || k === 3 ? -1 : 1) * c.hw, lz = (k < 2 ? -1 : 1) * c.hd;
            var wx = c.x + lx * c.c + lz * c.s, wz = c.z - lx * c.s + lz * c.c, fk = Math.max(0, F(wx, wz)), pt = P(fk, R(wx, wz));
            if (k) g.lineTo(pt[0], pt[1]); else g.moveTo(pt[0], pt[1]);
          }
          g.closePath(); g.fill(); g.stroke();
        }
      }
      // towns and shrines
      g.textAlign = 'center'; g.font = '600 8.5px "Space Grotesk", sans-serif';
      LG.REGIONS.forEach(function (Rg) {
        var f = F(Rg.x, Rg.z), d = Math.hypot(Rg.x - px, Rg.z - pz); if (f < 20 || d < Rg.r * 0.6 || d > 1500) return;
        var q = P(f, R(Rg.x, Rg.z)); if (q[0] < 8 || q[0] > W - 8) return;
        g.globalAlpha = Math.max(0.35, 1 - d / 1600); g.fillStyle = Rg.color; g.fillText(Rg.name.toUpperCase(), q[0], Math.max(y0 + 11, q[1] - 2)); g.globalAlpha = 1;
      });
      // landmarks
      for (var sk in SPOTS) {
        var sp = LG.spots[sk]; if (!sp) continue;
        var fs = F(sp.x, sp.z), ds = Math.hypot(sp.x - px, sp.z - pz); if (fs < 4 || ds > 600) continue;
        var qs = P(fs, R(sp.x, sp.z)); if (qs[0] < 4 || qs[0] > W - 4) continue;
        icon(SPOTS[sk][0], qs[0], qs[1] - 1, Math.max(2.2, 4.5 * Math.sqrt(qs[2])), 'rgba(255,226,160,0.85)');
        if (SPOTS[sk][1] && ds < 220) { g.font = '500 8px "Space Grotesk", sans-serif'; g.fillStyle = 'rgba(255,240,215,0.8)'; g.fillText(SPOTS[sk][1], qs[0], qs[1] - 7); }
      }
      // foes nearby
      if (o.foes) for (var fi = 0; fi < o.foes.length; fi++) {
        var fo = o.foes[fi]; if (!fo.alive || fo.surrender) continue; var ff = F(fo.pos.x, fo.pos.z); if (ff < FMIN + 2 || Math.hypot(fo.pos.x - px, fo.pos.z - pz) > 160) continue;
        var qf = P(ff, R(fo.pos.x, fo.pos.z)); g.fillStyle = fo.boss ? '#ff3a2a' : 'rgba(255,90,70,0.95)'; g.beginPath(); g.arc(qf[0], qf[1], fo.boss ? 3.2 : 2, 0, PI * 2); g.fill();
      }
      // places held by raiders (seen from far off)
      if (o.threats) for (var ti = 0; ti < o.threats.length; ti++) {
        var th = o.threats[ti], ft = F(th.x, th.z), dt2 = Math.hypot(th.x - px, th.z - pz); if (ft < 3 || dt2 > 900) continue;
        var qt = P(ft, R(th.x, th.z)); if (qt[0] < 4 || qt[0] > W - 4) continue;
        var pu = 3.2 + Math.sin(performance.now() / 180) * 0.8;
        g.fillStyle = 'rgba(255,70,50,0.35)'; g.beginPath(); g.arc(qt[0], qt[1] - 1, pu + 2.5, 0, PI * 2); g.fill();
        g.fillStyle = '#ff4a30'; g.beginPath(); g.arc(qt[0], qt[1] - 1, pu * 0.6, 0, PI * 2); g.fill();
        g.font = '600 8px "Space Grotesk", sans-serif'; g.fillStyle = 'rgba(255,150,120,0.95)'; g.fillText(th.label, qt[0], qt[1] - 8);
      }
      // the route
      if (o.route && o.route.pts.length > 1) {
        g.save(); g.shadowColor = 'rgba(125,249,255,0.9)'; g.shadowBlur = 6;
        line(o.route.pts, 2.4, 2.4, 'rgba(125,249,255,0.95)', 0, 2.6);
        g.restore();
        g.setLineDash([3, 7]); g.lineDashOffset = -(performance.now() / 60) % 10;
        line(o.route.pts, 0, 1, 'rgba(255,255,255,0.85)');
        g.setLineDash([]);
      }
      // objective
      var dist = o.route ? o.route.len : (o.goal ? Math.hypot(o.goal.x - px, o.goal.z - pz) : 0);
      if (o.goal) {
        var fg = F(o.goal.x, o.goal.z), rg = R(o.goal.x, o.goal.z), qg = fg > 2 ? P(fg, rg) : null;
        if (qg && qg[0] > 10 && qg[0] < W - 10) {
          var gy = Math.max(y0 + 4, qg[1]), s2 = 4.5 + Math.sin(performance.now() / 260) * 0.8;
          g.fillStyle = '#7df9ff'; g.shadowColor = '#7df9ff'; g.shadowBlur = 8;
          g.beginPath(); g.moveTo(qg[0], gy - s2 * 1.3); g.lineTo(qg[0] + s2, gy); g.lineTo(qg[0], gy + s2 * 0.6); g.lineTo(qg[0] - s2, gy); g.closePath(); g.fill(); g.shadowBlur = 0;
        } else {
          // behind or to the side: an arrow at the edge it lies towards
          var side = rg >= 0 ? 1 : -1, ex = side > 0 ? W - 9 : 9;
          g.fillStyle = '#7df9ff'; g.beginPath(); g.moveTo(ex + side * 5, H / 2); g.lineTo(ex - side * 2, H / 2 - 6); g.lineTo(ex - side * 2, H / 2 + 6); g.closePath(); g.fill();
        }
      }
      // compass bearings on the horizon (north is -Z)
      var B = [['N', 0, -1], ['NE', 0.7071, -0.7071], ['E', 1, 0], ['SE', 0.7071, 0.7071], ['S', 0, 1], ['SW', -0.7071, 0.7071], ['W', -1, 0], ['NW', -0.7071, -0.7071]];
      g.font = '600 8px "Space Grotesk", sans-serif';
      for (var bb = 0; bb < 72; bb++) {
        var a = bb / 72 * PI * 2, dx = Math.sin(a), dz = -Math.cos(a), fd = dx * sn + dz * cs, rd2 = -dx * cs + dz * sn; if (fd < 0.2) continue;
        var hx = W / 2 + rd2 / fd * S * D0; if (hx < 0 || hx > W) continue;
        var main = bb % 9 === 0;
        g.fillStyle = main ? (bb === 0 ? '#ff8a6a' : 'rgba(255,240,215,0.95)') : 'rgba(255,240,215,0.35)';
        if (main) g.fillText(B[bb / 9][0], hx, 8); else g.fillRect(hx - 0.5, 1, 1, bb % 3 === 0 ? 4 : 2);
      }
      // the player
      var rel = Math.atan2(Math.sin(o.cy - o.yaw), Math.cos(o.yaw - o.cy));
      g.save(); g.translate(W / 2, yp); g.rotate(rel);
      g.beginPath(); g.moveTo(0, -6.5); g.lineTo(4.5, 4.5); g.lineTo(0, 2.2); g.lineTo(-4.5, 4.5); g.closePath();
      g.fillStyle = '#fff7e6'; g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 3; g.fill(); g.restore();
      // hairlines and the end fades
      g.fillStyle = 'rgba(255,205,120,0.45)'; g.fillRect(0, 0, W, 0.7); g.fillRect(0, H - 0.7, W, 0.7);
      // distance to the objective along the route
      label.querySelector('b').textContent = o.goal ? (dist >= 1000 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist) + ' m') : '';
      label.querySelector('small').textContent = flash > 0 ? 'new route' : o.goal ? 'route' : '';
      label.classList.toggle('flash', flash > 0);
    };
    api.show = function (on) { api.on = !!on; cv.classList.toggle('on', api.on); label.classList.toggle('on', api.on); };
    return api;
  };
})();
