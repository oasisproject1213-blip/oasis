/* =====================================================================================
   HUDDLE APP · the interface
   An O-Account signed in to the OASIS server is required: without one this file shows only the
   sign-in screen. That screen is a courtesy; the real gate is the server, which answers nobody
   without a live session and decides who may see each chat and file (see data.js and the
   database rules). Nothing here grants access.
   Friends only: people can message, call, invite or add you to a group only after you accept.
   ===================================================================================== */
(function (global) {
  'use strict';
  var H = global.HUDDLE, OASIS = global.OASIS, doc = document, D = H.data, S = D.S, cloud = OASIS.cloud, A = OASIS.account;
  var $ = function (s, r) { return (r || doc).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var ROOT = '../../', HUES = A.HUES, EMBED = /[?&]embed/.test(location.search) && global.parent !== global;
  var COARSE = !!(global.matchMedia && matchMedia('(pointer: coarse)').matches);

  /* ================================================================ icons */
  var P = {
    logo: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h7A2.5 2.5 0 0 1 16 6.5v4a2.5 2.5 0 0 1-2.5 2.5H9l-3.5 3v-3A2.5 2.5 0 0 1 4 10.5z"/><path d="M18.5 8.5A2 2 0 0 1 20 10.4V14a2 2 0 0 1-2 2v2.5L15 16h-3"/>',
    chat: '<path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4z"/>',
    game: '<path d="M7 8h10a4 4 0 0 1 4 4.3l-.3 3.4a2.6 2.6 0 0 1-4.6 1.4L14.7 15H9.3l-1.4 2.1a2.6 2.6 0 0 1-4.6-1.4L3 12.3A4 4 0 0 1 7 8z"/><path d="M8 11v3M6.5 12.5h3"/><circle cx="15.5" cy="11.5" r=".6"/><circle cx="17" cy="13.3" r=".6"/>',
    friends: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19.5c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.3c1.8.7 3 2.3 3 4.7"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.8 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3.2 14H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 3.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 20.8 10H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    phone: '<path d="M5 4h3.5l1.5 4-2 1.5a11 11 0 0 0 6.5 6.5l1.5-2 4 1.5V19a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    video: '<rect x="3" y="6" width="13" height="12" rx="2.5"/><path d="M16 10.5l5-3v9l-5-3"/>',
    videoOff: '<path d="M16 10.5l5-3v9l-5-3M3 3l18 18"/><path d="M13.5 18H5.5A2.5 2.5 0 0 1 3 15.5v-7A2.5 2.5 0 0 1 5.5 6H6m4 0h3.5A2.5 2.5 0 0 1 16 8.5v4"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
    micOff: '<path d="M3 3l18 18M9 9v2a3 3 0 0 0 5.1 2.1M15 10V6a3 3 0 0 0-5.7-1.3"/><path d="M5.5 11a6.5 6.5 0 0 0 10.4 5.2M18.5 11a6.4 6.4 0 0 1-.6 2.7M12 17.5V21"/>',
    screen: '<rect x="3" y="4" width="18" height="12.5" rx="2"/><path d="M8.5 20h7M12 16.5V20M9.5 10.5L12 8l2.5 2.5M12 8v5"/>',
    end: '<path d="M3.5 14.5c4.7-4.5 12.3-4.5 17 0l-2 2.3-3.3-1.3v-2.3a10 10 0 0 0-6.4 0v2.3l-3.3 1.3z"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="9.5" r="1.8"/><path d="M21 15.5l-5-5L6 20"/>',
    camera: '<path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.5" r="3.5"/>',
    send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    more: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    check2: '<path d="M2.5 12.5L7 17l9.5-9.5M12 16l1 1 9.5-9.5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    shield: '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.3-7.5 9.5-4.3-1.2-7.5-4.9-7.5-9.5V6z"/><path d="M9 12l2 2 4-4"/>',
    warn: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.2v.1"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    play: '<path d="M7 4.5v15l12-7.5z"/>',
    block: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.7 5.4 3.7 8.5s-1.2 5.9-3.7 8.5c-2.5-2.6-3.7-5.4-3.7-8.5s1.2-5.9 3.7-8.5z"/>',
    pc: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8.5 20h7M12 16.5V20"/>',
    out: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10"/>',
    smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.2c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2"/><circle cx="9.2" cy="10" r=".7"/><circle cx="14.8" cy="10" r=".7"/>',
    mobius: '<path d="M12 12c-1.6-2.4-3.2-4-5.3-4A4 4 0 0 0 2.8 12a4 4 0 0 0 3.9 4c2.1 0 3.7-1.6 5.3-4s3.2-4 5.3-4a4 4 0 0 1 3.9 4 4 4 0 0 1-3.9 4c-2.1 0-3.7-1.6-5.3-4z"/>',
    speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>', /* added for chats, files and groups */
    clip: '<path d="M19.5 11.5l-7.6 7.6a4.6 4.6 0 0 1-6.5-6.5l8-8a3.1 3.1 0 0 1 4.4 4.4l-8 8a1.5 1.5 0 0 1-2.2-2.2l7.3-7.3"/>',
    file: '<path d="M7 3.5h7l4.5 4.5v11a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5z"/><path d="M13.5 3.5V8.5h5"/>',
    down: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 19.5h14"/>',
    reply: '<path d="M9.5 6L4 11.5 9.5 17M4.5 11.5H14a6 6 0 0 1 6 6V19"/>',
    edit: '<path d="M4.5 19.5l1-4L16 5a2 2 0 0 1 3 3L8.5 18.5z"/><path d="M14.5 6.5l3 3"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l.9 12.2h9.2L17.5 7M10.3 10.5v5.2M13.7 10.5v5.2"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V7A2.5 2.5 0 0 0 13 4.5H7A2.5 2.5 0 0 0 4.5 7v6A2.5 2.5 0 0 0 7 15.5h1.5"/>',
    bellOff: '<path d="M4 4l16 16M8.2 6A5.5 5.5 0 0 1 17.5 10c0 2.2.4 3.8.9 4.9M6.6 9.2c-.1 5.6-2.1 7.3-2.1 7.3h12"/><path d="M10 19.5a2.2 2.2 0 0 0 4 0"/>',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8.5-8.5M16 7l2.5 2.5M13.5 9.5l1.500 1.500"/>',
    cloudOff: '<path d="M4 4l16 16M8.5 7.2A5.5 5.5 0 0 1 17 10.5a4 4 0 0 1 2.7 6.5M16 18.5H7.5a4.5 4.5 0 0 1-1.3-8.8"/>'
  };
  function ic(n, cls) { return '<svg class="i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + P[n] + '</svg>'; }
  H.icon = ic;

  /* ================================================================ preferences (per O-Account, on this computer) */
  var NS = A.current().id, PKEY = 'huddle.' + NS + '.prefs', saved = OASIS.store.get(PKEY, null);
  function toOS(what) { try { global.parent.postMessage({ huddle: what }, '*'); } catch (e) {} }
  var prefs = Object.assign({ theme: 'hearth', calm: false, bigText: false, sounds: true, notify: false, mic: '', cam: '', speaker: '', noise: true, locale: '', clock: 'auto' }, saved || {});
  if (!saved && (OASIS.settings && OASIS.settings.get('reducedMotion') || global.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) prefs.calm = true;
  H.prefs = { get: function (k) { return prefs[k]; }, set: function (k, v) { prefs[k] = v; OASIS.store.set(PKEY, prefs); applyLook(); } };
  function applyLook() {
    doc.body.dataset.theme = prefs.theme;
    doc.body.classList.toggle('h-calm', !!prefs.calm); doc.body.classList.toggle('h-big-text', !!prefs.bigText);
    H.scenes.set(prefs.theme, prefs.calm);
    var ra = $('#h-remote-audio'); if (ra && prefs.speaker && ra.setSinkId) ra.setSinkId(prefs.speaker).catch(function () {});
  }

  /* ================================================================ dates, times and sizes, written the way the reader's part of the world writes them */
  var fmtCache = {};
  function F(kind, opts) {
    var k = kind + '|' + prefs.locale + '|' + JSON.stringify(opts);
    if (!fmtCache[k]) { try { fmtCache[k] = new Intl[kind](prefs.locale || undefined, opts); } catch (e) { fmtCache[k] = new Intl[kind](undefined, opts); } }
    return fmtCache[k];
  }
  function clock(o) { if (prefs.clock === '12') o.hour12 = true; if (prefs.clock === '24') o.hourCycle = 'h23'; return o; }
  function day0(t) { var d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
  function daysAgo(t) { return Math.round((day0(D.now()) - day0(t)) / 864e5); }
  var U = {
    time: function (t) { return F('DateTimeFormat', clock({ hour: 'numeric', minute: '2-digit' })).format(t); },
    full: function (t) { return F('DateTimeFormat', clock({ dateStyle: 'full', timeStyle: 'short' })).format(t); },
    day: function (t) {
      var n = daysAgo(t);
      if (n >= 0 && n < 2) { return n ? 'Yesterday' : 'Today'; }
      return F('DateTimeFormat', n >= 0 && n < 7 ? { weekday: 'long' } : n < 300 ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' }).format(t);
    },
    short: function (t) { var n = daysAgo(t); return n <= 0 ? U.time(t) : F('DateTimeFormat', n < 7 ? { weekday: 'short' } : n < 300 ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: '2-digit' }).format(t); },
    ago: function (t) {
      var m = Math.round((D.now() - t) / 60000), f = REL;
      return m < 2 ? 'just now' : m < 60 ? f.format(-m, 'minute') : m < 1440 ? f.format(-Math.round(m / 60), 'hour') : f.format(-Math.max(1, daysAgo(t)), 'day');
    },
    dur: function (ms) { var s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, p = function (n) { return (n < 10 ? '0' : '') + n; }; return (h ? h + ':' + p(m) : m) + ':' + p(s % 60); },
    size: function (b) { var u = b < 1000 ? ['byte', b, 0] : b < 1e6 ? ['kilobyte', b / 1e3, 0] : ['megabyte', b / 1e6, 1]; return F('NumberFormat', { style: 'unit', unit: u[0], unitDisplay: 'short', maximumFractionDigits: u[2] }).format(u[1]); }
  };
  var REL = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });      // these words belong to Huddle's own language
  function T(m) { return m._t || (m._t = Date.parse(m.at)); }

  /* ================================================================ state and small helpers */
  var ui = { gate: 'loading', view: 'chats', open: null, q: '', typing: {}, staged: {}, reply: null, edit: null, newFrom: null, newId: null, away: 0, shown: !EMBED || /#open/.test(location.hash) };
  H.me = function () { return S.me || {}; };
  function person(id) { return D.person(id) || { id: id, name: 'Deleted account', handle: 'deleted', hue: 7 }; }
  function nameOf(id) { return person(id).name; }
  function iso(n) { return '\u2068' + n + '\u2069'; }      // keeps a right-to-left name from flipping the sentence around it
  function first(id) { return id === S.me.id ? 'You' : nameOf(id); }
  function friendIds(st) { return Object.keys(S.friends).filter(function (id) { return S.friends[id].state === (st || 'friend'); }); }
  function isFriend(id) { return !!S.friends[id] && S.friends[id].state === 'friend'; }
  function byPresence(a, b) { return D.online(b) - D.online(a) || nameOf(a).localeCompare(nameOf(b)); }
  function other(c) { var m = c.members.filter(function (x) { return x.id !== S.me.id; })[0]; return m ? m.id : null; }
  function convList() { return Object.keys(S.convs).map(function (k) { return S.convs[k]; }); }
  function dmOf(id) { return convList().filter(function (c) { return c.kind === 'dm' && other(c) === id; })[0]; }
  function title(c) { return c.kind === 'group' ? c.title : other(c) ? nameOf(other(c)) : 'Deleted account'; }
  function openPeer() { var c = ui.view === 'chats' && S.convs[ui.open]; return c && c.kind === 'dm' ? other(c) : null; }
  function letter(s) { return esc((Array.from(s || '?')[0] || '?').toLocaleUpperCase()); }
  function av(id, cls, dot) {
    var p = S.me && id === S.me.id ? S.me : person(id);
    return '<span class="h-av ' + (cls || '') + '" data-av="' + esc(id) + '" style="--c:' + HUES[(p.hue || 0) % 8] + '" aria-hidden="true">' + letter(p.name) + (dot ? '<i class="dot' + (D.online(id) ? ' on' : '') + '" data-dot="' + esc(id) + '"></i>' : '') + '</span>';
  }
  function cav(c, cls) { return c.kind === 'dm' ? av(other(c) || '', cls, isFriend(other(c))) : '<span class="h-av grp ' + (cls || '') + '" style="--c:' + HUES[(c.hue || 0) % 8] + '" aria-hidden="true">' + letter(c.title) + '</span>'; }
  function why(e) { return e && e.message || 'Something went wrong. Try again.'; }
  function oops(t) { return function (e) { toast(t, why(e), { bad: 1 }); }; }
  function busy(btn, on) { if (btn) { btn.disabled = on; btn.classList.toggle('busy', on); } }

  /* ================================================================ sounds, toasts, notifications */
  var snd = null;
  function chime(kind) {                                                     // soft wooden taps and warm bells, never sharp
    if (!prefs.sounds) return;
    try { snd = snd || new (global.AudioContext || global.webkitAudioContext)(); if (snd.state === 'suspended') snd.resume(); } catch (e) { return; }
    var seq = { invite: [[523, 0], [659, .09], [784, .18], [1047, .27]], friend: [[523, 0], [784, .1]], msg: [[659, 0], [880, .075]], send: [[440, 0, .03, .09]], react: [[988, 0, .02, .12]] }[kind] || [];
    seq.forEach(function (s) {
      var o = snd.createOscillator(), g = snd.createGain(), f = snd.createBiquadFilter(), at = snd.currentTime + s[1], v = s[2] || .05, d = s[3] || .38;
      o.type = 'triangle'; o.frequency.setValueAtTime(s[0], at); if (kind === 'send') o.frequency.exponentialRampToValueAtTime(s[0] * 1.5, at + .06);
      f.type = 'lowpass'; f.frequency.value = 2200;
      g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(v, at + .008); g.gain.exponentialRampToValueAtTime(.0001, at + d);
      o.connect(f); f.connect(g); g.connect(snd.destination); o.start(at); o.stop(at + d + .05);
    });
  }
  function toast(t, text, o) {
    o = o || {}; var el = doc.createElement(o.onClick ? 'button' : 'div'), box = $('#h-toasts'); el.className = 'h-toast' + (o.bad ? ' bad' : '');
    el.innerHTML = (o.av ? av(o.av, 's') : o.bad ? ic('warn') : '') + '<span class="t"><b dir="auto">' + esc(t) + '</b>' + (text ? '<span dir="auto">' + esc(text) + '</span>' : '') + '</span>' + (o.btn ? '<span class="h-btn sm pri">' + esc(o.btn) + '</span>' : '');
    while (box.children.length > 2) box.firstChild.remove(); box.appendChild(el);
    var kill = function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 260); };
    el.addEventListener('click', function () { if (o.onClick) o.onClick(); kill(); }); setTimeout(kill, o.life || (o.bad ? 6500 : 4200));
  }
  function active() { return ui.shown && !doc.hidden && doc.hasFocus(); }
  function desktopNote(t, body, then) {
    if (!prefs.notify || active() || !global.Notification || Notification.permission !== 'granted') return;
    try { var n = new Notification(t, { body: body, icon: 'huddle-icon.svg', silent: true, tag: 'huddle-' + t }); n.onclick = function () { global.focus(); toOS('show'); if (then) then(); n.close(); }; } catch (e) {}
  }

  /* ================================================================ bridge to OASIS windows (join worlds, capture, toasts) */
  var BR = (function () {
    var bc = null, waits = {}, homes = {};
    try { bc = new BroadcastChannel('oasis-huddle-bridge'); } catch (e) {}
    function post(m) { if (bc) bc.postMessage(m); }
    if (bc) bc.onmessage = function (e) {
      var m = e.data || {};
      if (m.cmd === 'here') { homes[m.id] = { at: Date.now(), active: m.active || 0, page: m.page }; return; }
      if (m.cmd === 'capture-result' && waits[m.rid]) { waits[m.rid](m.data); delete waits[m.rid]; return; }
      if (m.cmd === 'focus') { try { global.focus(); } catch (er) {} return; }
      if (m.cmd === 'open-chat') { if (S.convs[m.handle]) openChat(m.handle); else if (S.me && !m.handle) go('friends'); return; }
      if (m.cmd === 'invite-joined' && m.id && S.me) { D.call('hud_invite_reply', { p_id: m.id, p_yes: true }).catch(function () {}); return; }
      if (m.cmd === 'who') pushStatus();
    };
    function find() {
      homes = {}; post({ cmd: 'who-is-home' });
      return new Promise(function (res) { setTimeout(function () { var best = null; Object.keys(homes).forEach(function (id) { if (!best || homes[id].active > homes[best].active) best = id; }); res(best); }, 260); });
    }
    return {
      ok: !!bc, post: post,
      openWorld: function (w) {
        return find().then(function (id) {
          if (id) { post({ cmd: 'open-world', target: id, entry: w.entry, name: w.name }); return 'oasis'; }
          var win = global.open(ROOT + w.entry, 'oasis-main'); return win ? 'window' : 'blocked';
        });
      },
      capture: function () {
        return find().then(function (id) {
          if (!id) return null;
          var rid = H.rid(6); post({ cmd: 'capture', target: id, rid: rid });
          return new Promise(function (res) { waits[rid] = res; setTimeout(function () { if (waits[rid]) { delete waits[rid]; res(null); } }, 3000); });
        });
      }
    };
  })();
  function openInvites() {
    var out = {};
    convList().forEach(function (c) {
      c.msgs.concat(c.last || []).forEach(function (m) { if (m.kind === 'invite' && !m.deleted && m.from !== S.me.id && !(S.me.id in (m.meta.replies || {})) && Date.parse(m.meta.exp) > D.now()) out[m.id] = m; });
    });
    return Object.keys(out).map(function (k) { return out[k]; }).sort(function (a, b) { return T(b) - T(a); });
  }
  function unreadTotal() { return convList().reduce(function (n, c) { return n + (c.muted ? 0 : c.unread || 0); }, 0); }
  function pushStatus() {
    var n = S.me && ui.gate === 'open' ? unreadTotal() + friendIds('in').length : 0;
    BR.post({ cmd: 'status', unread: n, invites: 0, inCall: !!H.call.current(), signedIn: ui.gate === 'open' });
    doc.title = (n ? '(' + (n > 99 ? '99+' : n) + ') ' : '') + 'Huddle · OASIS';
  }

  /* ================================================================ the gate: O-Account sign-in */
  var app = $('#h-app');
  function gate(kind, info) { ui.gate = kind; ui.info = info || {}; ui.touched = false; renderGate(); pushStatus(); }
  function homeBtn() { return EMBED ? '<button class="h-homebtn" data-act="os-home" title="Back to OASIS home (Esc)" aria-label="Back to OASIS home"><canvas class="h-mob"></canvas><span>Home</span></button>' : ''; }
  function field(id, label, type, o) {
    o = o || {};
    return '<label class="h-field"><span>' + label + '</span>' + (o.at ? '<span class="h-at">' : '') + '<input class="h-input' + (o.at ? ' at' : '') + '" id="' + id + '" type="' + type + '" value="' + esc(o.value || '') + '" ' + (o.attr || '') + (o.ro ? ' readonly' : '') + (o.help ? ' aria-describedby="' + id + '-h"' : '') + '>' + (o.at ? '</span>' : '') + (o.help ? '<small class="h-help" id="' + id + '-h">' + o.help + '</small>' : '') + '</label>';
  }
  var HANDLE_HELP = '3 to 16 lowercase letters, numbers or _. It can’t be changed later.', HATTR = 'maxlength="16" autocomplete="username" autocapitalize="none" spellcheck="false"';
  function submitRow(label) { return '<p class="h-help bad" id="g-err" role="alert">' + esc(ui.info.why || '') + '</p><button class="h-btn pri lg wide">' + label + '</button></form>'; }
  function screenFor(mode, cur, link) {
    var i = ui.info, h = link ? link.handle : cur.guest ? '' : cur.handle;
    switch (mode) {
      case 'loading': return '<div class="h-gate-wait" role="status"><span class="h-dots"><i></i><i></i><i></i></span><p>Opening Huddle…</p></div>';
      case 'none': return '<div class="h-gate-ic">' + ic('cloudOff') + '</div><h2>Huddle is almost ready</h2><p class="lead">It needs the OASIS server, which hasn’t been switched on for this copy yet. Once it is, you sign in with your O-Account and carry on from here.</p>';
      case 'offline': return '<div class="h-gate-ic">' + ic('cloudOff') + '</div><h2>No connection</h2><p class="lead">Huddle couldn’t reach the OASIS server. Check your internet and try again.</p><button class="h-btn pri lg wide" data-g="retry">Try again</button>';
      case 'locked': return '<div class="h-gate-ic">' + ic('lock') + '</div><h2>Hi, ' + esc(cur.name) + '</h2><p class="lead">Your O-Account is locked. Enter its PIN to open Huddle.</p><form data-f="pin">' + field('g-pin', 'PIN', 'password', { attr: 'inputmode="numeric" maxlength="6" autocomplete="off"' }) + submitRow('Unlock');
      case 'up': return '<h2>' + (cur.guest ? 'Create your O-Account' : 'Take @' + esc(cur.handle) + ' online') + '</h2><p class="lead">' + (cur.guest ? 'One name across every OASIS world, and your key to Huddle.' : 'Add a password so friends anywhere can reach you, and only you can sign in.') + '</p><form data-f="up">' +
        (cur.guest ? field('g-name', 'Your name', 'text', { attr: 'maxlength="20" autocomplete="nickname" dir="auto" placeholder="What friends call you"' }) : '') +
        field('g-handle', 'O-Account name', 'text', { at: 1, value: h, attr: HATTR + ' placeholder="your_name"', help: HANDLE_HELP }) +
        field('g-pw', 'Password', 'password', { attr: 'autocomplete="new-password" maxlength="72"', help: 'At least 8 characters. A few unrelated words work well.' }) + '<div class="h-strength" id="g-str"><i></i></div>' +
        (cur.guest && hasGuest() ? '<label class="h-check"><input type="checkbox" id="g-adopt" checked> Bring my guest credits and saves along</label>' : '') +
        submitRow('Create and open Huddle') + '<p class="h-switchline">Already have one? <button data-g="in">Sign in</button></p>';
      case 'in': return '<h2>Welcome back</h2><p class="lead">Sign in with your O-Account to open Huddle.</p><form data-f="in">' + field('g-handle', 'O-Account name', 'text', { at: 1, value: h, ro: !!link, attr: HATTR }) +
        field('g-pw', 'Password', 'password', { attr: 'autocomplete="current-password" maxlength="72"' }) + submitRow('Sign in') + '<p class="h-switchline"><button data-g="fix">Forgot your password?</button>' + (link ? '' : ' New here? <button data-g="up">Create one</button>') + '</p>';
      case 'fix': return '<h2>Use your recovery code</h2><p class="lead">Enter the code you saved when you made your O-Account, and choose a new password. You’ll be signed out everywhere else.</p><form data-f="fix">' + field('g-handle', 'O-Account name', 'text', { at: 1, value: h, ro: !!link, attr: HATTR }) +
        field('g-code', 'Recovery code', 'text', { attr: 'maxlength="30" autocomplete="off" spellcheck="false" placeholder="XXXXX-XXXXX-XXXXX-XXXXX"' }) + field('g-pw', 'New password', 'password', { attr: 'autocomplete="new-password" maxlength="72"', help: 'At least 8 characters.' }) + submitRow('Set password') + '<p class="h-switchline"><button data-g="in">Back to sign in</button></p>';
      case 'code': return '<div class="h-gate-ic ok">' + ic('key') + '</div><h2>Save your recovery code</h2><p class="lead">It’s the only way back in if you forget your password. We can’t show it again.</p><output class="h-code" id="g-codeout">' + esc(i.code) + '</output><div class="h-pair"><button class="h-btn lg" data-g="copy">' + ic('copy') + ' Copy</button><button class="h-btn lg" data-g="save">' + ic('down') + ' Save as file</button></div><button class="h-btn pri lg wide" data-g="enter">I’ve saved it</button>';
    }
  }
  function renderGate() {
    var cur = A.current(), link = cloud.link(), mode = ui.gate === 'sign' ? ui.info.mode || (link ? 'in' : 'up') : ui.gate;
    app.className = 'h-app gate';
    app.innerHTML = homeBtn() + '<main class="h-panel h-gate"><div class="h-gate-top"><span class="h-logo">' + ic('logo') + '</span><b>Huddle</b></div><div class="h-gate-body" data-m="' + mode + '">' + screenFor(mode, cur, link) + '</div>' + (/^(up|in|fix|locked)$/.test(mode) ? '<p class="h-gate-foot">' + ic('shield') + ' Only friends you accept can reach you.</p>' : '') + '</main>';
    swirlHome();
    var f = $('input:not([readonly])', app); if (f && f.id === 'g-handle' && f.value) f = $('#g-pw') || f; if (f && !COARSE && ui.shown) f.focus();
  }
  function hasGuest() { try { return !!localStorage.getItem('oasis.wallet.v1'); } catch (e) { return false; } }
  app.addEventListener('submit', function (e) {
    var f = e.target.dataset.f; if (!f) return; e.preventDefault();
    var er = $('#g-err'), b = $('button.pri', e.target), v = function (id) { var x = $('#' + id); return x ? x.value : ''; }; er.textContent = '';
    if (f === 'pin') { if (A.unlock(v('g-pin'))) boot(); else { er.textContent = 'That PIN isn’t right.'; $('#g-pin').value = ''; shake(e.target); } return; }
    var guest = A.isGuest(), o = { handle: v('g-handle').trim().toLowerCase(), password: v('g-pw'), code: v('g-code'), name: v('g-name').trim() || (guest ? '' : A.current().name), hue: guest ? Math.floor(Math.random() * 7) : A.current().hue, adopt: !!($('#g-adopt') && $('#g-adopt').checked) };
    if (!/^[a-z0-9_]{3,16}$/.test(o.handle) || o.handle === 'guest') { er.textContent = 'Use 3 to 16 lowercase letters, numbers or _ for your O-Account name.'; shake(e.target); return; }
    if (f !== 'in' && o.password.length < 8) { er.textContent = 'Your password needs at least 8 characters.'; shake(e.target); return; }
    busy(b, true);
    (f === 'up' ? cloud.signUp(o) : f === 'fix' ? cloud.recover(o) : cloud.signIn(o)).then(function (r) {
      if (r && r.recovery) gate('code', { code: r.recovery, handle: o.handle, switched: r.switched }); else entered(r && r.switched);
    }, function (x) {
      if (x && x.recovery) { gate('code', { code: x.recovery, handle: o.handle, retry: 1 }); return; }
      busy(b, false); er.textContent = why(x); shake(e.target);
    });
  });
  /* the O-Account on this computer changed: every open part of OASIS has to load it again */
  function entered(switched) { if (!switched) boot(); else if (EMBED) toOS('account-changed'); else location.reload(); }
  function shake(el) { if (!prefs.calm) el.animate([{ transform: 'none' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-3px)' }, { transform: 'none' }], { duration: 320 }); }
  function codeFile(handle, code) { saveAs(new Blob(['OASIS O-Account recovery code\r\n\r\nAccount: @' + handle + '\r\nCode: ' + code + '\r\n\r\nKeep this private. Anyone with this code can reset your password.\r\n'], { type: 'text/plain' }), 'O-Account recovery code (' + handle + ').txt'); }
  app.addEventListener('click', function (e) {
    var b = e.target.closest('[data-g]'); if (!b) return; var g = b.dataset.g, i = ui.info;
    if (g === 'up' || g === 'in' || g === 'fix') gate('sign', { mode: g });
    if (g === 'retry') boot();
    if (g === 'enter') { if (i.retry) gate('sign', { mode: 'in' }); else entered(i.switched); }
    if (g === 'copy') navigator.clipboard.writeText(i.code).then(function () { b.innerHTML = ic('check') + ' Copied'; }, function () { var r = doc.createRange(); r.selectNodeContents($('#g-codeout')); getSelection().removeAllRanges(); getSelection().addRange(r); });
    if (g === 'save') { codeFile(i.handle, i.code); b.innerHTML = ic('check') + ' Saved'; }
  });
  var freeT = 0;
  app.addEventListener('input', function (e) {
    var id = e.target.id, v = e.target.value, h = $('#g-handle');
    if (id === 'g-name' && !ui.touched) { h.value = v.normalize('NFKD').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 16); checkFree(); }
    if (id === 'g-handle') { ui.touched = !!v; var c = v.toLowerCase().replace(/[^a-z0-9_]/g, ''); if (c !== v) e.target.value = c; checkFree(); }
    if (id === 'g-pw' && $('#g-str')) $('#g-str').dataset.s = v.length < 8 || new Set(v).size < 5 ? (v ? 1 : 0) : v.length < 11 ? 2 : v.length < 15 ? 3 : 4;
  });
  function checkFree() {
    var el = $('#g-handle-h'), h = $('#g-handle').value; clearTimeout(freeT); if (!el || !$('[data-f="up"]')) return;
    el.className = 'h-help'; el.textContent = HANDLE_HELP; if (h.length < 3) return;
    freeT = setTimeout(function () {
      cloud.nameFree(h).then(function (ok) { var x = $('#g-handle-h'); if (!x || $('#g-handle').value !== h) return; x.className = 'h-help ' + (ok ? 'good' : 'bad'); x.textContent = ok ? '@' + h + ' is free.' : '@' + h + ' is taken. If it’s yours, sign in instead.'; }, function () {});
    }, 450);
  }
  function boot() {
    if (!cloud.configured()) { gate('none'); return; }
    if (A.locked()) { gate('locked'); return; }
    gate('loading'); clearTimeout(ui.slow); ui.slow = setTimeout(function () { if (ui.gate === 'loading') gate('offline'); }, 15000);
    cloud.start().then(function (s) { if (!s) { gate('sign'); return; } return D.start(s); }).catch(function (e) { gate(e && e.code === 'locked' ? 'locked' : e && e.code === 'not_configured' ? 'none' : 'offline'); });
  }

  /* ================================================================ layout */
  function render() {
    if (ui.gate !== 'open') { renderGate(); return; }
    if (!$('.h-rail', app)) app.innerHTML = '<nav class="h-panel h-rail" aria-label="Huddle sections"></nav><aside class="h-panel h-side" aria-label="Chats"></aside><main class="h-panel h-main"></main>';
    app.className = 'h-app ' + (ui.view === 'chats' ? (ui.open ? 'inchat' : 'inlist') : 'inpage');
    renderRail(); renderSide(); renderMain(); pushStatus();
  }
  function small() { return innerWidth <= 760; }
  function go(v) {
    stashDraft(); D.view(null); ui.view = v; if (v !== 'chats' || small()) ui.open = v === 'chats' ? null : ui.open;
    render(); var m = $('.h-page h2'); if (m) m.focus({ preventScroll: true }); if (v === 'chats') viewNow();
  }
  function renderRail() {
    function nav(v, icon, label, n) { return '<button class="h-nav' + (ui.view === v ? ' on' : '') + '" data-go="' + v + '"' + (ui.view === v ? ' aria-current="page"' : '') + ' aria-label="' + label + (n ? ', ' + n + ' new' : '') + '">' + ic(icon) + '<span class="lbl">' + label + '</span><span class="n' + (n ? ' on' : '') + '">' + (n > 99 ? '99+' : n || '') + '</span></button>'; }
    var r = $('.h-rail', app), html = homeBtn() + nav('chats', 'chat', 'Chats', unreadTotal()) + nav('friends', 'friends', 'Friends', friendIds('in').length) + nav('invites', 'game', 'Play', openInvites().length) + nav('settings', 'gear', 'Settings', 0) +
      '<span class="sp"></span><button class="h-nav h-me" data-go="settings" aria-label="Your profile, @' + esc(S.me.handle) + '">' + av(S.me.id, 's') + '<span class="lbl">@' + esc(S.me.handle) + '</span></button>';
    if (r && r._h !== html) { r._h = html; r.innerHTML = html; swirlHome(); }
  }
  function swirlHome() { $$('canvas.h-mob').forEach(function (c) { if (!c._m && global.OASISMobiusMini) c._m = global.OASISMobiusMini(c, { size: 34, still: prefs.calm }); }); }
  var CONN = { on: ['on', 'Connected'], busy: ['busy', 'Connecting…'], slow: ['busy', 'Slow connection'], offline: ['', 'Offline'], off: ['', 'Off'] };
  function renderConn() {
    var s = CONN[S.conn] || CONN.off, c = $('.h-conn', app), b = $('#h-net'), end = atEnd(); if (c) { c.className = 'h-conn ' + s[0]; c.innerHTML = '<i></i><span>' + s[1] + '</span>'; }
    if (b) b.innerHTML = S.conn === 'offline' ? '<div class="h-net">' + ic('cloudOff') + '<span>You’re offline. Keep writing; messages send when you’re back.</span></div>' : S.conn === 'slow' ? '<div class="h-net">' + ic('clock') + '<span>Live updates are blocked on this network, so new messages can take a few seconds.</span></div>' : ''; if (b && end) toEnd();
  }
  function isPic(f) { return /^image\/(jpeg|png|webp|gif|avif)$/.test(f.mime); }
  function fileWord(fs) { var pics = fs.every(isPic); return fs.length === 1 ? (pics ? 'Photo' : fs[0].name) : fs.length + (pics ? ' photos' : ' files'); }
  function callText(m) { var v = m.meta.video ? 'Video call' : 'Voice call'; return m.meta.secs ? v + ', ' + U.dur(m.meta.secs * 1000) : m.from === S.me.id ? v + ', no answer' : 'Missed ' + v.toLowerCase(); }
  function sysText(m) {
    var w = m.from === S.me.id ? 'You' : m.who ? m.who.name : 'Someone', who = (m.meta.who || []).join(', ');
    return { created: w + ' started the group', added: w + ' added ' + who, removed: w + ' removed ' + who, left: w + ' left', renamed: w + ' named the group “' + m.meta.title + '”' }[m.meta.ev] || '';
  }
  function preview(m) {
    if (!m) return ''; if (m.deleted) return 'Message deleted'; if (m.kind === 'sys') return sysText(m);
    var t = m.kind === 'file' ? fileWord(m.files) + (m.body ? ': ' + m.body : '') : m.kind === 'invite' ? 'Invite to ' + (m.meta.wname || 'play') : m.kind === 'call' ? callText(m) : m.body;
    return t.replace(/\s+/g, ' ').slice(0, 140);
  }
  function lastOut(id) { return S.outbox.filter(function (x) { return x.conv === id; }).pop(); }
  function lastAt(c) { var o = lastOut(c.id); return Math.max(Date.parse(c.last_at), o ? Date.parse(o.at) : 0); }
  function sorted() { return convList().sort(function (a, b) { return lastAt(b) - lastAt(a); }); }
  function typingIn(c) { var t = ui.typing[c.id] || {}; return Object.keys(t).filter(function (u) { return Date.now() - t[u] < 5000 && c.members.some(function (m) { return m.id === u; }); }); }
  function item(attrs, pic, name, time, sub, tail, cls) { return '<button class="h-item ' + (cls || '') + '" ' + attrs + '>' + pic + '<span class="t"><span class="r1"><span class="nm" dir="auto">' + name + '</span>' + (time || '') + '</span><span class="r2"><span class="pv" dir="auto">' + sub + '</span>' + (tail || '') + '</span></span></button>'; }
  function chatItem(c, i) {
    var o = lastOut(c.id), l = c.last, pv, tick = '', on = ui.open === c.id && ui.view === 'chats';
    if (typingIn(c).length) pv = '<em>typing…</em>';
    else if (c.draft && !on) pv = '<em>Draft:</em> ' + esc(c.draft.slice(0, 80));
    else if (o) pv = (o.state === 'failed' ? '<em class="bad">Not sent:</em> ' : 'You: ') + esc(o.body || (o.files.length ? fileWord(o.files) : 'Invite'));
    else if (l) pv = (/^(sys|call)$/.test(l.kind) || l.deleted ? '' : l.from === S.me.id ? 'You: ' : c.kind === 'group' && l.who ? esc(l.who.name) + ': ' : '') + esc(preview(l));
    else pv = 'Say hi!';
    if (o) tick = ic(o.state === 'failed' ? 'warn' : 'clock'); else if (l && l.from === S.me.id && !/^(sys|call)$/.test(l.kind) && !l.deleted) tick = tickIcon(c, l);
    return item('style="--i:' + Math.min(i, 10) + '" data-chat="' + c.id + '"' + (on ? ' aria-current="true"' : ''), cav(c), esc(title(c)), (c.muted ? ic('bellOff', 'mut') : '') + '<time>' + (l || o ? U.short(lastAt(c)) : '') + '</time>', pv,
      c.unread ? '<span class="h-unread' + (c.muted ? ' quiet' : '') + '" aria-label="' + c.unread + ' unread">' + (c.unread > 99 ? '99+' : c.unread) + '</span>' : '<span class="tick">' + tick + '</span>', (on ? 'on ' : '') + (c.unread ? 'unread' : ''));
  }
  function renderSide() {
    var s = $('.h-side', app); if (!s) return;
    if (!$('.h-list', s)) {
      s.innerHTML = '<div class="h-side-head"><h1>Huddle</h1><button class="h-conn" data-act="reconnect" aria-live="polite"></button><button class="h-btn icon ghost" data-act="new" title="New chat (Ctrl+Shift+O)" aria-label="New chat or group">' + ic('plus') + '</button></div><label class="h-search">' + ic('search') + '<input id="h-q" type="search" placeholder="Search" aria-label="Search people and messages" autocomplete="off"><kbd>Ctrl K</kbd></label><div class="h-list"></div>';
      renderConn();
    }
    var L = $('.h-list', s), q = ui.q.trim().toLowerCase(), html = '', list = sorted(), req = friendIds('in');
    if (q) {
      list = list.filter(function (c) { return title(c).toLowerCase().indexOf(q) >= 0 || c.members.some(function (m) { return m.id !== S.me.id && (m.handle.indexOf(q) >= 0 || m.name.toLowerCase().indexOf(q) >= 0); }); });
      html = list.map(chatItem).join('');
      var ppl = friendIds().filter(function (id) { return !dmOf(id) && (nameOf(id).toLowerCase().indexOf(q) >= 0 || person(id).handle.indexOf(q) >= 0); });
      if (ppl.length) html += '<div class="h-sec">Friends</div>' + ppl.map(function (id) { return item('data-dm="' + id + '"', av(id, '', true), esc(nameOf(id)), '', '@' + esc(person(id).handle)); }).join('');
      if (q.length > 1) html += '<div class="h-sec">Messages</div>' + (ui.found && ui.found.q === q ? ui.found.list.filter(function (m) { return S.convs[m.c]; }).map(function (m) { return item('data-chat="' + m.c + '" data-at="' + m.id + '"', cav(S.convs[m.c], 's'), esc(title(S.convs[m.c])), '<time>' + U.short(T(m)) + '</time>', hit(preview(m), q)); }).join('') || '<p class="h-none">Nothing matches “' + esc(q) + '”.</p>' : ui.found && ui.found.fail === q ? '<p class="h-none">Searching messages needs a connection.</p>' : skeleton(2));
    } else {
      if (req.length) html = item('data-go="friends"', av(req[0]), req.length > 1 ? req.length + ' friend requests' : 'Friend request', '', esc(req.slice(0, 3).map(first).join(', ')) + (req.length > 1 ? ' want to be friends' : ' wants to be friends'), '', 'req');
      html += list.map(chatItem).join('');
      if (!list.length) html += !S.ready ? skeleton(6) : friendIds().length ? '<div class="h-empty"><b>Your chats live here</b><p>Pick a friend and say something nice.</p><button class="h-btn pri" data-act="new">' + ic('plus') + ' Start a chat</button></div>' : '<div class="h-empty"><b>Cozy, but quiet</b><p>Add a friend by their O-Account name to start talking.</p><button class="h-btn pri" data-go="friends">' + ic('plus') + ' Add a friend</button></div>';
    }
    if (L._h === html) return;
    var top = L.scrollTop, f = doc.activeElement && L.contains(doc.activeElement) ? doc.activeElement.dataset.chat : null;
    L._h = html; L.classList.toggle('settled', !!ui.settled); L.innerHTML = html; L.scrollTop = top; if (S.ready && list.length) ui.settled = true;
    if (f) { var x = $('.h-item[data-chat="' + f + '"]', L); if (x) x.focus({ preventScroll: true }); }
  }
  function hit(t, q) { var i = t.toLowerCase().indexOf(q); if (i < 0) return esc(t); var a = Math.max(0, i - 18); return (a ? '…' : '') + esc(t.slice(a, i)) + '<mark>' + esc(t.slice(i, i + q.length)) + '</mark>' + esc(t.slice(i + q.length)); }
  function skeleton(n) { var s = ''; for (var i = 0; i < n; i++) s += '<div class="h-skel" style="--w:' + (45 + (i * 37) % 45) + '%"><i></i><span><b></b><u></u></span></div>'; return '<div role="status" aria-label="Loading">' + s + '</div>'; }
  function renderMain() {
    var main = $('.h-main', app); if (!main) return; stopMicTest(); if (ui.pop) ui.pop(); main._chat = null;
    if (ui.view === 'chats' && S.convs[ui.open]) { renderChat(main); return; }
    ({ friends: renderFriends, invites: renderInvites, settings: renderSettings }[ui.view] || renderHome)(main); paintCall();
  }
  var SLOT = '<div id="h-callslot"></div><div id="h-callbar"></div>';
  function greet() { var h = new Date().getHours(); return h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }
  function renderHome(main) {
    var on = friendIds().filter(D.online), inv = openInvites(), any = friendIds().length;
    main.innerHTML = SLOT + '<div class="h-page h-home"><div class="h-hero">' + av(S.me.id, 'xl') + '<h2 tabindex="-1">' + greet() + ', <span dir="auto">' + esc(S.me.name) + '</span></h2><p>' + (on.length ? (on.length === 1 ? esc(nameOf(on[0])) + ' is' : on.length + ' friends are') + ' around right now.' : any ? 'Nobody’s around just now. Leave a message and they’ll see it.' : 'Huddle is better with friends. Add someone you know.') + '</p>' +
      (on.length ? '<div class="h-around">' + on.slice(0, 8).map(function (id) { return '<button data-dm="' + id + '">' + av(id, 'm', true) + '<small dir="auto">' + esc(nameOf(id)) + '</small></button>'; }).join('') + '</div>' : '') +
      '<div class="ctas">' + (any ? '<button class="h-btn pri lg" data-act="new">' + ic('chat') + ' New chat</button><button class="h-btn lg" data-act="invite-any">' + ic('game') + ' Play together</button>' : '<button class="h-btn pri lg" data-go="friends">' + ic('friends') + ' Add a friend</button>') + '</div>' +
      (inv.length ? '<button class="h-note" data-go="invites">' + ic('game') + '<span><b>' + inv.length + (inv.length > 1 ? ' invites' : ' invite') + '</b> waiting to play</span></button>' : '') + '</div></div>';
  }

  /* ================================================================ one chat */
  function pseudo(o) { return { id: o.id, c: o.conv, from: S.me.id, kind: o.kind, body: o.body, meta: o.meta, re: o.reply, at: o.at, files: o.files.map(function (f) { return { name: f.name, mime: f.mime, size: f.size, w: f.w, h: f.h, local: f }; }), reacts: {}, pend: o }; }
  function rowsOf(c) { return c.msgs.concat(S.outbox.filter(function (o) { return o.conv === c.id; }).map(pseudo)); }
  function openChat(id, at) {
    stashDraft(); var c = S.convs[id]; if (!c) return;
    if (ui.open !== id || ui.view !== 'chats') { ui.newFrom = c.unread ? c.read_at : null; ui.newId = null; ui.away = 0; }
    ui.view = 'chats'; ui.open = id; ui.reply = ui.edit = null; ui.jump = at || null; render(); if (!COARSE) focusText();
    if (!c.fresh) D.history(id, false).then(function () { if (ui.open === id && ui.view === 'chats') { renderMsgs(true); viewNow(); } }, function (e) {
      var b = $('#h-msgs'); if (ui.open === id && b && !c.msgs.length) b.innerHTML = '<div class="h-empty"><b>Couldn’t load this chat</b><p>' + esc(why(e)) + '</p><button class="h-btn" data-act="reload">Try again</button></div>';
    });
    viewNow();
  }
  function openDm(uid) {
    var c = dmOf(uid); if (c) { openChat(c.id); return Promise.resolve(c); }
    return D.call('hud_dm', { p_user: uid }).then(function (x) { x = D.setConv(x); D.save(); openChat(x.id); return x; }).catch(oops('Couldn’t open the chat'));
  }
  function viewNow() { D.view(ui.gate === 'open' && ui.view === 'chats' && ui.open && active() && atEnd() ? ui.open : null); }
  function stashDraft() { var t = $('#h-text'), c = S.convs[ui.open]; if (t && c && !ui.edit) { c.draft = t.value; D.save(); } }
  function atEnd() { var b = $('#h-msgs'); return !b || b.scrollHeight - b.scrollTop - b.clientHeight < 90; }
  function toEnd(smooth) { var b = $('#h-msgs'); if (!b) return; b.scrollTo({ top: b.scrollHeight, behavior: smooth && !prefs.calm ? 'smooth' : 'auto' }); ui.away = 0; jumpBtn(); }
  function jumpBtn() { var j = $('#h-jump'), b = $('#h-msgs'); if (!j || !b) return; j.classList.toggle('on', b.scrollHeight - b.scrollTop - b.clientHeight > 240 || (!!ui.away && !atEnd()));   // only once you are properly scrolled up
    j.innerHTML = ic('down') + (ui.away ? '<b>' + ui.away + ' new</b>' : ''); }
  function statusLine(c) {
    if (c.kind === 'group') { var on = c.members.filter(function (m) { return m.id !== S.me.id && D.online(m.id); }).length; return c.members.length + (c.members.length === 1 ? ' person' : ' people') + (on ? ', ' + on + ' around' : ''); }
    var o = other(c); if (!o) return 'This account was deleted'; if (!isFriend(o)) return '@' + esc(person(o).handle);
    return D.online(o) ? 'Around now' : S.friends[o].seen ? 'Last here ' + U.ago(Date.parse(S.friends[o].seen)) : 'Away';
  }
  function renderChat(main) {
    var c = S.convs[ui.open], dm = c.kind === 'dm', o = dm ? other(c) : null, can = !dm || isFriend(o), n = esc(title(c));
    main.innerHTML = SLOT + '<header class="h-head"><button class="h-btn icon ghost h-back" data-act="back" aria-label="Back to chats">' + ic('back') + '</button><button class="h-who" data-act="info" aria-label="' + n + ', details">' + cav(c) + '<span class="t"><span class="nm" dir="auto">' + n + '</span><span class="st" id="h-st">' + statusLine(c) + '</span></span></button><div class="acts">' +
      (dm && can ? '<button class="h-btn icon ghost" data-act="voice" title="Voice call" aria-label="Voice call">' + ic('phone') + '</button><button class="h-btn icon ghost" data-act="video" title="Video call" aria-label="Video call">' + ic('video') + '</button>' : '') + (can ? '<button class="h-btn h-play" data-act="invite" title="Invite to play">' + ic('game') + '<span>Play</span></button>' : '') + '<button class="h-btn icon ghost h-info" data-act="info" title="Details" aria-label="Details">' + ic('more') + '</button></div></header><div id="h-net"></div>' +
      '<div class="h-msgwrap"><div class="h-msgs" id="h-msgs" role="log" aria-label="Messages in ' + n + '" tabindex="0"></div><button id="h-jump" class="h-jump" data-act="end" aria-label="Go to the newest message"></button><div class="h-drop" aria-hidden="true"><div>' + ic('clip') + '<b>Drop to share with ' + n + '</b></div></div></div><div class="h-typing" id="h-typing" aria-live="polite"></div>' +
      (can ? '<div class="h-compose"><div id="h-ctx"></div><div class="h-tray" id="h-tray"></div><div class="h-bar"><button class="h-btn icon ghost" data-act="attach" title="Add a photo, file or screenshot" aria-label="Add a photo, file or screenshot" aria-haspopup="menu">' + ic('plus') + '</button><textarea id="h-text" rows="1" maxlength="8000" dir="auto" placeholder="Message ' + n + '" aria-label="Message ' + n + '"></textarea><button class="h-btn icon ghost" data-act="emoji" title="Emoji" aria-label="Emoji" aria-haspopup="menu">' + ic('smile') + '</button><button class="h-btn icon pri h-send" data-act="send" title="Send" aria-label="Send">' + ic('send') + '</button></div><input type="file" id="h-file" multiple hidden></div>'
        : '<div class="h-closed">' + (!o ? 'This account was deleted. You can still read the chat.' : S.blocked[o] ? 'You blocked ' + n + '. <button data-unblock="' + o + '">Unblock</button>' : 'You and ' + n + ' aren’t friends any more, so this chat is read-only.') + '</div>');
    main._chat = c.id; var t = $('#h-text'), b = $('#h-msgs'); if (t) { t.value = c.draft || ''; grow(t); }
    renderMsgs(true); renderTyping(); renderTray(); renderCtx(); renderConn(); paintCall();
    b.addEventListener('scroll', function () { if (b.scrollTop < 240) older(); if (atEnd()) { ui.away = 0; viewNow(); } jumpBtn(); }, { passive: true });
  }
  function renderMsgs(end) {
    var b = $('#h-msgs'), c = S.convs[ui.open]; if (!b || !c) return; var list = rowsOf(c), html, prev = null;
    if (!list.length) {
      b.innerHTML = !c.fresh && c.last ? '<div class="h-loading">' + skeleton(4) + '</div>' : '<div class="h-hello">' + cav(c, 'l') + '<h3 dir="auto">' + esc(title(c)) + '</h3><p>' + (c.kind === 'dm' ? 'This is the start of something good.' : 'Fresh group, blank page.') + '</p><button class="h-btn lg" data-act="wave"><span class="h-wave" aria-hidden="true">👋</span> Wave hello</button></div>'; return;
    }
    if (ui.newFrom && !ui.newId && (c.fresh || !c.unread)) { var f = Date.parse(ui.newFrom), nw = list.filter(function (m) { return !m.pend && m.from !== S.me.id && T(m) > f; })[0]; ui.newId = nw ? nw.id : null; ui.newFrom = null; }
    html = c.more ? '<div class="h-older" id="h-older"></div>' : '<div class="h-start">' + (c.kind === 'group' ? (c.role === 'owner' ? 'The beginning of ' + esc(title(c)) + '.' : 'Messages from before you joined aren’t shown.') : 'The beginning of your chat with ' + esc(title(c)) + '.') + '</div>';
    list.forEach(function (m) { html += rowHtml(m, prev, c); prev = m; });
    b.innerHTML = html; fill(b); marks();
    if (ui.jump) {
      var j = $('[data-id="' + ui.jump + '"]', b); if (j) { j.scrollIntoView({ block: 'center' }); flash(j); ui.jump = null; jumpBtn(); return; }
      if (c.more && c.fresh) { older(true); return; } if (c.fresh) ui.jump = null;
    }
    if (end) { var d = $('.h-new', b); if (d && b.scrollHeight - d.offsetTop > b.clientHeight) b.scrollTop = d.offsetTop - 60; else toEnd(); }
    jumpBtn();
  }
  function flash(el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
  var olderBusy = false;
  function older(seek) {
    var c = S.convs[ui.open], b = $('#h-msgs'); if (!c || !c.more || olderBusy || !c.fresh || !c.msgs.length) return;
    var el = $('#h-older'), id = c.id; olderBusy = true; if (el) el.innerHTML = '<span class="h-dots"><i></i><i></i><i></i></span>';
    D.history(id, true).then(function () {
      olderBusy = false; if (ui.open !== id || !b.isConnected) return; if (seek) { renderMsgs(); return; }
      var h = b.scrollHeight, t = b.scrollTop; renderMsgs(); b.scrollTop = t + b.scrollHeight - h;
    }, function () { olderBusy = false; if (el) el.innerHTML = '<button class="h-btn sm" data-act="older">Couldn’t load more. Try again</button>'; });
  }
  function reads(c, m) { var n = { d: 0, r: 0, who: [], all: 0 }, t = T(m); c.members.forEach(function (x) { if (x.id === S.me.id || Date.parse(x.joined_at || 0) > t) return; n.all++; if (Date.parse(x.read_at) >= t) { n.r++; n.who.push(x.name); } if (Date.parse(x.delivered_at) >= t) n.d++; }); return n; }
  function tickIcon(c, m) { var n = reads(c, m); return n.r && n.r >= n.all ? ic('check2', 'read') : n.all && n.d >= n.all ? ic('check2') : ic('check'); }
  function marks() {
    var c = S.convs[ui.open]; if (!c) return; var by = {}; c.msgs.forEach(function (m) { by[m.id] = m; });
    $$('#h-msgs [data-tk]').forEach(function (t) {
      var m = by[t.dataset.tk]; if (!m) return; var n = reads(c, m), h = tickIcon(c, m), say = n.r ? (c.kind === 'dm' ? 'Read' : 'Read by ' + n.who.join(', ')) : n.d ? 'Delivered' : 'Sent';
      if (t._h !== h) { t._h = h; t.innerHTML = h; } t.title = say; t.setAttribute('aria-label', say);
    });
  }

  /* ---------------------------------------------------------------- drawing messages */
  var QUICK = ['❤️', '😂', '👍', '🔥', '🥹', '🎉'];
  var EMO = /^(?:\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*|\p{Regional_Indicator}{2}|\s){1,8}$/u;
  /* links are shown in full, so nobody is surprised by where they lead */
  function linkify(t) {
    return String(t).split(/(\bhttps?:\/\/[^\s<>"]+)/).map(function (s, i) {
      if (!(i % 2)) return esc(s); var tail = (s.match(/[.,!?:;'\])]+$/) || [''])[0]; if (/^\)/.test(tail) && s.indexOf('(') >= 0) tail = tail.slice(1); var u = s.slice(0, s.length - tail.length);
      return '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer nofollow">' + esc(u) + '</a>' + esc(tail);
    }).join('');
  }
  function rowHtml(m, prev, c) {
    var t = T(m), out = '', cut = !prev || day0(T(prev)) !== day0(t), mine = m.from === S.me.id;
    if (cut) out += '<div class="h-day"><span>' + esc(U.day(t)) + '</span></div>';
    if (ui.newId === m.id) { out += '<div class="h-new"><span>New</span></div>'; cut = true; }
    if (m.kind === 'sys') return out + '<div class="h-sys" data-id="' + m.id + '" dir="auto">' + esc(sysText(m)) + '</div>';
    if (m.kind === 'call') return out + '<div class="h-sys call" data-id="' + m.id + '">' + ic(m.meta.video ? 'video' : 'phone') + ' ' + esc(callText(m)) + ' <time>' + U.time(t) + '</time></div>';
    var join = !cut && prev.from === m.from && !/^(sys|call)$/.test(prev.kind) && t - T(prev) < 3e5, name = m.who ? m.who.name : mine ? S.me.name : 'Deleted account', grp = c.kind === 'group' && !mine;
    return out + '<div class="h-row' + (mine ? ' me' : '') + (join ? '' : ' gap') + (m.pend ? ' pend ' + m.pend.state : '') + '" data-id="' + m.id + '" tabindex="-1" role="group" aria-label="' + esc((mine ? 'You' : name) + ', ' + U.time(t)) + '">' + (grp ? '<span class="who">' + (join ? '' : m.who ? av(m.from, 's') : '') + '</span>' : '') +
      '<div class="h-stack">' + (grp && !join ? '<span class="h-from" dir="auto" style="--c:' + HUES[(m.who ? m.who.hue : 7) % 8] + '">' + esc(name) + '</span>' : '') + bubble(m, mine, c) + reacts(m) + '</div>' +
      (m.deleted || m.pend ? '' : '<div class="h-tools">' + tool('react', 'smile', 'React') + tool('reply', 'reply', 'Reply') + tool('menu', 'more', 'More') + '</div>') + '</div>';
  }
  function tool(k, i, label) { return '<button tabindex="-1" data-t="' + k + '" title="' + label + '" aria-label="' + label + '">' + ic(i) + '</button>'; }
  function quote(m, c) {
    if (!m.re) return ''; var r = c.msgs.filter(function (x) { return x.id === m.re; })[0];
    return '<button class="h-quote" data-jump="' + m.re + '">' + (r ? '<b dir="auto">' + esc(r.from === S.me.id ? 'You' : r.who ? r.who.name : 'Someone') + '</b><span dir="auto">' + esc(preview(r)) + '</span>' : '<b>Earlier message</b><span>Select to find it</span>') + '</button>';
  }
  function bubble(m, mine, c) {
    if (m.deleted) return '<div class="h-bub gone">' + ic('trash') + ' Message deleted</div>';
    var q = quote(m, c), st = '<span class="h-meta"><time title="' + esc(U.full(T(m))) + '">' + U.time(T(m)) + '</time>' + (m.edited ? ' edited' : '') + (mine ? m.pend ? '<span class="tk">' + ic(m.pend.state === 'failed' ? 'warn' : 'clock') + '</span>' : '<span class="tk" role="img" data-tk="' + m.id + '"></span>' : '') + '</span>';
    var fix = !m.pend ? '' : m.pend.state === 'failed' ? '<div class="h-fix" role="alert"><span>' + esc(m.pend.err || 'Not sent.') + '</span><button data-t="retry">Try again</button><button data-t="cancel">Remove</button></div>' : m.pend.tries > 1 ? '<div class="h-fix wait"><span>Waiting for a connection</span><button data-t="cancel">Cancel</button></div>' : '';
    if (m.kind === 'text') return '<div class="h-bub' + (!m.re && m.body.length < 40 && EMO.test(m.body) ? ' big' : '') + '">' + q + '<span class="tx" dir="auto">' + linkify(m.body) + '</span>' + st + '</div>' + fix;
    if (m.kind === 'invite') return inviteCard(m, mine, c) + '<div class="h-metaline">' + st + '</div>' + fix;
    var ps = m.files.filter(isPic), fs = m.files.filter(function (f) { return !isPic(f); });
    return '<div class="h-bub files' + (ps.length ? ' pic' : '') + (m.body ? ' cap' : '') + '">' + q +
      (ps.length ? '<div class="h-pics n' + Math.min(ps.length, 4) + '">' + ps.map(function (f) { return '<button class="h-pic" data-pic="' + esc(f.path || '') + '" aria-label="Open ' + esc(f.name) + '" style="' + (ps.length === 1 ? box(f) : '') + '"><img alt="' + esc(f.name) + '" data-src="' + esc(f.thumb || f.path || '') + '"' + (f.local ? ' data-local="' + m.files.indexOf(f) + '"' : '') + '></button>'; }).join('') + '</div>' : '') +
      fs.map(function (f) { return '<button class="h-file" data-file="' + esc(f.path || '') + '"' + (f.path ? '' : ' disabled') + ' aria-label="Download ' + esc(f.name) + ', ' + U.size(f.size) + '"><span class="fi">' + ic('file') + '<small>' + esc(ext(f.name)) + '</small></span><span class="ft"><b dir="auto">' + esc(f.name) + '</b><small>' + U.size(f.size) + '</small></span>' + (f.path ? '<span class="fd">' + ic('down') + '</span>' : '') + '</button>'; }).join('') +
      (m.pend && m.pend.state !== 'failed' ? '<div class="h-prog" role="progressbar" aria-label="Uploading" aria-valuemin="0" aria-valuemax="100"><i></i><span></span><button data-t="cancel" aria-label="Cancel upload">' + ic('x') + '</button></div>' : '') + (m.body ? '<span class="tx" dir="auto">' + linkify(m.body) + '</span>' : '') + st + '</div>' + fix;
  }
  function ext(n) { var e = (n.match(/\.([a-z0-9]{1,5})$/i) || [])[1]; return e ? e.toUpperCase() : 'FILE'; }
  function box(f) { var w = f.w || 4, h = f.h || 3, s = f.w ? Math.min(1, 340 / w, 360 / h) : 80; return 'aspect-ratio:' + w + '/' + h + ';width:' + Math.max(120, Math.round(w * s)) + 'px'; }
  function reacts(m) {
    var r = m.reacts || {}, k = Object.keys(r); if (!k.length) return '';
    return '<div class="h-reacts">' + k.map(function (e) { var mine = r[e].indexOf(S.me.id) >= 0, who = r[e].map(first).join(', '); return '<button class="h-react' + (mine ? ' mine' : '') + '" data-react="' + esc(e) + '" aria-pressed="' + mine + '" title="' + esc(who) + '" aria-label="' + esc(e + ' from ' + who) + '">' + esc(e) + (r[e].length > 1 ? '<small>' + r[e].length + '</small>' : '') + '</button>'; }).join('') + '</div>';
  }
  function outItem(id) { return S.outbox.filter(function (x) { return x.id === id; })[0]; }
  /* pictures and upload progress are filled in after the text is on screen */
  function fill(root) {
    $$('img[data-src]', root).forEach(function (im) {
      var box = im.closest('.h-pic'), row = im.closest('[data-id]');
      function done(u) { im.onload = function () { im.classList.add('in'); box.classList.remove('load'); if (ui.stick) toEnd(); }; im.removeAttribute('data-src'); im.src = u; }
      if (im.dataset.local) { var o = outItem(row.dataset.id), f = o && o.files[+im.dataset.local]; if (f) done(localUrl(f)); return; }
      box.classList.add('load'); D.blobs.url(im.dataset.src).then(done, function () { box.classList.remove('load'); box.classList.add('broke'); });
    });
    $$('.h-row.pend', root).concat(root.classList.contains('pend') ? [root] : []).forEach(function (r) { var o = outItem(r.dataset.id); if (o) progress(o, r); });
  }
  var localUrls = new WeakMap(); function localUrl(f) { var b = f.thumb || f.blob; if (!localUrls.has(b)) localUrls.set(b, URL.createObjectURL(b)); return localUrls.get(b); }
  function progress(o, row) {
    row = row || $('#h-msgs [data-id="' + o.id + '"]'); var p = row && $('.h-prog', row); if (!p) return; var n = Math.round(o.pct * 100);
    p.setAttribute('aria-valuenow', n); $('i', p).style.transform = 'scaleX(' + o.pct + ')'; $('span', p).textContent = !navigator.onLine ? 'Waiting for a connection' : o.state === 'queued' ? 'Waiting' : n < 100 ? n + '%' : 'Finishing';
  }
  /* add or refresh one message without redrawing the others */
  function putRow(m, isNew) {
    var b = $('#h-msgs'), c = S.convs[ui.open]; if (!b || !c || m.c !== c.id) return;
    var el = $('[data-id="' + m.id + '"]', b), list = rowsOf(c), i = list.map(function (x) { return x.id; }).indexOf(m.id), end = atEnd() || ui.stick, mine = m.from === S.me.id; if (i < 0) return;
    if (!el && (!$('.h-row,.h-sys', b) || i < list.length - 1)) { renderMsgs(end); return; }
    var tmp = doc.createElement('div'); tmp.innerHTML = rowHtml(list[i], i ? list[i - 1] : null, c); var n = tmp.lastElementChild;
    if (el) { var was = $$('img.in', el); $$('.h-pic img', n).forEach(function (im, k) { if (was[k]) { im.src = was[k].src; im.className = 'in'; im.removeAttribute('data-src'); } }); var f = el.contains(doc.activeElement); el.replaceWith(n); if (f) n.focus({ preventScroll: true }); }
    else { n.classList.add('new'); while (tmp.firstChild) b.appendChild(tmp.firstChild); }
    fill(n); marks();
    if (!el && (end || mine)) { ui.stick = true; toEnd(true); clearTimeout(ui.stickT); ui.stickT = setTimeout(function () { ui.stick = false; }, 900); } else if (!el && isNew) { ui.away++; jumpBtn(); } else if (end) toEnd();
  }
  function renderTyping() {
    var c = S.convs[ui.open], t = $('#h-typing'); if (!c || !t) return; var w = typingIn(c), html = w.length ? '<span class="h-dots"><i></i><i></i><i></i></span>' + esc(w.length > 2 ? 'Several people are typing' : w.map(first).join(' and ') + (w.length > 1 ? ' are' : ' is') + ' typing') : '';
    if (t._h !== html) { t._h = html; t.innerHTML = html; t.classList.toggle('on', !!html); }
  }

  /* ---------------------------------------------------------------- composer */
  function focusText() { var t = $('#h-text'); if (t) { t.focus({ preventScroll: true }); t.selectionStart = t.selectionEnd = t.value.length; } }
  function grow(t) { t.style.height = 'auto'; t.style.height = Math.min(170, t.scrollHeight) + 'px'; $('.h-send').classList.toggle('ready', !!(t.value.trim() || (ui.staged[ui.open] || []).length)); }
  function renderCtx() {
    var x = $('#h-ctx'), m = ui.reply || ui.edit; if (!x) return;
    x.innerHTML = m ? '<div class="h-ctx">' + ic(ui.edit ? 'edit' : 'reply') + '<span class="t"><b dir="auto">' + (ui.edit ? 'Editing your message' : 'Replying to ' + esc(m.from === S.me.id ? 'yourself' : m.who ? m.who.name : 'a message')) + '</b><span dir="auto">' + esc(preview(m)) + '</span></span><button class="h-btn icon sm ghost" data-act="noctx" aria-label="Cancel">' + ic('x') + '</button></div>' : '';
  }
  function renderTray() {
    var x = $('#h-tray'), l = ui.staged[ui.open] || [], t = $('#h-text'); if (!x) return;
    x.innerHTML = l.map(function (f, i) {
      return f.wait ? '<div class="h-st wait" role="status" aria-label="Getting ready"><span class="h-dots"><i></i><i></i><i></i></span></div>' : '<div class="h-st">' + (isPic(f) ? '<img src="' + localUrl(f) + '" alt="">' : '<span class="fi">' + ic('file') + '<small>' + esc(ext(f.name)) + '</small></span>') + '<span class="cap" dir="auto">' + esc(f.name) + '<small>' + U.size(f.size) + '</small></span><button data-unstage="' + i + '" aria-label="Remove ' + esc(f.name) + '">' + ic('x') + '</button></div>';
    }).join('');
    x.classList.toggle('on', !!l.length); if (t) grow(t);
  }
  function stage(files, name) {
    var id = ui.open; if (!id || !$('#h-text')) return; var l = ui.staged[id] = ui.staged[id] || [];
    Array.prototype.slice.call(files).forEach(function (f) {
      if (l.length >= 10) { toast('10 files at a time', 'Send these first, then add more.'); return; }
      var hold = { wait: 1 }; l.push(hold); renderTray();
      D.prepare(f, name || (!f.name || f.name === 'image.png' ? shotName() : '')).then(function (r) { l[l.indexOf(hold)] = r; }, function (e) { l.splice(l.indexOf(hold), 1); toast('Can’t add ' + (f.name || 'that file'), why(e), { bad: 1 }); }).then(function () { if (ui.open === id) { renderTray(); if (!COARSE) focusText(); } });
    });
  }
  function send(quickText) {
    var t = $('#h-text'), id = ui.open, c = S.convs[id]; if (!c || !t) return; var v = quickText || t.value.trim(), l = quickText ? [] : ui.staged[id] || [], re = ui.reply && ui.reply.id;
    if (l.some(function (f) { return f.wait; }) || !v && !l.length) return;
    if (ui.edit) {
      var m = ui.edit; if (!v) return; ui.edit = null; t.value = c.draft || ''; grow(t); renderCtx(); if (v === m.body) return;
      D.call('hud_edit', { p_id: m.id, p_body: v }).catch(function (e) { toast('Couldn’t save the edit', why(e), { bad: 1 }); if (ui.open === id && !t.value) { ui.edit = m; t.value = v; grow(t); renderCtx(); } }); return;
    }
    ui.reply = null; if (!quickText) { t.value = c.draft = ''; ui.staged[id] = []; }
    D.post(id, l.length ? 'file' : 'text', { body: v, files: l, reply: re }); renderCtx(); renderTray(); chime('send'); if (!COARSE || doc.activeElement === t) t.focus();
    var s = $('.h-send svg'); if (s && !prefs.calm) s.animate([{ transform: 'none' }, { transform: 'translate(16px,-16px) scale(.5)', opacity: 0, offset: .45 }, { transform: 'translate(-12px,12px) scale(.5)', opacity: 0, offset: .46 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.3,.7,.3,1)' });
  }
  /* little celebration: emoji or sparks fly out of an element (Web Animations, no libraries) */
  function burst(el, items, n) {
    if (prefs.calm || !el || !el.getBoundingClientRect) return;
    var r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (var i = 0; i < (n || 10); i++) {
      var p = doc.createElement('span'); p.className = 'h-spark'; p.textContent = items[i % items.length];
      p.style.left = cx + 'px'; p.style.top = cy + 'px'; doc.body.appendChild(p);
      var a = Math.random() * Math.PI * 2, d = 50 + Math.random() * 90, x = Math.cos(a) * d, y = Math.sin(a) * d - 40;
      var an = p.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 1 }, { transform: 'translate(calc(-50% + ' + x + 'px),calc(-50% + ' + y + 'px)) scale(1.15) rotate(' + ((Math.random() - .5) * 90) + 'deg)', opacity: 1, offset: .6 }, { transform: 'translate(calc(-50% + ' + x * 1.2 + 'px),calc(-50% + ' + (y + 60) + 'px)) scale(.8)', opacity: 0 }], { duration: 900 + Math.random() * 500, easing: 'cubic-bezier(.2,.8,.3,1)' });
      an.onfinish = (function (q) { return function () { q.remove(); }; })(p);
    }
  }
  H.burst = burst;
  /* a small menu or picker that floats next to whatever opened it */
  function pop(anchor, html, cls, onPick) {
    if (ui.pop) { var same = ui.popFor === anchor; ui.pop(); if (same) return; }
    var p = doc.createElement('div'), back = doc.activeElement; p.className = 'h-pop ' + (cls || ''); p.setAttribute('role', 'menu'); p.innerHTML = html; doc.body.appendChild(p); ui.popFor = anchor;
    var r = anchor.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight, up = r.top > h + 14;
    p.style.left = Math.max(10, Math.min(innerWidth - w - 10, r.left + r.width / 2 - w / 2)) + 'px'; p.style.top = Math.max(10, Math.min(innerHeight - h - 10, up ? r.top - h - 8 : r.bottom + 8)) + 'px'; p.style.transformOrigin = (up ? 'bottom' : 'top') + ' center';
    function off(e) { if (!p.contains(e.target) && !anchor.contains(e.target)) close(); }
    function keys(e) {
      var it = $$('button', p), i = it.indexOf(doc.activeElement), n = /ArrowDown|ArrowRight/.test(e.key) ? 1 : /ArrowUp|ArrowLeft/.test(e.key) ? -1 : 0;
      if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); close(); if (back && back.focus) back.focus(); } else if (e.key === 'Tab') close();
      if (n && it.length) { e.preventDefault(); it[(i + n + it.length) % it.length].focus(); }
    }
    function close() { p.remove(); doc.removeEventListener('pointerdown', off, true); doc.removeEventListener('keydown', keys, true); ui.pop = ui.popFor = null; }
    ui.pop = close; doc.addEventListener('pointerdown', off, true); doc.addEventListener('keydown', keys, true);
    p.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; e.stopPropagation(); if (!b.dataset.keep) { close(); if (back && back.isConnected) back.focus({ preventScroll: true }); } onPick(b); });
    if (!COARSE && $('button', p)) $('button', p).focus({ preventScroll: true });
  }
  function menu(anchor, items, fn) { pop(anchor, items.filter(Boolean).map(function (x) { return '<button role="menuitem" data-k="' + x[0] + '" class="' + (x[3] || '') + '">' + ic(x[1]) + '<span>' + x[2] + '</span></button>'; }).join(''), 'menu', function (b) { fn(b.dataset.k); }); }
  var EMOJI = '😀 😄 😂 🤣 😊 😍 🥰 😘 😎 🤩 🥳 🥹 🙂 😉 😇 🤔 🤗 🫠 😴 😮 😅 😬 🙄 😢 😭 😡 🤯 😱 🥶 🤒 👍 👎 👏 🙌 🙏 💪 🤝 👋 ✌️ 🤞 👀 💯 ❤️ 🧡 💛 💚 💙 💜 🤎 💔 ✨ ⭐ 🔥 🎉 🎂 🎁 ☕ 🍵 🍕 🍜 🍪 🌧️ ☀️ 🌙 🌈 ❄️ 🍂 🌸 🌊 🏡 🕯️ 🎮 🕹️ 🏆 ⚔️ 🛡️ 🐉 🚗 🏁 🚀 🌌 🎵 🎧 📸 📚 ✅ ❓ ❗'.split(' ');
  function emoji(anchor, fn, keep) { pop(anchor, EMOJI.map(function (e) { return '<button role="menuitem" ' + (keep ? 'data-keep="1" ' : '') + 'aria-label="' + e + '">' + e + '</button>'; }).join(''), 'emoji', function (b) { fn(b.textContent); }); }
  function insert(txt) { var t = $('#h-text'); if (!t) return; var a = t.selectionStart, b = t.selectionEnd; t.value = t.value.slice(0, a) + txt + t.value.slice(b); t.selectionStart = t.selectionEnd = a + txt.length; grow(t); }
  function find(id) { var c = S.convs[ui.open]; return c && c.msgs.filter(function (m) { return m.id === id; })[0]; }
  function react(id, e, on) {
    var m = find(id); if (!m || m.deleted) return; var l = m.reacts[e] || [], had = l.indexOf(S.me.id) >= 0; if (on == null) on = !had; if (on === had) return;
    var before = JSON.parse(JSON.stringify(m.reacts)); m.reacts[e] = on ? l.concat(S.me.id) : l.filter(function (u) { return u !== S.me.id; }); if (!m.reacts[e].length) delete m.reacts[e]; putRow(m);
    if (on) { chime('react'); burst($$('#h-msgs [data-id="' + id + '"] [data-react]').filter(function (x) { return x.dataset.react === e; })[0], [e], 6); }
    D.call('hud_react', { p_id: id, p_emoji: e, p_on: on }).catch(function (er) { m.reacts = before; putRow(m); toast('Reaction not saved', why(er), { bad: 1 }); });
  }
  function known(id) { return !!id && id !== S.me.id && !!S.people[id]; }
  function msgMenu(row, anchor) {
    var m = find(row.dataset.id); if (!m || m.deleted) return; var c = S.convs[ui.open], mine = m.from === S.me.id, boss = c.kind === 'group' && c.role !== 'member', can = !!$('#h-text');
    menu(anchor, [can && ['react', 'smile', 'React'], can && ['reply', 'reply', 'Reply'], m.body && ['copy', 'copy', 'Copy text'], can && mine && (m.kind === 'text' || m.kind === 'file') && ['edit', 'edit', 'Edit'], (mine || boss) && ['del', 'trash', 'Delete for everyone', 'bad'], known(m.from) && ['report', 'flag', 'Report', 'bad']], function (k) {
      if (k === 'react') quick(row, anchor); if (k === 'reply') reply(m); if (k === 'edit') startEdit(m); if (k === 'report') reportBox(m.from);
      if (k === 'copy') navigator.clipboard.writeText(m.body).then(function () { toast('Copied'); }, function () { toast('Couldn’t copy', 'Select the text and copy it instead.', { bad: 1 }); });
      if (k === 'del') confirmBox('Delete this message?', 'It disappears for everyone in the chat' + (m.files.length ? ', and so do its files' : '') + '.', 'Delete', function () {
        return D.call('hud_delete', { p_id: m.id }).then(function (paths) { if (paths && paths.length) cloud.client().storage.from('huddle').remove(paths).catch(function () {}); });
      });
    });
  }
  function quick(row, anchor) {
    pop(anchor, QUICK.map(function (e) { return '<button role="menuitem" aria-label="React ' + e + '">' + e + '</button>'; }).join('') + '<button role="menuitem" data-more="1" aria-label="More emoji">' + ic('plus') + '</button>', 'quick', function (b) {
      if (b.dataset.more) emoji(anchor, function (e) { react(row.dataset.id, e); }); else react(row.dataset.id, b.textContent);
    });
  }
  function reply(m) { if (ui.edit) { ui.edit = null; $('#h-text').value = ''; } ui.reply = m; renderCtx(); focusText(); }
  function startEdit(m) { stashDraft(); ui.reply = null; ui.edit = m; var t = $('#h-text'); if (!t) return; t.value = m.body; grow(t); renderCtx(); focusText(); }

  /* ---------------------------------------------------------------- files, pictures, screenshots */
  function saveAs(b, name) { var a = doc.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; doc.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 30000); }
  function download(path, name, el) {
    if (!path || el && el.classList.contains('busy')) return; if (el) { el.classList.add('busy'); el.style.setProperty('--p', 0); }
    D.blobs.fetch(path, function (a, t) { if (el && t) el.style.setProperty('--p', a / t); }).then(function (b) { saveAs(b, name); if (el) { el.classList.add('done'); setTimeout(function () { el.classList.remove('done'); }, 1600); } }, function (e) { toast('Couldn’t download ' + name, e.net ? 'Check your connection and try again.' : 'This file is no longer available.', { bad: 1 }); }).then(function () { if (el) el.classList.remove('busy'); });
  }
  function viewer(path) {
    var c = S.convs[ui.open], all = []; c.msgs.forEach(function (m) { m.files.filter(isPic).forEach(function (f) { all.push({ f: f, m: m }); }); }); var i = all.map(function (x) { return x.f.path; }).indexOf(path); if (i < 0) return;
    var v = doc.createElement('div'), back = doc.activeElement, n = 0; v.className = 'h-viewer'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true'); v.setAttribute('aria-label', 'Picture');
    v.innerHTML = '<div class="top"><span class="t"></span><button class="h-btn icon ghost" data-v="get" aria-label="Download">' + ic('down') + '</button><button class="h-btn icon ghost" data-v="x" aria-label="Close">' + ic('x') + '</button></div><button class="nav p" data-v="p" aria-label="Previous picture">' + ic('back') + '</button><img alt=""><button class="nav n" data-v="n" aria-label="Next picture">' + ic('back') + '</button>'; doc.body.appendChild(v); var im = $('img', v);
    function show() {
      var x = all[i], k = ++n; $('.t', v).innerHTML = '<b dir="auto">' + esc(x.m.who ? x.m.who.name : 'You') + '</b><small>' + esc(U.full(T(x.m))) + '</small>'; im.alt = x.f.name; im.classList.add('soft'); $('.p', v).hidden = !i; $('.n', v).hidden = i === all.length - 1;
      (x.f.thumb ? D.blobs.url(x.f.thumb).then(function (u) { if (k === n) im.src = u; }, function () {}) : Promise.resolve()).then(function () { return D.blobs.url(x.f.path); }).then(function (u) { if (k === n) { im.src = u; im.classList.remove('soft'); } }, function () { if (k === n) toast('Couldn’t load the picture', 'Check your connection.', { bad: 1 }); });
    }
    function close() { v.remove(); doc.removeEventListener('keydown', keys, true); if (back && back.isConnected) back.focus(); }
    function step(s) { if (all[i + s]) { i += s; show(); } }
    function keys(e) {
      if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); close(); } if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1);
      if (e.key === 'Tab') { var b = $$('button', v).filter(function (x) { return !x.hidden; }), k = b.indexOf(doc.activeElement); e.preventDefault(); b[(k + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus(); }
    }
    doc.addEventListener('keydown', keys, true);
    v.onclick = function (e) { var b = e.target.closest('[data-v]'), k = b && b.dataset.v; if (!b && e.target === v || k === 'x') close(); if (k === 'p') step(-1); if (k === 'n') step(1); if (k === 'get') download(all[i].f.path, all[i].f.name); };
    show(); $('[data-v="x"]', v).focus();
  }
  function grabScreen() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) return Promise.reject(new Error('Screen capture is not available in this browser.'));
    return navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }).then(function (s) {
      var v = doc.createElement('video'); v.muted = true; v.srcObject = s;
      return v.play().then(function () { return new Promise(function (r) { setTimeout(r, 350); }); }).then(function () {
        var c = doc.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0);
        s.getTracks().forEach(function (t) { t.stop(); }); return new Promise(function (r) { c.toBlob(r, 'image/png'); });
      });
    });
  }
  function shotName() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return 'Screenshot ' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + '.' + p(d.getMinutes()) + '.' + p(d.getSeconds()) + '.png'; }
  function attachMenu(btn) {
    menu(btn, [['pic', 'image', 'Photo'], ['file', 'clip', 'File'], EMBED && ['oasis', 'camera', 'Screenshot of OASIS'], navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia && ['screen', 'screen', 'Screenshot of a window']], function (k) {
      var f = $('#h-file'); if (k === 'pic' || k === 'file') { f.accept = k === 'pic' ? 'image/*' : ''; f.value = ''; f.click(); }
      if (k === 'oasis') BR.capture().then(function (d) { if (!d) throw new Error('Try “Screenshot of a window” instead.'); return dataBlob(d); }).then(function (b) { stage([b], shotName()); }).catch(oops('Couldn’t capture OASIS'));
      if (k === 'screen') grabScreen().then(function (b) { global.focus(); stage([b], shotName()); }).catch(function (e) { if (e && e.name !== 'NotAllowedError') toast('Couldn’t capture the window', why(e), { bad: 1 }); });
    });
  }
  function dataBlob(d) { var s = atob(d.slice(d.indexOf(',') + 1)), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new Blob([a], { type: (d.match(/^data:([^;,]+)/) || [])[1] || 'image/png' }); }

  /* ================================================================ game invites */
  function worldsForInvite() { return OASIS.worlds.all().filter(function (w) { return w.status === 'playable'; }); }
  var artCache = {};
  function worldArt(w) {
    if (artCache[w.id]) return artCache[w.id];
    var c = doc.createElement('canvas'); c.width = 480; c.height = 200; var x = c.getContext('2d');
    try { if (w.art) w.art(x, 480, 200, 0); else throw 0; } catch (e) { var g = x.createLinearGradient(0, 0, 480, 200); g.addColorStop(0, w.palette[0]); g.addColorStop(1, w.palette[1]); x.fillStyle = g; x.fillRect(0, 0, 480, 200); }
    try { artCache[w.id] = c.toDataURL('image/jpeg', .82); } catch (e) { artCache[w.id] = ''; }
    return artCache[w.id];
  }
  function inviteCard(m, mine, c) {
    var w = OASIS.worlds.get(m.meta.world) || { id: 'unknown', name: m.meta.wname || 'A world', palette: ['#40302a', '#8c5a3c'], genre: '' }, r = m.meta.replies || {}, open = m.pend || Date.parse(m.meta.exp) > D.now(), me = r[S.me.id], yes = Object.keys(r).filter(function (u) { return r[u]; }), no = Object.keys(r).filter(function (u) { return !r[u]; }), acts = '', st;
    if (open && !mine && me == null) acts = '<button class="h-btn pri" data-join="' + m.id + '">' + ic('play') + ' Join</button><button class="h-btn" data-decline="' + m.id + '">Not now</button>';
    else if (open && !m.pend && (mine || me)) acts = '<button class="h-btn' + (yes.length ? ' pri' : '') + '" data-launch="' + esc(m.meta.world) + '">' + ic('play') + ' Open ' + esc(w.name) + '</button>';
    if (yes.length) st = '<div class="state ok">' + ic('check') + ' ' + esc(yes.map(first).join(', ')) + (yes.length === 1 && yes[0] !== S.me.id ? ' is' : ' are') + ' in</div>';
    else if (!open) st = '<div class="state">' + ic('clock') + ' This invite has ended</div>';
    else if (me === false) st = '<div class="state">You said not now</div>';
    else if (mine) st = '<div class="state">' + (c.kind === 'dm' && no.length ? esc(first(no[0])) + ' can’t play right now' : ic('clock') + ' Waiting for an answer') + '</div>';
    return '<div class="h-inv"><div class="art"><img src="' + worldArt(w) + '" alt=""><span class="lbl">' + (mine ? 'You invited' : 'Come play') + '</span></div><div class="bd"><div class="wn">' + esc(w.name) + '</div><div class="gn">' + esc(w.genre || '') + '</div>' + (m.body ? '<p class="note" dir="auto">' + esc(m.body) + '</p>' : '') + (acts ? '<div class="acts">' + acts + '</div>' : '') + (st || '') + '</div></div>';
  }
  function launch(id) {
    var w = OASIS.worlds.get(id); if (!w || !w.entry) { toast('That world isn’t in your copy of OASIS yet', 'Update OASIS, then try again.', { bad: 1 }); return; }
    BR.openWorld(w).then(function (r) { if (r === 'blocked') toast('Pop-up blocked', 'Allow pop-ups for OASIS, or open ' + w.name + ' from the home screen.', { bad: 1 }); else toast('Opening ' + w.name); });
  }
  function answer(id, yes) {
    var m; convList().forEach(function (c) { c.msgs.concat(c.last || []).forEach(function (x) { if (x.id === id) m = x; }); }); if (!m) return;
    D.call('hud_invite_reply', { p_id: id, p_yes: yes }).then(function () { if (yes) { burst($('[data-id="' + id + '"] .h-inv'), ['✨', '🎮', '⭐'], 12); launch(m.meta.world); } }).catch(oops('Couldn’t answer the invite'));
  }
  function worldPicker() { return '<div class="h-worlds" role="group" aria-label="World">' + worldsForInvite().map(function (w, i) { return '<button type="button" class="h-world' + (i ? '' : ' on') + '" aria-pressed="' + !i + '" data-pickworld="' + esc(w.id) + '"><img src="' + worldArt(w) + '" alt=""><b>' + esc(w.name) + '</b><small>' + esc(w.genre || '') + '</small></button>'; }).join('') + '</div>'; }
  function peoplePicker(ids, pre) {
    if (!ids.length) return '<p class="h-help">Everyone you know is already here.</p>';
    return '<div class="h-pick" role="group" aria-label="Friends">' + ids.sort(byPresence).map(function (id) { var on = !!pre && pre.indexOf(id) >= 0; return '<button type="button" class="h-chip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-pick="' + id + '">' + av(id, '', true) + '<span dir="auto">' + esc(nameOf(id)) + '</span></button>'; }).join('') + '</div>';
  }
  function picked(bx) { return $$('.h-chip.on[data-pick]', bx).map(function (x) { return x.dataset.pick; }); }
  function foot(ok, bad) { return '<div class="foot"><button type="button" class="h-btn" data-close>Cancel</button><button class="h-btn ' + (bad ? 'bad' : 'pri') + '" id="h-ok">' + ok + '</button></div>'; }
  function inviteModal(conv, pre) {
    if (!conv && !friendIds().length) { go('friends'); toast('Add a friend first', 'Then you can play together.'); return; }
    modal('<h3>Play together</h3><p class="sub">' + (conv ? esc(title(S.convs[conv])) + ' gets' : 'Your friends get') + ' a card with a Join button that opens the same world.</p>' + worldPicker() + (conv ? '' : '<div class="h-lab">Who’s coming?</div>' + peoplePicker(friendIds(), pre)) + '<input class="h-input" id="h-mnote" maxlength="200" dir="auto" placeholder="Add a note, like “meet at the docks”" aria-label="Note">' + foot('Send invite'), function (bx, close) {
      $('#h-ok', bx).onclick = function () {
        var on = $('.h-world.on', bx), w = on && OASIS.worlds.get(on.dataset.pickworld), who = picked(bx), note = $('#h-mnote', bx).value.trim(), b = this; if (!w) return;
        function post(id) { D.post(id, 'invite', { body: note, meta: { world: w.id, wname: w.name, exp: new Date(D.now() + 18e5).toISOString(), replies: {} } }); }
        if (conv) { post(conv); close(); chime('invite'); return; }
        if (!who.length) { toast('Pick at least one friend'); return; } busy(b, true);
        Promise.all(who.map(function (u) { var c = dmOf(u); return c ? c.id : D.call('hud_dm', { p_user: u }).then(function (x) { return D.setConv(x).id; }); })).then(function (ids) { ids.forEach(post); close(); chime('invite'); if (ids.length === 1) openChat(ids[0]); else toast('Invites sent', w.name); }, function (e) { busy(b, false); oops('Couldn’t send the invite')(e); });
      };
    }, true);
  }
  function renderInvites(main) {
    var inv = openInvites();
    main.innerHTML = SLOT + '<div class="h-page"><h2 tabindex="-1">Play together</h2><p class="lead">Pick a world and bring your friends. Invites last 30 minutes.</p>' + (inv.length ? inv.map(function (m) { return '<div class="h-invrow" data-id="' + m.id + '"><p>' + av(m.from, 's', true) + '<b dir="auto">' + esc(first(m.from)) + '</b> <time>' + U.ago(T(m)) + '</time></p>' + inviteCard(m, false, S.convs[m.c]) + '</div>'; }).join('') : '<div class="h-empty boxed"><b>No invites right now</b><p>Start one and see who’s around.</p></div>') + '<button class="h-btn pri lg" data-act="invite-any">' + ic('game') + ' Invite friends</button></div>';
  }

  /* ================================================================ friends */
  function pRow(id, sub, acts) { var p = id === S.me.id ? S.me : person(id); return '<div class="h-prow">' + av(id, '', isFriend(id)) + '<span class="t"><b dir="auto">' + esc(p.name) + '</b><small>@' + esc(p.handle) + (sub ? ' · ' + sub : '') + '</small></span>' + acts + '</div>'; }
  function list(label, ids, fn) { return ids.length ? '<div class="h-sec">' + label + '</div><div class="h-plist">' + ids.map(fn).join('') + '</div>' : ''; }
  function renderFriends(main) {
    var i = friendIds('in'), o = friendIds('out'), f = friendIds().sort(byPresence), was = $('#h-add'), keep = was ? was.value : '', msg = $('#h-add-msg'), focus = was && doc.activeElement === was, y = $('.h-page', main) ? $('.h-page', main).scrollTop : 0;
    var note = msg ? msg.outerHTML : '<p id="h-add-msg" class="h-help" role="status">They’ll see it next time they open Huddle, even if they’re away now.</p>';
    main.innerHTML = SLOT + '<div class="h-page"><h2 tabindex="-1">Friends</h2><p class="lead">Only people you accept can message, call or invite you. Your name is <button class="h-copyme" data-act="copyme" title="Copy your name">@' + esc(S.me.handle) + ic('copy') + '</button></p>' +
      '<form class="h-addrow" data-f2="add"><span class="h-at"><input class="h-input at" id="h-add" maxlength="17" placeholder="their_name" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="Their O-Account name" value="' + esc(keep) + '"></span><button class="h-btn pri lg">Send request</button></form>' + note +
      list('Wants to be friends', i, function (id) { return pRow(id, '', '<button class="h-btn sm pri" data-fr="yes" data-u="' + id + '">Accept</button><button class="h-btn sm" data-fr="no" data-u="' + id + '">Decline</button>'); }) +
      list('Your friends', f, function (id) { return pRow(id, D.online(id) ? 'around now' : S.friends[id].seen ? U.ago(Date.parse(S.friends[id].seen)) : '', '<button class="h-btn sm" data-dm="' + id + '">' + ic('chat') + ' Chat</button><button class="h-btn icon sm ghost" data-pm="' + id + '" aria-label="More for ' + esc(nameOf(id)) + '">' + ic('more') + '</button>'); }) +
      (i.length || o.length || f.length ? '' : '<div class="h-empty boxed"><b>No friends here yet</b><p>Send your first request above.</p></div>') +
      list('Waiting for an answer', o, function (id) { return pRow(id, 'asked ' + U.ago(Date.parse(S.friends[id].since)), '<button class="h-btn sm" data-fr="no" data-u="' + id + '">Cancel</button>'); }) + '</div>';
    $('.h-page', main).scrollTop = y; if (focus) focusEnd($('#h-add'));
  }
  function focusEnd(i) { i.focus(); i.selectionStart = i.selectionEnd = i.value.length; }
  function addFriend(form) {
    var v = $('#h-add').value.trim().replace(/^@/, '').toLowerCase(); if (!v) return; busy($('button', form), true);
    function say(cls, t) { var m = $('#h-add-msg'); if (m) { m.className = 'h-help ' + cls; m.textContent = t; } busy($('.h-addrow button'), false); }
    D.call('hud_friend_add', { p_handle: v }).then(function (p) { var i = $('#h-add'); if (i) i.value = ''; D.setFriend(p); say('good', p.state === 'friend' ? 'You and ' + p.name + ' are friends now.' : 'Request sent to ' + p.name + ' (@' + p.handle + ').'); if (p.state === 'friend') { chime('friend'); D.sync().catch(function () {}); } }, function (e) { say('bad', why(e)); shake(form); });
  }
  function personMenu(id, btn) {
    menu(btn, [isFriend(id) && ['invite', 'game', 'Invite to play'], isFriend(id) && ['rm', 'x', 'Remove friend'], ['block', 'block', 'Block', 'bad'], ['report', 'flag', 'Report and block', 'bad']], function (k) {
      if (k === 'invite') inviteModal(null, [id]); if (k === 'report') reportBox(id);
      if (k === 'rm') confirmBox('Remove ' + nameOf(id) + '?', 'You keep the chat history, but can’t message each other until you’re friends again.', 'Remove', function () { return D.call('hud_friend_remove', { p_user: id }).then(function () { D.setFriend(Object.assign({}, person(id), { state: 'none' })); }); });
      if (k === 'block') confirmBox('Block ' + nameOf(id) + '?', 'They can’t message, call or find you. They aren’t told.', 'Block', function () { return doBlock(id); });
    });
  }
  function doBlock(id, reason, note) {
    var c = H.call.current(); if (c && c.peer === id) H.call.hangup();
    return D.call('hud_block', { p_user: id, p_reason: reason || null, p_note: note || null }).then(function () { return D.sync(); }).then(function () { $$('.h-modal').forEach(function (m) { m.remove(); }); toast(reason ? 'Reported and blocked' : 'Blocked', iso(nameOf(id)) + ' can’t reach you.'); render(); });
  }
  function reportBox(id) {
    var rs = ['Spam', 'Bullying or harassment', 'Inappropriate pictures or words', 'Pretending to be someone else', 'Someone may be in danger', 'Something else'];
    modal('<h3>Report ' + esc(nameOf(id)) + '</h3><p class="sub">They’ll be blocked, and your report is saved for the people who run OASIS. If someone is in danger, contact your local emergency services too.</p><div class="h-pick" role="group" aria-label="Reason">' + rs.map(function (r, i) { return '<button type="button" class="h-chip txt' + (i ? '' : ' on') + '" aria-pressed="' + !i + '" data-r="' + esc(r) + '">' + esc(r) + '</button>'; }).join('') + '</div><textarea class="h-input" id="h-rnote" rows="3" maxlength="500" dir="auto" placeholder="What happened? (optional)" aria-label="What happened"></textarea>' + foot('Report and block', 1), function (bx, close) {
      bx.addEventListener('click', function (e) { var b = e.target.closest('[data-r]'); if (b) $$('[data-r]', bx).forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); });
      $('#h-ok', bx).onclick = function () { var b = this; busy(b, true); doBlock(id, $('[data-r].on', bx).dataset.r, $('#h-rnote', bx).value.trim()).then(close, function (e) { busy(b, false); oops('Couldn’t send the report')(e); }); };
    });
  }

  /* ================================================================ new chat, groups, details */
  function newChat() {
    var ids = friendIds(); if (!ids.length) { go('friends'); $('#h-add').focus(); return; }
    modal('<h3>New chat</h3><p class="sub">Pick one friend to chat, or a few to start a group.</p>' + peoplePicker(ids) + '<div class="h-fold" id="h-gname"><div><input class="h-input" id="h-gt" maxlength="60" dir="auto" tabindex="-1" placeholder="Name your group" aria-label="Group name"></div></div>' + foot('Start chat'), function (bx, close) {
      var ok = $('#h-ok', bx); ok.disabled = true;
      ui.onPick = function () { var n = picked(bx).length; ok.disabled = !n; ok.textContent = n > 1 ? 'Create group' : 'Start chat'; $('#h-gname', bx).classList.toggle('on', n > 1); $('#h-gt', bx).tabIndex = n > 1 ? 0 : -1; };
      ok.onclick = function () {
        var w = picked(bx); busy(ok, true); if (w.length === 1) { openDm(w[0]).then(function () { close(); focusText(); }); return; }
        var t = $('#h-gt', bx).value.trim() || [S.me.name].concat(w.map(nameOf)).slice(0, 4).join(', ').slice(0, 60);
        D.call('hud_group', { p_title: t, p_hue: Math.floor(Math.random() * 7), p_people: w }).then(function (c) { D.setConv(c); D.save(); close(); openChat(c.id); }, function (e) { busy(ok, false); oops('Couldn’t create the group')(e); });
      };
    });
  }
  function details() {
    var c = S.convs[ui.open]; if (!c) return; var g = c.kind === 'group', boss = g && c.role !== 'member', o = g ? null : other(c), files = [];
    c.msgs.forEach(function (m) { files = files.concat(m.files); }); files = files.slice(-8).reverse();
    modal('<div class="h-det">' + cav(c, 'l') + '<h3 dir="auto"' + (boss ? ' class="sr"' : '') + '>' + esc(title(c)) + '</h3>' + (boss ? '<input class="h-input h-title" id="h-gt" maxlength="60" dir="auto" value="' + esc(c.title) + '" aria-label="Group name">' : '') + '<p class="sub">' + (o ? '@' + esc(person(o).handle) + ' · ' : '') + statusLine(c) + '</p></div>' +
      '<div class="h-toggle"><div class="t">Mute<small>No sounds, pop-ups or badge for this chat</small></div><button class="h-switch' + (c.muted ? ' on' : '') + '" role="switch" aria-checked="' + !!c.muted + '" aria-label="Mute" id="h-mute"></button></div>' +
      (files.length ? '<div class="h-lab">Recent files</div><div class="h-media">' + files.map(function (f) { return isPic(f) ? '<button class="h-pic" data-pic2="' + esc(f.path) + '" aria-label="Open ' + esc(f.name) + '"><img alt="" data-src="' + esc(f.thumb || f.path) + '"></button>' : '<button class="h-pic doc" data-get="' + esc(f.path) + '" data-n="' + esc(f.name) + '" aria-label="Download ' + esc(f.name) + '">' + ic('file') + '<small>' + esc(f.name) + '</small></button>'; }).join('') + '</div>' : '') +
      (g ? '<div class="h-lab">People</div><div class="h-plist">' + c.members.map(function (m) { return pRow(m.id, m.role === 'member' ? '' : m.role, m.id !== S.me.id && boss && (m.role === 'member' || c.role === 'owner') ? '<button class="h-btn icon sm ghost" data-mm="' + m.id + '" aria-label="Manage ' + esc(m.name) + '">' + ic('more') + '</button>' : ''); }).join('') + '</div>' + (boss ? '<button class="h-btn wide" id="h-gadd">' + ic('plus') + ' Add people</button>' : '') : '') +
      '<div class="foot split">' + (g ? '<button class="h-btn quietbad" id="h-leave">Leave group</button>' : o ? '<button class="h-btn" id="h-pmore">' + ic('more') + ' Options</button>' : '<span></span>') + '<button class="h-btn pri" data-close>Done</button></div>', function (bx, close) {
      fill(bx); var t = $('#h-gt', bx), more = $('#h-pmore', bx), leave = $('#h-leave', bx), add = $('#h-gadd', bx);
      if (t) t.onchange = function () { var v = t.value.trim(); if (v && v !== c.title) D.call('hud_group_edit', { p_conv: c.id, p_title: v, p_hue: c.hue }).catch(oops('Couldn’t rename the group')); };
      $('#h-mute', bx).onclick = function () {
        var b = this, x = S.convs[c.id] || c, on = !x.muted; function set(v) { (S.convs[c.id] || c).muted = v; b.classList.toggle('on', v); b.setAttribute('aria-checked', v); renderSide(); renderRail(); pushStatus(); }
        set(on); D.call('hud_mute', { p_conv: c.id, p_on: on }).catch(function (e) { set(!on); oops('Couldn’t change that')(e); });
      };
      if (more) more.onclick = function () { personMenu(o, this); };
      if (leave) leave.onclick = function () { close(); confirmBox('Leave ' + c.title + '?', 'You won’t be able to read this chat any more.', 'Leave', function () { return D.call('hud_group_leave', { p_conv: c.id }).then(function () { return D.sync(); }); }); };
      if (add) add.onclick = function () {
        close(); var ids = friendIds().filter(function (id) { return !c.members.some(function (m) { return m.id === id; }); });
        modal('<h3>Add people</h3><p class="sub">They’ll see messages from the moment they join.</p>' + peoplePicker(ids) + foot('Add'), function (b2, close2) { $('#h-ok', b2).onclick = function () { var w = picked(b2), b = this; if (!w.length) { close2(); return; } busy(b, true); D.call('hud_group_add', { p_conv: c.id, p_people: w }).then(close2, function (e) { busy(b, false); oops('Couldn’t add them')(e); }); }; });
      };
      bx.addEventListener('click', function (e) {
        var p = e.target.closest('[data-pic2]'), d = e.target.closest('[data-get]'), mm = e.target.closest('[data-mm]'); if (p) { close(); viewer(p.dataset.pic2); } if (d) download(d.dataset.get, d.dataset.n, d); if (!mm) return;
        var u = mm.dataset.mm, admin = c.members.filter(function (m) { return m.id === u; })[0].role === 'admin';
        menu(mm, [c.role === 'owner' && ['role', 'shield', admin ? 'Remove as admin' : 'Make admin'], ['rm', 'x', 'Remove from group', 'bad']], function (k) { (k === 'role' ? D.call('hud_group_role', { p_conv: c.id, p_user: u, p_role: admin ? 'member' : 'admin' }) : D.call('hud_group_remove', { p_conv: c.id, p_user: u })).then(close, oops('Couldn’t do that')); });
      });
    });
  }

  /* ================================================================ settings */
  function toggle(attr, on, label, sub) { return '<div class="h-toggle"><div class="t">' + label + (sub ? '<small>' + sub + '</small>' : '') + '</div><button class="h-switch' + (on ? ' on' : '') + '" role="switch" aria-checked="' + !!on + '" ' + attr + ' aria-label="' + label + '"></button></div>'; }
  function sw(key, label, sub) { return toggle('data-pref="' + key + '"', prefs[key], label, sub); }
  function pick(id, label, opts, cur) { return '<label class="h-field"><span>' + label + '</span><select class="h-input" id="' + id + '">' + opts.map(function (x) { return '<option value="' + x[0] + '"' + (cur === x[0] ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select></label>'; }
  var LOCALES = ['en-US', 'en-GB', 'en-IN', 'hi-IN', 'bn-IN', 'ta-IN', 'es-ES', 'es-MX', 'pt-BR', 'fr-FR', 'de-DE', 'it-IT', 'nl-NL', 'pl-PL', 'tr-TR', 'ru-RU', 'uk-UA', 'ar-EG', 'he-IL', 'fa-IR', 'id-ID', 'vi-VN', 'th-TH', 'zh-CN', 'zh-TW', 'ja-JP', 'ko-KR', 'sw-KE'];
  function locName(l) { try { return new Intl.DisplayNames([l], { type: 'language' }).of(l); } catch (e) { return l; } }
  function renderSettings(main) {
    var bl = Object.keys(S.blocked), tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || 'local time').replace(/_/g, ' '), acc = S.me.accept_requests !== false;
    main.innerHTML = SLOT + '<div class="h-page h-set"><h2 tabindex="-1">Settings</h2>' +
      '<section class="h-card"><h3>You</h3><div class="h-youcard">' + av(S.me.id, 'l') + '<div><label class="h-field"><span>Display name</span><input class="h-input" id="h-name" maxlength="24" dir="auto" value="' + esc(S.me.name) + '"></label><div class="h-hues" role="group" aria-label="Colour">' + HUES.map(function (c, i) { return '<button aria-pressed="' + (i === S.me.hue) + '" class="' + (i === S.me.hue ? 'on' : '') + '" style="--c:' + c + '" data-hue="' + i + '" aria-label="Colour ' + (i + 1) + '"></button>'; }).join('') + '</div></div></div><p class="h-help">Your O-Account name is <b>@' + esc(S.me.handle) + '</b>. It stays the same so friends can always find you.</p></section>' +
      '<section class="h-card"><h3>Atmosphere</h3><div class="h-themes">' + H.scenes.order.map(function (id) { var s = H.scenes.info[id]; return '<button class="h-theme' + (prefs.theme === id ? ' on' : '') + '" aria-pressed="' + (prefs.theme === id) + '" data-theme-pick="' + id + '"><canvas data-thumb="' + id + '"></canvas><span>' + esc(s.name) + '</span></button>'; }).join('') + '</div>' + sw('calm', 'Calm mode', 'Stills the scenery and animations') + sw('bigText', 'Larger text') + '</section>' +
      '<section class="h-card"><h3>Notifications</h3>' + sw('sounds', 'Sounds', 'Soft chimes for messages, invites and calls') + sw('notify', 'Desktop notifications', 'While Huddle is in the background') + '</section>' +
      '<section class="h-card"><h3>Dates and times</h3><div class="h-two">' + pick('h-loc', 'Format', [['', 'Same as this device']].concat(LOCALES.map(function (l) { return [l, locName(l)]; })), prefs.locale) + pick('h-clk', 'Clock', [['auto', 'Automatic'], ['12', '12-hour'], ['24', '24-hour']], prefs.clock) + '</div><p class="h-help">It’s ' + esc(U.full(D.now())) + ' in your time zone, ' + esc(tz) + '. Friends elsewhere see the same moments in their own time.</p></section>' +
      '<section class="h-card"><h3>Voice and video</h3><div class="h-two three">' + pick('h-dev-mic', 'Microphone', [['', 'Default']]) + pick('h-dev-cam', 'Camera', [['', 'Default']]) + pick('h-dev-spk', 'Speaker', [['', 'Default']]) + '</div><div class="h-mic"><button class="h-btn" data-act="mictest">' + ic('mic') + ' <span>Test microphone</span></button><div class="h-meter"><i id="h-mtr"></i></div></div>' + sw('noise', 'Noise suppression', 'Filters keyboard and fan noise') + '</section>' +
      '<section class="h-card"><h3>Privacy and safety</h3>' + toggle('data-act="accepting"', acc, 'Accept friend requests', 'Turn off and nobody new can ask') + '<p class="h-help">Only the people in a chat can open its messages and files in Huddle. They’re encrypted on the way to the OASIS server and while stored there, but not end to end, so whoever runs the server could technically read them. Calls go straight between you and your friend, encrypted.</p>' + list('Blocked', bl, function (id) { return pRow(id, '', '<button class="h-btn sm" data-unblock="' + id + '">Unblock</button>'); }) + '</section>' +
      '<section class="h-card"><h3>O-Account</h3><div class="h-acts"><button class="h-btn" data-act="pw">' + ic('key') + ' Change password</button><button class="h-btn" data-act="newcode">' + ic('shield') + ' New recovery code</button><button class="h-btn" data-act="out">' + ic('out') + ' Sign out</button><button class="h-btn" data-act="outall">Sign out everywhere</button><button class="h-btn quietbad" data-act="erase">Delete online account</button></div></section></div>';
    $$('canvas[data-thumb]', main).forEach(function (c) { H.scenes.thumb(c, c.dataset.thumb); }); fillDevices();
  }
  var profT = 0;
  function saveProfile(p) {
    Object.assign(S.me, p); if (p.name || p.hue != null) A.update({ name: S.me.name.slice(0, 20), hue: S.me.hue }); renderRail(); clearTimeout(profT);
    profT = setTimeout(function () { D.call('hud_profile', { p_name: S.me.name, p_hue: S.me.hue, p_accept: S.me.accept_requests !== false }).then(D.save, oops('Profile not saved')); }, 500);
  }
  function secret(t, sub, fields, ok, bad, fn) {
    modal('<h3>' + t + '</h3><p class="sub">' + sub + '</p><form>' + fields + '<p class="h-help bad" id="h-serr" role="alert"></p>' + foot(ok, bad) + '</form>', function (bx, close) {
      $('form', bx).onsubmit = function (e) { e.preventDefault(); var b = $('#h-ok', bx); busy(b, true); fn($('#h-p1', bx).value, ($('#h-p2', bx) || {}).value).then(function (code) { close(); if (typeof code === 'string') showCode(code); }, function (er) { busy(b, false); $('#h-serr', bx).textContent = why(er); shake($('form', bx)); }); };
    });
  }
  function showCode(code) { modal('<h3>Your new recovery code</h3><p class="sub">The old one no longer works. Save this somewhere safe; it can’t be shown again.</p><output class="h-code">' + esc(code) + '</output><div class="foot"><button class="h-btn" id="h-cs">' + ic('down') + ' Save as file</button><button class="h-btn pri" data-close>I’ve saved it</button></div>', function (bx) { $('#h-cs', bx).onclick = function () { codeFile(S.me.handle, code); }; }); }
  var PW = field('h-p1', 'Password', 'password', { attr: 'autocomplete="current-password" maxlength="72"' });
  function fillDevices() {
    H.call.devices().then(function (ds) {
      [['h-dev-mic', 'audioinput', 'mic'], ['h-dev-cam', 'videoinput', 'cam'], ['h-dev-spk', 'audiooutput', 'speaker']].forEach(function (x) {
        var sel = $('#' + x[0]); if (!sel) return;
        ds.filter(function (d) { return d.kind === x[1] && d.deviceId && d.deviceId !== 'default'; }).forEach(function (d, i) { var o = doc.createElement('option'); o.value = d.deviceId; o.textContent = d.label || (x[2] + ' ' + (i + 1)); if (prefs[x[2]] === d.deviceId) o.selected = true; sel.appendChild(o); });
        sel.onchange = function () { H.prefs.set(x[2], sel.value); };
      });
    });
  }
  var micTest = null;
  function toggleMicTest(btn) {
    if (micTest) { micTest.getTracks().forEach(function (t) { t.stop(); }); H.meter.unwatch('test'); micTest = null; btn.querySelector('span').textContent = 'Test microphone'; var m = $('#h-mtr'); if (m) m.style.width = '0'; return; }
    navigator.mediaDevices.getUserMedia({ audio: { deviceId: prefs.mic ? { ideal: prefs.mic } : undefined, echoCancellation: true, noiseSuppression: prefs.noise } }).then(function (s) {
      micTest = s; H.meter.watch('test', s); btn.querySelector('span').textContent = 'Stop test'; fillDevicesOnce();
      setTimeout(function () { if (micTest === s) toggleMicTest(btn); }, 15000);
    }).catch(function (e) { toast('Microphone', e && e.name === 'NotAllowedError' ? 'Access was blocked. Allow it in the address bar.' : 'No microphone could be started.'); });
  }
  var filledOnce = false; function fillDevicesOnce() { if (!filledOnce) { filledOnce = true; setTimeout(function () { if (ui.view === 'settings') renderMain(); }, 300); } }
  H.meter.on('level', function (id, l) { var c = H.call.current(); if (c && (id === 'me' || id === 'them')) { var h = id === 'me' ? S.me.id : c.peer; $$('.h-call [data-av="' + h + '"]').forEach(function (a) { a.style.setProperty('--lvl', l.toFixed(2)); }); } if (id === 'test') { var m = $('#h-mtr'); if (m) m.style.width = Math.round(l * 100) + '%'; } });
  function stopMicTest() { if (!micTest) return; micTest.getTracks().forEach(function (t) { t.stop(); }); H.meter.unwatch('test'); micTest = null; }
  /* ---------------------------------------------------------------- calls UI */
  var callTick = 0;
  function paintCall() {
    var c = H.call.current(), slot = $('#h-callslot'), bar = $('#h-callbar'), ring = $('#h-ring');
    // incoming ring (anywhere in the app)
    if (c && c.dir === 'in' && c.phase === 'incoming') {
      if (!ring) {
        ring = doc.createElement('div'); ring.id = 'h-ring'; ring.className = 'h-ring';
        ring.innerHTML = '<div class="box" role="alertdialog" aria-label="Incoming call">' + av(c.peer, 'l') + '<h3>' + esc(nameOf(c.peer)) + '</h3><p>' + (c.kind === 'video' ? 'Incoming video call' : 'Incoming voice call') + '</p><div class="acts"><button class="h-btn bad" data-c="decline">' + ic('end') + ' Decline</button><button class="h-btn ok" data-c="accept">' + ic(c.kind === 'video' ? 'video' : 'phone') + ' Accept</button></div></div>';
        doc.body.appendChild(ring);
        ring.onclick = function (e) { var b = e.target.closest('[data-c]'); if (!b) return; if (b.dataset.c === 'accept') { var p = c.peer; H.call.accept().catch(function (er) { oops('Couldn’t join the call')(er); }); ui.callMin = false; if (openPeer() !== p) openDm(p); } else H.call.decline(); };
        desktopNote(nameOf(c.peer) + ' is calling', c.kind === 'video' ? 'Video call' : 'Voice call');
      }
    } else if (ring) ring.remove();

    var showFull = c && c.phase !== 'incoming' && openPeer() === c.peer && !ui.callMin;
    if (bar) bar.innerHTML = c && c.phase !== 'incoming' && !showFull ? '<div class="h-callbar">' + ic(c.kind === 'video' ? 'video' : 'phone') + '<span class="t">' + (c.phase === 'live' ? 'In call with ' : 'Calling ') + esc(nameOf(c.peer)) + ' · <span data-ctime>' + (c.started ? U.dur(Date.now() - c.started) : '…') + '</span></span><button data-c="max">Show</button><button data-c="mic">' + (c.mic ? 'Mute' : 'Unmute') + '</button><button data-c="end">End</button></div>' : '';
    if (!slot) return;
    if (!showFull) { slot.innerHTML = ''; return; }
    var rs = c.remoteState || {}, remoteVideo = c.remote && c.remote.getVideoTracks().some(function (t) { return t.readyState === 'live'; }) && (rs.cam || rs.screen);
    var localVideo = c.local && (c.cam || c.screen);
    var status = c.phase === 'starting' ? 'Starting…' : c.phase === 'ringing' ? 'Ringing…' : c.phase === 'connecting' ? 'Connecting…' : (c.started ? U.dur(Date.now() - c.started) : '');
    var el = $('.h-call', slot);
    if (!el) {
      slot.innerHTML = '<div class="h-call" role="region" aria-label="Call"><div class="top">' + av(c.peer, 's') + '<div class="t"><b>' + esc(nameOf(c.peer)) + '</b><small data-cstat></small></div><button class="h-cbtn" data-c="min" title="Back to chat" aria-label="Back to chat" style="width:42px;height:42px">' + ic('chat') + '</button></div>' +
        '<div class="stage"><div class="h-tile" data-tile="them"></div><div class="h-self" data-tile="me"></div></div><div class="bar"></div></div>';
      el = $('.h-call', slot);
    }
    $('[data-cstat]', el).textContent = status + (rs.mic === false ? ' · ' + nameOf(c.peer) + ' is muted' : '');
    // remote tile
    var them = $('[data-tile="them"]', el);
    if (remoteVideo) {
      var v = $('video', them);
      if (!v) { them.innerHTML = '<video autoplay playsinline muted></video><div class="who"></div>'; v = $('video', them); }
      if (v.srcObject !== c.remote) { v.srcObject = c.remote; v.play().catch(function () {}); }
      v.classList.toggle('contain', !!rs.screen);
      $('.who', them).innerHTML = (rs.mic === false ? ic('micOff') : '') + esc(nameOf(c.peer)) + (rs.screen ? ' · sharing screen' : '');
    } else if (!$('.av-wrap', them)) {
      them.innerHTML = '<div class="av-wrap">' + av(c.peer, 'xl') + '<b style="font-size:18px">' + esc(nameOf(c.peer)) + '</b></div>';
    }
    // my tile
    var me = $('[data-tile="me"]', el);
    me.classList.toggle('screen', !!c.screen);
    if (localVideo) {
      var lv = $('video', me), src = c.screen ? c.screenStream : c.local;
      if (!lv) { me.innerHTML = '<video autoplay playsinline muted></video>'; lv = $('video', me); }
      if (lv.srcObject !== src) { lv.srcObject = src; lv.play().catch(function () {}); }
    } else if (!$('.h-av', me)) me.innerHTML = av(S.me.id, 'l');
    me.style.display = c.kind === 'voice' && !localVideo ? 'none' : '';
    if (c.kind === 'voice' && !localVideo && !remoteVideo) {   // voice call: two big avatars side by side
      if (!$('.two-voice', them)) them.innerHTML = '<div class="av-wrap two-voice" style="flex-direction:row;gap:60px"><div class="av-wrap">' + av(S.me.id, 'xl') + '<b>You</b></div><div class="av-wrap">' + av(c.peer, 'xl') + '<b>' + esc(nameOf(c.peer)) + '</b></div></div>';
    }
    // controls
    var barEl = $('.bar', el);
    var sig = [c.mic, c.cam, c.screen, c.phase].join();
    if (barEl.dataset.sig !== sig) {
      barEl.dataset.sig = sig;
      barEl.innerHTML = '<button class="h-cbtn' + (c.mic ? '' : ' off') + '" data-c="mic" aria-label="' + (c.mic ? 'Mute' : 'Unmute') + '" title="' + (c.mic ? 'Mute (Ctrl+D)' : 'Unmute (Ctrl+D)') + '">' + ic(c.mic ? 'mic' : 'micOff') + '</button>' +
        '<button class="h-cbtn' + (c.cam ? '' : ' off') + '" data-c="cam" aria-label="Camera" title="Camera (Ctrl+E)"' + (c.phase !== 'live' ? ' disabled' : '') + '>' + ic(c.cam ? 'video' : 'videoOff') + '</button>' +
        '<button class="h-cbtn' + (c.screen ? ' on' : '') + '" data-c="screen" aria-label="Share screen" title="Share your screen"' + (c.phase !== 'live' ? ' disabled' : '') + '>' + ic('screen') + '</button>' +
        '<button class="h-cbtn" data-c="invite" aria-label="Invite to a game" title="Invite to a game">' + ic('game') + '</button>' +
        '<button class="h-cbtn end" data-c="end" aria-label="End call" title="End call">' + ic('end') + '</button>';
    }
    // remote audio always plays through the hidden <audio> element (video elements stay muted)
    var ra = $('#h-remote-audio');
    if (c.remote && ra.srcObject !== c.remote) { ra.srcObject = c.remote; ra.play().catch(function () {}); }
  }
  H.call.on('change', function (c) {
    if (!c) { var ra = $('#h-remote-audio'); ra.srcObject = null; ui.callMin = false; var s = $('#h-callslot'); if (s) s.innerHTML = ''; }
    paintCall(); pushStatus();
    clearInterval(callTick); if (c) callTick = setInterval(function () { var c2 = H.call.current(); if (!c2) return; $$('[data-ctime]').forEach(function (x) { x.textContent = c2.started ? U.dur(Date.now() - c2.started) : '…'; }); var cs = $('[data-cstat]'); if (cs && c2.started) cs.textContent = U.dur(Date.now() - c2.started) + (c2.remoteState && c2.remoteState.mic === false ? ' · ' + nameOf(c2.peer) + ' is muted' : ''); }, 1000);
  });
  var ENDS = { declined: ['can’t talk right now', ''], busy: ['is in another call', ''], noanswer: ['didn’t answer', 'Leave a message instead.'], lost: ['', 'The connection was lost.'] };
  H.call.on('ended', function (c, reason, dur) {
    var n = nameOf(c.peer), cv = dmOf(c.peer), x = ENDS[reason];
    if (c.dir === 'out' && reason !== 'nomic' && cv && S.me) D.post(cv.id, 'call', { meta: { video: c.kind === 'video', secs: Math.round(dur / 1000), end: reason || 'ended' } });
    if (x) toast(reason === 'lost' ? 'The call dropped' : iso(n) + ' ' + x[0], x[1], reason === 'lost' ? { bad: 1 } : { av: c.peer });
    if (reason === 'missed') { toast('Missed call', n, { av: c.peer, onClick: function () { openDm(c.peer); } }); desktopNote('Missed call', n, function () { openDm(c.peer); }); }
  });
  H.call.on('talk', function (id, on) {
    var c = H.call.current(); if (!c) return;
    var h = id === 'me' ? S.me.id : id === 'them' ? c.peer : null; if (!h) return;
    $$('.h-call [data-av="' + h + '"]').forEach(function (a) { a.classList.toggle('speaking', on); });
    var t = $('.h-call [data-tile="' + id + '"]'); if (t && $('video', t)) t.classList.toggle('talk', on);
  });
  function startCall(kind) {
    var u = openPeer(); if (!u) return; ui.callMin = false;
    if (S.conn !== 'on') { toast('You’re not connected', 'Calls need a live connection.', { bad: 1 }); return; }
    if (H.call.current()) { toast('You’re already in a call'); return; } H.call.start(u, kind).catch(oops('Couldn’t start the call'));
  }
  /* the handshake travels in small bundles, which matters when the server is an ocean away */
  var peers = new H.Peers(), rtcIn = null, buf = {};
  peers.attach({
    ice: H.ICE, on: function (ev, f) { rtcIn = f; },
    signal: function (to, d) { if (buf[to]) { buf[to].push(d); return; } buf[to] = [d]; setTimeout(function () { var l = buf[to]; delete buf[to]; D.signal(to, { k: 'rtc', l: l }); }, 60); }
  });
  peers.allow = function (h) { var c = H.call.current(); return !!c && c.peer === h && c.phase !== 'incoming'; };
  D.on('signal', function (from, d) {
    if (!d || !S.me) return;
    if (from === S.me.id) { if (d.k === 'call') H.call.onMine(d.m || {}); return; }
    if (!isFriend(from) || S.blocked[from]) return;
    if (d.k === 'call' && d.m) H.call.onData(from, d.m);
    if (d.k === 'rtc' && Array.isArray(d.l)) d.l.slice(0, 60).forEach(function (x) { rtcIn(from, x); });
  });

  /* ================================================================ dialogs */
  function modal(html, after, wide) {
    var m = doc.createElement('div'), back = doc.activeElement, shut = false; m.className = 'h-modal'; m.innerHTML = '<div class="box' + (wide ? ' wide' : '') + '" role="dialog" aria-modal="true" tabindex="-1">' + html + '</div>'; doc.body.appendChild(m);
    var bx = m.firstChild, h = $('h3', bx); if (h) { h.id = 'h-mt' + H.rid(4); bx.setAttribute('aria-labelledby', h.id); }
    function close() { if (shut) return; shut = true; ui.onPick = null; doc.removeEventListener('keydown', keys, true); m.classList.add('out'); setTimeout(function () { m.remove(); }, prefs.calm ? 0 : 160); if (back && back.isConnected) back.focus({ preventScroll: true }); }
    function keys(e) {
      if (!m.isConnected) { doc.removeEventListener('keydown', keys, true); return; } if (m !== $$('.h-modal:not(.out)').pop() || ui.pop || $('.h-viewer')) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); }
      if (e.key !== 'Tab') return; var f = $$('button,input,textarea,select,a[href]', bx).filter(function (x) { return !x.disabled && x.tabIndex >= 0 && x.offsetParent; }), at = f.indexOf(doc.activeElement);
      if (f.length && (at < 0 || (e.shiftKey ? at === 0 : at === f.length - 1))) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    }
    doc.addEventListener('keydown', keys, true); m.addEventListener('pointerdown', function (e) { if (e.target === m) close(); });
    bx.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) { close(); return; } var p = e.target.closest('[data-pick]'), w = e.target.closest('[data-pickworld]');
      if (p) { p.classList.toggle('on'); p.setAttribute('aria-pressed', p.classList.contains('on')); if (ui.onPick) ui.onPick(); }
      if (w) $$('[data-pickworld]', bx).forEach(function (x) { x.classList.toggle('on', x === w); x.setAttribute('aria-pressed', x === w); });
    });
    if (after) after(bx, close); var f = $('form input', bx); (f && !COARSE ? f : bx).focus({ preventScroll: true }); return close;
  }
  function confirmBox(t, text, ok, fn) {
    modal('<h3>' + esc(t) + '</h3><p class="sub">' + esc(text) + '</p>' + foot(esc(ok), 1), function (bx, close) { $('#h-ok', bx).onclick = function () { var b = this; busy(b, true); Promise.resolve(fn()).then(close, function (e) { busy(b, false); oops('That didn’t work')(e); }); }; });
  }

  /* ================================================================ news from the server */
  function soon(fn) { var t = 0; return function () { if (!t) t = setTimeout(function () { t = 0; if (ui.gate === 'open' && S.me) fn(); }, 30); }; }
  var lists = soon(function () { renderRail(); renderSide(); pushStatus(); });
  D.on('start', function () { if (ui.gate !== 'open') { ui.gate = 'open'; app.innerHTML = ''; toOS('ready'); } render(); });
  D.on('synced', function () { lists(); var c = S.convs[ui.open]; if (c && ui.view === 'chats' && !c.fresh) D.history(c.id, false).then(function () { if (ui.open === c.id) renderMsgs(atEnd()); }, function () {}); });
  D.on('conn', function () { renderConn(); S.outbox.forEach(function (o) { progress(o); }); });
  D.on('convs', lists);
  D.on('conv', function (id) { var m = $('.h-main', app), c = S.convs[id]; if (c && m && m._chat === id) { $('.h-head .nm').textContent = title(c); $('#h-st').innerHTML = statusLine(c); renderMsgs(atEnd()); } lists(); });
  D.on('gone', function (id) { if (ui.open === id) { ui.open = null; render(); } });
  D.on('friends', soon(function () { renderRail(); renderSide(); pushStatus(); var p = openPeer(); if (ui.view === 'friends' || ui.view === 'chats' && (!ui.open || p && !!$('#h-text') !== isFriend(p))) renderMain(); }));
  D.on('friend-news', function (p) {
    if (p.state !== 'in' && p.state !== 'friend') return; chime('friend'); var note = $('#h-add-msg'); if (note && p.state === 'friend') note.textContent = 'You and ' + p.name + ' are friends now.'; var asks = p.state === 'in', t = asks ? 'wants to be friends' : 'You’re friends now. Say hi!', f = function () { if (asks) go('friends'); else openDm(p.id); };
    toast(p.name, t, { av: p.id, btn: asks ? 'See' : '', onClick: f }); desktopNote(p.name, t, f); if (!active()) BR.post({ cmd: 'notify', kind: 'msg', from: '', name: p.name, text: t, id: 'f' + p.id });
  });
  D.on('presence', soon(function () { $$('[data-dot]').forEach(function (d) { d.classList.toggle('on', D.online(d.dataset.dot)); }); var c = S.convs[ui.open], s = $('#h-st'); if (c && s) s.innerHTML = statusLine(c); if (ui.view === 'chats' && !ui.open) { var h = $('.h-hero p'); if (h) renderMain(); } }));
  D.on('typing', function (c, u) { (ui.typing[c] = ui.typing[c] || {})[u] = Date.now(); renderTyping(); lists(); setTimeout(function () { renderTyping(); lists(); }, 5100); });
  D.on('seen', function (c) { if (c === ui.open) marks(); lists(); });
  D.on('outbox', function (o, gone) {
    lists(); if (o.conv !== ui.open || ui.view !== 'chats') return; if (gone) { renderMsgs(atEnd()); return; }
    var el = $('#h-msgs [data-id="' + o.id + '"]'); if (el && el.classList.contains('sending') && o.state === 'sending') progress(o, el); else putRow(pseudo(o));
  });
  D.on('message', function (m, how) {
    if (how === 'new' && ui.typing[m.c]) delete ui.typing[m.c][m.from]; lists(); if (ui.view === 'invites' && m.kind === 'invite') soonMain(); if (m.c !== ui.open || ui.view !== 'chats') return;
    putRow(m, how === 'new' && m.from !== S.me.id); renderTyping();
    if (how === 'changed') S.convs[m.c].msgs.forEach(function (x) { if (x.re === m.id) putRow(x); }); else viewNow();
  });
  var soonMain = soon(function () { renderMain(); });
  D.on('incoming', function (m, c) {
    if (c.muted || m.kind === 'call') return; var inv = m.kind === 'invite', who = m.who ? m.who.name : 'Someone', t = c.kind === 'group' ? who + ' in ' + c.title : who, pv = inv ? 'Come play ' + (m.meta.wname || '') : preview(m), op = function () { openChat(m.c); };
    chime(inv ? 'invite' : 'msg'); desktopNote(t, pv, op);
    if (!active()) { BR.post({ cmd: 'notify', kind: inv ? 'invite' : 'msg', from: m.c, name: t, text: pv, id: m.id, world: m.meta && m.meta.world, wname: m.meta && m.meta.wname, entry: inv ? (OASIS.worlds.get(m.meta.world) || {}).entry : '', note: m.body }); return; }
    if (ui.open !== m.c || ui.view !== 'chats') toast(t, pv, { av: m.from, btn: inv ? 'Join' : '', life: inv ? 9000 : 4500, onClick: inv ? function () { answer(m.id, true); } : op });
  });
  D.on('ended', function () { H.call.hangup(); closeAll(); gate('sign', { mode: 'in', why: 'You were signed out. Sign in to carry on.' }); });
  function closeAll() { $$('.h-modal,.h-viewer').forEach(function (x) { x.remove(); }); if (ui.pop) ui.pop(); ui.open = null; ui.view = 'chats'; ui.staged = {}; ui.reply = ui.edit = null; ui.settled = false; }

  /* ================================================================ clicks */
  function flip(t, on) { t.classList.toggle('on', on); t.setAttribute('aria-checked', on); }
  var ACT = {
    send: function () { send(); }, wave: function () { send('👋'); }, emoji: function (t) { emoji(t, insert, true); }, attach: attachMenu,
    noctx: function () { if (ui.edit) { var t = $('#h-text'); t.value = (S.convs[ui.open] || {}).draft || ''; grow(t); } ui.reply = ui.edit = null; renderCtx(); focusText(); },
    invite: function () { inviteModal(ui.open); }, 'invite-any': function () { inviteModal(null); }, voice: function () { startCall('voice'); }, video: function () { startCall('video'); }, info: details, new: newChat,
    back: function () { stashDraft(); D.view(null); ui.open = null; render(); }, end: function () { toEnd(true); }, older: function () { older(); }, reload: function () { openChat(ui.open); }, reconnect: function () { if (S.conn !== 'on') D.reconnect(); },
    copyme: function () { navigator.clipboard.writeText('@' + S.me.handle).then(function () { toast('Copied', '@' + S.me.handle); }, function () {}); }, mictest: function (t) { toggleMicTest(t); },
    accepting: function (t) { var on = S.me.accept_requests === false; saveProfile({ accept_requests: on }); flip(t, on); },
    out: function (t) {
      var all = t.dataset.act === 'outall', n = S.outbox.length;
      confirmBox(all ? 'Sign out on every device?' : 'Sign out of Huddle?', 'Your chats stay safe on the server. The copy on this computer is removed.' + (n ? ' ' + n + (n > 1 ? ' unsent messages' : ' unsent message') + ' will be lost.' : ''), 'Sign out', function () { H.call.hangup(); return D.leave(all).then(function () { closeAll(); gate('sign', { mode: 'in' }); }); });
    },
    pw: function () { secret('Change password', 'You’ll be signed out on your other devices and get a new recovery code.', PW.replace('>Password<', '>Current password<') + field('h-p2', 'New password', 'password', { attr: 'autocomplete="new-password" maxlength="72"', help: 'At least 8 characters.' }), 'Change password', 0, function (a, b) { return cloud.changePassword(a, b).then(function (code) { D.reconnect(); return code; }); }); },
    newcode: function () { secret('New recovery code', 'Enter your password to replace your old code.', PW, 'Make a new code', 0, function (a) { return cloud.newCode(a); }); },
    erase: function () { secret('Delete your online account?', 'This permanently removes @' + esc(S.me.handle) + ', your friends list and your access to every chat. Messages you sent stay in other people’s chats without your name. Your worlds, credits and saves on this computer aren’t touched.', PW, 'Delete for good', 1, function (a) { return cloud.deleteOnline(a).then(function () { return D.leave(); }).then(function () { closeAll(); gate('sign', { mode: 'up' }); }); }); }
  };
  ACT.outall = ACT.out;
  var CALL = {
    mic: function () { H.call.toggleMic(); }, cam: function () { H.call.toggleCam().catch(oops('Couldn’t start the camera')); }, end: function () { H.call.hangup(); }, min: function () { ui.callMin = true; paintCall(); },
    screen: function () { H.call.toggleScreen().catch(function (er) { if (er && er.name !== 'NotAllowedError') oops('Couldn’t share your screen')(er); }); },
    invite: function (c) { var cv = dmOf(c.peer); if (cv) inviteModal(cv.id); }, max: function (c) { ui.callMin = false; if (openPeer() !== c.peer) openDm(c.peer); else paintCall(); }
  };
  doc.addEventListener('click', function (e) {
    if (e.target.closest('[data-act="os-home"]')) { toOS('home'); return; } if (ui.gate !== 'open') return;
    var t = e.target.closest('[data-go],[data-chat],[data-dm],[data-act],[data-c],[data-pref],[data-theme-pick],[data-hue],[data-join],[data-decline],[data-launch],[data-fr],[data-pm],[data-unblock],[data-react],[data-t],[data-pic],[data-file],[data-jump],[data-unstage]'); if (!t || t.closest('.h-modal,.h-ring')) return;
    var d = t.dataset, row = t.closest('.h-row'), id = row && row.dataset.id, m;
    if (d.t === 'react') quick(row, t); else if (d.t === 'reply') reply(find(id)); else if (d.t === 'menu') msgMenu(row, t); else if (d.t === 'retry') D.retry(id);
    else if (d.t === 'cancel') { var o = D.cancel(id), tx = $('#h-text'); if (o && o.body && tx && !tx.value && o.kind !== 'invite') { tx.value = o.body; grow(tx); } }
    else if (d.react) react(id, d.react);
    else if (d.pic != null) { if (t.classList.contains('broke')) { t.classList.remove('broke'); fill(t); } else if (d.pic) viewer(d.pic); }
    else if (d.file) { m = find(id); m.files.forEach(function (f) { if (f.path === d.file) download(f.path, f.name, t); }); }
    else if (d.jump) { var j = $('#h-msgs [data-id="' + d.jump + '"]'); if (j) { j.scrollIntoView({ block: 'center', behavior: prefs.calm ? 'auto' : 'smooth' }); flash(j); } else { ui.jump = d.jump; older(true); } }
    else if (d.unstage) { ui.staged[ui.open].splice(+d.unstage, 1); renderTray(); }
    else if (d.go) go(d.go); else if (d.chat) { if (d.at) ui.q = $('#h-q').value = ''; openChat(d.chat, d.at); } else if (d.dm) openDm(d.dm);
    else if (d.join) answer(d.join, true); else if (d.decline) answer(d.decline, false); else if (d.launch) launch(d.launch);
    else if (d.fr) {
      busy(t, true); D.call(d.fr === 'yes' ? 'hud_friend_accept' : 'hud_friend_remove', { p_user: d.u }).then(function () {
        D.setFriend(Object.assign({}, person(d.u), { state: d.fr === 'yes' ? 'friend' : 'none' })); if (d.fr !== 'yes') return;
        chime('friend'); toast(nameOf(d.u), 'You’re friends now. Say hi!', { av: d.u, btn: 'Chat', onClick: function () { openDm(d.u); } }); D.beat(); return D.sync();
      }).catch(function (er) { busy(t, false); oops('That didn’t work')(er); });
    }
    else if (d.pm) personMenu(d.pm, t);
    else if (d.unblock) { busy(t, true); D.call('hud_unblock', { p_user: d.unblock }).then(function () { delete S.blocked[d.unblock]; D.save(); render(); }, function (er) { busy(t, false); oops('Couldn’t unblock')(er); }); }
    else if (d.themePick) { H.prefs.set('theme', d.themePick); $$('.h-theme').forEach(function (x) { x.classList.toggle('on', x === t); x.setAttribute('aria-pressed', x === t); }); }
    else if (d.hue) { saveProfile({ hue: +d.hue }); $$('.h-hues button').forEach(function (x) { x.classList.toggle('on', x === t); x.setAttribute('aria-pressed', x === t); }); $('.h-youcard .h-av').style.setProperty('--c', HUES[+d.hue]); }
    else if (d.pref) {
      H.prefs.set(d.pref, !prefs[d.pref]); flip(t, !!prefs[d.pref]);
      if (d.pref === 'notify' && prefs.notify && Notification.permission !== 'granted') Notification.requestPermission().then(function (p) { if (p !== 'granted') { H.prefs.set('notify', false); flip(t, false); toast('Notifications are blocked', 'Allow them for this page in your browser first.', { bad: 1 }); } });
    }
    else if (d.c) { var c = H.call.current(); if (c && CALL[d.c]) CALL[d.c](c); }
    else if (ACT[d.act]) ACT[d.act](t);
  });
  doc.addEventListener('submit', function (e) { if (e.target.dataset.f2 === 'add') { e.preventDefault(); addFriend(e.target); } });
  doc.addEventListener('dblclick', function (e) { var b = e.target.closest('.h-bub'), r = b && b.closest('.h-row'); if (r && !r.classList.contains('pend') && $('#h-text')) { getSelection().removeAllRanges(); react(r.dataset.id, '❤️', true); } });
  function rowMenu(r) { msgMenu(r, $('.h-bub,.h-inv', r) || r); }
  var hold = 0;
  doc.addEventListener('pointerdown', function (e) { var r = e.pointerType === 'touch' && e.target.closest('.h-row'); clearTimeout(hold); if (r) hold = setTimeout(function () { rowMenu(r); if (navigator.vibrate) navigator.vibrate(12); }, 420); });
  ['pointerup', 'pointercancel'].forEach(function (ev) { doc.addEventListener(ev, function () { clearTimeout(hold); }); });
  doc.addEventListener('pointermove', function (e) { if (Math.abs(e.movementY) + Math.abs(e.movementX) > 6) clearTimeout(hold); }, { passive: true });
  doc.addEventListener('contextmenu', function (e) { var r = e.target.closest('.h-row'); if (r && !e.target.closest('a') && !String(getSelection())) { e.preventDefault(); if (!ui.pop) rowMenu(r); } });

  /* ================================================================ typing, keys, paste, drops */
  var lastType = 0, findT = 0;
  doc.addEventListener('input', function (e) {
    var id = e.target.id, v = e.target.value; if (ui.gate !== 'open') return;
    if (id === 'h-text') { grow(e.target); if (!ui.edit && v && Date.now() - lastType > 3500 && S.conn === 'on') { lastType = Date.now(); D.call('hud_typing', { p_conv: ui.open }).catch(function () {}); } }
    if (id === 'h-name' && v.trim()) saveProfile({ name: v.trim() });
    if (id !== 'h-q') return; ui.q = v; var q = v.trim().toLowerCase(); renderSide(); clearTimeout(findT);
    if (q.length > 1) findT = setTimeout(function () { D.call('hud_search', { p_text: q }).then(function (l) { ui.found = { q: q, list: l }; renderSide(); }, function () { ui.found = { fail: q }; renderSide(); }); }, 280);
  });
  doc.addEventListener('change', function (e) {
    var id = e.target.id; if (id === 'h-file') stage(e.target.files);
    if (id === 'h-loc' || id === 'h-clk') { H.prefs.set(id === 'h-loc' ? 'locale' : 'clock', e.target.value); var y = $('.h-page').scrollTop; render(); $('.h-page').scrollTop = y; $('#' + id).focus({ preventScroll: true }); }
  });
  doc.addEventListener('keydown', function (e) {
    var k = e.key, t = e.target, mod = e.ctrlKey || e.metaKey, low = k.toLowerCase(), box = $('.h-list'), its, x;
    if (ui.gate !== 'open') { if (k === 'Escape') toOS('close'); return; } if ($('.h-modal:not(.out)') || $('.h-viewer') || ui.pop) return;
    if (mod && !e.shiftKey && low === 'k') { e.preventDefault(); if (small() && ui.open) go('chats'); if (small() && ui.view !== 'chats') go('chats'); $('#h-q').focus(); $('#h-q').select(); return; }
    if (mod && e.shiftKey && low === 'o') { e.preventDefault(); newChat(); return; }
    if (mod && H.call.current() && (low === 'd' || low === 'e')) { e.preventDefault(); CALL[low === 'd' ? 'mic' : 'cam'](); return; }
    if (e.altKey && (k === 'ArrowDown' || k === 'ArrowUp')) { e.preventDefault(); var l = sorted(), i = l.map(function (c) { return c.id; }).indexOf(ui.open); x = l[i < 0 ? 0 : i + (k === 'ArrowDown' ? 1 : -1)]; if (x) openChat(x.id); return; }
    var step = k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0;
    if (t.id === 'h-text') {
      if (k === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && !COARSE) { e.preventDefault(); send(); return; }
      if (k === 'ArrowUp' && !t.value && !ui.edit) { x = S.convs[ui.open].msgs.filter(function (m) { return m.from === S.me.id && !m.deleted && m.kind === 'text'; }).pop(); if (x) { e.preventDefault(); startEdit(x); } return; }
    }
    if (t.id === 'h-q' && k === 'Escape' && t.value) { e.preventDefault(); t.value = ui.q = ''; renderSide(); return; }
    if (step && (t.id === 'h-q' || box.contains(t))) { its = $$('.h-item', box); e.preventDefault(); (its[its.indexOf(t) + step] || (step < 0 ? $('#h-q') : t)).focus(); return; }
    if (t.id === 'h-msgs' && k === 'ArrowUp') { its = $$('#h-msgs .h-row'); if (its.length) { e.preventDefault(); its[its.length - 1].focus(); } return; }
    if (t.classList && t.classList.contains('h-row')) { if (k === 'Enter' || k === ' ') { e.preventDefault(); rowMenu(t); return; } if (step) { its = $$('#h-msgs .h-row'); x = its[its.indexOf(t) + step]; e.preventDefault(); (x || $('#h-text') || t).focus(); return; } }
    if (k === 'Escape') { e.preventDefault(); if (ui.reply || ui.edit) ACT.noctx(); else toOS('close'); }
  });
  doc.addEventListener('paste', function (e) { var f = e.clipboardData && e.clipboardData.files; if (!f || !f.length || !$('#h-text') || $('.h-modal')) return; e.preventDefault(); stage(f); });
  var drag = 0; function dz(on) { var w = $('.h-msgwrap'); if (w) w.classList.toggle('drag', on); }
  doc.addEventListener('dragenter', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') >= 0 && $('#h-text')) { drag++; dz(true); } });
  doc.addEventListener('dragleave', function () { if (drag && !--drag) dz(false); });
  doc.addEventListener('dragover', function (e) { e.preventDefault(); });
  doc.addEventListener('drop', function (e) { e.preventDefault(); drag = 0; dz(false); if (e.dataTransfer.files.length) stage(e.dataTransfer.files); });

  /* ================================================================ window comings and goings */
  ['focus', 'blur'].forEach(function (ev) { global.addEventListener(ev, function () { viewNow(); }); }); doc.addEventListener('visibilitychange', function () { viewNow(); });
  global.addEventListener('beforeunload', function (e) { stashDraft(); if (H.call.current()) { e.preventDefault(); e.returnValue = ''; } });
  global.addEventListener('pagehide', function () { H.call.hangup(); });
  global.addEventListener('message', function (e) {
    var h = e.source === global.parent && e.data && e.data.huddle; if (h !== 'shown' && h !== 'hidden') return;
    ui.shown = h === 'shown'; H.scenes.pause(!ui.shown); viewNow(); if (!ui.shown || COARSE) return;
    var f = ui.gate !== 'open' ? $('.h-gate input:not([readonly])') : $('#h-text'); if (f) f.focus({ preventScroll: true });
  });
  /* another OASIS window switched, locked or signed out this O-Account: follow it */
  global.addEventListener('storage', function (e) {
    if (e.key === 'oasis.accounts.v1') { var cur = (OASIS.store.get('accounts.v1', {}) || {}).current || 'guest'; if (cur !== NS) { H.call.hangup(); D.stop(); location.reload(); } }
    if (e.key === 'oasis.u.' + NS + '.cloud.session' && !e.newValue && ui.gate === 'open') { H.call.hangup(); D.leave(false).catch(function () {}); closeAll(); gate('sign', { mode: 'in' }); }
  });
  setInterval(function () {
    if (ui.gate !== 'open' || doc.hidden || !ui.shown) return; renderSide(); renderRail();
    $$('#h-msgs .h-inv .acts').forEach(function (x) { var m = find(x.closest('[data-id]').dataset.id); if (m && Date.parse(m.meta.exp) < D.now()) putRow(m); });
  }, 60000);

  H.scenes.mount($('#h-scene')); applyLook(); H.scenes.pause(!ui.shown); H.call.init(peers); boot();
})(window);
