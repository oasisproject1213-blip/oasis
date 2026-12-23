/* =====================================================================================
   BALEMARCH · rig: the geometry builder, the shared armour/masonry material and the animated crowd.

   BM.Build(q)          collects shaped parts into one mesh. q = detail 0 (near) .. 2 (far)
   BM.material(o)       one PBR material for everything built with BM.Build. mode: 'static' | 'crowd' | 'skin'
   BM.Bones             the 22 bones used, shared by soldiers, the hero, the colossi and the Warden
   BM.bake(names)       turns animation clips into a texture so a crowd is animated on the graphics card
   BM.Crowd(o)          hundreds of animated soldiers of one type, with three levels of detail
   BM.Actor(o)          one character with its own skeleton, cross-fades and upper/lower body layers

   Animation clips: Mesh2Motion (CC0) through os/kit/motion.js.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, BM = window.BM = window.BM || {}, T = THREE, V3 = T.Vector3, M4 = T.Matrix4, Q4 = T.Quaternion;

  var NAMES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r',
    'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r'];
  var IX = {}; NAMES.forEach(function (n, i) { IX[n] = i; });
  var rest = null;                                    // rest pose in model space: feet at y 0, facing +z
  function getRest() {
    if (rest) return rest;
    var r = K.Motion.rig('human'), by = {}; r.updateMatrixWorld(true);
    r.userData.bones.forEach(function (b) { by[b.name] = b; });
    rest = { p: NAMES.map(function (n) { return new V3().setFromMatrixPosition(by[n].matrixWorld); }), inv: NAMES.map(function (n) { return by[n].matrixWorld.clone().invert(); }) };
    return rest;
  }
  BM.Bones = { names: NAMES, index: IX, at: function (n) { return getRest().p[IX[n]]; } };

  /* ---------------------------------------------------------------- geometry builder */
  var geoCache = {};
  function chamfer(w, h, d, r) {                      // box with bevelled edges that catch the light
    r = Math.min(r, w * 0.49, h * 0.49, d * 0.49);
    var x = w / 2, y = h / 2, z = d / 2, P = [], N = [];
    function quad(a, b, c, e) {
      var u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      var n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(n[0], n[1], n[2]) || 1, m = [a[0] + c[0], a[1] + c[1], a[2] + c[2]];
      if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) { var t = b; b = e || c; if (e) e = t; else c = t; l = -l; }
      var tri = e ? [a, b, c, a, c, e] : [a, b, c];
      tri.forEach(function (p) { P.push(p[0], p[1], p[2]); N.push(n[0] / l, n[1] / l, n[2] / l); });
    }
    [-1, 1].forEach(function (s) {
      quad([s * x, -y + r, -z + r], [s * x, y - r, -z + r], [s * x, y - r, z - r], [s * x, -y + r, z - r]);
      quad([-x + r, s * y, -z + r], [x - r, s * y, -z + r], [x - r, s * y, z - r], [-x + r, s * y, z - r]);
      quad([-x + r, -y + r, s * z], [x - r, -y + r, s * z], [x - r, y - r, s * z], [-x + r, y - r, s * z]);
      [-1, 1].forEach(function (t) {
        quad([s * x, t * (y - r), -z + r], [s * (x - r), t * y, -z + r], [s * (x - r), t * y, z - r], [s * x, t * (y - r), z - r]);
        quad([s * x, -y + r, t * (z - r)], [s * (x - r), -y + r, t * z], [s * (x - r), y - r, t * z], [s * x, y - r, t * (z - r)]);
        quad([-x + r, s * y, t * (z - r)], [-x + r, s * (y - r), t * z], [x - r, s * (y - r), t * z], [x - r, s * y, t * (z - r)]);
        [-1, 1].forEach(function (k) { quad([s * x, t * (y - r), k * (z - r)], [s * (x - r), t * y, k * (z - r)], [s * (x - r), t * (y - r), k * z]); });
      });
    });
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(N), 3));
    return g;
  }
  BM.chamfer = chamfer;
  function cached(k, f) { return geoCache[k] || (geoCache[k] = f()); }
  var _c = new T.Color(), _m = new M4(), _n = new T.Matrix3(), _v = new V3(), UP = new V3(0, 1, 0);

  function arcs(r, err, most, least) { return r <= err ? Math.min(most, least || 5) : Math.min(most, Math.max(least || 5, Math.ceil(Math.PI / Math.acos(1 - err / r)))); }   // sides a circle needs to stay within err
  function reach(p) { if (!p.g.boundingSphere) p.g.computeBoundingSphere(); return p.g.boundingSphere.radius * 2 * p.m.getMaxScaleOnAxis(); }
  /* corners that are the same in every respect are stored once, so the graphics card works each one out once */
  function weld(g) {
    var P = g.attributes.position.array, n = P.length / 3, pu = new Uint32Array(P.buffer), at = ['normal', 'aCol', 'aMat', 'skinIndex', 'skinWeight'].map(function (k) { var a = g.attributes[k].array; return new Uint32Array(a.buffer, a.byteOffset, n); });
    var a0 = at[0], a1 = at[1], a2 = at[2], a3 = at[3], a4 = at[4], size = 4; while (size < n * 2) size *= 2; var table = new Int32Array(size).fill(-1), keep = new Uint32Array(n), ix = new Uint32Array(n), m = 0;
    for (var i = 0; i < n; i++) {
      var x = pu[i * 3], y = pu[i * 3 + 1], z = pu[i * 3 + 2], h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(a0[i], 2654435761) ^ Math.imul(a1[i], 1597334677) ^ a2[i]; h ^= h >>> 15; h = Math.imul(h, 2246822519); h = (h ^ h >>> 13) & size - 1;
      for (;;) { var t = table[h]; if (t < 0) { table[h] = m; keep[m] = i; ix[i] = m++; break; } var k = keep[t]; if (pu[k * 3] === x && pu[k * 3 + 1] === y && pu[k * 3 + 2] === z && a0[k] === a0[i] && a1[k] === a1[i] && a2[k] === a2[i] && a3[k] === a3[i] && a4[k] === a4[i]) { ix[i] = t; break; } h = h + 1 & size - 1; }
    }
    Object.keys(g.attributes).forEach(function (k) { var o = g.attributes[k], s = o.itemSize, a = new o.array.constructor(m * s); for (var i = 0; i < m; i++) for (var j = 0, f = keep[i] * s; j < s; j++) a[i * s + j] = o.array[f + j]; g.setAttribute(k, new T.BufferAttribute(a, s, o.normalized)); });
    g.setIndex(new T.BufferAttribute(m > 65535 ? ix : new Uint16Array(ix), 1)); return g;
  }
  /* explosion lights are off most of the time: a light that adds nothing to a pixel is skipped there */
  BM.skipDark = function (src) { return src.replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace(/(NUM_POINT_LIGHTS; i \+\+ \) \{[\s\S]*?)RE_Direct\( directLight/, '$1if ( directLight.visible ) RE_Direct( directLight')); };

  BM.Build = function (q, index) {
    var IX0 = index || IX;
    q = q || 0; var parts = [], stack = [new M4()], cur = { color: 0x888888, metal: 0.5, rough: 0.5, glow: 0, tint: 0, bone: 0 }, B = { q: q, parts: parts };
    /* material state: B.mat({color, metal, rough, glow, tint}) applies to every part added after it */
    B.mat = function (o) { cur = Object.assign({}, cur, { glow: 0, tint: 0 }, o); return B; };
    B.bone = function (n) { cur = Object.assign({}, cur, { bone: typeof n === 'number' ? n : IX0[n] }); return B; };
    B.push = function (x, y, z, rx, ry, rz, s) {
      var m = new M4().compose(new V3(x || 0, y || 0, z || 0), new Q4().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0, 'YXZ')), new V3(s || 1, s || 1, s || 1));
      stack.push(stack[stack.length - 1].clone().multiply(m)); return B;
    };
    B.pop = function () { stack.pop(); return B; };
    B.geo = function (g, x, y, z, rx, ry, rz, sx, sy, sz) {
      var m = new M4().compose(new V3(x || 0, y || 0, z || 0), new Q4().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0, 'YXZ')), new V3(sx || 1, sy == null ? (sx || 1) : sy, sz == null ? (sx || 1) : sz));
      parts.push({ g: g, m: stack[stack.length - 1].clone().multiply(m), c: cur }); return B;
    };
    B.box = function (w, h, d, x, y, z, rx, ry, rz, r) {
      if (q >= 2) return B.geo(cached('box', function () { return new T.BoxBufferGeometry(1, 1, 1); }), x, y, z, rx, ry, rz, w, h, d);
      r = r != null ? r : Math.min(w, h, d) * 0.16; B.geo(chamfer(w, h, d, r), x, y, z, rx, ry, rz); parts[parts.length - 1].far = { e: r, f: function (p) { return { g: cached('box', function () { return new T.BoxBufferGeometry(1, 1, 1); }), m: p.m.clone().scale(new V3(w, h, d)), c: p.c }; } }; return B;
    };
    B.cyl = function (r0, r1, h, x, y, z, rx, ry, rz, seg, open) {      // r0 bottom, r1 top
      seg = Math.max(5, Math.round((seg || 14) * [1, 0.6, 0.4][q]));
      B.geo(new T.CylinderBufferGeometry(r1, r0, h, seg, 1, !!open), x, y, z, rx, ry, rz); parts[parts.length - 1].far = { f: function (p, err) { var n = arcs(Math.max(r0, r1), err, seg); return n < seg ? { g: new T.CylinderBufferGeometry(r1, r0, h, n, 1, !!open), m: p.m, c: p.c } : p; } }; return B;
    };
    B.ball = function (r, x, y, z, sx, sy, sz, rx, ry, rz) {
      return B.geo(cached('s' + q, function () { return new T.SphereBufferGeometry(1, [16, 9, 6][q], [11, 6, 4][q]); }), x, y, z, rx, ry, rz, r * (sx || 1), r * (sy || 1), r * (sz || 1));
    };
    B.dome = function (r, x, y, z, rx, ry, rz, sx, sy, sz) {
      return B.geo(cached('d' + q, function () { return new T.SphereBufferGeometry(1, [16, 9, 6][q], [7, 4, 2][q], 0, 6.2832, 0, 1.45); }), x, y, z, rx, ry, rz, r * (sx || 1), r * (sy || 1), r * (sz || 1));
    };
    B.torus = function (R, r, x, y, z, rx, ry, rz, arc) { var a = [8, 5, 3][q], b = [28, 14, 8][q]; B.geo(new T.TorusBufferGeometry(R, r, a, b, arc || 6.2832), x, y, z, rx, ry, rz); parts[parts.length - 1].far = { f: function (p, err) { var n = arcs(r, err, a, 3), k = arcs(R + r, err, b); return n < a || k < b ? { g: new T.TorusBufferGeometry(R, r, n, k, arc || 6.2832), m: p.m, c: p.c } : p; } }; return B; };
    /* tapered limb between two points */
    B.limb = function (a, b, r0, r1, flat, seg) {
      var d = _v.copy(b).sub(a), len = d.length(), e = new T.Euler().setFromQuaternion(new Q4().setFromUnitVectors(UP, d.clone().normalize()), 'YXZ');
      seg = Math.max(5, Math.round((seg || 12) * [1, 0.6, 0.45][q]));
      return B.geo(new T.CylinderBufferGeometry(r1, r0, len, seg), (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, e.x, e.y, e.z, 1, 1, flat || 1);
    };
    /* small parts that only matter close up */
    B.fine = function (f) { if (q === 0) f(B); return B; };
    B.build = function () {
      var total = 0; parts.forEach(function (p) { total += p.g.index ? p.g.index.count : p.g.attributes.position.count; });
      var P = new Float32Array(total * 3), N = new Int8Array(total * 4), C = new Uint8Array(total * 4), A = new Uint8Array(total * 4), J = new Uint8Array(total * 4), W = new Uint8Array(total * 4), o = 0;
      parts.forEach(function (p) {
        var g = p.g, pa = g.attributes.position.array, na = g.attributes.normal.array, ix = g.index ? g.index.array : null, n = ix ? ix.length : pa.length / 3, e = p.m.elements, c = p.c;
        _n.getNormalMatrix(p.m); var f = _n.elements, flip = p.m.determinant() < 0; _c.set(c.color);
        // colours are authored in sRGB and stored linear (as square roots, to keep dark tones smooth in 8 bits)
        var cr = Math.pow(_c.r, 1.1) * 255, cg = Math.pow(_c.g, 1.1) * 255, cb = Math.pow(_c.b, 1.1) * 255, sk = g.userData.soft;   // soft: blended bones and per-vertex materials (creatures)
        for (var i = 0; i < n; i++, o++) {
          var k = flip ? i - i % 3 + 2 - i % 3 : i, v = (ix ? ix[k] : k) * 3, x = pa[v], y = pa[v + 1], z = pa[v + 2];
          P[o * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[o * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[o * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          x = na[v]; y = na[v + 1]; z = na[v + 2]; var nx = f[0] * x + f[3] * y + f[6] * z, ny = f[1] * x + f[4] * y + f[7] * z, nz = f[2] * x + f[5] * y + f[8] * z, l = 127 / (Math.hypot(nx, ny, nz) || 1);
          N[o * 4] = nx * l; N[o * 4 + 1] = ny * l; N[o * 4 + 2] = nz * l;
          C[o * 4] = cr; C[o * 4 + 1] = cg; C[o * 4 + 2] = cb; C[o * 4 + 3] = 255;
          A[o * 4] = c.metal * 255; A[o * 4 + 1] = c.rough * 255; A[o * 4 + 2] = Math.min(1, c.glow) * 255; A[o * 4 + 3] = c.tint * 255;
          if (sk) { var vi = v / 3, q4 = vi * 4, sum = 0; for (var h = 0; h < 4; h++) { J[o * 4 + h] = sk.j[q4 + h]; sum += W[o * 4 + h] = Math.round(sk.w[q4 + h] * 255); } W[o * 4] += 255 - sum; if (sk.pal) { var pc = sk.pal[sk.pi[vi]]; C[o * 4] = pc.r8[0]; C[o * 4 + 1] = pc.r8[1]; C[o * 4 + 2] = pc.r8[2]; A[o * 4] = pc.metal * 255; A[o * 4 + 1] = pc.rough * 255; A[o * 4 + 2] = Math.min(1, pc.glow || 0) * 255; A[o * 4 + 3] = 0; } } else { J[o * 4] = c.bone; W[o * 4] = 255; }
        }
      });
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 4, true));
      g.setAttribute('aCol', new T.BufferAttribute(C, 4, true)); g.setAttribute('aMat', new T.BufferAttribute(A, 4, true));
      g.setAttribute('skinIndex', new T.BufferAttribute(J, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(W, 4, true));
      g.computeBoundingSphere(); return weld(g);
    };
    /* the same shapes for a viewer so far away that `err` metres is under a pixel: unseen bevels, sides and
       specks go (never anything that glows) */
    B.farBuild = function (err) {
      var F = BM.Build(q, index); parts.forEach(function (p) { var s = reach(p), w = p; if (s < err && !p.c.glow) return; if (p.far && (p.far.e == null || p.far.e < err)) w = p.far.f(p, err * 0.5); F.parts.push(w); }); return F.parts.length ? F.build() : null;
    };
    return B;
  };

  /* ---------------------------------------------------------------- the material */
  BM.shared = { uTime: { value: 0 }, uAsh: { value: new T.Color(0x6d6257) } };
  var animTex = { value: null };
  var VAT = [
    'uniform highp sampler2D uAnim; attribute vec4 iA; attribute vec3 iT;',
    'mat4 bmRow(float f, float b){ int y = int(f), x = int(b + 0.5) * 3; vec4 a = texelFetch(uAnim, ivec2(x, y), 0), c = texelFetch(uAnim, ivec2(x+1, y), 0), d = texelFetch(uAnim, ivec2(x+2, y), 0);',
    '  return mat4(a.x, c.x, d.x, 0.0, a.y, c.y, d.y, 0.0, a.z, c.z, d.z, 0.0, a.w, c.w, d.w, 1.0); }',
    'mat4 bmPose(float b){ float f = floor(iA.x), t = iA.x - f; mat4 m = bmRow(f, b) * (1.0 - t) + bmRow(f + 1.0, b) * t; if (iA.z > 0.001) m = m * (1.0 - iA.z) + bmRow(floor(iA.y + 0.5), b) * iA.z; return m; }'
  ].join('\n');

  BM.material = function (o) {
    o = o || {}; var crowd = o.mode === 'crowd', skin = o.mode === 'skin';
    var m = new T.MeshStandardMaterial({ color: o.mul == null ? 0xffffff : o.mul, roughness: 1, metalness: 1, envMapIntensity: o.env == null ? 1.25 : o.env, side: o.side || T.FrontSide });
    if (skin) m.skinning = true;
    var u = m.userData.u = { uAnim: animTex, uDet: { value: o.tex || K.Surface.texture(o.detail || 'hull') }, uDetS: { value: o.scale || 1.5 }, uDetN: { value: o.normal == null ? 0.8 : o.normal }, uGlowK: { value: o.glow == null ? 5 : o.glow },
      uTint: { value: new T.Color(o.tint == null ? 0xffffff : o.tint) }, uHit: { value: 0 }, uDust: { value: o.dust == null ? 0.35 : o.dust }, uAshC: BM.shared.uAsh, uBTime: BM.shared.uTime, uPulse: { value: o.pulse || 0 }, uHeat: { value: 0 } };
    m.userData.noSurface = true;
    m.onBeforeCompile = function (sh) {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'attribute vec4 aCol, aMat; varying vec4 vM; varying vec3 vC, vRest, vRN, vTn; varying float vHt; uniform vec3 uTint; uniform float uHit;\n' + (crowd ? VAT : '') + '\n' + sh.vertexShader
        .replace('#include <beginnormal_vertex>', (crowd ? 'mat4 bmM = bmPose(skinIndex.x); vec3 objectNormal = mat3(bmM) * normal;' : 'vec3 objectNormal = normal;') +
          ' vC = aCol.rgb; vM = aMat; vRest = position; vRN = normal; vTn = ' + (crowd ? 'iT' : 'uTint') + '; vHt = ' + (crowd ? 'iA.w' : 'uHit') + ';')
        .replace('#include <begin_vertex>', crowd ? 'vec3 transformed = (bmM * vec4(position, 1.0)).xyz;' : 'vec3 transformed = position;');
      if (crowd) sh.vertexShader = 'attribute vec4 skinIndex;\n' + sh.vertexShader;
      sh.fragmentShader = [
        'varying vec4 vM; varying vec3 vC, vRest, vRN, vTn; varying float vHt; uniform sampler2D uDet; uniform float uDetS, uDetN, uGlowK, uDust, uBTime, uPulse, uHeat; uniform vec3 uAshC;',
        'vec4 bmD; vec2 bmU, bmUx, bmUy;'
      ].join('\n') + '\n' + sh.fragmentShader
        .replace('#include <color_fragment>', [
          'vec3 rp = vRest * uDetS, rx = dFdx(rp), ry = dFdy(rp), an = abs(vRN);',
          'if (an.y > an.x && an.y > an.z) { bmU = rp.xz; bmUx = rx.xz; bmUy = ry.xz; } else if (an.x > an.z) { bmU = rp.zy; bmUx = rx.zy; bmUy = ry.zy; } else { bmU = rp.xy; bmUx = rx.xy; bmUy = ry.xy; }',
          'bmD = textureGrad(uDet, bmU, bmUx, bmUy); vec4 bmL = textureGrad(uDet, bmU * 0.17 + 0.3, bmUx * 0.17, bmUy * 0.17);',
          'vec3 base = vC * vC; base = mix(base, base * 0.25 + vTn * dot(base, vec3(0.33)) * 1.9, vM.w);',
          'float wear = (bmL.b - 0.5) * 1.3; base *= 1.0 + wear * 0.55; base *= mix(1.0, bmD.a, 0.55);',
          'float up = clamp(inverseTransformDirection(normalize(vNormal), viewMatrix).y, 0.0, 1.0);',
          'float dust = uDust * smoothstep(0.25, 0.95, up + (bmL.a - 0.7) * 0.8) * (1.0 - step(0.02, vM.z));',
          'base = mix(base, uAshC * uAshC * 0.9, dust * 0.75);',
          'diffuseColor.rgb = base * diffuse;'
        ].join('\n'))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vM.y * (0.65 + bmD.b * 0.7) + wear * 0.2 + dust * 0.4, 0.12, 1.0);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vM.x * (1.0 - dust * 0.8);')
        .replace('#include <normal_fragment_maps>', [
          '{ vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec3 cx = cross(q1, normal), cy = cross(normal, q0);',
          '  vec3 tT = cx * bmUx.x + cy * bmUy.x, tB = cx * bmUx.y + cy * bmUy.y; float mx = max(dot(tT, tT), dot(tB, tB));',
          '  float fw = max(length(bmUx), length(bmUy)); float k = uDetN * (1.0 - smoothstep(0.02, 0.2, fw));',
          '  if (mx > 0.0 && k > 0.0) { vec2 dn = (bmD.xy * 2.0 - 1.0) * k; normal = normalize(normal + (tT * dn.x + tB * dn.y) * inversesqrt(mx) * faceDirection); } }'
        ].join('\n'))
        .replace('#include <emissivemap_fragment>', [
          'float pl = 1.0 + uPulse * sin(uBTime * 3.1 + vRest.y * 1.7);',
          'totalEmissiveRadiance += vC * vC * vM.z * uGlowK * pl * (0.55 + bmD.b * 0.9);',
          'totalEmissiveRadiance += vec3(1.0, 0.33, 0.07) * uHeat * (1.0 - bmD.a) * 9.0;',
          'totalEmissiveRadiance += vec3(1.0, 0.55, 0.25) * vHt * 0.9;'
        ].join('\n'))
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= mix(1.0, bmD.a, 0.7); reflectedLight.indirectSpecular *= mix(1.0, bmD.a, 0.6);'); sh.fragmentShader = BM.skipDark(sh.fragmentShader);
    };
    m.customProgramCacheKey = function () { return 'bm|' + (o.mode || 'static') + (o.side || 0); };
    return m;
  };
  /* shadows of the crowd need the same animation */
  function crowdDepth() {
    var d = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
    d.onBeforeCompile = function (sh) { sh.uniforms.uAnim = animTex; sh.vertexShader = 'attribute vec4 skinIndex;\n' + VAT + '\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = (bmPose(skinIndex.x) * vec4(position, 1.0)).xyz;'); };
    d.customProgramCacheKey = function () { return 'bm-depth-crowd'; };
    return d;
  }

  /* ---------------------------------------------------------------- baking clips to a texture */
  BM.clips = {};
  BM.bake = function (list) {                          // list: {key: [clipName, start?, end?]}
    var R = getRest(), rig = K.Motion.rig('human'), by = {}, mixer = new T.AnimationMixer(rig), keys = Object.keys(list), rows = 0, FPS = 24, m = new M4();
    rig.userData.bones.forEach(function (b) { by[b.name] = b; });
    keys.forEach(function (k) { var c = K.Motion.clip('human', list[k][0]), a = list[k][1] || 0, e = list[k][2] || c.duration, n = Math.max(2, Math.round((e - a) * FPS)); BM.clips[k] = { row: rows, n: n, dur: e - a, a: a, clip: c }; rows += n + 2; });
    var W = NAMES.length * 3, D = new Float32Array(W * rows * 4);
    keys.forEach(function (k) {
      var c = BM.clips[k]; mixer.stopAllAction(); var act = mixer.clipAction(c.clip); act.setLoop(T.LoopRepeat); act.play();
      for (var f = 0; f < c.n + 2; f++) {
        act.time = Math.min(c.a + c.dur * f / c.n, c.clip.duration - 0.001); if (f > c.n) act.time = c.a; mixer.update(0); rig.updateMatrixWorld(true);
        for (var b = 0; b < NAMES.length; b++) {
          m.multiplyMatrices(by[NAMES[b]].matrixWorld, R.inv[b]); var e = m.elements, o = ((c.row + f) * W + b * 3) * 4;
          for (var r = 0; r < 3; r++) { D[o + r * 4] = e[r]; D[o + r * 4 + 1] = e[4 + r]; D[o + r * 4 + 2] = e[8 + r]; D[o + r * 4 + 3] = e[12 + r]; }
        }
      }
      c.clip = null;
    });
    var t = new T.DataTexture(D, W, rows, T.RGBAFormat, T.FloatType); t.minFilter = t.magFilter = T.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
    animTex.value = t; return t;
  };
  BM.frame = function (key, time, loop) {              // texture row (with fraction) for a clip at a time
    var c = BM.clips[key], f = time / c.dur;
    f = loop === false ? Math.min(f, 0.999) : f - Math.floor(f);
    return c.row + f * c.n;
  };

  /* ---------------------------------------------------------------- crowds
     geos: [near, mid, far] geometries. Each frame: c.begin(camera); c.put(x,y,z,yaw,scale,rowA,rowB,blend,hit,tint); c.end() */
  BM.Crowd = function (scene, geos, mat, max, dist) {
    var depth = crowdDepth(), L = geos.map(function (g0, li) {
      var g = new T.BufferGeometry(); for (var k in g0.attributes) g.setAttribute(k, g0.attributes[k]); g.setIndex(g0.index);
      var n = li === 0 ? Math.min(max, 90) : max;
      var iA = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4), iT = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      iA.setUsage(T.DynamicDrawUsage); iT.setUsage(T.DynamicDrawUsage); g.setAttribute('iA', iA); g.setAttribute('iT', iT);
      var im = new T.InstancedMesh(g, mat, n); im.instanceMatrix.setUsage(T.DynamicDrawUsage); im.frustumCulled = false; im.userData.noCull = true; im.userData.noSurface = true;
      im.castShadow = li < 2; im.receiveShadow = li < 2; im.customDepthMaterial = depth; im.count = 0; scene.add(im);
      return { mesh: im, iA: iA, iT: iT, n: 0, max: n };
    });
    var F = new T.Frustum(), pm = new M4(), cp = new V3(), sph = new T.Sphere(new V3(), 2), d0 = (dist || [38, 120])[0], d1 = (dist || [38, 120])[1];
    return {
      lods: L,
      begin: function (cam) { L.forEach(function (l) { l.n = 0; }); cp.copy(cam.position); pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); F.setFromProjectionMatrix(pm); },
      put: function (x, y, z, yaw, s, a, b, w, hit, tint, minLod) {
        var dx = x - cp.x, dy = y - cp.y, dz = z - cp.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        sph.center.set(x, y + 1, z); sph.radius = d < 60 ? 9 : 2 * s; if (!F.intersectsSphere(sph)) return;
        var li = d < d0 ? 0 : d < d1 ? 1 : 2; if (minLod && li < minLod) li = minLod; if (li === 0 && L[0].n >= L[0].max) li = 1;
        var l = L[li], i = l.n; if (i >= l.max) return; l.n++;
        var c = Math.cos(yaw) * s, n = Math.sin(yaw) * s, e = l.mesh.instanceMatrix.array, o = i * 16;
        e[o] = c; e[o + 1] = 0; e[o + 2] = -n; e[o + 3] = 0; e[o + 4] = 0; e[o + 5] = s; e[o + 6] = 0; e[o + 7] = 0; e[o + 8] = n; e[o + 9] = 0; e[o + 10] = c; e[o + 11] = 0; e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1;
        var A = l.iA.array; A[i * 4] = a; A[i * 4 + 1] = b; A[i * 4 + 2] = w; A[i * 4 + 3] = hit; var t = l.iT.array; t[i * 3] = tint.r; t[i * 3 + 1] = tint.g; t[i * 3 + 2] = tint.b;
      },
      end: function () {
        L.forEach(function (l) {
          l.mesh.count = l.n; l.mesh.visible = l.n > 0; if (!l.n) return;
          l.mesh.instanceMatrix.updateRange.count = l.n * 16; l.iA.updateRange.count = l.n * 4; l.iT.updateRange.count = l.n * 3;
          l.mesh.instanceMatrix.needsUpdate = l.iA.needsUpdate = l.iT.needsUpdate = true;
        });
      }
    };
  };

  /* ---------------------------------------------------------------- one full character
     BM.Actor({geo, mat, scale}) -> {root, bones, play(key, {fade, speed, once}), upper(key|null, ...), aim(pitch, yaw), update(dt)} */
  var LOWER = { pelvis: 1, thigh_l: 1, calf_l: 1, foot_l: 1, ball_l: 1, thigh_r: 1, calf_r: 1, foot_r: 1, ball_r: 1, root: 1 };
  var split = {};
  function halves(name) {                              // the same clip as a leg half and a torso half
    if (split[name]) return split[name];
    var c = K.Motion.clip('human', name), lo = [], up = [];
    c.tracks.forEach(function (t) { (LOWER[t.name.split('.')[0]] ? lo : up).push(t); });
    return (split[name] = { lo: new T.AnimationClip(name + ':lo', c.duration, lo), up: new T.AnimationClip(name + ':up', c.duration, up), dur: c.duration });
  }
  BM.Actor = function (o) {
    var R = getRest(), rig = K.Motion.rig('human'), by = {}, root = new T.Object3D(), inner = new T.Object3D(); rig.userData.bones.forEach(function (b) { by[b.name] = b; });
    inner.add(rig); root.add(inner); inner.scale.setScalar(o.scale || 1);
    var bones = NAMES.map(function (n) { return by[n]; }), skel = new T.Skeleton(bones, R.inv.map(function (m) { return m.clone(); })), mesh = new T.SkinnedMesh(o.geo, o.mat);
    mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.userData.noSurface = true; inner.add(mesh); mesh.updateMatrixWorld(true); mesh.bind(skel, new M4());
    var mixer = new T.AnimationMixer(rig), lo = null, up = null, upKey = null, upT = 0;
    function act(clip, prev, a) {
      var n = mixer.clipAction(clip); if (n === prev && !a.once) { n.timeScale = a.speed == null ? 1 : a.speed; return n; }
      n.reset(); n.enabled = true; n.setEffectiveWeight(1); n.timeScale = a.speed == null ? 1 : a.speed; if (a.from) n.time = a.from;
      n.setLoop(a.once ? T.LoopOnce : T.LoopRepeat, a.once ? 1 : Infinity); n.clampWhenFinished = !!a.once; n.play();
      if (prev && prev !== n) { prev.crossFadeTo(n, a.fade == null ? 0.18 : a.fade, false); } return n;
    }
    var A = {
      root: root, inner: inner, mesh: mesh, bones: by, mixer: mixer, scale: o.scale || 1, key: null, pitch: 0, twist: 0,
      play: function (name, a) { a = a || {}; var h = halves(name); if (A.key === name && !a.once) { if (lo) lo.timeScale = a.speed == null ? 1 : a.speed; if (up && !upKey) up.timeScale = lo.timeScale; return; } A.key = name; lo = act(h.lo, lo, a); if (!upKey) up = act(h.up, up, a); A.dur = h.dur; return lo; },
      upper: function (name, a) { a = a || {}; if (!name) { if (!upKey) return; upKey = null; if (A.key) up = act(halves(A.key).up, up, { fade: a.fade == null ? 0.25 : a.fade, speed: lo ? lo.timeScale : 1 }); return; } if (upKey === name && !a.once) return; upKey = name; up = act(halves(name).up, up, a); return halves(name).dur; },
      get upperKey() { return upKey; },
      bonePos: function (n, out) { return out.setFromMatrixPosition(by[n].matrixWorld); },
      update: function (dt) {
        mixer.update(dt);
        if (A.pitch || A.twist) {                       // bend the spine toward the aim, spread over three joints
          root.updateMatrixWorld(true); var ax = tmpA.set(1, 0, 0).applyQuaternion(root.quaternion), p = A.pitch / 3, t = A.twist / 3;
          ['spine_01', 'spine_02', 'spine_03'].forEach(function (n) { var b = by[n]; b.parent.getWorldQuaternion(qa); qb.setFromAxisAngle(ax, p); qc.setFromAxisAngle(UP, t); qb.premultiply(qc); b.quaternion.premultiply(qa.clone().invert().multiply(qb).multiply(qa)); b.updateMatrixWorld(true); });
        }
      }
    };
    return A;
  };
  var tmpA = new V3(), qa = new Q4(), qb = new Q4(), qc = new Q4();
})();
