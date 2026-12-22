/* =====================================================================================
   DIGITAL WILDS · the hunter and the Skiprunner.

   Hunter: procedural rig (no model files), two weapons:
     CLEAVER     huge two-handed blade. LMB combo (3 swings), hold LMB to charge (3 levels),
                 in Keen Sight (RMB) LMB near a wound = REND STRIKE (tears the wound open for big damage)
     ARC CASTER  light bolt launcher. RMB aim, LMB fire, ammo recharges by itself
   Space = dodge roll (brief invulnerability), Shift = sprint, R = drink a potion, Q = switch weapon.

   Skiprunner: original two-legged runner bird. F to whistle / mount / dismount. Fast, climbs
   cliffs the hunter can't, glides off ledges by itself, LMB while riding = leap attack.

   EXPAND: new weapon -> add an entry to MOVES and a build function like buildCleaver().
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, DW = window.DW;
  var V3 = THREE.Vector3, PI = Math.PI;
  function ease(t) { return t * t * (3 - 2 * t); }
  function mat(c, o) { o = o || {}; return new THREE.MeshStandardMaterial({ color: c, roughness: o.r == null ? 0.6 : o.r, metalness: o.m || 0, emissive: o.e || 0x000000, emissiveIntensity: o.ei == null ? 1 : o.ei, side: o.side || THREE.FrontSide }); }
  function mesh(g, m, x, y, z, parent) { if (m.vertexColors && !g.attributes.color) CK.white(g); var o = new THREE.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = true; if (parent) parent.add(o); return o; }

  /* ---------------------------------------------------------------- CHARACTER KIT (DW.CharKit)
     Shared by the hunter, the Skiprunner and the Vharkhal (vharkhal.js loads after this file). Everything is
     generated in code: no model or image files.
       tier()                 'high' | 'balanced' | 'low' (read from DW.QUALITY)
       tex(kind)              tileable detail texture, R = height, G = albedo (0.5 neutral), B = roughness (0.5 neutral)
                              kinds: leather metal cloth fur scale feather membrane horn skin
       mat(color, o)          MeshStandardMaterial (vertex colours = baked AO) + object-space triplanar detail
                              o: { r, m, kind, sc (texture scale), bump, vary, rough, side, frag (extra emissive GLSL), uniforms }
       sculpt(prims, res, ao) fuse E(..)/C(..) parts into one smooth skin (DW.Sculpt) with baked occlusion
       tube(pts, r0, r1, o)   tapered curved tube (horns, claws, teeth, finger bones, straps with o.axis)
       band / shell / plate / rbox  rings, partial domes, curved armour plates, rounded boxes
       Batch(parent)          collects static parts and merges them per material (few draw calls) */
  var CK = DW.CharKit = (function () {
    function tier() { var q = DW.QUALITY; if (!q) return 'balanced'; return q.props >= 1 ? 'high' : q.props >= 0.7 ? 'balanced' : 'low'; }
    function H2(i, j, s) { var h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
    function vn(x, y, px, py, s) { var xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); var x0 = ((xi % px) + px) % px, y0 = ((yi % py) + py) % py, x1 = (x0 + 1) % px, y1 = (y0 + 1) % py; var a = H2(x0, y0, s), b = H2(x1, y0, s), c = H2(x0, y1, s), d = H2(x1, y1, s); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; }
    function fb(u, v, px, py, oct, s) { var t = 0, a = 0.5, w = 0; for (var o = 0; o < oct; o++) { var m = 1 << o; t += a * vn(u * px * m, v * py * m, px * m, py * m, s + o * 17); w += a; a *= 0.5; } return t / w; }
    function rdg(u, v, px, py, oct, s, p) { return Math.pow(1 - Math.abs(fb(u, v, px, py, oct, s) * 2 - 1), p); }
    function vor(u, v, G, s, out) { var x = u * G, y = v * G, xi = Math.floor(x), yi = Math.floor(y), d1 = 9, d2 = 9; for (var j = -1; j <= 1; j++) for (var i = -1; i <= 1; i++) { var cx = xi + i, cy = yi + j, wx = ((cx % G) + G) % G, wy = ((cy % G) + G) % G; var dx = cx + 0.15 + 0.7 * H2(wx, wy, s) - x, dy = cy + 0.15 + 0.7 * H2(wx, wy, s + 9) - y, d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; out[2] = H2(wx, wy, s + 3); out[3] = dy; } else if (d < d2) d2 = d; } out[0] = Math.sqrt(d1); out[1] = Math.sqrt(d2); return out; }
    var KINDS = {
      leather: function (u, v) { var g = fb(u, v, 6, 6, 4, 1), p = vn(u * 96, v * 96, 96, 96, 5), c = rdg(u, v, 5, 5, 3, 9, 10); return [0.55 * g + 0.3 * p - 0.35 * c + 0.1, 0.5 + (g - 0.5) * 0.4 - c * 0.22 + (p - 0.5) * 0.06, 0.5 + (g - 0.5) * 0.5 + c * 0.2]; },
      metal: function (u, v) { var br = vn(u * 4, v * 160, 4, 160, 2), sm = fb(u, v, 4, 4, 4, 7), sc = rdg(u, v, 3, 40, 2, 11, 40), pit = vn(u * 128, v * 128, 128, 128, 13); pit = pit > 0.84 ? (pit - 0.84) * 6 : 0; return [0.5 + (br - 0.5) * 0.15 - pit * 0.5 + sc * 0.25, 0.5 + (sm - 0.5) * 0.35 - pit * 0.25 + sc * 0.1, 0.5 + (sm - 0.5) * 0.9 + (br - 0.5) * 0.2 - sc * 0.3]; },
      cloth: function (u, v) { var T = 64, x = u * T, y = v * T, cx = Math.floor(x), cy = Math.floor(y), over = (cx + cy) & 1, th = over ? Math.sin((y - cy) * PI) : Math.sin((x - cx) * PI), f = fb(u, v, 8, 8, 4, 21), nub = vn(u * 32, v * 256, 32, 256, 4); return [0.3 + 0.55 * th * (0.8 + 0.2 * nub), 0.5 + (f - 0.5) * 0.45 + (th - 0.7) * 0.16, 0.55 + (f - 0.5) * 0.3]; },
      fur: function (u, v) { var s1 = vn(u * 160, v * 6, 160, 6, 3), s2 = vn(u * 80 + 0.5, v * 4, 80, 4, 8), cl = fb(u, v, 10, 3, 3, 12), h = (s1 * 0.6 + s2 * 0.4) * (0.45 + cl * 0.75); return [h, 0.22 + h * 0.55, 0.7 + (0.5 - h) * 0.3]; },
      /* imbricate (overlapping) reptile scales: staggered rows of rounded, keeled scales, each one lying over the base
         of the next; size jitter + low-frequency mottling so the tile does not read as a regular paving pattern */
      scale: function (u, v) {
        var Cn = 28, Rn = 28, x = u * Cn, y = v * Rn, r0 = Math.floor(y), best = -1, bh = 0, bid = 0.5, bd = 1;
        for (var rr = r0 - 1; rr <= r0 + 2; rr++) {
          var off = (rr & 1) * 0.5, c0 = Math.floor(x - off);
          for (var cc = c0 - 1; cc <= c0 + 1; cc++) {
            var wr = ((rr % Rn) + Rn) % Rn, wc = ((cc % Cn) + Cn) % Cn, j1 = H2(wc, wr, 91), j2 = H2(wc, wr, 93), sz = 0.82 + 0.3 * j1;
            var cx = cc + off + 0.5 + (j2 - 0.5) * 0.18, cy = rr + 0.15, dx = (x - cx) / (0.6 * sz), dy = (cy - y) / (1.05 * sz);
            if (dy < -0.25) continue; var d = Math.sqrt(dx * dx + Math.max(0, dy) * Math.max(0, dy) * 1.0 + Math.min(0, dy) * Math.min(0, dy) * 9);
            if (d < 1 && rr > best) { best = rr; bd = d; bid = j1; bh = Math.max(0, dy); }
          }
        }
        var f = fb(u, v, 3, 3, 3, 33), f2 = fb(u, v, 9, 9, 2, 35), keel = 0;
        var dome = Math.sqrt(Math.max(0, 1 - bd * bd)), edge = Math.min(1, (1 - bd) * 5), h = dome * (0.35 + 0.65 * Math.min(1, bh * 1.4)) * edge + keel;
        return [0.15 + h * 0.8, 0.5 + (bid - 0.5) * 0.16 + (f - 0.5) * 0.5 + (f2 - 0.5) * 0.14 - (1 - edge) * 0.2 + h * 0.06, 0.55 - h * 0.25 + (1 - edge) * 0.25];
      },
      feather: function (u, v) { var R = 14, C = 10, y = v * R, row = Math.floor(y), fy = y - row, x = u * C + (row & 1) * 0.5, col = Math.floor(x), dx = (x - col - 0.5) * 2, t = fy + dx * dx * 0.5, bar = 0.5 + 0.5 * Math.sin((Math.abs(dx) * 0.6 + fy) * 70), shaft = Math.exp(-dx * dx * 300), id = H2(((col % C) + C) % C, row % R, 77); return [0.2 + 0.6 * Math.max(0, 1 - t) + bar * 0.08 + shaft * 0.1, 0.5 + (id - 0.5) * 0.25 - (t > 0.9 ? 0.18 : 0) + (bar - 0.5) * 0.08 + shaft * 0.08, 0.72 - shaft * 0.2]; },
      membrane: function (u, v) { var r1 = rdg(u, v, 3, 3, 4, 41, 14), r2 = rdg(u, v, 7, 7, 3, 43, 18), w = fb(u, v, 24, 24, 2, 45), vein = Math.min(1, r1 + r2 * 0.6); return [0.4 + vein * 0.5 + (w - 0.5) * 0.18, 0.5 - vein * 0.28 + (w - 0.5) * 0.12, 0.55 - vein * 0.1]; },
      // keratin: fine fibrous grain + faint growth rings + broad mottling (kept low-contrast: triplanar on thin, curved
      // claws/horns stretches it, and strong stripes read as banding)
      horn: function (u, v) { var st = fb(u, v, 32, 2, 2, 51), rg = vn(u * 2, v * 16, 2, 16, 53), f = fb(u, v, 4, 4, 3, 55); return [0.5 + (st - 0.5) * 0.3 + (rg - 0.5) * 0.12, 0.5 + (st - 0.5) * 0.08 + (rg - 0.5) * 0.05 + (f - 0.5) * 0.3, 0.45 + (f - 0.5) * 0.4]; },
      skin: function (u, v) { var p = vn(u * 128, v * 128, 128, 128, 61), f = fb(u, v, 6, 6, 4, 63), wr = rdg(u, v, 4, 12, 3, 65, 12); return [0.5 + (p - 0.5) * 0.3 - wr * 0.3 + (f - 0.5) * 0.2, 0.5 + (f - 0.5) * 0.18 - wr * 0.06, 0.55 + (p - 0.5) * 0.3]; }
    };
    var texCache = {};
    function tex(kind) {
      if (texCache[kind]) return texCache[kind];
      var N = tier() === 'high' ? 512 : 256, d = new Uint8Array(N * N * 4), V = [0, 0, 0, 0], fn = KINDS[kind] || KINDS.leather;
      for (var j = 0; j < N; j++) for (var i = 0; i < N; i++) { var r = fn(i / N, j / N, V), k = (j * N + i) * 4; d[k] = Math.max(0, Math.min(255, r[0] * 255)); d[k + 1] = Math.max(0, Math.min(255, r[1] * 255)); d[k + 2] = Math.max(0, Math.min(255, r[2] * 255)); d[k + 3] = 255; }
      var t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
      return (texCache[kind] = t);
    }
    function f3(x) { return (+x).toFixed(3); }
    function patch(m, o) {
      // bump and albedo strengths are scaled down here so callers can think in 0..2 / 0..1 ranges
      var t = tex(o.kind), S = f3(o.sc || 4), BU = f3((o.bump == null ? 1 : o.bump) * 0.22), VA = f3((o.vary == null ? 0.5 : o.vary) * 0.45), RV = f3(o.rough == null ? 0.4 : o.rough), TN = f3(t.image.width * 0.6);
      m.extensions = { derivatives: true };
      m.onBeforeCompile = function (sh) {
        sh.uniforms.ckTex = { value: t }; if (o.uniforms) Object.keys(o.uniforms).forEach(function (k) { sh.uniforms[k] = o.uniforms[k]; });
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCkP; varying vec3 vCkN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCkP = position; vCkN = normal;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D ckTex; varying vec3 vCkP; varying vec3 vCkN;' + (o.decl || '') +
          '\nvec3 ckTri(vec3 p, vec3 n){ vec3 w = abs(n); w *= w; w *= w; w /= (w.x + w.y + w.z + 1e-5); return texture2D(ckTex, p.yz).rgb*w.x + texture2D(ckTex, p.zx).rgb*w.y + texture2D(ckTex, p.xy).rgb*w.z; }')
          .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 ckS = ckTri(vCkP*' + S + ', normalize(vCkN)); diffuseColor.rgb *= mix(1.0, ckS.g*2.0, ' + VA + ');')
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (ckS.b - 0.5)*' + RV + ', 0.04, 1.0);')
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec3 ckDx = dFdx(-vViewPosition), ckDy = dFdy(-vViewPosition); float ckAA = (1.0 - smoothstep(0.3, 1.3, length(fwidth(vCkP*' + S + '))*' + TN + ')) * smoothstep(0.08, 0.4, abs(dot(normal, normalize(vViewPosition)))); float ckHx = dFdx(ckS.r), ckHy = dFdy(ckS.r); vec3 ckA1 = cross(ckDy, normal), ckA2 = cross(normal, ckDx); float ckDet = dot(ckDx, ckA1); normal = normalize(abs(ckDet)*normal - sign(ckDet)*(ckHx*ckA1 + ckHy*ckA2)*' + BU + '*ckAA); }')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (o.frag || ''));
      };
      m.customProgramCacheKey = function () { return 'ck' + o.kind + S + BU + VA + RV + (o.key || ''); };
      return m;
    }
    function mat(c, o) { o = o || {}; var m = new THREE.MeshStandardMaterial({ color: c, roughness: o.r == null ? 0.6 : o.r, metalness: o.m || 0, emissive: o.e || 0, emissiveIntensity: o.ei == null ? 1 : o.ei, side: o.side || THREE.FrontSide, vertexColors: true, transparent: !!o.transparent, opacity: o.opacity == null ? 1 : o.opacity, envMapIntensity: o.env == null ? 1 : o.env });
      // the stage renders in linear HDR and gamma-encodes in the grade pass, so author colours are sRGB: linearise them
      // (otherwise every hide and cloth reads pale and washed out)
      if (o.lin !== false) m.color.convertSRGBToLinear();
      if (o.kind) patch(m, o); return m; }
    function white(g) { var n = g.attributes.position.count, a = new Float32Array(n * 3); a.fill(1); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
    function rotM(a, b, c) { var e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(a || 0, b || 0, c || 0)).elements; return [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]]; }
    function E(x, y, z, rx, ry, rz, a, b, c) { return { t: 'e', c: [x, y, z], r: [rx, ry, rz], m: rotM(a, b, c) }; }
    function C(a, b, ra, rb) { return { t: 'c', a: a, b: b, ra: ra, rb: rb == null ? ra : rb }; }
    function sculpt(prims, res, aoK) {
      var tr = tier(), r = Math.round((res || 32) * (tr === 'high' ? 1.2 : tr === 'low' ? 0.75 : 1)), k = aoK == null ? 0.75 : aoK, g;
      if (!DW.Sculpt || !DW.Sculpt.fuse) {   // fallback: plain parts merged
        var L = prims.map(function (p) { var o = new THREE.Object3D(), gg; if (p.t === 'e') { gg = new THREE.SphereGeometry(1, 14, 10); o.position.fromArray(p.c); o.scale.fromArray(p.r); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().set(p.m[0], p.m[3], p.m[6], 0, p.m[1], p.m[4], p.m[7], 0, p.m[2], p.m[5], p.m[8], 0, 0, 0, 0, 1)); } else { var a = new V3().fromArray(p.a), b = new V3().fromArray(p.b); gg = new THREE.CylinderGeometry(p.rb, p.ra, a.distanceTo(b), 12); o.position.copy(a).lerp(b, 0.5); o.quaternion.setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize()); } o.updateMatrix(); return { g: gg, M: o.matrix }; });
        return merge(L);
      }
      var f = DW.Sculpt.fuse(prims, { res: r }), n = f.pos.length / 3, col = new Float32Array(n * 3);
      for (var i = 0; i < n; i++) { var a2 = 1 - k + k * f.ao[i]; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = a2; }
      g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(f.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(f.nrm, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(f.idx); g.computeBoundingSphere();
      return g;
    }
    /* tapered tube. o: { seg, rad, pow (taper curve), w / flat (cross-section scale), axis:[cx,cz] (straps: lie flat on a body around a vertical axis) } */
    function tube(pts, r0, r1, o) {
      o = o || {}; var cv = new THREE.CatmullRomCurve3(pts.map(function (p) { return p.isVector3 ? p : new V3(p[0], p[1], p[2]); }), !!o.closed), ns = o.seg || 16, rs = o.rad || 8;
      var g = new THREE.TubeGeometry(cv, ns, 1, rs, !!o.closed), P = g.attributes.position, q = new V3(), c = new V3(), W = new V3(), O = new V3();
      for (var i = 0; i <= ns; i++) {
        var u = i / ns, r = r0 + (r1 - r0) * Math.pow(u, o.pow || 1), N = g.normals[i % g.normals.length], Bn = g.binormals[i % g.binormals.length]; cv.getPointAt(o.closed ? u % 1 : u, c);
        if (o.axis) { O.set(c.x - o.axis[0], 0, c.z - o.axis[1]).normalize(); W.crossVectors(g.tangents[i % g.tangents.length], O).normalize(); O.crossVectors(W, g.tangents[i % g.tangents.length]).normalize(); }
        for (var j = 0; j <= rs; j++) {
          var k = i * (rs + 1) + j; q.fromBufferAttribute(P, k).sub(c); var a = q.dot(N), b = q.dot(Bn);
          if (o.axis) { var th = Math.atan2(b, a); q.copy(c).addScaledVector(W, Math.cos(th) * r * (o.w || 1)).addScaledVector(O, Math.sin(th) * r * (o.flat || 1)); }
          else q.copy(c).addScaledVector(N, a * r * (o.w || 1)).addScaledVector(Bn, b * r * (o.flat || 1));
          P.setXYZ(k, q.x, q.y, q.z);
        }
      }
      g.deleteAttribute('uv'); g.computeVertexNormals(); return g;
    }
    function band(rx, rz, h, t, seg) { var g = new THREE.LatheGeometry([new THREE.Vector2(1, h / 2), new THREE.Vector2(1 + t, h / 2 - h * 0.15), new THREE.Vector2(1 + t, -h / 2 + h * 0.15), new THREE.Vector2(1, -h / 2)], seg || 24); g.scale(rx, 1, rz); g.deleteAttribute('uv'); return g; }
    function shell(rx, ry, rz, th0, thL, ph0, phL, ws, hs) { var g = new THREE.SphereGeometry(1, ws || 18, hs || 10, ph0 == null ? 0 : ph0, phL == null ? PI * 2 : phL, th0 || 0, thL == null ? PI / 2 : thL); g.scale(rx, ry, rz); g.deleteAttribute('uv'); return g; }
    /* curved armour plate (bent around the Y axis with radius R, optional dome k) */
    function plate(w, h, t, R, k) { var g = new THREE.BoxGeometry(w, h, t, 8, 4, 1), P = g.attributes.position; for (var i = 0; i < P.count; i++) { var x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = x / R, rr = R + z; P.setXYZ(i, Math.sin(a) * rr, y, Math.cos(a) * rr - R - (k || 0) * y * y); } g.deleteAttribute('uv'); g.computeVertexNormals(); return g; }
    function rbox(w, h, d, r) { var s = new THREE.Shape(), x = -w / 2 + r, y = -h / 2 + r, W = w - 2 * r, Hh = h - 2 * r; s.moveTo(x, y - r); s.lineTo(x + W, y - r); s.quadraticCurveTo(x + W + r, y - r, x + W + r, y); s.lineTo(x + W + r, y + Hh); s.quadraticCurveTo(x + W + r, y + Hh + r, x + W, y + Hh + r); s.lineTo(x, y + Hh + r); s.quadraticCurveTo(x - r, y + Hh + r, x - r, y + Hh); s.lineTo(x - r, y); s.quadraticCurveTo(x - r, y - r, x, y - r); var b = Math.min(r, d * 0.45); var g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-3, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b * 0.8, bevelSegments: 2, curveSegments: 4 }); g.translate(0, 0, -(d - 2 * b) / 2); g.deleteAttribute('uv'); g.computeVertexNormals(); return g; }
    function merge(list) {
      var nv = 0, ni = 0; list.forEach(function (e) { nv += e.g.attributes.position.count; ni += e.g.index ? e.g.index.count : e.g.attributes.position.count; });
      var P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), Cc = new Float32Array(nv * 3), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), o = 0, oi = 0, v = new V3(), nm = new THREE.Matrix3();
      list.forEach(function (e) {
        var g = e.g; if (!g.attributes.normal) g.computeVertexNormals(); var p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, cnt = p.count, flip = e.M.determinant() < 0; nm.getNormalMatrix(e.M);
        for (var i = 0; i < cnt; i++) { v.fromBufferAttribute(p, i).applyMatrix4(e.M); P[(o + i) * 3] = v.x; P[(o + i) * 3 + 1] = v.y; P[(o + i) * 3 + 2] = v.z; v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N[(o + i) * 3] = v.x; N[(o + i) * 3 + 1] = v.y; N[(o + i) * 3 + 2] = v.z; Cc[(o + i) * 3] = c ? c.getX(i) : 1; Cc[(o + i) * 3 + 1] = c ? c.getY(i) : 1; Cc[(o + i) * 3 + 2] = c ? c.getZ(i) : 1; }
        var ix = g.index, cnt2 = ix ? ix.count : cnt;
        for (i = 0; i < cnt2; i += 3) { var a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, d = ix ? ix.getX(i + 2) : i + 2; I[oi++] = a + o; I[oi++] = (flip ? d : b) + o; I[oi++] = (flip ? b : d) + o; }
        o += cnt;
      });
      var out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('color', new THREE.BufferAttribute(Cc, 3)); out.setIndex(new THREE.BufferAttribute(I, 1)); out.computeBoundingSphere(); return out;
    }
    function Batch(parent, opt) { this.p = parent; this.L = []; this.o = opt || {}; }
    Batch.prototype.add = function (g, m, x, y, z, rx, ry, rz, s) { var o = new THREE.Object3D(); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); if (s != null) { if (typeof s === 'number') o.scale.setScalar(s); else o.scale.set(s[0], s[1], s[2]); } o.updateMatrix(); this.L.push({ g: g, m: m, M: o.matrix }); return this; };
    Batch.prototype.done = function () {
      var by = new Map(), out = [], self = this; this.L.forEach(function (e) { if (!by.has(e.m)) by.set(e.m, []); by.get(e.m).push(e); });
      by.forEach(function (list, m) { var me = new THREE.Mesh(merge(list), m); me.castShadow = self.o.shadow !== false; me.receiveShadow = !!self.o.receive; self.p.add(me); out.push(me); list.forEach(function (e) { e.g.dispose(); }); });
      this.L = []; return out;
    };
    return { tier: tier, tex: tex, patch: patch, mat: mat, white: white, E: E, C: C, sculpt: sculpt, tube: tube, band: band, shell: shell, plate: plate, rbox: rbox, merge: merge, Batch: Batch, hash: H2 };
  })();
  function limb(len, r0, r1, m, parent) { var g = new THREE.CylinderGeometry(r1, r0, len, 8); g.translate(0, -len / 2, 0); return mesh(g, m, 0, 0, 0, parent); }

  /* ---------------------------------------------------------------- moves (weapon pivot keyframes)
     keys: [t, rx, ry, roll] in the pivot's YXZ frame. rx: 0 = blade up, PI/2 = forward, PI = down.
     active: hit window. lunge: [t0, t1, speed]. next: when the next combo input is accepted. */
  var MOVES = {
    overhead: { dur: 0.95, keys: [[0, 0.3, 0, 0], [0.3, -0.75, 0, 0], [0.46, 2.35, 0, 0], [0.95, 2.0, 0, 0]], active: [0.34, 0.52], dmg: 22, lunge: [0.3, 0.5, 4.5], next: 0.5, swing: 0.36 },
    sweep: { dur: 0.9, keys: [[0, 1.4, -1.0, 1.57], [0.28, 1.45, -2.0, 1.57], [0.5, 1.5, 1.8, 1.57], [0.9, 1.3, 1.3, 1.57]], active: [0.3, 0.52], dmg: 19, lunge: [0.28, 0.5, 4], next: 0.5, swing: 0.3 },
    rising: { dur: 1.15, keys: [[0, 2.5, 0.3, 0], [0.36, 2.8, 0.3, 0], [0.58, -0.9, 0, PI], [1.15, -0.2, 0, PI]], active: [0.4, 0.6], dmg: 30, lunge: [0.36, 0.58, 5.5], next: 0.75, swing: 0.4 },
    slam: { dur: 0.8, keys: [[0, -0.95, 0.1, 0], [0.14, 2.45, 0, 0], [0.8, 2.25, 0, 0]], active: [0.06, 0.22], dmg: 30, lunge: [0.04, 0.2, 3], swing: 0.06 },
    thrust: { dur: 0.85, keys: [[0, 1.0, 0, 1.57], [0.16, 0.85, 0, 1.57], [0.32, 1.57, 0, 1.57], [0.85, 1.45, 0, 1.57]], active: [0.18, 0.4], dmg: 34, lunge: [0.16, 0.36, 11], swing: 0.18 }
  };
  var COMBO = ['overhead', 'sweep', 'rising'];
  function keyAt(mv, t) {
    var k = mv.keys; if (t <= k[0][0]) return k[0];
    for (var i = 0; i < k.length - 1; i++) if (t < k[i + 1][0]) { var a = k[i], b = k[i + 1], f = ease((t - a[0]) / (b[0] - a[0])); return [t, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f]; }
    return k[k.length - 1];
  }

  /* ---------------------------------------------------------------- hunter rig */
  function buildHunter(scene, look) {
    var E = CK.E, C = CK.C, DS = THREE.DoubleSide;
    var M = {
      plate: CK.mat(look.plate || 0x6b7178, { r: 0.34, m: 0.85, kind: 'metal', sc: 3.5, bump: 0.5, vary: 0.55, rough: 0.5, side: DS }),
      trim: CK.mat(0x8a6638, { r: 0.36, m: 0.9, kind: 'metal', sc: 6, bump: 0.5, vary: 0.45, rough: 0.4, side: DS }),
      cloth: CK.mat(look.cloth || 0x4a4636, { r: 0.92, kind: 'cloth', sc: 2.6, bump: 0.8, vary: 0.55, rough: 0.15 }),
      tabard: CK.mat(look.cape || 0x5c2620, { r: 0.9, kind: 'cloth', sc: 2.6, bump: 0.7, vary: 0.6, rough: 0.15, side: DS }),
      leather: CK.mat(0x5e3d28, { r: 0.58, kind: 'leather', sc: 5, bump: 1.0, vary: 0.6, rough: 0.5, side: DS }),
      dark: CK.mat(0x2c211a, { r: 0.55, kind: 'leather', sc: 6, bump: 1.0, vary: 0.55, rough: 0.5 }),
      fur: CK.mat(0x70614f, { r: 0.95, kind: 'fur', sc: 4, bump: 2.4, vary: 0.95, rough: 0.1 }),
      hair: CK.mat(0x2a1d15, { r: 0.62, kind: 'fur', sc: 8, bump: 1.4, vary: 0.8, rough: 0.2 }),
      skin: CK.mat(0xb08266, { r: 0.55, kind: 'skin', sc: 9, bump: 0.22, vary: 0.25, rough: 0.3 }),
      sclera: CK.mat(0xd6d0c6, { r: 0.1 }), iris: CK.mat(0x24160c, { r: 0.04 }),
      glow: mat(0x000000, { e: look.glow || 0x52f0ff, ei: 2.4 })
    };
    var root = new THREE.Group(); scene.add(root);
    var body = new THREE.Group(); body.position.y = 0.95; root.add(body);
    /* ---- pelvis: breeches, two belts, buckle, pouches, layered faulds */
    var P = new CK.Batch(body);
    P.add(CK.sculpt([E(0, -0.02, 0, 0.165, 0.12, 0.115), E(0.07, -0.07, -0.045, 0.085, 0.1, 0.08), E(-0.07, -0.07, -0.045, 0.085, 0.1, 0.08), E(0, 0.07, 0.015, 0.14, 0.1, 0.1), E(0.1, -0.1, 0, 0.07, 0.08, 0.075), E(-0.1, -0.1, 0, 0.07, 0.08, 0.075)], 30), M.cloth);
    P.add(CK.band(0.172, 0.128, 0.055, 0.1), M.leather, 0, 0.03, 0);
    P.add(CK.band(0.178, 0.134, 0.032, 0.09), M.dark, 0, -0.035, 0, 0, 0, 0.12);
    P.add(CK.rbox(0.058, 0.05, 0.012, 0.01), M.trim, 0, 0.03, 0.146);
    P.add(CK.rbox(0.03, 0.022, 0.016, 0.006), M.dark, 0, 0.03, 0.152);
    [-1, 1].forEach(function (s) {
      P.add(CK.rbox(0.07, 0.08, 0.04, 0.014), M.leather, s * 0.148, -0.01, 0.088, 0, s * 0.85, 0);
      P.add(CK.rbox(0.072, 0.03, 0.044, 0.01), M.dark, s * 0.15, 0.03, 0.09, 0, s * 0.85, 0);
      P.add(CK.plate(0.15, 0.24, 0.01, 0.2, 0.4), M.leather, s * 0.1, -0.15, 0.105, -0.14, s * 0.48, 0);
      P.add(CK.plate(0.13, 0.11, 0.012, 0.19, 0.6), M.plate, s * 0.1, -0.1, 0.118, -0.16, s * 0.48, s * 0.05);
      P.add(CK.plate(0.12, 0.09, 0.012, 0.19, 0.6), M.plate, s * 0.105, -0.19, 0.122, -0.2, s * 0.5, s * 0.07);
      P.add(CK.plate(0.14, 0.2, 0.01, 0.22, 0.3), M.leather, s * 0.17, -0.12, -0.02, -0.05, s * 1.55, 0);
    });
    P.done();
    /* cloth tabard flaps, front + back (swing with the legs) */
    function flap(w, h) { var g = new THREE.PlaneGeometry(w, h, 3, 7); g.translate(0, -h / 2, 0); var p = g.attributes.position; for (var i = 0; i < p.count; i++) { var x = p.getX(i), y = p.getY(i); if (y < -h * 0.85) p.setY(i, y + (CK.hash(i, 3, 5) - 0.5) * 0.04); p.setZ(i, -Math.pow(x / (w / 2), 2) * 0.02); } g.deleteAttribute('uv'); g.computeVertexNormals(); CK.white(g); return g; }
    var tabF = new THREE.Group(); tabF.position.set(0, 0.0, 0.15); body.add(tabF); var tf = new THREE.Mesh(flap(0.17, 0.42), M.tabard); tf.castShadow = true; tabF.add(tf);
    var tabB = new THREE.Group(); tabB.position.set(0, 0.0, -0.13); tabB.rotation.y = PI; body.add(tabB); var tb = new THREE.Mesh(flap(0.2, 0.36), M.tabard); tb.castShadow = true; tabB.add(tb);
    /* ---- torso: quilted gambeson, leather cuirass, steel breastplate, lamellar belly bands, baldric, fur mantle */
    var chest = new THREE.Group(); chest.position.y = 0.08; body.add(chest);
    var T = new CK.Batch(chest);
    T.add(CK.sculpt([E(0, 0.33, 0, 0.16, 0.2, 0.115), E(0, 0.1, 0, 0.14, 0.13, 0.1), E(0.07, 0.4, 0.055, 0.08, 0.06, 0.05), E(-0.07, 0.4, 0.055, 0.08, 0.06, 0.05), E(0.11, 0.3, -0.02, 0.055, 0.13, 0.075), E(-0.11, 0.3, -0.02, 0.055, 0.13, 0.075),
      E(0.09, 0.52, -0.02, 0.08, 0.045, 0.06), E(-0.09, 0.52, -0.02, 0.08, 0.045, 0.06), E(0.22, 0.5, 0, 0.07, 0.07, 0.07), E(-0.22, 0.5, 0, 0.07, 0.07, 0.07), C([0, 0.5, -0.01], [0, 0.66, 0], 0.058, 0.052)], 34), M.cloth);
    T.add(CK.shell(0.18, 0.23, 0.135, 0.3 * PI, 0.45 * PI), M.leather, 0, 0.3, 0);
    T.add(CK.shell(0.19, 0.24, 0.146, 0.2 * PI, 0.3 * PI, PI / 2 - 0.8, 1.6), M.plate, 0, 0.3, 0.004);
    T.add(CK.tube([[0, 0.49, 0.105], [0, 0.4, 0.143], [0, 0.3, 0.15], [0, 0.22, 0.142]], 0.009, 0.006, { seg: 10, rad: 6 }), M.trim);
    [0, 1, 2].forEach(function (k) { T.add(CK.band(0.158 + k * 0.006, 0.122 + k * 0.004, 0.046, 0.06), k === 1 ? M.trim : M.plate, 0, 0.115 + k * 0.045, 0.004); });
    T.add(CK.tube([[0.15, 0.6, 0], [0.06, 0.45, 0.15], [-0.06, 0.29, 0.155], [-0.17, 0.15, 0.1], [-0.2, 0.12, 0], [-0.18, 0.15, -0.09], [-0.08, 0.29, -0.152], [0.05, 0.45, -0.15], [0.14, 0.58, -0.07]], 0.024, 0.024, { closed: true, seg: 48, rad: 6, axis: [0, 0], flat: 0.25 }), M.dark);
    T.add(CK.rbox(0.045, 0.045, 0.012, 0.008), M.trim, -0.06, 0.29, 0.162, 0, 0, 0.75);
    var mant = [E(0, 0.6, -0.1, 0.16, 0.06, 0.08), E(0.15, 0.585, -0.035, 0.11, 0.06, 0.11), E(-0.15, 0.585, -0.035, 0.11, 0.06, 0.11)];
    for (var a = 0; a < 9; a++) { var an = a / 9 * PI * 2, rr = 0.1 + 0.02 * Math.abs(Math.cos(an)); mant.push(E(Math.sin(an) * rr, 0.6 + (CK.hash(a, 1, 2) - 0.5) * 0.02, Math.cos(an) * rr * 0.85 - 0.02, 0.055, 0.04 + CK.hash(a, 2, 2) * 0.012, 0.06)); }
    T.add(CK.sculpt(mant, 30, 0.6), M.fur);
    [-1, 1].forEach(function (s) {
      T.add(CK.shell(0.112, 0.09, 0.12, 0, 0.4 * PI), M.plate, s * 0.25, 0.545, 0, 0, 0, -s * 0.5);
      T.add(CK.tube((function () { var p = []; for (var i = 0; i <= 16; i++) { var t = i / 16 * PI * 2; p.push([Math.sin(t) * 0.107, 0.028, Math.cos(t) * 0.114]); } return p; })(), 0.007, 0.007, { seg: 32, rad: 5 }), M.trim, s * 0.25, 0.545, 0, 0, 0, -s * 0.5);
    });
    T.done();
    var rune = mesh(new THREE.OctahedronGeometry(0.014, 0), M.glow, 0, 0.36, 0.152, chest); rune.scale.set(1, 1.6, 0.4);
    /* ---- head: sculpted face, eyes, hair + ponytail, half-helm with brow band, crest, nasal and leather cheek guards */
    var head = new THREE.Group(); head.position.y = 0.62; chest.add(head);
    var Hd = new CK.Batch(head);
    Hd.add(CK.sculpt([C([0, -0.04, -0.005], [0, 0.08, 0], 0.054, 0.05), E(0, 0.165, -0.005, 0.088, 0.104, 0.1), E(0, 0.112, 0.03, 0.068, 0.074, 0.08), E(0, 0.066, 0.058, 0.036, 0.03, 0.032), E(0.044, 0.135, 0.066, 0.028, 0.02, 0.024), E(-0.044, 0.135, 0.066, 0.028, 0.02, 0.024),
      E(0, 0.132, 0.098, 0.013, 0.03, 0.02, -0.25, 0, 0), E(0, 0.172, 0.083, 0.06, 0.016, 0.02), E(0.086, 0.145, 0, 0.012, 0.028, 0.02), E(-0.086, 0.145, 0, 0.012, 0.028, 0.02)], 44, 0.9), M.skin);
    [-1, 1].forEach(function (s) { Hd.add(new THREE.SphereGeometry(0.013, 10, 8), M.sclera, s * 0.031, 0.152, 0.083); Hd.add(new THREE.SphereGeometry(0.0085, 10, 8), M.iris, s * 0.031, 0.152, 0.092); Hd.add(CK.tube([[s * 0.052, 0.168, 0.088], [s * 0.03, 0.172, 0.1], [s * 0.01, 0.169, 0.1]], 0.006, 0.004, { seg: 6, rad: 5 }), M.hair); });
    Hd.add(CK.sculpt([E(0, 0.19, -0.015, 0.095, 0.092, 0.105), E(0, 0.13, -0.07, 0.08, 0.07, 0.06), C([0, 0.16, -0.095], [0, 0.04, -0.14], 0.03, 0.013), E(0.075, 0.14, -0.02, 0.025, 0.05, 0.05), E(-0.075, 0.14, -0.02, 0.025, 0.05, 0.05)], 34, 0.6), M.hair);
    Hd.add(CK.shell(0.104, 0.112, 0.116, 0, 0.42 * PI), M.plate, 0, 0.175, -0.01);
    Hd.add(CK.band(0.101, 0.113, 0.024, 0.09), M.trim, 0, 0.205, -0.01);
    Hd.add(CK.tube([[0, 0.205, 0.112], [0, 0.285, 0.04], [0, 0.29, -0.05], [0, 0.22, -0.128]], 0.011, 0.007, { seg: 14, rad: 6, flat: 0.6 }), M.trim);
    Hd.add(CK.rbox(0.017, 0.058, 0.008, 0.004), M.plate, 0, 0.18, 0.112, -0.12, 0, 0);
    [-1, 1].forEach(function (s) { Hd.add(CK.plate(0.06, 0.085, 0.008, 0.1, 0.5), M.leather, s * 0.094, 0.145, 0.015, 0.05, s * 1.25, 0); Hd.add(CK.rbox(0.012, 0.012, 0.01, 0.004), M.trim, s * 0.101, 0.185, 0.02); });
    Hd.done();
    var hr = mesh(new THREE.OctahedronGeometry(0.011, 0), M.glow, 0, 0.24, 0.088, head); hr.scale.set(1, 1.5, 0.4);
    /* back cloak hanging from the mantle (vertices ripple in animate) */
    var capeG = new THREE.PlaneGeometry(0.38, 0.66, 6, 10); capeG.translate(0, -0.33, 0);
    (function () { var p = capeG.attributes.position; for (var i = 0; i < p.count; i++) { var x = p.getX(i), y = p.getY(i); p.setZ(i, Math.pow(x / 0.19, 2) * 0.07); if (y < -0.55) p.setY(i, y + (CK.hash(i, 7, 1) - 0.4) * 0.07); } capeG.deleteAttribute('uv'); capeG.computeVertexNormals(); CK.white(capeG); })();
    var cape = new THREE.Mesh(capeG, M.tabard); cape.position.set(0, 0.57, -0.155); cape.castShadow = true; chest.add(cape); cape.userData.base = capeG.attributes.position.array.slice();
    function arm(s) {
      var sh = new THREE.Group(); sh.position.set(s * 0.27, 0.5, 0); sh.rotation.order = 'YXZ'; chest.add(sh);
      var A = new CK.Batch(sh), th0 = s > 0 ? PI / 2 - 1.35 : -PI / 2 - 1.35;
      A.add(CK.sculpt([C([0, 0.01, 0], [0, -0.27, 0], 0.056, 0.044), E(0, -0.13, 0.022, 0.046, 0.085, 0.048), E(s * 0.012, -0.12, -0.012, 0.044, 0.09, 0.044), E(s * 0.01, -0.02, 0, 0.068, 0.07, 0.068)], 26), M.cloth);
      for (var k = 1; k <= 2; k++) A.add(CK.shell(0.098 - k * 0.012, 0.075, 0.104 - k * 0.012, 0.12 * PI, 0.3 * PI), M.plate, s * (0.0 + 0.012 * k), 0.03 - 0.045 * k, 0, 0, 0, -s * (0.45 + 0.2 * k));
      A.add(new THREE.CylinderGeometry(0.064, 0.058, 0.13, 12, 1, true, th0, 2.7), M.plate, 0, -0.15, 0);
      A.add(CK.band(0.056, 0.056, 0.02, 0.14), M.dark, 0, -0.205, 0);
      A.done();
      var el = new THREE.Group(); el.position.y = -0.29; sh.add(el);
      var F = new CK.Batch(el);
      F.add(CK.sculpt([C([0, 0.01, 0], [0, -0.25, 0], 0.047, 0.036), E(0, -0.07, 0.008, 0.052, 0.085, 0.046), E(0, 0.0, -0.012, 0.05, 0.05, 0.05)], 24), M.leather);
      F.add(new THREE.CylinderGeometry(0.052, 0.045, 0.16, 12, 1, true, th0 + 0.2, 2.3), M.plate, 0, -0.15, 0);
      F.add(CK.band(0.047, 0.047, 0.018, 0.14), M.dark, 0, -0.09, 0); F.add(CK.band(0.042, 0.042, 0.018, 0.14), M.dark, 0, -0.21, 0);
      F.add(CK.shell(0.052, 0.052, 0.045, 0, 0.45 * PI), M.plate, 0, 0, -0.022, -PI / 2, 0, 0);
      F.add(CK.sculpt([C([0, -0.235, 0], [0, -0.27, 0], 0.043, 0.04), E(0, -0.295, 0.005, 0.038, 0.05, 0.027), E(0, -0.335, 0.022, 0.036, 0.026, 0.028), C([s * 0.03, -0.27, 0.02], [s * 0.022, -0.31, 0.046], 0.012, 0.011)], 24), M.dark);
      F.add(CK.plate(0.05, 0.03, 0.008, 0.05, 0), M.plate, 0, -0.325, 0.048, -0.4, 0, 0);
      F.done();
      return { sh: sh, el: el };
    }
    function leg(s) {
      var hp = new THREE.Group(); hp.position.set(s * 0.1, -0.04, 0); body.add(hp);
      var L = new CK.Batch(hp);
      L.add(CK.sculpt([C([0, 0.03, 0], [0, -0.43, 0], 0.088, 0.058), E(0, -0.16, 0.03, 0.07, 0.14, 0.065), E(s * 0.02, -0.18, -0.03, 0.066, 0.13, 0.06), E(-s * 0.03, -0.1, 0, 0.06, 0.1, 0.06)], 28), M.cloth);
      L.add(new THREE.CylinderGeometry(0.1, 0.082, 0.22, 12, 1, true, -1.05, 2.1), M.plate, 0, -0.16, 0.006);
      L.add(CK.band(0.088, 0.088, 0.022, 0.1), M.dark, 0, -0.07, 0.0); L.add(CK.band(0.072, 0.074, 0.022, 0.1), M.dark, 0, -0.27, 0.0);
      L.add(CK.rbox(0.022, 0.026, 0.012, 0.005), M.trim, s * 0.09, -0.07, 0, 0, s * PI / 2, 0);
      L.done();
      var kn = new THREE.Group(); kn.position.y = -0.44; hp.add(kn);
      var Kb = new CK.Batch(kn);
      Kb.add(CK.shell(0.062, 0.07, 0.05, 0, 0.5 * PI), M.plate, 0, 0.0, 0.03, PI / 2, 0, 0);
      Kb.add(CK.shell(0.05, 0.05, 0.035, 0, 0.45 * PI), M.trim, s * 0.045, 0.0, 0.01, PI / 2, s * 1.1, 0);
      Kb.add(CK.sculpt([C([0, 0.02, 0], [0, -0.4, 0], 0.06, 0.045), E(0, -0.12, -0.025, 0.055, 0.1, 0.06), E(0, -0.455, 0.045, 0.052, 0.042, 0.115), E(0, -0.455, -0.035, 0.046, 0.04, 0.045), C([0, -0.4, 0], [0, -0.44, 0.02], 0.05, 0.05)], 30), M.dark);
      Kb.add(CK.band(0.068, 0.072, 0.05, 0.14), M.leather, 0, -0.1, -0.006);
      Kb.add(new THREE.CylinderGeometry(0.068, 0.056, 0.24, 12, 1, true, -0.95, 1.9), M.plate, 0, -0.27, 0.006);
      Kb.add(CK.band(0.055, 0.058, 0.018, 0.12), M.leather, 0, -0.37, 0.0);
      Kb.add(CK.rbox(0.104, 0.024, 0.26, 0.01), M.dark, 0, -0.484, 0.03, PI / 2, 0, 0, [1, 1, 1]);
      Kb.add(CK.rbox(0.02, 0.02, 0.012, 0.005), M.trim, s * 0.055, -0.37, 0.02, 0, s * PI / 2, 0);
      Kb.done();
      return { hp: hp, kn: kn };
    }
    var R = { root: root, body: body, chest: chest, head: head, cape: cape, tabF: tabF, tabB: tabB, M: M, armL: arm(1), armR: arm(-1), legL: leg(1), legR: leg(-1) };
    // weapon pivot (shoulder centre) and the two weapons
    var wp = new THREE.Group(); wp.position.set(0, 0.48, 0.05); wp.rotation.order = 'YXZ'; chest.add(wp);
    var roll = new THREE.Group(); wp.add(roll);
    R.wp = wp; R.roll = roll;
    R.cleaver = buildCleaver(M); R.caster = buildCaster(M);
    R.backA = new THREE.Group(); R.backA.position.set(0.16, 0.55, -0.22); R.backA.rotation.set(0.15, 0, 2.55); chest.add(R.backA);
    R.backB = new THREE.Group(); R.backB.position.set(-0.24, -0.02, -0.12); R.backB.rotation.set(0.2, 0.3, 2.9); body.add(R.backB);
    return R;
  }
  /* STORMFANG CLEAVER: layered steel blade with a serrated spine, a rune-lit fuller, a glowing edge line,
     winged bronze guard around a storm crystal, wrapped grip and a spiked pommel. Glow parts use M.glow,
     so they brighten with charge and take the colour of any element infusion. */
  function buildCleaver(M) {
    var g = new THREE.Group();
    // forged steel: hammer-smoothed, scratched, darker in the spine; bronze guard; leather grip wrap
    var steel = CK.mat(0xaeb5bc, { r: 0.26, m: 1.0, kind: 'metal', sc: 5, bump: 0.45, vary: 0.4, rough: 0.55, env: 1.3 });
    var dark = CK.mat(0x2a2d33, { r: 0.42, m: 0.9, kind: 'metal', sc: 7, bump: 0.8, vary: 0.6, rough: 0.5 });
    var bronze = CK.mat(0x96703e, { r: 0.34, m: 1.0, kind: 'metal', sc: 8, bump: 0.6, vary: 0.5, rough: 0.45, env: 1.2 });
    var wrap = CK.mat(0x3a2418, { r: 0.8, kind: 'leather', sc: 18, bump: 1.2, vary: 0.6, rough: 0.4 });
    var bs = new THREE.Group(); bs.rotation.y = -PI / 2; bs.position.set(0.025, 0.16, 0); g.add(bs);   // blade space: x = across (edge +), y = along
    function ext(shape, depth, bevel, m, segs) { var eg = new THREE.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: segs || 3, curveSegments: 18 }); eg.translate(0, 0, -depth / 2); eg.computeVertexNormals(); return mesh(eg, m, 0, 0, 0, bs); }
    // main blade: curved edge, serrated back
    var sh = new THREE.Shape(); sh.moveTo(-0.14, 0); sh.lineTo(0.17, 0);
    sh.bezierCurveTo(0.24, 0.45, 0.27, 1.1, 0.22, 1.5); sh.quadraticCurveTo(0.17, 1.82, 0.04, 1.98);
    sh.quadraticCurveTo(-0.08, 1.8, -0.15, 1.58);
    for (var t = 1.48; t > 0.3; t -= 0.09) { sh.lineTo(-0.19, t - 0.015); sh.lineTo(-0.15, t - 0.055); }
    sh.lineTo(-0.15, 0.22); sh.lineTo(-0.14, 0);
    ext(sh, 0.036, 0.016, steel, 4);
    // darker spine plate riding the back third
    var sp = new THREE.Shape(); sp.moveTo(-0.15, 0.05); sp.lineTo(-0.04, 0.05); sp.quadraticCurveTo(-0.02, 0.9, -0.08, 1.62); sp.quadraticCurveTo(-0.12, 1.6, -0.155, 1.55); sp.lineTo(-0.155, 0.05);
    ext(sp, 0.05, 0.01, dark, 2);
    // fuller channel + rune diamonds on both faces
    var fu = new THREE.Shape(); fu.moveTo(0.0, 0.22); fu.lineTo(0.05, 0.22); fu.quadraticCurveTo(0.08, 0.9, 0.06, 1.42); fu.lineTo(0.03, 1.5); fu.quadraticCurveTo(0.0, 0.9, 0.0, 0.22);
    ext(fu, 0.052, 0.004, dark, 1);
    for (var r = 0; r < 6; r++) {
      var y = 0.32 + r * 0.19, rx = 0.03 + Math.sin(r * 0.6) * 0.006, d = new THREE.Shape(); d.moveTo(rx, y - 0.065); d.lineTo(rx + 0.026, y); d.lineTo(rx, y + 0.065); d.lineTo(rx - 0.026, y); d.closePath();
      ext(d, 0.08, 0.003, M.glow, 1);
    }
    // glowing edge line following the curve
    var ec = new THREE.CatmullRomCurve3([[0.172, 0.02], [0.215, 0.4], [0.245, 0.85], [0.252, 1.2], [0.222, 1.5], [0.17, 1.78], [0.045, 1.97]].map(function (p) { return new V3(p[0] + 0.019, p[1], 0); }));
    mesh(new THREE.TubeGeometry(ec, 64, 0.011, 6, false), M.glow, 0, 0, 0, bs);
    var sc = new THREE.CatmullRomCurve3([[-0.15, 0.25], [-0.15, 0.9], [-0.155, 1.5], [-0.09, 1.78]].map(function (p) { return new V3(p[0], p[1], 0); }));
    mesh(new THREE.TubeGeometry(sc, 24, 0.02, 6, false), dark, 0, 0, 0, bs);
    // winged guard with a storm crystal
    var gw = new THREE.Shape(); gw.moveTo(0, -0.04); gw.quadraticCurveTo(0.16, -0.06, 0.3, 0.06); gw.quadraticCurveTo(0.2, 0.03, 0.12, 0.07); gw.quadraticCurveTo(0.22, 0.12, 0.26, 0.2); gw.quadraticCurveTo(0.12, 0.12, 0, 0.06); gw.closePath();
    [1, -1].forEach(function (s2) { var wg = new THREE.ExtrudeGeometry(gw, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 14 }); wg.translate(0, 0, -0.035); wg.scale(s2, 1, 1); wg.computeVertexNormals(); mesh(wg, bronze, 0, -0.02, 0, bs); });
    mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.12, 14).rotateX(PI / 2), bronze, 0, 0.0, 0, bs);
    var cr = mesh(new THREE.OctahedronGeometry(0.05, 1), M.glow, 0, 0.0, 0, bs); cr.scale.set(1, 1.35, 1.9);
    [-1, 1].forEach(function (s2) { mesh(new THREE.TorusGeometry(0.058, 0.01, 8, 24), bronze, 0, 0, s2 * 0.062, bs); });
    // grip, wraps, pommel
    mesh(new THREE.CylinderGeometry(0.03, 0.033, 0.5, 12).translate(0, -0.12, 0), wrap, 0, 0, 0, g);
    for (var w = 0; w < 7; w++) { var tr = mesh(new THREE.TorusGeometry(0.034, 0.007, 6, 16), dark, 0, 0.08 - w * 0.065, 0, g); tr.rotation.x = PI / 2 + 0.25; }
    mesh(new THREE.CylinderGeometry(0.045, 0.03, 0.06, 12), bronze, 0, -0.38, 0, g);
    mesh(new THREE.ConeGeometry(0.035, 0.13, 10), bronze, 0, -0.47, 0, g).rotation.x = PI;
    mesh(new THREE.SphereGeometry(0.026, 12, 10), M.glow, 0, -0.395, 0.04, g);
    mesh(new THREE.SphereGeometry(0.026, 12, 10), M.glow, 0, -0.395, -0.04, g);
    g.scale.setScalar(0.86); g.userData.len = 1.75;
    return g;
  }
  function buildCaster(M) {
    /* ARC CASTER: a horn-limbed bolt launcher. Shaped stock, steel barrel with bronze coil bands,
       recurved limbs joined by a charged string, storm crystal set in the stock. */
    var g = new THREE.Group(), B = new CK.Batch(g);
    var sp = new THREE.Shape(); sp.moveTo(-0.05, -0.22); sp.lineTo(0.03, -0.22); sp.quadraticCurveTo(0.055, -0.05, 0.02, 0.05); sp.lineTo(0.06, 0.1); sp.lineTo(0.07, 0.55); sp.lineTo(0.0, 0.6); sp.lineTo(-0.04, 0.3); sp.quadraticCurveTo(-0.075, 0.0, -0.05, -0.22);
    var sg = new THREE.ExtrudeGeometry(sp, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2, curveSegments: 8 }); sg.translate(0, 0, -0.02); sg.rotateY(-PI / 2); sg.deleteAttribute('uv'); sg.computeVertexNormals();
    B.add(sg, M.dark, 0, 0, 0.0);
    [-0.12, -0.04, 0.04].forEach(function (y) { B.add(CK.band(0.034, 0.05, 0.03, 0.15), M.leather, 0, y, 0.0); });
    B.add(CK.tube([[0, 0.28, 0.045], [0, 0.78, 0.045]], 0.027, 0.023, { seg: 4, rad: 12 }), M.plate);
    [0.42, 0.5, 0.58].forEach(function (y) { B.add(CK.band(0.029, 0.029, 0.018, 0.25), M.trim, 0, y, 0.045); });
    [-1, 1].forEach(function (s) {
      B.add(CK.tube([[0, 0.46, 0.05], [s * 0.12, 0.5, 0.07], [s * 0.26, 0.45, 0.04], [s * 0.33, 0.36, -0.01]], 0.022, 0.009, { seg: 14, rad: 7, flat: 0.6 }), M.dark);
      B.add(CK.rbox(0.03, 0.03, 0.03, 0.01), M.trim, s * 0.33, 0.36, -0.01);
    });
    B.done();
    mesh(CK.tube([[-0.33, 0.36, -0.01], [0, 0.3, 0.0], [0.33, 0.36, -0.01]], 0.0035, 0.0035, { seg: 6, rad: 4 }), M.glow, 0, 0, 0, g);
    mesh(new THREE.TorusGeometry(0.034, 0.009, 6, 16), M.glow, 0, 0.77, 0.045, g).rotation.x = PI / 2;
    mesh(new THREE.OctahedronGeometry(0.03, 1), M.glow, 0, 0.2, 0.065, g).scale.set(0.8, 1.4, 0.8);
    g.userData.muzzle = new V3(0, 0.78, 0.04);
    return g;
  }

  /* ---------------------------------------------------------------- the hunter */
  DW.Hunter = function (scene, save) {
    var R = buildHunter(scene, {});
    var H = {
      R: R, pos: new V3(DW.CAMP.x + 2, 0, DW.CAMP.z - 9), vel: new V3(), yaw: 2.4, vy: 0, grounded: true,
      hp: 100, maxHp: 100, st: 1, stWait: 0, state: 'move', st0: 0, t: 0, weapon: 'cleaver', drawn: false, sheatheT: 0,
      combo: -1, queued: false, move: null, hitSet: null, charge: 0, chargeLv: 0, iframe: 0, potions: 3, maxPotions: 10,
      ammo: 12, maxAmmo: 12, ammoT: 0, reload: 0, cool: 0, focus: false, riding: false, speed: 0, phase: 0, recovering: false,
      weaponLv: 1, armorLv: 1, casterLv: 1, onHit: null, onFire: null, wpRx: 0.3, wpRy: 0, wpRoll: 0, knockT: 0
    };
    H.pos.y = DW.ground(H.pos.x, H.pos.z);
    var tmp = new V3(), tmp2 = new V3(), fwd = new V3(), Mx = new THREE.Matrix4();
    var bolts = [], boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 5, 6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    for (var i = 0; i < 14; i++) { var bm = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6).scale(1, 1, 4), boltMat); bm.visible = false; scene.add(bm); bolts.push({ m: bm, on: false, pos: new V3(), vel: new V3(), life: 0 }); }

    function sfxSwing(heavy) { K.audio.noise(heavy ? 0.42 : 0.3, { vol: heavy ? 0.14 : 0.1, type: 'bandpass', freq: 500, slide: 1900, q: 1.4 }); }
    H.equip = function (w) { if (w === H.weapon) return; H.weapon = w; H.drawn = w === 'caster'; K.audio.tone(320, 0.12, { type: 'triangle', vol: 0.06 }); K.audio.noise(0.15, { vol: 0.05, type: 'highpass', freq: 3000 }); };
    H.damageMul = function () { return 1 + (H.weaponLv - 1) * 0.16; };
    H.casterMul = function () { return 1 + (H.casterLv - 1) * 0.18; };
    H.setLevels = function (w, a, c) { H.weaponLv = w; H.armorLv = a; H.casterLv = c || 1; H.maxAmmo = 12 + (H.casterLv - 1) * 2; var r = H.hp / H.maxHp; H.maxHp = 100 + (a - 1) * 20; H.hp = H.maxHp * r; };

    /* weapon sample points in world space (blade base -> tip) */
    var bladePts = [new V3(), new V3(), new V3(), new V3(), new V3()];
    /* swing trail: a fading ribbon between the blade root and tip */
    var TN = 22, trail = [], trG = new THREE.BufferGeometry(), trP = new Float32Array(TN * 2 * 3), trA = new Float32Array(TN * 2), trI = [];
    for (var ti = 0; ti < TN - 1; ti++) { var a0 = ti * 2; trI.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
    trG.setAttribute('position', new THREE.BufferAttribute(trP, 3)); trG.setAttribute('alpha', new THREE.BufferAttribute(trA, 1)); trG.setIndex(trI);
    var trU = { uCol: { value: new THREE.Color(0x52f0ff) } };
    var trM = new THREE.Mesh(trG, new THREE.ShaderMaterial({ uniforms: trU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(uCol*1.6*vA, vA); }' }));
    trM.frustumCulled = false; trM.visible = false; scene.add(trM);
    function updateTrail(dt) {
      var on = H.state === 'attack' && H.weapon === 'cleaver' && H.move && H.move.t > H.move.mv.swing - 0.08 && H.move.t < H.move.mv.active[1] + 0.06;
      trail.forEach(function (q) { q.age += dt; });
      while (trail.length && trail[0].age > 0.16) trail.shift();
      if (on) { var b = H.blade(); trail.push({ a: b[0].clone(), b: b[4].clone(), age: 0 }); if (trail.length > TN) trail.shift(); }
      trM.visible = trail.length > 1; if (!trM.visible) return;
      for (var i = 0; i < TN; i++) {
        var q = trail[Math.min(i, trail.length - 1)], f = i < trail.length ? Math.max(0, 1 - q.age / 0.16) * (i / Math.max(1, trail.length - 1)) : 0;
        trP.set([q.a.x, q.a.y, q.a.z, q.b.x, q.b.y, q.b.z], i * 6); trA[i * 2] = f * 0.15; trA[i * 2 + 1] = f * 0.85;
      }
      trG.attributes.position.needsUpdate = true; trG.attributes.alpha.needsUpdate = true;
    }
    H.setGlow = function (hex) { R.M.glow.emissive.setHex(hex); trU.uCol.value.setHex(hex); };
    H.blade = function () {
      R.wp.updateMatrixWorld(true);
      var off = [0.5, 0.85, 1.2, 1.6, 2.0];
      for (var k = 0; k < 5; k++) bladePts[k].set(0, off[k], 0).applyMatrix4(R.wp.matrixWorld);
      return bladePts;
    };
    H.hurt = function (dmg, from, power) {
      if (H.state === 'dead' || H.iframe > 0 || H.state === 'down' && power < 2) return false;
      var red = 1 - Math.min(0.45, (H.armorLv - 1) * 0.09); dmg *= red;
      H.hp = Math.max(0, H.hp - dmg); H.knockT = 0.35;
      tmp.set(H.pos.x - from.x, 0, H.pos.z - from.z); if (tmp.lengthSq() < 1e-4) tmp.set(0, 0, 1); tmp.normalize();
      H.vel.copy(tmp).multiplyScalar(power >= 2 ? 11 : 6); H.vy = power >= 2 ? 5.5 : 1.5; H.grounded = false;
      if (H.riding && H.dismount) H.dismount(true);
      H.move = null; H.combo = -1; H.charge = 0;
      if (H.hp <= 0) { H.state = 'dead'; H.st0 = 0; } else { H.state = power >= 2 ? 'down' : 'hurt'; H.st0 = 0; }
      K.audio.thud(power >= 2 ? 1 : 0.6); K.audio.tone(140, 0.2, { type: 'square', vol: 0.05, slide: 70 });
      return true;
    };
    H.heal = function (v) { H.hp = Math.min(H.maxHp, H.hp + v); };
    H.revive = function (x, z) { H.pos.set(x, DW.ground(x, z), z); H.vel.set(0, 0, 0); H.hp = H.maxHp; H.st = 1; H.state = 'move'; H.st0 = 0; H.move = null; R.body.rotation.set(0, 0, 0); R.body.position.y = 0.95; };

    function startMove(name, lv) {
      var mv = MOVES[name]; H.move = { name: name, mv: mv, t: 0, lv: lv || 0, swung: false }; H.hitSet = {}; H.state = 'attack'; H.drawn = true; H.sheatheT = 0; H.queued = false;
    }
    function spendSt(v) { if (H.st < v * 0.5) return false; H.st = Math.max(0, H.st - v); H.stWait = 0.7; return true; }

    /* fire one Arc Caster bolt toward the aim point */
    function fire(aimPoint) {
      if (H.reload > 0 || H.cool > 0) return;
      if (H.ammo <= 0) { H.reload = 1.4; K.audio.tone(220, 0.1, { type: 'square', vol: 0.05 }); return; }
      H.ammo--; H.cool = 0.3; H.drawn = true; H.sheatheT = 0;
      var b = null; for (var k = 0; k < bolts.length; k++) if (!bolts[k].on) { b = bolts[k]; break; } if (!b) b = bolts[0];
      R.caster.updateMatrixWorld(true); b.pos.copy(R.caster.userData.muzzle).applyMatrix4(R.caster.matrixWorld);
      b.vel.copy(aimPoint).sub(b.pos).normalize().multiplyScalar(90); b.on = true; b.life = 1.6; b.m.visible = true; b.prev = b.pos.clone();
      K.audio.tone(1200, 0.14, { type: 'square', vol: 0.05, slide: 300 }); K.audio.noise(0.12, { vol: 0.08, type: 'highpass', freq: 2400 });
      for (k = 0; k < 6; k++) DW.fx.spawn(b.pos.x, b.pos.y, b.pos.z, b.vel.x * 0.03 + (Math.random() - 0.5), b.vel.y * 0.03 + Math.random(), b.vel.z * 0.03 + (Math.random() - 0.5), 0x7df9ff, 0.25, 0.12, 0, 3);
      if (H.ammo <= 0) H.reload = 1.4;
    }
    function updateBolts(dt, monster) {
      bolts.forEach(function (b) {
        if (!b.on) return;
        b.prev.copy(b.pos); b.vel.y -= 4 * dt; b.pos.addScaledVector(b.vel, dt); b.life -= dt;
        b.m.position.copy(b.pos); b.m.lookAt(tmp.copy(b.pos).add(b.vel));
        if (Math.random() < 0.7) DW.fx.spawn(b.pos.x, b.pos.y, b.pos.z, 0, 0, 0, 0x4fd8ff, 0.18, 0.1, 0, 0);
        var hit = monster && monster.hitSegment(b.prev, b.pos, 0.25);
        if (hit) { b.on = false; b.m.visible = false; if (H.onHit) H.onHit(hit, 9 * H.casterMul(), 'bolt'); return; }
        if (b.pos.y < DW.height(b.pos.x, b.pos.z) || b.life <= 0) { b.on = false; b.m.visible = false; DW.fx.burst(b.pos, 8, 4, 0x7df9ff, 0.3, 0.1, 6); }
      });
    }

    /* ------------------------------------------------ per frame
       io: { input, camYaw, aimPoint, focus, monster, wound (nearest wound in reach or null) } */
    H.update = function (dt, io) {
      var inp = io.input, mv = inp.move(), mouse = inp.mouse;
      H.t += dt; H.st0 += dt; H.iframe = Math.max(0, H.iframe - dt); H.cool = Math.max(0, H.cool - dt); H.knockT = Math.max(0, H.knockT - dt);
      if (H.reload > 0) { H.reload -= dt; if (H.reload <= 0) { H.ammo = H.maxAmmo; K.audio.tone(660, 0.08, { type: 'triangle', vol: 0.05 }); K.audio.tone(990, 0.1, { type: 'triangle', vol: 0.05, delay: 0.08 }); } }
      else if (H.ammo < H.maxAmmo) { H.ammoT += dt; if (H.ammoT > 1.6) { H.ammoT = 0; H.ammo++; } }
      H.stWait -= dt; if (H.stWait <= 0 && !H.sprinting) H.st = Math.min(1, H.st + dt * 0.32);
      H.focus = io.focus && H.state !== 'dead';
      updateBolts(dt, io.monster);
      if (H.riding) { animate(dt, io); return; }   // the Skiprunner drives position while mounted

      var cy = io.camYaw, fx = -Math.sin(cy), fz = -Math.cos(cy), rx = Math.cos(cy), rz = -Math.sin(cy);
      var wx = fx * mv.y + rx * mv.x, wz = fz * mv.y + rz * mv.x, wl = Math.hypot(wx, wz);
      var lmbHit = mouse.hit[0] && !inp.suspended, lmbDown = mouse.down[0] && !inp.suspended, lmbUp = !mouse.down[0];
      var want = 0, faceTo = null;
      H.sprinting = false;

      if (H.state === 'dead') { H.vel.multiplyScalar(Math.exp(-4 * dt)); }
      else if (H.state === 'hurt') { if (H.st0 > 0.45) H.state = 'move'; }
      else if (H.state === 'down') { if (H.st0 > 1.25) { H.state = 'move'; H.iframe = 0.5; } }
      else if (H.state === 'dodge') {
        if (H.st0 > 0.56) { H.state = 'move'; }
        var dsp = H.st0 < 0.42 ? 8.5 : 3; H.vel.x = H.dodgeDir.x * dsp; H.vel.z = H.dodgeDir.z * dsp;
      }
      else if (H.state === 'potion') { want = 1.2; if (H.st0 > 0.9 && !H.drank) { H.drank = true; H.heal(H.maxHp * 0.38); K.audio.success(); for (var q = 0; q < 24; q++) DW.fx.spawn(H.pos.x, H.pos.y + 0.3 + Math.random() * 1.6, H.pos.z, (Math.random() - 0.5) * 2, 1.5, (Math.random() - 0.5) * 2, 0x7dffb2, 0.9, 0.12, -1, 1); } if (H.st0 > 1.3) H.state = 'move'; }
      else if (H.state === 'gather' || H.state === 'carve') { if (H.st0 > (H.state === 'carve' ? 1.1 : 0.7)) H.state = 'move'; }
      else if (H.state === 'charge') {
        H.charge += dt; faceTo = io.camYaw;
        var lv = H.charge > 1.8 ? 3 : H.charge > 1.15 ? 2 : H.charge > 0.55 ? 1 : 0;
        if (lv > H.chargeLv) { H.chargeLv = lv; K.audio.tone([0, 440, 587, 880][lv], 0.22, { type: 'triangle', vol: 0.1 }); DW.fx.burst(tmp.set(H.pos.x, H.pos.y + 1.5, H.pos.z), 10 + lv * 6, 3, lv === 3 ? 0xff8a3a : 0x7df9ff, 0.4, 0.12, 0); }
        H.st = Math.max(0, H.st - dt * 0.12); H.stWait = 0.6;
        if (lmbUp || H.charge > 3.2 || H.st <= 0) { startMove('slam', H.chargeLv); H.move.charged = true; sfxSwing(true); }
      }
      else if (H.state === 'attack') {
        var m = H.move, md = m.mv; m.t += dt;
        if (!m.swung && m.t >= md.swing) { m.swung = true; sfxSwing(m.name === 'slam' || m.name === 'rising'); }
        if (md.lunge && m.t > md.lunge[0] && m.t < md.lunge[1]) { var ls = md.lunge[2]; if (m.toward) { tmp.copy(m.toward).sub(H.pos); tmp.y = 0; var dl = tmp.length(); if (dl < 2.2) ls = 0; tmp.normalize(); H.vel.x = tmp.x * ls; H.vel.z = tmp.z * ls; } else { H.vel.x = Math.sin(H.yaw) * ls; H.vel.z = Math.cos(H.yaw) * ls; } }
        else { H.vel.x *= Math.exp(-10 * dt); H.vel.z *= Math.exp(-10 * dt); }
        if (m.t > md.active[0] && m.t < md.active[1] && io.monster) {
          var pts = H.blade();
          for (var p = 0; p < pts.length - 1; p++) {
            var hit = io.monster.hitSegment(pts[p], pts[p + 1], 0.35, H.hitSet);
            if (hit) { H.hitSet[hit.c.id] = true; var dmg = md.dmg * (m.name === 'slam' ? [1, 1.5, 2.1, 3.0][m.lv] : 1) * H.damageMul(); if (H.onHit) H.onHit(hit, dmg, m.name === 'thrust' ? 'focus' : m.name === 'slam' ? 'charged' + m.lv : 'blade'); break; }
          }
        }
        if (lmbHit && m.t > md.next * 0.4 && H.combo >= 0) H.queued = true;
        if (m.t >= md.dur || (H.queued && m.t >= md.next && H.combo >= 0)) {
          if (H.queued && H.combo >= 0 && H.combo < COMBO.length - 1 && spendSt(0.06)) { H.combo++; startMove(COMBO[H.combo]); }
          else { H.state = 'move'; H.move = null; H.combo = -1; }
        }
        if (inp.hit('Space') && m.t > md.active[1] && spendSt(0.2)) dodge(wl > 0.1 ? tmp2.set(wx / wl, 0, wz / wl) : tmp2.set(-Math.sin(H.yaw), 0, -Math.cos(H.yaw)));
      }
      if (H.state === 'move') {
        var sprint = inp.down('ShiftLeft') || inp.down('ShiftRight') || inp.padDown(10);
        var drawnSlow = H.drawn && H.weapon === 'cleaver';
        if (sprint && wl > 0.1 && H.st > 0.02 && !H.focus) { H.sprinting = true; H.st = Math.max(0, H.st - dt * 0.16); H.stWait = 0.5; if (H.drawn && H.weapon === 'cleaver') { H.sheatheT += dt * 3; } }
        want = H.focus ? (H.weapon === 'caster' ? 2.6 : 2.2) : H.sprinting ? 8.6 : drawnSlow ? 3.0 : 5.4;
        if (H.wading) want *= 0.55;
        if (wl > 0.1) faceTo = Math.atan2(wx, wz);
        if (H.focus) faceTo = io.lockYaw != null ? io.lockYaw : io.camYaw + PI;
        // weapons
        if (H.weapon === 'cleaver') {
          if (lmbHit) {
            if (H.focus && io.wound && spendSt(0.1)) { startMove('thrust'); H.move.toward = io.wound.pos.clone(); H.yaw = Math.atan2(io.wound.pos.x - H.pos.x, io.wound.pos.z - H.pos.z); K.audio.tone(980, 0.2, { type: 'triangle', vol: 0.08, slide: 1600 }); }
            else { H.holdT = 0; H.pendingAtk = true; }
          }
          if (H.pendingAtk) {
            H.holdT += dt;
            if (!lmbDown) { H.pendingAtk = false; H.combo = 0; startMove(COMBO[0]); if (H.focus && io.lockYaw != null) H.yaw = io.lockYaw; }
            else if (H.holdT > 0.22) { H.pendingAtk = false; H.state = 'charge'; H.charge = 0; H.chargeLv = 0; H.drawn = true; H.combo = -1; }
          }
        } else if (lmbDown && H.cool <= 0) { fire(io.aimPoint); }
        if (inp.hit('Space') && spendSt(0.22)) dodge(wl > 0.1 ? tmp2.set(wx / wl, 0, wz / wl) : tmp2.set(-Math.sin(H.yaw), 0, -Math.cos(H.yaw)));
        else if (inp.hit('KeyR')) { if (H.potions > 0 && H.hp < H.maxHp) { H.potions--; H.state = 'potion'; H.st0 = 0; H.drank = false; K.audio.tone(520, 0.3, { type: 'sine', vol: 0.05, slide: 380 }); } else if (H.onNote) H.onNote(H.potions > 0 ? 'Already at full health' : 'No potions. Gather glowing Glowmoss with E'); }
        else if (inp.hit('KeyQ')) H.equip(H.weapon === 'cleaver' ? 'caster' : 'cleaver');
        // movement
        var acc = H.grounded ? 14 : 3;
        tmp.set(wl > 0.1 ? wx / Math.max(1, wl) * want : 0, 0, wl > 0.1 ? wz / Math.max(1, wl) * want : 0);
        if (H.knockT <= 0) { H.vel.x += (tmp.x - H.vel.x) * Math.min(1, acc * dt); H.vel.z += (tmp.z - H.vel.z) * Math.min(1, acc * dt); }
        if (H.drawn && H.weapon === 'cleaver' && !H.focus) { H.sheatheT += dt; if (H.sheatheT > 6) { H.drawn = false; K.audio.noise(0.15, { vol: 0.05, type: 'highpass', freq: 2500 }); } }
      }
      if (H.state === 'potion' || H.state === 'gather' || H.state === 'carve' || H.state === 'charge') {
        var slow = H.state === 'potion' ? 1.2 : 0;
        tmp.set(wl > 0.1 ? wx / Math.max(1, wl) * slow : 0, 0, wl > 0.1 ? wz / Math.max(1, wl) * slow : 0);
        H.vel.x += (tmp.x - H.vel.x) * Math.min(1, 10 * dt); H.vel.z += (tmp.z - H.vel.z) * Math.min(1, 10 * dt);
      }
      if (faceTo != null) H.yaw = K.dampAngle(H.yaw, faceTo, H.state === 'charge' ? 6 : 12, dt);

      // integrate: slopes the hunter can't climb push back, water slows, gravity
      var nx = H.pos.x + H.vel.x * dt, nz = H.pos.z + H.vel.z * dt;
      var gNow = DW.ground(H.pos.x, H.pos.z), gNext = DW.ground(nx, nz), rise = gNext - gNow, run = Math.hypot(nx - H.pos.x, nz - H.pos.z);
      if (H.grounded && run > 1e-4 && rise / run > 1.15) { nx = H.pos.x; nz = H.pos.z; H.vel.x *= 0.2; H.vel.z *= 0.2; }
      if (!DW.inBounds(nx, nz)) { nx = H.pos.x; nz = H.pos.z; }
      H.pos.x = nx; H.pos.z = nz;
      DW.collide(H.pos, 0.4);
      var g = DW.ground(H.pos.x, H.pos.z);
      H.wading = DW.height(H.pos.x, H.pos.z) < DW.WATER - 0.3;
      if (H.grounded) { if (g < H.pos.y - 0.6 && H.state !== 'dodge') { H.grounded = false; H.vy = 0; } else H.pos.y = g; }
      if (!H.grounded) { H.vy -= 22 * dt; H.pos.y += H.vy * dt; if (H.pos.y <= g) { var fall = -H.vy; H.pos.y = g; H.grounded = true; H.vy = 0; if (fall > 16 && H.state !== 'dead') { H.hurt((fall - 16) * 4, tmp.copy(H.pos).add(H.vel), 1); } else if (fall > 5) K.audio.step(); } }
      if (H.wading && Math.random() < Math.hypot(H.vel.x, H.vel.z) * dt * 3) { DW.dust.spawn(H.pos.x, DW.WATER + 0.1, H.pos.z, (Math.random() - 0.5) * 2, 2.5, (Math.random() - 0.5) * 2, 0xd8eef0, 0.6, 0.25, 9, 1); }
      animate(dt, io);
      updateTrail(dt);
    };
    function dodge(dir) {
      H.state = 'dodge'; H.st0 = 0; H.dodgeDir = dir.clone(); H.iframe = 0.36; H.move = null; H.combo = -1; H.pendingAtk = false; H.charge = 0;
      H.yaw = Math.atan2(dir.x, dir.z); K.audio.noise(0.3, { vol: 0.08, freq: 600, slide: 200 });
      for (var q = 0; q < 10; q++) DW.dust.spawn(H.pos.x, H.pos.y + 0.2, H.pos.z, (Math.random() - 0.5) * 3, Math.random() * 1.5, (Math.random() - 0.5) * 3, 0xa08a6a, 0.9, 0.6, 0, 1.5);
    }

    /* ------------------------------------------------ animation */
    var cur = { wrx: 0.3, wry: 0, wroll: 0 };
    function animate(dt, io) {
      var sp = Math.hypot(H.vel.x, H.vel.z), R2 = R;
      R2.root.position.copy(H.pos); R2.root.rotation.y = H.yaw;
      H.phase += dt * (sp > 0.2 ? 2.4 + sp * 1.05 : 0);
      var amp = Math.min(1, sp / 5) * (H.sprinting ? 1.25 : 0.85), s = Math.sin(H.phase), c = Math.cos(H.phase);
      var ride = H.riding, st = H.state;
      // body
      var bodyY = 0.95 + Math.abs(c) * 0.05 * amp - (st === 'charge' ? 0.08 : 0), bodyRx = (H.sprinting ? 0.22 : 0.06 * amp), bodyRz = 0;
      if (st === 'dodge') { var k = Math.min(1, H.st0 / 0.5); bodyRx = ease(k) * PI * 2; bodyY = 0.95 - Math.sin(k * PI) * 0.45; }
      if (st === 'down') { var kd = Math.min(1, H.st0 / 0.25), up = H.st0 > 0.85 ? Math.min(1, (H.st0 - 0.85) / 0.4) : 0; bodyRx = -1.45 * kd * (1 - up); bodyY = 0.95 - 0.7 * kd * (1 - up); }
      if (st === 'dead') { bodyRx = -1.5 * Math.min(1, H.st0 / 0.4); bodyY = 0.95 - 0.72 * Math.min(1, H.st0 / 0.4); }
      if (st === 'hurt') bodyRx = -0.35 * Math.sin(Math.min(1, H.st0 / 0.45) * PI);
      if (st === 'gather' || st === 'carve') { bodyRx = 0.7 * Math.sin(Math.min(1, H.st0 / 0.7) * PI); bodyY = 0.95 - 0.3 * Math.sin(Math.min(1, H.st0 / 0.7) * PI); }
      if (st === 'attack' && H.move && H.weapon === 'cleaver') { var hk = H.move.t - H.move.mv.swing; if (hk > -0.12 && hk < 0.3) { var hs = Math.sin(Math.min(1, (hk + 0.12) / 0.42) * PI); bodyY -= 0.06 * hs; bodyRx += 0.12 * hs; } }
      if (ride) { bodyY = 0.95; bodyRx = 0.12; }
      R2.body.position.y = K.damp(R2.body.position.y, bodyY, st === 'dodge' ? 40 : 14, dt);
      R2.body.rotation.x = st === 'dodge' ? bodyRx : K.damp(R2.body.rotation.x, bodyRx, 12, dt);
      R2.body.rotation.z = bodyRz;
      // legs
      var lL = -s * 0.85 * amp, lR = s * 0.85 * amp, kL = Math.max(0, -c) * 1.1 * amp + 0.05, kR = Math.max(0, c) * 1.1 * amp + 0.05;
      if (st === 'charge') { lL = -0.35; lR = 0.45; kL = 0.5; kR = 0.25; }
      if (st === 'attack' && H.move && H.move.t > H.move.mv.swing) { lL = -0.55; lR = 0.4; kL = 0.6; kR = 0.2; }
      if (st === 'dodge') { lL = lR = -1.4; kL = kR = 2.0; }
      if (st === 'down' || st === 'dead') { lL = -0.3; lR = 0.1; kL = 0.5; kR = 0.2; }
      if (ride) { lL = lR = -1.25; kL = kR = 1.55; }
      R2.legL.hp.rotation.x = K.damp(R2.legL.hp.rotation.x, lL, 20, dt); R2.legR.hp.rotation.x = K.damp(R2.legR.hp.rotation.x, lR, 20, dt);
      R2.legL.kn.rotation.x = K.damp(R2.legL.kn.rotation.x, kL, 20, dt); R2.legR.kn.rotation.x = K.damp(R2.legR.kn.rotation.x, kR, 20, dt);
      R2.legL.hp.rotation.z = ride ? 0.55 : 0; R2.legR.hp.rotation.z = ride ? -0.55 : 0;
      // weapon pivot pose
      var inHands = H.weapon === 'caster' ? true : H.drawn;
      var tx = 0.3, ty = 0, troll = 0, lam = 16;
      if (H.weapon === 'cleaver' && H.drawn) {
        tx = -0.35; ty = -0.25; troll = 0;   // carried over the shoulder
        if (st === 'attack' && H.move) { var kf = keyAt(H.move.mv, H.move.t); tx = kf[1]; ty = kf[2]; troll = kf[3]; lam = 60; }
        if (st === 'charge') { tx = -0.95 - Math.sin(H.t * 30) * 0.02 * H.chargeLv; ty = 0.1; lam = 10; }
        if (H.focus && st === 'move') { tx = 0.9; ty = 0; troll = 1.57; }
      } else if (H.weapon === 'caster') {
        tx = H.focus ? 1.57 - (io.camPitch || 0) : 1.1; ty = H.focus ? 0 : -0.25; troll = 0;
      }
      if (H.weapon === 'cleaver' && st === 'attack' && H.move) { cur.wrx = tx; cur.wry = ty; cur.wroll = troll; }
      else { cur.wrx = K.damp(cur.wrx, tx, lam, dt); cur.wry = K.damp(cur.wry, ty, lam, dt); cur.wroll = K.damp(cur.wroll, troll, lam, dt); }
      R2.wp.rotation.set(cur.wrx, cur.wry, 0); R2.roll.rotation.y = cur.wroll;
      // parent the weapons
      var wantA = H.weapon === 'cleaver' && inHands ? R2.roll : R2.backA, wantB = H.weapon === 'caster' ? R2.roll : R2.backB;
      if (R2.cleaver.parent !== wantA) { wantA.add(R2.cleaver); R2.cleaver.position.set(0, wantA === R2.roll ? 0.42 : 0, 0); R2.cleaver.rotation.set(0, 0, 0); }
      if (R2.caster.parent !== wantB) { wantB.add(R2.caster); R2.caster.position.set(0, wantB === R2.roll ? 0.3 : 0, 0); R2.caster.rotation.set(0, 0, 0); }
      // arms: follow the weapon when it is in hand, swing when walking otherwise
      var aR, aL;
      if (inHands && !ride && st !== 'down' && st !== 'dead' && st !== 'dodge' && st !== 'potion') {
        aR = [cur.wrx + PI - 0.12, cur.wry - 0.12, 0]; aL = [cur.wrx + PI - 0.02, cur.wry + 0.2, 0];
        R2.armR.el.rotation.x = -0.35; R2.armL.el.rotation.x = -0.55;
      } else {
        aR = [-s * 0.65 * amp, 0, -0.1]; aL = [s * 0.65 * amp, 0, 0.1];
        if (ride) { aR = [-0.9, 0, -0.15]; aL = [-0.9, 0, 0.15]; }
        if (st === 'potion') { aR = [-2.3, 0.3, 0]; }
        if (st === 'down' || st === 'dead') { aR = [-2.6, 0, -0.5]; aL = [-2.6, 0, 0.5]; }
        R2.armR.el.rotation.x = K.damp(R2.armR.el.rotation.x, ride ? -0.8 : st === 'potion' ? -1.8 : -0.25, 12, dt); R2.armL.el.rotation.x = K.damp(R2.armL.el.rotation.x, ride ? -0.8 : -0.25, 12, dt);
      }
      var la = inHands ? 40 : 12;
      R2.armR.sh.rotation.set(K.damp(R2.armR.sh.rotation.x, aR[0], la, dt), K.damp(R2.armR.sh.rotation.y, aR[1], la, dt), K.damp(R2.armR.sh.rotation.z, aR[2], la, dt));
      R2.armL.sh.rotation.set(K.damp(R2.armL.sh.rotation.x, aL[0], la, dt), K.damp(R2.armL.sh.rotation.y, aL[1], la, dt), K.damp(R2.armL.sh.rotation.z, aL[2], la, dt));
      // chest twist + head look
      var twist = inHands && H.weapon === 'cleaver' ? -cur.wry * 0.35 : -s * 0.08 * amp;
      R2.chest.rotation.y = K.damp(R2.chest.rotation.y, twist, 20, dt);
      R2.chest.rotation.x = K.damp(R2.chest.rotation.x, st === 'attack' && H.move ? Math.max(-0.1, Math.min(0.3, (cur.wrx - 1) * 0.12)) : 0, 14, dt);
      R2.cape.rotation.x = K.damp(R2.cape.rotation.x, 0.12 + Math.min(0.9, sp * 0.085) + Math.sin(H.t * 3) * 0.03, 6, dt);
      // weight: idle breathing, hips counter-rotate the shoulders, a dip on heavy swings, head steadies against the bob
      var idle = sp < 0.3 && st === 'move' && !ride ? 1 : 0, br = Math.sin(H.t * 1.7);
      R2.body.rotation.y = K.damp(R2.body.rotation.y, ride ? 0 : -twist * 0.6 + (st === 'attack' && H.move ? -cur.wry * 0.18 : 0), 10, dt);
      R2.body.rotation.z = K.damp(R2.body.rotation.z, ride || st === 'dodge' ? 0 : -c * 0.045 * amp, 10, dt);
      R2.chest.position.y = 0.08 + idle * br * 0.004; R2.chest.scale.set(1 + idle * br * 0.008, 1, 1 + idle * br * 0.012);
      R2.head.rotation.x = K.damp(R2.head.rotation.x, -R2.body.rotation.x * 0.45 - R2.chest.rotation.x * 0.5 + idle * Math.sin(H.t * 0.6) * 0.05, 8, dt);
      R2.head.rotation.y = K.damp(R2.head.rotation.y, idle * Math.sin(H.t * 0.37) * 0.3 - R2.chest.rotation.y * 0.5, 4, dt);
      // tabard flaps swing clear of the thighs; cloak ripples (cheap per-vertex wave on ~80 vertices)
      var thF = Math.min(R2.legL.hp.rotation.x, R2.legR.hp.rotation.x, 0), thB = Math.max(R2.legL.hp.rotation.x, R2.legR.hp.rotation.x, 0);
      R2.tabF.rotation.x = K.damp(R2.tabF.rotation.x, thF * 0.85 - Math.min(0.5, sp * 0.04) * (H.grounded ? 1 : 2), 14, dt);
      R2.tabB.rotation.x = K.damp(R2.tabB.rotation.x, -thB * 0.85 - Math.min(0.6, sp * 0.06), 14, dt);
      var cg = R2.cape.geometry, cp = cg.attributes.position.array, cb = R2.cape.userData.base, wav = 0.012 + Math.min(0.04, sp * 0.005);
      for (var vi = 0; vi < cp.length; vi += 3) { var depth = -cb[vi + 1] / 0.66; cp[vi + 2] = cb[vi + 2] + Math.sin(H.t * (3.2 + sp * 0.4) + cb[vi] * 9 - depth * 5) * wav * depth * depth; }
      cg.attributes.position.needsUpdate = true; cg.computeVertexNormals();
      // glowing edge brightens with charge
      R2.M.glow.emissiveIntensity = 2.4 + H.chargeLv * (st === 'charge' ? 1.6 : 0) + (H.focus ? 1.5 : 0);
    }
    return H;
  };

  /* ---------------------------------------------------------------- Skiprunner (mount) */
  DW.Bird = function (scene, hunter) {
    var Mt = { feather: mat(0xe9dcc2, { r: 0.9 }), back: mat(0x2b8a8e, { r: 0.75 }), beak: mat(0xf0a040, { r: 0.4 }), leg: mat(0xe0b050, { r: 0.5 }), dark: mat(0x1a1a1e, { r: 0.4 }),
      crest: mat(0xff5a7a, { e: 0xff7a3a, ei: 0.8, r: 0.6 }), saddle: mat(0x4a2e20, { r: 0.6 }), blanket: mat(0x1f4a52, { r: 0.9 }), eye: mat(0x000000, { e: 0xfff0a0, ei: 2 }) };
    var root = new THREE.Group(); scene.add(root);
    var body = new THREE.Group(); body.position.y = 1.5; root.add(body);
    mesh(new THREE.SphereGeometry(0.62, 16, 12).scale(0.85, 0.8, 1.35), Mt.feather, 0, 0, 0, body);
    mesh(new THREE.SphereGeometry(0.6, 16, 10, 0, PI * 2, 0, PI * 0.45).scale(0.86, 0.75, 1.36), Mt.back, 0, 0.06, -0.02, body);
    mesh(new THREE.BoxGeometry(0.5, 0.12, 0.62), Mt.saddle, 0, 0.5, 0.02, body);
    mesh(new THREE.BoxGeometry(0.66, 0.04, 0.5), Mt.blanket, 0, 0.45, 0.02, body);
    var neck = [], prev = body, npos = [[0, 0.25, 0.7], [0, 0.32, 0.12], [0, 0.32, 0.1]];
    npos.forEach(function (p, i) { var g = new THREE.Group(); g.position.set(p[0], p[1], p[2]); prev.add(g); mesh(new THREE.SphereGeometry(0.2 - i * 0.03, 10, 8).scale(1, 1.4, 1), i ? Mt.feather : Mt.back, 0, 0.12, 0.02, g); neck.push(g); prev = g; });
    var headG = new THREE.Group(); headG.position.set(0, 0.36, 0.06); prev.add(headG);
    mesh(new THREE.SphereGeometry(0.2, 12, 10).scale(0.9, 0.95, 1.2), Mt.feather, 0, 0, 0, headG);
    mesh(new THREE.ConeGeometry(0.09, 0.42, 8).rotateX(PI / 2), Mt.beak, 0, -0.04, 0.38, headG);
    [-1, 1].forEach(function (s) { mesh(new THREE.SphereGeometry(0.035, 6, 6), Mt.eye, s * 0.14, 0.05, 0.12, headG); });
    for (var c = 0; c < 4; c++) { var f = mesh(new THREE.ConeGeometry(0.035, 0.55 - c * 0.08, 5), Mt.crest, 0, 0.18, -0.05 - c * 0.04, headG); f.rotation.x = -0.9 - c * 0.18; f.position.y += 0.2; }
    var tail = new THREE.Group(); tail.position.set(0, 0.15, -0.8); body.add(tail);
    for (c = 0; c < 5; c++) { var tf = mesh(new THREE.ConeGeometry(0.1, 1.1, 5).scale(1, 1, 0.3), c % 2 ? Mt.back : Mt.crest, (c - 2) * 0.09, 0, 0, tail); tf.rotation.set(-2.0, 0, (c - 2) * 0.3); tf.position.z -= 0.35; tf.position.y += 0.2; }
    var wings = [-1, 1].map(function (s) { var w = new THREE.Group(); w.position.set(s * 0.5, 0.15, 0.05); body.add(w); var wm = mesh(new THREE.SphereGeometry(0.5, 10, 8).scale(0.25, 0.4, 1.1), Mt.back, s * 0.08, -0.12, -0.15, w); wm.rotation.x = 0.2; mesh(new THREE.SphereGeometry(0.42, 10, 8).scale(0.12, 0.3, 0.95), Mt.crest, s * 0.1, -0.22, -0.3, w); return w; });
    var legs = [-1, 1].map(function (s) {
      var th = new THREE.Group(); th.position.set(s * 0.28, -0.2, 0.08); body.add(th);
      mesh(new THREE.SphereGeometry(0.22, 10, 8).scale(1, 1.6, 1.1), Mt.feather, 0, -0.18, 0, th);
      var kn = new THREE.Group(); kn.position.y = -0.55; th.add(kn);
      limb(0.72, 0.05, 0.065, Mt.leg, kn);
      var ft = new THREE.Group(); ft.position.y = -0.72; kn.add(ft);
      [-0.35, 0, 0.35].forEach(function (a) { var t2 = mesh(new THREE.ConeGeometry(0.04, 0.28, 5).rotateX(PI / 2), Mt.leg, 0, 0, 0.12, ft); t2.rotation.y = a; mesh(new THREE.ConeGeometry(0.02, 0.08, 4).rotateX(PI / 2), Mt.dark, Math.sin(a) * 0.26, 0, Math.cos(a) * 0.26 + 0.02, ft); });
      return { th: th, kn: kn, ft: ft };
    });

    var B = { root: root, pos: new V3(DW.CAMP.x + 6, 0, DW.CAMP.z - 4), yaw: 2.2, vel: new V3(), vy: 0, grounded: true, state: 'idle', phase: 0, glide: 0, leap: 0, seat: new V3(), mountT: 0, idleT: 0, peck: 0, fleeT: 0, home: new V3() };
    B.pos.y = DW.ground(B.pos.x, B.pos.z);
    var tmp = new V3();
    B.whistle = function () {
      K.audio.tone(1900, 0.16, { type: 'sine', vol: 0.09, slide: 2700 }); K.audio.tone(2600, 0.22, { type: 'sine', vol: 0.09, slide: 1700, delay: 0.2 });
      var d = Math.hypot(B.pos.x - hunter.pos.x, B.pos.z - hunter.pos.z);
      if (d > 140) { var a = hunter.yaw + PI; B.pos.set(hunter.pos.x + Math.sin(a) * 45, 0, hunter.pos.z + Math.cos(a) * 45); B.pos.y = DW.ground(B.pos.x, B.pos.z) + 6; B.grounded = false; }
      B.state = 'come';
      setTimeout(function () { K.audio.tone(1400, 0.1, { type: 'triangle', vol: 0.05, slide: 1900 }); K.audio.tone(1700, 0.12, { type: 'triangle', vol: 0.05, slide: 1200, delay: 0.12 }); }, 700);
    };
    B.near = function () { return !hunter.riding && Math.hypot(B.pos.x - hunter.pos.x, B.pos.z - hunter.pos.z) < 3.6; };
    B.mount = function () { hunter.riding = true; hunter.state = 'move'; hunter.drawn = false; B.state = 'ride'; B.mountT = 0; B.yaw = Math.atan2(hunter.pos.x - B.pos.x, hunter.pos.z - B.pos.z) + PI; K.audio.tone(1500, 0.12, { type: 'triangle', vol: 0.06, slide: 2000 }); };
    hunter.dismount = function (thrown) {
      if (!hunter.riding) return; hunter.riding = false; B.state = thrown ? 'flee' : 'idle'; B.fleeT = 3;
      var a = B.yaw + PI / 2; hunter.pos.set(B.pos.x + Math.sin(a) * 1.3, B.pos.y, B.pos.z + Math.cos(a) * 1.3); hunter.pos.y = DW.ground(hunter.pos.x, hunter.pos.z) + (thrown ? 1.5 : 0);
      hunter.grounded = !thrown; hunter.vy = thrown ? 3 : 0; hunter.yaw = B.yaw; B.leap = 0; B.glide = 0;
    };
    B.onLeapHit = null;
    B.update = function (dt, io) {
      var inp = io.input, sp;
      if (B.state === 'ride') {
        var mv = inp.move(), cy = io.camYaw, fx = -Math.sin(cy), fz = -Math.cos(cy), rx = Math.cos(cy), rz = -Math.sin(cy);
        var wx = fx * mv.y + rx * mv.x, wz = fz * mv.y + rz * mv.x, wl = Math.hypot(wx, wz);
        var sprint = (inp.down('ShiftLeft') || inp.down('ShiftRight')) && hunter.st > 0.02 && wl > 0.1;
        if (sprint) { hunter.st = Math.max(0, hunter.st - dt * 0.1); hunter.stWait = 0.4; }
        var want = wl > 0.1 ? (sprint ? 25 : 17) : 0;
        if (wl > 0.1 && B.grounded) B.yaw = K.dampAngle(B.yaw, Math.atan2(wx, wz), 3.4, dt);
        if (!B.grounded && wl > 0.1) B.yaw = K.dampAngle(B.yaw, Math.atan2(wx, wz), 1.2, dt);
        var cs = Math.hypot(B.vel.x, B.vel.z), ns = B.grounded ? cs + (want - cs) * Math.min(1, (want > cs ? 2.2 : 4) * dt) : Math.max(cs, B.glide > 0 ? 14 : cs);
        if (B.leap > 0) ns = Math.max(ns, 20);
        B.vel.x = Math.sin(B.yaw) * ns; B.vel.z = Math.cos(B.yaw) * ns;
        if (inp.hit('Space') && B.grounded) { B.vy = 9.5; B.grounded = false; K.audio.noise(0.25, { vol: 0.07, freq: 800, slide: 300 }); }
        if (inp.mouse.hit[0] && !inp.suspended && B.leap <= 0) {
          if (B.grounded) { B.vy = 10.5; B.grounded = false; B.leap = 1; B.leapDmg = 42; }
          else { B.vy = -16; B.leap = 1; B.leapDmg = B.glide > 0 ? 62 : 50; B.glide = 0; }
          K.audio.tone(1600, 0.2, { type: 'sawtooth', vol: 0.06, slide: 900 }); K.audio.noise(0.4, { vol: 0.1, type: 'bandpass', freq: 600, slide: 1800 });
        }
        hunter.st0 = 0;
      } else {
        // free roam: come when whistled, keep away from the monster, wander and peck otherwise
        var dh = Math.hypot(hunter.pos.x - B.pos.x, hunter.pos.z - B.pos.z), mp = io.monster && io.monster.alive ? io.monster.pos : null, dm = mp ? Math.hypot(mp.x - B.pos.x, mp.z - B.pos.z) : 999;
        var tx = 0, tz = 0, want2 = 0;
        if (B.state === 'flee' || (dm < 22 && B.state !== 'come')) { B.fleeT -= dt; if (mp) { tx = B.pos.x - mp.x; tz = B.pos.z - mp.z; want2 = 14; } if (B.fleeT <= 0 && dm > 30) B.state = 'idle'; }
        else if (B.state === 'come') { tx = hunter.pos.x - B.pos.x; tz = hunter.pos.z - B.pos.z; want2 = dh > 12 ? 18 : dh > 3 ? 6 : 0; if (dh < 3) B.state = 'idle'; }
        else { B.idleT -= dt; if (B.idleT < 0) { B.idleT = 4 + Math.random() * 6; B.home.set(B.pos.x + (Math.random() - 0.5) * 14, 0, B.pos.z + (Math.random() - 0.5) * 14); if (Math.random() < 0.5) B.peck = 1.6; } if (B.peck <= 0) { tx = B.home.x - B.pos.x; tz = B.home.z - B.pos.z; want2 = Math.hypot(tx, tz) > 1 ? 2 : 0; } }
        var tl = Math.hypot(tx, tz); if (tl > 0.1 && want2 > 0) B.yaw = K.dampAngle(B.yaw, Math.atan2(tx, tz), 5, dt);
        var cs2 = Math.hypot(B.vel.x, B.vel.z), ns2 = cs2 + (want2 - cs2) * Math.min(1, 3 * dt);
        B.vel.x = Math.sin(B.yaw) * ns2; B.vel.z = Math.cos(B.yaw) * ns2;
        B.peck = Math.max(0, B.peck - dt);
      }
      // integrate (birds climb steep ground)
      var nx = B.pos.x + B.vel.x * dt, nz = B.pos.z + B.vel.z * dt, g0 = DW.ground(B.pos.x, B.pos.z), g1 = DW.ground(nx, nz), run = Math.hypot(nx - B.pos.x, nz - B.pos.z);
      if (B.grounded && run > 1e-4 && (g1 - g0) / run > 2.4) { nx = B.pos.x; nz = B.pos.z; B.vel.multiplyScalar(0.3); }
      if (!DW.inBounds(nx, nz)) { nx = B.pos.x; nz = B.pos.z; }
      B.pos.x = nx; B.pos.z = nz; DW.collide(B.pos, 0.6);
      var g = DW.ground(B.pos.x, B.pos.z);
      if (B.grounded) { if (g < B.pos.y - 1.2) { B.grounded = false; B.vy = 0; } else B.pos.y = K.damp(B.pos.y, g, 30, dt); }
      if (!B.grounded) {
        B.vy -= 24 * dt;
        if (B.state === 'ride' && B.vy < -3 && B.pos.y - g > 2.6 && B.leap <= 0) { B.glide = 1; B.vy = Math.max(B.vy, -3.2); }
        B.pos.y += B.vy * dt;
        if (B.pos.y <= g) {
          B.pos.y = g; B.grounded = true; var impact = -B.vy; B.vy = 0; B.glide = 0;
          if (B.leap > 0) { B.leap = 0; if (B.onLeapHit) B.onLeapHit(B.pos, B.leapDmg); DW.dust.burst(tmp.set(B.pos.x, B.pos.y + 0.3, B.pos.z), 26, 7, 0x9a8060, 0.9, 0.9, 2, 0.3); io.shake(0.4); K.audio.thud(1); }
          else if (impact > 6) { K.audio.thud(0.5); DW.dust.burst(tmp.set(B.pos.x, B.pos.y + 0.2, B.pos.z), 10, 4, 0x9a8060, 0.8, 0.7, 2, 0.3); }
        }
      }
      // animate
      sp = Math.hypot(B.vel.x, B.vel.z);
      B.phase += dt * (sp > 0.3 ? 3 + sp * 0.55 : 0);
      var amp = Math.min(1, sp / 8), s = Math.sin(B.phase), c2 = Math.cos(B.phase), air = !B.grounded;
      root.position.copy(B.pos); root.rotation.y = B.yaw;
      body.position.y = 1.5 + Math.abs(c2) * 0.12 * amp; body.rotation.x = K.damp(body.rotation.x, air ? (B.leap > 0 && B.vy < 0 ? 0.5 : -0.1) : 0.12 * amp + (B.peck > 0 ? 0.3 : 0), 8, dt);
      legs.forEach(function (L, i) {
        var ph = i ? PI : 0, ls = Math.sin(B.phase + ph), lc = Math.cos(B.phase + ph);
        var th = air ? 0.9 : -0.35 + ls * 0.95 * amp, kn = air ? -1.6 : 0.85 + Math.max(0, lc) * 1.0 * amp;
        L.th.rotation.x = K.damp(L.th.rotation.x, th, 18, dt); L.kn.rotation.x = K.damp(L.kn.rotation.x, kn, 18, dt); L.ft.rotation.x = -(L.th.rotation.x + L.kn.rotation.x);
      });
      var wingOpen = B.glide > 0 || B.leap > 0 ? 1.35 : air ? 0.7 : 0.08 + Math.abs(s) * 0.05 * amp;
      wings.forEach(function (w, i) { var sg = i ? 1 : -1; w.rotation.z = K.damp(w.rotation.z, -sg * wingOpen + (B.glide > 0 ? Math.sin(io.t * 2) * 0.05 : 0), 10, dt); });
      var peck = B.peck > 0 ? Math.max(0, Math.sin(B.peck * 9)) : 0;
      neck[0].rotation.x = K.damp(neck[0].rotation.x, 0.25 * amp + peck * 1.2, 10, dt); neck[1].rotation.x = -0.1 * amp + Math.sin(B.phase * 2) * 0.05 * amp + peck * 0.6; headG.rotation.x = -0.15 * amp - peck * 0.3;
      tail.rotation.x = K.damp(tail.rotation.x, air ? 0.4 : -0.1 + Math.sin(io.t * 2) * 0.05, 8, dt);
      if (sp > 6 && B.grounded && Math.random() < dt * sp * 0.6) DW.dust.spawn(B.pos.x, B.pos.y + 0.1, B.pos.z, (Math.random() - 0.5) * 2, 0.8, (Math.random() - 0.5) * 2, 0x9a8060, 0.8, 0.5, 0, 1);
      if (B.grounded && sp > 1 && Math.floor(B.phase / PI) !== B.lastStep) { B.lastStep = Math.floor(B.phase / PI); K.audio.step(true); }
      // rider
      if (B.state === 'ride') {
        root.updateMatrixWorld(true); B.seat.set(0, 0.48, 0.0).applyMatrix4(body.matrixWorld);
        hunter.pos.set(B.seat.x, B.seat.y - 0.95, B.seat.z); hunter.yaw = B.yaw; hunter.vel.copy(B.vel); hunter.grounded = true;
        hunter.R.root.position.copy(hunter.pos); hunter.R.root.rotation.y = B.yaw;
      }
    };
    return B;
  };
  DW.MOVES = MOVES;
})();
