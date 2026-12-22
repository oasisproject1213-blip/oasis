/* =====================================================================================
   THE FLAT ATLAS  ·  the same map without a second WebGL scene
   For worlds that already keep the graphics chip busy (OASIS.atlasFlat = true before atlas.js loads), and for any
   browser that will not give us another WebGL context. Same positions, camera and light as the full map in atlas.js:
   the globes are pictures of its own globes (globes.webp, one 640 px tile per world in U.IDS order, globe radius 128 px), everything that
   moves is drawn on a 2D canvas, about 30 times a second, only while the Atlas is open.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var me = document.currentScript, SRC = (me ? me.src : 'os/universe/atlas-flat.js').replace(/atlas-flat\.js.*$/, 'globes.webp');
  var SIZE = { 'neon-city': .52, 'digital-wilds': .5, 'shattered-expanse': .46, 'crownlands': .47, 'pelagic-frontier': .52, 'aetherreach': .47, 'farpoint': .42, 'land-of-the-gods': .5, 'balemarch': .44 };

  OASIS.AtlasFlat = function (canvas) {
    var U = OASIS.universe, T = OASIS.traveller, W = U.WORLDS, IDS = U.IDS, esc = OASIS.util.esc, doc = document, S = OASIS.settings, g = canvas.getContext('2d');
    var img = new Image(), sky = doc.createElement('canvas'), W2 = 1, H2 = 1, pr = 1, foc = 1, t = 0, raf = 0, last = 0, acc = 0, on = false, sel = null, hover = null, drag = null;
    var yaw = .12, pit = .42, dist = 13, yt = yaw, ptc = pit, dt_ = dist, look = [0, 0, 0], lt = [0, 0, 0], cy, sy, cp, sp, cam = [0, 0, 0], people = [], pAt = -9;
    img.src = SRC;
    var O = {}; IDS.forEach(function (id, k) { var p = W[id].pos; O[id] = { k: k, r: SIZE[id] || .48, p: [p[0] * 1.12, p[1] * .62 * 1.12, p[2] * 1.12], hue: W[id].hue, glow: halo(W[id].hue), ev: null, s: null, a: 0 }; });
    function rgba(h, a) { var n = parseInt(h.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }
    function halo(h) { var c = doc.createElement('canvas'); c.width = c.height = 256; var x = c.getContext('2d'), q = x.createRadialGradient(128, 128, 88, 128, 128, 126); q.addColorStop(0, rgba(h, .55)); q.addColorStop(.35, rgba(h, .17)); q.addColorStop(1, rgba(h, 0)); x.fillStyle = q; x.fillRect(0, 0, 256, 256); return c; }
    /* the Möbius band as a strip of quads: point(u, v) on it */
    var N = 150, band = []; for (var i = 0; i <= N; i++) { var u = i / N * Math.PI * 2; band.push([-1, 1].map(function (s) { var v = s * .5, r = 3.75 + v * Math.cos(u / 2); var x = r * Math.cos(u), y = v * Math.sin(u / 2), z = r * Math.sin(u); return [x, y * Math.cos(.1) - z * Math.sin(.1), y * Math.sin(.1) + z * Math.cos(.1)]; })); }
    var lanes = [], seen = {}; IDS.forEach(function (a) { W[a].lanes.forEach(function (b) {
      var k = [a, b].sort().join(); if (seen[k] || !O[b]) return; seen[k] = 1; var p = O[a].p, q = O[b].p, m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], l = Math.hypot(m[0], m[2]) || 1; m[0] += m[0] / l * .5; m[2] += m[2] / l * .5; m[1] += .35;
      var dots = []; for (var i = 0; i < 34; i++) dots.push([Math.random(), Math.random()]); lanes.push({ a: a, b: b, p: p, m: m, q: q, f: .5, dots: dots }); }); });
    function bez(L, f) { var h = 1 - f, a = h * h, b = 2 * h * f, c = f * f; return [L.p[0] * a + L.m[0] * b + L.q[0] * c, L.p[1] * a + L.m[1] * b + L.q[1] * c, L.p[2] * a + L.m[2] * b + L.q[2] * c]; }
    function aim() { cy = Math.cos(yaw); sy = Math.sin(yaw); cp = Math.cos(pit); sp = Math.sin(pit); cam[0] = look[0] + sy * cp * dist; cam[1] = look[1] + sp * dist; cam[2] = look[2] + cy * cp * dist; foc = H2 / 2 / Math.tan(18 * Math.PI / 180); }
    function pt(p) { var x = p[0] - cam[0], y = p[1] - cam[1], z = p[2] - cam[2], rx = x * cy - z * sy, rz = x * sy + z * cy, d = -(rz * cp + y * sp), ry = y * cp - rz * sp; return d < .1 ? null : [W2 / 2 + rx / d * foc, H2 / 2 - ry / d * foc, d]; }

    function size() {
      var r = canvas.parentNode.getBoundingClientRect(); W2 = Math.max(1, r.width); H2 = Math.max(1, r.height); pr = Math.min(window.devicePixelRatio || 1, 1.5); canvas.width = Math.round(W2 * pr); canvas.height = Math.round(H2 * pr);
      sky.width = Math.round(W2); sky.height = Math.round(H2); var x = sky.getContext('2d'); x.fillStyle = '#04050a'; x.fillRect(0, 0, W2, H2);
      x.save(); x.translate(W2 * .5, H2 * .42); x.rotate(-.32); x.scale(1, .3); var q = x.createRadialGradient(0, 0, 0, 0, 0, W2 * .75); q.addColorStop(0, 'rgba(64,66,120,.34)'); q.addColorStop(.5, 'rgba(60,40,70,.16)'); q.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = q; x.fillRect(-W2, -W2, W2 * 2, W2 * 2); x.restore();
      for (var i = 0; i < W2 * H2 / 4200; i++) { var b = Math.random(); x.fillStyle = 'rgba(' + (b > .8 ? '255,226,196' : '206,220,255') + ',' + (.12 + b * b * .6) + ')'; x.fillRect(Math.random() * W2, Math.random() * H2, b > .93 ? 1.8 : 1.1, b > .93 ? 1.8 : 1.1); }
    }
    var labels = doc.createElement('div'); labels.className = 'a-labels'; canvas.parentNode.appendChild(labels);
    IDS.forEach(function (id) { var l = doc.createElement('button'); l.className = 'a-label'; l.style.setProperty('--c', W[id].hue); l.addEventListener('click', function () { api.onPick(id); }); labels.appendChild(l); O[id].label = l; });
    function pick(e) { var r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, best = null, bd = 1e9; IDS.forEach(function (id) { var s = O[id].s; if (s && Math.hypot(x - s[0], y - s[1]) < Math.max(16, s[3]) && s[2] < bd) { bd = s[2]; best = id; } }); return best; }
    canvas.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, m: 0 }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', function (e) { if (drag) { var dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.m += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY; yt -= dx * .005; ptc = Math.max(-.25, Math.min(1.25, ptc + dy * .004)); } else { hover = pick(e); canvas.style.cursor = hover ? 'pointer' : 'grab'; } });
    canvas.addEventListener('pointerup', function (e) { if (drag && drag.m < 6) api.onPick(pick(e)); drag = null; });
    canvas.addEventListener('wheel', function (e) { e.preventDefault(); dt_ = Math.max(3.2, Math.min(20, dt_ * Math.exp(e.deltaY * .001))); }, { passive: false });
    window.addEventListener('resize', function () { if (on) size(); });

    function draw(dt) {
      t += dt; if (!drag && !sel && !S.get('reducedMotion')) yt += dt * .018;
      var k = 1 - Math.exp(-dt * 4.5), k2 = 1 - Math.exp(-dt * 3.1), i; yaw += (yt - yaw) * k; pit += (ptc - pit) * k; dist += (dt_ - dist) * k2; for (i = 0; i < 3; i++) look[i] += (lt[i] - look[i]) * k2; aim();
      g.setTransform(pr, 0, 0, pr, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.drawImage(sky, 0, 0, W2, H2);
      IDS.forEach(function (id, n) { var o = O[id]; o.p[1] = W[id].pos[1] * .62 * 1.12 + Math.sin(t * .4 + n * 1.7) * .04; var s = pt(o.p); o.s = s && [s[0], s[1], s[2], o.r / s[2] * foc]; o.a += (((hover === id || sel === id) ? 1 : 0) - o.a) * k; });
      // everything with a depth, far to near
      var L = [], q = band.map(function (e) { return [pt(e[0]), pt(e[1])]; }), rot = t * .015, wov = T.seam().index / 8;
      for (i = 0; i < N; i++) { var A = q[i], B = q[i + 1]; if (A[0] && A[1] && B[0] && B[1]) L.push([(A[0][2] + B[1][2]) / 2, 0, i]); }
      IDS.forEach(function (id) { if (O[id].s) L.push([O[id].s[2], 1, id]); }); L.sort(function (a, b) { return b[0] - a[0]; });
      g.lineWidth = 1; lanes.forEach(function (l) { g.beginPath(); for (var j = 0, up = true; j <= 24; j++) { var s = pt(bez(l, j / 24)); if (!s) { up = true; continue; } if (up) { g.moveTo(s[0], s[1]); up = false; } else g.lineTo(s[0], s[1]); } g.strokeStyle = 'rgba(159,176,208,' + (.08 + l.f * .16) + ')'; g.stroke(); });
      L.forEach(function (e) {
        if (!e[1]) {
          var A = q[e[2]], B = q[e[2] + 1], b0 = band[e[2]], b1 = band[e[2] + 1], x1 = b0[1][0] - b0[0][0], y1 = b0[1][1] - b0[0][1], z1 = b0[1][2] - b0[0][2], x2 = b1[0][0] - b0[0][0], y2 = b1[0][1] - b0[0][1], z2 = b1[0][2] - b0[0][2], nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2, nl = Math.hypot(nx, ny, nz) || 1, vx = cam[0] - b0[0][0], vy = cam[1] - b0[0][1], vz = cam[2] - b0[0][2], vl = Math.hypot(vx, vy, vz);
          var f = Math.pow(1 - Math.abs((nx * vx + ny * vy + nz * vz) / nl / vl), 1.6), un = e[2] / N, run = Math.pow(.5 + .5 * Math.sin(un * 25.13 - t * .5 + rot), 12), h = (un + f * .6) * 360, a = .07 + f * .30 + run * .08;
          g.beginPath(); g.moveTo(A[0][0], A[0][1]); g.lineTo(A[1][0], A[1][1]); g.lineTo(B[1][0], B[1][1]); g.lineTo(B[0][0], B[0][1]); g.closePath(); g.fillStyle = 'hsla(' + (h % 360).toFixed(0) + ',' + (30 + wov * 40).toFixed(0) + '%,72%,' + a.toFixed(3) + ')'; g.fill();
          g.strokeStyle = 'rgba(200,214,240,' + (.14 + f * .35).toFixed(3) + ')'; g.beginPath(); g.moveTo(A[0][0], A[0][1]); g.lineTo(B[0][0], B[0][1]); g.moveTo(A[1][0], A[1][1]); g.lineTo(B[1][0], B[1][1]); g.stroke(); return;
        }
        var o = O[e[2]], s = o.s, r = s[3]; g.globalCompositeOperation = 'lighter'; g.globalAlpha = .75 + o.a * .25; var R = r * 128 / 92; g.drawImage(o.glow, s[0] - R, s[1] - R, R * 2, R * 2); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        if (img.complete && img.naturalWidth) { var c = r * 2.5; g.drawImage(img, o.k * 640, 0, 640, 640, s[0] - c, s[1] - c, c * 2, c * 2); } else { g.fillStyle = o.hue; g.beginPath(); g.arc(s[0], s[1], r, 0, 6.3); g.fill(); }
        if (o.ev) { var w = (t * .35 + o.k * .2) % 1; g.strokeStyle = o.hue; g.globalAlpha = (1 - w) * .55; g.lineWidth = 1.4; g.beginPath(); g.arc(s[0], s[1], r * 1.38 * (.9 + w * .7), 0, 6.3); g.stroke(); g.globalAlpha = 1; }
        if (T.here() === e[2]) { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.6; g.beginPath(); g.arc(s[0], s[1], r * 1.56, t * .4, t * .4 + 5.2); g.stroke(); }
      });
      // traffic on the lanes, then the wayfarers
      g.globalCompositeOperation = 'lighter'; lanes.forEach(function (l) { l.dots.forEach(function (d) { if (d[1] * 13 % 1 > l.f) return; var back = d[1] > .5, f = (d[0] + t * (.018 + .03 * (d[1] * 7 % 1)) * (back ? 1 : -1)) % 1; if (f < 0) f++; var s = pt(bez(l, f)); if (!s) return; g.globalAlpha = Math.min(1, f * 8, (1 - f) * 8) * .8; g.fillStyle = (back ? f < .5 : f >= .5) ? O[l.a].hue : O[l.b].hue; var z = Math.max(.7, 15 / s[2]); g.beginPath(); g.arc(s[0], s[1], z * .62, 0, 6.3); g.fill(); }); });
      if (t - pAt > 2) { pAt = t; people = U.PEOPLE.map(function (_, i) { return U.person(i); }); }
      people.forEach(function (p, n) {
        var o = O[p.at], P; if (p.to && O[p.to]) { var f = Math.max(0, Math.min(1, 1 - (p.arrives - Date.now()) / (3 * U.HOUR))), l = lanes.find(function (x) { return x.a === p.at && x.b === p.to || x.b === p.at && x.a === p.to; }); P = l ? bez(l, l.a === p.at ? f : 1 - f) : o.p; }
        else { var an = n * 2.399 + t * (.10 + (n % 5) * .02), rr = o.r * (1.55 + (n % 4) * .13); P = [o.p[0] + Math.cos(an) * rr, o.p[1] + Math.sin(an) * rr * (n % 7 - 3) * .14, o.p[2] + Math.sin(an) * rr]; }
        var s = pt(P); if (!s) return; var z = Math.max(1.3, 26 / s[2]); g.globalAlpha = .95; g.fillStyle = p.hue; g.beginPath(); g.arc(s[0], s[1], z * .5, 0, 6.3); g.fill(); g.globalAlpha = .22; g.beginPath(); g.arc(s[0], s[1], z * 1.3, 0, 6.3); g.fill();
      });
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      IDS.forEach(function (id) { var o = O[id], s = o.s, far = sel && sel !== id; if (!s) { o.label.style.opacity = 0; return; } o.label.style.transform = 'translate(-50%,0) translate(' + s[0].toFixed(1) + 'px,' + (s[1] + s[3] * 1.3).toFixed(1) + 'px)'; o.label.style.opacity = far ? 0 : Math.max(.35, Math.min(1, 1.9 - s[2] / 13)); o.label.style.pointerEvents = far ? 'none' : ''; });
    }
    function frame(n) { if (!on) return; raf = requestAnimationFrame(frame); var d = (n - last) / 1000; last = n; acc += d; if (acc < .03 || doc.hidden) return; var dt = Math.min(.1, acc); acc = 0; draw(dt); }
    var api = {
      flat: true, onPick: function () {}, size: size, objs: O, frame: draw,
      focus: function (id) { sel = id || null; if (id) { lt = O[id].p.slice(); dt_ = 4.4; } else { lt = [0, 0, 0]; dt_ = 13; } },
      state: function () {
        IDS.forEach(function (id) { var s = U.world(id), o = O[id], ev = o.ev = s.event; o.label.innerHTML = '<b>' + esc(s.name) + '</b>' + (ev ? '<small>' + esc(ev.title) + '</small>' : '<small class="q">' + s.mood + '</small>'); o.label.classList.toggle('ev', !!ev); });
        lanes.forEach(function (l) { l.f = .25 + (U.world(l.a).vigor + U.world(l.b).vigor) / 200 * .75; });
      },
      start: function () { on = true; size(); api.state(); last = performance.now(); cancelAnimationFrame(raf); draw(.016); raf = requestAnimationFrame(frame); },
      stop: function () { on = false; cancelAnimationFrame(raf); raf = 0; }
    };
    return api;
  };
})(window.OASIS);
