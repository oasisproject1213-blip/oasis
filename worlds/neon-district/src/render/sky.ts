/* Procedural sky: light-polluted night with city-lit cloud deck, moon and halo,
   searchlight beams; blends to an overcast hazy day. */
namespace ND {
  export class Sky {
    readonly mesh: THREE.Mesh;
    readonly beams: THREE.Mesh;
    private beamData: { x: number; y: number; z: number; ph: number; sp: number }[] = [];
    constructor() {
      const g = new THREE.SphereGeometry(4000, 48, 24);
      const m = new THREE.ShaderMaterial({
        uniforms: { ...G } as any, side: THREE.BackSide, depthWrite: false, fog: false,
        vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position = p.xyww; }`,
        fragmentShader: GLSL_UNIFORMS + GLSL_NOISE + `
varying vec3 vD;
void main(){
  vec3 d = normalize(vD);
  float h = d.y;
  // night: deep navy overhead, magenta/orange light pollution on the horizon
  vec3 night = mix(uHorizon*1.25, uSkyTop, smoothstep(-.02, .45, h));
  night += vec3(.55,.2,.07) * exp(-max(h,0.)*14.) * .5 + vec3(.05,.12,.2) * exp(-max(h,0.)*5.) * .35;
  // cloud deck lit from below by the city
  vec2 cp = d.xz / max(h, .04) * .9 + vec2(uTime*.006, uTime*.002);
  float c = fbm(cp*.6) ; c = smoothstep(.38, .85, c + fbm(cp*2.1 + 4.)*.25);
  vec3 cloudN = mix(vec3(.05,.045,.08), mix(vec3(.36,.16,.22), vec3(.42,.22,.12), vnoise(cp*.3)), smoothstep(.5, .0, h)) * 1.15;
  night = mix(night, cloudN, c * smoothstep(.0, .12, h) * .85);
  // stars peeking through gaps
  vec3 sd = d*300.; float st = step(.9985, hash31(floor(sd))) * (1. - c) * smoothstep(.15, .5, h);
  night += st * .9;
  // moon + halo
  float md = max(dot(d, uMoonDir), 0.);
  night += vec3(.9,.92,1.) * smoothstep(.9994, .9997, md) * 4.;
  night += vec3(.35,.38,.6) * pow(md, 90.) * (.35 + .65*(1.-c));
  // day: hazy overcast smog
  vec3 day = mix(uHorizon*1.1, uSkyTop, smoothstep(0., .6, h));
  day = mix(day, vec3(.86,.87,.9), c*.75*smoothstep(0., .15, h));
  day += vec3(1.,.9,.7) * pow(max(dot(d, uSunDir), 0.), 40.) * .8;
  vec3 col = mix(night, day, uDay);
  col = mix(col, mix(uHorizon, vec3(.6,.6,.64), uDay), smoothstep(.06, -.04, h));
  gl_FragColor = vec4(col, 1.);
}`
      });
      this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
      // searchlights: long additive cones that sweep the clouds
      const bg = new THREE.CylinderGeometry(0.4, 14, 420, 16, 1, true); bg.translate(0, 210, 0);
      const bm = new THREE.ShaderMaterial({
        uniforms: { ...G } as any, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: `varying float vY; varying vec3 vN; varying vec3 vWP; void main(){ vY = position.y/420.; vec4 wp = modelMatrix*instanceMatrix*vec4(position,1.); vWP = wp.xyz; vN = normalize(mat3(modelMatrix*instanceMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*wp; }`,
        fragmentShader: GLSL_UNIFORMS + `varying float vY; varying vec3 vN; varying vec3 vWP;
void main(){ vec3 V = normalize(cameraPosition - vWP); float f = pow(abs(dot(normalize(vN), V)), 1.6);
  float a = f * (1. - vY) * (1. - vY) * .09 * (1. - uDay);
  gl_FragColor = vec4(vec3(.75,.85,1.)*a, 1.); }`
      });
      this.beams = new THREE.InstancedMesh(bg, bm, 6); this.beams.frustumCulled = false;
      this.beams.layers.set(LAYER_NOREFLECT);
    }
    placeBeams(list: { x: number; y: number; z: number }[]): void {
      this.beamData = list.slice(0, 6).map((p, i) => ({ ...p, ph: i * 1.7, sp: 0.12 + (i % 3) * 0.05 }));
      (this.beams as THREE.InstancedMesh).count = this.beamData.length;
    }
    update(t: number, cam: THREE.Camera): void {
      this.mesh.position.copy(cam.position);
      const im = this.beams as THREE.InstancedMesh;
      this.beamData.forEach((b, i) => {
        const yaw = t * b.sp + b.ph, tilt = 0.35 + 0.18 * Math.sin(t * 0.21 + b.ph);
        E1.set(Math.cos(yaw) * tilt, 0, Math.sin(yaw) * tilt);
        Q1.setFromEuler(E1);
        M1.compose(V1.set(b.x, b.y, b.z), Q1, V2.set(1, 1, 1));
        im.setMatrixAt(i, M1);
      });
      im.instanceMatrix.needsUpdate = true;
    }
    dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
  }
}
