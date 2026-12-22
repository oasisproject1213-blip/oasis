/* =====================================================================================
   OASIS SHELL · the tray that is always on screen, on every OASIS page.
   [>] [O-Store] [Calendar] [Toolbox](Personalise)   ·   collapsed: [<]
   It also owns: the window manager (one popup at a time), toasts, alarms/reminders that keep
   running while their window is closed, and a tiny synth for chimes (works inside worlds too).
   EXPAND: register a new tray app with
     OASIS.shell.app('my-app', { title: 'MY APP', kind: 'win'|'sheet'|'full', w: 720, h: 520,
                                 build: function (bodyEl, api) {}, open: function () {}, close: function () {} });
   then add a button with data-app="my-app" (see TRAY below) or open it from code: OASIS.shell.open('my-app').
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var S = OASIS.settings, doc = document;
  var me = doc.currentScript && doc.currentScript.src || '';
  var BASE = me.replace(/os\/shell\/shell\.js.*$/, '');            // folder that holds OASIS.html
  var HOME = !!doc.getElementById('stage');                           // OASIS.html (vs a world page)

  var GLYPH = {
    store: '<svg viewBox="0 0 24 24"><path d="M5 8.5h14l-1.1 10.6a2 2 0 0 1-2 1.9H8.1a2 2 0 0 1-2-1.9z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/><circle cx="12" cy="14.6" r="2.6"/></svg>',
    tools: '<svg viewBox="0 0 24 24"><path d="M3.5 10h17v8.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M8.5 10V7a1.5 1.5 0 0 1 1.5-1.5h4A1.5 1.5 0 0 1 15.5 7v3"/><path d="M3.5 14h6.5m4 0h6.5"/><rect x="10" y="12.6" width="4" height="3" rx=".8"/></svg>',
    personalise: '<svg viewBox="0 0 24 24"><path d="M4 7h9m4 0h3M4 17h3m4 0h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/></svg>',
    chevron: '<svg viewBox="0 0 24 24"><path d="M10 6l6 6-6 6" stroke-width="2.6"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };
  OASIS.GLYPH = GLYPH;
  function metalIcon(cls, inner, tip, app, delay) {
    return '<button class="o-ico ' + cls + '"' + (app ? ' data-app="' + app + '"' : '') + ' aria-label="' + tip + '" style="--d:' + (delay || 0) + 's">' +
      '<span class="o-ring"></span><span class="o-face">' + inner + '</span><span class="o-tip">' + tip + '</span><i class="o-badge"></i></button>';
  }
  OASIS.metalIcon = metalIcon;

  /* ---------------------------------------------------------------- tiny synth (no OASIS.sound needed) */
  var AC = null;
  function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } } if (AC.state === 'suspended') AC.resume(); return AC; }
  function tone(f, d, o) {
    if (S.get('sound') === false) return; var c = ac(); if (!c) return; o = o || {};
    var t = c.currentTime + (o.delay || 0), g = c.createGain(), osc = c.createOscillator();
    var th = S.get('soundTheme'); osc.type = o.type || (th === 'retro' ? 'square' : th === 'soft' ? 'sine' : 'triangle');
    osc.frequency.setValueAtTime(f, t); if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t + d);
    var v = (o.vol || 0.08) * (S.get('volume') == null ? 0.7 : S.get('volume')) * (th === 'retro' ? 0.5 : 1);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    osc.connect(g); g.connect(c.destination); osc.start(t); osc.stop(t + d + 0.05);
  }
  var SFX = {
    open: function () { tone(660, 0.12, { slide: 990 }); tone(1320, 0.18, { delay: 0.05, vol: 0.04 }); },
    close: function () { tone(740, 0.12, { slide: 420, vol: 0.06 }); },
    tick: function () { tone(1600, 0.03, { vol: 0.035, type: 'sine' }); },
    tap: function () { tone(900, 0.05, { vol: 0.04 }); },
    ok: function () { tone(880, 0.1); tone(1320, 0.2, { delay: 0.08 }); },
    alarm: function () { [0, 0.18, 0.36, 0.9, 1.08, 1.26].forEach(function (d, i) { tone(i % 3 === 2 ? 1568 : 1318.5, 0.16, { delay: d, vol: 0.12, type: 'sine' }); tone(2637, 0.1, { delay: d, vol: 0.03, type: 'sine' }); }); },
    chime: function () { [1046.5, 1318.5, 1568, 2093].forEach(function (f, i) { tone(f, 0.9 - i * 0.12, { delay: i * 0.09, vol: 0.06, type: 'sine' }); }); }
  };

  /* ---------------------------------------------------------------- build the tray */
  var root = doc.documentElement;
  var defs = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="o-holo-grad" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#ff6ad5"/><stop offset=".25" stop-color="#ffd36e"/><stop offset=".5" stop-color="#7dffb2"/><stop offset=".75" stop-color="#6fd6ff"/><stop offset="1" stop-color="#9a7dff"/></linearGradient></defs></svg>';
  var tray = doc.createElement('div'); tray.id = 'o-tray';
  tray.innerHTML = defs + metalIcon('o-toggle', GLYPH.chevron, 'Hide tray', '', 0.3) +
    '<div class="o-rail">' +
      metalIcon('o-big', GLYPH.store, 'O-Store', 'store', 0) +
      metalIcon('o-big', '<span class="o-cal"><small></small><b></b></span>', 'Calendar', 'calendar', 0.6) +
      metalIcon('o-big', GLYPH.tools, 'Toolbox', 'tools', 1.2) +
      metalIcon('o-small', GLYPH.personalise, 'Personalise', 'personalise', 1.8) +
    '</div>';
  var toasts = doc.createElement('div'); toasts.className = 'o-toasts';
  function mount() {
    doc.body.appendChild(tray); doc.body.appendChild(toasts);
    if (!HOME) doc.body.classList.add('o-in-world');
    apply();
    var open = HOME ? S.get('trayStartOpen') !== false : false;
    var saved = OASIS.store.get('tray.open.' + (HOME ? 'home' : 'world'), null); if (saved != null) open = saved;
    tray.classList.toggle('open', open);
    setTimeout(function () { tray.classList.add('ready'); }, HOME ? 50 : 900);
    if (!HOME && S.get('trayInWorlds') === false) tray.style.display = 'none';
    updateCalIcon(); setInterval(updateCalIcon, 30000);
  }
  function updateCalIcon() {
    var d = new Date();
    tray.querySelector('.o-cal small').textContent = d.toLocaleDateString('en', { month: 'short' }).toUpperCase();
    tray.querySelector('.o-cal b').textContent = d.getDate();
  }

  /* ---------------------------------------------------------------- settings -> CSS */
  function apply() {
    var r = root.style;
    root.dataset.metal = S.get('trayMetal') || 'silver';
    r.setProperty('--glow', S.get('trayGlow') == null ? 1 : S.get('trayGlow'));
    r.setProperty('--gspd', Math.max(0.1, S.get('trayGlowSpeed') || 1));
    r.setProperty('--o-size', S.get('traySize') || 1);
    r.setProperty('--s', (54 * (S.get('traySize') || 1)) + 'px');
    r.setProperty('--o-acc', S.get('accent') || '#8cb8ff');
    r.setProperty('--o-glass', S.get('glass') == null ? 0.62 : S.get('glass'));
    var f = S.get('uiFont');
    r.setProperty('--o-font', f === 'pixel' ? "'Pixelify Sans', monospace" : f === 'system' ? "system-ui, 'Segoe UI', sans-serif" : "'Space Grotesk', 'Segoe UI', system-ui, sans-serif");
    if (HOME) r.setProperty('--sans', f === 'pixel' ? "'Pixelify Sans', monospace" : f === 'system' ? "system-ui, 'Segoe UI', sans-serif" : "'Space Grotesk', 'Segoe UI', system-ui, sans-serif");
    tray.classList.toggle('left', S.get('traySide') === 'left');
    root.classList.toggle('o-left', S.get('traySide') === 'left');
    root.classList.toggle('o-reduced', !!S.get('reducedMotion'));
    if (HOME && S.get('uiScale')) doc.body.style.zoom = '';
  }
  OASIS.on('settings', apply);

  /* ---------------------------------------------------------------- window manager */
  var apps = {}, current = null;
  var shell = OASIS.shell = {
    base: BASE, home: HOME, sfx: SFX, tone: tone, glyph: GLYPH,
    isOpen: function () { return !!current; },
    current: function () { return current; },
    app: function (id, def) { apps[id] = def; def.id = id; },
    open: function (id, arg) {
      var a = apps[id];
      if (!a) { if (id === 'store' && !HOME) { try { sessionStorage.setItem('oasis.returning', '1'); } catch (e) {} location.href = BASE + 'OASIS.html#store'; } return; }
      if (current === id) { if (a.focus) a.focus(arg); return; }
      if (current) shell.close(true);
      if (!a.el) build(a);
      current = id; a.el.classList.add('open');
      if (a.open) a.open(arg);
      markTray(); SFX.open(); OASIS.emit('shell-modal', true);
    },
    close: function (switching) {
      if (!current) return; var a = apps[current]; current = null;
      a.el.classList.remove('open'); if (a.close) a.close();
      markTray();
      if (!switching) { SFX.close(); OASIS.emit('shell-modal', false); }
    },
    toggle: function (id, arg) { if (current === id) shell.close(); else shell.open(id, arg); },
    toast: function (html, o) {
      o = o || {}; var t = doc.createElement('div'); t.className = 'o-toast' + (o.alarm ? ' alarm' : '');
      var life = o.life || 4; t.style.setProperty('--life', life + 's'); t.innerHTML = html;
      toasts.appendChild(t); setTimeout(function () { t.remove(); }, life * 1000 + 450);
      t.addEventListener('click', function () { if (o.onClick) o.onClick(); t.remove(); });
      return t;
    },
    badge: function (app, text, ring) {
      var b = tray.querySelector('[data-app="' + app + '"] .o-badge'); if (!b) return;
      b.textContent = text || ''; b.classList.toggle('on', !!text); b.classList.toggle('ring', !!ring);
    },
    fmt: function (ms, cs) {   // 1:02:03.45
      ms = Math.max(0, ms); var h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, c = Math.floor(ms / 10) % 100;
      var p = function (n) { return (n < 10 ? '0' : '') + n; };
      return (h ? h + ':' + p(m) : p(m)) + ':' + p(s) + (cs ? '<small>.' + p(c) + '</small>' : '');
    },
    tickers: [],
    store: function () { return OASIS.account ? OASIS.account.store('shell') : { get: function (k, d) { return OASIS.store.get('shell.' + k, d); }, set: function (k, v) { OASIS.store.set('shell.' + k, v); } }; }
  };
  function build(a) {
    var el = doc.createElement('div');
    el.className = a.kind === 'sheet' ? 'o-sheet' : a.kind === 'full' ? 'o-full' : 'o-win';
    if (a.w) el.style.setProperty('--w', a.w + 'px'); if (a.h) el.style.setProperty('--h', a.h + 'px');
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', a.title);
    if (a.kind !== 'full') el.innerHTML = '<div class="o-head"><h2>' + a.title + '</h2><span class="sub"></span><button class="o-x" aria-label="Close">' + GLYPH.x + '</button></div><div class="o-body"></div>';
    else el.innerHTML = '<div class="o-body" style="flex-direction:column"></div>';
    doc.body.appendChild(el); a.el = el;
    var x = el.querySelector('.o-x'); if (x) x.addEventListener('click', function () { shell.close(); });
    a.build(el.querySelector('.o-body'), el);
  }
  function markTray() { Array.prototype.forEach.call(tray.querySelectorAll('[data-app]'), function (b) { b.classList.toggle('on', b.dataset.app === current); }); }

  tray.addEventListener('click', function (e) {
    var b = e.target.closest('.o-ico'); if (!b) return;
    e.stopPropagation();
    if (b.classList.contains('o-toggle')) {
      var open = !tray.classList.contains('open'); tray.classList.toggle('open', open);
      OASIS.store.set('tray.open.' + (HOME ? 'home' : 'world'), open);
      b.querySelector('.o-tip').textContent = open ? 'Hide tray' : 'Show tray'; SFX.tap();
      if (!open && current) shell.close();
      return;
    }
    shell.toggle(b.dataset.app);
  });
  tray.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  tray.addEventListener('mouseover', function (e) { var b = e.target.closest('.o-ico'); if (b && b !== tray._h) { tray._h = b; SFX.tick(); } });

  // Escape closes the top window first (capture phase so a world's pause menu doesn't also open)
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && current) { e.stopImmediatePropagation(); e.preventDefault(); shell.close(); return; }
    if (e.altKey && !e.ctrlKey && !(e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) && !e.metaKey) {
      var map = { KeyT: 'tools', KeyC: 'calendar', KeyP: 'personalise', KeyS: 'store' };
      if (map[e.code]) { e.preventDefault(); e.stopImmediatePropagation(); shell.toggle(map[e.code]); }
    }
  }, true);
  // click outside a popup window closes it (sheets and full-screen apps close with their X / Esc)
  doc.addEventListener('pointerdown', function (e) {
    if (!current) return; var a = apps[current];
    if (a.kind === 'win' && !a.el.contains(e.target) && !e.target.closest('.o-toasts')) shell.close();
  });
  // keys typed inside shell windows must not drive the world behind them
  ['keydown', 'keyup'].forEach(function (ev) { doc.addEventListener(ev, function (e) { if (current && apps[current].el.contains(e.target)) e.stopPropagation(); }); });

  /* ---------------------------------------------------------------- 1 s heartbeat for timers, alarms, reminders */
  setInterval(function () { for (var i = 0; i < shell.tickers.length; i++) try { shell.tickers[i](); } catch (e) { console.error(e); } }, 250);

  /* screenshots: worlds and the home stage call these callbacks right after rendering a frame */
  OASIS.captureFrame = function (cb) { (OASIS._capture = OASIS._capture || []).push(cb); setTimeout(function () { var i = OASIS._capture.indexOf(cb); if (i >= 0) { OASIS._capture.splice(i, 1); var c = doc.querySelector('canvas'); try { cb(c ? c.toDataURL('image/png') : null); } catch (e) { cb(null); } } }, 400); };

  if (doc.body) mount(); else doc.addEventListener('DOMContentLoaded', mount);
  if (HOME && /#store/.test(location.hash)) setTimeout(function () { shell.open('store'); history.replaceState(null, '', location.pathname); }, 2600);
})(window.OASIS);
