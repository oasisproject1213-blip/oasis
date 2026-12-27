/* =====================================================================================
   OASIS CITY · cars: detailed street cars, instanced (two levels of detail, separate wheels and glass).
   First job: every parked car in the city, at the very spots the game already collides with.
   ===================================================================================== */
(function () {
  'use strict';
  var C = window.OC;
  function srgb(h) { var c = new THREE.Color(h).convertSRGBToLinear(); return [c.r, c.g, c.b]; }
  var PAINT = [0x15171a, 0x15171a, 0xc9ccd0, 0xe9e9e6, 0xe9e9e6, 0x6b7075, 0x8d9297, 0x1f3557, 0x7b1c1c, 0x2f4a3a, 0x5d4a36, 0x23303c, 0xb8a37e, 0x3c6e8f].map(srgb);
  var TYPES = ['sedan', 'hatch', 'suv', 'van', 'bus', 'taxi', 'police', 'truck'], DIM = {};
  function geo(buf, p) { var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buf, p.P, p.v * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, p.N, p.v * 4), 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(buf, p.C, p.v * 4), 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(buf, p.M, p.v * 4), 4, true)); if (p.S != null) g.setAttribute('aS', new THREE.BufferAttribute(new Int8Array(buf, p.S, p.v * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, p.T, p.t * 3), 1)); return g; }
  var FRAG = [
    '#ifndef HERO', 'if (vS.y > 0.0) discard; float W = smoothstep(0.10, 0.14, vS.x), G = max(smoothstep(0.9, 0.93, vS.z), smoothstep(-0.02, 0.02, vS.x) * (1.0 - W)); float LL = step(0.0, vS.w);', '#else', 'float W = 0.0, G = 0.0, LL = 1.0;', '#endif',
    'float kd = floor(vM.b * 8.0 + 0.5); vec3 cc = vC.rgb * vC.rgb; float pm = step(0.5, vC.a); if (pm > 0.5) cc *= vI.rgb * 1.35; cityRough = mix(mix(vM.r, 0.5, G), 0.05, W); cityMetal = vM.g * (1.0 - W) * (1.0 - G); if (pm > 0.5) { cityRough = 0.24; cityMetal = 0.45; }',
    'diffuseColor.rgb = mix(mix(cc, vec3(0.012), G), vec3(0.012, 0.015, 0.018), W); cityAO = vM.a;',
    'float dirt = texture2D(tNoise, vWP.xz * 0.3 + vWP.y * 0.4).r; if (pm > 0.5) cityRough += 0.10 * dirt;',
    'if (kd > 0.5 && LL > 0.5) { float hd = vJ.x, bk = vJ.y, sg = vJ.z, sd = vJ.w; vec3 e = vec3(0.0); diffuseColor.rgb *= 0.5;',
    '  if (kd < 1.5) { e = vec3(1.0, 0.95, 0.86) * mix(0.15, 9.0, hd); diffuseColor.rgb = vec3(0.7); } else if (kd < 2.5) { diffuseColor.rgb = vec3(0.35, 0.01, 0.01); e = vec3(1.0, 0.03, 0.015) * (0.10 + 1.1 * hd + 4.2 * bk); }',
    '  else if (kd < 3.5) { diffuseColor.rgb = vec3(0.5, 0.18, 0.01); e = vec3(1.0, 0.36, 0.02) * 3.5 * sg * step(0.5, fract(uTime * 1.5)); } else if (kd < 4.5) e = cc * 0.9 * hd; else if (kd < 5.5) { diffuseColor.rgb = vec3(0.6, 0.45, 0.2); e = vec3(1.0, 0.72, 0.32) * mix(0.25, 1.8, hd); }',
    '  else { float ph = fract(uTime * 2.2 + sd); float a = kd < 6.5 ? step(ph, 0.5) * step(0.3, fract(ph * 8.0)) : step(0.5, ph) * step(0.3, fract(ph * 8.0)); e = (kd < 6.5 ? vec3(1.0, 0.02, 0.02) : vec3(0.03, 0.12, 1.0)) * 13.0 * a * vI.a; diffuseColor.rgb = kd < 6.5 ? vec3(0.4, 0.01, 0.01) : vec3(0.01, 0.03, 0.4); } cityEm = e; }'
  ].join('\n');
  function material(hero, opt) {
    var m = C.lit(new THREE.MeshPhysicalMaterial(Object.assign({ color: 0xffffff, clearcoat: hero ? 1 : 0.6, clearcoatRoughness: 0.04 }, opt || {})), { key: 'car' + (hero ? 'h' : '') + (opt ? JSON.stringify(opt) : ''), ao: true, uniforms: hero || {},
      vpars: 'attribute vec4 aC, aM, aS; varying vec4 vC, vM, vS, vI, vJ;\n' + (hero ? 'uniform vec4 uCol, uSt;' : 'attribute vec4 iC, iS;'), vert: 'vC = aC; vM = aM; vS = aS; ' + (hero ? 'vI = uCol; vJ = uSt;' : 'vI = iC; vJ = iS;'), fpars: 'varying vec4 vC, vM, vS, vI, vJ;', diffuse: FRAG }); m.defines = Object.assign({}, m.defines); return m;
  }

  C.Vehicles = function (scene) {
    var tb = C.bytes(OCA.traffic.bin), TP = OCA.traffic.parts, mat = material(), V = { pools: {} }, M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), QW = new THREE.Quaternion(), EW = new THREE.Euler(0, 0, 0, 'YXZ'), PW = new THREE.Vector3(), SW = new THREE.Vector3();
    var dm = C.depth({ key: 'car', vpars: 'attribute vec4 aS; varying float vY;', vert: 'vY = aS.y;', fpars: 'varying float vY;', frag: 'if (vY > 0.0) discard;' });
    function pool(g, n) { var im = new THREE.InstancedMesh(g, mat, n); g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('iS', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)); [im.instanceMatrix, g.attributes.iC, g.attributes.iS].forEach(function (a) { a.setUsage(THREE.DynamicDrawUsage); }); im.count = 0; im.frustumCulled = false; im.userData.stat = 1; im.castShadow = im.receiveShadow = true; im.customDepthMaterial = dm; im.n = 0; im.max = n; scene.add(im); return im; }
    var FAR = OCA.trafficFar; // the same points with fewer triangles, for cars that are only a few dozen pixels long
    function far(g, k) { if (!FAR || !FAR[k]) return g; var h = new THREE.BufferGeometry(); for (var n in g.attributes) if (n !== 'iC' && n !== 'iS') h.setAttribute(n, g.attributes[n]); h.setIndex(new THREE.BufferAttribute(new Uint16Array(C.bytes(FAR[k])), 1)); return h; }
    TYPES.forEach(function (t) { var a = TP[t + '0']; DIM[t] = { L: a.L, W: a.W, w: a.wheels }; var g1 = geo(tb, TP[t + '1']), g2 = far(g1, t + '1'); V.pools[t] = [pool(geo(tb, a), 26), pool(g1, 130)]; V.pools[t].push(g2 === g1 ? V.pools[t][1] : pool(g2, 130)); }); V.wheel = [pool(geo(tb, TP.wheel0), 220), pool(geo(tb, TP.wheel1), 1200)]; (function () { var g = V.wheel[1].geometry, h = far(g, 'wheel1'); V.wheel.push(h === g ? V.wheel[1] : pool(h, 1200)); })(); C.DIM = DIM; tb = null; delete OCA.traffic.bin;
    var cam = new THREE.Vector3(), cf = new THREE.Vector3();
    V.begin = function (camera) { cam.copy(camera.position); camera.getWorldDirection(cf); for (var k in V.pools) V.pools[k][0].n = V.pools[k][1].n = V.pools[k][2].n = 0; V.wheel[0].n = V.wheel[1].n = V.wheel[2].n = 0; };
    function put(im, m, c, s) { if (im.n >= im.max) return; var o = im.n * 16; m.toArray(im.instanceMatrix.array, o); o = im.n * 4; im.geometry.attributes.iC.array.set(c, o); im.geometry.attributes.iS.array.set(s, o); im.n++; }
    /* v: {type,x,y,z,yaw,pitch,roll,c:[r,g,b,siren],s:[head,brake,signal,seed],spin,steer,fold} */
    V.add = function (v) {
      var dx = v.x - cam.x, dz = v.z - cam.z, d = Math.hypot(dx, dz, v.y - cam.y); if (d > 520) return; if (d > 26 && dx * cf.x + dz * cf.z + (v.y - cam.y) * cf.y < -8) return; var lod = d < 48 ? 0 : d < 95 ? 1 : 2, D = DIM[v.type];
      M.compose(P.set(v.x, v.y, v.z), Q.setFromEuler(E.set(v.pitch || 0, v.yaw, v.roll || 0)), S); put(V.pools[v.type][lod], M, v.c, v.s); if (d > 190 || v.fold === 1) return;
      var w = D.w, k = w.r / 0.34; for (var i = 0; i < 4; i++) { var L = i & 1 ? 1 : -1, f = i < 2; EW.set((v.spin || 0) * L, (f ? v.steer || 0 : 0) + (L < 0 ? Math.PI : 0), 0); M2.compose(PW.set(L * w.x, w.r, f ? w.zf : w.zr), QW.setFromEuler(EW), SW.set(k, k, k)); M2.premultiply(M); put(V.wheel[d < 26 ? 0 : d < 75 ? 1 : 2], M2, v.c, v.s); }
    };
    V.end = function () { function f(im) { im.count = im.n; im.visible = im.n > 0; if (!im.n) return; im.instanceMatrix.updateRange.count = im.n * 16; im.instanceMatrix.needsUpdate = true; ['iC', 'iS'].forEach(function (k) { var a = im.geometry.attributes[k]; a.updateRange.count = im.n * 4; a.needsUpdate = true; }); } for (var k in V.pools) V.pools[k].forEach(f); V.wheel.forEach(f); };
    return V;
  };
  C.buildCars = function () {
    var V = C.vehicles = C.Vehicles(sc), r = C.rng(77), cells = {}, KIND = ['sedan', 'sedan', 'sedan', 'hatch', 'hatch', 'suv', 'suv', 'taxi', 'van'];
    PK.forEach(function (q) { var k = Math.round(q.x / 80) + ':' + Math.round(q.z / 80), p = PAINT[r() * PAINT.length | 0]; (cells[k] = cells[k] || []).push({ type: KIND[r() * KIND.length | 0], x: q.x, y: 0, z: q.z, yaw: Math.PI - q.h + (r() < 0.5 ? Math.PI : 0), c: [p[0], p[1], p[2], 0], s: [0, 0, 0, r()], steer: (r() - 0.5) * 0.3 }); });
    pb.visible = false; pb.material.visible = false; C.moving = [];
    C.ticks.push(function () {
      V.begin(cam); var cx = Math.round(cam.position.x / 80), cz = Math.round(cam.position.z / 80); if (cam.position.y < 160) for (var i = -3; i <= 3; i++) for (var j = -3; j <= 3; j++) { var c = cells[(cx + i) + ':' + (cz + j)]; if (c) for (var k = 0; k < c.length; k++) V.add(c[k]); }
      for (i = 0; i < C.moving.length; i++) V.add(C.moving[i]); V.end();
    });
  };
})();
