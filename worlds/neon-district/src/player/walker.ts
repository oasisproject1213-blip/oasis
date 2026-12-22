/* First-person body: velocity-based movement with acceleration / friction, sprint,
   gravity + jump, step-up onto kerbs, capsule collision, head bob, landing dip. */
namespace ND {
  export class Walker {
    x = 0; y = 0; z = 0; vx = 0; vy = 0; vz = 0;
    yaw = 0; pitch = 0;
    onGround = true;
    eye = 1.68; eyeY = 1.68;
    bobPhase = 0; bobAmt = 0; land = 0; lean = 0;
    sprintBoost = 0; // seconds of "charged" sprint from a vending-machine drink
    onStep: (speed: number) => void = () => {};
    private lastStepPhase = 0;
    private p = { x: 0, z: 0 };
    readonly R = 0.34;

    place(x: number, z: number, yaw: number, col: CollisionWorld): void {
      this.x = x; this.z = z; this.yaw = yaw; this.pitch = 0; this.vx = this.vz = this.vy = 0;
      this.y = col.groundAt(x, z, 999, 0); this.eyeY = this.y + this.eye; this.onGround = true;
    }
    look(dx: number, dy: number, sens: number, invert: boolean): void {
      this.yaw -= dx * 0.0022 * sens;
      this.pitch = clamp(this.pitch - dy * 0.0022 * sens * (invert ? -1 : 1), -1.45, 1.45);
    }
    get speed(): number { return Math.hypot(this.vx, this.vz); }

    update(dt: number, inp: Input, col: CollisionWorld): void {
      const f = inp.axis('KeyS', 'KeyW'), s = inp.axis('KeyD', 'KeyA');
      const sprint = inp.key('ShiftLeft') || inp.key('ShiftRight');
      const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      // forward = (sin yaw, cos yaw); left = (cos yaw, -sin yaw)
      let wx = sy * f + cy * s, wz = cy * f - sy * s;
      const wl = Math.hypot(wx, wz); if (wl > 1) { wx /= wl; wz /= wl; }
      if (this.sprintBoost > 0) this.sprintBoost -= dt;
      const max = (sprint ? 7.4 : 4.3) * (this.sprintBoost > 0 ? 1.25 : 1);
      const tx = wx * max, tz = wz * max;
      const acc = this.onGround ? (wl > 0 ? 38 : 16) : 6;
      // velocity-based: accelerate toward the wish velocity
      const dvx = tx - this.vx, dvz = tz - this.vz, dl = Math.hypot(dvx, dvz), step = acc * dt;
      if (dl <= step) { this.vx = tx; this.vz = tz; } else { this.vx += (dvx / dl) * step; this.vz += (dvz / dl) * step; }
      if (this.onGround && inp.hit('Space')) { this.vy = 6.6; this.onGround = false; }
      this.vy -= 22 * dt;
      // move horizontally with collision (kerbs and low steps are walkable)
      this.p.x = this.x + this.vx * dt; this.p.z = this.z + this.vz * dt;
      col.resolve(this.p, this.R, this.y + 0.42, this.y + 1.8);
      const mvx = this.p.x - this.x, mvz = this.p.z - this.z;
      if (dt > 0) { const ax = mvx / dt, az = mvz / dt; if (Math.abs(ax) < Math.abs(this.vx)) this.vx = ax; if (Math.abs(az) < Math.abs(this.vz)) this.vz = az; }
      this.x = this.p.x; this.z = this.p.z;
      // vertical
      const g = col.groundAt(this.x, this.z, this.y + 0.45, 0);
      const wasGround = this.onGround;
      this.y += this.vy * dt;
      if (this.y <= g) {
        if (!wasGround && this.vy < -4) this.land = Math.min(0.25, -this.vy * 0.025);
        this.y = g; this.vy = 0; this.onGround = true;
      } else if (this.y - g > 0.06 && this.vy <= 0 && wasGround && this.y - g < 0.5) { this.y = g; this.vy = 0; this.onGround = true; }
      else this.onGround = this.y <= g + 0.001;
      // camera: smoothed eye height (step-ups), bob, landing dip, strafe lean
      const sp = this.speed;
      if (this.onGround && sp > 0.3) this.bobPhase += dt * sp * 1.75;
      this.bobAmt = damp(this.bobAmt, this.onGround ? clamp(sp / 7, 0, 1) : 0, 8, dt);
      if (Math.floor(this.bobPhase / Math.PI) !== Math.floor(this.lastStepPhase / Math.PI) && this.onGround && sp > 0.5) this.onStep(sp);
      this.lastStepPhase = this.bobPhase;
      this.land = damp(this.land, 0, 6, dt);
      this.lean = damp(this.lean, -s * 0.022 * clamp(sp / 4, 0, 1), 6, dt);
      this.eyeY = damp(this.eyeY, this.y + this.eye, 16, dt);
      if (Math.abs(this.eyeY - (this.y + this.eye)) > 1) this.eyeY = this.y + this.eye;
    }
    /** head position with bob */
    head(out: THREE.Vector3): THREE.Vector3 {
      const b = this.bobAmt;
      const lat = Math.cos(this.bobPhase) * 0.035 * b, up = Math.abs(Math.sin(this.bobPhase)) * 0.05 * b;
      return out.set(this.x + Math.cos(this.yaw) * lat, this.eyeY + up - this.land, this.z - Math.sin(this.yaw) * lat);
    }
  }
}
