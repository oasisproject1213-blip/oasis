/* CROWNLANDS woods: tens of thousands of trees over a 3 km realm. Grown from the kit's Forest (os/kit/forest.js) with
   the far pictures kept on the graphics card for good, near trees picked from a grid of cells, snow in the north and
   leaves that glow in the Glimmerwood. Needs lib/ez-tree/ez-tree.js (MIT, Daniel Greenheck).
     CL.Woods(scene, renderer, {kinds, spots: [x, z, kind, scale, ...], height, near, mid, far, seed, solid(x, z, r)}).then(f)
     f.update(dt, camera)     f.count */
(function () {
  'use strict';
  var O = window.OASIS = window.OASIS || {}, K = O.Kit = O.Kit || {}, T = window.THREE, CL = window.CL, SIDES = 8, CELL = 256, CW = 48;
  var TIER = { low: .45, medium: .7, high: 1, ultra: 1.5 };

  var DECL = 'uniform float uWindT, uWindStr, uWindGust, uFH; uniform vec2 uWindDir; uniform vec3 uEye;\nvarying float vFar, vSnow;\nfloat tSnow(vec2 p){ return 1.-smoothstep(-985., -800., p.y+sin(p.x*.0131+1.7)*cos(p.y*.0117-.6)*34.+sin(p.x*.041+p.y*.033)*9.); }\n';
  var FADE = 'uniform vec4 uFade; uniform float uNightT, uGlowK; varying float vFar, vSnow;\nfloat fHash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }\n';
  // The nearer level leaves exactly the pixels the farther one takes, so no hole or double shows while they cross.
  var CUT = '{ float h = fHash(gl_FragCoord.xy); if (uFade.y > 0. && smoothstep(uFade.x, uFade.y, vFar) <= h) discard; if (uFade.w > 0. && smoothstep(uFade.z, uFade.w, vFar) > h) discard; }\n';
  function bend(leaf) {
    return ['{ mat4 M = modelMatrix * instanceMatrix; vec3 root = M[3].xyz; vFar = distance(root.xz, uEye.xz); vSnow = tSnow(root.xz);',
      'float k = clamp(position.y / uFH, 0., 1.); float ph = dot(root.xz, vec2(.37, .21));',
      'float g = sin(uWindT * .35 + root.x * .02) * sin(uWindT * .21 + root.z * .03);',
      'float w = (.35 + .6 * sin(uWindT * 1.1 + ph) + .2 * sin(uWindT * 2.6 + ph * 1.7) + g * uWindGust) * uWindStr;',
      'vec3 off = vec3(uWindDir.x, 0., uWindDir.y) * w * k * k * uFH * .018;',
      leaf ? 'vec3 lw = (M * vec4(position, 1.)).xyz; float q = uWindT * 3.1 + dot(lw, vec3(1.7, 1.1, 1.3)); off += vec3(sin(q), .6 * sin(q * 1.3 + 1.), cos(q * .9)) * uWindStr * .045 * (.4 + k);' : '',
      'mat3 m3 = mat3(M); transformed += (off * m3) / max(dot(m3[0], m3[0]), 1e-6); }'].join('\n');
  }
  function dress(m, u, code, key) {
    m.onBeforeCompile = function (s) { Object.assign(s.uniforms, u); s.vertexShader = DECL + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + code.v); s.fragmentShader = FADE + s.fragmentShader.replace('void main() {', 'void main() {\n' + CUT); if (code.f) s.fragmentShader = code.f(s.fragmentShader); if (code.d) s.vertexShader = s.vertexShader.replace('void main() {', code.d + '\nvoid main() {'); };
    m.customProgramCacheKey = function () { return 'cl-w-' + key; }; return m;
  }

  function loaded(texs) {
    return Promise.all(texs.map(function (t) { return new Promise(function (ok) { var n = 0; (function look() { var im = t.image; if (im && (im.complete === undefined || im.complete) && im.width) { t.needsUpdate = true; ok(); } else if (n++ > 600) ok(); else setTimeout(look, 16); })(); }); }));
  }

  // One picture strip per tree shape: colour on the first target, the direction each leaf faces on the second.
  function shoot(renderer, br, lf, bark, leaf, box, aniso) {
    var R = Math.max(Math.abs(box.min.x), box.max.x, Math.abs(box.min.z), box.max.z) * 1.02, H = box.max.y * 1.02, W = CELL * SIDES, HH = CELL * 2, scene = new T.Scene(), piv = new T.Group(), cam = new T.OrthographicCamera(-R, R, H, 0, .01, R * 4), out = [], old = renderer.getRenderTarget(), cc = new T.Color(), ca = renderer.getClearAlpha(), ac = renderer.autoClear, sh = renderer.shadowMap.autoUpdate;
    renderer.getClearColor(cc); scene.add(piv); cam.position.set(0, 0, R * 2); renderer.shadowMap.autoUpdate = false; renderer.autoClear = false;
    [0, 1].forEach(function (pass) {
      var rt = new T.WebGLRenderTarget(W, HH, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, encoding: pass ? T.LinearEncoding : T.sRGBEncoding }); rt.texture.anisotropy = aniso;
      function mat(src, cut) {
        if (!pass) return new T.MeshBasicMaterial({ map: src.map, color: src.color, alphaTest: cut, side: T.DoubleSide, toneMapped: false, fog: false });
        return new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { map: { value: src.map }, cut: { value: cut } }, vertexShader: 'varying vec3 n; varying vec2 vUv2; void main() { n = normal; vUv2 = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform sampler2D map; uniform float cut; varying vec3 n; varying vec2 vUv2; void main() { if (cut > 0. && texture2D(map, vUv2).a < cut) discard; gl_FragColor = vec4(normalize(n) * .5 + .5, 1.); }' });
      }
      var a = new T.Mesh(br, mat(bark, 0)), b = new T.Mesh(lf, mat(leaf, leaf.alphaTest)); a.frustumCulled = b.frustumCulled = false; piv.add(a, b);
      renderer.setRenderTarget(rt); renderer.setClearColor(pass ? 0x80c080 : leaf.userData.mean, 0); renderer.clear();
      for (var i = 0; i < SIDES; i++) { piv.rotation.y = -i / SIDES * Math.PI * 2; rt.viewport.set(i * CELL, 0, CELL, HH); rt.scissor.set(i * CELL, 0, CELL, HH); rt.scissorTest = true; renderer.setRenderTarget(rt); renderer.render(scene, cam); }
      piv.remove(a, b); a.material.dispose(); b.material.dispose(); out.push(rt);
    });
    renderer.setRenderTarget(old); renderer.setClearColor(cc, ca); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sh;
    return { color: out[0], normal: out[1], R: R, H: H };
  }
  function mean(img) { try { var c = document.createElement('canvas'); c.width = c.height = 16; var g = c.getContext('2d'); g.drawImage(img, 0, 0, 16, 16); var d = g.getImageData(0, 0, 16, 16).data, s = [0, 0, 0, 0]; for (var i = 0; i < d.length; i += 4) { var a = d[i + 3]; s[0] += d[i] * a; s[1] += d[i + 1] * a; s[2] += d[i + 2] * a; s[3] += a; } if (s[3]) return new T.Color(s[0] / s[3] / 255, s[1] / s[3] / 255, s[2] / s[3] / 255); } catch (e) {} return new T.Color(.2, .27, .12); }

  CL.Woods = function (scene, renderer, o) {
    var E = window.EZTREE; if (!E) return Promise.reject(new Error('Forest: load lib/ez-tree/ez-tree.js first'));
    o = o || {}; var tier = TIER[o.quality || (O.store && O.store.get && O.store.get('settings', {}).gfx) || 'high'] || 1, near = (o.near || 34) * tier, mid = (o.mid || 110) * tier, far = o.far || 900, band = .16;
    var seed = (o.seed || 1) >>> 0, rnd = function () { seed = (seed + 0x6D2B79F5) >>> 0; var q = Math.imul(seed ^ seed >>> 15, 1 | seed); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0) / 4294967296; };
    var W = K.Wind && K.Wind.uniforms, own = !W; W = W || { uWindT: { value: 0 }, uWindDir: { value: new T.Vector2(.8, .6) }, uWindStr: { value: .6 }, uWindGust: { value: .4 } };
    var eye = { value: new T.Vector3(0, 1e6, 0) }, looks = [], kinds = (o.kinds || [{ preset: 'Oak Medium', tall: 14 }]).map(function (k) { return { k: k, looks: [] }; }), wait = [];

    kinds.forEach(function (kd) {
      for (var v = 0; v < (kd.k.looks || 2); v++) {
        var t = new E.Tree(); t.loadPreset(kd.k.preset); t.options.seed = (t.options.seed + v * 977) >>> 0; t.generate();
        var L = { t: t, full: t.createGeometry({}), lite: t.createGeometry({ sectionStride: 2, segmentFactor: .5, leafStride: 2, leafScale: 1.38 }), raw: [], glow: kd.k.glow || 0, bark: t.branchesMesh.material, leaf: t.leavesMesh.material };
        L.full.branches.computeBoundingBox(); L.full.leaves.computeBoundingBox(); L.box = L.full.branches.boundingBox.clone().union(L.full.leaves.boundingBox); L.s = (kd.k.tall || 12) / L.box.max.y; L.r = t.options.branch.radius[0] * L.s;
        if (kd.k.rgb) L.leaf.color.setRGB(kd.k.rgb[0], kd.k.rgb[1], kd.k.rgb[2]);
        [L.bark, L.leaf].forEach(function (m) { ['map', 'normalMap', 'roughnessMap', 'aoMap'].forEach(function (s) { if (m[s] && wait.indexOf(m[s]) < 0) wait.push(m[s]); }); });
        kd.looks.push(L); looks.push(L);
      }
    });

    // Where the trees stand: a jittered grid thinned by the mask, or exact spots.
    var tQ = new T.Quaternion(), tE = new T.Euler(), tM = new T.Matrix4(), tP = new T.Vector3(), tS = new T.Vector3(), SP = o.spots, count = 0;
    for (var si = 0; si < SP.length; si += 4) {
      var kd = kinds[SP[si + 2]], L = kd.looks[Math.floor(rnd() * kd.looks.length)], sc = SP[si + 3], s = L.s * sc, X = SP[si], Z = SP[si + 1], tone = .82 + rnd() * .3;
      tQ.setFromEuler(tE.set((rnd() - .5) * .06, rnd() * 6.283, (rnd() - .5) * .06)); tM.compose(tP.set(X, o.height(X, Z) - L.r * sc * .5, Z), tQ, tS.set(s, s, s));
      var e = tM.elements; for (var q0 = 0; q0 < 16; q0++) L.raw.push(e[q0]); L.raw.push(tone * (.96 + rnd() * .1), tone, tone * (.92 + rnd() * .1)); count++;
      if (o.solid && !/Bush/.test(kd.k.preset)) o.solid(X, Z, Math.max(.3, L.r * sc * 1.05));
    }
    /* each shape's trees sorted into square cells, so the near ones are found without looking at the rest */
    looks.forEach(function (L) {
      var n = L.n = L.raw.length / 19, key = new Int32Array(n), i, k, at = {}, tot = 0; for (i = 0; i < n; i++) { k = key[i] = (Math.floor(L.raw[i * 19 + 12] / CW) + 512) * 1024 + Math.floor(L.raw[i * 19 + 14] / CW) + 512; (at[k] = at[k] || [0, 0])[1]++; }
      for (k in at) { at[k][0] = tot; tot += at[k][1]; at[k][2] = 0; } L.m = new Float32Array(n * 16); L.c = new Float32Array(n * 3); L.cells = at;
      for (i = 0; i < n; i++) { var c = at[key[i]], d = c[0] + c[2]++; for (k = 0; k < 16; k++) L.m[d * 16 + k] = L.raw[i * 19 + k]; for (k = 0; k < 3; k++) L.c[d * 3 + k] = L.raw[i * 19 + 16 + k]; } L.raw = null;
    });

    return loaded(wait).then(function () {
      var root = new T.Group(); root.name = 'forest'; scene.add(root); var aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      looks.forEach(function (L) {
        if (!L.n) return; var n = Math.min(L.n, 900), H = L.box.max.y, base = { uFH: { value: H }, uEye: eye, uWindT: W.uWindT, uWindDir: W.uWindDir, uWindStr: W.uWindStr, uWindGust: W.uWindGust };
        L.leaf.userData.mean = L.leaf.map ? mean(L.leaf.map.image).multiply(L.leaf.color.clone().convertLinearToSRGB()) : L.leaf.color.clone(); L.leaf.map && (L.leaf.map.anisotropy = aniso);
        L.pic = shoot(renderer, L.full.branches, L.full.leaves, L.bark, L.leaf, L.box, aniso); L.mesh = [];
        function mesh(g, m, u, cast, key, code, all) { if (all) n = L.n;
          Object.assign(u, base, { uNightT: CL.ML.U.uLamp, uGlowK: { value: L.glow || 0 } }); dress(m, u, code, key); var im = new T.InstancedMesh(g, m, n); im.count = 0; im.frustumCulled = false; im.userData.noCull = true; im.castShadow = cast; im.receiveShadow = true; im.instanceColor = new T.InstancedBufferAttribute(all ? L.c : new Float32Array(n * 3), 3); if (all) { im.instanceMatrix.array.set(L.m); im.count = n; } else { im.instanceMatrix.setUsage(T.DynamicDrawUsage); im.instanceColor.setUsage(T.DynamicDrawUsage); }
          if (cast) { var dm = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: m.alphaTest ? m.map : null, alphaTest: m.alphaTest, side: T.DoubleSide }); dm.onBeforeCompile = function (s) { Object.assign(s.uniforms, u); s.vertexShader = DECL + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + code.v); }; dm.customProgramCacheKey = function () { return 'cl-wd-' + key; }; im.customDepthMaterial = dm; }
          root.add(im); if (all) im.name = 'far trees'; return im;
        }
        function leafMat() { var m = L.leaf.clone(); m.userData = {}; m.roughness = .72; m.dithering = false; return m; }
        // Light that shines through the leaves when the sun is behind them, and normals that round the whole crown.
        var glow = function (f) { return f.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\n{ vec3 sl = directionalLights[0].direction; float th = pow(clamp(dot(normalize(vViewPosition), -sl), 0., 1.), 3.) * .55 + .12; reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(1.1, 1.15, .45) * th * clamp(.5 - .5 * dot(normal, sl), 0., 1.); }\n#endif\n').replace('#include <lights_physical_fragment>', 'diffuseColor.rgb *= mix(vec3(1.), vec3(.47,.41,.50), smoothstep(34., 74., vFar)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78,.84,.93), vSnow*(.25+.7*smoothstep(-.15,.55,dot(normal, viewMatrix[1].xyz)))); totalEmissiveRadiance += diffuseColor.rgb*uGlowK*(.10+uNightT);\n#include <lights_physical_fragment>'); };
        var LV = [[L.full, [0, 0, near * (1 - band), near], true, 'a'], [L.lite, [near * (1 - band), near, mid * (1 - band), mid], tier >= 1, 'b']];
        LV.forEach(function (l) {
          var b = L.bark.clone(); b.userData = {}; var f = { value: new T.Vector4().fromArray(l[1]) };
          L.mesh.push([mesh(l[0].branches, b, { uFade: f }, l[2], 'bark', { v: bend(false) }), mesh(l[0].leaves, leafMat(), { uFade: f }, l[2], 'leaf', { v: bend(true), f: glow })]);
        });
        var q = new T.PlaneGeometry(2, 1); q.translate(0, .5, 0);
        var pm = new T.MeshStandardMaterial({ map: L.pic.color.texture, roughness: .9, metalness: 0, alphaTest: .34, side: T.DoubleSide });
        L.mesh.push([mesh(q, pm, { uFade: { value: new T.Vector4(mid * (1 - band), mid, far * .85, far) }, uPicN: { value: L.pic.normal.texture }, uPic: { value: new T.Vector2(L.pic.R, L.pic.H) }, uFadeV: { value: new T.Vector2(mid * (1 - band), far) } }, false, 'pic', {
          d: 'uniform vec2 uPic, uFadeV; varying vec2 vPic; varying float vTurn;',
          v: ['{ mat4 M = modelMatrix * instanceMatrix; vec3 root = M[3].xyz; vFar = distance(root.xz, uEye.xz); vSnow = tSnow(root.xz); vec2 d = normalize(uEye.xz - root.xz + 1e-4);',
            'float yaw = atan(-M[0].z, M[0].x), look = atan(d.x, d.y); vTurn = yaw;',                                    // the tree's own turn, and where the eye stands around it
            'float side = floor(mod((look - yaw) / 6.2831853 * ' + SIDES + '. + .5, ' + SIDES + '.)); vPic = vec2((side + uv.x) / ' + SIDES + '., uv.y);',
            'float s = length(M[0].xyz); vec3 wp = root + vec3(d.y, 0., -d.x) * position.x * uPic.x * s + vec3(0., position.y * uPic.y * s, 0.);',
            'mat3 m3 = mat3(M); transformed = ((wp - root) * m3) / max(dot(m3[0], m3[0]), 1e-6); if (vFar < uFadeV.x || vFar > uFadeV.y) transformed = vec3(0., -9e4, 0.); }'].join('\n'),
          f: function (f) {
            return ('uniform sampler2D uPicN; varying vec2 vPic; varying float vTurn;\n' + glow(f))
              .replace('#include <map_fragment>', 'vec4 px = texture2D(map, vPic); px.rgb /= max(px.a, .05); px = mapTexelToLinear(px); px.rgb *= vec3(1.0, .96, .74); diffuseColor *= vec4(px.rgb * mix(.55, 1.12, smoothstep(.02, .75, vPic.y)), px.a);')     // a flat picture cannot shade itself, so it starts darker
             
              .replace('#include <normal_fragment_begin>', 'vec4 pq = texture2D(uPicN, vPic); vec3 pn = pq.xyz/max(pq.a, .05) * 2. - 1.; float cT = cos(vTurn), sT = sin(vTurn); pn = vec3(cT * pn.x + sT * pn.z, pn.y, -sT * pn.x + cT * pn.z); vec3 normal = normalize((viewMatrix * vec4(pn + vec3(0., .05, 0.), 0.)).xyz); vec3 geometryNormal = normal;')
              .replace('#include <normal_fragment_maps>', '');
          }
        }, true)]);
        L.full.tris = (L.full.branches.index.count + L.full.leaves.index.count) / 3; L.lite.tris = (L.lite.branches.index.count + L.lite.leaves.index.count) / 3;
      });

      /* the near trees: found again after every few steps, and from those only the ones in view are drawn, and only
         the ones whose shadow can fall on the shadow map are drawn into it */
      var last = new T.Vector3(1e9, 0, 0), dirty = true, P = new T.Vector3(), slack = 5, NM = 900, fr = new T.Frustum(), pm = new T.Matrix4(), ball = new T.Sphere();
      looks.forEach(function (L) {
        if (!L.mesh) return; var b = L.box; L.rad = Math.hypot(Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z), b.max.y / 2); L.mid = b.max.y / 2; L.near = [0, 1].map(function (lv) {
          var M = L.mesh[lv], q = { m: new Float32Array(NM * 16), c: new Float32Array(NM * 3), s: new Float32Array(NM * 4), n: 0, seen: new Int16Array(NM), shaded: new Int16Array(NM), ns: 0, nh: 0, shade: null }; M[1].instanceMatrix = M[0].instanceMatrix; M[1].instanceColor = M[0].instanceColor;
          if (M[0].castShadow && CL.twin) { q.shade = M.map(function (m) { return CL.twin(m); }); q.shade[1].instanceMatrix = q.shade[0].instanceMatrix; } return q;
        });
      });
      function sort() {
        var tris = 0, R = mid + slack, x0 = Math.floor((P.x - R) / CW), x1 = Math.floor((P.x + R) / CW), z0 = Math.floor((P.z - R) / CW), z1 = Math.floor((P.z + R) / CW);
        looks.forEach(function (L) {
          if (!L.mesh) return; var c = [0, 0], M = L.m, C = L.c, lv;
          for (var a = x0; a <= x1; a++) for (var b = z0; b <= z1; b++) {
            var q = L.cells[(a + 512) * 1024 + b + 512]; if (!q) continue;
            for (var i = q[0], e = q[0] + q[1]; i < e; i++) {
              var o16 = i * 16, d = Math.hypot(M[o16 + 12] - P.x, M[o16 + 14] - P.z); if (d > R) continue;
              for (lv = 0; lv < 2; lv++) {
                if (lv ? d < near * (1 - band) - slack : d > near + slack) continue; var N = L.near[lv], w = c[lv], k; if (w >= NM) continue; c[lv]++;
                for (k = 0; k < 16; k++) N.m[w * 16 + k] = M[o16 + k]; N.c[w * 3] = C[i * 3]; N.c[w * 3 + 1] = C[i * 3 + 1]; N.c[w * 3 + 2] = C[i * 3 + 2];
                var s = Math.hypot(M[o16 + 4], M[o16 + 5], M[o16 + 6]); N.s[w * 4] = M[o16 + 12]; N.s[w * 4 + 1] = M[o16 + 13] + L.mid * s; N.s[w * 4 + 2] = M[o16 + 14]; N.s[w * 4 + 3] = L.rad * s + 1;
              }
            }
          }
          for (lv = 0; lv < 2; lv++) { L.near[lv].n = c[lv]; L.near[lv].ns = L.near[lv].nh = -1; }
          tris += c[0] * L.full.tris + c[1] * L.lite.tris + L.n * 2;
        }); api.triangles = tris;
      }
      /* keep: which of the near ones to send. The list goes to the card again only when it changed */
      function fill(N, meshes, list, old, test, paint) {
        var n = 0, same = true, i, k, A = meshes[0].instanceMatrix.array, B = paint ? meshes[0].instanceColor.array : null;
        for (i = 0; i < N.n; i++) { if (!test(N.s[i * 4], N.s[i * 4 + 1], N.s[i * 4 + 2], N.s[i * 4 + 3])) continue; if (n >= old || list[n] !== i) { same = false; list[n] = i; } n++; }
        if (same && n === old) return n;
        for (i = 0; i < n; i++) { var j = list[i]; for (k = 0; k < 16; k++) A[i * 16 + k] = N.m[j * 16 + k]; if (B) { B[i * 3] = N.c[j * 3]; B[i * 3 + 1] = N.c[j * 3 + 1]; B[i * 3 + 2] = N.c[j * 3 + 2]; } }
        meshes.forEach(function (m) { m.count = n; m.visible = n > 0 && paint; }); if (n) { var im = meshes[0].instanceMatrix, ic = meshes[0].instanceColor; im.updateRange.count = n * 16; im.needsUpdate = true; if (B) { ic.updateRange.count = n * 3; ic.needsUpdate = true; } } return n;
      }
      function inView(x, y, z, r) { ball.center.set(x, y, z); ball.radius = r; return fr.intersectsSphere(ball); }
      function split(camera) {
        fr.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        for (var i = 0; i < looks.length; i++) { var L = looks[i]; if (!L.near) continue; for (var lv = 0; lv < 2; lv++) { var N = L.near[lv]; N.ns = fill(N, L.mesh[lv], N.seen, N.ns, inView, true); if (N.shade) N.nh = fill(N, N.shade, N.shaded, N.nh, CL.shade.test, false); } }
      }
      var api = {
        group: root, count: count, triangles: 0, looks: looks,
        update: function (dt, camera) { if (own) W.uWindT.value += dt; camera.updateMatrixWorld(); P.setFromMatrixPosition(camera.matrixWorld); eye.value.copy(P); if (dirty || Math.hypot(P.x - last.x, P.z - last.z) > slack) { last.copy(P); dirty = false; sort(); } split(camera); }
      };
      return api;
    });
  };
})();
