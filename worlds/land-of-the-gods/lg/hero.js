/* =====================================================================================
   THE LAND OF THE GODS · people. One procedural rig, two very different protagonists.

   LG.buildPerson(o) -> person   o: {gender:'m'|'f', hero:true, scale, skin, silk, silk2, gold,
                                     crown:'kirita'|'tiara'|'turban'|'none', armour, beard, child}
   person.root        THREE.Group to place in the world
   person.hand        right-hand socket (weapons), person.handL (bows, shields)
   person.pose(name, dt, o)   idle | walk | run | sprint | jump | fall | swim | attack | block | dodge |
                              cast | pray | kneel | sit | hit | dead | victory | aim | shoot | talk | carry
   The King: the son of Indra and a mortal queen. Broad, heavy-shouldered, in a coat of
   gold plates, a tall kirita crown, moustache, shoulder-length hair, maroon silk dhoti.
   The Queen: the daughter of Indra and a mortal king. Long-limbed, a coat of gold plates over an
   emerald warrior saree (kachhe drape), a floor-length braid bound in gold, a jewelled tiara.
   Both wear the Shaiva marks: three lines of ash (tripundra) and a rudraksha mala.
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, K = OASIS.Kit, PI = Math.PI, S = LG.S;
  var V3 = THREE.Vector3;

  function mesh(g, m, x, y, z, parent, rx, ry, rz) { var o = new THREE.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); o.castShadow = true; o.receiveShadow = true; if (parent) parent.add(o); return o; }
  function grp(parent, x, y, z) { var g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); if (parent) parent.add(g); return g; }
  /* tapered limb from a profile [[r, t], ...] t 0..1 along length, hanging down from the joint */
  function limbG(len, prof, seg, sz) { var g = LG.lathe(prof.map(function (p) { return [p[0], -p[1] * len]; }), seg || 12); if (sz) g.scale(1, 1, sz); return g; }
  function sph(r, w, h, d) { var g = new THREE.SphereGeometry(r, 18, 14); g.scale(w || 1, h || 1, d || 1); return g; }

  /* the face: one deformed sphere with brow, cheekbones, jaw and chin, then eyes, nose, lips */
  function headGeo(f) {
    var g = new THREE.SphereGeometry(0.118, 32, 26), p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = x / 0.118, ny = y / 0.118, nz = z / 0.118;
      var sx = 0.86, sy = 1.08, sz = 1.0;
      // jaw: narrower towards the chin, squarer for the King
      if (ny < 0) { var k = -ny; sx *= 1 - k * (f ? 0.36 : 0.24); sz *= 1 - k * 0.12; if (!f && nz > 0) sx *= 1 + Math.pow(k, 3) * 0.12; }
      // back of the skull fuller
      if (nz < 0) sz *= 1.08 + (ny > 0 ? 0.04 : 0);
      // cheekbones
      var cheek = Math.exp(-Math.pow((ny + 0.05) / 0.22, 2)) * Math.exp(-Math.pow((Math.abs(nx) - 0.62) / 0.25, 2)) * Math.max(0, nz);
      sx *= 1 + cheek * (f ? 0.07 : 0.05);
      // brow ridge and eye sockets
      var brow = Math.exp(-Math.pow((ny - 0.28) / 0.1, 2)) * Math.max(0, nz) * Math.exp(-Math.pow(nx / 0.6, 2));
      var socket = Math.exp(-Math.pow((ny - 0.12) / 0.1, 2)) * Math.exp(-Math.pow((Math.abs(nx) - 0.36) / 0.16, 2)) * Math.max(0, nz);
      sz *= 1 + brow * (f ? 0.03 : 0.07) - socket * 0.08;
      // chin
      var chin = Math.exp(-Math.pow((ny + 0.78) / 0.16, 2)) * Math.exp(-Math.pow(nx / 0.3, 2)) * Math.max(0, nz);
      sz *= 1 + chin * (f ? 0.06 : 0.1); if (!f) sy *= 1 + chin * 0.04;
      // flatten the face plane a touch
      if (nz > 0.6) sz *= 0.97;
      p.setXYZ(i, x * sx, y * sy, z * sz);
    }
    g.computeVertexNormals(); return g;
  }

  var PALETTE = {
    m: { skin: 0xc0845a, silk: 0x6a0f22, silk2: 0xff9a1a, gold: 0xffc04a, hair: 0x0e0a08, armour: 0xd8a040 },
    f: { skin: 0xcc9468, silk: 0x0c5a46, silk2: 0xc8102e, gold: 0xffc65a, hair: 0x0c0806, armour: 0xe0b050 }
  };

  /* one length of cloth hung on a chain of joints: a single sheet with soft folds and a gold border, bent with the joints,
     so no steps or gaps show where one piece ends and the next begins. w0, w1: width at the top and at the hem;
     out: how far it stands off the back below the shoulders, clear of the armour's bosses */
  function weave(chain, step, w0, w1, silk, zari, fold, out) {
    var n = chain.length, R = n * 3, C = 12, W = C + 1, N = (R + 1) * W, pos = new THREE.BufferAttribute(new Float32Array(N * 3), 3), nor = new THREE.BufferAttribute(new Float32Array(N * 3), 3), ia = [], ib = [], i, j;
    pos.setUsage(THREE.DynamicDrawUsage); nor.setUsage(THREE.DynamicDrawUsage);
    for (i = 0; i < R; i++) for (j = 0; j < C; j++) { var k = i * W + j, edge = i === R - 1 || j === 0 || j === C - 1; (edge ? ib : ia).push(k, k + W, k + 1, k + 1, k + W, k + W + 1); }
    var meshes = [[ia, silk], [ib, zari]].map(function (d) {
      var g = new THREE.BufferGeometry(); g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N * 2), 2)); g.setIndex(d[0]);
      g.boundingSphere = new THREE.Sphere(new V3(0, -step * n * 0.5, 0), step * n * 1.2);
      return mesh(g, d[1], 0, 0, 0, chain[0]);
    });
    var P = [], Y = [], Z = [], X = []; for (i = 0; i <= n; i++) { P.push(0); Y.push(0); Z.push(0); X.push(0); }
    function cr(A, i, f) { var a = A[Math.max(0, i - 1)], b = A[i], c = A[Math.min(n, i + 1)], d = A[Math.min(n, i + 2)]; return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); }
    function lay() {
      var ax = 0, az = 0, i, j, p = pos.array, q = nor.array;
      for (i = 0; i < n; i++) {
        if (i) { ax += chain[i].rotation.x; az += chain[i].rotation.z; }
        X[i + 1] = X[i] + Math.sin(az) * step; Y[i + 1] = Y[i] - Math.cos(ax) * Math.cos(az) * step; Z[i + 1] = Z[i] - Math.sin(ax) * step;
      }
      for (i = 0; i <= R; i++) {
        var t = i / R, s = Math.min(n - 1, (i / 3) | 0), f = i / 3 - s, x = cr(X, s, f), y = cr(Y, s, f), z = cr(Z, s, f), w = w0 + (w1 - w0) * t, d = fold * (0.25 + 0.75 * t), off = (out || 0) * (1 - Math.exp(-t * 11));
        for (j = 0; j <= C; j++) { var u = j / C * 2 - 1, k = (i * W + j) * 3; p[k] = x + u * w * 0.5; p[k + 1] = y; p[k + 2] = z - u * u * w * 0.07 + Math.cos(u * 9.4) * d - off; }
      }
      for (i = 0; i <= R; i++) for (j = 0; j <= C; j++) {
        var a = (i * W + Math.max(0, j - 1)) * 3, b = (i * W + Math.min(C, j + 1)) * 3, c = (Math.max(0, i - 1) * W + j) * 3, e = (Math.min(R, i + 1) * W + j) * 3, h = (i * W + j) * 3;
        var ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[e], vy = p[c + 1] - p[e + 1], vz = p[c + 2] - p[e + 2];
        var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
        q[h] = nx * l; q[h + 1] = ny * l; q[h + 2] = nz * l;
      }
      pos.needsUpdate = nor.needsUpdate = true;
    }
    lay(); return { lay: lay, meshes: meshes };
  }

  LG.buildPerson = function (o) {
    o = o || {};
    var f = o.gender === 'f', P = Object.assign({}, PALETTE[f ? 'f' : 'm'], o.palette || {});
    var sc = o.scale || (o.child ? 0.62 : f ? 0.98 : 1.06), hero = !!o.hero;
    var M = {
      skin: LG.m(P.skin, { r: 0.55, s: S.SKIN, sc: 9, b: 0.006, fade: 8 }),
      lip: LG.m(f ? 0x9a3a3a : 0x7a3a32, { r: 0.4 }),
      eyeW: LG.m(0xf0ebe4, { r: 0.25 }), iris: LG.m(0x1a0e08, { r: 0.1 }), kohl: LG.m(0x0a0606, { r: 0.6 }),
      hair: LG.m(P.hair, { r: 0.45, s: S.HAIR, sc: 6, b: 0.01, fade: 10 }),
      silk: LG.m(P.silk, { r: 0.42, s: S.SILK, sc: 3, b: 0.008, fade: 14, m: 0.15 }),
      silk2: LG.m(P.silk2, { r: 0.5, s: S.SILK, sc: 4, b: 0.006, fade: 14, m: 0.1, side: THREE.DoubleSide }),
      mantle: LG.m(P.silk, { r: 0.5, s: S.SILK, sc: 4, b: 0.006, fade: 14, m: 0.1, side: THREE.DoubleSide }), zari: LG.m(0xe0a038, { r: 0.5, s: S.SILK, sc: 4, b: 0.006, fade: 14, m: 0.1, side: THREE.DoubleSide }),   // the King's cape and the gold border, seen from both sides
      gold: LG.m(P.gold, { r: 0.22, m: 1, s: S.GOLD, sc: 7, b: 0.01, fade: 12 }),
      armour: LG.m(P.armour, { r: 0.28, m: 0.95, s: S.PLATE, sc: 5, b: 0.012, fade: 14 }),
      gem: LG.m(0xd0102a, { r: 0.1, m: 0.2, e: 0x600010, ei: 0.5 }), gemB: LG.m(0x1050e0, { r: 0.1, m: 0.2, e: 0x001060, ei: 0.5 }), pearl: LG.m(0xf6f0e8, { r: 0.2, m: 0.1 }),
      rudra: LG.m(0x4a2416, { r: 0.6, s: S.BARK, sc: 40, b: 0.004 }), ash: LG.m(0xf4f0ea, { r: 0.9 }), kum: LG.m(0xc0101a, { r: 0.5, e: 0x400000 }),
      leather: LG.m(0x4a2c1a, { r: 0.7 }), thread: LG.m(0xf8f0d0, { r: 0.8 })
    };
    var root = new THREE.Group(); root.name = 'person';
    var body = grp(root); body.scale.setScalar(sc);
    var hipH = f ? 0.98 : 1.02;
    var hips = grp(body, 0, hipH, 0);
    // pelvis
    mesh(sph(0.17, f ? 1.12 : 1.0, 0.62, 0.72), M.skin, 0, -0.02, 0, hips);
    var spine = grp(hips, 0, 0.06, 0), chest = grp(spine, 0, 0.18, 0);
    // torso: lathe with an elliptic cross section (front-back thinner), waist to shoulders
    var prof = f ? [[0.125, -0.2], [0.118, -0.12], [0.122, -0.02], [0.142, 0.1], [0.158, 0.2], [0.152, 0.28], [0.125, 0.36], [0.06, 0.41]]
      : [[0.15, -0.2], [0.152, -0.1], [0.162, 0.0], [0.188, 0.12], [0.205, 0.22], [0.198, 0.3], [0.165, 0.38], [0.08, 0.44]];
    var tg = LG.lathe(prof, 24); tg.scale(f ? 1.12 : 1.26, 1, f ? 0.78 : 0.74);
    mesh(tg, M.skin, 0, 0, 0, chest);
    // musculature: pectorals, deltoids, the line of the abdomen
    [-1, 1].forEach(function (k) {
      if (!f) { mesh(sph(0.105, 1.05, 0.7, 0.5), M.skin, k * 0.088, 0.19, 0.078, chest, 0.15, 0, 0); mesh(sph(0.06, 0.8, 1.4, 0.5), M.skin, k * 0.06, -0.02, 0.095, chest); }
      mesh(sph(f ? 0.068 : 0.086, 1, 1, 1), M.skin, k * (f ? 0.16 : 0.205), 0.31, 0, chest);
    });
    // neck and head
    var neck = grp(chest, 0, 0.41, 0);
    mesh(LG.lathe([[f ? 0.048 : 0.062, 0], [f ? 0.042 : 0.056, 0.06], [f ? 0.042 : 0.058, 0.1]], 12), M.skin, 0, 0, 0.004, neck);
    var head = grp(neck, 0, 0.1, 0.01);
    mesh(headGeo(f), M.skin, 0, 0.1, 0, head);
    // ears
    [-1, 1].forEach(function (k) { mesh(sph(0.026, 0.4, 1.1, 0.8), M.skin, k * 0.1, 0.1, -0.005, head); });
    // eyes: whites, irises, kohl-lined lids; brows
    [-1, 1].forEach(function (k) {
      var ex = k * 0.038, ey = 0.112, ez = 0.097;
      mesh(sph(0.016, 1.35, 0.72, 0.6), M.eyeW, ex, ey, ez, head);
      mesh(sph(0.0085, 1, 1, 0.6), M.iris, ex, ey, ez + 0.009, head);
      mesh(new THREE.TorusGeometry(0.019, f ? 0.0035 : 0.0025, 4, 16, PI), M.kohl, ex, ey + 0.001, ez + 0.004, head, 0, 0, 0).scale.set(1.2, 0.62, 1);
      var brow = mesh(new THREE.BoxGeometry(0.044, f ? 0.006 : 0.009, 0.008), M.hair, ex + k * 0.004, ey + 0.03, ez + 0.002, head, 0, 0, -k * (f ? 0.14 : 0.06));
      if (f) mesh(new THREE.BoxGeometry(0.008, 0.003, 0.004), M.kohl, ex + k * 0.026, ey + 0.002, ez - 0.002, head, 0, 0, k * 0.4);   // winged liner
    });
    // nose, lips
    var nose = new THREE.ConeGeometry(f ? 0.013 : 0.017, f ? 0.05 : 0.058, 4); nose.rotateX(-0.25);
    mesh(nose, M.skin, 0, 0.083, 0.115, head);
    mesh(sph(0.011, 1.5, 0.6, 0.6), M.skin, 0, 0.06, 0.118, head);
    mesh(sph(f ? 0.018 : 0.02, 1.3, 0.38, 0.5), M.lip, 0, 0.041, 0.106, head);
    mesh(sph(f ? 0.017 : 0.018, 1.2, 0.42, 0.5), M.lip, 0, 0.032, 0.104, head);
    // the marks of a Shiva devotee: three lines of sacred ash and a red bindu
    for (var i = 0; i < 3; i++) mesh(new THREE.BoxGeometry(0.06 - i * 0.004, 0.0035, 0.004), M.ash, 0, 0.155 + i * 0.009, 0.103 - i * 0.002, head, -0.25, 0, 0);
    mesh(sph(0.0055, 1, 1, 0.5), M.kum, 0, 0.165, 0.106, head);
    // hair
    if (!o.child || true) {
      var hairCap = new THREE.SphereGeometry(0.124, 24, 16, 0, PI * 2, 0, PI * 0.58); hairCap.scale(0.9, 1.05, 1.08);
      mesh(hairCap, M.hair, 0, 0.115, -0.006, head, -0.12, 0, 0);
    }
    var braid = [];
    if (f) {
      // parted hair framing the face, a heavy bun-crown and a long braid bound in gold
      [-1, 1].forEach(function (k) { mesh(sph(0.05, 0.6, 1.3, 0.9), M.hair, k * 0.085, 0.07, 0.01, head, 0, 0, k * 0.15); });
      mesh(sph(0.06, 1.2, 1, 1), M.hair, 0, 0.1, -0.11, head);
      var prev = grp(head, 0, 0.06, -0.15);
      for (i = 0; i < 12; i++) {
        var seg = grp(i === 0 ? prev : braid[i - 1], 0, i === 0 ? 0 : -0.075, 0);
        mesh(sph(0.032 - i * 0.0012, 1, 1.4, 0.85), M.hair, 0, -0.035, 0, seg);
        if (i % 3 === 2) mesh(new THREE.TorusGeometry(0.03 - i * 0.001, 0.006, 6, 12), M.gold, 0, -0.06, 0, seg, PI / 2, 0, 0);
        braid.push(seg);
      }
      mesh(new THREE.ConeGeometry(0.022, 0.06, 8), M.gold, 0, -0.09, 0, braid[11], PI, 0, 0);
      mesh(sph(0.015, 1, 1, 1), M.gem, 0, -0.13, 0, braid[11]);
    } else {
      // shoulder-length waves at the back, a full moustache
      for (i = 0; i < 9; i++) { var a = PI * 0.62 + i / 8 * PI * 0.76; mesh(sph(0.04, 0.8, 1.9, 0.8), M.hair, Math.cos(a) * 0.1, 0.0, Math.sin(a) * 0.1 - 0.02, head, 0.2, 0, 0); }
      if (!o.child) {
        [-1, 1].forEach(function (k) { mesh(new THREE.TorusGeometry(0.02, 0.006, 6, 10, PI * 0.8), M.hair, k * 0.016, 0.052, 0.112, head, 0, k > 0 ? 0 : PI, k * 0.3 + PI * 1.05); });
        if (o.beard) mesh(sph(0.07, 1, 0.8, 0.7), M.hair, 0, 0.0, 0.07, head);
      }
    }
    // crowns
    var crown = grp(head, 0, 0.2, 0);
    var ck = o.crown || (hero ? (f ? 'tiara' : 'kirita') : 'none');
    if (ck === 'kirita') {
      // tall tiered gold crown of a king, set with rubies, a lotus finial
      mesh(LG.lathe([[0.112, -0.03], [0.118, 0.0], [0.11, 0.03], [0.102, 0.07], [0.098, 0.12], [0.084, 0.16], [0.07, 0.2], [0.05, 0.25], [0.02, 0.3], [0.03, 0.31], [0.005, 0.36]], 16), M.gold, 0, -0.02, -0.005, crown);
      for (i = 0; i < 4; i++) mesh(new THREE.TorusGeometry(0.11 - i * 0.012, 0.007, 6, 24), M.gold, 0, -0.01 + i * 0.05, -0.005, crown, PI / 2, 0, 0);
      mesh(sph(0.018, 1, 1.2, 0.6), M.gem, 0, 0.03, 0.106, crown);
      mesh(new THREE.ConeGeometry(0.04, 0.09, 4), M.gold, 0, 0.06, 0.1, crown, 0.15, PI / 4, 0);
      for (i = 0; i < 5; i++) { a = -0.6 + i * 0.3; mesh(sph(0.009, 1, 1, 1), i === 2 ? M.gemB : M.gem, Math.sin(a) * 0.105, 0.11, Math.cos(a) * 0.098, crown); }
      [-1, 1].forEach(function (k) { mesh(new THREE.ConeGeometry(0.03, 0.12, 4), M.gold, k * 0.09, 0.04, 0.03, crown, 0, 0, -k * 0.5); });
    } else if (ck === 'tiara') {
      // jewelled tiara: a gold band, a crest of rays, side pendants, maang tikka
      mesh(new THREE.TorusGeometry(0.112, 0.01, 6, 28), M.gold, 0, -0.03, -0.01, crown, PI / 2 - 0.15, 0, 0);
      for (i = 0; i < 9; i++) { a = -0.9 + i * 0.225; var h = 0.05 + (1 - Math.abs(a) / 0.9) * 0.07; mesh(new THREE.ConeGeometry(0.012, h, 4), M.gold, Math.sin(a) * 0.106, -0.02 + h / 2, Math.cos(a) * 0.1 - 0.01, crown, -0.18, 0, -a * 0.4); mesh(sph(0.007, 1, 1, 1), i % 2 ? M.pearl : M.gem, Math.sin(a) * 0.107, -0.02 + h, Math.cos(a) * 0.1 - 0.01, crown); }
      mesh(sph(0.016, 1, 1.2, 0.6), M.gemB, 0, 0.012, 0.104, crown);
      // maang tikka on the parting
      mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.05, 4), M.gold, 0, -0.06, 0.108, head.children[0] ? crown : crown);
      mesh(sph(0.012, 1, 1.3, 0.6), M.gem, 0, -0.04, 0.112, crown);
      // jhumka earrings
      if (!(LG.HEADS && LG.People && LG.People.ready && o.sculpt !== false)) [-1, 1].forEach(function (k) { mesh(new THREE.ConeGeometry(0.014, 0.024, 10, 1, true), M.gold, k * 0.09, 0.05, 0.0, head, PI, 0, 0); mesh(sph(0.005, 1, 1, 1), M.pearl, k * 0.09, 0.034, 0.0, head); });
      // nath (nose ring)
      mesh(new THREE.TorusGeometry(0.012, 0.0015, 4, 16), M.gold, 0.012, 0.068, 0.118, head, 0, PI / 2, 0);
    } else if (ck === 'turban') {
      // a pagri: a long cloth wound crosswise round the head, clear of the brow, pinned with a jewel, one end hanging behind
      var tj = LG.PEOPLE_DATA && LG.PEOPLE_DATA[f ? 'f' : 'm'] && LG.PEOPLE_DATA[f ? 'f' : 'm'].joints, ty = (tj ? tj.headC[1] - tj.head[1] : 0.1) - 0.2, tz = tj ? tj.headC[2] - tj.head[2] - 0.012 : 0;
      var tb = new THREE.SphereGeometry(0.1, 28, 14, 0, PI * 2, 0, PI * 0.52); tb.scale(0.94, 1.02, 1.14); mesh(tb, M.silk2, 0, ty + 0.062, tz, crown, -0.16, 0, 0);
      for (i = 0; i < 9; i++) {
        var tk = i / 8, tl = (i % 2 ? 1 : -1) * (0.30 - tk * 0.12), tr = 0.098 + 0.014 * Math.sin(tk * PI * 0.9) - tk * tk * 0.028, wr = [];
        for (var tq = 0; tq <= 36; tq++) { a = tq / 36 * PI * 2; wr.push([Math.sin(a) * tr * 0.97, Math.sin(a) * tl * 0.1 + Math.cos(a) * 0.016 + Math.sin(a * 3 + i) * 0.0015, Math.cos(a) * tr * 1.14]); }
        mesh(LG.tube(wr, 0.0165 - tk * 0.002, 48, 8), M.silk2, 0, ty + 0.068 + tk * 0.074, tz, crown).scale.y = 1.0;
      }
      mesh(sph(0.036, 1.1, 0.5, 1.1), M.silk2, 0, ty + 0.168, tz - 0.004, crown);
      mesh(sph(0.011, 1, 1.35, 0.6), M.gem, 0, ty + 0.108, tz + 0.142, crown, -0.2, 0, 0); mesh(new THREE.TorusGeometry(0.0135, 0.0028, 8, 20), M.gold, 0, ty + 0.108, tz + 0.139, crown, -0.2, 0, 0).scale.y = 1.3;
      var tt = new THREE.PlaneGeometry(0.07, 0.2, 5, 8), tp = tt.attributes.position; for (i = 0; i < tp.count; i++) tp.setZ(i, Math.sin(tp.getX(i) * 130) * 0.006 + (tp.getY(i) + 0.1) * 0.12); tt.computeVertexNormals(); mesh(tt, M.silk2, 0.03, ty - 0.04, tz - 0.135, crown, 0.05, 0, 0.08);
    } else if (ck === 'circlet') {
      mesh(new THREE.TorusGeometry(0.114, 0.006, 6, 28), M.gold, 0, -0.04, -0.01, crown, PI / 2 - 0.12, 0, 0);
    }
    var scan = !!(LG.HEADS && LG.People && LG.People.ready && o.sculpt !== false && o.kind !== 'b' && o.face !== null);      // a scanned head has its own ears and earrings (lg/people.js)
    if (!f && hero && !scan) [-1, 1].forEach(function (k) { mesh(new THREE.TorusGeometry(0.018, 0.005, 6, 14), M.gold, k * 0.094, 0.06, 0.0, head, 0, PI / 2, 0); mesh(sph(0.008, 1, 1, 1), M.gem, k * 0.094, 0.04, 0.0, head); });   // kundala earrings

    // jewellery on the chest: layered necklaces, the rudraksha mala, the sacred thread. The armoured wear a coat cut to their body instead (lg/armour.js)
    var plated = !!(LG.Armour && LG.PEOPLE_DATA && o.kind !== 'b' && o.sculpt !== false && (hero || o.armour)), plain = !!(LG.Armour && LG.PEOPLE_DATA && o.sculpt !== false && o.kind !== 'b');
    var neckY = 0.34;
    if (!plated && !plain) for (i = 0; i < (hero ? 3 : 1); i++) { var r = (f ? 0.11 : 0.13) + i * 0.022; var nk = new THREE.TorusGeometry(r, 0.0055 + (i === 2 ? 0.003 : 0), 6, 30, PI * 1.25); var nm = mesh(nk, i === 2 ? M.pearl : M.gold, 0, neckY - i * 0.035, 0.02, chest, PI / 2 + 0.55, 0, -PI * 0.125 - PI / 2 + PI); nm.rotation.set(-0.9 - i * 0.08, 0, PI * 1.375); nm.userData.neckwear = 1; }
    if (!plain) mesh(sph(0.022, 1, 1.4, 0.5), M.gem, 0, neckY - 0.13, f ? 0.11 : 0.142, chest);
    // rudraksha mala: beads in a long loop
    if (!plain) for (i = 0; i < 26; i++) { a = i / 26 * PI * 2; var rx = Math.sin(a) * (f ? 0.105 : 0.125), ry = neckY - 0.06 - (1 - Math.cos(a)) * 0.09, rz = Math.cos(a) * 0.07 + (Math.cos(a) > 0 ? (f ? 0.07 : 0.1) : 0) * Math.cos(a); mesh(sph(0.0085, 1, 1, 1), M.rudra, rx, ry, rz, chest); }
    if (!f && !plated && !plain && !o.vest) { var th = LG.tube([[0.19, 0.33, 0.05], [0.05, 0.18, 0.15], [-0.12, 0.0, 0.12], [-0.17, -0.18, 0.02]], 0.0035, 20, 4); mesh(th, M.thread, 0, 0, 0, chest).userData.neckwear = 1; }
    // armour: gold shoulder plates for both; the King's plated belt, the Queen's breastplate
    var shoulderL = grp(chest, 0.2 * (f ? 0.8 : 1), 0.31, 0), shoulderR = grp(chest, -0.2 * (f ? 0.8 : 1), 0.31, 0);
    if ((hero || o.armour) && !plated) {
      [shoulderL, shoulderR].forEach(function (s2, k) {
        var sgn = k ? -1 : 1, pl = new THREE.SphereGeometry(f ? 0.085 : 0.105, 16, 10, 0, PI * 2, 0, PI * 0.5); pl.scale(1.05, 0.75, 1);
        mesh(pl, M.armour, sgn * 0.012, 0.01, 0, s2, 0, 0, -sgn * 0.45);
        mesh(new THREE.TorusGeometry(f ? 0.08 : 0.098, 0.007, 6, 22), M.gold, sgn * 0.012, 0.0, 0, s2, PI / 2, -sgn * 0.45, 0);
        mesh(sph(0.012, 1, 1, 0.6), M.gem, sgn * 0.03, 0.055, 0.03, s2);
      });
    }
    if (plain) { /* no ready-made breastplate or belt */ } else if (f) {
      // breastplate (kavacha) over a silk choli
      var bp = LG.lathe([[0.135, -0.04], [0.15, 0.06], [0.16, 0.16], [0.152, 0.24], [0.13, 0.31], [0.07, 0.36]], 22); bp.scale(1.16, 1, 0.84);
      mesh(bp, M.armour, 0, 0.02, 0, chest);
      [-1, 1].forEach(function (k) { mesh(sph(0.07, 1, 0.85, 0.65), M.armour, k * 0.068, 0.17, 0.085, chest); mesh(new THREE.TorusGeometry(0.05, 0.005, 6, 16), M.gold, k * 0.068, 0.17, 0.122, chest); mesh(sph(0.012, 1, 1, 0.6), M.gemB, k * 0.068, 0.17, 0.128, chest); });
      for (i = 0; i < 3; i++) mesh(new THREE.TorusGeometry(0.138 - i * 0.002, 0.004, 4, 30), M.gold, 0, -0.03 + i * 0.012, 0, chest, PI / 2, 0, 0).scale.set(1.16, 0.84, 1);
      // jewelled waist chain (kamarbandh) over the bare midriff
      var kb = mesh(new THREE.TorusGeometry(0.15, 0.007, 6, 32), M.gold, 0, -0.17, 0, chest, PI / 2, 0, 0); kb.scale.set(1.12, 0.8, 1);
    } else {
      // the King's broad gold belt with a lion buckle
      var belt = mesh(new THREE.CylinderGeometry(0.168, 0.17, 0.07, 24, 1, true), M.armour, 0, -0.17, 0, chest); belt.scale.set(1.24, 1, 0.78);
      mesh(sph(0.04, 1.2, 1, 0.5), M.gold, 0, -0.17, 0.13, chest); mesh(sph(0.014, 1, 1, 0.6), M.gem, 0, -0.17, 0.148, chest);
      if (hero) { var plate = LG.lathe([[0.15, 0.04], [0.19, 0.14], [0.2, 0.22], [0.17, 0.3]], 22, PI * 0.5); plate.rotateY(PI * 0.25); plate.scale(1.27, 1, 0.76); }
    }
    // arms: shoulder -> elbow -> wrist, tapered with a bicep swell
    function arm(sh, k) {
      var upper = grp(sh, 0, -0.02, 0);
      var ua = f ? [[0.045, 0], [0.052, 0.18], [0.044, 0.5], [0.036, 0.92], [0.033, 1]] : [[0.06, 0], [0.068, 0.22], [0.06, 0.52], [0.046, 0.9], [0.042, 1]];
      mesh(limbG(f ? 0.28 : 0.3, ua, 12), M.skin, 0, 0, 0, upper);
      // armlet (bajuband)
      mesh(new THREE.TorusGeometry(f ? 0.048 : 0.063, 0.009, 6, 18), M.gold, 0, -0.1, 0, upper, PI / 2, 0, 0);
      mesh(new THREE.ConeGeometry(0.02, 0.04, 4), M.gold, k * (f ? 0.048 : 0.062), -0.09, 0, upper, 0, 0, -k * PI / 2);
      var fore = grp(upper, 0, f ? -0.28 : -0.3, 0);
      mesh(limbG(f ? 0.25 : 0.27, f ? [[0.034, 0], [0.038, 0.2], [0.03, 0.7], [0.024, 1]] : [[0.044, 0], [0.05, 0.22], [0.038, 0.72], [0.031, 1]], 12), M.skin, 0, 0, 0, fore);
      // bangles / bracer
      if (f) { for (i = 0; i < 4; i++) mesh(new THREE.TorusGeometry(0.03, 0.004, 4, 14), i % 2 ? M.gold : M.gem, 0, -0.2 - i * 0.012, 0, fore, PI / 2, 0, 0); }
      else mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.1, 14, 1, true), M.armour, 0, -0.2, 0, fore);
      var hand = grp(fore, 0, f ? -0.25 : -0.27, 0);
      mesh(new THREE.BoxGeometry(f ? 0.05 : 0.06, 0.07, 0.025), M.skin, 0, -0.035, 0.005, hand);
      for (var j = 0; j < 4; j++) mesh(new THREE.BoxGeometry(0.011, 0.05, 0.014), M.skin, (j - 1.5) * (f ? 0.012 : 0.015), -0.085, 0.012, hand, 0.5, 0, 0);
      mesh(new THREE.BoxGeometry(0.014, 0.04, 0.016), M.skin, k * 0.03, -0.03, 0.02, hand, 0.3, 0, -k * 0.6);
      var sock = grp(hand, 0, -0.07, 0.02);
      return { upper: upper, fore: fore, hand: hand, sock: sock };
    }
    var AL = arm(shoulderL, 1), AR = arm(shoulderR, -1);
    // legs: hip -> knee -> ankle
    function leg(k) {
      var thigh = grp(hips, k * (f ? 0.092 : 0.098), -0.04, 0);
      mesh(limbG(0.46, f ? [[0.078, 0], [0.074, 0.25], [0.056, 0.8], [0.046, 1]] : [[0.088, 0], [0.084, 0.25], [0.064, 0.8], [0.052, 1]], 12), M.skin, 0, 0, 0, thigh);
      var shin = grp(thigh, 0, -0.46, 0);
      mesh(limbG(0.46, f ? [[0.046, 0], [0.05, 0.25], [0.034, 0.85], [0.03, 1]] : [[0.052, 0], [0.058, 0.25], [0.04, 0.85], [0.035, 1]], 12), M.skin, 0, 0, 0, shin);
      // gold greave (King) / anklets (both)
      if (!f && hero) mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.24, 14, 1, true), M.armour, 0, -0.26, 0.004, shin);
      mesh(new THREE.TorusGeometry(0.035, 0.006, 4, 16), M.gold, 0, -0.43, 0, shin, PI / 2, 0, 0);
      var foot = grp(shin, 0, -0.46, 0);
      var fg = new THREE.BoxGeometry(f ? 0.07 : 0.08, 0.05, f ? 0.21 : 0.24); fg.translate(0, -0.035, 0.05);
      mesh(fg, M.skin, 0, 0, 0, foot);
      mesh(new THREE.BoxGeometry(f ? 0.074 : 0.086, 0.014, f ? 0.22 : 0.25), M.leather, 0, -0.064, 0.05, foot);
      return { thigh: thigh, shin: shin, foot: foot };
    }
    var LL = leg(1), LR = leg(-1);
    // garments
    var cloth = [], woven = hero && o.sculpt !== false;      // the gods of the creation keep their own dress
    if (f) {
      // kachhe-drape warrior saree: pleated front fall, wrapped trousers over each leg, a flowing pallu
      [LL, LR].forEach(function (L) {
        mesh(limbG(0.47, [[0.096, 0], [0.09, 0.4], [0.07, 0.9], [0.064, 1]], 14), M.silk, 0, 0.02, 0, L.thigh);
        mesh(limbG(0.33, [[0.07, 0], [0.066, 0.6], [0.056, 1]], 14), M.silk, 0, 0.0, 0, L.shin);
        mesh(new THREE.TorusGeometry(0.058, 0.006, 4, 16), M.gold, 0, -0.33, 0, L.shin, PI / 2, 0, 0);
      });
      mesh(LG.lathe([[0.16, 0.02], [0.18, -0.06], [0.185, -0.14]], 22), M.silk, 0, 0, 0, hips).scale.set(1.12, 1, 0.82);
      var pleat = grp(hips, 0, -0.06, 0.13);
      var pg = new THREE.PlaneGeometry(0.16, 0.6, 6, 6); pg.translate(0, -0.3, 0);
      var pp = pg.attributes.position; for (i = 0; i < pp.count; i++) pp.setZ(i, Math.sin(pp.getX(i) * 120) * 0.008);
      pg.computeVertexNormals(); mesh(pg, M.silk2, 0, 0, 0, pleat); cloth.push({ g: pleat, k: 0.6 });
      // the pallu: over the left shoulder, streaming behind
      var pal = []; var pbase = hero ? grp(chest, 0.1, 0.3, -0.06) : grp(chest, 0.075, 0.29, -0.118);
      for (i = 0; i < 6; i++) { var fall = [0, 0, -0.018, -0.044, -0.026, 0.01], ps = grp(i ? pal[i - 1] : pbase, 0, i ? -0.13 : 0, hero ? (i ? -0.01 : 0) : i ? fall[i - 1] : 0); var pgg = hero ? new THREE.PlaneGeometry(0.22 - i * 0.012, 0.14) : new THREE.PlaneGeometry(0.17, 0.13, 8, 1); pgg.translate(0, -0.065, 0); if (!hero) { var pq = pgg.attributes.position; for (var pj = 0; pj < pq.count; pj++) pq.setZ(pj, Math.sin(pq.getX(pj) * 95) * 0.007 + pq.getX(pj) * pq.getX(pj) * 1.2 - pq.getY(pj) / 0.13 * fall[i]); pgg.computeVertexNormals(); } if (!woven) mesh(pgg, M.silk2, 0, 0, 0, ps); if (i === 5 && !woven) mesh(new THREE.BoxGeometry(0.2, 0.02, 0.006), M.gold, 0, -0.13, 0, ps); pal.push(ps); }
      cloth.push({ chain: pal, k: 1, sheet: woven ? weave(pal, 0.13, 0.2, 0.17, M.silk2, M.zari, 0.008, 0.1) : null });
    } else {
      // dhoti: silk wrap over each thigh with a pleated front fall and a gold zari border; a saffron uttariya
      [LL, LR].forEach(function (L) {
        mesh(limbG(0.5, [[0.105, 0], [0.104, 0.4], [0.088, 0.85], [0.084, 1]], 14), M.silk, 0, 0.04, 0, L.thigh);
        mesh(limbG(0.16, [[0.084, 0], [0.074, 1]], 14), M.silk, 0, 0.0, 0, L.shin);
        mesh(new THREE.TorusGeometry(0.076, 0.009, 4, 18), M.gold, 0, -0.16, 0, L.shin, PI / 2, 0, 0);
      });
      mesh(LG.lathe([[0.19, 0.02], [0.2, -0.06], [0.205, -0.14]], 22), M.silk, 0, 0, 0, hips).scale.set(1.08, 1, 0.82);
      var fold = grp(hips, 0, -0.06, 0.14);
      var fgg = new THREE.PlaneGeometry(0.14, 0.62, 6, 6); fgg.translate(0, -0.31, 0);
      var fp = fgg.attributes.position; for (i = 0; i < fp.count; i++) fp.setZ(i, Math.sin(fp.getX(i) * 110) * 0.009);
      fgg.computeVertexNormals(); mesh(fgg, M.silk2, 0, 0, 0, fold); mesh(new THREE.BoxGeometry(0.15, 0.03, 0.01), M.gold, 0, -0.6, 0.004, fold); cloth.push({ g: fold, k: 0.6 });
      // uttariya: a scarf over both shoulders, ends streaming behind
      if (hero || o.scarf) [-1, 1].forEach(function (k) {
        var ch = [], base = grp(chest, k * 0.16, 0.36, -0.05);
        for (i = 0; i < 7; i++) { var cs = grp(i ? ch[i - 1] : base, 0, i ? -0.12 : 0, i ? -0.012 : 0); var cg = new THREE.PlaneGeometry(0.11, 0.13); cg.translate(0, -0.06, 0); if (!woven) mesh(cg, M.silk2, 0, 0, 0, cs); ch.push(cs); }
        cloth.push({ chain: ch, k: 1, side: k, sheet: woven ? weave(ch, 0.12, 0.09, 0.13, M.silk2, M.zari, 0.006) : null });
      });
    }
    // a royal back sash / cape for the hero: the Queen gets a short gold-edged mantle, the King a deep cape
    if (hero) {
      var cape = [], cb = grp(chest, 0, 0.36, -0.1);
      for (i = 0; i < 7; i++) { var cs2 = grp(i ? cape[i - 1] : cb, 0, i ? -0.15 : 0, 0); var w = (f ? 0.3 : 0.42) + i * 0.025; var cgg = new THREE.PlaneGeometry(w, 0.16, 4, 1); cgg.translate(0, -0.075, 0); var cp = cgg.attributes.position; for (var q = 0; q < cp.count; q++) cp.setZ(q, -Math.pow(cp.getX(q) / w * 2, 2) * 0.03); cgg.computeVertexNormals(); if (!woven) mesh(cgg, f ? M.silk2 : M.silk, 0, 0, 0, cs2); if (i === 6 && !woven) mesh(new THREE.BoxGeometry(w, 0.025, 0.008), M.gold, 0, -0.15, 0, cs2); cape.push(cs2); }
      if (f) cape.slice(5).forEach(function (c) { c.visible = false; });
      cloth.push({ chain: cape, k: 1.2, cape: true, sheet: woven ? weave(f ? cape.slice(0, 5) : cape, 0.15, f ? 0.3 : 0.4, f ? 0.42 : 0.62, f ? M.silk2 : M.mantle, M.zari, f ? 0.009 : 0.014, 0.115) : null });
    }
    // children wear simple silk; everyone else may hold a staff or nothing
    var J = { root: root, body: body, hips: hips, spine: spine, chest: chest, neck: neck, head: head, crown: crown,
      shL: shoulderL, shR: shoulderR, armL: AL, armR: AR, legL: LL, legR: LR, braid: braid, cloth: cloth,
      hand: AR.sock, handL: AL.sock, M: M, female: f, scale: sc, hipH: hipH * sc };
    var person = new Person(J);
    // the sculpted body (lg/people.js): a skinned, anatomically modelled figure replaces the primitive one
    if (LG.People && LG.People.ready && o.sculpt !== false) LG.People.dress(person, { kind: o.kind, warpaint: o.warpaint, glowEyes: o.glowEyes, cloth: o.cloth, stubble: o.beard ? 0.8 : null, face: o.face !== undefined ? o.face : hero ? (f ? 'queen' : 'king') : f ? 'f1' : o.beard ? 'm2' : 'm3', cap: o.cap || ck === 'kirita' || ck === 'turban', faceMark: o.mark === undefined ? (f ? 2 : hero ? 1 : 0) : o.mark, vest: plated ? 2 : f ? 1 : o.vest || 0, vestColor: P.silk2 });
    if (plated && person.sculpted) {
      var suit = hero ? { base: M.armour, plate: M.gold, trim: M.gold, gem: f ? M.gemB : M.gem, royal: true, cloth: P.silk } : { plate: M.armour, trim: M.gold, cloth: P.silk2 };
      LG.Armour.coat(person, suit); LG.Armour.pauldrons(person, suit); if (hero) LG.Armour.mala(person, M.rudra);
    }
    else if (plain && person.sculpted && !o.bare) { LG.Armour.necklace(person, M.gold, M.gem); if (!f && !o.vest) LG.Armour.thread(person, M.thread); }
    if (plain && ck === 'tiara') crown.scale.set(0.8, 1, 0.94); else if (plain && ck === 'kirita') { crown.scale.set(0.88, 0.96, 1.0); crown.position.y -= 0.022; }
    // buttons and beads thinner than one dot of the sun's shadow picture cast nothing it could show
    root.traverse(function (m) { if (m.isMesh) { var g = m.geometry; if (!m.isSkinnedMesh && !g.boundingSphere) g.computeBoundingSphere(); m.castShadow = m.isSkinnedMesh || g.boundingSphere.radius * m.scale.x > 0.028; } });
    // a soft divine glow for Indra's child: a warm rim light that follows the hero
    if (hero) { var aura = new THREE.PointLight(0xffd49a, 0.0, 6, 2); aura.position.set(0, 1.6, 0.8); root.add(aura); person.aura = aura; }
    return person;
  };

  /* ---------------------------------------------------------------- animation */
  function Person(J) { Object.assign(this, J); this.t = 0; this.phase = 0; this.blend = {}; this.cur = {}; this.weaponKind = 'none'; this.swing = 0; this.prevYaw = 0; this.vel = new V3(); this._wp = new V3(); this._lp = null; }
  var JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'shR', 'uaL', 'uaR', 'faL', 'faR', 'hdL', 'hdR', 'thL', 'thR', 'snL', 'snR', 'ftL', 'ftR'];
  function T() { var o = {}; for (var i = 0; i < JOINTS.length; i++) o[JOINTS[i]] = [0, 0, 0]; o.y = 0; o.lean = 0; return o; }
  function set(o, j, x, y, z) { o[j][0] = x; o[j][1] = y || 0; o[j][2] = z || 0; }

  /* the pose library. Each returns a target pose for time t, phase p (walk cycle), extra o */
  var POSES = {
    idle: function (P, t, o) {
      var b = Math.sin(t * 1.6), f = P.female;
      set(P.tg, 'spine', 0.02 + b * 0.01, 0, 0); set(P.tg, 'chest', -0.04 - b * 0.015, 0, 0);
      set(P.tg, 'head', Math.sin(t * 0.37) * 0.04, Math.sin(t * 0.23) * 0.15, 0);
      set(P.tg, 'uaL', 0.05, 0, f ? 0.12 : 0.2); set(P.tg, 'uaR', 0.05, 0, f ? -0.12 : -0.2);
      set(P.tg, 'faL', -0.25, 0, 0); set(P.tg, 'faR', -0.25, 0, 0);
      set(P.tg, 'thL', 0, 0, f ? 0.02 : 0.05); set(P.tg, 'thR', 0, 0, f ? -0.02 : -0.05);
      if (f) { set(P.tg, 'hips', 0, 0.06, 0.04); set(P.tg, 'thR', -0.05, 0, -0.04); set(P.tg, 'snR', 0.1, 0, 0); }
      P.tg.y = b * 0.004;
    },
    walk: function (P, t, o) {
      var p = P.phase, s = Math.sin(p), c = Math.cos(p), a = o.amp || 1, run = o.run || 0, f = P.female;
      var str = 0.5 + run * 0.35;
      set(P.tg, 'hips', 0, s * 0.08 * a, (f ? -s * 0.06 : 0) * a); set(P.tg, 'spine', 0.04 + run * 0.12, -s * 0.12 * a, 0); set(P.tg, 'chest', -0.02 + run * 0.06, -s * 0.1 * a, 0);
      set(P.tg, 'head', -run * 0.12, s * 0.05, 0);
      set(P.tg, 'thL', -s * str * a, 0, 0.02); set(P.tg, 'thR', s * str * a, 0, -0.02);
      set(P.tg, 'snL', Math.max(0, c) * (0.6 + run * 0.7) * a + 0.08, 0, 0); set(P.tg, 'snR', Math.max(0, -c) * (0.6 + run * 0.7) * a + 0.08, 0, 0);
      set(P.tg, 'ftL', s * 0.2 * a, 0, 0); set(P.tg, 'ftR', -s * 0.2 * a, 0, 0);
      var arm = (0.42 + run * 0.4) * a;
      set(P.tg, 'uaL', s * arm, 0, 0.12); set(P.tg, 'uaR', -s * arm, 0, -0.12);
      set(P.tg, 'faL', -0.35 - run * 0.9 - Math.max(0, s) * 0.3, 0, 0); set(P.tg, 'faR', -0.35 - run * 0.9 - Math.max(0, -s) * 0.3, 0, 0);
      P.tg.y = Math.abs(c) * (0.03 + run * 0.05) * a - run * 0.04;
      P.tg.lean = run * 0.14;
    },
    sprint: function (P, t, o) {
      // Divine Stride: a long, low, gliding run with arms swept back, wind at the heels
      POSES.walk(P, t, { amp: 1.15, run: 1 });
      set(P.tg, 'uaL', 0.9, 0, 0.35); set(P.tg, 'uaR', 0.9, 0, -0.35); set(P.tg, 'faL', -0.2, 0, 0); set(P.tg, 'faR', -0.2, 0, 0);
      set(P.tg, 'spine', 0.35, 0, 0); P.tg.lean = 0.25;
    },
    jump: function (P, t, o) {
      set(P.tg, 'thL', -0.9, 0, 0.05); set(P.tg, 'snL', 1.3, 0, 0); set(P.tg, 'thR', -0.3, 0, -0.05); set(P.tg, 'snR', 0.6, 0, 0);
      set(P.tg, 'uaL', -0.6, 0, 0.6); set(P.tg, 'uaR', -0.6, 0, -0.6); set(P.tg, 'faL', -0.5, 0, 0); set(P.tg, 'faR', -0.5, 0, 0); set(P.tg, 'spine', 0.15, 0, 0);
    },
    swim: function (P, t, o) {
      var s = Math.sin(t * 3);
      set(P.tg, 'spine', 1.1, 0, 0); set(P.tg, 'head', -0.9, 0, 0);
      set(P.tg, 'uaL', -2.6 + s * 0.8, 0, 0.3); set(P.tg, 'uaR', -2.6 - s * 0.8, 0, -0.3);
      set(P.tg, 'thL', 0.2 + s * 0.4, 0, 0); set(P.tg, 'thR', 0.2 - s * 0.4, 0, 0); set(P.tg, 'snL', 0.4, 0, 0); set(P.tg, 'snR', 0.4, 0, 0);
      P.tg.y = -0.55;
    },
    block: function (P, t, o) {
      // on guard: side on, knees bent, the blade across the body (or held back behind a raised shield)
      var b = Math.sin(t * 2.1), c = Math.sin(t * 1.3 + 1);
      POSES.idle(P, t, o);
      set(P.tg, 'hips', 0, 0.3, 0); set(P.tg, 'spine', 0.1 + b * 0.012, 0.12, 0); set(P.tg, 'chest', 0.04 - b * 0.015, 0.1, 0); set(P.tg, 'head', 0.02, -0.46, 0);
      set(P.tg, 'thL', -0.5 - c * 0.02, -0.12, 0.12); set(P.tg, 'snL', 0.62 + c * 0.03, 0, 0); set(P.tg, 'ftL', -0.1, 0, 0); set(P.tg, 'thR', 0.12, -0.35, -0.2); set(P.tg, 'snR', 0.5 + c * 0.03, 0, 0); set(P.tg, 'ftR', -0.3, 0, 0);
      if (P.shielded) {
        set(P.tg, 'uaL', -0.33, -0.05, -0.5); set(P.tg, 'faL', -0.63 + b * 0.02, 0, 0); set(P.tg, 'hdL', -0.03, 0, -0.02);
        set(P.tg, 'uaR', 0.67, -0.45, 0.03); set(P.tg, 'faR', -1.01 - b * 0.03, -0.08, 0); set(P.tg, 'hdR', -0.5, 0, 0);
      } else {
        set(P.tg, 'uaR', 0.21 + b * 0.02, -0.06, -0.23); set(P.tg, 'faR', -1.32 - b * 0.03, 0.03, 0); set(P.tg, 'hdR', -0.13, 0, 0.04);
        set(P.tg, 'uaL', -0.3, 0.1, 0.1); set(P.tg, 'faL', -1.0 + b * 0.03, 0, 0); set(P.tg, 'hdL', 0.2, 0, 0);
      }
      P.tg.y = -0.075 + b * 0.004;
    },
    dodge: function (P, t, o) {
      var k = o.k || 0;  // 0..1 through the roll
      set(P.tg, 'spine', 1.4 * Math.sin(k * PI), 0, 0); set(P.tg, 'head', 0.8 * Math.sin(k * PI), 0, 0);
      set(P.tg, 'thL', -1.8 * Math.sin(k * PI), 0, 0); set(P.tg, 'thR', -1.6 * Math.sin(k * PI), 0, 0); set(P.tg, 'snL', 2.0 * Math.sin(k * PI), 0, 0); set(P.tg, 'snR', 2.0 * Math.sin(k * PI), 0, 0);
      set(P.tg, 'uaL', -1.5, 0, 0.3); set(P.tg, 'uaR', -1.5, 0, -0.3);
      P.tg.roll = k * PI * 2; P.tg.y = -0.45 * Math.sin(k * PI);
    },
    cast: function (P, t, o) {
      // invoking an astra: weapon raised to the sky, feet planted wide, chest open
      var k = LG.easeOut(o.k == null ? 1 : o.k);
      set(P.tg, 'thL', -0.3, 0, 0.25); set(P.tg, 'thR', 0.2, 0, -0.25); set(P.tg, 'snL', 0.3, 0, 0); set(P.tg, 'snR', 0.1, 0, 0);
      set(P.tg, 'uaR', -2.9 * k, 0, -0.15); set(P.tg, 'faR', -0.1, 0, 0); set(P.tg, 'uaL', -0.6 * k, 0, 0.9 * k); set(P.tg, 'faL', -0.4, 0, 0);
      set(P.tg, 'spine', -0.18 * k, 0, 0); set(P.tg, 'chest', -0.12 * k, 0, 0); set(P.tg, 'head', -0.4 * k, 0, 0); P.tg.y = -0.05 * k;
    },
    pray: function (P, t, o) {
      // standing namaskara: palms together at the heart, head bowed
      POSES.idle(P, t, o);
      set(P.tg, 'uaL', -0.55, 0, 0.35); set(P.tg, 'uaR', -0.55, 0, -0.35); set(P.tg, 'faL', -1.5, -0.6, -0.4); set(P.tg, 'faR', -1.5, 0.6, 0.4);
      set(P.tg, 'head', 0.35, 0, 0); set(P.tg, 'spine', 0.08, 0, 0);
    },
    kneel: function (P, t, o) {
      set(P.tg, 'thL', -1.5, 0, 0.1); set(P.tg, 'snL', 1.55, 0, 0); set(P.tg, 'thR', 0.15, 0, -0.1); set(P.tg, 'snR', 1.9, 0, 0); set(P.tg, 'ftR', -0.6, 0, 0);
      set(P.tg, 'uaL', -0.55, 0, 0.35); set(P.tg, 'uaR', -0.55, 0, -0.35); set(P.tg, 'faL', -1.5, -0.6, -0.4); set(P.tg, 'faR', -1.5, 0.6, 0.4);
      set(P.tg, 'head', 0.4, 0, 0); set(P.tg, 'spine', 0.15, 0, 0); P.tg.y = -0.48;
    },
    sit: function (P, t, o) {
      set(P.tg, 'thL', -1.5, 0, 0.15); set(P.tg, 'thR', -1.5, 0, -0.15); set(P.tg, 'snL', 1.5, 0, 0); set(P.tg, 'snR', 1.5, 0, 0);
      set(P.tg, 'uaL', -0.3, 0, 0.3); set(P.tg, 'uaR', -0.3, 0, -0.3); set(P.tg, 'faL', -1.0, 0, 0); set(P.tg, 'faR', -1.0, 0, 0); set(P.tg, 'head', Math.sin(t * 0.4) * 0.05, Math.sin(t * 0.3) * 0.2, 0);
      P.tg.y = -0.45;
    },
    /* daily work: hoeing the beds, sweeping, walking with a water pot on the head */
    hoe: function (P, t, o) {
      POSES.idle(P, t, o); var k = 0.5 - 0.5 * Math.cos(t * 2.4);
      set(P.tg, 'spine', 0.3 + k * 0.22, 0, 0); set(P.tg, 'chest', 0.16 + k * 0.12, 0, 0); set(P.tg, 'head', 0.1, 0, 0);
      set(P.tg, 'thL', -0.5, 0, 0.12); set(P.tg, 'snL', 0.42, 0, 0); set(P.tg, 'thR', 0.05, 0, -0.1); set(P.tg, 'snR', 0.2, 0, 0);
      set(P.tg, 'uaR', -1.5 + k * 0.75, 0, -0.1); set(P.tg, 'faR', -0.95 + k * 0.5, 0, 0); set(P.tg, 'uaL', -1.25 + k * 0.7, 0, 0.05); set(P.tg, 'faL', -0.9 + k * 0.45, 0, 0); P.tg.y = -0.05;
    },
    sweep: function (P, t, o) {
      POSES.idle(P, t, o); var k = Math.sin(t * 2.4);
      set(P.tg, 'spine', 0.34, k * 0.2, 0); set(P.tg, 'chest', 0.16, k * 0.2, 0); set(P.tg, 'head', 0.15, -k * 0.2, 0);
      set(P.tg, 'uaR', -0.75, 0, -0.25 - k * 0.22); set(P.tg, 'faR', -0.55, 0, 0); set(P.tg, 'uaL', -1.0, 0, 0.1 - k * 0.2); set(P.tg, 'faL', -0.95, 0, 0);
    },
    carry: function (P, t, o) {
      POSES.walk(P, t, o); set(P.tg, 'uaR', -2.5, 0, -0.42); set(P.tg, 'faR', -0.95, 0, 0.35); set(P.tg, 'head', 0, 0, 0); set(P.tg, 'chest', -0.03, 0, 0);
    },
    talk: function (P, t, o) {
      POSES.idle(P, t, o);
      set(P.tg, 'uaR', -0.4 + Math.sin(t * 2.2) * 0.2, 0, -0.3); set(P.tg, 'faR', -1.1 + Math.sin(t * 3.1) * 0.2, 0, 0);
      set(P.tg, 'head', Math.sin(t * 2.7) * 0.06, Math.sin(t * 0.8) * 0.1, 0);
    },
    hit: function (P, t, o) { POSES.idle(P, t, o); set(P.tg, 'spine', -0.35, 0.3, 0); set(P.tg, 'head', -0.3, 0, 0); set(P.tg, 'uaL', -0.6, 0, 0.7); set(P.tg, 'uaR', -0.6, 0, -0.7); P.tg.y = -0.04; },
    dead: function (P, t, o) { set(P.tg, 'thL', -1.4, 0, 0.1); set(P.tg, 'snL', 1.6, 0, 0); set(P.tg, 'thR', -1.4, 0, -0.1); set(P.tg, 'snR', 1.6, 0, 0); set(P.tg, 'spine', 0.6, 0, 0); set(P.tg, 'head', 0.6, 0, 0); set(P.tg, 'uaL', 0.2, 0, 0.2); set(P.tg, 'uaR', 0.2, 0, -0.2); P.tg.y = -0.55; },
    victory: function (P, t, o) { POSES.idle(P, t, o); set(P.tg, 'uaR', -2.9, 0, -0.2); set(P.tg, 'faR', -0.2, 0, 0); set(P.tg, 'uaL', 0.2, 0, 0.5); set(P.tg, 'faL', -1.6, 0, 0); set(P.tg, 'head', -0.25, 0, 0); set(P.tg, 'chest', -0.1, 0, 0); },
    aim: function (P, t, o) {
      // bow drawn: left arm extended, right hand at the cheek
      set(P.tg, 'thL', -0.2, 0, 0.2); set(P.tg, 'thR', 0.15, 0, -0.2); set(P.tg, 'snL', 0.2, 0, 0); set(P.tg, 'snR', 0.1, 0, 0);
      set(P.tg, 'spine', 0.0, -0.9, 0); set(P.tg, 'head', 0, 0.85, 0);
      set(P.tg, 'uaL', -1.55, 0.9, 0.0); set(P.tg, 'faL', 0, 0, 0); set(P.tg, 'uaR', -1.5, -0.6, 0); set(P.tg, 'faR', -2.0 * (o.draw == null ? 1 : o.draw), 0, 0);
    },
    attack: function (P, t, o) { var mv = o.move; if (mv) mv(P, o.k, o); }
  };
  LG.POSES = POSES;

  /* attack animations per weapon class. k 0..1. Each fills P.tg */
  var SWINGS = {
    // a sword or a mace: wind up high, cut across
    slash1: function (P, k) { var w = LG.ease(LG.clamp(k / 0.3, 0, 1)), s = LG.easeOut(LG.clamp((k - 0.3) / 0.35, 0, 1));
      set(P.tg, 'thL', -0.45, 0, 0.18); set(P.tg, 'thR', 0.3, 0, -0.18); set(P.tg, 'snL', 0.4, 0, 0); set(P.tg, 'snR', 0.25, 0, 0);
      set(P.tg, 'spine', 0.1, 0.7 * w - 1.4 * s, 0); set(P.tg, 'uaR', -2.2 * w + 0.9 * s - 0.4, 0.3 - 0.8 * s, -1.0 * w + 0.6 * s); set(P.tg, 'faR', -0.8 * w + 0.4 * s, 0, 0);
      set(P.tg, 'uaL', -0.4, 0, 0.6); set(P.tg, 'faL', -1.2, 0, 0); P.tg.y = -0.08; },
    slash2: function (P, k) { var w = LG.ease(LG.clamp(k / 0.28, 0, 1)), s = LG.easeOut(LG.clamp((k - 0.28) / 0.35, 0, 1));
      set(P.tg, 'thL', 0.25, 0, 0.18); set(P.tg, 'thR', -0.45, 0, -0.18); set(P.tg, 'snL', 0.25, 0, 0); set(P.tg, 'snR', 0.45, 0, 0);
      set(P.tg, 'spine', 0.1, -0.8 * w + 1.3 * s, 0); set(P.tg, 'uaR', -1.4 - 0.3 * w + 0.4 * s, -0.9 * w + 1.4 * s, 0.4 * w - 0.6 * s); set(P.tg, 'faR', -0.6, 0, 0);
      set(P.tg, 'uaL', -0.3, 0, 0.7); set(P.tg, 'faL', -1.0, 0, 0); P.tg.y = -0.1; },
    smash: function (P, k) { var w = LG.ease(LG.clamp(k / 0.4, 0, 1)), s = LG.easeIn(LG.clamp((k - 0.4) / 0.2, 0, 1));
      set(P.tg, 'thL', -0.55 * s, 0, 0.25); set(P.tg, 'thR', 0.35 * s, 0, -0.25); set(P.tg, 'snL', 0.6 * s, 0, 0); set(P.tg, 'snR', 0.4, 0, 0);
      set(P.tg, 'spine', -0.3 * w + 0.8 * s, 0, 0); set(P.tg, 'chest', -0.2 * w + 0.3 * s, 0, 0);
      set(P.tg, 'uaR', -3.0 * w + 2.0 * s, 0, -0.2); set(P.tg, 'uaL', -3.0 * w + 2.0 * s, 0, 0.2); set(P.tg, 'faR', -0.4 * w, 0, 0); set(P.tg, 'faL', -0.4 * w - 0.6, 0, 0);
      P.tg.y = -0.22 * s; },
    thrust: function (P, k) { var w = LG.ease(LG.clamp(k / 0.3, 0, 1)), s = LG.easeOut(LG.clamp((k - 0.3) / 0.25, 0, 1));
      set(P.tg, 'thL', -0.6 * s - 0.2, 0, 0.15); set(P.tg, 'thR', 0.45 * s, 0, -0.15); set(P.tg, 'snL', 0.5, 0, 0); set(P.tg, 'snR', 0.2, 0, 0);
      set(P.tg, 'spine', 0.2 * s, 0.6 * w - 0.6 * s, 0); set(P.tg, 'uaR', -0.9 - 0.6 * s, 0.4 * w - 0.4 * s, -0.2); set(P.tg, 'faR', -1.6 * w + 1.5 * s, 0, 0);
      set(P.tg, 'uaL', -1.2 - 0.3 * s, -0.4, 0.2); set(P.tg, 'faL', -0.8 + 0.6 * s, 0, 0); P.tg.y = -0.12 * s; P.tg.lean = 0.2 * s; },
    spin: function (P, k) { set(P.tg, 'uaR', -1.55, 0, -0.2); set(P.tg, 'faR', -0.1, 0, 0); set(P.tg, 'uaL', -1.5, 0, 0.25); set(P.tg, 'thL', -0.4, 0, 0.25); set(P.tg, 'thR', 0.3, 0, -0.25); set(P.tg, 'snL', 0.5, 0, 0); P.tg.spin = LG.easeOut(k) * PI * 2; P.tg.y = -0.15; },
    hurl: function (P, k) { var w = LG.ease(LG.clamp(k / 0.35, 0, 1)), s = LG.easeOut(LG.clamp((k - 0.35) / 0.25, 0, 1));
      set(P.tg, 'thL', -0.5 * s, 0, 0.2); set(P.tg, 'thR', 0.4, 0, -0.2); set(P.tg, 'snL', 0.4, 0, 0);
      set(P.tg, 'spine', -0.2 * w + 0.4 * s, 0.9 * w - 1.2 * s, 0); set(P.tg, 'uaR', -2.6 * w + 1.4 * s, -0.4, -0.5 * w); set(P.tg, 'faR', -1.2 * w + 1.0 * s, 0, 0);
      set(P.tg, 'uaL', -1.3 * w, 0.4, 0.4); set(P.tg, 'faL', -0.6, 0, 0); P.tg.y = -0.06; },
    kick: function (P, k) { var s = Math.sin(LG.clamp(k, 0, 1) * PI); set(P.tg, 'thR', -1.6 * s, 0, -0.1); set(P.tg, 'snR', 0.6 - 0.6 * s, 0, 0); set(P.tg, 'spine', -0.3 * s, 0, 0); set(P.tg, 'uaL', -0.8, 0, 0.7); set(P.tg, 'uaR', -0.6, 0, -0.9); }
  };
  LG.SWINGS = SWINGS;

  var _q = new THREE.Quaternion(), _e = new THREE.Euler();
  Person.prototype.pose = function (name, dt, o) {
    o = o || {};
    this.t += dt;
    this.tg = this.tg || T();
    var tg = this.tg; JOINTS.forEach(function (j) { tg[j][0] = tg[j][1] = tg[j][2] = 0; }); tg.y = 0; tg.lean = 0; tg.roll = 0; tg.spin = 0;
    if (o.speed != null) this.phase += dt * (2.2 + o.speed * 0.9);
    (POSES[name] || POSES.idle)(this, this.t, o);
    // blend toward target
    var rate = o.snap ? 1 : 1 - Math.exp(-(o.rate || 14) * dt);
    this.cur = this.cur.hips ? this.cur : T();
    var cur = this.cur;
    for (var i = 0; i < JOINTS.length; i++) { var j = JOINTS[i], a = cur[j], b = tg[j]; a[0] += (b[0] - a[0]) * rate; a[1] += (b[1] - a[1]) * rate; a[2] += (b[2] - a[2]) * rate; }
    cur.y += (tg.y - cur.y) * rate; cur.lean += (tg.lean - cur.lean) * rate;
    cur.roll = tg.roll; cur.spin = tg.spin;
    this.apply(dt, o);
  };
  Person.prototype.apply = function (dt, o) {
    var c = this.cur, f = this.female;
    this.hips.position.y = this.hipH / this.scale + c.y;
    this.hips.rotation.set(c.hips[0] + c.lean + (c.roll || 0), c.hips[1] + (c.spin || 0), c.hips[2]);
    this.spine.rotation.set(c.spine[0], c.spine[1], c.spine[2]);
    this.chest.rotation.set(c.chest[0], c.chest[1], c.chest[2]);
    this.head.rotation.set(c.head[0], c.head[1], c.head[2]);
    this.armL.upper.rotation.set(c.uaL[0], c.uaL[1], c.uaL[2]); this.armR.upper.rotation.set(c.uaR[0], c.uaR[1], c.uaR[2]);
    this.armL.fore.rotation.set(c.faL[0], c.faL[1], c.faL[2]); this.armR.fore.rotation.set(c.faR[0], c.faR[1], c.faR[2]);
    this.armL.hand.rotation.set(c.hdL[0], c.hdL[1], c.hdL[2]); this.armR.hand.rotation.set(c.hdR[0], c.hdR[1], c.hdR[2]);
    if (this.tass) { var aL = LG.PEOPLE_DATA[this.sculpted.kind].joints.aL; this.tass[1].rotation.set(c.thL[0] * 0.92, 0, c.thL[2] - aL); this.tass[-1].rotation.set(c.thR[0] * 0.92, 0, c.thR[2] + aL); }
    this.legL.thigh.rotation.set(c.thL[0], c.thL[1], c.thL[2]); this.legR.thigh.rotation.set(c.thR[0], c.thR[1], c.thR[2]);
    this.legL.shin.rotation.set(c.snL[0], c.snL[1], c.snL[2]); this.legR.shin.rotation.set(c.snR[0], c.snR[1], c.snR[2]);
    this.legL.foot.rotation.set(c.ftL[0] - c.snL[0] * 0.3, 0, 0); this.legR.foot.rotation.set(c.ftR[0] - c.snR[0] * 0.3, 0, 0);
    // cloth: lags behind the body's motion, streams with speed and wind
    var sp = o.speed || 0, wind = Math.sin(this.t * 2.3) * 0.08 + Math.sin(this.t * 5.1) * 0.03;
    var self = this;
    this.cloth.forEach(function (cl) {
      if (cl.g) { var th = Math.min(c.thL[0], c.thR[0]); cl.g.rotation.x = Math.min(0, th) * 0.8 - sp * 0.02 + wind * 0.3; return; }
      var stream = Math.min(1.25, sp * 0.13) * cl.k;
      for (var i = 0; i < cl.chain.length; i++) {
        var wave = Math.sin(self.t * (3 + stream * 5) - i * 0.9) * (0.025 + stream * 0.06);   // the whole length lifts from the shoulder; each piece only ripples
        var tgt = (i === 0 ? 0.08 + stream * 0.72 : 0.012 + stream * 0.035) + wind * (i ? 0.35 : 0.8) + wave;
        if (i === 0) tgt += -c.spine[0] * 0.6 - c.chest[0] * 0.6 + (cl.cape ? 0.15 : 0);
        if (i === 0) tgt = Math.min(tgt, cl.cape ? 0.95 : 1.1);        // streams out behind, never up over the shoulders
        var r = cl.chain[i].rotation; r.x += (tgt - r.x) * Math.min(1, dt * (8 - i * 0.6));
        r.z = (cl.side ? cl.side * 0.08 : 0) + Math.sin(self.t * 1.7 + i) * 0.04;
      }
      if (cl.sheet) cl.sheet.lay();
    });
    // the braid swings
    for (var i = 0; i < this.braid.length; i++) {
      var br = this.braid[i].rotation, tgb = (i === 0 ? 0.3 : 0.03) + Math.min(0.5, sp * 0.05) * (i === 0 ? 1 : 0.07) - (i === 0 ? c.spine[0] + c.chest[0] + c.head[0] + c.lean : 0) * 0.8 + (i ? Math.sin(this.t * 6 - i * 0.7) * Math.min(0.05, sp * 0.005) : 0);   // a heavy plait: it swings back, it never flies
      br.x += (tgb - br.x) * Math.min(1, dt * (9 - i * 0.4)); br.z = Math.sin(this.t * 2.1 + i * 0.6) * 0.04 * (1 + sp * 0.1);
    }
  };
})();
