/* OASIS.Kit.Waves: a real wind-driven sea (FFT spectrum on the GPU), with foam and exact wave height for boats. Opt-in, three r128, WebGL2.
 *
 *   var sea = OASIS.Kit.Waves(renderer, {wind: 9, direction: .6, choppy: 1.1, size: 260, level: 0, color: 0x06303f, crest: 0x2f8f8a});
 *   scene.add(sea.mesh);                 a grid that follows the camera, or sea.patch(yourMaterial) for your own finely divided mesh
 *   sea.update(dt, camera);              every frame, before you render
 *   sea.height(x, z)                     water height at a world point, on the CPU (boats, swimmers, foam trails)
 *   sea.normal(x, z, vec3)               surface normal at a world point
 *   sea.set({wind: 16, direction: 1.2})  change the weather. Rebuilds the spectrum (a few ms), so ease it in steps
 *
 * wind is metres per second: 3 = calm, 9 = lively, 16 = storm. The sky reflection comes from scene.environment.
 * Spectrum and transform follow David Li's "waves" and jbouny's fft-ocean, both MIT (lib/licenses/waves.txt). */
(function () {
  'use strict';
  var O = window.OASIS = window.OASIS || {}, K = O.Kit = O.Kit || {}, T = window.THREE, G = 9.81, TAU = Math.PI * 2, LOOP = 1200;
  var VS = 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }';
  var SPEC = 'precision highp float; uniform highp sampler2D uH0; uniform float uT, uL, uChop; const float TAU = 6.28318530718;\n' +
    'vec2 cis(float a){ return vec2(cos(a), sin(a)); }\nvoid main(){ ivec2 n = textureSize(uH0, 0), p = ivec2(gl_FragCoord.xy), m = (n - p) % n; vec4 a = texelFetch(uH0, p, 0), b = texelFetch(uH0, m, 0);\n' +
    'vec2 h = a.x * cis(a.y - a.z * uT) + b.x * cis(-(b.y - b.z * uT)); vec2 q = vec2(p); vec2 N = vec2(n); q -= N * step(N * .5, q); float k = length(q); vec2 d = k > 0. ? q / k : vec2(0.);\n' +
    'vec2 ih = vec2(-h.y, h.x); gl_FragColor = vec4(ih * d.x * uChop + ih, ih * d.y * uChop); }';
  var FFT = 'precision highp float; uniform highp sampler2D uIn; uniform int uSub, uVert; const float TAU = 6.28318530718;\n' +
    'vec2 mul(vec2 a, vec2 b){ return vec2(a.x*b.x - a.y*b.y, a.y*b.x + a.x*b.y); }\nvoid main(){ ivec2 p = ivec2(gl_FragCoord.xy); int n = textureSize(uIn, 0).x, i = uVert == 1 ? p.y : p.x, h = uSub / 2, e = (i / uSub) * h + i % h, o = e + n / 2;\n' +
    'vec4 E = texelFetch(uIn, uVert == 1 ? ivec2(p.x, e) : ivec2(e, p.y), 0), D = texelFetch(uIn, uVert == 1 ? ivec2(p.x, o) : ivec2(o, p.y), 0); float a = TAU * float(i % uSub) / float(uSub); vec2 w = vec2(cos(a), sin(a));\n' +
    'gl_FragColor = vec4(E.xy + mul(w, D.xy), E.zw + mul(w, D.zw)); }';
  var SLOPE = 'precision highp float; uniform highp sampler2D uIn; uniform float uL;\nvoid main(){ int n = textureSize(uIn, 0).x; ivec2 p = ivec2(gl_FragCoord.xy); float s = float(n) / (2. * uL);\n' +
    'vec3 x = (texelFetch(uIn, ivec2((p.x + 1) % n, p.y), 0).xyz - texelFetch(uIn, ivec2((p.x + n - 1) % n, p.y), 0).xyz) * s, z = (texelFetch(uIn, ivec2(p.x, (p.y + 1) % n), 0).xyz - texelFetch(uIn, ivec2(p.x, (p.y + n - 1) % n), 0).xyz) * s;\n' +
    'float jx = 1. + x.x, jz = 1. + z.z, J = jx * jz - x.z * z.x; gl_FragColor = vec4(x.y / max(jx, .25), z.y / max(jz, .25), J, 1.); }';

  // directional wave spectrum, metres of amplitude per wave (after Elfouhaily et al., as used by David Li)
  function amplitude(kx, kz, L, W, wx, wz) {
    var k = Math.hypot(kx, kz); if (k < 1e-6) return 0;
    var KM = 370, CM = .23, sq = function (x) { return x * x; }, om = function (q) { return Math.sqrt(G * q * (1 + sq(q / KM))); };
    var Om = .84, kp = G * sq(Om / W), c = om(k) / k, cp = om(kp) / kp, Lpm = Math.exp(-1.25 * sq(kp / k)), sig = .08 * (1 + 4 * Math.pow(Om, -3));
    var Gam = Math.exp(-sq(Math.sqrt(k / kp) - 1) / (2 * sq(sig))), Fp = Lpm * Math.pow(1.7, Gam) * Math.exp(-Om / Math.sqrt(10) * (Math.sqrt(k / kp) - 1));
    var Bl = .5 * .006 * Math.sqrt(Om) * cp / c * Fp, z0 = .000037 * sq(W) / G * Math.pow(W / cp, .9), us = .41 * W / Math.log(10 / z0);
    var am = .01 * (us < CM ? 1 + Math.log(us / CM) : 1 + 3 * Math.log(us / CM)), Bh = .5 * Math.max(am, 0) * CM / c * Math.exp(-.25 * sq(k / KM - 1)) * Lpm;
    var D = Math.tanh(Math.log(2) / 4 + 4 * Math.pow(c / cp, 2.5) + .13 * us / CM * Math.pow(CM / c, 2.5)), cs = (kx * wx + kz * wz) / k;
    var S = 1 / TAU * Math.pow(k, -4) * (Bl + Bh) * (1 + D * (2 * cs * cs - 1)); if (cs < 0) S *= .12;      // few waves run against the wind
    return Math.sqrt(Math.max(S, 0) / 2) * TAU / L;
  }

  K.Waves = function (renderer, o) {
    o = Object.assign({ wind: 9, direction: .6, choppy: 1.1, size: 260, level: 0, color: 0x06303f, crest: 0x2f8f8a, foam: 1, extent: 4000, cell: .8, grid: 320 }, o || {});
    if (!renderer.capabilities.isWebGL2) throw new Error('Waves needs WebGL2');
    var S = O.settings, gfx = (S && S.get && S.get('gfx')) || 'high', N = o.resolution || (gfx === 'low' ? 64 : gfx === 'medium' ? 128 : 256), LOG = Math.round(Math.log(N) / Math.LN2);
    renderer.getContext().getExtension('EXT_color_buffer_float');
    var linear = !!renderer.getContext().getExtension('OES_texture_float_linear'), type = linear ? T.FloatType : T.HalfFloatType;
    var rt = function (f, mip, ty) { return new T.WebGLRenderTarget(N, N, { type: ty, format: T.RGBAFormat, minFilter: mip ? T.LinearMipmapLinearFilter : f, magFilter: f, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, depthBuffer: false, stencilBuffer: false, generateMipmaps: !!mip, anisotropy: mip ? 8 : 1 }); };
    var mat = function (fs, u) { return new T.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, blending: T.NoBlending }); };
    var spec = mat(SPEC, { uH0: { value: null }, uT: { value: 0 }, uL: { value: 1 }, uChop: { value: 1 } }), fft = mat(FFT, { uIn: { value: null }, uSub: { value: 2 }, uVert: { value: 0 } }), slope = mat(SLOPE, { uIn: { value: null }, uL: { value: 1 } });
    var cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2), spec), sc = new T.Scene(); quad.frustumCulled = false; sc.add(quad);
    var ping = rt(T.NearestFilter, false, T.FloatType), pong = rt(T.NearestFilter, false, T.FloatType);
    var L0 = o.size, L1 = o.size / 11.3, cut = TAU / L1 * 4;                                           // two layers: swell, then ripples between its waves
    var C = [L0, L1].map(function (L, i) {
      var t = new T.DataTexture(new Float32Array(N * N * 4), N, N, T.RGBAFormat, T.FloatType); t.minFilter = t.magFilter = T.NearestFilter;
      return { L: L, h0: t, disp: rt(T.LinearFilter, false, type), der: rt(T.LinearFilter, true, T.HalfFloatType), lo: i ? cut : 0, hi: i ? Infinity : cut };
    });
    var waves = [], time = 0;
    function build() {
      var wx = Math.cos(o.direction), wz = Math.sin(o.direction), all = [];
      C.forEach(function (c, ci) {
        var d = c.h0.image.data, s = 1234567 + ci * 77, rnd = function () { s = (s + 0x6D2B79F5) >>> 0; var q = Math.imul(s ^ s >>> 15, 1 | s); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0) / 4294967296; };
        for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
          var i = (y * N + x) * 4, kx = TAU * (x < N / 2 ? x : x - N) / c.L, kz = TAU * (y < N / 2 ? y : y - N) / c.L, k = Math.hypot(kx, kz), r = Math.sqrt(-Math.log(1 - rnd() * .9999)), ph = rnd() * TAU;
          var a = k < c.lo || k >= c.hi || x === N / 2 || y === N / 2 ? 0 : amplitude(kx, kz, c.L, Math.max(o.wind, 1), wx, wz) * r, w = Math.round(Math.sqrt(G * k) * LOOP / TAU) * TAU / LOOP;
          d[i] = a; d[i + 1] = ph; d[i + 2] = w; d[i + 3] = 0;
          if (!ci && a > 0) all.push([2 * a, kx, kz, ph, w, k]);
        }
        c.h0.needsUpdate = true;
      });
      all.sort(function (p, q) { return q[0] - p[0]; });
      var E = all.reduce(function (t, w) { return t + w[0] * w[0]; }, 0), got = 0; waves = [];
      for (var j = 0; j < all.length && j < 160 && got < .96 * E; j++) { got += all[j][0] * all[j][0]; waves.push(all[j]); }
      api.rms = Math.sqrt(E / 2); api.captured = got / E; U.uSeaAmp.value = Math.max(.05, api.rms); U.uSeaL.value.w = Math.min(1, o.wind / 18);
    }
    function pass(m, target) { quad.material = m; renderer.setRenderTarget(target); renderer.render(sc, cam); }

    var lin = function (c) { return new T.Color(c).convertSRGBToLinear(); };
    var U = { uSeaD0: { value: C[0].disp.texture }, uSeaD1: { value: C[1].disp.texture }, uSeaN0: { value: C[0].der.texture }, uSeaN1: { value: C[1].der.texture }, uSeaL: { value: new T.Vector4(L0, L1, .5 / N, 0) }, uSeaAmp: { value: 1 }, uSeaDeep: { value: lin(o.color) }, uSeaCrest: { value: lin(o.crest) }, uSeaFoam: { value: o.foam }, uSeaT: { value: 0 } };
    var api = {
      uniforms: U, rms: 0, captured: 0, options: o,
      set: function (p) { Object.assign(o, p); if (p.color !== undefined) U.uSeaDeep.value = lin(p.color); if (p.crest !== undefined) U.uSeaCrest.value = lin(p.crest); if (p.foam !== undefined) U.uSeaFoam.value = p.foam; if (p.wind !== undefined || p.direction !== undefined) build(); },
      update: function (dt, camera) {
        time = (time + dt) % LOOP; U.uSeaT.value = time;
        var old = renderer.getRenderTarget(), sh = renderer.shadowMap.autoUpdate, ac = renderer.autoClear, xr = renderer.xr.enabled; renderer.shadowMap.autoUpdate = false; renderer.autoClear = false; renderer.xr.enabled = false;
        C.forEach(function (c) {
          spec.uniforms.uH0.value = c.h0; spec.uniforms.uT.value = time; spec.uniforms.uChop.value = o.choppy; pass(spec, ping);
          var a = ping, b = pong, t;
          for (var v = 0; v < 2; v++) for (var i = 1; i <= LOG; i++) { fft.uniforms.uIn.value = a.texture; fft.uniforms.uSub.value = 1 << i; fft.uniforms.uVert.value = v; pass(fft, v && i === LOG ? c.disp : b); t = a; a = b; b = t; }
          slope.uniforms.uIn.value = c.disp.texture; slope.uniforms.uL.value = c.L; pass(slope, c.der);
        });
        renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = sh; renderer.autoClear = ac; renderer.xr.enabled = xr;
        if (camera && api.mesh) { var p = camera.getWorldPosition(new T.Vector3()), s = o.cell * 2; api.mesh.position.set(Math.round(p.x / s) * s, o.level, Math.round(p.z / s) * s); }
      },
      height: function (x, z) { probe(x, z); return o.level + P.y; },
      normal: function (x, z, out) { probe(x, z); return (out || new T.Vector3()).set(-P.sx, 1, -P.sz).normalize(); },
      patch: function (m) {
        var prev = m.onBeforeCompile;
        m.onBeforeCompile = function (sh, r) {
          if (prev) prev.call(m, sh, r); Object.assign(sh.uniforms, U);
          sh.vertexShader = 'uniform sampler2D uSeaD0, uSeaD1; uniform vec4 uSeaL; varying vec2 vSea; varying float vSeaH, vSeaDist;\n' + sh.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\n { vec4 sw = modelMatrix * vec4(transformed, 1.); vSea = sw.xz; vSeaDist = distance(sw.xyz, cameraPosition); float f0 = 1. - smoothstep(1200., 3200., vSeaDist), f1 = 1. - smoothstep(60., 220., vSeaDist);\n' +
            ' vec3 sd = texture2D(uSeaD0, vSea / uSeaL.x + uSeaL.z).xyz * f0 + texture2D(uSeaD1, vSea / uSeaL.y + uSeaL.z).xyz * f1; vSeaH = sd.y; mat3 sm = mat3(modelMatrix); transformed += (sd * sm) / max(dot(sm[0], sm[0]), 1e-6); }');
          sh.fragmentShader = 'uniform sampler2D uSeaN0, uSeaN1; uniform vec4 uSeaL; uniform float uSeaAmp, uSeaFoam, uSeaT; uniform vec3 uSeaDeep, uSeaCrest; varying vec2 vSea; varying float vSeaH, vSeaDist; float gSeaFoam = 0.; vec2 gSeaS = vec2(0.);\n' +
            'float seaN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1,311.7)), dot(i+vec2(1,0), vec2(127.1,311.7)), dot(i+vec2(0,1), vec2(127.1,311.7)), dot(i+vec2(1,1), vec2(127.1,311.7)))) * 43758.5453); return mix(mix(h.x,h.y,f.x), mix(h.z,h.w,f.x), f.y); }\n' +
            sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n { vec4 a = texture2D(uSeaN0, vSea / uSeaL.x + uSeaL.z), b = texture2D(uSeaN1, vSea / uSeaL.y + uSeaL.z); float nf = 1. - smoothstep(150., 900., vSeaDist); gSeaS = a.xy * mix(.35, 1., 1. - smoothstep(400., 3000., vSeaDist)) + b.xy * nf;\n' +
              ' float J = a.z + (b.z - 1.) * .6 * nf, br = seaN(vSea * 1.7) * .5 + seaN(vSea * 5.3 + uSeaT * .2) * .35 + seaN(vSea * 13.) * .25; gSeaFoam = clamp(smoothstep(mix(.86, 1.02, uSeaL.w), mix(.4, .62, uSeaL.w), J) * smoothstep(.38, .8, br + smoothstep(.8, .3, J) * .45) * uSeaFoam, 0., 1.);\n' +
              ' float cr = clamp(vSeaH / (uSeaAmp * 3.) + .25, 0., 1.); diffuseColor.rgb = mix(mix(uSeaDeep, uSeaCrest, cr * cr * .55), vec3(.86, .92, .94), gSeaFoam); }')
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(clamp(roughnessFactor + smoothstep(100., 2500., vSeaDist) * .22, .02, 1.), .85, gSeaFoam);')
            .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize((viewMatrix * vec4(-gSeaS.x, 1., -gSeaS.y, 0.)).xyz);');
        };
        m.customProgramCacheKey = function () { return 'oasis-waves' + (prev ? prev.toString().length : ''); }; m.needsUpdate = true; return m;
      },
      dispose: function () { [ping, pong].concat(C.map(function (c) { return c.disp; }), C.map(function (c) { return c.der; })).forEach(function (r) { r.dispose(); }); C.forEach(function (c) { c.h0.dispose(); }); if (api.mesh) { api.mesh.geometry.dispose(); api.mesh.material.dispose(); } }
    };
    var P = { x: 0, y: 0, z: 0, sx: 0, sz: 0 };
    function sum(x, z) {
      var X = 0, Y = 0, Z = 0, sx = 0, sz = 0;
      for (var i = 0; i < waves.length; i++) { var w = waves[i], a = w[1] * x + w[2] * z + w[3] - w[4] * time, c = Math.cos(a) * w[0], s = Math.sin(a) * w[0]; Y += c; X -= s * w[1] / w[5]; Z -= s * w[2] / w[5]; sx -= s * w[1]; sz -= s * w[2]; }
      P.x = X * o.choppy; P.y = Y; P.z = Z * o.choppy; P.sx = sx; P.sz = sz;
    }
    function probe(x, z) { var u = x, v = z; for (var i = 0; i < 3; i++) { sum(u, v); u = x - P.x; v = z - P.z; } sum(u, v); }   // undo the sideways drift of the crests

    // even cells near the camera, stretching towards the horizon; it moves in whole cells so vertices never swim
    var n = gfx === 'low' ? o.grid / 2 : o.grid, half = n / 2, inner = half * .5, E = o.extent, line = [];
    for (var i = -half; i <= half; i++) { var q = Math.abs(i), d = q * o.cell; if (q > inner) { var t = (q - inner) / (half - inner); d += (E - half * o.cell) * Math.pow(t, 4); } line.push(i < 0 ? -d : d); }
    var pos = new Float32Array((n + 1) * (n + 1) * 3), nor = new Float32Array(pos.length), ix = new Uint32Array(n * n * 6), a, b, m = 0;
    for (b = 0; b <= n; b++) for (a = 0; a <= n; a++) { var g = (b * (n + 1) + a) * 3; pos[g] = line[a]; pos[g + 2] = line[b]; nor[g + 1] = 1; }
    for (b = 0; b < n; b++) for (a = 0; a < n; a++) { var e = b * (n + 1) + a; ix[m++] = e; ix[m++] = e + n + 1; ix[m++] = e + 1; ix[m++] = e + 1; ix[m++] = e + n + 1; ix[m++] = e + n + 2; }
    var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3)); geo.setIndex(new T.BufferAttribute(ix, 1));
    api.mesh = new T.Mesh(geo, api.patch(new T.MeshStandardMaterial({ color: 0xffffff, roughness: .09, metalness: 0, envMapIntensity: 1 })));
    api.mesh.frustumCulled = false; api.mesh.name = 'sea'; api.mesh.receiveShadow = true; api.mesh.userData.noSurface = true;
    build(); return api;
  };
})();
