/* =====================================================================================
   O-WORK STAYS OPEN · the Toolbox, Calendar and Personalise open over O-Work instead of closing it.
   The shell shows one window at a time, so opening the Toolbox used to put your file away. Here O-Work stays on screen,
   dimmed, under the small window. Esc, the X, a click beside the window or its button again brings you back to the
   same place in the same file. Whole-screen places (the O-Store, the Atlas, Huddle) still take over the screen.
   Loaded by os/work/work.js on the home screen and by os/shell/tray.js inside a world. shell.js stays as it is.
     OASIS.workOver.stays()    asked by O-Work's close(): true when only a small window is opening over it
     OASIS.workOver.back       true while O-Work's open() runs only because that window closed
     OASIS.workOver.hide       set by whoever registers O-Work: what to do when it really closes
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var sh = OASIS && OASIS.shell; if (!sh || OASIS.workOver) return;
  var SMALL = { tools: 1, calendar: 1, personalise: 1 }, doc = document, open = sh.open, close = sh.close, next = '', under = false, layer = null, shade = null, late = 0;
  var over = OASIS.workOver = { back: false, hide: function () {}, stays: function () { if (!SMALL[next]) return false; cover(); return true; } };

  function behind(on) { var f = layer.querySelector('iframe'); f.tabIndex = on ? -1 : 0; if (on) f.setAttribute('aria-hidden', 'true'); else f.removeAttribute('aria-hidden'); }   // not `inert`: that makes the page forget where the cursor was
  function cover() {
    under = true; clearTimeout(late); layer = doc.querySelector('.wk-layer'); layer.classList.add('open'); behind(true);       // still there, but Tab and the mouse stay with the window in front
    if (!shade) { shade = doc.createElement('div'); shade.className = 'wk-shade'; shade.addEventListener('pointerdown', function (e) { e.preventDefault(); e.stopPropagation(); sh.close(); }); layer.appendChild(shade); }
    shade.classList.add('on'); doc.body.style.setProperty('--wk-front', (parseInt(getComputedStyle(layer).zIndex, 10) || 80) + 2); doc.body.classList.add('wk-behind');
  }
  function uncover() { under = false; behind(false); shade.classList.remove('on'); late = setTimeout(function () { doc.body.classList.remove('wk-behind'); }, 400); }   // the window fades out in front
  function drop() { uncover(); clearTimeout(late); doc.body.classList.remove('wk-behind'); layer.classList.remove('open'); over.hide(); }
  function back() {
    uncover(); var snd = sh.sfx.open; sh.sfx.open = sh.sfx.close; over.back = true;      // it sounds like closing, because that is what you did
    try { open('work'); } finally { sh.sfx.open = snd; over.back = false; }               // the shell closes the window in front by itself
  }
  sh.open = function (id, arg) {
    if (under && id === 'work') return back();
    if (under && !SMALL[id]) drop();
    next = id; try { open(id, arg); } finally { next = ''; }
  };
  sh.close = function (switching) {
    if (!under) return close(switching);
    if (!switching) return back();
    close(true); setTimeout(function () { if (under && !sh.current()) drop(); }, 0);      // closed to make room for something that is not a shell window, such as Huddle
  };
})(window.OASIS);
