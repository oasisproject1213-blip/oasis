/* =====================================================================================
   OASIS STAGE  ·  one WebGL renderer for the whole OS shell
   - live wallpaper (one full-screen shader, several themes)
   - optional bloom (Settings › Graphics)
   - frame loop that pauses when the window is hidden, and adapts resolution if frames get slow
   ===================================================================================== */
(function (OASIS) {
  'use strict';

  var WALLPAPERS = OASIS.WALLPAPERS = [
    { id: 'prism',   name: 'Prism Silk',   mode: 0, price: 0 },
    { id: 'space',   name: 'Deep Space',   mode: 1, price: 0 },
    { id: 'rain',    name: 'Neon Rain',    mode: 2, price: 150 },
    { id: 'horizon', name: 'Horizon Grid', mode: 3, price: 300 },
    { id: 'aurora',  name: 'Aurora',       mode: 4, price: 200 }
  ];


  /* ---------------------------------------------------------------- THE LIVING SKY (mode 5)
     Follows the real clock (India Standard Time by default): sunrise 06:00, noon high sun, sunset 18:00,
     then a majestic night: milky way, twinkling stars, a cratered moon with its silver path on the sea,
     the odd shooting star. Golden hour paints the clouds orange and pink.
     uSun = (elevation -1..1, progress 0..1 east->west), uMoon the same for the moon, uFlags = clouds, stars, shooting, islands */
  var SKY_FN = [
    'uniform vec2 uSun; uniform vec2 uMoon; uniform vec4 uFlags;',
    'vec3 livingSky(vec2 uv, vec2 p, float t){',
    '  float asp = uRes.x/uRes.y, hz = 0.34, e = uSun.x;',
    '  float day = smoothstep(-0.1, 0.28, e), gold = exp(-pow((e-0.02)/0.15, 2.0)), night = 1.0 - smoothstep(-0.22, 0.03, e);',
    '  vec2 sunPos = vec2(mix(0.06, 0.94, uSun.y), hz + e*0.5);',
    '  vec2 moonPos = vec2(mix(0.08, 0.92, uMoon.y), hz + uMoon.x*0.46);',
    '  float y = clamp((uv.y - hz)/(1.0 - hz), 0.0, 1.0);',
    '  vec3 dayZ = vec3(0.06,0.24,0.66), dayH = vec3(0.55,0.76,0.96);',
    '  vec3 golZ = vec3(0.13,0.12,0.36), golH = vec3(1.0,0.5,0.2);',
    '  vec3 nZ = vec3(0.003,0.006,0.022), nH = vec3(0.02,0.04,0.1);',
    '  vec3 dayC = mix(dayH, dayZ, pow(y, 0.5));',
    '  vec3 golC = mix(golH, golZ, pow(y, 0.38)); golC = mix(golC, vec3(0.96,0.36,0.5), exp(-pow((y-0.2)/0.13, 2.0))*0.55);',
    '  vec3 nC = mix(nH, nZ, pow(y, 0.45));',
    '  vec3 col = mix(nC, dayC, day); col = mix(col, golC, gold*0.85);',
    '  vec3 horizonC = mix(mix(nH, dayH, day), golH, gold*0.85);',
    '  vec3 sunCol = mix(vec3(1.0,0.42,0.12), vec3(1.0,0.95,0.86), smoothstep(0.0, 0.4, e));',
    '  float sunUp = smoothstep(-0.12, 0.02, e);',
    '  vec2 ds = (uv - sunPos)*vec2(asp, 1.0); float dsun = length(ds);',
    // the night sky
    '  if (night > 0.001) {',
    '    float sv = smoothstep(0.0, 0.12, y) * night * uFlags.y;',
    '    vec2 q = vec2(p.x*0.86 + p.y*0.5, p.y*0.86 - p.x*0.5 + 0.1);',                          // tilted galactic band
    '    float band = exp(-pow(q.y*3.2 + 0.25*sin(q.x*2.0), 2.0));',
    '    float neb = fbm(q*2.6 + vec2(t*0.003, 0.0)), dust = fbm(q*7.0 + 4.0);',
    '    vec3 mw = mix(vec3(0.28,0.22,0.55), vec3(0.18,0.42,0.62), neb) * band * (0.25 + 0.55*neb);',
    '    mw += vec3(0.9,0.75,0.95) * band * pow(neb, 3.0) * 0.5;',
    '    mw *= 1.0 - band*smoothstep(0.5, 0.72, dust)*0.75;',
    '    col += mw * sv * 0.9;',
    '    vec2 g = floor(uv*uRes/1.6); float s = h21(g);',
    '    float tw = 0.55 + 0.45*sin(t*(1.2 + s*4.0) + s*80.0);',
    '    float st = step(0.9958 - band*0.004, s) * tw;',
    '    vec2 g2 = floor(uv*uRes/7.0); float s2 = h21(g2 + 13.0); vec2 f2 = fract(uv*uRes/7.0) - 0.5;',
    '    float big = step(0.993, s2) * (smoothstep(0.22, 0.0, length(f2)) + 0.35*smoothstep(0.5,0.0,abs(f2.x)*12.0+abs(f2.y)) + 0.35*smoothstep(0.5,0.0,abs(f2.y)*12.0+abs(f2.x))) * (0.7 + 0.3*sin(t*2.0 + s2*50.0));',
    '    col += (vec3(st) + mix(vec3(0.75,0.85,1.0), vec3(1.0,0.85,0.7), fract(s2*7.0)) * big * 1.6) * sv;',
    // shooting stars
    '    if (uFlags.z > 0.5) { for (int k = 0; k < 2; k++) { float fk = float(k); float per = 7.0 + fk*4.0; float id = floor((t + fk*3.1)/per); float ph = fract((t + fk*3.1)/per);',
    '      vec2 a = vec2(h21(vec2(id, 1.0+fk))*0.8 + 0.1, 0.62 + h21(vec2(id, 5.0+fk))*0.33); vec2 dir = normalize(vec2(-0.8 + h21(vec2(id,9.0))*0.4, -0.45));',
    '      float L = ph / 0.18; if (L < 1.0) { vec2 head = a + dir*L*0.35; vec2 rel = (uv - head)*vec2(asp,1.0); vec2 dd = dir*vec2(asp,1.0); dd = normalize(dd);',
    '        float along = dot(rel, -dd), across = length(rel + dd*along);',
    '        float tail = step(0.0, along) * smoothstep(0.16, 0.0, along) * smoothstep(0.0025, 0.0, across);',
    '        col += vec3(0.85,0.92,1.0) * (tail*2.2 + exp(-length(rel)*260.0)*2.5) * (1.0 - L) * sv; } } }',
    '  }',
    // the moon
    '  float moonUp = smoothstep(-0.05, 0.06, uMoon.x) * night;',
    '  vec2 dm = (uv - moonPos)*vec2(asp, 1.0); float dmo = length(dm), MR = 0.036;',
    '  if (moonUp > 0.001) {',
    '    float disk = smoothstep(MR, MR - 0.0025, dmo);',
    '    vec3 n3 = vec3(dm/MR, sqrt(max(0.0, 1.0 - dot(dm/MR, dm/MR))));',
    '    float lit = smoothstep(-0.15, 0.25, dot(n3, normalize(vec3(-0.55, 0.25, 0.8))));',
    '    float maria = smoothstep(0.45, 0.7, fbm(dm*55.0 + 3.0)), craters = fbm(dm*160.0);',
    '    vec3 mc = vec3(0.96, 0.95, 0.9) * (0.82 - maria*0.28 + craters*0.18) * (0.08 + 1.25*lit);',
    '    col = mix(col, mc*1.25, disk*moonUp);',
    '    col += vec3(0.55,0.65,0.95) * (exp(-dmo*9.0)*0.22 + exp(-dmo*28.0)*0.25) * moonUp;',
    '  }',
    // the sun
    '  col += sunCol * (0.32*exp(-dsun*2.6) + 0.55*exp(-dsun*12.0)) * sunUp;',
    '  col += mix(sunCol, vec3(1.0), 0.5) * smoothstep(0.042, 0.036, dsun) * 2.4 * sunUp;',
    '  col += vec3(1.0,0.5,0.22) * gold * exp(-abs(uv.y - hz)*8.0) * exp(-abs(uv.x - sunPos.x)*asp*1.6) * 0.75;',
    // clouds
    '  if (uFlags.x > 0.5) {',
    '    float persp = 1.0/(y + 0.18);',
    '    vec2 cq = vec2(p.x*persp*0.55 + t*0.012, persp*1.1);',
    '    float c = fbm(cq*vec2(1.6, 2.4) + fbm(cq*2.2 + t*0.004)*0.8);',
    '    c = smoothstep(0.48, 0.82, c) * smoothstep(0.0, 0.07, y) * (1.0 - smoothstep(0.55, 0.92, y));',
    '    float thick = fbm(cq*4.0 + 7.0);',
    '    vec3 dayCl = mix(vec3(1.0), vec3(0.72,0.76,0.84), thick*0.8);',
    '    vec3 golCl = mix(vec3(1.0,0.62,0.4), vec3(0.6,0.28,0.42), thick) * (0.8 + 0.6*exp(-abs(uv.x - sunPos.x)*asp*1.2));',
    '    vec3 nCl = vec3(0.05,0.07,0.13) + vec3(0.25,0.3,0.42)*exp(-dmo*4.0)*moonUp;',
    '    vec3 cc = mix(nCl, dayCl, day); cc = mix(cc, golCl, gold*0.9);',
    '    cc += sunCol * exp(-dsun*6.0) * 0.6 * sunUp;',                                             // silver lining
    '    col = mix(col, cc, c * mix(0.55, 0.9, day));',
    '  }',
    // distant islands on the horizon
    '  if (uFlags.w > 0.5) {',
    '    float ih = hz + 0.045*smoothstep(0.35, 0.95, fbm(vec2(uv.x*asp*3.0 + 11.0, 1.0)))*smoothstep(0.0,0.1,abs(uv.x - 0.5)) + 0.004*noise(vec2(uv.x*400.0, 0.0));',
    '    if (uv.y > hz && uv.y < ih) col = mix(col, horizonC*mix(0.25, 0.6, day) + vec3(0.02,0.02,0.04), 0.85);',
    '  }',
    // the sea
    '  if (uv.y < hz) {',
    '    float d = hz - uv.y, z = 1.0/(d + 0.012);',
    '    vec2 wp = vec2((uv.x - 0.5)*asp*z*0.9, z*0.9 + t*0.35);',
    '    float w1 = noise(wp*vec2(1.0, 0.6)), w2 = noise(wp*vec2(2.7, 1.5) - t*0.2);',
    '    float waves = w1*0.6 + w2*0.4;',
    '    vec3 deep = mix(vec3(0.004,0.01,0.03), vec3(0.02,0.14,0.3), day); deep = mix(deep, vec3(0.12,0.06,0.12), gold*0.6);',
    '    float fres = exp(-d*9.0);',
    '    vec3 sea = mix(deep, horizonC*0.85, fres*0.85 + waves*0.08);',
    '    float sx = (uv.x - sunPos.x)*asp, path = exp(-pow(sx/(0.02 + d*0.55), 2.0));',
    '    float spark = smoothstep(0.55, 0.85, waves + 0.2*noise(wp*6.0 + t));',
    '    sea += sunCol * path * (0.25 + spark*1.8) * sunUp * smoothstep(0.75, -0.05, e) * 1.1;',
    '    sea += sunCol * path * spark * sunUp * 0.5;',
    '    float mx = (uv.x - moonPos.x)*asp, mpath = exp(-pow(mx/(0.012 + d*0.35), 2.0));',
    '    sea += vec3(0.7,0.78,1.0) * mpath * (0.08 + spark*1.1) * moonUp;',
    '    sea += vec3(1.0) * smoothstep(0.82, 0.95, w2) * 0.05 * day * (1.0 - fres);',
    '    col = sea;',
    '  }',
    '  return col;',
    '}'
  ].join('\n');

  var WALL_FRAG = [
    'precision highp float;',
    'uniform float uTime; uniform float uMode; uniform vec2 uRes; uniform float uVel; uniform float uFade;',
    'varying vec2 vUv;',
    'float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }',
    'float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);',
    '  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }',
    'float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p*=2.03; a*=.5; } return s; }',
    'vec3 spectrum(float x){ return .5+.5*cos(6.28318*(x+vec3(0.,.33,.67))); }',
    'SKY_FN',
    'void main(){',
    '  vec2 uv = vUv; vec2 p = (uv-.5)*vec2(uRes.x/uRes.y,1.);',
    '  float t = uTime; vec3 col = vec3(0.);',
    '  if (uMode < .5) {',
    // PRISM SILK: soft iridescent folds drifting through black (the brand look)
    '    float f = 0.;',
    '    for (int i=0;i<3;i++){ float fi=float(i);',
    '      float y = p.y + .25*sin(p.x*1.6 + t*.12 + fi*2.1) + .12*sin(p.x*3.1 - t*.09 + fi);',
    '      float band = exp(-pow((y - (-.35+fi*.32))*7., 2.));',
    '      col += spectrum(p.x*.35 + t*.03 + fi*.27 + uVel*.4) * band * (.16 - fi*.03); }',
    '    col += vec3(.02,.02,.035);',
    '  } else if (uMode < 1.5) {',
    // DEEP SPACE
    '    vec2 q = p*1.4 + vec2(t*.004,0.);',
    '    float n = fbm(q*1.5 + fbm(q*2.+t*.01));',
    '    col = mix(vec3(.01,.01,.03), vec3(.18,.06,.32), smoothstep(.35,.9,n));',
    '    col += vec3(.05,.18,.35)*smoothstep(.55,1.,fbm(q*3.-3.))*.7;',
    '    vec2 g = floor(uv*uRes/2.); float s = h21(g); float tw = .6+.4*sin(t*2.+s*40.);',
    '    col += vec3(1.)*step(.9975,s)*tw;',
    '  } else if (uMode < 2.5) {',
    // NEON RAIN
    '    col = mix(vec3(.02,.01,.06), vec3(.16,.03,.2), uv.y*.2 + (1.-uv.y)*.9*.4);',
    '    for (int i=0;i<10;i++){ float fi=float(i); vec2 c=vec2(h21(vec2(fi,1.)), h21(vec2(fi,7.)));',
    '      c.x = fract(c.x + t*.006*(fi+1.)); vec3 bc = fi<5. ? vec3(.2,.9,1.) : vec3(1.,.25,.8);',
    '      col += bc * .035 / (length((uv-c)*vec2(uRes.x/uRes.y,1.))*6.+.06); }',
    '    vec2 rp = vec2(uv.x*uRes.x/uRes.y*90., uv.y*3. + t*2.2);',
    '    float col_id = floor(rp.x); float r = h21(vec2(col_id, 3.));',
    '    float drop = fract(rp.y + r*10.); drop = smoothstep(.0,.02,drop)*smoothstep(.12,.02,drop);',
    '    col += vec3(.45,.6,.9)*drop*step(.6,r)*.22;',
    '  } else if (uMode < 3.5) {',
    // HORIZON GRID
    '    float hz = .42; vec3 sky = mix(vec3(.25,.05,.35), vec3(.02,.01,.05), smoothstep(hz, 1., uv.y));',
    '    vec2 sc = vec2(.5, hz+.13); float d = length((uv-sc)*vec2(uRes.x/uRes.y,1.));',
    '    float sun = smoothstep(.2,.19,d) * step(.0, sin((uv.y-sc.y)*120. - t) + (uv.y-hz)*14.);',
    '    sky += mix(vec3(1.,.3,.55), vec3(1.,.85,.3), smoothstep(hz, hz+.25, uv.y)) * sun;',
    '    sky += vec3(1.,.3,.6)*.25*exp(-d*5.);',
    '    if (uv.y < hz) { float z = 1./(hz-uv.y+.001); vec2 gp = vec2((uv.x-.5)*z*1.2, z + t*1.5);',
    '      vec2 gl = abs(fract(gp)-.5); float line = smoothstep(.05,.0,min(gl.x,gl.y)/fwidthFallback(z));',
    '      col = mix(vec3(.03,.0,.06), vec3(.95,.25,.85), line*clamp(1.-z*.03,0.,1.)) + vec3(.3,.05,.3)*exp(-(hz-uv.y)*8.); }',
    '    else col = sky;',
    '  } else if (uMode > 4.5) {',
    '    col = livingSky(uv, p, t);',
    '  } else {',
    // AURORA
    '    col = mix(vec3(.0,.02,.05), vec3(.02,.05,.12), uv.y);',
    '    for (int i=0;i<3;i++){ float fi=float(i);',
    '      float x = p.x*1.2 + fi*1.7; float curtain = fbm(vec2(x*1.3, t*.05+fi));',
    '      float y0 = .15 + .25*curtain - fi*.12; float a = smoothstep(y0-.02, y0+.35, p.y) * smoothstep(y0+.6, y0+.2, p.y);',
    '      col += mix(vec3(.1,1.,.6), vec3(.6,.3,1.), fi*.5 + curtain*.3) * a * (.35 - fi*.08) * (.6+.4*sin(x*8.+t*.4)); }',
    '    vec2 g = floor(uv*uRes/2.); col += step(.998, h21(g))*.8;',
    '  }',
    '  col *= 1. - (uMode > 4.5 ? .16 : .35)*length(uv-.5);',                                  // vignette
    '  col += (h21(uv*uRes + t) - .5) * .015;',                         // film grain kills banding
    '  gl_FragColor = vec4(col * uFade, 1.);',
    '}'
  ].join('\n').replace('fwidthFallback(z)', '(z*0.02+0.02)').replace('SKY_FN', SKY_FN);

  OASIS.Stage = function (canvas) {
    var tier = OASIS.deviceTier();
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: tier !== 'low', alpha: false, powerPreference: 'high-performance' });
    var maxDpr = tier === 'high' ? 2 : tier === 'balanced' ? 1.5 : 1;
    var dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 1);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);

    // wallpaper: a full-screen quad drawn first, without depth
    var wallMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uMode: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uVel: { value: 0 }, uFade: { value: 1 },
        uSun: { value: new THREE.Vector2(0.5, 0.5) }, uMoon: { value: new THREE.Vector2(-1, 0.5) }, uFlags: { value: new THREE.Vector4(1, 1, 1, 1) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.999, 1.); }',
      fragmentShader: WALL_FRAG, depthTest: false, depthWrite: false
    });
    var wall = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), wallMat);
    wall.frustumCulled = false; wall.renderOrder = -10;
    scene.add(wall);

    var composer = null, bloom = null;
    function setupPost() {
      composer = null;
      if (OASIS.deviceTier() === 'low' || !THREE.EffectComposer || !THREE.UnrealBloomPass) return;
      // 4x MSAA render target (WebGL2): the post chain otherwise renders without anti-aliasing,
      // which is what made the Möbius edges look jagged and "degraded".
      var rt;
      if (renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget) {
        var sz = renderer.getDrawingBufferSize(new THREE.Vector2());
        rt = new THREE.WebGLMultisampleRenderTarget(sz.x, sz.y, { format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
        rt.samples = OASIS.deviceTier() === 'high' ? 8 : 4;
      }
      composer = new THREE.EffectComposer(renderer, rt);
      composer.addPass(new THREE.RenderPass(scene, camera));
      bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.6, 0.72);
      composer.addPass(bloom);
      applyBloom();
    }
    function applyBloom() {
      if (!bloom) return;
      bloom.enabled = OASIS.settings.get('bloom') !== false;
      var k = OASIS.settings.get('bloomStrength'); k = k == null ? 1 : k;
      bloom.strength = 0.38 * k * (1 - skyDay * 0.55);   // gentle: the dock should glow, not glare
      bloom.threshold = 0.8 + skyDay * 0.18;       // a bright day sky must not glow like neon
    }
    var skyDay = 0;
    setupPost();

    /* living sky state: computed from the clock, eased so mode switches glide */
    var SKY_PRESET = { day: 10.5 * 60, sunrise: 6 * 60 + 14, sunset: 17 * 60 + 46, night: 21 * 60 + 40 };
    function skyMinutes() {
      var mode = OASIS.settings.get('skyMode');
      if (SKY_PRESET[mode] != null) return SKY_PRESET[mode];
      var d = new Date();
      if (OASIS.settings.get('skyClock') === 'local') return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
      return ((d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60) + 330) % 1440;   // IST = UTC+5:30
    }
    OASIS.skyInfo = function () {   // used by the calendar and the greeting
      var m = skyMinutes(), e = Math.sin(Math.PI * (m - 360) / 720);
      return { minutes: m, elevation: e, phase: e > 0.3 ? 'day' : e > -0.12 ? (m < 720 ? 'sunrise' : 'sunset') : 'night' };
    };
    var skyGoal = { se: 0, sp: 0, me: 0, mp: 0 }, skyCur = null;
    function skyTarget() {
      var m = skyMinutes();
      skyGoal.se = Math.sin(Math.PI * (m - 360) / 720);
      skyGoal.sp = OASIS.util.clamp((m - 360) / 720, -0.1, 1.1);
      var mm = (m - 1080 + 1440) % 1440;
      skyGoal.me = Math.sin(Math.PI * mm / 720);
      skyGoal.mp = OASIS.util.clamp(mm / 720, -0.1, 1.1);
      if (!skyCur) skyCur = Object.assign({}, skyGoal);
    }
    skyTarget(); setInterval(skyTarget, 5000);

    var api = {
      bloomBoost: 0, _bb: 0,
      renderer: renderer, scene: scene, camera: camera, wallMat: wallMat,
      updaters: [], paused: false, scale: 1,
      setWallpaper: function (id) {
        if (OASIS.settings.get('skyMode') !== 'off') { wallMat.uniforms.uMode.value = 5; return; }
        var w = WALLPAPERS.find(function (x) { return x.id === id; }) || WALLPAPERS[0]; wallMat.uniforms.uMode.value = w.mode;
      },
      skyDay: function () { return skyDay; },
      resize: function () {
        var w = window.innerWidth, h = window.innerHeight;
        renderer.setPixelRatio(dpr * api.scale);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        wallMat.uniforms.uRes.value.set(w * dpr * api.scale, h * dpr * api.scale);
        if (composer) { composer.setPixelRatio ? composer.setPixelRatio(dpr * api.scale) : 0; composer.setSize(w, h); }
        OASIS.emit('resize', { w: w, h: h });
      }
    };
    api.setWallpaper(OASIS.settings.get('wallpaper'));
    OASIS.on('settings', function (s) {
      if (s.key === 'wallpaper' || s.key === 'skyMode' || s.key === '*') { api.setWallpaper(OASIS.settings.get('wallpaper')); skyTarget(); }
      if (s.key === 'skyClock') skyTarget();
      if (/^bloom/.test(s.key)) applyBloom();
      if (s.key === 'quality' || s.key === '*') { tier = OASIS.deviceTier(); maxDpr = tier === 'high' ? 2 : tier === 'balanced' ? 1.5 : 1; dpr = Math.min(window.devicePixelRatio || 1, maxDpr); setupPost(); api.resize(); }
    });
    window.addEventListener('resize', api.resize);
    api.resize();

    // frame loop with adaptive resolution (keeps it smooth on weaker GPUs)
    var last = performance.now(), slow = 0, fast = 0, elapsed = 0;
    function frame(now) {
      requestAnimationFrame(frame);
      if (api.paused || document.hidden) { last = now; return; }
      var dt = Math.min(0.05, (now - last) / 1000); last = now; elapsed += dt;
      wallMat.uniforms.uTime.value = OASIS.settings.get('reducedMotion') ? 0 : elapsed;
      // sky easing (about 2 s to glide from one time of day to another)
      var U2 = wallMat.uniforms, S = OASIS.settings, isSky = U2.uMode.value > 4.5;
      if (skyCur) {
        ['se', 'sp', 'me', 'mp'].forEach(function (k) { skyCur[k] = OASIS.util.damp(skyCur[k], skyGoal[k], 1.6, dt); });
        U2.uSun.value.set(skyCur.se, skyCur.sp); U2.uMoon.value.set(skyCur.me, skyCur.mp);
        U2.uFlags.value.set(S.get('skyClouds') ? 1 : 0, S.get('skyStars') ? 1 : 0, S.get('skyShooting') ? 1 : 0, S.get('skyIslands') ? 1 : 0);
        var dayNow = isSky ? OASIS.util.clamp((skyCur.se + 0.1) / 0.38, 0, 1) : 0;
        if (Math.abs(dayNow - skyDay) > 0.01) { skyDay = dayNow; applyBloom(); document.documentElement.classList.toggle('sky-bright', skyDay > 0.45); }
      }
      for (var i = 0; i < api.updaters.length; i++) api.updaters[i](dt, elapsed);
      if (bloom && bloom.enabled) { var bb = api.bloomBoost || 0; if (bb !== api._bb) { api._bb = bb; applyBloom(); bloom.strength += bb * 0.5; bloom.threshold = Math.max(0.5, bloom.threshold - bb * 0.08); bloom.radius = 0.6 + bb * 0.2; } }
      if (composer) composer.render(); else renderer.render(scene, camera);
      if (OASIS._capture && OASIS._capture.length) { var url = renderer.domElement.toDataURL('image/png'); OASIS._capture.splice(0).forEach(function (cb) { cb(url); }); }
      // adapt: >24 ms frames for ~1.5 s -> drop render scale; consistently <13 ms -> raise it back
      if (dt > 0.024) { slow++; fast = 0; } else if (dt < 0.013) { fast++; slow = 0; }
      if (slow > 90 && api.scale > 0.75) { api.scale = Math.max(0.75, api.scale - 0.1); slow = 0; api.resize(); }
      if (fast > 240 && api.scale < 1) { api.scale = Math.min(1, api.scale + 0.1); fast = 0; api.resize(); }
    }
    requestAnimationFrame(frame);
    return api;
  };
})(window.OASIS);
