/* =====================================================================================
   OASIS CITY · core: shared state, noise texture and the city lighting model.
   Loaded before game.js. Every lit surface in the game receives:
     - every street lamp and shopfront in the city: a world-space grid lists the lights that reach each 10 m cell,
       so a pixel only shades the 8 that matter (real highlights: the long streaks on wet asphalt)
     - up to 8 moving lights (headlights, police beacons)
     - building shadows over the whole city, marched through a height map past the range of the shadow map
     - sky occlusion in the street canyons and soft light bounced from the signs around it
   ===================================================================================== */
(function () {
  'use strict';
  var C = window.OC = { U: {}, solids: [], lights: [], EXT: 1600 };
  C.rng = function (a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  C.night = 0; C.wet = 0; C.hour = 18.4;
  /* The game asks for its first picture as soon as game.js has run, long before the city's own files are in. Hold that
     request until everything is built and the graphics card has its programs (speed.js, C.prepare), and the loading
     screen with it. If something goes wrong the hold ends by itself. */
  (function () {
    var raf = window.requestAnimationFrame, done = OASIS.loaderDone, held = null, asked = false, open = false;
    C.release = function () { if (open) return; open = true; window.requestAnimationFrame = raf; if (held) raf.call(window, held); if (asked && done) raf.call(window, function () { raf.call(window, function () { setTimeout(done, 200); }); }); };
    window.requestAnimationFrame = function (f) { if (!open && typeof loop === 'function' && f === loop) { held = f; return 0; } return raf.call(window, f); };
    OASIS.loaderDone = function () { if (open) { if (done) done(); } else asked = true; };
    window.addEventListener('load', function () { setTimeout(function () { if (!C.preparing) C.release(); }, 4000); setTimeout(C.release, 120000); });
  })();

  /* The game's own lamps (headlight, muzzle flash, fire, cabin) are worked out by the city's lighting like every other
     light. three.js must never count them: each time that number changed, for instance when you got out of the car,
     every surface shader in the city was built again and the picture stood still. */
  C.gameLights = [];
  ['PointLight', 'SpotLight'].forEach(function (n) { var L = THREE[n]; THREE[n] = class extends L { constructor() { super(...arguments); this.layers.mask = 0; C.gameLights.push(this); } }; });
  var gl_ = []; C.passLights = function () {
    for (var i = 0; i < C.gameLights.length; i++) {
      var l = C.gameLights[i], q = gl_[i] || (gl_[i] = { p: new THREE.Vector3(), c: new THREE.Color() }), o = l, on = l.isPointLight && l.intensity > 0.02; for (; on && o; o = o.parent) if (!o.visible || (!o.parent && !o.isScene)) on = false;
      if (on) { var r = l.distance || 20; q.p.setFromMatrixPosition(l.matrixWorld); q.c.copy(l.color).convertSRGBToLinear().multiplyScalar(l.intensity * Math.min(26, 0.05 * r * r)); C.addDyn(q.p, q.c, r); }
    }
  };

  C.srgb = function (hex) { return new THREE.Color(hex).convertSRGBToLinear(); };

  /* ---------- tileable noise: R fbm, G ridged/cracks, B fine grain, A cells ---------- */
  function noiseTex(n) {
    var d = new Uint8Array(n * n * 4), r = C.rng(77);
    function lattice(p) { var a = new Float32Array(p * p); for (var i = 0; i < p * p; i++) a[i] = r(); return a; }
    function layer(p, out, amp, f) {
      var L = lattice(p), s = p / n;
      for (var y = 0; y < n; y++) { var fy = y * s, iy = fy | 0, ty = fy - iy; ty = ty * ty * (3 - 2 * ty); var y0 = iy * p, y1 = ((iy + 1) % p) * p;
        for (var x = 0; x < n; x++) { var fx = x * s, ix = fx | 0, tx = fx - ix; tx = tx * tx * (3 - 2 * tx); var x1 = (ix + 1) % p;
          var v = (L[y0 + ix] * (1 - tx) + L[y0 + x1] * tx) * (1 - ty) + (L[y1 + ix] * (1 - tx) + L[y1 + x1] * tx) * ty; out[y * n + x] += amp * (f ? f(v) : v); } }
    }
    var A = new Float32Array(n * n), B = new Float32Array(n * n), G = new Float32Array(n * n), i;
    for (i = 0; i < 6; i++) layer(4 << i, A, Math.pow(0.5, i + 1));
    for (i = 0; i < 5; i++) layer(5 * (1 << i), B, Math.pow(0.55, i + 1), function (v) { return 1 - Math.abs(v * 2 - 1); });
    layer(n / 2, G, 0.55); layer(n / 4, G, 0.45);
    var P = 24, px = [], py = []; for (i = 0; i < P * P; i++) { px.push(r()); py.push(r()); }
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var u = x / n * P, v = y / n * P, iu = u | 0, iv = v | 0, m1 = 9, m2 = 9;
      for (var a = -1; a < 2; a++) for (var b = -1; b < 2; b++) { var c = ((iv + a + P) % P) * P + (iu + b + P) % P, dx = iu + b + px[c] - u, dy = iv + a + py[c] - v, q = dx * dx + dy * dy; if (q < m1) { m2 = m1; m1 = q; } else if (q < m2) m2 = q; }
      var k = (y * n + x); d[k * 4] = Math.min(255, A[k] * 262); d[k * 4 + 1] = Math.min(255, B[k] * 270); d[k * 4 + 2] = G[k] * 255; d[k * 4 + 3] = Math.min(255, (Math.sqrt(m2) - Math.sqrt(m1)) * 330);
    }
    var t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
  }
  function black() { var t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; return t; }
  function white() { var t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; return t; }
  var ND = 8, U = C.U;
  function arr(n) { var a = []; for (var i = 0; i < n; i++) a.push(new THREE.Vector4(0, -999, 0, 1)); return a; }
  Object.assign(U, {
    uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uFlash: { value: 0 },
    tNoise: { value: noiseTex(512) }, tHt: { value: black() }, tHb: { value: black() }, tGlow: { value: black() }, tGrid: { value: black() }, tLt: { value: black() }, uPowerT: { value: white() },
   
    uSunW: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, uExt: { value: C.EXT }, uLampOn: { value: 1 },
    uDP: { value: arr(ND) }, uDC: { value: arr(ND) }, uDD: { value: arr(ND) }, uDN: { value: 0 },
    uSunOn: { value: 1 }, uGlowK: { value: 1.6 },
    uSunCol2: { value: new THREE.Color(0, 0, 0) }, uBounce: { value: new THREE.Color(0, 0, 0) }
  });

  C.GLSL = [
    'uniform float uTime, uNight, uWet, uRain, uFlash, uExt, uLampOn, uSunOn; uniform sampler2D tNoise, tHt, tHb, tGlow; uniform highp sampler2D tGrid, tLt;',
    'uniform vec3 uSunW, uBounce; uniform vec4 uDP[' + ND + '], uDC[' + ND + '], uDD[' + ND + ']; uniform int uDN;',
    'float h11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }',
    'float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
    'vec3 h23(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yzz) * p3.zyx); }',
    'vec2 cuv(vec2 p){ return p / (uExt * 2.0) + 0.5; }',
    'uniform sampler2D uPowerT; float uPower(vec2 p){ return texture2D(uPowerT, cuv(p)).r; }',   // 1 lit, 0 in a power cut
    // sun visibility from the building height map (used past the shadow map, and to soften its end)
    'float farSun(vec3 p){ if (uSunOn < 0.5 || uSunW.y < 0.02) return 1.0; vec3 d = uSunW / max(length(uSunW.xz), 0.05); float s = 1.0; float t = 3.0;',
    '  for (int i = 0; i < 22; i++){ vec3 q = p + d * t; if (q.y > 330.0) break; float h = texture2D(tHt, cuv(q.xz)).r * 400.0; s = min(s, clamp((q.y - h) / (0.6 + t * 0.03) + 1.0, 0.0, 1.0)); t *= 1.24; t += 1.0; }',
    '  return s; }',
    'float skyVis(vec3 p, vec3 n){ vec2 q = cuv(p.xz + n.xz * 7.0); vec4 hb = texture2D(tHb, q); float o = max(hb.r * 400.0 - p.y - n.y * 4.0, 0.0); return mix(0.2, 1.0, exp(-o * 0.036)); }'
  ].join('\n');

  // evaluated inside main(), after three's own lights, with `geometry`, `material`, `reflectedLight` in scope
  var LOCAL = [
    '{ vec3 cP = vWP, cN = inverseTransformDirection(geometry.normal, viewMatrix), cV = normalize(cameraPosition - vWP);',
    '  float cSky = skyVis(cP, cN); float cAO = 1.0;',
    '#ifdef CITY_AO', '  cAO = cityAO;', '#endif',
    '  irradiance *= cSky * cAO; iblIrradiance *= cSky * cAO; radiance *= mix(cSky, 1.0, 0.25) * cAO * mix(1.0, 0.5, smoothstep(0.7, 0.95, cN.y) * step(cP.y, 2.0));',
    '#if defined( RE_IndirectSpecular )', '  clearcoatRadiance *= mix(cSky, 1.0, 0.25);', '#ifdef CLEARCOAT', '  clearcoatRadiance *= 2.2; radiance *= 1.35;', '#endif', '#endif',
    '  irradiance += uBounce * (0.55 + 0.45 * cSky) * (1.0 - 0.35 * cN.y) * cAO; ',
    '  if (uLampOn > 0.002) {',
    '    float pw = uPower(cP.xz) * uLampOn; vec3 gl = texture2D(tGlow, cuv(cP.xz + cN.xz * 5.0)).rgb; gl = gl * gl * 6.0; irradiance += gl * pw * exp(-max(cP.y, 0.0) / 13.0) * mix(0.75 - 0.35 * cN.y, 2.4, smoothstep(0.7, 0.95, cN.y) * step(cP.y, 2.0)) * cAO;',
    '    ivec2 cc = ivec2(floor((cP.xz + uExt) / 10.0)); int gw = int(uExt * 2.0 / 10.0);',
    '    if (cc.x >= 0 && cc.y >= 0 && cc.x < gw && cc.y < gw) {',
    '      vec4 g0 = texelFetch(tGrid, ivec2(cc.x * 2, cc.y), 0), g1 = texelFetch(tGrid, ivec2(cc.x * 2 + 1, cc.y), 0);',
    '      vec3 cR = reflect(-cV, cN);',
    '      for (int i = 0; i < 8; i++) {',
    '        float id = i < 4 ? g0[i] : g1[i - 4]; if (id < 0.5) break; int k = int(id - 0.5) * 3; ivec2 b = ivec2(k % 768, k / 768);',
    '        vec4 a = texelFetch(tLt, b, 0), c = texelFetch(tLt, b + ivec2(1, 0), 0), e = texelFetch(tLt, b + ivec2(2, 0), 0);',
    // line light: the closest point to the mirror ray for the highlight, the middle for diffuse falloff
    '        vec3 L0 = a.xyz - e.xyz - cP, Ld = e.xyz * 2.0; float ll = dot(Ld, Ld); float tt = 0.5;',
    '        if (ll > 0.01) { float RL = dot(cR, Ld); tt = clamp((dot(cR, L0) * RL - dot(L0, Ld)) / max(ll - RL * RL, 0.01), 0.0, 1.0); }',
    '        vec3 L = L0 + Ld * mix(0.5, tt, 0.7); float d2 = dot(L, L), d = sqrt(d2); if (d > a.w) continue; vec3 l = L / d;',
    '        float w = 1.0 - d2 / (a.w * a.w); w *= w; float at = w / (d2 + 1.0);',
    '        if (e.w > 0.0) at *= smoothstep(0.05, 0.75, l.y * e.w + (1.0 - e.w));',              // hooded lamps shine down
    '        if (c.w > 0.5) at *= 0.55 + 0.45 * step(0.2, fract(sin(floor(uTime * 11.0) + c.w * 17.0) * 43.7));',
    '        directLight.color = c.rgb * at * pw; directLight.direction = normalize((viewMatrix * vec4(l, 0.0)).xyz); directLight.visible = true;',
    '        RE_Direct(directLight, geometry, material, reflectedLight);',
    '      } } }',
    '  for (int i = 0; i < ' + ND + '; i++) { if (i >= uDN) break; vec3 L = uDP[i].xyz - cP; float d2 = dot(L, L), R = uDP[i].w; if (d2 > R * R) continue; vec3 l = L / sqrt(d2);',
    '    float w = 1.0 - d2 / (R * R); float at = w * w / (d2 + 1.0); if (uDD[i].w > 0.0) at *= smoothstep(uDD[i].w, uDD[i].w + 0.12, dot(-l, uDD[i].xyz)) ;',
    '    directLight.color = uDC[i].rgb * at; directLight.direction = normalize((viewMatrix * vec4(l, 0.0)).xyz); directLight.visible = true; RE_Direct(directLight, geometry, material, reflectedLight); }',
    '}'
  ].join('\n');


  C.bytes = function (b64) { var x = atob(b64), n = x.length, u = new Uint8Array(n); for (var i = 0; i < n; i++) u[i] = x.charCodeAt(i); return u.buffer; };
  C.image = function (b64) { return new Promise(function (ok, no) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = no; im.src = 'data:image/webp;base64,' + b64; }); };
  C.lit = function (m, o) { m.oc = o; if (!o.key) o.key = 'c' + Math.random(); return m; };
  /* depth material for instanced/skinned/clip shapes */
  C.depth = function (o) {
    var m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: o.side || THREE.FrontSide });
    m.onBeforeCompile = function (sh) {
      Object.assign(sh.uniforms, U, o.uniforms || {});
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + (o.vpars || '')).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vert || ''));
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + (o.fpars || '')).replace('#include <map_fragment>', '#include <map_fragment>\n' + (o.frag || ''));
    };
    m.customProgramCacheKey = function () { return 'd' + o.key; };
    return m;
  };

  var LFB = null;
  /* Every material of the game goes through this one hook, so the whole city shares one light model without touching game.js.
     Colours in game.js are plain display values: they are turned into linear light here and the final pass turns them back.
     m.oc = { key, vpars, vert, fpars, diffuse, uniforms, ao } adds a surface of its own (see surfaces.js). */
  function hook(m, sh) {
    if (sh._oc || m.ocSkip) return; sh._oc = 1;
    var f = sh.fragmentShader, v = sh.vertexShader, o = m.oc || {}; if (f.indexOf('outgoingLight') < 0) return;
    var std = f.indexOf('#include <lights_physical_fragment>') >= 0, lin = '\ndiffuseColor.rgb = ocLin(diffuseColor.rgb);\n';
    var pre = 'vec3 ocLin(vec3 c){ c = max(c, vec3(0.0)); return c * c * (c * 0.305306011 + 0.682171111) + c * 0.012522878; }\n';
    if (f.indexOf('#include <color_fragment>') >= 0) f = f.replace('#include <color_fragment>', '#include <color_fragment>' + (o.diffuse ? '\nfloat cityAO = 1.0; float cityRough = roughness; float cityMetal = metalness; vec3 cityEm = vec3(0.0); vec3 cityN = vec3(0.0);\n' + o.diffuse + '\n' : lin));
    else f = f.replace('#include <map_fragment>', '#include <map_fragment>' + lin);
    if (m.isMeshBasicMaterial && !m.transparent) { sh.uniforms.uGlowK = U.uGlowK; pre += '#ifdef USE_MAP\n#define ocMapK (0.85 - 0.45 * min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)))\n#else\n#define ocMapK 1.0\n#endif\nuniform float uGlowK;\n'; f = f.replace('vec3 outgoingLight = reflectedLight.indirectDiffuse;', 'vec3 outgoingLight = reflectedLight.indirectDiffuse * ' + (m.ocGlow == null ? 'uGlowK * ocMapK' : m.ocGlow.toFixed(2)) + ';'); }
    if (f.indexOf('#include <emissivemap_fragment>') >= 0) f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = ocLin(totalEmissiveRadiance);' + (o.diffuse ? '\ntotalEmissiveRadiance += cityEm;' : ''));
    if (std) {
      if (!LFB) LFB = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );', 'getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight ); directLight.color *= citySun;');
      Object.assign(sh.uniforms, U, o.uniforms || {});
      v = v.replace('#include <common>', '#include <common>\nvarying vec3 vWP;\n' + (o.vpars || '')).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vert || ''))
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + (o.normalV || '')).replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 wq = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n wq = instanceMatrix * wq;\n#endif\n vWP = (modelMatrix * wq).xyz; }');
      f = f.replace('#include <common>', '#include <common>\nvarying vec3 vWP;\n' + C.GLSL + '\n' + (o.fpars || ''));
      if (o.diffuse) f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = cityRough;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = cityMetal;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (dot(cityN, cityN) > 0.01) normal = normalize((viewMatrix * vec4(cityN, 0.0)).xyz);\n' + (o.normal || ''));
      f = f.replace('#include <lights_fragment_begin>', 'float citySun = farSun(vWP + inverseTransformDirection(normal, viewMatrix) * 0.6);\n' + LFB).replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + (o.diffuse ? '#define CITY_AO 1\n' : '') + LOCAL);
    }
    // one bad pixel must never reach the bloom: it would spread over the whole screen (a black picture)
    f = f.replace('#include <tonemapping_fragment>', 'if (!(dot(gl_FragColor.rgb, vec3(1.0)) < 1e5 && dot(gl_FragColor.rgb, vec3(1.0)) >= 0.0)) gl_FragColor.rgb = vec3(0.0); gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(60.0));\n#include <tonemapping_fragment>');
    sh.vertexShader = v; sh.fragmentShader = pre + f;
  }
  Object.defineProperty(THREE.Material.prototype, 'onBeforeCompile', { configurable: true,
    get: function () { var m = this, f = this._obc; if (m._ocw && m._ocw.f === f) return m._ocw; var w = function (sh, r) { if (f) f.call(m, sh, r); hook(m, sh); }; w.f = f; Object.defineProperty(m, '_ocw', { value: w, configurable: true, writable: true, enumerable: false }); return w; },
    set: function (f) { Object.defineProperty(this, '_obc', { value: f, configurable: true, writable: true, enumerable: false }); } });
  THREE.Material.prototype.customProgramCacheKey = function () { return (this.oc ? this.oc.key : '') + '|' + (this.ocSkip ? 's' : '') + (this.isMeshBasicMaterial ? (this.transparent ? 't' : 'g' + (this.ocGlow == null ? '' : this.ocGlow)) : '') + '|' + (this._obc || ''); };

  /* ---------- static lights ---------- */
  /* add a light: position, linear colour (already multiplied by intensity), range; o.ax: half-length vector of a tube, o.hood 0..1, o.flicker */
  C.light = function (x, y, z, col, range, o) { o = o || {}; C.lights.push({ x: x, y: y, z: z, c: col, r: range, ax: o.ax || [0, 0, 0], h: o.hood || 0, f: o.flicker || 0 }); };
  C.bakeLights = function () {
    var L = C.lights, E = C.EXT, G = E * 2 / 10, W = 768, H = Math.max(1, Math.ceil(L.length * 3 / W)), d = new Float32Array(W * H * 4), cells = new Array(G * G);
    var S = 256, gl = new Float32Array(S * S * 3);
    L.forEach(function (l, i) {
      var o = i * 12; d.set([l.x, l.y, l.z, l.r, l.c.r, l.c.g, l.c.b, l.f, l.ax[0], l.ax[1], l.ax[2], l.h], o);
      var p = l.c.r + l.c.g + l.c.b, x0 = Math.max(0, Math.floor((l.x - l.r + E) / 10)), x1 = Math.min(G - 1, Math.floor((l.x + l.r + E) / 10)), z0 = Math.max(0, Math.floor((l.z - l.r + E) / 10)), z1 = Math.min(G - 1, Math.floor((l.z + l.r + E) / 10));
      for (var z = z0; z <= z1; z++) for (var x = x0; x <= x1; x++) {
        var dx = Math.max(Math.abs(x * 10 - E + 5 - l.x) - 5, 0), dz = Math.max(Math.abs(z * 10 - E + 5 - l.z) - 5, 0), q = dx * dx + dz * dz; if (q > l.r * l.r) continue;
        var w = 1 - q / (l.r * l.r); (cells[z * G + x] = cells[z * G + x] || []).push([p * w * w / (q + 25 + l.y * l.y * 0.3), i + 1]);
      }
      var gx = (l.x + E) / (2 * E) * S, gz = (l.z + E) / (2 * E) * S, R = 4, k = Math.exp(-l.y / 18);
      for (z = -R; z <= R; z++) for (x = -R; x <= R; x++) { var ax = Math.round(gx) + x, az = Math.round(gz) + z; if (ax < 0 || az < 0 || ax >= S || az >= S) continue; var g = Math.exp(-(x * x + z * z) / 6) * 0.0016 * k, t = (az * S + ax) * 3; gl[t] += l.c.r * g; gl[t + 1] += l.c.g * g; gl[t + 2] += l.c.b * g; }
    });
    var gd = new Float32Array(G * 2 * G * 4);
    cells.forEach(function (c, i) { c.sort(function (a, b) { return b[0] - a[0]; }); for (var k = 0; k < Math.min(8, c.length); k++) gd[i * 8 + k] = c[k][1]; });
    function ft(a, w, h) { var t = new THREE.DataTexture(a, w, h, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = t.ocFree = true; return t; }
    U.tLt.value = ft(d, W, H); U.tGrid.value = ft(gd, G * 2, G);
    var g8 = new Uint8Array(S * S * 4); for (var i = 0; i < S * S; i++) { for (var j = 0; j < 3; j++) g8[i * 4 + j] = Math.min(255, Math.sqrt(gl[i * 3 + j] / 6) * 255); g8[i * 4 + 3] = 255; }
    var gt = new THREE.DataTexture(g8, S, S, THREE.RGBAFormat); gt.minFilter = gt.magFilter = THREE.LinearFilter; gt.needsUpdate = gt.ocFree = true; U.tGlow.value = gt;
  };
  /* building heights -> sun marching + sky occlusion textures. solids: {x0,x1,z0,z1,h} */
  C.bakeHeights = function () {
    var S = 1024, E = C.EXT, a = new Float32Array(S * S), k = S / (2 * E);
    C.solids.forEach(function (b) { if (b.h < 3 || b.soft) return; var x0 = Math.max(0, Math.round((b.x0 + E) * k)), x1 = Math.min(S, Math.round((b.x1 + E) * k)), z0 = Math.max(0, Math.round((b.z0 + E) * k)), z1 = Math.min(S, Math.round((b.z1 + E) * k)); for (var z = z0; z < z1; z++) for (var x = x0; x < x1; x++) { var i = z * S + x; if (a[i] < b.h) a[i] = b.h; } });
    function tex(arr, n) { var h = new Uint8Array(n * n * 4); for (var i = 0; i < n * n; i++) { h[i * 4] = Math.min(255, Math.round(arr[i] / 400 * 255)); h[i * 4 + 3] = 255; } var t = new THREE.DataTexture(h, n, n, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = t.ocFree = true; return t; }
    U.tHt.value = tex(a, S);
    var n = 256, b = new Float32Array(n * n), t = new Float32Array(n * n), q = S / n; for (var z = 0; z < n; z++) for (var x = 0; x < n; x++) { var s = 0; for (var i = 0; i < q; i++) for (var j = 0; j < q; j++) s += Math.min(a[(z * q + i) * S + x * q + j], 90); b[z * n + x] = s / (q * q); }
    for (var pass = 0; pass < 2; pass++) { for (z = 0; z < n; z++) for (x = 0; x < n; x++) { s = 0; for (i = -3; i <= 3; i++) s += b[z * n + Math.max(0, Math.min(n - 1, x + i))]; t[z * n + x] = s / 7; } for (z = 0; z < n; z++) for (x = 0; x < n; x++) { s = 0; for (i = -3; i <= 3; i++) s += t[Math.max(0, Math.min(n - 1, z + i)) * n + x]; b[z * n + x] = s / 7; } }
    U.tHb.value = tex(b, n);
  };

  /* many copies of one thing, split into blocks so the ones out of view are not drawn. list: [x, y, z, sx, sy, sz, turn, kind]; the kind arrives in the shader as instanceColor.r */
  C.tiled = function (geo, mat, list, size, kinds, shadow) {
    var cells = {}, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), out = [];
    if (!geo.boundingSphere) geo.computeBoundingSphere(); var g0 = geo.boundingSphere, gr = g0.radius + g0.center.length();
    list.forEach(function (q) { var k = Math.floor(q[0] / size) + ':' + Math.floor(q[2] / size); (cells[k] = cells[k] || []).push(q); });
    Object.keys(cells).forEach(function (k) {
      var L = cells[k], g = new THREE.BufferGeometry(), b = new THREE.Box3(), big = 0; g.index = geo.index; Object.keys(geo.attributes).forEach(function (n) { g.attributes[n] = geo.attributes[n]; });
      var im = new THREE.InstancedMesh(g, mat, L.length), a = kinds ? new Float32Array(L.length) : null;
      L.forEach(function (q, i) { M.compose(P.set(q[0], q[1], q[2]), Q.setFromAxisAngle(Y, q[6] || 0), S.set(q[3], q[4], q[5])); im.setMatrixAt(i, M); b.expandByPoint(P); big = Math.max(big, q[3], q[4], q[5]); if (a) a[i] = q[7]; });
      if (a) { im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(L.length * 3), 3); for (var j = 0; j < L.length; j++) im.instanceColor.array[j * 3] = a[j]; }
      var c = b.getCenter(new THREE.Vector3()), r = b.min.distanceTo(b.max) / 2 + gr * big + 1; g.boundingSphere = new THREE.Sphere(c, r); im.receiveShadow = true; im.castShadow = !!shadow; im.frustumCulled = true; im.userData.stat = 1; im.matrixAutoUpdate = false; sc.add(im); out.push(im);
      if (typeof TILES !== 'undefined') TILES.push({ m: im, c: c, r: r, big: gr * big, fit: 1 });
    });
    return out;
  };

  /* ---------- moving lights: call C.addDyn every frame, C.flushDyn once ---------- */
  var dl = [];
  C.addDyn = function (p, col, range, dir, cone) { dl.push({ p: p, c: col, r: range, d: dir, k: cone == null ? 0 : cone }); };
  C.flushDyn = function (cam) {
    dl.forEach(function (l) { l.s = l.p.distanceToSquared(cam) - (l.pri || 0); }); dl.sort(function (a, b) { return a.s - b.s; });
    var n = Math.min(ND, dl.length); U.uDN.value = n;
    for (var i = 0; i < n; i++) { var l = dl[i]; U.uDP.value[i].set(l.p.x, l.p.y, l.p.z, l.r); U.uDC.value[i].set(l.c.r, l.c.g, l.c.b, 0); U.uDD.value[i].set(l.d ? l.d.x : 0, l.d ? l.d.y : 0, l.d ? l.d.z : 0, l.d ? l.k : 0); }
    dl.length = 0;
  };

})();
