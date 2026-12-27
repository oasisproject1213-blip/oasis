/* =====================================================================================
   THE LAND OF THE GODS · life. Townsfolk, priests and guards (K.Crowd), elephants that
   walk the royal road, peacocks that fan their tails, cattle, flocks of birds, fireflies,
   drifting marigold petals, temple fires and every oil lamp that lights up at dusk.
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, K = OASIS.Kit, PI = Math.PI, S = LG.S;
  var V3 = THREE.Vector3;

  /* open fires: a few soft cards per fire that turn to the eye, with flames drawn by scrolling noise */
  LG.Flames = function (scene, list) {
    var P = [], C = [], Q = [], I = [], n = 0;
    list.forEach(function (f, fi) {
      for (var k = 0; k < 6; k++) {
        var a = k * 2.4, d = k ? 0.26 * f[3] : 0, s = f[3] * (k ? 0.62 + (k % 3) * 0.13 : 1), seed = fi * 7.3 + k * 1.7;
        for (var c = 0; c < 4; c++) { P.push(f[0] + Math.cos(a) * d, f[1] + 0.05, f[2] + Math.sin(a) * d); C.push(c % 2 ? 1 : -1, c > 1 ? 1 : 0); Q.push(s * 0.62, s * 1.75, seed); }
        I.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); n += 4;
      }
    });
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.length ? P : [0, -999, 0], 3)); g.setAttribute('corner', new THREE.Float32BufferAttribute(C.length ? C : [0, 0], 2)); g.setAttribute('dim', new THREE.Float32BufferAttribute(Q.length ? Q : [0, 0, 0], 3)); g.setIndex(I);
    var m = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uEye: { value: new THREE.Vector3() }, uGain: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'attribute vec2 corner; attribute vec3 dim; uniform vec3 uEye; varying vec2 vQ; varying float vSeed; varying float vFar; void main(){ vec2 d = uEye.xz - position.xz; d /= max(length(d), 0.001); vec3 w = position; w.xz += vec2(d.y, -d.x)*corner.x*dim.x; w.y += corner.y*dim.y; vQ = corner; vSeed = dim.z; vFar = length(uEye - position); gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.0); }',
      fragmentShader: ['uniform float uT, uGain; varying vec2 vQ; varying float vSeed, vFar;',
        'float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }',
        'float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }',
        'void main(){ float y = vQ.y, x = vQ.x; float a = vn(vec2(x*1.3 + vSeed, y*1.7 - uT*1.9 + vSeed*3.0)), b = vn(vec2(x*3.1 - vSeed, y*3.6 - uT*3.1)), c = vn(vec2(x*7.0 + vSeed*2.0, y*7.5 - uT*4.6));',
        '  x += (a - 0.5)*1.15*y + (b - 0.5)*0.42*y; float w = 0.74*pow(1.0 - y, 0.62)*smoothstep(-0.08, 0.16, y) + 0.02; float e = 1.0 - abs(x)/w;',
        '  float heat = e*1.05 + (b - 0.5)*0.75 + (c - 0.5)*0.4 - y*0.42; heat = clamp(heat, 0.0, 1.0)*smoothstep(0.0, 0.1, y)*smoothstep(1.0, 0.72, y)*smoothstep(1.0, 0.8, abs(vQ.x));',
        '  vec3 col = mix(vec3(0.55, 0.05, 0.004), vec3(1.0, 0.26, 0.02), smoothstep(0.05, 0.4, heat)); col = mix(col, vec3(1.0, 0.62, 0.17), smoothstep(0.38, 0.85, heat));',
        '  gl_FragColor = vec4(col*heat*uGain, 1.0); }'].join('\n') });
    var mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'flames'; mesh.renderOrder = 5; mesh.visible = false; if (list.length) scene.add(mesh);
    return { mesh: mesh, update: function (t, cam) { mesh.visible = true; m.uniforms.uT.value = t % 1000; m.uniforms.uEye.value.copy(cam); m.uniforms.uGain.value = 0.95; } };
  };

  /* ---------------------------------------------------------------- townsfolk */
  /* ways through the capital for people on foot: a grid of where one can walk (walls, houses, stalls, trees, water and
     drops are closed), filled a little each frame, and shortest ways over it that prefer the streets */
  LG.Ways = function () {
    var C = 1.5, X0 = -202, Z0 = 84, NX = 230, NZ = 236, N = NX * NZ, cost = new Uint8Array(N), G = new Float32Array(N), at = 0, api = { ready: false }, homes = null;
    function cell(x, z) { var i = Math.floor((x - X0) / C), j = Math.floor((z - Z0) / C); return i < 1 || j < 1 || i >= NX - 1 || j >= NZ - 1 ? -1 : j * NX + i; }
    function cx(c) { return X0 + (c % NX + 0.5) * C; } function cz(c) { return Z0 + (Math.floor(c / NX) + 0.5) * C; }
    api.build = function (budget) {
      if (api.ready) return; var t0 = performance.now();
      if (!homes) homes = LG.homes.filter(function (h) { return LG.inCity(h.x, h.z); });
      while (at < N) {
        if ((at & 31) === 0 && performance.now() - t0 > budget) return;
        var x = cx(at), z = cz(at), y = LG.ground(x, z), k = 0, w = LG.water(x, z); G[at] = y;
        if (LG.inCity(x, z) && !(w > -999 && w > y - 0.1) && !(x > -204 && x < -78 && z > 128 && z < 246)) {
          var q = LG.collide(x, z, 0.62, y); k = Math.abs(q[0] - x) + Math.abs(q[1] - z) < 0.01 ? 1 : 0;
          for (var j = 0; k && j < homes.length; j++) { var h = homes[j], dx = x - h.x, dz = z - h.z; if (Math.abs(dx) > 9 || Math.abs(dz) > 9) continue; var c = Math.cos(h.rot), s = Math.sin(h.rot), lx = dx * c - dz * s, lz = dx * s + dz * c; if (Math.abs(lx) < h.w / 2 + 1.0 && lz > -h.d / 2 - 1.0 && lz < h.d / 2 + 1.7) k = 0; }
          if (k) { var rd = LG.roadDist(x, z); k = rd < 4.5 ? 10 : rd < 7 ? 14 : 22; }
        }
        cost[at++] = k;
      }
      api.ready = true;
    };
    api.free = function (x, z) { var c = cell(x, z); return c >= 0 && cost[c] > 0; };
    api.near = function (x, z, y) {                      // the open cell nearest to a place
      var c = cell(x, z), best = -1, bd = 1e9; if (c < 0) return -1;
      for (var dj = -5; dj <= 5; dj++) for (var di = -5; di <= 5; di++) { var q = c + dj * NX + di; if (q < 0 || q >= N || !cost[q]) continue; var d = Math.hypot(cx(q) - x, cz(q) - z) + (y == null ? 0 : Math.abs(G[q] - y) * 3); if (d < bd) { bd = d; best = q; } }
      return best;
    };
    function step(a, b) { return cost[b] > 0 && Math.abs(G[a] - G[b]) < 1.15; }
    var gs = new Float32Array(N), from = new Int32Array(N), mark = new Uint16Array(N), stamp = 0, heap = [], hk = [];
    function push(c, k) { var i = heap.length; heap.push(c); hk.push(k); while (i) { var p = (i - 1) >> 1; if (hk[p] <= k) break; heap[i] = heap[p]; hk[i] = hk[p]; i = p; } heap[i] = c; hk[i] = k; }
    function pop() { var r = heap[0], c = heap.pop(), k = hk.pop(), n = heap.length, i = 0; if (n) { for (;;) { var l = i * 2 + 1; if (l >= n) break; if (l + 1 < n && hk[l + 1] < hk[l]) l++; if (hk[l] >= k) break; heap[i] = heap[l]; hk[i] = hk[l]; i = l; } heap[i] = c; hk[i] = k; } return r; }
    function sight(a, b) {                               // a straight clear line between two cells
      var ax = a % NX, ay = Math.floor(a / NX), bx = b % NX, by = Math.floor(b / NX), n = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2, p = a;
      for (var i = 1; i <= n; i++) { var c = Math.round(ay + (by - ay) * i / n) * NX + Math.round(ax + (bx - ax) * i / n); if (c !== p && (!step(p, c) || cost[c] > cost[a] + 9)) return false; p = c; } return true;
    }
    var memo = {}, D = [1, -1, NX, -NX, NX + 1, NX - 1, -NX + 1, -NX - 1];
    var job = null;                                      // the search under way: one at a time, a little each frame
    function search(until) {
      var J = job, n = 0, b = J.b, tx = b % NX, tz = Math.floor(b / NX), ok = false;
      while (heap.length && J.guard++ < 400000) {
        if (until && (++n & 63) === 0 && performance.now() > until) return;
        var c = pop(); if (c === b) { ok = true; break; }
        for (var i = 0; i < 8; i++) {
          var q = c + D[i]; if (q < NX || q >= N - NX || !step(c, q)) continue; if (i > 3 && (!cost[c + (i < 6 ? NX : -NX)] || !cost[c + (i === 4 || i === 6 ? 1 : -1)])) continue;
          var g = gs[c] + cost[q] * (i > 3 ? 1.414 : 1); if (mark[q] === stamp && gs[q] <= g) continue; mark[q] = stamp; gs[q] = g; from[q] = c; push(q, g + Math.hypot(q % NX - tx, Math.floor(q / NX) - tz) * 10);
        }
      }
      job = null; if (!ok) { memo[J.key] = null; return; }
      var L = []; for (c = b; c >= 0; c = from[c]) L.push(c); L.reverse(); var P = [], k = 0;
      while (k < L.length - 1) { var e = Math.min(L.length - 1, k + 14); while (e > k + 1 && !sight(L[k], L[e])) e--; k = e; P.push([cx(L[k]), cz(L[k])]); }
      memo[J.key] = P;
    }
    api.path = function (x0, z0, y0, x1, z1, y1) {      // -> [[x, z], ...], null if there is no way, undefined while still looking: ask again
      var a = api.near(x0, z0, y0), b = api.near(x1, z1, y1); if (a < 0 || b < 0) return null; var key = a + '>' + b; if (memo[key] !== undefined) return memo[key];
      if (job) return undefined;
      if (++stamp > 65535) { mark.fill(0); stamp = 1; }
      heap.length = hk.length = 0; gs[a] = 0; from[a] = -1; mark[a] = stamp; push(a, 0); job = { b: b, key: key, guard: 0 };
      return undefined;
    };
    api.look = function (budget) { if (job) search(performance.now() + budget); };
    return api;
  };

  LG.Folk = function (scene) {
    // six citizens to press the crowd from; the same six stand in as full figures close to the camera, so nobody changes as you walk up
    var CAST = { 'folk.m1': ['m', { face: 'm3' }], 'folk.m2': ['m', { crown: 'turban', face: 'm1', vest: 2 }], 'folk.m3': ['m', { face: 'm4', vest: 2 }], 'folk.f1': ['f', { face: 'f1' }], 'folk.f2': ['f', { face: 'f2', palette: { gold: 0xc89a50 } }], 'folk.f3': ['f', { face: 'f4' }] };
    Object.keys(CAST).forEach(function (k) { var d = CAST[k]; LG.mould(k, d[0], function (rig) { return rig(Object.assign({}, d[1])); }, { helm: d[1].crown === 'turban' }); });
    var crowd = LG.Cast(scene, { max: 160, drawDistance: 340, moulds: Object.keys(CAST) });
    var r = K.rng(808), people = [], ways = LG.Ways(), i;
    var SARI = ['#c8102e', '#ff8a1a', '#1a6ac8', '#0c8a5a', '#e8c020', '#a01a8a', '#ff4a8a', '#f0e6cc'];
    var SKIN = ['#8a5a3a', '#a06a42', '#b07a52', '#c08a62', '#7a4a2e'];
    var homes = LG.homes.filter(function (h) { return LG.inCity(h.x, h.z); }), stalls = LG.stalls || [], gardens = LG.gardens || [], seats = LG.seats || [];
    function off(o, lx, lz) { var c = Math.cos(o.rot), s = Math.sin(o.rot); return { x: o.x + lx * c + lz * s, z: o.z - lx * s + lz * c }; }
    /* a post: where someone stands to do a thing, which way they face, the pose, and how long it takes */
    function post(x, z, yaw, pose, t, y) { return { x: x, z: z, yaw: yaw, pose: pose, t: t || 12, y: y }; }
    function door(h) { var p = off(h, 0, h.d / 2 + 2.3); return post(p.x, p.z, h.rot + PI, 'idle', 7); }
    function citizen(f, o) {
      o = o || {}; var hat = !f && r() < 0.6;
      return crowd.add({ mould: f ? ['folk.f1', 'folk.f2', 'folk.f3'][Math.floor(r() * 3)] : hat ? 'folk.m2' : r() < 0.6 ? 'folk.m1' : 'folk.m3', female: f, skin: LG.pick(r, SKIN), top: o.top || (f ? LG.pick(r, SARI) : LG.pick(r, ['#c8102e', '#e8c020', '#c8801a', '#f0e6cc', '#8a2a1a', '#2a6a5a'])), bottom: o.bottom || (f ? LG.pick(r, SARI) : LG.pick(r, ['#e8dfc8', '#e8dfc8', '#d8b878', '#c88a4a'])), height: f ? 0.93 + r() * 0.06 : 0.98 + r() * 0.08 });
    }
    /* give someone a job: the posts they go between, in order (one post: they stay and work there) */
    function hire(job, f, posts, o) {
      if (!posts.length) return null; var p = citizen(f, o); if (!p) return null; var k = Math.floor(r() * posts.length), a = posts[k];
      p.pos.set(a.x, a.y != null ? a.y : LG.ground(a.x, a.z), a.z); p.yaw = a.yaw; p.pose = a.pose;
      var q = { p: p, job: job, posts: posts, at: k, wait: a.t * r(), path: null, k: 0, speed: 1.05 + r() * 0.45, seen: 0, fixed: posts.length < 2, bent: o && o.tool }; people.push(q); return q;
    }
    // the market: a keeper behind every stall, buyers going from stall to stall
    var fronts = []; stalls.forEach(function (s) {
      var k = off(s, 0, -1.35); hire('keeper', r() < 0.4, [post(k.x, k.z, s.rot, 'talk')]);
      [-0.75, 0.75].forEach(function (u) { var q = off(s, u, 2.0); fronts.push(post(q.x, q.z, s.rot + PI, 'talk', 10 + r() * 12)); });
    });
    for (i = 0; i < 20 && fronts.length > 4; i++) { var L = [], h0 = LG.pick(r, homes); for (var j = 0; j < 4; j++) L.push(fronts[(i * 3 + j * 7) % fronts.length]); if (h0 && i % 2) L.push(door(h0)); hire('buyer', r() < 0.55, L); }
    // water from the stepwell to the houses, on the head
    for (i = 0; i < 16 && homes.length; i++) { var ws = i % 4, wt = (Math.floor(i / 4) - 1.5) * 1.9, wa = ws * PI / 2, wx = -10 + Math.sin(wa) * 6.5 + Math.cos(wa) * wt, wz = 290 + Math.cos(wa) * 6.5 - Math.sin(wa) * wt, hm = homes[(i * 5 + 2) % homes.length], well = post(wx, wz, wa + PI, 'sweep', 8); well.fill = true; var dr = door(hm); dr.empty = true; hire('water', r() < 0.75, [well, dr]); }
    // the vegetable plots
    gardens.slice(0, 24).forEach(function (g, n) { var a = off(g, -0.9, -1.1), b = off(g, 0.9, 1.0); hire('farmer', n % 3 === 0, [n % 2 ? post(a.x, a.z, g.rot, 'hoe') : post(b.x, b.z, g.rot + PI, 'hoe')], { tool: 'hoe' }); });
    // sweepers keep the streets clean
    LG.cityStreets().forEach(function (s, n) { var P = [], l = Math.hypot(s[2] - s[0], s[3] - s[1]), ux = (s[2] - s[0]) / l, uz = (s[3] - s[1]) / l; for (var d = 26; d < Math.min(l, 150); d += 13) { var x = s[0] + ux * d + uz * 3.4 * (n % 2 ? 1 : -1), z = s[1] + uz * d - ux * 3.4 * (n % 2 ? 1 : -1); if (LG.inCity(x, z)) P.push(post(x, z, Math.atan2(ux, uz), 'sweep', 14)); } hire('sweeper', n % 2 === 0, P, { tool: 'broom' }); });
    // neighbours sitting under the old trees and talking by their doors
    seats.forEach(function (s, n) { for (var k = 0; k < 4; k++) { var a = n + k * 0.62 + 2.2; hire('sitter', k % 2 === 0, [post(s.x + Math.sin(a) * s.r, s.z + Math.cos(a) * s.r, a, 'sit', 9, LG.groundY(s.x, s.z) + s.y)]); } });
    for (i = 0; i < 9 && homes.length; i++) { var hh = homes[(i * 7 + 3) % homes.length], g0 = off(hh, -0.7, hh.d / 2 + 2.9), g1 = off(hh, 0.7, hh.d / 2 + 2.9); if (LG.roadDist(g0.x, g0.z) < 2) continue; hire('neighbour', true, [post(g0.x, g0.z, hh.rot + PI / 2, 'talk')]); hire('neighbour', r() < 0.5, [post(g1.x, g1.z, hh.rot - PI / 2, 'talk')]); }
    // the great temple: worshippers walk there, climb the steps, pray before the sanctum and go home
    var hall = LG.spots['rudra.hall'];
    if (hall) for (i = 0; i < 12 && homes.length; i++) { var fr = { x: hall.x, z: hall.z, rot: hall.rot + PI }, pw = off(fr, (i % 4 - 1.5) * 2.3 + (i % 4 < 2 ? -0.7 : 0.7), -1.5 + Math.floor(i / 4) * 2.1), pr = post(pw.x, pw.z, hall.rot, 'pray', 26 + r() * 20, hall.y); hire('worshipper', i % 2 === 0, i < 4 ? [pr] : [pr, door(homes[(i * 11) % homes.length]), pr, fronts[i % Math.max(1, fronts.length)] || pr]); }
    // priests at the temple, guards at the palace gate
    var deck = LG.spots['rudra.deck'], gate = LG.spots['palace.gate'], sculpt = LG.People && LG.People.ready;
    // the palace guards and the temple priests stand as full sculpted people (spears, armour, saffron)
    var stand = [];
    function figure(x, z, y, yaw, o, pose, weapon) {
      var per = LG.buildPerson(o); per.root.position.set(x, y, z); per.root.rotation.y = yaw; scene.add(per.root);
      if (weapon) { var wm = LG.weaponMesh(weapon); wm.rotation.x = PI / 2; per.hand.add(wm); }
      if (LG.People.compact) LG.People.compact(per);
      stand.push({ per: per, pose: pose, t: Math.random() * 9 }); return per;
    }
    if (deck && sculpt) [-1, 1].forEach(function (k) {     // one on each side of the steps, never on them
      var p = off({ x: deck.x, z: deck.z, rot: deck.rot }, k * 5.2, 0);
      figure(p.x, p.z, deck.y, deck.rot - k * 0.5, { gender: 'm', hero: false, crown: 'none', palette: { skin: 0xa06a42, silk: 0xff8a1a, silk2: 0xff7a10 }, cloth: 'long', face: k > 0 ? 'm4' : 'm3', mark: 1 }, k > 0 ? 'talk' : 'pray');
    });
    if (gate && sculpt) [-1, 1].forEach(function (k) {
      figure(gate.x + k * 6, gate.z - 4, LG.ground(gate.x + k * 6, gate.z - 4), 0, { gender: k > 0 ? 'f' : 'm', hero: false, armour: true, crown: k > 0 ? 'none' : 'turban', palette: { skin: 0x9a6440, silk: 0xf0e6cc, silk2: 0xc8801a, armour: 0xb8945a, gold: 0xd8a040 } }, 'idle', 'bhala');
    });
    // the water pots: one drawn set for everyone who carries
    var potG = LG.Builder(); potG.add(new THREE.LatheGeometry([[0.03, 0], [0.13, 0.03], [0.175, 0.12], [0.15, 0.22], [0.075, 0.28], [0.07, 0.31], [0.105, 0.34], [0.09, 0.345]].map(function (q) { return new THREE.Vector2(q[0], q[1]); }), 18), { c: 0xb8803a, m: 0.85, r: 0.35, s: S.METAL || S.GOLD }, 0, 0, 0);
    var pots = new THREE.InstancedMesh(potG.build(), LG.MAT.world, 24); pots.frustumCulled = false; pots.castShadow = true; pots.count = 0; scene.add(pots); var pm4 = new THREE.Matrix4();
    // the citizens nearest the camera are drawn as full sculpted people; the crowd draws everyone further away
    var near = [], NEAR_D = 20;
    function tool(kind) {
      var b = LG.Builder(), w = { c: 0x7a5432, s: S.WOOD, r: 0.85 };
      b.add(LG.cyl(0.014, 0.017, 1.3, 7), w, 0, -0.3, 0);
      if (kind === 'hoe') { b.add(LG.box(0.16, 0.2, 0.012), { c: 0x55565a, m: 0.8, r: 0.5 }, 0, -0.93, 0.1, 0.9); } else for (var i = 0; i < 26; i++) { var a = i * 2.4, q = 0.012 * Math.sqrt(i); b.add(LG.cyl(0.004, 0.003, 0.5, 4), { c: 0xc8a45a, r: 0.95 }, Math.cos(a) * q * 1.6, -1.12, Math.sin(a) * q * 1.6, Math.sin(a) * 0.14, 0, -Math.cos(a) * 0.14); }
      var m = b.mesh(LG.MAT.world); m.castShadow = true; m.visible = false; return m;
    }
    if (sculpt) ['folk.m1', 'folk.m2', 'folk.m3', 'folk.f1', 'folk.f2', 'folk.f3'].forEach(function (key) {
      var d = CAST[key];
      var per = LG.buildPerson(Object.assign({ gender: d[0], hero: false }, d[1]));
      if (LG.People.compact) LG.People.compact(per);
      var tools = { hoe: tool('hoe'), broom: tool('broom') }; per.hand.add(tools.hoe); per.hand.add(tools.broom);
      per.root.visible = false; scene.add(per.root); near.push({ per: per, key: key, who: null, tools: tools });
    });
    var nearT = 0;
    function dressAs(n, o) {
      // take on the look of the crowd person it stands in for
      var a = o.p.a, sc = n.per.sculpted; if (!sc) return;
      sc.skin.color.set(a.skin).convertSRGBToLinear();
      if (sc.cloth) sc.cloth.color.set(a.bottom).convertSRGBToLinear(); sc.skin.userData.u.uVestC.value.set(a.top).convertSRGBToLinear();
      if (n.per.M.silk2) n.per.M.silk2.color.set(a.top);
      n.tools.hoe.visible = o.bent === 'hoe'; n.tools.broom.visible = o.bent === 'broom';
    }
    var api = { crowd: crowd, people: people, scatter: 0, stand: stand, near: near, ways: ways };
    var NP = { walk: 1, talk: 1, pray: 1, sit: 1, hoe: 1, sweep: 1 };
    function updateNear(dt, cam) {
      if (!near.length) return;
      nearT -= dt;
      if (nearT <= 0) {
        nearT = 0.3;
        // rank the moving and standing citizens by distance to the camera
        var cand = [];
        people.forEach(function (o) { var p = o.p, d = Math.hypot(p.pos.x - cam.x, p.pos.z - cam.z); if (d < NEAR_D) cand.push([d, o]); });
        cand.sort(function (a, b) { return a[0] - b[0]; });
        var want = new Set(), taken = {};
        cand.forEach(function (c) { var k = c[1].p.a.mould; if (!taken[k]) { taken[k] = 1; want.add(c[1]); } });
        near.forEach(function (n) { if (n.who && !want.has(n.who)) { n.who.p.visible = true; n.who = null; n.per.root.visible = false; } });
        want.forEach(function (o) {
          if (near.some(function (n) { return n.who === o; })) return;
          var n = near.filter(function (q) { return !q.who && q.key === o.p.a.mould; })[0]; if (!n) return; n.per.root.scale.setScalar(o.p.h);
          n.who = o; o.p.visible = false; n.per.root.visible = true; dressAs(n, o);
        });
      }
      near.forEach(function (n) {
        if (!n.who) return; var p = n.who.p;
        n.per.root.position.copy(p.pos); n.per.root.rotation.y = p.yaw;
        var pose = p.speed > 0.15 ? (p.carry ? 'carry' : 'walk') : NP[p.pose] ? p.pose : p.pose === 'wave' ? 'talk' : 'idle';
        n.per.pose(pose, dt, { speed: p.speed || 0, amp: 0.8 });
        // no one is cut open by the camera
        n.per.root.visible = Math.hypot(p.pos.x - cam.x, p.pos.z - cam.z) > 0.75 || Math.abs(p.pos.y + 1 - cam.y) > 1.6;
      });
    }
    /* walk along a way found over the grid; true when the end is reached */
    function follow(o, dt, sp) {
      var p = o.p, P = o.path, t = P[o.k]; if (!t) return true;
      var dx = t[0] - p.pos.x, dz = t[1] - p.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.3) { o.k++; return o.k >= P.length; }
      p.yaw = K.dampAngle(p.yaw, Math.atan2(dx, dz), 7, dt); var s = Math.min(sp, d / Math.max(dt, 0.001)); p.speed = sp; p.pose = 'walk';
      p.pos.x += dx / d * s * dt; p.pos.z += dz / d * s * dt; var g = LG.ground(p.pos.x, p.pos.z, p.pos.y + 0.4); p.pos.y += (g - p.pos.y) * Math.min(1, dt * 14); return false;
    }
    var found = 0;
    function send(o, q) { if (found > 0) return false; found++; var P = ways.path(o.p.pos.x, o.p.pos.z, o.p.pos.y, q.x, q.z, q.y); if (P === undefined) return false; if (!P) return null; o.path = P.concat([[q.x, q.z]]); o.k = 0; return true; }
    api.update = function (dt, cam, player, danger) {
      if (!ways.ready) ways.build(2.5); found = 0; ways.look(danger ? 4 : 1.2);
      people.forEach(function (o) {
        var p = o.p, pd = player ? Math.hypot(p.pos.x - player.pos.x, p.pos.z - player.pos.z) : 99;
        // people run home from battle, along the streets, and stay there until it is over
        if (danger && ways.ready && Math.hypot(p.pos.x - danger.x, p.pos.z - danger.z) < 46) {
          if (!o.flee) { var far = homes.reduce(function (b, h) { var d = Math.hypot(h.x - p.pos.x, h.z - p.pos.z) + (Math.hypot(h.x - danger.x, h.z - danger.z) < 48 ? 200 : 0); return d < b[0] ? [d, h] : b; }, [1e9, null])[1]; if (far && send(o, door(far))) { o.flee = 1; p.carry = false; } }
          if (o.flee === 1 && follow(o, dt, 4.4)) o.flee = 2; if (o.flee === 2) { p.speed = 0; p.pose = 'idle'; } if (o.flee) return;
        } else if (o.flee && !danger) { o.flee = 0; o.path = null; o.wait = 1 + r() * 6; o.lost = true; }
        if (o.path && !o.flee) {
          // step round the ruler rather than through; a greeting in passing
          if (pd < 1.1 && o.hold !== 0) { o.hold = (o.hold == null ? 2.5 : o.hold) - dt; if (o.hold <= 0) o.hold = 0; p.speed = 0; p.pose = 'wave'; return; } if (pd > 3) o.hold = null;
          if (!follow(o, dt, o.speed)) return;
          o.path = null; var a = o.posts[o.at]; p.speed = 0; p.pose = a.pose; o.wait = a.t * (0.7 + r() * 0.6); o.lost = false; if (a.fill) o.fill = true; if (a.empty) p.carry = false; return;
        }
        var w = o.posts[o.at]; p.speed = 0; p.pose = o.lost ? 'idle' : w.pose;
        if (!o.lost) p.yaw = K.dampAngle(p.yaw, w.yaw, 4, dt);
        if (o.fixed && !o.lost) { if (pd < 2.4 && w.pose !== 'hoe' && w.pose !== 'sit' && w.pose !== 'pray') p.pose = 'talk'; return; }
        o.wait -= dt; if (o.wait > 0 || !ways.ready) return;
        var nx = o.lost ? o.at : (o.at + 1) % o.posts.length, ok = send(o, o.posts[nx]); if (ok === false) return; if (ok === null) { o.wait = 20; if (!o.lost) o.at = nx; return; }
        o.at = nx; if (o.fill) { p.carry = true; o.fill = false; }
      });
      updateNear(dt, cam);
      var np = 0; people.forEach(function (o) { if (!o.p.carry || np >= 24 || Math.hypot(o.p.pos.x - cam.x, o.p.pos.z - cam.z) > 150) return; pm4.makeTranslation(o.p.pos.x, o.p.pos.y + (o.p.a.female ? 1.83 : 1.92) * o.p.h, o.p.pos.z); pots.setMatrixAt(np++, pm4); });
      pots.count = np; pots.visible = np > 0; pots.instanceMatrix.needsUpdate = true;
      stand.forEach(function (s) { s.t += dt; s.per.pose(s.pose, dt, {}); s.per.root.visible = s.per.root.position.distanceTo(cam) > 1.2 || Math.hypot(s.per.root.position.x - cam.x, s.per.root.position.z - cam.z) > 0.75; });
      crowd.update(dt, cam);
    };
    return api;
  };

  /* ---------------------------------------------------------------- bird flocks: instanced V-wings that flap */
  LG.Birds = function (scene) {
    var N = 120, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.25, -0.7, 0, -0.1, 0, 0, -0.15, 0, 0, 0.25, 0, 0, -0.15, 0.7, 0, -0.1], 3));
    g.setAttribute('side', new THREE.Float32BufferAttribute([0, 1, 0, 0, 0, 1], 1)); g.computeVertexNormals();
    var mat = new THREE.MeshStandardMaterial({ color: 0x1a1612, roughness: 0.8, side: THREE.DoubleSide });
    var uT = { value: 0 };
    mat.onBeforeCompile = function (sh) { sh.uniforms.uT = uT; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float side; uniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph = uT*9.0 + float(gl_InstanceID)*1.7; transformed.y += side*sin(ph)*0.45;'); };
    var im = LG.Cull.inst(new THREE.InstancedMesh(g, mat, N), 0.5); scene.add(im);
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
    LG.Cull.inst(cups); LG.Cull.inst(flames); scene.add(cups); scene.add(flames);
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
    var flames = LG.Flames(scene, LG.fires || []);
    var fires = (LG.fires || []).map(function (f) { var l = new THREE.PointLight(0xff7a2a, 2.5, 18 * f[3], 2); l.position.set(f[0], f[1] + 1.5, f[2]); scene.add(l); return { x: f[0], y: f[1], z: f[2], s: f[3], light: l }; });
    var api = { night: 0 };
    // rooms are lit by their nearest lamps (core.js ROOM): ten slots, each fading out before it moves to another lamp
    var indoor = []; for (i = 0; i < n; i++) if (L[i][3] === 'in') indoor.push(L[i]);
    var slots = LG.roomLamps.value.map(function () { return { l: null, k: 0, on: false }; });
    function roomLamps(dt, cam, fl, pick) {
      if (pick) {
        var near = indoor.filter(function (l) { return LG.dist2(l[0], l[2], cam.x, cam.z) < 38 * 38; });
        near.forEach(function (l) { l.d = LG.dist2(l[0], l[2], cam.x, cam.z) + Math.pow((l[1] - cam.y) * 2.2, 2); }); near.sort(function (a, b) { return a.d - b.d; }); near.length = Math.min(near.length, slots.length);
        slots.forEach(function (s) { s.on = near.indexOf(s.l) >= 0; });
        near.forEach(function (l) { if (slots.some(function (s) { return s.l === l; })) return; for (var j = 0; j < slots.length; j++) if (!slots[j].on && slots[j].k <= 0.02) { slots[j].l = l; slots[j].on = true; slots[j].k = 0; return; } });
      }
      slots.forEach(function (s, j) { s.k += ((s.on ? 1 : 0) - s.k) * Math.min(1, dt * 4); var u = LG.roomLamps.value[j]; if (s.l) u.set(s.l[0], s.l[1] + 0.35, s.l[2], s.k * fl * (1 + 0.05 * Math.sin(j * 2.1 + fl * 40))); else u.w = 0; });
    }
    var order = []; for (i = 0; i < n; i++) order.push(i);
    var sortT = 0;
    api.update = function (dt, t, cam, night) {
      api.night = night;
      pm.opacity = 0.25 + night * 0.75; flameM.color.setRGB(1, 0.62 + Math.sin(t * 13) * 0.04, 0.22);
      var fl = 1 + Math.sin(t * 17) * 0.06 + Math.sin(t * 23) * 0.04;
      roomLamps(dt, cam, fl, sortT - dt <= 0);
      sortT -= dt;
      if (sortT <= 0) { sortT = 0.5; order.sort(function (a, b) { return LG.dist2(L[a][0], L[a][2], cam.x, cam.z) - LG.dist2(L[b][0], L[b][2], cam.x, cam.z); }); }
      for (var k = 0; k < pool.length; k++) { var li = order[k]; if (li == null) { pool[k].intensity = 0; continue; } pool[k].position.set(L[li][0], L[li][1] + 0.5, L[li][2]); pool[k].intensity = (L[li][3] === 'in' ? 0.95 : 0.2 + night * 1.6) * fl; }

      ffM.opacity = night * 0.9;
      for (i = 0; i < 300; i++) { var s2 = (i * 0.618) % 1, a = t * (0.3 + s2) + i, cx2 = cam.x + Math.sin(i * 12.9) * 40, cz2 = cam.z + Math.cos(i * 7.3) * 40; fp[i * 3] = cx2 + Math.sin(a) * 3; fp[i * 3 + 1] = LG.height(cx2, cz2) + 0.6 + Math.sin(a * 1.7) * 0.8 + s2 * 2; fp[i * 3 + 2] = cz2 + Math.cos(a * 0.8) * 3; }
      ffG.attributes.position.needsUpdate = true;
      flames.update(t, cam);
      fires.forEach(function (f) {
        f.light.intensity = (2.2 + Math.sin(t * 11 + f.x) * 0.5) * (0.5 + night);
        if (LG.dist2(f.x, f.z, cam.x, cam.z) < 120 * 120) {
          // the flames themselves are cards (LG.Flames); only sparks and a little smoke are particles, paced by time
          if (Math.random() < dt * 9 * f.s) fx.P.spawn(f.x + (Math.random() - 0.5) * f.s * 0.6, f.y + 0.6 * f.s, f.z + (Math.random() - 0.5) * f.s * 0.6, (Math.random() - 0.5) * 1.2, 2.5 + Math.random() * 2.5, (Math.random() - 0.5) * 1.2, 0xff8a2a, 0.9 + Math.random() * 0.8, 0.07, -0.6, 0.6);
          if (Math.random() < dt * 2.2 * f.s) fx.Psmoke.spawn(f.x + (Math.random() - 0.5) * 0.4, f.y + 1.6 * f.s, f.z + (Math.random() - 0.5) * 0.4, 0.25, 1.1 + Math.random() * 0.4, 0.1, 0x6a625c, 3.2, 0.5 * f.s, -0.15, 0.25);
        }
      });
      // incense smoke from the temple altars
      ['rudra.altar', 'durga.altar', 'skanda.altar'].forEach(function (k) { var sp = LG.spots[k]; if (sp && LG.dist2(sp.x, sp.z, cam.x, cam.z) < 80 * 80 && Math.random() < 0.3) fx.Psmoke.spawn(sp.x + (Math.random() - 0.5) * 0.3, sp.y + 1, sp.z, 0, 0.6, 0, 0xd8d0c8, 4, 0.5, -0.1, 0.2); });
      // lava sparks on Agnigiri
      if (LG.lava && LG.dist2(940, -350, cam.x, cam.z) < 500 * 500 && Math.random() < 0.6) { var lp = LG.lava.position; fx.P.spawn(lp.x + (Math.random() - 0.5) * 70, lp.y, lp.z + (Math.random() - 0.5) * 70, 0, 6 + Math.random() * 8, 0, 0xff5a1a, 2, 1.2, 4, 0.3); }
    };
    return api;
  };
})();
