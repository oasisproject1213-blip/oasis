/* =====================================================================================
   SHATTERED EXPANSE · architecture. Every structure is built from shaped geometry: battered mud-brick walls with
   wobble and rounded parapets, extruded arches, lathe domes and columns, cloth awnings with real sag, carved
   glyph bands. Each settlement merges into a few draw calls.

   Settlements: Ashwell (oasis village), Qasr Meridan (walled trade city), Kettle Rest (caravanserai),
   Red Gully (corsair camp), Tarn Kesh (fortress on a mesa).
   Ruins: Ul-Varesh (the shattered city), the Sunken Colonnade, the Spire of Hours, the Star Terrace.
   Wonders: the Whispering Arch, Wyrm's Rest, the Mirage Well.

   SE.colliders  oriented boxes / circles the player and folk are pushed out of
   SE.spots      interaction points (wells, stalls, sunstones, echo stones, doors) filled in here, used by main.js
   ===================================================================================== */
(function () {
  'use strict';
  var SE = window.SE, K = OASIS.Kit, S = SE.S, PI = Math.PI, P = SE.PLACES;
  var noise = K.noise2;
  var V3 = THREE.Vector3;

  /* ---------------------------------------------------------------- colliders */
  var COL = SE.colliders = [];
  SE.addBox = function (x, z, w, d, ry, h, y0) { COL.push({ t: 'b', x: x, z: z, hw: w / 2, hd: d / 2, c: Math.cos(ry || 0), s: Math.sin(ry || 0), top: (y0 || 0) + (h || 6), y0: y0 || -50 }); };
  SE.addCircle = function (x, z, r, h, y0) { COL.push({ t: 'c', x: x, z: z, r: r, top: (y0 || 0) + (h || 6), y0: y0 || -50 }); };
  /* push a point (radius rad) out of every collider. Returns true if it hit something. */
  var grid = null;
  SE.indexColliders = function () {
    grid = new Map();
    COL.forEach(function (o, i) {
      var r = o.t === 'c' ? o.r : Math.sqrt(o.hw * o.hw + o.hd * o.hd);
      for (var gx = Math.floor((o.x - r) / 20); gx <= Math.floor((o.x + r) / 20); gx++) for (var gz = Math.floor((o.z - r) / 20); gz <= Math.floor((o.z + r) / 20); gz++) {
        var k = gx * 1000 + gz; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o);
      }
    });
  };
  SE.collide = function (p, rad, y) {
    if (!grid) return false;
    var list = grid.get(Math.floor(p.x / 20) * 1000 + Math.floor(p.z / 20)); if (!list) return false;
    var hit = false;
    for (var i = 0; i < list.length; i++) {
      var o = list[i]; if (y != null && (y > o.top - 0.2 || y < o.y0 - 2)) continue;
      if (o.t === 'c') {
        var dx = p.x - o.x, dz = p.z - o.z, d2 = dx * dx + dz * dz, rr = o.r + rad;
        if (d2 < rr * rr && d2 > 1e-6) { var d = Math.sqrt(d2), k2 = (rr - d) / d; p.x += dx * k2; p.z += dz * k2; hit = true; }
      } else {
        var lx = (p.x - o.x) * o.c - (p.z - o.z) * o.s, lz = (p.x - o.x) * o.s + (p.z - o.z) * o.c;
        var ex = o.hw + rad, ez = o.hd + rad;
        if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
          var px = ex - Math.abs(lx), pz = ez - Math.abs(lz);
          if (px < pz) lx = Math.sign(lx || 1) * ex; else lz = Math.sign(lz || 1) * ez;
          p.x = o.x + lx * o.c + lz * o.s; p.z = o.z - lx * o.s + lz * o.c; hit = true;
        }
      }
    }
    return hit;
  };
  /* the highest walkable top under a point (roofs, platforms, mesas use terrain) */
  SE.spots = [];

  /* ---------------------------------------------------------------- geometry helpers */
  function wobble(g, amt, seed, batter, h) {
    var p = g.attributes.position, v = new V3(); seed = seed || 0;
    for (var i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      var t = h ? (v.y / h + 0.5) : 0;
      var k = 1 - (batter || 0) * t;
      var n1 = noise(v.x * 0.7 + seed, v.y * 0.7 + v.z * 0.5) - 0.5, n2 = noise(v.z * 0.7 - seed, v.y * 0.9 + v.x * 0.3) - 0.5;
      p.setXYZ(i, v.x * k + n1 * amt, v.y + (noise(v.x * 0.5 + v.z * 0.5, seed) - 0.5) * amt * 0.6 * (t > 0.95 ? 1 : 0), v.z * k + n2 * amt);
    }
    g.computeVertexNormals(); return g;
  }
  /* hand-built block: battered walls, wobble, soft top edge */
  function block(w, h, d, o) {
    o = o || {};
    var g = new THREE.BoxGeometry(w, h, d, Math.max(1, Math.round(w / 1.4)), Math.max(1, Math.round(h / 1.4)), Math.max(1, Math.round(d / 1.4)));
    var p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {      // round the top edges
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (y > h / 2 - 0.01) { var ex = Math.abs(x) > w / 2 - 0.01, ez = Math.abs(z) > d / 2 - 0.01; if (ex || ez) p.setY(i, y - 0.08); }
    }
    wobble(g, o.wob == null ? 0.07 : o.wob, o.seed || w * 3.1 + d, o.batter == null ? 0.035 : o.batter, h);
    g.translate(0, h / 2, 0);
    return g;
  }
  function cyl(rt, rb, h, seg, open) { var g = new THREE.CylinderGeometry(rt, rb, h, seg || 12, Math.max(1, Math.round(h / 1.5)), !!open); g.translate(0, h / 2, 0); return g; }
  function lathe(pts, seg, phi) { var g = new THREE.LatheGeometry(pts.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), seg || 20, 0, phi || PI * 2); return g; }
  /* arched opening frame: outer rectangle minus a pointed or round arch */
  function archShape(w, h, ow, oh, pointed) {
    var s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.lineTo(-w / 2, 0);
    s.holes.push(archPath(ow, oh, pointed));
    return s;
  }
  function archPath(ow, oh, pointed) {
    var hole = new THREE.Path(), r = ow / 2, spring = oh - (pointed ? r * 1.25 : r);
    hole.moveTo(-r, 0); hole.lineTo(-r, spring);
    if (pointed) { hole.quadraticCurveTo(-r, spring + r * 0.95, 0, oh); hole.quadraticCurveTo(r, spring + r * 0.95, r, spring); }
    else hole.absarc(0, spring, r, PI, 0, true);
    hole.lineTo(r, 0); hole.lineTo(-r, 0);
    return hole;
  }
  function archSolid(ow, oh, pointed, depth) {
    var s = new THREE.Shape(archPath(ow, oh, pointed).getPoints(24));
    var g = new THREE.ExtrudeGeometry(s, { depth: depth, bevelEnabled: false, curveSegments: 16 }); g.translate(0, 0, -depth / 2); return g;
  }
  function extrude(shape, depth, bevel) {
    var g = new THREE.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: !!bevel, bevelThickness: bevel || 0, bevelSize: bevel || 0, bevelSegments: 2, curveSegments: 14 });
    g.translate(0, 0, -depth / 2); return g;
  }
  /* an arcade: a wall with n arches */
  function arcade(n, bay, h, archW, archH, depth, pointed) {
    var w = n * bay, s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.lineTo(-w / 2, 0);
    for (var i = 0; i < n; i++) { var hp = archPath(archW, archH, pointed), pts = hp.getPoints(20), cx = -w / 2 + bay * (i + 0.5); s.holes.push(new THREE.Path(pts.map(function (p) { return new THREE.Vector2(p.x + cx, p.y); }))); }
    return extrude(s, depth, 0.04);
  }
  /* rounded merlons along a line (parapet) */
  function merlons(len, size, gap) {
    var list = [], n = Math.max(1, Math.floor(len / (size + gap)));
    var s = new THREE.Shape(); s.moveTo(-size / 2, 0); s.lineTo(size / 2, 0); s.lineTo(size / 2, size * 0.8); s.quadraticCurveTo(size / 2, size * 1.35, 0, size * 1.5); s.quadraticCurveTo(-size / 2, size * 1.35, -size / 2, size * 0.8); s.lineTo(-size / 2, 0);
    for (var i = 0; i < n; i++) { var g = extrude(s, size * 0.5, 0.03); g.translate(-len / 2 + (i + 0.5) * len / n, 0, 0); list.push(g); }
    return list;
  }
  /* catenary cloth: a sagging, scalloped awning */
  function cloth(w, d, sag, scallops) {
    var g = new THREE.PlaneGeometry(w, d, Math.max(4, Math.round(w * 2)), Math.max(3, Math.round(d * 2))); g.rotateX(-PI / 2);
    var p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), z = p.getZ(i), u = x / w + 0.5, v = z / d + 0.5;
      var y = -sag * Math.sin(u * PI) * (0.4 + 0.6 * Math.sin(v * PI)) - v * d * 0.18;
      if (scallops && v > 0.98) y -= 0.12 * Math.abs(Math.sin(u * PI * scallops));
      p.setY(i, y + (noise(x * 2, z * 2) - 0.5) * 0.05);
    }
    g.computeVertexNormals(); return g;
  }
  function pot(seed) {
    var r = K.rng(seed), k = r();
    var prof = k < 0.33 ? [[0, 0], [0.18, 0.02], [0.3, 0.2], [0.34, 0.45], [0.26, 0.7], [0.12, 0.82], [0.13, 0.95], [0.16, 0.98], [0.0, 0.98]]
      : k < 0.66 ? [[0, 0], [0.12, 0.0], [0.26, 0.25], [0.28, 0.55], [0.18, 0.85], [0.1, 1.15], [0.14, 1.22], [0, 1.22]]
        : [[0, 0], [0.25, 0.0], [0.38, 0.15], [0.4, 0.32], [0.33, 0.42], [0.3, 0.46], [0, 0.46]];
    return lathe(prof, 14);
  }
  function sack() { var g = new THREE.SphereGeometry(0.35, 10, 8); var p = g.attributes.position; for (var i = 0; i < p.count; i++) { var y = p.getY(i); p.setY(i, y < 0 ? y * 0.6 : y * 1.2); p.setX(i, p.getX(i) * (1 + (y < -0.2 ? 0.25 : 0))); p.setZ(i, p.getZ(i) * (1 + (y < -0.2 ? 0.25 : 0))); } g.computeVertexNormals(); g.translate(0, 0.22, 0); return g; }
  function crate(s) { var g = new THREE.BoxGeometry(s, s * 0.8, s, 2, 2, 2); wobble(g, 0.02, s); g.translate(0, s * 0.4, 0); return g; }
  function column(h, r, broken, seed) {
    var pts = [[0, 0], [r * 1.45, 0], [r * 1.45, r * 0.35], [r * 1.25, r * 0.5], [r * 1.12, r * 0.7]];
    var shaftTop = broken ? h * broken : h - r * 1.2;
    for (var i = 0; i <= 10; i++) { var t = i / 10, y = r * 0.7 + (shaftTop - r * 0.7) * t; pts.push([r * (1 + 0.06 * Math.sin(t * PI) - 0.1 * t), y]); }
    if (!broken) pts.push([r * 1.3, h - r * 0.9], [r * 1.55, h - r * 0.5], [r * 1.6, h - r * 0.25], [r * 1.6, h], [0, h]); else pts.push([0, shaftTop]);
    var g = lathe(pts, 24), p = g.attributes.position;
    // flutes + broken top
    for (var k = 0; k < p.count; k++) {
      var x = p.getX(k), z = p.getZ(k), y = p.getY(k), a = Math.atan2(z, x), rad = Math.sqrt(x * x + z * z);
      if (y > r * 0.75 && y < shaftTop - 0.05) { var f = 1 - 0.05 * Math.pow(Math.abs(Math.cos(a * 8)), 0.5); p.setX(k, Math.cos(a) * rad * f); p.setZ(k, Math.sin(a) * rad * f); }
      if (broken && y >= shaftTop - 0.01) p.setY(k, y - noise(a * 2 + (seed || 0), 0.5) * r * 1.6 - (rad < 0.01 ? r * 0.5 : 0));
    }
    g.computeVertexNormals(); return g;
  }
  function dome(r, kind, seg) {
    var pts = [];
    if (kind === 'onion') { for (var i = 0; i <= 16; i++) { var t = i / 16, a = t * PI; var rr = r * (Math.sin(a * 0.92 + 0.12) * (1 + 0.18 * Math.sin(t * PI * 1.6)) * (1 - t * 0.15)); pts.push([Math.max(0.01, rr * (t > 0.85 ? (1 - t) * 6.6 : 1)), r * 1.35 * t]); } }
    else if (kind === 'ribbed') { for (var j = 0; j <= 12; j++) { var u = j / 12; pts.push([Math.max(0.01, r * Math.cos(u * PI / 2)), r * Math.sin(u * PI / 2) * 0.95]); } }
    else { for (var k = 0; k <= 12; k++) { var w = k / 12; pts.push([Math.max(0.01, r * Math.cos(w * PI / 2)), r * Math.sin(w * PI / 2) * 1.05]); } }
    var g = lathe(pts, seg || 28);
    if (kind === 'ribbed') { var p = g.attributes.position; for (var q = 0; q < p.count; q++) { var x = p.getX(q), z = p.getZ(q), a2 = Math.atan2(z, x), f = 1 + 0.035 * Math.abs(Math.sin(a2 * 8)); p.setX(q, x * f); p.setZ(q, z * f); } g.computeVertexNormals(); }
    return g;
  }
  function finial(h) { return lathe([[0, 0], [0.18, 0], [0.12, h * 0.25], [0.2, h * 0.4], [0.06, h * 0.55], [0.12, h * 0.7], [0.02, h], [0, h]], 10); }

  /* ---------------------------------------------------------------- a frame to place parts in building space */
  function Frame(items, x, y, z, ry) {
    var m = new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry || 0, 0)), new V3(1, 1, 1));
    var f = {
      x: x, y: y, z: z, ry: ry || 0,
      add: function (geo, lx, ly, lz, rx, rry, rz, color, surf, em) {
        var g = K.xf(geo, lx, ly, lz, rx, rry, rz); g.applyMatrix4(m);
        items.push({ geo: g, color: color, surf: surf, emissive: em || 0 });
        return f;
      },
      world: function (lx, lz) { var v = new V3(lx, 0, lz).applyMatrix4(m); return v; },
      box: function (lx, lz, w, d, h) { var v = f.world(lx, lz); SE.addBox(v.x, v.z, w, d, ry || 0, h || 6, y); }
    };
    return f;
  }
  SE.Frame = Frame;
  function groundMin(x, z, w, d, ry) { var c = Math.cos(ry), s = Math.sin(ry), m = 1e9; [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].forEach(function (k) { var lx = k[0] * w / 2, lz = k[1] * d / 2; m = Math.min(m, SE.ground(x + lx * c + lz * s, z - lx * s + lz * c)); }); return m; }

  var PLASTERS = [0xeadfca, 0xe6d2b4, 0xdcc09c, 0xe9d8c0, 0xd9b896, 0xe4c8a8, 0xd8ae92];
  var CLOTHS = [0xd89a2a, 0x2c4a8c, 0xa83232, 0x2a9a98, 0xe8dcc0, 0x7a3a7a, 0xc86a2a, 0x3a7a4a];
  var WOOD = 0x7a5a3e, DOOR = 0x5a3a26, DARK = 0x1a120c;

  /* ---------------------------------------------------------------- building types */
  /* house: one to three storeys of plastered mud brick, vigas, parapet, arched door, lattice windows,
     optional roof terrace stair, wind tower, awning, rooftop canopy */
  function house(items, x, z, ry, o) {
    o = o || {}; var r = K.rng(o.seed || (x * 7 + z * 13));
    var w = o.w || 5 + r() * 4, d = o.d || 5 + r() * 4, floors = o.floors || 1 + Math.floor(r() * 2.2), fh = 3.1;
    var y = groundMin(x, z, w, d, ry) - 0.25, f = Frame(items, x, y, z, ry), col = o.color || PLASTERS[Math.floor(r() * PLASTERS.length)];
    var H = floors * fh + 0.6;
    f.add(block(w, H, d, { seed: x + z }), 0, 0, 0, 0, 0, 0, col, S.PLASTER);
    // upper storey set back on some houses
    if (floors >= 2 && r() < 0.5) { var w2 = w * 0.6, d2 = d * 0.55; f.add(block(w2, fh, d2, { seed: x }), (r() - 0.5) * (w - w2) * 0.6, H - 0.1, -(d - d2) / 2 + 0.2, 0, 0, 0, col, S.PLASTER); merlons(w2, 0.5, 0.35).forEach(function (g) { f.add(g, 0, H + fh - 0.12, -(d - d2) / 2 + 0.2 + d2 / 2 - 0.15, 0, 0, 0, col, S.PLASTER); }); }
    // parapet
    [[0, d / 2 - 0.15, 0, w], [0, -d / 2 + 0.15, 0, w], [w / 2 - 0.15, 0, PI / 2, d], [-w / 2 + 0.15, 0, PI / 2, d]].forEach(function (s) {
      f.add(block(s[3], 0.45, 0.3, { wob: 0.03, batter: 0 }), s[0], H - 0.1, s[1], 0, s[2], 0, col, S.PLASTER);
      if (o.merlon !== false) merlons(s[3] - 0.4, 0.42, 0.42).forEach(function (g) { f.add(g, s[0], H + 0.3, s[1], 0, s[2], 0, col, S.PLASTER); });
    });
    // vigas (roof beams poking through the front and back walls)
    for (var vi = 0; vi < Math.floor(w / 1.1); vi++) { var vx = -w / 2 + 0.7 + vi * 1.1; if (vx > w / 2 - 0.5) break; [-1, 1].forEach(function (sd) { f.add(cyl(0.09, 0.1, 0.55, 7), vx, fh * floors - 0.35, sd * (d / 2 + 0.05), sd * PI / 2, 0, 0, WOOD, S.WOOD); }); }
    // door: arched frame + recessed planks + lintel shadow
    var dw = 1.3, dh = 2.3;
    f.add(extrude(archShape(dw + 0.6, dh + 0.5, dw, dh, o.pointed !== false), 0.25, 0.03), 0, 0, d / 2 + 0.05, 0, 0, 0, col, S.PLASTER);
    f.add(archSolid(dw, dh, o.pointed !== false, 0.08), 0, 0, d / 2 - 0.12, 0, 0, 0, o.door || DOOR, S.WOOD);
    f.add(new THREE.CylinderGeometry(0.04, 0.04, 0.08, 6), 0.35, 1.1, d / 2 - 0.05, PI / 2, 0, 0, 0xb08840, S.BRASS);
    // lattice windows
    for (var fl = 0; fl < floors; fl++) for (var wi = -1; wi <= 1; wi += 2) {
      if (fl === 0 && Math.abs(wi) < 2 && w < 6) continue;
      var wx = wi * w * 0.27, wy = fl * fh + 1.5 + (fl === 0 ? 0.2 : 0);
      if (fl === 0 && Math.abs(wx) < 1.2) continue;
      f.add(extrude(archShape(1.05, 1.5, 0.7, 1.2, true), 0.16, 0.02), wx, wy - 0.2, d / 2 + 0.04, 0, 0, 0, col, S.PLASTER);
      f.add(archSolid(0.7, 1.2, true, 0.05), wx, wy - 0.2, d / 2 - 0.06, 0, 0, 0, DARK, S.NONE);
      for (var lb = -2; lb <= 2; lb++) { f.add(new THREE.BoxGeometry(0.035, 1.05, 0.04), wx + lb * 0.13, wy + 0.32, d / 2 - 0.01, 0, 0, 0, WOOD, S.WOOD); f.add(new THREE.BoxGeometry(0.66, 0.035, 0.04), wx, wy - 0.05 + (lb + 2) * 0.22, d / 2 - 0.01, 0, 0, 0, WOOD, S.WOOD); }
      // side windows
      if (r() < 0.6) { f.add(archSolid(0.6, 1.0, true, 0.05), w / 2 - 0.02, wy - 0.1, wi * d * 0.2, 0, PI / 2, 0, DARK, S.NONE); f.add(extrude(archShape(0.95, 1.3, 0.6, 1.0, true), 0.12, 0.02), w / 2 + 0.03, wy - 0.15, wi * d * 0.2, 0, PI / 2, 0, col, S.PLASTER); }
    }
    // wind tower: a square shaft with slotted vents that catches the breeze
    if (o.windTower || r() < 0.22) {
      var tx = (r() - 0.5) * w * 0.5, tz = -d * 0.25, th = 3.5 + r() * 2;
      f.add(block(1.5, th, 1.5, { batter: 0.02 }), tx, H - 0.1, tz, 0, 0, 0, col, S.PLASTER);
      for (var sl = 0; sl < 4; sl++) for (var sk = -1; sk <= 1; sk++) f.add(archSolid(0.22, 1.2, false, 0.06), tx + Math.sin(sl * PI / 2) * 0.76 + Math.cos(sl * PI / 2) * sk * 0.4, H + th - 1.8, tz + Math.cos(sl * PI / 2) * 0.76 - Math.sin(sl * PI / 2) * sk * 0.4, 0, sl * PI / 2, 0, DARK, S.NONE);
      f.add(block(1.8, 0.25, 1.8, { wob: 0.02, batter: 0 }), tx, H + th - 0.2, tz, 0, 0, 0, col, S.PLASTER);
    }
    // a cloth awning over the door, or a rooftop canopy
    if (o.awning || r() < 0.45) {
      var cc = o.cloth || CLOTHS[Math.floor(r() * CLOTHS.length)];
      f.add(cloth(2.6, 1.6, 0.25, 6), 0, 2.9, d / 2 + 0.85, 0, 0, 0, cc, S.CLOTH);
      [-1.25, 1.25].forEach(function (px) { f.add(cyl(0.04, 0.05, 2.75, 6), px, 0, d / 2 + 1.55, 0, 0, 0, WOOD, S.WOOD); });
    }
    if (r() < 0.35) {
      var c2 = CLOTHS[Math.floor(r() * CLOTHS.length)];
      f.add(cloth(w * 0.6, d * 0.5, 0.3, 0), 0, H + 2.1, 0, 0, r() * 0.4, 0, c2, S.CLOTH);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (k) { f.add(cyl(0.04, 0.05, 2.1, 6), k[0] * w * 0.28, H, k[1] * d * 0.23, 0, 0, 0, WOOD, S.WOOD); });
    }
    // exterior stair to the roof
    if (o.stair || r() < 0.3) {
      var steps = Math.round(H / 0.3);
      for (var st = 0; st < steps; st++) f.add(block(1.0, 0.3 * (st + 1), 0.34, { wob: 0.02, batter: 0 }), w / 2 + 0.55, 0, d / 2 - 0.4 - st * 0.34, 0, 0, 0, col, S.PLASTER);
    }
    // pots and baskets by the door
    for (var pp = 0; pp < 2 + r() * 3; pp++) f.add(pot(r() * 99), 1.1 + pp * 0.55, 0.05, d / 2 + 0.4 + r() * 0.4, 0, r() * 6, 0, [0xb0603a, 0xc8804a, 0x9a5a3a, 0xd8a070][pp % 4], S.HIDE);
    f.box(0, 0, w + 0.2, d + 0.2, H + 1);
    return { f: f, w: w, d: d, H: H, y: y };
  }
  SE.house = house;

  function stall(items, x, z, ry, seed, goods) {
    var r = K.rng(seed), y = groundMin(x, z, 3, 2.5, ry) - 0.05, f = Frame(items, x, y, z, ry), cc = CLOTHS[seed % CLOTHS.length];
    // counter
    f.add(block(2.8, 0.95, 0.9, { wob: 0.03, batter: 0 }), 0, 0, 0.6, 0, 0, 0, 0xc8a070, S.WOOD);
    [[-1.4, 1.1], [1.4, 1.1], [-1.4, -0.9], [1.4, -0.9]].forEach(function (k) { f.add(cyl(0.05, 0.06, 2.6 + (k[1] > 0 ? 0 : 0.4), 6), k[0], 0, k[1], 0, 0, 0, WOOD, S.WOOD); });
    f.add(cloth(3.2, 2.4, 0.22, 7), 0, 3.0, 0.1, 0.15, 0, 0, cc, S.CLOTH);
    // goods on the counter
    var gk = goods || 'pots';
    for (var i = 0; i < 6; i++) {
      var gx = -1.1 + i * 0.44;
      if (gk === 'spice') { var cone = lathe([[0, 0], [0.2, 0], [0.18, 0.05], [0.0, 0.22]], 12); f.add(K.xf(lathe([[0, 0], [0.24, 0], [0.26, 0.12], [0.24, 0.14], [0, 0.14]], 12), 0, 0, 0), gx, 0.95, 0.6, 0, 0, 0, 0x8a6a4a, S.WOOD); f.add(cone, gx, 1.07, 0.6, 0, 0, 0, [0xd84a1a, 0xe8b020, 0x9a3a1a, 0xc8a050, 0x6a8a2a, 0xe87a2a][i], S.CLOTH); }
      else if (gk === 'cloth') { var roll = new THREE.CylinderGeometry(0.12, 0.12, 0.8, 10); f.add(roll, gx, 1.07 + (i % 2) * 0.2, 0.6, 0, 0, PI / 2, CLOTHS[(i + seed) % CLOTHS.length], S.CLOTH); }
      else if (gk === 'glass') { f.add(pot(i * 7 + 3), gx, 0.95, 0.6, 0, 0, 0, [0x4ab8c8, 0x8ad8a8, 0xd8b84a, 0x3a8ac8][i % 4], S.NONE, 0.25); }
      else if (gk === 'fruit') { f.add(lathe([[0, 0], [0.22, 0.02], [0.28, 0.14], [0, 0.14]], 12), gx, 0.95, 0.6, 0, 0, 0, 0x9a7a4a, S.WOOD); for (var q = 0; q < 4; q++) f.add(new THREE.SphereGeometry(0.07, 7, 6), gx + (q % 2 - 0.5) * 0.12, 1.12 + Math.floor(q / 2) * 0.07, 0.6 + (q % 2 - 0.5) * 0.1, 0, 0, 0, [0xb8662a, 0x8a3a1a][q % 2], S.HIDE); }
      else f.add(pot(i * 5 + seed), gx, 0.95, 0.6, 0, 0, 0, [0xb0603a, 0xc8804a, 0x9a5a3a, 0xd8a070][i % 4], S.HIDE);
    }
    // crates and sacks around
    f.add(crate(0.7), -1.7, 0, 1.4, 0, r(), 0, 0x9a7a5a, S.WOOD); f.add(sack(), 1.8, 0, 1.3, 0, 0, 0, 0xc8b08a, S.CLOTH); f.add(sack(), 1.6, 0, 0.5, 0, 0, 0, 0xb8a07a, S.CLOTH);
    // a rug
    var rug = new THREE.PlaneGeometry(1.6, 2.4, 4, 4); rug.rotateX(-PI / 2); f.add(rug, 0, 0.03, 2.4, 0, 0, 0, CLOTHS[(seed + 3) % CLOTHS.length], S.CLOTH);
    f.box(0, 0.6, 2.9, 1.0, 1.2);
    var front = f.world(0, 2.2);
    return { x: front.x, z: front.z, y: y, f: f };
  }
  SE.stall = stall;

  function palmlessWell(items, x, z, scale) {
    var y = SE.ground(x, z) - 0.1, f = Frame(items, x, y, z, 0), s = scale || 1;
    f.add(lathe([[1.1 * s, 0], [1.25 * s, 0], [1.25 * s, 0.85], [1.15 * s, 0.95], [0.95 * s, 0.95], [0.95 * s, 0.2], [0, 0.2]], 24), 0, 0, 0, 0, 0, 0, 0xc8a07a, S.ASHLAR);
    var water = new THREE.CircleGeometry(0.95 * s, 20); water.rotateX(-PI / 2); f.add(water, 0, 0.55, 0, 0, 0, 0, 0x1a4a58, S.NONE, 0.08);
    [-1, 1].forEach(function (sd) { f.add(cyl(0.08, 0.1, 2.6, 6), sd * 1.05 * s, 0, 0, 0, 0, 0, WOOD, S.WOOD); });
    f.add(new THREE.CylinderGeometry(0.07, 0.07, 2.3 * s, 6), 0, 2.45, 0, 0, 0, PI / 2, WOOD, S.WOOD);
    f.add(new THREE.TorusGeometry(0.25, 0.06, 6, 14), 0, 2.45, 0, 0, PI / 2, 0, WOOD, S.WOOD);
    f.add(new THREE.CylinderGeometry(0.008, 0.008, 1.6, 4), 0, 1.65, 0.2, 0, 0, 0, 0xc8b08a, S.NONE);
    f.add(lathe([[0, 0], [0.16, 0], [0.2, 0.25], [0.17, 0.3], [0, 0.3]], 10), 0, 0.85, 0.2, 0, 0, 0, 0x6a4a2a, S.WOOD);
    SE.addCircle(x, z, 1.3 * s, 1.2, y);
    SE.spots.push({ type: 'well', x: x, z: z, y: y + 1, r: 3, name: 'Well' });
    return f;
  }
  SE.well = palmlessWell;

  /* the sunstone: a waystone with a brass sun disc that glows once attuned */
  function sunstone(items, glowItems, x, z, key) {
    var y = SE.ground(x, z) - 0.2, f = Frame(items, x, y, z, 0);
    f.add(lathe([[1.4, 0], [1.4, 0.3], [1.1, 0.45], [1.1, 0.6], [0, 0.6]], 8), 0, 0, 0, 0, PI / 8, 0, 0xb89068, S.ASHLAR);
    var shaft = block(0.9, 3.6, 0.6, { wob: 0.03, batter: 0.18 }); f.add(shaft, 0, 0.55, 0, 0, 0, 0, 0xc8a070, S.CARVED);
    var g = Frame(glowItems, x, y, z, 0);
    g.add(new THREE.TorusGeometry(0.55, 0.06, 8, 30), 0, 4.6, 0, 0, 0, 0, 0xd8a040, S.BRASS, 0.0);
    for (var i = 0; i < 12; i++) { var a = i / 12 * PI * 2; g.add(new THREE.ConeGeometry(0.06, 0.32, 5), Math.cos(a) * 0.8, 4.6 + Math.sin(a) * 0.8, 0, 0, 0, a - PI / 2, 0xd8a040, S.BRASS); }
    g.add(new THREE.SphereGeometry(0.34, 16, 12), 0, 4.6, 0, 0, 0, 0, 0xffc070, S.NONE, 1.0);
    SE.addCircle(x, z, 1.2, 4, y);
    SE.spots.push({ type: 'sunstone', key: key, x: x, z: z, y: y + 1, r: 3.5, name: 'Sunstone' });
  }
  /* an Echo Stone: a carved monolith that hums with a memory of Ul-Varesh */
  function echoStone(items, glowItems, x, z, idx) {
    var y = SE.ground(x, z) - 0.6, f = Frame(items, x, y, z, idx * 1.7);
    var s = new THREE.Shape(); s.moveTo(-0.8, 0); s.lineTo(0.8, 0); s.lineTo(0.66, 4.2); s.quadraticCurveTo(0, 5.4, -0.66, 4.2); s.lineTo(-0.8, 0);
    f.add(extrude(s, 0.7, 0.06), 0, 0, 0, 0, 0, 0, 0x8a7a8a, S.CARVED);
    f.add(lathe([[1.5, 0], [1.6, 0.35], [1.3, 0.5], [0, 0.5]], 9), 0, 0, 0, 0, 0, 0, 0x9a8878, S.ASHLAR);
    var g = Frame(glowItems, x, y, z, idx * 1.7);
    // glyph inlay on both faces
    for (var sd = -1; sd <= 1; sd += 2) {
      g.add(new THREE.TorusGeometry(0.32, 0.035, 6, 24), 0, 3.3, sd * 0.4, 0, 0, 0, 0x9a7aff, S.NONE, 1);
      for (var k = 0; k < 4; k++) g.add(new THREE.BoxGeometry(0.05, 0.42 - k * 0.06, 0.03), -0.3 + k * 0.2, 1.6 + (k % 2) * 0.3, sd * 0.37, 0, 0, (k - 1.5) * 0.3, 0x9a7aff, S.NONE, 1);
      g.add(new THREE.BoxGeometry(0.9, 0.04, 0.03), 0, 2.4, sd * 0.37, 0, 0, 0, 0x9a7aff, S.NONE, 1);
    }
    SE.addBox(x, z, 1.8, 1.0, idx * 1.7, 5, y);
    SE.spots.push({ type: 'echo', idx: idx, x: x, z: z, y: y + 1.5, r: 3.5, name: 'Echo Stone' });
  }

  /* ---------------------------------------------------------------- settlements */
  function ashwell(items, glow) {
    var A = P.ashwell, pool = SE.POOLS[0], r = K.rng(42);
    // houses ring the oasis, doors facing the water
    var spots = [[-40, -10], [-36, 14], [-24, 34], [-4, 44], [-44, 34], [-22, -32], [0, -38], [22, -44], [46, -20], [48, 8], [-58, -12], [-10, 64], [-60, 16]];
    spots.forEach(function (s, i) {
      var x = A.x + s[0], z = A.z + s[1], ry = Math.atan2(pool.x - x, pool.z - z);
      house(items, x, z, ry, { seed: i * 31 + 5, floors: i % 4 === 0 ? 2 : 1, awning: i % 2 === 0 });
    });
    // the Wellhouse of the Wellkeepers: domed, with an arcade porch
    var wx = A.x - 6, wz = A.z - 14, wy = groundMin(wx, wz, 12, 12, 0) - 0.2, f = Frame(items, wx, wy, wz, 0.35);
    f.add(block(11, 6.5, 11, { seed: 3 }), 0, 0, 0, 0, 0, 0, 0xeadfca, S.PLASTER);
    f.add(lathe([[5.2, 0], [5.2, 1.6], [4.6, 1.9], [0, 1.9]], 32), 0, 6.4, 0, 0, 0, 0, 0xe6d2b4, S.PLASTER);
    f.add(dome(4.4, 'ribbed', 32), 0, 8.2, 0, 0, 0, 0, 0x2a8a98, S.TILE);
    f.add(finial(2.2), 0, 12.3, 0, 0, 0, 0, 0xd8a040, S.BRASS);
    f.add(arcade(4, 2.6, 4.4, 1.8, 3.4, 1.2, true), 0, 0, 6.1, 0, 0, 0, 0xe6d2b4, S.PLASTER);
    f.add(block(10.6, 0.5, 2.4, { wob: 0.02, batter: 0 }), 0, 4.4, 5.6, 0, 0, 0, 0xe6d2b4, S.PLASTER);
    f.add(archSolid(2.2, 3.4, true, 0.1), 0, 0, 5.45, 0, 0, 0, DOOR, S.WOOD);
    f.add(K.xf(new THREE.BoxGeometry(10.4, 0.6, 0.12), 0, 5.6, 0), 0, 0, 5.55, 0, 0, 0, 0xd8c8a8, S.CARVED);
    f.box(0, 0, 11.2, 11.2, 13); f.box(0, 6.1, 10.4, 0.8, 4);
    // a stone quay around the pool
    var qf = Frame(items, pool.x, pool.lvl - 0.2, pool.z, 0);
    for (var i = 0; i < 28; i++) { var a = i / 28 * PI * 2; qf.add(block(2.6, 0.8, 1.2, { wob: 0.04, batter: 0 }), Math.cos(a) * (pool.r + 0.4), 0, Math.sin(a) * (pool.r + 0.4), 0, -a + PI / 2, 0, 0xc8a07a, S.ASHLAR); }
    // the market under the palms
    var stalls = [];
    [['spice', 26, 10], ['fruit', 30, 18], ['pots', 30, 26], ['cloth', 24, -8]].forEach(function (s, i) { var x = A.x + s[1], z = A.z + s[2]; stalls.push(stall(items, x, z, Math.atan2(pool.x - x, pool.z - z), i + 3, s[0])); });
    // irrigated garden plots with mud walls
    for (var gx = 0; gx < 3; gx++) { var gf = Frame(items, A.x + 74 + gx * 18, SE.ground(A.x + 74 + gx * 18, A.z) - 0.2, A.z, 0); gf.add(block(16, 0.7, 0.5, { wob: 0.05 }), 0, 0, -26, 0, 0, 0, 0xc8a07a, S.BRICK); gf.add(block(16, 0.7, 0.5, { wob: 0.05 }), 0, 0, 24, 0, 0, 0, 0xc8a07a, S.BRICK); }
    sunstone(items, glow, A.x + 12, A.z - 30, 'ashwell');
    return { stalls: stalls, wellhouse: f.world(0, 7.5) };
  }

  function meridan(items, glow) {
    var M = P.meridan, R = M.r - 8, r = K.rng(77), y0 = M.y;
    // the city wall: an octagon of battered ashlar with round towers and two great gates
    var sides = 8, gates = [5, 1];      // west-ish and east-ish faces
    for (var s = 0; s < sides; s++) {
      var a0 = s / sides * PI * 2 + PI / 8, a1 = (s + 1) / sides * PI * 2 + PI / 8;
      var x0 = M.x + Math.cos(a0) * R, z0 = M.z + Math.sin(a0) * R, x1 = M.x + Math.cos(a1) * R, z1 = M.z + Math.sin(a1) * R;
      var mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0);
      var y = groundMin(mx, mz, len, 4, ry) - 0.6, f = Frame(items, mx, y, mz, ry);
      if (gates.indexOf(s) >= 0) {
        var seg = (len - 12) / 2;
        [-1, 1].forEach(function (sd) { f.add(block(seg, 9, 3.2, { seed: s + sd }), sd * (6 + seg / 2), 0, 0, 0, 0, 0, 0xd8b48a, S.ASHLAR); merlons(seg - 1, 0.8, 0.7).forEach(function (g) { f.add(g, sd * (6 + seg / 2), 9, 1.3, 0, 0, 0, 0xd8b48a, S.ASHLAR); }); f.box(sd * (6 + seg / 2), 0, seg, 3.4, 10); });
        // gatehouse: a tall pointed arch between two square towers, with a carved band
        f.add(extrude(archShape(12, 13, 6, 9, true), 4, 0.06), 0, 0, 0, 0, 0, 0, 0xe0be92, S.ASHLAR);
        f.add(K.xf(new THREE.BoxGeometry(12.2, 1.1, 4.3), 0, 10.6, 0), 0, 0, 0, 0, 0, 0, 0xe0c8a0, S.CARVED);
        merlons(11.5, 0.9, 0.6).forEach(function (g) { f.add(g, 0, 13, 1.6, 0, 0, 0, 0xe0be92, S.ASHLAR); });
        [-1, 1].forEach(function (sd) { f.add(block(4, 15, 5, { seed: sd * 9 }), sd * 7.5, 0, 0, 0, 0, 0, 0xd8b48a, S.ASHLAR); merlons(3.6, 0.7, 0.5).forEach(function (g) { f.add(g, sd * 7.5, 15, 2.2, 0, 0, 0, 0xd8b48a, S.ASHLAR); f.add(g, sd * 7.5, 15, -2.2, 0, 0, 0, 0xd8b48a, S.ASHLAR); }); f.box(sd * 7.5, 0, 4.2, 5.2, 16); });
        // banners of House Saffir
        [-1, 1].forEach(function (sd) { var b = new THREE.PlaneGeometry(1.6, 5, 2, 8); var bp = b.attributes.position; for (var q = 0; q < bp.count; q++) bp.setZ(q, Math.sin(bp.getY(q) * 1.3) * 0.12); b.computeVertexNormals(); f.add(b, sd * 3.6, 9.2, 2.15, 0, 0, 0, 0xd89a2a, S.CLOTH); });
      } else {
        f.add(block(len, 9, 3.2, { seed: s }), 0, 0, 0, 0, 0, 0, 0xd8b48a, S.ASHLAR);
        merlons(len - 1, 0.8, 0.7).forEach(function (g) { f.add(g, 0, 9, 1.3, 0, 0, 0, 0xd8b48a, S.ASHLAR); });
        f.add(K.xf(new THREE.BoxGeometry(len, 0.5, 0.2), 0, 7.4, 1.66), 0, 0, 0, 0, 0, 0, 0xe0c8a0, S.CARVED);
        f.box(0, 0, len, 3.4, 10);
      }
      // corner tower
      var ty = SE.ground(x0, z0) - 0.8, tf = Frame(items, x0, ty, z0, 0);
      tf.add(cyl(3.0, 3.6, 12.5, 20), 0, 0, 0, 0, 0, 0, 0xd2ae84, S.ASHLAR);
      tf.add(lathe([[3.0, 0], [3.5, 0.5], [3.5, 1.2], [0, 1.2]], 20), 0, 12.4, 0, 0, 0, 0, 0xd2ae84, S.ASHLAR);
      for (var m = 0; m < 10; m++) { var am = m / 10 * PI * 2; merlons(0.9, 0.8, 0)[0] && tf.add(merlons(1.0, 0.8, 0)[0], Math.cos(am) * 3.2, 13.6, Math.sin(am) * 3.2, 0, -am + PI / 2, 0, 0xd2ae84, S.ASHLAR); }
      SE.addCircle(x0, z0, 3.6, 14, ty);
    }
    // the Saffir palace: a raised hall with a great tiled onion dome, arcades and two slender towers
    var px = M.x + 34, pz = M.z - 26, py = groundMin(px, pz, 30, 26, 0) - 0.3, pf = Frame(items, px, py, pz, -0.2);
    pf.add(block(32, 2.2, 28, { batter: 0.0 }), 0, 0, 0, 0, 0, 0, 0xd8b48a, S.ASHLAR);
    for (var stp = 0; stp < 7; stp++) pf.add(block(10, 0.32 * (stp + 1), 0.45, { wob: 0.01, batter: 0 }), 0, 0, 14 + 3.0 - stp * 0.45, 0, 0, 0, 0xd8c0a0, S.ASHLAR);
    pf.add(block(24, 10, 18, { seed: 5 }), 0, 2.1, -1, 0, 0, 0, 0xeadfca, S.PLASTER);
    pf.add(arcade(7, 3.4, 7.5, 2.4, 6.2, 1.4, true), 0, 2.1, 8.7, 0, 0, 0, 0xf0e4d0, S.PLASTER);
    pf.add(K.xf(new THREE.BoxGeometry(24, 1.2, 0.3), 0, 0, 0), 0, 10.6, 9.4, 0, 0, 0, 0xe8d8b8, S.CARVED);
    merlons(23, 0.7, 0.5).forEach(function (g) { pf.add(g, 0, 12.1, 9.0, 0, 0, 0, 0xeadfca, S.PLASTER); pf.add(g, 0, 12.1, -9.8, 0, 0, 0, 0xeadfca, S.PLASTER); });
    pf.add(lathe([[7.2, 0], [7.2, 3], [6.6, 3.4], [0, 3.4]], 36), 0, 12.1, -1, 0, 0, 0, 0xeadfca, S.PLASTER);
    for (var wn = 0; wn < 12; wn++) { var aw = wn / 12 * PI * 2; pf.add(archSolid(0.8, 2.0, true, 0.2), Math.cos(aw) * 7.15, 12.5, -1 + Math.sin(aw) * 7.15, 0, -aw + PI / 2, 0, DARK, S.NONE); }
    pf.add(dome(6.4, 'onion', 40), 0, 15.4, -1, 0, 0, 0, 0x2a7a9a, S.TILE);
    pf.add(finial(3.4), 0, 23.9, -1, 0, 0, 0, 0xd8a040, S.BRASS);
    [-1, 1].forEach(function (sd) {
      var tx = sd * 13.5;
      pf.add(cyl(1.5, 1.8, 22, 12), tx, 2.1, 7.5, 0, 0, 0, 0xeadfca, S.PLASTER);
      pf.add(lathe([[1.5, 0], [2.3, 0.6], [2.3, 1.1], [1.4, 1.2], [0, 1.2]], 12), tx, 18, 7.5, 0, 0, 0, 0xe6d2b4, S.CARVED);
      pf.add(cyl(1.1, 1.3, 4.5, 12), tx, 19.2, 7.5, 0, 0, 0, 0xeadfca, S.PLASTER);
      pf.add(dome(1.3, 'onion', 16), tx, 23.6, 7.5, 0, 0, 0, 0x2a7a9a, S.TILE);
      pf.add(finial(1.6), tx, 25.3, 7.5, 0, 0, 0, 0xd8a040, S.BRASS);
      pf.box(tx, 7.5, 3.8, 3.8, 26);
    });
    pf.box(0, -1, 24.5, 18.5, 16); pf.box(0, 0, 32, 28, 2.2);
    // the reservoir in the plaza: carved stone basin around the pool
    var pool = SE.POOLS[1], rf = Frame(items, pool.x, pool.lvl - 0.6, pool.z, 0);
    rf.add(lathe([[pool.r + 0.2, 0], [pool.r + 1.6, 0], [pool.r + 1.6, 1.4], [pool.r + 1.2, 1.5], [pool.r + 0.2, 1.5]], 48), 0, 0, 0, 0, 0, 0, 0xd8c0a0, S.CARVED);
    // fountain spire
    rf.add(lathe([[1.2, 0], [1.2, 0.6], [0.5, 0.9], [0.45, 2.6], [1.0, 2.9], [0.3, 3.3], [0.2, 4.4], [0, 4.6]], 18), 0, 0, 0, 0, 0, 0, 0xe0c8a0, S.ASHLAR);
    rf.add(lathe([[0, 0], [1.6, 0.0], [1.7, 0.25], [0, 0.25]], 18), 0, 2.6, 0, 0, 0, 0, 0x2a7a9a, S.TILE);
    SE.addCircle(pool.x, pool.z, 1.4, 4, pool.lvl);
    SE.spots.push({ type: 'well', x: pool.x, z: pool.z + pool.r + 2, y: pool.lvl + 1, r: 4, name: 'Reservoir' });
    // streets of houses: two rings, with a clear bazaar avenue from the west gate to the plaza
    var houses = 0;
    for (var ring = 0; ring < 3; ring++) {
      var rr = 34 + ring * 24, n = 10 + ring * 6;
      for (var hI = 0; hI < n; hI++) {
        var a = hI / n * PI * 2 + ring * 0.3, hx = M.x + Math.cos(a) * rr + (r() - 0.5) * 4, hz = M.z + Math.sin(a) * rr + (r() - 0.5) * 4;
        // keep the avenues and the palace clear
        var ang = Math.atan2(hz - M.z, hx - M.x), avenueW = Math.abs(Math.sin(ang - (PI + PI / 8 + PI / 4 * 0.0))) * rr;
        if (Math.abs(((ang - (5.5 / 8 * PI * 2 + PI / 8)) + PI * 3) % (PI * 2) - PI) < 0.26) continue;    // west gate avenue
        if (Math.abs(((ang - (1.5 / 8 * PI * 2 + PI / 8)) + PI * 3) % (PI * 2) - PI) < 0.24) continue;    // east gate avenue
        if (Math.hypot(hx - px, hz - pz) < 26) continue;
        if (rr + 10 > R - 4) { if (rr > R - 8) continue; }
        void avenueW;
        house(items, hx, hz, Math.atan2(M.x - hx, M.z - hz) + (r() - 0.5) * 0.3, { seed: houses * 17 + 3, floors: 1 + Math.floor(r() * 3), w: 6 + r() * 4, d: 6 + r() * 3 });
        houses++;
      }
    }
    // the grand bazaar: stalls lining the avenue from the west gate
    var stalls = [], wa = 5.5 / 8 * PI * 2 + PI / 8, goods = ['spice', 'cloth', 'glass', 'pots', 'fruit', 'spice', 'cloth', 'glass', 'pots', 'fruit'];
    for (var b = 0; b < 10; b++) {
      var d = 28 + Math.floor(b / 2) * 13, sd = b % 2 ? 1 : -1, ca = Math.cos(wa), sa = Math.sin(wa);
      var bx = M.x + ca * d - sa * sd * 7.5, bz = M.z + sa * d + ca * sd * 7.5;
      stalls.push(stall(items, bx, bz, Math.atan2(-sd * -sa, -sd * ca) + 0 * sd, b + 11, goods[b]));
      // shade sails strung over the avenue
      if (b % 2 === 0) { var sf = Frame(items, M.x + ca * d, SE.ground(M.x + ca * d, M.z + sa * d) + 5.2, M.z + sa * d, Math.atan2(sa, ca)); sf.add(cloth(9, 13, 0.6, 0), 0, 0, 0, 0, PI / 2, 0, CLOTHS[b % CLOTHS.length], S.CLOTH); }
    }
    sunstone(items, glow, M.x - 16, M.z + 14, 'meridan');
    return { stalls: stalls, palace: pf.world(0, 17), gateW: { x: M.x + Math.cos(wa) * R, z: M.z + Math.sin(wa) * R } };
  }

  function kettle(items, glow) {
    var C = P.kettle, f, y = groundMin(C.x, C.z, 44, 44, 0.1) - 0.4; f = Frame(items, C.x, y, C.z, 0.1);
    // caravanserai: a square fortified inn around a courtyard with arcades inside
    var W = 38, Hh = 7.5;
    [[0, -W / 2, 0], [-W / 2, 0, PI / 2], [W / 2, 0, PI / 2]].forEach(function (s) { f.add(block(W, Hh, 2.4, { seed: s[0] + s[1] }), s[0], 0, s[1], 0, s[2], 0, 0xd8b896, S.PLASTER); merlons(W - 1, 0.7, 0.6).forEach(function (g) { f.add(g, s[0], Hh, s[1], 0, s[2], 0, 0xd8b896, S.PLASTER); }); f.box(s[0], s[1], s[2] ? 2.6 : W, s[2] ? W : 2.6, Hh + 1); });
    // front wall with the gate
    [-1, 1].forEach(function (sd) { f.add(block(14, Hh, 2.4, { seed: sd }), sd * 12, 0, W / 2, 0, 0, 0, 0xd8b896, S.PLASTER); f.box(sd * 12, W / 2, 14, 2.6, Hh + 1); });
    f.add(extrude(archShape(10, Hh + 3.5, 5, 6.5, true), 3.2, 0.05), 0, 0, W / 2, 0, 0, 0, 0xe0c4a0, S.ASHLAR);
    f.add(K.xf(new THREE.BoxGeometry(10.2, 1, 3.4), 0, Hh + 1.6, 0), 0, 0, W / 2, 0, 0, 0, 0xe0c8a0, S.CARVED);
    // inner arcades (stabling + rooms)
    [[0, -W / 2 + 4, 0], [-W / 2 + 4, 0, PI / 2], [W / 2 - 4, 0, -PI / 2]].forEach(function (s) { f.add(arcade(7, 4.6, 5, 3.2, 4.2, 0.8, true), s[0], 0, s[1], 0, s[2], 0, 0xe6d2b4, S.PLASTER); f.add(block(W - 8, 0.5, 5.5, { batter: 0, wob: 0.03 }), s[0] + (s[2] ? 0 : 0), 5, s[1] + (s[2] ? 0 : -2.2) * 0, 0, s[2], 0, 0xe0c8a8, S.PLASTER); });
    // corner towers
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (k) { f.add(cyl(2.6, 3.0, 10, 16), k[0] * W / 2, 0, k[1] * W / 2, 0, 0, 0, 0xd2ae84, S.ASHLAR); f.add(dome(2.6, 'dome', 16), k[0] * W / 2, 10, k[1] * W / 2, 0, 0, 0, 0xd2ae84, S.PLASTER); var wv = f.world(k[0] * W / 2, k[1] * W / 2); SE.addCircle(wv.x, wv.z, 3, 13, y); });
    palmlessWell(items, C.x + 10 * Math.sin(0.1), C.z + 16 * Math.cos(0.1) * 0 + 16, 1.2);
    var stalls = [stall(items, C.x - 8, C.z - 6, 0.1, 31, 'spice'), stall(items, C.x + 8, C.z - 6, 0.1, 32, 'glass'), stall(items, C.x - 8, C.z + 6, 0.1 + PI, 33, 'cloth')];
    // caravan clutter: crates, sacks, rugs
    var r = K.rng(5);
    for (var i = 0; i < 24; i++) { var a = r() * 6.28, d = 6 + r() * 10; f.add(r() < 0.5 ? crate(0.6 + r() * 0.4) : sack(), Math.cos(a) * d, 0, Math.sin(a) * d * 0.6 - 2, 0, r() * 3, 0, r() < 0.5 ? 0x9a7a5a : 0xc8b08a, r() < 0.5 ? S.WOOD : S.CLOTH); }
    sunstone(items, glow, C.x + 4, C.z + W / 2 + 10, 'kettle');
    return { stalls: stalls };
  }

  /* the corsair camp: hide tents, scrap barricades, a watch platform and crimson banners */
  function tent(items, x, z, ry, s, col) {
    var y = SE.ground(x, z) - 0.1, f = Frame(items, x, y, z, ry), L = 5 * s, W = 3.6 * s, H = 2.6 * s;
    var g = new THREE.PlaneGeometry(L, W * 1.1, 10, 8), p = g.attributes.position;
    for (var i = 0; i < p.count; i++) { var u = p.getX(i), v = p.getY(i) / (W * 0.55); var yy = H * (1 - Math.abs(v)) - Math.sin((u / L + 0.5) * PI) * 0.0 + Math.abs(Math.sin(u / L * PI * 2)) * 0.15 * (1 - Math.abs(v)); p.setXYZ(i, u, yy - 0.12 * Math.sin((u / L + 0.5) * PI) * (1 - Math.abs(v)) * 2, v * W / 2); }
    g.computeVertexNormals(); f.add(g, 0, 0, 0, 0, 0, 0, col, S.HIDE);
    [-1, 1].forEach(function (sd) { f.add(cyl(0.06, 0.08, H + 0.5, 6), sd * L / 2, 0, 0, 0, 0, 0, WOOD, S.WOOD); });
    f.box(0, 0, L, W, H);
  }
  function redGully(items, glow) {
    var G = P.gully, r = K.rng(9);
    for (var i = 0; i < 7; i++) { var a = i / 7 * PI * 2 + 0.3, d = 18 + r() * 12; tent(items, G.x + Math.cos(a) * d, G.z + Math.sin(a) * d, a + PI / 2, 0.9 + r() * 0.4, [0x5a2a22, 0x3a2420, 0x6a3a2a, 0x4a3a30][i % 4]); }
    // barricades: angled spike rows of scrap and sharpened poles
    for (var b = 0; b < 26; b++) {
      var a2 = b / 26 * PI * 2; if (Math.abs(a2 - 2.6) < 0.25) continue;            // the gap faces Qasr Meridan's road
      var x = G.x + Math.cos(a2) * (G.r - 2), z = G.z + Math.sin(a2) * (G.r - 2), f = Frame(items, x, SE.ground(x, z) - 0.2, z, -a2);
      for (var k = -1; k <= 1; k++) f.add(cyl(0.02, 0.12, 3.2, 6), 0, 0, k * 1.2, -0.7, 0, (r() - 0.5) * 0.3, 0x5a4a3a, S.WOOD);
      f.add(new THREE.CylinderGeometry(0.1, 0.1, 4.2, 6), 0, 0.9, 0, PI / 2, 0, 0, 0x4a3a2a, S.WOOD);
      if (b % 3 === 0) f.add(K.xf(new THREE.BoxGeometry(0.05, 1.4, 2.2, 1, 3, 4), 0, 0.7, 0), -0.4, 0, 0, 0.2, 0, 0, 0x5a4a44, S.BRASS);
      SE.addBox(x, z, 0.8, 4, -a2, 2.5, SE.ground(x, z));
    }
    // watch platform
    var wf = Frame(items, G.x + 6, SE.ground(G.x + 6, G.z - 4) - 0.2, G.z - 4, 0.4);
    [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]].forEach(function (k) { wf.add(cyl(0.1, 0.14, 6.5, 6), k[0], 0, k[1], 0, 0, 0, 0x5a4a3a, S.WOOD); });
    wf.add(block(4, 0.3, 4, { wob: 0.04, batter: 0 }), 0, 6.2, 0, 0, 0, 0, 0x6a5a4a, S.WOOD);
    wf.add(cloth(4.4, 4.4, 0.4, 0), 0, 9, 0, 0, 0, 0, 0x8a2a22, S.CLOTH);
    wf.box(0, 0, 3.4, 3.4, 9);
    // crimson banners of the Vey
    for (var bn = 0; bn < 4; bn++) { var ba = bn / 4 * PI * 2 + 0.8, bx = G.x + Math.cos(ba) * 12, bz = G.z + Math.sin(ba) * 12, bf = Frame(items, bx, SE.ground(bx, bz), bz, ba); bf.add(cyl(0.06, 0.08, 6, 6), 0, 0, 0, 0, 0, 0, 0x3a2a20, S.WOOD); var bb = new THREE.PlaneGeometry(1.2, 3, 2, 6); bb.translate(0.65, 4.2, 0); bf.add(bb, 0, 0, 0, 0, 0, 0, 0xa82a22, S.CLOTH); }
    // fire pit
    var ff = Frame(items, G.x, SE.ground(G.x, G.z), G.z, 0); for (var st = 0; st < 9; st++) { var sa = st / 9 * PI * 2; ff.add(K.xf(new THREE.DodecahedronGeometry(0.35, 0), 0, 0.1, 0), Math.cos(sa) * 1.1, 0, Math.sin(sa) * 1.1, 0, 0, 0, 0x6a5a4a, S.ROCK); }
    SE.fires = SE.fires || []; SE.fires.push(new V3(G.x, SE.ground(G.x, G.z) + 0.3, G.z));
  }

  function tarnKesh(items, glow) {
    var T = P.kesh, y0 = T.y, r = K.rng(13);
    // iron-banded dark stone walls around the mesa top, a keep, and spiked gate
    var n = 12, R = 50;
    for (var s = 0; s < n; s++) {
      var a0 = s / n * PI * 2, a1 = (s + 1) / n * PI * 2;
      var x0 = T.x + Math.cos(a0) * R, z0 = T.z + Math.sin(a0) * R, x1 = T.x + Math.cos(a1) * R, z1 = T.z + Math.sin(a1) * R;
      var mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0);
      var y = groundMin(mx, mz, len, 3, ry) - 0.6, f = Frame(items, mx, y, mz, ry);
      var isGate = s === 7;                      // faces the ramp
      if (isGate) {
        [-1, 1].forEach(function (sd) { f.add(block(len / 2 - 4, 8, 3, { seed: sd }), sd * (len / 4 + 2), 0, 0, 0, 0, 0, 0x6a5048, S.ASHLAR); f.box(sd * (len / 4 + 2), 0, len / 2 - 4, 3.2, 9); });
        f.add(extrude(archShape(9, 12, 5, 8, true), 3.6, 0.05), 0, 0, 0, 0, 0, 0, 0x5a4440, S.ASHLAR);
        for (var sp = -2; sp <= 2; sp++) f.add(new THREE.ConeGeometry(0.25, 1.8, 6), sp * 1.6, 12.6, 1.4, 0, 0, 0, 0x4a4440, S.BRASS);
        SE.keshGate = f.world(0, 4);
      } else {
        f.add(block(len, 8, 3, { seed: s }), 0, 0, 0, 0, 0, 0, 0x6a5048, S.ASHLAR);
        f.add(K.xf(new THREE.BoxGeometry(len, 0.4, 0.15, 6, 1, 1), 0, 6.5, 1.55), 0, 0, 0, 0, 0, 0, 0x4a4448, S.BRASS);
        for (var sk = 0; sk < Math.floor(len / 1.6); sk++) f.add(new THREE.ConeGeometry(0.16, 1.0, 5), -len / 2 + 0.8 + sk * 1.6, 8.4, 0, 0, 0, 0, 0x3a3434, S.BRASS);
        f.box(0, 0, len, 3.2, 9);
      }
      var tf = Frame(items, x0, SE.ground(x0, z0) - 0.5, z0, a0);
      tf.add(cyl(2.4, 3.0, 11, 8), 0, 0, 0, 0, 0, 0, 0x5a4440, S.ASHLAR);
      tf.add(new THREE.ConeGeometry(3.2, 3.6, 8), 0, 12.6, 0, 0, PI / 8, 0, 0x3a3030, S.BRASS);
      SE.addCircle(x0, z0, 3, 12, SE.ground(x0, z0) - 0.5);
    }
    // the keep
    var kx = T.x + 6, kz = T.z - 10, ky = groundMin(kx, kz, 20, 16, 0.3) - 0.3, kf = Frame(items, kx, ky, kz, 0.3);
    kf.add(block(20, 14, 16, { seed: 4, batter: 0.06 }), 0, 0, 0, 0, 0, 0, 0x6a5048, S.ASHLAR);
    kf.add(extrude(archShape(6, 7, 3.4, 5.4, true), 1.0, 0.04), 0, 0, 8.1, 0, 0, 0, 0x5a4440, S.ASHLAR);
    kf.add(archSolid(3.4, 5.4, true, 0.2), 0, 0, 7.9, 0, 0, 0, 0x2a2220, S.BRASS);
    merlons(19, 1.0, 0.8).forEach(function (g) { kf.add(g, 0, 14, 7.4, 0, 0, 0, 0x6a5048, S.ASHLAR); kf.add(g, 0, 14, -7.4, 0, 0, 0, 0x6a5048, S.ASHLAR); });
    kf.add(cyl(3.5, 4, 8, 8), 6, 14, -3, 0, 0, 0, 0x5a4440, S.ASHLAR); kf.add(new THREE.ConeGeometry(4.6, 6, 8), 6, 25, -3, 0, 0, 0, 0x3a3030, S.BRASS);
    for (var bn = -1; bn <= 1; bn += 2) { var bb = new THREE.PlaneGeometry(2.2, 7, 2, 8); bb.translate(0, -3.5, 0); kf.add(bb, bn * 5, 13.5, 8.15, 0, 0, 0, 0xa82a22, S.CLOTH); }
    kf.box(0, 0, 20.5, 16.5, 15);
    SE.keshKeep = kf.world(0, 12);
    // scrap yards: tents, crates, a forge glow
    for (var i = 0; i < 6; i++) { var a = 0.5 + i * 0.9, d = 24 + r() * 10; tent(items, T.x + Math.cos(a) * d, T.z + Math.sin(a) * d, a, 1.1, [0x4a2a24, 0x3a2420, 0x5a3a2a][i % 3]); }
    for (var c = 0; c < 18; c++) { var a3 = r() * 6.28, d3 = 10 + r() * 30, cx = T.x + Math.cos(a3) * d3, cz = T.z + Math.sin(a3) * d3, cf = Frame(items, cx, SE.ground(cx, cz), cz, r() * 3); cf.add(crate(0.8 + r() * 0.5), 0, 0, 0, 0, 0, 0, 0x6a5a4a, S.WOOD); }
    SE.fires = SE.fires || []; SE.fires.push(new V3(T.x - 10, SE.ground(T.x - 10, T.z + 6) + 0.3, T.z + 6));
  }

  /* ---------------------------------------------------------------- ruins */
  function ulVaresh(items, glow) {
    var U = P.varesh, r = K.rng(101), cx = U.x, cz = U.z;
    // the great processional way: broken colonnades, half-buried
    for (var i = -6; i <= 6; i++) for (var sd = -1; sd <= 1; sd += 2) {
      if (r() < 0.18) continue;
      var x = cx + i * 11, z = cz + sd * 9, y = SE.ground(x, z) - 1.2 - r() * 1.5, f = Frame(items, x, y, z, 0);
      var broken = r() < 0.55 ? 0.25 + r() * 0.6 : 0; f.add(column(11, 0.85, broken, i * 3 + sd), 0, 0, 0, (r() - 0.5) * 0.06, 0, (r() - 0.5) * 0.06, 0xd8c09a, S.ASHLAR);
      if (!broken && r() < 0.6) f.add(block(11, 1.3, 2.2, { wob: 0.06, batter: 0 }), 5.5, 11, 0, 0, 0, 0, 0xd8c09a, S.CARVED);
      SE.addCircle(x, z, 1.25, broken ? 11 * broken : 11, y);
      if (broken) { for (var dr = 0; dr < 2; dr++) { var dx = x + (r() - 0.5) * 7, dz = z + (r() - 0.5) * 7; Frame(items, dx, SE.ground(dx, dz) - 0.5, dz, r() * 3).add(K.xf(column(2.2, 0.85, 0.99, dr), 0, 0, 0), 0, 0.8, 0, PI / 2 - 0.1 + r() * 0.2, 0, 0, 0xd0b890, S.ASHLAR); } }
    }
    // the toppled colossus: a vast masked head lying in the sand
    var hx = cx + 40, hz = cz + 46, hy = SE.ground(hx, hz) - 2, hf = Frame(items, hx, hy, hz, 0.7);
    var head = new THREE.SphereGeometry(7, 40, 30), hp = head.attributes.position, v = new V3();
    for (var k = 0; k < hp.count; k++) {
      v.fromBufferAttribute(hp, k);
      var face = Math.max(0, v.z / 7);                               // flatten the face side into a mask
      v.z = v.z > 0 ? v.z * (0.62 + 0.1 * (1 - Math.abs(v.y / 7))) : v.z * 1.05;
      v.y *= 1.25; v.x *= 0.92;
      if (face > 0.5 && Math.abs(v.y + 0.5) < 1.5 && Math.abs(Math.abs(v.x) - 2.4) < 1.1) v.z -= 0.9 * face;   // eye sockets
      if (face > 0.5 && Math.abs(v.x) < 0.7 && v.y > -4 && v.y < 0.5) v.z += 0.9 * face;                   // the nose ridge
      if (face > 0.4 && Math.abs(v.y + 4.6) < 0.35 && Math.abs(v.x) < 2.4) v.z -= 0.4;                       // the closed mouth
      hp.setXYZ(k, v.x, v.y, v.z);
    }
    head.computeVertexNormals();
    hf.add(head, 0, 4, 0, 0, 0, PI / 2 - 0.25, 0xc8a882, S.ASHLAR);
    hf.add(lathe([[0, 0], [7.5, 0], [8.4, 1.2], [8.6, 2.4], [7.2, 2.8], [0, 3]], 30, PI * 1.2), 1, 4, 0, 0, 0, PI / 2 - 0.25 - PI / 2, 0xb89870, S.CARVED);   // a crown, cracked open
    SE.addCircle(hx, hz, 7.5, 12, hy);
    // the hand of the colossus, reaching from a dune
    var hand = Frame(items, cx - 52, SE.ground(cx - 52, cz + 30) - 1, cz + 30, 0.4);
    for (var fi = 0; fi < 4; fi++) { var fg = column(9 - Math.abs(fi - 1.5) * 1.5, 0.8, 0, fi); hand.add(fg, fi * 1.9 - 2.8, 0, 0, -0.25 + fi * 0.04, 0, (fi - 1.5) * 0.08, 0xc8a882, S.ASHLAR); }
    hand.add(column(6, 0.85, 0, 9), 4.2, 0, 1.2, -0.9, 0, -0.5, 0xc8a882, S.ASHLAR);
    SE.addCircle(cx - 52, cz + 30, 5, 9, SE.ground(cx - 52, cz + 30) - 1);
    // the shattered dome of the Rain Hall: a cracked half-shell over the Vault of Rain
    var vx = cx - 6, vz = cz - 52, vy = SE.ground(vx, vz) - 0.8, vf = Frame(items, vx, vy, vz, 0);
    vf.add(cyl(15, 16, 6, 40, true), 0, 0, 0, 0, 0, 0, 0xc8a882, S.ASHLAR);
    var shell = lathe((function () { var pts = []; for (var j = 0; j <= 14; j++) { var u = j / 14; pts.push([Math.max(0.01, 15.5 * Math.cos(u * PI / 2)), 13 * Math.sin(u * PI / 2)]); } return pts; })(), 40, PI * 1.15);
    vf.add(shell, 0, 6, 0, 0, 0.6, 0, 0x5a8a98, S.TILE);
    vf.add(arcade(5, 4.2, 6.2, 3, 5, 1.6, true), 0, 0, 15.4, 0, 0, 0, 0xc8a882, S.ASHLAR);
    // the vault door: a round brass seal with six sockets
    var vd = Frame(glow, vx, vy, vz, 0);
    vd.add(new THREE.CylinderGeometry(3.2, 3.2, 0.4, 40), 0, 3.4, -12.8, PI / 2, 0, 0, 0xb08840, S.BRASS);
    for (var so = 0; so < 6; so++) { var sa = so / 6 * PI * 2; vd.add(new THREE.SphereGeometry(0.28, 10, 8), Math.cos(sa) * 2.2, 3.4 + Math.sin(sa) * 2.2, -12.5, 0, 0, 0, 0x6a5aff, S.NONE, 0.0); }
    SE.vault = { x: vx, z: vz - 10.5, y: vy + 0.6 };
    // walls of the rain hall: colliders around the circle except the arcade
    for (var wc = 0; wc < 28; wc++) { var wa = wc / 28 * PI * 2; if (Math.abs(((wa - PI / 2) + PI * 3) % (PI * 2) - PI) < 0.42) continue; SE.addCircle(vx + Math.cos(wa) * 15.5, vz + Math.sin(wa) * 15.5, 2, 8, vy); }
    // broken houses, stairs and terraces across the plateau
    for (var b = 0; b < 26; b++) {
      var a = r() * PI * 2, d = 40 + r() * 90, bx = cx + Math.cos(a) * d, bz = cz + Math.sin(a) * d;
      if (Math.hypot(bx - vx, bz - vz) < 24 || Math.hypot(bx - hx, bz - hz) < 14 || Math.abs(bz - cz) < 14 && Math.abs(bx - cx) < 75) continue;
      var bw = 5 + r() * 6, bd = 5 + r() * 6, bh = 2 + r() * 5, by = groundMin(bx, bz, bw, bd, a) - 1.2, bf = Frame(items, bx, by, bz, a);
      // a ruined shell: three walls of uneven height
      [[0, bd / 2, 0, bw], [bw / 2, 0, PI / 2, bd], [-bw / 2, 0, PI / 2, bd]].forEach(function (s, si) { if (r() < 0.2) return; var hh = bh * (0.4 + r() * 0.7); var g = block(s[3], hh, 0.7, { wob: 0.12, seed: si + b }); var gp = g.attributes.position; for (var q = 0; q < gp.count; q++) { if (gp.getY(q) > hh * 0.6) gp.setY(q, gp.getY(q) - noise(gp.getX(q) * 0.5 + b, si) * hh * 0.6); } g.computeVertexNormals(); bf.add(g, s[0], 0, s[1], 0, s[2], 0, 0xd0b48c, S.ASHLAR); });
      if (r() < 0.4) bf.add(extrude(archShape(3.4, 4.6, 2.2, 3.6, true), 0.8, 0.05), 0, 0, -bd / 2, 0, 0, 0, 0xd0b48c, S.ASHLAR);
      bf.box(0, 0, bw, bd, bh);
      for (var rb = 0; rb < 4; rb++) bf.add(K.xf(new THREE.DodecahedronGeometry(0.5 + r() * 0.5, 1), 0, 0, 0, r(), r(), r(), 1.4, 0.6, 1), (r() - 0.5) * bw * 1.4, 0.8, (r() - 0.5) * bd * 1.4, 0, 0, 0, 0xc8ac84, S.ASHLAR);
    }
    // a great gate arch still standing at the head of the processional way
    var gf = Frame(items, cx - 82, SE.ground(cx - 82, cz) - 1.5, cz, PI / 2);
    gf.add(extrude(archShape(22, 24, 11, 18, true), 5, 0.1), 0, 0, 0, 0, 0, 0, 0xd0b48c, S.ASHLAR);
    gf.add(K.xf(new THREE.BoxGeometry(22.4, 2.4, 5.4), 0, 21, 0), 0, 0, 0, 0, 0, 0, 0xd8c09a, S.CARVED);
    [-1, 1].forEach(function (sd) { var gw = gf.world(sd * 8.25, 0); SE.addBox(gw.x, gw.z, 5.5, 5.5, PI / 2, 26, SE.ground(gw.x, gw.z) - 2); });
  }
  function colonnade(items) {
    var C = P.colonnade, r = K.rng(55);
    for (var i = 0; i < 16; i++) for (var sd = -1; sd <= 1; sd += 2) {
      var t = i - 7.5, x = C.x + t * 6 * 0.8 + sd * 6 * 0.6, z = C.z + t * 6 * 0.6 - sd * 6 * 0.8, y = SE.ground(x, z) - 3 - r() * 3 - Math.max(0, t) * 0.5;
      var f = Frame(items, x, y, z, 0); f.add(column(10, 0.75, r() < 0.4 ? 0.4 + r() * 0.5 : 0, i * 2 + sd), 0, 0, 0, (r() - 0.5) * 0.12, 0, (r() - 0.5) * 0.12, 0xd8c4a0, S.ASHLAR);
      if (i % 2 === 0) f.add(block(6.4, 1.1, 1.8, { wob: 0.05, batter: 0 }), 0, 10, 0, 0, Math.atan2(0.6, 0.8) * 0 + 0.64, 0, 0xd8c4a0, S.CARVED);
      SE.addCircle(x, z, 1.1, 10, y);
    }
    // a sunken shrine at the end of the road, its steps disappearing under sand
    var sx = C.x + 42 * 0.8, sz = C.z + 42 * 0.6, sy = SE.ground(sx, sz) - 2.5, sf = Frame(items, sx, sy, sz, -0.64 + PI / 2);
    sf.add(block(12, 7, 10, { wob: 0.1 }), 0, 0, 0, 0, 0, 0, 0xd0b48c, S.ASHLAR);
    sf.add(extrude(archShape(6, 7.5, 3.2, 5.5, true), 1.0, 0.05), 0, 0, 5.2, 0, 0, 0, 0xd8c09a, S.CARVED);
    sf.add(archSolid(3.2, 5.5, true, 0.2), 0, 0, 4.95, 0, 0, 0, DARK, S.NONE);
    sf.add(dome(5, 'dome', 24), 0, 7, 0, 0, 0, 0, 0x5a8a98, S.TILE);
    sf.box(0, 0, 12.2, 10.2, 12);
  }
  function spire(items, glow) {
    var S0 = P.spire, y = SE.ground(S0.x, S0.z) - 3, f = Frame(items, S0.x, y, S0.z, 0.3);
    // a stepped base, a tapering shaft with a spiral stair band, and a bronze gnomon ring at the top
    for (var st = 0; st < 4; st++) f.add(lathe([[14 - st * 2.5, 0], [14 - st * 2.5, 1.6], [0, 1.6]], 8), 0, st * 1.6, 0, 0, PI / 8, 0, 0xd8c09a, S.ASHLAR);
    var shaft = lathe([[4.6, 0], [4.2, 20], [3.2, 46], [2.6, 58], [3.4, 59], [3.4, 61], [0, 61]], 16);
    f.add(shaft, 0, 6.4, 0, 0, 0, 0, 0xe0c8a0, S.CARVED);
    for (var b = 0; b < 46; b++) { var a = b * 0.55, hh = 8 + b * 1.12, rr = 4.6 - hh / 61 * 1.8; f.add(block(2.2, 0.35, 1.1, { wob: 0.02, batter: 0 }), Math.cos(a) * (rr + 0.4), hh, Math.sin(a) * (rr + 0.4), 0, -a, 0, 0xd8c09a, S.ASHLAR); }
    f.add(new THREE.TorusGeometry(6.5, 0.35, 10, 48), 0, 70, 0, PI / 2 - 0.4, 0, 0, 0xb08840, S.BRASS);
    f.add(new THREE.TorusGeometry(5.2, 0.25, 10, 48), 0, 70, 0, 0.3, 0.8, 0, 0xb08840, S.BRASS);
    f.add(cyl(0.2, 0.35, 12, 8), 0, 66, 0, 0.45, 0, 0, 0xb08840, S.BRASS);
    // dial stones around the base
    for (var h = 0; h < 12; h++) { var ha = h / 12 * PI * 2, hx = Math.cos(ha) * 22, hz = Math.sin(ha) * 22; f.add(block(1.2, 2.4, 0.8, { wob: 0.05, batter: 0.15 }), hx, SE.ground(S0.x + hx, S0.z + hz) - y - 0.8, hz, 0, -ha, 0, 0xd0b48c, S.CARVED); var wv = f.world(hx, hz); SE.addCircle(wv.x, wv.z, 0.9, 3, SE.ground(wv.x, wv.z) - 1); }
    SE.addCircle(S0.x, S0.z, 5.4, 70, y);
    SE.addCircle(S0.x, S0.z, 9, 6.4, y);
  }
  function starTerrace(items) {
    var O = P.obs, y = O.y - 0.3, f = Frame(items, O.x, y, O.z, 0);
    f.add(lathe([[16, 0], [16, 0.6], [0, 0.6]], 40), 0, 0, 0, 0, 0, 0, 0xc8b08a, S.ASHLAR);
    for (var i = 0; i < 9; i++) { var a = i / 9 * PI * 2; f.add(column(5, 0.5, i % 3 === 2 ? 0.6 : 0, i), Math.cos(a) * 13, 0.6, Math.sin(a) * 13, 0, 0, 0, 0xd8c4a0, S.ASHLAR); SE.addCircle(O.x + Math.cos(a) * 13, O.z + Math.sin(a) * 13, 0.8, 6, y); }
    // armillary sphere of brass rings
    f.add(lathe([[1.5, 0], [1.2, 1.5], [0.5, 2], [0, 2]], 16), 0, 0.6, 0, 0, 0, 0, 0xd8c4a0, S.ASHLAR);
    [[0, 0, 0], [PI / 2, 0, 0], [0.4, 0.9, 0.2], [PI / 2, 0.5, 0.4]].forEach(function (rr, k) { f.add(new THREE.TorusGeometry(3.2 - k * 0.25, 0.09, 8, 48), 0, 5.6, 0, rr[0], rr[1], rr[2], 0xb08840, S.BRASS); });
    SE.addCircle(O.x, O.z, 1.8, 5, y);
  }
  /* wonders */
  function whisperingArch(items) {
    var A = P.arch, r = K.rng(4), pts = [];
    for (var i = 0; i <= 20; i++) { var t = i / 20, a = t * PI; pts.push(new V3(Math.cos(a) * 34, Math.sin(a) * 30 + (t < 0.1 || t > 0.9 ? -4 : 0), (noise(t * 3, 1) - 0.5) * 6)); }
    var curve = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(curve, 80, 6, 14, false), p = g.attributes.position, v = new V3(), c = new V3();
    for (var k = 0; k < p.count; k++) { var seg = Math.floor(k / 15) / 80; curve.getPoint(seg, c); v.fromBufferAttribute(p, k).sub(c); var thick = 0.6 + 0.5 * Math.pow(Math.abs(seg - 0.5) * 2, 2.5) + (noise(v.x * 0.4 + seg * 9, v.y * 0.4) - 0.5) * 0.7; v.multiplyScalar(thick); v.y *= 0.8; p.setXYZ(k, c.x + v.x, c.y + v.y, c.z + v.z); }
    g.computeVertexNormals();
    var y = SE.ground(A.x, A.z) - 1, f = Frame(items, A.x, y, A.z, 0.5); f.add(g, 0, 0, 0, 0, 0, 0, 0xb87a52, S.ROCK);
    [-1, 1].forEach(function (sd) { var w = f.world(sd * 33, 0); SE.addCircle(w.x, w.z, 7, 30, y); });
    void r;
  }
  function wyrmRest(items) {
    var W = P.bones, r = K.rng(7), y = SE.ground(W.x, W.z) - 2, f = Frame(items, W.x, y, W.z, 0.9);
    for (var i = 0; i < 14; i++) {
      var z = -36 + i * 5.5, size = 1 - Math.abs(i - 5) / 12;
      for (var sd = -1; sd <= 1; sd += 2) {
        var pts = []; for (var k = 0; k <= 10; k++) { var t = k / 10; pts.push(new V3(sd * Math.sin(t * PI * 0.82) * 11 * size, Math.sin(t * PI * 0.6) * 15 * size + t * 2, 0)); }
        var g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.7 * size + 0.15, 8, false), gp = g.attributes.position;
        for (var q = 0; q < gp.count; q++) { var s = 1 - Math.floor(q / 9) / 16 * 0.75; var cx2 = gp.getX(q); gp.setX(q, cx2); void s; }
        f.add(g, 0, -1.5, z, 0, 0, sd * 0.05 + (r() - 0.5) * 0.1, 0xe8dcc4, S.HIDE);
      }
      f.add(new THREE.SphereGeometry(1.4 * size + 0.4, 10, 8), 0, -0.5, z, 0, 0, 0, 0xe0d4b8, S.HIDE);
      var wv = f.world(0, z); SE.addCircle(wv.x, wv.z, 1.4, 3, y);
    }
    // the skull, jaw agape
    var skull = new THREE.SphereGeometry(6, 26, 20), sp = skull.attributes.position, v = new V3();
    for (var j = 0; j < sp.count; j++) { v.fromBufferAttribute(sp, j); v.z *= 1.9; v.y *= 0.8; if (v.z > 4) { v.x *= 0.7; v.y *= 0.7; } if (Math.abs(Math.abs(v.x) - 3.6) < 1.6 && v.y > 0.5 && v.z > 0 && v.z < 4) v.multiplyScalar(0.86); sp.setXYZ(j, v.x, v.y, v.z); }
    skull.computeVertexNormals(); f.add(skull, 0, 2, -46, 0.2, 0, 0, 0xe8dcc4, S.HIDE);
    var jaw = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(-4, 0, 0), new V3(-3, -1, 6), new V3(0, -1.5, 12), new V3(3, -1, 6), new V3(4, 0, 0)]), 30, 0.9, 8, false);
    f.add(jaw, 0, -1, -50, -0.4, PI, 0, 0xe0d4b8, S.HIDE);
    for (var t2 = 0; t2 < 14; t2++) { var ta = t2 / 13; f.add(new THREE.ConeGeometry(0.35, 2.2, 6), (ta - 0.5) * 7, -1.8, -56 + Math.sin(ta * PI) * -3, PI, 0, 0, 0xf0e8d8, S.HIDE); }
    var sw = f.world(0, -46); SE.addCircle(sw.x, sw.z, 7, 10, y);
  }

  /* glass spires on the salt flat: fused by lightning */
  function glassBasin(glassItems) {
    var B = P.basin, r = K.rng(31);
    for (var i = 0; i < 34; i++) {
      var a = r() * PI * 2, d = Math.sqrt(r()) * B.r * 0.9, x = B.x + Math.cos(a) * d, z = B.z + Math.sin(a) * d, y = SE.ground(x, z) - 0.3, f = Frame(glassItems, x, y, z, r() * 6);
      var n = 3 + Math.floor(r() * 5);
      for (var k = 0; k < n; k++) { var h = 2 + r() * 9; var g = new THREE.CylinderGeometry(0.02, 0.3 + r() * 0.5, h, 5, 3); var gp = g.attributes.position; for (var q = 0; q < gp.count; q++) gp.setX(q, gp.getX(q) + Math.sin(gp.getY(q) * 0.8 + k) * 0.15); g.computeVertexNormals(); g.translate(0, h / 2, 0); f.add(g, (r() - 0.5) * 2, 0, (r() - 0.5) * 2, (r() - 0.5) * 0.6, 0, (r() - 0.5) * 0.6, [0x7ad8e8, 0x9ae8c8, 0xc8e8ff, 0x8ab8ff][k % 4], S.NONE, 0.15); }
      SE.addCircle(x, z, 1.5, 6, y);
      (SE.glassSpots = SE.glassSpots || []).push({ x: x, z: z, y: y });
    }
  }

  /* ---------------------------------------------------------------- build all */
  SE.buildTowns = function (c, look) {
    var scene = c.scene, out = {};
    var mat = SE.buildMat({ roughness: 0.88 }), glowMat = SE.buildMat({ roughness: 0.35, metalness: 0.5, glow: 2 });
    var glassMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.1, transmission: 0, transparent: true, opacity: 0.72, envMapIntensity: 2.0, clearcoat: 1 });
    function finish(items, m, cast) { if (!items.length) return null; var g = SE.surfMerge(items); var mesh = new THREE.Mesh(g, m); mesh.castShadow = cast !== false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; scene.add(mesh); return mesh; }
    function place(name, fn) { var items = [], glow = []; var res = fn(items, glow) || {}; finish(items, mat); res.glowMesh = finish(glow, glowMat); out[name] = res; }
    place('ashwell', ashwell); place('meridan', meridan); place('kettle', kettle); place('gully', redGully); place('kesh', tarnKesh);
    place('varesh', ulVaresh); place('colonnade', colonnade); place('spire', spire); place('obs', starTerrace);
    place('arch', whisperingArch); place('bones', wyrmRest);
    var gl = []; glassBasin(gl); finish(gl, glassMat);
    // the mirage well
    var mw = []; palmlessWell(mw, P.mirage.x + 18, P.mirage.z, 1); finish(mw, mat);
    // echo stones scattered through the ruins and wild places
    var echoes = [], eg = [], ei = 0;
    SE.ECHO_SPOTS = [[P.varesh.x + 18, P.varesh.z + 22], [P.varesh.x - 70, P.varesh.z - 40], [P.colonnade.x + 20, P.colonnade.z + 6], [P.spire.x + 16, P.spire.z + 26],
      [P.basin.x + 30, P.basin.z - 20], [P.bones.x - 20, P.bones.z + 10], [P.obs.x + 4, P.obs.z + 8], [P.arch.x, P.arch.z + 22]];
    SE.ECHO_SPOTS.forEach(function (s) { echoStone(echoes, eg, s[0], s[1], ei++); });
    finish(echoes, mat); out.echoGlow = finish(eg, glowMat);
    // sunstones in the wild
    var ss2 = [], sg = [];
    sunstone(ss2, sg, P.varesh.x + 90, P.varesh.z + 12, 'varesh'); sunstone(ss2, sg, P.gully.x - 60, P.gully.z + 30, 'gully'); sunstone(ss2, sg, P.bones.x - 50, P.bones.z - 40, 'bones');
    finish(ss2, mat); out.sunGlow = finish(sg, glowMat);
    out.mat = mat; out.glowMat = glowMat;
    SE.indexColliders();
    return out;
  };
  SE.geo = { block: block, cyl: cyl, lathe: lathe, extrude: extrude, archShape: archShape, archSolid: archSolid, cloth: cloth, pot: pot, sack: sack, crate: crate, column: column, dome: dome, wobble: wobble };
})();
