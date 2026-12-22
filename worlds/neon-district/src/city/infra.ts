/* Elevated infrastructure: the drivable highway loop (with a dip to street level you
   can drive onto) and the elevated rail loop with its train. */
namespace ND {
  /** closed path sampled every metre: rounded rectangle */
  export class LoopPath {
    xs: number[] = []; zs: number[] = []; tx: number[] = []; tz: number[] = []; length = 0;
    constructor(x0: number, z0: number, x1: number, z1: number, R: number) {
      const pts: [number, number][] = [];
      const arc = (cx: number, cz: number, a0: number) => { for (let i = 0; i <= 24; i++) { const a = a0 + (i / 24) * (Math.PI / 2); pts.push([cx + Math.cos(a) * R, cz + Math.sin(a) * R]); } };
      // counter-clockwise from the south-west corner (seen from above, +x right, +z down the screen)
      pts.push([x0 + R, z0]); pts.push([x1 - R, z0]); arc(x1 - R, z0 + R, -Math.PI / 2);
      pts.push([x1, z1 - R]); arc(x1 - R, z1 - R, 0);
      pts.push([x0 + R, z1]); arc(x0 + R, z1 - R, Math.PI / 2);
      pts.push([x0, z0 + R]); arc(x0 + R, z0 + R, Math.PI);
      // resample to 1 m
      let acc = 0; const segs: { a: [number, number]; b: [number, number]; l: number; s: number }[] = [];
      for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) continue; segs.push({ a, b, l, s: acc }); acc += l; }
      this.length = acc;
      let k = 0;
      for (let s = 0; s < acc; s += 1) {
        while (k < segs.length - 1 && segs[k].s + segs[k].l < s) k++;
        const g = segs[k], f = (s - g.s) / g.l;
        this.xs.push(g.a[0] + (g.b[0] - g.a[0]) * f); this.zs.push(g.a[1] + (g.b[1] - g.a[1]) * f);
        this.tx.push((g.b[0] - g.a[0]) / g.l); this.tz.push((g.b[1] - g.a[1]) / g.l);
      }
    }
    /** point at arc length s with a lateral offset (positive = right of travel) */
    at(s: number, lat: number, out: { x: number; z: number; tx: number; tz: number }): void {
      const n = this.xs.length; s = ((s % this.length) + this.length) % this.length;
      const i = Math.floor(s) % n, j = (i + 1) % n, f = s - Math.floor(s);
      const tx = this.tx[i] + (this.tx[j] - this.tx[i]) * f, tz = this.tz[i] + (this.tz[j] - this.tz[i]) * f, tl = Math.hypot(tx, tz) || 1;
      out.tx = tx / tl; out.tz = tz / tl;
      out.x = this.xs[i] + (this.xs[j] - this.xs[i]) * f - out.tz * lat;
      out.z = this.zs[i] + (this.zs[j] - this.zs[i]) * f + out.tx * lat;
    }
  }

  export class Highway implements SurfaceProvider {
    readonly group = new THREE.Group();
    readonly path: LoopPath;
    private disposables: { dispose(): void }[] = [];
    constructor(private L: Layout, private col: CollisionWorld, private mats: { deck: THREE.Material; prop: THREE.Material; neon: THREE.Material }) {
      const h = L.hw; this.path = new LoopPath(h.x0, h.z0, h.x1, h.z1, h.r);
    }
    height(x: number, z: number): number { return this.L.hwHeightAt(x, z); }

    generate(): void {
      const P = this.path, L = this.L, top = new GeoBuilder(), body = new GeoBuilder(), glow = new GeoBuilder().attr('aCol', 3).attr('aP', 2);
      const o = { x: 0, z: 0, tx: 0, tz: 0 }, o2 = { x: 0, z: 0, tx: 0, tz: 0 };
      const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3();
      const step = 2, W = HW_HALF;
      let lastPillar = -100;
      for (let s = 0; s < P.length; s += step) {
        const s1 = Math.min(s + step, P.length);
        const pt = (ss: number, lat: number, oo: typeof o) => { P.at(ss, lat, oo); return this.height(oo.x, oo.z); };
        const hl0 = pt(s, -W, o), hl1 = pt(s1, -W, o2); A.set(o.x, hl0, o.z); D.set(o2.x, hl1, o2.z);
        const hr0 = pt(s, W, o), hr1 = pt(s1, W, o2); B.set(o.x, hr0, o.z); C.set(o2.x, hr1, o2.z);
        const hc = this.height(o.x, o.z);
        top.quad(A, B, C, D, up, [[-W, s], [W, s], [W, s1], [-W, s1]]);
        // sides + underside (or a solid embankment near the dip)
        for (const side of [-1, 1]) {
          const lat = side * W;
          const h0 = pt(s, lat, o), x0 = o.x, z0 = o.z, h1 = pt(s1, lat, o2), x1 = o2.x, z1 = o2.z;
          N.set(-o.tz * side, 0, o.tx * side);
          const b0 = h0 < 4.5 ? 0 : h0 - 1.3, b1 = h1 < 4.5 ? 0 : h1 - 1.3;
          if (h0 > 0.05 || h1 > 0.05) body.quad(new THREE.Vector3(x0, b0, z0), new THREE.Vector3(x1, b1, z1), new THREE.Vector3(x1, h1, z1), new THREE.Vector3(x0, h0, z0), N, [[s, 0], [s1, 0], [s1, 1], [s, 1]]);
          // jersey barrier + neon rail (with a gap where the road meets the street)
          const dip = Math.abs(o.x - L.hw.dipX) < L.hw.flat && Math.abs(o.z - L.hw.z0) < 20;
          if (!dip) {
            const ix = -o.tz * side * 0.5, iz = o.tx * side * 0.5;
            body.quad(new THREE.Vector3(x0 - ix, h0, z0 - iz), new THREE.Vector3(x1 - ix, h1, z1 - iz), new THREE.Vector3(x1 - ix, h1 + 1.0, z1 - iz), new THREE.Vector3(x0 - ix, h0 + 1.0, z0 - iz), N.clone().negate(), [[0, 0], [1, 0], [1, 1], [0, 1]]);
            body.quad(new THREE.Vector3(x0 - ix, h0 + 1.0, z0 - iz), new THREE.Vector3(x1 - ix, h1 + 1.0, z1 - iz), new THREE.Vector3(x1, h1 + 1.0, z1), new THREE.Vector3(x0, h0 + 1.0, z0), up, [[0, 0], [1, 0], [1, 1], [0, 1]]);
            body.quad(new THREE.Vector3(x0, h0 - 0.2, z0), new THREE.Vector3(x1, h1 - 0.2, z1), new THREE.Vector3(x1, h1 + 1.0, z1), new THREE.Vector3(x0, h0 + 1.0, z0), N, [[0, 0], [1, 0], [1, 1], [0, 1]]);
            const c = side > 0 ? [0.1, 0.85, 1] : [1, 0.1, 0.7];
            glow.set('aCol', c[0], c[1], c[2]).set('aP', s / 300, 1);
            glow.quad(new THREE.Vector3(x0 - ix * 1.02, h0 + 0.82, z0 - iz * 1.02), new THREE.Vector3(x1 - ix * 1.02, h1 + 0.82, z1 - iz * 1.02), new THREE.Vector3(x1 - ix * 1.02, h1 + 0.95, z1 - iz * 1.02), new THREE.Vector3(x0 - ix * 1.02, h0 + 0.95, z0 - iz * 1.02), N.clone().negate(), [[0, 0], [1, 0], [1, 1], [0, 1]]);
            glow.quad(new THREE.Vector3(x0 + ix * 0.02, h0 - 0.15, z0 + iz * 0.02), new THREE.Vector3(x1 + ix * 0.02, h1 - 0.15, z1 + iz * 0.02), new THREE.Vector3(x1 + ix * 0.02, h1 - 0.02, z1 + iz * 0.02), new THREE.Vector3(x0 + ix * 0.02, h0 - 0.02, z0 + iz * 0.02), N, [[0, 0], [1, 0], [1, 1], [0, 1]]);
          }
        }
        // underside
        P.at(s, -W, o); P.at(s1, W, o2);
        if (hc >= 4.5) {
          const pa = { x: 0, z: 0, tx: 0, tz: 0 }, pb = { x: 0, z: 0, tx: 0, tz: 0 }, pc = { x: 0, z: 0, tx: 0, tz: 0 }, pd = { x: 0, z: 0, tx: 0, tz: 0 };
          P.at(s, -W, pa); P.at(s, W, pb); P.at(s1, W, pc); P.at(s1, -W, pd);
          body.quad(new THREE.Vector3(pa.x, this.height(pa.x, pa.z) - 1.3, pa.z), new THREE.Vector3(pb.x, this.height(pb.x, pb.z) - 1.3, pb.z), new THREE.Vector3(pc.x, this.height(pc.x, pc.z) - 1.3, pc.z), new THREE.Vector3(pd.x, this.height(pd.x, pd.z) - 1.3, pd.z), new THREE.Vector3(0, -1, 0), [[0, 0], [1, 0], [1, 1], [0, 1]]);
        }
        // pillars
        if (hc > 6 && s - lastPillar > 27) {
          P.at(s, 0, o);
          const inX = L.roadsX.some((r) => Math.abs(o.x - r.pos) < 0.5 && r.boulevard), inZ = L.roadsZ.some((r) => Math.abs(o.z - r.pos) < 0.5 && r.boulevard);
          // keep intersections clear
          const nearCross = L.gx.some((g) => Math.abs(o.x - g) < 12) && L.gz.some((g) => Math.abs(o.z - g) < 12);
          if ((inX || inZ) && !nearCross) {
            lastPillar = s;
            body.cyl(o.x, o.z, 1.1, 0.95, 0, hc - 1.2, 12);
            body.obox(o.x, hc - 1.6, o.z, 1.3, 0.45, 1.3, Math.atan2(o.tx, o.tz));
            body.obox(o.x, hc - 1.25, o.z, 6.5 * Math.abs(o.tz) + 1.2 * Math.abs(o.tx), 0.35, 6.5 * Math.abs(o.tx) + 1.2 * Math.abs(o.tz), 0);
            this.col.addCircle(o.x, o.z, 1.15, 0, hc - 1.2);
            glow.set('aCol', 1, 0.5, 0.15).set('aP', s / 100, 3);
            glow.cyl(o.x, o.z, 1.13, 1.13, 2.0, 2.3, 12, false);
          }
        }
      }
      const add = (gb: GeoBuilder, m: THREE.Material, name: string, layer = 0) => { const g = gb.build(); const mesh = new THREE.Mesh(g, m); mesh.name = name; if (layer) mesh.layers.set(layer); this.group.add(mesh); this.disposables.push(g); };
      add(top, this.mats.deck, 'hw-deck'); add(body, this.mats.prop, 'hw-body'); add(glow, this.mats.neon, 'hw-neon');
    }

    // --- SurfaceProvider
    surfaceAt(x: number, z: number, yRef: number, tol: number): number {
      const d = Math.abs(this.L.hwSdf(x, z));
      if (d > HW_HALF + 0.3) return -1e9;
      const h = this.height(x, z);
      return h <= yRef + tol ? h : -1e9;
    }
    constrain(p: { x: number; z: number }, r: number, yFeet: number, c: Contact): boolean {
      const L = this.L, sd = L.hwSdf(p.x, p.z), d = Math.abs(sd);
      if (d > HW_HALF + r + 0.5) return false;
      const h = this.height(p.x, p.z);
      const e = 0.5, gx = (Math.abs(L.hwSdf(p.x + e, p.z)) - Math.abs(L.hwSdf(p.x - e, p.z))) / (2 * e), gz = (Math.abs(L.hwSdf(p.x, p.z + e)) - Math.abs(L.hwSdf(p.x, p.z - e))) / (2 * e);
      const gl = Math.hypot(gx, gz) || 1, nx = gx / gl, nz = gz / gl; // points away from the centre line
      const onDeck = yFeet >= h - 0.7;
      if (onDeck) {
        if (h < 0.3) return false; // at-grade section: open
        const dip = Math.abs(p.x - L.hw.dipX) < L.hw.flat + 4 && Math.abs(p.z - L.hw.z0) < 20;
        const lim = HW_HALF - 0.5 - r;
        if (dip || d <= lim || d > HW_HALF + 0.3) return false;
        const push = d - lim; p.x -= nx * push; p.z -= nz * push;
        c.hit = true; c.nx = -nx; c.nz = -nz; c.depth = push; return true;
      }
      if (h < 4.5 && h > 0.3 && d < HW_HALF + r) {
        // solid ramp embankment
        const push = HW_HALF + r - d; p.x += nx * push; p.z += nz * push;
        c.hit = true; c.nx = nx; c.nz = nz; c.depth = push; return true;
      }
      return false;
    }
    dispose(): void { this.disposables.forEach((d) => d.dispose()); this.disposables.length = 0; this.group.clear(); }
  }

  export class Rail {
    readonly group = new THREE.Group();
    readonly path: LoopPath;
    private cars: THREE.Group[] = [];
    s = 0; speed = 24;
    private disposables: { dispose(): void }[] = [];
    constructor(private L: Layout, private col: CollisionWorld, private mats: { prop: THREE.Material; neon: THREE.Material; car: THREE.Material }) {
      const r = L.rail; this.path = new LoopPath(r.x0, r.z0, r.x1, r.z1, r.r);
    }
    generate(): void {
      const P = this.path, L = this.L, body = new GeoBuilder(), glow = new GeoBuilder().attr('aCol', 3).attr('aP', 2);
      const o = { x: 0, z: 0, tx: 0, tz: 0 }, o2 = { x: 0, z: 0, tx: 0, tz: 0 };
      const Y = RAIL_Y;
      let lastP = -100;
      for (let s = 0; s < P.length; s += 3) {
        P.at(s, 0, o); P.at(s + 3, 0, o2);
        const nx = -o.tz, nz = o.tx;
        // box-girder guideway
        for (const side of [-1, 1]) {
          const ax = o.x + nx * 1.4 * side, az = o.z + nz * 1.4 * side, bx = o2.x + -o2.tz * 1.4 * side, bz = o2.z + o2.tx * 1.4 * side;
          body.quad(new THREE.Vector3(ax, Y - 1.6, az), new THREE.Vector3(bx, Y - 1.6, bz), new THREE.Vector3(bx, Y, bz), new THREE.Vector3(ax, Y, az), new THREE.Vector3(nx * side, 0, nz * side), [[0, 0], [1, 0], [1, 1], [0, 1]]);
          glow.set('aCol', 0.6, 0.3, 1).set('aP', s / 200, 1);
          glow.quad(new THREE.Vector3(ax + nx * side * 0.03, Y - 0.5, az + nz * side * 0.03), new THREE.Vector3(bx + nx * side * 0.03, Y - 0.5, bz + nz * side * 0.03), new THREE.Vector3(bx + nx * side * 0.03, Y - 0.35, bz + nz * side * 0.03), new THREE.Vector3(ax + nx * side * 0.03, Y - 0.35, az + nz * side * 0.03), new THREE.Vector3(nx * side, 0, nz * side), [[0, 0], [1, 0], [1, 1], [0, 1]]);
        }
        const l = (k: number) => new THREE.Vector3(o.x + nx * 1.4 * k, Y, o.z + nz * 1.4 * k), m = (k: number) => new THREE.Vector3(o2.x - o2.tz * 1.4 * k, Y, o2.z + o2.tx * 1.4 * k);
        body.quad(l(-1), l(1), m(1), m(-1), new THREE.Vector3(0, 1, 0), [[0, 0], [1, 0], [1, 1], [0, 1]]);
        const lb = (k: number) => new THREE.Vector3(o.x + nx * 1.4 * k, Y - 1.6, o.z + nz * 1.4 * k), mb = (k: number) => new THREE.Vector3(o2.x - o2.tz * 1.4 * k, Y - 1.6, o2.z + o2.tx * 1.4 * k);
        body.quad(lb(-1), lb(1), mb(1), mb(-1), new THREE.Vector3(0, -1, 0), [[0, 0], [1, 0], [1, 1], [0, 1]]);
        // pillars only on road medians, away from intersections
        const onRoad = L.roadsX.some((r) => Math.abs(o.x - r.pos) < 0.5) || L.roadsZ.some((r) => Math.abs(o.z - r.pos) < 0.5);
        const nearCross = L.gx.some((g) => Math.abs(o.x - g) < 13) && L.gz.some((g) => Math.abs(o.z - g) < 13);
        const underHw = Math.abs(L.hwSdf(o.x, o.z)) < HW_HALF + 2;
        if (onRoad && !nearCross && !underHw && s - lastP > 34) {
          lastP = s;
          body.cyl(o.x, o.z, 0.9, 0.75, 0, Y - 1.6, 10);
          body.obox(o.x, Y - 2.1, o.z, 1.8, 0.5, 1.8, Math.atan2(o.tx, o.tz));
          this.col.addCircle(o.x, o.z, 0.95, 0, Y - 1.6);
        }
      }
      const add = (gb: GeoBuilder, m: THREE.Material, name: string) => { const g = gb.build(); const mesh = new THREE.Mesh(g, m); mesh.name = name; this.group.add(mesh); this.disposables.push(g); };
      add(body, this.mats.prop, 'rail-body'); add(glow, this.mats.neon, 'rail-neon');
      // the train: 5 cars, rounded noses, lit window band
      for (let k = 0; k < 5; k++) {
        const gb = new GeoBuilder(), gg = new GeoBuilder().attr('aCol', 3).attr('aP', 2);
        const len = 14, nose = k === 0 ? 1 : k === 4 ? -1 : 0;
        const sec = (z: number, sc: number): P2[] => { const out: P2[] = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; out.push({ x: Math.cos(a) * 1.55 * sc, z: Math.sin(a) * 1.7 * sc }); } void z; return out; };
        void sec;
        gb.box(-1.55, 0.2, -len / 2 + (nose < 0 ? 2.5 : 0.3), 1.55, 3.4, len / 2 - (nose > 0 ? 2.5 : 0.3));
        if (nose !== 0) {
          // tapered nose wedge
          const zf = nose * (len / 2 - 2.5), zt = nose * (len / 2);
          const pts = [new THREE.Vector3(-1.55, 0.2, zf), new THREE.Vector3(1.55, 0.2, zf), new THREE.Vector3(1.55, 3.4, zf), new THREE.Vector3(-1.55, 3.4, zf), new THREE.Vector3(-1.2, 0.5, zt), new THREE.Vector3(1.2, 0.5, zt), new THREE.Vector3(0.9, 1.6, zt), new THREE.Vector3(-0.9, 1.6, zt)];
          const q = (a: number, b: number, c: number, d: number, n: THREE.Vector3) => gb.quad(pts[a], pts[b], pts[c], pts[d], n, [[0, 0], [1, 0], [1, 1], [0, 1]]);
          q(0, 1, 5, 4, new THREE.Vector3(0, -1, 0)); q(3, 2, 6, 7, new THREE.Vector3(0, 0.7, nose * 0.7).normalize()); q(1, 2, 6, 5, new THREE.Vector3(1, 0, 0)); q(0, 3, 7, 4, new THREE.Vector3(-1, 0, 0)); q(4, 5, 6, 7, new THREE.Vector3(0, 0, nose));
          gg.set('aCol', 1, 0.95, 0.85).set('aP', 0, 0); gg.obox(0, 1.05, zt + nose * 0.02, 0.9, 0.12, 0.02, 0);
        }
        gg.set('aCol', 0.45, 0.85, 1).set('aP', k * 0.2, 3);
        for (const side of [-1, 1]) gg.obox(side * 1.57, 2.25, 0, 0.02, 0.45, len / 2 - 1.2, 0);
        gg.set('aCol', 1, 0.2, 0.6).set('aP', k * 0.2, 0);
        for (const side of [-1, 1]) gg.obox(side * 1.57, 0.6, 0, 0.02, 0.05, len / 2 - 0.5, 0);
        const g1 = gb.build(), g2 = gg.build();
        const grp = new THREE.Group(); grp.add(new THREE.Mesh(g1, this.mats.car)); grp.add(new THREE.Mesh(g2, this.mats.neon));
        this.group.add(grp); this.cars.push(grp); this.disposables.push(g1, g2);
      }
    }
    update(dt: number): void {
      this.s = (this.s + this.speed * dt) % this.path.length;
      const o = { x: 0, z: 0, tx: 0, tz: 0 };
      this.cars.forEach((c, k) => {
        this.path.at(this.s - k * 14.6, 0, o);
        c.position.set(o.x, RAIL_Y, o.z);
        c.rotation.set(0, Math.atan2(o.tx, o.tz), 0);
      });
    }
    /** lead car position for audio */
    head(out: THREE.Vector3): THREE.Vector3 { const c = this.cars[2]; return c ? out.copy(c.position) : out.set(0, -999, 0); }
    dispose(): void { this.disposables.forEach((d) => d.dispose()); this.disposables.length = 0; this.group.clear(); this.cars.length = 0; }
  }
}
