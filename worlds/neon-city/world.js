/* OASIS CITY, the one city of OASIS since 2026-12-23 (OPB: unite NEON CITY and CYBER CITY into it). The id stays neon-city so saves,
   OASIS Credits and the universe carry over. The older city, Classic NEON DRIVE (cyber-city.html), opens from this card's second button. */
OASIS.registerWorld({
  id: 'neon-city', order: 0, name: 'OASIS CITY', status: 'playable',
  entry: 'worlds/oasis-city/index.html',
  districts: ['worlds/oasis-city/index.html', 'worlds/neon-city/cyber-city.html', 'worlds/neon-district/index.html'],
  classic: 'worlds/neon-city/cyber-city.html',
  genre: 'Megacity · Driving · Cyberpunk',
  tagline: 'NEON DRIVE rebuilt as a neo-Tokyo megacity: wet streets, walls of neon, real crowds and gates to every world.',
  features: ['449 vehicles: cars, bikes, trucks, helicopters, planes and boats', 'The Gate Plaza: drive through a gate to reach another world', 'Build your own avatar', 'A walk-in theatre and a zero-gravity club', 'Cash you earn converts to OASIS Credits'],
  palette: ['#12061f', '#ff3fa8', '#38f2ff'],
  art: function (c, w, h) {                              // a wet street running to a glowing gate between walls of signs
    var hues = ['#ff3fa8', '#38f2ff', '#ffd23f', '#8d5bff', '#ff6a3d', '#3dffa2'], g = c.createLinearGradient(0, 0, 0, h), i, s, x, y, a, b;
    g.addColorStop(0, '#160a35'); g.addColorStop(0.5, '#6a1f6e'); g.addColorStop(0.62, '#ff6aa9'); g.addColorStop(0.63, '#120a20'); g.addColorStop(1, '#07050f'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (i = 0; i < 6; i++) for (s = -1; s < 2; s += 2) {   // far to near
      a = 0.07 + i * 0.085; b = a + 0.1; var tall = 0.24 + i * 0.09 + (i * 7 % 3) * 0.04, x0 = w * (0.5 + s * a), x1 = w * (0.5 + s * b), base = h * (0.63 + i * 0.045), top = base - h * tall;
      c.fillStyle = ['#2b1547', '#241140', '#1d0e36', '#170b2c', '#120823', '#0d061b'][i]; c.fillRect(Math.min(x0, x1), top, Math.abs(x1 - x0) + 1, h - top);
      for (y = 0; y < 9; y++) for (x = 0; x < 4; x++) if ((x * 5 + y * 7 + i * 3 + s) % 3 === 0) { c.fillStyle = 'rgba(255,214,150,.55)'; c.fillRect(Math.min(x0, x1) + w * (0.012 + x * 0.022), top + h * (0.03 + y * 0.032), w * 0.01, h * 0.012); }
      c.save(); c.shadowColor = c.fillStyle = hues[(i * 2 + (s > 0 ? 1 : 0)) % 6]; c.shadowBlur = h * 0.03; c.fillRect(x0 - (s > 0 ? 0 : w * 0.026), top + h * 0.06, w * 0.026, h * (0.1 + i * 0.02)); c.fillStyle = hues[(i + 3) % 6]; c.shadowColor = c.fillStyle; c.fillRect(Math.min(x0, x1) + w * 0.03, base - h * 0.09, w * 0.055, h * 0.022); c.restore();
      c.globalAlpha = 0.22; c.fillStyle = hues[(i * 2 + (s > 0 ? 1 : 0)) % 6]; c.fillRect(x0 - s * w * 0.03 - w * 0.012, h * 0.66, w * 0.024, h * 0.34); c.globalAlpha = 1;   // its reflection on the wet road
    }
    c.save(); c.lineWidth = h * 0.014; c.strokeStyle = '#dffcff'; c.shadowColor = '#38f2ff'; c.shadowBlur = h * 0.06; c.beginPath(); c.arc(w * 0.5, h * 0.6, h * 0.085, 0, 7); c.stroke(); c.globalAlpha = 0.35; c.fillStyle = '#38f2ff'; c.fill(); c.restore();
    c.fillStyle = '#05030b'; c.fillRect(w * 0.43, h * 0.8, w * 0.14, h * 0.05); c.fillRect(w * 0.45, h * 0.765, w * 0.1, h * 0.04);
    c.save(); c.fillStyle = '#ff2f55'; c.shadowColor = '#ff2f55'; c.shadowBlur = h * 0.03; c.fillRect(w * 0.435, h * 0.812, w * 0.035, h * 0.011); c.fillRect(w * 0.53, h * 0.812, w * 0.035, h * 0.011); c.restore();
  }
});
