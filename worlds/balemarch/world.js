/* BATTLE WORLD · a permanent war under a broken moon. Playable: worlds/balemarch/index.html */
OASIS.registerWorld({
  id: 'balemarch', order: 9, name: 'BATTLE WORLD', status: 'playable',
  entry: 'worlds/balemarch/index.html',
  genre: 'War · Giants · Action and command',
  tagline: 'A valley of ash where the Kiln never stops making soldiers, and volunteers from every world push it back.',
  features: ['Fight through armies of hundreds: infantry, tanks, gunships and artillery', 'Choose your war: a soldier on the ground, or a military commander moving four companies, tanks and gunships from above', 'Call down your own colossus, or buy a dragon, a sky shark, a thunder stag or a mechanical kaiju with OASIS Credits', 'Fight online with your Huddle friends: the whole campaign together, soldier battles for one ring, or machine against machine', 'Machine clash: put your war machine in a ring against rival pilots, alone or with friends', 'Carbine, breaker, arc blade, jump jets, a hover bike and an orbital strike', 'Take five lines to the Kiln, face the Kilnwarden, then sign up for a harder tour'],
  palette: ['#2a1c18', '#ff7a2e', '#58d6c8'],
  art: function (c, w, h) {                              // a giant wading through the ash toward the burning Kiln
    var g = c.createLinearGradient(0, 0, 0, h), i, x, y; g.addColorStop(0, '#1b1a2c'); g.addColorStop(0.42, '#7d3520'); g.addColorStop(0.66, '#ff9447'); g.addColorStop(1, '#2a1c18'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.save(); c.beginPath(); [[0.72, 0], [0.735, 0.13], [0.715, 0.19], [0.74, 0.25], [0.72, 0.4], [1, 0.4], [1, 0]].forEach(function (p) { c.lineTo(w * p[0], h * p[1]); }); c.clip(); c.fillStyle = '#b9b4ac'; c.beginPath(); c.arc(w * 0.76, h * 0.2, h * 0.13, 0, 7); c.fill(); c.restore(); c.fillStyle = '#8f8a86'; [[0.69, 0.13, 7], [0.675, 0.22, 5], [0.655, 0.17, 4], [0.695, 0.27, 5], [0.64, 0.24, 3]].forEach(function (p) { c.fillRect(w * p[0], h * p[1], h * p[2] / 400, h * p[2] / 400); });
    c.fillStyle = '#2b1713'; [[0.08, 0.3, 0.28], [0.12, 0.22, 0.38], [0.165, 0.12, 0.5]].forEach(function (t) { c.fillRect(w * t[0], h * (0.7 - t[2] * 0.75), w * t[1], h * t[2] * 0.75); }); c.fillStyle = '#ffb35c'; for (i = 0; i < 16; i++) c.fillRect(w * (0.1 + (i * 37 % 25) / 100), h * (0.5 + (i * 23 % 17) / 100), w * 0.007, h * 0.022);
    c.fillStyle = '#241814'; c.beginPath(); c.moveTo(0, h * 0.7); for (i = 0; i <= 12; i++) c.lineTo(w * i / 12, h * (0.68 + Math.sin(i * 2.3) * 0.018)); c.lineTo(w, h); c.lineTo(0, h); c.fill();
    var u = h * 0.62, bx = w * 0.62, by = h * 0.86; function R(a, b, d, e, col) { c.fillStyle = col || '#17110f'; c.fillRect(bx + a * u, by - b * u, d * u, e * u); }
    R(-0.17, 0.44, 0.13, 0.44); R(0.05, 0.42, 0.13, 0.42); R(-0.2, 0.05, 0.19, 0.06); R(0.03, 0.05, 0.19, 0.06); R(-0.15, 0.55, 0.31, 0.14); R(-0.23, 0.88, 0.46, 0.36); R(-0.39, 0.9, 0.18, 0.2); R(0.21, 0.9, 0.18, 0.2); R(-0.38, 0.72, 0.13, 0.36); R(0.26, 0.72, 0.13, 0.36); R(-0.07, 1.0, 0.14, 0.13); R(-0.05, 0.95, 0.1, 0.022, '#58d6c8'); c.fillStyle = '#9ff5ea'; c.beginPath(); c.arc(bx, by - 0.7 * u, 0.06 * u, 0, 7); c.fill();
    for (i = 0; i < 34; i++) { x = w * ((i * 61 % 100) / 100); y = h * (0.88 + (i * 29 % 11) / 100); c.fillStyle = i % 3 ? '#0e0a09' : '#58d6c8'; c.fillRect(x, y - h * 0.045, w * 0.008, h * 0.045); } c.strokeStyle = 'rgba(159,245,234,.8)'; c.lineWidth = Math.max(1, h * 0.004); for (i = 0; i < 6; i++) { x = w * (0.3 + i * 0.12); y = h * (0.8 + (i % 3) * 0.03); c.beginPath(); c.moveTo(x, y); c.lineTo(x - w * 0.09, y - h * 0.012); c.stroke(); }
  }
});
