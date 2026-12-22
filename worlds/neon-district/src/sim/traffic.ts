/* Ground traffic on the street grid (lanes, intersections, signals, turning on
   Bézier arcs, IDM car-following, lane changes around obstacles, yielding to the
   player) plus free-flowing traffic on the elevated highway loop. */
namespace ND {
  interface TCar {
    kind: number; idx: number; active: boolean;
    onX: boolean; line: number; seg: number; dir: number; lane: number; lat: number;
    s: number; len: number; v: number; v0: number; brake: number;
    turning: boolean; p0x: number; p0z: number; p1x: number; p1z: number; p2x: number; p2z: number; tt: number; tlen: number;
    nOnX: boolean; nLine: number; nSeg: number; nDir: number; nLane: number;
    stuck: number; x: number; z: number; yaw: number; gap: number;
  }
  interface HCar { kind: number; idx: number; active: boolean; lane: number; s: number; v: number; v0: number; x: number; y: number; z: number; yaw: number; brake: number; }
  export interface Obstacle { x: number; y: number; z: number; vx: number; vz: number; r: number; }

  export class Traffic {
    readonly group = new THREE.Group();
    private meshes: THREE.InstancedMesh[] = [];
    private brakeAttr: THREE.InstancedBufferAttribute[] = [];
    cars: TCar[] = []; hcars: HCar[] = [];
    density = 0.6; enabled = true;
    private buckets = new Map<number, TCar[]>();
    private rng: Rng;
    private tmp = { x: 0, z: 0, tx: 0, tz: 0 };
    private q = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0); private sc = new THREE.Vector3(1, 1, 1); private pv = new THREE.Vector3(); private hidden = new THREE.Matrix4().makeTranslation(0, -2000, 0);
    static readonly MAX = 130; static readonly HMAX = 48;
    constructor(private L: Layout, private signals: Signals, private hw: Highway, private mat: THREE.Material, geos: THREE.BufferGeometry[]) {
      this.rng = new Rng(L.p.seed ^ 0x7aff1c);
      const per = Traffic.MAX + Traffic.HMAX;
      const palette = [[0.75, 0.76, 0.8], [0.08, 0.09, 0.11], [0.5, 0.06, 0.08], [0.06, 0.18, 0.35], [0.9, 0.9, 0.92], [0.25, 0.27, 0.3], [0.85, 0.55, 0.05], [0.2, 0.05, 0.3]];
      for (let k = 0; k < 3; k++) {
        const g = geos[k].clone();
        const tint = new Float32Array(per * 3), br = new Float32Array(per);
        for (let i = 0; i < per; i++) { const c = k === 2 ? [0.95, 0.75, 0.08] : this.rng.pick(palette); tint.set(c, i * 3); }
        g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
        const ba = new THREE.InstancedBufferAttribute(br, 1); ba.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aBrake', ba);
        const m = new THREE.InstancedMesh(g, mat, per); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        for (let i = 0; i < per; i++) m.setMatrixAt(i, this.hidden);
        this.meshes.push(m); this.brakeAttr.push(ba); this.group.add(m);
      }
      const used = [0, 0, 0];
      const take = (): [number, number] => { const k = this.rng.next() < 0.62 ? 0 : this.rng.next() < 0.5 ? 1 : 2; return [k, used[k]++]; };
      for (let i = 0; i < Traffic.MAX; i++) { const [k, idx] = take(); this.cars.push({ kind: k, idx, active: false, onX: true, line: 0, seg: 0, dir: 1, lane: 0, lat: 0, s: 0, len: 1, v: 0, v0: 12, brake: 0, turning: false, p0x: 0, p0z: 0, p1x: 0, p1z: 0, p2x: 0, p2z: 0, tt: 0, tlen: 1, nOnX: true, nLine: 0, nSeg: 0, nDir: 1, nLane: 0, stuck: 0, x: 0, z: 0, yaw: 0, gap: 99 }); }
      for (let i = 0; i < Traffic.HMAX; i++) { const [k, idx] = take(); this.hcars.push({ kind: k, idx, active: false, lane: i % 4, s: (i / Traffic.HMAX) * hw.path.length * 4 % hw.path.length, v: 26, v0: this.rng.range(22, 34), x: 0, y: 0, z: 0, yaw: 0, brake: 0 }); }
    }

    private segLen(onX: boolean, line: number, seg: number): number {
      const L = this.L;
      return onX ? (L.gz[seg + 1] - L.roadsZ[seg + 1].width / 2) - (L.gz[seg] + L.roadsZ[seg].width / 2)
        : (L.gx[seg + 1] - L.roadsX[seg + 1].width / 2) - (L.gx[seg] + L.roadsX[seg].width / 2);
    }
    private laneOff(onX: boolean, line: number, lane: number): number { return (onX ? this.L.roadsX[line] : this.L.roadsZ[line]).lanes[lane]; }
    /** world position at distance s on a segment, lateral offset `lat` (right of travel) */
    private pos(onX: boolean, line: number, seg: number, dir: number, s: number, lat: number, out: { x: number; z: number }): void {
      const L = this.L;
      if (onX) {
        const z0 = dir > 0 ? L.gz[seg] + L.roadsZ[seg].width / 2 : L.gz[seg + 1] - L.roadsZ[seg + 1].width / 2;
        out.z = z0 + dir * s; out.x = L.gx[line] - dir * lat;
      } else {
        const x0 = dir > 0 ? L.gx[seg] + L.roadsX[seg].width / 2 : L.gx[seg + 1] - L.roadsX[seg + 1].width / 2;
        out.x = x0 + dir * s; out.z = L.gz[line] + dir * lat;
      }
    }
    private spawn(c: TCar, avoidX: number, avoidZ: number): void {
      const r = this.rng, L = this.L;
      for (let tries = 0; tries < 30; tries++) {
        c.onX = r.chance(0.5); c.line = r.int(0, L.N); c.seg = r.int(0, L.N - 1); c.dir = r.chance(0.5) ? 1 : -1; c.lane = r.int(0, 1);
        c.len = this.segLen(c.onX, c.line, c.seg); c.s = r.range(4, Math.max(5, c.len - 14));
        c.lat = this.laneOff(c.onX, c.line, c.lane);
        this.pos(c.onX, c.line, c.seg, c.dir, c.s, c.lat, this.tmp);
        if (Math.hypot(this.tmp.x - avoidX, this.tmp.z - avoidZ) < 40) continue;
        let clash = false; for (const o of this.cars) if (o !== c && o.active && Math.hypot(o.x - this.tmp.x, o.z - this.tmp.z) < 9) { clash = true; break; }
        if (clash) continue;
        break;
      }
      const blvd = (c.onX ? L.roadsX[c.line] : L.roadsZ[c.line]).boulevard;
      c.v0 = r.range(11, 15.5) * (blvd ? 1.25 : 1); c.v = c.v0 * 0.6; c.turning = false; c.stuck = 0; c.active = true;
      c.x = this.tmp.x; c.z = this.tmp.z;
    }
    reset(px: number, pz: number): void {
      const n = Math.round(Traffic.MAX * this.density);
      this.cars.forEach((c, i) => { c.active = false; if (i < n) this.spawn(c, px, pz); });
      const hn = Math.round(Traffic.HMAX * this.density);
      this.hcars.forEach((h, i) => { h.active = i < hn; h.s = (i * 997.3) % this.hw.path.length; h.v = h.v0; });
    }
    setDensity(d: number, px: number, pz: number): void {
      this.density = d;
      const n = Math.round(Traffic.MAX * d);
      this.cars.forEach((c, i) => { if (i < n && !c.active) this.spawn(c, px, pz); if (i >= n) c.active = false; });
      const hn = Math.round(Traffic.HMAX * d); this.hcars.forEach((h, i) => (h.active = i < hn));
    }

    private chooseNext(c: TCar): void {
      const L = this.L, r = this.rng, N = L.N;
      // intersection indices at the end of this segment
      const I = c.onX ? c.line : c.dir > 0 ? c.seg + 1 : c.seg;
      const J = c.onX ? (c.dir > 0 ? c.seg + 1 : c.seg) : c.line;
      const opts: [boolean, number, number, number, number][] = [];
      // straight
      const ns = c.seg + c.dir; if (ns >= 0 && ns < N) opts.push([c.onX, c.line, ns, c.dir, c.lane], [c.onX, c.line, ns, c.dir, c.lane]);
      if (c.onX) {
        const rd = -c.dir, ld = c.dir; // right turn heads -dir along x
        const rs = rd > 0 ? I : I - 1, ls = ld > 0 ? I : I - 1;
        if (rs >= 0 && rs < N) opts.push([false, J, rs, rd, 1]);
        if (ls >= 0 && ls < N) opts.push([false, J, ls, ld, 0]);
      } else {
        const rd = c.dir, ld = -c.dir;
        const rs = rd > 0 ? J : J - 1, ls = ld > 0 ? J : J - 1;
        if (rs >= 0 && rs < N) opts.push([true, I, rs, rd, 1]);
        if (ls >= 0 && ls < N) opts.push([true, I, ls, ld, 0]);
      }
      const o = opts.length ? r.pick(opts) : [c.onX, c.line, c.seg, -c.dir, c.lane] as [boolean, number, number, number, number];
      [c.nOnX, c.nLine, c.nSeg, c.nDir, c.nLane] = o;
    }
    private beginTurn(c: TCar): void {
      this.pos(c.onX, c.line, c.seg, c.dir, c.len, c.lat, this.tmp); c.p0x = this.tmp.x; c.p0z = this.tmp.z;
      const nl = this.laneOff(c.nOnX, c.nLine, c.nLane);
      this.pos(c.nOnX, c.nLine, c.nSeg, c.nDir, 0, nl, this.tmp); c.p2x = this.tmp.x; c.p2z = this.tmp.z;
      if (c.nOnX === c.onX) { c.p1x = (c.p0x + c.p2x) / 2; c.p1z = (c.p0z + c.p2z) / 2; }
      else if (c.onX) { c.p1x = c.p0x; c.p1z = c.p2z; } else { c.p1x = c.p2x; c.p1z = c.p0z; }
      let l = 0, px = c.p0x, pz = c.p0z;
      for (let k = 1; k <= 8; k++) { const t = k / 8, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, d = t * t; const x = a * c.p0x + b * c.p1x + d * c.p2x, z = a * c.p0z + b * c.p1z + d * c.p2z; l += Math.hypot(x - px, z - pz); px = x; pz = z; }
      c.tlen = Math.max(1, l); c.tt = 0; c.turning = true;
    }
    private key(onX: boolean, line: number, seg: number, dir: number, lane: number): number { return ((((onX ? 1 : 0) * 8 + line) * 8 + seg) * 2 + (dir > 0 ? 1 : 0)) * 2 + lane; }

    update(dt: number, obstacles: Obstacle[], pedNear: (x: number, z: number, r: number) => boolean): void {
      const L = this.L;
      // bucket by lane for leader lookup
      this.buckets.forEach((a) => (a.length = 0));
      for (const c of this.cars) {
        if (!c.active) continue;
        const k = c.turning ? this.key(c.nOnX, c.nLine, c.nSeg, c.nDir, c.nLane) : this.key(c.onX, c.line, c.seg, c.dir, c.lane);
        let a = this.buckets.get(k); if (!a) this.buckets.set(k, (a = [])); a.push(c);
      }
      for (const c of this.cars) {
        if (!c.active || !this.enabled) continue;
        let gap = 999, lv = 0;
        const myS = c.turning ? (c.tt - 1) * c.tlen : c.s;
        const a = this.buckets.get(c.turning ? this.key(c.nOnX, c.nLine, c.nSeg, c.nDir, c.nLane) : this.key(c.onX, c.line, c.seg, c.dir, c.lane));
        if (a) for (const o of a) { if (o === c) continue; const os = o.turning ? (o.tt - 1) * o.tlen : o.s; const d = os - myS; if (d > 0 && d - 4.8 < gap) { gap = d - 4.8; lv = o.v; } }
        // signal at the end of the segment
        if (!c.turning) {
          const I = c.onX ? c.line : c.dir > 0 ? c.seg + 1 : c.seg, J = c.onX ? (c.dir > 0 ? c.seg + 1 : c.seg) : c.line;
          const st = this.signals.state(I, J, c.onX);
          const toLine = c.len - 5.5 - c.s;
          if (st !== Light.Green && toLine > -0.5) {
            const canStop = toLine > (c.v * c.v) / (2 * 5) || st === Light.Red;
            if (canStop && toLine < gap) { gap = Math.max(0, toLine); lv = 0; }
          }
        } else if (c.tt < 0.6 && pedNear((c.p1x + c.p2x) / 2, (c.p1z + c.p2z) / 2, 4)) { gap = Math.min(gap, (0.6 - c.tt) * c.tlen); lv = 0; }
        // player car / walker ahead in our path
        const hx = Math.sin(c.yaw), hz = Math.cos(c.yaw);
        for (const ob of obstacles) {
          const dx = ob.x - c.x, dz = ob.z - c.z, along = dx * hx + dz * hz, lat = Math.abs(dx * hz - dz * hx);
          if (along > 0 && along < 45 && lat < ob.r + 1.1 && ob.y < 2.5) { const g = along - 2.4 - ob.r; if (g < gap) { gap = Math.max(0, g); lv = Math.max(0, ob.vx * hx + ob.vz * hz); } }
        }
        c.gap = gap;
        // IDM acceleration
        const v0 = c.turning ? 7.5 : c.v0, amax = 2.4, b = 3.8, T = 1.1, s0 = 2.2;
        const sStar = s0 + Math.max(0, c.v * T + (c.v * (c.v - lv)) / (2 * Math.sqrt(amax * b)));
        let acc = amax * (1 - Math.pow(c.v / v0, 4) - Math.pow(sStar / Math.max(gap, 0.1), 2));
        acc = clamp(acc, -9, amax);
        c.v = Math.max(0, c.v + acc * dt);
        c.brake = damp(c.brake, acc < -0.8 || c.v < 0.3 ? 1 : 0, 10, dt);
        // stuck behind a stopped obstacle: change lane (or respawn if hopeless)
        if (c.v < 0.4 && gap < 6) c.stuck += dt; else c.stuck = Math.max(0, c.stuck - dt * 2);
        if (!c.turning && c.stuck > 2.5 && c.s < c.len - 14) { c.lane = 1 - c.lane; c.stuck = -3; }
        if (c.stuck > 40) { this.spawn(c, obstacles[0]?.x ?? 0, obstacles[0]?.z ?? 0); continue; }
        // advance
        if (c.turning) {
          c.tt += (c.v * dt) / c.tlen;
          if (c.tt >= 1) { c.turning = false; c.onX = c.nOnX; c.line = c.nLine; c.seg = c.nSeg; c.dir = c.nDir; c.lane = c.nLane; c.len = this.segLen(c.onX, c.line, c.seg); c.s = (c.tt - 1) * c.tlen; c.lat = this.laneOff(c.onX, c.line, c.lane); }
        } else {
          c.s += c.v * dt;
          if (c.s >= c.len) { this.chooseNext(c); this.beginTurn(c); c.tt = (c.s - c.len) / c.tlen; }
        }
        // world pose
        const ox = c.x, oz = c.z;
        if (c.turning) {
          const t = clamp(c.tt, 0, 1), A = (1 - t) * (1 - t), B = 2 * (1 - t) * t, D = t * t;
          c.x = A * c.p0x + B * c.p1x + D * c.p2x; c.z = A * c.p0z + B * c.p1z + D * c.p2z;
          const dx = 2 * (1 - t) * (c.p1x - c.p0x) + 2 * t * (c.p2x - c.p1x), dz = 2 * (1 - t) * (c.p1z - c.p0z) + 2 * t * (c.p2z - c.p1z);
          if (dx * dx + dz * dz > 1e-6) c.yaw = Math.atan2(dx, dz);
        } else {
          c.lat = damp(c.lat, this.laneOff(c.onX, c.line, c.lane), 1.6, dt);
          this.pos(c.onX, c.line, c.seg, c.dir, c.s, c.lat, this.tmp); c.x = this.tmp.x; c.z = this.tmp.z;
          const yaw = c.onX ? (c.dir > 0 ? 0 : Math.PI) : c.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
          const lateralV = dt > 0 ? ((c.x - ox) * Math.cos(yaw) - (c.z - oz) * Math.sin(yaw)) / dt : 0;
          c.yaw = yaw + clamp(lateralV * 0.05, -0.2, 0.2);
        }
      }
      void L;
      // highway loop
      const P = this.hw.path, hl = P.length;
      const lanes = [1.75, 5.25, -1.75, -5.25];
      for (const h of this.hcars) {
        if (!h.active || !this.enabled) continue;
        const fwd = h.lane < 2 ? 1 : -1;
        let gap = 999, lv = 0;
        for (const o of this.hcars) { if (o === h || !o.active || o.lane !== h.lane) continue; let d = (o.s - h.s) * fwd; d = ((d % hl) + hl) % hl; if (d - 5 < gap) { gap = d - 5; lv = o.v; } }
        for (const ob of obstacles) {
          const dx = ob.x - h.x, dz = ob.z - h.z, hx = Math.sin(h.yaw), hz = Math.cos(h.yaw), along = dx * hx + dz * hz, lat = Math.abs(dx * hz - dz * hx);
          if (along > 0 && along < 50 && lat < ob.r + 1.2 && Math.abs(ob.y - h.y) < 2.5) { const g = along - 2.4 - ob.r; if (g < gap) { gap = Math.max(0, g); lv = 0; } }
        }
        const sStar = 2.5 + Math.max(0, h.v * 1.0 + (h.v * (h.v - lv)) / (2 * Math.sqrt(2.5 * 4)));
        const acc = clamp(2.5 * (1 - Math.pow(h.v / h.v0, 4) - Math.pow(sStar / Math.max(gap, 0.1), 2)), -9, 2.5);
        h.v = Math.max(0, h.v + acc * dt); h.brake = damp(h.brake, acc < -0.8 ? 1 : 0, 10, dt);
        h.s = (h.s + h.v * dt * fwd + hl) % hl;
        P.at(h.s, lanes[h.lane], this.tmp);
        h.x = this.tmp.x; h.z = this.tmp.z; h.y = this.hw.height(h.x, h.z);
        h.yaw = Math.atan2(this.tmp.tx * fwd, this.tmp.tz * fwd);
      }
      // instance matrices
      const ba = this.brakeAttr;
      for (const c of this.cars) {
        const m = this.meshes[c.kind];
        if (!c.active || !this.enabled) { m.setMatrixAt(c.idx, this.hidden); continue; }
        this.q.setFromAxisAngle(this.up, c.yaw); M1.compose(this.pv.set(c.x, 0, c.z), this.q, this.sc);
        m.setMatrixAt(c.idx, M1); ba[c.kind].setX(c.idx, c.brake);
      }
      for (const h of this.hcars) {
        const m = this.meshes[h.kind];
        if (!h.active || !this.enabled) { m.setMatrixAt(h.idx, this.hidden); continue; }
        const pitch = -Math.atan2(this.hw.height(h.x + Math.sin(h.yaw) * 2, h.z + Math.cos(h.yaw) * 2) - h.y, 2);
        E1.set(pitch, h.yaw, 0, 'YXZ'); this.q.setFromEuler(E1); M1.compose(this.pv.set(h.x, h.y, h.z), this.q, this.sc);
        m.setMatrixAt(h.idx, M1); ba[h.kind].setX(h.idx, h.brake);
      }
      for (let k = 0; k < 3; k++) { this.meshes[k].instanceMatrix.needsUpdate = true; ba[k].needsUpdate = true; }
    }
    /** nearby NPC cars for player collision */
    near(x: number, z: number, r: number, out: { x: number; z: number; yaw: number }[]): void {
      out.length = 0;
      for (const c of this.cars) if (c.active && Math.abs(c.x - x) < r && Math.abs(c.z - z) < r) out.push(c);
    }
    nearHw(x: number, z: number, y: number, r: number, out: { x: number; z: number; yaw: number }[]): void {
      for (const h of this.hcars) if (h.active && Math.abs(h.x - x) < r && Math.abs(h.z - z) < r && Math.abs(h.y - y) < 2.5) out.push(h);
    }
    /** positions for the minimap */
    forEach(fn: (x: number, z: number) => void): void { for (const c of this.cars) if (c.active) fn(c.x, c.z); for (const h of this.hcars) if (h.active) fn(h.x, h.z); }
    dispose(): void { this.meshes.forEach((m) => m.geometry.dispose()); this.group.clear(); }
  }
}
