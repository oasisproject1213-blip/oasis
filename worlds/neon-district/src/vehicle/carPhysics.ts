/* Vehicle dynamics: a single-track (bicycle) tyre model with saturating lateral forces,
   weight transfer, a friction circle on the rear axle, handbrake drifts, an automatic
   six-speed box, aero drag, nitro, ramp jumps, curb-aware suspension and impulse-based
   collisions. Hover mode swaps in thrust + attitude stabilisation. Fixed 240 Hz substeps. */
namespace ND {
  export interface CarInput { throttle: number; brake: number; steer: number; handbrake: boolean; nitro: boolean; up: boolean; down: boolean; }
  const GEAR_TOP = [0, 17, 28, 40, 53, 67, 84];
  const WHEEL_PTS = [[CAR.fx, CAR.fz], [-CAR.fx, CAR.fz], [CAR.rx, CAR.rz], [-CAR.rx, CAR.rz]];
  const M = 1450, I = 2350, A = CAR.fz, B = -CAR.rz, CGH = 0.45, GRAV = 9.81;

  export class CarPhysics {
    x = 0; y = 0; z = 0; yaw = 0;
    vx = 0; vy = 0; vz = 0; r = 0;
    steer = 0; gear = 1; rpm = 900; shiftT = 0; reverse = false;
    nitro = 1; nitroOn = false;
    hover = false; hoverK = 0;
    airborne = false; ground = 0;
    pitch = 0; roll = 0; pv = 0; rv = 0; bank = 0; heave = 0; hv = 0;
    travel = [0, 0, 0, 0];
    spin = 0;
    ax = 0; ay = 0;
    slip = 0; skid = [0, 0, 0, 0];
    impact = 0; impactN = { x: 0, z: 0 };
    brakeLight = 0;
    private gRate = 0;
    private contact: Contact = { hit: false, nx: 0, nz: 0, depth: 0 };
    private circ = { x: 0, z: 0 };
    private gw = [0, 0, 0, 0];
    private offs = [1.55, 0, -1.55];

    place(x: number, z: number, yaw: number, col: CollisionWorld): void {
      this.x = x; this.z = z; this.yaw = yaw; this.vx = this.vz = this.vy = this.r = 0; this.steer = 0;
      this.y = col.groundAt(x, z, 999, 0); this.ground = this.y; this.gear = 1; this.airborne = false; this.pitch = this.roll = 0;
    }
    get speed(): number { return Math.hypot(this.vx, this.vz); }
    get forwardSpeed(): number { return this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw); }
    get gearLabel(): string { return this.hoverK > 0.5 ? 'H' : this.reverse ? 'R' : this.speed < 0.3 && this.rpm < 1000 ? 'N' : String(this.gear); }
    get drifting(): boolean { return this.slip > 0.22 && this.speed > 9 && !this.airborne && this.hoverK < 0.3; }

    step(dt: number, inp: CarInput, col: CollisionWorld): void {
      this.impact = 0;
      const n = Math.max(1, Math.ceil(dt / (1 / 240)));
      const h = dt / n;
      this.hoverK = clamp(this.hoverK + (this.hover ? 1 : -1) * dt / 1.1, 0, 1);
      for (let i = 0; i < n; i++) {
        if (this.hoverK > 0.5) this.hoverStep(h, inp); else this.groundStep(h, inp);
        this.vertical(h, inp, col);
        this.collide(col);
      }
      // nitro tank
      const want = inp.nitro && inp.throttle > 0.1 && this.nitro > 0.02;
      this.nitroOn = want;
      this.nitro = clamp(this.nitro + (want ? -dt / 3.8 : dt / 14), 0, 1);
      // visual suspension: pitch from longitudinal accel, roll from lateral accel
      const tp = clamp(-this.ax * 0.0065, -0.07, 0.07), tr = clamp(this.ay * 0.0075, -0.08, 0.08);
      this.pv += ((tp - this.pitch) * 90 - this.pv * 11) * dt; this.pitch += this.pv * dt;
      this.rv += ((tr - this.roll) * 90 - this.rv * 11) * dt; this.roll += this.rv * dt;
      this.hv += ((0 - this.heave) * 120 - this.hv * 12) * dt; this.heave += this.hv * dt;
      this.bank = damp(this.bank, this.hoverK > 0.5 ? -inp.steer * clamp(this.speed / 30, 0.2, 1) * 0.32 : 0, 4, dt);
      this.spin += (this.forwardSpeed / CAR.rr) * dt * (1 - this.hoverK);
      this.brakeLight = damp(this.brakeLight, inp.brake > 0.1 && this.forwardSpeed > 0.5 || inp.handbrake ? 1 : 0, 18, dt);
    }

    private groundStep(h: number, inp: CarInput): void {
      const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      const fx = sy, fz = cy, lx = cy, lz = -sy;
      let vLong = this.vx * fx + this.vz * fz, vLat = this.vx * lx + this.vz * lz;
      const sp = Math.abs(vLong);
      const onGround = !this.airborne;
      // steering: speed sensitive, smoothed
      const maxSteer = 0.6 / (1 + sp * 0.045);
      const target = inp.steer * maxSteer;
      const rate = Math.sign(target - this.steer) !== Math.sign(this.steer) ? 5.5 : 3.2;
      this.steer += clamp(target - this.steer, -rate * h, rate * h);
      const d = this.steer, cd = Math.cos(d), sd = Math.sin(d);
      // gearbox
      if (this.shiftT > 0) this.shiftT -= h;
      const gTop = GEAR_TOP[this.gear];
      this.rpm = clamp(900 + (sp / gTop) * 7300, 900, 8300);
      if (!this.reverse && this.rpm > 7700 && this.gear < 6 && inp.throttle > 0.1) { this.gear++; this.shiftT = 0.16; }
      else if (this.gear > 1 && sp < GEAR_TOP[this.gear - 1] * 0.62) this.gear--;
      // longitudinal force
      let Fx = 0;
      if (inp.throttle > 0) { this.reverse = false; }
      if (inp.brake > 0 && vLong < 0.8 && inp.throttle <= 0) this.reverse = true;
      if (inp.throttle > 0 && this.shiftT <= 0) {
        const P = 430000 + (this.nitroOn ? 320000 : 0), cap = 15500 + (this.nitroOn ? 6500 : 0);
        Fx = inp.throttle * Math.min(P / Math.max(sp, 4), cap);
        if (this.gear === 6 && this.rpm > 8200) Fx = 0;
      }
      if (inp.brake > 0) {
        if (vLong > 0.8 && !this.reverse) Fx -= 17000 * inp.brake;
        else if (this.reverse) Fx -= vLong > -15 ? 7000 * inp.brake : 0;
      }
      if (this.reverse && inp.brake <= 0 && vLong < 0) Fx += Math.min(-vLong, 1) * 3000;
      if (inp.throttle <= 0 && inp.brake <= 0) Fx -= Math.sign(vLong) * Math.min(Math.abs(vLong) * 300, 900);
      if (inp.handbrake) Fx -= Math.sign(vLong) * Math.min(Math.abs(vLong) * 900, 5200);
      // weight transfer
      const Fz = M * GRAV, ax = this.ax;
      const Fzf = Math.max(800, Fz * (B / (A + B)) - (M * ax * CGH) / (A + B)), Fzr = Math.max(800, Fz - Fzf);
      // tyre lateral forces (front in tyre frame)
      const vLatF = vLat + A * this.r, vLatR = vLat - B * this.r;
      const vT_lat = vLatF * cd - vLong * sd, vT_long = vLong * cd + vLatF * sd;
      const alphaF = Math.atan2(vT_lat, Math.max(Math.abs(vT_long), 2.5));
      const alphaR = Math.atan2(vLatR, Math.max(Math.abs(vLong), 2.5));
      const muF = 1.55, muR = inp.handbrake ? 0.62 : 1.5;
      const rearLongUse = clamp(Math.abs(Fx) * 0.6 / (muR * Fzr), 0, 0.95);
      const capF = muF * Fzf, capR = muR * Fzr * Math.sqrt(1 - rearLongUse * rearLongUse);
      let Ff = -capF * Math.tanh((95000 * alphaF) / capF);
      let Fr = -capR * Math.tanh((115000 * alphaR) / Math.max(capR, 1));
      if (!onGround) { Ff = 0; Fr = 0; Fx = 0; }
      this.slip = Math.abs(Math.atan2(vLat, Math.max(Math.abs(vLong), 1)));
      const sk = this.slip > 0.2 && sp > 6 ? clamp((this.slip - 0.2) * 3, 0, 1) : 0;
      const lock = inp.brake > 0.5 && sp > 14 && !this.reverse ? 0.4 : 0;
      this.skid[0] = this.skid[1] = Math.max(sk * 0.5, lock); this.skid[2] = this.skid[3] = Math.max(sk, lock, inp.handbrake && sp > 5 ? 0.8 : 0);
      // drift assist: keep momentum and give gentle counter-yaw so slides stay catchable
      let assist = 0;
      if (this.slip > 0.18 && inp.throttle > 0 && !inp.handbrake) assist = -this.r * 900 * clamp(this.slip, 0, 0.8);
      // forces in world space
      const FLong = Fx * (onGround ? 1 : 0) - Ff * sd, FLat = Ff * cd + Fr;
      const v = Math.hypot(this.vx, this.vz);
      const dragK = 0.36 * v + 14 + (this.slip > 0.25 ? -6 : 0);
      let Fwx = fx * FLong + lx * FLat - this.vx * dragK;
      let Fwz = fz * FLong + lz * FLat - this.vz * dragK;
      const torque = A * Ff * cd - B * Fr + assist;
      this.vx += (Fwx / M) * h; this.vz += (Fwz / M) * h;
      this.r += (torque / I) * h;
      if (v < 0.6 && Math.abs(inp.throttle) < 0.05 && inp.brake < 0.05) { this.vx *= Math.exp(-6 * h); this.vz *= Math.exp(-6 * h); this.r *= Math.exp(-10 * h); }
      if (sp < 2) this.r *= Math.exp(-4 * h);
      if (!onGround) this.r *= Math.exp(-0.6 * h);
      this.yaw += this.r * h;
      this.x += this.vx * h; this.z += this.vz * h;
      // accelerations for the suspension
      vLong = this.vx * fx + this.vz * fz; vLat = this.vx * lx + this.vz * lz;
      this.ax = damp(this.ax, FLong / M, 20, h); this.ay = damp(this.ay, FLat / M, 20, h);
      void Fwx; void Fwz;
    }

    private hoverStep(h: number, inp: CarInput): void {
      const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      const fx = sy, fz = cy, lx = cy, lz = -sy;
      let vLong = this.vx * fx + this.vz * fz, vLat = this.vx * lx + this.vz * lz;
      const thrust = inp.throttle * (24 + (this.nitroOn ? 26 : 0)) - inp.brake * 16;
      vLong += thrust * h; vLong *= Math.exp(-(0.18 + Math.abs(vLong) * 0.004) * h);
      vLat *= Math.exp(-(inp.handbrake ? 0.6 : 2.8) * h);
      const targetR = inp.steer * (1.7 - clamp(Math.abs(vLong) / 80, 0, 0.8));
      this.r = damp(this.r, targetR, 6, h);
      this.yaw += this.r * h;
      const s2 = Math.sin(this.yaw), c2 = Math.cos(this.yaw);
      this.vx = s2 * vLong + c2 * vLat; this.vz = c2 * vLong - s2 * vLat;
      this.x += this.vx * h; this.z += this.vz * h;
      this.ax = damp(this.ax, thrust, 10, h); this.ay = damp(this.ay, vLong * this.r, 10, h);
      this.steer = damp(this.steer, 0, 6, h);
      this.slip = 0; this.skid.fill(0);
      this.gear = 1; this.rpm = 2500 + Math.abs(vLong) * 60 + (inp.up ? 1500 : 0);
    }

    private vertical(h: number, inp: CarInput, col: CollisionWorld): void {
      const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      // ground under each wheel
      const pts = WHEEL_PTS, gw = this.gw;
      let gsum = 0, gmax = -1e9;
      for (let i = 0; i < 4; i++) {
        const lx = pts[i][0], lz = pts[i][1];
        const wx = this.x + lx * cy + lz * sy, wz = this.z - lx * sy + lz * cy;
        gw[i] = col.groundAt(wx, wz, this.y + 0.55, 0.0);
        gsum += gw[i]; gmax = Math.max(gmax, gw[i]);
      }
      const g = Math.max(gsum / 4, gmax - 0.12);
      const prevG = this.ground; this.ground = g;
      for (let i = 0; i < 4; i++) this.travel[i] = clamp(gw[i] - g, -0.14, 0.14);
      if (this.hoverK > 0.5) {
        const minAlt = g + 1.1 + Math.sin(performance.now() * 0.002) * 0.08;
        const climb = (inp.up ? 16 : 0) - (inp.down ? 16 : 0);
        this.vy += climb * h; this.vy *= Math.exp(-(climb ? 0.8 : 3.2) * h);
        if (this.y < minAlt) this.vy += (minAlt - this.y) * 40 * h;
        this.y += this.vy * h;
        if (this.y > 240) { this.y = 240; this.vy = Math.min(this.vy, 0); }
        if (this.y < g) { this.y = g; this.vy = Math.max(0, this.vy); }
        this.airborne = this.y > g + 0.3;
        return;
      }
      if (this.y > g + 0.04 || this.vy > 0.5) {
        this.vy -= GRAV * 1.25 * h; this.y += this.vy * h;
        if (this.y <= g) {
          if (this.vy < -3) { this.hv -= this.vy * 0.06; this.impact = Math.max(this.impact, -this.vy * 0.3); }
          this.y = g; this.vy = 0;
        }
        this.airborne = this.y > g + 0.08;
      } else {
        // following the ground: remember the climb rate so crests launch the car
        // low-passed climb rate: a sustained ramp builds it up, a one-off kerb step does not
        const step = g - prevG; this.gRate += (clamp(step / h, -20, 20) - this.gRate) * Math.min(1, h * 10);
        const climbRate = this.gRate;
        if (g - this.y > 0.02 && g - this.y < 0.3) this.hv += (g - this.y) * 3; // curb bump
        this.y = g; this.vy = clamp(climbRate, -2, 12); this.airborne = false;
        if (climbRate < -1.5) this.vy = 0;
      }
    }

    private collide(col: CollisionWorld): void {
      const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), c = this.contact, p = this.circ;
      for (const oz of this.offs) {
        const wx = this.x + oz * sy, wz = this.z + oz * cy;
        p.x = wx; p.z = wz;
        if (!col.resolve(p, 1.0, this.y + 0.22, this.y + 1.2, c) || !c.hit) continue;
        const dx = p.x - wx, dz = p.z - wz;
        this.x += dx; this.z += dz;
        const vn = this.vx * c.nx + this.vz * c.nz;
        if (vn < 0) {
          const e = 0.22;
          this.vx -= (1 + e) * vn * c.nx; this.vz -= (1 + e) * vn * c.nz;
          const tx = -c.nz, tz = c.nx, vt = this.vx * tx + this.vz * tz;
          this.vx -= tx * vt * 0.12; this.vz -= tz * vt * 0.12;
          // spin from an off-centre hit
          const arm = oz, cross = arm * (sy * c.nz - cy * c.nx);
          this.r += cross * -vn * 0.12;
          if (-vn > this.impact) { this.impact = -vn; this.impactN.x = c.nx; this.impactN.z = c.nz; }
        }
      }
    }
  }
}
