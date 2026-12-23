/* OASIS CITY · one name everywhere. The city is called OASIS CITY since 2026-12-23. The original game files (js/) are never edited, so the
   few places where they still write the old name are corrected here while the page runs: a rooftop sign, the wallet note and the error banner.
   Load after os/js/wallet.js and before js/game.js. Used by OASIS CITY and by the page of the original game (../neon-city/cyber-city.html). */
(function () {
  'use strict';
  var OLD = /NEON CITY|CYBER CITY/g, NEW = 'OASIS CITY';
  function fix(s) { return typeof s === 'string' ? s.replace(OLD, NEW) : s; }
  // signs are painted once while the city is being built; the page's normal drawing is put back afterwards
  var P = CanvasRenderingContext2D.prototype, fill = P.fillText, stroke = P.strokeText, measure = P.measureText;
  P.fillText = function () { arguments[0] = fix(arguments[0]); return fill.apply(this, arguments); };
  P.strokeText = function () { arguments[0] = fix(arguments[0]); return stroke.apply(this, arguments); };
  P.measureText = function (s) { return measure.call(this, fix(s)); };
  window.addEventListener('load', function () { P.fillText = fill; P.strokeText = stroke; P.measureText = measure; });
  // "Earned in ..." in the wallet history
  var W = window.OASIS && OASIS.wallet;
  if (W && W.earn) { var earn = W.earn; W.earn = function () { if (arguments.length > 1) arguments[1] = fix(arguments[1]); return earn.apply(W, arguments); }; }
  // the error banner
  document.addEventListener('DOMContentLoaded', function () {
    new MutationObserver(function (list, me) { var b = document.getElementById('oasis-err'); if (!b) return; me.disconnect(); function go() { var t = fix(b.textContent); if (t !== b.textContent) b.textContent = t; } go(); new MutationObserver(go).observe(b, { childList: true }); }).observe(document.body, { childList: true });
  });
  // arriving through a gate: the note about it has done its job
  try { var g = JSON.parse(sessionStorage.getItem('oasis.gate') || 'null'); if (g && g.to === 'neon-city') sessionStorage.removeItem('oasis.gate'); } catch (e) {}
})();
