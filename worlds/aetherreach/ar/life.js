/* =====================================================================================
   AETHERREACH · life: Mournbacks (garden-backed sky leviathans you can land on), skeel
   flocks, lanternjellies, and the people of the isles (Vellani and Kith of Orrow).
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, U = OASIS.util, AR = window.AR, P = AR.props, V3 = THREE.Vector3, PI = Math.PI, C = P.C;

  /* ---------------------------------------------------------------- Mournbacks */
  var WL = 84; // body length
  function bodyR(z) { // radius along the body (z: -42 tail .. +42 head)
    var t = (z + WL / 2) / WL; // 0 tail .. 1 head
    if (t < 0 || t > 1) return 0;
    return 12.5 * Math.pow(Math.sin(Math.pow(t, 0.75) * PI), 0.85) * (0.35 + 0.65 * Math.min(1, t * 2.2));
  }
  AR.whaleBodyR = bodyR;
  function whaleGeo(seed) {
    var B = { body: new AR.Builder() }, r = K.rng(seed);
    var prof = []; for (var i = 0; i <= 40; i++) { var z = -WL / 2 + i / 40 * WL; prof.push([Math.max(0.01, bodyR(z)), z]); }
    prof[0][0] = 0; prof[40][0] = 0;
    var g = AR.lathe(prof, 32); g.rotateX(PI / 2); g.scale(1, 0.72, 1); // axis -> z, flatten
    // lathe after rotateX: y -> z; we flipped y to keep normals outward after the scale
    g.computeVertexNormals();
    var top = C(0x4a5a72), belly = C(0xd6dbe0), mid = C(0x7d8ca0), spot = C(0x8ff0ff);
    B.body.add(g, function (x, y, z, nx, ny) {
      var k = U.clamp(ny * 0.5 + 0.5, 0, 1), c = belly.clone().lerp(mid, U.clamp(k * 1.6, 0, 1)).lerp(top, U.clamp(k * 2 - 1, 0, 1));
      var stripe = Math.sin(z * 0.6 + Math.sin(x * 0.3) * 2) > 0.85 && ny < -0.2 ? 0.12 : 0; c.offsetHSL(0, 0, -stripe);
      c.multiplyScalar(0.9 + K.noise2(x * 0.3 + z * 0.1, z * 0.25) * 0.2);
      return c;
    });
    // glowing spots along the flanks
    for (var s = 0; s < 46; s++) {
      var zz = -30 + r() * 58, side = r() < 0.5 ? -1 : 1, rr = bodyR(zz), ang = -0.1 + r() * 0.5;
      B.body.add(AR.T(new THREE.SphereBufferGeometry(0.35 + r() * 0.35, 6, 4), side * Math.cos(ang) * rr * 0.99, Math.sin(ang) * rr * 0.72, zz), spot, { glow: 1.7 });
    }
    // eyes
    [-1, 1].forEach(function (sd) { B.body.add(AR.T(new THREE.SphereBufferGeometry(0.9, 10, 8), sd * bodyR(30) * 0.86, 1.5, 30), C(0x1a2030)); B.body.add(AR.T(new THREE.SphereBufferGeometry(0.35, 8, 6), sd * bodyR(30) * 0.91, 1.7, 30.4), C(0xbff6ff), { glow: 1.7 }); });
    // pectoral wings: membranes with ribs
    [-1, 1].forEach(function (sd) {
      var w = new THREE.BufferGeometry(), pos = [], idx = [], cols = 10, rows = 5;
      for (var a = 0; a <= cols; a++) for (var b = 0; b <= rows; b++) {
        var u = a / cols, v = b / rows, span = 34, chord = 16 * (1 - u * 0.75);
        var x = sd * (9 + u * span), z = 12 - v * chord - u * 9 + Math.sin(u * PI) * 2, y = -1 + Math.sin(u * PI) * 1.5 - u * u * 3;
        pos.push(x, y, z);
      }
      for (var a2 = 0; a2 < cols; a2++) for (var b2 = 0; b2 < rows; b2++) { var k = a2 * (rows + 1) + b2; if (sd > 0) idx.push(k, k + 1, k + rows + 1, k + 1, k + rows + 2, k + rows + 1); else idx.push(k, k + rows + 1, k + 1, k + 1, k + rows + 1, k + rows + 2); }
      w.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); w.setIndex(idx); w.computeVertexNormals();
      B.body.add(w, function (x, y, z) { var u = (Math.abs(x) - 9) / 34; return mid.clone().lerp(C(0x9ab0c8), u).multiplyScalar(0.85 + 0.15 * Math.sin(u * 30)); });
      var w2 = w.clone(); var ix = w2.index.array; for (var q = 0; q < ix.length; q += 3) { var tmp = ix[q]; ix[q] = ix[q + 1]; ix[q + 1] = tmp; } w2.computeVertexNormals();
      B.body.add(w2, function () { return belly.clone().multiplyScalar(0.8); });
    });
    // tail flukes
    [-1, 1].forEach(function (sd) {
      var f = new THREE.BufferGeometry(), pts = [0, 0, -38, sd * 16, 1, -50, sd * 13, 0.5, -44, sd * 3, 0, -41];
      f.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); f.setIndex(sd > 0 ? [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2] : [0, 2, 1, 0, 3, 2, 0, 1, 2, 0, 2, 3]); f.computeVertexNormals();
      B.body.add(f, mid);
    });
    // the garden on its back: moss, stones, small trees
    var gardenTop = function (z, x) { var rr = bodyR(z); return Math.sqrt(Math.max(0, 1 - (x * x) / (rr * rr))) * rr * 0.72; };
    var GB = P.buckets();
    for (var m = 0; m < 70; m++) {
      var zz2 = -18 + r() * 42, xr = (r() - 0.5) * bodyR(zz2) * 1.0, y2 = gardenTop(zz2, xr);
      GB.leaf.add(AR.T(AR.blob(1, 0.5, 1.2, m, 0.4), xr, y2 - 0.35, zz2, 0, r() * 6, 0, 1.4 + r() * 1.6, 0.7, 1.4 + r() * 1.6), function (x, y) { return C(0x3f6a34).lerp(C(0x6f9448), r()); });
    }
    for (var t = 0; t < 9; t++) { var zt = -12 + r() * 32, xt = (r() - 0.5) * bodyR(zt) * 0.8; P.tree(GB, xt, gardenTop(zt, xt) - 0.3, zt, r() < 0.5 ? 'sailwillow' : 'bellcrown', 0.6 + r() * 0.4, r); }
    for (var k2 = 0; k2 < 8; k2++) { var zk = -16 + r() * 38, xk = (r() - 0.5) * bodyR(zk) * 0.9; P.rock(GB, xk, gardenTop(zk, xk) - 0.3, zk, 0.8 + r() * 1.4, r, true); }
    for (var c2 = 0; c2 < 4; c2++) { var zc = -8 + r() * 24, xc = (r() - 0.5) * bodyR(zc) * 0.6; P.crystals(GB, xc, gardenTop(zc, xc), zc, 0.9, r, 1); }
    AR.cols.length -= 4 + 8 * 0; // crystals pushed colliders in whale space: drop them (whales move)
    return { body: B.body, garden: GB, gardenTop: gardenTop };
  }
  function whaleMaterial(base, phase) {
    var m = AR.material(base); var bc = m.onBeforeCompile;
    m.onBeforeCompile = function (sh) {
      bc(sh); sh.uniforms.uPhase = { value: phase };
      sh.vertexShader = sh.vertexShader.replace('uniform float uTime;', 'uniform float uTime; uniform float uPhase;').replace('vGlow = glow;', [
        'vGlow = glow;',
        'float wtw = smoothstep(14.0, -46.0, position.z);',
        'transformed.y += sin(position.z*0.075 - uTime*1.05 + uPhase)*3.2*wtw*wtw;',
        'float wfw = smoothstep(10.0, 42.0, abs(position.x));',
        'transformed.y += sin(uTime*0.62 + uPhase)*wfw*(abs(position.x)-10.0)*0.34;'
      ].join('\n'));
    };
    m.customProgramCacheKey = function () { return 'whale' + JSON.stringify(base); };
    return m;
  }

  var ROUTES = [
    { cx: 150, cz: 520, R: 460, y: 380, sp: 5.5, dir: 1 },
    { cx: -480, cz: -160, R: 360, y: 540, sp: 5, dir: -1 },
    { cx: 640, cz: -460, R: 300, y: 620, sp: 4.5, dir: 1 }
  ];
  function buildWhales(scene) {
    var list = [];
    ROUTES.forEach(function (rt, i) {
      var g = whaleGeo(31 + i * 17), grp = new THREE.Group(), ph = i * 2.1;
      var bm = new THREE.Mesh(g.body.geometry(), whaleMaterial({ rough: 0.6, detail: 0.25, scale: 0.4, side: THREE.DoubleSide }, ph)); bm.castShadow = true; bm.receiveShadow = true; grp.add(bm);
      var gm = {}; ['stone', 'wood', 'leaf', 'glow'].forEach(function (k) { if (g.garden[k].empty()) return; var mm = new THREE.Mesh(g.garden[k].geometry(), whaleMaterial({ rough: 0.85, detail: 0.4, scale: k === 'leaf' ? 1.3 : 0.9, glow: k === 'glow' ? 2.6 : 2.2 }, ph)); mm.castShadow = k !== 'glow'; mm.receiveShadow = true; grp.add(mm); });
      scene.add(grp);
      var w = { i: i, rt: rt, g: grp, th: i * 2.0, pos: new V3(), vel: new V3(), yaw: 0, yawRate: 0, gardenTop: g.gardenTop, ph: ph, song: 10 + i * 7 };
      list.push(w);
    });
    return list;
  }
  var inv = new THREE.Matrix4(), lp = new V3();
  function whaleGround(w, x, z, lim) {
    lp.set(x, 0, z); var dx = x - w.pos.x, dz = z - w.pos.z, c = Math.cos(-w.yaw), s = Math.sin(-w.yaw);
    var lx = dx * c - dz * s, lz = dx * s + dz * c;
    // the group's yaw rotates +z to heading; invert that rotation
    var ca = Math.cos(w.yaw), sa = Math.sin(w.yaw); lx = dx * ca - dz * sa; lz = dx * sa + dz * ca;
    if (lz < -22 || lz > 30) return null;
    var rr = bodyR(lz); if (Math.abs(lx) > rr * 0.62) return null;
    var tw = U.clamp((14 - lz) / 60, 0, 1); tw = tw * tw * (3 - 2 * tw);
    var y = w.pos.y + w.gardenTop(lz, lx) + Math.sin(lz * 0.075 - AR.U.uTime.value * 1.05 + w.ph) * 3.2 * tw * tw;
    if (y > lim) return null;
    return { y: y, vel: w.vel, whale: w, yawRate: w.yawRate };
  }

  /* ---------------------------------------------------------------- skeel: small sky birds in flocks */
  function birdGeo() {
    var b = new AR.Builder();
    var body = AR.lathe([[0, -0.35], [0.07, -0.25], [0.1, 0], [0.08, 0.2], [0.04, 0.32], [0, 0.36]], 8); body.rotateX(PI / 2);
    b.add(body, C(0x2f3a4a)); b.add(AR.T(new THREE.ConeBufferGeometry(0.03, 0.1, 5), 0, 0, 0.4, PI / 2, 0, 0), C(0xd9a441));
    [-1, 1].forEach(function (sd) {
      var w = new THREE.BufferGeometry(), pts = [sd * 0.05, 0, 0.1, sd * 0.55, 0.02, -0.05, sd * 0.75, 0, -0.22, sd * 0.05, 0, -0.12];
      w.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); w.setIndex([0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]); w.computeVertexNormals();
      b.add(w, function (x) { return C(0xe8eef2).lerp(C(0x3a4a5a), Math.abs(x) * 1.2); });
    });
    var tail = new THREE.BufferGeometry(); tail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.3, 0.12, 0, -0.55, -0.12, 0, -0.55], 3)); tail.setIndex([0, 1, 2, 0, 2, 1]); tail.computeVertexNormals(); b.add(tail, C(0x2f3a4a));
    return b.geometry();
  }
  function buildFlocks(scene) {
    var N = 6, per = 18, total = N * per, geo = birdGeo();
    var phase = new Float32Array(total); for (var i = 0; i < total; i++) phase[i] = Math.random() * 6.28;
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    var m = AR.material({ instanced: true, rough: 0.7, detail: 0, side: THREE.DoubleSide }); var bc = m.onBeforeCompile;
    m.onBeforeCompile = function (sh) { bc(sh); sh.vertexShader = sh.vertexShader.replace('attribute float glow;', 'attribute float glow; attribute float aPhase;').replace('vGlow = glow;', 'vGlow = glow; float bw = smoothstep(0.08, 0.7, abs(position.x)); transformed.y += sin(uTime*13.0 + aPhase)*bw*abs(position.x)*0.9;'); };
    m.customProgramCacheKey = function () { return 'bird'; };
    var mesh = new THREE.InstancedMesh(geo, m, total); mesh.frustumCulled = false; mesh.castShadow = true; scene.add(mesh);
    var flocks = [], named = AR.isles.filter(function (I) { return I.r > 40; });
    for (var f = 0; f < N; f++) {
      var I = named[(f * 5) % named.length], fl = { home: I, target: new V3(I.x, I.y + 30, I.z), t: 0, birds: [] };
      for (var b = 0; b < per; b++) fl.birds.push({ p: new V3(I.x + (Math.random() - 0.5) * 20, I.y + 25 + Math.random() * 10, I.z + (Math.random() - 0.5) * 20), v: new V3((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6) });
      flocks.push(fl);
    }
    return { mesh: mesh, flocks: flocks };
  }
  var fm = new THREE.Matrix4(), fq = new THREE.Quaternion(), fs = new V3(1.6, 1.6, 1.6), fv = new V3(), fz = new V3(0, 0, 1), ftmp = new V3();
  function updateFlocks(F, dt, t, player) {
    var k = 0;
    F.flocks.forEach(function (fl) {
      fl.t -= dt;
      if (fl.t <= 0) { fl.t = 6 + Math.random() * 8; var I = Math.random() < 0.3 ? AR.isles[Math.floor(Math.random() * AR.isles.length)] : fl.home; if (Math.hypot(I.x - fl.home.x, I.z - fl.home.z) > 900) I = fl.home; fl.target.set(I.x + (Math.random() - 0.5) * I.r * 1.6, I.y + 12 + Math.random() * 40, I.z + (Math.random() - 0.5) * I.r * 1.6); }
      var bs = fl.birds;
      for (var i = 0; i < bs.length; i++) {
        var b = bs[i];
        fv.subVectors(fl.target, b.p); var d = fv.length(); fv.multiplyScalar(Math.min(1, d / 20) * 3 / (d || 1));
        for (var j = 0; j < bs.length; j++) { if (j === i) continue; ftmp.subVectors(b.p, bs[j].p); var d2 = ftmp.lengthSq(); if (d2 < 9) fv.addScaledVector(ftmp, 2 / (d2 + 0.1)); }
        if (player) { ftmp.subVectors(b.p, player); var pd = ftmp.lengthSq(); if (pd < 400) fv.addScaledVector(ftmp, 30 / (pd + 1)); }
        b.v.addScaledVector(fv, dt * 2.5); var sp = b.v.length(); if (sp > 14) b.v.multiplyScalar(14 / sp); if (sp < 5) b.v.multiplyScalar(5 / (sp || 1));
        b.p.addScaledVector(b.v, dt);
        fq.setFromUnitVectors(fz, ftmp.copy(b.v).normalize()); fm.compose(b.p, fq, fs); F.mesh.setMatrixAt(k++, fm);
      }
    });
    F.mesh.instanceMatrix.needsUpdate = true;
  }

  /* ---------------------------------------------------------------- lanternjellies */
  function buildJellies(scene) {
    var b = new AR.Builder();
    b.add(AR.lathe([[0, 1.0], [0.55, 0.9], [0.9, 0.5], [1.0, 0.05], [0.85, 0.0], [0.6, 0.3], [0, 0.45]].reverse(), 14), function (x, y) { return C(0xb8a0ff).lerp(C(0x9ff2ff), y); }, { glow: 1.6 });
    for (var i = 0; i < 8; i++) { var a = i / 8 * PI * 2; b.add(AR.tube([new V3(Math.cos(a) * 0.6, 0.1, Math.sin(a) * 0.6), new V3(Math.cos(a) * 0.7, -1.2, Math.sin(a) * 0.7), new V3(Math.cos(a) * 0.5, -2.6, Math.sin(a) * 0.5)], function (t) { return 0.05 * (1 - t * 0.7); }, 3, 6), C(0xc8b0ff), { glow: 1.6 }); }
    var geo = b.geometry(), N = 60, ph = new Float32Array(N); for (var k = 0; k < N; k++) ph[k] = Math.random() * 6.28; geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(ph, 1));
    var m = AR.material({ instanced: true, rough: 0.2, detail: 0, glow: 1.6, transparent: true, opacity: 0.82, side: THREE.DoubleSide }); var bc = m.onBeforeCompile;
    m.onBeforeCompile = function (sh) { bc(sh); sh.vertexShader = sh.vertexShader.replace('attribute float glow;', 'attribute float glow; attribute float aPhase;').replace('vGlow = glow;', 'vGlow = glow; float pu = sin(uTime*1.8 + aPhase); transformed.xz *= 1.0 + pu*0.12*step(0.0, position.y); transformed.y *= 1.0 - pu*0.08; if (position.y < 0.0) transformed.xz += vec2(sin(uTime*1.3+aPhase+position.y), cos(uTime*1.1+aPhase+position.y))*(-position.y)*0.08;'); };
    m.customProgramCacheKey = function () { return 'jelly'; };
    var mesh = new THREE.InstancedMesh(geo, m, N); mesh.frustumCulled = false; mesh.renderOrder = 3; scene.add(mesh);
    var homes = ['thornrest', 'quietfall', 'reef1', 'reef4', 'hollowmere', 'cindral'].map(AR.isle).filter(Boolean), js = [];
    for (var j = 0; j < N; j++) { var I = homes[j % homes.length], a2 = Math.random() * 6.28, d = I.r * (0.9 + Math.random() * 0.7); js.push({ base: new V3(I.x + Math.cos(a2) * d, I.y - 20 + Math.random() * 60, I.z + Math.sin(a2) * d), s: 1.2 + Math.random() * 2.2, ph: Math.random() * 6.28, p: new V3() }); }
    return { mesh: mesh, list: js };
  }
  var jm = new THREE.Matrix4(), jq = new THREE.Quaternion(), js3 = new V3();
  function updateJellies(J, dt, t) {
    for (var i = 0; i < J.list.length; i++) {
      var j = J.list[i]; j.p.set(j.base.x + Math.sin(t * 0.07 + j.ph) * 14, j.base.y + Math.sin(t * 0.4 + j.ph) * 3, j.base.z + Math.cos(t * 0.06 + j.ph) * 14);
      jq.setFromAxisAngle(fz, Math.sin(t * 0.5 + j.ph) * 0.15); js3.setScalar(j.s); jm.compose(j.p, jq, js3); J.mesh.setMatrixAt(i, jm);
    }
    J.mesh.instanceMatrix.needsUpdate = true;
    // more of them glow out at night
    J.mesh.material.opacity = 0.55 + AR.U.uNight.value * 0.35;
  }

  /* ---------------------------------------------------------------- people */
  var LOOKS = {
    vellani: function (r) { var robe = [0xf0e6d0, 0xd9a441, 0x3f6fae, 0xc2643a, 0xe8dcc0][Math.floor(r() * 5)]; return { skin: ['#e0b894', '#c89b7b', '#a87858', '#7a5038', '#f0c8a8'][Math.floor(r() * 5)], top: robe, bottom: '#e8dcc0', coat: robe === 0xf0e6d0 ? '#d9a441' : '#f0e6d0', sleeve: robe, hair: ['#1a1410', '#4a3020', '#c8a060', '#e8e0d0', '#2a2030'][Math.floor(r() * 5)], shoes: '#5a3a24', height: 0.92 + r() * 0.16 }; },
    kith: function (r) { return { skin: ['#e0b894', '#c89b7b', '#a87858', '#7a5038'][Math.floor(r() * 4)], top: ['#6a4a30', '#4a5a4a', '#7a5a3a', '#3a3a44'][Math.floor(r() * 4)], bottom: '#3e3024', coat: ['#5a3a24', '#3a4a40'][Math.floor(r() * 2)], sleeve: '#8a6a4a', hair: ['#1a1410', '#4a3020', '#8a4a2a'][Math.floor(r() * 3)], hat: r() < 0.5, hatColor: '#4a3424', glow: r() < 0.6 ? '#ffb04a' : null, shoes: '#2a1e14', height: 0.9 + r() * 0.18 }; }
  };
  function fixColors(a) { Object.keys(a).forEach(function (k) { if (k !== 'height' && typeof a[k] === 'number') a[k] = '#' + a[k].toString(16).padStart(6, '0'); }); a.coat = a.coat || null; return a; }
  function buildPeople(scene) {
    var crowd = K.Crowd(scene, 140, { drawDistance: 170, shadows: true });
    var r = K.rng(4242), named = [], walkers = [];
    AR.npcSpots.forEach(function (s, i) {
      var a = fixColors(LOOKS[s.culture](r)); a.coat = a.coat || '#d9a441';
      if (s.id === 'saffi') { a.top = '#3f6fae'; a.coat = '#f0e6d0'; a.hair = '#e8e0d0'; a.height = 0.98; }
      if (s.id === 'gorrick') { a.top = '#5a3a24'; a.coat = '#3a4a40'; a.hat = true; a.glow = '#ffb04a'; a.height = 1.1; }
      if (s.id === 'ilka') { a.top = '#c2643a'; a.coat = '#2a2a30'; a.glow = '#7fe6ff'; a.hair = '#e8e0d0'; }
      if (s.id === 'tamsin') { a.top = '#9a7cff'; a.coat = '#f0e6d0'; a.hair = '#8a4a2a'; }
      var p = crowd.add(a); p.pos.copy(s.p); p.yaw = s.yaw + PI / 2; p.pose = 'idle';
      named.push({ id: s.id, name: s.name, culture: s.culture, role: s.role, person: p, home: s.p.clone(), seed: i * 31 + 7 });
    });
    AR.wander.forEach(function (z) {
      for (var i = 0; i < z.n; i++) {
        var a = fixColors(LOOKS[z.culture](r)); if (z.culture === 'vellani' && r() < 0.5) a.coat = null;
        var pl = z.plazas[Math.floor(r() * z.plazas.length)], lx = pl[0] + (r() - 0.5) * 30, lz = pl[1] + (r() - 0.5) * 30;
        var p = crowd.add(a); if (!p) return; var w = { p: p, I: z.isle, z: z, target: new V3(), wait: r() * 4, home: pl };
        var pos = z.isle.local(lx, lz); p.pos.copy(pos); pick(w, r);
        walkers.push(w);
      }
    });
    function pick(w, rr) {
      var I = w.I, pl = w.z.plazas[Math.floor(rr() * w.z.plazas.length)];
      for (var tries = 0; tries < 8; tries++) {
        var a = rr() * PI * 2, d = rr() * w.z.r, lx = (rr() < 0.5 ? pl[0] : 0) + Math.cos(a) * d * 0.7, lz = (rr() < 0.5 ? pl[1] : 0) + Math.sin(a) * d * 0.7, x = I.x + lx, z = I.z + lz;
        if (!I.inside(x, z, 0.85)) continue;
        w.target.set(x, 0, z); return;
      }
      w.target.copy(w.p.pos);
    }
    var tmp = new V3(), rr = K.rng(99);
    return {
      crowd: crowd, named: named,
      update: function (dt, cam) {
        for (var i = 0; i < walkers.length; i++) {
          var w = walkers[i], p = w.p, d2 = p.pos.distanceToSquared(cam);
          if (d2 > 260 * 260) continue;   // far away: freeze (they're hidden anyway)
          if (w.wait > 0) { w.wait -= dt; p.speed = 0; p.pose = w.chat ? 'talk' : 'idle'; if (w.wait <= 0) pick(w, rr); continue; }
          tmp.set(w.target.x - p.pos.x, 0, w.target.z - p.pos.z); var d = tmp.length();
          if (d < 1.2) { w.wait = 2 + rr() * 8; w.chat = rr() < 0.4; continue; }
          p.yaw = K.dampAngle(p.yaw, Math.atan2(tmp.x, tmp.z), 6, dt); p.speed = 1.3; p.pose = 'walk';
          p.pos.x += Math.sin(p.yaw) * p.speed * dt; p.pos.z += Math.cos(p.yaw) * p.speed * dt;
          if (AR.pushCols(p.pos, 0.35, 1.7)) { w.stuck = (w.stuck || 0) + dt; if (w.stuck > 1.5) { w.stuck = 0; pick(w, rr); } }
          var y = w.I.topY(p.pos.x, p.pos.z); if (y == null) { pick(w, rr); p.pos.x -= Math.sin(p.yaw) * p.speed * dt * 2; p.pos.z -= Math.cos(p.yaw) * p.speed * dt * 2; y = w.I.topY(p.pos.x, p.pos.z) || p.pos.y; }
          var g = AR.ground(p.pos.x, y + 1, p.pos.z, 0.5); p.pos.y = g.y > -1e8 ? g.y : y;
        }
        crowd.update(dt, cam);
      }
    };
  }

  /* ---------------------------------------------------------------- build + update */
  AR.buildLife = function (scene) {
    var L = { whales: buildWhales(scene), flocks: buildFlocks(scene), jellies: buildJellies(scene), people: buildPeople(scene) };
    L.whales.forEach(function (w) { AR.groundProviders.push(function (x, z, lim) { return whaleGround(w, x, z, lim); }); });
    L.update = function (dt, t, cam, player) {
      L.whales.forEach(function (w) {
        var rt = w.rt, prevYaw = w.yaw;
        w.th += dt * rt.sp / rt.R * rt.dir;
        var x = rt.cx + Math.cos(w.th) * rt.R, z = rt.cz + Math.sin(w.th) * rt.R, y = rt.y + Math.sin(w.th * 3) * 18;
        w.vel.set(x - w.pos.x, y - w.pos.y, z - w.pos.z).divideScalar(Math.max(dt, 1e-4)); if (w.pos.lengthSq() === 0) w.vel.set(0, 0, 0);
        w.pos.set(x, y, z);
        var hx = -Math.sin(w.th) * rt.dir, hz = Math.cos(w.th) * rt.dir; w.yaw = Math.atan2(hx, hz);
        w.yawRate = dt > 0 ? K.lerpAngle(0, w.yaw - prevYaw, 1) / dt : 0;
        w.g.position.copy(w.pos); w.g.rotation.set(Math.sin(t * 0.2 + w.ph) * 0.03, w.yaw, Math.sin(t * 0.17 + w.ph) * 0.05);
        // whale song when near
        w.song -= dt;
        if (w.song <= 0) { w.song = 14 + Math.random() * 12; var d = cam.distanceTo(w.pos); if (d < 600) { var v = 0.12 * (1 - d / 600); K.audio.tone(70 + w.i * 9, 3.6, { type: 'sine', vol: v, attack: 0.9, slide: 52 + w.i * 6, bus: 'amb' }); K.audio.tone(140 + w.i * 15, 2.6, { type: 'triangle', vol: v * 0.4, attack: 0.7, delay: 0.6, slide: 190, bus: 'amb' }); } }
      });
      updateFlocks(L.flocks, dt, t, player);
      updateJellies(L.jellies, dt, t);
      L.people.update(dt, cam);
    };
    return L;
  };
})();
