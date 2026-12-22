/* =====================================================================================
   OASIS SURFACE  ·  physically based surface detail for every kit world. Plain script, no npm.
   Load after kit.js (and look.js). Two parts:

   1) Detail maps, made on the GPU at load (no image files, works from file://).
      One RGBA texture per surface kind packs a tangent-space normal (RG, z is rebuilt in the
      shader), a roughness multiplier (B, 0.5 = unchanged) and cavity/ambient occlusion (A).
      Tileable, mipmapped, anisotropic. Size follows the graphics tier (256 .. 1024).

   2) Triplanar injection into MeshStandardMaterial / MeshPhysicalMaterial (onBeforeCompile).
      No UVs or tangents needed: the map is projected along the world axes and blended by the
      surface normal (whiteout blend), so merged and procedural meshes get detail too.
      Per material: normal detail, roughness response, micro occlusion on indirect light,
      a low-frequency albedo variation that hides tiling, optional wetness. All materials share
      one shader program per base material type (the map is a uniform), so it adds no compiles
      beyond one variant.

     OASIS.Kit.Surface.apply(material, { kind: 'stone', scale: 0.5, normal: 1, rough: 0.6, ao: 0.8, macro: 0.25 })
     OASIS.Kit.Surface.auto(scene, { rules: [[/rock|cliff/i, 'rock'], ...], skip: fn })   // everything else by heuristics
     OASIS.Kit.Surface.setWet(0..1)                                                         // rain: darker, glossier
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var K = OASIS.Kit, S = OASIS.settings;
  if (!K) { console.warn('[surface] load kit.js first'); return; }

  /* ---- generator: one full-screen pass per kind into a mipmapped render target */
  var LIB = [
    'precision highp float; varying vec2 vUv; uniform float uP;',
    // tileable value noise: lattice coordinates wrap with period p
    'float hs(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }',
    'float vn(vec2 x, float p){ vec2 i = floor(x), f = fract(x); vec2 u = f*f*(3.0-2.0*f);',
    '  float a = hs(mod(i, p)), b = hs(mod(i+vec2(1,0), p)), c = hs(mod(i+vec2(0,1), p)), d = hs(mod(i+vec2(1,1), p));',
    '  return mix(mix(a,b,u.x), mix(c,d,u.x), u.y); }',
    'float fbm(vec2 x, float p, int o){ float s = 0.0, a = 0.5; for (int i = 0; i < 8; i++){ if (i >= o) break; s += a*vn(x, p); x *= 2.0; p *= 2.0; a *= 0.5; } return s; }',
    'float ridge(vec2 x, float p, int o){ float s = 0.0, a = 0.5; for (int i = 0; i < 8; i++){ if (i >= o) break; s += a*(1.0-abs(vn(x, p)*2.0-1.0)); x *= 2.0; p *= 2.0; a *= 0.5; } return s; }',
    // tileable voronoi: returns (F1, F2, cell id)
    'vec3 vor(vec2 x, float p){ vec2 i = floor(x), f = fract(x); float d1 = 8.0, d2 = 8.0, id = 0.0;',
    '  for (int y=-1;y<=1;y++) for (int k=-1;k<=1;k++){ vec2 g = vec2(float(k), float(y)); vec2 c = mod(i+g, p);',
    '    vec2 o = vec2(hs(c), hs(c+17.3)); float d = length(g + o - f);',
    '    if (d < d1){ d2 = d1; d1 = d; id = hs(c+3.7); } else if (d < d2) d2 = d; }',
    '  return vec3(d1, d2, id); }',
    'float sat(float x){ return clamp(x, 0.0, 1.0); }'
  ].join('\n');

  /* each kind: vec3 surf(vec2 uv) -> (height 0..1, roughness 0..1 (0.5 = neutral), extra cavity 0..1) */
  var KINDS = {
    stone:    'vec3 surf(vec2 uv){ vec3 v = vor(uv*6.0, 6.0); float edge = sat((v.y-v.x)*5.0); float h = edge*0.75 + fbm(uv*24.0, 24.0, 5)*0.25 + v.z*0.12; return vec3(h, 0.45 + (1.0-edge)*0.35 + fbm(uv*40.0,40.0,3)*0.2, 1.0-edge); }',
    cobble:   'vec3 surf(vec2 uv){ vec3 v = vor(uv*8.0, 8.0); float b = sat((v.y-v.x)*3.0); float h = pow(b, 0.6)*0.85 + fbm(uv*32.0, 32.0, 4)*0.15; return vec3(h, 0.55 + (1.0-b)*0.3, pow(1.0-b, 2.0)); }',
    brick:    'vec3 surf(vec2 uv){ vec2 g = uv*vec2(8.0, 16.0); float row = floor(g.y); g.x += mod(row, 2.0)*0.5; vec2 f = fract(g); vec2 id = mod(floor(g), vec2(8.0,16.0));',
              // mortar width in brick units; height bevelled at the edges, every brick a little different
    brick2:   '',
    concrete: 'vec3 surf(vec2 uv){ float n = fbm(uv*8.0, 8.0, 6); float pits = smoothstep(0.78, 0.86, vn(uv*90.0, 90.0)); float h = n*0.8 - pits*0.25 + vn(uv*180.0,180.0)*0.08; return vec3(h, 0.5 + (n-0.5)*0.35 + pits*0.2, pits*0.6); }',
    plaster:  'vec3 surf(vec2 uv){ float n = fbm(uv*5.0, 5.0, 6); float s = fbm(uv*30.0, 30.0, 3); float h = n*0.6 + s*0.3; return vec3(h, 0.5 + (s-0.5)*0.5, smoothstep(0.35, 0.2, n)*0.4); }',
    metal:    'vec3 surf(vec2 uv){ float br = vn(vec2(uv.x*2.0, uv.y*400.0), 400.0)*0.6 + vn(vec2(uv.x*6.0, uv.y*160.0), 160.0)*0.4; float sc = smoothstep(0.93, 0.97, ridge(uv*vec2(10.0,3.0), 10.0, 3)); float h = br*0.25 - sc*0.3 + fbm(uv*6.0,6.0,3)*0.15; return vec3(h, 0.45 + (br-0.5)*0.25 + sc*0.25 + (fbm(uv*3.0,3.0,4)-0.5)*0.35, sc*0.3); }',
    paint:    'vec3 surf(vec2 uv){ float n = fbm(uv*4.0, 4.0, 5); float chip = smoothstep(0.66, 0.7, fbm(uv*12.0, 12.0, 5)); float h = 0.5 + n*0.1 - chip*0.35 + vn(uv*200.0,200.0)*0.04; return vec3(h, 0.45 + (n-0.5)*0.4 + chip*0.35, chip*0.5); }',
    wood:     'vec3 surf(vec2 uv){ float w = uv.y*14.0 + fbm(uv*vec2(3.0,1.0), 3.0, 4)*3.0; float ring = abs(fract(w)-0.5)*2.0; float plank = smoothstep(0.0, 0.03, abs(fract(uv.x*4.0)-0.5)-0.46); float g = vn(vec2(uv.x*120.0, uv.y*8.0), 120.0); float h = ring*0.3 + g*0.25 + 0.4 - (1.0-plank)*0.45; return vec3(h, 0.55 + (g-0.5)*0.3 + (1.0-plank)*0.2, (1.0-plank)*0.7); }',
    bark:     'vec3 surf(vec2 uv){ float r = ridge(vec2(uv.x*10.0, uv.y*2.0), 10.0, 5); float c = smoothstep(0.55, 0.2, r); float h = r*0.8 + vn(uv*60.0,60.0)*0.2; return vec3(h, 0.65 + c*0.2, c); }',
    rock:     'vec3 surf(vec2 uv){ float r = ridge(uv*4.0, 4.0, 6); float st = vn(vec2(uv.x*2.0, uv.y*24.0), 24.0); float cr = smoothstep(0.55, 0.85, vor(uv*5.0,5.0).x); float h = r*0.7 + st*0.2 + fbm(uv*48.0,48.0,3)*0.1 - cr*0.15; return vec3(h, 0.5 + (r-0.5)*0.4, smoothstep(0.45,0.15,r)*0.8 + cr*0.3); }',
    ground:   'vec3 surf(vec2 uv){ float n = fbm(uv*6.0, 6.0, 6); vec3 v = vor(uv*22.0, 22.0); float peb = smoothstep(0.42, 0.2, v.x) * step(0.55, v.z); float h = n*0.55 + peb*0.4*(1.0-v.x) + vn(uv*120.0,120.0)*0.1; return vec3(h, 0.55 + (n-0.5)*0.3 - peb*0.15, (1.0-peb)*smoothstep(0.5,0.3,n)*0.5); }',
    soil:     'vec3 surf(vec2 uv){ float n = fbm(uv*10.0, 10.0, 6); float clod = smoothstep(0.3, 0.6, vor(uv*16.0,16.0).y - vor(uv*16.0,16.0).x); float h = n*0.6 + clod*0.3; return vec3(h, 0.6 + (n-0.5)*0.3, (1.0-clod)*0.5); }',
    sand:     'vec3 surf(vec2 uv){ float w = sin((uv.y*18.0 + fbm(uv*3.0,3.0,4)*2.5)*6.2832)*0.5+0.5; float g = vn(uv*256.0, 256.0); float h = w*0.55 + fbm(uv*12.0,12.0,4)*0.25 + g*0.2; return vec3(h, 0.6 + (g-0.5)*0.4, (1.0-w)*0.25); }',
    grass:    'vec3 surf(vec2 uv){ float b = vn(vec2(uv.x*220.0, uv.y*60.0), 220.0)*0.5 + vn(vec2(uv.x*90.0, uv.y*30.0), 90.0)*0.5; float n = fbm(uv*6.0,6.0,4); float h = b*0.7 + n*0.3; return vec3(h, 0.62 + (b-0.5)*0.3, smoothstep(0.45, 0.15, b)*0.6); }',
    fabric:   'vec3 surf(vec2 uv){ vec2 g = uv*96.0; float wx = sin(g.x*3.1416)*0.5+0.5, wy = sin(g.y*3.1416)*0.5+0.5; float over = step(0.5, fract((floor(g.x)+floor(g.y))*0.5)); float h = mix(wx, wy, over)*0.6 + fbm(uv*8.0,8.0,4)*0.4; return vec3(h, 0.7 + (fbm(uv*20.0,20.0,3)-0.5)*0.2, (1.0-h)*0.4); }',
    tiles:    'vec3 surf(vec2 uv){ vec2 g = uv*8.0; vec2 f = fract(g); vec2 id = mod(floor(g), 8.0); float e = min(min(f.x, 1.0-f.x), min(f.y, 1.0-f.y)); float grout = smoothstep(0.02, 0.05, e); float h = grout*(0.8 + hs(id)*0.1) + fbm(uv*40.0,40.0,3)*0.1; return vec3(h, mix(0.8, 0.35 + hs(id+3.1)*0.2, grout), (1.0-grout)*0.8); }',
    asphalt:  'vec3 surf(vec2 uv){ float a = vn(uv*300.0, 300.0); float n = fbm(uv*6.0,6.0,5); float cr = smoothstep(0.035, 0.0, abs(fbm(uv*4.0,4.0,5)-0.5)) * smoothstep(0.4, 0.7, n); float h = a*0.35 + n*0.4 - cr*0.4; return vec3(h, 0.55 + (a-0.5)*0.35 + cr*0.1, cr*0.8 + (1.0-a)*0.15); }',
    hull:     'vec3 surf(vec2 uv){ vec2 g = uv*vec2(4.0, 6.0); vec2 f = fract(g); vec2 id = mod(floor(g), vec2(4.0,6.0)); float e = min(min(f.x, 1.0-f.x), min(f.y, 1.0-f.y)); float seam = smoothstep(0.004, 0.018, e);',
    hull2:    '',
    organic:  'vec3 surf(vec2 uv){ vec3 v = vor(uv*10.0, 10.0); float c = smoothstep(0.0, 0.35, v.y - v.x); float h = c*0.6 + fbm(uv*30.0,30.0,4)*0.4; return vec3(h, 0.5 + (1.0-c)*0.2, (1.0-c)*0.6); }',
    ice:      'vec3 surf(vec2 uv){ float n = fbm(uv*3.0,3.0,5); vec3 v = vor(uv*7.0,7.0); float cr = smoothstep(0.06, 0.0, v.y - v.x); float h = 0.5 + n*0.2 - cr*0.3; return vec3(h, 0.3 + n*0.2 + cr*0.3, cr*0.4); }',
    gold:     'vec3 surf(vec2 uv){ vec3 v = vor(uv*14.0, 14.0); float dent = smoothstep(0.0, 0.7, v.x); float h = dent*0.5 + fbm(uv*20.0,20.0,3)*0.15; return vec3(h, 0.45 + (fbm(uv*8.0,8.0,4)-0.5)*0.4, (1.0-dent)*0.15); }',
    scales:   'vec3 surf(vec2 uv){ vec2 g = uv*vec2(16.0, 24.0); g.x += mod(floor(g.y), 2.0)*0.5; vec2 f = fract(g)-vec2(0.5,0.0); float d = length(f*vec2(1.0,1.3)); float h = sat(1.0 - d*1.2)*0.8 + fbm(uv*30.0,30.0,3)*0.2; return vec3(h, 0.45 + d*0.2, smoothstep(0.6, 0.9, d)*0.7); }'
  };
  // the two kinds with longer bodies (kept readable)
  KINDS.brick = KINDS.brick + ' float e = min(min(f.x*0.5, (1.0-f.x)*0.5), min(f.y, 1.0-f.y)); float mortar = smoothstep(0.03, 0.08, e); float n = fbm(uv*24.0, 24.0, 4);' +
    ' float h = mortar*(0.75 + hs(id)*0.12) + n*0.15 - smoothstep(0.75, 0.8, vn(uv*60.0,60.0))*0.12; return vec3(h, mix(0.85, 0.5 + (hs(id+1.3)-0.5)*0.3 + (n-0.5)*0.3, mortar), (1.0-mortar)*0.9); }';
  KINDS.hull = KINDS.hull + ' vec2 rv = fract(g*vec2(8.0, 4.0)); float riv = smoothstep(0.12, 0.06, length(rv-0.5)) * step(e, 0.06);' +
    ' float n = fbm(uv*12.0, 12.0, 4); float h = 0.5 + seam*0.25 - (1.0-seam)*0.35 + riv*0.2 + n*0.06 + hs(id)*0.05; return vec3(h, 0.45 + (n-0.5)*0.4 + hs(id+2.0)*0.15, (1.0-seam)*0.8); }';
  delete KINDS.brick2; delete KINDS.hull2;

  var GEN_FS = function (body) {
    return LIB + '\n' + body + '\n' + [
      'void main(){',
      '  vec2 e = vec2(1.0/uP, 0.0);',
      '  vec3 s0 = surf(vUv); float hx = surf(fract(vUv + e.xy)).x, hy = surf(fract(vUv + e.yx)).x;',
      // height gradient -> tangent-space normal (strength tuned so 1.0 reads as fine relief at metre scale)
      '  vec2 g = vec2(s0.x - hx, s0.x - hy) * uP * 0.012;',
      '  vec3 n = normalize(vec3(g, 1.0));',
      '  float ao = sat(1.0 - s0.z*0.8) * mix(0.75, 1.0, sat(s0.x*1.3));',
      '  gl_FragColor = vec4(n.xy*0.5+0.5, sat(s0.y), ao);',
      '}'
    ].join('\n');
  };

  var cache = {}, gen = null;
  function tierSize() {
    var lk = K._lastLook, t = (lk && lk.tier) || S.get('gfx') || 'high'; if (t === 'auto') t = 'high';
    return { low: 256, medium: 512, high: 1024, ultra: 1024 }[t] || 512;
  }
  function make(renderer, kind, size) {
    var key = kind + '@' + size; if (cache[key]) return cache[key];
    if (!KINDS[kind]) kind = 'concrete';
    if (!gen) gen = { scene: new THREE.Scene(), cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), mesh: new THREE.Mesh(new THREE.PlaneBufferGeometry(2, 2)) };
    gen.scene.add(gen.mesh);
    var rt = new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    rt.texture.generateMipmaps = true; rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping;
    rt.texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), size >= 1024 ? 8 : 4);
    rt.texture.name = 'surface:' + kind;
    gen.mesh.material = new THREE.ShaderMaterial({ uniforms: { uP: { value: size } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: GEN_FS(KINDS[kind]), depthTest: false, depthWrite: false });
    var prev = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.autoClear = true;
    renderer.setRenderTarget(rt); renderer.render(gen.scene, gen.cam); renderer.setRenderTarget(prev); renderer.autoClear = ac;
    gen.mesh.material.dispose();
    return (cache[key] = rt.texture);
  }

  /* ---- the material injection */
  var shared = { uSfWet: { value: 0 }, uSfOn: { value: 1 } };
  var VS_DECL = 'varying vec3 vSfPos;\n';
  var VS_BODY = [
    '#include <project_vertex>',
    '{ vec4 sfW = vec4(transformed, 1.0);',
    '#ifdef USE_INSTANCING',
    '  sfW = instanceMatrix * sfW;',
    '#endif',
    '  vSfPos = (modelMatrix * sfW).xyz; }'
  ].join('\n');
  var FS_DECL = [
    'varying vec3 vSfPos; uniform sampler2D uSfMap; uniform float uSfScale, uSfNormal, uSfRough, uSfAO, uSfMacro, uSfFar, uSfWet, uSfOn, uSfWetK;',
    'float sfHash(vec3 p){ return fract(sin(dot(p, vec3(17.1, 113.7, 271.9))) * 43758.5453); }',
    'float sfNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);',
    '  return mix(mix(mix(sfHash(i), sfHash(i+vec3(1,0,0)), f.x), mix(sfHash(i+vec3(0,1,0)), sfHash(i+vec3(1,1,0)), f.x), f.y),',
    '             mix(mix(sfHash(i+vec3(0,0,1)), sfHash(i+vec3(1,0,1)), f.x), mix(sfHash(i+vec3(0,1,1)), sfHash(i+vec3(1,1,1)), f.x), f.y), f.z); }'
  ].join('\n');
  // runs right after <color_fragment>: sample the three projections once, keep the results for later chunks
  var FS_SAMPLE = [
    '#include <color_fragment>',
    'vec3 sfWN = vec3(0.0, 1.0, 0.0); vec4 sfD = vec4(0.5, 0.5, 0.5, 1.0); float sfK = 0.0, sfUp = 0.0;',
    'if (uSfOn > 0.5) {',
    '#ifdef FLAT_SHADED',
    '  vec3 sfVN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));',
    '#else',
    '  vec3 sfVN = normalize(vNormal);',
    '#endif',
    '  vec3 sfN = inverseTransformDirection(sfVN, viewMatrix); sfUp = sfN.y;',
    '  float sfDist = length(vViewPosition);',
    '  sfK = 1.0 - smoothstep(uSfFar * 0.55, uSfFar, sfDist);',
    '  vec3 bw = pow(abs(sfN), vec3(4.0)); bw /= max(dot(bw, vec3(1.0)), 1e-4);',
    '  vec3 p = vSfPos * uSfScale;',
    '  vec4 tx = texture2D(uSfMap, p.zy), ty = texture2D(uSfMap, p.xz), tz = texture2D(uSfMap, p.xy);',
    '  sfD = tx * bw.x + ty * bw.y + tz * bw.z;',
    // tangent-space normals: rebuild z, whiteout-blend into the world normal (no tangents or UVs needed)
    '  vec2 nx = (tx.xy*2.0-1.0)*uSfNormal, ny = (ty.xy*2.0-1.0)*uSfNormal, nz = (tz.xy*2.0-1.0)*uSfNormal;',
    '  vec3 tX = vec3(nx + sfN.zy, sqrt(max(0.0, 1.0-dot(nx,nx))) * sfN.x);',
    '  vec3 tY = vec3(ny + sfN.xz, sqrt(max(0.0, 1.0-dot(ny,ny))) * sfN.y);',
    '  vec3 tZ = vec3(nz + sfN.xy, sqrt(max(0.0, 1.0-dot(nz,nz))) * sfN.z);',
    '  sfWN = normalize(tX.zyx * bw.x + tY.xzy * bw.y + tZ.xyz * bw.z);',
    // low-frequency albedo variation (breaks tiling) + cavity darkening, both fade with distance less than the normal
    '  float mac = sfNoise(vSfPos * 0.045) * 0.65 + sfNoise(vSfPos * 0.17) * 0.35;',
    '  diffuseColor.rgb *= 1.0 + (mac - 0.5) * uSfMacro;',
    '  diffuseColor.rgb *= mix(1.0, sfD.a, uSfAO * 0.45 * (0.4 + 0.6 * sfK));',
    '  float wet = uSfWet * uSfWetK * smoothstep(0.3, 0.9, sfN.y + sfD.a * 0.2);',
    '  diffuseColor.rgb *= 1.0 - wet * 0.35;',
    '}'
  ].join('\n');
  var FS_ROUGH = [
    '#include <roughnessmap_fragment>',
    'if (uSfOn > 0.5) {',
    '  roughnessFactor = clamp(roughnessFactor * mix(1.0, sfD.b * 2.0, uSfRough * (0.3 + 0.7 * sfK)), 0.04, 1.0);',
    '  roughnessFactor = mix(roughnessFactor, 0.08, uSfWet * uSfWetK * 0.85 * smoothstep(0.3, 0.9, sfUp));',
    '}'
  ].join('\n');
  var FS_NORMAL = [
    '#include <normal_fragment_maps>',
    'if (uSfOn > 0.5 && sfK > 0.0) {',
    '  vec3 sfVNew = normalize((viewMatrix * vec4(sfWN, 0.0)).xyz);',
    '  normal = normalize(mix(normal, faceDirection * sfVNew, sfK));',
    '}'
  ].join('\n');
  // micro occlusion: indirect light only (direct light already has shadows), plus a little specular occlusion
  var FS_AO = [
    '#include <aomap_fragment>',
    'if (uSfOn > 0.5) { float sfOcc = mix(1.0, sfD.a, uSfAO); reflectedLight.indirectDiffuse *= sfOcc; reflectedLight.indirectSpecular *= mix(1.0, sfOcc, 0.6); }'
  ].join('\n');

  function inject(sh, u) {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = VS_DECL + sh.vertexShader.replace('#include <project_vertex>', VS_BODY);
    var f = sh.fragmentShader;
    if (f.indexOf('#include <color_fragment>') < 0 || f.indexOf('#include <normal_fragment_maps>') < 0) return;
    f = FS_DECL + '\n' + f;
    f = f.replace('#include <color_fragment>', FS_SAMPLE).replace('#include <roughnessmap_fragment>', FS_ROUGH)
         .replace('#include <normal_fragment_maps>', FS_NORMAL).replace('#include <aomap_fragment>', FS_AO);
    sh.fragmentShader = f;
  }

  var Surface = K.Surface = {
    kinds: Object.keys(KINDS),
    shared: shared,
    renderer: null,
    texture: function (kind, size) { var r = Surface.renderer || (K.stage && K.stage.renderer) || K._lastRenderer; if (!r) throw new Error('[surface] no renderer yet'); return make(r, kind, size || tierSize()); },
    /* add detail to one material. Returns the material. Idempotent. */
    apply: function (m, o) {
      if (!m || !(m.isMeshStandardMaterial) || m.userData.sf) return m;
      o = o || {};
      var kind = o.kind || 'concrete';
      var u = {
        uSfMap: { value: Surface.texture(kind) }, uSfScale: { value: o.scale != null ? o.scale : 0.5 },
        uSfNormal: { value: o.normal != null ? o.normal : 0.8 }, uSfRough: { value: o.rough != null ? o.rough : 0.6 },
        uSfAO: { value: o.ao != null ? o.ao : 0.7 }, uSfMacro: { value: o.macro != null ? o.macro : 0.22 },
        uSfFar: { value: o.far != null ? o.far : Surface.far }, uSfWetK: { value: o.wet != null ? o.wet : 1 },
        uSfWet: shared.uSfWet, uSfOn: shared.uSfOn
      };
      m.userData.sf = { kind: kind, u: u };
      var prev = m.onBeforeCompile;
      m.onBeforeCompile = function (sh, r) {
        if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev.call(this, sh, r);
        inject(sh, u);
      };
      var pk = m.customProgramCacheKey;
      m.customProgramCacheKey = function () { return (pk ? pk.call(this) : '') + '|sf1' + (prev ? prev.toString() : ''); };
      m.needsUpdate = true;
      return m;
    },
    /* walk a scene and give every suitable MeshStandardMaterial a surface. rules: [[regexOrFn, kind or opts], ...]
       tested against material.name, mesh.name and material.userData.surface. Heuristics for the rest. */
    auto: function (root, o) {
      o = o || {}; var n = 0, seen = new Set();
      root.traverse(function (obj) {
        if (!obj.isMesh || !obj.material || obj.userData.noSurface) return;
        (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach(function (m) {
          if (seen.has(m)) return; seen.add(m);
          if (!m.isMeshStandardMaterial || m.userData.sf || m.userData.noSurface || m.transparent || m.wireframe || m.map && m.normalMap) return;
          if (o.skip && o.skip(m, obj)) return;
          // a world's own shader edits (its own surface detail, sway, etc.) win unless a rule names the material
          var custom = m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile;
          var pick = m.userData.surface || null;
          if (!pick && o.rules) for (var i = 0; i < o.rules.length; i++) {
            var r = o.rules[i], t = r[0], hit = typeof t === 'function' ? t(m, obj) : (t.test(m.name || '') || t.test(obj.name || ''));
            if (hit) { pick = r[1]; break; }
          }
          if (pick === false) return;
          if (!pick && custom) return;
          if (!pick && o.guess !== false) pick = Surface.guess(m, obj);
          if (!pick) return;
          Surface.apply(m, typeof pick === 'string' ? Object.assign({ kind: pick }, o.defaults || {}) : Object.assign({}, o.defaults || {}, pick));
          n++;
        });
      });
      return n;
    },
    /* fallback by material response: emissive-only and tiny glossy things are left alone */
    guess: function (m) {
      var em = m.emissive ? m.emissive.r + m.emissive.g + m.emissive.b : 0;
      if (em * (m.emissiveIntensity || 1) > 1.2 && !m.map) return null;
      if (m.metalness > 0.6) return m.roughness < 0.35 ? { kind: 'metal', normal: 0.35, rough: 0.5 } : { kind: 'metal', normal: 0.6 };
      if (m.roughness < 0.3) return { kind: 'paint', normal: 0.4, rough: 0.5 };
      return { kind: 'concrete', normal: 0.6 };
    },
    setWet: function (v) { shared.uSfWet.value = Math.max(0, Math.min(1, v)); },
    enable: function (on) { shared.uSfOn.value = on ? 1 : 0; },
    far: 90
  };
})(window.OASIS);
