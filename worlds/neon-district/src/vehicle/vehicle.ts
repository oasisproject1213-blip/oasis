/* The player's car: model + physics + effects (tyre smoke, wet spray, exhaust, nitro
   flames and neon tyre trails, impact sparks, hover thrust) + the live dash screen. */
namespace ND {
  export class Vehicle {
    readonly model: CarModel;
    readonly phys = new CarPhysics();
    occupied = false;
    headlights = true;
    indicator: 'off' | 'left' | 'right' | 'hazard' = 'off';
    private dashT = 0;
    readonly trails: Trail[];
    slopeP = 0; slopeR = 0;
    private tmp = new THREE.Vector3();
    constructor(env: THREE.Texture | null, private smoke: Particles, private glow: Particles) {
      this.model = new CarModel(env);
      this.trails = [new Trail(140, new THREE.Color(0.1, 0.9, 1)), new Trail(140, new THREE.Color(1, 0.15, 0.75))];
    }
    place(x: number, z: number, yaw: number, col: CollisionWorld): void { this.phys.place(x, z, yaw, col); this.phys.hover = false; this.phys.hoverK = 0; this.apply(0, 0); this.trails.forEach((t) => t.cut()); }
    /** world position of a local point on the car */
    local(lx: number, ly: number, lz: number, out: THREE.Vector3): THREE.Vector3 { return out.set(lx, ly, lz).applyMatrix4(this.model.root.matrixWorld); }

    update(dt: number, inp: CarInput, col: CollisionWorld, t: number): void {
      const p = this.phys;
      p.step(dt, this.occupied ? inp : { throttle: 0, brake: 0, steer: 0, handbrake: true, nitro: false, up: false, down: false }, col);
      if (!this.occupied && p.hover && p.y - p.ground < 1.6) p.hover = false;
      // indicators follow steering input like a driver flicking the stalk
      if (this.indicator !== 'hazard') this.indicator = inp.steer > 0.4 && p.speed < 18 ? 'left' : inp.steer < -0.4 && p.speed < 18 ? 'right' : this.occupied ? 'off' : this.indicator;
      this.apply(dt, t);
      this.effects(dt, inp, t);
      this.dashT -= dt; if (this.dashT <= 0 && this.occupied) { this.dashT = 0.1; this.drawDash(); }
    }

    private apply(dt: number, t: number): void {
      const p = this.phys, m = this.model;
      // ground slope from wheel contacts (or trajectory in the air)
      const tf = (p.travel[0] + p.travel[1]) / 2 - (p.travel[2] + p.travel[3]) / 2, tl = (p.travel[0] + p.travel[2]) / 2 - (p.travel[1] + p.travel[3]) / 2;
      const hwSlope = p.airborne ? -Math.atan2(p.vy, Math.max(p.speed, 1)) * 0.6 : -Math.atan2(tf, CAR.wheelbase) * 1.0;
      this.slopeP = dt ? damp(this.slopeP, hwSlope, p.airborne ? 2 : 12, dt) : hwSlope;
      this.slopeR = dt ? damp(this.slopeR, Math.atan2(tl, 1.75), 12, dt) : 0;
      m.root.position.set(p.x, p.y, p.z);
      m.root.rotation.set(this.slopeP, p.yaw, this.slopeR, 'YXZ');
      const bob = p.hoverK * (Math.sin(t * 2.1) * 0.05);
      m.body.position.y = p.heave + p.hoverK * 0.25 + bob;
      m.body.rotation.set(p.pitch, 0, p.roll + p.bank, 'YXZ');
      m.pose(p.spin, p.steer, p.travel.map((v) => clamp(-v, -0.1, 0.1)), p.hoverK);
      m.root.updateMatrixWorld(true);
      G.uCarPos.value.copy(m.root.position);
      G.uCarFwd.value.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
      G.uHeadOn.value = this.headlights ? 1 : 0;
    }

    private effects(dt: number, inp: CarInput, t: number): void {
      const p = this.phys, m = this.model, v = this.tmp;
      m.lights({ brake: p.brakeLight, reverse: p.reverse && p.forwardSpeed < -0.2, left: this.indicator === 'left' || this.indicator === 'hazard', right: this.indicator === 'right' || this.indicator === 'hazard', t, nitro: p.nitroOn ? 1 : 0, hover: p.hoverK, rpm: (p.rpm - 900) / 7400, headOn: this.headlights });
      const sp = p.speed, wet = G.uWet.value, fwdX = Math.sin(p.yaw), fwdZ = Math.cos(p.yaw);
      const rear = [[CAR.rx, CAR.rz], [-CAR.rx, CAR.rz]];
      for (let k = 0; k < 2; k++) {
        this.local(rear[k][0], 0.05, rear[k][1], v);
        const sk = p.skid[2 + k];
        if (sk > 0.15 && !p.airborne && Math.random() < sk * 60 * dt) this.smoke.emit({ x: v.x, y: v.y + 0.2, z: v.z, vx: p.vx * 0.15 + (Math.random() - 0.5), vy: 0.6 + Math.random(), vz: p.vz * 0.15 + (Math.random() - 0.5), life: 1.8, size: 1.1, grow: 3.5, r: 0.55, g: 0.55, b: 0.6, a: 0.45, drag: 1.2 });
        if (wet > 0.2 && sp > 5 && !p.airborne && p.hoverK < 0.2 && Math.random() < sp * 1.4 * dt) {
          const burst = Math.random() < 0.08 ? 2.5 : 1;
          this.smoke.emit({ x: v.x, y: v.y + 0.15, z: v.z, vx: -fwdX * sp * 0.15 + (Math.random() - 0.5) * 2 * burst, vy: (1.2 + Math.random() * 1.6) * burst, vz: -fwdZ * sp * 0.15 + (Math.random() - 0.5) * 2 * burst, life: 0.7, size: 0.35 * burst, grow: 2.5, r: 0.6, g: 0.65, b: 0.75, a: 0.35, grav: 9, drag: 0.8 });
        }
        if (p.nitroOn && !p.airborne && p.hoverK < 0.3) { this.trails[k].push(v.x, v.y + 0.04, v.z, fwdZ, -fwdX); } else this.trails[k].cut();
        this.trails[k].tick(dt);
      }
      // exhaust + nitro flame
      for (const x of [-0.34, 0.34]) {
        this.local(x, 0.36, -2.4, v);
        if (p.nitroOn) for (let q = 0; q < 2; q++) this.glow.emit({ x: v.x, y: v.y, z: v.z, vx: -fwdX * (6 + Math.random() * 5) + p.vx, vy: Math.random() * 0.4, vz: -fwdZ * (6 + Math.random() * 5) + p.vz, life: 0.16 + Math.random() * 0.1, size: 0.5, grow: -0.5, r: 0.3, g: 0.6, b: 1.6, a: 1 });
        else if (Math.random() < (0.5 + inp.throttle * 3) * dt * 8 && sp < 20) this.smoke.emit({ x: v.x, y: v.y, z: v.z, vx: -fwdX * 1.5 + p.vx * 0.6, vy: 0.3, vz: -fwdZ * 1.5 + p.vz * 0.6, life: 1.0, size: 0.25, grow: 3, r: 0.4, g: 0.4, b: 0.45, a: 0.25, drag: 1.5 });
      }
      // hover thrust
      if (p.hoverK > 0.4) for (const w of [[CAR.fx, CAR.fz], [-CAR.fx, CAR.fz], [CAR.rx, CAR.rz], [-CAR.rx, CAR.rz]]) {
        if (Math.random() > 0.5) continue;
        this.local(w[0], 0.25, w[1], v);
        this.glow.emit({ x: v.x, y: v.y, z: v.z, vx: (Math.random() - 0.5) * 0.6 + p.vx * 0.5, vy: -4 - Math.random() * 3, vz: (Math.random() - 0.5) * 0.6 + p.vz * 0.5, life: 0.35, size: 0.35, grow: 1.5, r: 0.1, g: 0.6, b: 1.2, a: 0.8 });
      }
      // impacts
      if (p.impact > 3) {
        this.local(0, 0.6, 0, v);
        const nx = p.impactN.x, nz = p.impactN.z;
        for (let q = 0; q < Math.min(40, p.impact * 3); q++) this.glow.emit({ x: v.x - nx * 1.1, y: v.y, z: v.z - nz * 1.1, vx: nx * 3 + (Math.random() - 0.5) * 8, vy: Math.random() * 5, vz: nz * 3 + (Math.random() - 0.5) * 8, life: 0.5 + Math.random() * 0.4, size: 0.12, r: 2.2, g: 1.1, b: 0.3, a: 1, grav: 14 });
      }
    }

    drawDash(): void {
      const c = this.model.dashCanvas, g = c.getContext('2d')!, p = this.phys;
      g.fillStyle = '#04060c'; g.fillRect(0, 0, 512, 192);
      const kmh = Math.round(p.speed * 3.6);
      const rpmK = clamp((p.rpm - 900) / 7400, 0, 1);
      // rpm arc
      g.lineWidth = 12; g.strokeStyle = '#132033'; g.beginPath(); g.arc(110, 120, 80, Math.PI * 0.8, Math.PI * 2.2); g.stroke();
      g.strokeStyle = rpmK > 0.85 ? '#ff3a6e' : '#1fe0ff'; g.beginPath(); g.arc(110, 120, 80, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * rpmK)); g.stroke();
      g.fillStyle = '#e8f6ff'; g.font = '700 54px Bahnschrift, Segoe UI, sans-serif'; g.textAlign = 'center'; g.fillText(String(kmh), 110, 132);
      g.font = '500 16px Bahnschrift, Segoe UI, sans-serif'; g.fillStyle = '#7fa0c0'; g.fillText('KM/H', 110, 156);
      g.font = '700 64px Bahnschrift, Segoe UI, sans-serif'; g.fillStyle = '#ff2fb8'; g.fillText(p.gearLabel, 270, 120);
      g.font = '500 15px Bahnschrift, Segoe UI, sans-serif'; g.fillStyle = '#7fa0c0'; g.fillText('GEAR', 270, 150);
      // nitro + mode
      g.fillStyle = '#132033'; g.fillRect(350, 60, 140, 14); g.fillStyle = p.nitroOn ? '#ffffff' : '#1fe0ff'; g.fillRect(350, 60, 140 * p.nitro, 14);
      g.textAlign = 'left'; g.fillStyle = '#7fa0c0'; g.fillText('NITRO', 350, 52);
      g.fillStyle = p.hoverK > 0.5 ? '#38ffb0' : '#3a4a60'; g.fillText(p.hoverK > 0.5 ? 'HOVER ACTIVE' : 'HOVER READY', 350, 110);
      g.fillStyle = this.headlights ? '#ffe9a0' : '#3a4a60'; g.fillText('LIGHTS', 350, 140);
      this.model.dashTex.needsUpdate = true;
    }
  }
}
