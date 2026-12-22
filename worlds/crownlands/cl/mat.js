/* CROWNLANDS materials. One texture array holds every surface (albedo + normal/height, see cl/data/tex.js),
   so a whole village or a fully armoured knight draws with a single material.
     CL.ML.init(renderer)              upload the arrays (once, before building the world)
     CL.ML.id.plaster                  layer number by name
     CL.ML.world(opts)                 static geometry: uv in metres, aS = [layer, glow, ao, height above ground], aT = paint
     CL.ML.tri(opts)                   rocks and props without uv: world or object space triplanar
     CL.ML.char(palette, opts)         skinned characters: attribute aM = [surface, palette slot, ao, fur length] */
(function () {
  'use strict';
  var CL = window.CL, ML = CL.ML = { id: {}, U: { uMA: { value: null }, uMN: { value: null }, uWet: { value: 0 }, uSnow: { value: 0 }, uTime: { value: 0 } } };
  var IDX = ['grass', 'litter', 'dirt', 'rock', 'cliff', 'gravel', 'sand', 'cobble', 'snow', 'plaster', 'planks', 'beam', 'ashlar', 'fieldstone', 'shingle', 'thatch', 'bark', 'cloth', 'leather', 'metal', 'mail', 'quilt', 'fur', 'scales'];
  IDX.forEach(function (n, i) { ML.id[n] = i; });
  var lin = function (c) { return c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); };
  ML.lin = lin;
  ML.col = function (hex) { var c = new THREE.Color(hex); c.r = lin(c.r); c.g = lin(c.g); c.b = lin(c.b); return c; };   // sRGB hex -> linear colour

  ML.init = function (renderer, size) {
    var gl = renderer.getContext(), T = CL.assets.tex, n = T.length, W = size || 1024, mips = Math.log2(W) + 1;
    var cv = W === 1024 ? null : document.createElement('canvas'), cx = null; if (cv) { cv.width = cv.height = W; cx = cv.getContext('2d'); }
    function up(key, fmt) {
      var t = gl.createTexture(), P = 35866; renderer.state.bindTexture(P, t);
      gl.texStorage3D(P, mips, fmt, W, W, n);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      for (var i = 0; i < n; i++) { var im = T[i][key]; if (cx) { cx.drawImage(im, 0, 0, W, W); } gl.texSubImage3D(P, 0, 0, 0, i, W, W, 1, gl.RGBA, gl.UNSIGNED_BYTE, cx ? cv : im); if (im.close) im.close(); T[i][key] = null; }
      gl.generateMipmap(P);
      gl.texParameteri(P, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(P, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(P, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(P, gl.TEXTURE_WRAP_T, gl.REPEAT);
      var ext = gl.getExtension('EXT_texture_filter_anisotropic'); if (ext) gl.texParameterf(P, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      renderer.state.unbindTexture();
      var tex = new THREE.DataTexture2DArray(null, W, W, n), pr = renderer.properties.get(tex); pr.__webglTexture = t; pr.__webglInit = true; pr.__version = tex.version; return tex;
    }
    ML.U.uMA.value = up('a', gl.SRGB8_ALPHA8); ML.U.uMN.value = up('b', gl.RGBA8);
  };

  /* shared sampling code */
  ML.GLSL = [
    'precision highp sampler2DArray;',
    'uniform sampler2DArray uMA, uMN; uniform float uWet, uSnow;',
    'float mh1(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }',
    'float mvn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mh1(i),mh1(i+vec2(1,0)),f.x), mix(mh1(i+vec2(0,1)),mh1(i+vec2(1,1)),f.x), f.y); }',
    'float mfb(vec2 p){ return mvn(p)*.5+mvn(p*2.03+7.1)*.25+mvn(p*4.1+3.3)*.15+mvn(p*8.3+1.7)*.1; }',
    'void mlTri(float L, vec3 p, vec3 n, float s, out vec3 al, out vec3 nd, out float h){',
    '  vec3 w = pow(abs(n), vec3(5.)); w /= (w.x+w.y+w.z); vec3 q = p*s, dx = dFdx(q), dy = dFdy(q); al = vec3(0.); nd = vec3(0.); h = 0.;',
    '  if (w.x > .02) { vec3 c = vec3(q.zy, L); al += w.x*textureGrad(uMA, c, dx.zy, dy.zy).rgb; vec3 t = textureGrad(uMN, c, dx.zy, dy.zy).xyz; nd += w.x*vec3(0., t.y*2.-1., t.x*2.-1.); h += w.x*t.z; }',
    '  if (w.y > .02) { vec3 c = vec3(q.xz, L); al += w.y*textureGrad(uMA, c, dx.xz, dy.xz).rgb; vec3 t = textureGrad(uMN, c, dx.xz, dy.xz).xyz; nd += w.y*vec3(t.x*2.-1., 0., t.y*2.-1.); h += w.y*t.z; }',
    '  if (w.z > .02) { vec3 c = vec3(q.xy, L); al += w.z*textureGrad(uMA, c, dx.xy, dy.xy).rgb; vec3 t = textureGrad(uMN, c, dx.xy, dy.xy).xyz; nd += w.z*vec3(t.x*2.-1., t.y*2.-1., 0.); h += w.z*t.z; }',
    '}'
  ].join('\n');
  function bind(sh, extra) { ['uMA', 'uMN', 'uWet', 'uSnow', 'uTime'].forEach(function (k) { sh.uniforms[k] = ML.U[k]; }); for (var k in extra || {}) sh.uniforms[k] = extra[k]; }
  ML.bind = bind;
  function patch(m, key, f) { m.onBeforeCompile = f; m.customProgramCacheKey = function () { return 'cl-' + key; }; m.userData.surf = true; return m; }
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
  var WS = {}; [['plaster', .42, .7, .94], ['planks', .55, .9, .82], ['beam', .6, .9, .84], ['ashlar', .32, 1, .88], ['fieldstone', .36, 1.1, .92], ['shingle', .5, 1.1, .88], ['thatch', .6, 1, .97], ['bark', .5, 1, .95], ['cloth', 1.2, .5, .95], ['leather', 1.2, .6, .7], ['metal', 1, .35, .42], ['cobble', .38, 1.1, .8], ['rock', .3, 1, .9], ['dirt', .4, .8, .95], ['quilt', 1.2, .8, .95], ['snow', .3, .6, .7], ['litter', .5, .8, .95]].forEach(function (w) { WS[ML.id[w[0]]] = w; });
  ML.world = function (o) {
    o = o || {}; var A = [], MW = [], T = CL.assets.tex; for (var i = 0; i < 24; i++) { var w = WS[i] || [0, .4, .8, .9], m = T[i].m, lm = m.map(lin), av = (lm[0] + lm[1] + lm[2]) / 3; A.push(new THREE.Vector4(w[1], w[2], w[3], 1)); MW.push(new THREE.Vector3(.95 / (lm[0] * .8 + av * .2), .95 / (lm[1] * .8 + av * .2), .95 / (lm[2] * .8 + av * .2))); }
    var m2 = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, side: o.side == null ? THREE.DoubleSide : o.side }); m2.userData.u = { uWS: { value: A }, uWM: { value: MW }, uLamp: ML.U.uLamp };
    return patch(m2, 'world', function (sh) {
      bind(sh, m2.userData.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aS; attribute vec3 aT; attribute vec2 aU; varying vec4 vS; varying vec3 vT, vWp, vWn; varying vec2 vU;').replace('#include <project_vertex>', ['vec4 wq = vec4(transformed, 1.); vec3 wnn = objectNormal;', '#ifdef USE_INSTANCING', ' wq = instanceMatrix*wq; wnn = mat3(instanceMatrix)*wnn;', '#endif', 'vWp = (modelMatrix*wq).xyz; vWn = mat3(modelMatrix)*wnn; vS = aS; vT = aT; vU = aU;', '#include <project_vertex>'].join('\n'));
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + ML.GLSL + '\nuniform vec4 uWS[24]; uniform vec3 uWM[24]; uniform float uLamp; varying vec4 vS; varying vec3 vT, vWp, vWn; varying vec2 vU;')
        .replace('#include <color_fragment>', [
          'float L = floor(vS.x+.5); int li = int(L); vec4 ws = uWS[li]; vec2 uu = vU*ws.x, dx = dFdx(uu), dy = dFdy(uu); vec3 px = dFdx(vWp), py = dFdy(vWp); vec3 al = textureGrad(uMA, vec3(uu, L), dx, dy).rgb; vec3 nh = textureGrad(uMN, vec3(uu, L), dx, dy).xyz; vec3 wn = normalize(vWn); if (!gl_FrontFacing) wn = -wn;',
          'float big = mfb(vWp.xz*.23+vWp.y*.31), fine = mfb(vWp.xy*1.7+vWp.z*1.3); vec3 bc = al*uWM[li]*vT; float ro = ws.z*mix(1.1,.92,nh.z), me = 0.; bc *= .80+.42*big;',
          'if (li == ' + ML.id.metal + ') { me = 1.; ro += fine*.25; bc *= 1.-fine*.35; float rust = smoothstep(.52,.72,big+fine*.2); bc = mix(bc, vec3(.16,.065,.025), rust*.75); me *= 1.-rust*.8; ro = mix(ro, .9, rust); }',
          'float gy = vS.w; float splash = smoothstep(1.1, .0, gy+(fine-.5)*.9)*step(gy, 50.); bc *= mix(vec3(1.), vec3(.52,.45,.36), splash*.65);',
          'float up = wn.y; float run = mvn(vec2(vU.x*3.1, vU.y*.22+big*2.)); if (abs(up) < .5) bc *= 1.-.22*smoothstep(.45,.85,run);',
          'float stone = (li == ' + ML.id.ashlar + ' || li == ' + ML.id.fieldstone + ' || li == ' + ML.id.rock + ' || li == ' + ML.id.shingle + ' || li == ' + ML.id.cobble + ' || li == ' + ML.id.thatch + ') ? 1. : 0.; float moss = stone*smoothstep(.60,.86, big*.75+fine*.35+max(up,0.)*.16+smoothstep(1.6,0.,gy)*.12)*(li == ' + ML.id.cobble + ' ? .4 : 1.); bc = mix(bc, vec3(.055,.082,.022)*(.6+nh.z), moss*.55); ro = mix(ro, .97, moss);',
          'float sn = uSnow*smoothstep(.35,.75,up); bc = mix(bc, vec3(.82,.86,.92), sn); ro *= 1.-uWet*.5*(up > .3 ? 1. : .6); bc *= 1.-uWet*.32*(1.-me); float cav = mix(.62, 1.12, nh.z); vec3 glow = vec3(0.); if (vS.y > .001) { glow = vT*vS.y*(vS.y > 9. ? 1. : uLamp); bc = mix(bc, vec3(.03), .6); ro = .25; me = 0.; }',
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
          'float ms = smoothstep(.35,.8, wn.y+(n1-.5)*1.1+(h-.5)*.4)*' + (o.moss || 0).toFixed(2) + '; bc = mix(bc, mix(vec3(.05,.075,.018), vec3(.11,.14,.035), h), ms); float sn = uSnow*smoothstep(.4,.7,wn.y); bc = mix(bc, vec3(.8,.85,.92), sn); float ro = mix(.86,.97,ms)*(1.-uWet*.45); bc *= 1.-uWet*.3; diffuseColor.rgb *= bc*(.55+.6*h);'].join('\n'))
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
