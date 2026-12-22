/* =====================================================================================
   SHATTERED EXPANSE · surface detail. Texture-free, procedural material detail for every built surface.
   SE.surface(material, {attr|id, local, bump}) patches a MeshStandardMaterial so it shades sun-bleached lime plaster,
   cut sandstone, carved glyph bands, woven cloth, grey sun-dried wood, layered rock strata, glazed tile, brass,
   leather and rough hide, with albedo breakup, roughness variation and a bump-mapped normal.
   World-space triplanar projection (buildings) or object-space (characters, so detail sticks to moving parts).
   SE.surfMerge(items, def) = K.merge + a per-vertex 'surf' id from item.surf (or def).
   ===================================================================================== */
(function () {
  'use strict';
  var SE = window.SE = window.SE || {};
  var K = OASIS.Kit;
  SE.S = { NONE: 0, PLASTER: 1, ASHLAR: 2, CARVED: 3, CLOTH: 4, WOOD: 5, ROCK: 6, TILE: 7, BRASS: 8, LEATHER: 9, HIDE: 10, BRICK: 11 };

  var GLSL = [
    'float sh1(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }',
    'float sn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(sh1(i),sh1(i+vec2(1.0,0.0)),f.x), mix(sh1(i+vec2(0.0,1.0)),sh1(i+vec2(1.0,1.0)),f.x), f.y); }',
    'float sfbm(vec2 p){ return sn(p)*0.5 + sn(p*2.03+7.1)*0.25 + sn(p*4.07+3.3)*0.125 + sn(p*8.13+1.7)*0.0625; }',
    'float vor(vec2 p, out float cid){ vec2 i=floor(p), f=fract(p); float d1=8.0, d2=8.0; cid=0.0;',
    '  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 o=vec2(sh1(i+g),sh1(i+g+17.0)); vec2 r=g+o-f; float d=dot(r,r); if(d<d1){d2=d1;d1=d;cid=sh1(i+g+5.0);} else if(d<d2) d2=d; }',
    '  return sqrt(d2)-sqrt(d1); }',
    // returns (height 0..1, albedo multiplier, roughness multiplier). uv in metres, wy = world height
    'vec3 surfP(vec2 uv, float id, float wy){',
    // lime plaster over mud brick: soft trowel waves, hairline cracks, flakes showing brick, dust gathering low
    '  if (id < 1.5) { float n = sfbm(uv*1.8); float big = sfbm(uv*0.25+3.0); float dust = smoothstep(1.8, 0.0, fract(wy*0.25)*4.0)*0.0;',
    '    float cid; float cr = vor(uv*2.4+n*0.4, cid); float crack = (1.0 - smoothstep(0.0, 0.025, cr)) * smoothstep(0.45, 0.75, sfbm(uv*0.4+2.0));',
    '    float flake = smoothstep(0.66, 0.7, sfbm(uv*0.6+11.0));',
    '    vec2 b = uv*vec2(1.0/0.36, 1.0/0.16); b.x += mod(floor(b.y),2.0)*0.5; vec2 bf = fract(b); float brick = smoothstep(0.0,0.08,min(min(bf.x,1.0-bf.x)*0.36,min(bf.y,1.0-bf.y)*0.16)*12.0);',
    '    float h = mix(0.6 + n*0.3 - crack*0.25, brick*0.35, flake);',
    '    float alb = mix((0.82 + big*0.22 + n*0.06)*(1.0 - crack*0.25), 0.62 + sh1(floor(b))*0.15, flake);',
    '    return vec3(h, alb, 1.0 + flake*0.05); }',
    // cut sandstone: staggered courses, rounded weathered arrises, pitting and wind scour streaks
    '  if (id < 2.5) { vec2 b = uv*vec2(1.0/1.1, 1.0/0.52); float row = floor(b.y); b.x += mod(row,2.0)*0.5 + sh1(vec2(row,3.0))*0.35; vec2 c = floor(b), f = fract(b);',
    '    float e = min(min(f.x,1.0-f.x)*1.1, min(f.y,1.0-f.y)*0.52); float m = smoothstep(0.0, 0.05, e); float r = sh1(c); float n = sfbm(uv*2.6+r*7.0);',
    '    float scour = sn(vec2(uv.x*0.6, wy*5.0))*0.5 + sn(vec2(uv.x*1.3, wy*11.0))*0.5; float pit = smoothstep(0.72, 0.78, sn(uv*9.0+r*3.0));',
    '    return vec3(m*(0.55 + n*0.35 + scour*0.1) - pit*0.2, mix(0.55, 0.8 + r*0.3 + n*0.12 - scour*0.06, m)*(1.0-pit*0.12), 1.0 + (1.0-m)*0.08 + pit*0.1); }',
    // carved band: ashlar with a running relief of sun discs, rays and wave glyphs
    '  if (id < 3.5) { vec2 g = vec2(uv.x/0.7, fract(wy/0.7)); vec2 gf = fract(g); float k = sh1(vec2(floor(g.x), floor(wy/0.7)));',
    '    vec2 q = gf - 0.5; float ring = smoothstep(0.05,0.0,abs(length(q)-0.28)) + smoothstep(0.1,0.0,length(q))*0.8;',
    '    float ang = atan(q.y,q.x); float rays = smoothstep(0.6,0.95,cos(ang*8.0))*step(0.3,length(q))*step(length(q),0.45);',
    '    float wave = smoothstep(0.06,0.0,abs(q.y - 0.12*sin(q.x*12.0)));',
    '    float glyph = k < 0.5 ? ring + rays : wave + smoothstep(0.06,0.0,abs(q.x))*step(abs(q.y),0.3);',
    '    float frame = smoothstep(0.02,0.06,gf.y)*smoothstep(0.98,0.94,gf.y); float n = sfbm(uv*3.0);',
    '    return vec3(0.4 + glyph*0.45*frame + n*0.2, 0.72 + n*0.18 - glyph*0.08 + (1.0-frame)*-0.15, 1.0); }',
    // woven cloth: warp/weft, fold shading, frayed dust
    '  if (id < 4.5) { vec2 p = uv*70.0; float w = sin(p.x)*sin(p.y); float n = sfbm(uv*1.2); float wear = sfbm(uv*0.5+5.0);',
    '    return vec3(0.5 + 0.2*w + n*0.3, 0.84 + n*0.18 + w*0.04 - wear*0.12, 1.0); }',
    // sun-greyed wood: split grain, checks, nail heads
    '  if (id < 5.5) { float g = sn(vec2(uv.x*24.0, uv.y*0.9))*0.6 + sn(vec2(uv.x*65.0, uv.y*2.5))*0.4; float k = sfbm(uv*1.6); float chk = smoothstep(0.9, 0.96, sn(vec2(uv.x*14.0, uv.y*0.35)));',
    '    return vec3(g*0.55 - chk*0.45, 0.66 + g*0.34 + k*0.12 - chk*0.3, 0.95 + g*0.15); }',
    // rock strata: banded by height with fractured blocks and darker desert varnish streaks
    '  if (id < 6.5) { float bandN = sn(vec2(uv.x*0.05, wy*0.3)); float band = sin(wy*1.7 + bandN*4.0)*0.5+0.5; float fine = sn(vec2(uv.x*0.4, wy*9.0));',
    '    float cid; float fr = vor(uv*0.35, cid); float crk = 1.0 - smoothstep(0.0, 0.06, fr); float n = sfbm(uv*1.7);',
    '    float varn = smoothstep(0.55,0.8, sn(vec2(uv.x*1.2, wy*0.15)));',
    '    return vec3(band*0.35 + fine*0.25 + n*0.3 - crk*0.4, (0.62 + band*0.32 + fine*0.1 + cid*0.1)*(1.0-crk*0.35)*(1.0-varn*0.25), 1.0 + crk*0.1); }',
    // glazed tile: small squares with grout, glaze sheen variation, a few chipped
    '  if (id < 7.5) { vec2 b = uv/0.16; vec2 f = fract(b); float r = sh1(floor(b)); float e = min(min(f.x,1.0-f.x),min(f.y,1.0-f.y)); float m = smoothstep(0.0,0.1,e);',
    '    float chip = step(0.94, r); float star = smoothstep(0.25,0.0,abs(abs(f.x-0.5)-abs(f.y-0.5)))*0.3;',
    '    return vec3(m*0.6 - chip*0.3, mix(0.55, 0.85 + r*0.25 + star, m)*(1.0-chip*0.3), mix(1.6, 0.35 + r*0.2, m) + chip); }',
    // brass: hammered dimples, patina in hollows
    '  if (id < 8.5) { float cid; float d = vor(uv*14.0, cid); float dim = smoothstep(0.0,0.5,d); float pat = smoothstep(0.55,0.8,sfbm(uv*2.0));',
    '    return vec3(dim*0.4, 0.92 + cid*0.12 - pat*0.25, 0.7 + pat*0.8 - dim*0.2); }',
    // leather: pebbled grain, scuffs
    '  if (id < 9.5) { float n = sn(uv*40.0); float s = sfbm(uv*3.0); float scuff = smoothstep(0.6, 0.75, sfbm(uv*1.5+4.0));',
    '    return vec3(n*0.4 + s*0.3, 0.78 + s*0.3 + scuff*0.18, 1.0 - scuff*0.25 + n*0.1); }',
    // hide / beast skin: wrinkled folds and scale plates
    '  if (id < 10.5) { float cid; float d = vor(uv*7.0, cid); float plate = smoothstep(0.0, 0.18, d); float wr = sn(vec2(uv.x*3.0, uv.y*28.0));',
    '    return vec3(plate*0.6 + wr*0.25, 0.75 + cid*0.2 + plate*0.12 + wr*0.05, 1.0); }',
    // sun-baked mud brick, unplastered
    '  { vec2 b = uv*vec2(1.0/0.4, 1.0/0.18); float row = floor(b.y); b.x += mod(row,2.0)*0.5; vec2 f = fract(b); float r = sh1(floor(b));',
    '    float e = min(min(f.x,1.0-f.x)*0.4, min(f.y,1.0-f.y)*0.18); float m = smoothstep(0.0, 0.03, e); float n = sfbm(uv*5.0+r*3.0);',
    '    return vec3(m*(0.5+n*0.5), mix(0.5, 0.78 + r*0.25 + n*0.12, m), 1.0 + (1.0-m)*0.1); }',
    '}'
  ].join('\n');

  var VERT_HEAD = [
    '#ifdef SURF_ATTR', 'attribute float surf;', '#endif',
    'varying vec3 vSP; varying vec3 vSN; varying float vSI;'
  ].join('\n');
  var VERT_BODY = [
    '#ifdef SURF_LOCAL',
    ' vSP = transformed; vSN = objectNormal;',
    '#else',
    ' { vec4 sw = vec4(transformed, 1.0); vec3 snn = objectNormal;',
    '#ifdef USE_INSTANCING',
    '   sw = instanceMatrix*sw; snn = mat3(instanceMatrix)*snn;',
    '#endif',
    '   vSP = (modelMatrix*sw).xyz; vSN = normalize(mat3(modelMatrix)*snn); }',
    '#endif',
    '#ifdef SURF_ATTR', ' vSI = surf;', '#else', ' vSI = SURF_ID;', '#endif'
  ].join('\n');

  /* patch a MeshStandardMaterial. o: {id (fixed) | attr:true (per-vertex 'surf'), local:true, scale, bump, fade} */
  SE.surface = function (mat, o) {
    o = o || {};
    mat.extensions = mat.extensions || {}; mat.extensions.derivatives = true;
    var prev = mat.onBeforeCompile;
    mat.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      sh.defines = sh.defines || {};
      if (o.attr) sh.defines.SURF_ATTR = ''; else sh.defines.SURF_ID = (o.id || 0).toFixed(1);
      if (o.local) sh.defines.SURF_LOCAL = '';
      sh.uniforms.uSurfScale = { value: o.scale || 1 }; sh.uniforms.uSurfBump = { value: o.bump == null ? 1 : o.bump }; sh.uniforms.uSurfFade = { value: o.fade || 60 };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP; varying vec3 vSN; varying float vSI; uniform float uSurfScale, uSurfBump, uSurfFade;\n' + GLSL)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' +
          'vec3 sAN = abs(normalize(vSN)); vec3 sP = vSP*uSurfScale; vec2 sUV = sAN.y > 0.62 ? sP.xz : (sAN.x > sAN.z ? sP.zy : sP.xy);\n' +
          'float sFade = 1.0 - smoothstep(uSurfFade*0.5, uSurfFade, length(vViewPosition));\n' +
          'vec3 sRes = vSI < 0.5 ? vec3(0.5, 1.0, 1.0) : surfP(sUV, vSI, vSP.y*uSurfScale);\n' +
          'diffuseColor.rgb *= mix(1.0, sRes.y, 0.35 + 0.65*sFade);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * sRes.z, 0.04, 1.0);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' +
          'if (vSI > 0.5 && sFade > 0.01) { float sH = sRes.x * uSurfBump * 0.025 * sFade; vec2 dH = vec2(dFdx(sH), dFdy(sH));\n' +
          '  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 R1 = cross(sy, normal), R2 = cross(normal, sx); float det = dot(sx, R1);\n' +
          '  vec3 grad = sign(det) * (dH.x * R1 + dH.y * R2); normal = normalize(abs(det) * normal - grad); }');
    };
    mat.customProgramCacheKey = function () { return 'se-surf-' + (o.attr ? 'a' : o.id) + (o.local ? 'L' : 'W') + (prev ? 'p' : ''); };
    return mat;
  };

  /* the standard building material: vertex colours + per-vertex surf id + emissive attribute */
  SE.buildMat = function (o) {
    o = o || {};
    var m = K.mergedMaterial({ roughness: o.roughness == null ? 0.86 : o.roughness, metalness: o.metalness || 0, side: o.side, glow: o.glow });
    return SE.surface(m, { attr: true, bump: o.bump == null ? 1 : o.bump, fade: o.fade || 70 });
  };

  /* merge items [{geo, color, surf, emissive}] into one geometry carrying 'surf' */
  SE.surfMerge = function (items, def) {
    var g = K.merge(items), ids = [];
    items.forEach(function (it) {
      var n = (it.geo.index ? it.geo.index.count : it.geo.attributes.position.count);
      var s = it.surf == null ? (def || 0) : it.surf;
      for (var i = 0; i < n; i++) ids.push(s);
    });
    g.setAttribute('surf', new THREE.Float32BufferAttribute(ids, 1));
    return g;
  };
})();
