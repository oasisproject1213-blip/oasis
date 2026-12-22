/* Renderer, HDR post chain (bloom + cinematic grade + windshield rain + speed blur)
   and the planar street reflection. Layer 0 = reflected world, layer 1 = not reflected
   (streets themselves, rain, particles, HUD-ish effects). */
namespace ND {
  export type Quality = 'low' | 'medium' | 'high';
  export const LAYER_NOREFLECT = 1;

  export class Renderer {
    readonly gl: THREE.WebGLRenderer;
    readonly composer: THREE.EffectComposer;
    readonly bloom: THREE.UnrealBloomPass;
    readonly final: THREE.ShaderPass;
    readonly reflRT: THREE.WebGLRenderTarget;
    private mirror = new THREE.PerspectiveCamera();
    private reflScale = 0.35;
    quality: Quality = 'high';
    reflections = true;
    private w = 1; private h = 1; private pr = 1;
    private tmp = { n: new THREE.Vector3(0, 1, 0), view: new THREE.Vector3(), target: new THREE.Vector3(), look: new THREE.Vector3(), rot: new THREE.Matrix4(), plane: new THREE.Plane(), clip: new THREE.Vector4(), q: new THREE.Vector4(), bias: new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1) };

    constructor(public canvas: HTMLCanvasElement) {
      this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
      this.gl.outputEncoding = THREE.LinearEncoding;
      this.gl.toneMapping = THREE.NoToneMapping;
      this.gl.setClearColor(0x000000, 1);
      const caps = this.gl.capabilities;
      const type = caps.isWebGL2 || this.gl.extensions.has('OES_texture_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
      const rtp = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type };
      const rt = caps.isWebGL2 ? new THREE.WebGLMultisampleRenderTarget(4, 4, rtp) : new THREE.WebGLRenderTarget(4, 4, rtp);
      if ((rt as any).samples !== undefined) (rt as any).samples = 4;
      this.composer = new THREE.EffectComposer(this.gl, rt);
      this.reflRT = new THREE.WebGLRenderTarget(4, 4, { ...rtp });
      this.reflRT.texture.generateMipmaps = false;
      this.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.45, 0.88);
      this.final = new THREE.ShaderPass(finalShader());
      G.uRefl.value = this.reflRT.texture;
    }

    attach(scene: THREE.Scene, cam: THREE.Camera): void {
      this.composer.passes.length = 0;
      this.composer.addPass(new THREE.RenderPass(scene, cam));
      this.composer.addPass(this.bloom);
      this.composer.addPass(this.final);
    }

    setQuality(q: Quality): void {
      this.quality = q;
      this.reflScale = q === 'low' ? 0.22 : q === 'medium' ? 0.3 : 0.4;
      this.pr = q === 'low' ? 0.7 : q === 'medium' ? Math.min(window.devicePixelRatio, 1) : Math.min(window.devicePixelRatio, 1.5);
      const rt = this.composer.renderTarget1 as any; if (rt.samples !== undefined) { rt.samples = q === 'high' ? 4 : 0; (this.composer.renderTarget2 as any).samples = rt.samples; }
      this.resize(this.w, this.h);
    }

    resize(w: number, h: number): void {
      this.w = w; this.h = h;
      this.gl.setPixelRatio(this.pr);
      this.gl.setSize(w, h, false);
      this.composer.setPixelRatio(this.pr);
      this.composer.setSize(w, h);
      this.bloom.setSize(Math.round(w * this.pr * 0.5), Math.round(h * this.pr * 0.5));
      this.reflRT.setSize(Math.max(64, Math.round(w * this.pr * this.reflScale)), Math.max(64, Math.round(h * this.pr * this.reflScale)));
      (this.final.uniforms as any).uRes.value.set(w * this.pr, h * this.pr);
    }

    /** mirror the camera in the y = 0 plane with an oblique near plane (no under-street geometry) */
    private renderReflection(scene: THREE.Scene, cam: THREE.PerspectiveCamera): void {
      const t = this.tmp, m = this.mirror;
      const camPos = V1.setFromMatrixPosition(cam.matrixWorld);
      if (camPos.y <= 0.02) return;
      t.rot.extractRotation(cam.matrixWorld);
      t.look.set(0, 0, -1).applyMatrix4(t.rot).add(camPos);
      t.view.set(camPos.x, -camPos.y, camPos.z);
      t.target.set(t.look.x, -t.look.y, t.look.z);
      m.position.copy(t.view);
      m.up.set(0, 1, 0).applyMatrix4(t.rot).reflect(t.n);
      m.lookAt(t.target);
      m.far = cam.far; m.near = cam.near; m.fov = cam.fov; m.aspect = cam.aspect;
      m.updateMatrixWorld(); m.projectionMatrix.copy(cam.projectionMatrix);
      // oblique clip plane
      t.plane.setFromNormalAndCoplanarPoint(t.n, V2.set(0, 0, 0)); t.plane.applyMatrix4(m.matrixWorldInverse);
      t.clip.set(t.plane.normal.x, t.plane.normal.y, t.plane.normal.z, t.plane.constant);
      const p = m.projectionMatrix.elements;
      t.q.x = (Math.sign(t.clip.x) + p[8]) / p[0]; t.q.y = (Math.sign(t.clip.y) + p[9]) / p[5]; t.q.z = -1; t.q.w = (1 + p[10]) / p[14];
      t.clip.multiplyScalar(2 / t.clip.dot(t.q));
      p[2] = t.clip.x; p[6] = t.clip.y; p[10] = t.clip.z + 1 - 0.003; p[14] = t.clip.w;
      m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
      G.uReflMat.value.copy(t.bias).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
      m.layers.set(0);
      const fog = scene.fog; 
      // nothing may sample the reflection while it is being drawn (feedback loop)
      G.uRefl.value = null;
      this.gl.setRenderTarget(this.reflRT);
      this.gl.clear();
      this.gl.render(scene, m);
      this.gl.setRenderTarget(null);
      G.uRefl.value = this.reflRT.texture;
      scene.fog = fog;
    }

    render(scene: THREE.Scene, cam: THREE.PerspectiveCamera): void {
      cam.layers.enable(LAYER_NOREFLECT);
      G.uReflOn.value = this.reflections ? 1 : 0;
      if (this.reflections) this.renderReflection(scene, cam);
      this.composer.render();
    }
  }

  function finalShader(): any {
    return {
      uniforms: {
        tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
        uExposure: { value: 1.0 }, uSpeed: { value: 0 }, uDrops: { value: 0 }, uWiper: { value: -9 }, uCA: { value: 0.0015 }, uFlash: { value: 0 }, uDay: G.uDay
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: GLSL_NOISE + GLSL_TONEMAP + `
uniform sampler2D tDiffuse; uniform float uTime, uExposure, uSpeed, uDrops, uWiper, uCA, uFlash, uDay; uniform vec2 uRes;
varying vec2 vUv;
// windshield rain: static beads + running drops with trails, cleared by the wiper
vec2 drops(vec2 uv, float t, out float hl){
  vec2 off = vec2(0.); hl = 0.;
  vec2 asp = vec2(uRes.x/uRes.y, 1.);
  // static beads
  for (int l=0; l<2; l++){
    float sc = l==0 ? 22. : 38.;
    vec2 q = uv*asp*sc; vec2 id = floor(q); vec2 f = fract(q) - .5;
    float h = hash21(id + float(l)*13.);
    float life = fract(t*.08 + h);
    vec2 c = (hash22(id) - .5)*.6; float r = (.12 + .2*h) * smoothstep(0., .1, life);
    vec2 d = f - c; float m = smoothstep(r, r*.6, length(d)) * step(.45, h);
    off += d * m * 1.4 / sc; hl += m * smoothstep(.0, -.3, d.y)*.4;
  }
  // running drops
  vec2 q = uv*asp*vec2(9., 2.); float col = floor(q.x); float h = hash11(col*3.17);
  float y = fract(-t*(.15 + h*.35) + h*7.);
  vec2 f = vec2(fract(q.x) - .5 + sin(q.y*6. + h*20.)*.08, fract(q.y) - y);
  float m = smoothstep(.1, .04, length(f*vec2(1., 2.2))) * step(.35, h);
  float trail = smoothstep(.06, .02, abs(f.x)) * smoothstep(0., .5, f.y) * smoothstep(.8, .2, f.y) * step(.35, h) * step(.5, fract(f.y*16.));
  off += f * m * .05 + vec2(f.x, 0.) * trail * .01; hl += m * .5;
  return off;
}
void main(){
  vec2 uv = vUv;
  // windshield drops (cockpit view)
  float hl = 0.;
  if (uDrops > .01) {
    vec2 o = drops(uv, uTime, hl);
    // wiper: angle sweep from bottom centre clears what it passes
    float wipe = 1.;
    if (uWiper > -4.) { vec2 pv = uv - vec2(.5, -.15); float a = atan(pv.x, pv.y); wipe = smoothstep(.0, .5, abs(a - uWiper)*1.4) ; }
    o *= uDrops * wipe; hl *= uDrops * wipe;
    uv += o;
  }
  // speed blur toward the centre
  vec3 col;
  if (uSpeed > .01) {
    vec2 dir = uv - .5; vec3 acc = vec3(0.);
    for (int i=0;i<8;i++){ float k = float(i)/7.; acc += texture2D(tDiffuse, uv - dir*k*.06*uSpeed).rgb; }
    col = acc/8.;
  } else col = texture2D(tDiffuse, uv).rgb;
  // chromatic aberration at the edges
  vec2 dc = (uv - .5); float e = dot(dc, dc);
  float ca = uCA * (1. + uSpeed*4.) * e * 4.;
  col.r = mix(col.r, texture2D(tDiffuse, uv + dc*ca).r, .8);
  col.b = mix(col.b, texture2D(tDiffuse, uv - dc*ca).b, .8);
  col += hl * vec3(.25,.27,.35);
  col += uFlash * vec3(.7,.75,1.);
  // grade: exposure, filmic curve, a cool-magenta night split tone
  col *= uExposure;
  col = aces(col);
  float lum = dot(col, vec3(.299,.587,.114));
  col = mix(col, col * mix(vec3(.92,.96,1.12), vec3(1.02,1.,.98), uDay), 1.);
  col += vec3(.012,.004,.02) * (1. - lum) * (1. - uDay);
  col = pow(col, vec3(1./2.2));
  // vignette + grain
  col *= 1. - .38*smoothstep(.25, .95, length(dc*vec2(1.1, 1.3)));
  col += (hash21(vUv*uRes + fract(uTime)*100.) - .5) * .025;
  gl_FragColor = vec4(col, 1.);
}`
    };
  }
}
