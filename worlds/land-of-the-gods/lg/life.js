/* =====================================================================================
   THE LAND OF THE GODS · life. Townsfolk, priests and guards (K.Crowd), elephants that
   walk the royal road, peacocks that fan their tails, cattle, flocks of birds, fireflies,
   drifting marigold petals, temple fires and every oil lamp that lights up at dusk.
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, K = OASIS.Kit, PI = Math.PI, S = LG.S;
  var V3 = THREE.Vector3;

  /* ---------------------------------------------------------------- townsfolk */
  LG.Folk = function (scene) {
    var crowd = K.Crowd(scene, 160, { shadows: true, drawDistance: 150 });
    var r = K.rng(808), people = [];
    var SARI = ['#c8102e', '#ff8a1a', '#1a6ac8', '#0c8a5a', '#e8c020', '#a01a8a', '#ff4a8a', '#f0e6cc'];
    var SKIN = ['#8a5a3a', '#a06a42', '#b07a52', '#c08a62', '#7a4a2e'];
    // walking routes in the capital (loops between the market, temple, ghats and gates)
    var nodes = [[-10, 290], [30, 300], [70, 310], [100, 300], [60, 260], [10, 240], [-40, 250], [-60, 290], [-30, 330], [10, 340], [-90, 270], [-20, 200], [40, 360]];
    for (var i = 0; i < 120; i++) {
      var f = r() < 0.5, n = Math.floor(r() * nodes.length);
      var p = crowd.add({ skin: LG.pick(r, SKIN), top: f ? LG.pick(r, SARI) : LG.pick(r, ['#f0e6cc', '#e8d8b0', '#c8801a', '#ffffff', '#8a2a1a']), bottom: f ? LG.pick(r, SARI) : '#f2ecdc', hair: '#120c08', coat: f, coatColor: undefined, hat: !f && r() < 0.6, hatColor: LG.pick(r, ['#ff9a1a', '#ffffff', '#c8102e', '#e8c020']), height: f ? 0.93 + r() * 0.06 : 0.98 + r() * 0.08, prop: r() < 0.08 });
      if (!p) break;
      if (f) { var c = new THREE.Color(LG.pick(r, SARI)); crowd.parts.coat.setColorAt(p.idx, c); }
      var nd = nodes[n]; p.pos.set(nd[0] + (r() - 0.5) * 10, 0, nd[1] + (r() - 0.5) * 10);
      people.push({ p: p, target: (n + 1) % nodes.length, wait: r() * 5, speed: 1.1 + r() * 0.6, mode: r() < 0.25 ? 'stand' : 'walk' });
    }
    if (crowd.parts.coat.instanceColor) crowd.parts.coat.instanceColor.needsUpdate = true;
    // priests at the temple, guards at the palace gate
    function fixed(x, z, yaw, look, pose) { var p = crowd.add(look); if (!p) return; p.pos.set(x, LG.ground(x, z), z); p.yaw = yaw; p.pose = pose || 'idle'; people.push({ p: p, fixed: true }); return p; }
    var alt = LG.spots['rudra.door'], gate = LG.spots['palace.gate'], sculpt = LG.People && LG.People.ready;
    // the palace guards and the temple priests stand as full sculpted people (spears, armour, saffron)
    var stand = [];
    function figure(x, z, yaw, o, pose, weapon) {
      var per = LG.buildPerson(o); per.root.position.set(x, LG.ground(x, z), z); per.root.rotation.y = yaw; scene.add(per.root);
      if (weapon) { var wm = LG.weaponMesh(weapon); wm.rotation.x = PI / 2; per.hand.add(wm); }
      if (LG.People.compact) LG.People.compact(per);
      stand.push({ per: per, pose: pose, t: Math.random() * 9 }); return per;
    }
    if (alt) for (i = 0; i < 4; i++) {
      if (sculpt) figure(alt.x + (i - 1.5) * 2, alt.z + 2, alt.rot + PI, { gender: 'm', hero: false, crown: 'none', palette: { skin: 0xa06a42, silk: 0xff8a1a, silk2: 0xff7a10 }, cloth: 'long' }, i % 2 ? 'talk' : 'pray');
      else fixed(alt.x + (i - 1.5) * 2, alt.z + 2, alt.rot + PI, { skin: '#a06a42', top: '#ff8a1a', bottom: '#ff8a1a', hair: '#120c08', coat: true }, i % 2 ? 'talk' : 'idle');
    }
    if (gate) [-1, 1].forEach(function (k) {
      if (sculpt) figure(gate.x + k * 6, gate.z - 4, 0, { gender: 'm', hero: false, armour: true, crown: 'turban', palette: { skin: 0x9a6440, silk: 0xf0e6cc, silk2: 0xc8801a, armour: 0xb8945a, gold: 0xd8a040 } }, 'idle', 'bhala');
      else fixed(gate.x + k * 6, gate.z - 4, 0, { skin: '#a06a42', top: '#c8801a', bottom: '#f0e6cc', hat: true, hatColor: '#ff9a1a', prop: true, propColor: '#d8dce4' }, 'idle');
    });
    // the citizens nearest the camera are drawn as full sculpted people; the crowd draws everyone further away
    var near = [], NEAR_D = 20;
    if (sculpt) [['m', 0], ['m', 1], ['m', 2], ['f', 0], ['f', 1], ['f', 2]].forEach(function (d) {
      var per = LG.buildPerson({ gender: d[0], hero: false, crown: d[0] === 'f' ? 'none' : (d[1] % 2 ? 'turban' : 'none') });
      if (LG.People.compact) LG.People.compact(per);
      per.root.visible = false; scene.add(per.root); near.push({ per: per, f: d[0] === 'f', who: null });
    });
    var _c = new THREE.Color(), nearT = 0;
    function dressAs(n, p) {
      // take on the look of the crowd person it stands in for
      var a = p.a, sc = n.per.sculpted; if (!sc) return;
      sc.skin.color.set(a.skin).convertSRGBToLinear();
      var cl = sc.parts[2]; if (cl) cl.material.color.set(n.f ? (crowd.parts.coat.instanceColor ? '#' + _c.fromArray(crowd.parts.coat.instanceColor.array, p.idx * 3).getHexString() : a.bottom) : a.bottom).convertSRGBToLinear();
      if (n.per.M.silk2) n.per.M.silk2.color.set(a.top);
    }
    var api = { crowd: crowd, people: people, scatter: 0, stand: stand, near: near };
    function updateNear(dt, cam) {
      if (!near.length) return;
      nearT -= dt;
      if (nearT <= 0) {
        nearT = 0.3;
        // rank the moving and standing citizens by distance to the camera
        var cand = [];
        people.forEach(function (o) { var p = o.p, d = Math.hypot(p.pos.x - cam.x, p.pos.z - cam.z); if (d < NEAR_D) cand.push([d, o]); });
        cand.sort(function (a, b) { return a[0] - b[0]; });
        var want = new Set(); var fN = 0, mN = 0;
        cand.forEach(function (c) { var f = !!c[1].p.a.coat; if (f && fN < 3) { want.add(c[1]); fN++; } else if (!f && mN < 3) { want.add(c[1]); mN++; } });
        near.forEach(function (n) { if (n.who && !want.has(n.who)) { n.who.p.visible = true; n.who = null; n.per.root.visible = false; } });
        want.forEach(function (o) {
          if (near.some(function (n) { return n.who === o; })) return;
          var f = !!o.p.a.coat, n = near.filter(function (q) { return !q.who && q.f === f; })[0]; if (!n) return;
          n.who = o; o.p.visible = false; n.per.root.visible = true; dressAs(n, o.p);
        });
      }
      near.forEach(function (n) {
        if (!n.who) return; var p = n.who.p;
        n.per.root.position.copy(p.pos); n.per.root.rotation.y = p.yaw;
        var pose = p.pose === 'walk' ? 'walk' : p.pose === 'talk' || p.pose === 'wave' ? 'talk' : 'idle';
        n.per.pose(pose, dt, { speed: p.speed || 0, amp: 0.8 });
      });
    }
    api.update = function (dt, cam, player, danger) {
      people.forEach(function (o) {
        var p = o.p;
        if (o.fixed) return;
        // people flee from battle
        if (danger) { var dx = p.pos.x - danger.x, dz = p.pos.z - danger.z, d = Math.hypot(dx, dz); if (d < 40) { p.yaw = Math.atan2(dx, dz); p.speed = 4.5; p.pose = 'walk'; p.pos.x += Math.sin(p.yaw) * 4.5 * dt; p.pos.z += Math.cos(p.yaw) * 4.5 * dt; p.pos.y = LG.ground(p.pos.x, p.pos.z); return; } }
        // greet the ruler when close
        var pd = player ? Math.hypot(p.pos.x - player.pos.x, p.pos.z - player.pos.z) : 99;
        if (pd < 4.5) { p.speed = 0; p.pose = pd < 3 ? 'wave' : 'idle'; p.lookYaw = LG.clamp(LG.wrap(Math.atan2(player.pos.x - p.pos.x, player.pos.z - p.pos.z) - p.yaw), -1, 1); return; }
        p.lookYaw *= 0.95;
        if (o.mode === 'stand') { p.speed = 0; p.pose = Math.sin(p.phase * 0.2 + p.idx) > 0.3 ? 'talk' : 'idle'; return; }
        if (o.wait > 0) { o.wait -= dt; p.speed = 0; p.pose = 'idle'; return; }
        var t = nodes[o.target], tx = t[0] + Math.sin(p.idx) * 4, tz = t[1] + Math.cos(p.idx) * 4, ddx = tx - p.pos.x, ddz = tz - p.pos.z, dd = Math.hypot(ddx, ddz);
        if (dd < 1.5) { o.target = (o.target + 1 + (p.idx % 3)) % nodes.length; o.wait = Math.random() * 6; return; }
        p.yaw = K.dampAngle(p.yaw, Math.atan2(ddx, ddz), 4, dt); p.speed = o.speed; p.pose = 'walk';
        p.pos.x += Math.sin(p.yaw) * o.speed * dt; p.pos.z += Math.cos(p.yaw) * o.speed * dt;
        var c = LG.collide(p.pos.x, p.pos.z, 0.35); p.pos.x = c[0]; p.pos.z = c[1];
        p.pos.y = LG.ground(p.pos.x, p.pos.z);
      });
      updateNear(dt, cam);
      stand.forEach(function (s) { s.t += dt; s.per.pose(s.pose, dt, {}); });
      crowd.update(dt, cam);
    };
    return api;
  };

  /* ---------------------------------------------------------------- elephants (animated, royal caparison) */
  LG.Elephant = function (scene, x, z, royal) {
    var skin = LG.m(0x6a625c, { r: 0.85, s: S.ROCK, sc: 3, b: 0.03, fade: 30 }), cloth = LG.m(royal ? 0xa0142a : 0x2a5a8a, { r: 0.6, s: S.SILK, sc: 2, side: THREE.DoubleSide }), gold = LG.m(0xffc45a, { r: 0.25, m: 1, s: S.GOLD, sc: 4 }), ivory = LG.m(0xf6eedc, { r: 0.3 });
    var root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.position.y = 2.6;
    function m(g, mat, px, py, pz, parent) { var o = new THREE.Mesh(g, mat); o.position.set(px, py, pz); o.castShadow = true; (parent || body).add(o); return o; }
    var torso = new THREE.SphereGeometry(1, 24, 16); torso.scale(1.25, 1.15, 1.8); m(torso, skin, 0, 0.2, 0);
    var headG = new THREE.Group(); headG.position.set(0, 0.7, 1.75); body.add(headG);
    m(new THREE.SphereGeometry(0.95, 20, 14), skin, 0, 0, 0, headG);
    var trunk = [], prev = headG;
    for (var i = 0; i < 8; i++) { var s = new THREE.Group(); s.position.set(0, i === 0 ? -0.4 : -0.32, i === 0 ? 0.65 : 0.02); prev.add(s); m(new THREE.CylinderGeometry(0.28 - i * 0.025, 0.3 - i * 0.025, 0.36, 10), skin, 0, -0.16, 0, s); trunk.push(s); prev = s; }
    var ears = [-1, 1].map(function (k) { var e = new THREE.Group(); e.position.set(k * 0.75, 0.15, -0.1); headG.add(e); var eg = new THREE.SphereGeometry(0.9, 16, 10); eg.scale(0.12, 1, 0.85); m(eg, skin, k * 0.1, -0.15, -0.35, e); return e; });
    [-1, 1].forEach(function (k) { var t = new THREE.Mesh(LG.tube([[0, 0, 0], [k * 0.08, -0.4, 0.4], [k * 0.12, -0.3, 0.95]], function (u) { return 0.09 * (1 - u * 0.7); }, 10, 6), ivory); t.position.set(k * 0.35, -0.4, 0.55); headG.add(t); });
    [-1, 1].forEach(function (k) { m(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshStandardMaterial({ color: 0x100804 }), k * 0.55, 0.15, 0.75, headG); });
    var legs = [];
    [[-0.7, 1.1], [0.7, 1.1], [-0.7, -1.1], [0.7, -1.1]].forEach(function (L) { var g = new THREE.Group(); g.position.set(L[0], -0.3, L[1]); body.add(g); m(new THREE.CylinderGeometry(0.36, 0.4, 2.4, 12), skin, 0, -1.1, 0, g); m(new THREE.CylinderGeometry(0.44, 0.44, 0.15, 12), LG.m(0xd8ccb0, { r: 0.6 }), 0, -2.3, 0, g); legs.push(g); });
    var tail = new THREE.Group(); tail.position.set(0, 0.6, -1.85); body.add(tail); m(new THREE.CylinderGeometry(0.04, 0.07, 1.2, 6), skin, 0, -0.6, 0, tail);
    // caparison: a blanket with gold borders, a forehead plate, a howdah on the royal one
    var blanket = new THREE.CylinderGeometry(1.32, 1.4, 2.2, 24, 1, true, -PI * 0.5, PI); blanket.rotateZ(PI / 2); blanket.rotateY(PI / 2); m(blanket, cloth, 0, 0.45, -0.1).scale.set(1, 1.0, 1);
    m(new THREE.TorusGeometry(1.36, 0.04, 6, 30, PI), gold, 0, 0.45, 1.0).rotation.set(0, 0, 0);
    var plate = new THREE.SphereGeometry(0.8, 16, 10, 0, PI * 2, 0, PI / 3); plate.rotateX(PI / 2); m(plate, gold, 0, 0.1, 0.4, headG).scale.set(0.8, 1.1, 0.4);
    if (royal) {
      m(new THREE.BoxGeometry(1.6, 0.25, 1.8), gold, 0, 1.45, -0.1);
      for (i = 0; i < 4; i++) m(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 6), gold, (i % 2 ? 0.7 : -0.7), 2.2, (i < 2 ? 0.8 : -0.9));
      var dome = LG.dome(1.0, 1.0, 16); m(dome, gold, 0, 2.9, -0.05);
    }
    root.position.set(x, LG.ground(x, z), z); scene.add(root);
    var el = { root: root, pos: root.position, yaw: 0, t: Math.random() * 10, path: null, pi: 0, speed: 1.3 };
    el.update = function (dt, time) {
      el.t += dt;
      var moving = false;
      if (el.path) {
        var tg = el.path[el.pi], dx = tg[0] - el.pos.x, dz = tg[1] - el.pos.z, d = Math.hypot(dx, dz);
        if (d < 3) el.pi = (el.pi + 1) % el.path.length;
        else { el.yaw = K.dampAngle(el.yaw, Math.atan2(dx, dz), 1.2, dt); el.pos.x += Math.sin(el.yaw) * el.speed * dt; el.pos.z += Math.cos(el.yaw) * el.speed * dt; moving = true; }
      }
      el.pos.y = LG.ground(el.pos.x, el.pos.z); root.rotation.y = el.yaw;
      var ph = el.t * 2.4;
      legs.forEach(function (L, k) { L.rotation.x = moving ? Math.sin(ph + (k === 0 || k === 3 ? 0 : PI)) * 0.28 : 0; });
      body.position.y = 2.6 + (moving ? Math.abs(Math.sin(ph)) * 0.08 : Math.sin(el.t) * 0.02);
      body.rotation.z = moving ? Math.sin(ph) * 0.03 : 0;
      trunk.forEach(function (s2, k) { s2.rotation.x = 0.12 + Math.sin(el.t * 1.3 - k * 0.4) * 0.12 + (k > 5 ? 0.25 : 0); s2.rotation.z = Math.sin(el.t * 0.9 - k * 0.3) * 0.08; });
      ears.forEach(function (e, k) { e.rotation.y = (k ? -1 : 1) * (0.2 + Math.sin(el.t * 2.1 + k) * 0.25); });
      tail.rotation.z = Math.sin(el.t * 3) * 0.3; headG.rotation.y = Math.sin(el.t * 0.4) * 0.15;
    };
    return el;
  };

  /* ---------------------------------------------------------------- peacocks (instanced, fan display) */
  LG.Peacocks = function (scene, spots) {
    var birds = [], blue = LG.m(0x1a4ac8, { r: 0.25, m: 0.5, e: 0x02104a, ei: 0.4 }), green = LG.m(0x1a8a5a, { r: 0.3, m: 0.6 });
    var eye = LG.tex(128, 512, function (g, w, h) {
      var gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1a6a3a'); gr.addColorStop(1, '#2a8a4a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (var y = 0; y < 6; y++) { var cy = h - 40 - y * 80, rr = 22 - y * 2; g.fillStyle = '#c8a020'; g.beginPath(); g.ellipse(w / 2, cy, rr * 1.2, rr * 1.4, 0, 0, PI * 2); g.fill(); g.fillStyle = '#1a8a8a'; g.beginPath(); g.ellipse(w / 2, cy, rr * 0.85, rr, 0, 0, PI * 2); g.fill(); g.fillStyle = '#0a1a6a'; g.beginPath(); g.ellipse(w / 2, cy, rr * 0.5, rr * 0.62, 0, 0, PI * 2); g.fill(); }
    });
    var featherM = new THREE.MeshStandardMaterial({ map: eye, roughness: 0.3, metalness: 0.4, side: THREE.DoubleSide });
    spots.forEach(function (sp, n) {
      var root = new THREE.Group(), fan = new THREE.Group();
      var b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), blue); b.scale.set(0.8, 0.9, 1.3); b.position.y = 0.55; root.add(b);
      var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.4, 8), blue); neck.position.set(0, 0.8, 0.18); neck.rotation.x = 0.3; root.add(neck);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), blue); head.position.set(0, 1.0, 0.24); root.add(head);
      for (var c = 0; c < 5; c++) { var cr = new THREE.Mesh(new THREE.SphereGeometry(0.015, 5, 4), blue); cr.position.set((c - 2) * 0.015, 1.1 + Math.abs(c - 2) * -0.01, 0.22); root.add(cr); }
      [-1, 1].forEach(function (k) { var l = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.45, 5), LG.m(0x8a7a6a)); l.position.set(k * 0.07, 0.22, 0); root.add(l); });
      for (var i = 0; i < 26; i++) { var a = -PI * 0.45 + i / 25 * PI * 0.9; var fg = new THREE.PlaneGeometry(0.14, 1.4); fg.translate(0, 0.7, 0); var fm = new THREE.Mesh(fg, featherM); fm.rotation.z = a; fan.add(fm); }
      fan.position.set(0, 0.55, -0.2); root.add(fan);
      root.position.set(sp[0], LG.ground(sp[0], sp[1]), sp[1]); root.rotation.y = Math.random() * 6.28; scene.add(root);
      birds.push({ root: root, fan: fan, t: Math.random() * 30, head: head });
    });
    return {
      update: function (dt, cam) {
        birds.forEach(function (p) {
          p.t += dt; var cyc = (p.t % 24) / 24, open = cyc < 0.45 ? LG.smooth(0.05, 0.12, cyc) * LG.smooth(0.45, 0.38, cyc) : 0;
          p.fan.rotation.x = -0.15 - (1 - open) * 1.25; p.fan.scale.set(0.25 + open * 0.75, 0.5 + open * 0.5, 1);
          p.fan.children.forEach(function (f, i) { f.rotation.z = (-PI * 0.45 + i / 25 * PI * 0.9) * (0.2 + open * 0.8) + Math.sin(p.t * 18 + i) * 0.015 * open; });
          p.root.rotation.y += Math.sin(p.t * 0.3) * dt * 0.2;
          p.head.position.z = 0.24 + Math.max(0, Math.sin(p.t * 3)) * 0.03 * (1 - open);
        });
      }
    };
  };

  /* ---------------------------------------------------------------- cattle in the fields (crowd-like instancing) */
  LG.Cattle = function (scene, spots) {
    var cows = [], mat = LG.m(0xe8e0d0, { r: 0.8, s: S.SKIN, sc: 2 }), dark = LG.m(0x3a3028, { r: 0.6 });
    spots.forEach(function (sp) {
      var root = new THREE.Group(), body = new THREE.Mesh(new THREE.SphereGeometry(0.6, 14, 10), mat); body.scale.set(0.75, 0.7, 1.4); body.position.y = 1.0; root.add(body);
      var hump = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), mat); hump.position.set(0, 1.4, 0.5); root.add(hump);
      var head = new THREE.Group(); head.position.set(0, 1.2, 0.95); root.add(head);
      var hm = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), mat); hm.scale.set(0.8, 0.9, 1.4); hm.position.z = 0.15; head.add(hm);
      [-1, 1].forEach(function (k) { var h = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.3, 6), dark); h.position.set(k * 0.12, 0.2, 0.05); h.rotation.z = -k * 0.5; head.add(h); });
      var legs = [];
      [[-0.25, 0.55], [0.25, 0.55], [-0.25, -0.55], [0.25, -0.55]].forEach(function (L) { var g = new THREE.Group(); g.position.set(L[0], 0.75, L[1]); root.add(g); var lm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.75, 6), mat); lm.position.y = -0.37; g.add(lm); legs.push(g); });
      root.position.set(sp[0], LG.ground(sp[0], sp[1]), sp[1]); root.rotation.y = Math.random() * 6.28; root.traverse(function (m) { if (m.isMesh) m.castShadow = true; }); scene.add(root);
      cows.push({ root: root, head: head, legs: legs, t: Math.random() * 20, yaw: root.rotation.y });
    });
    return { update: function (dt) { cows.forEach(function (c) { c.t += dt; var walk = (c.t % 16) < 4; if (walk) { c.yaw += Math.sin(c.t * 0.2) * dt * 0.3; c.root.position.x += Math.sin(c.yaw) * dt * 0.6; c.root.position.z += Math.cos(c.yaw) * dt * 0.6; c.root.position.y = LG.ground(c.root.position.x, c.root.position.z); c.root.rotation.y = c.yaw; } c.legs.forEach(function (l, k) { l.rotation.x = walk ? Math.sin(c.t * 5 + (k % 3 ? PI : 0)) * 0.3 : 0; }); c.head.rotation.x = walk ? 0 : 0.6 + Math.sin(c.t * 1.5) * 0.1; }); } };
  };

  /* ---------------------------------------------------------------- bird flocks: instanced V-wings that flap */
  LG.Birds = function (scene) {
    var N = 120, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.25, -0.7, 0, -0.1, 0, 0, -0.15, 0, 0, 0.25, 0, 0, -0.15, 0.7, 0, -0.1], 3));
    g.setAttribute('side', new THREE.Float32BufferAttribute([0, 1, 0, 0, 0, 1], 1)); g.computeVertexNormals();
    var mat = new THREE.MeshStandardMaterial({ color: 0x1a1612, roughness: 0.8, side: THREE.DoubleSide });
    var uT = { value: 0 };
    mat.onBeforeCompile = function (sh) { sh.uniforms.uT = uT; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float side; uniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph = uT*9.0 + float(gl_InstanceID)*1.7; transformed.y += side*sin(ph)*0.45;'); };
    var im = new THREE.InstancedMesh(g, mat, N); im.frustumCulled = false; scene.add(im);
    var flocks = [];
    for (var f = 0; f < 6; f++) flocks.push({ c: new V3((Math.random() - 0.5) * 1800, 60 + Math.random() * 60, (Math.random() - 0.5) * 1800), a: Math.random() * 6.28, r: 60 + Math.random() * 120, sp: 0.08 + Math.random() * 0.06 });
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new V3(), s = new V3(2.2, 2.2, 2.2);
    return {
      update: function (dt, t) {
        uT.value = t;
        for (var i = 0; i < N; i++) {
          var fl = flocks[i % flocks.length], k = Math.floor(i / flocks.length), a = fl.a + t * fl.sp + k * 0.04;
          v.set(fl.c.x + Math.cos(a) * fl.r + Math.sin(k * 1.7) * 6, fl.c.y + Math.sin(t * 0.5 + k) * 3 + Math.cos(k * 2.3) * 4, fl.c.z + Math.sin(a) * fl.r + Math.cos(k * 1.3) * 6);
          e.set(0, -a, 0); q.setFromEuler(e); m4.compose(v, q, s); im.setMatrixAt(i, m4);
        }
        im.instanceMatrix.needsUpdate = true;
      }
    };
  };

  /* ---------------------------------------------------------------- lamps (diyas), fires, petals, fireflies */
  LG.Lights = function (scene, fx) {
    var L = LG.lamps, n = L.length;
    var cupG = LG.lathe([[0.02, 0], [0.09, 0.02], [0.11, 0.06], [0.06, 0.07]], 10);
    var cups = new THREE.InstancedMesh(cupG, LG.m(0xa85a3a, { r: 0.8, s: S.TERRACOTTA, sc: 20 }), n);
    var fg = new THREE.ConeGeometry(0.035, 0.12, 8); fg.translate(0, 0.12, 0);
    var flameM = new THREE.MeshBasicMaterial({ color: 0xffb040, toneMapped: false });
    var flames = new THREE.InstancedMesh(fg, flameM, n);
    var m4 = new THREE.Matrix4();
    for (var i = 0; i < n; i++) { m4.makeTranslation(L[i][0], L[i][1], L[i][2]); cups.setMatrixAt(i, m4); flames.setMatrixAt(i, m4); }
    cups.frustumCulled = flames.frustumCulled = false; scene.add(cups); scene.add(flames);
    // halos: one Points cloud
    var pos = new Float32Array(n * 3); for (i = 0; i < n; i++) { pos[i * 3] = L[i][0]; pos[i * 3 + 1] = L[i][1] + 0.16; pos[i * 3 + 2] = L[i][2]; }
    var pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var pm = new THREE.PointsMaterial({ size: 1.6, map: K.glowTex(), color: 0xff9a30, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false, opacity: 0 });
    var halos = new THREE.Points(pg, pm); halos.frustumCulled = false; scene.add(halos);
    // a pool of real point lights given to the lamps nearest the camera
    var pool = []; for (i = 0; i < 6; i++) { var pl = new THREE.PointLight(0xff9a40, 0, 12, 2); scene.add(pl); pool.push(pl); }
    // petals and fireflies: soft points that drift
    var NP = 900, pp = new Float32Array(NP * 3), seeds = new Float32Array(NP);
    for (i = 0; i < NP; i++) { seeds[i] = Math.random(); }
    var petalG = new THREE.BufferGeometry(); petalG.setAttribute('position', new THREE.BufferAttribute(pp, 3));
    var petalM = new THREE.PointsMaterial({ size: 0.12, color: 0xffa020, transparent: true, depthWrite: false, opacity: 0.9 });
    // the drifting petals were drawn as hard square points (no sprite) and read as yellow squares in the air: removed (OPB, Dec 13)
    var ffG = new THREE.BufferGeometry(), fp = new Float32Array(300 * 3); ffG.setAttribute('position', new THREE.BufferAttribute(fp, 3));
    var ffM = new THREE.PointsMaterial({ size: 0.35, map: K.glowTex(), color: 0xd8ff70, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0 });
    var flies = new THREE.Points(ffG, ffM); flies.frustumCulled = false; scene.add(flies);
    var fires = (LG.fires || []).map(function (f) { var l = new THREE.PointLight(0xff7a2a, 2.5, 18 * f[3], 2); l.position.set(f[0], f[1] + 1.5, f[2]); scene.add(l); return { x: f[0], y: f[1], z: f[2], s: f[3], light: l }; });
    var api = { night: 0 };
    var order = []; for (i = 0; i < n; i++) order.push(i);
    var sortT = 0;
    api.update = function (dt, t, cam, night) {
      api.night = night;
      pm.opacity = 0.25 + night * 0.75; flameM.color.setRGB(1, 0.62 + Math.sin(t * 13) * 0.04, 0.22);
      var fl = 1 + Math.sin(t * 17) * 0.06 + Math.sin(t * 23) * 0.04;
      sortT -= dt;
      if (sortT <= 0) { sortT = 0.5; order.sort(function (a, b) { return LG.dist2(L[a][0], L[a][2], cam.x, cam.z) - LG.dist2(L[b][0], L[b][2], cam.x, cam.z); }); }
      for (var k = 0; k < pool.length; k++) { var li = order[k]; if (li == null) { pool[k].intensity = 0; continue; } pool[k].position.set(L[li][0], L[li][1] + 0.5, L[li][2]); pool[k].intensity = (L[li][3] === 'in' ? 1.5 + night * 0.5 : 0.2 + night * 1.6) * fl; }

      ffM.opacity = night * 0.9;
      for (i = 0; i < 300; i++) { var s2 = (i * 0.618) % 1, a = t * (0.3 + s2) + i, cx2 = cam.x + Math.sin(i * 12.9) * 40, cz2 = cam.z + Math.cos(i * 7.3) * 40; fp[i * 3] = cx2 + Math.sin(a) * 3; fp[i * 3 + 1] = LG.height(cx2, cz2) + 0.6 + Math.sin(a * 1.7) * 0.8 + s2 * 2; fp[i * 3 + 2] = cz2 + Math.cos(a * 0.8) * 3; }
      ffG.attributes.position.needsUpdate = true;
      fires.forEach(function (f) {
        f.light.intensity = (2.2 + Math.sin(t * 11 + f.x) * 0.5) * (0.5 + night);
        if (LG.dist2(f.x, f.z, cam.x, cam.z) < 250 * 250) for (var j = 0; j < 3 * f.s; j++) { fx.P.spawn(f.x + (Math.random() - 0.5) * f.s, f.y + 0.2, f.z + (Math.random() - 0.5) * f.s, (Math.random() - 0.5) * 0.6, 2.5 + Math.random() * 2, (Math.random() - 0.5) * 0.6, Math.random() < 0.5 ? 0xff8a2a : 0xffd060, 0.6 + Math.random() * 0.5, 0.5 * f.s, -1.5, 1); if (Math.random() < 0.1) fx.Psmoke.spawn(f.x, f.y + 2, f.z, 0, 1.5, 0, 0x4a3a30, 3, 1.5, -0.4, 0.3); }
      });
      // incense smoke from the temple altars
      ['rudra.altar', 'durga.altar', 'skanda.altar'].forEach(function (k) { var sp = LG.spots[k]; if (sp && LG.dist2(sp.x, sp.z, cam.x, cam.z) < 80 * 80 && Math.random() < 0.3) fx.Psmoke.spawn(sp.x + (Math.random() - 0.5) * 0.3, sp.y + 1, sp.z, 0, 0.6, 0, 0xd8d0c8, 4, 0.5, -0.1, 0.2); });
      // lava sparks on Agnigiri
      if (LG.lava && LG.dist2(940, -350, cam.x, cam.z) < 500 * 500 && Math.random() < 0.6) { var lp = LG.lava.position; fx.P.spawn(lp.x + (Math.random() - 0.5) * 70, lp.y, lp.z + (Math.random() - 0.5) * 70, 0, 6 + Math.random() * 8, 0, 0xff5a1a, 2, 1.2, 4, 0.3); }
    };
    return api;
  };
})();
