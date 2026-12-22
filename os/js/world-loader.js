/* OASIS world loading screen helper: fills in a brand tagline. The page's bridge script calls
   OASIS.loaderDone() when the world is ready. */
(function (OASIS) {
  var el = document.getElementById('oasis-loader');
  if (!el) return;
  var t = OASIS.taglines[Math.floor(Math.random() * OASIS.taglines.length)];
  el.querySelector('.tip').textContent = t[0] + ' ' + t[1];
  OASIS.loaderDone = function () { el.classList.add('done'); setTimeout(function () { el.remove(); }, 1000); };
})(window.OASIS);
