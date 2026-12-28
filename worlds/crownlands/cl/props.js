/* CROWNLANDS scanned models: furniture, statues, chandeliers, doors, barrels, boulders, stumps, ferns and ships, photographed
   from real things (Poly Haven, CC0; cl/data/props*.js, made by tools props.py). Every model has two or three levels of
   detail and draws with one shared material: one texture array holds all pictures.
     CL.Props.load() -> promise      CL.Props.geo('throne', level)      CL.Props.mat() / .mask()
     CL.Props.define(blocks)         makes every model a block:  CL.blocks.put('p:throne', x, y, z, yaw, scale, tint)
     CL.Props.mesh('chest', scene)   a single one that moves (doors, lids)                                             */
(function () {
  'use strict';
  var CL = window.CL, ML = CL.ML, D = window.CLDATA || {}, P = CL.Props = { g: {}, U: { uPA: { value: null }, uPN: { value: null }, uPK: { value: null } }, scale: {} }, mats = {};
  P.names = Object.keys(D.props || {});
  function bytes(b64) { var s = atob(b64), n = s.length, u = new Uint8Array(n); for (var i = 0; i < n; i++) u[i] = s.charCodeAt(i); return u; }
  function shape(d, l) {
    return CL.assets.inflate(l.d).then(function (buf) {
      var n = l.n, q = new Uint16Array(buf, 0, n * 3), nn = new Int8Array(buf, n * 6, n * 3), uv, o = n * 9, k, i, pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), u2 = new Uint16Array(n * 2), kk = new Float32Array(n);
      uv = new Uint16Array(buf.slice(o, o + n * 4)); o += n * 4; k = new Uint8Array(buf, o, n); o += n; var ix = new Uint16Array(buf.slice(o, o + l.t * 6));
      for (i = 0; i < n; i++) { for (var c = 0; c < 3; c++) { pos[i * 3 + c] = d.lo[c] + q[i * 3 + c] / 65535 * d.sz[c]; nor[i * 4 + c] = nn[i * 3 + c]; } u2[i * 2] = uv[i * 2]; u2[i * 2 + 1] = uv[i * 2 + 1]; kk[i] = d.m[k[i]]; }
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aU', new THREE.BufferAttribute(u2, 2, true)); g.setAttribute('aK', new THREE.BufferAttribute(kk, 1)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.userData.us = d.us;
      if (d.us > 1.001) { var f = new Float32Array(n * 2); for (i = 0; i < n * 2; i++) f[i] = u2[i] / 65535 * d.us; g.setAttribute('aU', new THREE.BufferAttribute(f, 2)); } return g;
    });
  }
  P.load = function () { return Promise.all(P.names.map(function (n) { var d = D.props[n]; return Promise.all(d.l.map(function (l) { return shape(d, l); })).then(function (g) { P.g[n] = g; d.l = null; }); })); };
  P.info = function (n) { return D.props[n]; };
  P.init = function (renderer) { var T = D.propTex; ['ship', 'galleon'].forEach(function (n) { T[D.props[n].m[2]].k = 3; }); P.U.uPK.value = T.map(function (t) { return t.k; }); var p = CL.packLayers(renderer, T, 512); P.U.uPA.value = p.a; P.U.uPN.value = p.b; P.packed = p; return p.ready; };
  function make(kind) {
    var m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, side: kind === 'mask' ? THREE.DoubleSide : THREE.FrontSide }), n = D.propTex.length;
    return ML.patch(m, 'prop' + kind, function (sh) {
      ML.bind(sh, P.U); sh.uniforms.uLamp = ML.U.uLamp; if (kind === 'mask') Object.assign(sh.uniforms, OASIS.Kit.Wind.uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aU; attribute float aK; varying vec2 vU; varying float vK; varying vec3 vWp, vWn, vTn;' + (kind === 'mask' ? 'uniform float uWindT, uWindStr; uniform vec2 uWindDir;' : ''))
        .replace('#include <project_vertex>', ['vec4 wq = vec4(transformed, 1.); vec3 wnn = objectNormal; vTn = vec3(1.);', '#ifdef USE_INSTANCING', ' wq = instanceMatrix*wq; wnn = mat3(instanceMatrix)*wnn;', '#endif', '#ifdef USE_INSTANCING_COLOR', ' vTn = instanceColor;', '#endif', 'vWp = (modelMatrix*wq).xyz; vWn = mat3(modelMatrix)*wnn; vU = aU; vK = aK;', '#include <project_vertex>'].join('\n'));
      if (kind === 'mask') sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n{ vec3 ro = instanceMatrix[3].xyz; float k = position.y*position.y*.10; transformed.xz += uWindDir*(sin(uWindT*1.6+ro.x*.35+ro.z*.27+position.x*1.3)*.6+.4)*uWindStr*k; }\n#endif');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + ML.GLSL + '\nuniform sampler2DArray uPA, uPN; uniform float uPK[' + n + '], uLamp; varying vec2 vU; varying float vK; varying vec3 vWp, vWn, vTn;')
        .replace('#include <color_fragment>', [
          'float L = floor(vK+.5); vec4 q4 = texture(uPA, vec3(vU, L)); vec2 nh = texture(uPN, vec3(vU, L)).xy*2.-1.; vec3 wn = normalize(vWn), bc = q4.rgb*vTn, glow = vec3(0.); if (!gl_FrontFacing) wn = -wn;',
          kind === 'mask' ? 'if (q4.a < .42) discard; float ro = .78, me = 0.;' : 'float me = smoothstep(.46,.54,q4.a), ro = me > .5 ? (q4.a-.5)*2. : q4.a*2.;',
          kind === 'mask' ? '' : 'float sail = step(2.5, uPK[int(L)]); bc *= mix(vec3(1.), vec3(2.0,1.82,1.45), sail); if (uPK[int(L)] > 1.5 && sail < .5) { bc = vec3(.10,.09,.07); ro = .15; me = 0.; glow = vec3(1.,.55,.20)*(.05+2.6*uLamp); }',
          kind === 'rock' ? 'float n1 = mfb(vWp.xz*.6+vWp.y), n2 = mfb(vWp.zy*2.3); bc *= .75+.5*n1; vec4 bio = mBio(vWp.xz); float ms = smoothstep(.45,.85, wn.y+(n1-.5)*1.1)*(1.-bio.x)*.55; bc = mix(bc, vec3(.060,.082,.024)*(.6+q4.g*2.), ms); ro = mix(clamp(ro,.5,1.), .97, ms);' : '',
          'float sn = ' + (kind === 'solid' ? '0.' : 'mSnow(vWp.xz)*smoothstep(.35,.7,wn.y)') + '; bc = mix(bc, vec3(.82,.86,.92), sn); ro = mix(ro*(1.-uWet*.4), .8, sn); bc *= 1.-uWet*.28*(1.-me); me *= 1.-sn; diffuseColor.rgb = bc;'].join('\n'))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(ro, .06, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = me;')
        .replace('#include <normal_fragment_maps>', ['{ vec3 px = dFdx(vWp), py = dFdy(vWp); vec2 d1 = dFdx(vU), d2 = dFdy(vU); float det = d1.x*d2.y-d1.y*d2.x; float sg = det < 0. ? -1. : 1.; vec3 Tg = (px*d2.y-py*d1.y)*sg, Bg = (py*d1.x-px*d2.x)*sg; float tl = length(Tg), bl = length(Bg); if (tl > 1e-9 && bl > 1e-9) wn = normalize(wn + (Tg/tl*nh.x + Bg/bl*nh.y)*(1.-sn)*1.1); ' + (kind === 'mask' ? 'wn = normalize(wn + vec3(0.,.8,0.)); ' : '') + 'normal = normalize((viewMatrix*vec4(wn, 0.)).xyz); }'].join('\n'))
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow;');
      if (kind === 'solid') sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\n reflectedLight.directDiffuse += directionalLights[0].color*diffuseColor.rgb*sail*.20;\n#endif');
      if (kind === 'mask') sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\n reflectedLight.directDiffuse += directionalLights[0].color*diffuseColor.rgb*.16;\n#endif');
    });
  }
  P.mat = function (kind) { kind = kind || 'solid'; return mats[kind] || (mats[kind] = make(kind)); };
  P.kind = function (n) { var d = D.props[n]; return d.rock ? 'rock' : d.m.every(function (k) { return D.propTex[k].k === 1; }) ? 'mask' : 'solid'; };
  P.geo = function (n, l) { var g = P.g[n]; return g[Math.min(l || 0, g.length - 1)]; };
  /* every model becomes a block. size: how far each level is seen, by the model's own size */
  P.define = function (B) {
    P.names.forEach(function (n) {
      var d = D.props[n], r = Math.hypot(d.sz[0], d.sz[2]) / 2, h = d.sz[1], big = Math.max(r * 2, h), k = P.kind(n), s = P.scale[n] || 1;
      var gg = P.g[n]; if (gg[2] && gg[2].index.count > gg[1].index.count) gg = P.g[n] = [gg[0], gg[1]];
      B.def('p:' + n, gg, { near: Math.min(60, 4 + big * 7) * s, mid: Math.min(260, 14 + big * 34) * s, far: Math.min(1700, 40 + big * 95) * s, r: r * s, h: Math.max(h, .2) * s, low: d.lo[1] * s, mat: k, prop: 1, cast: k !== 'mask' && big > .25 });
    });
  };
  P.mesh = function (n, parent, l) { var m = new THREE.Mesh(P.geo(n, l || 0), P.single(P.kind(n))); m.castShadow = m.receiveShadow = true; if (parent) parent.add(m); return m; };
  /* a material of its own for single meshes: three.js must not swing one material between stamped and single things */
  P.single = function (kind) { var k = '1' + kind; return mats[k] || (mats[k] = make(kind)); };
})();
