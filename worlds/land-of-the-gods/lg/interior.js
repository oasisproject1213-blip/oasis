/* THE LAND OF THE GODS: places you can walk into

   - the Vajra Mahal opens: a pillared throne hall (Simhasana under a parasol, peacock fan, coffered ceiling, jali
     windows), the royal chambers (a sitting room with a swing, the bedchamber), the council and armoury, and down a
     stair behind an iron door the treasury vault
   - the bazaar: shops with real interiors, shelves of goods and a merchant to trade with
   - temples: every sanctum is hollow; in Rudreshwara the Shiva Lingam stands in the garbhagriha; a walled court
     with a gopuram gateway, a lotus tank and a flower rangoli pool
   - doors swing on hinges (and block until they are open), rooms keep the camera inside their walls, interiors take
     little sky light (they are lit by the doors, the jali windows and their lamps)

   Everything is built in a structure's local frame (front = +z) and merged per structure, like arch.js. */
(function () {
  'use strict';
  var LG = window.LG, K = OASIS.Kit, PI = Math.PI, S = LG.S, A = LG.A;
  var I = LG.Interior = { rooms: [], doors: [], npcs: [], shops: [], trade: [], reservedR: [] };
  var V3 = THREE.Vector3;

  /* looks inside */
  var PLASTER = { c: 0xe6cfa6, s: S.PLASTER, r: 0.85 }, OCHRE = { c: 0xcf9a5a, s: S.PLASTER, r: 0.85 }, IVORY = { c: 0xf0e4cc, s: S.PLASTER, r: 0.8 };
  var SILKR = { c: 0x8e1420, s: S.SILK, r: 0.72 }, SILKB = { c: 0x1c2e6a, s: S.SILK, r: 0.72 }, SILKG = { c: 0x0e5a3a, s: S.SILK, r: 0.72 }, SAFFRON = { c: 0xe8761a, s: S.SILK, r: 0.72 };
  var COTTON = { c: 0xf2ead8, s: S.SILK, r: 0.9 }, BRASS = { c: 0xd8a24a, s: S.GOLD, m: 1, r: 0.32 }, COPPER = { c: 0xc06a3a, s: S.GOLD, m: 1, r: 0.38 };
  var IRON = { c: 0x34302c, s: S.PLATE, m: 0.8, r: 0.5 }, TEAK = { c: 0x5a3418, s: S.WOOD, r: 0.6 }, SOOT = { c: 0x3a2f28, s: S.CARVED, r: 0.85 };
  var BLACKSTONE = { c: 0x1c1c20, s: S.MARBLE, r: 0.22, m: 0.05 }, MARIGOLD = { c: 0xff8a10, r: 0.7, s: S.SILK }, LEAFG = { c: 0x2e6a22, s: S.LEAF, r: 0.8 };
  function gem(c) { return { c: c, e: 0.7, r: 0.12, m: 0.2 }; }

  I.material = function () { return LG.MAT.interior || (LG.MAT.interior = LG.mat({ scale: 1, bump: 0.05, fade: 140, env: 0.3, wear: 0, room: true })); };
  I.reserve = function (x, z, r) { I.reservedR.push([x, z, r]); };
  LG.reserved = function (x, z) { for (var i = 0; i < I.reservedR.length; i++) { var q = I.reservedR[i]; if (Math.hypot(x - q[0], z - q[1]) < q[2]) return true; } return false; };

  /* ---------------------------------------------------------------- frame helpers */
  function Frame(x, z, rot, gy) { this.x = x; this.z = z; this.rot = rot; this.gy = gy; this.c = Math.cos(rot); this.s = Math.sin(rot); }
  Frame.prototype.w = function (lx, lz) { return A.tw(this.x, this.z, this.rot, lx, lz); };
  function box(b, lk, x0, x1, y0, y1, z0, z1) { if (x1 - x0 < 1e-3 || y1 - y0 < 1e-3 || z1 - z0 < 1e-3) return; b.add(LG.box(x1 - x0, y1 - y0, z1 - z0), lk, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); }
  function col(F, x0, x1, z0, z1) { A.boxCol(F.x, F.z, F.rot, (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2); return LG.colliders[LG.colliders.length - 1]; }
  function flo(F, x0, x1, z0, z1, y, ramp, own) { var p = F.w((x0 + x1) / 2, (z0 + z1) / 2); LG.floors.push({ x: p[0], z: p[1], hw: (x1 - x0) / 2, hd: (z1 - z0) / 2, c: F.c, s: F.s, y: y, ramp: ramp || null, own: !!own }); }
  function room(F, x0, x1, z0, z1, y0, y1, name) { var p = F.w(0, 0); I.rooms.push({ x: p[0], z: p[1], c: F.c, s: F.s, x0: x0, x1: x1, z0: z0, z1: z1, y0: y0, y1: y1, name: name || '' }); }
  function lampIn(F, lx, ly, lz) { var p = F.w(lx, lz); LG.lamps.push([p[0], F.gy + ly, p[1], 'in']); }
  /* a wall along x (constant z band) with openings [{a, b, y0, y1}], built in builder b with look lk */
  function wallX(b, lk, F, x0, x1, z0, z1, y0, y1, open, collide) {
    open = (open || []).slice().sort(function (p, q) { return p.a - q.a; });
    var x = x0;
    open.forEach(function (o) { box(b, lk, x, o.a, y0, y1, z0, z1); if (collide) col(F, x, o.a, z0, z1); if (o.y0 > y0) { box(b, lk, o.a, o.b, y0, o.y0, z0, z1); if (collide && o.y0 - y0 > 0.5) col(F, o.a, o.b, z0, z1); } box(b, lk, o.a, o.b, o.y1, y1, z0, z1); x = o.b; });
    box(b, lk, x, x1, y0, y1, z0, z1); if (collide) col(F, x, x1, z0, z1);
  }
  function wallZ(b, lk, F, x0, x1, z0, z1, y0, y1, open, collide) {
    open = (open || []).slice().sort(function (p, q) { return p.a - q.a; });
    var z = z0;
    open.forEach(function (o) { box(b, lk, x0, x1, y0, y1, z, o.a); if (collide) col(F, x0, x1, z, o.a); if (o.y0 > y0) { box(b, lk, x0, x1, y0, o.y0, o.a, o.b); if (collide && o.y0 - y0 > 0.5) col(F, x0, x1, o.a, o.b); } box(b, lk, x0, x1, o.y1, y1, o.a, o.b); z = o.b; });
    box(b, lk, x0, x1, y0, y1, z, z1); if (collide) col(F, x0, x1, z, z1);
  }
  /* a jali screen filling an opening in a wall along x (at z) or along z (at x) */
  function jali(b, lk, along, c0, c1, y0, y1, at, t) {
    t = t || 0.12; var n = Math.max(3, Math.round((c1 - c0) / 0.24)), m = Math.max(3, Math.round((y1 - y0) / 0.24));
    for (var i = 0; i <= n; i++) { var u = c0 + (c1 - c0) * i / n; if (along === 'x') box(b, lk, u - 0.03, u + 0.03, y0, y1, at - t / 2, at + t / 2); else box(b, lk, at - t / 2, at + t / 2, y0, y1, u - 0.03, u + 0.03); }
    for (var j = 0; j <= m; j++) { var v = y0 + (y1 - y0) * j / m; if (along === 'x') box(b, lk, c0, c1, v - 0.03, v + 0.03, at - t / 2, at + t / 2); else box(b, lk, at - t / 2, at + t / 2, v - 0.03, v + 0.03, c0, c1); }
    // small rosettes at the crossings give the carved-lattice look
    for (i = 1; i < n; i += 2) for (j = 1; j < m; j += 2) { var uu = c0 + (c1 - c0) * i / n, vv = y0 + (y1 - y0) * j / m; if (along === 'x') b.add(new THREE.OctahedronGeometry(0.07, 0), lk, uu, vv, at, 0, 0, PI / 4); else b.add(new THREE.OctahedronGeometry(0.07, 0), lk, at, vv, uu, 0, PI / 2, PI / 4); }
  }

  /* ---------------------------------------------------------------- doors: hinged leaves that block until open */
  var leafG = {};
  var BOOKC = [0x8a1a14, 0x1c2e6a, 0x0e5a3a, 0x6a3a1a, 0xc8a050, 0x4a1a3a];
  function doorLeaf(w, h, heavy, book) {
    // leaves of one size share their geometry
    var key = [w.toFixed(2), h.toFixed(2), heavy ? 1 : 0, book ? 1 : 0].join(), b = LG.Builder();
    if (leafG[key]) { var same = new THREE.Mesh(leafG[key], LG.MAT.world); same.castShadow = same.receiveShadow = true; same.matrixAutoUpdate = false; return same; }
    if (book) {   // a hinged bookcase: shelves of palm-leaf bundles and bound volumes on both faces
      b.add(LG.box(w, h, 0.5), TEAK, w / 2, h / 2, 0);
      for (var sh = 0; sh < 5; sh++) {
        var sy = 0.25 + sh * (h - 0.4) / 5;
        [-1, 1].forEach(function (f) {
          b.add(LG.box(w - 0.04, 0.05, 0.12), TEAK, w / 2, sy, f * 0.28);
          for (var bk = 0, bx = 0.06; bx < w - 0.12; bk++) { var bw = 0.06 + ((bk * 7 + sh * 3) % 5) * 0.02, bh = 0.32 + ((bk * 5 + sh) % 4) * 0.05; b.add(LG.box(bw, bh, 0.2), { c: BOOKC[(bk + sh * 2) % BOOKC.length], s: S.SILK, r: 0.8 }, bx + bw / 2, sy + 0.03 + bh / 2, f * 0.16); bx += bw + 0.01; }
        });
      }
      b.add(LG.box(0.07, 0.42, 0.22), { c: 0xc8102e, s: S.SILK, r: 0.6, e: 0.06 }, w * 0.62, 0.28 + 3 * (h - 0.4) / 5 + 0.24, 0.17);   // the red-bound manuscript
      var bm = b.mesh(LG.MAT.world); leafG[key] = bm.geometry; return bm;
    }
    LG.doorLeaf(b, w, h, { heavy: heavy });
    var m = b.mesh(LG.MAT.world); leafG[key] = m.geometry; return m;
  }
  /* a double door in the opening [a..b] of a wall; along 'x' (wall along x, at z=at) or 'z'; swing = +1 opens toward +normal */
  I.door = function (parent, F, along, a, bb, at, y, h, o) {
    o = o || {};
    var w = (bb - a) / 2, g = { open: 0, want: 0, auto: o.auto !== false, locked: !!o.locked, label: o.label || 'Open the door', msg: o.msg || null, leaves: [], F: F, w: bb - a, at: at, hand: !!(o.book || o.heavy), heavy: !!o.heavy };
    [0, 1].forEach(function (k) {
      var piv = new THREE.Group(), leaf = doorLeaf(w - 0.02, h, o.heavy, o.book);
      if (along === 'x') { piv.position.set(k ? bb : a, y, at); if (k) { leaf.rotation.y = PI; } }
      else { piv.position.set(at, y, k ? bb : a); leaf.rotation.y = k ? PI / 2 : -PI / 2; }
      leaf.updateMatrix(); piv.add(leaf); parent.add(piv); g.leaves.push({ piv: piv, k: k });
    });
    g.swing = o.swing || 1; g.along = along;
    var mid = (a + bb) / 2, wp = along === 'x' ? F.w(mid, at) : F.w(at, mid);
    g.x = wp[0]; g.z = wp[1]; g.y = F.gy + y;
    g.col = along === 'x' ? col(F, a, bb, at - 0.15, at + 0.15) : col(F, at - 0.15, at + 0.15, a, bb);
    g.col.door = g;
    I.doors.push(g); return g;
  };
  function doorPose(d) {
    var e = d.open * d.open * (3 - 2 * d.open), ang = e * (PI / 2 - 0.12) * d.swing;
    d.leaves.forEach(function (L) { L.piv.rotation.y = d.along === 'x' ? (L.k ? ang : -ang) : (L.k ? -ang : ang); });
    d.col.off = d.open >= 0.55;
  }

  /* ---------------------------------------------------------------- people inside */
  I.npc = function (scene, F, lx, lz, ly, yaw, o, pose, weapon, extra) {
    if (!LG.buildPerson) return null;
    var p = F.w(lx, lz), per = LG.buildPerson(o);
    per.root.position.set(p[0], F.gy + ly, p[1]); per.root.rotation.y = F.rot + yaw; scene.add(per.root);
    if (weapon && LG.weaponMesh) { var wm = LG.weaponMesh(weapon); wm.rotation.x = PI / 2; per.hand.add(wm); }
    if (LG.People && LG.People.compact) LG.People.compact(per);
    var n = Object.assign({ per: per, pose: pose || 'idle', t: Math.random() * 9, x: p[0], z: p[1], fx: F.x, fz: F.z, open: false, name: '', lines: null }, extra || {});
    I.npcs.push(n); return n;
  };

  /* ================================================================ THE BAZAAR: shops with interiors */
  var SHOPS = {
    spice:   { name: 'Spice merchant', sign: 0xc8401a, cloth: [0xc8401a, 0xffd040], goods: [['Turmeric and saffron for the palace kitchens', 30, 'prosperity', 1], ['Healing herbs (restores health)', 25, 'hp', 80], ['Sacred camphor for the temple', 15, 'dharma', 1]] },
    textile: { name: 'Silk weaver', sign: 0x8a1a8a, cloth: [0x8a1a8a, 0x1a6ac8], goods: [['A bolt of Kanchipuram silk for the court', 60, 'prosperity', 2], ['Fine cotton dhotis for the soldiers', 40, 'army', 3], ['A silk shawl for the temple deity', 20, 'dharma', 1]] },
    brass:   { name: 'Brass and copper smith', sign: 0xb08a2a, cloth: [0xb08a2a, 0x1a4a8a], goods: [['A brass lamp pillar for the temple', 45, 'dharma', 2], ['Copper water pots for the town', 35, 'prosperity', 1], ['Polished bronze for the armoury', 50, 'army', 2]] },
    potter:  { name: 'Potter', sign: 0xa0502a, cloth: [0xa0502a, 0xe8c070], goods: [['A thousand clay diyas for the festival', 18, 'dharma', 1], ['Water jars for the granary', 22, 'prosperity', 1]] },
    jewels:  { name: 'Jeweller', sign: 0xd8a040, cloth: [0x1a1a5a, 0xd8a040], goods: [['A gold necklace for the queen mother', 120, 'prosperity', 3], ['A ruby for the treasury', 90, 'gold', 140]] },
    flowers: { name: 'Flower and sweet seller', sign: 0xff8a1a, cloth: [0xff8a1a, 0xffffff], goods: [['Marigold garlands for the temple', 10, 'dharma', 1], ['Laddoos for the poor of the town', 25, 'prosperity', 1], ['Sweet lassi (restores health)', 8, 'hp', 40]] }
  };
  I.shop = function (scene, kind, x, z, rot) {
    // the plinth stands on the highest ground under it (a shop on a slope gets a taller plinth, never buried floors)
    var c0 = Math.cos(rot), s0 = Math.sin(rot), hMax = -1e9, hMin = 1e9, hF = 1e9;
    for (var sx = -4.4; sx <= 4.41; sx += 2.2) for (var sz = -4.0; sz <= 6.01; sz += 2.0) {
      var hh = LG.groundY(x + sx * c0 + sz * s0, z - sx * s0 + sz * c0);
      if (sz <= 4) { hMax = Math.max(hMax, hh); hMin = Math.min(hMin, hh); } if (sz >= 4 && Math.abs(sx) < 2.3) hF = Math.min(hF, hh);
    }
    var T = SHOPS[kind], gy = hMax, F = new Frame(x, z, rot, gy), b = LG.Builder(), ib = LG.Builder();
    var ST = A.STONE, PLs = { c: 0xe0c49a, s: S.PLASTER, r: 0.85 }, fy = 0.45, H = 4.4, base = Math.min(hMin, hF) - gy - 0.5;
    // plinth and front steps (as many as the slope needs)
    box(b, ST, -4.2, 4.2, base, fy, -3.7, 3.7);
    var drop = gy + fy - hF, nst = Math.max(2, Math.ceil(drop / 0.2)), rise = drop / nst;
    for (var i = 0; i < nst; i++) box(b, ST, -1.6, 1.6, base, fy - (i + 1) * rise + 0.001, 3.7 + i * 0.32, 3.7 + (i + 1) * 0.32);
    flo(F, -4.2, 4.2, -3.7, 3.7, gy + fy); flo(F, -1.6, 1.6, 3.7, 3.7 + nst * 0.32, gy + fy, { from: hF, dir: 1 });
    // walls: exterior plaster, interior lining; open front with two columns and a lintel
    box(b, PLs, -4.0, 4.0, fy, H, -3.5, -3.15); box(ib, OCHRE, -3.65, 3.65, fy, H - 0.05, -3.15, -3.1);
    [-1, 1].forEach(function (k) { box(b, PLs, Math.min(k * 4.0, k * 3.65), Math.max(k * 4.0, k * 3.65), fy, H, -3.5, 3.5); box(ib, OCHRE, Math.min(k * 3.65, k * 3.6), Math.max(k * 3.65, k * 3.6), fy, H - 0.05, -3.1, 3.4); });
    col(F, -4.0, 4.0, -3.5, -3.15); col(F, -4.0, -3.6, -3.5, 3.5); col(F, 3.6, 4.0, -3.5, 3.5);
    [-3.3, 3.3].forEach(function (x2) { b.add(LG.lathe([[0.2, 0], [0.22, 0.2], [0.14, 0.4], [0.13, 2.6], [0.2, 2.8], [0.24, 3.0], [0.16, 3.1]], 10), TEAK, x2, fy, 3.3); });
    box(b, TEAK, -3.8, 3.8, fy + 3.1, fy + 3.45, 3.1, 3.5);
    box(b, PLs, -4.0, 4.0, fy + 3.45, H, 3.15, 3.5);
    // the outside of the back and side walls: painted dado, corner pilasters, a cornice under the roof, framed
    // jali windows with sills and hoods (no shop shows a blank wall to the street behind it)
    var DADO = { c: [0x9a4a30, 0x8a5a3a, 0x3a5a6a][kind.length % 3], s: S.PLASTER, r: 0.92 }, TRIMs = { c: 0xf2e8d4, s: S.PLASTER, r: 0.88 }, SILLs = { c: 0xd8c0a0, s: S.SANDSTONE, r: 0.85 };
    var JAL = { c: 0x3a2a1c, s: S.CARVED, r: 0.8, e: -0.7, eg: 0.5, eh: 1.2 }, JALS = { c: 0x3a2a1c, s: S.CARVED, r: 0.8, e: -0.7, eg: 0.5, eh: 0.9 }, FRM = { c: 0x4a3020, s: S.WOOD, r: 0.7 };
    box(b, DADO, -4.03, 4.03, fy, fy + 0.8, -3.53, -3.4); [-1, 1].forEach(function (k) { box(b, DADO, Math.min(k * 4.0, k * 4.03), Math.max(k * 4.0, k * 4.03), fy, fy + 0.8, -3.5, 3.5); });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { box(b, TRIMs, q[0] * 3.86 - 0.22, q[0] * 3.86 + 0.22, fy, H - 0.2, q[1] * 3.36 - 0.22, q[1] * 3.36 + 0.22); });
    box(b, TRIMs, -4.16, 4.16, H - 0.2, H, -3.66, -3.5); box(b, TRIMs, -4.16, 4.16, H - 0.2, H, 3.5, 3.66);
    [-1, 1].forEach(function (k) { box(b, TRIMs, Math.min(k * 4.0, k * 4.16), Math.max(k * 4.0, k * 4.16), H - 0.2, H, -3.66, 3.66); });
    [-2.0, 2.0].forEach(function (wx) {   // back: two jali windows
      box(b, JAL, wx - 0.45, wx + 0.45, fy + 1.6, fy + 2.8, -3.56, -3.5); box(b, FRM, wx - 0.56, wx - 0.45, fy + 1.5, fy + 2.9, -3.6, -3.5); box(b, FRM, wx + 0.45, wx + 0.56, fy + 1.5, fy + 2.9, -3.6, -3.5);
      box(b, SILLs, wx - 0.7, wx + 0.7, fy + 1.4, fy + 1.5, -3.75, -3.5); box(b, TRIMs, wx - 0.75, wx + 0.75, fy + 2.9, fy + 3.05, -3.8, -3.5);
      jali(b, FRM, 'x', wx - 0.45, wx + 0.45, fy + 1.6, fy + 2.8, -3.585, 0.05);   // a carved wooden lattice in front of the lamplit room
    });
    [-1, 1].forEach(function (k) {   // sides: one high window each
      var x0 = k * 4.0, x1 = k * 4.06; box(b, JALS, Math.min(x0, x1), Math.max(x0, x1), fy + 2.0, fy + 2.9, -0.5, 0.5); jali(b, FRM, 'z', -0.5, 0.5, fy + 2.0, fy + 2.9, k * 4.085, 0.05);
      box(b, SILLs, Math.min(x0, k * 4.22), Math.max(x0, k * 4.22), fy + 1.9, fy + 2.0, -0.7, 0.7); box(b, TRIMs, Math.min(x0, k * 4.25), Math.max(x0, k * 4.25), fy + 2.9, fy + 3.05, -0.75, 0.75);
    });
    // roof slab, parapet, chhajja and a striped cloth awning on poles
    box(b, PLs, -4.3, 4.3, H, H + 0.25, -3.8, 3.8); box(ib, { c: 0x6a3a1a, s: S.WOOD, r: 0.7 }, -3.6, 3.6, H - 0.3, H - 0.05, -3.1, 3.4);
    for (i = 0; i < 6; i++) box(ib, { c: 0x4a2a14, s: S.WOOD, r: 0.7 }, -3.6 + i * 1.44, -3.45 + i * 1.44, H - 0.5, H - 0.3, -3.1, 3.4);
    for (i = 0; i < 9; i++) box(b, PLs, -4.2 + i * 1.0, -3.85 + i * 1.0, H + 0.25, H + 0.75, -3.8, -3.5);
    for (i = 0; i < 9; i++) box(b, PLs, -4.2 + i * 1.0, -3.85 + i * 1.0, H + 0.25, H + 0.75, 3.5, 3.8);
    for (i = 0; i < 8; i++) { var cx = -3.5 + i * 1.0; b.add(LG.box(1.0, 0.04, 1.8), { c: T.cloth[i % 2], s: S.SILK, r: 0.85, w: 0.25 }, cx, fy + 3.0, 4.35, 0.42, 0, 0); }
    [-3.9, 3.9].forEach(function (x2) { var pl = fy + 3.0 - (hF - gy) + 0.3; b.add(LG.cyl(0.05, 0.05, pl, 6), TEAK, x2, fy + 3.0 - pl / 2, 5.1); A.circCol(F.x, F.z, F.rot, x2, 5.1, 0.15); });
    [-3.3, 3.3].forEach(function (x2) { A.circCol(F.x, F.z, F.rot, x2, 3.3, 0.25); });
    // the signboard
    box(b, { c: T.sign, s: S.WOOD, r: 0.6 }, -1.8, 1.8, fy + 3.5, fy + 3.95, 3.5, 3.56); b.add(LG.cyl(0.18, 0.18, 0.03, 16), A.GOLD, 0, fy + 3.72, 3.58, PI / 2, 0, 0);
    // inside: a wooden counter on the left, shelves on the back and side walls
    box(ib, TEAK, -3.5, 0.6, fy, fy + 0.95, 0.9, 1.4); box(ib, TEAK, -3.6, 0.7, fy + 0.95, fy + 1.0, 0.85, 1.45); col(F, -3.6, 0.7, 0.85, 1.45);
    col(F, 3.1, 3.6, -2.6, 2.6); col(F, -3.6, 3.6, -3.1, -2.6); col(F, 0.9, 3.5, -2.6, -1.4);
    for (i = 0; i < 3; i++) { box(ib, TEAK, -3.5, 3.5, fy + 1.1 + i * 0.8, fy + 1.15 + i * 0.8, -3.1, -2.6); box(ib, TEAK, 3.1, 3.6, fy + 1.1 + i * 0.8, fy + 1.15 + i * 0.8, -2.6, 2.6); }
    b.add(new THREE.TorusGeometry(0.16, 0.012, 5, 14), BRASS, -1.0, fy + 1.3, 1.15, PI / 2); box(ib, BRASS, -1.02, -0.98, fy + 1.0, fy + 1.5, 1.13, 1.17);
    goods(ib, kind, fy, K.rng(kind.length * 17 + Math.floor(x)));
    lampIn(F, 0.0, fy + 3.0, 0.0);
    room(F, -3.6, 3.6, -3.1, 3.4, gy + fy - 0.3, gy + H - 0.3, T.name);
    I.reserve(x, z, 7.5);
    var m = A.place(scene, b, x, gy, z, rot); var mi = A.place(scene, ib, x, gy, z, rot, I.material());
    var who = I.npc(scene, F, -1.6, -0.2, fy, 0, { gender: kind === 'flowers' || kind === 'textile' ? 'f' : 'm', hero: false, crown: kind === 'jewels' ? 'turban' : 'none', palette: { skin: [0xa06a42, 0x8a5a3a, 0xb07a52][Math.floor(Math.abs(x)) % 3], silk: T.cloth[0], silk2: T.cloth[1] } }, 'talk', null, { open: true, name: T.name, lines: ['Come in! Best in the city.', 'A good price for you.', 'Looking is free!'] });
    var p = F.w(0, 1.9); I.trade.push({ x: p[0], z: p[1], y: gy + fy, kind: kind, T: T, npc: who });
    return m;
  };
  function goods(b, kind, fy, r) {
    var shelfY = [fy + 1.15, fy + 1.95, fy + 2.75], i, j;
    function onShelves(fn) { for (var s = 0; s < 3; s++) for (var k = 0; k < 9; k++) fn(-3.2 + k * 0.8, shelfY[s], -2.85, s, k); for (s = 0; s < 3; s++) for (k = 0; k < 6; k++) fn(3.35, shelfY[s], -2.2 + k * 0.85, s, k + 9); }
    if (kind === 'spice') {
      var SP = [0xd8a010, 0xb02010, 0xe86a10, 0x6a8a2a, 0x7a3a1a, 0xc8601a, 0x9a1a1a, 0xe8c040];
      for (i = 0; i < 8; i++) { var x = -3.1 + (i % 4) * 0.85, z = i < 4 ? 1.65 : 2.4; b.add(LG.cyl(0.32, 0.26, 0.14, 18), BRASS, x, fy + 0.07, z); b.add(new THREE.ConeGeometry(0.3, 0.32, 18), { c: SP[i], r: 0.95 }, x, fy + 0.3, z); }
      for (i = 0; i < 3; i++) { b.add(LG.cyl(0.34, 0.3, 0.7, 14), { c: 0xb89a6a, s: S.SILK, r: 0.95 }, 1.6 + i * 0.75, fy + 0.35, -1.8); b.add(LG.cyl(0.3, 0.3, 0.06, 14), { c: SP[i + 3], r: 0.95 }, 1.6 + i * 0.75, fy + 0.72, -1.8); }
      onShelves(function (x, y, z, s, k) { b.add(LG.lathe([[0.08, 0], [0.11, 0.05], [0.11, 0.22], [0.06, 0.28], [0.07, 0.3]], 10), { c: [0x5a7a8a, 0x7a5a3a, 0xa0603a][(s + k) % 3], s: S.TERRACOTTA, r: 0.5 }, x, y, z); b.add(new THREE.SphereGeometry(0.07, 8, 6), { c: SP[(s * 3 + k) % 8], r: 0.9 }, x + 0.2, y + 0.05, z); });
    } else if (kind === 'textile') {
      var TX = [0xc8102e, 0xff8a1a, 0x1a6ac8, 0x0c8a5a, 0xe8c020, 0xa01a8a, 0xff4a8a, 0xf0e6cc];
      onShelves(function (x, y, z, s, k) { for (var q = 0; q < 3; q++) b.add(LG.box(0.62, 0.1, 0.4), { c: TX[(s * 5 + k + q) % 8], s: S.SILK, r: 0.75 }, x, y + 0.06 + q * 0.11, z); });
      for (i = 0; i < 6; i++) b.add(LG.cyl(0.13, 0.13, 1.0, 12), { c: TX[i], s: S.SILK, r: 0.7 }, -3.2 + i * 0.36, fy + 1.15, 1.15, 0, 0, PI / 2 - 0.1);
      box(b, BRASS, 1.0, 3.3, fy + 3.2, fy + 3.24, 2.6, 2.64);
      for (i = 0; i < 6; i++) b.add(LG.box(0.34, 2.2, 0.02), { c: TX[(i + 3) % 8], s: S.SILK, r: 0.75, w: 0.5 }, 1.2 + i * 0.4, fy + 2.1, 2.62);
    } else if (kind === 'brass') {
      onShelves(function (x, y, z, s, k) { var M = [['vase1', 0.6], ['pot1', 0.36], ['vase2', 0.6], ['vase3', 0.42], ['goblets', 0.26], ['vase4', 0.4], ['pot2', 0.2]][(s * 3 + k) % 7]; LG.put(b, M[0], { s: S.GOLD, m: 0.95, r: 0.34, c: 0xffe0b0 }, x, y, z, k * 1.3, M[1]); });
      for (i = 0; i < 5; i++) b.add(LG.lathe([[0.2, 0], [0.22, 0.05], [0.07, 0.15], [0.06, 0.9], [0.18, 1.0], [0.04, 1.05]], 10), BRASS, 1.4 + i * 0.45, fy, -1.9);
      for (i = 0; i < 4; i++) { b.add(LG.lathe([[0.01, 0], [0.12, 0.02], [0.13, 0.2], [0.09, 0.24]], 10), BRASS, -3.1 + i * 0.8, fy + 3.3, 2.0, PI, 0, 0); box(b, IRON, -3.11 + i * 0.8, -3.09 + i * 0.8, fy + 3.3, fy + 3.85, 1.99, 2.01); }
    } else if (kind === 'potter') {
      for (i = 0; i < 9; i++) b.add(LG.lathe([[0.1, 0], [0.32, 0.15], [0.38, 0.4], [0.26, 0.62], [0.14, 0.7], [0.17, 0.76]], 14), { c: [0xa0502a, 0x8a3a1a, 0xb8683a][i % 3], s: S.TERRACOTTA, r: 0.85 }, 1.2 + (i % 3) * 0.8, fy + (i > 5 ? 0.7 : 0), -2.2 + Math.floor((i % 6) / 3) * 0.8);
      onShelves(function (x, y, z, s, k) { for (var q = 0; q < 4; q++) b.add(LG.lathe([[0.02, 0], [0.07, 0.01], [0.08, 0.04], [0.05, 0.05]], 8), { c: 0xb0603a, s: S.TERRACOTTA, r: 0.85 }, x - 0.2 + q * 0.13, y, z); });
      for (i = 0; i < 40; i++) b.add(LG.lathe([[0.02, 0], [0.07, 0.01], [0.08, 0.04], [0.05, 0.05]], 8), { c: 0xb0603a, s: S.TERRACOTTA, r: 0.85 }, -3.0 + r() * 3.0, fy + 1.0 + (i % 3) * 0.05, 1.0 + r() * 0.3);
    } else if (kind === 'jewels') {
      for (i = 0; i < 3; i++) { box(b, TEAK, -3.3 + i * 1.3, -2.3 + i * 1.3, fy + 1.0, fy + 1.03, 0.95, 1.35); for (j = 0; j < 6; j++) b.add(new THREE.TorusGeometry(0.08, 0.012, 5, 14), A.GOLD, -3.1 + i * 1.3 + (j % 3) * 0.3, fy + 1.06, 1.05 + Math.floor(j / 3) * 0.2, PI / 2); }
      onShelves(function (x, y, z, s, k) { for (var q = 0; q < 5; q++) b.add(new THREE.TorusGeometry(0.09, 0.015, 5, 14), A.GOLD, x, y + 0.1 + q * 0.03, z, PI / 2); if (k % 2) b.add(new THREE.OctahedronGeometry(0.05, 0), gem([0xd01030, 0x10a050, 0x2040e0][(s + k) % 3]), x + 0.2, y + 0.06, z); });
      for (i = 0; i < 4; i++) { var cx = 1.4 + i * 0.5; for (j = 0; j < 14; j++) { var a = j / 14 * PI; b.add(new THREE.SphereGeometry(0.025, 6, 4), { c: j % 4 ? 0xf6f0e8 : 0xd01030, r: 0.2, m: 0.2 }, cx + Math.cos(a) * 0.18, fy + 2.4 - Math.sin(a) * 0.25, -3.05); } }
    } else {
      for (i = 0; i < 7; i++) for (j = 0; j < 22; j++) { var a2 = j / 22 * PI; b.add(new THREE.SphereGeometry(0.06, 6, 5), j % 3 ? MARIGOLD : { c: 0xffe040, r: 0.7 }, -3.2 + i * 0.5 + Math.cos(a2) * 0.18, fy + 3.3 - Math.sin(a2) * 0.9, 2.9); }
      for (i = 0; i < 4; i++) { b.add(LG.cyl(0.32, 0.26, 0.1, 18), BRASS, -3.0 + i * 0.8, fy + 1.05, 1.15); for (j = 0; j < 10; j++) b.add(new THREE.SphereGeometry(0.06, 8, 6), { c: [0xf0b020, 0xffe0a0, 0xe86a20, 0xf8f0e0][i], r: 0.8 }, -3.0 + i * 0.8 + (j % 4 - 1.5) * 0.12, fy + 1.15 + Math.floor(j / 4) * 0.1, 1.15 + (j % 2) * 0.1 - 0.05); }
      for (i = 0; i < 3; i++) { b.add(LG.cyl(0.35, 0.28, 0.35, 14), { c: 0xa07a4a, s: S.WOOD, r: 0.8 }, 1.6 + i * 0.75, fy + 0.18, -1.9); for (j = 0; j < 12; j++) b.add(i ? LG.bloom() : LG.marigold(), [MARIGOLD, { c: 0xff3a6a, r: 0.7 }, { c: 0xffffff, r: 0.7 }][i], 1.6 + i * 0.75 + (r() - 0.5) * 0.45, fy + 0.4 + r() * 0.08, -1.9 + (r() - 0.5) * 0.45); }
    }
  }
  /* trade: a list of goods, each a small good deed or comfort for the kingdom */
  I.openTrade = function (sh, game) {
    var st = game.state, html = '<p>' + LG.esc(sh.T.name) + ': "' + LG.esc(LG.pick(Math.random, sh.npc ? sh.npc.lines : ['Welcome.'])) + '"</p><div class="lg-trade">';
    sh.T.goods.forEach(function (g, i) { html += '<button class="lg-buy" data-lgbuy="' + I.trade.indexOf(sh) + ':' + i + '"' + (st.gold < g[1] ? ' disabled' : '') + '>' + LG.esc(g[0]) + ' <b>' + g[1] + ' suvarna</b></button>'; });
    html += '</div><p class="lg-gold">Your treasury: <b>' + st.gold + '</b> suvarna</p>';
    LG.UI.popup(sh.T.name, html, null, { kicker: 'the bazaar of Vajrapuri', button: 'Leave' });
    I._game = game;
  };
  document.addEventListener('click', function (e) {
    var bt = e.target && e.target.closest && e.target.closest('[data-lgbuy]'); if (!bt || bt.disabled || !I._game) return;
    var q = bt.getAttribute('data-lgbuy').split(':'), sh = I.trade[+q[0]], g = sh && sh.T.goods[+q[1]], st = I._game.state; if (!g || st.gold < g[1]) return;
    st.gold -= g[1];
    if (g[2] === 'hp') st.hp = Math.min(I._game.maxHP ? I._game.maxHP() : st.hp + g[3], st.hp + g[3]);
    else if (g[2] === 'gold') st.gold += g[3];
    else if (g[2] === 'army') st.army += g[3];
    else st[g[2]] = Math.min(100, (st[g[2]] || 0) + g[3]);
    bt.disabled = true; bt.innerHTML = 'Bought: ' + LG.esc(g[0]);
    var gl = document.querySelector('.lg-gold b'); if (gl) gl.textContent = st.gold;
    K.audio.ui(); K.hud.toast(g[2] === 'hp' ? 'You feel restored' : g[2] === 'gold' ? 'The ruby is worth more in the treasury: +' + (g[3] - g[1]) + ' suvarna' : '+' + g[3] + ' ' + g[2]);
  }, true);
  /* the bazaar ring of shops around the market square */
  I.bazaar = function (scene, cx, cz) {
    var list = [['spice', -17, -21, 0], ['textile', 0, -21, 0], ['brass', 17, -21, 0], ['potter', -17, 21, PI], ['jewels', 0, 21, PI], ['flowers', 17, 21, PI]];
    list.forEach(function (s) { I.shop(scene, s[0], cx + s[1], cz + s[2], s[3]); });
  };

  /* ================================================================ TEMPLES: the hollow sanctum (called from LG.temple) */
  I.Frame = Frame;
  I.sanctum = function (scene, b, F, W, py, wallH, look, deity, id) {
    var a = W / 2 - 1.1, ib = LG.Builder(), H = wallH - 0.6, d = 1.05;
    // walls with the door on the front (+z) face
    box(b, look, -W / 2, W / 2, py, py + wallH, -W / 2, -a); col(F, -W / 2, W / 2, -W / 2, -a);
    box(b, look, -W / 2, -a, py, py + wallH, -a, a); col(F, -W / 2, -a, -a, a);
    box(b, look, a, W / 2, py, py + wallH, -a, a); col(F, a, W / 2, -a, a);
    box(b, look, -W / 2, -d, py, py + wallH, a, W / 2); col(F, -W / 2, -d, a, W / 2);
    box(b, look, d, W / 2, py, py + wallH, a, W / 2); col(F, d, W / 2, a, W / 2);
    box(b, look, -d, d, py + 3.3, py + wallH, a, W / 2);
    // inside: soot-dark stone, a corbelled ceiling, lamp niches
    box(ib, SOOT, -a, a, py, py + 0.02, -a, a);
    [[-a, -a + 0.05, -a, a], [a - 0.05, a, -a, a], [-a, a, -a, -a + 0.05]].forEach(function (q) { box(ib, SOOT, q[0], q[1], py, py + H, q[2], q[3]); });
    box(ib, SOOT, -a, -d, py, py + H, a - 0.05, a); box(ib, SOOT, d, a, py, py + H, a - 0.05, a); box(ib, SOOT, -d, d, py + 3.3, py + H, a - 0.05, a);
    for (var i = 0; i < 4; i++) { var r = a - i * 0.6; box(ib, SOOT, -r, r, py + H + i * 0.22, py + H + (i + 1) * 0.22, -r, r); }
    box(ib, SOOT, -a, a, py + H + 0.9, py + H + 1.0, -a, a);
    [[-a + 0.05, 0, 1], [a - 0.05, 0, -1]].forEach(function (q) { box(ib, { c: 0x120e0c, r: 0.9 }, q[0] - 0.2, q[0] + 0.2, py + 1.4, py + 2.2, -0.4, 0.4); lampIn(F, q[0] + q[2] * 0.25, py + 1.45, 0); });
    flo(F, -a, a, -a, a, F.gy + py); flo(F, -d - 0.1, d + 0.1, a - 0.2, W / 2 + 0.4, F.gy + py);   // floor and threshold
    room(F, -a, a, -a, a + 1.4, F.gy + py - 0.3, F.gy + py + H, 'garbhagriha');
    if (deity === 'shiva' || !deity) {
      // around the Lingam: the five-hooded naga, the dripping abhisheka pot, garlands, bilva leaves, lamp stands
      for (i = 0; i < 5; i++) { var an = (i - 2) * 0.32; ib.add(new THREE.SphereGeometry(0.24, 12, 8), BRASS, Math.sin(an) * 0.42, py + 2.35 + Math.cos(an) * 0.1, -0.5 + Math.cos(an) * 0.08, 0, an, 0, 0.7, 1.0, 0.35); }
      ib.add(LG.tube([[0, py + 1.0, -1.0], [0, py + 1.6, -0.9], [0, py + 2.1, -0.65]], 0.1, 10, 6), BRASS);
      box(ib, BRASS, -0.015, 0.015, py + 2.85, py + H + 0.9, -0.015, 0.015);
      ib.add(LG.lathe([[0.02, 0], [0.22, 0.05], [0.3, 0.25], [0.22, 0.42], [0.25, 0.45]], 14), COPPER, 0, py + 2.4, 0);
      box(ib, { c: 0xdceeff, e: 0.25, r: 0.05 }, -0.006, 0.006, py + 1.45, py + 2.4, -0.006, 0.006);
      ib.add(new THREE.TorusGeometry(0.56, 0.06, 6, 28), MARIGOLD, 0, py + 1.05, 0, PI / 2);
      for (i = 0; i < 9; i++) { var la = i / 9 * PI * 2; ib.add(new THREE.ConeGeometry(0.05, 0.16, 3), LEAFG, Math.cos(la) * 0.25, py + 2.44, Math.sin(la) * 0.25, PI / 2, la, 0, 1, 1, 0.3); }
      [-1, 1].forEach(function (k) { ib.add(LG.lathe([[0.25, 0], [0.08, 0.12], [0.06, 1.1], [0.28, 1.2], [0.1, 1.3], [0.05, 1.45], [0.16, 1.5]], 12), BRASS, k * 1.7, py, 1.2); lampIn(F, k * 1.7, py + 1.52, 1.2); });
      ib.add(LG.tube([[2.9, py, -2.9], [2.9, py + 2.4, -2.9]], 0.03, 4, 6), A.GOLD);
      for (i = -1; i <= 1; i++) ib.add(LG.tube([[2.9 + i * 0.18, py + 2.4, -2.9], [2.9 + i * 0.2, py + 2.8, -2.9]], 0.025, 3, 5), A.GOLD);
      A.circCol(F.x, F.z, F.rot, 0, 0, 1.4);
      A.spot((id || 'temple') + '.lingam', F.x, F.z, F.rot, 0, F.gy + py, 1.7, PI);
    } else A.circCol(F.x, F.z, F.rot, 0, 0, 1.0);
    A.place(scene, ib, F.x, F.gy, F.z, F.rot, I.material());
  };

  /* the temple court of Rudreshwara: prakara walls, a gopuram gateway, a lotus tank and a flower-rangoli pool */
  I.templeCourt = function (scene, x, z, rot, gy) {
    var F = new Frame(x, z, rot, gy), b = LG.Builder(), WL = { c: 0xcfae86, s: S.CARVED, r: 0.85 }, ST = A.STONE;
    var X = 24, Z0 = -31, Z1 = 41, h = 4.6, t = 1.2;
    // walls with the gopuram passage at the front and a small gate to the ghats at the back
    wallX(b, WL, F, -X, X, Z1 - t, Z1, -0.6, h, [{ a: -2.2, b: 2.2, y0: -0.6, y1: h + 1 }], true);
    wallX(b, WL, F, -X, X, Z0, Z0 + t, -0.6, h, [{ a: -1.5, b: 1.5, y0: -0.6, y1: 3.2 }], true);
    [-1, 1].forEach(function (k) { wallZ(b, WL, F, Math.min(k * X, k * (X - t)), Math.max(k * X, k * (X - t)), Z0, Z1, -0.6, h, [], true); });
    for (var i = 0; i < 48; i++) { var u = -X + i * (2 * X) / 47; if (Math.abs(u) > 7.5) { b.add(LG.dome(0.32, 0.6, 8), WL, u, h, Z1 - t / 2); } b.add(LG.dome(0.32, 0.6, 8), WL, u, h, Z0 + t / 2); }
    for (i = 0; i < 64; i++) { var v = Z0 + i * (Z1 - Z0) / 63; [-1, 1].forEach(function (k) { b.add(LG.dome(0.32, 0.6, 8), WL, k * (X - t / 2), h, v); }); }
    gopuram(b, 0, -0.6, Z1 - t / 2, 15, 7, WL);
    col(F, -7.5, -2.2, Z1 - t / 2 - 4.65, Z1 - t / 2 + 4.65); col(F, 2.2, 7.5, Z1 - t / 2 - 4.65, Z1 - t / 2 + 4.65);
    // a stone path from the gopuram to the temple steps, and the rangoli pool on the way
    box(b, ST, -3.4, 3.4, -0.6, 0.12, 24.5, Z1 - t); flo(F, -3.4, 3.4, 24.5, Z1 + 4, gy + 0.12); box(b, ST, -2.2, 2.2, -0.6, 0.12, Z1 - t, Z1 + 4.6);
    [-1, 1].forEach(function (k) { box(b, A.CARVE, k * 3.55 - 0.15, k * 3.55 + 0.15, -0.6, 0.2, 28, Z1 - 5.4); });
    var py = LG.groundY.apply(null, F.w(11.5, 31.5)) - gy;   // the pool lies beside the way, never on it
    rangoliPool(scene, b, F, 11.5, 31.5, 3.4, Math.max(0.1, py));
    // the lotus tank along the north side of the court, with floating lamps
    lotusTank(scene, b, F, -18.6, 2.0, 3.6, 11.0);
    // lamp posts along the inside of the walls
    for (i = 0; i < 7; i++) { var lz = Z0 + 6 + i * 10; [-1, 1].forEach(function (k) { b.add(LG.lathe([[0.3, 0], [0.1, 0.2], [0.08, 1.6], [0.25, 1.7], [0.06, 1.8]], 10), A.CARVE, k * (X - 2.2), LG.groundY.apply(null, F.w(k * (X - 2.2), lz)) - gy, lz); A.lamp(F.x, F.z, F.rot, k * (X - 2.2), LG.groundY.apply(null, F.w(k * (X - 2.2), lz)) + 1.82, lz); }); }
    A.place(scene, b, x, gy, z, rot);
    I.reserve(x, z, 44); var gp = F.w(0, 45); I.reserve(gp[0], gp[1], 11);
  };
  function gopuram(b, x, y, z, w, tiers, look) {
    var d = w * 0.62, pw = 4.4, ph = 6.2, h = 7.5;
    // the gateway: two massive piers with carved bands, the passage through, its lintel
    [-1, 1].forEach(function (k) { box(b, look, k > 0 ? pw / 2 : -w / 2, k > 0 ? w / 2 : -pw / 2, y, y + h, z - d / 2, z + d / 2); for (var j = 0; j < 4; j++) box(b, A.STONE, k > 0 ? pw / 2 - 0.05 : -w / 2 - 0.15, k > 0 ? w / 2 + 0.15 : -pw / 2 + 0.05, y + 0.8 + j * 1.7, y + 1.0 + j * 1.7, z - d / 2 - 0.15, z + d / 2 + 0.15); });
    box(b, look, -pw / 2, pw / 2, y + ph, y + h, z - d / 2, z + d / 2);
    box(b, A.GOLD, -pw / 2, pw / 2, y + ph - 0.3, y + ph, z + d / 2 - 0.2, z + d / 2 + 0.05);
    for (var i = 0; i < tiers; i++) {
      var k2 = 1 - i / (tiers + 1.2), tw2 = w * k2, td = d * k2, th = 2.3;
      box(b, look, -tw2 / 2, tw2 / 2, y + h, y + h + th, z - td / 2, z + td / 2);
      box(b, look, -tw2 / 2 - 0.3, tw2 / 2 + 0.3, y + h + th - 0.25, y + h + th + 0.1, z - td / 2 - 0.3, z + td / 2 + 0.3);
      var n = Math.max(2, Math.round(tw2 / 1.9));
      for (var j = 0; j < n; j++) { var px = -tw2 / 2 + (j + 0.5) * tw2 / n; [1, -1].forEach(function (s) { b.add(LG.dome(0.5, 0.95, 8), look, px, y + h + th + 0.1, z + s * (td / 2 - 0.15)); b.add(LG.box(0.55, 1.4, 0.3), { c: [0xb08a62, 0x9a7a5a, 0xc09a6a][j % 3], s: S.CARVED, r: 0.85 }, px, y + h + th * 0.5, z + s * (td / 2 + 0.1)); }); }
      h += th + 0.1;
    }
    var cw = w * (1 - tiers / (tiers + 1.2));
    var vault = new THREE.CylinderGeometry(d * 0.3, d * 0.3, cw, 16, 1, false, 0, PI); vault.rotateZ(PI / 2); vault.rotateX(PI / 2);
    b.add(vault, look, x, y + h, z);
    for (i = 0; i < 7; i++) A.kalasha(b, -cw / 2 + 0.4 + i * (cw - 0.8) / 6, y + h + d * 0.3, z, 0.5);
  }
  function rangoliPool(scene, b, F, cx, cz, r, py) {
    // a round marble kerb, shallow water, and a mandala of floating petals and flower heads
    var top = py + 0.5;
    b.add(LG.lathe([[r + 0.55, -0.6], [r + 0.55, top], [r, top], [r, top - 0.4], [0.001, top - 0.4]], 40), A.MARBLE, cx, 0, cz);
    var wm = new THREE.Mesh(new THREE.CircleGeometry(r, 48).rotateX(-PI / 2), LG.waterMat({ depth: 0.35 }));
    var p = F.w(cx, cz); wm.position.set(p[0], F.gy + top - 0.06, p[1]); scene.add(wm); LG.Env && LG.Env.addWater(wm, true);
    var C = [0xff8a10, 0xffd030, 0xffffff, 0xd8104a, 0xff8a10, 0x30a040];
    for (var ring = 0; ring < 6; ring++) {
      var rr = 0.35 + ring * 0.48, n = 8 + ring * 8;
      for (var i = 0; i < n; i++) { var a = i / n * PI * 2 + (ring % 2) * PI / n; b.add(new THREE.SphereGeometry(ring === 5 ? 0.1 : 0.12, 8, 4), { c: C[ring], s: S.SILK, r: 0.75 }, cx + Math.cos(a) * rr, top - 0.05, cz + Math.sin(a) * rr, 0, -a, 0, ring === 5 ? 1.6 : 1, 0.35, ring === 5 ? 0.6 : 1); }
    }
    b.add(new THREE.SphereGeometry(0.28, 12, 6), { c: 0xff3a6a, s: S.SILK, r: 0.7 }, cx, top - 0.04, cz, 0, 0, 0, 1, 0.5, 1);
    A.circCol(F.x, F.z, F.rot, cx, cz, r + 0.5);
    for (i = 0; i < 12; i++) { var la = i / 12 * PI * 2; A.lamp(F.x, F.z, F.rot, cx + Math.cos(la) * (r + 0.3), F.gy + top + 0.02, cz + Math.sin(la) * (r + 0.3)); }
  }
  function lotusTank(scene, b, F, cx, cz, hw, hd) {
    var gyl = LG.groundY.apply(null, F.w(cx, cz)) - F.gy, top = gyl + 0.55;
    // kerb, steps inside, the water and lotus
    [[-hw - 0.5, hw + 0.5, -hd - 0.5, -hd], [-hw - 0.5, hw + 0.5, hd, hd + 0.5], [-hw - 0.5, -hw, -hd, hd], [hw, hw + 0.5, -hd, hd]].forEach(function (q) { box(b, A.STONE, cx + q[0], cx + q[1], gyl - 0.6, top, cz + q[2], cz + q[3]); });
    box(b, A.STONE, cx - hw, cx + hw, gyl - 0.6, top - 0.75, cz - hd, cz + hd);
    var wg = new THREE.PlaneGeometry(hw * 2, hd * 2).rotateX(-PI / 2), wm = new THREE.Mesh(wg, LG.waterMat({ depth: 0.6 }));
    var p = F.w(cx, cz); wm.position.set(p[0], F.gy + top - 0.15, p[1]); wm.rotation.y = F.rot; scene.add(wm); LG.Env && LG.Env.addWater(wm, true);
    var r = K.rng(31);
    for (var i = 0; i < 26; i++) {
      var lx = cx + (r() - 0.5) * hw * 1.8, lz = cz + (r() - 0.5) * hd * 1.8, s = 0.3 + r() * 0.25;
      b.add(new THREE.CircleGeometry(s, 14, 0.3, PI * 2 - 0.3).rotateX(-PI / 2), { c: 0x2e6a22, s: S.LEAF, r: 0.5 }, lx, top - 0.13, lz, 0, r() * 6, 0);
      if (i % 3 === 0) for (var k = 0; k < 8; k++) { var pa = k / 8 * PI * 2; b.add(new THREE.SphereGeometry(0.09, 8, 4), { c: k % 2 ? 0xffb0c8 : 0xff7aa0, s: S.SILK, r: 0.6 }, lx + Math.cos(pa) * 0.08, top - 0.04, lz + Math.sin(pa) * 0.08, -0.6 * Math.cos(pa), -pa, 0, 0.7, 1.4, 0.5); }
      if (i % 2 === 1) { var lp = F.w(lx, lz); LG.lamps.push([lp[0], F.gy + top - 0.12, lp[1], 'float']); }
    }
    col(F, cx - hw - 0.5, cx + hw + 0.5, cz - hd - 0.5, cz + hd + 0.5);
  }

  /* ================================================================ every frame */
  var _v = new V3(), lastP = new V3(), pv = 0;
  /* k: 1 opening (latch, then the hinges), 0 closing (hinges), 2 shut (the leaf meets the frame) */
  I.doorSound = function (d, k, v) {
    var A = K.audio, big = d.heavy || d.w > 4;
    if (k === 2) { A.noise(0.16, { vol: 0.16 * v, freq: big ? 260 : 420, slide: 70 }); A.tone(big ? 62 : 96, 0.2, { vol: 0.14 * v, slide: 44 }); A.noise(0.04, { vol: 0.06 * v, type: 'bandpass', freq: 2600, q: 5, delay: 0.03 }); return; }
    if (k === 1) { A.noise(0.035, { vol: 0.09 * v, type: 'bandpass', freq: 2300, q: 4 }); A.tone(1450, 0.05, { type: 'triangle', vol: 0.02 * v, slide: 900 }); }
    var f0 = big ? 74 : 150 + Math.random() * 50;
    for (var i = 0; i < 3; i++) A.tone(f0 * (1 + i * 0.13), 0.3, { type: 'sawtooth', vol: 0.012 * v, attack: 0.09, slide: f0 * (1.35 - i * 0.2), delay: 0.05 + i * 0.17 });
    A.noise(0.6, { vol: 0.035 * v, type: 'bandpass', freq: big ? 330 : 620, slide: big ? 520 : 1150, q: 7, attack: 0.12, delay: 0.04 });
  };
  I.update = function (dt, t, ppos, cam) {
    if (dt > 0) { var sp = Math.min(30, Math.hypot(ppos.x - lastP.x, ppos.z - lastP.z) / dt); pv += (sp - pv) * Math.min(1, dt * 8); lastP.copy(ppos); }
    if (I.lod) for (var li = 0; li < I.lod.length; li++) I.lod[li](cam);
    I.doors.forEach(function (d) {
      var dd = Math.hypot(ppos.x - d.x, ppos.z - d.z), near = dd < Math.max(3.2, d.w * 0.5 + 1.6) + pv * 0.22 && Math.abs(ppos.y - d.y) < 3, was = d.want;
      if (d.auto) d.want = near ? 1 : 0;
      else if (!near && d.manualT != null) { d.manualT -= dt; if (d.manualT < 0) { d.want = 0; d.manualT = null; } }
      if (d.want && !was) d.was = 0;
      if (d.want !== d.was) {      // it starts to move: a door swings away from whoever pushes it, with a creak
        d.was = d.want;
        if (d.want && d.open < 0.03 && !d.hand) { var F = d.F, lx = (ppos.x - F.x) * F.c - (ppos.z - F.z) * F.s, lz = (ppos.x - F.x) * F.s + (ppos.z - F.z) * F.c; d.swing = (d.along === 'x' ? lz : lx) > d.at ? -1 : 1; }
        if (dd < 14) I.doorSound(d, d.want, 1 - dd / 16);
      }
      if (d.open === d.want) return;
      // the push builds up, the leaf swings on by its own weight and settles
      d.vel = (d.vel || 0) + ((d.want - d.open) * (d.heavy ? 14 : 30) - (d.vel || 0) * (d.heavy ? 6.4 : 8.2)) * Math.min(dt, 0.04);
      d.open += d.vel * Math.min(dt, 0.04);
      if (d.want === 0 && d.open <= 0.004) { d.open = 0; d.vel = 0; if (dd < 14) I.doorSound(d, 2, 1 - dd / 16); }
      else if (d.want === 1 && Math.abs(1 - d.open) < 0.002 && Math.abs(d.vel) < 0.01) { d.open = 1; d.vel = 0; }
      doorPose(d);
    });
    // people inside: only near ones are drawn and animated
    I.npcs.forEach(function (n) {
      // people behind walls are only drawn when the camera is in their building (or close to them)
      var dc = Math.hypot(cam.x - n.x, cam.z - n.z), inB = I.camR && Math.abs(I.camR.x - n.fx) < 0.5 && Math.abs(I.camR.z - n.fz) < 0.5;
      var near = dc < 95 && (n.open || inB || dc < 34); n.per.root.visible = near; if (!near) return;
      n.t += dt; if (n.talkT > 0) n.talkT -= dt;
      var dp = Math.hypot(ppos.x - n.x, ppos.z - n.z);
      if (dp < 3.2) { var face = Math.atan2(ppos.x - n.x, ppos.z - n.z); n.per.root.rotation.y = K.dampAngle(n.per.root.rotation.y, face, 3, dt); }
      n.per.pose(n.talkT > 0 ? 'talk' : n.pose === 'talk' ? (Math.sin(n.t * 0.35) > 0 ? 'talk' : 'idle') : n.pose, dt, {});
    });
  };
  var HOUSE_SAY = ['Long live the king and queen!', 'One moment, I am cooking!', 'Thank you for keeping us safe.', 'Shh! The baby is asleep.', 'Bless our home.'];
  /* what the player can do here (offer(label, fn) shows the E prompt) */
  I.interact = function (p, offer, game) {
    var st = game.state, done = false;
    I.doors.forEach(function (d) { if (done || d.auto) return; if (Math.hypot(p.x - d.x, p.z - d.z) < 2.8 && Math.abs(p.y - d.y) < 2.5) { done = true; offer(d.open > 0.5 ? 'Close the door' : d.label, function () { if (d.open > 0.5) { d.want = 0; } else { d.want = 1; d.manualT = 25; K.audio.ui(); if (d.msg) K.hud.toast(d.msg); else if (d.locked) K.hud.toast('The iron doors of the treasury swing open'); } }); } });
    if (done) return true;
    for (var i = 0; i < I.trade.length; i++) { var sh = I.trade[i]; if (Math.hypot(p.x - sh.x, p.z - sh.z) < 2.6 && Math.abs(p.y - sh.y) < 1.5) { offer('Trade with the ' + sh.T.name.toLowerCase(), function () { I.openTrade(sh, game); }); return true; } }
    var tr = LG.spots.treasury; if (tr && Math.hypot(p.x - tr.x, p.z - tr.z) < 3.5 && Math.abs(p.y - tr.y) < 1.5) {
      if ((st.tributeDay || 0) !== st.day + ':' + (st.year || 0)) { offer('Count the royal tribute', function () { var g = 120 + Math.round((st.prosperity || 50) * 2.4); st.gold += g; st.tributeDay = st.day + ':' + (st.year || 0); K.hud.toast('Tribute: +' + g + ' suvarna'); K.audio.ui(); }); return true; }
    }
    var th = LG.spots['throne.hall']; if (th && Math.hypot(p.x - th.x, p.z - th.z) < 2.6 && st.ch > 0) { offer('Hold court from the Simhasana', function () { LG.UI.open('court'); }); return true; }
    var lgs = ['rudra.lingam', 'kula.lingam'];
    for (var li = 0; li < lgs.length; li++) {
      var lg = LG.spots[lgs[li]]; if (lg && Math.hypot(p.x - lg.x, p.z - lg.z) < 3.0 && Math.abs(p.y - lg.y) < 1.5) {
        offer('Offer abhisheka to the Lingam', function () { st.dharma = Math.min(100, (st.dharma || 0) + 1); st.tejas = Math.min(100, st.tejas + 25); K.hud.say('The priest', 'Om Namah Shivaya.', 3800); K.audio.ui(); });
        return true;
      }
    }
    // a knock at a house door in the town
    for (i = 0; i < (LG.houseDoors || []).length; i++) {
      var hd = LG.houseDoors[i]; if (Math.abs(p.x - hd[0]) > 1.5 || Math.abs(p.z - hd[2]) > 1.5 || Math.abs(p.y - hd[1]) > 1.4) continue;
      offer('Knock on the door', (function (h) { return function () {
        [0, 0.17, 0.34].forEach(function (d) { K.audio.noise(0.05, { vol: 0.16, freq: 520, slide: 180, delay: d }); K.audio.tone(170, 0.07, { vol: 0.1, slide: 120, delay: d }); });
        var now = Date.now(); if (h.busy && now < h.busy) return; h.busy = now + 9000;
        setTimeout(function () { K.hud.say('From inside', HOUSE_SAY[(h.n = (h.n == null ? h[3] : h.n + 1)) % HOUSE_SAY.length], 3200); }, 900);
      }; })(hd)); return true;
    }
    for (i = 0; i < I.npcs.length; i++) { var n = I.npcs[i]; if (n.lines && n.per.root.visible && Math.hypot(p.x - n.x, p.z - n.z) < 2.4) { offer('Speak with ' + n.name, function () { K.hud.say(n.name, LG.pick(Math.random, n.lines), 4500); n.talkT = 4; }); return true; } }
    return false;
  };
  /* keep the camera inside the room the player stands in */
  /* which room the head is in: {R} with its real floor and ceiling heights */
  I.roomAt = function (tx, ty, tz) {
    for (var i = 0; i < I.rooms.length; i++) {
      var R = I.rooms[i], ex = tx - R.x, ez = tz - R.z, lx = ex * R.c - ez * R.s, lz = ex * R.s + ez * R.c;
      if (lx >= R.x0 - 0.7 && lx <= R.x1 + 0.7 && lz >= R.z0 - 0.7 && lz <= R.z1 + 0.7 && ty >= R.y0 && ty <= R.y1 + 0.3) return R;
    }
    return null;
  };
  I.camClamp = function (tx, ty, tz, cp) {
    I.camR = null;
    for (var i = 0; i < I.rooms.length; i++) {
      var R = I.rooms[i], ex = tx - R.x, ez = tz - R.z, lx = ex * R.c - ez * R.s, lz = ex * R.s + ez * R.c;
      if (lx < R.x0 || lx > R.x1 || lz < R.z0 || lz > R.z1 || ty < R.y0 || ty > R.y1 + 0.5) continue;
      var cx = cp.x - R.x, cz = cp.z - R.z, clx = cx * R.c - cz * R.s, clz = cx * R.s + cz * R.c, m = 0.35;
      clx = Math.max(R.x0 + m, Math.min(R.x1 - m, clx)); clz = Math.max(R.z0 + m, Math.min(R.z1 - m, clz));
      cp.x = R.x + clx * R.c + clz * R.s; cp.z = R.z - clx * R.s + clz * R.c;
      cp.y = Math.max(R.y0 + 0.6, Math.min(R.y1 - 0.4, cp.y));
      I.camR = R; return R;
    }
    return null;
  };
})();
