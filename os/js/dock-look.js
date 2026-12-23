/* =====================================================================================
   THE DOCK'S LOOK · the Möbius on the home screen, lit by whatever is behind it
   The band, its travelling colours, its settings and everything it does stay as they are in mobius.js and dock.js.
   This file only decides how light falls on it:
   - The background is reduced to two small soft pictures each time it is drawn. The band reads them as its surroundings:
     it reflects them, is lit by them from above and below, lets some of them through, and its far side fades into them.
   - In the living sky the highlight comes from the real sun or moon, in its real colour.
   - Where there is water (or a mirror floor) below, the band is seen in it.
   Works the same for any wallpaper, because it only ever looks at the finished picture.
   ===================================================================================== */
(function (OASIS) {
  'use strict';

  var VERT = [
    'varying vec3 vN; varying vec3 vView; varying vec2 vUv; varying vec4 vClip;',
    'void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position, 1.0); vView = -mv.xyz; vN = normalMatrix*normal; vClip = projectionMatrix*mv; gl_Position = vClip; }'
  ].join('\n');

  // the surroundings of the band, looked up by direction: level = horizon, up = top of the picture. What lies behind you mirrors what lies ahead
  var AROUND = [
    'uniform sampler2D tNear, tWide; uniform float uHz, uSea; uniform vec3 uKeyDir, uKeyCol, uMean;',
    'varying vec4 vClip;',
    'float lum(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }',
    'vec2 around(vec3 d){ vec2 q = d.xy/(1.0 + abs(d.z)); return vec2(.5 + q.x*.48, uHz + q.y*(q.y > 0.0 ? 1.0 - uHz : uHz)*.97); }'
  ].join('\n');

  var MAIN = [
    'void main(){',
    '  vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;',
    '  vec3 V = normalize(vView);',
    '  float u = vUv.x, av = abs(vUv.y*2.0 - 1.0), T = uTime, wave;',
    // the surface is not flat like glass from a factory: slow swells run along it, so reflections flow with the colours
    '  vec3 S = normalize(N + vec3(sin(u*37.699 - T*.55 + av*2.1), cos(u*50.265 + T*.42 - av*2.6), 0.0)*.055*(1.0 - av*.4));',
    '  float ndv = clamp(abs(dot(S, V)), 0.0, 1.0), fres = pow(1.0 - ndv, 3.0);',
    '  vec3 R = reflect(-V, S); vec2 suv = vClip.xy/vClip.w*.5 + .5;',
    // signature colours: exactly the travelling spectrum of the band, turned by its own hue cycle before any light touches it
    '  vec3 flow = flowCol(u, av, T, wave), film = spectrum(ndv*1.4 + u*2.0 + av*.3 + T*.03 + uHue);',
    '  vec3 b = uMode > .5 ? flow : mix(flow, film, .35);',
    '  b = max(hueRotate(b, uShift), 0.0);',
    '  float metal = step(1.5, uMode);',
    '  vec3 m = uMode < 2.5 ? vec3(.86,.89,.96) : uMode < 3.5 ? vec3(1.,.74,.36) : uTint;',
    '  vec3 pure = b*b; b = mix(b, pure, .45); b = mix(vec3(lum(b)), b, .92); b = mix(mix(b, vec3(1.0), .16 + .3*fres), mix(m, b, .22), metal);',
    // the light there is
    '  float mean = lum(uMean), day = smoothstep(.06, .5, mean);',
    '  vec3 amb = texture2D(tWide, around(S)).rgb; float al = lum(amb);',
    '  vec3 tone = mix(vec3(1.0), amb/max(al, .004), (.34 + .16*day)*(1.0 - .55*metal));  tone = min(tone, vec3(2.2));',
    '  float shade = mix(1.0, clamp(al/max(mean, .01), .35, 1.7), .55);',
    '  float key = max(dot(S, uKeyDir), 0.0);',
    '  vec3 lit = tone*shade*mix(.62, .74, day) + uKeyCol*key*mix(.34, .42, day);',
    // body: coloured glass, thin in the middle and thicker towards its edges. Face on, the picture behind shows through it, bent a little and stained by its colour
    '  vec3 thru = texture2D(tNear, clamp(suv + S.xy*vec2(.035,.05), .002, .998)).rgb;',
    '  vec3 col = b*lit;',
    '  float body = smoothstep(0.0, .85, av);',
    '  float clear = (1.0 - metal)*mix(.62, .22, body)*(.45 + .55*ndv)*(1.0 - uBoost);',
    '  col = mix(col, thru*(b*1.5 + .22) + b*mix(.2, .1, day), clear);',
    // reflections of the real surroundings, sharper than the light above
    '  vec3 seen = texture2D(tNear, around(R)).rgb, soft = texture2D(tWide, around(R)).rgb;',
    '  float F = mix(.2 + .7*fres, .34 + .6*fres, metal);',
    '  vec3 lift = seen + max(seen - soft, 0.0)*1.8; lift += lift*mix(2.6, .4, smoothstep(.02, .4, mean));',   // at night the eye opens up: faint reflections read stronger
    '  if (metal > .5) {',   // polished metal: a bright sky, a dark horizon and the ground below it, with long studio lights
    '    float ch = smoothstep(-.5, -.08, R.y)*(1.0 - smoothstep(-.06, .1, R.y)*.75) + smoothstep(.12, .75, R.y)*1.1;',
    '    col = b*(.16 + .34*ch)*mix(1.0, 1.35, day); b *= 1.12; }',
    '  col = mix(col, lift*mix(vec3(1.0), b*1.25, .3 + .6*metal), F*mix(1.0, .8, day)*(1.0 - .6*uBoost));',
    // long glints that travel along the band, in the colour of the light and not in white
    '  vec3 gl = mix(uKeyCol, tone, .35);',
    '  float sb = smoothstep(.8, .98, sin(R.x*5.0 + R.y*3.0 + T*.22)*.5 + .5), sb2 = smoothstep(.86, .99, sin(R.x*11.0 - R.z*5.0 + u*18.8496 + T*.3)*.5 + .5);',
    '  float rim0 = smoothstep(.8, 1.0, av), sweep = pow(max(0.0, sin(u*12.566 - T*1.1)), 34.0)*(1.0 - av*.5);',
    '  col += (gl*.6 + b*.4)*(sb*.5 + sb2*.32)*(.4 + .6*fres)*(1.0 + metal*1.1) + mix(gl, b, .35)*sweep*(.34 + .5*rim0);',
    '  float kd = max(dot(R, uKeyDir), 0.0);',
    '  col += uKeyCol*(pow(kd, 260.0)*2.6 + pow(kd, 18.0)*.34);',
    // the rim: a fine bright line, coloured, catching more of the light on the side that faces it
    '  float rim = smoothstep(.9, 1.0, av), inner = smoothstep(.55, 1.0, av);',
    '  col += mix(b, gl, .5)*rim*(.5 + .5*key + .2*(1.0 - day)) + b*inner*inner*.2;',
    '  float fore = 1.0 - smoothstep(6.4, 10.2, length(vView)); float g0 = lum(col); col = max(mix(vec3(g0), col, 1.1 + .22*fore*(1.0 - metal)), 0.0)*(1.0 + .06*fore);',   // the near side is the clearest and the richest
    '  col += b*(.1*wave + .06)*(1.0 - day*.5);',
    '  if (uBoost > .001) {',
    '    float pulse = .5 + .5*sin(u*62.8 - T*16.0);',
    '    float spark = step(.985, hh(floor(vUv*vec2(700.0, 22.0)) + floor(T*24.0)));',
    '    vec3 sat = normalize(hueRotate(flow*flow, uShift) + .001)*1.5;',
    '    col = mix(col, sat*(.9 + .7*pulse), uBoost*.5)*(1.0 + uBoost*.5) + sat*uBoost*rim*.9 + vec3(1.0)*uBoost*spark*1.8;',
    '  }',
    '  float pk = max(max(col.r, col.g), col.b); col /= 1.0 + max(pk - .85, 0.0)*.9;',
    '  col *= uGlow;',
    // air: the far side of the ring stands deeper in the scene
    '  float far = smoothstep(9.2, 13.6, length(vView));',
    '  col = mix(col, texture2D(tWide, suv).rgb, far*mix(.26, .42, day)*(1.0 - uBoost));',
    '  gl_FragColor = vec4(max(col, 0.0), uOpacity);',
    '}'
  ].join('\n');

  // the band in the water: its picture turned over at the waterline, broken into the small lights of a moving sea
  var SEA_VERT = [
    'uniform float uLine, uTime; varying vec2 vUv; varying vec4 vClip; varying vec3 vN; varying vec3 vView;',
    'void main(){ vUv = uv; vN = normal; vec4 mv = modelViewMatrix*vec4(position, 1.0); vView = -mv.xyz; vec4 c = projectionMatrix*mv;',
    '  float y = c.y/c.w, l = uLine*2.0 - 1.0, d = max(y - l, 0.0); y = l - d*.62;',
    '  c.y = y*c.w; c.x += c.w*sin(y*46.0 + uTime*1.3)*.012*(1.0 + d); c.z = 0.0; vClip = c; gl_Position = c; }'
  ].join('\n');
  var SEA = [
    'float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f); return mix(mix(hh(i), hh(i + vec2(1,0)), f.x), mix(hh(i + vec2(0,1)), hh(i + vec2(1,1)), f.x), f.y); }',
    'void main(){',
    '  vec2 s = vClip.xy/vClip.w*.5 + .5; float below = (uHz - s.y)/uHz; if (below < 0.0) discard;',
    '  float u = vUv.x, av = abs(vUv.y*2.0 - 1.0), wave; vec3 c = max(hueRotate(flowCol(u, av, uTime, wave), uShift), 0.0); c = c*c;',
    '  float z = 1.0/(below + .05); vec2 q = vec2((s.x - .5)*z*26.0, z*17.0);',
    '  float n = vn(q + vec2(uTime*.35, uTime*.9))*.6 + vn(q*2.3 - vec2(uTime*.5, -uTime*1.4))*.4;',
    '  float glint = mix(.55, smoothstep(.42, .74, n)*1.35, uSea);',
    '  float a = glint*(1.0 - av*av*.75)*smoothstep(0.0, .1, below)*(1.0 - smoothstep(.55, 1.05, below));',
    '  float mean = lum(uMean);',
    '  gl_FragColor = vec4(c*a*mix(.3, .16, smoothstep(.05, .5, mean))*(.6 + .4*uGlow + uBoost)*uOpacity, 1.0);',
    '}'
  ].join('\n');

  /* one material for dock.js, plus the small pictures of the surroundings, kept up to date */
  OASIS.makeDockLook = function (stage) {
    var mat = OASIS.makeMobiusMaterial(), F = mat.fragmentShader, common = F.slice(0, F.indexOf('void main'));
    if (!stage.sky || common.indexOf('flowCol') < 0) return { material: mat };              // no background to look at: the band as it always was
    var U = mat.uniforms, renderer = stage.renderer, sky = stage.wallMat.uniforms;
    function rt(w, h) { return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: false }); }
    var near = rt(128, 72), wide = rt(24, 14);
    U.tNear = { value: near.texture }; U.tWide = { value: wide.texture }; U.uHz = { value: 0.34 }; U.uSea = { value: 1 }; U.uLine = { value: 0.3 };
    U.uKeyDir = { value: new THREE.Vector3(-0.35, 0.85, 0.55).normalize() }; U.uKeyCol = { value: new THREE.Color(1, 1, 1) }; U.uMean = { value: new THREE.Vector3(0.1, 0.1, 0.1) };
    mat.vertexShader = VERT; mat.fragmentShader = common + '\n' + AROUND + '\n' + MAIN;

    var quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, r: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      // 25 soft samples; a single star or lamp must not flicker through the whole band, so each counts only up to a limit
      fragmentShader: 'precision highp float; varying vec2 v; uniform sampler2D t; uniform vec2 r; void main(){ vec3 c = vec3(0.0); float w = 0.0; for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) { vec2 o = vec2(float(i), float(j)); float k = exp(-dot(o, o)*.28); c += min(texture2D(t, clamp(v + o*r, 0.0, 1.0)).rgb, vec3(1.6))*k; w += k; } gl_FragColor = vec4(c/w, 1.0); }' }));
    quad.frustumCulled = false; var qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); qs.add(quad);
    function reduce(from, to, rx, ry) { quad.material.uniforms.t.value = from; quad.material.uniforms.r.value.set(rx, ry); renderer.setRenderTarget(to); renderer.render(qs, qc); }

    // how bright and what colour the scene is, worked out from the clock or the wallpaper (reading pixels back would make the picture wait)
    var MEAN = { 0: [0.10, 0.07, 0.16], 1: [0.03, 0.03, 0.07], 2: [0.12, 0.05, 0.16], 3: [0.14, 0.05, 0.16], 4: [0.03, 0.08, 0.10] };
    var KEY = { 0: [0.95, 0.86, 1.0], 1: [0.78, 0.84, 1.0], 2: [0.62, 0.88, 1.0], 3: [1.0, 0.66, 0.5], 4: [0.6, 1.0, 0.82] };
    var C = OASIS.util.clamp, L = OASIS.util.lerp, mean = [0.1, 0.1, 0.1], key = [1, 1, 1], dir = new THREE.Vector3(), first = true, n = 0;
    function mix3(o, a, b, k) { for (var i = 0; i < 3; i++) o[i] = L(a[i], b[i], k); return o; }
    var m0 = [0, 0, 0], k0 = [0, 0, 0];
    function lightNow(dt) {
      var mode = Math.round(sky.uMode.value);
      if (mode > 4) {
        var e = sky.uSun.value.x, day = C((e + 0.1) / 0.38, 0, 1), gold = Math.exp(-Math.pow((e - 0.02) / 0.15, 2)), up = e > -0.06;
        mix3(m0, [0.035, 0.04, 0.085], [0.42, 0.52, 0.66], day); mix3(m0, m0, [0.42, 0.24, 0.22], gold * 0.75);
        var cover = C(sky.uLife.value.x, 0, 1);
        if (up) { mix3(k0, [1.05, 0.56, 0.3], [1.0, 0.95, 0.86], C(e / 0.4, 0, 1)); mix3(k0, k0, [0.7, 0.72, 0.76], cover * 0.5); }
        else mix3(k0, [0.34, 0.3, 0.42], [0.66, 0.74, 0.95], C((sky.uMoon.value.x + 0.05) / 0.2, 0, 1));
        // the same side of the sky as the sun or moon in the picture. It stands behind the band, and lights it from there and a little from above
        var p = up ? sky.uSun.value.y : sky.uMoon.value.y, h = up ? e : sky.uMoon.value.x;
        dir.set((p - 0.5) * 1.7, 0.35 + 0.6 * C(h, 0, 1), 0.42).normalize(); U.uHz.value = 0.34; U.uSea.value = 1; U.uLine.value = 0.31;
      } else { mix3(m0, MEAN[mode], MEAN[mode], 0); mix3(k0, KEY[mode], KEY[mode], 0); dir.set(-0.35, 0.85, 0.55).normalize(); U.uHz.value = mode === 3 ? 0.42 : 0.4; U.uSea.value = 0; U.uLine.value = 0.36; }
      var k = first ? 1 : 1 - Math.exp(-2.2 * dt); first = false;
      mix3(mean, mean, m0, k); mix3(key, key, k0, k); U.uMean.value.fromArray(mean); U.uKeyCol.value.setRGB(key[0], key[1], key[2]); U.uKeyDir.value.lerp(dir, k).normalize();
      sea.visible = mode > 4 || mode === 3;
    }
    var sea = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: U, vertexShader: SEA_VERT, fragmentShader: common.replace(/varying vec3 vN; varying vec3 vView; /, '') + '\n' + AROUND + '\n' + SEA,
      side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    sea.renderOrder = -5; sea.frustumCulled = false;

    stage.afterSky = function (fresh) {      // called by scene.js when the background has been drawn
      if (!fresh && n++ % (stage.light ? 3 : 1)) return;
      var ac = renderer.autoClear; renderer.autoClear = false; reduce(stage.sky(), near, 0.006, 0.0105); reduce(near.texture, wide, 0.05, 0.075); renderer.setRenderTarget(null); renderer.autoClear = ac;
    };
    return { material: mat, sea: sea, update: lightNow, build: function (R, w) { sea.geometry.dispose(); sea.geometry = OASIS.makeMobiusGeometry(R, w, 220, 6); } };
  };
})(window.OASIS);
