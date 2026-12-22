/* DIGITAL WILDS fx.js: atmosphere + particle FX.
   Two GPU-driven instanced billboard pools (soft "lit" blend + additive glow). Each particle is written ONCE when it is
   spawned (ring buffer, partial buffer upload); its whole life (drift, drag, gravity, wind, growth, fade, flutter,
   velocity streaks, flat water rings) is evaluated in the vertex shader, so a frame costs no CPU per live particle.
   Textures are painted on a canvas at load (4x4 atlas: puffs, glow, sparkle, streak, ring, flake, shard, droplet, ember,
   wisp, pollen, mist, fur tuft, leaf).
   Integration is read-only: this file watches window.DWDBG / DW state from a wrapper around stage.render and chains the
   existing callbacks (hunter.onHit, eco.onEvent, mon.onEvent, DW.weather.onStrike) without replacing them.
   Public API (kept stable for other files):
     DW.fx.burst(kind, pos, opt)  kind: 'bond' | 'calm' | 'feed' | 'snort' | 'dust' | 'stomp' | 'splash' | 'sparks' | 'blood' |
                                        'shards' | 'hit' | 'strike' | 'smoke' | 'embers' | 'breath' | 'step'
                                  opt: number (scale) or { scale, color, armour, dir:{x,z} }
     DW.fx.burst(vec3, n, speed, color, life, size, grav)  the old K.Particles signature still works (land.js builds it)
     DW.FX.stats()                debug counters */
(function () {
  'use strict';
  var DW = window.DW = window.DW || {};
  var V3 = window.THREE && THREE.Vector3;
  if (!V3) return;

  /* ---------------------------------------------------------------- texture atlas (4x4 tiles of 128px) */
  var TILE = { puff: 0, puff2: 1, glow: 2, star: 3, streak: 4, ring: 5, flake: 6, shard: 7, drop: 8, ember: 9, wisp: 10, pollen: 11, mist: 12, fur: 13, leaf: 14, clump: 15 };
  function hash(x, y) { var h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); }
  function vnoise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y) { return vnoise(x, y) * 0.5 + vnoise(x * 2.03, y * 2.03) * 0.25 + vnoise(x * 4.1, y * 4.1) * 0.15 + vnoise(x * 8.3, y * 8.3) * 0.1; }
  function ss(a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  function tileFn(id) {
    var shardPoly = [], sectorL = [];
    for (var i = 0; i < 6; i++) { shardPoly.push([Math.cos(i / 6 * 6.283 + hash(i, 3) * 0.6) * (0.45 + hash(i, 7) * 0.45), Math.sin(i / 6 * 6.283 + hash(i, 3) * 0.6) * (0.45 + hash(i, 7) * 0.45)]); sectorL.push(0.45 + hash(i, 11) * 0.55); }
    return function (u, v) {   // u,v in -1..1 (v grows downward); returns [lum, alpha]
      var r = Math.sqrt(u * u + v * v), n, d, a;
      switch (id) {
        case 0: case 15: case 1: {
          var sd = id * 5.3; n = fbm(u * 2.3 + sd, v * 2.3 - sd); d = r + (n - 0.5) * (id === 15 ? 0.4 : 0.6);
          a = ss(0.95, id === 15 ? 0.55 : 0.3, d) * (0.55 + 0.45 * n);
          if (id === 1) a *= ss(0.3, 0.62, fbm(u * 3.1 - 4.0, v * 3.1 + 2.0));
          var sh = fbm(u * 2.3 + sd - 0.12, v * 2.3 - sd - 0.12);   // self-shadow: lighter toward the sun-side top
          return [Math.min(1, 0.66 + 0.2 * (1 - (v + 1) / 2) + (n - sh) * 1.4 + 0.12 * n), a];
        }
        case 2: return [1, Math.exp(-r * r * 5.5) * ss(1, 0.8, r)];
        case 3: return [1, Math.min(1, Math.exp(-r * r * 16) + 0.9 * Math.max(Math.exp(-u * u * 500) * Math.exp(-Math.abs(v) * 3.6), Math.exp(-v * v * 500) * Math.exp(-Math.abs(u) * 3.6)) + 0.25 * Math.exp(-r * r * 4)) * ss(1, 0.85, r)];
        case 4: return [1, Math.exp(-u * u * 40) * Math.pow(Math.max(0, 1 - (v + 1) / 2), 1.4) * ss(-1, -0.8, v)];
        case 5: return [1, (Math.exp(-Math.pow((r - 0.72) / 0.06, 2)) * (0.75 + 0.25 * vnoise(Math.atan2(v, u) * 4 + 9, 1)) + 0.12 * Math.exp(-Math.pow((r - 0.5) / 0.12, 2))) * ss(1, 0.9, r)];
        case 6: return [1, ss(0.62, 0.05, r) * (0.8 + 0.2 * Math.cos(6 * Math.atan2(v, u)))];
        case 7: {   // irregular faceted shard: point in polygon, one lightness per facet
          var ang = Math.atan2(v, u), sec = Math.floor(((ang + Math.PI) / 6.2832) * 6) % 6, inside = true;
          for (var k = 0; k < 6; k++) { var p0 = shardPoly[k], p1 = shardPoly[(k + 1) % 6]; if ((p1[0] - p0[0]) * (v - p0[1]) - (p1[1] - p0[1]) * (u - p0[0]) < 0) { inside = false; break; } }
          return [sectorL[sec], inside ? 1 : 0];
        }
        case 8: return [0.7 + 0.3 * Math.exp(-((u + 0.22) * (u + 0.22) + (v + 0.25) * (v + 0.25)) * 18) + 0.15 * ss(0.3, 0.55, r), ss(0.62, 0.48, r)];
        case 9: return [1, Math.min(1, Math.exp(-r * r * 14) * 1.2 + 0.25 * Math.exp(-r * r * 3)) * ss(1, 0.8, r)];
        case 10: n = fbm(u * 2.5 + 3, v * 1.1); return [0.9 + 0.1 * n, Math.exp(-u * u * 5) * ss(1, 0.35, Math.abs(v)) * ss(0.3, 0.75, n)];
        case 11: return [1, Math.min(1, Math.exp(-r * r * 22) + 0.3 * Math.pow(Math.abs(Math.cos(Math.atan2(v, u) * 7)), 18) * ss(0.75, 0.15, r))];
        case 12: n = fbm(u * 1.6 + 7, v * 1.6); return [0.88 + 0.12 * n, Math.pow(ss(1.0, 0.0, r), 1.6) * (0.55 + 0.45 * n)];
        case 13: {   // a tuft of hair strands fanning from the root
          var dx = u, dy = 1 - v, dd = Math.sqrt(dx * dx + dy * dy), an = Math.atan2(dx, dy);
          n = fbm(u * 3, v * 3);
          return [0.75 + 0.25 * (1 - dd / 2), Math.pow(Math.abs(Math.cos(an * 15 + n * 3)), 5) * ss(1.7, 0.7, dd) * ss(0, 0.25, dd) * ss(0.7, 0.1, Math.abs(an))];
        }
        case 14: { var e = (u / 0.36) * (u / 0.36) + (v / 0.82) * (v / 0.82); return [0.72 + 0.2 * (u + 1) / 2 - 0.25 * Math.exp(-u * u * 900), ss(1, 0.8, e)]; }
      }
      return [1, 0];
    };
  }
  function buildAtlas() {
    var S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S * 4;
    var g = cv.getContext('2d'), img = g.createImageData(S * 4, S * 4), D = img.data;
    for (var t = 0; t < 16; t++) {
      var f = tileFn(t), ox = (t % 4) * S, oy = Math.floor(t / 4) * S;
      for (var y = 2; y < S - 2; y++) for (var x = 2; x < S - 2; x++) {
        var u = (x + 0.5) / S * 2 - 1, v = (y + 0.5) / S * 2 - 1, la = f(u * 1.06, v * 1.06), i = ((oy + y) * S * 4 + ox + x) * 4, l = Math.max(0, Math.min(1, la[0]));
        D[i] = D[i + 1] = D[i + 2] = Math.round(l * 255); D[i + 3] = Math.round(Math.max(0, Math.min(1, la[1])) * 255);
      }
    }
    g.putImageData(img, 0, 0);
    var tex = new THREE.CanvasTexture(cv); tex.flipY = false; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
    return tex;
  }

  /* ---------------------------------------------------------------- GPU pools */
  var VS = [
    'attribute vec4 iA, iB, iC, iD, iE;',
    'uniform float uTime; uniform vec2 uWind;',
    'varying vec2 vUv; varying vec3 vC; varying vec3 vWP; varying float vTile; varying float vA;',
    'void main(){',
    '  float age = uTime - iA.w, L = iB.w;',
    '  vUv = vec2(position.x + 0.5, 0.5 - position.y); vTile = iE.x; vC = iC.rgb; vA = 0.0; vWP = iA.xyz;',
    '  if (age < 0.0 || age > L) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }',
    '  float k = age / L, dr = iD.w;',
    '  float f = dr > 0.001 ? (1.0 - exp(-dr * age)) / dr : age;',
    '  vec3 w3 = vec3(uWind.x, 0.0, uWind.y) * iE.z;',
    '  vec3 p = iA.xyz + iB.xyz * f + w3 * age; p.y -= 0.5 * iD.z * age * age;',
    '  float h = fract(sin(iA.w * 12.9898 + iA.x * 78.233 + iA.z * 3.17) * 43758.5453);',
    '  float tile = iE.x, mode = iE.y;',
    '  if (abs(tile - 6.0) < 0.5 || abs(tile - 11.0) < 0.5 || abs(tile - 14.0) < 0.5) { p.x += sin(age * 1.7 + h * 6.28) * 0.3; p.z += cos(age * 1.3 + h * 4.0) * 0.3; p.y += sin(age * 2.3 + h * 9.0) * 0.08; }',
    '  float s = mix(iD.x, iD.y, 1.0 - (1.0 - k) * (1.0 - k));',
    '  float ang = h * 6.2832 + iE.w * age, cs = cos(ang), sn = sin(ang);',
    '  vec2 c = position.xy; vec4 mv;',
    '  if (mode < 0.5) {',
    '    mv = modelViewMatrix * vec4(p, 1.0);',
    '    s = min(s, max(0.05, -mv.z) * 0.5);',   // overdraw guard: a sprite never covers more than about a third of the view
    '    mv.xy += vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs) * s;',
    '  } else if (mode < 1.5) {',
    '    vec3 vel = iB.xyz * exp(-dr * age) + w3 - vec3(0.0, iD.z * age, 0.0);',
    '    mv = modelViewMatrix * vec4(p, 1.0);',
    '    vec2 vv = (modelViewMatrix * vec4(vel, 0.0)).xy; float len = length(vv);',
    '    vec2 dir = len > 1e-4 ? vv / len : vec2(0.0, 1.0), nrm = vec2(-dir.y, dir.x);',
    '    mv.xy += nrm * c.x * s + dir * (c.y - 0.5) * (s + len * iE.w);',
    '  } else {',
    '    vec3 q = p + vec3(c.x * cs - c.y * sn, 0.0, c.x * sn + c.y * cs) * s;',
    '    mv = modelViewMatrix * vec4(q, 1.0); p = q;',
    '  }',
    '  float a = abs(iC.a) * smoothstep(0.0, 0.07, k) * (1.0 - smoothstep(iC.a < 0.0 ? 0.15 : 0.45, 1.0, k)) * smoothstep(0.3, 1.4, -mv.z);',
    '  if (abs(tile - 9.0) < 0.5) a *= 0.6 + 0.4 * sin(age * 31.0 + h * 40.0);',
    '  vA = a; vWP = p;',
    '  gl_Position = projectionMatrix * mv;',
    '}'
  ].join('\n');
  function fragSrc(add) {
    return [
      'uniform sampler2D uMap; uniform vec3 uAmb, uSunC, uSunDir; uniform float uScat;',
      DW.ATMO_GLSL || 'uniform vec3 uAtmoSun, uAtmoSunCol, uAtmoFogCol; uniform float uAtmoD, uAtmoH; vec3 atmo(vec3 c, vec3 w){ return c; }',
      'float atmoF(vec3 wp){',
      '  vec3 d = wp - cameraPosition; float dist = length(d);',
      '  float h0 = max(cameraPosition.y, -10.0), h1 = max(wp.y, -10.0), dh = h1 - h0;',
      '  float integ = abs(dh) > 0.05 ? (exp(-uAtmoH*h0) - exp(-uAtmoH*h1)) / (uAtmoH*dh) : exp(-uAtmoH*h0);',
      '  return clamp(1.0 - exp(-uAtmoD*dist*integ), 0.0, 1.0); }',
      'varying vec2 vUv; varying vec3 vC; varying vec3 vWP; varying float vTile; varying float vA;',
      'void main(){',
      '  vec2 t = vec2(mod(vTile, 4.0), floor(vTile / 4.0));',
      '  vec4 tx = texture2D(uMap, (t + clamp(vUv, 0.01, 0.99)) * 0.25);',
      '  float a = tx.a * vA; if (a < 0.004) discard;',
      '  vec3 v = normalize(vWP - cameraPosition); float sc = pow(max(dot(v, uSunDir), 0.0), 6.0);',
      '  vec3 col = vC * tx.rgb;',
      add ? '  col *= (1.0 + sc * 3.0 * uScat) * (1.0 - atmoF(vWP)); gl_FragColor = vec4(col, a);'
          : '  col *= uAmb + uSunC * (0.55 + 1.8 * sc); gl_FragColor = vec4(atmo(col, vWP), a);',
      '}'
    ].join('\n');
  }
  var U = { uTime: { value: 0 }, uWind: { value: new THREE.Vector2(0.6, 0.3) }, uMap: { value: null }, uAmb: { value: new V3(0.5, 0.48, 0.45) }, uSunC: { value: new V3(0.6, 0.5, 0.4) }, uSunDir: { value: new V3(0.5, 0.5, -0.4).normalize() }, uScat: { value: 1 } };
  function Pool(scene, N, add, order) {
    var g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    var A = {}, AT = {};
    ['iA', 'iB', 'iC', 'iD', 'iE'].forEach(function (n) { A[n] = new Float32Array(N * 4); var at = new THREE.InstancedBufferAttribute(A[n], 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, at); AT[n] = at; });
    for (var i = 0; i < N; i++) { A.iA[i * 4 + 3] = -1e6; A.iB[i * 4 + 3] = 0.001; }
    g.instanceCount = N;
    var uni = {}; Object.keys(U).forEach(function (k) { uni[k] = U[k]; }); if (DW.atmoU) Object.keys(DW.atmoU).forEach(function (k) { uni[k] = DW.atmoU[k]; });
    else { uni.uAtmoSun = { value: new V3(0, 1, 0) }; uni.uAtmoSunCol = { value: new V3() }; uni.uAtmoFogCol = { value: new V3() }; uni.uAtmoD = { value: 0 }; uni.uAtmoH = { value: 0.01 }; }
    var mat = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: VS, fragmentShader: fragSrc(add), transparent: true, depthWrite: false, depthTest: true,
      blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false });
    var mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.name = add ? 'dw-fx-glow' : 'dw-fx-soft';
    scene.add(mesh);
    var P = { N: N, mesh: mesh, next: 0, lo: -1, hi: -1, until: 0, spawned: 0,
      put: function (x, y, z, vx, vy, vz, col, br, al, life, s0, s1, gr, dr, tile, mode, wind, spin, t0) {
        var j = P.next; P.next = (j + 1) % N; var o = j * 4;
        A.iA[o] = x; A.iA[o + 1] = y; A.iA[o + 2] = z; A.iA[o + 3] = t0;
        A.iB[o] = vx; A.iB[o + 1] = vy; A.iB[o + 2] = vz; A.iB[o + 3] = life;
        A.iC[o] = ((col >> 16) & 255) / 255 * br; A.iC[o + 1] = ((col >> 8) & 255) / 255 * br; A.iC[o + 2] = (col & 255) / 255 * br; A.iC[o + 3] = al;
        A.iD[o] = s0; A.iD[o + 1] = s1; A.iD[o + 2] = gr; A.iD[o + 3] = dr;
        A.iE[o] = tile; A.iE[o + 1] = mode; A.iE[o + 2] = wind; A.iE[o + 3] = spin;
        if (P.lo < 0) P.lo = P.hi = j; else { if (j < P.lo) P.lo = j; if (j > P.hi) P.hi = j; }
        if (t0 + life > P.until) P.until = t0 + life;
        P.spawned++;
      },
      flush: function (now) {
        if (P.lo >= 0) {
          var off = P.lo * 4, cnt = (P.hi - P.lo + 1) * 4;
          for (var n in AT) { AT[n].updateRange.offset = off; AT[n].updateRange.count = cnt; AT[n].needsUpdate = true; }
          P.lo = P.hi = -1;
        }
        mesh.visible = now < P.until;
      },
      dispose: function () { scene.remove(mesh); g.dispose(); mat.dispose(); }
    };
    return P;
  }

  /* ---------------------------------------------------------------- state */
  var FX = DW.FX = { on: true, M: 1, Mk: 1, now: 0, soft: null, glow: null, ready: false, err: null, counts: {} };
  var soft, glow, scene = null, camera = null, frustum = new THREE.Frustum(), projM = new THREE.Matrix4(), sph = new THREE.Sphere(new V3(), 1);
  var tmp = new V3(), tmp2 = new V3(), rnd = Math.random, lastBond = { t: -99, x: 0, z: 0 };
  function R(a, b) { return a + (b - a) * rnd(); }
  function nInt(x) { var n = Math.floor(x); return n + (rnd() < x - n ? 1 : 0); }
  var DUST = { steppe: 0xc4a274, glasswood: 0x6e6a52, rimefang: 0xf2f5fa, rustbloom: 0xc08458, emberfault: 0x4a423c, saltglare: 0xeee8e0, ossuary: 0xd4c098, driftstone: 0x948a80, mirelight: 0x504a36 };
  var DRY = { steppe: 1, glasswood: 0.2, rimefang: 0.8, rustbloom: 1, emberfault: 0.8, saltglare: 0.9, ossuary: 1, driftstone: 0.45, mirelight: 0.12 };
  function biomeId(x, z) { var B = DW.BIOMES && DW.biomeAt ? DW.BIOMES[DW.biomeAt(x, z)] : null; return B ? B.id : 'steppe'; }
  function vis(x, y, z, r) { sph.center.set(x, y, z); sph.radius = r; return frustum.intersectsSphere(sph); }
  function shade(c, k) { var r = Math.min(255, ((c >> 16) & 255) * k) | 0, g = Math.min(255, ((c >> 8) & 255) * k) | 0, b = Math.min(255, (c & 255) * k) | 0; return (r << 16) | (g << 8) | b; }
  function inWater(x, z) { return DW.height && DW.WATER != null && DW.height(x, z) < DW.WATER - 0.15; }
  function gnd(x, z) { return DW.ground ? DW.ground(x, z) : 0; }

  // pool helpers ------------------------------------------------------------
  // puff(x,y,z, vx,vy,vz, col, alpha, life, s0, s1, drag, wind, tile, grav, delay)
  function puff(x, y, z, vx, vy, vz, col, al, life, s0, s1, dr, wind, tile, gr, delay) { soft.put(x, y, z, vx, vy, vz, col, 1, al, life, s0, s1, gr || 0, dr == null ? 1.2 : dr, tile == null ? (rnd() < 0.5 ? 0 : 1) : tile, 0, wind == null ? 0.5 : wind, R(-0.4, 0.4), FX.now + (delay || 0)); }
  function glowP(x, y, z, vx, vy, vz, col, br, al, life, s0, s1, gr, dr, tile, mode, wind, spin, delay) { glow.put(x, y, z, vx, vy, vz, col, br, al, life, s0, s1, gr || 0, dr == null ? 1 : dr, tile, mode || 0, wind || 0, spin || 0, FX.now + (delay || 0)); }
  function softP(x, y, z, vx, vy, vz, col, al, life, s0, s1, gr, dr, tile, mode, wind, spin, delay) { soft.put(x, y, z, vx, vy, vz, col, 1, al, life, s0, s1, gr || 0, dr == null ? 1 : dr, tile, mode || 0, wind || 0, spin || 0, FX.now + (delay || 0)); }
  function ring(x, y, z, col, al, life, s0, s1, delay, add) { (add ? glow : soft).put(x, y, z, 0, 0, 0, col, add ? 1.4 : 1, al, life, s0, s1, 0, 0, TILE.ring, 2, 0, 0, FX.now + (delay || 0)); }

  /* ---------------------------------------------------------------- kinds (DW.fx.burst(kind, pos, opt)) */
  function P3(p) { if (!p) return null; if (Array.isArray(p)) return tmp2.set(+p[0] || 0, +p[1] || 0, +p[2] || 0); return tmp2.set(+p.x || 0, +p.y || 0, +p.z || 0); }
  var KINDS = {
    bond: function (x, y, z, s, o) {   // a creature accepting you: warm motes spiral up, a soft breath of light, a few drifting seed-leaves
      if (!o.force && FX.now - lastBond.t < 1.5 && Math.abs(lastBond.x - x) + Math.abs(lastBond.z - z) < 3 * s + 2) return;   // the 'tamed' event and tame.js may both ask
      lastBond.t = FX.now; lastBond.x = x; lastBond.z = z;
      var c = o.color || 0xffd98a;
      for (var i = 0; i < 26; i++) { var a = i / 26 * 6.283 * 2, r = R(0.3, 0.9) * s; glowP(x + Math.cos(a) * r, y + R(-0.3, 0.4) * s, z + Math.sin(a) * r, -Math.sin(a) * 1.2 * s, R(0.8, 2.0) * s, Math.cos(a) * 1.2 * s, i % 3 ? c : 0xfff4d8, 1.6, 0.9, R(1.4, 2.4), 0.12 * s, 0.03 * s, -0.25, 1.4, i % 2 ? TILE.star : TILE.glow, 0, 0.2, 0, i * 0.03); }
      for (i = 0; i < 6; i++) { var a2 = rnd() * 6.283; puff(x + Math.cos(a2) * 0.3 * s, y, z + Math.sin(a2) * 0.3 * s, Math.cos(a2) * 1.4 * s, 0.5 * s, Math.sin(a2) * 1.4 * s, 0xfff2dc, 0.28, 1.6, 0.4 * s, 1.6 * s, 2.2, 0.3, TILE.mist); }
      for (i = 0; i < 7; i++) softP(x + R(-0.5, 0.5) * s, y + R(0.2, 0.8) * s, z + R(-0.5, 0.5) * s, R(-0.8, 0.8), R(0.6, 1.4), R(-0.8, 0.8), rnd() < 0.5 ? 0x9ab858 : 0xd8b860, 0.95, R(2.4, 3.4), 0.12 * s, 0.1 * s, 0.6, 1.2, TILE.leaf, 0, 0.6, R(-3, 3));
      ring(x, gnd(x, z) + 0.06, z, 0xffe6b0, 0.35, 1.2, 0.3 * s, 2.6 * s, 0, true);
    },
    calm: function (x, y, z, s) { for (var i = 0; i < 10; i++) glowP(x + R(-0.4, 0.4) * s, y + R(0, 0.5) * s, z + R(-0.4, 0.4) * s, R(-0.3, 0.3), R(0.4, 1.0), R(-0.3, 0.3), 0xbfe0ff, 1.2, 0.7, R(1.2, 2), 0.1 * s, 0.04 * s, -0.1, 1, TILE.glow); },
    feed: function (x, y, z, s) {
      for (var i = 0; i < 10; i++) softP(x, y, z, R(-1.2, 1.2) * s, R(1, 2.6) * s, R(-1.2, 1.2) * s, rnd() < 0.5 ? 0x7a5a32 : 0x9a8a48, 0.95, R(0.6, 1.0), 0.05 * s, 0.04 * s, 9.8, 0.5, TILE.drop, 0, 0, 0);
      KINDS.dust(x, gnd(x, z) + 0.1, z, 0.35 * s, {});
    },
    snort: function (x, y, z, s, o) { var d = o.dir || { x: 0, z: 1 }; for (var i = 0; i < 4; i++) puff(x, y, z, d.x * R(1.5, 3) * s + R(-0.4, 0.4), R(-0.2, 0.4), d.z * R(1.5, 3) * s + R(-0.4, 0.4), o.color || 0xe8e4dc, 0.3, R(0.8, 1.3), 0.08 * s, 0.6 * s, 2.5, 0.3, TILE.mist); },
    dust: function (x, y, z, s, o) {
      var c = o.color || DUST[biomeId(x, z)] || 0xc4a274, n = Math.max(3, Math.round(8 * Math.min(2.5, s) * FX.Mk));
      for (var i = 0; i < n; i++) { var a = rnd() * 6.283, v = R(0.6, 2.2) * s; puff(x + Math.cos(a) * 0.4 * s, y + R(0, 0.4) * s, z + Math.sin(a) * 0.4 * s, Math.cos(a) * v, R(0.3, 1.2) * s, Math.sin(a) * v, shade(c, R(0.88, 1.08)), 0.42, R(2.2, 3.6), 0.6 * s, R(2.2, 3.2) * s, 1.5, 0.6); }
    },
    stomp: function (x, y, z, s, o) {
      if (inWater(x, z)) return KINDS.splash(x, DW.WATER, z, s, o);
      var c = o.color || DUST[biomeId(x, z)] || 0xc4a274, gy = gnd(x, z), n = Math.max(4, Math.round(12 * Math.min(2.5, s) * FX.Mk));
      for (var i = 0; i < n; i++) { var a = i / n * 6.283 + R(-0.2, 0.2), v = R(2.5, 4.5) * s; puff(x + Math.cos(a) * 0.5 * s, gy + 0.25 * s, z + Math.sin(a) * 0.5 * s, Math.cos(a) * v, R(0.2, 0.9) * s, Math.sin(a) * v, shade(c, R(0.85, 1.05)), 0.5, R(2.0, 3.2), 0.5 * s, R(1.6, 2.6) * s, 2.2, 0.5, TILE.clump); }
      for (i = 0; i < Math.round(6 * FX.Mk) + 2; i++) softP(x, gy + 0.2, z, R(-3, 3) * s, R(2, 5) * s, R(-3, 3) * s, shade(c, 0.55), 1, R(0.5, 0.9), 0.06 * s, 0.05 * s, 14, 0.4, TILE.shard, 0, 0, R(-8, 8));
    },
    splash: function (x, y, z, s) {
      var wy = DW.WATER != null ? DW.WATER + 0.05 : y;
      for (var i = 0; i < Math.round(14 * Math.min(2, s) * FX.Mk) + 3; i++) { var a = rnd() * 6.283, v = R(0.5, 2.0) * s; softP(x + Math.cos(a) * 0.3 * s, wy, z + Math.sin(a) * 0.3 * s, Math.cos(a) * v, R(2.5, 5.5) * Math.sqrt(s), Math.sin(a) * v, 0xe4eef2, 0.75, R(0.6, 1.0), 0.07 * s, 0.05 * s, 11, 0.3, TILE.drop, 1, 0, 0.02); }
      ring(x, wy, z, 0xe8f2f6, 0.55, 1.3, 0.3 * s, 2.4 * s, 0); ring(x, wy, z, 0xe8f2f6, 0.4, 1.6, 0.2 * s, 1.6 * s, 0.25);
      puff(x, wy + 0.3 * s, z, 0, 0.8, 0, 0xf2f6f8, 0.22, 0.9, 0.4 * s, 1.4 * s, 2, 0.3, TILE.mist);
    },
    sparks: function (x, y, z, s, o) {
      var n = Math.round(18 * Math.min(2, s) * FX.Mk) + 4, d = o.dir;
      for (var i = 0; i < n; i++) { var vx = R(-6, 6) * s + (d ? d.x * 5 : 0), vz = R(-6, 6) * s + (d ? d.z * 5 : 0); glowP(x, y, z, vx, R(1, 7) * s, vz, rnd() < 0.3 ? 0xfff0c8 : o.color || 0xffa850, 2.4, 1, R(0.25, 0.6), 0.035, 0.02, 14, 1.2, TILE.glow, 1, 0, 0.035); }
      glowP(x, y, z, 0, 0, 0, 0xffd8a0, 1.1, 0.8, 0.1, 0.35 * s, 0.7 * s, 0, 0, TILE.star, 0, 0, 0);   // brief contact flash (kept small: additive white reads as a blob)
    },
    blood: function (x, y, z, s, o) {   // a muted, dark spray mist (not cartoon red)
      var c = o.color || 0x4a1410, d = o.dir || { x: 0, z: 0 };
      for (var i = 0; i < Math.round(7 * FX.Mk) + 2; i++) puff(x, y, z, d.x * 2 + R(-1.2, 1.2), R(-0.2, 0.8), d.z * 2 + R(-1.2, 1.2), shade(c, R(0.8, 1.2)), 0.5, R(0.5, 0.9), 0.1 * s, R(0.5, 0.9) * s, 3, 0.1, TILE.mist, 1.2);
      for (i = 0; i < Math.round(6 * FX.Mk) + 2; i++) softP(x, y, z, d.x * 3 + R(-2, 2), R(0.5, 3), d.z * 3 + R(-2, 2), shade(c, 0.8), 0.9, R(0.4, 0.7), 0.04 * s, 0.03 * s, 11, 0.5, TILE.drop, 1, 0, 0.02);
    },
    fur: function (x, y, z, s, o) { for (var i = 0; i < Math.round(5 * FX.Mk) + 2; i++) softP(x, y, z, R(-1.5, 1.5), R(0.5, 2), R(-1.5, 1.5), o.color || 0x7a5434, 0.95, R(1.0, 1.8), 0.14 * s, 0.12 * s, 2.5, 1.5, TILE.fur, 0, 0.6, R(-4, 4)); },
    shards: function (x, y, z, s, o) {
      var c = o.color || 0x5a5654;
      for (var i = 0; i < Math.round(10 * FX.Mk) + 3; i++) softP(x, y, z, R(-4, 4) * s, R(1.5, 5) * s, R(-4, 4) * s, shade(c, R(0.8, 1.3)), 1, R(0.6, 1.1), R(0.06, 0.16) * s, 0.06 * s, 13, 0.4, TILE.shard, 0, 0, R(-12, 12));
      puff(x, y, z, 0, 0.4, 0, shade(c, 1.4), 0.3, 0.8, 0.2 * s, 1.0 * s, 2, 0.2, TILE.puff);
    },
    hit: function (x, y, z, s, o) {   // auto: armour throws sparks + chips, hide sprays mist + hair
      if (o.armour) { KINDS.sparks(x, y, z, s, o); if (rnd() < 0.7) KINDS.shards(x, y, z, s * 0.7, { color: o.shardColor || 0x4e4a48 }); }
      else { KINDS.blood(x, y, z, s, o); if (o.furColor) KINDS.fur(x, y, z, s, { color: o.furColor }); }
    },
    strike: function (x, y, z, s) {
      var gy = gnd(x, z), c = DUST[biomeId(x, z)] || 0xc4a274;
      ring(x, gy + 0.08, z, 0xc8b8ff, 0.9, 0.8, 0.5, 8 * s, 0, true);
      ring(x, gy + 0.08, z, 0xfff0ff, 0.7, 0.4, 0.3, 4 * s, 0, true);
      glowP(x, gy + 1, z, 0, 0, 0, 0xe8e0ff, 2.4, 1, 0.35, 2.5 * s, 5 * s, 0, 0, TILE.glow, 0, 0, 0);
      for (var j = 0; j < 4; j++) glowP(x + R(-0.4, 0.4), gy + 0.2, z + R(-0.4, 0.4), R(-0.3, 0.3), R(0.2, 0.6), R(-0.3, 0.3), 0xffb070, 1.6, 0.8, R(1.2, 2), 0.25, 0.1, 0, 1, TILE.ember, 0, 0.2, 0, 0.1);   // scorched ground glows a moment
      for (var i = 0; i < Math.round(26 * FX.Mk) + 6; i++) glowP(x, gy + 0.3, z, R(-9, 9), R(3, 11), R(-9, 9), rnd() < 0.5 ? 0xd8c8ff : 0xfff2d0, 2.6, 1, R(0.3, 0.8), 0.04, 0.02, 16, 1, TILE.glow, 1, 0, 0.03);
      KINDS.stomp(x, gy, z, 1.6 * s, { color: c });
      for (i = 0; i < 5; i++) puff(x + R(-1, 1), gy + 0.5, z + R(-1, 1), R(-0.6, 0.6), R(1.2, 2.4), R(-0.6, 0.6), 0x3c3836, 0.4, R(3, 5), 0.8, R(3, 5), 0.6, 1, TILE.puff, -0.1, 0.1 + i * 0.08);
    },
    smoke: function (x, y, z, s, o) { for (var i = 0; i < 5; i++) puff(x + R(-0.3, 0.3) * s, y, z + R(-0.3, 0.3) * s, R(-0.3, 0.3), R(1, 2) * s, R(-0.3, 0.3), o.color || 0x3c3836, 0.35, R(3, 5), 0.5 * s, R(2.5, 4) * s, 0.5, 1, TILE.puff, -0.1, i * 0.1); },
    embers: function (x, y, z, s) { for (var i = 0; i < Math.round(12 * FX.Mk) + 3; i++) glowP(x + R(-0.5, 0.5) * s, y, z + R(-0.5, 0.5) * s, R(-1, 1), R(1.5, 4) * s, R(-1, 1), rnd() < 0.5 ? 0xff7a2a : 0xffb050, 2.6, 1, R(1, 2.2), 0.05, 0.03, -0.4, 0.6, TILE.ember, 1, 0.5, 0.05); },
    breath: function (x, y, z, s, o) { var d = o.dir || { x: 0, z: 1 }; for (var i = 0; i < 3; i++) puff(x, y, z, d.x * R(0.5, 0.9) * s, R(0.05, 0.3), d.z * R(0.5, 0.9) * s, 0xf2f5f8, 0.3, R(1.3, 2.0), 0.07 * s, R(0.45, 0.7) * s, 1.8, 0.3, TILE.mist, -0.05, i * 0.09); },
    step: function (x, y, z, s, o) {
      if (inWater(x, z)) { ring(x, DW.WATER + 0.04, z, 0xe8f2f6, 0.45, 1.1, 0.15 * s, 1.3 * s, 0); for (var j = 0; j < 3; j++) softP(x, DW.WATER + 0.05, z, R(-0.8, 0.8), R(1.5, 2.8), R(-0.8, 0.8), 0xe4eef2, 0.7, 0.5, 0.05 * s, 0.04 * s, 10, 0.3, TILE.drop, 1, 0, 0.02); return; }
      var id = biomeId(x, z), c = o.color || DUST[id] || 0xc4a274, dry = DRY[id] == null ? 1 : DRY[id], d = o.dir || { x: 0, z: 0 };
      if (rnd() > 0.25 + dry * 0.75) return;
      var np = 2 + (s > 1 ? 1 : 0) + (s > 1.6 ? 1 : 0), al = Math.min(0.5, 0.36 + 0.06 * s) * (0.4 + dry * 0.6);
      for (var i = 0; i < np; i++) puff(x + R(-0.12, 0.12) * s, y + 0.1, z + R(-0.12, 0.12) * s, -d.x * R(0.4, 1.1) + R(-0.5, 0.5), R(0.2, 0.7) * s, -d.z * R(0.4, 1.1) + R(-0.5, 0.5), shade(c, R(0.92, 1.12)), al, R(1.2, 2.0), 0.2 * s, R(0.75, 1.25) * s, 2.0, 0.6, i ? TILE.clump : TILE.puff);
      if (s > 1.4 && dry > 0.5) for (i = 0; i < 2; i++) softP(x, y + 0.1, z, R(-1.2, 1.2) - d.x, R(1.2, 2.4), R(-1.2, 1.2) - d.z, shade(c, 0.6), 1, R(0.4, 0.7), 0.035 * s, 0.03 * s, 12, 0.4, TILE.shard, 0, 0, R(-8, 8));   // kicked grit on sprints, dodges, landings
    }
  };
  KINDS.tame = KINDS.bond; KINDS.accept = KINDS.bond; KINDS.water = KINDS.splash; KINDS.impact = KINDS.stomp;
  function burstKind(kind, pos, opt) {
    try {
      if (!FX.ready || !FX.on) return false;
      var f = KINDS[kind]; var p = P3(pos); if (!f || !p) return false;
      var o = typeof opt === 'number' ? { scale: opt } : (opt || {}), s = o.scale == null ? 1 : Math.max(0.05, Math.min(12, +o.scale || 1));
      f(p.x, p.y, p.z, s, o); FX.counts[kind] = (FX.counts[kind] || 0) + 1;
      return true;
    } catch (e) { note(e); return false; }
  }
  FX.burst = burstKind; FX.kinds = Object.keys(KINDS);

  /* ---------------------------------------------------------------- DW.fx: keep land.js's K.Particles, make burst polymorphic */
  var baseFx = null;
  var stub = { spawn: function () { }, update: function () { }, burst: function (a, b, c) { if (typeof a === 'string') return burstKind(a, b, c); }, kind: burstKind, mesh: null };
  function wrapFx(P) {
    if (!P || P.__dwfx) return P;
    var old = P.burst;
    P.burst = function (a, b, c) { if (typeof a === 'string') return burstKind(a, b, c); return old ? old.apply(P, arguments) : undefined; };
    P.kind = burstKind; P.__dwfx = true;
    return P;
  }
  try {
    var pre = DW.fx;
    Object.defineProperty(DW, 'fx', { configurable: true, enumerable: true, get: function () { return baseFx || stub; }, set: function (v) { baseFx = wrapFx(v); } });
    if (pre) DW.fx = pre;
  } catch (e) { DW.fx = DW.fx || stub; }

  /* ---------------------------------------------------------------- hooks into game callbacks (chained, never replaced) */
  // chain(obj,key,fn): wrap obj[key] so the game's handler runs first, then ours. Re-checked every second: if another file later
  // REPLACES the handler (not wraps), we wrap again; a per-call de-dupe (same args in the same frame) keeps a doubly wrapped
  // chain from firing an effect twice.
  function chain(obj, key, fn) {
    if (!obj || (typeof obj !== 'object' && typeof obj !== 'function')) return;
    var sk = '__dwfx_' + key, cur = obj[key];
    if (obj[sk] && obj[sk] === cur) return;
    var last = { a: null, b: null, t: -1 };
    var w = function () {
      var r = cur ? cur.apply(this, arguments) : undefined;
      if (!(last.t === FX.now && last.a === arguments[0] && last.b === arguments[1])) {
        last.t = FX.now; last.a = arguments[0]; last.b = arguments[1];
        try { fn.apply(null, arguments); } catch (e) { note(e); }
      }
      return r;
    };
    if (cur && cur.__dwa) w.__dwa = true;   // audio.js marks its own wrappers: keep its "already hooked" check true so it never double-wraps
    obj[key] = w;
    try { Object.defineProperty(obj, sk, { value: w, writable: true, configurable: true, enumerable: false }); } catch (e) { obj[sk] = w; }
  }
  function armourOf(sp) { var b = sp && String(sp.back || ''); return /plates|shell|crystals|spikes/.test(b); }
  var FURC = { fur: 0x7a5434, moss: 0x5a6038 };
  function onHit(hit, dmg, kind) {
    if (!hit || kind === 'bolt') return;
    var p = hit.point || (hit.c && hit.c.wp); if (!p) return;
    var m = hit.mon, D = window.DWDBG, h = D && D.hunter, dir = null;
    if (h && h.pos) { var dx = p.x - h.pos.x, dz = p.z - h.pos.z, dl = Math.hypot(dx, dz) || 1; dir = { x: dx / dl, z: dz / dl }; }
    var heavy = /charged2|charged3|focus|leap/.test(String(kind)), s = heavy ? 1.5 : 1;
    if (m) {
      var sp = m.sp || {}, arm = armourOf(sp) || (hit.c && /horn|shell|plate|crest|armou?r/.test(String(hit.c.part)));
      burstKind('hit', p, { scale: s, armour: arm, dir: dir, furColor: FURC[sp.back] || (sp.back ? null : 0x6a4a30), shardColor: sp.back === 'crystals' ? 0x9ab8c8 : 0x4e4a48 });
    } else {   // the Vharkhal: storm-grey banded hide over plated scales
      if (rnd() < 0.55) burstKind('sparks', p, { scale: s * 0.8, dir: dir, color: 0xc8b0ff }); burstKind('blood', p, { scale: s, dir: dir, color: 0x3a1c24 });
      if (heavy) burstKind('shards', p, { scale: 0.8, color: 0x4a4e56 });
    }
  }
  function onEcoEvent(n, a) {
    if (!a || !a.pos) return; var s = a.scale || 1;
    if (n === 'topple') burstKind('stomp', a.pos, Math.min(4, s * 1.2));
    else if (n === 'dead' && s > 1.2 && !a.air) burstKind('dust', a.pos, Math.min(4, s * 0.8));
    else if (n === 'break') burstKind('shards', tmp.copy(a.pos).setY(a.pos.y + ((a.b && a.b.lockY) || 1) * s), { scale: Math.min(2.5, s * 0.6) });
    else if (n === 'clash') burstKind('stomp', a.pos, Math.min(3, s));
    else if (n === 'tamed') burstKind('bond', tmp.copy(a.pos).setY(a.pos.y + ((a.b && a.b.lockY) || 0.8) * s * 0.7), { scale: Math.max(0.7, Math.min(2.5, Math.sqrt(s) * 1.1)) });
    else if (n === 'kill') { var pr = arguments[2]; if (pr && pr.pos && !pr.air) { burstKind('blood', tmp.copy(pr.pos).setY(pr.pos.y + 0.5 * (pr.scale || 1)), { scale: Math.min(2, pr.scale || 1) }); burstKind('dust', pr.pos, Math.min(3, (pr.scale || 1) * 0.7)); } }
  }
  function onMonEvent(n) { var D = window.DWDBG, X = D && D.mon; if (!X || !X.pos) return; if (n === 'topple') burstKind('stomp', X.pos, 4); else if (n === 'dead') burstKind('dust', X.pos, 3.5); else if (n === 'break') burstKind('shards', X.lockPt || X.pos, 2); }
  function onStrike(x, z) { burstKind('strike', { x: x, y: gnd(x, z), z: z }, 1); }

  /* ---------------------------------------------------------------- per-frame emitters */
  var Q = { tier: 'balanced', mul: 0.72 }, track = {}, trackN = 0, hs = { dist: 0, side: 1, wasG: true, vy: 0, state: '', breathT: 1.5 }, bs = { dist: 0, side: 1, wasG: true }, ambT = { rain: 0 };
  var stats = { frameMs: 0, spawns: 0 };
  function budgetMul() {
    // main.js GOV has 9 levels (0..8); a UHD 620 lives at 4-8. Particles cost no CPU per live sprite, only fill rate, and the
    // shader caps sprite size near the camera, so the budget eases off gently instead of starving the effects at level 4+.
    var D = window.DWDBG, P = D && D.PERF, lv = P ? (P.level | 0) : 0;
    return Q.mul * [1, 0.94, 0.88, 0.82, 0.76, 0.7, 0.64, 0.58, 0.52][Math.max(0, Math.min(8, lv))] * (P && P.weak ? 0.9 : 1);
  }
  function hunterFx(h, dt, cold) {
    var p = h.pos; if (!p) return;
    var vx = h.vel ? h.vel.x : 0, vz = h.vel ? h.vel.z : 0, sp = Math.hypot(vx, vz), d = sp > 0.01 ? { x: vx / sp, z: vz / sp } : { x: 0, z: 0 };
    if (!h.riding && h.grounded && sp > 1.2 && h.state !== 'dead') {
      hs.dist += sp * dt; var stride = sp > 6 ? 1.0 : 0.8;
      if (hs.dist > stride) { hs.dist = 0; hs.side = -hs.side; var fx = p.x + d.z * 0.16 * hs.side, fz = p.z - d.x * 0.16 * hs.side; burstKind('step', { x: fx, y: p.y, z: fz }, { scale: sp > 6 ? 1.15 : 0.85, dir: d }); }
    }
    if (h.state === 'dodge' && hs.state !== 'dodge' && h.grounded !== false) burstKind('step', p, { scale: 1.8, dir: d });
    if (h.grounded && !hs.wasG && !h.riding && hs.vy < -6) burstKind('step', p, { scale: 2.2 });
    hs.wasG = !!h.grounded; hs.vy = h.vy || 0; hs.state = h.state;
    if (cold && !h.riding) { hs.breathT -= dt; if (hs.breathT <= 0) { hs.breathT = R(2.4, 3.4) * (sp > 5 ? 0.6 : 1); var fy = h.yaw || 0, fw = { x: Math.sin(fy), z: Math.cos(fy) }; if (sp > 0.5) fw = d; burstKind('breath', { x: p.x + fw.x * 0.28, y: p.y + 1.6, z: p.z + fw.z * 0.28 }, { scale: 1, dir: fw }); } }
  }
  function birdFx(b, dt) {
    var p = b.pos; if (!p || !b.vel) return;
    var sp = Math.hypot(b.vel.x, b.vel.z); if (!b.grounded || sp < 2) { bs.wasG = !!b.grounded; return; }
    bs.dist += sp * dt; if (bs.dist > 1.9) { bs.dist = 0; bs.side = -bs.side; var d = { x: b.vel.x / sp, z: b.vel.z / sp }; burstKind('step', { x: p.x + d.z * 0.3 * bs.side, y: p.y, z: p.z - d.x * 0.3 * bs.side }, { scale: sp > 10 ? 1.7 : 1.25, dir: d }); }
    if (!bs.wasG) burstKind('stomp', p, 0.7);
    bs.wasG = true;
  }
  function animalFx(eco, cam, dt, M, cold) {
    var L = eco.animals, n = L.length; if (!n) return;
    var cx = cam.position.x, cz = cam.position.z, cap = Math.round(10 + 16 * M), used = 0, start = (rnd() * n) | 0;
    for (var q = 0; q < n && used < cap; q++) {
      var a = L[(start + q) % n]; if (!a || !a.alive || a.air || a.under || a.dormant || !a.pos || !a.sp) continue;
      var role = a.sp.role, plan = a.sp.plan; if (role === 'school' || role === 'drift' || role === 'swarm' || role === 'flock' || plan === 'fish' || plan === 'insect' || plan === 'floater') continue;
      var dx = a.pos.x - cx, dz = a.pos.z - cz, dd = dx * dx + dz * dz, s = a.scale || 1; if (dd > 120 * 120) continue;
      var st = track[a.id]; if (!st) { st = track[a.id] = { ph: a.phase || 0, br: rnd() * 4 }; trackN++; }
      var near = vis(a.pos.x, a.pos.y + s, a.pos.z, 3 * s + 4); if (!near) { st.ph = a.phase; continue; }
      var spd = a.speed || 0, fx = Math.sin(a.yaw || 0), fz = Math.cos(a.yaw || 0), wet = inWater(a.pos.x, a.pos.z);
      var stepNow = Math.floor((a.phase || 0) / Math.PI) !== Math.floor(st.ph / Math.PI); st.ph = a.phase || 0;
      if (wet && spd > 0.8) {
        if (stepNow) { used += 2; burstKind('splash', { x: a.pos.x + fx * a.radius * 0.5, y: DW.WATER, z: a.pos.z + fz * a.radius * 0.5 }, Math.min(3, 0.45 * s + spd * 0.04)); }
        else if (rnd() < dt * 4) ring(a.pos.x - fx * a.radius * 0.6, DW.WATER + 0.04, a.pos.z - fz * a.radius * 0.6, 0xe8f2f6, 0.35, 1.8, 0.4 * s, 2.5 * s, 0);
        continue;
      }
      var id = biomeId(a.pos.x, a.pos.z), dry = DRY[id] == null ? 1 : DRY[id], c = DUST[id] || 0xc4a274, thr = 2.2 + 0.4 * s;
      if (spd > thr && dry > 0.15) {   // running herds / charging monsters drag a plume behind them
        var rate = (spd - thr) * Math.sqrt(s) * 1.6 * dry * M * (dd < 3600 ? 1 : 0.5), k = nInt(rate * dt);
        for (var i = 0; i < k && used < cap; i++, used++) {
          var lat = R(-0.6, 0.6) * (a.radius || s * 0.5), bx = a.pos.x - fx * (a.radius || s) * R(0.3, 0.9) + fz * lat, bz = a.pos.z - fz * (a.radius || s) * R(0.3, 0.9) - fx * lat;
          puff(bx, gnd(bx, bz) + 0.25 * Math.sqrt(s), bz, -fx * spd * 0.12 + R(-0.5, 0.5), R(0.4, 1.3) * Math.sqrt(s), -fz * spd * 0.12 + R(-0.5, 0.5), shade(c, R(0.85, 1.08)), 0.34, R(2.4, 4.0), 0.5 * s, R(2.2, 3.4) * Math.sqrt(s) * 1.4, 1.1, 0.7, (rnd() < 0.5 ? TILE.puff : TILE.clump));
        }
      }
      if (stepNow && s >= 2.2 && plan !== 'serpent' && dd < 90 * 90 && spd > 0.4) { used += 3; var side = Math.floor(a.phase / Math.PI) % 2 ? 1 : -1, ox = a.pos.x + fx * (a.radius || s) * 0.4 + fz * side * s * 0.3, oz = a.pos.z + fz * (a.radius || s) * 0.4 - fx * side * s * 0.3; burstKind('step', { x: ox, y: gnd(ox, oz), z: oz }, { scale: Math.min(4, s * 0.75), dir: { x: fx, z: fz } }); }
      if (cold && dd < 40 * 40 && s > 0.6) { st.br -= dt; if (st.br <= 0) { st.br = R(2.8, 4.2); used++; var hy = ((a.b && a.b.lockY) || 1) * s, rr = (a.radius || s * 0.6) * 1.05; burstKind('breath', { x: a.pos.x + fx * rr, y: a.pos.y + hy * 0.95, z: a.pos.z + fz * rr }, { scale: Math.min(3, 0.8 + s * 0.4), dir: { x: fx, z: fz } }); } }
    }
    if (trackN > 900) { track = {}; trackN = 0; }
    stats.animals = used;
  }
  // a random ground point in front of the camera (one shared array: callers read it before the next call; no per-frame garbage)
  var FR = { cx: 0, cz: 0, a: 0, q: [0, 0] };
  function front(dmin, dmax, spread) { var a = FR.a + R(-spread, spread), d = R(dmin, dmax); FR.q[0] = FR.cx + Math.sin(a) * d; FR.q[1] = FR.cz + Math.cos(a) * d; return FR.q; }
  function ambientFx(cam, dt, M) {
    var W = DW.weather || {}, look = W.look || {}, T = DW.time || {}, day = T.day == null ? 1 : T.day, night = T.night || 0;
    var cp = cam.position, id = biomeId(cp.x, cp.z), sw = W.stormW || {}, inten = look.dust || 0;
    cam.getWorldDirection(tmp); FR.cx = cp.x; FR.cz = cp.z; FR.a = Math.atan2(tmp.x, tmp.z);
    // dust motes + pollen glinting in the sun (invisible unless backlit: the shader brightens them toward the sun)
    if (day > 0.3 && inten < 0.5 && id !== 'rimefang' && id !== 'emberfault') {
      var k = nInt((id === 'mirelight' || id === 'glasswood' ? 4 : 9) * M * dt * day);
      for (var i = 0; i < k; i++) { var q = front(2, 16, 0.9), gy = gnd(q[0], q[1]); glowP(q[0], Math.max(gy + 0.3, cp.y + R(-2.5, 2.5)), q[1], R(-0.15, 0.15), R(-0.03, 0.12), R(-0.15, 0.15), id === 'saltglare' ? 0xffffff : 0xffe8b8, 0.55, 0.5, R(6, 9), R(0.035, 0.07), R(0.03, 0.06), 0, 0.2, TILE.pollen, 0, 0.25, 0); }
    }
    // Mirelight: glowing spores lift off the fen (brighter after dark)
    if (id === 'mirelight') {
      var k2 = nInt((6 + night * 14) * M * dt);
      for (i = 0; i < k2; i++) { var q2 = front(3, 30, 1.2), gy2 = gnd(q2[0], q2[1]); glowP(q2[0], gy2 + R(0.2, 2.5), q2[1], R(-0.2, 0.2), R(0.08, 0.3), R(-0.2, 0.2), rnd() < 0.6 ? 0x9aff8a : 0x6af0d8, 1.2 + night * 1.4, 0.35 + night * 0.55, R(7, 11), R(0.06, 0.12), R(0.04, 0.09), -0.02, 0.3, TILE.pollen, 0, 0.2, 0); }
    }
    // Emberfault: falling ash flakes, rising embers, warm haze over the lava
    if (id === 'emberfault') {
      var k3 = nInt(18 * M * dt * (1 + inten * 2));
      for (i = 0; i < k3; i++) { var q3 = front(1, 22, 1.4); softP(q3[0], cp.y + R(2, 10), q3[1], R(-0.3, 0.3), R(-0.9, -0.4), R(-0.3, 0.3), rnd() < 0.5 ? 0x4a4642 : 0x6a6460, 0.85, R(6, 9), R(0.05, 0.11), R(0.05, 0.1), 0, 0.3, TILE.flake, 0, 0.6, R(-2, 2)); }
      for (i = 0; i < 3; i++) {
        var q4 = front(4, 45, 1.3);
        if (DW.lava && DW.lava(q4[0], q4[1]) > 0.35) {
          var gy4 = gnd(q4[0], q4[1]);
          if (rnd() < 0.7 * M) puff(q4[0], gy4 + 0.6, q4[1], R(-0.2, 0.2), R(0.9, 1.6), R(-0.2, 0.2), 0xffa070, 0.09, R(2.4, 3.6), 1.2, R(3, 5), 0.3, 0.4, TILE.wisp);
          if (rnd() < 0.9 * M) glowP(q4[0] + R(-1, 1), gy4 + 0.3, q4[1] + R(-1, 1), R(-0.6, 0.6), R(1.5, 3.5), R(-0.6, 0.6), rnd() < 0.5 ? 0xff6a20 : 0xffa040, 2.8, 1, R(1.4, 2.6), 0.05, 0.025, -0.35, 0.5, TILE.ember, 1, 0.5, 0.06);
        }
      }
    }
    // cold peaks: big soft flakes close to the camera + powder blown off the ground
    // ash storms outside the Emberfault proper (biome-weighted storm blend from the land)
    var ashW = id === 'emberfault' ? 0 : inten * (sw.ash || 0);
    if (ashW > 0.15) { var ka = nInt(30 * ashW * M * dt); for (i = 0; i < ka; i++) { var qa = front(1, 22, 1.4); softP(qa[0], cp.y + R(2, 10), qa[1], R(-0.3, 0.3), R(-0.9, -0.4), R(-0.3, 0.3), rnd() < 0.5 ? 0x4a4642 : 0x6a6460, 0.85, R(6, 9), R(0.05, 0.11), R(0.05, 0.1), 0, 0.3, TILE.flake, 0, 0.8, R(-2, 2)); } }
    var snowW = id === 'rimefang' ? 1 : (sw.snow || 0);
    if (snowW > 0.3) {
      var k5 = nInt((14 + inten * 50) * snowW * M * dt);
      for (i = 0; i < k5; i++) { var q5 = front(1.5, 20, 1.3); softP(q5[0], cp.y + R(1, 8), q5[1], R(-0.3, 0.3), R(-1.4, -0.7), R(-0.3, 0.3), 0xf6f9ff, 0.9, R(6, 9), R(0.04, 0.09), R(0.04, 0.09), 0, 0.2, TILE.flake, 0, 0.8 + inten, 0); }
      if (inten > 0.25 && rnd() < dt * 4 * M) { var q6 = front(4, 30, 1.2); puff(q6[0], gnd(q6[0], q6[1]) + 0.4, q6[1], R(-0.5, 0.5), R(0.1, 0.4), R(-0.5, 0.5), 0xf4f7fc, 0.22, R(2.5, 4), 0.6, R(3, 5), 0.4, 2.2, TILE.mist); }
    }
    // rain: streaks around the camera, rings where they land on water, tiny bounces on land
    var rainA = inten * (sw.rain || 0);
    if (rainA > 0.04) {
      var k7 = nInt(260 * rainA * M * dt);
      for (i = 0; i < k7; i++) {
        var rx = cp.x + R(-18, 18), rz = cp.z + R(-18, 18), y0 = cp.y + R(5, 13), g7 = gnd(rx, rz), tF = Math.max(0.05, (y0 - g7) / 26);
        softP(rx, y0, rz, 0, -26, 0, 0xd4dee8, 0.42, tF, 0.032, 0.032, 0, 0, TILE.streak, 1, 0.5, 0.04, 0);
        if (Math.abs(rx - cp.x) + Math.abs(rz - cp.z) < 16 && rnd() < 0.6) {
          if (inWater(rx, rz)) ring(rx, DW.WATER + 0.04, rz, 0xdde8f0, 0.4, 0.55, 0.04, 0.45, tF);
          else softP(rx, g7 + 0.03, rz, R(-0.6, 0.6), R(0.8, 1.5), R(-0.6, 0.6), 0xd8e2ea, 0.5, 0.25, 0.03, 0.02, 9, 0.2, TILE.drop, 0, 0, 0, tF);
        }
      }
    }
    // dust storms: big rolling clouds hugging the ground (the land's own storm adds the fine grit)
    var dustA = inten * ((sw.dust || 0) + (sw.glare || 0) * 0.5);
    if (dustA > 0.2) {
      var k8 = nInt(5 * dustA * M * dt), wd = U.uWind.value, wl = wd.length() || 1;
      for (i = 0; i < k8; i++) { var q8 = front(6, 45, 1.4), up = R(10, 25); var bx = q8[0] - wd.x / wl * up, bz = q8[1] - wd.y / wl * up; puff(bx, gnd(bx, bz) + R(0.5, 3), bz, 0, R(0, 0.3), 0, shade(DUST[id] || 0xc4a274, R(0.8, 1.0)), 0.16 + dustA * 0.12, R(5, 8), R(3, 5), R(8, 14), 0.2, 1.4, TILE.puff); }
    }
  }

  /* ---------------------------------------------------------------- frame */
  var lastWarn = 0;
  function note(e) { FX.err = e && (e.stack || e.message) || String(e); var t = Date.now(); if (t - lastWarn > 10000) { lastWarn = t; console.warn('[dw-fx] ' + (e && e.message)); } }
  function setup(D) {
    scene = DW.scene; camera = D.ctx.camera; if (!scene || !camera) return false;
    var st = D.ctx.stage || {}, tier = String(st.tier || (D.land && D.land.tier) || 'balanced');
    Q.tier = tier; Q.mul = tier === 'low' ? 0.45 : (tier === 'high' || tier === 'ultra') ? 1 : 0.72;
    var weak = D.PERF && D.PERF.weak, big = tier === 'high' || tier === 'ultra';
    U.uMap.value = buildAtlas();
    soft = FX.soft = Pool(scene, tier === 'low' ? 700 : big && !weak ? 2600 : 1600, false, 11);
    glow = FX.glow = Pool(scene, tier === 'low' ? 500 : big && !weak ? 1800 : 1100, true, 12);
    FX.ready = true;
    return true;
  }
  function frame(dt) {
    var t0 = performance.now(), D = window.DWDBG; if (!D || !FX.ready) return;
    var c = D.ctx; if (c && c.paused) { soft.flush(FX.now); glow.flush(FX.now); return; }
    dt = Math.max(0, Math.min(0.1, dt || 0)); FX.now += dt; U.uTime.value = FX.now;
    camera = c.camera || camera;
    projM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(projM);
    // light the soft particles like the land: warm sun by day, dim blue at night, dimmer under storm dust
    var T = DW.time || {}, day = T.day == null ? 1 : T.day, W = DW.weather || {}, look = W.look || {}, dusty = look.dust || 0;
    U.uAmb.value.set(0.12 + 0.36 * day, 0.13 + 0.34 * day, 0.2 + 0.28 * day);
    U.uSunC.value.set(0.95, 0.8, 0.6).multiplyScalar(day * (1 - dusty * 0.55) * 0.7);
    if (T.sunDir) U.uSunDir.value.copy(day > 0.05 ? T.sunDir : (T.moonDir || T.sunDir));
    U.uScat.value = day * (1 - dusty * 0.6);
    var wind = look.wind == null ? 0.4 : look.wind, wa = FX.now * 0.02; U.uWind.value.set(Math.cos(wa) * 0.8 + 0.35, Math.sin(wa) * 0.6 + 0.25).multiplyScalar(0.8 + wind * 3.5);
    if (FX.on) {
      var M = FX.M = budgetMul(); FX.Mk = Math.max(0.65, M); var cam = camera.position, cid = biomeId(cam.x, cam.z), night = T.night || 0;
      var cold = cid === 'rimefang' || (night > 0.65 && (cid === 'steppe' || cid === 'driftstone' || cid === 'ossuary' || cid === 'saltglare'));
      if (D.hunter) hunterFx(D.hunter, dt, cold);
      if (D.bird && !D.bird.air) birdFx(D.bird, dt);
      if (D.eco && D.eco.animals) animalFx(D.eco, camera, dt, M, cold);
      ambientFx(camera, dt, M);
      // the Vharkhal's heavy footfalls
      var X = D.mon; if (X && X.alive && X.pos && X.speed > 1.5 && Math.abs(X.pos.x - cam.x) + Math.abs(X.pos.z - cam.z) < 140) {
        X.__fxd = (X.__fxd || 0) + X.speed * dt; if (X.__fxd > 3.2) { X.__fxd = 0; var gy = gnd(X.pos.x, X.pos.z); if (X.pos.y - gy < 1.5) burstKind('step', { x: X.pos.x, y: gy, z: X.pos.z }, { scale: 3 }); }
      }
    }
    soft.flush(FX.now); glow.flush(FX.now);
    var ms = performance.now() - t0; stats.frameMs += (ms - stats.frameMs) * 0.05;
  }
  function install() {
    try {
      var D = window.DWDBG; if (!D || !D.ctx || !D.ctx.stage || !DW.scene) return false;
      if (!FX.ready && !setup(D)) return false;
      var st = D.ctx.stage;
      if (!st.__dwfx) {
        var base = st.render;
        st.render = function (dt, now) { try { frame(dt); } catch (e) { note(e); } return base.apply(this, arguments); };
        st.__dwfx = true;
      }
      if (D.hunter) chain(D.hunter, 'onHit', onHit);
      if (D.eco) chain(D.eco, 'onEvent', onEcoEvent);
      if (D.mon) chain(D.mon, 'onEvent', onMonEvent);
      if (DW.weather) chain(DW.weather, 'onStrike', onStrike);
      return true;
    } catch (e) { note(e); return false; }
  }
  // fast polling until the world exists, then a slow re-check so handlers set later (a new Vharkhal hunt, a reset) get chained too
  var iv = setInterval(function () { if (install()) { clearInterval(iv); setInterval(install, 1000); } }, 250);

  FX.stats = function () {
    return { ready: FX.ready, on: FX.on, tier: Q.tier, M: +FX.M.toFixed(2), cpuMs: +stats.frameMs.toFixed(3), soft: soft ? { n: soft.N, spawned: soft.spawned, visible: soft.mesh.visible } : null, glow: glow ? { n: glow.N, spawned: glow.spawned, visible: glow.mesh.visible } : null, animalSpawns: stats.animals, counts: FX.counts, err: FX.err };
  };
})();
