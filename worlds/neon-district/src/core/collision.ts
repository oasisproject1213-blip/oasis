/* Static collision world: buildings, props and pillars in a uniform spatial hash,
   plus walkable surfaces (sidewalk slabs, roofs, the elevated highway). */
namespace ND {
  export interface Collider {
    circle: boolean;
    x0: number; z0: number; x1: number; z1: number; // AABB (boxes) / bounds (circles)
    cx: number; cz: number; r: number;              // circles
    y0: number; y1: number;                         // vertical extent
    roof: boolean;                                  // top is walkable / landable
  }
  export interface Contact { hit: boolean; nx: number; nz: number; depth: number; }

  /** optional dynamic surfaces (the highway) plug in through this interface */
  export interface SurfaceProvider {
    /** surface height at x,z that is <= yRef + tol, or -1e9 */
    surfaceAt(x: number, z: number, yRef: number, tol: number): number;
    /** keep a body inside / outside the structure; mutates p, returns true on contact */
    constrain(p: { x: number; z: number }, r: number, yFeet: number, c: Contact): boolean;
  }

  const CELL = 24;

  export class CollisionWorld {
    readonly list: Collider[] = [];
    private cells = new Map<number, number[]>();
    private slabs: { x0: number; z0: number; x1: number; z1: number; y: number }[] = [];
    private slabCells = new Map<number, number[]>();
    providers: SurfaceProvider[] = [];
    private stamp = 0;
    private marks: number[] = [];
    private tmpC: Contact = { hit: false, nx: 0, nz: 0, depth: 0 };

    clear(): void { this.list.length = 0; this.cells.clear(); this.slabs.length = 0; this.slabCells.clear(); this.providers.length = 0; this.marks.length = 0; }

    private key(ix: number, iz: number): number { return (ix + 4096) * 8192 + (iz + 4096); }

    addBox(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, roof = false): void {
      this.insert({ circle: false, x0, z0, x1, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, r: 0, y0, y1, roof });
    }
    addCircle(cx: number, cz: number, r: number, y0: number, y1: number): void {
      this.insert({ circle: true, x0: cx - r, z0: cz - r, x1: cx + r, z1: cz + r, cx, cz, r, y0, y1, roof: false });
    }
    /** raised walkable slab (sidewalks, plazas) */
    addSlab(x0: number, z0: number, x1: number, z1: number, y: number): void {
      const id = this.slabs.length; this.slabs.push({ x0, z0, x1, z1, y });
      for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++)
        for (let iz = Math.floor(z0 / CELL); iz <= Math.floor(z1 / CELL); iz++) {
          const k = this.key(ix, iz); let a = this.slabCells.get(k); if (!a) this.slabCells.set(k, (a = [])); a.push(id);
        }
    }
    private insert(c: Collider): void {
      const id = this.list.length; this.list.push(c); this.marks.push(0);
      for (let ix = Math.floor(c.x0 / CELL); ix <= Math.floor(c.x1 / CELL); ix++)
        for (let iz = Math.floor(c.z0 / CELL); iz <= Math.floor(c.z1 / CELL); iz++) {
          const k = this.key(ix, iz); let a = this.cells.get(k); if (!a) this.cells.set(k, (a = [])); a.push(id);
        }
    }

    /** base ground (road 0, slabs) + roofs + providers; highest surface not above yRef + tol */
    groundAt(x: number, z: number, yRef = 1e9, tol = 0.45): number {
      let g = 0;
      const k = this.key(Math.floor(x / CELL), Math.floor(z / CELL));
      const sl = this.slabCells.get(k);
      if (sl) for (const i of sl) { const s = this.slabs[i]; if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && s.y > g && s.y <= yRef + tol) g = s.y; }
      const cl = this.cells.get(k);
      if (cl) for (const i of cl) {
        const c = this.list[i];
        if (!c.roof || c.y1 <= g || c.y1 > yRef + tol) continue;
        if (c.circle) { const dx = x - c.cx, dz = z - c.cz; if (dx * dx + dz * dz <= c.r * c.r) g = c.y1; }
        else if (x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1) g = c.y1;
      }
      for (const p of this.providers) { const h = p.surfaceAt(x, z, yRef, tol); if (h > g) g = h; }
      return g;
    }

    /** push a vertical capsule (circle in plan) out of colliders. */
    resolve(p: { x: number; z: number }, r: number, yFeet: number, yHead: number, out?: Contact): boolean {
      let any = false;
      if (out) { out.hit = false; out.nx = 0; out.nz = 0; out.depth = 0; }
      this.stamp++;
      const ix0 = Math.floor((p.x - r) / CELL), ix1 = Math.floor((p.x + r) / CELL), iz0 = Math.floor((p.z - r) / CELL), iz1 = Math.floor((p.z + r) / CELL);
      for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
        const cl = this.cells.get(this.key(ix, iz)); if (!cl) continue;
        for (const i of cl) {
          if (this.marks[i] === this.stamp) continue; this.marks[i] = this.stamp;
          const c = this.list[i];
          if (yFeet >= c.y1 - 0.05 || yHead <= c.y0) continue;
          let nx = 0, nz = 0, d = 0;
          if (c.circle) {
            const dx = p.x - c.cx, dz = p.z - c.cz, dd = Math.hypot(dx, dz), m = r + c.r;
            if (dd >= m) continue;
            if (dd < 1e-5) { nx = 1; nz = 0; } else { nx = dx / dd; nz = dz / dd; }
            d = m - dd;
          } else {
            const qx = clamp(p.x, c.x0, c.x1), qz = clamp(p.z, c.z0, c.z1);
            const dx = p.x - qx, dz = p.z - qz, dd = Math.hypot(dx, dz);
            if (dd > 1e-6) { if (dd >= r) continue; nx = dx / dd; nz = dz / dd; d = r - dd; }
            else { // centre inside the box: leave by the nearest face
              const l = p.x - c.x0, rr = c.x1 - p.x, b = p.z - c.z0, t = c.z1 - p.z, m = Math.min(l, rr, b, t);
              if (m === l) { nx = -1; d = l + r; } else if (m === rr) { nx = 1; d = rr + r; } else if (m === b) { nz = -1; d = b + r; } else { nz = 1; d = t + r; }
            }
          }
          p.x += nx * d; p.z += nz * d; any = true;
          if (out && d > out.depth) { out.hit = true; out.nx = nx; out.nz = nz; out.depth = d; }
        }
      }
      const c2 = this.tmpC;
      for (const pr of this.providers) if (pr.constrain(p, r, yFeet, c2)) { any = true; if (out && c2.depth >= out.depth) { out.hit = true; out.nx = c2.nx; out.nz = c2.nz; out.depth = c2.depth; } }
      return any;
    }

    /** is a circle free of obstacles (used to place the player when leaving the car) */
    free(x: number, z: number, r: number, yFeet: number, yHead: number): boolean {
      const p = { x, z };
      return !this.resolve(p, r, yFeet, yHead);
    }
  }
}
