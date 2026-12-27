/* =====================================================================================
   SHATTERED EXPANSE · the builder's yard: parts that buildings are made of.
     SE.surfMerge(items)   many parts -> one compact geometry. A part can carry: color, surf (SE.S id), emissive,
                           base (ground height, for dirt at the foot), inside (lit only by its own rooms)
     B.wall(f, x, z, ry, len, H, ops, o)   a thick wall with real openings (doors, windows), plaster outside and limewash inside
     B.door / B.window / B.bay / B.roof / B.stair / B.dome
     SE.addFloor, SE.stand(x, z, y), SE.roofOver(x, z, y)   floors, stairs and roofs you can walk on or stand under
     SE.Doors(scene)       door leaves that swing open as someone comes near
     SE.put(name, x, y, z, yaw, h, inside)    a scanned prop, h metres tall
   ===================================================================================== */
(function () {
  'use strict';
  var SE = window.SE, K = OASIS.Kit, S = SE.S, PI = Math.PI, V3 = THREE.Vector3, B = SE.B = {};

  SE.surfMerge = function (items, def) {
    var nv = 0, ni = 0; items.forEach(function (it) { if (!it.geo.attributes.normal) it.geo.computeVertexNormals(); nv += it.geo.attributes.position.count; ni += it.geo.index ? it.geo.index.count : it.geo.attributes.position.count; });
    var P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), C = new Uint8Array(nv * 4), U = new Int16Array(nv * 2), E = new Uint8Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), o = 0, k = 0, c = new THREE.Color();
    items.forEach(function (it) {
      var g = it.geo, p = g.attributes.position, n = g.attributes.normal, vc = g.attributes.color, m = p.count, s = it.surf == null ? (def || 0) : it.surf, e = Math.round((it.emissive || 0) * 255), i; c.set(it.color == null ? 0xffffff : it.color);
      for (i = 0; i < m; i++) {
        var v = o + i; P[v * 3] = p.getX(i); P[v * 3 + 1] = p.getY(i); P[v * 3 + 2] = p.getZ(i); N[v * 4] = n.getX(i) * 127; N[v * 4 + 1] = n.getY(i) * 127; N[v * 4 + 2] = n.getZ(i) * 127;
        C[v * 4] = 255 * c.r * (vc ? vc.getX(i) : 1); C[v * 4 + 1] = 255 * c.g * (vc ? vc.getY(i) : 1); C[v * 4 + 2] = 255 * c.b * (vc ? vc.getZ(i) : 1); C[v * 4 + 3] = 255; E[v * 4] = e;
        U[v * 2] = s; U[v * 2 + 1] = it.inside ? -100 : it.base == null ? 600 : Math.max(0, Math.min(3000, (p.getY(i) - it.base) * 100));
      }
      if (g.index) { var a = g.index.array; for (i = 0; i < a.length; i++) I[k++] = a[i] + o; } else for (i = 0; i < m; i++) I[k++] = i + o;
      o += m;
    });
    var out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); out.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); out.setAttribute('emissive', new THREE.BufferAttribute(E, 4, true)); out.setAttribute('surf', new THREE.BufferAttribute(U, 2));
    out.setIndex(new THREE.BufferAttribute(I, 1)); out.computeBoundingSphere(); return out;
  };
  SE.surfId = function (g, id, inside) { var n = g.attributes.position.count, a = new Int16Array(n * 2); for (var i = 0; i < n; i++) { a[i * 2] = id; a[i * 2 + 1] = inside ? -100 : 600; } g.setAttribute('surf', new THREE.BufferAttribute(a, 2)); return g; };

  /* ---------------------------------------------------------------- floors, stairs, roofs */
  var FL = new Map(), RF = [];
  /* a flat or sloping top: centre (x, z), size w x d turned by ry, height y at the middle, rising by slope per metre along local +z */
  SE.addFloor = function (x, z, w, d, ry, y, slope) {
    var o = { x: x, z: z, hw: w / 2, hd: d / 2, c: Math.cos(ry || 0), s: Math.sin(ry || 0), y: y, k: slope || 0 }, r = Math.hypot(w, d) / 2;
    for (var gx = Math.floor((x - r) / 20); gx <= Math.floor((x + r) / 20); gx++) for (var gz = Math.floor((z - r) / 20); gz <= Math.floor((z + r) / 20); gz++) { var q = gx * 1000 + gz; if (!FL.has(q)) FL.set(q, []); FL.get(q).push(o); }
  };
  SE.stand = function (x, z, y) {
    var g = SE.ground(x, z), l = FL.get(Math.floor(x / 20) * 1000 + Math.floor(z / 20)); if (!l) return g;
    for (var i = 0; i < l.length; i++) { var o = l[i], dx = x - o.x, dz = z - o.z, lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c; if (Math.abs(lx) > o.hw || Math.abs(lz) > o.hd) continue; var h = o.y + lz * o.k; if (h > g && h <= y + 0.55) g = h; }
    return g;
  };
  SE.builtOver = function (x, z) { var l = FL.get(Math.floor(x / 20) * 1000 + Math.floor(z / 20)); return !!l && l.some(function (o) { var dx = x - o.x, dz = z - o.z; return Math.abs(dx * o.c - dz * o.s) < o.hw + 0.4 && Math.abs(dx * o.s + dz * o.c) < o.hd + 0.4; }); };
  SE.addRoof = function (x, z, w, d, ry, y0, y1) { RF.push({ x: x, z: z, hw: w / 2, hd: d / 2, c: Math.cos(ry || 0), s: Math.sin(ry || 0), y0: y0, y1: y1 }); };
  SE.roofOver = function (x, z, y) { for (var i = 0; i < RF.length; i++) { var o = RF[i], dx = x - o.x, dz = z - o.z; if (dx * dx + dz * dz > 900 || y < o.y0 - 0.6 || y > o.y1) continue; if (Math.abs(dx * o.c - dz * o.s) < o.hw && Math.abs(dx * o.s + dz * o.c) < o.hd) return o; } return null; };

  /* ---------------------------------------------------------------- walls with real openings */
  function opening(o) {                                   // outline from bottom left, over the top, to bottom right
    var r = o.w / 2, p = [], i, n = o.fine || 7; if (o.kind === 'rect') return [[-r, 0], [-r, o.h], [r, o.h], [r, 0]];
    if (o.kind === 'round') { p.push([-r, 0]); for (i = 0; i <= n * 2; i++) { var a = PI - i / (n * 2) * PI; p.push([Math.cos(a) * r, o.h - r + Math.sin(a) * r]); } p.push([r, 0]); return p; }
    // pointed, a little stilted: two arcs that meet at the top
    var sp = o.h - r * 1.28, R = r * 1.32, cx = R - r, top = Math.sqrt(R * R - cx * cx), k = (o.h - sp) / top; p.push([-r, 0]);
    for (i = 0; i <= n; i++) { var b = i / n * Math.acos(cx / R); p.push([cx - Math.cos(b) * R, sp + Math.sin(b) * R * k]); }
    for (i = n - 1; i >= 0; i--) { b = i / n * Math.acos(cx / R); p.push([-cx + Math.cos(b) * R, sp + Math.sin(b) * R * k]); } p.push([r, 0]); return p;
  }
  B.opening = opening;
  function vec(a) { return new THREE.Vector2(a[0], a[1]); }
  /* { front, back, sides }: the two faces and the jambs of a wall len long, H high and th thick, front at z = 0 */
  function wallGeo(len, H, ops, th, lean) {
    var out = [[-len / 2, 0]], holes = [], runs = [];
    ops.slice().sort(function (a, b) { return a.x - b.x; }).forEach(function (o) { var p = opening(o).map(function (q) { return [q[0] + o.x, q[1] + (o.y || 0)]; }); runs.push({ p: p, closed: !!o.y }); if (o.y) holes.push(p); else out = out.concat(p); });
    out.push([len / 2, 0], [len / 2, H], [-len / 2, H]);
    var s = new THREE.Shape(out.map(vec)); holes.forEach(function (h) { s.holes.push(new THREE.Path(h.map(vec))); });
    var front = new THREE.ShapeGeometry(s, 1), back = front.clone(), pb = back.attributes.position, nb = back.attributes.normal, ib = back.index.array, i;
    for (i = 0; i < pb.count; i++) { pb.setZ(i, -th); nb.setZ(i, -1); } for (i = 0; i < ib.length; i += 3) { var t = ib[i]; ib[i] = ib[i + 1]; ib[i + 1] = t; }
    var P = [], N = [], I = [];
    runs.forEach(function (q) { var p = q.closed ? q.p.concat([q.p[0]]) : q.p; for (var j = 0; j < p.length - 1; j++) { var a = p[j], b = p[j + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < 1e-5) continue; var nx = dy / l, ny = -dx / l, k = P.length / 3; P.push(a[0], a[1], 0, b[0], b[1], 0, a[0], a[1], -th, b[0], b[1], -th); for (var m = 0; m < 4; m++) N.push(nx, ny, 0); I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } });
    var sides = new THREE.BufferGeometry(); sides.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sides.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); sides.setIndex(I);
    if (lean) [front, sides].forEach(function (g) { var p = g.attributes.position; for (var i = 0; i < p.count; i++) if (p.getZ(i) > -0.01) p.setZ(i, (H - p.getY(i)) * lean); });
    return { front: front, back: back, sides: sides };
  }
  B.wallGeo = wallGeo;
  /* a wall standing at (x, z) in the building's frame, facing its own +z after turning by ry. ops: [{x, y, w, h, kind, fill}] */
  B.wall = function (f, x, z, ry, len, H, ops, o) {
    var th = o.th || 0.45, g = wallGeo(len, H, ops, th, o.lean == null ? 0.018 : o.lean), y = o.y || 0;
    f.add(g.front, x, y, z, 0, ry, 0, o.color, o.surf); if (ops.length) f.add(g.sides, x, y, z, 0, ry, 0, o.jamb || o.color, o.jambSurf == null ? o.surf : o.jambSurf);
    if (o.inside !== false) f.add(g.back, x, y, z, 0, ry, 0, o.insideColor || 0xd8c6a8, o.insideSurf == null ? S.FINE : o.insideSurf, 0, true);
    // the solid parts, split at every opening that reaches the floor
    if (o.solid !== false) {
      var cuts = ops.filter(function (q) { return !q.y; }).sort(function (a, b) { return a.x - b.x; }), a = -len / 2, c = Math.cos(ry), s = Math.sin(ry), oz = -th / 2;
      cuts.concat([{ x: len / 2, w: 0 }]).forEach(function (q) { var b = q.x - q.w / 2, l = b - a; if (l > 0.05) { var m = (a + b) / 2, lx = x + m * c + oz * s, lz = z - m * s + oz * c, v = f.world(lx, lz); SE.addBox(v.x, v.z, l, th, f.ry + ry, (o.top == null ? H : o.top) + y, f.y); } a = q.x + q.w / 2; });
    }
    return g;
  };

  /* ---------------------------------------------------------------- joinery */
  function bar(w, h, d) { return new THREE.BoxBufferGeometry(w, h, d); }
  /* a frame around an opening and a turned-wood lattice, or shutters, in it. at = [x, y, z, ry] of the opening's foot */
  /* the dark behind a window; behind about half of them lamps are lit at night */
  function behind(f, at) { var q = Math.sin((f.x + at[0]) * 12.9898 + (f.z + at[2]) * 78.233 + at[1] * 3.7 + at[3]) * 43758.5; return q - Math.floor(q) < 0.55 ? S.LIT : S.NONE; }
  B.window = function (f, at, w, h, o) {
    o = o || {}; var c = Math.cos(at[3]), s = Math.sin(at[3]), wood = o.color || 0x6b4a30; function put(g, lx, ly, lz, col, sf, rz, em, ry) { f.add(g, at[0] + lx * c + lz * s, at[1] + ly, at[2] - lx * s + lz * c, 0, at[3] + (ry || 0), rz || 0, col == null ? wood : col, sf == null ? S.WOOD : sf, em || 0, false, true); }
    var z = -0.2; put(bar(w + 0.16, 0.09, 0.30), 0, -0.05, -0.05); put(bar(0.07, h, 0.08), -w / 2 + 0.035, h / 2, z); put(bar(0.07, h, 0.08), w / 2 - 0.035, h / 2, z);
    if (o.shutters) { [-1, 1].forEach(function (sd) { var a = sd * (1.9 + (o.k || 0) * 0.5); put(bar(w / 2, h * 0.8, 0.045), sd * (w / 2 + Math.cos(1.25) * w * 0.25), h * 0.41, 0.03 + w * 0.22, o.paint || 0x3f7f86, S.WOOD, 0, 0, a); }); put(bar(w, h, 0.02), 0, h / 2, -0.42, 0x120c08, behind(f, at)); return; }
    var nx = Math.max(3, Math.round(w / 0.15)), ny = Math.max(4, Math.round(h * 0.9 / 0.17)), i; for (i = 1; i < nx; i++) put(bar(0.026, h * (1 - Math.pow(Math.abs(i / nx * 2 - 1), 3) * 0.25), 0.03), -w / 2 + i / nx * w, h * (0.5 - Math.pow(Math.abs(i / nx * 2 - 1), 3) * 0.125), z); for (i = 1; i < ny; i++) put(bar(w, 0.026, 0.026), 0, i / ny * h * 0.92, z + 0.014);
    if (o.dark) put(bar(w, h * 0.96, 0.02), 0, h * 0.48, -0.40, 0x140d08, behind(f, at));
  };
  /* a carved oriel that leans out over the street */
  B.bay = function (f, at, w, h, color) {
    var c = Math.cos(at[3]), s = Math.sin(at[3]); function put(g, lx, ly, lz, col, sf, ry) { f.add(g, at[0] + lx * c + lz * s, at[1] + ly, at[2] - lx * s + lz * c, 0, at[3] + (ry || 0), 0, col, sf, 0, false, true); }
    var d = 0.75, W = color || 0x7b5436, n = Math.round(w / 0.16), i; put(bar(w + 0.12, 0.14, d + 0.1), 0, 0, d / 2, W, S.WOOD); put(bar(w + 0.2, 0.12, d + 0.2), 0, h, d / 2, W, S.WOOD); put(bar(w, h * 0.34, d), 0, h * 0.17, d / 2, 0x9a6c46, S.CARVED); put(bar(w, h * 0.16, d), 0, h * 0.92, d / 2, 0x9a6c46, S.CARVED); put(bar(w - 0.12, h * 0.5, d - 0.14), 0, h * 0.59, d / 2, 0x140d08, behind(f, at));
    for (i = 0; i <= n; i++) put(bar(i % 4 ? 0.028 : 0.07, h * 0.5, 0.04), -w / 2 + i / n * w, h * 0.59, d - 0.02, W, S.WOOD); for (i = 0; i < 6; i++) put(bar(w, 0.026, 0.03), 0, h * (0.36 + i * 0.09), d - 0.005, W, S.WOOD);
    [-1, 1].forEach(function (sd) { for (i = 0; i < 5; i++) put(bar(0.04, h * 0.5, 0.028), sd * (w / 2 - 0.02), h * 0.59, 0.08 + i * d * 0.21, W, S.WOOD); for (i = 0; i < 6; i++) put(bar(0.03, 0.026, d), sd * (w / 2 - 0.005), h * (0.36 + i * 0.09), d / 2, W, S.WOOD); put(bar(0.12, 0.42, 0.5), sd * w * 0.36, -0.22, 0.26, W, S.WOOD); });
    var cv = new THREE.CylinderBufferGeometry(0.02, w * 0.62, 0.34, 4, 1); cv.rotateY(PI / 4); cv.scale(1, 1, d / w * 1.15); put(cv, 0, h + 0.22, d / 2, 0x8a7a5c, S.WOOD);
  };

  /* ---------------------------------------------------------------- doors */
  var DOORS = SE.doors = [];
  /* a pair of leaves in an opening w x h whose foot is at the local point; they swing inwards */
  B.door = function (f, lx, lz, ry, w, h, kind) { var v = f.world(lx, lz); DOORS.push({ x: v.x, y: f.y + (f.floor || 0), z: v.z, ry: f.ry + ry, w: w, h: h, k: kind || 0, a: 0, set: -1 }); };
  function leafGeo(kind) {                                  // left leaf, hinge at x = 0, 1 wide, 1 tall in the same outline as a pointed arch
    var it = [], W = kind ? 0x5a3b28 : 0x7a5234, p = opening({ w: 2, h: 2.35, fine: 8 }).filter(function (q) { return q[0] <= 0.001; }).map(function (q) { return [q[0] + 1, q[1] / 2.35]; }); p.push([1, 0]);
    var g = new THREE.ExtrudeBufferGeometry(new THREE.Shape(p.map(vec)), { depth: 0.05, bevelEnabled: false }); g.translate(0, 0, -0.025); it.push({ geo: g, color: W, surf: S.WOOD });
    for (var i = 0; i < 3; i++) for (var sd = -1; sd <= 1; sd += 2) { it.push({ geo: K.xf(bar(0.92, 0.045, 0.02), 0.48, 0.12 + i * 0.27, sd * 0.034), color: 0x4a3a2c, surf: S.BRASS }); for (var j = 0; j < 5; j++) it.push({ geo: K.xf(new THREE.SphereBufferGeometry(0.022, 6, 4), 0.1 + j * 0.19, 0.12 + i * 0.27, sd * 0.046, 0, 0, 0, 1, 0.45, 1), color: 0xa9803c, surf: S.BRASS }); }
    [-1, 1].forEach(function (sd) { it.push({ geo: K.xf(new THREE.TorusBufferGeometry(0.07, 0.013, 6, 14), 0.86, 0.42, sd * 0.06, 0, 0, 0, 1, 0.45, 1), color: 0xb8903f, surf: S.BRASS }); });
    return SE.surfMerge(it);
  }
  SE.doorList = DOORS;
  SE.Doors = function (scene, mat) {
    var L = leafGeo(0), R = L.clone(), p = R.attributes.position, n = R.attributes.normal, ix = R.index.array, i, N = DOORS.length; for (i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); } for (i = 0; i < ix.length; i += 3) { var t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; }
    var im = [L, R].map(function (g) { var m = new THREE.InstancedMesh(g, mat, Math.max(1, N)); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; });
    var M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new V3(), s = new V3();
    function place(d, i) { [-1, 1].forEach(function (sd, k) { var hx = sd * d.w / 2, c = Math.cos(d.ry), sn = Math.sin(d.ry); e.set(0, d.ry + sd * -d.a, 0); q.setFromEuler(e); M.compose(v.set(d.x + hx * c, d.y, d.z - hx * sn), q, s.set(d.w / 2, d.h, d.w / 2)); im[k].setMatrixAt(i, M); }); d.set = d.a; }
    DOORS.forEach(place);
    return { update: function (dt, pos) { var ch = false; for (var i = 0; i < DOORS.length; i++) { var d = DOORS[i], dx = d.x - pos.x, dz = d.z - pos.z, r = 1.7 + d.w * 0.5, near = dx * dx + dz * dz < r * r && Math.abs(pos.y - d.y) < 3, w = near ? 1.85 : 0; if (Math.abs(d.a - w) > 0.004) { if (d.a < 0.02 && near && K.audio) K.audio.noise(0.5, { vol: 0.05, type: 'bandpass', freq: 320, slide: 210, q: 3 }); d.a += (w - d.a) * Math.min(1, dt * 5); if (Math.abs(d.a - w) < 0.01) d.a = w; } if (d.a !== d.set) { place(d, i); ch = true; } } if (ch) im.forEach(function (m) { m.instanceMatrix.needsUpdate = true; }); } };
  };

  /* ---------------------------------------------------------------- props and lamps */
  var LATE = [];
  var PS = { basket: S.CLOTH, tray: S.CLOTH, pillows: S.CLOTH, crate: S.WOOD, table: S.WOOD, stool: S.WOOD, barrel: S.WOOD };
  SE.put = function (name, x, y, z, yaw, h, inside, o) { LATE.push([name, x, y, z, yaw, h, inside, o]); };
  SE.placeProps = function (F, mat) {
    LATE.forEach(function (p) { var k = p[0] + (p[6] ? '@' : ''), t = F.types[k]; if (!t) { var g = [], i; for (i = 0; i < 3; i++) { var m = SE.model(p[0], i); if (m) { if (p[6]) m = m.clone(); g.push(SE.surfId(m, PS[p[0]] || S.NONE, p[6])); } } t = F.type(k, { parts: [{ mat: mat, geos: g }], h: Math.max(g[0].userData.h, 0.12), lod: [14, 50], far: p[6] ? 60 : 190, shadow: !p[6] }); t.mh = g[0].userData.h; } F.put(k, p[1], p[2], p[3], p[4], p[5] / t.mh, p[7]); });
    LATE = [];
  };
  SE.lamps = [];                                             // [x, y, z]: where lamp flames burn; the two nearest really light the room
  B.lamp = function (f, lx, ly, lz, chain, inside) { var v = f.world(lx, lz), y = f.y + ly; SE.put('hanglamp', v.x, y - 0.2, v.z, lx, 0.95 * (chain || 1), inside); f.add(new THREE.SphereBufferGeometry(0.045, 8, 6), lx, ly - 0.02, lz, 0, 0, 0, 0xffb050, S.NONE, 1, inside, true); SE.lamps.push([v.x, y, v.z]); };
  SE.LampLights = function (scene) {
    var L = [0, 1].map(function () { var l = new THREE.PointLight(0xffa24e, 0, 11, 2); scene.add(l); return l; }), t = 0;
    return { update: function (dt, pos, night, inside) { t += dt; var a = null, b = null, da = 1e9, db = 1e9; SE.lamps.forEach(function (q) { var d = (q[0] - pos.x) * (q[0] - pos.x) + (q[2] - pos.z) * (q[2] - pos.z) + (q[1] - pos.y - 1) * (q[1] - pos.y - 1); if (d < da) { b = a; db = da; a = q; da = d; } else if (d < db) { b = q; db = d; } }); [a, b].forEach(function (q, i) { var l = L[i], d = i ? db : da; if (!q || d > 900) { l.intensity = 0; return; } l.position.set(q[0], q[1] - 0.05, q[2]); l.intensity = (inside ? 1.25 : 0.25 + night * 1.5) * (0.92 + 0.08 * Math.sin(t * 9 + i * 2) * Math.sin(t * 5.3)) * Math.min(1, (900 - d) / 300); }); } };
  };
})();
