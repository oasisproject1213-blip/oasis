/* =====================================================================================
   HUDDLE NET · voice and video between two friends (WebRTC)
   Messages and files do NOT travel here: they go through the OASIS server (data.js). Only calls
   do. The server passes the handshake between two friends it has checked, stamping who it is
   from; the sound and picture then go directly between them, encrypted by the browser. When a
   firewall blocks the direct path, a public relay carries the encrypted stream.
   Peers are named by O-Account id. "Perfect negotiation": both sides may offer at once.
   ===================================================================================== */
(function (global) {
  'use strict';
  var H = global.HUDDLE = global.HUDDLE || {};

  /* ---------------------------------------------------------------- tiny event emitter */
  function Emitter() { var m = {}; this.on = function (e, f) { (m[e] = m[e] || []).push(f); }; this.emit = function (e) { var a = Array.prototype.slice.call(arguments, 1); (m[e] || []).forEach(function (f) { try { f.apply(null, a); } catch (er) { console.error('[huddle]', er); } }); }; }
  H.Emitter = Emitter;
  function rid(n) { var s = ''; var a = new Uint8Array(n || 8); (global.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach(function (_, i) { a[i] = Math.random() * 256; }); for (var i = 0; i < a.length; i++) s += (a[i] % 36).toString(36); return s; }
  H.rid = rid;

  /* public STUN + the TURN relay published with PeerJS (used only when a direct path fails) */
  var ICE_ONLINE = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
    { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' },
    /* free public relay that also works through strict firewalls (TCP / TLS on port 443) */
    { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp', 'turns:openrelay.metered.ca:443'], username: 'openrelayproject', credential: 'openrelayproject' }
  ];

  /* ================================================================ PEERS (WebRTC) */
  function Peers() {
    Emitter.call(this);
    var self = this, link = null, map = {}, early = {};     // early: network addresses that overtook the offer they belong to
    this.attach = function (l) {
      self.closeAll(); link = l;
      l.on('signal', function (from, d) { if (d && d.k === 'rtc') onRtc(from, d); else self.emit('signal', from, d); });
    };
    this.get = function (h) { return map[h]; };
    this.isOpen = function (h) { return !!(map[h] && map[h].open); };
    this.signal = function (h, d) { return link && link.signal(h, d); };

    function make(h) {
      var p = { h: h, polite: H.me().id < h, sid: rid(8), rsid: null, ice: [], makingOffer: false, ignoreOffer: false, open: false, chunks: {} };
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
    this.connect = function (h) { if (!link || h === H.me().id) return null; return map[h] || make(h); };

    function onRtc(h, d) {
      var p = map[h];
      if (p && p.rsid && d.sid !== p.rsid) {               // they restarted Huddle: start fresh
        if (!d.sdp || d.sdp.type !== 'offer') { hold(h, d); return; }
        drop(h); p = null;
      }
      if (!p) { if (!d.sdp || d.sdp.type !== 'offer') { hold(h, d); return; } if (self.allow && !self.allow(h)) return; p = make(h); }
      p.rsid = d.sid;
      if (early[h]) { early[h].forEach(function (x) { if (x.sid === d.sid) p.ice.push(x.ice); }); delete early[h]; }
      var pc = p.pc;
      if (d.sdp) {
        var collision = d.sdp.type === 'offer' && (p.makingOffer || pc.signalingState !== 'stable');
        p.ignoreOffer = !p.polite && collision;
        if (p.ignoreOffer) return;
        pc.setRemoteDescription(d.sdp).then(function () {
          p.ice.splice(0).forEach(function (c) { addIce(p, c); });
          if (d.sdp.type === 'offer') return pc.setLocalDescription().then(function () { p.sig({ sdp: pc.localDescription.toJSON ? pc.localDescription.toJSON() : pc.localDescription }); });
        }).catch(function (e) { console.warn('[huddle] sdp', e); });
      } else if (d.ice) {
        if (pc.remoteDescription) addIce(p, d.ice); else p.ice.push(d.ice);
      }
    }
    function addIce(p, c) { p.pc.addIceCandidate(c).catch(function (e) { if (!p.ignoreOffer) console.warn('[huddle] ice', e); }); }
    /* the handshake can arrive out of order: keep addresses until their offer is here */
    function hold(h, d) {
      if (!d.ice || (self.allow && !self.allow(h))) return;
      var q = (early[h] || []).filter(function (x) { return Date.now() - x.at < 20000; }); if (q.length < 60) q.push({ sid: d.sid, ice: d.ice, at: Date.now() }); early[h] = q;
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
    this.closeAll = function () { early = {}; Object.keys(map).forEach(drop); };
  }

  H.Peers = Peers;
  H.ICE = ICE_ONLINE;
})(window);
