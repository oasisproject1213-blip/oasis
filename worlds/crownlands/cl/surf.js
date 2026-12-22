/* CROWNLANDS surface detail: procedural, texture-free material detail for every built surface.
   CL.surface(material, {id|attr, local, scale, bump, albedo, fade}) patches a MeshStandardMaterial so it shades
   plaster, wood grain, cut stone, roof tiles, fieldstone, woven cloth, worn metal, chainmail or leather,
   with matching albedo variation, roughness breakup and a bump-mapped normal. No UVs needed:
   world-space (buildings) or object-space (characters, so detail sticks to moving parts) projection.
   CL.surfMerge(items, table, def) = K.merge + a per-vertex 'surf' id chosen per item (item.surf, or table[color], or def). */
(function () {
  'use strict';
  var CL = window.CL = window.CL || {};
  CL.S = { NONE: 0, PLASTER: 1, WOOD: 2, ASHLAR: 3, TILES: 4, ROUGH: 5, CLOTH: 6, METAL: 7, MAIL: 8, LEATHER: 9, BARK: 10 };

  var GLSL = [
    'float sh1(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }',
    'float sn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(sh1(i),sh1(i+vec2(1.0,0.0)),f.x), mix(sh1(i+vec2(0.0,1.0)),sh1(i+vec2(1.0,1.0)),f.x), f.y); }',
    'float sfbm(vec2 p){ return sn(p)*0.5 + sn(p*2.03+7.1)*0.25 + sn(p*4.07+3.3)*0.125 + sn(p*8.13+1.7)*0.0625; }',
    // returns (height 0..1, albedo multiplier, roughness multiplier)
    'vec3 surfP(vec2 uv, float id, float wy){',
    '  if (id < 1.5) { float n = sfbm(uv*2.2); float big = sfbm(uv*0.3+3.0); float streak = sn(vec2(uv.x*2.5, wy*0.2)); float chip = smoothstep(0.7, 0.74, sfbm(uv*0.45+11.0));',
    '    return vec3(n*0.35 + sn(uv*11.0)*0.12 - chip*0.25, (0.7 + big*0.24 - streak*0.1 + n*0.05)*(1.0 - chip*0.2), 1.0 + n*0.1); }',
    '  if (id < 2.5) { float g = sn(vec2(uv.x*26.0, uv.y*1.1))*0.6 + sn(vec2(uv.x*70.0, uv.y*2.5))*0.4; float k = sfbm(uv*1.6); float knot = smoothstep(0.8, 0.86, sn(uv*vec2(3.0,0.8)+4.0));',
    '    return vec3(g*0.55 - knot*0.3, 0.68 + g*0.36 + k*0.14 - knot*0.3, 0.95 + g*0.15); }',
    '  if (id < 3.5) { vec2 b = uv*vec2(1.0/0.95, 1.0/0.48); float row = floor(b.y); b.x += mod(row,2.0)*0.5 + sh1(vec2(row,3.0))*0.3; vec2 c = floor(b), f = fract(b);',
    '    float e = min(min(f.x,1.0-f.x)*0.95, min(f.y,1.0-f.y)*0.48); float m = smoothstep(0.0, 0.035, e); float r = sh1(c); float n = sfbm(uv*3.2+r*7.0); float moss = smoothstep(0.62, 0.8, sfbm(uv*0.5+2.0))*smoothstep(0.3,-0.2,wy*0.02-0.5);',
    '    float pit = smoothstep(0.7, 0.75, sn(uv*14.0+r*3.0));',
    '    return vec3(m*(0.55 + n*0.45) - pit*0.15, mix(0.45, 0.78 + r*0.36 + n*0.14, m)*(1.0 - moss*0.25), 1.0 + (1.0-m)*0.1 + pit*0.1); }',
    '  if (id < 4.5) { vec2 b = vec2(uv.x*3.4, uv.y*4.2); float row = floor(b.y); b.x += mod(row,2.0)*0.5; vec2 f = fract(b); float r = sh1(floor(b)); float n = sfbm(uv*2.0);',
    '    float side = smoothstep(0.0,0.08,f.x)*smoothstep(1.0,0.92,f.x); float h = (1.0 - f.y*0.75)*side*(0.75+0.25*sin(f.x*3.14159));',
    '    return vec3(h + n*0.1, (0.7 + r*0.4 + n*0.18)*(0.78 + 0.22*f.y)*(0.85+0.15*side), 0.95 + r*0.15); }',
    '  if (id < 5.5) { vec2 p = uv*1.7; vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0, cid = 0.0;',
    '    for (int y=-1; y<=1; y++) for (int x=-1; x<=1; x++) { vec2 g = vec2(float(x), float(y)); vec2 o = vec2(sh1(i+g), sh1(i+g+17.0)); vec2 r = g + o - f; float d = dot(r,r); if (d < d1) { d2 = d1; d1 = d; cid = sh1(i+g+5.0); } else if (d < d2) d2 = d; }',
    '    float edge = sqrt(d2) - sqrt(d1); float m = smoothstep(0.0, 0.14, edge); float n = sfbm(uv*4.5+cid*9.0);',
    '    return vec3(m*(0.55 + n*0.45)*(0.8 + cid*0.2), mix(0.42, 0.76 + cid*0.38 + n*0.14, m), 1.0 + (1.0-m)*0.1); }',
    '  if (id < 6.5) { vec2 p = uv*46.0; float w = sin(p.x)*sin(p.y); float n = sfbm(uv*1.4); float wear = sfbm(uv*0.6+5.0);',
    '    return vec3(0.5 + 0.22*w + n*0.3, 0.82 + n*0.2 + w*0.05 - wear*0.08, 1.0); }',
    '  if (id < 7.5) { float d = sfbm(uv*5.0); float br = sn(vec2(uv.x*2.0, uv.y*120.0)); float sc = smoothstep(0.93, 1.0, sn(vec2(uv.x*26.0 + uv.y*7.0, uv.y*1.4 - uv.x*0.5))); float gr = smoothstep(0.55, 0.8, sfbm(uv*1.1+9.0));',
    '    return vec3(d*0.7 + br*0.08 - sc*0.2, 0.84 + d*0.14 + br*0.06 + sc*0.35 - gr*0.22, 0.75 + br*0.25 + gr*0.6 - sc*0.3); }',
    '  if (id < 8.5) { vec2 p = uv*58.0; float row = floor(p.y); p.x += mod(row,2.0)*0.5; vec2 f = fract(p) - 0.5; float r = length(f*vec2(1.0,1.25)); float ring = smoothstep(0.16, 0.26, r)*smoothstep(0.52, 0.4, r);',
    '    return vec3(ring*0.6, 0.78 + ring*0.28, 1.1 - ring*0.25); }',
    '  if (id < 9.5) { float n = sn(uv*34.0); float s = sfbm(uv*3.0); float scuff = smoothstep(0.6, 0.75, sfbm(uv*1.5+4.0));',
    '    return vec3(n*0.4 + s*0.3, 0.78 + s*0.3 + scuff*0.18, 1.0 - scuff*0.25 + n*0.1); }',
    '  { float g = sn(vec2(uv.x*9.0, uv.y*0.9))*0.7 + sn(vec2(uv.x*30.0, uv.y*3.0))*0.3; float n = sfbm(uv*2.0);',
    '    return vec3(g*0.8, 0.62 + g*0.45 + n*0.12, 1.0); }',
    '}'
  ].join('\n');

  var VERT_HEAD = [
    '#ifdef SURF_ATTR', 'attribute float surf;', '#endif',
    'varying vec3 vSP; varying vec3 vSN; varying float vSI;',
    '#ifdef SURF_LOCAL', 'varying vec3 vSX; varying vec3 vSY; varying vec3 vSZ;', '#endif'
  ].join('\n');
  var VERT_BODY = [
    '#ifdef SURF_LOCAL',
    ' vSP = transformed; vSN = objectNormal; vSX = normalMatrix*vec3(1.0,0.0,0.0); vSY = normalMatrix*vec3(0.0,1.0,0.0); vSZ = normalMatrix*vec3(0.0,0.0,1.0);',
    '#else',
    ' { vec4 sw = vec4(transformed, 1.0); vec3 snn = objectNormal;',
    '#ifdef USE_INSTANCING',
    '   sw = instanceMatrix*sw; snn = mat3(instanceMatrix)*snn;',
    '#endif',
    '   vSP = (modelMatrix*sw).xyz; vSN = normalize(mat3(modelMatrix)*snn); }',
    '#endif',
    '#ifdef SURF_ATTR', ' vSI = surf;', '#else', ' vSI = SURF_FIXED;', '#endif'
  ].join('\n');
  var FRAG_HEAD = [
    'varying vec3 vSP; varying vec3 vSN; varying float vSI;',
    '#ifdef SURF_LOCAL', 'varying vec3 vSX; varying vec3 vSY; varying vec3 vSZ;', '#endif', GLSL
  ].join('\n');
  var FRAG_COLOR = [
    'vec3 sBW = vec3(0.0); float sRM = 1.0;',
    '{ float sid = floor(vSI + 0.5);',
    '  if (sid > 0.5) {',
    '    vec3 sn0 = normalize(vSN); vec3 an = abs(sn0); vec3 P = vSP*SURF_S; vec2 uv; vec3 Tu, Tv;',
    '    if (sid > 3.5 && sid < 4.5 && an.y < 0.97) { vec2 hz = normalize(vec2(-sn0.z, sn0.x)); uv = vec2(dot(P.xz, hz), P.y*1.4); Tu = vec3(hz.x, 0.0, hz.y); Tv = vec3(0.0, 1.0, 0.0); }',
    '    else if (an.y > an.x && an.y > an.z) { uv = P.xz; Tu = vec3(1.0,0.0,0.0); Tv = vec3(0.0,0.0,1.0); }',
    '    else if (an.x > an.z) { uv = vec2(P.z, P.y); Tu = vec3(0.0,0.0,1.0); Tv = vec3(0.0,1.0,0.0); }',
    '    else { uv = vec2(P.x, P.y); Tu = vec3(1.0,0.0,0.0); Tv = vec3(0.0,1.0,0.0); }',
    '    vec3 s0 = surfP(uv, sid, vSP.y); float e = 0.006;',
    '    float gx = (surfP(uv + vec2(e, 0.0), sid, vSP.y).x - s0.x)/e, gy = (surfP(uv + vec2(0.0, e), sid, vSP.y).x - s0.x)/e;',
    '    float fd = 1.0 - smoothstep(SURF_FD*0.35, SURF_FD, length(vViewPosition));',
    '    vec3 bw = -(gx*Tu + gy*Tv)*SURF_B*fd; float bl = length(bw); if (bl > 0.85) bw *= 0.85/bl;',
    '#ifdef SURF_LOCAL',
    '    sBW = bw.x*vSX + bw.y*vSY + bw.z*vSZ;',
    '#else',
    '    sBW = mat3(viewMatrix)*bw;',
    '#endif',
    '    diffuseColor.rgb *= mix(1.0, s0.y, SURF_A); sRM = mix(1.0, s0.z, SURF_A);',
    '  } }'
  ].join('\n');

  CL.surface = function (m, o) {
    o = o || {};
    var obc = m.onBeforeCompile, key = 'surf' + (o.attr ? 'A' : 'F' + (o.id || 0)) + (o.local ? 'L' : 'W');
    m.defines = m.defines || {};
    if (o.attr) m.defines.SURF_ATTR = ''; else m.defines.SURF_FIXED = (o.id || 0).toFixed(1);
    if (o.local) m.defines.SURF_LOCAL = '';
    m.defines.SURF_S = (o.scale || 1).toFixed(3); m.defines.SURF_B = (o.bump == null ? 0.035 : o.bump).toFixed(4);
    m.defines.SURF_A = (o.albedo == null ? 1 : o.albedo).toFixed(3); m.defines.SURF_FD = (o.fade || 90).toFixed(1);
    m.onBeforeCompile = function (sh, r) {
      if (obc) obc.call(this, sh, r);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_HEAD)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_COLOR)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor*sRM, 0.04, 1.0);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + sBW);');
    };
    var prevKey = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : null;
    m.customProgramCacheKey = function () { return (prevKey ? prevKey() : '') + key; };
    m.needsUpdate = true;
    return m;
  };

  /* K.merge + a 'surf' attribute. table maps an item's hex colour to a surface id */
  CL.surfMerge = function (items, table, def) {
    var K = OASIS.Kit, g = K.merge(items), ids = [];
    items.forEach(function (it) {
      var gg = it.geo, cnt = gg.index ? gg.index.count : gg.attributes.position.count;
      var id = it.surf != null ? it.surf : (table && table[it.color] != null ? table[it.color] : (def || 0));
      for (var i = 0; i < cnt; i++) ids.push(id);
    });
    g.setAttribute('surf', new THREE.Float32BufferAttribute(ids, 1));
    return g;
  };
})();
