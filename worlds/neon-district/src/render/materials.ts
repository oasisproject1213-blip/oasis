/* City materials. Facades draw their windows procedurally (no per-window geometry):
   window grid, random occupancy, slow blinking, TV flicker, storefronts, neon bands,
   glass reflections and distance anti-aliasing all happen in the fragment shader. */
namespace ND {
  const HSV = `
vec3 hsv(float h, float s, float v){ vec3 k = clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); return v*mix(vec3(1.),k,s); }
vec3 neonPal(float h){ // cyan, magenta, purple, orange, pink, cool white
  float i = floor(mod(h*6., 6.));
  if(i<.5) return vec3(.05,.85,1.); if(i<1.5) return vec3(1.,.08,.72); if(i<2.5) return vec3(.55,.18,1.);
  if(i<3.5) return vec3(1.,.42,.06); if(i<4.5) return vec3(1.,.22,.42); return vec3(.75,.9,1.); }
`;
  export const GLSL_PAL = HSV;

  export function facadeMaterial(): THREE.ShaderMaterial {
    const m = new THREE.ShaderMaterial({
      uniforms: { ...G } as any,
      vertexShader: `
attribute vec4 aI; attribute vec4 aI2;
varying vec3 vWP; varying vec3 vN; varying vec2 vUv; varying vec4 vI; varying vec4 vI2;
void main(){ vec4 wp = modelMatrix*vec4(position,1.); vWP = wp.xyz; vN = normalize(mat3(modelMatrix)*normal); vUv = uv; vI = aI; vI2 = aI2;
  gl_Position = projectionMatrix*viewMatrix*wp; }`,
      fragmentShader: GLSL_UNIFORMS + GLSL_NOISE + GLSL_LIGHT + HSV + `
varying vec3 vWP; varying vec3 vN; varying vec2 vUv; varying vec4 vI; varying vec4 vI2;
// fake 3D rooms behind each window (interior mapping): ray-box against a room box
vec3 room(vec2 f, vec3 d, vec3 tint, float h, float aspect){
  vec3 p = vec3(f, 0.);
  float D = .7 + h*.7;
  d.x /= aspect;
  vec3 s = step(0., d);
  float tx = (s.x - p.x) / d.x, ty = (s.y - p.y) / d.y, tz = D / max(d.z, 1e-3);
  float t = min(min(tx, ty), tz);
  vec3 q = p + d*t;
  vec3 c;
  float dep = q.z / D;
  if (t == tz) {                       // back wall, with a desk / sofa silhouette and a picture
    c = tint * (.7 + .25*q.y);
    float furn = step(q.y, .26 + .12*step(.5, h)) * step(.15 + .3*h, q.x) * step(q.x, .65 + .3*h);
    c *= 1. - .75*furn;
    float art = step(.55, q.y) * step(q.y, .78) * step(.6 - .4*h, q.x) * step(q.x, .82 - .4*h) * step(.4, fract(h*13.));
    c = mix(c, tint.zxy*.8, art*.6);
  } else if (t == ty) {
    c = s.y > .5 ? tint * (1.05 - .45*dep) : tint * .18 * (1. - .5*dep);   // lit ceiling / dark floor
  } else c = tint * (.42 - .18*dep);  // side walls
  return c;
}
// what a glass facade mirrors: sky above a jagged skyline with its own lit windows, wet street below
vec3 reflEnv(vec3 R, float seed, vec3 cl){
  vec3 sky = mix(uHorizon*1.2, uSkyTop*2., smoothstep(-.05, .55, R.y));
  float az = atan(R.x, R.z);
  float sk = .03 + .2*vnoise(vec2(az*4. + seed, 1.)) + .14*step(.62, vnoise(vec2(az*15. + seed*.3, 3.)));
  vec3 c = sky;
  if (R.y < sk) {
    vec2 wc = floor(vec2(az*110., R.y*80.));
    float lit = step(.8, hash21(wc + seed)) * step(.25, fract(R.y*80.)) * step(.3, fract(az*110.));
    c = vec3(.01,.012,.018) + uHorizon*.12*(1. - R.y/max(sk, .01)) + mix(vec3(1.,.72,.45), vec3(.55,.8,1.), hash21(wc + 3.)) * lit * .45 * (1. - uDay*.8);
    c = mix(c, sky*.8, uDay*.5);
  }
  if (R.y < 0.) c = mix(c, cl*.5 + vec3(.008,.009,.014), smoothstep(0., -.2, R.y));
  return c;
}
vec3 winTint(float h){
  if(h<.42) return vec3(1.,.66,.34);      // warm tungsten
  if(h<.70) return vec3(.82,.9,1.);       // cool office
  if(h<.80) return vec3(1.,.82,.55);
  if(h<.88) return vec3(.3,.85,1.);       // cyan screens
  if(h<.94) return vec3(1.,.3,.75);       // magenta mood light
  return vec3(.6,.4,1.);
}
void main(){
  vec3 n = normalize(vN);
  float seed = floor(vI.x + .5), style = floor(vI.y + .5), fh = vI.z, ww = vI.w;
  float hue = vI2.x, litR = vI2.y, band = vI2.z, flag = vI2.w;
  vec3 V = normalize(cameraPosition - vWP);
  float night = 1. - uDay;
  // ---- wall albedo by style
  vec3 wall = style < .5 ? vec3(.045,.055,.075) : style < 1.5 ? vec3(.11,.11,.125) : style < 2.5 ? vec3(.13,.105,.1) : style < 3.5 ? vec3(.1,.092,.085) : style < 4.5 ? vec3(.05,.052,.068) : vec3(.12,.1,.105);
  wall *= .75 + .5*hash11(seed*7.31);
  // per-building cladding colour so blocks do not all read the same
  float pk = hash11(seed*3.71);
  vec3 clad = pk < .2 ? vec3(1.25,1.05,.85) : pk < .35 ? vec3(1.3,.82,.65) : pk < .5 ? vec3(.8,.95,1.05) : pk < .62 ? vec3(1.45,1.42,1.38) : pk < .7 ? vec3(.75,1.,.95) : vec3(1.);
  wall *= style < .5 ? mix(vec3(1.), clad, .4) : clad;
  float grime = vnoise(vec2(vUv.x*.6 + seed*13., vWP.y*.05)); wall *= .7 + .45*grime;
  // ---- lighting: moon/sun + sky ambient + neon city glow from the street + car headlights
  vec3 amb = mix(vec3(.05,.05,.09), vec3(.55,.58,.66), uDay);
  vec3 sunC = mix(vec3(.18,.2,.34)*max(dot(n,uMoonDir),0.), vec3(1.6,1.45,1.2)*max(dot(n,uSunDir),0.), uDay);
  vec3 cl = cityLight(vWP.xz + n.xz*3.) * exp(-max(vWP.y-1.,0.)/15.) * (1. - uDay*.75);
  vec3 lightIn = amb + sunC + cl*1.4 + headLight(vWP, n) + underGlow(vWP);
  vec3 col = wall * lightIn;
  float fr = pow(1. - max(dot(n, V), 0.), 5.);
  vec3 R = reflect(-V, n);
  vec3 skyR = reflEnv(R, seed, cl) + cl*.2;
  if (flag > 1.5) {
    // roof: tar + gravel, faint city glow from above
    float g = vnoise(vWP.xz*.8)*.5 + .5;
    col = vec3(.05,.05,.06) * g * (amb*1.4 + sunC) + uHorizon*.04*night;
  } else if (flag > .5) {
    // trim: dark anodised metal with a sheen
    col = vec3(.035,.04,.05) * lightIn * 1.2 + skyR * (.08 + .6*fr) + cl*.05;
  } else {
    vec2 g = vec2(vUv.x / ww, vWP.y / fh);
    vec2 cell = floor(g), f = fract(g);
    vec2 aa = fwidth(g) * 1.3 + 1e-4;
    vec2 mar = style < .5 ? vec2(.04,.06) : style < 1.5 ? vec2(.16,.22) : style < 2.5 ? vec2(.2,.28) : style < 3.5 ? vec2(.08,.5) : style < 4.5 ? vec2(.1,.18) : vec2(.18,.26);
    float wm = smoothstep(mar.x-aa.x, mar.x+aa.x, f.x) * smoothstep(mar.x-aa.x, mar.x+aa.x, 1.-f.x)
             * smoothstep(mar.y-aa.y, mar.y+aa.y, f.y) * smoothstep(mar.y*.45-aa.y, mar.y*.45+aa.y, 1.-f.y);
    float h = hash31(vec3(cell, seed));
    float hf = hash21(vec2(cell.y, seed*3.1));
    // offices light whole floors; homes light single windows
    float occ = style < 1.5 || style > 3.5 && style < 4.5 ? mix(h, hf, .65) : h;
    float on = step(1. - litR, occ);
    float bs = hash31(vec3(cell + 3.7, seed));
    if (bs > .96) on = step(.45, fract(uTime*(.03 + bs*.05) + h*7.));
    on *= mix(1., .12, uDay);
    vec3 tint = winTint(hash31(vec3(cell*1.7, seed+2.)));
    float inten = .4 + .7*hash31(vec3(cell, seed+9.));
    if (bs < .03) inten *= .6 + .4*sin(uTime*(9. + bs*200.) + h*40.)*sin(uTime*3.1 + h*10.); // TV flicker
    float curtain = step(.72, hash31(vec3(cell, seed+5.)));
    vec3 Tg = normalize(vec3(n.z, 0., -n.x));
    vec3 vd = -V; vec3 dT = vec3(dot(vd, Tg), dot(vd, vec3(0.,1.,0.)), dot(vd, -n));
    vec2 wf = clamp(vec2((f.x - mar.x)/(1. - 2.*mar.x), (f.y - mar.y)/(1. - 1.45*mar.y)), 0., 1.);
    vec3 interior = room(wf, dT, tint, hash31(vec3(cell, seed+11.)), ww*(1.-2.*mar.x) / (fh*(1.-1.45*mar.y))) * inten;
    interior *= mix(1., .35 + .3*smoothstep(.35, .8, wf.y), curtain);
    vec3 glass = mix(vec3(.008,.01,.016), skyR, .18 + .8*fr);
    vec3 win = mix(glass, interior * 1.2, on);
    // far away: fade the grid to its average to avoid shimmering
    float lod = smoothstep(.28, .8, max(aa.x, aa.y));
    float cover = (1. - 2.*mar.x) * (1. - 1.45*mar.y);
    vec3 avg = mix(glass, vec3(1.,.8,.55)*.75, litR * mix(1., .12, uDay));
    win = mix(win, avg, lod); wm = mix(wm, cover, lod);
    col = mix(col, win, wm);
    // floor slabs / panel joints
    col *= 1. - .3*(1.-lod)*smoothstep(.985, 1., f.y);
    // glass curtain walls carry the sky across the mullions too
    if (style < .5) col += skyR * fr * .35;
    // neon floor bands
    if (band > .5) {
      float fb = mod(cell.y, band);
      float bm = step(fb, .5) * smoothstep(.0, .02+aa.y, f.y) * (1. - smoothstep(.07, .09+aa.y, f.y));
      float chase = .65 + .35*sin(vUv.x*.25 - uTime*2. + seed);
      col += neonPal(hue) * bm * chase * 3.2 * uNeon * mix(1., .35, uDay);
    }
    // street-level storefronts
    if ((style > 4.5 || (style > 1.5 && style < 2.5 && hash11(seed) > .4) || (style > .5 && style < 1.5 && hash11(seed+1.) > .6)) && vWP.y < 4.6 && vWP.y > .05) {
      float sw = 6.5, sc = floor(vUv.x / sw), sx = fract(vUv.x / sw);
      float sh = hash21(vec2(sc, seed));
      vec3 shopC = sh < .5 ? neonPal(hash11(sc+seed)) : vec3(1.,.82,.6);
      float frame = smoothstep(.04, .06, sx) * smoothstep(.04, .06, 1.-sx) * step(.25, vWP.y) * step(vWP.y, 3.7);
      float shutter = step(.78, sh);
      vec3 inside = shopC * (1.4 + .6*vnoise(vec2(vUv.x*2., vWP.y*3.))) * (.6 + .4*smoothstep(.2, 3.6, vWP.y));
      vec3 sf = shutter > .5 ? vec3(.06,.06,.07)*(.7+.3*step(.5,fract(vWP.y*6.)))*lightIn : mix(glass, inside*mix(1.,.25,uDay), .9);
      col = mix(col*.6, sf, frame);
      // the sign band above each shop
      float sb = step(3.75, vWP.y) * step(vWP.y, 4.45) * smoothstep(.06,.1,sx) * smoothstep(.06,.1,1.-sx);
      col += shopC * sb * (.6 + .4*step(.3, fract(sx*3. + uTime*.2*sh))) * 2.2 * uNeon * mix(1., .3, uDay);
    }
  }
  col = applyFog(col, vWP, cameraPosition);
  gl_FragColor = vec4(col, 1.);
}`
    });
    m.extensions.derivatives = true;
    return m;
  }

  /** emissive neon tubes / strips with chase + flicker per strip */
  export function neonMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { ...G } as any,
      vertexShader: `
attribute vec3 aCol; attribute vec2 aP;
varying vec3 vC; varying vec2 vP; varying vec3 vWP; varying vec2 vUv;
void main(){ vec4 wp = modelMatrix*vec4(position,1.); vWP = wp.xyz; vC = aCol; vP = aP; vUv = uv; gl_Position = projectionMatrix*viewMatrix*wp; }`,
      fragmentShader: GLSL_UNIFORMS + GLSL_NOISE + GLSL_LIGHT + `
varying vec3 vC; varying vec2 vP; varying vec3 vWP; varying vec2 vUv;
void main(){
  float ph = vP.x, mode = vP.y, k = 1.;
  if (mode > .5 && mode < 1.5) k = .55 + .45*sin(vWP.y*.35 - uTime*3. + ph*10.);           // chase up the tower
  else if (mode > 1.5 && mode < 2.5) k = step(.08, fract(uTime*.37 + ph)) * (step(.03, hash11(floor(uTime*14.) + ph*100.)) * .7 + .3); // faulty tube
  else if (mode > 2.5) k = .5 + .5*sin(uTime*1.3 + ph*6.28);                                 // breathing
  vec3 c = vC * k * 3.4 * uNeon * mix(1., .4, uDay);
  gl_FragColor = vec4(applyFog(c, vWP, cameraPosition), 1.);
}`
    });
  }

  /** blinking aircraft-warning lights and other point lamps (instanced) */
  export function blinkMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { ...G } as any,
      vertexShader: `
attribute vec3 aCol; attribute float aPh;
varying vec3 vC; varying float vPh; varying vec3 vWP;
void main(){ vec4 wp = modelMatrix * instanceMatrix * vec4(position,1.); vWP = wp.xyz; vC = aCol; vPh = aPh; gl_Position = projectionMatrix*viewMatrix*wp; }`,
      fragmentShader: GLSL_UNIFORMS + GLSL_LIGHT + `
varying vec3 vC; varying float vPh; varying vec3 vWP;
void main(){
  float b = vPh < 0. ? 1. : smoothstep(.0, .05, fract(uTime*.6 + vPh)) * (1. - smoothstep(.12, .3, fract(uTime*.6 + vPh)));
  gl_FragColor = vec4(applyFog(vC * (.15 + b*5.), vWP, cameraPosition), 1.);
}`
    });
  }
}
