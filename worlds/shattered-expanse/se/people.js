/* =====================================================================================
   SHATTERED EXPANSE · the people themselves.
   Real sculpted bodies with scanned faces, dressed by an offline tailor in robes, split coats, turbans, veils and
   lamellar armour (people-data-*.js). Each outfit is one mesh at three levels of detail; everyone who wears it is drawn
   in one instanced call. Movements (walk, run, cuts, roll, drink, ride, sit ...) are rows of bone matrices in a small
   texture, so every person moves on their own at almost no cost to the processor.

   SE.Cast(scene, {max, drawDistance}) -> { add(look), remove(p), update(dt, camera), bone(p, name, rest, out) }
     look: { mould, face, skin, top, coat, hatColor, height }   colours as '#rrggbb'
     p:    { pos, yaw, speed, pose, poseT, swing, k, visible, rx, rz }   the same handles as K.Crowd
   ===================================================================================== */
(function () {
  'use strict';
  var SE = window.SE, K = OASIS.Kit, PI = Math.PI, D = SE.PEOPLE, NB = 17, SIZE = 0.9;
  var BN = {}; D.bones.forEach(function (b, i) { BN[b] = i; });
  function bytes(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }

  /* ---------------------------------------------------------------- movements */
  var rows16 = new Uint16Array(bytes(D.anim).buffer), rowsF = new Float32Array(rows16.length);
  (function () { for (var i = 0; i < rows16.length; i++) { var h = rows16[i], s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; rowsF[i] = e ? s * Math.pow(2, e - 15) * (1 + m / 1024) : s * m / 16777216; } })();
  var tex = new THREE.DataTexture(rows16, NB * 3, D.rows, THREE.RGBAFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  var U = { uBones: { value: tex }, uBoneS: { value: new THREE.Vector2(1 / (NB * 3), 1 / D.rows) }, uHead: { value: null }, uHeadN: { value: null } };
  (function () {
    var a = U.uHead.value = new THREE.Texture(), b = U.uHeadN.value = new THREE.Texture(); a.format = THREE.RGBAFormat; b.format = THREE.RGBFormat; a.anisotropy = 4;
    [[a, D.map], [b, D.nrm]].forEach(function (q) { var im = new Image(); im.onload = function () { q[0].image = im; q[0].needsUpdate = true; }; im.src = q[1]; }); D.map = D.nrm = null;
  })();

  /* ---------------------------------------------------------------- meshes */
  function geo(o, head, tuck) {
    var g = new THREE.BufferGeometry(), n = o.n, q = new Int16Array(bytes(o.p).buffer), P = new Float32Array(n * 3), i;
    for (i = 0; i < n * 3; i++) P[i] = q[i] * o.s + o.c[i % 3];
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bytes(o.q).buffer), 3, true));
    g.setAttribute('aBone', new THREE.BufferAttribute(bytes(o.b), 4)); g.setAttribute('aWt', new THREE.BufferAttribute(bytes(o.w), 3, true));
    if (head) { var u = new Uint16Array(bytes(o.u).buffer), e = bytes(o.e), h = new Float32Array(n * 3); for (i = 0; i < n; i++) { h[i * 3] = u[i * 2] / 65535; h[i * 3 + 1] = u[i * 2 + 1] / 65535; h[i * 3 + 2] = e[i] / 255; } g.setAttribute('aHead', new THREE.BufferAttribute(h, 3)); }
    else { var f = bytes(o.f), sf = new Int16Array(n * 2); for (i = 0; i < n; i++) { sf[i * 2] = f[i]; sf[i * 2 + 1] = 600; } g.setAttribute('color', new THREE.BufferAttribute(bytes(o.k), 3, true)); g.setAttribute('surf', new THREE.BufferAttribute(sf, 2)); }
    if (tuck) { var bn = g.attributes.aBone.array, nq = g.attributes.normal.array; for (i = 0; i < n; i++) if (bn[i * 4 + 3] === 2 && P[i * 3 + 1] < 1.0) for (var ax = 0; ax < 3; ax++) P[i * 3 + ax] -= nq[i * 3 + ax] / 127 * 0.022; }      // the robe stays under the coat in a long stride
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(o.i).buffer), 1)); o.p = o.q = o.b = o.w = o.i = o.k = o.f = o.u = o.e = null; return g;
  }
  var PARS = ['attribute vec4 aBone; attribute vec3 aWt; attribute vec4 iAnim; attribute vec4 iDye; uniform sampler2D uBones; uniform vec2 uBoneS;',
    'mat4 seB1(float i, float row){ float v = (row + 0.5)*uBoneS.y, u = (i*3.0 + 0.5)*uBoneS.x; vec4 a = texture2D(uBones, vec2(u, v)), b = texture2D(uBones, vec2(u + uBoneS.x, v)), c = texture2D(uBones, vec2(u + 2.0*uBoneS.x, v));',
    '  return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0); }',
    'mat4 seRow(float row){ mat4 q = seB1(aBone.x, row); if (aWt.x < 0.99) { q = q*aWt.x + seB1(aBone.y, row)*aWt.y; if (aWt.z > 0.01) q += seB1(aBone.z, row)*aWt.z; } return q; }',
    'mat4 sePose(){ mat4 q = seRow(iAnim.x); if (iAnim.z > 0.004) q = q*(1.0 - iAnim.z) + seRow(iAnim.y)*iAnim.z; return q; }',
    'vec3 seInk(float f){ return vec3(floor(f/65536.0), mod(floor(f/256.0), 256.0), mod(f, 256.0))/255.0; }'].join('\n');
  function posed(sh) {
    sh.uniforms.uBones = U.uBones; sh.uniforms.uBoneS = U.uBoneS;
    sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 seQ = sePose(); vec3 objectNormal = normalize(mat3(seQ)*normal);');
  }
  var depthM = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depthM.onBeforeCompile = function (sh) { sh.uniforms.uBones = U.uBones; sh.uniforms.uBoneS = U.uBoneS; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + PARS).replace('#include <skinning_vertex>', 'transformed = (sePose()*vec4(transformed, 1.0)).xyz;'); };
  depthM.customProgramCacheKey = function () { return 'se-cast-depth'; };
  // light that has passed through skin: the edge of the shadow is warm, never black
  var SKIN = 'vec3 seL = seSkin*0.085*vec3(1.0, 0.36, 0.20)*pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0); reflectedLight.indirectDiffuse += seL*reflectedLight.indirectDiffuse*6.0; reflectedLight.indirectDiffuse *= vLit; reflectedLight.indirectSpecular *= vLit;';

  var suitM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, side: THREE.DoubleSide });
  SE.surface(suitM, { attr: true, local: true, scale: 4.2, bump: 0.7, fade: 10 });
  (function () {
    var prev = suitM.onBeforeCompile;
    suitM.onBeforeCompile = function (sh, r) {
      prev.call(this, sh, r); posed(sh);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + PARS + '\nvarying float vLit; varying float vCh;')
        .replace('vSP = transformed; vSN = objectNormal;', 'vSP = position; vSN = normal;').replace('vSX = normalize(q3[0]);', 'q3 = q3*mat3(seQ); vSX = normalize(q3[0]);')
        .replace('#include <color_vertex>', '#include <color_vertex>\n{ float ch = aBone.w; vCh = ch; vLit = iAnim.w; vColor *= 1.085; if (ch > 0.5) { if (ch < 1.5) vColor *= seInk(iDye.x); else if (ch < 2.5) vColor *= seInk(iDye.y); else if (ch < 3.5) vColor *= seInk(iDye.z); else if (ch < 4.5) vColor *= seInk(iDye.w); } }')
        .replace('#include <skinning_vertex>', 'transformed = (seQ*vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLit; varying float vCh;')
        // dust of the road on the hems, sun-bleach on the shoulders, polished metal
        .replace('#include <roughnessmap_fragment>', '{ float hz = 1.0 - smoothstep(0.05, 0.62, vSP.y); vec4 dn = texture2D(tN, vec2(vSP.x + vSP.z, vSP.y)*0.9); if (seK > 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, uSandC*0.55, hz*hz*(0.25 + dn.r*0.6)); diffuseColor.rgb *= 0.86 + dn.b*0.28; }\n#include <roughnessmap_fragment>')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (seK > 7.5 && seK < 8.5) { metalnessFactor = 0.86; roughnessFactor *= 0.44; } else if (seK > 8.5 && seK < 9.5) roughnessFactor *= 0.72;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nfloat seSkin = vCh > 0.5 && vCh < 1.5 ? 1.0 : 0.0; ' + SKIN);
    };
    suitM.customProgramCacheKey = function () { return 'se-cast-suit'; };
  })();
  var headM = new THREE.MeshStandardMaterial({ roughness: 0.52, metalness: 0, side: THREE.DoubleSide }); headM.extensions = { derivatives: true };
  headM.onBeforeCompile = function (sh) {
    posed(sh); sh.uniforms.uHead = U.uHead; sh.uniforms.uHeadN = U.uHeadN;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + PARS + '\nattribute vec3 aHead; attribute vec3 iRef; varying vec3 vHU; varying vec3 vTone; varying vec3 vRef; varying float vLit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHU = aHead; vTone = seInk(iDye.x); vRef = iRef; vLit = iAnim.w;').replace('#include <skinning_vertex>', 'transformed = (seQ*vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uHead, uHeadN; varying vec3 vHU; varying vec3 vTone; varying vec3 vRef; varying float vLit;\n' +
      'vec3 headTone(vec3 t, vec3 ref, vec3 tone, float edge){ float sk = smoothstep(0.14, 0.36, (t.r - t.b)/max(t.r, 0.001))*smoothstep(0.035, 0.13, t.r); vec3 c = mix(t*mix(0.62, 1.0, smoothstep(0.03, 0.16, t.r)), min(t/ref, vec3(1.7))*tone, sk); return mix(c, tone, edge); }')
      .replace('#include <color_fragment>', 'vec4 hd = texture2D(uHead, vHU.xy); if (hd.a < 0.42) discard; hd.rgb = pow(hd.rgb, vec3(2.2)); float seSkin = smoothstep(0.14, 0.36, (hd.r - hd.b)/max(hd.r, 0.001)); diffuseColor.rgb = headTone(hd.rgb, vRef, pow(vTone, vec3(2.2)), clamp(vHU.z, 0.0, 1.0));')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float cd = length(vViewPosition); if (cd < 9.0) { vec3 mn = texture2D(uHeadN, vHU.xy).xyz*2.0 - 1.0; mn.xy *= (1.0 - smoothstep(5.0, 9.0, cd))*(1.0 - clamp(vHU.z, 0.0, 1.0)); vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vHU.xy), s1 = dFdy(vHU.xy); vec3 nn = normal, p1 = cross(q1, nn), p0 = cross(nn, q0), T = p1*s0.x + p0*s1.x, B = p1*s0.y + p0*s1.y; float dt = max(dot(T, T), dot(B, B)); if (dt > 0.0) normal = normalize(T*(mn.x*inversesqrt(dt)) + B*(mn.y*inversesqrt(dt)) + nn*mn.z); } }')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + SKIN);
  };
  headM.customProgramCacheKey = function () { return 'se-cast-head'; };

  /* ---------------------------------------------------------------- the cast */
  var POSE = { talk: 'talk', wave: 'wave', cheer: 'cheer', guard: 'guard', sit: 'sit', floor: 'floor', folded: 'folded', work: 'work', aim: 'whirl', fall: 'fall', cower: 'hurt', hurt: 'hurt', drink: 'drink', ride: 'ride', air: 'air', roll: 'roll', carry: 'carry' };
  function ink(c, d) { if (c == null) c = d; return typeof c === 'string' ? new THREE.Color(c).getHex() : c && c.isColor ? c.getHex() : c; }
  SE.Cast = function (scene, o) {
    o = o || {}; var MAX = o.max || 180, people = [], suits = {}, heads = {}, serial = 0, api = { people: people, drawDistance: o.drawDistance || 170, suits: suits };
    function batch(g, mat, cap, name, head) {
      var an = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), dy = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); an.setUsage(THREE.DynamicDrawUsage); dy.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iAnim', an); g.setAttribute('iDye', dy);
      if (head) { var rf = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); for (var i = 0; i < cap; i++) rf.array.set(head.ref, i * 3); g.setAttribute('iRef', rf); }
      var me = new THREE.InstancedMesh(g, mat, cap); me.instanceMatrix.setUsage(THREE.DynamicDrawUsage); me.count = 0; me.visible = false; me.name = 'cast.' + name; me.castShadow = me.receiveShadow = true; me.customDepthMaterial = depthM; me.frustumCulled = false; scene.add(me);
      return { me: me, an: an, dy: dy, cap: cap, n: 0 };
    }
    function suit(name) { if (suits[name]) return suits[name]; var S0 = D.suits[name]; return (suits[name] = { d: S0, lv: S0.lod.map(function (l, i) { return batch(geo(l, false, name === 'wanderer'), suitM, i === 0 ? 14 : 70, name + i); }) }); }
    function head(name) { if (heads[name]) return heads[name]; var H = D.heads[name]; return (heads[name] = { lv: H.lod.map(function (l, i) { return batch(geo(l, true), headM, i === 0 ? 12 : 50, 'head.' + name + i, H); }) }); }
    api.add = function (a) {
      if (people.length >= MAX) return null; a = a || {}; var s = suit(a.mould || 'nomadM'), d = s.d.dye;
      var p = { idx: serial++, suit: s, head: head(a.face || s.d.face), clips: D.clips[s.d.kind], pos: new THREE.Vector3(), yaw: 0, rx: 0, rz: 0, speed: 0, phase: Math.random() * 6, pose: 'idle', poseT: 0, swing: null, k: null, h: a.height || 1, a: a, visible: true, lookYaw: 0, lean: 0, arm: 0,
        clip: 'idle', ct: Math.random() * 4, row: 0, old: 0, mix: 0, seed: Math.random(), lit: 1, litT: Math.random(), dye: [ink(a.skin, d[1]), ink(a.top, d[2]), ink(a.coat, d[3]), ink(a.hatColor, d[4])] };
      p.row = p.clips.idle[0]; people.push(p); return p;
    };
    api.remove = function (p) { var i = people.indexOf(p); if (i >= 0) people.splice(i, 1); };
    function clipOf(p) {
      if (p.pose === 'attack') return p.swing || 'cut'; var n = POSE[p.pose];
      if (n === 'fall' || n === 'hurt' || n === 'whirl' || n === 'ride' || n === 'air' || n === 'roll' || n === 'drink') return p.swing && n === 'whirl' ? p.swing : n;
      if (p.speed > 0.15) return p.speed > 3.4 ? 'run' : 'walk'; return n || 'idle';
    }
    api.advance = function (p, dt) {
      var name = clipOf(p), C = p.clips[name], t; p.poseT += dt;
      if (name !== p.clip) { p.old = p.row; p.mix = 1; p.clip = name; p.ct = 0; } else if (p.pose === 'attack' && p.poseT < p.ct - 0.06) { p.old = p.row; p.mix = 1; p.ct = 0; }
      p.ct += dt; p.mix = Math.max(0, p.mix - dt * (name === 'fall' || name === 'hurt' ? 10 : name === 'roll' || p.pose === 'attack' ? 14 : 6));
      if (name === 'walk' || name === 'run') { p.phase += dt * p.speed / p.h * (name === 'run' ? 1.60 : 2.28); t = p.phase / (2 * PI); p.row = C[0] + (t - Math.floor(t)) * C[1]; }
      else if (p.k != null) p.row = C[0] + Math.max(0, Math.min(1, p.k)) * (C[1] - 1);
      else if (C[3]) { t = p.ct / C[2] + p.seed; p.row = C[0] + (t - Math.floor(t)) * C[1]; }
      else { t = (p.ct + (C[4] ? p.seed * C[2] : 0)) / C[2]; if (C[4]) { t = t % 2; if (t > 1) t = 2 - t; } else t = Math.min(1, t); p.row = C[0] + t * (C[1] - 1); }
    };
    // where a joint is now (world matrix of the joint times a matrix given in the resting pose)
    var B1 = new THREE.Matrix4(), W1 = new THREE.Matrix4();
    function rowBone(row, j, w, e) { var a = Math.floor(row), f = row - a, i0 = (a * NB * 3 + j * 3) * 4, i1 = (Math.min(D.rows - 1, a + 1) * NB * 3 + j * 3) * 4; for (var c = 0; c < 3; c++) for (var q = 0; q < 4; q++) e[c + q * 4] += w * (rowsF[i0 + c * 4 + q] * (1 - f) + rowsF[i1 + c * 4 + q] * f); }
    api.bone = function (p, name, rest, out) {
      var e = B1.elements, m = p.mix * p.mix * (3 - 2 * p.mix), i; for (i = 0; i < 16; i++) e[i] = 0; e[15] = 1; rowBone(p.row, BN[name], 1 - m, e); if (m > 0.004) rowBone(p.old, BN[name], m, e);
      place(p, W1); return out.multiplyMatrices(W1, B1).multiply(rest);
    };
    var Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), Sc = new THREE.Vector3(), X = new THREE.Matrix4(), PM = new THREE.Matrix4(), Fr = new THREE.Frustum(), Sp = new THREE.Sphere();
    function place(p, out) { E.set(p.rx, p.yaw, p.rz, 'YXZ'); Q.setFromEuler(E); Sc.setScalar(p.h * SIZE); return out.compose(p.pos, Q, Sc); }
    function put(b, p) { if (b.n >= b.cap) return false; var n = b.n++, a = b.an.array; X.toArray(b.me.instanceMatrix.array, n * 16); a[n * 4] = p.row; a[n * 4 + 1] = p.old; a[n * 4 + 2] = p.mix * p.mix * (3 - 2 * p.mix); a[n * 4 + 3] = p.lit; b.dy.array.set(p.dye, n * 4); return true; }
    function flush(b) { b.me.count = b.n; b.me.visible = b.n > 0; if (!b.n) return; b.me.instanceMatrix.updateRange.count = b.n * 16; b.an.updateRange.count = b.dy.updateRange.count = b.n * 4; b.me.instanceMatrix.needsUpdate = b.an.needsUpdate = b.dy.needsUpdate = true; }
    var all = [];
    api.update = function (dt, camera) {
      var cam = camera.isCamera ? camera.position : camera, dd = api.drawDistance * api.drawDistance, i, k, near = [];
      if (camera.isCamera) { PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); Fr.setFromProjectionMatrix(PM); }
      for (k in suits) suits[k].lv.forEach(function (b) { b.n = 0; }); for (k in heads) heads[k].lv.forEach(function (b) { b.n = 0; });
      for (i = 0; i < people.length; i++) {
        var p = people[i]; p._shown = false; var d2 = p.pos.distanceToSquared(cam); if (!p.manual) { if (d2 > dd * 1.4) { p.poseT += dt; continue; } api.advance(p, dt); }
        if (!p.visible || d2 > dd) continue;
        if (camera.isCamera && d2 > 900) { Sp.center.copy(p.pos); Sp.center.y += 1; Sp.radius = 4; if (!Fr.intersectsSphere(Sp)) continue; }
        if (!p.manual && Math.abs(p.pos.y + 1.6 - cam.y) < 1.4 && Math.hypot(p.pos.x - cam.x, p.pos.z - cam.z) < 0.55 * p.h) continue;      // the camera would stand inside them
        p.litT -= dt; if (p.litT < 0) { p.litT = 0.6 + p.seed * 0.5; p.litTo = SE.roofOver(p.pos.x, p.pos.z, p.pos.y) ? 0.36 : 1; } p.lit += ((p.litTo || 1) - p.lit) * Math.min(1, dt * 5);
        p._shown = true; p.d2 = d2; near.push(p);
      }
      near.sort(function (a, b) { return a.d2 - b.d2; });
      for (i = 0; i < near.length; i++) {
        p = near[i]; var l = p.manual || p.d2 < 64 ? 0 : p.d2 < 1000 ? 1 : 2; place(p, X); while (l < 3 && !put(p.suit.lv[l], p)) l++; if (l < 2) { if (!(l === 0 && put(p.head.lv[0], p))) put(p.head.lv[1], p); }
      }
      for (k in suits) suits[k].lv.forEach(flush); for (k in heads) heads[k].lv.forEach(flush);
    };
    api.joints = D.joints; return api;
  };

  /* what people of each kind wear, and whose faces they have */
  var MEN = ['m1', 'm2', 'm3', 'm4', 'king'], WOMEN = ['f1', 'f2', 'f3', 'f4', 'queen'];
  SE.wear = function (fac, i, kind) {
    if (kind) return { mould: kind, face: kind === 'lieutenant' ? 'f3' : ['m1', 'm3', 'm2', 'king'][i % 4] };
    var f = (i * 7 + 3) % 5 < 2, m = { wellkeeper: ['keeperM', 'keeperF'], saffir: ['saffirM', 'saffirF'], traveller: ['nomadM', 'keeperF'], vey: ['cutter', 'lieutenant'] }[fac] || ['nomadM', 'saffirF'];
    return { mould: m[f ? 1 : 0], face: (f ? WOMEN : MEN)[(i * 3 + 1) % 5] };
  };
})();
