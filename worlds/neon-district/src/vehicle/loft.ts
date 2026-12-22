/* Lofted car bodies: superellipse cross-sections driven by Catmull-Rom profile curves,
   with wheel arches cut by vertex deformation and fenders swelling over the wheels. */
namespace ND {
  export type Curve = [number, number][]; // (t, value) control points, t ascending
  export function curveAt(c: Curve, t: number): number {
    if (t <= c[0][0]) return c[0][1];
    if (t >= c[c.length - 1][0]) return c[c.length - 1][1];
    let i = 0; while (i < c.length - 2 && t > c[i + 1][0]) i++;
    const p0 = c[Math.max(0, i - 1)], p1 = c[i], p2 = c[i + 1], p3 = c[Math.min(c.length - 1, i + 2)];
    const u = (t - p1[0]) / (p2[0] - p1[0]);
    // Catmull-Rom on values with non-uniform tangents
    const m1 = (p2[1] - p0[1]) / Math.max(1e-4, p2[0] - p0[0]) * (p2[0] - p1[0]);
    const m2 = (p3[1] - p1[1]) / Math.max(1e-4, p3[0] - p1[0]) * (p2[0] - p1[0]);
    const u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * p1[1] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2[1] + (u3 - u2) * m2;
  }
  export interface LoftSpec {
    z0: number; z1: number;                 // rear .. front
    hw: Curve; top: Curve; bot: Curve;      // half width, top and bottom height over t
    n?: number;                              // superellipse exponent
    tumble?: number;                         // inward lean of the upper sides
    arches?: { z: number; y: number; r: number }[];
    fender?: { z: number; amp: number; w: number }[];
    sections?: number; ring?: number;
  }
  export function loft(spec: LoftSpec): THREE.BufferGeometry {
    const S = spec.sections || 48, M = spec.ring || 36, n = spec.n || 3.2, tum = spec.tumble ?? 0.16;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const len = spec.z1 - spec.z0;
    for (let i = 0; i <= S; i++) {
      // denser sampling near the nose and tail
      const tt = i / S, t = tt - Math.sin(tt * TAU) * 0.06;
      const z = spec.z0 + len * t;
      const a = curveAt(spec.hw, t), yt = curveAt(spec.top, t), yb = curveAt(spec.bot, t);
      const yc = (yt + yb) / 2, b = Math.max(0.005, (yt - yb) / 2);
      for (let j = 0; j < M; j++) {
        const th = (j / M) * TAU, c = Math.cos(th), s = Math.sin(th);
        let x = a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
        let y = yc + b * Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
        if (s > 0) x *= 1 - tum * s * s; else x *= 1 - 0.05 * s * s;
        // fenders swell the outer top over the wheels
        if (spec.fender && s > 0.15) for (const f of spec.fender) { const k = Math.exp(-((z - f.z) * (z - f.z)) / (f.w * f.w)); y += f.amp * k * smooth(0.45, 0.85, Math.abs(x) / a) * Math.min(1, s * 2); }
        // wheel arches
        if (spec.arches && Math.abs(x) > a * 0.6) for (const ar of spec.arches) {
          const dz = z - ar.z; if (Math.abs(dz) < ar.r) { const top = ar.y + Math.sqrt(ar.r * ar.r - dz * dz); if (y < top && s < 0.9) y = top; }
        }
        pos.push(x, y, z); uv.push(j / M, t);
      }
    }
    for (let i = 0; i < S; i++) for (let j = 0; j < M; j++) {
      const a = i * M + j, b = i * M + ((j + 1) % M), c = (i + 1) * M + ((j + 1) % M), d = (i + 1) * M + j;
      idx.push(a, b, d, b, c, d); // outward: tangent(theta) x +z
    }
    // end caps
    for (const end of [0, S]) {
      let cx = 0, cy = 0; const base = end * M; for (let j = 0; j < M; j++) { cx += pos[(base + j) * 3]; cy += pos[(base + j) * 3 + 1]; }
      const ci = pos.length / 3; pos.push(cx / M, cy / M, pos[base * 3 + 2] + (end ? 0.02 : -0.02)); uv.push(0.5, end ? 1 : 0);
      for (let j = 0; j < M; j++) { const a = base + j, b = base + ((j + 1) % M); if (end) idx.push(ci, a, b); else idx.push(ci, b, a); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  /** a sample point on the loft surface (used to stick lights and trims onto the body) */
  export function loftPoint(spec: LoftSpec, t: number, th: number): THREE.Vector3 {
    const n = spec.n || 3.2, tum = spec.tumble ?? 0.16, z = spec.z0 + (spec.z1 - spec.z0) * t;
    const a = curveAt(spec.hw, t), yt = curveAt(spec.top, t), yb = curveAt(spec.bot, t), yc = (yt + yb) / 2, b = (yt - yb) / 2;
    const c = Math.cos(th), s = Math.sin(th);
    let x = a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n), y = yc + b * Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
    if (s > 0) x *= 1 - tum * s * s; else x *= 1 - 0.05 * s * s;
    if (spec.fender && s > 0.15) for (const f of spec.fender) { const k = Math.exp(-((z - f.z) * (z - f.z)) / (f.w * f.w)); y += f.amp * k * smooth(0.45, 0.85, Math.abs(x) / a) * Math.min(1, s * 2); }
    return new THREE.Vector3(x, y, z);
  }
}
