/* =====================================================================================
   FARPOINT · HUD: the controls card before launch, flight readouts, nav markers, the scan
   ring, codex cards, warnings, entry heat, and the panels (station services, journal, map).
   main.js drives it; panels report button presses through FP.HUD.onAct(act, arg).
   ===================================================================================== */
(function () {
  'use strict';
  var FP = window.FP, U = OASIS.util;
  var H = FP.HUD = { onAct: function () {} }, el = {}, markEls = {}, lastStatus = '';

  H.init = function () {
    var w = document.createElement('div'); w.id = 'fp-hud';
    w.innerHTML =
      '<div id="fp-heat"></div><div id="fp-streaks"></div>' +
      '<div id="fp-marks"></div>' +
      '<div id="fp-reticle"><i></i><b></b></div>' +
      '<div id="fp-flight"><div class="spd"><small>SPEED</small><b>0</b><em>m/s</em></div><div class="alt"><small>ALT</small><b>0</b><em>m</em></div><div class="mode"></div></div>' +
      '<div id="fp-target"></div>' +
      '<div id="fp-cargo"></div>' +
      '<div id="fp-scan"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="27" class="bg"/><circle cx="32" cy="32" r="27" class="fg"/></svg><small></small></div>' +
      '<div id="fp-card"><small>CODEX ENTRY</small><b></b><em></em><p></p></div>' +
      '<div id="fp-warn"></div>' +
      '<div id="fp-panel"></div>' +
      '<div id="fp-intro"></div>';
    document.body.appendChild(w);
    ['heat', 'streaks', 'marks', 'reticle', 'flight', 'target', 'cargo', 'scan', 'card', 'warn', 'panel', 'intro'].forEach(function (k) { el[k] = document.getElementById('fp-' + k); });
    el.spd = el.flight.querySelector('.spd b'); el.alt = el.flight.querySelector('.alt b'); el.altBox = el.flight.querySelector('.alt'); el.mode = el.flight.querySelector('.mode');
    el.panel.addEventListener('click', function (e) { var b = e.target.closest('[data-act]'); if (b && !b.disabled) { OASIS.Kit.audio.ui(); H.onAct(b.dataset.act, b.dataset.arg); } });
    el.intro.addEventListener('click', function (e) { if (e.target.closest('[data-go]') && H._go) { var go = H._go; H._go = null; el.intro.classList.remove('on'); setTimeout(function () { el.intro.style.display = 'none'; }, 500); go(); } });
    H.el = el;
  };

  /* the controls card shown before play */
  H.intro = function (controls, onGo) {
    el.intro.innerHTML = '<div class="box"><small>OASIS · INTERPLANETARY FRONTIER</small><h1>FARPOINT</h1>' +
      '<p class="lede">You fly the <b>Larkspur</b>, a two-seat survey ship working out of Farpoint Station. Four worlds, a ringed giant, a field of ore and a derelict that has been calling for thirty years. Chart them. Find the stones of the Quiet. Answer the signal.</p>' +
      '<div class="cols"><div><h4>IN THE SHIP</h4><div class="keys">' + controls.ship + '</div></div><div><h4>ON FOOT</h4><div class="keys">' + controls.foot + '</div></div></div>' +
      '<button data-go class="go">LAUNCH</button><p class="fine">Controls are in the pause menu any time (Esc).</p></div>';
    el.intro.style.display = ''; requestAnimationFrame(function () { el.intro.classList.add('on'); });
    H._go = onGo;
  };
  H.introOpen = function () { return !!H._go; };
  H.startIntro = function () { var b = el.intro.querySelector('[data-go]'); if (b) b.click(); };

  /* flight readouts */
  H.flight = function (o) {
    el.spd.textContent = o.speed >= 10000 ? (o.speed / 1000).toFixed(1) + 'k' : Math.round(o.speed);
    el.altBox.style.display = o.alt == null ? 'none' : ''; if (o.alt != null) el.alt.textContent = o.alt >= 10000 ? (o.alt / 1000).toFixed(1) + 'k' : Math.round(o.alt);
    if (el.mode._t !== o.mode) { el.mode._t = o.mode; el.mode.innerHTML = o.mode; }
    el.flight.classList.toggle('on', !!o.show);
    el.reticle.classList.toggle('on', !!o.reticle);
  };
  H.cargo = function (html) { if (html !== lastStatus) { lastStatus = html; el.cargo.innerHTML = html; } };
  H.target = function (html) { if (el.target._h !== html) { el.target._h = html; el.target.innerHTML = html || ''; el.target.classList.toggle('on', !!html); } };
  H.fmtDist = function (d) { return d < 1000 ? Math.round(d) + ' m' : d < 1e6 ? (d / 1000).toFixed(d < 10000 ? 1 : 0) + ' km' : (d / 1e6).toFixed(2) + ' Mm'; };

  /* nav markers: [{key, x, y, behind, label, dist, cls}] in screen px */
  H.markers = function (list) {
    var seen = {};
    list.forEach(function (m) {
      seen[m.key] = 1; var e = markEls[m.key];
      if (!e) { e = markEls[m.key] = document.createElement('div'); e.className = 'fp-mk'; e.innerHTML = '<i></i><b></b><small></small>'; el.marks.appendChild(e); }
      e.className = 'fp-mk ' + (m.cls || '') + (m.behind ? ' edge' : '');
      e.style.transform = 'translate(' + m.x.toFixed(0) + 'px,' + m.y.toFixed(0) + 'px)';
      var lb = e.querySelector('b'), ds = e.querySelector('small');
      if (lb._t !== m.label) { lb._t = m.label; lb.textContent = m.label; }
      var dt = m.dist == null ? '' : H.fmtDist(m.dist); if (ds._t !== dt) { ds._t = dt; ds.textContent = dt; }
    });
    Object.keys(markEls).forEach(function (k) { if (!seen[k]) { markEls[k].remove(); delete markEls[k]; } });
  };

  H.scan = function (p, label) {
    if (p == null) { el.scan.classList.remove('on'); return; }
    el.scan.classList.add('on'); el.scan.querySelector('.fg').style.strokeDashoffset = (170 * (1 - p)).toFixed(1); el.scan.querySelector('small').textContent = label || '';
  };
  var cardT = 0;
  H.card = function (sub, title, kind, text) {
    el.card.querySelector('small').textContent = sub; el.card.querySelector('b').textContent = title; el.card.querySelector('em').textContent = kind; el.card.querySelector('p').textContent = text;
    el.card.classList.add('on'); clearTimeout(cardT); cardT = setTimeout(function () { el.card.classList.remove('on'); }, 7500);
  };
  var warnTxt = null;
  H.warn = function (t) { if (t === warnTxt) return; warnTxt = t; el.warn.textContent = t || ''; el.warn.classList.toggle('on', !!t); };
  H.heat = function (v) { el.heat.style.opacity = v.toFixed(3); };
  H.streaks = function (v) { el.streaks.style.opacity = v.toFixed(3); };

  /* panels */
  H.panel = function (html, cls) { el.panel.className = 'on ' + (cls || ''); el.panel.innerHTML = html; };
  H.closePanel = function () { el.panel.className = ''; el.panel.innerHTML = ''; };
  H.panelOpen = function () { return el.panel.classList.contains('on'); };
  H.esc = U.esc;
})();
