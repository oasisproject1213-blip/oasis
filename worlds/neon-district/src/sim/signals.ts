/* Traffic-light timing for every intersection: green / yellow / all-red per axis,
   staggered so the grid ripples rather than flashing in unison. */
namespace ND {
  export const enum Light { Green = 0, Yellow = 1, Red = 2 }
  const GREEN = 13, YELLOW = 3, ALLRED = 1.5, CYCLE = (GREEN + YELLOW + ALLRED) * 2;
  export class Signals {
    t = 0; private offs: number[] = []; private last: number[] = [];
    constructor(private L: Layout, private streets: Streets) {
      const r = new Rng(L.p.seed ^ 777);
      for (let i = 0; i < 64; i++) this.offs.push(r.range(0, CYCLE));
    }
    /** state for traffic moving along z (ns = true, on an x-line) or along x */
    state(i: number, j: number, ns: boolean): Light {
      const t = (this.t + this.offs[(i * 8 + j) % 64]) % CYCLE;
      const half = GREEN + YELLOW + ALLRED;
      const local = ns ? t : (t + half) % CYCLE;
      return local < GREEN ? Light.Green : local < GREEN + YELLOW ? Light.Yellow : Light.Red;
    }
    /** pedestrians may cross a road running along `nsRoad` when its traffic is red */
    walk(i: number, j: number, nsRoad: boolean): boolean { return this.state(i, j, nsRoad) === Light.Red; }
    update(dt: number): void {
      this.t += dt;
      const hs = this.streets.heads;
      for (let k = 0; k < hs.length; k++) {
        const h = hs[k], s = this.state(h.i, h.j, h.ns);
        if (this.last[k] !== s) { this.last[k] = s; this.streets.setSignal(h, s); }
      }
    }
  }
}
