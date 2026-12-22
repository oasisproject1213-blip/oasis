/* CROWNLANDS land: eroded terrain (baked offline, see places.js), splat-mapped ground, mountains to the horizon,
   river and lake, forests, meadows, rocks. Walls and houses live in town.js.
     CL.height(x, z)  ground height     CL.ground(x, z)  what feet stand on (bridge deck, lake bed)
     CL.collide(p, r) pushes out of walls, houses, trees      CL.addCircle / CL.addBox  register a collider
     CL.Land(scene, renderer, sky)  builds everything and returns {update, ready} */
(function () {
  'use strict';
  var CL = window.CL, K = OASIS.Kit, ML = CL.ML, PL = CL.PLACES, ss = CL.ss, dist = CL.dist, V3 = THREE.Vector3;
  var P, N, HALF = 700, STEP = 2, H, OH, OP, AO, FL, OA, OF, hi, lo;
  function unpack() {
    var o = CL.assets.data.land, b = new Uint8Array(o.buf, o.at), at = 0;
    function h16(q) { var P = q.P, n = P * P, A = b.subarray(at, at + n), B = b.subarray(at + n, at + 2 * n), u = new Uint16Array(n), f = new Float32Array(n), k = (q.hi - q.lo) / 65535; at += 2 * n;
      for (var j = 0, a = 0; j < P; j++) for (var i = 0; i < P; i++, a++) { var z = A[a] | B[a] << 8, d = (z >> 1) ^ -(z & 1), l = i ? u[a - 1] : 0, t = j ? u[a - P] : 0, c = i && j ? u[a - P - 1] : 0; u[a] = l + t - c + d; f[a] = u[a] * k + q.lo; } return f; }
    function u8(P) { var n = P * P, A = b.slice(at, at + n); at += n; for (var i = 0; i < n; i++) if (i % P) A[i] = A[i] + A[i - 1]; return A; }
    P = o.h.i.P; N = P - 1; OP = o.h.o.P; H = h16(o.h.i); OH = h16(o.h.o); AO = u8(P); FL = u8(P); OA = u8(OP); OF = u8(OP);
  }
  CL.openLand = function () { if (!H) unpack(); };
  function bil(A, P, half, st, x, z) { var fx = (x + half) / st, fz = (z + half) / st, m = P - 1.001; fx = fx < 0 ? 0 : fx > m ? m : fx; fz = fz < 0 ? 0 : fz > m ? m : fz; var ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz, a = iz * P + ix; return (A[a] * (1 - u) + A[a + 1] * u) * (1 - v) + (A[a + P] * (1 - u) + A[a + P + 1] * u) * v; }
  CL.height = function (x, z) { return Math.abs(x) < HALF && Math.abs(z) < HALF ? bil(H, P, HALF, STEP, x, z) : bil(OH, OP, 3200, 10, x, z); };
  var BR = CL.BRIDGE, bc = Math.cos(BR.yaw), bs = Math.sin(BR.yaw);
  CL.bridgeAt = function (x, z) { var dx = x - BR.x, dz = z - BR.z, along = dx * bs + dz * bc, side = dx * bc - dz * bs; if (Math.abs(side) > BR.w / 2 || Math.abs(along) > BR.len / 2 + 3) return null; var k = Math.min(1, Math.abs(along) / (BR.len / 2 + 3)); return 3.35 + (1 - k * k) * 1.5; };
  CL.platforms = [];     // {x, z, yaw, hw, hd, y}: steps and floors above the ground
  CL.ground = function (x, z) {
    var h = Math.max(CL.height(x, z), CL.WATER - 1.1), b = CL.bridgeAt(x, z); if (b != null && b > h - .4) h = Math.max(h, b);
    for (var i = 0; i < CL.platforms.length; i++) { var p = CL.platforms[i], dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz > p.r2) continue; var a = dx * p.c - dz * p.s, q = dx * p.s + dz * p.c; if (Math.abs(a) < p.hw && Math.abs(q) < p.hd && p.y > h) h = p.y; } return h;
  };
  CL.addPlatform = function (x, z, yaw, hw, hd, y) { CL.platforms.push({ x: x, z: z, c: Math.cos(yaw), s: Math.sin(yaw), hw: hw, hd: hd, r2: hw * hw + hd * hd, y: y }); };
  CL.slope = function (x, z) { var e = 1.5; return Math.hypot(CL.height(x + e, z) - CL.height(x - e, z), CL.height(x, z + e) - CL.height(x, z - e)) / (2 * e); };
  CL.inBounds = function (x, z) { return Math.abs(x) < 600 && Math.abs(z) < 600; };

  /* ---------------------------------------------------------------- collision: circles + oriented boxes */
  var CELL = 16, grid = {};
  function cellAdd(c, x0, z0, x1, z1) { for (var a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (var b = Math.floor(z0 / CELL); b <= Math.floor(z1 / CELL); b++) (grid[a + ',' + b] = grid[a + ',' + b] || []).push(c); }
  CL.addCircle = function (x, z, r) { var c = { t: 0, x: x, z: z, r: r }; cellAdd(c, x - r, z - r, x + r, z + r); return c; };
  CL.addBox = function (x, z, hw, hd, yaw) { var c = { t: 1, x: x, z: z, hw: hw, hd: hd, cs: Math.cos(yaw), sn: Math.sin(yaw) }, R = Math.hypot(hw, hd); cellAdd(c, x - R, z - R, x + R, z + R); return c; };
  /* is this point inside a building? keeps the camera out of houses and castle walls */
  CL.camSolid = function (x, y, z) { var L = grid[Math.floor(x / CELL) + ',' + Math.floor(z / CELL)]; if (!L) return false; for (var n = 0; n < L.length; n++) { var c = L[n]; if (c.t !== 1 || c.off || Math.min(c.hw, c.hd) < 1.4) continue; var lx = (x - c.x) * c.cs - (z - c.z) * c.sn, lz = (x - c.x) * c.sn + (z - c.z) * c.cs; if (Math.abs(lx) < c.hw + .25 && Math.abs(lz) < c.hd + .25 && y < CL.height(c.x, c.z) + 6.5) return true; } return false; };
  CL.collide = function (p, r) {
    var ix = Math.floor(p.x / CELL), iz = Math.floor(p.z / CELL), hit = false, seen = [];
    for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) {
      var L = grid[(ix + a) + ',' + (iz + b)]; if (!L) continue;
      for (var n = 0; n < L.length; n++) {
        var c = L[n]; if (c.off || seen.indexOf(c) >= 0) continue; seen.push(c);
        if (c.t === 0) { var dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 1e-4) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; hit = true; } }
        else {
          var lx = (p.x - c.x) * c.cs - (p.z - c.z) * c.sn, lz = (p.x - c.x) * c.sn + (p.z - c.z) * c.cs;
          var qx = Math.max(-c.hw, Math.min(c.hw, lx)), qz = Math.max(-c.hd, Math.min(c.hd, lz)), ex = lx - qx, ez = lz - qz, ed = Math.hypot(ex, ez);
          if (ed < r) {
            if (ed > 1e-4) { lx = qx + ex / ed * r; lz = qz + ez / ed * r; }
            else { var px = c.hw - Math.abs(lx), pz = c.hd - Math.abs(lz); if (px < pz) lx = Math.sign(lx || 1) * (c.hw + r); else lz = Math.sign(lz || 1) * (c.hd + r); }
            p.x = c.x + lx * c.cs + lz * c.sn; p.z = c.z - lx * c.sn + lz * c.cs; hit = true;
          }
        }
      }
    }
    return hit;
  };

  /* ---------------------------------------------------------------- ground cover: how much of what grows or lies where */
  function woods(x, z) { var f = K.fbm2(x * .0062 + 20, z * .0062 - 5, 4), e = Math.max(Math.abs(x), Math.abs(z)); return ss(.44, .56, f + ss(380, 640, e) * .10 - ss(150, 0, dist(x, z, PL.village)) * .16 + ss(140, 40, dist(x, z, PL.thorn)) * .25); }
  function clearOf(x, z, pad) { for (var k in PL) if (k !== 'lake' && dist(x, z, PL[k]) < PL[k].r + pad) return false; return !CL.clearOf2 || CL.clearOf2(x, z, pad); }
  CL.woods = woods; CL.clearOf = clearOf;
  function paved(x, z) { var dv = dist(x, z, PL.village), dc = dist(x, z, PL.castle); return Math.max(1 - ss(13, 18, dv + (K.fbm2(x * .3, z * .3, 2) - .5) * 4), 1 - ss(PL.castle.r - 4, PL.castle.r - 1, dc), CL.pave ? CL.pave(x, z) : 0); }

  function splats() {
    var A = new Uint8Array(P * P * 4), B = new Uint8Array(P * P * 4), wd = new Float32Array(P * P), i, j, a;
    for (j = 0; j < P; j += 4) for (i = 0; i < P; i += 4) wd[j * P + i] = woods(-HALF + i * STEP, -HALF + j * STEP);           // coarse, then stretched
    for (j = 0; j < P; j++) for (i = 0; i < P; i++) { if (i % 4 || j % 4) { var i0 = i & ~3, j0 = j & ~3, i1 = Math.min(P - 1, i0 + 4), j1 = Math.min(P - 1, j0 + 4), u = (i - i0) / 4, v = (j - j0) / 4; wd[j * P + i] = (wd[j0 * P + i0] * (1 - u) + wd[j0 * P + i1] * u) * (1 - v) + (wd[j1 * P + i0] * (1 - u) + wd[j1 * P + i1] * u) * v; } }
    for (j = 0; j < P; j++) for (i = 0; i < P; i++) {
      a = j * P + i; var x = -HALF + i * STEP, z = -HALF + j * STEP, hx = (H[j * P + Math.min(N, i + 1)] - H[j * P + Math.max(0, i - 1)]) / (2 * STEP), hz = (H[Math.min(N, j + 1) * P + i] - H[Math.max(0, j - 1) * P + i]) / (2 * STEP), l = 1 / Math.sqrt(hx * hx + hz * hz + 1);
      A[a * 4] = 127.5 - hx * l * 127.5; A[a * 4 + 1] = 127.5 - hz * l * 127.5; A[a * 4 + 2] = AO[a]; A[a * 4 + 3] = FL[a];
      var rd = CL.roadD(x, z), n = K.noise2(x * .22, z * .22), dv = dist(x, z, PL.village), mud = Math.max((1 - ss(PL.crypt.r * .5, PL.crypt.r + 14, dist(x, z, PL.crypt))) * .75, (1 - ss(PL.camp.r * .55, PL.camp.r + 6, dist(x, z, PL.camp))) * .9, (1 - ss(PL.thorn.r * .4, PL.thorn.r, dist(x, z, PL.thorn))) * .55, (1 - ss(PL.salt.r * .5, PL.salt.r + 2, dist(x, z, PL.salt))) * .6, (1 - ss(PL.eyrie.r - 6, PL.eyrie.r + 10, dist(x, z, PL.eyrie))) * 1.3, dv < 80 ? (CL.trod ? CL.trod(x, z) : 0) : 0);
      B[a * 4] = 255 * (1 - ss(1.6, 4.4, rd + (n - .5) * 2.4)); B[a * 4 + 1] = 255 * paved(x, z); B[a * 4 + 2] = Math.min(255, 255 * mud * (.55 + .45 * n)); B[a * 4 + 3] = 255 * wd[a];
    }
    return { A: A, B: B, wd: wd };
  }
  function tex8(d, n) { var t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.UnsignedByteType); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }
  function hfTex(A, n) { var d = new Uint16Array(n * n); for (var i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(A[i]); var t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }

  /* one ground material. inner: painted splats. outer: everything from slope, height and water flow */
  CL.embU = { value: 1 };
  function groundMat(tA, tB, half, outer) {
    var m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 1 }), n = half * 2 / (outer ? OP : P), res = outer ? OP : P;
    return ML.patch(m, 'ground' + (outer ? 'O' : 'I'), function (sh) {
      ML.bind(sh, { uEmb: CL.embU, uGA: { value: tA }, uGB: { value: tB } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', 'vW = (modelMatrix*vec4(transformed, 1.)).xyz;\n#include <project_vertex>');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + (outer ? '#define OUTER\n' : '') + ML.GLSL + [
        '', 'vec2 vh2(vec2 p){ p = vec2(dot(p, vec2(127.1,311.7)), dot(p, vec2(269.5,183.3))); return fract(sin(p)*43758.5453); } float crack(vec2 p){ vec2 n = floor(p), f = p-n, mr = vec2(0.); float md = 8.; for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++){ vec2 g = vec2(float(i),float(j)), r = g+vh2(n+g)*.8+.1-f; float d = dot(r,r); if (d<md){ md = d; mr = r; } } float e = 8.; for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++){ vec2 g = vec2(float(i),float(j)), r = g+vh2(n+g)*.8+.1-f; if (dot(mr-r,mr-r) > 1e-4) e = min(e, dot(.5*(mr+r), normalize(r-mr))); } return e; }', 'varying vec3 vW; uniform sampler2D uGA, uGB; uniform float uTime, uEmb;',
        'void lay(float L, vec2 p, vec2 dx, vec2 dy, out vec4 a, out vec2 n){ a.rgb = textureGrad(uMA, vec3(p, L), dx, dy).rgb; vec3 q = textureGrad(uMN, vec3(p, L), dx, dy).xyz; n = q.xy*2.-1.; a.a = q.z; }',
        'void lay2(float L, vec2 w, vec2 dx, vec2 dy, float s, float mixer, out vec4 a, out vec2 n){ vec4 b; vec2 o; lay(L, w*s, dx*s, dy*s, a, n); mat2 R = mat2(.8,.6,-.6,.8); lay(L, R*w*s*.37+.3, R*dx*s*.37, R*dy*s*.37, b, o); a = mix(a, b, mixer); n = mix(n, o*R, mixer); }',
        'void over(inout vec4 A, inout vec2 N, inout float R, vec4 b, vec2 n, float r, float w){ float k = clamp((w*1.6 + b.a*.55 - A.a*.55 - .3)*2.6 + (w-.5)*.6, 0., 1.)*smoothstep(0., .06, w); k = mix(k, 1., smoothstep(.93, 1., w)); A = mix(A, b, k); N = mix(N, n, k); R = mix(R, r, k); }'].join('\n'))
        .replace('#include <color_fragment>', [
          'vec2 gu = (vW.xz + ' + half.toFixed(1) + ')/' + (2 * half).toFixed(1) + '*' + ((res - 1) / res).toFixed(6) + ' + ' + (.5 / res).toFixed(7) + '; vec4 ga = texture2D(uGA, gu);',
          'vec3 gn = vec3(ga.r*2.-1., 0., ga.g*2.-1.); gn.y = sqrt(max(.02, 1.-gn.x*gn.x-gn.z*gn.z)); float sl = 1.-gn.y, flo = ga.a, gao = ga.b; vec2 w = vW.xz, dx = dFdx(w), dy = dFdy(w); float cd = length(vW-cameraPosition), y = vW.y;',
          'float nb = mfb(w*.012), nm = mfb(w*.07+9.), nf = mvn(w*.9);',
          '#ifdef OUTER', 'float wood = smoothstep(.40, .56, mfb(w*.0062+20.)+.10)*smoothstep(330., 210., y+nm*70.)*smoothstep(.46,.26,sl); vec4 gb = vec4(0., 0., 0., wood);', '#else', 'vec4 gb = texture2D(uGB, gu);', '#endif',
          'vec3 embers = vec3(0.); vec4 A, b; vec2 Nn, bn; float Ro = .95; float far = smoothstep(14., 90., cd);',
          'lay2(ML_GRASS, w, dx, dy, .42, mix(.35, .75, far), A, Nn); Nn *= .8; { vec3 lush = vec3(.72,.98,.40), dry = vec3(1.35,1.12,.62), deep = vec3(.46,.72,.30); vec3 t = mix(lush, dry, smoothstep(.42,.68,nb+nm*.25-.1)); t = mix(t, deep, smoothstep(.5,.75,nm)*.5+flo*.35); A.rgb *= t*(.86+.3*nf); }',
          'float wl = gb.a; if (wl > .01) { lay2(ML_LITTER, w, dx, dy, .38, far*.6+.2, b, bn); over(A, Nn, Ro, b*vec4(vec3(.95,.86,.72),1.), bn, .95, wl*.92*(.75+.5*nm)); }',
          'float dg = max(gb.b, smoothstep(.62,.95,flo)*.8*(1.-wl*.5)); if (dg > .01) { lay2(ML_DIRT, w, dx, dy, .40, far*.6, b, bn); over(A, Nn, Ro, b*vec4(vec3(.95,.88,.80),1.), bn, .94, dg); }',
          'float rs = smoothstep(.10,.24, sl+(nm-.5)*.14 + smoothstep(230.,430.,y)*.10); if (rs > .01) { vec3 al, nd; float h; float cl = sl > .3 ? ML_CLIFF : ML_ROCK; mlTri(cl, vW, gn, .13, al, nd, h); float mf = smoothstep(50.,320.,cd); if (mf > .01) { vec3 al2, nd2, al3, nd3; float h2, h3; mlTri(cl, vW, gn, .017, al2, nd2, h2); mlTri(ML_ROCK, vW.zyx, gn.zyx, .0083, al3, nd3, h3); al2 = al2*(.45+1.1*h3)*(.72+.55*mvn(vec2(y*.045+nb*7., nm*3.))); al = mix(al, al2, mf); nd = mix(nd, nd2*.6+nd3.zyx*1.0, mf); h = mix(h, h2*.5+h3*.5, mf); } float st = .82+.3*mvn(vec2(y*.28+nm*5., nb*6.)); al *= vec3(1.0,.95,.88)*st; al = mix(al, al*vec3(.72,.85,.5), smoothstep(.55,.8,nm)*smoothstep(.45,.2,sl)*.6); float k = clamp((rs*1.7+h*.5-A.a*.5-.35)*2.2, 0., 1.); A = mix(A, vec4(al, h), k); Nn *= 1.-k; gn = normalize(gn + (nd-gn*dot(nd,gn))*k*1.1); Ro = mix(Ro, .86, k); }',
          'float sa = smoothstep(1.5,.35, y+(nm-.5)*1.4); if (sa > .01) { lay2(ML_SAND, w, dx, dy, .4, far*.5, b, bn); { vec4 g3; vec2 n3; lay(ML_GRAVEL, w*.45, dx*.45, dy*.45, g3, n3); float gq = smoothstep(.40,.62,nm+(g3.a-b.a)*.25); b = mix(b, g3, gq); bn = mix(bn, n3, gq); } float wet = smoothstep(.45,.0,y); b.rgb *= mix(vec3(1.), vec3(.42,.40,.36), wet); over(A, Nn, Ro, b, bn, mix(.9,.35,wet), sa); }',
          '#ifndef OUTER',
          'if (gb.r > .01) { lay2(ML_DIRT, w, dx, dy, .36, far*.6, b, bn); vec4 g; vec2 gn2; lay(ML_GRAVEL, w*.5, dx*.5, dy*.5, g, gn2); float gm = smoothstep(.42,.62,nm); b = mix(b*vec4(vec3(1.08,.98,.86),1.), g*vec4(vec3(1.05,.97,.86),1.), gm*.7); bn = mix(bn, gn2, gm*.7); over(A, Nn, Ro, b, bn, .92, gb.r); }',
          'if (gb.g > .01) { lay(ML_COBBLE, w*.38, dx*.38, dy*.38, b, bn); b.rgb *= vec3(1.02,.97,.90)*(.8+.35*nf); over(A, Nn, Ro, b, bn*1.2, .78, gb.g); }',
          'float ed = length(w-vec2('+PL.eyrie.x.toFixed(1)+','+PL.eyrie.z.toFixed(1)+')), ash = smoothstep(56., 26., ed+(nm-.5)*34.); if (ash > .01) { A.rgb = mix(A.rgb, vec3(dot(A.rgb, vec3(.33)))*vec3(.50,.46,.45)+.006, ash); vec2 cw = w+vec2(mvn(w*.7), mvn(w*.7+7.))*1.1; float ck = crack(cw*.17), gate = smoothstep(.42,.68,mvn(w*.085+4.)); float hot = smoothstep(.030*gate+.002, .003, ck)*gate*ash*smoothstep(44., 20., ed); A.rgb *= 1.-hot*.8; embers = vec3(2.0,.36,.035)*uEmb*hot*(.45+.55*mvn(w*.5+uTime*.12))*(1.-uWet*.5); Ro = mix(Ro, .8, ash); }',
          '#endif',
          'float sn = smoothstep(250.,350., y+(nm-.5)*170.+(nb-.5)*120.-sl*150.)*smoothstep(.60,.34,sl+(nf-.5)*.10-A.a*.12); sn = max(sn, smoothstep(520.,760.,y+(nb-.5)*200.)*smoothstep(.75,.5,sl)*.8); sn = max(sn, uSnow*smoothstep(.5,.2,sl)); if (sn > .01) { lay2(ML_SNOW, w, dx, dy, .2, .5, b, bn); over(A, Nn, Ro, vec4(b.rgb*1.05, b.a), bn*.6, .62, sn); }',
          'float pud = uWet*smoothstep(.52,.36,A.a)*smoothstep(.05,.01,sl)*smoothstep(.45,.6,nm+gb.r*.2); A.rgb *= 1.-uWet*.38; Ro = mix(Ro*(1.-uWet*.35), .05, pud); Nn *= 1.-pud;',
          'float cav = mix(1., .52+.62*A.a, 1.-far*.6); diffuseColor.rgb = A.rgb*cav*mix(.62, 1., gao);',
          'float nd2 = 1.-smoothstep(60., 220., cd); vec3 wn = normalize(gn + vec3(Nn.x, 0., Nn.y)*nd2*1.15);'].join('\n'))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(Ro, .04, 1.);')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += embers;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix*vec4(wn, 0.)).xyz);')
        .replace('#include <aomap_fragment>', 'float gA = gao*mix(.75, 1., cav); reflectedLight.indirectDiffuse *= gA; reflectedLight.indirectSpecular *= gA*gA;')
        .replace(/ML_([A-Z]+)/g, function (_, n) { return ML.id[n.toLowerCase()].toFixed(1); });
    });
  }
  function tile(i0, j0, n, k, A, P, half, st, skirt) {       // n cells, every k-th vertex, with a skirt that hides level changes
    var c = n / k, w = c + 1, pos = new Float32Array((w * w + 4 * w) * 3), nor = new Float32Array(pos.length), ix = [], i, j, q = 0;
    function put(i, j, dy) { i = Math.min(P - 1, i); j = Math.min(P - 1, j); var a = j * P + i; pos[q] = -half + i * st; pos[q + 1] = A[a] - dy; pos[q + 2] = -half + j * st; var hx = A[j * P + Math.min(P - 1, i + 1)] - A[j * P + Math.max(0, i - 1)], hz = A[Math.min(P - 1, j + 1) * P + i] - A[Math.max(0, j - 1) * P + i], l = 1 / Math.hypot(hx, hz, 2 * st); nor[q] = -hx * l; nor[q + 1] = 2 * st * l; nor[q + 2] = -hz * l; q += 3; return q / 3 - 1; }
    for (j = 0; j < w; j++) for (i = 0; i < w; i++) put(i0 + i * k, j0 + j * k, 0);
    for (j = 0; j < c; j++) for (i = 0; i < c; i++) { var a = j * w + i; if ((i + j) & 1) ix.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); else ix.push(a, a + w, a + w + 1, a, a + w + 1, a + 1); }
    if (skirt) [[0, 1, 0, 0], [1, 0, 0, 0], [0, 1, c, 0], [1, 0, 0, c]].forEach(function (e, s) { var p0 = -1; for (var t = 0; t < w; t++) { var u = e[2] + e[0] * t, v = e[3] + e[1] * t, top = v * w + u, b = put(i0 + u * k, j0 + v * k, skirt); if (t) { var pt = top - (e[1] ? w : 1); if (s === 0 || s === 3) ix.push(pt, p0, top, top, p0, b); else ix.push(pt, top, p0, top, b, p0); } p0 = b; } });
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, q), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, q), 3)); g.setIndex(ix); g.computeBoundingSphere(); return g;
  }

  /* ---------------------------------------------------------------- rocks: noise-carved boulders */
  function boulder(seed, detail, flat) {
    var g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new V3(), r = K.rng(seed), cuts = []; for (var i = 0; i < 9; i++) cuts.push([new V3(r() - .5, (r() - .5) * .8, r() - .5).normalize(), .62 + r() * .3]);
    for (i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); var d = 1; cuts.forEach(function (c) { var q = v.dot(c[0]); if (q > 0) d = Math.min(d, c[1] / q); }); var n = K.fbm2(v.x * 2.3 + seed, v.z * 2.3 + v.y * 1.7, 3) - .5, n2 = K.fbm2(v.x * 7 + v.y * 5, v.z * 7 + seed, 2) - .5; v.multiplyScalar(d * (1 + n * .22 + n2 * .10)); v.y *= flat; p.setXYZ(i, v.x, v.y, v.z); }
    g = K.weld ? g : g; var idx = {}, keys = [], pos = [], ix = []; for (i = 0; i < p.count; i++) { var k = p.getX(i).toFixed(3) + p.getY(i).toFixed(3) + p.getZ(i).toFixed(3); if (idx[k] === undefined) { idx[k] = pos.length / 3; pos.push(p.getX(i), p.getY(i), p.getZ(i)); } ix.push(idx[k]); }
    var o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(ix); o.computeVertexNormals(); return o;
  }
  CL.boulder = boulder;
  /* small plants, modelled leaf by leaf. The colour attribute carries the paint, wind bends by height */
  function plant(items) { return K.merge(items); }
  function leafStrip(len, w, bend, seg, yaw, tilt, cols) {
    var p = [], ix = [], c = [], n = []; for (var i = 0; i <= seg; i++) { var t = i / seg, ww = w * Math.sin(Math.PI * Math.min(1, t * .85 + .12)) * (i === seg ? 0 : 1), a = tilt + bend * t, y = 0, r = 0; for (var k = 0; k < i; k++) { var aa = tilt + bend * (k + .5) / seg; y += Math.cos(aa) * len / seg; r += Math.sin(aa) * len / seg; } var cs = Math.cos(yaw), sn = Math.sin(yaw); [-1, 1].forEach(function (s) { p.push(cs * s * ww + sn * r, y + Math.abs(s) * 0, -sn * s * ww + cs * r); n.push(sn * -Math.cos(a) * .5, .8, cs * -Math.cos(a) * .5); var q = cols[0].clone().lerp(cols[1], t); c.push(q.r, q.g, q.b); }); if (i) { var b = i * 2; ix.push(b - 2, b - 1, b, b, b - 1, b + 1); } }
    return { p: p, n: n, c: c, ix: ix };
  }
  function weave(parts) { var P2 = [], N2 = [], C2 = [], I2 = []; parts.forEach(function (s) { var b = P2.length / 3; P2 = P2.concat(s.p); N2 = N2.concat(s.n); C2 = C2.concat(s.c); s.ix.forEach(function (i) { I2.push(i + b); }); }); var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N2, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C2, 3)); g.setIndex(I2); return g; }
  var C = function (h) { return ML.col(h); };
  function fern(r) { var L = []; for (var i = 0; i < 9; i++) { var yaw = i / 9 * 6.28 + r() * .4, len = .55 + r() * .3; L.push(leafStrip(len, .018, 1.5, 6, yaw, .35, [C(0x33401a), C(0x5a7a2c)])); for (var k = 1; k < 9; k++) { var t = k / 9.5, a = .35 + 1.5 * t * .5, y = Math.cos(a) * len * t, rr = Math.sin(a) * len * t, l = .16 * Math.sin(Math.PI * (t * .85 + .15)); [-1, 1].forEach(function (s) { var q = leafStrip(l * 1.3, .020, .5, 2, yaw + s * 1.25, 1.25, [C(0x4c6e26), C(0x7a9c3c)]); for (var m = 0; m < q.p.length; m += 3) { q.p[m] += Math.sin(yaw) * rr; q.p[m + 1] += y; q.p[m + 2] += Math.cos(yaw) * rr; } L.push(q); }); } } return weave(L); }
  function flower(r, col, heart, petals, tall, size) { var L = []; for (var f = 0; f < 5; f++) { var x = (r() - .5) * .5, z = (r() - .5) * .5, h = tall * (.7 + r() * .5), lean = r() * .35, yaw = r() * 6.28, s = leafStrip(h, .006, .25, 3, yaw, lean, [C(0x3a5220), C(0x5c7c30)]), hx = 0, hy = 0; for (var k = 0; k < 3; k++) { var a = lean + .25 * (k + .5) / 3; hy += Math.cos(a) * h / 3; hx += Math.sin(a) * h / 3; } L.push(shift(s, x, 0, z)); for (k = 0; k < 2; k++) L.push(shift(leafStrip(h * .6, .016, .9, 3, r() * 6.28, .5, [C(0x46602a), C(0x6c8c38)]), x, 0, z)); var X = x + Math.sin(yaw) * hx, Z = z + Math.cos(yaw) * hx; for (k = 0; k < petals; k++) L.push(shift(leafStrip(size, size * .42, .5, 2, k / petals * 6.28, .95, [C(heart).lerp(C(col), .35), C(col)]), X, hy, Z)); L.push(shift(leafStrip(size * .4, size * .25, 0, 2, 0, 0, [C(heart), C(heart)]), X, hy, Z)); } return weave(L); }
  function shift(s, x, y, z) { for (var m = 0; m < s.p.length; m += 3) { s.p[m] += x; s.p[m + 1] += y; s.p[m + 2] += z; } return s; }
  function reeds(r) { var L = []; for (var i = 0; i < 26; i++) { var x = (r() - .5) * .9, z = (r() - .5) * .9, h = 1.1 + r() * .9; L.push(shift(leafStrip(h, .016, .35 + r() * .5, 4, r() * 6.28, r() * .2, [C(0x4a5a26), C(0x9a9a50)]), x, 0, z)); if (i % 5 === 0) { var s = shift(leafStrip(h * .95, .007, .05, 2, 0, 0, [C(0x6a6a38), C(0x7a7040)]), x, 0, z); L.push(s); for (var k = 0; k < 4; k++) L.push(shift(leafStrip(.2, .022, 0, 2, k * .8, 0, [C(0x4a2e18), C(0x5a3a20)]), x, h * .9, z)); } } return weave(L); }
  CL.leafStrip = leafStrip; CL.weave = weave; CL.shiftLeaf = shift;
  function plantMat() {
    var m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, side: THREE.DoubleSide }); var W = K.Wind.uniforms;
    return ML.patch(m, 'plant', function (sh) { Object.assign(sh.uniforms, W); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWindT, uWindStr, uWindGust; uniform vec2 uWindDir;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n{ vec3 ro = instanceMatrix[3].xyz; float k = position.y*position.y*.35; float g = sin(uWindT*1.7+ro.x*.35+ro.z*.27)*.6+sin(uWindT*3.9+ro.x*1.3)*.25+.4; transformed.xz += uWindDir*g*uWindStr*k; }\n#endif');
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 geometryNormal = normal;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\n reflectedLight.directDiffuse += directionalLights[0].color*diffuseColor.rgb*(.18+.5*pow(clamp(dot(normalize(vViewPosition), -directionalLights[0].direction), 0., 1.), 3.));\n#endif'); });
  }

  /* the far tree pictures are stored premultiplied: divide the coverage back out so crowns have no dark rim */
  function unmatte(o) {
    var m = o.material; if (!m || !m.customProgramCacheKey || m.customProgramCacheKey() !== 'forest-pic') return; var f = m.onBeforeCompile;
    m.onBeforeCompile = function (s, r) { f.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('mapTexelToLinear(texture2D(map, vPic))', 'texture2D(map, vPic); px.rgb /= max(px.a, .05); px = mapTexelToLinear(px); px.rgb *= vec3(1.12, 1.02, .74)').replace('texture2D(uPicN, vPic).xyz * 2. - 1.', 'texture2D(uPicN, vPic).xyz/max(texture2D(uPicN, vPic).a, .05) * 2. - 1.'); }; m.customProgramCacheKey = function () { return 'cl-pic'; };
  }

  CL.Land = function (scene, renderer, sky, sun) {
    CL.openLand(); var tier = K.stage.tier, land = {}, rnd = K.rng(1187); CL.H = H; CL.HP = P;
    if (CL.beforeLand) CL.beforeLand(); CL.scatterOn = null;
    var sp = splats(), tA = tex8(sp.A, P), tB = tex8(sp.B, P), gm = groundMat(tA, tB, HALF, false), far = tier === 'low' ? 150 : 260;
    var tiles = [], T = 50, i, j;
    for (j = 0; j < N; j += T) for (i = 0; i < N; i += T) { var a = new THREE.Mesh(tile(i, j, T, 1, H, P, HALF, STEP, 1.2), gm), b = new THREE.Mesh(tile(i, j, T, 5, H, P, HALF, STEP, 5), gm); a.receiveShadow = b.receiveShadow = true; a.name = 'ground'; scene.add(a); scene.add(b); b.visible = false; tiles.push({ x: -HALF + (i + T / 2) * STEP, z: -HALF + (j + T / 2) * STEP, a: a, b: b }); }
    var OD = new Uint8Array(OP * OP * 4); for (j = 0; j < OP; j++) for (i = 0; i < OP; i++) { var q = j * OP + i, hx = (OH[j * OP + Math.min(OP - 1, i + 1)] - OH[j * OP + Math.max(0, i - 1)]) / 20, hz = (OH[Math.min(OP - 1, j + 1) * OP + i] - OH[Math.max(0, j - 1) * OP + i]) / 20, l = 1 / Math.hypot(hx, hz, 1); OD[q * 4] = 127.5 - hx * l * 127.5; OD[q * 4 + 1] = 127.5 - hz * l * 127.5; OD[q * 4 + 2] = OA[q]; OD[q * 4 + 3] = OF[q]; }
    var om = groundMat(tex8(OD, OP), tB, 3200, true);
    for (j = 0; j < 640; j += 64) for (i = 0; i < 640; i += 64) { var g = tile(i, j, 64, 1, OH, OP, 3200, 10, 0), ix = g.index.array, ps = g.attributes.position, keep = []; for (q = 0; q < ix.length; q += 3) { var mx = Math.max(Math.abs((ps.getX(ix[q]) + ps.getX(ix[q + 1]) + ps.getX(ix[q + 2])) / 3), Math.abs((ps.getZ(ix[q]) + ps.getZ(ix[q + 1]) + ps.getZ(ix[q + 2])) / 3)); if (mx > 700) keep.push(ix[q], ix[q + 1], ix[q + 2]); } if (!keep.length) continue; g.setIndex(keep); var om2 = new THREE.Mesh(g, om); scene.add(om2); }

    /* water: one level for river, lake and tarns; depth, sky, hills and sun all in it */
    var flow = new Uint8Array(128 * 128 * 4), RL = CL.riverLine; for (j = 0; j < 128; j++) for (i = 0; i < 128; i++) { var x = -HALF + (i + .5) * 1400 / 128, z = -HALF + (j + .5) * 1400 / 128, bd = 1e9, fx = 0, fz = 0; for (q = 0; q < RL.length - 1; q++) { var d = Math.hypot(x - RL[q][0], z - RL[q][1]); if (d < bd) { bd = d; var dx = RL[q + 1][0] - RL[q][0], dz = RL[q + 1][1] - RL[q][1], dl = Math.hypot(dx, dz) || 1; fx = dx / dl; fz = dz / dl; } } var str = (1 - ss(25, 60, bd)) * (1 - .8 * (1 - ss(35, 70, dist(x, z, PL.lake)))) + .06; a = (j * 128 + i) * 4; flow[a] = 127.5 + fx * str * 127; flow[a + 1] = 127.5 + fz * str * 127; flow[a + 3] = 255; }
    var fT = new THREE.DataTexture(flow, 128, 128, THREE.RGBAFormat); fT.minFilter = fT.magFilter = THREE.LinearFilter; fT.needsUpdate = true;
    var WN = 256, wn = new Float32Array(WN * WN), wd = new Uint8Array(WN * WN * 4), wr = K.rng(31), waves = []; for (i = 0; i < 46; i++) { var kx = Math.round((wr() - .5) * 26), kz = Math.round((wr() - .5) * 26), km = Math.hypot(kx, kz); if (km < 1.5) continue; waves.push([kx, kz, wr() * 6.28, 1 / Math.pow(km, 1.25)]); }
    for (j = 0; j < WN; j++) for (i = 0; i < WN; i++) { var hh = 0; for (q = 0; q < waves.length; q++) { var w = waves[q]; hh += Math.sin((i * w[0] + j * w[1]) / WN * 6.2831853 + w[2]) * w[3]; } wn[j * WN + i] = hh; }
    for (j = 0; j < WN; j++) for (i = 0; i < WN; i++) { a = j * WN + i; var gx = wn[j * WN + (i + 1) % WN] - wn[j * WN + (i + WN - 1) % WN], gz = wn[((j + 1) % WN) * WN + i] - wn[((j + WN - 1) % WN) * WN + i]; wd[a * 4] = 127.5 + gx * 190; wd[a * 4 + 1] = 127.5 + gz * 190; wd[a * 4 + 2] = 127.5 + wn[a] * 40; wd[a * 4 + 3] = 255; }
    var wT = new THREE.DataTexture(wd, WN, WN, THREE.RGBAFormat); wT.wrapS = wT.wrapT = THREE.RepeatWrapping; wT.minFilter = THREE.LinearMipmapLinearFilter; wT.magFilter = THREE.LinearFilter; wT.generateMipmaps = true; wT.anisotropy = 8; wT.needsUpdate = true;
    var hT = hfTex(H, P), WU = { uHt: { value: hT }, uFlow: { value: fT }, uWN: { value: wT }, uA: sky.S.uA, uB: sky.S.uB, uMix: sky.S.uMix, uTime: { value: 0 }, uSunL: { value: new V3(1, 1, 1) }, uSunV: { value: new V3(0, 1, 0) }, uAmbW: { value: new V3(.3, .35, .4) }, uRain: ML.U.uWet, uRip: { value: [0, 1, 2, 3, 4, 5].map(function () { return new THREE.Vector4(0, 0, -99, 0); }) } };
    var wm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: Object.assign(WU, { fogColor: { value: new THREE.Color() }, fogDensity: { value: .0004 }, fogSunDir: { value: CL.FOGX.sun }, fogSunCol: { value: CL.FOGX.sunCol }, fogCloud: { value: CL.FOGX.cloud } }),
      vertexShader: '#include <common>\n#include <fog_pars_vertex>\nvarying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position, 1.); vW = w.xyz; vec4 mvPosition = viewMatrix*w; gl_Position = projectionMatrix*mvPosition;\n#include <fog_vertex>\n }',
      fragmentShader: ['#include <common>', '#include <fog_pars_fragment>', 'varying vec3 vW; uniform sampler2D uHt, uFlow, uWN, uA, uB; uniform float uMix, uTime, uRain; uniform vec3 uSunL, uSunV, uAmbW; uniform vec4 uRip[6];', CL.SKYMAP,
        'float hAt(vec2 w){ return texture2D(uHt, (w+700.)/1400.*' + ((P - 1) / P).toFixed(6) + '+' + (.5 / P).toFixed(7) + ').r; }',
        'vec3 wave(vec2 p, vec2 f, float s){ vec2 a = texture2D(uWN, p*s + f).xy*2.-1.; return vec3(a, 0.); }',
        'void main(){ float dep = -hAt(vW.xz); if (dep < -.35) discard; vec3 V = cameraPosition-vW; float cd = length(V); V /= cd; vec2 fl = texture2D(uFlow, (vW.xz+700.)/1400.).xy*2.-1.;',
        ' float ph = uTime*.32, f1 = fract(ph), f2 = fract(ph+.5), bl = abs(1.-2.*f1); vec2 p = vW.xz; float spd = 1.9;',
        ' vec2 n = mix(wave(p-fl*spd*f1, vec2(0.), .11).xy + wave(p-fl*spd*f1, vec2(.4), .31).xy*.55, wave(p-fl*spd*f2, vec2(.17,.31), .11).xy + wave(p-fl*spd*f2, vec2(.8,.1), .31).xy*.55, bl)*(.35+.9*length(fl));',
        ' n += (wave(p, vec2(uTime*.011,uTime*.007), .052).xy + wave(p, -vec2(uTime*.013,-uTime*.009), .083).xy)*.34;',
        ' if (uRain > .02) { for (int i = 0; i < 2; i++) { vec2 c = p*(1.6+float(i)*.9)+float(i)*7.3, id = floor(c); vec2 q = fract(c)-.5; float h = fract(sin(dot(id, vec2(12.9,78.2)))*43758.5), t = fract(uTime*1.3+h); q -= (vec2(h, fract(h*17.))-.5)*.5; float l = length(q); n += normalize(q+1e-4)*sin((l-t*.45)*48.)*smoothstep(.06,.0,abs(l-t*.45))*(1.-t)*uRain*1.6; } }',
        ' for (int i = 0; i < 6; i++) { vec4 q = uRip[i]; float t = uTime-q.z; if (t < 3. && t > 0.) { vec2 d = p-q.xy; float l = length(d); n += d/(l+.01)*sin((l-t*1.5)*9.)*exp(-abs(l-t*1.5)*2.2)*(1.-t/3.)*q.w; } }',
        ' float fade = 1./(1.+cd*.012); vec3 N = normalize(vec3(-n.x*.16*fade, 1., -n.y*.16*fade)); float nv = max(dot(N, V), 0.); float F = .02+.98*pow(1.-nv, 5.);',
        ' vec3 R = reflect(-V, N); R.y = abs(R.y)+.005; R = normalize(R); vec2 su = skyUV(R); vec3 rf = mix(textureLod(uA, su, 0.), textureLod(uB, su, 0.), uMix).rgb;',
        ' { float t = 2.; float hitT = -1.; for (int i = 0; i < 20; i++) { vec3 q = vW+R*t; if (abs(q.x) > 699. || abs(q.z) > 699.) break; float h = hAt(q.xz); if (h > q.y) { hitT = t; break; } t *= 1.32; } if (hitT > 0.) { vec3 q = vW+R*hitT; float e = 3.; vec3 gn = normalize(vec3(hAt(q.xz-vec2(e,0.))-hAt(q.xz+vec2(e,0.)), 2.*e, hAt(q.xz-vec2(0.,e))-hAt(q.xz+vec2(0.,e)))); vec3 gc = mix(vec3(.075,.105,.030), vec3(.16,.15,.13), smoothstep(.12,.3,1.-gn.y)); vec3 rc = gc*(uSunL*max(dot(gn, uSunV), 0.)*cloudShade(q)+uAmbW); rf = mix(rf, fogApply(rc, q), .92); } }',
        ' float sh = cloudShade(vW); vec3 Hv = normalize(uSunV+V); float sp = pow(max(dot(N, Hv), 0.), 900.)*18. + pow(max(dot(N, Hv), 0.), 120.)*.5; rf += uSunL*sp*sh*step(0., uSunV.y);',
        ' float path = max(dep, 0.)/max(nv, .28); vec3 ab = exp(-path*vec3(1.15,.52,.60)); vec3 deep = vec3(.010,.038,.036)*(uSunL*sh*(.35+uSunV.y)*.9+uAmbW*1.6); float a = 1.-dot(ab, vec3(.3,.45,.25)); vec3 body = deep*(1.-ab)/max(a, .02);',
        ' float fo = smoothstep(.32,.0,dep+(texture2D(uWN, p*.21-fl*uTime*.05).z-.5)*.55)*smoothstep(-.3,.02,dep); float rap = smoothstep(.55,1.,length(fl))*smoothstep(.62,.80,mix(texture2D(uWN, (p-fl*spd*f1*1.4)*.17).z, texture2D(uWN, (p-fl*spd*f2*1.4)*.17+.3).z, bl)); fo = max(fo*.55, rap*.35*smoothstep(1.8,.5,dep)); vec3 foam = vec3(.75)*(uSunL*sh*.35+uAmbW);',
        ' vec3 c = mix(body, rf, F); float al = clamp(a+(1.-a)*F, 0., 1.); c = mix(body*a, rf, F)/max(al, .001); c = mix(c, foam, fo); al = max(al, fo); al *= smoothstep(-.32, .06, dep);',
        ' gl_FragColor = vec4(fogApply(c, vW), al); }'].join('\n') });
    var water = new THREE.Mesh(new THREE.PlaneGeometry(1396, 1396).rotateX(-Math.PI / 2), wm); water.position.y = CL.WATER; water.renderOrder = 2; water.name = 'water'; scene.add(water); land.water = WU;
    var ripN = 0; CL.ripple = function (x, z, k) { WU.uRip.value[ripN = (ripN + 1) % 6].set(x, z, WU.uTime.value, k || 1); };

    /* rocks */
    var M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S3 = new V3(), P3 = new V3(), Cc = new THREE.Color();
    /* small plants and stones: only those close by and roughly in view are sent to the graphics card */
    var near = [], nx = 1e9, nz = 0, na = 9, nd = new V3();
    function gather(cam) {
      cam.getWorldDirection(nd); var x = cam.position.x, z = cam.position.z, a = Math.atan2(nd.x, nd.z), l = Math.hypot(nd.x, nd.z) || 1, dx = nd.x / l, dz = nd.z / l, steep = Math.abs(nd.y) > .75;
      if (Math.hypot(x - nx, z - nz) < 2.5 && Math.abs(Math.atan2(Math.sin(a - na), Math.cos(a - na))) < .16) return; nx = x; nz = z; na = a;
      near.forEach(function (S) { var M = S.im.instanceMatrix, C = S.im.instanceColor, k = 0; for (var i = 0; i < S.n; i++) { var o = i * 16, ex = S.m[o + 12] - x, ez = S.m[o + 14] - z, d = ex * ex + ez * ez; if (d > S.far) continue; if (!steep && d > (S.cast ? 900 : 140) && ex * dx + ez * dz < Math.sqrt(d) * .30) continue; for (var j = 0; j < 16; j++) M.array[k * 16 + j] = S.m[o + j]; if (C) { C.array[k * 3] = S.c[i * 3]; C.array[k * 3 + 1] = S.c[i * 3 + 1]; C.array[k * 3 + 2] = S.c[i * 3 + 2]; } k++; } S.im.count = k; S.im.visible = k > 0; if (k) { M.updateRange.count = k * 16; M.needsUpdate = true; if (C) { C.updateRange.count = k * 3; C.needsUpdate = true; } } });
      if (land.wheat) land.wheat.visible = Math.hypot(CL.wheat.at.x - x, CL.wheat.at.z - z) < 230;
    }
    function scatter(geo, mat, n, area, test, o) {
      o = o || {}; var im = new THREE.InstancedMesh(geo, mat, n), c = 0, tries = 0; while (c < n && tries++ < n * 24) { var x = (rnd() - .5) * area, z = (rnd() - .5) * area, s = test(x, z); if (!s) continue; P3.set(x, CL.height(x, z) - (o.sink || 0) * s, z); Q.setFromEuler(E.set((rnd() - .5) * (o.tilt || .1), rnd() * 6.283, (rnd() - .5) * (o.tilt || .1))); S3.set(s, s * (.85 + rnd() * .3), s); im.setMatrixAt(c, M4.compose(P3, Q, S3)); if (o.tint) im.setColorAt(c, o.tint(Cc)); if (o.solid && s > .55) CL.addCircle(x, z, s * o.solid); c++; }
      im.count = c; im.castShadow = !!o.cast; im.receiveShadow = true; if (o.lod) im.userData.lod = o.lod; else im.userData.lod = false; if (o.far) { im.userData.noCull = true; near.push({ im: im, m: im.instanceMatrix.array.slice(0, c * 16), c: im.instanceColor ? im.instanceColor.array.slice(0, c * 3) : null, n: c, far: o.far * o.far, cast: !!o.cast }); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; } im.frustumCulled = false; scene.add(im); return im;
    }
    var q0 = tier === 'low' ? .45 : tier === 'balanced' ? .75 : 1, rockM = ML.tri({ layer: 'rock', scale: .33, moss: .8 }), pm = plantMat(), r2 = K.rng(5);
    function tint(c) { var v = .78 + rnd() * .4; return c.setRGB(v * (.97 + rnd() * .08), v, v * (.92 + rnd() * .1)); }
    [[3, .72], [17, .9], [29, .6]].forEach(function (s, k) {
      var big = boulder(s[0], 4, s[1]), lod = boulder(s[0], 2, s[1]), wee = boulder(s[0] + 5, 2, s[1]);
      scatter(big, rockM, Math.round(230 * q0), 1240, function (x, z) { if (CL.roadD(x, z) < 6 || !clearOf(x, z, 3) || CL.bridgeAt(x, z) != null) return 0; var rv = CL.riverD(x, z), sl = CL.slope(x, z); return rnd() < .06 + ss(.25, .8, sl) * .8 + ss(24, 9, rv) * .5 ? .5 + Math.pow(rnd(), 3) * 3.4 : 0; }, { cast: true, sink: .35, tilt: .9, solid: .82, tint: tint, lod: { geometry: lod, dist: 40 } });
      scatter(wee, rockM, Math.round(1500 * q0), 1240, function (x, z) { if (CL.roadD(x, z) < 2.6) return 0; if (dist(x, z, PL.village) < 58 || dist(x, z, PL.castle) < 32) return 0; var rv = CL.riverD(x, z), sl = CL.slope(x, z); return rnd() < .08 + ss(.2, .6, sl) * .6 + ss(16, 5, rv) * .8 ? .07 + Math.pow(rnd(), 2) * .34 : 0; }, { cast: true, sink: .3, tilt: 1.5, tint: tint, far: 130 });
    });
    /* plants */
    function meadow(x, z) { return CL.height(x, z) > .8 && CL.slope(x, z) < .5 && CL.roadD(x, z) > 3.2 && clearOf(x, z, -8) && dist(x, z, PL.village) > 30; }
    function drift(k, x, z, lo, hi) { return ss(lo, hi, K.fbm2(x * .021 + k * 17.3, z * .021 - k * 9.1, 3)); }
    [[0xf2f0ea, 0xe8b830, 9, .34, .040], [0xd8301e, 0x201812, 5, .42, .052], [0x4a5cc8, 0xc8c0f0, 7, .38, .034], [0xf0c428, 0xc88a18, 6, .30, .036], [0x9a5ab8, 0xe0c8f0, 8, .5, .030]].forEach(function (f, k) {
      for (var v = 0; v < 2; v++) scatter(flower(r2, f[0], f[1], f[2], f[3], f[4]), pm, Math.round(1500 * q0), 1180, function (x, z) { return meadow(x, z) && rnd() < drift(k + 2, x, z, .54, .68) * (1 - woods(x, z)) ? .8 + rnd() * .5 : 0; }, { far: 75, tilt: .2 });
    });
    for (i = 0; i < 2; i++) scatter(fern(r2), pm, Math.round(2600 * q0), 1180, function (x, z) { return meadow(x, z) && rnd() < woods(x, z) * drift(11, x, z, .35, .6) ? .8 + rnd() * .9 : 0; }, { far: 80, tilt: .3 });
    for (i = 0; i < 2; i++) scatter(reeds(r2), pm, Math.round(700 * q0), 1300, function (x, z) { var h = CL.height(x, z); return h > -.7 && h < .35 && CL.bridgeAt(x, z) == null && rnd() < drift(14, x, z, .42, .6) ? .8 + rnd() * .5 : 0; }, { far: 160, tilt: .15 });

    if (CL.wheat) { var wg = CL.wheat, F = wg.at, cnt = 0, wi = new THREE.InstancedMesh(wg.geo, pm, 2200); for (var wz = -F.d + 1; wz < F.d - 1; wz += .62) for (var wx = -F.w + 1; wx < F.w - 1; wx += .56) { if (cnt >= 2200 || Math.abs(wx - 3) + Math.abs(wz) < 1.2) continue; var X = F.x + wx + (rnd() - .5) * .3, Z = F.z + wz + (rnd() - .5) * .25; Q.setFromEuler(E.set(0, rnd() * 6.28, 0)); S3.setScalar(.85 + rnd() * .3); wi.setMatrixAt(cnt++, M4.compose(P3.set(X, CL.height(X, Z), Z), Q, S3)); } wi.count = cnt; wi.castShadow = wi.receiveShadow = true; wi.userData.lod = false; wi.userData.noCull = true; wi.frustumCulled = false; scene.add(wi); land.wheat = wi; }

    /* grass that follows the eye */
    K.quality; var G = land.grass = K.Grass(scene, { area: [-HALF, -HALF, HALF, HALF], resolution: P, height: CL.height, sun: sun, root: 0x2a3a14, tip: 0x86a040, dry: 0xb8a860, dryness: .3, tall: .44, width: .85, density: tier === 'high' ? 1 : .8,
      mask: function (x, z) { var a = Math.round((z + HALF) / STEP) * P + Math.round((x + HALF) / STEP), B = sp.B, h = H[a]; if (h < .55) return 0; return Math.max(0, 1 - B[a * 4] / 90) * Math.max(0, 1 - B[a * 4 + 1] / 60) * Math.max(0, 1 - B[a * 4 + 2] / 190) * (1 - B[a * 4 + 3] / 255 * .72) * (1 - ss(.42, .75, 1 / Math.max(.05, Math.sqrt(Math.max(.01, 1 - Math.pow(sp.A[a * 4] / 127.5 - 1, 2) - Math.pow(sp.A[a * 4 + 1] / 127.5 - 1, 2)))) - 1)) * ss(.55, 1.5, h); } });

    /* forests: real trees near, lit pictures far. Resolves once their bark and leaf pictures are ready */
    var okT = function (x, z, pad) { return CL.height(x, z) > 1.4 && CL.slope(x, z) < .85 && CL.roadD(x, z) > 5.5 && clearOf(x, z, pad); };
    var kinds = [{ preset: 'Oak Medium', tall: 13, share: 3 }, { preset: 'Ash Large', tall: 19, share: 2 }, { preset: 'Aspen Medium', tall: 14, share: 1 }, { preset: 'Pine Large', tall: 24, share: 3 }, { preset: 'Pine Medium', tall: 15, share: 2 }, { preset: 'Bush 1', tall: 1.7, share: 1 }, { preset: 'Bush 3', tall: 2.2, share: 1 }], spots = [], fr = K.rng(77);
    for (var zz = -690; zz < 690; zz += 8.5) for (var xx = -690; xx < 690; xx += 8.5) { x = xx + (fr() - .5) * 7.4; z = zz + (fr() - .5) * 7.4; if (!okT(x, z, 9)) continue; var wo = woods(x, z), pine = ss(.42, .6, K.fbm2(x * .0045 - 30, z * .0045 + 8, 3) + ss(25, 90, CL.height(x, z)) * .3), u = fr();
      if (u < wo * .82) { var kd = fr() < pine ? (fr() < .6 ? 3 : 4) : fr() < .5 ? 0 : fr() < .6 ? 1 : 2; spots.push({ x: x, z: z, kind: kd, scale: .7 + fr() * .5 }); } else if (u < wo * .82 + .035) spots.push({ x: x, z: z, kind: fr() < .55 ? 0 : fr() < .5 ? 1 : 2, scale: .8 + fr() * .5 }); else if (u < .13 + wo * .85) spots.push({ x: x, z: z, kind: fr() < .5 ? 5 : 6, scale: .7 + fr() * .7 }); }
    (CL.treeSpots || []).forEach(function (s) { spots.push(s); });
    land.ready = K.Forest(scene, renderer, { kinds: kinds, spots: spots, height: CL.height, near: 34, mid: 95, far: 1500, seed: 9 }).then(function (f) { land.forest = f; f.group.traverse(unmatte); f.trunks.forEach(function (t) { if (!/Bush/.test(t.kind)) CL.addCircle(t.x, t.z, Math.max(.3, t.r * 1.05)); }); return f; });

    land.update = function (dt, t, camera, focus) {
      var cx = camera.position.x, cz = camera.position.z; for (var i = 0; i < tiles.length; i++) { var q = tiles[i], n = Math.max(Math.abs(cx - q.x), Math.abs(cz - q.z)) < far * .5 + 50; q.a.visible = n; q.b.visible = !n; }
      WU.uTime.value = t; gather(camera); G.update(dt, camera); if (land.forest) land.forest.update(dt, camera); if (focus) G.push(0, focus.x, focus.z, .75);
    };
    return land;
  };
})();
