/* =====================================================================================
   THE OPENING · the flight
   A room until you press a key, then one unbroken move: each world opens as a ring of light inside the last,
   and the picture inside the ring is already the next world, live. Ends over Halcyon Square in OASIS CITY,
   on the same shot the city itself starts from.
   ===================================================================================== */
(function (OASIS, US, O) {
  'use strict';
  var K = OASIS.Kit, A = K.audio, U = OASIS.universe, V = THREE.Vector3, PI = Math.PI, $ = function (s) { return document.querySelector(s); };
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; } function ss(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); } function mix(a, b, k) { return a + (b - a) * k; }
  var back = '../../OASIS.html', q = null; try { q = sessionStorage.getItem('oasis.opening.back'); if (q && /^(file|https?):/.test(q)) back = q; sessionStorage.removeItem('oasis.opening.back'); } catch (e) {}

  /* ---------------------------------------------------------------- the shot list. cam(t, dur) -> [x,y,z, lookx,looky,lookz, roll] */
  var SHOTS = [
    { id: 'room', ex: 3.2, dur: 6.2, lo: '#141a2c', hi: '#05060c', glow: '#ffb066', cam: function (t) { var k = ss(0, 6.2, t); return [0.02 + Math.sin(t * 0.5) * 0.012, mix(1.42, 1.56, k), mix(-1.9, 2.0, k * k), mix(0.25, 0, k), 1.5, 4, 0]; } },
    { id: 'aether', dur: 8.4, name: 'AETHERREACH', sub: 'where the ground let go', lo: '#6f86b8', hi: '#2a4f9a', glow: '#ffd9a8', fly: 1, cam: function (t) { var z = -60 + t * 47; return [26 * Math.sin(t * 0.55), 34 + 34 * ss(-1, 3.4, t) + 6 * Math.sin(t * 0.8), z, 20 * Math.sin(t * 0.55 + 0.5), 62, z + 120, -0.42 * Math.cos(t * 0.55)]; } },
    { id: 'ocean', side: -0.7, dur: 8.2, name: 'PELAGIC FRONTIER', sub: 'where the sea stands up', lo: '#1d4a5c', hi: '#12304a', glow: '#ffb27a', fly: 1, cam: function (t) { var z = t * 29; var b = -14 * Math.sin(z * 0.012); return [b + mix(-12, 8, ss(0, 4.6, t)) - 7 * ss(5, 8, t), 11.5 + 1.8 * Math.sin(t * 1.1) + 7 * ss(5.6, 8.2, t), z, -14 * Math.sin((z + 50) * 0.012) + 11 - 5 * ss(5, 8, t), 13 + 5 * ss(5.6, 8.2, t), z + 50, 0.20 + 0.16 * Math.sin(t * 0.8)]; }, p: function (t, c) { return c[2]; } },
    { id: 'desert', dur: 7.6, name: 'SHATTERED EXPANSE', sub: 'where the water went', lo: '#8a5a3c', hi: '#3c5a86', glow: '#ffc27a', fly: 1, cam: function (t) { var z = -20 + t * 46; return [9 * Math.sin(t * 0.9), 11 + 4 * Math.sin(t * 0.7) + 6 * ss(5, 7.6, t), z, 7 * Math.sin(t * 0.9 + 0.7), 13 + 4 * ss(5, 7.6, t), z + 70, -0.30 * Math.cos(t * 0.9)]; } },
    { id: 'wilds', side: 0.9, dur: 7.8, name: 'DIGITAL WILDS', sub: 'where the herds still run', lo: '#5a4a28', hi: '#1c2a30', glow: '#ff9c4a', fly: 1, cam: function (t) { var z = t * 31, x = -22 * Math.sin(z * 0.011); return [x + mix(3, 15, ss(1, 4.5, t)), mix(30, 19, ss(0, 3.4, t)) + 16 * ss(5.4, 7.8, t), z, -22 * Math.sin((z + 90) * 0.011) - 4, 17 + 14 * ss(5.4, 7.8, t), z + 90, 0.18 * Math.sin(t * 0.8)]; }, p: function () { return 0; } },
    { id: 'crown', side: -1.3, dur: 8.2, name: 'CROWNLANDS', sub: 'where the last fires are lit', lo: '#4a4f78', hi: '#1c2a56', glow: '#ff9c78', fly: 1, cam: function (t) { var z = 120 + t * 48, e = ss(5.0, 8.2, t); return [mix(-46, 80, ss(0.5, 7.4, t)), mix(134, 100, ss(-1, 6, t)) + 10 * ss(6.5, 9, t), z, mix(0, 40, e), mix(88, 116, e), mix(560, z + 240, e), 0.26 * Math.sin((t - 1) * 0.62)]; } },
    { id: 'war', ex: 1.35, side: 1.1, dur: 8.6, name: 'BALEMARCH', sub: 'where they hold the line anyway', lo: '#4a3440', hi: '#241c2c', glow: '#ff8a3a', fly: 1, cam: function (t) { var z = -30 + t * 42, d = ss(1.2, 4, t); return [mix(16, -8, d) + 5 * Math.sin(t * 0.8) * (1 - ss(3, 5, t)), mix(40, 13, d) + 24 * ss(6.2, 8.6, t), z, -8 * d, mix(18, 14, d) + 26 * ss(5.6, 8.6, t), z + 90, 0.24 * Math.sin(t * 1.1)]; }, p: function (t, c) { return c[2]; } },
    { id: 'space', ex: 1.12, side: 1.3, dur: 7.6, name: 'FARPOINT', sub: 'where the maps run out', lo: '#1c1a3c', hi: '#04040c', glow: '#ffe2c4', fly: 1, cam: function (t) { var z = -120 + t * 62; return [8 * Math.sin(t * 0.6), 5 * Math.sin(t * 0.9), z, mix(-70, 26, ss(1.5, 6.4, t)), mix(-14, 14, ss(1.5, 6.4, t)), z + 300, 0.55 * Math.sin(t * 0.55)]; } },
    { id: 'city', ex: 1.55, side: -1.3, dur: 15.5, name: 'OASIS CITY', sub: 'where everybody lands', lo: '#2a2c44', hi: '#0a1024', glow: '#ffd0a0', fly: 1, cam: function (t) { var k = clamp(t / 12.6, 0, 1), e = k < 0 ? 0 : 1 - Math.pow(1 - k, 2.1), z = mix(-700, -31.5, e), y = mix(420, 3.1, Math.pow(e, 0.92)); if (t < 0) { z = -700 + t * 60; y = 420 - t * 6; } return [14 * Math.sin(t * 0.5) * (1 - e), y, z, 0, mix(150, 11.5, ss(0, 0.92, e)) + 14 * ss(13, 15.5, t), mix(120, 60, e), 0.16 * Math.sin(t * 0.6) * (1 - e)]; } }
  ].filter(function (s) { return O.has(s.id); });
  var LINES = [[0.6, 'Everybody starts somewhere small.', 3.2], [8.2, 'Then one night there is a light where the wall should be.', 4.4], [23.2, 'Every world you will ever stand on is one strip of land with one side.', 4.8], [38.6, 'It kept going long before you. It is going now.', 4.2], [54.4, 'Some places will need you.', 3.2], [62.4, 'Some have never heard of you. Yet.', 3.4], [73.0, 'Come down. There are people here.', 4.2]];

  /* ---------------------------------------------------------------- stage */
  var canvas = $('#view'), stage = K.Stage(canvas, { near: 0.05, far: 100, cull: false }), R = stage.renderer, quad = new THREE.PlaneGeometry(2, 2), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  SHOTS.forEach(function (s) { s.mat = O.material(s.id); s.mesh = new THREE.Mesh(quad, s.mat); s.mesh.frustumCulled = false; s.mesh.visible = s.id === 'room'; stage.scene.add(s.mesh); });
  var opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: false }, rtA = new THREE.WebGLRenderTarget(4, 4, opt), rtB = new THREE.WebGLRenderTarget(4, 4, opt);
  var NZ = 'float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }';
  var comp = new THREE.ShaderPass({ uniforms: { tDiffuse: { value: null }, tA: { value: null }, tB: { value: null }, uG: { value: new THREE.Vector4() }, uAsp: { value: 1 }, uT: { value: 0 }, uBlur: { value: 0 }, uC: { value: new THREE.Color() }, uFlash: { value: 0 }, uEx: { value: new THREE.Vector2(1, 1) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: ['uniform sampler2D tA,tB; uniform vec4 uG; uniform float uAsp,uT,uBlur,uFlash; uniform vec3 uC; uniform vec2 uEx; varying vec2 vUv;', NZ,
      'vec3 take(sampler2D s, vec2 uv, vec2 c, float k){ if(k<.002) return texture2D(s,uv).rgb; vec3 a=vec3(0.); float w=0.,j=h2(uv*917.+uT); for(int i=0;i<9;i++){ float f=(float(i)+j)/9.; vec3 v=texture2D(s,uv+(c-uv)*f*k*length((uv-c)*vec2(uAsp,1.))).rgb; float g=1.-f*.6; a+=min(v,vec3(14.))*g; w+=g; } return a/w; }',
      'void main(){ vec2 a=vec2(uAsp,1.), p=(vUv*2.-1.)*a, d=p-uG.xy; float r=length(d), an=atan(d.y,d.x), G=uG.z; vec2 cuv=(uG.xy/a)*.5+.5; vec3 c;',
      ' if(G<.004){ c=take(tA,vUv,vec2(.5),uBlur)*uEx.x; } else { float wob=(n2(vec2(cos(an),sin(an))*1.5+vec2(uT,uT*1.3))+n2(vec2(cos(an),sin(an))*2.6+vec2(9.-uT*1.7,uT*2.))-1.)*.022*G; float e=r-(G+wob);',
      '  vec2 pull=normalize(d+1e-5)/a*.5*exp(-max(e,0.)/(.10+G*.22))*.10*min(G*3.,1.); vec3 A=take(tA,vUv-pull,cuv,uBlur)*uEx.x; vec3 B=take(tB,vUv+normalize(d+1e-5)/a*.03*exp(min(e,0.)/(.03+G*.10)),cuv,uBlur*.35)*uEx.y; c=mix(B,A,smoothstep(-.004,.004,e));',
      // the ring: a true half-twist, so its width closes to an edge once on the way round
      '  float tw=an*.5+uT*.5, w=G*(.035+.075*abs(cos(tw))), k=(e-w*.4)/w; float band=smoothstep(1.,.90,abs(k)); vec3 ir=.5+.5*cos(6.283*(an*.159*2.+k*.18+uT*.12+vec3(0.,.33,.67))); float sh=.35+.95*pow(.5+.5*sin(tw*2.+k*1.4+1.),3.); vec3 m=mix(vec3(.75,.80,.9),ir,.62)*sh*1.5+pow(1.-abs(k),1.)*.10; c=mix(c,m,band*smoothstep(.01,.05,G));',
      '  c+=mix(uC,ir,.35)*(exp(-abs(e)/(.018+G*.05))*1.6+exp(-abs(e)/(.06+G*.30))*.35)*(1.-band*.8)*smoothstep(.0,.05,G); float ray=pow(n2(vec2(cos(an),sin(an))*5.+vec2(uT*.35,uT*.8)),4.)*exp(-max(e,0.)*1.7/(.3+G)); c+=uC*ray*step(0.,e)*1.1*smoothstep(0.,.08,G); }',
      ' c+=uFlash*(uC*.6+.6); gl_FragColor=vec4(c,1.); }'].join('\n') });
  var heroS = new THREE.Scene(), heroC = new THREE.PerspectiveCamera(73.74, 1, 0.05, 60), C = stage.composer, grade = stage.grade.uniforms; heroC.position.set(0, 0, 0); heroS.add(heroC);
  var hp = new THREE.RenderPass(heroS, heroC); hp.clear = false; hp.clearDepth = true; hp.needsSwap = false; C.passes.splice(0, 1, comp, hp);
  comp.uniforms.tDiffuse = { value: null }; stage.bloom.enabled = true; stage.bloom.strength = 0.42; stage.bloom.radius = 0.75; stage.bloom.threshold = 0.95; grade.uVignette.value = 0.26; grade.uGrain.value = 0.028; grade.uExposure.value = 0.92; grade.uCA.value = 0.0014;
  var fx = new THREE.ShaderPass(THREE.FXAAShader); C.addPass(fx); stage.grade.renderToScreen = false;
  var G = US.uniforms({ lo: '#141a2c', hi: '#05060c', glow: '#ffb066' }, { hue: '#8fd0ff', hue2: '#ffb0e0' }), hero = US.Traveller(G, '#bfe6ff'); hero.root.visible = false; heroS.add(hero.root); G.uLP.value[0].set(0.6, 1.6, -2.6, 0.35); G.uLC.value[0].set(0.8, 0.9, 1);

  // resolution follows the frame rate: the ray-marched picture is the whole cost
  var scale = 0.85, avg = 1 / 60, W = 1, H = 1, last = 0, frames = 0, tier = OASIS.deviceTier();
  function size() { W = Math.max(2, Math.round(stage.width * scale)); H = Math.max(2, Math.round(stage.height * scale)); rtA.setSize(W, H); rtB.setSize(W, H); heroC.aspect = stage.width / stage.height; heroC.updateProjectionMatrix(); comp.uniforms.uAsp.value = stage.width / stage.height; var pr = R.getPixelRatio(); fx.uniforms.resolution.value.set(1 / (stage.width * pr), 1 / (stage.height * pr)); }
  stage.setMaxDpr(1); stage.onResize(size); if (tier === 'low') scale = 0.6;
  function adapt(dt) { avg += (dt - avg) * 0.08; if (O.fixed || ++frames < 24) return; if (avg > 1 / 40 && scale > 0.36) { scale = Math.max(0.36, scale * clamp(Math.sqrt(1 / 52 / avg), 0.75, 0.95)); frames = 0; size(); } else if (avg < 1 / 57 && scale < 1) { scale = Math.min(1, scale + 0.05); frames = -40; size(); } }

  /* ---------------------------------------------------------------- drawing a place */
  var f = new V(), rt = new V(), up = new V(), e0 = new V(), UPV = new V(0, 1, 0), cp = null;
  function draw(s, t, target, mask) {
    var u = s.mat.uniforms, c = s.cam(t, s.dur); e0.set(c[0], c[1], c[2]); f.set(c[3], c[4], c[5]).sub(e0).normalize(); rt.crossVectors(UPV, f).normalize(); up.crossVectors(f, rt); if (c[6]) { var a = c[6], x = rt.clone(); rt.multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)); up.multiplyScalar(Math.cos(a)).addScaledVector(x, -Math.sin(a)); }
    u.uRes.value.set(W, H); u.uCP.value.copy(e0); u.uCM.value.set(rt.x, up.x, f.x, rt.y, up.y, f.y, rt.z, up.z, f.z); u.uT.value = Math.max(0, t + 3); if (mask) u.uMask.value.set(mask.x, mask.y, mask.z); else u.uMask.value.set(0, 0, 0); u.uP.value.set(s.id === 'room' ? roomGlow : 0, s.p ? s.p(t, c) : 0, 0); u.uFov.value = fovK;
    SHOTS.forEach(function (o) { o.mesh.visible = o === s; }); R.setRenderTarget(target); R.render(stage.scene, flat); R.setRenderTarget(null); return c;
  }

  /* ---------------------------------------------------------------- the traveller */
  var bankP = 0, roll = 0, hx = 0, hy = 0, lastC = null, FLY = { hips: [1.28, 0, 0], chest: [0.12, 0, 0], head: [-0.95, 0, 0], armL: [0.55, 0, 0.62], foreL: [-0.18, 0, 0], armR: [0.55, 0, -0.62], foreR: [-0.18, 0, 0], legL: [0.16, 0, 0.05], shinL: [0.22, 0, 0], legR: [0.02, 0, -0.05], shinR: [0.42, 0, 0], y: 0 };
  function heroStep(s, t, dt, c) {
    var on = !!s.fly && !(s.id === 'aether' && t < 0.25); hero.root.visible = on; if (!on) return; var land = s.id === 'city' ? ss(9.4, 12.4, t) : 0, dn = s.id === 'city' ? ss(12.3, 13, t) : 0;
    roll += (clamp((c[6] || 0) * 1.5, -0.8, 0.8) - roll) * Math.min(1, dt * 3); hx += ((s.side || 0) * (1 - land) - (c[6] || 0) * 1.1 + Math.sin(g.t * 0.9) * 0.10 - hx) * Math.min(1, dt * 2.2); hy = Math.sin(g.t * 1.3) * 0.06; var up0 = s.id === 'aether' ? 1 - ss(0.2, 2.4, t) : 0;
    var z = mix(-4.9, -6.2, land), y = mix(-1.05, -2.62, land) - up0 * 2.6 + hy * (1 - land); hero.root.position.set(hx * (1 - land) - 1.5 * land, y, z + up0 * 2.4); hero.root.rotation.set(0, PI + roll * 0.25, 0); hero.root.rotateZ(roll);
    var P = {}; for (var k in FLY) { var a = FLY[k], b = US.poses.air(0)[k] || [0, 0, 0], d = US.poses.idle(g.t)[k] || [0, 0, 0]; if (k === 'y') { P.y = mix(0, dn > 0 ? -0.34 * (1 - ss(12.9, 14, t)) : 0, land); continue; } P[k] = [0, 1, 2].map(function (i) { return mix(mix(a[i], b[i] * 0.8, land), d[i], dn); }); if (!dn || k !== 'legL') { var w = Math.sin(g.t * 5 + (k.charCodeAt(k.length - 1) % 7)) * 0.05 * (1 - dn); P[k][0] += w; } } hero.pose(P, 9, dt);
    hero.mat.uniforms.uSway.value = mix(mix(0.10 + 0.05 * Math.sin(g.t * 1.7) + Math.abs(roll) * 0.10, 0.9, land), 0.10, dn); hero.b.sword.visible = false;
    // light from the place you are in, turned into camera space
    var S = { aether: [0.42, 0.30, 0.857], ocean: [-0.18, 0.13, 0.975], desert: [0.52, 0.27, 0.81], wilds: [-0.55, 0.24, 0.80], crown: [-0.62, 0.20, 0.758], war: [0.50, 0.17, 0.85], space: [-0.83, 0.36, -0.42], city: [-0.2, 0.5, 0.84] }[s.id]; e0.set(S[0], S[1], S[2]); G.uSun.value.set(e0.dot(rt), e0.dot(up), -e0.dot(f)).normalize(); var kk = Math.min(1, dt * 4); G.uLo.value.lerp(s.cLo, kk); G.uHi.value.lerp(s.cHi, kk); G.uGlow.value.lerp(s.cGl, kk);
  }
  SHOTS.forEach(function (s) { s.cLo = new THREE.Color(s.lo).convertSRGBToLinear(); s.cHi = new THREE.Color(s.hi).convertSRGBToLinear(); s.cGl = new THREE.Color(s.glow).convertSRGBToLinear(); });

  /* ---------------------------------------------------------------- the score: one phrase that keeps gaining people */
  var CH = [[146.8, 220, 277.2, 329.6], [123.5, 185, 246.9, 293.7], [98, 196, 246.9, 370], [110, 220, 277.2, 330]], MEL = [587.3, 554.4, 440, 0, 493.9, 587.3, 740, 0, 740, 659.3, 587.3, 493.9, 554.4, 0, 659.3, 0], bi = 0, nextBeat = 0, BEAT = 60 / 108 / 2, wind = A.loop({ type: 'bandpass', vol: 0.35, freq: 600, q: 0.6, lfo: 0.2, bus: 'amb' }), rain = A.loop({ type: 'highpass', vol: 0.10, freq: 2600, q: 0.3, bus: 'amb' });
  function score() {
    if (!A.ready || g.t < nextBeat) return; if (g.t - nextBeat > 0.5) nextBeat = g.t; nextBeat += BEAT; var n = g.i, b = bi % 16, bar = (bi >> 4) % 4, c = CH[bar], M = { bus: 'music' }; bi++; if (n < 1) { if (b === 0) A.tone(c[1], 4.6, { type: 'sine', vol: 0.05, attack: 1.2, bus: 'music' }); return; }
    if (b === 0) c.forEach(function (x, j) { A.tone(x, 4.9, { type: j ? 'triangle' : 'sawtooth', vol: (j ? 0.035 : 0.018) + n * 0.002, attack: 0.5, bus: 'music', pan: (j - 1.5) * 0.4 }); A.tone(x * 2.004, 4.9, { type: 'sine', vol: 0.018, attack: 0.9, bus: 'music' }); });
    if (n > 1 || b % 2 === 0) A.tone(c[b % 4] * (b % 8 > 3 ? 4 : 2), 0.32, { type: 'triangle', vol: 0.022 + (b % 4 ? 0 : 0.012), bus: 'music', pan: Math.sin(b) * 0.6 });
    if (n > 1 && b % 4 === 0) A.tone(c[0] / 2, 0.5, { type: 'sine', vol: 0.20, bus: 'music' }); if (n > 2 && (b === 0 || b === 6 || b === 10)) { A.tone(68, 0.4, { type: 'sine', vol: 0.32, slide: 36, bus: 'music' }); A.noise(0.18, { type: 'lowpass', freq: 240, vol: 0.18, bus: 'music' }); } if (n > 3 && b % 8 === 4) A.noise(0.22, { type: 'bandpass', freq: 1500, vol: 0.10, bus: 'music' });
    if (n > 1 && (n !== 7) && (bi >> 4) % 2 === 1 || n > 4) { var m = MEL[b]; if (m) { A.tone(m, 0.62, { type: 'triangle', vol: 0.055, attack: 0.03, bus: 'music' }); if (n > 5) A.tone(m * 2, 0.5, { type: 'sine', vol: 0.03, attack: 0.03, bus: 'music' }); if (n > 7) A.tone(m / 2, 0.7, { type: 'sawtooth', vol: 0.018, attack: 0.04, bus: 'music' }); } } }
  function riser() { A.noise(2.4, { type: 'bandpass', freq: 200, slide: 4200, vol: 0.13, attack: 2.0, q: 1.4 }); A.tone(110, 2.4, { type: 'sine', vol: 0.10, slide: 440, attack: 1.9 }); }
  function boom() { A.tone(62, 1.6, { type: 'sine', vol: 0.6, slide: 24 }); A.noise(1.1, { type: 'lowpass', freq: 700, slide: 90, vol: 0.4 }); [880, 1318, 1760].forEach(function (x, i) { A.tone(x, 1.4, { type: 'sine', vol: 0.03, delay: i * 0.05 }); }); }

  /* ---------------------------------------------------------------- the run */
  var g = O.g = { t: 0, i: 0, st: 0, go: false, ready: false, over: false }, roomGlow = 0, fovK = 0.75, OPEN = 2.7, risen = -1, flash = 0, lineT = 0, blur = 0, gc = new V();
  function total(i) { var s = 0; for (var k = 0; k < i; k++) s += SHOTS[k].dur; return s; }
  function text(sel, on, a, b) { var el = $(sel); if (on) { if (b != null) { el.querySelector('b').textContent = a; el.querySelector('span').textContent = b; } else if (a != null) el.textContent = a; } el.classList.toggle('on', on); }
  function nextI() { if (g.nx > g.i) return g.nx; for (var k = g.i + 1; k < SHOTS.length; k++) if (SHOTS[k].ready) return k; return g.i + 1; }
  function step(dt) {
    g.t += dt; var s = SHOTS[g.i], ni = nextI(), n = SHOTS[ni]; if (g.go) g.st += dt; var t = g.go ? g.st : Math.sin(g.t * 0.25) * 0.05, left = s.dur - t, rr = 0; G.uT.value = g.t; flash = Math.max(0, flash - dt * 1.7);
    if (g.go && n && left < OPEN) { rr = Math.max(0, 0.155 / Math.max(left, 0.02) - 0.0574); if (risen !== g.i) { risen = g.i; g.nx = ni; riser(); } if (rr > 2.35) { g.i = ni; g.st = t - s.dur; boom(); flash = 0.55; rr = 0; s = n; n = SHOTS[nextI()]; t = g.st; if (s.name) { text('.op-place', true, s.name, s.sub); setTimeout(function () { text('.op-place', false); }, 3600); } } }
    roomGlow = s.id === 'room' && g.go ? ss(2.4, 6, t) : 0; var lk = left < OPEN && n ? ss(OPEN, 0, left) : 0; fovK = 0.75 + 0.10 * lk * lk + 0.13 * flash; blur += ((lk * lk * 0.42 + flash * 0.75) * (OASIS.settings.get('reducedMotion') ? 0.3 : 1) - blur) * Math.min(1, dt * 12);
    // where the ring opens: in the window, in the great arch, at the station; elsewhere just ahead
    gc.set(0, s.id === 'room' ? 0.02 : 0.06, rr).multiplyScalar(1); gc.x *= 1 - lk; gc.y *= 1 - lk; gc.z = rr;
    if (rr > 0.004) draw(n, t - s.dur, rtB, gc); cp = draw(s, t, rtA, null); var cu = comp.uniforms; cu.tA.value = rtA.texture; cu.tB.value = rtB.texture; cu.uG.value.set(gc.x, gc.y, rr, 0); cu.uT.value = g.t; cu.uBlur.value = blur; cu.uEx.value.set(s.ex || 1, (n && n.ex) || 1); cu.uFlash.value = flash * 0.35; cu.uC.value.set((n || s).glow).convertSRGBToLinear(); heroStep(s, t, dt, cp);
    wind.set(s.fly ? 0.55 + blur : 0.03, 500 + 500 * blur); rain.set(s.id === 'room' ? 0.8 : s.id === 'wilds' ? 0.5 : 0); if (g.go) score();
    var T = total(g.i) + t; LINES.forEach(function (l) { if (g.go && !l.d && T > l[0]) { l.d = 1; text('.op-line', true, l[1]); clearTimeout(lineT); lineT = setTimeout(function () { text('.op-line', false); }, l[2] * 1000); } });
    if (s.id === 'city') { if (t > 12.35 && !g.hit) { g.hit = true; A.tone(55, 0.7, { type: 'sine', vol: 0.5, slide: 30 }); A.noise(0.3, { type: 'lowpass', freq: 400, vol: 0.3 }); } $('.op-title').classList.toggle('on', t > 12.9 && t < 15.6); if (t > s.dur && !g.over) finish(true); }
    grade.uTime.value = g.t; C.render(dt);
  }
  function frame(now) { requestAnimationFrame(frame); var dt = Math.min(0.05, Math.max(0.001, now / 1000 - last)); if (now / 1000 - last < 0.25) adapt(now / 1000 - last); last = now / 1000; if (!O.hold) step(dt); }

  function begin() { if (g.go || !g.ready) return; g.go = true; g.st = 0; OASIS.store.set('opening.seen', Date.now()); document.body.classList.add('fly'); A.ensure(); nextBeat = g.t; }
  function finish(done) {
    if (g.over) return; g.over = true; var F = $('.op-fade'); F.style.transition = 'opacity 1s'; F.style.background = done ? '#fff' : '#000'; F.style.opacity = 1; OASIS.store.set('opening.seen', Date.now());
    try { sessionStorage.setItem('oasis.returning', '1'); if (done) sessionStorage.setItem('oasis.gate', JSON.stringify({ from: 'opening', to: 'neon-city', at: Date.now() })); } catch (e) {}
    setTimeout(function () { location.href = done ? '../../worlds/neon-city/index.html' : back; }, 1050);
  }
  O.begin = begin; O.finish = finish; O.step = step; O.shots = SHOTS; O.size = function (k) { O.fixed = true; scale = k; size(); };
  $('.op-skip').addEventListener('click', function (e) { e.stopPropagation(); finish(false); });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape') return finish(false); if (/^F\d+$|Tab|Shift|Control|Alt|Meta/.test(e.key) || e.target === $('.op-skip')) return; begin(); }); canvas.addEventListener('pointerdown', begin);

  // the room first, on its own; the other worlds are built side by side while you look around it
  var go = $('.op-go'), room = SHOTS[0]; size(); last = performance.now() / 1000;
  setTimeout(function () {
    step(0.016); $('.op-fade').style.transition = 'opacity 2.4s'; $('.op-fade').style.opacity = 0; requestAnimationFrame(frame); go.textContent = 'Opening the worlds';
    setTimeout(function () {
      // three or four at a time, in the order they are needed. You can leave once the first worlds and the city are
      // built; a world that is still not ready when its turn comes is passed by rather than waited for
      var L = SHOTS.length, order = [SHOTS[1], SHOTS[L - 1]].concat(SHOTS.slice(2, L - 1)), at = 0, done = 0, NEED = 5; hero.root.visible = true;
      function more() {
        if (at >= order.length) return; var s = order[at++], old = SHOTS.map(function (x) { return x.mesh.visible; }); SHOTS.forEach(function (x) { x.mesh.visible = x === s; });
        stage.prepare(null, { only: [s.mesh] }).then(ok, ok); SHOTS.forEach(function (x, k) { x.mesh.visible = old[k]; });
        function ok() { s.ready = true; done++; more(); if (g.go) return; if (done >= order.length || (done >= NEED && performance.now() - t0 > 14000 && SHOTS[1].ready && SHOTS[L - 1].ready)) { g.ready = true; go.textContent = 'Press any key'; go.classList.add('ready'); } else go.textContent = 'Opening the worlds, ' + done + ' of ' + order.length; }
      }
      var t0 = performance.now(); for (var c = 0; c < 4; c++) more();
    }, 900);
  }, 60);
})(window.OASIS, window.US, window.OPENING);
