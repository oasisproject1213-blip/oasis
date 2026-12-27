/* THE LAND OF THE GODS: the living environment

   Why this exists (what made the world look washed out before):
   - the sky was a two-colour gradient with a pale horizon, and the haze used a fixed pale grey-blue at a density
     that whitened everything past ~1 km; the ambient light was lit twice (hemisphere light on top of the sky IBL);
     the night was brightened by +50 % exposure; water was a transparent sheet that could only reflect the blurred
     environment cube.

   What it does now:
   - SKY: physically based single scattering (Rayleigh + Mie + ozone, Kasten-Young air mass), with the sun's light
     taken through a thinner path for points higher in the sky, so a sunset reddens the horizon while the zenith
     stays blue. A lit cumulus deck (Beer + powder, forward-scattering silver lining, aerial perspective) and cirrus
     above it, a sun disc with limb darkening, a moon lit by the real sun (its phase follows), stars and the Milky Way
     turning with the night. The kit's sky material object is changed in place, so the image-based lighting cube
     (baked from the same material) follows the sky.
   - LIGHT and HAZE come from the same atmosphere (a JS port of the shader): sun colour = its transmittance, the
     haze colour = the horizon sky, ambient = the sky irradiance; dense ground mist only in the early morning.
   - WATER: real planar reflections (a mirrored camera with an oblique near plane on the water surface) and a
     refraction pass of what lies below the surface, both with depth, so the shader knows the true path length of
     light in the water (per-channel absorption and in-scattering), how far the reflected object is (haze on the
     reflection), Fresnel, flowing two-phase wave normals, shore foam and sun/moon glints. Water that is not on the
     current mirror plane falls back to the analytic sky.
   - DAY CYCLE: sunrise, morning, noon, golden hour, sunset, twilight, night with moonlight (the shadowed light
     follows the moon at night, never switching off, so no shader recompiles at dusk) and genuinely dark nights. */
(function () {
  'use strict';
  var LG = window.LG, PI = Math.PI, V3 = THREE.Vector3;
  var Env = LG.Env = {};
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function sstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

  /* ------------------------------------------------------------------ the atmosphere (GLSL + an exact JS twin) */
  var ESUN = 26.0;
  var BR = [5.802e-3, 13.558e-3, 33.1e-3], BM = 4.4e-3, BO = [0.65e-3, 1.881e-3, 0.085e-3], HR = 8.0, HM = 1.2, HO = 15.0;
  var ATMO = [
    'const vec3 BR = vec3(5.802e-3, 13.558e-3, 33.1e-3); const float BM = 4.4e-3; const vec3 BO = vec3(0.65e-3, 1.881e-3, 0.085e-3);',
    'const float HR = 8.0, HM = 1.2, HO = 15.0, ESUN = ' + ESUN.toFixed(1) + ';',
    'uniform vec3 uSun, uMoon, uCSun, uCLd, uCAmb; uniform float uTime, uDisc, uCover, uStarRot, uMoonE, uHaze;',
    'float airm(float c){ float z = min(degrees(acos(clamp(c, -1.0, 1.0))), 90.0); return 1.0 / (max(c, 0.0) + 0.50572 * pow(96.07995 - z, -1.6364)); }',
    'vec3 trans(float c){ return exp(-(BR * HR + BM * HM * uHaze + BO * HO) * airm(c)); }',
    'float phR(float c){ return 0.0596831 * (1.0 + c * c); }',
    'float phM(float c, float g){ float g2 = g * g; return 0.0795775 * (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5); }',
    // light from a source at L, scattered toward the eye along d. The source is seen from a point higher up the
    // view ray, so looking up at sunset the light is still white (blue zenith), at the horizon it is red.
    'vec3 inscat(vec3 d, vec3 L, float E){',
    '  float up = max(d.y, 0.0), ls = L.y + 0.32 * up * (1.0 - max(L.y, 0.0));',
    '  float m = airm(max(d.y, 0.0) + 0.002);',
    '  vec3 fex = exp(-(BR * HR + BM * HM * uHaze + BO * HO * 0.6) * m);',
    '  float c = dot(d, L);',
    '  vec3 bs = BR * phR(c) + BM * uHaze * phM(c, 0.76);',
    '  return E * trans(max(ls, 0.0)) * smoothstep(-0.2, 0.03, ls) * bs / (BR + BM * uHaze) * (1.0 - fex);',
    '}',
    'vec3 airglow(vec3 d){ return vec3(0.0007, 0.0011, 0.0026) * (1.0 + 2.0 * pow(1.0 - max(d.y, 0.0), 4.0)); }',
    'vec3 skyLight(vec3 d){ return inscat(d, uSun, ESUN) + inscat(d, uMoon, ESUN * uMoonE) + airglow(d); }',
    'float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
    'float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }',
    'float n2(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), u.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), u.x), u.y); }',
    'float fbm5(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }',
    'float fbm3(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 3; i++) { s += a * n2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }',
    // cumulus deck at 1.6 km and cirrus at 8 km; returns colour (premultiplied) and coverage. q = 5 or 3 octaves
    'vec4 clouds(vec3 d, vec3 sky, bool hi){',
    '  if (d.y <= 0.0 || uCover <= 0.0) return vec4(0.0);',
    '  vec3 Ld = uCLd, sc = uCSun, amb = uCAmb;',             // the light that reaches the deck (sun, or the moon at night) and the sky around it
    '  float t = 1.6 / max(d.y, 0.015);',
    '  vec2 p = d.xz * t * 0.55 + vec2(uTime * 0.0045, uTime * 0.0018);',
    '  float n = hi ? fbm5(p + 0.6 * vec2(fbm3(p * 0.4), fbm3(p * 0.4 + 7.3))) : fbm3(p + 0.3);',
    '  float cov = uCover, dens = smoothstep(1.0 - cov, 1.0 - cov + 0.32, n);',
    '  vec4 res = vec4(0.0);',
    '  if (dens > 0.001) {',
    '    float nl = hi ? fbm5(p + Ld.xz * 0.35 + 0.6 * vec2(fbm3(p * 0.4), fbm3(p * 0.4 + 7.3))) : n;',
    '    float dl = smoothstep(1.0 - cov, 1.0 - cov + 0.32, nl);',
    '    float beer = exp(-dl * 3.2) * 0.85 + 0.15, powder = 1.0 - exp(-dens * 5.0);',
    '    float c = dot(d, Ld);',
    '    vec3 lit = sc * beer * powder * (0.045 + 0.55 * phM(c, 0.62) * (1.0 - dens * 0.6)) + amb * (0.55 + 0.45 * (1.0 - dens)) * 0.32;',
    '    float a = dens * smoothstep(0.0, 0.08, d.y);',
    '    float ap = 1.0 - exp(-t * 0.035);',             // aerial perspective over the distance to the cloud
    '    lit = mix(lit, sky, ap); res = vec4(lit * a, a);',
    '  }',
    '  if (hi) {',                                        // cirrus, very high and thin
    '    float t2 = 8.0 / max(d.y, 0.015); vec2 q = d.xz * t2 * 0.08 + vec2(uTime * 0.0012, 0.0);',
    '    float ci = smoothstep(0.55, 0.95, fbm5(vec2(q.x * 0.5, q.y * 2.4) + fbm3(q * 1.5))) * 0.45 * smoothstep(0.02, 0.2, d.y) * (0.4 + cov);',
    '    vec3 cl = sc * (0.03 + 0.3 * phM(dot(d, Ld), 0.7)) + amb * 0.3; cl = mix(cl, sky, 1.0 - exp(-t2 * 0.02));',
    '    res.rgb += cl * ci * (1.0 - res.a); res.a += ci * (1.0 - res.a);',
    '  }',
    '  return res;',
    '}'
  ].join('\n');

  // the same atmosphere in JS (for the sun colour, the haze colour and the ambient light)
  var haze = 1.0;
  function airm(c) { var z = Math.min(Math.acos(clamp(c, -1, 1)) * 180 / PI, 90); return 1 / (Math.max(c, 0) + 0.50572 * Math.pow(96.07995 - z, -1.6364)); }
  function trans(c, o) { var m = airm(c); o = o || [0, 0, 0]; for (var i = 0; i < 3; i++) o[i] = Math.exp(-(BR[i] * HR + BM * HM * haze + BO[i] * HO) * m); return o; }
  function phR(c) { return 0.0596831 * (1 + c * c); }
  function phM(c, g) { var g2 = g * g; return 0.0795775 * (1 - g2) / Math.pow(Math.max(1 + g2 - 2 * g * c, 1e-4), 1.5); }
  var _t = [0, 0, 0];
  function inscat(d, L, E, o) {
    var up = Math.max(d[1], 0), ls = L[1] + 0.32 * up * (1 - Math.max(L[1], 0));
    var m = airm(Math.max(d[1], 0) + 0.002), c = d[0] * L[0] + d[1] * L[1] + d[2] * L[2];
    trans(Math.max(ls, 0), _t); var f = sstep(-0.2, 0.03, ls);
    for (var i = 0; i < 3; i++) {
      var fex = Math.exp(-(BR[i] * HR + BM * HM * haze + BO[i] * HO * 0.6) * m);
      var bs = BR[i] * phR(c) + BM * haze * phM(c, 0.76);
      o[i] += E * _t[i] * f * bs / (BR[i] + BM * haze) * (1 - fex);
    }
    return o;
  }
  var AG = [0.0007, 0.0011, 0.0026];
  function skyAt(d, sun, moon, moonE, o) { o = o || [0, 0, 0]; o[0] = o[1] = o[2] = 0; inscat(d, sun, ESUN, o); inscat(d, moon, ESUN * moonE, o); var k = 1 + 2 * Math.pow(1 - Math.max(d[1], 0), 4); for (var i = 0; i < 3; i++) o[i] += AG[i] * k; return o; }
  Env.skyAt = skyAt; Env.trans = trans;

  /* ------------------------------------------------------------------ the sky dome shader */
  var SKY_FS = [
    ATMO,
    'varying vec3 vD; uniform float uLin;',
    'vec3 rotA(vec3 v, vec3 k, float a){ float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }',
    'vec3 stars(vec3 d){',
    '  vec3 sd = rotA(d, normalize(vec3(0.0, 0.42, -0.91)), uStarRot);',
    '  vec3 col = vec3(0.0);',
    '  for (int L = 0; L < 2; L++) {',
    '    float sc = L == 0 ? 170.0 : 420.0; vec3 p = sd * sc, i = floor(p), f = fract(p) - 0.5;',
    '    float h = h31(i + float(L) * 17.0);',
    '    float th = L == 0 ? 0.972 : 0.93;',
    '    if (h > th) { vec3 o = (vec3(h31(i + 1.3), h31(i + 2.7), h31(i + 5.1)) - 0.5) * 0.5; float r = length(f - o);',
    '      float mag = pow((h - th) / (1.0 - th), L == 0 ? 2.5 : 4.0) * (L == 0 ? 0.55 : 0.06);',
    '      float tw = 0.75 + 0.25 * sin(uTime * (2.0 + h * 9.0) + h * 80.0);',
    '      vec3 tint = mix(vec3(1.0, 0.78, 0.6), vec3(0.7, 0.82, 1.0), h31(i + 9.1));',
    '      col += tint * mag * tw * smoothstep(L == 0 ? 0.3 : 0.32, 0.0, r); }',
    '  }',
    // the Milky Way: a soft band of unresolved stars with dark dust lanes
    '  vec3 g = normalize(vec3(0.38, 0.22, 0.9)); float b = dot(sd, g);',
    '  vec3 ax = normalize(cross(g, vec3(0.0, 1.0, 0.0))); vec2 gp = vec2(atan(dot(sd, ax), dot(sd, cross(g, ax))), b);',
    '  float band = exp(-b * b / 0.018), core = exp(-pow(length(vec2(gp.x - 0.6, b * 2.2)), 2.0) * 1.6);',
    '  float cl = fbm5(gp * vec2(5.0, 9.0)), dust = smoothstep(0.45, 0.75, fbm5(gp * vec2(9.0, 22.0) + 3.1));',
    '  float mw = band * (0.45 + cl) * (1.0 - dust * 0.75 * exp(-b * b / 0.004)) * (1.0 + core * 1.5);',
    '  col += vec3(0.75, 0.8, 1.0) * mw * 0.0045 + vec3(1.0, 0.85, 0.65) * core * band * 0.003;',
    '  return col;',
    '}',
    'void main(){',
    '  vec3 d = normalize(vD);',
    '  vec3 dd = vec3(d.x, max(d.y, 0.0), d.z); dd = normalize(dd + vec3(0.0, 0.001, 0.0));',
    '  vec3 sky = skyLight(dd);',
    '  float night = 1.0 - smoothstep(-0.2, 0.02, uSun.y);',
    '  float ext = exp(-(0.03) * airm(max(d.y, 0.0)));',           // stars dim toward the horizon
    '  if (d.y > -0.02 && night > 0.0) { vec3 st = stars(d) * night * ext * smoothstep(-0.02, 0.06, d.y);',
    // in the world the night sky is a deep moonlit blue, paler toward the hills, with a rich field of stars (the intro keeps its own black)
    '    if (uLin > 0.5) { float hz = pow(1.0 - max(d.y, 0.0), 5.0); st = st * 2.6 + (vec3(0.0042, 0.0085, 0.024) + vec3(0.012, 0.018, 0.032) * hz) * night; }',
    '    sky += st; }',
    // the moon: a sphere lit by the real sun, so its phase is right; faint maria; a soft halo
    '  float mr = 0.0105, md = dot(d, uMoon);',
    '  if (md > cos(mr * 1.2) && uMoon.y > -0.05) {',
    '    vec3 T = normalize(cross(uMoon, vec3(0.0, 1.0, 0.0))), B = cross(T, uMoon);',
    '    vec2 q = vec2(dot(d, T), dot(d, B)) / mr; float r2 = dot(q, q);',
    '    if (r2 < 1.0) { vec3 n = T * q.x + B * q.y - uMoon * sqrt(1.0 - r2);',
    '      float lit = max(dot(n, uSun), 0.0); float alb = 0.55 + 0.45 * smoothstep(0.35, 0.7, fbm5(q * 2.3 + 4.0));',
    '      vec3 mc = vec3(1.0, 0.96, 0.9) * lit * alb * 2.2 * trans(max(uMoon.y, 0.0)) + 0.004;',
    '      sky = mix(sky + mc, mc + sky * 0.2, smoothstep(1.0, 0.92, r2)); }',
    '  }',
    '  float mPh = 0.5 + 0.5 * dot(-uMoon, uSun);',
    '  sky += vec3(0.5, 0.55, 0.65) * exp(-(1.0 - max(md, 0.0)) * 900.0) * 0.06 * mPh * smoothstep(-0.05, 0.05, uMoon.y) * night;',
    // the sun: a disc with limb darkening, HDR so bloom picks it up
    '  float mu = dot(d, uSun);',
    '  if (mu > 0.99995) { float r = sqrt(max(0.0, 1.0 - (1.0 - mu) / (1.0 - 0.99995))); sky += ESUN * trans(max(uSun.y, 0.0)) * (0.4 + 0.6 * r) * 3.5 * uDisc * smoothstep(-0.02, 0.0, uSun.y); }',
    '  vec4 cl = clouds(d, sky, true); sky = sky * (1.0 - cl.a) + cl.rgb;',
    // below the horizon: dark ground lit by the sky (only the env cube and the far sea horizon ever see it)
    '  if (d.y < 0.0) { vec3 gnd = vec3(0.16, 0.15, 0.11) * (skyLight(vec3(0.0, 1.0, 0.0)) * 1.2 + ESUN * trans(max(uSun.y, 0.0)) * max(uSun.y, 0.0) * 0.06);',
    '    sky = mix(sky, gnd, smoothstep(0.0, -0.06, d.y)); }',
    // the linear-light world encodes to sRGB at the end, which pales a physically lit sky: restore the deep blue overhead
    '  if (uLin > 0.5) { float sl = dot(sky, vec3(0.2126, 0.7152, 0.0722)); sky = max(mix(vec3(sl), sky, 1.32 + 0.25*max(d.y, 0.0)), 0.0); }',
    '  gl_FragColor = vec4(sky, 1.0);',
    '  #include <encodings_fragment>',
    '}'
  ].join('\n');

  var U = {   // shared uniforms (sky, water); filled from the kit sky material in init()
    uMoon: { value: new V3(0, -1, 0) }, uCSun: { value: new V3() }, uCLd: { value: new V3(0, 1, 0) }, uCAmb: { value: new V3() }, uCover: { value: 0.42 }, uStarRot: { value: 0 }, uMoonE: { value: 0.012 }, uHaze: { value: 1.0 }
  };
  Env.U = U;
  var look = null, ctx = null, legacyMat = null;

  /* ------------------------------------------------------------------ water normals (tileable, generated once) */
  function normalTex() {
    var N = 256, data = new Uint8Array(N * N * 4), waves = [], rnd = K_rng(77);
    for (var k = 0; k < 48; k++) {
      var f = 2 + Math.floor(Math.pow(rnd(), 1.6) * 26), a = rnd() * PI * 2;
      var kx = Math.round(Math.cos(a) * f), ky = Math.round(Math.sin(a) * f); if (!kx && !ky) kx = 2;
      waves.push([kx, ky, 0.9 / Math.pow(Math.hypot(kx, ky), 1.45), rnd() * PI * 2]);
    }
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var dx = 0, dy = 0, h = 0;
      for (k = 0; k < waves.length; k++) { var w = waves[k], ph = 2 * PI * (w[0] * x + w[1] * y) / N + w[3], c = Math.cos(ph); dx += w[2] * w[0] * c; dy += w[2] * w[1] * c; h += w[2] * Math.sin(ph); }
      var nx = -dx * 0.55, ny = -dy * 0.55, l = Math.hypot(nx, ny, 1), i = (y * N + x) * 4;
      data[i] = (nx / l * 0.5 + 0.5) * 255; data[i + 1] = (ny / l * 0.5 + 0.5) * 255; data[i + 2] = (1 / l * 0.5 + 0.5) * 255; data[i + 3] = clamp(h * 0.25 + 0.5, 0, 1) * 255;
    }
    var t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
    return t;
  }
  function K_rng(s) { return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

  /* ------------------------------------------------------------------ the water material */
  var W = {
    tRefl: { value: null }, tReflD: { value: null }, tRefr: { value: null }, tRefrD: { value: null },
    uReflM: { value: new THREE.Matrix4() }, uReflIP: { value: new THREE.Matrix4() }, uRefrIP: { value: new THREE.Matrix4() },
    uHave: { value: new THREE.Vector3(0, 0, 0) }, uRes: { value: new THREE.Vector2(1, 1) }, uPlaneY: { value: -1.2 },
    uLDir: { value: new V3(0, 1, 0) }, uLCol: { value: new THREE.Color(0, 0, 0) }, uAmb: { value: new THREE.Color(0.2, 0.25, 0.3) },
    tNorm: { value: null }, uWT: { value: 0 }, uDbg: { value: 0 }
  };
  var WATER_VS = [
    'attribute float aDepth; attribute vec2 aFlow; varying vec3 vWP; varying float vDepth; varying vec2 vFlow;',
    'void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz; vDepth = aDepth; vFlow = aFlow;',
    '  gl_Position = projectionMatrix * viewMatrix * wp; }'
  ].join('\n');
  var WATER_FS = [
    ATMO,
    'uniform sampler2D tRefl, tReflD, tRefr, tRefrD, tNorm; uniform mat4 uReflM, uReflIP, uRefrIP; uniform vec3 uHave; uniform vec2 uRes;',
    'uniform float uSea, uDbg, uPlaneY, uWT, uDepthC, uWave, uFoamK, uFog, uFogFall, uFogH; uniform vec3 uLDir, uLCol, uAmb, uAbs, uScat, uBed, uFogCol;',
    'varying vec3 vWP; varying float vDepth; varying vec2 vFlow;',
    'vec3 vpos(mat4 ip, vec2 uv, float z){ vec4 p = ip * vec4(uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); return p.xyz / p.w; }',
    'vec2 tn(vec2 p){ return texture2D(tNorm, p).xy * 2.0 - 1.0; }',
    'void main(){',
    '  vec3 toE = cameraPosition - vWP; float dist = length(toE); vec3 V = toE / dist;',
    '  vec2 p = vWP.xz;',
    // two-phase flow (no stretching), plus two wind layers that cross it
    '  float ph = uWT * 0.35, f0 = fract(ph), f1 = fract(ph + 0.5), wA = 1.0 - abs(2.0 * f0 - 1.0);',
    '  vec2 fl = vFlow * 2.2;',
    '  vec2 n1 = tn((p - fl * f0) / 7.0) * wA + tn((p - fl * f1) / 7.0 + 0.37) * (1.0 - wA);',
    '  vec2 n2 = tn(p / 2.6 + uWT * vec2(0.031, 0.019)), n3 = tn(p / 21.0 - uWT * vec2(0.006, -0.009));',
    '  float fade = 1.0 / (1.0 + dist * 0.012);',
    '  vec2 nxz = (n1 * 0.55 + n2 * 0.35 * fade + n3 * 0.6) * uWave;',
    '  vec3 N = normalize(vec3(nxz.x, 1.0, nxz.y));',
    '  vec3 Nf = normalize(vec3(nxz.x * 0.5, 1.0, nxz.y * 0.5));',
    '  float cosV = max(dot(Nf, V), 0.0);',
    '  float F = 0.02 + 0.98 * pow(1.0 - cosV, 5.0);',
    '  vec2 suv = gl_FragCoord.xy / uRes;',
    '  float onPlane = 1.0 - smoothstep(0.6, 3.0, abs(vWP.y - uPlaneY));',
    // ---- reflection
    '  vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.002; R = normalize(R);',
    '  vec3 skyR = skyLight(R); vec4 cR = clouds(R, skyR, false); skyR = skyR * (1.0 - cR.a) + cR.rgb;',
    '  vec3 refl = skyR;',
    '  if (uHave.x > 0.5 && onPlane > 0.0) {',
    '    vec4 rc = uReflM * vec4(vWP, 1.0); vec2 ruv = rc.xy / rc.w + nxz * 0.045 * vec2(1.0, 0.6);',
    '    ruv = clamp(ruv, vec2(0.001), vec2(0.999));',
    '    vec3 pr = texture2D(tRefl, ruv).rgb;',
    '    if (uHave.z > 0.5) { float zr = texture2D(tReflD, ruv).r;',
    '      if (zr < 0.99999) { float rd = length(vpos(uReflIP, ruv, zr)); float extra = max(rd - dist, 0.0);',
    '        float fd = uFog * exp(-uFogFall * max(vWP.y - uFogH, 0.0)); pr = mix(pr, uFogCol, 1.0 - exp(-fd * extra)); } }',
    '    refl = mix(refl, pr, onPlane);',
    '  }',
    // ---- what lies below: the bed (refraction pass) seen through the water
    // the sea's level also fills hollows inland: there it is a still pond over an earthen bed, with no surf
    '  float pond = uSea * (1.0 - smoothstep(1500.0, 1900.0, vWP.x + vWP.z)); vec3 kA = mix(uAbs, vec3(0.75, 0.3, 0.26), pond), kS = mix(uScat, vec3(0.02, 0.05, 0.04), pond), kB = mix(uBed, vec3(0.16, 0.15, 0.09), pond);',
    '  vec3 Lin = uLCol * max(uLDir.y, 0.0) + uAmb;',      // light that reaches into the water
    '  float thick = max(max(vDepth, uDepthC), 0.3) / max(V.y, 0.12) * 1.15; vec3 bed = kB * Lin * 0.35;',
    '  if (uHave.y > 0.5 && onPlane > 0.5) {',
    '    vec2 duv = suv + nxz * 0.028 * clamp(thick * 0.5, 0.0, 1.0);',
    '    float zb = texture2D(tRefrD, duv).r; vec3 vb = vpos(uRefrIP, duv, zb);',
    '    float th = length(vb) - dist;',
    '    if (th < 0.0) { duv = suv; zb = texture2D(tRefrD, duv).r; vb = vpos(uRefrIP, duv, zb); th = length(vb) - dist; }',
    '    thick = zb > 0.99999 ? 60.0 : max(th, 0.0); bed = texture2D(tRefr, duv).rgb;',
    '    if (vDepth > 0.01) { float g = vDepth / max(V.y, 0.12); thick = clamp(thick, g * 0.5, g * 2.5); }',
    '  }',
    '  thick = mix(thick, 0.6 / max(V.y, 0.12), pond * 0.85); bed = mix(bed, kB * Lin * 0.35, pond * 0.85);',
    '  vec3 T = exp(-kA * thick);',
    '  vec3 under = bed * T + kS * Lin * (1.0 - T);',
    // ---- foam: broken lace along the very edge only, so wide shallows stay clear water over their bed
    '  float fm = (1.0 - smoothstep(0.0, 0.2, vDepth > 0.01 ? vDepth : uHave.y > 0.5 && onPlane > 0.5 ? thick * V.y : 1.0)) * uFoamK * (1.0 - pond);',
    '  float fn = texture2D(tNorm, p / 3.0 + vec2(uWT * 0.02, 0.0)).a * texture2D(tNorm, p / 1.3 - vFlow * uWT * 0.3).a;',
    '  fm *= smoothstep(0.24, 0.46, fn + fm * 0.12) * 0.8;',
    // ---- sun / moon glints
    '  vec3 H = normalize(uLDir + V); float nh = max(dot(N, H), 0.0);',
    '  float fh = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);',
    '  vec3 spec = uLCol * (pow(nh, 1400.0) * 90.0 + pow(nh, 160.0) * 2.2) * fh * smoothstep(-0.02, 0.05, uLDir.y);',
    '  vec3 col = mix(under, refl, F) + spec * (1.0 - fm);',
    '  col = mix(col, Lin * 0.75, fm * 0.85);',
    '  if (uDbg > 0.5) col = uDbg < 1.5 ? refl : uDbg < 2.5 ? under : uDbg < 3.5 ? spec : vec3(F, onPlane, fm);',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');
  // presets per kind of water: absorption per metre, in-scattering albedo, bed colour
  var KINDS = {
    river: { abs: [0.55, 0.32, 0.34], scat: [0.075, 0.085, 0.055], bed: [0.42, 0.36, 0.26], wave: 0.75, foam: 1.0 },
    lake:  { abs: [0.42, 0.11, 0.09], scat: [0.012, 0.06, 0.07], bed: [0.36, 0.34, 0.26], wave: 0.55, foam: 0.0 },
    sea:   { abs: [0.45, 0.08, 0.05], scat: [0.008, 0.05, 0.1], bed: [0.62, 0.55, 0.4], wave: 1.0, foam: 1.0 },
    tank:  { abs: [0.38, 0.12, 0.1], scat: [0.02, 0.09, 0.085], bed: [0.5, 0.46, 0.38], wave: 0.35, foam: 0.0 },
    milk:  { abs: [0.02, 0.02, 0.03], scat: [0.8, 0.79, 0.74], bed: [0.9, 0.9, 0.86], wave: 0.3, foam: 0.0 }
  };
  Env.waterMaterial = function (kind, o) {
    o = o || {}; var P = KINDS[kind] || KINDS.lake;
    if (!W.tNorm.value) W.tNorm.value = normalTex();
    var u = Object.assign({}, W, U, look ? { uSun: look.sky.material.uniforms.uSun, uTime: look.sky.material.uniforms.uTime, uDisc: look.sky.material.uniforms.uDisc } : { uSun: { value: new V3(0, 1, 0) }, uTime: { value: 0 }, uDisc: { value: 1 } });
    var cu = look && look.passes && look.passes.composite && look.passes.composite.uniforms;
    u.uFog = cu ? cu.uFog : { value: 0 }; u.uFogCol = cu ? cu.uFogCol : { value: new THREE.Color() }; u.uFogFall = cu ? cu.uFogFall : { value: 0.02 }; u.uFogH = cu ? cu.uFogH : { value: 0 };
    u.uAbs = { value: new V3().fromArray(o.abs || P.abs) }; u.uScat = { value: new V3().fromArray(o.scat || P.scat) }; u.uBed = { value: new V3().fromArray(o.bed || P.bed) };
    u.uDepthC = { value: o.depth != null ? o.depth : 0 }; u.uWave = { value: o.wave != null ? o.wave : P.wave }; u.uSea = { value: kind === 'sea' ? 1 : 0 }; u.uFoamK = { value: o.foam != null ? o.foam : P.foam };
    var m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: WATER_VS, fragmentShader: WATER_FS, fog: false, lights: false });
    m.defaultAttributeValues = { aDepth: [0], aFlow: [0.05, 0.02] };
    m.userData.water = kind; m.extensions = { derivatives: false };
    return m;
  };

  /* ------------------------------------------------------------------ planar reflection + refraction passes */
  var R = { on: false, frame: 0, done: -1, meshes: [], hide: [], pools: [], plane: LG.SEA != null ? LG.SEA : -1.2, have: false, last: -99, q: null, scale: 0.5, rtA: null, rtB: null,
    camA: new THREE.PerspectiveCamera(), camB: new THREE.PerspectiveCamera(), main: null, hasDepth: false, lastSeen: -99 };
  var _p = new V3(), _q = new THREE.Vector4(), _pl = new THREE.Plane(), _n = new V3(), _v = new V3(), _tgt = new V3(), _rot = new THREE.Matrix4(), _la = new V3(), _sz = new THREE.Vector2();
  function makeRT(w, h) {
    var rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, stencilBuffer: false });
    rt.texture.generateMipmaps = false;
    if (R.hasDepth) { rt.depthTexture = new THREE.DepthTexture(w, h); rt.depthTexture.type = THREE.UnsignedIntType; rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter; }
    return rt;
  }
  function sizeRT(rt, w, h) { if (rt && rt.width === w && rt.height === h) return rt; R.made = (R.made || 0) + 1; R.lastSize = w + 'x' + h; if (rt) { if (rt.depthTexture) rt.depthTexture.dispose(); rt.dispose(); } return makeRT(w, h); }
  // the oblique near plane (Lengyel): replaces the near plane of P with the given camera-space plane
  function oblique(P, plane) {
    var e = P.elements;
    _q.x = (Math.sign(plane.x) + e[8]) / e[0]; _q.y = (Math.sign(plane.y) + e[9]) / e[5]; _q.z = -1; _q.w = (1 + e[10]) / e[14];
    var s = 2 / (plane.x * _q.x + plane.y * _q.y + plane.z * _q.z + plane.w * _q.w);
    e[2] = plane.x * s; e[6] = plane.y * s; e[10] = plane.z * s + 1; e[14] = plane.w * s;
  }
  var _cp = new THREE.Vector4();
  function camPlane(cam, nx, ny, nz, y) { _pl.setFromNormalAndCoplanarPoint(_n.set(nx, ny, nz), _p.set(0, y, 0)); _pl.applyMatrix4(cam.matrixWorldInverse); _cp.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant); return _cp; }
  // the water body the camera is looking at: on or under the camera, or the first one along three view rays
  function pickPlane(cam) {
    var c = cam.position, w = LG.water(c.x, c.z), best = null, bd = 1e9;
    if (w > -999) { best = w; bd = 0; }
    R.pools.forEach(function (pl) { var d = Math.hypot(c.x - pl.x, c.z - pl.z) - pl.r; if (d < 40 && d < bd && c.y > pl.y) { bd = Math.max(0, d); best = pl.y; } });
    if (best == null) {
      cam.getWorldDirection(_v); _v.y = 0; if (_v.lengthSq() < 1e-6) _v.set(0, 0, -1); _v.normalize();
      var A = [0, 0.5, -0.5, 1.0, -1.0], S = [6, 14, 26, 42, 64, 95, 140, 200, 280, 380];
      for (var a = 0; a < A.length && best == null; a++) {
        var ca = Math.cos(A[a]), sa = Math.sin(A[a]), dx = _v.x * ca - _v.z * sa, dz = _v.x * sa + _v.z * ca;
        for (var s = 0; s < S.length; s++) { var x = c.x + dx * S[s], z = c.z + dz * S[s], h = LG.water(x, z); if (h > -999 && h < c.y) { if (S[s] < bd) { bd = S[s]; best = h; } break; } }
      }
    }
    R.pd = bd; return best;
  }
  /* what each pass draws: the mirror only needs what stands above the water (small things only near by, nothing
     far beyond the haze), the refraction only what reaches below the surface near the eye. Every mesh's world
     bounding sphere is tested against those rules, so the two passes cost a fraction of the main view. */
  var LST = { list: null, at: -1 }, _sp = new THREE.Sphere();
  function collect(scene) {
    var out = [];
    scene.traverse(function (o) {
      if (!(o.isMesh || o.isPoints || o.isLine) || o === (look && look.sky) || R.meshes.indexOf(o) >= 0) return;
      var g = o.geometry; if (!g) return; if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingSphere) return;
      if (o.isInstancedMesh) instSphere(o);
      out.push(o);
    });
    LST.list = out; LST.at = R.frame;
  }
  // an instanced mesh's own sphere covers all of its instances (refreshed with the list); r1 is one instance's size
  var _im = new THREE.Matrix4(), _ip = new V3(), _box = new THREE.Box3();
  function instSphere(o) {
    var n = o.instanceMatrix.count, a = o.instanceMatrix.array, gr = o.geometry.boundingSphere.radius, sc = 1;
    _box.makeEmpty();
    for (var i = 0; i < n; i++) { var k = i * 16; _ip.set(a[k + 12], a[k + 13], a[k + 14]); _box.expandByPoint(_ip); sc = Math.max(sc, Math.hypot(a[k], a[k + 1], a[k + 2])); }
    var u = o.userData._ws || (o.userData._ws = { s: new THREE.Sphere(), r1: 0 });
    if (_box.isEmpty()) { u.s.center.set(0, -1e6, 0); u.s.radius = 0; } else { _box.getBoundingSphere(u.s); u.s.radius += gr * sc; u.s.applyMatrix4(o.matrixWorld); }
    u.r1 = gr * sc;
  }
  function cullPass(eye, plane, refl, vis) {
    var L = LST.list, n = 0;
    for (var i = 0; i < L.length; i++) {
      var o = L[i]; if (!o.visible) continue;
      var ws = o.userData._ws, r1;
      if (ws) { _sp.copy(ws.s); r1 = ws.r1; } else { _sp.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); r1 = _sp.radius; }
      var c = _sp.center, r = _sp.radius, d = Math.sqrt((c.x - eye.x) * (c.x - eye.x) + (c.y - eye.y) * (c.y - eye.y) + (c.z - eye.z) * (c.z - eye.z)) - r, off;
      if (refl) off = c.y + r < plane - 0.1 || d > 450 || (r1 < 4 && d > 80) || (r1 < 1.2 && d > 30);
      else off = c.y - r > plane + 0.15 || d > 110 || (r1 < 3 && d > 30);
      if (off) { o.visible = false; vis.push(o); n++; }
    }
    return n;
  }
  function renderPass(renderer, scene, cam, rt) {
    renderer.setRenderTarget(rt); renderer.state.buffers.depth.setMask(true); renderer.clear(true, true, false);
    // everything already stands where the player's own view has just placed it
    var au = scene.autoUpdate; scene.autoUpdate = false; renderer.render(scene, cam); scene.autoUpdate = au;
  }
  function prepare(renderer, scene, camera) {
    if (!R.on || R.done === R.frame || camera !== R.main) return;
    R.done = R.frame;
    if (R.q && R.q.asked > 4 && R.frame - R.q.seen > 6) { if (R.frame - R.last > 90) W.uHave.value.set(0, 0, 0); return; }   // hidden behind trees, hills or walls: no mirror needed
    // the mirror picture remembers the view it was made with, so every second frame is enough (far water every fourth);
    // what lies under the water close by is made anew every frame
    var keep = R.frame - R.last < (R.pd > 150 ? 4 : R.pd > 60 ? 3 : 2) && W.uHave.value.x > 0; if (keep && R.pd >= 45) return;
    if (Env.indoor) { W.uHave.value.set(0, 0, 0); return; }           // inside a hall or shop no water is in view
    var plane = pickPlane(camera);
    if (plane == null) { W.uHave.value.set(0, 0, 0); return; }
    if (keep && plane !== R.plane) keep = false; if (!keep) R.last = R.frame;
    R.plane = plane; W.uPlaneY.value = plane;
    if (camera.position.y < plane + 0.05) { W.uHave.value.set(0, 0, 0); return; }
    var cur = renderer.getRenderTarget();
    var tw = cur ? cur.width : renderer.getDrawingBufferSize(_sz).x, th = cur ? cur.height : _sz.y;
    W.uRes.value.set(tw, th);
    var w = Math.max(16, Math.round(tw * R.scale)), h = Math.max(16, Math.round(th * R.scale));
    if (!keep) R.rtA = sizeRT(R.rtA, Math.max(16, w), Math.max(16, h)); R.rtB = sizeRT(R.rtB, Math.max(16, w >> 1), Math.max(16, h >> 1));
    if (!LST.list || R.frame - LST.at > 240) collect(scene);
    // hide the water itself and the things not worth reflecting
    var vis = []; function hide(o) { if (o && o.visible) { o.visible = false; vis.push(o); } }
    R.meshes.forEach(hide); R.hide.forEach(hide);
    var sh = renderer.shadowMap.autoUpdate, ar = renderer.info.autoReset, ac = renderer.autoClear;
    renderer.shadowMap.autoUpdate = false; renderer.info.autoReset = false; renderer.autoClear = false;
    camera.updateMatrixWorld();
    // ---- the mirror camera
    var A = R.camA; _p.setFromMatrixPosition(camera.matrixWorld); _rot.extractRotation(camera.matrixWorld);
    if (!keep) {
    A.position.set(_p.x, 2 * plane - _p.y, _p.z);
    _rot.extractRotation(camera.matrixWorld); _la.set(0, 0, -1).applyMatrix4(_rot).add(_p);   // a point ahead of the eye
    _tgt.set(_la.x, 2 * plane - _la.y, _la.z);
    A.up.set(0, 1, 0).applyMatrix4(_rot); A.up.y = -A.up.y;
    A.lookAt(_tgt); A.far = camera.far; A.near = camera.near; A.updateMatrixWorld(); A.matrixWorldInverse.copy(A.matrixWorld).invert();
    A.projectionMatrix.copy(camera.projectionMatrix);
    W.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(A.projectionMatrix).multiply(A.matrixWorldInverse);
    oblique(A.projectionMatrix, camPlane(A, 0, 1, 0, plane - 0.05));
    A.projectionMatrixInverse.copy(A.projectionMatrix).invert(); W.uReflIP.value.copy(A.projectionMatrixInverse);
    }
    var stat = R.stat || (R.stat = [0, 0, 0, 0, 0, 0]), i0 = renderer.info.render.calls, t0 = renderer.info.render.triangles;
    var vA = [];
    try {
      if (!keep) {
        stat[4] = cullPass(A.position, plane, true, vA);
        renderPass(renderer, scene, A, R.rtA);
        vA.forEach(function (o) { o.visible = true; });
      }
      stat[0] = renderer.info.render.calls - i0; stat[1] = renderer.info.render.triangles - t0; i0 = renderer.info.render.calls; t0 = renderer.info.render.triangles;
      // ---- the refraction camera: the eye itself, keeping only what lies below the surface (no sky)
      var B = R.camB; B.position.copy(_p); B.quaternion.setFromRotationMatrix(_rot); B.updateMatrixWorld(); B.matrixWorldInverse.copy(B.matrixWorld).invert();
      B.projectionMatrix.copy(camera.projectionMatrix);
      oblique(B.projectionMatrix, camPlane(B, 0, -1, 0, plane + 0.08));
      B.projectionMatrixInverse.copy(B.projectionMatrix).invert(); W.uRefrIP.value.copy(B.projectionMatrixInverse);
      // the bed only shows through water close by: further out the surface is mostly mirror, so no refraction pass
      var near = R.pd < 45 && camera.position.y - plane < 40;
      if (look && look.sky) hide(look.sky);
      if (near) { stat[5] = cullPass(_p, plane, false, vis); renderPass(renderer, scene, B, R.rtB); }
      stat[2] = renderer.info.render.calls - i0; stat[3] = renderer.info.render.triangles - t0;
    } finally {
      renderer.shadowMap.autoUpdate = sh; renderer.info.autoReset = ar; renderer.autoClear = ac;
      renderer.setRenderTarget(cur);
      vA.forEach(function (o) { o.visible = true; }); vis.forEach(function (o) { o.visible = true; });
    }
    W.tRefl.value = R.rtA.texture; W.tRefr.value = R.rtB.texture;
    W.tReflD.value = R.rtA.depthTexture || null; W.tRefrD.value = R.rtB.depthTexture || null;
    W.uHave.value.set(1, near && R.hasDepth ? 1 : 0, R.hasDepth ? 1 : 0); R.near = near;
  }
  function hook(mesh) { mesh.castShadow = false; mesh.renderOrder = 5;   /* after the solid things, so water behind trees and walls is known to be hidden */
     mesh.receiveShadow = false; mesh.userData.noShadow = true; mesh.onBeforeRender = function (renderer, scene, camera) { prepare(renderer, scene, camera); if (camera === R.main) ask(renderer); }; mesh.onAfterRender = function (renderer, scene, camera) { if (R.q && R.q.open) { renderer.getContext().endQuery(R.q.open); R.q.open = 0; } }; R.meshes.push(mesh); }
  /* is any water really in sight? The graphics card counts the water pixels that pass the depth test (an occlusion
     query, read a few frames later, so nothing waits for it); without an answer the mirror is drawn as before */
  function ask(renderer) {
    var gl = renderer.getContext(); if (!gl.createQuery) return;
    var Q = R.q || (R.q = { free: [], wait: [], open: 0, asked: 0, seen: R.frame }), T = gl.ANY_SAMPLES_PASSED;
    while (Q.wait.length && gl.getQueryParameter(Q.wait[0].q, gl.QUERY_RESULT_AVAILABLE)) { var w = Q.wait.shift(); Q.asked++; if (gl.getQueryParameter(w.q, gl.QUERY_RESULT)) Q.seen = R.frame; Q.free.push(w.q); }
    if (Q.wait.length > 60) { Q.seen = R.frame; return; }          // answers are not coming: keep drawing
    var q = Q.free.pop() || gl.createQuery(); gl.beginQuery(T, q); Q.open = T; Q.wait.push({ q: q });
  }
  Env.addWater = function (mesh, pool) {
    hook(mesh);
    if (pool) { mesh.updateMatrixWorld(true); var b = new THREE.Box3().setFromObject(mesh); R.pools.push({ x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, r: Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2, y: b.max.y }); }
    return mesh;
  };
  Env.noReflect = function (o) { if (o) R.hide.push(o); };
  Env.R = R; Env.W = W;

  /* ------------------------------------------------------------------ water geometry with depth and flow */
  // a grid over a rectangle or a disc: every vertex knows its depth to the bed (and the river its flow)
  Env.waterGeometry = function (o) {
    var pos = [], dep = [], flow = [], idx = [], i, j;
    if (o.disc) {
      var RN = o.rings || 28, SN = o.segs || 96, r = o.r;
      pos.push(0, 0, 0); dep.push(Math.max(0, o.y - LG.height(o.x, o.z))); flow.push(0.04, 0.02);
      for (i = 1; i <= RN; i++) for (j = 0; j < SN; j++) {
        var rr = r * Math.pow(i / RN, 0.8), a = j / SN * PI * 2, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        pos.push(x, 0, z); dep.push(Math.max(0, o.y - LG.height(o.x + x, o.z + z))); flow.push(0.04, 0.02);
      }
      for (j = 0; j < SN; j++) idx.push(0, 1 + (j + 1) % SN, 1 + j);
      for (i = 1; i < RN; i++) for (j = 0; j < SN; j++) { var a0 = 1 + (i - 1) * SN + j, a1 = 1 + (i - 1) * SN + (j + 1) % SN, b0 = a0 + SN, b1 = a1 + SN; idx.push(a0, a1, b1, a0, b1, b0); }
    } else {
      var NX = o.nx || 64, NZ = o.nz || 64;
      for (i = 0; i <= NZ; i++) for (j = 0; j <= NX; j++) {
        var px = (j / NX - 0.5) * o.w, pz = (i / NZ - 0.5) * o.d;
        pos.push(px, 0, pz); dep.push(Math.max(0, o.y - LG.height(o.x + px, o.z + pz))); flow.push(0.06, 0.03);
      }
      for (i = 0; i < NZ; i++) for (j = 0; j < NX; j++) { var k = i * (NX + 1) + j; idx.push(k, k + NX + 1, k + 1, k + 1, k + NX + 1, k + NX + 2); }
    }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aDepth', new THREE.Float32BufferAttribute(dep, 1)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2)); g.setIndex(idx);
    g.computeBoundingSphere(); return g;
  };
  // the river: a ribbon across its full width, 9 vertices across, flowing downstream
  Env.riverGeometry = function (pts, halfW) {
    var pos = [], dep = [], flow = [], idx = [], NC = 9;
    for (var i = 0; i < pts.length; i++) {
      var p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(pts.length - 1, i + 1)], dx = p1[0] - p0[0], dz = p1[1] - p0[1], l = Math.hypot(dx, dz) || 1;
      var nx = -dz / l, nz = dx / l, y = LG.riverLevel(pts[i][0], pts[i][1]);
      // the water reaches as far as the bank it meets; where the land beside it lies under the sea's own level it settles into that
      var reach = [-1, 1].map(function (k) { for (var w = halfW - 6; w < halfW + 21; w += 3) if (LG.height(pts[i][0] + nx * w * k, pts[i][1] + nz * w * k) > y + 0.15) return w; return -halfW - 4; });
      for (var c = 0; c < NC; c++) {
        var s = (c / (NC - 1)) * 2 - 1, wr = reach[s < 0 ? 0 : 1], x = pts[i][0] + nx * Math.abs(wr) * s, z = pts[i][1] + nz * Math.abs(wr) * s, y1 = y; if (wr < 0 && Math.abs(s) > 0.5) y1 = y + (Math.min(y, LG.SEA - 0.05) - y) * Math.min(1, (Math.abs(s) - 0.5) * 2);
        var sp = (1 - s * s * 0.85) * 0.75;   // faster in the middle of the stream
        pos.push(x, y1, z); dep.push(Math.max(0, y1 - LG.height(x, z))); flow.push(dx / l * sp, dz / l * sp);
        if (i > 0 && c > 0) { var k = i * NC + c; idx.push(k - NC - 1, k - NC, k - 1, k - NC, k, k - 1); }     // facing the sky
      }
    }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aDepth', new THREE.Float32BufferAttribute(dep, 1)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2)); g.setIndex(idx);
    g.computeBoundingSphere(); return g;
  };

  /* ------------------------------------------------------------------ init: swap the sky, keep the old one for the intro */
  Env.init = function (c, lk) {
    ctx = c; look = lk;
    var sm = look.sky && look.sky.material; if (!sm) return;
    legacyMat = sm.clone();                                   // the approved intro was lit by the old sky: keep a copy
    var su = sm.uniforms;
    Object.keys(U).forEach(function (k) { su[k] = U[k]; });
    su.uLin = LG.linU;
    look.sky.renderOrder = 4;                                  // after the solid things: only the sky that shows is worked out
    U.uSun = su.uSun; U.uTime = su.uTime; U.uDisc = su.uDisc;
    sm.fragmentShader = SKY_FS; sm.needsUpdate = true;
    var r = c.stage.renderer; R.hasDepth = r.capabilities.isWebGL2 || !!r.extensions.get('WEBGL_depth_texture');
    R.main = c.camera;
    if (look.hemi) { look.hemi.color.setRGB(0.5, 0.6, 0.75); look.hemi.groundColor.setRGB(0.2, 0.18, 0.13); }
    var setQ = function () { var t = look.tier || 'high'; R.on = t !== 'low' && OASIS.settings.get('gfxWater') !== 'off'; R.scale = t === 'medium' ? 0.38 : t === 'ultra' ? 0.6 : 0.5; };
    setQ(); OASIS.on('gfx', setQ);
  };
  // the intro (approved, unchanged) keeps the image-based light of the old sky: baked once from a copy of it
  var cineEnv = null;
  Env.cineEnv = function () {
    if (cineEnv || !legacyMat || !ctx) return cineEnv;
    legacyMat.uniforms.uSun.value.copy(look.sky.material.uniforms.uSun.value); legacyMat.uniforms.uDisc.value = 0.15; legacyMat.uniforms.uTime.value = look.sky.material.uniforms.uTime.value;
    var sc = new THREE.Scene(), m = new THREE.Mesh(look.sky.geometry, legacyMat); m.scale.setScalar(100); sc.add(m);
    var pm = new THREE.PMREMGenerator(ctx.stage.renderer); cineEnv = pm.fromScene(sc, 0.02, 0.1, 1000).texture; pm.dispose();
    return cineEnv;
  };
  Env.releaseCine = function () { if (cineEnv) { cineEnv.dispose(); cineEnv = null; } };

  /* ------------------------------------------------------------------ the day */
  Env.sunDir = function (tod, o) {
    var a = (tod - 0.25) * PI * 2, el = Math.sin(a), az = Math.cos(a);
    o = o || new V3(); return o.set(az * 0.8, el, -0.35 + az * 0.1).normalize();
  };
  var S = { sun: new V3(), moon: new V3(), sky: [0, 0, 0], tmp: [0, 0, 0], fog: [0, 0, 0], col: new THREE.Color(), day: 1, night: 0, t: 0 };
  // what the last legacy day cycle set: the intro starts from it (see main.js startCine)
  Env.legacy = function (tod) {
    var a = (tod - 0.25) * PI * 2, el = Math.sin(a), az = Math.cos(a);
    var dir = [az * 0.8, Math.max(-0.4, el), -0.35 + az * 0.1];
    var day = LG.smooth(-0.08, 0.25, el), dusk = LG.smooth(0.4, 0.02, Math.abs(el));
    var col = new THREE.Color(0xfff1dc).lerp(new THREE.Color(0xff9a50), dusk * 0.8);
    var cu = look.passes.composite.uniforms, sd = new V3(dir[0], dir[1], dir[2]).normalize();
    cu.uSunDir.value.copy(sd); cu.uSunCol.value.copy(col).multiplyScalar(Math.max(0, Math.min(1, sd.y * 3 + 0.2)));
    var night = 1 - day;
    look.setFog({ density: 0.00034 + dusk * 0.00022 + night * 0.00016, color: new THREE.Color(0xc4d0dc).lerp(new THREE.Color(0xff9a60), dusk * 0.5).lerp(new THREE.Color(0x1a2238), night * 0.85).getHex(), height: 0, falloff: 0.022 });
  };
  /* tod 0..1 (0.25 sunrise, 0.5 noon, 0.75 sunset); day = the day count (moon phase, cloud cover) */
  Env.update = function (dt, tod, dayN) {
    R.frame++;
    W.uWT.value += dt;
    var sun = Env.sunDir(tod, S.sun);
    // the moon runs a little behind the sun's opposite point; its phase drifts over the days
    var lag = PI * (0.82 + 0.16 * Math.sin((dayN || 1) * 0.9));
    var ma = (tod - 0.25) * PI * 2 - lag, mel = Math.sin(ma), maz = Math.cos(ma);
    S.moon.set(maz * 0.75, mel * 0.92, -0.42 + maz * 0.1).normalize();
    var su = look.sky.material.uniforms;
    U.uMoon.value.copy(S.moon);
    U.uStarRot.value = tod * PI * 2;
    var phase = 0.5 + 0.5 * (-S.moon.dot(sun));                 // 1 = full
    U.uMoonE.value = 0.004 + 0.012 * phase;
    // cloud cover and haze change a little from day to day
    var dn = (dayN || 1), cov = 0.36 + 0.16 * Math.sin(dn * 1.7 + 0.4) + 0.06 * Math.sin(tod * PI * 6 + dn);
    U.uCover.value = cov;
    var morning = sstep(0.2, 0.25, tod) * (1 - sstep(0.31, 0.38, tod));
    haze = 1.0 + morning * 0.45 + 0.2 * Math.sin(dn * 2.3); U.uHaze.value = haze;

    var sy = sun.y, day = sstep(-0.1, 0.12, sy), night = 1 - sstep(-0.2, 0.02, sy);
    S.day = day; S.night = night;
    // the shadowed light follows the sun by day and the moon by night (never switched off: no recompiles)
    var T = trans(Math.max(sy, 0) + 0.015, S.tmp), lumT = 0.2126 * T[0] + 0.7152 * T[1] + 0.0722 * T[2];
    var sunI = 3.2 * lumT * sstep(-0.03, 0.04, sy);
    var moonUp = sstep(-0.02, 0.08, S.moon.y), moonI = 0.36 * (0.55 + 0.45 * phase) * (0.5 + 0.5 * moonUp) * night * (LG.linU.value > 0.5 ? 1.25 : 1);   // a moonlit night even under a thin moon: the city must read
    var useMoon = sunI < moonI;
    var Ld = useMoon ? S.moon : sun, Li, Lc = S.col;
    if (useMoon) { Li = moonI; Lc.setRGB(0.62, 0.74, 1.0); }
    else { Li = sunI; Lc.setRGB(T[0] / Math.max(lumT, 1e-4), T[1] / Math.max(lumT, 1e-4), T[2] / Math.max(lumT, 1e-4)); var mx = Math.max(Lc.r, Lc.g, Lc.b); if (mx > 1) Lc.multiplyScalar(1 / mx); Li *= Math.max(1, mx) * 0.85 + 0.15; }
    var ld = [Ld.x, Math.max(Ld.y, useMoon ? 0.4 : 0.06), Ld.z];   // the night light comes from high up even when the moon is low or set
    look.setSun(ld, Li, Lc.getHex());
    su.uSun.value.copy(sun);                                      // the sky always sees the real sun
    var cu = look.passes.composite.uniforms;
    cu.uSunDir.value.set(ld[0], ld[1], ld[2]).normalize(); cu.uSunCol.value.copy(Lc).multiplyScalar(Li * 0.35);
    // ambient: the sky's own light (the image-based light from the sky already does most of it)
    var zen = skyAt([0, 1, 0], [sun.x, sun.y, sun.z], [S.moon.x, S.moon.y, S.moon.z], U.uMoonE.value, S.sky);
    if (look.hemi) {
      var zl = Math.max(1e-4, (zen[0] + zen[1] + zen[2]) / 3);
      look.hemi.color.setRGB(zen[0] / zl * 0.6 + 0.4, zen[1] / zl * 0.6 + 0.4, zen[2] / zl * 0.6 + 0.4).multiplyScalar(0.5);
      if (LG.linU.value > 0.5) {
        look.hemi.intensity = Math.min(0.62, zl * 1.08) + 0.04 + night * 0.51;
        // light bounced off the sunlit ground (a cheap stand-in for global illumination): warm, from below,
        // proportional to the sun on the ground, so shaded walls, eaves and undersides are never dead grey
        var bnc = useMoon ? 0 : Li * Math.max(sy, 0) * 0.075 / look.hemi.intensity;
        look.hemi.groundColor.setRGB(0.16 + Lc.r * bnc * 0.62, 0.13 + Lc.g * bnc * 0.5, 0.09 + Lc.b * bnc * 0.34);
      } else {   // the approved creation cinematic keeps its original fill
        look.hemi.groundColor.setRGB(0.32, 0.26, 0.18).multiplyScalar(0.5);
        look.hemi.intensity = Math.min(0.32, zl * 0.55) + 0.02 + night * 0.46;
      }
      if (night > 0) look.hemi.color.lerp(NIGHT_FILL, night * 0.7);   // blue night fill
    }
    // the haze is the horizon sky, averaged around the compass (the composite adds the glow toward the sun itself)
    var f = S.fog; f[0] = f[1] = f[2] = 0; var d = [0, 0.06, 0], o = S.tmp;
    for (var i = 0; i < 6; i++) { var a = i / 6 * PI * 2; d[0] = Math.cos(a) * 0.998; d[2] = Math.sin(a) * 0.998; skyAt(d, [sun.x, sun.y, sun.z], [S.moon.x, S.moon.y, S.moon.z], U.uMoonE.value, o); f[0] += o[0] / 6; f[1] += o[1] / 6; f[2] += o[2] / 6; }
    var fogK = 0.78;
    if (LG.linU.value > 0.5) { var fl = 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; for (i = 0; i < 3; i++) f[i] = Math.max(0, fl + (f[i] - fl) * 1.3); }   // match the deepened sky
    var dens = 0.000095 + morning * (LG.linU.value > 0.5 ? 0.00022 : 0.00045) + (1 - day) * 0.00003 + 0.00004 * Math.max(0, Math.sin(dn * 2.3));
    // the morning mist lies low in the valleys (steep height falloff); by day only a clear, light haze
    look.setFog({ density: dens, color: new THREE.Color(f[0] * fogK, f[1] * fogK, f[2] * fogK).getHex(), height: 0, falloff: 0.012 + 0.07 * morning });
    cu.uFogCol.value.setRGB(f[0] * fogK, f[1] * fogK, f[2] * fogK);   // full precision (getHex clamps HDR)
    // aerial perspective (linear-light play only): far hills and ranges cool toward the sky, giving the land depth
    if (cu.uAerial) {
      var lin = LG.linU.value > 0.5;
      cu.uAerial.value = lin ? 0.00009 * (1 - night * 0.7) : 0;
      cu.uAerialCol.value.setRGB((f[0] * 0.6 + zen[0] * 0.9) * fogK, (f[1] * 0.6 + zen[1] * 0.9) * fogK, (f[2] * 0.6 + zen[2] * 0.9) * fogK);
    }
    // water lighting
    W.uLDir.value.set(ld[0], ld[1], ld[2]).normalize(); W.uLCol.value.copy(Lc).multiplyScalar(Li);
    W.uAmb.value.setRGB(zen[0] * 1.6 + f[0] * 0.6, zen[1] * 1.6 + f[1] * 0.6, zen[2] * 1.6 + f[2] * 0.6);
    // the light on the clouds (computed here once instead of per pixel)
    var sUp = sstep(-0.12, 0.02, sy) > 0.01, tc = trans(Math.max((sUp ? sy : S.moon.y) + 0.06, 0), [0, 0, 0]);
    var ck = sUp ? ESUN * sstep(-0.14, 0, sy) : ESUN * U.uMoonE.value * sstep(-0.05, 0.05, S.moon.y);
    U.uCSun.value.set(tc[0] * ck, tc[1] * ck, tc[2] * ck); U.uCLd.value.copy(sUp ? sun : S.moon);
    var sd2 = skyAt([0.97, 0.243, 0], [sun.x, sun.y, sun.z], [S.moon.x, S.moon.y, S.moon.z], U.uMoonE.value, [0, 0, 0]);
    U.uCAmb.value.set(zen[0] * 1.6 + sd2[0] * 0.6, zen[1] * 1.6 + sd2[1] * 0.6, zen[2] * 1.6 + sd2[2] * 0.6);
    // exposure: no artificial brightening at night
    ctx.stage.grade.uniforms.uExposure.value = 1.0 + night * 0.12;
    return night;
  };
  var NIGHT_FILL = new THREE.Color(0.32, 0.4, 0.62);
  Env.state = S;
})();
