/* =====================================================================================
   OASIS FX  ·  environmental motion that runs on the GPU. Plain script, no npm. Load after kit.js.

     OASIS.Kit.Wind                      shared wind: { dir (radians), strength 0..2, gust 0..1 } + time uniform
     OASIS.Kit.sway(material, o)         vegetation / cloth / hanging things bend in the wind in the vertex shader
                                         o: { height: 4 (metres to full bend), amount: 0.25, freq: 1.3, base: 0 (y where bending starts) }
     OASIS.Kit.Ambient(o)                GPU particle field around the camera: no per-particle CPU work, ever
                                         o.type: dust | snow | rain | embers | bubbles | fireflies | pollen | ash | sparks
                                         o.count (scaled by quality), o.size, o.color, o.box [w,h,d], o.speed, o.opacity
     OASIS.Kit.FixedStep(hz, fn)         fixed-timestep simulation: step(dt) runs fn(h) 0..n times; .alpha for interpolation

   The scene calls OASIS.Kit.fxTick(dt, camera) once per frame (K.start does it for kit worlds).
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var K = OASIS.Kit;
  if (!K) { console.warn('[fx] load kit.js first'); return; }

  var U = { uWindT: { value: 0 }, uWindDir: { value: new THREE.Vector2(1, 0) }, uWindStr: { value: 0.6 }, uWindGust: { value: 0.4 } };
  var Wind = K.Wind = {
    uniforms: U,
    get dir() { return Math.atan2(U.uWindDir.value.y, U.uWindDir.value.x); }, set dir(a) { U.uWindDir.value.set(Math.cos(a), Math.sin(a)); },
    get strength() { return U.uWindStr.value; }, set strength(v) { U.uWindStr.value = v; },
    get gust() { return U.uWindGust.value; }, set gust(v) { U.uWindGust.value = v; }
  };

  /* ---- wind sway: offset computed in world space, converted back to the mesh's local space so it composes with
     every other shader edit (surface detail etc.) and keeps instancing. Shadows keep the rest pose (cheaper). */
  var SWAY_DECL = 'uniform float uWindT, uWindStr, uWindGust, uSwH, uSwAmt, uSwFreq, uSwBase; uniform vec2 uWindDir;\n';
  var SWAY_CODE = [
    '{',
    '  mat4 swM = modelMatrix;',
    '#ifdef USE_INSTANCING',
    '  swM = modelMatrix * instanceMatrix;',
    '#endif',
    '  vec3 swRoot = swM[3].xyz;',
    '  float swK = clamp((transformed.y - uSwBase) / uSwH, 0.0, 1.0); swK *= swK;',
    '  float ph = dot(swRoot.xz, vec2(0.37, 0.21));',
    '  float g = sin(uWindT * 0.35 + swRoot.x * 0.02) * sin(uWindT * 0.21 + swRoot.z * 0.03);',
    '  float w = (sin(uWindT * uSwFreq + ph) * 0.6 + sin(uWindT * uSwFreq * 2.3 + ph * 1.7) * 0.25 + 0.35 + g * uWindGust) * uWindStr;',
    '  vec3 off = vec3(uWindDir.x, 0.0, uWindDir.y) * w * uSwAmt * swK;',
    '  off.y = -length(off) * 0.25 * swK;',
    '  mat3 m3 = mat3(swM); float s2 = max(dot(m3[0], m3[0]), 1e-6);',
    '  transformed += (off * m3) / s2;',               // world -> local (uniform scale, orthogonal)
    '}'
  ].join('\n');
  K.sway = function (m, o) {
    if (!m || m.userData.sway) return m;
    o = o || {};
    var u = Object.assign({ uSwH: { value: o.height || 4 }, uSwAmt: { value: o.amount != null ? o.amount : 0.25 }, uSwFreq: { value: o.freq || 1.3 }, uSwBase: { value: o.base || 0 } }, U);
    m.userData.sway = u;
    var prev = m.onBeforeCompile;
    m.onBeforeCompile = function (sh, r) {
      if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev.call(this, sh, r);
      Object.assign(sh.uniforms, u);
      sh.vertexShader = SWAY_DECL + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SWAY_CODE);
    };
    var pk = m.customProgramCacheKey;
    m.customProgramCacheKey = function () { return (pk ? pk.call(this) : '') + '|sway' + (prev ? prev.toString() : ''); };
    m.needsUpdate = true;
    return m;
  };

  /* ---- GPU particles: every particle lives in a box that wraps around the camera; the vertex shader moves it with
     its own velocity, the wind and a little turbulence. One draw call per field. */
  var PRESET = {
    dust:      { count: 900,  size: 0.05, color: 0xfff2d8, speed: [0.0, 0.03, 0.0], turb: 0.25, box: [40, 14, 40], opacity: 0.35, add: true,  wind: 0.3 },
    pollen:    { count: 700,  size: 0.06, color: 0xfff0a0, speed: [0.0, 0.05, 0.0], turb: 0.4,  box: [40, 12, 40], opacity: 0.5,  add: true,  wind: 0.5 },
    snow:      { count: 2500, size: 0.09, color: 0xffffff, speed: [0.0, -1.1, 0.0], turb: 0.6,  box: [50, 24, 50], opacity: 0.85, add: false, wind: 1.0 },
    rain:      { count: 4000, size: 0.035, color: 0xb8c8e0, speed: [0.0, -14.0, 0.0], turb: 0.0, box: [40, 26, 40], opacity: 0.45, add: true, wind: 2.0, streak: 0.06 },
    embers:    { count: 500,  size: 0.08, color: 0xff8a3c, speed: [0.0, 0.9, 0.0],  turb: 0.8,  box: [30, 16, 30], opacity: 0.9,  add: true,  wind: 0.8, flicker: 1 },
    ash:       { count: 1200, size: 0.07, color: 0x8a8580, speed: [0.0, -0.35, 0.0], turb: 0.5, box: [40, 18, 40], opacity: 0.6,  add: false, wind: 1.0 },
    bubbles:   { count: 600,  size: 0.07, color: 0xcfefff, speed: [0.0, 0.8, 0.0],  turb: 0.35, box: [24, 16, 24], opacity: 0.55, add: true,  wind: 0.0, ring: 1 },
    fireflies: { count: 160,  size: 0.12, color: 0xd8ff7a, speed: [0.0, 0.0, 0.0],  turb: 1.0,  box: [40, 6, 40],  opacity: 1.0,  add: true,  wind: 0.1, flicker: 2 },
    sparks:    { count: 400,  size: 0.05, color: 0x9fe8ff, speed: [0.0, 0.4, 0.0],  turb: 1.4,  box: [24, 10, 24], opacity: 0.9,  add: true,  wind: 0.2, flicker: 1 },
    plankton:  { count: 1600, size: 0.04, color: 0xbfe8e0, speed: [0.0, -0.02, 0.0], turb: 0.3, box: [36, 20, 36], opacity: 0.4,  add: true,  wind: 0.0 }
  };
  var fields = [];
  K.Ambient = function (o) {
    o = Object.assign({}, PRESET[o && o.type] || PRESET.dust, o || {});
    var q = K.quality ? K.quality.particles : 1, n = Math.max(16, Math.round(o.count * q * (o.density || 1)));
    var g = new THREE.BufferGeometry(), seed = new Float32Array(n * 4), pos = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) { seed[i * 4] = Math.random(); seed[i * 4 + 1] = Math.random(); seed[i * 4 + 2] = Math.random(); seed[i * 4 + 3] = Math.random(); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    var mat = new THREE.ShaderMaterial({
      uniforms: Object.assign({
        uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3().fromArray(o.box) }, uVel: { value: new THREE.Vector3().fromArray(o.speed) },
        uTurb: { value: o.turb }, uSize: { value: o.size }, uColor: { value: new THREE.Color(o.color) }, uOpacity: { value: o.opacity }, uWindK: { value: o.wind },
        uFlicker: { value: o.flicker || 0 }, uRing: { value: o.ring || 0 }, uStreak: { value: o.streak || 0 }, uScale: { value: 400 }, uFade: { value: 1 }
      }, U),
      vertexShader: [
        'attribute vec4 aSeed; uniform float uT, uTurb, uSize, uWindK, uScale, uStreak, uWindT, uWindStr; uniform vec3 uCam, uBox, uVel; uniform vec2 uWindDir; varying float vA; varying vec4 vS;',
        'void main(){',
        '  vec3 v = uVel * (0.6 + aSeed.w * 0.8) + vec3(uWindDir.x, 0.0, uWindDir.y) * uWindStr * uWindK;',
        '  vec3 p = aSeed.xyz * uBox + v * uT;',
        '  p += vec3(sin(uT * 0.7 + aSeed.w * 40.0), sin(uT * 0.5 + aSeed.x * 30.0) * 0.5, cos(uT * 0.6 + aSeed.y * 50.0)) * uTurb;',
        '  vec3 rel = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;',      // wrap the box around the camera
        '  vec4 mv = viewMatrix * vec4(uCam + rel, 1.0);',
        '  vec3 e = abs(rel) / (uBox * 0.5); vA = 1.0 - smoothstep(0.7, 1.0, max(e.x, max(e.y, e.z)));',   // fade at the box edge: no popping
        '  vS = aSeed;',
        '  gl_Position = projectionMatrix * mv;',
        '  gl_PointSize = clamp(uSize * uScale / max(-mv.z, 0.1), 1.0, 48.0) * (uStreak > 0.0 ? 1.6 : 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uColor; uniform float uOpacity, uFlicker, uRing, uStreak, uT, uFade; varying float vA; varying vec4 vS;',
        'void main(){',
        '  vec2 c = gl_PointCoord - 0.5;',
        '  if (uStreak > 0.0) c.x *= 7.0;',                                // rain: a thin vertical streak
        '  float r = length(c) * 2.0; if (r > 1.0) discard;',
        '  float a = uRing > 0.5 ? smoothstep(1.0, 0.75, r) * (0.35 + smoothstep(0.55, 0.85, r)) : pow(1.0 - r, 1.6);',
        '  float f = uFlicker > 1.5 ? smoothstep(0.55, 1.0, sin(uT * (0.8 + vS.x) + vS.y * 60.0)) : uFlicker > 0.5 ? 0.6 + 0.4 * sin(uT * (6.0 + vS.z * 8.0) + vS.w * 40.0) : 1.0;',
        '  gl_FragColor = vec4(uColor * (1.0 + f * uFlicker), a * vA * f * uOpacity * uFade);',
        '}'
      ].join('\n'),
      transparent: true, depthWrite: false, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    var pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 5; pts.name = 'fx:' + (o.type || 'dust');
    var f = { points: pts, material: mat, uniforms: mat.uniforms, opts: o, set visible(v) { pts.visible = v; }, get visible() { return pts.visible; },
      dispose: function () { g.dispose(); mat.dispose(); var i = fields.indexOf(f); if (i >= 0) fields.splice(i, 1); if (pts.parent) pts.parent.remove(pts); } };
    fields.push(f);
    if (o.scene) o.scene.add(pts);
    return f;
  };

  K.fxTick = function (dt, camera, H) {
    U.uWindT.value += dt;
    for (var i = 0; i < fields.length; i++) {
      var u = fields[i].uniforms; u.uT.value += dt;
      if (camera) { u.uCam.value.copy(camera.position); u.uScale.value = (H || 720) * 0.5 / Math.tan((camera.fov || 60) * Math.PI / 360); }
    }
  };

  K.FixedStep = function (hz, fn) {
    var h = 1 / (hz || 60), acc = 0;
    return { h: h, alpha: 0, step: function (dt) { acc = Math.min(acc + dt, h * 8); var n = 0; while (acc >= h) { fn(h); acc -= h; n++; } this.alpha = acc / h; return n; } };
  };
})(window.OASIS);
