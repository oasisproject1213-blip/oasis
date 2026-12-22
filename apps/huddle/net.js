/* =====================================================================================
   HUDDLE NET · how two Huddle users find each other and talk
   Two "links" carry only the short setup messages (who is online, friend requests, and the
   WebRTC handshake). Everything you actually say, send or speak then goes DIRECTLY between the
   two computers over WebRTC, encrypted end to end by the browser (DTLS/SRTP).

     LOCAL link  : BroadcastChannel between Huddle windows on THIS computer. No internet.
                   Real WebRTC, so it is a true test of chat, invites, voice and video.
     ONLINE link : a free public PeerJS signalling server (wss://0.peerjs.com, open source, MIT).
                   It relays the handshake only and never sees messages, pictures or calls.
                   The address is a setting, so OASIS can later point it at its own free,
                   self-hosted PeerServer without changing anything else.

   Peers  : one RTCPeerConnection per friend, "perfect negotiation" (no glare), one data channel
            for chat, media tracks added and removed for calls (renegotiated over the data channel).
   ===================================================================================== */
(function (global) {
  'use strict';
  var H = global.HUDDLE = global.HUDDLE || {};

  /* ---------------------------------------------------------------- tiny event emitter */
  function Emitter() { var m = {}; this.on = function (e, f) { (m[e] = m[e] || []).push(f); }; this.emit = function (e) { var a = Array.prototype.slice.call(arguments, 1); (m[e] || []).forEach(function (f) { try { f.apply(null, a); } catch (er) { console.error('[huddle]', er); } }); }; }
  H.Emitter = Emitter;
  function rid(n) { var s = ''; var a = new Uint8Array(n || 8); (global.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach(function (_, i) { a[i] = Math.random() * 256; }); for (var i = 0; i < a.length; i++) s += (a[i] % 36).toString(36); return s; }
  H.rid = rid;

  var DEFAULT_SERVER = 'wss://0.peerjs.com:443/peerjs';
  /* public STUN + the TURN relay published with PeerJS (used only when a direct path fails) */
  var ICE_ONLINE = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
    { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' },
    /* free public relay that also works through strict firewalls (TCP / TLS on port 443) */
    { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp', 'turns:openrelay.metered.ca:443'], username: 'openrelayproject', credential: 'openrelayproject' }
  ];

  /* ================================================================ LOCAL LINK (this computer) */
  function LocalLink() {
    Emitter.call(this);
    var self = this, me = null, bc = null, onStorage = null;
    function post(m) {
      m._ = rid(4);
      if (bc) bc.postMessage(m);
      else try { localStorage.setItem('oasis.huddle.bus', JSON.stringify(m)); } catch (e) {}
    }
    function recv(m) {
      if (!m) return;
      if (m.kind === 'taken') { self.emit('_taken', m.nonce); return; }
      if (!me) return;
      if (m.kind === 'claim' && m.from === me) { post({ kind: 'taken', nonce: m.nonce }); return; }
      if (m.to === me && m.kind === 'sig') self.emit('signal', m.from, m.data);
    }
    this.mode = 'local';
    this.start = function (handle) {
      return new Promise(function (resolve) {
        try { bc = new BroadcastChannel('oasis-huddle-net-v1'); bc.onmessage = function (e) { recv(e.data); }; }
        catch (e) { bc = null; onStorage = function (ev) { if (ev.key === 'oasis.huddle.bus' && ev.newValue) try { recv(JSON.parse(ev.newValue)); } catch (er) {} }; window.addEventListener('storage', onStorage); }
        var nonce = rid(6), taken = false;
        self.on('_taken', function (n) { if (n === nonce) taken = true; });
        post({ kind: 'claim', from: handle, nonce: nonce });
        setTimeout(function () {
          if (taken) { self.stop(); resolve('taken'); return; }
          me = handle; self.emit('status', 'on'); resolve('ok');
        }, 450);
      });
    };
    this.signal = function (to, data) { if (me) post({ kind: 'sig', from: me, to: to, data: data }); };
    this.stop = function () { me = null; if (bc) bc.close(); bc = null; if (onStorage) window.removeEventListener('storage', onStorage); self.emit('status', 'off'); };
    this.ice = [];
  }

  /* ================================================================ ONLINE LINK (PeerJS signalling protocol) */
  function CloudLink(server) {
    Emitter.call(this);
    var self = this, ws = null, me = null, token = rid(10), hb = 0, retry = 0, wanted = false, url = server || DEFAULT_SERVER;
    function pid(h) { return 'oasishuddle' + String(h).replace(/_/g, 'Z'); }
    function unpid(p) { return String(p || '').replace(/^oasishuddle/, '').replace(/Z/g, '_'); }
    this.mode = 'cloud';
    this.server = url;
    this.start = function (handle) {
      wanted = true;
      return new Promise(function (resolve) {
        var settled = false; function done(v) { if (!settled) { settled = true; resolve(v); } }
        open(handle, done);
        setTimeout(function () { done('error:The Huddle server did not answer. Check your internet connection.'); }, 12000);
      });
    };
    function open(handle, done) {
      self.emit('status', 'busy');
      var u = url.replace(/\/+$/, '') + '/peerjs?key=peerjs&id=' + encodeURIComponent(pid(handle)) + '&token=' + token + '&version=1.5.4';
      try { ws = new WebSocket(u); } catch (e) { done && done('error:' + e.message); return; }
      ws.onmessage = function (ev) {
        var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        switch (m.type) {
          case 'OPEN': me = handle; retry = 0; self.emit('status', 'on'); done && done('ok'); done = null; break;
          case 'ID-TAKEN': wanted = false; done && done('taken'); done = null; try { ws.close(); } catch (e) {} break;
          case 'ERROR': self.emit('status', 'error', m.payload && m.payload.msg); done && done('error:' + ((m.payload && m.payload.msg) || 'server error')); done = null; break;
          case 'OFFER': case 'ANSWER': case 'CANDIDATE':
            if (m.payload && m.payload.huddle === 1 && m.src) self.emit('signal', unpid(m.src), m.payload.d); break;
          case 'EXPIRE': if (m.src) self.emit('expire', unpid(m.src)); break;
        }
      };
      ws.onopen = function () { clearInterval(hb); hb = setInterval(function () { if (ws && ws.readyState === 1) ws.send('{"type":"HEARTBEAT"}'); }, 5000); };
      ws.onclose = function () {
        clearInterval(hb); var was = me; me = null;
        if (done) { done('error:Could not reach the Huddle server.'); done = null; }
        if (!wanted) { self.emit('status', 'off'); return; }
        self.emit('status', 'busy');
        retry = Math.min(retry + 1, 6);
        setTimeout(function () { if (wanted) open(was || handle, null); }, 1000 * Math.pow(1.8, retry));
      };
    }
    this.signal = function (to, data) {
      if (!ws || ws.readyState !== 1 || !me) return false;
      ws.send(JSON.stringify({ type: 'OFFER', dst: pid(to), payload: { huddle: 1, d: data } }));
      return true;
    };
    this.stop = function () { wanted = false; me = null; clearInterval(hb); if (ws) try { ws.close(); } catch (e) {} ws = null; self.emit('status', 'off'); };
    this.ice = ICE_ONLINE;
  }

  /* ================================================================ PEERS (WebRTC) */
  function Peers() {
    Emitter.call(this);
    var self = this, link = null, me = null, map = {};
    this.attach = function (l, myHandle) {
      self.closeAll(); link = l; me = myHandle;
      l.on('signal', function (from, d) { if (d && d.k === 'rtc') onRtc(from, d); else self.emit('signal', from, d); });
    };
    this.get = function (h) { return map[h]; };
    this.isOpen = function (h) { return !!(map[h] && map[h].open); };
    this.signal = function (h, d) { return link && link.signal(h, d); };

    function make(h) {
      var p = { h: h, polite: me < h, sid: rid(8), rsid: null, makingOffer: false, ignoreOffer: false, open: false, chunks: {} };
      var pc = p.pc = new RTCPeerConnection({ iceServers: link.ice || [], iceCandidatePoolSize: 4, bundlePolicy: 'max-bundle' });
      var dc = p.dc = pc.createDataChannel('huddle', { negotiated: true, id: 0, ordered: true });
      function sig(o) {
        o.k = 'rtc'; o.sid = p.sid;
        if (p.open && dc.readyState === 'open') { try { dc.send(JSON.stringify({ t: '_rtc', d: o })); return; } catch (e) {} }
        link && link.signal(h, o);
      }
      p.sig = sig;
      pc.onnegotiationneeded = function () {
        p.makingOffer = true;
        pc.setLocalDescription().then(function () { sig({ sdp: pc.localDescription && pc.localDescription.toJSON ? pc.localDescription.toJSON() : pc.localDescription }); })
          .catch(function (e) { console.warn('[huddle] offer', e); }).then(function () { p.makingOffer = false; });
      };
      pc.onicecandidate = function (e) { if (e.candidate) sig({ ice: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }); };
      pc.ontrack = function (e) { self.emit('track', h, e.track, e.streams && e.streams[0], e.transceiver); };
      pc.onconnectionstatechange = function () {
        var s = pc.connectionState; self.emit('state', h, s);
        if (s === 'failed') { try { pc.restartIce(); } catch (e) {} clearTimeout(p.kill); p.kill = setTimeout(function () { if (pc.connectionState !== 'connected') drop(h); }, 9000); }
        if (s === 'disconnected') { clearTimeout(p.kill); p.kill = setTimeout(function () { if (pc.connectionState !== 'connected') drop(h); }, 12000); }
        if (s === 'connected') clearTimeout(p.kill);
        if (s === 'closed') drop(h);
      };
      dc.onopen = function () { p.open = true; self.emit('open', h); };
      dc.onclose = function () { if (map[h] === p) drop(h); };
      dc.onmessage = function (e) {
        var m; try { m = JSON.parse(e.data); } catch (er) { return; }
        if (m.t === '_rtc') { onRtc(h, m.d); return; }
        if (m.t === '_chunk') {            // big things (pictures) arrive in pieces
          var c = p.chunks[m.id] = p.chunks[m.id] || { n: m.n, got: 0, parts: [] };
          if (!c.parts[m.i]) { c.parts[m.i] = m.d; c.got++; }
          self.emit('progress', h, m.id, c.got / c.n);
          if (c.got === c.n) { delete p.chunks[m.id]; try { m = JSON.parse(c.parts.join('')); } catch (er) { return; } } else return;
        }
        self.emit('data', h, m);
      };
      map[h] = p;
      return p;
    }
    function drop(h) {
      var p = map[h]; if (!p) return; delete map[h];
      clearTimeout(p.kill);
      try { p.dc.close(); } catch (e) {} try { p.pc.close(); } catch (e) {}
      if (p.open) self.emit('close', h);
    }
    this.drop = drop;
    this.connect = function (h) { if (!link || h === me) return null; return map[h] || make(h); };

    function onRtc(h, d) {
      var p = map[h];
      if (p && p.rsid && d.sid !== p.rsid) {               // they restarted Huddle: start fresh
        if (!d.sdp || d.sdp.type !== 'offer') return;
        drop(h); p = null;
      }
      if (!p) { if (!d.sdp || d.sdp.type !== 'offer') return; if (self.allow && !self.allow(h)) return; p = make(h); }
      p.rsid = d.sid;
      var pc = p.pc;
      if (d.sdp) {
        var collision = d.sdp.type === 'offer' && (p.makingOffer || pc.signalingState !== 'stable');
        p.ignoreOffer = !p.polite && collision;
        if (p.ignoreOffer) return;
        pc.setRemoteDescription(d.sdp).then(function () {
          if (d.sdp.type === 'offer') return pc.setLocalDescription().then(function () { p.sig({ sdp: pc.localDescription.toJSON ? pc.localDescription.toJSON() : pc.localDescription }); });
        }).catch(function (e) { console.warn('[huddle] sdp', e); });
      } else if (d.ice) {
        pc.addIceCandidate(d.ice).catch(function (e) { if (!p.ignoreOffer) console.warn('[huddle] ice', e); });
      }
    }

    /* send a message to a friend over the direct channel. false if not connected right now. */
    this.send = function (h, obj) {
      var p = map[h]; if (!p || !p.open || p.dc.readyState !== 'open') return false;
      var s = JSON.stringify(obj);
      try {
        if (s.length <= 15000) p.dc.send(s);
        else { var id = rid(8), n = Math.ceil(s.length / 15000); for (var i = 0; i < n; i++) p.dc.send(JSON.stringify({ t: '_chunk', id: id, i: i, n: n, d: s.slice(i * 15000, (i + 1) * 15000) })); }
        return true;
      } catch (e) { console.warn('[huddle] send', e); return false; }
    };
    this.closeAll = function () { Object.keys(map).forEach(drop); };
  }

  H.LocalLink = LocalLink;
  H.CloudLink = CloudLink;
  H.Peers = Peers;
  H.DEFAULT_SERVER = DEFAULT_SERVER;
})(window);
