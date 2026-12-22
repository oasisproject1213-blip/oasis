/* =====================================================================================
   HUDDLE CALLS · voice and video with one friend at a time
   - Ring and answer travel through the OASIS server, which checks you are friends. Nothing of
     your network is shared before you accept.
   - After accepting, sound and picture go directly between the two of you (net.js), encrypted.
   - Voice is tuned for talking while playing: echo cancellation, noise suppression, auto gain.
   - Mic, camera and screen share can be toggled mid-call; the other side is told so the screen
     shows your picture or your avatar.
   ===================================================================================== */
(function (global) {
  'use strict';
  var H = global.HUDDLE = global.HUDDLE || {};
  var E = new H.Emitter();
  var peers = null, cur = null, actx = null;
  var RING_TIMEOUT = 40000;

  function ac() { if (!actx) try { actx = new (global.AudioContext || global.webkitAudioContext)(); } catch (e) { return null; } if (actx.state === 'suspended') actx.resume(); return actx; }

  /* ---------------------------------------------------------------- tones (ring, ringback, join, leave) */
  var ringTimer = 0;
  function note(f, d, delay, vol) {
    var c = ac(); if (!c || H.prefs && H.prefs.get('sounds') === false) return;
    var t = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.06, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + 0.05);
  }
  var tones = {
    ring: function () { [659.3, 783.99, 987.77, 783.99].forEach(function (f, i) { note(f, 0.32, i * 0.16, 0.07); }); },
    back: function () { note(440, 0.9, 0, 0.035); note(554.4, 0.9, 0, 0.025); },
    join: function () { note(523.3, 0.18, 0, 0.06); note(784, 0.3, 0.1, 0.06); },
    leave: function () { note(784, 0.18, 0, 0.05); note(523.3, 0.3, 0.1, 0.05); }
  };
  H.tones = tones;
  function startRing(kind) { stopRing(); var f = tones[kind]; f(); ringTimer = setInterval(f, kind === 'ring' ? 2200 : 3000); }
  function stopRing() { clearInterval(ringTimer); ringTimer = 0; }

  /* ---------------------------------------------------------------- media */
  function audioConstraints() {
    var dev = H.prefs && H.prefs.get('mic');
    var c = { echoCancellation: true, noiseSuppression: H.prefs ? H.prefs.get('noise') !== false : true, autoGainControl: true, channelCount: 1 };
    if (dev) c.deviceId = { ideal: dev };
    return c;
  }
  function videoConstraints() {
    var dev = H.prefs && H.prefs.get('cam');
    var c = { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30, max: 30 } };
    if (dev) c.deviceId = { ideal: dev };
    return c;
  }
  function getMedia(video) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error('This browser cannot use a microphone here.'));
    return navigator.mediaDevices.getUserMedia({ audio: audioConstraints(), video: video ? videoConstraints() : false })
      .catch(function (e) {
        if (video) return navigator.mediaDevices.getUserMedia({ audio: audioConstraints() }).then(function (s) { s._noCam = true; return s; });   // no camera: carry on with voice
        throw e;
      });
  }
  function why(e) {
    var n = e && e.name;
    if (n === 'NotAllowedError' || n === 'SecurityError') return 'Microphone access was blocked. Allow it in the address bar (the camera/mic icon) and try again.';
    if (n === 'NotFoundError') return 'No microphone was found. Plug one in or pick one in Huddle settings.';
    if (n === 'NotReadableError') return 'Another app is using the microphone or camera.';
    return (e && e.message) || 'Could not start the microphone.';
  }

  /* ---------------------------------------------------------------- level meters (speaking rings) */
  var meters = {}, meterRaf = 0;
  function meter(id, stream) {
    var c = ac(); if (!c || !stream || !stream.getAudioTracks().length) return;
    unmeter(id);
    try {
      var src = c.createMediaStreamSource(stream), an = c.createAnalyser(); an.fftSize = 512; an.smoothingTimeConstant = 0.6;
      src.connect(an); meters[id] = { src: src, an: an, buf: new Uint8Array(an.fftSize), lvl: 0, talk: false };
      if (!meterRaf) meterRaf = requestAnimationFrame(tickMeters);
    } catch (e) {}
  }
  function unmeter(id) { var m = meters[id]; if (m) { try { m.src.disconnect(); } catch (e) {} delete meters[id]; } }
  function tickMeters() {
    meterRaf = 0; var any = false;
    Object.keys(meters).forEach(function (id) {
      var m = meters[id]; any = true; m.an.getByteTimeDomainData(m.buf);
      var s = 0; for (var i = 0; i < m.buf.length; i++) { var v = (m.buf[i] - 128) / 128; s += v * v; }
      var rms = Math.sqrt(s / m.buf.length); m.lvl = m.lvl * 0.7 + rms * 0.3;
      var talk = m.lvl > 0.025;
      if (id === 'me' && cur && !cur.mic) talk = false;
      if (talk !== m.talk) { m.talk = talk; E.emit('talk', id, talk); }
      E.emit('level', id, Math.min(1, m.lvl * 6));
    });
    if (any) meterRaf = requestAnimationFrame(tickMeters);
  }
  H.meter = { watch: meter, unwatch: unmeter, on: E.on };

  /* ---------------------------------------------------------------- the call */
  function setPhase(ph) { if (!cur) return; cur.phase = ph; E.emit('change', cur); }
  function wire(h, o) { H.data.signal(h, { k: 'call', m: o }); }          // through the server, which checks we are friends
  function send(o) { if (cur) { o.cid = cur.cid; wire(cur.peer, o); } }
  function shareState() { if (cur) send({ t: 'cstate', mic: cur.mic, cam: cur.cam, screen: cur.screen }); }

  function attachLocal(stream) {
    cur.local = stream; cur.cam = !!stream.getVideoTracks().length; cur.noCam = !!stream._noCam;
    meter('me', stream);
  }
  function addTracks() {
    var p = peers.connect(cur.peer); if (!p) return;
    cur.senders = cur.senders || {};
    cur.local.getAudioTracks().forEach(function (t) { cur.senders.audio = p.pc.addTrack(t, cur.local); });
    cur.local.getVideoTracks().forEach(function (t) { cur.senders.video = p.pc.addTrack(t, cur.local); });
    try {   // voice quality: mono opus up to 64 kbit/s
      var s = cur.senders.audio, prm = s.getParameters(); if (!prm.encodings || !prm.encodings.length) prm.encodings = [{}];
      prm.encodings[0].maxBitrate = 96000; prm.encodings[0].priority = 'high'; prm.encodings[0].networkPriority = 'high'; s.setParameters(prm).catch(function () {});
    } catch (e) {}
    hdVideo(cur.senders.video);
  }
  /* sharp video like the big apps: up to 2.5 Mbit/s, keeps resolution for screens, frame rate for faces */
  function hdVideo(s) {
    if (!s) return;
    try { var prm = s.getParameters(); if (!prm.encodings || !prm.encodings.length) prm.encodings = [{}]; prm.encodings[0].maxBitrate = 2500000; prm.degradationPreference = cur && cur.screen ? 'maintain-resolution' : 'balanced'; s.setParameters(prm).catch(function () {}); } catch (e) {}
  }
  function goLive() {
    stopRing(); cur.started = Date.now(); setPhase('live'); tones.join(); shareState();
  }

  var call = H.call = {
    on: E.on,
    current: function () { return cur; },
    init: function (p) {
      peers = p;
      peers.on('track', function (h, track, stream) {
        if (!cur || cur.peer !== h) return;
        if (!cur.remote) cur.remote = new MediaStream();
        cur.remote.getTracks().forEach(function (t) { if (t.kind === track.kind && t !== track) cur.remote.removeTrack(t); });
        if (cur.remote.getTracks().indexOf(track) < 0) cur.remote.addTrack(track);
        if (track.kind === 'audio') meter('them', cur.remote);
        track.onunmute = function () { E.emit('change', cur); };
        E.emit('change', cur);
      });
      peers.on('close', function (h) { if (cur && cur.peer === h) call.hangup('lost'); });
    },
    /* ring a friend */
    start: function (h, kind) {
      if (cur) return Promise.reject(new Error('You are already in a call.'));
      cur = { peer: h, kind: kind, dir: 'out', cid: H.rid(8), phase: 'starting', mic: true, cam: false, screen: false, remoteState: { mic: true, cam: kind === 'video', screen: false } };
      E.emit('change', cur);
      return getMedia(kind === 'video').then(function (s) {
        if (!cur) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
        attachLocal(s); send({ t: 'ring', kind: kind }); setPhase('ringing'); startRing('back');
        cur.timer = setTimeout(function () { if (cur && cur.phase === 'ringing') { send({ t: 'cancel' }); call.hangup('noanswer'); } }, RING_TIMEOUT);
      }, function (e) { cur = null; E.emit('change', null); throw new Error(why(e)); });
    },
    accept: function () {
      if (!cur || cur.dir !== 'in' || cur.phase !== 'incoming') return Promise.resolve();
      stopRing(); setPhase('connecting');
      return getMedia(cur.kind === 'video').then(function (s) {
        if (!cur) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
        attachLocal(s); clearTimeout(cur.timer); send({ t: 'accept' }); wire(H.me().id, { t: 'taken', cid: cur.cid }); addTracks(); goLive();
      }, function (e) { send({ t: 'decline', reason: 'nomic' }); call.hangup('nomic'); throw new Error(why(e)); });
    },
    decline: function () { if (cur && cur.dir === 'in') { send({ t: 'decline' }); wire(H.me().id, { t: 'taken', cid: cur.cid }); call.hangup('declined-by-me'); } },
    hangup: function (reason) {
      if (!cur) return; var c = cur; cur = null; stopRing(); clearTimeout(c.timer);
      if (reason !== 'remote' && reason !== 'lost' && reason !== 'declined' && reason !== 'missed' && reason !== 'busy' && reason !== 'elsewhere' && reason !== 'declined-by-me' && reason !== 'noanswer') try { c.cid && wire(c.peer, { t: 'end', cid: c.cid }); } catch (e) {}
      var p = peers.get(c.peer);
      if (p) peers.drop(c.peer);
      if (c.local) c.local.getTracks().forEach(function (t) { t.stop(); });
      if (c.screenStream) c.screenStream.getTracks().forEach(function (t) { t.stop(); });
      unmeter('me'); unmeter('them');
      if (c.phase === 'live') tones.leave();
      E.emit('change', null); E.emit('ended', c, reason, c.started ? Date.now() - c.started : 0);
    },
    toggleMic: function () {
      if (!cur || !cur.local) return; cur.mic = !cur.mic;
      cur.local.getAudioTracks().forEach(function (t) { t.enabled = cur.mic; });
      shareState(); E.emit('change', cur);
    },
    toggleCam: function () {
      if (!cur || !cur.local) return Promise.resolve();
      var p = peers.get(cur.peer); if (!p) return Promise.resolve();
      if (cur.cam) {
        cur.local.getVideoTracks().forEach(function (t) { t.stop(); cur.local.removeTrack(t); });
        if (cur.senders.video && !cur.screen) { cur.senders.video.replaceTrack(null); }
        cur.cam = false; shareState(); E.emit('change', cur); return Promise.resolve();
      }
      return navigator.mediaDevices.getUserMedia({ video: videoConstraints() }).then(function (s) {
        if (!cur) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
        var t = s.getVideoTracks()[0]; cur.local.addTrack(t); cur.cam = true; cur.noCam = false;
        if (!cur.screen) {
          if (cur.senders.video) cur.senders.video.replaceTrack(t);
          else cur.senders.video = p.pc.addTrack(t, cur.local);
          hdVideo(cur.senders.video);
        }
        shareState(); E.emit('change', cur);
      }, function (e) { throw new Error(e && e.name === 'NotAllowedError' ? 'Camera access was blocked. Allow it in the address bar and try again.' : 'No camera could be started.'); });
    },
    toggleScreen: function () {
      if (!cur) return Promise.resolve();
      var p = peers.get(cur.peer); if (!p) return Promise.resolve();
      if (cur.screen) { stopScreen(); return Promise.resolve(); }
      if (!navigator.mediaDevices.getDisplayMedia) return Promise.reject(new Error('Screen sharing is not available in this browser.'));
      return navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 30 } }, audio: false }).then(function (s) {
        if (!cur) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
        var t = s.getVideoTracks()[0]; try { t.contentHint = 'detail'; } catch (e) {}
        cur.screenStream = s; cur.screen = true;
        if (cur.senders.video) cur.senders.video.replaceTrack(t); else cur.senders.video = p.pc.addTrack(t, cur.local);
        hdVideo(cur.senders.video);
        t.onended = stopScreen; shareState(); E.emit('change', cur);
      });
    },
    /* another window or computer of mine answered or declined */
    onMine: function (m) { if (cur && m.t === 'taken' && m.cid === cur.cid && cur.phase === 'incoming') call.hangup('elsewhere'); },
    /* news from the friend about the call */
    onData: function (h, m) {
      if (m.t === 'ring') {
        if (cur && cur.peer === h && cur.dir === 'out' && cur.phase === 'ringing') {   // we called each other at once
          if (h < H.me().id) return;                                                // they will accept ours
          stopRing(); clearTimeout(cur.timer); cur.dir = 'in'; cur.cid = m.cid; cur.phase = 'incoming'; return call.accept();
        }
        if (cur) { wire(h, { t: 'busy', cid: m.cid }); return; }
        cur = { peer: h, kind: m.kind === 'video' ? 'video' : 'voice', dir: 'in', cid: m.cid, phase: 'incoming', mic: true, cam: false, screen: false, remoteState: { mic: true, cam: m.kind === 'video', screen: false } };
        startRing('ring'); E.emit('change', cur);
        cur.timer = setTimeout(function () { if (cur && cur.phase === 'incoming') { call.hangup('missed'); } }, RING_TIMEOUT + 2000);
        return;
      }
      if (!cur || cur.peer !== h || (m.cid && m.cid !== cur.cid)) return;
      switch (m.t) {
        case 'accept': if (cur.dir === 'out' && cur.phase === 'ringing') { clearTimeout(cur.timer); addTracks(); goLive(); } break;
        case 'decline': call.hangup('declined'); break;
        case 'busy': call.hangup('busy'); break;
        case 'cancel': call.hangup('missed'); break;
        case 'end': call.hangup(cur.phase === 'incoming' ? 'missed' : 'remote'); break;
        case 'cstate': cur.remoteState = { mic: !!m.mic, cam: !!m.cam, screen: !!m.screen }; E.emit('change', cur); break;
      }
    },
    devices: function () { return navigator.mediaDevices && navigator.mediaDevices.enumerateDevices ? navigator.mediaDevices.enumerateDevices() : Promise.resolve([]); },
    tones: tones
  };
  function stopScreen() {
    if (!cur || !cur.screen) return;
    cur.screenStream.getTracks().forEach(function (t) { t.stop(); }); cur.screenStream = null; cur.screen = false;
    var cam = cur.local && cur.local.getVideoTracks()[0];
    if (cur.senders.video) cur.senders.video.replaceTrack(cam || null);
    shareState(); E.emit('change', cur);
  }
})(window);
