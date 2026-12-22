/* Everything outside the 3D view: loading screen, main menu, the city-control dashboard,
   settings, controls guide, the info-kiosk city guide, the arcade mini-game and the
   paused overlay. Every button here is wired to a real action. */
namespace ND {
  const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
  const TIPS = [
    'Hold Space while turning to kick the tail out.',
    'Vending machines charge your sprint for 30 seconds.',
    'Press H in the car to lift off. Space climbs, Ctrl or Q descends.',
    'Info kiosks show the whole city map.',
    'C cycles cockpit, chase, cinematic and top-down cameras.',
    'Every seed builds a different city.',
    'The highway ramps rise from the middle of the boulevards.'
  ];
  const DISTRICT_TEXT = [
    'Glass towers, the Arcology and the biggest screens in the city. The elevated highway rings it.',
    'Packed shopfronts, food stalls and hanging signs. The best part of the city on foot.',
    'Residential towers with thousands of lit windows and quiet alleys between them.',
    'Warehouses, steam vents and the rail line along the edge of the city.'
  ];
  type ModalId = 'settings' | 'controls' | 'guide' | 'arcade';

  export class Panels {
    private tipI = 0; private tipT = 0;
    private dashOpen = false;
    private arc = { on: false, x: 0, dir: 1, speed: 0.55, g0: 0.4, gw: 0.18, score: 0, best: 0, raf: 0, last: 0 };

    constructor(private g: Game) {
      try { this.arc.best = Number(localStorage.getItem('neon-district.arcade') || 0) || 0; } catch (_) { /* ignore */ }
      this.bindMenu(); this.bindDash(); this.bindSettings(); this.bindModals(); this.bindArcade();
      this.syncDash(); this.syncSettings();
    }

    /* ---------- loading + menu ---------- */
    loading(on: boolean, k: number, label: string): void {
      const el = $('loading');
      if (on) { el.classList.add('show'); el.classList.remove('fade'); }
      else { el.classList.add('fade'); setTimeout(() => { if (!this.g.busy) el.classList.remove('show'); }, 450); }
      $('load-bar').style.width = Math.round(clamp(k, 0, 1) * 100) + '%';
      $('load-step').textContent = label;
      const now = performance.now();
      if (now - this.tipT > 2600) { this.tipT = now; $('load-tip').textContent = TIPS[this.tipI++ % TIPS.length]; }
    }
    menu(on: boolean): void {
      $('menu').classList.toggle('show', on);
      if (on) { ($('seed-in') as HTMLInputElement).value = this.g.params.seed; this.closeModals(); this.toggleDash(false); $('paused').classList.add('hidden'); }
    }
    private bindMenu(): void {
      const g = this.g, seed = $<HTMLInputElement>('seed-in');
      seed.value = g.params.seed;
      $('btn-play').addEventListener('click', () => { g.sound.start(); g.sound.ui(); g.play(); });
      $('btn-dice').addEventListener('click', () => { seed.value = randomSeed(); g.sound.start(); g.sound.ui(); });
      $('btn-gen').addEventListener('click', () => { g.sound.start(); g.sound.ui(); this.regen(seed.value); });
      seed.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.regen(seed.value); });
      $('btn-controls').addEventListener('click', () => this.openModal('controls'));
      $('btn-settings').addEventListener('click', () => this.openModal('settings'));
      // paused overlay
      $('pz-dash').addEventListener('click', () => { $('paused').classList.add('hidden'); this.toggleDash(true); });
      $('pz-settings').addEventListener('click', () => this.openModal('settings'));
      $('pz-controls').addEventListener('click', () => this.openModal('controls'));
      $('pz-menu').addEventListener('click', () => { $('paused').classList.add('hidden'); g.toMenu(); });
      $('paused').addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button')) return; $('paused').classList.add('hidden'); g.input.lock(); });
      g.canvas.addEventListener('click', () => { if (g.playing && !g.input.locked && !this.modalOpen()) { g.sound.start(); if (this.dashOpen) this.toggleDash(false); g.input.lock(); } });
    }
    private regen(seed: string): void {
      const s = (seed || '').trim().toUpperCase().slice(0, 24) || randomSeed();
      this.g.generate(s).then(() => { this.g.hud.toast('City ' + s + ' generated: ' + this.g.city.buildings.buildings.length + ' buildings', 3); ($('seed-in') as HTMLInputElement).value = s; ($('d-seed') as HTMLInputElement).value = s; });
    }

    /** pointer lock lost: offer the paused overlay unless a panel took the mouse */
    lockChanged(locked: boolean): void {
      if (locked) { $('paused').classList.add('hidden'); return; }
      if (this.g.playing && !this.modalOpen() && !this.dashOpen) $('paused').classList.remove('hidden');
    }

    /* ---------- dashboard ---------- */
    toggleDash(open = !this.dashOpen): void {
      this.dashOpen = open;
      $('dash').classList.toggle('open', open);
      if (open) { this.g.input.unlock(); $('paused').classList.add('hidden'); this.syncDash(); }
      else if (this.g.playing && !this.modalOpen()) this.g.input.lock();
    }
    syncDash(): void {
      const p = this.g.params;
      ($('d-seed') as HTMLInputElement).value = p.seed;
      const sl: [string, number][] = [['d-dens', p.density], ['d-hv', p.heightVar], ['d-neon', p.neon], ['d-rain', p.rain], ['d-fog', p.fog], ['d-traf', p.traffic], ['d-peds', p.peds]];
      for (const [id, v] of sl) { const el = $<HTMLInputElement>(id); el.value = String(v); this.out(el); }
      const tg: [string, boolean][] = [['t-fly', p.fly], ['t-traf', p.traf], ['t-peds', p.pedsOn], ['t-rain', p.rainOn], ['t-amb', p.amb]];
      for (const [id, v] of tg) $<HTMLInputElement>(id).checked = v;
      this.seg('d-day', p.day ? 'day' : 'night');
      document.querySelectorAll('#v-paint button').forEach((b, i) => b.classList.toggle('on', i === p.paint));
      document.querySelectorAll('#v-accent button').forEach((b, i) => b.classList.toggle('on', i === p.accent));
    }
    private out(el: HTMLInputElement): void {
      const b = el.parentElement!.querySelector('b'); if (!b) return;
      const v = Number(el.value);
      b.textContent = el.id === 's-fov' ? v + '°' : el.id === 's-sens' ? v.toFixed(2) + '×' : Math.round(v * 100) + '%';
    }
    private seg(id: string, v: string): void { $(id).querySelectorAll('button').forEach((b) => b.classList.toggle('on', (b as HTMLElement).dataset.v === v)); }
    private bindDash(): void {
      const g = this.g, p = g.params;
      $('dash-btn').addEventListener('click', () => this.toggleDash());
      $('dash-x').addEventListener('click', () => this.toggleDash(false));
      const seed = $<HTMLInputElement>('d-seed');
      $('d-dice').addEventListener('click', () => { seed.value = randomSeed(); g.sound.ui(); });
      $('d-regen').addEventListener('click', () => { g.sound.ui(); this.regen(seed.value); });
      seed.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.regen(seed.value); });
      const slider = (id: string, live: (v: number) => void, commit?: (v: number) => void) => {
        const el = $<HTMLInputElement>(id);
        el.addEventListener('input', () => { this.out(el); live(Number(el.value)); });
        el.addEventListener('change', () => { if (commit) commit(Number(el.value)); g.save(); });
      };
      // structure sliders rebuild the city when released
      slider('d-dens', (v) => (p.density = v), () => this.regen(p.seed));
      slider('d-hv', (v) => (p.heightVar = v), () => this.regen(p.seed));
      slider('d-neon', (v) => { p.neon = v; g.applyLook(); });
      slider('d-rain', (v) => { p.rain = v; if (v > 0) p.rainOn = true; $<HTMLInputElement>('t-rain').checked = p.rainOn; g.applyLook(); });
      slider('d-fog', (v) => { p.fog = v; g.applyLook(); });
      slider('d-traf', (v) => (p.traffic = v), (v) => { const P = g.vehicle.phys; g.traffic.setDensity(v, P.x, P.z); });
      slider('d-peds', (v) => (p.peds = v), (v) => g.peds.setDensity(v));
      $('d-day').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { p.day = (b as HTMLElement).dataset.v === 'day'; this.seg('d-day', p.day ? 'day' : 'night'); g.sound.ui(); g.save(); }));
      const toggle = (id: string, set: (v: boolean) => void) => { const el = $<HTMLInputElement>(id); el.addEventListener('change', () => { set(el.checked); g.applyLook(); g.save(); }); };
      toggle('t-fly', (v) => (p.fly = v)); toggle('t-traf', (v) => (p.traf = v)); toggle('t-peds', (v) => (p.pedsOn = v));
      toggle('t-rain', (v) => (p.rainOn = v)); toggle('t-amb', (v) => (p.amb = v));
      document.querySelectorAll<HTMLElement>('[data-cam]').forEach((b) => b.addEventListener('click', () => { g.sound.ui(); g.camButton(b.dataset.cam as 'aerial' | 'fp' | 'tp' | 'cinematic'); }));
      $('v-spawn').addEventListener('click', () => g.spawnCarHere());
      $('v-reset').addEventListener('click', () => g.resetCar());
      $('v-hover').addEventListener('click', () => g.toggleHover());
      $('v-cam').addEventListener('click', () => { g.sound.ui(); g.cycleCarCam(); });
      const sw = (host: string, list: string[], pick: (i: number) => void) => {
        const el = $(host); el.innerHTML = '';
        list.forEach((c, i) => { const b = document.createElement('button'); b.style.background = c; b.title = c; b.setAttribute('aria-label', (host === 'v-paint' ? 'Paint ' : 'Neon accent ') + c); b.addEventListener('click', () => { pick(i); g.sound.ui(); this.syncDash(); }); el.appendChild(b); });
      };
      sw('v-paint', PAINTS, (i) => g.setPaint(i)); sw('v-accent', ACCENTS, (i) => g.setAccent(i));
    }

    /* ---------- settings ---------- */
    private syncSettings(): void {
      const s = this.g.settings;
      this.seg('s-q', s.quality);
      const sl: [string, number][] = [['s-sens', s.sens], ['s-fov', s.fov], ['s-vol', s.vol]];
      for (const [id, v] of sl) { const el = $<HTMLInputElement>(id); el.value = String(v); this.out(el); }
      $<HTMLInputElement>('s-inv').checked = s.invert; $<HTMLInputElement>('s-refl').checked = s.refl; $<HTMLInputElement>('s-music').checked = s.music; $<HTMLInputElement>('s-fps').checked = s.fps;
    }
    private bindSettings(): void {
      const g = this.g, s = g.settings;
      $('s-q').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { s.quality = (b as HTMLElement).dataset.v as Quality; g.renderer.setQuality(s.quality); this.seg('s-q', s.quality); g.save(); g.sound.ui(); }));
      const slider = (id: string, set: (v: number) => void) => { const el = $<HTMLInputElement>(id); el.addEventListener('input', () => { this.out(el); set(Number(el.value)); g.applyLook(); }); el.addEventListener('change', () => g.save()); };
      slider('s-sens', (v) => (s.sens = v)); slider('s-fov', (v) => (s.fov = v)); slider('s-vol', (v) => (s.vol = v));
      const toggle = (id: string, set: (v: boolean) => void) => { const el = $<HTMLInputElement>(id); el.addEventListener('change', () => { set(el.checked); g.applyLook(); g.save(); }); };
      toggle('s-inv', (v) => (s.invert = v)); toggle('s-refl', (v) => (s.refl = v)); toggle('s-music', (v) => (s.music = v)); toggle('s-fps', (v) => (s.fps = v));
    }

    /* ---------- modals ---------- */
    modalOpen(): boolean { return !!document.querySelector('.modal:not(.hidden)'); }
    openModal(id: ModalId): void {
      this.closeModals(true);
      $(id).classList.remove('hidden');
      $('paused').classList.add('hidden');
      this.g.input.enabled = false; this.g.input.unlock();
      if (id === 'settings') this.syncSettings();
    }
    closeModals(silent = false): void {
      const was = this.modalOpen();
      document.querySelectorAll('.modal').forEach((m) => m.classList.add('hidden'));
      this.arcStop();
      this.g.input.enabled = true;
      if (was && !silent && this.g.playing && !this.dashOpen) this.g.input.lock();
    }
    private bindModals(): void {
      document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { this.g.sound.ui(); this.closeModals(); }));
      document.querySelectorAll('.modal').forEach((m) => m.addEventListener('mousedown', (e) => { if (e.target === m) this.closeModals(); }));
      window.addEventListener('keydown', (e) => {
        if (e.code === 'Escape' && this.modalOpen()) { e.preventDefault(); this.closeModals(); }
        else if (e.code === 'F1' && !this.g.playing) { e.preventDefault(); this.openModal('controls'); }
      });
    }

    /* ---------- info kiosk: city guide ---------- */
    openGuide(): void {
      const g = this.g, L = g.city.layout, W = g.walker, d = L.districtAt(W.x, W.z);
      this.openModal('guide');
      $('guide-t').textContent = 'City guide · ' + DISTRICT_NAMES[d];
      const c = $<HTMLCanvasElement>('guide-map'), ctx = c.getContext('2d')!;
      const marks: { x: number; z: number; c: string; r: number }[] = [];
      for (const it of g.city.streets.interactables) marks.push({ x: it.x, z: it.z, c: it.kind === 'vending' ? '#ff2fb8' : it.kind === 'kiosk' ? '#1fe0ff' : it.kind === 'stall' ? '#ffb020' : '#9a5bff', r: 4 });
      g.hud.drawMap(ctx, 420, 0, 0, 0, L.half + 70, false, marks, { x: W.x, z: W.z, yaw: W.yaw }, { x: g.vehicle.phys.x, z: g.vehicle.phys.z });
      const n = g.city.streets.interactables, count = (k: InteractKind) => n.filter((i) => i.kind === k).length;
      $('guide-text').innerHTML =
        '<p><b>You are in ' + DISTRICT_NAMES[d] + '.</b> ' + DISTRICT_TEXT[d] + '</p>' +
        '<p><b>Districts:</b> ' + DISTRICT_NAMES.map((x, i) => (i === d ? '<b>' + x + '</b>' : x)).join(' · ') + '</p>' +
        '<p><span style="color:#1fe0ff">●</span> ' + count('kiosk') + ' info kiosks &nbsp; <span style="color:#ff2fb8">●</span> ' + count('vending') + ' vending machines &nbsp; <span style="color:#ffb020">●</span> ' + count('stall') + ' food stalls &nbsp; <span style="color:#9a5bff">●</span> ' + count('arcade') + ' arcade cabinets</p>' +
        '<p><b>Getting around:</b> your ' + CAR_NAME + ' is the cyan dot. The orange ring is the elevated highway; its ramps rise from the boulevards. The purple loop is the sky rail.</p>' +
        '<p><b>City:</b> seed ' + g.params.seed + ', ' + g.city.buildings.buildings.length + ' buildings.</p>';
    }

    /* ---------- arcade: NEON RUNNER ---------- */
    openArcade(): void {
      this.openModal('arcade');
      this.arc.score = 0; this.arcDraw();
      $('arc-go').textContent = 'Start';
    }
    private bindArcade(): void {
      $('arc-go').addEventListener('click', () => this.arcPress());
      $('arcade').querySelector('.arc-track')!.addEventListener('mousedown', () => this.arcPress());
      window.addEventListener('keydown', (e) => { if (e.code === 'Space' && !$('arcade').classList.contains('hidden')) { e.preventDefault(); this.arcPress(); } });
    }
    private arcPress(): void {
      const a = this.arc, g = this.g;
      if (!a.on) { // start a run
        a.on = true; a.score = 0; a.speed = 0.55; a.x = 0; a.dir = 1; this.arcGate(); a.last = performance.now();
        $('arc-go').textContent = 'Stop';
        const step = (now: number) => {
          if (!a.on) return;
          const dt = Math.min(0.05, (now - a.last) / 1000); a.last = now;
          a.x += a.dir * a.speed * dt; if (a.x > 1) { a.x = 1; a.dir = -1; } if (a.x < 0) { a.x = 0; a.dir = 1; }
          this.arcDraw(); a.raf = requestAnimationFrame(step);
        };
        a.raf = requestAnimationFrame(step); g.sound.beep(660); return;
      }
      const hit = a.x >= a.g0 && a.x <= a.g0 + a.gw;
      if (hit) {
        a.score++; g.sound.beep(880 + a.score * 110);
        if (a.score >= 5) { this.arcEnd(true); return; }
        a.speed *= 1.38; a.gw *= 0.85; this.arcGate();
      } else this.arcEnd(false);
      this.arcDraw();
    }
    private arcGate(): void { const a = this.arc; if (a.score === 0) a.gw = 0.18; a.g0 = 0.08 + Math.random() * (0.84 - a.gw); }
    private arcEnd(win: boolean): void {
      const a = this.arc, g = this.g;
      a.on = false; cancelAnimationFrame(a.raf);
      if (a.score > a.best) { a.best = a.score; try { localStorage.setItem('neon-district.arcade', String(a.best)); } catch (_) { /* ignore */ } }
      $('arc-go').textContent = 'Play again';
      g.sound.beep(win ? 1320 : 220);
      g.hud.toast(win ? 'NEON RUNNER: perfect run, 5 of 5' : 'NEON RUNNER: ' + a.score + ' of 5', 2.5);
      this.arcDraw();
    }
    private arcStop(): void { if (this.arc.on) { this.arc.on = false; cancelAnimationFrame(this.arc.raf); } }
    private arcDraw(): void {
      const a = this.arc;
      $('arc-gate').style.left = (a.g0 * 100) + '%'; $('arc-gate').style.width = (a.gw * 100) + '%';
      $('arc-run').style.left = 'calc(' + (a.x * 100) + '% - ' + (a.x * 12) + 'px)';
      $('arc-score').textContent = a.score + ' / 5';
      $('arc-best').textContent = 'Best ' + a.best + ' / 5';
    }
  }
}
