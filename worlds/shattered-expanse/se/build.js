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
  var V3 = THREE.Vector3, B = SE.B;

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
  /* stepped merlons along a line (parapet) */
  function merlons(len, size, gap) {
    var list = [], n = Math.max(1, Math.floor(len / (size + gap))), q = size / 2, s = new THREE.Shape([[-q, 0], [q, 0], [q, size * 0.55], [q * 0.62, size * 0.55], [q * 0.62, size * 0.98], [q * 0.24, size * 0.98], [q * 0.24, size * 1.35], [-q * 0.24, size * 1.35], [-q * 0.24, size * 0.98], [-q * 0.62, size * 0.98], [-q * 0.62, size * 0.55], [-q, size * 0.55]].map(function (p) { return new THREE.Vector2(p[0], p[1]); }));
    for (var i = 0; i < n; i++) { var g = new THREE.ExtrudeBufferGeometry(s, { depth: size * 0.5, bevelEnabled: false }); g.translate(-len / 2 + (i + 0.5) * len / n, 0, -size * 0.25); list.push(g); }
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
      x: x, y: y, z: z, ry: ry || 0, items: items,
      /* inside: part of a room (no sky light, no weather). fine: small detail, not drawn from far away */
      add: function (geo, lx, ly, lz, rx, rry, rz, color, surf, em, inside, fine) {
        var g = K.xf(geo, lx, ly, lz, rx, rry, rz); g.applyMatrix4(m);
        items.push({ geo: g, color: color, surf: surf, emissive: em || 0, base: f.ground == null ? y + 0.3 : f.ground, inside: !!inside, fine: !!fine, x: x, z: z });
        return f;
      },
      world: function (lx, lz) { var v = new V3(lx, 0, lz).applyMatrix4(m); return v; },
      box: function (lx, lz, w, d, h) { var v = f.world(lx, lz); SE.addBox(v.x, v.z, w, d, ry || 0, h || 6, y); }
    };
    return f;
  }
  SE.Frame = Frame;
  function groundMin(x, z, w, d, ry) { var c = Math.cos(ry), s = Math.sin(ry), m = 1e9; [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].forEach(function (k) { var lx = k[0] * w / 2, lz = k[1] * d / 2; m = Math.min(m, SE.ground(x + lx * c + lz * s, z - lx * s + lz * c)); }); return m; }

  var PLASTERS = [0xc9a47c, 0xbd9468, 0xd0b18a, 0xb68a62, 0xc9ab86, 0xdcc6a4, 0xab8059, 0xc49a74];
  var CLOTHS = [0xb88a48, 0x4b6184, 0x94503f, 0x5b8784, 0xd6c8ae, 0x7f5a6c, 0xa9704a, 0x64806a];
  var WOOD = 0x7a5a3e, DOOR = 0x5a3a26, DARK = 0x1a120c;

  /* ---------------------------------------------------------------- building types */
  function groundMax(x, z, w, d, ry) { var c = Math.cos(ry), s = Math.sin(ry), m = -1e9; for (var i = -2; i <= 2; i++) for (var j = -2; j <= 2; j++) { var lx = i * w / 4, lz = j * d / 4; m = Math.max(m, SE.ground(x + lx * c + lz * s, z - lx * s + lz * c)); } return m; }
  function box(w, h, d) { return new THREE.BoxBufferGeometry(w, h, d); }
  function slab(w, d, cell) { var g = new THREE.PlaneBufferGeometry(w, d, Math.max(1, Math.round(w / (cell || 4))), Math.max(1, Math.round(d / (cell || 4)))); g.rotateX(-PI / 2); return g; }
  /* parapet cap: a rounded lip of plaster along a wall top */
  function cap(len, th) { var g = new THREE.CylinderBufferGeometry(th / 2 + 0.05, th / 2 + 0.05, len, 7, Math.max(1, Math.round(len / 3)), false, -PI / 2, PI); g.rotateZ(PI / 2); g.scale(1, 0.62, 1); return g; }
  var PAINT = [0x3f7f86, 0x47708c, 0x5f8a63, 0x8a4a34, 0x6b4a30, 0x6b4a30], LIME = [0xd8c6a8, 0xc9b393, 0xcfa98a, 0xb9c2b4, 0xd4b98e];
  /* furnish a room: rugs and cushions on the floor, chests, jars, brass, a hearth, a hanging lamp. The middle stays clear to walk in */
  function furnish(f, w, d, H, r, kind) {
    var hw = w / 2 - 0.45, hd = d / 2 - 0.45, y = f.floor + 0.012;
    function put(n, lx, lz, h, yaw, up) { var v = f.world(lx, lz); SE.put(n, v.x, f.y + y + (up || 0), v.z, f.ry + (yaw || 0), h, true); }
    function rug(lx, lz, a, b, col, ry) { f.add(slab(a, b, 9), lx, y + 0.006, lz, 0, ry || 0, 0, col, S.RUG, 0, true); }
    rug(0, -0.2, Math.min(3.4, w * 0.5), Math.min(4.4, d * 0.55), 0xffffff, 0);
    B.lamp(f, 0, H - 1.0, -0.2, 1, true);
    // sleeping or sitting platform along the back wall
    var bw = w * 0.46, bx = (r() < 0.5 ? -1 : 1) * (hw - bw / 2); f.add(box(bw, 0.42, 1.15), bx, y + 0.21, -hd + 0.58, 0, 0, 0, 0xc4a27c, S.FINE, 0, true); f.add(box(bw - 0.06, 0.14, 1.08), bx, y + 0.49, -hd + 0.6, 0, 0, 0, CLOTHS[Math.floor(r() * 8)], S.CLOTH, 0, true); put('pillows', bx - bw * 0.25, -hd + 0.45, 0.42, 0.3, 0.55); if (r() < 0.6) put('pillows', bx + bw * 0.28, -hd + 0.45, 0.4, -0.5, 0.55);
    var ox = bx > 0 ? -1 : 1;
    // shelf niche with pots
    f.add(box(1.7, 0.06, 0.34), ox * (hw - 0.95), y + 1.45, -hd + 0.18, 0, 0, 0, 0x6b4a30, S.WOOD, 0, true); f.add(box(1.7, 0.06, 0.34), ox * (hw - 0.95), y + 1.95, -hd + 0.18, 0, 0, 0, 0x6b4a30, S.WOOD, 0, true);
    var SM = ['bluevase', 'brassvase', 'whitevase', 'brassvase3', 'jug', 'brasspot', 'bowl', 'goblets']; for (var i = 0; i < 6; i++) put(SM[Math.floor(r() * 8)], ox * (hw - 0.35 - (i % 3) * 0.55), -hd + 0.18, i % 2 ? 0.26 : 0.32, r() * 6, i < 3 ? 1.49 : 1.99);
    put('chest', ox * (hw - 0.75), -hd + 0.42, 0.62, 0); put(r() < 0.5 ? 'barrel' : 'planter', ox * (hw - 0.35), hd - 0.4, r() < 0.5 ? 0.9 : 0.55, r()); put('basket', -ox * (hw - 0.45), hd - 0.5, 0.5, r() * 6);
    if (kind === 1 && w > 6) put('wheel', -ox * (hw - 0.75), 0.2, 1.25, ox * 1.4); else { put('table', -ox * (hw - 0.5), 0.3, 0.62, PI / 2); put('bowl', -ox * (hw - 0.5), 0.1, 0.1, 0, 0.63); put('pomegranate', -ox * (hw - 0.52), 0.12, 0.09, 1, 0.68); put('jug', -ox * (hw - 0.5), 0.62, 0.27, 2, 0.63); put('stool', -ox * (hw - 1.25), 0.5, 0.45, 1); }
    if (d > 6.5) { put('tray', ox * (hw - 0.4), 0.6, 0.16, 0.2); put('bucket', ox * (hw - 0.35), 1.2, 0.5, 0.5); }
    put('plate', 0.1, -0.1, 0.05, 0, 0.02); put('goblets', 0.35, -0.3, 0.17, 2, 0.02);
    f.add(box(1.5, 1.05, 0.02), -ox * (hw + 0.02), y + 1.75, -hd * 0.45, 0, PI / 2, 0, 0xffffff, S.RUG, 0, true);
  }
  /* house: thick mud-brick walls with real doors and windows; the ground floor can be entered */
  function house(items, x, z, ry, o) {
    o = o || {}; var r = K.rng(o.seed || (x * 7 + z * 13)), w = o.w || 6 + r() * 3, d = o.d || 6 + r() * 2.6, floors = o.floors || 1 + Math.floor(r() * 2.2), fh = 3.2, th = 0.5;
    var lo = groundMin(x, z, w, d, ry) - 0.5, fl = groundMax(x, z, w, d, ry) + 0.12, f = Frame(items, x, lo, z, ry), F0 = f.floor = fl - lo, col = o.color || PLASTERS[Math.floor(r() * PLASTERS.length)], sf = [S.FINE, S.FINE, S.PLASTER, S.BRICK, S.FINE][Math.floor(r() * 5)], H = F0 + floors * fh, top = H + 0.95, paint = PAINT[Math.floor(r() * 6)];
    f.ground = (fl + lo + 0.5) / 2;
    var dx = (r() - 0.5) * (w - 3.4), dw = 1.45, dh = 2.45, front = [{ x: dx, y: 0, w: dw, h: F0 + dh, kind: 'point' }], stair = floors === 1 && (o.stair || r() < 0.45), wins = [];
    function add(list, x1, y1, ww, hh, at, sty) { list.push({ x: x1, y: y1, w: ww, h: hh, kind: sty === 2 ? 'rect' : 'point' }); wins.push([at, ww, hh, sty, y1 > F0 + fh]); }
    var sty = r() < 0.3 ? 2 : 1, fz = d / 2, i, k, bayAt = null;
    // front windows on every floor, one carved bay upstairs
    for (k = 0; k < floors; k++) { var y1 = F0 + k * fh + 1.0; [-1, 1].forEach(function (sd) { var wx = sd * w * 0.29; if (k === 0 && Math.abs(wx - dx) < 1.55) return; if (k === 1 && !bayAt && r() < 0.42) { bayAt = [wx, y1 - 0.1, fz, 0]; return; } add(front, wx, y1, 0.82, k ? 1.35 : 1.15, [wx, y1, fz, 0], sty); }); }
    var sides = [[], []], back = [];
    [0, 1].forEach(function (q) { for (k = 0; k < floors; k++) for (i = -1; i <= 1; i += 2) { if (r() < (floors > 1 ? 0.22 : 0.4) || q === 1 && stair) continue; y1 = F0 + k * fh + 1.25; var sx = i * d * 0.24; add(sides[q], sx, y1, 0.66, 1.05, q ? [w / 2, y1, -sx, PI / 2] : [-w / 2, y1, sx, -PI / 2], sty); } });
    for (k = 1; k < floors; k++) [-1, 1].forEach(function (sd) { if (r() < 0.25) return; y1 = F0 + k * fh + 1.2; add(back, sd * w * 0.24, y1, 0.66, 1.05, [-sd * w * 0.24, y1, -d / 2, PI], sty); });
    var W0 = { th: th, color: col, surf: sf, insideColor: LIME[Math.floor(r() * 5)], top: H + 1.4 };
    B.wall(f, 0, d / 2, 0, w, H, front, W0); B.wall(f, 0, -d / 2, PI, w, H, back, W0); B.wall(f, -w / 2, 0, -PI / 2, d, H, sides[0], W0);
    B.wall(f, w / 2, 0, PI / 2, d, H, sides[1], stair ? Object.assign({}, W0, { solid: false }) : W0);
    if (stair) { f.box(w / 2 - th / 2, 0.7, th, d - 1.4, H + 1.4); f.box(w / 2 - th / 2, -d / 2 + 0.7, th, 1.4, H - 0.1); }
    wins.forEach(function (q, i) { B.window(f, q[0], q[1], q[2], { color: 0x6b4a30, shutters: q[3] === 2, paint: paint, k: r(), dark: q[4] }); });
    if (bayAt) B.bay(f, bayAt, 1.5, 1.95);
    // the walls lean in as they rise: close the notch that leaves at each corner
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { if (stair && q[0] > 0 && q[1] < 0) return; var g = box(0.5, H + 0.1, 0.5), p = g.attributes.position, j; for (j = 0; j < p.count; j++) { var out = p.getY(j) < 0 ? 0.018 * H : 0; p.setX(j, p.getX(j) + q[0] * out); p.setZ(j, p.getZ(j) + q[1] * out); } g.computeVertexNormals(); f.add(g, q[0] * (w / 2 - 0.245), H / 2, q[1] * (d / 2 - 0.245), 0, 0, 0, col, sf); });
    // plinth, door step and a moulded door surround
    f.add(box(w + 0.16, F0 + 0.06, d + 0.16), 0, F0 / 2 - 0.03, 0, 0, 0, 0, 0x9c7f61, S.OLD); f.add(slab(w - 0.7, d - 0.7), 0, F0 + 0.012, 0, 0, 0, 0, 0xb39474, r() < 0.5 ? S.PAVE : S.CLAY, 0, true);
    f.add(box(dw + 0.9, 0.2, 0.75), dx, F0 - 0.10, fz + 0.3, 0, 0, 0, 0xa98a68, S.OLD); f.add(box(dw + 1.3, 0.2, 1.2), dx, F0 - 0.30, fz + 0.45, 0, 0, 0, 0x9c7f61, S.OLD);
    f.add(extrude(archShape(dw + 0.62, dh + 0.42, dw, dh, true), 0.13, 0.015), dx, F0, fz + 0.09, 0, 0, 0, r() < 0.4 ? 0xe2d2b4 : 0xb08d68, r() < 0.5 ? S.CARVED : S.ASHLAR);
    B.door(f, dx, fz - 0.3, 0, dw, dh, 0); var fv = f.world(0, 0); SE.addFloor(fv.x, fv.z, w + 0.2, d + 0.2, ry, fl); var sv = f.world(dx, fz + 0.4); SE.addFloor(sv.x, sv.z, dw + 1.2, 1.3, ry, fl - 0.12); SE.addRoof(fv.x, fv.z, w - 0.5, d - 0.5, ry, fl, fl + fh - 0.35);
    // ceilings: palm beams and matting; the roof, its parapet and beam ends
    for (k = 1; k <= floors; k++) { var cy = F0 + k * fh; f.add(box(w - 0.7, 0.16, d - 0.7), 0, cy - 0.12, 0, 0, 0, 0, k === floors ? 0xb99a75 : 0x8a6a48, k === floors ? S.CLAY : S.CLOTH, 0, k < floors); if (k === floors) f.add(slab(w - 0.7, d - 0.7).rotateX(PI), 0, cy - 0.21, 0, 0, 0, 0, 0x8a6a48, S.CLOTH, 0, true); if (k === 1) for (i = 0; i < Math.floor((d - 1) / 0.95); i++) { var bm = new THREE.CylinderBufferGeometry(0.075, 0.085, w - 0.8, 6, 1, true); bm.rotateZ(PI / 2); f.add(bm, 0, cy - 0.28, -d / 2 + 0.95 + i * 0.95, 0, 0, 0, 0x5f442e, S.WOOD, 0, true); } }
    SE.addFloor(fv.x, fv.z, w, d, ry, lo + H);
    var P4 = [[0, d / 2, 0, w], [0, -d / 2, PI, w], [-w / 2, 0, -PI / 2, d], [w / 2, 0, PI / 2, d]];
    P4.forEach(function (s, q) { var len = s[3], c = Math.cos(s[2]), sn = Math.sin(s[2]), off = 0; if (q === 3 && stair) { len -= 1.4; off = -0.7; } var ph = q < 2 ? 0.95 : 0.8, px = s[0] - sn * 0.16 + off * c, pz = s[1] - c * 0.16 - off * sn; f.add(box(len, ph, 0.32), px, H + ph / 2 - 0.01, pz, 0, s[2], 0, col, sf); f.add(cap(len, 0.32), px, H + ph - 0.01, pz, 0, s[2], 0, col, sf); });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { if (stair && q[0] > 0 && q[1] < 0) return; f.add(block(0.62, 1.5, 0.62, { wob: 0.03, batter: 0.22 }), q[0] * (w / 2 - 0.22), H - 0.02, q[1] * (d / 2 - 0.22), 0, 0, 0, col, sf); });
    for (k = 1; k <= floors; k++) for (i = 0; i < Math.floor((w - 0.8) / 0.95); i++) { var vx = -w / 2 + 0.8 + i * 0.95; if (bayAt && k === 2 && Math.abs(vx - bayAt[0]) < 0.9) continue; var ve = new THREE.CylinderBufferGeometry(0.075, 0.085, 0.42, 7); ve.rotateX(PI / 2); f.add(ve, vx, F0 + k * fh - 0.28, d / 2 + 0.12 + (H - F0 - k * fh) * 0.018, 0, 0, 0, 0x6f5138, S.WOOD, 0, false, true); }
    for (k = 1; k < floors; k++) [[0, d / 2, 0, w], [0, -d / 2, PI, w], [-w / 2, 0, -PI / 2, d], [w / 2, 0, PI / 2, d]].forEach(function (s) { f.add(box(s[3] + 0.1, 0.13, 0.16), s[0], F0 + k * fh + 0.02, s[1], 0, s[2], 0, 0xc2a07a, S.FINE); });
    // a carved band under the parapet on richer houses
    if (floors > 1 && r() < 0.55) f.add(box(w + 0.04, 0.42, 0.1), 0, H - 0.75, d / 2 + 0.03, 0, 0, 0, 0xd8c09a, S.CARVED);
    if (o.merlon || r() < 0.22) merlons(w - 0.9, 0.42, 0.3).forEach(function (g) { f.add(g, 0, H + 0.95, d / 2 - 0.16, 0, 0, 0, col, sf); });
    // roof life: wind tower, small dome, a cloth roof on poles, rugs over the edge, jars
    if (o.windTower || r() < 0.2) {
      var tx = (r() - 0.5) * w * 0.4, tz = -d * 0.24, tt = 3.4 + r() * 1.8; f.add(block(1.5, tt - 1.6, 1.5, { batter: 0.02, wob: 0.03 }), tx, H, tz, 0, 0, 0, col, sf); f.add(box(1.72, 0.16, 1.72), tx, H + tt - 1.55, tz, 0, 0, 0, 0xc7a47c, S.CARVED);
      for (i = 0; i < 4; i++) for (k = -1; k <= 1; k++) f.add(box(0.2, 1.4, 0.24), tx + (i % 2 ? k * 0.62 : (i - 1) * 0.62), H + tt - 0.8, tz + (i % 2 ? (i - 2) * 0.62 : k * 0.62), 0, 0, 0, col, sf); f.add(box(0.9, 1.4, 0.9), tx, H + tt - 0.8, tz, 0, 0, 0, 0x1a110b, S.NONE); f.add(block(1.8, 0.3, 1.8, { wob: 0.02, batter: 0.06 }), tx, H + tt - 0.1, tz, 0, 0, 0, col, sf);
    } else if (r() < 0.24) { var dr = Math.min(w, d) * 0.27; f.add(lathe([[dr + 0.12, 0], [dr + 0.12, 0.3], [dr, 0.42]], 24), 0, H, -d * 0.12, 0, 0, 0, col, sf); f.add(dome(dr, 'dome', 24), 0, H + 0.4, -d * 0.12, 0, 0, 0, r() < 0.3 ? 0x4a8a92 : 0xe0d0b4, r() < 0.3 ? S.TILE : S.FINE); }
    else if (r() < 0.6) { var c2 = CLOTHS[Math.floor(r() * CLOTHS.length)], cw = w * 0.56, cd = d * 0.5; f.add(cloth(cw, cd, 0.3, 0), 0, H + 2.25, 0, 0, 0, 0, c2, S.CLOTH, 0, false, true); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { f.add(cyl(0.035, 0.045, 2.15, 6), q[0] * cw * 0.47, H, q[1] * cd * 0.46, 0, 0, 0, WOOD, S.WOOD, 0, false, true); }); f.add(slab(cw * 0.8, cd * 0.7, 9), 0, H + 0.02, 0, 0, 0, 0, 0xffffff, S.RUG, 0, false, true); }
    if (r() < 0.5) { var hx = (r() < 0.5 ? -1 : 1) * w * 0.28; f.add(box(1.05, 1.7, 0.03), hx, H + 0.22, d / 2 + 0.03, 0, 0, 0, 0xffffff, S.RUG, 0, false, true); }
    for (i = 0; i < 3; i++) { var pv = f.world(-w / 2 + 0.8 + r() * 0.7, -d / 2 + 0.9 + i * 0.55); SE.put(['planter', 'whitevase', 'basket'][i], pv.x, lo + H, pv.z, r() * 6, 0.5 + r() * 0.25); }
    if (o.awning || r() < 0.45) { var cc = o.cloth || CLOTHS[Math.floor(r() * CLOTHS.length)]; f.add(cloth(2.7, 1.7, 0.25, 6), dx, F0 + 3.0, d / 2 + 0.92, 0, 0, 0, cc, S.CLOTH, 0, false, true); [-1.28, 1.28].forEach(function (px) { f.add(cyl(0.035, 0.05, F0 + 2.75, 6), dx + px, 0, d / 2 + 1.68, 0, 0, 0, WOOD, S.WOOD, 0, false, true); }); }
    // steps up the side to the roof
    if (stair) { var n = Math.ceil(H / 0.28), run = d - 1.5, sd2 = run / n; for (i = 0; i < n; i++) f.add(box(1.15, H * (i + 1) / n, sd2 + 0.01), w / 2 + 0.58, H * (i + 1) / n / 2, d / 2 - 0.1 - (i + 0.5) * sd2, 0, 0, 0, col, sf); f.add(box(1.15, H, 1.4), w / 2 + 0.58, H / 2, -d / 2 + 0.7, 0, 0, 0, col, sf); var rv = f.world(w / 2 + 0.58, d / 2 - 0.1 - run / 2), lv = f.world(w / 2 + 0.3, -d / 2 + 0.7); SE.addFloor(rv.x, rv.z, 1.2, run + 0.5, ry, lo + H / 2, -H / run); SE.addFloor(lv.x, lv.z, 2.2, 1.5, ry, lo + H); f.box(w / 2 + 0.58, -d / 2 + 0.7, 1.15, 1.4, H - 0.1); f.box(w / 2 + 0.58, -d * 0.12, 1.15, d * 0.5, H * 0.45); }
    // the doorstep
    var PO = ['planter', 'whitevase', 'basket', 'barrel', 'bucket', 'jug', 'bluevase']; for (i = 0; i < 2 + Math.floor(r() * 3); i++) { var q = f.world(dx + (r() < 0.5 ? -1 : 1) * (1.35 + i * 0.5), fz + 0.35 + r() * 0.3); SE.put(PO[Math.floor(r() * 7)], q.x, SE.ground(q.x, q.z) - 0.02, q.z, r() * 6, 0.45 + r() * 0.35); }
    if (floors === 1 && !stair && r() < 0.5) { var ld = f.world(-w / 2 - 0.35, 0.3); SE.put('ladder', ld.x, SE.ground(ld.x, ld.z), ld.z, ry + PI / 2, 2.6); }
    furnish(f, w - 1, d - 1, fh, r, Math.floor(r() * 2));
    return { f: f, w: w, d: d, H: H, y: lo };
  }
  SE.house = house;

  /* market stall: a timber frame, a sagging awning, and goods set out on trestles, mats and in baskets */
  function stall(items, x, z, ry, seed, goods) {
    var r = K.rng(seed), y = groundMin(x, z, 3, 2.5, ry) - 0.05, f = Frame(items, x, y, z, ry), cc = CLOTHS[seed % CLOTHS.length], gk = goods || 'pots', i; f.floor = 0;
    function put(n, lx, lz, h, up, yaw) { var v = f.world(lx, lz); SE.put(n, v.x, y + (up || 0) + 0.04, v.z, ry + (yaw == null ? r() * 6 : yaw), h); }
    f.add(box(3.0, 0.07, 1.0), 0, 0.92, 0.6, 0, 0, 0, 0x8a6442, S.WOOD); [[-1.35, 0.2], [1.35, 0.2], [-1.35, 1.0], [1.35, 1.0], [0, 0.2], [0, 1.0]].forEach(function (k) { f.add(box(0.08, 0.95, 0.08), k[0], 0.45, k[1], 0, 0, 0, 0x6b4a30, S.WOOD); });
    var skirt = new THREE.PlaneBufferGeometry(3.04, 0.82, 24, 2), sp = skirt.attributes.position; for (i = 0; i < sp.count; i++) sp.setZ(i, Math.sin(sp.getX(i) * 9) * 0.035 * (0.6 - sp.getY(i))); skirt.computeVertexNormals(); f.add(skirt, 0, 0.5, 1.12, 0, 0, 0, CLOTHS[(seed + 2) % CLOTHS.length], S.CLOTH);
    [[-1.5, 1.25], [1.5, 1.25], [-1.5, -1.05], [1.5, -1.05]].forEach(function (k) { f.add(cyl(0.045, 0.06, 2.6 + (k[1] > 0 ? 0 : 0.45), 7), k[0], 0, k[1], 0, 0, 0, 0x6f5138, S.WOOD); }); f.add(box(3.1, 0.06, 0.06), 0, 2.58, 1.25, 0, 0, 0, 0x6f5138, S.WOOD); f.add(box(3.1, 0.06, 0.06), 0, 3.02, -1.05, 0, 0, 0, 0x6f5138, S.WOOD);
    f.add(cloth(3.5, 2.7, 0.24, 7), 0, 3.02, 0.12, 0.15, 0, 0, cc, S.CLOTH); f.add(cloth(3.5, 2.7, 0.24, 7).rotateZ(PI).scale(-1, 1, 1), 0, 3.0, 0.12, 0.15, 0, 0, cc, S.CLOTH);
    var SP = [0xc8421a, 0xe0a020, 0x8a3216, 0xc8a050, 0x6f8a30, 0xd8702a, 0x5a2a1a, 0xe8d090];
    for (i = 0; i < 7; i++) {
      var gx = -1.26 + i * 0.42, gz = 0.6 + (i % 2 ? 0.2 : -0.2), up = 0.95;
      if (gk === 'spice') { f.add(lathe([[0, 0], [0.17, 0], [0.2, 0.14], [0.175, 0.15], [0.17, 0.1], [0, 0.1]], 14), gx, up, gz, 0, 0, 0, 0x9a7048, S.CLOTH, 0, false, true); f.add(lathe([[0.17, 0], [0.13, 0.07], [0.05, 0.19], [0, 0.23]], 14), gx, up + 0.1, gz, 0, 0, 0, SP[i], S.CLAY, 0, false, true); }
      else if (gk === 'cloth') { var roll = new THREE.CylinderBufferGeometry(0.1, 0.1, 0.85, 12); roll.rotateX(PI / 2); f.add(roll, gx, up + 0.1 + (i % 2) * 0.17, 0.6, 0, 0, 0, CLOTHS[(i + seed) % CLOTHS.length], S.CLOTH, 0, false, true); }
      else if (gk === 'glass') { if (i % 2) put('brassvase', gx, gz, 0.34, up); else f.add(pot(i * 7 + 3), gx, up, gz, 0, 0, 0, [0x3a98a8, 0x6ab888, 0xc8a83a, 0x2a6aa8][i % 4], S.NONE, 0.12, false, true); }
      else if (gk === 'fruit') { put('tray', gx, gz, 0.13, up, 0.2); for (var q = 0; q < 6; q++) put('pomegranate', gx + (q % 3 - 1) * 0.1, gz + (Math.floor(q / 3) - 0.5) * 0.12, 0.085 + r() * 0.02, up + 0.05); }
      else put(['bluevase', 'jug', 'whitevase', 'brasspot', 'brassvase3', 'bowl', 'goblets'][i], gx, gz, [0.36, 0.26, 0.34, 0.24, 0.3, 0.12, 0.2][i], up);
    }
    if (gk === 'cloth') for (i = 0; i < 3; i++) f.add(box(0.9, 1.25, 0.03), -1.0 + i, 1.95, -1.05, 0, 0, 0, 0xffffff, S.RUG);
    put('crate', -1.95, 0.9, 0.55, 0, 0.1); put('basket', -1.9, 1.75, 0.45); put('barrel', 1.95, 0.7, 0.85); f.add(sack(), 1.95, 0, 1.5, 0, r(), 0, 0xb89c74, S.CLOTH); f.add(sack(), 1.7, 0, 1.95, 0, r() * 3, 0, 0xa98d66, S.CLOTH); put(gk === 'pots' ? 'planter' : 'tray', 1.25, 1.75, gk === 'pots' ? 0.42 : 0.17);
    f.add(slab(1.7, 2.6, 9), 0, 0.075, 2.5, 0, 0, 0, 0xffffff, S.RUG); B.lamp(f, 0.9, 2.05, 0.9, 1, false);
    f.box(0, 0.6, 3.1, 1.1, 1.2); var front = f.world(0, 2.2); return { x: front.x, z: front.z, y: y, f: f };
  }
  SE.stall = stall;

  /* a great hall that can be entered: walls with doors and high windows, columns, a dome open to the room, lamps */
  function hall(f, w, d, H, o) {
    var y = f.floor, fv = f.world(0, 0), ry = f.ry, i, k, W0 = { th: o.th || 0.8, color: o.color, surf: o.surf, insideColor: o.inside || 0xd9c7a6, top: H + 1, y: 0 }, fr = o.doors.map(function (q) { return { x: q[0], y: 0, w: q[1], h: y + q[2], kind: 'point', fine: 10 }; }), T = [[], [], [], []], win = [];
    [[0, d / 2, 0, w], [0, -d / 2, PI, w], [-w / 2, 0, -PI / 2, d], [w / 2, 0, PI / 2, d]].forEach(function (s, q) { T[q] = q ? [] : fr.slice(); var n = Math.floor((s[3] - 2) / (o.step || 3)); for (i = 0; i < n; i++) { var u = (i - (n - 1) / 2) * (o.step || 3), hy = y + (o.sill || H - y - 3); if (!q && fr.some(function (p) { return hy < p.h + 0.4 && Math.abs(p.x - u) < p.w / 2 + 0.9; })) continue; T[q].push({ x: u, y: hy, w: o.ww || 1, h: o.wh || 2, kind: 'point' }); win.push([s[0] + u * Math.cos(s[2]), hy, s[1] - u * Math.sin(s[2]), s[2]]); } B.wall(f, s[0], s[1], s[2], s[3], H, T[q], W0); });
    win.forEach(function (q) { B.window(f, q, o.ww || 1, o.wh || 2, {}); }); o.doors.forEach(function (q) { B.door(f, q[0], d / 2 - 0.45, 0, q[1], q[2], 1); });
    f.add(slab(w - 1, d - 1), 0, y + 0.012, 0, 0, 0, 0, o.floorC || 0xb89c7c, o.floorS || S.PAVE, 0, true); SE.addFloor(fv.x, fv.z, w + 0.3, d + 0.3, ry, f.y + y); SE.addRoof(fv.x, fv.z, w - 0.8, d - 0.8, ry, f.y + y, f.y + H - 0.4);
    // the ceiling, with a round opening under the dome
    var R = o.dome || 0, sh = new THREE.Shape([[-w / 2 + 0.4, -d / 2 + 0.4], [w / 2 - 0.4, -d / 2 + 0.4], [w / 2 - 0.4, d / 2 - 0.4], [-w / 2 + 0.4, d / 2 - 0.4]].map(function (p) { return new THREE.Vector2(p[0], p[1]); })); if (R) { var ho = new THREE.Path(); ho.absarc(0, 0, R, 0, PI * 2, true); sh.holes.push(ho); }
    var up = new THREE.ShapeBufferGeometry(sh, 40), dn = up.clone(); up.rotateX(-PI / 2); dn.rotateX(PI / 2); dn.scale(1, 1, -1); var ix = dn.index.array; for (i = 0; i < ix.length; i += 3) { k = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = k; } dn.computeVertexNormals(); if (dn.attributes.normal.getY(0) > 0) { for (i = 0; i < ix.length; i += 3) { k = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = k; } dn.computeVertexNormals(); }
    f.add(up, 0, H, 0, 0, 0, 0, 0xb99a75, S.CLAY); f.add(dn, 0, H - 0.35, 0, 0, 0, 0, o.ceil || 0x9a6c46, S.CARVED, 0, true);
    if (R) { var inn = lathe([[R, -0.4], [R, 1.6], [R * 0.99, 1.7], [R * 0.93, 1.7 + R * 0.4], [R * 0.76, 1.7 + R * 0.7], [R * 0.45, 1.7 + R * 0.93], [0.01, 1.7 + R]], 40); var ii = inn.index.array; for (i = 0; i < ii.length; i += 3) { k = ii[i]; ii[i] = ii[i + 1]; ii[i + 1] = k; } var nn = inn.attributes.normal; for (i = 0; i < nn.count; i++) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i)); f.add(inn, 0, H, 0, 0, 0, 0, 0xffffff, S.TILE, 0, true); }
    // tiled dado round the room
    [[0, d / 2 - 0.83, PI, w - 1.6], [0, -d / 2 + 0.83, 0, w - 1.6], [-w / 2 + 0.83, 0, PI / 2, d - 1.6], [w / 2 - 0.83, 0, -PI / 2, d - 1.6]].forEach(function (s, q) { if (o.dado === false) return; var segs = q ? [[0, s[3]]] : (function () { var l = [], a = -s[3] / 2; fr.slice().sort(function (m, n) { return m.x - n.x; }).concat([{ x: s[3] / 2, w: 0 }]).forEach(function (p) { var b = p.x - p.w / 2 - (p.w ? 0.25 : 0); if (b - a > 0.2) l.push([-(a + b) / 2, b - a]); a = p.x + p.w / 2 + 0.25; }); return l; })(); segs.forEach(function (g) { f.add(box(g[1], 1.5, 0.05), s[0] + g[0] * Math.cos(s[2]), y + 0.76, s[1] - g[0] * Math.sin(s[2]), 0, s[2], 0, 0xffffff, S.TILE, 0, true); f.add(box(g[1], 0.14, 0.1), s[0] + g[0] * Math.cos(s[2]), y + 1.55, s[1] - g[0] * Math.sin(s[2]), 0, s[2], 0, 0xd8c09a, S.CARVED, 0, true); }); });
    (o.cols || []).forEach(function (q) { f.add(column(H - y - 0.35, o.colR || 0.36, 0, 1), q[0], y, q[1], 0, 0, 0, 0xdcc8a4, S.FINE, 0, true); var v = f.world(q[0], q[1]); SE.addCircle(v.x, v.z, (o.colR || 0.36) + 0.12, H, f.y); });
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
    wy = groundMax(wx, wz, 11, 11, 0.35) + 0.3; f = Frame(items, wx, wy - 1.2, wz, 0.35); f.floor = 1.2; f.ground = wy - 0.3; var i;
    f.add(block(11.6, 1.16, 11.6, { wob: 0.02, batter: 0 }), 0, 0, 0, 0, 0, 0, 0xa98a68, S.OLD);
    hall(f, 11, 11, 7.6, { color: 0xddc9a6, surf: S.FINE, doors: [[0, 2.3, 3.5]], dome: 4.2, step: 2.6, sill: 3.7, ww: 0.9, wh: 1.7, th: 0.7, floorS: S.TILE, floorC: 0xffffff, cols: [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]], colR: 0.3 });
    f.add(lathe([[5.2, 0], [5.2, 0.35], [4.75, 0.5], [4.7, 1.5], [4.9, 1.7], [4.5, 1.9]], 40), 0, 7.6, 0, 0, 0, 0, 0xd6c09a, S.CARVED);
    f.add(dome(4.5, 'ribbed', 48), 0, 9.4, 0, 0, 0, 0, 0x7fb0b4, S.TILE); f.add(finial(2.2), 0, 13.7, 0, 0, 0, 0, 0xb8903f, S.BRASS);
    [[0, 5.45, 0], [0, -5.45, PI], [-5.45, 0, -PI / 2], [5.45, 0, PI / 2]].forEach(function (s) { merlons(10.4, 0.55, 0.3).forEach(function (g) { f.add(g, s[0], 7.6, s[1], 0, s[2], 0, 0xddc9a6, S.FINE); }); f.add(box(11.1, 0.55, 0.1), s[0], 6.95, s[1] + 0.02 * Math.cos(s[2]), 0, s[2], 0, 0xd8c09a, S.CARVED); });
    // the porch: four pointed arches on a paved step
    f.add(arcade(4, 2.6, 4.6, 1.9, 3.7, 0.5, true), 0, 1.2, 8.0, 0, 0, 0, 0xddc9a6, S.FINE); f.add(box(10.8, 0.3, 3.0), 0, 5.95, 6.75, 0, 0, 0, 0x9a6c46, S.CARVED); f.add(box(11, 0.3, 3.1), 0, 6.2, 6.75, 0, 0, 0, 0xddc9a6, S.FINE); f.add(block(11.6, 1.16, 3.6, { wob: 0.01, batter: 0 }), 0, 0, 7.2, 0, 0, 0, 0xa98a68, S.OLD); f.add(slab(11.4, 3.4), 0, 1.17, 7.2, 0, 0, 0, 0xb89c7c, S.PAVE);
    [-1, 1].forEach(function (sd) { f.add(box(0.5, 4.6, 2.6), sd * 5.0, 3.5, 6.8, 0, 0, 0, 0xddc9a6, S.FINE); f.box(sd * 5.0, 6.8, 0.5, 2.6, 6); }); for (i = 0; i < 5; i++) f.box((i - 2) * 2.6, 8, 0.7, 0.5, 6);
    f.add(box(4, 0.4, 1.2), 0, 0.96, 9.4, 0, 0, 0, 0xa98a68, S.OLD); f.add(box(5, 0.4, 1.9), 0, 0.72, 9.6, 0, 0, 0, 0x9c7f61, S.OLD); var pv = f.world(0, 7.2), st = f.world(0, 9.6); SE.addFloor(pv.x, pv.z, 11.6, 3.7, 0.35, wy); SE.addFloor(st.x, st.z, 5, 2.2, 0.35, wy - 0.14, -0.12);
    SE.addRoof(pv.x, pv.z, 11, 3, 0.35, wy, wy + 4.5); B.lamp(f, -2.6, 4.2, 6.9, 1.2, false); B.lamp(f, 2.6, 4.2, 6.9, 1.2, false);
    // inside: the sacred well, benches, jars of the day's water
    f.add(lathe([[1.0, 0], [1.75, 0], [1.75, 0.35], [1.5, 0.42], [1.5, 0.85], [1.62, 0.95], [1.05, 0.95], [1.05, 0.3]], 32), 0, 1.2, 0, 0, 0, 0, 0xd8c6a2, S.CARVED, 0, true); var wd = new THREE.CircleBufferGeometry(1.1, 28); wd.rotateX(-PI / 2); f.add(wd, 0, 1.2 + 0.72, 0, 0, 0, 0, 0x1a5a68, S.NONE, 0.05, true); SE.addCircle(wx, wz, 1.75, 3, wy);
    [-1, 1].forEach(function (sd) { f.add(box(0.7, 0.45, 5.4), sd * 4.4, 1.43, 0, 0, 0, 0, 0xc4a27c, S.FINE, 0, true); f.add(box(0.66, 0.1, 5.3), sd * 4.4, 1.7, 0, 0, 0, 0, 0x2a6a88, S.CLOTH, 0, true); for (var q = 0; q < 3; q++) { var c = f.world(sd * 4.4, -1.8 + q * 1.8); SE.put('pillows', c.x, wy + 0.55, c.z, 0.35 + sd * PI / 2, 0.42, true); } B.lamp(f, sd * 2.4, 4.6, 0, 1.3, true); });
    for (i = 0; i < 7; i++) { var jv = f.world(-3 + i, -4.35); SE.put(['whitevase', 'bluevase', 'jug', 'brassvase', 'bluevase', 'whitevase', 'brasspot'][i], jv.x, wy, jv.z, i, 0.5 + (i % 3) * 0.12, true); }
    f.add(slab(2.2, 3.2, 9), 0, 1.22, 3.4, 0, 0, 0, 0xffffff, S.RUG, 0, true); SE.spots.push({ type: 'well', x: wx, z: wz, y: wy, r: 2.6, name: 'Wellhouse' });
    // a worn stone quay around the pool
    var qf = Frame(items, pool.x, pool.lvl - 1.5, pool.z, 0), qn = 40; qf.ground = pool.lvl;
    for (i = 0; i < qn; i++) { if (i % 10 === 3 || i % 10 === 4) continue; var a = i / qn * PI * 2, qr = pool.r + 1.6; qf.add(block(qr * PI * 2 / qn + 0.05, 2.1 + (i * 37 % 5) * 0.03, 1.5, { wob: 0.05, batter: 0, seed: i }), Math.cos(a) * qr, 0, Math.sin(a) * qr, 0, -a + PI / 2, 0, i % 3 ? 0xb39270 : 0xa5835f, S.ASHLAR); }
    // the market under the palms
    var stalls = [];
    [['spice', 3.25], ['fruit', 3.52], ['pots', 4.62], ['cloth', 4.90]].forEach(function (s, i) { var ca = Math.cos(s[1]), sa = Math.sin(s[1]), x = pool.x + ca * (pool.r + 8), z = pool.z + sa * (pool.r + 8); stalls.push(stall(items, x, z, Math.atan2(ca, sa), i + 3, s[0])); });
    // irrigated garden plots with mud walls
    for (var gx = 0; gx < 3; gx++) { var gf = Frame(items, A.x + 74 + gx * 18, SE.ground(A.x + 74 + gx * 18, A.z) - 0.2, A.z, 0); gf.add(block(16, 0.7, 0.5, { wob: 0.05 }), 0, 0, -26, 0, 0, 0, 0xc8a07a, S.BRICK); gf.add(block(16, 0.7, 0.5, { wob: 0.05 }), 0, 0, 24, 0, 0, 0, 0xc8a07a, S.BRICK); }
    SE.RAISE.sunstone(items, glow, A.x + 12, A.z - 30, 'ashwell');
    return { stalls: stalls, wellhouse: f.world(0, 8.7) };
  }

  function meridan(items, glow) {
    var M = P.meridan, R = M.r - 8, r = K.rng(77), y0 = M.y;
    // the city wall: an octagon of battered ashlar with round towers, a walk along the top and two great gates
    var sides = 8, gates = [5, 1], WC = 0xcfae82, RA = SE.RAISE;      // west-ish and east-ish faces
    for (var s = 0; s < sides; s++) {
      var a0 = s / sides * PI * 2 + PI / 8, a1 = (s + 1) / sides * PI * 2 + PI / 8, x0 = M.x + Math.cos(a0) * R, z0 = M.z + Math.sin(a0) * R, x1 = M.x + Math.cos(a1) * R, z1 = M.z + Math.sin(a1) * R;
      var mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(mx - M.x, mz - M.z), y = groundMin(mx, mz, len, 4, ry) - 0.6, f = Frame(items, mx, y, mz, ry), o = { color: WC, th: 1.7, walk: true }; f.ground = y + 0.6;
      if (gates.indexOf(s) >= 0) { var seg = len / 2 - 9.6; [-1, 1].forEach(function (sd) { RA.rampart(f, sd * (len / 2 - seg / 2), 0, 0, seg, 9, o); }); RA.gatehouse(f, { w: 6, h: 9, W: 13.4, H: 14, D: 5.4, color: 0xd6b88c, flag: 0xb28444 }); RA.wallStair(f, len / 2 - seg / 2, 0, 0, 9, 1.7, WC); }
      else RA.rampart(f, 0, 0, 0, len, 9, o);
      var ty = SE.ground(x0, z0) - 0.8, tf = Frame(items, x0, ty, z0, 0); tf.ground = ty + 0.8; RA.tower(tf, 0, 0, 3.4, 13, { color: 0xc8a67a });
    }
    // the Saffir palace: a raised hall with a great tiled onion dome, arcades and two slender towers
    var px = M.x + 34, pz = M.z - 26, py = groundMin(px, pz, 30, 26, 0) - 0.3, pf = Frame(items, px, py, pz, -0.2);
    var PF = pf.floor = 2.6, PC = 0xdfceb0; pf.ground = py + 0.4;
    pf.add(block(32, PF, 28, { batter: 0.0, wob: 0.02 }), 0, 0, 0, 0, 0, 0, 0xb99570, S.ASHLAR); pf.add(slab(31.8, 27.8), 0, PF + 0.01, 0, 0, 0, 0, 0xc4a684, S.PAVE);
    for (var stp = 0; stp < 9; stp++) pf.add(box(10, PF * (stp + 1) / 9, 0.46), 0, PF * (stp + 1) / 18, 14 + 3.9 - stp * 0.45, 0, 0, 0, 0xc8ab86, S.ASHLAR);
    var pc = pf.world(0, 0), ps = pf.world(0, 16.05); SE.addFloor(pc.x, pc.z, 32.2, 28.2, -0.2, py + PF); SE.addFloor(ps.x, ps.z, 10, 4.4, -0.2, py + PF / 2 + 0.1, -PF / 4.05);
    [-1, 1].forEach(function (sd) { pf.box(sd * 10.5, 13.8, 11, 0.4, PF - 0.3); pf.box(sd * 15.9, 0, 0.4, 28, PF - 0.3); pf.add(box(10.9, 0.75, 0.35), sd * 10.55, PF + 0.37, 13.7, 0, 0, 0, 0xd6c09a, S.CARVED); pf.add(box(0.35, 0.75, 27.6), sd * 15.75, PF + 0.37, 0, 0, 0, 0, 0xd6c09a, S.CARVED); pf.box(sd * 10.5, 13.7, 11, 0.4, PF + 1); pf.box(sd * 15.75, 0, 0.4, 28, PF + 1); }); pf.box(0, -13.9, 32, 0.4, PF + 1);
    var hf0 = Frame(items, pf.world(0, -1.5).x, py, pf.world(0, -1.5).z, -0.2); hf0.floor = PF; hf0.ground = py - 5;
    hall(hf0, 25, 17, 12.2, { color: PC, surf: S.FINE, doors: [[-6.8, 2.2, 3.8], [0, 3.2, 5.4], [6.8, 2.2, 3.8]], dome: 5.6, step: 3.4, sill: 5.6, ww: 1.1, wh: 2.4, th: 0.8, cols: [[-6.6, -4.4], [-6.6, 0], [-6.6, 4.4], [6.6, -4.4], [6.6, 0], [6.6, 4.4], [-10.4, -4.4], [10.4, -4.4], [-10.4, 4.4], [10.4, 4.4]], colR: 0.42 });
    // the loggia in front
    pf.add(arcade(7, 3.5, 7.4, 2.5, 6.3, 0.6, true), 0, PF, 10.8, 0, 0, 0, PC, S.FINE); pf.add(box(24.5, 0.4, 4.2), 0, PF + 7.2, 8.9, 0, 0, 0, 0x9a6c46, S.CARVED); pf.add(box(24.7, 0.4, 4.4), 0, PF + 7.6, 8.9, 0, 0, 0, PC, S.FINE); pf.add(box(24.6, 0.9, 0.12), 0, PF + 7.05, 11.14, 0, 0, 0, 0xffffff, S.TILE); for (var ar = 0; ar < 8; ar++) pf.box((ar - 3.5) * 3.5, 10.8, 0.95, 0.6, 9); var lg = pf.world(0, 9); SE.addRoof(lg.x, lg.z, 24, 4, -0.2, py + PF, py + PF + 7);
    merlons(23.6, 0.7, 0.4).forEach(function (g) { pf.add(g, 0, PF + 7.8, 10.9, 0, 0, 0, PC, S.FINE); pf.add(g, 0, 12.2, 6.8, 0, 0, 0, PC, S.FINE); pf.add(g, 0, 12.2, -9.8, 0, 0, 0, PC, S.FINE); });
    pf.add(box(25.1, 1.0, 0.12), 0, 11.2, 7.03, 0, 0, 0, 0xffffff, S.TILE);
    pf.add(lathe([[6.6, 0], [6.6, 0.5], [6.15, 0.7], [6.15, 2.6], [6.5, 2.8], [6.5, 3.2], [5.8, 3.4]], 44), 0, 12.2, -1.5, 0, 0, 0, 0xd6c09a, S.CARVED);
    for (var wn = 0; wn < 12; wn++) { var aw = wn / 12 * PI * 2; pf.add(archSolid(0.8, 1.6, true, 0.12), Math.cos(aw) * 6.16, 13.1, -1.5 + Math.sin(aw) * 6.16, 0, -aw + PI / 2, 0, 0x1a110b, S.NONE); }
    pf.add(dome(5.9, 'onion', 56), 0, 15.5, -1.5, 0, 0, 0, 0x7f9cc0, S.TILE); pf.add(finial(3.2), 0, 23.3, -1.5, 0, 0, 0, 0xb8903f, S.BRASS);
    [-1, 1].forEach(function (sd) {
      var tx = sd * 14.2, tz = 11.6; pf.add(cyl(1.25, 1.5, 20, 24), tx, PF, tz, 0, 0, 0, PC, S.FINE); [6, 12, 18].forEach(function (h) { pf.add(lathe([[1.5, 0], [1.62, 0.1], [1.62, 0.5], [1.4, 0.6]], 24), tx, PF + h, tz, 0, 0, 0, 0xffffff, S.TILE); });
      pf.add(lathe([[1.3, 0], [1.6, 0.4], [2.2, 0.9], [2.2, 1.7], [2.05, 1.7], [2.05, 1.1], [0, 1.1]], 24), tx, PF + 19, tz, 0, 0, 0, 0xd6c09a, S.CARVED); for (var q = 0; q < 8; q++) { var qa = q / 8 * PI * 2; pf.add(cyl(0.1, 0.12, 2.6, 8), tx + Math.cos(qa) * 1.15, PF + 20.1, tz + Math.sin(qa) * 1.15, 0, 0, 0, PC, S.FINE); }
      pf.add(cyl(0.5, 0.5, 2.6, 12), tx, PF + 20.1, tz, 0, 0, 0, 0x2a1c12, S.WOOD); pf.add(lathe([[1.5, 0], [1.6, 0.1], [1.6, 0.4], [1.3, 0.5]], 24), tx, PF + 22.7, tz, 0, 0, 0, 0xd6c09a, S.CARVED); pf.add(dome(1.35, 'onion', 24), tx, PF + 23.1, tz, 0, 0, 0, 0x7f9cc0, S.TILE); pf.add(finial(1.5), tx, PF + 24.8, tz, 0, 0, 0, 0xb8903f, S.BRASS); var tv = pf.world(tx, tz); SE.addCircle(tv.x, tv.z, 1.55, 28, py);
      var bl = pf.world(sd * 6.8, 13), pl; for (q = 0; q < 2; q++) { pl = pf.world(sd * (6.2 + q * 5), 12.6); SE.put('planter', pl.x, py + PF, pl.z, q, 1.1); } void bl;
      B.lamp(pf, sd * 3.5, PF + 5.2, 9.0, 1.6, false);
    });
    // the audience hall: a carpet up to the prince's seat, braziers, chests of tribute
    function hp(n, lx, lz, h, yaw, u) { var v = hf0.world(lx, lz); SE.put(n, v.x, py + PF + (u || 0) + 0.02, v.z, -0.2 + (yaw || 0), h, true); }
    hf0.add(slab(3.4, 12, 6), 0, PF + 0.03, 1.4, 0, 0, 0, 0xffffff, S.RUG, 0, true); [0, 1, 2].forEach(function (q) { hf0.add(box(8 - q * 1.2, 0.2, 3.4 - q * 0.6), 0, PF + 0.1 + q * 0.2, -6.4 - q * 0.2, 0, 0, 0, 0xd8c6a2, S.CARVED, 0, true); }); var dv = hf0.world(0, -6.6); SE.addFloor(dv.x, dv.z, 6, 2.6, -0.2, py + PF + 0.6); SE.addFloor(hf0.world(0, -6.4).x, hf0.world(0, -6.4).z, 8, 3.4, -0.2, py + PF + 0.2);
    hf0.add(box(2.6, 0.5, 1.2), 0, PF + 0.85, -6.9, 0, 0, 0, 0x7b5436, S.CARVED, 0, true); hf0.add(box(2.5, 0.16, 1.1), 0, PF + 1.18, -6.88, 0, 0, 0, 0xb8452a, S.CLOTH, 0, true); hf0.add(box(2.6, 1.3, 0.16), 0, PF + 1.7, -7.45, 0, 0, 0, 0x9a6c46, S.CARVED, 0, true); hp('pillows', -0.7, -7, 0.5, 0.2, 1.24); hp('pillows', 0.8, -7, 0.5, -0.3, 1.24);
    [-1, 1].forEach(function (sd) { for (var q = 0; q < 3; q++) hf0.add(box(1.7, 4.2, 0.04), sd * 11.6, PF + 5.0, -4.6 + q * 4.6, 0, PI / 2, 0, 0xffffff, S.RUG, 0, true); hp('chest', sd * 4.6, -7.2, 0.8, sd * -0.3); hp('brassvase', sd * 2.9, -5.3, 0.95); hp('bluevase', sd * 9.4, -7.2, 1.1); hp('bluevase', sd * 11.2, 6.8, 1.0); hf0.add(slab(3.6, 5.2, 9), sd * 9.6, PF + 0.03, 0, 0, 0, 0, 0xffffff, S.RUG, 0, true); hp('pillows', sd * 10.8, -1.4, 0.5, 1); hp('pillows', sd * 10.8, 1.2, 0.5, 2); hp('table', sd * 9.7, 0, 0.42, 0); hp('goblets', sd * 9.6, 0.1, 0.2, 0, 0.43); hp('brasspot', sd * 9.9, -0.2, 0.26, 0, 0.43); hp('barrel', sd * 11.6, -7, 0.95); B.lamp(hf0, sd * 6.6, PF + 5.4, 2.2, 1.6, true); B.lamp(hf0, sd * 3.4, PF + 5.0, -4.2, 1.6, true); });
    // the reservoir in the plaza: a deep stone basin, steps down to the water, a tiled fountain
    var pool = SE.POOLS[1], rf = Frame(items, pool.x, pool.lvl - 1.6, pool.z, 0); rf.ground = pool.lvl + 0.2;
    rf.add(lathe([[pool.r + 2.4, 0.6], [pool.r + 2.4, 1.95], [pool.r + 1.3, 1.95], [pool.r + 1.3, 2.35], [pool.r + 1.1, 2.5], [pool.r + 0.3, 2.5], [pool.r + 0.1, 2.35], [pool.r + 0.1, 1.5], [pool.r - 0.3, 1.5], [pool.r - 0.3, 0]], 72), 0, 0, 0, 0, 0, 0, 0xd0b48c, S.CARVED);
    rf.add(lathe([[2.2, 0], [2.2, 1.9], [2.4, 2.0], [2.4, 2.3], [0.7, 2.5], [0.45, 2.9], [0.4, 4.0], [0.9, 4.3], [1.5, 4.5], [1.55, 4.75], [0.35, 4.6], [0.25, 5.6], [0.6, 5.8], [0.62, 5.95], [0.1, 5.9], [0, 6.3]], 28), 0, 0, 0, 0, 0, 0, 0xd8c6a2, S.CARVED); rf.add(lathe([[2.42, 0], [2.42, 0.3]], 28), 0, 1.98, 0, 0, 0, 0, 0xffffff, S.TILE);
    for (var bi = 0; bi < 44; bi++) { var ba2 = bi / 44 * PI * 2; SE.addCircle(pool.x + Math.cos(ba2) * (pool.r + 0.7), pool.z + Math.sin(ba2) * (pool.r + 0.7), 0.9, 1.0, pool.lvl); }
    SE.addCircle(pool.x, pool.z, 2.4, 6, pool.lvl);
    SE.spots.push({ type: 'well', x: pool.x, z: pool.z, y: pool.lvl + 1, r: pool.r + 2.6, name: 'Reservoir' });
    // streets of houses: two rings, with a clear bazaar avenue from the west gate to the plaza
    var houses = 0, plots = [];
    for (var ring = 0; ring < 3; ring++) {
      var rr = 34 + ring * 24, n = 11 + ring * 8;
      for (var hI = 0; hI < n; hI++) {
        var a = hI / n * PI * 2 + ring * 0.3, hx = M.x + Math.cos(a) * rr + (r() - 0.5) * 4, hz = M.z + Math.sin(a) * rr + (r() - 0.5) * 4;
        // keep the avenues and the palace clear
        var ang = Math.atan2(hz - M.z, hx - M.x), avenueW = Math.abs(Math.sin(ang - (PI + PI / 8 + PI / 4 * 0.0))) * rr;
        if (Math.abs(((ang - (5.5 / 8 * PI * 2 + PI / 8)) + PI * 3) % (PI * 2) - PI) < 0.26) continue;    // west gate avenue
        if (Math.abs(((ang - (1.5 / 8 * PI * 2 + PI / 8)) + PI * 3) % (PI * 2) - PI) < 0.24) continue;    // east gate avenue
        if (Math.hypot(hx - px, hz - pz) < 27 || Math.hypot(hx - pool.x, hz - pool.z) < pool.r + 11) continue;
        if (rr + 10 > R - 4) { if (rr > R - 8) continue; }
        void avenueW;
        house(items, hx, hz, Math.atan2(M.x - hx, M.z - hz) + (r() - 0.5) * 0.3, { seed: houses * 17 + 3, floors: 1 + Math.floor(r() * 3), w: 6 + r() * 4, d: 6 + r() * 3 });
        houses++; plots.push([hx, hz, ring, hI]);
      }
    }
    // garden walls join the houses of a ring, with arched gateways into the lanes; washing and shade cloths hang between them
    for (var pi = 0; pi < plots.length; pi++) {
      var p0 = plots[pi], p1 = plots[pi + 1]; if (!p1 || p1[2] !== p0[2] || p1[3] !== p0[3] + 1) continue;
      var wl = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) - 8.4, wx = (p0[0] + p1[0]) / 2, wz = (p0[1] + p1[1]) / 2, wr = Math.atan2(-(p1[1] - p0[1]), p1[0] - p0[0]); if (wl < 1.2 || Math.hypot(wx - pool.x, wz - pool.z) < pool.r + 7) continue;
      var wy = groundMin(wx, wz, wl, 1, wr) - 0.25, wf = Frame(items, wx, wy, wz, wr), wc = PLASTERS[Math.floor(r() * 8)], gate = wl > 3.4; wf.ground = wy + 0.25; wf.floor = 0;
      if (gate) {
        var sl = (wl - 2.3) / 2; [-1, 1].forEach(function (k) { wf.add(block(sl + 0.1, 2.35, 0.42, { wob: 0.05, batter: 0.02 }), k * (1.15 + sl / 2), 0, 0, 0, 0, 0, wc, S.PLASTER); wf.add(cap(sl + 0.1, 0.42), k * (1.15 + sl / 2), 2.35, 0, 0, 0, 0, wc, S.PLASTER); wf.box(k * (1.15 + sl / 2), 0, sl, 0.5, 2.6); });
        wf.add(arcade(1, 2.5, 3.1, 1.6, 2.5, 0.5, true), 0, 0, 0, 0, 0, 0, wc, S.PLASTER); wf.add(cap(2.5, 0.5), 0, 3.1, 0, 0, 0, 0, wc, S.PLASTER); if (r() < 0.6) wf.add(box(2.3, 0.22, 0.06), 0, 2.78, 0.27, 0, 0, 0, 0xffffff, S.TILE);
        [-1, 1].forEach(function (k) { wf.box(k * 1.02, 0, 0.42, 0.5, 3.1); });
      } else { wf.add(block(wl + 0.4, 2.2, 0.42, { wob: 0.05, batter: 0.02 }), 0, 0, 0, 0, 0, 0, wc, S.PLASTER); wf.add(cap(wl + 0.4, 0.42), 0, 2.2, 0, 0, 0, 0, wc, S.PLASTER); wf.box(0, 0, wl, 0.5, 2.5); }
      // against the wall: jars, crates, sacks, a bench; above it washing on a line
      var out = r() < 0.5 ? 1 : -1, PN = ['planter', 'whitevase', 'jug', 'basket', 'barrel', 'crate', 'bluevase', 'bucket'], PHt = [0.7, 0.62, 0.5, 0.45, 0.85, 0.6, 0.6, 0.4], pn = 2 + Math.floor(r() * 3);
      for (var pk = 0; pk < pn; pk++) { var wn2 = Math.floor(r() * 8), lx = (r() < 0.5 ? -1 : 1) * (gate ? 1.7 + r() * Math.max(0.1, wl / 2 - 1.9) : r() * wl / 2), pw = wf.world(lx, out * (0.62 + r() * 0.35)); SE.put(PN[wn2], pw.x, wy + 0.27, pw.z, r() * 6, PHt[wn2] * (0.85 + r() * 0.3)); }
      if (gate && r() < 0.65) { var hh = 4.3 + r() * 0.5, hl = wl / 2 + 2.2; [-1, 1].forEach(function (k) { wf.add(cyl(0.04, 0.05, hh, 6), k * (wl / 2 - 0.1), 0, -out * 0.5, 0, 0, 0, 0x6b4a30, S.WOOD); }); wf.add(box(wl, 0.018, 0.018), 0, hh - 0.15, -out * 0.5, 0, 0, 0, 0xb8a078, S.CLOTH, 0, false, true); void hl; for (var cq = -wl / 2 + 0.5; cq < wl / 2 - 0.6; cq += 0.75 + r() * 0.4) { var ch = 0.7 + r() * 0.7, cg = new THREE.PlaneBufferGeometry(0.6, ch, 6, 6), cp = cg.attributes.position; for (var ci = 0; ci < cp.count; ci++) cp.setZ(ci, Math.sin(cp.getX(ci) * 11 + cq * 5) * 0.045 * (0.5 - cp.getY(ci) / ch)); cg.computeVertexNormals(); var cc3 = CLOTHS[Math.floor(r() * 8)]; wf.add(cg, cq, hh - 0.16 - ch / 2, -out * 0.5, 0, 0, 0, cc3, S.CLOTH, 0, false, true); wf.add(cg.clone().rotateY(PI), cq, hh - 0.16 - ch / 2, -out * 0.5 - 0.004, 0, 0, 0, cc3, S.CLOTH, 0, false, true); } }
    }
    // worn paving in the avenues and round the reservoir, with sand blown over its edges
    function pave(nu, nv, at, edge) {
      var P = [], I = [], q = K.rng(nu * 7 + nv); for (var i = 0; i <= nu; i++) for (var j = 0; j <= nv; j++) { var v = at(i / nu, j / nv), e = edge(i / nu, j / nv); P.push(v[0], SE.ground(v[0], v[1]) + 0.055 - Math.max(0, 0.16 - e * 0.5) * (0.4 + q() * 0.9) - (q() < 0.05 ? 0.02 : 0), v[1]); }
      for (i = 0; i < nu; i++) for (j = 0; j < nv; j++) { var o = i * (nv + 1) + j; I.push(o, o + 1, o + nv + 1, o + 1, o + nv + 2, o + nv + 1); }
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); if (g.attributes.normal.getY(nv + 3) < 0) { for (i = 0; i < I.length; i += 3) { var tq = I[i]; I[i] = I[i + 1]; I[i + 1] = tq; } g.setIndex(I); g.computeVertexNormals(); }
      items.push({ geo: g, color: 0xc4a580, surf: S.PAVE, emissive: 0, base: M.y - 1, inside: false, fine: false, x: M.x, z: M.z });
    }
    [5.5, 1.5].forEach(function (k) { var an = k / 8 * PI * 2 + PI / 8, c1 = Math.cos(an), s1 = Math.sin(an); pave(84, 14, function (u, v) { var d = 20 + u * (R - 21), w = (v - 0.5) * 9.6; return [M.x + c1 * d - s1 * w, M.z + s1 * d + c1 * w]; }, function (u, v) { return Math.min(1 - Math.abs(v - 0.5) * 2, u * 6, (1 - u) * 20) * 1.4; }); });
    pave(110, 9, function (u, v) { var an = u * PI * 2, d = pool.r + 2.3 + v * 9; return [pool.x + Math.cos(an) * d, pool.z + Math.sin(an) * d]; }, function (u, v) { return (1 - v) * 1.6; });
    // palms and planters along the avenues, a loaded cart, a sunshade for the water sellers
    [5.5, 1.5].forEach(function (k) { var an = k / 8 * PI * 2 + PI / 8, c1 = Math.cos(an), s1 = Math.sin(an); for (var d = 40; d < R - 12; d += 13) [-1, 1].forEach(function (sd) { if (k > 2) return; var x = M.x + c1 * d - s1 * sd * 6.2, z = M.z + s1 * d + c1 * sd * 6.2; SE.put('planter', x, SE.ground(x, z), z, d, 1.05); }); });
    // the grand bazaar: stalls lining the avenue from the west gate
    var stalls = [], wa = 5.5 / 8 * PI * 2 + PI / 8, goods = ['spice', 'cloth', 'glass', 'pots', 'fruit', 'spice', 'cloth', 'glass', 'pots', 'fruit'];
    for (var b = 0; b < 10; b++) {
      var d = 28 + Math.floor(b / 2) * 13, sd = b % 2 ? 1 : -1, ca = Math.cos(wa), sa = Math.sin(wa);
      var bx = M.x + ca * d - sa * sd * 7.5, bz = M.z + sa * d + ca * sd * 7.5;
      stalls.push(stall(items, bx, bz, Math.atan2(-sd * -sa, -sd * ca) + 0 * sd, b + 11, goods[b]));
      // shade sails strung over the avenue
      if (b % 2 === 0) { var sf = Frame(items, M.x + ca * d, SE.ground(M.x + ca * d, M.z + sa * d) + 5.2, M.z + sa * d, Math.atan2(sa, ca)); sf.add(cloth(9, 13, 0.6, 0), 0, 0, 0, 0, PI / 2, 0, CLOTHS[b % CLOTHS.length], S.CLOTH); }
    }
    SE.RAISE.sunstone(items, glow, M.x - 16, M.z + 14, 'meridan');
    return { stalls: stalls, palace: pf.world(0, 20.5), gateW: { x: M.x + Math.cos(wa) * R, z: M.z + Math.sin(wa) * R } };
  }

  /* ---------------------------------------------------------------- build all */
  SE.buildTowns = function (c, look) {
    var scene = c.scene, out = {};
    var mat = SE.buildMat({ roughness: 0.88 }); mat.shadowSide = THREE.DoubleSide; var glowMat = SE.buildMat({ roughness: 0.35, metalness: 0.5, glow: 2 });
    var glassMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.1, transmission: 0, transparent: true, opacity: 0.72, envMapIntensity: 2.0, clearcoat: 1 });
    // each settlement is cut into 40 m blocks, and each block into its shell, its small details and its rooms, so that only what can be seen is drawn
    var blocks = out.blocks = [];
    function finish(items, m, cast) {
      if (!items.length) return null; var cells = {}, first = null;
      items.forEach(function (it) { var g = it.geo; if (it.x == null) { g.computeBoundingSphere(); it.x = g.boundingSphere.center.x; it.z = g.boundingSphere.center.z; } var lv = it.inside ? 2 : it.fine ? 1 : 0, k = Math.floor(it.x / 40) + ',' + Math.floor(it.z / 40) + ',' + lv; (cells[k] = cells[k] || { lv: lv, a: [] }).a.push(it); });
      for (var k in cells) { var mesh = new THREE.Mesh(SE.surfMerge(cells[k].a), m), s = mesh.geometry.boundingSphere, lv = cells[k].lv; mesh.castShadow = cast !== false && lv < 2; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; scene.add(mesh); blocks.push({ m: mesh, x: s.center.x, z: s.center.z, far: [1e9, 95, 38][lv] + s.radius }); first = first || mesh; }
      return first;
    }
    out.cull = function (p) { for (var i = 0; i < blocks.length; i++) { var b = blocks[i], dx = b.x - p.x, dz = b.z - p.z; b.m.visible = dx * dx + dz * dz < b.far * b.far; } };
    function place(name, fn) { var items = [], glow = []; var res = fn(items, glow) || {}; finish(items, mat); res.glowMesh = finish(glow, glowMat); out[name] = res; }
    var R = SE.RAISE; SE.field = c.land.field;
    place('ashwell', ashwell); place('meridan', meridan); place('kettle', R.kettle); place('gully', R.redGully); place('kesh', R.tarnKesh);
    place('varesh', R.ulVaresh); place('colonnade', R.colonnade); place('spire', R.spire); place('obs', R.starTerrace); place('bones', R.wyrmRest);
    scene.add(R.whisperingArch(c.land.rockMat));
    var gl = [], crust = []; R.glassBasin(gl, crust); finish(gl, glassMat); finish(crust, mat);
    var mw = []; R.well(mw, P.mirage.x + 18, P.mirage.z, 1); finish(mw, mat);
    // echo stones scattered through the ruins and wild places
    var echoes = [], eg = [], ei = 0;
    SE.ECHO_SPOTS = [[P.varesh.x + 18, P.varesh.z + 22], [P.varesh.x - 70, P.varesh.z - 40], [P.colonnade.x + 20, P.colonnade.z + 6], [P.spire.x + 16, P.spire.z + 26],
      [P.basin.x + 30, P.basin.z - 20], [P.bones.x - 20, P.bones.z + 10], [P.obs.x + 4, P.obs.z + 8], [P.arch.x, P.arch.z + 22]];
    SE.ECHO_SPOTS.forEach(function (s) { R.echoStone(echoes, eg, s[0], s[1], ei++); });
    finish(echoes, mat); out.echoGlow = finish(eg, glowMat);
    // sunstones in the wild
    var ss2 = [], sg = [];
    R.sunstone(ss2, sg, P.varesh.x + 90, P.varesh.z + 12, 'varesh'); R.sunstone(ss2, sg, P.gully.x - 60, P.gully.z + 30, 'gully'); R.sunstone(ss2, sg, P.bones.x - 50, P.bones.z - 40, 'bones');
    finish(ss2, mat); out.sunGlow = finish(sg, glowMat);
    out.mat = mat; out.glowMat = glowMat;
    SE.indexColliders();
    return out;
  };
  SE.hall = hall;
  SE.geo = { box: box, slab: slab, cap: cap, merlons: merlons, arcade: arcade, finial: finial, groundMin: groundMin, groundMax: groundMax, archPath: archPath, block: block, cyl: cyl, lathe: lathe, extrude: extrude, archShape: archShape, archSolid: archSolid, cloth: cloth, pot: pot, sack: sack, crate: crate, column: column, dome: dome, wobble: wobble };
})();
