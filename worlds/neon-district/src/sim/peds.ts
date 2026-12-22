/* Pedestrians: instanced bodies animated in the vertex shader (one draw call), many
   carrying lit umbrellas. They stroll sidewalk loops in two directional lanes, follow
   each other, step aside for the player, and cross at zebra crossings on the walk phase. */
namespace ND {
  interface Ped {
    block: Block; lane: number; dir: number; s: number; v: number; v0: number; phase: number; side: number;
    state: 0 | 1 | 2; // walk, wait at kerb, crossing
    cx0: number; cz0: number; cx1: number; cz1: number; ct: number; next: Block | null; nextS: number; I: number; J: number; ns: boolean;
    x: number; z: number; yaw: number; umb: number; idx: number; active: boolean; wait: number;
  }
  const LANE = [1.9, 3.35];

  export function pedMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { ...G } as any,
      vertexShader: `
attribute float aPart; attribute float aMat; attribute vec3 aTint; attribute vec3 aGlowC; attribute vec2 aAnim;
varying vec3 vN; varying vec3 vWP; varying vec3 vAlb; varying vec3 vEm;
void main(){
  vec3 p = position; vec3 n = normal;
  float ph = aAnim.x, amp = aAnim.y;
  float a = 0.; vec3 piv = vec3(0.);
  if (aPart > .5 && aPart < 1.5) { a = sin(ph)*.55*amp; piv = vec3(0., .95, 0.); }
  else if (aPart > 1.5 && aPart < 2.5) { a = -sin(ph)*.55*amp; piv = vec3(0., .95, 0.); }
  else if (aPart > 2.5 && aPart < 3.5) { a = -sin(ph)*.45*amp; piv = vec3(0., 1.42, 0.); }
  else if (aPart > 3.5) { a = sin(ph)*.45*amp + (aMat > 4.5 ? -.9 : 0.); piv = vec3(0., 1.42, 0.); }
  if (abs(a) > 0.) { float c = cos(a), s = sin(a); vec3 q = p - piv; p = piv + vec3(q.x, q.y*c - q.z*s, q.y*s + q.z*c); n = vec3(n.x, n.y*c - n.z*s, n.y*s + n.z*c); }
  p.y += abs(cos(ph))*.035*amp;
  vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.);
  vWP = wp.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * n);
  vAlb = aMat < .5 ? aTint : aMat < 1.5 ? vec3(.05,.05,.06) : aMat < 2.5 ? vec3(.35,.24,.2)*(.5 + aTint.g) : vec3(.03);
  vEm = aMat > 2.5 && aMat < 3.5 ? aGlowC * 3. : vec3(0.);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
      fragmentShader: GLSL_UNIFORMS + GLSL_NOISE + GLSL_LIGHT + `
varying vec3 vN; varying vec3 vWP; varying vec3 vAlb; varying vec3 vEm;
void main(){
  vec3 n = normalize(vN), V = normalize(cameraPosition - vWP);
  vec3 cl = cityLight(vWP.xz) * 1.4;
  vec3 amb = mix(vec3(.06,.06,.1), vec3(.55,.58,.64), uDay);
  vec3 col = vAlb * (amb + cl + headLight(vWP, n) + mix(vec3(.1,.12,.2)*max(dot(n,uMoonDir),0.), vec3(1.3)*max(dot(n,uSunDir),0.), uDay));
  col += (cl*.3 + uHorizon*.2) * pow(1. - max(dot(n, V), 0.), 3.) * .6; // wet rim
  col += vEm;
  gl_FragColor = vec4(applyFog(col, vWP, cameraPosition), 1.);
}`
    });
  }
  function pedGeometry(): THREE.BufferGeometry {
    const g = new GeoBuilder().attr('aPart', 1).attr('aMat', 1);
    const part = (p: number, m: number) => g.set('aPart', p).set('aMat', m);
    // torso (coat), head, legs, arms
    part(0, 0); g.obox(0, 1.18, 0, 0.21, 0.32, 0.13, 0);
    part(0, 0); g.obox(0, 0.86, 0, 0.23, 0.12, 0.14, 0);
    part(0, 2); g.obox(0, 1.64, 0.01, 0.1, 0.12, 0.11, 0);
    part(0, 4); g.obox(0, 1.75, -0.01, 0.11, 0.05, 0.12, 0);
    part(0, 3); g.obox(0, 0.76, 0, 0.235, 0.015, 0.145, 0);
    for (const s of [-1, 1]) {
      part(s < 0 ? 1 : 2, 1); g.obox(s * 0.1, 0.48, 0, 0.075, 0.46, 0.08, 0);
      part(s < 0 ? 1 : 2, 1); g.obox(s * 0.1, 0.04, 0.04, 0.075, 0.04, 0.12, 0);
      part(s < 0 ? 3 : 4, 0); g.obox(s * 0.27, 1.12, 0, 0.06, 0.3, 0.065, 0);
    }
    return g.build();
  }
  function umbrellaGeometry(): THREE.BufferGeometry {
    const g = new GeoBuilder().attr('aMat', 1);
    g.set('aMat', 0); g.cyl(0, 0, 0.62, 0.05, 2.05, 2.32, 12, false);
    g.set('aMat', 1); g.cyl(0, 0, 0.625, 0.625, 2.02, 2.06, 12, false);
    g.set('aMat', 1); g.cyl(0, 0, 0.012, 0.012, 1.3, 2.3, 4, false);
    return g.build();
  }

  export class Peds {
    readonly group = new THREE.Group();
    private mesh: THREE.InstancedMesh; private umb: THREE.InstancedMesh; private anim: THREE.InstancedBufferAttribute;
    private peds: Ped[] = []; enabled = true; density = 0.6;
    private byBlock = new Map<Block, Ped[]>();
    private q = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0); private one = new THREE.Vector3(1, 1, 1); private pv = new THREE.Vector3(); private hidden = new THREE.Matrix4().makeTranslation(0, -2000, 0);
    private rng: Rng;
    static readonly MAX = 320;
    constructor(private L: Layout, private signals: Signals) {
      this.rng = new Rng(L.p.seed ^ 0xbeef);
      const r = this.rng, n = Peds.MAX;
      const geo = pedGeometry();
      const tint = new Float32Array(n * 3), glow = new Float32Array(n * 3), anim = new Float32Array(n * 2);
      const coats = [[0.12, 0.12, 0.15], [0.3, 0.06, 0.08], [0.05, 0.08, 0.14], [0.22, 0.2, 0.18], [0.5, 0.5, 0.52], [0.08, 0.2, 0.16], [0.35, 0.18, 0.05]];
      const glows = [[0.05, 0.85, 1], [1, 0.1, 0.7], [0.6, 0.2, 1], [1, 0.45, 0.06], [0.05, 0.05, 0.05], [0.05, 0.05, 0.05]];
      for (let i = 0; i < n; i++) { tint.set(r.pick(coats), i * 3); glow.set(r.pick(glows), i * 3); }
      geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3)); geo.setAttribute('aGlowC', new THREE.InstancedBufferAttribute(glow, 3));
      this.anim = new THREE.InstancedBufferAttribute(anim, 2); this.anim.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aAnim', this.anim);
      this.mesh = new THREE.InstancedMesh(geo, pedMaterial(), n); this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const ug = umbrellaGeometry(); const uc = new Float32Array(n * 3); for (let i = 0; i < n; i++) uc.set(r.pick(glows.slice(0, 4)), i * 3);
      ug.setAttribute('aGlowC', new THREE.InstancedBufferAttribute(uc, 3));
      const um = new THREE.ShaderMaterial({ uniforms: { ...G } as any, side: THREE.DoubleSide,
        vertexShader: `attribute float aMat; attribute vec3 aGlowC; varying float vM; varying vec3 vC; varying vec3 vWP; void main(){ vM = aMat; vC = aGlowC; vec4 wp = modelMatrix*instanceMatrix*vec4(position,1.); vWP = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }`,
        fragmentShader: GLSL_UNIFORMS + GLSL_LIGHT + `varying float vM; varying vec3 vC; varying vec3 vWP; void main(){ vec3 c = vM > .5 ? vC*3.2*uNeon : vC*.12 + cityLight(vWP.xz)*.06 + vec3(.02,.02,.03); gl_FragColor = vec4(applyFog(c, vWP, cameraPosition), 1.); }` });
      this.umb = new THREE.InstancedMesh(ug, um, n); this.umb.frustumCulled = false; this.umb.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(this.mesh, this.umb);
      for (let i = 0; i < n; i++) this.peds.push({ block: L.blocks[0], lane: 0, dir: 1, s: 0, v: 1.3, v0: 1.3, phase: r.range(0, TAU), side: 0, state: 0, cx0: 0, cz0: 0, cx1: 0, cz1: 0, ct: 0, next: null, nextS: 0, I: 0, J: 0, ns: true, x: 0, z: 0, yaw: 0, umb: r.chance(0.45) ? 1 : 0, idx: i, active: false, wait: 0 });
    }
    private perim(b: Block, lane: number): number { const o = LANE[lane]; return 2 * ((b.x1 - b.x0 - 2 * o) + (b.z1 - b.z0 - 2 * o)); }
    /** ring position: CCW from (x0+o, z0+o) along +x, +z, -x, -z */
    private ring(b: Block, lane: number, s: number, out: { x: number; z: number; side: number; along: number }): void {
      const o = LANE[lane], w = b.x1 - b.x0 - 2 * o, d = b.z1 - b.z0 - 2 * o, P = 2 * (w + d);
      s = ((s % P) + P) % P;
      if (s < w) { out.x = b.x0 + o + s; out.z = b.z0 + o; out.side = 0; out.along = s; }
      else if (s < w + d) { out.x = b.x1 - o; out.z = b.z0 + o + (s - w); out.side = 1; out.along = s - w; }
      else if (s < 2 * w + d) { out.x = b.x1 - o - (s - w - d); out.z = b.z1 - o; out.side = 2; out.along = s - w - d; }
      else { out.x = b.x0 + o; out.z = b.z1 - o - (s - 2 * w - d); out.side = 3; out.along = s - 2 * w - d; }
    }
    private rp = { x: 0, z: 0, side: 0, along: 0 };
    reset(): void {
      const n = Math.round(Peds.MAX * this.density), r = this.rng, blocks = this.L.blocks;
      this.peds.forEach((p, i) => {
        p.active = i < n; if (!p.active) return;
        p.block = r.pick(blocks); p.dir = r.chance(0.5) ? 1 : -1; p.lane = p.dir > 0 ? 1 : 0;
        p.s = r.range(0, this.perim(p.block, p.lane)); p.v0 = r.range(1.05, 1.65); p.v = p.v0; p.state = 0; p.side = 0;
      });
    }
    setDensity(d: number): void { this.density = d; this.reset(); }
    /** used by traffic to yield at crossings */
    crossingNear(x: number, z: number, r: number): boolean {
      for (const p of this.peds) if (p.active && p.state === 2 && Math.abs(p.x - x) < r && Math.abs(p.z - z) < r) return true;
      return false;
    }
    private neighbour(b: Block, di: number, dj: number): Block | null { return this.L.blocks.find((q) => q.i === b.i + di && q.j === b.j + dj) || null; }

    update(dt: number, player: { x: number; z: number; active: boolean }): void {
      const L = this.L, r = this.rng;
      this.byBlock.forEach((a) => (a.length = 0));
      for (const p of this.peds) { if (!p.active || p.state !== 0) continue; let a = this.byBlock.get(p.block); if (!a) this.byBlock.set(p.block, (a = [])); a.push(p); }
      for (const p of this.peds) {
        if (!p.active || !this.enabled) { this.mesh.setMatrixAt(p.idx, this.hidden); this.umb.setMatrixAt(p.idx, this.hidden); continue; }
        let target = p.v0;
        if (p.state === 0) {
          // follow whoever walks ahead in my lane
          const a = this.byBlock.get(p.block);
          if (a) for (const o of a) { if (o === p || o.lane !== p.lane) continue; const d = (o.s - p.s) * p.dir; const P = this.perim(p.block, p.lane); const dd = ((d % P) + P) % P; if (dd < 1.4) target = Math.min(target, o.v * 0.9); }
          // make room for the player
          const dx = player.x - p.x, dz = player.z - p.z, dpl = Math.hypot(dx, dz);
          const hx = Math.sin(p.yaw), hz = Math.cos(p.yaw);
          if (player.active && dpl < 2.6 && dx * hx + dz * hz > -0.3) { p.side = damp(p.side, 1.1, 4, dt); if (dpl < 1.2) target = 0.25; }
          else p.side = damp(p.side, 0, 1.5, dt);
          p.v = damp(p.v, target, 3, dt);
          const prevS = p.s; p.s += p.v * p.dir * dt;
          this.ring(p.block, p.lane, p.s, this.rp);
          // corners: maybe cross the street
          const o = LANE[p.lane], w = p.block.x1 - p.block.x0 - 2 * o, d = p.block.z1 - p.block.z0 - 2 * o;
          const corners = [0, w, w + d, 2 * w + d], P = 2 * (w + d);
          const s0 = ((prevS % P) + P) % P, s1 = ((p.s % P) + P) % P;
          for (let c = 0; c < 4; c++) {
            const cs = corners[c], crossed = p.dir > 0 ? (s0 < cs && s1 >= cs) || (s0 > s1 && cs === 0) : (s0 > cs && s1 <= cs) || (s1 > s0 && cs === 0);
            if (!crossed || !r.chance(0.4)) continue;
            // corner c: 0 = (x0,z0), 1 = (x1,z0), 2 = (x1,z1), 3 = (x0,z1)
            const cx = c === 1 || c === 2 ? 1 : 0, cz = c >= 2 ? 1 : 0;
            const alongX = r.chance(0.5);
            const nb = alongX ? this.neighbour(p.block, cx ? 1 : -1, 0) : this.neighbour(p.block, 0, cz ? 1 : -1);
            if (!nb) continue;
            const x = cx ? p.block.x1 - o : p.block.x0 + o, z = cz ? p.block.z1 - o : p.block.z0 + o;
            p.cx0 = x; p.cz0 = z;
            if (alongX) { p.cx1 = cx ? nb.x0 + o : nb.x1 - o; p.cz1 = cz ? nb.z1 - o : nb.z0 + o; }
            else { p.cx1 = cx ? nb.x1 - o : nb.x0 + o; p.cz1 = cz ? nb.z0 + o : nb.z1 - o; }
            p.I = p.block.i + cx; p.J = p.block.j + cz; p.ns = alongX; // crossing along x crosses a road that runs along z
            p.next = nb; p.state = 1; p.wait = 0;
            // the matching corner on the new block's ring
            const nc = alongX ? (cx ? (cz ? 3 : 0) : (cz ? 2 : 1)) : (cz ? (cx ? 1 : 0) : (cx ? 2 : 3));
            const nw = nb.x1 - nb.x0 - 2 * o, nd = nb.z1 - nb.z0 - 2 * o;
            p.nextS = [0, nw, nw + nd, 2 * nw + nd][nc];
            p.x = x; p.z = z;
            break;
          }
          if (p.state === 0) { p.x = this.rp.x; p.z = this.rp.z; }
          const tx = [1, 0, -1, 0][this.rp.side] * p.dir, tz = [0, 1, 0, -1][this.rp.side] * p.dir;
          if (p.state === 0) { p.yaw = Math.atan2(tx, tz); const ox = -tz * p.dir, oz = tx * p.dir; void ox; void oz; }
          // sidestep toward the building side
          const inx = [0, -1, 0, 1][this.rp.side], inz = [1, 0, -1, 0][this.rp.side];
          if (p.state === 0) { p.x += inx * p.side; p.z += inz * p.side; }
        } else if (p.state === 1) {
          p.v = damp(p.v, 0, 6, dt); p.wait += dt;
          p.yaw = Math.atan2(p.cx1 - p.cx0, p.cz1 - p.cz0);
          if (this.signals.walk(p.I, p.J, p.ns) && p.wait > 0.4) { p.state = 2; p.ct = 0; }
          if (p.wait > 40) p.state = 0;
        } else {
          const len = Math.hypot(p.cx1 - p.cx0, p.cz1 - p.cz0);
          p.v = damp(p.v, 1.6, 3, dt); p.ct += (p.v * dt) / Math.max(len, 0.1);
          p.x = p.cx0 + (p.cx1 - p.cx0) * p.ct; p.z = p.cz0 + (p.cz1 - p.cz0) * p.ct;
          if (p.ct >= 1 && p.next) { p.block = p.next; p.s = p.nextS + p.dir * 0.2; p.state = 0; p.next = null; }
        }
        p.phase += p.v * dt * 4.2;
        this.q.setFromAxisAngle(this.up, p.yaw);
        M1.compose(this.pv.set(p.x, 0.15, p.z), this.q, this.one);
        this.mesh.setMatrixAt(p.idx, M1);
        this.umb.setMatrixAt(p.idx, p.umb && G.uRain.value > 0.05 ? M1 : this.hidden);
        this.anim.setXY(p.idx, p.phase, clamp(p.v / 1.3, 0, 1.2));
      }
      this.mesh.instanceMatrix.needsUpdate = true; this.umb.instanceMatrix.needsUpdate = true; this.anim.needsUpdate = true;
      void L;
    }
    forEach(fn: (x: number, z: number) => void): void { for (const p of this.peds) if (p.active) fn(p.x, p.z); }
    dispose(): void { this.mesh.geometry.dispose(); this.umb.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); (this.umb.material as THREE.Material).dispose(); this.group.clear(); }
  }
}
