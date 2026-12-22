/* One camera, many rigs: first/third-person on foot, cockpit / chase / cinematic /
   top-down in the car, aerial drone, menu flyover. Switching blends position, rotation
   and FOV over ~0.8 s so every change of view is seamless. */
namespace ND {
  export type CamMode = 'fp' | 'tp' | 'cockpit' | 'chase' | 'cinematic' | 'top' | 'aerial' | 'menu';
  export const CAR_CAMS: CamMode[] = ['cockpit', 'chase', 'cinematic', 'top'];
  export const CAM_NAMES: Record<CamMode, string> = { fp: 'First person', tp: 'Third person', cockpit: 'Cockpit', chase: 'Chase', cinematic: 'Cinematic', top: 'Top-down', aerial: 'Aerial', menu: 'Flyover' };

  export class CameraRig {
    mode: CamMode = 'menu';
    readonly cam: THREE.PerspectiveCamera;
    private fromPos = new THREE.Vector3(); private fromQuat = new THREE.Quaternion(); private fromFov = 70;
    private blend = 1; private blendDur = 0.8;
    private pos = new THREE.Vector3(); private quat = new THREE.Quaternion(); private fov = 70;
    private chasePos = new THREE.Vector3(); private chaseInit = false;
    lookYaw = 0; lookPitch = 0;      // free-look offsets (cockpit / chase)
    tpYaw = 0; tpPitch = 0.25; tpDist = 4.2;
    aerial = { yaw: 0.6, pitch: 1.15, dist: 640, tx: 0, tz: 0 };
    cine = 0; cineShot = 0; cineT = 0;
    shake = 0; baseFov = 72;
    private m = new THREE.Matrix4(); private tmpQ = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0);
    private v = new THREE.Vector3(); private w = new THREE.Vector3(); private e = new THREE.Euler();

    constructor(aspect: number) { this.cam = new THREE.PerspectiveCamera(72, aspect, 0.08, 6000); }

    set(mode: CamMode, instant = false): void {
      if (mode === this.mode && !instant) return;
      this.fromPos.copy(this.cam.position); this.fromQuat.copy(this.cam.quaternion); this.fromFov = this.cam.fov;
      this.mode = mode; this.blend = instant ? 1 : 0; this.chaseInit = false;
      this.lookYaw = this.lookPitch = 0;
      if (mode === 'cinematic') { this.cineShot = 0; this.cineT = 0; }
    }

    private lookAt(p: THREE.Vector3, target: THREE.Vector3, up: THREE.Vector3 = this.up): void {
      this.pos.copy(p);
      this.m.lookAt(p, target, up); this.quat.setFromRotationMatrix(this.m);
    }

    update(dt: number, t: number, ctx: { walker: Walker; car: Vehicle; city: Layout; mouseDX: number; mouseDY: number; wheel: number; col: CollisionWorld; avatar: Avatar }): void {
      const W = ctx.walker, P = ctx.car.phys, root = ctx.car.model.root;
      const sp = P.speed;
      let fov = this.baseFov;
      switch (this.mode) {
        case 'fp': {
          W.head(this.v);
          this.pos.copy(this.v);
          this.e.set(W.pitch, W.yaw + Math.PI, W.lean, 'YXZ'); this.quat.setFromEuler(this.e);
          fov = this.baseFov + clamp(W.speed - 4.5, 0, 3) * 1.6;
          break;
        }
        case 'tp': {
          this.tpYaw = W.yaw; this.tpPitch = clamp(-W.pitch * 0.8 + 0.22, -0.3, 1.1);
          this.tpDist = clamp(this.tpDist + ctx.wheel * 0.5, 2.2, 9);
          const target = this.w.set(W.x, W.y + 1.55, W.z);
          const cx = -Math.sin(this.tpYaw) * Math.cos(this.tpPitch), cz = -Math.cos(this.tpYaw) * Math.cos(this.tpPitch), cyy = Math.sin(this.tpPitch);
          // pull in against walls
          let d = this.tpDist;
          for (let s = 0.4; s < this.tpDist; s += 0.35) {
            const px = target.x + cx * s + Math.cos(this.tpYaw) * 0.45, pz = target.z + cz * s - Math.sin(this.tpYaw) * 0.45, py = target.y + cyy * s;
            if (!ctx.col.free(px, pz, 0.2, py - 0.2, py + 0.2) || py < ctx.col.groundAt(px, pz, py + 0.2, 0) + 0.2) { d = Math.max(0.6, s - 0.35); break; }
          }
          this.v.set(target.x + cx * d + Math.cos(this.tpYaw) * 0.45, target.y + cyy * d, target.z + cz * d - Math.sin(this.tpYaw) * 0.45);
          this.lookAt(this.v, target.set(target.x + Math.cos(this.tpYaw) * 0.45 + Math.sin(this.tpYaw) * 2, target.y, target.z - Math.sin(this.tpYaw) * 0.45 + Math.cos(this.tpYaw) * 2));
          break;
        }
        case 'cockpit': {
          this.lookYaw = clamp(this.lookYaw - ctx.mouseDX * 0.003, -1.6, 1.6); this.lookPitch = clamp(this.lookPitch - ctx.mouseDY * 0.003, -0.6, 0.5);
          if (!ctx.mouseDX) this.lookYaw = damp(this.lookYaw, 0, 1.5, dt);
          if (!ctx.mouseDY) this.lookPitch = damp(this.lookPitch, 0, 1.5, dt);
          ctx.car.model.body.updateMatrixWorld(true);
          this.v.set(0.38, 1.09, -0.22).applyMatrix4(ctx.car.model.body.matrixWorld);
          this.pos.copy(this.v);
          ctx.car.model.body.getWorldQuaternion(this.tmpQ);
          this.e.set(this.lookPitch - 0.06, Math.PI + this.lookYaw, 0, 'YXZ'); this.quat.setFromEuler(this.e).premultiply(this.tmpQ);
          fov = 74 + clamp(sp / 80, 0, 1) * 10 + (P.nitroOn ? 8 : 0);
          break;
        }
        case 'chase': {
          this.lookYaw = damp(this.lookYaw - ctx.mouseDX * 0.004, 0, ctx.mouseDX ? 0 : 1.2, dt);
          const yaw = P.yaw + this.lookYaw;
          const dist = 6.4 + clamp(sp, 0, 70) * 0.035 + (P.hoverK > 0.5 ? 2 : 0), hgt = 2.0 + sp * 0.006 + (P.hoverK > 0.5 ? 0.8 : 0);
          // camera trails the velocity a little so drifts read clearly
          const vyaw = sp > 6 ? Math.atan2(P.vx, P.vz) : yaw;
          const blendYaw = yaw + wrapAngle(vyaw - yaw) * 0.35;
          this.v.set(P.x - Math.sin(blendYaw) * dist, P.y + hgt, P.z - Math.cos(blendYaw) * dist);
          const g = ctx.col.groundAt(this.v.x, this.v.z, this.v.y, 0) + 0.6; if (this.v.y < g) this.v.y = g;
          if (!this.chaseInit) { this.chasePos.copy(this.v); this.chaseInit = true; }
          const k = 1 - Math.exp(-dt * 7);
          this.chasePos.lerp(this.v, k);
          this.w.set(P.x + Math.sin(P.yaw) * 2.5, P.y + 1.0, P.z + Math.cos(P.yaw) * 2.5);
          this.lookAt(this.chasePos, this.w);
          fov = 66 + clamp(sp / 80, 0, 1) * 16 + (P.nitroOn ? 10 : 0);
          break;
        }
        case 'cinematic': {
          this.cineT += dt;
          if (this.cineT > 7) { this.cineT = 0; this.cineShot = (this.cineShot + 1) % 4; this.fromPos.copy(this.cam.position); this.fromQuat.copy(this.cam.quaternion); this.fromFov = this.cam.fov; this.blend = 0; }
          this.cine += dt * 0.28;
          const a = this.cine, shot = this.cineShot;
          const fwd = this.w.set(Math.sin(P.yaw), 0, Math.cos(P.yaw));
          if (shot === 0) this.v.set(P.x + Math.cos(a) * 9, P.y + 1.4 + Math.sin(a * 0.7) * 1.2, P.z + Math.sin(a) * 9);
          else if (shot === 1) this.v.set(P.x + fwd.x * 7 + fwd.z * 2.5, P.y + 0.45, P.z + fwd.z * 7 - fwd.x * 2.5);
          else if (shot === 2) this.v.set(P.x - fwd.z * 6.5 - fwd.x * 1.5, P.y + 1.0, P.z + fwd.x * 6.5 - fwd.z * 1.5);
          else this.v.set(P.x + Math.cos(a * 0.6) * 22, P.y + 12, P.z + Math.sin(a * 0.6) * 22);
          const g = ctx.col.groundAt(this.v.x, this.v.z, this.v.y + 1, 0) + 0.3; if (this.v.y < g) this.v.y = g;
          this.lookAt(this.v, this.w.set(P.x, P.y + 0.7, P.z));
          fov = shot === 1 ? 42 : shot === 3 ? 48 : 52;
          break;
        }
        case 'top': {
          const h = 34 + clamp(sp, 0, 80) * 0.35 + (P.y > 5 ? P.y * 0.3 : 0);
          this.v.set(P.x - Math.sin(P.yaw) * h * 0.25, P.y + h, P.z - Math.cos(P.yaw) * h * 0.25);
          this.lookAt(this.v, this.w.set(P.x + Math.sin(P.yaw) * 4, P.y, P.z + Math.cos(P.yaw) * 4));
          fov = 55;
          break;
        }
        case 'aerial': {
          const A = this.aerial;
          if (ctx.mouseDX || ctx.mouseDY) { A.yaw -= ctx.mouseDX * 0.004; A.pitch = clamp(A.pitch + ctx.mouseDY * 0.003, 0.15, 1.45); }
          else A.yaw += dt * 0.03;
          A.dist = clamp(A.dist * (1 + ctx.wheel * 0.08), 120, 1100);
          this.v.set(A.tx + Math.sin(A.yaw) * Math.cos(A.pitch) * A.dist, Math.sin(A.pitch) * A.dist + 20, A.tz + Math.cos(A.yaw) * Math.cos(A.pitch) * A.dist);
          this.lookAt(this.v, this.w.set(A.tx, 30, A.tz));
          fov = 50;
          break;
        }
        case 'menu': {
          const L = ctx.city, a = t * 0.035;
          const r = L.half * 0.42;
          this.v.set(Math.cos(a) * r, 46 + Math.sin(t * 0.11) * 14, Math.sin(a) * r);
          this.lookAt(this.v, this.w.set(Math.cos(a + 0.5) * r * 0.2, 70, Math.sin(a + 0.5) * r * 0.2));
          fov = 58;
          break;
        }
      }
      // shake (impacts, nitro)
      if (this.shake > 0.001) {
        this.shake = damp(this.shake, 0, 6, dt);
        this.pos.x += (Math.random() - 0.5) * this.shake * 0.3; this.pos.y += (Math.random() - 0.5) * this.shake * 0.3;
      }
      if (P.nitroOn && (this.mode === 'chase' || this.mode === 'cockpit') && ctx.car.occupied) { this.pos.x += (Math.random() - 0.5) * 0.02; this.pos.y += (Math.random() - 0.5) * 0.02; }
      // blend from the previous view
      if (this.blend < 1) {
        this.blend = Math.min(1, this.blend + dt / this.blendDur);
        const k = smooth(0, 1, this.blend);
        this.cam.position.lerpVectors(this.fromPos, this.pos, k);
        this.cam.quaternion.copy(this.fromQuat).slerp(this.quat, k);
        this.fov = lerp(this.fromFov, fov, k);
      } else {
        this.cam.position.copy(this.pos); this.cam.quaternion.copy(this.quat);
        this.fov = damp(this.fov, fov, 5, dt);
      }
      if (Math.abs(this.cam.fov - this.fov) > 0.01) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
      this.cam.updateMatrixWorld();
    }
  }
}
