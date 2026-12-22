/* =====================================================================================
   THE LAND OF THE GODS · architecture. Every building is procedural and merged per
   structure into one draw call with carved stone, marble, gold, plaster and silk.

   Nagara temples (curving shikhara, urushringas, amalaka, kalasha), a Dravidian gopuram,
   the Vajra Mahal palace (arcades, jharokhas, chhatris, a marble dome, charbagh garden),
   town houses, markets, walls, the desert fort, the rakshasa camp and every god's shrine.

   LG.colliders  [{x,z,r}] circles and [{x,z,hw,hd,c,s}] boxes that block the player
   LG.floors     walkable platforms [{x,z,hw,hd,c,s,y}] (steps are ramps)
   LG.lamps      [x,y,z] oil-lamp positions that glow at night
   LG.spots      named positions used by the story (altars, thrones, gates ...)
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, K = OASIS.Kit, PI = Math.PI;
  var S = LG.S;
  LG.colliders = []; LG.floors = []; LG.lamps = []; LG.spots = {}; LG.flags = [];

  var STONE = { c: 0xd8b08a, s: S.SANDSTONE, r: 0.85 };
  var CARVE = { c: 0xd4a983, s: S.CARVED, r: 0.85 };
  var RED = { c: 0xb8674a, s: S.CARVED, r: 0.85 };
  var MARBLE = { c: 0xf2ece2, s: S.MARBLE, r: 0.35 };
  var GOLD = { c: 0xffc45a, s: S.GOLD, m: 1, r: 0.28 };
  var DARK = { c: 0x2a2220, s: S.SANDSTONE, r: 0.8 };
  var LIT = { c: 0x2a2220, s: S.SANDSTONE, r: 0.8, e: -1.0 };   // a dark opening that glows with lamplight after dark
  var WOOD = { c: 0x6a4428, s: S.WOOD, r: 0.7 };
  var SAFF = { c: 0xff8a1a, s: S.SILK, r: 0.7, w: 1 };
  // the helpers and stone looks, shared with interior.js (function declarations below are hoisted)
  LG.A = { place: place, tw: tw, boxCol: boxCol, circCol: circCol, floor: floor, lamp: lamp, spot: spot, steps: steps, kalasha: kalasha, flag: flag,
    STONE: STONE, CARVE: CARVE, RED: RED, MARBLE: MARBLE, GOLD: GOLD, DARK: DARK, WOOD: WOOD, SAFF: SAFF };

  /* place a merged structure */
  function place(scene, b, x, y, z, rot, mat) {
    var m = b.mesh(mat || LG.MAT.world);
    m.position.set(x, y, z); m.rotation.y = rot || 0; m.updateMatrix(); scene.add(m);
    return m;
  }
  /* local -> world for a structure at (x,z) rotated by rot */
  function tw(x, z, rot, lx, lz) { var c = Math.cos(rot), s = Math.sin(rot); return [x + lx * c + lz * s, z - lx * s + lz * c]; }
  function boxCol(x, z, rot, lx, lz, hw, hd) { var p = tw(x, z, rot, lx, lz); LG.colliders.push({ x: p[0], z: p[1], hw: hw, hd: hd, c: Math.cos(rot), s: Math.sin(rot) }); }
  function circCol(x, z, rot, lx, lz, r) { var p = tw(x, z, rot, lx, lz); LG.colliders.push({ x: p[0], z: p[1], r: r }); }
  function floor(x, z, rot, lx, lz, hw, hd, y, ramp) { var p = tw(x, z, rot, lx, lz); LG.floors.push({ x: p[0], z: p[1], hw: hw, hd: hd, c: Math.cos(rot), s: Math.sin(rot), y: y, ramp: ramp || null }); }
  function lamp(x, z, rot, lx, ly, lz) { var p = tw(x, z, rot, lx, lz); LG.lamps.push([p[0], ly, p[1]]); }
  function spot(name, x, z, rot, lx, ly, lz, face) { var p = tw(x, z, rot, lx, lz); LG.spots[name] = { x: p[0], y: ly, z: p[1], rot: rot + (face || 0) }; }

  /* stepped moulded plinth (adhisthana): stack of slabs with alternating set-backs */
  function plinth(b, w, d, h, look, steps) {
    var y = 0, n = steps || 5;
    for (var i = 0; i < n; i++) {
      var th = h / n, inset = (i % 2 ? 0.25 : 0) + i * 0.1;
      b.add(LG.box(w - inset * 2, th, d - inset * 2), i === n - 1 ? CARVE : look, 0, y + th / 2, 0);
      y += th;
    }
    return y;
  }
  /* a flight of steps from y0 down to 0 along +z, centred at (x, z0) */
  function steps(b, x, z0, w, h, look) {
    var n = Math.max(2, Math.round(h / 0.22)), run = 0.36;
    for (var i = 0; i < n; i++) { var hh = h * (n - i) / n; b.add(LG.box(w, hh, run), look || STONE, x, hh / 2, z0 + i * run + run / 2); }
    // balustrade blocks with elephant-trunk ends
    b.add(LG.box(0.4, h * 0.6, n * run), CARVE, x - w / 2 - 0.2, h * 0.3, z0 + n * run / 2);
    b.add(LG.box(0.4, h * 0.6, n * run), CARVE, x + w / 2 + 0.2, h * 0.3, z0 + n * run / 2);
    return n * run;
  }
  /* kalasha: the golden pot finial */
  function kalasha(b, x, y, z, s) {
    s = s || 1;
    b.add(LG.lathe([[0.05, 0], [0.42, 0.1], [0.55, 0.45], [0.4, 0.8], [0.18, 0.95], [0.28, 1.1], [0.12, 1.3], [0.2, 1.5], [0.02, 2.2]], 14), GOLD, x, y, z, 0, 0, 0, s, s, s);
  }
  /* a flag on a pole that waves in the wind */
  function flag(scene, x, y, z, color, size) {
    size = size || 1;
    var g = new THREE.PlaneGeometry(1.6 * size, 0.9 * size, 8, 3); g.translate(0.8 * size, 0, 0);
    var p = g.attributes.position, sw = new Float32Array(p.count);
    for (var i = 0; i < p.count; i++) sw[i] = p.getX(i) / (1.6 * size) * 2.2;
    g.setAttribute('sway', new THREE.BufferAttribute(sw, 1));
    var b = LG.Builder(); b.add(g, { c: color, s: S.SILK, r: 0.8, w: 1 }, 0, 0, 0);
    // a triangular pennant: trim the bottom corner
    var m = b.mesh(LG.MAT.foliage); m.position.set(x, y, z); m.updateMatrix(); scene.add(m);
    LG.flags.push(m); return m;
  }

  /* ---------------------------------------------------------------- Nagara temple */
  /* o: {h (tower height), w (sanctum width), mandapa:true, nandi:true, color:look, gold:true, deity:'shiva'|...} */
  LG.temple = function (scene, x, z, rot, o) {
    o = o || {};
    var b = LG.Builder(), H = o.h || 28, W = o.w || 9, look = o.look || CARVE, gy = LG.groundY(x, z);
    var jag = 2.2;  // jagati platform
    var JW = W + 16, JD = W * 2.6 + 18;
    b.add(LG.box(JW, jag, JD), STONE, 0, jag / 2, -JD * 0.12);
    var py = jag + plinth(b, W + 2, W + 2, 2.2, look, 6);
    // sanctum walls with offset projections and deep niches
    var wallH = W * 0.75;
    if (LG.Interior) LG.Interior.sanctum(scene, b, new LG.Interior.Frame(x, z, rot, gy), W, py, wallH, look, o.deity, o.id);   // a hollow garbhagriha you can enter
    else b.add(LG.box(W, wallH, W), look, 0, py + wallH / 2, 0);
    for (var sd = 0; sd < 4; sd++) {
      var a = sd * PI / 2, cx = Math.sin(a), cz = Math.cos(a);
      if (sd === 0) continue;
      b.add(LG.box(W * 0.36, wallH * 0.92, 0.7), look, cx * (W / 2 + 0.3), py + wallH * 0.46, cz * (W / 2 + 0.3), 0, a, 0);
      // niche with a deity panel (dark recess + carved figure block)
      b.add(LG.box(W * 0.2, wallH * 0.5, 0.25), DARK, cx * (W / 2 + 0.62), py + wallH * 0.45, cz * (W / 2 + 0.62), 0, a, 0);
      b.add(LG.lathe([[0.3, 0], [0.38, 0.4], [0.26, 1.1], [0.32, 1.5], [0.16, 1.9], [0.2, 2.2], [0.0, 2.4]], 8), look, cx * (W / 2 + 0.7), py + wallH * 0.22, cz * (W / 2 + 0.7), 0, 0, 0, W * 0.07, W * 0.09, W * 0.05);
      // pilasters
      [-1, 1].forEach(function (s2) { b.add(LG.box(0.5, wallH, 0.5), look, cx * (W / 2 + 0.2) + cz * s2 * W * 0.42, py + wallH / 2, cz * (W / 2 + 0.2) - cx * s2 * W * 0.42); });
    }
    // cornice
    b.add(LG.box(W + 1.4, 0.6, W + 1.4), look, 0, py + wallH + 0.3, 0);
    var ty = py + wallH + 0.6;
    // the main shikhara + clustered urushringas
    b.add(LG.tower(H, W * 0.62, { rathas: 2, ridges: 11, curve: 1.7, top: 0.3 }), look, 0, ty, 0);
    for (sd = 0; sd < 4; sd++) {
      a = sd * PI / 2 + (sd === 0 ? 0 : 0);
      var hh = H * 0.55, ux = Math.sin(a) * W * 0.45, uz = Math.cos(a) * W * 0.45;
      b.add(LG.tower(hh, W * 0.28, { rathas: 1, ridges: 7, curve: 1.6, top: 0.32 }), look, ux, ty, uz);
      b.add(LG.amalaka(W * 0.12, W * 0.05, 18), look, ux, ty + hh + W * 0.03, uz);
      kalasha(b, ux, ty + hh + W * 0.08, uz, W * 0.05);
      // smaller ones on the corners
      var cx2 = Math.sin(a + PI / 4) * W * 0.55, cz2 = Math.cos(a + PI / 4) * W * 0.55;
      b.add(LG.tower(H * 0.32, W * 0.18, { rathas: 1, ridges: 5, curve: 1.5, top: 0.35 }), look, cx2, ty, cz2);
      b.add(LG.amalaka(W * 0.08, W * 0.035, 14), look, cx2, ty + H * 0.32 + W * 0.02, cz2);
    }
    // the front sukanasi (gable) facing the mandapa
    b.add(LG.tower(H * 0.42, W * 0.32, { rathas: 1, ridges: 6, top: 0.5 }), look, 0, ty, W * 0.55, 0, 0, 0, 1, 1, 0.6);
    var topY = ty + H;
    b.add(LG.cyl(W * 0.19, W * 0.19, 0.6, 16), look, 0, topY + 0.3, 0);
    b.add(LG.amalaka(W * 0.3, W * 0.12, 32), look, 0, topY + 0.6 + W * 0.1, 0);
    b.add(LG.cyl(W * 0.12, W * 0.18, 0.5, 16), look, 0, topY + 0.85 + W * 0.2, 0);
    kalasha(b, 0, topY + 1.1 + W * 0.2, 0, W * 0.11);
    // the doorway to the sanctum: carved frame with gold
    if (!LG.Interior) b.add(LG.box(2.2, 3.4, 0.4), DARK, 0, py + 1.7, W / 2 + 0.05);
    b.add(LG.box(3.2, 0.5, 0.6), GOLD, 0, py + 3.6, W / 2 + 0.1);
    [-1, 1].forEach(function (s2) { b.add(LG.box(0.45, 3.6, 0.6), look, s2 * 1.35, py + 1.8, W / 2 + 0.1); });
    // the mandapa: pillared hall with a pyramid of stepped roofs
    var md = W * 1.25, mz = W / 2 + md / 2 + 0.5;
    if (o.mandapa !== false) {
      b.add(LG.box(md + 2, 1, md + 2), look, 0, py - 0.5, mz);
      var pil = LG.pillar(b, 4.6, 0.3);
      for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { if ((i === 1 || i === 2) && (j === 1 || j === 2)) continue; pil(-md / 2 + 0.6 + i * (md - 1.2) / 3, py, mz - md / 2 + 0.6 + j * (md - 1.2) / 3, look, true); }
      var ry = py + 5.3;
      for (i = 0; i < 6; i++) { var rw = md + 2 - i * (md / 6.5); b.add(LG.box(rw, 0.55, rw), look, 0, ry + i * 0.95, mz); b.add(LG.box(rw - 0.4, 0.4, rw - 0.4), look, 0, ry + i * 0.95 + 0.48, mz); }
      b.add(LG.amalaka(md * 0.12, md * 0.05, 18), look, 0, ry + 6 * 0.95 + 0.4, mz);
      kalasha(b, 0, ry + 6 * 0.95 + 0.8, mz, md * 0.05);
      // bells at the entrance
      [-1.5, 1.5].forEach(function (bx) { b.add(LG.lathe([[0.02, 0], [0.3, 0.05], [0.25, 0.4], [0.12, 0.6], [0.02, 0.62]], 10), GOLD, bx, py + 3.6, mz + md / 2 - 0.3); lamp(x, z, rot, bx, gy + py + 1.2, mz + md / 2 + 0.3); });
      if (!LG.Interior) boxCol(x, z, rot, 0, 0, W / 2 + 0.8, W / 2 + 0.8);
      floor(x, z, rot, 0, mz, md / 2 + 1, md / 2 + 1, gy + py);
    }
    floor(x, z, rot, 0, -JD * 0.12, JW / 2, JD / 2, gy + jag);
    // steps up to the jagati and the plinth
    var front = -JD * 0.12 + JD / 2;
    steps(b, 0, front, 6, jag, STONE);
    floor(x, z, rot, 0, front + 0.9, 3, 0.9, gy + jag, { from: gy, dir: 1 });
    var mFront = mz + md / 2 + 1;
    steps(b, 0, mFront, 4, py - jag, CARVE);
    // translate those steps up to the jagati
    // (built from 0: lift by drawing a filler block underneath)
    b.add(LG.box(4, jag, 2.5), STONE, 0, jag / 2, mFront + 1.2);
    floor(x, z, rot, 0, mFront + 1.0, 2, 1.0, gy + py, { from: gy + jag, dir: 1 });
    // the deity within: a softly glowing linga / murti on its pedestal
    var gb = LG.Builder();
    if (o.deity === 'shiva' || !o.deity) {
      gb.add(LG.lathe([[1.3, 0], [1.3, 0.3], [1.0, 0.45], [1.0, 0.75], [1.35, 0.95], [0.05, 1.0]], 24), { c: 0x2a2a2e, s: S.MARBLE, r: 0.3 }, 0, py, 0);
      gb.add(LG.box(0.6, 0.15, 1.2), { c: 0x2a2a2e, s: S.MARBLE, r: 0.3 }, 0, py + 0.92, 1.1);
      gb.add(LG.lathe([[0.45, 0], [0.46, 0.8], [0.4, 1.15], [0.22, 1.38], [0.02, 1.45]], 24), { c: 0x1a1a1e, s: S.MARBLE, r: 0.18, m: 0.1 }, 0, py + 0.98, 0);
      gb.add(new THREE.TorusGeometry(0.47, 0.05, 6, 24), { c: 0xff7a2a, e: 0.6, s: S.SILK }, 0, py + 1.5, 0, PI / 2);
      gb.add(LG.box(0.7, 0.04, 0.02), { c: 0xeeeeee, e: 0.4 }, 0, py + 1.8, 0.46); gb.add(LG.box(0.7, 0.04, 0.02), { c: 0xeeeeee, e: 0.4 }, 0, py + 1.9, 0.455); gb.add(LG.box(0.7, 0.04, 0.02), { c: 0xeeeeee, e: 0.4 }, 0, py + 2.0, 0.45);
    } else {
      gb.add(LG.box(1.6, 0.8, 1.2), { c: 0x2a2a2e, s: S.MARBLE, r: 0.3 }, 0, py + 0.4, 0);
      gb.add(LG.lathe([[0.4, 0], [0.5, 0.6], [0.35, 1.4], [0.42, 1.8], [0.2, 2.3], [0.3, 2.6], [0.0, 3.0]], 12), o.idol || GOLD, 0, py + 0.8, 0);
    }
    place(scene, gb, x, gy, z, rot);
    var light = new THREE.PointLight(0xffb060, 1.6, 14, 2); var lp = tw(x, z, rot, 0, W * 0.3); light.position.set(lp[0], gy + py + 2.2, lp[1]); scene.add(light);
    // diyas along the platform edge
    for (i = -3; i <= 3; i++) { lamp(x, z, rot, i * 2.2, gy + jag + 0.1, front - 0.3); }
    // Nandi, the bull, faces the sanctum
    if (o.nandi) { var nb = LG.Builder(); LG.nandi(nb, 0, 0, 0, 1.2); b.add(LG.box(3, 1.2, 4), CARVE, 0, py - 0.4, mz + md / 2 + 4.2 - 3); place(scene, nb, tw(x, z, rot, 0, mFront - 1.6)[0], gy + py + 0.2, tw(x, z, rot, 0, mFront - 1.6)[1], rot + PI); }
    // dhvaja stambha: the golden flag pillar
    var fz = front - 5;
    b.add(LG.box(1.6, 1.4, 1.6), CARVE, 0, jag + 0.7, fz);
    b.add(LG.cyl(0.18, 0.26, 12, 10), GOLD, 0, jag + 7.4, fz);
    for (i = 0; i < 8; i++) b.add(new THREE.TorusGeometry(0.26, 0.05, 6, 14), GOLD, 0, jag + 2 + i * 1.3, fz, PI / 2);
    var fp = tw(x, z, rot, 0, fz); flag(scene, fp[0], gy + jag + 12.6, fp[1], o.flag || 0xff7a1a, 2.0);
    var m = place(scene, b, x, gy, z, rot, LG.MAT.monument);
    // tall wild grass and ferns grow up against the old platform (they sway in the wind)
    var gb = LG.Builder(), gr = K.rng(Math.floor(x * 7 + z)), tall = new THREE.PlaneGeometry(0.07, 1.1, 1, 4); tall.translate(0, 0.55, 0);
    var tp = tall.attributes.position; for (i = 0; i < tp.count; i++) { var ty = tp.getY(i); tp.setX(i, tp.getX(i) * (1 - ty / 1.15)); tp.setZ(i, ty * ty * 0.22); }
    for (i = 0; i < 90; i++) {
      var side = Math.floor(gr() * 4), u = gr() - 0.5, off = 0.6 + gr() * 2.4, gx, gz;
      if (side < 2) { gx = u * JW; gz = -JD * 0.12 + (side ? 1 : -1) * (JD / 2 + off); } else { gx = (side === 2 ? 1 : -1) * (JW / 2 + off); gz = -JD * 0.12 + u * JD; }
      if (Math.abs(gx) < 4 && gz > 0) continue;   // keep the approach to the door clear
      var gw = tw(x, z, rot, gx, gz), gh = LG.groundY(gw[0], gw[1]) - gy, n = 5 + Math.floor(gr() * 5), tint = gr();
      for (var j = 0; j < n; j++) { var ga = gr() * 6.28, gd = gr() * 0.3; gb.add(tall, { c: tint < 0.3 ? 0xa89a4a : 0x5a7a2a, r: 0.85, w: 1 }, gx + Math.cos(ga) * gd, gh, gz + Math.sin(ga) * gd, (gr() - 0.5) * 0.5, ga, (gr() - 0.5) * 0.5, 1, 0.6 + gr() * 0.8, 1); }
    }
    LG.MAT.tallGrass = LG.MAT.tallGrass || LG.mat({ wind: true, side: THREE.DoubleSide, bump: 0, fade: 60 });
    place(scene, gb, x, gy, z, rot, LG.MAT.tallGrass);
    spot((o.id || 'temple') + '.altar', x, z, rot, 0, gy + py, W / 2 + 2.2, PI);
    spot((o.id || 'temple') + '.door', x, z, rot, 0, gy + jag, front + 3, PI);
    return { mesh: m, top: gy + topY, py: gy + py };
  };

  /* Nandi: Shiva's bull, seated */
  LG.nandi = function (b, x, y, z, s) {
    var L = { c: 0x3a3a3e, s: S.MARBLE, r: 0.25 }, G = { c: 0xffc45a, s: S.GOLD, m: 1, r: 0.3 };
    var body = new THREE.SphereGeometry(1, 20, 14); body.scale(0.75, 0.62, 1.4);
    b.add(body, L, x, y + 0.7 * s, z, 0, 0, 0, s, s, s);
    b.add(new THREE.SphereGeometry(0.5, 14, 10), L, x, y + 1.25 * s, z + 0.55 * s, 0, 0, 0, s * 0.9, s * 1.1, s * 0.9);   // hump
    b.add(new THREE.SphereGeometry(0.42, 14, 10).scale(0.8, 0.95, 1.25), L, x, y + 1.35 * s, z + 1.45 * s, 0.3, 0, 0, s, s, s);  // head
    b.add(LG.cyl(0.15, 0.2, 0.4, 10), L, x, y + 1.15 * s, z + 1.85 * s, PI / 2.4, 0, 0, s, s, s);   // muzzle
    [-1, 1].forEach(function (k) {
      b.add(LG.tube([[0, 0, 0], [k * 0.2, 0.15, 0], [k * 0.28, 0.35, -0.05]], 0.05, 6, 5), L, x + k * 0.22 * s, y + 1.6 * s, z + 1.4 * s, 0, 0, 0, s, s, s);  // horns
      b.add(new THREE.SphereGeometry(0.15, 8, 6).scale(1.6, 0.5, 1), L, x + k * 0.38 * s, y + 1.45 * s, z + 1.35 * s, 0, 0, k * 0.4, s, s, s);   // ears
      b.add(LG.cyl(0.12, 0.14, 0.8, 8), L, x + k * 0.45 * s, y + 0.3 * s, z + 0.9 * s, PI / 2, 0, 0, s, s, s);   // folded forelegs
    });
    b.add(new THREE.TorusGeometry(0.48, 0.07, 8, 20), G, x, y + 1.12 * s, z + 1.05 * s, 0.9, 0, 0, s, s, s);   // garland collar
    b.add(new THREE.SphereGeometry(0.1, 8, 6), G, x, y + 0.95 * s, z + 1.35 * s, 0, 0, 0, s, s, s);           // bell
    b.add(LG.box(1.4, 0.06, 1.6), { c: 0xb8202a, s: S.SILK, r: 0.6 }, x, y + 1.15 * s, z - 0.1, 0, 0, 0, s, s, s);   // saddle cloth
  };

  /* ---------------------------------------------------------------- Dravidian gopuram (south-Indian tower gate) */
  LG.gopuram = function (b, x, y, z, w, tiers, look) {
    look = look || CARVE;
    var d = w * 0.6, h = 0;
    b.add(LG.box(w, 5, d), STONE, x, y + 2.5, z);
    b.add(LG.box(w * 0.3, 4, d + 0.2), DARK, x, y + 2, z);
    h = 5;
    for (var i = 0; i < tiers; i++) {
      var k = 1 - i / (tiers + 1.5), tw2 = w * k, td = d * k, th = 2.4;
      b.add(LG.box(tw2, th, td), look, x, y + h + th / 2, z);
      b.add(LG.box(tw2 + 0.5, 0.35, td + 0.5), look, x, y + h + th, z);
      // rows of miniature shrines (kudu) along each tier
      var n = Math.max(2, Math.round(tw2 / 2.4));
      for (var j = 0; j < n; j++) { var px = x - tw2 / 2 + (j + 0.5) * tw2 / n; b.add(LG.dome(0.55, 1.0, 8), look, px, y + h + th + 0.3, z + td / 2 - 0.2); b.add(LG.dome(0.55, 1.0, 8), look, px, y + h + th + 0.3, z - td / 2 + 0.2); }
      h += th + 0.35;
    }
    // the barrel-vault crown with its row of golden kalashas
    var cw = w * (1 - tiers / (tiers + 1.5));
    var vault = new THREE.CylinderGeometry(d * 0.32, d * 0.32, cw, 16, 1, false, 0, PI); vault.rotateZ(PI / 2); vault.rotateX(PI / 2);
    b.add(vault, look, x, y + h, z);
    for (i = 0; i < 5; i++) kalasha(b, x - cw / 2 + 0.5 + i * (cw - 1) / 4, y + h + d * 0.3, z, 0.55);
    return h + d * 0.6;
  };

  /* ---------------------------------------------------------------- chhatri: domed pavilion on four pillars */
  function chhatri(b, x, y, z, r, look, domeLook) {
    look = look || STONE;
    b.add(LG.box(r * 2.2, 0.3, r * 2.2), look, x, y + 0.15, z);
    for (var i = 0; i < 4; i++) { var a = PI / 4 + i * PI / 2; b.add(LG.cyl(r * 0.09, r * 0.12, r * 1.6, 8), look, x + Math.cos(a) * r * 0.85, y + 0.3 + r * 0.8, z + Math.sin(a) * r * 0.85); }
    b.add(LG.box(r * 2.4, r * 0.18, r * 2.4), look, x, y + 0.3 + r * 1.7, z);
    b.add(LG.box(r * 2.0, r * 0.12, r * 2.0), look, x, y + 0.3 + r * 1.85, z);   // chhajja overhang
    b.add(LG.dome(r * 0.95, r * 1.3, 16), domeLook || look, x, y + 0.3 + r * 1.9, z);
    b.add(LG.lathe([[0.05, 0], [0.12, 0.1], [0.06, 0.3], [0.1, 0.4], [0.01, 0.8]], 8), GOLD, x, y + 0.3 + r * 3.15, z, 0, 0, 0, r, r, r);
  }
  LG.chhatri = chhatri;

  /* jharokha: a projecting balcony window with its own little roof */
  function jharokha(b, x, y, z, rot, s, look) {
    look = look || CARVE;
    var g = new THREE.Group();
    var put = function (geo, lk, lx, ly, lz, rx, ry, rz) { var p = tw(x, z, rot, lx, lz); b.add(geo, lk, p[0], y + ly, p[1], rx || 0, (ry || 0) + rot, rz || 0); };
    put(LG.box(2.4 * s, 0.25 * s, 1.2 * s), look, 0, 0, 0.5 * s);
    for (var i = 0; i < 3; i++) put(LG.lathe([[0.3, 0], [0.22, 0.2], [0.05, 0.6]], 8), look, (i - 1) * 0.8 * s, -0.6 * s, 0.6 * s, PI, 0, 0);   // corbels
    put(LG.box(2.2 * s, 1.4 * s, 0.1 * s), { c: 0x3a2a20, s: S.WOOD, r: 0.7, e: -1.3 }, 0, 0.8 * s, 0.2 * s);   // lamplit from within after dark
    [-1, 1].forEach(function (k) { put(LG.cyl(0.07 * s, 0.07 * s, 1.5 * s, 6), look, k * 1.05 * s, 0.85 * s, 1.0 * s); });
    put(LG.box(2.6 * s, 0.14 * s, 1.5 * s), look, 0, 1.65 * s, 0.55 * s);
    put(new THREE.CylinderGeometry(0.01, 1.35 * s, 0.9 * s, 4, 1).rotateY(PI / 4), look, 0, 2.15 * s, 0.55 * s, 0, 0, 0);
  }

  /* ---------------------------------------------------------------- the Vajra Mahal (palace) */
  LG.palace = function (scene, x, z, rot) { return LG.Palace.build(scene, x, z, rot); };   // the Raj Mahal lives in palace.js

  LG.elephantStatue = function (b, x, y, z, s) {
    var L = { c: 0xcfc4b4, s: S.MARBLE, r: 0.35 }, G = GOLD;
    b.add(LG.box(3.6, 1.4, 5.2), CARVE, x, y + 0.7, z, 0, 0, 0, s, s, s);
    var body = new THREE.SphereGeometry(1, 20, 14); body.scale(1.15, 1.05, 1.6);
    b.add(body, L, x, y + 3.4 * s, z, 0, 0, 0, s, s, s);
    for (var i = 0; i < 4; i++) b.add(LG.cyl(0.42, 0.48, 2.2, 10), L, x + (i % 2 ? 0.7 : -0.7) * s, y + 2.4 * s, z + (i < 2 ? 1 : -1) * s, 0, 0, 0, s, s, s);
    b.add(new THREE.SphereGeometry(0.85, 16, 12), L, x, y + 4.0 * s, z + 1.7 * s, 0, 0, 0, s, s, s);
    b.add(LG.tube([[0, 0, 0], [0, -0.8, 0.45], [0, -1.7, 0.5], [0, -2.2, 0.85]], function (t) { return 0.3 - t * 0.17; }, 14, 8), L, x, y + 3.8 * s, z + 2.35 * s, 0, 0, 0, s, s, s);
    [-1, 1].forEach(function (k) {
      b.add(new THREE.SphereGeometry(0.8, 12, 8).scale(0.15, 1, 0.9), L, x + k * 0.85 * s, y + 4.1 * s, z + 1.3 * s, 0, k * 0.4, 0, s, s, s);
      b.add(LG.tube([[0, 0, 0], [k * 0.1, -0.3, 0.5], [k * 0.2, 0.0, 0.9]], function (t) { return 0.1 - t * 0.07; }, 8, 6), { c: 0xfff6e0, s: S.MARBLE, r: 0.3 }, x + k * 0.35 * s, y + 3.5 * s, z + 2.2 * s, 0, 0, 0, s, s, s);
    });
    b.add(LG.box(2.4, 0.1, 2.6), { c: 0xa0142a, s: S.SILK, r: 0.6 }, x, y + 4.4 * s, z - 0.1, 0, 0, 0, s, s, s);
    b.add(LG.box(2.2, 0.8, 0.06), G, x, y + 4.0 * s, z + 2.25 * s, 0.3, 0, 0, s * 0.4, s, s);
  };

  /* ---------------------------------------------------------------- town houses */
  var HOUSE_C = [0xf2e6d0, 0xe8c88a, 0xd8a070, 0x8aa8d8, 0xe8a8a0, 0xf0d8b0, 0xd8b890];
  LG.house = function (b, x, y, z, rot, r) {
    var w = 6 + r() * 5, d = 6 + r() * 4, floors = 1 + (r() < 0.5 ? 1 : 0) + (r() < 0.15 ? 1 : 0), col = LG.pick(r, HOUSE_C);
    var PL = { c: col, s: S.PLASTER, r: 0.9 }, TRIM = { c: 0xf6efe0, s: S.PLASTER, r: 0.9 };
    var put = function (geo, lk, lx, ly, lz, rx, ry, rz) { var p = tw(x, z, rot, lx, lz); b.add(geo, lk, p[0], y + ly, p[1], rx || 0, (ry || 0) + rot, rz || 0); };
    var fh = 3.4;
    put(LG.box(w + 0.4, 0.6, d + 0.4), STONE, 0, 0.3, 0);
    for (var f = 0; f < floors; f++) {
      var inset = f * 0.3;
      put(LG.box(w - inset, fh, d - inset), PL, 0, 0.6 + f * fh + fh / 2, 0);
      put(LG.box(w - inset + 0.5, 0.22, d - inset + 0.5), TRIM, 0, 0.6 + (f + 1) * fh, 0);
      // windows: dark recess with carved frame
      var nw = Math.max(1, Math.floor((w - inset) / 2.4));
      for (var i = 0; i < nw; i++) {
        var wx = -((w - inset) / 2) + (i + 0.5) * (w - inset) / nw;
        if (f === 0 && i === Math.floor(nw / 2)) { put(LG.box(1.3, 2.3, 0.12), { c: 0x3a2416, s: S.WOOD }, wx, 0.6 + 1.15, (d - inset) / 2 + 0.02); put(LG.box(1.7, 0.25, 0.25), TRIM, wx, 0.6 + 2.45, (d - inset) / 2 + 0.08); continue; }
        put(LG.box(0.8, 1.1, 0.1), { c: 0x1e1612, r: 0.6, e: r() < 0.6 ? -(1.1 + r() * 0.8) : 0 }, wx, 0.6 + f * fh + 1.9, (d - inset) / 2 + 0.02);   // most windows lamplit at night
        put(LG.box(1.1, 0.14, 0.3), TRIM, wx, 0.6 + f * fh + 2.5, (d - inset) / 2 + 0.1);
      }
    }
    var top = 0.6 + floors * fh;
    if (r() < 0.45) {
      // terracotta hip roof
      var rf = new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2.4, 4, 1); rf.rotateY(PI / 4); rf.scale(w / Math.max(w, d), 1, d / Math.max(w, d));
      put(rf, { c: 0xa85a3a, s: S.TERRACOTTA, r: 0.85 }, 0, top + 1.2, 0);
    } else {
      // flat roof, parapet with merlons, sometimes a little chhatri
      put(LG.box(w + 0.2, 0.7, 0.3), TRIM, 0, top + 0.35, d / 2); put(LG.box(w + 0.2, 0.7, 0.3), TRIM, 0, top + 0.35, -d / 2);
      put(LG.box(0.3, 0.7, d), TRIM, w / 2, top + 0.35, 0); put(LG.box(0.3, 0.7, d), TRIM, -w / 2, top + 0.35, 0);
      if (r() < 0.25) { var cp = tw(x, z, rot, w * 0.25, -d * 0.2); chhatri(b, cp[0], y + top, cp[1], 1.1, TRIM, TRIM); }
    }
    // cloth awning over the door
    if (r() < 0.6) put(LG.box(2.6, 0.06, 1.4), { c: LG.pick(r, [0xc8202a, 0xff9a1a, 0x2a6ac8, 0x1a8a5a, 0xffd040]), s: S.SILK, r: 0.8 }, 0, 3.1, d / 2 + 0.7, -0.25, 0, 0);
    LG.colliders.push({ x: x, z: z, hw: w / 2 + 0.3, hd: d / 2 + 0.3, c: Math.cos(rot), s: Math.sin(rot) });
    lamp(x, z, rot, 0.9, y + 1.0, d / 2 + 0.4);
    return { w: w, d: d };
  };

  /* market stall: posts, a striped canopy and wares */
  LG.stall = function (b, x, y, z, rot, r) {
    var put = function (geo, lk, lx, ly, lz, rx, ry, rz) { var p = tw(x, z, rot, lx, lz); b.add(geo, lk, p[0], y + ly, p[1], rx || 0, (ry || 0) + rot, rz || 0); };
    for (var i = 0; i < 4; i++) put(LG.cyl(0.06, 0.07, 2.6, 6), WOOD, (i % 2 ? 1.4 : -1.4), 1.3, (i < 2 ? 1 : -1));
    put(LG.box(3.2, 0.08, 2.4), { c: LG.pick(r, [0xc8202a, 0xff9a1a, 0x2a6ac8, 0xd040a0, 0xffd040]), s: S.SILK, r: 0.8 }, 0, 2.65, 0, 0.12);
    put(LG.box(2.8, 0.9, 1.6), WOOD, 0, 0.45, 0.2);
    for (i = 0; i < 6; i++) put(new THREE.SphereGeometry(0.22, 8, 6), { c: LG.pick(r, [0xffa020, 0xe83020, 0x80c040, 0xffe060, 0xa05020]), r: 0.6 }, -1 + (i % 3) * 1, 1.05, 0.0 + (i < 3 ? 0 : 0.5));
    put(LG.lathe([[0.2, 0], [0.32, 0.25], [0.18, 0.55], [0.1, 0.62], [0.14, 0.7]], 10), { c: 0xa85a3a, s: S.TERRACOTTA }, 1.7, 0, 1.2);
    LG.colliders.push({ x: x, z: z, hw: 1.6, hd: 1.2, c: Math.cos(rot), s: Math.sin(rot) });
  };

  /* a city wall segment with merlons, from (ax,az) to (bx,bz) */
  LG.wall = function (b, ax, az, bx, bz, h, look) {
    look = look || STONE;
    var len = Math.hypot(bx - ax, bz - az), rot = Math.atan2(bx - ax, bz - az), cx = (ax + bx) / 2, cz = (az + bz) / 2;
    var n = Math.ceil(len / 20);
    for (var i = 0; i < n; i++) {
      var t0 = i / n, t1 = (i + 1) / n, sx = ax + (bx - ax) * (t0 + t1) / 2, sz = az + (bz - az) * (t0 + t1) / 2, gy = LG.groundY(sx, sz) - 1;
      b.add(LG.box(3, h + 1, len / n + 0.3), look, sx, gy + (h + 1) / 2, sz, 0, rot, 0);
      var nm = Math.floor(len / n / 2.2);
      for (var j = 0; j < nm; j++) { var t = t0 + (t1 - t0) * (j + 0.5) / nm; b.add(LG.box(3.1, 1.1, 1.1), look, ax + (bx - ax) * t, gy + h + 1 + 0.55, az + (bz - az) * t, 0, rot, 0); }
    }
    LG.colliders.push({ x: cx, z: cz, hw: 1.6, hd: len / 2, c: Math.cos(rot), s: Math.sin(rot) });
  };
  LG.bastion = function (b, x, z, r, h, look) {
    var gy = LG.groundY(x, z) - 1;
    b.add(LG.lathe([[r * 1.1, 0], [r, h * 0.2], [r * 0.95, h], [r * 1.08, h + 0.2], [r * 1.08, h + 0.8], [0.01, h + 0.8]], 18), look || STONE, x, gy, z);
    for (var i = 0; i < 10; i++) { var a = i / 10 * PI * 2; b.add(LG.box(1, 1.1, 0.9), look || STONE, x + Math.cos(a) * r, gy + h + 1.3, z + Math.sin(a) * r, 0, -a, 0); }
    LG.colliders.push({ x: x, z: z, r: r + 0.3 });
  };

  /* ---------------------------------------------------------------- the capital Vajrapuri */
  LG.buildCapital = function (scene) {
    var cap = LG.region('vajrapuri');
    // the palace on its plateau
    LG.palace(scene, -128, 196, 0);
    // the Shiva temple (Rudreshwara) by the river ghats
    LG.templeRudra = LG.temple(scene, 82, 300, -PI / 2 + 0.05, { id: 'rudra', h: 30, w: 10, nandi: true, deity: 'shiva', flag: 0xff6a1a });
    if (LG.Interior) { LG.Interior.templeCourt(scene, 82, 300, -PI / 2 + 0.05, LG.groundY(82, 300)); LG.Interior.bazaar(scene, -10, 290); }
    // the ghats: broad steps into the Mandakini, with shrines and lamps
    var gb = LG.Builder(), rx = 134, rz = 300;
    for (var i = 0; i < 9; i++) gb.add(LG.box(1.2, 0.5 + i * 0.6, 60), STONE, rx - 18 + i * 1.2 * -1 + 12, (0.5 + i * 0.6) / 2 - 2.6, rz);
    for (i = 0; i < 8; i++) { var gy = 1.0; gb.add(LG.box(1.4, 3, 1.4), CARVE, rx - 12, gy + 1.5 - 2, rz - 28 + i * 8); LG.chhatri(gb, rx - 12, gy + 1.0, rz - 28 + i * 8, 1.0, CARVE, CARVE); LG.lamps.push([rx - 12, gy + 3.2, rz - 28 + i * 8]); }
    place(scene, gb, 0, 0, 0, 0, LG.MAT.monument);
    LG.spots.ghat = { x: rx - 8, y: LG.height(rx - 8, rz), z: rz, rot: PI / 2 };
    // floating diyas on the river at night
    for (i = 0; i < 26; i++) LG.lamps.push([rx + 2 + Math.random() * 14, LG.riverLevel(rx, rz) + 0.15, rz - 30 + Math.random() * 60, 'float']);
    // the town: blocks of houses along streets, a market square, the barracks
    var hb = LG.Builder(), r = K.rng(77);
    var streets = [[-20, 250, 0], [-20, 330, PI / 2], [40, 250, PI / 2], [-60, 300, 0.2]];
    for (var row = -2; row <= 2; row++) for (var col = -4; col <= 4; col++) {
      var x = -10 + col * 17 + (r() - 0.5) * 3, z = 290 + row * 20 + (r() - 0.5) * 3;
      if (Math.abs(col) <= 1 && Math.abs(row) <= 0) continue;              // market square
      if (x > 50 || (x < -70 && z < 300)) continue;
      if (LG.riverDist(x, z) < 34 || LG.roadDist(x, z) < 5) continue;
      if (Math.hypot(x - 82, z - 300) < 40 || (LG.reserved && LG.reserved(x, z))) continue;
      LG.house(hb, x, LG.groundY(x, z), z, row % 2 ? 0 : PI, r);
    }
    for (i = 0; i < 70; i++) {
      var a = r() * PI * 2, d = 110 + r() * 95, hx = -20 + Math.cos(a) * d, hz = 260 + Math.sin(a) * d * 0.8;
      if (LG.riverDist(hx, hz) < 30 || LG.roadDist(hx, hz) < 6 || (hx > -200 && hx < -82 && hz > 132 && hz < 241) || Math.hypot(hx - 82, hz - 300) < 40 || (LG.reserved && LG.reserved(hx, hz))) continue;
      if (LG.height(hx, hz) < 0.5) continue;
      LG.house(hb, hx, LG.groundY(hx, hz), hz, Math.atan2(-20 - hx, 260 - hz) + (r() - 0.5) * 0.3, r);
    }
    // market square
    for (i = 0; i < 10; i++) { var sa = i / 10 * PI * 2, sx = -10 + Math.cos(sa) * 14, sz = 290 + Math.sin(sa) * 10; LG.stall(hb, sx, LG.groundY(sx, sz), sz, -sa + PI / 2, r); }
    LG.spots.market = { x: -10, y: LG.groundY(-10, 290), z: 290 };
    // the stepwell (baoli) in the square: a sunken tank with descending steps
    var sw = LG.Builder();
    for (i = 0; i < 6; i++) sw.add(LG.box(10 - i * 1.4, 0.5, 10 - i * 1.4), STONE, -10, -0.25 - i * 0.5 + 0.5, 290);
    place(scene, sw, 0, LG.groundY(-10, 290) - 0.4, 0, 0);
    LG.colliders.push({ x: -10, z: 290, r: 5.2 });
    // barracks and training ground (south-west)
    var bx = -120, bz = 330, by = LG.groundY(bx, bz);
    hb.add(LG.box(36, 5, 10), { c: 0xc89870, s: S.SANDSTONE }, bx, by + 2.5, bz - 14); LG.colliders.push({ x: bx, z: bz - 14, hw: 18.3, hd: 5.3, c: 1, s: 0 });
    for (i = 0; i < 6; i++) hb.add(LG.archGeo(3, 3.6, 0.6, 3), CARVE, bx - 15 + i * 6, by, bz - 8.8);
    for (i = 0; i < 4; i++) hb.add(LG.cyl(0.15, 0.18, 2, 6), WOOD, bx - 6 + i * 4, by + 1, bz + 6);
    LG.spots.barracks = { x: bx, y: by, z: bz };
    place(scene, hb, 0, 0, 0, 0);
    // the city wall ring with gates and bastions
    var wb = LG.Builder(), ring = [];
    for (i = 0; i < 24; i++) { var aa = i / 24 * PI * 2; ring.push([-20 + Math.cos(aa) * 218, 255 + Math.sin(aa) * 176]); if (i === 14) ring.push([-199, 133.5]); }   // the rampart bends round the palace's service wing
    for (i = 0; i < ring.length; i++) {
      var A = ring[i], B = ring[(i + 1) % ring.length], mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2;
      if (LG.roadDist(mx, mz) < 14 || LG.riverDist(mx, mz) < 28 || LG.riverDist(A[0], A[1]) < 24) { LG.bastion(wb, A[0], A[1], 3.6, 10); continue; }
      LG.wall(wb, A[0], A[1], B[0], B[1], 7.5);
      LG.bastion(wb, A[0], A[1], 3.6, 10);
    }
    place(scene, wb, 0, 0, 0, 0, LG.MAT.monument);   // the ramparts are flood-lit after dark too
    // gates (torana arches) where the roads leave
    LG.ROADS.forEach(function (rd) {
      if (rd[0][0] !== -20) return;
      var p = rd[1], q = rd[0], dx = p[0] - q[0], dz = p[1] - q[1], l = Math.hypot(dx, dz), t = 0;
      // find where the road crosses the ellipse
      for (var s2 = 0; s2 < 1; s2 += 0.005) { var px = q[0] + dx * s2, pz = q[1] + dz * s2; if (Math.pow((px + 20) / 218, 2) + Math.pow((pz - 255) / 176, 2) > 1) { t = s2; break; } }
      if (!t) return;
      var gx = q[0] + dx * t, gz = q[1] + dz * t, rot = Math.atan2(dx, dz);
      LG.torana(scene, gx, gz, rot);
    });
    return cap;
  };

  /* torana: carved ceremonial gateway */
  LG.torana = function (scene, x, z, rot, s) {
    s = s || 1;
    var b = LG.Builder(), gy = LG.groundY(x, z) - 0.5;
    [-1, 1].forEach(function (k) {
      b.add(LG.box(1.6, 12, 1.6), CARVE, k * 6.5, 6, 0);
      b.add(LG.box(2.2, 1, 2.2), CARVE, k * 6.5, 12.3, 0);
      LG.chhatri(b, k * 6.5, 12.8, 0, 1.3, CARVE, CARVE);
      LG.colliders.push({ x: tw(x, z, rot, k * 6.5, 0)[0], z: tw(x, z, rot, k * 6.5, 0)[1], r: 1.4 });
    });
    for (var i = 0; i < 3; i++) {
      var beam = LG.box(16 - i * 0.6, 0.9, 1.0);
      b.add(beam, i === 1 ? RED : CARVE, 0, 8.2 + i * 1.6, 0);
      [-1, 1].forEach(function (k) { b.add(LG.lathe([[0.55, 0], [0.7, 0.3], [0.35, 0.9]], 8), CARVE, k * (8.3 - i * 0.3), 8.2 + i * 1.6, 0, 0, 0, k * PI / 2); });
    }
    for (i = 0; i < 5; i++) b.add(LG.lathe([[0.2, 0], [0.4, 0.4], [0.2, 1], [0.05, 1.3]], 8), GOLD, -4 + i * 2, 13.2, 0);
    // marigold garlands
    var gl = LG.tube([[-6, 7.5, 0.6], [-3, 6.2, 0.6], [0, 5.8, 0.6], [3, 6.2, 0.6], [6, 7.5, 0.6]], 0.16, 24, 6);
    b.add(gl, { c: 0xffa018, s: S.LEAF, r: 0.8, e: 0.05 });
    place(scene, b, x, gy, z, rot, LG.MAT.monument);
    LG.lamps.push([tw(x, z, rot, -6.5, 1.2)[0], gy + 2.2, tw(x, z, rot, -6.5, 1.2)[1]]); LG.lamps.push([tw(x, z, rot, 6.5, 1.2)[0], gy + 2.2, tw(x, z, rot, 6.5, 1.2)[1]]);
  };

  /* ---------------------------------------------------------------- other territories */
  LG.buildTerritories = function (scene) {
    var r = K.rng(31);
    // ---- Kanakavana: the rakshasa war-camp in the golden forest
    var R = LG.region('kanakavana'), kb = LG.Builder();
    for (var i = 0; i < 48; i++) { var a = i / 48 * PI * 2; if (Math.abs(LG.wrap(a - 0.1)) < 0.18) continue; var px = R.x + Math.cos(a) * 58, pz = R.z + Math.sin(a) * 58, gy = LG.groundY(px, pz); kb.add(LG.cyl(0.04, 0.32, 6 + r() * 2, 6), { c: 0x3a2a1e, s: S.BARK }, px, gy + 3, pz, (r() - 0.5) * 0.2, 0, (r() - 0.5) * 0.2); LG.colliders.push({ x: px, z: pz, r: 0.9 }); }
    for (i = 0; i < 9; i++) {
      a = i / 9 * PI * 2 + 0.3; var tx = R.x + Math.cos(a) * 30, tz = R.z + Math.sin(a) * 30, ty = LG.groundY(tx, tz);
      kb.add(new THREE.ConeGeometry(5, 7, 9, 1, true), { c: LG.pick(r, [0x4a2a24, 0x3a3020, 0x5a3a2a]), s: S.LEATHER || S.SILK, r: 0.9 }, tx, ty + 3.5, tz);
      kb.add(LG.cyl(0.1, 0.1, 9, 5), { c: 0x2a1e14, s: S.BARK }, tx, ty + 4.5, tz);
      LG.colliders.push({ x: tx, z: tz, r: 4.6 });
    }
    // tusk totems and a war drum around the great fire
    for (i = 0; i < 6; i++) {
      a = i / 6 * PI * 2; var ox = R.x + Math.cos(a) * 14, oz = R.z + Math.sin(a) * 14, oy = LG.groundY(ox, oz);
      kb.add(LG.cyl(0.35, 0.45, 5, 8), { c: 0x3a2a1e, s: S.BARK }, ox, oy + 2.5, oz);
      [-1, 1].forEach(function (k) { kb.add(LG.tube([[0, 0, 0], [k * 0.6, 0.5, 0], [k * 0.9, 1.4, 0.2]], function (t) { return 0.18 * (1 - t); }, 8, 6), { c: 0xe8dcc0, s: S.MARBLE }, ox, oy + 4.4, oz, 0, -a, 0); });
      kb.add(new THREE.SphereGeometry(0.6, 10, 8), { c: 0x8a2018, e: 0.3 }, ox, oy + 5.2, oz);
    }
    LG.spots['kanakavana.fire'] = { x: R.x, y: LG.groundY(R.x, R.z), z: R.z };
    place(scene, kb, 0, 0, 0, 0);
    LG.fires = LG.fires || []; LG.fires.push([R.x, LG.groundY(R.x, R.z), R.z, 2.2]);

    // ---- Marudesha: the desert fort of King Durjaya
    R = LG.region('marudesha'); var fb = LG.Builder(), fx = 840, fz = 470, fy = LG.groundY(fx, fz);
    var FS = { c: 0xd89a62, s: S.SANDSTONE, r: 0.85 }, FC = { c: 0xd8925a, s: S.CARVED, r: 0.85 };
    var fring = []; for (i = 0; i < 14; i++) { a = i / 14 * PI * 2; fring.push([fx + Math.cos(a) * 70, fz + Math.sin(a) * 62]); }
    for (i = 0; i < 14; i++) { var A = fring[i], B = fring[(i + 1) % 14]; if (i === 3) { LG.bastion(fb, A[0], A[1], 5, 14, FS); continue; } LG.wall(fb, A[0], A[1], B[0], B[1], 12, FS); LG.bastion(fb, A[0], A[1], 5, 15, FS); }
    // inner palace of the desert king
    fb.add(LG.box(40, 12, 24), FS, fx, fy + 6, fz - 12); LG.colliders.push({ x: fx, z: fz - 12, hw: 20.3, hd: 12.3, c: 1, s: 0 });
    fb.add(LG.box(41, 0.8, 25), FC, fx, fy + 12.4, fz - 12);
    fb.add(LG.box(28, 8, 16), FC, fx, fy + 16.8, fz - 14);
    for (i = 0; i < 6; i++) LG.chhatri(fb, fx - 15 + i * 6, fy + 20.8, fz - 7, 1.6, FC, FC);
    for (i = 0; i < 9; i++) { fb.add(LG.archGeo(3, 4.4, 0.8, 5), FC, fx - 16 + i * 4, fy, fz + 0.4); }
    fb.add(LG.dome(5, 7, 20), FC, fx, fy + 20.8, fz - 16);
    kalasha(fb, fx, fy + 27.6, fz - 16, 1);
    place(scene, fb, 0, 0, 0, 0);
    LG.torana(scene, fring[3][0] + 2, fring[3][1] - 6, PI * 0.15, 1);
    LG.spots['marudesha.court'] = { x: fx, y: fy, z: fz + 12 };
    flag(scene, fx, fy + 32, fz - 16, 0x8a1030, 2.2);

    // ---- Nagahrada: Varuna's water temple half-sunk in the serpent lake
    R = LG.region('nagahrada'); var nb = LG.Builder(), nx = -600, nz = -560;
    var WS = { c: 0x7a9a96, s: S.CARVED, r: 0.7 };
    nb.add(LG.cyl(22, 24, 3, 32), WS, nx, -2.5, nz);
    for (i = 0; i < 12; i++) { a = i / 12 * PI * 2; nb.add(LG.cyl(0.5, 0.6, 8, 10), WS, nx + Math.cos(a) * 18, 3, nz + Math.sin(a) * 18); }
    nb.add(LG.cyl(19.5, 19.5, 1, 32), WS, nx, 7.5, nz);
    nb.add(LG.tower(16, 7, { rathas: 2, ridges: 8, top: 0.35 }), WS, nx, 8, nz);
    nb.add(LG.amalaka(2.4, 1, 24), WS, nx, 24.6, nz); kalasha(nb, nx, 25.5, nz, 1);
    // a causeway from the shore
    for (i = 0; i < 34; i++) nb.add(LG.box(5, 1, 4), WS, nx + 24 + i * 4, -1.0, nz + 6 + i * 2.2);
    for (i = 0; i < 34; i++) LG.floors.push({ x: nx + 24 + i * 4, z: nz + 6 + i * 2.2, hw: 2.8, hd: 2.4, c: Math.cos(-0.5), s: Math.sin(-0.5), y: -0.5 });
    LG.floors.push({ x: nx, z: nz, hw: 22, hd: 22, c: 1, s: 0, y: -1.0 });
    // makara statues (Varuna's sea-beast) at the causeway
    [-1, 1].forEach(function (k) { var mb2 = LG.Builder(); LG.makaraStatue(mb2, 0, 0, 0, 1.4); place(scene, mb2, nx + 26, -0.5, nz + 6 + k * 4, PI * 0.35); });
    place(scene, nb, 0, 0, 0, 0);
    LG.colliders.push({ x: nx, z: nz, r: 6.5 });
    LG.spots['nagahrada.altar'] = { x: nx + 10, y: -1.0, z: nz + 4 };

    // ---- Agnigiri: the fire altar on the volcano's rim
    R = LG.region('agnigiri'); var ab = LG.Builder(), axr = 940 - 70, azr = -350 + 50, ay = LG.groundY(axr, azr);
    var BAS = { c: 0x2a2624, s: S.ROCK, r: 0.9 }, EMB = { c: 0xff6a2a, e: 1.2, r: 0.6 };
    ab.add(LG.cyl(10, 11, 1.2, 8), BAS, axr, ay + 0.6, azr);
    ab.add(LG.cyl(3.2, 3.6, 1.2, 4), BAS, axr, ay + 1.8, azr, 0, PI / 4, 0);   // the square yajna kunda
    ab.add(LG.cyl(2.6, 2.6, 0.2, 4), EMB, axr, ay + 2.45, azr, 0, PI / 4, 0);
    for (i = 0; i < 8; i++) { a = i / 8 * PI * 2; ab.add(LG.box(1.2, 6 + (i % 2) * 2, 1.2), BAS, axr + Math.cos(a) * 9, ay + 3, azr + Math.sin(a) * 9); ab.add(LG.lathe([[0.4, 0], [0.6, 0.3], [0.2, 0.6]], 8), GOLD, axr + Math.cos(a) * 9, ay + 6 + (i % 2) * 2, azr + Math.sin(a) * 9); }
    place(scene, ab, 0, 0, 0, 0);
    LG.fires.push([axr, ay + 2.5, azr, 3]);
    LG.floors.push({ x: axr, z: azr, hw: 10, hd: 10, c: 1, s: 0, y: ay + 1.2 });
    LG.spots['agnigiri.altar'] = { x: axr + 5, y: ay + 1.2, z: azr + 5 };

    // ---- Yamadvara: the basalt gate of Yama in the ravine
    var yb = LG.Builder(), yx = -470, yz = 1080, yy = LG.groundY(yx, yz);
    var YS = { c: 0x2a2c36, s: S.CARVED, r: 0.6 }, YB = { c: 0x5a8aff, e: 1.4 };
    [-1, 1].forEach(function (k) { yb.add(LG.box(4, 26, 4), YS, yx + k * 9, yy + 13, yz, 0, 0.75, 0); yb.add(LG.tower(8, 2.4, { rathas: 1, top: 0.3 }), YS, yx + k * 9, yy + 26, yz); LG.colliders.push({ x: yx + k * 9 * Math.cos(0.75), z: yz - k * 9 * Math.sin(0.75), r: 3 }); });
    yb.add(LG.box(22, 3, 4), YS, yx, yy + 22, yz, 0, 0.75, 0);
    // the buffalo-horn crest of Yama's mount
    [-1, 1].forEach(function (k) { yb.add(LG.tube([[0, 0, 0], [k * 3, 1.5, 0], [k * 5, 0.5, 0], [k * 6, 3, 0]], function (t) { return 0.8 * (1 - t * 0.8); }, 16, 8), { c: 0x1a1a20, s: S.MARBLE, r: 0.3 }, yx, yy + 24, yz, 0, 0.75, 0); });
    for (i = 0; i < 6; i++) yb.add(new THREE.SphereGeometry(0.3, 8, 6), YB, yx - 7 + i * 2.8, yy + 1, yz + 4);
    place(scene, yb, 0, 0, 0, 0);
    LG.spots['yamadvara.gate'] = { x: yx, y: yy, z: yz + 10 };

    // ---- Pushkara: Brahma's lotus pavilion on the lake
    var pb = LG.Builder(), px2 = 430, pz2 = 1010;
    pb.add(LG.cyl(14, 15, 1.4, 32), MARBLE, px2, -0.3, pz2);
    for (i = 0; i < 16; i++) { a = i / 16 * PI * 2; var petal = new THREE.SphereGeometry(1, 12, 8, 0, PI * 2, 0, PI / 2); petal.scale(2.4, 5, 1.2); pb.add(petal, { c: 0xffb8d8, s: S.MARBLE, r: 0.3 }, px2 + Math.cos(a) * 8, 0.4, pz2 + Math.sin(a) * 8, 0.5, -a + PI / 2, 0); }
    for (i = 0; i < 4; i++) { a = i / 4 * PI * 2 + PI / 4; pb.add(LG.pillar ? LG.cyl(0.5, 0.6, 7, 12) : null, MARBLE, px2 + Math.cos(a) * 5, 4.2, pz2 + Math.sin(a) * 5); }
    pb.add(LG.dome(6.4, 5, 24), { c: 0xfff0e0, s: S.MARBLE, r: 0.3 }, px2, 7.7, pz2); kalasha(pb, px2, 12.6, pz2, 1);
    pb.add(LG.box(3, 1, 2.8), GOLD, px2, 0.9, pz2);
    for (i = 0; i < 22; i++) pb.add(LG.box(3, 0.6, 3.4), MARBLE, px2 - 16 - i * 3, -0.4, pz2 + i * 0.8);
    for (i = 0; i < 22; i++) LG.floors.push({ x: px2 - 16 - i * 3, z: pz2 + i * 0.8, hw: 1.8, hd: 2, c: 1, s: 0, y: 0 });
    LG.floors.push({ x: px2, z: pz2, hw: 13, hd: 13, c: 1, s: 0, y: 0.4 });
    place(scene, pb, 0, 0, 0, 0);
    LG.spots['pushkara.altar'] = { x: px2, y: 0.4, z: pz2 + 4 };

    // ---- Kshira Tirtha: Vishnu's island temple with its gopuram
    var vb = LG.Builder(), vx = 1180, vz = 1120, vy = LG.groundY(vx, vz);
    var VS = { c: 0xe8d8c0, s: S.CARVED, r: 0.75 };
    var gh = LG.gopuram(vb, vx, vy, vz + 18, 14, 7, { c: 0xe0c8a0, s: S.CARVED, r: 0.8 });
    vb.add(LG.box(40, 1.4, 44), STONE, vx, vy + 0.2, vz);
    vb.add(LG.box(10, 8, 10), VS, vx, vy + 5, vz - 6);
    vb.add(LG.dome(4.8, 7, 8), GOLD, vx, vy + 9, vz - 6);
    kalasha(vb, vx, vy + 16, vz - 6, 1);
    for (i = 0; i < 10; i++) { vb.add(LG.cyl(0.4, 0.45, 5, 10), VS, vx - 9 + (i % 5) * 4.5, vy + 3.4, vz + 4 + Math.floor(i / 5) * 5); }
    place(scene, vb, 0, 0, 0, 0);
    LG.colliders.push({ x: vx, z: vz - 6, hw: 5.3, hd: 5.3, c: 1, s: 0 });
    LG.floors.push({ x: vx, z: vz, hw: 20, hd: 22, c: 1, s: 0, y: vy + 0.9 });
    LG.spots['kshira.altar'] = { x: vx, y: vy + 0.9, z: vz + 2 };

    // ---- Vindhyavasini: Durga's red hill temple with lions
    var dx = -1120, dzz = 640;
    LG.templeDurga = LG.temple(scene, dx, dzz, PI * 0.25, { id: 'durga', h: 18, w: 7, deity: 'durga', look: RED, flag: 0xd01020, idol: { c: 0xd8202a, s: S.SILK, e: 0.3 } });
    [-1, 1].forEach(function (k) { var lb = LG.Builder(); LG.lionStatue(lb, 0, 0, 0, 1.1); var p = tw(dx, dzz, PI * 0.25, k * 4, 22); place(scene, lb, p[0], LG.groundY(p[0], p[1]) + 2.2, p[1], PI * 0.25); });

    // ---- Skandagiri: Kartikeya's hill, with a towering vel and peacock statues
    var sx2 = 360, sz2 = -520;
    LG.templeSkanda = LG.temple(scene, sx2, sz2, PI, { id: 'skanda', h: 16, w: 7, deity: 'skanda', mandapa: true, flag: 0x20a060, idol: GOLD });
    var vel = LG.Builder(); vel.add(LG.cyl(0.25, 0.35, 16, 10), GOLD, 0, 8, 0); vel.add(LG.lathe([[0.3, 0], [1.6, 1.2], [1.4, 2.6], [0.6, 4.2], [0.0, 5.6]], 4), GOLD, 0, 16, 0, 0, PI / 4, 0, 1, 1, 0.25);
    var vp = tw(sx2, sz2, PI, 0, 26); place(scene, vel, vp[0], LG.groundY(vp[0], vp[1]), vp[1], PI);

    // ---- Vayu Shikhara: the windy cliff pavilion with banners
    var wbz = LG.Builder(), wx = -1100, wz = -150, wy = LG.groundY(wx, wz);
    LG.chhatri(wbz, wx, wy - 0.2, wz, 5, { c: 0xe0e0e8, s: S.MARBLE, r: 0.4 }, { c: 0xf4f4ff, s: S.MARBLE, r: 0.3 });
    place(scene, wbz, 0, 0, 0, 0);
    for (i = 0; i < 10; i++) { a = i / 10 * PI * 2; var fx2 = wx + Math.cos(a) * 14, fz2 = wz + Math.sin(a) * 14, fy2 = LG.groundY(fx2, fz2); var pole = LG.Builder(); pole.add(LG.cyl(0.08, 0.1, 9, 6), WOOD, 0, 4.5, 0); place(scene, pole, fx2, fy2, fz2, 0); flag(scene, fx2, fy2 + 8.4, fz2, LG.pick(r, [0xffffff, 0xcfe0ff, 0xffe080, 0x90c0ff]), 1.6); }
    LG.spots['vayu.altar'] = { x: wx, y: wy, z: wz + 3 };
    LG.floors.push({ x: wx, z: wz, hw: 5.5, hd: 5.5, c: 1, s: 0, y: wy + 0.1 });

    // ---- Himavat: the sadhu camp on Manasa lake, prayer stones and a small Shiva shrine
    var hx = -40, hz = -840, hy = LG.groundY(hx, hz);
    LG.templeHim = LG.temple(scene, hx, hz, PI * 0.9, { id: 'himavat', h: 12, w: 5, nandi: true, deity: 'shiva', mandapa: false, flag: 0xff7a1a });
    var cb = LG.Builder();
    for (i = 0; i < 7; i++) { a = i / 7 * PI * 2; var cx3 = hx + 30 + Math.cos(a) * 14, cz3 = hz + 10 + Math.sin(a) * 10, cy3 = LG.groundY(cx3, cz3); cb.add(new THREE.ConeGeometry(2.6, 3, 8, 1, true), { c: 0xd88a3a, s: S.SILK, r: 0.9 }, cx3, cy3 + 1.5, cz3); LG.colliders.push({ x: cx3, z: cz3, r: 2.4 }); }
    place(scene, cb, 0, 0, 0, 0);
    LG.fires.push([hx + 30, LG.groundY(hx + 30, hz + 10) + 0.3, hz + 10, 1.2]);
    LG.spots['himavat.camp'] = { x: hx + 30, y: LG.groundY(hx + 30, hz + 10), z: hz + 10 };

    // ---- Kailasa summit: no hand built anything here. Only the Trishul, the snows and the light.
    var ky = LG.height(0, -1260);
    LG.spots['kailasa.summit'] = { x: 0, y: ky, z: -1260 };
    LG.spots['kailasa.foot'] = { x: 0, y: LG.height(0, -1060), z: -1060 };
  };

  /* lion and makara statues */
  LG.lionStatue = function (b, x, y, z, s) {
    var L = { c: 0xe0b060, s: S.GOLD, m: 0.8, r: 0.35 };
    b.add(LG.box(1.8, 1.0, 3.0), CARVE, x, y + 0.5, z, 0, 0, 0, s, s, s);
    b.add(new THREE.SphereGeometry(1, 16, 12).scale(0.6, 0.7, 1.1), L, x, y + 1.8 * s, z - 0.3 * s, -0.4, 0, 0, s, s, s);
    b.add(new THREE.SphereGeometry(0.75, 16, 12), { c: 0xc89040, s: S.HAIR, m: 0.8, r: 0.4 }, x, y + 2.6 * s, z + 0.5 * s, 0, 0, 0, s, s, s);   // mane
    b.add(new THREE.SphereGeometry(0.45, 14, 10).scale(1, 0.9, 1.1), L, x, y + 2.6 * s, z + 0.9 * s, 0, 0, 0, s, s, s);
    for (var i = 0; i < 2; i++) b.add(LG.cyl(0.18, 0.22, 1.2, 8), L, x + (i ? 0.35 : -0.35) * s, y + 1.4 * s, z + 0.6 * s, 0, 0, 0, s, s, s);
  };
  LG.makaraStatue = function (b, x, y, z, s) {
    var L = { c: 0x5a8a86, s: S.SCALES, r: 0.4, m: 0.3 };
    b.add(LG.tube([[0, 0.5, -3], [0, 1.2, -1.5], [0, 1.6, 0], [0, 2.2, 1.2], [0, 2.8, 1.8]], function (t) { return 0.9 * Math.sin(0.3 + t * 2.5) + 0.2; }, 24, 12), L, x, y, z, 0, 0, 0, s, s, s);
    b.add(LG.tube([[0, 2.8, 1.8], [0, 3.3, 2.6], [0, 3.0, 3.4], [0, 3.6, 3.9]], function (t) { return 0.32 * (1 - t * 0.6); }, 12, 8), L, x, y, z, 0, 0, 0, s, s, s);   // the curling snout
    b.add(LG.tube([[0, 0.5, -3], [0, 1.4, -4], [0, 2.6, -4.2]], function (t) { return 0.4 * (1 - t); }, 10, 8), L, x, y, z, 0, 0, 0, s, s, s);  // the tail
    [-1, 1].forEach(function (k) { b.add(new THREE.SphereGeometry(0.16, 8, 6), { c: 0xffd060, e: 0.8 }, x + k * 0.38 * s, y + 3.1 * s, z + 2.1 * s); });
  };

  /* performance only (same answers, found faster): a uniform grid over things with a footprint, so a question about one
     spot visits only the few that can reach it instead of every wall, floor and pillar in the kingdom. A query returns
     their list positions in ascending order, so callers that apply pushes one after another (collide) see them in
     exactly the order a full scan would. Built when first asked and again whenever the list has grown. */
  LG.GridIndex = function (cell) {
    var map = new Map(), seen = new Int32Array(64), stamp = 0, n = 0;
    function key(ix, iz) { return ix * 65536 + iz; }
    var G = {
      count: 0,
      add: function (i, x0, z0, x1, z1) {
        var a = Math.floor(x0 / cell), b = Math.floor(x1 / cell), c = Math.floor(z0 / cell), d = Math.floor(z1 / cell);
        for (var ix = a; ix <= b; ix++) for (var iz = c; iz <= d; iz++) { var k = key(ix, iz), l = map.get(k); if (!l) map.set(k, l = []); l.push(i); }
        if (i >= n) n = i + 1;
      },
      // positions of everything whose footprint may touch the box (x +- hx, z +- hz), ascending, each once
      query: function (x, z, hx, hz, after) {
        var a = Math.floor((x - hx) / cell), b = Math.floor((x + hx) / cell), c = Math.floor((z - hz) / cell), d = Math.floor((z + hz) / cell), out = [];
        if (seen.length < n) seen = new Int32Array(n * 2);
        if (++stamp > 2000000000) { stamp = 1; seen.fill(0); }
        var multi = a !== b || c !== d;
        for (var ix = a; ix <= b; ix++) for (var iz = c; iz <= d; iz++) {
          var l = map.get(key(ix, iz)); if (!l) continue;
          for (var j = 0; j < l.length; j++) { var i = l[j]; if (i <= after || seen[i] === stamp) continue; seen[i] = stamp; out.push(i); }
        }
        if (multi && out.length > 1) out.sort(function (p, q) { return p - q; });
        return out;
      }
    };
    return G;
  };
  // footprint of a floor or box collider (rotated rectangle) and of a circle collider
  function extentOf(o) { if (o.r) return [o.r, o.r]; var ac = Math.abs(o.c), as = Math.abs(o.s); return [ac * o.hw + as * o.hd, as * o.hw + ac * o.hd]; }
  var CG = { arr: null, n: -1, g: null }, FG = { arr: null, n: -1, g: null };
  function gridOf(S, arr) {
    if (S.arr !== arr || S.n !== arr.length) {
      var g = LG.GridIndex(16);
      for (var i = 0; i < arr.length; i++) { var o = arr[i], e = extentOf(o); g.add(i, o.x - e[0], o.z - e[1], o.x + e[0], o.z + e[1]); }
      S.arr = arr; S.n = arr.length; S.g = g;
    }
    return S.g;
  }

  /* is the ground here covered by a building floor (so grass does not poke through) */
  LG.blockedGround = function (x, z) {
    var F = LG.floors, C = LG.colliders, L = gridOf(FG, F).query(x, z, 0.01, 0.01, -1), k, i;
    for (k = 0; k < L.length; k++) { i = L[k]; var f = F[i], dx = x - f.x, dz = z - f.z, lx = dx * f.c - dz * f.s, lz = dx * f.s + dz * f.c; if (Math.abs(lx) < f.hw && Math.abs(lz) < f.hd) return true; }
    L = gridOf(CG, C).query(x, z, 0.01, 0.01, -1);
    for (k = 0; k < L.length; k++) { i = L[k]; var c = C[i]; if (c.r) { if (LG.dist2(x, z, c.x, c.z) < c.r * c.r) return true; } else { var ddx = x - c.x, ddz = z - c.z, ax = ddx * c.c - ddz * c.s, az = ddx * c.s + ddz * c.c; if (Math.abs(ax) < c.hw && Math.abs(az) < c.hd) return true; } }
    return false;
  };
  /* ground for buildings: terrain height (min under a small footprint) */
  LG.groundY = function (x, z) { return Math.min(LG.height(x, z), LG.height(x + 3, z), LG.height(x - 3, z), LG.height(x, z + 3), LG.height(x, z - 3)); };
  /* walkable ground: terrain or any platform the point stands on (ramps blend) */
  LG.ground = function (x, z, fromY) {
    var g = LG.height(x, z), best = g, own = -1e9, F = LG.floors, L = gridOf(FG, F).query(x, z, 0.01, 0.01, -1);
    for (var k = 0; k < L.length; k++) {
      var f = F[L[k]], dx = x - f.x, dz = z - f.z;
      if (Math.abs(dx) > f.hw + f.hd + 2 || Math.abs(dz) > f.hw + f.hd + 2) continue;
      var lx = dx * f.c - dz * f.s, lz = dx * f.s + dz * f.c;
      if (Math.abs(lx) <= f.hw && Math.abs(lz) <= f.hd) {
        var y = f.y;
        if (f.ramp) { var t = (f.ramp.ax ? lx / f.hw : lz / f.hd) * 0.5 + 0.5; t = f.ramp.dir > 0 ? t : 1 - t; y = f.y + (f.ramp.from - f.y) * t; }
        // 'own' floors (rooms below the terrain, such as the treasury vault and the dungeon) replace everything else
        // where they lie, but only for someone down at their level (a room can stand above them)
        if (fromY == null || y < fromY + 1.6) { if (f.own) { if (fromY == null || fromY < y + 3.6) own = Math.max(own, y); } else best = Math.max(best, y); }
      }
    }
    return own > -1e9 ? own : best;
  };
  /* push a circle (x,z,rad) out of every collider; returns the corrected [x,z]. Colliders with a height band
     (y0..y1, multi-storey buildings) only block someone whose feet y lies in it; without y (folk, foes) the
     colliders of upper storeys and cellars (lvl) are ignored */
  LG.collide = function (x, z, rad, y) {
    var C = LG.colliders, G = gridOf(CG, C), qr = rad * 1.5 + 0.01, L = G.query(x, z, qr, qr, -1), px0, pz0;
    for (var k = 0; k < L.length; k++) {
      var i = L[k], c = C[i]; px0 = x; pz0 = z;
      if (c.y0 != null) { if (y == null) { if (c.lvl) continue; } else if (y + 1.5 < c.y0 || y > c.y1 - 0.3) continue; }
      if (c.r) { var dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), rr = c.r + rad; if (d < rr && d > 1e-4) { x = c.x + dx / d * rr; z = c.z + dz / d * rr; L = G.query(x, z, qr, qr, i); k = -1; } continue; }
      if (c.off) continue;
      var ex = x - c.x, ez = z - c.z; if (Math.abs(ex) > c.hw + c.hd + rad + 1 || Math.abs(ez) > c.hw + c.hd + rad + 1) continue;
      var lx = ex * c.c - ez * c.s, lz = ex * c.s + ez * c.c, hw = c.hw + rad, hd = c.hd + rad;
      if (Math.abs(lx) < hw && Math.abs(lz) < hd) {
        var px = hw - Math.abs(lx), pz = hd - Math.abs(lz);
        if (px < pz) lx = Math.sign(lx || 1) * hw; else lz = Math.sign(lz || 1) * hd;
        x = c.x + lx * c.c + lz * c.s; z = c.z - lx * c.s + lz * c.c;
      }
      if (x !== px0 || z !== pz0) { L = G.query(x, z, qr, qr, i); k = -1; }   // pushed: what can reach the new spot, later in the list
    }
    var t = LG.treeBlock(x, z, rad); if (t) { x = t.x; z = t.z; }
    var B = LG.BOUND; x = LG.clamp(x, -B, B); z = LG.clamp(z, -B, B);
    return [x, z];
  };
})();
