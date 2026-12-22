/* THE LAND OF THE GODS · a mythic open world of devotion, conquest and divine weapons. Playable: worlds/land-of-the-gods/index.html */
(function () {
  function paint(ctx, w, h) {
    function lin(y0, y1, stops) { var g = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); return g; }
    function rad(x, y, r, stops) { var g = ctx.createRadialGradient(x, y, 0, x, y, r); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); return g; }
    var seed = 11; function r() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    // dawn sky: indigo to saffron
    ctx.fillStyle = lin(0, h, [[0, '#120b2e'], [0.34, '#5a2a5c'], [0.58, '#e07a3c'], [0.72, '#f6c15e'], [1, '#2a1a12']]); ctx.fillRect(0, 0, w, h);
    for (var i = 0; i < 90; i++) { ctx.fillStyle = 'rgba(255,240,220,' + (0.2 + r() * 0.6) * (1 - i / 90) + ')'; ctx.fillRect(r() * w, r() * h * 0.32, 1.5, 1.5); }
    // the sun disc behind Kailasa
    ctx.fillStyle = rad(w * 0.5, h * 0.5, w * 0.7, [[0, 'rgba(255,236,170,0.95)'], [0.12, 'rgba(255,190,90,0.6)'], [0.5, 'rgba(255,120,60,0.12)'], [1, 'rgba(255,120,60,0)']]); ctx.fillRect(0, 0, w, h);
    // Kailasa: snow pyramid
    var kx = w * 0.5, ky = h * 0.22, kb = h * 0.6;
    ctx.fillStyle = lin(ky, kb, [[0, '#fff6ea'], [0.5, '#c9b8c8'], [1, '#5a4060']]);
    ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + w * 0.36, kb); ctx.lineTo(kx - w * 0.36, kb); ctx.fill();
    ctx.fillStyle = 'rgba(80,60,110,0.35)'; ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + w * 0.36, kb); ctx.lineTo(kx + w * 0.02, kb); ctx.fill();
    // the trishul glint on the summit
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rad(kx, ky, 60, [[0, 'rgba(180,230,255,1)'], [1, 'rgba(120,180,255,0)']]); ctx.fillRect(kx - 60, ky - 60, 120, 120);
    ctx.strokeStyle = '#e8f6ff'; ctx.lineWidth = 3; ctx.shadowColor = '#9fe0ff'; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.moveTo(kx, ky + 6); ctx.lineTo(kx, ky - 40); ctx.moveTo(kx - 12, ky - 30); ctx.quadraticCurveTo(kx - 12, ky - 18, kx, ky - 18); ctx.quadraticCurveTo(kx + 12, ky - 18, kx + 12, ky - 30); ctx.stroke(); ctx.restore();
    // ranges
    [['#3c2440', 0.62, 0.08], ['#24182c', 0.7, 0.06]].forEach(function (L) {
      ctx.fillStyle = L[0]; ctx.beginPath(); ctx.moveTo(0, h);
      for (var x = 0; x <= w; x += 20) ctx.lineTo(x, h * L[1] - Math.sin(x * 0.013 + L[1] * 9) * h * L[2] - r() * 6);
      ctx.lineTo(w, h); ctx.fill();
    });
    // temple shikhara silhouette with gold kalasha
    function shikhara(cx, base, tw, th, col) {
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(cx - tw / 2, base);
      ctx.bezierCurveTo(cx - tw / 2, base - th * 0.55, cx - tw * 0.18, base - th * 0.95, cx, base - th);
      ctx.bezierCurveTo(cx + tw * 0.18, base - th * 0.95, cx + tw / 2, base - th * 0.55, cx + tw / 2, base); ctx.fill();
      ctx.fillStyle = '#f7c64e'; ctx.beginPath(); ctx.ellipse(cx, base - th - 4, tw * 0.1, 5, 0, 0, 7); ctx.fill(); ctx.fillRect(cx - 1.5, base - th - 18, 3, 12);
      ctx.fillStyle = col; ctx.fillRect(cx - tw * 0.85, base - th * 0.22, tw * 1.7, th * 0.22);
    }
    shikhara(w * 0.2, h * 0.86, 90, 210, '#170e14'); shikhara(w * 0.82, h * 0.88, 70, 150, '#150c12');
    // river of light
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = lin(h * 0.82, h, [[0, 'rgba(255,200,110,0.5)'], [1, 'rgba(255,140,60,0.05)']]);
    ctx.beginPath(); ctx.moveTo(w * 0.44, h * 0.8); ctx.bezierCurveTo(w * 0.6, h * 0.88, w * 0.3, h * 0.94, w * 0.5, h); ctx.lineTo(w * 0.8, h); ctx.bezierCurveTo(w * 0.56, h * 0.93, w * 0.7, h * 0.86, w * 0.56, h * 0.8); ctx.fill();
    // floating diyas
    for (i = 0; i < 26; i++) { var dx = w * (0.38 + r() * 0.4), dy = h * (0.84 + r() * 0.15); ctx.fillStyle = rad(dx, dy, 9, [[0, 'rgba(255,220,140,1)'], [1, 'rgba(255,140,40,0)']]); ctx.fillRect(dx - 9, dy - 9, 18, 18); }
    ctx.restore();
    ctx.fillStyle = 'rgba(10,6,8,0.85)'; ctx.fillRect(0, h * 0.97, w, h * 0.03);
  }
  OASIS.registerWorld({
    id: 'land-of-the-gods', order: 6.5, name: 'THE LAND OF THE GODS', status: 'playable',
    entry: 'worlds/land-of-the-gods/index.html',
    genre: 'Mythic · Open World · Action RPG',
    tagline: 'Born of Indra\'s thunder and a mortal throne, rise as the greatest devotee of Shiva. Conquer kingdoms, raise a dynasty and earn the Trishul on Kailasa.',
    features: ['Watch the creation of the universe: Vishnu on Shesha, Brahma on the lotus, Shiva\'s cosmic dance', 'Play the Demigod King or Queen, child of Indra, with your own name, look and story', '38 divine weapons and astras, from Vajra and Sudarshana to Pashupatastra and Brahmastra, each with its own power', 'Conquer six realms, judge fallen kings, wed, raise heirs and build your capital', 'Face Yama, the Makara of the serpent lake, the storm of Vayu and the hunter on the mountain'],
    palette: ['#120b2e', '#f6c15e', '#e07a3c'],
    art: paint
  });
})();
