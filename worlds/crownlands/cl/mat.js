/* CROWNLANDS materials. One texture array holds every surface (albedo + normal/height, see cl/data/tex.js),
   so a whole village or a fully armoured knight draws with a single material.
     CL.ML.init(renderer)              upload the arrays (once, before building the world)
     CL.ML.id.plaster                  layer number by name
     CL.ML.world(opts)                 static geometry: uv in metres, aS = [layer, glow, ao, height above ground], aT = paint
     CL.ML.tri(opts)                   rocks and props without uv: world or object space triplanar
     CL.ML.char(palette, opts)         skinned characters: attribute aM = [surface, palette slot, ao, fur length] */
(function () {
  'use strict';
  var CL = window.CL, ML = CL.ML = { id: {}, U: { uMA: { value: null }, uMN: { value: null }, uWet: { value: 0 }, uSnow: { value: 0 }, uNz: { value: null }, uTime: { value: 0 } } };
  var IDX = ['grass', 'litter', 'dirt', 'rock', 'cliff', 'gravel', 'sand', 'cobble', 'snow', 'plaster', 'planks', 'beam', 'ashlar', 'fieldstone', 'shingle', 'thatch', 'bark', 'cloth', 'leather', 'metal', 'mail', 'quilt', 'fur', 'scales', 'claytile', 'dressed', 'flag', 'chequer', 'brick', 'panel', 'damask', 'fort'];
  IDX.forEach(function (n, i) { ML.id[n] = i; }); var NL = IDX.length;
  var lin = function (c) { return c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); };
  ML.lin = lin;
  ML.col = function (hex) { var c = new THREE.Color(hex); c.r = lin(c.r); c.g = lin(c.g); c.b = lin(c.b); return c; };   // sRGB hex -> linear colour

  ML.init = function (renderer, size) { ML.U.uNz.value = ML.noise(); var p = CL.packLayers(renderer, CL.assets.tex, size || 1024); ML.U.uMA.value = p.a; ML.U.uMN.value = p.b; ML.packed = p; return p.ready; };

  /* soft noise as a picture that repeats every 64 units: asking for it is much quicker than working it out for every point
     on the screen, and it cannot shimmer in the distance. Red = four octaves, green = one */
  ML.noise = function () {
    var W = 1024, r = OASIS.Kit.rng(4242), A = new Float32Array(W * W), B = new Float32Array(W * W), oct = [[1, .5], [2, .25], [4, .15], [8, .1]], x, y, k, H = CL.half;
    for (var o = -1; o < 4; o++) {
      var f = o < 0 ? 1 : oct[o][0], a = o < 0 ? 1 : oct[o][1], T = o < 0 ? B : A, n = 64 * f, st = 16 / f, g = new Float32Array(n * n), lo = new Int32Array(W), hi = new Int32Array(W), w = new Float32Array(W); for (k = 0; k < n * n; k++) g[k] = r();
      for (x = 0; x < W; x++) { var q = (x + .5) / st, c = Math.floor(q), t = q - c; lo[x] = c % n; hi[x] = (c + 1) % n; w[x] = t * t * (3 - 2 * t); }
      for (y = 0; y < W; y++) { var a0 = lo[y] * n, a1 = hi[y] * n, wy = w[y]; for (x = 0; x < W; x++) { var p = g[a0 + lo[x]], s = g[a1 + lo[x]]; p += (g[a0 + hi[x]] - p) * w[x]; s += (g[a1 + hi[x]] - s) * w[x]; T[y * W + x] += a * (p + (s - p) * wy); } }
    }
    var mips = []; for (var z = W; z >= 1; z >>= 1) { var d = new Uint16Array(z * z * 2); for (k = 0; k < z * z; k++) { d[k * 2] = H(A[k]); d[k * 2 + 1] = H(B[k]); } mips.push({ data: d, width: z, height: z }); if (z > 1) [A, B].forEach(function (S, i) { var h = z >> 1, N = new Float32Array(h * h); for (y = 0; y < h; y++) for (x = 0; x < h; x++) { var b = y * 2 * z + x * 2; N[y * h + x] = (S[b] + S[b + 1] + S[b + z] + S[b + z + 1]) / 4; } if (i) B = N; else A = N; }); }
    var tx = new THREE.DataTexture(mips[0].data, W, W, THREE.RGFormat, THREE.HalfFloatType); tx.internalFormat = 'RG16F'; tx.mipmaps = mips; tx.generateMipmaps = false; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.magFilter = THREE.LinearFilter; tx.minFilter = THREE.LinearMipmapLinearFilter; tx.anisotropy = 4; tx.needsUpdate = true; return tx;
  };

  /* shared sampling code */
  ML.GLSL = [
    'precision highp sampler2DArray;',
    'uniform sampler2DArray uMA, uMN; uniform float uWet, uSnow;',
    'uniform sampler2D uNz;',
    'float mvn(vec2 p){ return texture2D(uNz, p*.015625).g; }',      // one octave of soft noise, and four of them added up (ML.noise)
    'float mvx(vec2 p){ return textureLod(uNz, p*.015625, 0.).g; }',
    'float mfb(vec2 p){ return texture2D(uNz, p*.015625).r; }',
    /* the same four countries as CL.biome: snow, glimmer, gold, heath */
    'float mWob(vec2 p){ return sin(p.x*.0131+1.7)*cos(p.y*.0117-.6)*34.+sin(p.x*.041+p.y*.033)*9.; }',
    'float mSnow(vec2 p){ return max(uSnow, 1.-smoothstep(-985., -800., p.y+mWob(p))); }',
    'vec4 mBio(vec2 p){ float w = mWob(p); return vec4(1.-smoothstep(-985., -800., p.y+w), 1.-smoothstep(330., 470., length(vec2(p.x+1105., (p.y-40.)*.72))+w), 1.-smoothstep(250., 420., length(p-vec2(60.,1235.))+w), 1.-smoothstep(230., 430., length(p-vec2(-900.,1010.))+w)); }',
    'void mlTri(float L, vec3 p, vec3 n, float s, out vec3 al, out vec3 nd, out float h){',
    '  vec3 w = pow(abs(n), vec3(5.)); w /= (w.x+w.y+w.z); vec3 q = p*s, dx = dFdx(q), dy = dFdy(q); al = vec3(0.); nd = vec3(0.); h = 0.;',
    '  if (w.x > .02) { vec3 c = vec3(q.zy, L); vec4 q4 = textureGrad(uMA, c, dx.zy, dy.zy); al += w.x*q4.rgb; vec3 t = vec3(textureGrad(uMN, c, dx.zy, dy.zy).xy, q4.a); nd += w.x*vec3(0., t.y*2.-1., t.x*2.-1.); h += w.x*t.z; }',
    '  if (w.y > .02) { vec3 c = vec3(q.xz, L); vec4 q4 = textureGrad(uMA, c, dx.xz, dy.xz); al += w.y*q4.rgb; vec3 t = vec3(textureGrad(uMN, c, dx.xz, dy.xz).xy, q4.a); nd += w.y*vec3(t.x*2.-1., 0., t.y*2.-1.); h += w.y*t.z; }',
    '  if (w.z > .02) { vec3 c = vec3(q.xy, L); vec4 q4 = textureGrad(uMA, c, dx.xy, dy.xy); al += w.z*q4.rgb; vec3 t = vec3(textureGrad(uMN, c, dx.xy, dy.xy).xy, q4.a); nd += w.z*vec3(t.x*2.-1., t.y*2.-1., 0.); h += w.z*t.z; }',
    '}'
  ].join('\n');
  function bind(sh, extra) { ['uMA', 'uMN', 'uWet', 'uSnow', 'uTime', 'uNz'].forEach(function (k) { sh.uniforms[k] = ML.U[k]; }); for (var k in extra || {}) sh.uniforms[k] = extra[k]; }
  ML.bind = bind;
  /* rooms (CL.Glass.room) are darker than the open air: sky light fades from the door inward, lamps and windows do the rest */
  ML.U.uRoN = { value: 0 }; ML.U.uRoA = { value: [] }; ML.U.uRoB = { value: [] }; for (var ro = 0; ro < 8; ro++) { ML.U.uRoA.value.push(new THREE.Vector4(0, -1e6, 0, 0)); ML.U.uRoB.value.push(new THREE.Vector4()); }
  /* every lamp in town throws its own pool of light, not only the four nearest: they are drawn into a small map of the ground
     about the player (rgb = root of the light, a = height of the lamp) and each surface looks its light up there */
  var LMN = 512; ML.U.uLmK = { value: 0 }; ML.U.uLmC = { value: new THREE.Vector4(1e6, 1e6, 1 / LMN, 0) }; ML.U.uLmT = { value: new THREE.DataTexture(new Uint8Array(LMN * LMN * 4), LMN, LMN, THREE.RGBAFormat) }; ML.U.uLmT.value.minFilter = ML.U.uLmT.value.magFilter = THREE.LinearFilter;
  ML.lamps = function (list, x, z, k) {
    ML.U.uLmK.value = k; var C = ML.U.uLmC.value; if (k < .01 || Math.max(Math.abs(C.x - x), Math.abs(C.y - z)) < 44) return; C.x = Math.round(x / 8) * 8; C.y = Math.round(z / 8) * 8;
    var F = new Float32Array(LMN * LMN * 4), o = ML.U.uLmT.value.image.data, x0 = C.x - LMN / 2, z0 = C.y - LMN / 2, i, j;
    list.forEach(function (e) {
      if (!e.night || e.r > 30) return; var u = e.p.x - x0 - .5, v = e.p.z - z0 - .5, R = Math.min(e.r, 18); if (u < -R || v < -R || u > LMN + R || v > LMN + R) return; var h = 3.2;
      for (j = Math.max(0, Math.ceil(v - R)); j <= Math.min(LMN - 1, v + R); j++) for (i = Math.max(0, Math.ceil(u - R)); i <= Math.min(LMN - 1, u + R); i++) { var d = Math.sqrt((i - u) * (i - u) + (j - v) * (j - v) + h * h), q = 1 - d / R; if (q <= 0) continue; q = e.i * q * q * (.25 + .75 * h / d); var a = (j * LMN + i) * 4; F[a] += e.c.r * q; F[a + 1] += e.c.g * q; F[a + 2] += e.c.b * q; F[a + 3] = Math.max(F[a + 3], 0) + q * (e.p.y + 8); }
    });
    for (i = 0; i < F.length; i += 4) { var w = F[i] + F[i + 1] + F[i + 2]; if (!w) { o[i] = o[i + 1] = o[i + 2] = 0; continue; } var c = Math.max(F[i], F[i + 1], F[i + 2]); o[i] = Math.min(255, Math.sqrt(F[i] / 4) * 255); o[i + 1] = Math.min(255, Math.sqrt(F[i + 1] / 4) * 255); o[i + 2] = Math.min(255, Math.sqrt(F[i + 2] / 4) * 255); o[i + 3] = Math.max(0, Math.min(255, F[i + 3] / c / 160 * 255)); }
    ML.U.uLmT.value.needsUpdate = true;
  };
  function indoor(sh) { sh.uniforms.uRoN = ML.U.uRoN; sh.uniforms.uRoA = ML.U.uRoA; sh.uniforms.uRoB = ML.U.uRoB; sh.uniforms.uLmK = ML.U.uLmK; sh.uniforms.uLmC = ML.U.uLmC; sh.uniforms.uLmT = ML.U.uLmT; sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform int uRoN; uniform vec4 uRoA[8], uRoB[8], uLmC; uniform float uLmK; uniform sampler2D uLmT;\nvoid main() {').replace('vec3 outgoingLight = reflectedLight', 'vec3 ip = cameraPosition - vViewPosition*mat3(viewMatrix); float lmO = 1.; if (uRoN > 0) { for (int i = 0; i < 8; i++) { if (i >= uRoN) break; vec4 a = uRoA[i], b = uRoB[i]; vec3 d = ip-a.xyz; float c = cos(a.w), s = sin(a.w); d = vec3(d.x*c-d.z*s, d.y, d.x*s+d.z*c); if (abs(d.x) < b.x+.6 && d.z > b.y-.6 && d.z < b.z+.3 && d.y > -.4 && d.y < b.w) { lmO = 0.; float k = mix(1., .46, smoothstep(-.3, 5., b.z-d.z)); reflectedLight.indirectDiffuse *= k*mix(vec3(1.18,1.,.80), vec3(1.), smoothstep(.3,1.,k)); reflectedLight.indirectSpecular *= k*k; } } }\nif (uLmK*lmO > .01) { vec2 lq = (ip.xz-uLmC.xy)*uLmC.z+.5, le = abs(lq-.5); float lx = max(le.x, le.y); if (lx < .5) { vec4 lm = texture2D(uLmT, lq); if (lm.r+lm.b > .01) { float dy = ip.y-(lm.a*160.-8.), up = max(0., dy-.4), dn = max(0., -dy-5.); reflectedLight.directDiffuse += material.diffuseColor*lm.rgb*lm.rgb*(4.*uLmK*(.62+.38*(normal*mat3(viewMatrix)).y)*smoothstep(.5, .43, lx)/((1.+up*up*.22)*(1.+dn*dn*.4))); } } }\nvec3 outgoingLight = reflectedLight'); }
  function patch(m, key, f) { m.onBeforeCompile = function (sh) { f(sh); if (m.isMeshStandardMaterial) indoor(sh); }; m.customProgramCacheKey = function () { return 'cl-' + key; }; m.userData.surf = true; return m; }
  ML.patch = patch;

  /* ---------------------------------------------------------------- characters */
  /* surface table: layer, repeats per metre, normal strength, roughness | metalness, tint gain (1/mean), height darkening, sheen */
  var S = []; for (var i = 0; i < 40; i++) S.push([-1, 1, 0, .8, 0, 1, 0, 0]);
  function set(id, layer, sc, nk, ro, me, dk, sheen) { S[id] = [layer, sc, nk, ro, me, 1, dk || 0, sheen || 0]; }
  set(8, ML.id.beam, 1.6, .7, .75, 0, .3); set(14, ML.id.cloth, 3.2, .45, .95, 0, .35, .25); set(15, ML.id.leather, 3.0, .6, .62, 0, .4); set(16, ML.id.metal, 1.7, .10, .30, 1, .1);
  set(17, ML.id.mail, 4.2, 1.0, .42, .92, .8); set(18, ML.id.quilt, 3.0, .9, .95, 0, .35, .15); set(19, ML.id.fur, 5, .6, .95, 0, .5); set(30, -1, 1, 0, .5, 0); set(31, -1, 1, 0, .6, 0); set(32, ML.id.rock, 5, .25, .6, 0, .2); set(33, -1, 1, 0, .8, 0); set(34, ML.id.scales, 1.4, 1.1, .5, 0, .6);
  var UA = [], UB = []; ML.surfTable = S;
  function tables() { if (UA.length) return; var T = CL.assets.tex; S.forEach(function (s) { var g = 1; if (s[0] >= 16) { var m = T[s[0]].m; g = .92 / lin((m[0] + m[1] + m[2]) / 3); } else if (s[0] >= 0) { var q = T[s[0]].m; g = .85 / lin((q[0] + q[1] + q[2]) / 3); } UA.push(new THREE.Vector4(s[0], s[1], s[2], s[3])); UB.push(new THREE.Vector4(s[4], g, s[6], s[7])); }); }

  var CV = ['attribute vec4 aM; varying vec3 vBP, vBN; varying vec4 vAM; varying vec3 vSx, vSy, vSz;'].join('\n');
  var CVB = ['#ifdef USE_SKINNING', ' mat3 smk = normalMatrix*mat3(bindMatrixInverse*skinMatrix*bindMatrix);', '#else', ' mat3 smk = normalMatrix;', '#endif',
    ' vSx = smk[0]; vSy = smk[1]; vSz = smk[2]; vBP = position; vBN = normal; vAM = aM;'].join('\n');
  ML.char = function (pal, o) {
    tables(); o = o || {};
    var m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, side: o.side || THREE.DoubleSide, skinning: o.skinning !== false });
    m.userData.u = { uPal: { value: pal }, uTA: { value: UA }, uTB: { value: UB }, uMud: { value: o.mud == null ? .5 : o.mud }, uGlow: { value: new THREE.Color(0, 0, 0) }, uPat: { value: o.pat || 0 }, uHeat: { value: 0 } };
    return patch(m, 'char' + (o.skinning === false ? 'r' : ''), function (sh) {
      bind(sh, m.userData.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + CV).replace('#include <project_vertex>', CVB + '\n#include <project_vertex>');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + ML.GLSL + '\nuniform vec3 uPal[14], uGlow; uniform vec4 uTA[40], uTB[40]; uniform float uMud, uHeat; varying vec3 vBP, vBN; varying vec4 vAM; varying vec3 vSx, vSy, vSz;')
        .replace('#include <color_fragment>', [
          'int si = int(vAM.x+.5); vec4 sA = uTA[si], sB = uTB[si]; vec3 pc = uPal[int(vAM.y+.5)]; float cAO = vAM.z/255.; vec3 bn = normalize(vBN); float mh = .5; vec3 mnd = vec3(0.); float cR = sA.w, cM = sB.x; vec3 cE = vec3(0.);',
          'if (sA.x > -.5) { vec3 al; mlTri(sA.x, vBP, bn, sA.y, al, mnd, mh); vec3 t = al*sB.y; pc *= mix(vec3(1.), t, .85); pc *= mix(1., .35+1.3*mh, sB.z*.6); mnd *= sA.z;',
          '  cR *= mix(1.15, .85, mh); if (cM > .5) { float g = mvn(vBP.xy*9.+vBP.z*7.)*mvn(vBP.zy*23.); cR += g*.22 + (1.-cAO)*.35; pc *= 1.-g*.28; } }',
          'if (si == 31) { cE = pc*3.5*(1.+uHeat); pc *= .2; }',
          'float mud = uMud*smoothstep(.55, .02, vBP.y + (mfb(vBP.xz*14.+vBP.y*9.)-.5)*.35); pc = mix(pc, vec3(.055,.038,.022), mud*.8); cR = mix(cR, .92, mud); cM *= 1.-mud*.85;',
          'pc *= mix(.42, 1., smoothstep(0., .85, cAO)); cR *= 1.-uWet*.45; pc *= 1.-uWet*.28*(1.-cM);',
          'diffuseColor.rgb = pc;'].join('\n'))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(cR, .06, 1.);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = cM;')
        .replace('#include <normal_fragment_maps>', [
          'float fcs = gl_FrontFacing ? 1. : -1.; vec3 nb2 = bn + mnd - bn*dot(mnd, bn); normal = normalize(vSx*nb2.x + vSy*nb2.y + vSz*nb2.z)*fcs;'].join('\n'))
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += cE + uGlow; { float fr = pow(1.-abs(dot(normalize(vViewPosition), normal)), 4.); totalEmissiveRadiance += pc*fr*sB.w*.35; }')
        .replace('#include <aomap_fragment>', 'float ambientOcclusion = mix(.25, 1., cAO); reflectedLight.indirectDiffuse *= ambientOcclusion; reflectedLight.indirectSpecular *= ambientOcclusion*ambientOcclusion;');
    });
  };
  /* ---------------------------------------------------------------- static world: uv in metres, aS = [layer, glow, ao, height above ground], aT = paint */
  /* surface: repeats per metre, bump strength, roughness */
  var WS = {}; [['plaster', .33, .9, .94], ['planks', .42, 1, .80], ['beam', .8, 1, .84], ['ashlar', .32, 1.1, .88], ['fieldstone', .36, 1.1, .92], ['shingle', .33, 1.2, .86], ['thatch', .5, 1.2, .97], ['bark', .5, 1.1, .95], ['cloth', 1.6, .6, .95], ['leather', 1.2, .6, .7], ['metal', 1, .35, .42], ['cobble', .5, 1.1, .8], ['rock', .3, 1.1, .9], ['dirt', .4, .9, .95], ['quilt', 1.2, .8, .95], ['snow', .3, .7, .7], ['litter', .5, .8, .95],
    ['claytile', .5, 1.1, .84], ['dressed', .45, .8, .72], ['flag', .42, 1, .78], ['chequer', .42, .7, .16], ['brick', .6, 1.1, .9], ['panel', .33, 1, .5], ['damask', .5, .8, .82], ['fort', .4, 1.1, .92]].forEach(function (w) { WS[ML.id[w[0]]] = w; });
  ML.world = function (o) {
    o = o || {}; var A = [], MW = [], T = CL.assets.tex; for (var i = 0; i < NL; i++) { var w = WS[i] || [0, .4, .8, .9], m = T[i].m, lm = m.map(lin), av = (lm[0] + lm[1] + lm[2]) / 3; A.push(new THREE.Vector4(w[1], w[2], w[3], 1)); MW.push(new THREE.Vector3(.95 / (lm[0] * .8 + av * .2), .95 / (lm[1] * .8 + av * .2), .95 / (lm[2] * .8 + av * .2))); }
    var m2 = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, side: o.side == null ? THREE.DoubleSide : o.side }); m2.userData.u = { uWS: { value: A }, uWM: { value: MW }, uLamp: ML.U.uLamp };
    return patch(m2, 'world', function (sh) {
      bind(sh, m2.userData.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aS; attribute vec3 aT; attribute vec2 aU; varying vec4 vS; varying vec3 vT, vWp, vWn; varying vec2 vU;').replace('#include <project_vertex>', ['vec4 wq = vec4(transformed, 1.); vec3 wnn = objectNormal;', '#ifdef USE_INSTANCING', ' wq = instanceMatrix*wq; wnn = mat3(instanceMatrix)*wnn;', '#endif', 'vWp = (modelMatrix*wq).xyz; vWn = mat3(modelMatrix)*wnn; vS = aS; vT = aT; vU = aU;', '#ifdef USE_INSTANCING_COLOR', ' if (abs(aS.x-9.) < .5 && aS.y < .001) vT *= instanceColor; else if (abs(aS.x-14.) < .5) vT *= .78+.44*fract(instanceMatrix[3].x*.371+instanceMatrix[3].z*.713);', '#endif', '#include <project_vertex>'].join('\n'));
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + ML.GLSL + '\nuniform vec4 uWS[' + NL + ']; uniform vec3 uWM[' + NL + ']; uniform float uLamp; varying vec4 vS; varying vec3 vT, vWp, vWn; varying vec2 vU;')
        .replace('#include <color_fragment>', [
          'float L = floor(vS.x+.5); int li = int(L); vec4 ws = uWS[li]; vec2 uu = vU*ws.x, dx = dFdx(uu), dy = dFdy(uu); vec3 px = dFdx(vWp), py = dFdy(vWp); vec4 q4 = textureGrad(uMA, vec3(uu, L), dx, dy); vec3 al = q4.rgb; vec3 nh = vec3(textureGrad(uMN, vec3(uu, L), dx, dy).xy, q4.a); vec3 wn = normalize(vWn); if (!gl_FrontFacing) wn = -wn;',
          'float big = mfb(vWp.xz*.23+vWp.y*.31), fine = mfb(vWp.xy*1.7+vWp.z*1.3); vec3 bc = al*uWM[li]; if (li == ' + ML.id.plaster + ') bc = mix(vec3(dot(bc, vec3(.333)))*.35+.65, bc, .24); if (li == ' + ML.id.dressed + ') bc = mix(vec3(dot(bc, vec3(.333)))*.5+.5, bc, .35); bc *= vT; float ro = ws.z*mix(1.1,.92,nh.z), me = 0.; bc *= .80+.42*big;',
          'if (li == ' + ML.id.metal + ') { me = 1.; ro += fine*.25; bc *= 1.-fine*.35; float rust = smoothstep(.52,.72,big+fine*.2); bc = mix(bc, vec3(.16,.065,.025), rust*.75); me *= 1.-rust*.8; ro = mix(ro, .9, rust); }',
          'float gy = vS.w; float splash = smoothstep(1.1, .0, gy+(fine-.5)*.9)*step(gy, 50.); bc *= mix(vec3(1.), vec3(.52,.45,.36), splash*.65);',
          'float up = wn.y; float run = mvn(vec2(vU.x*3.1, vU.y*.22+big*2.)); if (abs(up) < .5) bc *= 1.-.22*smoothstep(.45,.85,run);',
          'float stone = (li == ' + ML.id.ashlar + ' || li == ' + ML.id.fieldstone + ' || li == ' + ML.id.rock + ' || li == ' + ML.id.shingle + ' || li == ' + ML.id.cobble + ' || li == ' + ML.id.thatch + ' || li == ' + ML.id.claytile + ' || li == ' + ML.id.fort + ' || li == ' + ML.id.flag + ' || li == ' + ML.id.brick + ') ? 1. : 0.; float moss = stone*smoothstep(.62,.90, big*.75+fine*.25+(.5-nh.z)*.22+max(up,0.)*.10+smoothstep(1.6,0.,gy)*.14)*(li == ' + ML.id.cobble + ' ? .4 : 1.)*step(gy, 50.); bc = mix(bc, vec3(.060,.078,.026)*(.6+nh.z), moss*.5); ro = mix(ro, .97, moss);',
          'float sn = mSnow(vWp.xz)*smoothstep(.35,.75,up); bc = mix(bc, vec3(.82,.86,.92), sn); ro *= 1.-uWet*.5*(up > .3 ? 1. : .6); bc *= 1.-uWet*.32*(1.-me); float cav = mix(.62, 1.12, nh.z); vec3 glow = vec3(0.); if (vS.y > .001) { glow = vT*(vS.y > 19. ? vS.y-20. : vS.y > 9. ? vS.y : vS.y > 6. ? (vS.y-6.)*(gl_FrontFacing ? .10+uLamp : 1.2-uLamp*.9) : vS.y*uLamp); bc = mix(bc, vec3(.03), .6); ro = .25; me = 0.; }',
          'diffuseColor.rgb = bc*cav*mix(.5, 1., vS.z);'].join('\n'))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(ro, .05, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = me;')
        .replace('#include <normal_fragment_maps>', ['{ vec2 d1 = dFdx(vU), d2 = dFdy(vU); float det = d1.x*d2.y-d1.y*d2.x; float sg = det < 0. ? -1. : 1.; vec3 Tg = (px*d2.y-py*d1.y)*sg, Bg = (py*d1.x-px*d2.x)*sg; float tl = length(Tg), bl = length(Bg); if (tl > 1e-9 && bl > 1e-9) { vec2 nn = (nh.xy*2.-1.)*ws.y*(1.-moss*.5)*(1.-sn); wn = normalize(wn + Tg/tl*nn.x + Bg/bl*nn.y); } normal = normalize((viewMatrix*vec4(wn, 0.)).xyz); }'].join('\n'))
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow;')
        .replace('#include <aomap_fragment>', 'float wa = vS.z*mix(.7,1.,nh.z); reflectedLight.indirectDiffuse *= wa; reflectedLight.indirectSpecular *= wa*wa;');
    });
  };
  ML.U.uLamp = { value: 0 };
  /* rocks and anything without uv: three-sided projection in object space, moss and snow by world up */
  ML.tri = function (o) {
    var m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), L = ML.id[o.layer || 'rock'].toFixed(1);
    return patch(m, 'tri' + L + (o.moss || 0) + (o.scale || .3), function (sh) {
      bind(sh);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOp, vOn, vWp, vWn;').replace('#include <project_vertex>', ['vec4 wq = vec4(transformed, 1.); vec3 wnn = objectNormal; float osc = 1.;', '#ifdef USE_INSTANCING', ' wq = instanceMatrix*wq; wnn = mat3(instanceMatrix)*wnn; osc = length(instanceMatrix[0].xyz);', '#endif', 'vWp = (modelMatrix*wq).xyz; vWn = mat3(modelMatrix)*wnn; vOp = transformed*osc; vOn = objectNormal;', '#include <project_vertex>'].join('\n'));
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + ML.GLSL + '\nvarying vec3 vOp, vOn, vWp, vWn;')
        .replace('#include <color_fragment>', ['#include <color_fragment>', 'vec3 wn = normalize(vWn), al, nd; float h; mlTri(' + L + ', vWp, wn, ' + (o.scale || .3).toFixed(3) + ', al, nd, h); float n1 = mfb(vWp.xz*.6+vWp.y), n2 = mfb(vWp.zy*2.3); vec3 bc = al*vec3(1.,.96,.9)*(.75+.5*n1); float lich = smoothstep(.62,.7,n2)*smoothstep(.4,.7,n1); bc = mix(bc, vec3(.42,.43,.30), lich*.45);',
          'float ms = smoothstep(.35,.8, wn.y+(n1-.5)*1.1+(h-.5)*.4)*' + (o.moss || 0).toFixed(2) + '; bc = mix(bc, mix(vec3(.05,.075,.018), vec3(.11,.14,.035), h), ms); float sn = mSnow(vWp.xz)*smoothstep(.4,.7,wn.y); bc = mix(bc, vec3(.8,.85,.92), sn); float ro = mix(.86,.97,ms)*(1.-uWet*.45); bc *= 1.-uWet*.3; diffuseColor.rgb *= bc*(.55+.6*h);'].join('\n'))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = ro;')
        .replace('#include <normal_fragment_maps>', 'wn = normalize(wn + (nd-wn*dot(nd,wn))*1.1*(1.-ms*.5)); normal = normalize((viewMatrix*vec4(wn,0.)).xyz);')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= .5+.5*h;');
    });
  };
  ML.skin = function (map, tint, undead) {
    var m = new THREE.MeshStandardMaterial({ map: map, color: tint || 0xffffff, roughness: .56, metalness: 0, skinning: true });
    return patch(m, 'skin' + (undead ? 'u' : ''), function (sh) {
      bind(sh);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aM; varying vec4 vAM; varying vec3 vBP;').replace('#include <project_vertex>', 'vAM = aM; vBP = position;\n#include <project_vertex>');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + ML.GLSL + '\nvarying vec4 vAM; varying vec3 vBP;')
        .replace('#include <map_fragment>', '#include <map_fragment>\nfloat cAO = vAM.z/255.; ' + (undead ? '{ float g = dot(diffuseColor.rgb, vec3(.3,.6,.1)); float v = mfb(vBP.xy*22.+vBP.z*17.); diffuseColor.rgb = mix(vec3(g)*vec3(.62,.72,.70), vec3(.10,.09,.12), smoothstep(.5,.72,v)*.75); }' : 'diffuseColor.rgb *= vec3(1.02,.96,.92);') + ' diffuseColor.rgb *= mix(vec3(.38,.24,.2), vec3(1.), smoothstep(0.,.9,cAO));')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness*(.85+.3*mfb(vBP.xy*180.+vBP.z*90.))*(1.-uWet*.35);')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(.3,1.,cAO); reflectedLight.indirectSpecular *= cAO*cAO;\n{ vec3 V = normalize(vViewPosition); float fr = pow(1.-saturate(dot(V, normal)), 3.); reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(1.,.35,.22)*fr*.10*cAO; }');
    });
  };
  ML.hair = function (map, tint) { var m = new THREE.MeshStandardMaterial({ map: map, color: tint || 0xffffff, roughness: .62, metalness: 0, skinning: true, alphaTest: .42, side: THREE.DoubleSide }); m.userData.surf = true; return m; };
  /* fur and beards: shells grown along the normal, strands carved by a hash of the root position */
  ML.fur = function (col, dens) {
    var m = new THREE.MeshStandardMaterial({ color: col, roughness: .95, metalness: 0, skinning: true });
    return patch(m, 'fur' + (dens || 520), function (sh) {
      bind(sh);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aM; attribute float aSh; uniform float uTime; varying float vSh; varying vec3 vRoot;')
        .replace('#include <begin_vertex>', 'vec3 transformed = position; vRoot = position; vSh = aSh; { float L = aM.w*.001; transformed += (normal*(1.-aSh*.35) + vec3(sin(uTime*2.1+position.x*9.)*.08, -.62*aSh, .12*aSh))*L*aSh; }');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSh; varying vec3 vRoot;\nfloat fh(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }')
        .replace('#include <color_fragment>', 'if (vSh > .001) { vec3 q = vRoot*' + (dens || 520).toFixed(1) + ', c = floor(q), f = fract(q)-.5; float r = fh(c); if (vSh > .25+.75*r || length(f) > mix(.72,.16,vSh)) discard; diffuseColor.rgb *= .75+.5*fh(c+7.); } diffuseColor.rgb *= mix(.28, 1.15, vSh);');
    });
  };
})();
