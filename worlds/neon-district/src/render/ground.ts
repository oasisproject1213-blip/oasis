/* Wet streets. Lane markings, crossings and stop lines are computed from the road grid
   in the shader; reflections come from a quarter-res planar mirror render, smeared
   vertically like real wet asphalt, with rain ripples and puddles. */
namespace ND {
  export const enum GroundMode { Road = 0, Sidewalk = 1, Deck = 2, Plaza = 3 }

  export function groundMaterial(mode: GroundMode, L: Layout): THREE.ShaderMaterial {
    const gx = new Array(8).fill(1e5), gz = new Array(8).fill(1e5), wx = new Array(8).fill(0), wz = new Array(8).fill(0);
    L.roadsX.forEach((r, i) => { gx[i] = r.pos; wx[i] = r.width; });
    L.roadsZ.forEach((r, i) => { gz[i] = r.pos; wz[i] = r.width; });
    const m = new THREE.ShaderMaterial({
      uniforms: { ...G, uMode: { value: mode }, uGX: { value: gx }, uGZ: { value: gz }, uWX: { value: wx }, uWZ: { value: wz }, uRes: { value: new THREE.Vector2(1, 1) } } as any,
      vertexShader: `
varying vec3 vWP; varying vec3 vN; varying vec2 vUv;
void main(){ vec4 wp = modelMatrix*vec4(position,1.); vWP = wp.xyz; vN = normalize(mat3(modelMatrix)*normal); vUv = uv; gl_Position = projectionMatrix*viewMatrix*wp; }`,
      fragmentShader: GLSL_UNIFORMS + GLSL_NOISE + GLSL_LIGHT + `
uniform float uMode; uniform float uGX[8]; uniform float uGZ[8]; uniform float uWX[8]; uniform float uWZ[8];
uniform sampler2D uRefl; uniform mat4 uReflMat;
varying vec3 vWP; varying vec3 vN; varying vec2 vUv;
// rain ripples: returns a small normal perturbation
vec2 ripples(vec2 p, float t){
  vec2 acc = vec2(0.);
  for(int l=0; l<2; l++){
    vec2 q = p*(l==0 ? 3.1 : 4.7) + float(l)*7.3;
    vec2 c = floor(q), f = fract(q) - .5;
    vec2 o = hash22(c) - .5;
    float ph = hash21(c + 3.1);
    float tt = fract(t*(.9 + ph*.6) + ph);
    vec2 d = f - o*.6; float r = length(d);
    float ring = sin((r - tt*.45)*70.) * smoothstep(.06, .0, abs(r - tt*.45)) * (1. - tt) * (1. - tt);
    acc += d/(r+1e-3) * ring * .3;
  }
  return acc;
}
void main(){
  vec3 n = normalize(vN);
  vec2 p = vWP.xz;
  vec3 V = normalize(cameraPosition - vWP);
  float dist = length(cameraPosition - vWP);
  // nearest road lines
  float dx = 1e5, wxx = 0., dz = 1e5, wzz = 0.;
  for (int i=0;i<8;i++){ float d = p.x - uGX[i]; if (abs(d) < abs(dx)) { dx = d; wxx = uWX[i]; } }
  for (int i=0;i<8;i++){ float d = p.y - uGZ[i]; if (abs(d) < abs(dz)) { dz = d; wzz = uWZ[i]; } }
  bool onX = abs(dx) < wxx*.5, onZ = abs(dz) < wzz*.5;
  vec3 deckLamp = vec3(0.);
  float rough = .55, mark = 0.; vec3 alb = vec3(.035,.036,.042); vec3 markC = vec3(.85);
  float noiseA = fbm(p*.35);
  float puddle = smoothstep(.56, .64, fbm(p*.045 + 3.)) * uWet;
  if (uMode < .5) {
    alb *= .7 + .6*noiseA;
    alb = mix(alb, vec3(.05,.05,.055), smoothstep(.6,.7, vnoise(p*.08))*.6); // patched asphalt
    float lat = 0., along = 0., edge = 1e5, w = 0.;
    if (onX && !onZ) { lat = dx; w = wxx; edge = abs(dz) - wzz*.5; along = p.y; }
    else if (onZ && !onX) { lat = dz; w = wzz; edge = abs(dx) - wxx*.5; along = p.x; }
    if ((onX && !onZ) || (onZ && !onX)) {
      float a = abs(lat); bool blvd = w > 25.;
      float aa = fwidth(a)*1.2 + .01;
      if (edge > .6 && edge < 4.8) {
        // zebra crossing
        mark = step(.5, fract(lat/1.3)) * step(a, w*.5 - .6) * step(.9, edge);
      } else if (edge > 5.2 && edge < 5.75) {
        mark = step(blvd ? 8.2 : 1., a) * step(a, w*.5 - .6);
      } else if (edge >= 5.75) {
        float dash = step(.45, fract(along/9.));
        if (!blvd) {
          mark += smoothstep(aa, 0., abs(a - .75) - .07) + smoothstep(aa, 0., abs(a - 1.05) - .07); markC = vec3(1.,.72,.2);
          float lane = smoothstep(aa, 0., abs(a - 4.5) - .08) * dash;
          float edgeL = smoothstep(aa, 0., abs(a - 8.1) - .09);
          if (lane + edgeL > mark) { markC = vec3(.85); }
          mark = max(mark, max(lane, edgeL));
        } else {
          float yl = smoothstep(aa, 0., abs(a - 8.1) - .1);
          float lane = smoothstep(aa, 0., abs(a - 11.5) - .08) * dash;
          float edgeL = smoothstep(aa, 0., abs(a - 15.1) - .09);
          if (a < 8.) { alb *= 1.25; mark = .25*step(.5, fract((lat + along)*.18)); markC = vec3(1.,.72,.2); } // hatched median
          else { mark = max(yl, max(lane, edgeL)); markC = yl > .5 ? vec3(1.,.72,.2) : vec3(.85); }
        }
      }
    }
    mark *= .82 + .18*vnoise(p*3.);
    alb = mix(alb, markC*.55, mark);
    rough = mix(.5, .3, mark);
  } else if (uMode < 1.5 || uMode > 2.5) {
    // paving
    float ts = uMode > 2.5 ? 2.4 : 1.2;
    vec2 tq = p / ts; vec2 tf = fract(tq + vec2(step(1., mod(floor(tq.y), 2.))*.5, 0.)); vec2 tc = floor(tq);
    float joint = smoothstep(.0, .05, tf.x)*smoothstep(.0,.05,1.-tf.x)*smoothstep(.0,.05,tf.y)*smoothstep(.0,.05,1.-tf.y);
    alb = vec3(.07,.068,.075) * (.75 + .5*hash21(tc)) * mix(.45, 1., joint);
    if (n.y < .5) alb = vec3(.09,.09,.1); // kerb faces
    rough = .65; puddle *= .55;
    if (uMode > 2.5) {
      // plaza: inlaid light lines
      vec2 g = abs(fract(p/12.) - .5);
      float ln = smoothstep(.012, .0, min(g.x, g.y) - .004);
      alb += vec3(.05,.7,1.) * ln * 2.2 * uNeon * (.6 + .4*sin(uTime*1.5 + (p.x+p.y)*.05));
    }
  } else {
    // elevated deck: concrete with lane dashes
    alb = vec3(.05,.05,.055)*(.8+.4*noiseA);
    float a = abs(vUv.x);
    float dash = step(.5, fract(vUv.y/10.));
    mark = smoothstep(.12, .05, abs(a - 3.5)) * dash + smoothstep(.12,.05, abs(a - .12)) + smoothstep(.12,.05, abs(a - 6.6));
    alb = mix(alb, vec3(.8,.75,.6)*.5, clamp(mark,0.,1.));
    rough = .5;
    float lp = mod(vUv.y, 42.) - 21.;
    deckLamp = vec3(1.,.6,.28) * exp(-lp*lp/40.) * exp(-pow(abs(vUv.x) - 5.5, 2.)/30.) * 1.2;
  }
  // rain ripples near the camera
  vec2 rp = vec2(0.);
  if (uRain > .01 && dist < 30.) rp = ripples(p, uTime) * uRain * (1. - dist/30.);
  vec3 nn = normalize(n + vec3(rp.x, 0., rp.y)*.35*(.3 + puddle));
  float ndv = max(dot(nn, V), 0.);
  // lighting
  vec3 amb = mix(vec3(.04,.04,.07), vec3(.6,.62,.68), uDay);
  vec3 sun = mix(vec3(.12,.14,.24)*max(uMoonDir.y,0.), vec3(1.5,1.4,1.2)*max(uSunDir.y,0.), uDay);
  vec3 cl = (uMode > 1.5 && uMode < 2.5 && vWP.y > .5 ? cityLight(p)*.25 + deckLamp : cityLight(p)) * (1. - uDay*.7);
  vec3 col = alb * (amb + sun + cl*1.6 + headLight(vWP, n) + underGlow(vWP));
  // reflections
  float wet = uWet;
  float r2 = mix(rough, .04, puddle);
  vec4 pr = uReflMat * vec4(vWP, 1.);
  vec2 ruv = pr.xy / pr.w + rp*.012 + (vec2(vnoise(p*2.), vnoise(p*2.+7.)) - .5) * .012 * r2;
  vec3 refl = vec3(0.); float wsum = 0.;
  for (int k=-3; k<=3; k++){
    float o = float(k);
    float wk = exp(-o*o*.18);
    refl += texture2D(uRefl, ruv + vec2(o*.0012*r2, o*.016*r2*r2 + abs(o)*.004*r2)).rgb * wk; wsum += wk;
  }
  refl /= wsum;
  if (uReflOn < .5 || (uMode > 1.5 && uMode < 2.5)) refl = mix(uHorizon, uSkyTop, .5)*.6 + cl*.15;
  float F = .02 + .98*pow(1. - ndv, 5.);
  float rk = wet * mix(.12 + .5*F, .8, puddle) * mix(1., .6, uDay);
  if (uMode > .5 && uMode < 1.5) rk *= .55;
  col = mix(col, col*.35, puddle*wet*.6) + refl * rk;
  // specular sparkle of street light on ripples
  col += cl * pow(max(dot(reflect(-V, nn), vec3(0.,1.,0.)), 0.), 40.) * .15 * wet;
  col = applyFog(col, vWP, cameraPosition);
  gl_FragColor = vec4(col, 1.);
}`
    });
    m.extensions.derivatives = true;
    return m;
  }
}
