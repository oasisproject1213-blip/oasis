/* =====================================================================================
   OASIS LOOK  ·  the shared "AAA" rendering layer. Plain script, no npm, no modules.
   Load after kit.js. One call upgrades a K.Stage in place:

     var look = OASIS.Kit.Look(ctx.stage, {
       sky:   { turbidity: 2.5, clouds: 0.5 },        // procedural sky dome + image-based lighting (false to keep your own)
       sun:   { dir: [0.4, 0.8, 0.3], color: 0xfff1dc, intensity: 3, range: 90 },  // soft shadows that follow the camera
       ao: true, godrays: true, autoExposure: true,     // screen-space ambient occlusion, light shafts, eye adaptation
       fog: { color: 0x9fb4c8, density: 0.012, height: 0, falloff: 0.06 }          // optional height fog (off by default)
     });
     look.shadows(object3d, { cast: true, receive: true });    // mark meshes for the shadow map
     look.setSun([x, y, z], intensity, color)                  // time of day; the sky and lighting follow
     look.setQuality('low' | 'medium' | 'high' | 'ultra')      // or let the player pick it in the pause menu

   What it adds to the frame: depth-aware post (SAO ambient occlusion at half resolution with a
   bilateral blur, screen-space light shafts from the sun, exponential height fog with sun in-scatter,
   GPU auto exposure), FXAA + light sharpening at the end, supersampling on Ultra, PCF soft shadows,
   and a PMREM environment from the sky so every MeshStandardMaterial gets real reflections.
   Everything degrades by quality level; nothing is required by kit.js.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var K = OASIS.Kit, S = OASIS.settings;
  if (!K) { console.warn('[look] load kit.js first'); return; }

  /* the graphics-quality table: every scalable feature, per tier. OASIS.Kit.quality holds the live values (worlds read
     view, particles and detail from it; event 'gfx' fires on change). Per-feature overrides come from the pause menu
     (settings gfxShadows, gfxAO, gfxAA, gfxDetail, gfxView, gfxFx: 'auto' follows the preset). */
  var TIERS = {
    low:    { shadowEvery: 2, dpr: 0.75, shadow: 1024, shadowRange: 0.6,  soft: false, ao: 0,  contact: 0,  rays: 0,  aa: 'fxaa', surface: 256,  aniso: 2,  view: 0.7,  particles: 0.4, detail: 0.5,  bloom: false, blur: false },
    medium: { shadowEvery: 2, dpr: 1.0,  shadow: 2048, shadowRange: 0.85, soft: true,  ao: 8,  contact: 0,  rays: 0,  aa: 'fxaa', surface: 512,  aniso: 4,  view: 0.85, particles: 0.7, detail: 0.75, bloom: true,  blur: false },
    high:   { shadowEvery: 1, dpr: 1.5,  shadow: 2048, shadowRange: 1.0,  soft: true,  ao: 12, contact: 10, rays: 28, aa: 'taa',  surface: 1024, aniso: 8,  view: 1.0,  particles: 1.0, detail: 1.0,  bloom: true,  blur: true },
    ultra:  { shadowEvery: 1, dpr: 2.0,  shadow: 4096, shadowRange: 1.25, soft: true,  ao: 16, contact: 16, rays: 40, aa: 'taa',  surface: 1024, aniso: 16, view: 1.25, particles: 1.3, detail: 1.25, bloom: true,  blur: true }
  };
  var ORDER = ['low', 'medium', 'high', 'ultra'];
  // per-feature overrides: which table keys each pause-menu option controls
  var OVERRIDES = { gfxShadows: ['shadow', 'shadowRange', 'soft', 'shadowEvery'], gfxAO: ['ao', 'contact'], gfxAA: ['aa'], gfxDetail: ['surface', 'aniso', 'detail'], gfxView: ['view'], gfxFx: ['particles', 'rays', 'bloom', 'blur'] };
  /* auto tier: from the actual GPU (WEBGL_debug_renderer_info), not the CPU core count. Software renderers get low,
     integrated GPUs medium, discrete GPUs high. Ultra is only ever chosen by the player. */
  function gpuTier(renderer, stageTier) {
    var name = '';
    try { var gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch (e) {}
    K.gpuName = name;
    if (/swiftshader|llvmpipe|software|basic render|microsoft basic/i.test(name)) return 'low';
    if (/nvidia|geforce|quadro|rtx|gtx|radeon\s*(rx|pro|vii|r9)|amd radeon rx|apple m[1-9]|intel.*arc/i.test(name)) return 'high';
    if (/intel|uhd|iris|radeon\(tm\) graphics|radeon graphics|vega \d+ graphics|mali|adreno|powervr|apple gpu/i.test(name)) return 'medium';
    return stageTier === 'low' ? 'low' : stageTier === 'balanced' ? 'medium' : 'high';
  }

  var FSQ_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  var COMMON = [
    'uniform sampler2D tDepth; uniform mat4 uInvProj; uniform vec2 uRes;',
    'float depthAt(vec2 uv){ return texture2D(tDepth, uv).x; }',
    'vec3 viewPos(vec2 uv, float d){ vec4 p = uInvProj * vec4(uv*2.0-1.0, d*2.0-1.0, 1.0); return p.xyz/p.w; }',
    'float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056, 0.00583715)))); }'
  ].join('\n');

  /* SAO-style ambient occlusion, half resolution */
  function aoMaterial(samples, contact) {
    return new THREE.ShaderMaterial({
      defines: { N: Math.max(samples, 1), AO_ON: samples > 0 ? 1 : 0, CS: contact || 0 },
      uniforms: { tDepth: { value: null }, uInvProj: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2() }, uProjScale: { value: 500 }, uRadius: { value: 1.2 }, uBias: { value: 0.0 }, uFrame: { value: 0 },
        uSunV: { value: new THREE.Vector3(0, 1, 0) }, uCSLen: { value: 0.6 }, uCSFar: { value: 45 } },
      vertexShader: FSQ_VS, depthTest: false, depthWrite: false,
      fragmentShader: COMMON + [
        'uniform float uProjScale, uRadius, uBias, uFrame, uCSLen, uCSFar; uniform mat4 uProj; uniform vec3 uSunV; varying vec2 vUv;',
        // contact shadows: a short screen-space march toward the sun catches the small gaps the shadow map is too coarse for
        'float contact(vec3 p){',
        '#if CS > 0',
        '  if (-p.z > uCSFar || uSunV.z > 0.98) return 1.0;',
        '  float len = uCSLen * (1.0 + -p.z * 0.02), occ = 0.0;',
        '  float j = ign(gl_FragCoord.xy + uFrame*7.31);',
        '  for (int i = 0; i < CS; i++) {',
        '    vec3 q = p + uSunV * len * (float(i) + j) / float(CS);',
        '    vec4 c = uProj * vec4(q, 1.0); vec2 suv = c.xy / c.w * 0.5 + 0.5;',
        '    if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) break;',
        '    float sz = viewPos(suv, depthAt(suv)).z, dz = sz - q.z;',
        '    if (dz > 0.02 && dz < 0.5 + len * 0.5) { occ = 1.0 - float(i) / float(CS); break; }',
        '  }',
        '  return 1.0 - occ * (1.0 - smoothstep(uCSFar * 0.6, uCSFar, -p.z));',
        '#else',
        '  return 1.0;',
        '#endif',
        '}',
        'void main(){',
        '  float d = depthAt(vUv); if (d >= 0.99999) { gl_FragColor = vec4(1.0); return; }',
        '  vec3 p = viewPos(vUv, d);',
        '  float cs = contact(p);',
        '#if AO_ON == 0',
        '  gl_FragColor = vec4(1.0, cs, 1.0, 1.0); return;',
        '#endif',
        '  vec2 px = 1.0/uRes;',
        '  vec3 px1 = viewPos(vUv + vec2(px.x, 0.0), depthAt(vUv + vec2(px.x, 0.0))), px0 = viewPos(vUv - vec2(px.x, 0.0), depthAt(vUv - vec2(px.x, 0.0)));',
        '  vec3 py1 = viewPos(vUv + vec2(0.0, px.y), depthAt(vUv + vec2(0.0, px.y))), py0 = viewPos(vUv - vec2(0.0, px.y), depthAt(vUv - vec2(0.0, px.y)));',
        '  vec3 dx = abs(px1.z - p.z) < abs(p.z - px0.z) ? px1 - p : p - px0;',     // pick the smoother side (no halos on edges)
        '  vec3 dy = abs(py1.z - p.z) < abs(p.z - py0.z) ? py1 - p : p - py0;',
        '  vec3 n = normalize(cross(dx, dy));',
        '  float rad = uRadius * uProjScale / max(-p.z, 0.1);',                        // screen radius in pixels
        '  rad = min(rad, 90.0);',
        '  if (rad < 1.0) { gl_FragColor = vec4(1.0, cs, 1.0, 1.0); return; }',                         // too far away to matter (and too noisy)
        '  float rnd = ign(gl_FragCoord.xy + uFrame*5.588) * 6.2832;',
        '  float occ = 0.0;',
        '  for (int i = 0; i < N; i++) {',
        '    float a = (float(i) + 0.5) / float(N);',
        '    float ang = rnd + float(i) * 2.39996;',                                         // golden-angle spiral
        '    vec2 off = vec2(cos(ang), sin(ang)) * max(1.5, (0.1 + 0.9 * a * a) * rad) * px;',
        '    vec2 suv = vUv + off;',
        '    float sd = depthAt(suv); if (sd >= 0.99999) continue;',
        '    vec3 v = viewPos(suv, sd) - p;',
        '    float vv = dot(v, v);',
        '    float f = max(0.0, 1.0 - vv / (uRadius*uRadius));',
        // angle-based (horizon style): flat surfaces give exactly 0, so no streaks from depth noise
        '    occ += f * max(0.0, dot(v, n) * inversesqrt(vv + 1e-5) - 0.18 - uBias);',
        '  }',
        '  float ao = clamp(1.0 - 2.4 * occ / float(N), 0.0, 1.0);',
        '  ao = mix(1.0, ao, smoothstep(1.0, 4.0, rad));',
        '  gl_FragColor = vec4(ao, cs, 1.0, 1.0);',
        '}'
      ].join('\n')
    });
  }

  /* light shafts: march toward the sun through the sky mask, half resolution */
  function raysMaterial(taps) {
    return new THREE.ShaderMaterial({
      defines: { T: taps },
      uniforms: { tDepth: { value: null }, uInvProj: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2() }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uFacing: { value: 0 }, uFrame: { value: 0 } },
      vertexShader: FSQ_VS, depthTest: false, depthWrite: false,
      fragmentShader: COMMON + [
        'uniform vec2 uSun; uniform float uFacing, uFrame; varying vec2 vUv;',
        'void main(){',
        '  if (uFacing <= 0.0) { gl_FragColor = vec4(0.0); return; }',
        '  vec2 dir = (uSun - vUv); float len = length(dir);',
        '  vec2 st = dir / float(T) * min(1.0, 0.9 / max(len, 1e-3)) * len;',
        '  vec2 uv = vUv + st * ign(gl_FragCoord.xy + uFrame*3.1);',
        '  float acc = 0.0, w = 1.0;',
        '  for (int i = 0; i < T; i++) { acc += step(0.99999, depthAt(uv)) * w; w *= 0.965; uv += st; }',
        '  float s = acc / float(T) * uFacing * smoothstep(1.3, 0.0, len);',
        '  gl_FragColor = vec4(s, s, s, 1.0);',
        '}'
      ].join('\n')
    });
  }

  /* composite: AO (bilateral-blurred), fog, shafts, exposure */
  function compositeMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null }, tDepth: { value: null }, tAO: { value: null }, tRays: { value: null }, tLum: { value: null },
        uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2() }, uAORes: { value: new THREE.Vector2() },
        uAO: { value: 0 }, uRays: { value: 0 }, uSunCol: { value: new THREE.Color(1, 0.95, 0.85) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uFog: { value: 0 }, uFogCol: { value: new THREE.Color(0.6, 0.7, 0.8) }, uFogH: { value: 0 }, uFogFall: { value: 0.05 },
        uAE: { value: 0 }, uKey: { value: 0.22 }, uAEMin: { value: 0.35 }, uAEMax: { value: 1.6 },
        uCS: { value: 0 }, uFast: { value: 0 }, uAerial: { value: 0 }, uAerialCol: { value: new THREE.Color(0.6, 0.7, 0.85) }
      },
      vertexShader: FSQ_VS, depthTest: false, depthWrite: false,
      fragmentShader: COMMON + [
        'uniform sampler2D tDiffuse, tAO, tRays, tLum; uniform mat4 uCamWorld; uniform vec2 uAORes;',
        'uniform float uAO, uRays, uFog, uFogH, uFogFall, uAE, uKey, uAEMin, uAEMax, uCS, uFast, uAerial; uniform vec3 uSunCol, uSunDir, uFogCol, uAerialCol; varying vec2 vUv;',
        'void main(){',
        '  vec3 col = texture2D(tDiffuse, vUv).rgb;',
        '  float d = depthAt(vUv);',
        '  vec3 vp = viewPos(vUv, d);',
        '  if ((uAO > 0.0 || uCS > 0.0) && d < 0.99999) {',
        '    vec2 px = 1.0 / uAORes; vec2 sum = vec2(0.0); float wsum = 0.0;',
        // depth-aware upsample of the half-res AO/contact buffer. With TAA on, 4 taps (TAA averages the noise over frames);
        // otherwise the 16-tap bilateral blur does the denoising
        '    if (uFast > 0.5) {',
        '      for (int y = 0; y <= 1; y++) for (int x = 0; x <= 1; x++) {',
        '        vec2 o = (vec2(float(x), float(y)) - 0.5) * px;',
        '        float sz = viewPos(vUv + o, depthAt(vUv + o)).z;',
        '        float w = 1.0 / (0.02 + abs(sz - vp.z) * 4.0 / max(-vp.z, 1.0));',
        '        sum += texture2D(tAO, vUv + o).rg * w; wsum += w; }',
        '    } else {',
        '      for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {',
        '        vec2 o = (vec2(float(x), float(y)) - 0.5) * px;',
        '        float sz = viewPos(vUv + o, depthAt(vUv + o)).z;',
        '        float w = 1.0 / (0.02 + abs(sz - vp.z) * 4.0 / max(-vp.z, 1.0));',
        '        sum += texture2D(tAO, vUv + o).rg * w; wsum += w; }',
        '    }',
        '    vec2 aocs = sum / wsum;',
        '    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722)), keep = 1.0 - smoothstep(1.2, 4.0, lum);',   // emissive stays bright
        '    col *= mix(1.0, aocs.x, uAO * keep);',
        '    col *= mix(1.0, aocs.y, uCS * keep);',
        '  }',
        '  vec3 wp = (uCamWorld * vec4(vp, 1.0)).xyz, cam = (uCamWorld * vec4(0.0, 0.0, 0.0, 1.0)).xyz;',
        '  vec3 vdir = normalize(wp - cam);',
        '  if (uFog > 0.0) {',
        '    float dist = d >= 0.99999 ? 4000.0 : length(wp - cam);',
        '    float dy = (d >= 0.99999 ? max(vdir.y, 0.02) * 4000.0 : wp.y - cam.y);',
        '    float k = uFogFall * dy; k = abs(k) < 1e-3 ? 1.0 : (1.0 - exp(-k)) / k;',
        '    float amount = 1.0 - exp(-uFog * exp(-uFogFall * (cam.y - uFogH)) * dist * k);',
        '    if (d >= 0.99999) amount *= 0.35;',
        '    vec3 fc = uFogCol + uSunCol * pow(max(dot(vdir, uSunDir), 0.0), 8.0) * 0.6;',
        '    col = mix(col, fc, clamp(amount, 0.0, 1.0));',
        '  }',
        // aerial perspective: distant geometry takes on the sky colour (separate from fog, height independent, very light)
        '  if (uAerial > 0.0 && d < 0.99999) { float ad = length(wp - cam); col = mix(col, uAerialCol + uSunCol * pow(max(dot(vdir, uSunDir), 0.0), 6.0) * 0.25, (1.0 - exp(-ad * uAerial)) * 0.85); }',
        '  if (uRays > 0.0) col += uSunCol * texture2D(tRays, vUv).r * uRays;',
        '  if (uAE > 0.0) { float avg = texture2D(tLum, vec2(0.5)).r; float e = clamp(uKey / max(exp(avg), 1e-3), uAEMin, uAEMax); col *= mix(1.0, e, uAE); }',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });
  }

  /* average log luminance of the frame, blended over time into a 1x1 target (eye adaptation) */
  function lumMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uRate: { value: 0.05 } },
      vertexShader: FSQ_VS, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      fragmentShader: [
        'uniform sampler2D tDiffuse; uniform float uRate;',
        'void main(){ float s = 0.0; for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) {',
        '  vec2 uv = (vec2(float(x), float(y)) + 0.5) / 8.0; uv = mix(vec2(0.5), uv, 0.85);',   // centre-weighted metering
        '  float l = dot(texture2D(tDiffuse, uv).rgb, vec3(0.2126, 0.7152, 0.0722)); s += log(l + 1e-3); }',
        '  gl_FragColor = vec4(vec3(s / 64.0), uRate); }'
      ].join('\n')
    });
  }

  /* FXAA 3.11 (console quality, compact) + a touch of contrast-adaptive sharpening, on the final LDR image */
  var FXAAShader = {
    uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uSharp: { value: 0.25 }, uAA: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: [
      'uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uSharp, uAA; varying vec2 vUv;',
      'float L(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }',
      'void main(){',
      '  vec2 px = 1.0 / uRes;',
      '  vec3 cM = texture2D(tDiffuse, vUv).rgb;',
      '  vec3 cNW = texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * px).rgb, cNE = texture2D(tDiffuse, vUv + vec2(1.0, -1.0) * px).rgb;',
      '  vec3 cSW = texture2D(tDiffuse, vUv + vec2(-1.0, 1.0) * px).rgb, cSE = texture2D(tDiffuse, vUv + vec2(1.0, 1.0) * px).rgb;',
      '  float lM = L(cM), lNW = L(cNW), lNE = L(cNE), lSW = L(cSW), lSE = L(cSE);',
      '  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));',
      '  vec3 col = cM;',
      '  if (uAA > 0.5 && lMax - lMin > max(0.0312, lMax * 0.125)) {',
      '    vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));',
      '    float red = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);',
      '    float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);',
      '    dir = clamp(dir * rcp, -8.0, 8.0) * px;',
      '    vec3 a = 0.5 * (texture2D(tDiffuse, vUv + dir * (1.0/3.0 - 0.5)).rgb + texture2D(tDiffuse, vUv + dir * (2.0/3.0 - 0.5)).rgb);',
      '    vec3 b = a * 0.5 + 0.25 * (texture2D(tDiffuse, vUv - dir * 0.5).rgb + texture2D(tDiffuse, vUv + dir * 0.5).rgb);',
      '    float lB = L(b); col = (lB < lMin || lB > lMax) ? a : b;',
      '  } else if (uSharp > 0.0) {',
      '    vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, -px.y)).rgb + texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb + texture2D(tDiffuse, vUv + vec2(-px.x, 0.0)).rgb + texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb;',
      '    float amt = uSharp * (1.0 - smoothstep(0.0, uAA > 0.5 ? 0.25 : 0.6, lMax - lMin));',
      '    col = clamp(cM + (cM * 4.0 - n) * amt * 0.25, 0.0, 1.0);',
      '  }',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  };

  /* procedural daytime/night sky (Rayleigh-ish gradient, Mie sun glow, cloud deck, stars) */
  function skyMaterial(o) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uSun: { value: new THREE.Vector3(0, 1, 0) }, uTime: { value: 0 }, uDisc: { value: 1 }, uTurb: { value: o.turbidity != null ? o.turbidity : 2.5 }, uClouds: { value: o.clouds != null ? o.clouds : 0.45 },
        uZenith: { value: new THREE.Color(o.zenith || 0x2a64c8) }, uHorizon: { value: new THREE.Color(o.horizon || 0xb9d3ec) }, uNight: { value: new THREE.Color(o.night || 0x03060f) }, uGlow: { value: new THREE.Color(o.glow || 0xffb070) }
      },
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: [
        'uniform vec3 uSun, uZenith, uHorizon, uNight, uGlow; uniform float uTime, uTurb, uClouds, uDisc; varying vec3 vD;',
        'float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
        'float n2(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), u.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), u.x), u.y); }',
        'float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n2(p); p *= 2.02; a *= .5; } return s; }',
        'void main(){',
        '  vec3 d = normalize(vD); float h = d.y;',
        '  float sunH = uSun.y, day = smoothstep(-0.12, 0.18, sunH), dusk = smoothstep(0.45, 0.0, abs(sunH - 0.02));',
        '  float mu = max(dot(d, uSun), 0.0);',
        '  vec3 sky = mix(uHorizon, uZenith, pow(smoothstep(-0.05, 0.75, h), 0.65));',
        '  sky = mix(sky, uGlow * 1.2, dusk * pow(1.0 - max(h, 0.0), 6.0) * (0.35 + 0.65 * pow(mu, 3.0)));',   // sunset band
        '  sky *= mix(0.7, 1.0, day) * (1.0 + (uTurb - 2.0) * 0.06 * (1.0 - h));',
        '  sky += vec3(1.0, 0.85, 0.65) * pow(mu, 12.0) * 0.35 * day + vec3(1.0, 0.9, 0.75) * pow(mu, 280.0) * 2.0 * day;',  // Mie halo
        '  sky += vec3(1.0, 0.95, 0.85) * smoothstep(0.9996, 0.99985, mu) * 30.0 * day * uDisc;',                                // sun disc (HDR)
        '  vec3 night = uNight + vec3(0.02, 0.03, 0.06) * pow(1.0 - max(h, 0.0), 3.0);',
        '  vec3 sd = d * 400.0; night += step(0.9975, h21(floor(sd.xz + sd.y * 3.0))) * smoothstep(0.0, 0.3, h) * 0.8;',
        '  vec3 col = mix(night, sky, day);',
        '  if (uClouds > 0.0 && h > 0.0) {',
        '    vec2 cp = d.xz / (h + 0.08) * 0.7 + vec2(uTime * 0.004, uTime * 0.0015);',
        '    float c = smoothstep(1.0 - uClouds, 1.0 - uClouds + 0.35, fbm(cp) * 0.85 + fbm(cp * 3.1) * 0.25);',
        '    float lit = 0.6 + 0.4 * pow(mu, 4.0);',
        '    vec3 cc = mix(vec3(0.05, 0.06, 0.09), mix(uGlow, vec3(1.0), 1.0 - dusk * 0.7) * lit * 1.1, day);',
        '    col = mix(col, cc, c * smoothstep(0.0, 0.15, h) * 0.9);',
        '  }',
        '  col = mix(col, uHorizon * mix(0.08, 0.85, day), smoothstep(0.0, -0.25, h));',        // below the horizon
        '  gl_FragColor = vec4(col, 1.0);',
        '  #include <encodings_fragment>',          // PMREM bakes into RGBE: without this the env map is garbage
        '}'
      ].join('\n')
    });
  }


  /* temporal anti-aliasing: the camera is jittered by a sub-pixel Halton offset every frame, and each pixel is blended
     with its own history, found by reprojecting the depth buffer with last frame's camera. History is clipped to the
     current 3x3 neighbourhood (YCoCg variance clip), so moving objects and disocclusions don't ghost; the blend gets
     more responsive with motion. Luminance-weighted (Karis) so bright HDR pixels don't flicker. Also resolves the AO
     and shadow noise across frames. Optional camera motion blur reuses the same reprojection. */
  function taaMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tHist: { value: null }, tDepth: { value: null }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
        uPrevVP: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2() }, uReset: { value: 1 }, uFeedback: { value: 0.9 } },
      vertexShader: FSQ_VS, depthTest: false, depthWrite: false,
      fragmentShader: COMMON + [
        'uniform sampler2D tDiffuse, tHist; uniform mat4 uCamWorld, uPrevVP; uniform float uReset, uFeedback; varying vec2 vUv;',
        'vec3 toY(vec3 c){ return vec3(0.25*c.r + 0.5*c.g + 0.25*c.b, 0.5*c.r - 0.5*c.b, -0.25*c.r + 0.5*c.g - 0.25*c.b); }',
        'vec3 fromY(vec3 y){ return vec3(y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z); }',
        // compress HDR before blending; NaN/inf from any shader would otherwise spread through the 3x3 clip into black blocks
        'vec3 tm(vec3 c){ if (!(dot(c, c) < 1e8)) c = vec3(0.0); c = clamp(c, 0.0, 256.0); return c / (1.0 + max(c.r, max(c.g, c.b))); }',
        'vec3 itm(vec3 c){ return c / max(4e-3, 1.0 - max(c.r, max(c.g, c.b))); }',
        'void main(){',
        '  vec2 px = 1.0 / uRes;',
        '  vec3 cur = tm(texture2D(tDiffuse, vUv).rgb);',
        '  if (uReset > 0.5) { gl_FragColor = vec4(itm(cur), 1.0); return; }',
        // closest depth in a 3x3 cross: edges of foreground objects reproject with the foreground (less smearing)
        '  float d = depthAt(vUv), dn;',
        '  dn = depthAt(vUv + vec2(px.x, 0.0)); d = min(d, dn); dn = depthAt(vUv - vec2(px.x, 0.0)); d = min(d, dn);',
        '  dn = depthAt(vUv + vec2(0.0, px.y)); d = min(d, dn); dn = depthAt(vUv - vec2(0.0, px.y)); d = min(d, dn);',
        '  vec3 wp = (uCamWorld * vec4(viewPos(vUv, d), 1.0)).xyz;',
        '  if (d >= 0.99999) wp = (uCamWorld * vec4(viewPos(vUv, 0.9999) * 1000.0, 1.0)).xyz;',   // sky: rotation only
        '  vec4 pc = uPrevVP * vec4(wp, 1.0); vec2 huv = pc.xy / pc.w * 0.5 + 0.5;',
        '  vec2 vel = (vUv - huv) * uRes; float speed = length(vel);',
        '  if (huv.x < 0.0 || huv.x > 1.0 || huv.y < 0.0 || huv.y > 1.0) { gl_FragColor = vec4(itm(cur), 1.0); return; }',
        '  vec3 m1 = vec3(0.0), m2 = vec3(0.0);',
        '  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {',
        '    vec3 c = toY(tm(texture2D(tDiffuse, vUv + vec2(float(x), float(y)) * px).rgb)); m1 += c; m2 += c * c; }',
        '  m1 /= 9.0; vec3 sd = sqrt(max(m2 / 9.0 - m1 * m1, 0.0));',
        '  float g = mix(1.25, 0.75, clamp(speed / 6.0, 0.0, 1.0));',
        '  vec3 lo = m1 - sd * g, hi = m1 + sd * g;',
        '  vec3 hist = toY(tm(texture2D(tHist, huv).rgb));',
        // clip toward the neighbourhood mean (not a box clamp: fewer colour shifts)
        '  vec3 cen = 0.5 * (hi + lo), ext = 0.5 * (hi - lo) + 1e-4, off = hist - cen, ts = abs(off / ext);',
        '  float mx = max(ts.x, max(ts.y, ts.z)); if (mx > 1.0) hist = cen + off / mx;',
        '  hist = fromY(hist);',
        '  float fb = mix(uFeedback, 0.6, clamp(speed / 12.0, 0.0, 1.0));',
        '  float wc = (1.0 - fb) / (1.0 + dot(cur, vec3(0.2126, 0.7152, 0.0722))), wh = fb / (1.0 + dot(hist, vec3(0.2126, 0.7152, 0.0722)));',
        '  vec3 res = (cur * wc + hist * wh) / (wc + wh);',
        '  gl_FragColor = vec4(itm(res), 1.0);',
        '}'
      ].join('\n')
    });
  }
  function blurMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2() }, uAmount: { value: 0 }, uFrame: { value: 0 } },
      vertexShader: FSQ_VS, depthTest: false, depthWrite: false,
      fragmentShader: COMMON + [
        'uniform sampler2D tDiffuse; uniform mat4 uCamWorld, uPrevVP; uniform float uAmount, uFrame; varying vec2 vUv;',
        'void main(){',
        '  float d = depthAt(vUv); vec3 wp = (uCamWorld * vec4(viewPos(vUv, min(d, 0.9999)) * (d >= 0.99999 ? 1000.0 : 1.0), 1.0)).xyz;',
        '  vec4 pc = uPrevVP * vec4(wp, 1.0); vec2 v = (vUv - (pc.xy / pc.w * 0.5 + 0.5)) * uAmount;',
        '  float l = length(v * uRes); if (l > 40.0) v *= 40.0 / l;',              // cap the streak length
        '  if (l < 0.75) { gl_FragColor = texture2D(tDiffuse, vUv); return; }',
        '  float j = ign(gl_FragCoord.xy + uFrame * 3.7) - 0.5; vec3 c = vec3(0.0);',
        '  for (int i = 0; i < 8; i++) c += texture2D(tDiffuse, vUv - v * ((float(i) + j) / 8.0 - 0.5)).rgb;',
        '  gl_FragColor = vec4(c / 8.0, 1.0);',
        '}'
      ].join('\n')
    });
  }
  function copyMaterial() { return new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null } }, vertexShader: FSQ_VS, fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tDiffuse, vUv); }', depthTest: false, depthWrite: false }); }
  function halton(i, b) { var f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }

  function FSQuad(mat) { this.mesh = new THREE.Mesh(new THREE.PlaneBufferGeometry(2, 2), mat); this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.cam = new THREE.Camera(); }
  FSQuad.prototype.render = function (r, target, mat) { if (mat) this.mesh.material = mat; r.setRenderTarget(target); r.render(this.scene, this.cam); };

  K.Look = function (stage, opts) {
    opts = opts || {};
    var renderer = stage.renderer, scene = stage.scene, camera = stage.camera, composer = stage.composer;
    var gl2 = renderer.capabilities.isWebGL2, hasDepthTex = gl2 || !!renderer.extensions.get('WEBGL_depth_texture');
    var look = { tier: 'high', sunLight: null, sky: null, env: null };
    var Q = function () { return TIERS[look.tier]; };

    /* ---- depth on the composer buffers (each buffer gets its own depth texture: no feedback loops) */
    function addDepth(rt) {
      if (!hasDepthTex || rt.depthTexture) return;
      var dt = new THREE.DepthTexture(); dt.type = gl2 ? THREE.UnsignedIntType : THREE.UnsignedShortType; dt.minFilter = dt.magFilter = THREE.NearestFilter;
      rt.depthTexture = dt; rt.depthBuffer = true;
    }
    addDepth(composer.renderTarget1); addDepth(composer.renderTarget2);

    /* ---- passes: [render] -> look (AO, fog, shafts, exposure) -> bloom -> grade -> FXAA */
    var half = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: false };
    var aoRT = new THREE.WebGLRenderTarget(4, 4, half), raysRT = new THREE.WebGLRenderTarget(4, 4, half);
    var lumRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RGBAFormat, depthBuffer: false });
    var aoMat = null, raysMat = null, comp = compositeMaterial(), lumMat = lumMaterial(), quad = new FSQuad(comp);
    var frame = 0, lumInit = false;
    var cu = comp.uniforms;
    if (opts.fog) { cu.uFog.value = opts.fog.density != null ? opts.fog.density : 0.01; cu.uFogCol.value.set(opts.fog.color != null ? opts.fog.color : 0x9fb4c8); cu.uFogH.value = opts.fog.height || 0; cu.uFogFall.value = opts.fog.falloff != null ? opts.fog.falloff : 0.05; }
    cu.uAE.value = opts.autoExposure === false ? 0 : (typeof opts.autoExposure === 'number' ? opts.autoExposure : 0.75);
    if (opts.exposureKey) cu.uKey.value = opts.exposureKey;

    var lookPass = new THREE.Pass();
    lookPass.needsSwap = true;
    var tmpF = new THREE.Vector3(), tmpV = new THREE.Vector3(), sunDir = new THREE.Vector3(0.4, 0.8, 0.3).normalize();
    lookPass.render = function (r, writeBuffer, readBuffer) {
      var q = Q(), depth = readBuffer.depthTexture || null, w = readBuffer.width, h = readBuffer.height;
      frame++;
      var useCS = depth && q.contact > 0 && opts.contactShadows !== false && look.sunLight && look.sunLight.visible;
      var useAO = depth && (q.ao > 0 && opts.ao !== false || useCS), useRays = depth && q.rays > 0 && opts.godrays !== false && look.sunLight;
      camera.updateMatrixWorld();
      cu.uInvProj.value.copy(camera.projectionMatrixInverse); cu.uCamWorld.value.copy(camera.matrixWorld);
      cu.uRes.value.set(w, h); cu.tDepth.value = depth; cu.tDiffuse.value = readBuffer.texture;
      if (!depth) { cu.uFog.value = 0; cu.uAerial.value = 0; }
      if (useAO) {
        if (!aoMat || aoMat.userData.n !== q.ao || aoMat.userData.cs !== q.contact) { if (aoMat) aoMat.dispose(); aoMat = aoMaterial(q.ao, q.contact); aoMat.userData.n = q.ao; aoMat.userData.cs = q.contact; }
        var aw = Math.max(1, w >> 1), ah = Math.max(1, h >> 1);
        if (aoRT.width !== aw || aoRT.height !== ah) aoRT.setSize(aw, ah);
        var au = aoMat.uniforms; au.tDepth.value = depth; au.uInvProj.value.copy(camera.projectionMatrixInverse); au.uRes.value.set(aw, ah); au.uFrame.value = frame % 64;
        au.uProjScale.value = ah * camera.projectionMatrix.elements[5] * 0.5; au.uRadius.value = opts.aoRadius || 1.2;
        au.uProj.value.copy(camera.projectionMatrix); au.uSunV.value.copy(sunDir).transformDirection(camera.matrixWorldInverse);
        au.uCSLen.value = opts.contactLength || 0.6; au.uCSFar.value = opts.contactFar || 45;
        quad.render(r, aoRT, aoMat);
        cu.tAO.value = aoRT.texture; cu.uAORes.value.set(aw, ah); cu.uAO.value = q.ao > 0 && opts.ao !== false ? (opts.aoStrength != null ? opts.aoStrength : 0.85) : 0;
        cu.uCS.value = useCS ? (opts.contactStrength != null ? opts.contactStrength : 0.55) * Math.min(1, look.sunLight.intensity / 2) : 0;
      } else { cu.uAO.value = 0; cu.uCS.value = 0; }
      cu.uFast.value = look.taaOn ? 1 : 0;
      look._depth = depth;
      if (useRays) {
        tmpV.copy(sunDir).multiplyScalar(1000).add(camera.position).project(camera);
        var facing = camera.getWorldDirection(tmpF).dot(sunDir);
        if (!raysMat || raysMat.defines.T !== q.rays) { if (raysMat) raysMat.dispose(); raysMat = raysMaterial(q.rays); }
        var rw = Math.max(1, w >> 1), rh = Math.max(1, h >> 1);
        if (raysRT.width !== rw || raysRT.height !== rh) raysRT.setSize(rw, rh);
        var ru = raysMat.uniforms; ru.tDepth.value = depth; ru.uSun.value.set(tmpV.x * 0.5 + 0.5, tmpV.y * 0.5 + 0.5); ru.uFacing.value = Math.max(0, facing) * Math.max(0, Math.min(1, sunDir.y * 4)); ru.uFrame.value = frame % 64;
        quad.render(r, raysRT, raysMat);
        cu.tRays.value = raysRT.texture; cu.uRays.value = (opts.godrayStrength != null ? opts.godrayStrength : 0.35) * (look.sunLight ? look.sunLight.intensity / 3 : 1);
      } else cu.uRays.value = 0;
      if (cu.uAE.value > 0) {
        lumMat.uniforms.tDiffuse.value = readBuffer.texture; lumMat.uniforms.uRate.value = lumInit ? 0.04 : 1; lumInit = true;
        var ac = r.autoClear; r.autoClear = false; quad.render(r, lumRT, lumMat); r.autoClear = ac;
        cu.tLum.value = lumRT.texture;
      }
      quad.render(r, this.renderToScreen ? null : writeBuffer, comp);
    };
    composer.passes.splice(1, 0, lookPass);

    /* ---- TAA (+ optional camera motion blur), right after the look pass while the image is still HDR */
    var hist = [new THREE.WebGLRenderTarget(4, 4, half), new THREE.WebGLRenderTarget(4, 4, half)], hi = 0;
    var taaMat = null, blurMat = null, blurRT = null, copyMat = null, prevVP = new THREE.Matrix4(), curVP = new THREE.Matrix4(), unjit = new THREE.Matrix4(), histOK = false, lastCamPos = new THREE.Vector3(1e9, 0, 0);
    look.taaOn = false; look.motionBlur = 0;
    var taaPass = new THREE.Pass(); taaPass.needsSwap = true;
    taaPass.render = function (r, writeBuffer, readBuffer) {
      var depth = look._depth, w = readBuffer.width, h = readBuffer.height, out = this.renderToScreen ? null : writeBuffer;
      var src = readBuffer;
      if (look.taaOn && depth) {
        if (!taaMat) { taaMat = taaMaterial(); copyMat = copyMaterial(); }
        if (hist[0].width !== w || hist[0].height !== h) { hist[0].setSize(w, h); hist[1].setSize(w, h); histOK = false; }
        // a camera cut (teleport, cinematic shot change) or a big FOV change: start the history again
        var jump = camera.position.distanceToSquared(lastCamPos) > 400; lastCamPos.copy(camera.position);
        var tu = taaMat.uniforms; tu.tDiffuse.value = readBuffer.texture; tu.tDepth.value = depth; tu.tHist.value = hist[hi].texture;
        tu.uInvProj.value.copy(camera.projectionMatrixInverse); tu.uCamWorld.value.copy(camera.matrixWorld); tu.uPrevVP.value.copy(prevVP); tu.uRes.value.set(w, h);
        tu.uReset.value = histOK && !jump ? 0 : 1; tu.uFeedback.value = opts.taaFeedback || 0.9;
        quad.render(r, hist[1 - hi], taaMat); hi = 1 - hi; histOK = true;
        src = hist[hi];
      }
      if (look.motionBlur > 0.01 && Q().blur && depth) {
        if (!blurMat) blurMat = blurMaterial();
        var bu = blurMat.uniforms; bu.tDiffuse.value = src.texture; bu.tDepth.value = depth; bu.uInvProj.value.copy(camera.projectionMatrixInverse); bu.uCamWorld.value.copy(camera.matrixWorld);
        bu.uPrevVP.value.copy(prevVP); bu.uRes.value.set(w, h); bu.uAmount.value = look.motionBlur; bu.uFrame.value = frame % 64;
        // `out` owns the depth texture this pass reads: drawing straight into it is a feedback loop, which the browser refuses
        // (the whole view goes black for as long as you move fast). Blur into a target of its own, then copy it across.
        if (!copyMat) copyMat = copyMaterial();
        if (!blurRT) blurRT = new THREE.WebGLRenderTarget(4, 4, half);
        if (blurRT.width !== w || blurRT.height !== h) blurRT.setSize(w, h);
        quad.render(r, blurRT, blurMat); copyMat.uniforms.tDiffuse.value = blurRT.texture; quad.render(r, out, copyMat);
      } else if (src !== readBuffer) { if (!copyMat) copyMat = copyMaterial(); copyMat.uniforms.tDiffuse.value = src.texture; quad.render(r, out, copyMat); }
      else { if (!copyMat) copyMat = copyMaterial(); copyMat.uniforms.tDiffuse.value = readBuffer.texture; quad.render(r, out, copyMat); }
      // this frame's un-jittered view-projection becomes next frame's history camera
      prevVP.multiplyMatrices(unjit, camera.matrixWorldInverse);
    };
    // skip the pass entirely (no copy) when neither TAA nor blur is on
    Object.defineProperty(taaPass, 'enabled', { get: function () { return !!(look.taaOn || (look.motionBlur > 0.01 && Q().blur)); }, set: function () {} });
    composer.passes.splice(2, 0, taaPass);
    var jitterN = 0;
    function jitter(apply) {
      var P = camera.projectionMatrix.elements;
      if (apply) {
        unjit.copy(camera.projectionMatrix);
        if (!look.taaOn) return;
        jitterN = (jitterN + 1) % 8;
        var w = Math.max(1, renderer.domElement.width), h = Math.max(1, renderer.domElement.height);
        look._jx = (halton(jitterN + 1, 2) - 0.5) * 2 / w; look._jy = (halton(jitterN + 1, 3) - 0.5) * 2 / h;
        P[8] += look._jx; P[9] += look._jy; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      } else if (look.taaOn && look._jx != null) {
        P[8] -= look._jx; P[9] -= look._jy; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); look._jx = null;
      }
    }

    var fxaa = new THREE.ShaderPass(FXAAShader);
    composer.addPass(fxaa);
    stage.onResize(function (W, H) { var pr = renderer.getPixelRatio(); fxaa.uniforms.uRes.value.set(W * pr, H * pr); });

    /* ---- sun + soft shadows that follow the camera (texel-snapped: no shimmering) */
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = true;
    var sunO = opts.sun || {};
    if (opts.sun !== false) {
      var L = new THREE.DirectionalLight(sunO.color != null ? sunO.color : 0xfff1dc, sunO.intensity != null ? sunO.intensity : 3);
      L.castShadow = true; L.shadow.bias = sunO.bias != null ? sunO.bias : -0.0004; L.shadow.normalBias = sunO.normalBias != null ? sunO.normalBias : 0.03;
      look.range = sunO.range || 80;
      var sc = L.shadow.camera; sc.left = -look.range; sc.right = look.range; sc.top = look.range; sc.bottom = -look.range; sc.near = 1; sc.far = look.range * 6;
      scene.add(L); scene.add(L.target); look.sunLight = L;
      if (sunO.dir) sunDir.set(sunO.dir[0], sunO.dir[1], sunO.dir[2]).normalize();
      if (sunO.ambient !== false) { look.hemi = new THREE.HemisphereLight(0xbfd6ff, 0x3a3428, sunO.ambient || 0.35); scene.add(look.hemi); }
    }
    var lightSpace = new THREE.Matrix4(), invLS = new THREE.Matrix4(), snap = new THREE.Vector3(), ZERO = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0), shadowFrame = 0;
    function followShadow() {
      var L = look.sunLight; if (!L) return;
      var fwd = camera.getWorldDirection(snap).setY(0); if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize();
      var c = tmpV.copy(camera.position).addScaledVector(fwd, look.range * 0.45);
      // snap the centre to whole shadow-map texels in light space
      var size = L.shadow.mapSize.x, texel = (look.range * 2) / size;
      lightSpace.lookAt(sunDir, ZERO, UPV);
      var inv = invLS.copy(lightSpace).invert();
      c.applyMatrix4(inv); c.x = Math.round(c.x / texel) * texel; c.y = Math.round(c.y / texel) * texel; c.applyMatrix4(lightSpace);
      L.target.position.copy(c); L.position.copy(c).addScaledVector(sunDir, look.range * 3);
      L.target.updateMatrixWorld();
    }

    /* ---- sky dome + image-based lighting from it */
    var pmrem = new THREE.PMREMGenerator(renderer), envScene = null, envDirty = true, envT = 0;
    var bakedDir = new THREE.Vector3(0, 0, 0), bakedCol = new THREE.Color(-1, -1, -1), bakedI = -1;
    if (opts.sky !== false) {
      var skyO = opts.sky || {};
      var sky = new THREE.Mesh(new THREE.SphereBufferGeometry(1, 48, 24), skyMaterial(skyO));
      sky.frustumCulled = false; sky.renderOrder = -100; sky.scale.setScalar(Math.max(500, camera.far * 0.9));
      scene.add(sky); look.sky = sky;
      envScene = new THREE.Scene(); var envSky = new THREE.Mesh(sky.geometry, sky.material); envSky.scale.setScalar(100); envScene.add(envSky);
      if (scene.background == null) scene.background = null;
    }
    function bakeEnv() {
      if (!envScene) return;
      var su = look.sky.material.uniforms; su.uDisc.value = 0.15;          // the sun light already makes the highlight
      var rt = pmrem.fromScene(envScene, 0.02, 0.1, 1000);
      su.uDisc.value = 1;
      if (look.env) look.env.dispose();
      look.env = rt.texture; envDirty = false;
      bakedDir.copy(sunDir); if (look.sunLight) { bakedCol.copy(look.sunLight.color); bakedI = look.sunLight.intensity; }
      if (opts.environment !== false) scene.environment = look.env;
    }

    look.setSun = function (dir, intensity, color) {
      if (dir) sunDir.set(dir[0], dir[1], dir[2]).normalize();
      if (look.sunLight) {
        if (intensity != null) look.sunLight.intensity = intensity;
        if (color != null) look.sunLight.color.set(color);
        look.sunLight.visible = sunDir.y > -0.05;
      }
      cu.uSunDir.value.copy(sunDir); if (look.sunLight) cu.uSunCol.value.copy(look.sunLight.color).multiplyScalar(Math.max(0, Math.min(1, sunDir.y * 3 + 0.2)));
      if (look.sky) look.sky.material.uniforms.uSun.value.copy(sunDir);
      if (look.hemi) look.hemi.intensity = (sunO.ambient || 0.35) * (0.25 + 0.75 * Math.max(0, Math.min(1, sunDir.y * 2 + 0.3)));
      // worlds call setSun every frame for their day cycle. Re-baking the environment (a cube render + blur and a new
      // render target) every 1.5 s caused a regular hitch; now it re-bakes only once the sun has really moved (> ~2.5°)
      // or its colour/strength changed noticeably. Reflections lag the sun by at most that much: invisible.
      var sc = look.sunLight ? look.sunLight.color : null, si = look.sunLight ? look.sunLight.intensity : 0;
      if (sunDir.dot(bakedDir) < 0.999 || (sc && (Math.abs(sc.r - bakedCol.r) + Math.abs(sc.g - bakedCol.g) + Math.abs(sc.b - bakedCol.b) > 0.04 || Math.abs(si - bakedI) > 0.04 * Math.max(0.3, bakedI)))) envDirty = true;
    };
    look.refreshShadows = function () { look._shadowDirty = true; };
    look.setFog = function (o) { if (!o) { cu.uFog.value = 0; return; } if (o.density != null) cu.uFog.value = o.density; if (o.color != null) cu.uFogCol.value.set(o.color); if (o.height != null) cu.uFogH.value = o.height; if (o.falloff != null) cu.uFogFall.value = o.falloff; };
    look.shadows = function (root, o) {
      o = o || { cast: true, receive: true };
      root.traverse(function (m) { if (m.isMesh || m.isInstancedMesh) { if (o.cast != null) m.castShadow = o.cast; if (o.receive != null) m.receiveShadow = o.receive; } });
    };
    /* resolve the preset + per-feature overrides into OASIS.Kit.quality and apply it. Only a preset or shadow change
       recompiles materials (shadow filter type); everything else is uniforms, post passes and render-target sizes. */
    var baseRange = look.range || 80, adaptiveCap = null;
    function resolve(t) {
      var q = Object.assign({}, TIERS[t]);
      Object.keys(OVERRIDES).forEach(function (k) { var v = S.get(k); if (v && v !== 'auto') {
        if (v === 'off') { OVERRIDES[k].forEach(function (f) { q[f] = typeof q[f] === 'boolean' ? false : f === 'aa' ? 'off' : (f === 'view' || f === 'detail' || f === 'particles' || f === 'shadowRange') ? TIERS.low[f] : 0; }); }
        else if (TIERS[v]) OVERRIDES[k].forEach(function (f) { q[f] = TIERS[v][f]; });
        else if (k === 'gfxAA' && (v === 'taa' || v === 'fxaa')) q.aa = v;
      } });
      return q;
    }
    look.setQuality = function (t, fromAdapt) {
      var preset = t;
      if (t === 'auto' || !TIERS[t]) t = look.autoTier || (look.autoTier = gpuTier(renderer, stage.tier));
      if (!fromAdapt) adaptiveCap = null;
      if (adaptiveCap && ORDER.indexOf(t) > ORDER.indexOf(adaptiveCap)) t = adaptiveCap;
      var prevQ = look.q, q = resolve(t);
      look.tier = t; look.preset = preset; look.q = q;
      TIERS[t]._resolved = q;
      var recompile = !prevQ || prevQ.soft !== q.soft || (prevQ.shadow > 0) !== (q.shadow > 0);
      if (look.sunLight) {
        look.sunLight.castShadow = q.shadow > 0 && (t !== 'low' || opts.shadowsOnLow === true);
        var ms = Math.max(512, q.shadow || 512);
        if (look.sunLight.shadow.mapSize.x !== ms) { look.sunLight.shadow.mapSize.set(ms, ms); if (look.sunLight.shadow.map) { look.sunLight.shadow.map.dispose(); look.sunLight.shadow.map = null; } }
        look.sunLight.shadow.radius = q.soft ? 3 : 1;
        look.range = baseRange * q.shadowRange; var sc = look.sunLight.shadow.camera;
        sc.left = -look.range; sc.right = look.range; sc.top = look.range; sc.bottom = -look.range; sc.far = look.range * 6; sc.updateProjectionMatrix();
      }
      renderer.shadowMap.type = q.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
      if (stage.setMaxDpr) stage.setMaxDpr(q.dpr);
      stage.bloom.enabled = q.bloom && S.get('bloom') !== false;
      look.taaOn = q.aa === 'taa' && hasDepthTex && opts.taa !== false;
      fxaa.enabled = q.aa !== 'off' || look.taaOn; fxaa.uniforms.uAA.value = q.aa === 'fxaa' ? 1 : 0;
      fxaa.uniforms.uSharp.value = look.taaOn ? (opts.taaSharpen != null ? opts.taaSharpen : 0.4) : (opts.sharpen != null ? opts.sharpen : 0.25);
      if (K.Surface) K.Surface.enable(q.surface > 0);
      K.quality = q;
      if (recompile && prevQ) scene.traverse(function (m) { if (m.material && m.material.needsUpdate !== undefined && (m.castShadow || m.receiveShadow)) m.material.needsUpdate = true; });
      OASIS.emit('gfx', q);
    };
    /* adaptive quality (Auto preset only): when the frame rate stays low even at the lowest render scale, step the
       post-processing tier down; step back up when there is headroom. No material recompiles here (shadow filter
       and surface maps stay), so a step never causes a shader stall. Never goes above the detected tier. */
    var slowT = 0, fastT = 0;
    function adaptTier(dt) {
      if (look.preset !== 'auto' || !(dt > 0) || stage.busy) return;
      var fps = stage.fps, i = ORDER.indexOf(look.tier), top = ORDER.indexOf(look.autoTier || 'high');
      if (fps < 40 && stage.scale <= 0.6) { slowT += dt; fastT = 0; } else if (fps > 75 && stage.scale >= 1) { fastT += dt; slowT = 0; } else { slowT = Math.max(0, slowT - dt); fastT = Math.max(0, fastT - dt); }
      if (slowT > 5 && i > 0) { slowT = 0; adaptiveCap = ORDER[i - 1]; look.setQuality('auto', true); look.softTier(); }
      else if (fastT > 12 && i < top) { fastT = 0; adaptiveCap = ORDER[i + 1]; look.setQuality('auto', true); look.softTier(); }
    }
    // keep the compiled material state of the detected tier while adapting (shadow filter type is a shader define)
    look.softTier = function () { var base = resolve(look.autoTier || 'high'); renderer.shadowMap.type = base.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap; if (look.sunLight) look.sunLight.castShadow = base.shadow > 0 && (look.autoTier !== 'low' || opts.shadowsOnLow === true); };
    look.adaptTier = adaptTier;
    look.update = function (dt) {
      adaptTier(dt);
      // shadow refresh interval: on skipped frames the shadow map (and its matrix) stay as they were, so they still match
      var every = (look.q && look.q.shadowEvery) || 1;
      look._skipShadow = !(every <= 1 || (shadowFrame++ % every) === 0 || look._shadowDirty);
      if (!look._skipShadow) { look._shadowDirty = false; followShadow(); }
      if (look.sky) { look.sky.position.copy(camera.position); look.sky.material.uniforms.uTime.value = performance.now() / 1000; }
      var tnow = performance.now() / 1000; envT -= Math.min(0.25, tnow - (look._t || tnow)); look._t = tnow;
      if (envDirty && envT <= 0) { envT = 1.5; bakeEnv(); }
    };

    // hook into the stage's frame
    var baseRender = stage.render;
    stage.render = function (dt, now) {
      look.update(dt); jitter(true);
      var sm = renderer.shadowMap, au = sm.autoUpdate; if (look._skipShadow) sm.autoUpdate = false;
      try { baseRender(dt, now); } finally { jitter(false); sm.autoUpdate = au; }
    };
    // the player's graphics setting
    look.autoTier = gpuTier(renderer, stage.tier);
    look.setQuality(S.get('gfx') || opts.quality || 'auto');
    OASIS.on('settings', function (s) { if (s.key === 'gfx' || s.key === '*' || s.key === 'bloom' || OVERRIDES[s.key]) look.setQuality(S.get('gfx') || 'auto'); });
    look.setSun(sunO.dir || [sunDir.x, sunDir.y, sunDir.z]);
    bakeEnv();
    look.passes = { look: lookPass, taa: taaPass, fxaa: fxaa, composite: comp };   // for debugging and per-world tweaks
    stage.look = look; K._lastLook = look;
    return look;
  };
})(window.OASIS);
