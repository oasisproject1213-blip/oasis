/* Procedural sound (WebAudio, no files): rain bed, city hum, distant traffic, sirens,
   train pass-bys, wet footsteps, an engine that follows rpm and throttle, turbo whine,
   tyre squeal, hover hum, wind, impacts, doors and UI blips, and a soft synth pad. */
namespace ND {
  export interface AudioState { rain: number; traffic: number; inCar: boolean; cockpit: boolean; rpm: number; throttle: number; speed: number; skid: number; nitro: boolean; hover: number; train: number; }
  export class Sound {
    ctx: AudioContext | null = null;
    private master!: GainNode; private amb!: GainNode; private sfx!: GainNode; private mus!: GainNode;
    private noise!: AudioBuffer; private brown!: AudioBuffer;
    private rainG!: GainNode; private roofG!: GainNode; private humG!: GainNode; private trafG!: GainNode; private trafF!: BiquadFilterNode;
    private eng: OscillatorNode[] = []; private engF!: BiquadFilterNode; private engG!: GainNode; private turbo!: OscillatorNode; private turboG!: GainNode;
    private skidG!: GainNode; private hovO!: OscillatorNode; private hovG!: GainNode; private windG!: GainNode; private windF!: BiquadFilterNode; private trainG!: GainNode;
    ambientOn = true; musicOn = true; volume = 0.8;
    private nextEvent = 4; private chordT = 0; private pad: OscillatorNode[] = []; private padF!: BiquadFilterNode;

    start(): void {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AC = (window as any).AudioContext || (window as any).webkitAudioContext; if (!AC) return;
      const c: AudioContext = new AC(); this.ctx = c;
      this.master = c.createGain(); this.master.gain.value = this.volume;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      this.master.connect(comp); comp.connect(c.destination);
      this.amb = c.createGain(); this.amb.connect(this.master);
      this.sfx = c.createGain(); this.sfx.connect(this.master);
      this.mus = c.createGain(); this.mus.gain.value = 0.0; this.mus.connect(this.master);
      // noise buffers
      const n = c.sampleRate * 2; this.noise = c.createBuffer(1, n, c.sampleRate); this.brown = c.createBuffer(1, n, c.sampleRate);
      const d = this.noise.getChannelData(0), b = this.brown.getChannelData(0); let last = 0;
      for (let i = 0; i < n; i++) { d[i] = Math.random() * 2 - 1; last = (last + 0.02 * d[i]) / 1.02; b[i] = last * 3.5; }
      const loop = (buf: AudioBuffer) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random() * 1.5); return s; };
      const chain = (src: AudioNode, ...nodes: AudioNode[]) => { let p = src; for (const nd of nodes) { p.connect(nd); p = nd; } return p; };
      const filt = (type: BiquadFilterType, f: number, q = 0.7) => { const x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
      const gain = (v: number) => { const g = c.createGain(); g.gain.value = v; return g; };
      // rain bed + roof patter (heard in the cockpit)
      this.rainG = gain(0); chain(loop(this.noise), filt('highpass', 500), filt('lowpass', 6500), this.rainG).connect(this.amb);
      this.roofG = gain(0); chain(loop(this.noise), filt('bandpass', 2600, 0.6), this.roofG).connect(this.amb);
      // city hum + distant traffic
      this.humG = gain(0.22); chain(loop(this.brown), filt('lowpass', 180), this.humG).connect(this.amb);
      this.trafF = filt('bandpass', 420, 0.8); this.trafG = gain(0); chain(loop(this.brown), this.trafF, this.trafG).connect(this.amb);
      this.trainG = gain(0); chain(loop(this.brown), filt('bandpass', 900, 1.2), this.trainG).connect(this.amb);
      // engine: three detuned oscillators through a soft clipper and a throttle-opened filter
      const shaper = c.createWaveShaper(); const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(x * 2.2); } shaper.curve = curve;
      this.engF = filt('lowpass', 700, 2); this.engG = gain(0);
      for (const [type, mul] of [['sawtooth', 1], ['square', 0.5], ['sawtooth', 2.01]] as [OscillatorType, number][]) { const o = c.createOscillator(); o.type = type; o.frequency.value = 40 * mul; (o as any)._mul = mul; o.connect(shaper); o.start(); this.eng.push(o); }
      chain(shaper, this.engF, this.engG).connect(this.sfx);
      this.turbo = c.createOscillator(); this.turbo.type = 'sine'; this.turboG = gain(0); chain(this.turbo, this.turboG).connect(this.sfx); this.turbo.start();
      this.skidG = gain(0); chain(loop(this.noise), filt('bandpass', 1300, 4), this.skidG).connect(this.sfx);
      this.hovO = c.createOscillator(); this.hovO.type = 'triangle'; this.hovO.frequency.value = 95; this.hovG = gain(0); chain(this.hovO, filt('lowpass', 600), this.hovG).connect(this.sfx); this.hovO.start();
      this.windF = filt('lowpass', 400); this.windG = gain(0); chain(loop(this.noise), this.windF, this.windG).connect(this.sfx);
      // synth pad
      this.padF = filt('lowpass', 900, 0.5); this.padF.connect(this.mus);
      for (let i = 0; i < 4; i++) { const o = c.createOscillator(); o.type = 'sawtooth'; o.detune.value = (i - 1.5) * 9; const g = gain(0.05); o.connect(g); g.connect(this.padF); o.start(); this.pad.push(o); }
      this.chord(0);
    }
    private chord(k: number): void {
      if (!this.ctx) return;
      const roots = [[220, 261.6, 329.6, 392], [196, 246.9, 293.7, 370], [174.6, 220, 261.6, 329.6], [207.7, 261.6, 311.1, 392]][k % 4];
      this.pad.forEach((o, i) => o.frequency.setTargetAtTime(roots[i] / 2, this.ctx!.currentTime, 1.5));
    }
    setVolume(v: number): void { this.volume = v; if (this.master) this.master.gain.value = v; }

    update(dt: number, s: AudioState): void {
      const c = this.ctx; if (!c) return;
      const t = c.currentTime, k = (g: AudioParam, v: number, tc = 0.12) => g.setTargetAtTime(v, t, tc);
      const amb = this.ambientOn ? 1 : 0;
      k(this.rainG.gain, amb * s.rain * (s.cockpit ? 0.15 : 0.32));
      k(this.roofG.gain, amb * s.rain * (s.cockpit ? 0.12 : 0));
      k(this.humG.gain, amb * 0.2);
      k(this.trafG.gain, amb * (0.05 + s.traffic * 0.22)); k(this.trafF.frequency, 380 + Math.sin(t * 0.3) * 120, 0.5);
      k(this.trainG.gain, amb * s.train * 0.5);
      k(this.mus.gain, this.musicOn ? 0.5 : 0, 1);
      this.chordT += dt; if (this.chordT > 12) { this.chordT = 0; this.chord(Math.floor(t / 12)); }
      // engine
      const on = s.inCar ? 1 : 0;
      const f = 32 + (s.rpm / 8300) * 150;
      this.eng.forEach((o) => k(o.frequency, f * (o as any)._mul, 0.04));
      k(this.engF.frequency, 300 + s.throttle * 2600 + (s.rpm / 8300) * 900, 0.05);
      k(this.engG.gain, on * (0.07 + s.throttle * 0.11) * (1 - s.hover * 0.7) * (s.cockpit ? 1 : 0.8), 0.05);
      k(this.turbo.frequency, 1800 + s.rpm * 0.35, 0.05); k(this.turboG.gain, on * (s.nitro ? 0.05 : s.throttle * 0.008), 0.08);
      k(this.skidG.gain, on * clamp(s.skid, 0, 1) * 0.28, 0.05);
      k(this.hovO.frequency, 85 + s.speed * 1.2, 0.1); k(this.hovG.gain, on * s.hover * 0.16, 0.2);
      k(this.windF.frequency, 300 + s.speed * 40, 0.2); k(this.windG.gain, clamp(s.speed / 60, 0, 1) * 0.18 * (s.cockpit ? 0.4 : 1), 0.2);
      // distant city events
      this.nextEvent -= dt;
      if (this.nextEvent <= 0 && this.ambientOn) { this.nextEvent = 6 + Math.random() * 14; if (Math.random() < 0.45) this.siren(); else this.horn(); }
    }
    private env(node: AudioNode, a: number, peak: number, d: number): GainNode {
      const c = this.ctx!, g = c.createGain(), t = c.currentTime;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0005, t + a + d);
      node.connect(g); return g;
    }
    private burst(f: number, q: number, peak: number, dur: number, type: BiquadFilterType = 'bandpass', bus?: AudioNode): void {
      const c = this.ctx; if (!c) return;
      const s = c.createBufferSource(); s.buffer = this.noise; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      s.connect(fl); this.env(fl, 0.003, peak, dur).connect(bus || this.sfx); s.start(c.currentTime, Math.random()); s.stop(c.currentTime + dur + 0.05);
    }
    private tone(f0: number, f1: number, peak: number, dur: number, type: OscillatorType = 'sine', bus?: AudioNode): void {
      const c = this.ctx; if (!c) return;
      const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, c.currentTime); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), c.currentTime + dur);
      this.env(o, 0.005, peak, dur).connect(bus || this.sfx); o.start(); o.stop(c.currentTime + dur + 0.05);
    }
    step(wet: number, sprint: boolean): void { this.burst(sprint ? 900 : 700, 1.2, 0.12, 0.07, 'bandpass'); if (wet > 0.2) this.burst(3200, 0.8, 0.06 * wet, 0.12, 'highpass'); }
    impact(k: number): void { this.burst(140, 0.8, Math.min(0.7, k * 0.06), 0.35, 'lowpass'); this.burst(2400, 1.5, Math.min(0.3, k * 0.03), 0.25); }
    door(): void { this.burst(240, 1, 0.35, 0.18, 'lowpass'); setTimeout(() => this.burst(900, 2, 0.12, 0.06), 140); }
    ui(): void { this.tone(1400, 1900, 0.05, 0.06, 'triangle'); }
    beep(f: number): void { this.tone(f, f, 0.08, 0.09, 'square'); }
    vend(): void { this.tone(880, 1320, 0.07, 0.1, 'triangle'); setTimeout(() => this.burst(200, 1, 0.4, 0.2, 'lowpass'), 420); setTimeout(() => this.burst(4000, 2, 0.06, 0.4, 'highpass'), 700); }
    sizzle(): void { this.burst(5000, 0.6, 0.12, 1.2, 'highpass'); }
    nitroKick(): void { this.burst(600, 0.7, 0.25, 0.5, 'lowpass'); this.tone(300, 900, 0.06, 0.4, 'sawtooth'); }
    hoverToggle(up: boolean): void { this.tone(up ? 120 : 420, up ? 420 : 110, 0.12, 0.9, 'sawtooth'); }
    private siren(): void { const c = this.ctx; if (!c) return; const o = c.createOscillator(); o.type = 'triangle'; const lfo = c.createOscillator(); lfo.frequency.value = 0.6; const lg = c.createGain(); lg.gain.value = 180; lfo.connect(lg); lg.connect(o.frequency); o.frequency.value = 760; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400; o.connect(f); this.env(f, 1.5, 0.025, 4).connect(this.amb); o.start(); lfo.start(); o.stop(c.currentTime + 6); lfo.stop(c.currentTime + 6); }
    private horn(): void { this.tone(330, 320, 0.03, 0.5, 'sawtooth', this.amb); }
  }
}
