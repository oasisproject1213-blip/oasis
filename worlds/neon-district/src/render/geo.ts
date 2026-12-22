/* Procedural geometry accumulator: walls, caps, boxes and strips are appended into
   flat arrays and turned into one BufferGeometry, so a whole city layer is one draw call. */
namespace ND {
  export type P2 = { x: number; z: number };

  export class GeoBuilder {
    pos: number[] = []; nor: number[] = []; uv: number[] = [];
    extra: Map<string, { size: number; data: number[] }> = new Map();
    private cur: Map<string, number[]> = new Map();

    /** declare a per-vertex attribute, set its current value with set() */
    attr(name: string, size: number): this { this.extra.set(name, { size, data: [] }); this.cur.set(name, new Array(size).fill(0)); return this; }
    set(name: string, ...v: number[]): this { const c = this.cur.get(name)!; for (let i = 0; i < c.length; i++) c[i] = v[i] ?? 0; return this; }

    vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number): void {
      this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.uv.push(u, v);
      this.extra.forEach((e, k) => { const c = this.cur.get(k)!; for (let i = 0; i < e.size; i++) e.data.push(c[i]); });
    }
    /** triangle whose winding is corrected to face along n (flat normal) */
    tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, n: THREE.Vector3, ua: number[], ub: number[], uc: number[]): void {
      const e1x = b.x - a.x, e1y = b.y - a.y, e1z = b.z - a.z, e2x = c.x - a.x, e2y = c.y - a.y, e2z = c.z - a.z;
      const cx = e1y * e2z - e1z * e2y, cy = e1z * e2x - e1x * e2z, cz = e1x * e2y - e1y * e2x;
      if (cx * n.x + cy * n.y + cz * n.z < 0) { const t = b; b = c; c = t; const tu = ub; ub = uc; uc = tu; }
      this.vert(a.x, a.y, a.z, n.x, n.y, n.z, ua[0], ua[1]);
      this.vert(b.x, b.y, b.z, n.x, n.y, n.z, ub[0], ub[1]);
      this.vert(c.x, c.y, c.z, n.x, n.y, n.z, uc[0], uc[1]);
    }
    /** quad a-b-c-d (any winding) with optional per-corner normals for smooth walls */
    quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, n: THREE.Vector3, uvs: number[][], ns?: THREE.Vector3[]): void {
      const e1x = b.x - a.x, e1y = b.y - a.y, e1z = b.z - a.z, e2x = c.x - a.x, e2y = c.y - a.y, e2z = c.z - a.z;
      const cx = e1y * e2z - e1z * e2y, cy = e1z * e2x - e1x * e2z, cz = e1x * e2y - e1y * e2x;
      let P = [a, b, c, d], UV = uvs, N = ns;
      if (cx * n.x + cy * n.y + cz * n.z < 0) { P = [a, d, c, b]; UV = [uvs[0], uvs[3], uvs[2], uvs[1]]; if (ns) N = [ns[0], ns[3], ns[2], ns[1]]; }
      const idx = [0, 1, 2, 0, 2, 3];
      for (const i of idx) { const p = P[i], nn = N ? N[i] : n; this.vert(p.x, p.y, p.z, nn.x, nn.y, nn.z, UV[i][0], UV[i][1]); }
    }

    /** vertical prism: walls (u = running perimeter metres) + optional top/bottom caps */
    prism(poly: P2[], y0: number, y1: number, opts: { smooth?: boolean; top?: boolean; bottom?: boolean; u0?: number; onTop?: () => void; onWall?: () => void } = {}): number {
      const n = poly.length; let cx = 0, cz = 0; for (const p of poly) { cx += p.x; cz += p.z; } cx /= n; cz /= n;
      let u = opts.u0 || 0, area = 0;
      for (let i = 0; i < n; i++) { const p = poly[i], q = poly[(i + 1) % n]; area += p.x * q.z - q.x * p.z; }
      const orient = area > 0 ? 1 : -1; // outward normal of edge d is orient * (dz, -dx)
      const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), N = new THREE.Vector3();
      // per-vertex radial normals for smooth (round) towers
      const vn: THREE.Vector3[] = poly.map((p) => new THREE.Vector3(p.x - cx, 0, p.z - cz).normalize());
      if (opts.onWall) opts.onWall();
      for (let i = 0; i < n; i++) {
        const p = poly[i], q = poly[(i + 1) % n], len = Math.hypot(q.x - p.x, q.z - p.z);
        if (len < 1e-4) continue;
        N.set(q.z - p.z, 0, -(q.x - p.x)).normalize().multiplyScalar(orient);
        A.set(p.x, y0, p.z); B.set(q.x, y0, q.z); C.set(q.x, y1, q.z); D.set(p.x, y1, p.z);
        const uvs = [[u, y0], [u + len, y0], [u + len, y1], [u, y1]];
        if (opts.smooth) this.quad(A, B, C, D, N, uvs, [vn[i], vn[(i + 1) % n], vn[(i + 1) % n], vn[i]]);
        else this.quad(A, B, C, D, N, uvs);
        u += len;
      }
      if (opts.top !== false) { if (opts.onTop) opts.onTop(); this.cap(poly, y1, 1); }
      if (opts.bottom) this.cap(poly, y0, -1);
      return u;
    }
    cap(poly: P2[], y: number, dir: number): void {
      const contour = poly.map((p) => new THREE.Vector2(p.x, p.z));
      const tris = THREE.ShapeUtils.triangulateShape(contour, []);
      const N = new THREE.Vector3(0, dir, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      for (const t of tris) {
        const p = poly[t[0]], q = poly[t[1]], r = poly[t[2]];
        a.set(p.x, y, p.z); b.set(q.x, y, q.z); c.set(r.x, y, r.z);
        this.tri(a, b, c, N, [p.x, p.z], [q.x, q.z], [r.x, r.z]);
      }
    }
    /** axis-aligned box from min/max corners */
    box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void {
      this.prism([{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }], y0, y1, { bottom: y0 > 0.01 });
    }
    /** oriented box: centre, half sizes, yaw */
    obox(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, yaw: number): void {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const pt = (x: number, z: number): P2 => ({ x: cx + x * c + z * s, z: cz - x * s + z * c });
      this.prism([pt(-hx, -hz), pt(hx, -hz), pt(hx, hz), pt(-hx, hz)], cy - hy, cy + hy, { bottom: true });
    }
    /** cylinder along Y */
    cyl(cx: number, cz: number, r0: number, r1: number, y0: number, y1: number, seg = 10, caps = true): void {
      const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), N = new THREE.Vector3();
      const n1 = new THREE.Vector3(), n2 = new THREE.Vector3();
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * TAU, a1 = ((i + 1) / seg) * TAU;
        const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        A.set(cx + c0 * r0, y0, cz + s0 * r0); B.set(cx + c1 * r0, y0, cz + s1 * r0); C.set(cx + c1 * r1, y1, cz + s1 * r1); D.set(cx + c0 * r1, y1, cz + s0 * r1);
        N.set(Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)); n1.set(c0, 0, s0); n2.set(c1, 0, s1);
        this.quad(A, B, C, D, N, [[i, y0], [i + 1, y0], [i + 1, y1], [i, y1]], [n1, n2, n2, n1]);
      }
      if (caps && r1 > 0.001) { const poly: P2[] = []; for (let i = 0; i < seg; i++) { const a = (i / seg) * TAU; poly.push({ x: cx + Math.cos(a) * r1, z: cz + Math.sin(a) * r1 }); } this.cap(poly, y1, 1); }
    }
    /** a flat quad facing n (signs, screens) centred at c with right vector r and up vector up (half sizes) */
    panel(c: THREE.Vector3, r: THREE.Vector3, up: THREE.Vector3, n: THREE.Vector3, uv: number[] = [0, 0, 1, 1]): void {
      const A = c.clone().sub(r).sub(up), B = c.clone().add(r).sub(up), C = c.clone().add(r).add(up), D = c.clone().sub(r).add(up);
      this.quad(A, B, C, D, n, [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]);
    }
    get count(): number { return this.pos.length / 3; }

    build(): THREE.BufferGeometry {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
      this.extra.forEach((e, k) => g.setAttribute(k, new THREE.Float32BufferAttribute(e.data, e.size)));
      g.computeBoundingSphere(); g.computeBoundingBox();
      return g;
    }
  }
}
