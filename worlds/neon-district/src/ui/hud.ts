/* HUD: heading-up minimap, speedometer, FPS counter, prompts, toasts, hints. */
namespace ND {
  const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
  export class Hud {
    private mini = $<HTMLCanvasElement>('mini'); private mctx = this.mini.getContext('2d')!;
    private speedo = $<HTMLCanvasElement>('speedo'); private sctx = this.speedo.getContext('2d')!;
    private base: HTMLCanvasElement | null = null; private baseScale = 1; private baseX0 = 0; private baseZ0 = 0;
    private toastT = 0; private fpsN = 0; private fpsT = 0; fps = 0; private miniT = 0;
    showFps = true; bigMap = false;
    show(on: boolean): void { $('hud').classList.toggle('hidden', !on); }
    toast(msg: string, secs = 2.6): void { const t = $('toast'); t.textContent = msg; t.classList.add('on'); this.toastT = secs; }
    prompt(text: string | null): void { const p = $('prompt'); if (text) { $('prompt-t').textContent = text; p.classList.add('on'); } else p.classList.remove('on'); }
    hint(html: string): void { const h = $('hint'); if (h.innerHTML !== html) h.innerHTML = html; }
    mode(label: string, district: string): void { const m = $('mode-chip'); if (m.textContent !== label) m.textContent = label; const d = $('district'); if (d.textContent !== district) d.textContent = district; }
    cross(on: boolean): void { $('cross').style.display = on ? 'block' : 'none'; }
    toggleMap(): void { this.bigMap = !this.bigMap; $('mini-wrap').classList.toggle('big', this.bigMap); }

    /** pre-render the static city layer for the minimap */
    bakeMap(c: City): void {
      const L = c.layout, S = 1400, pad = 70;
      const x0 = L.minX - pad, z0 = L.minZ - pad, W = Math.max(L.maxX - L.minX, L.maxZ - L.minZ) + pad * 2;
      const cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d')!;
      const sx = (x: number) => ((x - x0) / W) * S, sz = (z: number) => ((z - z0) / W) * S, sl = (l: number) => (l / W) * S;
      g.fillStyle = '#0a0d18'; g.fillRect(0, 0, S, S);
      // roads
      g.fillStyle = '#1c2336';
      for (const r of L.roadsX) g.fillRect(sx(r.pos - r.width / 2), sz(L.minZ - 60), sl(r.width), sl(L.maxZ - L.minZ + 120));
      for (const r of L.roadsZ) g.fillRect(sx(L.minX - 60), sz(r.pos - r.width / 2), sl(L.maxX - L.minX + 120), sl(r.width));
      // blocks + buildings
      for (const b of [...L.blocks, ...L.outer]) { g.fillStyle = b.kind === 'plaza' ? '#16304a' : b.kind === 'park' ? '#122c26' : '#121624'; g.fillRect(sx(b.x0), sz(b.z0), sl(b.x1 - b.x0), sl(b.z1 - b.z0)); }
      for (const b of c.buildings.buildings) {
        if (Math.abs(b.cx) > L.maxX + 80 || Math.abs(b.cz) > L.maxZ + 80) continue;
        g.fillStyle = b.h > 120 ? '#2c3554' : '#232a42';
        g.beginPath(); b.poly.forEach((p, i) => (i ? g.lineTo(sx(p.x), sz(p.z)) : g.moveTo(sx(p.x), sz(p.z)))); g.closePath(); g.fill();
      }
      // highway + rail
      const loop = (p: LoopPath, col: string, w: number) => { g.strokeStyle = col; g.lineWidth = sl(w); g.beginPath(); for (let i = 0; i < p.xs.length; i += 3) (i ? g.lineTo(sx(p.xs[i]), sz(p.zs[i])) : g.moveTo(sx(p.xs[i]), sz(p.zs[i]))); g.closePath(); g.stroke(); };
      loop(c.highway.path, 'rgba(255,138,31,0.75)', 9); loop(c.rail.path, 'rgba(154,91,255,0.7)', 4);
      this.base = cv; this.baseScale = S / W; this.baseX0 = x0; this.baseZ0 = z0;
    }

    /** draw the city map into any canvas (used by the info-kiosk guide too) */
    drawMap(ctx: CanvasRenderingContext2D, size: number, cx: number, cz: number, heading: number, radius: number, round: boolean, marks: { x: number; z: number; c: string; r: number }[], player: { x: number; z: number; yaw: number }, car: { x: number; z: number } | null): void {
      if (!this.base) return;
      const g = ctx; g.save(); g.clearRect(0, 0, size, size);
      if (round) { g.beginPath(); g.arc(size / 2, size / 2, size / 2 - 1, 0, TAU); g.clip(); }
      g.fillStyle = '#070912'; g.fillRect(0, 0, size, size);
      const k = size / 2 / radius;
      g.translate(size / 2, size / 2); g.rotate(heading); g.scale(k, k); g.translate(-cx, -cz);
      g.drawImage(this.base, this.baseX0, this.baseZ0, this.base.width / this.baseScale, this.base.height / this.baseScale);
      for (const m of marks) { g.fillStyle = m.c; g.fillRect(m.x - m.r, m.z - m.r, m.r * 2, m.r * 2); }
      if (car) { g.fillStyle = '#1fe0ff'; g.shadowColor = '#1fe0ff'; g.shadowBlur = 8; g.beginPath(); g.arc(car.x, car.z, 5 / k * 1.2, 0, TAU); g.fill(); g.shadowBlur = 0; }
      // player arrow
      g.translate(player.x, player.z); g.rotate(-player.yaw + Math.PI);
      const a = 9 / k; g.fillStyle = '#ffffff'; g.shadowColor = '#ff2fb8'; g.shadowBlur = 10;
      g.beginPath(); g.moveTo(0, -a); g.lineTo(a * 0.65, a * 0.7); g.lineTo(0, a * 0.35); g.lineTo(-a * 0.65, a * 0.7); g.closePath(); g.fill();
      g.restore();
      if (round) {
        // north marker on the rim
        const ang = heading - Math.PI / 2;
        g.save(); g.fillStyle = '#ff2fb8'; g.font = '700 22px Bahnschrift, Segoe UI, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('N', size / 2 + Math.cos(ang) * (size / 2 - 18), size / 2 + Math.sin(ang) * (size / 2 - 18)); g.restore();
        g.strokeStyle = 'rgba(31,224,255,0.25)'; g.lineWidth = 2; g.beginPath(); g.arc(size / 2, size / 2, size / 2 - 2, 0, TAU); g.stroke();
      }
    }

    update(dt: number, game: Game): void {
      // fps
      this.fpsN++; this.fpsT += dt;
      if (this.fpsT >= 0.5) { this.fps = this.fpsN / this.fpsT; this.fpsN = 0; this.fpsT = 0; const f = $('fps'); f.textContent = Math.round(this.fps) + ' fps'; f.style.display = this.showFps ? 'block' : 'none'; }
      if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) $('toast').classList.remove('on'); }
      // minimap at ~20 Hz
      this.miniT -= dt;
      if (this.miniT <= 0) {
        this.miniT = 0.05;
        const driving = game.mode === 'drive', P = game.vehicle.phys, W = game.walker;
        const px = driving ? P.x : W.x, pz = driving ? P.z : W.z, yaw = driving ? P.yaw : W.yaw;
        const marks: { x: number; z: number; c: string; r: number }[] = [];
        game.traffic.forEach((x, z) => marks.push({ x, z, c: 'rgba(255,255,255,0.55)', r: 1.6 }));
        game.flyers.forEach((x, z) => marks.push({ x, z, c: 'rgba(31,224,255,0.6)', r: 1.6 }));
        const radius = (this.bigMap ? 1.6 : 1) * (driving ? clamp(170 + P.speed * 4, 170, 420) : 140);
        this.drawMap(this.mctx, 360, px, pz, yaw - Math.PI, radius, true, marks, { x: px, z: pz, yaw }, driving ? null : { x: P.x, z: P.z });
      }
      // speedometer
      const sp = $('speedo'), driving = game.mode === 'drive';
      sp.classList.toggle('on', driving);
      if (driving) this.drawSpeedo(game.vehicle);
    }

    private drawSpeedo(v: Vehicle): void {
      const g = this.sctx, P = v.phys, W = 440, H = 300;
      g.clearRect(0, 0, W, H);
      const cx = 230, cy = 190, R = 150, a0 = Math.PI * 0.8, a1 = Math.PI * 2.2;
      const kmh = P.speed * 3.6, k = clamp(kmh / 360, 0, 1), rpm = clamp((P.rpm - 900) / 7400, 0, 1);
      g.lineCap = 'round';
      g.lineWidth = 10; g.strokeStyle = 'rgba(255,255,255,0.08)'; g.beginPath(); g.arc(cx, cy, R, a0, a1); g.stroke();
      const grd = g.createLinearGradient(cx - R, 0, cx + R, 0); grd.addColorStop(0, '#1fe0ff'); grd.addColorStop(1, '#ff2fb8');
      g.strokeStyle = grd; g.shadowColor = '#1fe0ff'; g.shadowBlur = 14; g.beginPath(); g.arc(cx, cy, R, a0, a0 + (a1 - a0) * k); g.stroke(); g.shadowBlur = 0;
      // rpm inner arc
      g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,0.07)'; g.beginPath(); g.arc(cx, cy, R - 22, a0, a1); g.stroke();
      g.strokeStyle = rpm > 0.88 ? '#ff3a6e' : 'rgba(232,242,255,0.75)'; g.beginPath(); g.arc(cx, cy, R - 22, a0, a0 + (a1 - a0) * rpm); g.stroke();
      // ticks
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2;
      for (let i = 0; i <= 12; i++) { const a = a0 + ((a1 - a0) * i) / 12; g.beginPath(); g.moveTo(cx + Math.cos(a) * (R + 10), cy + Math.sin(a) * (R + 10)); g.lineTo(cx + Math.cos(a) * (R + 18), cy + Math.sin(a) * (R + 18)); g.stroke(); }
      g.textAlign = 'center'; g.fillStyle = '#ffffff'; g.font = '700 70px Bahnschrift, Segoe UI, sans-serif'; g.fillText(String(Math.round(kmh)), cx, cy + 6);
      g.font = '600 18px Bahnschrift, Segoe UI, sans-serif'; g.fillStyle = '#8ea3c0'; g.fillText('KM/H', cx, cy + 34);
      g.font = '700 36px Bahnschrift, Segoe UI, sans-serif'; g.fillStyle = P.hoverK > 0.5 ? '#38ffb0' : '#ff2fb8'; g.fillText(P.gearLabel, cx, cy - 58);
      // nitro bar
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(cx - 70, cy + 52, 140, 7);
      g.fillStyle = P.nitroOn ? '#ffffff' : '#1fe0ff'; g.fillRect(cx - 70, cy + 52, 140 * P.nitro, 7);
      g.font = '600 14px Bahnschrift, Segoe UI, sans-serif'; g.fillStyle = '#8ea3c0'; g.fillText(P.hoverK > 0.5 ? 'HOVER · ALT ' + Math.round(P.y - P.ground) + ' m' : P.drifting ? 'DRIFT' : 'NITRO', cx, cy + 80);
    }
  }
}
