/* =====================================================================================
   THE LAND OF THE GODS · the cast: soldiers, raiders and townsfolk in their hundreds.

   Every figure is the same sculpted, dressed and armoured person the story uses (LG.buildPerson + LG.outfit), pressed
   once into a mould at three levels of detail. A mould is one mesh; the whole host is drawn with a handful of
   instanced calls. Their movements (walk, run, cuts, thrusts, guard, fall ...) are sampled once from the hero's own
   poses into a small texture of bone matrices, so each man moves on his own with real elbows and knees at no cost to
   the processor.

   LG.Cast(scene, {max, drawDistance}) -> { add(o), remove(p), update(dt, cam) }
     o: { mould, skin, top, bottom, plate, height }   colours as '#rrggbb' (as authored, sRGB)
     p: { pos, yaw, speed, phase, pose, poseT, h }     the same handles as K.Crowd
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, K = OASIS.Kit, PI = Math.PI, S = LG.S, NB = 17;

  /* ---------------------------------------------------------------- movement: poses sampled into a texture */
  var CLIPS = {
    idle: { n: 14, len: 4.6, swing: true, at: function (P, k) { P.t = k * 4.6; P.pose('idle', 0, { snap: true }); } },
    walk: { n: 22, loop: true, at: function (P, k) { P.phase = k * PI * 2; P.pose('walk', 0, { snap: true, amp: 0.95, run: 0 }); } },
    march: { n: 22, loop: true, at: function (P, k) { P.phase = k * PI * 2; P.pose('walk', 0, { snap: true, amp: 0.9, run: 0 }); arms(P, 0.85); } },
    run: { n: 20, loop: true, at: function (P, k) { P.phase = k * PI * 2; P.pose('walk', 0, { snap: true, amp: 1.1, run: 1 }); } },
    guard: { n: 12, len: 2.4, swing: true, at: function (P, k) { P.t = k * 2.4; P.shielded = false; P.pose('block', 0, { snap: true }); } },
    ward: { n: 12, len: 2.4, swing: true, at: function (P, k) { P.t = k * 2.4; P.shielded = true; P.pose('block', 0, { snap: true }); P.shielded = false; } },
    cut: { n: 18, len: 0.72, at: function (P, k) { P.pose('attack', 0, { snap: true, move: LG.SWINGS.slash1, k: k }); } },
    back: { n: 18, len: 0.72, at: function (P, k) { P.pose('attack', 0, { snap: true, move: LG.SWINGS.slash2, k: k }); } },
    thrust: { n: 18, len: 0.74, at: function (P, k) { P.pose('attack', 0, { snap: true, move: LG.SWINGS.thrust, k: k }); } },
    smash: { n: 20, len: 0.95, at: function (P, k) { P.pose('attack', 0, { snap: true, move: LG.SWINGS.smash, k: k }); } },
    aim: { n: 10, len: 0.9, at: function (P, k) { P.pose('aim', 0, { snap: true, draw: k }); } },
    hurt: { n: 10, len: 0.42, from: 'guard', at: function (P, k) { P.pose(k < 0.5 ? 'hit' : 'block', k ? 0.047 : 0, { rate: 22 }); } },
    fall: { n: 18, len: 0.95, from: 'idle', at: function (P, k) { P.pose('dead', k ? 0.055 : 0, { rate: 5.5 }); } },
    talk: { n: 20, len: 5.2, swing: true, at: function (P, k) { P.t = k * 5.2; P.pose('talk', 0, { snap: true }); } },
    hoe: { n: 14, len: 1.31, swing: true, at: function (P, k) { P.t = k * PI / 2.4; P.pose('hoe', 0, { snap: true }); } },
    sweep: { n: 14, len: 1.31, swing: true, at: function (P, k) { P.t = (k - 0.5) * PI / 2.4; P.pose('sweep', 0, { snap: true }); } },
    pray: { n: 6, len: 3, swing: true, at: function (P, k) { P.t = k * 3; P.pose('pray', 0, { snap: true }); } },
    sit: { n: 10, len: 5, swing: true, at: function (P, k) { P.t = k * 5; P.pose('sit', 0, { snap: true }); } },
    carry: { n: 22, loop: true, at: function (P, k) { P.phase = k * PI * 2; P.pose('carry', 0, { snap: true, amp: 0.8, run: 0 }); } },
    cheer: { n: 12, len: 0.8, swing: true, at: function (P, k) { P.t = 0; P.pose('idle', 0, { snap: true }); cheer(P, k); } },
    wave: { n: 10, len: 0.5, swing: true, at: function (P, k) { P.t = 0; P.pose('idle', 0, { snap: true }); wave(P, k); } }
  };
  function arms(P, k) {      // weapon carried upright on the march, shield arm across
    var a = P.armR, b = P.armL; a.upper.rotation.set(-0.25 + a.upper.rotation.x * 0.25, 0, -0.16); a.fore.rotation.set(-1.25, 0, 0); a.hand.rotation.set(0.1, 0, 0);
    b.upper.rotation.set(-0.35 + b.upper.rotation.x * 0.2, 0, 0.16); b.fore.rotation.set(-1.15 * k, 0, 0);
  }
  function cheer(P, k) { P.armR.upper.rotation.set(-2.5 - k * 0.45, 0, -0.35); P.armR.fore.rotation.set(-0.55 + k * 0.4, 0, 0); P.armL.upper.rotation.set(-0.5, 0, 0.35); P.armL.fore.rotation.set(-1.4, 0, 0); P.chest.rotation.x = -0.12 - k * 0.08; P.head.rotation.x = -0.18; }
  function wave(P, k) { P.armR.upper.rotation.set(-2.2, 0, -0.55); P.armR.fore.rotation.set(-0.7, 0, -0.45 + k * 0.9); P.head.rotation.x = -0.05; }

  function half(v) {         // float -> half float
    var f = new Float32Array(1), i = new Int32Array(f.buffer); f[0] = v; var x = i[0], s = (x >> 16) & 0x8000, e = ((x >> 23) & 0xff) - 112, m = x & 0x7fffff;
    if (e <= 0) return s; if (e >= 31) return s | 0x7bff; return s | (e << 10) | (m >> 13);
  }
  var bank = null;
  function sampleMoves() {
    if (bank) return bank;
    var rows = [], T = { m: {}, f: {}, b: {} }, X = new THREE.Matrix4();
    ['m', 'f', 'b'].forEach(function (kind) {
      var P = rig(kind), sk = P.sculpted.parts[0].skeleton;
      function push() { P.root.updateMatrixWorld(true); var r = new Float32Array(NB * 12); for (var j = 0; j < NB; j++) { X.multiplyMatrices(sk.bones[j].matrixWorld, sk.boneInverses[j]); var e = X.elements; for (var c = 0; c < 3; c++) { r[j * 12 + c * 4] = e[c]; r[j * 12 + c * 4 + 1] = e[4 + c]; r[j * 12 + c * 4 + 2] = e[8 + c]; r[j * 12 + c * 4 + 3] = e[12 + c]; } } rows.push(r); }
      Object.keys(CLIPS).forEach(function (name) {
        var C = CLIPS[name], a = rows.length, i;
        if (C.from) { P.t = 0; P.pose(C.from === 'guard' ? 'block' : 'idle', 0, { snap: true }); }
        for (i = 0; i < C.n; i++) { C.at(P, i / (C.loop ? C.n : C.n - 1)); push(); }
        if (C.loop) rows.push(rows[a]);          // the first frame again, so that the loop closes
        T[kind][name] = { a: a, n: C.n, len: C.len, loop: C.loop, swing: C.swing };
      });
    });
    var w = NB * 3, h = rows.length, D = new Uint16Array(w * h * 4);
    rows.forEach(function (r, y) { for (var i = 0; i < r.length; i++) D[y * w * 4 + i] = half(r[i]); });
    var tx = new THREE.DataTexture(D, w, h, THREE.RGBAFormat, THREE.HalfFloatType); tx.minFilter = tx.magFilter = THREE.LinearFilter; tx.generateMipmaps = false; tx.needsUpdate = true;
    return (bank = { tex: { value: tx }, size: { value: new THREE.Vector2(1 / w, 1 / h) }, rigs: T });
  }
  function rig(kind, o) { return LG.buildPerson(Object.assign({ gender: kind === 'f' ? 'f' : 'm', hero: false, scale: 1, crown: 'none', kind: kind === 'b' ? 'b' : null, cloth: kind === 'b' ? 'short' : undefined }, o || {})); }

  /* ---------------------------------------------------------------- the moulds: one person -> one mesh (three levels) */
  var CH = { FIX: 0, SKIN: 1, TOP: 2, LOW: 3, PLATE: 4, HAIR: 5, HEAD: 6 };
  function press(per, kind, o) {
    var sc = per.sculpted, sk = sc.parts[0].skeleton, M = per.M, jd = LG.PEOPLE_DATA[kind].joints, size = per.body.scale.x, j;
    per.root.updateMatrixWorld(true);
    var home = sk.bones.slice(0, NB).map(function (b, i) { return new THREE.Matrix4().copy(sk.boneInverses[i]).invert().multiply(new THREE.Matrix4().copy(b.matrixWorld).invert()); });
    var plate = LG.outfit.mats ? LG.outfit.mats() : {}, plates = [plate.steel, plate.dark, plate.scale, plate.mail, M.armour];
    var hem = jd.hips[1] - (kind === 'f' ? 0.94 : 0.74);
    var src = [];                                  // {P, N, I, B(bone pairs), look, cell}
    function lookOf(m) {
      if (m === sc.skin) return { c: [1, 1, 1], ch: CH.SKIN, m: 0, r: 0.56, s: S.SKIN, k: 9, aux: 20 + (m.userData.u.uVest.value || 0) };
      if (m === sc.head) return { c: LG.HEADS.heads[sc.face].ref, ch: CH.HEAD, m: 0, r: 0.55, s: S.SKIN, k: 9 };
      if (m === sc.hair || m === M.hair) return { c: o.hair || [0.07, 0.05, 0.04], ch: CH.HAIR, m: 0, r: 0.5, s: S.HAIR, k: 6 };
      if (m === sc.cloth || m === M.silk) return { c: [1, 1, 1], ch: CH.LOW, m: 0, r: 0.74, s: S.NONE, k: 3, hem: m === sc.cloth && kind !== 'b' };
      if (m === M.silk2) return { c: [1, 1, 1], ch: CH.TOP, m: 0, r: 0.72, s: S.NONE, k: 4 };
      var id = m.defines && m.defines.LG_FIXED ? parseFloat(m.defines.LG_FIXED) : 0;
      return { c: [m.color.r, m.color.g, m.color.b], ch: plates.indexOf(m) >= 0 ? CH.PLATE : CH.FIX, m: m.metalness, r: m.roughness, s: id, k: m.userData.lgS || 4 };
    }
    // the sculpted, skinned body: its own stored levels
    var body = [[], []];
    sc.parts.forEach(function (m) {
      var part = m.name.slice(3), L = lookOf(m.material);
      [1, 2].forEach(function (lod, li) {
        var head = part === 'head', g = m.userData.lods[head ? li : lod], uv = head ? g.attributes.uv.array : null, ed = head ? g.attributes.aEdge.array : null, n = g.attributes.position.count, P = new Float32Array(n * 3), N = new Float32Array(n * 3), B = new Uint8Array(n * 3), AO = g.attributes.aAO.array, v = new THREE.Vector3(), si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array;
        for (var i = 0; i < n; i++) {
          v.fromBufferAttribute(g.attributes.position, i); if (o.helm && part === 'hair') { var up = LG.smooth(-0.03, 0.05, v.y - jd.headC[1]); v.x -= (v.x - jd.headC[0]) * 0.2 * up; v.z -= (v.z - jd.headC[2]) * 0.2 * up; v.y -= Math.max(0, v.y - jd.headC[1]) * 0.24 * up; }
          v.applyMatrix4(m.bindMatrix); v.toArray(P, i * 3); v.fromBufferAttribute(g.attributes.normal, i).toArray(N, i * 3);
          var a = 0, b = 1, q; for (q = 1; q < 4; q++) if (sw[i * 4 + q] > sw[i * 4 + a]) a = q; b = a === 0 ? 1 : 0; for (q = 0; q < 4; q++) if (q !== a && sw[i * 4 + q] > sw[i * 4 + b]) b = q;
          B[i * 3] = si[i * 4 + a]; B[i * 3 + 1] = si[i * 4 + b]; B[i * 3 + 2] = Math.round(255 * sw[i * 4 + b] / Math.max(1, sw[i * 4 + a] + sw[i * 4 + b]));
        }
        var used = new Uint8Array(n); g.index.array.forEach(function (q) { used[q] = 1; }); body[li].push({ P: P, N: N, I: g.index.array, B: B, AO: AO, L: L, uv: uv, ed: ed, used: used });
      });
    });
    // everything rigid (ornaments, armour, weapons) rides the joint it hangs from
    per.root.traverse(function (m) {
      if (!m.isMesh || m.isSkinnedMesh || !m.visible || m.material.transparent) return;
      var p = m; while (p && sk.bones.indexOf(p) < 0) { if (!p.visible) return; p = p.parent; } if (!p) return;
      j = sk.bones.indexOf(p); if (j >= NB) return;
      var X = new THREE.Matrix4().multiplyMatrices(home[j], m.matrixWorld), g = m.geometry, eye = per.eyes && per.eyes.indexOf(m) >= 0;
      if (eye) g = eyeball(); var n = g.attributes.position.count, P = new Float32Array(n * 3), N = new Float32Array(n * 3), v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(X), i, I;
      for (i = 0; i < n; i++) { v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(X).toArray(P, i * 3); v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize().toArray(N, i * 3); }
      if (g.index) I = g.index.array; else { I = new Uint32Array(n); for (i = 0; i < n; i++) I[i] = i; }
      if (X.determinant() < 0) { I = Array.prototype.slice.call(I); for (i = 0; i < I.length; i += 3) { var t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } }
      var L; if (eye) L = { c: [1, 1, 1], ch: CH.FIX, m: 0, r: 0.12, s: 0, k: 1, e: kind === 'b' ? 1.4 : 0 };
      else L = lookOf(m.material);
      src.push({ P: P, N: N, I: I, j: j, L: L, eye: eye, C: eye ? eyeInk(kind === 'b') : g.attributes.color && m.material.vertexColors ? g.attributes.color.array : null, w: m.material.vertexColors ? g.attributes : null });
    });
    function make(bodyLevel, cell, small, far) {
      var P = [], N = [], C = [], MR = [], SF = [], EM = [], SK = [], AX = [], UV = [], I = [], base = 0;
      function vert(px, py, pz, nx, ny, nz, c, ao, L, b0, b1, w, mr, u, v, ed) {
        P.push(px, py, pz); var l = Math.hypot(nx, ny, nz) || 1; N.push(nx / l * 127, ny / l * 127, nz / l * 127); C.push(c[0] * ao * 255, c[1] * ao * 255, c[2] * ao * 255);
        MR.push((mr ? mr[0] : L.m) * 255, (mr ? mr[1] : L.r) * 255); SF.push(L.s); EM.push(L.e || 0); SK.push(b0, b1, w, L.ch); AX.push(L.k / size, L.hem ? py / size - hem : L.aux || 9); UV.push(u || 0, v || 0, ed || 0);
      }
      body[bodyLevel].forEach(function (q) {
        var n = q.P.length / 3, map = null, i, seen, m = 0;
        if (q.uv) {         // the scanned head: its own levels, with its picture
          for (i = 0; i < n; i++) vert(q.P[i * 3], q.P[i * 3 + 1], q.P[i * 3 + 2], q.N[i * 3], q.N[i * 3 + 1], q.N[i * 3 + 2], q.L.c, 1, q.L, q.B[i * 3], q.B[i * 3 + 1], q.B[i * 3 + 2], null, q.uv[i * 2] / 65535, q.uv[i * 2 + 1] / 65535, q.ed[i] / 255);
          for (i = 0; i < q.I.length; i++) I.push(base + q.I[i]); base += n; return;
        }
        if (far) {          // seen from afar a few hundred points carry the shape
          map = new Int32Array(n); seen = {}; var sum = [];
          for (i = 0; i < n; i++) { if (!q.used[i]) continue; var k = Math.round(q.P[i * 3] / far) + ',' + Math.round(q.P[i * 3 + 1] / far) + ',' + Math.round(q.P[i * 3 + 2] / far), h = seen[k]; if (h === undefined) { h = seen[k] = m++; sum.push([0, 0, 0, 0, 0, 0, 0, 0, i]); } var a = sum[h]; for (var c = 0; c < 3; c++) { a[c] += q.P[i * 3 + c]; a[3 + c] += q.N[i * 3 + c]; } a[6]++; a[7] += q.AO[i]; map[i] = h; }
          sum.forEach(function (a) { var w = 1 / a[6], f = a[8]; vert(a[0] * w, a[1] * w, a[2] * w, a[3], a[4], a[5], q.L.c, 0.42 + 0.58 * a[7] * w / 255, q.L, q.B[f * 3], q.B[f * 3 + 1], q.B[f * 3 + 2]); });
          for (i = 0; i < q.I.length; i += 3) { var x = map[q.I[i]], y = map[q.I[i + 1]], z = map[q.I[i + 2]]; if (x !== y && y !== z && x !== z) I.push(base + x, base + y, base + z); } base += m; return;
        }
        for (i = 0; i < n; i++) { var ao = q.AO[i] / 255; vert(q.P[i * 3], q.P[i * 3 + 1], q.P[i * 3 + 2], q.N[i * 3], q.N[i * 3 + 1], q.N[i * 3 + 2], q.L.c, 0.42 + 0.58 * ao, q.L, q.B[i * 3], q.B[i * 3 + 1], q.B[i * 3 + 2]); }
        for (i = 0; i < q.I.length; i++) I.push(base + q.I[i]); base += n;
      });
      src.forEach(function (q) {
        if (q.eye && small > 0.05) return;
        var n = q.P.length / 3, map = new Int32Array(n), i, seen = {}, A = [], c0 = q.eye ? 0 : cell;
        if (!q.eye) { var lo = [9, 9, 9], hi = [-9, -9, -9]; for (i = 0; i < n * 3; i++) { lo[i % 3] = Math.min(lo[i % 3], q.P[i]); hi[i % 3] = Math.max(hi[i % 3], q.P[i]); } if (Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) < small) return; }
        for (i = 0; i < n; i++) {
          var x = q.P[i * 3], y = q.P[i * 3 + 1], z = q.P[i * 3 + 2], nx = q.N[i * 3], ny = q.N[i * 3 + 1], nz = q.N[i * 3 + 2], k;
          k = c0 ? Math.round(x / c0) + ',' + Math.round(y / c0) + ',' + Math.round(z / c0) + (far ? '' : ',') + (far ? '' : Math.abs(nx) > Math.abs(ny) && Math.abs(nx) > Math.abs(nz) ? (nx > 0 ? 1 : 2) : Math.abs(ny) > Math.abs(nz) ? (ny > 0 ? 3 : 4) : nz > 0 ? 5 : 6) : i;
          var h = seen[k]; if (h === undefined) { h = seen[k] = A.length; A.push([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]); } var a = A[h]; a[0] += x; a[1] += y; a[2] += z; a[3] += nx; a[4] += ny; a[5] += nz; a[6]++;
          if (q.C) { a[7] += q.C[i * 3]; a[8] += q.C[i * 3 + 1]; a[9] += q.C[i * 3 + 2]; } map[i] = h;
        }
        var tri = 0; for (i = 0; i < q.I.length; i += 3) { var t0 = map[q.I[i]], t1 = map[q.I[i + 1]], t2 = map[q.I[i + 2]]; if (t0 === t1 || t1 === t2 || t0 === t2) continue; I.push(base + t0, base + t1, base + t2); tri++; }
        if (!tri) return;
        A.forEach(function (a) { var m = 1 / a[6], L = q.L; vert(a[0] * m, a[1] * m, a[2] * m, a[3], a[4], a[5], q.C ? [a[7] * m * L.c[0], a[8] * m * L.c[1], a[9] * m * L.c[2]] : L.c, 1, L, q.j, 0, 0); }); base += A.length;
      });
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(N), 3, true));
      g.setAttribute('color', new THREE.BufferAttribute(Uint8ClampedArray.from(C), 3, true)); g.setAttribute('mr', new THREE.BufferAttribute(Uint8ClampedArray.from(MR), 2, true)); g.setAttribute('surf', new THREE.Float32BufferAttribute(SF, 1)); g.setAttribute('emis', new THREE.Float32BufferAttribute(EM, 1));
      g.attributes.color.array = new Uint8Array(g.attributes.color.array.buffer); g.attributes.mr.array = new Uint8Array(g.attributes.mr.array.buffer);
      g.setAttribute('aSkin', new THREE.BufferAttribute(Uint8Array.from(SK), 4)); g.setAttribute('aAux', new THREE.Float32BufferAttribute(AX, 2)); g.setAttribute('aHead', new THREE.Float32BufferAttribute(UV, 3)); g.setIndex(base > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
      g.computeBoundingBox(); g.computeBoundingSphere(); return g;
    }
    return [make(0, 0.0075, 0.012), make(1, 0.032, 0.06), make(1, 0.055, 0.16, 0.04)];
  }
  var ball = null, inks = {};
  function eyeball() { if (!ball) ball = new THREE.SphereGeometry(1, 12, 9).rotateX(PI / 2); return ball; }
  function eyeInk(demon) {
    if (inks[demon]) return inks[demon]; var p = eyeball().attributes.position, a = new Float32Array(p.count * 3);
    for (var i = 0; i < p.count; i++) { var z = p.getZ(i), c = z > 0.97 ? [0.02, 0.015, 0.01] : z > 0.8 ? (demon ? [1, 0.55, 0.1] : [0.2, 0.1, 0.05]) : demon ? [0.75, 0.5, 0.2] : [0.86, 0.82, 0.76]; a.set(c, i * 3); }
    return (inks[demon] = a);
  }

  /* ---------------------------------------------------------------- material */
  var VERT_PARS = ['attribute vec4 aSkin; attribute vec2 aAux; attribute vec4 iAnim; attribute vec4 iDye; uniform sampler2D uBones; uniform vec2 uBoneS;',
    'mat4 lgB1(float i, float row){ float v = (row + 0.5)*uBoneS.y, u = (i*3.0 + 0.5)*uBoneS.x; vec4 a = texture2D(uBones, vec2(u, v)), b = texture2D(uBones, vec2(u + uBoneS.x, v)), c = texture2D(uBones, vec2(u + 2.0*uBoneS.x, v));',
    '  return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0); }',
    'mat4 lgRow(float row){ float w = aSkin.z/255.0; mat4 q = lgB1(aSkin.x, row); if (w > 0.01) q = q*(1.0 - w) + lgB1(aSkin.y, row)*w; return q; }',
    'mat4 lgPose(){ mat4 q = lgRow(iAnim.x); if (iAnim.z > 0.004) q = q*(1.0 - iAnim.z) + lgRow(iAnim.y)*iAnim.z; return q; }'].join('\n');
  function patchDepth(m) {
    m.onBeforeCompile = function (sh) {
      var B = sampleMoves(); sh.uniforms.uBones = B.tex; sh.uniforms.uBoneS = B.size;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <skinning_vertex>', 'transformed = (lgPose()*vec4(transformed, 1.0)).xyz;');
    };
    m.customProgramCacheKey = function () { return 'lg-cast-depth'; }; return m;
  }
  var mats = {}, depthM = null;
  function material(kind) {
    if (mats[kind]) return mats[kind];
    var B = sampleMoves(), jd = LG.PEOPLE_DATA[kind].joints, f = kind === 'f', hm = LG.HEADS ? LG.People.headMaps() : null, U = { uHead: { value: hm && hm.map }, uVJ: { value: new THREE.Vector4(jd.chest[1], jd.sh[0], jd.sh[1], jd.aA) }, uCHC: { value: new THREE.Vector3().fromArray(jd.headC) }, uCHS: { value: f ? 0.95 : 1 }, uCF: { value: f ? 1 : 0 }, uCB: { value: kind === 'b' ? 1 : 0 } };
    var m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 1, side: THREE.DoubleSide });     // both sides: nobody is hollow from any angle
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uBones = B.tex; sh.uniforms.uBoneS = B.size; for (var k in U) sh.uniforms[k] = U[k];
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS + '\nattribute vec3 aHead; varying vec3 vHU; varying vec3 vHR; varying vec3 vCR; varying vec2 vCK;\nvec3 lgInk(float f){ return vec3(floor(f/65536.0), mod(floor(f/256.0), 256.0), mod(f, 256.0))/255.0; }')
        .replace('#include <color_vertex>', '#include <color_vertex>\n{ float ch = aSkin.w; if (ch > 0.5) { if (ch < 1.5) vColor *= lgInk(iDye.x); else if (ch < 2.5) vColor *= lgInk(iDye.y); else if (ch < 3.5) vColor *= lgInk(iDye.z); else if (ch < 4.5) vColor *= lgInk(iDye.w); else if (ch > 5.5) vColor = lgInk(iDye.x); } vHU = aHead; vHR = ch > 5.5 ? color : lgInk(iDye.y); }')
        .replace('#include <beginnormal_vertex>', 'mat4 lgQ = lgPose(); vec3 objectNormal = normalize(mat3(lgQ)*normal);')
        .replace('#include <skinning_vertex>', 'vCR = position; vCK = vec2(aSkin.w, aAux.y); vSP = position*aAux.x; vSN = normal; { mat3 q3 = normalMatrix*mat3(instanceMatrix)*mat3(lgQ); vSX = normalize(q3[0]); vSY = normalize(q3[1]); vSZ = normalize(q3[2]); }\ntransformed = (lgQ*vec4(position, 1.0)).xyz;');
      sh.fragmentShader = ('uniform sampler2D uHead; uniform vec4 uVJ; varying vec3 vHU; varying vec3 vHR; varying vec3 vCR; varying vec2 vCK; uniform vec3 uCHC; uniform float uCHS, uCF, uCB; float cHem;\n#define uFem uCF\n#define uFour 0.0\n#define uMark 0.0\n#define uStub 0.6\n#define uBrow vec3(0.006, 0.004, 0.003)\n#define uLip vec3(0.2, 0.05, 0.04)\nfloat uMarkK;\n' + LG.People.NOISE + '\n' + LG.People.VEST + '\n' + LG.People.HEADTONE + '\n' + LG.People.FACE + '\n' + sh.fragmentShader)
        .replace('#include <alphamap_fragment>', [
          '{ cHem = 0.0; float cd = length(vViewPosition); vec4 hd = texture2D(uHead, vHU.xy); vec2 vsf = vestMask(vCR, vCK.y > 21.5 ? 2.0 : 1.0, uVJ);',
          // the dyes are stored as authored: they turn to linear light here like every other colour
          '  if (vCK.x > 5.5) { if (hd.a < 0.4) discard; hd.rgb = mix(pow(hd.rgb*0.9478672986 + 0.0521327014, vec3(2.4)), hd.rgb*0.0773993808, vec3(lessThanEqual(hd.rgb, vec3(0.04045)))); diffuseColor.rgb = headTone(hd.rgb, vHR, mix(vColor, pow(max(vColor, vec3(0.0)), vec3(2.2)), uLin), clamp(vHU.z, 0.0, 1.0)); }',
          '  if (vCK.x > 0.5 && vCK.x < 1.5) { vec3 skc = diffuseColor.rgb; float bl = pN(vCR*38.0)*0.6 + pN(vCR*90.0)*0.4; skc *= 0.88 + bl*0.22;',
          '    if (uCB > 0.5) { float ma = pN(vCR*9.0), mb = pN(vCR*26.0 + ma*3.0), bk = smoothstep(0.02, -0.09, vCR.z), en = max(smoothstep(0.45, 0.05, vCR.y), smoothstep(0.42, 0.78, abs(vCR.x)));',
          '      skc = mix(skc, skc*vec3(1.12, 1.02, 0.86) + 0.01, smoothstep(0.4, 0.8, ma)*(1.0 - bk)); skc = mix(skc, skc*vec3(0.3, 0.27, 0.32), clamp(smoothstep(0.52, 0.7, mb*0.85 + bk*0.14)*0.6 + bk*0.42 + en*0.6, 0.0, 0.86)); }',
          '    if (cd < 26.0 && (uCB > 0.5 || vCK.y < 19.0)) { vec3 fq = (vCR - uCHC)/uCHS; faceMarks(fq, skc); }',
          '    if (vCK.y > 20.5) { skc = mix(skc, mix(vestCloth(vCR, mix(vHR, pow(max(vHR, vec3(0.0)), vec3(2.2)), uLin)), vec3(0.62, 0.34, 0.06), vsf.y*0.8), vsf.x); cHem = vsf.x*vsf.y; }',
          '    diffuseColor.rgb = skc; }',
          // a woven border along the hem, dust from the road, and creases that catch the light
          '  else if (vCK.x > 1.5 && vCK.x < 3.5) { float wv = pN(vCR*vec3(30.0, 6.0, 30.0)); diffuseColor.rgb *= 0.72 + wv*0.34 + pN(vCR*vec3(75.0, 11.0, 75.0))*0.16; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.22, 0.13)*(0.6 + wv*0.4), (1.0 - smoothstep(0.1, 0.55, vCR.y))*0.3);',
          '    cHem = 1.0 - smoothstep(0.012, 0.018, abs(vCK.y - 0.03)); cHem = max(cHem, 1.0 - smoothstep(0.003, 0.006, abs(vCK.y - 0.062))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.34, 0.06), cHem*0.8); }',
          // plate and mail: dents, tarnish in the hollows
          '  else if (vCK.x > 3.5 && vCK.x < 4.5) { float dn = pN(vCR*22.0)*0.6 + pN(vCR*61.0)*0.4; diffuseColor.rgb *= 0.78 + dn*0.32; } }',
          '#include <alphamap_fragment>'].join('\n'));
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', 'if (vCK.x > 3.5 && vCK.x < 4.5) roughnessFactor = clamp(roughnessFactor + (pN(vCR*34.0) - 0.5)*0.34, 0.16, 1.0); roughnessFactor = mix(roughnessFactor, 0.34, cHem*0.7); metalnessFactor = mix(metalnessFactor, 0.85, cHem*0.7);\n#include <lights_physical_fragment>');
    };
    m.customProgramCacheKey = function () { return 'lg-cast'; };
    LG.surface(m, { attr: true, local: true, scale: 1, bump: 0.011, fade: 16, glow: 0 });
    return (mats[kind] = m);
  }

  /* ---------------------------------------------------------------- moulds by name */
  var MOULDS = {}, made = {};
  LG.mould = function (name, kind, build, o) { MOULDS[name] = Object.assign({ kind: kind, build: build }, o || {}); };
  function mould(name) {
    if (made[name]) return made[name]; var D = MOULDS[name], per = D.build(function (o) { return rig(D.kind, o); });
    return (made[name] = { kind: D.kind, geo: press(per, D.kind, D), rig: sampleMoves().rigs[D.kind] });
  }
  function ink(c, d) { if (c == null) c = d; var q = typeof c === 'string' ? new THREE.Color(c).getHex() : c && c.isColor ? c.getHex() : c; return q; }

  LG.Cast = function (scene, o) {
    o = o || {}; var MAX = o.max || 130, people = [], sets = {}, api = { people: people, drawDistance: o.drawDistance || 200, sets: sets }, B = sampleMoves(), serial = 0;
    if (!depthM) depthM = patchDepth(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
    function set(name) {
      if (sets[name]) return sets[name]; var m = mould(name), S0 = sets[name] = { m: m, lv: [] };
      m.geo.forEach(function (g0, l) {
        var g = new THREE.BufferGeometry(), cap = l === 0 ? Math.min(MAX, 14) : MAX; for (var k in g0.attributes) g.setAttribute(k, g0.attributes[k]); g.setIndex(g0.index); g.boundingBox = g0.boundingBox; g.boundingSphere = g0.boundingSphere;
        var an = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), dy = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); an.setUsage(THREE.DynamicDrawUsage); dy.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iAnim', an); g.setAttribute('iDye', dy);
        var me = new THREE.InstancedMesh(g, material(m.kind), cap); me.instanceMatrix.setUsage(THREE.DynamicDrawUsage); me.count = 0; me.name = 'cast.' + name + '.' + l; me.castShadow = true; me.receiveShadow = l < 2; me.customDepthMaterial = depthM; scene.add(me);
        if (LG.Cull) LG.Cull.inst(me, 0.9); else me.frustumCulled = false;
        S0.lv.push({ me: me, an: an, dy: dy, cap: cap, n: 0 });
      });
      return S0;
    }
    (o.moulds || []).forEach(set);
    api.add = function (a) {
      if (people.length >= MAX) return null; var s = set(a.mould);
      var p = { idx: serial++, set: s, pos: new THREE.Vector3(), yaw: 0, speed: 0, phase: Math.random() * 6, pose: 'idle', poseT: 0, h: a.height || 1, a: a, visible: true, lookYaw: 0, clip: 'idle', ct: Math.random() * 5, row: 0, old: 0, mix: 0, seed: Math.random(),
        dye: [ink(a.skin, 0xb07a52), ink(a.top, 0xc8801a), ink(a.bottom, 0xf0e6cc), ink(a.plate, 0xffffff)] };
      people.push(p); return p;
    };
    api.remove = function (p) { var i = people.indexOf(p); if (i >= 0) people.splice(i, 1); };
    var NAMES = { cower: 'hurt', attack: 'cut', aim: 'aim', fall: 'fall', talk: 'talk', wave: 'wave', cheer: 'cheer', guard: 'guard', hoe: 'hoe', sweep: 'sweep', pray: 'pray', sit: 'sit' };
    function clipOf(p) {
      if (p.pose === 'attack') return p.swing || 'cut';
      if (p.pose === 'fall' || p.pose === 'cower') return NAMES[p.pose];
      if (p.carry && p.speed > 0.15 && p.speed < 3) return 'carry';
      if (p.speed > 0.15) return p.speed > 3 ? 'run' : p.a.armed && p.ranks ? 'march' : 'walk';
      if (p.pose === 'guard') return p.a.shield ? 'ward' : 'guard';
      return NAMES[p.pose] || 'idle';
    }
    var X = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), Sc = new THREE.Vector3();
    api.update = function (dt, cam) {
      var dd = api.drawDistance * api.drawDistance, k, l, i;
      for (k in sets) for (l = 0; l < 3; l++) sets[k].lv[l].n = 0;
      for (i = 0; i < people.length; i++) {
        var p = people[i], T = p.set.m.rig, name = clipOf(p), C = T[name], d2 = cam ? p.pos.distanceToSquared(cam) : 0; p.poseT += dt; p._shown = false;
        if (name !== p.clip) { p.old = p.row; p.mix = 1; p.clip = name; p.ct = 0; }
        else if (p.pose === 'attack' && p.poseT < p.ct - 0.05) { p.old = p.row; p.mix = 1; p.ct = 0; }     // a new blow straight after the last
        p.ct += dt; p.mix = Math.max(0, p.mix - dt * (name === 'fall' || name === 'hurt' ? 9 : 6));
        if (C.loop) { if (p.speed > 0.05) p.phase += dt * (1.6 + p.speed * (name === 'run' ? 1.55 : 2.35)); var f = p.phase / (PI * 2); p.row = C.a + (f - Math.floor(f)) * C.n; }
        else { var t = (p.ct + (C.swing ? p.seed * C.len : 0)) / C.len; if (C.swing) { t = t % 2; if (t > 1) t = 2 - t; } else t = Math.min(1, t); p.row = C.a + t * (C.n - 1); }
        if (!p.visible || d2 > dd || (d2 < 7 && Math.hypot(p.pos.x - cam.x, p.pos.z - cam.z) < 0.7 * p.h)) continue;   // far off, or the camera would stand inside them
        p._shown = true;
        l = d2 < 170 ? 0 : d2 < 2300 ? 1 : 2; var q = p.set.lv[l]; if (l === 0 && q.n >= q.cap) q = p.set.lv[1]; if (q.n >= q.cap) continue;
        E.set(0, p.yaw, 0); Q.setFromEuler(E); V.copy(p.pos); Sc.setScalar(p.h); X.compose(V, Q, Sc); X.toArray(q.me.instanceMatrix.array, q.n * 16);
        var a = q.an.array, n4 = q.n * 4; a[n4] = p.row; a[n4 + 1] = p.old; a[n4 + 2] = p.mix * p.mix * (3 - 2 * p.mix); a[n4 + 3] = p.seed; q.dy.array.set(p.dye, n4); q.n++;
      }
      for (k in sets) for (l = 0; l < 3; l++) { var s = sets[k].lv[l]; s.me.count = s.n; s.me.visible = s.n > 0; if (s.n) { s.me.instanceMatrix.updateRange.count = s.n * 16; s.an.updateRange.count = s.dy.updateRange.count = s.n * 4; s.me.instanceMatrix.needsUpdate = s.an.needsUpdate = s.dy.needsUpdate = true; } }
    };
    return api;
  };
})();
