/* =====================================================================================
   THE LAND OF THE GODS · core. Shared helpers for every other lg/*.js file.
   Characters and the cinematic use procedural surfaces; the built world uses the scanned ones (scan.js).

   LG.Builder   merge many parts into one draw call, each part with its own colour, glow,
                metalness, roughness and surface kind (sandstone, gold, silk, skin ...)
   LG.mat       the MeshStandardMaterial that reads those per-vertex values and shades the
                surface kinds (carved friezes, hammered gold, zari silk, bark, rock, scales ...)
   LG.surface   the same surface shading on a plain single-colour material (characters)
   LG.lathe / LG.tower / LG.tube   profile, temple-tower and swept geometry helpers
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG = window.LG || {};
  var K = OASIS.Kit;
  var V3 = THREE.Vector3;

  LG.S = { NONE: 0, SANDSTONE: 1, MARBLE: 2, GOLD: 3, SILK: 4, SKIN: 5, BARK: 6, ROCK: 7, PLASTER: 8, TERRACOTTA: 9, WOOD: 10, SCALES: 11, PLATE: 12, LEAF: 13, HAIR: 14, CARVED: 15, SLABS: 16, INLAY: 17, SMOOTH: 18, STREET: 19, EARTH: 20, TURF: 21 };

  LG.rng = K.rng; LG.noise = K.noise2; LG.fbm = K.fbm2;
  LG.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  LG.lerp = function (a, b, t) { return a + (b - a) * t; };
  LG.smooth = function (a, b, x) { var t = LG.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  LG.ease = function (t) { t = LG.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  LG.easeOut = function (t) { t = LG.clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); };
  LG.easeIn = function (t) { t = LG.clamp(t, 0, 1); return t * t * t; };
  LG.wrap = function (a) { return Math.atan2(Math.sin(a), Math.cos(a)); };
  LG.esc = OASIS.util.esc;

  /* ---------------------------------------------------------------- surface shading (GLSL) */
  var GLSL = [
    'float lh1(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }',
    'float ln2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(lh1(i),lh1(i+vec2(1.0,0.0)),f.x), mix(lh1(i+vec2(0.0,1.0)),lh1(i+vec2(1.0,1.0)),f.x), f.y); }',
    'float lfbm(vec2 p){ return ln2(p)*0.5 + ln2(p*2.03+7.1)*0.25 + ln2(p*4.07+3.3)*0.125 + ln2(p*8.13+1.7)*0.0625; }',
    // carved frieze bands: wy = world height, x = horizontal coordinate. returns height
    'float frieze(float x, float wy){',
    '  float band = floor(wy*1.6); float f = fract(wy*1.6); float k = lh1(vec2(band, 2.0));',
    '  float edge = smoothstep(0.0,0.06,f)*smoothstep(1.0,0.94,f);',
    '  float m;',
    '  if (k < 0.25) { float c = fract(x*2.2); m = smoothstep(0.5,0.42,abs(c-0.5))*smoothstep(0.1,0.3,f)*smoothstep(0.9,0.7,f); }',           // niches
    '  else if (k < 0.5) { float c = fract(x*3.0); float petal = 1.0 - length(vec2((c-0.5)*2.0, (f-0.15)*1.4)); m = smoothstep(0.0,0.25,petal); }', // lotus petals
    '  else if (k < 0.7) { m = 0.5 + 0.5*sin(x*14.0 + sin(f*6.28)*2.0); m *= edge; }',                                                         // rope / scroll
    '  else if (k < 0.85) { float c = fract(x*1.3); float d = abs(c-0.5)*2.0; m = smoothstep(0.9,0.6,max(d, abs(f-0.5)*2.0))*0.8 + ln2(vec2(x*9.0,wy*9.0))*0.3; }', // figure panels
    '  else { m = step(0.5, fract(x*6.0 + step(0.5,f)*0.5))*edge*0.6; }',                                                                     // chequer
    '  return m*edge;',
    '}',
    // returns (height 0..1, albedo multiplier, roughness multiplier)
    'vec3 lgSurf(vec2 uv, float id, float wy, float hx){',
    '  if (id < 1.5) { float n = lfbm(uv*3.0); float g = ln2(vec2(uv.x*0.6, wy*7.0)); float w = lfbm(uv*0.4+3.0);',   // sandstone (bedding lines)
    '    return vec3(n*0.4 + g*0.15, 0.78 + n*0.22 + g*0.1 - w*0.12, 1.0 + n*0.1); }',
    '  if (id < 2.5) { float v = lfbm(uv*1.5 + vec2(lfbm(uv*0.7)*3.0)); float vein = smoothstep(0.03, 0.0, abs(v-0.5)); float n = ln2(uv*20.0);',   // marble
    '    return vec3(n*0.05, 1.0 - vein*0.28 + n*0.03, 0.55 + vein*0.4); }',
    '  if (id < 3.5) { vec2 p = uv*7.0; float d = length(fract(p)-0.5); float rp = smoothstep(0.42,0.18,d)*0.6 + ln2(uv*40.0)*0.25; float scr = ln2(vec2(uv.x*80.0, uv.y*3.0));',   // hammered gold, repousse dots
    '    return vec3(rp, 0.82 + rp*0.22 + scr*0.06, 0.7 + scr*0.5 - rp*0.2); }',
    '  if (id < 4.5) { vec2 p = uv*60.0; float w = sin(p.x)*sin(p.y); float b = fract(uv.y*3.0); float zari = smoothstep(0.08,0.0,abs(b-0.12)) + smoothstep(0.05,0.0,abs(b-0.2));',   // silk weave + zari border
    '    float motif = smoothstep(0.35,0.2,length(fract(uv*vec2(4.0,6.0))-0.5))*0.5;',
    '    return vec3(0.5 + 0.2*w + zari*0.3, 0.86 + w*0.06 + zari*0.4 + motif*0.12, 0.85 - zari*0.5); }',
    '  if (id < 5.5) { float n = ln2(uv*90.0); float m = lfbm(uv*4.0);',   // skin
    '    return vec3(n*0.1, 0.96 + m*0.06, 0.95 + n*0.1); }',
    '  if (id < 6.5) { float g = ln2(vec2(uv.x*12.0, uv.y*0.8)); float r = lfbm(vec2(uv.x*5.0, uv.y*0.5)); float crack = smoothstep(0.62,0.7,ln2(vec2(uv.x*18.0, uv.y*1.8)));',   // bark
    '    return vec3(g*0.6 + r*0.4 - crack*0.5, 0.68 + g*0.3 + r*0.2 - crack*0.35, 1.0); }',
    '  if (id < 7.5) { float n = lfbm(uv*1.2); float c = lfbm(uv*5.0); float s = ln2(vec2(uv.x*0.8, wy*1.6)); float lich = smoothstep(0.66, 0.74, lfbm(uv*0.9+5.0));',   // natural rock
    '    return vec3(n*0.6 + c*0.3 + s*0.2, 0.7 + n*0.3 + c*0.16 - lich*0.08, 1.0); }',
    '  if (id < 8.5) { float n = lfbm(uv*2.0); float st = ln2(vec2(uv.x*1.5, wy*0.3)); float pat = smoothstep(0.48,0.5,abs(fract(uv.x*0.5)-0.5))*0.0;',   // lime plaster
    '    return vec3(n*0.25, 0.86 + n*0.16 - st*0.12, 1.0); }',
    '  if (id < 9.5) { vec2 b = vec2(uv.x*4.0, uv.y*6.0); b.x += mod(floor(b.y),2.0)*0.5; vec2 f = fract(b); float r = lh1(floor(b)); float e = smoothstep(0.0,0.08,f.x)*smoothstep(1.0,0.92,f.x)*smoothstep(0.0,0.1,f.y);',   // terracotta tiles / brick
    '    return vec3(e*0.7, (0.74 + r*0.34)*(0.6 + 0.4*e), 1.0); }',
    '  if (id < 10.5) { float g = ln2(vec2(uv.x*30.0, uv.y*1.2))*0.6 + ln2(vec2(uv.x*80.0, uv.y*3.0))*0.4; float k = lfbm(uv*1.6);',   // wood
    '    return vec3(g*0.5, 0.7 + g*0.32 + k*0.12, 0.95); }',
    '  if (id < 11.5) { vec2 p = uv*vec2(9.0, 12.0); p.x += mod(floor(p.y),2.0)*0.5; vec2 f = fract(p)-0.5; float d = length(f*vec2(1.0,1.4)); float sc = smoothstep(0.55,0.15,d);',   // scales
    '    return vec3(sc, 0.7 + sc*0.35, 0.6 - sc*0.3); }',
    '  if (id < 12.5) { float n = lfbm(uv*4.0); float sc = smoothstep(0.92,1.0,ln2(vec2(uv.x*30.0+uv.y*9.0, uv.y*2.0))); vec2 p = fract(uv*vec2(2.0,3.0)); float rim = smoothstep(0.06,0.0,min(min(p.x,1.0-p.x),min(p.y,1.0-p.y)));',   // armour plate with rivets
    '    float riv = smoothstep(0.08,0.03,length(fract(uv*vec2(8.0,3.0))-vec2(0.5,0.06)));',
    '    return vec3(n*0.4 + rim*0.4 + riv*0.6 - sc*0.2, 0.85 + n*0.12 + sc*0.2, 0.75 + n*0.3 - riv*0.3); }',
    '  if (id < 13.5) { float v = smoothstep(0.06,0.0,abs(fract(uv.x*3.0)-0.5)); float n = ln2(uv*30.0);',   // leaf veins
    '    return vec3(v*0.4 + n*0.1, 0.85 + n*0.2 - v*0.12, 1.0); }',
    '  if (id < 14.5) { float s = ln2(vec2(uv.x*120.0, uv.y*4.0)); float c = ln2(vec2(uv.x*14.0, uv.y*0.5));',   // hair strands
    '    return vec3(s*0.7 + c*0.3, 0.7 + s*0.4 + c*0.2, 0.75 + s*0.3); }',
    '  if (id > 15.5) { vec2 t = uv*1.4; vec2 c = floor(t); vec2 f = fract(t) - 0.5; float k = mod(c.x + c.y, 2.0); float n = lfbm(uv*2.0);',   // paved court: chequered slabs, grout, inlaid diamonds
    '    float grout = smoothstep(0.46, 0.5, max(abs(f.x), abs(f.y))); float dia = (1.0 - k)*smoothstep(0.24, 0.2, abs(f.x) + abs(f.y));',
    '    return vec3(n*0.25 + dia*0.15 - grout*0.5, (0.8 + k*0.14 + n*0.12 + lh1(c)*0.06)*(1.0 - grout*0.3)*(1.0 - dia*0.22), 0.85 + grout*0.15 - dia*0.25); }',
    '  { float n = lfbm(uv*3.0); float fr = frieze(hx, wy);',   // carved temple stone: sandstone + frieze bands
    '    return vec3(fr*0.85 + n*0.25, (0.74 + n*0.2)*(0.82 + fr*0.22), 1.0 + n*0.1); }',
    '}'
  ].join('\n');

  var VERT_HEAD = [
    '#ifdef LG_ATTR', 'attribute float surf; attribute vec2 mr; attribute float emis; varying vec2 vMR; varying float vEm;', '#endif',
    'varying vec3 vSP; varying vec3 vSN; varying float vSI;',
    '#ifdef LG_LOCAL', 'varying vec3 vSX; varying vec3 vSY; varying vec3 vSZ;', '#endif',
    '#ifdef LG_WIND', 'uniform float uWindT; attribute float sway;', '#endif',
    '#ifdef LG_FLOOD', 'varying float vFH;', '#endif',
    '#ifdef LG_PHOTO', 'varying float vBase;', '#endif'
  ].join('\n');
  var VERT_BODY = [
    '#ifdef LG_WIND',
    ' { vec4 wp0 = modelMatrix*vec4(transformed,1.0);',
    '#ifdef USE_INSTANCING',
    '   wp0 = modelMatrix*instanceMatrix*vec4(transformed,1.0);',
    '#endif',
    '   float ph = wp0.x*0.07 + wp0.z*0.05; float w = sin(uWindT*1.3 + ph)*0.6 + sin(uWindT*2.9 + ph*2.1)*0.25;',
    '   transformed.x += w*sway*0.35; transformed.z += cos(uWindT*1.1 + ph)*sway*0.2; }',
    '#endif',
    '#ifdef LG_LOCAL',
    ' vSP = transformed; vSN = objectNormal; vSX = normalMatrix*vec3(1.0,0.0,0.0); vSY = normalMatrix*vec3(0.0,1.0,0.0); vSZ = normalMatrix*vec3(0.0,0.0,1.0);',
    '#else',
    ' { vec4 sw = vec4(transformed, 1.0); vec3 snn = objectNormal;',
    '#ifdef USE_INSTANCING',
    '   sw = instanceMatrix*sw; snn = mat3(instanceMatrix)*snn;',
    '#endif',
    '   vSP = (modelMatrix*sw).xyz; vSN = normalize(mat3(modelMatrix)*snn);',
    '#ifdef LG_PHOTO',
    '   vBase = modelMatrix[3].y;',
    '#ifdef USE_INSTANCING',
    '   vBase += instanceMatrix[3].y;',
    '#endif',
    '#endif',
    '#ifdef LG_FLOOD',
    '   vFH = vSP.y - modelMatrix[3].y;',     // height above the building's own base
    '#endif',
    ' }',
    '#endif',
    '#ifdef LG_ATTR', ' vSI = surf; vMR = mr; vEm = emis;', '#else', ' vSI = LG_FIXED;', '#endif'
  ].join('\n');
  var FRAG_HEAD = [
    '#ifdef LG_ATTR', 'varying vec2 vMR; varying float vEm;', '#endif',
    'varying vec3 vSP; varying vec3 vSN; varying float vSI;',
    '#ifdef LG_LOCAL', 'varying vec3 vSX; varying vec3 vSY; varying vec3 vSZ;', '#endif',
    '#ifdef LG_FLOOD', 'varying float vFH;', '#endif',
    'uniform float uNightG; uniform float uLin; uniform float uLgS, uLgB, uLgA, uLgFD; uniform int uLgN;',
    '#ifdef LG_ATTR', '#define LG_MET vMR.x', '#else', '#define LG_MET metalness', '#endif', GLSL
  ].join('\n');
  var FRAG_COLOR = [
    'vec3 sBW = vec3(0.0); float sRM = 1.0; float sAO = 1.0;',
    '{ float sid = floor(vSI + 0.5);',
    '  if (sid > 0.5) {',
    '    vec3 sn0 = normalize(vSN); vec3 an = abs(sn0); vec3 P = vSP*LG_S; vec2 uv; vec3 Tu, Tv; float hx;',
    '    if (an.y > an.x && an.y > an.z) { uv = P.xz; Tu = vec3(1.0,0.0,0.0); Tv = vec3(0.0,0.0,1.0); hx = P.x + P.z; }',
    '    else if (an.x > an.z) { uv = vec2(P.z, P.y); Tu = vec3(0.0,0.0,1.0); Tv = vec3(0.0,1.0,0.0); hx = P.z; }',
    '    else { uv = vec2(P.x, P.y); Tu = vec3(1.0,0.0,0.0); Tv = vec3(0.0,1.0,0.0); hx = P.x; }',
    '    if (sid > 14.5 && an.y > an.x && an.y > an.z) sid = 16.0;',   // carved stone seen from above is a paved floor, not frieze stripes
    // the surface and its two bump neighbours, evaluated in a loop (uLgN is always 3) instead of three inlined
    // copies: the same arithmetic per sample, a third of the shader code for the GPU driver to compile. Where the
    // relief has fully faded out (or the material has none) it is multiplied by 0, so its two samples are skipped
    '    float fd = 1.0 - smoothstep(LG_FD*0.35, LG_FD, length(vViewPosition));',
    '    float e = 0.008; vec3 s0 = vec3(0.0); float sx1 = 0.0, sx2 = 0.0; int sn = LG_B*fd > 0.0 ? uLgN : 1;',
    '    for (int k = 0; k < sn; k++) {',
    '      vec2 o = k == 1 ? vec2(e, 0.0) : (k == 2 ? vec2(0.0, e) : vec2(0.0)); float wy = P.y + ((k == 2 && Tv.y > 0.5) ? e : 0.0);',
    '      vec3 sk = lgSurf(uv + o, sid, wy, hx + (k == 1 ? e : 0.0)); if (k == 0) s0 = sk; else if (k == 1) sx1 = sk.x; else sx2 = sk.x; }',
    '    float gx = (sx1 - s0.x)/e;',
    '    float gy = (sx2 - s0.x)/e;',
    '    vec3 bw = -(gx*Tu + gy*Tv)*LG_B*fd; float bl = length(bw); if (bl > 0.8) bw *= 0.8/bl;',
    '#ifdef LG_LOCAL',
    '    sBW = bw.x*vSX + bw.y*vSY + bw.z*vSZ;',
    '#else',
    '    sBW = mat3(viewMatrix)*bw;',
    '#endif',
    // far away the fine pattern averages out instead of shimmering (tiles, friezes at grazing angles)
    '    float fdA = (sid < 2.5 || (sid > 6.5 && sid < 10.5) || sid > 14.5) ? 1.0 - smoothstep(LG_FD*0.6, LG_FD*1.8, length(vViewPosition)) : 1.0;',
    '    diffuseColor.rgb *= mix(1.0, mix(0.86, s0.y, fdA), LG_A); sRM = mix(1.0, s0.z, LG_A);',
    // weathering on stone and plaster out in the world: rain streaks down the walls, grime patches, moss and lichen
    '#ifndef LG_LOCAL',
    '    if (sid < 2.5 || (sid > 6.5 && sid < 9.5) || sid > 14.5) {',
    '      float wk = sid > 1.5 && sid < 2.5 ? 0.4 : 1.0; vec2 wp = vec2(hx, P.y)/LG_S;',
    '      float streak = ln2(vec2(wp.x*3.0, wp.y*0.18))*smoothstep(0.35, 0.75, ln2(vec2(wp.x*0.7, 1.3)));',
    '      float grime = smoothstep(0.5, 0.8, lfbm(wp*0.25 + 11.0));',
    '      diffuseColor.rgb *= 1.0 - clamp(streak*(1.0 - an.y)*0.42 + grime*0.2, 0.0, 0.5)*wk;',
    '      float moss = smoothstep(0.6, 0.8, lfbm(uv/LG_S*0.35 + 4.0))*(0.35 + 0.65*smoothstep(-0.2, 0.7, sn0.y));',
    '      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(0.58,0.68,0.4), moss*0.55*wk); sRM = mix(sRM, 1.0, moss*0.6);',
    '    }',
    '#endif',
    '    if (sid > 14.5) sAO = 0.7 + 0.3*s0.x;',
    '  } }'
  ].join('\n');


  /* the built world (LG.mat, outside the cinematic): scanned surfaces. One colour and one normal lookup per pixel; a
     second pair only in the narrow band where a curved surface turns from one projection to the next */
  var PHOTO_COLOR = [
    'vec3 sBW = vec3(0.0); float sRM = 1.0; float sAO = 1.0; vec3 sPx = dFdx(vSP), sPy = dFdy(vSP);',
    '{ int sid = int(vSI + 0.5); vec3 sn0 = normalize(vSN), an = abs(sn0); float vd = length(vViewPosition);',
    '#ifndef LG_LOCAL',
    '  if ((sid == 15 || sid == 1) && sn0.y > 0.72) sid = 16;',     // carved or built stone seen from above is a paved floor
    '#endif',
    '  int k = lgLayer(sid);',
    '  vec3 P = vSP*LG_S, Dx = sPx*LG_S, Dy = sPy*LG_S;',
    '#ifndef LG_LOCAL',
    '  P.y -= vBase*LG_S;',                          // friezes and courses start at the foot of the building
    '#endif',
    '  vec3 lin = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(mix(1.0, 2.2, uLin)));',
    '  if (k >= 0) { vec3 c, c2; vec2 n, n2; float ro, r2; vec3 bw;',
    '    int ax = (an.y >= an.x && an.y >= an.z) ? 1 : (an.x > an.z ? 0 : 2);',
    '    lgTex(k, lgPick(P, ax), lgPick(Dx, ax), lgPick(Dy, ax), c, n, ro); bw = lgWorld(n, ax);',
    '    float a0 = max(an.x, max(an.y, an.z)), a1 = an.x + an.y + an.z - a0 - min(an.x, min(an.y, an.z)), w2 = 0.5*(1.0 - smoothstep(0.0, 0.16, a0 - a1));',
    '    if (w2 > 0.01) { int a2 = ax == 1 ? (an.x > an.z ? 0 : 2) : ax == 0 ? (an.y > an.z ? 1 : 2) : (an.y > an.x ? 1 : 0);',
    '      lgTex(k, lgPick(P, a2), lgPick(Dx, a2), lgPick(Dy, a2), c2, n2, r2); c = mix(c, c2, w2); ro = mix(ro, r2, w2); bw = mix(bw, lgWorld(n2, a2), w2); }',
    '    float met = 0.0;',
    '#ifdef LG_ATTR',
    '    met = clamp(vMR.x, 0.0, 1.0);',
    '#endif',
    // metals keep their authored colour (it already is the reflectance); limewash and marble reflect at most ~80 %
    '    c = mix(vec3(1.0), c, LG_A); lin = mix(min(lin*c, vec3(0.8)), diffuseColor.rgb*mix(c, vec3(1.0), 0.35), met); sRM = mix(1.0, ro, LG_A);',
    '    bw *= LG_B*(1.0 - smoothstep(LG_FD*1.5, LG_FD*5.0, vd));',
    '#ifndef LG_LOCAL',
    // the weather: broad stains, streaks below ledges, moss where stone faces the sky
    '    if (LG_WEAR > 0.0 && (sid == 1 || sid == 7 || sid == 8 || sid == 9 || sid > 14)) { vec2 mu = lgPick(vSP, ax);',
    '      float lodW = clamp(log2(vd/25.0), 0.0, 8.0); float wt1 = lgTone(6, mu*0.021, max(4.6, lodW)), wt2 = lgTone(6, vec2(mu.x*0.23, mu.y*0.019) + 0.37, max(3.4, lodW + 2.0)); float wall = 1.0 - an.y;',
    '      float st = smoothstep(1.02, 0.5, wt1)*0.24 + smoothstep(0.95, 0.45, wt2)*wall*0.26; lin *= 1.0 - st*LG_WEAR; lin *= mix(vec3(1.0), vec3(1.05, 1.0, 0.92), st*LG_WEAR);',
    '      float moss = smoothstep(0.75, 0.4, wt1)*smoothstep(0.1, 0.8, sn0.y)*LG_WEAR; lin = mix(lin, lin*vec3(0.55, 0.68, 0.32), moss*0.6); }',
    '#endif',
    '#ifdef LG_LOCAL',
    '    sBW = bw.x*vSX + bw.y*vSY + bw.z*vSZ;',
    '#else',
    '    sBW = mat3(viewMatrix)*bw;',
    '#endif',
    '  }',
    '  diffuseColor.rgb = lin; }'
  ].join('\n');
  var PHOTO_FN = [
    'int lgLayer(int s){ return s == 1 ? 0 : s == 2 ? 2 : s == 3 ? 3 : s == 4 ? 4 : s == 6 ? 5 : s == 7 ? 6 : s == 8 ? 7 : s == 9 ? 8 : s == 10 ? 9 : s == 12 ? 10 : s == 15 ? 11 : s == 16 ? 12 : s == 17 ? 13 : s == 18 ? 1 : s == 19 ? 14 : s == 20 ? 17 : s == 21 ? 15 : -1; }',
    'vec2 lgPick(vec3 p, int a){ return a == 1 ? p.xz : a == 0 ? p.zy : p.xy; }',
    'vec3 lgWorld(vec2 n, int a){ return a == 1 ? vec3(n.x, 0.0, n.y) : a == 0 ? vec3(0.0, n.y, n.x) : vec3(n.x, n.y, 0.0); }'
  ].join('\n');

  /* performance (no visual change): three.js writes out the point-light loop once per light (21 copies in every lit
     shader here), which makes each shader very slow to compile on Windows/Direct3D. When no point light casts a
     shadow (true in this world) the lights are summed in a real loop instead: the same maths, in the same order. A
     lamp that is unlit or out of reach of this pixel adds exactly 0, so its reflection maths is skipped. uLgZ is never
     set (always 0): it only keeps the compiler from writing the loop out again. */
  (function () {
    var C = THREE.ShaderChunk, s = C.lights_fragment_begin;
    var a = s.indexOf('#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )'), b = s.indexOf('#pragma unroll_loop_end', a);
    if (a < 0 || b < 0) return;
    var e = s.indexOf('#endif', b) + 6, orig = s.slice(a, e);
    C.lights_fragment_begin = s.slice(0, a) + [
      '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct ) && !( defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0 )',
      '\tPointLight pointLight;',
      '\tfor ( int i = 0; i < NUM_POINT_LIGHTS + uLgZ; i ++ ) {',
      '\t\tpointLight = pointLights[ i ]; vec3 lgD = pointLight.position - geometry.position;',
      '\t\tif ( pointLight.color == vec3( 0.0 ) || ( pointLight.distance > 0.0 && pointLight.decay > 0.0 && dot( lgD, lgD ) > pointLight.distance * pointLight.distance ) ) continue;',
      '\t\tgetPointDirectLightIrradiance( pointLight, geometry, directLight );',
      '\t\tif ( directLight.visible ) { RE_Direct( directLight, geometry, material, reflectedLight ); }',
      '\t}',
      '#else'
    ].join('\n') + '\n' + orig + '\n#endif' + s.slice(e);
    C.lights_pars_begin = 'uniform int uLgZ;\n' + C.lights_pars_begin;
  })();

  /* linear-light workflow (play): colours are authored as sRGB, so they are linearised here before lighting and the
     final grade encodes back to sRGB (main.js sets uGamma 2.2). The creation cinematic keeps the old look (uLin 0). */
  var LIN = 'diffuseColor.rgb = mix(diffuseColor.rgb, pow(max(diffuseColor.rgb, vec3(0.0)), vec3(2.2)), uLin);';
  LG.LIN_GLSL = LIN;
  // metals: the authored colour already is the (linear) reflectance of gold, brass, copper, so it is not linearised
  // (real limewash and marble reflect at most ~80 %: brighter albedo only blows out in the sun)
  var LIN_M = 'diffuseColor.rgb = mix(diffuseColor.rgb, min(pow(max(diffuseColor.rgb, vec3(0.0)), vec3(2.2)), vec3(0.8)), uLin * (1.0 - clamp(LG_MET, 0.0, 1.0)));';
  /* patch a MeshStandardMaterial. o: {id | attr:true, local, scale, bump, albedo, fade, wind} */
  LG.surface = function (m, o) {
    o = o || {};
    // performance (no visual change): scale, bump, albedo and fade are uniforms rather than numbers written into the
    // shader, so materials that differ only in those values share one compiled program (each program costs seconds
    // to compile on some Windows GPUs). The values are rounded exactly as the old shader literals were.
    var sv = +(o.scale || 1).toFixed(3), bv = +(o.bump == null ? 0.035 : o.bump).toFixed(4), av = +(o.albedo == null ? 1 : o.albedo).toFixed(3), fv = +(o.fade || 90).toFixed(1);
    var glow = o.glow == null ? 2.5 : o.glow;
    var obc = m.onBeforeCompile, key = 'lg' + (o.attr ? 'A' : 'F' + (o.id || 0)) + (o.local ? 'L' : 'W') + (o.wind ? 'w' : '') + (o.flood ? 'f' + o.flood : '') + (bv === 0 ? 'b0' : 'b') + 'g' + glow;
    m.defines = m.defines || {}; m.userData.lgS = sv;
    if (o.room) key += 'R';
    var photo = !!o.photo && !!LG.Scan; if (photo) { m.defines.LG_PHOTO = ''; m.defines.LG_WEAR = (o.wear == null ? 1 : o.wear).toFixed(2); key += 'P' + m.defines.LG_WEAR; bv = o.relief == null ? 1 : o.relief; }
    if (o.attr) m.defines.LG_ATTR = ''; else m.defines.LG_FIXED = (o.id || 0).toFixed(1);
    if (o.local) m.defines.LG_LOCAL = '';
    if (o.flood && !o.local) m.defines.LG_FLOOD = o.flood.toFixed(3);
    if (o.wind) m.defines.LG_WIND = '';
    m.defines.LG_S = 'uLgS'; m.defines.LG_B = bv === 0 && !photo ? '0.0000' : 'uLgB';
    m.defines.LG_A = 'uLgA'; m.defines.LG_FD = 'uLgFD';
    var lgU = { uLgS: { value: sv }, uLgB: { value: bv }, uLgA: { value: av }, uLgFD: { value: fv } };
    m.onBeforeCompile = function (sh, r) {
      if (obc) obc.call(this, sh, r);
      if (photo) LG.Scan.apply(sh);
      sh.uniforms.uLgS = lgU.uLgS; sh.uniforms.uLgB = lgU.uLgB; sh.uniforms.uLgA = lgU.uLgA; sh.uniforms.uLgFD = lgU.uLgFD; sh.uniforms.uLgN = LG.surfN;
      if (o.wind) { sh.uniforms.uWindT = LG.windU; }
      sh.uniforms.uNightG = LG.nightU; sh.uniforms.uLin = LG.linU;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY);
      var f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + (photo ? FRAG_HEAD.replace(GLSL, LG.Scan.GLSL + '\nvarying float vBase;\n' + PHOTO_FN) : FRAG_HEAD))
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + (photo ? PHOTO_COLOR : FRAG_COLOR + '\n' + LIN_M))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (o.attr ? 'roughnessFactor = vMR.y;' : '') + 'roughnessFactor = clamp(roughnessFactor*sRM, 0.04, 1.0);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + sBW);')
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= sAO; reflectedLight.directDiffuse *= mix(1.0, sAO, 0.6);');
      if (o.attr) f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vMR.x;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.035, 0.045, 0.075) * uNightG;  if (vEm < 0.0) totalEmissiveRadiance += mix(vec3(1.0, 0.56, 0.24), vec3(1.0, 0.3, 0.06), uLin) * (-vEm) * uNightG; else totalEmissiveRadiance += diffuseColor.rgb * vEm * ' + glow.toFixed(2) + ';');
      // flood-lit monuments: after dark warm light washes the walls from below, fading with height
      f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef LG_FLOOD\n{ float fh = clamp(vFH / 26.0, 0.0, 1.0); float wall = 1.0 - abs(vSN.y) * 0.7; vec3 fA = abs(vSN); float fx = fA.x > fA.z ? vSP.z : vSP.x, fc = abs(fract(fx / 7.0) - 0.5) * 7.0, fw = 0.9 + vFH * 0.32;\nfloat cone = exp(-fc * fc / (fw * fw)) * 1.5 / (1.0 + 0.10 * vFH) + 0.16;\nvec3 fN0 = normalize(mat3(viewMatrix) * vSN), fLd = normalize(fN0 * 0.55 - mat3(viewMatrix)[1]); float rake = clamp(dot(normal, fLd) / max(dot(fN0, fLd), 0.25), 0.0, 1.9);\nrake = mix(1.0, rake * rake * 0.6 + rake * 0.4, uLin); cone = mix(1.0 - 0.72 * fh, cone * (1.0 - 0.6 * fh), uLin);\ntotalEmissiveRadiance += diffuseColor.rgb * mix(vec3(1.0, 0.74, 0.48), vec3(1.0, 0.55, 0.24), uLin) * uNightG * LG_FLOOD * cone * rake * wall; }\n#endif');
      if (o.room) { sh.uniforms.uRoom = LG.roomLamps; f = f.replace('#include <common>', '#include <common>\nuniform vec4 uRoom[10];').replace('#include <lights_fragment_end>', ROOM); }
      sh.fragmentShader = f;
    };
    var prevKey = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : null;
    m.customProgramCacheKey = function () { return (prevKey ? prevKey() : '') + key; };
    m.needsUpdate = true;
    return m;
  };
  /* rooms: up to ten of the nearest indoor lamps light every wall, floor and ceiling, with a warm bounce between them
     (LG.roomLamps, kept by life.js). One small loop, no shadow maps, and no change in the light count three.js compiles for. */
  LG.roomLamps = { value: [] }; for (var rl = 0; rl < 10; rl++) LG.roomLamps.value.push(new THREE.Vector4(0, -999, 0, 0));
  var ROOM = [
    '#include <lights_fragment_end>',
    '{ vec3 wn = normalize((vec4(normal, 0.0)*viewMatrix).xyz), wv = normalize(cameraPosition - vSP), wr = reflect(-wv, wn), E = vec3(0.0); float sp = 0.0, gl = exp2(9.5 - 8.0*material.specularRoughness), all = 0.0;',
    '  for (int i = 0; i < 10; i++) { vec4 lp = uRoom[i]; if (lp.w <= 0.0) continue; vec3 d = lp.xyz - vSP; float l2 = dot(d, d); vec3 dn = d/sqrt(l2 + 1e-4); float at = lp.w/(1.0 + l2*0.16);',
    '    E += at*(0.3 + 0.7*max(0.0, (dot(wn, dn) + 0.25)/1.25)); sp += lp.w/(1.0 + l2*0.03)*pow(max(dot(wr, dn), 0.0), gl); all += lp.w/(1.0 + l2*0.035); }',
    '  E = E*0.8/(1.0 + E*0.55); sp = sp/(1.0 + sp*0.35);',
    '  vec3 warm = vec3(1.0, 0.76, 0.52); reflectedLight.directDiffuse += material.diffuseColor*(warm*E*0.55 + vec3(1.0, 0.8, 0.58)*min(all, 3.0)*(0.052 + 0.022*wn.y));',
    '  reflectedLight.directSpecular += material.specularColor*warm*(sp*0.4*(1.0 - material.specularRoughness) + E*0.35); }'
  ].join('\n');
  LG.surfN = { value: 3 };      // samples per surface pixel (always 3: the pattern and its two bump neighbours)
  LG.windU = { value: 0 };
  LG.nightU = { value: 0 };
  LG.linU = { value: 1 };       // 1 = linear-light shading (play), 0 = the legacy look (the creation cinematic)     // 0 by day .. 1 at night: lit windows and flood-lit monuments (main.js drives it)

  /* the merged-geometry material: per-vertex colour, metalness, roughness, glow and surface kind */
  LG.mat = function (o) {
    o = o || {};
    var m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: o.side || THREE.FrontSide, envMapIntensity: o.env == null ? 1 : o.env, transparent: !!o.transparent, alphaTest: o.alphaTest || 0 });
    return LG.surface(m, { attr: true, photo: o.photo !== false && !LG.noPhoto, room: o.room, wear: o.wear, relief: o.relief, scale: o.scale || 1, bump: o.bump == null ? 0.04 : o.bump, fade: o.fade || 120, wind: o.wind, glow: o.glow, local: o.local, flood: o.flood });
  };
  /* plain material with one surface kind */
  LG.m = function (c, o) {
    o = o || {};
    var m = new THREE.MeshStandardMaterial({ color: c, roughness: o.r == null ? 0.6 : o.r, metalness: o.m || 0, emissive: o.e || 0, emissiveIntensity: o.ei == null ? 1 : o.ei, side: o.side || THREE.FrontSide, transparent: !!o.t, opacity: o.op == null ? 1 : o.op, depthWrite: o.dw == null ? true : o.dw, envMapIntensity: o.env == null ? 1 : o.env });
    if (o.s) LG.surface(m, { id: o.s, local: o.local !== false, scale: o.sc || 4, bump: o.b == null ? 0.02 : o.b, fade: o.fade || 30, albedo: o.a });
    return m;
  };

  /* ---------------------------------------------------------------- builder: many parts -> one geometry */
  var _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new V3(), _s = new V3(), _c = new THREE.Color(), _n3 = new THREE.Matrix3();
  /* memory: a built mesh keeps normals in 16 bits and colours, metal and roughness in 8 (all within 0..1), and once a
     big one is on the graphics card the copy in ordinary memory is let go */
  function drop() { this.array = new this.array.constructor(0); }
  LG.packGeo = function (g) {
    var A = g.attributes, n = A.position.count, i, a = A.normal.array, q = new Int16Array(n * 4);
    for (i = 0; i < n; i++) { q[i * 4] = Math.round(a[i * 3] * 32767); q[i * 4 + 1] = Math.round(a[i * 3 + 1] * 32767); q[i * 4 + 2] = Math.round(a[i * 3 + 2] * 32767); }
    g.setAttribute('normal', new THREE.BufferAttribute(q, 4, true));
    ['color', 'mr'].forEach(function (k) {
      var f = A[k].array, u = new Uint8Array(f.length); for (var j = 0; j < f.length; j++) { if (!(f[j] >= 0 && f[j] <= 1)) return; u[j] = Math.round(f[j] * 255); }
      g.setAttribute(k, new THREE.BufferAttribute(u, A[k].itemSize, true));
    });
    return LG.weld(g);
  };
  /* a corner that several triangles share is stored, and worked out by the graphics card, once instead of once for each
     of them. Only corners alike to the last bit are joined and the triangles keep their order, so the picture is the
     same. A small table of the latest corners is enough, as neighbours are built one after another */
  var _slot = new Int32Array(16384);
  LG.weld = function (g) {
    var A = g.attributes, K = Object.keys(A), n = A.position ? A.position.count : 0, i, j, k, a;
    if (g.index || n < 96 || g.morphAttributes.position || g.drawRange.count !== Infinity) return g;
    for (k = 0; k < K.length; k++) { a = A[K[k]]; if (a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute || a.count !== n || a.array.length !== n * a.itemSize || a.version || a.usage !== THREE.StaticDrawUsage) return g; }
    // every attribute seen as whole numbers, so that equal means equal bits
    var V = K.map(function (k) { var a = A[k].array, B = a.BYTES_PER_ELEMENT; return B === 4 ? new Int32Array(a.buffer, a.byteOffset, a.length) : B === 2 ? new Int16Array(a.buffer, a.byteOffset, a.length) : new Int8Array(a.buffer, a.byteOffset, a.length); });
    var S = K.map(function (k) { return A[k].itemSize; }), m = K.length, ix = new Uint32Array(n), keep = new Uint32Array(n), u = 0, p = V[K.indexOf('position')], q = A.normal ? V[K.indexOf('normal')] : p, qs = A.normal ? A.normal.itemSize : 3;
    _slot.fill(-1);
    for (i = 0; i < n; i++) {
      var h = Math.imul(p[i * 3], 73856093) ^ Math.imul(p[i * 3 + 1], 19349663) ^ Math.imul(p[i * 3 + 2], 83492791) ^ Math.imul(q[i * qs], 40503) ^ Math.imul(q[i * qs + 1], 12289) ^ Math.imul(q[i * qs + 2], 6151); h ^= h >>> 15; h = (h ^ (h >>> 7)) & 16383;
      var o = _slot[h], same = o >= 0;
      if (same) { var r = keep[o]; for (k = 0; same && k < m; k++) { var v = V[k], z = S[k]; for (j = 0; j < z; j++) if (v[i * z + j] !== v[r * z + j]) { same = false; break; } } }
      if (!same) { o = u++; keep[o] = i; _slot[h] = o; } ix[i] = o;
    }
    if (u > n * 0.85) { LG.weld.kept += n; return g; }
    for (k = 0; k < m; k++) { var z2 = S[k], old = A[K[k]].array, nw = new old.constructor(u * z2); for (i = 0; i < u; i++) for (j = 0; j < z2; j++) nw[i * z2 + j] = old[keep[i] * z2 + j]; var at = new THREE.BufferAttribute(nw, z2, A[K[k]].normalized); g.setAttribute(K[k], at); }
    g.setIndex(new THREE.BufferAttribute(u > 65535 ? ix : Uint16Array.from(ix), 1)); g.userData.welded = true; LG.weld.from += n; LG.weld.to += u;
    return g;
  };
  LG.weld.from = LG.weld.to = LG.weld.kept = 0;
  // once a big mesh is on the graphics card, the copy in ordinary memory is let go
  LG.release = function (g) { for (var k in g.attributes) g.attributes[k].onUpload(drop); if (g.index) g.index.onUpload(drop); return g; };
  LG.Builder = function () {
    var cap = 0, P, N, C, MR, E, SF, SW;
    function clear() { cap = 0; P = N = C = MR = E = SF = SW = new Float32Array(0); }
    function room(n) {
      if (n <= cap) return; cap = Math.max(n, cap < 4e5 ? cap * 2 : Math.ceil(cap * 1.4), 256);
      function g(a, k) { var b = new Float32Array(cap * k); b.set(a); return b; }
      P = g(P, 3); N = g(N, 3); C = g(C, 3); MR = g(MR, 2); E = g(E, 1); SF = g(SF, 1); SW = g(SW, 1);
    }
    clear();
    var b = {
      count: 0, at: 0,
      /* add(geo, look, x,y,z, rx,ry,rz, sx,sy,sz)  or  add(geo, look, matrix4). look: {c, m, r, e, s, w(sway), eg/eh (glow fall-off over height eh)} */
      add: function (geo, lk, x, y, z, rx, ry, rz, sx, sy, sz) {
        var M;
        if (x && x.isMatrix4) M = x;
        else { _e.set(rx || 0, ry || 0, rz || 0); _q.setFromEuler(_e); _p.set(x || 0, y || 0, z || 0); _s.set(sx == null ? 1 : sx, sy == null ? (sx == null ? 1 : sx) : sy, sz == null ? (sx == null ? 1 : sx) : sz); M = _m4.compose(_p, _q, _s); }
        var g = geo.index && !geo.attributes.normal ? geo.toNonIndexed() : geo;
        if (!g.attributes.normal) g.computeVertexNormals();
        // corners that a shape shares are read through its list, with no copy of the shape in between
        var p = g.attributes.position.array, n = g.attributes.normal.array, I = g.index ? g.index.array : null, cnt = I ? I.length : p.length / 3;
        _n3.getNormalMatrix(M);
        var me = M.elements, ne = _n3.elements;
        lk = lk || {};
        _c.set(lk.c == null ? 0xffffff : lk.c);
        if (lk.lin) _c.convertSRGBToLinear();
        var col = g.attributes.color ? g.attributes.color.array : null;
        var swa = g.attributes.sway ? g.attributes.sway.array : null;
        room(b.at + cnt);
        for (var u = 0, w = b.at; u < cnt; u++, w++) {
          var i = I ? I[u] : u;
          var px = p[i * 3], py = p[i * 3 + 1], pz = p[i * 3 + 2];
          P[w * 3] = me[0] * px + me[4] * py + me[8] * pz + me[12]; P[w * 3 + 1] = me[1] * px + me[5] * py + me[9] * pz + me[13]; P[w * 3 + 2] = me[2] * px + me[6] * py + me[10] * pz + me[14];
          var nx = n[i * 3], ny = n[i * 3 + 1], nz = n[i * 3 + 2];
          var ox = ne[0] * nx + ne[3] * ny + ne[6] * nz, oy = ne[1] * nx + ne[4] * ny + ne[7] * nz, oz = ne[2] * nx + ne[5] * ny + ne[8] * nz, l = Math.sqrt(ox * ox + oy * oy + oz * oz) || 1;
          N[w * 3] = ox / l; N[w * 3 + 1] = oy / l; N[w * 3 + 2] = oz / l;
          if (col) { C[w * 3] = _c.r * col[i * 3]; C[w * 3 + 1] = _c.g * col[i * 3 + 1]; C[w * 3 + 2] = _c.b * col[i * 3 + 2]; } else { C[w * 3] = _c.r; C[w * 3 + 1] = _c.g; C[w * 3 + 2] = _c.b; }
          MR[w * 2] = lk.m || 0; MR[w * 2 + 1] = lk.r == null ? 0.7 : lk.r; SF[w] = lk.s || 0;
          // eg: a lamplit opening glows brighter low down (the lamp in the room) than at its head
          E[w] = lk.eg && lk.e < 0 ? lk.e * (1 - lk.eg * Math.min(1, Math.max(0, py / lk.eh + 0.5))) : (lk.e || 0);
          SW[w] = swa ? swa[i] * (lk.w == null ? 1 : lk.w) : (lk.w || 0) * Math.max(0, py);
        }
        b.count += cnt; b.at += cnt;
        return b;
      },
      build: function () {
        var g = new THREE.BufferGeometry(), n = b.at;
        function at(a, k) { return new THREE.BufferAttribute(a.slice(0, n * k), k); }
        g.setAttribute('position', at(P, 3)); g.setAttribute('normal', at(N, 3));
        g.setAttribute('color', at(C, 3)); g.setAttribute('mr', at(MR, 2));
        g.setAttribute('emis', at(E, 1)); g.setAttribute('surf', at(SF, 1));
        g.setAttribute('sway', at(SW, 1));
        g.computeBoundingSphere(); g.computeBoundingBox();
        return g;
      },
      mesh: function (mat, shadows) {
        var g = b.build(), big = b.at > 3000; clear(); b.at = 0;            // the working lists are not needed again
        var m = new THREE.Mesh(LG.packGeo(g), mat || LG.MAT.world); if (big) LG.release(m.geometry);
        m.castShadow = shadows !== false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix();
        return m;
      }
    };
    return b;
  };

  /* shared materials (made once, lazily) */
  LG.MAT = {};
  LG.initMaterials = function () {
    LG.MAT.world = LG.mat({ scale: 1, bump: 0.07, fade: 140 });
    LG.MAT.monument = LG.mat({ scale: 1, bump: 0.07, fade: 140, flood: 0.42 });   // the palace, the great temple, the gates: flood-lit at night
    LG.MAT.worldFine = LG.mat({ scale: 3, bump: 0.03, fade: 60 });
    LG.MAT.foliage = LG.mat({ scale: 2, bump: 0.02, fade: 60, wind: true, side: THREE.DoubleSide });
    LG.MAT.glow = new THREE.MeshBasicMaterial({ color: 0xffd28a, toneMapped: false });
  };

  /* ---------------------------------------------------------------- skipping what lies outside the view
     Performance only, no visual change: a mesh whose every vertex is outside the frustum of the pass being drawn (main
     view, sun shadow, water mirror) puts nothing on screen, so it is not submitted. three.js tests one sphere per mesh
     and nothing at all for the instanced sets; here an instanced set is tested by the box round its live instances
     (instances scaled to zero, the hidden people of a crowd, don't count), a built mesh by its box, and the big merged
     meshes are drawn as consecutive runs of their own triangles (same buffers, same order), each with its own box. */
  /* Which instances of the static sets (trees, rocks, flowers, props) are drawn. This takes the place of the kit's own
     culler here: that one leaves a slot alone when an instance is already "in its own place", although an earlier frame
     may have put another one there, so trees vanished and others were drawn twice as the camera turned; it also went
     through every instance and sent every list to the graphics card again on every frame. Here a set that is wholly in or
     out of view is settled by one test, and a list is only sent when it has changed. The picture is the same.
     A set may carry a distance band (userData.lgBand = [from, to], metres): near trees and their far version share a
     forest tile, and each tree is drawn by exactly one of them. */
  K.InstanceCuller = function (scene, camera) {
    var list = [], watch = new Map(), frames = 0, F = new THREE.Frustum(), PM = new THREE.Matrix4(), last = new Float32Array(17), scan = -1e9, buf = new Uint32Array(1024);
    var tm = new THREE.Matrix4(), tv = new THREE.Vector3(), ts = new THREE.Vector3(), tq = new THREE.Quaternion(), HOOKS = ['setMatrixAt', 'setColorAt', 'getMatrixAt', 'getColorAt', 'raycast'];
    function extra(m) { var a = []; for (var k in m.geometry.attributes) { var at = m.geometry.attributes[k]; if (at.isInstancedBufferAttribute && !at.isInterleavedBufferAttribute) a.push(at); } return a; }
    function visit(m) {
      if (!m.isInstancedMesh || m.userData.noCull || m.__cull || watch.has(m) || m.instanceMatrix.isInterleavedBufferAttribute) return;
      if (m.userData.lgBand) { hook(m); manage(m); return; }
      if (m.count < 8) return;
      watch.set(m, { v: m.instanceMatrix.version, c: m.instanceColor ? m.instanceColor.version : -1, n: m.count, t: frames, ms: performance.now(), hit: false }); hook(m);
    }
    function hook(m) {
      HOOKS.forEach(function (fn) { var orig = m[fn]; m[fn] = function () { release(m); m[fn] = orig; return orig.apply(m, arguments); }; });
      var vis = m.visible; Object.defineProperty(m, 'visible', { configurable: true, get: function () { return vis && !(m.__cull && m.__cull.hidden); }, set: function (v) { vis = v; } });
    }
    function send(at, n) { at.updateRange.offset = 0; at.updateRange.count = n; at.needsUpdate = true; }
    // the world touched the set: hand it back exactly as it was
    function release(m) {
      var s = m.__cull; if (!s) { var w = watch.get(m); if (w) w.hit = true; return; }
      s.S.forEach(function (x) { x.at.array.set(x.M); send(x.at, -1); });
      m.count = s.n; m.__cull = null; m.userData.noCull = true;
      if (s.lod) { if (s.lod.parent) s.lod.parent.remove(s.lod); if (s.lod.dispose) s.lod.dispose(); }
      var i = list.indexOf(m); if (i >= 0) list.splice(i, 1);
    }
    function manage(m) {
      var g = m.geometry, n = m.count, band = m.userData.lgBand; if (!g.boundingSphere) g.computeBoundingSphere();
      var S = [m.instanceMatrix].concat(m.instanceColor ? [m.instanceColor] : [], extra(m)).map(function (at) { return { at: at, M: at.array.slice(0, at.count * at.itemSize), z: at.itemSize, v: at.version }; });
      var X = new Float32Array(n * 4), bs = g.boundingSphere, ext = 0, box = new THREE.Box3(), rad = 0; m.updateWorldMatrix(true, false); var wm = m.matrixWorld.clone(), M = S[0].M;
      for (var i = 0; i < n; i++) {
        tm.fromArray(M, i * 16).premultiply(wm); tm.decompose(tv, tq, ts); var r = bs.radius * Math.max(Math.abs(ts.x), Math.abs(ts.y), Math.abs(ts.z));
        tv.copy(bs.center).applyMatrix4(tm); X[i * 4] = tv.x; X[i * 4 + 1] = tv.y; X[i * 4 + 2] = tv.z; X[i * 4 + 3] = r + (m.castShadow || band ? 40 : 6); box.expandByPoint(tv); rad = Math.max(rad, X[i * 4 + 3]);
        if (i) ext = Math.max(ext, Math.abs(X[i * 4] - X[0]), Math.abs(X[i * 4 + 2] - X[2]));
      }
      if (ext < 60 && !band) { m.userData.noCull = true; return; }      // a tight cluster: three's own handling is fine
      if (n > buf.length) buf = new Uint32Array(n * 2);
      var c = new THREE.Vector3(); box.getCenter(c); var R = 0; for (i = 0; i < n; i++) R = Math.max(R, Math.hypot(X[i * 4] - c.x, X[i * 4 + 1] - c.y, X[i * 4 + 2] - c.z) + X[i * 4 + 3]);
      var s = m.__cull = { S: S, X: X, n: n, c: c, R: R, wm: wm.elements.slice(), out: n, idx: null, hidden: false, lod: null, lidx: null, lout: 0, d2: 0, band: band };
      if (!band && m.userData.lod === undefined && K.instLOD && n >= 40 && g.attributes.position.count > 400 && S.length <= 1 + (m.instanceColor ? 1 : 0)) { m.geometry = g.lgOf || g; K.instLOD(m, { dist: Math.max(35, bs.radius * 30) }); m.geometry = g; }
      var lod = m.userData.lod;
      if (lod && lod.geometry && m.parent && S.length <= 1 + (m.instanceColor ? 1 : 0)) {
        var lm = new THREE.InstancedMesh(LG.ownGeo.of(lod.geometry), m.material, n); lm.name = (m.name || 'inst') + ':lod'; lm.castShadow = m.castShadow; lm.receiveShadow = m.receiveShadow; lm.frustumCulled = false; lm.userData.noCull = true; lm.renderOrder = m.renderOrder;
        lm.matrixAutoUpdate = false; lm.matrix.copy(m.matrix); lm.position.copy(m.position); lm.quaternion.copy(m.quaternion); lm.scale.copy(m.scale);
        if (m.instanceColor) lm.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * m.instanceColor.itemSize), m.instanceColor.itemSize);
        lm.count = 0; lm.visible = false; m.parent.add(lm); s.lod = lm; s.d2 = Math.pow(lod.dist || 60, 2);
      }
      list.push(m);
    }
    // put the chosen instances at the front of the arrays; nothing is sent when they are the ones already there
    function fill(ats, src, pick, k, old) {
      if (old && old.length >= k && old.n === k) { for (var i = 0; i < k; i++) if (old[i] !== pick[i]) break; if (i === k) return old; }
      for (var a = 0; a < ats.length; a++) {
        var A = ats[a].array, M = src[a].M, z = src[a].z;
        for (var j = 0; j < k; j++) { var o = pick[j] * z, t = j * z; for (var e = 0; e < z; e++) A[t + e] = M[o + e]; }
        send(ats[a], Math.max(z, k * z));
      }
      if (!old || old.length < k) old = new Uint32Array(Math.max(16, k * 2)); for (i = 0; i < k; i++) old[i] = pick[i]; old.n = k; return old;
    }
    var lbuf = new Uint32Array(1024);
    function pick(m, s, far, cx, cy, cz) {
      var pl = F.planes, X = s.X, n = s.n, i, k, c = s.c, inside = true, q;
      if (m.userData.cullFar) far = Math.min(far, m.userData.cullFar * (K.quality ? K.quality.view : 1));
      var dc = Math.hypot(c.x - cx, c.y - cy, c.z - cz), lo = s.band ? s.band[0] : 0, hi = s.band ? s.band[1] : 1e9;
      if (dc - s.R > Math.min(far, hi) || dc + s.R < lo) { s.hidden = true; if (s.lod) s.lod.visible = false; return; }
      for (k = 0; k < 6; k++) { q = pl[k].normal.x * c.x + pl[k].normal.y * c.y + pl[k].normal.z * c.z + pl[k].constant; if (q < -s.R) { s.hidden = true; if (s.lod) s.lod.visible = false; return; } if (q < s.R) inside = false; }
      if (dc + s.R > far || (s.band && (dc - s.R < lo || dc + s.R > hi))) inside = false;
      var ld2 = s.lod ? s.d2 * (K.quality ? K.quality.detail * K.quality.detail : 1) : 1e30, out = 0, lout = 0;
      if (s.lod && lbuf.length < n) lbuf = new Uint32Array(n * 2);
      if (inside && !s.lod) { for (i = 0; i < n; i++) buf[i] = i; out = n; }
      else for (i = 0; i < n; i++) {
        var x = X[i * 4], y = X[i * 4 + 1], z = X[i * 4 + 2], r = X[i * 4 + 3], dx = x - cx, dy = y - cy, dz = z - cz, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > (far + r) * (far + r) || (s.band && (d2 < lo * lo || d2 >= hi * hi))) continue;
        if (!inside) { for (k = 0; k < 6; k++) { var P = pl[k]; if (P.normal.x * x + P.normal.y * y + P.normal.z * z + P.constant < -r) break; } if (k < 6) continue; }
        if (d2 > ld2) lbuf[lout++] = i; else buf[out++] = i;
      }
      s.hidden = out === 0;
      if (out) { s.idx = fill(s.S.map(at0), s.S, buf, out, s.idx); m.count = s.out = out; for (i = 0; i < s.S.length; i++) s.S[i].v = s.S[i].at.version; }
      if (s.lod) { s.lod.visible = lout > 0; if (lout) { s.lidx = fill(s.lod.instanceColor ? [s.lod.instanceMatrix, s.lod.instanceColor] : [s.lod.instanceMatrix], s.S, lbuf, lout, s.lidx); s.lod.count = lout; } }
    }
    function at0(x) { return x.at; }
    function shown(m) { for (var p = m.parent; p; p = p.parent) if (!p.visible) return false; return true; }
    return {
      get managed() { return list.length; },
      update: function () {
        frames++; var now = performance.now(), i, k, fresh = false; if (now - scan > 500) { scan = now; k = list.length; scene.traverse(visit); fresh = list.length > k; }
        watch.forEach(function (w, m) {
          if (m.__cull || m.userData.noCull) { watch.delete(m); return; }
          if (w.hit || m.instanceMatrix.version !== w.v || (m.instanceColor ? m.instanceColor.version : -1) !== w.c || m.count !== w.n) { watch.delete(m); m.userData.noCull = true; return; }
          if (frames - w.t > 10 && now - w.ms > 1500) { watch.delete(m); manage(m); fresh = true; }
        });
        if (!list.length) return;
        for (i = list.length - 1; i >= 0; i--) {
          var m = list[i], s = m.__cull, e = m.matrixWorld.elements, w0 = s.wm, off = false;
          if (m.count !== s.out) { var wc = m.count; release(m); m.count = wc; continue; }   // the world set its own count
          for (k = 0; k < s.S.length; k++) if (s.S[k].at.version !== s.S[k].v) off = true;
          if (off || e[12] !== w0[12] || e[13] !== w0[13] || e[14] !== w0[14] || e[0] !== w0[0] || e[5] !== w0[5] || e[10] !== w0[10] || e[2] !== w0[2]) release(m);
        }
        camera.updateWorldMatrix(true, false); var ce = camera.matrixWorld.elements, moved = fresh || Math.abs(camera.projectionMatrix.elements[5] - last[16]) > 1e-4;
        for (i = 0; i < 16 && !moved; i++) if (Math.abs(ce[i] - last[i]) > 1e-4) moved = true;
        if (!moved && frames % 8) return;
        last.set(ce); last[16] = camera.projectionMatrix.elements[5];
        PM.copy(camera.matrixWorld).invert().premultiply(camera.projectionMatrix); F.setFromProjectionMatrix(PM);
        for (i = 0; i < list.length; i++) if (shown(list[i])) pick(list[i], list[i].__cull, camera.far, ce[12], ce[13], ce[14]);
      }
    };
  };
  /* the card remembers one set of buffers for each geometry object. Many instanced sets (the same tree in every forest
     tile) share one, and so made it learn the set anew at each draw: every set gets a geometry object of its own over the
     very same data */
  LG.ownGeo = function (scene) {
    var seen = new Set(); scene.traverse(function (o) { if (!o.isInstancedMesh) return; if (seen.has(o.geometry)) o.geometry = LG.ownGeo.of(o.geometry); else seen.add(o.geometry); });
  };
  LG.ownGeo.of = function (g) {
    var h = new THREE.BufferGeometry(); for (var k in g.attributes) h.attributes[k] = g.attributes[k];
    h.index = g.index; h.groups = g.groups; h.drawRange = g.drawRange; h.morphAttributes = g.morphAttributes; h.morphTargetsRelative = g.morphTargetsRelative; h.boundingSphere = g.boundingSphere; h.boundingBox = g.boundingBox; h.userData = g.userData; h.name = g.name; h.lgOf = g.lgOf || g; return h;
  };
  /* three.js describes the buffers of every instanced set to the graphics card again on each draw, although the card
     remembers them (a "vertex array"): thousands of calls in each frame that change nothing. Here a call that repeats
     what is already set is left out; the picture cannot change. The joints of a figure are written into their texture
     in place instead of making the texture anew. */
  LG.quietGL = function (gl) {
    if (gl.lgQuiet || typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) return; gl.lgQuiet = true;
    var P = WebGL2RenderingContext.prototype, AB = gl.ARRAY_BUFFER, EB = gl.ELEMENT_ARRAY_BUFFER, T2 = gl.TEXTURE_2D, vao = null, want, real, unit = -1, units = [];
    var known = new WeakMap(), texs = new WeakMap(), count = LG.quietGL.n = { sent: 0, kept: 0 };
    function sync() { if (want !== real) { P.bindBuffer.call(gl, AB, want); real = want; } }
    function reset() { vao = null; want = real = undefined; unit = -1; units = []; known = new WeakMap(); texs = new WeakMap(); }
    gl.canvas.addEventListener('webglcontextrestored', reset, true);
    gl.bindVertexArray = function (v) { P.bindVertexArray.call(gl, v); vao = v ? known.get(v) : null; if (v && !vao) known.set(v, vao = { a: [], d: [], e: undefined }); };
    gl.bindBuffer = function (t, b) {
      if (t === AB) { want = b; if (real === undefined) sync(); return; }
      if (t === EB && vao) { if (vao.e === b) return; vao.e = b; }
      P.bindBuffer.call(gl, t, b);
    };
    ['bufferData', 'bufferSubData', 'getBufferSubData', 'getBufferParameter'].forEach(function (k) { gl[k] = function (t) { if (t === AB) sync(); return P[k].apply(gl, arguments); }; });
    gl.deleteBuffer = function (b) { if (b === want) want = null; if (b === real) real = null; if (vao && vao.e === b) vao.e = undefined; P.deleteBuffer.call(gl, b); };
    function pointer(k, whole) {
      gl[k] = function (i, n, type, c, d, e) {
        var norm = whole ? 2 : c ? 1 : 0, st = whole ? c : d, off = whole ? d : e, q = vao && vao.a[i];
        if (q && q.b === want && q.n === n && q.t === type && q.k === norm && q.s === st && q.o === off) { count.kept++; return; }
        sync(); count.sent++; if (vao) vao.a[i] = { b: want, n: n, t: type, k: norm, s: st, o: off };
        if (whole) P[k].call(gl, i, n, type, c, d); else P[k].call(gl, i, n, type, c, d, e);
      };
    }
    pointer('vertexAttribPointer', false); pointer('vertexAttribIPointer', true);
    gl.vertexAttribDivisor = function (i, n) { if (vao) { if (vao.d[i] === n) return; vao.d[i] = n; } P.vertexAttribDivisor.call(gl, i, n); };
    gl.activeTexture = function (u) { unit = u; P.activeTexture.call(gl, u); };
    gl.bindTexture = function (t, x) { if (t === T2 && unit >= 0) units[unit] = x; P.bindTexture.call(gl, t, x); };
    function info(t) { var x = t === T2 && unit >= 0 ? units[unit] : null; if (!x) return null; var q = texs.get(x); if (!q) texs.set(x, q = { p: {}, w: 0 }); return q; }
    gl.texParameteri = function (t, k, v) { var q = info(t); if (q) { if (q.p[k] === v) return; q.p[k] = v; } P.texParameteri.call(gl, t, k, v); };
    gl.texParameterf = function (t, k, v) { var q = info(t); if (q) q.p[k] = undefined; P.texParameterf.call(gl, t, k, v); };
    gl.texImage2D = function (t, level, inner, w, h, border, format, type, data) {
      var q = info(t);
      if (q) {
        var small = arguments.length === 9 && level === 0 && type === gl.FLOAT && w <= 64 && h <= 64 && data && data.BYTES_PER_ELEMENT === 4;
        if (small && q.w === w && q.h === h && q.i === inner && q.f === format) { P.texSubImage2D.call(gl, t, 0, 0, 0, w, h, format, type, data); return; }
        if (level === 0) { q.w = small ? w : 0; q.h = h; q.i = inner; q.f = format; }
      }
      return P.texImage2D.apply(gl, arguments);
    };
  };
  LG.Cull = (function () {
    var FP = THREE.Frustum.prototype, sphereTest = FP.intersectsObject, api = { on: true, runs: 0, sets: 0 };
    FP.intersectsObject = function (o) {
      if (!test.call(this, o)) return false;
      if (api.pass === 1 && o.material && o.material.userData.lgFirst) F.list[F.n++] = o;
      return true;
    };
    function test(o) {
      var c = o.userData.lgCull, ld = o.userData.lgRuns;
      if (ld) { ld = ld[api.pass]; if (ld.done) ld.n = 0; ld.done = true; return ld.n > 0; }     // the pieces of one mesh, drawn together
      if (!c) return sphereTest.call(this, o);
      if (!c.inst && !c.run && !sphereTest.call(this, o)) return false;
      if (!c.seen || !api.on) { c.seen = true; return true; }   // drawn once as before, so its buffers upload with the first frames
      if (!boxTest(this.planes, c.inst ? instBox(o, c) : c, o.matrixWorld.elements)) { if (c.occ && api.pass === 1) c.occ.gone = api.frame; return false; }
      if (c.occ && api.pass && c.occ.hid && (api.pass === 1 || c.occ.room)) return false;
      if (c.lead && api.merge) {
        var r = c.lead[api.pass], g = o.geometry.drawRange; if (r.done) { r.done = false; r.n = 0; }
        if (r.n && r.s[r.n - 1] + r.c[r.n - 1] === g.start) r.c[r.n - 1] += g.count; else { r.s[r.n] = g.start; r.c[r.n] = g.count; r.n++; }
        return false;
      }
      return true;
    }
    /* the pieces of a split mesh share one material and one set of buffers and are drawn in their own order, so those in
       view go to the graphics card as one call: neighbours joined, the rest as a list. Same triangles, same order. */
    function lead(o, parts) {
      var m = new THREE.Mesh(share(o.geometry), o.material), p0 = parts[0]; m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder; m.matrixAutoUpdate = false; m.name = o.name;
      if (p0.geometry.index) m.geometry.setIndex(p0.geometry.index);
      m.userData._ws = p0.userData._ws; m.userData.lgRuns = [0, 1, 2].map(function () { return { n: 0, s: [], c: [], done: true }; });
      parts.forEach(function (p) { p.userData.lgCull.lead = m.userData.lgRuns; }); o.add(m);
    }
    /* leaves and grass are cut out of cards that lie many deep. Their nearest surface is laid down first with a shader that
       does nothing but the cut-out. In the full pass only the fragments at exactly that depth are worked out, so the light
       is paid for once per pixel, for the leaf that is really seen, and never for the empty parts of a card. */
    var F = { on: true, list: [], n: 0, mats: new Map() };
    api.F = F;
    function firstMat(m) {
      var f = F.mats.get(m); if (f) return f;
      f = new THREE.MeshStandardMaterial({ vertexColors: m.vertexColors, map: m.map, alphaTest: m.alphaTest, side: m.side, roughness: 1 }); f.name = 'leaf-first';
      f.defines = m.defines; f.colorWrite = false;
      f.onBeforeCompile = function (sh, r) {
        m.onBeforeCompile.call(m, sh, r);              // the same vertex program, so both passes find the very same depth
        sh.fragmentShader = 'uniform sampler2D map;\nvarying vec2 vUv;\nvoid main() { vec2 ld = fwidth(vUv)*' + m.userData.lgFirst + '; float a = texture2D(map, vUv).a*(1.0 + clamp(log2(max(ld.x, ld.y)), 0.0, 5.0)*0.28); if (a < ALPHATEST) discard; gl_FragColor = vec4(0.0); }';
      };
      f.customProgramCacheKey = function () { return m.customProgramCacheKey() + 'first'; };
      F.mats.set(m, f); return f;
    }
    function leavesFirst(stage) {
      var seen = new Set(), g = new THREE.BufferGeometry(), root = LG.world || stage.scene, add = [];
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
      // stand-ins, never drawn, so these small shaders are prepared with all the others
      stage.scene.traverse(function (o) {
        if (!o.isMesh || !o.material || !o.material.userData || !o.material.userData.lgFirst) return;
        var k = o.material.id + (o.isInstancedMesh ? 'i' : '') + (o.instanceColor ? 'c' : ''); if (seen.has(k)) return; seen.add(k);
        var q = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, firstMat(o.material), 1) : new THREE.Mesh(o.geometry, firstMat(o.material));
        if (o.instanceColor) q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3), 3); q.receiveShadow = o.receiveShadow; q.visible = false; q.name = 'leaf-first'; add.push(q);
      });
      add.forEach(function (q) { root.add(q); });
      var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); m.frustumCulled = false; m.renderOrder = -999; m.name = 'leaves-first'; m.castShadow = m.receiveShadow = false;
      m.onBeforeRender = function (R, sc, cam) {
        if (cam !== stage.camera || !F.on || sc.overrideMaterial) return;
        for (var i = 0; i < F.n; i++) { var o = F.list[i], om = o.material; om.depthFunc = THREE.EqualDepth; om.depthWrite = false; F.eq = true; if (o.isInstancedMesh && !o.count) continue; o.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, o.matrixWorld); R.renderBufferDirect(cam, sc, o.geometry, firstMat(o.material), o, null); }
      };
      root.add(m); if (LG.Env && LG.Env.noReflect) LG.Env.noReflect(m);
    }
    /* what stands behind walls, houses and hills. After the solid things of the main picture are drawn, the graphics
       card is asked for every piece's box: would a single pixel of it pass the depth test? (an occlusion query, read a
       frame or two later, so nothing waits). A piece that would not is left out of the main picture until it would.
       Pieces within 35 m, and pieces that just turned into view, are always drawn; while the camera moves the boxes
       are grown, so a corner never shows an empty place behind it. Shadows are never affected. */
    api.pass = 0; api.frame = 0;
    var O = { list: [], free: [], wait: [], last: new THREE.Vector3(), at: 0, v: 0, mesh: null, gl: null, U: null, prog: null, P: new THREE.Vector3(), late: 0 };
    function occluder(o, c, room) { c.occ = { o: o, c: c, room: room, hid: false, miss: 0, gone: 0, busy: false, b: null }; O.list.push(c.occ); }
    /* where everything stands: what is hidden is left alone until it shows again, and what has not moved since the
       last frame is not worked out anew (same numbers as three's own way) */
    var own = THREE.Object3D.prototype.updateMatrixWorld;
    function place(o, force) {
      if (o.matrixAutoUpdate) {
        var p = o.position, q = o.quaternion, s = o.scale, l = o.lgAt;
        if (!l) { l = o.lgAt = new Float64Array(10); l[0] = NaN; }
        if (l[0] !== p.x || l[1] !== p.y || l[2] !== p.z || l[3] !== q._x || l[4] !== q._y || l[5] !== q._z || l[6] !== q._w || l[7] !== s.x || l[8] !== s.y || l[9] !== s.z) {
          l[0] = p.x; l[1] = p.y; l[2] = p.z; l[3] = q._x; l[4] = q._y; l[5] = q._z; l[6] = q._w; l[7] = s.x; l[8] = s.y; l[9] = s.z; o.updateMatrix();
        }
      }
      if (o.lgIn !== o.parent) { o.lgIn = o.parent; force = true; }
      if (o.matrixWorldNeedsUpdate || force) {
        if (o.parent === null) o.matrixWorld.copy(o.matrix); else o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
        o.matrixWorldNeedsUpdate = false; force = true;
      }
      for (var c = o.children, i = 0, n = c.length; i < n; i++) {
        var k = c[i];
        if (!k.visible) { k.lgStale = true; continue; }
        var f = force || k.lgStale === true; if (k.lgStale) k.lgStale = false;
        if (k.updateMatrixWorld === own) place(k, f); else k.updateMatrixWorld(f);
      }
    }
    api.occlusion = function (stage) {
      var R = stage.renderer, gl = R.getContext(), b0 = stage.scene.onBeforeRender, sh = R.shadowMap.render, rb = R.renderBufferDirect, MD = gl.getExtension('WEBGL_multi_draw'), mc = new Int32Array(512), ms = new Int32Array(512);
      if (api.merge) return; api.merge = true; LG.quietGL(gl); LG.ownGeo(stage.scene);
      stage.scene.updateMatrixWorld = function (force) { place(this, force); };
      // which picture is being gathered: 1 the player's own view, 2 a mirror, 0 shadows
      stage.scene.onBeforeRender = function (r, sc, cam) { b0.apply(this, arguments); if (F.eq) { F.eq = false; F.mats.forEach(function (f, m) { m.depthFunc = THREE.LessEqualDepth; m.depthWrite = true; }); } if (cam === stage.camera) { api.pass = 1; F.n = 0; if (O.mesh && !sc.overrideMaterial) { O.ask = true; api.frame++; read(); } } else api.pass = cam.isPerspectiveCamera ? 2 : 0; };
      R.shadowMap.render = function () { api.pass = 0; return sh.apply(this, arguments); };
      R.renderBufferDirect = function (cam, sc, g, m, o) {
        var q = o.userData.lgRuns; api.live = g === o.geometry;                  // while shaders are being prepared nothing may be drawn: the kit hands over an empty shape
        if (!q || !api.live) return rb.apply(R, arguments);
        q = q[cam === stage.camera ? 1 : cam.isPerspectiveCamera ? 2 : 0]; if (!q.n) return;
        g.setDrawRange(q.s[0], q.c[0]); rb.apply(R, arguments); if (q.n < 2) return;
        var X = g.index && g.index.array, T = X ? X.BYTES_PER_ELEMENT === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT : 0, b = X ? X.BYTES_PER_ELEMENT : 1, k = 0, i;
        for (i = 1; i < q.n; i++) {
          if (!MD) { if (X) gl.drawElements(gl.TRIANGLES, q.c[i], T, q.s[i] * b); else gl.drawArrays(gl.TRIANGLES, q.s[i], q.c[i]); continue; }
          mc[k] = q.c[i]; ms[k] = q.s[i] * b; k++;
          if (k === 512 || i === q.n - 1) { if (X) MD.multiDrawElementsWEBGL(gl.TRIANGLES, mc, 0, T, ms, 0, k); else MD.multiDrawArraysWEBGL(gl.TRIANGLES, ms, 0, mc, 0, k); k = 0; }
        }
      };
      if (gl.createQuery) leavesFirst(stage);
      if (!gl.createQuery || !O.list.length) return;
      O.gl = gl;
      var g = new THREE.BoxGeometry(2, 2, 2), m = new THREE.ShaderMaterial({ uniforms: {}, vertexShader: 'uniform vec3 qC, qH; void main() { gl_Position = projectionMatrix * viewMatrix * vec4(qC + position * qH, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }', side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: true });
      m.colorWrite = false; m.name = 'occlusion';
      var q = O.mesh = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = -1000; q.name = 'occlusion'; q.castShadow = q.receiveShadow = false;
      q.onAfterRender = function (r, sc, cam) { if (cam === stage.camera && O.ask && api.live) { O.ask = false; ask(r, cam); } };
      (LG.world || stage.scene).add(q); if (LG.Env && LG.Env.noReflect) LG.Env.noReflect(q);
    };
    function read() {
      var gl = O.gl;
      while (O.wait.length && gl.getQueryParameter(O.wait[0].q, gl.QUERY_RESULT_AVAILABLE)) {
        var w = O.wait.shift(), e = w.e; e.busy = false; O.free.push(w.q);
        if (gl.getQueryParameter(w.q, gl.QUERY_RESULT)) { e.miss = 0; e.hid = false; } else if (++e.miss > 2) e.hid = true;
      }
      O.late = O.wait.length > 4000 ? O.late + 1 : 0;
      if (O.late) O.list.forEach(function (e) { e.hid = false; e.miss = 0; });      // answers are not coming: draw everything
    }
    function world(e) {
      var c = e.c, m = e.o.matrixWorld.elements;
      return e.b = [m[0] * c.x + m[4] * c.y + m[8] * c.z + m[12], m[1] * c.x + m[5] * c.y + m[9] * c.z + m[13], m[2] * c.x + m[6] * c.y + m[10] * c.z + m[14],
        Math.abs(m[0]) * c.hx + Math.abs(m[4]) * c.hy + Math.abs(m[8]) * c.hz, Math.abs(m[1]) * c.hx + Math.abs(m[5]) * c.hy + Math.abs(m[9]) * c.hz, Math.abs(m[2]) * c.hx + Math.abs(m[6]) * c.hy + Math.abs(m[10]) * c.hz, m[12], m[13], m[14]];
    }
    function ask(r, cam) {
      var gl = O.gl, now = performance.now() / 1000, C = O.P.setFromMatrixPosition(cam.matrixWorld), dt = Math.min(0.2, Math.max(0.004, now - O.at)), jump = C.distanceTo(O.last);
      O.at = now; O.last.copy(C); O.v += (Math.min(40, jump / dt) - O.v) * (jump / dt > O.v ? 0.6 : 0.1);
      var cut = jump > 6, prog = gl.getParameter(gl.CURRENT_PROGRAM);
      if (cut) { O.v = 0; O.list.forEach(function (e) { e.hid = false; e.miss = 0; }); return; }       // the camera was moved elsewhere: start afresh
      if (O.wait.length > 4000) return;
      if (O.prog !== prog) { O.prog = prog; O.U = [gl.getUniformLocation(prog, 'qC'), gl.getUniformLocation(prog, 'qH')]; }
      var T = gl.ANY_SAMPLES_PASSED, grow = Math.min(0.2, O.v * 0.03);
      for (var i = 0; i < O.list.length; i++) {
        var e = O.list[i], b = e.b, mw = e.o.matrixWorld.elements;
        if (!b || b[6] !== mw[12] || b[7] !== mw[13] || b[8] !== mw[14]) b = world(e);          // something carried or moving keeps its true place
        if (e.gone >= api.frame - 1) { e.hid = false; e.miss = 0; continue; }                   // outside the view: drawn at once when it turns in
        if (e.busy || (!e.hid && (i + api.frame) % 4)) continue;
        var dx = Math.max(0, Math.abs(C.x - b[0]) - b[3]), dy = Math.max(0, Math.abs(C.y - b[1]) - b[4]), dz = Math.max(0, Math.abs(C.z - b[2]) - b[5]), d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d < 35) { e.hid = false; e.miss = 0; continue; }
        var a = e.room ? 0.02 : 0.3 + d * grow, q = O.free.pop() || gl.createQuery();
        gl.uniform3f(O.U[0], b[0], b[1], b[2]); gl.uniform3f(O.U[1], b[3] + a, b[4] + a, b[5] + a);
        gl.beginQuery(T, q); gl.drawElements(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0); gl.endQuery(T);
        e.busy = true; O.wait.push({ q: q, e: e });
      }
    }
    api.O = O;
    // c: centre (x,y,z) and half size (hx,hy,hz) in the mesh's own space
    function boxTest(pl, c, e) {
      if (!c || c.hx < 0) return false;
      var x = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12], y = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13], z = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14];
      for (var i = 0; i < 6; i++) {
        var n = pl[i].normal, r = Math.abs(n.x * e[0] + n.y * e[1] + n.z * e[2]) * c.hx + Math.abs(n.x * e[4] + n.y * e[5] + n.z * e[6]) * c.hy + Math.abs(n.x * e[8] + n.y * e[9] + n.z * e[10]) * c.hz;
        if (n.x * x + n.y * y + n.z * z + pl[i].constant < -r - 0.05) return false;
      }
      return true;
    }
    function set(c, x0, y0, z0, x1, y1, z1, pad) { c.x = (x0 + x1) / 2; c.y = (y0 + y1) / 2; c.z = (z0 + z1) / 2; c.hx = (x1 - x0) / 2 + pad; c.hy = (y1 - y0) / 2 + pad; c.hz = (z1 - z0) / 2 + pad; return c; }
    function sway(g) { var a = g.attributes.sway, m = 0; if (a) for (var i = 0; i < a.count; i++) m = Math.max(m, Math.abs(a.array[i])); return m * 0.5; }   // the wind moves a vertex by at most 0.3 of its sway
    function instBox(o, c) {
      var im = o.instanceMatrix, n = o.count;
      if (c.v === im.version && c.n === n) return c;
      c.v = im.version; c.n = n;
      var a = im.array, b = c.g, x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
      for (var i = 0, k = 0; i < n; i++, k += 16) {
        var m0 = a[k], m1 = a[k + 1], m2 = a[k + 2], m4 = a[k + 4], m5 = a[k + 5], m6 = a[k + 6], m8 = a[k + 8], m9 = a[k + 9], m10 = a[k + 10];
        if (m0 === 0 && m1 === 0 && m2 === 0 && m4 === 0 && m5 === 0 && m6 === 0 && m8 === 0 && m9 === 0 && m10 === 0) continue;
        var x = m0 * b.x + m4 * b.y + m8 * b.z + a[k + 12], y = m1 * b.x + m5 * b.y + m9 * b.z + a[k + 13], z = m2 * b.x + m6 * b.y + m10 * b.z + a[k + 14];
        var hx = Math.abs(m0) * b.hx + Math.abs(m4) * b.hy + Math.abs(m8) * b.hz, hy = Math.abs(m1) * b.hx + Math.abs(m5) * b.hy + Math.abs(m9) * b.hz, hz = Math.abs(m2) * b.hx + Math.abs(m6) * b.hy + Math.abs(m10) * b.hz;
        if (x - hx < x0) x0 = x - hx; if (x + hx > x1) x1 = x + hx; if (y - hy < y0) y0 = y - hy; if (y + hy > y1) y1 = y + hy; if (z - hz < z0) z0 = z - hz; if (z + hz > z1) z1 = z + hz;
      }
      if (x0 === Infinity) { c.hx = -1; return c; }
      return set(c, x0, y0, z0, x1, y1, z1, 0.02);
    }
    function geoBox(g, extra) { if (!g.boundingBox) g.computeBoundingBox(); var b = g.boundingBox; return set({}, b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z, sway(g) + (extra || 0) + 0.01); }
    // an instanced set (extra: how far its shader moves a vertex, in the geometry's own units)
    api.inst = function (o, extra) { o.userData.lgCull = { inst: true, g: geoBox(o.geometry, extra), v: -1, n: -1 }; o.frustumCulled = true; api.sets++; return o; };
    api.mesh = function (o) { o.userData.lgCull = geoBox(o.geometry); return o; };
    function part(o, g, box) {
      var m = new THREE.Mesh(g, o.material); m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder; m.matrixAutoUpdate = false;
      m.name = o.name; box.run = true; m.userData.lgCull = box; o.add(m); api.runs++;
      // the water passes choose by the size of the whole mesh, as before
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      o.updateWorldMatrix(true, false); var s = o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld); m.userData._ws = { s: s, r1: s.radius };
      if ((o.geometry.attributes.surf && g.drawRange.count >= 900) || o === LG.terrainMesh) occluder(m, box, !!o.userData.room);
      return m;
    }
    function share(g) { var h = new THREE.BufferGeometry(); for (var k in g.attributes) h.setAttribute(k, g.attributes[k]); if (g.index && g.userData.welded) h.setIndex(g.index); h.boundingSphere = g.boundingSphere; h.boundingBox = g.boundingBox; return h; }
    // the whole mesh stays in the scene (its children follow its visibility) on a layer no camera draws
    function retire(o) { o.layers.set(31); }
    // a big merged mesh: consecutive runs of about `size` metres, never under `min` triangles
    api.split = function (o, size, min) {
      var g = o.geometry, p = g.attributes.position.array, X = g.index && g.index.array, n = X ? X.length : g.attributes.position.count, B = 192 * 3, runs = [], cur = null, pad = sway(g) + 0.01;
      for (var s = 0; s < n; s += B) {
        var e = Math.min(n, s + B), b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
        for (var i = s; i < e; i++) for (var k = 0; k < 3; k++) { var q = p[(X ? X[i] : i) * 3 + k]; if (q < b[k]) b[k] = q; if (q > b[k + 3]) b[k + 3] = q; }
        if (cur) {
          var u = [0, 1, 2].map(function (j) { return Math.min(cur.b[j], b[j]); }).concat([3, 4, 5].map(function (j) { return Math.max(cur.b[j], b[j]); }));
          if (cur.n < min * 3 || n - s < min * 3 || Math.max(u[3] - u[0], u[4] - u[1], u[5] - u[2]) <= size) { cur.b = u; cur.n = e - cur.s; continue; }
        }
        runs.push(cur = { s: s, n: e - s, b: b });
      }
      var parts = runs.map(function (r) { var h = share(g); h.setDrawRange(r.s, r.n); return part(o, h, set({}, r.b[0], r.b[1], r.b[2], r.b[3], r.b[4], r.b[5], pad)); });
      if (parts.length > 1) lead(o, parts);
      retire(o); return o;
    };
    // a height field (an indexed grid that never overlaps itself): square tiles
    api.grid = function (o, k) {
      var g = o.geometry, ix = g.index.array, p = g.attributes.position.array, N = Math.round(Math.sqrt(g.attributes.position.count)), Q = N - 1, S = Math.ceil(Q / k), all = new Uint32Array(Q * Q * 6), at = 0, list = [];
      if (N * N !== g.attributes.position.count || ix.length !== Q * Q * 6) return o;
      for (var tz = 0; tz < k; tz++) for (var tx = 0; tx < k; tx++) {
        var z1 = Math.min(Q, (tz + 1) * S), x1 = Math.min(Q, (tx + 1) * S), out = new Uint32Array(Math.max(0, z1 - tz * S) * Math.max(0, x1 - tx * S) * 6), w = 0, b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
        if (!out.length) continue;
        for (var z = tz * S; z < z1; z++) for (var x = tx * S; x < x1; x++) for (var j = 0; j < 6; j++) out[w++] = ix[(z * Q + x) * 6 + j];
        for (j = 0; j < w; j++) for (var c = 0; c < 3; c++) { var v = p[out[j] * 3 + c]; if (v < b[c]) b[c] = v; if (v > b[c + 3]) b[c + 3] = v; }
        all.set(out, at); list.push([at, w, b]); at += w;
      }
      // all tiles in one index list, so tiles side by side in it are drawn as one
      var ib = new THREE.BufferAttribute(all, 1), ps = list.map(function (t) { var h = share(g), b = t[2]; h.setIndex(ib); h.setDrawRange(t[0], t[1]); return part(o, h, set({}, b[0], b[1], b[2], b[3], b[4], b[5], 0.01)); });
      lead(o, ps);
      retire(o); return o;
    };
    // everything standing in the world once it is built
    api.world = function (world) {
      // the instanced shapes (trees, stones, street furniture) and the rest that was built triangle by triangle
      world.traverse(function (o) { if (o.isMesh && !o.isSkinnedMesh && o.geometry && o.geometry.attributes && !o.geometry.index) LG.weld(o.geometry); });
      var L = []; world.traverse(function (o) { if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !o.userData.lgCull && o.geometry && o.geometry.attributes.surf && o.frustumCulled && !Array.isArray(o.material) && !o.material.transparent) L.push(o); });
      function still(o) { return (!o.matrixAutoUpdate || o.userData.room) && (!o.geometry.index || o.geometry.userData.welded) && o.geometry.boundingSphere && o.onBeforeRender === THREE.Object3D.prototype.onBeforeRender; }
      function big(o) { return still(o) && (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) > 36000 && (o.userData.room || o.geometry.boundingSphere.radius > 25); }
      // three.js draws equally distant meshes of one material in the order they were made, and where two surfaces lie in
      // the same plane that order decides which one shows. The runs are made after everything else, so every standing
      // mesh that shares a material with a split one goes through the same step, in the original order
      var M = new Set(); L.forEach(function (o) { if (big(o)) M.add(o.material); });
      L.sort(function (a, b) { return a.id - b.id; });
      L.forEach(function (o) { if (big(o)) api.split(o, o.userData.room ? 16 : Math.max(24, o.geometry.boundingSphere.radius / 5), o.userData.room ? 2000 : 3000); else if (still(o) && M.has(o.material)) api.split(o, Infinity, 1); else api.mesh(o); });
      if (LG.terrainMesh) api.grid(LG.terrainMesh, 8);
    };
    return api;
  })();

  /* ---------------------------------------------------------------- geometry helpers */
  /* lathe from [[radius, y], ...] */
  LG.lathe = function (pts, seg, phiLen) {
    var v = pts.map(function (p) { return new THREE.Vector2(Math.max(0.0001, p[0]), p[1]); });
    return new THREE.LatheGeometry(v, seg || 16, 0, phiLen || Math.PI * 2);
  };
  /* a Nagara temple tower (shikhara): plan with offset projections (rathas), curving profile,
     horizontal ridges (bhumi). h = height, r = base half-width, o: {rathas:2, ridges:9, curve:1.6, seg:6} */
  LG.tower = function (h, r, o) {
    o = o || {};
    var rathas = o.rathas == null ? 2 : o.rathas, ridges = o.ridges || 9, curve = o.curve || 1.6, rings = o.rings || 40, top = o.top == null ? 0.34 : o.top;
    // plan polygon: square with stepped projections on each side
    var plan = [];
    for (var side = 0; side < 4; side++) {
      var steps = rathas * 2 + 1;
      for (var s = 0; s <= steps; s++) {
        var u = s / steps * 2 - 1;  // -1..1 along the side
        var a = Math.abs(u), off = 0;
        for (var k = 0; k < rathas; k++) if (a < 1 - (k + 1) / (rathas + 1)) off += 0.07;
        var px = u, pz = 1 + off;
        // corner chamfer
        if (a > 0.92) pz -= (a - 0.92) * 0.5;
        var ang = side * Math.PI / 2, ca = Math.cos(ang), sa = Math.sin(ang);
        plan.push([px * ca - pz * sa, px * sa + pz * ca]);
      }
    }
    var np = plan.length, pos = [], idx = [];
    for (var i = 0; i <= rings; i++) {
      var t = i / rings, y = t * h;
      var prof = 1 - (1 - top) * Math.pow(t, curve);
      var rid = Math.pow(Math.abs(Math.sin(t * ridges * Math.PI)), 6) * 0.045 * (1 - t * 0.6);
      var rr = r * (prof + rid);
      for (var j = 0; j <= np; j++) { var q = plan[j % np]; pos.push(q[0] * rr, y, q[1] * rr); }
    }
    for (i = 0; i < rings; i++) for (j = 0; j < np; j++) { var a0 = i * (np + 1) + j, b0 = a0 + np + 1; idx.push(a0, b0, a0 + 1, b0, b0 + 1, a0 + 1); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  /* amalaka: the ribbed stone disc that crowns a shikhara */
  LG.amalaka = function (r, h, ribs) {
    ribs = ribs || 24; var pts = [];
    var g = new THREE.SphereGeometry(r, ribs * 2, 8); g.scale(1, h / r, 1);
    var p = g.attributes.position;
    for (var i = 0; i < p.count; i++) { var x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x); var k = 1 + Math.pow(Math.abs(Math.cos(a * ribs / 2)), 3) * 0.08; p.setX(i, x * k); p.setZ(i, z * k); }
    g.computeVertexNormals(); return g;
  };
  /* swept tube along points with radius function */
  LG.tube = function (pts, rf, seg, radial) {
    var curve = new THREE.CatmullRomCurve3(pts.map(function (p) { return p.isVector3 ? p : new V3(p[0], p[1], p[2]); }));
    seg = seg || 64; radial = radial || 10;
    var frames = curve.computeFrenetFrames(seg, false), pos = [], idx = [], P = new V3();
    for (var i = 0; i <= seg; i++) {
      var t = i / seg; curve.getPointAt(t, P); var r = typeof rf === 'function' ? rf(t) : rf, N = frames.normals[i], B = frames.binormals[i];
      for (var j = 0; j <= radial; j++) { var a = j / radial * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(P.x + r * (c * N.x + s * B.x), P.y + r * (c * N.y + s * B.y), P.z + r * (c * N.z + s * B.z)); }
    }
    for (i = 0; i < seg; i++) for (j = 0; j < radial; j++) { var a0 = i * (radial + 1) + j, b0 = a0 + radial + 1; idx.push(a0, a0 + 1, b0, b0, a0 + 1, b0 + 1); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  /* onion / bulbous dome (chhatri) */
  LG.dome = function (r, h, seg, finial) {
    var pts = [], n = 14;
    for (var i = 0; i <= n; i++) { var t = i / n; var rr = r * Math.sin(Math.PI * (0.08 + t * 0.92)) * (1 + 0.18 * Math.sin(t * Math.PI) * (t < 0.6 ? 1 : 0)); pts.push([rr * (1 - t * 0.05), t * h]); }
    pts[n][0] = 0.0001;
    return LG.lathe(pts, seg || 16);
  };
  /* a cusped (multifoil) arch outline extruded: w wide, h tall, depth d */
  LG.archGeo = function (w, h, d, lobes) {
    lobes = lobes || 5;
    var sh = new THREE.Shape(), hw = w / 2, spring = h - hw;
    sh.moveTo(-hw - 0.4, 0); sh.lineTo(-hw - 0.4, h + 0.5); sh.lineTo(hw + 0.4, h + 0.5); sh.lineTo(hw + 0.4, 0); sh.lineTo(hw + 0.4, 0);
    var hole = new THREE.Path(); hole.moveTo(-hw, 0); hole.lineTo(-hw, spring);
    for (var i = 0; i <= lobes * 6; i++) {
      var t = i / (lobes * 6), a = Math.PI - t * Math.PI;
      var lob = Math.abs(Math.sin(t * lobes * Math.PI)) * 0.1 * w;
      var rr = hw - lob * 0.5; var peak = 1 + 0.25 * (1 - Math.abs(t - 0.5) * 2);
      hole.lineTo(Math.cos(a) * rr, spring + Math.sin(a) * rr * peak);
    }
    hole.lineTo(hw, 0); hole.lineTo(-hw, 0);
    sh.holes.push(hole);
    var g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 6 }); g.translate(0, 0, -d / 2);
    return g;
  };
  /* a box with chamfered edges: real masonry and timber never has razor edges, and the 45-degree facets catch the
     light along every arris (the single biggest cue that separates built form from grey blocks). Thin parts stay sharp. */
  var _bv = [0, 0, 0], _bu = [0, 0, 0];
  LG.box = function (w, h, d) {
    var mn = Math.min(w, h, d);
    if (mn < 0.18) return new THREE.BoxGeometry(w, h, d);
    var c = Math.min(0.06, Math.max(0.018, mn * 0.1)), X = w / 2, Y = h / 2, Z = d / 2, pos = [], nrm = [];
    // the three points of each corner: on its X, Y and Z face
    function pt(sx, sy, sz, f) { return f === 0 ? [sx * X, sy * (Y - c), sz * (Z - c)] : f === 1 ? [sx * (X - c), sy * Y, sz * (Z - c)] : [sx * (X - c), sy * (Y - c), sz * Z]; }
    function tri(a, b, e) {
      _bv[0] = b[0] - a[0]; _bv[1] = b[1] - a[1]; _bv[2] = b[2] - a[2]; _bu[0] = e[0] - a[0]; _bu[1] = e[1] - a[1]; _bu[2] = e[2] - a[2];
      var nx = _bv[1] * _bu[2] - _bv[2] * _bu[1], ny = _bv[2] * _bu[0] - _bv[0] * _bu[2], nz = _bv[0] * _bu[1] - _bv[1] * _bu[0];
      var cx = a[0] + b[0] + e[0], cy = a[1] + b[1] + e[1], cz = a[2] + b[2] + e[2];
      if (nx * cx + ny * cy + nz * cz < 0) { var t = b; b = e; e = t; nx = -nx; ny = -ny; nz = -nz; }   // convex and centred: outward = away from the middle
      var l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], e[0], e[1], e[2]); nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    }
    function quad(a, b, e, f) { tri(a, b, e); tri(a, e, f); }
    var S2 = [-1, 1], i, j;
    // the six faces
    for (i = 0; i < 2; i++) {
      var s = S2[i];
      quad(pt(s, -1, -1, 0), pt(s, 1, -1, 0), pt(s, 1, 1, 0), pt(s, -1, 1, 0));
      quad(pt(-1, s, -1, 1), pt(1, s, -1, 1), pt(1, s, 1, 1), pt(-1, s, 1, 1));
      quad(pt(-1, -1, s, 2), pt(1, -1, s, 2), pt(1, 1, s, 2), pt(-1, 1, s, 2));
    }
    // the twelve chamfers
    for (i = 0; i < 2; i++) for (j = 0; j < 2; j++) {
      var a = S2[i], b = S2[j];
      quad(pt(a, b, -1, 0), pt(a, b, 1, 0), pt(a, b, 1, 1), pt(a, b, -1, 1));   // X-Y edges along z
      quad(pt(a, -1, b, 0), pt(a, 1, b, 0), pt(a, 1, b, 2), pt(a, -1, b, 2));   // X-Z edges along y
      quad(pt(-1, a, b, 1), pt(1, a, b, 1), pt(1, a, b, 2), pt(-1, a, b, 2));   // Y-Z edges along x
    }
    // the eight corners
    for (i = 0; i < 8; i++) { var sx = i & 1 ? 1 : -1, sy = i & 2 ? 1 : -1, sz = i & 4 ? 1 : -1; tri(pt(sx, sy, sz, 0), pt(sx, sy, sz, 1), pt(sx, sy, sz, 2)); }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    return g;
  };
  LG.cyl = function (rt, rb, h, seg, open) { var g = new THREE.CylinderGeometry(rt, rb, h, seg || 12, 1, !!open); return g; };
  /* a carved pillar: square base, round fluted shaft, bracket capital */
  LG.pillar = function (b, h, r) {
    r = r || 0.22;
    b.lk = b.lk || {};
    return function (x, y, z, look, gold) {
      var L = look || { c: 0xd9b48a, s: 1, r: 0.8 };
      b.add(LG.box(r * 2.6, 0.35, r * 2.6), L, x, y + 0.175, z);
      b.add(LG.lathe([[r * 1.05, 0], [r * 1.15, 0.12], [r, 0.25], [r, h * 0.3], [r * 1.18, h * 0.33], [r * 1.18, h * 0.38], [r * 0.92, h * 0.42], [r * 0.95, h * 0.78], [r * 1.25, h * 0.84], [r * 1.25, h * 0.88], [r * 0.9, h * 0.92]], 10), L, x, y + 0.35, z);
      b.add(LG.box(r * 3.4, 0.22, r * 1.4), L, x, y + h + 0.24, z);
      b.add(LG.box(r * 1.4, 0.22, r * 3.4), L, x, y + h + 0.24, z);
      if (gold) b.add(new THREE.TorusGeometry(r * 1.2, 0.03, 6, 16), { c: 0xffc861, m: 1, r: 0.3, s: 3 }, x, y + h * 0.36 + 0.35, z, Math.PI / 2);
    };
  };

  /* ---------------------------------------------------------------- canvas textures */
  LG.tex = K.canvasTex;
  /* soft radial sprite texture in a colour */
  LG.glowSprite = function (color, size, opacity) {
    var m = new THREE.SpriteMaterial({ map: K.glowTex(), color: color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: opacity == null ? 1 : opacity, toneMapped: false });
    var s = new THREE.Sprite(m); s.scale.setScalar(size || 1); return s;
  };
  /* a ring/halo texture (prabha mandala, flame-edged) */
  LG.haloTex = (function () {
    var t = null;
    return function () {
      if (t) return t;
      t = K.canvasTex(512, 512, function (g, w, h) {
        var cx = w / 2, cy = h / 2;
        var rg = g.createRadialGradient(cx, cy, 0, cx, cy, w / 2);
        rg.addColorStop(0, 'rgba(255,250,230,1)'); rg.addColorStop(0.18, 'rgba(255,226,150,0.95)'); rg.addColorStop(0.45, 'rgba(255,170,60,0.35)'); rg.addColorStop(0.8, 'rgba(255,120,30,0.08)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = rg; g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = 'lighter';
        for (var i = 0; i < 96; i++) {
          var a = i / 96 * Math.PI * 2; g.save(); g.translate(cx, cy); g.rotate(a);
          var lg = g.createLinearGradient(0, 0, 0, -w * 0.48); lg.addColorStop(0, 'rgba(255,230,170,0.0)'); lg.addColorStop(0.35, 'rgba(255,220,150,0.18)'); lg.addColorStop(1, 'rgba(255,200,120,0)');
          g.fillStyle = lg; g.beginPath(); g.moveTo(-3, 0); g.lineTo(0, -w * (0.36 + (i % 3) * 0.05)); g.lineTo(3, 0); g.fill(); g.restore();
        }
      });
      return t;
    };
  })();
  /* flame ring texture (the arch of fire around the dancing form) */
  LG.fireRingTex = (function () {
    var t = null;
    return function () {
      if (t) return t;
      t = K.canvasTex(512, 512, function (g, w, h) {
        var cx = w / 2, cy = h / 2;
        g.globalCompositeOperation = 'lighter';
        for (var i = 0; i < 60; i++) {
          var a = i / 60 * Math.PI * 2; var x = cx + Math.cos(a) * w * 0.4, y = cy + Math.sin(a) * w * 0.4;
          g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2);
          var fl = g.createRadialGradient(0, 0, 0, 0, -10, 34); fl.addColorStop(0, 'rgba(255,240,180,0.9)'); fl.addColorStop(0.4, 'rgba(255,150,40,0.6)'); fl.addColorStop(1, 'rgba(255,60,0,0)');
          g.fillStyle = fl; g.beginPath(); g.moveTo(-12, 8); g.quadraticCurveTo(-10, -20, 0, -44 - (i % 2) * 14); g.quadraticCurveTo(10, -20, 12, 8); g.closePath(); g.fill(); g.restore();
        }
        g.strokeStyle = 'rgba(255,220,140,0.9)'; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, w * 0.4, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = 'rgba(255,160,60,0.6)'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, w * 0.37, 0, Math.PI * 2); g.stroke();
      });
      return t;
    };
  })();

  /* ---------------------------------------------------------------- water material (sky reflections + animated waves) */
  LG.waterMat = function (o) {
    o = o || {};
    // the reflective water of env.js (tanks and ponds: a constant depth); the old sheet below stays as the fallback
    if (LG.Env && LG.Env.waterMaterial) return LG.Env.waterMaterial(o.kind || 'tank', { depth: o.depth != null ? o.depth : 1.1 });
    var m = new THREE.MeshStandardMaterial({ color: o.color || 0x1d4a52, roughness: o.rough == null ? 0.06 : o.rough, metalness: 0.1, transparent: true, opacity: o.opacity == null ? 0.9 : o.opacity, envMapIntensity: 1.4 });
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uT = LG.windU; sh.uniforms.uFoam = { value: o.foam || 0 }; sh.uniforms.uMilk = { value: o.milk || 0 };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix*vec4(transformed,1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT; uniform float uFoam; uniform float uMilk; varying vec3 vWP;\n' +
        'float wh(vec2 p){ return sin(p.x*0.21+uT*1.1)*0.5 + sin(p.y*0.17-uT*0.9+p.x*0.05)*0.5 + sin((p.x+p.y)*0.53+uT*2.1)*0.22 + sin((p.x-p.y*1.3)*1.17-uT*2.7)*0.1 + sin((p.x*0.7+p.y)*2.6+uT*3.3)*0.05; }')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec2 p = vWP.xz; float e = 0.15; float h0 = wh(p); vec3 bw = vec3(-(wh(p+vec2(e,0.0))-h0)/e, 0.0, -(wh(p+vec2(0.0,e))-h0)/e)*0.35; normal = normalize(normal + mat3(viewMatrix)*bw); }')
        .replace('#include <color_fragment>', '#include <color_fragment>\n{ float fr = pow(1.0 - abs(dot(normalize(vViewPosition), vec3(0.0,0.0,1.0))), 3.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92,0.9,0.84), uMilk*0.85); diffuseColor.a = mix(diffuseColor.a, 1.0, fr); }');
    };
    m.customProgramCacheKey = function () { return 'lgwater' + (o.milk || 0); };
    return m;
  };

  /* ---------------------------------------------------------------- misc */
  LG.dist2 = function (ax, az, bx, bz) { var dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; };
  LG.pick = function (r, arr) { return arr[Math.floor(r() * arr.length) % arr.length]; };
  LG.title = function (save) { return save && save.gender === 'f' ? 'Queen' : 'King'; };
  /* pronoun helper: LG.p('he'|'his'|'him'|'son'|'king'|'lord') adapted to the chosen protagonist */
  LG.hero = { name: 'Rudra', gender: 'm' };
  LG.p = function (w) {
    var f = LG.hero.gender === 'f';
    var map = { he: f ? 'she' : 'he', He: f ? 'She' : 'He', his: f ? 'her' : 'his', His: f ? 'Her' : 'His', him: f ? 'her' : 'him', son: f ? 'daughter' : 'son', Son: f ? 'Daughter' : 'Son', king: f ? 'queen' : 'king', King: f ? 'Queen' : 'King', lord: f ? 'lady' : 'lord', Lord: f ? 'Lady' : 'Lord', prince: f ? 'princess' : 'prince', Maharaja: f ? 'Maharani' : 'Maharaja', child: f ? 'daughter' : 'son', sire: f ? 'my queen' : 'my king', Sire: f ? 'My Queen' : 'My King', demigod: f ? 'Demigod Queen' : 'Demigod King' };
    return map[w] || w;
  };
  /* fill {name} {king} {his} ... in a line */
  LG.fmt = function (s) {
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { if (k === 'name') return LG.hero.name; return LG.p(k); });
  };
})();
