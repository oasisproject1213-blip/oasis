/* OASIS.Kit.Grass: dense, wind-blown, real-geometry grass that follows the camera over any terrain. Opt-in, three r128.
 *
 *   var g = OASIS.Kit.Grass(scene, {
 *     area: [x0, z0, x1, z1],              world rectangle the terrain covers
 *     height: function (x, z) {...},       ground height
 *     mask:   function (x, z) {...},       0 = bare, 1 = full grass (paths, rock, water). Optional
 *     resolution: 384,                     samples per side baked from height/mask (once)
 *     root: 0x1d3312, tip: 0x7d9a3c, dry: 0xa89a55, dryness: .25,
 *     tall: .55, width: 1, density: 1, distance: 1, sun: directionalLight
 *   });
 *   g.update(dt, camera);                  every frame
 *   g.push(0, x, z, radius);               blades part around walkers, slots 0 to 7 (radius 0 clears)
 *   g.rebake();                            after the terrain or mask changes
 *
 * Three rings share one bake: fine blades near, wider ones far away, about 1 M triangles on high. Quality follows
 * the OASIS gfx setting. Wind comes from OASIS.Kit.Wind (fx.js) when it is loaded.
 * Blade shaping and view-thickening ideas from Quick_Grass, (c) 2023 simondevyoutube, MIT (lib/licenses/quick-grass.txt). */
(function () {
  'use strict';
  var O = window.OASIS = window.OASIS || {}, K = O.Kit = O.Kit || {}, T = window.THREE;
  var TIER = { low: .22, medium: .5, high: 1, ultra: 1.6 };
  var RINGS = [{ R: 15, per: 125, seg: 5, w: .027, from: 0 }, { R: 48, per: 13, seg: 3, w: .075, from: 11 }, { R: 135, per: 1.5, seg: 1, w: .24, from: 38 }];

  function blade(seg, n, seed) {
    var g = new T.InstancedBufferGeometry(), p = [], ix = [], i;
    for (i = 0; i <= seg; i++) { var t = i / seg; if (i === seg) p.push(0, 1, 0); else p.push(-1, t, 0, 1, t, 0); }
    for (i = 0; i < seg; i++) { var a = i * 2; if (i === seg - 1) ix.push(a, a + 1, a + 2); else ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    var s = seed >>> 0, r = function () { s = (s + 0x6D2B79F5) >>> 0; var q = Math.imul(s ^ s >>> 15, 1 | s); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0) / 4294967296; };
    var o = new Float32Array(n * 4); for (i = 0; i < o.length; i++) o[i] = r();
    g.setAttribute('aSeed', new T.InstancedBufferAttribute(o, 4)); g.instanceCount = n; return g;
  }

  var DECL = [
    'attribute vec4 aSeed; uniform highp sampler2D uGround; uniform vec4 uArea; uniform vec4 uRing; uniform vec2 uCentre; uniform vec4 uPush[8];',
    'uniform float uTall, uWide, uDry, uWindT, uWindStr, uWindGust; uniform vec2 uWindDir; uniform vec3 uRoot, uTip, uDryC;',
    'varying vec3 vGrass; varying float vGT;',
    'float gH(vec2 p){ vec3 a = fract(vec3(p.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }',
    'float gN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(gH(i), gH(i+vec2(1,0)), f.x), mix(gH(i+vec2(0,1)), gH(i+vec2(1,1)), f.x), f.y); }',
    'vec4 gGround(vec2 w){ vec2 s = vec2(textureSize(uGround, 0)); vec2 p = clamp((w - uArea.xy) / uArea.zw, 0., 1.) * (s - 1.); ivec2 i = ivec2(min(floor(p), s - 2.)); vec2 f = p - vec2(i);',
    '  return mix(mix(texelFetch(uGround, i, 0), texelFetch(uGround, i + ivec2(1,0), 0), f.x), mix(texelFetch(uGround, i + ivec2(0,1), 0), texelFetch(uGround, i + ivec2(1,1), 0), f.x), f.y); }'
  ].join('\n');
  var MAIN = [
    'float S = uRing.x * 1.5; vec2 gw = aSeed.xy * S; gw += S * floor((uCentre - gw) / S + .5);',   // wrap this blade into the square ahead of the camera
    'vec2 gc = floor(gw * 7.); float h1 = gH(gc), h2 = gH(gc + 19.7), h3 = gH(gc + 71.3);',
    'vec4 gr = gGround(gw); float gd = distance(gw, cameraPosition.xz), t = position.y;',
    'float keep = step(h3, gr.y) * step(uArea.x, gw.x) * step(uArea.y, gw.y) * step(gw.x, uArea.x + uArea.z) * step(gw.y, uArea.y + uArea.w);',
    'float fade = (1. - smoothstep(uRing.x * (.62 + .3 * aSeed.z), uRing.x * (.7 + .3 * aSeed.z), gd)) * (uRing.y > 0. ? smoothstep(uRing.y * (.75 + .25 * aSeed.z), uRing.y * (.95 + .25 * aSeed.z), gd) : 1.);',
    'float patch_ = gN(gw * .09), tall = uTall * mix(.55, 1.25, h1) * mix(.6, 1.2, patch_) * keep * fade * smoothstep(0., .5, gr.y);',
    'float ang = h2 * 6.2832; vec2 side = vec2(cos(ang), sin(ang)), face = vec2(-side.y, side.x);',
    'float gust = gN(gw * .06 - uWindDir * uWindT * .9); float flut = sin(uWindT * (2.2 + h1 * 1.6) + h2 * 6.28 + gw.x * .4) * .12;',
    'vec2 bend = face * mix(.12, .5, h3) + uWindDir * uWindStr * (.18 + gust * (.7 + .5 * uWindGust) + flut);',
    'for (int i = 0; i < 8; i++) { vec4 q = uPush[i]; if (q.z > 0.) { vec2 d = gw - q.xy; float l = length(d) + 1e-4, k = 1. - smoothstep(q.z * .3, q.z, l); bend += d / l * k * 1.6; tall *= 1. - .45 * k; } }',
    'float bl = length(bend); vec2 bd = bend / max(bl, 1e-4); float a = min(bl, 1.35) * t;',            // arc of constant length
    'float up = tall * t * cos(a * .8), out_ = tall * t * sin(a * .8);',
    'vec3 gp = vec3(gw.x, gr.x, gw.y) + vec3(bd.x * out_, up - .03, bd.y * out_);',
    'vec3 toCam = normalize(cameraPosition - gp); vec2 camSide = normalize(vec2(-toCam.z, toCam.x) + 1e-4); float edge = 1. - abs(dot(normalize(vec2(toCam.x, toCam.z) + 1e-4), face));',
    'vec2 sd = normalize(mix(side, camSide * sign(dot(camSide, side) + 1e-4), edge * .6));',            // never paper-thin when seen edge-on
    'float wide = uRing.z * uWide * mix(.7, 1.3, aSeed.w) * (1. - t * t * .85) * step(.001, tall);',
    'gp.xz += sd * position.x * .5 * wide;',
    'vec3 gn = normalize(vec3(gr.z, 1., gr.w)); vec3 objectNormal = normalize(gn + vec3(sd.x, 0., sd.y) * position.x * .35 + vec3(bd.x, 0., bd.y) * a * .3);',
    'vGT = t; vec3 tipC = mix(uTip, uDryC, clamp(step(h2, uDry) * .8 + (patch_ - .5) * uDry, 0., 1.)); vGrass = mix(uRoot, tipC, t * t * .75 + t * .25) * mix(.78, 1.15, h1);',
    '#ifdef USE_TANGENT\n vec3 objectTangent = vec3(1., 0., 0.);\n#endif'
  ].join('\n');

  K.Grass = function (scene, o) {
    o = o || {};
    var A = o.area || [-200, -200, 200, 200], N = o.resolution || 384, data = new Float32Array(N * N * 4), tex = new T.DataTexture(data, N, N, T.RGBAFormat, T.FloatType);
    tex.minFilter = tex.magFilter = T.NearestFilter; tex.generateMipmaps = false;
    var dx = (A[2] - A[0]) / (N - 1), dz = (A[3] - A[1]) / (N - 1), H = o.height || function () { return 0; };
    function rebake() {
      var x, z, i;
      for (z = 0; z < N; z++) for (x = 0; x < N; x++) { i = (z * N + x) * 4; data[i] = H(A[0] + x * dx, A[1] + z * dz); data[i + 1] = o.mask ? Math.max(0, Math.min(1, o.mask(A[0] + x * dx, A[1] + z * dz))) : 1; }
      for (z = 0; z < N; z++) for (x = 0; x < N; x++) {
        i = (z * N + x) * 4; var l = Math.max(x - 1, 0), r = Math.min(x + 1, N - 1), u = Math.max(z - 1, 0), d = Math.min(z + 1, N - 1);
        data[i + 2] = -(data[(z * N + r) * 4] - data[(z * N + l) * 4]) / ((r - l) * dx); data[i + 3] = -(data[(d * N + x) * 4] - data[(u * N + x) * 4]) / ((d - u) * dz);
      }
      tex.needsUpdate = true;
    }
    rebake();
    var W = K.Wind && K.Wind.uniforms, own = !W;
    W = W || { uWindT: { value: 0 }, uWindDir: { value: new T.Vector2(.8, .6) }, uWindStr: { value: .6 }, uWindGust: { value: .4 } };
    var col = function (c, d) { return { value: new T.Color(c === undefined ? d : c).convertSRGBToLinear() }; };
    var U = Object.assign({ uGround: { value: tex }, uArea: { value: new T.Vector4(A[0], A[1], A[2] - A[0], A[3] - A[1]) }, 
      uTall: { value: o.tall || .55 }, uWide: { value: o.width || 1 }, uDry: { value: o.dryness === undefined ? .25 : o.dryness }, uSun: { value: new T.Vector3(.4, .6, .3).normalize() }, uSunC: { value: new T.Color(1, .95, .8) },
      uRoot: col(o.root, 0x1d3312), uTip: col(o.tip, 0x7d9a3c), uDryC: col(o.dry, 0xa89a55), uPush: { value: [0, 1, 2, 3, 4, 5, 6, 7].map(function () { return new T.Vector4(); }) } }, W);
    var S = O.settings, gfx = (S && S.get && S.get('gfx')) || 'high', q = (TIER[gfx] || 1) * (o.density || 1), group = new T.Group(); group.name = 'grass';
    var dist = o.distance || 1;
    RINGS.forEach(function (R, k) {
      var rad = R.R * dist, n = Math.min(160000, Math.round(R.per * q * rad * rad * 2.25 / (dist * dist)));
      var m = new T.MeshStandardMaterial({ roughness: .82, metalness: 0, side: T.DoubleSide, envMapIntensity: .6 }), centre = { value: new T.Vector2() }, ring = { value: new T.Vector4(rad, R.from * dist, R.w / Math.sqrt(Math.min(1, Math.max(q, .3))), 0) };
      m.onBeforeCompile = function (sh) {
        Object.assign(sh.uniforms, U, { uRing: ring, uCentre: centre });
        sh.vertexShader = DECL + '\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', MAIN).replace('#include <begin_vertex>', 'vec3 transformed = gp;');
        sh.fragmentShader = 'varying vec3 vGrass; varying float vGT; uniform vec3 uSun, uSunC;\n' + sh.fragmentShader
          .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = vGrass * mix(.45, 1., smoothstep(0., .6, vGT));')
          .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { vec3 vd = normalize(vViewPosition), sd = normalize((viewMatrix * vec4(uSun, 0.)).xyz); totalEmissiveRadiance += vGrass * uSunC * pow(clamp(dot(vd, -sd), 0., 1.), 4.) * vGT * .55; }');
      };
      m.customProgramCacheKey = function () { return 'oasis-grass'; };
      var mesh = new T.Mesh(blade(R.seg, n, 97 + k * 31), m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.userData.noSurface = true; mesh.matrixAutoUpdate = false; mesh.userData.centre = centre.value;
      group.add(mesh);
    });
    scene.add(group);
    var f = new T.Vector3();
    return {
      group: group, uniforms: U, rebake: rebake,
      triangles: group.children.reduce(function (a, m) { return a + m.geometry.instanceCount * m.geometry.index.count / 3; }, 0),
      push: function (i, x, z, r) { U.uPush.value[i].set(x, z, r || 0, 0); },
      update: function (dt, cam) {
        if (own) W.uWindT.value += dt;
        cam.getWorldDirection(f); f.y = 0; if (f.lengthSq() > 1e-6) f.normalize();
        var c = cam.getWorldPosition(new T.Vector3());
        group.children.forEach(function (m, k) { var R = RINGS[k].R * dist; m.userData.centre.set(c.x + f.x * R * .6, c.z + f.z * R * .6); });
        if (o.sun) { if (o.sun.isLight) { U.uSun.value.copy(o.sun.position); if (o.sun.target) U.uSun.value.sub(o.sun.target.position); U.uSun.value.normalize(); U.uSunC.value.copy(o.sun.color).multiplyScalar(Math.min(1.4, o.sun.intensity)); } else U.uSun.value.copy(o.sun).normalize(); }
      },
      dispose: function () { scene.remove(group); tex.dispose(); group.children.forEach(function (m) { m.geometry.dispose(); m.material.dispose(); }); }
    };
  };
})();
