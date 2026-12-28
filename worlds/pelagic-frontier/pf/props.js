/* =====================================================================================
   PELAGIC FRONTIER · props: scanned models. Sea cliffs, reef rock, boulders, buoys, piers, cannon, chests, barrels, trees,
   ferns, driftwood and old ships, photographed from real things (Poly Haven, CC0; see CREDITS.md). Each has two or three
   levels of detail; all of them share one texture array.
     PF.Props.geo('buoy', level)            PF.Props.mesh('cannon', { color })        a single one that may move
     PF.Props.put('boulder2', list, o)      many: [{x, y, z, ry, rx, rz, q, s, sy, color, cv}]
     PF.flock(levels, material, list, o)    draws only the instances in view, each at the detail its distance needs
   ===================================================================================== */
(function () {
  'use strict';
  var PF = window.PF, D = window.PF_PROPS, T = window.PF_PROPTEX, G = {}, mats = {}, N = T.length;
  var flat = function (p) { var a = new Uint8Array(4 * N); for (var i = 0; i < N; i++) a.set(p, i * 4); var t = new THREE.DataTexture2DArray(a, 1, 1, N); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.needsUpdate = true; return t; };
  var PU = { uPA: { value: flat([70, 66, 60, 230]) }, uPN: { value: flat([128, 128, 0, 255]) } };
  var P = PF.Props = { names: Object.keys(D), info: function (n) { return D[n]; }, ready: false };
  P.start = function (renderer) { var p = PF.packLayers(renderer, T, 512); return (P.promise = p.ready.then(function () { PU.uPA.value = p.a; PU.uPN.value = p.b; P.ready = true; })); };

  function shape(d, l) {
    var s = atob(l.d), m = s.length, u = new Uint8Array(m), n = l.n, i, c; for (i = 0; i < m; i++) u[i] = s.charCodeAt(i); l.d = null;
    var b = u.buffer, q = new Uint16Array(b.slice(0, n * 6)), nn = new Int8Array(b, n * 6, n * 3), uv = new Uint16Array(b.slice(n * 9, n * 13)), k = new Uint8Array(b, n * 13, n), ix = new Uint16Array(b.slice(n * 14, n * 14 + l.t * 6));
    var pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), f = new Float32Array(n * 2), kk = new Float32Array(n);
    for (i = 0; i < n; i++) { for (c = 0; c < 3; c++) { pos[i * 3 + c] = d.lo[c] + q[i * 3 + c] / 65535 * d.sz[c]; nor[i * 4 + c] = nn[i * 3 + c]; } f[i * 2] = uv[i * 2] / 65535 * d.us; f[i * 2 + 1] = uv[i * 2 + 1] / 65535 * d.us; kk[i] = d.m[k[i]]; }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aU', new THREE.BufferAttribute(f, 2)); g.setAttribute('aK', new THREE.BufferAttribute(kk, 1)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
  P.levels = function (n) {
    if (!G[n]) { if (!D[n]) throw new Error('no model ' + n); var prev = 1e9; G[n] = []; D[n].l.forEach(function (l) { if (l.t < 24 || l.t > prev * 0.8) return; prev = l.t; G[n].push(shape(D[n], l)); }); }
    return G[n];
  };
  P.geo = function (n, l) { var g = P.levels(n); return g[Math.min(l || 0, g.length - 1)]; };
  P.kind = function (n) { var d = D[n]; return d.rock ? 'rock' : d.m.some(function (k) { return T[k].k === 1; }) ? 'mask' : 'solid'; };

  /* kinds: solid, rock (close up, a rock scan adds the grain the model's own picture is too coarse for; weed and barnacles
     along the tide line), mask (leaves, cut out of their picture, moving in the wind) */
  P.mat = function (kind, plain) {
    var key = (kind || (kind = 'solid')) + (plain ? '1' : ''); if (mats[key]) return mats[key];
    var L = PF.Scan.L, m = PF.mat({ color: 0xffffff, roughness: 1, metalness: 1, side: kind === 'mask' ? THREE.DoubleSide : THREE.FrontSide, key: 'prop' + kind, leaf: kind === 'mask' ? 0.75 : 0,
      vhead: 'attribute vec2 aU; attribute float aK; varying vec2 vU; varying float vK;\n', vertex: 'vU = aU; vK = aK;' + (kind === 'mask' ? ' { float k = max(position.y, 0.0); k = k * 0.022 * min(1.0, k * 0.5); transformed.x += sin(uPfTime * 1.7 + pfIp.x * 0.35 + position.z * 1.3) * k; transformed.z += cos(uPfTime * 1.3 + pfIp.z * 0.3 + position.x * 1.1) * k; }' : ''),
      fragment: function (b) {
        return b.replace('void main() {', 'uniform highp sampler2DArray uPA, uPN; varying vec2 vU; varying float vK;\nvoid main() {')
          .replace('#include <color_fragment>\n', '#include <color_fragment>\n float pL = floor(vK + 0.5); vec4 q4 = texture(uPA, vec3(vU, pL)); vec2 nh = texture(uPN, vec3(vU, pL)).xy * 2.0 - 1.0; vec3 pTint = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(2.2));\n')
          .replace('#include <roughnessmap_fragment>', [kind === 'mask' ? ' bool cut = pMask(pL); if (cut && q4.a < 0.42) discard; float pMe = cut ? 0.0 : smoothstep(0.46, 0.54, q4.a), pRo = cut ? 0.72 : pMe > 0.5 ? (q4.a - 0.5) * 2.0 : q4.a * 2.0;' : ' float pMe = smoothstep(0.46, 0.54, q4.a), pRo = pMe > 0.5 ? (q4.a - 0.5) * 2.0 : q4.a * 2.0;',
            ' vec3 pWn = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz); if (!gl_FrontFacing) pWn = -pWn;',
            ' { vec3 px = dFdx(vPfW), py = dFdy(vPfW); vec2 d1 = dFdx(vU), d2 = dFdy(vU); float sg = d1.x * d2.y - d1.y * d2.x < 0.0 ? -1.0 : 1.0; vec3 Tg = (px * d2.y - py * d1.y) * sg, Bg = (py * d1.x - px * d2.x) * sg; float tl = length(Tg), bl = length(Bg); if (tl > 1e-9 && bl > 1e-9) pWn = normalize(pWn + (Tg / tl * nh.x + Bg / bl * nh.y) * 1.15); }',
            ' diffuseColor.rgb = q4.rgb * pTint;',
            kind === 'rock' ? [' { vec3 pd = vPfW, ax = dFdx(vPfW), ay = dFdy(vPfW), bw = pow(abs(pWn), vec3(4.0)); bw /= bw.x + bw.y + bw.z; vec3 a, n; float r; float dn = 1.0 - smoothstep(60.0, 260.0, length(vViewPosition));',
              '  if (dn > 0.01) { pfTri(vec4(' + L.crag + '.0, 0.9, 1.0, 1.0), pd, ax, ay, pWn, bw, a, n, r); diffuseColor.rgb *= mix(vec3(1.0), clamp(a, 0.35, 2.2), 0.62 * dn); pWn = normalize(mix(pWn, n, 0.55 * dn)); pRo *= mix(1.0, r, 0.4 * dn); }',
              '  float tn = pfTone(' + L.rubble + ', vPfW.xz * 0.11 + vPfW.y * 0.05, 1.0); float tide = smoothstep(2.0 + tn * 0.5, 0.5, vPfW.y) * smoothstep(-6.0, -1.0, vPfW.y); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.30, 0.34, 0.24) + vec3(0.004, 0.010, 0.003), tide * 0.85); pRo = mix(pRo, 0.42, tide * 0.7);',
              '  float under = smoothstep(-0.8, -3.0, vPfW.y); float gr = dot(diffuseColor.rgb, vec3(0.33)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.24, 0.20) * (0.35 + gr * 3.2), under * 0.55 * smoothstep(0.75, 1.35, tn)); }'].join('\n') : '',
            ' float roughnessFactor = clamp(pRo, 0.08, 1.0);'].join('\n'))
          .replace('#include <metalnessmap_fragment>', ' float metalnessFactor = pMe * 0.9;')
          .replace('#include <normal_fragment_maps>', kind === 'mask' ? ' pWn = normalize(pWn + vec3(0.0, 0.7, 0.0)); normal = normalize((viewMatrix * vec4(pWn, 0.0)).xyz);' : ' normal = normalize((viewMatrix * vec4(pWn, 0.0)).xyz);')
          .replace('diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(2.2));', '');
      } });
    var prev = m.onBeforeCompile; m.onBeforeCompile = function (sh) {
      prev.call(m, sh); sh.uniforms.uPA = PU.uPA; sh.uniforms.uPN = PU.uPN; var masks = []; T.forEach(function (t, i) { if (t.k === 1) masks.push('k == ' + i + '.0'); });
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'bool pMask(float k){ return ' + masks.join(' || ') + '; }\nvoid main() {');
      if (kind === 'rock') { PF.Scan.apply(sh); ['pfT1', 'pfT2', 'pfT3'].forEach(function (q) { sh.uniforms[q] = { value: new THREE.Vector4() }; }); sh.uniforms.pfTc = { value: 1 }; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PF.TRI_FN); }
    };
    var ck = m.customProgramCacheKey(); m.customProgramCacheKey = function () { return ck; };
    return (mats[key] = m);
  };
  P.mesh = function (n, o) {
    o = o || {}; var m = new THREE.Mesh(P.geo(n, o.level), P.mat(P.kind(n), true)); if (o.color != null) { m.material = m.material.clone(); var s = P.mat(P.kind(n), true); m.material.onBeforeCompile = s.onBeforeCompile; m.material.customProgramCacheKey = s.customProgramCacheKey; m.material.color.set(o.color); }
    m.castShadow = m.receiveShadow = true; if (o.s) m.scale.setScalar(o.s); return m;
  };
  P.put = function (n, list, o) {
    var g = P.levels(n), r = g[0].boundingSphere.radius, k = (o && o.see) || 1; o = Object.assign({ cast: true }, o);
    var to = [Math.max(14, r * 9) * k, Math.max(45, r * 34) * k, (o.far || Math.min(2400, Math.max(130, r * 130))) * k]; return PF.flock(g.map(function (q, i) { return { geo: q, to: i === g.length - 1 ? to[2] : to[i] }; }), P.mat(P.kind(n)), list, o);
  };

  /* ------------------------------------------------------------ flocks: many copies of one thing, only those in view */
  var flocks = [], F = new THREE.Frustum(), PM = new THREE.Matrix4(), CP = new THREE.Vector3(), lastP = new THREE.Vector3(1e9, 0, 0), lastD = new THREE.Vector3(), dir = new THREE.Vector3(), wide = new THREE.PerspectiveCamera(), dirty = true;
  var M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
  PF.flock = function (levels, mat, list, o) {
    o = o || {}; var n = list.length, f = { n: n, M: new Float32Array(n * 16), C: null, c: new Float32Array(n * 4), l: [], cast: o.cast ? 45 : 0, far: levels[levels.length - 1].to }, bs = levels[0].geo.boundingSphere || (levels[0].geo.computeBoundingSphere(), levels[0].geo.boundingSphere);
    list.forEach(function (it, i) {
      E.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ'); if (it.q) Q.copy(it.q); else Q.setFromEuler(E); var s = it.s || 1; S.set(it.sx || s, it.sy || s, it.sz || s); M4.compose(V.set(it.x, it.y, it.z), Q, S); M4.toArray(f.M, i * 16);
      V.copy(bs.center).applyMatrix4(M4); f.c.set([V.x, V.y, V.z, bs.radius * Math.max(S.x, S.y, S.z)], i * 4);
      if (it.color != null) { if (!f.C) f.C = new Float32Array(n * 3).fill(1); if (it.color.length === 3 && typeof it.color !== 'string') C.setRGB(it.color[0], it.color[1], it.color[2]); else C.set(it.color); if (it.cv) C.offsetHSL(0, 0, it.cv); C.toArray(f.C, i * 3); }
    });
    levels.forEach(function (lv) {
      var g = lv.geo; if (g.userData.inFlock) { var h = new THREE.BufferGeometry(); for (var k in g.attributes) h.attributes[k] = g.attributes[k]; h.index = g.index; h.boundingSphere = g.boundingSphere; h.boundingBox = g.boundingBox; g = h; } g.userData.inFlock = true;   // a geometry object of its own over the same data
      var m = new THREE.InstancedMesh(g, mat, Math.max(1, n)); if (f.C) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3);
      m.instanceMatrix.usage = THREE.DynamicDrawUsage; m.castShadow = !!o.cast && lv !== levels[2]; m.receiveShadow = o.receive !== false; m.frustumCulled = false; m.userData.noCull = true; m.count = 0; m.visible = false; m.matrixAutoUpdate = false; if (o.name) m.name = o.name; (o.parent || PF.scene).add(m); f.l.push({ m: m, to: lv.to, n: 0 });
    });
    if (n) flocks.push(f); dirty = true; f.mesh = f.l[0].m; return f;
  };
  PF.updateFlocks = function (cam) {
    cam.getWorldDirection(dir); CP.setFromMatrixPosition(cam.matrixWorld);
    if (!dirty && CP.distanceToSquared(lastP) < 0.7 && dir.dot(lastD) > 0.99965) return; dirty = false; lastP.copy(CP); lastD.copy(dir);
    wide.fov = Math.min(150, cam.fov + 7); wide.aspect = cam.aspect; wide.near = 0.05; wide.far = 6000; wide.updateProjectionMatrix(); PM.copy(cam.matrixWorld).invert().premultiply(wide.projectionMatrix); F.setFromProjectionMatrix(PM); var pl = F.planes, K = OASIS.Kit, qv = K.quality ? K.quality.view : 1, qd = K.quality ? K.quality.detail : 1, under = PF.env.under;
    for (var a = 0; a < flocks.length; a++) {
      var f = flocks[a], L = f.l, c = f.c, i, k, nl = L.length, far = Math.min(f.far * qv, under ? 330 : 1e9); for (k = 0; k < nl; k++) L[k].n = 0;
      for (i = 0; i < f.n; i++) {
        var x = c[i * 4], y = c[i * 4 + 1], z = c[i * 4 + 2], r = c[i * 4 + 3], d = Math.sqrt((x - CP.x) * (x - CP.x) + (y - CP.y) * (y - CP.y) + (z - CP.z) * (z - CP.z)); if (d > far + r) continue;
        if (d > r + f.cast) { for (k = 0; k < 5; k++) if (pl[k].normal.x * x + pl[k].normal.y * y + pl[k].normal.z * z + pl[k].constant < -r - f.cast * 0.35) break; if (k < 5) continue; }
        for (k = 0; k < nl - 1; k++) if (d < L[k].to * qd + r) break;
        var q = L[k], im = q.m.instanceMatrix.array, o = q.n * 16, j, s = i * 16; for (j = 0; j < 16; j++) im[o + j] = f.M[s + j]; if (f.C) { var ic = q.m.instanceColor.array; ic[q.n * 3] = f.C[i * 3]; ic[q.n * 3 + 1] = f.C[i * 3 + 1]; ic[q.n * 3 + 2] = f.C[i * 3 + 2]; } q.n++;
      }
      for (k = 0; k < nl; k++) { var m = L[k].m; m.count = L[k].n; m.visible = L[k].n > 0; if (L[k].n) { m.instanceMatrix.updateRange.count = L[k].n * 16; m.instanceMatrix.needsUpdate = true; if (f.C) { m.instanceColor.updateRange.count = L[k].n * 3; m.instanceColor.needsUpdate = true; } } }
    }
  };
  PF.flocksDirty = function () { dirty = true; };
})();
