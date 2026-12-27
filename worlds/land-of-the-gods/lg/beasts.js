/* =====================================================================================
   THE LAND OF THE GODS · animals: royal elephants, zebu cows and peacocks.
   The bodies in lg/beasts-data.js are sculpted offline as distance fields and skinned to a few joints. One mesh and
   one material per animal; wrinkles, hair and feather sheen are drawn in the shader.
     LG.Elephant(scene, x, z, royal), LG.Cattle(scene, spots), LG.Peacocks(scene, spots)
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, K = OASIS.Kit, PI = Math.PI, S = LG.S, V3 = THREE.Vector3, D = LG.BEASTS || {}, geos = {};
  //            skin     cloth    gold     ivory    dark     pink     teal     bronze      [metal, rough, surface]
  var LOOK = [[0, 0.82, S.SKIN], [0, 0.72, S.SILK], [1, 0.3, S.GOLD], [0, 0.35, 0], [0, 0.5, 0], [0, 0.45, S.SKIN], [0.35, 0.42, 0], [0.45, 0.45, 0]];

  function bytes(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function geometry(kind, lod) {
    var key = kind + lod; if (geos[key]) return geos[key]; var o = D[kind].lod[lod], n = o.n, q = new Uint16Array(bytes(o.p).buffer), P = new Float32Array(n * 3), i, c, j = bytes(o.j), w = bytes(o.w), t = bytes(o.t), a = bytes(o.a);
    for (i = 0; i < n; i++) for (c = 0; c < 3; c++) P[i * 3 + c] = o.lo[c] + q[i * 3 + c] * o.sc[c];
    var g = new THREE.BufferGeometry(), J = new Uint8Array(n * 4), W = new Float32Array(n * 4), MR = new Float32Array(n * 2), SF = new Float32Array(n), TG = new Float32Array(n * 2);
    for (i = 0; i < n; i++) { J[i * 4] = j[i * 2]; J[i * 4 + 1] = j[i * 2 + 1]; W[i * 4 + 1] = w[i] / 255; W[i * 4] = 1 - W[i * 4 + 1]; var L = LOOK[t[i]]; MR[i * 2] = L[0]; MR[i * 2 + 1] = L[1]; SF[i] = L[2]; TG[i * 2] = t[i]; TG[i * 2 + 1] = a[i] / 255; }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(o.i).buffer), 1)); g.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
    g.setAttribute('mr', new THREE.BufferAttribute(MR, 2)); g.setAttribute('surf', new THREE.BufferAttribute(SF, 1)); g.setAttribute('emis', new THREE.BufferAttribute(new Float32Array(n), 1)); g.setAttribute('aTag', new THREE.BufferAttribute(TG, 2));
    g.computeVertexNormals(); g.computeBoundingSphere(); g.boundingSphere.radius *= 1.25; return (geos[key] = g);
  }
  /* o: {skin, skin2, cloth, wrinkle, sheen}: colours sRGB, one program for every animal */
  function material(o) {
    function v(h) { var c = new THREE.Color(h); return { value: new V3(c.r, c.g, c.b) }; }
    var U = { uInk: { value: [v(o.skin).value, v(o.cloth || 0xa0142a).value, v(0xffc45a).value, v(0xefe4c8).value, v(o.dark || 0x241c16).value, v(0xa8786a).value, v(0x123fb0).value, v(0x2f6a42).value] }, uPale: v(o.skin2 || o.skin), uWr: { value: new V3(o.wrinkle || 0, o.sheen || 0, o.size || 1) } };
    var m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, skinning: true });
    m.onBeforeCompile = function (sh) {
      for (var k in U) sh.uniforms[k] = U[k];
      sh.vertexShader = 'attribute vec2 aTag; varying vec3 vCR; varying vec2 vTg;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCR = position; vTg = aTag;');
      sh.fragmentShader = ('uniform vec3 uInk[8]; uniform vec3 uPale, uWr; varying vec3 vCR; varying vec2 vTg; float bH;\n' + LG.People.NOISE + '\n' + sh.fragmentShader)
        .replace('#include <map_fragment>', '#include <map_fragment>\n { vec3 col = vec3(0.0); float ws = 0.0; for (int i = 0; i < 8; i++) { float w = max(0.0, 1.0 - abs(vTg.x - float(i))); col += uInk[i]*w; ws += w; } diffuseColor.rgb = col/max(ws, 0.001); if (vTg.x < 0.5) { float bl = pN(vCR*2.6/uWr.z); diffuseColor.rgb = mix(diffuseColor.rgb, uPale, smoothstep(0.42, 0.8, bl)); } }')
        .replace('#include <alphamap_fragment>', [
          '{ float sk = 1.0 - smoothstep(0.3, 0.7, vTg.x); vec3 r = vCR/uWr.z; bH = 0.0; float cdist = length(vViewPosition);',
          // a net of fine folds (elephant), or short hair lying along the body (cow)
          '  if (sk > 0.0 && cdist < 45.0) { vec3 q = r*vec3(7.0, 13.0, 8.0); q += (pN(r*5.0) - 0.5)*2.4; float fa = abs(pN(q) - 0.5)*2.0, fb = abs(pN(q*2.3 + 7.0) - 0.5)*2.0; float net = min(smoothstep(0.0, 0.24, fa), 0.35 + 0.65*smoothstep(0.0, 0.26, fb));',
          '    bH = net*uWr.x; diffuseColor.rgb *= mix(1.0, 0.86 + 0.14*net, uWr.x*sk); diffuseColor.rgb *= 0.86 + 0.28*pN(r*vec3(60.0, 14.0, 60.0)); }',
          '  if (vTg.x > 5.5) { float sc = length(fract(vec2(atan(vCR.x, vCR.z)*9.0 + floor(vCR.y*70.0)*0.5, vCR.y*70.0)) - 0.5); vec3 V = normalize(vViewPosition); float gz = 1.0 - abs(dot(normalize(vNormal), V)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.0, 0.26, 0.3), gz*0.7); diffuseColor.rgb *= 0.55 + 0.7*smoothstep(0.55, 0.2, sc); }',
          '  diffuseColor.rgb *= vTg.y; }', '#include <alphamap_fragment>'].join('\n'))
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (bH > 0.0) normal = pBump(-vViewPosition, normal, bH*0.0045*uWr.z, faceDirection);');
    };
    m.customProgramCacheKey = function () { return 'lg-beast'; }; m.extensions = { derivatives: true };
    return LG.surface(m, { attr: true, local: true, scale: 5, bump: 0.012, fade: 24, glow: 0 });
  }
  /* the joints stand where the sculpt's bones begin; chain: name -> parent */
  function skeleton(kind, tree) {
    var list = [], by = {};
    D[kind].bones.forEach(function (b) { var o = new THREE.Bone(); o.name = b.n; o.userData.at = b.a; list.push(o); by[b.n] = o; });
    D[kind].bones.forEach(function (b) { var p = by[tree(b.n)], q = p ? p.userData.at : [0, 0, 0]; by[b.n].position.set(b.a[0] - q[0], b.a[1] - q[1], b.a[2] - q[2]); if (p) p.add(by[b.n]); });
    return { list: list, by: by, root: by.body };
  }
  var TREE = {
    elephant: function (n) { return n === 'body' ? null : n === 't0' || n === 'earL' || n === 'earR' ? 'head' : n[0] === 't' && n.length === 2 ? 't' + (n[1] - 1) : /^[fh]l/.test(n) ? n[0] + 'u' + n[2] : 'body'; },
    cow: function (n) { return n === 'body' ? null : n === 'head' ? 'neck' : n === 'earL' || n === 'earR' ? 'head' : /^[fh]l/.test(n) ? n[0] + 'u' + n[2] : 'body'; },
    peacock: function (n) { return n === 'body' ? null : n === 'head' ? 'neck' : 'body'; }
  };
  function beast(scene, kind, mat, x, z, near) {
    var root = new THREE.Group(), g0 = geometry(kind, 0), g1 = geometry(kind, 1), sk = skeleton(kind, TREE[kind]), m = new THREE.SkinnedMesh(g0, mat), wp = new V3(); root.add(m); m.add(sk.root); root.updateMatrixWorld(true); m.bind(new THREE.Skeleton(sk.list));
    m.castShadow = m.receiveShadow = true; m.name = 'beast.' + kind; m.onBeforeRender = function (r, sc, cam) { this.getWorldPosition(wp); var g = wp.distanceTo(cam.position) < near ? g0 : g1; if (this.geometry !== g) this.geometry = g; };
    root.position.set(x, LG.ground(x, z), z); scene.add(root); return { root: root, mesh: m, j: sk.by, rest: sk.root.position.y };
  }

  /* ---------------------------------------------------------------- elephants */
  LG.Elephant = function (scene, x, z, royal) {
    var B = beast(scene, 'elephant', material({ skin: 0x6b635e, skin2: 0x857a72, cloth: royal ? 0xa8142c : 0x24508c, wrinkle: 1 }), x, z, 34), J = B.j, root = B.root;
    if (royal) {     // the howdah: a railed seat under a domed canopy on four turned posts
      var b = new LG.Builder(), G = { c: 0xffc45a, m: 1, r: 0.28, s: S.GOLD }, W = { c: 0x6a2c1a, r: 0.5, s: S.WOOD }, R = { c: 0xb01830, r: 0.7, s: S.SILK }, i, k;
      b.add(LG.box(1.24, 0.14, 1.5), W, 0, 0.0, 0); b.add(LG.box(1.32, 0.05, 1.58), G, 0, 0.08, 0); b.add(LG.box(1.32, 0.05, 1.58), G, 0, -0.08, 0); b.add(LG.box(1.08, 0.16, 1.32), R, 0, 0.18, 0);
      for (i = 0; i < 4; i++) { var px = i % 2 ? 0.56 : -0.56, pz = i < 2 ? 0.7 : -0.7; b.add(LG.lathe([[0.05, 0], [0.055, 0.05], [0.03, 0.1], [0.036, 0.3], [0.05, 0.36], [0.03, 0.42], [0.026, 1.1], [0.045, 1.16], [0.034, 1.22], [0.06, 1.3]], 14), G, px, 0.1, pz); }
      [[0, 0.7, 1.12, 0], [0, -0.7, 1.12, 0], [0.56, 0, 1.4, PI / 2], [-0.56, 0, 1.4, PI / 2]].forEach(function (r, ri) {
        b.add(LG.box(r[2], 0.04, 0.05), G, r[0], 0.46, r[1], 0, r[3], 0); var n = Math.round(r[2] / 0.12); for (k = 1; k < n; k++) { var u = (k / n - 0.5) * r[2]; b.add(LG.lathe([[0.012, 0], [0.026, 0.1], [0.012, 0.2], [0.02, 0.3]], 8), W, r[0] + (r[3] ? 0 : u), 0.14, r[1] + (r[3] ? u : 0)); }
        for (k = 0; k < Math.round(r[2] / 0.1); k++) { var u2 = (k + 0.5) * 0.1 - r[2] / 2; b.add(LG.lathe([[0.001, -0.13], [0.022, -0.1], [0.012, -0.03], [0.02, 0]], 7), k % 2 ? G : R, r[0] * 1.12 + (r[3] ? 0 : u2), 1.36, r[1] * 1.12 + (r[3] ? u2 : 0)); }
      });
      b.add(LG.box(1.34, 0.07, 1.64), G, 0, 1.4, 0); b.add(LG.flute([[0.66, 0], [0.7, 0.06], [0.68, 0.2], [0.56, 0.42], [0.34, 0.6], [0.12, 0.7], [0.05, 0.74]], 16, 0.05, 64), R, 0, 1.43, 0, 0, 0, 0, 0.98, 1, 1.18);
      for (i = 0; i < 16; i++) { var a = i / 16 * PI * 2; b.add(LG.tube([[Math.cos(a) * 0.69, 1.5, Math.sin(a) * 0.83], [Math.cos(a) * 0.66, 1.68, Math.sin(a) * 0.79], [Math.cos(a) * 0.4, 2.0, Math.sin(a) * 0.48], [Math.cos(a) * 0.08, 2.17, Math.sin(a) * 0.1]], function () { return 0.013; }, 10, 5), G); }
      b.add(LG.lathe([[0.06, 0], [0.1, 0.05], [0.05, 0.1], [0.08, 0.16], [0.03, 0.22], [0.012, 0.34], [0.001, 0.4]], 16), G, 0, 2.14, 0);
      var h = b.mesh(LG.mat({ local: true, photo: false, scale: 3, bump: 0.015, glow: 0 }), true); h.position.set(0, 2.98 - J.body.userData.at[1], -0.22 - J.body.userData.at[2]); J.body.add(h);
    }
    var el = { root: root, pos: root.position, yaw: 0, t: Math.random() * 10, path: null, pi: 0, speed: 1.3 }, gait = 0;
    el.update = function (dt) {
      el.t += dt; var moving = false, t = el.t, i;
      if (el.path && !el.wait) {
        var tg = el.path[el.pi], dx = tg[0] - el.pos.x, dz = tg[1] - el.pos.z, d = Math.hypot(dx, dz);
        if (d < 3) el.pi = (el.pi + 1) % el.path.length;
        else { el.yaw = K.dampAngle(el.yaw, Math.atan2(dx, dz), 1.2, dt); el.pos.x += Math.sin(el.yaw) * el.speed * dt; el.pos.z += Math.cos(el.yaw) * el.speed * dt; moving = true; }
      }
      el.pos.y = LG.ground(el.pos.x, el.pos.z); root.rotation.y = el.yaw; gait += ((moving ? 1 : 0) - gait) * Math.min(1, dt * 3);
      // an elephant's walk: the feet on one side follow each other a quarter beat apart
      var ph = t * 2.5 * el.speed / 1.3; [['h', 'L', 0], ['f', 'L', 0.25], ['h', 'R', 0.5], ['f', 'R', 0.75]].forEach(function (L) {
        var p = ph + L[2] * PI * 2, s = Math.sin(p), lift = Math.max(0, Math.cos(p)); J[L[0] + 'u' + L[1]].rotation.x = -s * 0.26 * gait; J[L[0] + 'l' + L[1]].rotation.x = lift * (L[0] === 'f' ? 0.42 : 0.34) * gait;
      });
      J.body.position.y = B.rest + Math.sin(ph * 2) * 0.025 * gait; J.body.rotation.z = Math.sin(ph) * 0.022 * gait; J.body.rotation.x = Math.sin(t * 0.9) * 0.004;
      J.head.rotation.set(Math.sin(ph * 2 + 0.6) * 0.03 * gait + Math.sin(t * 0.7) * 0.02, Math.sin(t * 0.41) * 0.12, 0);
      var curl = Math.max(0, Math.sin(t * 0.23)) * (1 - gait * 0.7); for (i = 0; i < 7; i++) J['t' + i].rotation.set(Math.sin(t * 1.2 - i * 0.5) * 0.05 - curl * (i > 2 ? 0.24 : 0.02), 0, Math.sin(t * 0.8 - i * 0.42) * 0.055);
      var fl = Math.pow(Math.max(0, Math.sin(t * 1.7)), 3) * 0.55; J.earL.rotation.y = 0.05 + fl; J.earR.rotation.y = -0.05 - fl;
      J.tail.rotation.set(0.05, 0, Math.sin(t * 2.6) * 0.22);
    };
    return el;
  };

  /* ---------------------------------------------------------------- cattle */
  LG.Cattle = function (scene, spots) {
    var coats = [material({ skin: 0xd8d0c2, skin2: 0xf0eadf, cloth: 0xc02818, wrinkle: 0.12, size: 0.45 }), material({ skin: 0x8a5a38, skin2: 0xb07a50, cloth: 0xe0a020, wrinkle: 0.12, size: 0.45 }), material({ skin: 0x9a928a, skin2: 0xcfc6ba, cloth: 0x2a62a8, wrinkle: 0.12, size: 0.45 })];
    var cows = spots.map(function (sp, i) { var B = beast(scene, 'cow', coats[i % 3], sp[0], sp[1], 14), s = 0.94 + Math.random() * 0.14; B.root.scale.setScalar(s); B.root.rotation.y = Math.random() * 6.28; return { b: B, t: Math.random() * 30, yaw: B.root.rotation.y, g: 0, e: 0 }; });
    return { update: function (dt) {
      cows.forEach(function (c) {
        var t = c.t += dt, r = c.b.root, J = c.b.j, w = t % 22, walk = w < 5, eat = w > 7 && w < 19;
        if (walk) { c.yaw += Math.sin(t * 0.2) * dt * 0.3; r.position.x += Math.sin(c.yaw) * dt * 0.6; r.position.z += Math.cos(c.yaw) * dt * 0.6; if (LG.collide) { var q = LG.collide(r.position.x, r.position.z, 0.9, r.position.y); if (q[0] !== r.position.x || q[1] !== r.position.z) c.yaw += dt * 2.5; r.position.x = q[0]; r.position.z = q[1]; } r.position.y = LG.ground(r.position.x, r.position.z); r.rotation.y = c.yaw; }
        c.g += ((walk ? 1 : 0) - c.g) * Math.min(1, dt * 4); c.e += ((eat ? 1 : 0) - c.e) * Math.min(1, dt * 1.6);
        var ph = t * 4.2; [['h', 'L', 0], ['f', 'L', 0.25], ['h', 'R', 0.5], ['f', 'R', 0.75]].forEach(function (L) { var p = ph + L[2] * PI * 2; J[L[0] + 'u' + L[1]].rotation.x = -Math.sin(p) * 0.3 * c.g; J[L[0] + 'l' + L[1]].rotation.x = Math.max(0, Math.cos(p)) * 0.5 * c.g * (L[0] === 'f' ? 1 : 0.8); });
        J.neck.rotation.x = c.e * 0.95 + Math.sin(ph * 2) * 0.03 * c.g; J.head.rotation.x = c.e * 0.25 + Math.sin(t * 5) * 0.03 * c.e; J.head.rotation.y = Math.sin(t * 0.37) * 0.3 * (1 - c.e);
        var fl = Math.pow(Math.max(0, Math.sin(t * 2.3)), 6) * 0.5; J.earL.rotation.z = fl; J.earR.rotation.z = -fl; J.tail.rotation.z = Math.sin(t * 2.1) * 0.35;
      });
    } };
  };

  /* ---------------------------------------------------------------- peacocks */
  var featherTex = null;
  function feather() {
    return featherTex || (featherTex = LG.tex(128, 512, function (g, w, h) {
      g.clearRect(0, 0, w, h); var c = w / 2, i, y;
      for (i = 0; i < 420; i++) { y = h * (0.06 + 0.94 * i / 420); var tip = 1 - y / h, l = (tip > 0.75 ? 0.46 * Math.sqrt(Math.max(0, 1 - Math.pow((tip - 0.75) / 0.25, 2))) + 0.02 : 0.17 + 0.29 * Math.pow(tip / 0.75, 1.6)) * w; [-1, 1].forEach(function (k) { g.strokeStyle = ['#1f6a34', '#2f8a40', '#6a7a24', '#15523a'][(i * 7 + (k > 0 ? 2 : 0)) % 4]; g.lineWidth = tip > 0.5 ? 2.6 : 1.5; g.beginPath(); g.moveTo(c, y); g.quadraticCurveTo(c + k * l * 0.5, y - 5, c + k * l, y - 16 - (i % 3) * 2); g.stroke(); }); }
      g.strokeStyle = '#d8d0a8'; g.lineWidth = 3; g.beginPath(); g.moveTo(c, h); g.lineTo(c, h * 0.16); g.stroke();
      [[0.44, 0.115, '#a8842a'], [0.34, 0.09, '#c89a38'], [0.27, 0.07, '#1fa0a0'], [0.17, 0.045, '#101c6a']].forEach(function (e) { g.fillStyle = e[2]; g.beginPath(); g.ellipse(c, h * 0.155, w * e[0], h * e[1], 0, 0, PI * 2); g.fill(); });
    }));
  }
  LG.Peacocks = function (scene, spots) {
    if (!spots.length) return { update: function () {} };
    // the train: three rows of feathers; the shader opens them from a trailing sheaf into a wheel
    var A = [], I = [], P = [], n = 0; [[0.58, 19], [0.8, 23], [1, 27]].forEach(function (row, ri) { for (var i = 0; i < row[1]; i++) { var a = i / (row[1] - 1) * 2 - 1; for (var s = 0; s <= 3; s++) for (var e = -1; e <= 1; e += 2) { A.push(a, s / 3, e, row[0]); P.push(0, 0.5 * s / 3, -s / 3); } for (s = 0; s < 3; s++) { var q = n + s * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } n += 8; } });
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map(function (v, i) { return i % 3 === 2 ? 1 : 0; }), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(A.length / 2, 2)); g.attributes.uv.array = new Float32Array(A.length / 2); g.setAttribute('aF', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); g.boundingSphere = new THREE.Sphere(new V3(0, 0.5, -0.4), 1.9);
    function train() {
      var u = { uOpen: { value: 0 }, uQ: { value: 0 } }, m = new THREE.MeshStandardMaterial({ map: feather(), roughness: 0.42, metalness: 0.35, side: THREE.DoubleSide, alphaTest: 0.35 }); m.userData.u = u;
      m.onBeforeCompile = function (sh) {
        sh.uniforms.uOpen = u.uOpen; sh.uniforms.uQ = u.uQ;
        sh.vertexShader = ('attribute vec4 aF; uniform float uOpen, uQ; vec3 fPos, fNor;\nvoid fTrain(){ float a = aF.x, r = aF.y, o = uOpen; vec3 shut = normalize(vec3(a*0.13*aF.w, -0.13 + 0.05*(1.0 - a*a) - r*0.1, -1.0)); float an = a*1.75; vec3 fan = normalize(vec3(sin(an), cos(an)*0.98 + 0.06, -0.3 + 0.16*r)); vec3 d = normalize(mix(shut, fan, o)); float L = mix(1.35, 1.3, o)*aF.w; vec3 up = normalize(mix(vec3(0.0, 1.0, 0.0), vec3(0.0, 0.25, 1.0), o)); vec3 sd = normalize(cross(d, up)); fNor = cross(sd, d); fPos = vec3(0.0, 0.0, -0.02*aF.w) + d*r*L + sd*aF.z*mix(0.05, 0.095, o)*aF.w; fPos += fNor*(sin(uQ*40.0 + a*30.0)*0.006*o*r - (1.0 - aF.w)*0.05*(0.3 + o)); }\n' + sh.vertexShader)
          .replace('#include <uv_vertex>', 'vUv = vec2(aF.z*0.5 + 0.5, aF.y); fTrain();').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = fNor;').replace('#include <begin_vertex>', 'vec3 transformed = fPos;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = pow(diffuseColor.rgb, vec3(2.1)); diffuseColor.rgb *= mix(vec3(0.55, 1.0, 0.75), vec3(1.15, 0.95, 0.5), 0.5 + 0.5*sin(vUv.y*9.0));');
      };
      m.customProgramCacheKey = function () { return 'lg-train'; }; return m;
    }
    var skinM = material({ skin: 0x1a4ab8, wrinkle: 0, sheen: 1 }), crestM = LG.m(0x1c56c8, { r: 0.4, m: 0.3 }), cg = LG.joinGeo([-2, -1, 0, 1, 2].reduce(function (l, k) { l.push(LG.tube([[0, 0, 0], [k * 0.006, 0.03, -0.004], [k * 0.014, 0.062 - Math.abs(k) * 0.004, -0.012]], function () { return 0.0012; }, 4, 4), new THREE.SphereGeometry(0.0062, 7, 5).translate(k * 0.014, 0.064 - Math.abs(k) * 0.004, -0.012)); return l; }, []));
    var birds = spots.map(function (sp) {
      var B = beast(scene, 'peacock', skinM, sp[0], sp[1], 9), f = new THREE.Mesh(g, train()); f.position.set(0, 0.47 - B.j.body.userData.at[1], -0.16 - B.j.body.userData.at[2]); B.j.body.add(f); var cr = new THREE.Mesh(cg, crestM); cr.position.set(0, 0.982 - B.j.head.userData.at[1], 0.272 - B.j.head.userData.at[2]); B.j.head.add(cr);
      B.root.scale.setScalar(1.12); B.root.rotation.y = Math.random() * 6.28; return { b: B, u: f.material.userData.u, t: Math.random() * 30, yaw: B.root.rotation.y, o: 0 };
    });
    return { update: function (dt) {
      birds.forEach(function (p) {
        var t = p.t += dt, c = (t % 26) / 26, open = c < 0.5 ? LG.smooth(0.04, 0.13, c) * LG.smooth(0.5, 0.42, c) : 0, J = p.b.j, r = p.b.root, step = c > 0.62 && c < 0.8 ? 1 : 0; p.u.uOpen.value = open; p.u.uQ.value = t;
        p.o += (step - p.o) * Math.min(1, dt * 4); if (step) { p.yaw += Math.sin(t * 0.7) * dt * 0.8; r.position.x += Math.sin(p.yaw) * dt * 0.42; r.position.z += Math.cos(p.yaw) * dt * 0.42; r.position.y = LG.ground(r.position.x, r.position.z); } else p.yaw += Math.sin(t * 0.3) * dt * 0.25 * open; r.rotation.y = p.yaw;
        var ph = t * 6; J.legL.rotation.x = Math.sin(ph) * 0.45 * p.o; J.legR.rotation.x = -Math.sin(ph) * 0.45 * p.o; J.body.rotation.x = -open * 0.12;
        var peck = c > 0.84 && c < 0.96 ? Math.pow(Math.max(0, Math.sin(t * 2.4)), 2) : 0; J.neck.rotation.set(peck * 1.9 + Math.sin(ph * 2) * 0.12 * p.o - open * 0.12, Math.sin(t * 0.8) * 0.25 * (1 - open), 0); J.head.rotation.set(-peck * 0.5, Math.sin(t * 1.3) * 0.35, 0);
      });
    } };
  };
})();
