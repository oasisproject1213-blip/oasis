/* Flying traffic: spinner-style cars circling street canyons on rounded loops at
   different altitudes and speeds, plus a high skyway of long straight lanes. */
namespace ND {
  interface Flyer { path: LoopPath | null; s: number; v: number; dir: number; y: number; ax: number; az: number; bx: number; bz: number; x: number; z: number; yaw: number; bank: number; idx: number; }
  export class Flyers {
    readonly group = new THREE.Group();
    private mesh: THREE.InstancedMesh; private list: Flyer[] = []; enabled = true;
    private o = { x: 0, z: 0, tx: 0, tz: 0 }; private q = new THREE.Quaternion(); private e = new THREE.Euler(); private one = new THREE.Vector3(1, 1, 1); private p = new THREE.Vector3();
    constructor(private L: Layout, mat: THREE.Material, geo: THREE.BufferGeometry, count = 46) {
      const r = new Rng(L.p.seed ^ 0xf1f1);
      const g = geo.clone();
      const tint = new Float32Array(count * 3), br = new Float32Array(count);
      const pal = [[0.85, 0.86, 0.9], [0.08, 0.09, 0.12], [0.6, 0.08, 0.3], [0.1, 0.3, 0.5]];
      for (let i = 0; i < count; i++) tint.set(r.pick(pal), i * 3);
      g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3)); g.setAttribute('aBrake', new THREE.InstancedBufferAttribute(br, 1));
      this.mesh = new THREE.InstancedMesh(g, mat, count); this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(this.mesh);
      const N = L.N, loops: LoopPath[] = [];
      for (let k = 0; k < 14; k++) {
        const i0 = r.int(0, N - 2), i1 = r.int(i0 + 2, N), j0 = r.int(0, N - 2), j1 = r.int(j0 + 2, N);
        loops.push(new LoopPath(L.gx[i0], L.gz[j0], L.gx[i1], L.gz[j1], 16));
      }
      for (let i = 0; i < count; i++) {
        const sky = i % 4 === 3;
        const f: Flyer = { path: null, s: 0, v: r.range(14, 34), dir: r.chance(0.5) ? 1 : -1, y: r.range(34, 118), ax: 0, az: 0, bx: 0, bz: 0, x: 0, z: 0, yaw: 0, bank: 0, idx: i };
        if (sky) {
          const a = r.range(0, TAU), R = L.half + 300, off = r.range(-L.half * 0.6, L.half * 0.6);
          const cx = Math.cos(a), cz = Math.sin(a), px = -cz, pz = cx;
          f.ax = -cx * R + px * off; f.az = -cz * R + pz * off; f.bx = cx * R + px * off; f.bz = cz * R + pz * off;
          f.y = r.range(150, 215); f.v = r.range(45, 70); f.s = r.range(0, 1);
        } else { f.path = r.pick(loops); f.s = r.range(0, f.path.length); f.y += (loops.indexOf(f.path) % 3) * 6; }
        this.list.push(f);
      }
    }
    update(dt: number): void {
      for (const f of this.list) {
        if (!this.enabled) { M1.makeTranslation(0, -3000, 0); this.mesh.setMatrixAt(f.idx, M1); continue; }
        const oy = f.yaw;
        if (f.path) {
          f.s += f.v * f.dir * dt; this.f(f.path, f.s, f.dir);
          f.x = this.o.x; f.z = this.o.z; f.yaw = Math.atan2(this.o.tx * f.dir, this.o.tz * f.dir);
        } else {
          const len = Math.hypot(f.bx - f.ax, f.bz - f.az);
          f.s += (f.v * dt) / len; if (f.s > 1) f.s -= 1;
          f.x = f.ax + (f.bx - f.ax) * f.s; f.z = f.az + (f.bz - f.az) * f.s; f.yaw = Math.atan2(f.bx - f.ax, f.bz - f.az);
        }
        const yr = dt > 0 ? wrapAngle(f.yaw - oy) / dt : 0;
        f.bank = damp(f.bank, clamp(-yr * 0.6, -0.6, 0.6), 4, dt);
        const bob = Math.sin(performance.now() * 0.0011 + f.idx) * 0.6;
        this.e.set(0.04, f.yaw, f.bank, 'YXZ'); this.q.setFromEuler(this.e);
        M1.compose(this.p.set(f.x, f.y + bob, f.z), this.q, this.one); this.mesh.setMatrixAt(f.idx, M1);
      }
      this.mesh.instanceMatrix.needsUpdate = true;
    }
    private f(p: LoopPath, s: number, dir: number): void { p.at(s, dir > 0 ? 3 : -3, this.o); }
    forEach(fn: (x: number, z: number) => void): void { for (const f of this.list) if (f.path) fn(f.x, f.z); }
    dispose(): void { this.mesh.geometry.dispose(); this.group.clear(); }
  }
}
