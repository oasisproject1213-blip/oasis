/* =====================================================================================
   PELAGIC FRONTIER · people: sculpted, skinned islanders, sailors and raiders (people-data.js), moving on the shared
   motion clips. A small pool of bodies always plays whoever is nearest, so a whole archipelago is populated for the
   price of a dozen people.
     PF.rig(kind)            {root, bones, BP, list}: the skeleton of one body, on Unreal-style bone names
     PF.skin(kind, part, lod, rig, material)   a SkinnedMesh on that skeleton
     PF.post({kind, at: [x, y, z], ry, clip, parent, path, say})   someone who belongs somewhere. parent: a ship's model
     PF.buildPeople(scene)   makes the pool and the townsfolk        PF.updatePeople(dt, camera, player)
     PF.talkTo(p)            the nearest person worth talking to, or null
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, PF = window.PF, D = PF.PEOPLE, PAR = { spine_01: 'pelvis', spine_02: 'spine_01', spine_03: 'spine_02', neck_01: 'spine_03', head: 'neck_01' }, PI = Math.PI;
  ['l', 'r'].forEach(function (s) { PAR['clavicle_' + s] = 'spine_03'; PAR['upperarm_' + s] = 'clavicle_' + s; PAR['lowerarm_' + s] = 'upperarm_' + s; PAR['hand_' + s] = 'lowerarm_' + s; PAR['middle_01_' + s] = 'hand_' + s; PAR['thigh_' + s] = 'pelvis'; PAR['calf_' + s] = 'thigh_' + s; PAR['foot_' + s] = 'calf_' + s; PAR['ball_' + s] = 'foot_' + s; });
  function bytes(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  var geos = {}, pics = {}, mats = {};
  function geo(kind, lod, part) {
    var id = kind + lod + part; if (geos[id]) return geos[id]; var o = D.who[kind].lod[lod][part], n = o.n, q = new Int16Array(bytes(o.p).buffer), P = new Float32Array(n * 3), g = new THREE.BufferGeometry(); for (var i = 0; i < P.length; i++) P[i] = q[i] / 1e4;
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(new Int8Array(bytes(o.q).buffer)).map(function (v) { return v / 127; }), 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(bytes(o.b), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(bytes(o.w), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bytes(o.u).buffer), 2, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(o.f).buffer), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6); o.p = o.q = o.b = o.w = o.u = o.f = null; return (geos[id] = g);
  }
  PF.picture = function (kind, what) { var id = kind + what; if (pics[id]) return pics[id]; var t = pics[id] = new THREE.Texture(), im = new Image(); t.format = what === 'hair' ? THREE.RGBAFormat : THREE.RGBFormat; t.flipY = false; t.anisotropy = 4; im.onload = function () { t.image = im; t.needsUpdate = true; }; im.src = D.who[kind][what]; D.who[kind][what] = null; return t; };
  PF.rig = function (kind) {
    var root = new THREE.Group(), BP = {}, bones = {}, list = []; D.bones.forEach(function (n, i) { BP[n] = D.who[kind].J[i]; var b = new THREE.Bone(); b.name = n; bones[n] = b; list.push(b); });
    D.bones.forEach(function (n) { var p = BP[n], q = PAR[n] ? BP[PAR[n]] : [0, 0, 0]; bones[n].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); (PAR[n] ? bones[PAR[n]] : root).add(bones[n]); }); root.updateMatrixWorld(true);
    return { root: root, bones: bones, BP: BP, list: list, skeleton: new THREE.Skeleton(list) };
  };
  PF.skin = function (kind, part, lod, rig, mat) { var m = new THREE.SkinnedMesh(geo(kind, lod, part), mat); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; rig.root.add(m); m.bind(rig.skeleton, new THREE.Matrix4()); return m; };

  /* ---------------------------------------------------------------- one person */
  var CLIPS = ['idle-a', 'idle-foldarms', 'idle-listening', 'idle-subtle', 'idle-talking', 'walk-relaxed', 'driving', 'interact', 'sitting-idle', 'walk-carry'], shared = {};
  function person(kind) {
    var R = PF.rig(kind), M = K.Motion, m = mats[kind] || (mats[kind] = { s: PF.mat({ map: PF.picture(kind, 'map'), roughness: 0.72, skinning: true, key: 'person' }), h: PF.mat({ map: PF.picture(kind, 'hair'), alphaTest: 0.42, roughness: 0.55, side: THREE.DoubleSide, skinning: true, key: 'hair' }) });
    var L = [0, 1].map(function (l) { return ['s', 'h'].map(function (p) { return PF.skin(kind, p, l, R, m[p]); }); }), mix = new THREE.AnimationMixer(R.root), acts = {}, cur = null, lib = shared[kind] || (shared[kind] = {});
    function play(n, rate) { if (cur === n) { if (acts[n]) acts[n].timeScale = rate || 1; return; } if (!acts[n]) { try { lib[n] = lib[n] || M.retarget('human', n, R.root); acts[n] = mix.clipAction(lib[n]); } catch (e) { console.warn('[pf] clip ' + n, e.message); return; } } var a = acts[n], b = acts[cur]; a.reset(); a.time = Math.random() * a.getClip().duration; a.timeScale = rate || 1; a.play(); if (b) a.crossFadeFrom(b, 0.35, false); cur = n; }
    CLIPS.forEach(function (n) { try { lib[n] = lib[n] || M.retarget('human', n, R.root); } catch (e) { console.warn('[pf] clip ' + n, e.message); } });   // while it still stands in its rest pose
    R.root.visible = false;
    return { kind: kind, root: R.root, bones: R.bones, post: null, play: play, lod: function (l) { L.forEach(function (q, i) { q.forEach(function (x) { x.visible = i === l; x.castShadow = i === 0; }); }); }, step: function (dt) { mix.update(dt); } };
  }

  /* ---------------------------------------------------------------- who is where */
  var posts = PF.posts = [], pool = [], tick = 0, v = new THREE.Vector3(), eye = new THREE.Vector3();
  PF.post = function (o) { o.pos = new THREE.Vector3().fromArray(o.at); o.w = new THREE.Vector3(); o.yaw = o.ry || 0; o.home = o.yaw; o.seg = 0; o.wait = Math.random() * 4; o.clip = o.clip || 'idle-a'; posts.push(o); return o; };
  function world(o) { if (o.parent) { o.w.copy(o.pos).applyMatrix4(o.parent.matrixWorld); } else o.w.copy(o.pos); return o.w; }
  PF.buildPeople = function (scene) {
    var S = PF.SITES, r = K.rng(4477), H = PF.havenHouses || [], Dk = PF.HAVEN_DOCK, x0 = Dk.x - 8, z0 = Dk.z - 14, y0 = 2.45, all = ['sailor', 'fisher', 'docker', 'elder', 'mara', 'isla'];
    function P(k, x, z, ry, clip, say, o) { return PF.post(Object.assign({ kind: k, at: [x, PF.groundAt(x, z, 6), z], ry: ry, clip: clip, say: say }, o || {})); }
    // the dock
    P('docker', x0 - 2.6, z0 - 4.2, 0.4, 'idle-foldarms', ['Hull plates are in. Bring salvage and we will bolt them on.', 'She creaks at eighty metres. That is her talking, not breaking.', 'Load the heavy crates low and she will thank you.']);
    P('fisher', x0 + 3.9, z0 - 2.6, 1.7, 'idle-subtle', ['Wind has been steady from the same quarter all week. Good sailing.', 'Mossback came up right beside my boat this morning. Big as the chapel, gentle as a cat.', 'If the gulls go quiet, turn for home.']);
    P('mara', x0 - 1.2, z0 + 4.6, 2.6, 'idle-talking', ['Keep an eye on your air down there. Seventy seconds goes quicker than you think.', 'The kelp cathedral, late in the afternoon. Go once and you will never stop going.', 'I dived the Maiden when I was twelve. Do not tell my mother.'], {});
    P('sailor', x0 - 2.2, z0 + 5.7, -0.6, 'idle-listening', ['The Kestrel points higher than she looks. Ease the sheets when she heels.', 'Black sails to the south-west? Those are the Drowned Crows. Keep your guns dry.', 'Salted fish out, lamp oil home. That is a week of good trading.']);
    // the boardwalk and the houses
    H.forEach(function (h, i) { var a = Math.atan2(h.x - S.haven.x, h.z - S.haven.z), k = all[(i * 5 + 3) % 6]; if (i % 2 === 0) P(k, h.x + Math.sin(a) * 3.1 + Math.cos(a) * 0.9, h.z + Math.cos(a) * 3.1 - Math.sin(a) * 0.9, a + (r() - 0.5), ['idle-subtle', 'idle-foldarms', 'idle-a'][i % 3], ['Morning. Tide is on the turn.', 'You can hear the whales from this porch at night.', 'Storm lamps are full. Let it come.', 'We built these on stilts because the sea likes to visit.'], {}); });
    for (var i = 0; i < H.length - 1; i++) { var a = H[i], b = H[i + 1]; if (Math.hypot(a.x - b.x, a.z - b.z) < 30) { var dx = (b.x - a.x), dz = b.z - a.z, L = Math.hypot(dx, dz), k0 = 4.4 / L; PF.post({ kind: all[(i * 2 + 1) % 6], at: [a.x + dx * k0, 2.65, a.z + dz * k0], path: [[a.x + dx * k0, a.z + dz * k0], [b.x - dx * k0, b.z - dz * k0]], clip: 'idle-a', say: ['Mind the third plank. It has opinions.', 'Off to the market before the good mangoes go.', 'Lovely evening for a dive, if you like that sort of thing.'] }); } }
    PF.post({ kind: 'isla', at: [Dk.x - 14, 2.4, Dk.z - 22.5], path: [[Dk.x - 14, Dk.z - 22.4], [Dk.x - 62, Dk.z - 21.6]], clip: 'idle-subtle', say: ['Five beacons, five islands. Light them and the whole frontier can find its way home.', 'I count the boats out and I count them back in.'] });
    // the market on the sand
    var mx = PF.MARKET.x, mz = PF.MARKET.z; [['isla', 0, 0], ['elder', 1, 0], ['fisher', 2, 0], ['mara', 3, 0], ['sailor', 0.4, 1], ['docker', 2.3, 1]].forEach(function (q) { var x = mx - 8 + q[1] * 5.2, z = mz + 6 + (q[2] ? 2.3 : -1.35), up = q[2] ? {} : { at: [x, PF.height(x, mz + 6) + 0.06, z] }; P(q[0], x, z, q[2] ? PI + 0.3 : 0.1, q[2] ? 'idle-listening' : 'idle-talking', ['Fresh limes, fresh line, fresh gossip.', 'Reef spice from Palmcrest. A pinch, not a handful.', 'Everything on this table was swimming this morning. Not the limes.'], up); });
    (PF.jetties || []).forEach(function (j) { var crow = /Crow/.test(j.name), c = Math.cos(j.yaw), s = Math.sin(j.yaw), at = function (a, b) { return [j.x + c * a + s * b, 2.05, j.z - s * a + c * b]; }; (crow ? ['raider', 'raider', 'raider'] : j.name === 'Gannet Rock' ? ['elder', 'sailor'] : ['mara', 'docker', 'isla']).forEach(function (k, i) { PF.post({ kind: k, at: at([1.4, -0.9, 0.2][i], [-1.2, 1.9, 0.4][i]), ry: j.yaw + [0.5, 2.6, -1.8][i], clip: ['idle-foldarms', 'idle-talking', 'idle-listening'][i], say: crow ? ['You have a lot of nerve tying up here.', 'Captain says leave the diver be. Today.'] : ['Good holding ground off this jetty, if you need to anchor.', 'We trade fair here. Ask anyone. Ask twice.'] }); }); });
    var n = K.stage.tier === 'low' ? 1 : 2, order = ['sailor', 'docker', 'mara', 'isla', 'fisher', 'elder', 'raider']; for (i = 0; i < n; i++) order.forEach(function (k) { var p = person(k); pool.push(p); scene.add(p.root); });
  };
  PF.updatePeople = function (dt, cam, player) {
    eye.copy(cam.position); tick -= dt;
    if (tick <= 0) {
      tick = 0.35; posts.forEach(function (o) { var on = !o.when || o.when(); o.d = on ? world(o).distanceTo(eye) : 1e9; }); posts.sort(function (a, b) { return a.d - b.d; });
      var left = pool.slice(); posts.forEach(function (o) { o.keep = false; }); pool.forEach(function (p) { if (p.post && p.post.d > 110) { p.post.who = null; p.post = null; } });
      for (var i = 0, used = 0; i < posts.length && used < pool.length; i++) { var o = posts[i]; if (o.d > 100) break; if (o.who) { o.keep = true; used++; continue; }
        var c = null; pool.forEach(function (p) { if (!c && p.kind === o.kind && !p.post) c = p; }); if (!c) pool.forEach(function (p) { if (p.kind === o.kind && p.post && p.post.d > o.d + 14 && p.post.d > 30 && (!c || p.post.d > c.post.d)) c = p; });
        if (c) { if (c.post) c.post.who = null; c.post = o; o.who = c; c.acc = 1; c.play(o.clip); used++; } }
    }
    pool.forEach(function (p) {
      var o = p.post; if (!o || o.when && !o.when()) { p.root.visible = false; return; } var d = o.d = world(o).distanceTo(eye); p.root.visible = d < 110 && !(cam.position.y < -3); if (!p.root.visible) return;
      if (o.path) {
        if (o.wait > 0) { o.wait -= dt; p.play(o.clip); } else { var t = o.path[o.seg ? 0 : 1], dx = t[0] - o.pos.x, dz = t[1] - o.pos.z, L = Math.hypot(dx, dz); if (L < 0.25) { o.seg = o.seg ? 0 : 1; o.wait = 3 + Math.random() * 7; } else { var block = player && Math.hypot(player.x - o.pos.x - dx / L * 0.8, player.z - o.pos.z - dz / L * 0.8) < 0.8 && Math.abs(player.y - o.pos.y) < 2; if (!block) { o.pos.x += dx / L * 1.15 * dt; o.pos.z += dz / L * 1.15 * dt; p.play('walk-relaxed', 1.0); } else p.play(o.clip); o.home = Math.atan2(dx, dz); } o.pos.y = PF.groundAt(o.pos.x, o.pos.z, 6); }
      }
      // people turn to whoever comes close
      var want = o.home, near = player && !o.parent ? Math.hypot(player.x - o.w.x, player.z - o.w.z) : 99; if (near < 2.6 && Math.abs(player.y - o.w.y) < 2 && !(o.path && o.wait <= 0)) want = Math.atan2(player.x - o.w.x, player.z - o.w.z);
      o.yaw = K.dampAngle(o.yaw, want, 5, dt); p.root.position.copy(o.w); p.root.rotation.set(0, o.yaw, 0); if (o.parent) { o.parent.getWorldQuaternion(p.root.quaternion); p.root.rotateY(o.yaw); }
      p.lod(d < 16 ? 0 : 1); p.acc = (p.acc || 0) + dt; if (d < 30 || p.acc > 0.066) { p.step(p.acc); p.acc = 0; }
    });
  };
  PF.talkTo = function (q) { var b = null, bd = 2.6; pool.forEach(function (p) { var o = p.post; if (!o || !o.say || !p.root.visible || Math.abs(o.w.y - q.y) > 2) return; var d = Math.hypot(o.w.x - q.x, o.w.z - q.z); if (d < bd) { bd = d; b = o; } }); return b; };
  PF.lineOf = function (o) { o.n = o.n == null ? Math.floor(Math.random() * o.say.length) : (o.n + 1) % o.say.length; return o.say[o.n]; };
})();
