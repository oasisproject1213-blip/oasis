/* The street plan: a coherent grid of avenues and boulevards, city blocks with
   sidewalks, lots split by alleys, districts, the highway loop and the rail loop. */
namespace ND {
  export const enum District { Core = 0, Market = 1, Residential = 2, Industrial = 3 }
  export const DISTRICT_NAMES = ['Lumen Core', 'Kagero Market', 'Stacks', 'Foundry Row'];
  export const SIDEWALK = 5.5;
  export const ROAD_W = 18, BLVD_W = 32;
  export const LANES_ROAD = [2.75, 6.25], LANES_BLVD = [9.75, 13.25];
  export const HW_Y = 11, HW_HALF = 7.5;
  export const RAIL_Y = 25;

  export interface Rect { x0: number; z0: number; x1: number; z1: number; }
  export interface Lot extends Rect { block: Block; alleyX: boolean; alleyZ: boolean; }
  export interface Block extends Rect {
    i: number; j: number; district: District;
    kind: 'dense' | 'plaza' | 'park' | 'outer';
    lots: Lot[]; alleys: Rect[];
  }
  export interface RoadLine { axis: 'x' | 'z'; index: number; pos: number; width: number; boulevard: boolean; lanes: number[]; }
  export interface LayoutParams { seed: number; density: number; heightVar: number; }

  export class Layout {
    readonly rng: Rng;
    readonly N = 7;                 // blocks per axis inside the perimeter road
    gx: number[] = []; gz: number[] = [];
    roadsX: RoadLine[] = []; roadsZ: RoadLine[] = []; // roadsX[i]: line x = gx[i], runs along z
    blocks: Block[] = []; outer: Block[] = [];
    half = 0; minX = 0; maxX = 0; minZ = 0; maxZ = 0;
    hw = { x0: 0, x1: 0, z0: 0, z1: 0, r: 36, dipX: 0, flat: 8, ramp: 70 };
    rail = { x0: 0, x1: 0, z0: 0, z1: 0, r: 44 };
    playerSpawn = { x: 0, z: 0, yaw: 0 };
    carSpawn = { x: 0, z: 0, yaw: 0 };

    constructor(public p: LayoutParams) {
      this.rng = new Rng(p.seed);
      this.plan();
    }

    roadW(i: number): number { return i === 1 || i === this.N - 1 ? BLVD_W : ROAD_W; }

    private plan(): void {
      const r = this.rng, N = this.N;
      const widths: number[] = [];
      for (let i = 0; i < N; i++) widths.push(r.range(62, 88));
      widths[3] = Math.max(widths[3], 104); // the span that holds the highway dip / central plaza
      const widthsZ: number[] = [];
      for (let i = 0; i < N; i++) widthsZ.push(r.range(62, 88));
      widthsZ[3] = Math.max(widthsZ[3], 96);
      const build = (w: number[]): number[] => {
        const g: number[] = []; let x = 0;
        for (let i = 0; i <= N; i++) { g.push(x); if (i < N) x += this.roadW(i) / 2 + w[i] + this.roadW(i + 1) / 2; }
        const c = x / 2; return g.map((v) => v - c);
      };
      this.gx = build(widths); this.gz = build(widthsZ);
      for (let i = 0; i <= N; i++) {
        const w = this.roadW(i), bl = w === BLVD_W;
        this.roadsX.push({ axis: 'x', index: i, pos: this.gx[i], width: w, boulevard: bl, lanes: bl ? LANES_BLVD : LANES_ROAD });
        this.roadsZ.push({ axis: 'z', index: i, pos: this.gz[i], width: w, boulevard: bl, lanes: bl ? LANES_BLVD : LANES_ROAD });
      }
      this.minX = this.gx[0] - ROAD_W / 2; this.maxX = this.gx[N] + ROAD_W / 2;
      this.minZ = this.gz[0] - ROAD_W / 2; this.maxZ = this.gz[N] + ROAD_W / 2;
      this.half = Math.max(this.maxX, this.maxZ);

      // highway loop over boulevards 1 and N-1; dip to street level mid-span on the south side
      this.hw.x0 = this.gx[1]; this.hw.x1 = this.gx[N - 1]; this.hw.z0 = this.gz[1]; this.hw.z1 = this.gz[N - 1];
      this.hw.dipX = (this.gx[3] + this.gx[4]) / 2;
      // rail loop: up avenue 4, round the east perimeter
      this.rail.x0 = this.gx[4]; this.rail.x1 = this.gx[N]; this.rail.z0 = this.gz[0]; this.rail.z1 = this.gz[N];

      // districts: core in the middle, industrial on one seeded side, market + stacks patchwork
      const indAng = r.range(0, TAU), nOff = r.range(0, 100);
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const b: Block = {
          i, j, x0: this.gx[i] + this.roadW(i) / 2, x1: this.gx[i + 1] - this.roadW(i + 1) / 2,
          z0: this.gz[j] + this.roadW(j) / 2, z1: this.gz[j + 1] - this.roadW(j + 1) / 2,
          district: District.Market, kind: 'dense', lots: [], alleys: []
        };
        const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, rr = Math.hypot(cx, cz) / this.half;
        const side = Math.cos(Math.atan2(cz, cx) - indAng);
        const n = vnoise(cx * 0.006 + nOff, cz * 0.006);
        if (rr < 0.36) b.district = District.Core;
        else if (side > 0.55 && rr > 0.55) b.district = District.Industrial;
        else b.district = n > 0.5 ? District.Market : District.Residential;
        if (i === 3 && j === 3) b.kind = 'plaza';
        this.blocks.push(b);
      }
      // a couple of small parks for breathing room, never next to the plaza
      let parks = 0;
      for (let t = 0; t < 30 && parks < 2; t++) {
        const b = this.blocks[r.int(0, this.blocks.length - 1)];
        if (b.kind === 'dense' && Math.abs(b.i - 3) + Math.abs(b.j - 3) > 2 && b.district !== District.Industrial) { b.kind = 'park'; parks++; }
      }
      for (const b of this.blocks) if (b.kind === 'dense') this.splitLots(b);

      // outskirts: a ring of blocks outside the perimeter road closes the world
      const D = 52, o = ROAD_W / 2;
      const ring: Rect[] = [
        { x0: this.minX - D, z0: this.minZ - D, x1: this.maxX + D, z1: this.minZ },
        { x0: this.minX - D, z0: this.maxZ, x1: this.maxX + D, z1: this.maxZ + D },
        { x0: this.minX - D, z0: this.minZ, x1: this.minX, z1: this.maxZ },
        { x0: this.maxX, z0: this.minZ, x1: this.maxX + D, z1: this.maxZ }
      ];
      void o;
      ring.forEach((rc, k) => {
        const b: Block = { i: -1, j: k, ...rc, district: k === 3 ? District.Industrial : District.Residential, kind: 'outer', lots: [], alleys: [] };
        this.splitOuter(b); this.outer.push(b);
      });

      // spawn: the car waits on a display pad at the south edge of the central plaza, nose to the street
      const P = this.blocks.find((b) => b.kind === 'plaza') || this.blocks[0];
      this.carSpawn = { x: P.x0 + 16, z: P.z0 + 10, yaw: Math.PI };
      this.playerSpawn = { x: P.x0 + 9, z: P.z0 + 19, yaw: Math.atan2(16 - 9, 10 - 19) };
    }

    private splitLots(b: Block): void {
      const r = this.rng, inner: Rect = { x0: b.x0 + SIDEWALK, z0: b.z0 + SIDEWALK, x1: b.x1 - SIDEWALK, z1: b.z1 - SIDEWALK };
      const minLot = b.district === District.Core ? 30 : 17;
      const alleyP = b.district === District.Core ? 0.15 : b.district === District.Industrial ? 0.35 : 0.5;
      const go = (rc: Rect, depth: number): void => {
        const w = rc.x1 - rc.x0, d = rc.z1 - rc.z0;
        const canX = w > minLot * 2 + 5, canZ = d > minLot * 2 + 5;
        if ((!canX && !canZ) || (depth > 1 && r.chance(0.18)) || depth > 4) {
          b.lots.push({ ...rc, block: b, alleyX: false, alleyZ: false }); return;
        }
        const alongX = canX && (!canZ || w > d * (0.8 + r.next() * 0.4));
        const alley = r.chance(alleyP) ? 4.5 : 0;
        if (alongX) {
          const s = rc.x0 + w * r.range(0.38, 0.62);
          if (alley) b.alleys.push({ x0: s - alley / 2, z0: rc.z0, x1: s + alley / 2, z1: rc.z1 });
          go({ x0: rc.x0, z0: rc.z0, x1: s - alley / 2, z1: rc.z1 }, depth + 1);
          go({ x0: s + alley / 2, z0: rc.z0, x1: rc.x1, z1: rc.z1 }, depth + 1);
        } else {
          const s = rc.z0 + d * r.range(0.38, 0.62);
          if (alley) b.alleys.push({ x0: rc.x0, z0: s - alley / 2, x1: rc.x1, z1: s + alley / 2 });
          go({ x0: rc.x0, z0: rc.z0, x1: rc.x1, z1: s - alley / 2 }, depth + 1);
          go({ x0: rc.x0, z0: s + alley / 2, x1: rc.x1, z1: rc.z1 }, depth + 1);
        }
      };
      go(inner, 0);
    }

    private splitOuter(b: Block): void {
      const r = this.rng, horiz = b.x1 - b.x0 > b.z1 - b.z0;
      const len = horiz ? b.x1 - b.x0 : b.z1 - b.z0;
      let s = 0;
      while (s < len - 10) {
        const w = Math.min(len - s, r.range(26, 48));
        const lot: Lot = horiz
          ? { x0: b.x0 + s, x1: b.x0 + s + w, z0: b.z0 + (b.z0 < 0 ? 0 : SIDEWALK), z1: b.z1 - (b.z0 < 0 ? SIDEWALK : 0), block: b, alleyX: false, alleyZ: false }
          : { z0: b.z0 + s, z1: b.z0 + s + w, x0: b.x0 + (b.x0 < 0 ? 0 : SIDEWALK), x1: b.x1 - (b.x0 < 0 ? SIDEWALK : 0), block: b, alleyX: false, alleyZ: false };
        b.lots.push(lot); s += w;
      }
    }

    /** highway centre-line height for a point already known to be on the loop */
    hwHeightAt(x: number, z: number): number {
      const h = this.hw;
      if (Math.abs(z - h.z0) < HW_HALF + 1 && x > h.x0 + h.r && x < h.x1 - h.r) {
        const d = Math.abs(x - h.dipX);
        if (d < h.flat) return 0;
        return HW_Y * smooth(0, 1, (d - h.flat) / h.ramp);
      }
      return HW_Y;
    }
    /** signed distance to the highway loop centre line (rounded rectangle) */
    hwSdf(x: number, z: number): number {
      const h = this.hw, cx = (h.x0 + h.x1) / 2, cz = (h.z0 + h.z1) / 2, hx = (h.x1 - h.x0) / 2 - h.r, hz = (h.z1 - h.z0) / 2 - h.r;
      const qx = Math.abs(x - cx) - hx, qz = Math.abs(z - cz) - hz;
      const out = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)), ins = Math.min(Math.max(qx, qz), 0);
      return out + ins - h.r;
    }
    /** which block contains a point (for the minimap / district readout) */
    blockAt(x: number, z: number): Block | null {
      for (const b of this.blocks) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return b;
      return null;
    }
    districtAt(x: number, z: number): District {
      const b = this.blockAt(x, z); if (b) return b.district;
      let best = 1e9, d: District = District.Market;
      for (const bb of this.blocks) { const dx = (bb.x0 + bb.x1) / 2 - x, dz = (bb.z0 + bb.z1) / 2 - z, q = dx * dx + dz * dz; if (q < best) { best = q; d = bb.district; } }
      return d;
    }
  }
}
