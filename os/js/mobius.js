/* =====================================================================================
   THE OASIS MÖBIUS STRIP  ·  the brand ribbon, rendered live in 3D
   Geometry: classic parametric Möbius band
       P(u, v) = ((R + v·cos(u/2))·cos u,  v·sin(u/2),  (R + v·cos(u/2))·sin u),  u ∈ [0, 2π], v ∈ [−w, w]
   Material: holographic "thin-film" shader matching the graphics book: a glassy white core with
   rainbow interference colours that slide with view angle, bright rim edges and soft studio streaks.
   Used by the boot screen and as the spine of the world dock.
   ===================================================================================== */
(function (OASIS) {
  'use strict';

  OASIS.mobiusPoint = function (R, u, v, out) {
    var c = Math.cos(u / 2);
    out = out || new THREE.Vector3();
    return out.set((R + v * c) * Math.cos(u), v * Math.sin(u / 2), (R + v * c) * Math.sin(u));
  };

  OASIS.makeMobiusGeometry = function (R, width, segU, segV) {
    segU = segU || 360; segV = segV || 16;
    var pos = [], uv = [], idx = [], p = new THREE.Vector3();
    for (var i = 0; i <= segU; i++) {
      var u = i / segU * Math.PI * 2;
      for (var j = 0; j <= segV; j++) {
        var v = (j / segV * 2 - 1) * width;
        OASIS.mobiusPoint(R, u, v, p);
        pos.push(p.x, p.y, p.z);
        uv.push(i / segU, j / segV);
      }
    }
    for (i = 0; i < segU; i++) for (j = 0; j < segV; j++) {
      var a = i * (segV + 1) + j, b = a + segV + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };

  /* A solid band with real thickness: top face, outer edge, bottom face, inner edge, each with its
     own vertices so the corners stay crisp and catch the light (this is what makes it read as 3D).
     uv.y runs 0..1 across the faces and is exactly 0 or 1 on the two edges (the shader lights them). */
  OASIS.makeMobiusBandGeometry = function (R, width, thick, segU, segV) {
    segU = segU || 720; segV = segV || 24; thick = thick || width * 0.07;
    var pos = [], uv = [], idx = [], base = 0;
    var p = new THREE.Vector3(), pu = new THREE.Vector3(), pv = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3();
    function frame(u, v) {   // point + band normal at (u, v)
      OASIS.mobiusPoint(R, u, v, p);
      OASIS.mobiusPoint(R, u + 1e-3, v, pu).sub(p);
      OASIS.mobiusPoint(R, u, v + 1e-3, pv).sub(p);
      n.crossVectors(pu, pv).normalize();
    }
    // a face: list of [v, side] samples across the section; side = offset along the normal
    function face(samples) {
      var cols = samples.length;
      for (var i = 0; i <= segU; i++) {
        var u = i / segU * Math.PI * 2;
        for (var j = 0; j < cols; j++) {
          var sv = samples[j]; frame(u, sv[0]);
          q.copy(p).addScaledVector(n, sv[1]);
          pos.push(q.x, q.y, q.z); uv.push(i / segU, sv[2]);
        }
      }
      for (i = 0; i < segU; i++) for (var k = 0; k < cols - 1; k++) {
        var a = base + i * cols + k, b = a + cols;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
      base += (segU + 1) * cols;
    }
    var h = thick / 2, top = [], bot = [], j;
    for (j = 0; j <= segV; j++) { var t = j / segV, v = (t * 2 - 1) * width; top.push([v, h, t]); bot.push([-v, -h, 1 - t]); }
    face(top);
    face([[width, h, 1], [width, -h, 1]]);
    face(bot);
    face([[-width, -h, 0], [-width, h, 0]]);
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  };

  var VERT = [
    'varying vec3 vN; varying vec3 vView; varying vec2 vUv;',
    'void main(){',
    '  vUv = uv;',
    '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
    '  vView = -mv.xyz;',
    '  vN = normalMatrix * normal;',
    '  gl_Position = projectionMatrix * mv;',
    '}'
  ].join('\n');

  /* uMode: 0 holo (thin-film rainbow) · 1 cycle (rich spectrum that also hue-rotates like the
     loading-screen logo) · 2 silver · 3 gold · 4 accent colour (uTint).
     Every mode carries waves of colour that flow along the band, a travelling gloss sweep and
     bright glowing edges (HDR, so bloom picks them up). uBoost 0..1 = the "overdrive" effect. */
  var COMMON = [
    'uniform float uTime; uniform float uHue; uniform float uGlow; uniform float uOpacity; uniform float uMode; uniform float uShift; uniform float uBoost; uniform vec3 uTint;',
    'varying vec3 vN; varying vec3 vView; varying vec2 vUv;',
    'vec3 spectrum(float x){ return 0.5 + 0.5*cos(6.28318*(x + vec3(0.0, 0.33, 0.67))); }',
    'vec3 hueRotate(vec3 c, float t){ float a = t*6.28318; vec3 k = vec3(0.57735); float ca = cos(a);',
    '  return c*ca + cross(k, c)*sin(a) + k*dot(k, c)*(1.0-ca); }',
    'float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }',
    // the colour that flows along the band; shared by the strip and its halo so they always match
    'vec3 flowCol(float u, float v, float T, out float wave){',
    '  float sp = 1.0 + uBoost*5.0;',
    '  wave = sin(u*18.85 - T*1.4*sp + v*2.2)*0.5 + sin(u*43.98 + T*0.9*sp - v*3.0)*0.25;',
    '  float x = u*2.0 - T*0.11*sp + wave*0.09 + uHue;',
    '  vec3 c = spectrum(x);',
    '  c = mix(c, spectrum(x + 0.18), 0.5 + 0.5*wave);',
    '  if (uMode > 3.5) c = mix(uTint, c, 0.25);',
    '  else if (uMode > 2.5) c = mix(vec3(1.0, 0.74, 0.36), c, 0.18);',
    '  else if (uMode > 1.5) c = mix(vec3(0.86, 0.9, 1.0), c, 0.16);',
    '  return c; }'
  ].join('\n');
  var FRAG = [
    COMMON,
    // Glossy pearl ribbon, matched to the brand logo: soft spectrum under a clear coat, real key and
    // fill lighting (so the twist reads in 3D), drifting studio-softbox reflections, a crisp specular,
    // bright lit edges. Everything that varies across the band uses |v|, because a Möbius band meets
    // itself flipped (v -> -v) at the join: anything odd in v would show up there as a seam.
    'void main(){',
    '  vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;',
    '  vec3 V = normalize(vView);',
    '  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);',
    '  float fres = pow(1.0 - ndv, 3.0);',
    '  float u = vUv.x, av = abs(vUv.y*2.0 - 1.0), T = uTime, wave;',
    '  vec3 flow = flowCol(u, av, T, wave);',
    '  vec3 R = reflect(-V, N);',
    '  vec3 L1 = normalize(vec3(-0.35, 0.85, 0.55)), L2 = normalize(vec3(0.75, -0.15, 0.5));',
    '  float dif = 0.42 + 0.43*max(dot(N, L1), 0.0) + 0.15*max(dot(N, L2), 0.0);',
    // studio: two families of long soft light bars, drifting slowly (smooth, never flickery)
    '  float sb  = smoothstep(0.78, 0.97, sin(R.x*5.0 + R.y*3.0 + T*0.22)*0.5 + 0.5);',
    '  float sb2 = smoothstep(0.84, 0.98, sin(R.y*9.0 - R.x*2.6 - T*0.16 + 1.7)*0.5 + 0.5);',
    '  float sb3 = smoothstep(0.86, 1.0, sin(R.x*11.0 - R.z*5.0 + u*6.2832*3.0 + T*0.3)*0.5 + 0.5);',   // fine streaks that run along the band
    '  float skyR = smoothstep(-0.3, 1.0, R.y);',
    '  float spec = pow(max(dot(R, L1), 0.0), 120.0)*1.4 + 0.22*pow(max(dot(R, L1), 0.0), 14.0) + 0.5*pow(max(dot(R, L2), 0.0), 40.0);',
    '  float sweep = pow(max(0.0, sin(u*12.566 - T*1.1)), 34.0) * (1.0 - av*0.5);',   // a gloss sweep that travels along the band
    '  float edge = smoothstep(0.86, 1.0, av);',
    '  vec3 col;',
    '  if (uMode > 1.5) {',
    '    vec3 m = uMode < 2.5 ? vec3(0.86,0.89,0.96) : uMode < 3.5 ? vec3(1.0,0.74,0.36) : uTint;',
    '    vec3 b = mix(m, flow, 0.22);',
    '    col = b*dif*0.75 + mix(vec3(1.0), b, 0.4)*(sb*0.6 + sb2*0.35)*(0.35 + 0.65*fres + 0.3*skyR) + vec3(1.0)*(spec*1.3 + sweep*0.35) + mix(b, vec3(1.0), 0.5)*edge*0.8;',
    '  } else {',
    '    vec3 film = spectrum(ndv*1.4 + u*2.0 + av*0.3 + T*0.03 + uHue);',
    '    vec3 b = uMode > 0.5 ? flow : mix(flow, film, 0.35);',
    '    b = mix(b*b*1.15, vec3(1.0), 0.2 + 0.35*fres);',                           // vivid but pearly, like the logo
    '    col = b*(0.5 + 0.62*dif);',
    '    col += mix(vec3(1.0), b, 0.2)*(sb*1.0 + sb2*0.7 + sb3*0.5)*(0.55 + 0.45*fres + 0.2*skyR);',
    '    col += vec3(1.0)*(spec*1.25 + sweep*0.3) + b*0.12*wave;',
    '    col += mix(b, vec3(1.0), 0.45)*edge*0.85;',
    '  }',
    // overdrive: brighter flowing light and sparkles, still coloured
    '  if (uBoost > 0.001) {',
    '    float pulse = 0.5 + 0.5*sin(u*62.8 - T*16.0);',
    '    float spark = step(0.985, hh(floor(vUv*vec2(700.0, 22.0)) + floor(T*24.0)));',
    '    vec3 sat = normalize(flow*flow + 0.001)*1.5;',
    '    col = mix(col, sat*(0.9 + 0.7*pulse), uBoost*0.5)*(1.0 + uBoost*0.5) + sat*uBoost*edge*0.9 + vec3(1.0)*uBoost*spark*1.8;',
    '  }',
    '  col = hueRotate(col, uShift);',
    // comfortable: highlights roll off gently instead of clipping into a white glare
    '  float pk = max(max(col.r, col.g), col.b);',
    '  col = col / (1.0 + max(pk - 0.85, 0.0)*0.9);',
    '  col *= uGlow;',
    '  gl_FragColor = vec4(max(col, 0.0), uOpacity);',
    '}'
  ].join('\n');
  var AURA_FRAG = [
    COMMON,
    'void main(){',
    '  float u = vUv.x, v = vUv.y*2.0 - 1.0, av = abs(v), wave;',
    '  vec3 flow = flowCol(u, v*0.5, uTime, wave);',
    '  float inner = 0.5;',                                                            // the strip edge sits at |v| = 0.5 of the halo
    '  float a = smoothstep(inner - 0.08, inner, av) * pow(clamp(1.0 - (av - inner)/(1.0 - inner), 0.0, 1.0), 2.4);',
    '  a *= 0.26 + 0.12*wave + uBoost*0.6;',
    '  vec3 col = hueRotate(normalize(flow*flow + 0.001)*(1.1 + uBoost*0.6), uShift) * uGlow;',
    '  gl_FragColor = vec4(col*a*uOpacity, 1.0);',
    '}'
  ].join('\n');

  OASIS.makeMobiusMaterial = function () {
    return new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uHue: { value: 0 }, uGlow: { value: 1 }, uOpacity: { value: 1 }, uMode: { value: 0 }, uShift: { value: 0 }, uBoost: { value: 0 }, uTint: { value: new THREE.Color(0x6fd6ff) } },
      vertexShader: VERT, fragmentShader: FRAG,
      side: THREE.DoubleSide, transparent: true, depthWrite: true
    });
  };
  /* soft halo around the band (a wider copy of the strip, additive, fading out from the edges) */
  OASIS.makeMobiusAuraMaterial = function (shared) {
    return new THREE.ShaderMaterial({
      uniforms: shared.uniforms, vertexShader: VERT, fragmentShader: AURA_FRAG,
      side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
  };

  /* Drive a Möbius material from the user's settings (colour mode, cycle speed, glow). Call every frame. */
  var MODES = { holo: 0, cycle: 1, silver: 2, gold: 3, accent: 4 };
  OASIS.driveMobius = function (mat, t) {
    var S = OASIS.settings, u = mat.uniforms;
    u.uMode.value = MODES[S.get('mobiusColor')] != null ? MODES[S.get('mobiusColor')] : 1;
    var rm = S.get('reducedMotion');
    // same rhythm as the loading-screen logo (hue-rotate 360° in 5 s) at speed 1
    u.uShift.value = u.uMode.value === 1 && !rm ? (t * 0.2 * (S.get('mobiusSpeed') || 0)) % 1 : 0;
    if (u.uMode.value === 4) u.uTint.value.set(S.get('accent') || '#6fd6ff');
  };

  /* same holographic look, for flat things (card frames, coins): pass a 0..1 "u" via uv.x */
  OASIS.makeHoloFrameMaterial = function () {
    var m = OASIS.makeMobiusMaterial();
    m.depthWrite = false;
    return m;
  };
})(window.OASIS);
