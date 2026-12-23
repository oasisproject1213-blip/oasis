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

   STABLE READ API (used by main.js, tame.js and the ecosystem; keep these names):
     hunter.pos (Vector3, feet), hunter.vel, hunter.yaw, hunter.state ('move' 'attack' 'charge' 'dodge' 'hurt' 'down'
     'potion' 'gather' 'carve' 'dead'), hunter.riding (true while on the Skiprunner), hunter.weapon ('cleaver' |
     'caster'), hunter.drawn, hunter.focus, hunter.hp / maxHp, hunter.st (stamina 0..1), hunter.grounded.
     DAMAGE PATH: every blade swing and Arc Caster bolt finds its target with hunter.hitTest(target, a, b, radius, skipSet)
     (target = io.monster, main.js's combined Vharkhal + ecosystem hitSegment) and reports it through
     hunter.onHit(hit, dmg, kind) (set by main.js: hit.mon = the ecosystem animal, else the Vharkhal; kind = 'blade' |
     'focus' | 'charged0..3' | 'bolt' | 'leap'). Calling hunter.onHit(hit, dmg, kind) yourself deals damage the same way.
     TAMED ANIMALS (a.tamed === true) are friendly: hunter.friendly(a) is true and hitTest() never returns them, so
     neither weapon hurts them. hunter.hurt(dmg, fromPos, power) damages the hunter.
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
    /* player fill (round 8): the hunter and the Skiprunner get a soft sky-tinted light from the camera side, the way game
       characters are lit, so they never turn into a black cut-out when you look into the sun. Only materials made while
       FILL.on is set get it (the Vharkhal and the wild animals keep their look). FILL.value is set each frame from the sky light. */
    var FILL = { value: new THREE.Color(0, 0, 0), on: false };
    function patch(m, o) {
      var fl = FILL.on;
      // bump and albedo strengths are scaled down here so callers can think in 0..2 / 0..1 ranges
      var t = tex(o.kind), S = f3(o.sc || 4), BU = f3((o.bump == null ? 1 : o.bump) * 0.22), VA = f3((o.vary == null ? 0.5 : o.vary) * 0.45), RV = f3(o.rough == null ? 0.4 : o.rough), TN = f3(t.image.width * 0.6);
      /* optional coarse second layer (o.sc2, strength o.k2): the same pattern at a larger size, so big bodies keep
         readable surface relief at gameplay distance after the fine layer has faded out (each layer is anti-aliased
         by its own screen-space derivative, so neither shimmers nor bands at grazing angles) */
      var S2 = o.sc2 ? f3(o.sc2) : null, K2 = f3(o.k2 == null ? 0.7 : o.k2);
      var C2 = S2 ? '\nvec3 ckS2 = ckTri(vCkP*' + S2 + ', normalize(vCkN)); float ckF1 = 1.0 - smoothstep(0.3, 1.3, length(fwidth(vCkP*' + S + '))*' + TN + '); float ckF2 = (1.0 - smoothstep(0.3, 1.3, length(fwidth(vCkP*' + S2 + '))*' + TN + '))*' + K2 + ';' +
        ' ckS.g = mix(ckS.g, ckS2.g, 0.5*' + K2 + '); ckS.b = mix(ckS.b, ckS2.b, 0.5); diffuseColor.rgb *= mix(1.0, ckS2.g*2.0, ' + VA + ');' : '';
      var HH = S2 ? '(ckS.r*ckF1 + ckS2.r*ckF2)' : 'ckS.r', AAX = S2 ? '1.0' : '(1.0 - smoothstep(0.3, 1.3, length(fwidth(vCkP*' + S + '))*' + TN + '))';
      m.extensions = { derivatives: true };
      m.onBeforeCompile = function (sh) {
        sh.uniforms.ckTex = { value: t }; if (fl) sh.uniforms.ckFill = FILL; if (o.uniforms) Object.keys(o.uniforms).forEach(function (k) { sh.uniforms[k] = o.uniforms[k]; });
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCkP; varying vec3 vCkN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCkP = position; vCkN = normal;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D ckTex; varying vec3 vCkP; varying vec3 vCkN;' + (fl ? 'uniform vec3 ckFill;' : '') + (o.decl || '') +
          '\nvec3 ckTri(vec3 p, vec3 n){ vec3 w = abs(n); w *= w; w *= w; w /= (w.x + w.y + w.z + 1e-5); return texture2D(ckTex, p.yz).rgb*w.x + texture2D(ckTex, p.zx).rgb*w.y + texture2D(ckTex, p.xy).rgb*w.z; }')
          .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 ckS = ckTri(vCkP*' + S + ', normalize(vCkN)); diffuseColor.rgb *= mix(1.0, ckS.g*2.0, ' + VA + ');' + C2)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (ckS.b - 0.5)*' + RV + ', 0.04, 1.0);')
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec3 ckDx = dFdx(-vViewPosition), ckDy = dFdy(-vViewPosition); float ckAA = ' + AAX + ' * smoothstep(0.08, 0.4, abs(dot(normal, normalize(vViewPosition)))); float ckHx = dFdx(' + HH + '), ckHy = dFdy(' + HH + '); vec3 ckA1 = cross(ckDy, normal), ckA2 = cross(normal, ckDx); float ckDet = dot(ckDx, ckA1); normal = normalize(abs(ckDet)*normal - sign(ckDet)*(ckHx*ckA1 + ckHy*ckA2)*' + BU + '*ckAA); }')
          // + soft sky-tinted fresnel sheen so characters keep a readable, rounded silhouette on their shadow side
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (o.frag || '') + (fl ? '\n{ float ckFV = max(dot(normal, normalize(vViewPosition)), 0.0); totalEmissiveRadiance += diffuseColor.rgb * ckFill * (0.3 + 0.7 * ckFV); }' : '') + '\n{ float ckNV = 1.0 - abs(dot(normal, normalize(vViewPosition))); totalEmissiveRadiance += diffuseColor.rgb * vec3(0.5, 0.56, 0.66) * (ckNV * ckNV * ckNV) * ' + f3(o.rim == null ? 0.55 : o.rim) + '; }');
      };
      m.customProgramCacheKey = function () { return 'ck' + o.kind + S + BU + VA + RV + (S2 ? 'L2' + S2 + K2 : '') + 'rim' + (o.rim == null ? '' : o.rim) + (o.key || '') + (fl ? 'F' : ''); };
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
        var L = prims.filter(function (p) { return !p.sub; }).map(function (p) { var o = new THREE.Object3D(), gg; if (p.t === 'e') { gg = new THREE.SphereGeometry(1, 14, 10); o.position.fromArray(p.c); o.scale.fromArray(p.r); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().set(p.m[0], p.m[3], p.m[6], 0, p.m[1], p.m[4], p.m[7], 0, p.m[2], p.m[5], p.m[8], 0, 0, 0, 0, 1)); } else { var a = new V3().fromArray(p.a), b = new V3().fromArray(p.b); gg = new THREE.CylinderGeometry(p.rb, p.ra, a.distanceTo(b), 12); o.position.copy(a).lerp(b, 0.5); o.quaternion.setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize()); } o.updateMatrix(); return { g: gg, M: o.matrix }; });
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
    /* rigid skinning: every static mesh directly under the given rig groups is merged into one SkinnedMesh per material
       (bones = the rig groups themselves, weight 1), parented to root. Cuts draw calls without touching animation code.
       skip(o) keeps a mesh separate (animated cloth, glow parts whose material changes at runtime). */
    function skinRig(root, bones, skip, cull) {
      root.updateMatrixWorld(true);
      var sk = new THREE.Skeleton(bones), inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), by = new Map(), pairs = [];
      bones.forEach(function (b, bi) {
        b.children.slice().forEach(function (o) {
          if (!o.isMesh || o.isSkinnedMesh || (skip && skip(o))) return;
          if (!by.has(o.material)) by.set(o.material, []);
          by.get(o.material).push({ g: o.geometry, M: new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), bi: bi }); b.remove(o);
        });
      });
      by.forEach(function (list, m) {
        var g = merge(list), n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), off = 0;
        list.forEach(function (e) { var c = e.g.attributes.position.count; for (var i = 0; i < c; i++) { si[(off + i) * 4] = e.bi; sw[(off + i) * 4] = 1; } off += c; e.g.dispose(); });
        g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
        var c2 = m.clone(); c2.skinning = true; c2.onBeforeCompile = m.onBeforeCompile; c2.customProgramCacheKey = m.customProgramCacheKey; c2.extensions = m.extensions; c2.color = m.color; c2.emissive = m.emissive;
        if (cull) g.boundingSphere.radius *= cull;   // generous bind-pose bounds so posed limbs are never culled early
        var sm = new THREE.SkinnedMesh(g, c2); sm.castShadow = true; sm.frustumCulled = !!cull; root.add(sm); sm.bind(sk, root.matrixWorld); pairs.push([m, c2]);
      });
      return pairs;   // [original, skinned twin]: callers that animate material values copy them across
    }
    /* ---- EYES -----------------------------------------------------------------------------------------------
       eyeMat(o)  wet eye material: near-mirror cornea (low roughness + env), a sharp view-space catchlight (so the eye
                  always reads as wet, whatever the sun does) and a thin bright fresnel rim. Colour comes from vertex
                  colours (iris / pupil / sclera are painted by eye()). o.e / o.ei = iris glow (only bright vertex colours
                  glow, the pupil stays black): reptile amber, night eye-shine. o.spec scales the catchlight.
       eye(B, o)  adds one eye to Batch B, set into the face: eyeball with a cornea bulge, painted iris with fibres and a dark
                  limbal ring, a conforming pupil decal (shape by species), upper + lower lids (skin sheet with a rolled
                  rim) and an optional brow ridge. Everything is in the batch's space, so it merges / skins with the head.
                  o: { at:[x,y,z] eyeball centre, dir:[x,y,z] where it looks, up:[x,y,z], r: radius,
                       pupil: 'round' | 'h' (grazer bar) | 'v' (reptile slit) | 'beady' (insect / fish / bird: all dark),
                       iris, sclera (hex), ia: iris angular radius (rad), bulge (cornea), open (0..1), w / hu / hl (aperture
                       width, upper, lower lid heights in r), tilt (outer-corner lift), lidT (rim thickness in r),
                       eyeM, lidM (skin material), browM (null = no brow), bs (brow size), bh (brow height),
                       tone (lid skin vertex-colour multiplier: a dark eye mask that keeps the eye readable at range) }
                  returns { closed: BufferGeometry of the shut lids in batch space } (blinks / sleep: Mesh(closed, lidM)) */
    function eyeMat(o) {
      o = o || {}; var SP = f3(o.spec == null ? 1 : o.spec);
      var m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: o.r == null ? 0.08 : o.r, metalness: 0, vertexColors: true, emissive: o.e || 0, emissiveIntensity: o.ei == null ? 1 : o.ei, envMapIntensity: o.env == null ? 1.8 : o.env });
      m.onBeforeCompile = function (sh) {
        sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' +
          'totalEmissiveRadiance *= vColor.rgb * 1.6;\n' +
          '{ vec3 eV = normalize(vViewPosition); vec3 eR = reflect(-eV, normal); float eNV = max(0.0, dot(normal, eV));' +
          ' float eC = pow(max(0.0, dot(eR, vec3(-0.38, 0.52, 0.765))), 48.0) * 0.9 + pow(max(0.0, dot(eR, vec3(-0.38, 0.52, 0.765))), 420.0) * 5.0 + pow(max(0.0, dot(eR, vec3(0.5, 0.3, 0.81))), 160.0) * 0.8;' +
          ' totalEmissiveRadiance += vec3(1.0, 0.97, 0.92) * (eC + pow(1.0 - eNV, 4.0) * 0.45) * ' + SP + '; }');
      };
      m.customProgramCacheKey = function () { return 'ckeye' + SP; };
      return m;
    }
    function lin(h) { return new THREE.Color(h).convertSRGBToLinear(); }
    function ss(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
    function sheet(pts, nu, nv, colF) {   // grid of (nu+1)*(nv+1) points [x,y,z], outward winding fixed automatically
      var g = new THREE.BufferGeometry(), P = [], I = [], Cc = [];
      pts.forEach(function (p, k) { P.push(p[0], p[1], p[2]); var c = colF ? colF(k % (nu + 1), (k / (nu + 1)) | 0) : 1; Cc.push(c, c, c); });
      for (var j = 0; j < nv; j++) for (var i = 0; i < nu; i++) { var a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; I.push(a, b, c, b, d, c); }
      var m = (nv >> 1) * (nu + 1) + (nu >> 1), A = new V3().fromArray(pts[m]), Bv = new V3().fromArray(pts[m + 1]).sub(A), Cv = new V3().fromArray(pts[m + nu + 1]).sub(A);
      if (Bv.cross(Cv).dot(A) < 0) for (var q = 0; q < I.length; q += 3) { var t = I[q + 1]; I[q + 1] = I[q + 2]; I[q + 2] = t; }
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
    }
    function eye(B, o) {
      var ia = o.ia || 0.72, cI = Math.cos(ia), sI = Math.sin(ia), bul = o.bulge == null ? 0.05 : o.bulge, open = o.open == null ? 1 : o.open;
      var tn = o.tone == null ? 1 : o.tone, W = o.w || 0.94, Hu = (o.hu || 0.66) * open, Hl = (o.hl || 0.5) * open, tl = o.tilt || 0, lT = o.lidT || 0.11, pu = o.pupil || 'round';
      var Z = new V3().fromArray(o.dir).normalize(), X = new V3().crossVectors(new V3().fromArray(o.up || [0, 1, 0]), Z).normalize(), Y = new V3().crossVectors(Z, X);
      var Mx = new THREE.Matrix4().makeBasis(X, Y, Z).scale(new V3(o.r, o.r, o.r)).setPosition(new V3().fromArray(o.at));
      function fr(cz) { var t = Math.max(0, Math.min(1, (cz - cI + 0.04) / (1 - cI + 0.04))); return 1 + bul * (1 - (1 - t) * (1 - t)); }
      var IR = lin(o.iris || 0x8a5a1c), SC = lin(o.sclera == null ? 0xd8d0c2 : o.sclera), beady = pu === 'beady';
      var pw = sI * (pu === 'v' ? 0.15 : pu === 'h' ? 0.72 : 0.4), ph = sI * (pu === 'v' ? 0.86 : pu === 'h' ? 0.24 : 0.4);
      // eyeball (pole forward), painted
      var eg = new THREE.SphereGeometry(1, 30, 22); eg.rotateX(PI / 2); eg.deleteAttribute('uv');
      var P = eg.attributes.position, col = new Float32Array(P.count * 3);
      for (var i = 0; i < P.count; i++) {
        var x = P.getX(i), y = P.getY(i), z = P.getZ(i), f = fr(z), ang = Math.acos(Math.max(-1, Math.min(1, z))), c;
        P.setXYZ(i, x * f, y * f, z * f);
        if (beady) { var bk = 0.05 + 0.05 * ss(0.4, 1.2, ang); c = [IR.r * bk * 3, IR.g * bk * 3, IR.b * bk * 3]; }
        else if (z > cI) {
          var t = ang / ia, th = Math.atan2(y, x), fib = 0.8 + 0.14 * Math.sin(th * 23 + Math.sin(th * 7) * 2) + 0.1 * Math.sin(th * 51 + t * 9);
          var k = fib * (1 + 0.35 * Math.exp(-Math.pow((t - 0.42) / 0.12, 2))) * (1 - 0.7 * ss(0.74, 1, t));
          if ((x / pw) * (x / pw) + (y / ph) * (y / ph) < 1) k = 0.02;
          c = [IR.r * k, IR.g * k, IR.b * k];
        } else { var ao = 1 - 0.55 * ss(ia, ia + 1.1, ang); c = [SC.r * ao, SC.g * ao, SC.b * ao]; }
        col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
      }
      eg.setAttribute('color', new THREE.BufferAttribute(col, 3)); eg.computeVertexNormals(); eg.applyMatrix4(Mx); B.add(eg, o.eyeM);
      if (!beady) {   // pupil decal hugging the cornea
        var pg = new THREE.CircleGeometry(1, 28); pg.deleteAttribute('uv'); var PP = pg.attributes.position;
        for (i = 0; i < PP.count; i++) { var px = PP.getX(i) * pw, py = PP.getY(i) * ph, pz = Math.sqrt(Math.max(0, 1 - px * px - py * py)), pf = fr(pz) * 1.006; PP.setXYZ(i, px * pf, py * pf, pz * pf); }
        pg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(PP.count * 3).fill(0.012), 3)); pg.computeVertexNormals(); pg.applyMatrix4(Mx); B.add(pg, o.eyeM);
      }
      // lids: aperture curves, skin sheets running out and back into the head, rolled rims
      var NU = 14, NV = 4, RL = 1 + bul + 0.035;
      function onS(x, y, R) { var d2 = x * x + y * y; return d2 < R * R ? [x, y, Math.sqrt(R * R - d2)] : [x, y, -(Math.sqrt(d2) - R) * 0.9]; }
      function apt(t, up, h) { var x = -W * Math.cos(PI * t), y = (up ? 1 : -1) * h * Math.pow(Math.sin(PI * t), 0.85) + tl * x * 0.5 + (up ? 0.04 : -0.02); return [x, y]; }
      function lid(up, h) {
        var pts = [], rim = [];
        for (var j = 0; j <= NV; j++) for (var i2 = 0; i2 <= NU; i2++) {
          var t = i2 / NU, a = apt(t, up, h), s = j / NV, ox = -1.5 * Math.cos(PI * t), oy = (up ? 1 : -1) * 1.45 * Math.sin(PI * t) + tl * ox * 0.5;
          var x = a[0] + (ox - a[0]) * s, y = a[1] + (oy - a[1]) * s; pts.push(onS(x, y, RL + 0.06 * s));
        }
        var g = sheet(pts, NU, NV, function (i3, j3) { return (j3 === 0 ? 0.62 : j3 === 1 ? 0.85 : 1) * (j3 < NV ? tn : 1); }); g.applyMatrix4(Mx); B.add(g, o.lidM);
        for (var q = 0; q <= 8; q++) { var a2 = apt(0.03 + q / 8 * 0.94, up, h); rim.push(new V3().fromArray(onS(a2[0], a2[1], RL + lT * 0.35)).applyMatrix4(Mx)); }
        B.add(tube(rim, lT * o.r * (up ? 1.1 : 0.8), lT * o.r * (up ? 1.1 : 0.8), { seg: 12, rad: 6 }), o.lidM);
      }
      lid(true, Hu); lid(false, Hl);
      if (o.browM) {
        var bp = [], bs = o.bs || 1, bh = o.bh == null ? 1.05 : o.bh;
        for (var q2 = 0; q2 <= 6; q2++) { var tb = q2 / 6, bx = -W * 1.25 * Math.cos(PI * tb), by = bh + 0.22 * Math.sin(PI * tb) + tl * bx * 0.4; bp.push(new V3().fromArray(onS(bx, by, RL + 0.22 * bs)).applyMatrix4(Mx)); }
        B.add(tube(bp, 0.24 * bs * o.r, 0.16 * bs * o.r, { seg: 14, rad: 7, pow: 1.4 }), o.browM);
      }
      // shut lids for blinks: the upper lid drawn down to meet the lower one, just above the cornea
      var cp = [];
      for (var j4 = 0; j4 <= NV; j4++) for (var i4 = 0; i4 <= NU; i4++) { var t4 = i4 / NU, lo = apt(t4, false, Hl * 1.05), hi = apt(t4, true, Hu * 1.08), s4 = j4 / NV; cp.push(onS(lo[0], lo[1] + (hi[1] - lo[1]) * s4, RL + 0.02)); }
      var closed = sheet(cp, NU, NV, function (i5, j5) { return (j5 === 1 ? 0.55 : 0.9) * tn; }); closed.applyMatrix4(Mx);
      return { closed: closed };
    }
    function sub(p) { p.sub = true; return p; }   // sculpt carver (DW.Sculpt smooth subtraction; ignored by the fallback)
    return { fill: FILL, sub: sub, tier: tier, tex: tex, patch: patch, mat: mat, white: white, E: E, C: C, sculpt: sculpt, tube: tube, band: band, shell: shell, plate: plate, rbox: rbox, merge: merge, Batch: Batch, hash: H2, skinRig: skinRig, eyeMat: eyeMat, eye: eye };
  })();
  function limb(len, r0, r1, m, parent) { var g = new THREE.CylinderGeometry(r1, r0, len, 8); g.translate(0, -len / 2, 0); return mesh(g, m, 0, 0, 0, parent); }

  /* ---------------------------------------------------------------- locomotion from motion capture (round 9)
     Joint curves measured from the CC0 Mesh2Motion human clips walk, jog and sprint (lib/motion, read through
     os/kit/motion.js and baked here so the world needs neither file at run time). 32 samples per stride; u = 0.25 is the
     left thigh furthest forward (H.phase = PI/2, the old sine rig's convention). Channels, in order: hipL hipR (thigh
     angle, + = forward of straight down), knL knR elL elR (flex, rad), shL shR (upper arm angle, mean removed), py (pelvis
     rise, m), lean (spine forward of the idle stance), roll (left hip up), yaw (pelvis twist), sideX (pelvis sway, m). */
  var GAIT = {"walk":[[-0.14,-0.06,0.07,0.23,0.41,0.57,0.71,0.8,0.83,0.81,0.73,0.63,0.51,0.51,0.52,0.51,0.47,0.4,0.31,0.21,0.12,0.05,0.02,0.01,-0.0,-0.01,-0.02,-0.05,-0.11,-0.16,-0.17,-0.17],[0.52,0.47,0.41,0.35,0.28,0.21,0.14,0.08,0.03,-0.03,-0.09,-0.15,-0.27,-0.29,-0.22,-0.14,-0.08,0.01,0.13,0.3,0.47,0.63,0.76,0.82,0.83,0.78,0.7,0.59,0.49,0.49,0.53,0.54],[0.74,0.93,1.15,1.35,1.49,1.57,1.58,1.5,1.36,1.17,0.93,0.66,0.38,0.44,0.56,0.62,0.64,0.61,0.54,0.44,0.35,0.31,0.34,0.39,0.46,0.53,0.58,0.61,0.58,0.55,0.57,0.62],[0.69,0.7,0.68,0.65,0.6,0.56,0.51,0.48,0.47,0.46,0.45,0.42,0.3,0.34,0.5,0.68,0.86,1.03,1.22,1.4,1.52,1.58,1.56,1.46,1.29,1.08,0.83,0.56,0.35,0.37,0.54,0.64],[0.28,0.22,0.15,0.08,0.02,-0.03,-0.07,-0.1,-0.12,-0.14,-0.16,-0.17,-0.18,-0.19,-0.2,-0.21,-0.2,-0.19,-0.17,-0.13,-0.09,-0.04,0.02,0.07,0.13,0.19,0.24,0.28,0.31,0.33,0.34,0.32],[-0.23,-0.22,-0.21,-0.18,-0.15,-0.11,-0.06,-0.01,0.05,0.11,0.17,0.22,0.29,0.34,0.34,0.31,0.26,0.18,0.11,0.04,-0.02,-0.06,-0.1,-0.12,-0.15,-0.16,-0.18,-0.19,-0.2,-0.21,-0.22,-0.23],[0.73,0.73,0.72,0.71,0.7,0.69,0.67,0.65,0.64,0.62,0.61,0.59,0.58,0.57,0.57,0.56,0.57,0.57,0.58,0.59,0.6,0.62,0.63,0.65,0.66,0.67,0.69,0.7,0.71,0.72,0.73,0.73],[0.57,0.57,0.58,0.58,0.59,0.6,0.61,0.63,0.64,0.65,0.67,0.68,0.7,0.72,0.73,0.73,0.73,0.73,0.72,0.71,0.69,0.68,0.66,0.64,0.62,0.61,0.6,0.58,0.58,0.57,0.57,0.57],[-0.02,-0.01,-0.01,0.0,0.01,0.02,0.02,0.03,0.02,0.01,0.01,-0.0,-0.02,-0.02,-0.03,-0.02,-0.02,-0.01,0,0.01,0.02,0.02,0.02,0.02,0.02,0.01,0.0,-0.01,-0.02,-0.02,-0.03,-0.03],[0.09,0.09,0.09,0.09,0.09,0.09,0.09,0.09,0.09,0.08,0.08,0.08,0.08,0.08,0.08,0.09,0.09,0.09,0.09,0.09,0.09,0.09,0.09,0.08,0.08,0.08,0.08,0.08,0.08,0.08,0.08,0.09],[0.04,0.03,0.03,0.02,0.01,0.01,-0.0,-0.01,-0.02,-0.03,-0.03,-0.04,-0.04,-0.04,-0.04,-0.04,-0.03,-0.02,-0.02,-0.01,0.0,0.01,0.02,0.03,0.03,0.04,0.04,0.04,0.04,0.04,0.04,0.04],[-0.03,-0.03,-0.03,-0.02,-0.01,-0.01,0,0.01,0.01,0.02,0.03,0.03,0.03,0.04,0.03,0.03,0.03,0.03,0.02,0.02,0.01,0.01,-0.0,-0.01,-0.01,-0.02,-0.02,-0.03,-0.03,-0.03,-0.03,-0.03],[0,-0.01,-0.01,-0.02,-0.03,-0.03,-0.03,-0.03,-0.03,-0.03,-0.03,-0.03,-0.02,-0.02,-0.01,-0.01,0.0,0.01,0.01,0.02,0.03,0.03,0.03,0.03,0.03,0.03,0.03,0.03,0.02,0.02,0.01,0.01]],"jog":[[-0.67,-0.63,-0.38,0.08,0.6,0.99,1.22,1.32,1.33,1.3,1.27,1.24,1.21,1.13,1.01,0.86,0.73,0.7,0.9,0.94,0.83,0.58,0.22,-0.12,-0.31,-0.45,-0.56,-0.62,-0.63,-0.62,-0.63,-0.65],[0.79,0.77,0.88,0.95,0.84,0.57,0.22,-0.14,-0.32,-0.45,-0.56,-0.62,-0.63,-0.62,-0.63,-0.65,-0.67,-0.69,-0.57,-0.32,0.06,0.55,1.04,1.29,1.35,1.32,1.27,1.24,1.21,1.14,1.04,0.91],[0.84,0.98,1.33,1.81,2.16,2.26,2.19,2.01,1.79,1.57,1.37,1.22,1.09,0.94,0.73,0.48,0.26,0.21,0.91,1.37,1.59,1.6,1.33,1.0,0.89,0.75,0.59,0.51,0.54,0.61,0.69,0.76],[0.36,0.39,0.88,1.38,1.61,1.58,1.31,0.97,0.92,0.75,0.6,0.52,0.53,0.61,0.69,0.77,0.84,0.92,1.15,1.48,1.84,2.12,2.18,1.99,1.73,1.49,1.3,1.2,1.11,0.98,0.8,0.58],[0.83,0.86,0.83,0.71,0.45,0.13,-0.14,-0.33,-0.44,-0.51,-0.56,-0.59,-0.62,-0.63,-0.65,-0.65,-0.65,-0.65,-0.61,-0.51,-0.38,-0.23,-0.08,0.05,0.16,0.26,0.37,0.48,0.59,0.67,0.74,0.79],[-0.61,-0.57,-0.51,-0.42,-0.29,-0.15,0.01,0.15,0.28,0.39,0.48,0.56,0.63,0.68,0.73,0.76,0.78,0.79,0.75,0.67,0.5,0.23,-0.08,-0.33,-0.5,-0.61,-0.67,-0.69,-0.69,-0.68,-0.66,-0.64],[1.64,1.65,1.65,1.65,1.65,1.65,1.65,1.65,1.65,1.63,1.61,1.57,1.53,1.49,1.45,1.42,1.39,1.39,1.4,1.4,1.42,1.43,1.45,1.48,1.5,1.52,1.54,1.56,1.58,1.6,1.62,1.63],[1.4,1.39,1.39,1.4,1.41,1.43,1.45,1.47,1.49,1.52,1.54,1.56,1.58,1.6,1.62,1.63,1.64,1.65,1.65,1.65,1.65,1.65,1.65,1.65,1.65,1.64,1.61,1.58,1.54,1.5,1.46,1.42],[0.03,-0.01,-0.06,-0.11,-0.13,-0.13,-0.1,-0.05,0.0,0.05,0.08,0.1,0.1,0.09,0.08,0.06,0.03,-0.01,-0.06,-0.1,-0.13,-0.13,-0.1,-0.05,0.0,0.05,0.08,0.1,0.1,0.09,0.08,0.06],[0.25,0.25,0.24,0.23,0.23,0.23,0.23,0.24,0.24,0.25,0.25,0.25,0.26,0.26,0.26,0.26,0.26,0.26,0.26,0.24,0.24,0.23,0.24,0.25,0.26,0.27,0.28,0.28,0.28,0.27,0.27,0.26],[-0.09,-0.09,-0.08,-0.06,-0.05,-0.03,-0.01,0.01,0.02,0.04,0.05,0.06,0.07,0.08,0.09,0.09,0.1,0.1,0.09,0.08,0.06,0.04,0.02,-0.0,-0.02,-0.04,-0.05,-0.06,-0.07,-0.08,-0.08,-0.09],[0.01,0.01,0.01,0.01,0.01,0.0,0.0,0,-0.0,-0.0,-0.01,-0.01,-0.01,-0.01,-0.01,-0.01,-0.01,-0.01,-0.01,-0.01,-0.01,-0.0,-0.0,0.0,0.0,0.0,0.01,0.01,0.01,0.01,0.01,0.01],[-0.02,-0.02,-0.02,-0.01,-0.01,-0.01,-0.0,0,0.0,0.01,0.01,0.01,0.01,0.01,0.02,0.02,0.02,0.02,0.02,0.01,0.01,0.01,0.0,-0.0,-0.01,-0.01,-0.01,-0.01,-0.01,-0.01,-0.02,-0.02]],"sprint":[[-0.14,-0.02,0.12,0.3,0.54,0.81,1.02,1.18,1.25,1.23,1.17,1.08,0.97,0.84,0.72,0.6,0.49,0.7,0.78,0.75,0.58,0.29,-0.14,-0.48,-0.55,-0.56,-0.55,-0.51,-0.45,-0.39,-0.32,-0.23],[0.67,0.68,0.76,0.88,0.97,0.93,0.76,0.48,0.11,-0.39,-0.57,-0.59,-0.57,-0.54,-0.5,-0.43,-0.16,-0.03,0.12,0.28,0.46,0.64,0.83,0.99,1.09,1.14,1.16,1.15,1.09,0.99,0.87,0.76],[1.59,1.77,1.96,2.13,2.25,2.27,2.19,2.03,1.81,1.52,1.23,0.95,0.7,0.49,0.32,0.22,0.18,0.57,0.93,1.21,1.31,1.19,0.75,0.34,0.29,0.43,0.61,0.8,0.96,1.11,1.26,1.42],[0.34,0.43,0.62,0.84,1.03,1.25,1.33,1.25,0.97,0.38,0.2,0.29,0.49,0.65,0.76,0.86,1.31,1.51,1.68,1.83,1.94,2.01,2.01,1.96,1.82,1.63,1.42,1.2,0.96,0.71,0.52,0.4],[0.7,0.69,0.64,0.56,0.43,0.3,0.17,0.06,-0.04,-0.14,-0.23,-0.32,-0.41,-0.48,-0.55,-0.61,-0.69,-0.64,-0.57,-0.48,-0.37,-0.25,-0.12,-0.0,0.11,0.22,0.32,0.42,0.5,0.57,0.63,0.67],[-0.61,-0.58,-0.54,-0.47,-0.36,-0.24,-0.11,0.01,0.13,0.23,0.33,0.41,0.48,0.53,0.58,0.61,0.63,0.6,0.53,0.44,0.32,0.17,0.01,-0.15,-0.28,-0.39,-0.47,-0.53,-0.57,-0.6,-0.61,-0.62],[1.64,1.65,1.65,1.65,1.65,1.65,1.65,1.65,1.64,1.63,1.6,1.57,1.54,1.5,1.46,1.43,1.39,1.4,1.41,1.42,1.43,1.45,1.47,1.49,1.51,1.53,1.56,1.57,1.59,1.61,1.62,1.64],[1.39,1.39,1.39,1.4,1.41,1.43,1.45,1.47,1.49,1.51,1.54,1.56,1.58,1.6,1.61,1.63,1.65,1.65,1.65,1.65,1.65,1.65,1.65,1.65,1.63,1.61,1.58,1.55,1.51,1.47,1.44,1.41],[0.01,-0.01,-0.04,-0.06,-0.07,-0.07,-0.06,-0.04,-0.01,0.02,0.04,0.06,0.06,0.06,0.05,0.04,-0.0,-0.03,-0.05,-0.07,-0.07,-0.06,-0.04,-0.02,0.01,0.04,0.05,0.06,0.06,0.05,0.04,0.03],[0.52,0.51,0.51,0.51,0.5,0.5,0.51,0.51,0.51,0.51,0.52,0.52,0.52,0.52,0.53,0.53,0.53,0.52,0.52,0.51,0.51,0.51,0.52,0.52,0.53,0.54,0.54,0.54,0.54,0.54,0.53,0.52],[-0.08,-0.07,-0.06,-0.05,-0.03,-0.02,-0.01,-0.0,0.01,0.02,0.03,0.04,0.05,0.06,0.07,0.08,0.09,0.08,0.07,0.05,0.04,0.03,0.01,-0.01,-0.03,-0.05,-0.06,-0.07,-0.07,-0.08,-0.08,-0.08],[0.03,0.03,0.03,0.02,0.01,0.01,0.0,-0.0,-0.01,-0.01,-0.01,-0.02,-0.02,-0.03,-0.03,-0.04,-0.04,-0.04,-0.03,-0.02,-0.02,-0.01,-0.01,0.0,0.01,0.02,0.02,0.03,0.03,0.03,0.03,0.03],[-0.01,-0.01,-0.01,-0.01,-0.01,-0.0,-0.0,0,0.0,0.0,0.01,0.01,0.01,0.01,0.01,0.01,0.02,0.01,0.01,0.01,0.01,0.01,0.0,0,-0.0,-0.01,-0.01,-0.01,-0.01,-0.01,-0.01,-0.01]]};
  var GCH = ['hipL', 'hipR', 'knL', 'knR', 'shL', 'shR', 'elL', 'elR', 'py', 'lean', 'roll', 'yaw', 'sideX'], GOUT = {};
  var FT = new V3();
  function G_(g, k) { return g ? g[k] : 0; }
  function gaitPose(sp, phase) {   // blend walk (2.4 m/s) -> jog (5.4) -> sprint (8.6) at stride position phase/2PI
    var a = 'walk', b = 'jog', k = (sp - 2.4) / 3.0;
    if (sp > 5.4) { a = 'jog'; b = 'sprint'; k = (sp - 5.4) / 3.2; }
    k = Math.max(0, Math.min(1, k)); k = k * k * (3 - 2 * k);
    var x = (phase / (2 * PI)) % 1; if (x < 0) x += 1; x *= 32; var i = Math.floor(x), f = x - i, j = (i + 1) % 32; i %= 32;
    for (var c = 0; c < GCH.length; c++) { var A = GAIT[a][c], B = GAIT[b][c], va = A[i] + (A[j] - A[i]) * f, vb = B[i] + (B[j] - B[i]) * f; GOUT[GCH[c]] = va + (vb - va) * k; }
    return GOUT;
  }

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
      plate: CK.mat(look.plate || 0x62666b, { r: 0.44, m: 0.8, kind: 'metal', sc: 3.5, bump: 0.7, vary: 0.65, rough: 0.6, env: 0.8, side: DS }),   // worn, hammered, not chrome
      trim: CK.mat(0x8a6638, { r: 0.36, m: 0.9, kind: 'metal', sc: 6, bump: 0.5, vary: 0.45, rough: 0.4, side: DS }),
      cloth: CK.mat(look.cloth || 0x4a4636, { r: 0.92, kind: 'cloth', sc: 2.6, bump: 0.8, vary: 0.55, rough: 0.15 }),
      tabard: CK.mat(look.cape || 0x512a22, { r: 0.9, kind: 'cloth', sc: 2.6, bump: 0.7, vary: 0.6, rough: 0.15, side: DS }),
      leather: CK.mat(0x4e3322, { r: 0.58, kind: 'leather', sc: 5, bump: 1.0, vary: 0.6, rough: 0.5, side: DS }),
      dark: CK.mat(0x2c211a, { r: 0.55, kind: 'leather', sc: 6, bump: 1.0, vary: 0.55, rough: 0.5 }),
      fur: CK.mat(0x6e5a44, { r: 0.95, kind: 'fur', sc: 6, bump: 2.4, vary: 1.0, rough: 0.1 }),
      hair: CK.mat(0x3b2a1e, { r: 0.66, kind: 'fur', sc: 10, bump: 1.6, vary: 0.85, rough: 0.2 }),
      skin: CK.mat(0xa37a63, { r: 0.5, kind: 'skin', sc: 14, bump: 0.12, vary: 0.3, rough: 0.3 }),
      eye: CK.eyeMat({ spec: 0.9 }), lip: CK.mat(0x8a5446, { r: 0.42, kind: 'skin', sc: 12, bump: 0.3, vary: 0.25, rough: 0.25 }),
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
    // shaggy pelt: rings of tapered fur locks hanging off the mantle (lighter tips via the fur texture, ragged lengths)
    var nTuft = CK.tier() === 'low' ? 26 : 54;
    for (var ti = 0; ti < nTuft; ti++) {
      var tr0 = ti / nTuft, ta = tr0 * PI * 2 * 2 + CK.hash(ti, 3, 9) * 0.3, ring = ti & 1, rx0 = (0.16 + 0.02 * ring) * (1 + 0.32 * Math.abs(Math.sin(ta))), rz0 = 0.15 + 0.02 * ring;
      var bx = Math.sin(ta) * rx0, bz = Math.cos(ta) * rz0 - 0.02, by = 0.62 - ring * 0.035, ln = 0.06 + CK.hash(ti, 5, 9) * 0.06 + (bz < -0.05 ? 0.04 : 0);
      var ox = Math.sin(ta), oz = Math.cos(ta), sway = (CK.hash(ti, 7, 9) - 0.5) * 0.03;
      T.add(CK.tube([[bx, by, bz], [bx + ox * ln * 0.22 + sway, by - ln * 0.45, bz + oz * ln * 0.2], [bx + ox * ln * 0.28 + sway * 2, by - ln * 1.1, bz + oz * ln * 0.22]], 0.02, 0.003, { seg: 4, rad: 5, flat: 0.55, pow: 0.7 }), M.fur);
    }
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
      E(0, 0.134, 0.097, 0.011, 0.03, 0.019, -0.28, 0, 0), E(0, 0.172, 0.083, 0.06, 0.016, 0.02), E(0.086, 0.145, 0, 0.012, 0.028, 0.02), E(-0.086, 0.145, 0, 0.012, 0.028, 0.02),
      // sculpted nose (bridge above, rounded tip, nostril wings) and a philtrum + chin under the beard line
      E(0, 0.117, 0.108, 0.0125, 0.011, 0.012), E(0.0115, 0.115, 0.099, 0.0085, 0.008, 0.009), E(-0.0115, 0.115, 0.099, 0.0085, 0.008, 0.009), E(0, 0.105, 0.1, 0.009, 0.008, 0.008),
      E(0.033, 0.17, 0.08, 0.021, 0.008, 0.013), E(-0.033, 0.17, 0.08, 0.021, 0.008, 0.013),
      // shallow carved eye sockets (the eyeball sits in them under the brow) and cheekbones under the outer corners
      CK.sub(E(0.031, 0.151, 0.1, 0.018, 0.01, 0.008)), CK.sub(E(-0.031, 0.151, 0.1, 0.018, 0.01, 0.008)), E(0.05, 0.133, 0.062, 0.022, 0.012, 0.024, 0, 0, -0.35), E(-0.05, 0.133, 0.062, 0.022, 0.012, 0.024, 0, 0, 0.35)], 48, 0.9), M.skin);
    // skin tones baked into the face: darker sockets, warm flushed nose and cheeks, stubble shadow on lip and jaw
    (function (g) {
      var p = g.attributes.position, c = g.attributes.color; if (!c) return;
      function bl(x, y, z, cx, cy, cz, r) { var d = ((x - cx) * (x - cx) + (y - cy) * (y - cy) + (z - cz) * (z - cz)) / (r * r); return Math.exp(-d * 1.5); }
      for (var i = 0; i < p.count; i++) {
        var x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i);
        var so = bl(x, y, z, 0.031, 0.146, 0.092, 0.022), fl = Math.max(bl(x, y, z, 0, 0.116, 0.108, 0.016), bl(x, y, z, 0.047, 0.125, 0.075, 0.024) * 0.8), st = z > 0.03 ? Math.max(0, Math.min(1, (0.112 - y) / 0.024)) * 0.6 : 0;
        // weathering: soft bags under the eyes and a nasolabial crease from the nose wing to the mouth corner
        var ag = bl(x, y, z, 0.034, 0.137, 0.09, 0.011) * 0.55 + bl(x, y, z, 0.022, 0.105, 0.097, 0.008) * 0.6; so = Math.min(1.2, so + ag);
        var kr = (1 - 0.2 * so) * (1 - 0.14 * st), kg = (1 - 0.26 * so) * (1 - 0.12 * fl) * (1 - 0.18 * st), kb = (1 - 0.22 * so) * (1 - 0.16 * fl) * (1 - 0.16 * st);
        c.setXYZ(i, c.getX(i) * kr, c.getY(i) * kg, c.getZ(i) * kb);
      }
      c.needsUpdate = true;
    })(Hd.L[Hd.L.length - 1].g);
    var hEyeShut = [];
    [-1, 1].forEach(function (s) {
      // human eye: round dark-brown iris, white sclera in the corners, skin lids with rolled rims, seated under the brow
      var ey = CK.eye(Hd, { at: [s * 0.031, 0.152, 0.085], dir: [s * 0.1, -0.03, 1], r: 0.0124, pupil: 'round', iris: 0x5a3a1e, sclera: 0xdcd2c4, ia: 0.6, bulge: 0.06,
        w: 0.98, hu: 0.5, hl: 0.4, tilt: s * 0.05, lidT: 0.16, eyeM: M.eye, lidM: M.skin, browM: null });
      hEyeShut.push(ey.closed);
      Hd.add(new THREE.SphereGeometry(0.0022, 6, 4), M.dark, s * 0.0062, 0.1115, 0.1035);   // nostril
      Hd.add(CK.tube([[s * 0.056, 0.17, 0.089], [s * 0.033, 0.1775, 0.103], [s * 0.011, 0.1735, 0.106]], 0.006, 0.0042, { seg: 8, rad: 5, flat: 0.6 }), M.hair);    // brow
    });
    // short trimmed beard and moustache over jaw and chin (reads as a weathered person, not a mannequin)
    Hd.add(CK.sculpt([E(0, 0.083, 0.052, 0.058, 0.04, 0.052), E(0, 0.058, 0.066, 0.034, 0.034, 0.032), E(0.052, 0.108, 0.04, 0.022, 0.045, 0.045), E(-0.052, 0.108, 0.04, 0.022, 0.045, 0.045)], 30, 0.5), M.hair);
    Hd.add(CK.tube([[0.032, 0.093, 0.088], [0.014, 0.106, 0.103], [0, 0.107, 0.106], [-0.014, 0.106, 0.103], [-0.032, 0.093, 0.088]], 0.007, 0.007, { seg: 10, rad: 5 }), M.hair);
    // ragged beard edge: short tapered tufts along the jaw and chin so the beard silhouette breaks up like hair instead of
    // reading as a smooth moulded shell; a few moustache tufts droop over the lip corners
    (function () {
      var nb = CK.tier() === 'low' ? 10 : 22;
      for (var b = 0; b < nb; b++) {
        var u = b / (nb - 1), an = (u - 0.5) * 2.5 + (CK.hash(b, 3, 11) - 0.5) * 0.12, sa = Math.sin(an), ca = Math.cos(an);
        var bx = sa * 0.06, bz = 0.04 + ca * 0.03, by = 0.066 - ca * 0.024 + Math.abs(sa) * 0.012, ln = 0.016 + CK.hash(b, 5, 11) * 0.014 + ca * 0.008, sw = (CK.hash(b, 7, 11) - 0.5) * 0.006;
        Hd.add(CK.tube([[bx * 0.97, by + 0.012, bz * 0.98], [bx * 1.03 + sw, by - ln * 0.45, bz + ca * 0.004], [bx * 0.98 + sw * 1.6, by - ln, bz - 0.003]], 0.0065, 0.0012, { seg: 4, rad: 4, flat: 0.45, pow: 0.8 }), M.hair);
      }
      [-1, 1].forEach(function (s) { for (var m2 = 0; m2 < 3; m2++) Hd.add(CK.tube([[s * (0.01 + m2 * 0.007), 0.106, 0.105 - m2 * 0.003], [s * (0.02 + m2 * 0.006), 0.099, 0.103 - m2 * 0.004], [s * (0.024 + m2 * 0.005), 0.09 - m2 * 0.002, 0.097 - m2 * 0.005]], 0.0034, 0.0009, { seg: 4, rad: 4, flat: 0.5 }), M.hair); });
    })();
    Hd.add(CK.tube([[0.017, 0.097, 0.1], [0, 0.0955, 0.104], [-0.017, 0.097, 0.1]], 0.0035, 0.0035, { seg: 8, rad: 5 }), M.dark);   // mouth line
    // lips: a fuller lower lip and a cupid's-bow upper lip, lit as soft moist skin
    Hd.add(CK.tube([[0.019, 0.0985, 0.0985], [0.008, 0.1005, 0.1055], [0, 0.0998, 0.1065], [-0.008, 0.1005, 0.1055], [-0.019, 0.0985, 0.0985]], 0.0028, 0.0028, { seg: 12, rad: 6, flat: 0.75 }), M.lip);
    Hd.add(CK.tube([[0.016, 0.0945, 0.098], [0.007, 0.0915, 0.1045], [-0.007, 0.0915, 0.1045], [-0.016, 0.0945, 0.098]], 0.0042, 0.0042, { seg: 12, rad: 6, flat: 0.8 }), M.lip);
    // hair as strand cards: flat tapering locks falling from under the helm over the nape, behind the ears and in the tail
    (function () {
      var nH = CK.tier() === 'low' ? 14 : 30;
      for (var hi2 = 0; hi2 < nH; hi2++) {
        var u = hi2 / (nH - 1), an = PI * (0.42 + 1.16 * u) + (CK.hash(hi2, 4, 7) - 0.5) * 0.12, ca = Math.cos(an), sa = Math.sin(an);   // arc around the back of the head
        var bx = sa * 0.098, bz = ca * 0.1 - 0.005, by = 0.178 + (CK.hash(hi2, 5, 7) - 0.5) * 0.01, ln = 0.05 + CK.hash(hi2, 6, 7) * 0.035 + Math.max(0, -ca) * 0.025, sw = (CK.hash(hi2, 8, 7) - 0.5) * 0.012;
        Hd.add(CK.tube([[bx, by, bz], [bx * 1.08 + sw, by - ln * 0.5, bz * 1.06], [bx * 1.02 + sw * 1.6, by - ln, bz * 1.02 - 0.004]], 0.0085, 0.0018, { seg: 5, rad: 4, flat: 0.32, pow: 0.8 }), M.hair);
      }
      for (var pt = 0; pt < (CK.tier() === 'low' ? 4 : 8); pt++) {   // tail: loose strands over the ponytail core
        var pa = pt / 8 * PI * 2, ox = Math.sin(pa) * 0.012, oy = Math.cos(pa) * 0.01;
        Hd.add(CK.tube([[ox, 0.16 + oy, -0.098], [ox * 1.4, 0.1 + oy, -0.125], [ox * 1.8 + (CK.hash(pt, 2, 3) - 0.5) * 0.02, 0.03 + oy * 0.5, -0.142]], 0.009, 0.002, { seg: 6, rad: 4, flat: 0.35 }), M.hair);
      }
    })();
    Hd.add(CK.sculpt([E(0, 0.19, -0.015, 0.095, 0.092, 0.105), E(0, 0.13, -0.07, 0.08, 0.07, 0.06), C([0, 0.16, -0.095], [0, 0.04, -0.14], 0.03, 0.013), E(0.075, 0.14, -0.02, 0.025, 0.05, 0.05), E(-0.075, 0.14, -0.02, 0.025, 0.05, 0.05)], 34, 0.6), M.hair);
    Hd.add(CK.shell(0.104, 0.112, 0.116, 0, 0.42 * PI), M.plate, 0, 0.175, -0.01);
    Hd.add(CK.band(0.101, 0.113, 0.024, 0.09), M.trim, 0, 0.205, -0.01);
    Hd.add(CK.tube([[0, 0.205, 0.112], [0, 0.285, 0.04], [0, 0.29, -0.05], [0, 0.22, -0.128]], 0.011, 0.007, { seg: 14, rad: 6, flat: 0.6 }), M.trim);
    Hd.add(CK.rbox(0.017, 0.058, 0.008, 0.004), M.plate, 0, 0.18, 0.112, -0.12, 0, 0);
    [-1, 1].forEach(function (s) { Hd.add(CK.plate(0.06, 0.085, 0.008, 0.1, 0.5), M.leather, s * 0.094, 0.145, 0.015, 0.05, s * 1.25, 0); Hd.add(CK.rbox(0.012, 0.012, 0.01, 0.004), M.trim, s * 0.101, 0.185, 0.02); });
    Hd.done();
    var hr = mesh(new THREE.OctahedronGeometry(0.011, 0), M.glow, 0, 0.24, 0.088, head); hr.scale.set(1, 1.5, 0.4);
    /* back cloak hanging from the mantle (vertices ripple in animate) */
    // heavy, worn cloak: hangs in vertical folds that deepen and fan out toward a ragged, frayed hem; the hem is
    // darkened (dirt, wear) through the baked vertex colour
    var capeG = new THREE.PlaneGeometry(0.4, 0.68, 14, 12); capeG.translate(0, -0.34, 0);
    (function () { var p = capeG.attributes.position; CK.white(capeG); var cc = capeG.attributes.color; for (var i = 0; i < p.count; i++) { var x = p.getX(i), y = p.getY(i), dp = -y / 0.68, xf = x * (1 + dp * 0.18);
      var fold = Math.sin(x * 46 + 0.7) * 0.6 + Math.sin(x * 23 + 2.1) * 0.4; p.setX(i, xf); p.setZ(i, Math.pow(x / 0.2, 2) * 0.07 + fold * (0.004 + 0.016 * dp));
      if (y < -0.56) p.setY(i, y + (CK.hash(i, 7, 1) - 0.45) * 0.09 * (Math.abs(Math.sin(x * 31)) + 0.3)); var sh = (0.78 + 0.22 * (fold * 0.5 + 0.5)) * (1 - 0.35 * Math.max(0, dp - 0.65) / 0.35); cc.setXYZ(i, sh, sh * 0.97, sh * 0.94); }
      capeG.deleteAttribute('uv'); capeG.computeVertexNormals(); })();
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
      // laced leather vambrace under the steel splint: cross lacing, buckles, a stitched cuff flare at the wrist
      F.add(CK.band(0.046, 0.044, 0.15, 0.06), M.dark, 0, -0.15, 0);
      for (var lc = 0; lc < 4; lc++) F.add(CK.tube([[-s * 0.03, -0.1 - lc * 0.03, 0.04], [0, -0.115 - lc * 0.03, 0.05], [s * 0.03, -0.13 - lc * 0.03, 0.04]], 0.0035, 0.0035, { seg: 4, rad: 4 }), M.leather);
      F.add(CK.band(0.044, 0.05, 0.03, 0.12), M.leather, 0, -0.232, 0); F.add(CK.rbox(0.014, 0.016, 0.01, 0.004), M.trim, s * 0.045, -0.09, 0.012, 0, s * PI / 2, 0);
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
    R.backA.add(R.cleaver); R.backB.add(R.caster);   // sheathed from the start, so the warm-up before play compiles their shaders (animate() moves them to the hands later)
    /* the whole armoured body becomes one skinned mesh per material, rigidly weighted to the existing rig groups (so
       armour stays rigid and the animation code is untouched): ~45 fewer draw calls, and as many fewer shadow draws.
       The animated cloak/tabards, glow gems and weapons stay separate. */
    CK.skinRig(root, [body, chest, head, R.armL.sh, R.armL.el, R.armR.sh, R.armR.el, R.legL.hp, R.legL.kn, R.legR.hp, R.legR.kn], function (o) { return o === cape || o.material === M.glow; });
    R.lidShut = new THREE.Mesh(CK.merge(hEyeShut.map(function (g) { return { g: g, M: new THREE.Matrix4() }; })), M.skin); R.lidShut.visible = false; head.add(R.lidShut); R.blinkT = 2.5; R.blinkOn = 0;
    return R;
  }
  /* STORMFANG CLEAVER: layered steel blade with a serrated spine, a rune-lit fuller, a glowing edge line,
     winged bronze guard around a storm crystal, wrapped grip and a spiked pommel. Glow parts use M.glow,
     so they brighten with charge and take the colour of any element infusion. */
  function buildCleaver(M) {
    var g = new THREE.Group();
    // forged steel: hammer-smoothed, scratched, darker in the spine; bronze guard; leather grip wrap
    var steel = CK.mat(0x9ea3a8, { r: 0.4, m: 1.0, kind: 'metal', sc: 5, bump: 0.55, vary: 0.35, rough: 0.4, env: 0.7 });   // round 8: satin forged steel, not a sky mirror
    var dark = CK.mat(0x2a2d33, { r: 0.42, m: 0.9, kind: 'metal', sc: 7, bump: 0.8, vary: 0.6, rough: 0.5 });
    var bronze = CK.mat(0x96703e, { r: 0.34, m: 1.0, kind: 'metal', sc: 8, bump: 0.6, vary: 0.5, rough: 0.45, env: 1.2 });
    var wrap = CK.mat(0x3a2418, { r: 0.8, kind: 'leather', sc: 18, bump: 1.2, vary: 0.6, rough: 0.4 });
    var bs = new THREE.Group(); bs.rotation.y = -PI / 2; bs.position.set(0.025, 0.16, 0); g.add(bs);   // blade space: x = across (edge +), y = along
    // every static part is merged per material (BS in blade space, GB in grip space): ~8 draw calls instead of ~35
    var BS = new CK.Batch(bs), GB = new CK.Batch(g);
    function ext(shape, depth, bevel, m, segs) { var eg = new THREE.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: segs || 3, curveSegments: 18 }); eg.translate(0, 0, -depth / 2); eg.deleteAttribute('uv'); eg.computeVertexNormals(); BS.add(eg, m); }
    // main blade: curved edge, serrated back
    var sh = new THREE.Shape(); sh.moveTo(-0.14, 0); sh.lineTo(0.17, 0);
    sh.bezierCurveTo(0.24, 0.45, 0.27, 1.1, 0.22, 1.5); sh.quadraticCurveTo(0.17, 1.82, 0.04, 1.98);
    sh.quadraticCurveTo(-0.08, 1.8, -0.15, 1.58);
    for (var t = 1.48; t > 0.4; t -= 0.2) { sh.lineTo(-0.175, t - 0.03); sh.lineTo(-0.15, t - 0.11); }   // round 8: five low teeth (13 sharp ones flashed sky light in stripes)
    sh.lineTo(-0.15, 0.22); sh.lineTo(-0.14, 0);
    ext(sh, 0.036, 0.016, steel, 4);
    // darker spine plate riding the back third
    var sp = new THREE.Shape(); sp.moveTo(-0.15, 0.05); sp.lineTo(-0.04, 0.05); sp.quadraticCurveTo(-0.02, 0.9, -0.08, 1.62); sp.quadraticCurveTo(-0.12, 1.6, -0.155, 1.55); sp.lineTo(-0.155, 0.05);
    ext(sp, 0.05, 0.01, dark, 2);
    // fuller channel + rune diamonds on both faces
    var fu = new THREE.Shape(); fu.moveTo(0.0, 0.22); fu.lineTo(0.05, 0.22); fu.quadraticCurveTo(0.08, 0.9, 0.06, 1.42); fu.lineTo(0.03, 1.5); fu.quadraticCurveTo(0.0, 0.9, 0.0, 0.22);
    ext(fu, 0.052, 0.004, dark, 1);
    // round 8: four small runes set into the fuller (six big ones read as a blue-and-white checker strip at play distance)
    for (var r = 0; r < 4; r++) {
      var y = 0.42 + r * 0.26, rx = 0.03 + Math.sin(r * 0.6) * 0.006, d = new THREE.Shape(); d.moveTo(rx, y - 0.036); d.lineTo(rx + 0.012, y); d.lineTo(rx, y + 0.036); d.lineTo(rx - 0.012, y); d.closePath();
      ext(d, 0.06, 0.002, M.glow, 1);
    }
    // glowing edge line following the curve
    var ec = new THREE.CatmullRomCurve3([[0.172, 0.02], [0.215, 0.4], [0.245, 0.85], [0.252, 1.2], [0.222, 1.5], [0.17, 1.78], [0.045, 1.97]].map(function (p) { return new V3(p[0] + 0.019, p[1], 0); }));
    BS.add(new THREE.TubeGeometry(ec, 64, 0.0055, 6, false), M.glow);   // a thin honed line, not a neon strip (round 8)
    var sc = new THREE.CatmullRomCurve3([[-0.15, 0.25], [-0.15, 0.9], [-0.155, 1.5], [-0.09, 1.78]].map(function (p) { return new V3(p[0], p[1], 0); }));
    BS.add(new THREE.TubeGeometry(sc, 24, 0.027, 8, false), dark);   // spine rod covers the teeth roots
    // winged guard with a storm crystal
    var gw = new THREE.Shape(); gw.moveTo(0, -0.04); gw.quadraticCurveTo(0.16, -0.06, 0.3, 0.06); gw.quadraticCurveTo(0.2, 0.03, 0.12, 0.07); gw.quadraticCurveTo(0.22, 0.12, 0.26, 0.2); gw.quadraticCurveTo(0.12, 0.12, 0, 0.06); gw.closePath();
    [1, -1].forEach(function (s2) { var wg = new THREE.ExtrudeGeometry(gw, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 14 }); wg.translate(0, 0, -0.035); wg.scale(s2, 1, 1); wg.deleteAttribute('uv'); wg.computeVertexNormals(); BS.add(wg, bronze, 0, -0.02, 0); });
    BS.add(new THREE.CylinderGeometry(0.07, 0.085, 0.12, 14).rotateX(PI / 2), bronze);
    BS.add(new THREE.OctahedronGeometry(0.05, 1), M.glow, 0, 0, 0, 0, 0, 0, [1, 1.35, 1.9]);
    [-1, 1].forEach(function (s2) { BS.add(new THREE.TorusGeometry(0.058, 0.01, 8, 24), bronze, 0, 0, s2 * 0.062); });
    BS.done();
    // grip, wraps, pommel
    GB.add(new THREE.CylinderGeometry(0.03, 0.033, 0.5, 12).translate(0, -0.12, 0), wrap);
    for (var w = 0; w < 7; w++) GB.add(new THREE.TorusGeometry(0.034, 0.007, 6, 16), dark, 0, 0.08 - w * 0.065, 0, PI / 2 + 0.25, 0, 0);
    GB.add(new THREE.CylinderGeometry(0.045, 0.03, 0.06, 12), bronze, 0, -0.38, 0);
    GB.add(new THREE.ConeGeometry(0.035, 0.13, 10), bronze, 0, -0.47, 0, PI, 0, 0);
    GB.add(new THREE.SphereGeometry(0.026, 12, 10), M.glow, 0, -0.395, 0.04);
    GB.add(new THREE.SphereGeometry(0.026, 12, 10), M.glow, 0, -0.395, -0.04); GB.done();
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
    CK.fill.on = true; var R = buildHunter(scene, {}); CK.fill.on = false;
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

    /* friendly-fire filter: tamed animals (a.tamed, see tame.js) are never hit. If the nearest hit along the segment is
       a tamed animal, its colliders are skipped and the segment is tested again, so a wild target behind it still counts. */
    H.friendly = function (a) { return !!(a && a.tamed); };
    H.hitTest = function (target, a, b, r, skip) {
      var h = target.hitSegment(a, b, r, skip);
      if (!h || !(h.mon && h.mon.tamed)) return h;
      var sk = {}; if (skip) for (var k in skip) sk[k] = skip[k];
      for (var n = 0; n < 4 && h && h.mon && h.mon.tamed; n++) { sk[h.c.id] = true; if (h.wound) sk['w' + h.wound.id] = true; h = target.hitSegment(a, b, r, sk); }
      return h && h.mon && h.mon.tamed ? null : h;
    };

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
        var hit = monster && H.hitTest(monster, b.prev, b.pos, 0.25);
        if (hit) { b.on = false; b.m.visible = false; if (H.onHit) H.onHit(hit, 9 * H.casterMul(), 'bolt'); return; }
        if (b.pos.y < DW.height(b.pos.x, b.pos.z) || b.life <= 0) { b.on = false; b.m.visible = false; DW.fx.burst(b.pos, 8, 4, 0x7df9ff, 0.3, 0.1, 6); }
      });
    }

    /* ------------------------------------------------ per frame
       io: { input, camYaw, aimPoint, focus, monster, wound (nearest wound in reach or null) } */
    H.update = function (dt, io) {
      if (!H.hemi) scene.traverse(function (o) { if (o.isHemisphereLight) H.hemi = o; });
      if (H.hemi) CK.fill.value.copy(H.hemi.color).multiplyScalar(H.hemi.intensity * 0.32);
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
            var hit = H.hitTest(io.monster, pts[p], pts[p + 1], 0.35, H.hitSet);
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
      R2.blinkT -= dt; if (R2.blinkT <= 0) { R2.blinkOn = 0.12; R2.blinkT = 2.2 + Math.random() * 4; } R2.blinkOn -= dt; R2.lidShut.visible = R2.blinkOn > 0 || H.state === 'dead';
      R2.root.position.copy(H.pos); R2.root.rotation.y = H.yaw;
      H.phase += dt * (sp > 0.2 ? 2.4 + sp * 1.05 : 0);
      var amp = Math.min(1, sp / 5) * (H.sprinting ? 1.25 : 0.85), s = Math.sin(H.phase), c = Math.cos(H.phase);
      var ride = H.riding, st = H.state;
      // motion-captured stride while moving on foot; wM fades it in from the old idle stance (round 9)
      var G = st === 'move' && !ride ? gaitPose(sp, H.phase) : null, wM = G ? Math.max(0, Math.min(1, (sp - 0.25) / 1.3)) : 0; if (G) wM = wM * wM * (3 - 2 * wM);
      function mixG(v, g) { return wM > 0 ? v + (g - v) * wM : v; }
      // body
      var bodyY = 0.95 + Math.abs(c) * 0.05 * amp - (st === 'charge' ? 0.08 : 0), bodyRx = (H.sprinting ? 0.26 : 0.13 * amp), bodyRz = 0;
      if (st === 'dodge') { var k = Math.min(1, H.st0 / 0.5); bodyRx = ease(k) * PI * 2; bodyY = 0.95 - Math.sin(k * PI) * 0.45; }
      if (st === 'down') { var kd = Math.min(1, H.st0 / 0.25), up = H.st0 > 0.85 ? Math.min(1, (H.st0 - 0.85) / 0.4) : 0; bodyRx = -1.45 * kd * (1 - up); bodyY = 0.95 - 0.7 * kd * (1 - up); }
      if (st === 'dead') { bodyRx = -1.5 * Math.min(1, H.st0 / 0.4); bodyY = 0.95 - 0.72 * Math.min(1, H.st0 / 0.4); }
      if (st === 'hurt') bodyRx = -0.35 * Math.sin(Math.min(1, H.st0 / 0.45) * PI);
      if (st === 'gather' || st === 'carve') { bodyRx = 0.7 * Math.sin(Math.min(1, H.st0 / 0.7) * PI); bodyY = 0.95 - 0.3 * Math.sin(Math.min(1, H.st0 / 0.7) * PI); }
      if (st === 'attack' && H.move && H.weapon === 'cleaver') { var hk = H.move.t - H.move.mv.swing; if (hk > -0.12 && hk < 0.3) { var hs = Math.sin(Math.min(1, (hk + 0.12) / 0.42) * PI); bodyY -= 0.06 * hs; bodyRx += 0.12 * hs; } }
      if (ride) { bodyY = 0.95; bodyRx = 0.12; }
      if (G) { bodyY = mixG(bodyY, 0.95 + G.py * 0.85 - (H.drawn && H.weapon === 'cleaver' ? 0.02 : 0)); bodyRx = mixG(bodyRx, G.lean * 0.8); }
      R2.body.position.y = K.damp(R2.body.position.y, bodyY, st === 'dodge' ? 40 : 14, dt);
      R2.body.rotation.x = st === 'dodge' ? bodyRx : K.damp(R2.body.rotation.x, bodyRx, 12, dt);
      R2.body.rotation.z = bodyRz;
      // legs
      var idl0 = sp < 0.3 && st === 'move' && !ride ? 1 : 0;
      var lL = -s * 0.85 * amp - idl0 * 0.04, lR = s * 0.85 * amp + idl0 * 0.1, kL = Math.max(0, -c) * 1.1 * amp + 0.05, kR = Math.max(0, c) * 1.1 * amp + 0.05 + idl0 * 0.12;
      if (st === 'charge') { lL = -0.35; lR = 0.45; kL = 0.5; kR = 0.25; }
      if (st === 'attack' && H.move && H.move.t > H.move.mv.swing) { lL = -0.55; lR = 0.4; kL = 0.6; kR = 0.2; }
      if (st === 'dodge') { lL = lR = -1.4; kL = kR = 2.0; }
      if (st === 'down' || st === 'dead') { lL = -0.3; lR = 0.1; kL = 0.5; kR = 0.2; }
      if (ride) { lL = lR = -1.25; kL = kR = 1.55; }
      if (G) { lL = mixG(lL, -G.hipL - bodyRx); lR = mixG(lR, -G.hipR - bodyRx);   // capture angles are against the vertical; the thighs hang from the leaning pelvis
        kL = mixG(kL, G.knL * 0.95); kR = mixG(kR, G.knR * 0.95); }
      var lgD = G ? 45 : 20;
      R2.legL.hp.rotation.x = K.damp(R2.legL.hp.rotation.x, lL, lgD, dt); R2.legR.hp.rotation.x = K.damp(R2.legR.hp.rotation.x, lR, lgD, dt);
      R2.legL.kn.rotation.x = K.damp(R2.legL.kn.rotation.x, kL, lgD, dt); R2.legR.kn.rotation.x = K.damp(R2.legR.kn.rotation.x, kR, lgD, dt);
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
        // relaxed hang (slightly out and back from the armour, breathing), counter-swing with bent elbows when running
        var brA = Math.sin(H.t * 1.7) * 0.015;
        aR = [-s * 0.75 * amp + 0.05 * (1 - amp) + brA, 0.12, -0.2 + 0.08 * amp]; aL = [s * 0.75 * amp + 0.02 * (1 - amp) + brA, -0.12, 0.19 - 0.08 * amp];
        if (ride) { aR = [-0.9, 0, -0.15]; aL = [-0.9, 0, 0.15]; }
        if (st === 'potion') { aR = [-2.3, 0.3, 0]; }
        if (st === 'down' || st === 'dead') { aR = [-2.6, 0, -0.5]; aL = [-2.6, 0, 0.5]; }
        if (G) { aR[0] = mixG(aR[0], -G.shR * 0.85 + 0.06); aL[0] = mixG(aL[0], -G.shL * 0.85 + 0.03); }
        R2.armR.el.rotation.x = K.damp(R2.armR.el.rotation.x, ride ? -0.8 : st === 'potion' ? -1.8 : mixG(-0.32 - 0.85 * amp + Math.max(0, s) * 0.3 * amp, -G_(G, 'elR') * 0.9), G ? 30 : 12, dt); R2.armL.el.rotation.x = K.damp(R2.armL.el.rotation.x, ride ? -0.8 : mixG(-0.28 - 0.85 * amp + Math.max(0, -s) * 0.3 * amp, -G_(G, 'elL') * 0.9), G ? 30 : 12, dt);
      }
      var la = inHands ? 40 : 12;
      R2.armR.sh.rotation.set(K.damp(R2.armR.sh.rotation.x, aR[0], la, dt), K.damp(R2.armR.sh.rotation.y, aR[1], la, dt), K.damp(R2.armR.sh.rotation.z, aR[2], la, dt));
      R2.armL.sh.rotation.set(K.damp(R2.armL.sh.rotation.x, aL[0], la, dt), K.damp(R2.armL.sh.rotation.y, aL[1], la, dt), K.damp(R2.armL.sh.rotation.z, aL[2], la, dt));
      // chest twist + head look
      var twist = inHands && H.weapon === 'cleaver' ? -cur.wry * 0.35 : -s * 0.08 * amp;
      if (G && !(inHands && H.weapon === 'cleaver')) twist = mixG(twist, -G.yaw * 1.5);   // shoulders counter the pelvis
      R2.chest.rotation.y = K.damp(R2.chest.rotation.y, twist, 20, dt);
      R2.chest.rotation.x = K.damp(R2.chest.rotation.x, st === 'attack' && H.move ? Math.max(-0.1, Math.min(0.3, (cur.wrx - 1) * 0.12)) : 0, 14, dt);
      R2.cape.rotation.x = K.damp(R2.cape.rotation.x, 0.12 + Math.min(0.9, sp * 0.085) + Math.sin(H.t * 3) * 0.03, 6, dt);
      // weight: idle breathing, hips counter-rotate the shoulders, a dip on heavy swings, head steadies against the bob
      var idle = sp < 0.3 && st === 'move' && !ride ? 1 : 0, br = Math.sin(H.t * 1.7);
      R2.body.rotation.y = K.damp(R2.body.rotation.y, ride ? 0 : (G ? G.yaw * wM + (inHands && H.weapon === 'cleaver' ? -twist * 0.6 : 0) : -twist * 0.6 + (st === 'attack' && H.move ? -cur.wry * 0.18 : 0)), G ? 25 : 10, dt);
      // contrapposto at rest (weight on the left leg, hip dropped), pelvis roll + lateral sway over the planted foot when moving
      R2.body.rotation.z = K.damp(R2.body.rotation.z, ride || st === 'dodge' ? 0 : mixG(-c * 0.06 * amp + idle * 0.035, G_(G, 'roll')), G ? 25 : 10, dt);
      R2.body.position.x = K.damp(R2.body.position.x, ride || st === 'dodge' ? 0 : mixG(s * 0.025 * amp + idle * 0.025, G_(G, 'sideX')), G ? 25 : 10, dt);
      // plant the feet: drop (or lift) the pelvis so the lower sole touches the ground while running (round 9)
      if (G && H.grounded && wM > 0) {
        R2.root.updateMatrixWorld(true); FT.set(0, -0.496, 0.03); var fyL = R2.legL.kn.localToWorld(FT).y; FT.set(0, -0.496, 0.03); var fyR = R2.legR.kn.localToWorld(FT).y;
        var off = Math.max(-0.15, Math.min(0.3, Math.min(fyL, fyR) - R2.root.position.y - 0.01)); R2.body.position.y -= off * wM;
      }
      R2.chest.rotation.z = K.damp(R2.chest.rotation.z, ride ? 0 : -R2.body.rotation.z * 0.8, 10, dt);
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
    /* LOOK: a heavy flightless runner, umber plumage with darker barred back and buff belly, shaggy hair-like feathers
       hanging from the flanks, bare blue-grey face skin, a keratin casque and hooked beak, wet amber eyes, scaled legs
       with three clawed toes. Saddle: tooled leather seat, woven blanket, girth strap with bronze buckle, stirrups. */
    var E = CK.E, C = CK.C, DS = THREE.DoubleSide, hi = CK.tier() === 'high', lo = CK.tier() === 'low';
    CK.fill.on = true;   // switched off again once the Skiprunner's materials are made (see Mt below)
    var Mt = {
      plume: CK.mat(0x5c4836, { r: 0.85, kind: 'feather', sc: 3.2, bump: 1.6, vary: 0.9, rough: 0.15 }),
      plumeD: CK.mat(0x2e2620, { r: 0.8, kind: 'feather', sc: 3.6, bump: 1.6, vary: 0.95, rough: 0.15, side: DS }),
      belly: CK.mat(0xa58a66, { r: 0.9, kind: 'feather', sc: 3.6, bump: 1.2, vary: 0.7, rough: 0.1 }),
      face: CK.mat(0x56646c, { r: 0.5, kind: 'skin', sc: 14, bump: 0.6, vary: 0.4, rough: 0.3 }),
      legS: CK.mat(0x6e6452, { r: 0.55, kind: 'scale', sc: 9, bump: 1.4, vary: 0.6, rough: 0.35 }),
      horn: CK.mat(0xb9a47c, { r: 0.38, kind: 'horn', sc: 9, bump: 0.6, vary: 0.6, rough: 0.35 }),
      claw: CK.mat(0x2a241e, { r: 0.3, kind: 'horn', sc: 12, bump: 0.4 }),
      eye: CK.eyeMat({ e: 0x3a1800, ei: 0.5, spec: 1.0 }),
      saddle: CK.mat(0x5e3d28, { r: 0.55, kind: 'leather', sc: 6, bump: 1.0, vary: 0.6, rough: 0.5 }),
      strap: CK.mat(0x2c211a, { r: 0.55, kind: 'leather', sc: 8, bump: 1.0, vary: 0.5, rough: 0.5, side: DS }),
      trim: CK.mat(0x8a6638, { r: 0.35, m: 0.9, kind: 'metal', sc: 8, bump: 0.5, vary: 0.45, rough: 0.4 }),
      blanket: CK.mat(0x6a2a1c, { r: 0.92, kind: 'cloth', sc: 3, bump: 0.8, vary: 0.6, rough: 0.15, side: DS })
    }; CK.fill.on = false;
    var rnd = function (a, b) { return CK.hash(a, b, 911); };
    function tintY(g, y0, y1, lo, hi) { var p = g.attributes.position, c = g.attributes.color; for (var i = 0; i < p.count; i++) { var f = Math.max(0, Math.min(1, (p.getY(i) - y0) / (y1 - y0))); f = f * f * (3 - 2 * f); var bar = 1 - 0.18 * f * Math.max(0, Math.sin(p.getZ(i) * 26 + Math.sin(p.getX(i) * 9) * 1.5)); for (var k = 0; k < 3; k++) c.array[i * 3 + k] *= (lo[k] + (hi[k] - lo[k]) * f) * bar; } c.needsUpdate = true; return g; }
    /* contour feather vane: a small curved, tapered blade lying on the surface (base at b, running along unit d, surface
       normal n), raised rachis, darker root and lighter tip in the vertex colour, so overlapping rows read as shingled
       plumage instead of a smooth skin. Returns geometry in the caller's space (for a Batch). */
    function vane(b, d, n, len, wid, lift, k) {
      var sd = new V3().crossVectors(d, n).normalize(), P = [], Cc = [], I = [], NL = 4, tn = 0.8 + 0.34 * rnd(k, 77);   // per-feather tone: mottled, not banded
      for (var i = 0; i <= NL; i++) {
        var u = i / NL, w = wid * Math.sin(PI * (0.18 + 0.82 * u)) * (1 - 0.35 * u), up = lift * u * u + 0.004 * Math.sin(PI * u), sh = (0.78 + 0.24 * u + (rnd(k, i) - 0.5) * 0.1) * tn;
        var c = new V3().copy(b).addScaledVector(d, len * u).addScaledVector(n, up);
        [-1, 0, 1].forEach(function (j) { var q = c.clone().addScaledVector(sd, j * w).addScaledVector(n, j ? -0.006 : 0.003); P.push(q.x, q.y, q.z); var s2 = j ? sh * 0.88 : sh; Cc.push(s2, s2 * 0.97, s2 * 0.93); });
      }
      for (i = 0; i < NL; i++) for (var j = 0; j < 2; j++) { var a = i * 3 + j, bb = a + 1, cc = a + 3, dd = cc + 1; I.push(a, cc, bb, bb, cc, dd); }
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); g.setIndex(I); g.computeVertexNormals();
      var nn = g.attributes.normal; if (nn.getX(4) * n.x + nn.getY(4) * n.y + nn.getZ(4) * n.z < 0) { for (i = 0; i < I.length; i += 3) { var t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } g.setIndex(I); g.computeVertexNormals(); }
      return g;
    }
    var root = new THREE.Group(); scene.add(root);
    var body = new THREE.Group(); body.position.y = 1.5; root.add(body);
    var BB = new CK.Batch(body);
    // one fused body; the dark barred back and the buff belly are baked into its vertex colours (no seams between parts)
    BB.add(tintY(CK.sculpt([E(0, 0, 0, 0.5, 0.47, 0.8), E(0, -0.04, 0.42, 0.42, 0.42, 0.45), E(0, 0.06, -0.52, 0.42, 0.4, 0.48), C([0, 0.1, 0.5], [0, 0.3, 0.78], 0.25, 0.2), E(0, 0.1, -0.9, 0.24, 0.22, 0.3)], 32, 0.7), -0.4, 0.35, [1.55, 1.45, 1.3], [0.5, 0.46, 0.44]), Mt.plume);
    // shaggy, hair-like flank and rump plumage (flattened tapering strands, merged into the body batch)
    var NSH = hi ? 30 : lo ? 12 : 20;
    for (var q = 0; q < NSH; q++) {
      var sd = q % 2 ? 1 : -1, zq = 0.62 - (Math.floor(q / 2) / (NSH / 2)) * 1.5, ex = Math.sqrt(Math.max(0.05, 1 - Math.pow(zq / 0.95, 2))), by = 0.02 + rnd(q, 1) * 0.14;
      var bx = sd * 0.47 * ex, ln = 0.32 + rnd(q, 2) * 0.22 + (zq < -0.3 ? 0.15 : 0);
      BB.add(CK.tube([[bx * 0.92, by, zq], [bx * 1.1, by - ln * 0.45, zq - 0.06], [bx * 1.06, by - ln, zq - 0.16 - rnd(q, 3) * 0.08]], 0.06, 0.008, { seg: 6, rad: 5, flat: 0.3, pow: 0.8 }), q % 3 ? Mt.plumeD : Mt.plume);
    }
    // saddle: blanket draped over the back, tooled seat with pommel and cantle, girth strap + buckle, stirrups
    BB.add(CK.plate(0.95, 0.62, 0.014, 0.44, 0), Mt.blanket, 0, 0.47, 0.04, -PI / 2, 0, 0);
    BB.add(CK.plate(0.97, 0.03, 0.016, 0.445, 0), Mt.trim, 0, 0.47, 0.35, -PI / 2, 0, 0);
    BB.add(CK.sculpt([E(0, 0.5, 0.02, 0.22, 0.07, 0.3), E(0, 0.57, -0.24, 0.2, 0.09, 0.06), E(0, 0.58, 0.27, 0.08, 0.1, 0.06), E(0.17, 0.46, 0.02, 0.07, 0.12, 0.26), E(-0.17, 0.46, 0.02, 0.07, 0.12, 0.26)], 26, 0.6), Mt.saddle);
    BB.add(CK.band(0.53, 0.5, 0.07, 0.04, 28), Mt.strap, 0, -0.02, 0.18, PI / 2, 0, 0);
    BB.add(CK.band(0.34, 0.3, 0.05, 0.06, 20), Mt.strap, 0, 0.12, 0.62, PI / 2 + 0.5, 0, 0);
    [-1, 1].forEach(function (s) {
      BB.add(CK.rbox(0.06, 0.07, 0.02, 0.008), Mt.trim, s * 0.5, 0.0, 0.18, 0, s * PI / 2, 0);
      BB.add(CK.tube([[s * 0.2, 0.48, 0.05], [s * 0.36, 0.3, 0.07], [s * 0.42, 0.02, 0.08], [s * 0.42, -0.18, 0.08]], 0.016, 0.016, { seg: 10, rad: 4, flat: 0.35 }), Mt.strap);
      BB.add(CK.tube([[s * 0.42, -0.18, 0.04], [s * 0.45, -0.3, 0.02], [s * 0.45, -0.32, 0.14], [s * 0.42, -0.18, 0.12]], 0.012, 0.012, { seg: 10, rad: 5, closed: true }), Mt.trim);
    });
    BB.done();
    var neck = [], prev = body, npos = [[0, 0.25, 0.7], [0, 0.32, 0.12], [0, 0.32, 0.1]];
    npos.forEach(function (p, i) {
      var g = new THREE.Group(); g.position.set(p[0], p[1], p[2]); prev.add(g);
      var nx = npos[i + 1] || [0, 0.36, 0.06], r = 0.19 - i * 0.03, NB = new CK.Batch(g);
      // smooth tapering core (radius runs straight into the next segment) + a joint ball hidden under the feathers, no mid bulge
      NB.add(CK.sculpt([C([0, -0.04, -0.02], [nx[0], nx[1], nx[2]], r * 0.86, r * 0.76), E(0, 0, -0.025, r * 0.86, r * 0.72, r * 0.84)], 18, 0.4), Mt.plume);
      // shingled contour feathers: many small vanes pointing down the neck, rows staggered per feather (no ring lines),
      // each overlapping the row below and the joint, toned per feather so the neck reads as mottled plumage
      var A0 = new V3(0, -0.04, -0.02), ax = new V3(nx[0], nx[1], nx[2]).sub(A0), aL = ax.length(), u1 = new V3(1, 0, 0), u2, NF = lo ? 8 : hi ? 15 : 12, NR = lo ? 3 : hi ? 5 : 4;
      ax.normalize(); u2 = new V3().crossVectors(ax, u1).normalize();
      for (var rw = 0; rw < NR; rw++) for (var f = 0; f < NF; f++) {
        var fk = i * 50 + rw * 17 + f, t = Math.min(1.02, (rw + 0.55 + (rnd(fk, 6) - 0.5) * 0.7) / NR), an = (f + (rw & 1) * 0.5) / NF * PI * 2 + (rnd(fk, 4) - 0.5) * 0.4;
        var rn = new V3().addScaledVector(u1, Math.sin(an)).addScaledVector(u2, Math.cos(an)), back = Math.max(0, -rn.z), rr = r * (1 - 0.14 * t) * (1 + 0.2 * back);
        var fb = A0.clone().addScaledVector(ax, aL * t).addScaledVector(rn, rr * 0.94);
        NB.add(vane(fb, ax.clone().negate(), rn, aL * (1.5 / NR) * (0.85 + rnd(i, f + rw * 9) * 0.3), r * (0.27 + 0.06 * rnd(f, rw)), r * 0.12, i * 99 + rw * 31 + f), (rnd(fk, 8) < 0.04) ? Mt.plumeD : Mt.plume);
      }
      if (i === 0) for (var k = 0; k < (lo ? 4 : 8); k++) { var aa = (k / 8 - 0.5) * 2.6 + PI; NB.add(CK.tube([[Math.sin(aa) * r * 0.85, 0.12, Math.cos(aa) * r * 0.85], [Math.sin(aa) * r * 1.2, -0.05, Math.cos(aa) * r * 1.2 - 0.03], [Math.sin(aa) * r * 1.15, -0.22, Math.cos(aa) * r * 1.1 - 0.06]], 0.05, 0.008, { seg: 5, rad: 5, flat: 0.3 }), Mt.plumeD); }
      NB.done(); neck.push(g); prev = g;
    });
    var headG = new THREE.Group(); headG.position.set(0, 0.36, 0.06); prev.add(headG);
    var HB = new CK.Batch(headG);
    HB.add(CK.sculpt([E(0, 0, 0.0, 0.11, 0.12, 0.14), E(0, -0.03, 0.1, 0.085, 0.085, 0.1), E(0, -0.08, 0.04, 0.07, 0.05, 0.1), E(0.07, 0.04, 0.06, 0.04, 0.03, 0.05), E(-0.07, 0.04, 0.06, 0.04, 0.03, 0.05)], 28, 0.7), Mt.face);
    HB.add(CK.sculpt([E(0, 0.02, -0.07, 0.125, 0.13, 0.12), E(0, -0.08, -0.06, 0.1, 0.1, 0.1)], 20, 0.5), Mt.plume);
    HB.add(CK.tube([[0, -0.0, 0.12], [0, -0.01, 0.26], [0, -0.04, 0.37], [0, -0.1, 0.42]], 0.062, 0.006, { seg: 12, rad: 9, pow: 0.7 }), Mt.horn);
    HB.add(CK.tube([[0, -0.07, 0.1], [0, -0.08, 0.24], [0, -0.075, 0.34]], 0.045, 0.008, { seg: 8, rad: 8 }), Mt.horn);
    HB.add(CK.sculpt([E(0, 0.13, 0.03, 0.03, 0.11, 0.12, -0.5, 0, 0), E(0, 0.07, 0.1, 0.035, 0.05, 0.07)], 20, 0.5), Mt.horn);
    var eyeShut = [];
    [-1, 1].forEach(function (s) {
      // bird eye: big amber iris almost filling the opening, round pupil, wet cornea, a bare fleshy lid ring and a low brow
      var ey = CK.eye(HB, { at: [s * 0.082, 0.037, 0.066], dir: [s * 0.93, 0.06, 0.36], r: 0.027, pupil: 'round', iris: 0xc8801e, sclera: 0x3a2412, ia: 1.02, bulge: 0.07,
        w: 0.9, hu: 0.66, hl: 0.6, tilt: s * 0.05, lidT: 0.17, eyeM: Mt.eye, lidM: Mt.face, browM: null });
      eyeShut.push(ey.closed);
      // dark bare periocular skin: a flat lens around the eye, so at 15-25 m (where the eyeball is ~1 px) the eye still reads
      HB.add(new THREE.SphereGeometry(1, 14, 8), Mt.claw, s * 0.078, 0.037, 0.064, 0, -s * 0.37, 0, [0.011, 0.043, 0.056]);
      HB.add(CK.tube([[s * 0.052, 0.07, 0.015], [s * 0.078, 0.066, 0.058], [s * 0.079, 0.058, 0.094]], 0.012, 0.006, { seg: 8, rad: 6, flat: 0.7 }), Mt.face);   // low brow, sunk into the skull (no floating flap)
      HB.add(CK.tube([[s * 0.09, -0.06, 0.12], [s * 0.1, -0.02, 0.0], [s * 0.1, 0.04, -0.05]], 0.009, 0.009, { seg: 8, rad: 4 }), Mt.strap);
    });
    for (var c = 0; c < (lo ? 3 : 6); c++) { var cx = (c - 2.5) * 0.025; HB.add(CK.tube([[cx, 0.08, -0.08], [cx * 1.6, 0.13 - c * 0.005, -0.22], [cx * 2.2, 0.08 - c * 0.02, -0.4 - (c % 2) * 0.06]], 0.022, 0.004, { seg: 6, rad: 4, flat: 0.4 }), Mt.plumeD); }
    HB.done();
    var tail = new THREE.Group(); tail.position.set(0, 0.15, -0.8); body.add(tail);
    var TL = new CK.Batch(tail);
    for (c = 0; c < (lo ? 5 : 9); c++) { var ta = (c / ((lo ? 5 : 9) - 1) - 0.5) * 1.1, L2 = 0.75 + (1 - Math.abs(ta)) * 0.35; TL.add(CK.tube([[Math.sin(ta) * 0.08, 0, 0], [Math.sin(ta) * 0.3, -0.06, -L2 * 0.45], [Math.sin(ta) * 0.48, -0.22, -L2]], 0.07, 0.012, { seg: 8, rad: 5, flat: 0.22 }), c % 2 ? Mt.plume : Mt.plumeD); }
    TL.done();
    var wings = [-1, 1].map(function (s) {
      var w = new THREE.Group(); w.position.set(s * 0.5, 0.15, 0.05); body.add(w);
      var WB = new CK.Batch(w);
      WB.add(CK.sculpt([E(s * 0.03, -0.08, -0.05, 0.07, 0.17, 0.3), E(s * 0.03, -0.14, -0.3, 0.06, 0.12, 0.22)], 18, 0.5), Mt.plumeD);
      for (var k = 0; k < (lo ? 3 : 6); k++) WB.add(CK.tube([[s * 0.06, -0.12 - k * 0.02, -0.05 - k * 0.06], [s * 0.08, -0.25 - k * 0.02, -0.4 - k * 0.04], [s * 0.07, -0.38 - k * 0.01, -0.68 - k * 0.03]], 0.045, 0.006, { seg: 6, rad: 4, flat: 0.25 }), k % 2 ? Mt.plume : Mt.plumeD);
      WB.done(); return w;
    });
    var legs = [-1, 1].map(function (s) {
      var th = new THREE.Group(); th.position.set(s * 0.28, -0.2, 0.08); body.add(th);
      var LB = new CK.Batch(th);
      LB.add(CK.sculpt([C([0, 0.05, 0], [0, -0.5, 0.0], 0.2, 0.11), E(0, -0.16, 0.03, 0.2, 0.3, 0.22), E(s * 0.03, -0.2, -0.05, 0.17, 0.26, 0.2)], 24, 0.6), Mt.plume);
      for (var k = 0; k < (lo ? 3 : 6); k++) LB.add(CK.tube([[s * 0.17, -0.25 - (k % 3) * 0.06, 0.1 - k * 0.05], [s * 0.21, -0.42 - (k % 3) * 0.04, 0.06 - k * 0.05], [s * 0.19, -0.58 - rnd(k, 9 + s) * 0.08, 0.02 - k * 0.05]], 0.04, 0.006, { seg: 5, rad: 4, flat: 0.3 }), Mt.plumeD);
      LB.done();
      var kn = new THREE.Group(); kn.position.y = -0.55; th.add(kn);
      var KB = new CK.Batch(kn);
      KB.add(CK.sculpt([C([0, 0.03, 0], [0, -0.72, 0], 0.075, 0.05), E(0, -0.1, -0.02, 0.085, 0.13, 0.085), E(0, -0.72, 0, 0.06, 0.055, 0.06)], 20, 0.5), Mt.legS);
      KB.add(CK.tube([[0, -0.3, -0.05], [0, -0.33, -0.1], [0, -0.3, -0.14]], 0.022, 0.003, { seg: 5, rad: 5 }), Mt.claw);
      KB.done();
      var ft = new THREE.Group(); ft.position.y = -0.72; kn.add(ft);
      var FB = new CK.Batch(ft);
      [-0.42, 0, 0.42].forEach(function (a) {
        var dx = Math.sin(a), dz = Math.cos(a), L3 = a ? 0.24 : 0.3;
        FB.add(CK.tube([[0, -0.01, 0.0], [dx * L3 * 0.45, -0.05, dz * L3 * 0.45], [dx * L3, -0.06, dz * L3]], 0.045, 0.03, { seg: 8, rad: 7 }), Mt.legS);
        FB.add(CK.tube([[dx * (L3 - 0.01), -0.05, dz * (L3 - 0.01)], [dx * (L3 + 0.05), -0.05, dz * (L3 + 0.05)], [dx * (L3 + 0.09), -0.09, dz * (L3 + 0.09)]], 0.026, 0.003, { seg: 6, rad: 6, pow: 0.8 }), Mt.claw);
      });
      FB.add(CK.tube([[0, -0.02, 0], [0, -0.05, -0.1], [0, -0.09, -0.14]], 0.025, 0.003, { seg: 5, rad: 5 }), Mt.claw);
      FB.done();
      return { th: th, kn: kn, ft: ft };
    });
    // one skinned mesh per material for the whole bird (rig groups are the bones; animation code unchanged)
    var bb = [body, headG, tail].concat(neck, wings); legs.forEach(function (l) { bb.push(l.th, l.kn, l.ft); });
    CK.skinRig(root, bb);
    // shut lids (blinks): one small mesh on the head bone, shown for a few frames every few seconds
    var lidShut = new THREE.Mesh(CK.merge(eyeShut.map(function (g) { return { g: g, M: new THREE.Matrix4() }; })), Mt.face); lidShut.visible = false; headG.add(lidShut);
    var blinkT = 2, blinkOn = 0;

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
      blinkT -= dt; if (blinkT <= 0) { blinkOn = 0.13; blinkT = 2 + Math.random() * 4.5; } blinkOn -= dt; lidShut.visible = blinkOn > 0;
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
