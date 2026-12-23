/* NEON DISTRICT · procedural rainy megacity: walk it, drive it, fly it.
   Playable: worlds/neon-district/index.html (also opens on its own by double-click).
   Source is TypeScript in worlds/neon-district/src, compiled to js/neon-district.js. */
(function (OASIS) {
  'use strict';
  function rng(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
  // card art: a wet avenue between towers, a low supercar with a cyan light blade, rain
  function paint(ctx, w, h) {
    var r = rng(41), g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#05040f'); g.addColorStop(0.5, '#1d0b33'); g.addColorStop(0.72, '#4a1250'); g.addColorStop(1, '#07050e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    var horizon = h * 0.68, vx = w * 0.5;
    // towers in perspective on both sides
    for (var side = -1; side <= 1; side += 2) {
      for (var k = 0; k < 7; k++) {
        var near = 1 - k / 7, x0 = vx + side * (w * 0.06 + w * 0.5 * near * near), x1 = vx + side * (w * 0.05 + w * 0.5 * (near - 0.14) * (near - 0.14));
        var top = horizon - h * (0.25 + r() * 0.5) * (0.4 + near), left = Math.min(x0, x1), bw = Math.abs(x1 - x0);
        ctx.fillStyle = ['#0e0a1f', '#130d29', '#0a0818'][k % 3]; ctx.fillRect(left, top, bw, h);
        for (var wy = top + 6; wy < horizon - 4; wy += 6 + near * 6) for (var wx = left + 3; wx < left + bw - 3; wx += 5 + near * 6) {
          if (r() < 0.2) { ctx.fillStyle = r() < 0.6 ? 'rgba(255,190,120,0.55)' : r() < 0.5 ? 'rgba(80,230,255,0.6)' : 'rgba(255,90,210,0.55)'; ctx.fillRect(wx, wy, 2 + near * 3, 3 + near * 3); }
        }
        if (r() < 0.6) { var sc = r() < 0.5 ? '#26e8ff' : '#ff36c8'; ctx.save(); ctx.shadowColor = sc; ctx.shadowBlur = 16; ctx.fillStyle = sc; ctx.fillRect(side < 0 ? left + bw - 4 : left, top + (horizon - top) * (0.2 + r() * 0.5), 4, 20 + r() * 40); ctx.restore(); }
      }
    }
    // glowing road and reflections
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var rg = ctx.createRadialGradient(vx, horizon, 0, vx, horizon, w * 0.6); rg.addColorStop(0, 'rgba(255,70,200,0.45)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
    for (var i = 0; i < 18; i++) { var rx = r() * w, c = r() < 0.5 ? '38,232,255' : '255,54,200'; var lg = ctx.createLinearGradient(0, horizon, 0, h); lg.addColorStop(0, 'rgba(' + c + ',0.5)'); lg.addColorStop(1, 'rgba(' + c + ',0)'); ctx.fillStyle = lg; ctx.fillRect(rx, horizon, 2 + r() * 4, h - horizon); }
    ctx.restore();
    // the car: low wedge silhouette with a cyan blade and red tail bar
    var cy = h * 0.86, cw = w * 0.36;
    ctx.save(); ctx.fillStyle = '#05050a';
    ctx.beginPath(); ctx.moveTo(vx - cw / 2, cy); ctx.quadraticCurveTo(vx - cw * 0.45, cy - h * 0.07, vx - cw * 0.1, cy - h * 0.09); ctx.quadraticCurveTo(vx + cw * 0.25, cy - h * 0.09, vx + cw / 2, cy - h * 0.02); ctx.lineTo(vx + cw / 2, cy); ctx.closePath(); ctx.fill();
    ctx.shadowColor = '#ff2b4a'; ctx.shadowBlur = 18; ctx.fillStyle = '#ff2b4a'; ctx.fillRect(vx - cw * 0.42, cy - h * 0.035, cw * 0.84, 3);
    ctx.shadowColor = '#26e8ff'; ctx.shadowBlur = 22; ctx.fillStyle = '#26e8ff'; ctx.fillRect(vx - cw * 0.48, cy - 2, cw * 0.96, 2);
    ctx.restore();
    // rain
    ctx.save(); ctx.strokeStyle = 'rgba(180,220,255,0.2)'; ctx.lineWidth = 1;
    for (i = 0; i < 170; i++) { var x0 = r() * w, y0 = r() * h; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 - 3, y0 + 14); ctx.stroke(); }
    ctx.restore();
  }
  // Since 2026-11-29 the megacity is a part of OASIS CITY (picked in worlds/neon-city/districts.html),
  // so it has no dock card of its own. It stays registered (hidden) so invites and history still resolve.
  OASIS.art = OASIS.art || {}; OASIS.art.neonDistrict = paint;
  OASIS.registerWorld({
    id: 'neon-district', order: 0.5, hidden: true, partOf: 'neon-city', name: 'OASIS CITY · THE MEGACITY', status: 'playable',
    entry: 'worlds/neon-district/index.html',
    genre: 'Open city · Drive · Fly',
    tagline: 'A rain-soaked procedural megacity: walk its markets, drift its boulevards, hover over its towers.',
    features: ['Hundreds of procedural towers with lit rooms, neon, screens and holograms; every seed is a new city', 'Traffic that obeys signals, crowds with umbrellas, flying cars and a sky rail', 'The VEYRA R: drift, nitro, hover mode and four cameras', 'Live city controls: rain, fog, neon, density, day and night'],
    palette: ['#0a0818', '#26e8ff', '#ff36c8'],
    art: paint
  });
})(window.OASIS);
