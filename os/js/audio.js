/* =====================================================================================
   OASIS SOUND  ·  every sound is synthesised live with the Web Audio API (no audio files)
   - tick(n):     crisp snap "pop" whose pitch climbs with each consecutive snap (resets after a pause)
   - discover():  the big royal reveal: brass-like swell + bell arpeggio + sparkle shimmer
   - boot():      soft rising swell for the start-up sequence
   - hover():     barely-there air tick
   Respects Settings › Sound and Volume. Browsers only allow audio after the first click/key,
   so the context is created lazily on the first user gesture.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var ctx = null, master = null, verb = null;

  function ensure() {
    if (!OASIS.settings.get('sound')) return null;
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = OASIS.settings.get('volume');
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 3;
      master.connect(comp); comp.connect(ctx.destination);
      // small synthetic hall: noise impulse response
      verb = ctx.createConvolver();
      var len = ctx.sampleRate * 2.2, ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (var c = 0; c < 2; c++) { var d = ir.getChannelData(c); for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
      verb.buffer = ir;
      var vg = ctx.createGain(); vg.gain.value = 0.32; verb.connect(vg); vg.connect(master);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { window.addEventListener(ev, ensure, { once: true, passive: true }); });
  OASIS.on('settings', function (s) { if (master && (s.key === 'volume' || s.key === '*')) master.gain.value = OASIS.settings.get('volume'); });

  function env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
  function osc(type, f, t, dur, peak, dest, attack) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    env(g, t, attack || 0.004, peak, dur); o.connect(g); g.connect(dest || master);
    o.start(t); o.stop(t + (attack || 0.004) + dur + 0.05);
    return o;
  }
  function wet(node) { node.connect(master); node.connect(verb); return node; }

  var streak = 0, lastTick = 0;
  OASIS.sound = {
    /* snap pop with pitch escalation */
    tick: function (strength) {
      var c = ensure(); if (!c) return;
      var now = c.currentTime;
      streak = (performance.now() - lastTick < 650) ? Math.min(streak + 1, 12) : 0;
      lastTick = performance.now();
      var f = 520 * Math.pow(2, streak / 12) * (1 + (strength || 0) * 0.05);
      var bus = wet(c.createGain()); bus.gain.value = 0.55;
      var o = osc('triangle', f * 2, now, 0.07, 0.5, bus, 0.002);
      o.frequency.exponentialRampToValueAtTime(f, now + 0.05);
      osc('sine', f * 4.01, now, 0.04, 0.12, bus, 0.001);
      // tiny noise click for crispness
      var n = c.createBufferSource(), b = c.createBuffer(1, c.sampleRate * 0.02, c.sampleRate), d = b.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 6);
      var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3500;
      var ng = c.createGain(); ng.gain.value = 0.25;
      n.buffer = b; n.connect(hp); hp.connect(ng); ng.connect(bus); n.start(now);
    },
    /* Möbius overdrive: a rising shimmer over a deep swell, four seconds long */
    surge: function () {
      var c = ensure(); if (!c) return;
      var t = c.currentTime + 0.02, bus = wet(c.createGain()); bus.gain.value = 0.42;
      var sw = osc('sawtooth', 55, t, 3.6, 0.12, bus, 0.6); sw.frequency.exponentialRampToValueAtTime(110, t + 3.4);
      var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
      osc('sine', 65.4, t, 3.8, 0.35, bus, 0.5);
      [523.3, 659.3, 784, 987.8, 1046.5, 1318.5, 1568, 2093].forEach(function (f, i) {
        osc('triangle', f, t + i * 0.11, 1.4, 0.07, bus, 0.01);
        osc('sine', f * 2.003, t + 0.05 + i * 0.11, 0.9, 0.03, bus, 0.005);
      });
      [1046.5, 1318.5, 1568].forEach(function (f) { osc('sine', f, t + 1.1, 2.6, 0.05, bus, 0.4); });
      var o = osc('sine', 300, t, 1.2, 0.08, bus, 0.05); o.frequency.exponentialRampToValueAtTime(2400, t + 1.1);
    },
    hover: function () {
      var c = ensure(); if (!c) return;
      osc('sine', 1800, c.currentTime, 0.03, 0.03);
    },
    /* the royal discovery reveal (original composition: rising major arpeggio over a brass swell) */
    discover: function () {
      var c = ensure(); if (!c) return;
      var t = c.currentTime + 0.02;
      var bus = wet(c.createGain()); bus.gain.value = 0.9;
      // 1. brass-like swell: detuned saws through an opening low-pass
      [261.63, 392.0, 523.25].forEach(function (f, i) {
        [-6, 6].forEach(function (cents) {
          var o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
          o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = cents;
          lp.type = 'lowpass'; lp.frequency.setValueAtTime(300, t); lp.frequency.exponentialRampToValueAtTime(3200, t + 0.45); lp.frequency.exponentialRampToValueAtTime(900, t + 1.8);
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09 - i * 0.02, t + 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.1);
          o.connect(lp); lp.connect(g); g.connect(bus); o.start(t); o.stop(t + 2.2);
        });
      });
      // 2. bell arpeggio C-E-G-C-E-G-C (inharmonic partials = bell / crystal)
      var notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568.0, 2093.0];
      notes.forEach(function (f, i) {
        var s = t + 0.12 + i * 0.075;
        osc('sine', f, s, 1.4 - i * 0.08, 0.16, bus, 0.003);
        osc('sine', f * 2.76, s, 0.5, 0.05, bus, 0.002);
        osc('sine', f * 5.4, s, 0.25, 0.025, bus, 0.001);
      });
      // 3. final shimmering chord
      [1046.5, 1318.5, 1568.0].forEach(function (f) { osc('triangle', f, t + 0.7, 1.6, 0.06, bus, 0.02); });
      // 4. sparkle: filtered noise sweep upward
      var n = c.createBufferSource(), len = c.sampleRate * 1.6, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
      for (var j = 0; j < len; j++) d[j] = Math.random() * 2 - 1;
      var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 6;
      bp.frequency.setValueAtTime(2500, t + 0.1); bp.frequency.exponentialRampToValueAtTime(11000, t + 1.4);
      var ng = c.createGain(); ng.gain.setValueAtTime(0.0001, t + 0.1); ng.gain.exponentialRampToValueAtTime(0.06, t + 0.5); ng.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      n.buffer = b; n.connect(bp); bp.connect(ng); ng.connect(bus); n.start(t + 0.1);
      // 5. low "thump" for weight
      var k = osc('sine', 110, t, 0.35, 0.35, master, 0.003); k.frequency.exponentialRampToValueAtTime(48, t + 0.3);
    },
    boot: function () {
      var c = ensure(); if (!c) return;
      var t = c.currentTime;
      var bus = wet(c.createGain()); bus.gain.value = 0.6;
      [130.81, 196.0, 261.63, 329.63].forEach(function (f, i) {
        var o = c.createOscillator(), g = c.createGain();
        o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 1.2 + i * 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);
        o.connect(g); g.connect(bus); o.start(t); o.stop(t + 3.5);
      });
      [1046.5, 1568.0, 2093.0].forEach(function (f, i) { osc('sine', f, t + 1.5 + i * 0.12, 1.2, 0.05, bus, 0.01); });
    },
    close: function () {
      var c = ensure(); if (!c) return;
      var o = osc('sine', 660, c.currentTime, 0.12, 0.12); o.frequency.exponentialRampToValueAtTime(330, c.currentTime + 0.12);
    },
    coin: function () {
      var c = ensure(); if (!c) return;
      var t = c.currentTime;
      osc('square', 987.77, t, 0.06, 0.06); osc('square', 1318.5, t + 0.07, 0.25, 0.06);
    }
  };
})(window.OASIS);
