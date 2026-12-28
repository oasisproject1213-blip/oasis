/* CROWNLANDS people. CL.Human(name, opts) builds a skinned, motion-captured character from cl/data/<name>.js.
     h.root                     Object3D to place in the world (y = feet)
     h.B.head / handR ...       bones (every bind rotation is identity, so local axes match the model's)
     h.loco(dt, fwd, side, set) idle/walk/run from the local velocity; set = {idle, walk, run, sprint, back}
     h.act(clip, opts)          play a clip once: {map:[[time, clipTime]..], upper, fade, loop, hold, rate}
     h.update(dt)               advance, blend, foot IK, push to the skeleton
   Clips live in cl/data/motion.js: 21 bones, 24 fps, hips height scaled by leg length. */
(function () {
  'use strict';
  var CL = window.CL, V3 = THREE.Vector3, Q4 = THREE.Quaternion, PI = Math.PI;
  var BN = ['hips', 'spine', 'chest', 'neck', 'head', 'clavL', 'uarmL', 'farmL', 'handL', 'clavR', 'uarmR', 'farmR', 'handR', 'legL', 'shinL', 'footL', 'toeL', 'legR', 'shinR', 'footR', 'toeR'];
  var PAR = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 2, 9, 10, 11, 0, 13, 14, 15, 0, 17, 18, 19], NB = 21, ST = NB * 3 + 3, PL = NB * 4 + 3;
  var UP = BN.map(function (n, i) { return i >= 1 && i <= 12 ? 1 : 0; });
  var I = {}; BN.forEach(function (n, i) { I[n] = i; });
  function ss(t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }

  /* ---------------------------------------------------------------- pose arithmetic: Float32Array [21 quats, hips xyz] */
  function sample(name, t, loop, out) {
    var M = CL.assets.motion, c = M.clips[name], a = M.a, n = c.n, f = t / c.d * (n - 1);
    if (loop) { f %= (n - 1); if (f < 0) f += n - 1; } else f = f < 0 ? 0 : f > n - 1 ? n - 1 : f;
    var i = Math.min(n - 2, Math.floor(f)), k = f - i, p = c.at + i * ST, q = p + ST;
    for (var j = 0; j < 3; j++) out[NB * 4 + j] = (a[p + j] + (a[q + j] - a[p + j]) * k) / 8000;
    p += 3; q += 3;
    for (var b = 0; b < NB; b++, p += 3, q += 3) {
      var x0 = a[p] / 32767, y0 = a[p + 1] / 32767, z0 = a[p + 2] / 32767, w0 = Math.sqrt(Math.max(0, 1 - x0 * x0 - y0 * y0 - z0 * z0));
      var x1 = a[q] / 32767, y1 = a[q + 1] / 32767, z1 = a[q + 2] / 32767, w1 = Math.sqrt(Math.max(0, 1 - x1 * x1 - y1 * y1 - z1 * z1));
      var s = x0 * x1 + y0 * y1 + z0 * z1 + w0 * w1 < 0 ? -k : k, r = 1 - k, x = x0 * r + x1 * s, y = y0 * r + y1 * s, z = z0 * r + z1 * s, w = w0 * r + w1 * s, l = 1 / Math.sqrt(x * x + y * y + z * z + w * w), o = b * 4;
      out[o] = x * l; out[o + 1] = y * l; out[o + 2] = z * l; out[o + 3] = w * l;
    }
    return out;
  }
  /* a = lerp(a, b, k), optional mask per bone */
  function blend(a, b, k, mask) {
    if (k <= 0) return a;
    for (var i = 0; i < NB; i++) {
      var m = mask ? k * mask[i] : k; if (m <= 0) continue; var o = i * 4, r = 1 - m, s = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0 ? -m : m;
      var x = a[o] * r + b[o] * s, y = a[o + 1] * r + b[o + 1] * s, z = a[o + 2] * r + b[o + 2] * s, w = a[o + 3] * r + b[o + 3] * s, l = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
      a[o] = x * l; a[o + 1] = y * l; a[o + 2] = z * l; a[o + 3] = w * l;
    }
    var h = mask ? k * mask[0] : k; for (var j = NB * 4; j < PL; j++) a[j] += (b[j] - a[j]) * h;
    return a;
  }
  var tq = new Q4(), tq2 = new Q4(), tq3 = new Q4(), tv = new V3(), tv2 = new V3(), tv3 = new V3(), tv4 = new V3(), XA = new V3(1, 0, 0), YA = new V3(0, 1, 0), ZA = new V3(0, 0, 1);
  function remap(m, t) { if (t <= m[0][0]) return m[0][1]; for (var i = 1; i < m.length; i++) if (t < m[i][0]) { var a = m[i - 1], b = m[i]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]); } return m[m.length - 1][1]; }

  /* ---------------------------------------------------------------- geometry cache */
  var geos = {}, texs = {};
  function tex(k, alpha) { if (!texs[k]) { var t = new THREE.Texture(CL.assets.img[k]); t.flipY = false; t.encoding = THREE.sRGBEncoding; t.format = THREE.RGBAFormat; t.anisotropy = 4; t.needsUpdate = true; texs[k] = t; } return texs[k]; }
  function geo(D, L) {
    var g = new THREE.BufferGeometry(), at = D.at + L.at, n = L.n, buf = D.buf;
    function take(T, c) { var a = new T(buf, at, c); at += c * T.BYTES_PER_ELEMENT; at = D.at + ((at - D.at + 3) & ~3); return a; }
    var P = take(Int16Array, n * 3), N = take(Int8Array, n * 4), SI = take(Uint8Array, n * 4), SW = take(Uint8Array, n * 4), UV = take(Uint16Array, n * 2), AM = take(Uint8Array, n * 4), F = take(n < 65536 ? Uint16Array : Uint32Array, L.i);
    var pf = new Float32Array(n * 3); for (var i = 0; i < pf.length; i++) pf[i] = P[i] / 10000;
    g.setAttribute('position', new THREE.BufferAttribute(pf, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true));
    var nf = new Float32Array(n * 3); for (i = 0; i < n; i++) { nf[i * 3] = N[i * 4] / 127; nf[i * 3 + 1] = N[i * 4 + 1] / 127; nf[i * 3 + 2] = N[i * 4 + 2] / 127; } g.setAttribute('normal', new THREE.BufferAttribute(nf, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2, true)); g.setAttribute('aM', new THREE.BufferAttribute(AM, 4)); g.setIndex(new THREE.BufferAttribute(F, 1));
    g.boundingSphere = new THREE.Sphere(new V3(0, 1, 0), 1.9); return g;
  }
  function shells(g, n) {
    var c = g.attributes.position.count, out = new THREE.BufferGeometry(), idx = g.index.array, I2 = new Uint32Array(idx.length * n), sh = new Float32Array(c * n);
    for (var s = 0; s < n; s++) { for (var i = 0; i < idx.length; i++) I2[s * idx.length + i] = idx[i] + s * c; sh.fill(s / (n - 1), s * c, (s + 1) * c); }
    Object.keys(g.attributes).forEach(function (k) { var a = g.attributes[k], A = new a.array.constructor(a.array.length * n); for (var s = 0; s < n; s++) A.set(a.array, s * a.array.length); out.setAttribute(k, new THREE.BufferAttribute(A, a.itemSize, a.normalized)); });
    out.setAttribute('aSh', new THREE.BufferAttribute(sh, 1)); out.setIndex(new THREE.BufferAttribute(I2, 1)); out.boundingSphere = g.boundingSphere; return out;
  }
  function geosOf(name) {
    if (geos[name]) return geos[name];
    var D = CL.assets.chars[name], r = geos[name] = { h: D.h, lod: D.h.lod.map(function (L) { var o = {}; for (var k in L) o[k] = geo(D, L[k]); if (o.f) o.f = shells(o.f, L === D.h.lod[0] ? 14 : 4); return o; }) };
    return r;
  }

  /* palette slots: 0 main cloth, 1 metal, 2 trim, 3 mail/dark metal, 4 leather, 5 black, 6 second cloth, 7 hose, 8 fur/hair, 9 fletching, 10 boots, 11 bone, 12 glow, 13 spare */
  var PAL = [0x41557a, 0xb9bec6, 0xb08a4a, 0x70757c, 0x4a3222, 0x08080a, 0x7a2a24, 0x4a443a, 0x4a3524, 0xc8bca0, 0x2c2018, 0xb8a88c, 0xff7a30, 0x808080];
  function palette(o) { return PAL.map(function (c, i) { return CL.ML.col(o && o[i] != null ? o[i] : c); }); }
  CL.palette = palette;

  CL.Human = function (name, o) {
    o = o || {};
    var G = geosOf(name), HD = G.h, J = HD.J, leg = J.legL[1], root = new THREE.Group(), rig = new THREE.Group(), bones = [], B = {};
    root.add(rig); rig.scale.setScalar(o.scale || 1);
    BN.forEach(function (n, i) { var b = new THREE.Bone(); b.name = n; b.position.fromArray(J[n]); if (PAR[i] >= 0) { b.position.sub(tv.fromArray(J[BN[PAR[i]]])); bones[PAR[i]].add(b); } else rig.add(b); bones.push(b); B[n] = b; });
    var inv = BN.map(function (n) { return new THREE.Matrix4().makeTranslation(-J[n][0], -J[n][1], -J[n][2]); });
    var skel = new THREE.Skeleton(bones, inv), pal = palette(o.pal), M = {
      g: CL.ML.char(pal, { mud: o.mud }), s: CL.ML.skin(tex(o.skin || (HD.undead ? 'om' : /^woman/.test(name) ? 'yf' : 'ym')), o.tint ? CL.ML.col(o.tint) : null, HD.undead),
      f: CL.ML.fur(pal[8], o.furDens), e: null, b: null, h: null
    };
    if (HD.undead) M.e = new THREE.MeshStandardMaterial({ color: 0x100818, emissive: CL.ML.col(o.eyes || 0x9a60ff), emissiveIntensity: 5, skinning: true });
    else { M.e = new THREE.MeshStandardMaterial({ map: tex(o.eye || 'eye'), roughness: .12, skinning: true, alphaTest: .2 }); }
    M.e.userData.surf = true; M.b = CL.ML.hair(tex('brow'), CL.ML.col(o.hair || 0x4a3526).multiplyScalar(1.5)); if (HD.hair) M.h = CL.ML.hair(tex('h_' + HD.hair), CL.ML.col(o.hair || 0xffffff));
    var lods = G.lod.map(function (L, li) {
      var g = new THREE.Group(); rig.add(g);
      for (var k in L) { if ((k === 'b' || k === 'e') && li) continue; if (k === 'h' && !M.h) continue; if (o.hide && o.hide.indexOf(k) >= 0) continue; var m = new THREE.SkinnedMesh(L[k], M[k]); m.bind(skel, new THREE.Matrix4()); m.castShadow = k === 'g' || k === 's' || k === 'h'; m.receiveShadow = true; g.add(m); m.userData.part = k; }
      return g;
    });
    lods[1].visible = false;
    var H = { name: name, root: root, rig: rig, B: B, bones: bones, mat: M, pal: pal, h: HD, leg: leg, lod: 0, scale: o.scale || 1, skel: skel, yawOff: 0, spineYaw: 0, spinePitch: 0, headYaw: 0, headPitch: 0, crouch: 0, ik: o.ik !== false, lean: 0, leanF: 0, phase: Math.random(), attach: {} };
    H.setLod = function (l) { if (l === H.lod) return; H.lod = l; lods[0].visible = l === 0; lods[1].visible = l === 1; rig.visible = l < 2; };
    H.setPal = function (p) { for (var k in p) pal[k].copy(CL.ML.col(p[k])); };
    H.glow = function (r, g, b) { M.g.userData.u.uGlow.value.setRGB(r, g, b); };
    /* hand and forearm mounts */
    function mount(bone, gr) { var g = new THREE.Group(), up = tv.fromArray(gr.up), fw = tv2.fromArray(gr.fwd), x = tv3.crossVectors(up, fw); g.matrix.makeBasis(x, up, fw); g.quaternion.setFromRotationMatrix(g.matrix); g.position.fromArray(gr.p).sub(tv4.fromArray(J[bone])); B[bone].add(g); return g; }
    H.gripR = mount('handR', HD.grip[0]); H.gripL = mount('handL', HD.grip[1]);
    (function () { var gr = HD.grip[1], up = new V3().fromArray(gr.up), d = new V3().fromArray(J.handL).sub(tv.fromArray(J.farmL)).normalize(), out = new V3().crossVectors(d, up); if (out.x < 0) out.negate(); up.crossVectors(out, d).normalize(); if (up.y < 0 && 0) up.negate(); var g = H.armL = new THREE.Group(), x = new V3().crossVectors(up, out); g.matrix.makeBasis(x, up, out); g.quaternion.setFromRotationMatrix(g.matrix); g.position.copy(d).multiplyScalar(.15).addScaledVector(out, .075); B.farmL.add(g); })();

    /* ------------------------------------------------ animation state */
    var cur = new Float32Array(PL), snap = new Float32Array(PL), p1 = new Float32Array(PL), p2 = new Float32Array(PL), fadeT = 1, fadeD = .2, act = null, idleT = Math.random() * 9, L = { f: 0, s: 0, sp: 0, dir: 0 };
    sample('idle-a', idleT, true, cur);
    var hit = { x: 0, z: 0, vx: 0, vz: 0 }, footL = 0, footR = 0, pelv = 0, out = new Float32Array(PL), lset = null, gaitK = 0;
    function snapNow(d) { snap.set(out); fadeT = 0; fadeD = d; }
    H.act = function (clip, a) { a = a || {}; snapNow(a.fade == null ? .12 : a.fade); act = { clip: clip, t: 0, map: a.map || null, upper: !!a.upper, loop: !!a.loop, hold: !!a.hold, rate: a.rate || 1, dur: a.map ? a.map[a.map.length - 1][0] : CL.assets.motion.clips[clip].d / (a.rate || 1), outF: a.out == null ? .22 : a.out, mask: a.mask }; act.key = a.key || clip; return act; };
    H.stop = function (f) { if (act) { snapNow(f == null ? act.outF : f); act = null; } };
    Object.defineProperty(H, 'action', { get: function () { return act; } });
    H.hitFrom = function (dx, dz, k) { hit.vx += dx * k; hit.vz += dz * k; };       // local direction the blow travels
    var SETS = { idle: 'idle-a', walk: 'walk', run: 'jog', sprint: 'sprint', back: 'walk-backwards' };
    H.loco = function (dt, f, s, set) {
      set = set || SETS; if (lset && set.idle !== lset.idle) snapNow(.3); lset = set;
      L.f += (f - L.f) * Math.min(1, dt * 12); L.s += (s - L.s) * Math.min(1, dt * 12); L.set = set; L.on = true;
    };
    var CLIPV = {}; function clipV(n) { return CLIPV[n] || (CLIPV[n] = Math.max(.3, CL.assets.motion.clips[n].v)); }
    function gait(dt, o2) {
      var set = L.set || SETS, sc = H.scale, f = L.f / sc, s = L.s / sc, sp = Math.hypot(f, s), k = ss((sp - .08) / .5);
      idleT += dt; sample(set.idle || 'idle-a', idleT, true, o2);
      var dir = 0, back = false; if (sp > .1) { dir = Math.atan2(s, f); if (Math.abs(dir) > 1.9) { back = true; dir = dir > 0 ? dir - PI : dir + PI; } }
      dir = Math.max(-1.25, Math.min(1.25, dir)); L.dir += (dir * k - L.dir) * Math.min(1, dt * 9); gaitK = k;
      if (k <= 0) return;
      var a, b, w = 0, rn = set.run || 'jog', sn = set.sprint || rn;
      if (back) { a = set.back || 'walk-backwards'; b = a; }
      else if (sp < 3.2) { a = set.walk || 'walk'; b = rn; w = ss((sp - 1.7) / 1.5); } else { a = rn; b = sn; w = ss((sp - 5.6) / 1.8); }
      var va = clipV(a) * leg, vb = clipV(b) * leg, ca = CL.assets.motion.clips[a].d, cb = CL.assets.motion.clips[b].d;
      var cyc = (sp / va / ca) * (1 - w) + (sp / vb / cb) * w; cyc = Math.min(cyc, a === rn && w === 0 ? 1.35 : 1.9); H.phase = (H.phase + dt * cyc) % 1; H.cyc = cyc;
      sample(a, H.phase * ca, true, p1); if (w > 0) blend(p1, sample(b, H.phase * cb, true, p2), w);
      blend(o2, p1, k);
    }
    function rotB(i, ax, ang) { if (Math.abs(ang) < 1e-4) return; tq.fromArray(out, i * 4); tq2.setFromAxisAngle(ax, ang); tq.premultiply(tq2).toArray(out, i * 4); }

    /* two-bone leg IK toward a target in rig space */
    var hp = new V3(), kp = new V3(), fp = new V3(), tg = new V3(), ax = new V3(), d1 = new V3(), d2 = new V3(), qh = new Q4(), qk = new Q4(), qf = new Q4(), qp = new Q4();
    function legIK(li, dy, tilt) {
      if (Math.abs(dy) < .004) return;
      var hB = bones[li], kB = bones[li + 1], fB = bones[li + 2], q0 = bones[0].quaternion;
      hp.copy(hB.position).applyQuaternion(q0).add(bones[0].position); qh.copy(q0).multiply(hB.quaternion); kp.copy(kB.position).applyQuaternion(qh).add(hp); qk.copy(qh).multiply(kB.quaternion); fp.copy(fB.position).applyQuaternion(qk).add(kp); qf.copy(qk).multiply(fB.quaternion);
      tg.copy(fp); tg.y += dy; var a = kB.position.length(), b = fB.position.length(), c = Math.min(tv.copy(tg).sub(hp).length(), (a + b) * .999), c0 = tv2.copy(fp).sub(hp).length();
      // bend the knee to the new length
      ax.crossVectors(d1.copy(kp).sub(hp), d2.copy(fp).sub(kp)); if (ax.lengthSq() < 1e-5) ax.set(1, 0, 0).applyQuaternion(qh); ax.normalize();
      var ang = function (len) { return Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - len * len) / (2 * a * b)))); };
      var dk = ang(c0) - ang(c); tq.setFromAxisAngle(ax, dk); qk.premultiply(tq);
      fp.copy(fB.position).applyQuaternion(qk).add(kp); tq.setFromUnitVectors(tv.copy(fp).sub(hp).normalize(), tv2.copy(tg).sub(hp).normalize()); qh.premultiply(tq); qk.premultiply(tq);
      hB.quaternion.copy(tq2.copy(q0).invert().multiply(qh)); kB.quaternion.copy(tq2.copy(qh).invert().multiply(qk)); fB.quaternion.copy(tq2.copy(qk).invert().multiply(qf));
    }
    H.update = function (dt, ground) {
      var full = !act || act.upper || act.mask;
      if (act) { act.t += dt * (act.freeze ? 0 : 1); if (!act.hold && !act.loop && act.t >= act.dur) H.stop(); }
      if (full || !act || L.on) gait(dt, cur);
      if (act) { sample(act.clip, act.map ? remap(act.map, act.t) : act.t * act.rate, act.loop, p2); if (act.upper) blend(cur, p2, 1, act.mask || UP); else cur.set(p2); }
      out.set(cur); if (fadeT < 1) { fadeT += dt / Math.max(.001, fadeD); if (fadeT < 1) blend(out, snap, 1 - ss(fadeT)); }
      // body language on top of the clip
      hit.vx += (-hit.x * 160 - hit.vx * 16) * dt; hit.vz += (-hit.z * 160 - hit.vz * 16) * dt; hit.x += hit.vx * dt; hit.z += hit.vz * dt;
      var lk = act && !act.upper ? 0 : 1, dir = L.dir * lk;
      rotB(0, YA, dir + H.yawOff); rotB(1, YA, -dir * .55 + H.spineYaw * .5); rotB(2, YA, -dir * .45 + H.spineYaw * .5);
      rotB(1, XA, H.spinePitch * .5 + hit.z * .5 + H.leanF * .4); rotB(2, XA, H.spinePitch * .5 + hit.z * .5); rotB(1, ZA, -hit.x * .5); rotB(2, ZA, -hit.x * .5); rotB(0, ZA, H.lean); rotB(0, XA, H.leanF * .6);
      rotB(4, YA, H.headYaw * .6); rotB(3, YA, H.headYaw * .4); rotB(4, XA, H.headPitch - .16); rotB(3, XA, -.08);
      for (var i = 0; i < NB; i++) bones[i].quaternion.fromArray(out, i * 4);
      var hy = J.hips; bones[0].position.set(hy[0] + out[NB * 4] * leg, hy[1] + out[NB * 4 + 1] * leg - H.crouch, hy[2] + out[NB * 4 + 2] * leg);
      if (H.crouch) { legIK(13, H.crouch); legIK(17, H.crouch); }
      if (H.ik && ground && H.lod === 0) {            // plant both feet on the slope
        var y = root.position.y, sc = H.scale, ry = root.rotation.y, cs = Math.cos(ry), sn = Math.sin(ry), T2 = [[13, 0], [17, 0]];
        T2.forEach(function (T) { var li = T[0], hB = bones[li]; tv.copy(bones[li + 2].position).applyQuaternion(bones[li + 1].quaternion).add(bones[li + 1].position).applyQuaternion(hB.quaternion).add(hB.position).applyQuaternion(bones[0].quaternion).add(bones[0].position).multiplyScalar(sc); var wx = root.position.x + tv.x * cs + tv.z * sn, wz = root.position.z - tv.x * sn + tv.z * cs; T[1] = Math.max(-.32, Math.min(.38, (ground(wx, wz, y) - y) / sc)); });
        footL += (T2[0][1] - footL) * Math.min(1, dt * 14); footR += (T2[1][1] - footR) * Math.min(1, dt * 14); var lo = Math.min(0, footL, footR); pelv += (lo - pelv) * Math.min(1, dt * 10);
        bones[0].position.y += pelv; legIK(13, footL - pelv); legIK(17, footR - pelv);
      }
      L.on = false;
    };
    H.pose = function (clip, t) { sample(clip, t, true, cur); out.set(cur); fadeT = 1; for (var i = 0; i < NB; i++) bones[i].quaternion.fromArray(out, i * 4); var hy = J.hips; bones[0].position.set(hy[0] + out[NB * 4] * leg, hy[1] + out[NB * 4 + 1] * leg, hy[2] + out[NB * 4 + 2] * leg); };
    H.dispose = function () { if (root.parent) root.parent.remove(root); for (var k in M) if (M[k]) M[k].dispose(); skel.dispose(); };
    return H;
  };
  CL.Human.sample = sample; CL.Human.BN = BN;
})();
