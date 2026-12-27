/* =====================================================================================
   THE LAND OF THE GODS · the Vajra Mahal, an ancient Hindu royal palace (redesigned Dec 2026)

   Trabeated stone architecture only: carved pillars with kalasha capitals and bracket corbels,
   mandapas, a Dravidian gopuram, Nagara shikharas and stepped phamsana roofs crowned by amalakas
   and kalashas, sloping chhajja eaves, jali screens, an elephant frieze on the plinth. No domes,
   no cusped arches.

   Plan (local frame, front = +z, x east; heights above the ground at the origin):
     forecourt (ground)   gopuram gate, processional way, lotus fountain, dhvaja stambha, deepastambhas,
                          the royal lawn (the creation screen), a lotus kund, the nritya mandapa, a service yard
     plinth (Y0 = 3.2)    lx -66..40, lz -58..2, a grand stair and a service stair
     Raj Mahal            lx -34..34, lz -32..-6 behind a pillared verandah; two storey wings and a double
                          height Darbar; stair pavilions at lx -40..-34 and 34..40
       ground             Darbar hall (Simhasana), dining hall, library (secret stair), council, treasury
       upper (Y1 = 10)    king's dressing room and bedchamber (bath alcove, balcony), queen's dressing room
                          (prayer corner) and bedchamber (balcony), the musicians' gallery over the hall,
                          the terrace over the verandah
       below (YC = -0.6)  the treasury vault; a tunnel from the library to the dungeon
     back court           palace temple (Shiva Lingam), stepped pushkarini, cloisters, tulsi; princes'
                          chamber and bath house (west), two guest suites (east)
     service wing         barracks (stair down to the dungeon), armoury, royal kitchen, stores, servants
   Colliders carry height bands (y0/y1) per storey, upper storeys and cellars are 'lvl' (see arch.js LG.collide).
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, K = OASIS.Kit, PI = Math.PI, S = LG.S, A = LG.A, I = LG.Interior;
  var V3 = THREE.Vector3;
  var P = LG.Palace = {};

  var Y0 = 3.2, Y1 = 10.0, Y2 = 16.4, YC = -0.6, YD = 9.4;
  var BG = [Y0 - 0.5, Y1 - 0.4], BU = [Y1 - 0.3, Y2, true], BC = [YC - 0.5, Y0 - 0.5, true];

  /* looks */
  var SAND = { c: 0xd9b088, s: S.SANDSTONE, r: 0.85 }, SANDL = { c: 0xe8cba4, s: S.SANDSTONE, r: 0.85 }, CARV = { c: 0xd4a77e, s: S.CARVED, r: 0.82 };
  var REDS = { c: 0xa85a3e, s: S.CARVED, r: 0.85 }, GRAN = { c: 0x6a625a, s: S.ROCK, r: 0.7 }, GRAND = { c: 0x3a3632, s: S.ROCK, r: 0.6 };
  var MARB = { c: 0xf2ece2, s: S.MARBLE, r: 0.25 }, MARBD = { c: 0x26262a, s: S.MARBLE, r: 0.2 }, MARBR = { c: 0xb04a3a, s: S.MARBLE, r: 0.25 }, MARBY = { c: 0xe8c890, s: S.MARBLE, r: 0.25 };
  var GOLD = A.GOLD, JALI = { c: 0xdcb48a, s: S.CARVED, r: 0.8, e: -0.55 }, LIT = { c: 0x2a2018, s: S.SANDSTONE, r: 0.8, e: -1.1 }, SHADE = { c: 0x1e1814, s: S.SANDSTONE, r: 0.9 };
  var TILE = { c: 0x9a4a2e, s: S.TERRACOTTA, r: 0.8 }, PAVE = { c: 0xc8a882, s: S.SANDSTONE, r: 0.9 }, LAWN = { c: 0x5f7a34, s: S.TURF, r: 0.95 };
  var LIME = { c: 0xf0e2c4, s: S.PLASTER, r: 0.85 }, OCH = { c: 0xd89a4a, s: S.PLASTER, r: 0.85 }, PRED = { c: 0x8a2418, s: S.PLASTER, r: 0.8 }, INDI = { c: 0x26346e, s: S.PLASTER, r: 0.8 };
  var TURQ = { c: 0x2a7a78, s: S.PLASTER, r: 0.8 }, SAFP = { c: 0xe07a1e, s: S.PLASTER, r: 0.8 }, CREAM = { c: 0xf4ead4, s: S.PLASTER, r: 0.85 };
  var TEAK = { c: 0x5a3418, s: S.WOOD, r: 0.6 }, ROSEW = { c: 0x3a1a10, s: S.WOOD, r: 0.5 }, SANDW = { c: 0xb08050, s: S.WOOD, r: 0.6 };
  var SILKR = { c: 0x8e1420, s: S.SILK, r: 0.72 }, SILKB = { c: 0x1c2e6a, s: S.SILK, r: 0.72 }, SILKG = { c: 0x0e5a3a, s: S.SILK, r: 0.72 }, SAFF = { c: 0xe8761a, s: S.SILK, r: 0.72 };
  var SILKP = { c: 0x7a1a5a, s: S.SILK, r: 0.72 }, SILKY = { c: 0xe8b830, s: S.SILK, r: 0.7 }, COTTON = { c: 0xf2ead8, s: S.SILK, r: 0.9 }, GAUZE = { c: 0xf6ead0, s: S.SILK, r: 0.85 };
  var BRASS = { c: 0xd8a24a, s: S.GOLD, m: 1, r: 0.32 }, COPPER = { c: 0xc06a3a, s: S.GOLD, m: 1, r: 0.38 }, SILVER = { c: 0xd8dce4, m: 1, r: 0.18 }, IRON = { c: 0x34302c, s: S.PLATE, m: 0.8, r: 0.5 }, STEEL = { c: 0xc8ccd4, m: 1, r: 0.25 };
  var TERRA = { c: 0xa85a3a, s: S.TERRACOTTA, r: 0.8 }, CLAY = { c: 0x7a4a2e, s: S.TERRACOTTA, r: 0.9 }, STRAW = { c: 0xc8a860, s: S.HAIR, r: 0.95 }, SOOT = { c: 0x2a2420, s: S.CARVED, r: 0.9 };
  var LEAF = { c: 0x2e6a22, s: S.LEAF, r: 0.8 }, MARI = { c: 0xff8a10, s: S.SILK, r: 0.7 }, FIRE = { c: 0xff8a2a, e: 1.6, r: 0.9 }, EMBER = { c: 0xff4a10, e: 1.0, r: 0.9 }, PALM = { c: 0xc8a86a, s: S.WOOD, r: 0.8 };
  function gem(c) { return { c: c, e: 0.7, r: 0.12, m: 0.2 }; }

  /* ---------------------------------------------------------------- frame helpers (local coords, y above GY) */
  var F, GY, grp, LV = BG;
  function box(b, lk, x0, x1, y0, y1, z0, z1) { if (x1 - x0 < 1e-3 || y1 - y0 < 1e-3 || z1 - z0 < 1e-3) return; b.add(LG.box(x1 - x0, y1 - y0, z1 - z0), lk, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); }
  function band(c, bd) { if (bd === undefined) bd = LV; if (bd) { c.y0 = GY + bd[0]; c.y1 = GY + bd[1]; if (bd[2]) c.lvl = true; } return c; }
  function col(x0, x1, z0, z1, bd) { A.boxCol(F.x, F.z, F.rot, (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2); return band(LG.colliders[LG.colliders.length - 1], bd); }
  function circ(x, z, r, bd) { A.circCol(F.x, F.z, F.rot, x, z, r); return band(LG.colliders[LG.colliders.length - 1], bd); }
  function flo(x0, x1, z0, z1, y, ramp, own) { var p = F.w((x0 + x1) / 2, (z0 + z1) / 2); LG.floors.push({ x: p[0], z: p[1], hw: (x1 - x0) / 2, hd: (z1 - z0) / 2, c: F.c, s: F.s, y: GY + y, ramp: ramp ? { from: GY + ramp[0], dir: ramp[1], ax: !!ramp[2] } : null, own: !!own }); }
  function room(x0, x1, z0, z1, y0, y1, name) { I.rooms.push({ x: F.x, z: F.z, c: F.c, s: F.s, x0: x0, x1: x1, z0: z0, z1: z1, y0: GY + y0, y1: GY + y1, name: name }); }
  function lampIn(x, y, z) { var p = F.w(x, z); LG.lamps.push([p[0], GY + y, p[1], 'in']); }
  function lampOut(x, y, z) { var p = F.w(x, z); LG.lamps.push([p[0], GY + y, p[1]]); }
  function spot(name, x, y, z, face) { var p = F.w(x, z); LG.spots[name] = { x: p[0], y: GY + y, z: p[1], rot: F.rot + (face || 0) }; }
  /* a builder proxy that places parts at (x,y,z) turned by ry (furniture that faces any way) */
  function xf(b, x, y, z, ry, s) {
    var Mp = new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry || 0, 0)), new V3(s || 1, s || 1, s || 1));
    var e = new THREE.Euler(), q = new THREE.Quaternion(), p = new V3(), sc = new V3(), L = new THREE.Matrix4(), M = new THREE.Matrix4();
    return { add: function (geo, lk, px, py, pz, rx, ry2, rz, sx, sy, sz) {
      if (px && px.isMatrix4) M.multiplyMatrices(Mp, px);
      else { e.set(rx || 0, ry2 || 0, rz || 0); q.setFromEuler(e); p.set(px || 0, py || 0, pz || 0); sc.set(sx == null ? 1 : sx, sy == null ? (sx == null ? 1 : sx) : sy, sz == null ? (sx == null ? 1 : sx) : sz); M.multiplyMatrices(Mp, L.compose(p, q, sc)); }
      b.add(geo, lk, M); return this;
    } };
  }
  /* a wall along x (thickness t0..t1 in z) or along z; openings [{a, b, y0, y1}] */
  function wall(b, lk, ax, c0, c1, t0, t1, y0, y1, open, bd) {
    // openings outside this stretch of wall are ignored, ones that straddle its ends are clipped to it
    open = (open || []).filter(function (o) { return o.b > c0 + 1e-3 && o.a < c1 - 1e-3; }).map(function (o) { return { a: Math.max(c0, o.a), b: Math.min(c1, o.b), y0: o.y0, y1: o.y1, jali: o.jali }; }).sort(function (p, q) { return p.a - q.a; });
    var fancy = b && y1 - y0 > 4 && (lk === CREAM || lk === LIME || lk === OCH);
    var seg = function (u0, u1, v0, v1) { if (!b) return; if (fancy && u1 - u0 > 0.05) dress(b, ax, u0, u1, t0, t1, v0, v1, y0, y1); if (ax === 'x') box(b, lk, u0, u1, v0, v1, t0, t1); else box(b, lk, t0, t1, v0, v1, u0, u1); };
    var cs = function (u0, u1) { if (bd === false || u1 - u0 < 0.05) return; if (ax === 'x') col(u0, u1, t0, t1, bd); else col(t0, t1, u0, u1, bd); };
    var u = c0;
    open.forEach(function (o) {
      var oy0 = o.y0 == null ? y0 : Math.max(y0, o.y0), oy1 = o.y1 == null ? y1 : Math.min(y1, o.y1);
      seg(u, o.a, y0, y1); cs(u, o.a);
      if (oy0 > y0) { seg(o.a, o.b, y0, oy0); if (oy0 - y0 > 0.6) cs(o.a, o.b); }
      if (oy1 < y1) seg(o.a, o.b, oy1, y1);
      u = o.b;
    });
    seg(u, c1, y0, y1); cs(u, c1);
  }
  /* an enclosed block: stone outside, a painted lining inside; open = {s, n, w, e} (s = the +z side) */
  function shell(ex, inb, x0, x1, z0, z1, y0, y1, lkOut, lkIn, open, bd, t, yIn) {
    t = t || 0.6; open = open || {}; var l = 0.05, yi = yIn || y1;
    wall(ex, lkOut, 'x', x0, x1, z1 - t, z1, y0, y1, open.s, bd);
    wall(ex, lkOut, 'x', x0, x1, z0, z0 + t, y0, y1, open.n, bd);
    wall(ex, lkOut, 'z', z0 + t, z1 - t, x0, x0 + t, y0, y1, open.w, bd);
    wall(ex, lkOut, 'z', z0 + t, z1 - t, x1 - t, x1, y0, y1, open.e, bd);
    if (!inb) return;
    wall(inb, lkIn, 'x', x0 + t, x1 - t, z1 - t - l, z1 - t, y0, yi, open.s, false);
    wall(inb, lkIn, 'x', x0 + t, x1 - t, z0 + t, z0 + t + l, y0, yi, open.n, false);
    wall(inb, lkIn, 'z', z0 + t + l, z1 - t - l, x0 + t, x0 + t + l, y0, yi, open.w, false);
    wall(inb, lkIn, 'z', z0 + t + l, z1 - t - l, x1 - t - l, x1 - t, y0, yi, open.e, false);
  }
  /* a jali screen in an opening (along 'x' at z = at, or along 'z' at x = at) */
  function jali(b, lk, ax, c0, c1, y0, y1, at, t) {
    t = t || 0.12; var n = Math.max(3, Math.round((c1 - c0) / 0.26)), m = Math.max(3, Math.round((y1 - y0) / 0.26));
    for (var i = 0; i <= n; i++) { var u = c0 + (c1 - c0) * i / n; if (ax === 'x') box(b, lk, u - 0.035, u + 0.035, y0, y1, at - t / 2, at + t / 2); else box(b, lk, at - t / 2, at + t / 2, y0, y1, u - 0.035, u + 0.035); }
    for (var j = 0; j <= m; j++) { var v = y0 + (y1 - y0) * j / m; if (ax === 'x') box(b, lk, c0, c1, v - 0.035, v + 0.035, at - t / 2, at + t / 2); else box(b, lk, at - t / 2, at + t / 2, v - 0.035, v + 0.035, c0, c1); }
    for (i = 1; i < n; i += 2) for (j = 1; j < m; j += 2) { var uu = c0 + (c1 - c0) * i / n, vv = y0 + (y1 - y0) * j / m; if (ax === 'x') b.add(new THREE.OctahedronGeometry(0.08, 0), lk, uu, vv, at, 0, 0, PI / 4); else b.add(new THREE.OctahedronGeometry(0.08, 0), lk, at, vv, uu, 0, PI / 2, PI / 4); }
  }
  /* a carved window: jali in the opening, a moulded frame and a little sloping hood outside (side = which way is out) */
  function win(ex, ax, a, bb, y0, y1, at, side, lk) {
    lk = lk || CARV; jali(ex, JALI, ax, a, bb, y0, y1, at, 0.12);
    var o = at + side * 0.36;
    if (ax === 'x') {
      box(ex, lk, a - 0.3, a, y0 - 0.1, y1 + 0.1, o - 0.12, o + 0.12); box(ex, lk, bb, bb + 0.3, y0 - 0.1, y1 + 0.1, o - 0.12, o + 0.12);
      box(ex, lk, a - 0.45, bb + 0.45, y0 - 0.32, y0 - 0.1, o - 0.18, o + 0.18); box(ex, lk, a - 0.45, bb + 0.45, y1 + 0.1, y1 + 0.34, o - 0.14, o + 0.14);
      ex.add(LG.box(bb - a + 1.2, 0.1, 0.8), lk, (a + bb) / 2, y1 + 0.5, at + side * 0.62, side * 0.38, 0, 0);
    } else {
      box(ex, lk, o - 0.12, o + 0.12, y0 - 0.1, y1 + 0.1, a - 0.3, a); box(ex, lk, o - 0.12, o + 0.12, y0 - 0.1, y1 + 0.1, bb, bb + 0.3);
      box(ex, lk, o - 0.18, o + 0.18, y0 - 0.32, y0 - 0.1, a - 0.45, bb + 0.45); box(ex, lk, o - 0.14, o + 0.14, y1 + 0.1, y1 + 0.34, a - 0.45, bb + 0.45);
      ex.add(LG.box(0.8, 0.1, bb - a + 1.2), lk, at + side * 0.62, y1 + 0.5, (a + bb) / 2, 0, 0, -side * 0.38);
    }
  }
  /* a carved doorframe (dvarashakha): stepped jambs with gold bands, a lintel with the Ganesha block, a threshold */
  function doorway(b, ax, a, bb, at, y, h, t, lk) {
    lk = lk || CARV; t = (t || 0.6) / 2 + 0.12;
    var J = function (u0, u1, v0, v1, w0, w1, L) { if (ax === 'x') box(b, L || lk, u0, u1, v0, v1, at + w0, at + w1); else box(b, L || lk, at + w0, at + w1, v0, v1, u0, u1); };
    J(a - 0.42, a, y, y + h, -t, t); J(bb, bb + 0.42, y, y + h, -t, t);
    J(a - 0.56, a - 0.42, y, y + h + 0.1, -t + 0.06, t - 0.06); J(bb + 0.42, bb + 0.56, y, y + h + 0.1, -t + 0.06, t - 0.06);
    [0.3, h * 0.5, h - 0.25].forEach(function (v) { J(a - 0.46, a + 0.02, y + v, y + v + 0.07, -t - 0.02, t + 0.02, GOLD); J(bb - 0.02, bb + 0.46, y + v, y + v + 0.07, -t - 0.02, t + 0.02, GOLD); });
    J(a - 0.6, bb + 0.6, y + h, y + h + 0.5, -t, t); J(a - 0.72, bb + 0.72, y + h + 0.5, y + h + 0.66, -t - 0.06, t + 0.06);
    var m = (a + bb) / 2; J(m - 0.3, m + 0.3, y + h + 0.06, y + h + 0.46, -t - 0.08, t + 0.08, GOLD);
    J(a - 0.3, bb + 0.3, y, y + 0.04, -t, t, GRAN);
  }
  /* a carved pillar: square base and block, octagonal and round shaft, gold ring, kalasha capital, bracket corbels */
  function pil(b, x, y, z, h, r, lk, gold) {
    lk = lk || CARV; r = r || 0.32;
    box(b, lk, x - r * 1.5, x + r * 1.5, y, y + 0.32, z - r * 1.5, z + r * 1.5);
    box(b, lk, x - r * 1.15, x + r * 1.15, y + 0.32, y + h * 0.22, z - r * 1.15, z + r * 1.15);
    box(b, lk, x - r * 1.22, x + r * 1.22, y + h * 0.1, y + h * 0.13, z - r * 1.22, z + r * 1.22);
    var SM = lk === CARV ? { c: 0xdab48c, s: S.SMOOTH, r: 0.7 } : lk;   // the shaft is dressed smooth between the carved blocks
    b.add(LG.lathe([[r * 1.12, 0], [r * 1.16, h * 0.012], [r * 1.02, h * 0.03], [r * 1.06, h * 0.045], [r * 0.95, h * 0.06]], 20), lk, x, y + h * 0.22, z);
    b.add(LG.flute([[r * 1.02, 0], [r * 1.0, h * 0.17], [r * 0.94, h * 0.34]], 16, 0.09, 64), SM, x, y + h * 0.28, z);
    b.add(LG.cyl(r * 1.0, r * 1.0, h * 0.03, 16), gold === false ? lk : GOLD, x, y + h * 0.625, z);
    b.add(LG.flute([[r * 0.95, 0], [r * 0.9, h * 0.07], [r * 0.86, h * 0.14]], 24, 0.07, 72), SM, x, y + h * 0.62, z);
    b.add(LG.lathe([[r * 0.8, 0], [r * 1.22, h * 0.035], [r * 1.28, h * 0.06], [r * 0.98, h * 0.09], [r * 1.2, h * 0.1], [r * 1.16, h * 0.115]], 16), lk, x, y + h * 0.76, z);
    box(b, lk, x - r * 1.45, x + r * 1.45, y + h * 0.875, y + h * 0.91, z - r * 1.45, z + r * 1.45);
    box(b, lk, x - r * 3.2, x + r * 3.2, y + h * 0.91, y + h, z - r * 0.95, z + r * 0.95);
    box(b, lk, x - r * 0.95, x + r * 0.95, y + h * 0.91, y + h, z - r * 3.2, z + r * 3.2);
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) { b.add(LG.lathe([[0.01, 0], [r * 0.36, r * 0.22], [r * 0.4, r * 0.5], [r * 0.2, r * 0.75], [r * 0.01, r * 0.8]], 8), lk, x + d[0] * r * 2.8, y + h * 0.91 - r * 0.8, z + d[1] * r * 2.8); });
  }
  /* a miniature shrine (kuta) with a pyramid cap: the parapets of every roof are lined with them */
  function kuta(b, x, y, z, s, lk) {
    lk = lk || CARV;
    box(b, lk, x - 0.6 * s, x + 0.6 * s, y, y + 0.9 * s, z - 0.6 * s, z + 0.6 * s);
    box(b, SHADE, x - 0.22 * s, x + 0.22 * s, y + 0.15 * s, y + 0.7 * s, z - 0.62 * s, z + 0.62 * s);
    box(b, lk, x - 0.76 * s, x + 0.76 * s, y + 0.9 * s, y + 1.06 * s, z - 0.76 * s, z + 0.76 * s);
    b.add(new THREE.ConeGeometry(0.8 * s, 0.85 * s, 4, 1).rotateY(PI / 4), lk, x, y + 1.48 * s, z);
    A.kalasha(b, x, y + 1.86 * s, z, 0.16 * s);
  }
  /* a wagon-vaulted sala (along x) with kalasha finials */
  function sala(b, x, y, z, len, r, lk, n) {
    lk = lk || CARV;
    box(b, lk, x - len / 2, x + len / 2, y, y + r * 0.9, z - r, z + r);
    var v = new THREE.CylinderGeometry(r * 1.05, r * 1.05, len, 14, 1, false, 0, PI); v.rotateZ(PI / 2); v.rotateX(PI / 2);
    b.add(v, lk, x, y + r * 0.9, z);
    [-1, 1].forEach(function (k) { b.add(new THREE.TorusGeometry(r * 0.75, r * 0.14, 6, 14, PI), lk, x + k * len / 2, y + r * 0.9, z, 0, PI / 2, 0); });
    n = n || 3; for (var i = 0; i < n; i++) A.kalasha(b, x - len / 2 + len * (i + 0.5) / n, y + r * 1.9, z, r * 0.22);
  }
  /* a stepped pyramid roof (phamsana) crowned with a bell, an amalaka and a kalasha */
  function phamsana(b, x, y, z, w, d, tiers, lk) {
    lk = lk || CARV; var h = 0;
    for (var i = 0; i < tiers; i++) {
      var k = 1 - i / (tiers + 0.8);
      box(b, lk, x - w * k / 2, x + w * k / 2, y + h, y + h + 0.55, z - d * k / 2, z + d * k / 2);
      box(b, lk, x - w * k / 2 - 0.22, x + w * k / 2 + 0.22, y + h + 0.55, y + h + 0.74, z - d * k / 2 - 0.22, z + d * k / 2 + 0.22);
      h += 0.74;
    }
    var r = Math.min(w, d) * (1 - tiers / (tiers + 0.8)) * 0.42;
    b.add(LG.lathe([[r * 0.7, 0], [r, r * 0.3], [r * 0.8, r * 0.62], [r * 0.4, r * 0.8], [0.01, r * 0.84]], 16), lk, x, y + h, z);
    b.add(LG.amalaka(r * 0.55, r * 0.2, 20), lk, x, y + h + r * 0.95, z);
    A.kalasha(b, x, y + h + r * 1.12, z, r * 0.3);
    return h;
  }
  /* a Nagara shikhara with its amalaka and kalasha (and urushringas when asked) */
  function shikhara(b, x, y, z, H, R, lk, urus) {
    lk = lk || CARV;
    b.add(LG.tower(H, R, { rathas: 2, ridges: 11, curve: 1.7, top: 0.3 }), lk, x, y, z);
    if (urus) for (var sd = 0; sd < 4; sd++) {
      var a = sd * PI / 2, ux = Math.sin(a) * R * 0.74, uz = Math.cos(a) * R * 0.74, hh = H * 0.56;
      b.add(LG.tower(hh, R * 0.42, { rathas: 1, ridges: 7, curve: 1.6, top: 0.32 }), lk, x + ux, y, z + uz);
      b.add(LG.amalaka(R * 0.16, R * 0.065, 16), lk, x + ux, y + hh + R * 0.04, z + uz);
      A.kalasha(b, x + ux, y + hh + R * 0.09, z + uz, R * 0.07);
      var cx = Math.sin(a + PI / 4) * R * 0.95, cz = Math.cos(a + PI / 4) * R * 0.95;
      b.add(LG.tower(H * 0.32, R * 0.26, { rathas: 1, ridges: 5, curve: 1.5, top: 0.35 }), lk, x + cx, y, z + cz);
      b.add(LG.amalaka(R * 0.11, R * 0.045, 14), lk, x + cx, y + H * 0.32 + R * 0.03, z + cz);
    }
    var top = y + H;
    b.add(LG.cyl(R * 0.3, R * 0.3, 0.5, 16), lk, x, top + 0.25, z);
    b.add(LG.amalaka(R * 0.5, R * 0.19, 32), lk, x, top + 0.5 + R * 0.16, z);
    b.add(LG.cyl(R * 0.2, R * 0.3, 0.4, 16), lk, x, top + 0.7 + R * 0.32, z);
    A.kalasha(b, x, top + 0.9 + R * 0.32, z, R * 0.18);
    return top + 0.9 + R * 0.32 + R * 0.4;
  }
  /* sloping stone eaves (chhajja) round a rectangle, on a rolled cornice */
  function eave(b, x0, x1, z0, z1, y, out, lk, sides) {
    lk = lk || CARV; var t = 0.36; sides = sides || 'nsew';
    if (sides.indexOf('s') >= 0) { box(b, lk, x0 - 0.2, x1 + 0.2, y - 0.3, y, z1 - 0.1, z1 + 0.22); b.add(LG.box(x1 - x0 + out * 2, 0.14, out), lk, (x0 + x1) / 2, y - Math.sin(t) * out / 2, z1 + Math.cos(t) * out / 2, t, 0, 0); }
    if (sides.indexOf('n') >= 0) { box(b, lk, x0 - 0.2, x1 + 0.2, y - 0.3, y, z0 - 0.22, z0 + 0.1); b.add(LG.box(x1 - x0 + out * 2, 0.14, out), lk, (x0 + x1) / 2, y - Math.sin(t) * out / 2, z0 - Math.cos(t) * out / 2, -t, 0, 0); }
    if (sides.indexOf('e') >= 0) { box(b, lk, x1 - 0.1, x1 + 0.22, y - 0.3, y, z0 - 0.2, z1 + 0.2); b.add(LG.box(out, 0.14, z1 - z0 + out * 2), lk, x1 + Math.cos(t) * out / 2, y - Math.sin(t) * out / 2, (z0 + z1) / 2, 0, 0, -t); }
    if (sides.indexOf('w') >= 0) { box(b, lk, x0 - 0.22, x0 + 0.1, y - 0.3, y, z0 - 0.2, z1 + 0.2); b.add(LG.box(out, 0.14, z1 - z0 + out * 2), lk, x0 - Math.cos(t) * out / 2, y - Math.sin(t) * out / 2, (z0 + z1) / 2, 0, 0, t); }
  }
  /* a parapet of kutas and salas along a roof edge */
  function parapet(b, ax, c0, c1, at, y, s) {
    var n = Math.max(2, Math.round((c1 - c0) / (3.2 * s)));
    box(b, CARV, ax === 'x' ? c0 : at - 0.35, ax === 'x' ? c1 : at + 0.35, y, y + 0.5, ax === 'x' ? at - 0.35 : c0, ax === 'x' ? at + 0.35 : c1);
    for (var i = 0; i <= n; i++) {
      var u = c0 + (c1 - c0) * i / n;
      if (i % 2 === 0) { if (ax === 'x') kuta(b, u, y + 0.5, at, s); else kuta(b, at, y + 0.5, u, s); }
      else if (ax === 'x') sala(b, u, y + 0.5, at, 1.6 * s, 0.42 * s, CARV, 2);
      else { var sb = xf(b, at, y + 0.5, u, PI / 2); sala(sb, 0, 0, 0, 1.6 * s, 0.42 * s, CARV, 2); }
    }
  }
  /* a carved stone railing (vedika): posts, three rails, a coping */
  function rail(b, ax, c0, c1, at, y, h, lk) {
    lk = lk || CARV; var n = Math.max(1, Math.round((c1 - c0) / 1.1));
    for (var i = 0; i <= n; i++) { var u = c0 + (c1 - c0) * i / n; if (ax === 'x') box(b, lk, u - 0.1, u + 0.1, y, y + h, at - 0.1, at + 0.1); else box(b, lk, at - 0.1, at + 0.1, y, y + h, u - 0.1, u + 0.1); }
    [0.25, 0.5, 0.72].forEach(function (f) { if (ax === 'x') box(b, lk, c0, c1, y + h * f - 0.04, y + h * f + 0.04, at - 0.05, at + 0.05); else box(b, lk, at - 0.05, at + 0.05, y + h * f - 0.04, y + h * f + 0.04, c0, c1); });
    if (ax === 'x') box(b, lk, c0 - 0.05, c1 + 0.05, y + h, y + h + 0.12, at - 0.16, at + 0.16); else box(b, lk, at - 0.16, at + 0.16, y + h, y + h + 0.12, c0 - 0.05, c1 + 0.05);
  }
  /* steps along an axis, rising from yLow to yHigh; lowAtMax: the low end is at u1 */
  function stairs(b, lk, ax, u0, u1, v0, v1, yLow, yHigh, lowAtMax, base) {
    var n = Math.max(2, Math.round((yHigh - yLow) / 0.2)), run = (u1 - u0) / n, B0 = base == null ? yLow - 0.2 : base;
    for (var i = 0; i < n; i++) {
      var t = yHigh - (yHigh - yLow) * i / n, a, c;
      if (lowAtMax) { a = u0 + i * run; c = a + run; } else { c = u1 - i * run; a = c - run; }
      if (ax === 'x') box(b, lk, a, c, B0, t, v0, v1); else box(b, lk, v0, v1, B0, t, a, c);
    }
  }
  function ramp(ax, u0, u1, v0, v1, yLow, yHigh, lowAtMax, own) {
    if (ax === 'x') flo(u0, u1, v0, v1, yHigh, [yLow, lowAtMax ? 1 : -1, true], own); else flo(v0, v1, u0, u1, yHigh, [yLow, lowAtMax ? 1 : -1], own);
  }
  function subtract(rects, h) {
    var out = [];
    rects.forEach(function (r) {
      if (h[0] >= r[1] || h[1] <= r[0] || h[2] >= r[3] || h[3] <= r[2]) { out.push(r); return; }
      if (h[2] > r[2]) out.push([r[0], r[1], r[2], h[2]]);
      if (h[3] < r[3]) out.push([r[0], r[1], h[3], r[3]]);
      var z0 = Math.max(r[2], h[2]), z1 = Math.min(r[3], h[3]);
      if (h[0] > r[0]) out.push([r[0], h[0], z0, z1]);
      if (h[1] < r[1]) out.push([h[1], r[1], z0, z1]);
    });
    return out;
  }
  function door(ax, a, bb, at, y, h, bd, o) { var d = I.door(grp, F, ax, a, bb, at, y, h, o); band(d.col, bd); return d; }
  /* a doorway hung with a gathered cotton curtain, tied back (passable) */
  function curtain(b, ax, a, bb, at, y, h, lk) {
    lk = lk || SILKR;
    [a + 0.25, bb - 0.25].forEach(function (u) { var H = h - 0.1, dr = LG.flute([[0.3, 0.02], [0.24, H * 0.2], [0.13, H * 0.42], [0.15, H * 0.46], [0.24, H * 0.7], [0.28, H]], 9, 0.34, 54); if (ax === 'x') { b.add(dr, lk, u, y, at, 0, 0, 0, 1, 1, 0.5); b.add(LG.cyl(0.15, 0.15, 0.06, 16), GOLD, u, y + H * 0.43, at, 0, 0, 0, 1, 1, 0.6); } else { b.add(dr, lk, at, y, u, 0, 0, 0, 0.5, 1, 1); b.add(LG.cyl(0.15, 0.15, 0.06, 16), GOLD, at, y + H * 0.43, u, 0, 0, 0, 0.6, 1, 1); } });
    if (ax === 'x') { box(b, lk, a, bb, y + h - 0.45, y + h, at - 0.08, at + 0.08); box(b, BRASS, a - 0.1, bb + 0.1, y + h - 0.03, y + h + 0.03, at - 0.04, at + 0.04); }
    else { box(b, lk, at - 0.08, at + 0.08, y + h - 0.45, y + h, a, bb); box(b, BRASS, at - 0.04, at + 0.04, y + h - 0.03, y + h + 0.03, a - 0.1, bb + 0.1); }
  }

  /* a flowering shrub in palace coordinates */
  function bush(b, x, y, z, r, flower, n) { var p = F.w(x, z); LG.bush(p[0], GY + y, p[1], r, { flower: flower, b: flower ? b : null, nf: n, lx: x, ly: y, lz: z, fs: 0.06 }); }
  /* the dressing of a painted wall: a carved stone dado under a gilt rail and marble cap, and a carved band below the ceiling */
  function dress(b, ax, u0, u1, t0, t1, v0, v1, y0, y1) {
    var P = function (a0, a1, o, L) { a1 = Math.min(a1, v1); a0 = Math.max(a0, v0); if (a1 - a0 < 0.02) return; if (ax === 'x') box(b, L, u0, u1, a0, a1, t0 - o, t1 + o); else box(b, L, t0 - o, t1 + o, a0, a1, u0, u1); };
    P(y0, y0 + 0.16, 0.05, MARBD); P(y0 + 0.16, y0 + 1.0, 0.025, DADO); P(y0 + 1.0, y0 + 1.05, 0.045, GOLD); P(y0 + 1.05, y0 + 1.12, 0.06, MARB);
    P(y1 - 1.5, y1 - 1.45, 0.035, GOLD); P(y1 - 1.45, y1 - 0.95, 0.025, FRIEZE); P(y1 - 0.95, y1 - 0.86, 0.07, GOLD);
    if (v0 <= y0 + 0.01 && v1 >= y1 - 0.01) panels(b, ax, u0, u1, t0, t1, y0, y1);
  }
  /* pietra dura: marble panels inlaid with flowering plants under a cusped arch, framed in gilt, set along the room walls */
  var PANELS = { P: [], N: [], U: [], n: 0 };
  function panels(b, ax, u0, u1, t0, t1, y0, y1) {
    var len = u1 - u0, lo = y0 + 1.36, hi = Math.min(y1 - 1.74, lo + 3.1), h = hi - lo; if (len < 1.5 || h < 1.5) return;
    var w = Math.min(1.5, h * 0.5), n = Math.max(1, Math.floor((len - 0.3) / (w + 0.75))), st = len / n, i;
    for (i = 0; i < n; i++) [-1, 1].forEach(function (k) {
      var c = u0 + st * (i + 0.5), f = k < 0 ? t0 : t1, v = PANELS.n++ % 4, a = c - w / 2, d = c + w / 2, z = f + k * 0.03, q = [[a, lo], [d, lo], [d, hi], [a, hi]], uv = [[v / 4, 0], [(v + 1) / 4, 0], [(v + 1) / 4, 1], [v / 4, 1]], fwd = ax === 'x' ? k > 0 : k < 0;
      (fwd ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).forEach(function (m) { if (ax === 'x') { PANELS.P.push(q[m][0], q[m][1], z); PANELS.N.push(0, 0, k); } else { PANELS.P.push(z, q[m][1], q[m][0]); PANELS.N.push(k, 0, 0); } PANELS.U.push(uv[m][0], uv[m][1]); });
      var bar = function (p0, p1, r0, r1, o, L) { var s0 = Math.min(f, f + k * o), s1 = Math.max(f, f + k * o); if (ax === 'x') box(b, L, p0, p1, r0, r1, s0, s1); else box(b, L, s0, s1, r0, r1, p0, p1); };
      [[0.0, 0.05, 0.06, GOLD], [0.05, 0.14, 0.04, REDS], [0.14, 0.17, 0.055, GOLD]].forEach(function (e) { bar(a - e[1], a - e[0], lo - e[1], hi + e[1], e[2], e[3]); bar(d + e[0], d + e[1], lo - e[1], hi + e[1], e[2], e[3]); bar(a - e[0], d + e[0], lo - e[1], lo - e[0], e[2], e[3]); bar(a - e[0], d + e[0], hi + e[0], hi + e[1], e[2], e[3]); });
    });
  }
  function inlayAtlas() {
    var W = 384, H = 1024, cv = document.createElement('canvas'); cv.width = W * 4; cv.height = H; var g = cv.getContext('2d'), rnd = LG.rng(71), TAU = PI * 2;
    var KINDS = [{ g: ['#e9e2d2', '#d8cdb8'], fl: ['#b02a2a', '#e07a4a', '#f2d49a'], t: 'lily' }, { g: ['#1e4a4a', '#143434'], fl: ['#f0e2c4', '#e8a83c', '#c8502a'], t: 'lotus' }, { g: ['#ece4d4', '#dacfba'], fl: ['#1f4f8a', '#4f94c0', '#f0d08a'], t: 'iris' }, { g: ['#6a1c22', '#4a1016'], fl: ['#f4e6c8', '#f0b84a', '#d8662a'], t: 'rose' }];
    KINDS.forEach(function (K1, v) {
      var X = v * W, dark = v % 2, GR = dark ? '#7fa06a' : '#3f6b47', GR2 = dark ? '#a9bf86' : '#6a955f', AU = '#c99a3e', LN = dark ? '#d8b45c' : '#7a5a2a', i, k; g.save(); g.beginPath(); g.rect(X, 0, W, H); g.clip();
      var bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, K1.g[0]); bg.addColorStop(1, K1.g[1]); g.fillStyle = bg; g.fillRect(X, 0, W, H);
      // marble veins
      for (i = 0; i < 16; i++) { g.strokeStyle = dark ? 'rgba(255,255,255,0.05)' : 'rgba(110,96,84,0.13)'; g.lineWidth = 0.6 + rnd() * 2; g.beginPath(); var x = X + rnd() * W, y = rnd() * H; g.moveTo(x, y); for (k = 0; k < 9; k++) { x += (rnd() - 0.35) * 60; y += (rnd() - 0.3) * 70; g.lineTo(x, y); } g.stroke(); }
      function gemfill(x, y, r, c, c2) { var q = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r); q.addColorStop(0, c2); q.addColorStop(1, c); return q; }
      function leaf(x, y, l, t, c, w) { g.save(); g.translate(x, y); g.rotate(t); var q = g.createLinearGradient(0, 0, l, 0); q.addColorStop(0, GR); q.addColorStop(1, c || GR2); g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.3, -l * (w || 0.26), l * 0.75, -l * (w || 0.26) * 0.7, l, 0); g.bezierCurveTo(l * 0.7, l * (w || 0.26) * 0.9, l * 0.3, l * (w || 0.26), 0, 0); g.fill(); g.strokeStyle = 'rgba(20,30,18,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.92, 0); g.stroke(); g.restore(); }
      function flower(x, y, r, t) {
        var F = K1.fl, n, q; g.save(); g.translate(x, y); g.rotate(t);
        function pet(a, l, w, c, c2) { g.save(); g.rotate(a); g.fillStyle = gemfill(0, -l * 0.6, l * 0.75, c, c2); g.strokeStyle = 'rgba(60,20,10,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-w, -l * 0.3, -w * 0.8, -l * 0.85, 0, -l); g.bezierCurveTo(w * 0.8, -l * 0.85, w, -l * 0.3, 0, 0); g.fill(); g.stroke(); g.restore(); }
        if (K1.t === 'lotus') { for (n = -4; n <= 4; n++) pet(n * 0.3, r * (1.15 - Math.abs(n) * 0.05), r * 0.3, n % 2 ? F[0] : '#e8c8a8', '#fff6e4'); for (n = -2; n <= 2; n++) pet(n * 0.26, r * 0.8, r * 0.26, F[0], '#fffaf0'); }
        else if (K1.t === 'lily') { for (n = 0; n < 6; n++) pet(n / 6 * TAU, r, r * 0.27, F[0], F[1]); for (n = 0; n < 6; n++) { g.strokeStyle = F[2]; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(n / 6 * TAU + 0.5) * r * 0.45, Math.sin(n / 6 * TAU + 0.5) * r * 0.45); g.stroke(); } }
        else if (K1.t === 'iris') { for (n = 0; n < 5; n++) pet(n / 5 * TAU, r, r * 0.36, F[0], F[1]); for (n = 0; n < 5; n++) pet((n + 0.5) / 5 * TAU, r * 0.62, r * 0.2, F[1], '#cfe4f0'); }
        else { for (q = 0; q < 3; q++) for (n = 0; n < 7; n++) pet((n + q * 0.5) / 7 * TAU, r * (1 - q * 0.27), r * (0.34 - q * 0.05), q ? F[1] : F[0], q === 2 ? F[2] : '#fff2dc'); }
        if (K1.t !== 'lotus') { g.fillStyle = gemfill(0, 0, r * 0.2, AU, '#ffe9a8'); g.beginPath(); g.arc(0, 0, r * 0.18, 0, TAU); g.fill(); } g.restore();
      }
      function bud(x, y, r, t) { g.save(); g.translate(x, y); g.rotate(t); g.fillStyle = gemfill(0, -r * 0.4, r * 0.8, K1.fl[0], K1.fl[1]); g.beginPath(); g.moveTo(-r * 0.3, 0); g.quadraticCurveTo(-r * 0.4, -r * 0.7, 0, -r * 1.1); g.quadraticCurveTo(r * 0.4, -r * 0.7, r * 0.3, 0); g.fill(); g.restore(); leaf(x, y, r * 0.7, t - PI / 2 - 0.5); leaf(x, y, r * 0.7, t - PI / 2 + 0.5); }
      function stem(P, w) { g.strokeStyle = GR; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(P[0][0], P[0][1]); g.bezierCurveTo(P[1][0], P[1][1], P[2][0], P[2][1], P[3][0], P[3][1]); g.stroke(); for (var q = 1; q < 7; q++) { var t = q / 7.2, m = 1 - t, bx = m * m * m * P[0][0] + 3 * m * m * t * P[1][0] + 3 * m * t * t * P[2][0] + t * t * t * P[3][0], by = m * m * m * P[0][1] + 3 * m * m * t * P[1][1] + 3 * m * t * t * P[2][1] + t * t * t * P[3][1], dx = P[3][0] - P[0][0], dy = P[3][1] - P[0][1], d = Math.atan2(dy, dx); leaf(bx, by, 40 - q * 2.4, d + (q % 2 ? 0.95 : -0.95)); } }
      var cx = X + W / 2, by = H - 178;
      // the plant, its stems leaning out from a footed vase
      [[0, 262, 0, 46], [-86, 370, -0.35, 38], [86, 370, 0.35, 38], [-64, 520, -0.5, 34], [64, 520, 0.5, 34], [-104, 610, -0.9, 28], [104, 610, 0.9, 28]].forEach(function (q, n) { stem([[cx, by - 60], [cx + q[0] * 0.1, by - 160], [cx + q[0] * (n ? 0.5 : 0.2) + (n ? 0 : 16), q[1] + 130], [cx + q[0], q[1] + 10]], n ? 4 : 5.5); });
      [[0, 262, 0, 46], [-86, 370, -0.35, 38], [86, 370, 0.35, 38], [-64, 520, -0.5, 34], [64, 520, 0.5, 34]].forEach(function (q) { flower(cx + q[0], q[1], q[3], q[2]); }); bud(cx - 104, 610, 30, -0.9); bud(cx + 104, 610, 30, 0.9); bud(cx - 44, 306, 22, -0.5); bud(cx + 44, 306, 22, 0.5);
      g.fillStyle = gemfill(cx, by, 80, AU, '#f2d58c'); g.strokeStyle = '#6a4414'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 34, by - 66); g.bezierCurveTo(cx - 14, by - 48, cx - 60, by - 30, cx - 52, by + 12); g.bezierCurveTo(cx - 46, by + 44, cx - 16, by + 50, cx - 14, by + 62); g.lineTo(cx - 38, by + 78); g.lineTo(cx + 38, by + 78); g.lineTo(cx + 14, by + 62); g.bezierCurveTo(cx + 16, by + 50, cx + 46, by + 44, cx + 52, by + 12); g.bezierCurveTo(cx + 60, by - 30, cx + 14, by - 48, cx + 34, by - 66); g.closePath(); g.fill(); g.stroke();
      for (i = -2; i <= 2; i++) { g.fillStyle = i % 2 ? '#a02a2a' : '#1f5a58'; g.beginPath(); g.ellipse(cx + i * 19, by - 2, 7, 12, 0, 0, TAU); g.fill(); }
      // hills of leaves at the foot
      for (i = -4; i <= 4; i++) if (Math.abs(i) > 1) leaf(cx + i * 26, by + 78, 46, -PI / 2 + i * 0.13);
      // the cusped arch, with a flower scroll in the spandrels
      g.fillStyle = dark ? '#d9ccb0' : '#8a2a26'; g.beginPath(); g.rect(X, 0, W, 232); var N = 7; g.moveTo(X + 24, 232); for (i = 0; i <= 168; i++) { var t = i / 168, aa = PI - t * PI, r = 1 - 0.07 * (1 - Math.abs(Math.sin(t * PI * N))), px = cx + Math.cos(aa) * (W / 2 - 24) * r, py = 232 - Math.pow(Math.sin(aa), 0.86) * 168 * r - 24 * Math.exp(-Math.pow((t - 0.5) / 0.05, 2)); g.lineTo(px, py); } g.lineTo(X + W - 24, 232); g.closePath(); g.fill('evenodd');
      g.strokeStyle = AU; g.lineWidth = 6; g.beginPath(); for (i = 0; i <= 168; i++) { t = i / 168; aa = PI - t * PI; r = 1 - 0.07 * (1 - Math.abs(Math.sin(t * PI * N))); px = cx + Math.cos(aa) * (W / 2 - 24) * r; py = 232 - Math.pow(Math.sin(aa), 0.86) * 168 * r - 24 * Math.exp(-Math.pow((t - 0.5) / 0.05, 2)); if (i) g.lineTo(px, py); else g.moveTo(px, py); } g.stroke();
      [-1, 1].forEach(function (s) { var sx = cx + s * 136, sy = 74; for (i = 0; i < 6; i++) leaf(sx, sy, 34, i / 6 * TAU + 0.3); K1.fl.reverse(); flower(sx, sy, 25, 0.2); K1.fl.reverse(); leaf(sx - s * 30, sy - 24, 40, s > 0 ? PI + 0.25 : -0.25); leaf(sx + s * 14, sy + 36, 44, PI / 2 + s * 0.2); });
      // the inlaid border
      g.fillStyle = dark ? '#2a1a14' : '#1f4644'; [[0, 0, W, 26], [0, H - 26, W, 26], [0, 0, 26, H], [W - 26, 0, 26, H]].forEach(function (q) { g.fillRect(X + q[0], q[1], q[2], q[3]); });
      g.strokeStyle = AU; g.lineWidth = 3; g.strokeRect(X + 26, 26, W - 52, H - 52); g.strokeRect(X + 5, 5, W - 10, H - 10);
      function bd(x, y, i) { g.fillStyle = i % 2 ? '#e8dcc0' : '#c8502a'; for (var n = 0; n < 4; n++) { var q = n * PI / 2 + PI / 4; g.beginPath(); g.ellipse(x + Math.cos(q) * 4.5, y + Math.sin(q) * 4.5, 5, 2.6, q, 0, TAU); g.fill(); } }
      for (i = 0; i < 17; i++) { bd(X + 15.5 + i * (W - 31) / 16, 15.5, i); bd(X + 15.5 + i * (W - 31) / 16, H - 15.5, i); } for (i = 0; i < 45; i++) { bd(X + 15.5, 15.5 + i * (H - 31) / 44, i); bd(X + W - 15.5, 15.5 + i * (H - 31) / 44, i); }
      g.restore();
    });
    var t = new THREE.CanvasTexture(cv); t.anisotropy = 8; return t;
  }
  var DGATES = [{ a: -2.6, b: 2.6, y0: Y0, y1: Y0 + 5.4 }];
  var DADO = { c: 0xc99a70, s: S.CARVED, r: 0.7 }, FRIEZE = { c: 0xb8674a, s: S.CARVED, r: 0.75 };

  /* ---------------------------------------------------------------- furniture */
  /* hand-knotted carpets: a medallion, a field of vines and flowers, corner pieces and a flowered border between guard
     stripes. One quarter is painted and mirrored, so each knot is about half a centimetre across on the floor. */
  var RUGS = {}, RW = 1024, RH = 768, RB = 150;
  function carpet(P) {
    var cv = document.createElement('canvas'); cv.width = RW; cv.height = RH; var g = cv.getContext('2d'), rnd = LG.rng(P.seed), TAU = PI * 2, i, j, k, a;
    function dot(x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
    function petals(x, y, r, n, w, c, ph) { g.fillStyle = c; for (var q = 0; q < n; q++) { var t = (ph || 0) + q / n * TAU; g.beginPath(); g.ellipse(x + Math.cos(t) * r * 0.55, y + Math.sin(t) * r * 0.55, r * 0.5, r * w, t, 0, TAU); g.fill(); } }
    function rosette(x, y, r, c0, c1, c2) { dot(x, y, r * 1.06, P.line); petals(x, y, r, 8, 0.26, c0); petals(x, y, r * 0.68, 8, 0.24, c1, PI / 8); dot(x, y, r * 0.3, P.line); dot(x, y, r * 0.22, c2); }
    function palmette(x, y, r, t, c0, c1, c2) {
      g.save(); g.translate(x, y); g.rotate(t);
      [[1.12, P.line], [1, c0], [0.7, c1], [0.4, c2]].forEach(function (q) { g.fillStyle = q[1]; for (var n = -3; n <= 3; n++) { g.save(); g.translate(0, r * 0.45); g.rotate(n * 0.36); g.beginPath(); g.ellipse(0, -r * 0.62 * q[0], r * 0.2 * q[0], r * 0.62 * q[0], 0, 0, TAU); g.fill(); g.restore(); } });
      g.fillStyle = P.line; g.beginPath(); g.ellipse(0, r * 0.5, r * 0.2, r * 0.12, 0, 0, TAU); g.fill(); g.restore();
    }
    function leaf(x, y, l, t, c) { g.save(); g.translate(x, y); g.rotate(t); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, -l * 0.34, l, 0); g.quadraticCurveTo(l * 0.5, l * 0.34, 0, 0); g.fill(); g.restore(); }
    function vine(f, n, c, w) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); for (var q = 0; q <= n; q++) { var p = f(q / n); if (q) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); } g.stroke(); }
    function lobed(R, sx, sy, n, d, c, cx, cy) { g.fillStyle = c; g.beginPath(); for (var q = 0; q <= 240; q++) { var t = q / 240 * TAU, r = R * (1 - d + d * Math.abs(Math.cos(t * n / 2))); g.lineTo((cx || 0) + Math.cos(t) * r * sx, (cy || 0) + Math.sin(t) * r * sy); } g.fill(); }
    g.fillStyle = P.field; g.fillRect(0, 0, RW, RH);
    // the field: a net of crossing vines with flowers where they meet
    var st = 126; for (j = -1; j < 8; j++) [0, 1].forEach(function (h) { vine(function (t) { var x = t * RW; return [x, j * st + Math.sin(x / st * PI + h * PI) * st * 0.42]; }, 160, P.vine, 4); });
    for (j = -1; j < 8; j++) for (i = 0; i < 10; i++) {
      var x = i * st, y = j * st, o = (i + j) % 2;
      for (k = 0; k < 4; k++) { a = PI / 4 + k * PI / 2; leaf(x + st / 2 + Math.cos(a) * 14, y + Math.sin(a) * 10 + (i % 2 ? -1 : 1) * st * 0.42, 27, a, k % 2 ? P.leaf : P.gold); }
      if (o) rosette(x, y, 27, P.cream, P.accent, P.gold); else palmette(x, y, 30, i % 4 < 2 ? 0 : PI, P.accent, P.gold, P.ground);
      dot(x + st / 2, y + st / 2, 6, P.gold); petals(x + st / 2, y + st / 2, 15, 5, 0.3, P.cream, 0.3);
    }
    // the medallion, its pendant and the corner pieces
    function medallion(cx, cy, R, sx, sy, n) {
      lobed(R * 1.05, sx, sy, n, 0.09, P.line, cx, cy); lobed(R * 1.03, sx, sy, n, 0.09, P.gold, cx, cy); lobed(R * 0.985, sx, sy, n, 0.09, P.line, cx, cy); lobed(R * 0.97, sx, sy, n, 0.09, P.ground, cx, cy);
      for (var q = 0; q < n * 2; q++) { var t = (q + 0.5) / (n * 2) * TAU, r = R * 0.8; vine(function (e) { var tt = t + Math.sin(e * TAU) * 0.09, rr = R * (0.52 + e * 0.38); return [cx + Math.cos(tt) * rr * sx, cy + Math.sin(tt) * rr * sy]; }, 20, P.gold, 3); if (q % 2) rosette(cx + Math.cos(t) * r * sx, cy + Math.sin(t) * r * sy, R * 0.075, P.cream, P.accent, P.gold); else palmette(cx + Math.cos(t) * r * sx, cy + Math.sin(t) * r * sy, R * 0.09, t + PI / 2, P.accent, P.cream, P.field); leaf(cx + Math.cos(t + 0.1) * R * 0.66 * sx, cy + Math.sin(t + 0.1) * R * 0.66 * sy, R * 0.09, t + 0.8, P.leaf); }
      lobed(R * 0.56, sx, sy, n, 0.14, P.line, cx, cy); lobed(R * 0.54, sx, sy, n, 0.14, P.cream, cx, cy); lobed(R * 0.5, sx, sy, n, 0.14, P.accent, cx, cy);
      for (q = 0; q < n; q++) { t = (q + 0.5) / n * TAU; palmette(cx + Math.cos(t) * R * 0.33 * sx, cy + Math.sin(t) * R * 0.33 * sy, R * 0.09, t + PI / 2, P.gold, P.ground, P.cream); }
      lobed(R * 0.2, sx, sy, n, 0.16, P.line, cx, cy); lobed(R * 0.185, sx, sy, n, 0.16, P.gold, cx, cy); rosette(cx, cy, R * 0.13, P.cream, P.ground, P.accent);
    }
    var IX = RW - RB, IY = RH - RB; g.save(); g.beginPath(); g.rect(0, 0, IX, IY); g.clip();
    lobed(66, 1.5, 0.8, 8, 0.2, P.line, 432, 0); lobed(61, 1.5, 0.8, 8, 0.2, P.gold, 432, 0); lobed(54, 1.5, 0.8, 8, 0.2, P.ground, 432, 0); rosette(432, 0, 27, P.cream, P.accent, P.gold);
    medallion(0, 0, 330, 1.12, 0.96, 16); medallion(IX, IY, 250, 1.12, 0.96, 16); g.restore();
    // the border: guard stripes either side of a band of flowers on a running vine
    function frame(d0, d1, c) { g.fillStyle = c; g.fillRect(RW - d1, 0, d1 - d0, RH - d0); g.fillRect(0, RH - d1, RW - d0, d1 - d0); }
    frame(0, RB, P.line); frame(0, 9, P.edge); frame(12, 32, P.gold); frame(36, RB - 36, P.ground); frame(RB - 32, RB - 12, P.gold); frame(RB - 9, RB - 3, P.cream);
    [22, RB - 22].forEach(function (d) { for (i = 0; i < RW - d; i += 22) { g.save(); g.translate(i, RH - d); g.rotate(PI / 4); g.fillStyle = i % 44 ? P.accent : P.ground; g.fillRect(-5, -5, 10, 10); g.restore(); } for (i = 0; i < RH - d; i += 22) { g.save(); g.translate(RW - d, i); g.rotate(PI / 4); g.fillStyle = i % 44 ? P.accent : P.ground; g.fillRect(-5, -5, 10, 10); g.restore(); } });
    var mid = RB / 2, sp = 82;
    vine(function (t) { var x = t * (RW - RB); return [x, RH - mid + Math.sin(x / sp * PI) * 20]; }, 200, P.vine, 4); vine(function (t) { var y = t * (RH - RB); return [RW - mid + Math.sin(y / sp * PI) * 20, y]; }, 160, P.vine, 4);
    for (i = 0; i * sp < RW - RB * 0.8; i++) { x = i * sp; if (i % 2) palmette(x, RH - mid, 27, 0, P.accent, P.cream, P.gold); else rosette(x, RH - mid, 27, P.cream, P.accent, P.gold); [-1, 1].forEach(function (q) { leaf(x + sp / 2, RH - mid + q * 9, 24, q * 0.7 + (i % 2 ? PI : 0), P.leaf); }); }
    for (i = 0; i * sp < RH - RB * 0.8; i++) { y = i * sp; if (i % 2) palmette(RW - mid, y, 27, -PI / 2, P.accent, P.cream, P.gold); else rosette(RW - mid, y, 27, P.cream, P.accent, P.gold); [-1, 1].forEach(function (q) { leaf(RW - mid + q * 9, y + sp / 2, 24, PI / 2 + q * 0.7 + (i % 2 ? PI : 0), P.leaf); }); }
    g.fillStyle = P.ground; g.fillRect(RW - RB + 36, RH - RB + 36, RB - 72, RB - 72); rosette(RW - mid, RH - mid, 38, P.gold, P.accent, P.cream);
    // wool: uneven dye across the rows, and the grain of the knots
    var im = g.getImageData(0, 0, RW, RH), D = im.data, row = 1; for (y = 0; y < RH; y++) { if (y % 6 === 0) row = row * 0.8 + (0.94 + rnd() * 0.12) * 0.2; for (x = 0; x < RW; x++) { k = (y * RW + x) * 4; a = row * (0.86 + rnd() * 0.2) * (y % 3 === 2 ? 0.9 : 1); D[k] *= a; D[k + 1] *= a; D[k + 2] *= a; } }
    g.putImageData(im, 0, 0);
    var t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 8; return t;
  }
  var DYE = {
    red: { seed: 11, field: '#7c1a1c', ground: '#1b2748', accent: '#c2532f', cream: '#e6d6b2', gold: '#c0893a', leaf: '#4d6a4c', vine: '#c9a25e', line: '#1a100e', edge: '#3a1210' },
    blue: { seed: 23, field: '#1d2f55', ground: '#7a1c22', accent: '#c98a3c', cream: '#e8dcc0', gold: '#c79a48', leaf: '#5f8478', vine: '#b89a62', line: '#0e1018', edge: '#141c34' },
    green: { seed: 37, field: '#1f4a3a', ground: '#6a1a1e', accent: '#c46a34', cream: '#e6dab8', gold: '#c4964a', leaf: '#86a06a', vine: '#bfa368', line: '#0e1410', edge: '#12281f' },
    plum: { seed: 53, field: '#5a1f46', ground: '#17353c', accent: '#c8763e', cream: '#ecdcc4', gold: '#c99c50', leaf: '#6f8a6a', vine: '#c8a56c', line: '#160c14', edge: '#2c1022' }
  };
  function rug(b, x0, x1, z0, z1, y, c1) {
    var kind = { 0x1c2e6a: 'blue', 0x0e5a3a: 'green', 0x6a1a5a: 'plum' }[c1] || 'red', R = RUGS[kind] || (RUGS[kind] = { P: [], U: [] }), wx = x1 - x0, wz = z1 - z0, lx = wx >= wz, hx = wx / 2, hz = wz / 2, bw = Math.min(hx, hz) * 0.2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, i;
    box(b, { c: 0x4a2a1c, s: S.PLASTER, r: 0.98 }, x0, x1, y, y + 0.022, z0, z1);
    function cuts(h, full) { return [[-h, -1], [-h + bw, -1 + RB / full], [0, 0], [h - bw, 1 - RB / full], [h, 1]]; }
    var X = cuts(hx, lx ? RW : RH), Z = cuts(hz, lx ? RH : RW), yy = y + 0.026;
    for (i = 0; i < 4; i++) for (var j = 0; j < 4; j++) [[i, j], [i, j + 1], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i + 1, j]].forEach(function (q) { var a = X[q[0]], c = Z[q[1]]; R.P.push(cx + a[0], yy, cz + c[0]); if (lx) R.U.push(a[1], c[1]); else R.U.push(c[1], a[1]); });
    // knotted fringes at the two short ends
    var n = Math.floor((lx ? wz : wx) / 0.045); for (i = 0; i < n; i++) { var u = (i + 0.5) / n, l = 0.13 + (i * 7 % 5) * 0.008; [-1, 1].forEach(function (k) { if (lx) fbox(b, FRINGE, k < 0 ? x0 - l : x1, k < 0 ? x0 : x1 + l, y + 0.002, y + 0.009, z0 + u * wz - 0.011, z0 + u * wz + 0.011); else fbox(b, FRINGE, x0 + u * wx - 0.011, x0 + u * wx + 0.011, y + 0.002, y + 0.009, k < 0 ? z0 - l : z1, k < 0 ? z0 : z1 + l); }); }
  }
  var FRINGE = { c: 0xd9c9a4, s: S.SILK, r: 0.95 };
  /* painted surfaces: same material as the rooms, with a picture for its colour */
  function painted(grp, name, P, N, U, tex, rough) {
    var n = P.length / 3, g = new THREE.BufferGeometry(), fill = function (v, s) { var A = new Float32Array(n * s); for (var i = 0; i < A.length; i++) A[i] = v[i % s]; return new THREE.BufferAttribute(A, s); };
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', N ? new THREE.Float32BufferAttribute(N, 3) : fill([0, 1, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', fill([1, 1, 1], 3)); g.setAttribute('mr', fill([0, rough], 2)); g.setAttribute('surf', fill([0], 1)); g.setAttribute('emis', fill([0], 1)); g.setAttribute('sway', fill([0], 1));
    var m = LG.surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.25, map: tex }), { attr: true, photo: !LG.noPhoto, room: true, wear: 0, scale: 1, bump: 0.05, fade: 140 });
    var mesh = new THREE.Mesh(g, m); mesh.name = 'palace.' + name; mesh.receiveShadow = true; grp.add(mesh); return mesh;
  }
  function layRugs(grp) {
    Object.keys(RUGS).forEach(function (k) { painted(grp, 'rug.' + k, RUGS[k].P, null, RUGS[k].U, carpet(DYE[k]), 0.96); });
    if (PANELS.P.length) painted(grp, 'panels', PANELS.P, PANELS.N, PANELS.U, inlayAtlas(), 0.3);
    RUGS = {}; PANELS = { P: [], N: [], U: [], n: 0 };
  }
  /* a carved four-poster bed with a silk canopy, valance, drapes, bolsters and pillows (head at -z) */
  function bed(b, x, y, z, ry, o) {
    o = o || {}; var q = xf(b, x, y, z, ry), w = o.w || 2.8, l = o.l || 3.4, hw = w / 2, hl = l / 2, wd = o.wood || ROSEW, s1 = o.silk || SILKR, s2 = o.silk2 || SILKY, H = o.h || 3.4;
    box(q, wd, -hw, hw, 0.34, 0.64, -hl, hl);
    box(q, GOLD, -hw - 0.02, hw + 0.02, 0.5, 0.55, -hl - 0.02, hl + 0.02);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) { q.add(new THREE.SphereGeometry(0.17, 10, 8), GOLD, c[0] * (hw - 0.14), 0.16, c[1] * (hl - 0.14)); });
    box(q, COTTON, -hw + 0.08, hw - 0.08, 0.64, 0.92, -hl + 0.08, hl - 0.08);
    box(q, s1, -hw + 0.03, hw - 0.03, 0.9, 0.96, -hl + 1.0, hl - 0.02);
    box(q, s2, -hw + 0.03, hw - 0.03, 0.96, 0.965, -hl + 1.2, -hl + 1.35); box(q, s2, -hw + 0.03, hw - 0.03, 0.96, 0.965, hl - 0.35, hl - 0.2);
    box(q, s1, -hw + 0.01, -hw + 0.03, 0.62, 0.96, -hl + 1.0, hl); box(q, s1, hw - 0.03, hw - 0.01, 0.62, 0.96, -hl + 1.0, hl); box(q, s1, -hw, hw, 0.62, 0.96, hl - 0.03, hl - 0.01);
    q.add(LG.cyl(0.2, 0.2, w - 0.3, 14), s2, 0, 1.08, -hl + 0.35, 0, 0, PI / 2);
    [-0.6, 0.6].forEach(function (k) { q.add(new THREE.SphereGeometry(0.42, 16, 10), COTTON, k * hw, 1.12, -hl + 0.75, 0, 0, 0, 1, 0.34, 0.62); q.add(new THREE.SphereGeometry(0.3, 12, 8), s1, k * hw * 0.8, 1.2, -hl + 0.95, 0, 0, 0, 1, 0.4, 0.5); });
    // the headboard: a carved panel, a gilded torana with makara ends, a lotus medallion
    box(q, wd, -hw, hw, 0.64, 2.3, -hl - 0.08, -hl + 0.04);
    box(q, s1, -hw + 0.25, hw - 0.25, 0.95, 2.05, -hl + 0.04, -hl + 0.06);
    q.add(new THREE.TorusGeometry(hw * 0.78, 0.06, 6, 24, PI), GOLD, 0, 1.6, -hl + 0.08);
    [-1, 1].forEach(function (k) { q.add(new THREE.SphereGeometry(0.12, 10, 8), GOLD, k * hw * 0.78, 1.6, -hl + 0.1); });
    q.add(LG.cyl(0.3, 0.3, 0.04, 20), GOLD, 0, 1.75, -hl + 0.08, PI / 2, 0, 0); q.add(LG.cyl(0.18, 0.18, 0.05, 16), gem(0xb01020), 0, 1.75, -hl + 0.1, PI / 2, 0, 0);
    // four turned posts
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) { q.add(LG.lathe([[0.11, 0], [0.13, 0.3], [0.08, 0.5], [0.1, 1.2], [0.06, 1.4], [0.075, 2.3], [0.06, H - 0.6], [0.11, H - 0.5], [0.07, H - 0.35], [0.05, H]], 10), wd, c[0] * (hw - 0.06), 0.3, c[1] * (hl - 0.06)); q.add(new THREE.TorusGeometry(0.1, 0.025, 6, 12), GOLD, c[0] * (hw - 0.06), 1.5, c[1] * (hl - 0.06), PI / 2); });
    // canopy: frame, silk, a scalloped valance with tassels, gold finials, gauze drapes tied back at the posts
    var cy = H + 0.3;
    box(q, wd, -hw - 0.1, hw + 0.1, cy, cy + 0.16, -hl - 0.1, hl + 0.1);
    box(q, s1, -hw - 0.05, hw + 0.05, cy + 0.16, cy + 0.2, -hl - 0.05, hl + 0.05);
    q.add(new THREE.ConeGeometry(Math.max(hw, hl) * 0.9, 0.7, 4, 1).rotateY(PI / 4), s1, 0, cy + 0.55, 0, 0, 0, 0, hw / Math.max(hw, hl), 1, hl / Math.max(hw, hl));
    [[0, hl + 0.1, w + 0.2, 0.04], [0, -hl - 0.1, w + 0.2, 0.04], [hw + 0.1, 0, 0.04, l + 0.2], [-hw - 0.1, 0, 0.04, l + 0.2]].forEach(function (v) {
      box(q, s2, v[0] - v[2] / 2, v[0] + v[2] / 2, cy - 0.32, cy, v[1] - v[3] / 2, v[1] + v[3] / 2);
      var len = Math.max(v[2], v[3]), n = Math.round(len / 0.32);
      for (var i = 0; i < n; i++) { var u = -len / 2 + (i + 0.5) * len / n; q.add(new THREE.SphereGeometry(0.06, 6, 4), GOLD, v[2] > v[3] ? u : v[0], cy - 0.36, v[2] > v[3] ? v[1] : u); }
    });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) { A.kalasha(q, c[0] * (hw + 0.05), cy + 0.16, c[1] * (hl + 0.05), 0.12); q.add(LG.flute([[0.2, 0], [0.26, 0.4], [0.24, 1.0], [0.12, H - 1.7], [0.15, H - 1.3], [0.22, H - 0.5], [0.2, H - 0.05]], 8, 0.32, 48), o.drape || GAUZE, c[0] * (hw - 0.05), 0.6, c[1] * (hl - 0.05) + c[1] * 0.12); });
    A.kalasha(q, 0, cy + 0.85, 0, 0.18);
    // a step to climb in by, beside the bed
    box(q, wd, hw + 0.15, hw + 0.75, 0, 0.3, -0.6, 0.6); box(q, s1, hw + 0.17, hw + 0.73, 0.3, 0.34, -0.58, 0.58);
  }
  /* a bedside table with a brass lamp */
  function sideTable(b, x, y, z) { box(b, ROSEW, x - 0.32, x + 0.32, y + 0.55, y + 0.62, z - 0.32, z + 0.32); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) { b.add(LG.cyl(0.035, 0.045, 0.55, 6), ROSEW, x + c[0] * 0.26, y + 0.275, z + c[1] * 0.26); }); b.add(LG.lathe([[0.1, 0], [0.04, 0.08], [0.03, 0.28], [0.1, 0.3], [0.03, 0.34]], 10), BRASS, x, y + 0.62, z); lampIn(x, y + 0.96, z); }
  /* floor seating: a cotton-covered gaddi with silk cover and round bolsters along one side */
  function gaddi(b, x0, x1, z0, z1, y, s, side) {
    box(b, COTTON, x0, x1, y, y + 0.3, z0, z1); box(b, s, x0 + 0.02, x1 - 0.02, y + 0.3, y + 0.34, z0 + 0.02, z1 - 0.02);
    var along = side === 'n' || side === 's', len = along ? x1 - x0 : z1 - z0, n = Math.max(1, Math.floor(len / 1.4));
    for (var i = 0; i < n; i++) {
      var u = (along ? x0 : z0) + (i + 0.5) * len / n;
      if (side === 'n') b.add(LG.cyl(0.2, 0.2, 1.2, 12), [SILKR, SILKG, SAFF][i % 3], u, y + 0.52, z0 + 0.25, 0, 0, PI / 2);
      else if (side === 's') b.add(LG.cyl(0.2, 0.2, 1.2, 12), [SILKR, SILKG, SAFF][i % 3], u, y + 0.52, z1 - 0.25, 0, 0, PI / 2);
      else b.add(LG.cyl(0.2, 0.2, 1.2, 12), [SILKR, SILKG, SAFF][i % 3], side === 'w' ? x0 + 0.25 : x1 - 0.25, y + 0.52, u, PI / 2, 0, 0);
    }
  }
  /* a tall carved wardrobe (almirah) with brass fittings, facing +z unless turned */
  function almirah(b, x, y, z, ry, w) {
    var q = xf(b, x, y, z, ry); w = w || 1.8;
    box(q, TEAK, -w / 2, w / 2, 0.12, 2.5, -0.35, 0.35); box(q, ROSEW, -w / 2 - 0.08, w / 2 + 0.08, 0, 0.14, -0.4, 0.4); box(q, ROSEW, -w / 2 - 0.1, w / 2 + 0.1, 2.5, 2.66, -0.42, 0.42);
    q.add(new THREE.TorusGeometry(w * 0.3, 0.04, 6, 18, PI), GOLD, 0, 2.5, 0.36);
    [-1, 1].forEach(function (k) { box(q, ROSEW, k * w / 4 - w / 4 + 0.08 * k + (k < 0 ? 0 : 0), k * w / 4 + w / 4 - 0.08 * k, 0.3, 2.3, 0.35, 0.39); for (var i = 0; i < 3; i++) box(q, BRASS, k * w / 4 - 0.25, k * w / 4 + 0.25, 0.6 + i * 0.7, 0.64 + i * 0.7, 0.39, 0.41); q.add(new THREE.TorusGeometry(0.05, 0.012, 6, 10), BRASS, k * 0.08, 1.3, 0.42); });
  }
  /* a brass-bound chest */
  function chest(b, x, y, z, ry, lk) { LG.put(b, 'chest', { r: 0.6 }, x, y, z, ry, 0.72); }
  /* a brass oil-lamp stand (samai) with its flame */
  function samai(b, x, y, z, h) { h = h || 1.4; b.add(LG.lathe([[0.26, 0], [0.28, 0.05], [0.1, 0.15], [0.06, 0.2], [0.05, h * 0.85], [0.22, h * 0.88], [0.25, h * 0.92], [0.04, h * 0.95], [0.03, h], [0.09, h * 1.03]], 12), BRASS, x, y, z); lampIn(x, y + h * 1.03, z); }
  /* a hanging brass lamp (several tiers of wicks) on a chain */
  function chandelier(b, x, yTop, y, z, r, flames) {
    r = r || 0.6;
    // three rings of oil cups on curved arms, a turned stem, chain links, and hanging drops
    [[r, 0], [r * 0.62, 0.42], [r * 0.32, 0.78]].forEach(function (t, ti) {
      b.add(new THREE.TorusGeometry(t[0], 0.026, 8, 48), BRASS, x, y + t[1], z, PI / 2); b.add(new THREE.TorusGeometry(t[0], 0.011, 6, 48), GOLD, x, y + t[1] + 0.03, z, PI / 2);
      var n = 8 - ti * 2; for (var k = 0; k < n; k++) {
        var a = k / n * PI * 2 + ti * 0.3, ca = Math.cos(a), sa = Math.sin(a), px = x + ca * t[0], pz = z + sa * t[0];
        b.add(LG.lathe([[0.012, -0.03], [0.022, -0.012], [0.05, 0.012], [0.092, 0.045], [0.098, 0.062], [0.088, 0.056], [0.03, 0.03]], 16), BRASS, px, y + t[1], pz); b.add(LG.lathe([[0.001, -0.14], [0.018, -0.115], [0.026, -0.085], [0.012, -0.055], [0.006, -0.03]], 10), GOLD, px, y + t[1], pz);
        b.add(LG.tube([[0.04, 0.3, 0], [0.45 * t[0], 0.33, 0], [0.86 * t[0], 0.16, 0], [t[0], 0.0, 0]], function (v) { return 0.015 - v * 0.004; }, 14, 6), BRASS, x, y + t[1] - 0.02, z, 0, -a, 0);
      }
    });
    b.add(LG.lathe([[0.001, -0.62], [0.03, -0.57], [0.045, -0.51], [0.02, -0.45], [0.05, -0.41], [0.15, -0.33], [0.205, -0.21], [0.19, -0.12], [0.09, -0.06], [0.05, 0.0], [0.075, 0.06], [0.05, 0.13], [0.04, 0.28], [0.085, 0.36], [0.05, 0.44], [0.036, 0.6], [0.075, 0.7], [0.04, 0.78], [0.03, 0.95], [0.08, 1.02], [0.05, 1.1], [0.02, 1.16]], 28), BRASS, x, y, z);
    for (var fl = 0; fl < 10; fl++) { var fa = fl / 10 * PI * 2; b.add(new THREE.SphereGeometry(0.026, 8, 6), GOLD, x + Math.cos(fa) * 0.2, y - 0.2, z + Math.sin(fa) * 0.2, 0, -fa, 0, 0.5, 1.7, 1); }
    for (var ln = 0, L0 = y + 1.16; L0 < yTop - 0.05; ln++, L0 += 0.085) b.add(new THREE.TorusGeometry(0.03, 0.009, 5, 12), BRASS, x, L0 + 0.03, z, 0, ln % 2 ? PI / 2 : 0, 0, 0.8, 1.45, 1);
    b.add(LG.lathe([[0.03, -0.1], [0.05, -0.07], [0.13, -0.03], [0.17, 0]], 20), BRASS, x, yTop, z);
    var n2 = flames || 3; for (var f = 0; f < n2; f++) { var a2 = f / n2 * PI * 2; lampIn(x + Math.cos(a2) * r, y + 0.07, z + Math.sin(a2) * r); }
  }
  /* a swing (jhoola) hung from the ceiling on brass chains */
  function jhoola(b, x, y, z, yTop, ry) {
    var q = xf(b, x, y, z, ry);
    box(q, TEAK, -1.4, 1.4, 0.55, 0.68, -0.55, 0.55); box(q, SILKR, -1.3, 1.3, 0.68, 0.76, -0.48, 0.48); box(q, TEAK, -1.4, 1.4, 0.68, 1.3, -0.58, -0.5);
    q.add(new THREE.TorusGeometry(1.1, 0.04, 6, 20, PI), GOLD, 0, 1.3, -0.54);
    [[-1.3, -0.5], [1.3, -0.5], [-1.3, 0.5], [1.3, 0.5]].forEach(function (c) { box(q, BRASS, c[0] - 0.02, c[0] + 0.02, 0.68, yTop - y, c[1] - 0.02, c[1] + 0.02); });
    for (var i = 0; i < 3; i++) q.add(new THREE.SphereGeometry(0.22, 10, 8), [SILKG, SAFF, SILKB][i], -0.8 + i * 0.8, 0.88, -0.25, 0, 0, 0, 1, 0.6, 0.8);
  }
  /* low dining: a wooden seat (pidha), a low table and a brass thali with its bowls */
  function placeSetting(b, x, y, z, ry) {
    var q = xf(b, x, y, z, ry);
    box(q, SANDW, -0.4, 0.4, 0, 0.16, -0.35, 0.35); box(q, SILKR, -0.36, 0.36, 0.16, 0.19, -0.32, 0.32);
    box(q, TEAK, -0.42, 0.42, 0.32, 0.38, 0.55, 1.25); [[-0.36, 0.62], [0.36, 0.62], [-0.36, 1.18], [0.36, 1.18]].forEach(function (c) { box(q, TEAK, c[0] - 0.04, c[0] + 0.04, 0, 0.32, c[1] - 0.04, c[1] + 0.04); });
    q.add(LG.cyl(0.27, 0.25, 0.03, 20), BRASS, 0, 0.395, 0.9);
    for (var k = 0; k < 4; k++) { var a = k / 4 * PI + PI; q.add(LG.lathe([[0.01, 0], [0.06, 0.01], [0.07, 0.05]], 10), SILVER, Math.cos(a) * 0.16, 0.41, 0.9 + Math.sin(a) * 0.1 - 0.02); }
    q.add(new THREE.SphereGeometry(0.06, 8, 6), { c: 0xf2ead8, r: 0.9 }, 0.05, 0.43, 0.97, 0, 0, 0, 1, 0.5, 1);
    q.add(LG.lathe([[0.02, 0], [0.09, 0.05], [0.1, 0.12], [0.04, 0.2], [0.05, 0.24]], 10), COPPER, 0.33, 0.38, 0.65);
  }
  /* shelves of palm-leaf manuscripts between wooden covers, tied with string */
  function bookcase(b, ax, c0, c1, at, side, y, h, r) {
    var n = Math.max(1, Math.round((c1 - c0) / 1.2)), rows = Math.floor(h / 0.5);
    var B2 = function (u0, u1, v0, v1, w0, w1, L) { if (ax === 'x') box(b, L, u0, u1, v0, v1, at + side * w0, at + side * w1); else box(b, L, at + side * w0, at + side * w1, v0, v1, u0, u1); };
    var fix = function (lo, hi) { return [Math.min(lo, hi), Math.max(lo, hi)]; };
    var W = function (u0, u1, v0, v1, w0, w1, L) { var ww = fix(at + side * w0, at + side * w1); if (ax === 'x') box(b, L, u0, u1, v0, v1, ww[0], ww[1]); else box(b, L, ww[0], ww[1], v0, v1, u0, u1); };
    W(c0, c1, y, y + h, 0, 0.06, TEAK);
    for (var i = 0; i <= n; i++) { var u = c0 + (c1 - c0) * i / n; W(u - 0.04, u + 0.04, y, y + h, 0, 0.42, TEAK); }
    for (var j = 0; j <= rows; j++) W(c0, c1, y + j * 0.5, y + j * 0.5 + 0.04, 0, 0.42, TEAK);
    for (j = 0; j < rows; j++) for (i = 0; i < n; i++) {
      var u0 = c0 + (c1 - c0) * i / n + 0.08, u1 = c0 + (c1 - c0) * (i + 1) / n - 0.08, k = 0, uu = u0;
      while (uu < u1 - 0.12) {
        var wdt = 0.1 + r() * 0.12, ht = 0.08 + r() * 0.06, stack = 1 + Math.floor(r() * 3);
        for (var s2 = 0; s2 < stack; s2++) { W(uu, uu + wdt, y + j * 0.5 + 0.04 + s2 * ht, y + j * 0.5 + 0.04 + (s2 + 1) * ht - 0.01, 0.08, 0.36, s2 % 2 ? PALM : [TEAK, SILKR, ROSEW, SILKB][(k + s2) % 4]); }
        uu += wdt + 0.03; k++;
      }
    }
  }
  /* a wooden book-rest (rehal) with an open manuscript */
  function rehal(b, x, y, z, ry) { var q = xf(b, x, y, z, ry); q.add(LG.box(0.5, 0.02, 0.32), SANDW, 0, 0.18, -0.08, 0.6, 0, 0); q.add(LG.box(0.5, 0.02, 0.32), SANDW, 0, 0.18, 0.08, -0.6, 0, 0); box(q, PALM, -0.22, 0.22, 0.26, 0.28, -0.12, 0.12); }
  /* a brass armillary sphere (for the court astronomers) */
  function armillary(b, x, y, z) {
    b.add(LG.lathe([[0.35, 0], [0.3, 0.1], [0.08, 0.2], [0.06, 0.9], [0.14, 1.0]], 12), BRASS, x, y, z);
    for (var i = 0; i < 4; i++) b.add(new THREE.TorusGeometry(0.42, 0.015, 5, 32), BRASS, x, y + 1.45, z, i === 0 ? PI / 2 : 0.4, i * PI / 4, 0);
    b.add(new THREE.SphereGeometry(0.08, 10, 8), BRASS, x, y + 1.45, z); b.add(LG.cyl(0.01, 0.01, 1.0, 4), BRASS, x, y + 1.45, z, 0.4, 0, 0);
  }
  /* a polished bronze mirror on a carved stand */
  function mirror(b, x, y, z, ry) { var q = xf(b, x, y, z, ry); box(q, ROSEW, -0.5, 0.5, 0, 0.12, -0.25, 0.25); [-0.4, 0.4].forEach(function (u) { box(q, ROSEW, u - 0.05, u + 0.05, 0.12, 1.9, -0.05, 0.05); }); q.add(LG.cyl(0.42, 0.42, 0.04, 28), { c: 0xe8e4dc, m: 1, r: 0.05 }, 0, 1.35, 0, PI / 2, 0, 0, 1, 1, 1.3); q.add(new THREE.TorusGeometry(0.43, 0.04, 6, 28), GOLD, 0, 1.35, 0, 0, 0, 0, 1, 1.3, 1); }
  /* clothes draped over a stand */
  function clothStand(b, x, y, z, ry, c1, c2) { var q = xf(b, x, y, z, ry); [-0.7, 0.7].forEach(function (u) { box(q, TEAK, u - 0.04, u + 0.04, 0, 1.7, -0.04, 0.04); box(q, TEAK, u - 0.04, u + 0.04, 0, 0.05, -0.3, 0.3); }); box(q, TEAK, -0.75, 0.75, 1.66, 1.72, -0.04, 0.04); box(q, { c: c1, s: S.SILK, r: 0.75 }, -0.6, 0.6, 0.9, 1.7, -0.06, -0.02); box(q, { c: c2, s: S.SILK, r: 0.75 }, -0.55, 0.55, 1.2, 1.7, 0.02, 0.06); box(q, GOLD, -0.6, 0.6, 0.9, 0.96, -0.07, -0.01); }
  /* a rangoli of fresh flowers: rings of marigold, jasmine and rose heads set on leaves, with a brass lamp in the middle */
  function rangoli(b, x, y, z, R) {
    var head = LG.flute([[0.001, 0], [0.034, 0.004], [0.046, 0.014], [0.036, 0.026], [0.016, 0.03], [0.001, 0.029]], 7, 0.16, 21), lf = new THREE.CircleGeometry(0.06, 6).rotateX(-PI / 2).scale(1, 1, 0.42), C = [{ c: 0xf08a10, r: 0.9 }, { c: 0xffc21a, r: 0.9 }, { c: 0xf6f0e2, r: 0.9 }, { c: 0xc8143c, r: 0.9 }, { c: 0xe0508a, r: 0.9 }], G = { c: 0x3f6a2a, r: 0.85 }, n, i, a, r;
    for (r = 0.3, n = 0; r < R; r += 0.092, n++) { var k = Math.round(r * 2 * PI / 0.096), lobes = 8; for (i = 0; i < k; i++) { a = i / k * PI * 2; var w = Math.cos(a * lobes), ci = n % 5 === 4 ? 2 : n < 3 ? [0, 1, 3][n] : w > 0.25 ? (n % 2 ? 0 : 1) : w > -0.25 ? 2 : (n % 2 ? 3 : 4); if (r > R * 0.8 && w < -0.1) { if (i % 2 === 0) b.add(lf, G, x + Math.cos(a) * r, y + 0.008, z + Math.sin(a) * r, 0, -a, 0); continue; } b.add(head, C[ci], x + Math.cos(a) * r, y + 0.006, z + Math.sin(a) * r, 0, a * 3 + n, 0, 0.92 + (i * 7 % 5) * 0.03); } }
    b.add(LG.lathe([[0.16, 0], [0.17, 0.015], [0.06, 0.03], [0.05, 0.07], [0.14, 0.12], [0.17, 0.15], [0.15, 0.145], [0.03, 0.11]], 26), BRASS, x, y + 0.004, z); lampIn(x, y + 0.19, z);
  }
  /* a little wooden chowki with jewel caskets and kumkum boxes */
  function jewelTable(b, x, y, z) {
    box(b, ROSEW, x - 0.6, x + 0.6, y + 0.4, y + 0.46, z - 0.4, z + 0.4); box(b, BRASS, x - 0.61, x + 0.61, y + 0.415, y + 0.435, z - 0.41, z + 0.41);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) { b.add(LG.lathe([[0.03, 0], [0.045, 0.03], [0.03, 0.08], [0.052, 0.17], [0.036, 0.27], [0.05, 0.36], [0.05, 0.4]], 14), ROSEW, x + c[0] * 0.52, y, z + c[1] * 0.32); });
    // a domed casket: panelled sides, banded edges, a barrel lid on ball feet
    function casket(cx, cz, w, h, d, ry, lk, tr, open) {
      var q = xf(b, cx, y + 0.46, cz, ry), k; [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) { q.add(new THREE.SphereGeometry(0.016, 10, 8), tr, c[0] * (w / 2 - 0.02), 0.014, c[1] * (d / 2 - 0.02)); });
      box(q, lk, -w / 2, w / 2, 0.026, h, -d / 2, d / 2); [0.03, h - 0.004].forEach(function (v) { box(q, tr, -w / 2 - 0.006, w / 2 + 0.006, v - 0.006, v + 0.008, -d / 2 - 0.006, d / 2 + 0.006); });
      [-1, 1].forEach(function (e) { for (k = 0; k < 3; k++) q.add(LG.lathe([[0.022, 0], [0.018, 0.006], [0.007, 0.009], [0.001, 0.014]], 12), tr, -w / 3 + k * w / 3, h * 0.55, e * d / 2, e * PI / 2); [-1, 1].forEach(function (f) { box(q, tr, f * w / 2 - 0.007, f * w / 2 + 0.007, 0.026, h, e * d / 2 - 0.007, e * d / 2 + 0.007); }); });
      var lid = open ? xf(q, 0, h, -d / 2, 0) : null, R = d / 2, g = new THREE.CylinderGeometry(R, R, w, 22, 1, false, 0, PI).rotateZ(PI / 2);
      if (open) { q.add(g.clone().translate(0, 0, R), lk, 0, h, -d / 2, -1.9, 0, 0, 1, 0.7, 1); for (k = 0; k < 16; k++) q.add(new THREE.SphereGeometry(0.012 + (k % 3) * 0.004, 8, 6), [GOLD, gem(0xd0102a), gem(0x10a050), { c: 0xf4eee0, r: 0.25 }][k % 4], (k % 5 - 2) * w * 0.17, h + 0.006 + (k % 2) * 0.012, (Math.floor(k / 5) - 1) * d * 0.22); q.add(new THREE.TorusGeometry(0.035, 0.006, 6, 18), GOLD, w * 0.12, h + 0.03, 0.02, 1.2, 0.3, 0); }
      else { q.add(g, lk, 0, h + 0.004, 0, 0, 0, 0, 1, 0.62, 1); [-0.36, 0, 0.36].forEach(function (v) { q.add(new THREE.TorusGeometry(R + 0.003, 0.006, 6, 18, PI).rotateY(PI / 2), tr, v * w, h + 0.004, 0, 0, 0, 0, 1, 0.62, 1); }); q.add(LG.lathe([[0.012, 0], [0.02, 0.012], [0.008, 0.026], [0.012, 0.036], [0.001, 0.05]], 12), tr, 0, h + 0.004 + R * 0.62, 0); }
    }
    casket(x - 0.27, z - 0.06, 0.34, 0.15, 0.24, 0.16, SILVER, GOLD, false); casket(x + 0.22, z - 0.12, 0.28, 0.12, 0.2, -0.2, ROSEW, BRASS, true);
    b.add(LG.lathe([[0.03, 0], [0.05, 0.006], [0.02, 0.016], [0.066, 0.05], [0.074, 0.062], [0.066, 0.06], [0.02, 0.03]], 22), GOLD, x + 0.36, y + 0.46, z + 0.2); b.add(new THREE.SphereGeometry(0.055, 14, 8, 0, PI * 2, 0, PI / 2), { c: 0xc8102a, r: 0.95 }, x + 0.36, y + 0.505, z + 0.2, 0, 0, 0, 1, 0.55, 1);
    b.add(LG.lathe([[0.02, 0], [0.034, 0.02], [0.03, 0.05], [0.01, 0.075], [0.008, 0.1], [0.016, 0.108]], 16), SILVER, x + 0.06, y + 0.46, z + 0.22);
  }
  /* weapons on a rack: swords, spears, a bow, a round shield */
  function weaponRack(b, ax, c0, c1, at, side, y) {
    var W = function (u0, u1, v0, v1, w0, w1, L) { var a = at + side * w0, c = at + side * w1, lo = Math.min(a, c), hi = Math.max(a, c); if (ax === 'x') box(b, L, u0, u1, v0, v1, lo, hi); else box(b, L, lo, hi, v0, v1, u0, u1); };
    W(c0, c1, y + 0.4, y + 3.4, 0, 0.1, TEAK); W(c0, c1, y + 1.5, y + 1.6, 0, 0.3, TEAK); W(c0, c1, y + 3.0, y + 3.1, 0, 0.3, TEAK);
    var n = Math.floor((c1 - c0) / 0.5);
    for (var i = 0; i < n; i++) {
      var u = c0 + 0.25 + i * 0.5;
      if (i % 3 === 0) { W(u - 0.02, u + 0.02, y + 0.5, y + 3.3, 0.18, 0.22, TEAK); W(u - 0.05, u + 0.05, y + 3.3, y + 3.75, 0.17, 0.23, STEEL); }
      else if (i % 3 === 1) { W(u - 0.03, u + 0.03, y + 1.62, y + 2.7, 0.16, 0.2, STEEL); W(u - 0.12, u + 0.12, y + 1.58, y + 1.64, 0.14, 0.22, GOLD); }
      else { var sx = ax === 'x' ? u : at + side * 0.2, sz = ax === 'x' ? at + side * 0.2 : u; b.add(LG.cyl(0.38, 0.38, 0.06, 20), { c: 0x5a2a14, s: S.WOOD, r: 0.6 }, sx, y + 2.3, sz, ax === 'x' ? PI / 2 : 0, 0, ax === 'x' ? 0 : PI / 2); b.add(new THREE.SphereGeometry(0.1, 8, 6), GOLD, sx + (ax === 'x' ? 0 : side * 0.04), y + 2.3, sz + (ax === 'x' ? side * 0.04 : 0)); }
    }
  }
  /* an armour stand: a padded coat, a breastplate and a helmet */
  function armourStand(b, x, y, z, ry) { var q = xf(b, x, y, z, ry); box(q, TEAK, -0.3, 0.3, 0, 0.08, -0.3, 0.3); box(q, TEAK, -0.04, 0.04, 0, 1.5, -0.04, 0.04); q.add(LG.cyl(0.24, 0.3, 0.7, 12), { c: 0x8a1a14, s: S.SILK, r: 0.8 }, 0, 1.15, 0); q.add(new THREE.SphereGeometry(0.27, 12, 8, 0, PI * 2, 0, PI / 2), { c: 0xb8945a, s: S.PLATE, m: 0.8, r: 0.35 }, 0, 1.3, 0.02, -PI / 2, 0, 0, 1, 1, 0.5); q.add(new THREE.SphereGeometry(0.16, 12, 8, 0, PI * 2, 0, PI / 2), { c: 0xb8945a, s: S.PLATE, m: 0.8, r: 0.35 }, 0, 1.62, 0); q.add(LG.cyl(0.01, 0.03, 0.2, 6), GOLD, 0, 1.85, 0); }
  /* a kitchen hearth (chulha): clay, three fire mouths, glowing embers, pots on top */
  function hearth(b, x, y, z, ry) {
    var q = xf(b, x, y, z, ry);
    box(q, CLAY, -1.6, 1.6, 0, 0.75, -0.6, 0.6); box(q, SOOT, -1.6, 1.6, 0.75, 0.8, -0.6, 0.6);
    [-1, 0, 1].forEach(function (k) { box(q, SOOT, k - 0.3, k + 0.3, 0.1, 0.5, 0.58, 0.62); box(q, EMBER, k - 0.22, k + 0.22, 0.12, 0.3, 0.6, 0.63); q.add(LG.lathe([[0.05, 0], [0.32, 0.05], [0.4, 0.3], [0.3, 0.5], [0.33, 0.55]], 14), k === 0 ? COPPER : BRASS, k, 0.8, 0); });
    box(q, SOOT, -1.6, 1.6, 0.8, 3.6, -0.62, -0.5);
  }
  function jar(b, x, y, z, s, lk) { s = s || 1; b.add(LG.lathe([[0.15, 0], [0.4, 0.2], [0.48, 0.55], [0.38, 0.95], [0.18, 1.1], [0.22, 1.18], [0.2, 1.2]], 14), lk || TERRA, x, y, z, 0, 0, 0, s, s, s); }
  function sack(b, x, y, z, s) { b.add(new THREE.SphereGeometry(0.4, 10, 8), { c: 0xc8b088, s: S.SILK, r: 0.95 }, x, y + 0.35 * s, z, 0, 0, 0, s, 0.9 * s, s * 0.8); }
  /* a rope cot (charpai) */
  function charpai(b, x, y, z, ry) { var q = xf(b, x, y, z, ry); [[-0.45, -0.95], [0.45, -0.95], [-0.45, 0.95], [0.45, 0.95]].forEach(function (c) { q.add(LG.cyl(0.05, 0.06, 0.45, 8), TEAK, c[0], 0.22, c[1]); }); box(q, TEAK, -0.5, 0.5, 0.4, 0.48, -1.0, -0.92); box(q, TEAK, -0.5, 0.5, 0.4, 0.48, 0.92, 1.0); box(q, TEAK, -0.5, -0.42, 0.4, 0.48, -1, 1); box(q, TEAK, 0.42, 0.5, 0.4, 0.48, -1, 1); box(q, STRAW, -0.42, 0.42, 0.42, 0.45, -0.92, 0.92); box(q, { c: 0x8a6a4a, s: S.SILK, r: 0.95 }, -0.4, 0.4, 0.45, 0.5, -0.9, 0.2); }
  /* iron bars across an opening */
  function bars(b, ax, a, bb, at, y0, y1) { var n = Math.round((bb - a) / 0.22); for (var i = 0; i <= n; i++) { var u = a + (bb - a) * i / n; if (ax === 'x') b.add(LG.cyl(0.03, 0.03, y1 - y0, 6), IRON, u, (y0 + y1) / 2, at); else b.add(LG.cyl(0.03, 0.03, y1 - y0, 6), IRON, at, (y0 + y1) / 2, u); } [y0 + 0.15, (y0 + y1) / 2, y1 - 0.12].forEach(function (v) { if (ax === 'x') box(b, IRON, a, bb, v - 0.04, v + 0.04, at - 0.04, at + 0.04); else box(b, IRON, at - 0.04, at + 0.04, v - 0.04, v + 0.04, a, bb); }); }
  /* a painted mural panel with a gilded frame (scenes in the old palette) */
  function mural(b, ax, a, bb, at, side, y0, y1, seed) {
    // a painted bas-relief: tall carved panels between slim gilded posts, in a stepped frame
    var W = function (u0, u1, v0, v1, d, L) { var p = at + side * d; if (ax === 'x') box(b, L, u0, u1, v0, v1, Math.min(p, at), Math.max(p, at)); else box(b, L, Math.min(p, at), Math.max(p, at), v0, v1, u0, u1); };
    var C = [0xb87a48, 0x9c5a3c, 0x7f8a72, 0xc0924e], n = Math.max(1, Math.round((bb - a) / 1.6)), w = (bb - a) / n;
    for (var i = 0; i < n; i++) W(a + i * w + 0.05, a + (i + 1) * w - 0.05, y0 + 0.05, y1 - 0.05, 0.05, { c: C[(i + (seed || 0)) % 4], s: S.CARVED, r: 0.72 });
    for (i = 1; i < n; i++) W(a + i * w - 0.05, a + i * w + 0.05, y0, y1, 0.1, GOLD);
    [[0.2, 0.08, ROSEW], [0.1, 0.13, GOLD]].forEach(function (f) { W(a - f[0], bb + f[0], y0 - f[0], y0, f[1], f[2]); W(a - f[0], bb + f[0], y1, y1 + f[0], f[1], f[2]); W(a - f[0], a, y0, y1, f[1], f[2]); W(bb, bb + f[0], y0, y1, f[1], f[2]); });
  }
  /* a painted coffered ceiling with gilded lotus rosettes */
  function coffers(b, x0, x1, z0, z1, y, nx, nz, beam) {
    beam = beam || { c: 0x5a1810, s: S.WOOD, r: 0.6 };
    box(b, { c: 0x6a1a14, s: S.PLASTER, r: 0.8 }, x0, x1, y, y + 0.06, z0, z1);
    for (var i = 0; i <= nx; i++) { var x = x0 + i * (x1 - x0) / nx; box(b, beam, x - 0.12, x + 0.12, y - 0.3, y, z0, z1); }
    for (i = 0; i <= nz; i++) { var z = z0 + i * (z1 - z0) / nz; box(b, beam, x0, x1, y - 0.3, y, z - 0.12, z + 0.12); }
    for (i = 0; i < nx; i++) for (var j = 0; j < nz; j++) {
      var cx = x0 + (i + 0.5) * (x1 - x0) / nx, cz = z0 + (j + 0.5) * (z1 - z0) / nz, hw = (x1 - x0) / nx / 2 - 0.25, hd = (z1 - z0) / nz / 2 - 0.25;
      box(b, (i + j) % 2 ? INDI : { c: 0x8a1a14, s: S.PLASTER, r: 0.8 }, cx - hw, cx + hw, y - 0.04, y, cz - hd, cz + hd);
      var rr = Math.min(hw, hd) * 0.55;
      b.add(new THREE.TorusGeometry(rr, 0.035, 6, 20), GOLD, cx, y - 0.05, cz, PI / 2);
      for (var k = 0; k < 8; k++) { var a = k / 8 * PI * 2; b.add(new THREE.SphereGeometry(rr * 0.32, 8, 4), GOLD, cx + Math.cos(a) * rr * 0.5, y - 0.06, cz + Math.sin(a) * rr * 0.5, 0, -a, 0, 1, 0.3, 0.5); }
      b.add(new THREE.SphereGeometry(rr * 0.25, 10, 6, 0, PI * 2, 0, PI / 2), GOLD, cx, y - 0.04, cz, PI, 0, 0);
    }
  }
  /* openings in the ground-storey deck (stairs down, the bath pool): floors laid at Y0 leave them open */
  var DECKHOLES = [[-31.8, -21.6, -31.4, -28.8], [29.4, 32.4, -31.0, -20.8], [-64.8, -62.4, -14.4, -4.2], [-33.4, -24.6, -43.6, -36.4], [-7, 7, -39.4, -34.6]];
  function fbox(b, lk, x0, x1, y0, y1, z0, z1) {
    if (Math.abs(y0 - Y0) > 0.3) { box(b, lk, x0, x1, y0, y1, z0, z1); return; }
    var pcs = [[x0, x1, z0, z1]]; DECKHOLES.forEach(function (h) { pcs = subtract(pcs, h); });
    pcs.forEach(function (q) { box(b, lk, q[0], q[1], y0, y1, q[2], q[3]); });
  }
  /* a floor of square slabs in two stones with a border */
  function slabs(b, x0, x1, z0, z1, y, a, c, s) {
    s = s || 1.2; fbox(b, a, x0, x1, y, y + 0.02, z0, z1);
    var nx = Math.max(1, Math.round((x1 - x0 - 1) / s)), nz = Math.max(1, Math.round((z1 - z0 - 1) / s));
    for (var i = 0; i < nx; i++) for (var j = 0; j < nz; j++) if ((i + j) % 2) fbox(b, c, x0 + 0.5 + i * (x1 - x0 - 1) / nx, x0 + 0.5 + (i + 1) * (x1 - x0 - 1) / nx, y + 0.02, y + 0.025, z0 + 0.5 + j * (z1 - z0 - 1) / nz, z0 + 0.5 + (j + 1) * (z1 - z0 - 1) / nz);
    [[x0, x1, z0, z0 + 0.4], [x0, x1, z1 - 0.4, z1], [x0, x0 + 0.4, z0, z1], [x1 - 0.4, x1, z0, z1]].forEach(function (q) { fbox(b, c, q[0], q[1], y + 0.02, y + 0.026, q[2], q[3]); });
  }
  /* an inlaid floor: an ivory field divided by bands of red stone, a four-petal inlay at every crossing and a broad border */
  function inlay(b, x0, x1, z0, z1, y, a, line, dot, s) {
    s = s || 1.6; box(b, a, x0, x1, y, y + 0.02, z0, z1);
    var bw = 0.5, ix0 = x0 + bw, ix1 = x1 - bw, iz0 = z0 + bw, iz1 = z1 - bw;
    var nx = Math.max(1, Math.round((ix1 - ix0) / s)), nz = Math.max(1, Math.round((iz1 - iz0) / s)), dx = (ix1 - ix0) / nx, dz = (iz1 - iz0) / nz, i, j;
    for (i = 1; i < nx; i++) box(b, line, ix0 + i * dx - 0.04, ix0 + i * dx + 0.04, y + 0.02, y + 0.024, iz0, iz1);
    for (j = 1; j < nz; j++) box(b, line, ix0, ix1, y + 0.02, y + 0.024, iz0 + j * dz - 0.04, iz0 + j * dz + 0.04);
    var pet = new THREE.CircleGeometry(0.16, 4).rotateX(-PI / 2);
    for (i = 1; i < nx; i++) for (j = 1; j < nz; j++) { b.add(pet, dot, ix0 + i * dx, y + 0.026, iz0 + j * dz, 0, PI / 4, 0, 1, 1, 1); b.add(pet, line, ix0 + (i - 0.5) * dx, y + 0.025, iz0 + (j - 0.5) * dz, 0, 0, 0, 0.5, 1, 0.5); }
    [[x0, x1, z0, z0 + bw], [x0, x1, z1 - bw, z1], [x0, x0 + bw, z0 + bw, z1 - bw], [x1 - bw, x1, z0 + bw, z1 - bw]].forEach(function (q) { box(b, line, q[0], q[1], y + 0.02, y + 0.026, q[2], q[3]); });
    [[x0 + 0.2, x1 - 0.2, z0 + 0.22, z0 + 0.28], [x0 + 0.2, x1 - 0.2, z1 - 0.28, z1 - 0.22], [x0 + 0.22, x0 + 0.28, z0 + 0.2, z1 - 0.2], [x1 - 0.28, x1 - 0.22, z0 + 0.2, z1 - 0.2]].forEach(function (q) { box(b, GOLD, q[0], q[1], y + 0.026, y + 0.03, q[2], q[3]); });
  }
  /* an elephant in relief for the plinth frieze (facing out along +z of its own frame) */
  function gajaRelief(b, x, y, z, ry, s, lk) {
    lk = lk || REDS; var g = gajaRelief.g;
    if (!g) { g = gajaRelief.g = LG.model('elephant_lo', true).clone(); var h = LG.model('elephant_lo', true).userData.h; g.rotateY(PI / 2); g.scale(1.02 / h, 1.02 / h, 0.8 / h); }
    var q = xf(b, x, y, z, ry, s); q.add(g, { c: lk.c, s: S.SMOOTH, r: 0.85 }, 0, 0, 0);
  }

  /* ================================================================ THE BUILD */
  P.build = function (scene, x, z, rot) {
    GY = LG.groundY(x, z); F = new I.Frame(x, z, rot, GY);
    grp = new THREE.Group(); grp.position.set(x, GY, z); grp.rotation.y = rot; scene.add(grp);
    // the land is not drawn inside the plinth: the cellars, the vault and the dungeon lie below it
    if (LG.terrainHole) { var h0 = F.w(-65.4, -57.4), h1 = F.w(39.4, 1.4); LG.terrainHole(h0[0], h0[1], h1[0], h1[1]); }
    var EX = LG.Builder(), RF = LG.Builder();
    var Z = { darbar: LG.Builder(), west: LG.Builder(), east: LG.Builder(), upW: LG.Builder(), upE: LG.Builder(), back: LG.Builder(), serv: LG.Builder(), cellar: LG.Builder() };
    var ctx = { EX: EX, RF: RF, Z: Z, scene: scene, r: K.rng(1213), water: [] };
    LV = null; plinth(ctx); forecourt(ctx); gopuram(ctx); prakara(ctx);
    LV = BG; rajMahal(ctx); darbar(ctx); westGround(ctx); eastGround(ctx);
    LV = BU; upperWest(ctx); upperEast(ctx);
    LV = BG; backCourt(ctx); service(ctx);
    LV = BC; cellars(ctx);
    LV = BG; people(scene);
    // meshes: the stone shell (flood-lit at night), the roofs and towers, the interiors (drawn only when near)
    A.place(scene, EX, x, GY, z, rot, LG.MAT.monument);
    A.place(scene, RF, x, GY, z, rot, LG.MAT.monument);
    Object.keys(Z).forEach(function (k) { var m = Z[k].mesh(I.material(), false); m.name = 'palace.' + k; m.userData.room = true; grp.add(m); });
    layRugs(grp);
    ctx.water.forEach(function (w) { var wm = new THREE.Mesh(new THREE.PlaneGeometry(w[1] - w[0], w[3] - w[2]).rotateX(-PI / 2), LG.waterMat({ depth: w[5] || 0.8 })); var p = F.w((w[0] + w[1]) / 2, (w[2] + w[3]) / 2); wm.position.set(p[0], GY + w[4], p[1]); wm.rotation.y = rot; scene.add(wm); if (LG.Env) LG.Env.addWater(wm, true); });
    lawn(ctx, scene);
    var c = F.w(-12, -10);
    (I.lod = I.lod || []).push(function (cam) { grp.visible = Math.hypot(cam.x - c[0], cam.z - c[1]) < 420; });
    I.reserve(c[0], c[1], 82);
    return grp;
  };

  /* ---------------------------------------------------------------- the plinth (adhisthana) with the elephant frieze */
  function plinth(ctx) {
    var EX = ctx.EX, X0 = -66, X1 = 40, Z0 = -58, Z1 = 2;
    // moulded skirting on all four faces: upana, jagati, kumuda (rounded), kantha (recessed, the elephant frieze), pattika, kapota
    var bands = [[-3, 0.3, 0.45, GRAN], [0.3, 0.9, 0.3, SAND], [0.9, 1.35, 0.38, CARV], [1.35, 2.25, 0.05, REDS], [2.25, 2.7, 0.3, CARV], [2.7, 3.2, 0.42, SAND]];
    bands.forEach(function (bd) {
      var o = bd[2];
      box(EX, bd[3], X0 - o, X1 + o, bd[0], bd[1], Z1 - 1, Z1 + o);
      box(EX, bd[3], X0 - o, X1 + o, bd[0], bd[1], Z0 - o, Z0 + 1);
      box(EX, bd[3], X0 - o, X0 + 1, bd[0], bd[1], Z0, Z1);
      box(EX, bd[3], X1 - 1, X1 + o, bd[0], bd[1], Z0, Z1);
    });
    [[Z1 + 0.38], [Z0 - 0.38]].forEach(function (q) { EX.add(LG.cyl(0.24, 0.24, X1 - X0 + 0.7, 10), CARV, (X0 + X1) / 2, 1.12, q[0], 0, 0, PI / 2); });
    [[X0 - 0.38], [X1 + 0.38]].forEach(function (q) { EX.add(LG.cyl(0.24, 0.24, Z1 - Z0 + 0.7, 10), CARV, q[0], 1.12, (Z0 + Z1) / 2, PI / 2, 0, 0); });
    // the gajathara: elephants march along the front and the sides
    for (var u = X0 + 1.2; u < X1 - 1; u += 2.2) { if (Math.abs(u) < 8.6 || (u > -58.6 && u < -51.4)) continue; gajaRelief(EX, u, 1.4, Z1 + 0.08, 0, 0.95, REDS); }
    for (var w = Z0 + 1.5; w < Z1 - 1; w += 2.2) { gajaRelief(EX, X0 - 0.08, 1.4, w, -PI / 2, 0.95, REDS); gajaRelief(EX, X1 + 0.08, 1.4, w, PI / 2, 0.95, REDS); }
    // the deck: stone slabs on top, open where stairs go down
    var deck = [[X0, X1, Z0, Z1]]; DECKHOLES.forEach(function (h) { deck = subtract(deck, h); });
    deck.forEach(function (d) { box(EX, SANDL, d[0], d[1], Y0 - 0.4, Y0, d[2], d[3]); flo(d[0], d[1], d[2], d[3], Y0); });
    // paving joints on the open courts
    for (var gx = -38; gx <= 38; gx += 3.2) fbox(EX, PAVE, gx - 0.03, gx + 0.03, Y0, Y0 + 0.012, -57.4, -32);
    for (var gz = -56; gz <= -33; gz += 3.2) fbox(EX, PAVE, -40, 40, Y0, Y0 + 0.012, gz - 0.03, gz + 0.03);
    // the grand stair (flanked by stone elephants) and the service stair
    stairs(EX, SANDL, 'z', Z1, Z1 + 5.8, -8, 8, 0.3, Y0, true, 0);
    ramp('z', Z1, Z1 + 5.8, -8, 8, 0.3, Y0, true);
    [-1, 1].forEach(function (k) {
      box(EX, CARV, k * 8 - 0.45, k * 8 + 0.45, 0, Y0 + 0.9, Z1 - 0.4, Z1 + 0.5);
      EX.add(LG.box(0.8, 0.7, 6.2), CARV, k * 8.4, Y0 * 0.5 + 0.55, Z1 + 3.0, Math.atan2(Y0, 5.8), 0, 0);
      EX.add(LG.tube([[0, 0, 0], [0, -0.3, 0.6], [0, -0.9, 0.9], [0, -1.3, 0.7]], function (t) { return 0.32 - t * 0.12; }, 12, 8), CARV, k * 8.4, 1.6, Z1 + 5.9);
      col(Math.min(k * 8, k * 8.8), Math.max(k * 8, k * 8.8), Z1, Z1 + 6.2, null);
      var eb = xf(EX, k * 11.6, 0.3, Z1 + 4.4, 0); LG.elephantStatue(eb, 0, 0, 0, 1.0); circ(k * 11.6, Z1 + 4.4, 2.8, null);
    });
    stairs(EX, SAND, 'z', Z1, Z1 + 5.8, -58, -52, 0.3, Y0, true, 0);
    ramp('z', Z1, Z1 + 5.8, -58, -52, 0.3, Y0, true);
    [-58, -52].forEach(function (u) { box(EX, CARV, u - 0.3, u + 0.3, 0, Y0 + 0.9, Z1 - 0.4, Z1 + 0.4); col(u - 0.35, u + 0.35, Z1, Z1 + 5.8, null); });
    // the front edge: a carved railing (vedika) where there are no stairs
    [[X0, -58], [-52, -8], [8, X1]].forEach(function (s) { rail(EX, 'x', s[0], s[1], Z1 - 0.25, Y0, 0.85, CARV); col(s[0], s[1], Z1 - 0.45, Z1 + 0.1, null); for (var u2 = s[0] + 2; u2 < s[1] - 1; u2 += 4) lampOut(u2, Y0 + 0.97, Z1 - 0.25); });
    lampOut(-8, Y0 + 0.95, Z1); lampOut(8, Y0 + 0.95, Z1);
  }

  /* ---------------------------------------------------------------- the forecourt */
  function forecourt(ctx) {
    var EX = ctx.EX, r = ctx.r;
    box(EX, PAVE, -65.4, 39.4, -1.2, 0.3, Z1F, 36.4);
    flo(-65.4, 39.4, Z1F, 36.4, 0.3);
    // the processional way: granite with a lotus inlay every few metres
    box(EX, GRAN, -4.5, 4.5, 0.3, 0.33, 7.8, 30.4);
    for (var pz = 9; pz < 30; pz += 3) { EX.add(LG.cyl(0.9, 0.9, 0.02, 24), MARB, 0, 0.335, pz); for (var k = 0; k < 8; k++) { var a = k / 8 * PI * 2; EX.add(new THREE.SphereGeometry(0.3, 8, 4), MARBR, Math.cos(a) * 0.55, 0.335, pz + Math.sin(a) * 0.55, 0, -a, 0, 1, 0.05, 0.45); } }
    // lawns with marble kerbs (the tufts are instanced in lawn())
    ctx.lawns = [[-38, -6.5, 9, 30.4], [6.5, 38, 9, 30.4]];
    ctx.lawns.forEach(function (l) { box(EX, MARB, l[0] - 0.3, l[1] + 0.3, 0.3, 0.42, l[2] - 0.3, l[3] + 0.3); box(EX, LAWN, l[0], l[1], 0.3, 0.44, l[2], l[3]); });
    // the lotus fountain on the axis
    EX.add(LG.lathe([[3.0, 0], [3.0, 0.75], [2.7, 0.75], [2.7, 0.35], [0.01, 0.35]], 40), MARB, 0, 0.3, 14);
    for (k = 0; k < 16; k++) { var a2 = k / 16 * PI * 2; EX.add(new THREE.SphereGeometry(0.42, 10, 6), MARB, Math.cos(a2) * 0.8, 1.15, 14 + Math.sin(a2) * 0.8, 0, -a2, 0.6, 1.2, 0.35, 0.6); }
    EX.add(LG.lathe([[0.5, 0], [0.32, 0.5], [0.55, 0.85], [0.2, 1.0]], 16), MARB, 0, 0.6, 14);
    EX.add(LG.lathe([[0.3, 0], [0.8, 0.2], [1.1, 0.35], [0.3, 0.4]], 20), MARB, 0, 1.55, 14);
    EX.add(new THREE.SphereGeometry(0.22, 12, 8), GOLD, 0, 2.05, 14);
    ctx.water.push([-2.6, 2.6, 11.4, 16.6, 0.92, 0.5]);
    circ(0, 14, 3.1, null); spot('fountain', 0, 1.2, 14);
    // the dhvaja stambha behind the gate and two deepastambhas (towers of lamps)
    box(EX, CARV, -0.9, 0.9, 0.3, 1.6, 24.1, 25.9); EX.add(LG.cyl(0.16, 0.24, 11, 10), GOLD, 0, 7.1, 25); for (k = 0; k < 8; k++) EX.add(new THREE.TorusGeometry(0.24, 0.05, 6, 14), GOLD, 0, 2.2 + k * 1.2, 25, PI / 2);
    A.kalasha(EX, 0, 12.6, 25, 0.35); var fp = F.w(0.2, 25); A.flag(ctx.scene, fp[0], GY + 11.9, fp[1], 0xff7a1a, 2.2); circ(0, 25, 1.1, null);
    [-7.5, 7.5].forEach(function (dx) {
      EX.add(LG.lathe([[0.9, 0], [0.9, 0.5], [0.6, 0.7], [0.45, 1.0], [0.4, 7.5], [0.55, 7.8], [0.2, 8.2]], 12), CARV, dx, 0.3, 21);
      for (var t = 0; t < 6; t++) { var ty = 1.6 + t * 1.1, rr = 1.2 - t * 0.12; EX.add(LG.cyl(rr, rr * 0.7, 0.16, 16), CARV, dx, 0.3 + ty, 21); for (var q = 0; q < 8; q++) { var qa = q / 8 * PI * 2; lampOut(dx + Math.cos(qa) * (rr - 0.12), 0.3 + ty + 0.1, 21 + Math.sin(qa) * (rr - 0.12)); } }
      A.kalasha(EX, dx, 8.5, 21, 0.3); circ(dx, 21, 1.2, null);
    });
    // lamps along the way
    for (pz = 9.5; pz < 30; pz += 4) [-5.2, 5.2].forEach(function (lx) { EX.add(LG.lathe([[0.22, 0], [0.18, 0.2], [0.1, 0.3], [0.09, 0.95], [0.22, 1.05]], 10), CARV, lx, 0.3, pz); lampOut(lx, 1.38, pz); });
    // the lotus kund on the royal lawn (west)
    var KX0 = -32, KX1 = -22, KZ0 = 11, KZ1 = 19;
    [[KX0 - 0.6, KX1 + 0.6, KZ0 - 0.6, KZ0], [KX0 - 0.6, KX1 + 0.6, KZ1, KZ1 + 0.6], [KX0 - 0.6, KX0, KZ0, KZ1], [KX1, KX1 + 0.6, KZ0, KZ1]].forEach(function (q) { box(EX, SANDL, q[0], q[1], -0.6, 0.75, q[2], q[3]); });
    for (var st = 0; st < 3; st++) { var ins = st * 0.6; [[KX0 + ins, KX1 - ins, KZ0 + ins, KZ0 + ins + 0.6], [KX0 + ins, KX1 - ins, KZ1 - ins - 0.6, KZ1 - ins], [KX0 + ins, KX0 + ins + 0.6, KZ0 + ins, KZ1 - ins], [KX1 - ins - 0.6, KX1 - ins, KZ0 + ins, KZ1 - ins]].forEach(function (q) { box(EX, SAND, q[0], q[1], -1.6, 0.3 - st * 0.45, q[2], q[3]); }); }
    box(EX, SAND, KX0, KX1, -1.8, -1.6, KZ0, KZ1);
    ctx.water.push([KX0, KX1, KZ0, KZ1, -0.25, 1.2]);
    for (k = 0; k < 18; k++) { var lx2 = KX0 + 1.4 + r() * (KX1 - KX0 - 2.8), lz2 = KZ0 + 1.4 + r() * (KZ1 - KZ0 - 2.8); EX.add(new THREE.CircleGeometry(0.3 + r() * 0.2, 14, 0.3, PI * 2 - 0.3).rotateX(-PI / 2), { c: 0x2e6a22, s: S.LEAF, r: 0.5 }, lx2, -0.22, lz2, 0, r() * 6, 0); if (k % 3 === 0) for (var p2 = 0; p2 < 8; p2++) { var pa = p2 / 8 * PI * 2; EX.add(new THREE.SphereGeometry(0.09, 8, 4), { c: p2 % 2 ? 0xffb0c8 : 0xff7aa0, s: S.SILK, r: 0.6 }, lx2 + Math.cos(pa) * 0.08, -0.14, lz2 + Math.sin(pa) * 0.08, -0.6 * Math.cos(pa), -pa, 0, 0.7, 1.4, 0.5); } }
    col(KX0 - 0.6, KX1 + 0.6, KZ0 - 0.6, KZ1 + 0.6, null);
    for (k = 0; k < 10; k++) lampOut(KX0 - 0.3 + k * (KX1 - KX0 + 0.6) / 9, 0.82, KZ1 + 0.3);
    // flowering shrubs round the lawns (none on the royal lawn's open middle, where the royal pair stands)
    [[-37, 10], [-37, 29.5], [-7.5, 29.5], [-7.5, 10], [7.5, 10], [37, 10], [37, 29.5], [7.5, 29.5]].forEach(function (q, qi) {
      [[0, 0, 0.85], [0.9, 0.5, 0.6], [-0.7, 0.7, 0.65]].forEach(function (o) { bush(EX, q[0] + o[0] * (q[0] < 0 ? 1 : -1) * 0.6, 0.42, q[1] + o[1] * (q[1] > 20 ? -1 : 1) * 0.6, o[2], [0xff5a94, 0xffc83a, 0xfff6ee, 0xff8a3a][qi % 4], 18); });
      circ(q[0], q[1], 0.9, null);
    });
    spot('palace.terrace', -16, 0.44, 18, 0);
    // the nritya mandapa: an open pillared hall for dance and ceremony on the east lawn
    var MX0 = 15, MX1 = 33, MZ0 = 12, MZ1 = 27, MY = 1.1;
    box(EX, CARV, MX0, MX1, 0.3, MY - 0.06, MZ0, MZ1); box(EX, MARB, MX0 + 0.2, MX1 - 0.2, MY - 0.06, MY, MZ0 + 0.2, MZ1 - 0.2);
    box(EX, SAND, MX0 - 0.8, MX1 + 0.8, 0.3, 0.7, MZ0 - 0.8, MZ1 + 0.8);
    flo(MX0 - 0.8, MX1 + 0.8, MZ0 - 0.8, MZ1 + 0.8, 0.7); flo(MX0, MX1, MZ0, MZ1, MY);
    inlay(EX, MX0 + 1.5, MX1 - 1.5, MZ0 + 1.5, MZ1 - 1.5, MY, MARB, MARBR, MARBD, 1.5);
    for (var i = 0; i < 6; i++) for (var j2 = 0; j2 < 5; j2++) { if (i > 0 && i < 5 && j2 > 0 && j2 < 4) continue; var px = MX0 + 1 + i * (MX1 - MX0 - 2) / 5, pz2 = MZ0 + 1 + j2 * (MZ1 - MZ0 - 2) / 4; pil(EX, px, MY, pz2, 4.8, 0.3, CARV); circ(px, pz2, 0.42, null); }
    box(EX, CARV, MX0 + 0.4, MX1 - 0.4, MY + 4.8, MY + 5.3, MZ0 + 0.4, MZ1 - 0.4);
    eave(EX, MX0 + 0.4, MX1 - 0.4, MZ0 + 0.4, MZ1 - 0.4, MY + 5.6, 1.3);
    coffers(EX, MX0 + 0.5, MX1 - 0.5, MZ0 + 0.5, MZ1 - 0.5, MY + 4.75, 4, 3);
    phamsana(ctx.RF, (MX0 + MX1) / 2, MY + 5.3, (MZ0 + MZ1) / 2, MX1 - MX0 - 1, MZ1 - MZ0 - 1, 7, CARV);
    chandelier(EX, (MX0 + MX1) / 2, MY + 4.5, MY + 2.6, (MZ0 + MZ1) / 2, 0.8, 0);
    lampOut((MX0 + MX1) / 2 + 0.8, MY + 2.67, (MZ0 + MZ1) / 2); lampOut((MX0 + MX1) / 2 - 0.8, MY + 2.67, (MZ0 + MZ1) / 2);
    // drums and a veena laid out for the dancers' musicians
    EX.add(LG.cyl(0.22, 0.22, 0.7, 14), TEAK, MX0 + 3, MY + 0.25, MZ0 + 4, 0, 0, PI / 2); EX.add(LG.cyl(0.2, 0.2, 0.02, 14), { c: 0xe8dcc0, r: 0.8 }, MX0 + 2.64, MY + 0.25, MZ0 + 4, 0, 0, PI / 2);
    EX.add(LG.cyl(0.04, 0.05, 1.5, 8), TEAK, MX0 + 3, MY + 0.35, MZ0 + 6, 0, 0, PI / 2); EX.add(new THREE.SphereGeometry(0.26, 12, 8), TEAK, MX0 + 2.3, MY + 0.28, MZ0 + 6);
    rug(EX, MX0 + 2, MX0 + 4.5, MZ0 + 3, MZ0 + 7, MY, 0x8a1020, 0x1c2e6a);
    // the service yard (west): a bullock cart, firewood, a well with its pulley
    box(EX, TEAK, -52, -48, 1.1, 1.3, 18, 20.4); [-52, -48].forEach(function (u) { EX.add(new THREE.TorusGeometry(0.75, 0.08, 6, 16), TEAK, u + (u < -50 ? -0.1 : 0.1), 1.05, 19.2, 0, PI / 2, 0); }); box(EX, TEAK, -48, -45, 1.15, 1.25, 19.0, 19.4); circ(-50, 19.2, 1.8, null);
    for (k = 0; k < 18; k++) EX.add(LG.cyl(0.09, 0.09, 1.6, 6), SANDW, -60 + (k % 6) * 0.2, 0.42 + Math.floor(k / 6) * 0.18, 26, 0, 0, PI / 2); col(-61, -58.5, 25.2, 26.8, null);
    EX.add(LG.lathe([[1.3, 0], [1.3, 0.9], [1.05, 0.9], [1.05, 0.2], [0.01, 0.2]], 24), SAND, -56, 0.3, 12); [-1, 1].forEach(function (k2) { box(EX, TEAK, -56 + k2 * 1.2 - 0.08, -56 + k2 * 1.2 + 0.08, 0.3, 3.0, 11.92, 12.08); }); box(EX, TEAK, -57.3, -54.7, 2.9, 3.05, 11.95, 12.05); EX.add(LG.cyl(0.18, 0.18, 0.12, 12), TEAK, -56, 2.75, 12, PI / 2, 0, 0); box(EX, { c: 0x6a5a3a, r: 0.9 }, -56.01, -55.99, 1.2, 2.75, 11.99, 12.01); circ(-56, 12, 1.4, null);
    for (k = 0; k < 4; k++) jar(EX, -61 + k * 1.1, 0.3, 32.5, 0.8);
  }
  var Z1F = 7.8;

  /* ---------------------------------------------------------------- the gopuram (gateway tower) */
  function gopuram(ctx) {
    var EX = ctx.EX, RF = ctx.RF, X = 9, GZ0 = 30.4, GZ1 = 38.6, H0 = 7.4;
    [-1, 1].forEach(function (k) {
      var a = Math.min(k * 2.5, k * X), c = Math.max(k * 2.5, k * X);
      box(EX, GRAN, a, c, -0.5, 1.2, GZ0, GZ1); box(EX, CARV, a, c, 1.2, H0, GZ0 + 0.2, GZ1 - 0.2); col(a, c, GZ0, GZ1, null);
      // pilasters and deity niches on both faces
      [GZ1 - 0.1, GZ0 + 0.1].forEach(function (fz) {
        for (var i = 0; i < 3; i++) { var u = a + 0.6 + i * (c - a - 1.2) / 2; box(EX, SANDL, u - 0.25, u + 0.25, 1.2, H0 - 0.4, fz - 0.15, fz + 0.15); }
        var m = (a + c) / 2; box(EX, SHADE, m - 0.7, m + 0.7, 2.2, 4.8, fz - 0.16, fz + 0.16); box(EX, CARV, m - 0.95, m + 0.95, 4.8, 5.3, fz - 0.3, fz + 0.3);
        EX.add(LG.lathe([[0.3, 0], [0.38, 0.4], [0.26, 1.1], [0.32, 1.5], [0.16, 1.9], [0.2, 2.2], [0.0, 2.4]], 8), SANDL, m, 2.25, fz + (fz > 34 ? 0.12 : -0.12), 0, 0, 0, 0.8, 1, 0.5);
      });
    });
    // the passage: a coffered ceiling, the great doors standing open, lamps
    box(EX, CARV, -2.5, 2.5, 6.0, H0, GZ0 + 0.2, GZ1 - 0.2); coffers(EX, -2.5, 2.5, GZ0 + 0.2, GZ1 - 0.2, 5.95, 2, 3);
    doorway(EX, 'x', -2.5, 2.5, GZ1 - 0.4, 0.3, 5.6, 0.4, CARV);
    [-1, 1].forEach(function (k) { LG.doorLeaf(xf(EX, k * 2.37, 0.3, GZ1 - 0.45, PI / 2 + k * 0.05), 2.3, 5.45, {}); });
    lampOut(-2.2, 3.0, GZ0 + 1); lampOut(2.2, 3.0, GZ0 + 1); lampOut(-2.2, 3.0, GZ1 + 0.3); lampOut(2.2, 3.0, GZ1 + 0.3);
    // six storeys of shrines diminishing upward, then the wagon-vault crown with its kalashas
    var h = H0, w = 2 * X, d = GZ1 - GZ0, zc = (GZ0 + GZ1) / 2;
    box(RF, CARV, -w / 2 - 0.3, w / 2 + 0.3, h, h + 0.5, GZ0 - 0.3, GZ1 + 0.3); h += 0.5;
    for (var t = 0; t < 6; t++) {
      var k2 = 1 - t / 7.5, tw = w * k2, td = d * k2, th = 2.3;
      box(RF, t % 2 ? SANDL : CARV, -tw / 2, tw / 2, h, h + th, zc - td / 2, zc + td / 2);
      box(RF, SHADE, -0.5 * k2, 0.5 * k2, h + 0.4, h + th - 0.4, zc - td / 2 - 0.05, zc + td / 2 + 0.05);
      box(RF, CARV, -tw / 2 - 0.35, tw / 2 + 0.35, h + th, h + th + 0.3, zc - td / 2 - 0.35, zc + td / 2 + 0.35);
      var n = Math.max(2, Math.round(tw / 2.6));
      for (var j2 = 0; j2 < n; j2++) {
        var px = -tw / 2 + (j2 + 0.5) * tw / n, s = 0.75 * k2 + 0.2;
        [zc + td / 2 + 0.05, zc - td / 2 - 0.05].forEach(function (fz) { if (j2 === 0 || j2 === n - 1) kuta(RF, px, h + th + 0.3, fz, s); else sala(RF, px, h + th + 0.3, fz, tw / n * 0.7, 0.4 * s, CARV, 1); });
      }
      for (j2 = 0; j2 < n; j2++) { var px2 = -tw / 2 + (j2 + 0.5) * tw / n; box(RF, SANDL, px2 - 0.18, px2 + 0.18, h + 0.2, h + th - 0.2, zc + td / 2 - 0.02, zc + td / 2 + 0.12); box(RF, SANDL, px2 - 0.18, px2 + 0.18, h + 0.2, h + th - 0.2, zc - td / 2 - 0.12, zc - td / 2 + 0.02); }
      h += th + 0.3;
    }
    var cw = w * (1 - 6 / 7.5) + 1.5;
    sala(RF, 0, h, zc, cw, d * 0.32, CARV, 7);
    for (var e = 0; e < 2; e++) { var ez = zc + (e ? 1 : -1) * d * 0.33; RF.add(new THREE.TorusGeometry(d * 0.26, 0.12, 6, 18, PI), GOLD, 0, h + d * 0.3, ez); }
    spot('palace.gate', 0, 0, 44, PI);
  }

  /* ---------------------------------------------------------------- the prakara (outer walls) */
  function prakara(ctx) {
    var EX = ctx.EX, H = 5.6;
    var seg = function (ax, c0, c1, t0, t1, y0, y1) { wall(EX, SAND, ax, c0, c1, t0, t1, y0, y1, [], null); var at = (t0 + t1) / 2, n = Math.floor((c1 - c0) / 1.6);
      if (ax === 'x') { box(EX, CARV, c0, c1, y1, y1 + 0.3, t0 - 0.15, t1 + 0.15); box(EX, REDS, c0, c1, y0 + 0.6, y0 + 1.0, t0 - 0.05, t1 + 0.05); }
      else { box(EX, CARV, t0 - 0.15, t1 + 0.15, y1, y1 + 0.3, c0, c1); box(EX, REDS, t0 - 0.05, t1 + 0.05, y0 + 0.6, y0 + 1.0, c0, c1); }
      for (var i = 0; i < n; i++) { var u = c0 + (i + 0.5) * (c1 - c0) / n; if (ax === 'x') { box(EX, CARV, u - 0.35, u + 0.35, y1 + 0.3, y1 + 0.8, t0, t1); EX.add(new THREE.ConeGeometry(0.42, 0.5, 4, 1).rotateY(PI / 4), CARV, u, y1 + 1.05, at); } else { box(EX, CARV, t0, t1, y1 + 0.3, y1 + 0.8, u - 0.35, u + 0.35); EX.add(new THREE.ConeGeometry(0.42, 0.5, 4, 1).rotateY(PI / 4), CARV, at, y1 + 1.05, u); } if (i % 3 === 1) lampOut(ax === 'x' ? u : at, y1 + 1.35, ax === 'x' ? at : u); }
    };
    seg('x', -66, -9, 36.4, 37.0, -0.5, H); seg('x', 9, 40, 36.4, 37.0, -0.5, H);
    seg('z', Z1F - 7.8 + 2, 37, -66, -65.4, -0.5, H); seg('z', 2, 37, 39.4, 40, -0.5, H);
    // on the plinth: the west wall of the forecourt strip, the east wall by the stair pavilion and the back court, the back wall
    seg('z', -2, 2, -66, -65.4, Y0, Y0 + 5); seg('z', -6, 2, 39.4, 40, Y0, Y0 + 5); seg('z', -34, -22.6, 39.4, 40, Y0, Y0 + 5);
    seg('x', -18, 18, -58, -57.4, Y0, Y0 + 5);
    // corner bastions with little shrines on top
    [[-66, 37], [40, 37]].forEach(function (c) { EX.add(LG.lathe([[2.4, 0], [2.4, 0.8], [2.1, 1.2], [2.0, H + 0.8], [2.4, H + 1.2], [2.0, H + 1.5]], 8), SAND, c[0], -0.5, c[1], 0, PI / 8, 0); kuta(EX, c[0], H + 1.0, c[1], 1.6); circ(c[0], c[1], 2.5, null); });
  }

  /* ---------------------------------------------------------------- the Raj Mahal: shell, verandah, terrace, roofs */
  function rajMahal(ctx) {
    var EX = ctx.EX, RF = ctx.RF, Z = ctx.Z;
    // ground storey: front (+z) at lz -6.6..-6, back -32..-31.4, sides lx ±34
    var gS = [{ a: -2.6, b: 2.6, y0: Y0, y1: Y0 + 5.4 }, { a: -24.2, b: -21.4, y0: Y0, y1: Y0 + 3.8 }, { a: 21.4, b: 24.2, y0: Y0, y1: Y0 + 3.8 }];
    var gSw = [[-30.5, -28], [-17, -14.5], [-9.5, -6.5], [6.5, 9.5], [14.5, 17], [28, 30.5]];
    gSw.forEach(function (q) { gS.push({ a: q[0], b: q[1], y0: Y0 + 1.2, y1: Y0 + 4.4, jali: true }); });
    var gN = [{ a: -16.6, b: -14.4, y0: Y0, y1: Y0 + 3.4 }, { a: -10.4, b: -8.4, y0: Y0, y1: Y0 + 3.4 }, { a: 8.4, b: 10.4, y0: Y0, y1: Y0 + 3.4 }];
    var gW = [{ a: -27.6, b: -25.2, y0: Y0 + 1.2, y1: Y0 + 4.2, jali: true }], gE = [{ a: -27.4, b: -25.0, y0: Y0 + 3.4, y1: Y0 + 5.0, jali: true }];
    var inW = Z.west, inE = Z.east;
    // the outer walls, split per wing so each lining goes into its own interior
    wall(EX, SAND, 'x', -34, 34, -6.6, -6.0, Y0, Y1, gS, BG);
    wall(EX, SAND, 'x', -34, 34, -32, -31.4, Y0, Y1, gN, BG);
    wall(EX, SAND, 'z', -31.4, -6.6, -34, -33.4, Y0, Y1, gW, BG);
    wall(EX, SAND, 'z', -31.4, -6.6, 33.4, 34, Y0, Y1, gE, BG);
    gS.concat(gN).forEach(function (o) { if (o.jali) win(EX, 'x', o.a, o.b, o.y0, o.y1, o.a < 0 || true ? (gN.indexOf(o) >= 0 ? -31.7 : -6.3) : 0, gN.indexOf(o) >= 0 ? -1 : 1); });
    gW.forEach(function (o) { win(EX, 'z', o.a, o.b, o.y0, o.y1, -33.7, -1); }); gE.forEach(function (o) { jali(EX, JALI, 'z', o.a, o.b, o.y0, o.y1, 33.7, 0.12); });
    // upper storey
    var uS = [{ a: -24.2, b: -21.6, y0: Y1, y1: Y1 + 3.4 }, { a: 21.6, b: 24.2, y0: Y1, y1: Y1 + 3.4 }];
    [[-30.5, -28], [-17, -14.5], [-9, -4], [4, 9], [14.5, 17], [28, 30.5]].forEach(function (q) { uS.push({ a: q[0], b: q[1], y0: Y1 + 1.0, y1: Y1 + 4.4, jali: true }); });
    var uN = [{ a: -25.2, b: -22.8, y0: Y1, y1: Y1 + 3.2 }, { a: 22.8, b: 25.2, y0: Y1, y1: Y1 + 3.2 }];
    [[-31, -28.5], [-17.5, -15], [-8, -4], [4, 8], [15, 17.5], [28.5, 31]].forEach(function (q) { uN.push({ a: q[0], b: q[1], y0: Y1 + 0.8, y1: Y1 + 3.8, jali: true }); });
    var uW = [{ a: -19.4, b: -17.4, y0: Y1, y1: Y1 + 3.2 }, { a: -29, b: -26.5, y0: Y1 + 1.0, y1: Y1 + 4.0, jali: true }], uE = [{ a: -19.4, b: -17.4, y0: Y1, y1: Y1 + 3.2 }, { a: -29, b: -26.5, y0: Y1 + 1.0, y1: Y1 + 4.0, jali: true }];
    wall(EX, SAND, 'x', -34, 34, -6.6, -6.0, Y1, Y2, uS, BU);
    wall(EX, SAND, 'x', -34, 34, -32, -31.4, Y1, Y2, uN, BU);
    wall(EX, SAND, 'z', -31.4, -6.6, -34, -33.4, Y1, Y2, uW, BU);
    wall(EX, SAND, 'z', -31.4, -6.6, 33.4, 34, Y1, Y2, uE, BU);
    uS.forEach(function (o) { if (o.jali) win(EX, 'x', o.a, o.b, o.y0, o.y1, -6.3, 1); });
    uN.forEach(function (o) { if (o.jali) win(EX, 'x', o.a, o.b, o.y0, o.y1, -31.7, -1); });
    uW.forEach(function (o) { if (o.jali) win(EX, 'z', o.a, o.b, o.y0, o.y1, -33.7, -1); }); uE.forEach(function (o) { if (o.jali) win(EX, 'z', o.a, o.b, o.y0, o.y1, 33.7, 1); });
    // painted linings (each wing its own interior; the darbar's own walls are dressed in darbar())
    var L = function (b, lk, ax, c0, c1, at, y0, y1, open) { wall(b, lk, ax, c0, c1, at - 0.025, at + 0.025, y0, y1, open, false); };
    L(inW, CREAM, 'x', -33.4, -12.3, -6.63, Y0, Y1, gS); L(inE, CREAM, 'x', 12.3, 33.4, -6.63, Y0, Y1, gS);
    L(inW, CREAM, 'x', -33.4, -12.3, -31.37, Y0, Y1, gN); L(inE, CREAM, 'x', 12.3, 33.4, -31.37, Y0, Y1, gN);
    L(inW, CREAM, 'z', -31.4, -6.6, -33.37, Y0, Y1, gW); L(inE, CREAM, 'z', -31.4, -6.6, 33.37, Y0, Y1, gE);
    L(Z.upW, LIME, 'x', -33.4, -12.3, -6.63, Y1, Y2, uS); L(Z.upE, LIME, 'x', 12.3, 33.4, -6.63, Y1, Y2, uS);
    L(Z.upW, LIME, 'x', -33.4, -12.3, -31.37, Y1, Y2, uN); L(Z.upE, LIME, 'x', 12.3, 33.4, -31.37, Y1, Y2, uN);
    L(Z.upW, LIME, 'z', -31.4, -6.6, -33.37, Y1, Y2, uW); L(Z.upE, LIME, 'z', -31.4, -6.6, 33.37, Y1, Y2, uE);
    // partitions: the darbar walls (lx ±12) and the wing cross walls (lz -20)
    [-1, 1].forEach(function (k) {
      var a = Math.min(k * 11.7, k * 12.3), c = Math.max(k * 11.7, k * 12.3), inb = k < 0 ? inW : inE, upb = k < 0 ? Z.upW : Z.upE;
      wall(inb, CREAM, 'z', -31.4, -6.6, a, c, Y0, Y1, [{ a: -15.4, b: -13.0, y0: Y0, y1: Y0 + 3.6 }], BG);
      wall(upb, LIME, 'z', -31.4, -6.6, a, c, Y1, Y2 - 0.5, [{ a: -8.8, b: -7.0, y0: Y1, y1: Y1 + 3.2 }], BU);
      curtain(inb, 'z', -15.4, -13.0, k * 12, Y0, 3.6, k < 0 ? SILKR : SILKB);
      doorway(Z.darbar, 'z', -15.4, -13.0, k * 12, Y0, 3.6, 0.6, CARV); doorway(upb, 'z', -8.8, -7.0, k * 12, Y1, 3.2, 0.6, CARV);
      var xa = Math.min(k * 12.3, k * 33.4), xb = Math.max(k * 12.3, k * 33.4), dg = k < 0 ? [-17.4, -15.0] : [25.6, 28.4], du = k < 0 ? [-17.4, -15.0] : [15.0, 17.4];
      wall(inb, CREAM, 'x', xa, xb, -20.3, -19.7, Y0, Y1, [{ a: dg[0], b: dg[1], y0: Y0, y1: Y0 + 3.6 }], BG);
      wall(upb, LIME, 'x', xa, xb, -20.3, -19.7, Y1, Y2 - 0.5, [{ a: du[0], b: du[1], y0: Y1, y1: Y1 + 3.4 }], BU);
      doorway(inb, 'x', dg[0], dg[1], -20, Y0, 3.6, 0.6, k > 0 ? GRAN : CARV); doorway(upb, 'x', du[0], du[1], -20, Y1, 3.4, 0.6, CARV);
      if (k < 0) door('x', dg[0], dg[1], -20.0, Y0, 3.6, BG, { swing: -1 });
      else door('x', dg[0], dg[1], -20.0, Y0, 3.6, BG, { swing: -1, heavy: true, auto: false, locked: true, label: 'Open the treasury' });
      door('x', du[0], du[1], -20.0, Y1, 3.4, BU, { swing: -1 });
    });
    // doors in the outer walls
    door('x', -2.6, 2.6, -6.3, Y0, 5.4, BG, { swing: -1 });
    door('x', -24.2, -21.4, -6.3, Y0, 3.8, BG, { swing: -1 }); door('x', 21.4, 24.2, -6.3, Y0, 3.8, BG, { swing: -1 });
    door('x', -16.6, -14.4, -31.7, Y0, 3.4, BG, { swing: 1 }); door('x', -10.4, -8.4, -31.7, Y0, 3.4, BG, { swing: 1 }); door('x', 8.4, 10.4, -31.7, Y0, 3.4, BG, { swing: 1 });
    door('x', -24.2, -21.6, -6.3, Y1, 3.4, BU, { swing: 1 }); door('x', 21.6, 24.2, -6.3, Y1, 3.4, BU, { swing: 1 });
    [[-2.6, 2.6, Y0, 5.4, BG], [-24.2, -21.4, Y0, 3.8], [21.4, 24.2, Y0, 3.8], [-24.2, -21.6, Y1, 3.4], [21.6, 24.2, Y1, 3.4]].forEach(function (d) { doorway(EX, 'x', d[0], d[1], -6.3, d[2], d[3], 0.6, CARV); });
    [[-16.6, -14.4], [-10.4, -8.4], [8.4, 10.4]].forEach(function (d) { doorway(EX, 'x', d[0], d[1], -31.7, Y0, 3.4, 0.6, CARV); });
    // the great door gets a gilded torana above it
    EX.add(new THREE.TorusGeometry(3.4, 0.18, 8, 36, PI), GOLD, 0, Y0 + 5.9, -5.7); [-1, 1].forEach(function (k) { EX.add(LG.tube([[k * 3.4, Y0 + 5.9, -5.7], [k * 3.9, Y0 + 5.4, -5.5], [k * 3.7, Y0 + 4.9, -5.3]], 0.16, 8, 6), GOLD); });
    // floors and slabs: the upper floor over the wings, the gallery over the darbar's front, the terrace over the verandah
    [[-34, -12], [12, 34]].forEach(function (q, qi) { box(qi ? Z.upE : Z.upW, CARV, q[0] + 0.6, q[1] - 0.3, Y1 - 0.4, Y1, -31.4, -6.6); flo(q[0], q[1], -32, -6.6, Y1); });
    box(Z.darbar, CARV, -11.7, 11.7, Y1 - 0.45, Y1, -9.0, -6.6); flo(-11.7, 11.7, -9.0, -6.6, Y1);
    rail(Z.darbar, 'x', -11.7, 11.7, -9.0, Y1, 1.0, GOLD); col(-11.7, 11.7, -9.25, -8.85, BU);
    for (var gx = -10; gx <= 10; gx += 2.5) { Z.darbar.add(LG.lathe([[0.01, 0], [0.16, 0.12], [0.22, 0.32], [0.1, 0.5]], 10), CARV, gx, Y1 - 0.95, -8.8); }
    // the verandah: a pillared porch across the whole front, its painted ceiling, and the terrace on top
    for (var k = 0; k < 10; k++) [-1, 1].forEach(function (s) { var px = s * (5.7 + k * 3.8); if (Math.abs(px) > 39) return; pil(EX, px, Y0, 1.0, Y1 - 0.55 - Y0, 0.36, CARV); circ(px, 1.0, 0.5, BG); });
    box(EX, CARV, -40, 40, Y1 - 0.55, Y1 - 0.05, 0.4, 1.6);
    box(EX, SANDL, -40, 40, Y1 - 0.45, Y1, -6.0, 2.0); coffers(EX, -40, 40, -6.0, 0.4, Y1 - 0.5, 20, 2);
    slabs(EX, -40, 40, -6, 2, Y1, MARB, MARBR, 1.6); flo(-40, 40, -6.0, 2.0, Y1);
    rail(EX, 'x', -40, 40, 1.75, Y1, 1.05, CARV); col(-40, 40, 1.55, 2.0, BU); rail(EX, 'z', -6, 1.75, -39.8, Y1, 1.05, CARV); rail(EX, 'z', -6, 1.75, 39.8, Y1, 1.05, CARV); col(-40, -39.6, -6, 2, BU); col(39.6, 40, -6, 2, BU);
    eave(EX, -40, 40, -6, 2.0, Y1 - 0.5, 1.6, CARV, 's');
    for (var lx = -38; lx <= 38; lx += 2.5) lampOut(lx, Y1 + 1.2, 1.75);
    // planters and a pair of swings under carved canopies on the terrace
    [-30, -10, 10, 30].forEach(function (px) { EX.add(LG.lathe([[0.3, 0], [0.5, 0.2], [0.55, 0.6], [0.45, 0.75], [0.5, 0.8]], 14), TERRA, px, Y1, 0.8); bush(EX, px, Y1 + 0.7, 0.8, 0.5, 0xff5a94, 12); });
    [-20, 20].forEach(function (px) { [-1.6, 1.6].forEach(function (u) { pil(EX, px + u, Y1, -1.2, 3.4, 0.16, CARV, false); pil(EX, px + u, Y1, 0.9, 3.4, 0.16, CARV, false); circ(px + u, -1.2, 0.25, BU); circ(px + u, 0.9, 0.25, BU); }); phamsana(RF, px, Y1 + 3.4, -0.15, 4.0, 3.0, 3, CARV); jhoola(EX, px, Y1, -0.15, Y1 + 3.3, 0); });
    // the stair pavilions (lx -40..-34 and 34..40): a stair up to a landing that opens into the wing's upper front room
    [-1, 1].forEach(function (k) {
      var xo = k * 40, xi = k * 39.4, xw = k * 34, a = Math.min(xi, xw), c = Math.max(xi, xw), inb = k < 0 ? Z.upW : Z.upE;
      wall(EX, SAND, 'z', -22.6, -6.0, Math.min(xo, xi), Math.max(xo, xi), Y0, Y2, [{ a: -15, b: -12.5, y0: Y0 + 4.5, y1: Y0 + 6.5 }], BG);
      col(Math.min(xo, xi), Math.max(xo, xi), -22.6, -6.0, BU);
      wall(EX, SAND, 'x', Math.min(xo, xw), Math.max(xo, xw), -22.6, -22.0, Y0, Y2, [], BG); col(Math.min(xo, xw), Math.max(xo, xw), -22.6, -22.0, BU);
      wall(EX, SAND, 'x', Math.min(xo, xw), Math.max(xo, xw), -6.6, -6.0, Y0 + 4.6, Y2, [{ a: a + 1.5, b: c - 1.5, y0: Y1 + 1, y1: Y1 + 4 }], false);
      win(EX, 'x', a + 1.5, c - 1.5, Y1 + 1, Y1 + 4, -6.3, 1); jali(EX, JALI, 'z', -15, -12.5, Y0 + 4.5, Y0 + 6.5, k * 39.7, 0.12);
      doorway(EX, 'x', a, c, -6.3, Y0, 4.4, 0.6, CARV);
      stairs(inb, SANDL, 'z', -16.8, -6.6, a, c, Y0, Y1, true, Y0 - 0.4); ramp('z', -16.8, -6.6, a, c, Y0, Y1, true);
      box(inb, SANDL, a, c, Y1 - 0.4, Y1, -22.0, -16.8); flo(a, c, -22.0, -16.8, Y1);
      col(a, c, -22.0, -16.8, [Y0 - 0.5, Y1 - 1.0]);
      box(inb, LIME, Math.min(xi, xi - k * 0.05), Math.max(xi, xi - k * 0.05), Y0, Y2 - 0.5, -22.0, -6.6);
      box(inb, { c: 0x6a1a14, s: S.PLASTER, r: 0.8 }, a, c, Y2 - 0.55, Y2 - 0.5, -22.0, -6.6);
      chandelier(inb, (a + c) / 2, Y2 - 0.55, Y1 + 2.4, -19.4, 0.4, 2);
      room(a, c, -22.0, -6.6, Y0 - 0.3, Y2 - 0.5, 'stair');
      eave(EX, Math.min(xo, xw), Math.max(xo, xw), -22.6, -6.0, Y2, 1.3, CARV, k < 0 ? 'w' : 'e');
      phamsana(RF, k * 37, Y2, -14.3, 6.2, 16.0, 5, CARV);
    });
    // the open lanes beside the library and the treasury (to the back court)
    // roofs: the eaves, the parapets of shrines, the bedchamber shikharas, phamsanas over the front rooms
    box(EX, SANDL, -34, 34, Y2 - 0.5, Y2, -32, -6.0);
    eave(EX, -34, 34, -32, -6.0, Y2, 1.6, CARV);
    eave(EX, -34, 34, -32, -6.0, Y1, 1.1, CARV, 'nwe');
    parapet(RF, 'x', -33.6, 33.6, -6.4, Y2, 0.85); parapet(RF, 'x', -33.6, 33.6, -31.6, Y2, 0.85);
    parapet(RF, 'z', -31.4, -6.6, -33.6, Y2, 0.85); parapet(RF, 'z', -31.4, -6.6, 33.6, Y2, 0.85);
    [-23, 23].forEach(function (px) { box(RF, CARV, px - 6, px + 6, Y2, Y2 + 1.0, -31, -20.5); shikhara(RF, px, Y2 + 1.0, -25.8, 11, 4.6, CARV, false); phamsana(RF, px, Y2, -13.3, 15, 9.5, 6, CARV); });
    // the great shikhara over the darbar, with its urushringas and the sukanasi facing the court
    box(RF, CARV, -11, 11, Y2, Y2 + 0.8, -30.5, -8.0); box(RF, REDS, -10.4, 10.4, Y2 + 0.8, Y2 + 2.2, -29.9, -8.6); box(RF, CARV, -10.8, 10.8, Y2 + 2.2, Y2 + 2.6, -30.3, -8.2);
    var top = shikhara(RF, 0, Y2 + 2.6, -20.4, 22, 8.2, CARV, true);
    RF.add(LG.tower(9.5, 3.8, { rathas: 1, ridges: 6, top: 0.5 }), CARV, 0, Y2 + 2.6, -12.2, 0, 0, 0, 1, 1, 0.6);
    RF.add(new THREE.TorusGeometry(2.2, 0.3, 8, 28), CARV, 0, Y2 + 8.4, -10.0); RF.add(LG.cyl(1.9, 1.9, 0.3, 28), SHADE, 0, Y2 + 8.4, -10.05, PI / 2, 0, 0); RF.add(new THREE.SphereGeometry(0.6, 12, 10), GOLD, 0, Y2 + 8.4, -9.8);
    P.top = top;
    // banners and the deepamala along the cornice
    [-28, -14, 14, 28].forEach(function (fx) { var p = F.w(fx, -6.4); A.flag(ctx.scene, p[0], GY + Y2 + 3.4, p[1], fx > 0 ? 0xffc040 : 0xff7a1a, 1.3); EX.add(LG.cyl(0.05, 0.05, 3.2, 6), GOLD, fx, Y2 + 1.8, -6.4); });
    for (lx = -33; lx <= 33; lx += 2.2) { lampOut(lx, Y2 + 0.55, -6.0); lampOut(lx, Y2 + 0.55, -32.0); }
    for (var lz = -30; lz <= -8; lz += 2.4) { lampOut(-34.1, Y2 + 0.55, lz); lampOut(34.1, Y2 + 0.55, lz); }
    // the bedchamber balconies over the back court (jharokhas): floors, railings, little pyramid roofs on pillars
    [-24, 24].forEach(function (px) {
      var b = px < 0 ? Z.upW : Z.upE;
      box(EX, CARV, px - 2.6, px + 2.6, Y1 - 0.5, Y1, -35, -31.4); flo(px - 2.6, px + 2.6, -35, -31.4, Y1);
      for (var j = 0; j < 4; j++) EX.add(LG.lathe([[0.3, 0], [0.22, 0.3], [0.05, 0.8]], 8), CARV, px - 2.0 + j * 1.33, Y1 - 1.25, -33.6, PI, 0, 0);
      rail(EX, 'x', px - 2.6, px + 2.6, -34.85, Y1, 1.0, CARV); rail(EX, 'z', -34.85, -31.4, px - 2.5, Y1, 1.0, CARV); rail(EX, 'z', -34.85, -31.4, px + 2.5, Y1, 1.0, CARV);
      col(px - 2.6, px + 2.6, -35.1, -34.7, BU); col(px - 2.7, px - 2.3, -35, -31.4, BU); col(px + 2.3, px + 2.7, -35, -31.4, BU);
      [-2.3, 2.3].forEach(function (u) { pil(EX, px + u, Y1 + 1.12, -34.6, 2.6, 0.12, CARV, false); });
      box(EX, CARV, px - 2.8, px + 2.8, Y1 + 3.7, Y1 + 3.9, -35.2, -31.4); phamsana(RF, px, Y1 + 3.9, -33.3, 5.4, 3.6, 3, CARV);
      lampOut(px - 2.5, Y1 + 1.2, -34.85); lampOut(px + 2.5, Y1 + 1.2, -34.85);
    });
  }

  /* ---------------------------------------------------------------- the Darbar (hall of audience) */
  function darbar(ctx) {
    var b = ctx.Z.darbar, CY = Y2 - 0.5, r = ctx.r;
    // marble floor inlaid ivory and red stone with a lotus medallion, the red runner to the dais
    inlay(b, -11.7, 11.7, -31.4, -6.6, Y0, MARB, MARBR, MARBD, 1.75);
    b.add(LG.cyl(2.6, 2.6, 0.03, 40), MARBY, 0, Y0 + 0.03, -16.5); for (var i = 0; i < 16; i++) { var a = i / 16 * PI * 2; b.add(new THREE.SphereGeometry(0.75, 10, 4), MARBR, Math.cos(a) * 1.6, Y0 + 0.04, -16.5 + Math.sin(a) * 1.6, 0, -a, 0, 1, 0.04, 0.4); }
    box(b, { c: 0x8a1018, s: S.PLASTER, r: 0.96 }, -1.4, 1.4, Y0 + 0.03, Y0 + 0.05, -26.0, -6.6); [-1.4, 1.28].forEach(function (x) { box(b, GOLD, x, x + 0.12, Y0 + 0.05, Y0 + 0.055, -26.0, -6.6); });
    // the walls: a red dado, a band of murals, a gilded frieze, high jali clerestories
    // (the lining stands proud of the partition's own mouldings, and opens for the curtained doorway and the gallery door)
    [[-11.67, 1], [11.67, -1]].forEach(function (q) {
      wall(b, CREAM, 'z', -31.4, -6.6, q[0] - 0.05, q[0] + 0.05, Y0, CY + 0.42, [{ a: -15.4, b: -13.0, y0: Y0, y1: Y0 + 3.6 }, { a: -8.8, b: -7.0, y0: Y1, y1: Y1 + 3.2 }], false);
      [[-31.4, -9.5]].forEach(function (m) { panels(b, 'z', m[0], m[1], q[0] - 0.05, q[0] + 0.05, Y1, CY + 0.42); });
      [[-30.6, -24.2], [-23.0, -16.6], [-11.6, -9.4]].forEach(function (m, mi) { mural(b, 'z', m[0], m[1], q[0] + q[1] * 0.05, q[1], Y0 + 4.86, Y0 + 5.92, 11 + mi + (q[1] > 0 ? 0 : 5)); });
      box(b, GOLD, q[0] - 0.1, q[0] + 0.1, Y0 + 6.2, Y0 + 6.35, -31.4, -6.6);
    });
    wall(b, CREAM, 'x', -11.7, 11.7, -31.37, -31.28, Y0, CY + 0.42, [], false); wall(b, CREAM, 'x', -11.7, 11.7, -6.72, -6.63, Y0, CY + 0.42, DGATES, false);
    // two rows of tall pillars carry the coffered ceiling; between them the nave, outside them the aisles
    var PZ = [-11.0, -14.6, -18.2, -21.8, -25.4];
    [-6.6, 6.6].forEach(function (px) { PZ.forEach(function (pz) { pil(b, px, Y0, pz, CY - Y0, 0.5, MARB); circ(px, pz, 0.72); var ph = CY - Y0; [0.13, 0.22, 0.28, 0.62].forEach(function (f) { b.add(LG.cyl(0.62, 0.62, 0.08, 8), GOLD, px, Y0 + ph * f, pz, 0, PI / 8, 0); }); b.add(new THREE.TorusGeometry(0.5, 0.07, 6, 18), MARI, px, Y0 + ph * 0.58, pz, PI / 2, 0, 0, 1, 1, 0.55); }); box(b, CARV, px - 0.4, px + 0.4, CY - 0.9, CY, -26.2, -9.0); });
    coffers(b, -11.7, 11.7, -31.4, -6.6, CY, 7, 8);
    // four great chandeliers and the deepastambhas by the dais
    [[-3.3, -13.0], [3.3, -13.0], [-3.3, -21.0], [3.3, -21.0]].forEach(function (q) { chandelier(b, q[0], CY - 0.3, Y0 + 6.0, q[1], 0.9, 3); });
    // the dais: three marble steps edged in gold
    box(b, MARB, -6.0, 6.0, Y0, Y0 + 0.75, -31.4, -26.6); box(b, MARB, -5.8, 5.8, Y0, Y0 + 0.5, -26.6, -26.2); box(b, MARB, -5.6, 5.6, Y0, Y0 + 0.25, -26.2, -25.8);
    box(b, GOLD, -6.0, 6.0, Y0 + 0.73, Y0 + 0.78, -26.65, -26.55);
    flo(-6.0, 6.0, -31.4, -26.6, Y0 + 0.75); flo(-5.8, 5.8, -26.6, -25.8, Y0 + 0.75, [Y0, 1]);
    rug(b, -4.5, 4.5, -31.2, -27.0, Y0 + 0.75, 0x7a0e14, 0x1c2e6a);
    // behind the throne: red silk, a gilded torana with makara ends, the great sun disc
    box(b, SILKR, -5.6, 5.6, Y0 + 0.75, CY - 2.2, -31.33, -31.25);
    b.add(new THREE.TorusGeometry(4.2, 0.2, 8, 40, PI), GOLD, 0, Y0 + 5.0, -31.2); [-1, 1].forEach(function (k) { box(b, GOLD, k * 4.2 - 0.22, k * 4.2 + 0.22, Y0 + 0.75, Y0 + 5.0, -31.3, -31.0); b.add(LG.tube([[k * 4.2, Y0 + 5.0, -31.1], [k * 4.9, Y0 + 5.6, -31.0], [k * 5.0, Y0 + 4.9, -30.9]], 0.18, 8, 6), GOLD); });
    b.add(new THREE.TorusGeometry(1.4, 0.1, 8, 36), GOLD, 0, Y0 + 6.6, -31.15);
    for (i = 0; i < 24; i++) { var ra = i / 24 * PI * 2; b.add(new THREE.ConeGeometry(0.1, 0.6, 4), GOLD, Math.cos(ra) * 1.8, Y0 + 6.6 + Math.sin(ra) * 1.8, -31.15, 0, 0, ra - PI / 2); }
    b.add(new THREE.CircleGeometry(1.3, 32), { c: 0xffb43a, s: S.GOLD, m: 1, r: 0.25, e: 0.15 }, 0, Y0 + 6.6, -31.12);
    simhasana(b, 0, Y0 + 0.75, -29.4);
    spot('throne', 0, Y0 + 0.75 + 0.6, -29.45, 0);
    spot('throne.hall', 0, Y0 + 0.75, -27.4, 0);
    spot('court', 0, Y0, -13.0, PI);
    col(-1.5, 1.5, -30.6, -28.6);
    [-4.4, 4.4].forEach(function (x) { b.add(LG.lathe([[0.42, 0], [0.44, 0.1], [0.12, 0.3], [0.1, 1.8], [0.34, 1.9], [0.1, 2.0], [0.09, 2.6], [0.28, 2.7], [0.06, 2.8]], 12), BRASS, x, Y0 + 0.75, -28.4); lampIn(x, Y0 + 0.75 + 2.82, -28.4); circ(x, -28.4, 0.45); });
    // the courtiers' seats in the aisles and urns of lotus at the pillars
    [-1, 1].forEach(function (k) { gaddi(b, Math.min(k * 8.2, k * 10.6), Math.max(k * 8.2, k * 10.6), -26.2, -17.0, Y0, k < 0 ? SILKR : SILKB, k < 0 ? 'w' : 'e'); col(Math.min(k * 8.2, k * 10.6), Math.max(k * 8.2, k * 10.6), -26.2, -17.0); });
    PZ.forEach(function (pz) { [-5.4, 5.4].forEach(function (x) { b.add(LG.lathe([[0.2, 0], [0.34, 0.15], [0.38, 0.45], [0.22, 0.7], [0.3, 0.78]], 14), BRASS, x, Y0, pz); for (var f = 0; f < 7; f++) b.add(f % 2 ? LG.marigold() : LG.bloom(), f % 2 ? { c: 0xff8a10, r: 0.8 } : { c: 0xff6a9a, r: 0.7 }, x + Math.cos(f * 0.9) * 0.17 * (f ? 1 : 0), Y0 + 0.8 + (f ? r() * 0.05 : 0.1), pz + Math.sin(f * 0.9) * 0.17 * (f ? 1 : 0), Math.sin(f * 0.9) * 0.5, 0, -Math.cos(f * 0.9) * 0.5, 0.12, 0.12, 0.12); }); });
    // the musicians' gallery: instruments laid out above the door
    b.add(LG.cyl(0.24, 0.24, 0.8, 14), TEAK, -6, Y1 + 0.3, -7.6, 0, 0, PI / 2); b.add(LG.cyl(0.05, 0.06, 1.6, 8), TEAK, 4.5, Y1 + 0.4, -7.6, 0, 0, PI / 2); b.add(new THREE.SphereGeometry(0.28, 12, 8), TEAK, 3.7, Y1 + 0.3, -7.6); gaddi(b, -9, 9, -8.6, -7.0, Y1, SILKR, 's');
    lampIn(-10.5, Y1 + 1.3, -7.6); lampIn(10.5, Y1 + 1.3, -7.6);
    room(-11.7, 11.7, -31.4, -6.6, Y0 - 0.3, CY, 'Darbar hall');
  }
  /* the Simhasana: lion-footed gold throne, red silk, a flaming halo, a peacock fan, the royal parasol and two chauris */
  function simhasana(b, x, y, z) {
    box(b, GOLD, x - 1.35, x + 1.35, y, y + 0.55, z - 0.8, z + 0.8);
    [[-1.15, 0.6], [1.15, 0.6], [-1.15, -0.6], [1.15, -0.6]].forEach(function (q) { b.add(new THREE.SphereGeometry(0.2, 12, 8), GOLD, x + q[0], y + 0.12, z + q[1]); b.add(LG.cyl(0.12, 0.16, 0.4, 10), GOLD, x + q[0], y + 0.35, z + q[1]); });
    box(b, SILKR, x - 1.15, x + 1.15, y + 0.55, y + 0.8, z - 0.7, z + 0.7);
    [-1, 1].forEach(function (k) {
      box(b, GOLD, x + k * 1.22 - 0.13, x + k * 1.22 + 0.13, y + 0.55, y + 1.15, z - 0.7, z + 0.55);
      b.add(new THREE.SphereGeometry(0.2, 12, 10), GOLD, x + k * 1.22, y + 1.28, z + 0.62);
      b.add(new THREE.TorusGeometry(0.2, 0.07, 6, 14), GOLD, x + k * 1.22, y + 1.28, z + 0.55);
      b.add(LG.cyl(0.22, 0.22, 1.2, 12), SILKR, x + k * 0.95, y + 0.98, z - 0.05, PI / 2, 0, 0);
    });
    box(b, GOLD, x - 1.15, x + 1.15, y + 0.55, y + 2.6, z - 0.85, z - 0.62);
    box(b, SILKR, x - 0.85, x + 0.85, y + 0.85, y + 2.3, z - 0.62, z - 0.6);
    // the prabhavali: a halo of gold flames round the back
    b.add(new THREE.TorusGeometry(1.35, 0.08, 8, 32, PI), GOLD, x, y + 2.2, z - 0.74);
    for (var i = 0; i < 13; i++) { var a = PI * i / 12; b.add(new THREE.ConeGeometry(0.08, 0.36, 4), GOLD, x + Math.cos(a) * 1.5, y + 2.2 + Math.sin(a) * 1.5, z - 0.74, 0, 0, a - PI / 2); }
    for (i = 0; i < 15; i++) {
      var pa = PI * (0.08 + 0.84 * i / 14), pr = 1.0 + (i % 2) * 0.18, ex = Math.cos(pa) * pr, ey = Math.sin(pa) * pr;
      b.add(LG.tube([[x, y + 2.5, z - 0.76], [x + ex * 0.5, y + 2.5 + ey * 0.55, z - 0.78], [x + ex, y + 2.5 + ey, z - 0.8]], function (t) { return 0.05 * (1 - t * 0.5); }, 6, 5), GOLD);
      b.add(new THREE.SphereGeometry(0.1, 10, 8), gem(i % 3 ? 0x0a7a8a : 0x1a3aa0), x + ex, y + 2.5 + ey, z - 0.78, 0, 0, 0, 1, 1.3, 0.5);
    }
    b.add(new THREE.SphereGeometry(0.22, 14, 10), gem(0xb01020), x, y + 2.75, z - 0.72);
    box(b, GOLD, x - 0.04, x + 0.04, y, y + 4.9, z - 1.1, z - 1.02);
    b.add(new THREE.ConeGeometry(1.9, 0.6, 24, 1, true), { c: 0xf6f0e4, s: S.SILK, r: 0.6 }, x, y + 5.1, z - 0.3);
    b.add(new THREE.TorusGeometry(1.88, 0.05, 6, 32), GOLD, x, y + 4.8, z - 0.3, PI / 2);
    for (i = 0; i < 32; i++) { var ca = i / 32 * PI * 2; b.add(new THREE.SphereGeometry(0.045, 6, 4), { c: 0xfff6ec, r: 0.25, m: 0.1 }, x + Math.cos(ca) * 1.88, y + 4.68, z - 0.3 + Math.sin(ca) * 1.88); }
    A.kalasha(b, x, y + 5.38, z - 0.3, 0.2);
    [-1, 1].forEach(function (k) { box(b, GOLD, x + k * 1.9 - 0.03, x + k * 1.9 + 0.03, y, y + 2.2, z - 0.1, z - 0.04); b.add(new THREE.ConeGeometry(0.16, 0.8, 10), { c: 0xfbf6ee, s: S.HAIR, r: 0.8 }, x + k * 1.9, y + 2.55, z - 0.07, PI, 0, 0); });
    box(b, GOLD, x - 0.5, x + 0.5, y, y + 0.22, z + 0.9, z + 1.4); box(b, SILKR, x - 0.42, x + 0.42, y + 0.22, y + 0.28, z + 0.95, z + 1.35);
  }

  /* ---------------------------------------------------------------- west ground: the dining hall and the library (with the secret stair) */
  function westGround(ctx) {
    var b = ctx.Z.west, CY = Y1 - 0.42, r = ctx.r;
    box(b, CREAM, -33.4, -12.3, CY, Y1 - 0.4, -31.4, -6.6);
    // dining hall lx -33.4..-12.3, lz -19.7..-6.6: red-oxide floor, two rows of places at low tables, the king's seat at the head
    slabs(b, -33.4, -12.3, -19.7, -6.6, Y0, { c: 0xa85a40, s: S.SANDSTONE, r: 0.34 }, { c: 0x7e3a2a, s: S.SANDSTONE, r: 0.34 }, 1.4);
    for (var i = 0; i < 7; i++) { var px = -29.2 + i * 2.1; placeSetting(b, px, Y0, -17.6, 0); placeSetting(b, px, Y0, -8.8, PI); }
    col(-30.0, -15.6, -18.0, -15.9); col(-30.0, -15.6, -10.5, -8.4);
    box(b, GOLD, -33.0, -32.0, Y0, Y0 + 0.24, -13.8, -12.6); box(b, SILKR, -32.95, -32.05, Y0 + 0.24, Y0 + 0.28, -13.75, -12.65); placeSetting(b, -31.4, Y0, -13.2, PI / 2);
    rangoli(b, -22, Y0, -13.2, 1.55);
    // a serving sideboard with copper and brass vessels
    box(b, TEAK, -33.3, -32.6, Y0, Y0 + 0.9, -19.0, -15.0); for (i = 0; i < 5; i++) b.add(LG.lathe([[0.05, 0], [0.2, 0.08], [0.22, 0.25], [0.12, 0.4], [0.14, 0.45]], 12), i % 2 ? COPPER : BRASS, -32.95, Y0 + 0.9, -18.6 + i * 0.8); col(-33.4, -32.5, -19.0, -15.0);
    chandelier(b, -26.5, CY, Y0 + 3.6, -13.2, 0.6, 2); chandelier(b, -18.5, CY, Y0 + 3.6, -13.2, 0.6, 2);
    coffers(b, -33.4, -12.3, -19.7, -6.6, CY - 0.02, 6, 4);
    room(-33.4, -12.3, -19.7, -6.6, Y0 - 0.3, CY, 'royal dining hall');
    // the library lx -33.4..-12.3, lz -28.6..-20.3 (the hidden passage runs behind its back shelves)
    slabs(b, -33.4, -12.3, -28.6, -20.3, Y0, { c: 0x9a6a3a, s: S.WOOD, r: 0.5 }, { c: 0x7a4a2a, s: S.WOOD, r: 0.5 }, 1.0);
    coffers(b, -33.4, -12.3, -31.4, -20.3, CY - 0.02, 6, 3);
    // the partition that hides the passage, faced with shelves; one shelf is a door
    wall(b, TEAK, 'x', -33.4, -19.4, -28.8, -28.6, Y0, CY, [{ a: -21.6, b: -19.6, y0: Y0, y1: Y0 + 3.0 }], BG);
    wall(b, TEAK, 'z', -31.4, -28.6, -19.4, -19.2, Y0, CY, [], BG);
    bookcase(b, 'x', -33.3, -21.7, -28.6, 1, Y0, 3.0, r);
    bookcase(b, 'z', -27.6, -20.6, -33.37, 1, Y0, 3.0, r);
    bookcase(b, 'z', -28.4, -20.6, -12.33, -1, Y0, 3.0, r);
    door('x', -21.6, -19.6, -28.7, Y0, 3.0, BG, { swing: 1, auto: false, book: true, label: 'Pull the red-bound manuscript', msg: 'A shelf swings back: a stair leads down into the dark' });
    // reading platforms with low desks and book-rests, an armillary sphere, scrolls in baskets
    [[-29.5, -24.5], [-24.5, -24.5]].forEach(function (q) { gaddi(b, q[0] - 1.6, q[0] + 1.6, q[1] - 1.2, q[1] + 1.2, Y0, SILKG, 'n'); rehal(b, q[0] - 0.6, Y0 + 0.34, q[1] + 0.3, 0); rehal(b, q[0] + 0.7, Y0 + 0.34, q[1] + 0.3, 0); col(q[0] - 1.6, q[0] + 1.6, q[1] - 1.2, q[1] + 1.2); });
    armillary(b, -15.5, Y0, -24.5); circ(-15.5, -24.5, 0.45);
    [[-18.2, -22.0], [-18.8, -26.8]].forEach(function (q) { b.add(LG.lathe([[0.25, 0], [0.32, 0.4], [0.3, 0.5]], 12), STRAW, q[0], Y0, q[1]); for (var k = 0; k < 6; k++) b.add(LG.cyl(0.04, 0.04, 0.8, 6), PALM, q[0] + (k % 3 - 1) * 0.1, Y0 + 0.6, q[1] + (k < 3 ? -0.06 : 0.06), 0.15 * (k - 3), 0, 0); circ(q[0], q[1], 0.4); });
    samai(b, -32.4, Y0, -21.0); samai(b, -13.2, Y0, -21.0); chandelier(b, -27, CY, Y0 + 3.4, -24.4, 0.5, 2); chandelier(b, -18, CY, Y0 + 3.4, -24.4, 0.5, 2);
    room(-33.4, -12.3, -28.6, -20.3, Y0 - 0.3, CY, 'royal library');
    // the hidden passage and the secret stair (down to the tunnel and the dungeon)
    box(b, SOOT, -33.4, -19.4, CY - 0.02, CY, -31.4, -28.8);
    box(b, GRAN, -21.6, -19.4, Y0, Y0 + 0.02, -31.4, -28.8);
    stairs(b, GRAN, 'x', -31.8, -21.6, -31.4, -28.8, YC, Y0, false, YC - 0.3);
    ramp('x', -31.8, -21.6, -31.4, -28.8, YC, Y0, false, true);
    lampIn(-20.2, Y0 + 2.2, -31.2);
    room(-33.4, -19.4, -31.4, -28.8, YC - 0.3, CY, 'hidden passage');
  }

  /* ---------------------------------------------------------------- east ground: the council chamber and the treasury */
  function eastGround(ctx) {
    var b = ctx.Z.east, CY = Y1 - 0.42, r = ctx.r;
    box(b, CREAM, 12.3, 33.4, CY, Y1 - 0.4, -31.4, -6.6);
    // council lx 12.3..33.4, lz -19.7..-6.6
    slabs(b, 12.3, 33.4, -19.7, -6.6, Y0, MARB, MARBR, 1.4);
    rug(b, 14.0, 31.6, -18.6, -8.0, Y0, 0x3a1a0a, 0x8a5a1a);
    box(b, TEAK, 19.0, 25.0, Y0, Y0 + 0.45, -15.0, -11.6); box(b, { c: 0xd8c08a, s: S.SILK, r: 0.9 }, 19.1, 24.9, Y0 + 0.45, Y0 + 0.47, -14.9, -11.7);
    [[20.2, -13.9, 0x3a7a3a], [22.1, -12.8, 0x2a6a8a], [23.6, -14.0, 0x8a6a3a], [21.0, -12.3, 0x6a8a4a]].forEach(function (q) { b.add(LG.cyl(0.5, 0.55, 0.01, 7), { c: q[2], s: S.SILK, r: 0.9 }, q[0], Y0 + 0.48, q[1]); });
    b.add(LG.tube([[19.3, Y0 + 0.485, -12.0], [21.1, Y0 + 0.485, -13.2], [22.8, Y0 + 0.485, -12.5], [24.6, Y0 + 0.485, -14.4]], 0.03, 20, 4), { c: 0x2a5aa0, r: 0.4 });
    col(19.0, 25.0, -15.0, -11.6);
    gaddi(b, 15.0, 17.6, -17.4, -9.2, Y0, SILKR, 'w'); gaddi(b, 26.4, 29.0, -17.4, -9.2, Y0, SILKB, 'e'); col(15.0, 17.6, -17.4, -9.2); col(26.4, 29.0, -17.4, -9.2);
    // the king's council seat at the head, a painted cloth map of the realm on the wall
    box(b, GOLD, 21.0, 23.0, Y0, Y0 + 0.5, -19.2, -17.8); box(b, SILKR, 21.1, 22.9, Y0 + 0.5, Y0 + 0.6, -19.1, -17.9); box(b, GOLD, 21.0, 23.0, Y0 + 0.5, Y0 + 1.8, -19.25, -19.05); col(21.0, 23.0, -19.4, -17.8);
    box(b, { c: 0xe8d8a8, s: S.SILK, r: 0.9 }, 33.33, 33.36, Y0 + 1.6, Y0 + 4.6, -17.0, -10.0);
    for (var i = 0; i < 9; i++) box(b, { c: [0x3a7a3a, 0x2a6a8a, 0x8a6a3a][i % 3], s: S.SILK, r: 0.9 }, 33.32, 33.33, Y0 + 2.0 + r() * 2.2, Y0 + 2.4 + r() * 2.2, -16.5 + r() * 5.5, -15.8 + r() * 5.5);
    weaponRack(b, 'z', -12.2, -7.7, 12.36, 1, Y0); // on the council's own wall, clear of the curtained doorway
    chandelier(b, 22, CY, Y0 + 3.6, -13.2, 0.7, 3);
    coffers(b, 12.3, 33.4, -19.7, -6.6, CY - 0.02, 6, 4);
    room(12.3, 33.4, -19.7, -6.6, Y0 - 0.3, CY, 'council chamber');
    // the treasury lx 12.3..33.4, lz -31.4..-20.3: chests and shelves of tribute, the stair down to the vault
    slabs(b, 12.3, 33.4, -31.4, -20.3, Y0, GRAN, GRAND, 1.4);
    coffers(b, 12.3, 33.4, -31.4, -20.3, CY - 0.02, 6, 3, { c: 0x2a2420, s: S.WOOD, r: 0.6 });
    for (i = 0; i < 4; i++) chest(b, 14.4 + i * 3.4, Y0, -30.4, 0); col(13.6, 25.4, -30.9, -29.9);
    box(b, TEAK, 12.4, 13.0, Y0, Y0 + 3.0, -28.6, -21.4); for (i = 0; i < 4; i++) { box(b, TEAK, 12.4, 13.4, Y0 + 0.6 + i * 0.7, Y0 + 0.65 + i * 0.7, -28.6, -21.4); for (var j = 0; j < 6; j++) b.add(LG.lathe([[0.06, 0], [0.16, 0.08], [0.18, 0.25], [0.08, 0.38]], 10), j % 2 ? GOLD : SILVER, 12.9, Y0 + 0.65 + i * 0.7, -28 + j * 1.1); } col(12.3, 13.5, -28.6, -21.4);
    // the vault stair: a stone balustrade round the opening
    rail(b, 'z', -31.0, -22.2, 29.2, Y0, 1.0, GRAN); col(29.0, 29.4, -31.0, -22.2);
    stairs(b, GRAN, 'z', -31.0, -20.8, 29.4, 32.4, YC, Y0, false, YC - 0.3);
    ramp('z', -31.0, -20.8, 29.4, 32.4, YC, Y0, false, true);
    samai(b, 23.4, Y0, -21.0); samai(b, 14.0, Y0, -21.0); chandelier(b, 20, CY, Y0 + 3.4, -25.8, 0.5, 2);
    room(12.3, 33.4, -31.4, -20.3, Y0 - 0.3, CY, 'treasury');
  }

  /* ---------------------------------------------------------------- upper west: the king's dressing room and bedchamber */
  function upperWest(ctx) {
    var b = ctx.Z.upW, CY = Y2 - 0.5;
    coffers(b, -33.4, -12.3, -31.4, -6.6, CY - 0.02, 7, 8);
    // dressing room (front)
    slabs(b, -33.4, -12.3, -19.7, -6.6, Y1, MARB, MARBY, 1.4);
    rug(b, -30.0, -16.0, -17.6, -9.0, Y1, 0x1c2e6a, 0x8a1020);
    [-31.6, -29.2].forEach(function (x) { almirah(b, x, Y1, -19.2, 0, 2.0); }); col(-32.8, -28.0, -19.7, -18.7);
    almirah(b, -14.0, Y1, -19.2, 0, 2.0); col(-15.1, -12.9, -19.7, -18.7);
    clothStand(b, -32.6, Y1, -13.0, PI / 2, 0xf4ecd8, 0xc8801a); clothStand(b, -32.6, Y1, -9.6, PI / 2, 0x8a1a1a, 0xd8a040); col(-33.2, -32.0, -14.0, -8.6);
    mirror(b, -25.4, Y1, -18.9, 0); col(-26.0, -24.8, -19.3, -18.5);
    jewelTable(b, -22.0, Y1, -12.4); col(-22.7, -21.3, -12.9, -11.9);
    box(b, GOLD, -19.4, -18.0, Y1, Y1 + 0.45, -13.0, -11.8); box(b, SILKR, -19.3, -18.1, Y1 + 0.45, Y1 + 0.5, -12.9, -11.9); col(-19.4, -18.0, -13.0, -11.8);
    // the royal sword and bow on a stand
    box(b, ROSEW, -15.6, -13.4, Y1, Y1 + 0.9, -7.5, -7.0); b.add(LG.box(0.05, 1.1, 0.08), STEEL, -14.9, Y1 + 1.5, -7.2, 0, 0, 0.2); box(b, GOLD, -15.2, -14.6, Y1 + 0.92, Y1 + 0.98, -7.3, -7.1); col(-15.6, -13.4, -7.6, -6.9);
    samai(b, -32.6, Y1, -7.4); samai(b, -12.9, Y1, -16.0); chandelier(b, -23, CY - 0.3, Y1 + 3.4, -13.0, 0.6, 2);
    room(-33.4, -12.3, -19.7, -6.6, Y1 - 0.3, CY, "king's dressing room");
    // bedchamber (back): the four-poster, bedside tables, a swing, seating, the bath alcove behind a jali screen
    slabs(b, -33.4, -12.3, -31.4, -20.3, Y1, MARB, MARBR, 1.4);
    rug(b, -25.6, -13.0, -30.8, -21.0, Y1, 0x8a1020, 0x1c2e6a);
    bed(b, -18.6, Y1, -28.6, 0, { silk: SILKR, silk2: SILKY }); col(-20.1, -17.1, -30.4, -26.8);
    sideTable(b, -21.1, Y1, -30.4); sideTable(b, -16.1, Y1, -30.4); circ(-21.1, -30.4, 0.4); circ(-16.1, -30.4, 0.4);
    spot('palace.bed', -18.6, Y1, -25.8, 0);
    jhoola(b, -23.0, Y1, -22.6, CY, PI / 2); col(-23.6, -22.4, -24.0, -21.2);
    gaddi(b, -26.4, -24.6, -30.8, -26.0, Y1, SILKG, 'w'); col(-26.4, -24.6, -30.8, -26.0);
    chest(b, -13.4, Y1, -23.0, -PI / 2); col(-13.9, -12.3, -23.7, -22.3);
    almirah(b, -13.0, Y1, -26.0, -PI / 2, 1.8); col(-13.4, -12.3, -27.0, -25.0);
    // the bath alcove (lx -33.4..-27): a jali screen with an opening, a sunken marble bath, water pots, a bench
    jali(b, CARV, 'z', -31.4, -24.6, Y1, Y1 + 3.2, -27.0, 0.1); jali(b, CARV, 'z', -22.8, -20.3, Y1, Y1 + 3.2, -27.0, 0.1);
    box(b, CARV, -27.1, -26.9, Y1 + 3.2, CY, -31.4, -20.3); col(-27.1, -26.9, -31.4, -24.6); col(-27.1, -26.9, -22.8, -20.3);
    box(b, MARB, -32.6, -28.2, Y1, Y1 + 0.5, -30.4, -26.2); box(b, { c: 0x6ab0b8, m: 0.2, r: 0.04 }, -32.3, -28.5, Y1 + 0.38, Y1 + 0.44, -30.1, -26.5); col(-32.6, -28.2, -30.4, -26.2);
    for (var i = 0; i < 3; i++) b.add(LG.lathe([[0.05, 0], [0.2, 0.08], [0.24, 0.25], [0.12, 0.42], [0.14, 0.48]], 12), COPPER, -32.6 + i * 0.6, Y1, -24.4);
    box(b, TEAK, -32.8, -30.2, Y1, Y1 + 0.45, -22.0, -21.0); box(b, COTTON, -32.7, -30.3, Y1 + 0.45, Y1 + 0.5, -21.9, -21.1); col(-32.8, -30.2, -22.0, -21.0);
    lampIn(-30.4, Y1 + 2.0, -31.2);
    samai(b, -27.6, Y1, -30.8); chandelier(b, -19.0, CY - 0.3, Y1 + 3.5, -24.0, 0.6, 2);
    room(-33.4, -12.3, -31.4, -20.3, Y1 - 0.3, CY, "king's bedchamber");
  }

  /* ---------------------------------------------------------------- upper east: the queen's dressing room (and prayer corner) and bedchamber */
  function upperEast(ctx) {
    var b = ctx.Z.upE, CY = Y2 - 0.5;
    coffers(b, 12.3, 33.4, -31.4, -6.6, CY - 0.02, 7, 8, { c: 0x3a1a3a, s: S.WOOD, r: 0.6 });
    slabs(b, 12.3, 33.4, -19.7, -6.6, Y1, MARB, { c: 0x2a7a78, s: S.MARBLE, r: 0.25 }, 1.4);
    rug(b, 15.0, 27.0, -17.6, -9.0, Y1, 0x6a1a5a, 0xd8a040);
    // the sheesh wall: hundreds of little mirrors in gilded plaster
    for (var i = 0; i < 30; i++) for (var j = 0; j < 8; j++) { if ((i + j) % 2 || (i > 2 && i < 9)) continue; b.add(LG.box(0.18, 0.18, 0.02), { c: 0xe8eef4, m: 1, r: 0.06 }, 13.4 + i * 0.5, Y1 + 1.8 + j * 0.42, -19.66, 0, 0, PI / 4); }
    [[13.0, 14.6], [17.8, 28.4]].forEach(function (q) { box(b, GOLD, q[0], q[1], Y1 + 1.55, Y1 + 1.6, -19.7, -19.62); box(b, GOLD, q[0], q[1], Y1 + 5.0, Y1 + 5.05, -19.7, -19.62); });
    mirror(b, 22.2, Y1, -18.9, 0); col(21.6, 22.8, -19.3, -18.5);
    jewelTable(b, 19.5, Y1, -18.8); col(18.8, 20.2, -19.3, -18.3);
    clothStand(b, 14.0, Y1, -9.6, PI / 2, 0x8a1040, 0xffc040); clothStand(b, 14.0, Y1, -13.2, PI / 2, 0x2a4a9a, 0xe8c060); col(13.4, 14.6, -14.2, -8.6);
    almirah(b, 26.0, Y1, -19.2, 0, 2.0); col(24.9, 27.1, -19.7, -18.7);
    gaddi(b, 18.0, 24.0, -8.6, -7.0, Y1, SILKP, 's'); col(18.0, 24.0, -8.6, -7.0);
    // the prayer corner: a little carved mandapa with a gilded murti, lamps, flowers, a bell
    var px = 30.6, pz = -14.0;
    box(b, MARB, px - 1.8, px + 2.8, Y1, Y1 + 0.5, pz - 2.4, pz + 2.4); [[-1.5, -2.1], [2.5, -2.1], [-1.5, 2.1], [2.5, 2.1]].forEach(function (q) { pil(b, px + q[0], Y1 + 0.5, pz + q[1], 2.8, 0.12, MARB, true); });
    phamsana(b, px + 0.5, Y1 + 3.3, pz, 4.8, 4.8, 3, MARB);
    box(b, SILKR, px + 0.6, px + 2.6, Y1 + 0.5, Y1 + 0.9, pz - 0.8, pz + 0.8);
    b.add(LG.lathe([[0.3, 0], [0.38, 0.4], [0.24, 0.9], [0.3, 1.2], [0.14, 1.5], [0.18, 1.7], [0.0, 1.9]], 12), GOLD, px + 1.6, Y1 + 0.9, pz);
    b.add(new THREE.TorusGeometry(0.4, 0.06, 6, 20), MARI, px + 1.6, Y1 + 1.3, pz, 0, PI / 2, 0);
    samai(b, px + 0.2, Y1 + 0.5, pz - 1.4, 1.0); samai(b, px + 0.2, Y1 + 0.5, pz + 1.4, 1.0);
    col(px - 1.8, px + 2.8, pz - 2.4, pz + 2.4);
    spot('queen.shrine', px - 2.4, Y1, pz, -PI / 2);
    chandelier(b, 21, CY - 0.3, Y1 + 3.4, -13.0, 0.6, 2);
    room(12.3, 33.4, -19.7, -6.6, Y1 - 0.3, CY, "queen's dressing room");
    // the queen's bedchamber
    slabs(b, 12.3, 33.4, -31.4, -20.3, Y1, MARB, MARBR, 1.4);
    rug(b, 13.0, 25.6, -30.8, -21.0, Y1, 0x1c2e6a, 0xd8a040);
    bed(b, 18.6, Y1, -28.6, 0, { silk: SILKP, silk2: SILKY, drape: { c: 0xf0d8e0, s: S.SILK, r: 0.85 } }); col(17.1, 20.1, -30.4, -26.8);
    sideTable(b, 16.1, Y1, -30.4); sideTable(b, 21.1, Y1, -30.4); circ(16.1, -30.4, 0.4); circ(21.1, -30.4, 0.4);
    jhoola(b, 27.6, Y1, -23.2, CY, 0); col(26.2, 29.0, -23.8, -22.6);
    // a veena on its stand, a seat by the window, chests
    b.add(LG.cyl(0.05, 0.06, 1.6, 8), TEAK, 31.2, Y1 + 0.9, -28.0, 0, 0, PI / 2 - 0.25); b.add(new THREE.SphereGeometry(0.28, 12, 10), TEAK, 30.5, Y1 + 0.55, -28.0); b.add(new THREE.SphereGeometry(0.2, 12, 10), TEAK, 31.9, Y1 + 1.2, -28.0); circ(31.2, -28.0, 0.7);
    gaddi(b, 30.8, 33.2, -26.0, -21.0, Y1, SILKP, 'e'); col(30.8, 33.2, -26.0, -21.0);
    chest(b, 13.4, Y1, -23.0, PI / 2); col(12.3, 13.9, -23.7, -22.3);
    almirah(b, 13.0, Y1, -26.4, PI / 2, 1.8); col(12.3, 13.4, -27.4, -25.4);
    samai(b, 32.6, Y1, -30.8); chandelier(b, 19.0, CY - 0.3, Y1 + 3.5, -24.0, 0.6, 2);
    room(12.3, 33.4, -31.4, -20.3, Y1 - 0.3, CY, "queen's bedchamber");
  }

  /* ---------------------------------------------------------------- the back court: temple, pushkarini, cloisters, princes, bath house, guests */
  function backCourt(ctx) {
    var EX = ctx.EX, RF = ctx.RF, b = ctx.Z.back, r = ctx.r, CY = YD - 0.45, i;
    // the two side blocks (single storey) with doors onto the cloisters
    [[-39.5, -18, 'w'], [18, 39.4, 'e']].forEach(function (q) {
      var x0 = q[0], x1 = q[1], west = q[2] === 'w', dx = west ? x1 : x0;
      var doors = [{ a: -53.0, b: -50.6, y0: Y0, y1: Y0 + 3.4 }, { a: -41.6, b: -39.2, y0: Y0, y1: Y0 + 3.4 }], wins = [{ a: -56.0, b: -54.0, y0: Y0 + 1.2, y1: Y0 + 4.0 }, { a: -38.0, b: -36.0, y0: Y0 + 1.2, y1: Y0 + 4.0 }];
      var open = west ? { e: doors.concat(wins), s: [{ a: -30, b: -27, y0: Y0 + 1.2, y1: Y0 + 4.0 }] } : { w: doors.concat(wins), s: [{ a: 27, b: 30, y0: Y0 + 1.2, y1: Y0 + 4.0 }] };
      shell(EX, b, x0, x1, -57.4, -34, Y0, YD, SAND, LIME, open, BG);
      wins.forEach(function (o) { win(EX, 'z', o.a, o.b, o.y0, o.y1, dx + (west ? -0.3 : 0.3), west ? 1 : -1); });
      win(EX, 'x', west ? -30 : 27, west ? -27 : 30, Y0 + 1.2, Y0 + 4.0, -34.3, 1);
      doors.forEach(function (o) { doorway(EX, 'z', o.a, o.b, dx + (west ? -0.3 : 0.3), Y0, 3.4, 0.6, CARV); door('z', o.a, o.b, dx + (west ? -0.3 : 0.3), Y0, 3.4, BG, { swing: west ? 1 : -1 }); });
      wall(b, LIME, 'x', x0 + 0.6, x1 - 0.6, -46.3, -45.7, Y0, CY, [], BG);
      box(EX, SANDL, x0, x1, YD - 0.45, YD, -57.4, -34); eave(EX, x0, x1, -57.4, -34, YD, 1.3, CARV, west ? 'se' : 'sw');
      parapet(RF, 'x', x0 + 0.4, x1 - 0.4, -34.4, YD, 0.75);
      phamsana(RF, (x0 + x1) / 2, YD, -51.6, 13, 8.5, 5, CARV); phamsana(RF, (x0 + x1) / 2, YD, -40.0, 13, 8.5, 5, CARV);
      coffers(b, x0 + 0.6, x1 - 0.6, -57.4 + 0.6, -34.6, CY, 5, 6, west ? undefined : { c: 0x3a1a3a, s: S.WOOD, r: 0.6 });
    });
    // the princes' chamber (west, north): two smaller four-posters, a toy elephant and chaupar, a bow rack, a desk
    slabs(b, -38.9, -18.6, -56.8, -46.3, Y0, MARB, { c: 0x2a7a78, s: S.MARBLE, r: 0.25 }, 1.3);
    rug(b, -34, -23, -55.8, -47.4, Y0, 0x0e5a3a, 0xd8a040);
    bed(b, -36.0, Y0, -54.2, PI / 2, { w: 2.2, l: 3.0, h: 3.0, silk: SILKG, silk2: SILKY }); col(-37.6, -34.4, -55.4, -53.0);
    bed(b, -36.0, Y0, -49.2, PI / 2, { w: 2.2, l: 3.0, h: 3.0, silk: SILKB, silk2: SILKY }); col(-37.6, -34.4, -50.4, -48.0);
    LG.put(b, 'horse', { c: 0xe8d8c0, r: 0.5, s: S.MARBLE, plain: true }, -27.0, Y0 + 0.5, -51.6, 0.6, 1.5); box(b, MARB, -27.45, -26.55, Y0, Y0 + 0.5, -52.05, -51.15); circ(-27.0, -51.6, 0.9);
    box(b, TEAK, -25.0, -23.4, Y0, Y0 + 0.3, -55.0, -53.4); box(b, { c: 0x8a1a14, s: S.SILK, r: 0.8 }, -24.95, -23.45, Y0 + 0.3, Y0 + 0.32, -54.95, -53.45); box(b, { c: 0xf0d060, s: S.SILK, r: 0.8 }, -24.95, -23.45, Y0 + 0.32, Y0 + 0.33, -54.28, -54.12); box(b, { c: 0xf0d060, s: S.SILK, r: 0.8 }, -24.28, -24.12, Y0 + 0.32, Y0 + 0.33, -54.95, -53.45); col(-25.0, -23.4, -55.0, -53.4);
    weaponRack(b, 'x', -31.5, -27.5, -56.83, 1, Y0);
    box(b, TEAK, -22.0, -19.4, Y0, Y0 + 0.4, -48.4, -47.2); rehal(b, -20.8, Y0 + 0.4, -47.8, 0); col(-22.0, -19.4, -48.4, -47.2);
    samai(b, -38.4, Y0, -46.9); chandelier(b, -28.6, CY - 0.3, Y0 + 3.3, -51.4, 0.5, 2);
    room(-38.9, -18.6, -56.8, -46.3, Y0 - 0.3, CY, "princes' chamber");
    // the bath house (west, south): a sunken pool among pillars, a massage platform, oil lamps, brass pots
    slabs(b, -38.9, -18.6, -45.7, -34.6, Y0, MARB, MARBY, 1.2);
    var bx0 = -33.4, bx1 = -24.6, bz0 = -43.6, bz1 = -36.4;
    [[bx0 - 0.5, bx1 + 0.5, bz0 - 0.5, bz0], [bx0 - 0.5, bx1 + 0.5, bz1, bz1 + 0.5], [bx0 - 0.5, bx0, bz0, bz1], [bx1, bx1 + 0.5, bz0, bz1]].forEach(function (q) { box(b, MARB, q[0], q[1], Y0 - 1.4, Y0 + 0.35, q[2], q[3]); });
    for (var s2 = 0; s2 < 2; s2++) { var ins = s2 * 0.5; [[bx0 + ins, bx1 - ins, bz0 + ins, bz0 + ins + 0.5], [bx0 + ins, bx1 - ins, bz1 - ins - 0.5, bz1 - ins]].forEach(function (q) { box(b, MARB, q[0], q[1], Y0 - 1.6, Y0 - 0.3 - s2 * 0.45, q[2], q[3]); }); }
    box(b, { c: 0x3a8a96, s: S.MARBLE, r: 0.2 }, bx0, bx1, Y0 - 1.7, Y0 - 1.5, bz0, bz1);
    ctx.water.push([bx0, bx1, bz0, bz1, Y0 - 0.45, 1.0]);
    col(bx0 - 0.5, bx1 + 0.5, bz0 - 0.5, bz1 + 0.5);
    [[bx0 - 1.2, bz0 - 1.2], [bx1 + 1.2, bz0 - 1.2], [bx0 - 1.2, bz1 + 1.2], [bx1 + 1.2, bz1 + 1.2]].forEach(function (q) { pil(b, q[0], Y0, q[1], CY - Y0, 0.26, MARB); circ(q[0], q[1], 0.38); });
    box(b, MARB, -22.8, -19.4, Y0, Y0 + 0.6, -44.8, -42.8); box(b, COTTON, -22.7, -19.5, Y0 + 0.6, Y0 + 0.66, -44.7, -42.9); col(-22.8, -19.4, -44.8, -42.8);
    for (i = 0; i < 4; i++) b.add(LG.lathe([[0.05, 0], [0.2, 0.08], [0.24, 0.25], [0.12, 0.42], [0.14, 0.48]], 12), i % 2 ? COPPER : BRASS, -38.2, Y0, -44.6 + i * 0.7);
    for (i = 0; i < 6; i++) { var la = i / 6 * PI * 2; lampIn(-29 + Math.cos(la) * 5.2, Y0 + 0.42, -40 + Math.sin(la) * 4.4); }
    room(-38.9, -18.6, -45.7, -34.6, Y0 - 0.3, CY, 'royal bath house');
    // the guest suites (east): each a four-poster, a seat, a chest, a washstand, lamps
    [[-56.8, -46.3, SILKB], [-45.7, -34.6, SILKG]].forEach(function (q, qi) {
      slabs(b, 18.6, 38.8, q[0], q[1], Y0, MARB, MARBR, 1.3);
      rug(b, 21.0, 34.0, q[0] + 0.8, q[1] - 0.8, Y0, qi ? 0x0e5a3a : 0x1c2e6a, 0xd8a040);
      var bz = (q[0] + q[1]) / 2;
      bed(b, 36.4, Y0, bz, -PI / 2, { silk: q[2], silk2: SILKY }); col(34.6, 38.3, bz - 1.5, bz + 1.5);
      sideTable(b, 37.8, Y0, bz - 2.2); sideTable(b, 37.8, Y0, bz + 2.2); circ(37.8, bz - 2.2, 0.4); circ(37.8, bz + 2.2, 0.4);
      gaddi(b, 22.0, 26.0, q[0] + 0.7, q[0] + 2.2, Y0, SILKR, 'n'); col(22.0, 26.0, q[0] + 0.7, q[0] + 2.2);
      chest(b, 29.0, Y0, q[0] + 1.2, 0); col(28.4, 29.6, q[0] + 0.7, q[0] + 1.7);
      box(b, TEAK, 30.6, 31.8, Y0, Y0 + 0.85, q[1] - 1.4, q[1] - 0.7); b.add(LG.lathe([[0.02, 0], [0.3, 0.05], [0.34, 0.15]], 16), COPPER, 31.2, Y0 + 0.85, q[1] - 1.05); col(30.6, 31.8, q[1] - 1.4, q[1] - 0.6);
      almirah(b, 26.0, Y0, q[1] - 0.95, PI, 1.8); col(25.0, 27.0, q[1] - 1.3, q[1] - 0.6);
      chandelier(b, 29, CY - 0.3, Y0 + 3.3, bz, 0.5, 2);
      room(18.6, 38.8, q[0], q[1], Y0 - 0.3, CY, 'guest suite');
    });
    // the cloisters along both blocks: pillars, beams, sloping eaves
    [-1, 1].forEach(function (k) {
      var px = k * 14.6;
      for (var pz = -55.4; pz <= -35.6; pz += 3.3) { pil(EX, px, Y0, pz, 4.2, 0.24, CARV); circ(px, pz, 0.36); }
      box(EX, CARV, Math.min(px, k * 18), Math.max(px, k * 18), Y0 + 4.2, Y0 + 4.6, -57.4, -34.6);
      eave(EX, Math.min(px, k * 18) + (k < 0 ? 0.5 : -0.5), Math.max(px, k * 18) + (k < 0 ? 0.5 : -0.5), -57.4, -34.6, Y0 + 4.85, 1.2, CARV, k < 0 ? 'e' : 'w');
      for (pz = -55; pz <= -36; pz += 4) lampOut(px - k * 0.35, Y0 + 1.6, pz);
    });
    // the palace temple at the head of the court: a jagati, a hollow sanctum with the Lingam, a shikhara, a pillared porch, Nandi
    var TZ = -52.6, W = 6.4, py = Y0 + 1.1, wallH = 4.8, F2 = new I.Frame(F.w(0, TZ)[0], F.w(0, TZ)[1], F.rot, GY), tb = LG.Builder();
    box(tb, CARV, -6.4, 6.4, Y0, py, -4.4, 9.6); box(tb, REDS, -6.6, 6.6, Y0 + 0.4, Y0 + 0.7, -4.6, 9.8);
    var flk = function (x0, x1, z0, z1, y) { flo(x0, x1, z0 + TZ, z1 + TZ, y); };
    flk(-6.4, 6.4, -4.4, 9.6, py);
    stairs(tb, CARV, 'z', 9.6, 11.4, -2.4, 2.4, Y0, py, true, Y0 - 0.2); ramp('z', 9.6 + TZ, 11.4 + TZ, -2.4, 2.4, Y0, py, true);
    // the jagati's other edges are too high to step: a low railing
    rail(tb, 'x', -6.4, -2.4, 9.4, py, 0.7, CARV); rail(tb, 'x', 2.4, 6.4, 9.4, py, 0.7, CARV); col(-6.4, -2.4, 9.2 + TZ, 9.6 + TZ); col(2.4, 6.4, 9.2 + TZ, 9.6 + TZ);
    col(-6.6, -6.2, -4.4 + TZ, 9.6 + TZ); col(6.2, 6.6, -4.4 + TZ, 9.6 + TZ);
    I.sanctum(ctx.scene, tb, F2, W, py, wallH, CARV, 'shiva', 'kula');
    box(tb, CARV, -W / 2 - 0.7, W / 2 + 0.7, py + wallH, py + wallH + 0.6, -W / 2 - 0.7, W / 2 + 0.7);
    shikhara(tb, 0, py + wallH + 0.6, 0, 11, W * 0.6, CARV, true);
    var mz = W / 2 + 2.6;
    [[-2.2, mz - 1.8], [2.2, mz - 1.8], [-2.2, mz + 1.8], [2.2, mz + 1.8]].forEach(function (q) { pil(tb, q[0], py, q[1], 3.6, 0.2, CARV); var wq = [q[0], q[1] + TZ]; circ(wq[0], wq[1], 0.3); });
    box(tb, CARV, -2.8, 2.8, py + 3.6, py + 4.0, mz - 2.4, mz + 2.4); phamsana(tb, 0, py + 4.0, mz, 5.2, 4.6, 4, CARV);
    [-1.2, 1.2].forEach(function (bx) { tb.add(LG.lathe([[0.02, 0], [0.24, 0.05], [0.2, 0.36], [0.1, 0.5], [0.02, 0.52]], 10), GOLD, bx, py + 3.0, mz + 1.6); });
    var nb = xf(tb, 0, py, mz + 0.6, PI); LG.nandi(nb, 0, 0, 0, 0.7); circ(0, mz + 0.6 + TZ, 0.65);   // Nandi kneels in the mandapa, gazing at the Lingam
    [-5.6, 5.6].forEach(function (x) { for (var q2 = 0; q2 < 6; q2++) { var wl = F2.w(x, -3.6 + q2 * 2.4); LG.lamps.push([wl[0], GY + py + 0.06, wl[1]]); } });
    A.place(ctx.scene, tb, F2.x, GY, F2.z, F.rot, LG.MAT.monument);
    var tl = new THREE.PointLight(0xffb060, 1.4, 12, 2); var tlp = F2.w(0, 0.8); tl.position.set(tlp[0], GY + py + 2.2, tlp[1]); ctx.scene.add(tl);
    // the tulsi vrindavan: the sacred basil in its carved planter
    EX.add(LG.lathe([[0.9, 0], [0.9, 0.3], [0.7, 0.4], [0.7, 1.2], [0.85, 1.3], [0.85, 1.45]], 4), CARV, 9.6, Y0, -46.0, 0, PI / 4, 0);
    bush(EX, 9.6, Y0 + 1.45, -46.0, 0.5, null, 0);
    circ(9.6, -46.0, 1.0); lampOut(9.6 + 0.6, Y0 + 1.5, -46.0 + 0.6);
    // the pushkarini: a stepped tank with a stone lotus at its heart
    var PX0 = -7, PX1 = 7, PZ0 = -39.4, PZ1 = -34.6, PZC = (PZ0 + PZ1) / 2;
    [[PX0 - 0.6, PX1 + 0.6, PZ0 - 0.6, PZ0], [PX0 - 0.6, PX1 + 0.6, PZ1, PZ1 + 0.6], [PX0 - 0.6, PX0, PZ0, PZ1], [PX1, PX1 + 0.6, PZ0, PZ1]].forEach(function (q) { box(EX, SANDL, q[0], q[1], Y0 - 2.4, Y0 + 0.5, q[2], q[3]); });
    for (s2 = 0; s2 < 4; s2++) { ins = s2 * 0.55; [[PX0 + ins, PX1 - ins, PZ0 + ins, PZ0 + ins + 0.55], [PX0 + ins, PX1 - ins, PZ1 - ins - 0.55, PZ1 - ins], [PX0 + ins, PX0 + ins + 0.55, PZ0 + ins, PZ1 - ins], [PX1 - ins - 0.55, PX1 - ins, PZ0 + ins, PZ1 - ins]].forEach(function (q) { box(EX, SAND, q[0], q[1], Y0 - 2.6, Y0 - 0.1 - s2 * 0.5, q[2], q[3]); }); }
    box(EX, SAND, PX0, PX1, Y0 - 2.8, Y0 - 2.6, PZ0, PZ1);
    ctx.water.push([PX0, PX1, PZ0, PZ1, Y0 - 0.85, 1.6]);
    EX.add(LG.lathe([[0.5, 0], [0.4, 1.4], [0.6, 1.8]], 12), SANDL, 0, Y0 - 2.6, PZC);
    for (i = 0; i < 12; i++) { var pa = i / 12 * PI * 2; EX.add(new THREE.SphereGeometry(0.5, 10, 6), MARB, Math.cos(pa) * 0.55, Y0 - 0.65, PZC + Math.sin(pa) * 0.55, 0, -pa, 0.7, 1.2, 0.35, 0.6); }
    EX.add(new THREE.SphereGeometry(0.2, 10, 8), GOLD, 0, Y0 - 0.25, PZC);
    for (i = 0; i < 14; i++) { var lx2 = PX0 + 2.6 + r() * (PX1 - PX0 - 5.2), lz2 = PZ0 + 2.4 + r() * (PZ1 - PZ0 - 4.8); EX.add(new THREE.CircleGeometry(0.3 + r() * 0.2, 14, 0.3, PI * 2 - 0.3).rotateX(-PI / 2), { c: 0x2e6a22, s: S.LEAF, r: 0.5 }, lx2, Y0 - 0.82, lz2, 0, r() * 6, 0); }
    col(PX0 - 0.6, PX1 + 0.6, PZ0 - 0.6, PZ1 + 0.6);
    for (i = 0; i < 14; i++) lampOut(PX0 - 0.3 + i * (PX1 - PX0 + 0.6) / 13, Y0 + 0.56, PZ1 + 0.3);
    for (i = 0; i < 14; i++) lampOut(PX0 - 0.3 + i * (PX1 - PX0 + 0.6) / 13, Y0 + 0.56, PZ0 - 0.3);
  }

  /* ---------------------------------------------------------------- the service wing (west): barracks, armoury, kitchen, stores, servants */
  function service(ctx) {
    var EX = ctx.EX, RF = ctx.RF, b = ctx.Z.serv, r = ctx.r, CY = YD - 0.45, X0 = -66, X1 = -44;
    var DZ = [[-10.0, -7.6], [-23.2, -20.8], [-36.2, -33.8], [-47.2, -44.8], [-55.0, -52.6]];
    var east = DZ.map(function (d) { return { a: d[0], b: d[1], y0: Y0, y1: Y0 + 3.4 }; });
    [[-14.6, -12.6], [-26.6, -24.6], [-30.8, -28.8], [-40.6, -38.6]].forEach(function (q) { east.push({ a: q[0], b: q[1], y0: Y0 + 1.4, y1: Y0 + 3.8, jali: true }); });
    shell(EX, b, X0, X1, -57.4, -2, Y0, YD, SAND, OCH, { e: east, s: [{ a: -62, b: -59.5, y0: Y0 + 1.4, y1: Y0 + 3.8 }, { a: -50.5, b: -48, y0: Y0 + 1.4, y1: Y0 + 3.8 }] }, BG);
    east.forEach(function (o) { if (o.jali) win(EX, 'z', o.a, o.b, o.y0, o.y1, X1 - 0.3, 1); else { doorway(EX, 'z', o.a, o.b, X1 - 0.3, Y0, 3.4, 0.6, CARV); curtain(b, 'z', o.a, o.b, X1 - 0.65, Y0, 3.4, [SAFF, SILKR, COTTON, COTTON, SILKB][east.indexOf(o)]); EX.add(LG.box(1.0, 0.1, o.b - o.a + 1.2), CARV, X1 + 0.5, Y0 + 3.9, (o.a + o.b) / 2, 0, 0, -0.38); } });
    win(EX, 'x', -62, -59.5, Y0 + 1.4, Y0 + 3.8, -2.3, 1); win(EX, 'x', -50.5, -48, Y0 + 1.4, Y0 + 3.8, -2.3, 1);
    // partitions
    [[-16.3, -15.7, [-55.6, -53.2]], [-28.3, -27.7, [-50.2, -47.8]], [-42.3, -41.7, [-50.2, -47.8]], [-50.3, -49.7, [-50.2, -47.8]]].forEach(function (p) { wall(b, OCH, 'x', X0 + 0.6, X1 - 0.6, p[0], p[1], Y0, CY, [{ a: p[2][0], b: p[2][1], y0: Y0, y1: Y0 + 3.2 }], BG); });
    box(b, { c: 0x5a3a24, s: S.WOOD, r: 0.7 }, X0 + 0.6, X1 - 0.6, CY, CY + 0.05, -56.8, -2.6);
    for (var bz = -56; bz < -2.6; bz += 2.2) box(b, TEAK, X0 + 0.6, X1 - 0.6, CY - 0.25, CY, bz - 0.1, bz + 0.1);
    // the roof: a pitched roof of clay tiles on carved rafters
    box(EX, SANDL, X0, X1, YD - 0.45, YD, -57.4, -2);
    var hw = (X1 - X0) / 2 + 1.0, rise = 3.2, sl = Math.hypot(hw, rise), ang = Math.atan2(rise, hw);
    [-1, 1].forEach(function (k) { RF.add(LG.box(sl, 0.25, 57.4), TILE, (X0 + X1) / 2 + k * hw / 2, YD + rise / 2, -29.7, 0, 0, -k * ang); for (var t = 0; t < 14; t++) RF.add(LG.box(sl, 0.06, 0.12), { c: 0x7a3a22, s: S.TERRACOTTA, r: 0.8 }, (X0 + X1) / 2 + k * hw / 2, YD + rise / 2 + 0.15, -56.4 + t * 4.1, 0, 0, -k * ang); });
    RF.add(LG.cyl(0.22, 0.22, 57.6, 10), TILE, (X0 + X1) / 2, YD + rise + 0.05, -29.7, PI / 2, 0, 0);
    [-55.5, -29.7, -4].forEach(function (z) { A.kalasha(RF, (X0 + X1) / 2, YD + rise + 0.2, z, 0.4); });
    [-57.6, -1.8].forEach(function (z) { var gs = new THREE.Shape(); gs.moveTo(-hw + 0.9, 0); gs.lineTo(hw - 0.9, 0); gs.lineTo(0, rise - 0.25); gs.closePath(); RF.add(new THREE.ExtrudeGeometry(gs, { depth: 0.36, bevelEnabled: false }).translate(0, 0, -0.18), SANDL, (X0 + X1) / 2, YD, z); RF.add(new THREE.TorusGeometry(0.7, 0.12, 8, 28), CARV, (X0 + X1) / 2, YD + 1.25, z + (z < -30 ? -0.2 : 0.2)); RF.add(LG.cyl(0.66, 0.66, 0.06, 28).rotateX(PI / 2), SHADE, (X0 + X1) / 2, YD + 1.25, z + (z < -30 ? -0.18 : 0.18)); });
    // barracks (lz -15.7..-2.6): rope cots, spear racks, a water pot, the stair down to the dungeon
    slabs(b, X0 + 0.6, X1 - 0.6, -15.7, -2.6, Y0, { c: 0xa0603f, s: S.SANDSTONE, r: 0.6 }, { c: 0x8a4c32, s: S.SANDSTONE, r: 0.6 }, 1.6);
    for (var i = 0; i < 4; i++) { charpai(b, -58.6 + i * 3.0, Y0, -13.0, 0); col(-59.2 + i * 3.0, -58.0 + i * 3.0, -14.1, -11.9); }
    for (i = 0; i < 3; i++) { charpai(b, -56.6 + i * 3.0, Y0, -4.6, 0); col(-57.2 + i * 3.0, -56.0 + i * 3.0, -5.7, -3.5); }
    weaponRack(b, 'z', -15.0, -10.6, X1 - 0.63, -1, Y0);
    jar(b, -46.2, Y0, -4.0, 0.9); circ(-46.2, -4.0, 0.5);
    rail(b, 'z', -14.4, -2.6, -62.2, Y0, 1.0, TEAK); col(-62.4, -62.0, -14.4, -2.6);
    stairs(b, GRAN, 'z', -14.4, -4.2, -64.8, -62.4, YC, Y0, true, YC - 0.3); ramp('z', -14.4, -4.2, -64.8, -62.4, YC, Y0, true, true);
    samai(b, -46.0, Y0, -15.0); chandelier(b, -54.0, CY - 0.3, Y0 + 3.2, -9.0, 0.5, 2);
    spot('palace.barracks', -50.0, Y0, -9.0, PI / 2);
    room(X0 + 0.6, X1 - 0.6, -15.7, -2.6, Y0 - 0.3, CY, "guards' barracks");
    // armoury (lz -27.7..-16.3): racks on three walls, armour stands, a grinding wheel
    slabs(b, X0 + 0.6, X1 - 0.6, -27.7, -16.3, Y0, GRAN, GRAND, 1.6);
    weaponRack(b, 'z', -27.4, -16.6, X0 + 0.63, 1, Y0); weaponRack(b, 'x', X0 + 1, X1 - 1.2, -27.67, 1, Y0);
    for (i = 0; i < 4; i++) { armourStand(b, -60 + i * 3.4, Y0, -18.0, PI); circ(-60 + i * 3.4, -18.0, 0.4); }
    b.add(LG.cyl(0.6, 0.6, 0.16, 24), GRAN, -49.0, Y0 + 0.9, -24.0, 0, 0, PI / 2); box(b, TEAK, -49.4, -48.6, Y0, Y0 + 0.9, -24.6, -23.4); circ(-49.0, -24.0, 0.8);
    samai(b, -46.0, Y0, -17.0); chandelier(b, -55.0, CY - 0.3, Y0 + 3.2, -22.0, 0.5, 2);
    room(X0 + 0.6, X1 - 0.6, -27.7, -16.3, Y0 - 0.3, CY, 'armoury');
    // the royal kitchen (lz -41.7..-28.3): hearths against the west wall, cauldrons, grinding stones, spice shelves, firewood
    slabs(b, X0 + 0.6, X1 - 0.6, -41.7, -28.3, Y0, { c: 0x6a4a34, s: S.SANDSTONE, r: 0.8 }, { c: 0x5a3a28, s: S.SANDSTONE, r: 0.8 }, 1.4);
    hearth(b, -64.6, Y0, -37.0, PI / 2); hearth(b, -64.6, Y0, -32.2, PI / 2); col(X0 + 0.6, -64.0, -38.8, -30.4);
    lampIn(-63.8, Y0 + 0.4, -37.0); lampIn(-63.8, Y0 + 0.4, -32.2);
    b.add(LG.lathe([[0.1, 0], [0.7, 0.1], [0.8, 0.6], [0.7, 0.9], [0.75, 0.95]], 18), COPPER, -58.0, Y0, -36.0); circ(-58.0, -36.0, 0.85);
    box(b, TEAK, -56.0, -50.0, Y0, Y0 + 0.8, -32.6, -31.4); for (i = 0; i < 8; i++) b.add(new THREE.SphereGeometry(0.12 + r() * 0.08, 8, 6), { c: [0xffa020, 0xe83020, 0x80c040, 0xffe060, 0xa05020][i % 5], r: 0.6 }, -55.6 + i * 0.75, Y0 + 0.9, -32.0); col(-56.0, -50.0, -32.6, -31.4);
    box(b, GRAN, -54.0, -52.6, Y0, Y0 + 0.2, -39.6, -38.4); b.add(LG.cyl(0.08, 0.08, 1.0, 8), GRAN, -53.3, Y0 + 0.3, -39.0, 0, 0, PI / 2); circ(-53.3, -39.0, 0.7);
    for (i = 0; i < 3; i++) { box(b, TEAK, -48.0, -44.7, Y0 + 0.8 + i * 0.8, Y0 + 0.85 + i * 0.8, -41.4, -40.9); for (var j = 0; j < 6; j++) b.add(LG.lathe([[0.06, 0], [0.12, 0.06], [0.12, 0.22], [0.08, 0.26]], 8), [CLAY, BRASS, TERRA][j % 3], -47.6 + j * 0.55, Y0 + 0.85 + i * 0.8, -41.15); }
    col(-48.0, -44.7, -41.7, -40.8);
    for (i = 0; i < 12; i++) b.add(LG.cyl(0.08, 0.08, 1.4, 6), SANDW, -61.5 + (i % 4) * 0.18, Y0 + 0.1 + Math.floor(i / 4) * 0.16, -29.6, 0, 0, PI / 2); col(-62.4, -60.6, -30.2, -29.0);
    room(X0 + 0.6, X1 - 0.6, -41.7, -28.3, Y0 - 0.3, CY, 'royal kitchen');
    // the storerooms (lz -49.7..-42.3): great grain jars, sacks, oil pots
    slabs(b, X0 + 0.6, X1 - 0.6, -49.7, -42.3, Y0, TILE, TILE, 2);
    for (i = 0; i < 7; i++) { jar(b, -64.0 + i * 1.6, Y0, -48.6, 1.3, i % 2 ? TERRA : CLAY); circ(-64.0 + i * 1.6, -48.6, 0.62); }
    for (i = 0; i < 10; i++) { sack(b, -62 + (i % 5) * 1.0, Y0 + Math.floor(i / 5) * 0.55, -44.2, 1); } col(-62.6, -57.4, -44.8, -43.6);
    samai(b, -46.0, Y0, -43.0);
    room(X0 + 0.6, X1 - 0.6, -49.7, -42.3, Y0 - 0.3, CY, 'storerooms');
    // the servants' quarters (lz -56.8..-50.3): mats, little chests, a clothes line
    slabs(b, X0 + 0.6, X1 - 0.6, -56.8, -50.3, Y0, { c: 0x8a6a4a, s: S.SANDSTONE, r: 0.85 }, { c: 0x7a5a3a, s: S.SANDSTONE, r: 0.85 }, 1.6);
    for (i = 0; i < 4; i++) { box(b, STRAW, -64.6 + i * 3.2, -62.6 + i * 3.2, Y0, Y0 + 0.05, -56.4, -54.6); box(b, COTTON, -64.4 + i * 3.2, -63.6 + i * 3.2, Y0 + 0.05, Y0 + 0.18, -56.3, -55.9); chest(b, -63.6 + i * 3.2, Y0, -53.6, 0, SANDW); col(-64.2 + i * 3.2, -63.0 + i * 3.2, -54.0, -53.2); }
    box(b, { c: 0x6a5a3a, r: 0.9 }, X0 + 0.8, X1 - 1.0, Y0 + 2.4, Y0 + 2.42, -51.5, -51.48); for (i = 0; i < 6; i++) box(b, { c: [0xf0e6cc, 0xe8761a, 0x1c6a8a][i % 3], s: S.SILK, r: 0.9 }, -63 + i * 3, -62 + i * 3, Y0 + 1.5, Y0 + 2.4, -51.53, -51.45);
    samai(b, -46.0, Y0, -51.0);
    room(X0 + 0.6, X1 - 0.6, -56.8, -50.3, Y0 - 0.3, CY, "servants' quarters");
  }

  /* ---------------------------------------------------------------- below: the treasury vault, the tunnel, the dungeon */
  function cellars(ctx) {
    var b = ctx.Z.cellar, r = ctx.r, CT = Y0 - 0.45, G = GOLD;
    var cave = function (x0, x1, z0, z1, top, open) {
      shell(b, null, x0, x1, z0, z1, YC, top, GRAN, null, open || {}, BC, 0.5);
      box(b, GRAND, x0, x1, YC - 0.3, YC, z0, z1); box(b, GRAN, x0, x1, top, top + 0.06, z0, z1);
    };
    // the treasury vault lx 12.3..33.4, lz -31.4..-20.3
    cave(12.3, 33.4, -31.4, -20.3, CT);
    flo(12.8, 32.9, -30.9, -20.8, YC, null, true);
    for (var bz = -30; bz < -20.6; bz += 2.4) box(b, { c: 0x4a3a2a, s: S.WOOD, r: 0.6 }, 12.8, 32.9, CT - 0.3, CT, bz - 0.12, bz + 0.12);
    [[15.0, -29.6, 1.3], [16.4, -23.4, 0.9], [25.6, -29.4, 1.4], [26.0, -23.0, 1.0], [21.0, -30.0, 0.8]].forEach(function (h) {
      b.add(new THREE.SphereGeometry(h[2], 18, 8, 0, PI * 2, 0, PI / 2), { c: 0xffc04a, s: S.GOLD, m: 1, r: 0.3 }, h[0], YC, h[1], 0, 0, 0, 1, 0.45, 1);
      for (var k = 0; k < 20; k++) { var a = r() * PI * 2, d = h[2] * (0.9 + r() * 0.6); b.add(LG.cyl(0.05, 0.05, 0.012, 10), G, h[0] + Math.cos(a) * d, YC + 0.02, h[1] + Math.sin(a) * d, (r() - 0.5) * 0.4, 0, (r() - 0.5) * 0.4); }
      circ(h[0], h[1], h[2] * 0.8);
    });
    [[14.2, -26.6, 0.2], [24.0, -26.4, -0.15], [18.6, -30.6, 0]].forEach(function (c) {
      b.add(LG.box(1.4, 0.7, 0.9), TEAK, c[0], YC + 0.35, c[1], 0, c[2], 0); b.add(LG.box(1.44, 0.08, 0.94), BRASS, c[0], YC + 0.55, c[1], 0, c[2], 0);
      b.add(LG.box(1.4, 0.06, 0.9), TEAK, c[0], YC + 1.05, c[1] - 0.48, -1.2, c[2], 0);
      b.add(new THREE.SphereGeometry(0.62, 14, 6, 0, PI * 2, 0, PI / 2), { c: 0xffc04a, s: S.GOLD, m: 1, r: 0.3 }, c[0], YC + 0.62, c[1], 0, c[2], 0, 1, 0.32, 0.65);
      for (var k = 0; k < 10; k++) b.add(new THREE.OctahedronGeometry(0.06 + r() * 0.04, 0), gem([0xd01030, 0x10a050, 0x2040e0, 0xffffff][k % 4]), c[0] + (r() - 0.5) * 1.0, YC + 0.78 + r() * 0.1, c[1] + (r() - 0.5) * 0.5);
      circ(c[0], c[1], 0.8);
    });
    [[21.6, -22.6], [13.6, -21.6]].forEach(function (q) { for (var l = 0; l < 4; l++) for (var u = 0; u < 4 - l; u++) for (var v = 0; v < 2; v++) b.add(LG.box(0.3, 0.09, 0.14), G, q[0] - (3 - l) * 0.16 + u * 0.32, YC + 0.05 + l * 0.09, q[1] + v * 0.16, 0, (l % 2) * PI / 2, 0); circ(q[0], q[1], 0.7); });
    for (var i = 0; i < 3; i++) box(b, TEAK, 13.0, 27.2, YC + 1.0 + i * 0.9, YC + 1.06 + i * 0.9, -30.9, -30.4);
    for (i = 0; i < 3; i++) for (var j = 0; j < 9; j++) {
      var sx = 13.6 + j * 1.6, sy = YC + 1.06 + i * 0.9;
      if ((i + j) % 3 === 0) b.add(LG.lathe([[0.08, 0], [0.2, 0.1], [0.22, 0.3], [0.1, 0.5], [0.14, 0.62]], 12), G, sx, sy, -30.65);
      else if ((i + j) % 3 === 1) { b.add(new THREE.TorusGeometry(0.17, 0.04, 6, 16), G, sx, sy + 0.1, -30.65, PI / 2); for (var k = 0; k < 6; k++) { var a2 = k / 6 * PI * 2; b.add(new THREE.ConeGeometry(0.035, 0.18, 4), G, sx + Math.cos(a2) * 0.17, sy + 0.2, -30.65 + Math.sin(a2) * 0.17); } b.add(new THREE.OctahedronGeometry(0.05, 0), gem(0xd01030), sx, sy + 0.22, -30.5); }
      else { box(b, BRASS, sx - 0.25, sx + 0.25, sy, sy + 0.26, -30.85, -30.45); b.add(new THREE.OctahedronGeometry(0.05, 0), gem(0x10a050), sx, sy + 0.3, -30.65); }
    }
    col(13.0, 27.2, -30.9, -30.3);
    b.add(LG.lathe([[0.5, 0], [0.5, 0.15], [0.25, 0.3], [0.22, 1.0], [0.4, 1.1], [0.4, 1.2]], 12), MARB, 20.4, YC, -26.2);
    b.add(new THREE.OctahedronGeometry(0.22, 1), { c: 0x2a8aff, e: 1.6, r: 0.05, m: 0.1 }, 20.4, YC + 1.48, -26.2, 0, 0, 0, 1, 1.35, 1);
    circ(20.4, -26.2, 0.6);
    lampIn(20.4, YC + 2.8, -26.2); lampIn(13.2, YC + 2.2, -21.0); lampIn(28.2, YC + 2.2, -21.0);
    spot('treasury', 19.0, YC, -24.4, 0);
    room(12.3, 33.4, -31.4, -20.3, YC - 0.3, CT, 'treasury vault');
    // the tunnel from the library stair to the dungeon (lx -44.6..-31.8, lz -31.4..-28.8) and the walls of the stair shaft
    wall(b, GRAN, 'x', -44.6, -21.6, -31.9, -31.4, YC, CT, [], BC); wall(b, GRAN, 'x', -44.6, -21.6, -28.8, -28.3, YC, CT, [], BC);
    wall(b, GRAN, 'z', -31.4, -28.8, -21.6, -21.1, YC, Y0 - 0.4, [], false);
    box(b, GRAND, -44.6, -31.8, YC - 0.3, YC, -31.4, -28.8); box(b, GRAN, -44.6, -31.8, YC + 2.8, YC + 2.9, -31.4, -28.8);
    box(b, GRAN, -44.6, -31.8, YC + 2.9, CT, -31.4, -28.8);
    flo(-44.6, -31.8, -31.4, -28.8, YC, null, true);
    for (var tx = -43; tx < -32; tx += 3.2) { box(b, TEAK, tx - 0.12, tx + 0.12, YC, YC + 2.8, -31.4, -31.2); box(b, TEAK, tx - 0.12, tx + 0.12, YC, YC + 2.8, -29.0, -28.8); box(b, TEAK, tx - 0.12, tx + 0.12, YC + 2.6, YC + 2.8, -31.4, -28.8); }
    lampIn(-38.0, YC + 1.8, -31.2);
    room(-44.6, -31.8, -31.4, -28.8, YC - 0.3, YC + 2.8, 'secret tunnel');
    // the dungeon lx -65.4..-44.6, lz -34..-2.6: a corridor, barred cells, a guard room where the tunnel comes in
    var DX0 = -65.4, DX1 = -44.6, DZ0 = -34, DZ1 = -2.6;
    cave(DX0, DX1, DZ0, DZ1, CT, { e: [{ a: -31.4, b: -28.8, y0: YC, y1: YC + 2.8 }] });
    flo(DX0 + 0.5, DX1 - 0.5, DZ0 + 0.5, DZ1 - 0.5, YC, null, true);
    door('z', -31.4, -28.8, DX1 - 0.25, YC, 2.8, BC, { swing: -1, heavy: true });
    for (bz = DZ0 + 1.5; bz < DZ1; bz += 2.6) box(b, GRAND, DX0 + 0.5, DX1 - 0.5, CT - 0.35, CT, bz - 0.15, bz + 0.15);
    // west cells lx -64.9..-58, lz -33.5..-16 (three), bars at lx -58
    [[-33.5, -27.7], [-27.7, -21.9], [-21.9, -16.0]].forEach(function (c, ci) {
      wall(b, GRAN, 'x', DX0 + 0.5, -58.0, c[0] - 0.2, c[0] + 0.2, YC, CT, [], BC);
      if (ci === 2) { bars(b, 'z', c[0] + 0.3, c[1] - 2.2, -58.0, YC, YC + 2.8); col(-58.1, -57.9, c[0] + 0.3, c[1] - 2.2); var q = xf(b, -58.0, YC, c[1] - 2.2, -1.2); bars(q, 'x', 0, 1.8, 0, 0, 2.8); }
      else { bars(b, 'z', c[0] + 0.2, c[1], -58.0, YC, YC + 2.8); col(-58.1, -57.9, c[0], c[1]); }
      box(b, STRAW, DX0 + 0.7, DX0 + 2.4, YC, YC + 0.08, c[0] + 0.8, c[1] - 0.8);
      [0.9, 2.2].forEach(function (h) { b.add(new THREE.TorusGeometry(0.08, 0.02, 4, 8), IRON, DX0 + 0.55, YC + h, (c[0] + c[1]) / 2, 0, PI / 2, 0); });
      b.add(LG.lathe([[0.12, 0], [0.16, 0.2], [0.12, 0.3]], 8), CLAY, -59.0, YC, c[0] + 0.8);
    });
    wall(b, GRAN, 'x', DX0 + 0.5, -58.0, -16.2, -15.8, YC, CT, [], BC);
    // east cells lx -51.6..-45.1, lz -26..-6.2 (three), bars at lx -51.6
    [[-26.0, -19.4], [-19.4, -12.8], [-12.8, -6.2]].forEach(function (c) {
      wall(b, GRAN, 'x', -51.6, DX1 - 0.5, c[0] - 0.2, c[0] + 0.2, YC, CT, [], BC);
      bars(b, 'z', c[0] + 0.2, c[1], -51.6, YC, YC + 2.8); col(-51.7, -51.5, c[0], c[1]);
      box(b, STRAW, DX1 - 2.4, DX1 - 0.7, YC, YC + 0.08, c[0] + 0.8, c[1] - 0.8);
    });
    wall(b, GRAN, 'x', -51.6, DX1 - 0.5, -6.4, -6.0, YC, CT, [], BC);
    // the guard room (lx -51.6..-45.1, lz -33.5..-26): a table, keys, a stool, torches
    box(b, TEAK, -49.6, -47.6, YC, YC + 0.8, -32.6, -31.8); box(b, IRON, -48.9, -48.5, YC + 0.8, YC + 0.82, -32.3, -32.1); col(-49.6, -47.6, -32.6, -31.8);
    for (var k2 = 0; k2 < 4; k2++) b.add(new THREE.TorusGeometry(0.06, 0.012, 4, 10), IRON, -51.0 + k2 * 0.18, YC + 1.8, -33.45);
    [[-57.6, -30.0], [-52.0, -22.0], [-57.6, -14.0], [-52.0, -9.0], [-46.0, -27.0]].forEach(function (q) { box(b, IRON, q[0] - 0.05, q[0] + 0.05, YC + 1.7, YC + 2.0, q[1] - 0.05, q[1] + 0.05); lampIn(q[0], YC + 2.0, q[1]); });
    room(DX0 + 0.5, DX1 - 0.5, DZ0 + 0.5, DZ1 - 0.5, YC - 0.3, CT, 'dungeon');
  }

  /* ---------------------------------------------------------------- the lawn tufts on the forecourt lawns */
  function lawn(ctx, scene) {
    var gr = K.rng(77), pts = [];
    ctx.lawns.forEach(function (l) { var n = Math.round((l[1] - l[0]) * (l[3] - l[2]) * 5); for (var i = 0; i < n; i++) { var lx = l[0] + 0.3 + gr() * (l[1] - l[0] - 0.6), lz = l[2] + 0.3 + gr() * (l[3] - l[2] - 0.6); if (lx > -32.8 && lx < -21.2 && lz > 10.2 && lz < 19.8) continue; if (lx > 14.2 && lx < 33.8 && lz > 11.2 && lz < 27.8) continue; pts.push([lx, 0.44, lz, gr()]); } });
    // short photo turf: the same grass as the open land, cut low
    var t = LG.grassClump(), im = new THREE.InstancedMesh(t.g, t.mat, pts.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(pts.length * 3), 3);
    pts.forEach(function (p, i) { var s = 0.42 + p[3] * 0.2; q.setFromAxisAngle(new V3(0, 1, 0), p[3] * 40); m4.compose(new V3(p[0], p[1] - 0.03, p[2]), q, new V3(s * 0.8, s * 0.55, s * 0.8)); im.setMatrixAt(i, m4); c.setRGB(0.46 + p[3] * 0.14, 0.66 + p[3] * 0.12, 0.26); im.setColorAt(i, c); });
    im.position.set(F.x, GY, F.z); im.rotation.y = F.rot; im.receiveShadow = true; im.name = 'lawn'; scene.add(im);
  }

  /* ---------------------------------------------------------------- the people of the palace */
  function people(scene) {
    if (!LG.buildPerson) return;
    var guard = { gender: 'm', hero: false, armour: true, crown: 'turban', palette: { skin: 0x9a6440, silk: 0xf0e6cc, silk2: 0xc8801a, armour: 0xb8945a, gold: 0xd8a040 } };
    I.npc(scene, F, -3.4, -25.0, Y0, 0, guard, 'idle', 'bhala');
    var guardF = Object.assign({}, guard, { gender: 'f', crown: 'none' });
    I.npc(scene, F, 3.4, -25.0, Y0, 0, guardF, 'idle', 'bhala');
    I.npc(scene, F, -6.2, 1.2, Y0, 0, guardF, 'idle', 'bhala');
    I.npc(scene, F, 6.2, 1.2, Y0, 0, guard, 'idle', 'bhala');
    I.npc(scene, F, 2.6, -22.0, Y0, -0.5, { gender: 'm', hero: false, crown: 'turban', palette: { skin: 0xa06a42, silk: 0xf4ecd8, silk2: 0x8a1a1a, gold: 0xd8a040 }, cloth: 'long' }, 'talk', null, { name: 'Mahamantri Vidura', lines: ['The treasury is full.', 'Guests from the east are waiting for you.', 'Rule well, and all will be well.'] });
    I.npc(scene, F, -8.4, -15.6, Y0, PI / 2, { gender: 'm', hero: false, crown: 'none', palette: { skin: 0xb07a52, silk: 0x1c2e6a, silk2: 0xd8a040 }, cloth: 'long' }, 'talk', null, { name: 'A courtier', lines: ['Everyone sings of your victories.', 'Have you seen the new paintings in the hall?'] });
    I.npc(scene, F, 16.4, -16.8, Y0, PI * 0.25, { gender: 'm', hero: false, armour: true, crown: 'turban', palette: { skin: 0x8a5a3a, silk: 0x8a1a14, silk2: 0xd8a040, armour: 0x9a8a6a, gold: 0xd8a040 } }, 'talk', null, { name: 'Senapati Bhima', lines: ['The army is ready.', 'The rakshasas are getting bold. We should attack first.'] });
    I.npc(scene, F, 23.0, -27.6, YC, -PI * 0.7, { gender: 'm', hero: false, crown: 'none', palette: { skin: 0xa06a42, silk: 0xf0e6cc, silk2: 0x6a3a1a }, cloth: 'long' }, 'idle', null, { name: 'Kosadhyaksha, keeper of the treasury', lines: ['I count every coin. Twice.', 'New gold comes every year.'] });
    I.npc(scene, F, -14.8, -23.2, Y1, -PI / 2 - 0.4, { gender: 'f', hero: false, crown: 'none', palette: { skin: 0xb07a52, silk: 0xff8a1a, silk2: 0xd8a040 } }, 'idle', null, { name: 'Sakhi, a lady of the chamber', lines: ['Your room is ready.', 'The lamps are lit for the night.'] });
    I.npc(scene, F, -16.4, -22.2, Y0, PI * 0.8, { gender: 'm', hero: false, crown: 'none', palette: { skin: 0x9a6a48, silk: 0xf4ecd8, silk2: 0x2a5a2a }, cloth: 'long' }, 'idle', null, { name: 'Granthapala, keeper of the library', lines: ['Ten thousand books, all written by hand.', 'They say this library hides a secret.', 'The red book? Please do not pull it.'] });
    I.npc(scene, F, -55.0, -34.4, Y0, PI / 2, { gender: 'f', hero: false, crown: 'none', palette: { skin: 0x8a5a3a, silk: 0xe8761a, silk2: 0xc8102e } }, 'talk', null, { name: 'The royal cook', lines: ['Sweet kheer tonight!', 'Careful, the fire is hot.'] });
    I.npc(scene, F, -49.0, -9.0, Y0, PI / 2, { gender: 'm', hero: false, armour: true, crown: 'turban', palette: { skin: 0x8a5a3a, silk: 0x8a1a14, silk2: 0xd8a040, armour: 0x8a7a5a, gold: 0xd8a040 } }, 'idle', 'bhala', { name: 'Captain of the palace guard', lines: ['Every gate is guarded.', 'The dungeon stairs are behind me.'] });
    I.npc(scene, F, -48.0, -29.0, YC, PI, { gender: 'm', hero: false, crown: 'none', palette: { skin: 0x7a4a30, silk: 0x3a3028, silk2: 0x6a3a1a } }, 'idle', null, { name: 'The jailer', lines: ['Quiet tonight. Only rats.', 'That old tunnel goes up to the library.'] });
    I.npc(scene, F, 0, -43.6 + 1.0, Y0, PI, { gender: 'm', hero: false, crown: 'none', palette: { skin: 0xa06a42, silk: 0xff8a1a, silk2: 0xff7a10 }, cloth: 'long' }, 'pray', null, { name: 'The palace priest', lines: ['Om Namah Shivaya.', 'Light a lamp before every journey.'] });
    I.npc(scene, F, 26.0, -40.0, Y0, -PI / 2, { gender: 'm', hero: false, crown: 'turban', palette: { skin: 0xb07a52, silk: 0x0e5a3a, silk2: 0xd8a040 }, cloth: 'long' }, 'talk', null, { name: 'An envoy from Kalinga', lines: ['Thank you for the warm welcome.', 'My king sends elephants and pearls.'] });
  }
})();
