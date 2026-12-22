/* NEON DISTRICT · core math helpers. Everything lives in the ND namespace and
   compiles into one classic script (js/neon-district.js). */
namespace ND {
  export const TAU = Math.PI * 2;
  export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
  export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
  export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  /** frame-rate independent exponential approach */
  export const damp = (a: number, b: number, k: number, dt: number): number => a + (b - a) * (1 - Math.exp(-k * dt));
  export const wrapAngle = (a: number): number => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
  export const dampAngle = (a: number, b: number, k: number, dt: number): number => a + wrapAngle(b - a) * (1 - Math.exp(-k * dt));

  /** small, fast, seedable PRNG (mulberry32) */
  export class Rng {
    private s: number;
    constructor(seed: number) { this.s = (seed >>> 0) || 1; }
    next(): number {
      let t = (this.s += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    range(a: number, b: number): number { return a + (b - a) * this.next(); }
    int(a: number, b: number): number { return Math.floor(this.range(a, b + 1)); }
    pick<T>(arr: readonly T[]): T { return arr[Math.floor(this.next() * arr.length) % arr.length]; }
    chance(p: number): boolean { return this.next() < p; }
  }

  export function hash2(x: number, y: number): number {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  /** smooth 2D value noise in [0,1] */
  export function vnoise(x: number, y: number): number {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }
  export function seedFromString(s: string): number {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  /** scratch objects reused inside per-frame code (no allocations in the loop) */
  export const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), V4 = new THREE.Vector3();
  export const Q1 = new THREE.Quaternion(), M1 = new THREE.Matrix4(), E1 = new THREE.Euler(), C1 = new THREE.Color();
}
