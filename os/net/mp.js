/* =====================================================================================
   OASIS MULTIPLAYER · in-world presence: other players appear in your world, with name tags, and you can chat.
   Loaded by every world page AFTER the shell and os/net/oasis-net.js. Does NOTHING until you press JOIN, so solo
   play is untouched. Each world adds a tiny provider (worlds/<id>/mp.js) that says where the local player is:

     OASIS.mp.provider({
       world: 'digital-wilds',                      // folder id of the world
       ctx: function () { return DWDBG.ctx },       // the kit context (needs .scene and .camera)
       local: function () { return {                // null/undefined while not in the world yet
         x, y, z,                                   // world position (metres)
         yaw, conv: 'n' | 'p',                      // 'n': forward = (-sin yaw, -cos yaw)   'p': forward = (sin yaw, cos yaw)
         kind: 1,                                   // 1 on foot, 0 ground mount/vehicle, 2 air craft/glide, 3 water craft, 4 spacecraft
         zone: 0,                                   // optional: players only see each other in the same zone (e.g. planet)
         hidden: false                              // optional: true while in a menu/interior, others won't see you
       } }
     });

   Modes: "This browser" (tabs/windows of the same browser, no server) and "Server" (WebSocket to server/oasis-server.mjs).
   Server logic is authoritative about speed limits, names, chat, rooms. See docs/MULTIPLAYER.md.
   ===================================================================================== */
(function () {
  'use strict';
  /* Merge guard (DIGITAL WILDS round 4): never throw when the shell, the net library or OASIS itself is missing
     (file:// offline, a page that loads us before os/shell/shell.js...). OASIS.mp.provider is available at once so world
     providers can register in any order; the window/tray/session layer starts as soon as OASIS.shell + OASIS.Net exist. */
  var W = window, doc = document;
  var me0 = doc.currentScript, cssHref = me0 && me0.src ? me0.src.replace(/mp\.js[^\/]*$/, 'mp.css') : '';
  if (!W.OASIS) W.OASIS = {};
  var O0 = W.OASIS;
  if (O0.mp && O0.mp._full) return;   // loaded twice
  var mp0 = O0.mp = O0.mp || { session: null, prov: null, avatars: {}, status: 'idle' };
  if (!mp0.provider) mp0.provider = function (p) { mp0.prov = p; };
  var tries = 0;
  function boot() {
    var O = W.OASIS;
    if (!O || !O.Net || !O.Net.Session || !O.shell || !O.shell.app || !O.util || !O.store || !O.settings) {
      if (tries++ < 80) setTimeout(boot, 250);   // ~20 s, then stay a silent stub (solo play untouched)
      else mp0.status = 'unavailable';
      return;
    }
    try { main(O); } catch (e) { mp0.status = 'unavailable'; try { console.warn('[oasis mp] disabled:', e && e.message); } catch (e2) {} }
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();

function main(OASIS) {
  var Net = OASIS.Net, sh = OASIS.shell;
  var esc = OASIS.util.esc || function (s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var FLAG = (Net.protocol && Net.protocol.FLAG) || {};
  var DEFAULT_URL = 'ws://localhost:2567/oasis';

  var mp = OASIS.mp = mp0; mp._full = true;
  var cfg = {
    get: function (k, d) { try { return OASIS.store.get('mp.' + k, d); } catch (e) { return d; } },
    set: function (k, v) { try { OASIS.store.set('mp.' + k, v); } catch (e) {} }
  };
  var mode = cfg.get('mode', 'tabs') === 'server' ? 'server' : 'tabs';
  var serverUrl = String(cfg.get('url', DEFAULT_URL) || DEFAULT_URL);
  mp._testSession = function (s) { session = mp.session = s; if (!rafId) rafId = requestAnimationFrame(updateAvatars); };   // test hook only: lets tests drive the avatar layer without a network
  var session = null, lastSent = null, lastT = 0, speedEst = 0, sendTimer = 0, rafId = 0, errCount = 0;
  var ui = {};
  (function css() { try { if (cssHref && !doc.querySelector('link[href$="net/mp.css"]')) { var l = doc.createElement('link'); l.rel = 'stylesheet'; l.href = cssHref; doc.head.appendChild(l); } } catch (e) {} })();

  mp.provider = function (p) { mp.prov = p; };

  /* ---------------------------------------------------------------- local player -> network */
  function toTuple() {
    var p = mp.prov, L; if (!p) return null;
    try { L = p.local(); } catch (e) { return null; }
    if (!L || !isFinite(L.x) || !isFinite(L.z)) return null;
    var now = performance.now(), dt = lastSent ? Math.max(0.016, (now - lastT) / 1000) : 0.05;
    var d = lastSent ? Math.hypot(L.x - lastSent.x, L.z - lastSent.z) : 0;
    var warp = lastSent && d / dt > 420 && d > 60;
    speedEst = lastSent ? speedEst * 0.6 + 0.4 * Math.min(300, d / dt) : 0;
    var yaw = isFinite(L.yaw) ? L.yaw : 0;
    // network heading: forward = (sin h, -cos h)
    var h = L.conv === 'p' ? Math.PI - yaw : -yaw;
    if (speedEst > 3 && d > 0.01) h = Math.atan2(L.x - lastSent.x, -(L.z - lastSent.z));   // heading from actual movement when moving
    lastSent = { x: L.x, z: L.z }; lastT = now;
    h = ((h + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    var zone = (L.zone | 0) & 0xffff;
    mp.zone = zone;
    if (L.hidden) return [L.x, L.z, h, 0, L.y || 0, 7, zone, 0, 0, 0];
    var kind = L.kind == null ? 1 : L.kind | 0;
    return [L.x, L.z, h, speedEst, L.y || 0, kind, zone, 0, warp ? (FLAG.WARP || 0) : 0, 0];
  }
  function sendLoop() {
    if (!session || session.status !== 'online') return;
    var t = toTuple(); if (t) session.sendState(t);
  }

  /* ---------------------------------------------------------------- remote avatars */
  function hue(id) { var n = 0; for (var i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) >>> 0; return n % 360; }
  function tagTex(name, col) {
    var c = doc.createElement('canvas'); c.width = 256; c.height = 64; var g = c.getContext('2d');
    g.fillStyle = 'rgba(5,3,15,.7)'; g.fillRect(0, 8, 256, 48); g.strokeStyle = col; g.lineWidth = 3; g.strokeRect(2, 10, 252, 44);
    g.font = 'bold 28px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(name, 128, 33);
    var t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter; return t;
  }
  function body(kind, color) {
    // optional per-world look: provider.avatar(kind, THREE.Color) -> Object3D with its OWN geometries/materials (they are disposed on removal)
    if (mp.prov && typeof mp.prov.avatar === 'function') {
      try { var cg = mp.prov.avatar(kind, color); if (cg && cg.isObject3D) { if (!cg.userData.top) cg.userData.top = 2.3; return cg; } } catch (e) {}
    }
    var g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: color }), dark = new THREE.MeshBasicMaterial({ color: 0x07060f }), top = 2.4;
    function add(geo, mat, x, y, z) { var o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); g.add(o); return o; }
    if (kind === 1 || kind === 7) {                                   // on foot
      add(new THREE.CylinderGeometry(0.28, 0.32, 1.1, 10), m, 0, 0.75, 0); add(new THREE.SphereGeometry(0.26, 10, 8), m, 0, 1.55, 0);
      add(new THREE.BoxGeometry(0.34, 0.09, 0.12), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0, 1.58, -0.22); top = 2.3;
    } else if (kind === 0) {                                          // ground mount / vehicle
      add(new THREE.BoxGeometry(1.8, 0.7, 4.0), dark, 0, 0.7, 0); add(new THREE.BoxGeometry(1.5, 0.5, 2.0), m, 0, 1.2, 0.2); add(new THREE.BoxGeometry(1.9, 0.12, 4.1), m, 0, 0.3, 0); top = 3.2;
    } else if (kind === 3) {                                          // water craft
      var cyl = add(new THREE.CylinderGeometry(0.8, 0.8, 4.2, 12), dark, 0, 0.8, 0); cyl.rotation.x = Math.PI / 2;
      add(new THREE.SphereGeometry(0.85, 12, 8), m, 0, 0.8, -2.1); add(new THREE.BoxGeometry(0.2, 0.9, 1.0), m, 0, 1.7, 0.4); top = 3.4;
    } else {                                                          // air craft (2) / spacecraft (4)
      var cone = add(new THREE.ConeGeometry(0.8, 4.0, 8), dark, 0, 0.8, 0); cone.rotation.x = -Math.PI / 2;   // nose toward -Z
      add(new THREE.BoxGeometry(5.2, 0.12, 1.4), m, 0, 0.8, 0.6); add(new THREE.BoxGeometry(0.15, 1.0, 0.9), m, 0, 1.4, 1.6); top = 3.4;
    }
    g.userData.top = top; return g;
  }
  function makeAvatar(id, name, scene) {
    var col = new THREE.Color().setHSL(hue(id) / 360, 1, 0.6), holder = new THREE.Group();
    var tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTex(name, '#' + col.getHexString()), transparent: true, depthWrite: false, depthTest: false, fog: false }));
    tag.renderOrder = 999; holder.add(tag);
    var a = { holder: holder, tag: tag, col: col, kind: -1, body: null, name: name };
    scene.add(holder); return a;
  }
  function dropAvatar(a, scene) {
    try { scene.remove(a.holder); a.holder.traverse(function (o) { if (o.geometry) o.geometry.dispose(); var m = o.material; if (m) { if (m.map) m.map.dispose(); m.dispose(); } }); } catch (e) {}
  }
  function updateAvatars() {
    rafId = requestAnimationFrame(updateAvatars);
    var p = mp.prov, c; try { c = p && p.ctx && p.ctx(); } catch (e) { c = null; }
    if (!c || !c.scene || typeof THREE === 'undefined') return;
    var av = mp.avatars;
    if (!session || session.status !== 'online') { for (var k in av) { dropAvatar(av[k], c.scene); delete av[k]; } return; }
    try {
      var poses = session.poses(), seen = {}, cam = c.camera, cp = cam && cam.position;
      for (var i = 0; i < poses.length; i++) {
        var r = poses[i], P = r.pose, a = av[r.id];
        seen[r.id] = 1;
        if (!a) a = av[r.id] = makeAvatar(r.id, r.name, c.scene);
        var vis = P.kind !== 7 && ((P.vid | 0) & 0xffff) === (mp.zone | 0);
        a.holder.visible = vis; if (!vis) continue;
        if (a.kind !== P.kind) {
          if (a.body) { a.holder.remove(a.body); a.body.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
          a.body = body(P.kind, a.col); a.holder.add(a.body); a.kind = P.kind; a.tag.position.y = a.body.userData.top + 0.5;
        }
        a.holder.position.set(P.x, P.y, P.z); a.holder.rotation.y = -P.h;
        if (cp) {   // keep the name tag readable at any distance, hide when far away
          var d = Math.hypot(cp.x - P.x, cp.y - P.y, cp.z - P.z), s = Math.max(1, Math.min(9, d / 22));
          a.tag.scale.set(3.6 * s, 0.9 * s, 1); a.tag.visible = d < 450; a.tag.position.y = (a.body ? a.body.userData.top : 2.4) * (0.8 + s * 0.2) + 0.4;
        }
      }
      for (var id in av) if (!seen[id]) { dropAvatar(av[id], c.scene); delete av[id]; }
    } catch (e) { if (++errCount < 4) console.warn('[oasis mp] avatar update failed', e); }
  }

  /* ---------------------------------------------------------------- session control */
  function makeSession() {
    var s = new Net.Session({ makeTransport: function () { return mode === 'server' ? new Net.WsTransport(serverUrl) : new Net.LocalTransport(); } });
    s.on('status', onStatus); s.on('players', drawPlayers); s.on('room', drawRoom); s.on('chat', onChat);
    return s;
  }
  function start(o) {
    if (!mp.prov) { setStat('This world has not been connected to multiplayer yet.'); return; }
    var nm = (ui.name && ui.name.value || '').trim() || String(OASIS.settings.get('displayName') || 'Guest');
    cfg.set('name', nm); cfg.set('mode', mode);
    if (mode === 'server') { serverUrl = (ui.url.value || '').trim() || DEFAULT_URL; cfg.set('url', serverUrl); }
    if (session) session.leave();
    session = mp.session = makeSession(); lastSent = null; mp.zone = 0;
    if (ui.log) ui.log.textContent = '';
    session.join({ name: nm, world: mp.prov.world, create: !!o.create, room: o.room || undefined });
    clearInterval(sendTimer); sendTimer = setInterval(sendLoop, 50);
    if (!rafId) rafId = requestAnimationFrame(updateAvatars);
  }
  function stop() {
    clearInterval(sendTimer); sendTimer = 0;
    if (session) session.leave();
  }
  window.addEventListener('pagehide', function () { try { stop(); } catch (e) {} });

  /* ---------------------------------------------------------------- UI */
  function setStat(t) { if (ui.stat) ui.stat.textContent = t; }
  function onStatus(s, detail) {
    mp.status = s;
    var txt = { idle: 'Not connected.', connecting: 'Connecting…', online: 'Connected.', reconnecting: 'Connection lost. Reconnecting…', error: detail || 'Connection failed.' }[s];
    if (s === 'reconnecting' && detail) txt += ' (' + detail + ')';
    setStat(txt);
    if (ui.joinBtns) ui.joinBtns.forEach(function (b) { b.disabled = s === 'connecting'; });
    if (ui.leave) ui.leave.disabled = s === 'idle';
    badge(); if (s === 'online') sh.sfx && sh.sfx.ok && sh.sfx.ok();
  }
  function badge() { var n = session && session.status === 'online' ? session.remotes.size + 1 : 0; sh.badge('multiplayer', n > 1 ? String(n) : '', false); mp.count = n; }
  function drawPlayers() {
    badge(); if (!ui.list) return; ui.list.textContent = '';
    if (!session || session.status !== 'online') return;
    var me = doc.createElement('li'); me.textContent = session.selfName + ' (you)'; me.className = 'me'; ui.list.appendChild(me);
    session.remotes.forEach(function (r) { var li = doc.createElement('li'); li.textContent = r.name; ui.list.appendChild(li); });
  }
  function drawRoom() {
    if (!ui.room) return; ui.room.textContent = '';
    var r = session && session.room; if (!r) return;
    if (r.private && r.code) {
      var b = doc.createElement('b'); b.textContent = r.code; ui.room.append('Private room code: ', b);
      var cp = doc.createElement('button'); cp.className = 'o-btn'; cp.textContent = 'Copy'; cp.style.marginLeft = '10px';
      cp.addEventListener('click', function () { try { navigator.clipboard.writeText(r.code); sh.toast('Copied <b>' + esc(r.code) + '</b>', { life: 2 }); } catch (e) {} });
      ui.room.appendChild(cp);
    } else ui.room.textContent = 'Public lobby · ' + r.room.replace('lobby:', '');
  }
  function onChat(l) {
    if (ui.log) {
      var d = doc.createElement('div'); d.className = l.system ? 'sys' : l.mine ? 'mine' : '';
      if (l.system) d.textContent = l.x; else { var b = doc.createElement('b'); b.textContent = l.name + ': '; d.appendChild(b); d.appendChild(doc.createTextNode(l.x)); }
      ui.log.appendChild(d); while (ui.log.childElementCount > 80) ui.log.firstElementChild.remove(); ui.log.scrollTop = ui.log.scrollHeight;
    }
    if (!l.system && !l.mine && !sh.isOpen()) sh.toast('<b>' + esc(l.name) + '</b> ' + esc(l.x), { life: 5 });
  }

  var GLYPH = '<svg viewBox="0 0 24 24"><circle cx="6" cy="8" r="2.6"/><circle cx="18" cy="8" r="2.6"/><circle cx="12" cy="17" r="2.6"/><path d="M8.4 9.4l2 5.4m5.2-5.4l-2 5.4M8.6 8h6.8"/></svg>';
  sh.app('multiplayer', {
    title: 'MULTIPLAYER', kind: 'win', w: 520, h: 640,
    build: function (b, el) {
      el.querySelector('.sub').textContent = 'Alt + M';
      b.innerHTML =
        '<div class="o-mp">' +
        '<label>Callsign<input class="o-in" data-name maxlength="14" spellcheck="false"></label>' +
        '<label>Connect through<select class="o-sel" data-mode><option value="tabs">This browser (other tabs or windows, no server)</option><option value="server">Server (WebSocket)</option></select></label>' +
        '<label data-urlrow>Server address<input class="o-in" data-url spellcheck="false" placeholder="' + DEFAULT_URL + '"></label>' +
        '<div class="o-row"><button class="o-btn pri" data-a="join">Join lobby</button><button class="o-btn" data-a="create">Create private room</button></div>' +
        '<div class="o-row"><input class="o-in" data-code maxlength="8" placeholder="Room code" spellcheck="false"><button class="o-btn" data-a="code">Join code</button></div>' +
        '<div class="o-row"><button class="o-btn warn" data-a="leave">Leave</button><span class="o-muted" data-stat>Not connected.</span></div>' +
        '<div class="o-muted" data-room></div><ul class="o-mp-list" data-list></ul><div class="o-mp-log o-scroll" data-log></div>' +
        '<input class="o-in" data-chat maxlength="140" placeholder="Type a message and press Enter" spellcheck="false">' +
        '<p class="o-muted o-mp-hint">Tabs mode: open this world in a second tab or window of the same browser. Server mode: run <b>server/oasis-server.mjs</b> (see docs/MULTIPLAYER.md). Other players appear in the world; AI, weather and quests stay local to each player.</p></div>';
      var q = function (s) { return b.querySelector(s); };
      ui.name = q('[data-name]'); ui.url = q('[data-url]'); ui.stat = q('[data-stat]'); ui.room = q('[data-room]'); ui.list = q('[data-list]'); ui.log = q('[data-log]'); ui.leave = q('[data-a=leave]');
      ui.joinBtns = [q('[data-a=join]'), q('[data-a=create]'), q('[data-a=code]')];
      b.addEventListener('keydown', function (e) { if (e.key !== 'Escape') e.stopPropagation(); });   // typing here must never reach the world's hotkeys (P = pause, WASD...)
      b.addEventListener('keyup', function (e) { e.stopPropagation(); });
      var code = q('[data-code]'), chat = q('[data-chat]'), modeSel = q('[data-mode]'), urlRow = q('[data-urlrow]');
      ui.name.value = cfg.get('name', '') || String(OASIS.settings.get('displayName') || 'Guest'); ui.url.value = serverUrl; modeSel.value = mode;
      function vis() { urlRow.style.display = mode === 'server' ? '' : 'none'; } vis();
      modeSel.addEventListener('change', function () { mode = modeSel.value === 'server' ? 'server' : 'tabs'; cfg.set('mode', mode); vis(); });
      b.addEventListener('click', function (e) {
        var a = e.target.closest('[data-a]'); if (!a) return; var k = a.dataset.a;
        if (k === 'join') start({}); else if (k === 'create') start({ create: true });
        else if (k === 'code') { var c = code.value.trim(); if (c) start({ room: c }); else setStat('Type a room code first.'); }
        else if (k === 'leave') { stop(); drawPlayers(); drawRoom(); }
      });
      chat.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') { var t = chat.value.trim(); if (t && session) session.chat(t); chat.value = ''; } });
      [ui.name, ui.url, code].forEach(function (i) { i.addEventListener('keydown', function (e) { e.stopPropagation(); }); });
      onStatus(mp.status); drawPlayers(); drawRoom();
    }
  });

  function addIcon() {
    var rail = doc.querySelector('#o-tray .o-rail'); if (!rail) return false;
    if (rail.querySelector('[data-app="multiplayer"]')) return true;
    var w = doc.createElement('div'); w.innerHTML = OASIS.metalIcon('o-big', GLYPH, 'Multiplayer (Alt+M)', 'multiplayer', 0.9);
    rail.insertBefore(w.firstChild, rail.querySelector('[data-app="personalise"]') || null);
    return true;
  }
  var iconTries = 0; (function wait() { var ok = false; try { ok = !OASIS.metalIcon || addIcon(); } catch (e) { ok = true; } if (!ok && iconTries++ < 60) setTimeout(wait, 250); })();
  window.addEventListener('keydown', function (e) {
    if (e.altKey && (e.code === 'KeyM' || e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey) {
      e.preventDefault(); e.stopPropagation();   // stop the world's own M (DIGITAL WILDS map) from also firing on Alt+M
      try { sh.toggle('multiplayer'); } catch (er) {}
    }
  }, true);

  try { OASIS.emit && OASIS.emit('mp-ready'); } catch (e) {}
}   // main
})();
