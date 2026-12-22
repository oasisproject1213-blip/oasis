/* =====================================================================================
   HUDDLE APP · the interface and the rules
   Friends only: you can only chat with, invite or call people who accepted your friend
   request. Block works instantly (they can't reach you at all). Report blocks and keeps a
   record on this computer (OASIS has no moderation server yet).
   Nothing is stored on any server: chats, pictures and friends live in this browser.
   ===================================================================================== */
(function (global) {
  'use strict';
  var H = global.HUDDLE, OASIS = global.OASIS, doc = document;
  var $ = function (s, r) { return (r || doc).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var ROOT = '../../';                       // OASIS folder, seen from apps/huddle/
  var INVITE_LIFE = 30 * 60 * 1000;          // invites expire after 30 minutes
  var HUES = (OASIS.account && OASIS.account.HUES) || ['#ff6ad5', '#ffd36e', '#7dffb2', '#6fd6ff', '#9a7dff', '#ff8a5c', '#5cffe9', '#e8f0ff'];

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
    speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'
  };
  function ic(n, cls) { return '<svg class="i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + P[n] + '</svg>'; }
  H.icon = ic;

  /* ================================================================ storage (per O-Account, or per demo tab) */
  var demo = /#demo/.test(location.hash) || (function () { try { return !!sessionStorage.getItem('huddle.demo'); } catch (e) { return false; } })();
  var NS;
  if (demo) {
    try { NS = sessionStorage.getItem('huddle.demo') || ('demo' + H.rid(6)); sessionStorage.setItem('huddle.demo', NS); } catch (e) { NS = 'demo' + H.rid(6); }
  } else NS = (OASIS.account ? OASIS.account.current().id : 'guest');
  var mem = {};
  var DB = {
    get: function (k, d) {
      if (demo) { try { var v = sessionStorage.getItem('huddle.' + NS + '.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return k in mem ? mem[k] : d; } }
      return OASIS.store.get('huddle.' + NS + '.' + k, d);
    },
    set: function (k, v) {
      if (demo) { mem[k] = v; try { sessionStorage.setItem('huddle.' + NS + '.' + k, JSON.stringify(v)); } catch (e) {} return; }
      if (!OASIS.store.set('huddle.' + NS + '.' + k, v)) toast('Storage is full', 'Older pictures may not be saved. Clear old chats in Settings.');
    }
  };
  /* pictures live in IndexedDB (big), with a memory fallback */
  var IMG = (function () {
    var dbp = null, cache = {};
    function db() {
      if (dbp) return dbp;
      dbp = new Promise(function (res) { try { var r = indexedDB.open('oasis-huddle', 1); r.onupgradeneeded = function () { r.result.createObjectStore('img'); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { res(null); }; } catch (e) { res(null); } });
      return dbp;
    }
    return {
      put: function (id, data) { cache[id] = data; db().then(function (d) { if (d) try { d.transaction('img', 'readwrite').objectStore('img').put(data, NS + ':' + id); } catch (e) {} }); },
      get: function (id) {
        if (cache[id]) return Promise.resolve(cache[id]);
        return db().then(function (d) { return d ? new Promise(function (res) { try { var r = d.transaction('img').objectStore('img').get(NS + ':' + id); r.onsuccess = function () { if (r.result) cache[id] = r.result; res(r.result || null); }; r.onerror = function () { res(null); }; } catch (e) { res(null); } }) : null; });
      }
    };
  })();

  /* ================================================================ preferences */
  var EMBED = /[?&]embed/.test(location.search) && global.parent !== global;
  function toOS(what) { try { global.parent.postMessage({ huddle: what }, '*'); } catch (e) {} }
  var PDEF = { theme: 'space', calm: false, bigText: false, sounds: true, notify: false, mode: demo ? 'local' : 'cloud', server: '', mic: '', cam: '', speaker: '', noise: true, requests: 'everyone' };
  var prefs = Object.assign({}, PDEF, DB.get('prefs', {}));
  if (OASIS.settings && OASIS.settings.get('reducedMotion') && DB.get('prefs', null) === null) prefs.calm = true;
  if (!prefs.v2) { prefs.v2 = 1; if (!demo) prefs.mode = 'cloud'; DB.set('prefs', prefs); }   // 2026-11-29: Online (worldwide) is the default
  H.prefs = { get: function (k) { return prefs[k]; }, set: function (k, v) { prefs[k] = v; DB.set('prefs', prefs); applyLook(); } };
  function applyLook() {
    doc.body.dataset.theme = prefs.theme;
    doc.body.classList.toggle('h-calm', !!prefs.calm);
    doc.body.classList.toggle('h-big-text', !!prefs.bigText);
    H.scenes.set(prefs.theme, prefs.calm);
    var ra = $('#h-remote-audio'); if (ra && prefs.speaker && ra.setSinkId) ra.setSinkId(prefs.speaker).catch(function () {});
  }

  /* ================================================================ state */
  var profile = DB.get('profile', null);            // {handle, name, hue, created, pub, priv}
  var friends = DB.get('friends', {});              // handle -> {handle, name, hue, state: friend|out|in, key, since, seen}
  var blocked = DB.get('blocked', {});              // handle -> {at, reported, reason, note}
  var chats = DB.get('chats', {});                  // handle -> [messages]
  var unread = DB.get('unread', {});
  var reports = DB.get('reports', []);
  var ui = { view: 'chats', open: null, conn: 'off', typing: {}, verify: {}, mismatch: {}, rate: {} };
  var link = null, peers = new H.Peers();
  H.me = function () { return profile || {}; };
  function saveFriends() { DB.set('friends', friends); }
  function saveChats() {
    Object.keys(chats).forEach(function (h) { if (chats[h].length > 300) chats[h] = chats[h].slice(-300); });
    DB.set('chats', chats);
  }
  function isFriend(h) { return friends[h] && friends[h].state === 'friend'; }
  function online(h) { return peers.isOpen(h); }
  function nameOf(h) { return (friends[h] && friends[h].name) || h; }
  function hueOf(h) { return HUES[((friends[h] && friends[h].hue) || 0) % HUES.length]; }
  function av(h, cls, dot) {
    var f = h === (profile && profile.handle) ? profile : friends[h] || { name: h, hue: 0 };
    return '<span class="h-av ' + (cls || '') + '" data-av="' + esc(h) + '" style="--c:' + HUES[(f.hue || 0) % HUES.length] + '">' + esc((f.name || h || '?').charAt(0).toUpperCase()) +
      (dot ? '<i class="dot' + (online(h) ? ' on' : '') + '"></i>' : '') + '</span>';
  }
  function fmtTime(ts) { return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
  function fmtDay(ts) {
    var d = new Date(ts), t = new Date(); var y = new Date(); y.setDate(t.getDate() - 1);
    if (d.toDateString() === t.toDateString()) return 'Today';
    if (d.toDateString() === y.toDateString()) return 'Yesterday';
    return d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' });
  }
  function fmtDur(ms) { var s = Math.round(ms / 1000), m = Math.floor(s / 60); return m + ':' + ('0' + (s % 60)).slice(-2); }

  /* ================================================================ sounds + toasts + notifications */
  function chime(kind) {
    if (!prefs.sounds) return; var t = H.tones; if (!t) return;
    var c; try { c = new (global.AudioContext || global.webkitAudioContext)(); } catch (e) { return; }
    var seq = kind === 'invite' ? [[784, 0], [987.8, .09], [1318.5, .18], [1568, .27]] : kind === 'friend' ? [[659.3, 0], [880, .1]] : [[880, 0], [1174.7, .08]];
    seq.forEach(function (s) { var o = c.createOscillator(), g = c.createGain(), at = c.currentTime + s[1]; o.type = 'sine'; o.frequency.value = s[0]; g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(.05, at + .01); g.gain.exponentialRampToValueAtTime(.0001, at + .35); o.connect(g); g.connect(c.destination); o.start(at); o.stop(at + .4); });
    setTimeout(function () { c.close(); }, 1200);
  }
  function toast(title, text, opts) {
    opts = opts || {};
    var t = doc.createElement('div'); t.className = 'h-toast';
    t.innerHTML = (opts.av ? av(opts.av, 's') : '') + '<div class="t"><b>' + esc(title) + '</b>' + esc(text || '') + '</div>' + (opts.btn ? '<button class="h-btn sm pri">' + esc(opts.btn) + '</button>' : '');
    $('#h-toasts').appendChild(t);
    var kill = function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 300); };
    t.addEventListener('click', function (e) { if (opts.onClick) opts.onClick(e); kill(); });
    setTimeout(kill, opts.life || 4500);
  }
  function desktopNote(title, body) {
    if (!prefs.notify || doc.hasFocus() || !global.Notification || Notification.permission !== 'granted') return;
    try { var n = new Notification(title, { body: body, icon: 'huddle-icon.svg', silent: true }); n.onclick = function () { global.focus(); n.close(); }; } catch (e) {}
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
      if (m.cmd === 'open-chat' && m.handle && isFriend(m.handle)) { try { global.focus(); } catch (er) {} openChat(m.handle); return; }
      if (m.cmd === 'invite-joined' && m.from && m.id) { setInviteState(m.from, m.id, 'accepted', true); return; }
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
  function pushStatus() {
    var n = 0; Object.keys(unread).forEach(function (h) { n += unread[h] || 0; });
    BR.post({ cmd: 'status', unread: n, invites: openInvites().length, inCall: !!H.call.current(), signedIn: !!profile, handle: profile && profile.handle });
  }

  /* ================================================================ identity keys (stop someone else using a friend's name) */
  var subtle = global.crypto && global.crypto.subtle && global.isSecureContext !== false ? global.crypto.subtle : null;
  var keys = null;
  function ensureKeys() {
    if (!subtle || !profile) return Promise.resolve(null);
    if (profile.pub && profile.priv) {
      return subtle.importKey('jwk', profile.priv, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']).then(function (k) { keys = { priv: k, pub: profile.pub }; return keys; }).catch(function () { return null; });
    }
    return subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']).then(function (kp) {
      return Promise.all([subtle.exportKey('jwk', kp.publicKey), subtle.exportKey('jwk', kp.privateKey)]).then(function (j) {
        profile.pub = { kty: j[0].kty, crv: j[0].crv, x: j[0].x, y: j[0].y }; profile.priv = j[1]; DB.set('profile', profile);
        keys = { priv: kp.privateKey, pub: profile.pub }; return keys;
      });
    }).catch(function () { return null; });
  }
  var enc = new TextEncoder();
  function b64(buf) { var s = '', a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function unb64(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function sign(text) { return keys ? subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.priv, enc.encode(text)).then(b64) : Promise.resolve(null); }
  function verify(jwk, sig, text) {
    if (!subtle || !jwk || !sig) return Promise.resolve(false);
    return subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
      .then(function (k) { return subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, unb64(sig), enc.encode(text)); }).catch(function () { return false; });
  }
  function sameKey(a, b) { return a && b && a.x === b.x && a.y === b.y; }

  /* ================================================================ connection */
  function startLink() {
    if (!profile) return Promise.resolve('none');
    if (link) { link.stop(); peers.closeAll(); }
    link = prefs.mode === 'cloud' ? new H.CloudLink(prefs.server || H.DEFAULT_SERVER) : new H.LocalLink();
    link.on('status', function (s) { ui.conn = s; renderConn(); if (s === 'on') pingAll(); });
    link.on('expire', function () {});
    peers.attach(link, profile.handle);
    ui.conn = 'busy'; renderConn();
    return link.start(profile.handle).then(function (r) {
      if (r !== 'ok') { ui.conn = r === 'taken' ? 'taken' : 'error'; ui.connErr = r; renderConn(); }
      return r;
    });
  }
  function pingAll() {
    Object.keys(friends).forEach(function (h) {
      var f = friends[h]; if (blocked[h]) return;
      if (f.state === 'friend' && !online(h)) peers.signal(h, { k: 'ping', name: profile.name, hue: profile.hue });
      if (f.state === 'out') peers.signal(h, { k: 'req', name: profile.name, hue: profile.hue });
    });
  }
  setInterval(function () { if (ui.conn === 'on') pingAll(); }, 45000);

  peers.allow = function (h) { return isFriend(h) && !blocked[h]; };
  peers.on('signal', function (h, d) {
    if (!d || !profile || h === profile.handle || blocked[h]) return;
    if (!/^[a-z0-9_]{3,16}$/.test(h)) return;
    var f = friends[h];
    var nm = String(d.name || h).slice(0, 24), hue = (d.hue | 0) % HUES.length;
    switch (d.k) {
      case 'ping': if (isFriend(h)) { f.name = nm; f.hue = hue; peers.signal(h, { k: 'pong', name: profile.name, hue: profile.hue }); } break;
      case 'pong': if (isFriend(h)) { f.name = nm; f.hue = hue; peers.connect(h); } break;
      case 'req':
        if (isFriend(h)) { peers.signal(h, { k: 'acc', name: profile.name, hue: profile.hue }); peers.connect(h); break; }
        if (f && f.state === 'out') { acceptFriend(h, nm, hue); break; }            // we asked each other
        if (prefs.requests === 'nobody') break;
        if (f && f.state === 'in') break;
        friends[h] = { handle: h, name: nm, hue: hue, state: 'in', since: Date.now() }; saveFriends();
        chime('friend'); toast('Friend request', '@' + h + ' wants to be friends', { av: h, btn: 'View', onClick: function () { go('friends'); } });
        desktopNote('Huddle friend request', '@' + h + ' wants to be friends');
        render(); break;
      case 'acc':
        if (f && f.state === 'out') { f.state = 'friend'; f.name = nm; f.hue = hue; f.since = Date.now(); saveFriends(); sys(h, 'You are now friends. Say hi, or send a game invite!'); toast('Request accepted', '@' + h + ' is now your friend', { av: h }); chime('friend'); peers.connect(h); render(); }
        break;
      case 'unf':
        if (f) { delete friends[h]; saveFriends(); peers.drop(h); if (ui.open === h) ui.open = null; render(); }
        break;
    }
  });

  peers.on('open', function (h) {
    if (!isFriend(h)) { peers.drop(h); return; }
    ui.verify[h] = 'checking';
    ui.nonce = ui.nonce || {}; ui.nonce[h] = H.rid(16);
    peers.send(h, { t: 'hi', name: profile.name, hue: profile.hue, pub: profile.pub || null, nonce: ui.nonce[h] });
    friends[h].seen = Date.now(); saveFriends();
    flush(h); render();
  });
  peers.on('close', function (h) { delete ui.verify[h]; if (friends[h]) { friends[h].seen = Date.now(); saveFriends(); } ui.typing[h] = 0; render(); });

  peers.on('data', function (h, m) {
    if (!isFriend(h) || blocked[h] || !m || typeof m.t !== 'string') return;
    var r = ui.rate[h] = ui.rate[h] || { n: 0, t: Date.now() };                  // spam guard: 25 messages per 5 s
    if (Date.now() - r.t > 5000) { r.n = 0; r.t = Date.now(); }
    if (++r.n > 25 && m.t === 'msg') return;
    switch (m.t) {
      case 'hi': onHi(h, m); break;
      case 'proof': onProof(h, m); break;
      case 'msg': if (!ui.mismatch[h]) onMsg(h, m.m); break;
      case 'ack': setStatus(h, m.id, 'delivered'); break;
      case 'typing': ui.typing[h] = Date.now(); renderTyping(); setTimeout(renderTyping, 3200); break;
      case 'inv': setInviteState(h, m.id, m.state, false); break;
      case 'react': if (typeof m.id === 'string' && typeof m.e === 'string') react(h, m.id, m.e, h, !!m.on); break;
      default: if (!ui.mismatch[h]) H.call.onData(h, m);
    }
  });
  function onHi(h, m) {
    var f = friends[h]; f.name = String(m.name || h).slice(0, 24); f.hue = (m.hue | 0) % HUES.length; saveFriends();
    ui.peerKey = ui.peerKey || {}; ui.peerKey[h] = m.pub;
    sign(m.nonce + '|' + profile.handle).then(function (sig) { peers.send(h, { t: 'proof', sig: sig }); });
    render();
  }
  function onProof(h, m) {
    var f = friends[h], pub = ui.peerKey && ui.peerKey[h];
    if (!pub || !m.sig || !subtle) { ui.verify[h] = 'unverified'; render(); return; }
    verify(pub, m.sig, ui.nonce[h] + '|' + h).then(function (ok) {
      if (!ok) { ui.verify[h] = 'unverified'; render(); return; }
      if (!f.key) { f.key = pub; saveFriends(); ui.verify[h] = 'verified'; }
      else if (sameKey(f.key, pub)) ui.verify[h] = 'verified';
      else { ui.verify[h] = 'changed'; ui.mismatch[h] = pub; }
      render();
    });
  }

  /* ================================================================ friends */
  function addFriend(handle) {
    handle = String(handle || '').trim().replace(/^@/, '').toLowerCase();
    if (!/^[a-z0-9_]{3,16}$/.test(handle)) return 'Usernames are 3 to 16 letters, numbers or _';
    if (handle === profile.handle) return 'That is you!';
    if (blocked[handle]) return 'You blocked @' + handle + '. Unblock them in Settings first.';
    if (isFriend(handle)) return '@' + handle + ' is already your friend';
    if (ui.conn !== 'on') return 'Huddle is not connected. Check the connection in Settings.';
    if (friends[handle] && friends[handle].state === 'in') { acceptFriend(handle); return ''; }
    friends[handle] = { handle: handle, name: handle, hue: 0, state: 'out', since: Date.now() }; saveFriends();
    peers.signal(handle, { k: 'req', name: profile.name, hue: profile.hue });
    render(); return '';
  }
  function acceptFriend(h, nm, hue) {
    var f = friends[h] = friends[h] || { handle: h, name: nm || h, hue: hue || 0 };
    if (nm) f.name = nm; if (hue != null) f.hue = hue;
    f.state = 'friend'; f.since = Date.now(); saveFriends();
    peers.signal(h, { k: 'acc', name: profile.name, hue: profile.hue });
    sys(h, 'You are now friends. Say hi, or send a game invite!');
    peers.connect(h); render();
  }
  function removeFriend(h, quiet) {
    if (!quiet) peers.signal(h, { k: 'unf' });
    delete friends[h]; saveFriends(); peers.drop(h);
    if (ui.open === h) ui.open = null; render();
  }
  function block(h, reason, note) {
    var cur = H.call.current(); if (cur && cur.peer === h) H.call.hangup();
    blocked[h] = { at: Date.now(), name: nameOf(h), reported: !!reason, reason: reason || '', note: note || '' };
    DB.set('blocked', blocked);
    if (reason) { reports.push({ handle: h, reason: reason, note: note || '', at: Date.now(), recent: (chats[h] || []).slice(-10).map(function (m) { return { from: m.from, ts: m.ts, type: m.type, text: m.text || m.wname || '' }; }) }); DB.set('reports', reports); }
    if (friends[h]) { delete friends[h]; saveFriends(); }
    peers.drop(h); if (ui.open === h) ui.open = null; render();
  }

  /* ================================================================ messages */
  function chat(h) { return chats[h] = chats[h] || []; }
  function sys(h, text) { chat(h).push({ id: H.rid(8), type: 'sys', ts: Date.now(), text: text }); saveChats(); if (ui.open === h) renderMsgs(); }
  function push(h, m) {
    chat(h).push(m); saveChats();
    if (ui.open === h) appendMsg(m); renderSide();
  }
  function sendMsg(h, m) {
    m.id = m.id || H.rid(10); m.from = profile.handle; m.ts = m.ts || Date.now();
    var wire = Object.assign({}, m); delete wire.status;
    m.status = peers.send(h, { t: 'msg', m: wire }) ? 'sent' : 'waiting';
    if (m.type === 'img') { IMG.put(m.id, m.data); delete m.data; }
    push(h, m);
  }
  function flush(h) {
    chat(h).forEach(function (m) {
      if (m.from !== profile.handle || m.status !== 'waiting') return;
      var wire = Object.assign({}, m); delete wire.status;
      var go2 = function () { if (peers.send(h, { t: 'msg', m: wire })) { m.status = 'sent'; updateMsg(h, m); saveChats(); } };
      if (m.type === 'img') IMG.get(m.id).then(function (d) { wire.data = d; go2(); }); else go2();
    });
  }
  function setStatus(h, id, st) { var m = chat(h).find(function (x) { return x.id === id; }); if (m && m.status !== 'delivered') { m.status = st; saveChats(); updateMsg(h, m); } }
  function onMsg(h, m) {
    if (!m || typeof m.id !== 'string' || chat(h).some(function (x) { return x.id === m.id; })) { if (m && m.id) peers.send(h, { t: 'ack', id: m.id }); return; }
    var clean = { id: m.id.slice(0, 24), from: h, ts: Math.min(Date.now(), +m.ts || Date.now()), type: m.type };
    if (m.type === 'text') clean.text = String(m.text || '').slice(0, 4000);
    else if (m.type === 'img') { if (typeof m.data !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(m.data) || m.data.length > 3e6) return; IMG.put(clean.id, m.data); clean.w = m.w | 0; clean.h = m.h | 0; clean.text = String(m.text || '').slice(0, 300); }
    else if (m.type === 'invite') { var w = OASIS.worlds.get(m.world); if (!w) return; clean.world = w.id; clean.wname = w.name; clean.note = String(m.note || '').slice(0, 200); clean.exp = clean.ts + INVITE_LIFE; clean.party = m.party ? String(m.party).slice(0, 16) : ''; clean.istate = 'open'; }
    else return;
    ui.typing[h] = 0; renderTyping();
    push(h, clean);
    peers.send(h, { t: 'ack', id: clean.id });
    var viewing = ui.open === h && ui.view === 'chats' && doc.hasFocus();
    if (!viewing) { unread[h] = (unread[h] || 0) + 1; DB.set('unread', unread); }
    var who = nameOf(h);
    if (clean.type === 'invite') {
      chime('invite');
      toast(who + ' invited you to play', clean.wname + (clean.note ? ' · ' + clean.note : ''), { av: h, btn: 'Join', life: 9000, onClick: function () { joinInvite(h, clean.id); } });
      desktopNote(who + ' invited you to ' + clean.wname, clean.note || 'Open Huddle to join');
      if (!doc.hasFocus()) BR.post({ cmd: 'notify', kind: 'invite', from: h, name: who, world: clean.world, wname: clean.wname, entry: (OASIS.worlds.get(clean.world) || {}).entry, note: clean.note, id: clean.id });
    } else if (!viewing) {
      chime('msg');
      var pv = clean.type === 'img' ? 'sent a screenshot' : clean.text.slice(0, 90);
      if (doc.hasFocus()) toast(who, pv, { av: h, onClick: function () { openChat(h); } });
      desktopNote(who, pv);
      if (!doc.hasFocus()) BR.post({ cmd: 'notify', kind: 'msg', from: h, name: who, text: pv });
    }
    render(); pushStatus();
  }

  /* ================================================================ game invites (the main feature) */
  function worldsForInvite() { return OASIS.worlds.all().filter(function (w) { return w.status === 'playable'; }); }
  var artCache = {};
  function worldArt(w) {
    if (artCache[w.id]) return artCache[w.id];
    var c = doc.createElement('canvas'); c.width = 480; c.height = 200; var x = c.getContext('2d');
    try { if (w.art) w.art(x, 480, 200, 0); else throw 0; } catch (e) { var g = x.createLinearGradient(0, 0, 480, 200); g.addColorStop(0, w.palette[0]); g.addColorStop(1, w.palette[1]); x.fillStyle = g; x.fillRect(0, 0, 480, 200); }
    try { artCache[w.id] = c.toDataURL('image/jpeg', .82); } catch (e) { artCache[w.id] = ''; }
    return artCache[w.id];
  }
  function inviteState(m) { if (m.istate === 'open' && Date.now() > m.exp) return 'expired'; return m.istate || 'open'; }
  function openInvites() {
    var out = []; Object.keys(chats).forEach(function (h) { if (!isFriend(h)) return; chats[h].forEach(function (m) { if (m.type === 'invite' && m.from === h && inviteState(m) === 'open') out.push({ h: h, m: m }); }); });
    return out.sort(function (a, b) { return b.m.ts - a.m.ts; });
  }
  function sendInvite(handles, worldId, note) {
    var w = OASIS.worlds.get(worldId); if (!w) return;
    var party = handles.length > 1 ? H.rid(6) : '';
    handles.forEach(function (h) { sendMsg(h, { type: 'invite', world: w.id, wname: w.name, note: note || '', party: party, exp: Date.now() + INVITE_LIFE, istate: 'open' }); });
    chime('invite'); burst($('[data-act="invite"]') || $('[data-act="send-party"]') || $('.h-head'), ['🎮', '✨', '🎉', '⭐'], 18);
    toast('Invite sent', w.name + ' · ' + handles.map(function (h) { return '@' + h; }).join(', '), { btn: 'Launch ' + w.name, life: 8000, onClick: function () { launch(w); } });
  }
  function launch(w) {
    BR.openWorld(w).then(function (r) {
      if (r === 'blocked') toast('Pop-up blocked', 'Allow pop-ups for OASIS, or open ' + w.name + ' from the OASIS home screen.');
      else toast('Opening ' + w.name, r === 'oasis' ? 'in your OASIS window' : 'in a new window');
    });
  }
  function joinInvite(h, id) {
    var m = chat(h).find(function (x) { return x.id === id; }); if (!m) return;
    var w = OASIS.worlds.get(m.world); if (!w) return;
    if (inviteState(m) === 'expired') { toast('This invite has expired', 'Ask ' + nameOf(h) + ' for a new one.'); return; }
    setInviteState(h, id, 'accepted', true); launch(w);
  }
  function setInviteState(h, id, st, mine) {
    var m = chat(h).find(function (x) { return x.id === id; }); if (!m || m.type !== 'invite') return;
    if (st !== 'accepted' && st !== 'declined') return;
    m.istate = st; saveChats(); updateMsg(h, m);
    if (mine) { if (unread[h]) { unread[h] = 0; DB.set('unread', unread); } peers.send(h, { t: 'inv', id: id, state: st }); }
    else if (m.from === profile.handle) { toast(nameOf(h) + (st === 'accepted' ? ' is joining!' : ' can\'t play right now'), m.wname, { av: h, btn: st === 'accepted' ? 'Launch' : null, onClick: st === 'accepted' ? function () { launch(OASIS.worlds.get(m.world)); } : null }); if (st === 'accepted') chime('invite'); }
    render(); pushStatus();
  }

  /* ================================================================ screenshots */
  function shrink(dataUrl, max) {
    return new Promise(function (res, rej) {
      var im = new Image(); im.onload = function () {
        var s = Math.min(1, (max || 1600) / Math.max(im.width, im.height)), w = Math.round(im.width * s), h = Math.round(im.height * s);
        var c = doc.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0, w, h);
        var q = .85, out = c.toDataURL('image/jpeg', q); while (out.length > 900000 && q > .4) { q -= .1; out = c.toDataURL('image/jpeg', q); }
        res({ data: out, w: w, h: h });
      }; im.onerror = function () { rej(new Error('That picture could not be read.')); }; im.src = dataUrl;
    });
  }
  function fileToData(f) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsDataURL(f); }); }
  function grabScreen() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) return Promise.reject(new Error('Screen capture is not available in this browser.'));
    return navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }).then(function (s) {
      var v = doc.createElement('video'); v.muted = true; v.srcObject = s;
      return v.play().then(function () { return new Promise(function (r) { setTimeout(r, 350); }); }).then(function () {
        var c = doc.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0);
        s.getTracks().forEach(function (t) { t.stop(); }); return c.toDataURL('image/png');
      });
    });
  }
  function shotPreview(h, dataUrl) {
    shrink(dataUrl).then(function (r) {
      modal('<h3>Send screenshot</h3><p class="sub">to ' + esc(nameOf(h)) + '</p><img src="' + r.data + '" style="width:100%;border-radius:14px;display:block;margin-bottom:12px" alt="Screenshot preview"><input class="h-input" id="h-cap" maxlength="300" placeholder="Add a caption (optional)">' +
        '<div class="foot"><button class="h-btn" data-close>Cancel</button><button class="h-btn pri" id="h-sendshot">' + ic('send') + ' Send</button></div>', function (box, close) {
        $('#h-cap', box).focus();
        var go2 = function () { sendMsg(h, { type: 'img', data: r.data, w: r.w, h: r.h, text: $('#h-cap', box).value.trim() }); close(); };
        $('#h-sendshot', box).onclick = go2; $('#h-cap', box).onkeydown = function (e) { if (e.key === 'Enter') go2(); };
      });
    }).catch(function (e) { toast('Could not send', e.message); });
  }

  /* ================================================================ rendering */
  var app = $('#h-app');
  function go(view) { ui.view = view; if (view !== 'chats') ui.open = ui.view === 'chats' ? ui.open : ui.open; render(); }
  function openChat(h) { ui.view = 'chats'; ui.open = h; if (unread[h]) { unread[h] = 0; DB.set('unread', unread); } render(); pushStatus(); setTimeout(function () { var t = $('#h-text'); if (t) t.focus(); }, 30); }

  function render() {
    if (!profile) { renderWelcome(); return; }
    if (!$('.h-rail', app)) {
      app.innerHTML = '<nav class="h-panel h-rail" aria-label="Huddle"></nav><aside class="h-panel h-side"></aside><main class="h-panel h-main"></main>';
    }
    renderRail(); renderSide(); renderMain(); pushStatus(); swirlHome();
  }
  function renderRail() {
    var nU = 0; Object.keys(unread).forEach(function (h) { if (isFriend(h)) nU += unread[h] || 0; });
    var nI = openInvites().length, nR = Object.keys(friends).filter(function (h) { return friends[h].state === 'in'; }).length;
    function nav(v, icon, label, n) { return '<button class="h-nav' + (ui.view === v ? ' on' : '') + '" data-go="' + v + '" aria-label="' + label + '">' + ic(icon) + '<span class="lbl">' + label + '</span><span class="n' + (n ? ' on' : '') + '">' + (n || '') + '</span></button>'; }
    $('.h-rail', app).innerHTML = (EMBED ? '<button class="h-homebtn" data-act="os-home" title="Back to OASIS home (Esc)" aria-label="Back to OASIS home"><canvas class="h-mob"></canvas><span>Home</span></button>' : '') + '<div class="h-logo" title="Huddle">' + ic('logo') + '</div>' +
      nav('chats', 'chat', 'Chats', nU) + nav('invites', 'game', 'Game invites', nI) + nav('friends', 'friends', 'Friends', nR) + nav('settings', 'gear', 'Settings & themes', 0) +
      '<div class="sp"></div><button class="h-nav h-me" data-go="settings" aria-label="Your profile">' + av(profile.handle, 's') + '<span class="lbl">@' + esc(profile.handle) + '</span></button>';
  }
  function connChip() {
    var s = ui.conn, mode = prefs.mode === 'cloud' ? 'Online' : 'This PC';
    var txt = s === 'on' ? mode : s === 'busy' ? 'Connecting…' : s === 'taken' ? 'Name in use' : s === 'error' ? 'Offline' : 'Off';
    return '<button class="h-conn ' + (s === 'on' ? 'on' : s === 'busy' ? 'busy' : '') + '" data-go="settings" title="Connection: ' + esc(txt) + '"><i></i>' + esc(txt) + '</button>';
  }
  function renderConn() { var c = $('.h-conn', app); if (c) c.outerHTML = connChip(); var b = $('#h-connmsg'); if (b) b.innerHTML = connMsg(); }
  function connMsg() {
    if (ui.conn === 'taken') return '<span class="h-help bad">Someone is already online as @' + esc(profile.handle) + (prefs.mode === 'cloud' ? '. Usernames are first come, first served while online.' : ' in another Huddle window on this PC.') + '</span>';
    if (ui.conn === 'error') return '<span class="h-help bad">' + esc(String(ui.connErr || '').replace(/^error:/, '')) + '</span>';
    if (ui.conn === 'on') return '<span class="h-help good">Connected' + (prefs.mode === 'cloud' ? ' to the online Huddle network.' : ' on this computer.') + '</span>';
    return '<span class="h-help">Connecting…</span>';
  }

  function sideItems() {
    var q = (ui.q || '').toLowerCase();
    var list = Object.keys(friends).filter(function (h) { return isFriend(h) && (!q || h.indexOf(q) >= 0 || nameOf(h).toLowerCase().indexOf(q) >= 0); });
    function last(h) { var c = chats[h]; return c && c.length ? c[c.length - 1] : null; }
    list.sort(function (a, b) { var la = last(a), lb = last(b); return ((lb && lb.ts) || friends[b].since || 0) - ((la && la.ts) || friends[a].since || 0); });
    return list.map(function (h, i) {
      var l = last(h), pv = '';
      if (ui.typing[h] && Date.now() - ui.typing[h] < 3000) pv = 'typing…';
      else if (l) pv = (l.from === profile.handle ? 'You: ' : '') + (l.type === 'img' ? '📷 Screenshot' : l.type === 'invite' ? '🎮 Invite to ' + l.wname : l.type === 'call' ? (l.kind === 'video' ? 'Video call' : 'Voice call') : l.text || '');
      else pv = online(h) ? 'Online now' : 'Say hi!';
      return '<button class="h-item' + (ui.open === h && ui.view === 'chats' ? ' on' : '') + (unread[h] ? ' unread' : '') + '" style="--i:' + Math.min(i, 12) + '" data-chat="' + esc(h) + '">' + av(h, '', true) +
        '<span class="t"><span class="nm">' + esc(nameOf(h)) + ' <small>@' + esc(h) + '</small></span><span class="pv">' + esc(pv) + '</span></span>' +
        '<span class="meta">' + (l ? fmtTime(l.ts) : '') + (unread[h] ? '<span class="h-unread">' + unread[h] + '</span>' : '') + '</span></button>';
    }).join('');
  }
  function activeNow() {
    var on = Object.keys(friends).filter(function (h) { return isFriend(h) && online(h); });
    if (!on.length) return '';
    return '<div class="h-sec">Active now · ' + on.length + '</div><div class="h-stories">' + on.slice(0, 12).map(function (h) { return '<button class="h-story" data-chat="' + esc(h) + '" title="' + esc(nameOf(h)) + '"><span class="ring">' + av(h) + '</span><small>' + esc(nameOf(h)) + '</small></button>'; }).join('') + '</div>';
  }
  function swirlHome() { $$('canvas.h-mob').forEach(function (c) { if (c._m) return; if (global.OASISMobiusMini) c._m = global.OASISMobiusMini(c, { size: 34, still: prefs.calm }); }); }
  function renderSide() {
    var s = $('.h-side', app); if (!s) return;
    var focused = doc.activeElement && doc.activeElement.id === 'h-q';
    var items = sideItems();
    var reqs = Object.keys(friends).filter(function (h) { return friends[h].state === 'in'; }).length;
    s.innerHTML = '<div class="h-side-head"><h1 class="h-brand">Huddle</h1>' + connChip() + '</div>' +
      '<label class="h-search">' + ic('search') + '<input id="h-q" placeholder="Search friends" value="' + esc(ui.q || '') + '" aria-label="Search friends"></label>' +
      '<div class="h-list">' + activeNow() +
      (reqs ? '<button class="h-item" data-go="friends"><span class="h-av" style="--c:var(--accent)">' + reqs + '</span><span class="t"><span class="nm">Friend requests</span><span class="pv">' + reqs + ' waiting for you</span></span></button>' : '') +
      (items || '<div class="h-empty"><b>No friends yet</b>Add a friend by their Huddle username to start chatting and inviting them to games.<br><br><button class="h-btn pri" data-go="friends">' + ic('plus') + ' Add a friend</button></div>') +
      '</div>';
    if (focused) { var q = $('#h-q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  }

  function renderMain() {
    var main = $('.h-main', app); if (!main) return;
    if (ui.view === 'chats' && ui.open && isFriend(ui.open)) return renderChat(main);
    if (ui.view === 'invites') return renderInvites(main);
    if (ui.view === 'friends') return renderFriends(main);
    if (ui.view === 'settings') return renderSettings(main);
    renderHome(main);
  }
  function callOverlay() { return '<div id="h-callslot"></div>'; }

  function renderHome(main) {
    var inv = openInvites();
    var nOn = Object.keys(friends).filter(function (h) { return isFriend(h) && online(h); }).length;
    main.innerHTML = callOverlay() + '<div class="h-page"><div class="h-hero"><div class="h-orb"><i></i><i></i><i></i>' + av(profile.handle, 'xl') + '</div>' +
      '<h2 class="h-grad">Hi, ' + esc(profile.name) + '</h2><div class="h-stats"><span><b>' + Object.keys(friends).filter(isFriend).length + '</b> friends</span><span><b>' + nOn + '</b> online</span><span><b>' + inv.length + '</b> invites</span></div><p>You are <b>@' + esc(profile.handle) + '</b>. Pick a friend to chat, call, or invite them into an OASIS world.</p>' +
      '<div class="ctas"><button class="h-btn pri lg" data-act="invite-any">' + ic('game') + ' Invite friends to play</button><button class="h-btn lg" data-go="friends">' + ic('plus') + ' Add a friend</button></div>' +
      (inv.length ? '<p style="margin-top:22px"><b>' + inv.length + ' game invite' + (inv.length > 1 ? 's' : '') + ' waiting</b> · <a href="#" data-go="invites" style="color:var(--accent)">see them</a></p>' : '') +
      (prefs.mode === 'local' ? '<div class="h-steps"><div><b class="n">1</b><span>Huddle is set to <b>This PC</b> (testing). To try it, <a href="#" data-act="demo" style="color:var(--accent)">open a test friend in a new tab</a>, give it another username, and add each other.</span></div><div><b class="n">2</b><span>To talk to friends on other computers, switch to <a href="#" data-mode="cloud" style="color:var(--accent);font-weight:600">Online</a> (one click).</span></div></div>' : '') +
      '</div></div>';
    paintCall();
  }

  function verifyTag(h) {
    var v = ui.verify[h];
    if (!online(h)) return '';
    if (v === 'verified') return '<span class="h-tag ok" title="Their identity key matches the one you saw first">' + ic('shield') + ' verified</span>';
    if (v === 'changed') return '<span class="h-tag warn">' + ic('warn') + ' new key</span>';
    return '';
  }
  function renderChat(main) {
    var h = ui.open, f = friends[h];
    var st = online(h) ? 'Online' : (f.seen ? 'Last seen ' + fmtDay(f.seen).toLowerCase() + ' at ' + fmtTime(f.seen) : 'Offline');
    main.innerHTML = callOverlay() + '<div id="h-callbar"></div><header class="h-head">' +
      '<button class="h-btn icon ghost h-back-btn" data-act="back" aria-label="Back" style="display:none">' + ic('back') + '</button>' + av(h, '', true) +
      '<div class="t"><div class="nm">' + esc(f.name) + ' ' + verifyTag(h) + '</div><div class="st">@' + esc(h) + ' · ' + esc(st) + '</div></div>' +
      '<div class="acts"><button class="h-btn h-invite-btn pri" data-act="invite" title="Invite to a game">' + ic('game') + ' <span>Invite to play</span></button>' +
      '<button class="h-btn icon" data-act="voice" title="Voice call" aria-label="Voice call">' + ic('phone') + '</button>' +
      '<button class="h-btn icon" data-act="video" title="Video call" aria-label="Video call">' + ic('video') + '</button>' +
      '<button class="h-btn icon ghost" data-act="more" title="More" aria-label="More options">' + ic('more') + '</button></div></header>' +
      (ui.mismatch[h] ? '<div class="h-card" style="margin:12px 16px 0;border-color:var(--warn)"><b style="color:var(--warn)">' + ic('warn') + ' This might not be ' + esc(f.name) + '.</b><p class="h-help" style="margin:6px 0 10px">The person online as @' + esc(h) + ' has a different identity key from before. That happens if they reset Huddle or use a new computer, but it can also mean someone else took their name. Messages from them are paused. Check with them in person or by voice first.</p><button class="h-btn sm" data-act="trust">I checked, trust the new key</button> <button class="h-btn sm bad" data-act="block">Block</button></div>' : '') +
      '<div class="h-msgs" id="h-msgs" role="log" aria-label="Messages"></div><div class="h-typing" id="h-typing"></div>' +
      '<div class="h-pending" id="h-pending"></div>' +
      '<div class="h-compose"><button class="h-btn icon ghost" data-act="shot" title="Share a screenshot" aria-label="Share a screenshot">' + ic('camera') + '</button>' +
      '<div class="box"><button class="h-btn icon sm ghost" data-act="emoji" title="Emoji" aria-label="Emoji">' + ic('smile') + '</button><textarea id="h-text" rows="1" maxlength="4000" placeholder="Message ' + esc(f.name) + '" aria-label="Message"></textarea>' +
      '<button class="h-btn icon sm pri" data-act="send" aria-label="Send">' + ic('send') + '</button></div>' +
      '<input type="file" id="h-file" accept="image/*" hidden></div>';
    renderMsgs(); renderTyping(); paintCall();
  }
  function renderMsgs() {
    var box = $('#h-msgs'); if (!box) return;
    box.innerHTML = ''; ui.lastDay = ''; ui.lastFrom = '';
    chat(ui.open).forEach(function (m) { appendMsg(m, true); });
    box.style.scrollBehavior = 'auto'; box.scrollTop = box.scrollHeight; box.style.scrollBehavior = '';
    renderPending();
  }
  function renderPending() {
    var p = $('#h-pending'); if (!p || !ui.open) return;
    var n = chat(ui.open).filter(function (m) { return m.status === 'waiting'; }).length;
    p.textContent = n && !online(ui.open) ? n + ' message' + (n > 1 ? 's' : '') + ' will be delivered when ' + nameOf(ui.open) + ' is online with Huddle open.' : '';
  }
  function tickIcon(m) { return m.from !== profile.handle ? '' : m.status === 'delivered' ? ic('check2') : m.status === 'sent' ? ic('check') : ic('clock'); }
  function msgHtml(m) {
    if (m.type === 'sys') return '<div class="h-sys" data-id="' + m.id + '">' + esc(m.text) + '</div>';
    if (m.type === 'call') return '<div class="h-sys" data-id="' + m.id + '">' + (m.kind === 'video' ? '📹 ' : '📞 ') + esc(m.text) + ' · ' + fmtTime(m.ts) + '</div>';
    var mine = m.from === profile.handle, inner;
    if (m.type === 'text') inner = '<div class="h-bub">' + linkify(esc(m.text)) + '</div>';
    else if (m.type === 'img') inner = '<div class="h-bub pic"><img data-img="' + m.id + '" alt="Screenshot" style="aspect-ratio:' + (m.w || 16) + '/' + (m.h || 9) + ';width:' + Math.min(340, m.w || 340) + 'px">' + (m.text ? '<div style="padding:6px 8px 2px">' + esc(m.text) + '</div>' : '') + '</div>';
    else if (m.type === 'invite') inner = inviteCard(m, mine);
    return '<div class="h-row' + (mine ? ' me' : '') + '" data-id="' + m.id + '"><div class="h-stack">' + inner + reactsHtml(m) + '</div><span class="tm">' + fmtTime(m.ts) + tickIcon(m) + '</span>' +
      '<div class="h-qr" role="toolbar" aria-label="React">' + QUICK.map(function (e) { return '<button data-react="' + e + '" aria-label="React ' + e + '">' + e + '</button>'; }).join('') + '</div></div>';
  }
  function inviteCard(m, mine) {
    var w = OASIS.worlds.get(m.world) || { name: m.wname, palette: ['#223', '#446'], genre: '' };
    var st = inviteState(m), who = mine ? nameOf(ui.open) : nameOf(m.from);
    var acts = '';
    if (!mine && st === 'open') acts = '<div class="acts"><button class="h-btn pri" data-join="' + m.id + '">' + ic('play') + ' Join</button><button class="h-btn" data-decline="' + m.id + '">Not now</button></div>';
    else if (mine && st === 'open') acts = '<div class="acts"><button class="h-btn" data-launch="' + esc(m.world) + '">' + ic('play') + ' Launch ' + esc(w.name) + '</button></div><div class="state">' + ic('clock') + ' Waiting for ' + esc(who) + '</div>';
    else if (st === 'accepted') acts = (mine ? '<div class="acts"><button class="h-btn pri" data-launch="' + esc(m.world) + '">' + ic('play') + ' Launch ' + esc(w.name) + '</button></div>' : '<div class="acts"><button class="h-btn" data-launch="' + esc(m.world) + '">' + ic('play') + ' Open again</button></div>') + '<div class="state ok">' + ic('check') + (mine ? ' ' + esc(who) + ' is joining' : ' You joined') + '</div>';
    else if (st === 'declined') acts = '<div class="state">' + (mine ? esc(who) + ' can\'t play right now' : 'You said not now') + '</div>';
    else acts = '<div class="state">' + ic('clock') + ' Invite expired</div>';
    return '<div class="h-inv"><div class="art"><img src="' + worldArt(w) + '" alt="" style="width:100%;height:100%;object-fit:cover;display:block"><span class="lbl">' + (mine ? 'You invited' : 'Game invite') + (m.party ? ' · party' : '') + '</span></div>' +
      '<div class="bd"><div class="wn">' + esc(w.name) + '</div><div class="gn">' + esc(w.genre || '') + '</div>' + (m.note ? '<p class="note">“' + esc(m.note) + '”</p>' : '') + acts + '</div></div>';
  }
  var QUICK = ['❤️', '😂', '🔥', '👍', '🎮', '😮'];
  function reactsHtml(m) {
    var r = m.re || {}, keys = Object.keys(r).filter(function (e) { return r[e] && r[e].length; });
    if (!keys.length) return '';
    return '<div class="h-reacts">' + keys.map(function (e) { var mine = r[e].indexOf(profile.handle) >= 0; return '<button class="h-react' + (mine ? ' mine' : '') + '" data-react="' + e + '" title="' + esc(r[e].map(function (h) { return h === profile.handle ? 'You' : nameOf(h); }).join(', ')) + '">' + e + (r[e].length > 1 ? '<small>' + r[e].length + '</small>' : '') + '</button>'; }).join('') + '</div>';
  }
  function react(h, id, e, by, on) {
    var m = chat(h).find(function (x) { return x.id === id; }); if (!m || QUICK.indexOf(e) < 0) return;
    m.re = m.re || {}; var l = m.re[e] = m.re[e] || [], i = l.indexOf(by);
    if (on == null) on = i < 0;
    if (on && i < 0) l.push(by); if (!on && i >= 0) l.splice(i, 1);
    saveChats(); updateMsg(h, m);
    if (by === profile.handle) peers.send(h, { t: 'react', id: id, e: e, on: on });
    if (on) { var el = $('#h-msgs [data-id="' + id + '"] .h-stack'); if (el) burst(el, [e, e, '✨'], 7); }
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
  function linkify(s) { return s; }   // links stay plain text on purpose (no surprise clicks)
  function appendMsg(m, bulk) {
    var box = $('#h-msgs'); if (!box) return;
    var day = fmtDay(m.ts);
    if (day !== ui.lastDay) { box.insertAdjacentHTML('beforeend', '<div class="h-day">' + day + '</div>'); ui.lastDay = day; ui.lastFrom = ''; }
    var nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
    box.insertAdjacentHTML('beforeend', msgHtml(m));
    var el = box.lastElementChild;
    if (el.classList.contains('h-row') && ui.lastFrom !== m.from) el.classList.add('gap');
    if (!bulk) { el.classList.add('new'); if (m.type === 'invite') setTimeout(function () { burst($('.h-inv', el), ['🎮', '✨', '⭐', '🎉'], 16); }, 250); }
    ui.lastFrom = m.type === 'sys' || m.type === 'call' ? '' : m.from;
    if (m.type === 'img') loadImg(el);
    if (!bulk && (nearBottom || m.from === profile.handle)) box.scrollTop = box.scrollHeight;
    if (!bulk) renderPending();
  }
  function updateMsg(h, m) {
    if (ui.open !== h) { renderSide(); return; }
    var el = $('#h-msgs [data-id="' + m.id + '"]'); if (!el) return;
    var tmp = doc.createElement('div'); tmp.innerHTML = msgHtml(m); var n = tmp.firstChild;
    if (el.classList.contains('gap')) n.classList.add('gap');
    el.replaceWith(n); if (m.type === 'img') loadImg(n);
    renderPending();
  }
  function loadImg(el) { var im = $('img[data-img]', el); if (im) IMG.get(im.dataset.img).then(function (d) { if (d) im.src = d; else im.alt = 'Picture not saved on this computer'; }); }
  function renderTyping() {
    var t = $('#h-typing'); if (!t || !ui.open) return;
    var on = ui.typing[ui.open] && Date.now() - ui.typing[ui.open] < 3000;
    t.innerHTML = on ? '<span class="h-dots"><i></i><i></i><i></i></span>' + esc(nameOf(ui.open)) + ' is typing' : '';
  }

  function renderInvites(main) {
    var inv = openInvites(), sent = [];
    Object.keys(chats).forEach(function (h) { if (!isFriend(h)) return; chats[h].forEach(function (m) { if (m.type === 'invite' && m.from === profile.handle && Date.now() - m.ts < 6 * 3600e3) sent.push({ h: h, m: m }); }); });
    sent.sort(function (a, b) { return b.m.ts - a.m.ts; });
    var worlds = worldsForInvite();
    main.innerHTML = callOverlay() + '<div class="h-page"><h2>Game invites</h2><p class="lead">Pick a world and the friends you want to play with. They get an invite card with a Join button that opens the same world for them.</p>' +
      '<div class="h-card"><h3>Start a party</h3><div class="h-worlds" style="margin-bottom:14px">' + worlds.map(function (w, i) { return '<button class="h-world' + (i === 0 ? ' on' : '') + '" data-pickworld="' + w.id + '"><img src="' + worldArt(w) + '" alt="" style="width:100%;height:86px;object-fit:cover;display:block"><b>' + esc(w.name) + '</b><small>' + esc(w.genre || '') + '</small></button>'; }).join('') + '</div>' +
      friendPicker() + '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><input class="h-input" id="h-inv-note" maxlength="200" placeholder="Add a note, like “meet at the docks”" style="flex:1;min-width:200px"><button class="h-btn pri lg" data-act="send-party">' + ic('send') + ' Send invites</button></div></div>' +
      '<div class="h-sec">Invites for you</div>' + (inv.length ? '<div class="h-grid" style="grid-template-columns:repeat(auto-fill,minmax(320px,1fr))">' + inv.map(function (x) { return '<div data-ih="' + esc(x.h) + '"><div class="h-item" style="pointer-events:none;padding:4px 2px 8px">' + av(x.h, 's', true) + '<span class="t"><span class="nm">' + esc(nameOf(x.h)) + '</span><span class="pv">' + fmtTime(x.m.ts) + '</span></span></div>' + inviteCard(x.m, false) + '</div>'; }).join('') + '</div>' : '<div class="h-empty">No invites right now. Invites last 30 minutes.</div>') +
      '<div class="h-sec">Sent in the last few hours</div>' + (sent.length ? sent.map(function (x) { var st = inviteState(x.m); return '<div class="h-item" style="cursor:default">' + av(x.h, 's', true) + '<span class="t"><span class="nm">' + esc(nameOf(x.h)) + ' <small>' + esc(x.m.wname) + '</small></span><span class="pv">' + (st === 'accepted' ? 'Joining' : st === 'declined' ? 'Not now' : st === 'expired' ? 'Expired' : 'Waiting') + ' · ' + fmtTime(x.m.ts) + '</span></span></div>'; }).join('') : '<div class="h-empty">Nothing sent yet.</div>') +
      '</div>';
    paintCall();
  }
  function friendPicker(pre) {
    var fl = Object.keys(friends).filter(isFriend);
    if (!fl.length) return '<p class="h-help">Add friends first, then you can invite them here.</p>';
    fl.sort(function (a, b) { return (online(b) ? 1 : 0) - (online(a) ? 1 : 0); });
    return '<div class="h-field" style="margin:0"><span>Who to invite</span><div class="h-pick">' + fl.map(function (h) { return '<button class="h-chip' + (pre === h ? ' on' : '') + '" data-pickfriend="' + esc(h) + '">' + av(h, '', true) + esc(nameOf(h)) + '</button>'; }).join('') + '</div></div>';
  }

  function renderFriends(main) {
    var reqIn = Object.keys(friends).filter(function (h) { return friends[h].state === 'in'; });
    var reqOut = Object.keys(friends).filter(function (h) { return friends[h].state === 'out'; });
    var fl = Object.keys(friends).filter(isFriend).sort(function (a, b) { return (online(b) ? 1 : 0) - (online(a) ? 1 : 0) || a.localeCompare(b); });
    main.innerHTML = callOverlay() + '<div class="h-page"><h2>Friends</h2><p class="lead">Only friends can message you, call you or send you game invites. Your username is <b>@' + esc(profile.handle) + '</b>. Share it with people you know.</p>' +
      '<div class="h-card"><h3>Add a friend</h3><div style="display:flex;gap:8px;flex-wrap:wrap"><label class="h-at" style="flex:1;min-width:200px"><input class="h-input at" id="h-add" maxlength="17" placeholder="their_username" autocomplete="off" spellcheck="false" aria-label="Friend\'s username"></label><button class="h-btn pri lg" data-act="add">' + ic('plus') + ' Send request</button></div><div id="h-add-msg" class="h-help" style="margin-top:8px">They need to be online in Huddle to get the request. If they are not, it is sent again each time you both open Huddle.</div></div>' +
      (reqIn.length ? '<div class="h-sec">Requests for you</div>' + reqIn.map(function (h) { return '<div class="h-item" style="cursor:default">' + av(h) + '<span class="t"><span class="nm">' + esc(nameOf(h)) + ' <small>@' + esc(h) + '</small></span><span class="pv">wants to be friends</span></span><button class="h-btn sm pri" data-accept="' + esc(h) + '">Accept</button><button class="h-btn sm" data-ignore="' + esc(h) + '">Ignore</button><button class="h-btn sm ghost" data-blockh="' + esc(h) + '" title="Block">' + ic('block') + '</button></div>'; }).join('') : '') +
      (reqOut.length ? '<div class="h-sec">Waiting for them to accept</div>' + reqOut.map(function (h) { return '<div class="h-item" style="cursor:default">' + av(h) + '<span class="t"><span class="nm">@' + esc(h) + '</span><span class="pv">request sent ' + fmtDay(friends[h].since).toLowerCase() + '</span></span><button class="h-btn sm" data-cancelreq="' + esc(h) + '">Cancel</button></div>'; }).join('') : '') +
      '<div class="h-sec">Your friends · ' + fl.length + '</div>' + (fl.length ? fl.map(function (h) { return '<div class="h-item" style="cursor:default">' + av(h, '', true) + '<span class="t"><span class="nm">' + esc(nameOf(h)) + ' <small>@' + esc(h) + '</small></span><span class="pv">' + (online(h) ? 'Online' : 'Offline') + '</span></span><button class="h-btn sm pri" data-invitefriend="' + esc(h) + '">' + ic('game') + ' Invite</button><button class="h-btn sm" data-chat="' + esc(h) + '">' + ic('chat') + '</button><button class="h-btn sm ghost" data-unfriend="' + esc(h) + '" title="Remove friend">' + ic('x') + '</button></div>'; }).join('') : '<div class="h-empty">No friends yet.</div>') +
      '</div>';
    paintCall();
    var inp = $('#h-add'); if (inp) inp.onkeydown = function (e) { if (e.key === 'Enter') doAdd(); };
  }
  function doAdd() {
    var v = $('#h-add').value, r = addFriend(v), msg = $('#h-add-msg');
    if (r) { msg.className = 'h-help bad'; msg.textContent = r; return; }
    msg.className = 'h-help good'; msg.textContent = 'Request sent to @' + v.replace(/^@/, '').toLowerCase() + '.';
  }

  function themePicker() {
    return '<div class="h-themes">' + H.scenes.order.map(function (id) { var s = H.scenes.info[id]; return '<button class="h-theme' + (prefs.theme === id ? ' on' : '') + '" data-theme-pick="' + id + '" title="' + esc(s.note) + '"><canvas data-thumb="' + id + '"></canvas><span>' + esc(s.name) + (prefs.theme === id ? ic('check') : '') + '</span></button>'; }).join('') + '</div>';
  }
  function paintThumbs(root) { $$('canvas[data-thumb]', root).forEach(function (c) { H.scenes.thumb(c, c.dataset.thumb); }); }
  function sw(key, label, sub) { return '<div class="h-toggle"><div class="t">' + label + (sub ? '<small>' + sub + '</small>' : '') + '</div><button class="h-switch' + (prefs[key] ? ' on' : '') + '" role="switch" aria-checked="' + !!prefs[key] + '" data-pref="' + key + '" aria-label="' + esc(label) + '"></button></div>'; }
  function renderSettings(main) {
    var bl = Object.keys(blocked);
    main.innerHTML = callOverlay() + '<div class="h-page"><h2>Settings & themes</h2><p class="lead">Make Huddle yours. Every theme keeps messages and buttons on calm, solid panels so they stay easy to read.</p>' +
      '<div class="h-card"><h3>Theme</h3>' + themePicker() + '</div>' +
      '<div class="h-card"><h3>Comfort</h3>' + sw('calm', 'Calm mode', 'Stops the moving rain, snow, leaves and stars') + sw('bigText', 'Larger text') + sw('sounds', 'Sounds', 'Message chimes, invite fanfare and ringtones') + sw('notify', 'Desktop notifications', 'When Huddle is in the background') + '</div>' +
      '<div class="h-card"><h3>Profile</h3><div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">' + av(profile.handle, 'l') + '<div style="flex:1;min-width:220px"><label class="h-field"><span>Display name</span><input class="h-input" id="h-name" maxlength="20" value="' + esc(profile.name) + '"></label><div class="h-pick" id="h-hues">' + HUES.map(function (c, i) { return '<button class="h-av s" style="--c:' + c + ';' + (i === profile.hue ? 'box-shadow:0 0 0 3px var(--surface),0 0 0 5px var(--accent)' : '') + '" data-hue="' + i + '" aria-label="Colour ' + (i + 1) + '"></button>'; }).join('') + '</div></div></div><p class="h-help" style="margin-top:12px">Username <b>@' + esc(profile.handle) + '</b> · it can\'t be changed, because your friends know you by it.' + (demo ? ' (Test profile for this tab only.)' : '') + '</p></div>' +
      '<div class="h-card"><h3>Voice & video</h3><div class="h-grid" style="grid-template-columns:repeat(auto-fill,minmax(230px,1fr))"><label class="h-field"><span>Microphone</span><select class="h-input" id="h-dev-mic"><option value="">Default</option></select></label><label class="h-field"><span>Camera</span><select class="h-input" id="h-dev-cam"><option value="">Default</option></select></label><label class="h-field"><span>Speaker</span><select class="h-input" id="h-dev-spk"><option value="">Default</option></select></label></div>' +
      '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button class="h-btn" data-act="mictest">' + ic('mic') + ' <span>Test microphone</span></button><div class="h-meter" style="flex:1;min-width:120px"><i id="h-mtr"></i></div></div>' + sw('noise', 'Noise suppression', 'Filters keyboard and fan noise while you play') + '</div>' +
      '<div class="h-card"><h3>Connection</h3><div class="h-seg" role="radiogroup"><button class="' + (prefs.mode === 'local' ? 'on' : '') + '" data-mode="local">' + ic('pc') + ' This PC (test)</button><button class="' + (prefs.mode === 'cloud' ? 'on' : '') + '" data-mode="cloud">' + ic('globe') + ' Online</button></div><div id="h-connmsg" style="margin-top:10px">' + connMsg() + '</div>' +
      '<p class="h-help" style="margin-top:10px">' + (prefs.mode === 'cloud'
        ? 'Online uses a free public PeerJS signalling server only to introduce two computers. Messages, pictures, voice and video then go directly between you, encrypted by the browser. The server sees usernames that connect and the network addresses needed to link you; your friends\' computers see your IP address, as in any peer-to-peer call. Usernames are claimed while you are online.'
        : 'This PC links Huddle windows on this computer only. Use it to try everything with two tabs. Nothing leaves the computer.') + '</p>' +
      '<details style="margin-top:6px"><summary class="h-help" style="cursor:pointer">Advanced: signalling server</summary><div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><input class="h-input" id="h-server" placeholder="' + esc(H.DEFAULT_SERVER) + '" value="' + esc(prefs.server) + '" style="flex:1;min-width:240px"><button class="h-btn" data-act="server">Save</button></div><p class="h-help">Any PeerJS-compatible server works, including your own free self-hosted PeerServer.</p></details></div>' +
      '<div class="h-card"><h3>Safety</h3><div class="h-toggle"><div class="t">Friend requests<small>Who can send you a friend request</small></div><div class="h-seg"><button class="' + (prefs.requests === 'everyone' ? 'on' : '') + '" data-req="everyone">Everyone</button><button class="' + (prefs.requests === 'nobody' ? 'on' : '') + '" data-req="nobody">Nobody</button></div></div>' +
      '<p class="h-help">Only friends can message, call or invite you. Blocking someone removes them and ignores everything they send. Reports are kept on this computer for now; OASIS has no moderation team server yet.</p>' +
      (bl.length ? '<div class="h-sec">Blocked</div>' + bl.map(function (h) { return '<div class="h-item" style="cursor:default"><span class="h-av s" style="--c:#888">' + esc(h.charAt(0).toUpperCase()) + '</span><span class="t"><span class="nm">@' + esc(h) + '</span><span class="pv">' + (blocked[h].reported ? 'Reported: ' + esc(blocked[h].reason) : 'Blocked') + '</span></span><button class="h-btn sm" data-unblock="' + esc(h) + '">Unblock</button></div>'; }).join('') : '') + '</div>' +
      '<div class="h-card"><h3>Data</h3><p class="h-help">Chats and pictures are saved only in this browser on this computer.</p><button class="h-btn" data-act="clear">Clear all chats</button> <button class="h-btn bad" data-act="reset">Reset Huddle</button></div>' +
      '</div>';
    paintThumbs(main); fillDevices(); paintCall();
  }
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
  H.meter.on('level', function (id, l) { var c = H.call.current(); if (c && (id === 'me' || id === 'them')) { var h = id === 'me' ? profile.handle : c.peer; $$('.h-call [data-av="' + h + '"]').forEach(function (a) { a.style.setProperty('--lvl', l.toFixed(2)); }); } if (id === 'test') { var m = $('#h-mtr'); if (m) m.style.width = Math.round(l * 100) + '%'; } });

  /* ---------------------------------------------------------------- welcome / create username */
  function renderWelcome() {
    var acc = OASIS.account && !demo ? OASIS.account.current() : null;
    var sug = acc && !acc.guest ? acc.handle : (demo ? 'testfriend' : '');
    var nm = acc && !acc.guest ? acc.name : '';
    var hue = acc && !acc.guest ? acc.hue : Math.floor(Math.random() * HUES.length);
    app.innerHTML = '<main class="h-panel h-main" style="grid-column:1/-1"><div class="h-page">' + (EMBED ? '<button class="h-homebtn" data-act="os-home" style="position:absolute;left:18px;top:18px" aria-label="Back to OASIS home"><canvas class="h-mob"></canvas><span>Home</span></button>' : '') + '<div style="max-width:760px;margin:0 auto">' +
      '<div style="display:flex;align-items:center;gap:14px;margin-bottom:6px"><div class="h-logo" style="margin:0">' + ic('logo') + '</div><h2 class="h-brand" style="font-size:34px">Huddle</h2></div>' +
      '<p class="lead">Chat with friends, send game invites, share screenshots and talk with voice or video while you play OASIS.' + (demo ? ' <b>This tab is a test friend:</b> pick a different username from your main Huddle.' : '') + '</p>' +
      '<div class="h-card"><h3>Create your Huddle username</h3>' +
      '<label class="h-field"><span>Username</span><span class="h-at"><input class="h-input at" id="w-handle" maxlength="16" value="' + esc(sug) + '" placeholder="pick_a_name" autocomplete="off" spellcheck="false"></span><span class="h-help" id="w-hmsg">3 to 16 lowercase letters, numbers or _. Friends add you with it.</span></label>' +
      '<label class="h-field"><span>Display name</span><input class="h-input" id="w-name" maxlength="20" value="' + esc(nm) + '" placeholder="How friends see you"></label>' +
      '<div class="h-field"><span>Colour</span><div class="h-pick" id="w-hues">' + HUES.map(function (c, i) { return '<button class="h-av s" style="--c:' + c + ';' + (i === hue ? 'box-shadow:0 0 0 3px var(--surface),0 0 0 5px var(--accent)' : '') + '" data-whue="' + i + '" aria-label="Colour ' + (i + 1) + '"></button>'; }).join('') + '</div></div>' +
      '<div class="h-field"><span>Connection</span><div class="h-seg"><button class="' + (prefs.mode === 'local' ? 'on' : '') + '" data-wmode="local">' + ic('pc') + ' This PC (test)</button><button class="' + (prefs.mode === 'cloud' ? 'on' : '') + '" data-wmode="cloud">' + ic('globe') + ' Online</button></div><span class="h-help" id="w-mmsg"></span></div>' +
      '<div id="w-err" class="h-help bad" style="min-height:20px"></div><button class="h-btn pri lg" id="w-go">Create username</button></div>' +
      '<div class="h-card"><h3>Pick a theme</h3>' + themePicker() + '</div>' +
      '</div></div></main>';
    paintThumbs(app); swirlHome();
    var st = { hue: hue };
    function mmsg() { $('#w-mmsg').textContent = prefs.mode === 'cloud' ? 'Online: talk to friends on any computer. A free public server introduces you; chats and calls then go directly between you.' : 'This PC: try Huddle with two windows on this computer. You can switch to Online any time in Settings.'; }
    mmsg();
    var hi = $('#w-handle');
    hi.oninput = function () { var v = hi.value.toLowerCase().replace(/[^a-z0-9_]/g, ''); if (v !== hi.value) hi.value = v; var ok = /^[a-z0-9_]{3,16}$/.test(v); $('#w-hmsg').className = 'h-help' + (v && !ok ? ' bad' : ''); $('#w-hmsg').textContent = v && !ok ? 'Use 3 to 16 lowercase letters, numbers or _' : '3 to 16 lowercase letters, numbers or _. Friends add you with it.'; };
    app.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.whue != null) { st.hue = +b.dataset.whue; $$('[data-whue]').forEach(function (x) { x.style.boxShadow = +x.dataset.whue === st.hue ? '0 0 0 3px var(--surface),0 0 0 5px var(--accent)' : ''; }); }
      if (b.dataset.wmode) { prefs.mode = b.dataset.wmode; DB.set('prefs', prefs); $$('[data-wmode]').forEach(function (x) { x.classList.toggle('on', x === b); }); mmsg(); }
      if (b.dataset.themePick) { H.prefs.set('theme', b.dataset.themePick); $$('.h-theme').forEach(function (x) { x.classList.toggle('on', x === b); }); }
      if (b.id === 'w-go') create();
      if (b.dataset.act === 'os-home') toOS('home');
    };
    hi.onkeydown = $('#w-name').onkeydown = function (e) { if (e.key === 'Enter') create(); };
    function create() {
      var handle = hi.value.trim(), name = $('#w-name').value.trim() || handle, err = $('#w-err'), btn = $('#w-go');
      if (!/^[a-z0-9_]{3,16}$/.test(handle)) { err.textContent = 'Usernames are 3 to 16 lowercase letters, numbers or _'; hi.focus(); return; }
      btn.disabled = true; btn.textContent = prefs.mode === 'cloud' ? 'Checking the name online…' : 'Checking…';
      profile = { handle: handle, name: name.slice(0, 20), hue: st.hue, created: Date.now() };
      startLink().then(function (r) {
        if (r === 'ok') { DB.set('profile', profile); ensureKeys(); app.onclick = null; app.innerHTML = ''; render(); toast('Welcome to Huddle', 'You are @' + handle); return; }
        var p = profile; profile = null; if (link) { link.stop(); link = null; }
        btn.disabled = false; btn.textContent = 'Create username';
        err.textContent = r === 'taken' ? '@' + p.handle + ' is taken right now. Try another.' : String(r).replace(/^error:/, '');
      });
    }
  }

  /* ---------------------------------------------------------------- modal helper */
  function modal(html, after, wide) {
    var m = doc.createElement('div'); m.className = 'h-modal'; m.innerHTML = '<div class="box' + (wide ? ' wide' : '') + '" role="dialog" aria-modal="true">' + html + '</div>';
    doc.body.appendChild(m);
    var close = function () { m.remove(); doc.removeEventListener('keydown', esc2); };
    var esc2 = function (e) { if (e.key === 'Escape') close(); };
    doc.addEventListener('keydown', esc2);
    m.addEventListener('mousedown', function (e) { if (e.target === m) close(); });
    $$('[data-close]', m).forEach(function (b) { b.onclick = close; });
    if (after) after($('.box', m), close);
    return close;
  }
  function inviteModal(pre) {
    var worlds = worldsForInvite();
    if (!Object.keys(friends).filter(isFriend).length) { go('friends'); toast('Add a friend first', 'Then you can invite them to play.'); return; }
    modal('<h3>' + ic('game') + ' Invite to play</h3><p class="sub">Choose a world. Your friends get a card with a Join button.</p><div class="h-worlds">' +
      worlds.map(function (w, i) { return '<button class="h-world' + (i === 0 ? ' on' : '') + '" data-mw="' + w.id + '"><img src="' + worldArt(w) + '" alt="" style="width:100%;height:86px;object-fit:cover;display:block"><b>' + esc(w.name) + '</b><small>' + esc(w.genre || '') + '</small></button>'; }).join('') + '</div>' +
      '<div style="margin-top:14px">' + friendPicker(pre) + '</div><input class="h-input" id="h-mnote" maxlength="200" placeholder="Add a note (optional)" style="margin-top:12px">' +
      '<div class="foot"><button class="h-btn" data-close>Cancel</button><button class="h-btn pri lg" id="h-msend">' + ic('send') + ' Send invite</button></div>', function (box, close) {
      var sel = { w: worlds[0] && worlds[0].id, f: pre ? [pre] : [] };
      box.onclick = function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.dataset.mw) { sel.w = b.dataset.mw; $$('[data-mw]', box).forEach(function (x) { x.classList.toggle('on', x === b); }); }
        if (b.dataset.pickfriend) { var h = b.dataset.pickfriend, i = sel.f.indexOf(h); if (i < 0) sel.f.push(h); else sel.f.splice(i, 1); b.classList.toggle('on', i < 0); }
        if (b.id === 'h-msend') { if (!sel.f.length) { toast('Pick at least one friend', ''); return; } sendInvite(sel.f, sel.w, $('#h-mnote', box).value.trim()); close(); if (sel.f.length === 1) openChat(sel.f[0]); }
      };
    }, true);
  }
  function shotMenu(h) {
    modal('<h3>' + ic('camera') + ' Share a screenshot</h3><p class="sub">Send a picture to ' + esc(nameOf(h)) + '. You see it before it is sent.</p><div class="h-grid" style="grid-template-columns:1fr">' +
      '<button class="h-btn lg" data-s="oasis" style="justify-content:flex-start">' + ic('game') + ' Capture my OASIS game window</button>' +
      '<button class="h-btn lg" data-s="screen" style="justify-content:flex-start">' + ic('screen') + ' Capture a screen or window…</button>' +
      '<button class="h-btn lg" data-s="file" style="justify-content:flex-start">' + ic('image') + ' Choose a picture file…</button></div><p class="h-help" style="margin-top:12px">Tip: you can also paste a picture (Ctrl+V) or drop one into the chat.</p><div class="foot"><button class="h-btn" data-close>Cancel</button></div>', function (box, close) {
      box.onclick = function (e) {
        var b = e.target.closest('[data-s]'); if (!b) return; var s = b.dataset.s; close();
        if (s === 'file') { var f = $('#h-file'); f.value = ''; f.click(); return; }
        if (s === 'oasis') BR.capture().then(function (d) { if (d) shotPreview(h, d); else toast('No OASIS window found', 'Open OASIS (or a world) from OASIS.html, then try again. Or use “Capture a screen”.'); });
        if (s === 'screen') grabScreen().then(function (d) { shotPreview(h, d); }).catch(function (er) { if (er && er.name !== 'NotAllowedError') toast('Screen capture', er.message); });
      };
    });
  }
  function moreMenu(h) {
    modal('<h3>' + esc(nameOf(h)) + '</h3><p class="sub">@' + esc(h) + '</p><div class="h-grid" style="grid-template-columns:1fr">' +
      '<button class="h-btn lg" data-m="unfriend" style="justify-content:flex-start">' + ic('x') + ' Remove friend</button>' +
      '<button class="h-btn lg" data-m="block" style="justify-content:flex-start">' + ic('block') + ' Block @' + esc(h) + '</button>' +
      '<button class="h-btn lg bad" data-m="report" style="justify-content:flex-start">' + ic('flag') + ' Report and block</button></div><div class="foot"><button class="h-btn" data-close>Close</button></div>', function (box, close) {
      box.onclick = function (e) {
        var b = e.target.closest('[data-m]'); if (!b) return; close();
        if (b.dataset.m === 'unfriend') confirmBox('Remove @' + h + '?', 'You will need to send a new request to chat again.', 'Remove', function () { removeFriend(h); });
        if (b.dataset.m === 'block') confirmBox('Block @' + h + '?', 'They are removed from your friends and nothing they send will reach you. You can unblock in Settings.', 'Block', function () { block(h); toast('Blocked', '@' + h); });
        if (b.dataset.m === 'report') reportBox(h);
      };
    });
  }
  function confirmBox(title, text, ok, fn) {
    modal('<h3>' + esc(title) + '</h3><p class="sub">' + esc(text) + '</p><div class="foot"><button class="h-btn" data-close>Cancel</button><button class="h-btn bad" id="h-ok">' + esc(ok) + '</button></div>', function (box, close) { $('#h-ok', box).onclick = function () { close(); fn(); }; $('#h-ok', box).focus(); });
  }
  function reportBox(h) {
    var reasons = ['Spam', 'Bullying or harassment', 'Inappropriate pictures or words', 'Pretending to be someone else', 'Someone may be in danger', 'Something else'];
    modal('<h3>' + ic('flag') + ' Report @' + esc(h) + '</h3><p class="sub">They will be blocked straight away. OASIS has no online moderation team yet, so this report is saved on this computer with your last 10 messages together. If you feel unsafe, talk to someone you trust.</p>' +
      '<div class="h-pick" id="h-reasons">' + reasons.map(function (r, i) { return '<button class="h-chip' + (i === 0 ? ' on' : '') + '" data-r="' + esc(r) + '" style="padding-left:12px">' + esc(r) + '</button>'; }).join('') + '</div>' +
      '<textarea class="h-input" id="h-rnote" maxlength="500" placeholder="What happened? (optional)" style="height:90px;padding:12px;margin-top:12px;resize:vertical"></textarea>' +
      '<div class="foot"><button class="h-btn" data-close>Cancel</button><button class="h-btn bad" id="h-rgo">Report and block</button></div>', function (box, close) {
      var reason = reasons[0];
      box.onclick = function (e) { var b = e.target.closest('[data-r]'); if (b) { reason = b.dataset.r; $$('[data-r]', box).forEach(function (x) { x.classList.toggle('on', x === b); }); } };
      $('#h-rgo', box).onclick = function () { block(h, reason, $('#h-rnote', box).value.trim()); close(); toast('Reported and blocked', '@' + h + ' can no longer reach you.'); };
    });
  }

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
        ring.onclick = function (e) { var b = e.target.closest('[data-c]'); if (!b) return; if (b.dataset.c === 'accept') { var p = c.peer; H.call.accept().catch(function (er) { toast('Could not join the call', er.message); }); if (ui.open !== p || ui.view !== 'chats') openChat(p); } else H.call.decline(); };
        desktopNote(nameOf(c.peer) + ' is calling', c.kind === 'video' ? 'Video call' : 'Voice call');
      }
    } else if (ring) ring.remove();

    var showFull = c && c.phase !== 'incoming' && (ui.view === 'chats' && ui.open === c.peer) && !ui.callMin;
    if (bar) bar.innerHTML = c && c.phase !== 'incoming' && !showFull ? '<div class="h-callbar">' + ic(c.kind === 'video' ? 'video' : 'phone') + '<span class="t">' + (c.phase === 'live' ? 'In call with ' : 'Calling ') + esc(nameOf(c.peer)) + ' · <span data-ctime>' + (c.started ? fmtDur(Date.now() - c.started) : '…') + '</span></span><button data-c="max">Show</button><button data-c="mic">' + (c.mic ? 'Mute' : 'Unmute') + '</button><button data-c="end">End</button></div>' : '';
    if (!slot) return;
    if (!showFull) { slot.innerHTML = ''; return; }
    var rs = c.remoteState || {}, remoteVideo = c.remote && c.remote.getVideoTracks().some(function (t) { return t.readyState === 'live'; }) && (rs.cam || rs.screen);
    var localVideo = c.local && (c.cam || c.screen);
    var status = c.phase === 'starting' ? 'Starting…' : c.phase === 'ringing' ? 'Ringing…' : c.phase === 'connecting' ? 'Connecting…' : (c.started ? fmtDur(Date.now() - c.started) : '');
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
    } else if (!$('.h-av', me)) me.innerHTML = av(profile.handle, 'l');
    me.style.display = c.kind === 'voice' && !localVideo ? 'none' : '';
    if (c.kind === 'voice' && !localVideo && !remoteVideo) {   // voice call: two big avatars side by side
      if (!$('.two-voice', them)) them.innerHTML = '<div class="av-wrap two-voice" style="flex-direction:row;gap:60px"><div class="av-wrap">' + av(profile.handle, 'xl') + '<b>You</b></div><div class="av-wrap">' + av(c.peer, 'xl') + '<b>' + esc(nameOf(c.peer)) + '</b></div></div>';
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
    clearInterval(callTick); if (c) callTick = setInterval(function () { var c2 = H.call.current(); if (!c2) return; $$('[data-ctime]').forEach(function (x) { x.textContent = c2.started ? fmtDur(Date.now() - c2.started) : '…'; }); var cs = $('[data-cstat]'); if (cs && c2.started) cs.textContent = fmtDur(Date.now() - c2.started) + (c2.remoteState && c2.remoteState.mic === false ? ' · ' + nameOf(c2.peer) + ' is muted' : ''); }, 1000);
  });
  H.call.on('ended', function (c, reason, dur) {
    var txt = dur ? (c.kind === 'video' ? 'Video call' : 'Voice call') + ' · ' + fmtDur(dur)
      : reason === 'declined' ? nameOf(c.peer) + ' declined the call' : reason === 'busy' ? nameOf(c.peer) + ' is in another call' : reason === 'noanswer' ? 'No answer' : reason === 'nomic' ? 'Call could not start (microphone)' : reason === 'declined-by-me' ? 'You declined a call' : reason === 'cancelled' ? '' : 'Call ended';
    if (txt) { chat(c.peer).push({ id: H.rid(8), type: 'call', kind: c.kind, ts: Date.now(), text: txt }); saveChats(); if (ui.open === c.peer) renderMsgs(); renderSide(); }
  });
  H.call.on('missed', function (h, kind) { chat(h).push({ id: H.rid(8), type: 'call', kind: kind, ts: Date.now(), text: 'Missed ' + (kind === 'video' ? 'video' : 'voice') + ' call' }); saveChats(); if (ui.open === h) renderMsgs(); renderSide(); toast('Missed call', nameOf(h), { av: h }); });
  H.call.on('talk', function (id, on) {
    var c = H.call.current(); if (!c) return;
    var h = id === 'me' ? profile.handle : id === 'them' ? c.peer : null; if (!h) return;
    $$('.h-call [data-av="' + h + '"]').forEach(function (a) { a.classList.toggle('speaking', on); });
    var t = $('.h-call [data-tile="' + id + '"]'); if (t && $('video', t)) t.classList.toggle('talk', on);
  });
  function startCall(h, kind) {
    if (!online(h)) { toast(nameOf(h) + ' is offline', 'They need Huddle open to take a call.'); return; }
    ui.callMin = false;
    H.call.start(h, kind).catch(function (e) { toast('Could not start the call', e.message); });
  }

  /* ---------------------------------------------------------------- events */
  doc.addEventListener('click', function (e) {
    var t = e.target.closest('[data-go],[data-chat],[data-act],[data-c],[data-pref],[data-theme-pick],[data-mode],[data-req],[data-hue],[data-join],[data-decline],[data-launch],[data-accept],[data-ignore],[data-blockh],[data-cancelreq],[data-unfriend],[data-invitefriend],[data-unblock],[data-pickworld],[data-pickfriend],[data-react],img[data-img]');
    if (!t || !profile || t.closest('.h-modal')) return;
    var d = t.dataset;
    if (t.tagName === 'IMG') { var v = doc.createElement('div'); v.className = 'h-viewer'; v.innerHTML = '<img src="' + t.src + '" alt="Screenshot">'; v.onclick = function () { v.remove(); }; doc.body.appendChild(v); return; }
    if (t.tagName === 'A') e.preventDefault();
    if (d.react && ui.open) { var row = t.closest('[data-id]'); if (row) react(ui.open, row.dataset.id, d.react, profile.handle); return; }
    if (d.go) { if (d.go === 'chats') ui.open = null; go(d.go); return; }
    if (d.chat) { openChat(d.chat); return; }
    if (d.join) { joinInvite(t.closest('[data-ih]') ? t.closest('[data-ih]').dataset.ih : ui.open, d.join); return; }
    if (d.decline) { setInviteState(t.closest('[data-ih]') ? t.closest('[data-ih]').dataset.ih : ui.open, d.decline, 'declined', true); return; }
    if (d.launch) { var w = OASIS.worlds.get(d.launch); if (w) launch(w); return; }
    if (d.accept) { acceptFriend(d.accept); return; }
    if (d.ignore) { delete friends[d.ignore]; saveFriends(); render(); return; }
    if (d.blockh) { block(d.blockh); toast('Blocked', '@' + d.blockh); return; }
    if (d.cancelreq) { removeFriend(d.cancelreq, true); return; }
    if (d.unfriend) { var hh = d.unfriend; confirmBox('Remove @' + hh + '?', 'You will need to send a new request to chat again.', 'Remove', function () { removeFriend(hh); }); return; }
    if (d.invitefriend) { inviteModal(d.invitefriend); return; }
    if (d.unblock) { delete blocked[d.unblock]; DB.set('blocked', blocked); render(); return; }
    if (d.pickworld) { $$('[data-pickworld]').forEach(function (x) { x.classList.toggle('on', x === t); }); return; }
    if (d.pickfriend) { t.classList.toggle('on'); return; }
    if (d.themePick) { H.prefs.set('theme', d.themePick); renderMain(); return; }
    if (d.pref) { H.prefs.set(d.pref, !prefs[d.pref]); if (d.pref === 'notify' && prefs.notify && global.Notification && Notification.permission === 'default') Notification.requestPermission(); renderMain(); return; }
    if (d.mode) { if (prefs.mode !== d.mode) { prefs.mode = d.mode; DB.set('prefs', prefs); H.call.hangup(); startLink(); } renderMain(); return; }
    if (d.req) { H.prefs.set('requests', d.req); renderMain(); return; }
    if (d.hue != null) { profile.hue = +d.hue; DB.set('profile', profile); render(); peersHi(); return; }
    if (d.c) {
      var c = H.call.current(); if (!c) return;
      if (d.c === 'mic') H.call.toggleMic();
      if (d.c === 'cam') H.call.toggleCam().catch(function (er) { toast('Camera', er.message); });
      if (d.c === 'screen') H.call.toggleScreen().catch(function (er) { if (er && er.name !== 'NotAllowedError') toast('Screen share', er.message); });
      if (d.c === 'end') H.call.hangup();
      if (d.c === 'invite') inviteModal(c.peer);
      if (d.c === 'min') { ui.callMin = true; paintCall(); }
      if (d.c === 'max') { ui.callMin = false; if (ui.open !== c.peer || ui.view !== 'chats') openChat(c.peer); else paintCall(); }
      return;
    }
    switch (d.act) {
      case 'send': sendText(); break;
      case 'os-home': toOS('home'); break;
      case 'emoji': emojiPicker(t); break;
      case 'invite': inviteModal(ui.open); break;
      case 'invite-any': inviteModal(null); break;
      case 'voice': startCall(ui.open, 'voice'); break;
      case 'video': startCall(ui.open, 'video'); break;
      case 'more': moreMenu(ui.open); break;
      case 'shot': shotMenu(ui.open); break;
      case 'add': doAdd(); break;
      case 'trust': var k = ui.mismatch[ui.open]; friends[ui.open].key = k; saveFriends(); delete ui.mismatch[ui.open]; ui.verify[ui.open] = 'verified'; render(); break;
      case 'block': block(ui.open); break;
      case 'back': ui.open = null; app.classList.add('list'); render(); break;
      case 'demo': global.open(location.pathname + '#demo', '_blank'); break;
      case 'mictest': toggleMicTest(t); break;
      case 'server': H.prefs.set('server', $('#h-server').value.trim()); if (prefs.mode === 'cloud') startLink(); toast('Saved', 'Signalling server updated'); break;
      case 'send-party': {
        var wsel = $('[data-pickworld].on'), fsel = $$('[data-pickfriend].on').map(function (x) { return x.dataset.pickfriend; });
        if (!wsel) return; if (!fsel.length) { toast('Pick at least one friend', ''); return; }
        sendInvite(fsel, wsel.dataset.pickworld, $('#h-inv-note').value.trim()); renderMain(); break;
      }
      case 'clear': confirmBox('Clear all chats?', 'This deletes every message and picture in Huddle on this computer. Friends stay.', 'Clear', function () { chats = {}; unread = {}; saveChats(); DB.set('unread', unread); render(); }); break;
      case 'reset': confirmBox('Reset Huddle?', 'Your username, friends, chats and settings in Huddle are deleted from this computer.', 'Reset', function () { H.call.hangup(); if (link) link.stop(); ['profile', 'friends', 'blocked', 'chats', 'unread', 'prefs', 'reports'].forEach(function (k) { DB.set(k, null); }); location.reload(); }); break;
    }
  });
  doc.addEventListener('dblclick', function (e) {
    var b = e.target.closest('.h-bub'); if (!b || !ui.open) return; var row = b.closest('[data-id]'); if (!row) return;
    var m = chat(ui.open).find(function (x) { return x.id === row.dataset.id; }); if (!m || (m.re && m.re['❤️'] && m.re['❤️'].indexOf(profile.handle) >= 0)) return;
    react(ui.open, m.id, '❤️', profile.handle, true);
  });
  var EMOJI = '😀 😂 🤣 😊 😍 🥳 😎 🤩 😮 😢 😡 👍 👏 🙌 🙏 💪 🔥 ✨ ⭐ 🎉 ❤️ 💜 💙 💚 🎮 🕹️ 🏆 ⚔️ 🛡️ 🐉 🚗 🏁 🌊 🌙 ☀️ 🌧️ 🍂 ❄️ 🌸 🏜️ 🚀 🌌 👀 💯 ✅ ❓'.split(' ');
  function emojiPicker(btn) {
    var old = $('.h-emoji'); if (old) { old.remove(); return; }
    var pop = doc.createElement('div'); pop.className = 'h-emoji';
    pop.innerHTML = EMOJI.map(function (e) { return '<button>' + e + '</button>'; }).join('');
    btn.closest('.h-compose').appendChild(pop);
    pop.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; var ta = $('#h-text'), st = ta.selectionStart || ta.value.length; ta.value = ta.value.slice(0, st) + b.textContent + ta.value.slice(ta.selectionEnd || st); ta.focus(); ta.selectionStart = ta.selectionEnd = st + b.textContent.length; autosize(ta); };
    setTimeout(function () { doc.addEventListener('mousedown', function off(ev) { if (!pop.contains(ev.target) && !ev.target.closest('[data-act="emoji"]')) { pop.remove(); doc.removeEventListener('mousedown', off); } }); }, 0);
  }
  /* Esc inside Huddle (with nothing else open) closes it and returns to OASIS */
  doc.addEventListener('keydown', function (e) { if (EMBED && e.key === 'Escape' && !$('.h-modal') && !$('.h-viewer') && !$('.h-emoji') && !$('#h-ring')) toOS('close'); });
  function peersHi() { Object.keys(friends).forEach(function (h) { if (online(h)) peers.send(h, { t: 'hi', name: profile.name, hue: profile.hue, pub: profile.pub || null, nonce: (ui.nonce && ui.nonce[h]) || H.rid(8) }); }); }
  function sendText() {
    var ta = $('#h-text'); if (!ta || !ui.open) return; var v = ta.value.trim(); if (!v) return;
    sendMsg(ui.open, { type: 'text', text: v.slice(0, 4000) }); ta.value = ''; autosize(ta); ta.focus();
    var sb = $('[data-act="send"] svg'); if (sb && !prefs.calm) sb.animate([{ transform: 'none' }, { transform: 'translate(14px,-14px) scale(.6)', opacity: 0, offset: .45 }, { transform: 'translate(-10px,10px) scale(.6)', opacity: 0, offset: .46 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.3,.7,.3,1)' });
  }
  function autosize(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; }
  var lastTyping = 0;
  doc.addEventListener('input', function (e) {
    if (e.target.id === 'h-text') { autosize(e.target); if (Date.now() - lastTyping > 2000 && ui.open) { lastTyping = Date.now(); peers.send(ui.open, { t: 'typing' }); } }
    if (e.target.id === 'h-q') { ui.q = e.target.value; renderSide(); }
    if (e.target.id === 'h-name') { profile.name = e.target.value.trim().slice(0, 20) || profile.handle; DB.set('profile', profile); renderRail(); clearTimeout(ui.nameT); ui.nameT = setTimeout(peersHi, 800); }
  });
  doc.addEventListener('keydown', function (e) {
    if (e.target.id === 'h-text' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendText(); }
    if (e.ctrlKey && (e.key === 'd' || e.key === 'D') && H.call.current()) { e.preventDefault(); H.call.toggleMic(); }
    if (e.ctrlKey && (e.key === 'e' || e.key === 'E') && H.call.current()) { e.preventDefault(); H.call.toggleCam().catch(function () {}); }
  });
  doc.addEventListener('change', function (e) {
    if (e.target.id === 'h-file' && e.target.files[0] && ui.open) { var f = e.target.files[0]; if (!/^image\//.test(f.type)) { toast('Pictures only', 'Huddle can send images.'); return; } fileToData(f).then(function (d) { shotPreview(ui.open, d); }); }
  });
  doc.addEventListener('paste', function (e) {
    if (!ui.open || ui.view !== 'chats' || !e.clipboardData) return;
    var it = Array.prototype.find.call(e.clipboardData.items, function (i) { return i.type.indexOf('image/') === 0; });
    if (it) { e.preventDefault(); fileToData(it.getAsFile()).then(function (d) { shotPreview(ui.open, d); }); }
  });
  doc.addEventListener('dragover', function (e) { if (ui.open) e.preventDefault(); });
  doc.addEventListener('drop', function (e) { if (!ui.open) return; e.preventDefault(); var f = e.dataTransfer.files[0]; if (f && /^image\//.test(f.type)) fileToData(f).then(function (d) { shotPreview(ui.open, d); }); });
  global.addEventListener('focus', function () { if (ui.open && unread[ui.open] && ui.view === 'chats') { unread[ui.open] = 0; DB.set('unread', unread); render(); } });
  global.addEventListener('beforeunload', function (e) { if (H.call.current()) { e.preventDefault(); e.returnValue = ''; } });
  global.addEventListener('pagehide', function () { H.call.hangup(); if (link) link.stop(); });
  /* O-Account switched in OASIS: follow it (unless this is a test tab or a call is running) */
  global.addEventListener('storage', function (e) { if (!demo && e.key === 'oasis.accounts.v1' && !H.call.current()) { var cur = (OASIS.store.get('accounts.v1', {}) || {}).current || 'guest'; if (cur !== NS) location.reload(); } });
  setInterval(function () { if (ui.view === 'chats' && ui.open) { /* refresh expiring invites */ $$('#h-msgs .h-inv').length && Date.now() % 60000 < 1000 && renderMsgs(); } }, 1000);

  /* ---------------------------------------------------------------- go */
  H.scenes.mount($('#h-scene'));
  applyLook();
  H.call.init(peers);
  if (profile) { ensureKeys(); render(); startLink(); } else render();
  H.debug = { peers: peers, ui: ui, friends: function () { return friends; }, chats: function () { return chats; }, profile: function () { return profile; } };
})(window);
