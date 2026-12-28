/* =====================================================================================
   PELAGIC FRONTIER · tex: foliage pictures drawn once at load.
   PF.TEX.leaf (alpha frond for palms), PF.TEX.kelp (alpha kelp blade). Every other surface: scan.js.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, PF = window.PF = window.PF || {};
  /* alpha-cut foliage drawn on a canvas: a palm frond (leaflets off a midrib) and a kelp blade */
  function leafTex(kind) {
    return K.canvasTex(kind === 'palm' ? 1024 : 256, kind === 'palm' ? 256 : 64, function (g, w, h) {
      g.clearRect(0, 0, w, h);
      if (kind === 'palm') {
        // one frond: two or three dozen narrow leaflets a side, each with its own bend, colour and here and there a gap
        var r = K.rng(12), mid = h / 2;
        for (var pass = 0; pass < 1; pass++) for (var i = 10; i < w - 10; i += 11) [-1, 1].forEach(function (sd) {
          if (r() < 0.05) return; var u = i / w, len = (mid - 3) * Math.min(1, 0.45 + u * 2.6) * Math.sqrt(Math.max(0.03, 1 - Math.pow(u, 3.2))) * (0.84 + r() * 0.16), run = 26 + 30 * u + r() * 12, bw = 3.3 + r() * 1.1, x1 = Math.min(w - 2, i + run), k = 0.74 + r() * 0.26, dryT = r() < 0.12;
          var gr = g.createLinearGradient(i, mid, x1, mid + sd * len); gr.addColorStop(0, 'rgb(' + [215 * k, 225 * k, 175 * k].map(Math.round) + ')'); gr.addColorStop(0.75, 'rgb(' + [230 * k, 245 * k, 200 * k].map(Math.round) + ')'); gr.addColorStop(1, dryT ? '#d8b070' : 'rgb(' + [235 * k, 240 * k, 185 * k].map(Math.round) + ')');
          g.fillStyle = gr; g.beginPath(); g.moveTo(i - bw / 2, mid); g.quadraticCurveTo(i + run * 0.35 - bw, mid + sd * len * 0.62, x1, mid + sd * len); g.quadraticCurveTo(i + run * 0.45 + bw, mid + sd * len * 0.52, i + bw, mid); g.closePath(); g.fill();
          g.strokeStyle = 'rgba(70,80,30,.35)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(i, mid); g.quadraticCurveTo(i + run * 0.4, mid + sd * len * 0.57, x1, mid + sd * len); g.stroke();
        });
        g.strokeStyle = '#cdbd82'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, mid); g.lineTo(w - 8, mid); g.stroke();
      } else {
        var grd2 = g.createLinearGradient(0, 0, w, 0); grd2.addColorStop(0, '#e8e0a0'); grd2.addColorStop(1, '#f8f0c0'); g.fillStyle = grd2;
        g.beginPath(); g.moveTo(0, h * 0.42);
        for (var x = 0; x <= w; x += 8) g.lineTo(x, h * 0.5 - (h * 0.42) * Math.sin(Math.min(1, x / w * 1.1) * Math.PI * 0.95) * (0.85 + 0.15 * Math.sin(x * 0.3)));
        for (x = w; x >= 0; x -= 8) g.lineTo(x, h * 0.5 + (h * 0.42) * Math.sin(Math.min(1, x / w * 1.1) * Math.PI * 0.95) * (0.85 + 0.15 * Math.cos(x * 0.27)));
        g.closePath(); g.fill();
        g.strokeStyle = 'rgba(120,110,40,.35)'; g.lineWidth = 1; for (var k = 0; k < 6; k++) { g.beginPath(); g.moveTo(0, h / 2 + (k - 2.5) * 4); g.bezierCurveTo(w * 0.3, h / 2 + (k - 2.5) * 6, w * 0.6, h / 2 + (k - 2.5) * 3, w, h / 2); g.stroke(); }
      }
    });
  }

  // everything else that used to be painted here now comes from the photo scans (scan.js)
  PF.TEX = { leaf: leafTex('palm'), kelp: leafTex('kelp') };
})();
