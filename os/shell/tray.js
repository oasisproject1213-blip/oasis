/* =====================================================================================
   THE SILVER BAR, EVERYWHERE · one script that gives a page the whole bar and its manners.
     <script src="…/os/shell/tray.js"></script>      last on the page (os/kit/gfx-guard.js adds it to worlds by itself)

   What it does
   - The bar is on the page. Whatever it needs that the page has not loaded (settings, account, credits, the shell and its
     windows, Huddle) is loaded here, so a page needs only this line.
   - All its buttons are there: Home, Atlas, O-Store, Calendar, Toolbox, Huddle, O-Work, Personalise.
   - On the home screen it is open. The moment you open anything (a world, a window, the store, O-Work, Huddle, your account)
     it closes to its small arrow, and it opens again when you are back on the home screen.
   - Everywhere else it rests as the small arrow. Press it to open the bar; use a button or click the world and it closes.
   shell.js and shell.css stay as they are (LAND OF THE GODS uses them on its own and does not load this file).

   Optional, set before this script:  window.OASIS_TRAY = { bottom: 18, side: 'left' }   where the page has room for it
   ===================================================================================== */
(function () {
  'use strict';
  if (window.OASIS_BAR) return;
  var doc = document, cfg = window.OASIS_TRAY || {}, src = (doc.currentScript && doc.currentScript.src) || '', BASE = src.replace(/os\/shell\/tray\.js.*$/, '');
  var bar = window.OASIS_BAR = {};

  function css(path) { if (doc.querySelector('link[href*="' + path + '"]')) return; var l = doc.createElement('link'); l.rel = 'stylesheet'; l.href = BASE + path; doc.head.appendChild(l); }
  function load(list, done) {
    var it = list.shift(); if (!it) return done(); if (it[1]()) return load(list, done);
    var s = doc.createElement('script'); s.src = BASE + it[0]; s.onload = s.onerror = function () { load(list, done); }; doc.head.appendChild(s);
  }
  function has(name) { return function () { return !!(window.OASIS && window.OASIS[name]); }; }

  function begin() {
    var own = !has('shell')();                      // a page that never had the bar
    if (own) css('os/shell/shell.css');
    var after = function () { return !own; };       // the shell's windows come with it
    load([['os/js/core.js', has('settings')], ['os/js/account.js', has('account')], ['os/js/wallet.js', has('wallet')], ['os/shell/shell.js', has('shell')],
      ['os/shell/tools.js', after], ['os/shell/calendar.js', after], ['os/shell/personalise.js', after], ['os/shell/extras.js', after], ['apps/huddle/bridge.js', has('huddle')]], function () { if (has('shell')()) ready(own); });
  }

  function ready(own) {
    var OASIS = window.OASIS, sh = OASIS.shell, S = OASIS.settings, tray = doc.getElementById('o-tray'), n = 0;
    if (!tray || !tray.parentNode) { return void setTimeout(function () { ready(own); }, 100); }
    var rail = tray.querySelector('.o-rail'), arrow = tray.querySelector('.o-toggle'), tip = arrow.querySelector('.o-tip'), kept = false, was = false;

    var st = doc.createElement('style');
    st.textContent = '#o-tray{z-index:' + (own ? 2147483300 : 85) + '}#o-tray.open .o-rail{max-width:760px}#o-tray{display:flex!important}' +
      // it closes softly, but at once
      '#o-tray:not(.open) .o-ico:not(.o-toggle){animation-play-state:paused}#o-tray:not(.open) .o-rail .o-face,#o-tray:not(.open) .o-rail::before{animation-play-state:paused}' +
      '#o-tray:not(.open) .o-rail{visibility:hidden;transition:max-width .45s var(--o-ease),opacity .25s var(--o-ease),transform .45s var(--o-ease),padding .45s var(--o-ease),margin .45s var(--o-ease),visibility 0s linear .45s}' +
      '#o-tray:not(.open){pointer-events:none}#o-tray:not(.open) .o-toggle{pointer-events:auto}' +
      (own ? '.o-win,.o-sheet,.o-full{z-index:2147483200}.o-modal{z-index:2147483400}.o-toasts{z-index:2147483500}#huddle-layer{z-index:2147483100!important}#oasis-loader{z-index:2147483600!important}' : '') +
      (cfg.bottom != null ? '#o-tray{bottom:' + (+cfg.bottom) + 'px}' : '') + (cfg.side === 'left' ? '#o-tray{right:auto;left:18px;flex-direction:row-reverse}' : '');
    doc.head.appendChild(st);

    /* ------------------------------------------------ the buttons a page may be missing */
    function add(id, glyph, name, before, delay, click) {
      if (rail.querySelector('[data-app="' + id + '"]')) return; var d = doc.createElement('div'); d.innerHTML = OASIS.metalIcon('o-big', glyph, name, id, delay); var b = d.firstChild;
      rail.insertBefore(b, rail.querySelector('[data-app="' + before + '"]') || null); if (click) b.addEventListener('click', function (e) { e.stopPropagation(); click(); });
    }
    function home(hash) { try { sessionStorage.setItem('oasis.returning', '1'); } catch (e) {} location.href = BASE + 'OASIS.html' + (hash || ''); }
    var ATLAS = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2"/><path d="M3 14.8C1.8 12 6 8.2 11.4 6.4S21.600 5.600 21.400 8.600 17.600 15.400 12.200 17.400 3.900 17.300 3 14.800z"/><circle class="f" cx="19.600" cy="6.800" r="1.500"/></svg>';
    var WORK = '<svg viewBox="0 0 24 24"><path d="M13.5 4H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5.5"/><path d="M18.6 3.6a1.7 1.7 0 0 1 2.4 2.4l-7.5 7.5-3.2.8.8-3.2zM8.5 17h5"/></svg>';
    if (!sh.home) {
      if (!OASIS.work) {        // O-Work opens over the world, as it does over the home screen
        css('os/work/work.css'); var frame = null, tell = function (m) { try { frame.contentWindow.postMessage(m, '*'); } catch (e) {} }, focus = function () { setTimeout(function () { if (sh.current() === 'work') try { frame.focus(); frame.contentWindow.focus(); tell({ owork: 'cursor' }); } catch (e) {} }, 60); }, hide = function () { tell({ owork: 'hidden' }); };
        load([['os/work/over.js', has('workOver')]], function () { if (OASIS.workOver) OASIS.workOver.hide = hide; });        // the Toolbox opens over O-Work, not instead of it
        sh.app('work', { title: 'O-Work', kind: 'full',
          build: function (el, layer) { layer.classList.add('wk-layer'); frame = doc.createElement('iframe'); frame.title = 'O-Work'; frame.setAttribute('allow', 'clipboard-read; clipboard-write; fullscreen'); frame.src = BASE + 'os/work/index.html'; el.appendChild(frame); },
          open: function () { if (!(OASIS.workOver && OASIS.workOver.back)) tell({ owork: 'shown' }); focus(); },
          close: function () { if (OASIS.workOver && OASIS.workOver.stays()) return; hide(); try { window.focus(); } catch (e) {} } });
        window.addEventListener('message', function (e) { if (frame && e.source === frame.contentWindow && e.data && e.data.owork === 'close' && sh.current() === 'work') sh.close(); });
        OASIS.work = { open: function () { sh.open('work'); }, close: function () { if (sh.current() === 'work') sh.close(); } };
      }
      add('work', WORK, 'O-Work', 'personalise', 1.5);
      // the Atlas is part of most worlds. Where it is not, its button opens it on the home screen
      setTimeout(function () { if (!OASIS.Atlas && !OASIS.atlasLater) add('atlas', ATLAS, 'Atlas (home screen)', 'store', 0.4, function () { home('#atlas'); }); }, 4000);
    }

    /* ------------------------------------------------ open on the home screen, closed the moment something opens */
    function busy() { return sh.isOpen() || !!(OASIS.huddle && OASIS.huddle.isOpen()) || !!doc.querySelector('.reveal.open,.panel.open,.o-modal.open'); }
    function set(open) { if (tray.classList.contains('open') !== open) tray.classList.toggle('open', open); tip.textContent = open ? 'Hide tray' : 'Show tray'; arrow.setAttribute('aria-label', tip.textContent); arrow.setAttribute('aria-expanded', open); }
    function look() { var b = busy(); if (b === was) return; was = b; set(!b && sh.home && !kept); }
    bar.open = function () { set(true); }; bar.close = function () { set(false); };
    ['tray.open.home', 'tray.open.world'].forEach(function (k) { try { if (OASIS.store.get(k, null) != null) OASIS.store.set(k, null); } catch (e) {} });   // it no longer remembers: the rule above decides
    set(!!sh.home && S.get('trayStartOpen') !== false && !busy()); was = busy();
    arrow.addEventListener('click', function (e) {          // before shell.js, which would also close the window you are using
      e.stopImmediatePropagation(); var open = !tray.classList.contains('open'); set(open); if (sh.home && !busy()) kept = !open; if (sh.sfx) sh.sfx.tap(); arrow.blur();
    }, true);
    rail.addEventListener('click', function (e) { var b = e.target.closest('.o-ico'); if (!b) return; b.blur(); setTimeout(function () { if (!sh.home || busy()) set(false); was = busy(); }, 0); }, true);
    OASIS.on('shell-modal', function (on) { setTimeout(function () { if (on) { set(false); was = true; if (doc.pointerLockElement && doc.exitPointerLock) doc.exitPointerLock(); } else look(); }, 0); });
    doc.addEventListener('pointerdown', function (e) { if (tray.classList.contains('open') && !e.target.closest('#o-tray') && (!sh.home || busy())) set(false); }, true);
    if (sh.home) {
      var eye = new MutationObserver(look); Array.prototype.forEach.call(doc.querySelectorAll('.reveal,.panel'), function (el) { eye.observe(el, { attributes: true, attributeFilter: ['class'] }); });
      new MutationObserver(function (l) { l.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, function (el) { if (el.classList && el.classList.contains('o-modal')) { eye.observe(el, { attributes: true, attributeFilter: ['class'] }); look(); } }); }); }).observe(doc.body, { childList: true });
      Array.prototype.forEach.call(doc.querySelectorAll('.o-modal'), function (el) { eye.observe(el, { attributes: true, attributeFilter: ['class'] }); });
      if (/^#(atlas|work|huddle)$/.test(location.hash)) { var go = location.hash.slice(1); history.replaceState(null, '', location.pathname + location.search); setTimeout(function () { if (go === 'huddle') { if (OASIS.huddle) OASIS.huddle.open(); } else sh.open(go); }, 2600); }
    }
    // a page that was made without the bar must not take clicks on it as its own (steering, shooting, dragging)
    if (own) ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'wheel', 'touchstart', 'touchmove', 'touchend', 'contextmenu'].forEach(function (ev) {
      doc.body.addEventListener(ev, function (e) { if (e.target.closest && e.target.closest('#o-tray,.o-win,.o-sheet,.o-full,.o-modal,#huddle-layer')) e.stopPropagation(); }, { passive: true });
    });
    /* a page may already have something of its own in that corner (OASIS CITY has a row of buttons): the bar then rests just above it */
    var base = parseFloat(getComputedStyle(tray).bottom) || 18;
    function room() {
      if (sh.home || cfg.bottom != null || tray.classList.contains('open') || busy() || doc.hidden) return;
      tray.style.bottom = base + 'px'; var r = arrow.getBoundingClientRect(), top = innerHeight; if (!r.width) return;
      [[2, 2], [r.width - 2, 2], [r.width / 2, r.height / 2], [2, r.height - 2], [r.width - 2, r.height - 2]].forEach(function (p) {
        doc.elementsFromPoint(r.left + p[0], r.top + p[1]).forEach(function (el) {
          if (el.closest('#o-tray,.o-toasts')) return; var f = el, b; while (f && f !== doc.body && getComputedStyle(f).position !== 'fixed') f = f.parentElement;
          if (!f || f === doc.body) return; b = el.getBoundingClientRect(); if (b.width * b.height > innerWidth * innerHeight * 0.12 || b.width < 8) return; top = Math.min(top, b.top); });
      });
      if (top < innerHeight) tray.style.bottom = Math.min(innerHeight * 0.4, innerHeight - top + 10) + 'px';
    }
    if (!sh.home) { setTimeout(room, 1500); setInterval(room, 4000); window.addEventListener('resize', room); }
    bar.ready = true;
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', begin); else begin();
})();
