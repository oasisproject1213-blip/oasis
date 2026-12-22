/* =====================================================================================
   HUDDLE BRIDGE · loaded by OASIS pages (OASIS.html and worlds), after the shell scripts.
   - Adds the Huddle icon to the silver tray (Alt+H also opens it).
   - Opens Huddle inside OASIS (tray icon toggles it; Esc or Huddle's Home button closes it) and
     adds the Möbius Home button to the tray.
   - Shows Huddle invites and messages as OASIS toasts, with a Join button for invites.
   - Lets Huddle open a world here when you accept an invite, and capture a screenshot of
     this page for "Share screenshot".
   Talks to Huddle over a BroadcastChannel; does nothing if the OASIS shell is not loaded.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  if (!OASIS || !OASIS.shell) return;
  var doc = document, shell = OASIS.shell, g = window, S = OASIS.settings;
  var BASE = shell.base || '';
  var URL_ = BASE + 'apps/huddle/index.html';
  var ID = Math.random().toString(36).slice(2, 10), active = Date.now(), status = {}, lastFrom = '', want = '';
  var bc = null; try { bc = new BroadcastChannel('oasis-huddle-bridge'); } catch (e) { return; }
  function post(m) { try { bc.postMessage(m); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  ['pointerdown', 'keydown', 'focus'].forEach(function (ev) { window.addEventListener(ev, function () { active = Date.now(); }, true); });

  var GLYPH = '<svg viewBox="0 0 24 24"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h7A2.5 2.5 0 0 1 16 6.5v4a2.5 2.5 0 0 1-2.5 2.5H9l-3.5 3v-3A2.5 2.5 0 0 1 4 10.5z"/><path d="M18.5 8.5A2 2 0 0 1 20 10.4V14a2 2 0 0 1-2 2v2.5L15 16h-3"/></svg>';

  /* ---------------------------------------------------------------- Huddle lives INSIDE OASIS, like any OS app
     A layer above the desktop (the silver tray stays on top). Closing it only hides it, so a call
     keeps running while you use the home screen. Loading a world is a new page, which ends calls. */
  var css = doc.createElement('style');
  css.textContent =
    '#huddle-layer{position:fixed;z-index:69;left:14px;top:14px;right:14px;bottom:calc(var(--s,54px) + 34px);border-radius:26px;overflow:hidden;' +
    'box-shadow:0 30px 90px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.08);opacity:0;transform:translateY(26px) scale(.965);transform-origin:85% 100%;pointer-events:none;visibility:hidden;' +
    'transition:opacity .34s cubic-bezier(.2,.9,.25,1),transform .5s cubic-bezier(.2,1.25,.3,1),visibility 0s linear .5s;background:#1a1412}' +
    '#huddle-layer.open{opacity:1;transform:none;pointer-events:auto;visibility:visible;transition:opacity .3s cubic-bezier(.2,.9,.25,1),transform .55s cubic-bezier(.2,1.3,.3,1),visibility 0s}' +
    '#huddle-layer iframe{width:100%;height:100%;border:0;display:block;background:transparent}' +
    '.o-reduced #huddle-layer{transition:none}' +
    '[data-oasis-home]{--m0:#030304;--m1:#1c1e23;--m2:#6d727c;--m3:#0c0d10;--m4:#33363d;--eng:#e8ebf2;--engl:rgba(0,0,0,.85)}' +
    '[data-oasis-home] .o-face{background:radial-gradient(circle at 35% 28%,#3a3d45 0%,#141519 45%,#030304 100%)!important}' +
    '[data-oasis-home] .o-face canvas{position:relative;width:86%!important;height:86%!important;filter:drop-shadow(0 0 3px rgba(150,120,255,.45))}';
  doc.head.appendChild(css);
  var layer = null, frame = null, isOpen = false;
  function ensureLayer(hash) {
    if (layer) return;
    layer = doc.createElement('div'); layer.id = 'huddle-layer'; layer.setAttribute('role', 'dialog'); layer.setAttribute('aria-label', 'Huddle');
    frame = doc.createElement('iframe');
    frame.setAttribute('allow', 'microphone; camera; display-capture; autoplay; clipboard-read; clipboard-write; fullscreen');
    frame.title = 'Huddle';
    frame.src = URL_ + '?embed' + (hash || '');
    layer.appendChild(frame); doc.body.appendChild(layer);
  }
  /* let Huddle know when it can be seen, so it only marks messages read when you really see them */
  function tell(what) { try { frame.contentWindow.postMessage({ huddle: what }, '*'); } catch (e) {} }
  function openHuddle(hash) {
    if (shell.isOpen()) shell.close(true);
    ensureLayer('#open');
    isOpen = true; tell('shown'); layer.classList.add('open'); if (btn) btn.classList.add('on');
    if (hash === '#chat' && lastFrom) post({ cmd: 'open-chat', handle: lastFrom });
    if (hash === '#friends') post({ cmd: 'open-chat', handle: '' });
    requestAnimationFrame(function () { try { frame.contentWindow.focus(); } catch (e) {} });
    shell.sfx && shell.sfx.open && shell.sfx.open();
    OASIS.emit('shell-modal', true);
  }
  function closeHuddle(quiet) {
    if (!isOpen) return; isOpen = false; tell('hidden');
    layer.classList.remove('open'); if (btn) btn.classList.remove('on');
    if (!quiet) { shell.sfx && shell.sfx.close && shell.sfx.close(); OASIS.emit('shell-modal', false); }
    try { window.focus(); } catch (e) {}
  }
  OASIS.huddle = { open: openHuddle, close: closeHuddle, isOpen: function () { return isOpen; }, toggle: function () { if (isOpen) closeHuddle(); else openHuddle(); } };
  OASIS.on('shell-modal', function (on) { if (on && isOpen && shell.isOpen()) closeHuddle(true); });
  window.addEventListener('message', function (e) {
    var d = e.data; if (!d || !frame || e.source !== frame.contentWindow) return;
    if (d.huddle === 'close') closeHuddle();
    if (d.huddle === 'ready') { if (isOpen) tell('shown'); if (want) { post({ cmd: 'open-chat', handle: want }); want = ''; } }
    if (d.huddle === 'show' && !isOpen) openHuddle();
    if (d.huddle === 'account-changed') { try { sessionStorage.setItem('oasis.huddle.reopen', '1'); sessionStorage.setItem('oasis.returning', '1'); } catch (er) {} location.reload(); }
    if (d.huddle === 'home') { closeHuddle(); goHome(); }
  });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && isOpen) { e.preventDefault(); e.stopImmediatePropagation(); closeHuddle(); } }, true);

  /* ---------------------------------------------------------------- Home: back to the OASIS home screen */
  function goHome() {
    if (shell.home) { if (shell.isOpen()) shell.close(); closeHuddle(); return; }
    try { sessionStorage.setItem('oasis.returning', '1'); } catch (e) {}
    location.href = BASE + 'OASIS.html';
  }
  OASIS.goHome = goHome;
  var HOME_GLYPH = '<svg viewBox="0 0 24 24"><path d="M12 12c-1.6-2.4-3.2-4-5.3-4A4 4 0 0 0 2.8 12a4 4 0 0 0 3.9 4c2.1 0 3.7-1.6 5.3-4s3.2-4 5.3-4a4 4 0 0 1 3.9 4 4 4 0 0 1-3.9 4c-2.1 0-3.7-1.6-5.3-4z"/></svg>';

  /* ---------------------------------------------------------------- tray icons: Möbius Home (first) and Huddle */
  var btn = null;
  function addIcon() {
    var rail = doc.querySelector('#o-tray .o-rail');
    if (!rail) return false;
    if (rail.querySelector('[data-huddle]')) return true;
    function make(glyph, tip, d) {
      var wrap = doc.createElement('div');
      wrap.innerHTML = OASIS.metalIcon ? OASIS.metalIcon('o-big', glyph, tip, '', d) : '<button class="o-ico o-big" aria-label="' + tip + '"><span class="o-ring"></span><span class="o-face">' + glyph + '</span><span class="o-tip">' + tip + '</span><i class="o-badge"></i></button>';
      return wrap.firstChild;
    }
    var home = make(HOME_GLYPH, shell.home ? 'Home' : 'Home (leave world)', 0.15); home.setAttribute('data-oasis-home', '1');
    var face = home.querySelector('.o-face'), cv = doc.createElement('canvas'); face.innerHTML = ''; face.appendChild(cv);
    function swirl() { if (g.OASISMobiusMini) g.OASISMobiusMini(cv, { size: 48, still: S && S.get && S.get('reducedMotion') }); }
    if (g.OASISMobiusMini) swirl(); else { var sc = doc.createElement('script'); sc.src = BASE + 'apps/huddle/mobius-mini.js'; sc.onload = swirl; doc.head.appendChild(sc); }
    rail.insertBefore(home, rail.firstChild);
    home.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); goHome(); });
    btn = make(GLYPH, 'Huddle (Alt+H)', 0.9); btn.setAttribute('data-huddle', '1');
    var personal = rail.querySelector('[data-app="personalise"]');
    rail.insertBefore(btn, personal || null);
    btn.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); OASIS.huddle.toggle(); });
    badge();
    return true;
  }
  function badge() {
    if (!btn) return; var b = btn.querySelector('.o-badge'); if (!b) return;
    var n = (status.unread || 0) + (status.invites || 0);
    b.textContent = status.inCall ? '●' : n ? (n > 9 ? '9+' : String(n)) : '';
    b.classList.toggle('on', !!(n || status.inCall)); b.classList.toggle('ring', !!status.inCall);
  }
  if (!addIcon()) { var tries = 0, t = setInterval(function () { if (addIcon() || ++tries > 40) clearInterval(t); }, 250); }

  window.addEventListener('keydown', function (e) {
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyH' && !(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) { e.preventDefault(); e.stopImmediatePropagation(); OASIS.huddle.toggle(); }
  }, true);

  /* ---------------------------------------------------------------- messages from Huddle */
  function goWorld(entry) {
    if (!entry || !/^worlds\/[a-z0-9-]+\/[\w\-.\/]+\.html$/.test(entry)) return;
    try { sessionStorage.setItem('oasis.returning', '1'); } catch (e) {}
    location.href = BASE + entry;
  }
  bc.onmessage = function (e) {
    var m = e.data || {};
    switch (m.cmd) {
      case 'who-is-home': post({ cmd: 'here', id: ID, active: doc.visibilityState === 'visible' ? active + 1e12 : active, page: location.pathname.split('/').slice(-2).join('/') }); break;
      case 'open-world': if (m.target === ID) { try { window.focus(); } catch (er) {} closeHuddle(true); shell.toast('<b>Joining ' + esc(m.name) + '</b><br>from your Huddle invite', { life: 3 }); setTimeout(function () { goWorld(m.entry); }, 700); } break;
      case 'capture': if (m.target === ID) { var done = false; OASIS.captureFrame(function (url) { if (done) return; done = true; post({ cmd: 'capture-result', rid: m.rid, data: url }); }); } break;
      case 'status': status = m; badge(); break;
      case 'notify':
        if (doc.visibilityState !== 'visible') break;
        lastFrom = m.from;
        if (m.kind === 'invite') {
          shell.toast('<b>🎮 ' + esc(m.name) + ' invited you to ' + esc(m.wname) + '</b><br>' + (m.note ? '“' + esc(m.note) + '” · ' : '') + 'click to join', { life: 12, onClick: function () { post({ cmd: 'invite-joined', from: m.from, id: m.id }); goWorld(m.entry); } });
          shell.sfx && shell.sfx.chime && shell.sfx.chime();
        } else {
          shell.toast('<b>' + esc(m.name) + '</b> on Huddle<br>' + esc(m.text), { life: 5, onClick: function () { lastFrom = m.from; openHuddle(m.from ? '#chat' : '#friends'); } });
        }
        break;
    }
  };
  post({ cmd: 'who' });

  /* ---------------------------------------------------------------- after a sign-in that switched O-Account: come back to Huddle */
  try { if (sessionStorage.getItem('oasis.huddle.reopen')) { sessionStorage.removeItem('oasis.huddle.reopen'); setTimeout(function () { openHuddle(); }, 600); } } catch (e) {}
  /* on the home screen, keep Huddle running quietly once you are signed in, so messages and calls reach you */
  function warm() {
    if (layer || !shell.home || !OASIS.cloud || !OASIS.cloud.configured() || !OASIS.cloud.link() || (OASIS.account && OASIS.account.locked())) return;
    ensureLayer('');
  }
  setTimeout(function () { if (g.requestIdleCallback) g.requestIdleCallback(warm, { timeout: 6000 }); else warm(); }, 8000);
})(window.OASIS);
