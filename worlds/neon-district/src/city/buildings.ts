/* Procedural architecture: tiered towers with setbacks, chamfered / round / L / hex
   footprints, ledges, crowns, spires, helipads, neon edge strips and rooftop clutter.
   Output is merged per 240 m chunk (frustum culled) so the whole skyline is a few draw calls. */
namespace ND {
  export const enum Style { Glass = 0, Office = 1, Resi = 2, Industrial = 3, Mega = 4, Shop = 5 }
  export interface Building { id: number; x0: number; z0: number; x1: number; z1: number; h: number; style: Style; district: District; seed: number; hue: number; poly: P2[]; cx: number; cz: number; }
  export interface SignSlot { ax: number; az: number; bx: number; bz: number; nx: number; nz: number; y0: number; y1: number; big: boolean; district: District; b: Building; }
  export interface Splat { x: number; z: number; r: number; c: THREE.Color; k: number; }

  type Shape = 'box' | 'chamfer' | 'round' | 'notch' | 'hex';
  const NEON = [new THREE.Color(0.05, 0.85, 1), new THREE.Color(1, 0.08, 0.72), new THREE.Color(0.55, 0.18, 1), new THREE.Color(1, 0.42, 0.06), new THREE.Color(1, 0.22, 0.42), new THREE.Color(0.75, 0.9, 1)];
  export function neonColor(h: number): THREE.Color { return NEON[Math.floor(((h % 1) + 1) % 1 * 6) % 6]; }

  function shapePoly(kind: Shape, cx: number, cz: number, hx: number, hz: number, r: Rng): P2[] {
    switch (kind) {
      case 'chamfer': {
        const c = Math.min(hx, hz) * r.range(0.16, 0.32);
        return [{ x: cx - hx + c, z: cz - hz }, { x: cx + hx - c, z: cz - hz }, { x: cx + hx, z: cz - hz + c }, { x: cx + hx, z: cz + hz - c }, { x: cx + hx - c, z: cz + hz }, { x: cx - hx + c, z: cz + hz }, { x: cx - hx, z: cz + hz - c }, { x: cx - hx, z: cz - hz + c }];
      }
      case 'round': {
        const out: P2[] = [], n = 24; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; out.push({ x: cx + Math.cos(a) * hx, z: cz + Math.sin(a) * hz }); } return out;
      }
      case 'notch': {
        const fx = r.range(0.35, 0.55), fz = r.range(0.35, 0.55), sx = r.chance(0.5) ? 1 : -1, sz = r.chance(0.5) ? 1 : -1;
        // L-shape: remove the (sx,sz) corner
        const X0 = cx - hx, X1 = cx + hx, Z0 = cz - hz, Z1 = cz + hz, mx = cx + sx * hx * (1 - 2 * fx), mz = cz + sz * hz * (1 - 2 * fz);
        const pts: P2[] = sx > 0 && sz > 0 ? [{ x: X0, z: Z0 }, { x: X1, z: Z0 }, { x: X1, z: mz }, { x: mx, z: mz }, { x: mx, z: Z1 }, { x: X0, z: Z1 }]
          : sx < 0 && sz > 0 ? [{ x: X0, z: Z0 }, { x: X1, z: Z0 }, { x: X1, z: Z1 }, { x: mx, z: Z1 }, { x: mx, z: mz }, { x: X0, z: mz }]
          : sx > 0 && sz < 0 ? [{ x: X0, z: Z0 }, { x: mx, z: Z0 }, { x: mx, z: mz }, { x: X1, z: mz }, { x: X1, z: Z1 }, { x: X0, z: Z1 }]
          : [{ x: mx, z: Z0 }, { x: X1, z: Z0 }, { x: X1, z: Z1 }, { x: X0, z: Z1 }, { x: X0, z: mz }, { x: mx, z: mz }];
        return pts;
      }
      case 'hex': {
        if (hx >= hz) { const e = hz * 0.6; return [{ x: cx - hx, z: cz }, { x: cx - hx + e, z: cz - hz }, { x: cx + hx - e, z: cz - hz }, { x: cx + hx, z: cz }, { x: cx + hx - e, z: cz + hz }, { x: cx - hx + e, z: cz + hz }]; }
        const e = hx * 0.6; return [{ x: cx, z: cz - hz }, { x: cx + hx, z: cz - hz + e }, { x: cx + hx, z: cz + hz - e }, { x: cx, z: cz + hz }, { x: cx - hx, z: cz + hz - e }, { x: cx - hx, z: cz - hz + e }];
      }
      default: return [{ x: cx - hx, z: cz - hz }, { x: cx + hx, z: cz - hz }, { x: cx + hx, z: cz + hz }, { x: cx - hx, z: cz + hz }];
    }
  }
  function scalePoly(poly: P2[], cx: number, cz: number, s: number, grow = 0): P2[] {
    return poly.map((p) => { const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz) || 1; const k = s + grow / d; return { x: cx + dx * k, z: cz + dz * k }; });
  }

  export class CityBuildings {
    readonly group = new THREE.Group();
    buildings: Building[] = [];
    slots: SignSlot[] = [];
    splats: Splat[] = [];
    roofLights: { x: number; y: number; z: number; c: THREE.Color; ph: number; s: number }[] = [];
    private fac = new Map<string, GeoBuilder>();
    private neon = new Map<string, GeoBuilder>();
    private props: { tank: THREE.Matrix4[]; hvac: THREE.Matrix4[]; mast: THREE.Matrix4[]; dish: THREE.Matrix4[] } = { tank: [], hvac: [], mast: [], dish: [] };
    private disposables: { dispose(): void }[] = [];
    private rng: Rng;

    constructor(private L: Layout, private col: CollisionWorld, private mats: { facade: THREE.Material; neon: THREE.Material; blink: THREE.Material; prop: THREE.Material }) {
      this.rng = new Rng(L.p.seed ^ 0x51f15e);
    }

    private chunk(map: Map<string, GeoBuilder>, x: number, z: number, kind: 'fac' | 'neon'): GeoBuilder {
      const k = Math.floor(x / 240) + ',' + Math.floor(z / 240);
      let g = map.get(k);
      if (!g) { g = new GeoBuilder(); if (kind === 'fac') g.attr('aI', 4).attr('aI2', 4); else g.attr('aCol', 3).attr('aP', 2); map.set(k, g); }
      return g;
    }

    generate(): void {
      const L = this.L, r = this.rng, dens = L.p.density;
      for (const b of L.blocks) {
        if (b.kind === 'plaza') { this.plazaTower(b); continue; }
        if (b.kind === 'park') continue;
        for (const lot of b.lots) {
          if (!r.chance(0.35 + dens * 0.65)) { this.lowShops(lot); continue; }
          this.tower(lot, b.district, false);
        }
      }
      for (const b of L.outer) for (const lot of b.lots) this.tower(lot, b.district, true);
      this.skyline();
      this.finish();
    }

    private heightFor(d: District, cx: number, cz: number, outer: boolean): { h: number; style: Style } {
      const r = this.rng, L = this.L, hv = L.p.heightVar;
      const centre = 1 - clamp(Math.hypot(cx, cz) / (L.half * 1.1), 0, 1);
      let lo = 20, hi = 60, style: Style = Style.Office;
      const t = r.next();
      switch (d) {
        case District.Core: style = t < 0.45 ? Style.Glass : t < 0.72 ? Style.Mega : Style.Office; lo = 85; hi = 250; break;
        case District.Market: style = t < 0.5 ? Style.Shop : t < 0.72 ? Style.Office : Style.Resi; lo = style === Style.Shop ? 12 : 40; hi = style === Style.Shop ? 46 : 125; break;
        case District.Residential: style = t < 0.72 ? Style.Resi : Style.Shop; lo = 38; hi = 150; break;
        default: style = t < 0.7 ? Style.Industrial : Style.Resi; lo = 14; hi = 52; break;
      }
      if (outer) { lo = 40; hi = 190; style = t < 0.5 ? Style.Resi : t < 0.8 ? Style.Office : Style.Mega; }
      const mean = (lo + hi) / 2;
      let h = lo + (hi - lo) * Math.pow(r.next(), 1.35) * (0.75 + centre * 0.5);
      h = mean + (h - mean) * (0.25 + hv * 1.0);
      return { h: Math.max(10, h), style };
    }

    private tower(lot: Lot, d: District, outer: boolean): void {
      const r = this.rng;
      const m = r.range(0.4, 1.6);
      const x0 = lot.x0 + m, x1 = lot.x1 - m, z0 = lot.z0 + m, z1 = lot.z1 - m;
      if (x1 - x0 < 8 || z1 - z0 < 8) return;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
      const { h, style } = this.heightFor(d, cx, cz, outer);
      let shape: Shape = 'box';
      const s = r.next();
      if (style === Style.Glass || style === Style.Mega) shape = s < 0.3 ? 'chamfer' : s < 0.5 && Math.abs(hx - hz) < hx * 0.45 ? 'round' : s < 0.68 ? 'hex' : s < 0.8 ? 'notch' : 'box';
      else if (style === Style.Resi) shape = s < 0.22 ? 'notch' : s < 0.38 ? 'chamfer' : 'box';
      else if (style === Style.Office) shape = s < 0.3 ? 'chamfer' : s < 0.4 ? 'notch' : 'box';
      const poly = shapePoly(shape, cx, cz, hx, hz, r);
      const b: Building = { id: this.buildings.length, x0, z0, x1, z1, h, style, district: d, seed: Math.floor(r.range(1, 999)), hue: r.next(), poly, cx, cz };
      this.buildings.push(b);
      this.raise(b, shape, lot, outer);
    }

    private raise(b: Building, shape: Shape, lot: Lot | null, outer: boolean): void {
      const r = this.rng, h = b.h, cx = b.cx, cz = b.cz;
      const fh = b.style === Style.Industrial ? r.range(5, 6.2) : b.style === Style.Glass ? r.range(3.8, 4.3) : b.style === Style.Resi ? r.range(3.0, 3.4) : r.range(3.5, 4.1);
      const ww = b.style === Style.Glass ? r.range(1.3, 1.7) : b.style === Style.Industrial ? r.range(3.5, 6) : b.style === Style.Mega ? r.range(1.8, 2.6) : r.range(2.0, 3.1);
      const lit = b.style === Style.Industrial ? r.range(0.08, 0.22) : r.range(0.12, 0.4);
      const band = (b.style === Style.Mega || b.style === Style.Glass) && r.chance(0.55) ? r.int(4, 12) : b.style === Style.Resi && r.chance(0.2) ? r.int(6, 10) : 0;
      const tiers = h < 45 ? 1 : h < 100 ? r.int(1, 2) : r.int(2, 4);
      const fr = [[1], [0.62, 1], [0.5, 0.78, 1], [0.42, 0.66, 0.85, 1]][tiers - 1];
      const fac = this.chunk(this.fac, cx, cz, 'fac'), neon = this.chunk(this.neon, cx, cz, 'neon');
      const nc = neonColor(b.hue);
      let y0 = 0, poly = b.poly, u0 = r.range(0, 50), sc = 1;
      const minHalf = Math.min(b.x1 - b.x0, b.z1 - b.z0) / 2;
      const edgeNeon = (b.style === Style.Mega || b.style === Style.Glass || (b.style === Style.Office && r.chance(0.35)) || r.chance(0.12)) && shape !== 'round';
      const ringNeon = r.chance(b.style === Style.Industrial ? 0.25 : 0.6);
      const mode = r.chance(0.25) ? 1 : r.chance(0.12) ? 2 : r.chance(0.2) ? 3 : 0;
      for (let t = 0; t < tiers; t++) {
        const y1 = h * fr[t];
        const smooth = shape === 'round';
        fac.set('aI', b.seed, b.style, fh, ww).set('aI2', b.hue, lit, band, 0);
        u0 = fac.prism(poly, y0, y1, { smooth, top: true, u0, onTop: () => fac.set('aI2', b.hue, lit, band, 2) });
        // collider for this tier (walkable roof)
        let px0 = 1e9, px1 = -1e9, pz0 = 1e9, pz1 = -1e9; for (const p of poly) { px0 = Math.min(px0, p.x); px1 = Math.max(px1, p.x); pz0 = Math.min(pz0, p.z); pz1 = Math.max(pz1, p.z); }
        if (shape === 'round') this.col.addCircle((px0 + px1) / 2, (pz0 + pz1) / 2, Math.min(px1 - px0, pz1 - pz0) / 2, 0, y1);
        else if (shape === 'notch') {
          // two boxes covering the L
          const xs = poly.map((p) => p.x), zs = poly.map((p) => p.z);
          const midx = xs.filter((x) => x > px0 + 0.01 && x < px1 - 0.01)[0] ?? (px0 + px1) / 2;
          const midz = zs.filter((z) => z > pz0 + 0.01 && z < pz1 - 0.01)[0] ?? (pz0 + pz1) / 2;
          // full box minus the missing quadrant: split along x at midx
          const cntIn = (x: number, z: number) => this.pointInPoly(poly, x, z);
          const qa = cntIn((px0 + midx) / 2, (pz0 + midz) / 2), qb = cntIn((midx + px1) / 2, (pz0 + midz) / 2), qc = cntIn((px0 + midx) / 2, (midz + pz1) / 2), qd = cntIn((midx + px1) / 2, (midz + pz1) / 2);
          if (qa && qc) this.col.addBox(px0, pz0, midx, pz1, 0, y1, true); else { if (qa) this.col.addBox(px0, pz0, midx, midz, 0, y1, true); if (qc) this.col.addBox(px0, midz, midx, pz1, 0, y1, true); }
          if (qb && qd) this.col.addBox(midx, pz0, px1, pz1, 0, y1, true); else { if (qb) this.col.addBox(midx, pz0, px1, midz, 0, y1, true); if (qd) this.col.addBox(midx, midz, px1, pz1, 0, y1, true); }
        } else this.col.addBox(px0, pz0, px1, pz1, 0, y1, true);
        // ledge / parapet
        fac.set('aI2', b.hue, lit, band, 1);
        const lp = scalePoly(poly, cx, cz, 1, t < tiers - 1 ? 0.7 : 0.25);
        fac.prism(lp, y1 - (t < tiers - 1 ? 0.9 : 0.2), y1 + (t < tiers - 1 ? 0 : 1.1), { top: true, bottom: t < tiers - 1, onTop: () => fac.set('aI2', b.hue, lit, band, 1) });
        // neon: vertical corner strips + crown ring per tier
        neon.set('aCol', nc.r, nc.g, nc.b).set('aP', b.seed % 1, mode);
        if (edgeNeon && poly.length <= 8) {
          for (let i = 0; i < poly.length; i++) {
            if (poly.length === 8 && i % 2 === 1) continue;
            const p = poly[i], dx = p.x - cx, dz = p.z - cz, dd = Math.hypot(dx, dz) || 1;
            const ox = p.x + (dx / dd) * 0.22, oz = p.z + (dz / dd) * 0.22;
            neon.box(ox - 0.14, y0 + (t === 0 ? 5 : 0.5), oz - 0.14, ox + 0.14, y1 - 1, oz + 0.14);
          }
        }
        if (ringNeon) {
          const rp = scalePoly(poly, cx, cz, 1, 0.75 + (t < tiers - 1 ? 0.7 : 0.25));
          neon.prism(rp, y1 - 0.5 + (t < tiers - 1 ? -0.9 : 0), y1 - 0.25 + (t < tiers - 1 ? -0.9 : 0), { top: false });
        }
        // rooftop clutter on this tier
        this.roofClutter(b, poly, y1 + (t < tiers - 1 ? 0 : 0), t === tiers - 1);
        if (t < tiers - 1) {
          y0 = y1;
          sc *= r.range(0.7, 0.86);
          const nextShape: Shape = r.chance(0.25) && shape === 'box' ? 'chamfer' : shape;
          const nhx = (b.x1 - b.x0) / 2 * sc, nhz = (b.z1 - b.z0) / 2 * sc;
          const ox = r.range(-0.2, 0.2) * (b.x1 - b.x0) * (1 - sc), oz = r.range(-0.2, 0.2) * (b.z1 - b.z0) * (1 - sc);
          poly = shapePoly(nextShape === 'notch' ? 'box' : nextShape, cx + ox, cz + oz, nhx, nhz, r);
          if (nextShape !== shape && nextShape === 'chamfer') shape = 'chamfer';
          if (shape === 'notch') shape = 'box';
        }
      }
      // crown on tall towers
      const top = h + 1.1;
      if (h > 110) this.crown(b, poly, top, nc);
      // sign / screen slots on street-facing walls of the lowest tier
      this.facadeSlots(b, outer);
      // shop glow splats for the street lightmap
      if (b.style === Style.Shop || b.style === Style.Resi || b.style === Style.Office) {
        for (let i = 0; i < b.poly.length; i++) {
          const p = b.poly[i], q = b.poly[(i + 1) % b.poly.length], len = Math.hypot(q.x - p.x, q.z - p.z);
          for (let s = 3; s < len - 2; s += 6.5) {
            const t = s / len, x = p.x + (q.x - p.x) * t, z = p.z + (q.z - p.z) * t;
            const c = r.chance(0.5) ? neonColor(r.next()) : new THREE.Color(1, 0.75, 0.5);
            this.splats.push({ x, z, r: 5, c, k: 0.35 });
          }
        }
      }
      void minHalf; void lot;
    }

    private pointInPoly(poly: P2[], x: number, z: number): boolean {
      let ins = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i], b = poly[j];
        if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) ins = !ins;
      }
      return ins;
    }

    private crown(b: Building, poly: P2[], top: number, nc: THREE.Color): void {
      const r = this.rng, fac = this.chunk(this.fac, b.cx, b.cz, 'fac'), neon = this.chunk(this.neon, b.cx, b.cz, 'neon');
      let px0 = 1e9, px1 = -1e9, pz0 = 1e9, pz1 = -1e9; for (const p of poly) { px0 = Math.min(px0, p.x); px1 = Math.max(px1, p.x); pz0 = Math.min(pz0, p.z); pz1 = Math.max(pz1, p.z); }
      const cx = (px0 + px1) / 2, cz = (pz0 + pz1) / 2, rad = Math.min(px1 - px0, pz1 - pz0) / 2;
      const k = r.next();
      fac.set('aI', b.seed, b.style, 4, 2).set('aI2', b.hue, 0.3, 0, 1);
      if (k < 0.35) {
        // stepped spire
        const sh = r.range(25, 60);
        fac.cyl(cx, cz, rad * 0.45, rad * 0.3, top, top + sh * 0.35, 8);
        fac.cyl(cx, cz, rad * 0.28, 0.25, top + sh * 0.35, top + sh, 8);
        neon.set('aCol', nc.r, nc.g, nc.b).set('aP', r.next(), 1);
        neon.cyl(cx, cz, rad * 0.46, rad * 0.46, top + 1.5, top + 2.1, 16, false);
        this.roofLights.push({ x: cx, y: top + sh + 0.6, z: cz, c: new THREE.Color(1, 0.08, 0.05), ph: r.next(), s: 0.9 });
      } else if (k < 0.6) {
        // halo crown: glowing ring floating over the roof
        neon.set('aCol', nc.r, nc.g, nc.b).set('aP', r.next(), 3);
        const R = rad * 0.85, y = top + r.range(5, 10);
        for (let i = 0; i < 28; i++) {
          const a0 = (i / 28) * TAU, a1 = ((i + 1) / 28) * TAU;
          const A = new THREE.Vector3(cx + Math.cos(a0) * R, y - 0.5, cz + Math.sin(a0) * R), B = new THREE.Vector3(cx + Math.cos(a1) * R, y - 0.5, cz + Math.sin(a1) * R);
          const C = B.clone(), D = A.clone(); C.y += 1; D.y += 1;
          const n = new THREE.Vector3(Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2));
          neon.quad(A, B, C, D, n, [[0, 0], [1, 0], [1, 1], [0, 1]]); neon.quad(A, B, C, D, n.clone().negate(), [[0, 0], [1, 0], [1, 1], [0, 1]]);
        }
        for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; fac.cyl(cx + Math.cos(a) * R, cz + Math.sin(a) * R, 0.35, 0.35, top, y - 0.5, 6, false); }
      } else if (k < 0.8) {
        // helipad
        fac.set('aI2', b.hue, 0.3, 0, 2);
        fac.cyl(cx, cz, rad * 0.75, rad * 0.75, top, top + 0.6, 20);
        neon.set('aCol', 0.2, 1, 0.5).set('aP', r.next(), 3);
        neon.cyl(cx, cz, rad * 0.76, rad * 0.76, top + 0.3, top + 0.62, 24, false);
        this.col.addCircle(cx, cz, rad * 0.75, 0, top + 0.6);
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; this.roofLights.push({ x: cx + Math.cos(a) * rad * 0.8, y: top + 0.8, z: cz + Math.sin(a) * rad * 0.8, c: new THREE.Color(0.2, 1, 0.5), ph: i / 8, s: 0.35 }); }
      } else {
        // comm mast cluster
        for (let i = 0; i < r.int(2, 5); i++) {
          const x = cx + r.range(-rad, rad) * 0.5, z = cz + r.range(-rad, rad) * 0.5, hh = r.range(10, 34);
          this.props.mast.push(new THREE.Matrix4().compose(new THREE.Vector3(x, top, z), new THREE.Quaternion(), new THREE.Vector3(1, hh, 1)));
          this.roofLights.push({ x, y: top + hh + 0.3, z, c: new THREE.Color(1, 0.1, 0.05), ph: r.next(), s: 0.6 });
        }
      }
    }

    private roofClutter(b: Building, poly: P2[], y: number, last: boolean): void {
      const r = this.rng;
      let px0 = 1e9, px1 = -1e9, pz0 = 1e9, pz1 = -1e9; for (const p of poly) { px0 = Math.min(px0, p.x); px1 = Math.max(px1, p.x); pz0 = Math.min(pz0, p.z); pz1 = Math.max(pz1, p.z); }
      const w = px1 - px0, d = pz1 - pz0; if (w < 10 || d < 10) return;
      const n = Math.floor((w * d) / 260) + (last ? 2 : 0);
      for (let i = 0; i < Math.min(n, 9); i++) {
        const x = px0 + 3 + r.next() * (w - 6), z = pz0 + 3 + r.next() * (d - 6);
        if (!this.pointInPoly(poly, x, z)) continue;
        const k = r.next();
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r.chance(0.5) ? 0 : Math.PI / 2);
        if (k < 0.45) this.props.hvac.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(r.range(1.5, 4), r.range(1, 2.2), r.range(1.5, 3))));
        else if (k < 0.7 && b.style !== Style.Glass) this.props.tank.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, (() => { const rr = r.range(1.4, 2.4); return new THREE.Vector3(rr * 2, r.range(2.5, 4.5), rr * 2); })()));
        else if (k < 0.85) { const hh = r.range(4, 14); this.props.mast.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(0.6, hh, 0.6))); if (r.chance(0.6)) this.roofLights.push({ x, y: y + hh + 0.2, z, c: new THREE.Color(1, 0.1, 0.05), ph: r.next(), s: 0.35 }); }
        else this.props.dish.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r.range(0, TAU), 0)), new THREE.Vector3(1, 1, 1).multiplyScalar(r.range(0.8, 1.6))));
      }
      if (last && b.h > 55) {
        for (const p of poly.length <= 8 ? poly : poly.filter((_, i) => i % 6 === 0)) this.roofLights.push({ x: p.x, y: y + 1.4, z: p.z, c: new THREE.Color(1, 0.08, 0.05), ph: (b.seed * 0.37) % 1, s: 0.45 });
      }
    }

    private facadeSlots(b: Building, outer: boolean): void {
      const L = this.L;
      for (let i = 0; i < b.poly.length; i++) {
        const p = b.poly[i], q = b.poly[(i + 1) % b.poly.length], len = Math.hypot(q.x - p.x, q.z - p.z);
        if (len < 7) continue;
        let nx = q.z - p.z, nz = -(q.x - p.x); const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
        const mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2;
        if (nx * (mx - b.cx) + nz * (mz - b.cz) < 0) { nx = -nx; nz = -nz; }
        // facing a street? sample a point 8 m out: inside a block's buildable area = not a street
        const sx = mx + nx * 9, sz = mz + nz * 9;
        const blk = L.blockAt(sx, sz);
        const street = !blk || sx < blk.x0 + SIDEWALK || sx > blk.x1 - SIDEWALK || sz < blk.z0 + SIDEWALK || sz > blk.z1 - SIDEWALK;
        const inCity = Math.abs(sx) < L.maxX && Math.abs(sz) < L.maxZ;
        if (!street && !outer) {
          // alley wall: small signs only
          if (b.h > 12) this.slots.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, nx, nz, y0: 3.2, y1: Math.min(14, b.h - 2), big: false, district: b.district, b });
          continue;
        }
        if (outer && !inCity) continue;
        this.slots.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, nx, nz, y0: 4.6, y1: Math.min(b.h - 2, 34), big: false, district: b.district, b });
        if (b.h > 60 && len > 16) this.slots.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, nx, nz, y0: b.h * 0.35, y1: b.h * 0.82, big: true, district: b.district, b });
      }
    }

    /** low shops / food stalls on lots the density slider leaves open */
    private lowShops(lot: Lot): void {
      const r = this.rng;
      const w = lot.x1 - lot.x0, d = lot.z1 - lot.z0;
      const n = Math.max(1, Math.floor(Math.max(w, d) / 14));
      for (let i = 0; i < n; i++) {
        const along = w > d;
        const s0 = (i / n) * (along ? w : d), s1 = ((i + 1) / n) * (along ? w : d) - 1.5;
        const x0 = along ? lot.x0 + s0 : lot.x0, x1 = along ? lot.x0 + s1 : lot.x1, z0 = along ? lot.z0 : lot.z0 + s0, z1 = along ? lot.z1 : lot.z0 + s1;
        const h = r.range(5, 11);
        const poly: P2[] = [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
        const b: Building = { id: this.buildings.length, x0, z0, x1, z1, h, style: Style.Shop, district: lot.block.district, seed: Math.floor(r.range(1, 999)), hue: r.next(), poly, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 };
        this.buildings.push(b);
        this.raise(b, 'box', lot, false);
      }
    }

    /** the Arcology: the plaza's signature megatower */
    private plazaTower(b: Block): void {
      const r = this.rng, cx = (b.x0 + b.x1) / 2 + 8, cz = (b.z0 + b.z1) / 2 + 6;
      const hx = 17, hz = 17, h = 330 + this.L.p.heightVar * 60;
      const poly = shapePoly('chamfer', cx, cz, hx, hz, r);
      const bl: Building = { id: this.buildings.length, x0: cx - hx, z0: cz - hz, x1: cx + hx, z1: cz + hz, h, style: Style.Mega, district: District.Core, seed: 77.7, hue: 0.0, poly, cx, cz };
      this.buildings.push(bl);
      this.raise(bl, 'chamfer', null, false);
      this.splats.push({ x: cx, z: cz, r: 40, c: new THREE.Color(0.1, 0.7, 1), k: 0.5 });
    }

    /** distant skyline wall far outside the playable city (no collision) */
    private skyline(): void {
      const r = this.rng, L = this.L;
      const R0 = L.half + 140;
      for (let i = 0; i < 90; i++) {
        const a = (i / 90) * TAU + r.range(-0.02, 0.02), rr = R0 + r.range(0, 420);
        const cx = Math.cos(a) * rr, cz = Math.sin(a) * rr, hx = r.range(12, 30), hz = r.range(12, 30);
        const h = r.range(60, 340) * (0.5 + 0.5 * L.p.heightVar + 0.2);
        const fac = this.chunk(this.fac, cx, cz, 'fac');
        const style = r.chance(0.5) ? Style.Mega : Style.Office;
        const seed = r.range(1, 999), hue = r.next();
        fac.set('aI', seed, style, 4, 2.4).set('aI2', hue, r.range(0.25, 0.5), r.chance(0.4) ? r.int(5, 10) : 0, 0);
        const poly = shapePoly(r.chance(0.3) ? 'chamfer' : 'box', cx, cz, hx, hz, r);
        fac.prism(poly, 0, h, { onTop: () => fac.set('aI2', hue, 0.3, 0, 2) });
        if (r.chance(0.5)) this.roofLights.push({ x: cx, y: h + 1, z: cz, c: new THREE.Color(1, 0.1, 0.05), ph: r.next(), s: 1.6 });
        if (r.chance(0.35)) { const nc = neonColor(hue), neon = this.chunk(this.neon, cx, cz, 'neon'); neon.set('aCol', nc.r, nc.g, nc.b).set('aP', r.next(), 1); neon.prism(scalePoly(poly, cx, cz, 1, 0.8), h - 2, h - 1, { top: false }); }
      }
    }

    private finish(): void {
      const add = (map: Map<string, GeoBuilder>, mat: THREE.Material, name: string) => {
        map.forEach((gb) => {
          if (!gb.count) return;
          const g = gb.build(); const m = new THREE.Mesh(g, mat); m.name = name; m.matrixAutoUpdate = false; m.updateMatrix();
          this.group.add(m); this.disposables.push(g);
        });
      };
      add(this.fac, this.mats.facade, 'facades');
      add(this.neon, this.mats.neon, 'neon');
      // instanced rooftop props
      const inst = (geo: THREE.BufferGeometry, list: THREE.Matrix4[], name: string) => {
        if (!list.length) return;
        const im = new THREE.InstancedMesh(geo, this.mats.prop, list.length);
        list.forEach((m, i) => im.setMatrixAt(i, m)); im.name = name; im.frustumCulled = false; im.instanceMatrix.needsUpdate = true;
        this.group.add(im); this.disposables.push(geo);
      };
      const hv = new THREE.BoxGeometry(1, 1, 1); hv.translate(0, 0.5, 0);
      const tk = new THREE.CylinderGeometry(0.5, 0.5, 1, 10); tk.translate(0, 0.5, 0);
      const ms = new THREE.CylinderGeometry(0.05, 0.12, 1, 5); ms.translate(0, 0.5, 0);
      const ds = new THREE.SphereGeometry(1, 10, 6, 0, TAU, 0, Math.PI * 0.35); ds.rotateX(-1.0); ds.translate(0, 1.2, 0);
      inst(hv, this.props.hvac, 'hvac'); inst(tk, this.props.tank, 'tanks'); inst(ms, this.props.mast, 'masts'); inst(ds, this.props.dish, 'dishes');
      // blinking warning lights
      if (this.roofLights.length) {
        const sg = new THREE.SphereGeometry(0.5, 8, 6);
        const ph = new Float32Array(this.roofLights.length), cc = new Float32Array(this.roofLights.length * 3);
        this.roofLights.forEach((l, i) => { ph[i] = l.ph; cc[i * 3] = l.c.r; cc[i * 3 + 1] = l.c.g; cc[i * 3 + 2] = l.c.b; });
        sg.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1)); sg.setAttribute('aCol', new THREE.InstancedBufferAttribute(cc, 3));
        const im = new THREE.InstancedMesh(sg, this.mats.blink, this.roofLights.length);
        this.roofLights.forEach((l, i) => im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(l.x, l.y, l.z), new THREE.Quaternion(), new THREE.Vector3(l.s, l.s, l.s))));
        im.frustumCulled = false; im.name = 'blinkers';
        this.group.add(im); this.disposables.push(sg);
      }
      this.fac.clear(); this.neon.clear();
    }

    dispose(): void { this.disposables.forEach((d) => d.dispose()); this.disposables.length = 0; this.group.clear(); }
  }
}
