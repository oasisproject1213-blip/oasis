/* =====================================================================================
   SHATTERED EXPANSE · light and matter.
   1. Colours are lit in linear light: every colour written in this world (hex, vertex colour, painted texture) is turned
      from screen values into light values inside the shaders, and the grade pass turns the finished picture back.
   2. SE.surface(material, {attr|id, local, bump}) dresses a MeshStandardMaterial in the scanned surfaces of scan.js:
      mud render, cut stone, carving, cloth, planks, rock, glazed tile, brass, leather, hide, brick, rugs, paving. World-space projection for
      buildings, object space for things that move. Sand settles on what faces the sky, damp and dirt climb the foot
      of walls, edges bleach in the sun.
   3. SE.shade: the shadows whole dunes and mesas throw across the desert (drawn from a height map when the sun moves).
   SE.surfMerge(items, def) = K.merge + a per-vertex 'surf' (surface id, height above the foot of the building).
   ===================================================================================== */
(function () {
  'use strict';
  var SE = window.SE = window.SE || {};
  var K = OASIS.Kit, L = SE.Scan.L, C = THREE.ShaderChunk;
  SE.S = { NONE: 0, PLASTER: 1, ASHLAR: 2, CARVED: 3, CLOTH: 4, WOOD: 5, ROCK: 6, TILE: 7, BRASS: 8, LEATHER: 9, HIDE: 10, BRICK: 11, RUG: 12, PAVE: 13, OLD: 14, FINE: 15, BONE: 16, CLAY: 17, LIT: 18 };
  //            layer       size  relief sand dirt
  var KIND = [[0, 1, 0, 0, 0], [L.adobe, 1, 1.1, 0.5, 1], [L.ashlar, 1, 1.3, 0.6, 0.8], [L.carved, 1, 1.5, 0.5, 0.5], [L.cloth, 1, 0.8, 0, 0.2], [L.planks, 1, 1.0, 0.25, 0.3], [L.cliff, 1, 1.2, 0.9, 0],
    [L.tile, 1, 1, 0.12, 0.2], [L.brass, 1, 0.7, 0, 0], [L.leather, 1, 1, 0, 0], [L.hide, 1, 1.2, 0, 0], [L.brick, 1, 1.2, 0.6, 1], [L.rug, 1, 1, 0.12, 0], [L.pave, 1, 1.1, 0.35, 0], [L.old, 1, 1.4, 0.9, 1], [L.plaster, 1, 1.0, 0.35, 0.8], [L.rock, 2.5, 0.35, 0.3, 0.6], [L.plaster, 5, 0.6, 0, 0.3]];

  /* ---------------------------------------------------------------- 1. linear light */
  C.color_fragment = C.color_fragment.replace(/vColor/g, 'seLin4(vColor)');
  C.map_fragment = C.map_fragment.replace('diffuseColor *= texelColor;', 'texelColor.rgb = pow(max(texelColor.rgb, vec3(0.0)), vec3(2.2)); diffuseColor *= texelColor;');
  C.common = C.common + '\nvec3 seLin4(vec3 c){ return pow(max(c, vec3(0.0)), vec3(2.2)); }\nvec4 seLin4(vec4 c){ return vec4(pow(max(c.rgb, vec3(0.0)), vec3(2.2)), c.a); }\n';
  ['standard', 'physical', 'basic', 'lambert', 'phong', 'points', 'sprite'].forEach(function (k) {
    var s = THREE.ShaderLib[k]; if (!s) return;
    s.fragmentShader = s.fragmentShader.replace('vec4( diffuse, opacity )', 'vec4( seLin4(diffuse), opacity )').replace('totalEmissiveRadiance = emissive;', 'totalEmissiveRadiance = seLin4(emissive);');
  });
  SE.linC = function (c) { return new THREE.Color(Math.pow(c.r, 2.2), Math.pow(c.g, 2.2), Math.pow(c.b, 2.2)); };
  SE.lin = function (hex) { var c = new THREE.Color(hex); c.r = Math.pow(c.r, 2.2); c.g = Math.pow(c.g, 2.2); c.b = Math.pow(c.b, 2.2); return c; };

  /* a small tiling noise picture: four different noises, one fetch */
  function noiseTex() {
    var N = 256, a = new Uint8Array(N * N * 4), r = K.rng(77);
    [[4, 5], [8, 5], [16, 4], [64, 3]].forEach(function (q, ch) {
      var f = new Float32Array(N * N), amp = 1, tot = 0, cells = q[0];
      for (var o = 0; o < q[1] && cells <= 256; o++, cells *= 2, amp *= 0.5) {
        var g = new Float32Array(cells * cells); for (var i = 0; i < g.length; i++) g[i] = r(); tot += amp;
        for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
          var fx = x / N * cells, fy = y / N * cells, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
          var x1 = (ix + 1) % cells, y1 = (iy + 1) % cells, u = g[iy * cells + ix] * (1 - tx) + g[iy * cells + x1] * tx, v = g[y1 * cells + ix] * (1 - tx) + g[y1 * cells + x1] * tx;
          f[y * N + x] += amp * (u * (1 - ty) + v * ty);
        }
      }
      for (var p = 0; p < N * N; p++) a[p * 4 + ch] = Math.max(0, Math.min(255, (f[p] / tot - 0.5) * 1.7 * 255 + 127.5));
    });
    var t = new THREE.DataTexture(a, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  }
  var white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat); white.needsUpdate = true;
  var G = SE.uniforms = { tN: { value: noiseTex() }, tSh: { value: white }, uShK: { value: new THREE.Vector4(1 / 2400, 0.5, 0, 1) }, uSandC: { value: SE.lin(0xbd946a) }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunL: { value: new THREE.Color(0) }, uNite: { value: 0 } };
  SE.share = function (sh) { for (var k in G) sh.uniforms[k] = G[k]; SE.Scan.apply(sh); };

  /* ---------------------------------------------------------------- 2. surfaces */
  SE.HEAD = SE.Scan.GLSL + '\nuniform sampler2D tN, tSh; uniform vec4 uShK; uniform vec3 uSandC;\n' +
    // the desert's own shadow at a point: x = share of sunlight, y = openness to the sky
    'vec2 seShade(vec3 p){ vec4 s = texture2D(tSh, p.xz*uShK.x + 0.5); float lift = clamp((p.y - s.b*255.0*0.6)/12.0, 0.0, 1.0); return vec2(mix(s.r, 1.0, lift*lift), mix(s.g, 1.0, lift)); }\n';
  // the colour of bare rock: bands of ochre, rust and cream by height, dark varnish running down the faces
  SE.HEAD += [
    'vec3 seStrata(vec3 p, float face){ vec4 nA = texture2D(tN, p.xz*0.0021), nB = texture2D(tN, p.xz*0.017 + nA.xy*0.05); float hb = p.y + (nA.r - 0.5)*22.0 + (nB.r - 0.5)*3.0; vec4 st = texture2D(tN, vec2(hb*0.013, 0.37)), sf = texture2D(tN, vec2(hb*0.071, 0.71));',
    ' vec3 k = mix(vec3(0.40, 0.205, 0.115), vec3(0.55, 0.365, 0.225), smoothstep(0.3, 0.7, st.r)); k = mix(k, vec3(0.30, 0.125, 0.070), smoothstep(0.55, 0.8, st.g)*0.8); k = mix(k, vec3(0.56, 0.43, 0.305), smoothstep(0.62, 0.8, sf.r)*0.6); k *= 0.84 + sf.g*0.3;',
    ' return mix(k, k*vec3(0.42, 0.34, 0.31), smoothstep(0.6, 0.85, texture2D(tN, vec2((p.x + p.z)*0.031, p.y*0.006)).b)*face*0.7); }'].join('\n') + '\n';
  function pick(i) { return KIND.map(function (k, n) { return (n ? 'else ' : '') + 'if (s < ' + (n + 0.5).toFixed(1) + ') return vec4(' + k[i].toFixed(1) + ',' + k[1].toFixed(2) + ',' + k[2].toFixed(2) + ',' + (k[3] + Math.round(k[4] * 10) * 10).toFixed(2) + ');'; }).join('\n'); }
  var FRAG = SE.HEAD + 'uniform float uNite; varying vec3 vSP; varying vec3 vSN; varying vec2 vSI; uniform float uSurfScale, uSurfBump, uSurfFade;\n' +
    '#ifdef SURF_LOCAL\nvarying vec3 vSX, vSY, vSZ;\n#endif\n' +
    'vec4 seKind(float s){\n' + pick(0) + '\nreturn vec4(0.0); }';
  var VERT_HEAD = '#ifdef SURF_ATTR\nattribute vec2 surf;\n#endif\nvarying vec3 vSP; varying vec3 vSN; varying vec2 vSI;\n#ifdef SURF_LOCAL\nvarying vec3 vSX, vSY, vSZ;\n#endif';
  var VERT_BODY = [
    '#ifdef SURF_LOCAL', ' vSP = transformed; vSN = objectNormal;',
    ' { mat3 q3 = normalMatrix;', '#ifdef USE_INSTANCING', ' q3 = q3*mat3(instanceMatrix);', '#endif', ' vSX = normalize(q3[0]); vSY = normalize(q3[1]); vSZ = normalize(q3[2]); }',
    '#else', ' { vec4 sw = vec4(transformed, 1.0); vec3 snn = objectNormal;', '#ifdef USE_INSTANCING', ' sw = instanceMatrix*sw; snn = mat3(instanceMatrix)*snn;', '#endif',
    ' vSP = (modelMatrix*sw).xyz; vSN = normalize(mat3(modelMatrix)*snn); }', '#endif',
    '#ifdef SURF_ATTR', ' vSI = vec2(surf.x, surf.y*0.01);', '#else', ' vSI = vec2(SURF_ID, 6.0);', '#endif'].join('\n');
  var BODY = [
    'vec3 seN = vec3(0.0); float seRo = 1.0; float seK = floor(vSI.x + 0.5); vec2 seSh = vec2(1.0);',
    '#ifndef SURF_LOCAL', 'seSh = seShade(vSP);', '#endif',
    'bool room = vSI.y < -0.5; if (room) seSh.y *= 0.30;',
    'if (seK > 0.5 && seK < 17.5) {',
    '  vec4 kd = seKind(seK); int kl = int(kd.x + 0.5); float sandy = fract(kd.w)*(room ? 0.0 : 1.0), dirt = room ? 0.0 : floor(kd.w)*0.01; vec3 sP = vSP*uSurfScale; vec3 nn = normalize(vSN); float cd = length(vViewPosition);',
    '  vec3 dX = dFdx(sP), dY = dFdy(sP); vec3 wt = pow(abs(nn), vec3(8.0)); wt /= wt.x + wt.y + wt.z; if (seK > 1.5 && seK < 4.5 || seK > 6.5 && seK < 7.5) wt = step(max(wt.yzx, wt.zxy), wt); wt = max(vec3(0.0), wt - 0.12); wt /= wt.x + wt.y + wt.z;',
    '  vec3 c = vec3(0.0), q; vec2 b; float r, rr = 0.0; float zs = kd.y;',
    '  if (wt.x > 0.0) { seTex(kl, sP.zy*zs, dX.zy*zs, dY.zy*zs, q, b, r); c += q*wt.x; rr += r*wt.x; seN += vec3(0.0, b.y, b.x)*wt.x; }',
    '  if (wt.y > 0.0) { seTex(kl, sP.xz*zs, dX.xz*zs, dY.xz*zs, q, b, r); c += q*wt.y; rr += r*wt.y; seN += vec3(b.x, 0.0, b.y)*wt.y; }',
    '  if (wt.z > 0.0) { seTex(kl, sP.xy*zs, dX.xy*zs, dY.xy*zs, q, b, r); c += q*wt.z; rr += r*wt.z; seN += vec3(b.x, b.y, 0.0)*wt.z; }',
    // broken plaster and old stone: a second, turned sample in drifting patches hides the repeat of the scan
    '  if (seK < 1.5 || seK > 13.5 && seK < 14.5) { float mk = smoothstep(0.40, 0.56, texture2D(tN, vec2(vSP.x + vSP.z*0.6, vSP.y*1.3 - vSP.z*0.5)*0.061 + 0.37).g); if (mk > 0.01) { bool ax = wt.x > wt.y && wt.x > wt.z, ay = !ax && wt.y > wt.z; vec2 u = ax ? sP.zy : ay ? sP.xz : sP.xy, gx = ax ? dX.zy : ay ? dX.xz : dX.xy, gy = ax ? dY.zy : ay ? dY.xz : dY.xy; vec2 fl = vec2(-0.77, 0.77)*zs; seTex(kl, u*fl + vec2(3.71, 1.37), gx*fl, gy*fl, q, b, r); b.x = -b.x; c = mix(c, q, mk); rr = mix(rr, r, mk); seN = mix(seN, ax ? vec3(0.0, b.y, b.x) : ay ? vec3(b.x, 0.0, b.y) : vec3(b.x, b.y, 0.0), mk); } }',
    '  if (seK > 6.5 && seK < 7.5 || seK > 11.5 && seK < 12.5) c *= uLM[kl].rgb*2.2;',      // tile and rugs keep their own colours
    '#ifdef SURF_STRATA', '  c = mix(vec3(1.0), c, 0.75)*seStrata(vSP, 1.0 - abs(nn.y))/0.34;', '#endif',
    '  diffuseColor.rgb *= c; seRo = rr; seN *= kd.z*uSurfBump*(1.0 - smoothstep(uSurfFade, uSurfFade*2.4, cd));',
    '#ifndef SURF_LOCAL',
    // weather: broad tone, streaks down the wall, splash and damp at the foot, sand on ledges and in drifts
    '  vec4 n1 = texture2D(tN, vec2(vSP.x + vSP.z*0.7, vSP.y*0.8 + vSP.z*0.3)*0.045), n2 = texture2D(tN, vec2((vSP.x + vSP.z)*0.21, vSP.y*0.02));',
    '  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.66, 0.6) + n1.r*vec3(0.56, 0.6, 0.66), 0.75);',
    '  float side = 1.0 - abs(nn.y); diffuseColor.rgb *= 1.0 - dirt*side*smoothstep(0.56, 0.86, n2.b)*0.15;',
    '  float foot = dirt*smoothstep(1.1 + n1.b*0.9, 0.0, vSI.y)*side; diffuseColor.rgb = mix(diffuseColor.rgb, uSandC*0.62*(0.7 + n1.g*0.5), foot*0.62);',
    '  float sd = sandy*smoothstep(0.72, 0.95, nn.y + (n1.g - 0.5)*0.35)*smoothstep(0.28, 0.62, n1.b + sandy*0.3); if (sd > 0.01) { diffuseColor.rgb = mix(diffuseColor.rgb, uSandC*(0.75 + n1.g*0.35), sd); seRo = mix(seRo, 1.3, sd); seN *= 1.0 - sd*0.6; }',
    '#endif',
    '}'].join('\n');
  SE.surface = function (mat, o) {
    o = o || {}; mat.userData.seSurf = true; mat.userData.kitSurface = false; mat.extensions = mat.extensions || {}; mat.extensions.derivatives = true;
    mat.defines = Object.assign({}, mat.defines); if (o.attr) mat.defines.SURF_ATTR = ''; else mat.defines.SURF_ID = (o.id || 0).toFixed(1); if (o.local) mat.defines.SURF_LOCAL = ''; if (o.strata) mat.defines.SURF_STRATA = '';
    var prev = mat.onBeforeCompile, U = { uSurfScale: { value: o.scale || 1 }, uSurfBump: { value: o.bump == null ? 1 : o.bump }, uSurfFade: { value: o.fade || 45 } };
    mat.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r); SE.share(sh); for (var k in U) sh.uniforms[k] = U[k];
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG).replace('#include <color_fragment>', '#include <color_fragment>\n' + BODY)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor*seRo, 0.05, 1.0);')
        // behind some of the windows a lamp is lit once it is dark
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (seK > 17.5) { float lw = texture2D(tN, vec2(vSP.x + vSP.z, vSP.y*0.7)*0.11).g; totalEmissiveRadiance += vec3(1.0, 0.40, 0.11)*(0.35 + lw*1.1)*uNite; }')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifdef SURF_LOCAL\nnormal = normalize(normal + vSX*seN.x + vSY*seN.y + vSZ*seN.z);\n#else\nnormal = normalize(normal + (viewMatrix*vec4(seN, 0.0)).xyz);\n#endif')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= seSh.x; reflectedLight.directSpecular *= seSh.x; reflectedLight.indirectDiffuse *= seSh.y; reflectedLight.indirectSpecular *= seSh.y;');
    };
    var pk = prev ? prev.toString().length : 0; mat.customProgramCacheKey = function () { return 'se-surf3-' + pk; };
    return mat;
  };

  /* the standard building material: vertex colours + per-vertex surface + emissive attribute */
  SE.buildMat = function (o) {
    o = o || {}; var m = K.mergedMaterial({ roughness: o.roughness == null ? 0.9 : o.roughness, metalness: o.metalness || 0, side: o.side, glow: o.glow });
    return SE.surface(m, { attr: true, bump: o.bump == null ? 1 : o.bump, fade: o.fade || 45 });
  };
  /* ---------------------------------------------------------------- 3. the desert's shadow */
  SE.Shade = function (renderer, heights, N, size) {
    // heights: Float32Array N x N over the whole map. The pass walks from each point towards the sun.
    var ht = new THREE.DataTexture(heights, N, N, THREE.RedFormat, THREE.FloatType); ht.magFilter = ht.minFilter = THREE.NearestFilter; ht.needsUpdate = true;
    var W = 512, rt = new THREE.WebGLRenderTarget(W, W, { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
    var m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tH: { value: ht }, uS: { value: new THREE.Vector3(0, 1, 0) }, uK: { value: new THREE.Vector2(N, size) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: ['varying vec2 vUv; uniform sampler2D tH; uniform vec3 uS; uniform vec2 uK;',
        'float hh(vec2 u){ vec2 p = u*uK.x - 0.5, i = floor(p), f = p - i; vec2 e = vec2(1.0, 0.0); i += 0.5; return mix(mix(texture2D(tH, i/uK.x).r, texture2D(tH, (i + e.xy)/uK.x).r, f.x), mix(texture2D(tH, (i + e.yx)/uK.x).r, texture2D(tH, (i + e.xx)/uK.x).r, f.x), f.y); }',
        'void main(){ float h0 = hh(vUv), s = 1.0; vec2 d = uS.xz/uK.y; float l = 8.0; for (int i = 0; i < 34; i++) { float h = h0 + 1.5 + uS.y*l; s = min(s, 0.5 + (h - hh(vUv + d*l))/(l*0.05 + 1.2)); l *= 1.12; }',
        '  float o = 0.0; for (int i = 0; i < 12; i++) { float a = float(i)*0.5236; vec2 v = vec2(cos(a), sin(a))/uK.y; float t = 0.0; for (int j = 1; j < 6; j++) { float q = float(j*j)*3.6; t = max(t, (hh(vUv + v*q) - h0)/q); } o += 1.0 - t/sqrt(1.0 + t*t); }',
        '  gl_FragColor = vec4(clamp(s, 0.0, 1.0), clamp(o/12.0, 0.25, 1.0), clamp(h0/153.0, 0.0, 1.0), 1.0); }'].join('\n') });
    var sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), q = new THREE.Mesh(new THREE.PlaneBufferGeometry(2, 2), m); q.frustumCulled = false; sc.add(q);
    var last = new THREE.Vector3(9, 9, 9); G.tSh.value = rt.texture; G.uShK.value.x = 1 / size;
    return { update: function (dir) { if (dir.distanceToSquared(last) < 0.00012) return; last.copy(dir); m.uniforms.uS.value.copy(dir); var old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(old); } };
  };
})();
