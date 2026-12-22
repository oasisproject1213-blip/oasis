/* CPU particle pools rendered as soft point sprites (one draw call per pool),
   and glowing ribbon trails for nitro tyre streaks. */
namespace ND {
  export interface PSpawn { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; size: number; r: number; g: number; b: number; a: number; grow?: number; drag?: number; grav?: number; }
  export class Particles {
    readonly points: THREE.Points;
    private n: number; private head = 0;
    private pos: Float32Array; private col: Float32Array; private size: Float32Array;
    private vel: Float32Array; private life: Float32Array; private maxLife: Float32Array; private grow: Float32Array; private drag: Float32Array; private grav: Float32Array; private alpha: Float32Array; private s0: Float32Array;
    private geo: THREE.BufferGeometry;
    constructor(n: number, additive: boolean, lit: boolean) {
      this.n = n;
      this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.size = new Float32Array(n);
      this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.maxLife = new Float32Array(n).fill(1); this.grow = new Float32Array(n); this.drag = new Float32Array(n); this.grav = new Float32Array(n); this.alpha = new Float32Array(n); this.s0 = new Float32Array(n);
      for (let i = 0; i < n; i++) this.pos[i * 3 + 1] = -9999;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
      this.geo = g;
      const m = new THREE.ShaderMaterial({
        uniforms: { ...G, uScale: { value: 600 } } as any, transparent: true, depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        vertexShader: GLSL_UNIFORMS + GLSL_LIGHT + `
uniform float uScale; attribute vec4 aCol; attribute float aSize; varying vec4 vC;
void main(){ vec4 mv = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uScale / max(-mv.z, .1);
  vec3 c = aCol.rgb;
  ${lit ? 'c *= cityLight(position.xz)*exp(-max(position.y,0.)/18.)*1.2 + mix(vec3(.08,.08,.12), vec3(.7), uDay) + headLight(position, vec3(0.,1.,0.))*.4;' : ''}
  vC = vec4(c, aCol.a); }`,
        fragmentShader: `varying vec4 vC; void main(){ vec2 d = gl_PointCoord - .5; float r = dot(d,d)*4.; float a = exp(-r*3.) * (1. - smoothstep(.8, 1., r)); ${additive ? 'gl_FragColor = vec4(vC.rgb * vC.a * a, 1.);' : 'gl_FragColor = vec4(vC.rgb, vC.a * a);'} }`
      });
      this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.layers.set(LAYER_NOREFLECT);
    }
    emit(p: PSpawn): void {
      const i = this.head; this.head = (this.head + 1) % this.n;
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      this.vel[i * 3] = p.vx; this.vel[i * 3 + 1] = p.vy; this.vel[i * 3 + 2] = p.vz;
      this.col[i * 4] = p.r; this.col[i * 4 + 1] = p.g; this.col[i * 4 + 2] = p.b; this.col[i * 4 + 3] = p.a; this.alpha[i] = p.a;
      this.life[i] = p.life; this.maxLife[i] = p.life; this.size[i] = p.size; this.s0[i] = p.size; this.grow[i] = p.grow || 0; this.drag[i] = p.drag || 0; this.grav[i] = p.grav || 0;
    }
    update(dt: number): void {
      for (let i = 0; i < this.n; i++) {
        if (this.life[i] <= 0) continue;
        this.life[i] -= dt;
        if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -9999; this.size[i] = 0; continue; }
        const k = this.life[i] / this.maxLife[i], dr = Math.exp(-this.drag[i] * dt);
        this.vel[i * 3] *= dr; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * dr - this.grav[i] * dt; this.vel[i * 3 + 2] *= dr;
        this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
        this.size[i] = this.s0[i] * (1 + this.grow[i] * (1 - k));
        this.col[i * 4 + 3] = this.alpha[i] * Math.min(1, k * 2.5) * Math.min(1, (1 - k) * 12 + 0.2);
      }
      (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.geo.attributes.aCol as THREE.BufferAttribute).needsUpdate = true;
      (this.geo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    }
    clear(): void { this.life.fill(0); for (let i = 0; i < this.n; i++) { this.pos[i * 3 + 1] = -9999; this.size[i] = 0; } }
  }

  /** glowing ribbon left behind a point (nitro tyre trails) */
  export class Trail {
    readonly mesh: THREE.Mesh;
    private n: number; private pts: Float32Array; private age: Float32Array; private head = 0; private pos: Float32Array; private al: Float32Array;
    private geo: THREE.BufferGeometry; private lastX = 1e9; private lastZ = 1e9;
    constructor(n: number, color: THREE.Color) {
      this.n = n; this.pts = new Float32Array(n * 4); this.age = new Float32Array(n).fill(99);
      this.pos = new Float32Array(n * 2 * 3); this.al = new Float32Array(n * 2);
      const idx: number[] = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aA', new THREE.BufferAttribute(this.al, 1).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
      this.geo = g;
      const m = new THREE.ShaderMaterial({ uniforms: { uC: { value: color } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: `attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`,
        fragmentShader: `uniform vec3 uC; varying float vA; void main(){ gl_FragColor = vec4(uC * vA * 2.5, 1.); }` });
      this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.layers.set(LAYER_NOREFLECT);
    }
    /** add a point while emitting; call tick every frame */
    push(x: number, y: number, z: number, sx: number, sz: number): void {
      if (Math.hypot(x - this.lastX, z - this.lastZ) < 0.6) return;
      this.lastX = x; this.lastZ = z;
      const i = this.head; this.head = (this.head + 1) % this.n;
      this.pts[i * 4] = x; this.pts[i * 4 + 1] = y; this.pts[i * 4 + 2] = z; this.pts[i * 4 + 3] = Math.atan2(sz, sx); this.age[i] = 0;
    }
    cut(): void { this.lastX = 1e9; }
    tick(dt: number): void {
      for (let k = 0; k < this.n; k++) {
        const i = (this.head - 1 - k + this.n * 2) % this.n; this.age[i] += dt;
        const x = this.pts[i * 4], y = this.pts[i * 4 + 1], z = this.pts[i * 4 + 2], a = this.pts[i * 4 + 3];
        const w = 0.16, ox = Math.cos(a) * w, oz = Math.sin(a) * w;
        this.pos.set([x - ox, y, z - oz, x + ox, y, z + oz], k * 6);
        const f = Math.max(0, 1 - this.age[i] / 1.6) * (k < this.n - 1 ? 1 : 0);
        // break the ribbon where consecutive points are far apart (a cut)
        const j = (i - 1 + this.n) % this.n;
        const far = Math.hypot(this.pts[j * 4] - x, this.pts[j * 4 + 2] - z) > 3;
        this.al[k * 2] = this.al[k * 2 + 1] = far ? 0 : f;
      }
      (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true; (this.geo.attributes.aA as THREE.BufferAttribute).needsUpdate = true;
    }
  }
}
