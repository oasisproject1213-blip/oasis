/* =====================================================================================
   WORLD ICON ART  ·  every icon is painted in code (2D canvas), so it is original, crisp at any size
   and costs no downloads. OASIS.art.<name>(ctx, w, h) paints a scene; OASIS.makeCard(world)
   turns it into the finished card texture (art + title + badge) used on the Möbius dock.
   A world can supply its own painter in its world.js (art: function(ctx, w, h){…}).
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var rng = function (seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; };
  function grad(ctx, x0, y0, x1, y1, stops) { var g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); return g; }
  function radial(ctx, x, y, r, stops) { var g = ctx.createRadialGradient(x, y, 0, x, y, r); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); return g; }
  function glow(ctx, x, y, r, color, a) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a == null ? 1 : a; ctx.fillStyle = radial(ctx, x, y, r, [[0, color], [1, 'rgba(0,0,0,0)']]); ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore(); }
  function stars(ctx, w, h, n, seed, maxY) { var r = rng(seed); ctx.save(); for (var i = 0; i < n; i++) { var x = r() * w, y = r() * (maxY || h), s = r() * 1.6 + 0.3; ctx.globalAlpha = 0.3 + r() * 0.7; ctx.fillStyle = '#fff'; ctx.fillRect(x, y, s, s); } ctx.restore(); }
  function ridge(ctx, w, h, base, amp, rough, seed, fill) {
    var r = rng(seed), y = base, pts = [];
    for (var x = 0; x <= w + 8; x += 8) { y += (r() - 0.5) * rough; y += (base - y) * 0.08; pts.push([x, y - Math.sin(x / w * Math.PI) * amp]); }
    ctx.beginPath(); ctx.moveTo(0, h); pts.forEach(function (p) { ctx.lineTo(p[0], p[1]); }); ctx.lineTo(w, h); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  }

  var art = OASIS.art = {};

  /* OASIS CITY: rain-slick megacity at night */
  art.neonCity = function (ctx, w, h) {
    ctx.fillStyle = grad(ctx, 0, 0, 0, h, [[0, '#060316'], [0.45, '#2a0c4a'], [0.7, '#6d1c6b'], [1, '#0a0618']]); ctx.fillRect(0, 0, w, h);
    stars(ctx, w, h, 60, 7, h * 0.35);
    glow(ctx, w * 0.5, h * 0.62, w * 0.75, 'rgba(255,60,190,0.55)');
    var r = rng(3);
    // far towers
    for (var layer = 0; layer < 3; layer++) {
      var base = h * (0.72 + layer * 0.05), col = ['#1b0f3a', '#120a2a', '#07051a'][layer];
      for (var x = -20; x < w + 20;) {
        var bw = 24 + r() * (50 + layer * 30), bh = h * (0.18 + r() * (0.42 - layer * 0.08));
        ctx.fillStyle = col; ctx.fillRect(x, base - bh, bw, bh + h);
        // lit windows
        for (var wy = base - bh + 8; wy < base - 6; wy += 9) for (var wx = x + 5; wx < x + bw - 5; wx += 7) {
          if (r() < 0.32) { ctx.fillStyle = r() < 0.5 ? 'rgba(90,220,255,' + (0.25 + layer * 0.15) + ')' : 'rgba(255,120,220,' + (0.2 + layer * 0.15) + ')'; ctx.fillRect(wx, wy, 3, 4); }
        }
        // neon sign
        if (layer > 0 && r() < 0.45) {
          var sc = r() < 0.5 ? '#38f2ff' : '#ff3fd2', sy = base - bh * (0.3 + r() * 0.5);
          ctx.save(); ctx.shadowColor = sc; ctx.shadowBlur = 18; ctx.fillStyle = sc; ctx.fillRect(x + bw * 0.2, sy, bw * 0.6, 5 + r() * 8); ctx.restore();
          if (r() < 0.5) { ctx.save(); ctx.shadowColor = sc; ctx.shadowBlur = 14; ctx.fillStyle = sc; ctx.fillRect(x + bw - 6, sy - 30, 4, 40 + r() * 30); ctx.restore(); }
        }
        x += bw + 2 + r() * 6;
      }
    }
    // wet road with reflections
    var roadY = h * 0.86;
    ctx.fillStyle = grad(ctx, 0, roadY, 0, h, [[0, '#14082a'], [1, '#05030c']]); ctx.fillRect(0, roadY, w, h - roadY);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 14; i++) { var rx = r() * w, rc = r() < 0.5 ? '56,242,255' : '255,63,210'; ctx.fillStyle = grad(ctx, 0, roadY, 0, h, [[0, 'rgba(' + rc + ',0.55)'], [1, 'rgba(' + rc + ',0)']]); ctx.fillRect(rx, roadY, 3 + r() * 6, h - roadY); }
    ctx.restore();
    // car light trails
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    [['#ff2b4a', 0.9], ['#ffd27a', 0.93]].forEach(function (c, k) { ctx.strokeStyle = c[0]; ctx.shadowColor = c[0]; ctx.shadowBlur = 12; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-10, h * (c[1])); ctx.bezierCurveTo(w * 0.3, h * (c[1] - 0.02), w * 0.7, h * (c[1] + 0.01), w + 10, h * (c[1] - 0.03 + k * 0.02)); ctx.stroke(); });
    ctx.restore();
    // rain
    ctx.save(); ctx.strokeStyle = 'rgba(180,220,255,0.22)'; ctx.lineWidth = 1;
    for (i = 0; i < 160; i++) { var x0 = r() * w, y0 = r() * h; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 - 4, y0 + 16); ctx.stroke(); }
    ctx.restore();
  };

  /* DIGITAL WILDS: monster-hunting wilderness, storm on one side, plenty on the other */
  art.digitalWilds = function (ctx, w, h) {
    ctx.fillStyle = grad(ctx, 0, 0, w, h, [[0, '#2a1f3a'], [0.5, '#b0623a'], [1, '#f0b660']]); ctx.fillRect(0, 0, w, h);
    // storm wall on the left
    ctx.fillStyle = grad(ctx, 0, 0, w * 0.7, 0, [[0, 'rgba(30,18,40,0.95)'], [1, 'rgba(30,18,40,0)']]); ctx.fillRect(0, 0, w, h);
    // lightning
    ctx.save(); ctx.strokeStyle = '#d9ecff'; ctx.shadowColor = '#9fd0ff'; ctx.shadowBlur = 24; ctx.lineWidth = 3;
    var r = rng(11), x = w * 0.2, y = 0; ctx.beginPath(); ctx.moveTo(x, y);
    while (y < h * 0.55) { x += (r() - 0.5) * 40; y += 18 + r() * 22; ctx.lineTo(x, y); } ctx.stroke(); ctx.restore();
    glow(ctx, w * 0.78, h * 0.3, w * 0.5, 'rgba(255,220,140,0.6)');
    ridge(ctx, w, h, h * 0.62, 40, 30, 5, '#5a3326');
    ridge(ctx, w, h, h * 0.74, 20, 22, 9, '#3a2219');
    // the beast (original design): horned crested wyvern on the ridge, wings half-raised
    ctx.save(); ctx.translate(w * 0.55, h * 0.5); ctx.fillStyle = '#120a10';
    ctx.beginPath();
    ctx.moveTo(-150, 40); ctx.quadraticCurveTo(-90, 10, -40, 12);           // tail to body
    ctx.quadraticCurveTo(-10, -30, 30, -20);                                 // back
    ctx.lineTo(40, -70); ctx.lineTo(55, -28);                                // dorsal horn
    ctx.quadraticCurveTo(80, -40, 95, -70); ctx.lineTo(110, -92); ctx.lineTo(108, -62); // neck + horn
    ctx.lineTo(140, -58); ctx.lineTo(118, -44); ctx.quadraticCurveTo(100, -10, 70, 10); // jaw
    ctx.lineTo(80, 60); ctx.lineTo(62, 60); ctx.lineTo(50, 20);              // front leg
    ctx.lineTo(-10, 25); ctx.lineTo(-20, 62); ctx.lineTo(-38, 62); ctx.lineTo(-40, 28); // hind leg
    ctx.quadraticCurveTo(-100, 40, -150, 40); ctx.fill();
    // wing
    ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(-60, -140); ctx.lineTo(-40, -70); ctx.lineTo(-100, -118); ctx.lineTo(-60, -40); ctx.lineTo(-120, -70); ctx.lineTo(-30, -14); ctx.fill();
    // glowing eye + wound marks
    glow(ctx, 112, -56, 16, 'rgba(255,80,40,1)'); ctx.fillStyle = '#ffb08a'; ctx.fillRect(110, -58, 5, 3);
    ctx.restore();
    // hunter + mount silhouette in foreground
    ctx.save(); ctx.translate(w * 0.18, h * 0.82); ctx.fillStyle = '#0a0608';
    ctx.beginPath(); ctx.ellipse(0, 0, 26, 12, -0.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-4, -34, 8, 30); ctx.beginPath(); ctx.moveTo(18, -6); ctx.lineTo(40, -34); ctx.lineTo(46, -30); ctx.lineTo(28, -2); ctx.fill();
    ctx.fillRect(-18, 8, 5, 26); ctx.fillRect(10, 8, 5, 26);
    ctx.strokeStyle = '#0a0608'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(2, -30); ctx.lineTo(-20, -70); ctx.stroke(); // great sword
    ctx.restore();
    // drifting embers / sand
    r = rng(21); ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 70; i++) { ctx.fillStyle = 'rgba(255,' + (150 + r() * 80 | 0) + ',90,' + (0.2 + r() * 0.5) + ')'; ctx.fillRect(r() * w, r() * h, 2, 2); }
    ctx.restore();
  };

  /* SHATTERED EXPANSE: desert civilisation under twin suns */
  art.shatteredExpanse = function (ctx, w, h) {
    ctx.fillStyle = grad(ctx, 0, 0, 0, h, [[0, '#3b1d4a'], [0.45, '#e2734a'], [0.7, '#f7c27a'], [1, '#c8834b']]); ctx.fillRect(0, 0, w, h);
    glow(ctx, w * 0.32, h * 0.38, w * 0.35, 'rgba(255,230,170,0.9)'); glow(ctx, w * 0.7, h * 0.3, w * 0.22, 'rgba(255,190,150,0.8)');
    ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(w * 0.32, h * 0.38, 34, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(w * 0.7, h * 0.3, 18, 0, 7); ctx.fill();
    // broken monoliths
    ctx.fillStyle = '#4a2a2a';
    [[0.12, 0.28, 46], [0.24, 0.4, 30], [0.62, 0.22, 52], [0.82, 0.36, 36]].forEach(function (m, i) {
      var x = w * m[0], top = h * (0.45 - m[1] * 0.3);
      ctx.beginPath(); ctx.moveTo(x, h * 0.72); ctx.lineTo(x, top + 10); ctx.lineTo(x + m[2] * 0.4, top); ctx.lineTo(x + m[2], top + 24 + i * 6); ctx.lineTo(x + m[2], h * 0.72); ctx.fill();
    });
    // dunes
    for (var k = 0; k < 4; k++) {
      ctx.fillStyle = ['#d48b52', '#b86f40', '#8f5232', '#5e3422'][k];
      ctx.beginPath(); ctx.moveTo(0, h); var yb = h * (0.66 + k * 0.08);
      for (var x2 = 0; x2 <= w; x2 += 10) ctx.lineTo(x2, yb + Math.sin(x2 / (70 + k * 30) + k * 2) * (14 + k * 4));
      ctx.lineTo(w, h); ctx.fill();
    }
    // caravan
    ctx.fillStyle = '#2a1410';
    for (var c = 0; c < 4; c++) { var cx = w * (0.3 + c * 0.08), cy = h * 0.78 + Math.sin(c) * 4; ctx.beginPath(); ctx.ellipse(cx, cy, 14, 7, 0, 0, 7); ctx.fill(); ctx.fillRect(cx + 8, cy - 14, 4, 12); ctx.fillRect(cx - 10, cy, 3, 10); ctx.fillRect(cx + 6, cy, 3, 10); }
  };

  /* CROWNLANDS: medieval kingdom where you rise in power */
  art.crownlands = function (ctx, w, h) {
    ctx.fillStyle = grad(ctx, 0, 0, 0, h, [[0, '#0d1230'], [0.55, '#3b3f7a'], [1, '#1a1730']]); ctx.fillRect(0, 0, w, h);
    stars(ctx, w, h, 90, 31, h * 0.5);
    glow(ctx, w * 0.72, h * 0.24, w * 0.4, 'rgba(210,220,255,0.55)');
    ctx.fillStyle = '#eef2ff'; ctx.beginPath(); ctx.arc(w * 0.72, h * 0.24, 46, 0, 7); ctx.fill();
    ridge(ctx, w, h, h * 0.66, 70, 26, 41, '#232448');
    // cliff + castle
    ctx.fillStyle = '#14142c';
    ctx.beginPath(); ctx.moveTo(w * 0.15, h); ctx.lineTo(w * 0.22, h * 0.58); ctx.lineTo(w * 0.62, h * 0.55); ctx.lineTo(w * 0.7, h); ctx.fill();
    function tower(x, y, tw, th) { ctx.fillRect(x, y - th, tw, th); for (var b = 0; b < tw; b += 8) ctx.fillRect(x + b, y - th - 7, 5, 7); ctx.beginPath(); ctx.moveTo(x - 4, y - th - 7); ctx.lineTo(x + tw / 2, y - th - 48); ctx.lineTo(x + tw + 4, y - th - 7); ctx.fill(); }
    tower(w * 0.25, h * 0.58, 30, 90); tower(w * 0.52, h * 0.56, 30, 110); tower(w * 0.37, h * 0.57, 40, 150);
    ctx.fillRect(w * 0.25, h * 0.5, w * 0.3, h * 0.1);
    // lit windows + banners
    ctx.fillStyle = '#ffcf6a';
    [[0.4, 0.38], [0.42, 0.44], [0.27, 0.47], [0.54, 0.45], [0.33, 0.53], [0.48, 0.52]].forEach(function (p) { glow(ctx, w * p[0] + 2, h * p[1] + 3, 14, 'rgba(255,190,90,0.7)'); ctx.fillRect(w * p[0], h * p[1], 4, 7); });
    ctx.fillStyle = '#c4303c'; ctx.beginPath(); ctx.moveTo(w * 0.395, h * 0.22); ctx.lineTo(w * 0.395 + 26, h * 0.235); ctx.lineTo(w * 0.395, h * 0.25); ctx.fill();
    // rising-power aura: golden sigil above the knight
    ctx.save(); ctx.translate(w * 0.8, h * 0.78);
    glow(ctx, 0, -30, 70, 'rgba(255,200,90,0.55)');
    ctx.strokeStyle = 'rgba(255,215,120,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -30, 36, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(0, -30, 26, 0, 7); ctx.stroke();
    ctx.fillStyle = '#0c0b18'; ctx.fillRect(-7, -30, 14, 34); ctx.beginPath(); ctx.arc(0, -36, 8, 0, 7); ctx.fill();
    ctx.fillRect(10, -64, 3, 60); ctx.fillRect(4, -20, 15, 3);
    ctx.restore();
  };

  /* PELAGIC FRONTIER: an endless ocean of pirates, marines and things below */
  art.pelagicFrontier = function (ctx, w, h) {
    ctx.fillStyle = grad(ctx, 0, 0, 0, h * 0.55, [[0, '#1d2b55'], [0.6, '#e26a5a'], [1, '#ffc27a']]); ctx.fillRect(0, 0, w, h);
    glow(ctx, w * 0.5, h * 0.52, w * 0.5, 'rgba(255,200,120,0.8)');
    ctx.fillStyle = '#ffe2a6'; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.53, 40, Math.PI, 0); ctx.fill();
    // sea
    ctx.fillStyle = grad(ctx, 0, h * 0.53, 0, h, [[0, '#1f4a6e'], [1, '#04121f']]); ctx.fillRect(0, h * 0.53, w, h);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var r = rng(55);
    for (var i = 0; i < 40; i++) { var y = h * 0.55 + r() * h * 0.3; ctx.fillStyle = 'rgba(255,190,120,' + (0.35 - (y - h * 0.55) / h) + ')'; ctx.fillRect(w * 0.5 - 60 + r() * 120 - (y - h * 0.5) * 0.4, y, 20 + r() * 50, 2); }
    ctx.restore();
    // galleon (pirate) silhouette
    ctx.save(); ctx.translate(w * 0.28, h * 0.6); ctx.fillStyle = '#120c14';
    ctx.beginPath(); ctx.moveTo(-90, -6); ctx.lineTo(90, -10); ctx.lineTo(70, 22); ctx.lineTo(-70, 22); ctx.closePath(); ctx.fill();
    ctx.fillRect(-82, -26, 28, 22);
    [-40, 0, 40].forEach(function (mx, k) {
      ctx.fillRect(mx - 2, -150 + k * 10, 4, 145 - k * 10);
      ctx.beginPath(); ctx.moveTo(mx - 34, -128 + k * 10); ctx.quadraticCurveTo(mx, -112 + k * 10, mx + 34, -128 + k * 10); ctx.lineTo(mx + 30, -60); ctx.quadraticCurveTo(mx, -48, mx - 30, -60); ctx.fill();
    });
    ctx.fillStyle = '#c42d3a'; ctx.fillRect(-2, -164, 22, 12);
    ctx.restore();
    // marine frigate far right
    ctx.save(); ctx.translate(w * 0.8, h * 0.56); ctx.scale(0.5, 0.5); ctx.fillStyle = '#1a1622';
    ctx.beginPath(); ctx.moveTo(-90, -6); ctx.lineTo(90, -10); ctx.lineTo(70, 18); ctx.lineTo(-70, 18); ctx.fill();
    [-30, 20].forEach(function (mx) { ctx.fillRect(mx - 2, -130, 4, 125); ctx.fillRect(mx - 30, -110, 60, 40); });
    ctx.fillStyle = '#e9eef8'; ctx.fillRect(18, -146, 22, 12); ctx.restore();
    // sea serpent coils in the foreground
    ctx.save(); ctx.fillStyle = '#0a2233';
    [[0.55, 0.86, 40], [0.68, 0.84, 34], [0.8, 0.87, 28]].forEach(function (c) { ctx.beginPath(); ctx.arc(w * c[0], h * c[1], c[2], Math.PI, 0); ctx.fill(); });
    ctx.beginPath(); ctx.moveTo(w * 0.9, h * 0.88); ctx.quadraticCurveTo(w * 0.95, h * 0.7, w * 0.88, h * 0.66); ctx.lineTo(w * 0.84, h * 0.7); ctx.quadraticCurveTo(w * 0.9, h * 0.75, w * 0.86, h * 0.88); ctx.fill();
    glow(ctx, w * 0.875, h * 0.675, 10, 'rgba(120,255,220,1)');
    ctx.restore();
  };

  /* AETHERREACH: floating isles where magic bends the sky */
  art.aetherreach = function (ctx, w, h) {
    ctx.fillStyle = grad(ctx, 0, 0, 0, h, [[0, '#3a7bd5'], [0.6, '#9ad2ff'], [1, '#f3e7ff']]); ctx.fillRect(0, 0, w, h);
    glow(ctx, w * 0.5, h * 0.2, w * 0.6, 'rgba(255,255,255,0.6)');
    // clouds
    var r = rng(77); ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (var i = 0; i < 26; i++) { ctx.beginPath(); ctx.arc(r() * w, h * (0.8 + r() * 0.2), 30 + r() * 40, 0, 7); ctx.fill(); }
    function isle(x, y, s, seed) {
      var rr = rng(seed); ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
      ctx.fillStyle = '#5b4a6b'; ctx.beginPath(); ctx.moveTo(-80, 0); ctx.lineTo(80, 0); ctx.lineTo(30, 60); ctx.lineTo(10, 110); ctx.lineTo(-20, 70); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5fbf7f'; ctx.beginPath(); ctx.ellipse(0, 0, 82, 14, 0, 0, 7); ctx.fill();
      for (var t = 0; t < 5; t++) { ctx.fillStyle = '#2f8a5b'; ctx.beginPath(); ctx.arc(-60 + rr() * 120, -12 - rr() * 10, 10 + rr() * 8, 0, 7); ctx.fill(); }
      // spire with rune glow
      ctx.fillStyle = '#efe6ff'; ctx.fillRect(-6, -70, 12, 60); ctx.beginPath(); ctx.moveTo(-10, -70); ctx.lineTo(0, -100); ctx.lineTo(10, -70); ctx.fill();
      glow(ctx, 0, -86, 30, 'rgba(190,120,255,0.9)');
      // waterfall
      ctx.fillStyle = 'rgba(220,245,255,0.7)'; ctx.fillRect(40, 4, 6, 120);
      ctx.restore();
    }
    isle(w * 0.62, h * 0.42, 1.25, 3); isle(w * 0.22, h * 0.3, 0.7, 8); isle(w * 0.85, h * 0.18, 0.45, 12);
    // magic ribbons
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineWidth = 3;
    [['rgba(200,140,255,0.7)', 0], ['rgba(120,230,255,0.6)', 1]].forEach(function (c) { ctx.strokeStyle = c[0]; ctx.shadowColor = c[0]; ctx.shadowBlur = 16; ctx.beginPath(); ctx.moveTo(0, h * (0.62 + c[1] * 0.05)); ctx.bezierCurveTo(w * 0.3, h * 0.45, w * 0.6, h * (0.75 - c[1] * 0.1), w, h * 0.5); ctx.stroke(); });
    ctx.restore();
    // wind-craft
    ctx.fillStyle = '#3a2a40'; ctx.save(); ctx.translate(w * 0.3, h * 0.6); ctx.beginPath(); ctx.ellipse(0, 0, 26, 7, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(-4, -4); ctx.lineTo(0, -34); ctx.lineTo(24, -6); ctx.fill(); ctx.restore();
  };

  /* FARPOINT: interplanetary frontier */
  art.farpoint = function (ctx, w, h) {
    ctx.fillStyle = grad(ctx, 0, 0, w, h, [[0, '#04030c'], [1, '#0c1030']]); ctx.fillRect(0, 0, w, h);
    glow(ctx, w * 0.3, h * 0.3, w * 0.6, 'rgba(120,60,200,0.45)'); glow(ctx, w * 0.8, h * 0.7, w * 0.5, 'rgba(255,90,120,0.3)');
    stars(ctx, w, h, 220, 99);
    // ringed planet
    var px = w * 0.62, py = h * 0.42, pr = w * 0.26;
    ctx.save(); ctx.translate(px, py); ctx.rotate(-0.35);
    ctx.strokeStyle = 'rgba(255,210,170,0.45)'; ctx.lineWidth = 10; ctx.beginPath(); ctx.ellipse(0, 0, pr * 1.75, pr * 0.42, 0, Math.PI, 0); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = radial(ctx, px - pr * 0.4, py - pr * 0.4, pr * 1.6, [[0, '#ffb38a'], [0.5, '#c4506a'], [1, '#2a0f2e']]);
    ctx.beginPath(); ctx.arc(px, py, pr, 0, 7); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(px, py, pr, 0, 7); ctx.clip(); ctx.globalAlpha = 0.25; ctx.fillStyle = '#ffe0c8';
    for (var b = -3; b < 4; b++) ctx.fillRect(px - pr, py + b * pr * 0.22, pr * 2, pr * 0.06); ctx.restore();
    ctx.save(); ctx.translate(px, py); ctx.rotate(-0.35);
    ctx.strokeStyle = 'rgba(255,220,180,0.7)'; ctx.lineWidth = 10; ctx.beginPath(); ctx.ellipse(0, 0, pr * 1.75, pr * 0.42, 0, 0, Math.PI); ctx.stroke(); ctx.restore();
    // station
    ctx.save(); ctx.translate(w * 0.24, h * 0.7); ctx.rotate(0.3);
    ctx.strokeStyle = '#cfd8ff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 0, 46, 0, 7); ctx.stroke();
    ctx.fillStyle = '#cfd8ff'; ctx.fillRect(-3, -46, 6, 92); ctx.fillRect(-46, -3, 92, 6); ctx.beginPath(); ctx.arc(0, 0, 12, 0, 7); ctx.fill();
    glow(ctx, 0, 0, 30, 'rgba(120,200,255,0.8)');
    ctx.restore();
    // ship + engine trail
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(120,220,255,0.8)'; ctx.lineWidth = 3; ctx.shadowColor = '#7fe0ff'; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.moveTo(w * 0.05, h * 0.92); ctx.quadraticCurveTo(w * 0.3, h * 0.82, w * 0.42, h * 0.86); ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#e9eeff'; ctx.beginPath(); ctx.moveTo(w * 0.42, h * 0.86); ctx.lineTo(w * 0.47, h * 0.85); ctx.lineTo(w * 0.42, h * 0.875); ctx.fill();
  };

  /* CREATOR WORLDS: the open slot */
  art.creators = function (ctx, w, h) {
    ctx.fillStyle = '#05050a'; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 6; i++) { var hue = i * 60; glow(ctx, w * (0.2 + (i % 3) * 0.3), h * (0.3 + Math.floor(i / 3) * 0.35), w * 0.45, 'hsla(' + hue + ',90%,60%,0.35)'); }
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1;
    for (var x = 0; x < w; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (var y = 0; y < h; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.fillStyle = '#fff'; ctx.font = '700 200px "Pixelify Sans"'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = '#fff'; ctx.shadowBlur = 30; ctx.fillText('+', w / 2, h * 0.45);
  };

  /* ---------- the finished card: art + title + badge, drawn at 2x for crispness ---------- */
  OASIS.makeCard = function (world) {
    var W = 560, H = 760, R = 44, artH = H;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var ctx = c.getContext('2d');
    ctx.save();
    ctx.beginPath(); ctx.moveTo(R, 0); ctx.arcTo(W, 0, W, H, R); ctx.arcTo(W, H, 0, H, R); ctx.arcTo(0, H, 0, 0, R); ctx.arcTo(0, 0, W, 0, R); ctx.closePath(); ctx.clip();
    try { (world.art || art.creators)(ctx, W, artH); } catch (e) { console.error('icon art failed for', world.id, e); ctx.fillStyle = world.palette[0]; ctx.fillRect(0, 0, W, H); }
    // bottom fade for the title
    ctx.fillStyle = grad(ctx, 0, H * 0.55, 0, H, [[0, 'rgba(0,0,0,0)'], [0.55, 'rgba(0,0,0,0.72)'], [1, 'rgba(0,0,0,0.92)']]); ctx.fillRect(0, H * 0.5, W, H * 0.5);
    // top vignette
    ctx.fillStyle = grad(ctx, 0, 0, 0, 140, [[0, 'rgba(0,0,0,0.45)'], [1, 'rgba(0,0,0,0)']]); ctx.fillRect(0, 0, W, 140);
    // title (auto-fit). Card type uses the shell's UI face (Space Grotesk 500, loaded before cards are drawn)
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    var size = 54; ctx.font = '500 ' + size + 'px "Space Grotesk", "Segoe UI", sans-serif';
    while (ctx.measureText(world.name).width > W - 80 && size > 28) { size -= 2; ctx.font = '500 ' + size + 'px "Space Grotesk", "Segoe UI", sans-serif'; }
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 16; ctx.fillStyle = '#ffffff';
    ctx.fillText(world.name, 40, H - 92);
    ctx.shadowBlur = 0;
    ctx.font = '500 24px "Space Grotesk", "Segoe UI", sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.fillText(world.genre || '', 41, H - 50);
    // status badge: one quiet pill
    var playable = world.status === 'playable';
    var label = playable ? 'Available now' : 'Coming soon';
    ctx.font = '500 20px "Space Grotesk", "Segoe UI", sans-serif';
    var bw = ctx.measureText(label).width + 36, bx = 36, by = 36, bh = 40, br = 20;
    ctx.beginPath(); ctx.moveTo(bx + br, by); ctx.arcTo(bx + bw, by, bx + bw, by + bh, br); ctx.arcTo(bx + bw, by + bh, bx, by + bh, br); ctx.arcTo(bx, by + bh, bx, by, br); ctx.arcTo(bx, by, bx + bw, by, br); ctx.closePath();
    ctx.fillStyle = playable ? 'rgba(255,255,255,0.94)' : 'rgba(10,12,18,0.55)'; ctx.fill();
    if (!playable) { ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.fillStyle = playable ? '#0b0c10' : 'rgba(255,255,255,0.88)'; ctx.fillText(label, bx + 18, by + 27);
    ctx.restore();
    // inner hairline
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(R, 1.5); ctx.arcTo(W - 1.5, 1.5, W - 1.5, H - 1.5, R); ctx.arcTo(W - 1.5, H - 1.5, 1.5, H - 1.5, R); ctx.arcTo(1.5, H - 1.5, 1.5, 1.5, R); ctx.arcTo(1.5, 1.5, W - 1.5, 1.5, R); ctx.stroke();
    return c;
  };
})(window.OASIS);
