/* =====================================================================================
   SHATTERED EXPANSE · things that stand on the land.
     SE.model(name, level)        geometry of a packed scanned model (models-data.js), standing on y = 0
     SE.item(name, {h})           the same as a plain coloured geometry for merging into buildings
     SE.Field(scene)              thousands of rocks, plants, trees and props, drawn as instances. Each keeps up to three
                                  levels of detail; what is behind you, or too small to see, isn't drawn.
        .type(name, {parts, h, far, shadow})   parts = [{mat, geos: [near, middle, far]}]
        .put(name, x, y, z, yaw, scale, {tilt, tiltDir, sy})
        .update(camera)
     SE.palm, SE.acacia, SE.tuft  grown here, not scanned
   ===================================================================================== */
(function () {
  'use strict';
  var SE = window.SE, K = OASIS.Kit, S = SE.S, PI = Math.PI, V3 = THREE.Vector3, D = window.SE_MODELS;
  function bytes(s) { var t = atob(s), a = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a.buffer; }
  var cache = {};
  SE.model = function (name, lv) {
    var m = D.m[name], key = name + lv; if (!m || !m.l[lv]) return null; if (cache[key]) return cache[key];
    var d = m.l[lv], p = new Uint16Array(bytes(d.p)), pos = new Float32Array(p.length), n = d.n, nb = new Int8Array(bytes(d.nm)), nor = new Int8Array(n * 4), g = new THREE.BufferGeometry(), i;
    for (i = 0; i < p.length; i++) pos[i] = d.lo[i % 3] + p[i] / 65535 * d.sz[i % 3];
    for (i = 0; i < n; i++) { nor[i * 4] = nb[i * 3]; nor[i * 4 + 1] = nb[i * 3 + 1]; nor[i * 4 + 2] = nb[i * 3 + 2]; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    var col = new Uint8Array(n * 4).fill(255); if (d.c) { var cb = new Uint8Array(bytes(d.c)); for (i = 0; i < n; i++) { col[i * 4] = cb[i * 3]; col[i * 4 + 1] = cb[i * 3 + 1]; col[i * 4 + 2] = cb[i * 3 + 2]; } }
    // scanned props: mend normals that came out empty, and lift the ones photographed too dark
    if (!d.uv) { var lum = 0; for (i = 0; i < n; i++) { lum += col[i * 4] * 0.3 + col[i * 4 + 1] * 0.59 + col[i * 4 + 2] * 0.11; if (!nor[i * 4] && !nor[i * 4 + 1] && !nor[i * 4 + 2]) { var nx = pos[i * 3] - d.lo[0] - d.sz[0] / 2, ny = pos[i * 3 + 1] - d.lo[1] - d.sz[1] / 2, nz = pos[i * 3 + 2] - d.lo[2] - d.sz[2] / 2, nl = 127 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); nor[i * 4] = nx * nl; nor[i * 4 + 1] = ny * nl; nor[i * 4 + 2] = nz * nl; } }
      var gn = Math.min(1.9, 128 / (lum / n)); if (d.c && gn > 1.05 && name !== 'log') for (i = 0; i < n * 4; i++) if (i % 4 < 3) col[i] = Math.min(250, col[i] * gn); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
    if (d.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bytes(d.uv)), 2, true));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(d.i)), 1)); g.computeBoundingSphere(); g.userData.h = d.lo[1] + d.sz[1]; g.userData.sz = d.sz;
    return cache[key] = g;
  };
  SE.item = function (name, lv) {
    var s = SE.model(name, lv || 0), g = new THREE.BufferGeometry(), n = s.attributes.position.count, c = new Float32Array(n * 3), q = new Float32Array(n * 3), a = s.attributes.color.array, b = s.attributes.normal.array;
    for (var i = 0; i < n; i++) for (var j = 0; j < 3; j++) { c[i * 3 + j] = a[i * 4 + j] / 255; q[i * 3 + j] = b[i * 4 + j] / 127; }
    g.setAttribute('position', new THREE.BufferAttribute(s.attributes.position.array.slice(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(s.index.clone()); return g;
  };
  function surfId(g, id) { return SE.surfId(g, id); }


  /* ---------------------------------------------------------------- leaves */
  var atlas = null;
  function atlasTex() {
    if (atlas) return atlas;
    atlas = new THREE.Texture(); atlas.flipY = false; atlas.wrapS = atlas.wrapT = THREE.RepeatWrapping; atlas.anisotropy = 4; atlas.premultiplyAlpha = false;
    var im = new Image(); atlas.promise = new Promise(function (ok) { im.onload = function () { atlas.image = im; atlas.needsUpdate = true; ok(); }; im.onerror = ok; }); im.src = D.atlas; return atlas;
  }
  /* leaf material: soft light that comes through the leaf, moving in the wind. base/amp: where and how much it bends */
  SE.plantMat = function (o) {
    var m = new THREE.MeshStandardMaterial({ map: atlasTex(), vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.78, metalness: 0 });
    var u = { uTime: { value: 0 }, uWindS: { value: 1 } }; m.extensions = { derivatives: true }; m.userData.u = u; m.userData.noSurface = true; m.defines = { SWAY_B: o.base.toFixed(2), SWAY_A: o.amp.toFixed(4) };
    m.onBeforeCompile = function (sh) {
      Object.assign(sh.uniforms, u); SE.share(sh);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWindS; varying vec3 vLP;').replace('#include <begin_vertex>', ['#include <begin_vertex>',
        '{ vec3 ip = vec3(0.0); vec4 wp4 = vec4(transformed, 1.0);', '#ifdef USE_INSTANCING', ' ip = instanceMatrix[3].xyz;', '#endif',
        '  float ph = ip.x*0.13 + ip.z*0.17, hg = max(0.0, transformed.y - SWAY_B), k = min(hg*hg, 9.0)*SWAY_A*uWindS; vec2 w = vec2(sin(uTime*1.3 + ph)*0.6 + sin(uTime*3.7 + ph*2.0 + transformed.z)*0.25 + 0.7, sin(uTime*1.1 + ph)*0.6 + 0.3)*k;',
        '#ifdef USE_INSTANCING', '  vec3 wl = vec3(w.x*0.94, 0.0, w.y*0.34)*mat3(instanceMatrix); transformed += wl/max(0.01, dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz)); wp4 = instanceMatrix*vec4(transformed, 1.0);', '#endif',
        '  transformed.y += sin(uTime*2.3 + ph + transformed.x*2.5)*k*0.25; vLP = wp4.xyz; }'].join('\n'));
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + SE.HEAD + 'varying vec3 vLP; uniform vec3 uSunV, uSunL;')
        .replace('#include <map_fragment>', 'if (vUv.x < 1.5) { vec4 lf = texture2D(map, vUv); vec2 td = max(abs(dFdx(vUv)), abs(dFdy(vUv)))*vec2(1536.0, 1024.0); lf.a *= 1.0 + 0.28*max(0.0, log2(max(max(td.x, td.y), 1.0))); lf.rgb = pow(lf.rgb, vec3(2.2)); diffuseColor *= lf; }\nvec2 seSh = seShade(vLP);')
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse += diffuseColor.rgb*uSunL*vec3(0.9, 1.0, 0.5)*(0.05 + 0.16*max(0.0, dot(-normal, uSunV)));\nreflectedLight.directDiffuse *= seSh.x; reflectedLight.directSpecular *= seSh.x; reflectedLight.indirectDiffuse *= seSh.y; reflectedLight.indirectSpecular *= seSh.y;');
    };
    m.customProgramCacheKey = function () { return 'se-leaf'; }; return m;
  };

  /* ---------------------------------------------------------------- growing geometry */
  function Grow() { this.p = []; this.n = []; this.c = []; this.u = []; this.i = []; }
  Grow.prototype.v = function (x, y, z, nx, ny, nz, r, g, b, u, v) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(r, g, b); this.u.push(u == null ? 2.2995 : u, v == null ? 0.75 : v); return this.p.length / 3 - 1; };
  Grow.prototype.done = function (id) {
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i);
    if (id != null) { g.computeVertexNormals(); surfId(g, id); } g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.h = g.boundingBox.max.y; return g;
  };
  function mix3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  /* a tube along points; rad(t, a) and col(t, a) shape and paint it */
  function tube(G, pts, rad, seg, rs, col) {
    var c = new THREE.CatmullRomCurve3(pts), T = new V3(), X = new V3(), Z = new V3(), P = new V3(), first = G.p.length / 3;
    for (var i = 0; i <= seg; i++) {
      var t = i / seg; c.getPoint(t, P); c.getTangent(t, T); X.set(1, 0, 0).addScaledVector(T, -T.x).normalize(); Z.crossVectors(X, T);
      for (var j = 0; j <= rs; j++) { var a = j / rs * PI * 2, r = rad(t, a), k = col(t, a), nx = X.x * Math.cos(a) + Z.x * Math.sin(a), ny = X.y * Math.cos(a) + Z.y * Math.sin(a), nz = X.z * Math.cos(a) + Z.z * Math.sin(a); G.v(P.x + nx * r, P.y + ny * r, P.z + nz * r, nx, ny, nz, k[0], k[1], k[2]); }
    }
    for (i = 0; i < seg; i++) for (j = 0; j < rs; j++) { var a0 = first + i * (rs + 1) + j, b0 = a0 + rs + 1; G.i.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0); }
  }
  /* one palm leaf: a bending spine with leaflets on both sides, each its own blade */
  function frond(G, o, az, el, L, bend, pairs, wide, cA, cB, r, seg) {
    var ca = Math.cos(az), sa = Math.sin(az), sx = -sa, sz = ca, P = [], x = o.x, y = o.y, z = o.z, n = seg, i;
    for (i = 0; i <= n; i++) { var t = i / n, e = el - bend * Math.pow(t, 1.25), dx = Math.cos(e) * ca, dy = Math.sin(e), dz = Math.cos(e) * sa; P.push([x, y, z, dx, dy, dz]); x += dx * L / n; y += dy * L / n; z += dz * L / n; }
    var twist = (r() - 0.5) * 0.7;
    function at(t) { var f = Math.min(n - 1e-4, t * n), k = Math.floor(f); f -= k; var a = P[k], b = P[k + 1], q = []; for (var j = 0; j < 6; j++) q[j] = a[j] + (b[j] - a[j]) * f; return q; }
    // spine
    var w0 = L * 0.011, sp = [0.46, 0.42, 0.22], s0 = G.p.length / 3;
    for (i = 0; i <= n; i++) { var q = P[i], w = w0 * (1 - i / n * 0.8), ux = -q[4] * ca, uy = Math.cos(Math.asin(Math.max(-1, Math.min(1, q[4])))), uz = -q[4] * sa; G.v(q[0] + sx * w, q[1], q[2] + sz * w, ux, uy, uz, sp[0], sp[1], sp[2]); G.v(q[0] - ux * w * 1.4, q[1] - uy * w * 1.4, q[2] - uz * w * 1.4, ux, uy, uz, sp[0] * 0.7, sp[1] * 0.7, sp[2] * 0.7); G.v(q[0] - sx * w, q[1], q[2] - sz * w, ux, uy, uz, sp[0], sp[1], sp[2]); if (i < n) { var b = s0 + i * 3; G.i.push(b, b + 1, b + 3, b + 1, b + 4, b + 3, b + 1, b + 2, b + 4, b + 2, b + 5, b + 4); } }
    for (i = 0; i < pairs; i++) {
      var tt = 0.12 + 0.88 * (i + 0.5) / pairs, qq = at(tt), ll = L * 0.26 * Math.sin(Math.min(1, tt * 1.12 + 0.10) * PI * 0.86 + 0.18) * (0.9 + r() * 0.2), up = -Math.asin(Math.max(-1, Math.min(1, qq[4])));
      var ux2 = Math.sin(up) * ca, uy2 = Math.cos(up), uz2 = Math.sin(up) * sa;
      for (var sd = -1; sd <= 1; sd += 2) {
        var fw = 0.62 + tt * 0.5 + (r() - 0.5) * 0.16, sw = 0.72, v = 0.34 + (r() - 0.5) * 0.3 + sd * twist * tt, lx = qq[3] * fw + sx * sd * sw + ux2 * v, ly = qq[4] * fw + uy2 * v, lz = qq[5] * fw + sz * sd * sw + uz2 * v, ln = Math.hypot(lx, ly, lz); lx /= ln; ly /= ln; lz /= ln;
        var hw = L * 0.0098 * wide, cc = mix3(cA, cB, r() * 0.6 + tt * 0.3), ct = mix3(cc, [0.62, 0.55, 0.34], 0.25 + r() * 0.25), sag = ll * 0.16;
        // blade width lies along the spine
        var mx = qq[0] + lx * ll * 0.45, my = qq[1] + ly * ll * 0.45, mz = qq[2] + lz * ll * 0.45, nx = ux2 * 0.8 - sx * sd * 0.35, ny = uy2 * 0.8 + 0.25, nz = uz2 * 0.8 - sz * sd * 0.35, nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
        var a1 = G.v(qq[0], qq[1], qq[2], nx, ny, nz, cc[0] * 0.8, cc[1] * 0.8, cc[2] * 0.8), a2 = G.v(mx + qq[3] * hw, my + qq[4] * hw, mz + qq[5] * hw, nx, ny, nz, cc[0], cc[1], cc[2]), a3 = G.v(mx - qq[3] * hw, my - qq[4] * hw, mz - qq[5] * hw, nx, ny, nz, cc[0], cc[1], cc[2]), a4 = G.v(qq[0] + lx * ll, qq[1] + ly * ll - sag, qq[2] + lz * ll, nx, ny, nz, ct[0], ct[1], ct[2]);
        G.i.push(a1, a2, a3, a2, a4, a3);
      }
    }
  }
  /* a date palm: trunk of old leaf bases, a full crown from upright young leaves to hanging dead ones, and dates */
  SE.palm = function (seed) {
    var H, geosW = [], geosL = [];
    [[40, 26, 14, 1, 44], [22, 13, 8, 1.9, 30], [9, 7, 5, 3.6, 17]].forEach(function (q, lv) {
      var r = K.rng(seed), lean = (r() - 0.5) * 0.7, l2 = (r() - 0.5) * 0.6, W = new Grow(), F = new Grow(), pts = []; H = 6.5 + r() * 5;
      for (var i = 0; i <= 6; i++) { var t = i / 6; pts.push(new V3(lean * H * t * t * 0.5, H * t - 0.4, l2 * H * t * t * 0.5)); }
      var rows = H / 0.17;
      tube(W, pts, function (t, a) { var v = t * rows, k = Math.floor(v), s = ((a / (PI * 2)) * 7 + k * 0.5) % 1; return 0.17 + 0.10 * Math.pow(1 - t, 6) + 0.035 * t + (lv ? 0.015 : 0.05 * (v - k) * (1 - Math.abs(s - 0.5) * 1.3)); }, lv ? (lv === 1 ? 16 : 5) : Math.round(rows * 1.5), lv === 2 ? 6 : lv ? 9 : 14, function (t, a) { var v = t * rows, f = v - Math.floor(v), d = 0.62 + f * 0.5; return [0.44 * d, 0.34 * d, 0.25 * d]; });
      var top = pts[6].clone(); top.y -= 0.1; r = K.rng(seed + 100);
      for (i = 0; i < q[4]; i++) {
        var k = i / q[4], az = i * 2.39996 + r() * 0.3, el = 1.42 - 2.05 * Math.pow(k, 0.85) + (r() - 0.5) * 0.2, L = (3.1 + r() * 0.9) * (0.72 + 0.28 * Math.min(1, k * 4)), dead = k > 0.86;
        frond(F, top, az, dead ? -0.95 - r() * 0.35 : el, dead ? L * 0.8 : L, dead ? 0.5 : 0.75 + k * 0.55 + r() * 0.3, q[1], q[3], dead ? [0.50, 0.38, 0.22] : [0.27, 0.35, 0.17], dead ? [0.60, 0.48, 0.30] : [0.42, 0.47, 0.25], r, lv === 2 ? 4 : lv ? 5 : 8);
      }
      if (lv < 2) for (i = 0; i < 5; i++) {      // dates hang in heavy strings under the crown
        var a = i * 1.257 + r(), n = lv ? 9 : 34; for (var j = 0; j < n; j++) { var h = r(), rr = 0.10 + 0.13 * Math.sin(h * PI), b = r() * 6.28, x = top.x + Math.cos(a) * (0.5 + h * 0.12) + Math.cos(b) * rr, y = top.y - 0.15 - h * 0.85, z = top.z + Math.sin(a) * (0.5 + h * 0.12) + Math.sin(b) * rr, s = lv ? 0.09 : 0.042, m = mix3([0.55, 0.26, 0.08], [0.78, 0.46, 0.12], r()), v0 = W.p.length / 3; W.v(x, y + s * 1.5, z, 0, 1, 0, m[0], m[1], m[2]); W.v(x + s, y, z, 1, 0, 0, m[0], m[1], m[2]); W.v(x, y, z + s, 0, 0, 1, m[0], m[1], m[2]); W.v(x - s, y, z, -1, 0, 0, m[0], m[1], m[2]); W.v(x, y, z - s, 0, 0, -1, m[0], m[1], m[2]); W.v(x, y - s * 1.5, z, 0, -1, 0, m[0], m[1], m[2]); [[0, 2, 1], [0, 3, 2], [0, 4, 3], [0, 1, 4], [5, 1, 2], [5, 2, 3], [5, 3, 4], [5, 4, 1]].forEach(function (f) { W.i.push(v0 + f[0], v0 + f[1], v0 + f[2]); }); }
      }
      geosW.push(W.done(S.BONE)); geosL.push(F.done());
    });
    return { wood: geosW, leaf: geosL, h: H + 2 };
  };
  function card(G, o, X, Y, w, h, u0, v0, u1, v1, N, c, curl) {     // a leaf card, two pieces tall so that it bends
    var f = G.p.length / 3; for (var i = 0; i <= 2; i++) for (var j = 0; j < 2; j++) { var t = i / 2, s = j - 0.5, d = (curl || 0) * t * t; G.v(o.x + X.x * s * w + Y.x * t * h + N.x * d, o.y + X.y * s * w + Y.y * t * h + N.y * d - Math.abs(d) * 0.3, o.z + X.z * s * w + Y.z * t * h + N.z * d, N.x * 0.35, 0.85, N.z * 0.35, c[0], c[1], c[2], u0 + (u1 - u0) * j, v0 + (v1 - v0) * (1 - t)); }
    G.i.push(f, f + 1, f + 2, f + 1, f + 3, f + 2, f + 2, f + 3, f + 4, f + 3, f + 5, f + 4);
  }
  /* umbrella acacia */
  SE.acacia = function (seed) {
    var gw = [], gl = [], h = 0;
    [[9, 8], [6, 4], [4, 2]].forEach(function (q, lv) {
      var r = K.rng(seed), W = new Grow(), F = new Grow(), tips = [], bark = function (t, a) { var k = 0.75 + 0.25 * Math.sin(a * 5 + t * 9); return [0.36 * k, 0.29 * k, 0.23 * k]; };
      (function branch(p, d, len, rad, dep) {
        var e = p.clone().addScaledVector(d, len), m = p.clone().lerp(e, 0.5).add(new V3((r() - 0.5) * len * 0.28, (r() - 0.5) * len * 0.1, (r() - 0.5) * len * 0.28));
        var show = lv < 2 || dep > 1; if (show) tube(W, [p, m, e], function (t) { return rad * (1 - t * 0.38) + (dep === 4 ? 0.12 * Math.pow(1 - t, 5) : 0); }, dep > 2 ? 6 - lv : 3, Math.max(3, q[0] - (4 - dep) * 2), bark);
        if (!dep) { tips.push(e); return; }
        var n = dep === 4 ? 3 : 2 + (r() < 0.45 ? 1 : 0), a0 = r() * 6.28;
        for (var i = 0; i < n; i++) { var a = a0 + i / n * PI * 2 + (r() - 0.5) * 0.7, out = dep === 4 ? 0.62 : 0.75 + (4 - dep) * 0.22, nd = new V3(d.x * 0.7 + Math.cos(a) * out, dep > 2 ? 0.75 : 0.24 + r() * 0.12, d.z * 0.7 + Math.sin(a) * out).normalize(); branch(e, nd, len * (0.66 + r() * 0.22), rad * 0.58, dep - 1); }
      })(new V3(0, -0.3, 0), new V3((r() - 0.5) * 0.4, 1, (r() - 0.5) * 0.4).normalize(), 1.75, 0.2, 4);
      var ty = 0; tips.forEach(function (t) { ty += t.y / tips.length; });
      r = K.rng(seed + 5);
      tips.forEach(function (t, ti) {
        if (lv === 2 && ti % 2) return; var y = t.y + (ty + 0.2 - t.y) * 0.55;
        for (var i = 0; i < q[1]; i++) { var a = i * 2.4 + r() * 1.2, el = 0.10 + r() * 0.42, Y = new V3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), X = new V3(-Math.sin(a), (r() - 0.5) * 0.5, Math.cos(a)).normalize(), N = new V3().crossVectors(Y, X), s = (0.85 + r() * 0.45) * (lv === 2 ? 1.75 : lv ? 1.25 : 1), k = 0.62 + r() * 0.3; if (N.y < 0) N.negate(); card(F, new V3(t.x + (r() - 0.5) * 0.5, y - 0.1 + (r() - 0.3) * 0.34, t.z + (r() - 0.5) * 0.5), X, Y, s, s, 0.6680, 0.004, 0.9985, 0.496, N, [k, k * 0.98, k * 0.82], -0.12); }
      });
      gw.push(W.done(S.BONE)); gl.push(F.done()); h = ty + 0.6;
    });
    return { wood: gw, leaf: gl, h: h };
  };
  /* a tuft of dry desert grass */
  SE.tuft = function (seed) {
    return [[5, 1], [3, 1.1], [2, 1.2]].map(function (q) { var r = K.rng(seed), G = new Grow(); for (var i = 0; i < q[0]; i++) { var a = i / q[0] * PI + r() * 0.4, X = new V3(Math.cos(a), 0, Math.sin(a)), N = new V3(-Math.sin(a), 0, Math.cos(a)), k = 0.56 + r() * 0.24; if (i % 2) N.negate(); card(G, new V3(N.x * -0.03, -0.03, N.z * -0.03), X, new V3(N.x * 0.12, 1, N.z * 0.12), 0.95 * q[1], 0.8 + r() * 0.25, 0.6680, 0.504, 0.9985, 0.999, N, [k, k * 0.98, k * 0.98], 0.14); } return G.done(); });
  };

  /* ---------------------------------------------------------------- the field */
  SE.Field = function (scene) {
    var T = {}, names = [], CELL = 60, fr = new THREE.Frustum(), M = new THREE.Matrix4(), sph = new THREE.Sphere(), lastP = new V3(1e9, 0, 0), lastD = new V3(), dir = new V3(), dirty = true;
    var q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(), sv = new V3(), pv = new V3(), ax = new V3();
    var F = { types: T, drawn: 0, scale: 1 };
    /* far: how many times its own height away a thing is still drawn; lod: the same for each change of detail */
    F.type = function (name, o) { if (T[name]) return T[name]; names.push(name); return T[name] = { parts: o.parts, h: o.h, far: o.far || 220, lod: o.lod || [11, 34], shadow: o.shadow !== false, cells: new Map(), n: 0, mesh: null }; };
    F.scan = function (name, mat, o) { o = o || {}; var g = [], i; for (i = 0; i < 3; i++) { var m = SE.model(name, i); if (m && o.gain && !m.userData.gain) { m.userData.gain = 1; var ca = m.attributes.color.array; for (var ci = 0; ci < ca.length; ci++) if (ci % 4 < 3) ca[ci] = Math.min(255, ca[ci] * o.gain); } if (m) g.push(o.surf != null ? surfId(m, o.surf) : m); } return F.type(name, Object.assign({ parts: [{ mat: mat, geos: g }], h: Math.max(g[0].userData.h, Math.max(g[0].userData.sz[0], g[0].userData.sz[2]) * 0.6) }, o)); };
    F.put = function (name, x, y, z, yaw, s, o) {
      var t = T[name]; o = o || {}; e.set(0, yaw || 0, 0); q.setFromEuler(e); if (o.tilt) { ax.set(Math.cos(o.dir || 0), 0, Math.sin(o.dir || 0)); q2.setFromAxisAngle(ax, o.tilt); q.premultiply(q2); }
      M.compose(pv.set(x, y, z), q, sv.set(s, s * (o.sy || 1), s)); var k = Math.floor(x / CELL) * 1000 + Math.floor(z / CELL), c = t.cells.get(k); if (!c) t.cells.set(k, c = { x: (Math.floor(x / CELL) + 0.5) * CELL, z: (Math.floor(z / CELL) + 0.5) * CELL, y0: 1e9, y1: -1e9, max: 0, a: [] });
      c.a.push({ m: new Float32Array(M.elements), x: x, y: y, z: z, r: t.h * s, wild: F.wild }); c.max = Math.max(c.max, t.h * s); c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y + t.h * s); t.n++; dirty = true;
    };
    function meshes(t) {
      if (t.mesh) return t.mesh; t.cap = Math.min(t.n, 64);
      return t.mesh = t.parts.map(function (p) { return p.geos.map(function (g) { var im = new THREE.InstancedMesh(g, p.mat, t.n); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.count = 0; im.visible = false; im.castShadow = t.shadow; im.receiveShadow = true; im.matrixAutoUpdate = false; scene.add(im); return im; }); });
    }
    /* take away what grew or lay where something was built later */
    F.sweep = function (taken) { names.forEach(function (n) { var t = T[n]; t.cells.forEach(function (c) { c.a = c.a.filter(function (it) { return !it.wild || !taken(it.x, it.z, it.y); }); }); t.n = 0; t.cells.forEach(function (c) { t.n += c.a.length; }); }); };
    F.build = function () { names.forEach(function (n) { if (T[n].n) meshes(T[n]); }); dirty = true; };
    F.update = function (cam, force) {
      cam.getWorldDirection(dir); if (!force && !dirty && cam.position.distanceToSquared(lastP) < 2.2 && dir.dot(lastD) > 0.9965) return; lastP.copy(cam.position); lastD.copy(dir); dirty = false;
      // look a little wider than the picture so that small turns need no new list
      var f0 = cam.fov, cp = cam.position, tot = 0; M.makePerspective(-1, 1, 1, -1, 1, 2); var tn = Math.tan(f0 * PI / 360) * 1.16 + 0.05, asp = cam.aspect; M.makePerspective(-tn * asp * 0.1, tn * asp * 0.1, tn * 0.1, -tn * 0.1, 0.1, 4000); cam.updateMatrixWorld(); M.multiply(cam.matrixWorldInverse); fr.setFromProjectionMatrix(M);
      var fk = F.scale * 60 / f0;
      for (var ni = 0; ni < names.length; ni++) {
        var t = T[names[ni]]; if (!t.n) continue; var ms = meshes(t), nl = ms[0].length, c0 = 0, c1 = 0, c2 = 0, A = ms[0], a0 = A[0].instanceMatrix.array, a1 = nl > 1 ? A[1].instanceMatrix.array : a0, a2 = nl > 2 ? A[2].instanceMatrix.array : a1, l0 = t.lod[0] * fk, l1 = t.lod[1] * fk, lf = t.far * fk;
        t.cells.forEach(function (c) {
          var dx = c.x - cp.x, dz = c.z - cp.z, d2 = dx * dx + dz * dz, reach = lf * c.max + CELL * 0.75; if (d2 > reach * reach) return;
          if (d2 > 95 * 95) { sph.center.set(c.x, (c.y0 + c.y1) / 2, c.z); sph.radius = CELL * 0.75 + (c.y1 - c.y0) / 2 + c.max; if (!fr.intersectsSphere(sph)) return; }
          for (var i = 0, a = c.a, n = a.length; i < n; i++) {
            var it = a[i], ex = it.x - cp.x, ey = it.y - cp.y, ez = it.z - cp.z, d = Math.sqrt(ex * ex + ey * ey + ez * ez) / it.r; if (d > lf) continue;
            if (d < l0 || nl < 2) a0.set(it.m, 16 * c0++); else if (d < l1 || nl < 3) a1.set(it.m, 16 * c1++); else a2.set(it.m, 16 * c2++);
          }
        });
        var cs = [c0, c1, c2]; tot += c0 + c1 + c2;
        for (var pi = 0; pi < ms.length; pi++) for (var l = 0; l < nl; l++) { var im = ms[pi][l], cn = cs[l]; im.visible = cn > 0; im.count = cn; if (!cn) continue; if (pi) im.instanceMatrix.array.set(ms[0][l].instanceMatrix.array.subarray(0, cn * 16)); im.instanceMatrix.updateRange.count = cn * 16; im.instanceMatrix.needsUpdate = true; }
      }
      F.drawn = tot;
    };
    return F;
  };
})();
