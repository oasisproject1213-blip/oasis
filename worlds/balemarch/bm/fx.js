/* =====================================================================================
   BALEMARCH · fx: fire, smoke, dust, sparks, tracers, debris, flash lights and battle sound.

   Particles are born on the CPU and flown entirely on the graphics card: spawning writes one
   slot, nothing is touched again until the slot is reused. Fire turns to smoke inside one shader.
     FX.explode(x, y, z, size)      fireball, smoke, sparks, chunks, scorch mark, light, sound
     FX.tracer(from, to, foe)       a streak of fire
     FX.dust / hit / muzzle / jet / ring / puff
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, BM = window.BM, T = THREE, V3 = T.Vector3, A = K.audio, FX = BM.FX = {};
  var N = 3600, NT = 420, head = 0, thead = 0, now = 0, geo, tgeo, lights = [], chunks, chunkS = [], cam, shake = null, q = 1, dirty = [1e9, -1], tdirty = [1e9, -1];
  var TYPE = { fire: 0, smoke: 1, spark: 2, glow: 3, ring: 4 };

  FX.init = function (scene, camera, onShake) {
    cam = camera; shake = onShake; q = K.quality ? K.quality.particles : 1;
    var b = new T.PlaneBufferGeometry(2, 2); geo = new T.InstancedBufferGeometry(); geo.index = b.index; geo.setAttribute('position', b.attributes.position);
    ['aP', 'aV', 'aS', 'aC'].forEach(function (n) { var at = new T.InstancedBufferAttribute(new Float32Array(N * 4), 4); at.setUsage(T.DynamicDrawUsage); if (n === 'aP') at.array.fill(-1e6); geo.setAttribute(n, at); }); geo.instanceCount = N;
    var mat = new T.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uSun: { value: new V3(-0.7, 0.4, -0.3) } }, transparent: true, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: [
        'attribute vec4 aP, aV, aS, aC; uniform float uT; uniform vec3 uSun; varying vec2 vU; varying vec4 vC; varying vec3 vK; varying vec2 vL; varying float vNear;',
        'void main(){ float t = uT - aP.w, k = t / aV.w; vU = position.xy; vK = vec3(k, aS.z, aS.w); vC = aC; vL = vec2(0.0); vNear = 1.0;',
        '  if (k < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }',
        '  float drag = aS.z < 0.5 ? 3.2 : aS.z < 1.5 ? 1.7 : aS.z < 2.5 ? 1.1 : 0.5; vec3 p = aP.xyz + aV.xyz * (1.0 - exp(-drag * t)) / drag; p.y += aC.w * t * t * 0.5; vec3 v = aV.xyz * exp(-drag * t) + vec3(0.0, aC.w * t, 0.0);',
        '  if (aS.z < 1.5) p.x += t * t * 0.28;',
        '  float s = mix(aS.x, aS.y, aS.z < 1.5 ? 1.0 - pow(1.0 - k, 2.6) : k);',
        '  if (aS.z > 3.5) { vec4 m = viewMatrix * vec4(p + vec3(position.x, 0.0, position.y) * mix(aS.x, aS.y, 1.0 - pow(1.0 - k, 3.0)), 1.0); gl_Position = projectionMatrix * m; return; }',
        '  vec4 m = viewMatrix * vec4(p, 1.0); vNear = smoothstep(0.3, 0.3 + s * 1.1, -m.z);',
        '  if (aS.z > 1.5 && aS.z < 2.5) { vec3 vv = (viewMatrix * vec4(v, 0.0)).xyz; vec2 dir = normalize(vv.xy + 1e-4); float L = s * (1.0 + min(9.0, length(vv) * 0.35)); m.xy += dir * position.y * L + vec2(-dir.y, dir.x) * position.x * s; }',
        '  else { float a = aS.w * 6.283 + t * (aS.w - 0.5) * 0.9; float c = cos(a), n = sin(a); m.xy += mat2(c, n, -n, c) * position.xy * s; vec3 L = (viewMatrix * vec4(uSun, 0.0)).xyz; vL = mat2(c, -n, n, c) * L.xy; }',
        '  gl_Position = projectionMatrix * m; }'
      ].join('\n'),
      fragmentShader: [
        'varying vec2 vU; varying vec4 vC; varying vec3 vK; varying vec2 vL; varying float vNear;',
        'float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }',
        'float fb(vec2 p){ return n(p) * .5 + n(p * 2.1 + 3.) * .28 + n(p * 4.3 + 9.) * .15 + n(p * 9. + 1.) * .07; }',
        'void main(){ float r = length(vU), k = vK.x, ty = vK.y;',
        '  if (ty > 3.5) { float w = smoothstep(.72, .96, r) * smoothstep(1., .97, r); gl_FragColor = vec4(vC.rgb * w * (1. - k) * (1. - k), w * (1. - k) * .25); return; }',
        '  if (ty > 2.5) { float g = pow(max(0., 1. - r), 2.2) * (1. - k); gl_FragColor = vec4(vC.rgb * g, 0.); return; }',
        '  if (ty > 1.5) { float g = smoothstep(1., .1, abs(vU.x)) * smoothstep(1., .2, abs(vU.y)) * (1. - k * k); gl_FragColor = vec4(vC.rgb * g * 3.2, 0.); return; }',
        '  if (r > 1.) discard; vec2 p = vU * 1.7 + vK.z * 37.; float d = fb(p + vec2(0., k * .7));',
        '  float body = 1. - smoothstep(.25, .98, r + (.5 - d) * .95); if (body <= 0.) discard; float d2 = fb(p + vec2(0., k * .7) + vL * .32);',
        '  float light = clamp(.42 + (d - d2) * 2.8 + dot(vU, vL) * .42, 0., 1.4);',
        '  if (ty > .5) { float a = body * smoothstep(0., .07, k) * pow(1. - k, 1.25) * vNear; vec3 c = vC.rgb * (.35 + light * 1.15); float al = a * .82; gl_FragColor = vec4(c * al, al); return; }',
        // fire: white-hot core cools through orange to black smoke
        '  float heat = clamp((1.25 - r * .75 + (d - .5) * 1.7) * pow(1. - k, 2.1) * 1.75 - k * .35, 0., 1.6); float a = body * pow(1. - k, 1.05) * vNear; vec3 fire = vec3(1., .20, .025) * smoothstep(.06, .55, heat) * 2.6 + vec3(1., .55, .14) * smoothstep(.45, 1., heat) * 5. + vec3(1., .9, .7) * smoothstep(1., 1.5, heat) * 9.; vec3 sm = mix(vec3(.035, .03, .03), vec3(.30, .23, .19), light * smoothstep(.2, .8, k));',
        '  gl_FragColor = vec4((sm * .85 + fire * vC.rgb) * a, a * mix(.35, .88, smoothstep(.02, .4, k))); }'
      ].join('\n')
    });
    FX.mat = mat; var m = new T.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 8; scene.add(m);

    tgeo = new T.InstancedBufferGeometry(); tgeo.index = b.index; tgeo.setAttribute('position', b.attributes.position); ['aF', 'aD', 'aK'].forEach(function (n) { var at = new T.InstancedBufferAttribute(new Float32Array(NT * 4), 4); at.setUsage(T.DynamicDrawUsage); if (n === 'aF') at.array.fill(-1e6); tgeo.setAttribute(n, at); }); tgeo.instanceCount = NT;
    var tm = new T.ShaderMaterial({ uniforms: mat.uniforms, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: 'attribute vec4 aF, aD, aK; uniform float uT; varying vec2 u; varying vec3 c; void main(){ float t = uT - aF.w, L = aD.w, hd = t * aK.w; u = position.xy; c = aK.rgb; float tail = max(0., hd - min(16., L * .3 + 2.)); if (t < 0. || tail >= L) { gl_Position = vec4(2.); return; } hd = min(hd, L); vec3 p = aF.xyz + aD.xyz * mix(tail, hd, position.y * .5 + .5); vec3 sd = normalize(cross(aD.xyz, cameraPosition - p)); float d = distance(cameraPosition, p); p += sd * position.x * max(.035, d * .0013); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }',
      fragmentShader: 'varying vec2 u; varying vec3 c; void main(){ float a = smoothstep(1., 0., abs(u.x)) * pow(u.y * .5 + .5, 1.6); gl_FragColor = vec4(c * a * 5., 1.); }' });
    var tmsh = new T.Mesh(tgeo, tm); tmsh.frustumCulled = false; tmsh.renderOrder = 9; scene.add(tmsh);

    for (var i = 0; i < 3; i++) { var l = new T.PointLight(0xffa050, 0, 60, 2); l.userData.t = 0; scene.add(l); lights.push(l); }
    var B = BM.Build(1).bone(0).mat({ color: 0x3a3230, metal: 0.4, rough: 0.8 }).box(1, 0.7, 0.8, 0, 0, 0, 0.3, 0.2, 0.1); chunks = new T.InstancedMesh(B.build(), BM.rockMat, 150); chunks.userData.noCull = true; chunks.frustumCulled = false; chunks.castShadow = true; chunks.count = 0; scene.add(chunks);
  };
  function spawn(ty, x, y, z, vx, vy, vz, life, s0, s1, r, g, b, grav, delay) {
    var i = head; head = (head + 1) % N; var o = i * 4, P = geo.attributes.aP.array, V = geo.attributes.aV.array, S = geo.attributes.aS.array, C = geo.attributes.aC.array;
    P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = now + (delay || 0); V[o] = vx; V[o + 1] = vy; V[o + 2] = vz; V[o + 3] = life; S[o] = s0; S[o + 1] = s1; S[o + 2] = TYPE[ty]; S[o + 3] = Math.random(); C[o] = r; C[o + 1] = g; C[o + 2] = b; C[o + 3] = grav || 0;
    if (i < dirty[0]) dirty[0] = i; if (i > dirty[1]) dirty[1] = i;
  }
  FX.spawn = spawn;
  function rnd(a) { return (Math.random() - 0.5) * 2 * a; }
  function dist(x, y, z) { return cam ? Math.hypot(x - cam.position.x, y - cam.position.y, z - cam.position.z) : 0; }
  function pan(x, z) { var e = cam.matrixWorld.elements, dx = x - cam.position.x, dz = z - cam.position.z, l = Math.hypot(dx, dz) || 1; return (dx * e[0] + dz * e[2]) / l * 0.8; }
  FX.dist = dist;
  FX.light = function (x, y, z, col, power, range, dur) { var d = dist(x, y, z); if (d > 170) return; var l = lights.reduce(function (a, b) { return a.userData.t / (a.userData.d || 1) < b.userData.t / (b.userData.d || 1) ? a : b; }); if (l.userData.t > 0 && l.userData.p > power * 1.5) return; l.position.set(x, y, z); l.color.set(col); l.distance = range; l.userData.p = power; l.userData.t = l.userData.d = dur; };
  var boomT = 0, gunT = 0;
  FX.explode = function (x, y, z, s, o) {
    o = o || {}; var d = dist(x, y, z), far = d > 260 ? 0.4 : d > 120 ? 0.7 : 1, i, n = Math.round((7 + s * 1.3) * far * q);
    for (i = 0; i < n; i++) spawn('fire', x + rnd(s * 0.25), y + Math.random() * s * 0.3, z + rnd(s * 0.25), rnd(s * 2.2), Math.random() * s * 2.8, rnd(s * 2.2), 0.7 + Math.random() * 0.9 + s * 0.04, s * 0.22, s * (0.55 + Math.random() * 0.5), 1, 1, 1, 1.2, Math.random() * 0.05);
    for (i = 0; i < n * 0.7; i++) spawn('smoke', x + rnd(s * 0.4), y + s * 0.2, z + rnd(s * 0.4), rnd(s * 0.9), s * (0.5 + Math.random() * 1.1), rnd(s * 0.9), 2.2 + Math.random() * 2 + s * 0.12, s * 0.35, s * (0.9 + Math.random() * 0.9), 0.13, 0.11, 0.1, 0.4, 0.12 + Math.random() * 0.2);
    if (o.air !== true) { for (i = 0; i < n * 0.9; i++) { var a = Math.random() * 6.28; spawn('smoke', x, y + 0.4, z, Math.cos(a) * s * 2.6, s * 0.35 * Math.random(), Math.sin(a) * s * 2.6, 1.6 + Math.random() * 1.3, s * 0.2, s * (0.6 + Math.random() * 0.4), 0.27, 0.22, 0.175, 0); } for (i = 0; i < n * 0.7; i++) spawn('smoke', x, y, z, rnd(s * 0.8), s * (2.2 + Math.random() * 2.6), rnd(s * 0.8), 1.3 + Math.random() * 0.6, s * 0.12, s * 0.42, 0.16, 0.13, 0.11, -9); spawn('ring', x, y + 0.4, z, 0, 0, 0, 0.5, s * 0.4, s * 3.2, 1.2, 0.8, 0.5, 0); BM.scorch(x, z, s * 1.15); }
    for (i = 0; i < 14 * far * q; i++) spawn('spark', x, y + s * 0.2, z, rnd(s * 5), s * (1 + Math.random() * 5), rnd(s * 5), 0.6 + Math.random() * 1.1, 0.05 + s * 0.012, 0.02, 1.6, 0.72, 0.22, -14);
    spawn('glow', x, y + s * 0.3, z, 0, 0, 0, 0.32, s * 2.6, s * 3.4, 3.2, 1.7, 0.7, 0); FX.light(x, y + s * 0.5, z, 0xffa055, 7 + s * 1.6, 14 + s * 7, 0.45);
    if (d < 90) for (i = 0; i < Math.min(12, 3 + s); i++) FX.chunk(x, y + 0.6, z, rnd(s * 2.2), 4 + Math.random() * s * 2.2, rnd(s * 2.2), 0.12 + Math.random() * 0.09 * s, o.hot);
    if (shake && d < 40 + s * 12) shake(Math.min(1.1, s * 0.09) * Math.pow(1 - d / (40 + s * 12), 1.5));
    if (now - boomT > 0.05) { boomT = now; var v = Math.min(1, s / 6) * Math.max(0.04, 1 - d / 420), dl = Math.min(0.9, d / 340), p = pan(x, z), mu = Math.max(180, 1900 - d * 7); A.noise(0.5 + s * 0.11, { vol: 0.55 * v, freq: mu, slide: 45, delay: dl, pan: p }); A.tone(62 + Math.random() * 16, 0.5 + s * 0.06, { vol: 0.5 * v, slide: 24, delay: dl, pan: p, verb: false }); if (d < 70) A.noise(0.09, { vol: 0.4 * v, type: 'highpass', freq: 1800, pan: p, delay: dl, verb: false }); }
  };
  FX.dust = function (x, y, z, s, k) { for (var i = 0, n = Math.round((k || 10) * q); i < n; i++) { var a = i / n * 6.28 + Math.random(); spawn('smoke', x + Math.cos(a) * s * 0.2, y + 0.2, z + Math.sin(a) * s * 0.2, Math.cos(a) * s * 1.5, 0.6 + Math.random() * s * 0.3, Math.sin(a) * s * 1.5, 1.3 + Math.random() * 1.4, s * 0.22, s * (0.6 + Math.random() * 0.45), 0.29, 0.24, 0.19, 0.1); } };
  FX.puff = function (x, y, z, s, c, l) { spawn('smoke', x, y, z, rnd(0.6), 0.6 + Math.random(), rnd(0.6), l || 1.4, s * 0.4, s * 1.3, c || 0.1, (c || 0.1) * 0.92, (c || 0.1) * 0.85, 0.5); };
  FX.flame = function (x, y, z, s) { spawn('fire', x + rnd(s * 0.3), y, z + rnd(s * 0.3), rnd(0.4), 1.5 + Math.random() * 2, rnd(0.4), 0.8 + Math.random() * 0.6, s * 0.4, s * 1.1, 1, 1, 1, 1.5); };
  FX.hit = function (x, y, z, foe, n) { if (dist(x, y, z) > 160) return; for (var i = 0; i < (n || 6) * q; i++) spawn('spark', x, y, z, rnd(5), Math.random() * 5, rnd(5), 0.25 + Math.random() * 0.4, 0.028, 0.01, foe ? 1.8 : 1.5, foe ? 0.8 : 1.4, foe ? 0.25 : 1.2, -14); spawn('glow', x, y, z, 0, 0, 0, 0.12, 0.6, 0.8, foe ? 1.5 : 0.7, foe ? 0.7 : 1.3, foe ? 0.2 : 1.2, 0); };
  FX.earth = function (x, y, z) { if (dist(x, y, z) > 120) return; for (var i = 0; i < 3; i++) spawn('smoke', x, y, z, rnd(0.8), 1.5 + Math.random() * 3, rnd(0.8), 0.5 + Math.random() * 0.5, 0.08, 0.5, 0.25, 0.2, 0.16, -5); };
  FX.muzzle = function (x, y, z, foe, s) { spawn('glow', x, y, z, 0, 0, 0, 0.07, s || 0.8, (s || 0.8) * 1.3, foe ? 2.6 : 1.1, foe ? 1.2 : 2.4, foe ? 0.35 : 2.2, 0); };
  FX.jet = function (x, y, z, vx, vy, vz, s, teal) { spawn('glow', x, y, z, vx, vy, vz, 0.22, s, s * 0.3, teal ? 0.7 : 2.2, teal ? 2.0 : 1.0, teal ? 1.9 : 0.3, 0); };
  FX.ring = function (x, y, z, s, r, g, b, dur) { spawn('ring', x, y, z, 0, 0, 0, dur || 0.6, s * 0.1, s, r, g, b, 0); };
  FX.glow = function (x, y, z, s, r, g, b, dur) { spawn('glow', x, y, z, 0, 0, 0, dur || 0.3, s, s * 1.3, r, g, b, 0); };
  FX.tracer = function (ax, ay, az, bx, by, bz, foe, speed, fat) {
    var i = thead; thead = (thead + 1) % NT; var o = i * 4, dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz) || 1, F = tgeo.attributes.aF.array, D = tgeo.attributes.aD.array, C = tgeo.attributes.aK.array;
    F[o] = ax; F[o + 1] = ay; F[o + 2] = az; F[o + 3] = now; D[o] = dx / L; D[o + 1] = dy / L; D[o + 2] = dz / L; D[o + 3] = L; var k = fat || 1; C[o] = (foe ? 1.5 : 0.42) * k; C[o + 1] = (foe ? 0.55 : 1.35) * k; C[o + 2] = (foe ? 0.13 : 1.25) * k; C[o + 3] = speed || 230; if (i < tdirty[0]) tdirty[0] = i; if (i > tdirty[1]) tdirty[1] = i;
  };
  FX.chunk = function (x, y, z, vx, vy, vz, s, hot) { if (chunkS.length > 145) chunkS.shift(); chunkS.push({ p: [x, y, z], v: [vx, vy, vz], r: Math.random() * 6, w: rnd(9), s: s, t: 5 + Math.random() * 3, hot: hot }); };
  /* sounds */
  FX.gun = function (x, y, z, foe, big) { var d = dist(x, y, z); if (d > 190 || now - gunT < 0.035) return; gunT = now; var v = Math.pow(1 - d / 190, 2) * (big ? 0.2 : 0.09); A.noise(big ? 0.22 : 0.09, { vol: v, type: 'bandpass', freq: (foe ? 700 : 1300) * (0.9 + Math.random() * 0.2), slide: foe ? 200 : 420, q: 0.8, pan: pan(x, z), verb: d < 60 }); };
  FX.clang = function (x, y, z) { var d = dist(x, y, z); if (d > 60) return; var v = Math.pow(1 - d / 60, 2) * 0.09, f = 900 + Math.random() * 900; A.tone(f, 0.25, { type: 'triangle', vol: v, pan: pan(x, z) }); A.tone(f * 1.51, 0.16, { type: 'square', vol: v * 0.3, pan: pan(x, z) }); };
  FX.stomp = function (x, z, s) { var d = dist(x, 0, z), v = Math.max(0, 1 - d / 260); if (!v) return; A.tone(48, 0.5, { vol: 0.5 * v * v, slide: 22, pan: pan(x, z) }); A.noise(0.35, { vol: 0.3 * v * v, freq: 260, slide: 50, pan: pan(x, z) }); if (shake) shake(0.28 * v * v * (s || 1)); };

  var M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = new V3(), S = new V3();
  function flush(g, names, d) { if (d[1] < 0) return; names.forEach(function (n) { var a = g.attributes[n]; a.updateRange.offset = d[0] * 4; a.updateRange.count = (d[1] - d[0] + 1) * 4; a.needsUpdate = true; }); d[0] = 1e9; d[1] = -1; }
  FX.update = function (dt, t) {
    now = t; FX.mat.uniforms.uT.value = t; flush(geo, ['aP', 'aV', 'aS', 'aC'], dirty); flush(tgeo, ['aF', 'aD', 'aK'], tdirty);
    lights.forEach(function (l) { var u = l.userData; if (u.t > 0) { u.t -= dt; l.intensity = u.p * Math.pow(Math.max(0, u.t / u.d), 1.6); } else l.intensity = 0; });
    for (var i = chunkS.length - 1; i >= 0; i--) { var c = chunkS[i]; c.t -= dt; if (c.t <= 0) { chunkS.splice(i, 1); continue; } c.v[1] -= 14 * dt; c.p[0] += c.v[0] * dt; c.p[1] += c.v[1] * dt; c.p[2] += c.v[2] * dt; c.r += c.w * dt; var h = BM.height(c.p[0], c.p[2]) + c.s * 0.3; if (c.p[1] < h) { c.p[1] = h; c.v[1] = Math.abs(c.v[1]) * 0.3; c.v[0] *= 0.5; c.v[2] *= 0.5; c.w *= 0.4; } if (c.t > 4 && Math.random() < 0.25) FX.puff(c.p[0], c.p[1], c.p[2], c.s * 1.6, 0.09, 0.8); }
    chunks.count = chunkS.length; chunkS.forEach(function (c, i) { S.setScalar(c.s * Math.min(1, c.t)); chunks.setMatrixAt(i, M.compose(P.set(c.p[0], c.p[1], c.p[2]), Q.setFromEuler(E.set(c.r, c.r * 0.7, 0)), S)); }); chunks.visible = chunkS.length > 0; if (chunkS.length) chunks.instanceMatrix.needsUpdate = true;
  };
})();
