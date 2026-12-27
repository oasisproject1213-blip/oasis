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
  /* a raised stone deck: solid from the side, open to whoever already stands at its height */
  function deckCol(x, z, rot, lx, lz, hw, hd, y0, y1) { boxCol(x, z, rot, lx, lz, hw, hd); var c = LG.colliders[LG.colliders.length - 1]; c.y0 = y0; c.y1 = y1; c.deck = true; }
  /* a walkable flight of steps: treads, a smooth ramp to walk on, and side walls */
  function flight(b, x, z, rot, gy, lx, z0, w, h, look, y0) {
    var run = steps(b, lx, z0, w, h, look, y0), t = gy + (y0 || 0);
    floor(x, z, rot, lx, z0 + run / 2, w / 2, run / 2, t + h, { from: t, dir: 1 });
    [-1, 1].forEach(function (k) { deckCol(x, z, rot, lx + k * (w / 2 + 0.2), z0 + run / 2, 0.2, run / 2, t - 0.6, t + h); });
    return run;
  }
  /* steps up the left (k -1) or right (k 1) face x0 of a platform of height h, centred on lz: they run down to the real
     ground there, however the land falls away */
  function sideFlight(b, x, z, rot, gy, k, x0, lz, w, h, look) {
    var run = h * 1.64, g = 0, q; for (var i = 0; i < 4; i++) { q = tw(x, z, rot, k * (x0 + run), lz); g = Math.min(h - 0.6, LG.groundY(q[0], q[1]) - gy); run = Math.max(0.8, (h - g) * 1.64); }
    var H = h - g + 0.05, n = Math.max(2, Math.round(H / 0.22)), t = run / n;
    for (i = 0; i < n; i++) { var hh = H * (n - i) / n + 0.6; b.add(LG.box(t, hh, w), look, k * (x0 + (i + 0.5) * t), h - H - 0.6 + hh / 2, lz); }
    [-1, 1].forEach(function (s) {
      b.add(LG.box(run, H * 0.6 + 0.6, 0.4), CARVE, k * (x0 + run / 2), h - H - 0.6 + (H * 0.6 + 0.6) / 2, lz + s * (w / 2 + 0.2));
      deckCol(x, z, rot, k * (x0 + run / 2), lz + s * (w / 2 + 0.2), run / 2, 0.2, gy + h - H - 0.6, gy + h);
    });
    floor(x, z, rot, k * (x0 + run / 2), lz, run / 2, w / 2, gy + h, { ax: true, from: gy + h - H, dir: k });
    return run;
  }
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
  function steps(b, x, z0, w, h, look, y0) {
    y0 = y0 || 0;
    var n = Math.max(2, Math.round(h / 0.22)), run = 0.36;
    for (var i = 0; i < n; i++) { var hh = h * (n - i) / n; b.add(LG.box(w, hh, run), look || STONE, x, y0 + hh / 2, z0 + i * run + run / 2); }
    // balustrade blocks with elephant-trunk ends
    b.add(LG.box(0.4, h * 0.6, n * run), CARVE, x - w / 2 - 0.2, y0 + h * 0.3, z0 + n * run / 2);
    b.add(LG.box(0.4, h * 0.6, n * run), CARVE, x + w / 2 + 0.2, y0 + h * 0.3, z0 + n * run / 2);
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
    // the platform carries everything: sanctum, pillared hall, the hall's steps and a landing in front of them
    var JW = W + 16, back = -(W * 2.6 + 18) * 0.62, md = W * 1.25, mz = W / 2 + md / 2 + 0.5, hallF = o.mandapa !== false ? mz + md / 2 + 1 : W / 2 + 1;
    var front = Math.max((W * 2.6 + 18) * 0.38, hallF + 3.6 + 1.6), JD = front - back, JZ = (front + back) / 2;
    b.add(LG.box(JW, jag, JD), STONE, 0, jag / 2, JZ);
    b.add(LG.box(JW + 0.5, 0.3, JD + 0.5), CARVE, 0, 0.15, JZ); b.add(LG.box(JW + 0.24, 0.2, JD + 0.24), CARVE, 0, jag - 0.1, JZ);   // foot and lip mouldings
    LG.foundation(b, STONE, 0, JZ, JW + 0.3, JD + 0.3, 0.1, x, z, rot, gy);   // the platform reaches down to the land on every side
    LG.foundation(b, STONE, 0, front + 1.9, 6.6, 4.2, 0.06, x, z, rot, gy);
    deckCol(x, z, rot, 0, JZ, JW / 2, JD / 2, gy - 1.5, gy + jag);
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
    if (o.mandapa !== false) {
      // the hall stands on a solid moulded base that rests on the platform
      var bh = py - jag; b.add(LG.box(md + 2, bh, md + 2), look, 0, jag + bh / 2, mz);
      [[0.7, 0.34, 0.17], [0.4, 0.3, 0.5], [0.36, 0.26, bh - 0.13]].forEach(function (q) { b.add(LG.box(md + 2 + q[0], q[1], md + 2 + q[0]), CARVE, 0, jag + q[2], mz); });
      deckCol(x, z, rot, 0, mz, md / 2 + 1, md / 2 + 1, gy + jag - 0.6, gy + py);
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
    deckCol(x, z, rot, 0, 0, W / 2 + 1, W / 2 + 1, gy + jag - 0.6, gy + py);
    floor(x, z, rot, 0, JZ, JW / 2, JD / 2, gy + jag);
    (LG.tall = LG.tall || []).push({ x: x, z: z, r: W * 0.9 });
    // steps up to the jagati and the plinth
    var run0 = flight(b, x, z, rot, gy, 0, front, 6, jag, STONE), foot = front + run0;
    flight(b, x, z, rot, gy, 0, hallF, 5, py - jag, CARVE, jag);
    var sz = o.mandapa !== false ? mz + md / 2 - 1.2 : 0; [-1, 1].forEach(function (k) { sideFlight(b, x, z, rot, gy, k, JW / 2, sz, 5, jag, STONE); });   // and from both sides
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
    for (i = 0; i < 6; i++) { lamp(x, z, rot, (i % 2 ? 1 : -1) * (4.2 + (i >> 1) * 2.2), gy + jag + 0.1, front - 0.3); }
    // Nandi, the bull, faces the sanctum
    if (o.nandi) { var nx = -(JW / 2 - 3.2), nz = front - 3.4, nb = LG.Builder(), np = tw(x, z, rot, nx, nz); LG.nandi(nb, 0, 0, 0, 1.2); b.add(LG.box(2.9, 0.6, 4.3), CARVE, nx, jag + 0.3, nz); b.add(LG.box(3.2, 0.16, 4.6), CARVE, nx, jag + 0.08, nz); place(scene, nb, np[0], gy + jag + 0.62, np[1], rot + PI); boxCol(x, z, rot, nx, nz, 1.6, 2.3); }
    // dhvaja stambha: the golden flag pillar
    var fz = front - 3.4, fxl = JW / 2 - 3.2; circCol(x, z, rot, fxl, fz, 1.0);
    b.add(LG.box(1.6, 1.4, 1.6), CARVE, fxl, jag + 0.7, fz);
    b.add(LG.cyl(0.18, 0.26, 12, 10), GOLD, fxl, jag + 7.4, fz);
    for (i = 0; i < 8; i++) b.add(new THREE.TorusGeometry(0.26, 0.05, 6, 14), GOLD, fxl, jag + 2 + i * 1.3, fz, PI / 2);
    var fp = tw(x, z, rot, fxl, fz); flag(scene, fp[0], gy + jag + 12.6, fp[1], o.flag || 0xff7a1a, 2.0);
    var m = place(scene, b, x, gy, z, rot, LG.MAT.monument);
    // tall wild grass and ferns grow up against the old platform (they sway in the wind)
    var gb = LG.Builder(), gr = K.rng(Math.floor(x * 7 + z)), tall = new THREE.PlaneGeometry(0.07, 1.1, 1, 4); tall.translate(0, 0.55, 0);
    var tp = tall.attributes.position; for (i = 0; i < tp.count; i++) { var ty = tp.getY(i); tp.setX(i, tp.getX(i) * (1 - ty / 1.15)); tp.setZ(i, ty * ty * 0.22); }
    for (i = 0; i < 90; i++) {
      var side = Math.floor(gr() * 4), u = gr() - 0.5, off = 0.6 + gr() * 2.4, gx, gz;
      if (side < 2) { gx = u * JW; gz = JZ + (side ? 1 : -1) * (JD / 2 + off); } else { gx = (side === 2 ? 1 : -1) * (JW / 2 + off); gz = JZ + u * JD; }
      if (side > 1 && Math.abs(gz - sz) < 3.4) continue;
      if (Math.abs(gx) < 4 && gz > 0) continue;   // keep the approach to the door clear
      var gw = tw(x, z, rot, gx, gz), gh = LG.groundY(gw[0], gw[1]) - gy, n = 5 + Math.floor(gr() * 5), tint = gr();
      for (var j = 0; j < n; j++) { var ga = gr() * 6.28, gd = gr() * 0.3; gb.add(tall, { c: tint < 0.3 ? 0xa89a4a : 0x5a7a2a, r: 0.85, w: 1 }, gx + Math.cos(ga) * gd, gh, gz + Math.sin(ga) * gd, (gr() - 0.5) * 0.5, ga, (gr() - 0.5) * 0.5, 1, 0.6 + gr() * 0.8, 1); }
    }
    LG.MAT.tallGrass = LG.MAT.tallGrass || LG.mat({ wind: true, side: THREE.DoubleSide, bump: 0, fade: 60 });
    place(scene, gb, x, gy, z, rot, LG.MAT.tallGrass);
    spot((o.id || 'temple') + '.altar', x, z, rot, 0, gy + py, W / 2 + 2.2, PI);
    spot((o.id || 'temple') + '.door', x, z, rot, 0, gy, foot + 2.2, PI);
    spot((o.id || 'temple') + '.hall', x, z, rot, 0, gy + py, o.mandapa !== false ? mz : W / 2 + 0.6, PI);
    spot((o.id || 'temple') + '.deck', x, z, rot, 0, gy + jag, front - 1.2, 0);
    return { mesh: m, top: gy + topY, py: gy + py };
  };

  /* Nandi: Shiva's bull, seated */
  LG.nandi = function (b, x, y, z, s) {
    LG.put(b, 'nandi', { c: 0x4a4744, s: S.SMOOTH, r: 0.38, plain: true }, x, y, z + 0.1 * s, 0, 2.1 * s);
    b.add(LG.box(1.9, 0.16, 3.0), { c: 0x4a4744, s: S.SMOOTH, r: 0.5 }, x, y - 0.02 * s, z, 0, 0, 0, s, s, s);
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
    var L = { c: 0xcdbfa8, s: S.SMOOTH, r: 0.5, plain: true };
    b.add(LG.box(3.4, 0.24, 5.4), STONE, x, y + 0.12 * s, z, 0, 0, 0, s, s, s);
    b.add(LG.box(3.0, 0.9, 5.0), CARVE, x, y + 0.68 * s, z, 0, 0, 0, s, s, s);
    b.add(LG.box(3.4, 0.2, 5.4), STONE, x, y + 1.22 * s, z, 0, 0, 0, s, s, s);
    LG.put(b, 'elephant', L, x, y + 1.3 * s, z, 0, 4.2 * s);
  };

  /* a hip roof with 45-degree hips over a W x D plan, eaves overhanging by ov, ridge at height H */
  function hipRoof(W, D, H, ov) {
    var X = W / 2 + ov, Z = D / 2 + ov, long = X >= Z, rl = Math.abs(X - Z) * 0.9, pos = [], nrm = [];
    var A = [-X, 0, -Z], B = [X, 0, -Z], C = [X, 0, Z], E = [-X, 0, Z];
    var R1 = long ? [-rl, H, 0] : [0, H, -rl], R2 = long ? [rl, H, 0] : [0, H, rl];
    function tri(a, b, c) {
      var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (ny < 0) { var t = b; b = c; c = t; nx = -nx; ny = -ny; nz = -nz; }
      var l = Math.hypot(nx, ny, nz) || 1;
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); for (var i = 0; i < 3; i++) nrm.push(nx / l, ny / l, nz / l);
    }
    if (long) { tri(E, C, R2); tri(E, R2, R1); tri(A, B, R2); tri(A, R2, R1); tri(B, C, R2); tri(E, A, R1); }
    else { tri(A, E, R2); tri(A, R2, R1); tri(B, C, R2); tri(B, R2, R1); tri(A, B, R1); tri(E, C, R2); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    return g;
  }
  LG.hipRoof = hipRoof;

  /* ---------------------------------------------------------------- town houses */
  var HOUSE_C = [0xf2e6d0, 0xe8c88a, 0xd8a070, 0x8aa8d8, 0xe8a8a0, 0xf0d8b0, 0xd8b890];
  var DADO_C = [0x9a4a30, 0x8a5a3a, 0xb07038, 0x6a4a3a, 0x3a5a6a];
  var CURT = [0x9a2a22, 0xc07a2a, 0x2e3e6e, 0x7a2a52, 0xd8c8a8, 0x2e6a4a];   // window curtains: madder red, saffron, indigo, plum, unbleached cotton, green
  /* a town house in the old north-Indian manner: a stone plinth with a moulded cap, a painted dado, corner pilasters,
     string courses and a cornice between storeys, framed windows with sills and hoods on every side, a stone door frame
     with a step, a chhajja eave on brackets over the ground floor, and either a tiled hip roof with a ridge or a flat
     roof with a kangura (stepped merlon) parapet. The street layout and the random sequence are the same as before:
     the extra detail draws from its own generator, so every house stands exactly where it stood. */
  LG.houseDoors = [];
  function mirrorX(g) { var o = g.index ? g.toNonIndexed() : g.clone(), p = o.attributes.position, n = o.attributes.normal, i, j, k; for (i = 0; i < p.count; i += 3) { for (j = 0; j < 3; j++) { p.setX(i + j, -p.getX(i + j)); n.setX(i + j, -n.getX(i + j)); } [p, n].forEach(function (a) { for (k = 0; k < 3; k++) { var t = a.array[(i + 1) * 3 + k]; a.array[(i + 1) * 3 + k] = a.array[(i + 2) * 3 + k]; a.array[(i + 2) * 3 + k] = t; } }); } return o; }
  LG.house = function (b, x, y, z, rot, r) {
    var w = 6 + r() * 5, d = 6 + r() * 4, floors = 1 + (r() < 0.5 ? 1 : 0) + (r() < 0.15 ? 1 : 0), col = LG.pick(r, HOUSE_C);
    var hr = K.rng((Math.floor(x * 131) ^ Math.floor(z * 977) ^ 0x5bd1) >>> 0);
    var PL = { c: col, s: S.PLASTER, r: 0.9 }, TRIM = { c: 0xf6efe0, s: S.PLASTER, r: 0.9 };
    var DADO = { c: LG.pick(hr, DADO_C), s: S.PLASTER, r: 0.92 }, FRAME = { c: 0x4a3020, s: S.WOOD, r: 0.7 }, SILL = { c: 0xd8c0a0, s: S.SANDSTONE, r: 0.85 };
    var put = function (geo, lk, lx, ly, lz, rx, ry, rz) { var p = tw(x, z, rot, lx, lz); b.add(geo, lk, p[0], y + ly, p[1], rx || 0, (ry || 0) + rot, rz || 0); };
    var fh = 3.4, nw0 = Math.max(1, Math.floor(w / 2.4)), doorX = -(w / 2) + (Math.floor(nw0 / 2) + 0.5) * w / nw0;
    // the house stands level with the higher ground under it, on a stone base that reaches down the slope; steps lead up to the door
    var span = LG.groundSpan(x, z, rot, w, d), dq = tw(x, z, rot, doorX, d / 2 + 1.0), rise; y = Math.min(span[1], span[0] + 3.0) - 0.12;
    var fb = { add: function (g, lk, lx, ly, lz) { put(g, lk, lx, ly, lz); } }; LG.foundation(fb, STONE, 0, 0, w + 0.5, d + 0.5, 0.05, x, z, rot, y);
    rise = y + 0.6 - LG.height(dq[0], dq[1]);
    for (var st = 0, ns0 = Math.min(14, Math.ceil(rise / 0.2)); st < ns0; st++) put(LG.box(2.0, rise - st * rise / ns0 + 0.4, 0.34), STONE, doorX, 0.6 - (rise + st * rise / ns0 + 0.4) / 2, d / 2 + 0.36 + st * 0.32);
    if (ns0 > 0) floor(x, z, rot, doorX, d / 2 + 0.2 + ns0 * 0.16, 1.0, ns0 * 0.16, y + 0.6, { from: y + 0.6 - rise, dir: 1 });
    // plinth: stone base, a projecting moulded cap and a shadow line under it
    put(LG.box(w + 0.4, 0.6, d + 0.4), STONE, 0, 0.3, 0);
    put(LG.box(w + 0.62, 0.14, d + 0.62), STONE, 0, 0.6, 0);
    /* one window on a face. face: 0 front (+z), 1 back (-z), 2 right (+x), 3 left (-x); u = position along the face */
    function win(face, u, cy, W2, D2, lit, big) {
      var ww = big ? 0.95 : 0.8, wh = big ? 1.3 : 1.1;
      var ax = face < 2 ? u : (face === 2 ? W2 : -W2), az = face < 2 ? (face === 0 ? D2 : -D2) : u, ry = face === 0 ? 0 : face === 1 ? PI : face === 2 ? PI / 2 : -PI / 2;
      var nx = face === 2 ? 1 : face === 3 ? -1 : 0, nz = face === 0 ? 1 : face === 1 ? -1 : 0, tx = nz !== 0 ? 1 : 0, tz = nx !== 0 ? 1 : 0;
      var at = function (geo, lk, du, dy, dn, rx) { put(geo, lk, ax + tx * du + nx * dn, cy + dy, az + tz * du + nz * dn, rx || 0, ry, 0); };
      at(LG.box(ww, wh, 0.1), { c: 0x1e1612, r: 0.6, e: lit, eg: 0.55, eh: wh }, 0, 0, 0.0);                 // the dark opening, lamplit at night (brighter low down)
      at(LG.box(0.1, wh + 0.2, 0.16), FRAME, -ww / 2 - 0.05, 0, 0.04); at(LG.box(0.1, wh + 0.2, 0.16), FRAME, ww / 2 + 0.05, 0, 0.04);
      at(LG.box(ww * 0.07, wh, 0.06), FRAME, 0, 0, 0.06);                                                   // mullion
      at(LG.box(ww, ww * 0.06, 0.06), FRAME, 0, wh * 0.2, 0.06);                                            // transom
      if (hr() < 0.55) {                                                                                     // a half-drawn cotton curtain, backlit at night
        var cs = hr() < 0.5 ? -1 : 1, cw = ww * (0.26 + hr() * 0.12);
        at(LG.box(cw, wh * 0.94, 0.03), { c: CURT[(hr() * CURT.length) | 0], r: 0.95, e: lit * 0.16, eg: 0.5, eh: wh }, cs * (ww - cw) / 2, -wh * 0.02, 0.055);
      }
      at(LG.box(ww + 0.42, 0.1, 0.26), SILL, 0, -wh / 2 - 0.1, 0.1);                                        // sill
      at(LG.box(ww + 0.5, 0.14, 0.3), TRIM, 0, wh / 2 + 0.18, 0.1);                                         // hood moulding
      if (big) at(LG.box(ww + 0.7, 0.05, 0.55).rotateX(0.32), TRIM, 0, wh / 2 + 0.42, 0.3);   // little sloping chhajja
    }
    for (var f = 0; f < floors; f++) {
      var inset = f * 0.3, W = w - inset, D = d - inset, y0 = 0.6 + f * fh;
      put(LG.box(W, fh, D), PL, 0, y0 + fh / 2, 0);
      if (f === 0) put(LG.box(W + 0.05, 0.85, D + 0.05), DADO, 0, y0 + 0.5, 0);                                // painted dado band
      // corner pilasters with a little base and capital
      for (var k = 0; k < 4; k++) {
        var px = (k & 1 ? 1 : -1) * (W / 2 - 0.12), pz = (k & 2 ? 1 : -1) * (D / 2 - 0.12);
        put(LG.box(0.44, fh - 0.3, 0.44), TRIM, px, y0 + fh / 2 - 0.05, pz);
        put(LG.box(0.56, 0.16, 0.56), TRIM, px, y0 + fh - 0.3, pz);
      }
      // cornice: a two-step moulding between storeys
      put(LG.box(W + 0.5, 0.22, D + 0.5), TRIM, 0, y0 + fh, 0);
      put(LG.box(W + 0.26, 0.12, D + 0.26), TRIM, 0, y0 + fh - 0.17, 0);
      // windows: the street front (same random draws as before), then the sides and the back
      var nw = Math.max(1, Math.floor((w - inset) / 2.4));
      for (var i = 0; i < nw; i++) {
        var wx = -((w - inset) / 2) + (i + 0.5) * (w - inset) / nw;
        if (f === 0 && i === Math.floor(nw / 2)) {
          // a pair of joined leaves set back in the frame; the household answers a knock (LG.houseDoors)
          put(LG.box(1.3, 2.3, 0.08), { c: 0x1a100a, s: S.WOOD }, wx, 0.6 + 1.15, (d - inset) / 2 + 0.01); put(LG.box(1.7, 0.25, 0.25), TRIM, wx, 0.6 + 2.45, (d - inset) / 2 + 0.08);
          [-1, 1].forEach(function (k2) {
            var lb = { add: function (g, lk, lx, ly, lz, rx, ry, rz, sx, sy, sz) { var g2 = g; if (sx != null) g2 = g.clone().scale(sx, sy == null ? sx : sy, sz == null ? sx : sz); if (rz) g2 = (g2 === g ? g.clone() : g2).rotateZ(rz); if (ry) g2 = (g2 === g ? g.clone() : g2).rotateY(ry); if (rx) g2 = (g2 === g ? g.clone() : g2).rotateX(rx); if (k2 > 0) { g2 = mirrorX(g2); lx = -lx; } put(g2, lk, wx + k2 * 0.65 + lx, 0.63 + ly, D / 2 + 0.1 + lz); } };
            LG.doorLeaf(lb, 0.645, 2.24, { lite: true });
          });
          var dp = tw(x, z, rot, wx, D / 2 + 1.0); LG.houseDoors.push([dp[0], y + 0.6, dp[1], (LG.houseDoors.length * 7) % 5]);
          // stone door frame, a threshold step and a carved lintel
          put(LG.box(0.24, 2.5, 0.3), SILL, wx - 0.77, 0.6 + 1.25, D / 2 + 0.06); put(LG.box(0.24, 2.5, 0.3), SILL, wx + 0.77, 0.6 + 1.25, D / 2 + 0.06);
          put(LG.box(2.1, 0.32, 0.36), { c: 0xd4a983, s: S.CARVED, r: 0.85 }, wx, 0.6 + 2.66, D / 2 + 0.08);
          continue;
        }
        var lit = r() < 0.6 ? -(1.7 + r() * 1.0) : 0;
        win(0, wx, 0.6 + f * fh + 1.9, W / 2, D / 2 + 0.02, lit, f === 0);
      }
      var ns = Math.max(1, Math.floor((D - 1.2) / 2.6));
      for (i = 0; i < ns; i++) {
        var u = -(D - 1.2) / 2 + (i + 0.5) * (D - 1.2) / ns;
        win(2, u, y0 + 1.9, W / 2 + 0.02, D / 2, hr() < 0.6 ? -(1.6 + hr() * 1.0) : 0, f === 0);
        win(3, u, y0 + 1.9, W / 2 + 0.02, D / 2, hr() < 0.6 ? -(1.6 + hr() * 1.0) : 0, f === 0);
      }
      var nb = Math.max(1, Math.floor((W - 1.2) / 3.2));
      for (i = 0; i < nb; i++) { var ub = -(W - 1.2) / 2 + (i + 0.5) * (W - 1.2) / nb; win(1, ub, y0 + 1.9, W / 2, D / 2 + 0.02, hr() < 0.4 ? -(1.0 + hr() * 0.8) : 0, false); }
      // the chhajja: a sloping stone eave on brackets along the street front, over the ground floor of taller houses
      if (f === 0 && floors > 1) {
        put(LG.box(W + 0.4, 0.07, 1.0).rotateX(0.3), TRIM, 0, y0 + fh - 0.48, D / 2 + 0.45);
        var nbr = Math.max(2, Math.round(W / 1.6));
        for (i = 0; i <= nbr; i++) put(LG.box(0.12, 0.12, 0.72).rotateX(-0.75), FRAME, -W / 2 + 0.2 + i * (W - 0.4) / nbr, y0 + fh - 0.85, D / 2 + 0.28);
      }
    }
    var top = 0.6 + floors * fh, Wt = w - (floors - 1) * 0.3, Dt = d - (floors - 1) * 0.3;
    var flatRoof = !(r() < 0.45);
    if (!flatRoof) {
      // terracotta hip roof: overhanging eaves with a soffit and fascia, a ridge cap, finials on the ridge ends
      var rh = Math.min(Wt, Dt) * 0.34, ov = 0.55, TILE = { c: 0xa85a3a, s: S.TERRACOTTA, r: 0.85 };
      put(hipRoof(Wt, Dt, rh, ov), TILE, 0, top + 0.18, 0);
      put(LG.box(Wt + ov * 2, 0.1, Dt + ov * 2), FRAME, 0, top + 0.12, 0);                                       // fascia / soffit
      var rl = Math.abs(Wt - Dt) * 0.45, along = Wt >= Dt;
      if (rl > 0.2) put(LG.box(along ? rl * 2 + 0.3 : 0.24, 0.16, along ? 0.24 : rl * 2 + 0.3), { c: 0x7a3a24, s: S.TERRACOTTA, r: 0.85 }, 0, top + 0.18 + rh + 0.04, 0);
      [-1, 1].forEach(function (s2) { put(LG.lathe([[0.12, 0], [0.16, 0.12], [0.06, 0.3], [0.1, 0.4], [0.01, 0.6]], 8), { c: 0x8a4428, s: S.TERRACOTTA, r: 0.8 }, along ? s2 * rl : 0, top + 0.18 + rh, along ? 0 : s2 * rl); });
    } else {
      // flat roof: parapet with a coping and kangura merlons, corner finials, sometimes a little chhatri
      put(LG.box(w + 0.2, 0.7, 0.3), TRIM, 0, top + 0.35, d / 2); put(LG.box(w + 0.2, 0.7, 0.3), TRIM, 0, top + 0.35, -d / 2);
      put(LG.box(0.3, 0.7, d), TRIM, w / 2, top + 0.35, 0); put(LG.box(0.3, 0.7, d), TRIM, -w / 2, top + 0.35, 0);
      put(LG.box(w + 0.36, 0.1, 0.4), TRIM, 0, top + 0.74, d / 2);
      var nm = Math.floor(w / 0.9);
      for (i = 0; i < nm; i++) { var mx = -w / 2 + 0.45 + i * (w - 0.9) / Math.max(1, nm - 1); put(LG.box(0.34, 0.34, 0.26), TRIM, mx, top + 0.96, d / 2); put(LG.box(0.2, 0.16, 0.2), TRIM, mx, top + 1.2, d / 2); }
      for (k = 0; k < 4; k++) put(LG.lathe([[0.2, 0], [0.2, 0.25], [0.26, 0.32], [0.12, 0.5], [0.16, 0.62], [0.01, 0.85]], 8), TRIM, (k & 1 ? 1 : -1) * w / 2, top + 0.7, (k & 2 ? 1 : -1) * d / 2);
      if (r() < 0.25) { var cp = tw(x, z, rot, w * 0.25, -d * 0.2); chhatri(b, cp[0], y + top, cp[1], 1.1, TRIM, TRIM); }
    }
    // cloth awning over the door
    if (r() < 0.6) put(LG.box(2.6, 0.06, 1.4).rotateX(0.25), { c: LG.pick(r, [0xc8202a, 0xff9a1a, 0x2a6ac8, 0x1a8a5a, 0xffd040]), s: S.SILK, r: 0.8 }, doorX, 3.1, d / 2 + 0.7);
    // a potted tulsi by the door in some houses
    if (hr() < 0.6) { var tx2 = doorX + (hr() < 0.5 ? -1 : 1) * 1.55, tq = tw(x, z, rot, tx2, d / 2 + 0.62), ty = Math.max(LG.height(tq[0], tq[1]), y - 0.3); LG.put(b, 'pot', { r: 0.85 }, tq[0], ty, tq[1], hr() * 6, 0.5); LG.bush(tq[0], ty + 0.42, tq[1], 0.34, { flower: LG.pick(hr, [0xff5a8a, 0xffc030, 0xfff4ea]), b: b, nf: 8, fs: 0.045 }); }
    LG.colliders.push({ x: x, z: z, hw: w / 2 + 0.3, hd: d / 2 + 0.3, c: Math.cos(rot), s: Math.sin(rot) });
    lamp(x, z, rot, 0.9, y + 1.0, d / 2 + 0.4);
    if (LG.homes) LG.homes.push({ x: x, z: z, w: w, d: d, rot: rot, top: y + top, flat: flatRoof });
    return { w: w, d: d };
  };

  /* market stall: posts, a striped canopy and wares */
  LG.stalls = [];
  LG.stall = function (b, x, y, z, rot, r) {
    LG.stalls.push({ x: x, z: z, rot: rot });
    var put = function (geo, lk, lx, ly, lz, rx, ry, rz) { var p = tw(x, z, rot, lx, lz); b.add(geo, lk, p[0], y + ly, p[1], rx || 0, (ry || 0) + rot, rz || 0); };
    for (var i = 0; i < 4; i++) put(LG.cyl(0.06, 0.07, 2.6, 6), WOOD, (i % 2 ? 1.4 : -1.4), 1.3, (i < 2 ? 1 : -1));
    put(LG.box(3.2, 0.08, 2.4), { c: LG.pick(r, [0xc8202a, 0xff9a1a, 0x2a6ac8, 0xd040a0, 0xffd040]), s: S.SILK, r: 0.8 }, 0, 2.65, 0, 0.12);
    put(LG.box(2.8, 0.9, 1.6), WOOD, 0, 0.45, 0.2);
    // a sloping display of trays, each heaped with one kind of fruit or vegetable
    var FR = [['apple', 0.13], ['lime', 0.1], ['pomegranate', 0.14], ['lemon', 0.1], ['onion', 0.12], ['batata', 0.15], ['lychee', 0.08]], at0 = Math.floor(r() * 7);
    for (i = 0; i < 6; i++) {
      var fr = FR[(at0 + i) % 7], fx = -0.92 + (i % 3) * 0.92, fz = i < 3 ? -0.22 : 0.62, q = tw(x, z, rot, fx, fz), nn = Math.min(6, Math.floor(0.7 / fr[1]));
      put(LG.box(0.86, 0.1, 0.78), { c: 0x8a6238, s: S.WOOD, r: 0.8 }, fx, 0.94, fz);
      LG.heap(b, fr[0], { r: 0.55 }, q[0], y + 0.99, q[1], nn, nn, fr[1], r, rot, 2);
    }
    q = tw(x, z, rot, 0.2, 0.2); LG.put(b, 'bananas', { r: 0.6 }, q[0], y + 1.1, q[1], rot + 0.4, 0.3);
    [[1.75, 1.15, 'basket', 0.5], [-1.8, 1.0, 'pot1', 0.42], [1.85, 0.45, 'pot', 0.4]].forEach(function (g) { var w = tw(x, z, rot, g[0], g[1]); LG.put(b, g[2], { s: g[2] === 'pot1' ? S.GOLD : 0, m: g[2] === 'pot1' ? 0.9 : 0, r: g[2] === 'pot1' ? 0.4 : 0.85 }, w[0], y, w[1], rot + r() * 3, g[3]); });
    LG.colliders.push({ x: x, z: z, hw: 1.6, hd: 1.2, c: Math.cos(rot), s: Math.sin(rot) });
  };

  /* a city wall segment with merlons, from (ax,az) to (bx,bz) */
  LG.wall = function (b, ax, az, bx, bz, h, look) {
    look = look || STONE;
    var len = Math.hypot(bx - ax, bz - az), rot = Math.atan2(bx - ax, bz - az), cx = (ax + bx) / 2, cz = (az + bz) / 2;
    var n = Math.ceil(len / 20);
    for (var i = 0; i < n; i++) {
      var t0 = i / n, t1 = (i + 1) / n, sx = ax + (bx - ax) * (t0 + t1) / 2, sz = az + (bz - az) * (t0 + t1) / 2, gy = LG.groundY(sx, sz) - 1, lo = Math.min(gy, LG.groundSpan(sx, sz, rot, 3, len / n)[0] - 0.8);
      b.add(LG.box(3, gy + h + 1 - lo, len / n + 0.3), look, sx, (gy + h + 1 + lo) / 2, sz, 0, rot, 0);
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
  /* the streets inside the walls, as [x0, z0, x1, z1] pieces, and where the street furniture (city.js) is put */
  LG.cityStreets = function () { return [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0]].map(function (q) { var a = LG.ROADS[q[0]][q[1]], b = LG.ROADS[q[0]][q[1] + 1]; return [a[0], a[1], b[0], b[1]]; }); };
  LG.placeCity = function (scene, b) { return place(scene, b, 0, 0, 0, 0); };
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
    var by0 = LG.groundY(-10, 290), ring = function (r0, r1, y0, y1, lk) { var w = r1 - r0; [[0, 1], [0, -1]].forEach(function (q) { sw.add(LG.box(r1 * 2, y1 - y0, w), lk, -10, (y0 + y1) / 2, 290 + q[1] * (r0 + w / 2)); sw.add(LG.box(w, y1 - y0, r0 * 2), lk, -10 + q[1] * (r0 + w / 2), (y0 + y1) / 2, 290); }); };
    if (LG.terrainHole) LG.terrainHole(-15, 285, -5, 295);
    ring(4.9, 5.7, -1.6, 0.42, CARVE); ring(4.8, 5.85, 0.42, 0.58, STONE);           // the carved rim
    for (i = 0; i < 8; i++) ring(4.4 - i * 0.42, 5.0, -8, -0.35 - i * 0.4, STONE);    // steps going down on all four sides
    for (i = 0; i < 4; i++) { var ca = i * PI / 2 + PI / 4; LG.chhatri(sw, -10 + Math.cos(ca) * 7.4, 0.5, 290 + Math.sin(ca) * 7.4, 0.62, CARVE, CARVE); }
    place(scene, sw, 0, by0, 0, 0);
    var tank = new THREE.Mesh(new THREE.PlaneGeometry(7.7, 7.7).rotateX(-PI / 2), LG.waterMat({ depth: 2 })); tank.position.set(-10, by0 - 1.25, 290); scene.add(tank); if (LG.Env && LG.Env.addWater) LG.Env.addWater(tank, true);
    LG.colliders.push({ x: -10, z: 290, hw: 5.9, hd: 5.9, c: 1, s: 0 });
    // barracks and training ground (south-west)
    var bx = -120, bz = 330, by = LG.groundY(bx, bz);
    LG.foundation(hb, STONE, bx, bz - 14, 36.4, 10.4, by + 0.05, 0, 0, 0, 0); hb.add(LG.box(36, 5, 10), { c: 0xc89870, s: S.SANDSTONE }, bx, by + 2.5, bz - 14); LG.colliders.push({ x: bx, z: bz - 14, hw: 18.3, hd: 5.3, c: 1, s: 0 });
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
    for (var i = 0; i < 48; i++) { var a = i / 48 * PI * 2; if (Math.abs(LG.wrap(a - 0.1)) < 0.18) continue; var px = R.x + Math.cos(a) * 58, pz = R.z + Math.sin(a) * 58, gy = LG.groundY(px, pz); var ph = 5.4 + r() * 1.6; kb.add(LG.flute([[0.3, -0.8], [0.27, ph * 0.5], [0.23, ph * 0.86], [0.13, ph * 0.94], [0.001, ph]], 5, 0.12, 15), { c: 0x5a4432, s: S.BARK, r: 0.95 }, px, gy, pz, (r() - 0.5) * 0.12, r() * 6, (r() - 0.5) * 0.12); if (Math.abs(LG.wrap(a + PI * 2 / 48 - 0.1)) >= 0.18) [1.5, 3.4].forEach(function (q) { var a9 = a + PI * 2 / 48, qx = R.x + Math.cos(a9) * 58, qz = R.z + Math.sin(a9) * 58, gq = LG.groundY(qx, qz); kb.add(LG.tube([[px, gy + q, pz], [(px + qx) / 2, (gy + gq) / 2 + q + 0.05, (pz + qz) / 2], [qx, gq + q, qz]], function () { return 0.12; }, 3, 6), { c: 0x4a3626, s: S.BARK, r: 0.95 }); kb.add(new THREE.TorusGeometry(0.3, 0.05, 5, 12).rotateX(PI / 2), { c: 0x9a8458, s: S.SILK, r: 0.95 }, px, gy + q, pz, 0.2, 0, 0.1); }); LG.colliders.push({ x: px, z: pz, r: 0.9 }); }
    for (i = 0; i < 9; i++) {
      a = i / 9 * PI * 2 + 0.3; var tx = R.x + Math.cos(a) * 30, tz = R.z + Math.sin(a) * 30, ty = LG.groundY(tx, tz);
      LG.warTent(kb, tx, tz, 4.3 - (i % 3) * 0.35, 6.4 - (i % 3) * 0.7, Math.atan2(R.x - tx, R.z - tz), { c: [0x6a2f24, 0x57432c, 0x4b2c33][i % 3], c2: [0xb0803a, 0x7a2a1c, 0xa8743a][i % 3], flag: i % 2 ? 0x8a1a14 : 0 });
      LG.colliders.push({ x: tx, z: tz, r: 4.6 });
    }
    // tusk totems and a war drum around the great fire
    for (i = 0; i < 6; i++) {
      a = i / 6 * PI * 2; var ox = R.x + Math.cos(a) * 14, oz = R.z + Math.sin(a) * 14, oy = LG.groundY(ox, oz);
      LG.totem(kb, ox, oz, Math.atan2(R.x - ox, R.z - oz)); LG.colliders.push({ x: ox, z: oz, r: 0.55 });
    }
    LG.campfire(kb, R.x, R.z, 1.7, 5); LG.colliders.push({ x: R.x, z: R.z, r: 1.9, see: 1 });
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
    nb.add(LG.cyl(22, 24, 3, 48), WS, nx, -2.5, nz);
    nb.add(LG.lathe([[21.4, -9.5], [21.4, -5.6], [20.2, -5.2], [20.2, -4.2], [23.6, -3.6]], 48), WS, nx, 0, nz); for (i = 0; i < 6; i++) nb.add(LG.lathe([[24.4 + i * 0.9, -9.5], [24.4 + i * 0.9, -1.5 - i * 0.5], [22.5, -1.5 - i * 0.5]], 48), WS, nx, 0, nz);   // steps down into the lake, built up from its bed
    for (i = 0; i < 12; i++) { a = i / 12 * PI * 2; nb.add(LG.cyl(0.5, 0.6, 8, 10), WS, nx + Math.cos(a) * 18, 3, nz + Math.sin(a) * 18); }
    nb.add(LG.cyl(19.5, 19.5, 1, 32), WS, nx, 7.5, nz);
    nb.add(LG.tower(16, 7, { rathas: 2, ridges: 8, top: 0.35 }), WS, nx, 8, nz);
    nb.add(LG.amalaka(2.4, 1, 24), WS, nx, 24.6, nz); kalasha(nb, nx, 25.5, nz, 1);
    // a causeway from the shore
    for (i = 0; i < 34; i++) { nb.add(LG.box(5, 1, 4), WS, nx + 24 + i * 4, -1.0, nz + 6 + i * 2.2); if (i % 3 === 1) nb.add(LG.box(2.2, 8.4, 2.6), WS, nx + 24 + i * 4, -5.4, nz + 6 + i * 2.2); }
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
    ab.add(LG.cyl(10, 11, 1.2, 8), BAS, axr, ay + 0.6, azr); var ad = ay - LG.groundSpan(axr, azr, 0, 24, 24)[0] + 1.5; for (i = 0; i * 2 < ad; i++) ab.add(LG.cyl(11 + i * 0.5, 11.6 + i * 0.5, 2.1, 8), BAS, axr, ay - 1 - i * 2, azr);      // built up from the slope below
    ab.add(LG.cyl(3.2, 3.6, 1.2, 4), BAS, axr, ay + 1.8, azr, 0, PI / 4, 0);   // the square yajna kunda
    ab.add(LG.cyl(2.6, 2.6, 0.2, 4), EMB, axr, ay + 2.45, azr, 0, PI / 4, 0);
    for (i = 0; i < 8; i++) { a = i / 8 * PI * 2; ab.add(LG.box(1.2, 6 + (i % 2) * 2, 1.2), BAS, axr + Math.cos(a) * 9, ay + 3, azr + Math.sin(a) * 9); ab.add(LG.lathe([[0.4, 0], [0.6, 0.3], [0.2, 0.6]], 8), GOLD, axr + Math.cos(a) * 9, ay + 6 + (i % 2) * 2, azr + Math.sin(a) * 9); }
    place(scene, ab, 0, 0, 0, 0);
    LG.fires.push([axr, ay + 2.5, azr, 3]);
    LG.floors.push({ x: axr, z: azr, hw: 10, hd: 10, c: 1, s: 0, y: ay + 1.2 });
    LG.spots['agnigiri.altar'] = { x: axr + 5, y: ay + 1.2, z: azr + 5 };

    // ---- Yamadvara: the basalt gate of Yama in the ravine
    // it stands on the floor of the ravine and spans it, wall to wall
    var yb = LG.Builder(), yx = -470, yz = 1042, ya = -0.876, yc = Math.cos(ya), ys = Math.sin(ya), yy = LG.groundSpan(yx, yz, ya, 24, 6)[0];
    function yat(lx, lz) { return [yx + lx * yc + lz * ys, yz - lx * ys + lz * yc]; }
    var YS = { c: 0x2a2c36, s: S.CARVED, r: 0.6 }, YB = { c: 0x5a8aff, e: 1.4 };
    [-1, 1].forEach(function (k) { var q = yat(k * 9, 0); yb.add(LG.box(6, 3.2, 6), YS, q[0], yy + 0.8, q[1], 0, ya, 0); yb.add(LG.box(4, 26, 4), YS, q[0], yy + 13, q[1], 0, ya, 0); yb.add(LG.tower(8, 2.4, { rathas: 1, top: 0.3 }), YS, q[0], yy + 26, q[1], 0, ya, 0); LG.colliders.push({ x: q[0], z: q[1], r: 3 }); });
    yb.add(LG.box(22, 3, 4), YS, yx, yy + 22, yz, 0, ya, 0);
    // the buffalo-horn crest of Yama's mount
    [-1, 1].forEach(function (k) { yb.add(LG.tube([[0, 0, 0], [k * 3, 1.5, 0], [k * 5, 0.5, 0], [k * 6, 3, 0]], function (t) { return 0.8 * (1 - t * 0.8); }, 16, 8), { c: 0x1a1a20, s: S.MARBLE, r: 0.3 }, yx, yy + 24, yz, 0, ya, 0); });
    for (i = 0; i < 6; i++) { var yq = yat(-5.6 + i * 2.24, 4); yb.add(new THREE.SphereGeometry(0.3, 8, 6), YB, yq[0], LG.groundY(yq[0], yq[1]) + 1, yq[1]); }
    place(scene, yb, 0, 0, 0, 0);
    { var yg = yat(0, 9); LG.spots['yamadvara.gate'] = { x: yg[0], y: LG.groundY(yg[0], yg[1]), z: yg[1] }; }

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
    for (i = 0; i < 7; i++) { a = i / 7 * PI * 2; var cx3 = hx + 30 + Math.cos(a) * 14, cz3 = hz + 10 + Math.sin(a) * 10, cy3 = LG.groundY(cx3, cz3); LG.warTent(cb, cx3, cz3, 2.2, 3.4, Math.atan2(hx + 30 - cx3, hz + 10 - cz3), { c: [0xd08a3c, 0xc9b48a, 0xb8562c][i % 3], c2: 0x8a2a1a, flag: i % 3 === 0 ? 0xff8a1a : 0 }); LG.colliders.push({ x: cx3, z: cz3, r: 2.4 }); }
    LG.campfire(cb, hx + 30, hz + 10, 1.05, 9); LG.colliders.push({ x: hx + 30, z: hz + 10, r: 1.3, see: 1 });
    place(scene, cb, 0, 0, 0, 0);
    LG.fires.push([hx + 30, LG.groundY(hx + 30, hz + 10), hz + 10, 1.2]);
    LG.spots['himavat.camp'] = { x: hx + 30, y: LG.groundY(hx + 30, hz + 10), z: hz + 10 };

    // ---- Kailasa summit: no hand built anything here. Only the Trishul, the snows and the light.
    var ky = LG.height(0, -1260);
    LG.spots['kailasa.summit'] = { x: 0, y: ky, z: -1260 };
    LG.spots['kailasa.foot'] = { x: 0, y: LG.height(0, -1060), z: -1060 };
  };

  /* lion and makara statues */
  LG.lionStatue = function (b, x, y, z, s) {
    b.add(LG.box(2.6, 0.5, 3.4), STONE, x, y + 0.1 * s, z, 0, 0, 0, s, s, s); b.add(LG.box(2.2, 0.5, 3.0), CARVE, x, y + 0.6 * s, z, 0, 0, 0, s, s, s);
    LG.put(b, 'lion', { c: 0xcaa274, s: S.SMOOTH, r: 0.6, plain: true }, x, y + 0.85 * s, z + 0.1 * s, 0, 3.3 * s);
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
  /* the top of a platform within a leap of someone at (x,y,z) who heads along (dx,dz): {x,y,z} to land on, or null */
  LG.ledge = function (x, z, y, dx, dz, max) {
    max = max || 3.4; var l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    for (var s = 0.9; s < 2.3; s += 0.45) {
      var px = x + dx * s, pz = z + dz * s, g = LG.ground(px, pz, y + max - 1.6);
      if (g - y < 0.7 || g - y > max || g < LG.height(px, pz) + 0.3) continue;
      var c = LG.collide(px, pz, 0.35, g); if (Math.abs(c[0] - px) + Math.abs(c[1] - pz) < 0.02) return { x: px, y: g, z: pz };
    }
    return null;
  };
  /* one step of a leap L {t, d, a:[x,y,z], b:{x,y,z}} into pos; true while it lasts */
  LG.leap = function (L, pos, dt) {
    L.t += dt; var k = Math.min(1, L.t / L.d), u = Math.min(1, k * 1.5), h = Math.max(0, (k - 0.25) / 0.75);
    pos.y = L.a[1] + (L.b.y - L.a[1]) * u * u * (3 - 2 * u) + Math.sin(PI * k) * 0.45; pos.x = L.a[0] + (L.b.x - L.a[0]) * h; pos.z = L.a[2] + (L.b.z - L.a[2]) * h;
    return k < 1;
  };
  /* how far (0..1) the camera may stand back along the line from the head to its place before a wall or a big rock
     comes between them. Posts, bushes and people never count; doors that stand open do not either. */
  LG.camReach = function (x0, y0, z0, x1, y1, z1, thin) {
    var C = LG.colliders, G = gridOf(CG, C), dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L = G.query((x0 + x1) / 2, (z0 + z1) / 2, Math.abs(dx) / 2 + 0.3, Math.abs(dz) / 2 + 0.3, -1), best = 1, m = thin ? 0.3 : 0.24;
    for (var k = 0; k < L.length; k++) {
      var c = C[L[k]], t0 = 0, t1 = 1; if (c.off || c.see) continue;
      if (c.r) {
        if (c.r < (thin ? 0.3 : 1.1)) continue;
        var ex = x0 - c.x, ez = z0 - c.z, a = dx * dx + dz * dz, b = ex * dx + ez * dz, rr = c.r + (thin ? 0.15 : 0), q = ex * ex + ez * ez - rr * rr, disc = b * b - a * q; if (q <= 0 || a < 1e-6 || disc <= 0) continue;
        t0 = (-b - Math.sqrt(disc)) / a; if (t0 <= 0 || t0 >= 1) continue; t1 = t0;
      } else {
        if (Math.max(c.hw, c.hd) < 0.7) continue;
        var px = x0 - c.x, pz = z0 - c.z, ax = px * c.c - pz * c.s, az = px * c.s + pz * c.c, vx = dx * c.c - dz * c.s, vz = dx * c.s + dz * c.c, hw = c.hw + m, hd = c.hd + m;
        if (Math.abs(ax) < hw && Math.abs(az) < hd) continue;      // the head is already inside this footprint (a counter, a kerb)
        if (Math.abs(vx) < 1e-6) { if (Math.abs(ax) > hw) continue; } else { var u0 = (-hw - ax) / vx, u1 = (hw - ax) / vx; t0 = Math.max(t0, Math.min(u0, u1)); t1 = Math.min(t1, Math.max(u0, u1)); }
        if (Math.abs(vz) < 1e-6) { if (Math.abs(az) > hd) continue; } else { var w0 = (-hd - az) / vz, w1 = (hd - az) / vz; t0 = Math.max(t0, Math.min(w0, w1)); t1 = Math.min(t1, Math.max(w0, w1)); }
        if (t0 >= t1 || t0 <= 0) continue;
      }
      // a line that passes over a low wall, a stall or a counter is clear
      var y = y0 + dy * t0, top = c.y1 != null ? c.y1 : LG.groundY(c.x, c.z) + (c.h || (Math.min(c.hw || 9, c.hd || 9) > 2.4 ? 4.2 : 2.6)), low = c.y0 != null ? c.y0 : -1e9;
      if (y > top || y < low) continue;
      if (t0 < best) best = t0;
    }
    return best;
  };
})();
