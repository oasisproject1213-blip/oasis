/* =====================================================================================
   OASIS · start-up
   Order: fonts -> stage -> world cards -> dock -> UI -> boot sequence.
   If WebGL is unavailable we say so plainly instead of showing a black screen.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  function fail(msg) {
    var b = document.getElementById('boot'); if (b) b.style.display = 'none';
    var f = document.getElementById('fatal'); f.hidden = false; f.querySelector('p').textContent = msg;
  }
  window.addEventListener('error', function (e) { console.error('[OASIS]', e.message); });

  function hasWebGL() { try { var c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } }

  function start() {
    if (typeof THREE === 'undefined') return fail('Three.js did not load (lib/three-r128/three.min.js is missing). Re-copy the OASIS folder.');
    if (!hasWebGL()) return fail('This browser has 3D graphics (WebGL) turned off. Use Chrome or Edge and turn on "Use graphics acceleration when available" in its settings.');
    var worlds = OASIS.worlds.all();
    if (!worlds.length) return fail('No worlds are registered. Check the <script src="worlds/…/world.js"> lines in OASIS.html.');

    var stage = OASIS.Stage(document.getElementById('stage'));
    var cardCanvases = worlds.map(function (w) { return OASIS.makeCard(w); });
    var dock = OASIS.Dock(stage, worlds);
    OASIS.ui.setWorlds(worlds);
    OASIS.ui.init(dock, cardCanvases);
    OASIS.ui.focus(0);
    OASIS.boot(dock, function () { dock.enable(); if (OASIS.accountUI) OASIS.accountUI.afterBoot(); });
    OASIS.stage = stage; OASIS.dock = dock;
  }

  // wait for the pixel font so card titles are drawn in it (but never more than 2.5 s)
  var fontsReady = (document.fonts && document.fonts.load)
    ? Promise.all(['700 64px "Pixelify Sans"', '400 20px "Pixelify Sans"', '500 25px "Space Grotesk"'].map(function (f) { return document.fonts.load(f); }))
    : Promise.resolve();
  Promise.race([fontsReady, new Promise(function (r) { setTimeout(r, 2500); })]).then(start, start);
})(window.OASIS);
