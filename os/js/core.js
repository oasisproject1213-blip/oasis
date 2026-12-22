/* =====================================================================================
   OASIS CORE  ·  shared namespace, storage, settings, events
   Plain script (no modules, no npm) so every page works straight from a double-click.
   Every OASIS page loads this first; worlds read the same storage (same file:// origin).
   ===================================================================================== */
(function (global) {
  'use strict';
  var OASIS = global.OASIS = global.OASIS || {};
  OASIS.version = '0.4.0';
  OASIS.build = 'OASIS OS · local build · ' + OASIS.version;

  /* ---------- tiny event bus ---------- */
  var handlers = {};
  OASIS.on = function (ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); };
  OASIS.emit = function (ev, data) { (handlers[ev] || []).forEach(function (fn) { try { fn(data); } catch (e) { console.error(e); } }); };

  /* ---------- storage that never throws (private mode, blocked storage) ---------- */
  var mem = {};
  OASIS.store = {
    get: function (key, fallback) {
      try { var v = localStorage.getItem('oasis.' + key); return v == null ? fallback : JSON.parse(v); }
      catch (e) { return key in mem ? mem[key] : fallback; }
    },
    set: function (key, value) {
      mem[key] = value;
      try { localStorage.setItem('oasis.' + key, JSON.stringify(value)); return true; } catch (e) { return false; }
    },
    remove: function (key) { delete mem[key]; try { localStorage.removeItem('oasis.' + key); } catch (e) {} }
  };

  /* ---------- settings (every visible control in Settings maps to one of these) ---------- */
  var DEFAULTS = {
    sound: true, volume: 0.7, reducedMotion: false,
    quality: 'auto',            // auto | high | balanced | low
    wallpaper: 'prism',
    haptics: true,
    displayName: 'Guest',
    // shared by every world (read through OASIS.settings.get)
    sfxVolume: 0.8, musicVolume: 0.5, ambienceVolume: 0.7,
    mouseSens: 1.0, invertY: false, fov: 75, cameraShake: true,
    showFps: false, subtitles: true, uiScale: 1, clock24: false,
    renderScale: 'auto',        // auto | 1 | 0.85 | 0.7 | 0.5
    gfx: 'auto',                // auto | ultra | high | medium | low  (OASIS.Kit.Look quality tier)
    // ---- OS shell & personalisation (os/shell/personalise.js shows all of these)
    skyMode: 'auto',            // auto (real time) | day | sunrise | sunset | night | off (use wallpaper)
    skyClock: 'ist',            // ist | local : which clock the living sky follows
    skyClouds: true, skyStars: true, skyShooting: true, skyIslands: true,
    mobiusColor: 'cycle',       // cycle | holo | silver | gold | accent
    mobiusSpeed: 1, mobiusGlow: 1, mobiusWidth: 1, mobiusSpin: 1,
    trayMetal: 'silver',        // silver | gold | black | rose | holo
    trayGlow: 1, trayGlowSpeed: 1, traySize: 1, trayStartOpen: true, trayInWorlds: true,
    accent: '#8cb8ff', theme: 'oasis',
    uiFont: 'grotesk',          // grotesk | pixel | system
    glass: 0.6,                 // panel opacity 0.3 .. 0.95
    clockSeconds: false, clockDate: true,
    particles: true, bloom: true, bloomStrength: 1,
    soundTheme: 'crystal',      // crystal | soft | retro
    bootStyle: 'full',          // full | quick
    greeting: true
  };
  var settings = Object.assign({}, DEFAULTS, OASIS.store.get('settings', {}));
  try { if (matchMedia('(prefers-reduced-motion: reduce)').matches && OASIS.store.get('settings', null) === null) settings.reducedMotion = true; } catch (e) {}
  OASIS.settings = {
    get: function (k) { return settings[k]; },
    all: function () { return Object.assign({}, settings); },
    set: function (k, v) { settings[k] = v; OASIS.store.set('settings', settings); OASIS.emit('settings', { key: k, value: v }); },
    reset: function () { settings = Object.assign({}, DEFAULTS); OASIS.store.set('settings', settings); OASIS.emit('settings', { key: '*' }); }
  };

  /* ---------- helpers ---------- */
  OASIS.util = {
    clamp: function (x, a, b) { return x < a ? a : x > b ? b : x; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    /* frame-rate independent damping: same feel at 30, 60 or 144 fps */
    damp: function (a, b, lambda, dt) { return a + (b - a) * (1 - Math.exp(-lambda * dt)); },
    easeOutBack: function (t) { var c = 1.70158, c3 = c + 1; return 1 + c3 * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    easeInOut: function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    today: function () { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); },
    esc: function (s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  };

  /* ---------- device tier: picks sensible graphics for 'auto' ---------- */
  OASIS.deviceTier = function () {
    var q = settings.quality;
    if (q !== 'auto') return q;
    var cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 8;
    if (cores <= 4 || mem <= 4) return 'balanced';
    return 'high';
  };

  /* ---------- haptics with graceful fallback ---------- */
  OASIS.haptic = function (ms) {
    if (!settings.haptics) return;
    try { if (navigator.vibrate) navigator.vibrate(ms || 8); } catch (e) {}
  };

  /* ---------- brand taglines (from the OASIS graphics book) ---------- */
  OASIS.taglines = [
    ['welcome to', 'the future'],
    ['the future is at your', 'fingertips'],
    ['why fly when you can', 'soar'],
    ['why die trying when you can', 'try dying'],
    ['why trust the process when you', 'can process the trust'],
    ['engineered with passion by', 'the oasis brothers']
  ];
})(window);
