/* GPU rain: streaks live in a box that wraps around the camera (no CPU work per drop),
   catch the colour of nearby neon from the city lightmap, and stretch with camera speed.
   Ground splashes pop around the viewer. */
namespace ND {
  export class Rain {
    readonly mesh: THREE.Mesh;
    readonly splash: THREE.Mesh;
    private mat: THREE.ShaderMaterial; private smat: THREE.ShaderMaterial;
    readonly max: number;
    constructor(count = 16000) {
      this.max = count;
      const g = new THREE.BufferGeometry();
      const seed = new Float32Array(count * 4 * 3), corner = new Float32Array(count * 4 * 2), idx: number[] = [];
      const r = new Rng(1234);
      for (let i = 0; i < count; i++) {
        const s = [r.next(), r.next(), r.next()];
        for (let k = 0; k < 4; k++) { seed.set(s, (i * 4 + k) * 3); corner.set([k === 0 || k === 3 ? -1 : 1, k < 2 ? 0 : 1], (i * 4 + k) * 2); }
        const b = i * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      g.setAttribute('position', new THREE.BufferAttribute(seed, 3)); g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2));
      g.setIndex(idx);
      this.mat = new THREE.ShaderMaterial({
        uniforms: { ...G, uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(70, 40, 70) }, uWind: { value: new THREE.Vector2(0.18, 0.08) } } as any,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: GLSL_UNIFORMS + `
uniform vec3 uCam, uVel, uBox; uniform vec2 uWind;
attribute vec2 aCorner; varying float vA; varying vec3 vWP; varying float vV;
void main(){
  vec3 s = position;
  vec3 p = s * uBox;
  p.y -= uTime * (11. + s.x*4.);
  p.xz += uWind * uTime * 6.;
  vec3 wp = uCam + mod(p - uCam + uBox*.5, uBox) - uBox*.5;
  wp.y = max(wp.y, -1.);
  vec3 dir = normalize(vec3(uWind.x, -1., uWind.y) * 12. - uVel*.35);
  float len = .55 + .25*s.z + length(uVel)*.012;
  vec3 view = normalize(wp - cameraPosition);
  vec3 side = normalize(cross(dir, view)) * (.012 + .01*s.y);
  vec3 q = wp + side * aCorner.x + dir * len * aCorner.y;
  vWP = q; vV = aCorner.y;
  float d = length(wp - uCam);
  vA = smoothstep(uBox.x*.5, uBox.x*.3, d) * smoothstep(.4, 2.5, d) * step(s.z, uRain);
  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.);
}`,
        fragmentShader: GLSL_UNIFORMS + GLSL_LIGHT + `
varying float vA; varying vec3 vWP; varying float vV;
void main(){
  vec3 lit = cityLight(vWP.xz) * exp(-max(vWP.y, 0.)/14.) * 1.3 + vec3(.06,.07,.1) + headLight(vWP, -normalize(vWP - uCarPos)) * .5;
  lit = mix(lit, vec3(.5,.52,.55), uDay*.7);
  float a = vA * (1. - vV) * .22;
  gl_FragColor = vec4(lit * a, 1.);
}`
      });
      this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.layers.set(LAYER_NOREFLECT); this.mesh.renderOrder = 5;

      // splashes: little crowns that pop on the ground around the camera
      const sn = 900, sg = new THREE.BufferGeometry(), sp = new Float32Array(sn * 4 * 3), sc = new Float32Array(sn * 4 * 2), sidx: number[] = [];
      for (let i = 0; i < sn; i++) { const s = [r.next(), r.next(), r.next()]; for (let k = 0; k < 4; k++) { sp.set(s, (i * 4 + k) * 3); sc.set([k === 0 || k === 3 ? -1 : 1, k < 2 ? -1 : 1], (i * 4 + k) * 2); } const b = i * 4; sidx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
      sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('aCorner', new THREE.BufferAttribute(sc, 2)); sg.setIndex(sidx);
      this.smat = new THREE.ShaderMaterial({
        uniforms: { ...G, uCam: this.mat.uniforms.uCam, uGround: { value: 0 } } as any,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: GLSL_UNIFORMS + GLSL_NOISE + `
uniform vec3 uCam; uniform float uGround; attribute vec2 aCorner; varying vec2 vC; varying float vL; varying vec3 vWP;
void main(){
  float rate = 1.6 + position.z;
  float cyc = floor(uTime*rate + position.x*10.);
  float life = fract(uTime*rate + position.x*10.);
  vec2 off = (hash22(position.xy*91.7 + cyc) - .5) * 36.;
  vec3 wp = vec3(uCam.x + off.x, uGround + .03, uCam.z + off.y);
  vec3 view = normalize(cameraPosition - wp);
  vec3 right = normalize(cross(vec3(0.,1.,0.), view)); 
  float s = .05 + life*.16;
  vec3 q = wp + right * aCorner.x * s + vec3(0., 1., 0.) * (aCorner.y*.5 + .5) * s * 1.4;
  vC = aCorner; vL = life * step(position.y, uRain); vWP = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.);
}`,
        fragmentShader: GLSL_UNIFORMS + GLSL_LIGHT + `
varying vec2 vC; varying float vL; varying vec3 vWP;
void main(){
  float r = length(vC*vec2(1., .8)); float ring = smoothstep(.25, .0, abs(r - .7)) * step(vC.y, .6);
  float a = ring * (1. - vL) * .5 * step(.001, vL);
  vec3 c = (cityLight(vWP.xz)*1.2 + vec3(.12,.13,.16)) * a;
  gl_FragColor = vec4(c, 1.);
}`
      });
      this.splash = new THREE.Mesh(sg, this.smat); this.splash.frustumCulled = false; this.splash.layers.set(LAYER_NOREFLECT);
    }
    setCount(f: number): void { (this.mesh.geometry as THREE.BufferGeometry).setDrawRange(0, Math.floor(this.max * clamp(f, 0.05, 1)) * 6); }
    update(cam: THREE.Vector3, vel: THREE.Vector3, ground: number): void {
      (this.mat.uniforms.uCam.value as THREE.Vector3).copy(cam);
      (this.mat.uniforms.uVel.value as THREE.Vector3).lerp(vel, 0.1);
      this.smat.uniforms.uGround.value = ground;
      const on = G.uRain.value > 0.001;
      this.mesh.visible = on; this.splash.visible = on;
    }
  }
}
