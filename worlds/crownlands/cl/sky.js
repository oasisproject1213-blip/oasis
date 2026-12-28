/* CROWNLANDS sky: a physically based atmosphere with volumetric clouds, painted into a panorama a strip at a time
   (a fresh sky every half second for almost no cost) and shared by the dome, the water and the reflections on steel.
     var sky = CL.Sky(scene, renderer);  sky.set({sun: dir, moon: k, cover: 0..1, dark: 0..1});  sky.update(dt, t, camera)
     CL.atmo(dir, sunDir) -> [r,g,b]     the same air, on the CPU, for fog and light colours */
(function () {
  'use strict';
  var CL = window.CL, K = OASIS.Kit, V3 = THREE.Vector3;
  /* ------------------------------------------------ shared fog: haze that thins with height, valley mist, sun glow, and drifting cloud shade */
  var FOGX = CL.FOGX = { sun: { x: 0, y: 1, z: 0 }, sunCol: { x: 1, y: .9, z: .7, w: 0 }, cloud: { x: 0, y: 0, z: .3, w: .6 } };
  (function () {
    var SC = THREE.ShaderChunk;
    SC.fog_pars_vertex = '#ifdef USE_FOG\n varying float fogDepth; varying vec3 vFogW;\n#endif';
    SC.fog_vertex = '#ifdef USE_FOG\n fogDepth = - mvPosition.z; { mat3 fR = mat3(viewMatrix); vec3 fd = mvPosition.xyz - viewMatrix[3].xyz; vFogW = vec3(dot(fR[0], fd), dot(fR[1], fd), dot(fR[2], fd)); }\n#endif';
    SC.fog_pars_fragment = ['#ifdef USE_FOG', ' uniform vec3 fogColor; varying float fogDepth; varying vec3 vFogW; uniform vec3 fogSunDir; uniform vec4 fogSunCol, fogCloud;',
      ' #ifdef FOG_EXP2', ' uniform float fogDensity;', ' #else', ' uniform float fogNear; uniform float fogFar;', ' #endif',
      ' float clH(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }',
      ' float clN(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(clH(i),clH(i+vec2(1,0)),f.x), mix(clH(i+vec2(0,1)),clH(i+vec2(1,1)),f.x), f.y); }',
      ' float cloudShade(vec3 w){ vec2 p = w.xz - fogSunDir.xz/max(fogSunDir.y,.15)*w.y + fogCloud.xy; float n = clN(p*.0042)*.62 + clN(p*.0115+7.)*.28 + clN(p*.031)*.10; return 1. - fogCloud.w*smoothstep(.62-fogCloud.z*.42, .80-fogCloud.z*.36, n); }',
      ' vec3 fogApply(vec3 c, vec3 w){ vec3 d = w - cameraPosition; float l = max(length(d), .001); d /= l;',
      '  #ifdef FOG_EXP2', '  float D = fogDensity;', '  #else', '  float D = 1./fogFar;', '  #endif',
      '  float cy = max(cameraPosition.y, 0.), q = clamp(d.y*l*.0065, -8., 30.), q2 = clamp(d.y*l*.11, -8., 30.);',
      '  float od = D*l*(.22 + exp(-cy*.0065)*(abs(q) < .001 ? 1. : (1.-exp(-q))/q)) + fogSunCol.w*min(l, 900.)*exp(-cy*.11)*(abs(q2) < .001 ? 1. : (1.-exp(-q2))/q2);',
      '  float s = max(dot(d, fogSunDir), 0.); vec3 f = mix(fogColor, fogSunCol.rgb, pow(s, 7.)*.62); vec3 tr = exp(-max(od, 0.)*vec3(.82, 1., 1.22)); return c*tr + f*(1.-tr); }',
      '#endif'].join('\n');
    SC.fog_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb = fogApply(gl_FragColor.rgb, vFogW);\n#endif';
    SC.lights_fragment_begin = SC.lights_fragment_begin.replace('getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );', 'getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );\n#ifdef USE_FOG\n directLight.color *= cloudShade(vFogW);\n#endif');
    Object.keys(THREE.ShaderLib).forEach(function (k) { var u = THREE.ShaderLib[k].uniforms; if (u && u.fogColor) { u.fogSunDir = { value: FOGX.sun }; u.fogSunCol = { value: FOGX.sunCol }; u.fogCloud = { value: FOGX.cloud }; } });
  })();

  /* ------------------------------------------------ atmosphere, twice: GLSL for the picture, JS for light and fog */
  var BR = [5.8e-3, 13.5e-3, 33.1e-3], BM = 5.2e-3, BO = [.65e-3, 1.88e-3, .085e-3], RG = 6360, RA = 6440, GAIN = 10.5;
  function hit(oy, dy, R) { var b = oy * dy, c = oy * oy - R * R, d = b * b - c; return d < 0 ? -1 : -b + Math.sqrt(d); }
  function depth(oy, dy, n) { var L = hit(oy, dy, RA), s = L / n, a = 0, m = 0, o = 0; for (var i = 0; i < n; i++) { var t = (i + .5) * s, h = Math.sqrt(oy * oy + t * t + 2 * oy * t * dy) - RG; if (h < -1) return [1e4, 1e4, 1e4]; a += Math.exp(-h / 8) * s; m += Math.exp(-h / 1.2) * s; o += Math.max(0, 1 - Math.abs(h - 25) / 15) * s; } return [a, m, o]; }
  CL.sunTint = function (el) { var d = depth(RG + .05, Math.max(el, -.05), 24), o = []; for (var c = 0; c < 3; c++) o.push(Math.exp(-(BR[c] * d[0] + BM * 1.1 * d[1] + BO[c] * d[2]))); return o; };
  CL.atmo = function (d, s, tint) {
    var oy = RG + .05, dy = Math.max(d.y, .012), L = hit(oy, dy, RA), n = 14, st = L / n, od = [0, 0, 0], out = [0, 0, 0], mu = d.x * s.x + d.y * s.y + d.z * s.z, pr = .0597 * (1 + mu * mu), pm = .1194 * (1 - .5776) * (1 + mu * mu) / (2.5776 * Math.pow(1.5776 - 1.52 * mu, 1.5));
    for (var i = 0; i < n; i++) { var t = (i + .5) * st, r = Math.sqrt(oy * oy + t * t + 2 * oy * t * dy), h = r - RG, a = Math.exp(-h / 8) * st, m = Math.exp(-h / 1.2) * st; od[0] += a; od[1] += m; od[2] += Math.max(0, 1 - Math.abs(h - 25) / 15) * st;
      var mus = (oy * s.y + t * mu) / r, q = depth(r, mus, 5); for (var c = 0; c < 3; c++) { var T = Math.exp(-(BR[c] * (od[0] + q[0]) + BM * 1.1 * (od[1] + q[1]) + BO[c] * (od[2] + q[2]))), T2 = Math.exp(-(BR[c] * od[0] + BM * od[1])); out[c] += T * (pr * BR[c] * a + pm * BM * m) + T2 * .032 * Math.max(0, Math.min(1, s.y * 2.2 + .18)) * (BR[c] * a + BM * .7 * m); } }
    for (c = 0; c < 3; c++) out[c] *= GAIN * (tint ? tint[c] : 1); return out;
  };
  var ATMO = ['const vec3 BR = vec3(5.8e-3, 13.5e-3, 33.1e-3), BO = vec3(.65e-3, 1.88e-3, .085e-3); const float BM = 5.2e-3, RG = 6360., RA = 6440.;',
    'float ahit(float oy, float dy){ float b = oy*dy, d = b*b - (oy-RA)*(oy+RA); return -b + sqrt(max(d, 0.)); }',
    'vec3 adep(float oy, float dy){ float L = ahit(oy, dy), s = L/6.; vec3 a = vec3(0.); for (int i = 0; i < 6; i++) { float t = (float(i)+.5)*s, h = sqrt(oy*oy + t*t + 2.*oy*t*dy) - RG; if (h < -1.) return vec3(1e4); a += vec3(exp(-h/8.), exp(-h/1.2), max(0., 1.-abs(h-25.)/15.))*s; } return a; }',
    'vec3 atmo(vec3 d, vec3 s){ float oy = RG+.05, dy = max(d.y, .012), L = ahit(oy, dy), st = L/16., mu = dot(d, s), pr = .0597*(1.+mu*mu), pm = .1194*(1.-.5776)*(1.+mu*mu)/(2.5776*pow(1.5776-1.52*mu, 1.5)); vec3 od = vec3(0.), o = vec3(0.);',
    ' for (int i = 0; i < 16; i++) { float t = (float(i)+.5)*st, r = sqrt(oy*oy + t*t + 2.*oy*t*dy), h = r-RG; vec3 de = vec3(exp(-h/8.), exp(-h/1.2), max(0., 1.-abs(h-25.)/15.))*st; od += de; vec3 q = od + adep(r, (oy*s.y + t*mu)/r);',
    '  o += exp(-(BR*q.x + BM*1.1*q.y + BO*q.z))*(pr*BR*de.x + pm*BM*de.y) + exp(-(BR*od.x + BM*od.y))*.032*clamp(s.y*2.2+.18, 0., 1.)*(BR*de.x + BM*.7*de.y); } return o*10.5; }'].join('\n');
  CL.SKYMAP = 'vec2 skyUV(vec3 d){ return vec2(atan(d.z, d.x)*.15915494 + .5, sqrt(asin(clamp(d.y, 0., 1.))/1.5707963)); }';

  function noise3D(N) {       // tiling billows: r = big shapes, g = fine erosion
    var d = new Uint8Array(N * N * N * 2), r = K.rng(4242);
    function worley(c) { var P = new Float32Array(c * c * c * 3); for (var i = 0; i < P.length; i++) P[i] = r(); return function (x, y, z) { var fx = x * c, fy = y * c, fz = z * c, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz), m = 9; for (var a = -1; a < 2; a++) for (var b = -1; b < 2; b++) for (var e = -1; e < 2; e++) { var X = ix + a, Y = iy + b, Z = iz + e, k = (((Z + c) % c) * c + (Y + c) % c) * c + (X + c) % c, dx = X + P[k * 3] - fx, dy = Y + P[k * 3 + 1] - fy, dz = Z + P[k * 3 + 2] - fz, q = dx * dx + dy * dy + dz * dz; if (q < m) m = q; } return 1 - Math.min(1, Math.sqrt(m)); }; }
    var A = worley(3), B = worley(7), C = worley(13);
    for (var z = 0, i = 0; z < N; z++) for (var y = 0; y < N; y++) for (var x = 0; x < N; x++, i += 2) { var u = x / N, v = y / N, w = z / N, a = A(u, v, w), b = B(u, v, w), c = C(u, v, w); d[i] = 255 * Math.min(1, a * .62 + b * .30 + c * .12); d[i + 1] = 255 * Math.min(1, b * .55 + c * .5); }
    var t = new THREE.DataTexture3D(d, N, N, N); t.format = THREE.RGFormat; t.internalFormat = 'RG8'; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
  }

  CL.Sky = function (scene, renderer) {
    var hi = K.stage.tier === 'high', W = hi ? 1536 : 768, H = hi ? 512 : 256, STRIPS = hi ? 48 : 32;
    var U = { uSun: { value: new V3(0, 1, 0) }, uMoon: { value: 0 }, uCover: { value: .35 }, uDark: { value: 0 }, uOff: { value: new V3() }, uNoise: { value: noise3D(48) }, uSunC: { value: new V3(1, 1, 1) }, uAmb: { value: new V3(.3, .4, .6) }, uNight: { value: 0 }, uFlash: { value: 0 } };
    var paint = new THREE.ShaderMaterial({ uniforms: U, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv2; void main(){ vUv2 = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: ['precision highp sampler3D; varying vec2 vUv2; uniform vec3 uSun, uOff, uSunC, uAmb; uniform sampler3D uNoise; uniform float uCover, uDark, uMoon, uNight, uFlash;', ATMO,
        'float dens(vec3 p, bool fine){ float h = (p.y-1.25)/(1.9+uCover*1.3); if (h < 0. || h > 1.) return 0.; vec3 q = (p+uOff)*vec3(.115, .15, .115); float w = texture(uNoise, q*.23+.31).x;',
        ' float b = texture(uNoise, q).x*.72 + w*.42; float cv = 1.-uCover; float shape = smoothstep(0., .14, h)*mix(smoothstep(1., .25, h), smoothstep(1., .7, h), uCover); float d = b*shape - (.34+cv*.33); if (d <= 0.) return 0.;',
        ' if (fine) d -= texture(uNoise, q*4.3+.17).y*.17*(1.-d*2.)*(.6+.4*h); return clamp(d*4.6, 0., 1.); }',
        'void main(){ float az = (vUv2.x-.5)*6.2831853, el = vUv2.y*vUv2.y*1.5707963; vec3 d = vec3(cos(az)*cos(el), sin(el), sin(az)*cos(el)); vec3 s = uSun;',
        ' vec3 sky = atmo(d, s)*(1.-uNight*.0) ; vec3 mn = normalize(vec3(-s.x, abs(s.y)+.2, s.z)); sky += (atmo(d, mn)*vec3(.55,.72,1.)*.034 + vec3(.0022,.0034,.0075))*uMoon; vec3 clear = sky;',
        ' float dy = max(d.y, .02), a = 1.25/dy, b = min(a + (1.9+uCover*1.3)/dy, 42.); float T = 1.; vec3 L = vec3(0.); float hz = 0.;',
        ' if (a < 40.) { float n = 30., st = (b-a)/n, j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)))*43758.5453); vec3 ls = uSunC.x+uSunC.y > .0 ? (uMoon > .5 ? mn : s) : s; ls = normalize(vec3(ls.x, max(ls.y, .06), ls.z)); float mu = dot(d, ls); float ph = mix(.0796*(1.-.36)/pow(1.36-1.2*mu, 1.5), .0796*(1.-.04)/pow(1.04+.4*mu, 1.5), .45)*12.566;',
        '  for (int i = 0; i < 30; i++) { float t = a+(float(i)+j)*st; vec3 p = d*t; float q = dens(p, true); if (q > .004) { float od = 0.; float ss = .09; for (int k = 0; k < 5; k++) { od += dens(p + ls*ss, false)*ss*1.5; ss *= 1.75; }',
        '    float h = clamp((p.y-1.25)/(1.9+uCover*1.3), 0., 1.); float e = q*3.6; float beer = exp(-od*3.4) + .32*exp(-od*.85) + .10*exp(-od*.22); float pw = 1.-exp(-(q*2.+od)*3.); vec3 li = uSunC*beer*mix(.55, 1., pw)*ph*.62 + uAmb*(.42+.75*h)*(1.-uDark*.45) + uFlash*vec3(.7,.8,1.)*.5;',
        '    float tr = exp(-e*st); L += T*li*(1.-tr); hz += T*(1.-tr)*t; T *= tr; if (T < .02) break; } }',
        '  float w = 1.-T; float far = w > .001 ? hz/w : 20.; float hf = exp(-far*.045); L = mix(clear*w, L, hf); }',
        ' vec3 col = clear*T + L; vec3 gr = vec3(dot(uAmb, vec3(.33)))*vec3(.92,.97,1.05)*(.85+.4*d.y); col = mix(col, gr, uDark*.62*smoothstep(.0,.25,1.-T*.4)); gl_FragColor = vec4(max(col, 0.), T*(1.-uDark*.7)); }'].join('\n') });
    var ps = new THREE.Scene(), pc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), paint); quad.frustumCulled = false; ps.add(quad);
    function rt() { var r = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false }); r.texture.wrapS = THREE.RepeatWrapping; return r; }
    var ring = [rt(), rt(), rt()], cur = 0, strip = 0, first = true, mixT = 1;
    var S = { uA: { value: ring[0].texture }, uB: { value: ring[0].texture }, uMix: { value: 1 }, uSunD: U.uSun, uDisc: { value: new V3(1, 1, 1) }, uNight: { value: 0 }, uTime: { value: 0 }, uTilt: { value: 0 }, uEnv: { value: 0 }, uGround: { value: new V3(.1, .1, .08) } };
    var dome = new THREE.Mesh(new THREE.SphereGeometry(4600, 48, 24), new THREE.ShaderMaterial({ uniforms: S, side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*modelViewMatrix*vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: ['varying vec3 vDir; uniform sampler2D uA, uB; uniform float uMix, uNight, uTime, uTilt, uEnv; uniform vec3 uSunD, uDisc, uGround;', CL.SKYMAP,
        'float h3(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }',
        'float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }',
        'void main(){ vec3 d = normalize(vDir); vec2 u = skyUV(d); vec4 c = mix(textureLod(uA, u, 0.), textureLod(uB, u, 0.), uMix); vec3 col = c.rgb;',
        ' if (uEnv > .5) { col = mix(col, uGround*(1.2+d.y), smoothstep(.02, -.06, d.y)); gl_FragColor = vec4(col, 1.);\n#include <encodings_fragment>\n return; }',
        ' float sd = dot(d, uSunD); float up = smoothstep(-.012, .004, d.y); col += uDisc*c.a*up*(smoothstep(.99990, .99996, sd)*42. + pow(max(sd, 0.), 2200.)*2.2 + pow(max(sd, 0.), 260.)*.12);',
        ' if (uNight > .01) { vec3 md = normalize(vec3(-uSunD.x, abs(uSunD.y)+.2, uSunD.z)); float mr = dot(d, md); vec3 r = normalize(cross(md, vec3(0,1,0))), q = cross(r, md); vec2 mp = vec2(dot(d, r), dot(d, q))/.0155; float ml = length(mp); if (mr > 0. && ml < 1.) { vec3 n = vec3(mp, sqrt(1.-ml*ml)); float mare = smoothstep(.42, .66, n3(n*2.1+4.)*.65+n3(n*6.)*.35); float cr = n3(n*14.)*.18; float lim = pow(n.z, .35); col = mix(col, vec3(.95,.93,.86)*(1.02-mare*.42-cr)*lim*1.05, uNight*c.a*smoothstep(1., .94, ml)); } col += vec3(.62,.72,1.)*(pow(max(mr,0.), 900.)*.10+pow(max(mr,0.), 60.)*.018)*uNight*c.a;',
        '  float ct = cos(uTilt), st = sin(uTilt); vec3 s = vec3(d.x*ct-d.y*st, d.x*st+d.y*ct, d.z); vec3 g = normalize(vec3(.35,.5,.8)); float band = exp(-pow(dot(s, g)*3.4, 2.)); float mw = band*(.35+.9*n3(s*5.))*(1.-.75*smoothstep(.45,.7,n3(s*9.+3.)));',
        '  vec3 st3 = vec3(0.); for (int k = 0; k < 2; k++) { float sc = k == 0 ? 95. : 210.; vec3 p = s*sc, i = floor(p); float h = h3(i+float(k)*31.); if (h > (k == 0 ? .972 : .955-band*.05)) { vec3 o = i+.3+.4*vec3(h3(i+1.7),h3(i+5.1),h3(i+9.3)); float r2 = length(p-o); float b = pow(h3(i+3.3), 5.)*2.6+.12; float tw = .75+.25*sin(uTime*(2.+h*5.)+h*90.); st3 += mix(vec3(1.,.82,.62), vec3(.7,.84,1.), h3(i+8.8))*smoothstep(k == 0 ? .16 : .22, 0., r2)*b*tw*(k == 0 ? 1.25 : .4); } }',
        '  col += (st3 + vec3(.55,.62,.85)*mw*.022)*uNight*c.a*c.a*smoothstep(.0,.16,d.y); }',
        ' gl_FragColor = vec4(col, 1.); }'].join('\n') }));
    dome.frustumCulled = false; dome.renderOrder = -10; dome.name = 'sky'; scene.add(dome);
    // a small copy of the sky with ground below it feeds the image-based light
    var es = new THREE.Scene(), ed = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), dome.material.clone()); ed.material.uniforms = Object.assign({}, S, { uEnv: { value: 1 } }); es.add(ed);
    var pm = new THREE.PMREMGenerator(renderer), env = null, envKey = null, envAt = -99;
    function bakeEnv() { var e = pm.fromScene(es, 0, .1, 50); if (env) env.dispose(); env = e; scene.environment = e.texture; }
    function strips(n) {
      var old = renderer.getRenderTarget(), ac = renderer.autoClear, sh = renderer.shadowMap.autoUpdate, back = ring[(cur + 1) % 3]; renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
      var x0 = Math.floor(strip / STRIPS * W), x1 = Math.floor(Math.min(STRIPS, strip + n) / STRIPS * W); back.scissorTest = true; back.scissor.set(x0, 0, x1 - x0, H); back.viewport.set(0, 0, W, H); renderer.setRenderTarget(back); renderer.render(ps, pc); renderer.setRenderTarget(old); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sh;
      strip += n; if (strip >= STRIPS) { strip = 0; S.uA.value = ring[cur].texture; cur = (cur + 1) % 3; S.uB.value = ring[cur].texture; mixT = 0; return true; } return false;
    }
    var api = {
      U: U, S: S, dome: dome, map: S,
      set: function (o) { U.uSun.value.copy(o.sun); U.uMoon.value = o.moon; U.uCover.value = o.cover; U.uDark.value = o.dark; U.uSunC.value.fromArray(o.light); U.uAmb.value.fromArray(o.amb); U.uFlash.value = o.flash || 0; S.uNight.value = o.moon; S.uDisc.value.fromArray(o.disc); S.uGround.value.fromArray(o.ground); },
      full: function () { strip = 0; strips(STRIPS); S.uA.value = S.uB.value; mixT = 1; S.uMix.value = 1; bakeEnv(); envKey = null; first = false; },
      update: function (dt, t, camera) {
        dome.position.copy(camera.position); S.uTime.value = t; S.uTilt.value = t * .004; U.uOff.value.x += dt * .022; U.uOff.value.z += dt * .009; FOGX.cloud.x += dt * 5.5; FOGX.cloud.y += dt * 2.2;
        if (first) { api.full(); return; } if (K.stage.busy) return;
        mixT = Math.min(1, mixT + dt * 1.6); S.uMix.value = mixT;
        if (mixT >= 1 || strip > 0) strips(1);
        var key = U.uSun.value.y * 14 + U.uDark.value * 6 + U.uCover.value * 5; if (t - envAt > 3 && (envKey === null || Math.abs(key - envKey) > .35)) { envAt = t; envKey = key; bakeEnv(); }
      }
    };
    return api;
  };
})();
