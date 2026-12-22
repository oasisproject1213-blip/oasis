/* Shared GLSL: one uniform block (by reference) for every custom material, so a
   dashboard slider or the day/night blend updates the whole city at once. */
namespace ND {
  export type U<T> = { value: T };
  export interface Globals {
    uTime: U<number>; uDay: U<number>; uNeon: U<number>; uFog: U<number>; uWet: U<number>; uRain: U<number>;
    uFogCol: U<THREE.Color>; uHorizon: U<THREE.Color>; uSkyTop: U<THREE.Color>;
    uLightMap: U<THREE.Texture | null>; uLMRect: U<THREE.Vector4>;
    uMoonDir: U<THREE.Vector3>; uSunDir: U<THREE.Vector3>;
    uCarPos: U<THREE.Vector3>; uCarFwd: U<THREE.Vector3>; uHeadOn: U<number>;
    uGlowCol: U<THREE.Color>; uGlow: U<number>;
    uRefl: U<THREE.Texture | null>; uReflMat: U<THREE.Matrix4>; uReflOn: U<number>;
  }
  export const G: Globals = {
    uTime: { value: 0 }, uDay: { value: 0 }, uNeon: { value: 1 }, uFog: { value: 0.0042 }, uWet: { value: 1 }, uRain: { value: 1 },
    uFogCol: { value: new THREE.Color(0.035, 0.04, 0.07) }, uHorizon: { value: new THREE.Color(0.2, 0.1, 0.15) }, uSkyTop: { value: new THREE.Color(0.012, 0.014, 0.04) },
    uLightMap: { value: null }, uLMRect: { value: new THREE.Vector4(-500, -500, 1000, 1000) },
    uMoonDir: { value: new THREE.Vector3(-0.4, 0.55, -0.73).normalize() }, uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.3).normalize() },
    uCarPos: { value: new THREE.Vector3(0, -100, 0) }, uCarFwd: { value: new THREE.Vector3(0, 0, 1) }, uHeadOn: { value: 1 },
    uGlowCol: { value: new THREE.Color(0, 1, 1) }, uGlow: { value: 1 },
    uRefl: { value: null }, uReflMat: { value: new THREE.Matrix4() }, uReflOn: { value: 1 }
  };

  export const GLSL_UNIFORMS = `
uniform float uTime, uDay, uNeon, uFog, uWet, uRain, uHeadOn, uGlow, uReflOn;
uniform vec3 uFogCol, uHorizon, uSkyTop, uMoonDir, uSunDir, uCarPos, uCarFwd, uGlowCol;
uniform sampler2D uLightMap; uniform vec4 uLMRect;
`;
  export const GLSL_NOISE = `
float hash11(float p){ p = fract(p*.1031); p *= p+33.33; p *= p+p; return fract(p); }
float hash21(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float hash31(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); p3 += dot(p3, p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),u.x), mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p*=2.03; a*=.5; } return s; }
`;
  /** city lightmap: neon / lamps / storefronts splatted top-down at generation time */
  export const GLSL_LIGHT = `
vec3 cityLight(vec2 xz){ vec2 uv = (xz - uLMRect.xy)/uLMRect.zw; return texture2D(uLightMap, uv).rgb * 2.2; }
vec3 headLight(vec3 p, vec3 n){
  vec3 d = p - (uCarPos + uCarFwd*1.9 + vec3(0.,.55,0.)); float L = length(d); d /= L;
  float cone = smoothstep(.80, .95, dot(d, uCarFwd));
  float fall = 1. / (1. + L*L*.012);
  return vec3(1.,.95,.86) * cone * fall * uHeadOn * 3.2 * max(dot(n, -d), 0.0);
}
vec3 underGlow(vec3 p){ vec2 d = p.xz - uCarPos.xz; float k = exp(-dot(d,d)*.45) * smoothstep(3.,0.,abs(p.y-uCarPos.y+.3)); return uGlowCol * k * uGlow * 1.6; }
vec3 applyFog(vec3 col, vec3 wp, vec3 cam){
  // analytic exponential height fog: dense in the street canyons, thin above the towers
  vec3 ray = wp - cam; float d = length(ray);
  const float H = 55.;
  float ya = max(cam.y, 0.), yb = max(wp.y, 0.);
  float od = abs(yb - ya) < .5 ? exp(-ya/H) : H*(exp(-ya/H) - exp(-yb/H))/(yb - ya);
  float x = uFog*d*od*1.15;
  float f = 1. - exp(-(x*x*.9 + x*.22));
  vec3 dir = ray/max(d, 1e-3);
  vec3 fc = mix(mix(uHorizon*.55, uHorizon, uDay), uFogCol, smoothstep(-.05, .35, dir.y));
  // the haze glows with the neon and lamps below it (cheap in-scattering from the light map)
  vec2 mid = (cam.xz + wp.xz)*.5;
  vec2 luv = (mid - uLMRect.xy)/uLMRect.zw;
  fc += texture2D(uLightMap, luv).rgb * .38 * (1. - uDay) * exp(-max(min(ya, yb) - 2., 0.)/40.);
  return mix(col, fc, clamp(f, 0., 1.));
}
`;
  export const GLSL_TONEMAP = `
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
`;
}
