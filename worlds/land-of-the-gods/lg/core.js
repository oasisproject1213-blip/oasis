/* =====================================================================================
   THE LAND OF THE GODS · core. Shared helpers for every other lg/*.js file.
   No model files and no textures: every surface is procedural.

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

  LG.S = { NONE: 0, SANDSTONE: 1, MARBLE: 2, GOLD: 3, SILK: 4, SKIN: 5, BARK: 6, ROCK: 7, PLASTER: 8, TERRACOTTA: 9, WOOD: 10, SCALES: 11, PLATE: 12, LEAF: 13, HAIR: 14, CARVED: 15 };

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
    '#ifdef LG_FLOOD', 'varying float vFH;', '#endif'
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
    'uniform float uNightG; uniform float uLgS, uLgB, uLgA, uLgFD; uniform int uLgN;', GLSL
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
      '\t\tpointLight = pointLights[ i ];',
      '\t\tgetPointDirectLightIrradiance( pointLight, geometry, directLight );',
      '\t\tif ( directLight.visible ) { RE_Direct( directLight, geometry, material, reflectedLight ); }',
      '\t}',
      '#else'
    ].join('\n') + '\n' + orig + '\n#endif' + s.slice(e);
    C.lights_pars_begin = 'uniform int uLgZ;\n' + C.lights_pars_begin;
  })();

  /* patch a MeshStandardMaterial. o: {id | attr:true, local, scale, bump, albedo, fade, wind} */
  LG.surface = function (m, o) {
    o = o || {};
    // performance (no visual change): scale, bump, albedo and fade are uniforms rather than numbers written into the
    // shader, so materials that differ only in those values share one compiled program (each program costs seconds
    // to compile on some Windows GPUs). The values are rounded exactly as the old shader literals were.
    var sv = +(o.scale || 1).toFixed(3), bv = +(o.bump == null ? 0.035 : o.bump).toFixed(4), av = +(o.albedo == null ? 1 : o.albedo).toFixed(3), fv = +(o.fade || 90).toFixed(1);
    var glow = o.glow == null ? 2.5 : o.glow;
    var obc = m.onBeforeCompile, key = 'lg' + (o.attr ? 'A' : 'F' + (o.id || 0)) + (o.local ? 'L' : 'W') + (o.wind ? 'w' : '') + (o.flood ? 'f' + o.flood : '') + (bv === 0 ? 'b0' : 'b') + 'g' + glow;
    m.defines = m.defines || {};
    if (o.attr) m.defines.LG_ATTR = ''; else m.defines.LG_FIXED = (o.id || 0).toFixed(1);
    if (o.local) m.defines.LG_LOCAL = '';
    if (o.flood && !o.local) m.defines.LG_FLOOD = o.flood.toFixed(3);
    if (o.wind) m.defines.LG_WIND = '';
    m.defines.LG_S = 'uLgS'; m.defines.LG_B = bv === 0 ? '0.0000' : 'uLgB';
    m.defines.LG_A = 'uLgA'; m.defines.LG_FD = 'uLgFD';
    var lgU = { uLgS: { value: sv }, uLgB: { value: bv }, uLgA: { value: av }, uLgFD: { value: fv } };
    m.onBeforeCompile = function (sh, r) {
      if (obc) obc.call(this, sh, r);
      sh.uniforms.uLgS = lgU.uLgS; sh.uniforms.uLgB = lgU.uLgB; sh.uniforms.uLgA = lgU.uLgA; sh.uniforms.uLgFD = lgU.uLgFD; sh.uniforms.uLgN = LG.surfN;
      if (o.wind) { sh.uniforms.uWindT = LG.windU; }
      sh.uniforms.uNightG = LG.nightU;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY);
      var f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_HEAD)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_COLOR)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (o.attr ? 'roughnessFactor = vMR.y;' : '') + 'roughnessFactor = clamp(roughnessFactor*sRM, 0.04, 1.0);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + sBW);')
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= sAO; reflectedLight.directDiffuse *= mix(1.0, sAO, 0.6);');
      if (o.attr) f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vMR.x;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.035, 0.045, 0.075) * uNightG;  if (vEm < 0.0) totalEmissiveRadiance += vec3(1.0, 0.56, 0.24) * (-vEm) * uNightG; else totalEmissiveRadiance += diffuseColor.rgb * vEm * ' + glow.toFixed(2) + ';');
      // flood-lit monuments: after dark warm light washes the walls from below, fading with height
      f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef LG_FLOOD\n{ float fh = clamp(vFH / 26.0, 0.0, 1.0); float wall = 1.0 - abs(vSN.y) * 0.7; totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.74, 0.48) * uNightG * LG_FLOOD * (1.0 - 0.72 * fh) * wall; }\n#endif');
      sh.fragmentShader = f;
    };
    var prevKey = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : null;
    m.customProgramCacheKey = function () { return (prevKey ? prevKey() : '') + key; };
    m.needsUpdate = true;
    return m;
  };
  LG.surfN = { value: 3 };      // samples per surface pixel (always 3: the pattern and its two bump neighbours)
  LG.windU = { value: 0 };
  LG.nightU = { value: 0 };     // 0 by day .. 1 at night: lit windows and flood-lit monuments (main.js drives it)

  /* the merged-geometry material: per-vertex colour, metalness, roughness, glow and surface kind */
  LG.mat = function (o) {
    o = o || {};
    var m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: o.side || THREE.FrontSide, envMapIntensity: o.env == null ? 1 : o.env, transparent: !!o.transparent, alphaTest: o.alphaTest || 0 });
    return LG.surface(m, { attr: true, scale: o.scale || 1, bump: o.bump == null ? 0.04 : o.bump, fade: o.fade || 120, wind: o.wind, glow: o.glow, local: o.local, flood: o.flood });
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
  LG.Builder = function () {
    var P = [], N = [], C = [], MR = [], E = [], SF = [], SW = [];
    var b = {
      count: 0,
      /* add(geo, look, x,y,z, rx,ry,rz, sx,sy,sz)  or  add(geo, look, matrix4). look: {c, m, r, e, s, w(sway)} */
      add: function (geo, lk, x, y, z, rx, ry, rz, sx, sy, sz) {
        var M;
        if (x && x.isMatrix4) M = x;
        else { _e.set(rx || 0, ry || 0, rz || 0); _q.setFromEuler(_e); _p.set(x || 0, y || 0, z || 0); _s.set(sx == null ? 1 : sx, sy == null ? (sx == null ? 1 : sx) : sy, sz == null ? (sx == null ? 1 : sx) : sz); M = _m4.compose(_p, _q, _s); }
        var g = geo.index ? geo.toNonIndexed() : geo;
        if (!g.attributes.normal) g.computeVertexNormals();
        var p = g.attributes.position.array, n = g.attributes.normal.array, cnt = p.length / 3;
        _n3.getNormalMatrix(M);
        var me = M.elements, ne = _n3.elements;
        lk = lk || {};
        _c.set(lk.c == null ? 0xffffff : lk.c);
        if (lk.lin) _c.convertSRGBToLinear();
        var col = g.attributes.color ? g.attributes.color.array : null;
        var swa = g.attributes.sway ? g.attributes.sway.array : null;
        for (var i = 0; i < cnt; i++) {
          var px = p[i * 3], py = p[i * 3 + 1], pz = p[i * 3 + 2];
          P.push(me[0] * px + me[4] * py + me[8] * pz + me[12], me[1] * px + me[5] * py + me[9] * pz + me[13], me[2] * px + me[6] * py + me[10] * pz + me[14]);
          var nx = n[i * 3], ny = n[i * 3 + 1], nz = n[i * 3 + 2];
          var ox = ne[0] * nx + ne[3] * ny + ne[6] * nz, oy = ne[1] * nx + ne[4] * ny + ne[7] * nz, oz = ne[2] * nx + ne[5] * ny + ne[8] * nz, l = Math.hypot(ox, oy, oz) || 1;
          N.push(ox / l, oy / l, oz / l);
          if (col) C.push(_c.r * col[i * 3], _c.g * col[i * 3 + 1], _c.b * col[i * 3 + 2]); else C.push(_c.r, _c.g, _c.b);
          MR.push(lk.m || 0, lk.r == null ? 0.7 : lk.r); E.push(lk.e || 0); SF.push(lk.s || 0);
          SW.push(swa ? swa[i] * (lk.w == null ? 1 : lk.w) : (lk.w || 0) * Math.max(0, py));
        }
        b.count += cnt;
        return b;
      },
      build: function () {
        var g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('mr', new THREE.Float32BufferAttribute(MR, 2));
        g.setAttribute('emis', new THREE.Float32BufferAttribute(E, 1)); g.setAttribute('surf', new THREE.Float32BufferAttribute(SF, 1));
        g.setAttribute('sway', new THREE.Float32BufferAttribute(SW, 1));
        g.computeBoundingSphere(); g.computeBoundingBox();
        return g;
      },
      mesh: function (mat, shadows) {
        var m = new THREE.Mesh(b.build(), mat || LG.MAT.world);
        m.castShadow = shadows !== false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix();
        return m;
      }
    };
    return b;
  };

  /* shared materials (made once, lazily) */
  LG.MAT = {};
  LG.initMaterials = function () {
    LG.MAT.world = LG.mat({ scale: 1, bump: 0.05, fade: 140 });
    LG.MAT.monument = LG.mat({ scale: 1, bump: 0.05, fade: 140, flood: 0.42 });   // the palace, the great temple, the gates: flood-lit at night
    LG.MAT.worldFine = LG.mat({ scale: 3, bump: 0.03, fade: 60 });
    LG.MAT.foliage = LG.mat({ scale: 2, bump: 0.02, fade: 60, wind: true, side: THREE.DoubleSide });
    LG.MAT.glow = new THREE.MeshBasicMaterial({ color: 0xffd28a, toneMapped: false });
  };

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
  LG.box = function (w, h, d) { var g = new THREE.BoxGeometry(w, h, d); return g; };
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
