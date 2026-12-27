/* =====================================================================================
   SHATTERED EXPANSE · the sky. Dust-laden air under two suns (Aurel, gold; Sef, small and rose), thin high cloud,
   a storm wall, stars and a river of light at night, and the broken moon with its trail of shards.
     SE.skyShader(material)  turns the kit's sky dome into this sky; returns its uniforms
     SE.brokenMoon(scene)    -> { place(cameraPosition, direction, sunDirection, strength) }
   ===================================================================================== */
(function () {
  'use strict';
  var SE = window.SE;
  SE.skyShader = function (m) {
    var u = m.uniforms; u.tN = SE.uniforms.tN; u.uSef = { value: new THREE.Vector3(0, 1, 0) }; u.uHaze = { value: 0.1 }; u.uStorm = { value: 0 }; u.uDay = { value: 1 }; u.uNightK = { value: 0 };
    m.vertexShader = 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }';
    m.fragmentShader = [
      'uniform vec3 uSun, uSef; uniform float uTime, uDisc, uHaze, uStorm, uDay, uNightK; uniform sampler2D tN; varying vec3 vD;',
      'float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
      'void main(){ vec3 d = normalize(vD); float h = d.y, up = max(h, 0.0), mu = dot(d, uSun), mu2 = dot(d, uSef), sh = uSun.y;',
      '  float low = 1.0 - smoothstep(0.0, 0.38, sh), air = 1.0/(up + 0.10 + 0.05*uHaze);',
      // scattering: blue overhead, dust near the ground, red where the light has crossed the most air
      '  vec3 zen = mix(vec3(0.050, 0.150, 0.42), vec3(0.055, 0.075, 0.20), low), mid = mix(vec3(0.27, 0.42, 0.66), vec3(0.34, 0.27, 0.36), low), hor = mix(vec3(0.80, 0.70, 0.56), vec3(0.95, 0.42, 0.18), low);',
      '  vec3 sky = mix(zen, mid, exp(-up*3.2)); sky = mix(sky, hor, exp(-up*(9.0 - 5.0*uHaze)));',
      '  sky = mix(sky, vec3(0.56, 0.42, 0.27), uHaze*0.55*exp(-up*1.6));',
      '  float side = 0.5 + 0.5*mu; sky *= mix(0.72 - low*0.25, 1.0, side*side);',
      '  sky = mix(sky, vec3(0.20, 0.12, 0.22), low*(1.0 - side)*(1.0 - side)*0.7*exp(-abs(h - 0.13)*9.0));',       // the band of dusk opposite the sun
      '  vec3 sc = mix(vec3(1.0, 0.86, 0.66), vec3(1.0, 0.42, 0.14), low);',
      '  float m0 = max(mu, 0.0), m2 = max(mu2, 0.0); sky += sc*(pow(m0, 6.0)*0.10 + pow(m0, 60.0)*0.30 + pow(m0, 700.0)*1.6)*(1.0 + uHaze);',
      '  sky += vec3(1.0, 0.62, 0.48)*(pow(m2, 90.0)*0.07 + pow(m2, 1500.0)*0.7);',
      '  sky *= uDay*1.22;',
      // night: stars, and a pale river of them
      '  vec3 nt = vec3(0.0022, 0.0040, 0.0105) + vec3(0.006, 0.008, 0.014)*exp(-up*4.0);',
      '  if (uNightK > 0.01 && h > -0.05) { vec3 a = d*230.0; vec2 c = vec2(atan(d.z, d.x)*90.0*max(0.15, sqrt(1.0 - h*h)), h*90.0)*2.2, id = floor(c); float s = h21(id); vec2 o = fract(c) - 0.5 - (vec2(h21(id + 3.1), h21(id + 7.7)) - 0.5)*0.6; float tw = 0.7 + 0.3*sin(uTime*(2.0 + s*5.0) + s*60.0);',
      '    float band = dot(d, normalize(vec3(0.5, 0.42, -0.75))), mw = exp(-band*band*22.0); vec4 mn = texture2D(tN, vec2(atan(d.z, d.x)*0.5, h*0.8)); mw *= 0.35 + mn.r*1.1 - smoothstep(0.5, 0.75, mn.g)*0.7*exp(-band*band*160.0);',
      '    float big = step(0.992, s); nt += mix(vec3(1.0, 0.82, 0.64), vec3(0.72, 0.84, 1.0), h21(id + 1.3))*step(0.90 - mw*0.10, s)*exp(-dot(o, o)*(90.0 - big*50.0))*(0.10 + big*0.7)*tw*smoothstep(0.0, 0.2, h); nt += vec3(0.030, 0.030, 0.046)*max(mw, 0.0)*smoothstep(-0.02, 0.3, h); }',
      '  sky += nt*uNightK;',
      // high thin cloud, combed by the wind
      '  if (h > 0.01) { vec2 cp = d.xz/(h + 0.16); vec2 w = vec2(uTime*0.0016, uTime*0.0006); vec4 k = texture2D(tN, cp*vec2(0.045, 0.13) + w), k2 = texture2D(tN, cp*vec2(0.21, 0.50) + w*2.4 + k.xy*0.12); float c = smoothstep(0.46, 0.92, k.r*0.72 + k2.g*0.42)*smoothstep(0.01, 0.20, h)*(1.0 - smoothstep(0.7, 1.0, h)*0.4);',
      '    vec3 cc = mix(vec3(0.92, 0.88, 0.84), vec3(1.10, 0.46, 0.24), low*0.9)*(0.62 + 0.5*pow(m0, 3.0))*uDay + vec3(0.010, 0.013, 0.022)*uNightK; sky = mix(sky, cc, c*0.62*(1.0 - uStorm)); }',
      // the storm closes the sky
      '  if (uStorm > 0.01) { vec4 s1 = texture2D(tN, vec2(atan(d.z, d.x)*0.6 + uTime*0.012, h*0.8 - uTime*0.004)); sky = mix(sky, (vec3(0.36, 0.17, 0.065)*(0.65 + s1.r*0.7) + sc*pow(m0, 8.0)*0.25)*(uDay + 0.02), uStorm*0.94); }',
      '  float disc = uDisc*uDay*(1.0 - uStorm*0.97); sky += sc*smoothstep(0.99985, 0.99991, mu)*26.0*disc + vec3(1.0, 0.70, 0.56)*smoothstep(0.99996, 0.99998, mu2)*16.0*disc*smoothstep(-0.02, 0.05, uSef.y);',
      // below the horizon: sunlit sand, which is also what lights the shaded side of every wall
      '  vec3 gr = vec3(0.50, 0.30, 0.155)*(0.10 + 0.80*max(sh, 0.0))*uDay + vec3(0.003, 0.004, 0.007); sky = mix(sky, gr, smoothstep(0.0, -0.06, h));',
      '  gl_FragColor = vec4(max(sky, vec3(0.0)), 1.0);', '  #include <encodings_fragment>', '}'].join('\n');
    m.needsUpdate = true; return u;
  };

  SE.brokenMoon = function (scene) {
    var U = { tN: SE.uniforms.tN, uL: { value: new THREE.Vector3(0, 0, 1) }, uK: { value: 1 } };
    var m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv*2.0 - 1.0; gl_Position = (projectionMatrix*modelViewMatrix*vec4(position, 1.0)).xyww; }',
      fragmentShader: ['varying vec2 vUv; uniform sampler2D tN; uniform vec3 uL; uniform float uK;',
        // a lit ball, a wedge torn out of it, and the pieces drifting off along its orbit
        'vec4 rock(vec2 p, vec2 c, float r, float sd){ vec2 q = (p - c)/r; float a = atan(q.y, q.x), e = 1.0 - (sd > 0.0 ? 0.42*texture2D(tN, vec2(a*0.16 + sd, sd)).b : 0.0); float l = length(q)/e; if (l > 1.0) return vec4(0.0); vec3 n = vec3(q/e, sqrt(max(0.0, 1.0 - l*l))); vec4 t = texture2D(tN, q*0.16*(sd > 0.0 ? r*3.0 : 1.0) + sd), t2 = texture2D(tN, q*0.6 + 0.3); n = normalize(n + (vec3(t2.b, t2.g, 0.5) - 0.5)*0.55); float dl = max(dot(n, uL), 0.0); return vec4(vec3(0.62, 0.55, 0.50)*(0.55 + 0.75*smoothstep(0.3, 0.7, t.r))*(0.012 + dl), smoothstep(1.0, 0.985, l)); }',
        'void main(){ vec2 p = vUv; vec2 m = p + vec2(0.34, -0.02); vec4 c = rock(p, vec2(-0.34, 0.02), 0.46, 0.0);',
        '  vec4 nn = texture2D(tN, p*0.7); float cut = dot(m, normalize(vec2(0.86, 0.5))) - 0.17 - (nn.b - 0.5)*0.17 - abs(dot(m, vec2(-0.5, 0.86)))*0.34; float in_ = smoothstep(0.0, 0.012, cut); vec3 raw = vec3(0.34, 0.16, 0.09)*(0.25 + nn.r)*max(0.12, uL.x*0.6 + 0.5); c.rgb = mix(c.rgb, raw, smoothstep(-0.03, 0.0, cut)*0.6); c.a *= 1.0 - in_;',
        '  for (int i = 0; i < 13; i++) { float f = float(i), h = fract(sin(f*12.98)*437.5), g = fract(sin(f*78.23)*137.3), t = f/12.0; vec2 o = vec2(0.02 + t*0.90, 0.16 + t*0.36 - t*t*0.40 + (h - 0.5)*0.17); vec4 k = rock(p, o, 0.012 + 0.085*g*(1.0 - t*0.72), h + 0.13); c = mix(c, vec4(k.rgb, 1.0), k.a); }',
        '  float dust = exp(-pow((p.y - (0.16 + p.x*0.36 - p.x*p.x*0.40))*9.0, 2.0))*smoothstep(-0.05, 0.15, p.x)*smoothstep(1.0, 0.3, p.x)*0.030; gl_FragColor = vec4(c.rgb*c.a*0.95 + vec3(0.8, 0.62, 0.5)*dust, c.a*smoothstep(0.35, 0.95, uK))*vec4(vec3(uK), 1.0); }'].join('\n') });
    var me = new THREE.Mesh(new THREE.PlaneBufferGeometry(1, 1), m); me.scale.setScalar(620); me.renderOrder = -90; me.frustumCulled = false; me.name = 'broken moon'; scene.add(me);
    var X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
    return { mesh: me, place: function (cp, dir, sun, k) { me.visible = dir.y > -0.2 && k > 0.01; me.position.copy(cp).addScaledVector(dir, 2000); me.lookAt(cp); me.updateMatrixWorld(); me.matrixWorld.extractBasis(X, Y, Z); X.normalize(); Y.normalize(); Z.normalize(); var q = SE.moonSun || (SE.moonSun = new THREE.Vector3()); q.copy(sun).addScaledVector(dir, -1.1).normalize(); U.uL.value.set(q.dot(X), q.dot(Y), q.dot(Z)); U.uK.value = k; } };
  };
})();
