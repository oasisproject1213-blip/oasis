/* DIGITAL WILDS · audio.js
   Fully procedural sound for the Wilds (Web Audio, no files):
     1) an adaptive score: string pads, formant choir, horns, flutes/whistles, plucked strings, frame drums and taiko.
        Every land has its own key, mode, tempo, motif and instruments; layers move explore -> tension -> battle ->
        victory -> camp, with day/night and storm variants. One original hunting motif runs through every battle.
     2) ambience beds that follow the weather, time of day and terrain: insects, frogs, birdsong, water, lava, gusts, thunder.
     3) synthesised, 3D-panned creature voices: roars, growls, snarls and herd calls.
   It never touches other files: it reads window.DWDBG / DW state from its own loop and chains existing callbacks.
   Routing: own buses mirror the OASIS volume settings (Master x Music / Ambience / Effects) into a soft limiter.
   Public: DW.audio = { info(), log, render(themeId, state, secs, night) -> Promise<{peak, rms}>, THEMES } */
(function () {
  'use strict';
  var DW = window.DW = window.DW || {};
  var SC = { ionian: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
    mixolydian: [0, 2, 4, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11], phrygdom: [0, 1, 4, 5, 7, 8, 10] };
  function semi(mode, d) { var s = SC[mode] || SC.aeolian, o = Math.floor(d / 7), i = d - o * 7; return s[i] + 12 * o; }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rng(seed) { var s = (seed | 0) || 7; return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1000003) / 1000003; }; }
  function pick(r, a) { return a[Math.floor(r() * a.length) % a.length]; }
  function S(k, d) { try { var v = window.OASIS && OASIS.settings && OASIS.settings.get(k); return v == null ? d : v; } catch (e) { return d; } }

  /* ---------------------------------------------------------------- themes (all original) */
  // root: tonic midi for the pad register. mode: exploring mode; bmode: the hunt (tension/battle) mode in the same key.
  // motif: [scale degree, beats] totalling 8 beats. mel: lead instrument. pl: plucked instrument. drum: explore percussion.
  var THEMES = {
    steppe: { name: 'Amberwind', root: 50, mode: 'dorian', bmode: 'dorian', bpm: 84, prog: [0, 3, 6, 4, 0, 5, 3, 4], mel: 'flute', pl: 'harp', drum: 1, cut: 2400, choir: 0.15,
      motif: [[0, 1], [2, 0.5], [4, 0.5], [5, 1.5], [4, 0.5], [2, 1], [4, 1], [1, 2]] },
    glasswood: { name: 'Glasswood', root: 52, mode: 'lydian', bmode: 'aeolian', bpm: 70, prog: [0, 1, 0, 4, 5, 1, 3, 0], mel: 'whistle', pl: 'bell', drum: 0, cut: 2800, choir: 0.45,
      motif: [[4, 1.5], [3, 0.5], [4, 1], [6, 1], [7, 2], [4, 2]] },
    rimefang: { name: 'Rimefang', root: 47, mode: 'aeolian', bmode: 'aeolian', bpm: 60, prog: [0, 5, 2, 6, 0, 3, 5, 6], mel: 'whistle', pl: 'bell', drum: 0, cut: 1900, choir: 0.4,
      motif: [[7, 2], [6, 1], [4, 1], [3, 1.5], [4, 0.5], [2, 2]] },
    rustbloom: { name: 'Rustbloom', root: 45, mode: 'phrygdom', bmode: 'phrygdom', bpm: 92, prog: [0, 1, 0, 6, 0, 3, 1, 0], mel: 'flute', pl: 'oud', drum: 1, cut: 2600, choir: 0.1,
      motif: [[0, 0.5], [1, 0.5], [2, 1], [1, 0.5], [0, 0.5], [-1, 1], [0, 1], [4, 3]] },
    emberfault: { name: 'Emberfault', root: 48, mode: 'phrygian', bmode: 'phrygian', bpm: 76, prog: [0, 1, 5, 0, 3, 1, 6, 0], mel: 'horn', pl: null, drum: 2, cut: 1500, choir: 0.5,
      motif: [[0, 2], [1, 1], [0, 1], [-2, 1.5], [-1, 0.5], [0, 2]] },
    saltglare: { name: 'Saltglare', root: 54, mode: 'lydian', bmode: 'dorian', bpm: 66, prog: [0, 4, 1, 5, 0, 2, 1, 4], mel: 'whistle', pl: 'bell', drum: 0, cut: 3000, choir: 0.35,
      motif: [[0, 1], [3, 1], [4, 1], [7, 1], [8, 2], [6, 2]] },
    ossuary: { name: 'Ossuary', root: 43, mode: 'harmonic', bmode: 'harmonic', bpm: 62, prog: [0, 5, 3, 4, 0, 5, 1, 4], mel: 'flute', pl: 'harp', drum: 0, cut: 1700, choir: 0.6,
      motif: [[4, 1.5], [5, 0.5], [4, 1], [2, 1], [1, 1], [-1, 1], [0, 2]] },
    driftstone: { name: 'Driftstone', root: 51, mode: 'mixolydian', bmode: 'dorian', bpm: 72, prog: [0, 6, 3, 0, 4, 6, 3, 4], mel: 'whistle', pl: 'kalimba', drum: 0, cut: 2600, choir: 0.3,
      motif: [[0, 1], [4, 1], [6, 1.5], [5, 0.5], [4, 1], [7, 1], [6, 2]] },
    mirelight: { name: 'Mirelight', root: 53, mode: 'dorian', bmode: 'aeolian', bpm: 68, prog: [0, 4, 5, 3, 0, 6, 3, 4], mel: 'flute', pl: 'marimba', drum: 1, cut: 2000, choir: 0.35,
      motif: [[0, 1.5], [-1, 0.5], [0, 1], [2, 1], [1, 1.5], [0, 0.5], [-2, 2]] }
  };
  // the hunting motif, shared by every land (played by horns in its own mode): 12 beats
  var HUNT = [[0, 1], [0, 0.5], [4, 0.5], [3, 1], [4, 1], [7, 1.5], [6, 0.5], [4, 1], [2, 1], [3, 1], [4, 1], [0, 2]];
  var TENSION_PROG = [0, 0, 5, 5, 0, 0, 1, 4], BATTLE_PROG = [0, 0, 5, 5, 6, 6, 4, 4], VICTORY_PROG = [0, 3, 4, 0];
  var MIX = {
    explore: { pad: 0.8, choir: 0.25, mel: 0.75, pluck: 0.6, brass: 0, ost: 0, perc: 0.35 },
    tension: { pad: 0.75, choir: 0.5, mel: 0.3, pluck: 0, brass: 0.6, ost: 0.6, perc: 0.5 },
    battle: { pad: 0.6, choir: 0.45, mel: 0, pluck: 0, brass: 1, ost: 0.9, perc: 1 },
    victory: { pad: 0.9, choir: 0.7, mel: 0.5, pluck: 0.6, brass: 1, ost: 0, perc: 0.9 },
    camp: { pad: 0.6, choir: 0.15, mel: 0.6, pluck: 0.75, brass: 0, ost: 0, perc: 0 },
    down: { pad: 0.5, choir: 0.6, mel: 0, pluck: 0, brass: 0, ost: 0, perc: 0 }
  };
  var LAYERS = ['pad', 'choir', 'mel', 'pluck', 'brass', 'ost', 'perc'];
  var SEND = { pad: 0.45, choir: 0.6, mel: 0.5, pluck: 0.35, brass: 0.35, ost: 0.15, perc: 0.22 };

  /* ---------------------------------------------------------------- node helpers for any context */
  function Kit(ac) {
    var H = { ac: ac };
    if (!ac.__dwNoise) { var b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0), y = 0; for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; ac.__dwNoise = b;
      var p = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), pd = p.getChannelData(0); for (var j = 0; j < pd.length; j++) { y = (y + 0.02 * (Math.random() * 2 - 1)) / 1.02; pd[j] = y * 3.5; } ac.__dwBrown = p; }
    H.osc = function (type, f, t, end) { var o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.start(t); if (end) o.stop(end); return o; };
    H.gain = function (v) { var g = ac.createGain(); g.gain.value = v == null ? 1 : v; return g; };
    H.bq = function (type, f, q) { var b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q == null ? 0.7 : q; return b; };
    H.pan = function (p) { if (!ac.createStereoPanner) return H.gain(1); var s = ac.createStereoPanner(); s.pan.value = clamp(p || 0, -1, 1); return s; };
    H.noise = function (t, end, brown) { var s = ac.createBufferSource(); s.buffer = brown ? ac.__dwBrown : ac.__dwNoise; s.loop = true; s.start(t, Math.random() * 1.5); if (end) s.stop(end); return s; };
    H.chain = function () { for (var i = 0; i < arguments.length - 1; i++) arguments[i].connect(arguments[i + 1]); return arguments[arguments.length - 1]; };
    // exponential decay envelope from 0 -> peak (attack) -> 0
    H.perc = function (g, t, a, peak, dec) { var p = g.gain; p.setValueAtTime(0.0001, t); p.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); p.exponentialRampToValueAtTime(0.0001, t + a + dec); return t + a + dec; };
    H.reverb = function (secs, damp) {
      var cv = ac.createConvolver(), sr = ac.sampleRate, len = Math.floor(sr * secs), ir = ac.createBuffer(2, len, sr), pre = Math.floor(sr * 0.018);
      for (var c = 0; c < 2; c++) { var d = ir.getChannelData(c), lp = 0; for (var i = pre; i < len; i++) { var k = (i - pre) / (len - pre), x = (Math.random() * 2 - 1) * Math.pow(1 - k, 2.2), a = 0.85 - k * (damp || 0.7); lp += (x - lp) * Math.max(0.06, a); d[i] = lp; } }
      cv.buffer = ir; return cv;
    };
    return H;
  }

  /* ---------------------------------------------------------------- the score engine (works on live or offline contexts) */
  function Engine(ac, dest, opt) {
    opt = opt || {};
    var H = Kit(ac), E = { ac: ac, H: H, state: 'explore', theme: THEMES.steppe, themeId: 'steppe', night: false, storm: false, bar: 0, phrase: 0, next: 0, cap: opt.cap || 48, units: [], log: opt.log || null };
    E.out = H.gain(1); E.duck = H.gain(1); E.out.connect(E.duck); E.duck.connect(dest);
    var hp = H.bq('highpass', 32, 0.5); hp.connect(E.out);
    E.verbIn = H.gain(0.9); E.verb = H.reverb(opt.verbSecs || 3.4, 0.7); E.verbIn.connect(E.verb); var vr = H.gain(0.55); E.verb.connect(vr); vr.connect(E.out);
    E.L = {}; LAYERS.forEach(function (k) { var g = H.gain(0); g.connect(hp); var s = H.gain(SEND[k]); g.connect(s); s.connect(E.verbIn); E.L[k] = g; E.L[k].target = 0; });

    /* voice budget: count oscillators / sources that are alive; pri 2 always plays */
    function room(n, end, pri) {
      var now = Math.max(ac.currentTime, E.clockT || 0), u = E.units, tot = 0;   // clockT: start of the bar being scheduled
      for (var i = u.length - 1; i >= 0; i--) { if (u[i][0] < now) u.splice(i, 1); else tot += u[i][1]; }
      if (tot + n > E.cap * (pri === 2 ? 1.4 : pri === 1 ? 1 : 0.8)) return false;
      u.push([end, n]); return true;
    }
    E.voices = function () { var t = 0, now = ac.currentTime; E.units.forEach(function (u) { if (u[0] >= now) t += u[1]; }); return t; };

    /* ---- instruments: each takes a start time on the audio clock */
    var I = E.I = {};
    I.pad = function (t, ms, dur, v, cut) {
      var end = t + dur + 2.2; if (!room(ms.length * 2, end, 2)) return;
      // static cutoffs on purpose: an automated biquad recomputes its coefficients every sample (the costliest thing here)
      var fL = H.bq('lowpass', cut * 0.7, 0.8), fR = H.bq('lowpass', cut * 0.78, 0.8), g = H.gain(0);
      H.chain(fL, H.pan(-0.5), g); H.chain(fR, H.pan(0.5), g); g.connect(E.L.pad);
      var a = Math.min(1.5, dur * 0.4); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.05, t + a); g.gain.setValueAtTime(v * 0.05, t + dur); g.gain.linearRampToValueAtTime(0, end);
      ms.forEach(function (m) { var f = mtof(m); [-8, 8].forEach(function (c, k) { var o = H.osc('sawtooth', f, t, end + 0.05); o.detune.value = c + (Math.random() - 0.5) * 5; o.connect(k ? fR : fL); }); });
    };
    I.bass = function (t, m, dur, v) {
      var end = t + dur + 1.2; if (!room(2, end, 1)) return;
      var f = mtof(m), lp = H.bq('lowpass', 380, 0.7), g = H.gain(0), o = H.osc('sine', f, t, end), o2 = H.osc('triangle', f, t, end), g2 = H.gain(0.35);
      o.connect(lp); o2.connect(g2); g2.connect(lp); H.chain(lp, g, E.L.pad);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.22, t + 0.5); g.gain.setValueAtTime(v * 0.22, t + dur); g.gain.linearRampToValueAtTime(0, end);
    };
    var VOW = { ah: [[700, 1, 9], [1150, 0.55, 10], [2650, 0.22, 12]], oh: [[450, 1, 9], [820, 0.5, 10], [2800, 0.15, 12]] };
    I.choir = function (t, ms, dur, v) {
      var end = t + dur + 2.4; if (!room(ms.length + 1, end, 1)) return;
      var src = H.gain(1), g = H.gain(0), vib = H.osc('sine', 5.1, t, end), vg = H.gain(11); vib.connect(vg);
      ms.forEach(function (m) { var o = H.osc('sawtooth', mtof(m), t, end); o.detune.value = (Math.random() - 0.5) * 10; vg.connect(o.detune); o.connect(src); });
      var vw = VOW[Math.random() < 0.5 ? 'ah' : 'oh'];
      vw.forEach(function (F) { var b = H.bq('bandpass', F[0], F[2]), fg = H.gain(F[1]); H.chain(src, b, fg, g); });
      g.connect(E.L.choir);
      var a = Math.min(1.8, dur * 0.45); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.16, t + a); g.gain.setValueAtTime(v * 0.16, t + dur); g.gain.linearRampToValueAtTime(0, end);
    };
    I.horn = function (t, m, dur, v, swell, lay) {
      var rel = 0.35, end = t + dur + rel; if (!room(3, end, 2)) return;
      var f = mtof(m), lp = H.bq('lowpass', 260, 1.3), g = H.gain(0), o1 = H.osc('sawtooth', f, t, end), o2 = H.osc('sawtooth', f, t, end), o3 = H.osc('triangle', f / 2, t, end), g3 = H.gain(0.4);
      o1.detune.value = -5; o2.detune.value = 6; o1.connect(lp); o2.connect(lp); o3.connect(g3); g3.connect(lp); H.chain(lp, g, lay || E.L.brass);
      var att = swell ? Math.max(0.3, dur * 0.6) : 0.07, pk = 600 + 2400 * v;
      lp.frequency.setValueAtTime(240, t); lp.frequency.linearRampToValueAtTime(pk, t + att); lp.frequency.setTargetAtTime(pk * 0.55, t + att, Math.max(0.1, dur * 0.4));
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.1, t + att); g.gain.setValueAtTime(v * 0.1 * (swell ? 1 : 0.85), t + dur); g.gain.linearRampToValueAtTime(0, end);
      if (dur > 0.6) { var vib = H.osc('sine', 5, t, end), vg = H.gain(0); vib.connect(vg); vg.connect(o1.detune); vg.connect(o2.detune); vg.gain.setValueAtTime(0, t + 0.3); vg.gain.linearRampToValueAtTime(9, t + 0.8); }
    };
    I.flute = function (t, m, dur, v, whistle) {
      var end = t + dur + 0.3; if (!room(3, end, 1)) return;
      var f = mtof(m), g = H.gain(0), o = H.osc(whistle ? 'sine' : 'triangle', f, t, end), lp = H.bq('lowpass', whistle ? 6000 : 3200, 0.5);
      H.chain(o, lp, g, E.L.mel);
      if (!whistle) { var o2 = H.osc('sine', f * 2, t, end), g2 = H.gain(0.12); H.chain(o2, g2, lp); }
      var n = H.noise(t, end), nb = H.bq('bandpass', f * 2, 1.4), ng = H.gain(whistle ? 0.25 : 0.6); H.chain(n, nb, ng, g);
      if (whistle) { o.detune.setValueAtTime(-70, t); o.detune.linearRampToValueAtTime(0, t + 0.07); }
      var vib = H.osc('sine', 5.4, t, end), vg = H.gain(0); vib.connect(vg); vg.connect(o.detune); vg.gain.setValueAtTime(0, t + 0.25); vg.gain.linearRampToValueAtTime(whistle ? 10 : 14, t + 0.7);
      var a = whistle ? 0.04 : 0.08, pk = v * (whistle ? 0.075 : 0.1);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(pk, t + a); g.gain.linearRampToValueAtTime(pk * 0.8, t + Math.max(a + 0.01, dur * 0.7)); g.gain.linearRampToValueAtTime(0, end);
    };
    I.pluck = function (t, m, v, type) {
      var f = mtof(m), dec = type === 'bell' ? 2.4 : type === 'marimba' ? 0.7 : type === 'oud' ? 0.9 : type === 'kalimba' ? 1.3 : 1.7, end = t + dec + 0.05;
      if (!room(2, end, 0)) return;
      var g = H.gain(0), o, o2, g2 = H.gain(0);
      if (type === 'oud') { o = H.osc('sawtooth', f, t, end); var lp = H.bq('lowpass', 2800, 2); lp.frequency.setValueAtTime(2800, t); lp.frequency.exponentialRampToValueAtTime(420, t + 0.5); o.detune.setValueAtTime(25, t); o.detune.linearRampToValueAtTime(0, t + 0.05); H.chain(o, lp, g); o2 = H.osc('sine', f * 2, t, end); }
      else if (type === 'harp') { o = H.osc('triangle', f, t, end); var lp2 = H.bq('lowpass', 5000, 0.6); lp2.frequency.setValueAtTime(5000, t); lp2.frequency.exponentialRampToValueAtTime(900, t + 0.4); H.chain(o, lp2, g); o2 = H.osc('sine', f * 2.002, t, end); }
      else { o = H.osc('sine', f, t, end); o.connect(g); o2 = H.osc('sine', f * (type === 'marimba' ? 4 : type === 'bell' ? 2.76 : 3.01), t, end); }
      H.chain(o2, g2, E.L.pluck); g.connect(E.L.pluck);
      H.perc(g, t, 0.004, v * (type === 'oud' ? 0.08 : 0.13), dec);
      H.perc(g2, t, 0.002, v * (type === 'bell' ? 0.05 : 0.035), dec * (type === 'bell' ? 0.45 : 0.2));
    };
    I.taiko = function (t, v, p) {
      p = p || 1; var end = t + 1.1; if (!room(2, end, 1)) return;
      var o = H.osc('sine', 112 * p, t, end), g = H.gain(0), n = H.noise(t, t + 0.2), lp = H.bq('lowpass', 900, 0.8), ng = H.gain(0);
      o.frequency.setValueAtTime(112 * p, t); o.frequency.exponentialRampToValueAtTime(46 * p, t + 0.32);
      H.chain(o, g, E.L.perc); H.chain(n, lp, ng, E.L.perc); H.perc(g, t, 0.003, v * 0.47, 0.9); H.perc(ng, t, 0.002, v * 0.26, 0.14);
    };
    I.frame = function (t, v) {
      var end = t + 0.4; if (!room(2, end, 0)) return;
      var o = H.osc('sine', 200, t, end), g = H.gain(0), n = H.noise(t, t + 0.12), bp = H.bq('bandpass', 1700, 0.9), ng = H.gain(0);
      o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(118, t + 0.14);
      H.chain(o, g, E.L.perc); H.chain(n, bp, ng, E.L.perc); H.perc(g, t, 0.002, v * 0.3, 0.32); H.perc(ng, t, 0.001, v * 0.2, 0.08);
    };
    I.shaker = function (t, v) { var end = t + 0.08; if (!room(1, end, 0)) return; var n = H.noise(t, end), hp2 = H.bq('highpass', 6500, 0.7), g = H.gain(0); H.chain(n, hp2, g, E.L.perc); H.perc(g, t, 0.004, v * 0.07, 0.05); };
    I.swell = function (t, dur, v) { var end = t + dur + 0.1; if (!room(1, end, 1)) return; var n = H.noise(t, end), hp3 = H.bq('highpass', 3500, 0.6), g = H.gain(0); hp3.frequency.setValueAtTime(3000, t); hp3.frequency.linearRampToValueAtTime(8000, t + dur); H.chain(n, hp3, g, E.L.perc); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.08, t + dur); g.gain.linearRampToValueAtTime(0, end); };
    I.ost = function (t, m, dur, v) {
      var end = t + dur + 0.08; if (!room(2, end, 0)) return;
      var f = mtof(m), o = H.osc('sawtooth', f, t, end), o2 = H.osc('triangle', f / 2, t, end), g2 = H.gain(0.5), lp = H.bq('lowpass', 1500, 3), g = H.gain(0);
      lp.frequency.setValueAtTime(1700, t); lp.frequency.exponentialRampToValueAtTime(420, t + dur); o.connect(lp); H.chain(o2, g2, lp); H.chain(lp, g, E.L.ost);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.11, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0003, end);
    };

    /* ---- harmony helpers */
    function chord(mode, c, root, lo, hi) { return [c, c + 2, c + 4].map(function (d) { var m = root + semi(mode, d); while (m < lo) m += 12; while (m > hi) m -= 12; return m; }).sort(function (a, b) { return a - b; }); }
    function chordTone(c, x) { for (var k = 0; k < 4; k++) { var cs = [x - k, x + k]; for (var j = 0; j < 2; j++) { var r = ((cs[j] - c) % 7 + 7) % 7; if (r === 0 || r === 2 || r === 4) return cs[j]; } } return x; }
    E.chordTone = chordTone;

    /* ---- melody plans: 8 bars (32 beats) */
    function phrasePlan(T, prog, kind, seed) {
      var r = rng(seed), out = [], b = 0, cur;
      function push(deg, d, v) { deg = clamp(deg, -3, 11); out.push({ b: b, d: d, deg: deg, v: v }); b += d; cur = deg; }
      if (kind === 'breath') { out.push({ b: 4, d: 3, deg: T.motif[0][0], v: 0.55 }); out.push({ b: 7, d: 1, deg: T.motif[1][0], v: 0.5 }); out.push({ b: 20, d: 6, deg: chordTone(prog[5], T.motif[T.motif.length - 1][0]), v: 0.5 }); return out; }
      var sh = r() < 0.5 ? 1 : 2;
      if (kind === 'A') T.motif.forEach(function (n) { push(n[0], n[1], 0.85); });
      else { b = 0; push(chordTone(prog[0], T.motif[0][0] + 4), 2, 0.7); push(chordTone(prog[0], cur - 1), 1, 0.7); push(cur - 1, 1, 0.65); push(chordTone(prog[1], cur), 4, 0.75); }
      T.motif.forEach(function (n, i) { push(i === T.motif.length - 1 ? chordTone(prog[3], n[0] + sh) : n[0] + sh, n[1], 0.8); });
      while (b < 24) {
        var bar = Math.floor(b / 4), dd = pick(r, [1, 1, 0.5, 0.5, 1.5, 2]); if (b % 1 === 0.5) dd = 0.5; if (b + dd > 24) dd = 24 - b;
        var stp = pick(r, [-2, -1, -1, 1, 1, 2, 0, 3]), x = cur + stp; if (x > 9) x -= 3; if (x < -2) x += 3;
        push(b % 2 === 0 ? chordTone(prog[bar], x) : x, dd, 0.7 + r() * 0.15);
      }
      var goal = kind === 'B' ? 4 : (cur > 3 ? 7 : 0), guard = 0;
      while (b < 29 && cur !== goal && guard++ < 12) push(cur + (goal > cur ? 1 : -1), r() < 0.4 && b < 28 ? 0.5 : 1, 0.72);
      push(goal, 32 - b, 0.8);
      return out;
    }
    function huntPlan(seed) {
      var r = rng(seed), out = [], b = 0, up = r() < 0.5 ? 2 : 4;
      HUNT.forEach(function (n) { out.push({ b: b, d: n[1], deg: n[0], v: 0.95 }); b += n[1]; });
      out.push({ b: 12, d: 1, deg: 4, v: 1, stab: 1 }); out.push({ b: 13.5, d: 2.5, deg: 4, v: 0.9, stab: 1 });
      b = 16; HUNT.slice(0, 8).forEach(function (n) { out.push({ b: b, d: n[1], deg: n[0] + up, v: 1 }); b += n[1]; });
      out.push({ b: 24, d: 2, deg: 5, v: 1 }); out.push({ b: 26, d: 2, deg: 6, v: 1 }); out.push({ b: 28, d: 4, deg: 7, v: 1, stab: 1 });
      return out;
    }
    E.rebuild = function () {
      var T = E.theme, k = E.phrase % 3, seed = 1000 + E.phrase * 131 + (Object.keys(THEMES).indexOf(E.themeId) + 1) * 977;
      E.kind = E.state === 'explore' && !E.storm ? ['A', 'B', 'breath'][k] : E.state === 'camp' ? ['A', 'breath'][E.phrase % 2] : 'A';
      if (E.night && E.state === 'explore' && E.kind === 'B') E.kind = 'breath';
      E.plan = phrasePlan(T, T.prog, E.kind, seed);
      E.hunt = huntPlan(seed + 5);
    };

    /* ---- layer mix for the current state */
    E.mix = function (immediate) {
      var T = E.theme, m = MIX[E.state] || MIX.explore, now = ac.currentTime, o = {};
      LAYERS.forEach(function (k) { o[k] = m[k]; });
      if (E.state === 'explore' || E.state === 'camp') { o.choir = Math.max(o.choir, T.choir); if (!T.drum) o.perc = 0; if (T.drum === 2) o.perc = 0.25; }
      if (E.night && E.state === 'explore') { o.pluck *= 0.45; o.choir = Math.max(o.choir, 0.55); o.perc = 0; o.mel *= 0.8; }
      if (E.storm && E.state === 'explore') { o.pluck *= 0.3; o.choir = Math.min(1, o.choir + 0.25); o.ost = 0.3; o.mel *= 0.6; }
      if (!T.pl) o.pluck = 0;
      LAYERS.forEach(function (k) { var p = E.L[k].gain; E.L[k].target = o[k]; if (immediate) p.setValueAtTime(o[k], now); else { p.cancelScheduledValues(now); p.setValueAtTime(p.value, now); p.setTargetAtTime(o[k], now, E.state === 'battle' || E.state === 'victory' ? 0.5 : 1.8); } });
    };
    function on(k) { return E.L[k].target > 0.02; }

    /* ---- state + theme */
    E.setState = function (s, immediate) {
      if (s === E.state && !immediate) return;
      var prev = E.state; E.state = s; E.bar = 0; E.phrase++; E.vbar = 0;
      if (s === 'battle' || s === 'victory') E.next = Math.min(E.next, ac.currentTime + 0.06);   // hit immediately, not at the next bar
      if (s === 'battle' && prev !== 'battle' && !immediate) { var t = Math.max(ac.currentTime + 0.05, E.next); I.taiko(t, 1, 0.9); I.horn(t, E.theme.root + semi(E.theme.bmode, 0), 1.2, 1); I.horn(t, E.theme.root + 7, 1.2, 0.8); }
      E.rebuild(); E.mix(immediate);
      if (E.log) E.log('layer ' + s);
    };
    E.setTheme = function (id) {
      if (!THEMES[id] || id === E.themeId) return;
      E.themeId = id; E.theme = THEMES[id]; E.bar = 0; E.phrase++; E.rebuild(); E.mix();
      if (E.log) E.log('theme ' + id);
    };
    E.setNight = function (n) { if (n === E.night) return; E.night = n; E.mix(); if (E.log) E.log(n ? 'night' : 'day'); };
    E.setStorm = function (n) { if (n === E.storm) return; E.storm = n; E.mix(); };
    E.duckFor = function (amt, hold) { var p = E.duck.gain, now = ac.currentTime; p.cancelScheduledValues(now); p.setValueAtTime(p.value, now); p.setTargetAtTime(amt, now, 0.06); p.setTargetAtTime(1, now + (hold || 1.5), 0.9); };

    /* ---- one bar */
    function barParams() {
      var T = E.theme, st = E.state, mode = T.mode, prog = T.prog, bpm = T.bpm;
      if (st === 'battle') { mode = T.bmode; prog = BATTLE_PROG; bpm = clamp(T.bpm * 1.5, 112, 132); }
      else if (st === 'tension' || st === 'down') { mode = T.bmode; prog = TENSION_PROG; bpm = T.bpm; }
      else if (st === 'camp') bpm = T.bpm * 0.85;
      else if (st === 'victory') { mode = 'ionian'; prog = VICTORY_PROG; bpm = 96; }
      if (E.night && st === 'explore') bpm *= 0.9;
      return { T: T, mode: mode, prog: prog, beat: 60 / bpm, root: T.root };
    }
    function runLen(prog, bar) { var c = prog[bar % prog.length], n = 1; while (bar + n < 8 && prog[(bar + n) % prog.length] === c) n++; return n; }
    E.scheduleBar = function (t) {
      var P = barParams(), T = P.T, st = E.state, bar = E.bar, beat = P.beat, mode = P.mode, prog = P.prog, root = P.root, c = prog[bar % prog.length];
      var first = bar === 0 || prog[(bar - 1 + prog.length) % prog.length] !== c;
      // pads, bass and choir hold across repeated chords
      if (first) {
        var n = runLen(prog, bar), dur = n * 4 * beat, cut = T.cut * (E.night ? 0.7 : 1) * (st === 'tension' || st === 'down' ? 0.6 : 1);
        if (on('pad')) { I.pad(t, chord(mode, c, root, root - 2, root + 14), dur, st === 'battle' ? 0.8 : 1, cut); I.bass(t, chord(mode, c, root - 12, root - 15, root - 4)[0], dur, 1); }
        if (on('choir') && (st !== 'explore' || E.night || T.choir > 0.3 || E.kind === 'breath')) I.choir(t, chord(mode, c + (E.night ? 0 : 2), root + 12, root + 10, root + 24), dur, 1);
      }
      var tones = chord(mode, c, root + 12, root + 9, root + 24), i, s;
      if (st === 'explore' || st === 'camp' || st === 'victory') {
        // plucked arpeggios
        if (on('pluck') && T.pl) {
          var pat = st === 'camp' ? [0, 2, 1, 2] : E.night || E.kind === 'breath' ? [0, -1, -1, -1, 2, -1, -1, -1] : bar % 2 ? [0, 1, 2, 1, 3, 2, 1, 2] : [0, 2, 3, 2, 1, 2, 3, 1];
          if (st === 'victory') pat = bar === 3 ? [0, 1, 2, 3, 4, 5, 6, 7] : [];
          var stepB = 4 / (pat.length || 1); if (st === 'victory') stepB = 0.25;
          for (i = 0; i < pat.length; i++) { if (pat[i] < 0) continue; var pi = pat[i], m = tones[pi % 3] + 12 * Math.floor(pi / 3); I.pluck(t + i * stepB * beat + (Math.random() * 0.012), m, (i % 4 === 0 ? 0.9 : 0.65), T.pl); }
        }
        // melody
        if (on('mel') && st !== 'victory') {
          var whistle = T.mel === 'whistle' && !E.night, mb = root + (whistle ? 24 : T.mel === 'horn' ? 12 : 12) - (E.night && T.mel === 'whistle' ? 0 : 0);
          E.plan.forEach(function (nn) {
            if (nn.b < bar * 4 || nn.b >= bar * 4 + 4) return;
            if (E.night && Math.random() < 0.25) return;
            var mm = mb + semi(mode, nn.deg), tt = t + (nn.b - bar * 4) * beat, dd = nn.d * beat * 0.96;
            if (T.mel === 'horn') I.horn(tt, mm, dd, nn.v * 0.6, false, E.L.mel); else I.flute(tt, mm, dd, nn.v, whistle);
          });
        }
        if (on('perc') && st === 'explore' && E.kind !== 'breath' && !E.night) { if (T.drum === 2) { if (bar % 2 === 0) I.taiko(t, 0.35, 0.8); } else { I.frame(t, 0.55); I.frame(t + 2.5 * beat, 0.3); if (bar % 4 === 3) I.frame(t + 3.5 * beat, 0.25); } }
      }
      if (st === 'victory') {
        var vb = E.vbar || 0, hm = root + 12, V = [[[0, 1], [0, 0.5], [4, 0.5], [3, 1], [4, 1]], [[7, 1.5], [6, 0.5], [4, 1], [5, 1]], [[4, 1], [6, 1], [8, 2]], [[7, 4]]][vb] || [];
        var bb = 0; V.forEach(function (nn) { I.horn(t + bb * beat, hm + semi('ionian', nn[0]), nn[1] * beat * 0.95, 1); if (nn[1] >= 1) I.horn(t + bb * beat, hm + semi('ionian', nn[0] - 2), nn[1] * beat * 0.95, 0.6); bb += nn[1]; });
        if (vb === 0) { I.taiko(t, 1.2, 0.85); I.taiko(t + 2.5 * beat, 0.7, 1); }
        if (vb === 2) I.swell(t + 2 * beat, 2 * beat, 1);
        if (vb === 3) { I.taiko(t, 1, 0.8); I.horn(t, hm + semi('ionian', 4), 4 * beat, 0.7); I.horn(t, root + semi('ionian', 0), 6 * beat, 0.8); }
        E.vbar = vb + 1;
        if (E.vbar >= 4) { E.state = 'explore'; E.bar = -1; E.phrase++; E.rebuild(); E.mix(); if (E.log) E.log('layer explore (after victory)'); }
      }
      if (st === 'tension' || st === 'down') {
        if (on('ost')) for (i = 0; i < 4; i++) I.ost(t + i * beat, root - 12 + semi(mode, c), beat * 0.8, i === 0 ? 0.8 : 0.5);
        if (on('perc')) { I.frame(t, 0.6); I.frame(t + 0.75 * beat, 0.35); if (bar % 2) I.taiko(t + 2 * beat, 0.35, 0.7); }
        if (on('brass') && (bar === 0 || bar === 4)) { I.horn(t, root + semi(mode, c), 8 * beat, 0.7, true); I.horn(t, root + semi(mode, c + 4), 8 * beat, 0.5, true); }
        if (on('mel') && bar === 5) T.motif.slice(0, 3).forEach(function (nn, k) { I.flute(t + k * beat, root + 12 + semi(mode, nn[0]), beat * 0.9, 0.5, false); });
      }
      if (st === 'battle') {
        var R = root - 12 + semi(mode, c), O = [0, 0, 7, 0, 0, 7, 0, 12];
        if (on('ost')) for (i = 0; i < 8; i++) I.ost(t + i * 0.5 * beat, R + O[i], 0.45 * beat, i % 2 ? 0.6 : 0.9);
        if (on('perc')) {
          var TK = { 0: 1, 3: 0.5, 6: 0.75, 8: 0.9, 10: 0.45, 11: 0.6, 14: 0.7 };
          for (s = 0; s < 16; s++) {
            var ts = t + s * 0.25 * beat;
            if (bar % 4 === 3 && s >= 12) I.taiko(ts, 0.45 + (s - 12) * 0.12, 1.15);
            else if (TK[s]) I.taiko(ts, TK[s], s % 8 ? 1.1 : 0.85);
            if (s === 4 || s === 12) I.frame(ts, 0.7);
            if (s % 2 === 0 && E.cap > 40) I.shaker(ts, s % 4 ? 0.5 : 0.8);
          }
          if (bar % 8 === 7) I.swell(t + 2 * beat, 2 * beat, 0.8);
        }
        if (on('brass')) E.hunt.forEach(function (nn) {
          if (nn.b < bar * 4 || nn.b >= bar * 4 + 4) return;
          var tt = t + (nn.b - bar * 4) * beat, m = root + semi(mode, nn.deg), dd = nn.d * beat * (nn.stab ? 0.6 : 0.95);
          I.horn(tt, m, dd, nn.v); if (nn.d >= 1 && E.cap > 40) I.horn(tt, root + semi(mode, nn.deg - 2), dd, nn.v * 0.6);
        });
      }
      return 4 * beat;
    };
    /* schedule every bar that starts before now + ahead */
    E.tick = function (now, ahead) {
      if (E.next < now) E.next = now + 0.05;
      var guard = 0;
      while (E.next < now + ahead && guard++ < 64) {
        E.clockT = E.next; var d = E.scheduleBar(E.next); E.clockT = 0; E.next += d; E.bar++;
        if (E.bar >= 8) { E.bar = 0; E.phrase++; E.rebuild(); }
      }
    };
    E.rebuild(); E.mix(true);
    return E;
  }

  /* ---------------------------------------------------------------- creature voices (live context, 3D panned) */
  function Voices(ac, H, out, verbIn) {
    var V = { busy: 0 };
    function place(o) {   // o: {pan, dist, maxD}
      var near = clamp(1 - o.dist / (o.maxD || 220), 0, 1), lp = H.bq('lowpass', 900 + 9000 * near * near, 0.5), p = H.pan((o.pan || 0) * 0.85), g = H.gain(Math.pow(near, 1.3) * (o.vol || 1)), sv = H.gain(0.25 + 0.5 * (1 - near));
      if (o.behind) lp.frequency.value *= 0.6;
      H.chain(lp, p, g, out); g.connect(sv); sv.connect(verbIn); return lp;
    }
    var SHAPE = null;
    function shaper() { if (SHAPE) return SHAPE; var n = 1024, c = new Float32Array(n); for (var i = 0; i < n; i++) { var x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * 2.6); } return (SHAPE = c); }
    /* o: {size, dur, kind: roar|growl|snarl, el, pan, dist, behind} */
    V.roar = function (o) {
      if (V.busy > 3) return; V.busy++;
      var s = clamp(o.size || 2, 0.6, 6), kind = o.kind || 'roar', dur = o.dur || (kind === 'roar' ? 1.6 + s * 0.12 : kind === 'growl' ? 0.9 : 0.45);
      var t = ac.currentTime + Math.min(0.45, (o.dist || 0) / 340) + 0.02, end = t + dur + 0.3, f0 = clamp(118 / Math.sqrt(s), 34, 130) * (kind === 'snarl' ? 1.7 : kind === 'growl' ? 0.8 : 1) * (0.92 + Math.random() * 0.16);
      var dst = place(o), amp = H.gain(0), ws = ac.createWaveShaper(); ws.curve = shaper(); ws.oversample = 'none';
      var src = H.gain(0.5), o1 = H.osc('sawtooth', f0, t, end), o2 = H.osc('sawtooth', f0 * 1.49, t, end), o3 = H.osc('square', f0 * 0.5, t, end), g2 = H.gain(0.22), g3 = H.gain(0.35);
      o1.connect(src); H.chain(o2, g2, src); H.chain(o3, g3, src);
      // pitch contour + rough jitter
      [o1, o2, o3].forEach(function (x, i) { var k = [1, 1.49, 0.5][i], p = x.frequency; p.setValueAtTime(f0 * k * 0.78, t); p.linearRampToValueAtTime(f0 * k * 1.22, t + dur * 0.3); p.linearRampToValueAtTime(f0 * k * 0.62, t + dur); });
      var j1 = H.osc('sine', 27 + Math.random() * 9, t, end), j2 = H.osc('sawtooth', 6.3, t, end), jg = H.gain(f0 * 0.09), jg2 = H.gain(f0 * 0.05); H.chain(j1, jg, o1.frequency); H.chain(j2, jg2, o1.frequency); jg.connect(o3.frequency);
      if (kind === 'growl') { var am = H.osc('sine', 19 + Math.random() * 8, t, end), ag = H.gain(0.2); am.connect(ag); ag.connect(amp.gain); }
      var br = H.noise(t, end), bb = H.bq('bandpass', 1100 / Math.sqrt(s), 0.7), bg = H.gain(o.el === 'frost' ? 0.9 : 0.45); H.chain(br, bb, bg, ws);
      src.connect(ws);
      var mix = H.gain(1); mix.connect(amp); amp.connect(dst);
      var F = [[380, 1, 5], [900, 0.7, 6], [2300, 0.3, 7]], sc = 1 / Math.sqrt(s);
      F.forEach(function (fm, i) { var b = H.bq('bandpass', fm[0] * sc * 0.7, fm[2]), fg = H.gain(fm[1] * 2.2); b.frequency.setValueAtTime(fm[0] * sc * 0.6, t); b.frequency.linearRampToValueAtTime(fm[0] * sc * (1.25 + i * 0.1), t + dur * 0.35); b.frequency.linearRampToValueAtTime(fm[0] * sc * 0.7, t + dur); H.chain(ws, b, fg, mix); });
      var sub = H.osc('sine', f0 * 0.5, t, end), sg = H.gain(0.5); H.chain(sub, sg, mix);
      var pk = (kind === 'roar' ? 0.5 : kind === 'growl' ? 0.32 : 0.28) * (o.vol || 1), a = kind === 'roar' ? 0.16 : 0.05;
      amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(pk, t + a); amp.gain.linearRampToValueAtTime(pk * 0.85, t + dur * 0.7); amp.gain.linearRampToValueAtTime(0, t + dur);
      setTimeout(function () { V.busy--; }, (end - ac.currentTime) * 1000 + 50);
    };
    /* herd calls: kind low | bleat | chirp | honk | yip | moan */
    V.call = function (kind, o) {
      if (V.busy > 6) return; V.busy++;
      var t = ac.currentTime + Math.min(0.3, (o.dist || 0) / 340), dst = place(o), g = H.gain(0), end, f, x, i;
      g.connect(dst);
      if (kind === 'chirp') {
        f = (o.f || 2400) * (0.85 + Math.random() * 0.3); end = t + 0.5;
        for (i = 0; i < 2 + (Math.random() * 2 | 0); i++) { x = H.osc('sine', f, t + i * 0.13, t + i * 0.13 + 0.1); x.frequency.setValueAtTime(f, t + i * 0.13); x.frequency.exponentialRampToValueAtTime(f * 1.35, t + i * 0.13 + 0.08); var cg = H.gain(0); H.chain(x, cg, g); H.perc(cg, t + i * 0.13, 0.005, 0.12, 0.08); }
        g.gain.value = 1;
      } else {
        var dur = { low: 1.0, bleat: 0.55, honk: 0.3, yip: 0.22, moan: 2.6 }[kind] || 0.6; f = (o.f || { low: 110, bleat: 340, honk: 380, yip: 620, moan: 48 }[kind]) * (0.9 + Math.random() * 0.2); end = t + dur + 0.1;
        x = H.osc(kind === 'honk' ? 'square' : 'sawtooth', f, t, end); x.frequency.setValueAtTime(f * 0.9, t); x.frequency.linearRampToValueAtTime(f * (kind === 'yip' ? 1.5 : 1.1), t + dur * 0.35); x.frequency.linearRampToValueAtTime(f * 0.8, t + dur);
        var fa = kind === 'low' || kind === 'moan' ? [[480, 6], [850, 7]] : [[1100, 4], [2300, 5]], src = H.gain(1); x.connect(src);
        if (kind === 'bleat') { var am = H.osc('sine', 7 + Math.random() * 3, t, end), ag = H.gain(0.08); H.chain(am, ag, g.gain); }
        fa.forEach(function (F) { var b = H.bq('bandpass', F[0] * (kind === 'moan' ? 0.5 : 1), F[1]), fg = H.gain(2.4); H.chain(src, b, fg, g); });
        var pk = { low: 0.22, bleat: 0.16, honk: 0.14, yip: 0.13, moan: 0.35 }[kind] || 0.15;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(pk * (o.vol || 1), t + Math.min(0.12, dur * 0.25)); g.gain.linearRampToValueAtTime(0, t + dur);
      }
      setTimeout(function () { V.busy--; }, (end - ac.currentTime) * 1000 + 50);
    };
    return V;
  }

  /* ---------------------------------------------------------------- ambience (live) */
  var AMB = {   // biome id -> profile
    steppe: { day: ['whistler', 'warbler', 'dove', 'trill'], night: ['owl'], insD: 0.35, insN: 0.6 },
    glasswood: { day: ['thrush', 'warbler', 'trill'], night: ['owl', 'owl'], insD: 0.1, insN: 0.5 },
    rimefang: { day: ['hawk'], night: ['howl'], insD: 0, insN: 0, gust: 0.7 },
    rustbloom: { day: ['dove', 'hawk', 'whistler'], night: ['owl'], insD: 0.5, insN: 0.4, gust: 0.2 },
    emberfault: { day: [], night: [], insD: 0, insN: 0, lava: 0.6 },
    saltglare: { day: ['hawk'], night: [], insD: 0.15, insN: 0.1, gust: 0.3 },
    ossuary: { day: ['hawk'], night: ['howl'], insD: 0.05, insN: 0.2, gust: 0.35 },
    driftstone: { day: ['whistler', 'trill'], night: ['owl'], insD: 0.1, insN: 0.3, gust: 0.6 },
    mirelight: { day: ['thrush', 'dove'], night: ['frog', 'frog', 'owl'], insD: 0.4, insN: 0.95, frogs: 1 }
  };
  function Ambience(ac, H, out, verbIn, lite) {
    var A = {}, now0 = ac.currentTime;
    function bed() { var g = H.gain(0); g.connect(out); return g; }
    // insects: band-limited noise with a cicada pulse
    A.ins = bed(); (function () { var n = H.noise(now0), bp = H.bq('bandpass', 4800, 5), am = H.gain(0.5), l = H.osc('sine', 21, now0), lg = H.gain(0.5); H.chain(l, lg, am.gain); H.chain(n, bp, am, A.ins); A.insF = bp; A.insL = l; })();
    // water: low wash plus a babbling band
    A.water = bed(); (function () { var n = H.noise(now0, 0, true), lp = H.bq('lowpass', 750, 0.6), g1 = H.gain(0.9); H.chain(n, lp, g1, A.water);
      // babble: two static bands whose levels flutter (amplitude LFOs are cheap; modulated filter cutoffs are not)
      if (!lite) [[1100, 0.73], [1900, 2.3]].forEach(function (q) { var n2 = H.noise(now0), bp = H.bq('bandpass', q[0], 3), l1 = H.osc('sine', q[1], now0), lg1 = H.gain(0.3), g2 = H.gain(0.35); H.chain(l1, lg1, g2.gain); H.chain(n2, bp, g2, A.water); }); })();
    // lava: sub rumble with a slow heave
    A.lava = bed(); (function () { var n = H.noise(now0, 0, true), lp = H.bq('lowpass', 120, 1.5), g1 = H.gain(2.2), s = H.osc('sine', 31, now0), sg = H.gain(0.35), l = H.osc('sine', 0.17, now0), lg = H.gain(0.25), tr = H.gain(0.75); H.chain(l, lg, tr.gain); H.chain(n, lp, g1, tr); H.chain(s, sg, tr); tr.connect(A.lava); })();
    // snow: a soft, airy hiss (the whisper of flakes on fur and rock); ash: a dry low crackle bed
    A.snow = bed(); (function () { var n = H.noise(now0), bp = H.bq('bandpass', 2600, 0.8), l = H.osc('sine', 0.11, now0), lg = H.gain(0.3), am = H.gain(0.7); H.chain(l, lg, am.gain); H.chain(n, bp, am, A.snow); })();
    A.ash = bed(); (function () { var n = H.noise(now0, 0, true), lp = H.bq('lowpass', 420, 0.9), g1 = H.gain(1.4); H.chain(n, lp, g1, A.ash); })();
    // gust: a whistling band that wanders
    if (!lite) { A.gust = bed(); (function () { var n = H.noise(now0), bp = H.bq('bandpass', 760, 9), l2 = H.osc('sine', 0.23, now0), lg2 = H.gain(0.45), am = H.gain(0.55); H.chain(l2, lg2, am.gain); A.gustF = bp; H.chain(n, bp, am, A.gust); })(); }
    A.set = function (k, v) { var g = A[k]; if (!g) return; if (Math.abs((g._v || 0) - v) < 0.005) return; g._v = v; g.gain.setTargetAtTime(v, ac.currentTime, 1.2); };
    function one(o) { var p = H.pan(o.pan || 0), g = H.gain(o.vol == null ? 1 : o.vol), sv = H.gain(o.wet || 0.3); H.chain(p, g, out); g.connect(sv); sv.connect(verbIn); return p; }
    function chirp(dst, t, f0, f1, d, v, type) { var o = H.osc(type || 'sine', f0, t, t + d + 0.03), g = H.gain(0); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + d); H.chain(o, g, dst); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.02, d * 0.3)); g.gain.linearRampToValueAtTime(0, t + d); }
    /* one-shot nature calls */
    A.call = function (kind, pan, vol) {
      var t = ac.currentTime + 0.05, d = one({ pan: pan, vol: vol, wet: kind === 'owl' || kind === 'howl' || kind === 'hawk' ? 0.6 : 0.3 }), i, f;
      if (kind === 'warbler') { f = 3200 + Math.random() * 1400; for (i = 0; i < 7 + (Math.random() * 6 | 0); i++) { var ff = f * (0.8 + Math.random() * 0.45); chirp(d, t + i * 0.075, ff, ff * (0.8 + Math.random() * 0.5), 0.06, 0.05); } }
      else if (kind === 'thrush') { f = 1900 + Math.random() * 900; for (var ph = 0; ph < 3; ph++) for (i = 0; i < 3; i++) { var t0 = t + ph * 0.55 + i * 0.12, a = f * [1, 1.25, 0.9, 1.5][(ph + i) % 4]; chirp(d, t0, a, a * (i === 2 ? 0.75 : 1.1), 0.1, 0.05); } }
      else if (kind === 'dove') { f = 520 + Math.random() * 120; [[0, 0.45], [0.55, 0.25], [0.85, 0.6]].forEach(function (q) { chirp(d, t + q[0], f, f * 0.86, q[1], 0.07); }); }
      else if (kind === 'whistler') { f = 2700 + Math.random() * 500; chirp(d, t, f, f * 1.05, 0.25, 0.06); chirp(d, t + 0.3, f * 0.8, f * 0.68, 0.35, 0.06); }
      else if (kind === 'trill') { var o = H.osc('sine', 3900 + Math.random() * 600, t, t + 0.75), g = H.gain(0), am = H.osc('square', 28, t, t + 0.75), ag = H.gain(0.5), base = H.gain(0); H.chain(am, ag, base.gain); H.chain(o, base, g, d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.1); g.gain.linearRampToValueAtTime(0, t + 0.7); }
      else if (kind === 'hawk') { var hs = H.osc('sawtooth', 2500, t, t + 1.1), bp = H.bq('bandpass', 2200, 4), hg = H.gain(0); hs.frequency.setValueAtTime(2600, t); hs.frequency.linearRampToValueAtTime(2900, t + 0.15); hs.frequency.exponentialRampToValueAtTime(1500, t + 1.0); H.chain(hs, bp, hg, d); hg.gain.setValueAtTime(0, t); hg.gain.linearRampToValueAtTime(0.06, t + 0.08); hg.gain.linearRampToValueAtTime(0, t + 1.0); }
      else if (kind === 'owl') { f = 360 + Math.random() * 60; chirp(d, t, f, f * 0.92, 0.35, 0.09); chirp(d, t + 0.55, f * 1.02, f * 0.9, 0.22, 0.07); chirp(d, t + 0.85, f, f * 0.88, 0.5, 0.09); }
      else if (kind === 'howl') { var w = H.osc('sawtooth', 380, t, t + 2.6), wb = H.bq('bandpass', 700, 6), wg = H.gain(0); w.frequency.setValueAtTime(330, t); w.frequency.linearRampToValueAtTime(560, t + 0.7); w.frequency.linearRampToValueAtTime(470, t + 2.4); H.chain(w, wb, wg, d); wg.gain.setValueAtTime(0, t); wg.gain.linearRampToValueAtTime(0.07, t + 0.5); wg.gain.linearRampToValueAtTime(0, t + 2.5); }
      else if (kind === 'frog') { f = 120 + Math.random() * 90; var nP = 3 + (Math.random() * 5 | 0), fb = H.bq('bandpass', 650 + Math.random() * 300, 3); fb.connect(d); for (i = 0; i < nP; i++) { var fo = H.osc('square', f, t + i * 0.09, t + i * 0.09 + 0.06), fg = H.gain(0); H.chain(fo, fg, fb); H.perc(fg, t + i * 0.09, 0.005, 0.12, 0.05); } }
      else if (kind === 'pop') { var pn = H.noise(t, t + 0.25, true), pb = H.bq('lowpass', 300 + Math.random() * 300, 2), pg = H.gain(0); H.chain(pn, pb, pg, d); H.perc(pg, t, 0.005, 0.5, 0.2); }
      else if (kind === 'crackle') { var cb = H.bq('bandpass', 2400 + Math.random() * 2000, 1.5); cb.connect(d); for (i = 0; i < 3 + (Math.random() * 5 | 0); i++) { var ct = t + Math.random() * 0.35, cn = H.noise(ct, ct + 0.02), cg2 = H.gain(0); H.chain(cn, cg2, cb); H.perc(cg2, ct, 0.001, 0.12 + Math.random() * 0.1, 0.012); } }
      else if (kind === 'drip') { chirp(d, t, 1800 + Math.random() * 1600, 900, 0.04, 0.05); }
    };
    return A;
  }

  /* ---------------------------------------------------------------- live director */
  var live = null, LOG = [], startT = Date.now();
  function log(s) { LOG.push(((Date.now() - startT) / 1000).toFixed(1) + 's ' + s); if (LOG.length > 120) LOG.shift(); if (DW.audio && DW.audio.debug) console.log('[dw-audio] ' + s); }
  function K() { return window.OASIS && OASIS.Kit; }
  function tierCap() {
    var D = window.DWDBG, g = S('gfx', 'auto');
    try { if (D && D.PERF && (D.PERF.weak || D.PERF.level >= 3)) return 30; } catch (e) { /* ignore */ }
    return g === 'low' ? 30 : g === 'high' ? 52 : 40;
  }
  function build(ac) {
    var H = Kit(ac), lim = ac.createDynamicsCompressor(); lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 10; lim.attack.value = 0.004; lim.release.value = 0.25; lim.connect(ac.destination);
    var cap = tierCap(), lite = cap <= 30;
    var L = { ac: ac, H: H, lim: lim, music: H.gain(0), amb: H.gain(0), sfx: H.gain(0), cap: cap };
    L.music.connect(lim); L.amb.connect(lim); L.sfx.connect(lim);
    L.wverbIn = H.gain(0.8); L.wverb = H.reverb(lite ? 1.6 : 2.6, 0.5); var wr = H.gain(0.5); H.chain(L.wverbIn, L.wverb, wr, lim);
    L.E = Engine(ac, L.music, { cap: cap, verbSecs: lite ? 2.2 : 3.4, log: log });
    L.V = Voices(ac, H, L.sfx, L.wverbIn);
    L.A = Ambience(ac, H, L.amb, L.wverbIn, lite);
    log('audio started (cap ' + cap + ')');
    return L;
  }
  function setG(g, v) { if (Math.abs((g._v == null ? -1 : g._v) - v) < 0.002) return; g._v = v; g.gain.setTargetAtTime(v, g.context.currentTime, 0.12); }

  // chain a callback non-destructively; re-wraps if the owner reassigns it later
  function hook(obj, key, fn) {
    if (!obj) return; var cur = obj[key]; if (cur && cur.__dwa) return;
    var w = function () { var r = cur ? cur.apply(this, arguments) : undefined; try { fn.apply(null, arguments); } catch (e) { /* never break the game */ } return r; };
    w.__dwa = true; obj[key] = w;
  }

  var st = { theme: 'steppe', themeCand: null, themeT: 0, state: 'explore', battleUntil: 0, tensionUntil: 0, victoryUntil: 0, night: false, lastT: 0, ambT: 0, birdT: 3, nightT: 4, herdT: 3, lavaT: 2, dripT: 0, water: 0, lava: 0, prev: {}, hidden: false };
  function hpos() { var D = window.DWDBG; return D && D.hunter && D.hunter.pos; }
  function spatial(x, z) {
    var D = window.DWDBG, p = hpos(), yaw = D && D.cam ? D.cam.yaw || 0 : 0, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1;
    var rx = Math.cos(yaw), rz = -Math.sin(yaw), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    return { dist: d, pan: (dx * rx + dz * rz) / d, behind: (dx * fx + dz * fz) / d < -0.3 };
  }
  function onMonsterEvent(n, a, d, isV) {
    if (!live) return; var p = hpos(); if (!p || !a || !a.pos) return;
    var dist = a.pos.distanceTo(p), now = live.ac.currentTime;
    if (n === 'dead' && (isV || a.mon) && (isV || (d && d.by === 'player') || dist < 90)) {
      st.victoryUntil = now + 11; st.battleUntil = 0; st.tensionUntil = 0; st.state = 'victory'; live.E.setState('victory'); log('victory: ' + (isV ? 'Vharkhal' : a.sp && a.sp.name));
    }
    if (n === 'spotted' && (isV || a.mon) && dist < 160) { live.E.I.swell(now, 1.2, 0.8); live.E.I.taiko(now + 1.2, 0.9, 0.8); st.tensionUntil = now + 20; }
    if (n === 'clash' && dist < 200) st.tensionUntil = now + 25;
  }
  function onStrike(x, z) {
    if (!live) return; var p = hpos(); if (!p) return;
    var sp = spatial(x, z), H = live.H, ac = live.ac, near = clamp(1 - sp.dist / 260, 0.15, 1), t0 = ac.currentTime + Math.min(0.7, sp.dist / 340) + 0.25;
    for (var i = 0; i < 4; i++) {
      var t = t0 + i * (0.35 + Math.random() * 0.6), dur = 1.4 + Math.random() * 1.8, n = H.noise(t, t + dur + 0.1, true), lp = H.bq('lowpass', 260, 0.8), pn = H.pan(clamp(sp.pan + (Math.random() - 0.5) * 0.8, -1, 1)), g = H.gain(0);
      lp.frequency.setValueAtTime(320 - i * 40, t); lp.frequency.exponentialRampToValueAtTime(60, t + dur); H.chain(n, lp, g, pn, live.amb); var sv = H.gain(0.5); g.connect(sv); sv.connect(live.wverbIn);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(near * (0.9 - i * 0.17) * 2.2, t + 0.12 + Math.random() * 0.2); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    }
    if (sp.dist < 60) live.E.duckFor(0.6, 1.2);
  }

  function update() {
    try { tick(); } catch (e) { if (!update.err) { update.err = true; console.warn('[dw-audio] ' + (e && e.message)); } }
  }
  function tick() {
    var Kt = K(), D = window.DWDBG; if (!Kt || !Kt.audio || !D || !D.hunter) return;
    var ac = Kt.audio.ctx; if (!ac) return;
    if (!live) { if (ac.state !== 'running') return; live = build(ac); }
    // hooks (idempotent; main.js assigns its own handlers during boot)
    if (D.eco) hook(D.eco, 'onEvent', function (n, a, d) { onMonsterEvent(n, a, d, false); });
    if (D.mon) hook(D.mon, 'onEvent', function (n, d) { onMonsterEvent(n, D.mon, d, true); });
    if (DW.weather) hook(DW.weather, 'onStrike', onStrike);
    var now = ac.currentTime, hidden = document.hidden, c = D.ctx || {}, paused = !!c.paused;
    // volumes mirror the OASIS sliders
    var master = S('sound', true) === false || DW.audio.off ? 0 : S('volume', 0.7), hm = hidden || ac.state !== 'running' ? 0 : 1;
    setG(live.music, master * S('musicVolume', 0.5) * 0.9 * hm * (paused ? 0.55 : 1));
    setG(live.amb, master * S('ambienceVolume', 0.7) * hm * (paused ? 0.35 : 1));
    setG(live.sfx, master * S('sfxVolume', 0.8) * hm * (paused ? 0 : 1));
    if (hidden || ac.state !== 'running') { live.E.next = 0; return; }
    var h = D.hunter, p = h.pos, dtw = Math.min(1, Math.max(0, now - (st.lastT || now))); st.lastT = now;

    /* ---- what should the score be doing? */
    if (!paused) {
      var bi = DW.biomeAt ? DW.biomeAt(p.x, p.z) : 0, B = DW.BIOMES && DW.BIOMES[bi], id = B && THEMES[B.id] ? B.id : 'steppe';
      if (id !== st.theme) { if (st.themeCand !== id) { st.themeCand = id; st.themeT = now; } else if (now - st.themeT > 2.5 || !live.started) { st.theme = id; live.E.setTheme(id); } }
      var engaged = false, nearest = 1e9, roarFrom = null;
      var mons = (D.eco && D.eco.monsters) || [];
      for (var i = 0; i < mons.length; i++) {
        var m = mons[i]; if (!m || !m.alive || m.dormant || !m.pos) continue;
        var d = m.pos.distanceTo(p); if (d < nearest) nearest = d;
        // a monster hunting / attacking / roaring at the hunter means battle; two monsters clashing nearby is only tension
        if (d < 95 && m.spotted && (m.state === 'hunt' || m.state === 'attack' || m.state === 'roar')) engaged = true;
        else if (d < 140 && m.state === 'clash') st.tensionUntil = Math.max(st.tensionUntil, now + 8);
        voiceWatch(m, m.id || ('m' + i), d, m.scale || (m.sp && m.sp.size) || 2, m.sp && m.sp.element);
      }
      var X = D.mon;
      if (X && X.alive && X.pos) { var dv = X.pos.distanceTo(p); if (dv - 30 < nearest) nearest = dv - 30; if (dv < 120 && (X.state === 'hunt' || X.state === 'attack' || X.state === 'roar')) engaged = true; voiceWatch(X, 'vharkhal', dv, 3.6, 'storm'); }
      if (engaged) st.battleUntil = now + 7;
      if (nearest < 120) st.tensionUntil = Math.max(st.tensionUntil, now + 5);
      var want = h.state === 'dead' ? 'down' : now < st.victoryUntil && !engaged ? 'victory' : now < st.battleUntil ? 'battle' : now < st.tensionUntil ? 'tension' : DW.nearCamp && DW.nearCamp(p.x, p.z, 42) ? 'camp' : 'explore';
      if (want === 'victory') { if (live.E.state !== 'victory' && live.E.state !== 'explore') live.E.setState('explore'); }
      else if (want !== live.E.state) live.E.setState(want);
      st.state = want;
      var T = DW.time || {}, night = st.night ? (T.night || 0) > 0.42 : (T.night || 0) > 0.58; st.night = night; live.E.setNight(night);
      live.E.setStorm(!!(DW.weather && DW.weather.tempest));
      live.started = true;
    }
    // a muted bus schedules nothing (no CPU spent on silence)
    if (live.music._v > 0.001) live.E.tick(now, 0.7); else live.E.next = 0;
    if (!paused && live.amb._v + live.sfx._v > 0.001) ambience(now, dtw, p);
  }

  /* roar / growl detection by watching state flags (no edits to the monster code) */
  function voiceWatch(m, key, d, size, el) {
    var pv = st.prev[key] || (st.prev[key] = {}), now = live.ac.currentTime;
    if (d < 230) {
      var roared = !!m.roared, rr = m.roaredRecently || 0;
      if ((roared && !pv.roared) || (rr > (pv.rr || 0) + 5)) { var s = spatial(m.pos.x, m.pos.z); s.size = size; s.kind = 'roar'; s.el = el; s.maxD = 260; live.V.roar(s); live.E.duckFor(0.35, 1.8); }
      if (m.state === 'attack' && pv.state !== 'attack' && d < 110 && Math.random() < 0.6) { var s2 = spatial(m.pos.x, m.pos.z); s2.size = size; s2.kind = Math.random() < 0.5 ? 'growl' : 'snarl'; s2.maxD = 160; s2.vol = 0.8; live.V.roar(s2); }
      if (m.enraged && !pv.enraged) live.E.duckFor(0.5, 1.2);
      pv.roared = roared; pv.rr = rr;
    }
    pv.state = m.state; pv.enraged = !!m.enraged; pv.t = now;
  }

  function ambience(now, dt, p) {
    var A = live.A, D = window.DWDBG, T = DW.time || { day: 1, night: 0 }, W = DW.weather || {}, look = W.look || {}, B = DW.BIOMES && DW.BIOMES[DW.biomeAt(p.x, p.z)], P = AMB[B && B.id] || AMB.steppe;
    var day = T.day == null ? 1 : T.day, night = T.night || 0, storm = look.dust || 0, sw = W.stormW || {};
    st.ambT -= dt;
    if (st.ambT <= 0) {
      st.ambT = 1;
      // terrain probes: water and lava around the hunter
      var wsum = 0, lmax = 0, R = [8, 22, 45];
      for (var r = 0; r < 3; r++) for (var k = 0; k < 6; k++) {
        var a = k / 6 * Math.PI * 2 + r, x = p.x + Math.cos(a) * R[r], z = p.z + Math.sin(a) * R[r];
        if (DW.height && DW.height(x, z) < (DW.WATER == null ? -3.5 : DW.WATER)) wsum += [0.4, 0.22, 0.1][r];
        if (DW.lava) lmax = Math.max(lmax, DW.lava(x, z) * [1, 0.7, 0.4][r]);
      }
      st.water = clamp(wsum / 2.2, 0, 1); st.lava = clamp(lmax + (P.lava || 0) * 0.5, 0, 1);
      var calm = 1 - storm * 0.8;
      A.set('ins', (P.insD * day + P.insN * night) * calm * 0.05);
      if (A.insF) { A.insF.frequency.setTargetAtTime(night > 0.5 ? 5400 : 4300, now, 2); A.insL.frequency.setTargetAtTime(night > 0.5 ? 31 : 17, now, 2); }
      A.set('water', st.water * 0.32);
      A.set('lava', st.lava * 0.5);
      A.set('snow', clamp((sw.snow || 0) * (0.2 + storm), 0, 1) * 0.045);
      A.set('ash', clamp((sw.ash || 0) * (0.15 + storm), 0, 1) * 0.07);
      if (A.gust) A.set('gust', clamp((P.gust || 0) * 0.5 + storm * 0.6 + (sw.snow || 0) * 0.3, 0, 1) * 0.05 * (look.wind != null ? 0.5 + look.wind : 1));
    }
    var quiet = storm > 0.5 ? 0.25 : 1;
    st.birdT -= dt;
    if (st.birdT <= 0) { st.birdT = (1.8 + Math.random() * 5) / quiet; if (day > 0.4 && P.day.length && Math.random() < quiet) A.call(pick(Math.random, P.day), Math.random() * 2 - 1, 0.6 + Math.random() * 0.5); }
    st.nightT -= dt;
    if (st.nightT <= 0) { st.nightT = (P.frogs ? 0.8 : 4) + Math.random() * 6; if (night > 0.5 && P.night.length) A.call(pick(Math.random, P.night), Math.random() * 2 - 1, 0.5 + Math.random() * 0.5); else if (night > 0.5 && st.water > 0.3 && Math.random() < 0.5) A.call('frog', Math.random() * 2 - 1, 0.5); }
    st.lavaT -= dt;
    if (st.lavaT <= 0) { st.lavaT = 0.4 + Math.random() * 1.8; if (st.lava > 0.25) A.call('pop', Math.random() * 2 - 1, st.lava * 0.9); if ((sw.ash || 0) * (0.3 + storm) > 0.35) A.call('crackle', Math.random() * 2 - 1, 0.5 + storm * 0.4); }
    st.dripT -= dt;
    if (st.dripT <= 0) { st.dripT = 0.12 + Math.random() * 0.3; if (storm * (sw.rain || 0) > 0.3) A.call('drip', Math.random() * 2 - 1, 0.6); }
    // herd calls from nearby small game
    st.herdT -= dt;
    if (st.herdT <= 0 && D && D.eco && D.eco.animals) {
      st.herdT = 1.2 + Math.random() * 3;
      var an = D.eco.animals, cand = null, best = 0;
      for (var q = 0, tries = 0; q < an.length && tries < 40; q++) {
        var b = an[(Math.random() * an.length) | 0]; tries++;
        if (!b || !b.alive || b.mon || !b.sp || !b.pos) continue;
        var role = b.sp.role; if (role === 'school' || role === 'swarm' || role === 'drift') continue;
        var dd = b.pos.distanceTo(p), lim = role === 'titan' ? 420 : 90; if (dd > lim) continue;
        var panic = b.group && b.group.panic > 0.4, sc = (panic ? 2 : 1) * (1 - dd / lim) + Math.random() * 0.3;
        if (sc > best) { best = sc; cand = b; }
      }
      if (cand) {
        var sp = cand.sp, sz = sp.size || 1, kind = sp.role === 'titan' ? 'moan' : sp.flies || sp.role === 'flock' ? (sz > 1.2 ? 'honk' : 'chirp') : sp.role === 'pack' ? 'yip' : sz > 1.6 ? 'low' : sz > 0.6 ? 'bleat' : 'chirp';
        var o = spatial(cand.pos.x, cand.pos.z); o.maxD = sp.role === 'titan' ? 520 : 110; o.vol = cand.group && cand.group.panic > 0.4 ? 1.1 : 0.8;
        if (kind === 'low' || kind === 'bleat') o.f = (kind === 'low' ? 130 : 360) / Math.sqrt(Math.max(0.5, sz));
        live.V.call(kind, o);
        if (cand.group && cand.group.panic > 0.4) st.herdT *= 0.4;
      }
    }
  }

  /* ---------------------------------------------------------------- offline render for tests: returns peak / RMS */
  function render(id, state, secs, night, opt) {
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OAC) return Promise.reject(new Error('no OfflineAudioContext'));
    opt = opt || {}; secs = secs || 20; var sr = 44100, oc = new OAC(2, Math.ceil(sr * secs), sr);
    var E = Engine(oc, oc.destination, { cap: opt.cap || 64, verbSecs: opt.verbSecs });
    E.themeId = null; E.setTheme(id || 'steppe'); E.night = !!night; E.setState(state || 'explore', true); E.next = 0.05;
    // schedule like the live loop does (a short window ahead), so the render cost matches real-time cost
    E.tick(0, 1);
    var step = 0.5;
    function arm(t) { if (t >= secs - 0.01) return; oc.suspend(t).then(function () { E.tick(t, 1); arm(t + step); oc.resume(); }); }
    if (oc.suspend) arm(step); else E.tick(0, secs);
    return oc.startRendering().then(function (buf) {
      var pk = 0, ss = 0, n = 0;
      for (var c = 0; c < buf.numberOfChannels; c++) { var d = buf.getChannelData(c); for (var i = 0; i < d.length; i++) { var v = d[i]; if (v < 0) v = -v; if (v > pk) pk = v; ss += d[i] * d[i]; n++; } }
      var rms = Math.sqrt(ss / n);
      return { theme: id, state: state || 'explore', night: !!night, peak: +pk.toFixed(3), rms: +rms.toFixed(4), peakDb: +(20 * Math.log10(pk + 1e-9)).toFixed(1), rmsDb: +(20 * Math.log10(rms + 1e-9)).toFixed(1) };
    });
  }

  DW.audio = {
    THEMES: THEMES, log: LOG, debug: false, render: render,
    info: function () {
      if (!live) { var a = K() && K().audio && K().audio.ctx; return { started: false, ctx: a ? a.state : 'none' }; }
      var E = live.E, L = {}; LAYERS.forEach(function (k) { L[k] = +E.L[k].gain.value.toFixed(2); });
      return { started: true, ctx: live.ac.state, theme: E.themeId, state: E.state, want: st.state, night: E.night, storm: E.storm, kind: E.kind, bar: E.bar, phrase: E.phrase, voices: E.voices(), cap: E.cap, layers: L,
        amb: { ins: +(live.A.ins._v || 0).toFixed(3), water: +(live.A.water._v || 0).toFixed(3), lava: +(live.A.lava._v || 0).toFixed(3), snow: +(live.A.snow._v || 0).toFixed(3), ash: +(live.A.ash._v || 0).toFixed(3), gust: live.A.gust ? +(live.A.gust._v || 0).toFixed(3) : 0 },
        bus: { music: +(live.music._v || 0).toFixed(2), amb: +(live.amb._v || 0).toFixed(2), sfx: +(live.sfx._v || 0).toFixed(2) } };
    },
    /* test hooks */
    roar: function (size, kind) { if (!live) return false; live.V.roar({ size: size || 3, kind: kind || 'roar', dist: 20, pan: 0.3, maxD: 200 }); live.E.duckFor(0.35, 1.8); return true; },
    call: function (kind) { if (!live) return false; if (/^(low|bleat|chirp|honk|yip|moan)$/.test(kind)) live.V.call(kind, { dist: 20, pan: -0.3, maxD: 110 }); else live.A.call(kind, 0, 1); return true; },
    victory: function () { if (!live) return false; st.victoryUntil = live.ac.currentTime + 11; live.E.setState('victory'); return true; }
  };

  // a hidden tab costs no audio CPU: suspend the shared context, and resume it only if we were the ones who suspended it
  document.addEventListener('visibilitychange', function () {
    try {
      if (!live) return; var ac = live.ac;
      if (document.hidden) { if (ac.state === 'running') { live.susp = true; ac.suspend(); } }
      else if (live.susp) { live.susp = false; live.E.next = 0; ac.resume(); }
    } catch (e) { /* ignore */ }
  });
  setInterval(update, 110);
})();
