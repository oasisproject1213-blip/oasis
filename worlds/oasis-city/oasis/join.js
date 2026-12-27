/* =====================================================================================
   OASIS CITY · join: cars, the square and street furniture are made of hundreds of small meshes. Each one costs the
   processor about as much as a whole building, whatever its size. Here the pieces of one object that stand still
   relative to each other are drawn as one; colours, shine and glow stay live through a small table on the graphics
   card. The game keeps its own meshes and may move, hide or recolour them at any time: a piece that moves on its own
   (a wheel, a door, a lamp) is noticed the same moment and drawn as a part of its own from then on.
   Loaded after batch.js.
   ===================================================================================== */
(function () {
  'use strict';
  var C = window.OC, A = C && C.batch; if (!A || typeof ren === 'undefined') return;
  var J = C.join = { on: true, groups: 0, parts: 0, pieces: 0, rebuilt: 0, given: 0, wait: 90 }, gl = ren.getContext(), W = 256, H = 32, MAX = W * H / 4;
  var pal = new Float32Array(W * H * 4), tex = new THREE.DataTexture(pal, W, H, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true; tex.ocKeep = true;
  var ids = new WeakMap(), nid = 0, rows = new Uint8Array(H), any = false, all = new Set(), tick = 0, busy = 0, one = new THREE.Matrix4();

  /* ---------- colours ---------- */
  function idOf(m) { var i = ids.get(m); if (i == null) { if (nid >= MAX) return -1; ids.set(m, i = nid++); paint(m, i); } return i; }
  function paint(m, i) {
    var o = i * 16, k = m.emissiveIntensity == null ? 1 : m.emissiveIntensity, c = m.color, e = m.emissive, ch = false;
    function w(n, v) { v = Math.fround(v); if (pal[o + n] !== v) { pal[o + n] = v; ch = true; } }
    w(0, c.r); w(1, c.g); w(2, c.b); w(3, m.roughness || 0); if (e) { w(4, e.r * k); w(5, e.g * k); w(6, e.b * k); } w(7, m.metalness || 0); if (ch) { rows[(i * 4 / W) | 0] = 1; any = true; }
  }
  function send() {
    if (!any) return; any = false; var t = ren.properties.get(tex).__webglTexture; if (!t) { tex.needsUpdate = true; rows.fill(0); return; }
    ren.state.activeTexture(gl.TEXTURE0); ren.state.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (var y = 0; y < H; y++) if (rows[y]) { rows[y] = 0; gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, W, 1, gl.RGBA, gl.FLOAT, pal.subarray(y * W * 4, (y + 1) * W * 4)); }
  }

  /* ---------- one material for every plain surface of a kind ---------- */
  var shared = {};
  function plain(m) { return !(m.map || m.alphaMap || m.emissiveMap || m.normalMap || m.bumpMap || m.roughnessMap || m.metalnessMap || m.envMap || m.aoMap || m.lightMap || m.displacementMap || m._obc || m.oc || m.ocSkip); }
  function solid(m) { return m.visible && !m.transparent && !m.alphaTest && !m.polygonOffset && m.depthWrite && m.depthTest && m.colorWrite && !m.clippingPlanes && !m.wireframe && !m.isShaderMaterial && m.blending === THREE.NormalBlending; }
  function family(m) {
    if (!solid(m)) return null;
    if (plain(m) && (m.type === 'MeshStandardMaterial' || m.type === 'MeshBasicMaterial')) return 'P|' + [m.type, m.side, +!!m.vertexColors, +!!m.flatShading, +m.fog, +m.toneMapped, m.ocGlow == null ? '' : m.ocGlow, m.envMapIntensity].join();
    if (m._obc || m.oc && m.oc.key !== 'sign' || m.onBeforeRender !== THREE.Material.prototype.onBeforeRender || !/^Mesh(Standard|Physical|Basic|Lambert|Phong)Material$/.test(m.type)) return null;
    return 'U|' + m.uuid;
  }
  function common(m, fam) {
    if (shared[fam]) return shared[fam]; var n = shared[fam] = m.clone(); n.ocGlow = m.ocGlow; n.userData = {}; n.color.setRGB(1, 1, 1); n.name = 'joined';
    if (n.emissive) { n.emissive.setRGB(0, 0, 0); n.emissiveIntensity = 1; n.oc = { key: 'joined', diffuse: 'diffuseColor.rgb = ocLin(diffuseColor.rgb); cityRough = vJa.x; cityMetal = vJa.y; cityEm = ocLin(vJe);' }; }
    n.onBeforeCompile = function (sh) {
      sh.uniforms.tJP = { value: tex };
      sh.vertexShader = 'uniform highp sampler2D tJP; attribute float aPid; varying vec3 vJc, vJe; varying vec2 vJa;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n{ int i = int(aPid + 0.5) * 4; ivec2 b = ivec2(i % ' + W + ', i / ' + W + '); vec4 q0 = texelFetch(tJP, b, 0), q1 = texelFetch(tJP, b + ivec2(1, 0), 0); vJc = q0.rgb; vJa = vec2(q0.a, q1.a); vJe = q1.rgb; }');
      sh.fragmentShader = 'varying vec3 vJc, vJe; varying vec2 vJa;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vJc;');
    };
    return n;
  }

  /* ---------- which pieces ---------- */
  var OBR = THREE.Object3D.prototype.onBeforeRender;
  function usable(o) {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.material || !o.geometry || o.layers.mask !== 1 || o.customDepthMaterial || o.morphTargetInfluences && o.morphTargetInfluences.length || o.onBeforeRender !== OBR || o.frustumCulled === false) return null;
    var g = o.geometry, p = g.attributes.position; if (!p || !p.count || g.isInstancedBufferGeometry || p.isInterleavedBufferAttribute || p.usage === THREE.DynamicDrawUsage || p.count > 30000 || g.drawRange.start || g.drawRange.count !== Infinity || !g.attributes.normal) return null;
    for (var k in g.attributes) if (!/^(position|normal|uv|uv2|color)$/.test(k)) return null;
    if (g.attributes.color && g.attributes.color.itemSize !== 3 && o.material.vertexColors) return null;
    return family(o.material);
  }
  var NM = new THREE.Matrix3(), V = new THREE.Vector3(), RM = new THREE.Matrix4(), IV = new THREE.Matrix4();
  function merge(L, joint, fam) { // L: meshes; their shapes are written down as seen from the joint
    var nv = 0, ni = 0, P = fam[0] === 'P', col = L[0].material.vertexColors; L.forEach(function (o) { var g = o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; });
    var ps = new Float32Array(nv * 3), ns = new Float32Array(nv * 3), uv = P ? null : new Float32Array(nv * 2), cs = col ? new Float32Array(nv * 3) : null, id = P ? new Float32Array(nv) : null, ix = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), v0 = 0, i0 = 0;
    if (joint) IV.copy(joint.matrixWorld).invert(); else IV.identity();
    L.forEach(function (o) {
      var g = o.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color, k, N = p.count, pid = P ? idOf(o.material) : 0; RM.multiplyMatrices(IV, o.matrixWorld); NM.getNormalMatrix(RM); var flip = RM.determinant() < 0;
      for (k = 0; k < N; k++) { V.fromBufferAttribute(p, k).applyMatrix4(RM); ps[(v0 + k) * 3] = V.x; ps[(v0 + k) * 3 + 1] = V.y; ps[(v0 + k) * 3 + 2] = V.z; V.fromBufferAttribute(n, k).applyMatrix3(NM).normalize(); ns[(v0 + k) * 3] = V.x; ns[(v0 + k) * 3 + 1] = V.y; ns[(v0 + k) * 3 + 2] = V.z; if (uv && u) { uv[(v0 + k) * 2] = u.getX(k); uv[(v0 + k) * 2 + 1] = u.getY(k); } if (cs) { cs[(v0 + k) * 3] = c ? c.getX(k) : 1; cs[(v0 + k) * 3 + 1] = c ? c.getY(k) : 1; cs[(v0 + k) * 3 + 2] = c ? c.getZ(k) : 1; } if (id) id[v0 + k] = pid; }
      var M = g.index ? g.index.count : N; for (k = 0; k < M; k++) { var q = flip ? (k % 3 === 1 ? k + 1 : k % 3 === 2 ? k - 1 : k) : k; ix[i0 + k] = v0 + (g.index ? g.index.getX(q) : q); } i0 += M; v0 += N;
    });
    var G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(ps, 3)); G.setAttribute('normal', new THREE.BufferAttribute(ns, 3)); if (uv) G.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (cs) G.setAttribute('color', new THREE.BufferAttribute(cs, 3)); if (id) G.setAttribute('aPid', new THREE.BufferAttribute(id, 1)); G.setIndex(new THREE.BufferAttribute(ix, 1)); G.computeBoundingSphere();
    var o = new THREE.Mesh(G, P ? common(L[0].material, fam) : L[0].material); o.castShadow = L[0].castShadow; o.receiveShadow = L[0].receiveShadow; o.renderOrder = L[0].renderOrder; o.frustumCulled = false; o.matrixAutoUpdate = false; o.name = 'city'; return o;
  }

  /* ---------- an object: watched for a moment, joined, then kept in step ---------- */
  function snap(q) { var e = q.o.matrix.elements; q.a = e[0]; q.b = e[2]; q.c = e[5]; q.d = e[8]; q.e = e[9]; q.x = e[12]; q.y = e[13]; q.z = e[14]; q.v = q.o.visible; q.m = q.o.material; q.g = q.o.geometry; q.n = q.o.children.length; q.w = q.o.ocV; q.f = q.o.matrixAutoUpdate; }
  function moved(q) { var o = q.o; if (q.f && o.ocV === q.w && o.visible === q.v && o.ocV !== undefined) return false; var e = o.matrix.elements; q.w = o.ocV; q.f = o.matrixAutoUpdate; return q.x !== e[12] || q.y !== e[13] || q.z !== e[14] || q.a !== e[0] || q.b !== e[2] || q.c !== e[5] || q.d !== e[8] || q.e !== e[9] || q.v !== q.o.visible; }
  function begin(T) {
    var S = { T: T, t: tick, nodes: [], joints: new Set(), solo: new Set(), parts: null, mats: null, tries: 0, seen: -1, off: false, whole: false, cnt: 0 };
    T.traverse(function (o) { if (o.isMesh && o.layers.mask === 0 && o.userData.ocJoin) o.layers.mask = 1; var q = { o: o, root: o === T }; snap(q); S.nodes.push(q); if (o !== T && !o.visible) S.joints.add(o); }); T.ocS = S; if (S.nodes.length < 3) S.off = true; return S;
  }
  function loosen(S) { if (!S.parts) return; S.parts.forEach(function (p) { p.mesh.geometry.dispose(); p.L.forEach(function (o) { o.layers.mask = 1; delete o.userData.ocJoin; }); J.pieces -= p.L.length; }); J.parts -= S.parts.length; J.groups--; S.parts = null; all.delete(S); }
  function join(S) {
    var K = new Map(), T = S.T, rest = 0; busy++; T.updateMatrixWorld(true);
    (function walk(o, joint) { if (S.joints.has(o)) joint = o; if (o.isMesh || o.isSprite || o.isLine || o.isPoints) { var f = S.solo.has(o) ? null : usable(o); if (f && Math.abs(o.matrixWorld.determinant()) < 1e-12) f = null; if (f) { var M = K.get(joint); if (!M) K.set(joint, M = {}); f = f + '|' + +o.castShadow + +o.receiveShadow + '|' + o.renderOrder; (M[f] = M[f] || []).push(o); } else if (o.layers.mask) rest++; } o.children.forEach(function (c) { walk(c, joint); }); })(T, T);
    var parts = [], mats = new Set(); K.forEach(function (M, joint) { for (var f in M) { var L = M[f]; if (L.length < 2 && f[0] === 'U') { rest++; continue; } if (f[0] === 'P' && L.some(function (o) { return idOf(o.material) < 0; })) { rest++; continue; } parts.push({ mesh: merge(L, joint, f), joint: joint, L: L }); if (f[0] === 'P') L.forEach(function (o) { mats.add(o.material); }); } });
    var n = parts.reduce(function (a, p) { return a + p.L.length; }, 0); if (n < parts.length + 2 && !(rest === 0 && n > 1 && n > parts.length)) { parts.forEach(function (p) { p.mesh.geometry.dispose(); }); S.off = true; return; }
    parts.forEach(function (p) { p.L.forEach(function (o) { o.layers.mask = 0; o.userData.ocJoin = 1; }); }); S.parts = parts; S.mats = Array.from(mats); S.whole = rest === 0; S.nodes.forEach(snap); all.add(S); J.groups++; J.parts += parts.length; J.pieces += n;
  }
  function look(S) { // once per picture: did anything inside change?
    if (S.seen === tick) return; S.seen = tick; var N = S.nodes, i, q, ch = false;
    if (!S.parts) { for (i = 0; i < N.length; i++) if (!N[i].root && moved(N[i])) { S.joints.add(N[i].o); snap(N[i]); } if (tick - S.t > J.wait && busy < 1) { var c = 0; S.T.traverse(function () { c++; }); if (c !== N.length) { S.T.ocS = undefined; return; } join(S); } return; }
    for (i = 0; i < N.length; i++) { q = N[i]; var o = q.o; if (o.children.length !== q.n || (o.material !== q.m || o.geometry !== q.g)) { if (o.children.length !== q.n) { loosen(S); S.T.ocS = undefined; return; } S.solo.add(o); snap(q); ch = true; } if (!q.root && moved(q)) { if (!S.joints.has(o)) { S.joints.add(o); ch = true; } snap(q); } }
    if (ch) { loosen(S); J.rebuilt++; if (++S.tries > 7) { S.off = true; J.given++; return; } join(S); if (!S.parts) return; }
    for (i = 0; i < S.mats.length; i++) paint(S.mats[i], ids.get(S.mats[i]));
  }
  J.settled = function (T) { var S = T.ocS; return !!S && S.off; };   // never joined (again): its shapes need not be kept here
  function upTo(o, T) { for (; o && o !== T; o = o.parent) if (!o.visible) return false; return true; }

  /* called for each object that is in the picture; gives back the new length of the list */
  J.add = function (o, out, n) {
    if (!J.on || o.isInstancedMesh || o.isSkinnedMesh || !o.children.length) { out[n++] = o; return n; }
    var S = o.ocS || begin(o); if (S.off) { out[n++] = o; return n; } look(S); if (!S.parts) { out[n++] = o; return n; }
    if (!S.whole) out[n++] = o;
    for (var i = 0; i < S.parts.length; i++) { var p = S.parts[i], m = p.mesh; if (p.joint !== o && !upTo(p.joint, o)) continue; m.matrixWorld.copy(p.joint.matrixWorld); out[n++] = m; }
    return n;
  };
  // every joined material there can be, made before the loading screen goes, so that none has to be built during play
  J.warm = function () {
    var g = new THREE.Group(), e = new THREE.BufferGeometry(); ['position', 'normal', 'color'].forEach(function (k) { e.setAttribute(k, new THREE.BufferAttribute(new Float32Array(9), 3)); }); e.setAttribute('aPid', new THREE.BufferAttribute(new Float32Array(3), 1)); g.visible = false; g.name = 'joined kinds'; g.userData.live = 1;
    sc.traverse(function (o) { var m = o.material; if (!o.isMesh || !m || Array.isArray(m) || o.isInstancedMesh || o.isSkinnedMesh || o.name === 'city') return; var f = family(m); if (f && f[0] === 'P' && !shared[f]) { var q = new THREE.Mesh(e, common(m, f)); g.add(q); } }); sc.add(g); return g.children.length;
  };
  J.frame = function () { tick++; busy = 0; if (tick % 300 === 0) all.forEach(function (S) { if (!S.T.parent) { loosen(S); S.T.ocS = undefined; } }); };
  J.send = send;

  /* ---------- the streets: one long strip each, one material: one shape ---------- */
  try {
    var R = [], by = new Map(); sc.updateMatrixWorld(); sc.traverse(function (o) { var m = o.material; if (o.isMesh && !o.isInstancedMesh && m && m.oc && m.oc.key === 'road' && o.layers.mask && o.geometry.index) { for (var p = o; p; p = p.parent) if (!p.visible) return; R.push(o); } });
    if (R.length > 2) {
      var ps = [], ns = [], ar = [], ix = [], src = R[0].material; R.forEach(function (o) { var g = o.geometry, p = g.attributes.position, n = g.attributes.normal, e = o.matrixWorld.elements, b = ps.length / 3, along = Math.abs(e[0]) > Math.abs(e[2]); NM.getNormalMatrix(o.matrixWorld); for (var k = 0; k < p.count; k++) { V.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld); ps.push(V.x, V.y, V.z); ar.push(p.getY(k), along ? V.x : V.z); V.fromBufferAttribute(n, k).applyMatrix3(NM).normalize(); ns.push(V.x, V.y, V.z); } for (k = 0; k < g.index.count; k++) ix.push(b + g.index.getX(k)); });
      var G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(ns, 3)); G.setAttribute('aR', new THREE.Float32BufferAttribute(ar, 2)); G.setIndex(ix); G.computeBoundingSphere();
      var RD = src.clone(); RD.oc = Object.assign({}, src.oc, { key: 'roads', vpars: 'attribute vec2 aR; varying vec4 vR;', vert: 'vR = vec4(aR, position.y, 0.0);' }); var all1 = new THREE.Mesh(G, RD); all1.receiveShadow = R[0].receiveShadow; all1.castShadow = R[0].castShadow; all1.matrixAutoUpdate = false; all1.name = 'city'; all1.frustumCulled = false; sc.add(all1); R.forEach(function (o) { o.layers.mask = 0; }); J.roads = R.length;
    }
  } catch (e) { (C.log = C.log || []).push('roads: ' + e.message); }

  /* ---------- street names and small boards: one drawing each, but one draw for all of a size ---------- */
  try {
    var G2 = {}; sc.children.forEach(function (o) {
      var m = o.material, t = m && m.map, i = t && t.image; if (!o.isMesh || o.isInstancedMesh || o.children.length || !m.isMeshBasicMaterial || !i || !(i instanceof HTMLCanvasElement) || o.geometry.type !== 'PlaneGeometry' || o.geometry.attributes.position.count !== 4 || o.layers.mask !== 1 || o.userData.live || o.userData.own || o.onBeforeRender !== OBR) return;
      if (t.version !== 1 || t.wrapS !== 1001 || t.wrapT !== 1001 || t.repeat.x !== 1 || t.repeat.y !== 1 || t.offset.x || t.offset.y || t.rotation || t.encoding !== THREE.LinearEncoding || t.minFilter !== THREE.LinearMipmapLinearFilter || t.magFilter !== THREE.LinearFilter || !t.flipY || t.premultiplyAlpha || m._obc || m.oc || m.ocSkip || m.vertexColors || m.alphaMap || m.envMap || m.wireframe || m.clippingPlanes || m.polygonOffset || m.opacity !== 1 && !m.transparent || m.blending !== THREE.NormalBlending && m.blending !== THREE.AdditiveBlending) return;
      var k = [i.width, i.height, m.side, m.fog, m.toneMapped, m.transparent, m.depthWrite, m.depthTest, m.alphaTest, m.ocGlow, m.color.getHex(), o.renderOrder, m.blending].join(); (G2[k] = G2[k] || []).push(o);
    });
    var PL = J.plates = [], fade = function (o) { return Math.min(1, Math.max(0, o.material.opacity)) * 0.5; };   // the layer, and behind the point how solid it is
    Object.keys(G2).forEach(function (k) {
      var L = G2[k]; if (L.length < 4) return; var T = []; L.forEach(function (o) { if (T.indexOf(o.material.map) < 0) T.push(o.material.map); }); var b = A.book(T, 'plates ' + k), m = L[0].material.clone(), n = L.length, ps = new Float32Array(n * 12), ns = new Float32Array(n * 12), uv = new Float32Array(n * 8), la = new Float32Array(n * 4), ix = [], P = { L: L, w: [] };
      L.forEach(function (o, i) { var g = o.geometry, q = g.attributes; for (var v = 0; v < 4; v++) { uv[(i * 4 + v) * 2] = q.uv.getX(v); uv[(i * 4 + v) * 2 + 1] = q.uv.getY(v); la[i * 4 + v] = T.indexOf(o.material.map) + fade(o); } for (v = 0; v < g.index.count; v++) ix.push(i * 4 + g.index.getX(v)); });
      P.put = function (i, on) { var o = L[i], q = o.geometry.attributes; NM.getNormalMatrix(o.matrixWorld); for (var v = 0; v < 4; v++) { V.fromBufferAttribute(q.position, on ? v : 0).applyMatrix4(o.matrixWorld).toArray(ps, (i * 4 + v) * 3); V.fromBufferAttribute(q.normal, v).applyMatrix3(NM).normalize().toArray(ns, (i * 4 + v) * 3); } P.w[i] = [on, o.matrixWorld.elements[12], o.matrixWorld.elements[13], o.matrixWorld.elements[14], o.matrixWorld.elements[0], o.material]; };
      L.forEach(function (o, i) { o.updateMatrixWorld(true); P.put(i, o.visible); o.layers.mask = 0; });
      P.la = la; P.T = L.map(function (o) { return T.indexOf(o.material.map); }); P.f = L.map(fade); m.opacity = 1; m.map = null; m.name = 'plates'; m.ocGlow = L[0].material.ocGlow; m.onBeforeCompile = function (sh) { sh.uniforms.tPics = { value: b.t }; sh.vertexShader = 'attribute float aL; varying vec3 vPu;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPu = vec3(uv.x, 1.0 - uv.y, aL);'); sh.fragmentShader = '#define USE_MAP\nuniform mediump sampler2DArray tPics; varying vec3 vPu;\n' + sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture(tPics, vec3(vPu.xy, floor(vPu.z + 0.001))); diffuseColor.a *= clamp(fract(vPu.z + 0.001) * 2.0, 0.0, 1.0);'); };
      var g = P.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(ps, 3)); g.setAttribute('normal', new THREE.BufferAttribute(ns, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aL', new THREE.BufferAttribute(la, 1)); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); g.attributes.position.setUsage(THREE.DynamicDrawUsage);
      var me = new THREE.Mesh(g, m); me.name = 'city'; me.frustumCulled = false; me.matrixAutoUpdate = false; me.renderOrder = L[0].renderOrder; sc.add(me); PL.push(P);
    });
    var jf = J.frame; J.frame = function () { jf(); PL.forEach(function (P) { for (var i = 0, ch = false; i < P.L.length; i++) { var f = fade(P.L[i]); if (Math.abs(f - P.f[i]) > 0.002) { P.f[i] = f; P.la.fill(P.T[i] + f, i * 4, i * 4 + 4); ch = true; } } if (ch) P.g.attributes.aL.needsUpdate = true; }); if (tick % 6) return; PL.forEach(function (P) { var ch = false; P.L.forEach(function (o, i) { var w = P.w[i], on = o.visible && o.parent === sc, e = o.matrixWorld.elements; if (w[0] === 2) return; if (o.material !== w[5]) { P.put(i, false); P.w[i][0] = 2; o.layers.mask = 1; ch = true; return; } if (on !== w[0] || e[12] !== w[1] || e[13] !== w[2] || e[14] !== w[3] || e[0] !== w[4]) { P.put(i, on); ch = true; } }); if (ch) P.g.attributes.position.needsUpdate = true; }); };
  } catch (e) { (C.log = C.log || []).push('plates: ' + e.message); }
})();
