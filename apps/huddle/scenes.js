/* =====================================================================================
   HUDDLE SCENES · the eight theme backgrounds, painted in code (original art, no downloads)
   Each scene = paint(ctx, w, h) for the still picture (drawn ONCE per resize into a cached
   canvas) + a small particle layer (embers, rain, leaves, snow, petals, sand, stars). Kept light on
   purpose: <= 90 particles, capped resolution, pauses when the window is hidden.
   The art only shows around the panels; content always sits on solid surfaces.
   ===================================================================================== */
(function (global) {
  'use strict';
  var H = global.HUDDLE = global.HUDDLE || {};

  function rng(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
  function lin(ctx, x0, y0, x1, y1, stops) { var g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); return g; }
  function rad(ctx, x, y, r, stops) { var g = ctx.createRadialGradient(x, y, 0, x, y, r); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); return g; }
  function blob(ctx, x, y, r, c) { ctx.fillStyle = rad(ctx, x, y, r, [[0, c], [1, 'rgba(0,0,0,0)']]); ctx.fillRect(x - r, y - r, r * 2, r * 2); }
  function hills(ctx, w, h, base, amp, freq, seed, fill) {
    var r = rng(seed), ph = r() * 6, ph2 = r() * 6;
    ctx.beginPath(); ctx.moveTo(0, h);
    for (var x = 0; x <= w + 10; x += 10) ctx.lineTo(x, base - Math.sin(x / w * freq + ph) * amp - Math.sin(x / w * freq * 2.7 + ph2) * amp * 0.35);
    ctx.lineTo(w, h); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  }
  function cloud(ctx, x, y, s, c) {
    ctx.fillStyle = c;
    [[0, 0, 1], [-.9, .25, .7], [.95, .2, .75], [-.35, -.35, .75], [.45, -.3, .7]].forEach(function (p) { ctx.beginPath(); ctx.ellipse(x + p[0] * s, y + p[1] * s, p[2] * s * 1.05, p[2] * s * 0.72, 0, 0, 7); ctx.fill(); });
  }
  function tree(ctx, x, base, s, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x, base - s * 2.4); ctx.lineTo(x + s * .7, base - s * .2); ctx.lineTo(x - s * .7, base - s * .2); ctx.closePath(); ctx.fill(); ctx.fillRect(x - s * .08, base - s * .25, s * .16, s * .3); }
  function roundTree(ctx, x, base, s, c, trunk) { ctx.fillStyle = trunk; ctx.fillRect(x - s * .08, base - s * 1.2, s * .16, s * 1.2); ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, base - s * 1.55, s * .75, s * .6, 0, 0, 7); ctx.fill(); }

  /* ------------------------------------------------------------------ the scenes */
  var S = {};

  S.hearth = {
    name: 'Hearth', note: 'Lamplight on a quiet evening',
    paint: function (ctx, w, h) {
      ctx.fillStyle = lin(ctx, 0, 0, 0, h, [[0, '#1c1513'], [.6, '#2a1d18'], [1, '#3a2419']]); ctx.fillRect(0, 0, w, h);
      blob(ctx, w * .16, h * 1.02, Math.max(w, h) * .62, 'rgba(255,140,66,.34)');      // the fire, out of sight below
      blob(ctx, w * .9, h * .12, Math.max(w, h) * .42, 'rgba(255,196,128,.17)');       // a lamp in the corner
      blob(ctx, w * .6, h * .7, Math.max(w, h) * .3, 'rgba(150,64,44,.2)');
      var r = rng(17); for (var i = 0; i < 16; i++) { var s = h * (.02 + r() * .05); blob(ctx, r() * w, h * (.1 + r() * .8), s, 'rgba(255,205,150,' + (.05 + r() * .09) + ')'); }   // out-of-focus lights
      ctx.globalAlpha = .035; for (i = 0; i < 1400; i++) { ctx.fillStyle = r() < .5 ? '#fff' : '#000'; ctx.fillRect(r() * w, r() * h, 1.5, 1.5); } ctx.globalAlpha = 1;   // a little grain, so the glow never bands
    },
    particles: { n: 22, make: function (r, w, h) { return { x: r() * w, y: r() * h, s: .8 + r() * 1.5, v: 7 + r() * 13, p: r() * 6 }; },
      step: function (p, dt, w, h, r, t) { p.y -= p.v * dt; p.x += Math.sin(t * .5 + p.p) * 7 * dt; if (p.y < -4) { p.y = h + 4; p.x = r() * w; } },
      draw: function (ctx, p, t) { ctx.globalAlpha = .22 + .4 * Math.abs(Math.sin(t * .7 + p.p)); ctx.fillStyle = '#ffc78a'; ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 7); ctx.fill(); } }
  };

  S.summer = {
    name: 'Summer', note: 'Warm sun, calm sea',
    paint: function (ctx, w, h) {
      ctx.fillStyle = lin(ctx, 0, 0, 0, h, [[0, '#7cc8ef'], [.55, '#bfe6f5'], [.62, '#fde7c4'], [.64, '#6cc1d6'], [1, '#2f8fb0']]); ctx.fillRect(0, 0, w, h);
      blob(ctx, w * .8, h * .2, h * .55, 'rgba(255,236,170,.55)');
      ctx.fillStyle = '#fff6d6'; ctx.beginPath(); ctx.arc(w * .8, h * .2, h * .07, 0, 7); ctx.fill();
      var r = rng(4); for (var i = 0; i < 5; i++) cloud(ctx, r() * w, h * (.12 + r() * .3), h * (.04 + r() * .04), 'rgba(255,255,255,.75)');
      hills(ctx, w, h, h * .66, h * .03, 3, 11, '#e9d3a3');                 // beach
      ctx.fillStyle = lin(ctx, 0, h * .64, 0, h, [[0, 'rgba(255,255,255,.0)'], [1, 'rgba(10,60,90,.25)']]); ctx.fillRect(0, h * .64, w, h);
      hills(ctx, w, h, h * .8, h * .02, 2, 12, '#f3dfb3');
    },
    particles: { n: 26, make: function (r, w, h) { return { x: r() * w, y: h * (.64 + r() * .3), s: 1 + r() * 2.5, p: r() * 6, v: .6 + r() }; },
      draw: function (ctx, p, t) { var a = Math.max(0, Math.sin(t * p.v + p.p)); ctx.globalAlpha = a * .8; ctx.fillStyle = '#fffbe6'; ctx.fillRect(p.x - p.s * 3, p.y, p.s * 6, 1.4); } }
  };

  S.monsoon = {
    name: 'Monsoon', note: 'Soft rain, misty hills',
    paint: function (ctx, w, h) {
      ctx.fillStyle = lin(ctx, 0, 0, 0, h, [[0, '#334453'], [.6, '#56707f'], [1, '#1f2d37']]); ctx.fillRect(0, 0, w, h);
      var r = rng(9); for (var i = 0; i < 6; i++) cloud(ctx, r() * w, h * (.08 + r() * .18), h * (.06 + r() * .05), 'rgba(40,55,66,.55)');
      hills(ctx, w, h, h * .62, h * .08, 2.2, 3, 'rgba(70,96,104,.85)');
      blob(ctx, w * .5, h * .6, w * .6, 'rgba(200,225,230,.12)');          // mist
      hills(ctx, w, h, h * .74, h * .06, 3.1, 4, '#2c4a46');
      hills(ctx, w, h, h * .86, h * .04, 4, 5, '#1d3431');
      ctx.fillStyle = 'rgba(160,200,210,.16)'; ctx.fillRect(0, h * .93, w, h * .07);
    },
    particles: { n: 90, make: function (r, w, h) { return { x: r() * w, y: r() * h, l: 10 + r() * 16, v: 420 + r() * 260, a: .14 + r() * .18 }; },
      step: function (p, dt, w, h, r) { p.y += p.v * dt; p.x -= p.v * dt * .18; if (p.y > h) { p.y = -20; p.x = r() * (w + 100); } },
      draw: function (ctx, p) { ctx.globalAlpha = p.a; ctx.strokeStyle = '#d8eef4'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.l * .18, p.y + p.l); ctx.stroke(); } }
  };

  S.autumn = {
    name: 'Autumn', note: 'Golden hour, drifting leaves',
    paint: function (ctx, w, h) {
      ctx.fillStyle = lin(ctx, 0, 0, 0, h, [[0, '#f6cf94'], [.5, '#eea56b'], [1, '#8a4630']]); ctx.fillRect(0, 0, w, h);
      blob(ctx, w * .25, h * .55, h * .5, 'rgba(255,220,150,.5)');
      hills(ctx, w, h, h * .66, h * .06, 2.4, 21, '#c2703f');
      var r = rng(8), cols = ['#a63d1d', '#c2562a', '#d98a2b', '#8f3a1f'];
      for (var i = 0; i < 26; i++) { var x = r() * w; roundTree(ctx, x, h * (.68 + r() * .06), h * (.035 + r() * .03), cols[i % 4], '#5a2c1a'); }
      hills(ctx, w, h, h * .8, h * .04, 3, 22, '#9a4a2a');
      hills(ctx, w, h, h * .9, h * .03, 4, 23, '#6e3322');
    },
    particles: { n: 34, make: function (r, w, h) { return { x: r() * w, y: r() * h, s: 5 + r() * 6, rot: r() * 6, vr: (r() - .5) * 2, vy: 26 + r() * 30, sw: r() * 6, c: ['#c2562a', '#d98a2b', '#a63d1d', '#e0a03a'][Math.floor(r() * 4)] }; },
      step: function (p, dt, w, h, r, t) { p.y += p.vy * dt; p.x += Math.sin(t * .8 + p.sw) * 22 * dt; p.rot += p.vr * dt; if (p.y > h + 10) { p.y = -10; p.x = r() * w; } },
      draw: function (ctx, p) { ctx.globalAlpha = .75; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c; ctx.beginPath(); ctx.ellipse(0, 0, p.s, p.s * .5, 0, 0, 7); ctx.fill(); ctx.restore(); } }
  };

  S.winter = {
    name: 'Winter', note: 'Quiet snow, pine hills',
    paint: function (ctx, w, h) {
      ctx.fillStyle = lin(ctx, 0, 0, 0, h, [[0, '#a9c4e0'], [.6, '#dbe8f5'], [1, '#eef4fb']]); ctx.fillRect(0, 0, w, h);
      blob(ctx, w * .7, h * .25, h * .45, 'rgba(255,255,255,.5)');
      hills(ctx, w, h, h * .6, h * .1, 2, 31, '#c9d9ea');
      var r = rng(5);
      for (var i = 0; i < 40; i++) tree(ctx, r() * w, h * (.66 + r() * .1), h * (.03 + r() * .03), 'rgba(52,84,104,' + (.5 + r() * .4) + ')');
      hills(ctx, w, h, h * .78, h * .04, 3, 32, '#f4f8fd');
      hills(ctx, w, h, h * .9, h * .03, 4, 33, '#ffffff');
    },
    particles: { n: 80, make: function (r, w, h) { return { x: r() * w, y: r() * h, s: .8 + r() * 2.4, vy: 14 + r() * 26, sw: r() * 6 }; },
      step: function (p, dt, w, h, r, t) { p.y += p.vy * dt; p.x += Math.sin(t * .6 + p.sw) * 10 * dt; if (p.y > h + 5) { p.y = -5; p.x = r() * w; } },
      draw: function (ctx, p) { ctx.globalAlpha = .9; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 7); ctx.fill(); } }
  };

  S.spring = {
    name: 'Spring', note: 'Blossoms and green meadows',
    paint: function (ctx, w, h) {
      ctx.fillStyle = lin(ctx, 0, 0, 0, h, [[0, '#cdeaf2'], [.5, '#eef7e6'], [1, '#d8efcc']]); ctx.fillRect(0, 0, w, h);
      blob(ctx, w * .15, h * .15, h * .45, 'rgba(255,240,200,.55)');
      var r = rng(6); for (var i = 0; i < 4; i++) cloud(ctx, r() * w, h * (.1 + r() * .2), h * (.035 + r() * .03), 'rgba(255,255,255,.8)');
      hills(ctx, w, h, h * .66, h * .07, 2.3, 41, '#a9d79a');
      for (var j = 0; j < 14; j++) { var x = r() * w, s = h * (.03 + r() * .03); roundTree(ctx, x, h * (.68 + r() * .05), s, j % 3 ? '#f4b8cf' : '#f8d3e1', '#7a5a4a'); }
      hills(ctx, w, h, h * .8, h * .05, 3, 42, '#86c47a');
      hills(ctx, w, h, h * .91, h * .03, 4, 43, '#6fb064');
    },
    particles: { n: 30, make: function (r, w, h) { return { x: r() * w, y: r() * h, s: 3 + r() * 3, rot: r() * 6, vr: (r() - .5) * 2.4, vy: 16 + r() * 18, vx: 14 + r() * 16, sw: r() * 6 }; },
      step: function (p, dt, w, h, r, t) { p.y += p.vy * dt; p.x += (p.vx + Math.sin(t + p.sw) * 14) * dt; p.rot += p.vr * dt; if (p.y > h + 8 || p.x > w + 8) { p.y = -8; p.x = r() * w - 80; } },
      draw: function (ctx, p) { ctx.globalAlpha = .85; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = '#f7a8c4'; ctx.beginPath(); ctx.ellipse(0, 0, p.s, p.s * .6, 0, 0, 7); ctx.fill(); ctx.restore(); } }
  };

  S.desert = {
    name: 'Desert', note: 'Dunes at dusk, rising moon',
    paint: function (ctx, w, h) {
      ctx.fillStyle = lin(ctx, 0, 0, 0, h, [[0, '#2a1f3d'], [.45, '#7a4256'], [.62, '#e08a5c'], [.7, '#f5b971'], [1, '#c77a44']]); ctx.fillRect(0, 0, w, h);
      var r = rng(7); ctx.fillStyle = '#fff'; for (var i = 0; i < 70; i++) { ctx.globalAlpha = .3 + r() * .6; ctx.fillRect(r() * w, r() * h * .4, 1.4, 1.4); } ctx.globalAlpha = 1;
      blob(ctx, w * .72, h * .22, h * .22, 'rgba(255,240,210,.35)');
      ctx.fillStyle = '#fff1d6'; ctx.beginPath(); ctx.arc(w * .72, h * .22, h * .045, 0, 7); ctx.fill();
      ctx.fillStyle = '#5f3a4c'; ctx.beginPath(); ctx.arc(w * .72 + h * .02, h * .21, h * .04, 0, 7); ctx.fill();   // crescent
      hills(ctx, w, h, h * .7, h * .05, 1.6, 51, '#b8683f');
      hills(ctx, w, h, h * .78, h * .06, 2.1, 52, '#99512f');
      hills(ctx, w, h, h * .88, h * .05, 2.6, 53, '#743a24');
    },
    particles: { n: 40, make: function (r, w, h) { return { x: r() * w, y: h * (.55 + r() * .45), s: .8 + r() * 1.6, vx: 18 + r() * 30, sw: r() * 6 }; },
      step: function (p, dt, w, h, r, t) { p.x += p.vx * dt; p.y += Math.sin(t + p.sw) * 4 * dt; if (p.x > w + 5) { p.x = -5; p.y = h * (.55 + r() * .45); } },
      draw: function (ctx, p) { ctx.globalAlpha = .55; ctx.fillStyle = '#ffd9a8'; ctx.fillRect(p.x, p.y, p.s, p.s); } }
  };

  S.space = {
    name: 'Outer Space', note: 'Galaxies and slow stars',
    paint: function (ctx, w, h) {
      ctx.fillStyle = '#05060f'; ctx.fillRect(0, 0, w, h);
      blob(ctx, w * .2, h * .3, w * .45, 'rgba(110,60,190,.35)');
      blob(ctx, w * .85, h * .75, w * .4, 'rgba(30,120,170,.3)');
      blob(ctx, w * .6, h * .15, w * .25, 'rgba(200,80,160,.18)');
      var r = rng(13);
      for (var i = 0; i < 420; i++) { ctx.globalAlpha = .2 + r() * .8; ctx.fillStyle = r() < .1 ? '#cfd8ff' : '#ffffff'; var s = r() < .05 ? 2 : 1.1; ctx.fillRect(r() * w, r() * h, s, s); }
      ctx.globalAlpha = 1;
      galaxy(ctx, w * .78, h * .28, h * .2, -0.5, ['#ffe9c4', '#a98bff'], 71);
      galaxy(ctx, w * .14, h * .8, h * .12, 0.7, ['#d5f3ff', '#5fc7ff'], 72);
      galaxy(ctx, w * .45, h * .55, h * .05, 1.6, ['#ffd7f0', '#ff8fd0'], 73);
    },
    particles: { n: 60, make: function (r, w, h) { return { x: r() * w, y: r() * h, s: .9 + r() * 1.5, p: r() * 6, v: .4 + r() * 1.2, dx: 3 + r() * 5 }; },
      step: function (p, dt, w) { p.x += p.dx * dt; if (p.x > w + 2) p.x = -2; },
      draw: function (ctx, p, t) { ctx.globalAlpha = .35 + .65 * Math.abs(Math.sin(t * p.v + p.p)); ctx.fillStyle = '#ffffff'; ctx.fillRect(p.x, p.y, p.s, p.s); } }
  };
  function galaxy(ctx, cx, cy, R, tilt, cols, seed) {
    var r = rng(seed);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt); ctx.scale(1, .45);
    blob(ctx, 0, 0, R * .5, cols[0]);
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 900; i++) {
      var arm = i % 2, d = Math.pow(r(), 1.4) * R, a = d / R * 5.2 + arm * Math.PI + (r() - .5) * .55;
      ctx.globalAlpha = (1 - d / R) * .55; ctx.fillStyle = r() < .3 ? cols[0] : cols[1];
      ctx.fillRect(Math.cos(a) * d, Math.sin(a) * d, 1.6, 1.6);
    }
    ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  var ORDER = ['hearth', 'summer', 'monsoon', 'autumn', 'winter', 'spring', 'desert', 'space'];

  /* ------------------------------------------------------------------ the live background */
  var canvas, ctx, still = null, theme = 'hearth', parts = [], W = 0, Hh = 0, dpr = 1, raf = 0, last = 0, t0 = performance.now();
  var calm = false, paused = false;
  function resize() {
    if (!canvas) return;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth; Hh = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(Hh * dpr);
    still = document.createElement('canvas'); still.width = canvas.width; still.height = canvas.height;
    var c = still.getContext('2d'); c.scale(dpr, dpr); S[theme].paint(c, W, Hh);
    seed(); draw(0);
  }
  function seed() { var r = rng(99), pd = S[theme].particles; parts = []; if (!pd) return; for (var i = 0; i < pd.n; i++) parts.push(pd.make(Math.random, W, Hh)); }
  function draw(dt) {
    var now = (performance.now() - t0) / 1000;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(still, 0, 0);
    if (calm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var pd = S[theme].particles; if (!pd) return;
    for (var i = 0; i < parts.length; i++) { if (pd.step) pd.step(parts[i], dt, W, Hh, Math.random, now); pd.draw(ctx, parts[i], now); }
    ctx.globalAlpha = 1;
  }
  function loop(ts) {
    raf = 0; if (document.hidden || calm || paused) return;
    var dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts;
    draw(dt); raf = requestAnimationFrame(loop);
  }
  function kick() { if (!raf && !calm && !paused && !document.hidden) { last = 0; raf = requestAnimationFrame(loop); } }

  H.scenes = {
    order: ORDER, info: S,
    mount: function (el) { canvas = el; ctx = el.getContext('2d'); window.addEventListener('resize', function () { clearTimeout(resize._t); resize._t = setTimeout(resize, 120); }); document.addEventListener('visibilitychange', kick); },
    set: function (id, isCalm) { var was = theme + calm; theme = S[id] ? id : 'hearth'; calm = !!isCalm; if (!still || was !== theme + calm) resize(); kick(); },
    pause: function (on) { paused = !!on; kick(); },
    thumb: function (cv, id) { var w = cv.width = 300, h = cv.height = 170, c = cv.getContext('2d'); S[id].paint(c, w, h); var pd = S[id].particles; if (pd) { var r = rng(5); for (var i = 0; i < Math.min(pd.n, 40); i++) { var p = pd.make(r, w, h); pd.draw(c, p, 1.3); } c.globalAlpha = 1; } }
  };
})(window);
