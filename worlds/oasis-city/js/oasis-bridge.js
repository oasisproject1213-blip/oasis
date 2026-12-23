/* =====================================================================================
   NEON CITY  <->  OASIS bridge (loaded after the game; the game code itself is unchanged)
   - removes the OASIS loading screen once the city has drawn its first frames
   - "◂ OASIS" button back to the OS, plus a live OASIS Credits chip
   - converts NEON CITY cash you EARN into OASIS Credits: $100 = 1 OC (spending cash never costs OC)
   - shows a visible banner if something breaks, instead of a silent black screen
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var RATE = 100, DAILY_CAP = 1500;
  function K(k) { return OASIS.account ? OASIS.account.key(k) : k; }   // per O-Account

  // 1. loading screen off after two real frames
  function ready() { requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(OASIS.loaderDone || function () {}, 250); }); }); }
  if (document.readyState === 'complete') ready(); else window.addEventListener('load', ready);

  // 2. return button + credits chip
  var css = document.createElement('style');
  css.textContent =
    '#oasis-dock{position:fixed;z-index:2147483000;right:14px;top:calc(env(safe-area-inset-top,0px) + 58px);display:flex;gap:6px;font:500 12px/1 "Pixelify Sans",monospace;letter-spacing:.12em}' +
    '#oasis-dock a,#oasis-dock span{display:inline-flex;align-items:center;gap:7px;height:30px;padding:0 12px;border-radius:999px;color:#f4f6fb;text-decoration:none;background:rgba(8,8,14,.6);border:1px solid rgba(255,255,255,.16);backdrop-filter:blur(8px)}' +
    '#oasis-dock a:hover{background:rgba(30,30,44,.85)}' +
    '#oasis-dock i{width:12px;height:12px;border-radius:50%;background:conic-gradient(#ff6ad5,#ffd36e,#7dffb2,#6fd6ff,#9a7dff,#ff6ad5)}' +
    '#oasis-err{position:fixed;z-index:2147483001;left:50%;bottom:16px;transform:translateX(-50%);max-width:min(640px,92vw);font:500 13px/1.45 system-ui,sans-serif;color:#fff;background:#3a0d14;border:1px solid #ff6b81;border-radius:10px;padding:10px 14px;display:none}';
  document.head.appendChild(css);
  var bar = document.createElement('div'); bar.id = 'oasis-dock';
  bar.innerHTML = '<a href="index.html" title="NEON CITY open world" id="oasis-ow">◂ OPEN WORLD</a><a href="../../OASIS.html" title="Back to OASIS" id="oasis-back">◂ OASIS</a><span title="OASIS Credits (shared by every world)"><i></i><b id="oasis-oc"></b></span>';
  document.body.appendChild(bar);
  document.getElementById('oasis-back').addEventListener('click', function () { try { sessionStorage.setItem('oasis.returning', '1'); } catch (e) {} });
  function showOC() { document.getElementById('oasis-oc').textContent = Math.round(OASIS.wallet.balance()).toLocaleString('en-IN') + ' OC'; }
  showOC(); OASIS.on('wallet', showOC);

  // 3. cash -> OASIS Credits. `cash` is NEON DRIVE's own top-level variable.
  function readCash() { try { return typeof cash === 'number' ? cash : null; } catch (e) { return null; } } // eslint-disable-line no-undef
  var seen = OASIS.store.get(K('neon.cashSeen'), null), pending = OASIS.store.get(K('neon.pending'), 0);
  setInterval(function () {
    var c = readCash(); if (c == null) return;
    if (seen == null || c < seen) { seen = c; OASIS.store.set(K('neon.cashSeen'), seen); return; } // first run or money spent
    if (c > seen) {
      pending += c - seen; seen = c;
      var oc = Math.floor(pending / RATE);
      var dayKey = K('neon.ocToday.') + OASIS.util.today(), today = OASIS.store.get(dayKey, 0);
      oc = Math.min(oc, DAILY_CAP - today);
      if (oc > 0 && OASIS.wallet.earn(oc, 'Earned in NEON CITY', 'neon-city')) { pending -= oc * RATE; OASIS.store.set(dayKey, today + oc); }
      if (today + Math.max(oc, 0) >= DAILY_CAP) pending = 0;
      OASIS.store.set(K('neon.cashSeen'), seen); OASIS.store.set(K('neon.pending'), pending);
    }
  }, 1000);

  // 4. visible errors
  var shown = 0;
  function report(msg) {
    var b = document.getElementById('oasis-err');
    if (!b) { b = document.createElement('div'); b.id = 'oasis-err'; b.setAttribute('role', 'alert'); document.body.appendChild(b); }
    if (shown++ < 3) { b.textContent = 'NEON CITY hit an error: ' + msg + ' (the game may keep running; press F12 for details)'; b.style.display = 'block'; }
  }
  window.addEventListener('error', function (e) { if (e.target && e.target !== window && e.target.src) report('could not load ' + e.target.src); else report(e.message || 'unknown error'); }, true);
})(window.OASIS);
