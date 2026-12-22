/* =====================================================================================
   THE OPENING · the flight
   A room until you press a key, then one unbroken move: each world opens as a ring of light inside the last,
   and the picture inside the ring is already the next world, live. You land in the city, the name appears, and then
   the last ring opens overhead: behind it is the home screen's own sky, and the light you fly into becomes its Möbius.
   ===================================================================================== */
(function (OASIS, US, O) {
  'use strict';
  var K = OASIS.Kit, A = K.audio, U = OASIS.universe, V = THREE.Vector3, PI = Math.PI, $ = function (s) { return document.querySelector(s); };
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; } function ss(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); } function mix(a, b, k) { return a + (b - a) * k; }
  var back = '../../OASIS.html', q = null; try { q = sessionStorage.getItem('oasis.opening.back'); if (q && /^(file|https?):/.test(q)) back = q; sessionStorage.removeItem('oasis.opening.back'); } catch (e) {}

  function cityName() { var w = U && U.WORLDS['neon-city']; return ((w && w.name) || 'The city').toUpperCase(); }
  // the living sky from os/js/scene.js, run backwards through the film curve so it reaches the screen in the colours home shows it in
  function homeSky() {
    var S = OASIS.livingSky, n = S.now(), set = OASIS.settings; return new THREE.ShaderMaterial({ depthTest: false, depthWrite: false,
      uniforms: { uRes: { value: new THREE.Vector2(1, 1) }, uCP: { value: new V() }, uCM: { value: new THREE.Matrix3() }, uT: { value: 0 }, uFov: { value: 0.75 }, uMask: { value: new V() }, uP: { value: new V() },
        uSun: { value: new THREE.Vector2(n.se, n.sp) }, uMoon: { value: new THREE.Vector2(n.me, n.mp) }, uFlags: { value: new THREE.Vector4(set.get('skyClouds') ? 1 : 0, set.get('skyStars') ? 1 : 0, set.get('skyShooting') ? 1 : 0, set.get('skyIslands') ? 1 : 0) }, uLife: { value: S.life(new THREE.Vector4(0.35, 0.4, 0, 0)) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: ['precision highp float; varying vec2 vUv; uniform vec2 uRes; uniform float uT; uniform vec3 uMask,uP;', '#define uTime uT',
        'float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }', 'float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }',
        'float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p*=2.03; a*=.5; } return s; }', 'vec3 spectrum(float x){ return .5+.5*cos(6.28318*(x+vec3(0.,.33,.67))); }', S.glsl,
        'vec3 unfilm(vec3 c){ c=mat3(.64304,.05927,.00596,.31119,.93144,.06393,.04578,.00929,.93012)*c; c=clamp(c,0.,.985); vec3 a=1.-.983729*c, b=.0245786-.432951*c, k=-(.000090537+.238081*c); vec3 x=(-b+sqrt(max(b*b-4.*a*k,0.)))/(2.*a); return max(mat3(1.76474,-.14703,-.03634,-.67578,1.16025,-.16244,-.08896,-.01322,1.19877)*x,0.); }',
        'void main(){ vec2 a=vec2(uRes.x/uRes.y,1.), m=(vUv*2.-1.)*a; if(uMask.z>0.&&length(m-uMask.xy)>uMask.z*1.06){ gl_FragColor=vec4(0.); return; }',
        ' vec2 uv=vUv+vec2(0.,uP.y); vec3 c=livingSky(uv,(uv-.5)*a,uT); c*=1.-.16*length(vUv-.5); c=unfilm(c)*1.06;',
        // the light you become: a point, then a slow turning ring the size of the Möbius that takes its place
        ' vec2 s=(vUv-vec2(.5,.515))*a; float k=uP.x, r=length(s), an=atan(s.y,s.x); if(k>0.){ float on=smoothstep(0.,.25,k), g=smoothstep(.25,1.,k); vec3 ir=spectrum(an*.159*2.+uT*.10+r*1.5); float R=.245*g; float e=abs(length(s*vec2(1.,1.25+.35*sin(an+.8)*g))-R);',
        '  c+=vec3(1.,.96,.90)*(exp(-r*(170.-90.*on))*7.*on*(1.-.75*g)+exp(-r*16.)*.55*on+exp(-r*4.5)*.12*on); c+=vec3(.9,.95,1.)*exp(-abs(s.y)*240.)*exp(-abs(s.x)*5.)*.7*on*(1.-g); c+=mix(vec3(1.),ir,.75)*(exp(-e*130.)*1.5+exp(-e*22.)*.30)*g*(.55+.45*sin(an*2.-uT*1.3)); }',
        ' gl_FragColor=vec4(c,1.); }'].join('\n') });
  }

  /* ---------------------------------------------------------------- the shot list. cam(t, dur) -> [x,y,z, lookx,looky,lookz, roll] */
  var SHOTS = [
    { id: 'room', ex: 3.2, dur: 6.2, lo: '#141a2c', hi: '#05060c', glow: '#ffb066', cam: function (t) { var k = ss(0, 6.2, t); return [0.02 + Math.sin(t * 0.5) * 0.012, mix(1.42, 1.56, k), mix(-1.9, 2.0, k * k), mix(0.25, 0, k), 1.5, 4, 0]; } },
    { id: 'aether', dur: 8.4, name: 'AETHERREACH', sub: 'where the ground let go', lo: '#6f86b8', hi: '#2a4f9a', glow: '#ffd9a8', fly: 1, cam: function (t) { var z = -60 + t * 47; return [26 * Math.sin(t * 0.55), 34 + 34 * ss(-1, 3.4, t) + 6 * Math.sin(t * 0.8), z, 20 * Math.sin(t * 0.55 + 0.5), 62, z + 120, -0.42 * Math.cos(t * 0.55)]; } },
    { id: 'ocean', side: -0.7, dur: 8.2, name: 'PELAGIC FRONTIER', sub: 'where the sea stands up', lo: '#1d4a5c', hi: '#12304a', glow: '#ffb27a', fly: 1, cam: function (t) { var z = t * 29; var b = -14 * Math.sin(z * 0.012); return [b + mix(-12, 8, ss(0, 4.6, t)) - 7 * ss(5, 8, t), 11.5 + 1.8 * Math.sin(t * 1.1) + 7 * ss(5.6, 8.2, t), z, -14 * Math.sin((z + 50) * 0.012) + 11 - 5 * ss(5, 8, t), 13 + 5 * ss(5.6, 8.2, t), z + 50, 0.20 + 0.16 * Math.sin(t * 0.8)]; }, p: function (t, c) { return c[2]; } },
    { id: 'desert', dur: 7.6, name: 'SHATTERED EXPANSE', sub: 'where the water went', lo: '#8a5a3c', hi: '#3c5a86', glow: '#ffc27a', fly: 1, cam: function (t) { var z = -20 + t * 46; return [9 * Math.sin(t * 0.9), 11 + 4 * Math.sin(t * 0.7) + 6 * ss(5, 7.6, t), z, 7 * Math.sin(t * 0.9 + 0.7), 13 + 4 * ss(5, 7.6, t), z + 70, -0.30 * Math.cos(t * 0.9)]; } },
    { id: 'wilds', side: 0.9, dur: 7.8, name: 'DIGITAL WILDS', sub: 'where the herds still run', lo: '#5a4a28', hi: '#1c2a30', glow: '#ff9c4a', fly: 1, cam: function (t) { var z = t * 31, x = -22 * Math.sin(z * 0.011); return [x + mix(3, 15, ss(1, 4.5, t)), mix(30, 19, ss(0, 3.4, t)) + 16 * ss(5.4, 7.8, t), z, -22 * Math.sin((z + 90) * 0.011) - 4, 17 + 14 * ss(5.4, 7.8, t), z + 90, 0.18 * Math.sin(t * 0.8)]; }, p: function () { return 0; } },
    { id: 'crown', side: -1.3, dur: 8.2, name: 'CROWNLANDS', sub: 'where the last fires are lit', lo: '#4a4f78', hi: '#1c2a56', glow: '#ff9c78', fly: 1, cam: function (t) { var z = 120 + t * 48, e = ss(5.0, 8.2, t); return [mix(-46, 80, ss(0.5, 7.4, t)), mix(134, 100, ss(-1, 6, t)) + 10 * ss(6.5, 9, t), z, mix(0, 40, e), mix(88, 116, e), mix(560, z + 240, e), 0.26 * Math.sin((t - 1) * 0.62)]; } },
    { id: 'war', ex: 1.35, side: 1.1, dur: 8.6, name: 'BATTLE WORLD', sub: 'where they hold the line anyway', lo: '#4a3440', hi: '#241c2c', glow: '#ff8a3a', fly: 1, cam: function (t) { var z = -30 + t * 42, d = ss(1.2, 4, t); return [mix(16, -8, d) + 5 * Math.sin(t * 0.8) * (1 - ss(3, 5, t)), mix(40, 13, d) + 24 * ss(6.2, 8.6, t), z, -8 * d, mix(18, 14, d) + 26 * ss(5.6, 8.6, t), z + 90, 0.24 * Math.sin(t * 1.1)]; }, p: function (t, c) { return c[2]; } },
    { id: 'space', ex: 1.12, side: 1.3, dur: 7.6, name: 'FARPOINT', sub: 'where the maps run out', lo: '#1c1a3c', hi: '#04040c', glow: '#ffe2c4', fly: 1, cam: function (t) { var z = -120 + t * 62; return [8 * Math.sin(t * 0.6), 5 * Math.sin(t * 0.9), z, mix(-70, 26, ss(1.5, 6.4, t)), mix(-14, 14, ss(1.5, 6.4, t)), z + 300, 0.55 * Math.sin(t * 0.55)]; } },
    { id: 'gods', ex: 1.18, side: 1.25, dur: 11.4, name: 'LAND OF THE GODS', sub: 'where the mountain is listening', lo: '#5a4058', hi: '#1c2050', glow: '#ffc678', fly: 1, cam: function (t) {
      var z = -26 + t * 57, up = ss(7.6, 11.4, t), y = mix(mix(17, 8.5, ss(-1.4, 1.2, t)), 27, ss(1.3, 3.4, t)) + 52 * ss(4.2, 8.0, t) + 150 * up * up, x = 13 * Math.sin((t - 0.2) * 0.62) * (1 - ss(8, 11, t)) + 26 * ss(5.6, 7.8, t) * (1 - ss(8.4, 11.2, t));
      return [x, y, z, mix(x * 0.35, 0, up), mix(y + 10 + 34 * ss(0.4, 2.6, t) + 26 * ss(4.4, 8, t), 1292, up), mix(z + 150, 2120, up), -0.24 * Math.cos((t - 0.2) * 0.62) * (1 - ss(7.4, 10.6, t))]; } },
    { id: 'city', ex: 1.55, side: -1.3, dur: 18.8, name: cityName(), sub: 'where everybody lands', lo: '#2a2c44', hi: '#0a1024', glow: '#ffd0a0', fly: 1, cam: function (t) { var k = clamp(t / 12.6, 0, 1), e = k < 0 ? 0 : 1 - Math.pow(1 - k, 2.1), z = mix(-700, -31.5, e), y = mix(420, 3.1, Math.pow(e, 0.92)); if (t < 0) { z = -700 + t * 60; y = 420 - t * 6; } var up = clamp((t - 15.7) / 3.1, 0, 1); return [14 * Math.sin(t * 0.5) * (1 - e), y + 150 * up * up * up, z, 0, mix(150, 11.5, ss(0, 0.92, e)) + 14 * ss(13, 15.5, t) + 190 * ss(15.2, 18.4, t) + 150 * up * up * up, mix(120, 60, e), 0.16 * Math.sin(t * 0.6) * (1 - e)]; } },
    // the home screen's sky, exactly as it is at this hour: you come up through it, then the horizon comes down to meet you
    { id: 'home', side: 0, dur: 7.4, lo: '#5a6a9a', hi: '#1c2a56', glow: '#cfe0ff', fly: 1, cam: function () { return [0, 0, 0, 0, 0, 1, 0]; }, p: function (t) { return 0.80 * Math.pow(1 - ss(-1.5, 4.4, t), 1.25); }, q: function (t) { return ss(3.9, 6.6, t); } }
  ].filter(function (s) { return O.has(s.id) || (s.id === 'home' && OASIS.livingSky); });
  var LINES = [[0.6, 'Everybody starts somewhere small.', 3.2], [8.2, 'Then one night there is a light where the wall should be.', 4.4], [23.2, 'Every world you will ever stand on is one strip of land with one side.', 4.8], [38.6, 'It kept going long before you. It is going now.', 4.2], [54.4, 'Some places will need you.', 3.2], [58.2, 'Some have never heard of you. Yet.', 3.2], [67.2, 'One was here before all of them. It has been expecting you.', 4.8], [84.4, 'Come down. There are people here.', 4.2], [94.4, 'Every one of them is yours. This is where you come home.', 4.4]];

  /* ---------------------------------------------------------------- stage */
  var canvas = $('#view'), stage = K.Stage(canvas, { near: 0.05, far: 100, cull: false }), R = stage.renderer, quad = new THREE.PlaneGeometry(2, 2), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  SHOTS.forEach(function (s) { s.mat = s.id === 'home' ? homeSky() : O.material(s.id); s.mesh = new THREE.Mesh(quad, s.mat); s.mesh.frustumCulled = false; s.mesh.visible = s.id === 'room'; stage.scene.add(s.mesh); });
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
    u.uRes.value.set(W, H); u.uCP.value.copy(e0); u.uCM.value.set(rt.x, up.x, f.x, rt.y, up.y, f.y, rt.z, up.z, f.z); u.uT.value = Math.max(0, t + 3); if (mask) u.uMask.value.set(mask.x, mask.y, mask.z); else u.uMask.value.set(0, 0, 0); u.uP.value.set(s.id === 'room' ? roomGlow : s.q ? s.q(t) : 0, s.p ? s.p(t, c) : 0, 0); u.uFov.value = fovK;
    SHOTS.forEach(function (o) { o.mesh.visible = o === s; }); R.setRenderTarget(target); R.render(stage.scene, flat); R.setRenderTarget(null); return c;
  }

  /* ---------------------------------------------------------------- the traveller */
  var bankP = 0, roll = 0, hx = 0, hy = 0, lastC = null, FLY = { hips: [1.28, 0, 0], chest: [0.12, 0, 0], head: [-0.95, 0, 0], armL: [0.55, 0, 0.62], foreL: [-0.18, 0, 0], armR: [0.55, 0, -0.62], foreR: [-0.18, 0, 0], legL: [0.16, 0, 0.05], shinL: [0.22, 0, 0], legR: [0.02, 0, -0.05], shinR: [0.42, 0, 0], y: 0 };
  function heroStep(s, t, dt, c) {
    var on = !!s.fly && !(s.id === 'aether' && t < 0.25); hero.root.visible = on; if (!on) return; var leap = s.id === 'city' ? ss(15.75, 16.7, t) : 0, land = s.id === 'city' ? ss(9.4, 12.4, t) * (1 - leap) : 0, dn = s.id === 'city' ? ss(12.3, 13, t) * (1 - ss(15.6, 16.0, t)) : 0, far = s.id === 'home' ? ss(0.5, 4.3, t) : 0; if (far > 0.985) { hero.root.visible = false; return; }
    roll += (clamp((c[6] || 0) * 1.5, -0.8, 0.8) - roll) * Math.min(1, dt * 3); hx += ((s.side || 0) * (1 - land) - (c[6] || 0) * 1.1 + Math.sin(g.t * 0.9) * 0.10 - hx) * Math.min(1, dt * 2.2); hy = Math.sin(g.t * 1.3) * 0.06; var up0 = s.id === 'aether' ? 1 - ss(0.2, 2.4, t) : 0;
    var z = mix(-4.9, -6.2, land), y = mix(-1.05, -2.62, land) - up0 * 2.6 + hy * (1 - land); if (s.id === 'city') y += 1.5 * leap * (1 - ss(16.9, 18.4, t)) - 0.30 * ss(15.25, 15.6, t) * (1 - ss(15.62, 15.85, t)); if (far) { z = -4.9 - 50 * Math.pow(far, 1.7); y = mix(-1.05 + hy, -z * 0.0225, ss(0, 0.8, far)); } hero.root.position.set((hx * (1 - land) - 1.5 * land) * (1 - far), y, z + up0 * 2.4); hero.root.rotation.set(0, PI + roll * 0.25, 0); hero.root.rotateZ(roll);
    var P = {}; for (var k in FLY) { var a = FLY[k], b = US.poses.air(0)[k] || [0, 0, 0], d = US.poses.idle(g.t)[k] || [0, 0, 0]; if (k === 'y') { P.y = mix(0, dn > 0 ? -0.34 * (1 - ss(12.9, 14, t)) : 0, land); continue; } P[k] = [0, 1, 2].map(function (i) { return mix(mix(a[i], b[i] * 0.8, land), d[i], dn); }); if (!dn || k !== 'legL') { var w = Math.sin(g.t * 5 + (k.charCodeAt(k.length - 1) % 7)) * 0.05 * (1 - dn); P[k][0] += w; } } hero.pose(P, 9, dt);
    hero.mat.uniforms.uSway.value = mix(mix(0.10 + 0.05 * Math.sin(g.t * 1.7) + Math.abs(roll) * 0.10, 0.9, land), 0.10, dn); hero.b.sword.visible = false;
    // light from the place you are in, turned into camera space
    var S = { aether: [0.42, 0.30, 0.857], ocean: [-0.18, 0.13, 0.975], desert: [0.52, 0.27, 0.81], wilds: [-0.55, 0.24, 0.80], crown: [-0.62, 0.20, 0.758], war: [0.50, 0.17, 0.85], space: [-0.83, 0.36, -0.42], gods: [-0.52, 0.24, -0.82], city: [-0.2, 0.5, 0.84], home: [0.3, 0.45, 0.84] }[s.id]; e0.set(S[0], S[1], S[2]); G.uSun.value.set(e0.dot(rt), e0.dot(up), -e0.dot(f)).normalize(); var kk = Math.min(1, dt * 4); G.uLo.value.lerp(s.cLo, kk); G.uHi.value.lerp(s.cHi, kk); G.uGlow.value.lerp(s.cGl, kk);
  }
  SHOTS.forEach(function (s) { s.cLo = new THREE.Color(s.lo).convertSRGBToLinear(); s.cHi = new THREE.Color(s.hi).convertSRGBToLinear(); s.cGl = new THREE.Color(s.glow).convertSRGBToLinear(); });

  /* ---------------------------------------------------------------- the score: one phrase that keeps gaining people */
  var CH = [[146.8, 220, 277.2, 329.6], [123.5, 185, 246.9, 293.7], [98, 196, 246.9, 370], [110, 220, 277.2, 330]], MEL = [587.3, 554.4, 440, 0, 493.9, 587.3, 740, 0, 740, 659.3, 587.3, 493.9, 554.4, 0, 659.3, 0], bi = 0, nextBeat = 0, BEAT = 60 / 108 / 2, wind = A.loop({ type: 'bandpass', vol: 0.35, freq: 600, q: 0.6, lfo: 0.2, bus: 'amb' }), rain = A.loop({ type: 'highpass', vol: 0.10, freq: 2600, q: 0.3, bus: 'amb' });
  function score() {
    if (!A.ready || g.t < nextBeat) return; if (g.t - nextBeat > 0.5) nextBeat = g.t; nextBeat += BEAT; var n = g.i, b = bi % 16, bar = (bi >> 4) % 4, c = CH[bar], M = { bus: 'music' }; bi++; if (n < 1) { if (b === 0) A.tone(c[1], 4.6, { type: 'sine', vol: 0.05, attack: 1.2, bus: 'music' }); return; }
    if (SHOTS[n].id === 'home') return; if (SHOTS[n].id === 'city' && g.st > 13.2) { if (b === 0) c.forEach(function (x, j) { A.tone(x, 4.9, { type: 'triangle', vol: 0.030, attack: 1.0, bus: 'music', pan: (j - 1.5) * 0.4 }); }); if (b % 4 === 0) A.tone(c[(b / 4) % 4] * 4, 0.9, { type: 'sine', vol: 0.022, bus: 'music', pan: Math.sin(b) * 0.6 }); return; }
    if (SHOTS[n].id === 'gods') { if (b % 8 === 0) A.tone(73.4, 2.6, { type: 'sine', vol: 0.12, attack: 0.05, bus: 'music' }); var loud = g.st > 4.2 ? 1 : 0.45, dh = 'D..tD.t.D.tkD.tk'.charAt(b); if (dh === 'D') { A.tone(92, 0.42, { type: 'sine', vol: 0.36 * loud, slide: 44, bus: 'music' }); A.noise(0.10, { type: 'lowpass', freq: 420, vol: 0.22 * loud, bus: 'music' }); } else if (dh !== '.') { A.tone(dh === 't' ? 392 : 330, 0.12, { type: 'triangle', vol: 0.09 * loud, slide: 300, bus: 'music', pan: 0.3 }); A.noise(0.05, { type: 'bandpass', freq: 2100, vol: 0.12 * loud, bus: 'music', pan: 0.3 }); } }
    if (b === 0) c.forEach(function (x, j) { A.tone(x, 4.9, { type: j ? 'triangle' : 'sawtooth', vol: (j ? 0.035 : 0.018) + n * 0.002, attack: 0.5, bus: 'music', pan: (j - 1.5) * 0.4 }); A.tone(x * 2.004, 4.9, { type: 'sine', vol: 0.018, attack: 0.9, bus: 'music' }); });
    if (n > 1 || b % 2 === 0) A.tone(c[b % 4] * (b % 8 > 3 ? 4 : 2), 0.32, { type: 'triangle', vol: 0.022 + (b % 4 ? 0 : 0.012), bus: 'music', pan: Math.sin(b) * 0.6 });
    if (n > 1 && b % 4 === 0) A.tone(c[0] / 2, 0.5, { type: 'sine', vol: 0.20, bus: 'music' }); if (n > 2 && (b === 0 || b === 6 || b === 10)) { A.tone(68, 0.4, { type: 'sine', vol: 0.32, slide: 36, bus: 'music' }); A.noise(0.18, { type: 'lowpass', freq: 240, vol: 0.18, bus: 'music' }); } if (n > 3 && b % 8 === 4) A.noise(0.22, { type: 'bandpass', freq: 1500, vol: 0.10, bus: 'music' });
    if (n > 1 && (n !== 7) && (bi >> 4) % 2 === 1 || n > 4) { var m = MEL[b]; if (m) { A.tone(m, 0.62, { type: 'triangle', vol: 0.055, attack: 0.03, bus: 'music' }); if (n > 5) A.tone(m * 2, 0.5, { type: 'sine', vol: 0.03, attack: 0.03, bus: 'music' }); if (n > 7) A.tone(m / 2, 0.7, { type: 'sawtooth', vol: 0.018, attack: 0.04, bus: 'music' }); } } }
  // LAND OF THE GODS: a conch across the water, bronze bells, two-handed drums, and a choir once the mountain answers
  function bell(f, v, d, pan) { [[1, 1, 5], [2.01, .55, 3.6], [2.74, .36, 2.6], [4.07, .20, 1.7], [5.43, .12, 1.1]].forEach(function (h) { A.tone(f * h[0], h[2], { type: 'sine', vol: v * h[1], attack: 0.004, delay: d || 0, pan: pan || 0, bus: 'music' }); }); }
  function conch(f, len, v, d) { [[1, 1], [1.005, .7], [2, .5], [3, .26], [4, .10]].forEach(function (h) { A.tone(f * h[0] * 0.94, 0.5, { type: 'sine', vol: v * h[1] * 0.6, slide: f * h[0], attack: 0.25, delay: d, bus: 'music' }); A.tone(f * h[0], len, { type: 'sine', vol: v * h[1], attack: 0.35, delay: d + 0.3, bus: 'music' }); }); A.noise(len, { type: 'bandpass', freq: f * 3, q: 2.5, vol: v * 0.35, attack: 0.3, delay: d, bus: 'music' }); }
  function kindle() { conch(220, 3.0, 0.075, 0); [587.3, 740, 880, 1174.7].forEach(function (x, i) { bell(x, 0.020, 0.5 + i * 0.34, (i % 2 ? 1 : -1) * 0.5); }); A.noise(3.4, { type: 'bandpass', freq: 260, slide: 2600, vol: 0.12, attack: 2.6, q: 0.8 }); }
  function answer() { flash = 0.42; A.tone(48, 3.2, { type: 'sine', vol: 0.62, slide: 27 }); A.noise(2.6, { type: 'lowpass', freq: 900, slide: 70, vol: 0.42 }); bell(146.8, 0.13, 0); bell(293.7, 0.06, 0.06, 0.4); conch(293.7, 3.6, 0.07, 0.1); [293.7, 370, 440, 587.3, 740, 880].forEach(function (x, i) { [0.996, 1.004].forEach(function (k) { A.tone(x * k, 6.4, { type: 'triangle', vol: 0.020, attack: 0.9, pan: (i - 2.5) * 0.28, bus: 'music' }); }); }); }
  // home: no drums. One long open chord, and a small bell for each world that will be waiting there
  function homecoming() { [73.4, 146.8, 220, 293.7, 370, 440, 659.3].forEach(function (x, i) { [0.997, 1.003].forEach(function (k) { A.tone(x * k, 8.4, { type: i < 2 ? 'sine' : 'triangle', vol: i < 2 ? 0.075 : 0.020, attack: 1.4, pan: (i - 3) * 0.2 }); }); }); [587.3, 740, 880, 1108.7, 1174.7, 1480, 1760, 2217.5, 2349.3].forEach(function (x, i) { bell(x, 0.013, 1.0 + i * 0.36, Math.sin(i * 2.4) * 0.7); }); A.noise(5, { type: 'bandpass', freq: 900, slide: 300, vol: 0.05, attack: 1.2, q: 0.5 }); }
  function alight() { bell(293.7, 0.10, 0); bell(587.3, 0.05, 0.12, -0.3); bell(880, 0.03, 0.3, 0.3); A.tone(146.8, 5, { type: 'sine', vol: 0.14, attack: 0.6 }); }
  function riser() { A.noise(2.4, { type: 'bandpass', freq: 200, slide: 4200, vol: 0.13, attack: 2.0, q: 1.4 }); A.tone(110, 2.4, { type: 'sine', vol: 0.10, slide: 440, attack: 1.9 }); }
  function boom() { A.tone(62, 1.6, { type: 'sine', vol: 0.6, slide: 24 }); A.noise(1.1, { type: 'lowpass', freq: 700, slide: 90, vol: 0.4 }); [880, 1318, 1760].forEach(function (x, i) { A.tone(x, 1.4, { type: 'sine', vol: 0.03, delay: i * 0.05 }); }); }

  /* ---------------------------------------------------------------- the run */
  var g = O.g = { t: 0, i: 0, st: 0, go: false, ready: false, over: false, cue: 0 }, roomGlow = 0, fovK = 0.75, OPEN = 2.7, risen = -1, flash = 0, lineT = 0, blur = 0, gc = new V();
  SHOTS.forEach(function (s) { if (s.id === 'gods') s.cues = [[0.35, kindle], [4.2, answer]]; if (s.id === 'home') s.cues = [[4.5, alight]]; });
  function total(i) { var s = 0; for (var k = 0; k < i; k++) s += SHOTS[k].dur; return s; }
  function text(sel, on, a, b) { var el = $(sel); if (on) { if (b != null) { el.querySelector('b').textContent = a; el.querySelector('span').textContent = b; } else if (a != null) el.textContent = a; } el.classList.toggle('on', on); }
  function nextI() { if (g.nx > g.i) return g.nx; for (var k = g.i + 1; k < SHOTS.length; k++) if (SHOTS[k].ready) return k; return g.i + 1; }
  function step(dt) {
    g.t += dt; var s = SHOTS[g.i], ni = nextI(), n = SHOTS[ni]; if (g.go) g.st += dt; var t = g.go ? g.st : Math.sin(g.t * 0.25) * 0.05, left = s.dur - t, rr = 0; G.uT.value = g.t; flash = Math.max(0, flash - dt * 1.7);
    if (g.go && n && left < OPEN) { rr = Math.max(0, 0.155 / Math.max(left, 0.02) - 0.0574); if (risen !== g.i) { risen = g.i; g.nx = ni; riser(); } if (rr > 2.35) { g.i = ni; g.st = t - s.dur; if (n.id === 'home') { homecoming(); flash = 0.40; } else { boom(); flash = 0.55; } rr = 0; s = n; n = SHOTS[nextI()]; t = g.st; g.cue = 0; if (s.name) { text('.op-place', true, s.name, s.sub); setTimeout(function () { text('.op-place', false); }, 3600); } } }
    if (s.cues && s.cues[g.cue] && t > s.cues[g.cue][0]) s.cues[g.cue++][1]();
    roomGlow = s.id === 'room' && g.go ? ss(2.4, 6, t) : 0; var lk = left < OPEN && n ? ss(OPEN, 0, left) : 0; fovK = 0.75 + 0.10 * lk * lk + 0.13 * flash; blur += ((lk * lk * 0.42 + flash * 0.75) * (OASIS.settings.get('reducedMotion') ? 0.3 : 1) - blur) * Math.min(1, dt * 12);
    // where the ring opens: in the window, in the great arch, at the station; elsewhere just ahead
    gc.set(0, s.id === 'room' ? 0.02 : 0.06, rr).multiplyScalar(1); gc.x *= 1 - lk; gc.y *= 1 - lk; gc.z = rr;
    if (rr > 0.004) draw(n, t - s.dur, rtB, gc); cp = draw(s, t, rtA, null); var cu = comp.uniforms; cu.tA.value = rtA.texture; cu.tB.value = rtB.texture; cu.uG.value.set(gc.x, gc.y, rr, 0); cu.uT.value = g.t; cu.uBlur.value = blur; cu.uEx.value.set(s.ex || 1, (n && n.ex) || 1); cu.uFlash.value = flash * 0.35; cu.uC.value.set((n || s).glow).convertSRGBToLinear(); heroStep(s, t, dt, cp);
    wind.set(s.fly ? 0.55 + blur : 0.03, 500 + 500 * blur); rain.set(s.id === 'room' ? 0.8 : s.id === 'wilds' ? 0.5 : 0); if (g.go) score();
    var T = total(g.i) + t; LINES.forEach(function (l) { if (g.go && !l.d && T > l[0]) { l.d = 1; text('.op-line', true, l[1]); clearTimeout(lineT); lineT = setTimeout(function () { text('.op-line', false); }, l[2] * 1000); } });
    if (s.id === 'city') { if (t > 12.35 && !g.hit) { g.hit = true; A.tone(55, 0.7, { type: 'sine', vol: 0.5, slide: 30 }); A.noise(0.3, { type: 'lowpass', freq: 400, vol: 0.3 }); } $('.op-title').classList.toggle('on', t > 12.9 && t < 15.5); }
    if (s.id === 'home') document.body.classList.toggle('home', t > 1.6);
    grade.uTime.value = g.t; C.render(dt); if (g.i === SHOTS.length - 1 && t > s.dur && !g.over) finish(true, t + 3);
  }
  function frame(now) { requestAnimationFrame(frame); var dt = Math.min(0.05, Math.max(0.001, now / 1000 - last)); if (now / 1000 - last < 0.25) adapt(now / 1000 - last); last = now / 1000; if (!O.hold && !freed) step(dt); }

  function begin() { if (g.go || !g.ready) return; g.go = true; g.st = 0; OASIS.store.set('opening.seen', Date.now()); document.body.classList.add('fly'); A.ensure(); nextBeat = g.t; }
  // the last picture goes ahead to the home screen, which opens behind it and lets it fade (OASIS.html, os/js/boot.js)
  function handOver(skyT) { try { var W2 = Math.min(1600, canvas.width), c = document.createElement('canvas'); c.width = W2; c.height = Math.round(W2 * canvas.height / canvas.width); c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height); sessionStorage.setItem('oasis.arrive', JSON.stringify({ at: Date.now(), t: skyT, img: c.toDataURL('image/jpeg', 0.86) })); return true; } catch (e) { return false; } }
  // give the graphics memory back before the next page asks for its own, instead of whenever the browser gets round to it
  var freed = false;
  function freeGpu(keep) {
    if (freed) return; freed = true;
    if (keep) try { var im = document.createElement('div'); im.style.cssText = 'position:fixed;inset:0;z-index:1;background:center/100% 100% no-repeat url(' + JSON.parse(sessionStorage.getItem('oasis.arrive')).img + ')'; document.body.appendChild(im); } catch (e) {}
    try { SHOTS.forEach(function (s) { s.mat.dispose(); }); [rtA, rtB, C.renderTarget1, C.renderTarget2].forEach(function (t) { t.dispose(); }); C.passes.forEach(function (p) { if (p.dispose) p.dispose(); }); hero.root.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.material && m.material.dispose) m.material.dispose(); }); R.dispose(); R.forceContextLoss(); } catch (e) {}
  }
  window.addEventListener('pagehide', function () { O.hold = true; freeGpu(); });
  function finish(done, skyT) {
    if (g.over) return; g.over = true; OASIS.store.set('opening.seen', Date.now()); try { sessionStorage.setItem('oasis.returning', '1'); } catch (e) {}
    if (done && handOver(skyT)) { O.hold = true; freeGpu(true); location.href = back; return; }
    var F = $('.op-fade'); F.style.transition = 'opacity 1s'; F.style.background = '#000'; F.style.opacity = 1; setTimeout(function () { O.hold = true; freeGpu(); location.href = back; }, 1050);
  }
  O.begin = begin; O.finish = finish; O.step = step; O.shots = SHOTS; O.size = function (k) { O.fixed = true; scale = k; size(); };
  $('.op-skip').addEventListener('click', function (e) { e.stopPropagation(); finish(false); });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape') return finish(false); if (/^F\d+$|Tab|Shift|Control|Alt|Meta/.test(e.key) || e.target === $('.op-skip')) return; begin(); }); canvas.addEventListener('pointerdown', begin);

  // the room first, on its own; the other worlds are built side by side while you look around it
  var go = $('.op-go'), room = SHOTS[0]; size(); last = performance.now() / 1000;
  setTimeout(function () {
    step(0.016); $('.op-fade').style.transition = 'opacity 2.4s'; $('.op-fade').style.opacity = 0; requestAnimationFrame(frame); go.textContent = 'Opening the worlds';
    setTimeout(function () {
      // three or four at a time, in the order they are needed. You can leave once the first worlds, the city and home are
      // built; a world that is still not ready when its turn comes is passed by rather than waited for
      var L = SHOTS.length, order = [SHOTS[1], SHOTS[L - 2], SHOTS[L - 1]].concat(SHOTS.slice(2, L - 2)), at = 0, done = 0, NEED = 6; hero.root.visible = true;
      function more() {
        if (at >= order.length) return; var s = order[at++], old = SHOTS.map(function (x) { return x.mesh.visible; }); SHOTS.forEach(function (x) { x.mesh.visible = x === s; });
        stage.prepare(null, { only: [s.mesh] }).then(ok, ok); SHOTS.forEach(function (x, k) { x.mesh.visible = old[k]; });
        function ok() { s.ready = true; done++; more(); if (g.go) return; if (done >= order.length || (done >= NEED && performance.now() - t0 > 14000 && SHOTS[1].ready && SHOTS[L - 1].ready && SHOTS[L - 2].ready)) { g.ready = true; go.textContent = 'Press any key'; go.classList.add('ready'); } else go.textContent = 'Opening the worlds, ' + done + ' of ' + order.length; }
      }
      var t0 = performance.now(); for (var c = 0; c < 4; c++) more();
    }, 900);
  }, 60);
})(window.OASIS, window.US, window.OPENING);
