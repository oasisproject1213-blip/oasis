/* OASIS.Kit.Motion: ready-made animation for any skinned character or creature. Opt-in, three r128, classic script.
 *
 *   <script src="../../lib/motion/human-core.js"></script>      (load only the packs you use)
 *   <script src="../../os/kit/motion.js"></script>
 *
 *   var M = OASIS.Kit.Motion;
 *   M.list('human')                               every loaded clip name for that rig
 *   var clip = M.retarget('human', 'walk', root)  AnimationClip for YOUR skeleton. Call while it is in its bind pose.
 *   mixer.clipAction(clip).play();                then use THREE.AnimationMixer(root) as usual
 *   M.speed('human', 'walk', root)                metres per second at which the feet do not slide (0 if not a gait)
 *   M.clip('human', 'walk') / M.rig('human')      the clip on its own skeleton / that skeleton as Object3D
 *
 * retarget options: {map: {sourceBone: 'yourBone'}, rootMotion: false, frame: {up:[a,b], left:[a,b]}, bones: [...]}.
 *   Humanoid names from Unreal, Mixamo, MakeHuman and 3ds Max Biped (Rocketbox) are matched automatically.
 *   Creature rigs need a map unless your bone names already match. Proportions and rest pose may differ (A or T pose).
 *   Clips ending in "-rm" travel. By default they stay in place and clip.userData.root = {times, values} holds the
 *   travel for you to apply to the body. rootMotion:true bakes it into the hips instead.
 * Clip data: Mesh2Motion, CC0 (see lib/motion/LICENSE.txt). Code: OASIS. */
(function () {
  'use strict';
  var O = window.OASIS = window.OASIS || {}, K = O.Kit = O.Kit || {}, T = window.THREE;
  var rigs = {}, clipCache = {}, reCache = new WeakMap();
  var Q = T.Quaternion, V = T.Vector3;

  function sync() {                                   // packs may load before or after this file
    var L = window.OASIS_MOTION || [];
    while (L.length) {
      var p = L.shift(), R = rigs[p.kind];
      if (!R) R = rigs[p.kind] = { bones: p.bones, root: p.root, clips: {}, index: {} };
      p.bones.forEach(function (b, i) { R.index[b[0]] = i; });
      var s = atob(p.data), u = new Uint8Array(s.length), i;
      for (i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
      var a = new Int16Array(u.buffer);
      for (var n in p.clips) { R.clips[n] = p.clips[n]; R.clips[n].a = a; }
    }
  }
  function need(kind, name) {
    sync();
    var R = rigs[kind]; if (!R) throw new Error('Motion: rig "' + kind + '" is not loaded');
    if (name !== undefined && !R.clips[name]) throw new Error('Motion: clip "' + kind + '/' + name + '" is not loaded');
    return R;
  }
  function times(c) { var t = new Float32Array(c.n), i; for (i = 0; i < c.n; i++) t[i] = c.d * i / (c.n - 1); return t; }

  // model-space rest pose of a source rig: q[], p[]
  function restOf(R) {
    if (R.rest) return R.rest;
    var rq = new Q().fromArray(R.root ? R.root.r : [0, 0, 0, 1]), rp = new V().fromArray(R.root ? R.root.t : [0, 0, 0]);
    return (R.rest = solve(R, function (i, q, p) { q.fromArray(R.bones[i][3]); p.fromArray(R.bones[i][2]); }, rq, rp));
  }
  function solve(R, local, rq, rp) {
    var q = [], p = [], lq = new Q(), lp = new V();
    R.bones.forEach(function (b, i) {
      local(i, lq, lp);
      var pq = b[1] < 0 ? rq : q[b[1]], pp = b[1] < 0 ? rp : p[b[1]];
      q[i] = pq.clone().multiply(lq); p[i] = lp.clone().applyQuaternion(pq).add(pp);
    });
    return { q: q, p: p, rq: rq, rp: rp };
  }
  function frames(R, name) {                          // every frame in model space, cached
    var c = R.clips[name]; if (c.f) return c.f;
    var rest = restOf(R), rot = {}, pos = {}, out = [], f;
    c.r.forEach(function (e) { rot[e[0]] = e; }); c.p.forEach(function (e) { pos[e[0]] = e; });
    var step = function (i, q, p) {
      var e = rot[i], o;
      if (e) { o = e[2] + (e[1] === 1 ? 0 : f * 4); q.set(c.a[o], c.a[o + 1], c.a[o + 2], c.a[o + 3]).normalize(); } else q.fromArray(R.bones[i][3]);
      e = pos[i];
      if (e) { o = e[2] + f * 3; p.set(c.a[o], c.a[o + 1], c.a[o + 2]).multiplyScalar(e[3] / 32767); } else p.fromArray(R.bones[i][2]);
    };
    for (f = 0; f < c.n; f++) out.push(solve(R, step, rest.rq, rest.rp));
    return (c.f = out);
  }

  // ---- bone name matching -------------------------------------------------------------------------------------
  function simple(s) { return s.toLowerCase().replace(/^.*:/, '').replace(/^mixamorig\d*/, '').replace(/^bip\d*/, '').replace(/[^a-z0-9]/g, ''); }
  function names() {
    var A = {
      pelvis: ['pelvis', 'hips', 'root', 'spine05'], spine_01: ['spine01', 'spine', 'spine04'], spine_02: ['spine02', 'spine1', 'spine03'],
      spine_03: ['spine03', 'spine2', 'chest', 'upperchest'], neck_01: ['neck01', 'neck', 'neck1'], head: ['head']
    };
    // MakeHuman's default rig counts its spine from the top down, so it gets its own table (see pick)
    ['l', 'r'].forEach(function (s) {
      var L = s === 'l' ? 'left' : 'right';
      A['clavicle_' + s] = ['clavicle' + s, L + 'shoulder', s + 'clavicle'];
      A['upperarm_' + s] = ['upperarm' + s, L + 'arm', 'upperarm01' + s, s + 'upperarm', L + 'upperarm'];
      A['lowerarm_' + s] = ['lowerarm' + s, L + 'forearm', 'lowerarm01' + s, s + 'forearm', L + 'lowerarm'];
      A['hand_' + s] = ['hand' + s, L + 'hand', 'wrist' + s, s + 'hand'];
      A['thigh_' + s] = ['thigh' + s, L + 'upleg', 'upperleg01' + s, s + 'thigh', L + 'upperleg'];
      A['calf_' + s] = ['calf' + s, L + 'leg', 'lowerleg01' + s, s + 'calf', L + 'lowerleg'];
      A['foot_' + s] = ['foot' + s, L + 'foot', s + 'foot'];
      A['ball_' + s] = ['ball' + s, L + 'toebase', s + 'toe0', L + 'toes'];
      ['thumb', 'index', 'middle', 'ring', 'pinky'].forEach(function (f, k) {
        for (var j = 1; j <= 3; j++) A[f + '_0' + j + '_' + s] = [f + '0' + j + s, L + 'hand' + f + j, 'finger' + (k + 1) + j + s, s + 'finger' + k + (j === 1 ? '' : j - 1)];
      });
    });
    return A;
  }
  var NAMES = null;
  function autoMap(R, kind, by) {
    var m = {}, k, i;
    if (kind === 'human') {
      NAMES = NAMES || names();
      var mh = by.spine05 && by.upperarm01l;
      for (k in NAMES) for (i = 0; i < NAMES[k].length; i++) if (by[NAMES[k][i]]) { m[k] = by[NAMES[k][i]]; break; }
      if (mh) { m.pelvis = by.root || by.spine05; m.spine_01 = by.spine04; m.spine_02 = by.spine02; m.spine_03 = by.spine01; }
    }
    R.bones.forEach(function (b) { if (!m[b[0]] && by[simple(b[0])]) m[b[0]] = by[simple(b[0])]; });
    return m;
  }

  // ---- retarget ----------------------------------------------------------------------------------------------
  var LIMB = /^(upperarm|lowerarm|hand|thigh|calf|thumb|index|middle|ring|pinky)/;
  function basis(up, left) {
    var y = up.clone().normalize(), x = left.clone().addScaledVector(y, -left.dot(y)).normalize(), z = new V().crossVectors(x, y);
    return new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
  }
  function bind(kind, root, o) {
    var R = need(kind), store = reCache.get(root); if (!store) reCache.set(root, store = {});
    if (store[kind] && !o.map && !o.bones && !o.frame) return store[kind];
    var list = [], by = {};
    (function walk(n, parent) {                       // everything under root, in parent-first order, relative to root
      var e = parent;
      if (n !== root) {
        e = { n: n, parent: parent, lq: n.quaternion.clone(), lp: n.position.clone(), ls: n.scale.x };
        var pq = parent ? parent.q : new Q(), pp = parent ? parent.p : new V(), ps = parent ? parent.s : 1;
        e.q = pq.clone().multiply(e.lq); e.p = e.lp.clone().multiplyScalar(ps).applyQuaternion(pq).add(pp); e.s = ps * e.ls;
        list.push(e);
        if (n.isBone || o.bones) { var k = simple(n.name); if (!by[k]) by[k] = e; }
      }
      n.children.forEach(function (c) { if (!c.isMesh || c.children.length) walk(c, e); });
    })(root, null);
    var m = autoMap(R, kind, by);
    if (o.map) for (var k in o.map) { var hit = by[simple(o.map[k])]; if (hit) m[k] = hit; else throw new Error('Motion: no bone "' + o.map[k] + '"'); }
    var rest = restOf(R), I = R.index, count = Object.keys(m).length;
    if (count < 5) throw new Error('Motion: only ' + count + ' bones matched for "' + kind + '". Pass {map: {...}}.');
    var fr = o.frame || (kind === 'human' ? { up: ['pelvis', 'head'], left: ['upperarm_r', 'upperarm_l'] } : null), A = new Q();
    if (fr && m[fr.up[0]] && m[fr.up[1]] && m[fr.left[0]] && m[fr.left[1]]) {
      var d = function (P, a) { return P(a[1]).clone().sub(P(a[0])); }, src = function (n) { return rest.p[I[n]]; }, dst = function (n) { return m[n].p; };
      A = basis(d(dst, fr.up), d(dst, fr.left)).multiply(basis(d(src, fr.up), d(src, fr.left)).invert());
    }
    var kids = {}; R.bones.forEach(function (b, i) { if (b[1] >= 0 && m[b[0]] && !kids[b[1]]) kids[b[1]] = i; });
    // the hand should follow its middle finger, not whichever finger is listed first
    ['l', 'r'].forEach(function (s) { if (I['hand_' + s] !== undefined && m['middle_01_' + s]) kids[I['hand_' + s]] = I['middle_01_' + s]; });
    var pairs = new Map();
    for (var name in m) {
      var i = I[name], e = m[name], c = kids[i], fix = e.q.clone();
      if (c !== undefined && LIMB.test(name)) {
        var want = rest.p[c].clone().sub(rest.p[i]).applyQuaternion(A).normalize(), have = m[R.bones[c][0]].p.clone().sub(e.p).normalize();
        if (want.lengthSq() > .5 && have.lengthSq() > .5) fix.premultiply(new Q().setFromUnitVectors(have, want));
      }
      pairs.set(e, { i: i, fix: fix, inv: rest.q[i].clone().invert() });
    }
    var hip = m.pelvis ? 'pelvis' : (o.hips || R.bones.filter(function (b) { return m[b[0]]; })[0][0]), scale = 1, he = m[hip];
    if (m.thigh_l && m.foot_l) scale = m.thigh_l.p.distanceTo(m.foot_l.p) / rest.p[I.thigh_l].distanceTo(rest.p[I.foot_l]);
    else if (he) { var sh = Math.abs(rest.p[I[hip]].y); if (sh > .01) scale = Math.abs(he.p.y) / sh || 1; }
    if (o.scale) scale = o.scale;
    var B = { list: list, pairs: pairs, A: A, Ai: A.clone().invert(), hip: he, hi: I[hip], scale: scale, matched: count, map: m, clips: {} };
    // legs may be longer or straighter than the source: keep the soles where they were in the bind pose
    if (!o.map && !o.bones && !o.frame) store[kind] = B;
    return B;
  }

  function retarget(kind, name, root, o) {
    o = o || {};
    var R = need(kind, name), B = bind(kind, root, o), key = name + (o.rootMotion ? '+' : '');
    if (B.clips[key]) return B.clips[key];
    var F = frames(R, name), c = R.clips[name], n = F.length, rest = restOf(R), t = times(c), tr = new Map(), hips = new Float32Array(n * 3), travel = new Float32Array(n * 3);
    B.pairs.forEach(function (p, e) { tr.set(e, new Float32Array(n * 4)); });
    var rootI = R.index.root === undefined ? 0 : R.index.root, moves = c.p.some(function (e) { return e[0] === rootI && rootI !== B.hi; });
    var D = new Q(), v = new V(), w = new V(), lq = new Q(), wq = B.list.map(function () { return new Q(); }), at = new Map(); B.list.forEach(function (e, i) { at.set(e, i); });
    for (var f = 0; f < n; f++) {
      B.list.forEach(function (e, i) {
        var pq = e.parent ? wq[at.get(e.parent)] : null, p = B.pairs.get(e);
        if (!p) { wq[i].copy(e.lq); if (pq) wq[i].premultiply(pq); return; }
        D.copy(F[f].q[p.i]).multiply(p.inv).premultiply(B.A).multiply(B.Ai);
        wq[i].copy(D).multiply(p.fix);
        if (pq) lq.copy(pq).invert().multiply(wq[i]); else lq.copy(wq[i]);
        var a = tr.get(e), q = f * 4;
        if (f && a[q - 4] * lq.x + a[q - 3] * lq.y + a[q - 2] * lq.z + a[q - 1] * lq.w < 0) lq.set(-lq.x, -lq.y, -lq.z, -lq.w);
        lq.toArray(a, q);
        if (e === B.hip) {
          v.copy(F[f].p[B.hi]).sub(rest.p[B.hi]);
          w.set(0, 0, 0);
          if (moves) { w.copy(F[f].p[rootI]).sub(rest.p[rootI]); if (!o.rootMotion) v.sub(w); }
          w.applyQuaternion(B.A).multiplyScalar(B.scale).toArray(travel, f * 3);
          v.applyQuaternion(B.A).multiplyScalar(B.scale).add(e.p);
          if (e.parent) v.sub(e.parent.p).applyQuaternion(lq.copy(e.parent.q).invert()).multiplyScalar(1 / e.parent.s);
          v.toArray(hips, f * 3);
        }
      });
    }
    var tracks = [];
    tr.forEach(function (a, e) { tracks.push(new T.QuaternionKeyframeTrack(e.n.uuid + '.quaternion', t, a)); });
    if (B.hip) tracks.push(new T.VectorKeyframeTrack(B.hip.n.uuid + '.position', t, hips));
    var clip = new T.AnimationClip(name, c.d, tracks);
    clip.userData = { kind: kind, matched: B.matched, scale: B.scale, root: moves && !o.rootMotion ? { times: t, values: travel } : null };
    return (B.clips[key] = clip);
  }

  function speed(kind, name, root, o) {
    var R = need(kind, name), c = R.clips[name];
    if (c.v === undefined) {                          // the planted foot moves backwards at walking speed
      var F = frames(R, name), dt = c.d / (c.n - 1), got = [];
      var feet = R.bones.map(function (b, i) { return /(ball|foot|toe|hoof|paw)/i.test(b[0]) && !/leaf/i.test(b[0]) ? i : -1; }).filter(function (i) { return i >= 0; });
      feet.forEach(function (i) {
        var ys = F.map(function (f) { return f.p[i].y; }), lo = Math.min.apply(null, ys), top = lo + Math.max(.02, (Math.max.apply(null, ys) - lo) * .15);
        for (var f = 1; f < F.length; f++) if (ys[f] < top && ys[f - 1] < top) got.push(Math.hypot(F[f].p[i].x - F[f - 1].p[i].x, F[f].p[i].z - F[f - 1].p[i].z) / dt);
      });
      got.sort(function (a, b) { return a - b; }); c.v = got.length ? got[got.length >> 1] : 0;
    }
    return c.v * (root ? bind(kind, root, o || {}).scale : 1);
  }

  function rig(kind) {
    var R = need(kind), g = new T.Object3D(), out = [];
    if (R.root) { g.quaternion.fromArray(R.root.r); g.position.fromArray(R.root.t); }
    R.bones.forEach(function (b) { var n = new T.Bone(); n.name = b[0]; n.position.fromArray(b[2]); n.quaternion.fromArray(b[3]); (b[1] < 0 ? g : out[b[1]]).add(n); out.push(n); });
    var root = new T.Object3D(); root.add(g); root.userData.bones = out; return root;
  }
  function clip(kind, name) {
    var id = kind + '/' + name; if (clipCache[id]) return clipCache[id];
    var R = need(kind, name), c = R.clips[name], t = times(c), tr = [];
    c.r.forEach(function (e) { var m = e[1], a = new Float32Array(m * 4), i; for (i = 0; i < a.length; i++) a[i] = c.a[e[2] + i] / 32767; tr.push(new T.QuaternionKeyframeTrack(R.bones[e[0]][0] + '.quaternion', m === 1 ? [0] : t, a)); });
    c.p.forEach(function (e) { var a = new Float32Array(c.n * 3), i; for (i = 0; i < a.length; i++) a[i] = c.a[e[2] + i] * e[3] / 32767; tr.push(new T.VectorKeyframeTrack(R.bones[e[0]][0] + '.position', t, a)); });
    return (clipCache[id] = new T.AnimationClip(name, c.d, tr));
  }

  K.Motion = {
    list: function (kind) { sync(); return kind ? Object.keys(need(kind).clips) : Object.keys(rigs); },
    has: function (kind, name) { sync(); return !!(rigs[kind] && rigs[kind].clips[name]); },
    bones: function (kind) { return need(kind).bones.map(function (b) { return b[0]; }); },
    rig: rig, clip: clip, retarget: retarget, speed: speed,
    matched: function (kind, root, o) { var m = bind(kind, root, o || {}).map, r = {}; for (var k in m) r[k] = m[k].n.name; return r; }
  };
})();
