/* =====================================================================================
   WORLD ROOMS · see and talk to other players in the same part of a world
   Any world can use it. Load after os/js/account.js; it loads cloud-config.js and
   account-cloud.js itself when the page doesn't.

     OASIS.rooms.join('oasis-city', 'plaza').then(function (room) {
       room.me                          { id, handle, name, hue }
       room.people()                    [{ id, handle, name, hue, near, pos, state }]   near = connected right now
       room.move({ x, y, z, h, a })     your position, as often as you like (sent 10 times a second at most)
       room.state({ avatar: {...} })    things that change rarely; everyone, also people who arrive later, gets the newest
       room.say('hello')                goes through the server, 200 characters at most
       room.go('club')                  move to another area of the same world
       room.leave()
       room.role                        'owner' for the game master, for showing buttons only (the server checks every power)
     room.city                        { ... } how the game master set this world, e.g. { time: 'night' }
     room.on('city'|'announce'|'bring'|'muted', fn)   fn(settings) | fn(text) | fn({x,y,z}) move the player there | fn(true/false)
     room.on('join'|'leave'|'move'|'state'|'say'|'status', fn)      fn(person, data); status: fn('on'|'busy'|'elsewhere'|'kicked'|'off')
     }, function (e) { e.code: 'sign_in' | 'not_configured' | 'offline' | 'locked' | 'place_full' | 'kicked'; e.message is ready to show });

   WHO SEES WHOM is decided by the server (friends only for now, blocked people never).
   Positions go directly between the players' computers and never touch the server. What arrives from
   another player is UNTRUSTED: sizes and number ranges are checked here, but a world must still
   show names and words with textContent, and must never let another player's data pay out credits.
   GAME MASTER: OASIS.rooms.master(world, what, personId, data) -> Promise. Refused by the server for anyone but the owner.
     'people' | 'kick' {minutes} | 'unkick' | 'mute' {minutes} | 'unmute' | 'bring' {x,y,z} | 'announce' {text} | 'city' {...whole settings}
   OASIS.rooms.transport(world, area) gives the same thing to os/net's Session.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  if (!OASIS || OASIS.rooms) return;
  var here = (document.currentScript && document.currentScript.src || '').replace(/world-rooms\.js.*$/, '');
  var ICE = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
    { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }
  ];
  var SAY = { kicked: 'The game master has asked you to leave for a while.', muted: 'The game master has muted you for a while.', bad_person: 'Choose another player.', sign_in: 'Open Huddle and sign in with your O-Account to meet people here.', place_full: 'This place is full right now. Try again in a little while.', gone: 'You left this place.' };
  var SEND_MS = 100, BEAT_MS = 25000, current = null;

  function err(code, msg) { var e = new Error(SAY[code] || msg || (OASIS.cloud && OASIS.cloud.WHY[code]) || 'Couldn’t reach the OASIS server. Try again in a moment.'); e.code = code; return e; }
  function script(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = here + src; s.onload = ok; s.onerror = function () { no(err('server')); }; document.head.appendChild(s); }); }
  function cloud() {
    if (OASIS.cloud) return Promise.resolve(OASIS.cloud);
    return (window.OASIS_CLOUD ? Promise.resolve() : script('cloud-config.js')).then(function () { return OASIS.cloud ? null : script('account-cloud.js'); }).then(function () { if (!OASIS.cloud) throw err('server'); return OASIS.cloud; });
  }
  function rid() { var a = crypto.getRandomValues(new Uint8Array(12)), s = ''; for (var i = 0; i < 12; i++) s += (a[i] % 36).toString(36); return s; }
  /* a plain, small object with finite numbers and short strings, or null */
  function clean(o, depth) {
    if (typeof o === 'number') return isFinite(o) && Math.abs(o) < 1e7 ? o : null;
    if (typeof o === 'string') return o.slice(0, 200); if (typeof o === 'boolean') return o;
    if (!o || typeof o !== 'object' || depth > 3) return null;
    if (Array.isArray(o)) return o.slice(0, 32).map(function (v) { return clean(v, depth + 1); });
    var r = {}; Object.keys(o).slice(0, 32).forEach(function (k) { if (/^[a-zA-Z_]\w{0,31}$/.test(k) && k !== '__proto__' && k !== 'constructor' && k !== 'prototype') r[k] = clean(o[k], depth + 1); }); return r;
  }

  function join(world, area) {
    if (current) current.leave();
    var C, sb, uid;
    return cloud().then(function (c) { C = c; return C.start(); }).then(function (s) {
      if (!s) throw err('sign_in'); sb = C.client(); uid = s.user.id; return new Room(sb, uid, world, area || 'main')._open();
    }).then(function (r) { if (current && current !== r) current.leave(); current = r; return r; }, function (e) { throw e.code ? e : err(navigator.onLine ? 'server' : 'offline'); });
  }

  function Room(sb, uid, world, area) {
    var self = this, sid = rid(), subs = {}, people = {}, alive = false, chan = null, beatT = 0, sendT = 0, lastSent = 0, pos = null, state = null, posOut = null, retryT = 0, tries = 0, queue = Promise.resolve();
    self.me = null; self.role = null; self.city = {}; self.world = world; self.area = area;
    self.on = function (e, f) { (subs[e] = subs[e] || []).push(f); return function () { subs[e] = subs[e].filter(function (x) { return x !== f; }); }; };
    function emit(e, a, b) { (subs[e] || []).slice().forEach(function (f) { try { f(a, b); } catch (er) { console.error('[rooms]', er); } }); }
    function pub(p) { return { id: p.id, handle: p.handle, name: p.name, hue: p.hue, near: !!p.open, pos: p.pos, state: p.state }; }
    function rpc(fn, args) { return sb.rpc(fn, args).then(function (r) { if (!r.error) return r.data; var m = r.error.message || ''; throw err(/not_signed_in/.test(m) ? 'sign_in' : /^[a-z_]+$/.test(m) ? m : 'server'); }); }

    /* ---------------------------------------------------------------- people come and go */
    function add(p) {
      var o = people[p.id]; if (o && o.sid === p.sid) return;
      if (o) { shut(o); o.sid = p.sid; o.name = p.name; o.hue = p.hue; if (uid < p.id) call(o); return; }        // same person, new window
      o = people[p.id] = { id: p.id, handle: p.handle, name: p.name, hue: p.hue, sid: p.sid, pos: null, state: null, open: false, born: Date.now(), n: 0, nT: 0 };
      emit('join', pub(o)); if (uid < o.id) call(o);                                          // the lower id always calls, so two calls never cross
    }
    function remove(id) { var o = people[id]; if (!o) return; shut(o); delete people[id]; emit('leave', pub(o)); }
    function shut(o) { var pc = o.pc; o.pc = o.fast = o.sure = null; o.open = false; clearTimeout(o.t); if (pc) { pc.onconnectionstatechange = null; try { pc.close(); } catch (e) {} } }
    function roster(list) {
      var ids = {}; list.forEach(function (p) { ids[p.id] = 1; add(p); });
      Object.keys(people).forEach(function (id) { if (!ids[id] && Date.now() - people[id].born > 5000) remove(id); });
      Object.keys(people).forEach(function (id) { var o = people[id]; if (!o.open && uid < id && Date.now() - (o.callAt || 0) > 15000) call(o); });      // try again while they are still here
    }

    /* ---------------------------------------------------------------- one direct link per person */
    function link(o) {
      shut(o); var pc = o.pc = new RTCPeerConnection({ iceServers: ICE, bundlePolicy: 'max-bundle' });
      o.fast = pc.createDataChannel('move', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 });
      o.sure = pc.createDataChannel('state', { negotiated: true, id: 1 });
      o.sure.onopen = function () { if (o.pc !== pc) return; o.open = true; if (state) put(o.sure, state); if (pos) put(o.fast, pos); emit('status', self.status); };
      o.fast.onmessage = function (e) { heard(o, e.data, 'pos', 'move'); }; o.sure.onmessage = function (e) { heard(o, e.data, 'state', 'state'); };
      function lost() { if (o.pc !== pc) return; shut(o); emit('status', self.status); if (uid < o.id && alive) o.t = setTimeout(function () { if (people[o.id] === o && !o.open) call(o); }, 3000); }
      o.sure.onclose = lost; pc.onconnectionstatechange = function () { if (/failed|closed/.test(pc.connectionState)) lost(); };
      return pc;
    }
    /* wait for the addresses, so a handshake is two messages and not twenty */
    function gathered(pc) { return new Promise(function (ok) { if (pc.iceGatheringState === 'complete') return ok(); var t = setTimeout(ok, 1500); pc.addEventListener('icegatheringstatechange', function () { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }); }); }
    function send(o, pc, type) { if (o.pc !== pc || !alive) return; return rpc('world_signal', { p_to: o.id, p_sid: sid, p_data: { to: o.sid, type: type, sdp: pc.localDescription.sdp } }); }
    function call(o) { o.callAt = Date.now(); var pc = link(o); pc.createOffer().then(function (d) { return pc.setLocalDescription(d); }).then(function () { return gathered(pc); }).then(function () { return send(o, pc, 'offer'); }).catch(function () {}); }
    function signal(m) {
      var o = people[m.u], d = m.d || {}; if (!o || d.to !== sid || typeof d.sdp !== 'string') return; o.sid = m.sid;
      if (d.type === 'offer' && o.id < uid) { var pc = link(o); pc.setRemoteDescription({ type: 'offer', sdp: d.sdp }).then(function () { return pc.createAnswer(); }).then(function (a) { return pc.setLocalDescription(a); }).then(function () { return gathered(pc); }).then(function () { return send(o, pc, 'answer'); }).catch(function () {}); }
      if (d.type === 'answer' && uid < o.id && o.pc && o.pc.signalingState === 'have-local-offer') o.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp }).catch(function () {});
    }
    function put(ch, text) { try { if (ch && ch.readyState === 'open' && ch.bufferedAmount < 65536) ch.send(text); } catch (e) {} }
    function heard(o, text, slot, ev) {
      var now = Date.now(); if (now - o.nT > 1000) { o.nT = now; o.n = 0; } if (++o.n > 40 || typeof text !== 'string' || text.length > (slot === 'pos' ? 600 : 4000) || people[o.id] !== o) return;
      var v; try { v = clean(JSON.parse(text), 0); } catch (e) { return; } if (!v || typeof v !== 'object') return; o[slot] = v; emit(ev, pub(o), v);
    }

    /* ---------------------------------------------------------------- what a world calls */
    self.people = function () { return Object.keys(people).map(function (id) { return pub(people[id]); }); };
    function flush() { sendT = 0; lastSent = Date.now(); if (!posOut) return; pos = posOut; posOut = null; Object.keys(people).forEach(function (id) { put(people[id].fast, pos); }); }
    self.move = function (o) { var t = JSON.stringify(o); if (t.length > 600) throw new Error('room.move: keep it under 600 characters'); posOut = t; if (!sendT) sendT = setTimeout(flush, Math.max(0, SEND_MS - (Date.now() - lastSent))); };
    self.state = function (o) { var t = JSON.stringify(o); if (t.length > 4000) throw new Error('room.state: keep it under 4000 characters'); if (t === state) return; state = t; Object.keys(people).forEach(function (id) { put(people[id].sure, state); }); };
    self.say = function (text) { return rpc('world_say', { p_sid: sid, p_text: String(text) }); };
    self.go = function (area2) { return (queue = queue.catch(function () {}).then(function () { return rpc('world_join', { p_world: world, p_area: area2, p_sid: sid }); })).then(function (r) { self.area = area2; Object.keys(people).forEach(function (id) { if (!r.people.some(function (p) { return p.id === id; })) remove(id); }); roster(r.people); return self; }); };
    self.leave = function (quiet) {
      if (!alive) return; alive = false; self.status = 'off'; clearInterval(beatT); clearTimeout(sendT); clearTimeout(retryT); window.removeEventListener('pagehide', bye);
      if (!quiet) rpc('world_leave', { p_sid: sid }).catch(function () {}); Object.keys(people).forEach(function (id) { shut(people[id]); }); people = {};
      if (chan) sb.removeChannel(chan); chan = null; if (current === self) current = null; emit('status', 'off');
    };
    var token = null; function keep() { return sb.auth.getSession().then(function (r) { token = r.data.session ? r.data.session.access_token : null; }, function () {}); }
    /* the page is closing: an ordinary request would be cancelled, this kind is still delivered */
    function bye() {
      try { if (token) fetch(OASIS.cloud.url() + '/rest/v1/rpc/world_leave', { method: 'POST', keepalive: true, headers: { apikey: OASIS.cloud.key(), Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_sid: sid }) }).catch(function () {}); } catch (e) {}
      self.leave(true);
    }
    function setStatus(s) { if (self.status !== s) { self.status = s; emit('status', s); } }
    function beat() { keep(); return rpc('world_beat', { p_sid: sid }).then(function (list) { if (!alive) return; if (list) roster(list); else return self.go(self.area); }).catch(function (e) { if (/^(sign_in|kicked|place_full)$/.test(e.code)) { self.leave(true); if (e.code === 'kicked') emit('status', 'kicked'); } }); }
    function listen() {
      return new Promise(function (ok, no) {
        var t = setTimeout(function () { no(err('offline')); }, 12000), first = true;
        sb.realtime.setAuth().then(function () {
          var ch = chan = sb.channel('user:' + uid, { config: { private: true } });
          ch.on('broadcast', { event: 'world' }, function (m) {
            var p = m.payload || {}; if (!alive) return;
            if (p.k === 'join') add(p); else if (p.k === 'leave') remove(p.id); else if (p.k === 'say' && people[p.id]) emit('say', pub(people[p.id]), String(p.text));
            else if (p.k === 'announce') emit('announce', String(p.text)); else if (p.k === 'muted') emit('muted', !!p.on);
            else if (p.k === 'city') { self.city = clean(p.d, 0) || {}; emit('city', self.city); } else if (p.k === 'bring') { var to = clean(p.d, 0); if (to) emit('bring', to); }
            else if (p.k === 'kicked') { self.leave(true); emit('status', 'kicked'); }
            else if (p.k === 'elsewhere' && p.sid === sid) { self.leave(true); emit('status', 'elsewhere'); }
          }).on('broadcast', { event: 'wsig' }, function (m) { if (alive) signal(m.payload || {}); });
          ch.subscribe(function (s) {
            if (chan !== ch) return;
            if (s === 'SUBSCRIBED') { tries = 0; clearTimeout(t); ok(); if (!first) { setStatus('on'); beat(); } first = false; }
            else if (alive) { setStatus('busy'); clearTimeout(retryT); retryT = setTimeout(function () { if (!alive) return; chan = null; sb.removeChannel(ch); first = false; relisten(); }, Math.min(20000, 1000 * Math.pow(1.7, tries++))); }
          });
        }, no);
      });
    }
    function relisten() { listen().then(function () { setStatus('on'); return beat(); }, function () { if (alive) retryT = setTimeout(relisten, Math.min(20000, 1000 * Math.pow(1.7, tries++))); }); }
    self._open = function () {
      return listen().then(function () { alive = true; return rpc('world_join', { p_world: world, p_area: area, p_sid: sid }); }).then(function (r) {
        keep(); self.me = r.me; self.role = r.role; self.city = clean(r.city, 0) || {}; self.status = 'on'; roster(r.people); beatT = setInterval(beat, BEAT_MS); window.addEventListener('pagehide', bye); return self;
      }, function (e) { alive = false; if (chan) sb.removeChannel(chan); chan = null; throw e; });
    };
  }

  /* ---------------------------------------------------------------- the same rooms behind os/net's Session (its Transport interface) */
  function Transport(world, area) { this.kind = 'cloud'; this.onMessage = function () {}; this.onClose = function () {}; this.w = world; this.a = area || 'main'; this.room = null; }
  Transport.prototype.open = function () { var t = this; return join(t.w, t.a).then(function (r) {
    t.room = r; var P = OASIS.Net && OASIS.Net.protocol, why = 'left', info = function (p) { return { id: p.id, name: p.name }; };
    r.on('join', function (p) { t.onMessage({ t: 'join', p: info(p) }); }); r.on('leave', function (p) { t.onMessage({ t: 'leave', id: p.id }); });
    r.on('move', function (p, d) { var s = P ? P.parseState(d.s) : null; if (s) { var o = {}; o[p.id] = s; t.onMessage({ t: 'snap', n: 0, p: o }); } });
    r.on('say', function (p, x) { t.onMessage({ t: 'chat', id: p.id, name: p.name, x: x, ts: Date.now() }); });
    r.on('status', function (s) { if (s === 'off') t.room && setTimeout(function () { t.onClose(why); }, 0); else why = s === 'elsewhere' ? 'you opened this world in another window' : s === 'kicked' ? SAY.kicked : why; });
  }); };
  Transport.prototype.send = function (m) {
    var t = this, r = t.room; if (!r) return;
    if (m.t === 'hello') setTimeout(function () { t.onMessage({ t: 'welcome', v: m.v, id: r.me.id, name: r.me.name, room: t.a, private: false, world: t.w, players: r.people().map(function (p) { return { id: p.id, name: p.name }; }) }); }, 0);
    else if (m.t === 's') r.move({ s: m.s }); else if (m.t === 'ping') t.onMessage({ t: 'pong', c: m.c });
    else if (m.t === 'chat') r.say(m.x).then(function () { t.onMessage({ t: 'chat', id: r.me.id, name: r.me.name, x: m.x, ts: Date.now() }); }, function (e) { t.onMessage({ t: 'err', c: 'rate', m: e.message }); });
  };
  Transport.prototype.close = function () { var r = this.room; this.room = null; if (r) r.leave(); };

  function master(world, what, who, data) {
    return cloud().then(function (c) { return c.start().then(function (s) { if (!s) throw err('sign_in'); return c.client().rpc('world_master', { p_world: world, p_do: what, p_user: who || null, p_data: data || {} }); }); })
      .then(function (r) { if (!r.error) return r.data; var m = r.error.message || ''; throw err(/^[a-z_]+$/.test(m) ? m : 'server', m === 'not_allowed' ? 'Only the game master can do that.' : ''); });
  }
  OASIS.rooms = { join: join, master: master, current: function () { return current; }, transport: function (w, a) { return new Transport(w, a); } };
})(window.OASIS);
