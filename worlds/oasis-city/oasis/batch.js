/* =====================================================================================
   OASIS CITY · batch: the whole static city in a few dozen draws.
   The game builds the city from about 400,000 small pieces in thousands of instanced meshes, and all of them went to the
   graphics card one mesh at a time. Here every piece gets a row in one data texture (place, colour, material). Pieces of the
   same shape are drawn together, and each frame only a list of row numbers is chosen: blocks in view, biggest pieces first,
   down to the size of one pixel. Nothing that could be seen is left out.
   The game keeps its own meshes: when it moves, hides or recolours one, the rows follow; one that keeps moving is handed back.
   Loaded after look.js and street.js, before speed.js.  C.batch.off() turns it off for a comparison.
   ===================================================================================== */
(function () {
  'use strict';
  var C = window.OC; if (!C || typeof sc === 'undefined' || typeof ren === 'undefined') return;
  var gl = ren.getContext(); if (!ren.capabilities.isWebGL2 || gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) < 4) return;
  var CELL = 80, W = 2048, BIG = 40, MINPX = 0.9, FAR = 1420;
  var A = C.batch = { sources: 0, pieces: 0, sets: [], on: true, occlude: true, cull: true, pre: true, evicted: 0 };

  /* ---------- which meshes, and what they share ---------- */
  function hash(a, h) { for (var i = 0; i < a.length; i++) { h = Math.imul(h ^ Math.round(a[i] * 4096), 16777619); } return h; }
  var shapes = new Map(), byKey = {};
  function shape(g) { var k = shapes.get(g); if (k) return k; var h = 2166136261 | 0, n = Object.keys(g.attributes).sort(); n.forEach(function (x) { h = hash(g.attributes[x].array, h); }); if (g.index) h = hash(g.index.array, h); k = n.join() + g.attributes.position.count + ':' + h; if (!byKey[k]) byKey[k] = g; shapes.set(g, k); return k; }
  function plain(m) { return !(m.map || m.alphaMap || m.emissiveMap || m.normalMap || m.bumpMap || m.roughnessMap || m.metalnessMap || m.envMap || m.aoMap || m.lightMap || m.displacementMap || m.transparent || m.alphaTest || m._obc || m.ocSkip || m.polygonOffset || !m.depthWrite || !m.depthTest || m.clippingPlanes || m.wireframe); }
  function family(m) {
    var c = [m.type, m.side, +!!m.vertexColors, +!!m.flatShading, +m.fog, +m.toneMapped].join();
    if (m.oc && m.oc.key === 'facade' && !m.map) return 'F|' + c;
    if (plain(m) && !m.oc && (m.type === 'MeshStandardMaterial' || m.type === 'MeshBasicMaterial')) return 'P|' + c + ',' + (m.ocGlow == null ? '' : m.ocGlow) + ',' + (m.envMapIntensity || '');
    if (picture(m)) return 'A|' + c + ',' + m.ocGlow + ',' + m.map.image.width + 'x' + m.map.image.height;
    return 'O|' + m.uuid;
  }
  /* boards with a drawn picture each: pictures of one size go into one stack on the card, and all their boards into one draw */
  function picture(m) {
    var t = m.map, i = t && t.image; if (!i || !(i instanceof HTMLCanvasElement) || i.width * i.height < 60000 || m.type !== 'MeshBasicMaterial' || m._obc || m.oc || m.ocSkip || m.side || m.vertexColors) return false;
    if (m.transparent || m.alphaTest || m.alphaMap || m.aoMap || m.lightMap || m.envMap || m.specularMap || m.polygonOffset || !m.depthWrite || !m.depthTest || m.wireframe || m.clippingPlanes || m.blending !== THREE.NormalBlending) return false;
    return t.wrapS === 1001 && t.wrapT === 1001 && t.repeat.x === 1 && t.repeat.y === 1 && !t.offset.x && !t.offset.y && !t.rotation && t.encoding === THREE.LinearEncoding && t.minFilter === THREE.LinearMipmapLinearFilter && t.magFilter === THREE.LinearFilter && t.flipY && t.generateMipmaps;
  }
  var books = [];
  function leaf(b, i) { // one picture into its place in the stack (upside down: the shader turns it)
    var t = b.L[i].t; b.L[i].v = t.version; ren.state.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, b.g); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, b.w, b.h, 1, gl.RGBA, gl.UNSIGNED_BYTE, t.image); b.dirty = true;
  }
  function pressed(b) { if (!b.dirty) return; b.dirty = false; ren.state.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, b.g); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); ren.resetState(); }
  function book(s) {
    var im = s.m.map.image, key = im.width + 'x' + im.height, had = books.find(function (k) { return k.key === key; }); if (had) return had.t;   // one stack for each size, shared by every set
    var L = [], my = mats.filter(function (m) { return m.ocBook === key; }); my.forEach(function (m) { if (L.indexOf(m.map) < 0) L.push(m.map); }); var b = A.book(L, key); my.forEach(function (m) { m.ocLeaf = L.indexOf(m.map); }); return b.t;
  }
  A.book = function (list, key) { // drawings of one size -> a stack on the card
    var im = list[0].image, b = { key: key, L: list.map(function (t) { return { t: t, v: 0 }; }), w: im.width, h: im.height }, an = 1, x = gl.getExtension('EXT_texture_filter_anisotropic'); list.forEach(function (t) { an = Math.max(an, t.anisotropy); });
    var T = gl.TEXTURE_2D_ARRAY, n = b.L.length, t = b.t = new THREE.DataTexture2DArray(null, b.w, b.h, n), q = ren.properties.get(t); b.g = gl.createTexture(); ren.state.activeTexture(gl.TEXTURE0); gl.bindTexture(T, b.g); gl.texStorage3D(T, Math.floor(Math.log2(Math.max(b.w, b.h))) + 1, gl.RGBA8, b.w, b.h, n);
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (x && an > 1) gl.texParameterf(T, x.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(an, ren.capabilities.getMaxAnisotropy()));
    for (var i = 0; i < n; i++) leaf(b, i); pressed(b); q.__webglTexture = b.g; q.__webglInit = true; q.__version = t.version; b.L.forEach(function (l, i) { if (C.lend) C.lend(l.t, function () { return unpress(b, i); }); }); books.push(b); return b;
  };
  function unpress(b, i) { // the drawing back out of the stack, should the game ever want to paint on it again
    var f = gl.createFramebuffer(), d = new Uint8Array(b.w * b.h * 4), old = gl.getParameter(gl.FRAMEBUFFER_BINDING), c = document.createElement('canvas'); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, b.g, 0, i); gl.readPixels(0, 0, b.w, b.h, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.bindFramebuffer(gl.FRAMEBUFFER, old); gl.deleteFramebuffer(f);
    c.width = b.w; c.height = b.h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.buffer), b.w, b.h), 0, 0); return c;
  }
  function usable(o) {
    var m = o.material, g = o.geometry; if (!o.isInstancedMesh || Array.isArray(m) || !m || m.isShaderMaterial || !o.count || o.count < 2 || o.customDepthMaterial || o.userData.live || o.morphTargetInfluences) return false;
    if (m._obc && /=\s*(s|sh|shader)\s*[;,})]/.test(String(m._obc))) return false;                 // the game keeps hold of that shader to steer it
    if (g.isInstancedBufferGeometry || g.drawRange.start || g.drawRange.count !== Infinity || g.morphAttributes.position) return false;
    for (var k in g.attributes) if (g.attributes[k].isInstancedBufferAttribute || g.attributes[k].isInterleavedBufferAttribute) return false;
    return o.onBeforeRender === THREE.Object3D.prototype.onBeforeRender;
  }

  /* ---------- shaders: the row number replaces the instance matrix and colour ---------- */
  var U = { tBI: { value: null }, tBP: { value: null } };
  var FETCH = ['#ifndef USE_INSTANCING', '#define USE_INSTANCING', '#endif', 'uniform highp sampler2D tBI, tBP; attribute float aIdx; mat4 instanceMatrix; vec3 instanceColor; float ocPid; varying vec4 vPa; varying vec3 vPe;',
    'void ocFetch(){ int i = int(aIdx + 0.5) * 4; ivec2 b = ivec2(i % ' + W + ', i / ' + W + '); vec4 a = texelFetch(tBI, b, 0), c = texelFetch(tBI, b + ivec2(1, 0), 0), d = texelFetch(tBI, b + ivec2(2, 0), 0), e = texelFetch(tBI, b + ivec2(3, 0), 0);',
    '  instanceMatrix = mat4(a.x, c.x, d.x, 0.0, a.y, c.y, d.y, 0.0, a.z, c.z, d.z, 0.0, a.w, c.w, d.w, 1.0); instanceColor = e.rgb; int p = int(e.a + 0.5); ocPid = e.a; vPa = vec4(0.0); vPe = vec3(0.0); MORE }'].join('\n');
  function inject(sh, kind, depth) {
    sh.uniforms.tBI = U.tBI; sh.uniforms.tBP = U.tBP; var more = '';
    if (kind === 'P' || kind === 'A') more = 'vec4 q0 = texelFetch(tBP, ivec2(0, p), 0), q1 = texelFetch(tBP, ivec2(1, p), 0); instanceColor *= q0.rgb; vPa = vec4(q0.a, q1.a, 0.0, 0.0); vPe = q1.rgb;';
    var v = sh.vertexShader;
    if (kind === 'F' && !depth) { more = 'vec4 q2 = texelFetch(tBP, ivec2(2, p), 0), q3 = texelFetch(tBP, ivec2(3, p), 0); uStyles = q2.xyz; uGeo = q2.w; uWall = q3.xyz;'; v = 'vec3 uStyles, uWall; float uGeo;\n' + v; }
    sh.vertexShader = (depth ? '' : '#ifndef USE_INSTANCING_COLOR\n#define USE_INSTANCING_COLOR\n#endif\n') + FETCH.replace('MORE', more).replace('void ocFetch', (kind === 'F' && !depth ? 'vec3 uStyles, uWall; float uGeo;\n' : '') + 'void ocFetch') + '\n' + v.replace('vec3 uStyles, uWall; float uGeo;\n', '').replace('void main() {', 'void main() {\n ocFetch();');
    if (kind === 'A' && !depth) { sh.vertexShader = 'varying vec2 vPu;\n' + sh.vertexShader.replace('ocFetch();', 'ocFetch(); vPu = vec2(uv.x, 1.0 - uv.y);'); sh.fragmentShader = '#define USE_MAP\nuniform mediump sampler2DArray tPics; varying vec2 vPu; varying vec4 vPa;\n' + sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= vec4(texture(tPics, vec3(vPu, floor(vPa.x + 0.5))).rgb, 1.0);'); }
    if (!depth) sh.fragmentShader = '#ifndef USE_COLOR\n#define USE_COLOR\n#endif\n' + sh.fragmentShader;
  }
  function material(m, kind, pics, corners) {
    var n = m.clone(), base = m.customProgramCacheKey(), f = m._obc; n.ocGlow = m.ocGlow; n.ocSkip = m.ocSkip; n.userData = {};
    if (kind === 'P') { n.color.setRGB(1, 1, 1); if (n.emissive) { n.emissive.setRGB(0, 0, 0); n.emissiveIntensity = 1; n.oc = { key: 'plain', vpars: 'varying vec3 vPq;', vert: 'vPq = (0.5 - abs(position)) * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));', fpars: 'varying vec4 vPa; varying vec3 vPe, vPq;',
      // nothing in a street is one even colour: rain streaks, dust at the foot, worn bright edges
      diffuse: ['diffuseColor.rgb = ocLin(diffuseColor.rgb); cityRough = vPa.x; cityMetal = vPa.y; cityEm = ocLin(vPe); float pd = length(vWP - cameraPosition), pk = smoothstep(130.0, 40.0, pd); vec3 pn = normalize(cross(dFdx(vWP), dFdy(vWP)) + vec3(0.0, 1e-9, 0.0));',
        'if (pk > 0.0) { float up = abs(pn.y); vec2 sp = up > 0.7 ? vWP.xz : vec2(dot(vWP.xz, vec2(-pn.z, pn.x)), vWP.y); vec4 g0 = texture2D(tNoise, sp * 0.11), g1 = texture2D(tNoise, sp * 0.83), g2 = texture2D(tNoise, vec2(sp.x * 0.9, sp.y * 0.06) + 0.31);',
        '  float dk = (1.0 + (g0.r - 0.5) * 0.4 + (g1.g - 0.5) * 0.3) * (1.0 - 0.42 * smoothstep(0.52, 0.78, g2.r) * (1.0 - up)) * mix(1.0, mix(0.55, 1.0, smoothstep(0.0, 0.55, vWP.y + g1.r * 0.2)), 1.0 - up);',
        '  float a_ = min(vPq.x, min(vPq.y, vPq.z)), c_ = max(vPq.x, max(vPq.y, vPq.z)), ed = vPq.x + vPq.y + vPq.z - a_ - c_, nk = smoothstep(45.0, 12.0, pd); float wr = smoothstep(0.045, 0.012, ed) * step(0.0, a_) * smoothstep(0.35, 0.65, g1.b + 0.12) * nk * step(0.25, c_); dk *= 1.0 - 0.35 * nk * smoothstep(0.10, 0.03, ed) * step(0.4, c_) * (1.0 - wr);',
        '  diffuseColor.rgb *= mix(1.0, dk, pk); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.6 + 0.035, wr * 0.7); cityRough = clamp(cityRough + (g1.b - 0.5) * 0.35 * pk, 0.08, 1.0); }'].join('\n') }; } }
    else if (kind === 'A') { n.color.setRGB(1, 1, 1); n.map = null; }
    else if (kind === 'F') { n.oc = Object.assign({}, m.oc, { vpars: m.oc.vpars.replace(/uniform vec3 uStyles, uWall; uniform float uGeo, uTaper;/, '') }); }
    else if (m.oc) n.oc = m.oc;
    var flat = kind === 'P' && !n.emissive && corners;                              // glowing plates laid over a whole roof: only their rim shines, the middle is roof
    n.onBeforeCompile = function (sh, r) { if (f) f.call(n, sh, r); inject(sh, kind, false);
      if (flat) { sh.uniforms.uRn = C.U.uNight; sh.vertexShader = 'varying vec4 vRf; varying vec2 vRh;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 z3 = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); bool pl = abs(normal.z) > 0.5 && z3.z < 1.5; vec2 pq = pl ? position.xy : position.xz, zq = pl ? z3.xy : z3.xz; vRh = abs(pq) * zq; vRf = vec4(pq * zq, abs(normalize(mat3(instanceMatrix) * normal).y), min(vRh.x, vRh.y) > 1.5 && (pl || z3.y < 3.0) && instanceMatrix[3].y > 6.0 ? 1.0 : 0.0); }');
        sh.fragmentShader = 'uniform float uRn; varying vec4 vRf; varying vec2 vRh;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif (vRf.w > 0.5 && vRf.z > 0.9) diffuseColor.rgb = mix(vec3(0.075, 0.073, 0.07) * (1.0 - 0.8 * uRn) + diffuseColor.rgb * 0.035, diffuseColor.rgb, smoothstep(0.55, 0.45, min(vRh.x - abs(vRf.x), vRh.y - abs(vRf.y))));'); } if (pics) sh.uniforms.tPics = { value: pics }; };
    n.customProgramCacheKey = function () { return base + '|batch' + kind + (n.oc ? n.oc.key : '') + (flat ? 'rim' : ''); };
    n.name = 'batch ' + kind; return n;
  }
  function depthMat(side) { var d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: side }); d.onBeforeCompile = function (sh) { inject(sh, 'O', true); }; d.customProgramCacheKey = function () { return 'batchdepth'; }; return d; }

  /* ---------- build ---------- */
  var data, dtex, pal, ptex, mats = [], pid = new Map(), src = [], total = 0;
  function build() {
    var L = [], sets = {}; sc.updateMatrixWorld(); sc.traverse(function (o) { if (usable(o)) L.push(o); }); L.forEach(function (o) { total += o.count; });
    var tileOf = new Map(); TILES.forEach(function (t) { tileOf.set(t.m, t); });
    var H = Math.ceil(total * 4 / W); data = new Float32Array(W * H * 4); var OL = [], row = 0, M = new THREE.Matrix4(), e = M.elements;
    L.forEach(function (o) {
      var m = o.material, fam = family(m), kind = fam[0], key = fam + '|' + shape(o.geometry) + '|' + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0) + '|' + o.renderOrder, s = sets[key];
      if (!s) { s = sets[key] = { kind: kind, geo: byKey[shape(o.geometry)], m: m, cast: o.castShadow, recv: o.receiveShadow, ro: o.renderOrder, rows: [], size: [], at: [], n: 0 }; var bs = new THREE.Box3().setFromBufferAttribute(s.geo.attributes.position).getBoundingSphere(new THREE.Sphere()); s.rad = bs.radius; s.off = bs.center.length(); A.sets.push(s); }
      if (kind === 'A') m.ocBook = m.map.image.width + 'x' + m.map.image.height; if (!pid.has(m)) { pid.set(m, mats.length); mats.push(m); } var p = pid.get(m), a = o.instanceMatrix.array, c = o.instanceColor && o.instanceColor.array, idw = isId(o.matrixWorld), q = { o: o, set: s, row: row, n: o.count, p: p, mv: o.instanceMatrix.version, cv: o.instanceColor ? o.instanceColor.version : -1, vis: true, w: o.matrixWorld.elements.slice(), hits: 0, tile: tileOf.has(o) };
      var box = o.geometry.type === 'BoxGeometry' && !m.transparent && s.rad > 0.86 && s.rad < 0.87; for (var i = 0; i < o.count; i++, row++) {
        M.fromArray(a, i * 16); if (!idw) M.premultiply(o.matrixWorld); put(row, e, c, i, p);
        var sz = Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10]));
        if (box && Math.abs(e[4]) + Math.abs(e[6]) < 1e-3 * e[5]) { var hx = (Math.abs(e[0]) + Math.abs(e[8])) / 2, hz = (Math.abs(e[2]) + Math.abs(e[10])) / 2, turned = Math.min(Math.abs(e[0]), Math.abs(e[8])) > 0.02 * hx; if (!turned && hx > 3.5 && hz > 3.5 && e[5] > 3) OL.push([e[12] - hx, e[12] + hx, e[14] - hz, e[14] + hz, e[13] - e[5] / 2, e[13] + e[5] / 2]); }
        s.rows.push(row); s.size.push(sz * (s.rad + s.off)); s.at.push(e[12], e[13], e[14]);
      }
      src.push(q);
    });
    POS_ = new Float32Array(total * 2); for (var z = 0; z < total; z++) { POS_[z * 2] = data[z * 16 + 3]; POS_[z * 2 + 1] = data[z * 16 + 11]; }
    occluders(OL); A.occluders = OL.length; A.sources = L.length; A.pieces = total;
    dtex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType); dtex.minFilter = dtex.magFilter = THREE.NearestFilter; dtex.generateMipmaps = false; dtex.needsUpdate = true; dtex.ocFree = true; A.table = dtex; U.tBI.value = dtex;
    pal = new Float32Array(4 * 4 * mats.length); ptex = new THREE.DataTexture(pal, 4, mats.length, THREE.RGBAFormat, THREE.FloatType); ptex.minFilter = ptex.magFilter = THREE.NearestFilter; ptex.generateMipmaps = false; U.tBP.value = ptex; palette();
    A.sets.forEach(cells); index(); A.blocks = [squares.length, loose.length];
    A.sets.forEach(function (s) {
      s.mat = material(s.m, s.kind, s.kind === 'A' ? book(s) : null, [4, 24].indexOf(s.geo.attributes.position.count) >= 0); s.main = geometry(s); var o = s.mesh = new THREE.Mesh(s.main.g, s.mat); o.frustumCulled = false; o.receiveShadow = s.recv; o.castShadow = s.cast; o.renderOrder = s.ro; o.matrixAutoUpdate = false; o.name = 'city'; o.userData.noCull = 1;
      if (s.cast) { s.shad = geometry(s); o.customDepthMaterial = depthMat(s.m.shadowSide != null ? s.m.shadowSide : s.m.side === THREE.FrontSide ? THREE.BackSide : s.m.side === THREE.BackSide ? THREE.FrontSide : THREE.DoubleSide); }
      sc.add(o);
      for (var top = 0, y = 0; y < s.sz.length; y++) if (s.sz[y] > top) top = s.sz[y];   // small things hide nothing worth a draw of their own
      if (top > 7 && (s.kind === 'P' || s.kind === 'F') && !s.mat.transparent && s.mat.depthWrite && s.mat.depthTest && s.mat.side !== THREE.BackSide && !s.mat.alphaTest && !s.ro) { var z = s.pre = new THREE.Mesh(s.main.g, preMat(s.mat.side)); z.frustumCulled = false; z.renderOrder = -1000; z.matrixAutoUpdate = false; z.name = 'city'; z.userData.noCull = 1; sc.add(z); }
    });
    palette();
    // the tiles were copies made only for drawing: let them go. The game's own meshes stay, undrawn.
    src = src.filter(function (q) { if (!q.tile) { q.o.layers.mask = 0; return true; } sc.remove(q.o); q.o.dispose(); return false; });
    for (var i = TILES.length; i--;) if (TILES[i].m.parent !== sc) TILES.splice(i, 1);
    data = null; C.toCard(dtex);
  }
  function isId(m) { var e = m.elements; for (var i = 0; i < 16; i++) if (e[i] !== (i % 5 ? 0 : 1)) return false; return true; }
  function put(r, e, c, i, p) { var t = r * 16; data[t] = e[0]; data[t + 1] = e[4]; data[t + 2] = e[8]; data[t + 3] = e[12]; data[t + 4] = e[1]; data[t + 5] = e[5]; data[t + 6] = e[9]; data[t + 7] = e[13]; data[t + 8] = e[2]; data[t + 9] = e[6]; data[t + 10] = e[10]; data[t + 11] = e[14]; if (c) { data[t + 12] = c[i * 3]; data[t + 13] = c[i * 3 + 1]; data[t + 14] = c[i * 3 + 2]; } else data[t + 12] = data[t + 13] = data[t + 14] = 1; data[t + 15] = p; }
  function geometry(s) { var g = new THREE.InstancedBufferGeometry(), a = new THREE.InstancedBufferAttribute(new Float32Array(s.rows.length), 1); a.usage = THREE.DynamicDrawUsage; g.index = s.geo.index; Object.keys(s.geo.attributes).forEach(function (k) { g.attributes[k] = s.geo.attributes[k]; }); g.setAttribute('aIdx', a); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); g.instanceCount = 0; return { g: g, a: a, sig: 0, n: 0 }; }
  /* depth first: the solid city is drawn once without colour, so that the costly surface work is done only for what ends up in the picture */
  var PM_ = {}; function preMat(side) { if (PM_[side]) return PM_[side]; var m = PM_[side] = new THREE.ShaderMaterial({ side: side, uniforms: { tBI: U.tBI }, vertexShader: 'uniform highp sampler2D tBI; attribute float aIdx; void main(){ int i = int(aIdx + 0.5) * 4; ivec2 b = ivec2(i % ' + W + ', i / ' + W + '); vec4 p = vec4(position, 1.0), a = texelFetch(tBI, b, 0), c = texelFetch(tBI, b + ivec2(1, 0), 0), d = texelFetch(tBI, b + ivec2(2, 0), 0); gl_Position = projectionMatrix * viewMatrix * vec4(dot(a, p), dot(c, p), dot(d, p), 1.0); }', fragmentShader: 'void main(){ gl_FragColor = vec4(0.0); }' }); m.colorWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 2; m.name = 'depth first'; return m; }

  // sort one set into 80 m blocks, biggest pieces first; very large pieces are a block of their own
  function cells(s) {
    var n = s.rows.length, K = {}, out = [], i; for (i = 0; i < n; i++) { var k = s.size[i] > BIG ? 'b' + i : Math.floor(s.at[i * 3] / CELL) + ':' + Math.floor(s.at[i * 3 + 2] / CELL); (K[k] = K[k] || []).push(i); }
    s.idx = new Float32Array(n); s.sz = new Float32Array(n); var o = 0;
    Object.keys(K).forEach(function (k) { var L = K[k], x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; L.sort(function (a, b) { return s.size[b] - s.size[a]; }); var c = { a: o, n: L.length, big: k[0] === 'b' };
      L.forEach(function (i) { var x = s.at[i * 3], y = s.at[i * 3 + 1], z = s.at[i * 3 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; s.idx[o] = s.rows[i]; s.sz[o++] = s.size[i]; });
      c.x = (x0 + x1) / 2; c.y = (y0 + y1) / 2; c.top = y1 + s.size[L[0]]; c.g = c.big ? -1 : (Math.floor((z0 + 0.001) / CELL) + GC / 2) * GC + Math.floor((x0 + 0.001) / CELL) + GC / 2; if (Math.abs(x0) > OE || Math.abs(z0) > OE) c.g = -2; if (c.big) c.hr = s.size[L[0]]; c.z = (z0 + z1) / 2; c.r = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + s.size[L[0]] + 0.5; out.push(c); });
    s.cells = out; s.rows = { length: n }; s.size = s.at = null;
  }

  /* ---------- what the buildings hide ----------
     A map of solid building heights, seen from the camera: along 1,440 directions the steepest wall so far is remembered.
     For every 80 m block this gives the lowest height that can still be seen there; anything wholly below it is behind a wall. */
  var ON = 1024, OE = 1600, OK = ON / (2 * OE), OH = new Float32Array(ON * ON), DIR = 1440, STEP = 4, SN = 400, hor = new Float32Array(DIR * SN), GC = Math.ceil(2 * OE / CELL), visY = new Float32Array(GC * GC), ox = 1e9, oy = 0, oz = 1e9;
  function occluders(L) { // boxes that stand on the ground or on another box; only pixels wholly inside count
    L.sort(function (a, b) { return a[4] - b[4]; }); L.forEach(function (b) { var x0 = Math.ceil((b[0] + OE) * OK), x1 = Math.floor((b[1] + OE) * OK), z0 = Math.ceil((b[2] + OE) * OK), z1 = Math.floor((b[3] + OE) * OK); for (var z = Math.max(0, z0); z < Math.min(ON, z1); z++) for (var x = Math.max(0, x0); x < Math.min(ON, x1); x++) { var i = z * ON + x; if (b[4] <= OH[i] + 0.6 && b[5] > OH[i]) OH[i] = b[5]; } });
  }
  function horizon(x, y, z) {
    ox = x; oy = y; oz = z; var a, j, D2 = DIR / 6.283185307;
    for (a = 0; a < DIR; a++) { var dx = Math.cos(a / D2) * STEP, dz = Math.sin(a / D2) * STEP, qx = (x + OE) * OK, qz = (z + OE) * OK, sx = dx * OK, sz = dz * OK, m = -1e9, o = a * SN; for (j = 0; j < SN; j++) { hor[o + j] = m; qx += sx; qz += sz; if (qx < 0 || qz < 0 || qx >= ON || qz >= ON) { for (; ++j < SN;) hor[o + j] = m; break; } var h = OH[(qz | 0) * ON + (qx | 0)]; if (h > 0) { h = (h - y) / ((j + 1.8) * STEP); if (h > m) m = h; } } }
    for (var gz = 0; gz < GC; gz++) for (var gx = 0; gx < GC; gx++) { visY[gz * GC + gx] = low(gx * CELL - OE + CELL / 2, gz * CELL - OE + CELL / 2, CELL * 0.72); }
  }
  // the lowest visible height over a round spot
  function low(cx, cz, rad) { var dx = cx - ox, dz = cz - oz, d = Math.hypot(dx, dz); if (d < rad + 12) return -1e9; var D2 = DIR / 6.283185307, a = Math.atan2(dz, dx) * D2, w = Math.asin(Math.min(1, rad / d)) * D2 + 1, n0 = Math.floor((d - rad) / STEP) - 1, d0 = d - rad, d1 = d + rad, best = 1e9; if (n0 >= SN) n0 = SN - 1; if (n0 < 0) return -1e9;
    for (var i = Math.floor(a - w); i <= a + w + 1; i++) { var s = hor[((i % DIR + DIR) % DIR) * SN + n0], y = s > 0 ? s * d0 : s * d1; if (y < best) best = y; if (best < -1e6) return -1e9; } return best + oy; }

  /* ---------- everything else in the scene ----------
     Cars, signs, trains, trees: one test for each whole object. The scene's list of children is swapped for a shorter one while
     it is drawn, so the game's own visible flags stay the game's. */
  var full = null, tick = 0, V3 = new THREE.Vector3(), B3 = new THREE.Box3(), IM = new THREE.Matrix4(), short = [], shortS = [];
  function bounds(o) { // round shape around an object, kept in its own space; null = leave it alone
    var bad = false, b = new THREE.Box3(); IM.copy(o.matrixWorld).invert(); o.traverse(function (c) { if (bad || c === o && !c.geometry && !c.isSprite) return; if (c.isLight || c.isPoints || c.isLine || c.isSkinnedMesh || c.isInstancedMesh || c.isCamera || (c.frustumCulled === false && c.isMesh)) { bad = true; return; }
      if (c.isSprite) { V3.setFromMatrixPosition(c.matrixWorld).applyMatrix4(IM); var q = Math.max(c.scale.x, c.scale.y); b.expandByPoint(V3.clone().addScalar(q)); b.expandByPoint(V3.clone().addScalar(-q)); return; }
      var g = c.geometry; if (!g) return; if (g.isInstancedBufferGeometry && !g.boundingSphere) { bad = true; return; } if (!g.boundingSphere) g.computeBoundingSphere(); var s = g.boundingSphere; if (!(s.radius < 1e4)) { bad = true; return; } var e = c.matrixWorld.elements, k = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])); V3.copy(s.center).applyMatrix4(c.matrixWorld).applyMatrix4(IM); B3.setFromCenterAndSize(V3, new THREE.Vector3(1, 1, 1).multiplyScalar(2 * s.radius * k)); b.union(B3); });
    if (bad || b.isEmpty()) return null; return b.getBoundingSphere(new THREE.Sphere()); }
  function sphereOf(o) { var q = o.ocQ; if (!q || (tick - q.t > 240 && (q.t = tick)) || q.n !== o.children.length) { if (!q) o.ocQ = q = {}; q.t = tick + (Math.random() * 120 | 0); q.n = o.children.length; q.s = bounds(o); q.r = q.s ? q.s.radius * 1.15 + 0.4 : 0; } return q; }
  function choose(camera, out, shadow) {
    var e = camera.matrixWorld.elements, px = e[12], pz = e[14], py = e[13], ortho = camera.isOrthographicCamera, k = ortho ? 0 : 1.6 / ((C.pictureHeight ? C.pictureHeight() : ren.domElement.height) * camera.projectionMatrix.elements[5]), P = fr.planes, L = full, n = 0, hid = 0, q;
    for (var i = 0; i < L.length; i++) { var o = L[i], at = i * 4;
      if (REST[i] && WHO[i] === o && BALL[at + 3] >= 0 && (tick + i) & 63) { var bx = BALL[at], by = BALL[at + 1], bz = BALL[at + 2], br = BALL[at + 3], w = 0; for (; w < 6; w++) { var Nw = P[w].normal; if (Nw.x * bx + Nw.y * by + Nw.z * bz + P[w].constant < -br) break; } if (w < 6) { hid++; continue; } if (!ortho && br < (Math.hypot(bx - px, by - py, bz - pz) - br) * k) { hid++; continue; } }      // out of the picture: nothing of it has to be touched
      if (o.isInstancedMesh && o.count === 0 && !o.children.length) continue; if (!o.visible || o.name === 'city' || o.userData.live) { if (o.visible) { if (o.name !== 'city' && o.children.length) { q = sphereOf(o); q.d = tick; if (q.stale) { q.stale = 0; o.updateMatrixWorld(true); } } if (C.join && o.name !== 'city') n = C.join.add(o, out, n); else out[n++] = o; } continue; } if (!o.children.length && (o.layers.mask === 0 || o.isInstancedMesh && o.count === 0)) continue; q = sphereOf(o); var J = C.join; if (!q.s) { q.d = tick; if (q.stale) { q.stale = 0; o.updateMatrixWorld(true); } if (J) n = J.add(o, out, n); else out[n++] = o; continue; }
      V3.copy(q.s.center).applyMatrix4(o.matrixWorld); var x = V3.x, y = V3.y, z = V3.z, R = q.r, f; if (REST[i] && WHO[i] === o) { BALL[at] = x; BALL[at + 1] = y; BALL[at + 2] = z; BALL[at + 3] = R; } for (f = 0; f < 6; f++) { var N = P[f].normal; if (N.x * x + N.y * y + N.z * z + P[f].constant < -R) break; } if (f < 6) { hid++; continue; }
      if (!ortho) { var d = Math.hypot(x - px, y - py, z - pz); if (d > R && R < (d - R) * k) { hid++; continue; } if (A.occNow && d > R + 12 && R < 120 && Math.abs(x) < OE && Math.abs(z) < OE && y + R < low(x, z, R)) { hid++; continue; } }
      q.d = tick; if (q.stale) { q.stale = 0; o.updateMatrixWorld(true); }
      if (J) n = J.add(o, out, n); else out[n++] = o; }
    if (C.join) C.join.send(); out.length = n; A.hidden = hid; return out; }

  /* ---------- each frame ---------- */
  A.__h = horizon; var fr = new THREE.Frustum(), PM = new THREE.Matrix4();
  function count(s, c, need) { var a = c.a, b = c.a + c.n, S = s.sz; if (S[b - 1] >= need) return c.n; if (S[a] < need) return 0; while (a < b) { var m = (a + b) >> 1; if (S[m] >= need) a = m + 1; else b = m; } return a - c.a; }
  // every block of every set, listed under the 80 m square it stands on; very large pieces and those outside the map on their own
  var squares = [], loose = [], seenAt = 0;
  function index() { for (var i = 0; i < GC * GC; i++) squares.push(null); A.sets.forEach(function (s, si) { s.pick = []; s.sig = 0; s.nn = 0; s.cells.forEach(function (c, j) { c.s = s; c.j = j; if (c.g < 0) { loose.push(c); return; } var q = squares[c.g] || (squares[c.g] = { L: [], x: 0, z: 0, y0: 1e9, y1: -1e9, r: 0, g: c.g }); q.L.push(c); q.y0 = Math.min(q.y0, c.y - c.r); q.y1 = Math.max(q.y1, c.y + c.r); }); });
    squares = squares.filter(Boolean); squares.forEach(function (q) { var gx = q.g % GC, gz = (q.g - gx) / GC; q.x = (gx + 0.5) * CELL - OE; q.z = (gz + 0.5) * CELL - OE; q.y = (q.y0 + q.y1) / 2; q.L.forEach(function (c) { q.r = Math.max(q.r, Math.hypot(c.x - q.x, c.y - q.y, c.z - q.z) + c.r); }); q.L.sort(function (a, b) { return b.top - a.top; }); q.top = q.L[0].top; }); }
  function outside(P, x, y, z, r) { for (var f = 0; f < 6; f++) { var N = P[f].normal; if (N.x * x + N.y * y + N.z * z + P[f].constant < -r) return true; } return false; }
  var seen = []; function see(c, ortho, px, py, pz) { c.d = ortho ? 0 : Math.max(0, Math.hypot(c.x - px, c.y - py, c.z - pz) - c.r); if (ortho || c.big || c.d <= FAR) seen.push(c); }
  function take(c, ortho, k) { var s = c.s, t; if (ortho) t = count(s, c, 0.15); else { var d = c.d; d = d < 4 ? 0 : Math.pow(1.12, Math.floor(Math.log(d) * 8.82)); t = d ? count(s, c, d * k) : c.n; } if (!t) return; s.pick.push(c, t); s.nn += t; s.sig = Math.imul(s.sig ^ (t + c.j * 7919), 16777619); }
  function pick(camera, slot) {
    PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(PM); var e = camera.matrixWorld.elements, px = e[12], py = e[13], pz = e[14], ortho = camera.isOrthographicCamera, h = (C.pictureHeight ? C.pictureHeight() : ren.domElement.height), k = ortho ? 0 : MINPX / (h * camera.projectionMatrix.elements[5]), P = fr.planes, drawn = 0, occ = !ortho && A.occlude, i, j, c, q;
    // a small move keeps the list: it was chosen a little wider than the picture
    if (!ortho) { var L = A.last, fx = e[8], fy = e[9], fz = e[10]; if (L && L.c === camera && L.h === h && L.f === camera.projectionMatrix.elements[5] && L.a === camera.projectionMatrix.elements[0] && L.o === A.occlude && Math.abs(px - L.x) + Math.abs(py - L.y) + Math.abs(pz - L.z) < 0.9 && fx * L.fx + fy * L.fy + fz * L.fz > 0.99965) { A.kept = (A.kept || 0) + 1; return A.drawn; }
      A.last = { c: camera, h: h, f: camera.projectionMatrix.elements[5], a: camera.projectionMatrix.elements[0], o: A.occlude, x: px, y: py, z: pz, fx: fx, fy: fy, fz: fz }; A.picks = (A.picks || 0) + 1; }
    var wide = ortho ? 0 : 0.03; function out(o) { var d = wide && Math.hypot(o.x - px, o.y - py, o.z - pz); return outside(P, o.x, o.y, o.z, o.r + wide * d + (wide && 1.3)); }
    seen.length = 0;
    if (occ && (Math.abs(px) > OE || Math.abs(pz) > OE)) occ = false; if (occ && Math.hypot(px - ox, pz - oz) + Math.abs(py - oy) > 1.5) { horizon(px, py, pz); seenAt++; } A.occNow = occ;
    for (i = 0; i < A.sets.length; i++) { q = A.sets[i]; q.pick.length = 0; q.sig = 17; q.nn = 0; }
    for (i = 0; i < squares.length; i++) { q = squares[i]; var vy = occ ? visY[q.g] : -1e9; if (q.top < vy || out(q)) continue; for (j = 0; j < q.L.length; j++) { c = q.L[j]; if (c.top < vy) break; if (!out(c)) see(c, ortho, px, py, pz); } }
    for (i = 0; i < loose.length; i++) { c = loose[i]; if (out(c)) continue; if (occ && c.g === -1) { if (c.at !== seenAt) { c.at = seenAt; c.hid = c.top < low(c.x, c.z, c.hr); } if (c.hid) continue; } see(c, ortho, px, py, pz); }
    if (!ortho) seen.sort(function (a, b) { return a.d - b.d; });   // nearest first: what stands in front is painted first and the rest is skipped by the card
    for (i = 0; i < seen.length; i++) take(seen[i], ortho, k);
    for (i = 0; i < A.sets.length; i++) { var s = A.sets[i], n = s.nn; q = s[slot]; if (!q) continue; drawn += n; if (slot === 'main') { s.mesh.visible = n > 0; if (s.pre) s.pre.visible = n > 0 && A.pre && s.mat.visible; } if (s.sig === q.sig) continue; q.sig = s.sig; var a = q.a.array, o = 0, K = s.pick; for (j = 0; j < K.length; j += 2) { a.set(s.idx.subarray(K[j].a, K[j].a + K[j + 1]), o); o += K[j + 1]; }
      q.g.instanceCount = q.n = n; q.a.updateRange.offset = 0; q.a.updateRange.count = Math.max(1, n); q.a.needsUpdate = true; }
    return drawn;
  }
  function palette() { var ch = false; function w(i, v) { if (pal[i] !== v) { pal[i] = v; ch = true; } }
    for (var i = 0; i < mats.length; i++) { var m = mats[i], o = i * 16, k = m.emissiveIntensity == null ? 1 : m.emissiveIntensity, c = m.color, e = m.emissive, v = m.visible ? 1 : 0; w(o, c.r); w(o + 1, c.g); w(o + 2, c.b); w(o + 3, m.ocLeaf || Math.fround(m.roughness || 0)); if (e) { w(o + 4, Math.fround(e.r * k)); w(o + 5, Math.fround(e.g * k)); w(o + 6, Math.fround(e.b * k)); } w(o + 7, Math.fround(m.metalness || 0));
      if (m.oc && m.oc.key === 'facade') { var u = m.oc.uniforms; w(o + 8, u.uStyles.value.x); w(o + 9, u.uStyles.value.y); w(o + 10, u.uStyles.value.z); w(o + 11, u.uGeo.value); w(o + 12, Math.fround(u.uWall.value.r)); w(o + 13, Math.fround(u.uWall.value.g)); w(o + 14, Math.fround(u.uWall.value.b)); } }
    if (ch) ptex.needsUpdate = true; }
  function follow() { // materials with a picture of their own keep their live settings
    for (var h = 0; h < books.length; h++) { var B = books[h]; for (var l = 0; l < B.L.length; l++) if (B.L[l].v !== B.L[l].t.version) leaf(B, l); pressed(B); }
    for (var i = 0; i < A.sets.length; i++) { var s = A.sets[i], a = s.m, b = s.mat; if (s.kind !== 'O') continue; b.color && b.color.copy(a.color); b.opacity = a.opacity; b.visible = a.visible; if (b.emissive) { b.emissive.copy(a.emissive); b.emissiveIntensity = a.emissiveIntensity; b.roughness = a.roughness; b.metalness = a.metalness; } if (a.map !== b.map) b.map = a.map; if (a.emissiveMap !== b.emissiveMap) b.emissiveMap = a.emissiveMap; }
  }
  function shown(o) { for (var p = o; p; p = p.parent) { if (!p.visible) return false; if (p === sc) return true; } return false; }
  var M1 = new THREE.Matrix4();
  /* The full table lives on the graphics card only (40 MB). Here stays where each piece stands; changed rows are written on a slip and sent. */
  var slip = new Float32Array(1024), POS_ = null;
  function upload(r0, n) { var t = ren.properties.get(dtex).__webglTexture, p = r0 * 4, end = p + n * 4, at = 0; ren.state.activeTexture(gl.TEXTURE0); ren.state.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    while (p < end) { var x = p % W, w = Math.min(W - x, end - p), h = 1; if (!x && end - p >= W * 2) { h = Math.floor((end - p) / W); w = W; } gl.texSubImage2D(gl.TEXTURE_2D, 0, x, Math.floor(p / W), w, h, gl.RGBA, gl.FLOAT, slip.subarray(at, at + w * h * 4)); at += w * h * 4; p += w * h; } }
  function rewrite(q) { var o = q.o, a = o.instanceMatrix.array, c = o.instanceColor && o.instanceColor.array, id = isId(o.matrixWorld), far = false, whole = !ren.properties.get(dtex).__webglTexture, k = whole ? q.row : 0; if (whole) { data = dtex.image.data; dtex.needsUpdate = true; } else { if (slip.length < q.n * 16) slip = new Float32Array(q.n * 16); data = slip; }
    for (var i = 0; i < q.n; i++) { var t = (k + i) * 16, z = (q.row + i) * 2; if (!q.vis || i >= o.count) { data.fill(0, t, t + 16); data[t + 3] = data[t + 7] = -9999; POS_[z] = -9999; continue; } M1.fromArray(a, i * 16); if (!id) M1.premultiply(o.matrixWorld); var e = M1.elements; if (POS_[z] !== -9999 && Math.abs(POS_[z] - e[12]) + Math.abs(POS_[z + 1] - e[14]) > 25 && (e[0] || e[1] || e[2])) far = true; POS_[z] = e[12]; POS_[z + 1] = e[14]; put(k + i, e, c, i, q.p); } if (!whole) upload(q.row, q.n); return far; }
  function evict(q) { q.vis = false; rewrite(q); q.o.layers.mask = 1; q.gone = true; A.evicted++; }
  A.off = function (kind) { src = src.filter(function (q) { if (kind && q.set.kind !== kind) return true; evict(q); return false; }); };   // hand everything (or one kind) back to the game's own meshes, for a comparison
  function watch() { for (var i = src.length; i--;) { var q = src[i], o = q.o, v = shown(o), mv = o.instanceMatrix.version, cv = o.instanceColor ? o.instanceColor.version : -1; var we = o.matrixWorld.elements, w = q.w; if (we[12] !== w[12] || we[13] !== w[13] || we[14] !== w[14] || we[0] !== w[0] || we[5] !== w[5] || we[2] !== w[2]) { evict(q); src.splice(i, 1); continue; }
      if (v === q.vis && mv === q.mv && cv === q.cv && o.material === mats[q.p] && o.count === (q.cnt == null ? q.n : q.cnt)) continue;
      if (o.material !== mats[q.p] || o.count > q.n || (mv !== q.mv && ++q.hits > 6)) { evict(q); src.splice(i, 1); continue; } q.vis = v; q.mv = mv; q.cv = cv; q.cnt = o.count; if (rewrite(q)) { evict(q); src.splice(i, 1); } } }

  function dark(L) { for (var i = 0; i < L.length; i++) if (L[i].intensity > 0.001) return false; return A.nights = (A.nights || 0) + 1, true; }
  /* Objects nobody has seen for a while get a new place for themselves in each picture, but for their wheels and doors only now and
     then; the moment they come into view everything is put right before they are drawn. */
  var REST = new Uint8Array(4096), BALL = new Float64Array(16384), WHO = [], SINCE = [];   // for each object of the scene: at rest?, the ball around it (r < 0: not known)
  sc.updateMatrixWorld = function (force) {
    var L = full || sc.children, M = C.moves, i, c, q, was; if (force || !A.on || !M) { for (i = 0; i < L.length; i++) L[i].updateMatrixWorld(force); return; }
    if (L.length > REST.length) { REST = new Uint8Array(L.length + 1024); BALL = new Float64Array(REST.length * 4); WHO.length = 0; }
    for (i = 0; i < L.length; i++) {
      c = L[i]; if (WHO[i] !== c) { WHO[i] = c; SINCE[i] = tick; REST[i] = 0; BALL[i * 4 + 3] = -1; } else if (REST[i] && (tick + i) & 3) continue;      // has not moved for a long time: looked at every fourth picture
      was = M.n; if (!c.children.length) { if (c.matrixWorldNeedsUpdate) M.n++; if (c.matrixAutoUpdate || c.matrixWorldNeedsUpdate) c.updateMatrixWorld(); }
      else if (q = c.ocQ, A.cull && q && q.d != null && tick - q.d > 20 && (tick + i) % 8) { if (c.matrixAutoUpdate) c.updateMatrix(); c.matrixWorld.copy(c.matrix); q.stale = 1; }
      else { if (c.matrixWorldNeedsUpdate) M.n++; c.updateMatrixWorld(); }
      if (M.n !== was) { SINCE[i] = tick; REST[i] = 0; BALL[i * 4 + 3] = -1; } else if (tick - SINCE[i] > 150) REST[i] = 1; }
  };
  try {
    build();
    var ob = sc.onBeforeRender, sr = ren.shadowMap.render, last = null;
    sc.onBeforeRender = function (r, s, camera) { ob.apply(this, arguments); if (!A.on) return; if (camera.isPerspectiveCamera) { if (camera === cam) { tick++; if (C.join) C.join.frame(); watch(); palette(); follow(); } A.drawn = pick(camera, 'main'); if (full) s.children = full; if (A.cull) { full = s.children; s.children = choose(camera, short); } } };
    var oa = sc.onAfterRender; sc.onAfterRender = function (r, s) { if (full) { s.children = full; full = null; } return oa.apply(this, arguments); };
    ren.shadowMap.render = function (lights) { if (!A.on || !this.enabled || (this.autoUpdate === false && this.needsUpdate === false) || !lights.length) return sr.apply(this, arguments);
      if (dark(lights)) { this.needsUpdate = false; return; }                                         // no sun at night: nothing casts a shadow
      var c = lights[0].shadow.camera; lights[0].shadow.updateMatrices(lights[0]); pick(c, 'shad'); var keep = sc.children, mine = !full; if (A.cull) { if (mine) full = keep; sc.children = choose(c, shortS); } var i, S = A.sets; for (i = 0; i < S.length; i++) if (S[i].shad) { S[i].mesh.geometry = S[i].shad.g; S[i].was = S[i].mesh.visible; S[i].mesh.visible = S[i].shad.n > 0; } try { return sr.apply(this, arguments); } finally { sc.children = keep; if (mine) full = null; for (i = 0; i < S.length; i++) if (S[i].shad) { S[i].mesh.geometry = S[i].main.g; S[i].mesh.visible = S[i].was; } } };
  } catch (e) { (C.log = C.log || []).push('batch: ' + e.message + ' ' + (e.stack || '').split('\n')[1]); console.error('[oasis-city] batch', e); }
})();
