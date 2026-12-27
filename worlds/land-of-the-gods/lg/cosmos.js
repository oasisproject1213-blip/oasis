/* =====================================================================================
   THE LAND OF THE GODS · the creation of the universe. A dark, glowing cosmic event in
   nine movements, all procedural, all animated, skippable (hold SPACE).

     1  Shunya: the void. One sound. The first stars kindle in a black, endless sky.
     2  Karana Samudra, the Causal Ocean: black water to every horizon, lit from within;
        embers of gold drift above it, mist rolls, universes rise from it like bubbles.
     3  Narayana reclines on Ananta Shesha; the seven hoods shelter him, Sudarshana turns.
     4  A lotus rises from his navel and opens; Brahma wakes, the Sri Yantra unfolds.
     5  Brahma breathes out creation: galaxies wheel, ringed giants, Bhumi cools from fire.
     6  The dark splits: a pillar of fire without beginning or end (Lingodbhava).
     7  Mahadeva rises from the fire, colossal, his body made of the cosmos itself.
     8  The Tandava: the drum of time, shockwaves through the stars and across the ocean.
     9  Dawn on the Causal Ocean: the Trishul descends into the waters.
     -> "A big story is yet to unfold."

   The faces of Vishnu and Shiva are never shown: radiance stands where their faces are.
   LG.Cosmos(ctx, look) -> {play(onDone), skip(), finish(), update(dt, input), active, t}
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, K = OASIS.Kit, PI = Math.PI, S = LG.S;
  var V3 = THREE.Vector3, C3 = THREE.Color;
  var O = new V3(0, 30000, 0);   // the cosmos lives far above the world
  var TIME = { value: 0 };        // shared clock for every cosmic shader

  /* ------------------------------------------------------------------ shader library */
  var NOISE = [
    'float cH(vec3 p){ p = fract(p*0.3183099 + vec3(0.71,0.113,0.419)); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }',
    'float cN(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);',
    '  return mix(mix(mix(cH(i), cH(i+vec3(1.0,0.0,0.0)), f.x), mix(cH(i+vec3(0.0,1.0,0.0)), cH(i+vec3(1.0,1.0,0.0)), f.x), f.y),',
    '             mix(mix(cH(i+vec3(0.0,0.0,1.0)), cH(i+vec3(1.0,0.0,1.0)), f.x), mix(cH(i+vec3(0.0,1.0,1.0)), cH(i+vec3(1.0,1.0,1.0)), f.x), f.y), f.z); }',
    'float cF(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a*cN(p); p = p*2.02 + vec3(1.7,9.2,3.1); a *= 0.5; } return s; }',
    'float cF3(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a*cN(p); p = p*2.02 + vec3(1.7,9.2,3.1); a *= 0.5; } return s; }'
  ].join('\n');

  // palettes per movement: [nebula A, nebula B, nebula C (cores)]
  var PAL = {
    void:   [[0.10, 0.04, 0.22], [0.03, 0.06, 0.20], [0.30, 0.08, 0.32]],
    vishnu: [[0.26, 0.08, 0.48], [0.05, 0.12, 0.40], [0.62, 0.16, 0.50]],
    brahma: [[0.46, 0.07, 0.07], [0.28, 0.05, 0.34], [0.95, 0.40, 0.08]],
    shiva:  [[0.04, 0.16, 0.46], [0.13, 0.05, 0.36], [0.06, 0.52, 0.62]],
    dawn:   [[0.30, 0.10, 0.22], [0.12, 0.06, 0.22], [0.95, 0.46, 0.12]]
  };

  /* the sky: domain-warped nebulae, dust lanes, a band of the galaxy, three depths of stars, dawn */
  function cosmicSky() {
    var u = { uT: TIME, uA: { value: 0 }, uDawn: { value: 0 }, uPulse: { value: 0 }, uCA: { value: new C3() }, uCB: { value: new C3() }, uCC: { value: new C3() }, uHor: { value: new C3() }, uSun: { value: new V3(0, 0.04, -1).normalize() } };
    var m = new THREE.ShaderMaterial({
      uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position.z = gl_Position.w*0.99999; }',
      fragmentShader: [
        'uniform float uT, uA, uDawn, uPulse; uniform vec3 uCA, uCB, uCC, uHor, uSun; varying vec3 vD;', NOISE,
        'vec3 stars(vec3 d, float cells, float th, float sz){ vec3 q = d*cells; vec3 id = floor(q); float h = cH(id); if (h < th) return vec3(0.0);',
        '  vec3 o = vec3(cH(id+11.3), cH(id+27.1), cH(id+41.7)) - 0.5; float dd = length(fract(q) - 0.5 - o*0.5);',
        '  float tw = 0.6 + 0.4*sin(uT*(0.8 + h*3.0) + h*90.0); vec3 c = mix(vec3(1.0,0.76,0.58), vec3(0.62,0.78,1.0), cH(id+5.0));',
        '  return c * smoothstep(sz, 0.0, dd) * tw * (0.35 + 0.65*(h-th)/(1.0-th)); }',
        'void main(){',
        '  vec3 d = normalize(vD); vec3 q = d*2.3;',
        '  vec3 w = vec3(cF(q + vec3(0.0,0.0,uT*0.004)), cF(q + vec3(5.2,1.3,2.8)), cF(q + vec3(1.7,9.2,4.1)));',
        '  float n = cF(q*1.7 + w*2.4);',
        '  float band = exp(-pow(dot(d, normalize(vec3(0.35,0.75,-0.45)))*2.4, 2.0));',
        '  float dust = smoothstep(0.42, 0.72, cF3(q*5.0 + w*3.0));',
        '  vec3 neb = mix(uCA, uCB, smoothstep(0.35, 0.75, w.x)); neb = mix(neb, uCC, smoothstep(0.55, 0.85, w.y)*0.85);',
        '  float dens = pow(smoothstep(0.30, 0.92, n), 1.7) * (0.22 + band*1.1);',
        '  vec3 col = neb*dens*(1.0 - dust*0.8)*1.05;',
        '  col += neb*2.4*pow(smoothstep(0.60, 0.96, n), 3.0)*band*(1.0 - dust*0.7);',
        '  col += uCC*0.05*band;',
        '  col *= 0.78 + 0.44*cN(q*11.0 + w*2.5);',   // fine structure inside the gas
        '  col += stars(d, 820.0, 0.93, 0.26)*0.3 + stars(d, 360.0, 0.90, 0.22)*0.75 + stars(d, 130.0, 0.962, 0.17)*1.9 + stars(d, 44.0, 0.984, 0.11)*3.6;',
        '  col *= smoothstep(-0.25, 0.03, d.y)*0.75 + 0.25;',
        '  col += uHor*exp(-abs(d.y)*16.0);',
        '  float sd = max(dot(d, uSun), 0.0); float hz = exp(-max(d.y + 0.01, 0.0)*7.0)*step(-0.12, d.y);',
        '  col = mix(col, col*0.55, uDawn*0.5);',
        '  col += uDawn*(vec3(1.0,0.40,0.10)*hz*(0.18 + 1.1*pow(sd, 5.0)) + vec3(1.0,0.72,0.38)*pow(sd, 900.0)*7.0 + vec3(1.0,0.52,0.18)*pow(sd, 60.0)*0.9 + vec3(0.9,0.5,0.25)*pow(sd,8.0)*0.25*smoothstep(-0.05,0.3,d.y));',
        '  col *= 1.0 + uPulse*0.6;',
        '  gl_FragColor = vec4(col*uA, 1.0);',
        '}'].join('\n')
    });
    var mesh = new THREE.Mesh(new THREE.SphereGeometry(9000, 64, 40), m); mesh.frustumCulled = false; mesh.renderOrder = -10;
    mesh.userData.u = u; return mesh;
  }

  /* Karana Samudra, the Causal Ocean: Gerstner swell, a nebula mirror, golden light paths,
     teal light inside the crests, threads of foam and points of living light; dense near the
     gods and wide as the cosmos (a radially-warped grid). */
  function causalOcean() {
    var g = new THREE.PlaneGeometry(2, 2, 380, 380); g.rotateX(-PI / 2);
    var p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), z = p.getZ(i);
      p.setX(i, Math.sign(x) * Math.pow(Math.abs(x), 2.2) * 7200); p.setZ(i, Math.sign(z) * Math.pow(Math.abs(z), 2.2) * 7200);
    }
    g.computeBoundingSphere();
    var u = { uT: TIME, uGlow: { value: 0 }, uA: { value: 0 }, uDawn: { value: 0 }, uRip: { value: new THREE.Vector4(0, 0, 99, 0) }, uRip2: { value: new THREE.Vector4(0, 0, 99, 0) },
      uCA: { value: new C3() }, uCC: { value: new C3() }, uHor: { value: new C3() }, uSun: { value: new V3(0, 0.04, -1).normalize() },
      uL1: { value: new V3() }, uL1c: { value: new C3() }, uL2: { value: new V3() }, uL2c: { value: new C3() } };
    var m = new THREE.ShaderMaterial({
      uniforms: u, fog: false,
      vertexShader: [
        'uniform float uT; uniform vec4 uRip, uRip2; varying vec3 vW; varying vec3 vL; varying vec3 vN; varying float vH;',
        'void wave(vec2 dir, float A, float L, float Q, vec2 p, inout vec3 P, inout vec3 N){',
        '  float k = 6.2831853/L; float w = sqrt(9.8*k)*0.55; float f = k*dot(dir, p) - w*uT; float c = cos(f), s = sin(f);',
        '  P.x += Q*A*dir.x*c; P.z += Q*A*dir.y*c; P.y += A*s; N.x -= dir.x*k*A*c; N.z -= dir.y*k*A*c; N.y -= Q*k*A*s; }',
        'float rip(vec4 R, vec2 p){ if (R.z > 20.0) return 0.0; float rd = length(p - R.xy); float ph = rd - R.z*230.0; return exp(-ph*ph/1600.0)*R.w*exp(-R.z*0.35)*sin(ph*0.09)*7.0; }',
        'void main(){',
        '  vec2 p = position.xz; float fade = 1.0 - smoothstep(2200.0, 6800.0, length(p));',
        '  vec3 P = vec3(p.x, 0.0, p.y); vec3 N = vec3(0.0, 1.0, 0.0);',
        '  wave(normalize(vec2(1.0,0.3)), 3.4*fade, 380.0, 0.55, p, P, N);',
        '  wave(normalize(vec2(0.6,-0.8)), 2.1*fade, 225.0, 0.55, p, P, N);',
        '  wave(normalize(vec2(-0.4,1.0)), 1.25*fade, 121.0, 0.6, p, P, N);',
        '  wave(normalize(vec2(0.9,0.5)), 0.7*fade, 61.0, 0.6, p, P, N);',
        '  wave(normalize(vec2(-0.8,-0.3)), 0.4*fade, 33.0, 0.6, p, P, N);',
        '  wave(normalize(vec2(0.2,1.0)), 0.22*fade, 17.0, 0.6, p, P, N);',
        '  P.y += rip(uRip, p) + rip(uRip2, p);',
        '  vH = P.y; vN = N; vL = P;',
        '  vec4 w = modelMatrix*vec4(P, 1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }'].join('\n'),
      fragmentShader: [
        'uniform float uT, uGlow, uA, uDawn; uniform vec3 uCA, uCC, uHor, uSun, uL1, uL1c, uL2, uL2c; varying vec3 vW; varying vec3 vL; varying vec3 vN; varying float vH;', NOISE,
        'void main(){',
        '  vec2 lp = vL.xz; float dist = length(cameraPosition - vW); float near = 1.0 - smoothstep(200.0, 2400.0, dist);',
        '  vec3 n = normalize(vN);',
        '  vec2 dn = (vec2(cN(vec3(lp*0.11, uT*0.30)), cN(vec3(lp*0.11 + 17.0, uT*0.30))) - 0.5)*0.42 + (vec2(cN(vec3(lp*0.43, uT*0.62)), cN(vec3(lp*0.43 + 31.0, uT*0.62))) - 0.5)*0.22;',
        '  n = normalize(n + vec3(dn.x, 0.0, dn.y)*near);',
        '  vec3 v = normalize(cameraPosition - vW);',
        '  float fres = 0.02 + 0.98*pow(1.0 - max(dot(n, v), 0.0), 5.0);',
        '  vec3 r = reflect(-v, n); r.y = abs(r.y);',
        '  vec3 q = r*2.3; float rn = cF3(q*1.7 + vec3(cF3(q), cF3(q + 5.2), 0.0)*2.0);',
        '  vec3 refl = mix(uCA, uCC, smoothstep(0.42, 0.8, rn))*pow(smoothstep(0.3, 0.9, rn), 1.6)*0.9 + uHor*1.3;',
        '  vec3 l1 = normalize(uL1 - vW); float s1 = max(dot(r, l1), 0.0);',
        '  vec3 spec = uL1c*(pow(s1, 300.0)*5.0 + pow(s1, 22.0)*0.22);',
        '  vec3 l2 = normalize(uL2 - vW); float s2 = max(dot(r, l2), 0.0); spec += uL2c*(pow(s2, 220.0)*4.5 + pow(s2, 16.0)*0.22);',
        '  float s3 = max(dot(r, uSun), 0.0); spec += uDawn*vec3(1.0,0.58,0.22)*(pow(s3, 500.0)*12.0 + pow(s3, 28.0)*0.7 + pow(s3, 5.0)*0.08);',
        '  float crest = clamp(vH*0.11 + 0.32, 0.0, 1.0);',
        '  vec3 deep = vec3(0.003, 0.010, 0.020);',
        '  vec3 sss = vec3(0.0, 0.17, 0.22)*pow(crest, 3.0)*0.32*(uGlow + 0.25) + uL1c*0.035*pow(max(dot(-v, l1), 0.0), 3.0)*crest + uDawn*vec3(0.30,0.12,0.03)*pow(crest,2.0)*0.4;',
        '  vec3 col = deep + sss + refl*fres + spec*(0.35 + fres);',
        '  float fo = smoothstep(0.66, 0.97, crest)*smoothstep(0.55, 0.82, cN(vec3(lp*0.07, uT*0.15)))*smoothstep(0.3,0.7,cN(vec3(lp*0.6, uT*0.4)));',
        '  col += vec3(0.55,0.72,0.8)*fo*0.10*near;',
        '  vec2 bc = lp*0.32; vec3 bid = vec3(floor(bc), floor(uT*0.7 + cH(vec3(floor(bc), 3.0))*7.0)); float bh = cH(bid);',
        '  float bl = step(0.985, bh)*smoothstep(0.38, 0.0, length(fract(bc) - 0.5))*(1.0 - smoothstep(120.0, 1100.0, dist))*sin(fract(uT*0.7 + cH(vec3(floor(bc),3.0))*7.0)*3.14159);',
        '  col += mix(vec3(0.15,0.85,1.0), vec3(1.0,0.72,0.28), cH(bid + 7.0))*bl*1.8*uGlow;',
        '  float fogk = smoothstep(600.0, 6800.0, dist);',
        '  vec3 hz = uHor*1.6 + uDawn*vec3(0.5,0.18,0.04)*pow(max(dot(normalize(vec3(-v.x, 0.0, -v.z)), uSun), 0.0), 4.0);',
        '  col = mix(col, hz, fogk);',
        '  gl_FragColor = vec4(col*uA, 1.0);',
        '}'].join('\n')
    });
    var mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.userData.u = u; return mesh;
  }

  /* gold embers drifting up from the water, and the sparks of creation */
  function embers(n, box, cA, cB, sizeMul) {
    var pos = new Float32Array(n * 3), rnd = new Float32Array(n), rr = K.rng(77 + n);
    for (var i = 0; i < n; i++) { pos[i * 3] = box[0] + rr() * (box[1] - box[0]); pos[i * 3 + 1] = rr() * box[4]; pos[i * 3 + 2] = box[2] + rr() * (box[3] - box[2]); rnd[i] = rr(); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aR', new THREE.BufferAttribute(rnd, 1));
    var u = { uT: TIME, uA: { value: 0 }, uPx: { value: 600 }, uH: { value: box[4] }, uCA: { value: new C3(cA) }, uCB: { value: new C3(cB) }, uS: { value: sizeMul || 1 } };
    var m = new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: [
        'attribute float aR; uniform float uT, uA, uPx, uH, uS; uniform vec3 uCA, uCB; varying float vA; varying vec3 vC;',
        'void main(){ vec3 p = position; float t = uT*(0.25 + aR*0.5) + aR*100.0;',
        '  p.y = mod(p.y + uT*(1.5 + aR*5.0), uH); p.x += sin(t*0.7)*7.0; p.z += cos(t*0.5)*7.0;',
        '  vec4 mv = modelViewMatrix*vec4(p, 1.0); gl_Position = projectionMatrix*mv;',
        '  gl_PointSize = clamp(uPx*uS*(0.35 + aR*1.1)/-mv.z, 1.0, 22.0);',
        '  vA = uA*(0.45 + 0.55*sin(t*3.0 + aR*40.0))*smoothstep(0.0, uH*0.1, p.y)*(1.0 - smoothstep(uH*0.75, uH, p.y))*smoothstep(4.0, 60.0, -mv.z);',
        '  vC = mix(uCA, uCB, fract(aR*7.31)); }'].join('\n'),
      fragmentShader: 'varying float vA; varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); a *= a; gl_FragColor = vec4(vC*1.6, a*vA); }'
    });
    var pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.userData.u = u; return pts;
  }

  function cloudTex(seed, warm) {
    return LG.tex(256, 256, function (g, w, h) {
      var r = K.rng(seed);
      for (var i = 0; i < 90; i++) {
        var a = r() * PI * 2, d = Math.pow(r(), 0.8) * w * 0.3, x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d * 0.55, rad = 18 + r() * 60;
        var gr = g.createRadialGradient(x, y, 0, x, y, rad); var c = warm ? '255,220,190' : '255,255,255';
        gr.addColorStop(0, 'rgba(' + c + ',' + (0.05 + r() * 0.07) + ')'); gr.addColorStop(1, 'rgba(' + c + ',0)');
        g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    });
  }

  /* bodies of the cosmos: lit by the cosmos, filled with it, rimmed with light */
  function astral(mat, o) {
    var obc = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : null;
    var U = { uAT: TIME, uARim: { value: new C3(o.rim) }, uAN1: { value: new C3(o.n1) }, uAN2: { value: new C3(o.n2) }, uAK: { value: o.k == null ? 0.7 : o.k }, uARimK: { value: o.rimK || 1.6 }, uAS: { value: o.scale || 0.02 }, uAOn: o.on || { value: 1 } };
    mat.onBeforeCompile = function (sh, r) {
      if (obc) obc.call(this, sh, r);
      Object.keys(U).forEach(function (k) { sh.uniforms[k] = U[k]; });
      sh.vertexShader = 'varying vec3 vAW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vAW = (modelMatrix*vec4(transformed, 1.0)).xyz - vec3(0.0, 30000.0, 0.0);');
      sh.fragmentShader = 'uniform float uAT, uAK, uARimK, uAS, uAOn; uniform vec3 uARim, uAN1, uAN2; varying vec3 vAW;\n' + NOISE + '\n' + sh.fragmentShader.replace('#include <tonemapping_fragment>', [
        '{ vec3 vv = normalize(vViewPosition); float fr = 1.0 - abs(dot(normalize(vNormal), vv)); float rim = pow(fr, 3.0)*0.6;',
        '  vec3 ap = vAW*uAS; float an = cF(ap + vec3(0.0, uAT*0.025, uAT*0.01)); float an2 = cN(ap*3.1 - uAT*0.04);',
        '  vec3 neb = mix(uAN1, uAN2, smoothstep(0.35, 0.75, an))*pow(smoothstep(0.28, 0.9, an), 1.4)*(0.55 + an2*0.9);',
        '  vec3 sq = vAW*uAS*36.0; vec3 sid = floor(sq); float sh = cH(sid); vec3 so = vec3(cH(sid+3.1), cH(sid+7.7), cH(sid+1.9)) - 0.5;',
        '  float st = step(0.992, sh)*smoothstep(0.3, 0.0, length(fract(sq) - 0.5 - so*0.4))*(0.5 + 0.5*sin(uAT*2.5 + sh*60.0));',
        '  vec3 ast = neb + vec3(0.85,0.92,1.0)*st*0.9 + uARim*rim*uARimK;',
        '  gl_FragColor.rgb = gl_FragColor.rgb*(1.0 - uAK*0.8*uAOn) + ast*uAK*uAOn; }',
        '#include <tonemapping_fragment>'].join('\n'));
    };
    mat.customProgramCacheKey = function () { return (prevKey ? prevKey() : '') + 'astral'; };
    mat.needsUpdate = true;
    return U;
  }
  function astralAll(per, map, on) {
    var seen = [];
    per.root.traverse(function (m) {
      if (!m.isMesh || !m.material || !m.material.isMeshStandardMaterial || m.material.userData.noAstral || seen.indexOf(m.material) >= 0) return; seen.push(m.material);
      var key = Object.keys(per.M).filter(function (k) { return per.M[k] === m.material; })[0] || 'other';
      var o = map[key] || map.other; if (o) astral(m.material, Object.assign({ on: on }, o));
    });
  }

  /* Ananta Shesha: three great coils on the dark water, the hood of seven heads */
  function shesha(group, on, H) {
    var mat = LG.m(0x0c1630, { r: 0.32, m: 0.55, s: S.SCALES, sc: 0.08, b: 0.08, fade: 2000, local: false });
    var belly = LG.m(0x8a6a2a, { r: 0.35, m: 0.7, s: S.SCALES, sc: 0.12, b: 0.04, fade: 2000, local: false });
    astral(mat, { rim: 0x6a8aff, n1: 0x0a1a5a, n2: 0x3a1a6a, k: 0.55, rimK: 1.3, scale: 0.035, on: on });
    astral(belly, { rim: 0xffc860, n1: 0x3a2008, n2: 0x6a4010, k: 0.35, rimK: 1.1, scale: 0.05, on: on });
    var pts = [];
    for (var i = 0; i <= 120; i++) { var t = i / 120, a = t * PI * 2 * 2.6, r = 95 - t * 30; pts.push([Math.cos(a) * r * 1.35, 8 + t * 34 + Math.sin(a * 0.5) * 4, Math.sin(a) * r]); }
    var e = pts[pts.length - 1]; var neck = [[e[0], e[1], e[2]], [(e[0] + H.x) / 2 - 30, 64, (e[2] + H.z) / 2], [H.x - 34, H.y - 26, H.z + 8], [H.x, H.y, H.z]];
    var coil = new THREE.Mesh(LG.tube(pts.concat(neck.slice(1)), function (t) { return t < 0.9 ? 16 - t * 4 : 12 - (t - 0.9) * 40; }, 400, 22), mat); group.add(coil);
    // the tail trailing away into the water
    var tail = new THREE.Mesh(LG.tube([[pts[0][0], pts[0][1], pts[0][2]], [150, 4, 30], [230, -2, 90], [300, -6, 120]], function (t) { return 16 * (1 - t * 0.85); }, 60, 14), mat); group.add(tail);
    var hood = new THREE.Group(); hood.position.copy(H); hood.rotation.set(0, PI / 2 - 0.35, 0.12); group.add(hood);
    var heads = [], eyeM = new THREE.MeshBasicMaterial({ color: 0xffd070, toneMapped: false });
    for (var h = 0; h < 7; h++) {
      var a2 = (h - 3) * 0.3, hg = new THREE.Group(); hg.rotation.z = a2; hood.add(hg);
      var nk = new THREE.Mesh(LG.tube([[0, 0, 0], [0, 18, 2], [0, 34, 8]], function (t) { return 7 - t * 2; }, 20, 12), mat); hg.add(nk);
      var hd = new THREE.Mesh(new THREE.SphereGeometry(7, 22, 16), mat); hd.scale.set(1.15, 0.62, 1.7); hd.position.set(0, 36, 14); hg.add(hd);
      var hoodSkin = new THREE.Mesh(new THREE.SphereGeometry(14, 22, 12, 0, PI * 2, 0, PI * 0.5), belly); hoodSkin.scale.set(1, 1.6, 0.25); hoodSkin.rotation.x = PI / 2 + 0.25; hoodSkin.position.set(0, 26, 0); hg.add(hoodSkin);
      [-1, 1].forEach(function (k) { var eye = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), eyeM); eye.position.set(k * 4.6, 38, 22); hg.add(eye); });
      var gem = LG.glowSprite(0xff4060, 7, 0.9); gem.position.set(0, 42, 18); hg.add(gem);
      heads.push(hg);
    }
    return { coil: coil, hood: hood, heads: heads };
  }

  /* a colossal figure: the sculpted, skinned body of the god (lg/gods-data.js, tools/gods.py) on the person rig, four-armed,
     with fingers for the mudras. o.kind S|V|B picks the sculpt, o.dress its skin, hair and cloth; o.strip drops the rig's
     own ornaments of those materials (Shiva wears no gold). Falls back to the primitive rig if the sculpt is missing. */
  function deity(o) {
    var per = LG.buildPerson({ gender: 'm', hero: true, scale: 1, beard: o.beard, palette: o.palette, crown: o.crown || 'kirita', sculpt: false });
    var sculpt = !!(o.kind && LG.People && LG.PEOPLE_DATA && LG.PEOPLE_DATA[o.kind] && LG.PEOPLE_DATA[o.kind].arms);
    if (sculpt) {
      LG.People.dress(per, Object.assign({ kind: o.kind }, o.dress));
      var sc = per.sculpted; per.M.skin = sc.skin; per.M.hairS = sc.hair; if (sc.cloth) per.M.clothS = sc.cloth;
      per.eyes.forEach(function (e) { e.material.userData.noAstral = true; });
      if (o.strip) { var gone = []; per.root.traverse(function (m) { if (m.isMesh && !m.isSkinnedMesh && o.strip.some(function (k) { return per.M[k] === m.material; })) gone.push(m); }); gone.forEach(function (m) { m.parent.remove(m); }); }
      per.cloth.forEach(function (cl) { if (cl.cape && cl.chain) cl.chain[0].visible = false; if (cl.g) cl.g.visible = false; if (o.kind === 'S' && cl.side && cl.chain) cl.chain[0].visible = false; });   // no royal cape or dhoti fold on a god; Shiva wears no scarf
    }
    if (o.arms !== 2) {
      var extraL = per.armL.upper.clone(true), extraR = per.armR.upper.clone(true);
      per.shL.add(extraL); per.shR.add(extraR);
      per.arms2 = { L: extraL, R: extraR };
      if (sculpt) { extraL.position.z -= 0.035; extraR.position.z -= 0.035; LG.People.dressArms(per); }   // sculpted 3.5 cm behind the first pair
    }
    if (!per.alt) per.alt = { L: { upper: per.arms2 && per.arms2.L, hand: per.arms2 && per.arms2.L }, R: { upper: per.arms2 && per.arms2.R, hand: per.arms2 && per.arms2.R } };
    per.faceGlows = [];
    if (o.faceGlow) {
      var f1 = LG.glowSprite(o.faceGlow || 0xfff0d8, 0.62, 0.95); f1.position.set(0, 0.11, 0.16); per.head.add(f1); f1.renderOrder = 20; f1.material.depthTest = false;
      var f2 = LG.glowSprite(o.faceGlow || 0xfff0d0, 0.3, 1); f2.position.set(0, 0.1, 0.13); per.head.add(f2); f2.renderOrder = 21; f2.material.depthTest = false;
      per.faceGlow = f1; per.faceGlows = [f1, f2];
    }
    var halo = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), new THREE.MeshBasicMaterial({ map: LG.haloTex(), color: o.halo || 0xffd890, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    halo.position.set(0, 0.12, -0.2); per.head.add(halo); per.halo = halo;
    per.on = { value: 1 };
    var am = Object.assign({}, o.astral); am.hairS = am.hairS || am.hair; am.clothS = am.clothS || am.silk;
    astralAll(per, am, per.on);
    per.root.traverse(function (m) { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; } });
    return per;
  }

  /* a garland of flowers (vaijayanti mala) from shoulder to knee */
  function garland(parent, pts, n, size) {
    var curve = new THREE.CatmullRomCurve3(pts.map(function (p) { return new V3(p[0], p[1], p[2]); }));
    var im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(size, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, emissive: 0x401808, emissiveIntensity: 1 }), n);
    var m4 = new THREE.Matrix4(), c = new C3(), cols = [0xffa020, 0xfff2e0, 0xd8102a, 0xffc040];
    for (var i = 0; i < n; i++) { var p = curve.getPoint(i / (n - 1)); m4.makeTranslation(p.x, p.y, p.z); im.setMatrixAt(i, m4); c.set(cols[i % cols.length]); im.setColorAt(i, c); }
    im.frustumCulled = false; parent.add(im); return im;
  }

  /* the lotus: five whorls of cupped, keeled petals in ONE mesh. Each petal hinges and unfolds in the vertex shader
     (outer whorl first, the heart last, with a soft overshoot and a breath), lit from its own golden heart: luminous
     at the base, translucent pink-white to the tip, fine veins and glowing edges. A crown of golden stamens rings the
     seed pod. One draw call for the petals instead of forty. */
  var petalGeo = null, petalShared = null, stamenGeo = null;
  function petalGeometry() {
    if (petalGeo) return petalGeo;
    var NX = 9, NY = 16, L = 1.3, W = 0.44, RINGS = [[12, 0.62, 1.0, 1.45], [12, 0.5, 0.92, 1.12], [10, 0.38, 0.82, 0.82], [9, 0.27, 0.7, 0.52], [7, 0.17, 0.56, 0.28]];
    var nPer = NX * NY, total = 0; RINGS.forEach(function (r) { total += r[0]; });
    var pos = new Float32Array(total * nPer * 3), uv = new Float32Array(total * nPer * 2), pet = new Float32Array(total * nPer * 4), del = new Float32Array(total * nPer * 2), idx = [];
    // one petal in its own frame: hinge at the origin, growing up +y, outer face +z; cupped (edges curl to the heart), keeled, tip flicked out
    var one = new Float32Array(nPer * 3);
    for (var j = 0; j < NY; j++) for (var i = 0; i < NX; i++) {
      var v = j / (NY - 1), u = i / (NX - 1), x = u * 2 - 1;
      var w = W * (Math.pow(Math.sin(PI * Math.min(v, 0.999)), 0.72) * (1 - 0.22 * v) + 0.16 * (1 - v));
      var k = (j * NX + i) * 3; one[k] = x * w; one[k + 1] = v * L; one[k + 2] = -0.34 * x * x * w - 0.05 * Math.abs(x) * w + 0.16 * v * v * v - 0.06 * Math.sin(PI * v);
    }
    var o = 0, rr = K.rng(404);
    RINGS.forEach(function (r, ri) {
      for (var p = 0; p < r[0]; p++) {
        var yaw = (p + (ri % 2) * 0.5) / r[0] * PI * 2 + ri * 0.17 + (rr() - 0.5) * 0.08, base = o * nPer;
        for (var q = 0; q < nPer; q++) {
          var b = base + q; pos[b * 3] = one[q * 3]; pos[b * 3 + 1] = one[q * 3 + 1]; pos[b * 3 + 2] = one[q * 3 + 2];
          uv[b * 2] = (q % NX) / (NX - 1); uv[b * 2 + 1] = Math.floor(q / NX) / (NY - 1);
          pet[b * 4] = yaw; pet[b * 4 + 1] = r[1]; pet[b * 4 + 2] = r[2]; pet[b * 4 + 3] = r[3];
          del[b * 2] = ri / (RINGS.length - 1); del[b * 2 + 1] = 0;
        }
        for (var j2 = 0; j2 < NY - 1; j2++) for (var i2 = 0; i2 < NX - 1; i2++) { var a = base + j2 * NX + i2; idx.push(a, a + 1, a + NX, a + 1, a + NX + 1, a + NX); }
        o++;
      }
    });
    // per-petal jitter: size and how far it opens (kept per petal, not per vertex)
    for (o = 0; o < total; o++) { var js = 0.93 + rr() * 0.12, jo = (rr() - 0.5) * 0.14, jd = (rr() - 0.5) * 0.12, jp = rr(); for (var q = 0; q < nPer; q++) { var c = o * nPer + q; pet[c * 4 + 2] *= js; pet[c * 4 + 3] += jo; del[c * 2] = Math.max(0, Math.min(1, del[c * 2] + jd)); del[c * 2 + 1] = jp; } }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aPet', new THREE.BufferAttribute(pet, 4)); g.setAttribute('aDel', new THREE.BufferAttribute(del, 2));
    g.setIndex(idx); g.computeVertexNormals();   // normals of the petal's own shape; the shader turns them with the hinge
    g.boundingSphere = new THREE.Sphere(new V3(0, 0.6, 0), 2.2);
    return (petalGeo = g);
  }
  function petalMaterial(o) {
    return new THREE.ShaderMaterial({
      uniforms: { uT: TIME, uOpen: { value: o.open == null ? 1 : o.open }, uSpread: { value: o.spread || 1 }, uBright: { value: o.bright || 1 }, uHeart: { value: new C3(o.heart || 0xffb060) } },
      side: THREE.DoubleSide, fog: false,
      vertexShader: [
        'attribute vec4 aPet; attribute vec2 aDel; uniform float uT, uOpen, uSpread; varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vIn;',
        'void main(){',
        '  float lp = clamp((uOpen - aDel.x*0.5)/0.5, 0.0, 1.0); float s1 = lp - 1.0; float e = 1.0 + 2.3*s1*s1*s1 + 1.3*s1*s1;',   // ease out with a soft overshoot
        '  float closed = -atan(aPet.y*0.9, 1.3*aPet.z);',
        '  float a = mix(closed, aPet.w*uSpread, e) + sin(uT*0.8 + aPet.x*3.0 + aDel.y*6.0)*0.025*lp;',
        '  float ca = cos(a), sa = sin(a), cy = cos(aPet.x), sy = sin(aPet.x);',
        '  vec3 p = position*aPet.z; p = vec3(p.x, p.y*ca - p.z*sa, p.z*ca + p.y*sa); p.z += aPet.y; p = vec3(p.x*cy + p.z*sy, p.y, -p.x*sy + p.z*cy);',
        '  vec3 n = normal; n = vec3(n.x, n.y*ca - n.z*sa, n.z*ca + n.y*sa); n = vec3(n.x*cy + n.z*sy, n.y, -n.x*sy + n.z*cy);',
        '  vec4 w = modelMatrix*vec4(p, 1.0); vN = normalize(mat3(modelMatrix)*n); vV = normalize(cameraPosition - w.xyz); vUv = uv; vIn = aDel.x;',
        '  gl_Position = projectionMatrix*viewMatrix*w; }'].join('\n'),
      fragmentShader: [
        'uniform float uBright; uniform vec3 uHeart; varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vIn;',
        'void main(){',
        '  vec3 n = normalize(vN)*(gl_FrontFacing ? 1.0 : -1.0); float v = vUv.y, x = vUv.x - 0.5;',
        '  vec3 base = mix(vec3(0.42,0.05,0.38), vec3(0.92,0.34,0.62), smoothstep(0.0, 0.42, v));',
        '  base = mix(base, vec3(1.0,0.86,0.93), smoothstep(0.4, 0.85, v)*(0.35 + 0.4*vIn));',
        '  base = mix(base, vec3(1.0,0.38,0.64), smoothstep(0.82, 1.0, v)*smoothstep(0.05, 0.3, abs(x) + (v - 0.82)));',   // the blush at the tip
        '  float vein = pow(0.5 + 0.5*cos(x*(46.0 - 26.0*v)*3.14159), 10.0)*(1.0 - v*0.6);',
        '  vec3 L = normalize(vec3(0.3, 1.0, 0.45)); float dif = 0.3 + 0.6*max(dot(n, L), 0.0);',
        '  float through = pow(max(dot(-n, L), 0.0), 1.5)*0.45;',                             // light through the petal
        '  float fr = pow(1.0 - abs(dot(n, vV)), 3.0);',
        '  float edge = smoothstep(0.36, 0.5, abs(x)/max(0.2, 1.0 - v*0.55)) + smoothstep(0.93, 1.0, v);',
        '  vec3 col = base*(dif + through)*(0.82 + 0.18*vein) + base*vein*0.1;',
        '  col += uHeart*exp(-v*4.5)*(0.75 + 0.5*vIn);',                                    // glow from the golden heart
        '  col += vec3(1.0,0.72,0.88)*(fr*0.25 + edge*0.16);',
        '  gl_FragColor = vec4(col*uBright, 1.0); }'].join('\n')
    });
  }
  function stamens() {
    if (stamenGeo) return stamenGeo;
    var items = [], rr = K.rng(808), cyl = new THREE.CylinderGeometry(0.008, 0.014, 1, 4, 1), tip = new THREE.SphereGeometry(0.03, 6, 4), seed = new THREE.SphereGeometry(0.05, 8, 6);
    for (var i = 0; i < 56; i++) {
      var a = i / 56 * PI * 2 + rr() * 0.1, r = 0.5 + rr() * 0.08, h = 0.32 + rr() * 0.14, lean = 0.5 + rr() * 0.35;
      var m = new THREE.Matrix4().compose(new V3(Math.cos(a) * r, 0.35, Math.sin(a) * r), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(a) * lean, 0, -Math.cos(a) * lean)), new V3(1, h, 1));
      var g1 = cyl.clone().translate(0, 0.5, 0).applyMatrix4(m); items.push({ geo: g1, color: 0xffc040, emissive: 0.6 });
      var top = new V3(0, 1, 0).applyMatrix4(m); items.push({ geo: tip.clone().translate(top.x, top.y, top.z), color: 0xfff0a0, emissive: 1 });
    }
    for (i = 0; i < 19; i++) { var ra = i === 0 ? 0 : (i < 7 ? 0.2 : 0.38), aa = i === 0 ? 0 : (i < 7 ? (i - 1) / 6 : (i - 7) / 12) * PI * 2; items.push({ geo: seed.clone().translate(Math.cos(aa) * ra, 0.79, Math.sin(aa) * ra), color: 0x8aa020, emissive: 0.5 }); }
    return (stamenGeo = K.merge(items));
  }
  function lotus(scale, o) {
    o = o || {};
    var g = new THREE.Group();
    var mat = o.shared ? (petalShared = petalShared || petalMaterial(o)) : petalMaterial(o);
    var pm = new THREE.Mesh(petalGeometry(), mat); g.add(pm);
    var core = new THREE.Mesh(LG.lathe([[0.01, 0.1], [0.4, 0.12], [0.55, 0.5], [0.58, 0.76], [0.5, 0.8], [0.01, 0.82]], 28), new THREE.MeshStandardMaterial({ color: 0xffd040, emissive: 0xffa020, emissiveIntensity: 0.55, roughness: 0.5 })); g.add(core);
    var st = new THREE.Mesh(stamens(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); g.add(st);
    var glow = LG.glowSprite(o.glowColor || 0xffa0d0, 6, 0.55); glow.position.y = 1.2; g.add(glow);
    g.scale.setScalar(scale); g.userData.petals = []; g.userData.u = mat.uniforms; g.userData.mesh = pm; g.userData.stamens = st; g.userData.glow = glow;
    return g;
  }

  /* the first light: motes of the void drawn in a slow spiral to the Bindu, brightening as they fall */
  function vortex(n) {
    var a0 = new Float32Array(n * 3), rr = K.rng(1008);
    for (var i = 0; i < n; i++) { a0[i * 3] = rr() * PI * 2; a0[i * 3 + 1] = 160 + Math.pow(rr(), 0.55) * 1700; a0[i * 3 + 2] = rr(); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a0, 3));
    g.boundingSphere = new THREE.Sphere(new V3(), 1500);
    var u = { uK: { value: 0 }, uA: { value: 0 }, uPx: { value: 600 }, uT: TIME };
    var m = new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: [
        'uniform float uK, uA, uPx, uT; varying float vA; varying vec3 vC;',
        'void main(){ float h = position.z; float k = clamp(uK*1.25 - h*0.25, 0.0, 1.0); float f = pow(k*k*(3.0 - 2.0*k), 1.8);',
        '  float r = position.y*(1.0 - 0.97*f); float a = position.x + f*(2.2 + h*1.6) + uT*0.03;',
        '  vec3 p = vec3(cos(a)*r, sin(a)*r*0.42 + (h - 0.5)*60.0*(1.0 - f), sin(a)*r*0.3);',
        '  vec4 mv = modelViewMatrix*vec4(p, 1.0); gl_Position = projectionMatrix*mv;',
        '  gl_PointSize = clamp(uPx*(14.0 + h*22.0)/-mv.z, 1.0, 7.0);',
        '  vA = uA*smoothstep(0.0, 0.25, k + 0.05)*(1.0 - smoothstep(0.86, 1.0, f))*(0.35 + 0.65*f)*(0.6 + 0.4*sin(uT*3.0 + h*50.0));',
        '  vC = mix(vec3(0.62,0.5,1.0), vec3(1.0,0.86,0.62), f); }'].join('\n'),
      fragmentShader: 'varying float vA; varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vC*1.5, a*a*vA); }'
    });
    var pts = new THREE.Points(g, m); pts.userData.u = u; return pts;
  }
  /* a thin horizontal flare for the Bindu */
  var streakTex = null;
  function streak(color, w, h) {
    if (!streakTex) streakTex = LG.tex(256, 32, function (g, W, H) { var gr = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.setTransform(1, 0, 0, H / W, 0, 0); g.fillStyle = gr; g.fillRect(0, 0, W, W); });
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: streakTex, color: color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, toneMapped: false, fog: false }));
    sp.scale.set(w, h, 1); return sp;
  }

  /* spiral galaxies of points with a glowing core */
  function galaxy(parent, n, r, arms, c1, c2, seed) {
    var rr = K.rng(seed), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new C3(), cB = new C3(c2);
    for (var i = 0; i < n; i++) {
      var arm = i % arms, t = Math.pow(rr(), 0.7), a = Math.log(1 + t * 9) * 2.6 + arm / arms * PI * 2 + (rr() - 0.5) * 0.55 * (1.1 - t), d = t * r, sc = (rr() - 0.5) * r * 0.08 * (0.4 + t);
      c.set(c1).lerp(cB, Math.pow(t, 0.7)); c.multiplyScalar(0.35 + rr() * 0.65);
      pos[i * 3] = Math.cos(a) * d + sc; pos[i * 3 + 1] = (rr() - 0.5) * r * 0.035 * (1.2 - t); pos[i * 3 + 2] = Math.sin(a) * d + (rr() - 0.5) * r * 0.08 * (0.4 + t);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    var m = new THREE.PointsMaterial({ size: r * 0.011, vertexColors: true, map: K.glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, toneMapped: false, fog: false });
    var p = new THREE.Points(g, m); p.frustumCulled = false; parent.add(p);
    var core = LG.glowSprite(c1, r * 0.45, 0); core.material.fog = false; p.add(core); p.userData.core = core;
    return p;
  }

  /* worlds: banded giants, rock moons, and their rings */
  function planetMat(o) {
    return new THREE.ShaderMaterial({
      uniforms: { uT: TIME, uA: { value: 0 }, uL: { value: new V3(o.light[0], o.light[1], o.light[2]).normalize() }, uC1: { value: new C3(o.c1) }, uC2: { value: new C3(o.c2) }, uC3: { value: new C3(o.c3) }, uAtm: { value: new C3(o.atm) }, uBand: { value: o.band || 0 }, uRock: { value: o.rock ? 1 : 0 } },
      fog: false,
      vertexShader: 'varying vec3 vN; varying vec3 vP; varying vec3 vW; void main(){ vP = position; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: ['uniform float uT, uA, uBand, uRock; uniform vec3 uL, uC1, uC2, uC3, uAtm; varying vec3 vN; varying vec3 vP; varying vec3 vW;', NOISE,
        'void main(){ vec3 p = normalize(vP); vec3 n = normalize(vN); vec3 c;',
        '  if (uRock > 0.5) { float a = cF(p*3.5); float cr = smoothstep(0.55, 0.62, cN(p*9.0))*0.5 + smoothstep(0.6,0.66,cN(p*21.0))*0.3; c = mix(uC1, uC2, smoothstep(0.3, 0.7, a)); c = mix(c, uC3, cr); }',
        '  else { float b = cF3(vec3(p.y*uBand + cF3(p*2.5 + vec3(uT*0.006, 0.0, 0.0))*0.9, p.x*0.5, p.z*0.5)); c = mix(uC1, uC2, sin(p.y*uBand*1.3 + b*7.0)*0.5 + 0.5); c = mix(c, uC3, smoothstep(0.58, 0.85, b)); }',
        '  float term = smoothstep(-0.08, 0.5, dot(n, uL));',
        '  vec3 v = normalize(cameraPosition - vW); float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);',
        '  vec3 col = c*(term*0.95 + 0.012) + uAtm*rim*(0.12 + term*1.3);',
        '  gl_FragColor = vec4(col*uA, 1.0); }'].join('\n')
    });
  }
  function ringMat(o) {
    return new THREE.ShaderMaterial({
      uniforms: { uA: { value: 0 }, uL: { value: new V3(o.light[0], o.light[1], o.light[2]).normalize() }, uIn: { value: o.inner }, uOut: { value: o.outer }, uC1: { value: new C3(o.c1) }, uC2: { value: new C3(o.c2) }, uPC: { value: new V3() }, uR: { value: o.r } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: 'varying vec3 vP; varying vec3 vW; void main(){ vP = position; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: ['uniform float uA, uIn, uOut, uR; uniform vec3 uL, uC1, uC2, uPC; varying vec3 vP; varying vec3 vW;', NOISE,
        'void main(){ float r = length(vP.xy); float t = (r - uIn)/(uOut - uIn);',
        '  float b = cN(vec3(t*70.0, 0.5, 0.5))*0.55 + cN(vec3(t*17.0, 2.5, 0.5))*0.45;',
        '  float a = smoothstep(0.0, 0.04, t)*smoothstep(1.0, 0.93, t)*(0.25 + b*0.85)*(1.0 - smoothstep(0.6, 0.62, t)*smoothstep(0.67, 0.65, t)*0.9);',
        '  vec3 wp = vW - uPC; float bb = dot(wp, uL); float cc = dot(wp, wp) - uR*uR; float sh = (bb < 0.0 && bb*bb - cc > 0.0) ? 0.12 : 1.0;',
        '  vec3 col = mix(uC1, uC2, b)*sh;',
        '  gl_FragColor = vec4(col, a*uA); }'].join('\n')
    });
  }

  /* the Sri Yantra: nine interlocking triangles, two lotus rings, the gated square */
  function yantraTex() {
    return LG.tex(1024, 1024, function (g, w, h) {
      g.translate(w / 2, h / 2);
      g.strokeStyle = 'rgba(255,214,140,1)'; g.shadowColor = 'rgba(255,160,60,1)'; g.shadowBlur = 16; g.lineWidth = 3; g.lineJoin = 'round';
      function circ(r, lw) { g.lineWidth = lw || 3; g.beginPath(); g.arc(0, 0, r, 0, PI * 2); g.stroke(); }
      // bhupura: three squares with four gates
      for (var k = 0; k < 3; k++) {
        var s = 480 - k * 16, gw = 64, gd = 34; g.lineWidth = 3;
        g.beginPath();
        for (var side = 0; side < 4; side++) {
          g.save(); g.rotate(side * PI / 2);
          g.moveTo(-s, -s); g.lineTo(-gw, -s); g.lineTo(-gw, -s - gd + k * 8); g.lineTo(gw, -s - gd + k * 8); g.lineTo(gw, -s); g.lineTo(s, -s);
          g.restore();
        }
        g.stroke();
      }
      circ(410, 2); circ(398, 2); circ(386, 2);
      function petals(n, r0, r1) { g.lineWidth = 2.5; for (var i = 0; i < n; i++) { var a = i / n * PI * 2, da = PI / n; g.beginPath(); g.moveTo(Math.cos(a - da) * r0, Math.sin(a - da) * r0); g.quadraticCurveTo(Math.cos(a - da * 0.55) * (r1 * 0.98), Math.sin(a - da * 0.55) * (r1 * 0.98), Math.cos(a) * r1, Math.sin(a) * r1); g.quadraticCurveTo(Math.cos(a + da * 0.55) * (r1 * 0.98), Math.sin(a + da * 0.55) * (r1 * 0.98), Math.cos(a + da) * r0, Math.sin(a + da) * r0); g.stroke(); } }
      petals(16, 300, 376); circ(300, 2.5); petals(8, 226, 296); circ(226, 2.5);
      // the nine triangles: four of Shiva (apex up), five of Shakti (apex down)
      var R = 222;
      function tri(apexY, baseY) { var hw = Math.sqrt(Math.max(0, R * R - baseY * baseY)); g.lineWidth = 3; g.beginPath(); g.moveTo(0, apexY); g.lineTo(-hw, baseY); g.lineTo(hw, baseY); g.closePath(); g.stroke(); }
      [[-210, 118], [-160, 70], [-118, 168], [-60, 30]].forEach(function (t) { tri(t[0], t[1]); });
      [[210, -118], [168, -150], [122, -64], [86, -186], [48, -20]].forEach(function (t) { tri(t[0], t[1]); });
      g.fillStyle = 'rgba(255,240,200,1)'; g.beginPath(); g.arc(0, 18, 7, 0, PI * 2); g.fill();
      // beads of light around the outer circle
      for (var b = 0; b < 72; b++) { var a = b / 72 * PI * 2; g.beginPath(); g.arc(Math.cos(a) * 440, Math.sin(a) * 440, 3, 0, PI * 2); g.fill(); }
    });
  }

  /* ripples of cloth in the wind (for the Trishul's sash) */
  function sash(len, wid, seg, color) {
    var g = new THREE.PlaneGeometry(wid, len, 1, seg); g.translate(0, -len / 2, 0);
    var m = new THREE.MeshStandardMaterial({ color: color, roughness: 0.75, side: THREE.DoubleSide, emissive: 0x200000, emissiveIntensity: 1 });
    var mesh = new THREE.Mesh(g, m); mesh.userData.base = Float32Array.from(g.attributes.position.array); mesh.userData.len = len; mesh.frustumCulled = false; return mesh;
  }
  function waveSash(mesh, t, amp, k) {
    var p = mesh.geometry.attributes.position, b = mesh.userData.base;
    var len = mesh.userData.len || 1; for (var i = 0; i < p.count; i++) { var y = b[i * 3 + 1], dn = -y / len; p.setXYZ(i, b[i * 3] + Math.sin(dn * 5 - t * 3 + k) * amp * dn * 10, y * 0.92, b[i * 3 + 2] + dn * len * 0.3 + Math.sin(dn * 4 - t * 2.4 + k * 2) * amp * dn * 9); }
    p.needsUpdate = true; mesh.geometry.computeVertexNormals();
  }

  /* every Object3D the script holds on to (it may move, hide or recolour them one by one) */
  function holdRefs(o, keep, depth) {
    if (!o || depth > 4) return;
    if (o.isObject3D) { if (!keep.has(o)) { keep.add(o); holdRefs(o.userData, keep, depth + 1); } return; }
    if (o.isMaterial || o.isBufferGeometry || o.isTexture || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(function (v) { holdRefs(v, keep, depth + 1); }); return; }
    Object.keys(o).forEach(function (k) { var v = o[k]; if (v && typeof v === 'object') holdRefs(v, keep, depth + 1); });
  }
  /* merge leaf meshes that share a parent, a material and a vertex layout into one mesh in the parent's space.
     Joints are groups, so posed figures still animate exactly as before. */
  function mergeable(m, keep) {
    if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || m.children.length || (keep && keep.has(m)) || !m.visible || Array.isArray(m.material)) return null;
    var geo = m.geometry; if (!geo || !geo.isBufferGeometry || !geo.attributes.position || !geo.attributes.normal || geo.groups.length > 1) return null;
    if (geo.morphAttributes && Object.keys(geo.morphAttributes).length) return null;
    if (m.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) return null;
    var sig = [];
    for (var n in geo.attributes) { var at = geo.attributes[n]; if (at.isInterleavedBufferAttribute || at.normalized || !(at.array instanceof Float32Array)) return null; sig.push(n + at.itemSize); }
    return m.material.uuid + '|' + sig.sort().join(',') + '|' + m.renderOrder + '|' + m.frustumCulled;
  }
  function mergeMeshes(list, mats) {
    var names = Object.keys(list[0].geometry.attributes), nv = 0, ni = 0, v = new V3(), nm = new THREE.Matrix3();
    list.forEach(function (m) { var c = m.geometry.attributes.position.count; nv += c; ni += m.geometry.index ? m.geometry.index.count : c; });
    var arrs = {}; names.forEach(function (n) { var s0 = list[0].geometry.attributes[n].itemSize; arrs[n] = { a: new Float32Array(nv * s0), s: s0 }; });
    var idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), vo = 0, io = 0;
    list.forEach(function (m, li) {
      var mtx = mats[li], flip = mtx.determinant() < 0, g2 = m.geometry, cnt = g2.attributes.position.count;
      nm.getNormalMatrix(mtx);
      names.forEach(function (n) {
        var src = g2.attributes[n], d = arrs[n], sz = d.s, sa = src.array, i;
        if (n === 'position') for (i = 0; i < cnt; i++) { v.fromBufferAttribute(src, i).applyMatrix4(mtx); d.a[(vo + i) * 3] = v.x; d.a[(vo + i) * 3 + 1] = v.y; d.a[(vo + i) * 3 + 2] = v.z; }
        else if (n === 'normal') for (i = 0; i < cnt; i++) { v.fromBufferAttribute(src, i).applyMatrix3(nm).normalize(); d.a[(vo + i) * 3] = v.x; d.a[(vo + i) * 3 + 1] = v.y; d.a[(vo + i) * 3 + 2] = v.z; }
        else for (i = 0; i < cnt * sz; i++) d.a[vo * sz + i] = sa[i];
      });
      var ix = g2.index, tri = ix ? ix.count : cnt;
      for (var j = 0; j < tri; j += 3) {
        var a0 = ix ? ix.array[j] : j, a1 = ix ? ix.array[j + 1] : j + 1, a2 = ix ? ix.array[j + 2] : j + 2;
        idx[io++] = vo + a0; if (flip) { idx[io++] = vo + a2; idx[io++] = vo + a1; } else { idx[io++] = vo + a1; idx[io++] = vo + a2; }
      }
      vo += cnt;
    });
    var out = new THREE.BufferGeometry();
    names.forEach(function (n) { out.setAttribute(n, new THREE.BufferAttribute(arrs[n].a, arrs[n].s)); });
    out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeBoundingSphere();
    var mm = new THREE.Mesh(out, list[0].material); mm.renderOrder = list[0].renderOrder; mm.frustumCulled = list[0].frustumCulled;
    return mm;
  }
  /* Every node the script or the rig holds (joints, props it moves) is an anchor. All other meshes are rigid relative
     to their nearest anchor, so they are merged per material into one mesh in that anchor's space. */
  function compact(rootObj, keep) {
    rootObj.updateMatrixWorld(true);
    var anchors = [rootObj], made = 0, gone = 0;
    rootObj.traverse(function (o) { if (o !== rootObj && keep.has(o) && !o.isMesh) anchors.push(o); });
    anchors.forEach(function (A) {
      var inv = new THREE.Matrix4().copy(A.matrixWorld).invert(), buckets = {};
      (function walk(o) {
        o.children.forEach(function (c) {
          if (keep.has(c) || !c.visible) return;
          if (c.isMesh) { var key = mergeable(c, keep); if (key) (buckets[key] = buckets[key] || []).push(c); return; }
          if (!c.isSprite && !c.isPoints && !c.isLight) walk(c);
        });
      })(A);
      Object.keys(buckets).forEach(function (k) {
        var list = buckets[k]; if (list.length < 2) return;
        var mats = list.map(function (m) { return new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld); });
        var mm = mergeMeshes(list, mats); A.add(mm); made++; gone += list.length;
        list.forEach(function (m) { m.parent.remove(m); });
      });
    });
    // drop holders left empty
    var empty = []; rootObj.traverse(function (o) { if (o !== rootObj && !keep.has(o) && o.type === 'Group' && !o.children.length) empty.push(o); });
    empty.forEach(function (o) { o.parent.remove(o); });
    return { merged: made, from: gone };
  }

  /* ================================================================== the cinematic */
  LG.Cosmos = function (ctx, look) {
    var scene = ctx.scene, cam = ctx.camera;
    var root = new THREE.Group(); root.position.copy(O); root.visible = false; scene.add(root);
    var api = { active: false, t: 0, root: root, ending: false };
    var built = false, P = {}; api._P = P;

    function build() {
      if (built) return; built = true;
      P.sky = cosmicSky(); root.add(P.sky);
      P.bindu = LG.glowSprite(0xfff0d0, 60, 0); P.bindu.material.fog = false; P.bindu.position.set(0, 300, -1600); root.add(P.bindu);
      P.bindu2 = LG.glowSprite(0xb08aff, 420, 0); P.bindu2.material.fog = false; P.bindu2.position.copy(P.bindu.position); root.add(P.bindu2);
      P.vortex = vortex(2600); P.vortex.position.copy(P.bindu.position); root.add(P.vortex);
      P.flare = streak(0xffe6c0, 1400, 22); P.flare.position.copy(P.bindu.position); root.add(P.flare);
      P.ocean = causalOcean(); root.add(P.ocean);
      P.embers = embers(5200, [-700, 700, -650, 650, 280], 0xffa030, 0xffe0a0, 1.0); root.add(P.embers);
      P.motes = embers(1800, [-260, 260, -200, 260, 300], 0x9a7aff, 0xffc8f0, 0.7); root.add(P.motes);
      // mist on the water: dark veils, and a few lit by the gods
      P.mist = [];
      var mt = cloudTex(5, false), mtw = cloudTex(9, true), mr = K.rng(21);
      for (var i = 0; i < 34; i++) {
        var lit = i < 10, sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: lit ? mtw : mt, color: lit ? 0x8a5aff : 0x140a26, transparent: true, opacity: 0, depthWrite: false, blending: lit ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false }));
        var a = mr() * PI * 2, d = lit ? 120 + mr() * 380 : 250 + mr() * 1600;
        sp.position.set(Math.cos(a) * d, 8 + mr() * (lit ? 50 : 40), Math.sin(a) * d * 0.8); sp.scale.set(300 + mr() * 500, 90 + mr() * 140, 1);
        sp.userData = { a: a, d: d, s: (mr() - 0.5) * 0.02, op: lit ? 0.1 + mr() * 0.08 : 0.45 + mr() * 0.3 }; root.add(sp); P.mist.push(sp);
      }
      // lights for the lit bodies
      P.hemi = new THREE.HemisphereLight(0x2a1a5a, 0x02040a, 0); root.add(P.hemi);
      P.key = new THREE.DirectionalLight(0xffd8a8, 0); P.key.position.set(200, 400, 300); root.add(P.key); root.add(P.key.target);
      P.rim = new THREE.DirectionalLight(0x7a8aff, 0); P.rim.position.set(-300, 120, -400); root.add(P.rim); root.add(P.rim.target);
      P.lotusLight = new THREE.PointLight(0xffb0a0, 0, 500, 1.4); P.lotusLight.position.set(6, 250, 70); root.add(P.lotusLight);
      P.on = { value: 1 };
      P.sheshaG = new THREE.Group(); root.add(P.sheshaG); P.sheshaG.position.y = -230; P.sheshaG.visible = false;
      // Vishnu reclines on the coils: blue as the deep sky, robed in gold
      var V = P.vishnu = deity({ kind: 'V', palette: { skin: 0x1a2a6a, silk: 0xd89a1a, silk2: 0xffc040, gold: 0xffc850, armour: 0xffc850, hair: 0x05050c }, faceGlow: false, halo: 0xffd89a,
        dress: { skin: 0x2c46a0, lip: 0x6a3a5a, hair: 0x05050c, iris: 0x1a1008, cloth: 'long', clothColor: 0xe0a020, border: 0xffd060, mark: 2, sss: 0.8, gaze: 0.15 },
        astral: { skin: { rim: 0x8ab0ff, n1: 0x101a5a, n2: 0x5a2a9a, k: 0.42, rimK: 1.5, scale: 0.05 }, silk: { rim: 0xffc070, n1: 0x2a1404, n2: 0x6a3a08, k: 0.5, rimK: 1.3, scale: 0.08 }, silk2: { rim: 0xffc070, n1: 0x2a1404, n2: 0x6a3a08, k: 0.5, scale: 0.08 }, hair: { rim: 0x5a6aff, n1: 0x05051a, n2: 0x1a0a3a, k: 0.6, scale: 0.06 }, gold: { rim: 0xffd890, n1: 0x1a1004, n2: 0x4a3008, k: 0.5, rimK: 1.6, scale: 0.1 }, armour: { rim: 0xffd890, n1: 0x1a1004, n2: 0x4a3008, k: 0.5, rimK: 1.6, scale: 0.1 }, other: { rim: 0x8ab0ff, n1: 0x0a0a2a, n2: 0x2a1a4a, k: 0.4, scale: 0.06 } } });
      var vr = V.root; vr.scale.setScalar(64); vr.position.set(-10, 50, -40); vr.rotation.set(0, PI / 2, PI / 2 - 0.12); P.sheshaG.add(vr);
      V.armR.upper.rotation.set(-2.8, 0, -0.3); V.armR.fore.rotation.set(-1.9, 0, 0);
      V.armL.upper.rotation.set(-0.15, 0, 0.25); V.armL.fore.rotation.set(-0.3, 0, 0);
      V.legL.thigh.rotation.set(-0.5, 0, 0.05); V.legL.shin.rotation.set(0.9, 0, 0); V.legR.thigh.rotation.set(-0.05, 0, -0.05);
      V.head.rotation.set(0.1, -0.5, -0.2);
      V.arms2.R.rotation.set(-1.9, 0.4, -0.9); V.arms2.L.rotation.set(-1.6, -0.3, 1.0);
      if (V.alt.R.fore) { V.alt.R.fore.rotation.set(-1.0, 0, 0); V.alt.L.fore.rotation.set(-1.2, 0, 0); }
      else { V.arms2.R.children.forEach(function (c) { if (c.type === 'Group') c.rotation.set(-1.0, 0, 0); }); V.arms2.L.children.forEach(function (c) { if (c.type === 'Group') c.rotation.set(-1.2, 0, 0); }); }
      // the hands: the chakra spun on the raised fingers, the conch and the mace gripped, the front right hand under the head
      LG.People.curl(V.alt.R, 0.25, 0.3, 0.4); LG.People.curl(V.alt.L, 1.05, 0.7, 0.6); LG.People.curl(V.armL, 1.2, 0.8, 0.6); LG.People.curl(V.armR, 0.35, 0.3, 0.2);
      P.sheshaG.updateMatrixWorld(true); var hp = V.head.getWorldPosition(new V3()); P.sheshaG.worldToLocal(hp);
      P.shesha = shesha(P.sheshaG, P.on, new V3(hp.x - 10, hp.y + 66, hp.z + 46));
      var chak = LG.weaponMesh0('sudarshana'); chak.scale.setScalar(1.7); chak.position.set(0, -0.55, 0.1); V.arms2.R.add(chak); P.chakra = chak;
      if (V.alt.R.hand !== V.arms2.R) { chak.position.set(0, -0.27, 0.02); V.alt.R.hand.add(chak); }
      var cg = LG.glowSprite(0xffd070, 2.2, 0.55); chak.add(cg);
      var conch = new THREE.Mesh(LG.lathe([[0.01, 0], [0.1, 0.05], [0.16, 0.18], [0.12, 0.32], [0.05, 0.42], [0.01, 0.48]], 18), new THREE.MeshStandardMaterial({ color: 0xfff6ea, roughness: 0.3, emissive: 0x3a3020 })); conch.position.set(0, -0.6, 0.1); conch.rotation.z = 0.6; V.arms2.L.add(conch);
      if (V.alt.L.hand !== V.arms2.L) { conch.position.set(-0.03, -0.1, 0.02); conch.rotation.set(0, 0, 0.6); V.alt.L.hand.add(conch); }
      var mace = LG.weaponMesh0('kaumodaki'); mace.position.set(0, -0.62, 0.02); mace.rotation.x = PI / 2; V.armL.fore.add(mace);
      if (V.sculpted) { mace.position.set(-0.025, -0.085, 0.0); V.armL.hand.add(mace); }
      garland(V.chest, [[-0.16, 0.2, 0.1], [-0.13, -0.15, 0.17], [-0.07, -0.55, 0.19], [0, -0.72, 0.18], [0.07, -0.55, 0.19], [0.13, -0.15, 0.17], [0.16, 0.2, 0.1]], 46, 0.024);
      // light on the water around the Preserver
      P.vglow = LG.glowSprite(0xb890ff, 760, 0); P.vglow.material.fog = false; P.vglow.position.set(-260, 130, 60); root.add(P.vglow);
      // floating lotuses on the Causal Ocean
      P.lotuses = [];
      for (var l = 0; l < 9; l++) { var lo = lotus(4 + (l % 3) * 1.5, { shared: true, spread: 0.85, bright: 0.85 }); var la = l / 9 * PI * 2 + 0.4, ld = 150 + (l % 4) * 55; lo.position.set(Math.cos(la) * ld, 1, Math.sin(la) * ld * 0.8 + 40); lo.userData.ph = l; root.add(lo); P.lotuses.push(lo); }
      // universes rising from the ocean like bubbles of light
      var bm = new THREE.ShaderMaterial({
        uniforms: { uA: { value: 0 }, uT: TIME, uC: { value: new C3(0xffc860) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
        vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - w.xyz); vP = position; gl_Position = projectionMatrix*viewMatrix*w; }',
        fragmentShader: ['uniform float uA, uT; uniform vec3 uC; varying vec3 vN; varying vec3 vV; varying vec3 vP;', NOISE,
          'void main(){ float f = 1.0 - abs(dot(normalize(vN), vV)); float rim = pow(f, 3.0); float sw = cF3(normalize(vP)*3.0 + vec3(uT*0.1));',
          '  vec3 c = uC*(rim*1.4 + pow(sw, 3.0)*0.45) + vec3(1.0,0.92,0.75)*pow(rim, 9.0)*1.4 + vec3(0.6,0.5,1.0)*pow(sw,6.0)*0.6; gl_FragColor = vec4(c*uA, 1.0); }'].join('\n')
      });
      P.bubbles = []; var br = K.rng(33), bgeo = new THREE.SphereGeometry(1, 28, 18);
      for (var bb = 0; bb < 18; bb++) { var bmat = bm.clone(); bmat.uniforms.uT = TIME; bmat.uniforms.uC.value.setHSL(0.08 + br() * 0.7 * (br() < 0.6 ? 0.1 : 1), 0.8, 0.55); var bub = new THREE.Mesh(bgeo, bmat); bub.userData = { t0: 13 + br() * 16, x: (br() - 0.5) * 420 - 40, z: -60 - br() * 260, r: 3 + Math.pow(br(), 2) * 12, v: 8 + br() * 9, ph: br() * 6 }; bub.visible = false; bub.frustumCulled = false; root.add(bub); P.bubbles.push(bub); }
      // the lotus of the navel, its stalk, and Brahma upon it
      P.sheshaG.updateMatrixWorld(true); var nv = V.hips.getWorldPosition(new V3()); P.sheshaG.worldToLocal(nv);
      P.stalk = new THREE.Mesh(LG.tube([[nv.x + 6, nv.y + 4, nv.z], [nv.x + 10, 110, nv.z + 10], [12, 170, 68], [6, 230, 60]], 3.2, 60, 12), new THREE.MeshStandardMaterial({ color: 0x07180e, emissive: 0x031208, emissiveIntensity: 1, roughness: 0.45 })); P.sheshaG.add(P.stalk); P.stalk.scale.set(1, 0.001, 1);
      astral(P.stalk.material, { rim: 0x4aa070, n1: 0x02140a, n2: 0x0a3a2a, k: 0.5, scale: 0.06, on: P.on });
      P.lotus = lotus(26, { open: 0, bright: 0.72 }); P.lotus.position.set(6, 228, 60); P.sheshaG.add(P.lotus); P.lotus.scale.setScalar(0.001);
      P.pollen = embers(320, [-28, 28, -28, 28, 72], 0xffd890, 0xffa8d8, 0.45); P.pollen.position.set(6, 232, 60); P.sheshaG.add(P.pollen);   // golden pollen rising from the open flower
      var B = P.brahma = deity({ kind: 'B', arms: 4, beard: true, faceGlow: false, palette: { skin: 0x9a4a22, silk: 0xe8dcc0, silk2: 0xb8201a, gold: 0xffc850, armour: 0xffc850, hair: 0xe8e4dc }, crown: 'kirita', halo: 0xffb070,
        dress: { skin: 0x8e4428, lip: 0x5a2418, hair: 0xe8e4dc, brow: 0xd8d4cc, hairTint: 0xffffff, iris: 0x2a1608, cloth: 'long', clothColor: 0xe8dcc0, border: 0xc0201a, sss: 0.9 },
        astral: { skin: { rim: 0xffa060, n1: 0x3a0a04, n2: 0x8a2a08, k: 0.5, rimK: 1.4, scale: 0.12 }, silk: { rim: 0xffd0a0, n1: 0x2a1a10, n2: 0x5a3010, k: 0.25, scale: 0.15 }, silk2: { rim: 0xff8060, n1: 0x3a0404, n2: 0x6a1008, k: 0.3, scale: 0.15 }, hair: { rim: 0xfff0e0, n1: 0x3a3a3a, n2: 0x6a6a6a, k: 0.2, scale: 0.2 }, gold: { rim: 0xffe0a0, n1: 0x2a1a04, n2: 0x5a3a08, k: 0.15, scale: 0.2 }, other: { rim: 0xffa060, n1: 0x2a0a04, n2: 0x5a1a08, k: 0.35, scale: 0.15 } } });
      if (!B.sculpted) for (var hh = 1; hh < 4; hh++) { var hc = B.head.clone(true); hc.rotation.y = hh * PI / 2; B.neck.add(hc); }   // the sculpt has his four faces
      B.root.scale.setScalar(14); B.root.position.set(6, 240, 60); B.root.rotation.y = 0.4; B.root.visible = false; P.sheshaG.add(B.root);
      B.arms2.R.rotation.set(-1.2, 0.3, -0.8); B.arms2.L.rotation.set(-1.2, -0.3, 0.8);
      var vedas = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.3), new THREE.MeshStandardMaterial({ color: 0xa87a40, roughness: 0.7, emissive: 0x2a1a08 })); vedas.position.set(0, -0.62, 0.05); B.arms2.L.add(vedas);
      var kam = new THREE.Mesh(LG.lathe([[0.01, 0], [0.09, 0.03], [0.11, 0.1], [0.06, 0.18], [0.03, 0.22], [0.04, 0.26]], 18), new THREE.MeshStandardMaterial({ color: 0xc0802a, metalness: 0.8, roughness: 0.3, emissive: 0x3a2004 })); kam.position.set(0, -0.68, 0.05); B.arms2.R.add(kam);
      var bl = lotus(0.09); bl.position.set(0, -0.58, 0.06); B.armR.fore.add(bl);
      if (B.sculpted) {
        vedas.position.set(-0.03, -0.11, 0.02); B.alt.L.hand.add(vedas); kam.position.set(0.035, -0.1, 0.0); kam.rotation.z = PI; B.alt.R.hand.add(kam); bl.position.set(0.02, -0.1, 0.03); B.armR.hand.add(bl);
        LG.People.curl(B.alt.L, 0.9, 0.6, 0.5); LG.People.curl(B.alt.R, 1.15, 0.8, 0.6); LG.People.curl(B.armR, 0.7, 0.5, 0.5); LG.People.curl(B.armL, 0.15, 0.2, 0.3);
      }
      P.yantra = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: yantraTex(), color: 0xffc070, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, side: THREE.DoubleSide }));
      P.yantra.position.set(6, 262, 10); root.add(P.yantra);
      P.bglow = LG.glowSprite(0xff7040, 260, 0); P.bglow.material.fog = false; P.bglow.position.set(6, 255, 40); root.add(P.bglow);
      // creation: galaxies, worlds, the earth
      P.galaxies = [galaxy(root, 22000, 900, 2, 0xfff0d8, 0x6a7aff, 5), galaxy(root, 14000, 620, 3, 0xffd8b0, 0xff5aa0, 9), galaxy(root, 12000, 540, 4, 0xe0f0ff, 0x6affd8, 13), galaxy(root, 9000, 420, 2, 0xffe8c0, 0xb060ff, 17)];
      P.galaxies[0].position.set(-900, 760, -1900); P.galaxies[0].rotation.set(0.95, 0, 0.3);
      P.galaxies[1].position.set(1400, 980, -1600); P.galaxies[1].rotation.set(0.5, 0, -0.6);
      P.galaxies[2].position.set(250, 1350, -2500); P.galaxies[2].rotation.set(1.2, 0.3, 0);
      P.galaxies[3].position.set(-1700, 420, -700); P.galaxies[3].rotation.set(0.3, 0.2, 1.0);
      var L = [0.6, 0.35, 0.7];
      P.giant = new THREE.Mesh(new THREE.SphereGeometry(420, 96, 64), planetMat({ light: L, c1: 0x8a5a3a, c2: 0xd8a070, c3: 0x5a3020, atm: 0xffb070, band: 9 })); P.giant.position.set(-2300, 950, -2900); P.giant.rotation.z = 0.35; root.add(P.giant);
      P.ringM = ringMat({ light: L, inner: 560, outer: 980, c1: 0x6a4a30, c2: 0xf0c890, r: 420 });
      P.ring = new THREE.Mesh(new THREE.RingGeometry(560, 980, 160, 1), P.ringM); P.ring.rotation.set(-PI / 2 + 0.38, 0.12, 0.35); P.ring.position.copy(P.giant.position); root.add(P.ring); P.ringM.uniforms.uPC.value.copy(P.giant.position).add(O);
      P.moon1 = new THREE.Mesh(new THREE.SphereGeometry(150, 72, 48), planetMat({ light: L, c1: 0x6a5048, c2: 0xa08070, c3: 0x2a2020, atm: 0xffa0c0, rock: true })); P.moon1.position.set(1900, 620, -2200); root.add(P.moon1);
      P.moon2 = new THREE.Mesh(new THREE.SphereGeometry(70, 48, 32), planetMat({ light: L, c1: 0x5a4a6a, c2: 0x9a8aa8, c3: 0x1a1420, atm: 0x9ab0ff, rock: true })); P.moon2.position.set(-1100, 1300, -1500); root.add(P.moon2);
      P.worlds = [P.giant, P.moon1, P.moon2];
      // drifting rocks of the young cosmos
      var ag = new THREE.IcosahedronGeometry(1, 1), ap = ag.attributes.position, arr = K.rng(44);
      for (var ai = 0; ai < ap.count; ai++) { var s = 0.75 + arr() * 0.45; ap.setXYZ(ai, ap.getX(ai) * s, ap.getY(ai) * s * 0.8, ap.getZ(ai) * s); }
      ag.computeVertexNormals();
      P.rocks = new THREE.InstancedMesh(ag, new THREE.MeshStandardMaterial({ color: 0x3a3030, roughness: 0.95, emissive: 0x0a0604 }), 180);
      var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new V3();
      for (var ri = 0; ri < 180; ri++) { var ra = arr() * PI * 2, rd = 700 + arr() * 500; e.set(arr() * 6, arr() * 6, arr() * 6); q.setFromEuler(e); var rs = 4 + Math.pow(arr(), 3) * 40; sc.set(rs, rs, rs); m4.compose(new V3(Math.cos(ra) * rd, (arr() - 0.5) * 60, Math.sin(ra) * rd), q, sc); P.rocks.setMatrixAt(ri, m4); }
      P.rocks.position.copy(P.giant.position); P.rocks.rotation.copy(P.ring.rotation); P.rocks.rotation.x += PI / 2; P.rocks.frustumCulled = false; root.add(P.rocks);
      var bhumiMat = new THREE.ShaderMaterial({ uniforms: { uT: TIME, uForm: { value: 0 } }, fog: false,
        vertexShader: 'varying vec3 vN; varying vec3 vP; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix)*normal); vP = position; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
        fragmentShader: ['uniform float uT, uForm; varying vec3 vN; varying vec3 vP; varying vec3 vW;', NOISE,
          'void main(){ vec3 p = normalize(vP); float c = cF(p*2.6); float land = smoothstep(0.5, 0.53, c); vec3 sea = vec3(0.02,0.08,0.22); vec3 gr = mix(vec3(0.10,0.26,0.08), vec3(0.42,0.34,0.18), cN(p*9.0)); vec3 col = mix(sea, gr, land); col = mix(col, vec3(0.9), smoothstep(0.78, 0.92, abs(p.y)));',
          '  float cl = smoothstep(0.52, 0.72, cF3(p*4.0 + vec3(uT*0.02, 0.0, 0.0))); col = mix(col, vec3(0.95), cl*0.75);',
          '  vec3 n = normalize(vN); vec3 Ld = normalize(vec3(0.6,0.35,0.7)); float d = smoothstep(-0.1, 0.6, dot(n, Ld)); vec3 v = normalize(cameraPosition - vW); float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);',
          '  vec3 molten = mix(vec3(0.6,0.12,0.02), vec3(1.0,0.6,0.15), smoothstep(0.4,0.8,cF(p*5.0 + uT*0.05)));',
          '  vec3 night = vec3(1.0,0.7,0.3)*step(0.75, cN(p*60.0))*land*(1.0-d)*0.4;',
          '  gl_FragColor = vec4(mix(molten*(0.4 + rim), col*(d*0.9 + 0.02) + night + vec3(0.3,0.5,1.0)*rim*(0.25 + d), uForm), 1.0); }'].join('\n') });
      P.bhumi = new THREE.Mesh(new THREE.SphereGeometry(60, 72, 48), bhumiMat); P.bhumi.position.set(420, 360, -300); P.bhumi.scale.setScalar(0.001); root.add(P.bhumi);
      // the pillar of fire (Jyotirlinga)
      var pillarMat = new THREE.ShaderMaterial({ uniforms: { uT: TIME, uA: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
        vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }',
        fragmentShader: ['uniform float uT, uA; varying vec2 vUv; varying vec3 vN; varying vec3 vV;', NOISE,
          'void main(){ float edge = pow(abs(dot(normalize(vN), vV)), 1.6); vec3 q = vec3(vUv.x*9.0, vUv.y*70.0 - uT*7.0, uT*0.3); float f = cF3(q)*0.75 + cN(q*3.1)*0.25;',
          '  vec3 c = mix(vec3(0.9,0.22,0.03), vec3(1.0,0.82,0.45), smoothstep(0.35, 0.85, f*edge + edge*0.35));',
          '  gl_FragColor = vec4(c*(0.9 + edge*1.6), uA*(0.3 + edge*0.7)*smoothstep(0.0, 0.25, f + 0.05)); }'].join('\n') });
      P.pillar = new THREE.Mesh(new THREE.CylinderGeometry(60, 60, 9000, 64, 1, true), pillarMat); P.pillar.position.set(0, 600, -1400); root.add(P.pillar);
      P.pillarGlow = LG.glowSprite(0xff7020, 900, 0); P.pillarGlow.material.fog = false; P.pillarGlow.position.set(0, 300, -1380); root.add(P.pillarGlow);
      // Mahadeva: his body made of the cosmos
      var Sh = P.shiva = deity({ kind: 'S', crown: 'none', faceGlow: false, halo: 0xbfe0ff, palette: { skin: 0x1a3a6a, silk: 0x7a5020, silk2: 0xc8c0b0, gold: 0xc8b080, armour: 0x9aa8c0, hair: 0x05060c },
        dress: { skin: 0x34486a, lip: 0x5a3a50, hair: 0x0c0c14, brow: 0x0c0c14, iris: 0x1a1210, cloth: 'short', tiger: true, mark: 1, markGlow: 0xff8a30, sss: 0.8, gaze: 0.2 },
        strip: ['gold', 'armour', 'gem', 'gemB', 'pearl'], clothS: { rim: 0xffc070, n1: 0x2a1404, n2: 0x4a2008, k: 0.3, scale: 0.01 },
        astral: { skin: { rim: 0x8ad8ff, n1: 0x0a2a7a, n2: 0x6a2ab8, k: 0.6, rimK: 2.2, scale: 0.006 }, hair: { rim: 0x6a8aff, n1: 0x02040e, n2: 0x14103a, k: 0.7, scale: 0.008 }, silk: { rim: 0xffb070, n1: 0x2a1404, n2: 0x5a3008, k: 0.4, scale: 0.008 }, silk2: { rim: 0xd0e0ff, n1: 0x1a1a2a, n2: 0x3a3a5a, k: 0.4, scale: 0.01 }, gold: { rim: 0xd0e8ff, n1: 0x1a1a2a, n2: 0x3a3a5a, k: 0.3, scale: 0.01 }, other: { rim: 0x8ad8ff, n1: 0x081a4a, n2: 0x3a1a7a, k: 0.6, scale: 0.008 } } });
      Sh.root.scale.setScalar(310); Sh.root.position.set(0, -460, -1350); Sh.root.visible = false; root.add(Sh.root);
      var jata = [];
      var NJ = Sh.sculpted ? 12 : 18;
      for (var j = 0; j < NJ; j++) { var a3 = (j / (NJ - 1) - 0.5) * PI * 1.25, th0 = Sh.sculpted ? 0.013 : 0.024, lock = new THREE.Mesh(LG.tube([[0, 0, 0], [Math.sin(a3) * 0.18, 0.05, -0.05], [Math.sin(a3) * 0.42, Math.cos(a3) * 0.12 + (j % 3) * 0.02, -0.08], [Math.sin(a3) * 0.66, Math.cos(a3) * 0.25 - 0.05 - (j % 2) * 0.04, -0.12]], function (t) { return th0 * (1 - t * 0.8) * (1 + 0.25 * Math.sin(t * 40)); }, 24, 6), Sh.sculpted ? Sh.M.hairS : Sh.M.hair); lock.position.set(0, Sh.sculpted ? 0.1 : 0.15, -0.07); lock.userData.side = Math.sign(Math.sin(a3)) || 1; Sh.head.add(lock); jata.push(lock); }
      if (!Sh.sculpted) { var bun = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), Sh.M.hair); bun.scale.set(1, 1.5, 1); bun.position.set(0, 0.3, -0.02); Sh.head.add(bun); }   // the sculpt has its own coiled jatamukuta
      var moon = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 10, 28, PI * 1.1), new THREE.MeshBasicMaterial({ color: 0xeaf4ff, toneMapped: false, transparent: true })); moon.position.set(0.06, 0.34, 0.04); moon.rotation.set(0, 0.3, 2.2); Sh.head.add(moon);
      if (Sh.sculpted) { moon.scale.setScalar(0.55); moon.position.set(0.045, 0.2, 0.03); moon.rotation.set(0, 0.5, 2.0); }   // the crescent tucked into the side of his locks
      var eye3 = LG.glowSprite(0xffb070, 0.09, 1); eye3.position.set(0, 0.19, 0.17); eye3.renderOrder = 22; eye3.material.depthTest = false; Sh.head.add(eye3); P.eye3 = eye3;
      if (Sh.sculpted) { eye3.position.set(0, 0.112, 0.1); eye3.scale.setScalar(0.035); eye3.material.depthTest = true; }
      var snake = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.016, 10, 28), LG.m(0x1a4a3a, { r: 0.3, m: 0.4, s: S.SCALES, sc: 30 })); snake.rotation.x = PI / 2 + 0.4; snake.position.set(0, 0.36, 0.02); Sh.chest.add(snake);
      if (Sh.sculpted) {   // Vasuki: a slender serpent loosely around the neck, its hood raised at his right shoulder
        snake.geometry = LG.tube((function () { var p = []; for (var i = 0; i <= 40; i++) { var a = -0.3 + i / 40 * PI * 2.05; p.push([Math.sin(a) * 0.105, 0.34 - (1 - Math.cos(a)) * 0.03 + (i > 34 ? (i - 34) * 0.012 : 0), Math.cos(a) * 0.085 + 0.01]); } return p; })(), function (t) { return 0.009 * (t < 0.85 ? 1 : 1 + (t - 0.85) * 5); }, 80, 8);
        snake.rotation.set(0, 0, 0); snake.position.set(0, 0.02, 0);
      }
      astral(snake.material, { rim: 0x9affd0, n1: 0x021a10, n2: 0x0a3a2a, k: 0.5, scale: 0.01, on: Sh.on });
      // rudraksha mala
      var NM = Sh.sculpted ? 3 * 52 : 44;   // the sculpt wears three long strands of rudraksha down the chest
      var mala = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(Sh.sculpted ? 0.0095 : 0.014, 1), new THREE.MeshStandardMaterial({ color: 0x3a1a0c, roughness: 0.75, emissive: 0x0a0402 }), NM);
      var mm = new THREE.Matrix4();
      for (var mi = 0; mi < NM; mi++) {
        if (!Sh.sculpted) { var ma = mi / 44 * PI * 2; mm.makeTranslation(Math.sin(ma) * 0.15, 0.3 - (1 - Math.cos(ma)) * 0.16 * (Math.cos(ma) < 0 ? 1.2 : 0.4), 0.06 + Math.cos(ma) * 0.11); }
        else { var st = Math.floor(mi / 52), a5 = (mi % 52) / 52 * PI * 2, w5 = 0.095 + st * 0.012, dp = 0.2 + st * 0.07, c5 = Math.pow((1 + Math.cos(a5)) / 2, 4);   // a5 = 0 behind the neck
          mm.makeTranslation(Math.sin(a5) * w5, 0.37 - (1 - Math.cos(a5)) * 0.5 * dp, 0.128 + st * 0.004 - 0.17 * c5); }
        mala.setMatrixAt(mi, mm);
      }
      mala.frustumCulled = false; Sh.chest.add(mala);
      if (!Sh.sculpted) {   // the sculpt wears a fitted tiger hide
        var tiger = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.28, 0.42, 22, 1, true), LG.m(0x5a300e, { r: 0.8, s: S.SCALES, sc: 8, side: THREE.DoubleSide })); tiger.position.y = -0.18; Sh.hips.add(tiger);
        astral(tiger.material, { rim: 0xffc070, n1: 0x2a1404, n2: 0x4a2008, k: 0.35, scale: 0.01, on: Sh.on });
      }
      Sh.root.traverse(function (m) { if (m.isMesh && m.material && !m.material.transparent) { m.material.transparent = true; m.material.userData.fadeable = true; } });
      var tri = LG.weaponMesh0('trishul'); tri.rotation.x = PI / 2; tri.scale.setScalar(1.4); Sh.hand.add(tri); P.trishulS = tri;
      var dam = new THREE.Mesh(LG.lathe([[0.06, -0.07], [0.015, 0], [0.06, 0.07]], 16), new THREE.MeshStandardMaterial({ color: 0x6a4020, roughness: 0.6, emissive: 0x1a0a04 })); dam.rotation.z = PI / 2; Sh.arms2.R.add(dam); dam.position.set(0, -0.6, 0.05);
      var agni = LG.glowSprite(0xff8a3a, 0.26); agni.position.set(0, -0.6, 0.05); Sh.arms2.L.add(agni);
      if (Sh.sculpted) {   // the damaru held by its waist in the back right hand, the fire cupped in the back left palm
        dam.position.set(0.03, -0.1, 0.0); dam.rotation.set(0, 0, 0); dam.scale.setScalar(0.8); Sh.alt.R.hand.add(dam);
        agni.position.set(-0.05, -0.08, 0.03); agni.scale.setScalar(0.2); Sh.alt.L.hand.add(agni);
        P.tand = LG.Dance.tandava(); P.jataV = jata.map(function () { return { x: 0, v: 0 }; }); P.lastU = -99;
        tri.scale.setScalar(0.72); tri.position.set(0, -0.06, 0.02);   // a trident his own height, gripped across the palm
        P.triHold = { p: tri.position.clone(), r: tri.rotation.clone() };
      }
      // the Ganga, falling from his locks: a stream of light
      var gn = 700, gpos = new Float32Array(gn * 3); P.ganga = { n: gn, ph: new Float32Array(gn), off: new Float32Array(gn * 2) };
      for (var gi = 0; gi < gn; gi++) { P.ganga.ph[gi] = Math.random(); P.ganga.off[gi * 2] = (Math.random() - 0.5) * 0.03; P.ganga.off[gi * 2 + 1] = (Math.random() - 0.5) * 0.03; }
      var gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(gpos, 3));
      P.gangaPts = new THREE.Points(gg, new THREE.PointsMaterial({ color: 0xa8e8ff, size: 3.2, map: K.glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.85, fog: false }));
      P.gangaPts.frustumCulled = false; Sh.head.add(P.gangaPts);
      P.gangaCurve = new THREE.CatmullRomCurve3([new V3(0, 0.36, -0.03), new V3(0.06, 0.52, -0.07), new V3(0.16, 0.58, -0.12), new V3(0.3, 0.48, -0.18), new V3(0.42, 0.2, -0.24), new V3(0.5, -0.3, -0.3), new V3(0.55, -1.0, -0.34)]);
      // the ring of fire, a galaxy wheeling behind him, cosmic clouds around his feet
      P.fireRing = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.7), new THREE.MeshBasicMaterial({ map: LG.fireRingTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0, side: THREE.DoubleSide, fog: false }));
      P.fireRing.position.set(0, 1.05, -0.5); Sh.root.add(P.fireRing);
      P.shGal = galaxy(root, 16000, 760, 2, 0xd8ecff, 0x5a6aff, 23); P.shGal.position.set(0, 420, -1700); P.shGal.rotation.set(PI / 2 - 0.25, 0, 0);
      P.feetClouds = [];
      for (var fc = 0; fc < 12; fc++) { var cs = new THREE.Sprite(new THREE.SpriteMaterial({ map: fc % 2 ? mtw : mt, color: fc % 3 ? 0x3a5aff : 0x8a3aff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); cs.position.set((fc - 6) * 110 + Math.random() * 60, -40 + Math.random() * 120, -1300 + (Math.random() - 0.5) * 300); cs.scale.set(700, 300, 1); root.add(cs); P.feetClouds.push(cs); }
      P.shivaLight = new THREE.PointLight(0x8ad0ff, 0, 3200, 1); P.shivaLight.position.set(0, 400, -900); root.add(P.shivaLight);
      P.jata = jata; P.waves = [];
      // the drum's shockwave rings: made once and reused (they were made and thrown away on every beat, which
      // rebuilt their shader mid-dance)
      var ringGeo = new THREE.RingGeometry(0.975, 1, 128);
      P.ringPool = [];
      for (var rp = 0; rp < 8; rp++) { var rg = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x9ad8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false })); rg.visible = false; rg.frustumCulled = false; root.add(rg); P.ringPool.push(rg); }
      // the finale: the Trishul with the damaru and a red sash, descending into the ocean at dawn
      var T = P.trishul = new THREE.Group(); root.add(T); T.visible = false;
      var tm = LG.weaponMesh0('trishul'); tm.scale.setScalar(340); T.add(tm);
      tm.traverse(function (m) { if (m.isSprite) m.visible = false; if (m.isMesh && m.material && m.material.isMeshStandardMaterial) { m.material = m.material.clone(); m.material.color.setHex(0x4a4a52); m.material.emissive && m.material.emissive.setHex(0x000000); m.material.metalness = 1; m.material.roughness = 0.32; astral(m.material, { rim: 0xffa050, n1: 0x1a0a04, n2: 0x3a1a08, k: 0.4, rimK: 2.0, scale: 0.02, on: { value: 1 } }); } });
      var td = new THREE.Mesh(LG.lathe([[0.075, -0.09], [0.02, 0], [0.075, 0.09]], 24), new THREE.MeshStandardMaterial({ color: 0x5a3018, roughness: 0.6, emissive: 0x180804 })); td.scale.setScalar(300); td.rotation.z = PI / 2; td.position.set(0, 300 * 1.05, 18); T.add(td);
      P.sashes = [];
      for (var si = 0; si < 3; si++) { var sm = sash(240 + si * 50, 16 - si * 3, 40, si === 1 ? 0x6a0a08 : 0x8a1410); sm.position.set(-8 + si * 6, 300 * 1.0, 10); sm.rotation.z = -1.1 - si * 0.15; T.add(sm); P.sashes.push(sm); }
      P.sunLight = new THREE.DirectionalLight(0xffa060, 0); P.sunLight.position.set(0, 40, -3000); root.add(P.sunLight); root.add(P.sunLight.target);
      root.traverse(function (m) { if (m.material && m.material.fog !== false && (m.isSprite || m.isPoints)) m.material.fog = false; });
      // smooth playback: nothing in the cosmos casts or receives the world's sun shadow, and small parts that ride
      // the same joint with the same material are merged, which cuts the draw calls by more than half
      root.traverse(function (m) { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; } });
      P.lotuses.forEach(function (lo) { lo.userData.petals = []; });   // their petals never move again: let them merge
      var keep = new Set(); holdRefs(P, keep, 0); root.traverse(function (o) { holdRefs(o.userData, keep, 1); });
      api._compact = compact(root, keep);
    }

    /* ---------------------------------------------------------------- the script */
    var LINES = [
      [2.0, 'Before time there was no earth and no sky. Only darkness, and a sound.'],
      [10.5, 'Then there was the Causal Ocean, Karana Samudra, without shore and without floor.'],
      [21.5, 'Upon its waters rests Narayana, on the coils of Ananta Shesha. With each breath, universes rise from him like foam.'],
      [34.5, 'From his navel a lotus rises, and upon it Brahma wakes, the creator.'],
      [46.5, 'Brahma speaks, and the worlds are born: suns, stars, the wandering planets, and Bhumi, the earth.'],
      [57.5, 'Then the dark split in two. A pillar of fire, without beginning and without end.'],
      [67, 'From the fire rose Mahadeva, and the cosmos itself was his body.'],
      [77, 'He danced. With the drum of his dance, time began.'],
      [87, 'And at the first dawn, he gave his Trishul to the ocean of the worlds.']
    ];
    var TITLES = { 0: ['in the beginning', 'Shunya'], 1: ['the causal ocean', 'Karana Samudra'], 2: ['the preserver', 'Narayana'], 3: ['the creator', 'Brahma'], 5: ['lingodbhava', 'The Pillar of Fire'], 6: ['the destroyer', 'Mahadeva'] };
    // camera: [t0, t1, [pos path], [look path], fov0, fov1]
    var SHOTS = [
      [0, 10, [[0, 520, 2600], [0, 420, 2100], [0, 330, 1700]], [[0, 300, -2000], [0, 220, -2000]], 52, 48],
      [10, 21.5, [[900, 16, 1000], [620, 12, 700], [330, 18, 430]], [[-40, 30, 0], [-60, 50, 0]], 46, 42],
      [21.5, 34.5, [[520, 36, -80], [470, 80, 160], [330, 120, 360]], [[-10, 70, 40], [-12, 88, 80], [-16, 100, 110]], 30, 26],
      [34.5, 46.5, [[200, 120, 300], [150, 205, 290], [105, 252, 173]], [[-6, 80, 50], [6, 220, 60], [6, 248, 60]], 44, 38],
      [46.5, 57.5, [[105, 252, 173], [220, 380, 420], [700, 700, 900]], [[6, 248, 60], [-100, 400, -500], [-400, 520, -1500]], 38, 56],
      [57.5, 67, [[300, 150, 900], [220, 200, 700], [150, 250, 500]], [[0, 300, -1400], [0, 500, -1400], [0, 700, -1400]], 55, 60],
      [67, 77, [[0, 30, 200], [80, 40, -300], [160, 60, -620]], [[0, 160, -1350], [0, 320, -1350], [0, 420, -1350]], 58, 62],
      [77, 87, [[-420, 24, -560], [-120, 50, -720], [260, 90, -640]], [[0, 380, -1350], [0, 360, -1350], [0, 330, -1350]], 64, 58],
      [87, 97, [[0, 22, 560], [0, 34, 380], [0, 46, 260]], [[0, 420, -700], [0, 330, -700], [0, 300, -700]], 48, 42]
    ];
    SHOTS.forEach(function (s) { s.pos = new THREE.CatmullRomCurve3(s[2].map(function (p) { return new V3(p[0], p[1], p[2]); })); s.look = new THREE.CatmullRomCurve3(s[3].map(function (p) { return new V3(p[0], p[1], p[2]); })); });
    var CUTS = [10, 21.5, 34.5, 57.5, 67, 77, 87];
    var DUR = 97;
    var lineIdx = 0, lastBeat = 0, onDone = null, skipHold = 0, el = null, endT = 0;
    function ui() {
      el = document.createElement('div'); el.className = 'lg-cine';
      el.innerHTML = '<i class="bar t"></i><i class="bar b"></i><i class="dip"></i><div class="title"><small></small><b></b></div><div class="line"></div><div class="skip">hold <kbd>SPACE</kbd> to skip</div><div class="skipbar"><i></i></div>' +
        '<div class="end"><div class="neb"></div><div class="motes">' + new Array(28).join('<i></i>') + '</div><div class="inner"><i class="orn"></i><p>A big story is yet to unfold.</p><i class="orn b"></i></div><small class="cont">press <kbd>Enter</kbd> to begin</small></div>';
      el.querySelectorAll('.motes i').forEach(function (m) { m.style.left = (Math.random() * 100).toFixed(1) + '%'; m.style.animationDelay = (-Math.random() * 14).toFixed(2) + 's'; m.style.animationDuration = (10 + Math.random() * 9).toFixed(1) + 's'; m.style.setProperty('--s', (0.5 + Math.random() * 1.6).toFixed(2)); });
      document.body.appendChild(el);
    }
    function title(small, big) { var t = el.querySelector('.title'); t.querySelector('small').textContent = small; t.querySelector('b').textContent = big; t.classList.remove('on'); void t.offsetWidth; t.classList.add('on'); }
    function say(text) { var l = el.querySelector('.line'); l.classList.remove('on'); void l.offsetWidth; l.textContent = LG.fmt(text); l.classList.add('on'); }

    /* the sound of creation */
    function om(dur) { K.audio.tone(65.4, dur, { type: 'sine', vol: 0.22, attack: 3, bus: 'music' }); K.audio.tone(130.8, dur, { type: 'triangle', vol: 0.07, attack: 3.5, bus: 'music' }); K.audio.tone(196.2, dur * 0.8, { type: 'sine', vol: 0.045, attack: 4, bus: 'music' }); K.audio.tone(32.7, dur, { type: 'sine', vol: 0.18, attack: 4, bus: 'music' }); }
    function conch() { K.audio.tone(233, 3.4, { type: 'sawtooth', vol: 0.05, attack: 0.7, slide: 262, bus: 'music' }); K.audio.tone(466, 3.4, { type: 'triangle', vol: 0.035, attack: 0.9, slide: 524, bus: 'music' }); }
    function damaru(strong) { K.audio.noise(0.12, { vol: strong ? 0.38 : 0.24, freq: 220, slide: 60, type: 'lowpass' }); K.audio.tone(88, 0.26, { vol: strong ? 0.38 : 0.24, slide: 44 }); setTimeout(function () { K.audio.noise(0.1, { vol: 0.18, freq: 300, slide: 80 }); K.audio.tone(108, 0.18, { vol: 0.18, slide: 54 }); }, 150); }
    function swell() { K.audio.noise(5.5, { vol: 0.07, freq: 380, slide: 140, type: 'lowpass', bus: 'music' }); }
    function bell() { K.audio.tone(880, 2.6, { type: 'sine', vol: 0.05, bus: 'music' }); K.audio.tone(1318, 2.2, { type: 'sine', vol: 0.025, bus: 'music' }); }

    var saved = {}, nextSwell = 0;
    api.play = function (done) {
      build(); if (!el) ui();
      onDone = done; api._rt = 0; api.active = true; api.ending = false; api.t = 0; lineIdx = 0; lastBeat = 0; skipHold = 0; nextSwell = 10; api._boom = api._strike = api._splash = false;
      root.visible = true; el.classList.add('on'); el.classList.remove('ended'); el.querySelector('.end').classList.remove('ready');
      if (LG.world) LG.world.visible = false;
      saved.sky = look && look.sky ? look.sky.visible : null; if (look && look.sky) look.sky.visible = false;
      saved.fog = scene.fog; scene.fog = null;
      if (look) { saved.sun = look.sunLight ? look.sunLight.intensity : 0; if (look.sunLight) look.sunLight.intensity = 0; if (look.hemi) { saved.hemi = look.hemi.intensity; look.hemi.intensity = 0; } }
      saved.bg = ctx.stage.renderer.getClearColor(new C3()).getHex(); ctx.stage.renderer.setClearColor(0x000000, 1);
      saved.env = scene.environment; scene.environment = (LG.Env && LG.Env.cineEnv && LG.Env.cineEnv()) || (look && look.env) || saved.env;   // the original cut picked up the sky IBL ~1.5 s in (look re-bake); set it up front so it is compiled in the warm-up and never swaps mid-shot
      // no world shadows, ambient occlusion or sun shafts out in the void: they cost frames and show nothing here
      saved.smAuto = ctx.stage.renderer.shadowMap.autoUpdate; ctx.stage.renderer.shadowMap.autoUpdate = false;
      if (look) { saved.tier = look.tier; look.tier = 'low'; }
      saved.fov = cam.fov; saved.far = cam.far; saved.near = cam.near; cam.far = 20000; cam.near = 1; cam.updateProjectionMatrix();
      // a darker, deeper grade with a wide soft glow for the cosmos
      var gu = ctx.stage.grade.uniforms, bl = ctx.stage.bloom;
      saved.grade = { e: gu.uExposure.value, v: gu.uVignette.value, s: gu.uSat.value, c: gu.uContrast.value, g: gu.uGrain.value };
      gu.uExposure.value = 0.95; gu.uVignette.value = 0.55; gu.uSat.value = 1.14; gu.uContrast.value = 1.1; gu.uGrain.value = 0.022;
      if (bl) { saved.bloom = { s: bl.strength, r: bl.radius, t: bl.threshold }; bl.strength = 0.72; bl.radius = 0.7; bl.threshold = 0.72; }
      om(16);
      warm();
    };
    /* the freezes (Causal Ocean at 11 s, the lotus at 39 s, Mahadeva at 65 s): each movement's shaders were compiled
       and its meshes uploaded the first time they came into view, one shader at a time, mid-shot. Now, before the
       first frame of the void, every cosmic shader is compiled in parallel and every mesh and texture is uploaded
       once off-screen, while the screen holds black. The timeline waits for it, so nothing is skipped. */
    function warm() {
      api.warming = true; el.querySelector('.dip').style.opacity = 1; balanceLights();
      var R = ctx.stage.renderer, done = false;
      function upload() {
        var flip = [];
        root.traverse(function (o) { if (o.isLight) return; flip.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
        balanceLights();
        var vis = {}; scene.children.forEach(function (c) { if (c !== root && !c.isLight) { vis[c.uuid] = c.visible; c.visible = false; } });
        var rt = new THREE.WebGLRenderTarget(64, 64, { type: ctx.stage.composer.renderTarget1.texture.type });
        var prev = R.getRenderTarget();
        try { R.setRenderTarget(rt); R.render(scene, cam); } catch (e) { console.warn('[lg] cosmos upload', e); }
        R.setRenderTarget(prev); rt.dispose();
        scene.children.forEach(function (c) { if (vis[c.uuid] !== undefined) c.visible = vis[c.uuid]; });
        flip.forEach(function (f) { f[0].visible = f[1]; f[0].frustumCulled = f[2]; });
        balanceLights();
      }
      var waiting = false;
      function go() { if (done) return; done = true; if (waiting) { waiting = false; ctx.stage.busy = false; } preFinish(); try { upload(); } catch (e) { console.warn(e); } api.warming = false; api.warmMs = Math.round(performance.now() - t0); }
      var t0 = performance.now();
      // shaders already queued from the name screen (see precompile) are left to the driver: the usual step only queues
      // what is still missing, then (nothing drawn meanwhile, as during the usual step) both are waited for together
      function after() {
        if (done) return;
        if (prePoll()) return go();
        waiting = true; ctx.stage.busy = true;
        (function wait() { if (done) return; if (prePoll()) go(); else requestAnimationFrame(wait); })();
      }
      if (ctx.stage.prepare) {
        var pr; if (pre) pre.hold = true;
        try { pr = ctx.stage.prepare(null, { only: [root] }); } finally { if (pre) pre.hold = false; }
        pr.then(after, after);
      } else go();
      // never hold the cinematic longer than this (longer while name-screen shaders are still compiling: the page
      // keeps responding while it waits, where finishing early would block it until they are done anyway)
      setTimeout(go, pre && !pre.done ? 60000 : 8000);
    }
    /* performance only, the intro is unchanged: its ~40 shaders used to start compiling when Begin was pressed, holding
       the screen black (on Windows GPUs each one takes seconds). While the player is on the name screen they are now
       queued to the driver in the background (parallel compile: nothing waits on them and the title keeps drawing), set
       up exactly as the intro needs them (its lights, no fog, its kind of sky light), so three later finds the very same
       programs ready instead of building them. Nothing is drawn with them before they are complete. */
    var pre = null;
    api.precompile = function (skip) {
      if (pre || api.active || !ctx.stage.prepare) return;
      var R = ctx.stage.renderer, gl = R.getContext();
      if (!gl.getExtension('KHR_parallel_shader_compile')) { pre = { done: true }; return; }   // without it this would freeze the title screen: leave it to the intro's own warm-up
      var t0 = performance.now();
      build(); balanceLights(); var tb = performance.now();
      var progs = R.info.programs, before = progs.slice(), mats = [];
      var extra = [], tmp = new THREE.Scene(); tmp.fog = null; tmp.environment = (look && look.env) || scene.environment;
      var saved = { gpp: gl.getProgramParameter, check: R.debug.checkShaderErrors, vis: root.visible };
      var proxies = new Map(), swapped = new Map();
      function proxyOf(m) { var q = proxies.get(m); if (!q) { q = Object.create(m); q._listeners = {}; proxies.set(m, q); } return q; }
      try {
        R.debug.checkShaderErrors = false;
        gl.getProgramParameter = function (p, n) { return (n === 35718 || n === 35721) ? 0 : saved.gpp.call(gl, p, n); };
        root.visible = true;
        // a scene of its own holding the free-standing lights and the cosmos (nothing is re-parented), so the live
        // scene's light state is untouched and the title screen re-links nothing afterwards
        // plus what the intro's first frame draws outside the cosmos: things that are never frustum-culled (the intro
        // hides the world group, the sky and the heirs, passed in as skip; instanced sets the kit culls are empty there)
        scene.children.forEach(function (c) {
          if (c === root || c === LG.world || c.isLight || (look && c === look.sky) || (skip && skip.indexOf(c) >= 0)) return;
          c.traverseVisible(function (o) { if (o.material && (o.frustumCulled === false || (o.isInstancedMesh && o.userData.lgCull)) && !o.__cull && (o.isMesh || o.isPoints || o.isLine || o.isSprite)) extra.push(o); });
        });
        tmp.children = scene.children.filter(function (c) { return c.isLight; }).concat([root], extra);
        // compiled through stand-in materials (each inherits everything from its real material, so three builds the
        // very same programs, and finds them by key when the intro asks): the real materials keep the programs the
        // title draws with. Before, a title-screen draw could pick up an intro program still being compiled and wait
        // for it (25 s on an AMD laptop)
        tmp.children.forEach(function (c) { c.traverse(function (o) {
          var m = o.material; if (!m || swapped.has(o)) return;
          swapped.set(o, m); o.material = Array.isArray(m) ? m.map(proxyOf) : proxyOf(m);
        }); });
        R.compile(tmp, cam);
      } catch (e) { console.warn('[lg] cosmos precompile', e); }
      finally { swapped.forEach(function (m, o) { o.material = m; }); tmp.children = []; root.visible = saved.vis; gl.getProgramParameter = saved.gpp; R.debug.checkShaderErrors = saved.check; }
      function addMats(o) { var m = o.material; if (!m) return; (Array.isArray(m) ? m : [m]).forEach(function (x) { if (mats.indexOf(x) < 0) mats.push(x); }); }
      root.traverse(addMats); extra.forEach(function (o) { o.traverse(addMats); });
      var fresh = progs.filter(function (p) { return before.indexOf(p) < 0; });
      // three read each new program's uniform table while the driver was still compiling (empty): the first real use
      // reads it again for real (waiting for that one program, as three always does)
      fresh.forEach(function (p) {
        if (!p.program) return;
        var U = p.getUniforms(), real = false;
        p.getUniforms = function () { if (!real && !pre.hold) { real = true; var r = new U.constructor(gl, p.program); U.seq.length = 0; Array.prototype.push.apply(U.seq, r.seq); for (var k in r.map) U.map[k] = r.map[k]; } return U; };
      });
      pre = api.pre = { done: !fresh.length, fresh: fresh, mats: mats, proxies: proxies, check: saved.check, n: fresh.length, buildMs: Math.round(tb - t0), queuedMs: Math.round(performance.now() - t0), t0: t0 };
      if (!pre.done) (function poll() { if (pre.done) return; if (prePoll()) preFinish(); else setTimeout(poll, 250); })();
    };
    function prePoll() {
      if (!pre || pre.done) return true;
      var gl = ctx.stage.renderer.getContext();
      for (var i = 0; i < pre.fresh.length; i++) { var p = pre.fresh[i]; if (p.program && p.usedTimes > 0 && !gl.getProgramParameter(p.program, 0x91B1)) return false; }
      return true;
    }
    // the programs are built: give three their real tables (what it would have read itself) before any of them is drawn
    function preFinish() {
      if (!pre || pre.done) return; pre.done = true;
      var R = ctx.stage.renderer, gl = R.getContext(), props = R.properties;
      try {
        var live = pre.fresh.filter(function (p) { return p.program && p.usedTimes > 0; });
        live.forEach(function (p) {
          p.getUniforms();
          var A = p.getAttributes(), n = gl.getProgramParameter(p.program, 35721);
          for (var i = 0; i < n; i++) { var nm = gl.getActiveAttrib(p.program, i).name; A[nm] = gl.getAttribLocation(p.program, nm); }
          if (pre.check && gl.getProgramParameter(p.program, 35714) === false) console.error('THREE.WebGLProgram: shader error', p.name, gl.getProgramInfoLog(p.program));
        });
        var seqWithValue = live.length && live[0].getUniforms().constructor.seqWithValue;
        if (seqWithValue) pre.mats.forEach(function (m) {
          var mp = props.get(m);
          if (mp && mp.currentProgram && live.indexOf(mp.currentProgram) >= 0 && mp.uniforms) mp.uniformsList = seqWithValue(mp.currentProgram.getUniforms().seq, mp.uniforms);
        });
      } catch (e) { console.error('[lg] cosmos precompile finish', e); }
      pre.ms = Math.round(performance.now() - pre.t0);
    }
    function restore() {
      if (pre && pre.proxies) { pre.proxies.forEach(function (q) { q.dispatchEvent({ type: 'dispose' }); }); pre.proxies = null; }
      root.visible = false;
      if (LG.world) LG.world.visible = true;
      if (look && look.sky && saved.sky != null) look.sky.visible = saved.sky;
      if (look && look.sunLight) look.sunLight.intensity = saved.sun; if (look && look.hemi) look.hemi.intensity = saved.hemi;
      scene.fog = saved.fog;
      ctx.stage.renderer.setClearColor(saved.bg, 1); scene.environment = saved.env;
      ctx.stage.renderer.shadowMap.autoUpdate = saved.smAuto !== false; ctx.stage.renderer.shadowMap.needsUpdate = true;
      if (look && saved.tier) look.tier = saved.tier;
      cam.fov = saved.fov; cam.far = saved.far; cam.near = saved.near; cam.updateProjectionMatrix();
      var gu = ctx.stage.grade.uniforms, bl = ctx.stage.bloom;
      gu.uExposure.value = saved.grade.e; gu.uVignette.value = saved.grade.v; gu.uSat.value = saved.grade.s; gu.uContrast.value = saved.grade.c; gu.uGrain.value = saved.grade.g; gu.uFlash.value = 0;
      if (bl && saved.bloom) { bl.strength = saved.bloom.s; bl.radius = saved.bloom.r; bl.threshold = saved.bloom.t; }
    }
    /* the end of creation: the screen goes dark and the words appear */
    function toEnding() {
      if (api.ending) return;
      api.ending = true; endT = 0; root.visible = false;
      el.classList.add('ended');
      ctx.stage.grade.uniforms.uFlash.value = 0;
      om(12); setTimeout(bell, 1400);
    }
    api.finish = function () {
      if (!api.active) return;
      api.active = false; api.ending = false; el.classList.remove('on', 'ended');
      restore();
      var cb = onDone; onDone = null; if (cb) cb();
    };
    api.skip = function () { toEnding(); };

    function setPal(a, b, k) {
      var A = PAL[a], B = PAL[b], su = P.sky.userData.u, ou = P.ocean.userData.u;
      ['uCA', 'uCB', 'uCC'].forEach(function (n, i) { su[n].value.setRGB(A[i][0] + (B[i][0] - A[i][0]) * k, A[i][1] + (B[i][1] - A[i][1]) * k, A[i][2] + (B[i][2] - A[i][2]) * k); });
      ou.uCA.value.copy(su.uCA.value); ou.uCC.value.copy(su.uCC.value);
      su.uHor.value.copy(su.uCA.value).multiplyScalar(0.07).add(new C3().copy(su.uCC.value).multiplyScalar(0.03)); ou.uHor.value.copy(su.uHor.value);
    }

    var _a = new V3(), _l = new V3(), _w = new V3();
    api.update = function (dt, input) {
      if (!api.active || api.warming) return;
      // up to 0.1 s per frame so slower PCs keep the cinematic in real time with its music (was 0.05: slow motion below 20 fps)
      var now = performance.now() / 1000, rdt = Math.min(0.5, Math.max(dt, now - (api._rt || now))); api._rt = now; dt = Math.min(dt, 0.1);   // rdt: wall-clock time, so holding Space to skip takes 1.2 s even when frames are slow
      var keys = input && input.keys || {};
      if (api.ending) {
        endT += rdt;
        if (endT > 3.2) el.querySelector('.end').classList.add('ready');
        var hit = input && input.hit ? input.hit : function () { return false; };   // a quick tap counts even if it falls between two frames
        if (endT > 3.2 && (keys.Enter || keys.NumpadEnter || keys.Space || keys.KeyE || hit('Enter') || hit('NumpadEnter') || hit('Space') || hit('KeyE'))) api.finish();
        return;
      }
      var t = (api.t += dt); TIME.value = t;
      if (keys.Space) skipHold += rdt; else skipHold = Math.max(0, skipHold - rdt * 2);
      el.querySelector('.skipbar i').style.transform = 'scaleX(' + Math.min(1, skipHold / 1.2) + ')';
      if (skipHold > 1.2) { skipHold = 0; toEnding(); return; }
      // camera: smooth curves within a shot, a soft dip to black between shots
      var sh = SHOTS[SHOTS.length - 1];
      for (var i = 0; i < SHOTS.length; i++) if (t < SHOTS[i][1]) { sh = SHOTS[i]; break; }
      var k = LG.clamp((t - sh[0]) / (sh[1] - sh[0]), 0, 1), ke = k * k * (3 - 2 * k) * 0.7 + k * 0.3;
      sh.pos.getPoint(ke, _a); sh.look.getPoint(ke, _l);
      _a.x += Math.sin(t * 0.21) * 3 + Math.sin(t * 0.53) * 1.2; _a.y += Math.sin(t * 0.17) * 2.4 + Math.cos(t * 0.41) * 0.8;
      cam.position.copy(_a).add(O); cam.lookAt(_l.add(O));
      cam.rotateZ(Math.sin(t * 0.13) * 0.012);
      cam.fov = sh[4] + (sh[5] - sh[4]) * ke; cam.updateProjectionMatrix();
      var dip = 0; CUTS.forEach(function (c) { var d = Math.abs(t - c); if (d < 0.55) dip = Math.max(dip, 1 - d / 0.55); });
      dip = Math.max(dip, 1 - LG.smooth(0, 3.5, t));
      if (t > DUR - 2.5) dip = Math.max(dip, LG.smooth(DUR - 2.5, DUR - 0.3, t));
      el.querySelector('.dip').style.opacity = (dip * dip * (3 - 2 * dip)).toFixed(3);
      // narration and titles
      if (lineIdx < LINES.length && t > LINES[lineIdx][0]) {
        say(LINES[lineIdx][1]);
        if (TITLES[lineIdx]) title(TITLES[lineIdx][0], TITLES[lineIdx][1]);
        if (lineIdx === 2) conch(); if (lineIdx === 3) bell(); if (lineIdx === 4) om(16); if (lineIdx === 8) { conch(); om(14); }
        lineIdx++;
      }
      if (t > nextSwell && t < 66) { swell(); nextSwell = t + 5 + Math.random() * 2; }
      // the palette of the cosmos follows the story
      if (t < 12) setPal('void', 'vishnu', LG.smooth(6, 12, t));
      else if (t < 44) setPal('vishnu', 'brahma', LG.smooth(36, 44, t));
      else if (t < 60) setPal('brahma', 'shiva', LG.smooth(54, 60, t));
      else setPal('shiva', 'dawn', LG.smooth(86, 92, t));
      var su = P.sky.userData.u, ou = P.ocean.userData.u, dawn = LG.smooth(86, 93, t);
      su.uA.value = LG.smooth(0.5, 8, t) * (0.75 + 0.25 * LG.smooth(8, 14, t));
      su.uDawn.value = dawn; ou.uDawn.value = dawn;
      ou.uA.value = LG.smooth(8, 12.5, t); ou.uGlow.value = LG.smooth(10, 16, t) * (1 - LG.smooth(60, 66, t) * 0.4);
      // divine lights mirrored in the water: Narayana's gold, then Mahadeva's blue
      var vk = LG.smooth(14, 24, t) * (1 - LG.smooth(62, 70, t) * 0.6);
      ou.uL1.value.set(-60, 130, 0).add(O); ou.uL1c.value.setRGB(1.0, 0.78, 0.4).multiplyScalar(vk * 1.1);
      var shk = LG.smooth(58, 70, t) * (1 - dawn * 0.7);
      ou.uL2.value.set(0, 380, -1380).add(O); ou.uL2c.value.setRGB(t < 66 ? 1.0 : 0.45, t < 66 ? 0.55 : 0.8, t < 66 ? 0.2 : 1.0).multiplyScalar(shk * 1.2);
      su.uPulse.value *= Math.exp(-dt * 4);
      var bk = LG.smooth(1.5, 6, t) * (1 - LG.smooth(8.5, 10, t));
      P.bindu.material.opacity = bk * (0.75 + Math.sin(t * 2.1) * 0.25); P.bindu.scale.setScalar(40 + LG.smooth(1.5, 9, t) * 90 + Math.sin(t * 2.1) * 6);
      P.bindu2.material.opacity = bk * 0.22; P.bindu2.scale.setScalar(300 + t * 30);
      var vu = P.vortex.userData.u; vu.uK.value = LG.smooth(1.0, 9.6, t); vu.uA.value = LG.smooth(1.2, 4, t) * (1 - LG.smooth(9.2, 10.2, t)); vu.uPx.value = window.innerHeight / (2 * Math.tan(cam.fov * PI / 360)); P.vortex.visible = t < 10.5;
      P.flare.material.opacity = bk * (0.45 + Math.sin(t * 2.1) * 0.15) * LG.smooth(3, 7, t); P.flare.scale.set(900 + LG.smooth(3, 9.5, t) * 1500, 16 + Math.sin(t * 2.1) * 3, 1); P.flare.visible = t < 10.5;
      // embers, motes, mist
      P.embers.userData.u.uA.value = LG.smooth(10, 16, t) * (1 - LG.smooth(64, 70, t) * 0.5) + dawn * 0.4;
      P.embers.userData.u.uPx.value = window.innerHeight / (2 * Math.tan(cam.fov * PI / 360));
      P.motes.userData.u.uA.value = LG.smooth(22, 30, t) * (1 - LG.smooth(56, 62, t)); P.motes.userData.u.uPx.value = P.embers.userData.u.uPx.value;
      P.mist.forEach(function (m) { var d = m.userData; d.a += d.s * dt; m.position.x = Math.cos(d.a) * d.d; m.position.z = Math.sin(d.a) * d.d * 0.8; m.material.opacity = d.op * LG.smooth(9, 15, t) * (1 - dawn * 0.4); });
      // lights
      P.hemi.intensity = LG.smooth(10, 20, t) * 0.55; P.key.intensity = LG.smooth(14, 22, t) * 0.9 * (1 - LG.smooth(58, 66, t) * 0.6); P.rim.intensity = LG.smooth(12, 20, t) * 1.1;
      // Shesha rises from the dark water; the hoods sway; the eyes burn
      P.sheshaG.position.y = -230 + 230 * LG.easeOut(LG.smooth(12, 23, t)); P.sheshaG.visible = t > 11 && t < 57.5;
      P.shesha.heads.forEach(function (h, j) { h.rotation.x = Math.sin(t * 0.6 + j) * 0.05; h.rotation.y = Math.sin(t * 0.4 + j * 0.7) * 0.06; });
      P.shesha.hood.rotation.z = Math.sin(t * 0.3) * 0.03;
      if (P.chakra.userData.spin) P.chakra.userData.spin.rotation.z += dt * 5; else P.chakra.rotation.y += dt * 2;
      var V = P.vishnu;
      V.halo.scale.setScalar(1 + Math.sin(t * 1.1) * 0.04); V.halo.material.opacity = LG.smooth(20, 26, t) * 0.75;
      V.chest.rotation.x = Math.sin(t * 0.5) * 0.015;  // the breath of the Preserver
      P.vglow.material.opacity = vk * 0.09;
      V.faceGlows.forEach(function (f) { f.visible = t > 17; });
      P.lotuses.forEach(function (lo) { lo.position.y = 1 + Math.sin(t * 0.8 + lo.userData.ph) * 1.5; lo.rotation.y += dt * 0.05; lo.userData.glow.material.opacity = 0.5 * LG.smooth(16, 22, t); lo.visible = t > 9 && t < 57.5; });
      // universes rise like foam
      P.bubbles.forEach(function (b) {
        var d = b.userData, age = t - d.t0; b.visible = age > 0 && age < 16 && t < 37.5;
        if (!b.visible) return;
        b.position.set(d.x + Math.sin(age * 0.5 + d.ph) * 10, 10 + age * d.v, d.z + Math.cos(age * 0.4 + d.ph) * 10);
        b.scale.setScalar(d.r * LG.easeOut(LG.smooth(0, 3, age)));
        b.material.uniforms.uA.value = LG.smooth(0, 2, age) * (1 - LG.smooth(10, 16, age)) * (1 - LG.smooth(35, 37.5, t)) * 0.7;
      });
      // the lotus stalk grows from the navel and the flower opens; Brahma wakes
      var lk = LG.easeOut(LG.smooth(34, 39.5, t)), fk = LG.easeOut(LG.smooth(37.5, 42, t));
      P.stalk.scale.set(1, Math.max(0.001, lk), 1);
      P.lotus.scale.setScalar(Math.max(0.001, 26 * fk));
      var ok = LG.smooth(38.2, 44, t); P.lotus.userData.u.uOpen.value = ok;   // whorl by whorl, outer first; Brahma is revealed as the heart opens
      P.lotus.userData.stamens.scale.set(1, 0.3 + 0.7 * LG.easeOut(LG.smooth(40.5, 44.5, t)), 1);
      P.lotus.userData.glow.material.opacity = fk * 0.3;
      P.lotusLight.intensity = fk * 2.2 * (1 - LG.smooth(56, 62, t));
      P.pollen.userData.u.uA.value = LG.smooth(40.5, 43.5, t) * (1 - LG.smooth(55, 57.5, t)); P.pollen.userData.u.uPx.value = P.embers.userData.u.uPx.value; P.pollen.visible = t > 40 && t < 57.5;
      var B = P.brahma; B.root.visible = t > 39 && t < 66;
      if (B.root.visible) { B.pose(t > 46.5 && t < 55 ? 'cast' : 'sit', dt, { k: LG.smooth(46.5, 48, t) }); B.root.position.y = 240 + Math.sin(t * 0.8) * 0.8 - (1 - LG.easeOut(LG.smooth(39, 42, t))) * 12; B.halo.material.opacity = LG.smooth(40, 43, t) * 0.8; }
      P.yantra.material.opacity = LG.smooth(41, 45, t) * (1 - LG.smooth(49.5, 53, t)) * 0.5;
      P.yantra.scale.setScalar(30 + 240 * LG.easeOut(LG.smooth(41, 46, t))); P.yantra.rotation.z = t * 0.04;
      P.bglow.material.opacity = LG.smooth(39, 43, t) * (1 - LG.smooth(55, 60, t)) * 0.16;
      // creation: galaxies wheel into being, worlds take shape, Bhumi cools
      P.galaxies.forEach(function (g, j) { var gk = LG.smooth(46 + j * 1.4, 52 + j * 1.4, t) * (1 - dawn * 0.85); g.material.opacity = gk * 0.9; g.userData.core.material.opacity = gk * 0.3; g.rotation.y += dt * (0.04 + j * 0.015); g.scale.setScalar(0.25 + 0.75 * LG.easeOut(gk)); });
      var wk = LG.smooth(48, 54, t);
      P.worlds.forEach(function (w, j) { w.material.uniforms.uA.value = LG.smooth(48 + j, 54 + j, t) * (1 - dawn * 0.8); w.visible = w.material.uniforms.uA.value > 0.002; w.rotation.y += dt * 0.01; });
      P.ring.visible = wk > 0.002;
      P.ringM.uniforms.uA.value = wk * (1 - dawn * 0.8); P.rocks.visible = wk > 0.01 && dawn < 0.5; P.rocks.rotation.y += dt * 0.004;
      if (t > 46.5 && t < 54 && Math.random() < 0.5) ctx.fx.P.spawn(O.x + 6, O.y + 252, O.z + 60, (Math.random() - 0.3) * 140, (Math.random() + 0.1) * 90, (Math.random() - 0.75) * 180, Math.random() < 0.5 ? 0xffc890 : 0x9ab0ff, 4, 1.4, 0, 0.1);
      P.bhumi.scale.setScalar(Math.max(0.001, LG.easeOut(LG.smooth(50, 55, t))));
      P.bhumi.material.uniforms.uForm.value = LG.smooth(52, 57, t); P.bhumi.rotation.y += dt * 0.06;
      // the pillar of fire splits the dark
      var pk = LG.smooth(57.5, 59.5, t);
      P.pillar.material.uniforms.uA.value = pk * (1 - LG.smooth(72, 80, t) * 0.85) * (1 - dawn);
      P.pillarGlow.material.opacity = pk * 0.22 * (1 - LG.smooth(70, 78, t));
      var gu = ctx.stage.grade.uniforms;
      if (t > 57.5 && t < 58.4) { gu.uFlash.value = Math.max(gu.uFlash.value, (1 - (t - 57.5) / 0.9) * 0.22); }
      else gu.uFlash.value *= Math.exp(-dt * 5);
      if (t > 57.5 && !api._boom) { api._boom = true; ctx.fx.shake = 0.8; K.audio.thud(2); K.audio.noise(4.5, { vol: 0.42, freq: 600, slide: 50, bus: 'music' }); om(24); }
      // Mahadeva rises from the fire
      var Sh = P.shiva, sk = LG.smooth(66, 74, t), fade = 1 - LG.smooth(88, 92, t);
      Sh.root.visible = t > 65.5 && fade > 0.001;
      P.shGal.material.opacity = LG.smooth(68, 76, t) * 0.75 * (1 - dawn * 0.7); P.shGal.userData.core.material.opacity = LG.smooth(68, 76, t) * 0.18 * fade; P.shGal.rotation.z += dt * 0.03;
      P.feetClouds.forEach(function (c, j) { c.material.opacity = LG.smooth(66, 72, t) * 0.16 * fade; c.position.x += Math.sin(t * 0.2 + j) * dt * 8; });
      if (Sh.root.visible) {
        Sh.root.position.y = -460 + 300 * LG.easeOut(sk);
        Sh.root.traverse(function (m) { if (m.isMesh && m.material && m.material.userData.fadeable) m.material.opacity = fade; });
        Sh.on.value = 1; Sh.halo.material.opacity = LG.smooth(70, 74, t) * 0.6 * fade;
        P.fireRing.material.opacity = LG.smooth(72, 76, t) * fade * 0.9; P.fireRing.rotation.z += dt * 0.12;
        P.shivaLight.intensity = sk * 0.9 * fade;
        P.eye3.material.opacity = (0.6 + Math.sin(t * 2.2) * 0.3) * LG.smooth(70, 72, t) * fade;
        if (Sh.faceGlow) Sh.faceGlow.material.opacity = 0.9 * fade;
        var beat = t * 1.55, bp = beat % 1, phase = Math.floor(beat) % 4, landed = null;
        if (P.tand) landed = tandava(Sh, t, dt, beat);
        else {
        // the Tandava (primitive rig)
        Sh.pose('idle', dt, { rate: 6 });
        var tk = LG.ease(LG.smooth(76, 78.5, t)), lift = (phase % 2 ? 1 : 0.6) * tk;
        Sh.legL.thigh.rotation.set(-1.2 * lift, 0.3, 0.6 * lift); Sh.legL.shin.rotation.set(1.3 * lift, 0, 0);
        Sh.legR.thigh.rotation.set(0.1, 0, -0.1); Sh.legR.shin.rotation.set(0.35 * tk, 0, 0);
        Sh.hips.rotation.set(0, Math.sin(beat * PI * 0.5) * 0.25 * tk, Math.sin(beat * PI) * 0.06 * tk);
        Sh.hips.position.y = Sh.hipH - 0.12 * tk + Math.abs(Math.sin(beat * PI)) * 0.04 * tk;
        var rise = 1 - tk;   // before the dance: arms open wide, palms out, like the cosmos opening
        Sh.armR.upper.rotation.set(-2.4 * tk - 0.2 * rise, 0.2, -0.5 * tk - 0.9 * rise); Sh.armR.fore.rotation.set(-0.4 - 0.2 * rise, 0, 0);
        Sh.armL.upper.rotation.set(-1.0 * tk - 0.2 * rise, 0, 1.3 * tk + 0.9 * rise); Sh.armL.fore.rotation.set(-0.6 * tk + Math.sin(beat * PI) * 0.2 * tk - 0.2 * rise, 0, 0);
        Sh.arms2.R.rotation.set(-1.3 * tk - 0.6 * rise, 0, -1.6 * tk + Math.sin(beat * PI) * 0.15 * tk - 0.4 * rise); Sh.arms2.L.rotation.set(-0.4 * tk - 0.6 * rise, 0, 0.7 * tk + 0.4 * rise);
        Sh.head.rotation.set(0.05 + rise * 0.12, Math.sin(beat * 0.5) * 0.1 * tk, Math.sin(beat * PI) * 0.06 * tk);
        P.jata.forEach(function (j, n) { j.rotation.z = Math.sin(t * 1.6 + n * 0.5) * (0.12 + 0.25 * tk); j.rotation.x = -0.3 + Math.cos(t * 1.3 + n) * 0.15; j.scale.setScalar(1 + tk * 0.45); });
        }
        // the Ganga pours from his locks
        var gp = P.gangaPts.geometry.attributes.position, G = P.ganga;
        for (var gi = 0; gi < G.n; gi++) { var u = (G.ph[gi] + t * 0.18) % 1; P.gangaCurve.getPoint(u, _w); gp.setXYZ(gi, _w.x + G.off[gi * 2] * (1 + u * 3), _w.y, _w.z + G.off[gi * 2 + 1] * (1 + u * 3)); }
        gp.needsUpdate = true; P.gangaPts.material.opacity = 0.8 * LG.smooth(70, 74, t) * fade;
        // the drum of time: each beat sends a shockwave through the stars and over the ocean
        if (t > 78 && t < 88 && Math.floor(beat) !== lastBeat) {
          lastBeat = Math.floor(beat); damaru(phase === 0 || (landed && landed.mid));
          var ring = P.ringPool.filter(function (r) { return !r.visible; })[0];
          if (ring) { ring.visible = true; ring.material.opacity = 0.22; ring.scale.setScalar(60); ring.position.set(0, 330, -1350); ring.lookAt(cam.position.x - O.x, cam.position.y - O.y, cam.position.z - O.z); P.waves.push({ m: ring, t: 0 }); }
          su.uPulse.value = phase === 0 ? 0.5 : 0.25;
          if (phase === 0) { ou.uRip2.value.set(0, -1000, 0, 1); }
        }
      }
      ou.uRip2.value.z += dt; ou.uRip.value.z += dt;
      for (var w = P.waves.length - 1; w >= 0; w--) { var wv = P.waves[w]; wv.t += dt; wv.m.scale.setScalar(60 + wv.t * 1700); wv.m.material.opacity = 0.22 * (1 - wv.t / 2.4); if (wv.t > 2.4) { wv.m.visible = false; P.waves.splice(w, 1); } }
      // dawn: the Trishul descends into the Causal Ocean
      var T = P.trishul; T.visible = t > 86.5;
      P.sunLight.intensity = dawn * 2.2;
      if (T.visible) {
        var dk = LG.smooth(87, 91.5, t), dke = 1 - Math.pow(1 - dk, 2.2);
        T.position.set(0, 1500 - 1660 * dke, -700); T.rotation.y = Math.sin(t * 0.2) * 0.05; T.rotation.z = (1 - dke) * 0.05;
        P.sashes.forEach(function (s, j) { waveSash(s, t, 1.4 + (1 - dke) * 3, j * 1.7); });
        if (dk >= 1 && !api._splash) {
          api._splash = true; ou.uRip.value.set(0, -700, 0, 1.4); ctx.fx.shake = 1.0; K.audio.thud(2.4); K.audio.noise(3.5, { vol: 0.45, freq: 900, slide: 80, bus: 'music' });
          for (var sp = 0; sp < 260; sp++) { var a4 = Math.random() * PI * 2, v4 = 40 + Math.random() * 160; ctx.fx.P.spawn(O.x + Math.cos(a4) * 30, O.y + 2, O.z - 700 + Math.sin(a4) * 30, Math.cos(a4) * v4 * 0.6, 60 + Math.random() * 220, Math.sin(a4) * v4 * 0.6, Math.random() < 0.7 ? 0xfff0dc : 0xffb060, 2.6 + Math.random() * 1.4, 10 + Math.random() * 14, -120, 0.4); }
        }
        if (api._splash && t < 95 && Math.random() < 0.6) ctx.fx.P.spawn(O.x + (Math.random() - 0.5) * 60, O.y + 2, O.z - 700 + (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 30, 40 + Math.random() * 60, (Math.random() - 0.5) * 30, 0xfff4e4, 2, 6, -60, 0.5);
      }
      if (t > 87 && !api._strike) { api._strike = true; K.audio.noise(4, { vol: 0.12, freq: 2400, slide: 600, bus: 'music' }); }
      if (t >= DUR) toEnding();
      balanceLights();
    };
    /* Mahadeva's Ananda Tandava (lg/dance.js): the authored dance drives hips, spine, head, four arms with their mudras,
       and both legs through IK, on the drum's beat (u = 0 at beat 120, t 77.4 s). The locks of his hair fly out and
       follow the turns and landings on springs. Returns the step that landed this frame, if any. */
    var _ql = new THREE.Quaternion();
    function tandava(Sh, t, dt, beat) {
      var u = beat - 120, D = P.tand.pose(u), DN = LG.Dance, tri = P.trishulS;
      // at the cut into the dance he has planted the Trishul upright in the ocean beside him
      if (t >= 77 && tri.parent !== Sh.root) { Sh.root.add(tri); tri.position.set(-0.62, 0.46, -0.12); tri.rotation.set(0, 0.4, 0.04); }
      else if (t < 77 && tri.parent !== Sh.hand) { Sh.hand.add(tri); tri.position.copy(P.triHold.p); tri.rotation.copy(P.triHold.r); }
      Sh.pose('idle', dt, { rate: 6 });                                     // cloth chains and their wind
      Sh.hips.position.set(D.pel[0], D.pel[1], D.pel[2]);
      Sh.hips.rotation.set(0.04, D.yaw, D.roll);
      Sh.spine.rotation.set(D.sp[0], D.sp[1], D.sp[2] - D.roll * 0.6);
      Sh.chest.rotation.set(D.ch[0], D.ch[1], D.ch[2] - D.roll * 0.3);
      Sh.head.rotation.set(D.hd[0] + D.impact * 0.02, D.hd[1], D.hd[2]);
      DN.arm(Sh, Sh.armR, D.aR); DN.arm(Sh, Sh.armL, D.aL); DN.arm(Sh, Sh.alt.R, D.xR); DN.arm(Sh, Sh.alt.L, D.xL);
      DN.legIK(Sh, Sh.legL, D.fL.ankle, D.fL.pole, D.fL.yaw, D.fL.pitch);
      DN.legIK(Sh, Sh.legR, D.fR.ankle, D.fR.pole, D.fR.yaw, D.fR.pitch);
      // the damaru rattles on the beat
      var dm = Sh.alt.R.hand.children.filter(function (c) { return c.isMesh; })[0]; if (dm) dm.rotation.y = Math.sin(beat * PI * 2) * 0.5;
      // the locks: springs driven by the turn of the head and the landings; they fan out as the dance opens
      var hy = D.yaw + D.sp[1] + D.ch[1] + D.hd[1], hv = dt > 0 ? (hy - (P.lastHY == null ? hy : P.lastHY)) / dt : 0; P.lastHY = hy;
      P.jata.forEach(function (j, n) {
        var s = P.jataV[n], side = n / (P.jata.length - 1) - 0.5, tg = -hv * 0.22 + D.impact * 0.12 * (side < 0 ? -1 : 1);
        s.v += (-(s.x - tg) * 40 - s.v * 5) * Math.min(dt, 0.05); s.x += s.v * Math.min(dt, 0.05);
        var droop = (1 - LG.smooth(0.3, 0.9, D.flair)) * 1.25;            // at rest the locks fall down his back; the dance flings them out
        j.rotation.z = s.x - j.userData.side * droop + Math.sin(t * 1.6 + n * 0.5) * 0.08; j.rotation.x = -0.3 - droop * 0.25 + Math.cos(t * 1.3 + n) * 0.1 - D.impact * 0.05; j.scale.setScalar(0.85 + D.flair * 0.35);
      });
      var hit = null; P.tand.steps.forEach(function (st) { if (st.u1 > P.lastU && st.u1 <= u && st.u1 < 90) hit = st; }); P.lastU = u;
      if (hit && t > 78) { ctx.fx.shake = Math.max(ctx.fx.shake || 0, hit.mid ? 0.5 : 0.22); }
      return hit;
    }
    /* Each deity carries its own glow lights. When Narayana (11 s), Brahma on the lotus (39 s) or Mahadeva (65 s)
       appeared, the number of lights in view changed, and three.js rebuilds EVERY lit shader when that number changes:
       that was the long freeze at each of those moments. Stand-in lights (intensity 0) now fill in for any light
       that is hidden, so the count never changes and nothing is ever rebuilt mid-cinematic. Looks identical. */
    var LB = null;
    function balanceLights() {
      if (!built) return;
      if (!LB) {
        LB = { real: [], dum: {} };
        root.traverse(function (o) { if (o.isLight) LB.real.push(o); });
        LB.real.forEach(function (l) {
          var d = LB.dum[l.type] || (LB.dum[l.type] = []);
          var x = l.isPointLight ? new THREE.PointLight(0, 0, 1) : l.isSpotLight ? new THREE.SpotLight(0, 0, 1) : l.isHemisphereLight ? new THREE.HemisphereLight(0, 0, 0) : l.isDirectionalLight ? new THREE.DirectionalLight(0, 0) : null;
          if (!x) return; x.castShadow = false; x.visible = false; x.name = 'lg-light-standin'; root.add(x); d.push(x);
        });
      }
      var need = {};
      LB.real.forEach(function (l) { var o = l, v = true; while (o && o !== root) { if (!o.visible) { v = false; break; } o = o.parent; } if (!v) need[l.type] = (need[l.type] || 0) + 1; });
      for (var ty in LB.dum) { var n = need[ty] || 0; LB.dum[ty].forEach(function (x, i) { x.visible = i < n; }); }
    }
    return api;
  };
})();
