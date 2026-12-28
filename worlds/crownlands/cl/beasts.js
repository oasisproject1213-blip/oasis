/* CROWNLANDS animals. CL.Beast(kind, opts) builds a skinned animal from cl/data/beasts.js (horse, deer, wolf, dragon).
     b.root                      Object3D to place in the world (y = feet, facing +z)
     b.loco(dt, speed)           idle / walk / trot / run picked and time-warped so the feet hold the ground
     b.act(clip, opts)           play a clip: {loop, hold, rate, fade, map:[[time, clipTime]..]}      b.stop(fade)
     b.aim(yaw, pitch), b.jaw    look around, open the mouth
     b.update(dt, ground)        advance, blend, lean with the slope, push to the skeleton
   Sculpts are our own, rigs and motion are Mesh2Motion (CC0). */
(function () {
  'use strict';
  var CL = window.CL, V3 = THREE.Vector3, Q4 = THREE.Quaternion, ML = CL.ML, geos = {};
  var COATS = {
    bay: [0x6e3f20, 0x120d0a, 0x8a5c36, 0x2a2420, 0x0e0a08], chestnut: [0x7c4522, 0x5a2e16, 0x9a6a40, 0x3a3028, 0x8a5a30], grey: [0x9a9894, 0x4a4a4c, 0xc8c6c0, 0x3c3a38, 0xb8b4ac], black: [0x1c1816, 0x0c0a0a, 0x2c2622, 0x1e1c1a, 0x0a0808], cream: [0xb89a68, 0x7a5c38, 0xd8c49a, 0x4a4036, 0xd8cdb8],
    deer: [0x7a5230, 0x3a281a, 0xc8b494, 0x231d18, 0x5a3c22], stag: [0x6a452a, 0x32221a, 0xb8a484, 0x231d18, 0x4a3220],
    wolf: [0x77705f, 0x2a2622, 0xbdb3a0, 0x1c1816, 0x3a342e], direwolf: [0x4a4642, 0x161413, 0x7a736a, 0x161210, 0x1e1a18], greymane: [0xa3a19b, 0x4e4e52, 0xdcd8d0, 0x1c1a1a, 0x6a6864],
    dragon: [0x4a1712, 0x170c0c, 0x9a6a42, 0x2a221e, 0x6a2418], frost: [0x4a5c70, 0x18202a, 0xa8b8c0, 0x2a2e34, 0x5a7088]
  };
  CL.COATS = COATS;
  function geo(kind) {
    if (geos[kind]) return geos[kind];
    var A = CL.assets.data.beasts, K0 = A.h.kinds[kind], R = { K: K0, lod: [] };
    function one(e) {
      var g = new THREE.BufferGeometry(), n = e.n, a = e.at.map(function (o) { return A.at + o; }), buf = A.buf, P = new Int16Array(buf, a[0], n * 3), N = new Int8Array(buf, a[1], n * 4), p = new Float32Array(n * 3), nn = new Float32Array(n * 3), i, j;
      for (i = 0; i < n; i++) for (j = 0; j < 3; j++) { p[i * 3 + j] = P[i * 3 + j] / e.q; nn[i * 3 + j] = N[i * 4 + j] / 127; }
      g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(buf, a[2], n * 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf, a[3], n * 4), 4, true));
      g.setAttribute('aP', new THREE.BufferAttribute(new Uint8Array(buf, a[4], n * 4), 4, true)); g.setAttribute('aF', new THREE.BufferAttribute(new Int8Array(buf, a[5], n * 4), 4, true));
      g.setIndex(new THREE.BufferAttribute(new (e.u32 ? Uint32Array : Uint16Array)(buf, a[6], e.i), 1)); g.boundingSphere = new THREE.Sphere(new V3(0, .9, 0), kind === 'dragon' ? 5.5 : 2.2); return g;
    }
    function shells(g, n) {
      var c = g.attributes.position.count, out = new THREE.BufferGeometry(), idx = g.index.array, I2 = new Uint32Array(idx.length * n), sh = new Float32Array(c * n), s, i;
      for (s = 0; s < n; s++) { for (i = 0; i < idx.length; i++) I2[s * idx.length + i] = idx[i] + s * c; sh.fill((s + 1) / n, s * c, (s + 1) * c); }
      Object.keys(g.attributes).forEach(function (k) { var a = g.attributes[k], B = new a.array.constructor(a.array.length * n); for (var s2 = 0; s2 < n; s2++) B.set(a.array, s2 * a.array.length); out.setAttribute(k, new THREE.BufferAttribute(B, a.itemSize, a.normalized)); });
      out.setAttribute('aSh', new THREE.BufferAttribute(sh, 1)); out.setIndex(new THREE.BufferAttribute(I2, 1)); out.boundingSphere = g.boundingSphere; return out;
    }
    K0.lod.forEach(function (L, li) { var o = {}; for (var k in L) o[k] = one(L[k]); if (K0.fur) o.fur = shells(o.body, li ? 5 : 12); R.lod.push(o); });
    return (geos[kind] = R);
  }

  /* coat: colours by paint mask, hair streaks along the flow, scales for the dragon, wet eyes, thin wings */
  function coat(kind, cols, fur) {
    var m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, skinning: true, side: THREE.DoubleSide }), dr = kind === 'dragon';
    m.userData.u = { uCo: { value: cols.map(function (c) { return ML.col(c); }) }, uGlow: { value: new THREE.Color(0, 0, 0) }, uEye: { value: new THREE.Color(0, 0, 0) }, uSunV: { value: new V3() }, uSunC: { value: new THREE.Color() }, uFl: { value: fur || 0 } };
    return ML.patch(m, 'beast' + (dr ? 'd' : '') + (fur ? 'f' : ''), function (sh) {
      for (var k in m.userData.u) sh.uniforms[k] = m.userData.u[k]; for (k in ML.U) if (!sh.uniforms[k]) sh.uniforms[k] = ML.U[k];
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aP, aF; varying vec4 vP; varying vec3 vBP, vBN, vFl; varying vec3 vSx, vSy, vSz; varying float vSh; uniform float uFl;' + (fur ? 'attribute float aSh;' : ''))
        .replace('#include <begin_vertex>', 'vec3 transformed = position; vP = aP; vBP = position; vBN = normal; vFl = aF.xyz; vSh = 0.;' + (fur ? ' float fl = uFl*aF.w*2.; vSh = aSh; transformed += (normal*aSh + aF.xyz*aSh*aSh*.85 + vec3(0., -.35, 0.)*aSh*aSh)*fl;' : ''))
        .replace('#include <project_vertex>', ['#ifdef USE_SKINNING', ' mat3 smk = normalMatrix*mat3(bindMatrixInverse*skinMatrix*bindMatrix);', '#else', ' mat3 smk = normalMatrix;', '#endif', 'vSx = smk[0]; vSy = smk[1]; vSz = smk[2];', '#include <project_vertex>'].join('\n'));
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', ['#include <common>', ML.GLSL, 'uniform vec3 uCo[5], uGlow, uEye, uSunV, uSunC; varying vec4 vP; varying vec3 vBP, vBN, vFl, vSx, vSy, vSz; varying float vSh;',
        'float bh3(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }',
        'float bn3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(bh3(i),bh3(i+vec3(1,0,0)),f.x),mix(bh3(i+vec3(0,1,0)),bh3(i+vec3(1,1,0)),f.x),f.y),mix(mix(bh3(i+vec3(0,0,1)),bh3(i+vec3(1,0,1)),f.x),mix(bh3(i+vec3(0,1,1)),bh3(i+vec3(1)),f.x),f.y),f.z); }',
        'vec3 bScale(vec3 p, vec3 n, vec3 f, float s){ vec3 b = normalize(cross(n, f)); vec2 q = vec2(dot(p,b), dot(p,f))*s; q.y *= .8; float row = floor(q.y); float d0 = 9., id = 0.; vec2 best = vec2(0.); for (int i=-1;i<=1;i++) { float r = row+float(i); float cx = floor(q.x + .5*mod(r,2.)); vec2 c = vec2(cx+.5-.5*mod(r,2.), r+.35); vec2 e = q-c; float d = length(vec2(e.x*1.05, e.y < 0. ? e.y*.9 : e.y*.62)); float z = d - float(i)*.0; if (d < .74 && z+float(i)*-.35 < d0) { d0 = z-float(i)*.35; best = e; id = bh3(vec3(c, 3.)); } } return vec3(best, id); }'].join('\n'))
        .replace('#include <color_fragment>', ['vec3 bn = normalize(vBN), fw = normalize(vFl+vec3(1e-4)); float zn = vP.z*255.; vec3 mnd = vec3(0.), cE = vec3(0.); float cR = .8, ao = vP.w, thin = 0.; vec3 qf = vBP-fw*dot(vBP,fw)*.86;',
          'vec3 pc = mix(uCo[0], uCo[1], vP.x); pc = mix(pc, uCo[2], vP.y); float big = bn3(vBP*vec3(5.,7.,5.)), md = bn3(vBP*23.);',
          'if (zn < 30.) {',
          dr ? ' float sz = mix(34., 20., smoothstep(.3,.6,vP.y)); vec3 sc = bScale(vBP, bn, fw, vP.y > .45 ? 15. : 38.); float ed = length(sc.xy*vec2(1.,.75)); pc *= .62+.7*sc.z*.6+.25*big; pc *= mix(1.15, .35, smoothstep(.34,.62,ed)); vec3 bt = normalize(cross(bn, fw)); mnd = (bt*sc.x*.9 + fw*(sc.y+.12)*.75)*smoothstep(26., 8., length(vViewPosition)*.6); cR = .42+.3*smoothstep(.3,.6,ed)+.12*md; pc = mix(pc, uCo[4], smoothstep(.62,.8,big)*.35);'
            : ' float st = bn3(qf*210.), s2 = bn3(qf*95.+7.); float near = smoothstep(16., 3., length(vViewPosition)); pc *= .80+.34*big; pc *= mix(1., .66+.68*(st*.55+s2*.45), .35+.65*near); vec3 bt = normalize(cross(bn, fw)); float e = .0022; float dx = bn3((qf+bt*e)*210.)-st; mnd = -bt*dx*.9*near; cR = ' + (kind === 'horse' ? '.44+.22*s2+.1*md' : '.78') + ';',
          '} else if (zn < 75.) { pc = uCo[3]*(.6+.8*bn3(qf*130.))*mix(.7,1.9,vP.x); cR = .42; } else if (zn < 105.) { pc = uCo[1]*.8; cR = .32; }',
          'else if (zn < 140.) { float st2 = bn3(vec3(qf*260.)); pc = uCo[4]*(.55+.9*st2)*(.8+.5*vP.x); cR = .5; }',
          'else if (zn < 180.) { float vn = bn3(vec3(vBP.x*5., vBP.z*1.6, 2.)*2.2); float vein = smoothstep(.07,.0,abs(fract(vn*3.)-.5))*.5; pc = mix(uCo[4], uCo[0], smoothstep(.0,.5,1.-vP.x))*(.55+.5*big)*(1.-vein*.6); pc *= mix(1.,.6,vP.y); cR = .55; thin = 1.; ao = 1.; mnd = vec3(md-.5, 0., bn3(vBP*19.+3.)-.5)*.35; }',
          'else if (zn < 215.) { pc = vec3(.72,.66,.52)*mix(.55,1.,vP.x); cR = .25; } else if (zn < 240.) { pc = vec3(.16,.03,.03); cR = .3; } else { pc = ' + (dr ? 'vec3(.5,.2,.02)' : 'vec3(.012,.007,.004)') + '; cR = .06; cE = uEye; }',
          fur ? ' float hc = bn3(qf*210.), h2 = bn3(qf*85.+3.); float cut = mix(.28, .92, vSh); if (hc*.72+h2*.28 < cut*.88 || vF_.w < 0.) discard; pc *= mix(.42, 1.22, vSh)*(.75+.5*hc); cR = .85; ao *= mix(.5, 1., vSh); mnd *= .3;' .replace(' || vF_.w < 0.', '') : '',
          'pc *= mix(.45, 1., smoothstep(0., .9, ao)); cR *= 1.-uWet*.4; pc *= 1.-uWet*.25; diffuseColor.rgb = pc;'].join('\n'))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(cR, .05, 1.);')
        .replace('#include <normal_fragment_maps>', 'float fcs = 1.; vec3 nb2 = normalize(bn + mnd); vec3 nv = normalize(vSx*nb2.x + vSy*nb2.y + vSz*nb2.z); if (!gl_FrontFacing && (zn > 105. && zn < 180.)) nv = -nv; normal = nv;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += cE + uGlow*pow(1.-abs(dot(normalize(vViewPosition), normal)), 1.5); if (thin > .5) { float bk = max(0., -dot(normal, normalize(uSunV))); totalEmissiveRadiance += uCo[4]*vec3(1.6,.75,.4)*uSunC*bk*.10; }')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(.3,1.,ao); reflectedLight.indirectSpecular *= ao*ao*.8;');
    });
  }

  var tq = new Q4(), tq2 = new Q4(), XA = new V3(1, 0, 0), YA = new V3(0, 1, 0);
  function ss(t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
  function remap(m, t) { if (t <= m[0][0]) return m[0][1]; for (var i = 1; i < m.length; i++) if (t < m[i][0]) { var a = m[i - 1], b = m[i]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]); } return m[m.length - 1][1]; }
  var SIZE = { horse: 1.0, deer: .66, wolf: .78, dragon: 2.7 };

  CL.Beast = function (kind, o) {
    o = o || {}; var G = geo(kind), K0 = G.K, A = CL.assets.data.beasts, MO = A.h.motion[K0.rig], mo = MO.i16 || (MO.i16 = new Int16Array(A.buf, A.at + MO.at)), NB = K0.names.length, ST = NB * 3 + 3, PL = NB * 4 + 3, sc = (o.scale || 1) * SIZE[kind];
    var cols = (typeof o.coat === 'string' ? COATS[o.coat] : o.coat) || COATS[kind === 'horse' ? 'bay' : kind], root = new THREE.Group(), rig = new THREE.Group(), bones = [], B = {}, I = {};
    root.add(rig); rig.scale.setScalar(sc);
    K0.names.forEach(function (n, i) { var b = new THREE.Bone(), p = K0.J[i], q = K0.par[i] < 0 ? [0, 0, 0] : K0.J[K0.par[i]]; b.name = n; b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (K0.par[i] < 0) rig.add(b); else bones[K0.par[i]].add(b); bones.push(b); B[n] = b; I[n] = i; });
    var skel = new THREE.Skeleton(bones, K0.J.map(function (p) { return new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]); }));
    var mat = coat(kind, cols, 0), fm = K0.fur ? coat(kind, cols, o.fur || .05) : null, hi = I.hips;
    if (o.eye) mat.userData.u.uEye.value.copy(ML.col(o.eye)).multiplyScalar(o.eyeK || 2);
    var lods = G.lod.map(function (L, li) { var g = new THREE.Group(); rig.add(g); for (var k in L) { if (k === 'stag' && !o.stag) continue; var m = new THREE.SkinnedMesh(L[k], k === 'fur' ? fm : mat); m.bind(skel, new THREE.Matrix4()); m.castShadow = k !== 'fur'; m.receiveShadow = true; if (k === 'fur') m.userData.noDepthPass = true; g.add(m); } g.visible = li === 0; return g; });
    var cur = new Float32Array(PL), out = new Float32Array(PL), snap = new Float32Array(PL), p1 = new Float32Array(PL), p2 = new Float32Array(PL), fadeT = 1, fadeD = .2, act = null, idleT = Math.random() * 9, sp = 0, pitch = 0, roll = 0;
    var b = { kind: kind, root: root, rig: rig, B: B, bones: bones, I: I, J: K0.J, mat: mat, scale: sc, phase: Math.random(), yaw_: 0, pitch_: 0, jaw: 0, jawN: 0, lod: 0, tilt: true, gait: '', skel: skel };
    function sample(name, t, loop, o2) {
      var c = MO.clips[name], n = c.n, f = t / c.d * (n - 1); if (loop) { f %= (n - 1); if (f < 0) f += n - 1; } else f = f < 0 ? 0 : f > n - 1 ? n - 1 : f;
      var i = Math.min(n - 2, Math.floor(f)), k = f - i, p = c.at + i * ST, q = p + ST, a = mo, j;
      for (j = 0; j < 3; j++) o2[NB * 4 + j] = (a[p + j] + (a[q + j] - a[p + j]) * k) / 8000; p += 3; q += 3;
      for (var bi = 0; bi < NB; bi++, p += 3, q += 3) {
        var x0 = a[p] / 32767, y0 = a[p + 1] / 32767, z0 = a[p + 2] / 32767, w0 = Math.sqrt(Math.max(0, 1 - x0 * x0 - y0 * y0 - z0 * z0)), x1 = a[q] / 32767, y1 = a[q + 1] / 32767, z1 = a[q + 2] / 32767, w1 = Math.sqrt(Math.max(0, 1 - x1 * x1 - y1 * y1 - z1 * z1));
        var s = x0 * x1 + y0 * y1 + z0 * z1 + w0 * w1 < 0 ? -k : k, r = 1 - k, x = x0 * r + x1 * s, y = y0 * r + y1 * s, z = z0 * r + z1 * s, w = w0 * r + w1 * s, l = 1 / Math.sqrt(x * x + y * y + z * z + w * w), e = bi * 4; o2[e] = x * l; o2[e + 1] = y * l; o2[e + 2] = z * l; o2[e + 3] = w * l;
      }
      return o2;
    }
    function blend(a, c, k) {
      if (k <= 0) return a; for (var i = 0; i < NB; i++) { var e = i * 4, r = 1 - k, s = a[e] * c[e] + a[e + 1] * c[e + 1] + a[e + 2] * c[e + 2] + a[e + 3] * c[e + 3] < 0 ? -k : k, x = a[e] * r + c[e] * s, y = a[e + 1] * r + c[e + 1] * s, z = a[e + 2] * r + c[e + 2] * s, w = a[e + 3] * r + c[e + 3] * s, l = 1 / Math.sqrt(x * x + y * y + z * z + w * w); a[e] = x * l; a[e + 1] = y * l; a[e + 2] = z * l; a[e + 3] = w * l; }
      for (var j = NB * 4; j < PL; j++) a[j] += (c[j] - a[j]) * k; return a;
    }
    function snapNow(d) { snap.set(out); fadeT = 0; fadeD = d; }
    b.has = function (c) { return !!MO.clips[c]; }; b.dur = function (c) { return MO.clips[c].d; }; b.clipV = function (c) { return MO.clips[c].v * sc; };
    b.act = function (clip, a) { a = a || {}; snapNow(a.fade == null ? .15 : a.fade); act = { clip: clip, t: a.at || 0, map: a.map || null, loop: !!a.loop, hold: !!a.hold, rate: a.rate || 1, dur: a.map ? a.map[a.map.length - 1][0] : MO.clips[clip].d / (a.rate || 1) }; b.action = clip; return act; };
    b.stop = function (f) { if (act) { snapNow(f == null ? .22 : f); act = null; b.action = null; } };
    b.setLod = function (l) { if (l === b.lod) return; b.lod = l; lods[0].visible = l === 0; lods[1].visible = l === 1; };
    var G3 = { horse: ['walk', 'trot', 'run'], fox: ['walk', 'trot', 'run'], dragon: ['walk', 'walk', 'walk'] }[K0.rig], V = G3.map(function (c) { return Math.max(.4, MO.clips[c].v) * sc; });
    if (kind === 'horse' || kind === 'deer') V = [1.9 * sc, 4.6 * sc, 10.5 * sc]; if (kind === 'wolf') V = [1.7 * sc, 3.8 * sc, 9.5 * sc]; b.gaits = V;
    b.loco = function (dt, v) { sp += (v - sp) * Math.min(1, dt * 9); b.moving = true; };
    function gait(dt) {
      var v = Math.abs(sp), k = ss((v - .1) / .6); idleT += dt; sample(o.idle || (b.alert && MO.clips['idle-alert'] ? 'idle-alert' : 'idle'), idleT, true, cur); if (k <= 0) { b.gait = ''; return; }
      var i = v < (V[0] + V[1]) * .5 ? 0 : v < (V[1] + V[2]) * .45 ? 1 : 2, lo = [0, (V[0] + V[1]) * .5, (V[1] + V[2]) * .45][i], w = i ? ss((v - lo) / (V[i] - lo) * 1.6) : 1, a = G3[Math.max(0, i - 1)], c = G3[i], da = MO.clips[a].d, dc = MO.clips[c].d;
      var cyc = i ? (v / V[i - 1] / da) * (1 - w) + (v / V[i] / dc) * w : v / V[0] / dc; cyc = Math.min(cyc, 2.6); b.cyc = cyc; b.gait = c; b.phase = (b.phase + dt * cyc * (sp < 0 ? -1 : 1) + 1) % 1;
      sample(c, b.phase * dc, true, p1); if (w < 1) { sample(a, b.phase * da, true, p2); blend(p1, p2, 1 - w); } blend(cur, p1, k);
    }
    function rot(n, ax, an) { var i = I[n]; if (i == null || Math.abs(an) < 1e-4) return; tq.fromArray(out, i * 4); tq2.setFromAxisAngle(ax, an); tq.premultiply(tq2).toArray(out, i * 4); }
    b.aim = function (y, p) { b.yaw_ = y; b.pitch_ = p || 0; };
    b.update = function (dt, ground) {
      if (act) { act.t += dt; if (!act.hold && !act.loop && act.t >= act.dur) b.stop(); }
      gait(dt); if (act) { sample(act.clip, act.map ? remap(act.map, act.t) : act.t * act.rate, act.loop, cur); }
      out.set(cur); if (fadeT < 1) { fadeT += dt / Math.max(.001, fadeD); if (fadeT < 1) blend(out, snap, 1 - ss(fadeT)); }
      b.lookY = (b.lookY || 0) + (b.yaw_ - (b.lookY || 0)) * Math.min(1, dt * 6); b.lookP = (b.lookP || 0) + (b.pitch_ - (b.lookP || 0)) * Math.min(1, dt * 6); b.jawN += (b.jaw - b.jawN) * Math.min(1, dt * 18);
      var nk = kind === 'dragon' ? ['spine_2', 'spine_3', 'spine_4', 'head'] : ['spine_4', 'spine_5', 'spine_6', 'head']; nk.forEach(function (n) { rot(n, YA, b.lookY * .28); rot(n, XA, b.lookP * .28); });
      if (b.jawN > .005) rot(kind === 'dragon' ? 'mouth_lower' : 'mouth', XA, b.jawN);
      for (var i = 0; i < NB; i++) bones[i].quaternion.fromArray(out, i * 4);
      var h = K0.J[hi]; bones[hi].position.set(h[0] + out[NB * 4], h[1] + out[NB * 4 + 1], h[2] + out[NB * 4 + 2]);
      if (ground && b.tilt) { var y = root.rotation.y, L = kind === 'dragon' ? .8 * sc : .62 * sc, sx = Math.sin(y), cz = Math.cos(y), P = root.position, f = ground(P.x + sx * L, P.z + cz * L, P.y), r = ground(P.x - sx * L, P.z - cz * L, P.y), W = .25 * sc, a1 = ground(P.x + cz * W, P.z - sx * W, P.y), a2 = ground(P.x - cz * W, P.z + sx * W, P.y); pitch += (Math.max(-.6, Math.min(.6, -Math.atan2(f - r, 2 * L))) - pitch) * Math.min(1, dt * 8); roll += (Math.max(-.3, Math.min(.3, Math.atan2(a1 - a2, 2 * W))) * .6 - roll) * Math.min(1, dt * 8); rig.rotation.set(pitch, 0, roll); rig.position.y = Math.max(-.5 * sc, Math.min(.5 * sc, (f + r) / 2 - P.y)) * .8; }
      if (kind === 'dragon' && CL.sun) { mat.userData.u.uSunV.value.copy(CL.sun.position).sub(CL.sun.target.position).transformDirection(CL.camObj ? CL.camObj.matrixWorldInverse : root.matrixWorld); mat.userData.u.uSunC.value.copy(CL.sun.color).multiplyScalar(CL.sun.intensity); }
    };
    b.glow = function (r, g2, b2) { mat.userData.u.uGlow.value.setRGB(r, g2, b2); };
    b.dispose = function () { if (root.parent) root.parent.remove(root); mat.dispose(); if (fm) fm.dispose(); skel.dispose(); };
    b.loco(0, 0); b.update(0); return b;
  };
})();
