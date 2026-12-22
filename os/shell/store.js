/* =====================================================================================
   O-STORE · the OASIS app store. Worlds, apps and themes.
   - OASIS Originals come from the world registry (OASIS.worlds) so new worlds appear automatically.
   - "Coming to OASIS" are concept worlds with painted (procedural) art: not built yet, INSTALL shows
     COMING SOON and adds them to your wishlist.
   - Creators can draft a listing. Publishing will cost a $1 minimum later; it is free during the beta
     and no payment is taken anywhere (drafts stay on this computer).
   - Things for worlds ("Gear"): any world can sell things here. A small script loaded by OASIS.html adds them:
       (OASIS.GOODS = OASIS.GOODS || []).push({ id: 'fighter:cinderwing', world: 'balemarch', group: 'War machines',
         name, tag, desc, price, art: 'worlds/balemarch/art/x.jpg' (16:9), moves: ['...'], stats: { power: 8 } });
     Bought once with OASIS Credits, under its id: the world itself asks OASIS.wallet.has(id).
     "Play" on something you own leaves sessionStorage 'oasis.use' = {id, world, at} for the world to pick it up.
   EXPAND: add a concept world to IDEAS, or a painter to ART (ctx, w, h, rng, pal, variant).
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var sh = OASIS.shell, doc = document, esc = OASIS.util.esc, st = sh.store();

  /* ---------------------------------------------------------------- procedural painters */
  function rngOf(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
  function hashStr(t) { var h = 2166136261; for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function vgrad(c, w, h, stops) { var g = c.createLinearGradient(0, 0, 0, h); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); c.fillStyle = g; c.fillRect(0, 0, w, h); }
  function glow(c, x, y, r, col, a) { var g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = a == null ? 1 : a; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.globalAlpha = 1; }
  function ridge(c, w, h, base, amp, freq, col, R, jag) { c.fillStyle = col; c.beginPath(); c.moveTo(0, h); var ph = R() * 10; for (var x = 0; x <= w; x += 6) { var y = base + Math.sin(x * freq + ph) * amp * 0.5 + Math.sin(x * freq * 2.7 + ph * 2) * amp * 0.3 + (jag ? (R() - 0.5) * jag : 0); c.lineTo(x, y); } c.lineTo(w, h); c.fill(); }
  function stars(c, w, h, n, R, maxY) { for (var i = 0; i < n; i++) { c.globalAlpha = 0.3 + R() * 0.7; c.fillStyle = '#fff'; var s = R() < 0.06 ? 2 : 1; c.fillRect(R() * w, R() * h * (maxY || 1), s, s); } c.globalAlpha = 1; }
  var ART = {
    canyon: function (c, w, h, R, v) {
      vgrad(c, w, h, [[0, v % 2 ? '#1b1d4a' : '#2a1c4f'], [0.45, v % 2 ? '#ff7a59' : '#ff9a62'], [0.62, '#ffcf8a'], [1, '#4a1a1a']]);
      glow(c, w * 0.7, h * 0.52, h * 0.5, 'rgba(255,220,150,.9)');
      for (var L = 0; L < 4; L++) ridge(c, w, h, h * (0.55 + L * 0.1), h * 0.25, 0.006 + L * 0.004, ['#7a3a3a', '#5a2630', '#3a1622', '#1c0a12'][L], R, 4);
      for (var i = 0; i < 6; i++) { var k = 1 - i / 6, x = w * (0.62 - i * 0.07 + (R() - 0.5) * 0.04), y = h * (0.42 + i * 0.03), r = 14 + k * k * 120; c.lineWidth = 2 + k * 6; c.strokeStyle = 'rgba(111,214,255,' + (0.35 + k * 0.6) + ')'; c.shadowColor = '#6fd6ff'; c.shadowBlur = 18; c.beginPath(); c.ellipse(x, y, r * 0.55, r, 0, 0, 7); c.stroke(); }
      c.shadowBlur = 0; c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 2; c.beginPath(); c.moveTo(w * 0.05, h * 0.7); c.bezierCurveTo(w * 0.3, h * 0.4, w * 0.4, h * 0.5, w * 0.6, h * 0.38); c.stroke();
    },
    reef: function (c, w, h, R, v) {
      vgrad(c, w, h, [[0, '#0b5a7a'], [0.4, '#063a5c'], [1, '#010a1a']]);
      c.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 7; i++) { var x = w * R(), g = c.createLinearGradient(x, 0, x + w * 0.1, h); g.addColorStop(0, 'rgba(160,240,255,.18)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 40 + R() * 60, 0); c.lineTo(x + w * 0.25, h); c.lineTo(x + w * 0.1, h); c.fill(); }
      c.globalCompositeOperation = 'source-over';
      for (i = 0; i < 26; i++) { var kx = w * R(), kh = h * (0.3 + R() * 0.5); c.strokeStyle = 'rgba(10,40,30,.9)'; c.lineWidth = 4 + R() * 6; c.beginPath(); c.moveTo(kx, h); for (var t = 0; t < 1; t += 0.1) c.lineTo(kx + Math.sin(t * 6 + i) * 14, h - kh * t); c.stroke(); }
      c.globalCompositeOperation = 'lighter';
      for (i = 0; i < 90; i++) glow(c, w * R(), h * (0.4 + R() * 0.6), 2 + R() * 7, R() < 0.5 ? 'rgba(80,255,210,.9)' : 'rgba(180,120,255,.9)');
      for (i = 0; i < 3; i++) { var jx = w * (0.2 + R() * 0.6), jy = h * (0.2 + R() * 0.3); glow(c, jx, jy, 60, 'rgba(255,120,220,.5)'); c.strokeStyle = 'rgba(255,170,240,.5)'; for (var q = 0; q < 6; q++) { c.beginPath(); c.moveTo(jx - 16 + q * 6, jy + 8); c.quadraticCurveTo(jx - 20 + q * 7, jy + 50, jx - 10 + q * 5, jy + 90); c.stroke(); } }
      c.globalCompositeOperation = 'source-over';
    },
    bazaar: function (c, w, h, R, v) {
      vgrad(c, w, h, [[0, '#1d0f2e'], [0.5, '#a3462f'], [1, '#2a1208']]);
      var cx = w * 0.62, cy = h * 0.38, r = h * 0.26;
      glow(c, cx, cy, r * 2, 'rgba(255,200,120,.45)');
      c.strokeStyle = '#ffd89a'; c.lineWidth = 6; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke();
      c.lineWidth = 2; for (var i = 0; i < 12; i++) { var a = i / 12 * 6.283; c.beginPath(); c.moveTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82); c.lineTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94); c.stroke(); }
      c.lineWidth = 5; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + r * 0.5, cy - r * 0.3); c.moveTo(cx, cy); c.lineTo(cx - r * 0.1, cy - r * 0.75); c.stroke();
      for (i = 0; i < 9; i++) { var x = i * w / 8 - 30, y = h * (0.66 + R() * 0.08), sw = w / 7; c.fillStyle = ['#3a1410', '#2a0e14', '#431a0c'][i % 3]; c.fillRect(x, y, sw, h - y); c.fillStyle = ['#e0573a', '#f2b544', '#3aa6a0', '#d94f8a'][i % 4]; c.beginPath(); c.moveTo(x - 6, y); c.lineTo(x + sw + 6, y); c.lineTo(x + sw - 10, y - 26); c.lineTo(x + 10, y - 26); c.fill(); }
      for (i = 0; i < 40; i++) glow(c, i / 40 * w, h * 0.55 + Math.sin(i * 0.5) * 18, 9, 'rgba(255,210,120,.9)');
    },
    arena: function (c, w, h, R, v) {
      vgrad(c, w, h, [[0, '#07080e'], [0.6, '#151a28'], [1, '#05060a']]);
      c.globalCompositeOperation = 'lighter';
      [[0.2, '#6fd6ff'], [0.8, '#ff4f6d'], [0.5, '#ffffff']].forEach(function (s) { var g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, s[1] + '66'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(w * s[0] - 10, 0); c.lineTo(w * s[0] + 10, 0); c.lineTo(w * s[0] + 160, h); c.lineTo(w * s[0] - 160, h); c.fill(); });
      c.globalCompositeOperation = 'source-over';
      var mx = w * 0.5, my = h * 0.78, s = h / 300; c.fillStyle = '#0c0e14';
      [[-40, -150, 80, 70], [-28, -190, 56, 40], [-90, -140, 40, 90], [50, -140, 40, 90], [-36, -80, 28, 80], [8, -80, 28, 80], [-110, -60, 30, 14], [80, -60, 50, 14]].forEach(function (b) { c.fillRect(mx + b[0] * s, my + b[1] * s, b[2] * s, b[3] * s); });
      glow(c, mx, my - 170 * s, 22 * s, 'rgba(255,80,110,1)'); glow(c, mx + 100 * s, my - 55 * s, 40 * s, 'rgba(111,214,255,.9)');
      for (var i = 0; i < 70; i++) { c.fillStyle = 'rgba(255,' + (150 + R() * 100 | 0) + ',80,' + R() + ')'; c.fillRect(mx + (R() - 0.3) * 260 * s, my - R() * 200 * s, 2, 2); }
      c.fillStyle = '#0a0b10'; c.fillRect(0, my, w, h - my); c.strokeStyle = 'rgba(111,214,255,.25)'; for (i = 0; i < 12; i++) { c.beginPath(); c.moveTo(mx, my); c.lineTo(i / 11 * w * 2 - w * 0.5, h); c.stroke(); }
    },
    lantern: function (c, w, h, R, v) {
      vgrad(c, w, h, [[0, '#0a1030'], [0.6, '#1b2a3a'], [1, '#05080a']]); stars(c, w, h, 200, R, 0.5);
      glow(c, w * 0.8, h * 0.18, 40, 'rgba(240,240,220,.9)');
      for (var L = 0; L < 3; L++) for (var i = 0; i < 14; i++) { var x = R() * w, th = h * (0.35 + L * 0.12 + R() * 0.1), y = h * (0.55 + L * 0.13); c.fillStyle = ['#13241f', '#0d1a16', '#07100d'][L]; c.beginPath(); c.moveTo(x, y - th); c.lineTo(x - 30 - L * 12, y + 20); c.lineTo(x + 30 + L * 12, y + 20); c.fill(); }
      c.fillStyle = '#1a1210'; c.fillRect(w * 0.38, h * 0.62, w * 0.2, h * 0.2); c.beginPath(); c.moveTo(w * 0.36, h * 0.63); c.lineTo(w * 0.48, h * 0.5); c.lineTo(w * 0.6, h * 0.63); c.fill();
      c.fillStyle = '#ffcf7a'; c.fillRect(w * 0.42, h * 0.67, w * 0.04, h * 0.05); c.fillRect(w * 0.5, h * 0.67, w * 0.04, h * 0.05); glow(c, w * 0.48, h * 0.7, 120, 'rgba(255,190,90,.35)');
      c.globalCompositeOperation = 'lighter'; for (i = 0; i < 60; i++) glow(c, R() * w, h * (0.4 + R() * 0.55), 3 + R() * 5, 'rgba(220,255,140,.9)');
      for (i = 0; i < 8; i++) { var lx = w * (0.1 + i * 0.11), ly = h * (0.55 + Math.sin(i) * 0.04); glow(c, lx, ly, 26, 'rgba(255,170,80,.9)'); } c.globalCompositeOperation = 'source-over';
    },
    forge: function (c, w, h, R, v) {
      vgrad(c, w, h, [[0, '#02030a'], [1, '#0a0a20']]); stars(c, w, h, 400, R);
      glow(c, w * 0.3, h * 0.4, h * 0.7, 'rgba(120,80,255,.25)');
      var px = w * 0.28, py = h * 0.62, pr = h * 0.42, g = c.createRadialGradient(px - pr * 0.4, py - pr * 0.4, pr * 0.1, px, py, pr); g.addColorStop(0, '#ffb36a'); g.addColorStop(0.5, '#a0402a'); g.addColorStop(1, '#1a0606'); c.fillStyle = g; c.beginPath(); c.arc(px, py, pr, 0, 7); c.fill();
      c.strokeStyle = 'rgba(255,220,180,.5)'; c.lineWidth = 3; c.beginPath(); c.ellipse(px, py, pr * 1.6, pr * 0.28, -0.25, 0, 7); c.stroke();
      c.strokeStyle = '#9aa6c8'; c.lineWidth = 2; var sx = w * 0.72, sy = h * 0.4;
      for (var i = 0; i < 8; i++) { c.beginPath(); c.arc(sx, sy, 30 + i * 8, i * 0.6, i * 0.6 + 2.4); c.stroke(); }
      c.fillStyle = '#c8d2ee'; c.fillRect(sx - 160, sy - 4, 320, 8); c.fillRect(sx - 4, sy - 120, 8, 240);
      for (i = 0; i < 16; i++) glow(c, sx - 150 + i * 20, sy, 6, i % 2 ? 'rgba(111,214,255,1)' : 'rgba(255,200,120,1)');
    },
    ash: function (c, w, h, R, v) {
      vgrad(c, w, h, [[0, '#1a0606'], [0.5, '#6a1a0a'], [0.75, '#c2400f'], [1, '#100302']]);
      c.fillStyle = '#0e0404'; c.beginPath(); c.moveTo(w * 0.2, h); c.lineTo(w * 0.46, h * 0.36); c.lineTo(w * 0.56, h * 0.36); c.lineTo(w * 0.85, h); c.fill();
      glow(c, w * 0.51, h * 0.36, h * 0.35, 'rgba(255,120,30,.8)');
      c.strokeStyle = 'rgba(255,140,40,.9)'; c.lineWidth = 3; for (var i = 0; i < 5; i++) { c.beginPath(); c.moveTo(w * (0.48 + i * 0.01), h * 0.38); c.bezierCurveTo(w * (0.45 + R() * 0.1), h * 0.6, w * (0.4 + R() * 0.2), h * 0.8, w * (0.35 + R() * 0.3), h); c.stroke(); }
      ridge(c, w, h, h * 0.86, h * 0.08, 0.01, '#080202', R, 6);
      for (i = 0; i < 200; i++) { c.fillStyle = R() < 0.3 ? 'rgba(255,150,60,.8)' : 'rgba(80,70,70,.6)'; c.fillRect(R() * w, R() * h, 2, 2); }
      c.fillStyle = '#000'; c.fillRect(w * 0.7, h * 0.76, 6, 26); c.beginPath(); c.arc(w * 0.7 + 3, h * 0.75, 5, 0, 7); c.fill();
    },
    museum: function (c, w, h, R, v) {
      vgrad(c, w, h, [[0, '#06070c'], [1, '#12131c']]);
      for (var i = 0; i < 6; i++) { var x = w * (0.08 + i * 0.17); c.fillStyle = '#1c1e2a'; c.fillRect(x, h * 0.15, w * 0.05, h * 0.75); c.fillStyle = '#262838'; c.fillRect(x - 8, h * 0.13, w * 0.05 + 16, 14); }
      var cx = w * 0.5, cy = h * 0.62; var g = c.createLinearGradient(cx, 0, cx, cy); g.addColorStop(0, 'rgba(255,255,240,.0)'); g.addColorStop(1, 'rgba(255,255,240,.35)'); c.fillStyle = g; c.beginPath(); c.moveTo(cx - 20, 0); c.lineTo(cx + 20, 0); c.lineTo(cx + 120, cy + 10); c.lineTo(cx - 120, cy + 10); c.fill();
      c.fillStyle = '#2a2c3a'; c.fillRect(cx - 50, cy, 100, h - cy);
      glow(c, cx, cy - 22, 70, 'rgba(120,220,255,.8)'); c.fillStyle = '#9ff0ff'; c.beginPath(); c.moveTo(cx, cy - 50); c.lineTo(cx + 22, cy - 22); c.lineTo(cx, cy); c.lineTo(cx - 22, cy - 22); c.fill();
      c.strokeStyle = 'rgba(255,40,70,.85)'; c.lineWidth = 1.5; c.shadowColor = '#ff2846'; c.shadowBlur = 10; for (i = 0; i < 9; i++) { c.beginPath(); c.moveTo(0, h * (0.3 + R() * 0.6)); c.lineTo(w, h * (0.3 + R() * 0.6)); c.stroke(); } c.shadowBlur = 0;
    },
    cloud: function (c, w, h, R, v) {
      vgrad(c, w, h, [[0, '#7aa8ff'], [0.5, '#ffc6e0'], [1, '#fff0d8']]);
      glow(c, w * 0.75, h * 0.25, 160, 'rgba(255,255,230,.9)');
      for (var i = 0; i < 5; i++) { var tx = w * (0.15 + i * 0.18), ty = h * (0.3 + R() * 0.2), tw = 30 + R() * 30, th = 80 + R() * 120; c.fillStyle = 'rgba(70,80,140,.85)'; c.fillRect(tx - tw / 2, ty - th, tw, th); c.beginPath(); c.ellipse(tx, ty, tw * 1.4, 14, 0, 0, 7); c.fill(); for (var k = 0; k < 6; k++) { c.fillStyle = 'rgba(255,230,150,.9)'; c.fillRect(tx - tw / 2 + 5 + (k % 2) * (tw - 16), ty - th + 10 + k * 14, 6, 5); } }
      for (i = 0; i < 26; i++) { var x = R() * w, y = h * (0.6 + R() * 0.4), r = 40 + R() * 90; c.fillStyle = 'rgba(255,255,255,' + (0.6 + R() * 0.4) + ')'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    },
    rhythm: function (c, w, h, R, v) {
      vgrad(c, w, h, [[0, '#0a0018'], [1, '#1a0030']]); var cx = w / 2, cy = h * 0.5;
      c.globalCompositeOperation = 'lighter';
      for (var i = 14; i > 0; i--) { c.strokeStyle = 'hsla(' + (280 + i * 12) % 360 + ',100%,60%,' + (0.08 + i * 0.03) + ')'; c.lineWidth = 3; c.strokeRect(cx - i * w * 0.04, cy - i * h * 0.04, i * w * 0.08, i * h * 0.08); }
      for (i = 0; i < 64; i++) { var a = i / 64 * 6.283, len = 30 + R() * 110; c.strokeStyle = 'hsla(' + (i * 6) % 360 + ',100%,60%,.8)'; c.lineWidth = 4; c.beginPath(); c.moveTo(cx + Math.cos(a) * 90, cy + Math.sin(a) * 90); c.lineTo(cx + Math.cos(a) * (90 + len), cy + Math.sin(a) * (90 + len)); c.stroke(); }
      glow(c, cx, cy, 90, 'rgba(255,120,240,.9)'); c.globalCompositeOperation = 'source-over';
    },
    kart: function (c, w, h, R) { vgrad(c, w, h, [[0, '#5ac8ff'], [0.55, '#bfe9ff'], [0.56, '#3fbf5a'], [1, '#1f7a34']]); c.fillStyle = '#444'; c.beginPath(); c.moveTo(w * 0.42, h * 0.56); c.lineTo(w * 0.58, h * 0.56); c.lineTo(w * 1.1, h); c.lineTo(-w * 0.1, h); c.fill(); for (var i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#fff' : '#e33'; c.fillRect(w * (0.05 + i * 0.075), h * 0.9, w * 0.075, 12); } [['#ff4f6d', 0.4], ['#ffd36e', 0.6]].forEach(function (k) { c.fillStyle = k[0]; c.fillRect(w * k[1] - 30, h * 0.7, 60, 26); c.fillStyle = '#111'; c.fillRect(w * k[1] - 34, h * 0.78, 14, 12); c.fillRect(w * k[1] + 20, h * 0.78, 14, 12); }); },
    lighthouse: function (c, w, h, R) { vgrad(c, w, h, [[0, '#0b0f1c'], [0.6, '#1d2a3a'], [1, '#05080e']]); var g = c.createLinearGradient(w * 0.62, h * 0.3, 0, h * 0.2); g.addColorStop(0, 'rgba(255,240,190,.7)'); g.addColorStop(1, 'rgba(255,240,190,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(w * 0.62, h * 0.3); c.lineTo(0, h * 0.05); c.lineTo(0, h * 0.4); c.fill(); c.fillStyle = '#d8dde6'; c.beginPath(); c.moveTo(w * 0.6, h * 0.32); c.lineTo(w * 0.64, h * 0.32); c.lineTo(w * 0.66, h * 0.75); c.lineTo(w * 0.58, h * 0.75); c.fill(); glow(c, w * 0.62, h * 0.3, 40, 'rgba(255,240,190,1)'); ridge(c, w, h, h * 0.78, h * 0.06, 0.02, '#0a1018', R, 10); },
    zen: function (c, w, h, R) { vgrad(c, w, h, [[0, '#f3ead8'], [1, '#d8c8a8']]); c.strokeStyle = 'rgba(120,100,70,.35)'; c.lineWidth = 2; [[0.35, 0.55], [0.7, 0.7]].forEach(function (s) { for (var r = 30; r < 220; r += 14) { c.beginPath(); c.ellipse(w * s[0], h * s[1], r * 1.6, r * 0.6, 0, 0, 7); c.stroke(); } c.fillStyle = '#4a4a48'; c.beginPath(); c.ellipse(w * s[0], h * s[1], 34, 20, 0, 0, 7); c.fill(); }); for (var i = 0; i < 60; i++) { c.fillStyle = 'rgba(255,150,190,' + (0.5 + R() * 0.5) + ')'; c.beginPath(); c.ellipse(R() * w, R() * h * 0.5, 5, 3, R() * 3, 0, 7); c.fill(); } }
  };
  function paint(cv, item, variant) {
    var c = cv.getContext('2d'), w = cv.width, h = cv.height;
    if (item.world && OASIS.makeCard) {   // registered worlds reuse their live card art, cover-cropped
      var src = item._card || (item._card = OASIS.makeCard(item.world)), sw = src.width, sh2 = src.height, s = Math.max(w / sw, h / sh2) * (1 + (variant || 0) * 0.25);
      c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
      c.drawImage(src, (w - sw * s) / 2 + (variant || 0) * w * 0.12 * (variant % 2 ? 1 : -1), (h - sh2 * s) * (variant ? 0.3 : 0.45), sw * s, sh2 * s); return;
    }
    (ART[item.art] || ART.rhythm)(c, w, h, rngOf(hashStr(item.id) + (variant || 0) * 977), variant || 0);
  }
  function canvas(item, w, h, variant) { var cv = doc.createElement('canvas'); cv.width = w; cv.height = h; paint(cv, item, variant); return cv; }

  /* ---------------------------------------------------------------- catalogue */
  var IDEAS = [
    { id: 'skyfall-circuit', name: 'SKYFALL CIRCUIT', art: 'canyon', genre: 'Racing · Flight', tags: ['Wingsuits', 'Jet gliders', 'Multiplayer'], tagline: 'Thread glowing gates through a canyon at sunset at 400 km/h.', desc: 'An air-racing world of wingsuits and jet gliders. Carve through sandstone canyons, ride thermals, skim the river for a boost and fight for the racing line through rings of light. Build your own tracks and share ghosts with friends.', feats: ['Physics-based gliding and boost', 'Track editor with shareable ghosts', 'Weekly time-trial cups paying OC'], size: 3400, dl: 1280000, rating: 4.8 },
    { id: 'verdant-deep', name: 'VERDANT DEEP', art: 'reef', genre: 'Ocean · Exploration · Survival', tags: ['Underwater', 'Bioluminescent', 'Co-op'], tagline: 'Dive into a glowing ocean nobody has mapped.', desc: 'Build a submersible base, tame gentle giants and explore trenches lit only by living light. The deeper you go, the stranger it gets. Every dive changes the map.', feats: ['Seamless dives to 4 km deep', 'Base building on the sea floor', 'Creatures that remember you'], size: 5100, dl: 940000, rating: 4.7 },
    { id: 'chrono-bazaar', name: 'CHRONO BAZAAR', art: 'bazaar', genre: 'Mystery · Time loop', tags: ['Detective', 'Story', 'Single player'], tagline: 'One evening. One market. It keeps happening.', desc: 'A desert night market resets every sunset. Learn every merchant\'s routine, trade memories instead of coins and work out who stopped the great clock before the loop closes for good.', feats: ['A whole market that lives on a schedule', 'Choices that ripple through loops', 'Multiple endings'], size: 2200, dl: 610000, rating: 4.9 },
    { id: 'ironveil-arena', name: 'IRONVEIL ARENA', art: 'arena', genre: 'Action · Mechs · PvP', tags: ['Competitive', 'Customisation', 'Ranked'], tagline: 'Build a mech. Break the meta.', desc: 'Bolt together a war machine from hundreds of parts and take it into floodlit arenas. Every limb can be shot off. Every loss teaches you something.', feats: ['Part-by-part damage', '3v3 and free-for-all', 'Seasonal ranked ladders'], size: 6800, dl: 2100000, rating: 4.6 },
    { id: 'lantern-hollow', name: 'LANTERN HOLLOW', art: 'lantern', genre: 'Cozy · Life sim', tags: ['Farming', 'Crafting', 'Relaxing'], tagline: 'A village in the woods that glows at night.', desc: 'Move into a cottage at the edge of a firefly forest. Grow moon-flowers, cook for neighbours, fix the old lanterns and find out why the forest only sings after dark.', feats: ['Seasons and festivals', 'Friendships that grow over time', 'Decorate everything'], size: 1600, dl: 1750000, rating: 4.9 },
    { id: 'starforge', name: 'STARFORGE', art: 'forge', genre: 'Space · Builder · Trading', tags: ['Base building', 'Economy', 'Sandbox'], tagline: 'Build a station. Run a starport. Own the lane.', desc: 'Start with one docking ring above a ringed giant. Mine, refine, trade and expand into a starport that pilots from every OASIS world want to visit.', feats: ['Modular station building', 'Living trade routes', 'Visit friends\' stations'], size: 4300, dl: 820000, rating: 4.7 },
    { id: 'echoes-of-ash', name: 'ECHOES OF ASH', art: 'ash', genre: 'Survival · Stealth', tags: ['Volcanic', 'Hardcore', 'Story'], tagline: 'The mountain is awake. Get everyone out.', desc: 'Lead survivors down the slopes of an erupting volcano. Read the lava, time the ash storms and decide who you can save.', feats: ['Dynamic eruption that reshapes the map', 'Permadeath companions', 'No two escapes the same'], size: 3900, dl: 450000, rating: 4.5 },
    { id: 'midnight-museum', name: 'MIDNIGHT MUSEUM', art: 'museum', genre: 'Heist · Puzzle · Co-op', tags: ['Stealth', '4 players', 'Puzzles'], tagline: 'Four friends. One diamond. Zero alarms.', desc: 'Plan the perfect heist in a museum that rearranges its galleries every night. Split up, bend lasers, swap disguises and get out before the lights come on.', feats: ['Procedural museums', 'Proximity voice planning', 'Replays of every heist'], size: 2700, dl: 990000, rating: 4.8 },
    { id: 'cloudhaven', name: 'CLOUDHAVEN', art: 'cloud', genre: 'Social · Concerts · Hangout', tags: ['Live events', 'Friends', 'Creators'], tagline: 'Meet up above the clouds.', desc: 'A floating city for hanging out with friends from every world. Live concerts, rooftop cinemas, mini-games and apartments you can decorate with things you earned elsewhere in OASIS.', feats: ['Live events with thousands of players', 'Bring items from other worlds', 'Personal sky apartments'], size: 2900, dl: 3400000, rating: 4.6 },
    { id: 'rhythm-rift', name: 'RHYTHM RIFT', art: 'rhythm', genre: 'Music · Rhythm runner', tags: ['Music', 'Arcade', 'Leaderboards'], tagline: 'Run the beat. The level is the song.', desc: 'A tunnel that is built from the music you are hearing. Dodge, slide and strike on the beat. Import your own tracks and the rift rebuilds itself around them.', feats: ['Levels generated from any song', 'Global score chasing', 'Neon everything'], size: 1100, dl: 1560000, rating: 4.7 }
  ];
  var CREATORS = [
    { id: 'c-kart', name: 'PIXEL KART MAYHEM', art: 'kart', dev: '@tinybolt', genre: 'Racing · Party', tags: ['Creator world', 'Party'], tagline: 'Banana peels. Blue shells. Friendship ended.', desc: 'A chaotic party kart racer made with the OASIS world kit.', feats: ['8-player split screen', '12 tracks'], size: 380, dl: 54000, rating: 4.4 },
    { id: 'c-light', name: 'THE LAST LIGHTHOUSE', art: 'lighthouse', dev: '@mistwalker', genre: 'Horror · Story', tags: ['Creator world', 'Atmospheric'], tagline: 'Keep the light on. Whatever happens.', desc: 'A short, spooky story about a keeper, a storm and something in the water.', feats: ['45-minute story', 'Binaural sound'], size: 520, dl: 31000, rating: 4.6 },
    { id: 'c-zen', name: 'STILL GARDEN', art: 'zen', dev: '@koi_dev', genre: 'Relaxing · Creative', tags: ['Creator world', 'Calm'], tagline: 'Rake sand. Breathe. That\'s it.', desc: 'A tiny meditative garden. Rake patterns, place stones, watch the petals fall.', feats: ['Ambient soundscape', 'Share your gardens'], size: 120, dl: 88000, rating: 4.8 }
  ];
  function originals() {
    return OASIS.worlds.all().filter(function (w) { return w.id !== 'creator-worlds'; }).map(function (w, i) {
      return { id: 'w-' + w.id, world: w, name: w.name, genre: w.genre || '', tags: (w.genre || '').split(' · '), tagline: w.tagline, desc: w.tagline + (w.status === 'playable' ? ' Available now on this computer.' : ' In development inside OASIS right now.'), feats: w.features || [], dev: 'OPB · Oasis Brothers', size: w.id === 'neon-city' ? 46 : 1800 + i * 450, dl: w.status === 'playable' ? 4200000 : 0, rating: w.status === 'playable' ? 4.9 : 0, playable: w.status === 'playable' };
    });
  }
  function all() { return originals().concat(IDEAS, CREATORS); }
  function fmtN(n) { return n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : String(n); }
  function fmtSize(mb) { return mb >= 1000 ? (mb / 1000).toFixed(1) + ' GB' : mb + ' MB'; }
  function wish() { return st.get('store.wish', []); }

  /* ---------------------------------------------------------------- UI */
  var root, main, detail, tab = 'discover', heroI = 0, heroT = 0;
  var TABS = [['discover', 'Discover'], ['worlds', 'Worlds'], ['gear', 'Gear'], ['apps', 'Apps & tools'], ['themes', 'Themes'], ['creators', 'Creators'], ['library', 'My library']];
  sh.app('store', {
    title: 'O-Store', kind: 'full',
    build: function (body, el) {
      root = el;
      body.innerHTML = '<div class="os-top"><div class="os-logo">' + OASIS.metalIcon('', sh.glyph.store, '', '', 0).replace('<button', '<span').replace('</button>', '</span>').replace('<span class="o-tip"></span>', '') + '<b>O-Store</b></div>' +
        '<label class="os-search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input type="search" placeholder="Search worlds, apps and themes" data-q></label>' +
        '<div class="os-oc"><i></i><span data-oc></span></div><button class="o-x" data-close aria-label="Close O-Store">' + sh.glyph.x + '</button></div>' +
        '<nav class="os-tabs">' + TABS.filter(function (t) { return t[0] !== 'gear' || goods().length; }).map(function (t) { return '<button data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</nav>' +
        '<main class="os-main"></main><div class="os-detail"></div>';
      main = body.querySelector('.os-main'); detail = body.querySelector('.os-detail');
      body.addEventListener('click', onClick);
      body.querySelector('[data-q]').addEventListener('input', function (e) { if (e.target.value.trim()) search(e.target.value.trim()); else render(); });
      body.addEventListener('submit', function (e) { e.preventDefault(); publish(e.target); });
      OASIS.on('wallet', ocChip);
    },
    open: function (arg) { if (OASIS.stage) setTimeout(function () { if (sh.current() === 'store') OASIS.stage.paused = true; }, 400); ocChip(); if (arg && arg.item) showDetail(arg.item); else { tab = (arg && arg.tab) || tab; render(); } },
    close: function () { clearInterval(heroT); detail.classList.remove('open'); if (OASIS.stage) OASIS.stage.paused = false; }
  });

  /* ---------------------------------------------------------------- gear: things worlds sell, bought once with OASIS Credits */
  function goods() { return (OASIS.GOODS || []).filter(function (g) { return g && g.id && g.name && g.price > 0; }); }
  function good(id) { return goods().find(function (g) { return g.id === id; }); }
  function owns(g) { return OASIS.wallet.has(g.id); }
  function worldName(g) { var w = OASIS.worlds.get(g.world); return w ? w.name : 'OASIS'; }
  function oc(n) { return Math.round(n).toLocaleString('en-IN') + ' OC'; }
  function gearImg(g) { return g.art ? '<img src="' + esc(sh.base + g.art) + '" alt="" loading="lazy">' : ''; }
  function gearCard(g) {
    return '<button class="os-card" data-good="' + esc(g.id) + '"><div class="art">' + (owns(g) ? '<span class="os-chip play">Owned</span>' : '') + gearImg(g) + '</div><div class="meta"><b>' + esc(g.name) + '</b><small>' + esc(g.tag || g.group || '') + '</small><div class="line os-price">' + (owns(g) ? 'Yours in ' + esc(worldName(g)) : oc(g.price)) + '</div></div></button>';
  }
  function gearRows(list, strip) {        // one row for each world and group
    var by = {}, order = []; list.forEach(function (g) { var k = (g.group || 'Gear') + '|' + g.world; if (!by[k]) { by[k] = []; order.push(k); } by[k].push(g); });
    return order.map(function (k) { var L = by[k]; return '<section class="os-row"><div class="os-row-h"><h3>' + esc(L[0].group || 'Gear') + '</h3><small>For ' + esc(worldName(L[0])) + '</small>' + (strip ? '<button class="o-btn" data-tab="gear">See all</button>' : '') + '</div><div class="' + (strip ? 'os-strip' : 'os-grid') + '">' + L.map(gearCard).join('') + '</div></section>'; }).join('');
  }
  function gearHTML() { var g = goods(); return g.length ? '<p class="os-lead">Buy once with OASIS Credits and it is yours in that world for good. No real money.</p>' + gearRows(g) : '<div class="os-empty">Nothing here yet. Worlds put the things they sell on this shelf.</div>'; }
  function gearCta(g) {
    var bal = OASIS.wallet.balance(), short = g.price - bal, w = OASIS.worlds.get(g.world), play = w && w.status === 'playable';
    if (owns(g)) return (play ? '<button class="os-install" data-use="' + esc(g.id) + '">Play ' + esc(worldName(g)) + '</button>' : '') + '<small>Owned</small>';
    if (short > 0) return '<button class="os-install soon" disabled>' + oc(g.price) + '</button><small>' + oc(short) + ' to go. Play any world to earn more.</small>' + (play ? '<button class="o-btn" data-play="' + esc(g.world) + '">Play ' + esc(worldName(g)) + '</button>' : '');
    return '<button class="os-install" data-buy="' + esc(g.id) + '">Buy for ' + oc(g.price) + '</button><small>You have ' + oc(bal) + '</small>';
  }
  function showGood(g) {
    if (!g) return; var st8 = g.stats || {}, keys = Object.keys(st8);
    detail.innerHTML = '<div class="os-banner">' + gearImg(g) + '<button class="o-btn os-back" data-back>‹ Back</button></div>' +
      '<div class="os-dhead os-ghead"><div><h1>' + esc(g.name) + '</h1><div class="by">' + esc(g.tag || '') + '</div><div class="tags"><span>' + esc(g.group || 'Gear') + '</span><span>' + esc(worldName(g)) + '</span></div></div><div class="os-cta">' + gearCta(g) + '</div></div>' +
      '<div class="os-dbody"><div><h3>About</h3><p>' + esc(g.desc || '') + '</p>' + (g.moves && g.moves.length ? '<h3>What it can do</h3><ul class="os-feat">' + g.moves.map(function (m) { return '<li>' + esc(typeof m === 'string' ? m : (m.name || '') + (m.desc ? ': ' + m.desc : '')) + '</li>'; }).join('') + '</ul>' : '') + '</div>' +
      '<div>' + (keys.length ? '<h3>At a glance</h3><div class="os-gstats">' + keys.map(function (k) { return '<div><span>' + esc(k.charAt(0).toUpperCase() + k.slice(1)) + '</span><i style="--w:' + Math.max(0, Math.min(10, +st8[k] || 0)) * 10 + '%"></i></div>'; }).join('') + '</div>' : '') +
      '<p class="os-note">Paid once with OASIS Credits, which you earn by playing. They have no cash value.</p></div></div>' +
      (goods().length > 1 ? '<div style="max-width:1180px;margin:0 auto;padding:0 30px 60px">' + '<section class="os-row"><div class="os-row-h"><h3>More like this</h3></div><div class="os-strip">' + goods().filter(function (x) { return x.id !== g.id && x.group === g.group; }).slice(0, 8).map(gearCard).join('') + '</div></section></div>' : '');
    detail.dataset.id = g.id; detail.classList.add('open'); detail.scrollTop = 0;
  }
  function buy(b) {
    var g = good(b.dataset.buy); if (!g || owns(g)) return;
    if (!b.dataset.sure) {                // a second press, so a stray click never spends anything
      b.dataset.sure = 1; b.textContent = 'Press again to pay ' + oc(g.price); sh.sfx.tick(); setTimeout(function () { if (b.isConnected && b.dataset.sure) { delete b.dataset.sure; b.textContent = 'Buy for ' + oc(g.price); } }, 4000); return;
    }
    if (!OASIS.wallet.spend(g.price, (g.kind || 'Fighter') + ': ' + g.name, g.world, g.id)) { sh.toast('That did not go through. You have ' + oc(OASIS.wallet.balance()) + '.'); showGood(g); return; }
    sh.sfx.chime(); sh.toast('<b>' + esc(g.name) + '</b> is yours'); var top = main.scrollTop; showGood(g); render(); main.scrollTop = top;
  }
  function launch(w) { sh.close(); if (OASIS.ui && OASIS.ui.launch) { if (OASIS.ui.reveal) OASIS.ui.reveal(w); OASIS.ui.launch(w); } else location.href = sh.base + w.entry; }

  function ocChip() { var e = root && root.querySelector('[data-oc]'); if (e && OASIS.wallet) e.textContent = Math.round(OASIS.wallet.balance()).toLocaleString('en-IN') + ' OC'; }
  function card(it) {
    var chip = it.playable ? '<span class="os-chip play">Available now</span>' : it.world ? '<span class="os-chip">In development</span>' : it.dev && it.dev[0] === '@' ? '<span class="os-chip">Creator</span>' : '<span class="os-chip">Coming soon</span>';
    return '<button class="os-card" data-item="' + it.id + '"><div class="art" data-art="' + it.id + '">' + chip + '</div><div class="meta"><b>' + esc(it.name) + '</b><small>' + esc(it.genre) + '</small><div class="line">' + (it.rating ? '<span class="os-star">★</span>' + it.rating.toFixed(1) : '<span class="o-muted">New</span>') + '<span>·</span><span>' + fmtSize(it.size) + '</span>' + (it.dl ? '<span>·</span><span>' + fmtN(it.dl) + ' downloads</span>' : '') + '</div></div></button>';
  }
  function fillArt(scope) { Array.prototype.forEach.call(scope.querySelectorAll('[data-art]'), function (a) { var it = find(a.dataset.art); if (it && !a.querySelector('canvas')) a.insertBefore(canvas(it, 480, 300, 0), a.firstChild); }); }
  function find(id) { return all().find(function (x) { return x.id === id; }); }
  function row(title, sub, items, more) { return '<section class="os-row"><div class="os-row-h"><h3>' + title + '</h3><small>' + (sub || '') + '</small>' + (more ? '<button class="o-btn" data-tab="' + more + '">See all</button>' : '') + '</div><div class="os-strip">' + items.map(card).join('') + '</div></section>'; }
  function grid(title, sub, items) { return '<section class="os-row"><div class="os-row-h"><h3>' + title + '</h3><small>' + (sub || '') + '</small></div><div class="os-grid">' + items.map(card).join('') + '</div></section>'; }
  function appTile(t, act, label) { return '<button class="os-app" data-app-open="' + act + '">' + OASIS.metalIcon('', t.glyph, '', '', Math.random() * 3).replace('<button', '<span').replace('</button>', '</span>').replace('<span class="o-tip"></span>', '') + '<div><b>' + esc(t.name) + '</b><small>' + (t.sub || 'Built into OASIS') + '</small></div><span class="o-btn act">' + (label || 'Open') + '</span></button>'; }
  function render() {
    clearInterval(heroT);
    Array.prototype.forEach.call(root.querySelectorAll('[data-tab]'), function (b) { b.classList.toggle('on', b.dataset.tab === tab && b.parentNode.classList.contains('os-tabs')); });
    var o = originals(), h = '';
    if (tab === 'discover') {
      var heroes = o.filter(function (x) { return x.playable; }).concat([IDEAS[0], IDEAS[8], IDEAS[4], IDEAS[2]]);
      h = '<div class="os-hero">' + heroes.map(function (it, i) { return '<div class="os-slide' + (i ? '' : ' on') + '" data-item="' + it.id + '" data-hero="' + i + '"><div class="txt"><div class="kick">' + (it.playable ? 'OASIS Original · Available now' : it.world ? 'OASIS Original · In development' : 'Coming to OASIS') + '</div><h2>' + esc(it.name) + '</h2><p>' + esc(it.tagline) + '</p><span class="o-btn ' + (it.playable ? 'pri' : '') + ' big">' + (it.playable ? 'Play' : 'View details') + '</span></div></div>'; }).join('') +
        '<div class="os-dots">' + heroes.map(function (x, i) { return '<button data-dot="' + i + '" class="' + (i ? '' : 'on') + '"><i></i></button>'; }).join('') + '</div></div>' +
        row('OASIS Originals', 'Made by OPB', o, 'worlds') + gearRows(goods(), true) + row('Coming to OASIS', 'Worlds we are dreaming up', IDEAS, 'worlds') + row('Made by creators', 'Built with the OASIS world kit', CREATORS, 'creators') +
        '<section class="os-row"><div class="os-row-h"><h3>Built-in apps</h3><small>Also in the toolbox (Alt + T)</small><button class="o-btn" data-tab="apps">See all</button></div><div class="os-grid">' + (OASIS.TOOLS || []).slice(0, 6).map(function (t) { return appTile(t, 'tool:' + t.id); }).join('') + '</div></section>';
    } else if (tab === 'worlds') h = grid('OASIS Originals', '', o) + grid('Coming to OASIS', 'Not built yet. Wishlist them to hear first.', IDEAS) + grid('Creator worlds', 'Preview listings', CREATORS);
    else if (tab === 'gear') h = gearHTML();
    else if (tab === 'apps') h = '<section class="os-row"><div class="os-row-h"><h3>Apps & tools</h3><small>Installed with OASIS</small></div><div class="os-grid">' +
        [{ name: 'Calendar', glyph: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>', sub: 'Events, reminders, moon phases' }].map(function (t) { return appTile(t, 'calendar'); }).join('') +
        appTile({ name: 'Personalise', glyph: sh.glyph.personalise, sub: 'Sky, Möbius, icons, colours' }, 'personalise') + appTile({ name: 'O-Account', glyph: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.2-4 4-5.5 7.5-5.5s6.3 1.5 7.5 5.5"/></svg>', sub: 'Profiles, PIN lock, switching' }, 'account') +
        (OASIS.TOOLS || []).map(function (t) { return appTile(t, 'tool:' + t.id); }).join('') + '</div></section>';
    else if (tab === 'themes') {
      var walls = OASIS.WALLPAPERS || [];
      h = '<section class="os-row"><div class="os-row-h"><h3>Skies & wallpapers</h3><small>Unlock with OASIS Credits (sandbox, no real money)</small></div><div class="os-grid">' +
        walls.map(function (w) { var own = !w.price || OASIS.wallet.has('wall:' + w.id); return appTile({ name: w.name, glyph: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M3.5 15l5-4 4 3 3-2 5 4"/></svg>', sub: own ? 'Owned' : w.price + ' OC' }, 'wall:' + w.id, own ? 'Apply' : 'Unlock'); }).join('') +
        appTile({ name: 'Living sky', glyph: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2"/></svg>', sub: 'Free · sunrise, day, sunset, night' }, 'sky', 'Apply') + '</div></section>' +
        '<section class="os-row"><div class="os-row-h"><h3>Icon metals & ribbon colours</h3><small>Free · open Personalise</small></div><div class="os-grid">' + ['silver', 'gold', 'black', 'rose', 'holo'].map(function (m) { return '<span class="o-metal-scope" data-metal="' + m + '" style="display:block">' + appTile({ name: { silver: 'Silver', gold: 'Gold', black: 'Black chrome', rose: 'Rose', holo: 'Prism' }[m] + ' icons', glyph: sh.glyph.tools, sub: 'Tray metal' }, 'metal:' + m, 'Apply') + '</span>'; }).join('') + '</div></section>';
    } else if (tab === 'creators') h = creatorsHTML();
    else if (tab === 'library') h = libraryHTML();
    main.innerHTML = h; main.scrollTop = 0; fillArt(main);
    Array.prototype.forEach.call(main.querySelectorAll('.os-slide'), function (s) { var it = find(s.dataset.item); s.insertBefore(canvas(it, 1600, 700, 1), s.firstChild); });
    if (tab === 'discover') heroT = setInterval(function () { hero(heroI + 1); }, 7000);
  }
  function hero(i) {
    var sl = main.querySelectorAll('.os-slide'), dots = main.querySelectorAll('[data-dot]'); if (!sl.length) return;
    heroI = (i + sl.length) % sl.length;
    Array.prototype.forEach.call(sl, function (s, k) { s.classList.toggle('on', k === heroI); });
    Array.prototype.forEach.call(dots, function (d, k) { d.classList.remove('on'); if (k === heroI) { void d.offsetWidth; d.classList.add('on'); } });
  }
  function search(q) {
    clearInterval(heroT); q = q.toLowerCase();
    var res = all().filter(function (it) { return (it.name + ' ' + it.genre + ' ' + (it.tags || []).join(' ') + ' ' + it.tagline).toLowerCase().indexOf(q) >= 0; });
    var tools = (OASIS.TOOLS || []).filter(function (t) { return t.name.toLowerCase().indexOf(q) >= 0; });
    var gear = goods().filter(function (g) { return (g.name + ' ' + (g.tag || '') + ' ' + (g.group || '') + ' ' + worldName(g)).toLowerCase().indexOf(q) >= 0; });
    main.innerHTML = gearRows(gear) + (res.length ? grid('Results for "' + esc(q) + '"', res.length + ' found', res) : '') + (tools.length ? '<section class="os-row"><div class="os-row-h"><h3>Apps</h3></div><div class="os-grid">' + tools.map(function (t) { return appTile(t, 'tool:' + t.id); }).join('') + '</div></section>' : '') + (!res.length && !tools.length && !gear.length ? '<div class="os-empty">Nothing matches "' + esc(q) + '" yet. Maybe you should build it? <button class="o-btn" data-tab="creators">Publish a world</button></div>' : '');
    fillArt(main);
  }
  function creatorsHTML() {
    return '<section class="os-row"><div class="os-row-h"><h3>Publish your world</h3><small>Anyone can build for OASIS</small></div><div class="os-pub"><form class="o-card" data-pub>' +
      '<label>World name<input class="o-in" name="name" maxlength="32" required placeholder="e.g. MOONLIGHT DERBY"></label>' +
      '<label>Genre<select class="o-sel" name="genre"><option>Adventure</option><option>Racing</option><option>Puzzle</option><option>Social</option><option>Survival</option><option>Strategy</option><option>Music</option><option>Relaxing</option><option>Horror</option></select></label>' +
      '<label>Tagline<input class="o-in" name="tagline" maxlength="80" placeholder="One line that sells it"></label>' +
      '<label>Description<textarea class="o-ta" name="desc" rows="4" maxlength="600" placeholder="What do players do?"></textarea></label>' +
      '<label>Cover style<select class="o-sel" name="art">' + Object.keys(ART).map(function (a) { return '<option value="' + a + '">' + a + '</option>'; }).join('') + '</select></label>' +
      '<label>Listing fee<select class="o-sel" name="fee"><option>Free during the OASIS beta</option><option disabled>$1 minimum (after launch)</option></select></label>' +
      '<label style="flex-direction:row;align-items:center;gap:10px"><input type="checkbox" name="own" required> I made this world and own the rights to everything in it</label>' +
      '<button class="o-btn pri big" type="submit">Save draft listing</button><p class="os-note">Drafts are saved on this computer only. No payment is taken: listing will cost a $1 minimum once the OASIS network launches, and it is free for now.</p></form>' +
      '<div><ol class="os-steps"><li>Copy <code>worlds/_template</code> to <code>worlds/your-world</code>.</li><li>Fill in <code>world.js</code>: name, tagline, colours and the page to open.</li><li>Build the world with the OASIS kit (<code>os/kit/kit.js</code>): movement, HUD, saves, OC rewards and the pause menu are ready to use.</li><li>Add one <code>&lt;script&gt;</code> line to <code>OASIS.html</code>. It appears on the Möbius dock and in the O-Store automatically.</li><li>Save a draft listing here. When the OASIS network launches, publish it for everyone.</li></ol></div></div></section>';
  }
  function libraryHTML() {
    var o = originals().filter(function (x) { return x.playable; }), w = wish().map(find).filter(Boolean), d = st.get('store.drafts', []);
    return grid('Installed worlds', 'Ready to play', o) + gearRows(goods().filter(owns)) + (w.length ? grid('Wishlist', 'You\'ll hear first when these launch', w) : '<section class="os-row"><div class="os-row-h"><h3>Wishlist</h3></div><div class="os-empty">Nothing wishlisted yet. Choose Install on a coming-soon world to add it.</div></section>') +
      '<section class="os-row"><div class="os-row-h"><h3>Your drafts</h3><small>On this computer</small></div>' + (d.length ? '<div class="os-grid">' + d.map(card).join('') + '</div>' : '<div class="os-empty">No drafts. <button class="o-btn" data-tab="creators">Publish a world</button></div>') + '</section>';
  }
  function publish(f) {
    if (!f.dataset.pub && f.dataset.pub !== '') return;
    var d = st.get('store.drafts', []), it = { id: 'd-' + Date.now(), name: f.name.value.trim().toUpperCase().slice(0, 32), genre: f.genre.value, tags: ['Draft'], tagline: f.tagline.value.trim() || 'A new OASIS world', desc: f.desc.value.trim() || '', feats: [], art: f.art.value, dev: '@' + (OASIS.account ? OASIS.account.current().handle || 'you' : 'you'), size: 0, dl: 0, rating: 0, draft: true };
    if (!it.name) return;
    d.unshift(it); st.set('store.drafts', d); sh.sfx.ok(); sh.toast('Draft saved · <b>' + esc(it.name) + '</b> is in My library'); tab = 'library'; render();
  }
  var _find = find; find = function (id) { return _find(id) || st.get('store.drafts', []).find(function (x) { return x.id === id; }); };

  function showDetail(it) {
    if (typeof it === 'string') it = find(it); if (!it) return;
    var wished = wish().indexOf(it.id) >= 0, isCreator = it.dev && it.dev[0] === '@';
    var pct = [0.72, 0.18, 0.06, 0.03, 0.01];
    detail.innerHTML = '<div class="os-banner"><button class="o-btn os-back" data-back>‹ Back</button></div>' +
      '<div class="os-dhead"><div class="os-icon"></div><div><h1>' + esc(it.name) + '</h1><div class="by">' + esc(it.dev || 'OPB · Oasis Brothers') + '</div><div class="tags">' + [it.genre].concat(it.tags || []).filter(Boolean).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div></div>' +
      '<div class="os-cta">' + (it.playable ? '<button class="os-install" data-play="' + it.world.id + '">Play</button>' : it.draft ? '<button class="os-install soon" disabled>Draft</button>' : '<button class="os-install" data-install>Install<i class="bar"></i></button>') +
      '<button class="o-btn" data-wish>' + (wished ? 'On your wishlist' : 'Add to wishlist') + '</button></div></div>' +
      '<div class="os-stats"><div><b>' + (it.rating ? it.rating.toFixed(1) : 'New') + '</b>Rating</div><div><b>' + (it.dl ? fmtN(it.dl) : '0') + '</b>Downloads</div><div><b>' + (it.size ? fmtSize(it.size) : '-') + '</b>Storage needed</div><div><b>' + (it.playable ? 'Out now' : 'Soon') + '</b>Release</div><div><b>' + (isCreator ? '$1+' : 'Free') + '</b>' + (isCreator ? 'Free in beta' : 'Price') + '</div><div><b>' + (/Horror|Survival|PvP/.test(it.genre) ? '16+' : '7+') + '</b>Age rating</div></div>' +
      '<div class="os-dbody"><div><div class="os-shots"></div><h3>About this world</h3><p>' + esc(it.desc || it.tagline) + '</p>' + (it.feats && it.feats.length ? '<ul class="os-feat">' + it.feats.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>' : '') + '</div>' +
      '<div><h3>Ratings</h3><div class="os-rate"><div class="big">' + (it.rating ? it.rating.toFixed(1) : '-') + '</div><div class="bars">' + [5, 4, 3, 2, 1].map(function (n, i) { return '<div><span>' + n + '</span><i style="--w:' + (it.rating ? pct[i] * 100 : 0) + '%"></i></div>'; }).join('') + '</div></div>' +
      '<h3>Information</h3><div class="os-info"><div>Developer<b>' + esc(it.dev || 'OPB · Oasis Brothers') + '</b></div><div>Category<b>' + esc(it.genre) + '</b></div><div>Size<b>' + (it.size ? fmtSize(it.size) : '-') + '</b></div><div>Downloads<b>' + (it.dl ? it.dl.toLocaleString('en-IN') : '0') + '</b></div><div>Currency<b>OASIS Credits</b></div><div>Version<b>' + (it.playable ? OASIS.version : 'pre-release') + '</b></div></div>' +
      (it.playable ? '' : '<p class="os-note">This world is not released yet. Download counts, ratings and sizes for unreleased worlds are preview figures until the OASIS network launches.</p>') + '</div></div>' +
      '<div style="max-width:1180px;margin:0 auto;padding:0 30px 60px">' + row('You might also like', '', all().filter(function (x) { return x.id !== it.id; }).sort(function () { return Math.random() - 0.5; }).slice(0, 6)) + '</div>';
    detail.querySelector('.os-banner').insertBefore(canvas(it, 1800, 760, 0), detail.querySelector('.os-back'));
    detail.querySelector('.os-icon').appendChild(canvas(it, 256, 256, 2));
    var shots = detail.querySelector('.os-shots'); [1, 2, 3].forEach(function (v) { shots.appendChild(canvas(it, 960, 540, v)); });
    fillArt(detail); detail.dataset.id = it.id; detail.classList.add('open'); detail.scrollTop = 0; sh.sfx.tap();
  }
  function onClick(e) {
    var t;
    if (e.target.closest('[data-close]')) { sh.close(); return; }
    if ((t = e.target.closest('[data-dot]'))) { e.stopPropagation(); clearInterval(heroT); hero(+t.dataset.dot); heroT = setInterval(function () { hero(heroI + 1); }, 7000); return; }
    if ((t = e.target.closest('[data-tab]'))) { tab = t.dataset.tab; detail.classList.remove('open'); root.querySelector('[data-q]').value = ''; render(); sh.sfx.tick(); return; }
    if (e.target.closest('[data-back]')) { detail.classList.remove('open'); return; }
    if ((t = e.target.closest('[data-play]'))) { launch(OASIS.worlds.get(t.dataset.play)); return; }
    if ((t = e.target.closest('[data-buy]'))) { buy(t); return; }
    if ((t = e.target.closest('[data-use]'))) { var gu = good(t.dataset.use); try { sessionStorage.setItem('oasis.use', JSON.stringify({ id: gu.id, world: gu.world, at: Date.now() })); } catch (x) {} launch(OASIS.worlds.get(gu.world)); return; }
    if ((t = e.target.closest('[data-good]'))) { showGood(good(t.dataset.good)); sh.sfx.tap(); return; }
    if ((t = e.target.closest('[data-install]'))) { install(t); return; }
    if ((t = e.target.closest('[data-wish]'))) { toggleWish(detail.dataset.id, t); return; }
    if ((t = e.target.closest('[data-app-open]'))) { appOpen(t.dataset.appOpen); return; }
    if ((t = e.target.closest('[data-item]'))) { var it = find(t.dataset.item); if (it && it.playable && t.classList.contains('os-slide') && e.target.closest('.o-btn')) { var w2 = it.world; sh.close(); OASIS.ui.reveal(w2); OASIS.ui.launch(w2); return; } showDetail(it); }
  }
  function install(b) {
    if (b.dataset.busy) return; b.dataset.busy = 1; var bar = b.querySelector('.bar'), k = 0;
    b.firstChild.textContent = 'Connecting…'; sh.sfx.tap();
    var iv = setInterval(function () {
      k += 0.06; bar.style.width = Math.min(100, k * 100) + '%';
      if (k >= 0.6) {
        clearInterval(iv); b.classList.add('soon'); b.firstChild.textContent = 'Coming soon'; bar.style.width = 0; sh.sfx.chime();
        var id = detail.dataset.id, wl = wish(); if (wl.indexOf(id) < 0) { wl.push(id); st.set('store.wish', wl); }
        var wb = detail.querySelector('[data-wish]'); if (wb) wb.textContent = 'On your wishlist';
        sh.toast('<b>' + esc(find(id).name) + '</b> isn\'t out yet. It\'s on your wishlist and you\'ll hear first.', { life: 5 });
      }
    }, 60);
  }
  function toggleWish(id, b) { var wl = wish(), i = wl.indexOf(id); if (i >= 0) wl.splice(i, 1); else wl.push(id); st.set('store.wish', wl); b.textContent = i >= 0 ? 'Add to wishlist' : 'On your wishlist'; sh.sfx.tick(); }
  function appOpen(a) {
    if (a.indexOf('tool:') === 0) { sh.close(true); sh.open('tools', a.slice(5)); return; }
    if (a === 'calendar' || a === 'personalise') { sh.close(true); sh.open(a); return; }
    if (a === 'account') { sh.close(); if (OASIS.accountUI) OASIS.accountUI.open(); return; }
    if (a === 'sky') { OASIS.settings.set('skyMode', 'auto'); sh.toast('Living sky on'); return; }
    if (a.indexOf('metal:') === 0) { OASIS.settings.set('trayMetal', a.slice(6)); sh.toast('Icons now <b>' + a.slice(6) + '</b>'); sh.sfx.ok(); return; }
    if (a.indexOf('wall:') === 0) {
      var w = OASIS.WALLPAPERS.find(function (x) { return x.id === a.slice(5); });
      if (w.price && !OASIS.wallet.has('wall:' + w.id)) { if (!OASIS.wallet.spend(w.price, 'Wallpaper: ' + w.name, 'oasis', 'wall:' + w.id)) { sh.toast('Not enough OC for <b>' + esc(w.name) + '</b> (' + w.price + ' OC). Earn more in worlds.'); return; } sh.sfx.chime(); }
      OASIS.settings.set('wallpaper', w.id); OASIS.settings.set('skyMode', 'off'); sh.toast('Wallpaper: <b>' + esc(w.name) + '</b>'); render();
    }
  }
  OASIS.store_ = { paint: paint, ideas: IDEAS };
})(window.OASIS);
