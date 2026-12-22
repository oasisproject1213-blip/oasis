/* =====================================================================================
   BOOT SEQUENCE  ·  the first 5 seconds
   1. The holographic Möbius logo fades up out of black, spinning.
   2. "welcome to / the future" (brand book copy), then the OASIS wordmark fades in letter by letter.
   3. "press any key". That first key/click unlocks audio (browser rule), plays the boot swell,
      and the logo itself unfolds into the Möbius dock while the world cards fly in.
   Coming back from a world skips to a short version. Any key/click skips ahead.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  OASIS.boot = function (dock, done) {
    var root = document.getElementById('boot');
    var cover = root.querySelector('.cover'), small = root.querySelector('.small'), big = root.querySelector('.big');
    var word = root.querySelector('.word'), press = root.querySelector('.press'), bar = root.querySelector('.progress i');
    var returning = false;
    try { returning = sessionStorage.getItem('oasis.returning') === '1'; sessionStorage.removeItem('oasis.returning'); } catch (e) {}
    if (OASIS.settings.get('bootStyle') === 'quick') returning = true;
    var line = OASIS.taglines[0];   // the brand line only; the rotating jokes read as filler at start-up
    small.textContent = line[0].charAt(0).toUpperCase() + line[0].slice(1); big.textContent = line[1];
    word.innerHTML = 'oasis'.split('').map(function (c) { return '<span>' + c + '</span>'; }).join('');

    var arrive = window.OASIS_ARRIVE && document.getElementById('arrive');
    var spans = word.querySelectorAll('span');
    var timers = [], state = 'intro', start = performance.now(), introK = 0, unfolding = false, finished = false;
    function at(ms, fn) { timers.push(setTimeout(fn, ms)); }
    function progress(p) { bar.style.width = Math.round(p * 100) + '%'; }

    /* out of the opening (os/opening): the flight ended on this same sky with a ring of light in the middle. Let its last
       picture fade off the running sky, so the ring becomes the Möbius, then let the worlds out of it */
    if (arrive) {
      root.style.display = 'none'; dock.setIntro(0); state = 'arrive'; var n = 0;
      (function live() { if (++n < 5) return requestAnimationFrame(live); at(250, function () { arrive.classList.add('off'); }); at(2100, function () { unfold(); }); at(3200, function () { arrive.remove(); document.documentElement.classList.remove('arriving'); }); })();
      return;
    }

    at(60, function () { cover.style.opacity = 0; progress(0.35); });
    at(returning ? 60 : 600, function () { small.classList.add('on'); big.classList.add('on'); progress(0.6); });
    for (var i = 0; i < spans.length; i++) (function (s, k) { at(returning ? 100 + k * 50 : 1700 + k * 110, function () { s.classList.add('on'); }); })(spans[i], i);
    at(returning ? 420 : 2500, function () { progress(1); if (returning) unfold(); else { press.classList.add('on'); state = 'wait'; } });
    at(9000, function () { if (state === 'wait') unfold(); });   // nobody pressed anything: carry on silently

    function unfold() {
      if (unfolding) return; unfolding = true; state = 'unfold';
      if (!arrive) timers.forEach(clearTimeout);
      cover.style.opacity = 0;
      Array.prototype.forEach.call(spans, function (s) { s.classList.add('on'); });
      OASIS.sound.boot();
      root.classList.add('gone');
      document.body.classList.add('shell-on');
      var t0 = performance.now(), dur = OASIS.settings.get('reducedMotion') ? 400 : arrive ? 3000 : 1900;
      (function step(now) {
        var k = Math.min(1, (now - t0) / dur);
        dock.setIntro(k * 1.35);   // >1 lets the card fade-ins finish
        if (k < 1) requestAnimationFrame(step);
        else { root.style.display = 'none'; dock.setIntro(1.35); if (!finished) { finished = true; done(); } }
      })(t0);
      setTimeout(function () { OASIS.sound.tick(0); }, dur * 0.55);
    }
    function onInput(e) {
      if (state === 'intro' || state === 'wait') {
        if (e && e.type === 'keydown' && (e.key === 'F11' || e.key === 'F12')) return;
        unfold();
      }
    }
    window.addEventListener('pointerdown', onInput);
    window.addEventListener('keydown', onInput);
    dock.setIntro(0);
  };
})(window.OASIS);
