/* =====================================================================================
   OASIS WORLD KIT  ·  the shared engine layer every world is built on
   Plain script, no npm, no modules. Load after three.js + postprocessing + core/account/wallet.

   What it gives a world:
     K.Stage      renderer + HDR composer + bloom + cinematic grade pass + adaptive resolution
     K.Input      keyboard / mouse (pointer lock) / gamepad, with settings (sensitivity, invert Y)
     K.Hud        minimal HUD: prompts, subtitles, toasts, objective, bars, compass, choices, fades
     K.Pause      Esc menu with live settings and "back to OASIS"
     K.audio      synthesised sound (no audio files): tones, noise, ambience loops, engines, voices
     K.Crowd      hundreds of animated humanoids in ~12 draw calls (instanced body parts)
     K.Particles  pooled GPU points for sparks, dust, spray, magic
     K.oc         earn/spend the shared OASIS Credits, with a per-world daily cap
     K.save       per-O-Account save slot for this world
     K.start()    the frame loop (clamped dt, pause aware) and the loading-screen hand-off

   A world page = this kit + its own js files. See worlds/digital-wilds/ for a compact example.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var K = OASIS.Kit = {};
  var U = OASIS.util, S = OASIS.settings;
  K.world = { id: 'oasis', name: 'OASIS' };

  /* ---------------------------------------------------------------- math & random */
  K.rng = function (seed) {
    var s = (seed >>> 0) || 1;
    return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  };
  K.hash2 = function (x, y) { var h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
  /* lattice cache for noise2: worlds sample the same lattice corners millions of times while they build.
     A small direct-mapped cache returns the exact same values as K.hash2, ~3x faster (faster world loading). */
  var LM = (1 << 18) - 1, LKX = new Int32Array(LM + 1).fill(0x7fffffff), LKY = new Int32Array(LM + 1), LV = new Float64Array(LM + 1);
  function lat(ix, iy) {
    var s = ((Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663)) >>> 0) & LM;
    if (LKX[s] === ix && LKY[s] === iy) return LV[s];
    var h = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453; h -= Math.floor(h);
    LKX[s] = ix; LKY[s] = iy; LV[s] = h; return h;
  }
  K.noise2 = function (x, y) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, a, b, c, d;
    if (ix > -2e9 && ix < 2e9 && iy > -2e9 && iy < 2e9) { a = lat(ix, iy); b = lat(ix + 1, iy); c = lat(ix, iy + 1); d = lat(ix + 1, iy + 1); }
    else { a = K.hash2(ix, iy); b = K.hash2(ix + 1, iy); c = K.hash2(ix, iy + 1); d = K.hash2(ix + 1, iy + 1); }
    var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  K.fbm2 = function (x, y, oct) { var v = 0, a = 0.5, f = 1; for (var i = 0; i < (oct || 4); i++) { v += a * K.noise2(x * f, y * f); f *= 2.03; a *= 0.5; } return v; };
  K.lerpAngle = function (a, b, t) { var d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };
  K.dampAngle = function (a, b, lambda, dt) { return K.lerpAngle(a, b, 1 - Math.exp(-lambda * dt)); };
  K.damp = U.damp; K.clamp = U.clamp; K.lerp = U.lerp;
  K.canvasTex = function (w, h, draw) {
    var c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  };
  /* merge several BufferGeometries into one (positions, normals, uvs, optional per-geometry colour).
     Use it to turn a many-part model into one draw call. items: [{geo, color?(hex), emissive?(0..1)}] */
  K.merge = function (items) {
    // two passes into preallocated typed arrays (same output as before, far less garbage and copying)
    var total = 0, c = new THREE.Color();
    var src = items.map(function (it) {
      var g = it.geo;
      if (g.index && (g.attributes.position.isInterleavedBufferAttribute || (g.attributes.normal && g.attributes.normal.isInterleavedBufferAttribute))) g = g.toNonIndexed();
      if (!g.attributes.normal) { if (g.index) { g = g.toNonIndexed(); } g.computeVertexNormals(); }
      var idx = g.index ? g.index.array : null, n = idx ? idx.length : g.attributes.position.count;
      total += n; return { g: g, idx: idx, n: n };
    });
    var P = new Float32Array(total * 3), N = new Float32Array(total * 3), UV = new Float32Array(total * 2), C = new Float32Array(total * 3), E = new Float32Array(total), o = 0;
    items.forEach(function (it, k) {
      var s = src[k], g = s.g, idx = s.idx, p = g.attributes.position.array, n = g.attributes.normal.array, uv = g.attributes.uv ? g.attributes.uv.array : null;
      c.set(it.color == null ? 0xffffff : it.color);
      var em = it.emissive || 0;
      for (var i = 0; i < s.n; i++, o++) {
        var v = idx ? idx[i] : i, o3 = o * 3, v3 = v * 3;
        P[o3] = p[v3]; P[o3 + 1] = p[v3 + 1]; P[o3 + 2] = p[v3 + 2];
        N[o3] = n[v3]; N[o3 + 1] = n[v3 + 1]; N[o3 + 2] = n[v3 + 2];
        if (uv) { UV[o * 2] = uv[v * 2]; UV[o * 2 + 1] = uv[v * 2 + 1]; }
        C[o3] = c.r; C[o3 + 1] = c.g; C[o3 + 2] = c.b; E[o] = em;
      }
    });
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); out.setAttribute('color', new THREE.BufferAttribute(C, 3));
    out.setAttribute('emissive', new THREE.BufferAttribute(E, 1));
    out.computeBoundingSphere(); return out;
  };
  /* geometry helper: transformed copy. K.xf(geo, x,y,z, rx,ry,rz, sx,sy,sz) */
  K.xf = function (g, x, y, z, rx, ry, rz, sx, sy, sz) {
    var m = new THREE.Matrix4().compose(new THREE.Vector3(x || 0, y || 0, z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(sx || 1, sy == null ? (sx || 1) : sy, sz == null ? (sx || 1) : sz));
    return g.clone().applyMatrix4(m);
  };
  /* MeshStandardMaterial that reads per-vertex colour + an 'emissive' attribute (0..1 glow) from K.merge */
  K.mergedMaterial = function (o) {
    o = o || {};
    var m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.roughness == null ? 0.5 : o.roughness, metalness: o.metalness || 0, envMap: o.envMap || null, envMapIntensity: o.envMapIntensity == null ? 1 : o.envMapIntensity, flatShading: !!o.flat, side: o.side || THREE.FrontSide });
    var glow = o.glow == null ? 3.0 : o.glow;
    m.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float emissive; varying float vEm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEm = emissive;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEm;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vEm * ' + glow.toFixed(2) + ';');
    };
    return m;
  };
  K.glowTex = (function () { var t; return function () { return t || (t = K.canvasTex(64, 64, function (g) { var r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); })); }; })();

  /* ---------------------------------------------------------------- stage */
  var GradeShader = {
    uniforms: {
      tDiffuse: { value: null }, uTime: { value: 0 }, uExposure: { value: 1 }, uGamma: { value: 1 }, uSat: { value: 1.08 }, uContrast: { value: 1.04 },
      uLift: { value: new THREE.Vector3(0.0, 0.0, 0.0) }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uVignette: { value: 0.32 }, uCA: { value: 0.0012 },
      uGrain: { value: 0.035 }, uDrops: { value: 0 }, uFlash: { value: 0 }, uDamage: { value: 0 }, uFade: { value: 0 }, uAspect: { value: 1 }, uFocus: { value: 0 }
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: [
      'uniform sampler2D tDiffuse; uniform float uTime,uExposure,uGamma,uSat,uContrast,uVignette,uCA,uGrain,uDrops,uFlash,uDamage,uFade,uAspect,uFocus; uniform vec3 uLift,uTint; varying vec2 vUv;',
      'float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }',
      // ACES fitted RRT+ODT (Stephen Hill, BakingLab, MIT): keeps hues and saturated lights from skewing the way the
      // one-line curve does. The 2.08 pre-scale matches the old curve's mid-grey brightness, so worlds keep their exposure.
      'vec3 aces(vec3 x){ x *= 2.08;',
      '  x = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777) * x;',
      '  vec3 a = x*(x+0.0245786)-0.000090537; vec3 b = x*(0.983729*x+0.4329510)+0.238081; x = a/b;',
      '  x = mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602) * x;',
      '  return clamp(x,0.0,1.0); }',
      // interleaved gradient noise: breaks up 8-bit banding in skies, fog and dark water
      'float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056, 0.00583715)))); }',
      // rain on the lens: drifting droplets that refract the image (cockpit / storm view)
      'vec2 drops(vec2 uv, float t){ vec2 off = vec2(0.0); for(int i=0;i<3;i++){ float fi=float(i); vec2 g = uv*vec2(uAspect,1.0)*(7.0+fi*5.0); g.y += t*(0.25+fi*0.1); vec2 id=floor(g); vec2 f=fract(g)-0.5; float r=h(id+fi*7.3);',
      '  if(r>0.72){ vec2 c=vec2(h(id+1.7)-0.5,h(id+3.1)-0.5)*0.5; float d=length(f-c); float s=0.12+0.1*h(id+9.1); float m=smoothstep(s,s*0.4,d); off += (f-c)*m*0.18; } } return off; }',
      'void main(){',
      '  vec2 uv = vUv; vec2 cc = uv-0.5;',
      '  if(uDrops>0.001) uv += drops(vUv, uTime)*uDrops;',
      '  float ca = uCA*(0.4+dot(cc,cc)*3.0) + uFocus*0.004;',
      '  vec3 col; col.r = texture2D(tDiffuse, uv+cc*ca).r; col.g = texture2D(tDiffuse, uv).g; col.b = texture2D(tDiffuse, uv-cc*ca).b;',
      '  col *= uExposure; col = aces(col*uTint) + uLift*(1.0-col);',
      '  col = pow(max(col,0.0), vec3(1.0/uGamma));',
      '  float l = dot(col, vec3(0.2126,0.7152,0.0722)); col = mix(vec3(l), col, uSat); col = (col-0.5)*uContrast+0.5;',
      '  float v = smoothstep(0.95, 0.25, length(cc*vec2(uAspect*0.8,1.0))); col *= mix(1.0-uVignette, 1.0, v);',
      '  col = mix(col, vec3(0.9,0.05,0.1), uDamage*(1.0-v)*0.7);',
      '  col += (h(vUv*vec2(1920.,1080.)+fract(uTime*7.0))-0.5)*uGrain;',
      '  col = mix(col, vec3(1.0), uFlash); col *= 1.0-uFade;',
      '  col += (ign(gl_FragCoord.xy + fract(uTime*13.0)*64.0) - 0.5) / 255.0;',
      '  gl_FragColor = vec4(col,1.0); }'
    ].join('\n')
  };

  K.Stage = function (canvas, o) {
    o = o || {};
    var tier = OASIS.deviceTier();                     // 'high' | 'balanced' | 'low'
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: true });
    renderer.toneMapping = THREE.NoToneMapping;        // tone mapping happens in the grade pass (HDR pipeline)
    renderer.setClearColor(o.clear != null ? o.clear : 0x000000, 1);
    if (o.shadows && tier !== 'low') { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
    K._lastRenderer = renderer;
    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(o.fov || S.get('fov') || 75, 1, o.near || 0.1, o.far || 2000);
    var isGL2 = renderer.capabilities.isWebGL2;
    var rtType = isGL2 || renderer.extensions.get('OES_texture_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
    var rt = new THREE.WebGLRenderTarget(4, 4, { type: rtType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat });
    var composer = new THREE.EffectComposer(renderer, rt);
    var renderPass = new THREE.RenderPass(scene, camera); composer.addPass(renderPass);
    var b = o.bloom || {};
    var bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), b.strength != null ? b.strength : 0.8, b.radius != null ? b.radius : 0.55, b.threshold != null ? b.threshold : 0.85);
    composer.addPass(bloom);
    var grade = new THREE.ShaderPass(GradeShader); composer.addPass(grade);
    var gu = grade.uniforms; Object.keys(o.grade || {}).forEach(function (k) { if (gu[k]) { if (gu[k].value && gu[k].value.set && Array.isArray(o.grade[k])) gu[k].value.set.apply(gu[k].value, o.grade[k]); else gu[k].value = o.grade[k]; } });

    var maxDpr = { high: Math.min(window.devicePixelRatio || 1, 1.5), balanced: 1, low: 0.75 }[tier] || 1;
    var scale = 1, minScale = tier === 'low' ? 0.45 : 0.55, fixedScale = S.get('renderScale');
    if (fixedScale !== 'auto' && fixedScale != null) scale = +fixedScale || 1;
    bloom.enabled = tier !== 'low';
    var W = 1, H = 1, resizeFns = [];
    function apply() {
      var pr = maxDpr * scale;
      renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
      composer.setPixelRatio(pr); composer.setSize(W, H);
      bloom.resolution.set(W * pr * 0.5, H * pr * 0.5);
    }
    function resize() {
      W = Math.max(1, window.innerWidth); H = Math.max(1, window.innerHeight);
      camera.aspect = W / H; camera.updateProjectionMatrix(); gu.uAspect.value = W / H;
      apply(); resizeFns.forEach(function (f) { f(W, H); });
    }
    window.addEventListener('resize', resize); resize();

    // adaptive resolution: hold the frame rate, trade pixels first (smooth > sharp)
    // every step resizes the post-processing targets (a small hitch), so step down quickly when needed but step back
    // up only after the frame rate has stayed high for a while: no endless up/down stutter at the boundary
    var avg = 1 / 60, lastAdapt = 0, frames = 0, lastDir = 0;
    function adapt(dt, now) {
      avg += (dt - avg) * 0.05; frames++;
      if (fixedScale !== 'auto' || frames < 90 || now - lastAdapt < 1.2) return;
      if (avg > 1 / 47 && scale > minScale) { scale = Math.max(minScale, scale - 0.1); lastAdapt = now; lastDir = -1; apply(); }
      else if (avg < 1 / 58 && scale < 1 && now - lastAdapt > (lastDir < 0 ? 8 : 3)) { scale = Math.min(1, scale + 0.05); lastAdapt = now; lastDir = 1; apply(); }
    }
    OASIS.on('settings', function (s) { if (s.key === 'fov') { camera.fov = s.value; camera.updateProjectionMatrix(); } if (s.key === 'renderScale') { fixedScale = s.value; scale = fixedScale === 'auto' ? scale : +fixedScale; apply(); } });

    var culler = o.cull === false ? null : K.InstanceCuller(scene, camera);
    var stage = {
      culler: culler,
      renderer: renderer, scene: scene, camera: camera, composer: composer, bloom: bloom, grade: grade, tier: tier,
      get width() { return W; }, get height() { return H; }, get fps() { return 1 / avg; }, get scale() { return scale; },
      /* cap the device pixel ratio (used by OASIS.Kit.Look quality tiers) */
      setMaxDpr: function (v) { maxDpr = Math.max(0.5, Math.min(v, window.devicePixelRatio || 1)); apply(); },
      onResize: function (f) { resizeFns.push(f); f(W, H); },
      /* insert a pass before bloom (e.g. a world-specific effect) */
      insertPass: function (p) { composer.passes.splice(1, 0, p); },
      render: function (dt, now) { gu.uTime.value = now; adapt(dt, now); if (culler) culler.update(); composer.render(dt); if (OASIS._capture && OASIS._capture.length) { var url = renderer.domElement.toDataURL('image/png'); OASIS._capture.splice(0).forEach(function (cb) { cb(url); }); } },
      /* compile every material now so the first seconds of play don't hitch */
      warm: function () { try { renderer.compile(scene, camera); } catch (e) {} },
      /* fast start: compile every shader the first frame needs (scene, shadows, post passes) IN PARALLEL.
         three r128 compiles one program at a time and waits on each (on Windows/D3D that is ~0.1-1 s per
         shader). Here every compile+link is queued first with no waiting, the driver builds them side by side
         (KHR_parallel_shader_compile) while the loading screen animates, then three gets the finished programs.
         Visual output is identical; only the waiting changes. Resolves when ready. */
      busy: false,
      /* opts.only: compile just these scene children (plus every light), e.g. a cinematic built later. While the
         driver compiles, stage.busy is set and K.start skips drawing (three must not draw with half-built programs). */
      prepare: function (onProgress, opts) { var pr = prepareShaders(renderer, scene, camera, function () {
        // look.update could re-bake the environment map during this vertex-less pass: skip it here
        var lk = stage.look, up = lk && lk.update; if (lk) lk.update = function () {};
        try { stage.render(0, 0); } finally { if (lk) lk.update = up; }
      }, onProgress, opts); stage.busy = true; return pr.then(function (r) { stage.busy = false; return r; }, function (e) { stage.busy = false; throw e; }); }
    };
    return stage;
  };

  function prepareShaders(renderer, scene, camera, dryRender, onProgress, opts) {
    var gl = renderer.getContext(), progs = renderer.info.programs, before = progs.slice();
    var mats = [], seen = new Set(), props = renderer.properties;
    var saved = { gpp: gl.getProgramParameter, rbd: renderer.renderBufferDirect, rbi: renderer.renderBufferImmediate, get: props.get,
      check: renderer.debug.checkShaderErrors, shadow: renderer.shadowMap.needsUpdate };
    var noGeo = new THREE.BufferGeometry();
    try {
      // 1) queue every compile/link without asking the driver anything (any query would wait for that shader)
      renderer.debug.checkShaderErrors = false;
      gl.getProgramParameter = function (p, n) { return (n === 35718 || n === 35721) ? 0 : saved.gpp.call(gl, p, n); };
      props.get = function (o) { if (o && o.isMaterial && !seen.has(o)) { seen.add(o); mats.push(o); } return saved.get.call(props, o); };
      // a draw with no vertices: three picks/compiles the program, then returns before binding or drawing
      renderer.renderBufferDirect = function (cam, sc, geo, mat, obj, grp) { return saved.rbd.call(renderer, cam, sc, noGeo, mat, obj, grp); };
      renderer.renderBufferImmediate = function () {};
      var kids = scene.children;
      if (opts && opts.only) scene.children = kids.filter(function (c) { return c.isLight || opts.only.indexOf(c) >= 0; });
      try { renderer.compile(scene, camera); } catch (e) { console.warn('[kit] prepare compile', e); }
      scene.children = kids;
      try { dryRender(); } catch (e) { console.warn('[kit] prepare render', e); }
    } finally {
      gl.getProgramParameter = saved.gpp; renderer.renderBufferDirect = saved.rbd; renderer.renderBufferImmediate = saved.rbi;
      props.get = saved.get; renderer.shadowMap.needsUpdate = saved.shadow;
    }
    var fresh = progs.filter(function (p) { return before.indexOf(p) < 0; });
    var par = gl.getExtension('KHR_parallel_shader_compile');
    // 2) hand three the real uniform/attribute tables, check for errors, then restore normal behaviour
    function finish() {
      fresh.forEach(function (p) {
        if (!p.program) return;
        var U = p.getUniforms(), real = new U.constructor(gl, p.program);
        U.seq.length = 0; Array.prototype.push.apply(U.seq, real.seq); for (var k in real.map) U.map[k] = real.map[k];
        var A = p.getAttributes(), n = gl.getProgramParameter(p.program, 35721);
        for (var i = 0; i < n; i++) { var nm = gl.getActiveAttrib(p.program, i).name; A[nm] = gl.getAttribLocation(p.program, nm); }
        if (saved.check && gl.getProgramParameter(p.program, 35714) === false) console.error('THREE.WebGLProgram: shader error', p.name, gl.getProgramInfoLog(p.program));
      });
      var seqWithValue = fresh.length && fresh[0].getUniforms().constructor.seqWithValue;
      mats.forEach(function (m) {
        var mp = props.get(m);
        if (mp && mp.currentProgram && fresh.indexOf(mp.currentProgram) >= 0 && mp.uniforms) mp.uniformsList = seqWithValue(mp.currentProgram.getUniforms().seq, mp.uniforms);
      });
      renderer.debug.checkShaderErrors = saved.check;
      renderer.resetState();
      noGeo.dispose();
    }
    return new Promise(function (resolve) {
      var t0 = performance.now(), total = fresh.length;
      function done() { try { finish(); } catch (e) { console.error('[kit] prepare finish', e); } if (onProgress) onProgress(1, total, total); resolve({ programs: total, ms: performance.now() - t0 }); }
      if (!par || !total) return done();
      (function poll() {
        var ready = 0;
        for (var i = 0; i < total; i++) if (!fresh[i].program || gl.getProgramParameter(fresh[i].program, 0x91B1)) ready++;
        if (onProgress) onProgress(ready / total, ready, total);
        if (ready >= total || performance.now() - t0 > 30000) done(); else requestAnimationFrame(poll);
      })();
    });
  }

  /* ---------------------------------------------------------------- instance culling
     Worlds scatter thousands of instanced trees, rocks and flowers across the whole map in a few InstancedMeshes.
     three.js can't cull inside one InstancedMesh, so every instance was drawn (twice, with the shadow pass) every
     frame. This keeps a master copy of each STATIC instanced mesh and, each frame the camera moves, packs only the
     instances whose bounding sphere touches the view frustum (plus a margin so off-screen casters still throw
     their shadows into view, and nothing beyond the far plane, which was invisible anyway). What you see is unchanged.
     Safety: a mesh is only managed after it has stayed untouched for ~1.5 s. Any later setMatrixAt / setColorAt /
     getMatrixAt / raycast / manual needsUpdate restores the original arrays first and stops managing that mesh,
     so world code that animates or picks instances keeps working exactly as before. Opt out: mesh.userData.noCull. */
  K.InstanceCuller = function (scene, camera) {
    var list = [], watch = new Map(), frames = 0, F = new THREE.Frustum(), PM = new THREE.Matrix4(), lastE = new Float32Array(16), lastFar = 0, lastScan = -1e9, CP = new THREE.Vector3();
    var tmpM = new THREE.Matrix4(), tv = new THREE.Vector3(), ts = new THREE.Vector3(), tq = new THREE.Quaternion();
    function instAttrs(m) { var a = []; for (var k in m.geometry.attributes) { var at = m.geometry.attributes[k]; if (at.isInstancedBufferAttribute && !at.isInterleavedBufferAttribute) a.push(at); } return a; }
    function candidates() {
      scene.traverse(function (m) {
        if (!m.isInstancedMesh || m.userData.noCull || m.__cull || watch.has(m) || m.count < 8 || m.instanceMatrix.isInterleavedBufferAttribute) return;
        watch.set(m, { v: m.instanceMatrix.version, c: m.instanceColor ? m.instanceColor.version : -1, n: m.count, t: frames, ms: performance.now(), hit: false });
        hook(m);
      });
    }
    function release(m) {
      var st = m.__cull; if (!st) { var w = watch.get(m); if (w) w.hit = true; return; }
      m.instanceMatrix.array.set(st.M); m.instanceMatrix.needsUpdate = true; m.instanceMatrix.updateRange.count = -1;
      if (st.C) { m.instanceColor.array.set(st.C); m.instanceColor.needsUpdate = true; m.instanceColor.updateRange.count = -1; }
      st.A.forEach(function (x) { x.at.array.set(x.M); x.at.needsUpdate = true; x.at.updateRange.count = -1; });
      m.count = st.n; m.__cull = null; m.userData.noCull = true; st.hidden = false;
      if (st.lod) { if (st.lod.parent) st.lod.parent.remove(st.lod); st.lod.dispose && st.lod.dispose(); st.lod = null; }
      var i = list.indexOf(m); if (i >= 0) list.splice(i, 1);
    }
    function hook(m) {
      ['setMatrixAt', 'setColorAt', 'getMatrixAt', 'getColorAt', 'raycast'].forEach(function (fn) {
        var orig = m[fn]; m[fn] = function () { release(m); m[fn] = orig; return orig.apply(m, arguments); };
      });
      var vis = m.visible; Object.defineProperty(m, 'visible', { configurable: true, get: function () { return vis && !(m.__cull && m.__cull.hidden); }, set: function (v) { vis = v; } });
    }
    function manage(m) {
      var g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
      var n = m.count, M = m.instanceMatrix.array.slice(0, n * 16), C = m.instanceColor ? m.instanceColor.array.slice(0, n * m.instanceColor.itemSize) : null;
      var A = instAttrs(m).map(function (at) { return { at: at, M: at.array.slice(), sz: at.itemSize }; });
      var cx = new Float32Array(n), cy = new Float32Array(n), cz = new Float32Array(n), cr = new Float32Array(n), bs = g.boundingSphere, ext = 0;
      m.updateWorldMatrix(true, false);
      var wm = m.matrixWorld.clone();
      for (var i = 0; i < n; i++) {
        tmpM.fromArray(M, i * 16).premultiply(wm); tmpM.decompose(tv, tq, ts);
        var sc = Math.max(Math.abs(ts.x), Math.abs(ts.y), Math.abs(ts.z));
        tv.copy(bs.center).applyMatrix4(tmpM); cx[i] = tv.x; cy[i] = tv.y; cz[i] = tv.z; cr[i] = bs.radius * sc;
        if (i) ext = Math.max(ext, Math.abs(cx[i] - cx[0]), Math.abs(cz[i] - cz[0]));
      }
      if (ext < 60) { m.userData.noCull = true; return; }      // a tight cluster: three's own handling is fine
      m.__cull = { M: M, C: C, A: A, n: n, cx: cx, cy: cy, cz: cz, cr: cr, wm: wm.elements.slice(), v: -1, cv: -1, hidden: false, margin: m.castShadow ? 40 : 6 };
      if (m.userData.lod === undefined && K.instLOD && n >= 40 && g.attributes.position.count > 400 && !A.length) {
        K.instLOD(m, { dist: Math.max(35, bs.radius * 30) });
      }
      var lod = m.userData.lod;
      if (lod && lod.geometry && m.parent && !A.length) {
        var lm = new THREE.InstancedMesh(lod.geometry, m.material, n); lm.name = (m.name || 'inst') + ':lod';
        lm.castShadow = m.castShadow; lm.receiveShadow = m.receiveShadow; lm.frustumCulled = false; lm.userData.noCull = true; lm.renderOrder = m.renderOrder;
        lm.matrixAutoUpdate = false; lm.matrix.copy(m.matrix); lm.position.copy(m.position); lm.quaternion.copy(m.quaternion); lm.scale.copy(m.scale);
        if (C) lm.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(C.length), m.instanceColor.itemSize);
        lm.count = 0; m.parent.add(lm); m.__cull.lod = lm; m.__cull.lodD2 = (lod.dist || 60) * (lod.dist || 60);
      }
      list.push(m);
    }
    function pack(m, st, far) {
      var pl = F.planes, n = st.n, out = 0, im = m.instanceMatrix.array, M = st.M, C = st.C, ic = C ? m.instanceColor.array : null, cs = C ? m.instanceColor.itemSize : 0;
      var px = CP.x, py = CP.y, pz = CP.z, A = st.A, L = st.lod, lo = 0, li = L ? L.instanceMatrix.array : null, lc = L && C ? L.instanceColor.array : null;
      if (m.userData.cullFar) far = Math.min(far, m.userData.cullFar * (K.quality ? K.quality.view : 1));
      var lodD2 = L ? st.lodD2 * (K.quality ? K.quality.detail * K.quality.detail : 1) : 1e30;
      for (var i = 0; i < n; i++) {
        var x = st.cx[i], y = st.cy[i], z = st.cz[i], r = st.cr[i] + st.margin, dx = x - px, dy = y - py, dz = z - pz, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > (far + r) * (far + r)) continue;
        var inside = true;
        for (var k = 0; k < 6; k++) { var P = pl[k]; if (P.normal.x * x + P.normal.y * y + P.normal.z * z + P.constant < -r) { inside = false; break; } }
        if (!inside) continue;
        if (L && d2 > lodD2) {
          for (var j2 = 0; j2 < 16; j2++) li[lo * 16 + j2] = M[i * 16 + j2];
          if (lc) for (j2 = 0; j2 < cs; j2++) lc[lo * cs + j2] = C[i * cs + j2];
          lo++; continue;
        }
        if (out !== i) {
          for (var j = 0; j < 16; j++) im[out * 16 + j] = M[i * 16 + j];
          if (C) for (j = 0; j < cs; j++) ic[out * cs + j] = C[i * cs + j];
          for (var a = 0; a < A.length; a++) { var at = A[a], sz = at.sz, arr = at.at.array; for (j = 0; j < sz; j++) arr[out * sz + j] = at.M[i * sz + j]; }
        }
        out++;
      }
      if (L) { L.count = lo; L.instanceMatrix.needsUpdate = true; if (lc) L.instanceColor.needsUpdate = true; L.visible = lo > 0; }
      m.count = out; st.out = out; st.hidden = out === 0;
      m.instanceMatrix.updateRange.offset = 0; m.instanceMatrix.updateRange.count = Math.max(16, out * 16); m.instanceMatrix.needsUpdate = true; st.v = m.instanceMatrix.version;
      if (C) { m.instanceColor.updateRange.offset = 0; m.instanceColor.updateRange.count = Math.max(cs, out * cs); m.instanceColor.needsUpdate = true; st.cv = m.instanceColor.version; }
      A.forEach(function (x) { x.at.updateRange.offset = 0; x.at.updateRange.count = Math.max(x.sz, out * x.sz); x.at.needsUpdate = true; x.v = x.at.version; });
    }
    return {
      get managed() { return list.length; },
      update: function () {
        frames++;
        var now = performance.now(); if (now - lastScan > 500) { lastScan = now; candidates(); }
        // promote meshes that stayed untouched for 1.5 s (and at least 10 frames)
        watch.forEach(function (w, m) {
          if (m.__cull || m.userData.noCull) { watch.delete(m); return; }
          if (w.hit || m.instanceMatrix.version !== w.v || (m.instanceColor ? m.instanceColor.version : -1) !== w.c || m.count !== w.n) { watch.delete(m); m.userData.noCull = true; return; }
          if (frames - w.t > 10 && now - w.ms > 1500) { watch.delete(m); manage(m); }
        });
        if (!list.length) return;
        camera.updateWorldMatrix(true, false);
        // someone wrote the arrays directly or moved the mesh: give it back untouched
        for (var i = list.length - 1; i >= 0; i--) {
          var m = list[i], st = m.__cull, e = m.matrixWorld.elements, moved = false;
          for (var q = 0; q < 16; q++) if (e[q] !== st.wm[q]) { moved = true; break; }
          if (st.out != null && m.count !== st.out) { var wc = m.count; release(m); m.count = wc; continue; }   // the world set its own count
          if (moved || (st.v >= 0 && m.instanceMatrix.version !== st.v) || (st.C && st.cv >= 0 && m.instanceColor.version !== st.cv) || st.A.some(function (x) { return x.v != null && x.at.version !== x.v; })) release(m);
        }
        var far = camera.far, ce = camera.matrixWorld.elements, still = far === lastFar;
        for (var e2 = 0; e2 < 16 && still; e2++) if (Math.abs(ce[e2] - lastE[e2]) > 1e-4) still = false;
        if (still && !list.some(function (m) { return m.__cull.v < 0; })) return;
        lastE.set(ce); lastFar = far; CP.setFromMatrixPosition(camera.matrixWorld);
        PM.copy(camera.matrixWorld).invert().premultiply(camera.projectionMatrix); F.setFromProjectionMatrix(PM);
        for (i = 0; i < list.length; i++) pack(list[i], list[i].__cull, far);
      }
    };
  };

  K.decimate = function (geo, keep) {
    if (!geo || !geo.attributes.position || (geo.groups && geo.groups.length > 1)) return geo;
    var src = geo.index ? geo.toNonIndexed() : geo, pos = src.attributes.position, n = pos.count;
    if (!src.boundingBox) src.computeBoundingBox();
    var bb = src.boundingBox, size = new THREE.Vector3(); bb.getSize(size);
    var tris = n / 3, target = Math.max(8, tris * (keep || 0.3));
    // pick the grid so the cluster count lands near the target (surface ~ cells^2)
    var res = Math.max(3, Math.round(Math.sqrt(target / 2))), cs = Math.max(size.x, size.y, size.z) / res || 1;
    var names = Object.keys(src.attributes), acc = {}, cnt = [], map = new Map(), vid = new Int32Array(n);
    names.forEach(function (k) { acc[k] = []; });
    for (var i = 0; i < n; i++) {
      var kx = Math.floor((pos.getX(i) - bb.min.x) / cs), ky = Math.floor((pos.getY(i) - bb.min.y) / cs), kz = Math.floor((pos.getZ(i) - bb.min.z) / cs);
      var key = (kx * 1024 + ky) * 1024 + kz, c = map.get(key);
      if (c === undefined) { c = cnt.length; map.set(key, c); cnt.push(0); names.forEach(function (k) { var a = acc[k], s = src.attributes[k].itemSize; for (var j = 0; j < s; j++) a.push(0); }); }
      cnt[c]++; vid[i] = c;
      names.forEach(function (k) { var at = src.attributes[k], s = at.itemSize, a = acc[k]; for (var j = 0; j < s; j++) a[c * s + j] += at.array[i * s + j]; });
    }
    var out = new THREE.BufferGeometry(), m = cnt.length;
    names.forEach(function (k) {
      var s = src.attributes[k].itemSize, a = new Float32Array(m * s), A = acc[k];
      for (var c = 0; c < m; c++) for (var j = 0; j < s; j++) a[c * s + j] = A[c * s + j] / cnt[c];
      if (k === 'normal') for (c = 0; c < m; c++) { var x = a[c * 3], y = a[c * 3 + 1], z = a[c * 3 + 2], l = Math.hypot(x, y, z) || 1; a[c * 3] = x / l; a[c * 3 + 1] = y / l; a[c * 3 + 2] = z / l; }
      out.setAttribute(k, new THREE.BufferAttribute(a, s));
    });
    var idx = [];
    for (i = 0; i < n; i += 3) { var a0 = vid[i], b0 = vid[i + 1], c0 = vid[i + 2]; if (a0 !== b0 && b0 !== c0 && a0 !== c0) idx.push(a0, b0, c0); }
    if (idx.length < 9) return geo;
    out.setIndex(m > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    out.computeBoundingSphere(); out.computeBoundingBox(); out.userData.lodOf = geo.uuid;
    return out;
  };
  /* convenience: give an instanced mesh a far LOD and a draw distance (both scale with the graphics tier) */
  K.instLOD = function (m, o) {
    o = o || {}; if (!m || !m.isInstancedMesh) return m;
    if (o.far) m.userData.cullFar = o.far;
    if (o.dist && m.geometry.attributes.position.count > (o.minVerts || 300)) { var cache = K._lodCache || (K._lodCache = new Map()), g = cache.get(m.geometry); if (!g) { g = K.decimate(m.geometry, o.keep || 0.25); cache.set(m.geometry, g); } if (g !== m.geometry) m.userData.lod = { geometry: g, dist: o.dist }; }
    return m;
  };

  /* ---------------------------------------------------------------- input */
  K.Input = function (canvas) {
    var keys = {}, hits = {}, ups = {}, m = { dx: 0, dy: 0, wheel: 0, down: {}, hit: {}, locked: false };
    var pad = { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0, b: [], hit: [], connected: false };
    var input = { keys: keys, mouse: m, pad: pad, suspended: false, wantLock: true };
    function typing(e) { var t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'); }
    window.addEventListener('keydown', function (e) {
      if (typing(e) && e.code !== 'Escape' && e.code !== 'Enter') return;
      if (!keys[e.code] && !e.repeat) hits[e.code] = true;
      keys[e.code] = true;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].indexOf(e.code) >= 0 && !typing(e)) e.preventDefault();
    });
    window.addEventListener('keyup', function (e) { keys[e.code] = false; ups[e.code] = true; });
    window.addEventListener('blur', function () { for (var k in keys) keys[k] = false; m.down = {}; });
    canvas.addEventListener('mousedown', function (e) {
      m.down[e.button] = true; m.hit[e.button] = true;
      if (input.wantLock && !m.locked && canvas.requestPointerLock) { try { var p = canvas.requestPointerLock(); if (p && p.catch) p.catch(function () {}); } catch (er) {} }
    });
    window.addEventListener('mouseup', function (e) { m.down[e.button] = false; });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    window.addEventListener('mousemove', function (e) {
      if (m.locked || (m.down[0] && !input.wantLock) || m.down[2]) { m.dx += e.movementX || 0; m.dy += e.movementY || 0; }
    });
    canvas.addEventListener('wheel', function (e) { m.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    document.addEventListener('pointerlockchange', function () {
      var was = m.locked; m.locked = document.pointerLockElement === canvas;
      if (was && !m.locked && input.onUnlock) input.onUnlock();
    });
    function pollPad() {
      var gp = navigator.getGamepads ? navigator.getGamepads() : [], g = null;
      for (var i = 0; i < gp.length; i++) if (gp[i] && gp[i].connected) { g = gp[i]; break; }
      pad.connected = !!g; if (!g) return;
      var dz = function (v) { return Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85; };
      pad.lx = dz(g.axes[0] || 0); pad.ly = dz(g.axes[1] || 0); pad.rx = dz(g.axes[2] || 0); pad.ry = dz(g.axes[3] || 0);
      for (var j = 0; j < g.buttons.length; j++) { var p = g.buttons[j].pressed; pad.hit[j] = p && !pad.b[j]; pad.b[j] = p; }
      pad.lt = g.buttons[6] ? g.buttons[6].value : 0; pad.rt = g.buttons[7] ? g.buttons[7].value : 0;
    }
    input.down = function (c) { return !input.suspended && !!keys[c]; };
    input.hit = function (c) { return !input.suspended && !!hits[c]; };
    input.released = function (c) { return !!ups[c]; };
    input.padDown = function (i) { return !input.suspended && !!pad.b[i]; };
    input.padHit = function (i) { return !input.suspended && !!pad.hit[i]; };
    /* movement axes: x = strafe right, y = forward. WASD + arrows + left stick */
    input.move = function () {
      if (input.suspended) return { x: 0, y: 0 };
      var x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + pad.lx;
      var y = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - pad.ly;
      var l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      return { x: x, y: y };
    };
    /* look delta in radians this frame, already scaled by the player's sensitivity / invert setting */
    input.look = function (dt) {
      if (input.suspended) return { x: 0, y: 0 };
      var s = 0.0022 * (S.get('mouseSens') || 1), inv = S.get('invertY') ? -1 : 1;
      return { x: m.dx * s + pad.rx * 2.6 * dt * (S.get('mouseSens') || 1), y: (m.dy * s + pad.ry * 2.0 * dt * (S.get('mouseSens') || 1)) * inv };
    };
    input.lock = function () { input.wantLock = true; if (!m.locked && canvas.requestPointerLock) { try { var p = canvas.requestPointerLock(); if (p && p.catch) p.catch(function () {}); } catch (e) {} } };
    input.unlock = function () { if (document.exitPointerLock && m.locked) document.exitPointerLock(); };
    input.begin = pollPad;
    input.end = function () { for (var k in hits) delete hits[k]; for (var u in ups) delete ups[u]; m.hit = {}; m.dx = m.dy = 0; m.wheel = 0; };
    return input;
  };

  /* ---------------------------------------------------------------- HUD */
  K.Hud = function () {
    var root = document.createElement('div'); root.id = 'kit-hud'; document.body.appendChild(root);
    root.innerHTML =
      '<div class="k-fade"></div><div class="k-flashcard"></div>' +
      '<div class="k-cross"></div><div class="k-hitm"></div>' +
      '<div class="k-obj"><b></b><span></span></div>' +
      '<div class="k-compass"><div class="k-strip"></div><i class="k-needle"></i></div>' +
      '<div class="k-oc"><i></i><b></b><em></em></div>' +
      '<div class="k-toasts"></div><div class="k-center"><small></small><b></b></div>' +
      '<div class="k-bars"></div><div class="k-prompt"></div><div class="k-sub"><b></b><span></span></div>' +
      '<div class="k-choices"></div><div class="k-fps"></div><div class="k-hint"></div>';
    var q = function (s) { return root.querySelector(s); };
    var hud = { root: root };
    var esc = U.esc;
    hud.toast = function (html, cls) {
      var t = document.createElement('div'); t.className = 'k-toast ' + (cls || ''); t.innerHTML = html; q('.k-toasts').appendChild(t);
      setTimeout(function () { t.classList.add('out'); }, 2800); setTimeout(function () { t.remove(); }, 3300);
    };
    var lastPrompt = null;
    hud.prompt = function (html) { if (html === lastPrompt) return; lastPrompt = html; var p = q('.k-prompt'); if (html) { p.innerHTML = html; p.classList.add('on'); } else p.classList.remove('on'); };
    var subT = 0;
    hud.say = function (speaker, line, ms) {
      if (S.get('subtitles') === false) return;
      var s = q('.k-sub'); s.querySelector('b').textContent = speaker || ''; s.querySelector('span').textContent = line; s.classList.add('on');
      clearTimeout(subT); subT = setTimeout(function () { s.classList.remove('on'); }, ms || Math.max(2400, line.length * 55));
    };
    hud.objective = function (title, text) { var o = q('.k-obj'); if (!title) { o.classList.remove('on'); return; } o.querySelector('b').textContent = title; o.querySelector('span').textContent = text || ''; o.classList.add('on'); };
    hud.center = function (small, big, ms) {
      var c = q('.k-center'); c.querySelector('small').textContent = small || ''; c.querySelector('b').textContent = big || '';
      c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); setTimeout(function () { c.classList.remove('on'); }, ms || 3200);
    };
    hud.crosshair = function (on, style) { var c = q('.k-cross'); c.style.display = on ? 'block' : 'none'; c.className = 'k-cross ' + (style || ''); };
    hud.hitmarker = function (strong) { var h = q('.k-hitm'); h.className = 'k-hitm'; void h.offsetWidth; h.className = 'k-hitm on' + (strong ? ' strong' : ''); };
    hud.fade = function (v) { q('.k-fade').style.opacity = v; };
    hud.hint = function (html) { var h = q('.k-hint'); h.innerHTML = html || ''; h.classList.toggle('on', !!html); };
    hud.bar = function (id, label, color) {
      var el = document.createElement('div'); el.className = 'k-bar'; el.innerHTML = '<label>' + esc(label) + '</label><div><i></i><u></u></div><span></span>';
      el.style.setProperty('--c', color || '#7dffb2'); q('.k-bars').appendChild(el);
      var fill = el.querySelector('i'), ghost = el.querySelector('u'), txt = el.querySelector('span'), cur = 1, gh = 1;
      return {
        el: el,
        set: function (v, text) { v = U.clamp(v, 0, 1); if (v < cur) gh = Math.max(gh, cur); cur = v; fill.style.transform = 'scaleX(' + v + ')'; if (text != null) txt.textContent = text; },
        tick: function (dt) { gh = Math.max(cur, gh - dt * 0.5); ghost.style.transform = 'scaleX(' + gh + ')'; },
        show: function (on) { el.style.display = on ? '' : 'none'; },
        label: function (l) { el.querySelector('label').textContent = l; }
      };
    };
    // compass: markers [{yaw, color, label}] relative to world; heading = camera yaw (radians, 0 = -Z)
    var strip = q('.k-strip'), markEls = [];
    hud.compass = function (on) { q('.k-compass').classList.toggle('on', !!on); };
    hud.setCompass = function (heading, marks) {
      var W = 360, html = '';
      var card = [['N', 0], ['E', Math.PI / 2], ['S', Math.PI], ['W', -Math.PI / 2]];
      function place(yaw) { var d = ((yaw - heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI; return d; }
      card.forEach(function (c) { var d = place(c[1]); if (Math.abs(d) < 1.3) html += '<span style="transform:translateX(' + (d / 1.3 * W / 2).toFixed(1) + 'px)">' + c[0] + '</span>'; });
      (marks || []).forEach(function (mk) {
        var d = place(mk.yaw), cl = U.clamp(d, -1.3, 1.3);
        html += '<em style="transform:translateX(' + (cl / 1.3 * W / 2).toFixed(1) + 'px);--c:' + (mk.color || '#fff') + '"' + (Math.abs(d) > 1.3 ? ' class="edge"' : '') + '>' + (mk.label ? '<small>' + esc(mk.label) + '</small>' : '') + '</em>';
      });
      strip.innerHTML = html;
    };
    // credits chip
    var ocEl = q('.k-oc');
    hud.oc = function (amount, delta) {
      ocEl.querySelector('b').innerHTML = Math.round(amount).toLocaleString('en-IN') + '<small> OC</small>';
      if (delta) { var e = ocEl.querySelector('em'); e.textContent = (delta > 0 ? '+' : '') + delta; e.className = ''; void e.offsetWidth; e.className = delta > 0 ? 'up' : 'down'; ocEl.classList.remove('bump'); void ocEl.offsetWidth; ocEl.classList.add('bump'); }
    };
    // multiple choice (dialogue). options: [{label, key?}] -> cb(index | -1). allowText: shows a text box -> cb('text', value)
    var choiceCb = null, choiceN = 0;
    hud.choices = function (title, text, options, cb, allowText) {
      var c = q('.k-choices'); choiceCb = cb; choiceN = options.length;
      c.innerHTML = '<div class="k-ch-head"><b>' + esc(title || '') + '</b><p>' + esc(text || '') + '</p></div>' +
        options.map(function (o, i) { return '<button data-i="' + i + '"><kbd>' + (i + 1) + '</kbd>' + esc(o.label || o) + '</button>'; }).join('') +
        (allowText ? '<form class="k-say"><input maxlength="120" placeholder="Or type anything to say it… (Enter)" autocomplete="off"><button type="submit">SAY</button></form>' : '');
      c.classList.add('on');
      if (allowText) {
        var f = c.querySelector('form'), inp = f.querySelector('input');
        f.addEventListener('submit', function (e) { e.preventDefault(); var v = inp.value.trim(); if (v) { var cb2 = choiceCb; choiceCb = null; c.classList.remove('on'); cb2('text', v); } });
        setTimeout(function () { try { inp.focus({ preventScroll: true }); } catch (e) {} }, 60);
      }
    };
    hud.choicesOpen = function () { return !!choiceCb; };
    hud.closeChoices = function () { q('.k-choices').classList.remove('on'); var cb = choiceCb; choiceCb = null; return cb; };
    q('.k-choices').addEventListener('click', function (e) { var b = e.target.closest('button[data-i]'); if (b && choiceCb) { var cb = hud.closeChoices(); cb(+b.dataset.i); } });
    window.addEventListener('keydown', function (e) {
      if (!choiceCb) return;
      if (e.target && e.target.tagName === 'INPUT') {
        if (e.code === 'Escape') { var cb0 = hud.closeChoices(); cb0(-1); return; }
        var d = parseInt(e.key, 10);   // number keys still pick an option while the text box is empty
        if (!e.target.value && d >= 1 && d <= choiceN) { e.preventDefault(); var cbn = hud.closeChoices(); cbn(d - 1); }
        return;
      }
      var n = parseInt(e.key, 10);
      if (n >= 1 && n <= choiceN) { var cb = hud.closeChoices(); cb(n - 1); e.preventDefault(); }
      else if (e.code === 'Escape') { var cb2 = hud.closeChoices(); cb2(-1); }
    });
    var fpsEl = q('.k-fps'), fpsT = 0;
    hud.tickFps = function (dt, fps, scale) { fpsT += dt; if (fpsT < 0.5) return; fpsT = 0; var on = !!S.get('showFps'); fpsEl.style.display = on ? 'block' : 'none'; if (on) fpsEl.textContent = Math.round(fps) + ' fps · ' + Math.round(scale * 100) + '%'; };
    document.documentElement.style.setProperty('--k-ui', S.get('uiScale') || 1);
    OASIS.on('settings', function (s) { if (s.key === 'uiScale') document.documentElement.style.setProperty('--k-ui', s.value); });
    return hud;
  };

  /* ---------------------------------------------------------------- audio (all synthesised) */
  K.audio = (function () {
    var ctx = null, master, sfx, music, amb, verb, verbIn, noiseBuf, gestured = false;
    function vol(k) { return S.get('sound') === false ? 0 : (S.get('volume') == null ? 0.7 : S.get('volume')) * (k == null ? 1 : k); }
    function ensure() {
      if (!gestured) return null;
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
      master = ctx.createGain(); master.gain.value = vol(); master.connect(ctx.destination);
      var comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(master);
      sfx = ctx.createGain(); sfx.gain.value = S.get('sfxVolume') == null ? 0.8 : S.get('sfxVolume'); sfx.connect(comp);
      music = ctx.createGain(); music.gain.value = S.get('musicVolume') == null ? 0.5 : S.get('musicVolume'); music.connect(comp);
      amb = ctx.createGain(); amb.gain.value = S.get('ambienceVolume') == null ? 0.7 : S.get('ambienceVolume'); amb.connect(comp);
      // tiny algorithmic reverb
      verb = ctx.createConvolver(); var len = ctx.sampleRate * 2.2, ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (var c = 0; c < 2; c++) { var d = ir.getChannelData(c); for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
      verb.buffer = ir; verbIn = ctx.createGain(); verbIn.gain.value = 0.22; verbIn.connect(verb); verb.connect(comp);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); var nd = noiseBuf.getChannelData(0); for (var j = 0; j < nd.length; j++) nd[j] = Math.random() * 2 - 1;
      OASIS.on('settings', function () { var t = ctx.currentTime; master.gain.setTargetAtTime(vol(), t, 0.05); sfx.gain.setTargetAtTime(S.get('sfxVolume'), t, 0.05); music.gain.setTargetAtTime(S.get('musicVolume'), t, 0.05); amb.gain.setTargetAtTime(S.get('ambienceVolume'), t, 0.05); });
      return ctx;
    }
    ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { window.addEventListener(ev, function () { gestured = true; ensure(); }, { passive: true, capture: true }); });
    function bus(name) { return name === 'music' ? music : name === 'amb' ? amb : sfx; }
    function out(node, o) {
      var g = node; if (o.pan && ctx.createStereoPanner) { var p = ctx.createStereoPanner(); p.pan.value = U.clamp(o.pan, -1, 1); node.connect(p); g = p; }
      g.connect(bus(o.bus)); if (o.verb !== false) g.connect(verbIn);
    }
    var A = {
      get ready() { return !!ctx && ctx.state === 'running'; },
      ensure: ensure,
      /* one synthesised note. o: {type, vol, attack, slide (end freq), delay, bus, pan, q} */
      tone: function (f, dur, o) {
        if (!ensure()) return; o = o || {};
        var t = ctx.currentTime + (o.delay || 0), osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t); if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slide), t + dur);
        var v = o.vol == null ? 0.2 : o.vol;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + (o.attack || 0.008)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g); out(g, o); osc.start(t); osc.stop(t + dur + 0.05);
      },
      /* filtered noise burst. o: {vol, type: lowpass|bandpass|highpass, freq, slide, q, delay, bus, pan} */
      noise: function (dur, o) {
        if (!ensure()) return; o = o || {};
        var t = ctx.currentTime + (o.delay || 0), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = noiseBuf; s.loop = true; f.type = o.type || 'lowpass'; f.frequency.setValueAtTime(o.freq || 1200, t); f.Q.value = o.q || 0.7;
        if (o.slide) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.slide), t + dur);
        var v = o.vol == null ? 0.2 : o.vol;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + (o.attack || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        s.connect(f); f.connect(g); out(g, o); s.start(t, Math.random()); s.stop(t + dur + 0.05);
      },
      /* a looping ambience bed: rain, wind, surf, crowd hum. Returns {set(vol, freq)} */
      loop: function (o) {
        var h = { v: 0, f: o.freq || 800, node: null, set: function (v, f) { h.v = v; if (f) h.f = f; if (h.node) { var t = ctx.currentTime; h.node.g.gain.setTargetAtTime(v * (o.vol || 0.3), t, 0.3); h.node.f.frequency.setTargetAtTime(h.f, t, 0.3); } } };
        function build() {
          if (h.node || !ensure()) return;
          var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; s.loop = true;
          f.type = o.type || 'lowpass'; f.frequency.value = h.f; f.Q.value = o.q || 0.5; g.gain.value = 0;
          s.connect(f); f.connect(g); g.connect(bus(o.bus || 'amb')); s.start();
          if (o.lfo) { var l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = o.lfo; lg.gain.value = h.f * 0.35; l.connect(lg); lg.connect(f.frequency); l.start(); }
          h.node = { s: s, f: f, g: g }; h.set(h.v);
        }
        ['pointerdown', 'keydown'].forEach(function (ev) { window.addEventListener(ev, build, { passive: true }); });
        return h;
      },
      /* engine: two detuned saws + sub through a lowpass. set(rpm 0..1, load 0..1) */
      engine: function (o) {
        o = o || {}; var e = { node: null, set: function () {} };
        function build() {
          if (e.node || !ensure()) return;
          var a = ctx.createOscillator(), b = ctx.createOscillator(), sub = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
          a.type = o.type || 'sawtooth'; b.type = 'square'; sub.type = 'sine'; f.type = 'lowpass'; f.Q.value = 3; g.gain.value = 0;
          [a, b, sub].forEach(function (x) { x.connect(f); x.start(); }); f.connect(g); g.connect(sfx);
          e.node = { a: a, b: b, sub: sub, f: f, g: g };
          e.set = function (rpm, load, on) {
            var t = ctx.currentTime, base = (o.base || 38) + rpm * (o.range || 140);
            a.frequency.setTargetAtTime(base, t, 0.05); b.frequency.setTargetAtTime(base * 1.503, t, 0.05); sub.frequency.setTargetAtTime(base * 0.5, t, 0.05);
            f.frequency.setTargetAtTime(300 + rpm * 1800 + load * 900, t, 0.06);
            g.gain.setTargetAtTime(on === false ? 0 : (o.vol || 0.07) * (0.55 + load * 0.45), t, 0.08);
          };
        }
        ['pointerdown', 'keydown'].forEach(function (ev) { window.addEventListener(ev, build, { passive: true }); });
        return e;
      },
      /* NPC "voice": babbled syllables with a pitch personal to the speaker, timed to the line */
      voice: function (seed, text, o) {
        if (!ensure()) return; o = o || {};
        var r = K.rng(seed * 9973 + 7), base = (o.pitch || (110 + r() * 160)), n = Math.min(14, Math.ceil(text.length / 7));
        for (var i = 0; i < n; i++) A.tone(base * (0.85 + r() * 0.4), 0.07 + r() * 0.05, { type: r() > 0.5 ? 'triangle' : 'square', vol: 0.025, delay: i * 0.085, slide: base * (0.8 + r() * 0.5), verb: false });
      },
      /* UI and reward cues shared by every world */
      ui: function () { A.tone(880, 0.06, { type: 'triangle', vol: 0.06, verb: false }); },
      coin: function () { [988, 1319, 1760].forEach(function (f, i) { A.tone(f, 0.25, { type: 'triangle', vol: 0.08, delay: i * 0.06 }); }); },
      success: function () { [523, 659, 784, 1047].forEach(function (f, i) { A.tone(f, 0.5, { type: 'triangle', vol: 0.09, delay: i * 0.09 }); A.tone(f / 2, 0.6, { type: 'sine', vol: 0.05, delay: i * 0.09 }); }); },
      thud: function (v) { A.noise(0.25, { vol: 0.3 * (v || 1), freq: 400, slide: 60 }); A.tone(70, 0.25, { vol: 0.25 * (v || 1), slide: 40 }); },
      step: function (soft) { A.noise(0.07, { vol: soft ? 0.03 : 0.05, type: 'bandpass', freq: 900 + Math.random() * 500, q: 1.2, verb: false }); },
      splash: function () { A.noise(0.12, { vol: 0.05, type: 'highpass', freq: 2500, verb: false }); },
      get ctx() { return ctx; }
    };
    return A;
  })();

  /* ---------------------------------------------------------------- OASIS Credits link */
  K.oc = {
    cap: 2000,
    balance: function () { return OASIS.wallet.balance(); },
    /* earn OC from gameplay. key (optional) makes it once-only. Daily cap per world keeps it sane. */
    earn: function (amount, reason, key) {
      var dayKey = 'ocToday.' + OASIS.util.today(), save = K.save, today = save.get(dayKey, 0);
      amount = Math.min(Math.floor(amount), K.oc.cap - today); if (amount <= 0) { if (K.hud) K.hud.toast('Daily OC limit reached in ' + U.esc(K.world.name)); return null; }
      var tx = OASIS.wallet.earn(amount, reason, K.world.id, key ? K.world.id + ':' + key : null);
      if (tx) { save.set(dayKey, today + amount); if (K.hud) K.hud.oc(OASIS.wallet.balance(), amount); K.audio.coin(); }
      return tx;
    },
    spend: function (amount, reason, key) {
      var tx = OASIS.wallet.spend(amount, reason, K.world.id, key ? K.world.id + ':' + key : null);
      if (tx && K.hud) K.hud.oc(OASIS.wallet.balance(), -amount);
      return tx;
    }
  };

  /* ---------------------------------------------------------------- pause menu */
  K.Pause = function (o) {
    var el = document.createElement('div'); el.id = 'kit-pause'; document.body.appendChild(el);
    var open = false, tab = 'main';
    function slider(key, label, min, max, step, fmt) {
      var v = S.get(key); return '<label class="k-f"><span>' + label + '</span><input type="range" data-k="' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '"><output>' + (fmt ? fmt(v) : v) + '</output></label>';
    }
    function toggle(key, label) { return '<label class="k-f"><span>' + label + '</span><button class="k-sw" data-t="' + key + '" aria-checked="' + !!S.get(key) + '"></button></label>'; }
    var pct = function (v) { return Math.round(v * 100) + '%'; };
    function render() {
      var a = OASIS.account ? OASIS.account.current() : { name: 'Guest' };
      var body = '';
      if (tab === 'main') {
        body = '<button class="k-btn hi" data-a="resume">Resume</button>' +
          (o.links || []).map(function (l, i) { return '<button class="k-btn" data-l="' + i + '">' + U.esc(l.label) + '</button>'; }).join('') +
          '<button class="k-btn" data-tab="settings">Settings</button><button class="k-btn" data-tab="controls">Controls</button>' +
          '<button class="k-btn ghost" data-a="oasis">Back to OASIS</button>';
      } else if (tab === 'settings') {
        body = '<div class="k-set">' +
          '<h4>Controls</h4>' + slider('mouseSens', 'Look sensitivity', 0.2, 3, 0.05, function (v) { return (+v).toFixed(2) + '×'; }) + toggle('invertY', 'Invert look up/down') +
          '<h4>Camera</h4>' + slider('fov', 'Field of view', 55, 100, 1, function (v) { return v + '°'; }) + toggle('cameraShake', 'Camera shake') +
          '<h4>Sound</h4>' + slider('volume', 'Master', 0, 1, 0.05, pct) + slider('sfxVolume', 'Effects', 0, 1, 0.05, pct) + slider('ambienceVolume', 'Ambience', 0, 1, 0.05, pct) + slider('musicVolume', 'Music', 0, 1, 0.05, pct) +
          '<h4>Display</h4><label class="k-f"><span>Render scale</span><select data-s="renderScale">' + [['auto', 'Auto (smoothest)'], ['1', '100%'], ['0.85', '85%'], ['0.7', '70%'], ['0.5', '50%']].map(function (x) { return '<option value="' + x[0] + '"' + (String(S.get('renderScale')) === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label>' +
          '<label class="k-f"><span>Graphics quality</span><select data-s="gfx">' + [['auto', 'Auto (by device)'], ['ultra', 'Ultra'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']].map(function (x) { return '<option value="' + x[0] + '"' + (String(S.get('gfx') || 'auto') === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label>' +
          '<h4>Advanced graphics</h4>' + [['gfxShadows', 'Shadows'], ['gfxAO', 'Ambient occlusion'], ['gfxAA', 'Anti-aliasing'], ['gfxDetail', 'Surface and texture detail'], ['gfxView', 'View distance'], ['gfxFx', 'Effects (particles, light shafts, motion blur)']].map(function (g) {
            var opts = g[0] === 'gfxAA' ? [['auto', 'Follow preset'], ['taa', 'TAA (sharpest in motion)'], ['fxaa', 'FXAA (fastest)'], ['off', 'Off']] : [['auto', 'Follow preset'], ['ultra', 'Ultra'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low'], ['off', 'Off']];
            return '<label class="k-f"><span>' + g[1] + '</span><select data-s="' + g[0] + '">' + opts.map(function (x) { return '<option value="' + x[0] + '"' + (String(S.get(g[0]) || 'auto') === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label>';
          }).join('') + (K.gpuName ? '<p class="k-gpu">Graphics card: ' + U.esc(K.gpuName) + (K.quality ? ' · running ' + U.esc((K.stage && K.stage.look && K.stage.look.tier) || '') : '') + '</p>' : '') +
          toggle('showFps', 'Show frame rate') + toggle('subtitles', 'Subtitles') +
          '</div><button class="k-btn ghost" data-tab="main">Back</button>';
      } else {
        body = '<div class="k-controls">' + (o.controls || '') + '</div><button class="k-btn ghost" data-tab="main">Back</button>';
      }
      el.innerHTML = '<div class="k-pbox"><div class="k-ptitle"><small>' + U.esc(a.name) + ' · O-Account</small><b>' + U.esc(K.world.name) + '</b></div>' + body + '</div>';
    }
    el.addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return;
      K.audio.ui();
      if (t.dataset.tab) { tab = t.dataset.tab; render(); return; }
      if (t.dataset.t) { S.set(t.dataset.t, !S.get(t.dataset.t)); render(); return; }
      if (t.dataset.a === 'resume') api.close();
      if (t.dataset.a === 'oasis') K.backToOasis();
      if (t.dataset.l != null) o.links[+t.dataset.l].go();
    });
    el.addEventListener('input', function (e) {
      var k = e.target.dataset.k; if (k) { S.set(k, +e.target.value); var out = e.target.nextElementSibling; if (out) out.textContent = e.target.value; }
      if (e.target.dataset.s) S.set(e.target.dataset.s, e.target.value);
    });
    var api = {
      get open() { return open; },
      show: function () { if (open) return; open = true; tab = 'main'; render(); el.classList.add('on'); if (o.onOpen) o.onOpen(); },
      close: function () { if (!open) return; open = false; el.classList.remove('on'); if (o.onClose) o.onClose(); },
      toggle: function () { if (open) api.close(); else api.show(); }
    };
    return api;
  };
  K.backToOasis = function () {
    try { sessionStorage.setItem('oasis.returning', '1'); } catch (e) {}
    if (K.hud) K.hud.fade(1);
    setTimeout(function () { location.href = K.root + 'OASIS.html'; }, 350);
  };

  /* ---------------------------------------------------------------- particles */
  K.Particles = function (scene, max, o) {
    o = o || {};
    var pos = new Float32Array(max * 3), col = new Float32Array(max * 3), size = new Float32Array(max), alpha = new Float32Array(max);
    var vel = new Float32Array(max * 3), life = new Float32Array(max), life0 = new Float32Array(max), size0 = new Float32Array(max), drag = new Float32Array(max), grav = new Float32Array(max);
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(size, 1)); g.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1));
    var mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: o.map || K.glowTex() }, uScale: { value: 400 } },
      vertexShader: 'attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float uScale; void main(){ vC=color; vA=alpha; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = size*uScale/max(0.1,-mv.z); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC*t.rgb, t.a*vA); if(gl_FragColor.a<0.01) discard; }',
      transparent: true, depthWrite: false, blending: o.normal ? THREE.NormalBlending : THREE.AdditiveBlending
    });
    var pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 10; scene.add(pts);
    var next = 0, idle = 0;
    for (var i = 0; i < max; i++) pos[i * 3 + 1] = -1e5;
    var P = {
      mesh: pts,
      /* spawn(x,y,z, vx,vy,vz, color(THREE.Color|hex), life s, size m, gravity, drag) */
      spawn: function (x, y, z, vx, vy, vz, c, l, s, gr, dr) {
        var j = next; next = (next + 1) % max; idle = 0; pts.visible = true;
        pos[j * 3] = x; pos[j * 3 + 1] = y; pos[j * 3 + 2] = z; vel[j * 3] = vx; vel[j * 3 + 1] = vy; vel[j * 3 + 2] = vz;
        if (typeof c === 'number') { col[j * 3] = (c >> 16 & 255) / 255; col[j * 3 + 1] = (c >> 8 & 255) / 255; col[j * 3 + 2] = (c & 255) / 255; }
        else { col[j * 3] = c.r; col[j * 3 + 1] = c.g; col[j * 3 + 2] = c.b; }
        life[j] = life0[j] = l || 1; size0[j] = s || 0.2; grav[j] = gr == null ? 9.8 : gr; drag[j] = dr == null ? 1 : dr;
      },
      burst: function (p, n, speed, c, l, s, gr, up) {
        for (var i = 0; i < n; i++) {
          var a = Math.random() * 6.283, b = Math.random() * 2 - 1, r = Math.sqrt(1 - b * b), v = speed * (0.3 + Math.random() * 0.7);
          P.spawn(p.x, p.y, p.z, Math.cos(a) * r * v, Math.abs(b) * v * (up == null ? 1 : up) + (up ? speed * 0.3 : 0), Math.sin(a) * r * v, c, (l || 0.8) * (0.6 + Math.random() * 0.6), s, gr, 2);
        }
      },
      update: function (dt, pxScale) {
        mat.uniforms.uScale.value = pxScale || 400;
        if (idle > 1) return;                       // nothing alive and the buffers already say so
        var live = 0;
        for (var i = 0; i < max; i++) {
          if (life[i] <= 0) { if (alpha[i] !== 0) { alpha[i] = 0; pos[i * 3 + 1] = -1e5; } continue; }
          live++;
          life[i] -= dt; var k = Math.max(0, life[i] / life0[i]), d = Math.exp(-drag[i] * dt);
          vel[i * 3] *= d; vel[i * 3 + 2] *= d; vel[i * 3 + 1] = vel[i * 3 + 1] * d - grav[i] * dt;
          pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
          alpha[i] = Math.min(1, k * 2.2); size[i] = size0[i] * (0.4 + k * 0.6);
        }
        g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.attributes.size.needsUpdate = true; g.attributes.alpha.needsUpdate = true;
        if (!live) { idle++; if (idle > 1) pts.visible = false; } else idle = 0;
      }
    };
    return P;
  };

  /* ---------------------------------------------------------------- crowd of humanoids
     Every body part is one InstancedMesh shared by all people, so 200 animated people cost
     about a dozen draw calls. A person is a plain object you move around:
       var p = crowd.add({ skin, top, bottom, hair, glow, coat, umbrella, hat, prop, height })
       p.pos.set(x, y, z); p.yaw = a; p.speed = 1.4;  p.pose = 'walk'|'idle'|'talk'|'wave'|'fall'|'cower'|'attack'|'sit'|'cheer'
     crowd.update(dt, cameraPosition) animates them. */
  K.Crowd = function (scene, max, o) {
    o = o || {};
    var std = function (rough, metal) { return new THREE.MeshStandardMaterial({ roughness: rough, metalness: metal || 0 }); };
    function cyl(rt, rb, h, seg, y0) { var g = new THREE.CylinderGeometry(rt, rb, h, seg || 7); g.translate(0, y0 == null ? -h / 2 : y0, 0); return g; }
    var torsoG = new THREE.CylinderGeometry(0.19, 0.15, 0.56, 8); torsoG.scale(1, 1, 0.62); torsoG.translate(0, 0.28, 0);
    var headG = new THREE.SphereGeometry(0.115, 12, 10); headG.scale(0.92, 1.08, 1); headG.translate(0, 0.12, 0);
    var hairG = new THREE.SphereGeometry(0.125, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55); hairG.translate(0, 0.14, -0.01);
    var hatG = new THREE.CylinderGeometry(0.14, 0.15, 0.1, 10); hatG.translate(0, 0.25, 0);
    var visorG = new THREE.BoxGeometry(0.2, 0.035, 0.03); visorG.translate(0, 0.14, 0.105);
    var armG = cyl(0.055, 0.042, 0.62, 7);
    var handG = new THREE.SphereGeometry(0.045, 6, 5); handG.translate(0, -0.64, 0);
    var legG = cyl(0.078, 0.058, 0.9, 7);
    var footG = new THREE.BoxGeometry(0.1, 0.06, 0.22); footG.translate(0, -0.9, 0.04);
    var pelvisG = new THREE.CylinderGeometry(0.16, 0.17, 0.18, 8); pelvisG.scale(1, 1, 0.66);
    var coatG = new THREE.CylinderGeometry(0.2, 0.3, 0.62, 10, 1, true); coatG.translate(0, -0.22, 0);
    var umbG = new THREE.ConeGeometry(0.62, 0.24, 12, 1, true); umbG.translate(0, 0.0, 0);
    var umbRimG = new THREE.TorusGeometry(0.62, 0.012, 4, 24); umbRimG.rotateX(Math.PI / 2); umbRimG.translate(0, -0.12, 0);
    var propG = o.propGeometry || (function () { var g = new THREE.BoxGeometry(0.05, 0.05, 0.6); g.translate(0, -0.62, 0.25); return g; })();
    var parts = {};
    function part(name, geo, mat) { var m = new THREE.InstancedMesh(geo, mat, max); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = !!o.shadows; m.receiveShadow = false; scene.add(m); parts[name] = m; return m; }
    var skinM = std(0.6), clothM = std(0.85), hairM = std(0.7), glowM = new THREE.MeshBasicMaterial({ toneMapped: false }), umbM = std(0.35, 0.1);
    umbM.side = THREE.DoubleSide; umbM.transparent = true; umbM.opacity = 0.92;
    var coatM = std(0.65); coatM.side = THREE.DoubleSide;
    var propM = o.propMaterial || std(0.3, 0.8);
    part('torso', torsoG, clothM); part('pelvis', pelvisG, clothM); part('head', headG, skinM); part('hair', hairG, hairM); part('hat', hatG, hairM);
    part('visor', visorG, glowM); part('armL', armG, clothM); part('armR', armG, clothM); part('handL', handG, skinM); part('handR', handG, skinM);
    part('legL', legG, clothM); part('legR', legG, clothM); part('footL', footG, hairM); part('footR', footG, hairM);
    part('coat', coatG, coatM); part('umb', umbG, umbM); part('umbRim', umbRimG, glowM); part('prop', propG, propM);
    var people = [], free = [];
    for (var i = max - 1; i >= 0; i--) free.push(i);
    var ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
    Object.keys(parts).forEach(function (k) { for (var j = 0; j < max; j++) parts[k].setMatrixAt(j, ZERO); });
    var col = new THREE.Color();
    function setCol(name, idx, hex) { col.set(hex); parts[name].setColorAt(idx, col); }
    var crowd = {
      parts: parts, people: people, drawDistance: o.drawDistance || 140,
      add: function (a) {
        if (!free.length) return null; a = a || {};
        var idx = free.pop();
        var p = { idx: idx, pos: new THREE.Vector3(), yaw: 0, speed: 0, phase: Math.random() * 6, pose: 'idle', poseT: 0, h: a.height || 1, a: a, visible: true,
          lookYaw: 0, lean: 0, fall: 0, arm: 0, bob: 0 };
        setCol('torso', idx, a.top || '#334'); setCol('pelvis', idx, a.bottom || '#223'); setCol('head', idx, a.skin || '#c89b7b'); setCol('hair', idx, a.hair || '#1a1410');
        setCol('hat', idx, a.hatColor || a.hair || '#111'); setCol('visor', idx, a.glow || '#000'); setCol('armL', idx, a.sleeve || a.top || '#334'); setCol('armR', idx, a.sleeve || a.top || '#334');
        setCol('handL', idx, a.skin || '#c89b7b'); setCol('handR', idx, a.skin || '#c89b7b'); setCol('legL', idx, a.bottom || '#223'); setCol('legR', idx, a.bottom || '#223');
        setCol('footL', idx, a.shoes || '#111'); setCol('footR', idx, a.shoes || '#111'); setCol('coat', idx, a.coat || '#222'); setCol('umb', idx, a.umbrella || '#223');
        setCol('umbRim', idx, a.umbrellaGlow || a.glow || '#000'); setCol('prop', idx, a.propColor || '#889');
        Object.keys(parts).forEach(function (k) { if (parts[k].instanceColor) parts[k].instanceColor.needsUpdate = true; });
        people.push(p); return p;
      },
      remove: function (p) { var i = people.indexOf(p); if (i < 0) return; people.splice(i, 1); Object.keys(parts).forEach(function (k) { parts[k].setMatrixAt(p.idx, ZERO); }); free.push(p.idx); },
      update: function (dt, cam) {
        var dd = crowd.drawDistance * crowd.drawDistance;
        for (var i = 0; i < people.length; i++) {
          var p = people[i];
          var d2 = cam ? p.pos.distanceToSquared(cam) : 0;
          if (!p.visible || d2 > dd) { if (p._shown !== false) { hide(p); p._shown = false; } continue; }
          p._shown = true;
          pose(p, dt, d2 < 2500);
        }
        Object.keys(parts).forEach(function (k) { parts[k].instanceMatrix.needsUpdate = true; });
      }
    };
    function hide(p) { Object.keys(parts).forEach(function (k) { parts[k].setMatrixAt(p.idx, ZERO); }); }
    var R = new THREE.Matrix4(), M = new THREE.Matrix4(), T = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), Sc = new THREE.Vector3();
    function local(base, x, y, z, rx, ry, rz, out) { E.set(rx || 0, ry || 0, rz || 0); Q.setFromEuler(E); V.set(x, y, z); Sc.set(1, 1, 1); T.compose(V, Q, Sc); out.multiplyMatrices(base, T); return out; }
    var tmp = new THREE.Matrix4(), chest = new THREE.Matrix4(), hips = new THREE.Matrix4();
    function pose(p, dt, near) {
      var a = p.a, sp = p.speed, t = (p.poseT += dt);
      p.phase += dt * (sp > 0.05 ? 2.2 + sp * 1.9 : 0);
      var walkAmp = Math.min(1, sp / 1.6) * (sp > 3.5 ? 1.25 : 0.75), s = Math.sin(p.phase), c = Math.cos(p.phase);
      var bob = Math.abs(c) * 0.05 * walkAmp;
      var fallT = p.pose === 'fall' ? Math.min(1, t * 3) : 0;
      if (p.fall > 0 && p.pose !== 'fall') p.fall = Math.max(0, p.fall - dt * 2.5); else p.fall = Math.max(p.fall, fallT);
      E.set(-p.fall * 1.45, p.yaw, 0, 'YXZ'); Q.setFromEuler(E); V.copy(p.pos); V.y += bob - p.fall * 0.75; Sc.set(p.h, p.h, p.h);
      R.compose(V, Q, Sc);
      var breathe = Math.sin(t * 1.7 + p.idx) * 0.012;
      var leanF = p.lean + (sp > 3.5 ? 0.18 : 0.04 * walkAmp) + (p.pose === 'cower' ? 0.5 : 0);
      local(R, 0, 0.95, 0, 0, s * 0.12 * walkAmp, 0, hips);
      parts.pelvis.setMatrixAt(p.idx, hips);
      local(hips, 0, 0.06, 0, leanF, -s * 0.1 * walkAmp, 0, chest);
      tmp.copy(chest); tmp.elements[5] *= 1 + breathe; parts.torso.setMatrixAt(p.idx, tmp);
      var hy = p.lookYaw, hx = p.pose === 'talk' ? Math.sin(t * 3) * 0.06 : p.pose === 'cower' ? 0.4 : 0;
      local(chest, 0, 0.58, 0, hx - leanF * 0.6, hy, 0, M); parts.head.setMatrixAt(p.idx, M);
      parts.hair.setMatrixAt(p.idx, a.hat ? ZERO : M); parts.hat.setMatrixAt(p.idx, a.hat ? M : ZERO); parts.visor.setMatrixAt(p.idx, a.glow ? M : ZERO);
      // arms
      var aL = s * 0.7 * walkAmp, aR = -s * 0.7 * walkAmp, zl = 0.08, zr = -0.08, armRx = 0, armLx = 0;
      if (p.pose === 'wave') { aR = -2.6 + Math.sin(t * 9) * 0.25; zr = -0.5; }
      if (p.pose === 'talk') { aR = -0.5 + Math.sin(t * 2.3) * 0.3; aL = -0.25 + Math.sin(t * 1.7 + 1) * 0.2; }
      if (p.pose === 'cheer') { aR = aL = -2.8 + Math.sin(t * 10) * 0.2; zr = -0.3; zl = 0.3; }
      if (p.pose === 'cower') { aR = aL = -1.9; zr = -0.6; zl = 0.6; }
      if (p.pose === 'attack') { var k = Math.min(1, t / 0.35); aR = -2.6 + k * 3.2; zr = -0.2; }
      if (p.pose === 'aim') { aR = -1.5; aL = -1.35; zl = -0.35; }
      if (p.pose === 'sit') { aR = aL = -0.4; }
      if (a.umbrella && p.pose !== 'fall' && p.pose !== 'wave' && p.pose !== 'attack') { aR = -1.25; zr = -0.25; }
      if (p.arm) aR = p.arm;
      local(chest, 0.235, 0.5, 0, aL, 0, zl, M); parts.armL.setMatrixAt(p.idx, M); parts.handL.setMatrixAt(p.idx, M);
      local(chest, -0.235, 0.5, 0, aR, 0, zr, M); parts.armR.setMatrixAt(p.idx, M); parts.handR.setMatrixAt(p.idx, M);
      if (a.prop) parts.prop.setMatrixAt(p.idx, M); else parts.prop.setMatrixAt(p.idx, ZERO);
      if (a.umbrella && p.pose !== 'fall') { local(M, 0, -0.62, 0, -aR - leanF, 0, -zr, tmp); local(tmp, 0, 0.85, 0, 0, 0, 0, M); parts.umb.setMatrixAt(p.idx, M); parts.umbRim.setMatrixAt(p.idx, a.umbrellaGlow ? M : ZERO); }
      else { parts.umb.setMatrixAt(p.idx, ZERO); parts.umbRim.setMatrixAt(p.idx, ZERO); }
      // legs
      var lL = -s * 0.75 * walkAmp, lR = s * 0.75 * walkAmp;
      if (p.pose === 'sit') { lL = lR = -1.4; }
      local(hips, 0.095, 0, 0, lL, 0, 0, M); parts.legL.setMatrixAt(p.idx, M); parts.footL.setMatrixAt(p.idx, M);
      local(hips, -0.095, 0, 0, lR, 0, 0, M); parts.legR.setMatrixAt(p.idx, M); parts.footR.setMatrixAt(p.idx, M);
      if (a.coat) { local(hips, 0, 0.08, 0, Math.max(Math.abs(lL), Math.abs(lR)) * 0.3, 0, 0, M); parts.coat.setMatrixAt(p.idx, M); } else parts.coat.setMatrixAt(p.idx, ZERO);
    }
    return crowd;
  };

  /* ---------------------------------------------------------------- start: wire everything */
  /* K.start({ id, name, root:'../../', canvas, stage:{...}, controls:'html', links:[{label, go}], update(dt,t), ready() })
     Returns the context. update() is called every frame with a clamped dt; it is skipped while paused. */
  K.start = function (o) {
    K.world = { id: o.id, name: o.name };
    K.root = o.root || '../../';
    K.save = OASIS.account ? OASIS.account.store(o.id) : { get: function (k, d) { return OASIS.store.get('save.' + o.id + '.' + k, d); }, set: function (k, v) { OASIS.store.set('save.' + o.id + '.' + k, v); } };
    var canvas = o.canvas || document.getElementById('view');
    var stage = K.Stage(canvas, o.stage || {});
    var input = K.Input(canvas);
    var hud = K.hud = K.Hud();
    hud.oc(OASIS.wallet.balance());
    OASIS.on('wallet', function () { hud.oc(OASIS.wallet.balance()); });
    var ctx = { stage: stage, scene: stage.scene, camera: stage.camera, input: input, hud: hud, time: 0, paused: false, uiMode: false };
    var pause = K.Pause({ controls: o.controls, links: o.links, onOpen: function () { ctx.paused = true; input.unlock(); if (o.onPause) o.onPause(true); }, onClose: function () { ctx.paused = false; if (!ctx.uiMode) input.lock(); if (o.onPause) o.onPause(false); } });
    ctx.pause = pause;
    input.onUnlock = function () { if (!ctx.uiMode && !pause.open) pause.show(); };
    window.addEventListener('keydown', function (e) {
      if (e.code === 'Escape' && !hud.choicesOpen() && !(e.target && e.target.tagName === 'INPUT')) { if (ctx.uiMode && o.onEscape && o.onEscape()) return; pause.toggle(); }
      if (e.code === 'KeyP' && !(e.target && e.target.tagName === 'INPUT') && !hud.choicesOpen()) pause.toggle();
    });
    /* setUI(true) frees the mouse for menus/dialogue without opening the pause menu */
    ctx.setUI = function (on) { ctx.uiMode = on; input.suspended = on; if (on) input.unlock(); else if (!pause.open) input.lock(); hud.root.classList.toggle('ui', on); };
    // the OASIS tray (toolbox, calendar, personalise) floats over worlds too: free the mouse while it is open
    var shellWasUI = false;
    OASIS.on('shell-modal', function (on) { if (on) { shellWasUI = ctx.uiMode; if (!shellWasUI) ctx.setUI(true); } else if (!shellWasUI) ctx.setUI(false); });
    ctx.shake = 0;
    var last = performance.now() / 1000, started = false;
    function frame(nowMs) {
      requestAnimationFrame(frame);
      var now = nowMs / 1000, dt = Math.min(0.05, Math.max(0, now - last)); last = now;
      input.begin();
      if (input.padHit(9)) pause.toggle();
      if (!ctx.paused) { ctx.time += dt; try { o.update(dt, ctx.time, ctx); } catch (e) { report(e); } }
      if (K.fxTick) K.fxTick(ctx.paused ? 0 : dt, stage.camera, stage.renderer.domElement.height);
      if (!stage.busy) stage.render(dt, ctx.time);
      hud.tickFps(dt, stage.fps, stage.scale);
      input.end();
      if (!started) { started = true; T.firstFrame = Math.round(performance.now()); setTimeout(function () { if (OASIS.loaderDone) OASIS.loaderDone(); hud.root.classList.add('on'); if (o.ready) o.ready(ctx); }, 120); }
    }
    // build the world, warm shaders, then go. Load timings (ms since navigation) land in OASIS.Kit.timings.
    K.stage = stage;   // handy for debugging and load/perf measurements
    var T = K.timings = { scripts: Math.round(performance.now()) };
    try { if (o.build) o.build(ctx); } catch (e) { report(e); }
    try { if (K.Surface && stage.look && o.surface) K.surfaceCount = K.Surface.auto(stage.scene, o.surface); } catch (e) { report(e); }
    T.build = Math.round(performance.now());
    // fast start: shaders compile in parallel on the next frame (after the world script has finished adding things)
    requestAnimationFrame(function () {
      var tip = document.querySelector('#oasis-loader .tip'), base = tip ? tip.textContent : '';
      stage.prepare(function (f, a, n) { if (tip && n > 3 && f < 1) tip.textContent = 'Preparing graphics ' + Math.round(f * 100) + '%'; })
        .then(function (r) { if (tip) tip.textContent = base; K.prepared = r; T.prepare = Math.round(performance.now()); requestAnimationFrame(frame); },
              function (e) { report(e); stage.warm(); requestAnimationFrame(frame); });
    });
    return ctx;
  };

  /* visible errors instead of a silent black screen */
  var shown = 0;
  function report(e) {
    console.error(e);
    if (shown++ > 2) return;
    var b = document.getElementById('kit-err'); if (!b) { b = document.createElement('div'); b.id = 'kit-err'; b.setAttribute('role', 'alert'); document.body.appendChild(b); }
    b.textContent = K.world.name + ' hit an error: ' + (e && e.message || e) + ' (press F12 for details)'; b.style.display = 'block';
  }
  K.report = report;
  window.addEventListener('error', function (e) { if (e.target && e.target !== window && e.target.src) report('could not load ' + e.target.src); else if (e.message) report(e.message); }, true);
})(window.OASIS);
