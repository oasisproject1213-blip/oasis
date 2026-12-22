/* =====================================================================================
   AETHERREACH · sky: shared helpers (geometry builder, materials), the sky + light (via
   OASIS.Kit.Look), the sea of cloud, drifting cumulus, day/night, weather, wind, thermals,
   wind rivers and lodestone fields.
   Loads first. Everything hangs off window.AR.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, U = OASIS.util;
  var V3 = THREE.Vector3;
  var AR = window.AR = {};
  AR.U = { uTime: { value: 0 }, uWind: { value: new THREE.Vector2(3, 1) }, uNight: { value: 0 }, uSun: { value: new V3(0.4, 0.8, 0.3) } };
  AR.env = { tod: 0.36, day: 960, weather: 'CLEAR', storm: 0, gale: 0, wind: new V3(3, 0, 1), windDir: 0.3, nextWx: 150, wxIdx: 0, forced: null, flash: 0 };

  /* ---------------------------------------------------------------- tiny helpers */
  AR.col = function (h) { return new THREE.Color(h); };
  AR.mix = function (a, b, t) { return new THREE.Color().copy(a).lerp(b, U.clamp(t, 0, 1)); };
  AR.T = function (g, x, y, z, rx, ry, rz, sx, sy, sz) { return K.xf(g, x, y, z, rx, ry, rz, sx, sy, sz); };
  AR.fbm = K.fbm2; AR.n2 = K.noise2;
  AR.n3 = function (x, y, z) { return (K.noise2(x + z * 0.71, y - z * 0.37) + K.noise2(y * 1.13 - x * 0.3, z + x * 0.5)) * 0.5; };

  /* weld a non-indexed geometry so displacement + normals are smooth */
  AR.weld = function (g) {
    if (g.index) g = g.toNonIndexed();
    var p = g.attributes.position.array, map = {}, verts = [], idx = [], uv = g.attributes.uv ? g.attributes.uv.array : null, uvs = [];
    for (var i = 0; i < p.length / 3; i++) {
      var k = Math.round(p[i * 3] * 1e4) + '_' + Math.round(p[i * 3 + 1] * 1e4) + '_' + Math.round(p[i * 3 + 2] * 1e4);
      var j = map[k]; if (j == null) { j = map[k] = verts.length / 3; verts.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); if (uv) uvs.push(uv[i * 2], uv[i * 2 + 1]); }
      idx.push(j);
    }
    var o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); if (uv) o.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    o.setIndex(idx); return o;
  };
  /* displace each vertex along its direction from centre (blobs, rocks, canopies) */
  AR.blob = function (detail, amp, freq, seed, flatten) {
    var g = AR.weld(new THREE.IcosahedronGeometry(1, detail)), p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      var n = AR.n3(x * freq + seed, y * freq + seed * 0.7, z * freq - seed) - 0.5, n2 = AR.n3(x * freq * 2.7 - seed, y * freq * 2.7, z * freq * 2.7 + seed) - 0.5;
      var s = 1 + n * amp + n2 * amp * 0.4;
      p.setXYZ(i, x * s, y * s * (flatten || 1), z * s);
    }
    g.computeVertexNormals(); return g;
  };
  /* tapered tube along points: r(t) radius function */
  AR.tube = function (pts, rf, radial, smooth) {
    var curve = new THREE.CatmullRomCurve3(pts), segs = Math.max(2, smooth || pts.length * 3);
    var g = new THREE.TubeGeometry(curve, segs, 1, radial || 6, false), p = g.attributes.position;
    var c = new V3();
    for (var i = 0; i <= segs; i++) {
      var t = i / segs; curve.getPointAt(t, c); var r = rf(t);
      for (var j = 0; j <= (radial || 6); j++) {
        var k = i * ((radial || 6) + 1) + j;
        var x = p.getX(k) - c.x, y = p.getY(k) - c.y, z = p.getZ(k) - c.z;
        p.setXYZ(k, c.x + x * r, c.y + y * r, c.z + z * r);
      }
    }
    g.computeVertexNormals(); return g;
  };
  /* lathe from [[r,y],...] */
  AR.lathe = function (prof, seg, phi0, phiLen) { return new THREE.LatheGeometry(prof.map(function (q) { return new THREE.Vector2(q[0], q[1]); }), seg || 16, phi0 || 0, phiLen || Math.PI * 2); };

  /* Builder: merge many parts into one geometry with colour, glow and sway per vertex */
  AR.Builder = function () { this.P = []; this.N = []; this.C = []; this.G = []; this.S = []; };
  var tc = new THREE.Color();
  AR.Builder.prototype.add = function (geo, color, o) {
    o = o || {};
    // read indexed geometry through its index instead of expanding a copy first (same vertices, less work at load)
    var g = geo;
    if (!g.attributes.normal || g.attributes.position.isInterleavedBufferAttribute) { if (g.index) g = g.toNonIndexed(); if (!g.attributes.normal) g.computeVertexNormals(); }
    var ix = g.index ? g.index.array : null, p0 = g.attributes.position.array, n0 = g.attributes.normal.array, gc0 = g.attributes.color ? g.attributes.color.array : null, cnt = ix ? ix.length : p0.length / 3;
    var p = p0, n = n0, gc = gc0;
    if (ix) {   // gather once into flat arrays so the loop below stays exactly as it was
      p = new Float32Array(cnt * 3); n = new Float32Array(cnt * 3); gc = gc0 ? new Float32Array(cnt * 3) : null;
      for (var v = 0; v < cnt; v++) { var a3 = ix[v] * 3, v3 = v * 3; p[v3] = p0[a3]; p[v3 + 1] = p0[a3 + 1]; p[v3 + 2] = p0[a3 + 2]; n[v3] = n0[a3]; n[v3 + 1] = n0[a3 + 1]; n[v3 + 2] = n0[a3 + 2]; if (gc) { gc[v3] = gc0[a3]; gc[v3 + 1] = gc0[a3 + 1]; gc[v3 + 2] = gc0[a3 + 2]; } }
    }
    if (typeof color !== 'function' && color != null) tc.set(color);
    var jit = o.jit || 0, y0 = o.y0 == null ? -1e9 : o.y0, sh = o.h || 1, sw = o.sway || 0, gl = o.glow || 0, shade = o.shade || 0, ymin = 1e9, ymax = -1e9;
    if (shade) for (var q = 0; q < cnt; q++) { ymin = Math.min(ymin, p[q * 3 + 1]); ymax = Math.max(ymax, p[q * 3 + 1]); }
    for (var i = 0; i < cnt; i++) {
      var x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
      this.P.push(x, y, z); this.N.push(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]);
      var r, gg, b;
      if (typeof color === 'function') { var cc = color(x, y, z, n[i * 3], n[i * 3 + 1], n[i * 3 + 2]); r = cc.r; gg = cc.g; b = cc.b; }
      else if (color == null && gc) { r = gc[i * 3]; gg = gc[i * 3 + 1]; b = gc[i * 3 + 2]; }
      else { r = tc.r; gg = tc.g; b = tc.b; }
      if (jit) { var h = K.hash2(Math.floor(x * 3.1), Math.floor(z * 3.1 + y * 2.3)) - 0.5; r *= 1 + h * jit; gg *= 1 + h * jit; b *= 1 + h * jit; }
      if (shade) { var k = (y - ymin) / Math.max(0.01, ymax - ymin); var s = 1 - shade + shade * k; r *= s; gg *= s; b *= s; }
      this.C.push(r, gg, b); this.G.push(gl);
      this.S.push(sw ? sw * U.clamp((y - y0) / sh, 0, 1) : 0);
    }
    return this;
  };
  /* colours are authored as sRGB hex; lighting wants linear albedo */
  AR.lin = function (a) { for (var i = 0; i < a.length; i++) { var c = a[i]; a[i] = c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4); } return a; };
  AR.Builder.prototype.geometry = function () {
    AR.lin(this.C);
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('glow', new THREE.Float32BufferAttribute(this.G, 1)); g.setAttribute('sway', new THREE.Float32BufferAttribute(this.S, 1));
    g.computeBoundingSphere(); return g;
  };
  AR.Builder.prototype.mesh = function (mat) { var m = new THREE.Mesh(this.geometry(), mat || AR.mats.std); return m; };
  AR.Builder.prototype.empty = function () { return this.P.length === 0; };

  /* the shared lit material: vertex colour, world-space detail noise, glow (stronger at night), wind sway */
  var GLSL_NOISE = [
    'float arH(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }',
    'float arN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);',
    ' return mix(mix(mix(arH(i),arH(i+vec3(1,0,0)),f.x),mix(arH(i+vec3(0,1,0)),arH(i+vec3(1,1,0)),f.x),f.y),mix(mix(arH(i+vec3(0,0,1)),arH(i+vec3(1,0,1)),f.x),mix(arH(i+vec3(0,1,1)),arH(i+vec3(1,1,1)),f.x),f.y),f.z); }'
  ].join('\n');
  AR.GLSL_NOISE = GLSL_NOISE;
  AR.material = function (o) {
    o = o || {};
    var m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough == null ? 0.85 : o.rough, metalness: o.metal || 0, side: o.side || THREE.FrontSide, transparent: !!o.transparent, opacity: o.opacity == null ? 1 : o.opacity, envMapIntensity: o.env == null ? 1 : o.env });
    var detail = o.detail == null ? 0.35 : o.detail, scale = o.scale || 0.6, glow = o.glow == null ? 2.2 : o.glow, inst = !!o.instanced;
    // surface relief: a world-space noise height turned into a screen-space bump (fades out with distance)
    var bump = o.bump || 0, bfreq = o.bfreq || 1.6, bstretch = o.bstretch || [1, 1, 1];
    if (bump) m.extensions = { derivatives: true };
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uTime = AR.U.uTime; sh.uniforms.uWind = AR.U.uWind; sh.uniforms.uNight = AR.U.uNight;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec2 uWind; attribute float glow; attribute float sway; varying float vGlow; varying vec3 vWP;')
        .replace('#include <begin_vertex>', [
          '#include <begin_vertex>',
          'vGlow = glow;',
          'vec4 arW = modelMatrix * ' + (inst ? 'instanceMatrix * ' : '') + 'vec4(transformed, 1.0);',
          'if (sway > 0.0) { float wl = length(uWind); vec2 wd = uWind / max(wl, 0.001);',
          '  float s = sin(uTime*1.6 + arW.x*0.23 + arW.z*0.19)*0.6 + sin(uTime*3.7 + arW.x*0.71 - arW.z*0.4)*0.25 + 0.35;',
          '  vec2 off = wd * s * sway * (0.25 + wl*0.05); transformed.xz += off; transformed.y -= dot(off,off)*0.3; arW.xz += off; }',
          'vWP = arW.xyz;'
        ].join('\n'));
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight; varying float vGlow; varying vec3 vWP;\n' + GLSL_NOISE)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + (detail > 0 ? 'float arD = arN(vWP*' + scale.toFixed(3) + ')*0.65 + arN(vWP*' + (scale * 4.1).toFixed(3) + ')*0.35; diffuseColor.rgb *= ' + (1 - detail * 0.55).toFixed(3) + ' + ' + detail.toFixed(3) + '*arD*1.1;' : ''))
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * ' + glow.toFixed(2) + ' * (0.35 + 0.65*uNight + step(1.5, vGlow));');
      if (bump) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', [
        '#include <normal_fragment_maps>',
        '{ vec3 bq = vWP * vec3(' + bstretch.map(function (v) { return (v * bfreq).toFixed(3); }).join(',') + ');',
        '  float bh = arN(bq)*0.55 + arN(bq*2.7+7.1)*0.3 + arN(bq*6.3-3.7)*0.15;',
        '  float bfade = smoothstep(90.0, 8.0, length(vViewPosition)) * ' + bump.toFixed(3) + ';',
        '  vec3 bp = -vViewPosition; vec3 dpx = dFdx(bp), dpy = dFdy(bp); float dhx = dFdx(bh)*bfade, dhy = dFdy(bh)*bfade;',
        '  vec3 arR1 = cross(dpy, normal), arR2 = cross(normal, dpx); float bdet = dot(dpx, arR1);',
        '  if (abs(bdet) > 1e-8) normal = normalize(abs(bdet)*normal - sign(bdet)*(dhx*arR1 + dhy*arR2)); }'
      ].join('\n'));
    };
    m.customProgramCacheKey = function () { return 'ar' + detail + '_' + scale + '_' + glow + '_' + inst + '_' + bump + '_' + bfreq + '_' + bstretch.join(','); };
    return m;
  };

  AR.mats = {};
  AR.makeMats = function () {
    AR.mats.std = AR.material({});
    AR.mats.ground = AR.material({ rough: 0.95, detail: 0.5, scale: 0.18, bump: 0.9, bfreq: 0.9, bstretch: [1, 2.6, 1] });
    AR.mats.stone = AR.material({ rough: 0.8, detail: 0.45, scale: 0.9, bump: 0.6, bfreq: 2.2 });
    AR.mats.wood = AR.material({ rough: 0.75, detail: 0.4, scale: 2.2, bump: 0.35, bfreq: 3, bstretch: [1, 0.15, 1] });
    AR.mats.metal = AR.material({ rough: 0.32, metal: 0.85, detail: 0.15, scale: 1.5 });
    AR.mats.leaf = AR.material({ rough: 0.9, detail: 0.5, scale: 1.3 });
    AR.mats.cloth = AR.material({ rough: 0.9, detail: 0.2, scale: 3, side: THREE.DoubleSide });
    AR.mats.glass = AR.material({ rough: 0.08, metal: 0.1, detail: 0, glow: 3.2 });
  };

  /* ---------------------------------------------------------------- sky, sun, fog via Look */
  AR.look = null;
  AR.buildSky = function (c) {
    AR.makeMats();
    var scene = c.scene;
    if (K.Look) {
      try {
        AR.look = K.Look(c.stage, {
          sky: { turbidity: 2.2, clouds: 0.3, zenith: 0x2a68d0, horizon: 0xc9def2, glow: 0xffae70, night: 0x050914 },
          sun: { dir: [0.4, 0.7, 0.3], intensity: 3.1, color: 0xfff0da, range: 120, ambient: 0.55 },
          ao: true, godrays: true, godrayStrength: 0.3, aoRadius: 1.6, aoStrength: 0.7,
          fog: { color: 0xc4d6ea, density: 0.0011, height: 60, falloff: 0.0035 }
        });
      } catch (e) { console.warn('[aetherreach] Look unavailable', e); AR.look = null; }
    }
    if (!AR.look) {
      scene.background = new THREE.Color(0x8fb6e0);
      AR.fallbackSun = new THREE.DirectionalLight(0xfff0da, 2.6); scene.add(AR.fallbackSun);
      AR.fallbackHemi = new THREE.HemisphereLight(0xcfe2ff, 0x6a6058, 0.8); scene.add(AR.fallbackHemi);
    }
    // a cool fill so cliff undersides read even at noon (light bouncing up off the cloud sea)
    AR.bounce = new THREE.HemisphereLight(0x8aa4c8, 0xe8eef6, 0.35); AR.bounce.position.set(0, -1, 0); scene.add(AR.bounce);
    AR.moon = new THREE.DirectionalLight(0x9fb8ff, 0); scene.add(AR.moon); scene.add(AR.moon.target);
    buildCloudSea(scene);
    buildCumulus(scene);
    buildRain(scene);
    buildBolt(scene);
  };

  /* ---------------------------------------------------------------- the sea of cloud (three layers) */
  var seaLayers = [];
  function seaMat(layer) {
    return new THREE.ShaderMaterial({
      uniforms: { uTime: AR.U.uTime, uSun: AR.U.uSun, uNight: AR.U.uNight, uCam: { value: new V3() }, uStorm: { value: 0 }, uSunCol: { value: new THREE.Color(1, 0.95, 0.88) }, uSky: { value: new THREE.Color(0xc9def2) }, uLayer: { value: layer } },
      transparent: layer > 0, depthWrite: layer === 0, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: [
        'uniform float uTime, uNight, uStorm, uLayer; uniform vec3 uSun, uCam, uSunCol, uSky; varying vec3 vW;',
        'float h(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }',
        'float n(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),u.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x),u.y); }',
        'float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return s; }',
        'void main(){',
        '  vec2 p = vW.xz*0.0016 + vec2(uTime*0.0025, uTime*0.0011) + uLayer*3.7;',
        '  float d = fbm(p), d2 = fbm(p*3.1 + d*1.3 - uTime*0.004);',
        '  float dens = d*0.75 + d2*0.35;',
        '  vec2 sp = uSun.xz*0.03;',
        '  float ds = dens - 0.06;',
        '  if (uLayer < 0.5) ds = fbm(p + sp) * 0.75 + fbm((p+sp)*3.1 + d*1.3 - uTime*0.004) * 0.35;',
        '  float lit = clamp(0.55 + (dens - ds)*3.2, 0.15, 1.4);',
        '  float day = smoothstep(-0.15, 0.2, uSun.y);',
        '  vec3 base = mix(vec3(0.62,0.7,0.82), vec3(1.0), smoothstep(0.35, 0.8, dens));',
        '  vec3 col = base * mix(vec3(0.55,0.62,0.78), uSunCol*1.25, lit*day) ;',
        '  col = mix(col, vec3(0.05,0.07,0.13) + base*0.06, (1.0-day));',
        '  col = mix(col, col*vec3(0.45,0.48,0.55), uStorm);',
        '  float dist = length(vW.xz - uCam.xz);',
        '  float far = smoothstep(1500.0, 4200.0, dist);',
        '  col = mix(col, uSky, far*0.85);',
        '  float a = 1.0;',
        '  if (uLayer > 0.5) { a = smoothstep(0.52 + uLayer*0.04, 0.78, dens) * (1.0 - far) * 0.85; if (a < 0.01) discard; }',
        '  gl_FragColor = vec4(col, a);',
        '}'
      ].join('\n')
    });
  }
  function buildCloudSea(scene) {
    [0, 1, 2].forEach(function (L) {
      var m = new THREE.Mesh(new THREE.PlaneBufferGeometry(9000, 9000, 1, 1), seaMat(L));
      m.rotation.x = -Math.PI / 2; m.position.y = L * 22; m.frustumCulled = false; m.renderOrder = L ? 2 : -10;
      scene.add(m); seaLayers.push(m);
    });
  }

  /* ---------------------------------------------------------------- cumulus: instanced soft billboards, sorted far to near */
  var cum = null;
  function buildCumulus(scene, q) {
    var r = K.rng(77), clouds = [], N = Math.round(70 * U.clamp(q || 1, 0.6, 1.2)), puffs = [];
    for (var i = 0; i < N; i++) {
      var cx = (r() - 0.5) * 3600, cz = (r() - 0.5) * 3600, low = r() < 0.35, cy = low ? 60 + r() * 120 : 260 + r() * 640, sz = 40 + r() * 70;
      var n = 7 + Math.floor(r() * 7), cl = { x: cx, y: cy, z: cz, base: cy - sz * 0.18, sz: sz, puffs: [] };
      // a flat-bottomed cauliflower: wide puffs along the base, smaller ones stacked toward a crown
      for (var j = 0; j < n; j++) {
        var a = r() * 6.28, tier = j / n, d = r() * sz * (0.95 - tier * 0.55);
        cl.puffs.push({ ox: Math.cos(a) * d, oy: tier * sz * 0.5 + r() * sz * 0.1, oz: Math.sin(a) * d * 0.75, s: sz * (0.75 - tier * 0.3 + r() * 0.35), seed: r() * 100 });
      }
      clouds.push(cl); cl.puffs.forEach(function (p) { p.cl = cl; puffs.push(p); });
    }
    var M = puffs.length;
    var base = new THREE.PlaneBufferGeometry(1, 1);
    var g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.uv = base.attributes.uv;
    var off = new Float32Array(M * 4), ext = new Float32Array(M * 2);
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4)); g.setAttribute('aCl', new THREE.InstancedBufferAttribute(ext, 2)); g.instanceCount = M;
    var mat = new THREE.ShaderMaterial({
      uniforms: { uSun: AR.U.uSun, uNight: AR.U.uNight, uTime: AR.U.uTime, uStorm: { value: 0 }, uSunCol: { value: new THREE.Color(1, 0.95, 0.88) }, uHaze: { value: new THREE.Color(0xc9def2) } },
      transparent: true, depthWrite: false,
      vertexShader: [
        'attribute vec4 aOff; attribute vec2 aCl; varying vec2 vUv; varying float vSeed; varying vec3 vR, vU, vF; varying float vH, vDist, vS;',
        'void main(){ vUv = uv; vSeed = fract(aOff.w); float s = floor(aOff.w); vS = s;',
        '  vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);',
        '  vR = cr; vU = cu; vF = cross(cu, cr);',
        '  vec3 w = aOff.xyz + (cr*position.x + cu*position.y)*s;',
        '  vH = (w.y - aCl.x) / aCl.y; vDist = distance(w, cameraPosition);',
        '  gl_Position = projectionMatrix*viewMatrix*vec4(w,1.0); }'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uSun, uSunCol, uHaze; uniform float uNight, uTime, uStorm; varying vec2 vUv; varying float vSeed; varying vec3 vR, vU, vF; varying float vH, vDist, vS;',
        'float h(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }',
        'float n(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),u.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x),u.y); }',
        'void main(){ vec2 q = vUv*2.0-1.0; float r = length(q);',
        '  float nz = n(q*2.3 + vSeed*31.0 + uTime*0.01)*0.55 + n(q*5.1 - vSeed*17.0)*0.3 + n(q*11.0 + vSeed*7.0)*0.15;',
        '  float a = smoothstep(1.0, 0.3, r + (nz-0.5)*0.8);',
        '  a *= smoothstep(-0.04, 0.14, vH);',                                  // flat cloud bases
        '  a *= smoothstep(vS*0.12, vS*0.55, vDist);',                         // fade out as we fly into it
        '  if (a < 0.01) discard;',
        '  vec3 nrm = normalize(vR*q.x + vU*q.y - vF*sqrt(max(0.0, 1.0 - min(1.0, r*r))));',
        '  float day = smoothstep(-0.15, 0.2, uSun.y);',
        '  float l = clamp(dot(nrm, uSun)*0.5+0.5, 0.0, 1.0); l = l*l;',
        '  float base = smoothstep(0.0, 0.7, vH);',                            // self-shadowed undersides
        '  vec3 shadeC = mix(vec3(0.50,0.56,0.68), vec3(0.62,0.68,0.80), base);',
        '  vec3 shade = mix(shadeC, vec3(1.0,0.99,0.97), l * mix(0.55, 1.0, base)) * mix(0.88, 1.0, nz);',
        '  vec3 col = shade * mix(vec3(1.0), uSunCol*1.12, l*day);',
        '  float mu = max(dot(vF, uSun), 0.0);',                               // silver lining toward the sun
        '  col += uSunCol * pow(mu, 8.0) * smoothstep(0.35, 0.95, r) * (1.0 - a*0.6) * 0.9 * day;',
        '  col = mix(col, uHaze, smoothstep(700.0, 2600.0, vDist) * 0.55);',  // aerial perspective
        '  col = mix(col, vec3(0.05,0.07,0.12) + shade*0.05, 1.0-day);',
        '  col = mix(col, col*vec3(0.4,0.42,0.5), uStorm);',
        '  gl_FragColor = vec4(col, a*0.94); }'
      ].join('\n')
    });
    var mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 5; scene.add(mesh);
    cum = { clouds: clouds, puffs: puffs, off: off, ext: ext, attr: g.attributes.aOff, attr2: g.attributes.aCl, mat: mat, order: puffs.slice(), t: 0 };
  }
  function updateCumulus(dt, cam) {
    if (!cum) return;
    var w = AR.env.wind, half = 1900;
    cum.clouds.forEach(function (cl) {
      cl.x += w.x * dt * 0.6; cl.z += w.z * dt * 0.6;
      if (cl.x - cam.x > half) cl.x -= half * 2; if (cl.x - cam.x < -half) cl.x += half * 2;
      if (cl.z - cam.z > half) cl.z -= half * 2; if (cl.z - cam.z < -half) cl.z += half * 2;
    });
    cum.t -= dt;
    if (cum.t <= 0) { cum.t = 0.2; cum.order.forEach(function (p) { var dx = p.cl.x + p.ox - cam.x, dy = p.cl.y + p.oy - cam.y, dz = p.cl.z + p.oz - cam.z; p.d = dx * dx + dy * dy + dz * dz; }); cum.order.sort(function (a, b) { return b.d - a.d; }); }
    var o = cum.off, e = cum.ext;
    for (var i = 0; i < cum.order.length; i++) { var p = cum.order[i]; o[i * 4] = p.cl.x + p.ox; o[i * 4 + 1] = p.cl.y + p.oy; o[i * 4 + 2] = p.cl.z + p.oz; o[i * 4 + 3] = Math.floor(p.s) + (p.seed % 1); e[i * 2] = p.cl.base; e[i * 2 + 1] = p.cl.sz; }
    cum.attr.needsUpdate = true; cum.attr2.needsUpdate = true;
  }

  /* ---------------------------------------------------------------- rain + lightning */
  var rain = null;
  function buildRain(scene) {
    var N = 2200, pos = new Float32Array(N * 6), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var mat = new THREE.LineBasicMaterial({ color: 0xbcc8dc, transparent: true, opacity: 0, depthWrite: false });
    var l = new THREE.LineSegments(g, mat); l.frustumCulled = false; scene.add(l);
    var seeds = []; for (var i = 0; i < N; i++) seeds.push({ x: (Math.random() - 0.5) * 80, y: Math.random() * 60, z: (Math.random() - 0.5) * 80 });
    rain = { l: l, pos: pos, seeds: seeds, g: g, mat: mat };
  }
  function updateRain(dt, cam) {
    var s = AR.env.storm, on = s > 0.35;
    rain.l.visible = on; if (!on) return;
    rain.mat.opacity = (s - 0.35) * 0.9;
    var w = AR.env.wind, fall = 34;
    for (var i = 0; i < rain.seeds.length; i++) {
      var p = rain.seeds[i]; p.y -= fall * dt; p.x += w.x * dt * 0.5; p.z += w.z * dt * 0.5;
      if (p.y < -30) { p.y = 30 + Math.random() * 10; p.x = (Math.random() - 0.5) * 80; p.z = (Math.random() - 0.5) * 80; }
      var x = cam.x + p.x, y = cam.y + p.y, z = cam.z + p.z;
      rain.pos[i * 6] = x; rain.pos[i * 6 + 1] = y; rain.pos[i * 6 + 2] = z;
      rain.pos[i * 6 + 3] = x - w.x * 0.03; rain.pos[i * 6 + 4] = y + 1.2; rain.pos[i * 6 + 5] = z - w.z * 0.03;
    }
    rain.g.attributes.position.needsUpdate = true;
  }
  var bolt = null;
  function buildBolt(scene) {
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 6), 3));
    var m = new THREE.LineBasicMaterial({ color: 0xdfe8ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    var l = new THREE.LineSegments(g, m); l.frustumCulled = false; scene.add(l); bolt = { l: l, g: g, m: m, t: 0 };
  }
  function strike(cam) {
    var a = Math.random() * 6.28, d = 250 + Math.random() * 600, x = cam.x + Math.cos(a) * d, z = cam.z + Math.sin(a) * d, y = cam.y + 300, p = bolt.g.attributes.position.array, k = 0;
    var cx = x, cy = y, cz = z;
    for (var i = 0; i < 40; i++) { var nx = cx + (Math.random() - 0.5) * 30, ny = cy - 14 - Math.random() * 10, nz = cz + (Math.random() - 0.5) * 30; p[k++] = cx; p[k++] = cy; p[k++] = cz; p[k++] = nx; p[k++] = ny; p[k++] = nz; if (i % 9 === 4) { p[k++] = nx; p[k++] = ny; p[k++] = nz; p[k++] = nx + (Math.random() - 0.5) * 60; p[k++] = ny - 30; p[k++] = nz + (Math.random() - 0.5) * 60; } cx = nx; cy = ny; cz = nz; if (cy < 0) break; }
    for (; k < p.length; k++) p[k] = cx;
    bolt.g.attributes.position.needsUpdate = true; bolt.t = 0.35; AR.env.flash = 1;
    var dist = d / 340;
    setTimeout(function () { K.audio.noise(2.4, { vol: 0.35, freq: 260, slide: 40, attack: 0.05 }); K.audio.tone(48, 1.8, { vol: 0.2, slide: 30 }); }, Math.min(2500, dist * 1000));
  }

  /* ---------------------------------------------------------------- wind field: thermals, wind rivers, lodestone fields */
  AR.thermals = []; AR.rivers = []; AR.lodes = [];
  AR.addThermal = function (x, z, r, bottom, top, strength) { AR.thermals.push({ x: x, z: z, r: r, bottom: bottom, top: top, s: strength || 16 }); };
  AR.addRiver = function (name, pts, radius, speed) {
    var curve = new THREE.CatmullRomCurve3(pts.map(function (p) { return new V3(p[0], p[1], p[2]); }), false, 'centripetal');
    var len = curve.getLength(), n = Math.ceil(len / 6), samples = [];
    for (var i = 0; i <= n; i++) { var t = i / n; samples.push({ p: curve.getPointAt(t), d: curve.getTangentAt(t) }); }
    AR.rivers.push({ name: name, curve: curve, len: len, r: radius || 14, speed: speed || 42, s: samples });
  };
  AR.addLode = function (x, y, z, r) { AR.lodes.push({ x: x, y: y, z: z, r: r }); };
  /* sample the air at p: returns {lift, push(V3), river, grav} */
  var airOut = { lift: 0, push: new V3(), river: null, grav: 1, thermal: null, riverT: 0 };
  AR.air = function (p) {
    airOut.lift = 0; airOut.push.set(0, 0, 0); airOut.river = null; airOut.grav = 1; airOut.thermal = null;
    for (var i = 0; i < AR.thermals.length; i++) {
      var t = AR.thermals[i], dx = p.x - t.x, dz = p.z - t.z, d = Math.sqrt(dx * dx + dz * dz);
      if (d < t.r && p.y > t.bottom - 30 && p.y < t.top + 40) {
        var k = (1 - d / t.r); k = k * k * (3 - 2 * k);
        var v = U.clamp((t.top + 40 - p.y) / 60, 0, 1);
        airOut.lift += t.s * k * v * (1 + AR.env.gale * 0.3); airOut.thermal = t;
      }
    }
    for (var r = 0; r < AR.rivers.length; r++) {
      var R = AR.rivers[r], best = 1e9, bi = -1;
      for (var j = 0; j < R.s.length; j += 3) { var q = R.s[j].p, d2 = (q.x - p.x) * (q.x - p.x) + (q.y - p.y) * (q.y - p.y) + (q.z - p.z) * (q.z - p.z); if (d2 < best) { best = d2; bi = j; } }
      if (best > (R.r + 30) * (R.r + 30)) continue;
      for (var j2 = Math.max(0, bi - 3); j2 < Math.min(R.s.length, bi + 4); j2++) { var q2 = R.s[j2].p, e2 = (q2.x - p.x) * (q2.x - p.x) + (q2.y - p.y) * (q2.y - p.y) + (q2.z - p.z) * (q2.z - p.z); if (e2 <= best) { best = e2; bi = j2; } }
      var dd = Math.sqrt(best);
      if (dd < R.r) {
        var kk = 1 - dd / R.r; var S = R.s[bi];
        airOut.push.addScaledVector(S.d, R.speed * (0.35 + kk * 0.65));
        // gently pull toward the core so it feels like a current
        airOut.push.x += (S.p.x - p.x) * 0.9 * kk; airOut.push.y += (S.p.y - p.y) * 0.9 * kk; airOut.push.z += (S.p.z - p.z) * 0.9 * kk;
        airOut.river = R; airOut.riverT = bi / (R.s.length - 1);
      }
    }
    for (var l = 0; l < AR.lodes.length; l++) { var L = AR.lodes[l], ex = p.x - L.x, ey = p.y - L.y, ez = p.z - L.z; if (ex * ex + ey * ey + ez * ez < L.r * L.r) airOut.grav = 0.3; }
    return airOut;
  };

  /* visuals for the air: rising shimmer columns, flowing river tubes, lode halos */
  AR.buildAirFx = function (scene) {
    var tmat = new THREE.ShaderMaterial({
      uniforms: { uTime: AR.U.uTime, uNight: AR.U.uNight },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
      fragmentShader: [
        'uniform float uTime, uNight; varying vec2 vUv; varying vec3 vN, vV;',
        'void main(){ float rim = 1.0 - abs(dot(vN, vV));',
        '  float s = sin((vUv.x*6.0 + vUv.y*14.0 - uTime*1.6)*3.14159); s = smoothstep(0.6, 1.0, s);',
        '  float s2 = smoothstep(0.85, 1.0, sin((vUv.x*11.0 - vUv.y*23.0 - uTime*2.3)*3.14159));',
        '  float fade = smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.75, vUv.y);',
        '  float a = (s*0.5 + s2*0.4) * fade * (0.25 + rim*0.6);',
        '  gl_FragColor = vec4(vec3(0.75, 0.92, 1.0)*a*(0.35+uNight*0.4), 1.0); }'
      ].join('\n')
    });
    AR.thermals.forEach(function (t) {
      var g = new THREE.CylinderBufferGeometry(t.r * 0.55, t.r * 0.75, t.top - t.bottom + 60, 24, 1, true);
      var m = new THREE.Mesh(g, tmat); m.position.set(t.x, (t.top + t.bottom) / 2, t.z); m.renderOrder = 6; scene.add(m);
    });
    var rmat = new THREE.ShaderMaterial({
      uniforms: { uTime: AR.U.uTime, uNight: AR.U.uNight },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
      fragmentShader: [
        'uniform float uTime, uNight; varying vec2 vUv; varying vec3 vN, vV;',
        'float h(float x){ return fract(sin(x*91.7)*43758.5); }',
        'void main(){ float rim = 1.0 - abs(dot(vN, vV));',
        '  float lane = floor(vUv.y*14.0); float spd = 0.6 + h(lane)*0.8;',
        '  float u = vUv.x*90.0 - uTime*spd*3.0 + h(lane+3.0)*10.0;',
        '  float streak = smoothstep(0.75, 1.0, fract(u)) * smoothstep(0.0, 0.5, fract(vUv.y*14.0)) * smoothstep(1.0, 0.5, fract(vUv.y*14.0));',
        '  float a = streak*(0.25 + rim*0.5) + rim*rim*0.05;',
        '  gl_FragColor = vec4(vec3(0.7, 0.95, 1.0)*a*(0.55+uNight*0.5), 1.0); }'
      ].join('\n')
    });
    AR.rivers.forEach(function (R) {
      var g = new THREE.TubeBufferGeometry(R.curve, Math.ceil(R.len / 10), R.r * 0.8, 12, false);
      var m = new THREE.Mesh(g, rmat); m.renderOrder = 6; m.frustumCulled = false; scene.add(m);
    });
  };

  /* ---------------------------------------------------------------- weather + time of day */
  var WX = [
    { id: 'CLEAR', storm: 0, gale: 0, wind: 3, clouds: 0.28, fog: 0.0009, dur: [180, 300] },
    { id: 'DRIFT', storm: 0.15, gale: 0.1, wind: 5, clouds: 0.5, fog: 0.0016, dur: [120, 200] },
    { id: 'GALE', storm: 0.3, gale: 1, wind: 15, clouds: 0.55, fog: 0.0014, dur: [90, 160] },
    { id: 'TEMPEST', storm: 1, gale: 0.8, wind: 18, clouds: 0.85, fog: 0.0026, dur: [90, 150] }
  ];
  AR.WX = WX;
  AR.setWeather = function (id, instant) { var i = WX.findIndex(function (w) { return w.id === id; }); if (i < 0) return; AR.env.wxIdx = i; AR.env.weather = id; AR.env.nextWx = WX[i].dur[0] + Math.random() * (WX[i].dur[1] - WX[i].dur[0]); if (instant) { AR.env.storm = WX[i].storm; AR.env.gale = WX[i].gale; } if (AR.onWeather) AR.onWeather(id); };
  var sunTimer = 0, sunV = new V3(), tmpC = new THREE.Color();
  AR.sunDir = new V3(0.4, 0.8, 0.3);
  AR.updateSky = function (dt, t, cam) {
    var E = AR.env;
    AR.U.uTime.value = t;
    if (!E.freeze) E.tod = (E.tod + dt / E.day) % 1;
    // weather state machine
    E.nextWx -= dt;
    if (E.nextWx <= 0 && !E.forced) { var nx = (E.wxIdx + 1) % WX.length; if (nx === 3 && Math.random() < 0.4) nx = 0; AR.setWeather(WX[nx].id); }
    var W = WX[E.wxIdx];
    E.storm = U.damp(E.storm, W.storm, 0.15, dt); E.gale = U.damp(E.gale, W.gale, 0.2, dt);
    E.windDir += dt * 0.004 + Math.sin(t * 0.05) * dt * 0.01;
    var gust = 1 + Math.sin(t * 0.7) * 0.25 * (0.3 + E.gale) + Math.sin(t * 2.3) * 0.1 * E.gale;
    var ws = U.lerp(3, W.wind, 1) * gust;
    E.wind.set(Math.cos(E.windDir) * ws, 0, Math.sin(E.windDir) * ws);
    E.wind.x = U.damp(E.wind.x, E.wind.x, 1, dt);
    AR.U.uWind.value.set(E.wind.x, E.wind.z);
    // sun path: tod 0.25 = sunrise in the east, 0.75 = sunset in the west
    var ang = (E.tod - 0.25) * Math.PI * 2;
    sunV.set(Math.cos(ang) * 0.85, Math.sin(ang), 0.42).normalize();
    AR.sunDir.copy(sunV);
    AR.U.uSun.value.copy(sunV);
    var day = U.clamp(sunV.y * 3 + 0.3, 0, 1);
    AR.U.uNight.value = 1 - U.clamp(sunV.y * 4 + 0.35, 0, 1);
    var warm = U.clamp(1 - sunV.y * 2.2, 0, 1);
    tmpC.setRGB(1, 0.95 - warm * 0.3, 0.88 - warm * 0.5);
    seaLayers.forEach(function (m) { m.position.x = cam.x; m.position.z = cam.z; m.material.uniforms.uCam.value.copy(cam); m.material.uniforms.uStorm.value = E.storm; m.material.uniforms.uSunCol.value.copy(tmpC); });
    if (cum) { cum.mat.uniforms.uStorm.value = E.storm; cum.mat.uniforms.uSunCol.value.copy(tmpC); }
    updateCumulus(dt, cam);
    updateRain(dt, cam);
    // lightning
    if (E.storm > 0.7 && Math.random() < dt * 0.12) strike(cam);
    if (bolt.t > 0) { bolt.t -= dt; bolt.m.opacity = Math.max(0, bolt.t / 0.35) * (Math.random() > 0.3 ? 1 : 0.2); } else bolt.m.opacity = 0;
    E.flash = Math.max(0, E.flash - dt * 3);
    AR.bounce.intensity = 0.32 * day + 0.06;
    AR.moon.intensity = (1 - day) * 0.35; AR.moon.position.set(cam.x - sunV.x * 100, cam.y + 80, cam.z - sunV.z * 100); AR.moon.target.position.copy(cam);
    sunTimer -= dt;
    if (sunTimer <= 0) {
      sunTimer = 0.4;
      var inten = (2.2 + day * 1.2) * (1 - E.storm * 0.75);
      if (AR.look) {
        AR.look.setSun([sunV.x, sunV.y, sunV.z], inten, tmpC.getHex());
        var su = AR.look.sky.material.uniforms;
        su.uClouds.value = U.lerp(su.uClouds.value, W.clouds, 0.2);
        su.uZenith.value.setHex(0x2a68d0).lerp(tmpC.setHex(0x4a5566), E.storm * 0.85);
        su.uHorizon.value.setHex(0xc9def2).lerp(tmpC.setHex(0x7c8796), E.storm * 0.8);
        AR.look.setFog({ density: U.lerp(0.0009, W.fog, 1) * (1 + E.storm * 0.5), color: tmpC.setHex(0xc4d6ea).lerp(new THREE.Color(0x6f7a8a), E.storm).multiplyScalar(0.25 + day * 0.75).getHex() });
        seaLayers.forEach(function (m) { m.material.uniforms.uSky.value.copy(su.uHorizon.value).multiplyScalar(0.3 + day * 0.7); });
        if (cum) cum.mat.uniforms.uHaze.value.copy(su.uHorizon.value).multiplyScalar(0.3 + day * 0.7);
      } else if (AR.fallbackSun) { AR.fallbackSun.position.copy(sunV).multiplyScalar(100); AR.fallbackSun.intensity = inten; }
    }
  };
  AR.clockText = function () { var h = (AR.env.tod * 24 + 0) % 24, hh = Math.floor(h), mm = Math.floor((h - hh) * 60); return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm; };
})();
