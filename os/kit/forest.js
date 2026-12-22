/* OASIS.Kit.Forest: realistic, wind-blown forests with three levels of detail. Opt-in, three r128.
 * Needs lib/ez-tree/ez-tree.js (MIT, Daniel Greenheck) loaded first. Wind follows OASIS.Kit.Wind (fx.js) when loaded.
 *
 *   K.Forest(scene, renderer, {
 *     kinds: [{preset: 'Oak Medium', tall: 14, share: 3}, {preset: 'Pine Large', tall: 22, share: 2}, {preset: 'Bush 1', tall: 1.6}],
 *         // presets: Ash|Aspen|Oak|Pine Small|Medium|Large, Bush 1|2|3. Optional per kind: leaves: 0x86a04a (tint), looks: 2 (different shapes)
 *     area: [x0, z0, x1, z1], spacing: 7,
 *     height: function (x, z) {...},           ground height
 *     mask:   function (x, z) {...},           0..1 chance of a tree here (roads, rock, water = 0). Optional
 *     spots:  [{x, z, kind: 0, scale: 1}],     exact places instead of area and spacing. Optional
 *     near: 38, mid: 110, far: 900, seed: 1
 *   }).then(function (f) { ... });
 *   f.update(dt, camera);                      every frame
 *   f.trunks                                   [{x, y, z, r, h}] for collisions
 *   f.near(x, z, radius)                       trunks close to a point
 *   f.remove(trunk);                           felled or burnt
 *
 * Close trees are full geometry, mid ones a lighter copy, far ones a lit picture taken from eight sides (two triangles
 * each), and the levels dissolve into each other. Quality follows the OASIS gfx setting. Code: OASIS. */
(function () {
  'use strict';
  var O = window.OASIS = window.OASIS || {}, K = O.Kit = O.Kit || {}, T = window.THREE, SIDES = 8, CELL = 256;
  var TIER = { low: .45, medium: .7, high: 1, ultra: 1.5 };

  var DECL = 'uniform float uWindT, uWindStr, uWindGust, uFH; uniform vec2 uWindDir; uniform vec3 uEye;\nvarying float vFar;\n';
  var FADE = 'uniform vec4 uFade; varying float vFar;\nfloat fHash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }\n';
  // The nearer level leaves exactly the pixels the farther one takes, so no hole or double shows while they cross.
  var CUT = '{ float h = fHash(gl_FragCoord.xy); if (uFade.y > 0. && smoothstep(uFade.x, uFade.y, vFar) <= h) discard; if (uFade.w > 0. && smoothstep(uFade.z, uFade.w, vFar) > h) discard; }\n';
  function bend(leaf) {
    return ['{ mat4 M = modelMatrix * instanceMatrix; vec3 root = M[3].xyz; vFar = distance(root.xz, uEye.xz);',
      'float k = clamp(position.y / uFH, 0., 1.); float ph = dot(root.xz, vec2(.37, .21));',
      'float g = sin(uWindT * .35 + root.x * .02) * sin(uWindT * .21 + root.z * .03);',
      'float w = (.35 + .6 * sin(uWindT * 1.1 + ph) + .2 * sin(uWindT * 2.6 + ph * 1.7) + g * uWindGust) * uWindStr;',
      'vec3 off = vec3(uWindDir.x, 0., uWindDir.y) * w * k * k * uFH * .018;',
      leaf ? 'vec3 lw = (M * vec4(position, 1.)).xyz; float q = uWindT * 3.1 + dot(lw, vec3(1.7, 1.1, 1.3)); off += vec3(sin(q), .6 * sin(q * 1.3 + 1.), cos(q * .9)) * uWindStr * .045 * (.4 + k);' : '',
      'mat3 m3 = mat3(M); transformed += (off * m3) / max(dot(m3[0], m3[0]), 1e-6); }'].join('\n');
  }
  function dress(m, u, code, key) {
    m.onBeforeCompile = function (s) { Object.assign(s.uniforms, u); s.vertexShader = DECL + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + code.v); s.fragmentShader = FADE + s.fragmentShader.replace('void main() {', 'void main() {\n' + CUT); if (code.f) s.fragmentShader = code.f(s.fragmentShader); if (code.d) s.vertexShader = s.vertexShader.replace('void main() {', code.d + '\nvoid main() {'); };
    m.customProgramCacheKey = function () { return 'forest-' + key; }; return m;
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

  K.Forest = function (scene, renderer, o) {
    var E = window.EZTREE; if (!E) return Promise.reject(new Error('Forest: load lib/ez-tree/ez-tree.js first'));
    o = o || {}; var tier = TIER[o.quality || (O.store && O.store.get && O.store.get('settings', {}).gfx) || 'high'] || 1, near = (o.near || 38) * tier, mid = (o.mid || 110) * tier, far = o.far || 900, band = .16;
    var seed = (o.seed || 1) >>> 0, rnd = function () { seed = (seed + 0x6D2B79F5) >>> 0; var q = Math.imul(seed ^ seed >>> 15, 1 | seed); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0) / 4294967296; };
    var W = K.Wind && K.Wind.uniforms, own = !W; W = W || { uWindT: { value: 0 }, uWindDir: { value: new T.Vector2(.8, .6) }, uWindStr: { value: .6 }, uWindGust: { value: .4 } };
    var eye = { value: new T.Vector3(0, 1e6, 0) }, looks = [], kinds = (o.kinds || [{ preset: 'Oak Medium', tall: 14 }]).map(function (k) { return { k: k, looks: [] }; }), wait = [];

    kinds.forEach(function (kd) {
      for (var v = 0; v < (kd.k.looks || 2); v++) {
        var t = new E.Tree(); t.loadPreset(kd.k.preset); t.options.seed = (t.options.seed + v * 977) >>> 0; t.generate();
        var L = { t: t, full: t.createGeometry({}), lite: t.createGeometry({ sectionStride: 2, segmentFactor: .5, leafStride: 2, leafScale: 1.38 }), spots: [], bark: t.branchesMesh.material, leaf: t.leavesMesh.material };
        L.full.branches.computeBoundingBox(); L.full.leaves.computeBoundingBox(); L.box = L.full.branches.boundingBox.clone().union(L.full.leaves.boundingBox); L.s = (kd.k.tall || 12) / L.box.max.y; L.r = t.options.branch.radius[0] * L.s;
        if (kd.k.leaves !== undefined) L.leaf.color.set(kd.k.leaves).convertSRGBToLinear();
        [L.bark, L.leaf].forEach(function (m) { ['map', 'normalMap', 'roughnessMap', 'aoMap'].forEach(function (s) { if (m[s] && wait.indexOf(m[s]) < 0) wait.push(m[s]); }); });
        kd.looks.push(L); looks.push(L);
      }
    });

    // Where the trees stand: a jittered grid thinned by the mask, or exact spots.
    var total = kinds.reduce(function (s, k) { return s + (k.k.share || 1); }, 0), trunks = [];
    function plant(x, z, ki, sc) {
      var kd = kinds[ki], L = kd.looks[Math.floor(rnd() * kd.looks.length)], s = L.s * sc, y = (o.height ? o.height(x, z) : 0) - L.r * sc * .5, q = new T.Quaternion().setFromEuler(new T.Euler((rnd() - .5) * .06, rnd() * 6.283, (rnd() - .5) * .06)), m = new T.Matrix4().compose(new T.Vector3(x, y, z), q, new T.Vector3(s, s, s)), tone = .82 + rnd() * .3;
      var tr = { x: x, y: y, z: z, r: L.r * sc, h: L.box.max.y * s, kind: kd.k.preset, look: L, m: m, c: [tone * (.96 + rnd() * .1), tone, tone * (.92 + rnd() * .1)] }; L.spots.push(tr); trunks.push(tr);
    }
    function choose() { var r = rnd() * total, i = 0; while (i < kinds.length - 1 && (r -= kinds[i].k.share || 1) > 0) i++; return i; }
    if (o.spots) o.spots.forEach(function (p) { plant(p.x, p.z, p.kind === undefined ? choose() : p.kind, p.scale || .85 + rnd() * .35); });
    else { var a = o.area || [-100, -100, 100, 100], sp = o.spacing || 7; for (var z = a[1] + sp / 2; z < a[3]; z += sp) for (var x = a[0] + sp / 2; x < a[2]; x += sp) { var X = x + (rnd() - .5) * sp * .85, Z = z + (rnd() - .5) * sp * .85; if (rnd() < (o.mask ? o.mask(X, Z) : 1)) plant(X, Z, choose(), .72 + rnd() * .5); } }

    return loaded(wait).then(function () {
      var root = new T.Group(); root.name = 'forest'; scene.add(root); var aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      looks.forEach(function (L) {
        if (!L.spots.length) return; var n = L.spots.length, H = L.box.max.y, base = { uFH: { value: H }, uEye: eye, uWindT: W.uWindT, uWindDir: W.uWindDir, uWindStr: W.uWindStr, uWindGust: W.uWindGust };
        L.leaf.userData.mean = L.leaf.map ? mean(L.leaf.map.image).multiply(L.leaf.color.clone().convertLinearToSRGB()) : L.leaf.color.clone(); L.leaf.map && (L.leaf.map.anisotropy = aniso);
        L.pic = shoot(renderer, L.full.branches, L.full.leaves, L.bark, L.leaf, L.box, aniso); L.mesh = [];
        function mesh(g, m, u, cast, key, code) {
          Object.assign(u, base); dress(m, u, code, key); var im = new T.InstancedMesh(g, m, n); im.count = 0; im.frustumCulled = false; im.userData.noCull = true; im.castShadow = cast; im.receiveShadow = true; im.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3); im.instanceMatrix.setUsage(T.DynamicDrawUsage); im.instanceColor.setUsage(T.DynamicDrawUsage);
          if (cast) { var dm = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: m.alphaTest ? m.map : null, alphaTest: m.alphaTest, side: T.DoubleSide }); dm.onBeforeCompile = function (s) { Object.assign(s.uniforms, u); s.vertexShader = DECL + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + code.v); }; dm.customProgramCacheKey = function () { return 'forest-d-' + key; }; im.customDepthMaterial = dm; }
          root.add(im); return im;
        }
        function leafMat() { var m = L.leaf.clone(); m.userData = {}; m.roughness = .72; m.dithering = false; return m; }
        // Light that shines through the leaves when the sun is behind them, and normals that round the whole crown.
        var glow = function (f) { return f.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\n{ vec3 sl = directionalLights[0].direction; float th = pow(clamp(dot(normalize(vViewPosition), -sl), 0., 1.), 3.) * .55 + .12; reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(1.1, 1.15, .45) * th * clamp(.5 - .5 * dot(normal, sl), 0., 1.); }\n#endif\n'); };
        var LV = [[L.full, [0, 0, near * (1 - band), near], true, 'a'], [L.lite, [near * (1 - band), near, mid * (1 - band), mid], tier >= 1, 'b']];
        LV.forEach(function (l) {
          var b = L.bark.clone(); b.userData = {}; var f = { value: new T.Vector4().fromArray(l[1]) };
          L.mesh.push([mesh(l[0].branches, b, { uFade: f }, l[2], 'bark', { v: bend(false) }), mesh(l[0].leaves, leafMat(), { uFade: f }, l[2], 'leaf', { v: bend(true), f: glow })]);
        });
        var q = new T.PlaneGeometry(2, 1); q.translate(0, .5, 0);
        var pm = new T.MeshStandardMaterial({ map: L.pic.color.texture, roughness: .9, metalness: 0, alphaTest: .34, side: T.DoubleSide });
        L.mesh.push([mesh(q, pm, { uFade: { value: new T.Vector4(mid * (1 - band), mid, far * .85, far) }, uPicN: { value: L.pic.normal.texture }, uPic: { value: new T.Vector2(L.pic.R, L.pic.H) } }, false, 'pic', {
          d: 'uniform vec2 uPic; varying vec2 vPic; varying float vTurn;',
          v: ['{ mat4 M = modelMatrix * instanceMatrix; vec3 root = M[3].xyz; vFar = distance(root.xz, uEye.xz); vec2 d = normalize(uEye.xz - root.xz + 1e-4);',
            'float yaw = atan(-M[0].z, M[0].x), look = atan(d.x, d.y); vTurn = yaw;',                                    // the tree's own turn, and where the eye stands around it
            'float side = floor(mod((look - yaw) / 6.2831853 * ' + SIDES + '. + .5, ' + SIDES + '.)); vPic = vec2((side + uv.x) / ' + SIDES + '., uv.y);',
            'float s = length(M[0].xyz); vec3 wp = root + vec3(d.y, 0., -d.x) * position.x * uPic.x * s + vec3(0., position.y * uPic.y * s, 0.);',
            'mat3 m3 = mat3(M); transformed = ((wp - root) * m3) / max(dot(m3[0], m3[0]), 1e-6); }'].join('\n'),
          f: function (f) {
            return ('uniform sampler2D uPicN; varying vec2 vPic; varying float vTurn;\n' + glow(f))
              .replace('#include <map_fragment>', 'vec4 px = mapTexelToLinear(texture2D(map, vPic)); diffuseColor *= vec4(px.rgb * .8, px.a);')     // a flat picture cannot shade itself, so it starts darker
             
              .replace('#include <normal_fragment_begin>', 'vec3 pn = texture2D(uPicN, vPic).xyz * 2. - 1.; float cT = cos(vTurn), sT = sin(vTurn); pn = vec3(cT * pn.x + sT * pn.z, pn.y, -sT * pn.x + cT * pn.z); vec3 normal = normalize((viewMatrix * vec4(pn + vec3(0., .05, 0.), 0.)).xyz); vec3 geometryNormal = normal;')
              .replace('#include <normal_fragment_maps>', '');
          }
        })]);
        L.full.tris = (L.full.branches.index.count + L.full.leaves.index.count) / 3; L.lite.tris = (L.lite.branches.index.count + L.lite.leaves.index.count) / 3;
      });

      var last = new T.Vector3(1e9, 0, 0), dirty = true, P = new T.Vector3(), slack = 5;
      function sort() {
        api.triangles = 0; looks.forEach(function (L) {
          if (!L.mesh) return; var c = [0, 0, 0], i, lv, t;
          for (i = 0; i < L.spots.length; i++) {
            t = L.spots[i]; var d = Math.hypot(t.x - P.x, t.z - P.z);
            for (lv = 0; lv < 3; lv++) { if (lv === 0 ? d > near + slack : lv === 1 ? d < near * (1 - band) - slack || d > mid + slack : d < mid * (1 - band) - slack || d > far) continue; L.mesh[lv].forEach(function (m) { t.m.toArray(m.instanceMatrix.array, c[lv] * 16); m.instanceColor.array.set(t.c, c[lv] * 3); }); c[lv]++; }
          }
          for (lv = 0; lv < 3; lv++) L.mesh[lv].forEach(function (m) { m.count = c[lv]; m.visible = c[lv] > 0; m.instanceMatrix.updateRange.count = c[lv] * 16; m.instanceColor.updateRange.count = c[lv] * 3; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; });
          api.triangles += c[0] * L.full.tris + c[1] * L.lite.tris + c[2] * 2;
        });
      }
      var api = {
        group: root, trunks: trunks, triangles: 0,
        update: function (dt, camera) { if (own) W.uWindT.value += dt; camera.updateMatrixWorld(); P.setFromMatrixPosition(camera.matrixWorld); eye.value.copy(P); if (dirty || Math.hypot(P.x - last.x, P.z - last.z) > slack) { last.copy(P); dirty = false; sort(); } },
        near: function (x, z, r) { return trunks.filter(function (t) { return Math.hypot(t.x - x, t.z - z) < r + t.r; }); },
        remove: function (t) { var i = trunks.indexOf(t); if (i < 0) return; trunks.splice(i, 1); t.look.spots.splice(t.look.spots.indexOf(t), 1); dirty = true; },
        dispose: function () { scene.remove(root); looks.forEach(function (L) { (L.mesh || []).forEach(function (p) { p.forEach(function (m) { m.geometry.dispose(); m.material.dispose(); if (m.customDepthMaterial) m.customDepthMaterial.dispose(); m.dispose(); }); }); if (L.pic) { L.pic.color.dispose(); L.pic.normal.dispose(); } }); }
      };
      return api;
    });
  };
})();
