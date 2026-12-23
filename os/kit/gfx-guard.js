/* =====================================================================================
   OASIS graphics guard: a world never stays silently black.
   Opt in per page: <script src="../../os/kit/gfx-guard.js"></script> BEFORE three.min.js.

   The browser can take the 3D connection away from a page (graphics chip reset, or out of graphics memory
   after several heavy worlds). Nothing a running world holds survives that, so the guard restarts the world
   from its last save, at most twice in three minutes, and after that says what happened and lets you choose.
   It also hands the graphics memory back the moment you leave, so the next world starts with all of it.

   Optional, set before this script:  window.OASIS_GUARD = { home: '../../OASIS.html', lighter: function () {} }
     lighter()  saves lighter graphics settings; used by the "Lighter graphics" button (kit worlds: Graphics quality = Low)

   And it remembers how large a picture this computer could draw smoothly in this world (kit worlds, render resolution on Auto),
   and starts there next time, instead of starting full size and stepping down through several slow seconds on every visit.
   The first visit on graphics built into the processor starts at 75%. The kit goes on adjusting from there, up as well as down.
     pace: false   leaves the size alone. DIGITAL WILDS drives its own size, so it is left out
   ===================================================================================== */
(function () {
  'use strict';
  var cfg = window.OASIS_GUARD || {}, KEY = 'oasis.gfxguard:' + location.pathname, WINDOW = 180000, MAX = 2;
  var leaving = false, handled = false, held = [];

  function recent() { var a = []; try { a = JSON.parse(sessionStorage.getItem(KEY)) || []; } catch (e) {} return a.filter(function (t) { return Date.now() - t < WINDOW; }); }
  function remember(a) { try { sessionStorage.setItem(KEY, JSON.stringify(a)); return true; } catch (e) { return false; } }
  function restart() { leaving = true; location.reload(); }

  function panel(title, text, buttons) {
    function draw() {
      var old = document.getElementById('oasis-guard'); if (old) old.remove();
      if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
      var d = document.createElement('div'); d.id = 'oasis-guard'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-label', title);
      d.style.cssText = 'position:fixed;inset:0;z-index:2147483600;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;background:#07070c;color:#f4f6fb;font:400 16px/1.5 "Space Grotesk",system-ui,sans-serif;cursor:default';
      var h = document.createElement('div'); h.textContent = title; h.style.cssText = 'font-size:24px;font-weight:600'; d.appendChild(h);
      var p = document.createElement('div'); p.textContent = text; p.style.cssText = 'max-width:480px;color:#b9bfcc'; d.appendChild(p);
      if (buttons) {
        var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:8px';
        buttons.forEach(function (b, i) {
          var el = document.createElement('button'); el.type = 'button'; el.textContent = b[0]; el.onclick = b[1];
          el.style.cssText = 'padding:11px 20px;border-radius:999px;font:500 15px/1 inherit;font-family:inherit;cursor:pointer;border:1px solid ' + (i ? 'rgba(255,255,255,.28);background:transparent;color:#f4f6fb' : '#f4f6fb;background:#f4f6fb;color:#0a0a10');
          row.appendChild(el); if (!i) setTimeout(function () { el.focus(); }, 0);
        });
        d.appendChild(row);
      }
      document.body.appendChild(d);
    }
    if (document.body) draw(); else document.addEventListener('DOMContentLoaded', draw);
  }
  function choices() {
    var b = [['Try again', function () { remember([]); restart(); }]];
    var lighter = cfg.lighter || (window.OASIS && OASIS.Kit && OASIS.settings && function () { OASIS.settings.set('gfx', 'low'); });
    if (lighter) b.push(['Lighter graphics', function () { try { lighter(); } catch (e) {} remember([]); restart(); }]);
    b.push(['Back to OASIS', function () { leaving = true; location.href = cfg.home || '../../OASIS.html'; }]);
    return b;
  }
  function lost() {
    if (leaving || handled) return; handled = true;
    var a = recent();
    if (a.length < MAX && remember(a.concat(Date.now()))) {
      panel('Restarting the graphics', 'This computer dropped the 3D picture. Reopening the world from your last save.');
      setTimeout(restart, 1200);
    } else panel('The 3D picture keeps stopping', 'The graphics chip has run out of room or stopped responding. Closing other heavy tabs helps. Your progress up to the last save is safe.', choices());
  }

  // every page with a world on it also has the silver bar (os/shell/tray.js). `tray: false` leaves it out
  var here = document.currentScript && document.currentScript.src;
  if (here && cfg.tray !== false) document.addEventListener('DOMContentLoaded', function () { var s = document.createElement('script'); s.src = here.replace(/kit\/gfx-guard\.js.*$/, 'shell/tray.js'); document.head.appendChild(s); });

  var getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type) {
    var gl = getContext.apply(this, arguments);
    // only canvases on the page: worlds also make small throwaway ones to test what the graphics chip can do
    if (/^(webgl2?|experimental-webgl)$/.test(type) && this.isConnected) {
      if (gl && held.indexOf(gl) < 0) {
        held.push(gl);
        // first listener on the canvas: a release on the way out must not look like a crash to the game
        this.addEventListener('webglcontextlost', function (e) { if (leaving) { e.stopImmediatePropagation(); return; } e.preventDefault(); setTimeout(lost, 0); });
      } else if (!gl && !held.length) setTimeout(function () { if (!held.length && !handled) { handled = true; panel('3D graphics are not available', 'The browser could not start 3D graphics. Close other heavy tabs, or restart the browser, then try again.', choices()); } }, 0);
    }
    return gl;
  };
  window.addEventListener('pagehide', function () {
    leaving = true;
    held.forEach(function (gl) { var x = !gl.isContextLost() && gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); });
  });
  // the size that ran smoothly last time
  var PACE = 'oasis.pace:' + location.pathname, paced = null, calm = 0;
  function onAuto() { var v = window.OASIS && OASIS.settings && OASIS.settings.get('renderScale'); return v === 'auto' || v == null; }
  function pace() {
    var K = window.OASIS && OASIS.Kit, st = K && K.stage; if (!st || !K.gpuName) return;
    if (!paced) {
      paced = st; var k = 0; try { var m = JSON.parse(localStorage.getItem(PACE)); if (m && m.gpu === K.gpuName && Math.abs(m.px / (innerWidth * innerHeight) - 1) < 0.35) k = m.k; } catch (e) {}
      if (!k && /intel(?!.*arc)|iris|radeon\(tm\) graphics|radeon graphics|vega \d|mali|adreno|powervr/i.test(K.gpuName)) k = 0.75;
      // setting a fixed size and then Auto again leaves the kit adjusting from that size; neither is saved
      if (k && k < st.scale && onAuto()) { OASIS.emit('settings', { key: 'renderScale', value: k, _pace: true }); OASIS.emit('settings', { key: 'renderScale', value: 'auto', _pace: true }); }
      return;
    }
    if (document.hidden || st.busy || !onAuto()) return;
    calm = st.fps > 44 ? calm + 1 : 0;
    if (calm >= 5) { calm = 0; try { localStorage.setItem(PACE, JSON.stringify({ k: Math.round(st.scale * 100) / 100, gpu: K.gpuName, px: innerWidth * innerHeight })); } catch (e) {} }
  }
  if (cfg.pace !== false && !/\/digital-wilds\//.test(location.pathname)) setInterval(pace, 1000);
  // came back with the browser's Back button to a frozen copy of the page, whose graphics are gone
  window.addEventListener('pageshow', function (e) { if (e.persisted) restart(); });
})();
