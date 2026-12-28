/* CROWNLANDS stained glass. The pictures are painted once in code (lancets with medallions, and a rose), every window is a
   pane that glows inside by day and outside after dusk, and the sun really comes through: each window throws its colours on
   the floor and on the wall across from it, with a shaft of lit air in between.
     CL.Glass.room({x, y, z, yaw, hw, z0, z1, floor})  -> index of a hall (local box the light may fall in)
     CL.Glass.pane(at, w, h, design, room, o)          at(u, v, n) -> world point of the window plane (n = outward)
     CL.Glass.done(scene)   CL.Glass.update(sunDir, sunColour, night, lamp)                                          */
(function () {
  'use strict';
  var CL = window.CL, K = OASIS.Kit, ML = CL.ML, V3 = THREE.Vector3, PI = Math.PI, panes = [], rooms = [], G = CL.Glass = { n: 0 }, S = 2048, LW = 300, LH = 1400, ROSE = [0, 1408, 636];
  var U = { uGSun: { value: new V3(0, 1, 0) }, uGCol: { value: new V3() }, uGSky: { value: new V3() }, uGLamp: { value: 0 }, uRo: { value: [] }, uRb: { value: [] } };

  function paint() {
    var c = document.createElement('canvas'); c.width = c.height = S; var g = c.getContext('2d'), r = K.rng(90210); g.fillStyle = '#060505'; g.fillRect(0, 0, S, S);
    var RUBY = [150, 16, 22], SAPH = [18, 44, 150], GOLD = [226, 160, 34], EMER = [16, 110, 62], VIO = [92, 30, 130], SKYB = [70, 140, 205], PEARL = [238, 226, 196], AMB = [206, 96, 20];
    function col(k, v) { v = (v || 1) * (.68 + r() * .62); var j = (r() - .5) * 14; return 'rgb(' + Math.min(255, k[0] * v + j | 0) + ',' + Math.min(255, k[1] * v + j | 0) + ',' + Math.min(255, k[2] * v + j | 0) + ')'; }
    function cell(pts, k, v) { g.beginPath(); pts.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); g.fillStyle = col(k, v); g.fill(); g.lineWidth = 3.4; g.strokeStyle = '#080706'; g.stroke(); }
    function wedge(x, y, a, b, r0, r1, k) { var p = [], n = 5, i; for (i = 0; i <= n; i++) p.push([x + Math.cos(a + (b - a) * i / n) * r1, y + Math.sin(a + (b - a) * i / n) * r1]); for (i = n; i >= 0; i--) p.push([x + Math.cos(a + (b - a) * i / n) * r0, y + Math.sin(a + (b - a) * i / n) * r0]); cell(p, k); }
    function ring(x, y, r0, r1, n, ks, o) { for (var i = 0; i < n; i++) wedge(x, y, (i + (o || 0)) / n * 2 * PI, (i + 1 + (o || 0)) / n * 2 * PI, r0, r1, ks[i % ks.length]); }
    var motif = [
      function (x, y, s) { cell([[x - s, y + s * .5], [x - s, y - s * .55], [x - s * .5, y], [x, y - s * .85], [x + s * .5, y], [x + s, y - s * .55], [x + s, y + s * .5]], GOLD, 1.25); cell([[x - s, y + s * .5], [x + s, y + s * .5], [x + s, y + s * .8], [x - s, y + s * .8]], RUBY, 1.3); },                 // crown
      function (x, y, s) { cell([[x - s * .13, y + s * .3], [x - s * .13, y - s * .8], [x, y - s * 1.05], [x + s * .13, y - s * .8], [x + s * .13, y + s * .3]], PEARL, 1.1); cell([[x - s * .55, y + s * .3], [x + s * .55, y + s * .3], [x + s * .55, y + s * .46], [x - s * .55, y + s * .46]], GOLD, 1.3); cell([[x - s * .1, y + s * .46], [x + s * .1, y + s * .46], [x + s * .1, y + s], [x - s * .1, y + s]], AMB); },   // sword
      function (x, y, s) { for (var i = 0; i < 12; i++) { var a = i / 12 * 2 * PI, b = a + PI / 12, d = a - PI / 12; cell([[x + Math.cos(d) * s * .5, y + Math.sin(d) * s * .5], [x + Math.cos(a) * s * 1.05, y + Math.sin(a) * s * 1.05], [x + Math.cos(b) * s * .5, y + Math.sin(b) * s * .5]], i % 2 ? AMB : GOLD, 1.3); } ring(x, y, 0, s * .5, 6, [GOLD, PEARL]); },          // sun
      function (x, y, s) { cell([[x - s * .12, y + s], [x - s * .1, y], [x + s * .1, y], [x + s * .12, y + s]], AMB); [[0, -.62, .42], [-.5, -.25, .36], [.5, -.25, .36], [-.28, .12, .3], [.28, .12, .3]].forEach(function (q) { ring(x + q[0] * s, y + q[1] * s, 0, q[2] * s, 7, [EMER, [40, 140, 60], EMER]); }); },                                                    // tree
      function (x, y, s) { cell([[x - s * .45, y + s * .7], [x - s * .3, y - s * .3], [x + s * .3, y - s * .3], [x + s * .45, y + s * .7]], GOLD, 1.3); cell([[x - s * .55, y - s * .3], [x, y - s], [x + s * .55, y - s * .3]], AMB, 1.2); cell([[x - s * .16, y + s * .45], [x, y - s * .15], [x + s * .16, y + s * .45]], PEARL, 1.4); cell([[x - s * .6, y + s * .7], [x + s * .6, y + s * .7], [x + s * .5, y + s * .9], [x - s * .5, y + s * .9]], SAPH, 1.4); },   // the ninth lamp
      function (x, y, s) { cell([[x - s, y - s * .2], [x - s * .35, y - s * .75], [x - s * .1, y - s * .1]], SKYB, 1.1); cell([[x + s, y - s * .2], [x + s * .35, y - s * .75], [x + s * .1, y - s * .1]], SKYB, 1.1); cell([[x, y - s], [x + s * .2, y - s * .5], [x + s * .1, y + s * .4], [x - s * .1, y + s * .4], [x - s * .2, y - s * .5]], PEARL, 1.1); cell([[x - s * .1, y + s * .4], [x + s * .1, y + s * .4], [x + s * .4, y + s], [x - s * .4, y + s]], SKYB); }];   // the griffin's wings
    var D = [[RUBY, SAPH, 0], [SAPH, RUBY, 2], [SAPH, GOLD, 4], [EMER, RUBY, 3], [VIO, GOLD, 5], [RUBY, GOLD, 1]];
    D.forEach(function (d, di) {
      var X = di * 316 + 2, x0 = X + 30, x1 = X + LW - 30, cx = X + LW / 2, y, i, j, k; g.save(); g.beginPath(); g.rect(X, 0, LW, LH); g.clip();
      for (j = 0; j < 50; j++) for (i = -1; i < 9; i++) { var qx = x0 + (i + (j & 1) * .5) * 34, qy = j * 29; cell([[qx, qy], [qx + 17, qy - 29], [qx + 34, qy], [qx + 17, qy + 29]], (i + j * 3) % 11 === 0 ? GOLD : (i * 7 + j) % 5 === 0 ? PEARL : d[0], (i + j) % 3 ? .75 : 1.05); }
      for (k = 0; k < 6; k++) { y = 130 + k * 232; ring(cx, y, 84, 104, 20, [GOLD, d[1], GOLD, PEARL]); ring(cx, y, 0, 84, 10, [d[1], SAPH, d[1], VIO], .5); motif[(d[2] + k) % 6](cx, y, 52); ring(cx, y + 116, 0, 26, 8, [PEARL, GOLD]); [-1, 1].forEach(function (s) { ring(cx + s * 96, y + 116, 0, 24, 6, [d[1], GOLD]); }); }
      [X, x1].forEach(function (bx) { for (j = 0; j < 36; j++) { cell([[bx, j * 40], [bx + 30, j * 40], [bx + 30, j * 40 + 28], [bx, j * 40 + 28]], j % 3 === 0 ? RUBY : j % 3 === 1 ? SAPH : EMER, 1.1); cell([[bx, j * 40 + 28], [bx + 30, j * 40 + 28], [bx + 30, j * 40 + 40], [bx, j * 40 + 40]], PEARL, 1.1); } });
      g.fillStyle = '#050505'; for (j = 1; j < 10; j++) g.fillRect(X, j * 140 - 3, LW, 7); g.restore();
    });
    (function () { var X = 660, Y = 1408, w = 300, h = 636, i, j; g.save(); g.beginPath(); g.rect(X, Y, w, h); g.clip(); for (j = 0; j < 26; j++) for (i = -1; i < 8; i++) { var qx = X + (i + (j & 1) * .5) * 43, qy = Y + j * 28; cell([[qx, qy], [qx + 21, qy - 28], [qx + 43, qy], [qx + 21, qy + 28]], (i * 5 + j * 3) % 17 === 0 ? GOLD : (i + j * 2) % 9 === 0 ? SKYB : PEARL, .8); } ring(X + 150, Y + 230, 66, 84, 18, [GOLD, SAPH]); ring(X + 150, Y + 230, 0, 66, 8, [RUBY, SAPH]); motif[0](X + 150, Y + 234, 40); g.restore(); })();
    /* the rose */ var R = 318, x = ROSE[0] + R, y = ROSE[1] + R; ring(x, y, 0, R, 24, [SAPH, VIO]); ring(x, y, 262, 312, 36, [RUBY, GOLD, SAPH, PEARL]); for (var i = 0; i < 12; i++) { var a = i / 12 * 2 * PI + PI / 12; ring(x + Math.cos(a) * 214, y + Math.sin(a) * 214, 30, 46, 10, [GOLD, PEARL]); ring(x + Math.cos(a) * 214, y + Math.sin(a) * 214, 0, 30, 6, i % 2 ? [RUBY, AMB] : [EMER, SKYB]); wedge(x, y, a - .2, a + .2, 84, 164, i % 2 ? RUBY : SAPH); wedge(x, y, a - .1, a + .1, 100, 150, GOLD); } ring(x, y, 60, 82, 20, [GOLD, PEARL]); motif[2](x, y, 56);
    /* age: streaks and grime */ g.globalCompositeOperation = 'multiply'; for (i = 0; i < 900; i++) { var gx = r() * S, gw = 1 + r() * 7, gy = r() * S; g.fillStyle = 'rgba(90,78,60,' + (.05 + r() * .16) + ')'; g.fillRect(gx, gy, gw, 60 + r() * 340); }
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  }
  G.room = function (o) { rooms.push(o); return rooms.length - 1; };
  G.pane = function (at, w, h, d, room, o) { panes.push({ p: [at(-w / 2, 0, 0), at(w / 2, 0, 0), at(w / 2, h, 0), at(-w / 2, h, 0)], n: at(0, 0, 1).sub(at(0, 0, 0)).normalize(), w: w, h: h, d: d, room: room == null ? -1 : room, rose: o && o.rose }); G.n++; };
  function uvOf(q) { if (q.rose) return [ROSE[0] / S, 1 - (ROSE[1] + ROSE[2]) / S, (ROSE[0] + ROSE[2]) / S, 1 - ROSE[1] / S]; if (q.d === 6) return [660 / S, 1 - 2044 / S, 960 / S, 1 - (2044 - Math.min(636, q.h / q.w * 300)) / S]; var x = (q.d % 6) * 316 + 2, k = Math.min(LH, q.h / q.w * LW * 1.02), y1 = LH; return [x / S, 1 - y1 / S, (x + LW) / S, 1 - (y1 - k) / S]; }

  G.done = function (scene) {
    if (!panes.length) return; var tex = paint(); U.uGT = { value: tex };
    rooms.forEach(function (r) { U.uRo.value.push(new THREE.Vector4(r.x, r.y + r.floor, r.z, r.yaw)); U.uRb.value.push(new THREE.Vector4(r.hw, r.z0, r.z1, r.h || 12)); }); var NR = Math.max(1, rooms.length); if (!rooms.length) { U.uRo.value.push(new THREE.Vector4()); U.uRb.value.push(new THREE.Vector4()); }
    /* the panes */
    var P = [], N = [], T = [], I = [], p2 = [], n2 = [], t2 = [], q2 = [], i2 = [], p3 = [], n3 = [], q3 = [], t3 = [], i3 = [], k;
    panes.forEach(function (q) {
      var b = P.length / 3, u = uvOf(q), uv = [[u[0], u[1]], [u[2], u[1]], [u[2], u[3]], [u[0], u[3]]]; if (q.rose) { var A = q.p[0], ex = q.p[1].clone().sub(A), ey = q.p[3].clone().sub(A); for (k = 0; k <= 40; k++) { var an = (k - 1) / 40 * 2 * PI, cu = k ? .5 + Math.cos(an) * .5 : .5, cv = k ? .5 + Math.sin(an) * .5 : .5; P.push(A.x + ex.x * cu + ey.x * cv, A.y + ex.y * cu + ey.y * cv, A.z + ex.z * cu + ey.z * cv); N.push(q.n.x, q.n.y, q.n.z); T.push(u[0] + (u[2] - u[0]) * cu, u[1] + (u[3] - u[1]) * cv); if (k) I.push(b, b + k, b + (k % 40) + 1); } } else q.p.forEach(function (v, i) { P.push(v.x, v.y, v.z); N.push(q.n.x, q.n.y, q.n.z); T.push(uv[i][0], uv[i][1]); }); if (!q.rose) I.push(b, b + 1, b + 2, b, b + 2, b + 3); if (q.room < 0) return;
      for (k = 0; k < 2; k++) { b = p2.length / 3; q.p.forEach(function (v, i) { p2.push(v.x, v.y, v.z); n2.push(q.n.x, q.n.y, q.n.z); t2.push(uv[i][0], uv[i][1]); q2.push(q.room, k); }); i2.push(b, b + 1, b + 2, b, b + 2, b + 3); }
      var m = 5, a = q.p[0], c = q.p[1], e = q.p[3]; function sheet(x0, y0, z0, x1, y1, z1, tu, tv) { b = p3.length / 3; [[x0, y0, z0, 0, 0], [x1, y1, z1, 0, 1], [x1, y1, z1, 1, 1], [x0, y0, z0, 1, 0]].forEach(function (v) { p3.push(v[0], v[1], v[2]); n3.push(q.n.x, q.n.y, q.n.z); q3.push(q.room, v[3], v[4], 1 / m); t3.push(tu, tv); }); i3.push(b, b + 1, b + 2, b, b + 2, b + 3); }
      for (k = 0; k < m; k++) { var f = (k + .5) / m; sheet(a.x + (c.x - a.x) * f, a.y, a.z + (c.z - a.z) * f, e.x + (c.x - a.x) * f, e.y, e.z + (c.z - a.z) * f, u[0] + (u[2] - u[0]) * f, (u[1] + u[3]) / 2); }
      for (k = 0; k < 3; k++) { f = (k + .5) / 3; var Y = a.y + (e.y - a.y) * f; sheet(a.x, Y, a.z, c.x, Y, c.z, (u[0] + u[2]) / 2, u[1] + (u[3] - u[1]) * f); }
    });
    function geo(p, n, t, ix) { var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(ix); return g; }
    var gm = new THREE.MeshStandardMaterial({ roughness: .22, metalness: 0, side: THREE.DoubleSide }); gm.shadowSide = THREE.DoubleSide;
    ML.patch(gm, 'glass', function (sh) {
      Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGU; varying vec3 vGN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGU = uv; vGN = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGT; uniform vec3 uGSun, uGCol, uGSky; uniform float uGLamp; varying vec2 vGU; varying vec3 vGN;')
        .replace('#include <color_fragment>', 'vec3 gt = texture2D(uGT, vGU).rgb; gt *= gt*.35+.75; diffuseColor.rgb = gt*.26+.006;')
        .replace('#include <emissivemap_fragment>', '{ float into = max(dot(vGN, uGSun), 0.); vec3 day = uGSky*2.4 + uGCol*into*1.5; totalEmissiveRadiance += gl_FrontFacing ? gt*vec3(1.6,.95,.45)*uGLamp*1.15 : gt*(day + .012); }');
    });
    var m1 = new THREE.Mesh(geo(P, N, T, I), gm); m1.castShadow = true; m1.receiveShadow = false; m1.frustumCulled = false; m1.userData.lod = false; m1.userData.noCull = true; m1.name = 'glass'; scene.add(m1);
    if (!p2.length) return;
    var HEAD = 'uniform vec3 uGSun, uGCol; uniform vec4 uRo[' + NR + '], uRb[' + NR + ']; vec3 loc(int i, vec3 w){ vec3 d = w-uRo[i].xyz; float c = cos(uRo[i].w), s = sin(uRo[i].w); return vec3(d.x*c-d.z*s, d.y, d.x*s+d.z*c); } vec3 dirL(int i, vec3 d){ float c = cos(uRo[i].w), s = sin(uRo[i].w); return vec3(d.x*c-d.z*s, d.y, d.x*s+d.z*c); }\n';
    /* pools of colour on the floor (k 0) and on the far wall (k 1): the window itself, slid along the sun's rays */
    var g2 = geo(p2, n2, t2, i2); g2.setAttribute('aQ', new THREE.Float32BufferAttribute(q2, 2));
    var pm = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: HEAD + ['attribute vec2 aQ; varying vec2 vU; varying vec3 vL; varying float vA; varying vec4 vB;', 'void main(){ int i = int(aQ.x+.5); vec3 p = loc(i, position), d = dirL(i, uGSun), n = dirL(i, normal); vec4 b = uRb[i]; float into = dot(n, d); vA = smoothstep(.05, .3, into)*smoothstep(.02, .1, uGSun.y); vU = uv; vB = b; float t;',
        ' if (aQ.y < .5) { t = p.y/max(d.y, .02); p -= d*t; p.y = .03; vA *= .35+.65*d.y; } else { if (abs(n.x) > .6) { t = (p.x+sign(n.x)*(b.x-.05))/(abs(d.x) < .02 ? .02*sign(n.x) : d.x); p -= d*t; } else vA = 0.; vA *= .6; }',
        ' if (vA < .002) { gl_Position = vec4(2., 2., 2., 1.); return; } vL = p; float c = cos(uRo[i].w), s = sin(uRo[i].w); vec3 w = vec3(p.x*c+p.z*s, p.y, -p.x*s+p.z*c)+uRo[i].xyz; gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.); }'].join('\n'),
      fragmentShader: 'uniform sampler2D uGT; uniform vec3 uGCol; varying vec2 vU; varying vec3 vL; varying float vA; varying vec4 vB; void main(){ if (abs(vL.x) > vB.x || vL.z < vB.y || vL.z > vB.z || vL.y < 0. || vL.y > vB.w) discard; vec3 c = textureLod(uGT, vU, 3.).rgb*.7 + textureLod(uGT, vU, 5.).rgb*.5; gl_FragColor = vec4(c*uGCol*vA*.34, 1.); }' });
    var m2 = new THREE.Mesh(g2, pm); m2.frustumCulled = false; m2.renderOrder = 3; m2.userData.lod = false; m2.userData.noCull = true; m2.name = 'glass-light'; scene.add(m2);
    /* lit air: thin sheets from the window along the rays until they meet floor or wall */
    var g3 = geo(p3, n3, t3, i3); g3.setAttribute('aQ', new THREE.Float32BufferAttribute(q3, 4));
    var sm = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      vertexShader: HEAD + ['attribute vec4 aQ; varying vec2 vU, vE; varying float vA; varying vec3 vW;', 'void main(){ int i = int(aQ.x+.5); vec3 p = loc(i, position), d = dirL(i, uGSun), n = dirL(i, normal); vec4 b = uRb[i]; vA = smoothstep(.05, .3, dot(n, d))*smoothstep(.02, .1, uGSun.y)*aQ.w; vU = uv; vE = aQ.yz;',
        ' if (vA < .002) { gl_Position = vec4(2., 2., 2., 1.); return; } float t = p.y/max(d.y, .02); if (abs(n.x) > .6) t = min(t, 2.*b.x/max(abs(d.x), .02)); vec3 w = position-uGSun*t*aQ.y; vW = w; gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.); }'].join('\n'),
      fragmentShader: 'uniform sampler2D uGT; uniform vec3 uGCol; varying vec2 vU, vE; varying float vA; varying vec3 vW; void main(){ vec3 c = textureLod(uGT, vU, 7.).rgb*.6+.22; float e = smoothstep(0., .22, vE.y)*smoothstep(1., .78, vE.y)*(1.-vE.x*.85)*smoothstep(1.2, 5., length(vW-cameraPosition)); gl_FragColor = vec4(c*uGCol*vec3(1.,.93,.8)*vA*e*.10, 1.); }' });
    var m3 = new THREE.Mesh(g3, sm); m3.frustumCulled = false; m3.renderOrder = 4; m3.userData.lod = false; m3.userData.noCull = true; m3.name = 'glass-shafts'; scene.add(m3); G.meshes = [m1, m2, m3];
  };
  /* rooms near the eye go to every material, so the inside of a hall is dim and the windows matter */
  G.near = function (cam) { var U2 = ML.U, n = 0; for (var i = 0; i < rooms.length && n < 8; i++) { var r = rooms[i]; if (Math.hypot(r.x - cam.x, r.z - cam.z) > 150) continue; U2.uRoA.value[n].set(r.x, r.y + r.floor, r.z, r.yaw); U2.uRoB.value[n].set(r.hw, r.z0, r.z1, (r.h || 12) + (r.up || 0)); n++; } U2.uRoN.value = n; };
  /* 0 in the open .. 1 well inside a room */
  G.inside = function (p) { for (var i = 0; i < rooms.length; i++) { var r = rooms[i], dx = p.x - r.x, dz = p.z - r.z, c = Math.cos(r.yaw), s = Math.sin(r.yaw), u = dx * c - dz * s, v = dx * s + dz * c, h = p.y - r.y; if (Math.abs(u) < r.hw + .5 && v > r.z0 - .5 && v < r.z1 && h > -.5 && h < (r.h || 12) + (r.up || 0)) return CL.ss(-.2, 3.5, r.z1 - v); } return 0; };
  G.update = function (dir, col, amb, lamp) { U.uGSun.value.copy(dir); U.uGCol.value.set(col[0], col[1], col[2]); U.uGSky.value.set(amb[0], amb[1], amb[2]); U.uGLamp.value = lamp; };
})();
