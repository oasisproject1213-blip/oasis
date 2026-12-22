/* =====================================================================================
   DIGITAL WILDS · land: terrain (streamed LOD chunks), sky with day and night, water,
   biome props, GPU grass and flowers, height fog with sun glow, weather and storms.
   Everything is procedural (no textures, no model files). World shape: biomes.js.

   DW.weather         BLOOM -> WANE -> TEMPEST -> WANE cycle. DW.weather.set('TEMPEST')
   DW.time            time of day (hours). DW.time.h = 21 for night. 1 game hour = 1 real minute
   DW.warn(...)       ground telegraph decals (lightning, monster attacks)
   DW.collide(p, r)   pushes a point out of trees / rocks / pylons
   DW.atmoPatch(mat)  give any material the Wilds' height fog + sun glow

   EXPAND: new biome props -> PROPS below. New weather -> PHASES + LOOKS.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit;
  var DW = window.DW;
  var HALF = DW.HALF, N = DW.N, STEP = DW.STEP, P = DW.P, SIZE = DW.SIZE, ss = DW.ss;
  var V3 = THREE.Vector3;

  /* ---------------------------------------------------------------- colliders (grid) */
  var CELL = 16, grid = {};
  function addCol(x, z, r, kind) { var c = { x: x, z: z, r: r, kind: kind }; var ix = Math.floor(x / CELL), iz = Math.floor(z / CELL); (grid[ix + ',' + iz] = grid[ix + ',' + iz] || []).push(c); return c; }
  DW.addCol = addCol;
  DW.collide = function (p, r) {
    var ix = Math.floor(p.x / CELL), iz = Math.floor(p.z / CELL), hit = false;
    for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) {
      var L = grid[(ix + a) + ',' + (iz + b)]; if (!L) continue;
      for (var n = 0; n < L.length; n++) { var c = L[n], dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 1e-4) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; hit = true; } }
    }
    return hit;
  };

  /* ---------------------------------------------------------------- atmosphere (shared by every material) */
  var atmoU = DW.atmoU = { uAtmoSun: { value: new V3(0.5, 0.6, -0.4) }, uAtmoSunCol: { value: new V3(1, 0.9, 0.7) }, uAtmoFogCol: { value: new V3(0.8, 0.75, 0.66) }, uAtmoD: { value: 0.0012 }, uAtmoH: { value: 0.012 } };
  DW.ATMO_GLSL = [
    'uniform vec3 uAtmoSun, uAtmoSunCol, uAtmoFogCol; uniform float uAtmoD, uAtmoH;',
    'vec3 atmo(vec3 col, vec3 wp){',
    '  vec3 d = wp - cameraPosition; float dist = length(d); vec3 v = d/max(dist,0.001);',
    '  float h0 = max(cameraPosition.y, -10.0), h1 = max(wp.y, -10.0), dh = h1 - h0;',
    '  float integ = abs(dh) > 0.05 ? (exp(-uAtmoH*h0) - exp(-uAtmoH*h1)) / (uAtmoH*dh) : exp(-uAtmoH*h0);',
    '  float f = 1.0 - exp(-uAtmoD*dist*integ);',
    '  float s = pow(max(dot(v, uAtmoSun), 0.0), 7.0);',
    '  return mix(col, uAtmoFogCol + uAtmoSunCol*s, clamp(f, 0.0, 1.0)); }'
  ].join('\n');
  var atmoKey = 0;
  DW.atmoPatch = function (m) {
    if (!m || m.userData.atmo || m.isShaderMaterial || m.isPointsMaterial || m.isLineBasicMaterial || m.isSpriteMaterial) return;
    if (m.fog === false) return;
    m.userData.atmo = true;
    var prev = m.onBeforeCompile, key = m.userData.ckey || ('m' + (atmoKey++));
    m.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      Object.keys(atmoU).forEach(function (k) { sh.uniforms[k] = atmoU[k]; });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAtmoWP;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 aw = vec4(transformed,1.0);\n#ifdef USE_INSTANCING\naw = instanceMatrix*aw;\n#endif\nvAtmoWP = (modelMatrix*aw).xyz; }');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAtmoWP;\n' + DW.ATMO_GLSL)
        .replace('#include <fog_fragment>', 'gl_FragColor.rgb = atmo(gl_FragColor.rgb, vAtmoWP);');
    };
    m.customProgramCacheKey = function () { return 'atmo|' + key + '|' + (prev ? prev.toString().length : 0); };
    m.needsUpdate = true;
  };
  DW.atmoPatchAll = function (root) { root.traverse(function (o) { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(DW.atmoPatch); }); };
  /* surface detail: 3-octave noise in object space -> colour breakup + a bump that fades out before it can alias */
  DW.DETAIL_GLSL = [
    'float dt_h(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }',
    'float dt_n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);',
    '  return mix(mix(mix(dt_h(i),dt_h(i+vec3(1,0,0)),f.x), mix(dt_h(i+vec3(0,1,0)),dt_h(i+vec3(1,1,0)),f.x),f.y), mix(mix(dt_h(i+vec3(0,0,1)),dt_h(i+vec3(1,0,1)),f.x), mix(dt_h(i+vec3(0,1,1)),dt_h(i+vec3(1,1,1)),f.x),f.y), f.z); }',
    'float dt_fbm(vec3 p){ return dt_n(p)*0.5 + dt_n(p*2.13)*0.3 + dt_n(p*4.7)*0.2; }',
    'vec3 dt_bump(vec3 nrm, vec3 vp, float h, float k){ vec3 dpx = dFdx(vp), dpy = dFdy(vp); float hx = dFdx(h), hy = dFdy(h); vec3 a1 = cross(dpy, nrm), a2 = cross(nrm, dpx); float dd = dot(dpx, a1); vec3 gg = sign(dd)*(hx*a1 + hy*a2)*k; return normalize(abs(dd)*nrm - gg); }'
  ].join('\n');
  /* MeshStandardMaterial reading K.merge's per-vertex colour + glow (own cache key, unlike the kit's) */
  DW.glowN = DW.glowN || { value: 1 };   // night boost for every glow (crystal leaves, fungus), set by the land each frame
  DW.mat = function (o) {
    o = o || {};
    var glow = o.glow == null ? 2.2 : o.glow;
    var m = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: o.env == null ? 0.55 : o.env, roughness: o.roughness == null ? 0.8 : o.roughness, metalness: o.metalness || 0, flatShading: !!o.flat, side: o.side || THREE.FrontSide, transparent: !!o.transparent, opacity: o.opacity == null ? 1 : o.opacity });
    var det = o.detail == null ? 1 : o.detail, df = (o.detailF || 2.2).toFixed(2), db = (o.bump == null ? 0.5 : o.bump).toFixed(2);
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uGlowN = DW.glowN;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float emissive; varying float vEm; varying vec3 vDP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEm = emissive; vDP = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlowN; varying float vEm; varying vec3 vDP;\n' + DW.DETAIL_GLSL).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vEm * ' + glow.toFixed(2) + ' * uGlowN;');
      if (det) sh.fragmentShader = sh.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 dtP = vDP*' + df + '; float dtAA = 1.0 - smoothstep(0.15, 0.6, length(fwidth(dtP))*2.0); float dtH = dt_fbm(dtP); diffuseColor.rgb *= mix(1.0, 0.72 + dtH*0.56, dtAA*0.85);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = dt_bump(normal, -vViewPosition, dtH, ' + db + '*dtAA);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (dtH-0.5)*0.25*dtAA, 0.05, 1.0);');
    };
    m.extensions = { derivatives: true };
    m.userData.ckey = 'dwmat' + glow + (o.flat ? 'f' : '') + (o.side === THREE.DoubleSide ? 'd' : '') + det + df + db;
    DW.atmoPatch(m);
    return m;
  };

  /* ---------------------------------------------------------------- weather + time */
  var PHASES = [{ id: 'BLOOM', dur: 180 }, { id: 'WANE', dur: 60, next: 'TEMPEST' }, { id: 'TEMPEST', dur: 120 }, { id: 'WANE', dur: 45, next: 'BLOOM' }];
  DW.PHASE_DUR = { BLOOM: 180, WANE: 60, TEMPEST: 120 };
  function V(a, b, c) { return new V3(a, b, c); }
  var LOOKS = {
    BLOOM: { sun: V(1.0, 0.92, 0.78), sunI: 1.8, hemiS: V(0.55, 0.66, 0.85), hemiG: V(0.34, 0.28, 0.18), hemiI: 0.42, top: V(0.16, 0.34, 0.7), hor: V(0.82, 0.78, 0.7), fogD: 0.0009, dust: 0, cloud: 0.42, dry: 0.0, exp: 1.0, wind: 0.12 },
    WANE: { sun: V(1.0, 0.7, 0.45), sunI: 1.5, hemiS: V(0.62, 0.52, 0.52), hemiG: V(0.3, 0.2, 0.14), hemiI: 0.4, top: V(0.2, 0.22, 0.44), hor: V(0.95, 0.66, 0.46), fogD: 0.0016, dust: 0.18, cloud: 0.62, dry: 0.55, exp: 1.04, wind: 0.32 },
    TEMPEST: { sun: V(0.9, 0.55, 0.38), sunI: 0.62, hemiS: V(0.46, 0.34, 0.36), hemiG: V(0.2, 0.13, 0.1), hemiI: 0.44, top: V(0.13, 0.09, 0.17), hor: V(0.56, 0.36, 0.28), fogD: 0.006, dust: 1, cloud: 1, dry: 0.85, exp: 1.12, wind: 1.0 }
  };
  var cur = {}; Object.keys(LOOKS.BLOOM).forEach(function (k) { var v = LOOKS.BLOOM[k]; cur[k] = v.clone ? v.clone() : v; });
  var W = DW.weather = { idx: 0, t: 0, look: cur, get phase() { return PHASES[W.idx].id; }, get left() { return PHASES[W.idx].dur - W.t; }, get tempest() { return PHASES[W.idx].id === 'TEMPEST'; },
    get nextName() { var p = PHASES[W.idx]; return p.next || PHASES[(W.idx + 1) % PHASES.length].id; },
    get dur() { return PHASES[W.idx].dur; },
    storm: 'dust', biome: 0, onChange: null, onStrike: null,
    set: function (id) { for (var n = 0; n < PHASES.length; n++) if (PHASES[n].id === id) { W.idx = n; W.t = 0; if (W.onChange) W.onChange(id); return; } },
    skip: function () { W.t = PHASES[W.idx].dur; }
  };
  var T = DW.time = { h: 9.0, rate: 1 / 60, night: 0, day: 1, sunDir: new V3(), moonDir: new V3(),
    label: function () { var h = Math.floor(T.h), m = Math.floor((T.h - h) * 60); return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; } };

  /* ---------------------------------------------------------------- ground telegraphs */
  var warnMat = function () {
    return new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Color(1, 0.35, 0.2) }, uP: { value: 0 }, uT: { value: 0 }, uKind: { value: 0 }, uA: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uC; uniform float uP,uT,uKind,uA; varying vec2 vUv; void main(){ vec2 c=vUv-0.5; float a;' +
        ' if(uKind<0.5){ float r=length(c)*2.0; if(r>1.0) discard; float edge=smoothstep(0.86,0.97,r)*(1.0-smoothstep(0.97,1.0,r)); float fill=step(r,uP)*0.28; float pulse=0.5+0.5*sin(uT*18.0); a=edge*(0.75+0.25*pulse)+fill+ smoothstep(uP-0.04,uP,r)*(1.0-smoothstep(uP,uP+0.02,r))*0.8; }' +
        ' else { float e=max(smoothstep(0.44,0.5,abs(c.x)), 0.0); float fill=step(vUv.y,uP)*0.25; float chev=step(0.5,fract(vUv.y*8.0-uT*3.0))*0.12; a=e*0.9+fill+chev; }' +
        ' gl_FragColor=vec4(uC*2.2, a*uA); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
    });
  };
  var warns = [];
  DW.warn = function (x, z, r, dur, color, kind, yaw, len) {
    var w = null;
    for (var n = 0; n < warns.length; n++) if (!warns[n].on) { w = warns[n]; break; }
    if (!w) { if (warns.length > 24 || !DW.scene) return null; var m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 8, 8), warnMat()); m.rotation.x = -Math.PI / 2; m.renderOrder = 5; m.frustumCulled = false; DW.scene.add(m); w = { mesh: m }; warns.push(w); }
    w.on = true; w.t = 0; w.dur = dur; w.x = x; w.z = z; w.r = r; w.kind = kind === 'rect' ? 1 : 0; w.yaw = yaw || 0; w.len = len || r; w.auto = false;
    var u = w.mesh.material.uniforms; u.uC.value.set(color == null ? 0xff5a3a : color); u.uKind.value = w.kind;
    w.mesh.visible = true; placeWarn(w);
    return w;
  };
  function placeWarn(w) {
    var m = w.mesh;
    if (w.kind === 0) { m.scale.set(w.r * 2, w.r * 2, 1); m.position.set(w.x, DW.ground(w.x, w.z) + 0.35, w.z); m.rotation.order = 'XYZ'; m.rotation.set(-Math.PI / 2, 0, 0); }
    else {
      var cx = w.x + Math.sin(w.yaw) * w.len / 2, cz = w.z + Math.cos(w.yaw) * w.len / 2;
      m.scale.set(w.r * 2, w.len, 1); m.position.set(cx, DW.ground(cx, cz) + 0.5, cz);
      m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, w.yaw + Math.PI, 0);
    }
  }
  DW.unwarn = function (w) { if (w) { w.on = false; w.mesh.visible = false; } };

  /* ================================================================ build */
  DW.buildLand = function (ctx) {
    var scene = ctx.scene, stage = ctx.stage, tier = stage.tier; DW.scene = scene;
    var land = { tier: tier };
    DW.genWorld();
    /* propLod: props further than this (m, from the edge of their cell) draw a simplified mesh. main.js's frame governor
       scales it, the prop view distance and the grass density at run time through DW.perf (see main.js PERF). */
    var Q = DW.QUALITY = { high: { lod: [300, 640, 1150], props: 1, grass: 95000, gs: 60, view: 1, propLod: 150 }, balanced: { lod: [220, 480, 900], props: 0.7, grass: 56000, gs: 50, view: 0.8, propLod: 100 }, low: { lod: [160, 360, 720], props: 0.45, grass: 22000, gs: 40, view: 0.6, propLod: 90 } }[tier] || { lod: [240, 520, 950], props: 0.75, grass: 30000, gs: 68, view: 0.85, propLod: 200 };
    var PF = DW.perf = DW.perf || {}; if (PF.view == null) PF.view = 1; if (PF.lod == null) PF.lod = 1; if (PF.grass == null) PF.grass = 1;

    /* --- lights */
    var hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); scene.add(hemi);
    var sun = new THREE.DirectionalLight(0xffffff, 2); scene.add(sun); scene.add(sun.target);
    if (stage.renderer.shadowMap.enabled) {
      sun.castShadow = true; var sm = tier === 'high' ? 2048 : 1024; sun.shadow.mapSize.set(sm, sm);
      var sc = sun.shadow.camera; sc.left = -75; sc.right = 75; sc.top = 75; sc.bottom = -75; sc.near = 10; sc.far = 520; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.6;
    }
    scene.fog = new THREE.FogExp2(0xcccccc, 0.002);   // only switches fog on in three's shaders; DW.atmo does the real work
    try {
      var envScene = new THREE.Scene(), eg = new THREE.SphereGeometry(10, 32, 16), ec = [], ep = eg.attributes.position, c0 = new THREE.Color();
      for (var q0 = 0; q0 < ep.count; q0++) { var yy = ep.getY(q0) / 10; if (yy > 0) c0.setRGB(0.5, 0.62, 0.85).lerp(new THREE.Color(0.95, 0.85, 0.7), Math.pow(1 - yy, 4)); else c0.setRGB(0.35, 0.28, 0.2).lerp(new THREE.Color(0.7, 0.6, 0.45), Math.pow(1 + yy, 6)); ec.push(c0.r, c0.g, c0.b); }
      eg.setAttribute('color', new THREE.Float32BufferAttribute(ec, 3));
      envScene.add(new THREE.Mesh(eg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
      var sunBlob = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.4, 4.5) })); sunBlob.position.set(5, 6, -3.5); envScene.add(sunBlob);
      var pm = new THREE.PMREMGenerator(stage.renderer); scene.environment = pm.fromScene(envScene, 0.02).texture; pm.dispose();
    } catch (e) { /* no IBL on very old GPUs */ }

    /* --- CC0 photo textures (assets/dw-cc0, see its README): each is a data-URL script, inserted on demand so it works
       from file://. DW.cc0.get(name, cb) -> THREE.Texture (linear; shaders decode sRGB themselves), t.userData.avg = mean
       linear colour (for colour transfer onto the procedural palette). Missing bundle = the procedural look stays. */
    var CC0 = DW.cc0 = (function () {
      var base = '../../assets/dw-cc0/tex/', cache = {}, waits = {}, ani = 4;
      try { ani = Math.min(tier === 'high' ? 8 : tier === 'low' ? 2 : 4, stage.renderer.capabilities.getMaxAnisotropy()); } catch (e) { }
      function avgOf(img) {
        try {
          var c = document.createElement('canvas'); c.width = c.height = 16; var x = c.getContext('2d'); x.drawImage(img, 0, 0, 16, 16);
          var d = x.getImageData(0, 0, 16, 16).data, r = 0, g = 0, b = 0, n = 0;
          for (var i = 0; i < d.length; i += 4) { if (d[i + 3] < 120) continue; r += Math.pow(d[i] / 255, 2.2); g += Math.pow(d[i + 1] / 255, 2.2); b += Math.pow(d[i + 2] / 255, 2.2); n++; }
          return n ? new V3(r / n, g / n, b / n) : new V3(0.5, 0.5, 0.5);
        } catch (e) { return new V3(0.5, 0.5, 0.5); }
      }
      function get(name, cb) {
        if (!name) return null;
        if (name in cache) { if (cb) cb(cache[name] || null); return cache[name] || null; }   // cb(null) = bundle missing
        if (waits[name]) { if (cb) waits[name].push(cb); return null; }
        waits[name] = cb ? [cb] : [];
        function done(t) { var l = waits[name] || []; delete waits[name]; cache[name] = t || false; l.forEach(function (f) { f(t || null); }); }
        function fromUrl() {
          var url = window.DW_CC0 && window.DW_CC0[name]; if (!url) return done(null);
          new THREE.TextureLoader().load(url, function (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ani; t.userData = t.userData || {}; t.userData.avg = avgOf(t.image); t.needsUpdate = true; done(t); }, undefined, function () { done(null); });
          try { delete window.DW_CC0[name]; } catch (e) { }
        }
        if (window.DW_CC0 && window.DW_CC0[name]) { fromUrl(); return null; }
        var s = document.createElement('script'); s.src = base + name + '.js'; s.async = true; s.onload = fromUrl; s.onerror = function () { done(null); };
        document.head.appendChild(s); return null;
      }
      function drop(name) { var t = cache[name]; if (t) t.dispose(); delete cache[name]; }
      return { get: get, drop: drop, cache: cache };
    })();
    function flatTex(r, g, b) { var t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; t.userData = t.userData || {}; t.userData.avg = new V3(Math.pow(r / 255, 2.2), Math.pow(g / 255, 2.2), Math.pow(b / 255, 2.2)); return t; }
    var TEX_W = flatTex(255, 255, 255), TEX_N = flatTex(128, 128, 255);

    /* --- image-based light from a real golden-hour sky (CC0 sky_golden_hdr). Decoded once in the background, downsampled
       to 256x128, sun clamped, turned so its sun sits where our afternoon sun is, and normalised to the brightness of the
       procedural env above so no material's balance shifts; then PMREM -> scene.environment. Skipped on the low tier. */
    land.envInfo = { src: 'procedural' };
    if (tier !== 'low') setTimeout(function () {
      function add(src, cb) { var s = document.createElement('script'); s.src = src; s.async = true; s.onload = cb; s.onerror = function () { land.envInfo.err = 'missing ' + src; }; document.head.appendChild(s); }
      function build() {
        try {
          var url = window.DW_CC0 && window.DW_CC0.sky_golden_hdr; if (!url || !THREE.RGBELoader) return; delete window.DW_CC0.sky_golden_hdr;
          var bin = atob(url.slice(url.indexOf(',') + 1)), u8 = new Uint8Array(bin.length); url = null;
          for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
          var hd = new THREE.RGBELoader().setDataType(THREE.FloatType).parse(u8.buffer); if (!hd || !hd.data) return;
          var W0 = hd.width, H0 = hd.height, src = hd.data, OW = 256, OH = 128, out = new Float32Array(OW * OH * 4);
          var best = -1, bu = 0;   // brightest texel = the sun
          for (var y = 0; y < H0; y += 2) for (var x = 0; x < W0; x += 2) { var j = (y * W0 + x) * 3, l = src[j] + src[j + 1] + src[j + 2]; if (l > best) { best = l; bu = x / W0; } }
          var shift = (Math.atan2(-0.42, -0.73) / (Math.PI * 2) + 0.5) - bu, sx = W0 / OW, sy = H0 / OH, sum = 0, n = 0;
          for (y = 0; y < OH; y++) for (x = 0; x < OW; x++) {
            var r = 0, g = 0, b = 0, c = 0, u0 = ((x / OW - shift) % 1 + 1) % 1, x0 = Math.floor(u0 * W0), y0 = Math.floor(y * sy);
            for (var yy = 0; yy < sy; yy += 2) for (var xx = 0; xx < sx; xx += 2) { var k = ((y0 + yy) * W0 + ((x0 + xx) % W0)) * 3; r += Math.min(src[k], 24); g += Math.min(src[k + 1], 24); b += Math.min(src[k + 2], 24); c++; }
            var o = ((OH - 1 - y) * OW + x) * 4; out[o] = r / c; out[o + 1] = g / c; out[o + 2] = b / c; out[o + 3] = 1;   // rows flipped here (v=1 = up)
            if (y < OH / 2) { sum += (out[o] + out[o + 1] + out[o + 2]) / 3; n++; }   // mean of the sky half
          }
          var norm = 0.78 / Math.max(1e-4, sum / Math.max(1, n));
          for (i = 0; i < out.length; i += 4) { out[i] *= norm; out[i + 1] *= norm; out[i + 2] *= norm; }
          var et = new THREE.DataTexture(out, OW, OH, THREE.RGBAFormat, THREE.FloatType); et.flipY = false; et.minFilter = et.magFilter = THREE.NearestFilter; et.needsUpdate = true;
          var pm2 = new THREE.PMREMGenerator(stage.renderer), rt = pm2.fromEquirectangular(et);
          var old = scene.environment; scene.environment = rt.texture; pm2.dispose(); et.dispose(); if (old && old.dispose) old.dispose();
          land.envInfo = { src: 'sky_golden_hdr', w: W0, h: H0, norm: +norm.toFixed(3), sunU: +bu.toFixed(3) };
        } catch (e) { land.envInfo = { src: 'procedural', err: String(e && e.message || e) }; }
      }
      add('../../lib/three-r128/examples/js/loaders/RGBELoader.js', function () { add('../../assets/dw-cc0/tex/sky_golden_hdr.js', build); });
    }, 4000);

    /* baked noise (round 5 perf): one 512x512 tiling RGBA texture replaces every per-pixel hash noise in the terrain shader.
       R,G = smooth value noise, 64 lattice cells per tile (tn(p) = R at p/64); B = cell-edge distance (Worley d2-d1, x0.6),
       A = cell id, 32 cells per tile. Each tn() was 4 sin() + hashes, each cellEdge 18 sin(): now one texture read. */
    var NOISE_T = (function () {
      var S = 512, d = new Uint8Array(S * S * 4), seed = 1234567;
      function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
      function lat(P) { var a = new Float32Array(P * P); for (var i = 0; i < a.length; i++) a[i] = rnd(); return a; }
      function vn(L, P, x, y, c) {
        var px = S / P, cx = Math.floor(x / px), cy = Math.floor(y / px), fx = (x - cx * px) / px, fy = (y - cy * px) / px;
        fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); var x1 = (cx + 1) % P, y1 = (cy + 1) % P;
        var a = L[cy * P + cx], b = L[cy * P + x1], e = L[y1 * P + cx], f = L[y1 * P + x1];
        return (a + (b - a) * fx) + ((e + (f - e) * fx) - (a + (b - a) * fx)) * fy;
      }
      var LR = lat(64), LG = lat(64), WP = 32, wpt = [], wid = [];
      for (var i = 0; i < WP * WP; i++) { wpt.push(rnd(), rnd()); wid.push(rnd()); }
      for (var y = 0; y < S; y++) for (var x = 0; x < S; x++) {
        var k = (y * S + x) * 4, sx = x + 0.5, sy = y + 0.5;
        d[k] = Math.round(vn(LR, 64, sx, sy) * 255); d[k + 1] = Math.round(vn(LG, 64, sx, sy) * 255);
        var ux = sx / S * WP, uy = sy / S * WP, ix = Math.floor(ux), iy = Math.floor(uy), d1 = 8, d2 = 8, id = 0;
        for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) {
          var gx = ix + ox, gy = iy + oy, wx = ((gx % WP) + WP) % WP, wy = ((gy % WP) + WP) % WP, j = wy * WP + wx;
          var dx = gx + wpt[j * 2] - ux, dy = gy + wpt[j * 2 + 1] - uy, dd = Math.sqrt(dx * dx + dy * dy);
          if (dd < d1) { d2 = d1; d1 = dd; id = wid[j]; } else if (dd < d2) d2 = dd;
        }
        d[k + 2] = Math.round(Math.min(1, (d2 - d1) / 0.6) * 255); d[k + 3] = Math.round(id * 255);
      }
      var t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true; t.needsUpdate = true; return t;
    })();
    DW.NOISE_T = NOISE_T;   // shared with other land shaders

    /* --- terrain: 14 x 14 chunks, 4 levels of detail streamed around the camera */
    var terrU = { uDry: { value: 0 }, uTime: { value: 0 }, uNight: { value: 0 }, uNT: { value: NOISE_T },
      // photo splat for the land you're in: ground A (+normal), ground B, cliff (+normal, triplanar on slopes)
      uGA: { value: TEX_W }, uGAn: { value: TEX_N }, uGB: { value: TEX_W }, uCl: { value: TEX_W }, uCln: { value: TEX_N },
      uGAavg: { value: new V3(1, 1, 1) }, uGBavg: { value: new V3(1, 1, 1) }, uClavg: { value: new V3(1, 1, 1) },
      uGs: { value: new THREE.Vector3(5, 13, 0) }, uCs: { value: 12 }, uTexAmt: { value: 0 }, uNrmAmt: { value: 0 },
      uTexFar: { value: tier === 'high' ? 240 : tier === 'low' ? 110 : 170 },
      uGC: { value: new THREE.Vector4(0, 0, 0, 20) }, uGOcc: { value: 1 }, uSunC: { value: new V3() }, uSunD: { value: new V3(0, 1, 0) }, uStrawAmt: { value: tier === 'low' ? 0.7 : 1 } };   // grass carpet centre (xz) + radius, shade amount
    var tmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0, envMapIntensity: 0.35 });
    var LPF = { hn: 0, r4: 1 };   // land.perfTest switches (A/B only): hn = old hash noise, r4 = round-4 far cliffs / cover / side light
    tmat.onBeforeCompile = function (sh) {
      Object.keys(terrU).forEach(function (kk) { sh.uniforms[kk] = terrU[kk]; });
      sh.fragmentShader = '#define DW_HN ' + LPF.hn + '\n#define DW_R4 ' + (LPF.r4 ? '1.0' : '0.0') + '\n' + sh.fragmentShader;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMat; attribute float aGr; attribute vec4 aCov; varying vec4 vMat; varying vec3 vWP; varying vec3 vWN; varying float vGr; varying vec4 vCov;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat; vWP = (modelMatrix*vec4(position,1.0)).xyz; vWN = normal; vGr = aGr; vCov = aCov;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDry,uTime,uNight; varying vec4 vMat; varying vec3 vWP; varying vec3 vWN; varying float vGr; varying vec4 vCov;\n' +
        'uniform sampler2D uGA,uGAn,uGB,uCl,uCln,uNT; uniform vec3 uGAavg,uGBavg,uClavg,uGs; uniform float uCs,uTexAmt,uNrmAmt,uTexFar,uGOcc,uStrawAmt; uniform vec4 uGC; uniform vec3 uSunC,uSunD;\n' +
        'vec3 dw_lin(vec3 c){ return c*c*(c*0.3+0.7); }\n' +   // cheap sRGB -> linear
        'vec3 dw_chroma(vec3 r){ float l = dot(r, vec3(0.3,0.59,0.11)); return mix(vec3(l), r, 0.55); }\n' +
        'float th(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }\n' +
        // round 5: baked noise lookups (see NOISE_T) instead of sin-hash value noise / 9-tap Voronoi per pixel
        // DW_HN 1 = the old per-pixel sin-hash noise (A/B test switch, land.perfTest)
        '#if DW_HN\nfloat tn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(th(i),th(i+vec2(1,0)),f.x),mix(th(i+vec2(0,1)),th(i+vec2(1,1)),f.x),f.y); }\nfloat tn2(vec2 p){ return tn(p+17.0); }\n' +
        'float cellEdge(vec2 p){ vec2 i=floor(p), f=fract(p); float d1=8.0, d2=8.0; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 o=vec2(th(i+g),th(i+g+17.3)); float d=length(g+o-f); if(d<d1){ d2=d1; d1=d; } else if(d<d2) d2=d; } return d2-d1; }\n' +
        'vec2 cellE(vec2 p){ vec2 i=floor(p), f=fract(p); float d1=8.0, d2=8.0, id=0.0; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 o=vec2(th(i+g),th(i+g+17.3)); float d=length(g+o-f); if(d<d1){ d2=d1; d1=d; id=th(i+g+5.7); } else if(d<d2) d2=d; } return vec2(d2-d1, id); }\n#else\n' +
        'float tn(vec2 p){ return texture2D(uNT, p*0.015625).r; }\nfloat tn2(vec2 p){ return texture2D(uNT, p*0.015625).g; }\n' +
        'float cellEdge(vec2 p){ return texture2D(uNT, p*0.03125).b*0.6; }\n' +
        'vec2 cellE(vec2 p){ vec2 v = texture2D(uNT, p*0.03125).ba; return vec2(v.x*0.6, v.y); }\n#endif')
        .replace('#include <color_fragment>', '#include <color_fragment>\n' +
          'float tdist = length(vWP - cameraPosition);\n' +
          'float dn = tn(vWP.xz*0.45)*0.55 + tn(vWP.xz*1.9)*0.3 + tn(vWP.xz*7.0)*0.15*(1.0-smoothstep(30.0,90.0,tdist));\n' +
          'float steep = 1.0 - clamp(vWN.y, 0.0, 1.0);\n' +
          'float strata = tn(vec2(vWP.y*1.7, (vWP.x+vWP.z)*0.04))*steep;\n' +
          'diffuseColor.rgb *= 0.78 + dn*0.42 - strata*0.18;\n' +
          'vec3 dry = vec3(dot(diffuseColor.rgb, vec3(0.5,0.4,0.1)))*vec3(1.25,1.0,0.62);\n' +
          'diffuseColor.rgb = mix(diffuseColor.rgb, dry, uDry*(1.0-steep)*0.55*(1.0-vMat.x)*(1.0-vMat.z));\n' +
          // snow: bright, bluish, with glints
          'float snow = smoothstep(0.25, 0.6, vMat.x + (dn-0.5)*0.4) * smoothstep(0.35, 0.15, steep*0.6);\n' +
          'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86,0.9,0.97)*(0.92+dn*0.1), snow);\n' +
          // salt crust: polygon cracks
          'float salt = vMat.z * (1.0-smoothstep(120.0, 260.0, tdist));\n' +
          'if(salt > 0.01){ float ce = cellEdge(vWP.xz*0.32); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(0.78,0.74,0.72), salt*(1.0-smoothstep(0.02,0.09,ce))); diffuseColor.rgb += salt*0.06*(1.0-smoothstep(0.0,0.03,ce)); }\n' +
          // wet ground near fen water
          'diffuseColor.rgb *= 1.0 - vMat.w*smoothstep(-2.4,-3.6,vWP.y)*0.35;\n' +
          // photo splat: the CC0 scans are colour-transferred onto the procedural palette (tex / its mean colour), so every land
          // keeps its art-directed hue while getting real pebbles, cracks and litter. Two scales + macro noise against tiling,
          // cliff_side triplanar on slopes, fades back to the procedural colour with distance.
          'float tW = uTexAmt*(1.0-smoothstep(uTexFar*0.5, uTexFar, tdist)); float cW = 0.0; vec2 tUV = vWP.xz/uGs.x; vec2 tUV2 = mat2(0.8,-0.6,0.6,0.8)*vWP.xz/(uGs.x*2.9)+0.37; float tMac = 0.5;\n' +
          // grass cover of this spot (flat, not salt/snow): drives the straw layer and keeps the bare-dirt photo out of the meadow
          'float gc = smoothstep(0.05, 0.45, vGr) * (1.0-smoothstep(0.18, 0.42, steep)) * (1.0-vMat.z) * (1.0-snow);\n' +
          'if(tW > 0.003){\n' +
          '  tMac = tn(vWP.xz*0.019)*0.65 + tn(vWP.xz*0.077)*0.35;\n' +
          '  vec3 ga = mix(dw_lin(texture2D(uGA, tUV).rgb), dw_lin(texture2D(uGA, tUV2).rgb), smoothstep(0.38,0.62,tMac)) / uGAavg;\n' +
          '  if(uGs.z > 0.5){ float bm = smoothstep(0.42, 0.72, tn(vWP.xz*0.045+11.0)*0.7 + tn(vWP.xz*0.29)*0.3) * (1.0-gc*0.8); ga = mix(ga, dw_lin(texture2D(uGB, vWP.xz/uGs.y).rgb)/uGBavg, bm); }\n' +
          '  cW = smoothstep(0.24, 0.5, steep + (tMac-0.5)*0.16);\n' +
          '  vec3 rt = ga;\n' +
          '  if(cW > 0.01){ vec2 an = abs(vWN.xz); an /= (an.x+an.y+1e-4);\n' +
          '    vec3 cl = (dw_lin(texture2D(uCl, vec2(vWP.z, vWP.y)/uCs).rgb)*an.x + dw_lin(texture2D(uCl, vec2(vWP.x, vWP.y)/uCs).rgb)*an.y) / uClavg;\n' +
          '    rt = mix(rt, cl, cW); }\n' +
          '  rt = clamp(dw_chroma(rt), 0.22, 2.4);\n' +
          '  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*rt, tW);\n' +
          '}\n' +
          // far cliffs: past the photo range mesas, canyon walls and spire bases get strata bands, slope darkening and a
          // large-scale cliff triplanar instead of going flat beige (round 4)
          'float fW = DW_R4 * smoothstep(uTexFar*0.45, uTexFar*0.9, tdist) * smoothstep(0.28, 0.55, steep);\n' +
          'if(fW > 0.01){\n' +
          '  float bnd = vWP.y*0.3 + tn(vec2((vWP.x+vWP.z)*0.012, vWP.y*0.02))*6.0;\n' +
          '  float b1 = smoothstep(0.3, 0.7, abs(fract(bnd)-0.5)*2.0), b2 = smoothstep(0.62, 0.9, tn2(vec2(bnd*0.45, 3.0)));\n' +
          '  vec3 rc = diffuseColor.rgb * mix(vec3(0.82,0.78,0.76), vec3(1.1,1.04,0.96), b1) * mix(1.0, 0.74, b2) * (1.0 - steep*0.38);\n' +
          // round 5: one planar read on the dominant horizontal axis instead of a 2-read triplanar (far away the seam is invisible)
          '  vec2 an2 = abs(vWN.xz); vec3 cl2 = dw_lin(texture2D(uCl, (an2.x > an2.y ? vWP.zy : vWP.xy)/(uCs*4.0)).rgb) / uClavg;\n' +
          '  rc *= mix(vec3(1.0), clamp(dw_chroma(cl2), 0.3, 2.0), 0.75*step(0.5, uTexAmt));\n' +
          '  diffuseColor.rgb = mix(diffuseColor.rgb, rc, fW);\n' +
          '}\n' +
          // straw layer: where grass grows the ground itself reads as a combed, tussocky meadow (wind-combed streaks near,
          // 3-10 m tussock patches far), lightly under the cards and strongly past them, so the field runs on to the horizon
          'if(gc*uStrawAmt > 0.01){\n' +
          '  float sfar = smoothstep(uGC.w*0.45, uGC.w*1.05, length(vWP.xz-uGC.xz));\n' +
          '  float sf = 1.0 - smoothstep(35.0, 130.0, tdist);\n' +
          '  float st = tn(vec2(vWP.x*0.9+vWP.z*0.35, vWP.z*2.6-vWP.x*0.6))*sf + 0.5*(1.0-sf);\n' +
          '  float tu = tn(vWP.xz*0.11+3.7)*0.6 + tn(vWP.xz*0.41)*0.4;\n' +
          '  vec3 dc = diffuseColor.rgb; float dl = dot(dc, vec3(0.3,0.59,0.11));\n' +
          // pale wheat, not orange: desaturated and lifted so the gaps between the cards read as more dry grass (round 4)
          '  vec3 sc = max(mix(vec3(dl), dc, 0.85), vec3(0.0)) * vec3(1.12, 1.0, 0.7) * mix(1.06, 1.32, sfar) * mix(0.7, 1.22, smoothstep(0.12, 0.88, st*0.6 + tu*0.5));\n' +
          '  diffuseColor.rgb = mix(dc, sc, gc*uStrawAmt*mix(0.85, 0.94, sfar));\n' +
          '}\n' +
          // ground cover of the thin lands (round 4): x rustbloom copper scrub + dry grass, y emberfault ash drifts,
          // z saltglare crust plates, w ossuary pale dead grass, bone shards and scree
          'float cvA = DW_R4 * (1.0-smoothstep(0.3, 0.55, steep)) * (1.0-snow) * (1.0-vMat.y);\n' +
          'if(dot(vCov, vec4(1.0))*cvA > 0.02){\n' +
          '  float cf = 1.0 - smoothstep(60.0, 200.0, tdist);\n' +
          '  float n1 = tn(vWP.xz*0.21), n2 = tn(vWP.xz*0.83+5.1), n3 = tn(vWP.xz*3.1+1.7)*cf + 0.5*(1.0-cf);\n' +
          '  vec3 dc = diffuseColor.rgb; float dl = dot(dc, vec3(0.3,0.59,0.11));\n' +
          '  float cx = vCov.x*cvA, cy = vCov.y*cvA, cz = vCov.z*cvA, cw = vCov.w*cvA;\n' +
          '  dc = mix(dc, vec3(dl*1.2)*vec3(1.16,0.95,0.66), cx*0.5*smoothstep(0.3, 0.62, n2*0.6+n1*0.4));\n' +
          '  float scr = smoothstep(0.44, 0.6, n1*0.55 + n2*0.35 + n3*0.1) * cx;\n' +
          '  dc = mix(dc, dc*vec3(0.5,0.3,0.2)*(0.7 + n3*0.7), scr*0.92);\n' +
          '  dc = mix(dc, vec3(dl)*vec3(0.98,0.95,0.93)*mix(0.75, 1.55, smoothstep(0.42, 0.75, n1*0.7+n2*0.3)), cy*0.75);\n' +
          '  if(cz > 0.02 && tdist < 240.0){ vec2 ci = cellE(vWP.xz*0.3); float pe = 1.0-smoothstep(0.0, 0.05, ci.x); float rim = smoothstep(0.03, 0.07, ci.x)*(1.0-smoothstep(0.07, 0.15, ci.x));\n' +
          '    dc *= mix(1.0, 0.9 + ci.y*0.2, cz); dc = mix(dc, dc*vec3(0.7,0.66,0.62), pe*cz*0.85); dc += vec3(0.08,0.08,0.075)*rim*cz*cf; }\n' +
          '  dc = mix(dc, vec3(dl*1.25)*vec3(1.08,1.02,0.84), cw*0.5);\n' +
          '  float scree = cw*smoothstep(0.08, 0.3, steep + (n2-0.5)*0.2);\n' +
          '  dc = mix(dc, vec3(dl*0.85)*(0.7 + 0.6*tn(vWP.xz*5.0)*cf + 0.3*(1.0-cf)), scree*0.7);\n' +
          '  if(cw*cf > 0.05){ vec2 bc = floor(vWP.xz*0.8); if(th(bc+3.1) > 0.9){ vec2 bf = fract(vWP.xz*0.8)-0.5; float ba = th(bc)*6.2831; vec2 bd = vec2(cos(ba), sin(ba));\n' +
          '    float bal = abs(dot(bf, bd)), bac = abs(dot(bf, vec2(-bd.y, bd.x))); float bone = (1.0-smoothstep(0.025, 0.045, bac - smoothstep(0.24, 0.3, bal)*0.03))*(1.0-smoothstep(0.3, 0.34, bal));\n' +
          '    dc = mix(dc, vec3(max(dl*2.0, 0.5))*vec3(1.0,0.96,0.86), bone*cw*cf); } }\n' +
          '  diffuseColor.rgb = dc;\n' +
          '}\n' +
          // ground inside the grass carpet is in the grass's shade (fades out where the cards end so there is no ring)
          'float gOcc = smoothstep(0.12, 0.6, vGr) * (1.0-smoothstep(0.15, 0.4, steep)) * (1.0-smoothstep(uGC.w*0.55, uGC.w, length(vWP.xz-uGC.xz)));\n' +
          'diffuseColor.rgb *= mix(vec3(1.0), vec3(0.84,0.8,0.74), gOcc*uGOcc);')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n' +
          'if(tW*uNrmAmt > 0.003){ vec3 nw = normalize(vWN);\n' +
          '  vec2 na = texture2D(uGAn, tUV).xy*2.0-1.0; vec3 pn = nw + vec3(na.x, 0.0, na.y)*(1.0-cW)*0.85;\n' +
          '  if(cW > 0.01){ vec2 an = abs(nw.xz); an /= (an.x+an.y+1e-4); vec2 cx = texture2D(uCln, vec2(vWP.z, vWP.y)/uCs).xy*2.0-1.0, cz = texture2D(uCln, vec2(vWP.x, vWP.y)/uCs).xy*2.0-1.0;\n' +
          '    pn += (vec3(0.0, cx.y, cx.x)*an.x + vec3(cz.x, cz.y, 0.0)*an.y)*cW; }\n' +
          '  normal = normalize(mix(normal, normalize((viewMatrix*vec4(normalize(pn),0.0)).xyz), tW*uNrmAmt)); }')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.45, vMat.w*smoothstep(-2.0,-3.4,vWP.y));\nroughnessFactor = mix(roughnessFactor, 0.55, snow*0.6);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' +
          'if(vMat.y > 0.02){ float lv = vMat.y; float crack = smoothstep(0.55, 0.85, tn(vWP.xz*0.35 + vec2(uTime*0.05, 0.0))*0.6 + tn(vWP.xz*1.3 - uTime*0.08)*0.4);\n' +
          '  float pulse = 0.75 + 0.25*sin(uTime*1.7 + vWP.x*0.05);\n' +
          '  totalEmissiveRadiance += vec3(3.2, 0.95, 0.18) * lv * (0.35 + crack*1.6) * pulse; diffuseColor.rgb *= 1.0 - lv*0.7; }\n' +
          'totalEmissiveRadiance += vec3(0.1,0.12,0.16)*snow*uNight*0.25;\n' +
          // a grassy field takes low sun on the blades' sides, not the flat ground: add the missing side light under the straw so the field glows gold at golden hour instead of going sky-blue (round 4)
          'totalEmissiveRadiance += DW_R4 * diffuseColor.rgb * uSunC * gc * uStrawAmt * 0.4 * (1.0 - clamp(dot(normalize(vWN), uSunD), 0.0, 1.0));\n' +
          // emberfault ash: thin ember cracks glowing through the crust, in patches, away from the lava itself (round 4)
          'float ecv = vCov.y*cvA; if(ecv > 0.05 && tdist < 160.0){ float em = smoothstep(0.55, 0.8, tn(vWP.xz*0.05+2.0)); if(em > 0.01){ float ce2 = cellEdge(vWP.xz*0.5);\n' +
          '  totalEmissiveRadiance += vec3(2.2,0.55,0.08)*ecv*em*(1.0-smoothstep(0.0, 0.045, ce2))*(0.65+0.35*sin(uTime*1.3+vWP.x*0.2))*(1.0-smoothstep(90.0, 160.0, tdist)); } }');
    };
    tmat.userData.ckey = 'terrain'; DW.atmoPatch(tmat);
    var ckT = tmat.customProgramCacheKey; tmat.customProgramCacheKey = function () { return (ckT ? ckT.call(this) : '') + '|lpf' + LPF.hn + LPF.r4; };
    // which photo set is bound: follows the land you stand in (biomes.js tex), swapped once all its bundles are in
    var texLow = tier === 'low', texBi = -1, texWant = -1, texKeep = { grass_blades_dry_diff: 1, grass_blades_diff: 1 };
    DW.KEEP_CC0 = texKeep;   // other systems may add names they hold on to
    function texSet(bi) {
      var tx = DW.BIOMES[bi] && DW.BIOMES[bi].tex; texWant = bi; if (!tx) return;
      var names = [tx.g, tx.c]; if (!texLow) { names.push(tx.g + '_nor_', tx.c + '_nor_'); if (tx.g2) names.push(tx.g2); }
      names = names.map(function (n) { return n.slice(-5) === '_nor_' ? n.slice(0, -5) + '_nor' : n + '_diff'; });
      var left = names.length, got = {};
      names.forEach(function (n) {
        CC0.get(n, function (t) {
          got[n] = t; if (--left > 0 || texWant !== bi) return;
          var gA = got[tx.g + '_diff'], cl = got[tx.c + '_diff'], gB = tx.g2 && got[tx.g2 + '_diff'];
          terrU.uGA.value = gA || TEX_W; terrU.uGAavg.value.copy((gA || TEX_W).userData.avg);
          terrU.uCl.value = cl || TEX_W; terrU.uClavg.value.copy((cl || TEX_W).userData.avg);
          terrU.uGB.value = gB || TEX_W; terrU.uGBavg.value.copy((gB || TEX_W).userData.avg);
          terrU.uGAn.value = got[tx.g + '_nor'] || TEX_N; terrU.uCln.value = got[tx.c + '_nor'] || TEX_N;
          terrU.uGs.value.set(tx.gs || 5, (tx.gs || 5) * 2.4, gB ? 1 : 0); terrU.uCs.value = tx.cs || 12;
          terrU.uNrmAmt.value = texLow ? 0 : 1; terrU.uTexAmt.value = 0; texBi = bi;
          // free the photo sets of lands we left (GPU memory on a 1.5 GB iGPU)
          var keep = {}; names.forEach(function (k) { keep[k] = 1; });
          Object.keys(CC0.cache).forEach(function (k) { if (!keep[k] && !texKeep[k] && /_(diff|nor)$/.test(k) && /^(aerial|dry_|forest_l|snow|red_l|cliff|rock_face|sand|brown_mud)/.test(k)) CC0.drop(k); });
        });
      });
    }
    land.texInfo = function () { return { bound: texBi, want: texWant, amt: terrU.uTexAmt.value, cached: Object.keys(CC0.cache) }; };
    var CH = 50, NC = N / CH, chunks = [];
    function buildChunk(ch, lod) {
      var step = [1, 2, 5, 10][lod], n = CH / step, w = n + 3, cnt = w * w;
      var pos = new Float32Array(cnt * 3), nrm = new Float32Array(cnt * 3), col = new Float32Array(cnt * 3), mt = new Float32Array(cnt * 4), gra = new Float32Array(cnt), cov = new Uint8Array(cnt * 4), COVA = DW.COV, drop = 1.5 + step * 2.5;
      for (var b = 0; b < w; b++) for (var a = 0; a < w; a++) {
        var ia = a - 1, ib = b - 1, ca = ia < 0 ? 0 : ia > n ? n : ia, cb = ib < 0 ? 0 : ib > n ? n : ib, skirt = ca !== ia || cb !== ib;
        var gi = ch.i0 + ca * step, gj = ch.j0 + cb * step, k = gj * P + gi, v = b * w + a;
        pos[v * 3] = -HALF + gi * STEP; pos[v * 3 + 1] = DW.H[k] - (skirt ? drop : 0); pos[v * 3 + 2] = -HALF + gj * STEP;
        nrm[v * 3] = DW.NRM[k * 3]; nrm[v * 3 + 1] = DW.NRM[k * 3 + 1]; nrm[v * 3 + 2] = DW.NRM[k * 3 + 2];
        col[v * 3] = DW.COL[k * 3]; col[v * 3 + 1] = DW.COL[k * 3 + 1]; col[v * 3 + 2] = DW.COL[k * 3 + 2];
        mt[v * 4] = DW.MAT[k * 4]; mt[v * 4 + 1] = DW.MAT[k * 4 + 1]; mt[v * 4 + 2] = DW.MAT[k * 4 + 2]; mt[v * 4 + 3] = DW.MAT[k * 4 + 3];
        if (COVA) { cov[v * 4] = COVA[k * 4]; cov[v * 4 + 1] = COVA[k * 4 + 1]; cov[v * 4 + 2] = COVA[k * 4 + 2]; cov[v * 4 + 3] = COVA[k * 4 + 3]; }
        gra[v] = DW.grass(pos[v * 3], pos[v * 3 + 2]);   // grass cover: shade under the cards + the straw layer that carries the meadow to the horizon
      }
      var idx = cnt > 65535 ? new Uint32Array((w - 1) * (w - 1) * 6) : new Uint16Array((w - 1) * (w - 1) * 6), q = 0;
      for (b = 0; b < w - 1; b++) for (a = 0; a < w - 1; a++) { var A = b * w + a, B = A + 1, C = A + w, D = C + 1; idx[q++] = A; idx[q++] = C; idx[q++] = B; idx[q++] = B; idx[q++] = C; idx[q++] = D; }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(mt, 4)); g.setAttribute('aGr', new THREE.BufferAttribute(gra, 1)); g.setAttribute('aCov', new THREE.BufferAttribute(cov, 4, true));
      g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
      var m = new THREE.Mesh(g, tmat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.visible = false; scene.add(m);
      ch.meshes[lod] = m; return m;
    }
    for (var cj = 0; cj < NC; cj++) for (var ci = 0; ci < NC; ci++) {
      var ch = { i0: ci * CH, j0: cj * CH, x0: -HALF + ci * CH * STEP, z0: -HALF + cj * CH * STEP, size: CH * STEP, meshes: [null, null, null, null], cur: -1 };
      buildChunk(ch, 3); chunks.push(ch);
    }
    function chunkDist(ch, p) { var dx = Math.max(ch.x0 - p.x, 0, p.x - (ch.x0 + ch.size)), dz = Math.max(ch.z0 - p.z, 0, p.z - (ch.z0 + ch.size)); return Math.hypot(dx, dz); }
    function updateChunks(p, budget) {
      chunks.forEach(function (ch) {
        var d = chunkDist(ch, p), want = d < Q.lod[0] ? 0 : d < Q.lod[1] ? 1 : d < Q.lod[2] ? 2 : 3;
        var use = want; while (!ch.meshes[use] && use < 3) { if (budget > 0) { buildChunk(ch, use); budget--; break; } use++; }
        if (use !== ch.cur) { if (ch.cur >= 0 && ch.meshes[ch.cur]) ch.meshes[ch.cur].visible = false; ch.meshes[use].visible = true; ch.cur = use; }
        // free fine meshes far away (memory)
        for (var l = 0; l < 2; l++) if (l < want - 1 && ch.meshes[l] && l !== ch.cur) { scene.remove(ch.meshes[l]); ch.meshes[l].geometry.dispose(); ch.meshes[l] = null; }
      });
    }
    land.prime = function (p) { updateChunks(p, 9999); };

    /* --- distant ranges beyond the world wall, coloured by the biome they face */
    var rg = new THREE.BufferGeometry(), rp = [], rc = [], ri = [], SEG = 220, wtmp = new Float32Array(DW.BIOMES.length);
    for (var s = 0; s <= SEG; s++) {
      var a = s / SEG * Math.PI * 2, ca2 = Math.cos(a), sa2 = Math.sin(a), n1 = K.fbm2(ca2 * 3 + 5, sa2 * 3 + 5, 4), n2 = K.fbm2(ca2 * 9, sa2 * 9, 2);
      DW.biomeWeights(sa2 * 1000, -ca2 * 1000, wtmp);
      var snowy = wtmp[2] + wtmp[1] * 0.4, rcol = new THREE.Color(0, 0, 0);
      DW.BIOMES.forEach(function (bm, bi) { if (wtmp[bi] > 0) rcol.r += bm.g[3][0] * wtmp[bi], rcol.g += bm.g[3][1] * wtmp[bi], rcol.b += bm.g[3][2] * wtmp[bi]; });
      var rows = [[1650, 60, 0], [1900, 190 + n1 * 300 + n2 * 80 + snowy * 160, 1], [2300, 160 + n1 * 160, 0.6], [2700, 40, 0.2]];
      rows.forEach(function (r) { rp.push(sa2 * r[0], r[1], -ca2 * r[0]); var sn = r[2] * ss(0.2, 0.8, snowy + n2 * 0.3); rc.push(rcol.r * (1 - sn) + 0.9 * sn, rcol.g * (1 - sn) + 0.93 * sn, rcol.b * (1 - sn) + 0.98 * sn); });
    }
    for (s = 0; s < SEG; s++) for (var r = 0; r < 3; r++) { var A = s * 4 + r, B = A + 4; ri.push(A, A + 1, B, B, A + 1, B + 1); }
    rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3)); rg.setIndex(ri);
    var ringU = { uHor: { value: new V3() }, uLight: { value: new V3(1, 1, 1) }, uHaze: { value: 0.55 } };
    var ring = new THREE.Mesh(rg, new THREE.ShaderMaterial({
      uniforms: ringU, side: THREE.DoubleSide,
      vertexShader: 'attribute vec3 color; varying vec3 vC; varying float vY; void main(){ vC=color; vY=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uHor,uLight; uniform float uHaze; varying vec3 vC; varying float vY; void main(){ vec3 c = vC*uLight; float h = uHaze*(1.0-smoothstep(0.0,420.0,vY)*0.45); gl_FragColor = vec4(mix(c, uHor, clamp(h,0.0,1.0)), 1.0); }'
    }));
    ring.frustumCulled = false; scene.add(ring);

    /* --- sky dome: gradient, sun, moon, stars, two cloud layers */
    var skyU = { uSunDir: { value: new V3() }, uMoonDir: { value: new V3() }, uTop: { value: new V3() }, uHor: { value: new V3() }, uSun: { value: new V3() }, uDust: { value: 0 }, uCloud: { value: 0.4 }, uTime: { value: 0 }, uFlash: { value: 0 }, uNight: { value: 0 } };
    var sky = new THREE.Mesh(new THREE.SphereGeometry(2900, 48, 24), new THREE.ShaderMaterial({
      uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }',
      fragmentShader: [
        'uniform vec3 uSunDir,uMoonDir,uTop,uHor,uSun; uniform float uDust,uCloud,uTime,uFlash,uNight; varying vec3 vDir;',
        'float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }',
        'float h3(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }',
        'float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }',
        'float fbm(vec2 p){ float v=0.0,a=0.5; for(int i=0;i<5;i++){ v+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return v; }',
        'void main(){ vec3 d = normalize(vDir); float y = d.y;',
        '  vec3 col = mix(uHor, uTop, pow(max(y,0.0), 0.5));',
        '  col = mix(col, uHor*0.7, smoothstep(0.0,-0.2,y));',
        '  float sd = max(dot(d, uSunDir), 0.0);',
        // warm-whiten the sky around the sun first: blue sky + additive amber halo was summing to a mint-green glow (integration)
        '  col = mix(col, vec3(dot(col, vec3(0.3,0.5,0.2)))*vec3(1.06,0.97,0.84), pow(sd,10.0)*0.85);',
        // sun: small hard disc + soft halo. Values are kept below ~2.5: the old x40 core overflowed the kit grade and came out mint green
        '  float disc = smoothstep(0.99975, 0.99992, sd);',
        '  vec3 sunW = mix(uSun, vec3(max(uSun.r, max(uSun.g, uSun.b))), 0.55);',
        '  col += sunW*disc*2.2*(1.0-uDust*0.85) + uSun*(pow(sd,350.0)*0.55 + pow(sd,40.0)*0.35 + pow(sd,6.0)*0.2*(1.0+uDust));',
        '  col = min(col, vec3(2.4));',
        // stars + a milky band, only at night and through gaps in the cloud
        '  if(uNight>0.01 && y>0.0){ vec3 sp = floor(d*420.0); float st = h3(sp); float tw = 0.6+0.4*sin(uTime*3.0+st*40.0);',
        '    float band = exp(-pow(dot(d, normalize(vec3(0.4,0.3,0.86))),2.0)*16.0);',
        '    col += vec3(0.85,0.9,1.0)*step(0.9975-band*0.004, st)*tw*1.6*uNight*smoothstep(0.0,0.2,y);',
        '    col += vec3(0.25,0.22,0.4)*band*fbm(d.xz*7.0)*0.35*uNight; }',
        '  float md = max(dot(d, uMoonDir), 0.0);',
        '  col += vec3(0.85,0.9,1.0)*(smoothstep(0.9993,0.9996,md)*3.0 + pow(md,60.0)*0.25)*uNight;',
        '  if(y>0.0){ vec2 p = d.xz/(y+0.1)*1.3; float t=uTime*0.012;',
        '    float c = fbm(p+vec2(t,t*0.4)); float c2 = fbm(p*2.2-vec2(t*1.6,0.0));',
        '    float cov = smoothstep(0.62-uCloud*0.28, 0.95-uCloud*0.2, c*0.7+c2*0.35);',
        '    vec3 lit = mix(vec3(1.0,0.98,0.95), vec3(0.32,0.36,0.5), uNight);',
        '    vec3 cl = mix(uHor*0.95+0.08*(1.0-uNight), lit, 0.35)*(0.6+0.7*pow(sd,3.0)) * (1.0-uDust*0.45);',
        '    cl = mix(cl, uTop*1.6, smoothstep(0.55,0.95,c2)*0.4);',
        '    col = mix(col, cl, cov*smoothstep(0.0,0.25,y));',
        '    float hi = smoothstep(0.55, 0.85, fbm(p*0.45+vec2(t*0.5,3.0))); col = mix(col, cl*1.05, hi*0.35*smoothstep(0.1,0.5,y)); }',
        '  col = mix(col, uHor, uDust*(1.0-smoothstep(-0.1,0.55,y))*0.85);',
        '  col += vec3(0.7,0.7,1.0)*uFlash;',
        '  gl_FragColor = vec4(col,1.0); }'
      ].join('\n')
    }));
    sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

    /* --- height + grass + biome texture (grass and water read it) */
    var hm = new Float32Array(P * P * 4);
    for (var k = 0; k < P * P; k++) { hm[k * 4] = DW.H[k]; hm[k * 4 + 1] = DW.G[k]; hm[k * 4 + 2] = DW.BI[k]; hm[k * 4 + 3] = DW.MAT[k * 4]; }
    var hmTex = new THREE.DataTexture(hm, P, P, THREE.RGBAFormat, THREE.FloatType); hmTex.minFilter = hmTex.magFilter = THREE.NearestFilter; hmTex.needsUpdate = true;
    var HM_GLSL = 'vec4 tx(vec2 ij){ return texture2D(uHM, (ij+0.5)/' + P.toFixed(1) + '); }\n' +
      'vec4 hm(vec2 w){ vec2 p=(w+' + HALF.toFixed(1) + ')/' + STEP.toFixed(4) + '; p=clamp(p,vec2(0.0),vec2(' + (N - 0.01).toFixed(2) + ')); vec2 i=floor(p), f=p-i;\n' +
      '  vec4 a=tx(i), b=tx(i+vec2(1,0)), c=tx(i+vec2(0,1)), d=tx(i+vec2(1,1)); vec4 r = mix(mix(a,b,f.x),mix(c,d,f.x),f.y); r.z = tx(floor(p+0.5)).z; return r; }';

    /* --- water */
    var NB = DW.BIOMES.length;
    var waterU = { uTime: { value: 0 }, uSky: { value: new V3() }, uHor: { value: new V3() }, uSunDir: { value: new V3() }, uSun: { value: new V3() }, uDust: { value: 0 }, uHM: { value: hmTex }, uNight: { value: 0 } };
    Object.keys(atmoU).forEach(function (kk) { waterU[kk] = atmoU[kk]; });
    var water = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: waterU, transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vWP; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vWP=w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: [
        'uniform float uTime,uDust,uNight; uniform vec3 uSky,uHor,uSunDir,uSun; uniform sampler2D uHM; varying vec3 vWP;',
        HM_GLSL, DW.ATMO_GLSL,
        'void main(){ vec2 p = vWP.xz;',
        '  vec4 g = hm(p); float depth = clamp((vWP.y - g.x)/4.0, 0.0, 1.0); int bi = int(g.z+0.5);',
        '  float t = uTime;',
        '  float fd = clamp(1.0 - length(cameraPosition - vWP)/160.0, 0.0, 1.0);',
        '  vec3 nrm = normalize(vec3( fd*(sin(p.x*0.9+t*1.3)*0.06 + sin(p.x*2.7-p.y*1.3+t*2.1)*0.035 + sin(p.y*0.35+p.x*0.2+t*0.8)*0.05),',
        '    1.0, fd*(cos(p.y*1.1-t*1.1)*0.06 + cos(p.y*3.1+p.x*1.7+t*2.4)*0.03) ));',
        '  vec3 v = normalize(cameraPosition - vWP); float fr = 0.04 + 0.96*pow(1.0-max(dot(v,nrm),0.0), 5.0);',
        '  vec3 r = reflect(-v, nrm); vec3 sky = mix(uHor, uSky, pow(max(r.y,0.0),0.5));',
        '  vec3 deep = vec3(0.02,0.14,0.16); vec3 shallow = vec3(0.12,0.32,0.28);',
        '  if(bi==8){ deep = vec3(0.02,0.05,0.02); shallow = vec3(0.14,0.16,0.06); }',
        '  else if(bi==1){ deep = vec3(0.01,0.09,0.1); shallow = vec3(0.1,0.3,0.3); }',
        '  else if(bi==5){ deep = vec3(0.05,0.25,0.28); shallow = vec3(0.4,0.7,0.65); }',
        '  else if(bi==2){ deep = vec3(0.04,0.1,0.18); shallow = vec3(0.3,0.45,0.55); }',
        '  vec3 body = mix(shallow, deep, depth)*(1.0-uDust*0.4) + vec3(0.08,0.05,0.02)*uDust;',
        '  vec3 col = mix(body, sky*vec3(0.75,0.9,1.0), fr*0.85);',
        '  col += uSun*pow(max(dot(r,uSunDir),0.0), 220.0)*6.0*(1.0-uDust*0.8);',
        '  float foam = (1.0-smoothstep(0.0,0.06,depth))*(0.5+0.5*sin(p.x*3.0+p.y*2.0+t*2.0));',
        '  col += vec3(0.5)*foam*0.25*(1.0-uNight*0.7);',
        '  col = atmo(col, vWP);',
        '  gl_FragColor = vec4(col, 0.7 + fr*0.25 + depth*0.1); }'
      ].join('\n')
    }));
    water.position.y = DW.WATER; water.renderOrder = 2; scene.add(water);

    /* --- props: per-biome instanced meshes, bucketed in 350 m cells so they cull + fade out */
    var rnd = K.rng(4242), M4 = new THREE.Matrix4(), Qt = new THREE.Quaternion(), Sv = new V3(), Pv = new V3(), Eu = new THREE.Euler();
    var X = K.xf, MG = K.merge;
    var Cy = THREE.CylinderGeometry, Co = THREE.ConeGeometry, Sp = THREE.SphereGeometry, Ic = THREE.IcosahedronGeometry, Oc = THREE.OctahedronGeometry, Bx = THREE.BoxGeometry, To = THREE.TorusGeometry, Do = THREE.DodecahedronGeometry;
    function lumpy(g, amt, seed) { var p2 = g.attributes.position; for (var q = 0; q < p2.count; q++) { Pv.fromBufferAttribute(p2, q); var f = 1 - amt / 2 + K.noise2(Pv.x * 2.1 + seed, Pv.z * 2.1 + Pv.y * 1.3) * amt; Pv.multiplyScalar(f); p2.setXYZ(q, Pv.x, Pv.y, Pv.z); } g.computeVertexNormals(); return g; }
    /* organic foliage: a crown is a cluster of lumpy leaf masses, darker underneath and inside, lighter where the sun hits */
    function shade(c, k) { var cc = new THREE.Color(c); cc.multiplyScalar(k); return cc.getHex(); }
    function crown(it, x, y, z, R, flat, cols, n, seed) {
      var rr = K.rng(seed || 1);
      for (var q = 0; q < n; q++) {
        var a = rr() * 6.283, d = q === 0 ? 0 : (0.35 + rr() * 0.45) * R, dy = (rr() - 0.35) * R * flat * 0.8, r = R * (q === 0 ? 0.62 : 0.34 + rr() * 0.26);
        var top = (dy / (R * flat) + 0.5);
        it.push({ geo: X(lumpy(new Ic(r, 1), 0.42, seed * 7 + q), x + Math.cos(a) * d, y + dy, z + Math.sin(a) * d, 0, rr() * 3, 0, 1, flat * (0.8 + rr() * 0.4), 1), color: shade(cols[q % cols.length], 0.72 + top * 0.45) });
      }
    }
    /* a tapered branch from a to b (r0 at a, r1 at b) */
    var limbN = 0;
    function limb(it, a, b, r0, r1, col) {
      // round 8: 10-sided, 5 rings, bark ridges running along the wood and a slight crook, so trunks are not hexagonal posts
      var d = new V3().subVectors(b, a), L = d.length(), lo = tier === 'low', g = new Cy(r1, r0, L, lo ? 7 : 10, lo ? 2 : 5); g.translate(0, L / 2, 0);
      var gp = g.attributes.position, sd = ++limbN * 1.7, bx = Math.cos(sd * 2.3), bz = Math.sin(sd * 2.3);
      for (var q = 0; q < gp.count; q++) {
        var vx = gp.getX(q), vy = gp.getY(q), vz = gp.getZ(q), t = vy / L, ang = Math.atan2(vz, vx);
        var f = 1 + 0.07 * Math.sin(ang * 7 + t * 2.5 + sd) + 0.05 * K.noise2(ang * 1.5 + sd, vy * 1.8) + (t < 0.12 && r0 > 0.25 ? (0.12 - t) * 2.2 * Math.max(0, Math.sin(ang * 3 + sd)) : 0);
        var crook = Math.sin(Math.PI * t) * L * 0.05;
        gp.setXYZ(q, vx * f + bx * crook, vy, vz * f + bz * crook);
      }
      g.computeVertexNormals();
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()))); g.translate(a.x, a.y, a.z);   // r128: no BufferGeometry.applyQuaternion
      it.push({ geo: g, color: col });
    }
    var GEO = {
      // gnarled savanna tree: a leaning, kinked trunk that forks into spreading limbs, each carrying a thin flat leaf pad,
      // the pads overlapping into one wide umbrella crown (muted olive, darker underneath); a few lanterns hang beneath
      acacia: function () {
        var it = [], bk = 0x4a3828, bk2 = 0x584230, k1 = new V3(0.45, 1.5, 0.12), k2 = new V3(0.25, 2.7, -0.1);
        limb(it, new V3(0, -0.4, 0), k1, 0.44, 0.33, bk); limb(it, k1, k2, 0.33, 0.27, bk);
        for (var q = 0; q < 3; q++) { var ra = q * 2.1 + 0.4; limb(it, new V3(Math.cos(ra) * 0.75, -0.25, Math.sin(ra) * 0.75), new V3(0.1, 0.8, 0), 0.2, 0.12, bk); }
        var tips = [[2.9, 5.0, 0.7], [-2.5, 4.8, 1.3], [0.5, 5.5, -2.6], [-1.1, 5.7, -0.6]], cols = [0x4c5628, 0x56602c, 0x444e26];
        tips.forEach(function (tp, i) {
          var tip = new V3(tp[0], tp[1], tp[2]), mid = new V3().lerpVectors(k2, tip, 0.45); mid.y += 0.5; mid.x += (i % 2 ? 0.3 : -0.3);
          limb(it, k2, mid, 0.22, 0.15, bk2); limb(it, mid, tip, 0.15, 0.07, bk2);
          limb(it, mid, new V3(mid.x + tp[2] * 0.35, tip.y - 0.2, mid.z - tp[0] * 0.35), 0.08, 0.04, bk2);   // side twig
          crown(it, tip.x, tip.y + 0.3, tip.z, 2.0 + (i % 2) * 0.4, 0.24, cols, 3, 21 + i);
        });
        crown(it, 0.1, 5.75, -0.1, 3.0, 0.2, cols, 5, 11);
        for (q = 0; q < 4; q++) { var a = q * 1.57 + 0.5; it.push({ geo: X(new Sp(0.13, 6, 4), Math.cos(a) * 2.0, 4.75, Math.sin(a) * 1.8, 0, 0, 0, 1, 1.5, 1), color: 0xffa040, emissive: 1 }); } return MG(it); },
      pine: function (c1, c2, tip) { var it = [{ geo: X(new Cy(0.16, 0.34, 3, 6), 0, 1.5, 0), color: 0x4a3226 }]; for (var q = 0; q < 4; q++) { it.push({ geo: X(lumpy(new Co(2.1 - q * 0.42, 3.0, 12, 3), 0.22, q * 5 + 1), 0, 2.6 + q * 1.55, 0, 0, q * 0.7, 0), color: shade(q % 2 ? c1 : c2, 0.8 + q * 0.08) }); if (tip) it.push({ geo: X(new Co(1.7 - q * 0.38, 1.0, 8), 0, 3.4 + q * 1.55, 0), color: tip }); } return MG(it); },
      rock: function (col, snowCap) { var g = lumpy(new Do(1, 1), 0.5, 3), p2 = g.attributes.position; for (var q = 0; q < p2.count; q++) p2.setY(q, p2.getY(q) * 0.72); g.computeVertexNormals(); var it = [{ geo: g, color: col || 0x8a6a58 }]; if (snowCap) it.push({ geo: X(lumpy(new Sp(0.9, 10, 6, 0, 6.3, 0, 1.2), 0.2, 5), 0, 0.18, 0, 0, 0, 0, 1.02, 0.6, 1.02), color: 0xe8eef6 }); return MG(it); },
      pylon: function () { return MG([{ geo: X(new Cy(1.4, 2.0, 14, 6), 0, 7, 0), color: 0x2a2430 }, { geo: X(new Cy(1.0, 1.4, 4, 6), 0, 16, 0), color: 0x2a2430 }, { geo: X(new Bx(0.12, 12, 0.12), 1.55, 7, 0), color: 0x6ff0ff, emissive: 1 }, { geo: X(new Bx(0.12, 12, 0.12), -1.55, 7, 0), color: 0x6ff0ff, emissive: 1 }, { geo: X(new Oc(1.1, 0), 0, 20.2, 0, 0, 0, 0, 1, 1.6, 1), color: 0x9ff8ff, emissive: 1 }]); },
      giantTree: function () {   // Glasswood: buttressed giant, crowns of glass leaves
        var it = [{ geo: X(new Cy(1.0, 1.9, 30, 10), 0, 15, 0), color: 0x4a3a30 }];
        for (var q = 0; q < 6; q++) { var a = q / 6 * 6.28; it.push({ geo: X(new Co(0.9, 6, 5), Math.cos(a) * 1.9, 2.2, Math.sin(a) * 1.9, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5, 1, 1, 0.45), color: 0x3e3228 }); }
        for (q = 0; q < 7; q++) { var b = q * 2.39, y = 16 + q * 2.2, L = 7 - q * 0.5; it.push({ geo: X(new Cy(0.18, 0.4, L, 5), Math.cos(b) * L * 0.45, y + 1.2, Math.sin(b) * L * 0.45, Math.sin(b) * 1.1, 0, -Math.cos(b) * 1.1), color: 0x4a3a30 });
          crown(it, Math.cos(b) * L * 0.9, y + 2.6, Math.sin(b) * L * 0.9, 3.6 - q * 0.2, 0.55, q % 2 ? [0x2e5a3a, 0x285034] : [0x3a6a44, 0x30603c], 4, 20 + q);
          it.push({ geo: X(new Oc(0.8, 0), Math.cos(b) * L * 0.9, y + 1.6, Math.sin(b) * L * 0.9, 0.3, b, 0, 1, 1.8, 1), color: 0x7af0ff, emissive: 0.8 }); }
        crown(it, 0, 31.5, 0, 5, 0.6, [0x34643e, 0x2c5a36, 0x3e7048], 6, 31);
        return MG(it); },
      fern: function () { var it = []; for (var q = 0; q < 7; q++) { var a = q / 7 * 6.28; it.push({ geo: X(new Co(0.35, 1.8, 3), Math.cos(a) * 0.6, 0.55, Math.sin(a) * 0.6, Math.sin(a) * 1.0, 0, -Math.cos(a) * 1.0, 1, 1, 0.2), color: q % 2 ? 0x3a7a3a : 0x2f6a34 }); } return MG(it); },
      glowshroom: function (cap) { var it = []; for (var q = 0; q < 4; q++) { var a = q * 1.7, r2 = q ? 0.6 : 0, s2 = q ? 0.5 + q * 0.1 : 1; it.push({ geo: X(new Cy(0.08 * s2, 0.12 * s2, 1.2 * s2, 6), Math.cos(a) * r2, 0.6 * s2, Math.sin(a) * r2), color: 0xd8d0c0 }); it.push({ geo: X(new Sp(0.5 * s2, 10, 6, 0, 6.3, 0, 1.4), Math.cos(a) * r2, 1.15 * s2, Math.sin(a) * r2, 0, 0, 0, 1, 0.55, 1), color: cap || 0x4af0e0, emissive: 0.9 }); } return MG(it); },
      log: function () { return MG([{ geo: X(new Cy(0.8, 0.9, 12, 9), 0, 0.7, 0, 0, 0, Math.PI / 2), color: 0x4a3a2a }, { geo: X(new Cy(0.85, 0.95, 6, 9, 1, true), 1.5, 0.75, 0, 0, 0, Math.PI / 2, 1.02, 1, 1.02), color: 0x3e6a34 }]); },
      iceSpire: function () { var it = []; for (var q = 0; q < 5; q++) { var a = q * 1.26, h = q ? 5 + q * 1.5 : 14; it.push({ geo: X(new Co(q ? 0.8 : 1.6, h, 5), Math.cos(a) * (q ? 1.4 : 0), h / 2 - 0.4, Math.sin(a) * (q ? 1.4 : 0), Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25), color: q % 2 ? 0x9ad8ff : 0xc8ecff, emissive: 0.18 }); } return MG(it); },
      bloomTree: function () { var it = [{ geo: X(new Cy(0.25, 0.5, 5, 7), 0, 2.5, 0, 0.12, 0, 0.1), color: 0x5a3426 }, { geo: X(new Cy(0.12, 0.22, 3, 5), 0.9, 5, 0.2, 0, 0, -0.7), color: 0x5a3426 }, { geo: X(new Cy(0.12, 0.22, 3, 5), -0.8, 5.2, -0.3, 0.3, 0, 0.7), color: 0x5a3426 }];
        [[0.6, 6.2, 0.2, 2.6, 0xd2542a], [-1.6, 6.0, -0.4, 2.0, 0xe0703a], [1.8, 6.6, 0.3, 1.8, 0xf08a40], [-0.3, 7.2, 0.8, 1.6, 0xc83c22]].forEach(function (c, q) { crown(it, c[0], c[1], c[2], c[3] * 1.15, 0.55, [c[4], shade(c[4], 0.85)], 3, 40 + q); });
        return MG(it); },
      hoodoo: function () { var it = [], y = 0; for (var q = 0; q < 5; q++) { var r2 = 1.6 - q * 0.18 + (q === 4 ? 0.9 : 0), h = 2.4 + (q % 2) * 0.8; it.push({ geo: X(lumpy(new Cy(r2 * 0.85, r2, h, 9), 0.25, q * 3), 0, y + h / 2, 0), color: [0xb0552e, 0xd98a4a, 0xc06a3a, 0x8a3a26, 0xe0a070][q] }); y += h * 0.95; } return MG(it); },
      basalt: function () { var it = []; for (var q = 0; q < 9; q++) { var a = q * 2.4, r2 = q ? 1.2 + (q % 3) * 0.5 : 0, h = 3 + K.hash2(q, 3) * 7; it.push({ geo: X(new Cy(0.75, 0.75, h, 6), Math.cos(a) * r2, h / 2 - 0.5, Math.sin(a) * r2), color: q % 2 ? 0x24222a : 0x2e2a30 }); } return MG(it); },
      obsidian: function () { var it = []; for (var q = 0; q < 4; q++) { var a = q * 1.6; it.push({ geo: X(new Co(0.6, 3 + q, 4), Math.cos(a) * 0.8, 1.2 + q * 0.3, Math.sin(a) * 0.8, Math.sin(a) * 0.4, a, -Math.cos(a) * 0.4), color: 0x0c0a12 }); } return MG(it); },
      charred: function () { var it = [{ geo: X(new Cy(0.15, 0.35, 6, 6), 0, 3, 0), color: 0x1a1614 }]; for (var q = 0; q < 4; q++) { var a = q * 1.7; it.push({ geo: X(new Cy(0.05, 0.12, 2.5, 4), Math.cos(a) * 0.7, 4.5 + q * 0.4, Math.sin(a) * 0.7, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9), color: 0x1a1614 }); } it.push({ geo: X(new Sp(0.12, 5, 4), 0.3, 2.2, 0.2), color: 0xff6020, emissive: 1 }); return MG(it); },
      vent: function () { return MG([{ geo: X(lumpy(new Co(3, 3.2, 9, 1, true), 0.3, 7), 0, 1.4, 0), color: 0x2a2224 }, { geo: X(new Cy(0.9, 0.9, 0.2, 9), 0, 2.85, 0), color: 0xff7020, emissive: 1 }]); },
      saltPillar: function () { var it = []; for (var q = 0; q < 6; q++) { var a = q * 1.05, h = q ? 3 + q : 11; it.push({ geo: X(new Cy(0.55, 0.8, h, 6), Math.cos(a) * (q ? 1.1 : 0), h / 2 - 0.3, Math.sin(a) * (q ? 1.1 : 0), Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2), color: q % 3 === 0 ? 0xf0d8d8 : 0xf4f2ee, emissive: 0.06 }); it.push({ geo: X(new Co(0.55, 1.2, 6), Math.cos(a) * (q ? 1.1 : 0) + Math.sin(a) * 0.2 * h / 2 * 0, h - 0.3 + 0.6, Math.sin(a) * (q ? 1.1 : 0), Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2), color: 0xffe8f0, emissive: 0.2 }); } return MG(it); },
      glasscane: function () { var it = [{ geo: X(new Cy(0.35, 0.45, 3.4, 8), 0, 1.7, 0), color: 0x6a8a5a }, { geo: X(new Cy(0.2, 0.25, 1.6, 7), 0.6, 2.2, 0, 0, 0, -0.9), color: 0x6a8a5a }, { geo: X(new Cy(0.2, 0.25, 1.4, 7), -0.5, 2.6, 0.1, 0, 0, 0.9), color: 0x6a8a5a }];
        [[0, 3.5, 0], [1.2, 2.8, 0], [-1.05, 3.1, 0.1]].forEach(function (p) { it.push({ geo: X(new Oc(0.28, 0), p[0], p[1], p[2], 0, 0, 0, 1, 1.6, 1), color: 0xffb0d0, emissive: 0.8 }); }); return MG(it); },
      ribcage: function () {   // the bones of something enormous
        var it = [{ geo: X(new Cy(0.9, 1.2, 46, 8), 0, 9, 0, Math.PI / 2 - 0.12, 0, 0), color: 0xd8cfb8 }];
        for (var q = 0; q < 11; q++) { var z = -18 + q * 3.6, s2 = 1 - Math.abs(q - 5) * 0.06; [-1, 1].forEach(function (sd) { it.push({ geo: X(new To(9 * s2, 0.45, 5, 14, 2.3), sd * 0.6, 9 + z * 0.12, z, 0, sd > 0 ? Math.PI / 2 : -Math.PI / 2, -0.4 + sd * 0.1), color: 0xe0d6be }); }); }
        it.push({ geo: X(lumpy(new Sp(4.5, 12, 9), 0.25, 9), 0, 6.5, 26, 0.3, 0, 0, 1, 0.8, 1.5), color: 0xd0c6ac }); it.push({ geo: X(new Co(0.9, 7, 6), 0, 9.5, 31, 1.4, 0, 0), color: 0xc8bea2 });
        return MG(it); },
      vertebrae: function () { var it = []; for (var q = 0; q < 9; q++) { var x = q * 2.6 - 10, y = 1.2 + Math.sin(q * 0.6) * 1.6; it.push({ geo: X(new Cy(1.3, 1.3, 1.1, 10), x, y, 0, 0, 0, Math.PI / 2), color: 0xd8cfb8 }); it.push({ geo: X(new Co(0.35, 3, 5), x, y + 2, 0), color: 0xcfc4a8 }); } return MG(it); },
      shrub: function (c) { var it = []; for (var q = 0; q < 6; q++) { var a = q * 1.1; it.push({ geo: X(new Cy(0.03, 0.06, 1.6, 4), Math.cos(a) * 0.3, 0.7, Math.sin(a) * 0.3, Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6), color: c || 0x6a5a40 }); } it.push({ geo: X(new Ic(0.7, 0), 0, 1.0, 0, 0, 0, 0, 1, 0.6, 1), color: c || 0x7a6a4a }); return MG(it); },
      spire: function () { var g = lumpy(new Co(4.5, 60, 7, 6), 0.22, 11); return MG([{ geo: X(g, 0, 29, 0), color: 0x7a7080 }, { geo: X(new To(4.2, 0.25, 4, 18), 0, 12, 0, Math.PI / 2, 0, 0), color: 0xb08aff, emissive: 0.7 }]); },
      floater: function () { var g = lumpy(new Do(5, 1), 0.45, 13), p2 = g.attributes.position; for (var q = 0; q < p2.count; q++) if (p2.getY(q) < 0) p2.setY(q, p2.getY(q) * 1.8); g.computeVertexNormals(); return MG([{ geo: X(g, 0, 38, 0), color: 0x6a6070 }, { geo: X(new Ic(4.2, 1), 0, 41.5, 0, 0, 0, 0, 1, 0.35, 1), color: 0x5a7a5a }, { geo: X(new Oc(0.7, 0), 0, 30, 0, 0, 0, 0, 1, 2, 1), color: 0xc8a0ff, emissive: 1 }]); },
      violetTree: function () { var it = [{ geo: X(new Cy(0.2, 0.36, 5, 7), 0, 2.5, 0), color: 0x4a3a40 }]; [[0, 6, 0, 2.6, 0x8a6aa8], [1.4, 5.2, 0.5, 1.8, 0x9a7ab8], [-1.3, 5.4, -0.4, 1.9, 0x7a5a98]].forEach(function (c) { it.push({ geo: X(new Ic(c[3], 1), c[0], c[1], c[2]), color: c[4] }); }); return MG(it); },
      mangrove: function () { var it = [{ geo: X(new Cy(0.3, 0.45, 6, 7), 0, 6, 0), color: 0x3a3226 }]; for (var q = 0; q < 7; q++) { var a = q / 7 * 6.28; it.push({ geo: X(new To(2.4, 0.13, 4, 8, 1.6), Math.cos(a) * 1.4, 0.4, Math.sin(a) * 1.4, 0, -a + Math.PI / 2, Math.PI / 2 + 0.2), color: 0x3a3226 }); }
        [[0, 9.5, 0, 3.6, 0x2e4a24], [2.2, 8.6, 0.6, 2.4, 0x3a5a2a], [-2, 8.8, -0.8, 2.6, 0x34502a]].forEach(function (c) { it.push({ geo: X(new Ic(c[3], 1), c[0], c[1], c[2], 0, 0, 0, 1.2, 0.55, 1.2), color: c[4] }); });
        for (q = 0; q < 6; q++) { var b = q * 1.05; it.push({ geo: X(new Cy(0.02, 0.02, 2.5, 3), Math.cos(b) * 2.6, 6.6, Math.sin(b) * 2.6), color: 0x5a6a3a }); }
        return MG(it); },
      lily: function () { var it = []; for (var q = 0; q < 5; q++) { var a = q * 1.3, r2 = q ? 1.2 + q * 0.3 : 0; it.push({ geo: X(new Cy(0.6 + (q % 2) * 0.3, 0.6 + (q % 2) * 0.3, 0.04, 10, 1, false, 0.3, 5.9), Math.cos(a) * r2, 0, Math.sin(a) * r2), color: q % 2 ? 0x3a6a2a : 0x4a7a30 }); } it.push({ geo: X(new Sp(0.16, 6, 5), 0.2, 0.1, 0.1), color: 0xff9ad0, emissive: 0.6 }); return MG(it); },
      snag: function () { return MG([{ geo: X(new Cy(0.12, 0.3, 7, 5), 0, 3.5, 0, 0.1, 0, 0.08), color: 0x4a4434 }, { geo: X(new Cy(0.05, 0.1, 2.4, 4), 0.6, 5, 0, 0, 0, -0.9), color: 0x4a4434 }]); }
    };
    var MAT_ROUGH = DW.mat({ roughness: 0.85, glow: 2.2 }), MAT_ROCK = DW.mat({ roughness: 0.95, flat: true, glow: 2, detailF: 1.3, bump: 0.9 }), MAT_GLASS = DW.mat({ roughness: 0.18, metalness: 0.25, glow: 3 }), MAT_GLOW = DW.mat({ roughness: 0.6, glow: 3.2 });
    /* boulders, hoodoos, basalt: the CC0 rock_boulder_dry scan, triplanar in object space and colour-transferred onto each
       rock's own vertex colour (so every land keeps its hue); stays procedural until it is in, and on the low tier */
    var rockU = { uRk: { value: TEX_W }, uRkAvg: { value: new V3(1, 1, 1) }, uRkOn: { value: 0 } };
    (function () {
      var prevRk = MAT_ROCK.onBeforeCompile, keyRk = MAT_ROCK.customProgramCacheKey;
      MAT_ROCK.onBeforeCompile = function (sh, r) {
        prevRk.call(this, sh, r); Object.keys(rockU).forEach(function (kk) { sh.uniforms[kk] = rockU[kk]; });
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uRk; uniform vec3 uRkAvg; uniform float uRkOn;')
          .replace('#include <color_fragment>', '#include <color_fragment>\nif(uRkOn > 0.5){ vec3 rn = abs(normalize(cross(dFdx(vDP), dFdy(vDP)))); rn = max(rn - 0.3, 0.0); rn /= (rn.x+rn.y+rn.z+1e-4); vec3 rp = vDP*0.42;\n' +
            // round 5: sharpened triplanar weights + skip zero-weight axes -> most pixels read 1 texel, edges 2 (was always 3)
            '  vec3 rk = vec3(0.0); if(rn.x > 0.0) rk += texture2D(uRk, rp.yz).rgb*rn.x; if(rn.y > 0.0) rk += texture2D(uRk, rp.xz).rgb*rn.y; if(rn.z > 0.0) rk += texture2D(uRk, rp.xy).rgb*rn.z; rk = rk*rk*(rk*0.3+0.7)/uRkAvg;\n' +
            '  float rl = dot(rk, vec3(0.3,0.59,0.11)); diffuseColor.rgb *= clamp(mix(vec3(rl), rk, 0.5), 0.25, 2.2);\n' +
            // sediment strata on rock (spires, boulders): soft light/dark bands wobbled by the scan, round 4
            '  diffuseColor.rgb *= 0.86 + 0.2*smoothstep(0.3, 0.7, abs(fract(vDP.y*0.28 + rl*0.3)-0.5)*2.0); }');
      };
      MAT_ROCK.customProgramCacheKey = function () { return (keyRk ? keyRk.call(this) : '') + '|rk'; };
      if (tier !== 'low') CC0.get('rock_boulder_dry_diff', function (t) { if (!t) return; rockU.uRk.value = t; rockU.uRkAvg.value.copy(t.userData.avg); rockU.uRkOn.value = 1; });
    })();
    /* trees (MAT_ROUGH): brown trunk/limb vertex colours get the CC0 bark_brown_02 scan (triplanar, object space), green
       leaf masses get the broadleaf card as leaf-cluster detail (its alpha gaps read as shaded crown interior). Colour
       transfer keeps each tree's own hue; bright/red blossom crowns and glowing bits are left alone. Not on the low tier. */
    var treeU = { uBk: { value: TEX_W }, uBkAvg: { value: new V3(1, 1, 1) }, uLf: { value: TEX_W }, uLfL: { value: 0.2 }, uTrOn: { value: new THREE.Vector2(0, 0) } };
    (function () {
      var prevT = MAT_ROUGH.onBeforeCompile, keyT = MAT_ROUGH.customProgramCacheKey;
      MAT_ROUGH.onBeforeCompile = function (sh, r) {
        prevT.call(this, sh, r); Object.keys(treeU).forEach(function (kk) { sh.uniforms[kk] = treeU[kk]; });
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uBk, uLf; uniform vec3 uBkAvg; uniform float uLfL; uniform vec2 uTrOn;')
          .replace('#include <color_fragment>', '#include <color_fragment>\nif(uTrOn.x + uTrOn.y > 0.5 && vEm < 0.01){\n' +
            '  vec3 vc = vColor.rgb; vec3 tn3 = abs(normalize(cross(dFdx(vDP), dFdy(vDP)))); tn3 /= (tn3.x+tn3.y+tn3.z+1e-4);\n' +
            '  float bark = uTrOn.x * smoothstep(0.015, 0.05, vc.r-vc.g) * smoothstep(0.45, 0.56, vc.g/max(vc.r,1e-3)) * (1.0-smoothstep(0.45, 0.6, vc.r));\n' +
            '  float leaf = uTrOn.y * smoothstep(0.0, 0.035, vc.g-vc.r) * (1.0-bark);\n' +
            '  if(bark > 0.01){ vec3 bp = vDP*vec3(0.9,0.45,0.9);\n' +
            '    vec3 bk = texture2D(uBk, bp.yz).rgb*tn3.x + texture2D(uBk, bp.xz*2.0).rgb*tn3.y + texture2D(uBk, bp.xy).rgb*tn3.z; bk = bk*bk*(bk*0.3+0.7)/uBkAvg;\n' +
            '    float bl = dot(bk, vec3(0.3,0.59,0.11)); diffuseColor.rgb *= mix(vec3(1.0), clamp(mix(vec3(bl), bk, 0.45), 0.2, 2.0), bark); }\n' +
            '  if(leaf > 0.01){ vec3 lp = vDP*0.75;\n' +
            '    vec4 lt = texture2D(uLf, lp.yz)*tn3.x + texture2D(uLf, lp.xz)*tn3.y + texture2D(uLf, lp.xy)*tn3.z;\n' +
            '    float ll = dot(lt.rgb*lt.rgb, vec3(0.3,0.59,0.11)) / uLfL; float lm = mix(0.42, clamp(ll, 0.55, 1.7), smoothstep(0.25, 0.7, lt.a));\n' +
            '    diffuseColor.rgb *= mix(1.0, lm, leaf*0.9); }\n' +
            '}');
      };
      MAT_ROUGH.customProgramCacheKey = function () { return (keyT ? keyT.call(this) : '') + '|tr'; };
      if (tier !== 'low') {
        CC0.get('bark_brown_02_diff', function (t) { if (!t) return; treeU.uBk.value = t; treeU.uBkAvg.value.copy(t.userData.avg); treeU.uTrOn.value.x = 1; });
        CC0.get('broadleaf_diff', function (t) { if (!t) return; var a = t.userData.avg; treeU.uLf.value = t; treeU.uLfL.value = Math.max(0.02, a.x * 0.3 + a.y * 0.59 + a.z * 0.11); treeU.uTrOn.value.y = 1; });
      }
    })();
    /* leaf-card canopies (round 4): alpha-tested broadleaf cards in clumps over each acacia leaf pad, so crowns get a
       ragged, see-through leafy edge instead of lumpy solid blobs. Same instance matrices as the trees, near cells only
       (~240 m x PF.view), no shadow (the solid pads under them cast it). Not on the low tier. */
    var leafU = { uLf2: { value: TEX_W }, uLfAvg: { value: new V3(1, 1, 1) } }, leafOn = false, MAT_LEAF = null, CARD_GEO = {};
    if (tier !== 'low') {
      MAT_LEAF = DW.mat({ roughness: 0.8, side: THREE.DoubleSide, detail: 0, glow: 0.01 });
      (function () {
        var prevL = MAT_LEAF.onBeforeCompile, keyL = MAT_LEAF.customProgramCacheKey;
        MAT_LEAF.onBeforeCompile = function (sh, r) {
          prevL.call(this, sh, r); sh.uniforms.uLf2 = leafU.uLf2; sh.uniforms.uLfAvg = leafU.uLfAvg;
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 cuv; varying vec2 vCuv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCuv = cuv;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uLf2; uniform vec3 uLfAvg; varying vec2 vCuv;')
            .replace('#include <color_fragment>', '#include <color_fragment>\nvec4 lfT = texture2D(uLf2, fract(vCuv)); if(lfT.a < 0.5) discard;\n' +
              'vec3 lfC = lfT.rgb*lfT.rgb*(lfT.rgb*0.3+0.7)/max(uLfAvg, vec3(0.02)); float lfL = dot(lfC, vec3(0.3,0.59,0.11)); diffuseColor.rgb *= clamp(mix(vec3(lfL), lfC, 0.3), 0.35, 1.7);');
        };
        MAT_LEAF.customProgramCacheKey = function () { return (keyL ? keyL.call(this) : '') + '|leafcard'; };
      })();
      CC0.get('broadleaf_diff', function (t) { if (!t) return; leafU.uLf2.value = t; leafU.uLfAvg.value.copy(t.userData.avg); leafOn = true; });
      // pads: [x, y, z, R, cards]; cards scatter over each pad disc, tilted 12-60 deg, the rim ones leaning out and down
      CARD_GEO.acacia = (function (pads, cols) {
        var P = [], N = [], U = [], C = [], E = [], I = [], rng = K.rng(5), cc = new THREE.Color(), vi = 0;
        pads.forEach(function (pd) {
          for (var q = 0; q < pd[4]; q++) {
            var ra = rng() * 6.283, dd = Math.sqrt(rng()) * pd[3] * 0.95, cx = pd[0] + Math.cos(ra) * dd, cz = pd[2] + Math.sin(ra) * dd, rim = dd / pd[3];
            var cy = pd[1] + (rng() - 0.35) * 0.55 - rim * rim * 0.35, s = (1.55 + rng() * 0.8) * (pd[3] > 2.6 ? 1.15 : 1);   // round 5: 25 larger cards (was 41)
            var a = rim > 0.55 ? ra + Math.PI / 2 + (rng() - 0.5) * 0.6 : rng() * 6.283, tl = (rim > 0.55 ? 0.45 + rng() * 0.6 : 0.2 + rng() * 0.45) * (rng() < 0.5 ? -1 : 1);
            var ux = Math.cos(a), uz = Math.sin(a), vx = -uz * Math.cos(tl), vy = Math.sin(tl), vz = ux * Math.cos(tl);
            var nx = cx - pd[0], ny = pd[3] * 1.6, nz = cz - pd[2], nl = Math.hypot(nx, ny, nz);
            cc.setHex(cols[q % cols.length]).multiplyScalar(0.8 + (cy - pd[1] + 0.4) * 0.5 + rng() * 0.15);
            var flip = rng() < 0.5, ou = rng(), ov = rng();
            [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (k) {
              P.push(cx + (ux * k[0] + vx * k[1]) * s * 0.5, cy + vy * k[1] * s * 0.5, cz + (uz * k[0] + vz * k[1]) * s * 0.5);
              // the atlas holds 8 large leaves: tile it ~2.2x per card (fract in the shader) so a card reads as a dense cluster of hand-sized leaves
              N.push(nx / nl, ny / nl, nz / nl); U.push((flip ? 1 - (k[0] + 1) / 2 : (k[0] + 1) / 2) * 2.2 + ou, (k[1] + 1) / 2 * 2.2 + ov); C.push(cc.r, cc.g, cc.b); E.push(0);
            });
            I.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3); vi += 4;
          }
        });
        var g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('cuv', new THREE.Float32BufferAttribute(U, 2));
        g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('emissive', new THREE.Float32BufferAttribute(E, 1)); g.setIndex(I); g.computeBoundingSphere();
        return g;
      })([[2.9, 5.35, 0.7, 2.0, 4], [-2.5, 5.15, 1.3, 2.4, 5], [0.5, 5.85, -2.6, 2.0, 4], [-1.1, 6.05, -0.6, 2.4, 5], [0.1, 5.95, -0.1, 3.0, 7]], [0x5a6430, 0x646e34, 0x505a2c]);
    }
    var b_ = DW.biomeIndex;
    /* --- camps: one per biome. Discover them by walking in; fast travel from the map (M) */
    DW.camps = [];
    function tentGeo() {
      var g = new Co(4, 4.2, 24, 6, true), p2 = g.attributes.position;
      for (var q = 0; q < p2.count; q++) { var x = p2.getX(q), y = p2.getY(q), z = p2.getZ(q), a = Math.atan2(z, x), h = (y + 2.1) / 4.2, sag = 1 - 0.09 * (1 - Math.abs(Math.cos(a * 3))) * Math.sin(Math.PI * Math.min(1, h * 1.15 + 0.05)); p2.setXYZ(q, x * sag, y - (1 - Math.abs(Math.cos(a * 3))) * 0.12 * (h < 0.04 ? 1 : 0), z * sag); }
      g.computeVertexNormals(); return g;
    }
    var campGeo = MG([
      { geo: X(new Cy(0.08, 0.08, 5, 4), -6, 2.5, -3), color: 0x4a3226 },   // tent pole (the tent itself is its own canvas mesh, see tentGeoC)
      { geo: X(new Bx(3, 1, 1.4), 5, 0.5, -2), color: 0x4a3a30 }, { geo: X(new Bx(1.2, 0.7, 0.9), 5.6, 1.35, -2), color: 0x2a2a2e }, { geo: X(new Bx(0.6, 0.25, 0.5), 4.3, 1.1, -1.9), color: 0xff7a30, emissive: 1 },
      { geo: X(new Cy(1.1, 1.3, 0.25, 10), 0, 0.12, 2), color: 0x555055 }, { geo: X(new Cy(0.1, 0.1, 1.8, 5), 0.3, 0.3, 2, 0, 0, 1.4), color: 0x4a3226 }, { geo: X(new Cy(0.1, 0.1, 1.8, 5), -0.2, 0.3, 2.2, 0.6, 0, 1.4), color: 0x4a3226 },
      { geo: X(new Bx(0.3, 6, 0.3), 8, 3, 5), color: 0x4a3226 }, { geo: X(new Bx(0.05, 1.7, 0.95), 8, 4.95, 5.62), color: 0x2fb7c8, emissive: 0.35 }, { geo: X(new Bx(0.08, 0.08, 1.05), 8, 5.84, 5.6), color: 0x4a3226 },   // pennant on the pole (round 8: was a glowing square floating beside it)
      // hunt board
      { geo: X(new Bx(0.2, 2.4, 0.2), -8.6, 1.2, 8), color: 0x4a3226 }, { geo: X(new Bx(0.2, 2.4, 0.2), -5.8, 1.2, 8), color: 0x4a3226 }, { geo: X(new Bx(3.2, 1.6, 0.12), -7.2, 1.9, 8), color: 0x6a5038 },
      { geo: X(new Bx(0.7, 0.5, 0.02), -8.0, 2.1, 8.07), color: 0xeae0c8 }, { geo: X(new Bx(0.6, 0.6, 0.02), -7.0, 1.8, 8.07), color: 0xeae0c8 }, { geo: X(new Bx(0.5, 0.45, 0.02), -6.2, 2.2, 8.07), color: 0xffd0a0, emissive: 0.3 }
    ]);
    var campMat = DW.mat({ roughness: 0.8, side: THREE.DoubleSide, glow: 2.4 });
    // canvas tent (round 8/9): a twelve-panel cone sagging between six ribs, on its own smooth material (the camp's
    // stone-grain detail made it read as a rock cone), darker seams down the ribs, sun-bleached top, dusty hem
    var tentGeoC = MG([{ geo: X(tentGeo(), -6, 2.1, -3), color: 0xc2a476 }]), tentMat = DW.mat({ roughness: 0.92, side: THREE.DoubleSide, detail: 0, glow: 0 });
    (function () { var tp = tentGeoC.attributes.position, tc = tentGeoC.attributes.color; for (var q = 0; q < tp.count; q++) { var x = tp.getX(q) + 6, y = tp.getY(q), z = tp.getZ(q) + 3, a = Math.atan2(z, x), h = y / 4.2, seam = Math.pow(Math.abs(Math.cos(a * 3)), 40), k = (0.86 + 0.18 * h) * (1 - 0.28 * seam) * (h < 0.12 ? 0.72 + h * 2.3 : 1) * (0.96 + 0.08 * Math.sin(a * 37 + y * 3)); tc.setXYZ(q, tc.getX(q) * k, tc.getY(q) * k, tc.getZ(q) * k * (h < 0.12 ? 0.92 : 1)); } tc.needsUpdate = true; })();
    function campSpot(cx, cz) {
      for (var r2 = 0; r2 < 420; r2 += 12) for (var a2 = 0; a2 < 16; a2++) {
        var x = cx + Math.cos(a2 / 16 * 6.283 + r2) * r2, z = cz + Math.sin(a2 / 16 * 6.283 + r2) * r2, ok = true;
        if (!DW.inBounds(x, z) || DW.height(x, z) < DW.WATER + 1.2 || DW.height(x, z) > 60 || DW.lava(x, z) > 0.01) continue;
        for (var q = 0; q < 8 && ok; q++) { var px = x + Math.cos(q * 0.785) * 12, pz = z + Math.sin(q * 0.785) * 12; if (DW.slope(px, pz) > 0.3 || DW.lava(px, pz) > 0.01 || DW.height(px, pz) < DW.WATER + 0.8) ok = false; }
        if (ok && DW.slope(x, z) < 0.2) return [x, z];
        if (r2 === 0) break;
      }
      return [cx, cz];
    }
    DW.nearCamp = function (x, z, r) { for (var q = 0; q < DW.camps.length; q++) if (Math.hypot(x - DW.camps[q].x, z - DW.camps[q].z) < r) return DW.camps[q]; return null; };
    DW.BIOMES.forEach(function (bm, bi) {
      var p = bi === 0 ? [DW.CAMP.x, DW.CAMP.z] : campSpot(bm.c[0] * 0.82, bm.c[1] * 0.82);
      var cy = DW.height(p[0], p[1]), g = new THREE.Group(); g.position.set(p[0], cy, p[1]); scene.add(g);
      var mm = new THREE.Mesh(campGeo, campMat); mm.castShadow = true; mm.receiveShadow = true; g.add(mm); var tm = new THREE.Mesh(tentGeoC, tentMat); tm.castShadow = true; tm.receiveShadow = true; g.add(tm);
      var fire = new THREE.PointLight(0xff8a40, 3, 18, 2); fire.position.set(0, 1.2, 2); g.add(fire);
      var camp = { id: bm.id, name: bm.name.split(' ')[0] + ' Camp', biome: bi, x: p[0], z: p[1], y: cy, fireLight: fire,
        fire: new V3(p[0], cy + 0.5, p[1] + 2), bench: new V3(p[0] + 5, cy, p[1] - 2), board: new V3(p[0] - 7.2, cy, p[1] + 9) };
      DW.camps.push(camp);
      addCol(p[0] - 6, p[1] - 3, 3.4, 'tent'); addCol(p[0] + 5, p[1] - 2, 1.3, 'bench'); addCol(p[0] - 7.2, p[1] + 8, 1.2, 'board');
    });
    DW.campFire = DW.camps[0].fire; DW.campBench = DW.camps[0].bench;
    function okSpot(x, z, minG) {
      if (!DW.inBounds(x, z)) return false;
      var h = DW.height(x, z); if (h < DW.WATER + 1.6) return false;
      if (DW.nearCamp(x, z, 26)) return false;
      if (Math.hypot(x - DW.NEST.x, z - DW.NEST.z) < 34) return false;
      if (DW.lava(x, z) > 0.05) return false;
      return DW.slope(x, z) < 0.55 && (minG == null || DW.grass(x, z) > minG);
    }
    function inWater(x, z) { var h = DW.height(x, z); return h < DW.WATER - 0.3 && h > DW.WATER - 3; }
    var PROPS = [
      // biome, geometry, material, count, place(x,z)->scale, collider radius, view distance, casts shadow
      { b: 0, geo: GEO.acacia, cards: 'acacia', mat: MAT_ROUGH, n: 900, col: 0.45, view: 1400, shadow: true, place: function (x, z) { if (!okSpot(x, z, 0.25)) return 0; var near = Math.abs(z - DW.riverZ(x)) < 70 ? 1 : 0.35; if (rnd() > near * (0.4 + K.fbm2(x * 0.01, z * 0.01, 2))) return 0; return 0.8 + rnd() * 0.6; } },
      { b: 0, geo: function () { return GEO.pine(0x2c5a3c, 0x2a4e36); }, ez: 0, mat: MAT_ROUGH, n: 90, col: 0.35, view: 1400, shadow: true, place: function (x, z) { if (!okSpot(x, z, 0.1)) return 0; if (K.fbm2(x * 0.008 + 50, z * 0.008, 3) < 0.5) return 0; return 0.8 + rnd() * 0.7; } },
      { b: -1, geo: function () { return GEO.rock(0x8a6a58); }, mat: MAT_ROCK, n: 1400, col: 0.85, view: 900, shadow: true, place: function (x, z) { var bi = DW.biomeAt(x, z); if (bi === 2 || bi === 5 || bi === 4) return 0; if (!DW.inBounds(x, z) || DW.nearCamp(x, z, 20) || Math.hypot(x - DW.NEST.x, z - DW.NEST.z) < 26) return 0; var m = DW.mesa(x, z), s2 = DW.slope(x, z); if (rnd() > 0.2 + m * 0.6 + s2 * 0.4) return 0; return 0.5 + Math.pow(rnd(), 2.5) * 4.5; } },
      { b: 0, geo: GEO.pylon, mat: DW.mat({ roughness: 0.4, metalness: 0.3, glow: 2.6 }), n: 22, col: 2.2, view: 2400, shadow: true, place: function (x, z) { return DW.mesa(x, z) > 0.9 && DW.slope(x, z) < 0.4 && DW.height(x, z) > 20 ? 1 : 0; } },
      { b: 1, geo: GEO.giantTree, mat: MAT_GLASS, n: 520, col: 1.9, view: 1800, shadow: true, place: function (x, z) { if (!okSpot(x, z)) return 0; return 0.75 + rnd() * 0.55; } },
      { b: 1, geo: function () { return GEO.pine(0x1e4430, 0x24503a); }, ez: 1, mat: MAT_ROUGH, n: 700, col: 0.4, view: 1100, shadow: true, place: function (x, z) { return okSpot(x, z) ? 1.2 + rnd() * 0.8 : 0; } },
      { b: 1, geo: GEO.fern, mat: MAT_ROUGH, n: 2600, col: 0, view: 200, place: function (x, z) { return okSpot(x, z) ? 0.8 + rnd() * 0.9 : 0; } },
      { b: 1, geo: function () { return GEO.glowshroom(0x4af0e0); }, mat: MAT_GLOW, n: 700, col: 0, view: 320, place: function (x, z) { return okSpot(x, z) ? 0.7 + rnd() * 1.6 : 0; } },
      { b: 1, geo: GEO.log, mat: MAT_ROUGH, n: 160, col: 0, view: 500, shadow: true, place: function (x, z) { return okSpot(x, z) ? 0.8 + rnd() * 0.5 : 0; } },
      { b: 2, geo: function () { return GEO.pine(0x1e3a32, 0x22423a, 0xe6eef6); }, ez: 2, mat: MAT_ROUGH, n: 900, col: 0.35, view: 1400, shadow: true, place: function (x, z) { if (!okSpot(x, z)) return 0; if (DW.height(x, z) > 70) return 0; return 0.9 + rnd() * 0.8; } },
      { b: 2, geo: GEO.iceSpire, mat: MAT_GLASS, n: 320, col: 1.6, view: 1800, shadow: true, place: function (x, z) { if (!DW.inBounds(x, z) || DW.nearCamp(x, z, 30) || DW.slope(x, z) > 0.8) return 0; return 0.6 + rnd() * 1.3; } },
      { b: 2, geo: function () { return GEO.rock(0x6a6f7a, true); }, mat: MAT_ROCK, n: 500, col: 0.85, view: 900, shadow: true, place: function (x, z) { if (!DW.inBounds(x, z) || DW.nearCamp(x, z, 20)) return 0; return 0.6 + Math.pow(rnd(), 2) * 4; } },
      { b: 3, geo: GEO.bloomTree, mat: MAT_ROUGH, n: 650, col: 0.5, view: 1400, shadow: true, place: function (x, z) { return okSpot(x, z) ? 0.8 + rnd() * 0.6 : 0; } },
      { b: 3, geo: GEO.hoodoo, mat: MAT_ROCK, n: 260, col: 1.5, view: 1600, shadow: true, place: function (x, z) { if (!okSpot(x, z) || DW.mesa(x, z) > 0.4) return 0; return 0.8 + rnd() * 1.4; } },
      { b: 4, geo: GEO.basalt, mat: MAT_ROCK, n: 360, col: 2.2, view: 1400, shadow: true, place: function (x, z) { if (!DW.inBounds(x, z) || DW.lava(x, z) > 0.05 || DW.nearCamp(x, z, 24)) return 0; return 0.7 + rnd() * 1.1; } },
      { b: 4, geo: GEO.obsidian, mat: MAT_GLASS, n: 420, col: 0.7, view: 700, shadow: true, place: function (x, z) { return okSpot(x, z) ? 0.6 + rnd() * 1.2 : 0; } },
      { b: 4, geo: GEO.charred, mat: MAT_GLOW, n: 380, col: 0.3, view: 900, shadow: true, place: function (x, z) { return okSpot(x, z) ? 0.8 + rnd() * 0.7 : 0; } },
      { b: 4, geo: GEO.vent, mat: MAT_GLOW, n: 60, col: 2.6, view: 1400, shadow: true, vent: true, place: function (x, z) { return okSpot(x, z) ? 0.9 + rnd() * 0.6 : 0; } },
      { b: 5, geo: GEO.saltPillar, mat: MAT_GLASS, n: 420, col: 1.3, view: 1800, shadow: true, place: function (x, z) { if (!DW.inBounds(x, z) || DW.nearCamp(x, z, 24)) return 0; return 0.6 + Math.pow(rnd(), 1.5) * 1.8; } },
      { b: 5, geo: GEO.glasscane, mat: MAT_GLOW, n: 320, col: 0.4, view: 700, shadow: true, place: function (x, z) { return okSpot(x, z) ? 0.8 + rnd() * 0.6 : 0; } },
      { b: 5, geo: function () { return GEO.rock(0xc8bcb0); }, mat: MAT_ROCK, n: 260, col: 0.85, view: 800, shadow: true, place: function (x, z) { return okSpot(x, z) ? 0.5 + Math.pow(rnd(), 2) * 3 : 0; } },
      { b: 6, geo: GEO.ribcage, mat: MAT_ROUGH, n: 26, col: 0, view: 2600, shadow: true, big: true, place: function (x, z) { return okSpot(x, z) && DW.slope(x, z) < 0.25 ? 0.8 + rnd() * 0.6 : 0; } },
      { b: 6, geo: GEO.vertebrae, mat: MAT_ROUGH, n: 70, col: 0, view: 1300, shadow: true, place: function (x, z) { return okSpot(x, z) ? 0.8 + rnd() * 0.8 : 0; } },
      { b: 6, geo: function () { return GEO.shrub(0x7a6a48); }, mat: MAT_ROUGH, n: 900, col: 0, view: 300, place: function (x, z) { return okSpot(x, z) ? 0.7 + rnd() * 0.8 : 0; } },
      { b: 6, geo: function () { return GEO.rock(0xb0a088); }, mat: MAT_ROCK, n: 300, col: 0.85, view: 800, shadow: true, place: function (x, z) { return okSpot(x, z) ? 0.5 + Math.pow(rnd(), 2) * 3.5 : 0; } },
      { b: 7, geo: GEO.spire, mat: MAT_ROCK, n: 130, col: 3.6, view: 2600, shadow: true, place: function (x, z) { if (!DW.inBounds(x, z) || DW.nearCamp(x, z, 40)) return 0; return 0.6 + rnd() * 0.8; } },
      { b: 7, geo: GEO.floater, mat: MAT_GLOW, n: 90, col: 0, view: 2600, shadow: true, place: function (x, z) { if (!DW.inBounds(x, z)) return 0; return 0.5 + rnd() * 1.1; } },
      { b: 7, geo: GEO.violetTree, mat: MAT_ROUGH, n: 700, col: 0.4, view: 1300, shadow: true, place: function (x, z) { return okSpot(x, z) ? 0.9 + rnd() * 0.6 : 0; } },
      { b: 8, geo: GEO.mangrove, mat: MAT_ROUGH, n: 900, col: 0.5, view: 1300, shadow: true, place: function (x, z) { if (!DW.inBounds(x, z) || DW.nearCamp(x, z, 24)) return 0; var h = DW.height(x, z); if (h < DW.WATER - 2.5) return 0; return 0.8 + rnd() * 0.6; } },
      { b: 8, geo: function () { return GEO.glowshroom(0x9aff6a); }, mat: MAT_GLOW, n: 900, col: 0, view: 340, place: function (x, z) { return okSpot(x, z) ? 0.6 + rnd() * 1.4 : 0; } },
      { b: 8, geo: GEO.lily, mat: MAT_GLOW, n: 1200, col: 0, view: 260, water: true, place: function (x, z) { return DW.inBounds(x, z) && inWater(x, z) ? 0.8 + rnd() * 0.8 : 0; } },
      { b: 8, geo: GEO.snag, mat: MAT_ROUGH, n: 260, col: 0.2, view: 800, shadow: true, place: function (x, z) { return DW.inBounds(x, z) && DW.height(x, z) > DW.WATER - 2 ? 0.8 + rnd() * 0.6 : 0; } }
    ];
    /* 175 m cells: small enough for frustum culling and a near/far level of detail, few enough draw calls */
    var PCELL = 175, PN = Math.ceil(SIZE / PCELL), propCells = [];
    DW.vents = [];
    /* far LOD: vertex clustering on a coarse grid (keeps vertex colours + glow, ~5-10x fewer triangles) */
    function lodGeo(src, div) {
      var pos = src.attributes.position, n = pos.count, idx = src.index;
      var triN = idx ? idx.count / 3 : n / 3; if (triN < 160) return src;
      src.computeBoundingBox(); var bb = src.boundingBox, ex = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z), cs = ex / div;
      var map = {}, cid = new Int32Array(n), cn = 0, names = Object.keys(src.attributes), sums = {}, cnt = [];
      names.forEach(function (an) { sums[an] = []; });
      for (var v = 0; v < n; v++) {
        var key = Math.floor((pos.getX(v) - bb.min.x) / cs) + ',' + Math.floor((pos.getY(v) - bb.min.y) / cs) + ',' + Math.floor((pos.getZ(v) - bb.min.z) / cs);
        var c = map[key]; if (c === undefined) { c = map[key] = cn++; cnt.push(0); }
        cid[v] = c; cnt[c]++;
        names.forEach(function (an) { var at = src.attributes[an], s = at.itemSize, S = sums[an]; for (var q = 0; q < s; q++) S[c * s + q] = (S[c * s + q] || 0) + at.array[v * s + q]; });
      }
      var out = new THREE.BufferGeometry();
      names.forEach(function (an) { var at = src.attributes[an], s = at.itemSize, A = new Float32Array(cn * s), S = sums[an]; for (var c = 0; c < cn; c++) for (var q = 0; q < s; q++) A[c * s + q] = S[c * s + q] / cnt[c]; out.setAttribute(an, new THREE.BufferAttribute(A, s, at.normalized)); });
      var nrm = out.attributes.normal; if (nrm) for (var c2 = 0; c2 < cn; c2++) { Pv.fromBufferAttribute(nrm, c2); if (Pv.lengthSq() < 1e-6) Pv.set(0, 1, 0); Pv.normalize(); nrm.setXYZ(c2, Pv.x, Pv.y, Pv.z); }
      var I = [], seen = {};
      for (var t = 0; t < triN; t++) {
        var a = cid[idx ? idx.getX(t * 3) : t * 3], b = cid[idx ? idx.getX(t * 3 + 1) : t * 3 + 1], d = cid[idx ? idx.getX(t * 3 + 2) : t * 3 + 2];
        if (a === b || b === d || a === d) continue;
        var k2 = a < b ? (b < d ? a + ',' + b + ',' + d : a < d ? a + ',' + d + ',' + b : d + ',' + a + ',' + b) : (a < d ? b + ',' + a + ',' + d : b < d ? b + ',' + d + ',' + a : d + ',' + b + ',' + a);
        if (seen[k2]) continue; seen[k2] = 1; I.push(a, b, d);
      }
      if (I.length < 12) return src;
      out.setIndex(I); return out;
    }
    /* real conifers (round 9): where the shared forest kit and its tree generator are loaded (not on low tier), the
       pine props are grown as ez-tree pines (full trees near, lighter copies further, eight-sided pictures far) at the
       same spots and sizes. DW's own cone pines draw until the forest is ready and stay as the fallback; colliders are
       DW's either way. Kinds: 0 steppe, 1 Glasswood, 2 Rimefang (frosted needles). */
    var ezSpots = [], ezOn = tier !== 'low' && !!(window.EZTREE && K.Forest);
    PROPS.forEach(function (pt) {
      var geo = pt.geo(), gr = geo.boundingSphere.radius, geoL = lodGeo(geo, 7), want = Math.round(pt.n * Q.props * (pt.big ? 1 : 1)), got = 0, tries = 0;
      var cells = {}, B = pt.b >= 0 ? DW.BIOMES[pt.b] : null;
      while (got < want && tries < want * 60) {
        tries++;
        var x, z;
        if (B && pt.b !== 0) { var ang = rnd() * 6.283, rr = Math.sqrt(rnd()) * 820; x = B.c[0] + Math.cos(ang) * rr; z = B.c[1] + Math.sin(ang) * rr; }
        else if (pt.b === 0) { x = (rnd() - 0.5) * 1500; z = (rnd() - 0.5) * 1500; }
        else { x = (rnd() - 0.5) * (SIZE - 200); z = (rnd() - 0.5) * (SIZE - 200); }
        if (pt.b >= 0 && DW.biomeAt(x, z) !== pt.b) continue;
        var sc = pt.place(x, z); if (!sc) continue;
        var y = pt.water ? DW.WATER + 0.02 : DW.height(x, z) - 0.15 * sc;
        Eu.set(pt.water ? 0 : (rnd() - 0.5) * 0.08, rnd() * 6.28, pt.water ? 0 : (rnd() - 0.5) * 0.08); Qt.setFromEuler(Eu); Sv.set(sc, sc * (0.85 + rnd() * 0.3), sc); Pv.set(x, y, z);
        M4.compose(Pv, Qt, Sv);
        var ck = Math.floor((x + HALF) / PCELL) + ',' + Math.floor((z + HALF) / PCELL);
        (cells[ck] = cells[ck] || []).push(M4.clone());
        if (pt.col) addCol(x, z, pt.col * sc, 'prop');
        if (ezOn && pt.ez != null) ezSpots.push({ x: x, z: z, kind: pt.ez, scale: sc * (0.9 + rnd() * 0.25) });
        if (pt.vent) DW.vents.push(new V3(x, y + 2.9 * sc, z));
        got++;
      }
      Object.keys(cells).forEach(function (ck) {
        var list = cells[ck], parts = ck.split(','), cx = -HALF + (+parts[0] + 0.5) * PCELL, cz = -HALF + (+parts[1] + 0.5) * PCELL;
        var bs = new THREE.Sphere(new V3(cx, DW.height(cx, cz) + 20, cz), PCELL * 0.75 + gr * 2.5);
        var g = new THREE.BufferGeometry(); Object.keys(geo.attributes).forEach(function (an) { g.setAttribute(an, geo.attributes[an]); }); if (geo.index) g.setIndex(geo.index);
        g.boundingSphere = bs;
        var gL = g; if (geoL !== geo) { gL = new THREE.BufferGeometry(); Object.keys(geoL.attributes).forEach(function (an) { gL.setAttribute(an, geoL.attributes[an]); }); gL.setIndex(geoL.index); gL.boundingSphere = bs; }
        var im = new THREE.InstancedMesh(g, pt.mat, list.length);
        list.forEach(function (m, i) { im.setMatrixAt(i, m); });
        im.castShadow = !!pt.shadow; im.receiveShadow = true; im.matrixAutoUpdate = false; scene.add(im);
        var imC = null; if (pt.cards && CARD_GEO[pt.cards] && MAT_LEAF) { var gC = new THREE.BufferGeometry(), cg = CARD_GEO[pt.cards]; Object.keys(cg.attributes).forEach(function (an) { gC.setAttribute(an, cg.attributes[an]); }); gC.setIndex(cg.index); gC.boundingSphere = bs;
          imC = new THREE.InstancedMesh(gC, MAT_LEAF, list.length); list.forEach(function (m, i) { imC.setMatrixAt(i, m); }); imC.castShadow = false; imC.receiveShadow = true; imC.matrixAutoUpdate = false; imC.visible = false; scene.add(imC); }
        propCells.push({ mesh: im, cards: imC, x: cx, z: cz, view: pt.view * Q.view, g: g, gL: gL, shadow: !!pt.shadow, big: !!pt.big, ez: pt.ez != null });
      });
    });
    if (ezOn && ezSpots.length) {
      try {
        K.Forest(scene, stage.renderer, {
          kinds: [{ preset: 'Pine Medium', tall: 10, leaves: 0x3c6a3e }, { preset: 'Pine Large', tall: 12, leaves: 0x2e5a3c }, { preset: 'Pine Medium', tall: 10, leaves: 0x9aaeb0 }],
          spots: ezSpots, height: function (x, z) { return DW.height(x, z) - 0.1; }, near: 35, mid: 130, far: 1300 * Q.view, seed: 7
        }).then(function (f) {
          land.forest = f; propCells.forEach(function (c) { if (c.ez) { c.hidden = true; c.mesh.visible = false; } });
        }).catch(function (e) { console.warn('DW forest: keeping the cone pines', e); });
      } catch (e) { console.warn('DW forest: keeping the cone pines', e); }
    }
    /* near cells: full mesh + shadows; far cells: the clustered LOD mesh, no shadow (they're outside the shadow box anyway) */
    function updateProps(p) {
      var lodD = Q.propLod * PF.lod, vm = PF.view;
      // leaf-card crowns: near trees only (round 5: 240 m -> 180, 130 on weak GPUs / governor level 6+)
      var weakL = !!(DW.PERFCTL && DW.PERFCTL.level >= 6), LEAF_D = weakL ? 70 : 180;   // cells hold ~150 acacias each: every visible cell draws all of them (c3: +110k tris on steppe)
      propCells.forEach(function (c) {
        if (c.hidden) return;   // replaced by the forest kit's trees
        var d = Math.max(0, Math.hypot(c.x - p.x, c.z - p.z) - PCELL * 0.71), far = d > lodD;
        c.mesh.visible = d < c.view * vm;
        if (c.cards) { c.cards.visible = leafOn && !leafOff && d < LEAF_D * vm * Q.view; c.cards.receiveShadow = !weakL; }
        var gg = far ? c.gL : c.g; if (c.mesh.geometry !== gg) c.mesh.geometry = gg;
        c.mesh.castShadow = c.shadow && d < 70;   // the sun's shadow box is only ±75 m around the player: anything further can't cast into it
      });
    }
    land.refreshProps = function (p) { updateProps(p); };
    // A/B switches for perf work: land.perfTest({hn:1}) old hash noise, {r4:0} no round-4 terrain extras, {cards:0} no leaf cards
    var leafOff = false;
    land.perfTest = function (o) { o = o || {}; if (o.hn != null) LPF.hn = o.hn ? 1 : 0; if (o.r4 != null) LPF.r4 = o.r4 ? 1 : 0; if (o.cards != null) leafOff = !o.cards; tmat.needsUpdate = true; return { hn: LPF.hn, r4: LPF.r4, cards: !leafOff }; };

    /* --- herbs: Glowmoss in every biome. E to gather (one potion each) */
    var herbGeo = MG([
      { geo: X(new Co(0.14, 0.7, 5), 0.1, 0.35, 0, 0, 0, -0.3), color: 0x2f8a6a }, { geo: X(new Co(0.14, 0.6, 5), -0.12, 0.3, 0.05, 0.2, 0, 0.35), color: 0x2f8a6a },
      { geo: X(new Co(0.12, 0.55, 5), 0, 0.28, -0.14, -0.35, 0, 0), color: 0x2f8a6a }, { geo: X(new Sp(0.13, 8, 6), 0.0, 0.72, 0.0), color: 0x7dffd0, emissive: 1 }, { geo: X(new Sp(0.08, 6, 5), 0.2, 0.62, 0.1), color: 0x7dffd0, emissive: 1 }
    ]);
    var HN = 420, herbs = new THREE.InstancedMesh(herbGeo, DW.mat({ roughness: 0.6, glow: 3 }), HN + 40); DW.herbs = [];
    for (var t = 0; t < 20000 && DW.herbs.length < HN; t++) {
      var hx3 = (rnd() - 0.5) * (SIZE - 240), hz3 = (rnd() - 0.5) * (SIZE - 240);
      if (!okSpot(hx3, hz3, null) || DW.height(hx3, hz3) > 60) continue;
      DW.herbs.push({ x: hx3, z: hz3, y: DW.height(hx3, hz3), on: true, back: 0, i: DW.herbs.length });
    }
    herbs.frustumCulled = false;
    // drop herbs right by the first camp so the first potion is easy; remove herbs that ended up inside camps
    DW.herbs = DW.herbs.filter(function (hd) { return !DW.nearCamp(hd.x, hd.z, 16); });
    [[14, 8], [-12, 15], [18, -14]].forEach(function (d) { var x = DW.CAMP.x + d[0], z = DW.CAMP.z + d[1]; DW.herbs.push({ x: x, z: z, y: DW.height(x, z), on: true, back: 0 }); });
    DW.herbs.forEach(function (hd, i) { hd.i = i; });
    herbs.count = DW.herbs.length;
    function herbMatrix(hd) { Pv.set(hd.x, hd.y, hd.z); Sv.setScalar(hd.on ? 1.3 : 0.0001); Qt.setFromEuler(Eu.set(0, hd.i * 2.1, 0)); M4.compose(Pv, Qt, Sv); herbs.setMatrixAt(hd.i, M4); herbs.instanceMatrix.needsUpdate = true; }
    DW.herbs.forEach(herbMatrix); scene.add(herbs);
    DW.nearHerb = function (p, r) { var best = null, bd = r || 2.4; for (var q = 0; q < DW.herbs.length; q++) { var hd = DW.herbs[q]; if (!hd.on) continue; var d = Math.abs(hd.x - p.x) + Math.abs(hd.z - p.z); if (d > 6) continue; d = Math.hypot(hd.x - p.x, hd.z - p.z); if (d < bd) { bd = d; best = hd; } } return best; };
    DW.takeHerb = function (hd) { hd.on = false; hd.back = 150; herbMatrix(hd); };


    /* --- the Vharkhal nest: bones and scorched stones in the basin */
    var nest = new THREE.Group(), ny = DW.height(DW.NEST.x, DW.NEST.z); nest.position.set(DW.NEST.x, ny, DW.NEST.z); scene.add(nest);
    var nestItems = [];
    for (t = 0; t < 26; t++) { var a3 = t / 26 * 6.283 + rnd() * 0.2, rr3 = 9 + rnd() * 3; nestItems.push({ geo: X(new Co(0.25, 2.4 + rnd() * 2, 5), Math.cos(a3) * rr3, 0.6, Math.sin(a3) * rr3, 0.5 * Math.sin(a3), 0, -0.5 * Math.cos(a3)), color: 0xd8cfb8 }); }
    for (t = 0; t < 7; t++) nestItems.push({ geo: X(new To(1.3 + rnd(), 0.18, 5, 10, 3.2), (rnd() - 0.5) * 12, 0.2, (rnd() - 0.5) * 12, Math.PI / 2, 0, rnd() * 6), color: 0xcfc4a8 });
    nestItems.push({ geo: X(new Cy(8.5, 9.5, 0.4, 24), 0, 0.05, 0), color: 0x3a2a24 });
    var nestMesh = new THREE.Mesh(MG(nestItems), DW.mat({ roughness: 0.9 })); nestMesh.receiveShadow = true; nestMesh.castShadow = true; nest.add(nestMesh);

    /* --- GPU grass + flowers that travel with the player, coloured per biome.
       Crossed alpha-tested cards cut from the CC0 grass atlases (grass_blades_dry_diff on the golden lands, grass_blades_diff
       on the green ones), colour-transferred onto the biome's base/tip colours, base darkening, wind sway, distance fade.
       Until the atlas is in (or if it is missing) the cards draw procedural blades. Density comes from DW.QUALITY.grass. */
    var GN = Math.round(Q.grass * 0.28), GS = Q.gs;
    var bl = new THREE.InstancedBufferGeometry(), gpos = [], gnrm = [], guv = [], gidx = [];
    [[1, 0], [0, 1]].forEach(function (ax, qd) {            // two quads, each 2 columns x 3 rows (bends along its height)
      for (var r = 0; r < 3; r++) for (var c = 0; c < 2; c++) { var u = c, v = r / 2; gpos.push((u - 0.5) * ax[0], v, (u - 0.5) * ax[1]); gnrm.push(ax[1], 0, ax[0]); guv.push(u, v); }
      var o = qd * 6; for (r = 0; r < 2; r++) { var a = o + r * 2; gidx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    bl.setAttribute('position', new THREE.Float32BufferAttribute(gpos, 3)); bl.setAttribute('normal', new THREE.Float32BufferAttribute(gnrm, 3)); bl.setAttribute('uv', new THREE.Float32BufferAttribute(guv, 2));
    bl.setIndex(gidx);
    var inst = new Float32Array(GN * 4), gr = K.rng(77);
    for (k = 0; k < GN; k++) { inst[k * 4] = gr(); inst[k * 4 + 1] = gr(); inst[k * 4 + 2] = gr(); inst[k * 4 + 3] = gr(); }
    bl.setAttribute('inst', new THREE.InstancedBufferAttribute(inst, 4)); bl.instanceCount = GN;
    function cv(h) { var c = new THREE.Color(h); return new V3(c.r, c.g, c.b); }
    var grassU = { uHM: { value: hmTex }, uCenter: { value: new V3() }, uPlayer: { value: new V3() }, uTime: { value: 0 }, uSize: { value: GS }, uNear: { value: 0 }, uWind: { value: 0.1 }, uWindDir: { value: new THREE.Vector2(0.8, -0.6) },
      uDry: { value: 0 }, uLight: { value: new V3(1, 1, 1) }, uSunDir: { value: new V3() }, uSun: { value: new V3() }, uMonster: { value: new V3(0, -999, 0) }, uNight: { value: 0 },
      uGT: { value: TEX_W }, uGTavg: { value: new V3(1, 1, 1) }, uGTOn: { value: 0 },
      uBase: { value: DW.BIOMES.map(function (b) { return cv(b.grass.base); }) }, uTip: { value: DW.BIOMES.map(function (b) { return cv(b.grass.tip); }) }, uTip2: { value: DW.BIOMES.map(function (b) { return cv(b.grass.tip2); }) },
      uFlower: { value: DW.BIOMES.map(function (b) { return cv(b.grass.flower); }) }, uGH: { value: DW.BIOMES.map(function (b) { return b.grass.h; }) },
      uPale: { value: DW.BIOMES.map(function (b) { return b.grass.pale != null ? b.grass.pale : 0.2; }) } };
    Object.keys(atmoU).forEach(function (kk) { grassU[kk] = atmoU[kk]; });
    var GDEF = { DW_GTUFT: 1, DW_GPALE: 1 };   // land.perfTest grass switches (compile-time)
    var grass = new THREE.Mesh(bl, new THREE.ShaderMaterial({
      uniforms: grassU, side: THREE.DoubleSide, defines: GDEF,
      vertexShader: [
        'attribute vec4 inst; uniform sampler2D uHM; uniform vec3 uCenter,uPlayer,uMonster; uniform float uTime,uSize,uWind,uDry,uNear,uHole; uniform vec2 uWindDir;',
        'uniform vec3 uBase[' + NB + ']; uniform vec3 uTip[' + NB + ']; uniform vec3 uTip2[' + NB + ']; uniform vec3 uFlower[' + NB + ']; uniform float uGH[' + NB + ']; uniform float uPale[' + NB + ']; varying float vPale; varying float vCf; uniform vec3 uLight; varying vec3 vHue; varying float vLumT;',
        'varying float vT; varying vec3 vWP; varying vec3 vBase; varying vec3 vTipC; varying float vFl; varying vec2 vN; varying vec2 vUv; varying vec2 vLoc; varying float vFade;',
        HM_GLSL,
        'float gh2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }',
        'float gn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(gh2(i),gh2(i+vec2(1,0)),f.x), mix(gh2(i+vec2(0,1)),gh2(i+vec2(1,1)),f.x), f.y); }',
        'void main(){',
        '  vec2 wp = inst.xy*uSize; wp = mod(wp - uCenter.xz + uSize*0.5, uSize) - uSize*0.5 + uCenter.xz;',
        '  vec4 hg = hm(wp); float dist = length(wp-uCenter.xz); int bi = int(hg.z+0.5);',
        '  vFade = uNear > 0.5 ? 0.0 : smoothstep(uSize*0.3, uSize*0.48, dist);',
        '  float g = hg.y * (1.0-vFade*0.6);',
        // thin lands (salt, ash, snow) get a few real tufts instead of a sprinkle of tiny cards
        '  float cull = step(g*3.0, fract(inst.y*7.31)) + (uNear > 0.5 ? step(uSize*0.5*(0.42+0.58*fract(inst.x*3.7+inst.z)), dist) : 0.0);',
        '  vPale = 0.2; float gh = 1.0; vec3 base = uBase[0], tip = uTip[0], tip2 = uTip2[0], fl = uFlower[0];',
        '  for(int i=0;i<' + NB + ';i++){ if(i==bi){ gh=uGH[i]; vPale=uPale[i]; base=uBase[i]; tip=uTip[i]; tip2=uTip2[i]; fl=uFlower[i]; } }',
        '  float flower = step(0.965, inst.z) * step(0.25, g);',
        '  if(uNear < 0.5) cull += step(dist, uHole*(0.25+0.4*fract(inst.z*5.3+inst.y*2.1)));',   // round 8: the blade tufts own the ground round the hunter
        '  float clump = 0.55 + 0.9*gn(wp*0.09) * (0.7+0.3*gn(wp*0.5));',
        // atlas cell: 0 = tall blade bundle, 1-5 = clumps (stretched up so the steppe grass reaches knee-to-waist)
        '  float pick = fract(inst.x*91.7 + inst.w*13.1); vec4 rc; float wf;',
        '  if(pick < 0.3){ rc = vec4(0.718,0.336,0.938,0.844); wf = 0.55; }',
        '  else if(pick < 0.46){ rc = vec4(0.195,0.104,0.493,0.256); wf = 1.1; }',
        '  else if(pick < 0.6){ rc = vec4(0.239,0.004,0.493,0.121); wf = 1.15; }',
        '  else if(pick < 0.74){ rc = vec4(0.576,0.004,0.786,0.143); wf = 0.85; }',
        '  else if(pick < 0.88){ rc = vec4(0.586,0.141,0.815,0.246); wf = 1.15; }',
        '  else { rc = vec4(0.027,0.004,0.2,0.133); wf = 0.78; }',
        '  vUv = mix(rc.xy, rc.zw, uv); vLoc = uv;',
        // knee-to-waist on the full steppe: g*(2-g) lifts the middling cover, thin cover stays short
        '  float hgt = (0.4+inst.z*0.58)*g*(2.0-g)*gh*clump*0.82; vT = position.y; vFl = flower;',
        // short cover: fewer but grass-shaped tufts instead of a sprinkle of squat squares
        '#if DW_GTUFT == 1',
        '  if(hgt < 0.32 && flower < 0.5){ cull += step(hgt*2.6, fract(inst.z*17.3+inst.w*3.1)); hgt = 0.36 + inst.z*0.22; }',   // round 5 size (A/B switch)
        '#else',
        '  if(hgt < 0.32 && flower < 0.5){ cull += step(hgt*2.6, fract(inst.z*17.3+inst.w*3.1)); hgt = 0.32 + inst.z*0.16; }',   // round 3 size
        '#endif',
        '  vec3 p = position; p.y *= hgt; p.xz *= wf*max(hgt, 0.2);',
        '  float an = inst.w*6.2831; float cs=cos(an), sn=sin(an); p.xz = vec2(p.x*cs - p.z*sn, p.x*sn + p.z*cs); vN = vec2(normal.x*cs - normal.z*sn, normal.x*sn + normal.z*cs);',
        '  float w = sin(uTime*1.6 + wp.x*0.13 + wp.y*0.09)*0.55 + sin(uTime*3.3 + wp.x*0.7 - wp.y*0.4)*0.22 + sin(uTime*0.7+wp.y*0.05)*0.3;',
        '  vec2 bend = uWindDir*(w*(0.16+uWind*0.35) + uWind*0.55)*vT*vT*hgt*0.8;',
        '  vec2 dp = wp-uPlayer.xz; float dl=length(dp); if(dl<1.4 && dl>0.001) bend += dp/dl*(1.4-dl)*0.9*vT;',
        '  vec2 dm = wp-uMonster.xz; float dml=length(dm); if(dml<6.0 && dml>0.001) bend += dm/dml*(6.0-dml)*0.3*vT;',
        '  p.xz += bend; p.y -= dot(bend,bend)*0.35;',
        '  vec3 world = vec3(wp.x, hg.x - 0.04, wp.y) + p; if(g < 0.05 || cull > 0.5) world.y -= 100.0;',
        '  vec3 dryT = mix(vec3(0.7,0.58,0.32), vec3(0.82,0.7,0.42), inst.w);',
        '  vBase = mix(base, base*1.3+vec3(0.05,0.03,0.0), uDry*0.6); vTipC = mix(mix(tip, tip2, inst.w), dryT, uDry*0.7);',
        '  float jit = 0.82 + 0.36*inst.y; vTipC *= jit; vBase *= 0.8+0.4*gn(wp*0.3);',
        '  vBase = mix(vBase, vTipC*0.78, 0.6*(1.0-smoothstep(0.15, 0.6, g)));',   // thin lands: pale tussocks, not dark specks (round 4)
        '  if(flower > 0.5) vTipC = fl*(0.8+inst.w*0.5);',
        '  vCf = smoothstep(6.0, 30.0, length(cameraPosition - world)); vPale *= mix(0.8, 1.0, vCf)*(1.0-flower*0.5);',
        '  vec3 lw = vec3(0.3,0.59,0.11); vec3 lt = uLight/max(dot(uLight, lw), 1e-3), thc = vTipC/max(dot(vTipC, lw), 1e-3); vHue = mix(thc, thc*lt, 0.3); vLumT = dot(vTipC*uLight, lw)*mix(0.55, 0.85, vCf);',
        '  vWP = world; gl_Position = projectionMatrix*viewMatrix*vec4(world,1.0); }'
      ].join('\n'),
      fragmentShader: [
        'uniform float uNight, uGTOn; uniform vec3 uLight,uSunDir,uSun,uGTavg; uniform sampler2D uGT; varying float vPale; varying float vCf; varying vec3 vHue; varying float vLumT;',
        'varying float vT; varying vec3 vWP; varying vec3 vBase; varying vec3 vTipC; varying float vFl; varying vec2 vN; varying vec2 vUv; varying vec2 vLoc; varying float vFade;',
        DW.ATMO_GLSL,
        'void main(){',
        '  vec3 col = mix(vBase, vTipC, smoothstep(0.0,1.0,vT));',
        '  float cut = mix(0.42, 0.55, vFade);',
        '  if(uGTOn > 0.5){ vec4 tx = texture2D(uGT, vUv); if(tx.a < cut) discard;',
        '    vec3 tl = tx.rgb*tx.rgb*(tx.rgb*0.3+0.7)/uGTavg; float l = dot(tl, vec3(0.3,0.59,0.11)); col *= clamp(mix(vec3(l), tl, 0.5), 0.3, 1.9); }',
        '  else { float s = abs(fract(vLoc.x*5.0 + sin(vLoc.y*2.5 + vWP.x)*0.25) - 0.5); if(s > 0.2*(1.0-vLoc.y)+0.015) discard; }',
        // muted, filmic: cards lose saturation and their dark roots with distance so a field reads as one pale carpet, not clumps (round 4)
        '#if DW_GPALE == 1',
        '  float cfar = vCf; float gl0 = dot(col, vec3(0.3,0.59,0.11));',
        '  col = mix(vec3(gl0), col, mix(0.95, 0.8, cfar)) * mix(1.04, 1.14, cfar);',
        '  float lam = 0.62 + 0.38*abs(dot(normalize(vN), normalize(uSunDir.xz+1e-4))); col *= lam * mix(mix(0.58, 0.8, cfar), 1.0, smoothstep(0.0,0.65,vT));',
        '#else',
        '  float lam = 0.62 + 0.38*abs(dot(normalize(vN), normalize(uSunDir.xz+1e-4))); col *= lam * mix(0.42, 1.0, smoothstep(0.0,0.65,vT));',
        '#endif',
        '  vec3 v = normalize(cameraPosition - vWP); float sss = pow(max(dot(-v, uSunDir),0.0), 4.0)*vT;',
        '  col = col*uLight + uSun*sss*0.35*vTipC + vTipC*vFl*smoothstep(0.7,1.0,vT)*uNight*0.6;',
        // round 4b: straw hue lock. The dry atlas + low orange sun pushed cards to rust-orange clumps; pull each land's cards back to its own pale tip hue (keeping a little of the sun's warmth) and lift dark tufts so pale lands read as straw, not specks
        '#if DW_GPALE == 1',
        '  col = mix(col, max(dot(col, vec3(0.3,0.59,0.11)), vLumT) * vHue, vPale);',   // round 5: hue + target luminance per vertex
        '#endif',
        '  gl_FragColor = vec4(atmo(col, vWP),1.0); }'
      ].join('\n')
    }));
    grass.frustumCulled = false; scene.add(grass);
    /* --- real grass blades round the hunter (round 8). Replaces the near card carpet: tufts of 7 curved, tapered,
       round-shaded blades that lean out of their tuft, bend over their flat side in the wind, part around the hunter
       and are pressed flat by big animals. Lit in 3D (wrap diffuse, a waxy sheen, sunlight through the blade when it is
       behind them) and coloured from the same biome tables as the cards, so the far card field takes over without a seam.
       The cards thin out inside the blade disc (uHole). Not on low tier: that keeps the old near carpet off. */
    var GNN = tier === 'low' ? 0 : Math.round(Q.grass * 0.12), BR = 15, blN = null, grassNear = null;
    grassU.uHole = { value: 0 };
    if (GNN) {
      var BPT = 9, BSEG = 4, bp = [], bA = [], bO = [], bI = [], brr = K.rng(131);
      for (var bb = 0; bb < BPT; bb++) {
        var oa = bb === 0 ? 0 : brr() * 6.2832, off = bb === 0 ? 0 : 0.03 + Math.sqrt(brr()) * 0.07;
        var la = oa + (brr() - 0.5) * 0.9, lean = bb === 0 ? 0.12 : 0.3 + brr() * 0.8, hs = bb === 0 ? 1.08 : 0.55 + brr() * 0.55, bw = 0.6 + brr() * 0.8, b0 = bp.length / 3;
        for (var br = 0; br <= BSEG; br++) for (var bc = 0; bc < 2; bc++) { bp.push(bc - 0.5, br / BSEG, 0); bA.push(la, lean, hs, bw); bO.push(Math.cos(oa) * off, Math.sin(oa) * off); }
        for (br = 0; br < BSEG; br++) { var ba = b0 + br * 2; bI.push(ba, ba + 1, ba + 2, ba + 1, ba + 3, ba + 2); }
      }
      blN = new THREE.InstancedBufferGeometry();
      blN.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); blN.setAttribute('bA', new THREE.Float32BufferAttribute(bA, 4)); blN.setAttribute('bO', new THREE.Float32BufferAttribute(bO, 2)); blN.setIndex(bI);
      var instN = new Float32Array(GNN * 4), grN = K.rng(91); for (var kn = 0; kn < GNN * 4; kn++) instN[kn] = grN();
      blN.setAttribute('inst', new THREE.InstancedBufferAttribute(instN, 4)); blN.instanceCount = GNN;
      grassU.uHole.value = BR;
      var bladeU = Object.assign({}, grassU, { uSize: { value: BR * 2 }, uR: { value: BR } });
      grassNear = new THREE.Mesh(blN, new THREE.ShaderMaterial({
        uniforms: bladeU, side: THREE.DoubleSide,
        vertexShader: [
          'attribute vec4 inst; attribute vec4 bA; attribute vec2 bO; uniform sampler2D uHM; uniform vec3 uCenter,uPlayer,uMonster; uniform float uTime,uSize,uWind,uDry,uR; uniform vec2 uWindDir;',
          'uniform vec3 uBase[' + NB + ']; uniform vec3 uTip[' + NB + ']; uniform vec3 uTip2[' + NB + ']; uniform float uGH[' + NB + ']; uniform float uPale[' + NB + ']; uniform vec3 uFlower[' + NB + ']; uniform vec3 uLight;',
          'varying float vT; varying vec3 vWP; varying vec3 vCol; varying vec3 vN; varying float vPale; varying vec3 vHue; varying float vLumT; varying float vEdge;',
          HM_GLSL,
          'float gh2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }',
          'float gn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(gh2(i),gh2(i+vec2(1,0)),f.x), mix(gh2(i+vec2(0,1)),gh2(i+vec2(1,1)),f.x), f.y); }',
          'void main(){',
          '  vec2 wp = inst.xy*uSize; wp = mod(wp - uCenter.xz + uSize*0.5, uSize) - uSize*0.5 + uCenter.xz;',
          '  float an = inst.w*6.2831, cs = cos(an), sn = sin(an); vec2 rp = wp + vec2(bO.x*cs - bO.y*sn, bO.x*sn + bO.y*cs);',
          '  vec4 hg = hm(wp); float dist = length(wp - uCenter.xz); int bi = int(hg.z+0.5); float g = hg.y, t = position.y;',
          '  float cull = step(g*3.0, fract(inst.y*7.31)) + step(uR*(0.55+0.45*fract(inst.x*3.7+inst.z)), dist);',
          '  vPale = 0.2; float gh = 1.0; vec3 base = uBase[0], tip = uTip[0], tip2 = uTip2[0], fl = uFlower[0];',
          '  for(int i=0;i<' + NB + ';i++){ if(i==bi){ gh=uGH[i]; vPale=uPale[i]; base=uBase[i]; tip=uTip[i]; tip2=uTip2[i]; fl=uFlower[i]; } }',
          '  float clump = 0.55 + 0.9*gn(wp*0.09) * (0.7+0.3*gn(wp*0.5));',
          '  float h0 = (0.42+inst.z*0.6)*g*(2.0-g)*gh*clump*0.8;',
          // thin lands: fewer, but proper knee-high tussocks instead of a stubble of tiny blades
          '  if(h0 < 0.3){ cull += step(h0*2.6, fract(inst.z*17.3+inst.w*3.1)); h0 = 0.3 + inst.z*0.2; }',
          '  float hgt = h0*bA.z;',
          // lean out of the tuft, wind (same gusts as the cards), the hunter parts them, big animals press them down
          '  float la = bA.x + an; vec2 bend = vec2(cos(la), sin(la))*bA.y;',
          '  float w = sin(uTime*1.6 + wp.x*0.13 + wp.y*0.09)*0.55 + sin(uTime*3.3 + wp.x*0.7 - wp.y*0.4)*0.22 + sin(uTime*0.7+wp.y*0.05)*0.3;',
          '  bend += uWindDir*(w*(0.22+uWind*0.45) + uWind*0.7) + vec2(sin(uTime*2.7 + bA.x*5.0 + wp.y), cos(uTime*2.3 + bA.w*7.0 + wp.x))*0.06*(0.4+uWind);',
          '  vec2 dp = rp - uPlayer.xz; float dl = length(dp); if(dl < 1.15 && dl > 0.001){ float k = 1.0 - dl/1.15; bend += dp/dl*k*2.4; hgt *= 1.0 - 0.3*k; }',
          '  vec2 dm = rp - uMonster.xz; float dml = length(dm); if(dml < 6.0 && dml > 0.001){ float k = 1.0 - dml/6.0; bend += dm/dml*k*1.6; hgt *= 1.0 - 0.4*k; }',
          '  float bl = length(bend); vec2 bd = bend/max(bl, 1e-4); float kk = min(bl, 1.45)*0.85, a = kk*t;',
          '  float up = hgt*t*cos(a), out_ = hgt*t*sin(a);',
          '  vec3 T = normalize(vec3(bd*(sin(a) + a*cos(a)), cos(a) - a*sin(a)).xzy);',
          '  vec2 sd = vec2(-bd.y, bd.x); vec3 S3 = vec3(sd.x, 0.0, sd.y);',
          '  vec3 world = vec3(rp.x, hg.x - 0.03, rp.y) + vec3(bd.x*out_, up, bd.y*out_);',
          // never paper-thin seen edge-on; blades widen a little with distance so far ones do not shimmer away
          '  vec3 toC = normalize(cameraPosition - world); float edge = abs(dot(normalize(toC.xz + 1e-4), sd)); vEdge = edge;',
          '  vec2 sw = normalize(mix(sd, normalize(vec2(-toC.z, toC.x) + 1e-4)*sign(dot(vec2(-toC.z, toC.x), sd) + 1e-4), edge*0.55));',
          '  float wide = (0.013 + 0.011*bA.w)*(1.0 + dist*0.05)*(1.0 - pow(t, 1.6)*0.92)*(0.75 + 0.5*clamp(h0, 0.0, 1.0));',
          '  world.xz += sw*position.x*wide;',
          '  vN = normalize(cross(T, S3) + S3*position.x*1.2);',
          '  if(g < 0.05 || cull > 0.5) world.y -= 100.0;',
          // colour: biome base -> tip, some blades dry and pale, roots darker in dense clumps
          '  float hb = fract(inst.x*91.7 + bA.z*13.1 + bA.x*3.3);',
          '  vec3 dryT = mix(vec3(0.7,0.58,0.32), vec3(0.84,0.72,0.46), hb);',
          '  vec3 tc = mix(mix(tip, tip2, inst.w), dryT, clamp(uDry*0.7 + step(hb, 0.12 + uDry*0.25)*0.55, 0.0, 1.0)) * (0.84 + 0.32*inst.y);',
          '  vec3 bc = mix(base, base*1.3 + vec3(0.05,0.03,0.0), uDry*0.6) * (0.8 + 0.4*gn(wp*0.3));',
          '  bc = mix(bc, tc*0.78, 0.6*(1.0 - smoothstep(0.15, 0.6, g)));',
          '  vCol = mix(bc, tc, smoothstep(0.0, 0.85, t)) * mix(0.42, 1.0, smoothstep(0.0, 0.6, t)) * mix(1.0, 0.82, smoothstep(0.9, 1.4, clump)*(1.0 - t));',
          '  float fh = step(0.955, inst.z)*step(bA.y, 0.13)*step(0.25, g)*smoothstep(0.72, 0.8, t);',   // the tallest blade of a few tufts carries a seed head / flower in the land's flower colour
          '  vCol = mix(vCol, fl*(0.8 + inst.w*0.5), fh); world.xz += sw*position.x*wide*fh*2.5;',
          '  vT = t; vec3 lw = vec3(0.3,0.59,0.11); vec3 lt = uLight/max(dot(uLight, lw), 1e-3), thc = tc/max(dot(tc, lw), 1e-3); vHue = mix(thc, thc*lt, 0.3); vLumT = dot(tc*uLight, lw)*0.6;',
          '  vWP = world; gl_Position = projectionMatrix*viewMatrix*vec4(world, 1.0); }'
        ].join('\n'),
        fragmentShader: [
          'uniform vec3 uLight, uSunDir, uSun; varying float vT; varying vec3 vWP; varying vec3 vCol; varying vec3 vN; varying float vPale; varying vec3 vHue; varying float vLumT; varying float vEdge;',
          DW.ATMO_GLSL,
          'void main(){',
          '  vec3 v = normalize(cameraPosition - vWP), n = normalize(vN); if(dot(n, v) < 0.0) n = -n;',
          '  vec3 L = normalize(uSunDir); float nl = dot(n, L);',
          '  float dif = 0.5 + 0.42*max(nl, 0.0) + 0.12*max(-nl, 0.0);',
          '  vec3 col = vCol*uLight*dif;',
          // sunlight through the blade (strong at golden hour behind the field) + a waxy sheen on the lit side
          '  float back = pow(max(dot(-v, L), 0.0), 3.0)*0.55 + max(-nl, 0.0)*0.25;',
          '  col += uSun*vCol*back*vT*0.7;',
          '  vec3 hv = normalize(L + v); col += uSun*pow(max(dot(n, hv), 0.0), 36.0)*0.12*vT*(1.0 - vEdge*0.5);',
          '  col = mix(col, max(dot(col, vec3(0.3,0.59,0.11)), vLumT)*vHue, vPale*0.55);',
          '  gl_FragColor = vec4(atmo(col, vWP), 1.0); }'
        ].join('\n')
      }));
      grassNear.frustumCulled = false; scene.add(grassNear);
    }
    // A/B grass switches: land.perfTest({tuft:0}) round-3 short tufts, {gpale:0} no desat/hue lock, {near:0} no near carpet, {gn:0.5} far card count x0.5
    (function () {
      var pt0 = land.perfTest, gNear = typeof grassNear !== 'undefined' ? grassNear : null;
      land.perfTest = function (o) {
        o = o || {}; var r = pt0(o);
        try {
          if (o.tuft != null) GDEF.DW_GTUFT = o.tuft ? 1 : 0;
          if (o.gpale != null) GDEF.DW_GPALE = o.gpale ? 1 : 0;
          grass.material.needsUpdate = true; if (gNear) gNear.material.needsUpdate = true;
          if (o.near != null && gNear) gNear.visible = !!o.near;
          if (o.gn != null) bl.instanceCount = Math.max(1, Math.round(GN * Math.min(1, o.gn)));
          r.tuft = GDEF.DW_GTUFT; r.gpale = GDEF.DW_GPALE; r.near = gNear ? gNear.visible : false; r.gn = bl.instanceCount / GN;
        } catch (e) { }
        return r;
      };
    })();
    // grass atlas follows the land: dry golden cards on the open dry lands, green elsewhere
    var gtWant = '';
    function grassSet(bi) {
      var id = DW.BIOMES[bi] && DW.BIOMES[bi].id, name = /steppe|saltglare|rustbloom|ossuary|emberfault/.test(id) ? 'grass_blades_dry_diff' : 'grass_blades_diff';
      if (name === gtWant) return; gtWant = name;
      CC0.get(name, function (t) { if (!t || gtWant !== name) return; grassU.uGT.value = t; grassU.uGTavg.value.copy(t.userData.avg); grassU.uGTOn.value = 1; });
    }

    /* --- particles: dust (normal blend) + glow (additive) */
    var dust = DW.dust = K.Particles(scene, tier === 'low' ? 700 : 2000, { normal: true });
    DW.fx = K.Particles(scene, tier === 'low' ? 900 : 2200);

    /* --- lightning */
    var boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.4, 8), fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    var boltGroup = new THREE.Group(); scene.add(boltGroup); boltGroup.visible = false;
    var boltLight = new THREE.PointLight(0xb0a8ff, 0, 90, 2); scene.add(boltLight);
    var strikes = [], nextStrike = 6;
    function makeBolt(x, z) {
      while (boltGroup.children.length) { var c = boltGroup.children.pop(); c.geometry.dispose(); }
      var y0 = DW.ground(x, z), p = new V3(x + (Math.random() - 0.5) * 30, y0 + 160, z + (Math.random() - 0.5) * 30), end = new V3(x, y0, z), segs = 14;
      function seg(a, b, r) { var d = new V3().subVectors(b, a), L = d.length(); var g = new THREE.CylinderGeometry(r, r, L, 4, 1, true); g.translate(0, L / 2, 0); var m = new THREE.Mesh(g, boltMat); m.position.copy(a); m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize()); boltGroup.add(m); }
      var prev = p.clone();
      for (var q = 1; q <= segs; q++) {
        var f = q / segs, nx = new V3().lerpVectors(p, end, f); if (q < segs) { nx.x += (Math.random() - 0.5) * 9 * (1 - f * 0.6); nx.z += (Math.random() - 0.5) * 9 * (1 - f * 0.6); }
        seg(prev, nx, 0.22); if (Math.random() < 0.3 && q < segs - 2) { var br = nx.clone().add(new V3((Math.random() - 0.5) * 22, -8 - Math.random() * 10, (Math.random() - 0.5) * 22)); seg(nx, br, 0.1); }
        prev = nx;
      }
      boltGroup.visible = true;
    }
    W.strike = function (x, z, delay) { strikes.push({ x: x, z: z, t: 0, warn: DW.warn(x, z, 4, delay || 1.2, 0xb8a0ff, 'ring'), delay: delay || 1.2, done: false }); };

    /* --- ambience */
    var wind = K.audio.loop({ type: 'bandpass', freq: 500, vol: 0.32, q: 0.6, lfo: 0.13 });
    var rain = K.audio.loop({ type: 'highpass', freq: 2400, vol: 0.18 });
    var birdT = 3, cricketT = 2;

    /* --- per frame */
    var fogC = new V3(), flash = 0, bw = new Float32Array(NB), bwS = new Float32Array(NB), bwT = 0, chunkT = 0, propT = 0, ventT = 0;
    bwS[0] = 1;
    var tint = { fog: new V3(), sun: new V3(), hor: new V3(), fogMul: 1 }, stormW = { dust: 0, rain: 0, snow: 0, ash: 0, glare: 0 };
    var tmpV = new V3(), tmpV2 = new V3();
    land.update = function (dt, t, focus, camera, monsterPos) {
      // weather phase
      W.t += dt; var ph = PHASES[W.idx];
      if (W.t >= ph.dur) { W.idx = (W.idx + 1) % PHASES.length; W.t = 0; if (W.onChange) W.onChange(PHASES[W.idx].id); }
      var target = LOOKS[PHASES[W.idx].id], kL = 1 - Math.exp(-dt / 6);
      Object.keys(target).forEach(function (key) { var tv = target[key]; if (tv.isVector3) cur[key].lerp(tv, kL); else cur[key] += (tv - cur[key]) * kL; });
      // where am I: biome blend at the camera, smoothed
      bwT -= dt; if (bwT <= 0) { bwT = 0.4; DW.biomeWeights(camera.position.x, camera.position.z, bw); }
      var kB = 1 - Math.exp(-dt / 2.5), dom = 0, domW = 0;
      tint.fog.set(0, 0, 0); tint.sun.set(0, 0, 0); tint.hor.set(0, 0, 0); tint.fogMul = 0; stormW.dust = stormW.rain = stormW.snow = stormW.ash = stormW.glare = 0;
      for (var b = 0; b < NB; b++) {
        bwS[b] += (bw[b] - bwS[b]) * kB; var wb = bwS[b]; if (wb > domW) { domW = wb; dom = b; } if (wb < 0.001) continue;
        var L = DW.BIOMES[b].look; tint.fog.x += L.fog[0] * wb; tint.fog.y += L.fog[1] * wb; tint.fog.z += L.fog[2] * wb; tint.sun.x += L.sun[0] * wb; tint.sun.y += L.sun[1] * wb; tint.sun.z += L.sun[2] * wb;
        tint.hor.x += L.hor[0] * wb; tint.hor.y += L.hor[1] * wb; tint.hor.z += L.hor[2] * wb; tint.fogMul += L.fogMul * wb; stormW[DW.BIOMES[b].storm] += wb;
      }
      W.biome = dom; W.storm = DW.BIOMES[dom].storm; W.stormW = stormW;
      if (dom !== texWant && domW > 0.5) { texSet(dom); grassSet(dom); }
      if (texBi >= 0 && terrU.uTexAmt.value < 1) terrU.uTexAmt.value = Math.min(1, terrU.uTexAmt.value + dt * 0.7);
      // time of day: sun arc, moon opposite
      T.h = (T.h + dt * T.rate) % 24;
      var ang = (T.h - 6) / 12 * Math.PI, elev = Math.sin(ang);
      T.sunDir.set(Math.cos(ang) * 0.82, elev, -0.42).normalize();
      T.moonDir.set(-Math.cos(ang) * 0.7, -elev * 0.9 + 0.1, 0.5).normalize();
      var day = ss(-0.12, 0.22, elev), night = 1 - ss(-0.2, 0.05, elev), twi = (1 - ss(0.0, 0.32, Math.abs(elev + 0.03))) * ss(-0.25, -0.05, elev + 0.1);
      T.day = day; T.night = night;
      var dusty = cur.dust;
      // lights: sun by day, moon by night (switch while both are dark)
      var sunPart = cur.sunI * ss(-0.03, 0.14, elev), moonPart = (0.42 - dusty * 0.2 + (bwS[1] || 0) * 0.16) * ss(-0.0, -0.16, elev);
      var lightDir = elev > -0.015 ? T.sunDir : T.moonDir;
      var warm = 1 - ss(0.05, 0.45, elev);
      // a touch of gold all day (late-afternoon feel), deep amber towards the horizon
      sun.color.setRGB(cur.sun.x * tint.sun.x, cur.sun.y * tint.sun.y * (0.96 - warm * 0.28), cur.sun.z * tint.sun.z * (0.87 - warm * 0.5));
      if (elev <= -0.015) sun.color.setRGB(0.55, 0.65, 1.0);
      sun.intensity = sunPart + moonPart;
      // Glasswood after dark: brighter teal moon-ambient and crystals that glow harder, so the forest is not black (round 4)
      var gwN = (bwS[1] || 0) * night;
      DW.glowN.value = 1 + night * 0.35 + gwN * 1.3;
      var hemiN = 0.16 + (1 - dusty) * 0.06 + gwN * 0.22;
      hemi.color.setRGB(cur.hemiS.x * day + (0.22 - gwN * 0.04) * (1 - day), cur.hemiS.y * day + (0.28 + gwN * 0.12) * (1 - day), cur.hemiS.z * day + (0.48 + gwN * 0.08) * (1 - day));
      hemi.groundColor.setRGB(cur.hemiG.x * day + 0.06 * (1 - day), cur.hemiG.y * day + 0.06 * (1 - day), cur.hemiG.z * day + 0.09 * (1 - day));
      hemi.intensity = cur.hemiI * day + hemiN * (1 - day) + flash * 3;
      sun.position.copy(focus).addScaledVector(lightDir, 260); sun.target.position.copy(focus);
      if (sun.castShadow) { var snap = 150 / sun.shadow.mapSize.x; sun.target.position.x = Math.round(focus.x / snap) * snap; sun.target.position.z = Math.round(focus.z / snap) * snap; sun.position.copy(sun.target.position).addScaledVector(lightDir, 260); }
      // sky colours: day colours tinted by biome, night blues, warm twilight band
      var topC = tmpV.copy(cur.top).multiply(tint.hor).multiplyScalar(day).add(tmpV2.set(0.012, 0.02, 0.05).multiplyScalar(1 - day));
      var horC = fogC.copy(cur.hor).multiply(tint.hor).multiplyScalar(day).add(tmpV2.set(0.05, 0.065, 0.11).multiplyScalar(1 - day));
      horC.x += twi * 0.55 * (1 - dusty * 0.5); horC.y += twi * 0.22 * (1 - dusty * 0.5); horC.z += twi * 0.08;
      skyU.uSunDir.value.copy(T.sunDir); skyU.uMoonDir.value.copy(T.moonDir); skyU.uTop.value.copy(topC); skyU.uHor.value.copy(horC);
      skyU.uSun.value.set(cur.sun.x, cur.sun.y * (1 - warm * 0.3), cur.sun.z * (1 - warm * 0.5)).multiplyScalar(cur.sunI / 2.5 * ss(-0.08, 0.05, elev));
      skyU.uDust.value = cur.dust; skyU.uCloud.value = cur.cloud; skyU.uTime.value = t; skyU.uFlash.value = flash * 0.6; skyU.uNight.value = night * (1 - cur.cloud * 0.6);
      sky.position.copy(camera.position);
      // atmosphere: height fog tinted per biome; sun glow in the fog
      atmoU.uAtmoFogCol.value.copy(horC).multiplyScalar(0.92).multiply(tint.fog);
      atmoU.uAtmoFogCol.value.lerp(tmpV2.copy(topC).multiplyScalar(1.2), 0.14 * day * (1 - dusty));   // aerial perspective: distance fades to pale blue-ochre, not flat beige
      atmoU.uAtmoD.value = cur.fogD * tint.fogMul * (1 + night * 0.25);
      atmoU.uAtmoH.value = 0.011 - cur.dust * 0.006;
      atmoU.uAtmoSun.value.copy(elev > -0.05 ? T.sunDir : T.moonDir);
      atmoU.uAtmoSunCol.value.set(cur.sun.x, cur.sun.y * (1 - warm * 0.35), cur.sun.z * (1 - warm * 0.6)).multiplyScalar(0.45 * (1 - dusty * 0.5) * day + 0.05 * night);
      scene.fog.color.setRGB(horC.x, horC.y, horC.z);
      ringU.uHor.value.copy(atmoU.uAtmoFogCol.value); ringU.uLight.value.set(sun.color.r * sun.intensity * 0.35 + hemi.color.r * hemi.intensity * 0.7, sun.color.g * sun.intensity * 0.35 + hemi.color.g * hemi.intensity * 0.7, sun.color.b * sun.intensity * 0.35 + hemi.color.b * hemi.intensity * 0.7); ringU.uHaze.value = 0.45 + cur.dust * 0.5;
      terrU.uDry.value = cur.dry; terrU.uTime.value = t; terrU.uNight.value = night;
      waterU.uTime.value = t; waterU.uSky.value.copy(topC); waterU.uHor.value.copy(horC); waterU.uSunDir.value.copy(T.sunDir); waterU.uSun.value.copy(skyU.uSun.value); waterU.uDust.value = cur.dust; waterU.uNight.value = night;
      bl.instanceCount = Math.max(1200, Math.min(GN, Math.round(GN * PF.grass)));   // the governor thins grass on slow GPUs
      if (blN) blN.instanceCount = PF.grass < 0.5 ? 0 : Math.min(GNN, Math.round(GNN * PF.grass));
      terrU.uGC.value.set(focus.x, 0, focus.z, GS * 0.46);
      grassU.uCenter.value.copy(focus); grassU.uPlayer.value.copy(focus); grassU.uTime.value = t; grassU.uWind.value = cur.wind; grassU.uDry.value = cur.dry; grassU.uNight.value = night;
      terrU.uSunC.value.set(sun.color.r * sun.intensity, sun.color.g * sun.intensity, sun.color.b * sun.intensity); terrU.uSunD.value.copy(lightDir);
      grassU.uLight.value.set(sun.color.r * sun.intensity * 0.42 + hemi.color.r * hemi.intensity * 0.6, sun.color.g * sun.intensity * 0.42 + hemi.color.g * hemi.intensity * 0.6, sun.color.b * sun.intensity * 0.42 + hemi.color.b * hemi.intensity * 0.6).addScalar(flash * 2);
      grassU.uSunDir.value.copy(T.sunDir); grassU.uSun.value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(day);
      if (monsterPos) grassU.uMonster.value.copy(monsterPos);
      DW.camps.forEach(function (cp) { cp.fireLight.intensity = (2.6 + Math.sin(t * 13 + cp.x) * 0.4 + Math.sin(t * 7.3) * 0.3) * (1 + night * 0.8); });
      // streaming
      chunkT -= dt; if (chunkT <= 0) { chunkT = 0.2; updateChunks(camera.position, 2); }
      propT -= dt; if (propT <= 0) { propT = 0.35; updateProps(camera.position); }
      if (land.forest) land.forest.update(dt, camera);
      // storms: what falls out of the sky depends on the biome you're in
      var wd = grassU.uWindDir.value, inten = cur.dust, n0 = (land.tier === 'low' ? 0.45 : 1) * dt * 10;
      var nDust = inten * (stormW.dust + stormW.glare * 0.6) * 70 * n0;
      for (var q = 0; q < nDust; q++) {
        var dx = (Math.random() - 0.5) * 60, dz = (Math.random() - 0.5) * 60, bx = focus.x + dx - wd.x * 20, bz = focus.z + dz - wd.y * 20;
        var c = stormW.glare > stormW.dust ? (Math.random() < 0.5 ? 0xeae4dc : 0xd8ccc0) : Math.random() < 0.5 ? 0xb88a60 : 0x8a6048;
        dust.spawn(bx, DW.ground(bx, bz) + Math.random() * 9, bz, wd.x * (16 + Math.random() * 10), (Math.random() - 0.3) * 2, wd.y * (16 + Math.random() * 10), c, 2.2, 0.3 + Math.random() * 0.6, 0, 0.1); // was 0.9-2.5 m: read as big blurry orbs (integration)
      }
      // fx.js draws its own rain streaks and snow flakes: the land only fills in when that system is absent (no double weather)
      var fxW = !!(DW.FX && DW.FX.on && DW.FX.ready);
      var nRain = fxW ? 0 : inten * stormW.rain * 110 * n0;
      for (q = 0; q < nRain; q++) { var rx = camera.position.x + (Math.random() - 0.5) * 40, rz = camera.position.z + (Math.random() - 0.5) * 40; dust.spawn(rx, camera.position.y + 8 + Math.random() * 10, rz, wd.x * 3, -26, wd.y * 3, 0xb8c8d8, 0.7, 0.05, 0, 0); }
      var nSnow = fxW ? 0 : (inten * 60 + 6) * stormW.snow * n0;
      for (q = 0; q < nSnow; q++) { var sx = camera.position.x + (Math.random() - 0.5) * 50, sz = camera.position.z + (Math.random() - 0.5) * 50; dust.spawn(sx, camera.position.y + Math.random() * 16 - 2, sz, wd.x * (2 + inten * 14), -1.5 - Math.random(), wd.y * (2 + inten * 14), 0xf4f8ff, 4, 0.08 + Math.random() * 0.08, 0, 0); }
      var nAsh = (inten * 50 + 5) * stormW.ash * n0;
      for (q = 0; q < nAsh; q++) { var ax = camera.position.x + (Math.random() - 0.5) * 50, az = camera.position.z + (Math.random() - 0.5) * 50; if (Math.random() < 0.8) dust.spawn(ax, camera.position.y + Math.random() * 14, az, wd.x * (1 + inten * 8), -0.8, wd.y * (1 + inten * 8), Math.random() < 0.5 ? 0x4a4440 : 0x6a6460, 4, 0.1 + Math.random() * 0.1, 0, 0); else DW.fx.spawn(ax, DW.ground(ax, az) + Math.random() * 3, az, (Math.random() - 0.5), 1.5 + Math.random() * 2, (Math.random() - 0.5), 0xff7a2a, 2.5, 0.08, -0.2, 0.2); }
      ctx.stage.grade.uniforms.uDrops.value = K.damp(ctx.stage.grade.uniforms.uDrops.value, inten * stormW.rain * 0.9, 1.5, dt);
      // ambient life: pollen, glass motes, fireflies, salt glints, rising embers
      if (cur.dust < 0.3) {
        var aB = DW.BIOMES[dom].id, rate = dt * (night > 0.5 ? 26 : 14);
        if (Math.random() < rate) {
          var mx = focus.x + (Math.random() - 0.5) * 44, mz = focus.z + (Math.random() - 0.5) * 44, my = DW.ground(mx, mz) + 0.4 + Math.random() * 3;
          if (Math.abs(mx - camera.position.x) + Math.abs(mz - camera.position.z) < 6) { mx += 12; my = DW.ground(mx, mz) + 0.4 + Math.random() * 3; } // no glow orbs in the lens (integration)
          if ((aB === 'mirelight' || aB === 'glasswood' || aB === 'steppe' || aB === 'driftstone') && night > 0.4) DW.fx.spawn(mx, my, mz, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.8, aB === 'glasswood' ? 0x7af0ff : 0xd8ff6a, 3 + Math.random() * 2, 0.11, 0, 0.05);
          else if (aB === 'glasswood') DW.fx.spawn(mx, my + 2, mz, (Math.random() - 0.5) * 0.3, -0.1, (Math.random() - 0.5) * 0.3, 0x9af8ff, 5, 0.07, 0, 0.1);
          else if (aB === 'saltglare') DW.fx.spawn(mx, DW.ground(mx, mz) + 0.1, mz, 0, 0.05, 0, 0xffffff, 0.6, 0.06, 0, 0);
          else if (aB === 'emberfault') DW.fx.spawn(mx, DW.ground(mx, mz) + 0.2, mz, (Math.random() - 0.5) * 0.4, 1.2 + Math.random(), (Math.random() - 0.5) * 0.4, 0xff8a3a, 3, 0.07, -0.1, 0.1);
          else if (aB !== 'rimefang') DW.fx.spawn(mx, my, mz, (Math.random() - 0.5) * 0.4, 0.15, (Math.random() - 0.5) * 0.4, 0xfff0a0, 4, 0.06, 0, 0.1);
        }
      }
      // volcanic vents breathe smoke near you
      ventT -= dt; if (ventT <= 0) { ventT = 0.08; DW.vents.forEach(function (v) { if (Math.abs(v.x - focus.x) + Math.abs(v.z - focus.z) < 260) dust.spawn(v.x + (Math.random() - 0.5) * 2, v.y, v.z + (Math.random() - 0.5) * 2, wd.x * 2 + (Math.random() - 0.5), 4 + Math.random() * 2, wd.y * 2, Math.random() < 0.5 ? 0x3a3432 : 0x5a5250, 4, 2 + Math.random() * 2, -0.3, 0.2); }); }
      dust.update(dt, stage.height * 0.9); DW.fx.update(dt, stage.height * 0.9);
      // lightning in TEMPEST (dust, rain and ash storms; snow and glare storms are quiet)
      var boltOK = stormW.dust + stormW.rain + stormW.ash > 0.5;
      if (W.tempest && boltOK) {
        nextStrike -= dt;
        if (nextStrike <= 0) {
          nextStrike = 3.5 + Math.random() * 5;
          var near = Math.random() < 0.55, ang2 = Math.random() * 6.283, dd = near ? 3 + Math.random() * 14 : 20 + Math.random() * 60;
          W.strike(focus.x + Math.cos(ang2) * dd, focus.z + Math.sin(ang2) * dd, 1.2);
        }
      }
      for (q = strikes.length - 1; q >= 0; q--) {
        var s2 = strikes[q]; s2.t += dt;
        if (!s2.done && s2.t >= s2.delay) {
          s2.done = true; DW.unwarn(s2.warn); makeBolt(s2.x, s2.z); flash = 1; ctx.stage.grade.uniforms.uFlash.value = 0.55;
          boltLight.position.set(s2.x, DW.ground(s2.x, s2.z) + 8, s2.z); boltLight.intensity = 60;
          var dcam = Math.hypot(s2.x - focus.x, s2.z - focus.z);
          K.audio.noise(0.25, { vol: 0.5, type: 'highpass', freq: 3000, verb: false });
          K.audio.noise(2.6, { vol: 0.45 * Math.max(0.3, 1 - dcam / 120), freq: 700, slide: 40, delay: Math.min(0.6, dcam / 340) });
          K.audio.tone(48, 1.6, { vol: 0.3, slide: 30, delay: Math.min(0.6, dcam / 340) });
          var gy = DW.ground(s2.x, s2.z);
          for (var b2 = 0; b2 < 40; b2++) DW.fx.spawn(s2.x, gy + 0.3, s2.z, (Math.random() - 0.5) * 16, Math.random() * 9, (Math.random() - 0.5) * 16, Math.random() < 0.5 ? 0xd8c8ff : 0x8a7aff, 0.6, 0.25, 12, 1);
          ctx.shake = Math.max(ctx.shake, Math.max(0, 0.8 - dcam / 40));
          if (W.onStrike) W.onStrike(s2.x, s2.z, 4);
        }
        if (s2.done && s2.t > s2.delay + 0.22) { strikes.splice(q, 1); boltGroup.visible = false; }
      }
      flash = Math.max(0, flash - dt * 4); boltLight.intensity = Math.max(0, boltLight.intensity - dt * 300);
      var gu = ctx.stage.grade.uniforms; gu.uFlash.value = Math.max(0, gu.uFlash.value - dt * 3);
      gu.uExposure.value = cur.exp * (land.expMul || 1) * (1 + night * 0.35) * (1 + stormW.glare * 0.08 * day);
      warns.forEach(function (w) { if (!w.on) return; var u = w.mesh.material.uniforms; u.uT.value = t; u.uP.value = Math.min(1, w.t / w.dur); });
      for (q = 0; q < DW.herbs.length; q++) { var hd = DW.herbs[q]; if (!hd.on) { hd.back -= dt; if (hd.back <= 0) { hd.on = true; herbMatrix(hd); } } }
      // sound beds
      wind.set(0.25 + cur.wind * 0.9 + stormW.snow * 0.2, 380 + cur.wind * 700); rain.set(cur.dust * (0.7 * (stormW.dust + stormW.ash) + 1.0 * stormW.rain), stormW.rain > 0.5 ? 1600 : 2200);
      birdT -= dt; if (birdT < 0 && cur.dust < 0.3 && day > 0.5) { birdT = 2 + Math.random() * 6; var f0 = 2200 + Math.random() * 1600; for (var bn = 0; bn < 2 + (Math.random() * 3 | 0); bn++) K.audio.tone(f0 * (0.9 + Math.random() * 0.25), 0.09, { type: 'sine', vol: 0.025, delay: bn * 0.12, slide: f0 * 1.3, pan: Math.random() * 2 - 1 }); }
      cricketT -= dt; if (cricketT < 0 && night > 0.5 && cur.dust < 0.4) { cricketT = 0.6 + Math.random() * 1.5; var f1 = 4200 + Math.random() * 800; for (var cn = 0; cn < 3; cn++) K.audio.tone(f1, 0.03, { type: 'square', vol: 0.006, delay: cn * 0.05, pan: Math.random() * 2 - 1 }); }
    };
    DW.tickWarns = function (dt) { warns.forEach(function (w) { if (w.on) { w.t += dt; if (w.auto && w.t > w.dur + 0.15) DW.unwarn(w); } }); };
    return land;
  };
})();
