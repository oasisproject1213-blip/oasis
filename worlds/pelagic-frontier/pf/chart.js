/* =====================================================================================
   PELAGIC FRONTIER · chart: the sea chart (M). Depth-tinted map of the whole frontier, your
   position and heading, every place you have found, and fast travel to them.
   PF.buildChart(api) -> { open, close, toggle, isOpen }
   api = { save, pos(), yaw(), target(), canTravel() -> '' or a reason, travel(poi), setUI(on) }
   ===================================================================================== */
(function () {
  'use strict';
  var PF = window.PF, U = OASIS.util, N = 300, R = 900;
  PF.buildChart = function (api) {
    var el = document.createElement('div'); el.id = 'pf-chart'; el.innerHTML = '<div class="pane"><header><b>SEA CHART</b><span></span><button data-close>Close (M)</button></header><div class="sheet"><canvas width="900" height="900"></canvas><div class="pins"></div></div></div>'; document.getElementById('pf-hud').appendChild(el);
    var cv = el.querySelector('canvas'), g = cv.getContext('2d'), pins = el.querySelector('.pins'), base = null, open = false, note = el.querySelector('header span');
    function X(x) { return (x + R) / (2 * R); }
    function paint() {
      base = document.createElement('canvas'); base.width = base.height = N; var c = base.getContext('2d'), im = c.createImageData(N, N), H = new Float32Array(N * N), i, j;
      for (j = 0; j < N; j++) for (i = 0; i < N; i++) H[j * N + i] = PF.height((i / N * 2 - 1) * R, (j / N * 2 - 1) * R);
      for (j = 0; j < N; j++) for (i = 0; i < N; i++) {
        var h = H[j * N + i], hx = H[j * N + Math.min(N - 1, i + 1)] - h, hy = H[Math.min(N - 1, j + 1) * N + i] - h, sh = U.clamp(1 - (hx + hy) * 0.05, 0.7, 1.3), k = (j * N + i) * 4, col;
        if (h > 0.4) { var q = Math.min(1, h / 24); col = [214 - q * 90, 200 - q * 50, 150 - q * 60]; } else { var d = Math.pow(U.clamp(-h / 300, 0, 1), 0.42); col = [126 - d * 118, 205 - d * 176, 200 - d * 140]; }
        var line = h < 0 && Math.floor(-h / 25) !== Math.floor(-(h + hx) / 25) || h < 0 && Math.floor(-h / 25) !== Math.floor(-(h + hy) / 25) ? 0.84 : 1;
        im.data[k] = col[0] * sh * line; im.data[k + 1] = col[1] * sh * line; im.data[k + 2] = col[2] * sh * line; im.data[k + 3] = 255;
      }
      c.putImageData(im, 0, 0);
    }
    function draw() {
      if (!base) paint(); g.imageSmoothingEnabled = true; g.drawImage(base, 0, 0, 900, 900); g.strokeStyle = 'rgba(255,255,255,.09)'; g.lineWidth = 1;
      for (var i = 1; i < 9; i++) { g.beginPath(); g.moveTo(i * 100, 0); g.lineTo(i * 100, 900); g.moveTo(0, i * 100); g.lineTo(900, i * 100); g.stroke(); }
      var t = api.target(), p = api.pos(), x = X(p.x) * 900, y = X(p.z) * 900;
      if (t) { var tx = X(t.x) * 900, ty = X(t.z) * 900; g.setLineDash([6, 7]); g.strokeStyle = '#ffb07a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(tx, ty); g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(tx, ty, 9, 0, 6.3); g.stroke(); }
      g.save(); g.translate(x, y); g.rotate(-api.yaw() + Math.PI); g.fillStyle = '#fff'; g.strokeStyle = '#04222c'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -14); g.lineTo(9, 11); g.lineTo(0, 6); g.lineTo(-9, 11); g.closePath(); g.stroke(); g.fill(); g.restore();
      pins.innerHTML = ''; var left = 0;
      PF.pois.forEach(function (po) { if (!api.save.found[po.id]) { left++; return; } var b = document.createElement('button'); b.className = 'pin' + (X(po.x) > 0.68 ? ' lft' : ''); b.style.left = X(po.x) * 100 + '%'; b.style.top = X(po.z) * 100 + '%'; b.innerHTML = '<i></i><span>' + U.esc(po.name) + '</span>'; b.addEventListener('click', function () { var no = api.canTravel(); if (no) { note.textContent = no; return; } close(); api.travel(po); }); pins.appendChild(b); });
      note.textContent = 'Click a place to be towed there' + (left ? ' · ' + left + ' places still to find' : ' · every place found');
    }
    function show() { open = true; api.setUI(true); el.classList.add('on'); draw(); }
    function close() { if (!open) return; open = false; el.classList.remove('on'); api.setUI(false); }
    el.addEventListener('click', function (e) { if (e.target === el || e.target.closest('[data-close]')) close(); });
    return { open: show, close: close, toggle: function () { open ? close() : show(); }, isOpen: function () { return open; } };
  };
})();
