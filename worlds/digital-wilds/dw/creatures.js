/* =====================================================================================
   DIGITAL WILDS · creatures: procedural bodies + GPU animation for every animal in the Wilds.

   One species = one merged mesh built from a BODY PLAN and a few numbers (bestiary.js).
   Each vertex knows which body part it belongs to (torso, neck, head, jaw, tail, a leg,
   a wing, a tentacle), its joint, and how far along a chain it sits. The vertex shader
   animates walking, grazing, roaring, flapping, swimming and slithering from a handful of
   per-instance numbers, so a whole herd is ONE draw call (InstancedMesh).

   Plans: quad, biped, hexa, serpent, flyer, floater, fish, insect (+ wings on any plan)

   DW.Creatures.build(sp)        -> { geo, cols, uni }   geometry + hit spheres (unit space)
   DW.Creatures.pool(scene, sp, max) -> instanced renderer: pool.begin(); pool.put(a); pool.end()
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, DW = window.DW, V3 = THREE.Vector3, PI = Math.PI;
  var PART = { TORSO: 0, NECK: 1, HEAD: 2, JAW: 3, TAIL: 4, LEG: 5, WINGL: 11, WINGR: 12, BODY: 13, TENT: 14 };
  DW.PART = PART;
  var Cy = THREE.CylinderGeometry, Co = THREE.ConeGeometry, Sp = THREE.SphereGeometry, Bx = THREE.BoxGeometry, Oc = THREE.OctahedronGeometry, Ic = THREE.IcosahedronGeometry, To = THREE.TorusGeometry;
  /* transformed copy; spheres and cylinders remember their exact shape so sculpt.js can fuse them into one skin */
  function X(g, x, y, z, rx, ry, rz, sx, sy, sz) {
    var out = K.xf(g, x, y, z, rx, ry, rz, sx, sy, sz), pr = g.parameters || {}, t = g.type;
    // remember how far each vertex sits from base (0) to tip (1): keratin gradients and growth rings use it
    if ((t === 'ConeGeometry' || t === 'CylinderGeometry') && pr.height) { var ys = g.attributes.position.array, ly = new Float32Array(ys.length / 3); for (var li = 0; li < ly.length; li++) ly[li] = ys[li * 3 + 1] / pr.height + 0.5; out.userData.ly = ly; }
    else if (t === 'TorusGeometry') { var ts = pr.tubularSegments, ly2 = new Float32Array(g.attributes.position.count); for (var lj = 0; lj < ly2.length; lj++) ly2[lj] = (lj % (ts + 1)) / ts; out.userData.ly = ly2; }
    var Sx = sx || 1, Sy = sy == null ? Sx : sy, Sz = sz == null ? Sx : sz, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0));
    if (t === 'SphereGeometry' && (pr.phiLength == null || pr.phiLength >= PI * 2 - 1e-3) && (pr.thetaLength == null || pr.thetaLength >= PI - 1e-3)) {
      var m3 = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q));
      out.userData.prim = { t: 'e', c: [x || 0, y || 0, z || 0], m: Array.prototype.slice.call(m3.elements), r: [pr.radius * Sx, pr.radius * Sy, pr.radius * Sz] };
    } else if (t === 'CylinderGeometry') {
      var M = new THREE.Matrix4().compose(new V3(x || 0, y || 0, z || 0), q, new V3(Sx, Sy, Sz)), rs = (Sx + Sz) / 2;
      var a = new V3(0, -pr.height / 2, 0).applyMatrix4(M), b = new V3(0, pr.height / 2, 0).applyMatrix4(M);
      out.userData.prim = { t: 'c', a: [a.x, a.y, a.z], b: [b.x, b.y, b.z], ra: pr.radiusBottom * rs, rb: pr.radiusTop * rs };
    }
    return out;
  }
  function col3(h) { return new THREE.Color(h); }
  /* palette pass: data colours are saturated "toy" colours. Real animals sit in a narrow, earthy band:
     lower saturation, hues pulled a little toward ochre/umber, albedo between soot and cream. Glow stays vivid. */
  var _hsl = {};
  function natural(c, kind, sp) {
    c.getHSL(_hsl); var h = _hsl.h, s = _hsl.s, l = _hsl.l;
    var sMax = kind === 'accent' ? 0.46 : kind === 'belly' ? 0.26 : kind === 'horn' ? 0.22 : 0.4;
    var cold = sp && sp.biome === 'rimefang', exotic = sp && (sp.eyeGlow || sp.glowI);
    s = Math.min(s * (kind === 'accent' ? 0.7 : 0.6), sMax * (exotic ? 1.15 : 1));
    var dh = ((0.075 - h + 1.5) % 1) - 0.5; h = (h + dh * (kind === 'horn' ? 0.55 : cold ? 0.06 : 0.16) + 1) % 1;   // drift toward umber
    l = 0.035 + Math.pow(l, 1.12) * (kind === 'belly' ? 0.74 : kind === 'horn' ? 0.6 : 0.64);
    if (l > 0.34 && kind !== 'accent') l = 0.34 + (l - 0.34) * 0.4;   // even "white" coats sit well below paper white in full sun
    if (kind !== 'accent' && l > 0.28) s *= 1 - Math.min(1, (l - 0.28) / 0.3) * 0.5;   // pale coats and hides are near-neutral (no pastel toys)
    c.setHSL(h, s, l);
    if (kind === 'horn') c.lerp(col3(0x6e604c), 0.3);   // keratin: greyed ivory to horn-brown
    return c;
  }
  function hash(x, y, z) { var h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); }
  function vnoise(x, y, z) { return (K.noise2(x + z * 1.7, y - z * 0.6) + K.noise2(y * 1.3 - x * 0.4, z + x * 0.3)) * 0.5; }
  /* aim a cylinder (built along +Y) from a to b */
  function limb(a, b, r0, r1, seg) {
    var d = new V3().subVectors(b, a), L = d.length(), g = new Cy(r1, r0, L, seg || 7, 1);
    var ys = g.attributes.position.array, ly = new Float32Array(ys.length / 3); for (var li = 0; li < ly.length; li++) ly[li] = ys[li * 3 + 1] / L + 0.5; g.userData.ly = ly;
    g.translate(0, L / 2, 0);
    var q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q)); g.translate(a.x, a.y, a.z);
    g.userData.prim = { t: 'c', a: [a.x, a.y, a.z], b: [b.x, b.y, b.z], ra: r0, rb: r1 }; return g;
  }
  /* KERATIN / BONE: a curved, tapered tube grown from a root, the way horns, tusks, claws, spines and plates grow.
     Drop-in for X(new Co(r, len), cx, cy, cz, rx, ry, rz): same centre and aim, but the shaft bends (about its own
     local X by `bend`, sweeps sideways by `sweep`), tapers to a sharp tip, carries growth ridges near the root and
     can be flattened (flat < 1: plates, blades, frills). userData.ly = 0 root .. 1 tip (keratin gradient, breaks). */
  var _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
  function hornGeo(cx, cy, cz, rx, ry, rz, r, len, o) {
    o = o || {}; var n = o.n || 9, seg = o.seg || 8, bend = o.bend || 0, sweep = o.sweep || 0, flat = o.flat || 1, ridge = o.ridge == null ? 7 : o.ridge, pw = o.pow || 0.9;
    var q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0));
    var Y = new V3(0, 1, 0).applyQuaternion(q), Xa = new V3(1, 0, 0).applyQuaternion(q), Za = new V3(0, 0, 1).applyQuaternion(q);
    var step = len / n, p = new V3(cx, cy, cz).addScaledVector(Y, -len / 2), pos = [], ly = [], idx = [], d = new V3(), xa = new V3(), za = new V3(), off = new V3();
    for (var i = 0; i <= n; i++) {
      var t = i / n; _q1.setFromAxisAngle(Xa, bend * t); _q2.setFromAxisAngle(Za, sweep * t); _q1.premultiply(_q2);
      d.copy(Y).applyQuaternion(_q1); xa.copy(Xa).applyQuaternion(_q1); za.copy(Za).applyQuaternion(_q1);
      var rr = r * Math.pow(1 - t, pw) * (1 + (ridge && t < 0.75 ? 0.07 * Math.max(0, Math.sin(t * ridge * PI * 2)) * (1 - t / 0.75) : 0)) + (i === n ? 0 : r * 0.02);
      for (var j = 0; j <= seg; j++) {
        var a = j / seg * PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        off.copy(xa).multiplyScalar(ca * rr).addScaledVector(za, sa * rr * flat);
        pos.push(p.x + off.x, p.y + off.y, p.z + off.z); ly.push(t);
      }
      if (i < n) { _q1.setFromAxisAngle(Xa, bend * (t + 0.5 / n)); _q2.setFromAxisAngle(Za, sweep * (t + 0.5 / n)); _q1.premultiply(_q2); p.addScaledVector(d.copy(Y).applyQuaternion(_q1), step); }
    }
    for (i = 0; i < n; i++) for (j = 0; j < seg; j++) { var a0 = i * (seg + 1) + j, b0 = a0 + seg + 1; idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    g.userData.ly = new Float32Array(ly); g.userData.root = [cx - Y.x * len / 2, cy - Y.y * len / 2, cz - Y.z * len / 2];
    return g;
  }
  /* a tube through a list of points (lid margins, tendons): radius r(t) */
  function tubeGeo(pts, rf, seg) {
    seg = seg || 5; var pos = [], idx = [], ly = [], T = new V3(), N = new V3(), Bn = new V3(), prevN = null;
    for (var i = 0; i < pts.length; i++) {
      T.subVectors(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      if (!prevN) { N.set(0, 1, 0); if (Math.abs(T.y) > 0.9) N.set(1, 0, 0); } else N.copy(prevN);
      N.addScaledVector(T, -N.dot(T)).normalize(); prevN = N.clone(); Bn.crossVectors(T, N);
      var t = i / (pts.length - 1), r = rf(t);
      for (var j = 0; j <= seg; j++) { var a = j / seg * PI * 2; pos.push(pts[i].x + (N.x * Math.cos(a) + Bn.x * Math.sin(a)) * r, pts[i].y + (N.y * Math.cos(a) + Bn.y * Math.sin(a)) * r, pts[i].z + (N.z * Math.cos(a) + Bn.z * Math.sin(a)) * r); ly.push(t); }
    }
    for (i = 0; i < pts.length - 1; i++) for (j = 0; j < seg; j++) { var a0 = i * (seg + 1) + j, b0 = a0 + seg + 1; idx.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.userData.ly = new Float32Array(ly); return g;
  }
  /* an ellipsoid of radii (rx, ry along the bone, rz) centred at c with its long axis aimed along dir: muscle bellies, bone ends */
  function ell(c, dir, rx, ry, rz, seg) {
    var q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), dir.clone().normalize()), g = new Sp(1, seg || 10, seg ? Math.max(5, seg - 2) : 8);
    var m4 = new THREE.Matrix4().makeRotationFromQuaternion(q);
    g.scale(rx, ry, rz); g.applyMatrix4(m4); g.translate(c.x, c.y, c.z);
    var m3 = new THREE.Matrix3().setFromMatrix4(m4);
    g.userData.prim = { t: 'e', c: [c.x, c.y, c.z], m: Array.prototype.slice.call(m3.elements), r: [rx, ry, rz] }; return g;
  }

  /* ---------------------------------------------------------------- builder */
  /* EYES. An eyeball (the wet eye material: the shader paints iris, a species-shaped pupil, cornea gloss and a blink)
     seated under lids: a thin skin shell over the ball with an almond opening whose edge rolls in to a dark margin,
     so the eye reads as set into the face instead of a bead stuck on. ax: gaze axis (unit), r: ball radius.
     lid: { h, up, dn } opening half-angles (rad) or false for lidless eyes (fish, insects, snakes). */
  function eyeFrame(ax) { var u = new V3(0, 1, 0).cross(ax); if (u.lengthSq() < 1e-6) u.set(1, 0, 0); u.normalize(); return { w: ax, u: u, v: ax.clone().cross(u) }; }
  function eyeSet(B, sp, c, r, ax, o, lid) {
    ax = ax.clone().normalize();
    var eo = Object.assign({}, o, { mat: 2, em: sp.eyeGlow ? 1 : 0, eye: { c: [c.x, c.y, c.z], ax: ax, r: r } });
    var ball = B.add(X(new Sp(r, 14, 10), c.x, c.y, c.z), sp.eyeGlow ? B.c.glow : B.c.eye, eo), it = B.items[B.items.length - 1];
    (B.eyes = B.eyes || []).push({ x: c.x, y: c.y, z: c.z, r: r });
    if (lid === false) return ball;
    lid = lid || {};
    var F = eyeFrame(ax), NS = 16, ph = lid.h || 1.0, pu = lid.up || 0.62, pd = lid.dn || 0.56, pos = [], idx = [], edge = [];
    var RING = [[0, 1.02], [0.1, 1.15], [0.45, 1.17], [0.95, 1.12], [1.6, 1.0]];   // [angle past the opening, radius / r]: a rolled lip, then the shell sinks into the head
    function P(psi, phi, rr) { var sp1 = Math.sin(phi), cu = Math.cos(psi), sv = Math.sin(psi); return new V3().copy(c).addScaledVector(F.u, sp1 * cu * rr).addScaledVector(F.v, sp1 * sv * rr).addScaledVector(F.w, Math.cos(phi) * rr); }
    for (var i = 0; i < NS; i++) {
      var psi = i / NS * PI * 2, cu = Math.abs(Math.cos(psi)), sv = Math.sin(psi);
      var pe = (sv > 0 ? pu : pd) + (ph - (sv > 0 ? pu : pd)) * Math.pow(cu, 2.2);   // almond: pointed corners, fuller upper lid
      var full = 1 + 0.06 * Math.max(0, sv);
      for (var j = 0; j < RING.length; j++) { var q = P(psi, Math.min(2.2, pe + RING[j][0]), r * RING[j][1] * (j ? full : 1)); pos.push(q.x, q.y, q.z); }
      edge.push(P(psi, pe + 0.04, r * 1.07));
    }
    var NRg = RING.length;
    for (i = 0; i < NS; i++) for (var j2 = 0; j2 < NRg - 1; j2++) { var a0 = i * NRg + j2, b0 = ((i + 1) % NS) * NRg + j2; idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
    // wind outward (FrontSide): test one quad against the direction away from the eye centre
    var t0 = new V3().fromArray(pos, idx[0] * 3), t1 = new V3().fromArray(pos, idx[1] * 3), t2 = new V3().fromArray(pos, idx[2] * 3);
    if (new V3().subVectors(t1, t0).cross(new V3().subVectors(t2, t0)).dot(new V3().subVectors(t0, c).addScaledVector(F.w, -r * 0.3)) < 0) for (i = 0; i < idx.length; i += 3) { var tt = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = tt; }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    var lo = Object.assign({}, o, { soft: false, eyeRef: it, pat: true });
    B.add(g, B.c.hide, lo);
    edge.push(edge[0].clone(), edge[1].clone());
    B.add(tubeGeo(edge, function () { return r * 0.075; }, 4), B.c.lid, Object.assign({}, o, { soft: false, eyeRef: it }));
    return ball;
  }
  /* which pupil a species gets: 0 round (predators, primates, birds), 1 vertical slit (reptiles, wyverns, ambushers),
     2 horizontal bar (grazers), 3 beady / compound (fish, insects, arthropods) */
  function pupilType(sp, kind) {
    if (sp.pupil != null) return sp.pupil;
    var p = sp.plan, diet = String(sp.diet || ''), fam = String(sp.family || '');
    if (p === 'hexa' || p === 'insect' || p === 'floater' || p === 'fish') return 3;
    if (p === 'flyer') return kind === 4 ? 0 : 1;
    if (/ape|monk|mandrel/i.test(fam)) return 0;
    var hunter = sp.claws || sp.role === 'pack' || /grazer|anything|whatever|carrion|fish|frog|marrow|maw|wardling|hopper|insect|moth|burrower|serpent|blood|creature|ambush|living|drink|walks/i.test(diet);
    if (kind === 0 || kind === 3 || p === 'serpent') return 1;
    return hunter ? 0 : 2;
  }
  function Builder(sp) {
    var B = { items: [], cols: [] };
    var C = sp.colors;
    B.c = { hide: natural(col3(C[0]), 'hide', sp), belly: natural(col3(C[1]), 'belly', sp), accent: natural(col3(C[2]), 'accent', sp), horn: natural(col3(C[3] == null ? 0xd8cfb8 : C[3]), 'horn', sp), glow: col3(C[4] == null ? 0xffb040 : C[4]), dark: col3(0x0c0a0c) };
    B.c.hoof = B.c.horn.clone().lerp(col3(0x2a241e), 0.6);   // hooves: dark, scuffed keratin (not pale socks)
    B.c.dirt = B.c.hide.clone().lerp(col3(0x3a3024), 0.6).multiplyScalar(0.8);
    // iris colour by eye type: grazers deep brown, predators amber, reptiles/wyverns brass-gold, birds yellow-orange
    var pt = pupilType(sp, skinKind(sp)), eh = hash(sp.id.length, (sp.size || 1) * 7, (sp.colors[0] & 255) * 0.1);
    var IRIS = pt === 2 ? [0x3a2210, 0x2e1c0e, 0x45281a] : pt === 1 ? [0xa8862a, 0x9a6a1c, 0x8a8a34] : pt === 3 ? [0x1a1612, 0x24201a, 0x161a1a] : sp.plan === 'flyer' ? [0xc89a24, 0xb8701c, 0xa08a50] : [0xa0681c, 0x8a5a18, 0x6a4a1c];
    B.c.eye = sp.eyeColor != null ? col3(sp.eyeColor) : col3(IRIS[Math.floor(eh * 3) % 3]);
    B.c.lid = B.c.hide.clone().lerp(col3(0x0e0a08), 0.82);   // lid margin: dark, almost black skin (reads as an outline at range)
    /* add(geometry, colour, {part, pivot:[x,y,z], along:fn(x,y,z)|number, brk, em, pat, mat}) ; mat: 0 skin 1 keratin 2 eye 3 membrane 4 armour plate 5 fur tuft */
    B.add = function (g, color, o) {
      o = o || {}; if (typeof color === 'number') color = natural(col3(color), 'hide', sp);
      var mat = o.mat != null ? o.mat : color === B.c.horn ? 1 : 0;
      B.items.push({ g: g, color: color, part: o.part || 0, pivot: o.pivot || [0, 0, 0], along: o.along == null ? 0 : o.along, brk: o.brk || 0, em: o.em || 0, pat: !!o.pat, stump: o.stump || null, prim: g.userData && g.userData.prim, soft: o.soft, mat: mat, sub: !!o.sub, anat: !!(o.anat || o.sub), ly: g.userData && g.userData.ly, eye: o.eye || null, eyeRef: o.eyeRef || null }); return g;
    };
    B.col = function (x, y, z, r, part) { B.cols.push({ x: x, y: y, z: z, r: r, part: part }); };
    var pat = sp.pattern || 'plain', pf = sp.patScale || 1, cc = new THREE.Color();
    /* colour of a body part at a point: counter-shading + stripes / spots / bands / saddle / mottle */
    function colorAt(it, x, y, z, up, out) {
      out.copy(it.color);
      if (it.pat) {
        if (up < -0.25) out.lerp(B.c.belly, Math.min(1, (-up - 0.25) * 1.6));
        if (pat === 'stripes' && up > -0.2 && Math.sin(z * 5.5 * pf + Math.sin(y * 3) * 0.6) > 0.55) out.lerp(B.c.accent, 0.85);
        if (pat === 'spots' && up > -0.3 && vnoise(x * 4 * pf, y * 4 * pf, z * 4 * pf) > 0.66) out.lerp(B.c.accent, 0.8);
        if (pat === 'bands' && Math.sin(z * 3.2 * pf) > 0.7) out.lerp(B.c.accent, 0.75);
        if (pat === 'saddle' && up > 0.45) out.lerp(B.c.accent, 0.7);
        if (pat === 'mottle') out.lerp(B.c.accent, Math.max(0, vnoise(x * 2.5 * pf, y * 2.5, z * 2.5 * pf) - 0.45) * 1.6);
        out.multiplyScalar(0.9 + vnoise(x * 5, y * 5, z * 5) * 0.16);   // soft, continuous tone variation (no blotches)
        if (up > 0.45) out.multiplyScalar(1 - (up - 0.45) * 0.28);        // counter-shading: sun-side back a touch darker
      }
      if (it.em > 0 || it.mat === 2 || it.color === B.c.glow) return out;
      // a soft dark patch of skin around each eye (the orbit in shadow, dark periocular hair): eyes still read on the
      // far level of detail, where the eyeball itself is dropped
      if (B.eyes && it.color !== B.c.lid) for (var ei = 0; ei < B.eyes.length; ei++) {
        var E0 = B.eyes[ei], ed = Math.hypot(x - E0.x, y - E0.y, z - E0.z) / E0.r;
        if (ed < 2.8) out.multiplyScalar(1 - 0.5 * (1 - Math.max(0, Math.min(1, (ed - 1.0) / 1.8))));
      }
      // mouth line: dark lip skin along the seam between the muzzle and the lower jaw (reads at 5-25 m)
      if (B.headS && B.jaw && !sp.beak && (it.part === PART.HEAD || it.part === PART.JAW)) {
        var hs = B.headS, ml = Math.abs(y - (B.jaw[1] + 0.03 * hs)) / (0.065 * hs);
        if (ml < 1 && z - B.jaw[2] > 0.08 * hs && Math.abs(x - B.jaw[0]) > 0.06 * hs) out.lerp(B.c.lid, 0.65 * (1 - ml * ml));
      }
      // dust and dried mud climb the legs and smear the belly of anything that walks
      var gy = B.lockY || 0;
      if (gy > 0.25 && sp.plan !== 'flyer') {
        var dd = Math.max(0, 1 - y / (gy * 0.62)); dd = dd * dd * (0.55 + 0.45 * vnoise(x * 3, y * 6, z * 3));
        if (up < -0.5 && y < gy * 1.1) dd = Math.max(dd, (-up - 0.5) * 0.5 * vnoise(x * 2, y, z * 2 + 4));
        if (dd > 0) out.lerp(B.c.dirt, Math.min(0.75, dd * (it.mat === 1 ? 0.5 : 0.9)));
      }
      return out;
    }
    function alongAt(it, x, y, z) { return typeof it.along === 'function' ? Math.max(0, Math.min(1, it.along(x, y, z))) : it.along; }
    /* soft parts (skin over muscle) fuse into one sculpted surface; horns, teeth, eyes, wings, deco stay separate */
    function fusable(it) {
      if (!it.prim || it.soft === false || it.mat === 2 || it.mat === 1) return false;
      if (sp.plan === 'insect' || sp.plan === 'floater' || (sp.size || 1) < 0.3 || sp.sculpt === false) return false;
      if (it.part === PART.JAW || it.part === PART.WINGL || it.part === PART.WINGR || it.part === PART.TENT) return false;
      if (it.em > 0 || it.brk === 1 || it.brk === 4 || it.color === B.c.dark || it.color === B.c.glow) return false;
      return true;
    }
    B.merge = function (lodF) {   // lodF: coarser sculpt grid for the far level of detail
      var P = [], N = [], Cc = [], P1 = [], PV = [], P2 = [], PV2 = [], ST = [], I = [];
      var soft = [], hard = [];
      B.items.forEach(function (it) { if (fusable(it)) soft.push(it); else if (!it.anat) hard.push(it); });
      var role = sp.role, res = role === 'monster' || role === 'titan' ? 68 : (sp.size || 1) >= 0.9 ? 44 : 34;
      if (lodF) res = Math.max(18, Math.round(res * lodF));
      var S = null;
      if (soft.length >= 2 && DW.Sculpt) {
        // drop parts too thin for the grid back to plain geometry
        var size0 = 0; soft.forEach(function (it) { var p = it.prim; if (p.t === 'e') size0 = Math.max(size0, Math.abs(p.c[2]) + Math.max.apply(null, p.r), Math.abs(p.c[1]) + Math.max.apply(null, p.r)); else size0 = Math.max(size0, Math.abs(p.a[2]), Math.abs(p.b[2]), Math.abs(p.a[1]), Math.abs(p.b[1])); });
        var hEst = size0 * 2 / res;
        var keep = soft.filter(function (it) { var p = it.prim, rmin = p.t === 'e' ? Math.min.apply(null, p.r) : Math.min(p.ra, p.rb); if (rmin < hEst * (it.anat ? 0.75 : 0.6)) { if (!it.anat) hard.push(it); return false; } return true; });
        soft = keep;
        if (soft.length >= 2) {
          var prims = soft.map(function (it) { var p = it.prim; return p.t === 'e' ? { t: 'e', c: p.c.slice(), m: p.m.slice(), r: p.r.slice(), sub: it.sub } : { t: 'c', a: p.a.slice(), b: p.b.slice(), ra: p.ra, rb: p.rb, sub: it.sub }; });
          S = DW.Sculpt.fuse(prims, { res: res });
          var c2 = new THREE.Color();
          for (var n = 0, nv = S.pos.length / 3; n < nv; n++) {
            var x = S.pos[n * 3], y = S.pos[n * 3 + 1], z = S.pos[n * 3 + 2], up = S.nrm[n * 3 + 1];
            var o1 = soft[S.own1[n]], o2 = soft[S.own2[n]], w = S.w2[n];
            colorAt(o1, x, y, z, up, cc); if (o2 !== o1 && w > 0.01) cc.lerp(colorAt(o2, x, y, z, up, c2), w);
            var a = S.ao[n]; cc.multiplyScalar(0.3 + 0.7 * Math.pow(a, 1.15));
            P.push(x, y, z); N.push(S.nrm[n * 3], S.nrm[n * 3 + 1], S.nrm[n * 3 + 2]); Cc.push(cc.r, cc.g, cc.b);
            var same = o2 === o1 || (o2.part === o1.part && o2.pivot[0] === o1.pivot[0] && o2.pivot[1] === o1.pivot[1] && o2.pivot[2] === o1.pivot[2]);
            P1.push(o1.part, alongAt(o1, x, y, z), o1.brk, 0); PV.push(o1.pivot[0], o1.pivot[1], o1.pivot[2]);
            P2.push(o2.part, alongAt(o2, x, y, z), same ? 0 : w, 0); PV2.push(o2.pivot[0], o2.pivot[1], o2.pivot[2]);
            var stp = o1.stump || o1.pivot; ST.push(stp[0], stp[1], stp[2]);
          }
          for (var q = 0; q < S.idx.length; q++) I.push(S.idx[q]);
        } else soft.forEach(function (it) { if (!it.anat) hard.push(it); });
      } else soft.forEach(function (it) { if (!it.anat) hard.push(it); });
      B.sculpted = !!S; B.softV = P.length / 3; B.softI = I.length;
      if (S && B.furLocks) try { furLocks(S, soft, !!lodF); } catch (e) { }
      /* FUR LOCKS: matted clumps of hair grown out of the sculpted skin, in the same draw as the body on every tier (the
         shell fur only exists on fast GPUs). A ruffled silhouette along the spine, a crest/mane on the neck, a hanging
         fringe under the belly and down the backs of the upper legs, a tuft on the tail. Each lock is a flat tapering
         blade, rooted under the skin and bent by gravity; mat 5 + tip gradient: dark at the root, sun-bleached tip. */
      function furLocks(S, soft, far) {
        var FL = B.furLocks, nv = S.pos.length / 3, L0 = FL.len, cs = L0 * (far ? 0.9 : 0.26), lockY = B.lockY || 0.5, seen = {}, cand = [];
        var fl = new V3(0, -0.41, -0.912), up = new V3(0, 1, 0);
        for (var n = 0; n < nv; n++) {
          var o1 = soft[S.own1[n]], o2 = soft[S.own2[n]];
          if (o2 !== o1 && S.w2[n] > 0.3 && !(o2.part === o1.part && o2.pivot[0] === o1.pivot[0] && o2.pivot[1] === o1.pivot[1] && o2.pivot[2] === o1.pivot[2])) continue;   // joint blend zones bend: no rigid lock there
          var pt = o1.part, x = S.pos[n * 3], y = S.pos[n * 3 + 1], z = S.pos[n * 3 + 2], ny = S.nrm[n * 3 + 1], nx = S.nrm[n * 3];
          if (pt === PART.HEAD || pt === PART.JAW || pt >= PART.WINGL || y < lockY * 0.08) continue;
          var leg = pt >= PART.LEG && pt < PART.WINGL, zone;
          if (leg) { if (!FL.full || y < lockY * 0.5 || S.nrm[n * 3 + 2] > -0.2) continue; zone = 3; }   // feathering behind the upper legs
          else if (pt === PART.NECK) { if (ny < -0.2 && !FL.full) continue; zone = 2; }
          else if (pt === PART.TAIL) { if (!FL.full && hash(x, y, z) > 0.4) continue; zone = 4; }
          else if (ny > 0.3) zone = 0;                                                                         // back and upper flanks
          else if (ny < -0.45) { if (!FL.full) continue; zone = 1; }                                              // belly fringe
          else { if (!FL.full || ny < 0.0 && far) continue; zone = 5; }                                           // flanks: shorter, lying flat
          if (!FL.full && zone === 0 && Math.abs(nx) > 0.55) continue;                                           // smooth coats: just a ridge along the spine
          var key = Math.floor(x / cs) + ',' + Math.floor(y / cs) + ',' + Math.floor(z / cs); if (seen[key]) continue; seen[key] = 1;
          cand.push(n, zone);
        }
        var cap = (far ? 80 : 540) * (FL.full ? 1 : 0.45), nc = cand.length / 2, stp = Math.max(1, nc / cap), base, c0 = new THREE.Color();
        var r = new V3(), nn = new V3(), d = new V3(), sv = new V3(), tw = new V3(), q = [new V3(), new V3(), new V3(), new V3()], ring = [];
        for (var f = 0; f < nc; f += stp) {
          var ci = Math.floor(f) * 2, vi = cand[ci], zn = cand[ci + 1], it = soft[S.own1[vi]];
          r.set(S.pos[vi * 3], S.pos[vi * 3 + 1], S.pos[vi * 3 + 2]); nn.set(S.nrm[vi * 3], S.nrm[vi * 3 + 1], S.nrm[vi * 3 + 2]).normalize();
          var h1 = hash(r.x * 13.1, r.y * 7.7, r.z * 5.3), h2 = hash(r.z * 3.1, r.x * 9.2, r.y * 4.4);
          var L = L0 * (0.7 + 0.6 * h1) * [1, 1.55, 1.6, 1.25, 1.3, 0.7][zn] * (FL.full ? 1 : 0.65);
          // comb direction: tail-ward and down (legs/tail: down / along), lifted off the skin by a zone-dependent amount
          var cmb = zn === 3 ? tw.set(0, -1, -0.15) : zn === 4 ? tw.set(0, -0.6, -1) : tw.copy(fl);
          d.copy(cmb).addScaledVector(nn, -cmb.dot(nn)).normalize();
          var lift = [0.3, 0.12, 0.55, 0.15, 0.25, 0.15][zn] * (0.75 + 0.5 * h2);
          if (zn === 1) d.set(0, -1, -0.3).normalize();
          d.addScaledVector(nn, lift).normalize();
          d.x += (h2 - 0.5) * 0.5;
          // (round 6) the coat parts along the spine: back locks near the midline fall away to their own side
          if (zn === 0) d.x += (r.x >= 0 ? 1 : -1) * 0.5 * (1 - Math.min(1, Math.abs(nn.x) / 0.55));
          d.normalize();
          sv.copy(d).cross(nn); if (sv.lengthSq() < 1e-6) sv.set(1, 0, 0); sv.normalize();
          var W = L * (zn === 1 ? 0.085 : 0.105) * (0.75 + 0.5 * h2) * (far ? 2.0 : 1), T = L * 0.06, sag = zn === 2 && !FL.full ? 0.1 : 0.6;
          // spine of the lock: sunk root, out along d, then drooping under its own weight
          q[0].copy(r).addScaledVector(nn, -L * 0.12);
          q[1].copy(q[0]).addScaledVector(d, L * 0.42);
          q[2].copy(q[1]).addScaledVector(d, L * 0.33).addScaledVector(up, -L * sag * 0.25);
          q[3].copy(q[2]).addScaledVector(d, L * 0.27).addScaledVector(up, -L * sag * 0.45);
          colorAt(it, r.x, r.y, r.z, nn.y, c0);
          if (FL.acc && h1 > 0.62) c0.lerp(B.c.accent, 0.3);
          // (round 6) wider per-lock value spread (matted clumps read as separate hanks, not one band); the hue/sat jitter is
          // applied in [0,1] (offsetHSL on a channel > 1 computes a bogus saturation: pale coats got tinted locks)
          var h3 = hash(r.y * 11.3, r.z * 6.1, r.x * 8.7);
          c0.multiplyScalar((0.3 + 0.7 * Math.pow(S.ao[vi], 1.15)) * (0.8 + 0.38 * h2) * (0.92 + 0.16 * h3));
          var cmx = Math.max(c0.r, c0.g, c0.b, 1e-4), csc = cmx > 0.98 ? 0.98 / cmx : 1; c0.multiplyScalar(csc);
          c0.offsetHSL((h1 - 0.5) * 0.03, (h2 - 0.5) * 0.08 * Math.min(1, c0.getHSL({}).s * 4), 0); c0.multiplyScalar(1 / csc);   // (round 5) each lock its own slightly warmer/cooler tint
          var al = alongAt(it, r.x, r.y, r.z), stv = it.stump || it.pivot; base = P.length / 3;
          var TAPER = [1, 0.8, 0.45, 0], LY = [0, 0.38, 0.7, 1];
          for (var k = 0; k < 4; k++) {
            var tp = TAPER[k], pc = q[k], vs = k < 3 ? [[sv, W * tp, 0], [sv, -W * tp, 0], [nn, T * tp, 1]] : [[sv, 0, 0]];
            for (var v = 0; v < vs.length; v++) {
              var ax = vs[v][0], am = vs[v][1];
              P.push(pc.x + ax.x * am, pc.y + ax.y * am, pc.z + ax.z * am);
              // normals stay close to the skin's so the locks shade like the coat they grow from (no faceted blades)
              var o = v === 2 ? 1 : v === 0 ? 1 : -1, ox = v === 2 ? nn.x : sv.x * o, oy = v === 2 ? nn.y : sv.y * o, oz = v === 2 ? nn.z : sv.z * o;
              var gx = nn.x * 0.8 + ox * 0.35, gy = nn.y * 0.8 + oy * 0.35, gz = nn.z * 0.8 + oz * 0.35, gl = Math.hypot(gx, gy, gz) || 1;
              N.push(gx / gl, gy / gl, gz / gl); Cc.push(c0.r, c0.g, c0.b);
              P1.push(it.part, al, it.brk, 0); PV.push(it.pivot[0], it.pivot[1], it.pivot[2]);
              P2.push(it.part, al, -(1 + Math.round(L * 200) + (k < 3 ? [0.98, 0, 0.49][v] : 0.49)), 5 + LY[k] * 0.9);   // aP2.z < 0: length + across-lock coord (shader)
              // (round 6) these two pushes had been swallowed by the comment above: aPivot2/aStump ran short by the lock vertex
              // count, so every later vertex (eyes, claws, horns) read another vertex's eye frame / stump
              PV2.push(it.pivot[0], it.pivot[1], it.pivot[2]); ST.push(stv[0], stv[1], stv[2]);
            }
          }
          // 3 sides x 2 segments + 3 tip faces; wound so every face points away from the lock's spine
          var tri = function (a, b2, c) {
            var A = base + a, Bv = base + b2, Cv = base + c, ax0 = P[A * 3], ay0 = P[A * 3 + 1], az0 = P[A * 3 + 2];
            var ux = P[Bv * 3] - ax0, uy = P[Bv * 3 + 1] - ay0, uz = P[Bv * 3 + 2] - az0, wx = P[Cv * 3] - ax0, wy = P[Cv * 3 + 1] - ay0, wz = P[Cv * 3 + 2] - az0;
            var fx = uy * wz - uz * wy, fy = uz * wx - ux * wz, fz = ux * wy - uy * wx;
            var sg = Math.min(2, Math.floor(Math.min(a, b2, c) / 3)), scx = (q[sg].x + q[sg + 1].x) * 0.5, scy = (q[sg].y + q[sg + 1].y) * 0.5, scz = (q[sg].z + q[sg + 1].z) * 0.5;
            var mx = (ax0 + P[Bv * 3] + P[Cv * 3]) / 3 - scx, my = (ay0 + P[Bv * 3 + 1] + P[Cv * 3 + 1]) / 3 - scy, mz = (az0 + P[Bv * 3 + 2] + P[Cv * 3 + 2]) / 3 - scz;
            if (fx * mx + fy * my + fz * mz < 0) I.push(A, Cv, Bv); else I.push(A, Bv, Cv);
          };
          for (var sg = 0; sg < 2; sg++) for (var e = 0; e < 3; e++) { var a0 = sg * 3 + e, a1 = sg * 3 + (e + 1) % 3; tri(a0, a1, a1 + 3); tri(a0, a1 + 3, a0 + 3); }
          for (e = 0; e < 3; e++) tri(6 + e, 6 + (e + 1) % 3, 9);
        }
      }
      hard.forEach(function (it) {
        var g = it.g;
        // the far level drops details that are sub-pixel at that range (teeth, nostrils, small claws, eyes) but keeps glowing parts
        // (eye lids go with their eyeball)
        if (lodF && !(it.em > 0)) { var gb = it.eyeRef ? it.eyeRef.g : g; if (!gb.boundingSphere) gb.computeBoundingSphere(); if (gb.boundingSphere.radius < 0.1) return; }
        if (!g.attributes.normal || g.index) g.computeVertexNormals();
        var p = g.attributes.position.array, nn = g.attributes.normal.array, cnt = p.length / 3, base = P.length / 3;
        if (it.eye) {
          // an eyeball sits 40% of its radius inside the skin wherever the sculpted head ended up (in or out); lids follow
          it.pushV = null;
          if (S) {
            var ec = it.eye.c, er = it.eye.r, ef = S.field(ec[0], ec[1], ec[2]), emv = -ef - er * 0.4;
            emv = Math.max(-er * 1.5, Math.min(er * 3, emv));
            if (Math.abs(emv) > er * 0.05) { var egx = S.field(ec[0] + 0.01, ec[1], ec[2]) - S.field(ec[0] - 0.01, ec[1], ec[2]), egy = S.field(ec[0], ec[1] + 0.01, ec[2]) - S.field(ec[0], ec[1] - 0.01, ec[2]), egz = S.field(ec[0], ec[1], ec[2] + 0.01) - S.field(ec[0], ec[1], ec[2] - 0.01), egl = Math.hypot(egx, egy, egz) || 1; it.pushV = [egx / egl * emv, egy / egl * emv, egz / egl * emv]; }
          }
        }
        var pv0 = it.eye ? it.pushV : it.eyeRef ? it.eyeRef.pushV : null;
        if (pv0) { g = g.clone(); g.translate(pv0[0], pv0[1], pv0[2]); p = g.attributes.position.array; }
        // other small head details sunk into the sculpted head get pushed back out to the skin
        if (!it.eye && !it.eyeRef && S && it.prim && it.prim.t === 'e' && (it.part === PART.HEAD || it.part === PART.BODY) && Math.max.apply(null, it.prim.r) < 0.25 * (sp.head || 1)) {
          var c0 = it.prim.c, f0 = S.field(c0[0], c0[1], c0[2]), rr = Math.max.apply(null, it.prim.r), push = -f0 - rr * 0.45;
          if (push > 0) { var gx = S.field(c0[0] + 0.01, c0[1], c0[2]) - S.field(c0[0] - 0.01, c0[1], c0[2]), gy = S.field(c0[0], c0[1] + 0.01, c0[2]) - S.field(c0[0], c0[1] - 0.01, c0[2]), gz = S.field(c0[0], c0[1], c0[2] + 0.01) - S.field(c0[0], c0[1], c0[2] - 0.01), gl = Math.hypot(gx, gy, gz) || 1; g = g.clone(); g.translate(gx / gl * push, gy / gl * push, gz / gl * push); p = g.attributes.position.array; }
        }
        // eyes: a local frame (cos angle to the gaze axis, azimuth) so the shader can paint iris, pupil and a wet highlight
        var eyeC = null, eyeAx = null;
        if (it.mat === 2 && it.prim && it.prim.t === 'e') {
          eyeC = [0, 0, 0]; for (var ei = 0; ei < cnt; ei++) { eyeC[0] += p[ei * 3] / cnt; eyeC[1] += p[ei * 3 + 1] / cnt; eyeC[2] += p[ei * 3 + 2] / cnt; }
          var ex = Math.sign(eyeC[0]) || 0, fw = sp.plan === 'fish' ? 0.35 : sp.role === 'pack' || sp.role === 'monster' || sp.claws ? 0.8 : 0.55;
          eyeAx = it.eye ? it.eye.ax : new V3(ex * (1 - fw), 0.12, fw).normalize();
        }
        var ly = it.ly && it.ly.length === cnt ? it.ly : null, ex1 = new V3(), ex2 = new V3();
        if (eyeAx) { ex1.set(0, 1, 0).cross(eyeAx).normalize(); ex2.copy(eyeAx).cross(ex1); }
        for (var i = 0; i < cnt; i++) {
          var x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
          P.push(x, y, z); N.push(nn[i * 3], nn[i * 3 + 1], nn[i * 3 + 2]);
          colorAt(it, x, y, z, nn[i * 3 + 1], cc); Cc.push(cc.r, cc.g, cc.b);
          var al = alongAt(it, x, y, z), tip = ly ? Math.max(0, Math.min(1, ly[i])) : 0.5;
          P1.push(it.part, al, it.brk, it.em); PV.push(it.pivot[0], it.pivot[1], it.pivot[2]);
          P2.push(it.part, al, 0, it.mat + tip * 0.9); PV2.push(it.pivot[0], it.pivot[1], it.pivot[2]);
          if (eyeAx) { var dx = x - eyeC[0], dy = y - eyeC[1], dz = z - eyeC[2], dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl; ST.push(dx * eyeAx.x + dy * eyeAx.y + dz * eyeAx.z, dx * ex1.x + dy * ex1.y + dz * ex1.z, dx * ex2.x + dy * ex2.y + dz * ex2.z); }
          else { var st = it.stump || it.pivot; ST.push(st[0], st[1], st[2]); }
        }
        if (g.index) { var ix = g.index.array; for (var j = 0; j < ix.length; j++) I.push(ix[j] + base); }
        else for (j = 0; j < cnt; j++) I.push(base + j);
      });
      var g2 = new THREE.BufferGeometry();
      g2.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g2.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g2.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
      g2.setAttribute('aP1', new THREE.Float32BufferAttribute(P1, 4)); g2.setAttribute('aPivot', new THREE.Float32BufferAttribute(PV, 3));
      g2.setAttribute('aP2', new THREE.Float32BufferAttribute(P2, 4)); g2.setAttribute('aPivot2', new THREE.Float32BufferAttribute(PV2, 3));
      g2.setAttribute('aStump', new THREE.Float32BufferAttribute(ST, 3));
      g2.setIndex(P.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
      g2.computeBoundingSphere();
      return g2;
    };
    return B;
  }

  /* ---------------------------------------------------------------- shared pieces */
  function horns(B, sp, hx, hy, hz, s) {   // ornaments on the head: break group 1
    var t = sp.horns || 'none', o = { part: PART.HEAD, pivot: B.neckBase, brk: 1 }, c = B.c.horn;
    // keratin horns: curved, tapered, ridged at the root (hornGeo), never faceted cones
    if (t === 'pair') [-1, 1].forEach(function (k) { B.add(hornGeo(hx + k * 0.3 * s, hy + 0.35 * s, hz - 0.1 * s, -0.9, 0, -k * 0.5, 0.12 * s, 1.1 * s, { bend: -0.75, sweep: -k * 0.45, ridge: 8 }), c, o); });
    if (t === 'forward') [-1, 1].forEach(function (k) { B.add(hornGeo(hx + k * 0.28 * s, hy + 0.15 * s, hz + 0.5 * s, 1.25, 0, -k * 0.15, 0.12 * s, 1.3 * s, { bend: -0.6, sweep: -k * 0.2, ridge: 9 }), c, o); });
    if (t === 'nose') { B.add(hornGeo(hx, hy + 0.2 * s, hz + 0.95 * s, 0.5, 0, 0, 0.16 * s, 1.0 * s, { bend: -0.55, ridge: 5, pow: 1.1 }), c, o); B.add(hornGeo(hx, hy + 0.32 * s, hz + 0.5 * s, 0.3, 0, 0, 0.1 * s, 0.5 * s, { bend: -0.4, ridge: 4, n: 6 }), c, o); }
    if (t === 'crown') for (var i = 0; i < 5; i++) B.add(hornGeo(hx + (i - 2) * 0.17 * s, hy + 0.4 * s, hz - 0.2 * s, -2.2 + Math.abs(i - 2) * 0.1, 0, (i - 2) * -0.2, 0.09 * s, (0.9 - Math.abs(i - 2) * 0.15) * s, { bend: 0.45, seg: 6, n: 7, ridge: 6 }), c, o);
    if (t === 'curl') [-1, 1].forEach(function (k) { B.add(X(new To(0.32 * s, 0.09 * s, 6, 12, 4.2), hx + k * 0.42 * s, hy + 0.2 * s, hz - 0.15 * s, 0, PI / 2, k * 0.4), c, o); });
    // broken-horn stubs: a jagged raw core at each horn root, shown only once group 1 has broken (see the brk < 0 path in dwAnim)
    var stub = function (x, y, z, r) { var g = new Ic(1, 1), pa = g.attributes.position; for (var si = 0; si < pa.count; si++) pa.setY(si, pa.getY(si) * (0.55 + 0.5 * hash(pa.getX(si) * 9, pa.getZ(si) * 9, si * 0.1))); g.computeVertexNormals(); B.add(X(g, x, y, z, 0, 0, 0, r * 1.25, r, r * 1.25), c, { part: PART.HEAD, pivot: B.neckBase, brk: -1, soft: false }); };
    if (t === 'pair') [-1, 1].forEach(function (k) { stub(hx + k * 0.3 * s, hy + 0.35 * s, hz - 0.1 * s, 0.13 * s); });
    if (t === 'forward') [-1, 1].forEach(function (k) { stub(hx + k * 0.28 * s, hy + 0.15 * s, hz + 0.5 * s, 0.13 * s); });
    if (t === 'nose') stub(hx, hy + 0.2 * s, hz + 0.95 * s, 0.17 * s);
    if (t === 'antler') [-1, 1].forEach(function (k) { var a = new V3(hx + k * 0.2 * s, hy + 0.3 * s, hz - 0.1 * s), b = new V3(hx + k * 0.8 * s, hy + 1.3 * s, hz - 0.4 * s); B.add(limb(a, b, 0.06 * s, 0.04 * s, 5), c, o); B.add(limb(a.clone().lerp(b, 0.5), new V3(hx + k * 0.9 * s, hy + 0.9 * s, hz + 0.2 * s), 0.04 * s, 0.02 * s, 4), c, o); B.add(limb(b, new V3(hx + k * 1.2 * s, hy + 1.7 * s, hz - 0.2 * s), 0.04 * s, 0.02 * s, 4), c, o); B.add(limb(b, new V3(hx + k * 0.6 * s, hy + 1.8 * s, hz - 0.7 * s), 0.04 * s, 0.02 * s, 4), c, o); });
    if (t === 'blade') B.add(X(new Co(0.5 * s, 1.6 * s, 4), hx, hy + 0.55 * s, hz - 0.2 * s, -0.5, PI / 4, 0, 0.3, 1, 1), c, o);
    if (t === 'frill') for (var f = 0; f < 7; f++) { var a2 = (f - 3) * 0.38; B.add(hornGeo(hx + Math.sin(a2) * 0.55 * s, hy + Math.cos(a2) * 0.45 * s + 0.1 * s, hz - 0.35 * s, -1.9, 0, -a2, 0.16 * s, 1.0 * s, { flat: 0.3, bend: 0.25, seg: 6, n: 6, ridge: 0 }), f % 2 ? B.c.accent : c, o); }
    if (t === 'glowlure') { B.add(limb(new V3(hx, hy + 0.3 * s, hz), new V3(hx, hy + 1.1 * s, hz + 0.9 * s), 0.05 * s, 0.03 * s, 5), c, o); B.add(X(new Sp(0.16 * s, 8, 6), hx, hy + 1.1 * s, hz + 0.95 * s), B.c.glow, { part: PART.HEAD, pivot: B.neckBase, brk: 1, em: 1 }); }
  }
  function backDeco(B, sp, z0, z1, y, w, s) {   // ornaments along the spine: break group 4
    var t = sp.back || 'none', n = Math.max(3, Math.round((z0 - z1) / (0.45 * s))), o = { part: PART.TORSO, brk: 4 };
    for (var i = 0; i < n; i++) {
      var f = i / (n - 1), z = z0 + (z1 - z0) * f, hh = Math.sin(f * PI) * 0.7 + 0.3;
      if (t === 'plates') B.add(hornGeo(0, y + 0.3 * s * hh, z, -0.3, PI / 2, 0, 0.32 * s * hh, 0.9 * s * hh, { flat: 0.3, sweep: 0.25, n: 6, seg: 8, ridge: 5, pow: 0.75 }), i % 2 ? B.c.accent : B.c.horn, { part: PART.TORSO, brk: 4, mat: 4 });
      // scaled monsters with no named back ornament still carry a row of low, worn dorsal scutes along the spine
      if (t === 'none' && (sp.role === 'monster' || sp.role === 'titan') && skinKind(sp) === 0 && sp.plan !== 'serpent') B.add(hornGeo(0, y + 0.12 * s * hh, z, -0.55, 0, 0, 0.09 * s * hh, 0.34 * s * hh, { bend: -0.3, seg: 5, n: 6, ridge: 4, flat: 0.45 }), B.c.horn, { part: PART.TORSO, mat: 1 });
      if (t === 'spikes') B.add(hornGeo(0, y + 0.3 * s * hh, z, -0.45, 0, 0, 0.11 * s, 0.8 * s * hh, { bend: -0.45, seg: 6, n: 6, ridge: 5 }), B.c.horn, o);
      if (t === 'sail' && i < n - 1) { var g = new THREE.BufferGeometry(), zz = z0 + (z1 - z0) * (i + 1) / (n - 1), h2 = (Math.sin((i + 1) / (n - 1) * PI) * 0.7 + 0.3); g.setAttribute('position', new THREE.Float32BufferAttribute([0, y, z, 0, y + 1.5 * s * hh, z - 0.05, 0, y, zz, 0, y + 1.5 * s * hh, z - 0.05, 0, y + 1.5 * s * h2, zz, 0, y, zz, 0, y, zz, 0, y + 1.5 * s * hh, z - 0.05, 0, y, z, 0, y, zz, 0, y + 1.5 * s * h2, zz, 0, y + 1.5 * s * hh, z - 0.05], 3)); B.add(g, i % 2 ? B.c.accent : B.c.glow, { part: PART.TORSO, brk: 4, em: sp.glowSail ? 0.5 : 0, mat: 3 }); }
      if (t === 'crystals' && i % 2 === 0) B.add(X(new Oc(0.28 * s * hh, 0), (hash(i, 1, 2) - 0.5) * w * 0.6, y + 0.35 * s * hh, z, 0.2, i, 0, 1, 2.2, 1), B.c.glow, { part: PART.TORSO, brk: 4, em: 0.9 });
      // a crest of long, matted guard hair: flattened locks laid back along the spine (not thorns)
      if (t === 'fur') { var jx = (hash(i, 3, 1) - 0.5) * 0.24 * s, lk = 0.75 + hash(i, 7, 2) * 0.5; B.add(X(new Sp(1, 8, 6), jx, y + 0.05 * s * hh, z - 0.12 * s, 0.35 + hash(i, 2, 9) * 0.3, jx * 0.8, jx * 1.5, 0.17 * s * lk, 0.11 * s * hh * lk, 0.42 * s * hh * lk), i % 3 ? B.c.accent : B.c.hide, { part: PART.TORSO, brk: 4, mat: 5 }); }
      if (t === 'moss' && i % 2 === 0) { B.add(X(new Ic(0.5 * s * hh, 0), (hash(i, 4, 4) - 0.5) * w, y + 0.1 * s, z), 0x4a6a2a, { part: PART.TORSO, brk: 0 }); if (sp.trees && i % 4 === 0) { B.add(X(new Cy(0.06 * s, 0.1 * s, 1.6 * s, 5), (hash(i, 5, 5) - 0.5) * w * 0.8, y + 0.8 * s, z), 0x4a3226, { part: PART.TORSO }); B.add(X(new Ic(0.6 * s, 0), (hash(i, 5, 5) - 0.5) * w * 0.8, y + 1.8 * s, z, 0, 0, 0, 1, 0.7, 1), 0x3e6a2a, { part: PART.TORSO }); } }
    }
    if (t === 'shell') B.add(X(new Sp(1, 14, 9, 0, PI * 2, 0, PI / 2), 0, y - 0.35 * s, (z0 + z1) / 2, 0, 0, 0, w * 0.62, 0.75 * s, (z0 - z1) * 0.62), B.c.accent, { part: PART.TORSO, brk: 4, pat: true, mat: 4 });
  }
  function head(B, sp, hx, hy, hz, s) {
    var o = { part: PART.HEAD, pivot: B.neckBase }, snout = sp.snout == null ? 1 : sp.snout, beak = sp.beak;
    B.add(X(new Sp(0.5 * s, 12, 9), hx, hy, hz, 0, 0, 0, 0.85, 0.8, 1.05), B.c.hide, { part: PART.HEAD, pivot: B.neckBase, pat: true });
    // beak: a smooth keratin bill with a slight droop to the tip (not a faceted cone)
    if (beak) B.add(hornGeo(hx, hy - 0.05 * s, hz + 0.75 * s * snout, PI / 2, 0, 0, 0.28 * s, 1.0 * s * snout, { bend: 0.22, seg: 12, n: 8, ridge: 0, pow: 1.15, flat: 0.82 }), B.c.horn, o);
    else B.add(X(new Cy(0.24 * s, 0.38 * s, 0.9 * s * snout, 8), hx, hy - 0.05 * s, hz + 0.5 * s * snout, PI / 2, 0, 0), B.c.hide, { part: PART.HEAD, pivot: B.neckBase, pat: true });
    var skin = { part: PART.HEAD, pivot: B.neckBase, pat: true };
    // eye placement by how the animal looks at the world: grazers wide-set on the sides (all-round view), predators
    // forward (binocular), reptiles/wyverns between; birds large and lateral
    var pt = pupilType(sp, skinKind(sp)), bird = sp.plan === 'flyer';
    var EP = bird ? [0.3, 0.12, 0.3, 0.92, 0.42] : pt === 2 ? [0.35, 0.13, 0.2, 0.95, 0.3] : pt === 0 ? [0.27, 0.14, 0.36, 0.62, 0.78] : [0.31, 0.13, 0.3, 0.8, 0.58];
    var er = (bird ? 0.11 : pt === 2 ? 0.085 : 0.08) * s * (sp.eyeSize || 1);
    // skull anatomy: brow ridges over the eyes, cheek (jaw muscle) masses, nostrils at the muzzle, ears on mammals
    if (s > 0.25) {
      [-1, 1].forEach(function (k) {
        // brow ridge: a shelf over and slightly behind the eye that shades it
        B.add(X(new Sp(1, 8, 6), hx + k * EP[0] * 0.92 * s, hy + EP[1] * s + er * 1.05, hz + EP[2] * s - er * 0.2, 0.15, k * 0.25, k * 0.3, 0.15 * s, 0.07 * s, 0.17 * s), B.c.hide, skin);
        if (!beak) B.add(X(new Sp(1, 8, 6), hx + k * 0.25 * s, hy - 0.12 * s, hz + 0.08 * s, 0, 0, 0, 0.17 * s, 0.2 * s, 0.26 * s), B.c.hide, skin);
        // nostrils: big slits on heavy hides, raised on top of the muzzle on wallowers (they breathe with the head submerged)
        var nsz = skinKind(sp) === 5 ? 1.7 : 1, nup = sp.water && skinKind(sp) === 5 ? 0.07 * s : 0;
        if (!beak) B.add(X(new Sp(1, 6, 5), hx + k * 0.1 * s * (0.6 + 0.4 * nsz), hy + 0.06 * s + nup, hz + 0.93 * s * snout - nup * 0.5, 0, k * 0.3, k * 0.5, 0.05 * s * nsz, 0.035 * s * nsz, 0.04 * s * nsz), B.c.dark, { part: PART.HEAD, pivot: B.neckBase });
      });
      // muzzle: a nasal bridge running down the snout and a fleshy nose pad / upper lip at the tip
      if (!beak) {
        B.add(X(new Sp(1, 10, 7), hx, hy + 0.1 * s, hz + 0.5 * s * snout, 0.12, 0, 0, 0.14 * s, 0.1 * s, 0.4 * s * snout), B.c.hide, skin);
        B.add(X(new Sp(1, 10, 8), hx, hy - 0.06 * s, hz + 0.9 * s * snout, 0, 0, 0, 0.23 * s, 0.17 * s, 0.13 * s), B.c.hide, skin);
      }
      var ht = sp.horns || 'none';
      if ((sp.ears || skinKind(sp) === 1 || skinKind(sp) === 5) && sp.ears !== false && sp.plan === 'quad' && ht !== 'crown' && ht !== 'frill' && ht !== 'blade') [-1, 1].forEach(function (k) {
        var e = sp.ears || (skinKind(sp) === 5 ? 0.55 : 1);   // heavy hides: small, rounded, mobile ears
        if (skinKind(sp) === 5) {   // a rounded leaf of skin on a short stalk, cupped forward, dark inside
          B.add(X(new Sp(1, 8, 6), hx + k * 0.33 * s, hy + 0.33 * s, hz - 0.22 * s, -0.3, k * 0.5, -k * 0.7, 0.1 * s * e * 1.6, 0.16 * s * e * 1.6, 0.05 * s * e * 1.6), B.c.hide, { part: PART.HEAD, pivot: B.neckBase, soft: false });
          B.add(X(new Sp(1, 6, 5), hx + k * 0.335 * s, hy + 0.335 * s, hz - 0.2 * s, -0.3, k * 0.5, -k * 0.7, 0.07 * s * e * 1.6, 0.11 * s * e * 1.6, 0.03 * s * e * 1.6), B.c.lid, { part: PART.HEAD, pivot: B.neckBase, soft: false });
        } else B.add(X(new Co(0.12 * s * e, 0.34 * s * e, 7), hx + k * 0.31 * s, hy + 0.3 * s, hz - 0.2 * s, -0.55, 0, -k * 1.0, 1, 1, 0.4), B.c.hide, skin);
      });
    }
    var jx = hx, jy = hy - 0.24 * s, jz = hz + 0.05 * s; B.jaw = [jx, jy, jz]; B.headS = s;
    if (!beak) {
      // lower jaw: a tapered, rounded mandible (chin narrower than the hinge), never a box
      var jg = new Sp(1, 12, 8); jg.scale(0.2 * s, 0.075 * s, 0.44 * s * snout);
      var jp = jg.attributes.position; for (var ji = 0; ji < jp.count; ji++) { var jzz = jp.getZ(ji) / (0.44 * s * snout); jp.setX(ji, jp.getX(ji) * (1 - Math.max(0, jzz) * 0.35)); if (jp.getY(ji) > 0) jp.setY(ji, jp.getY(ji) * 0.45); }
      jg.computeVertexNormals(); jg.translate(jx, jy - 0.01 * s, jz + 0.45 * s * snout);
      B.add(jg, B.c.belly, { part: PART.JAW, pivot: B.neckBase });
      if (sp.teeth !== false) for (var i = 0; i < 4; i++) [-1, 1].forEach(function (k) { B.add(X(new Co(0.035 * s, 0.14 * s, 4), jx + k * 0.17 * s, jy + 0.08 * s, jz + (0.25 + i * 0.18) * s * snout), B.c.horn, { part: PART.JAW, pivot: B.neckBase }); });
    }
    [-1, 1].forEach(function (k) {
      eyeSet(B, sp, new V3(hx + k * EP[0] * s, hy + EP[1] * s, hz + EP[2] * s), er, new V3(k * EP[3], 0.1, EP[4]), { part: PART.HEAD, pivot: B.neckBase },
        sp.plan === 'serpent' ? false : bird ? { h: 1.1, up: 0.85, dn: 0.8 } : pt === 2 ? { h: 1.0, up: 0.6, dn: 0.55 } : pt === 0 ? { h: 0.95, up: 0.55, dn: 0.5 } : { h: 0.95, up: 0.5, dn: 0.48 });
    });
    horns(B, sp, hx, hy, hz, s);
    B.col(hx, hy, hz + 0.3 * s, 0.6 * s, 'head');
  }
  function chain(B, from, dir, len, n, r0, r1, part, pivot, color, pat, brkTip) {
    var pts = [];
    for (var i = 0; i < n; i++) {
      var f = i / (n - 1), p = from.clone().addScaledVector(dir, len * f), r = r0 + (r1 - r0) * f; pts.push(p);
      var alongFn = (function (o, d, L) { return function (x, y, z) { return ((x - o.x) * d.x + (y - o.y) * d.y + (z - o.z) * d.z) / L; }; })(from, dir, len);
      B.add(X(new Sp(r, 10, 8), p.x, p.y, p.z, 0, 0, 0, 1, 0.92, 1.35), color, { part: part, pivot: pivot, along: alongFn, pat: pat, brk: brkTip && f > 0.55 ? 2 : 0 });
      // a tapered tube to the previous ring, so the sculpted skin runs smooth instead of beaded
      if (i > 0) { var pr0 = pts[i - 1], rPrev = r0 + (r1 - r0) * ((i - 1) / (n - 1)); B.add(limb(pr0, p, rPrev * 0.97, r * 0.97, 6), color, { part: part, pivot: pivot, along: alongFn, pat: pat, brk: brkTip && f > 0.55 ? 2 : 0, soft: true }); }
    }
    return pts;
  }

  /* ---------------------------------------------------------------- body plans
     Built facing +Z, standing on y = 0, in "unit" metres; the instance matrix scales by sp.size. */
  /* (anatomy) the skeleton and the big muscles showing through the skin of the torso. Real bodies are not three smooth
     eggs: the spines of the vertebrae make a ridge (tallest at the withers), the shoulder blades ride on the ribcage, the
     points of the hips stand out over the haunches, the chest drops in a keel between the forelegs and the belly tucks up
     behind the ribs, with a hollow in the flank. Every piece fuses into the one sculpted skin (anat: true), and pieces
     too small for the sculpt grid are simply dropped. Ribs and muscle grooves too fine for the grid are painted as relief
     by the skin shader (uAnat). */
  function anatomyTorso(B, sp, H, G, L, front, back, plan) {
    if ((sp.size || 1) < 0.3 || sp.sculpt === false || sp.anatomy === false) return;
    var bony = sp.bony != null ? sp.bony : skinKind(sp) === 5 ? 0.55 : sp.role === 'herd' ? 1.0 : 0.85;
    var T = { part: PART.TORSO, pat: true, anat: true }, Rz = L * 0.55, Ry = G * 0.86;
    B.anat = plan === 'biped' ? { H: H + 0.15, G: G, front: L * 0.45, back: -L * 0.42, L: L, plan: 1 } : { H: H, G: G, front: front, back: back, L: L, plan: 0 };
    function topY(z) { var t = Math.max(0, 1 - (z / Rz) * (z / Rz)); return H + Ry * Math.sqrt(t); }
    if (plan === 'quad') {
      // withers: the long thoracic spines over the shoulders, then a row of vertebral knobs down the back to the croup
      B.add(ell(new V3(0, topY(front * 0.62) - G * 0.12, front * 0.62), new V3(0, 0.3, 1), G * 0.2 * bony, L * 0.17, G * 0.28, 8), B.c.hide, T);
      for (var i = 0; i < 6; i++) {
        var f = i / 5, zz = front * 0.35 + (back * 0.92 - front * 0.35) * f, r = G * (0.085 + 0.02 * Math.sin(f * PI)) * bony;
        B.add(ell(new V3(0, topY(zz) - r * 0.55, zz), new V3(0, 0, 1), r * 0.9, L * 0.05, r, 6), B.c.hide, T);
      }
      [-1, 1].forEach(function (k) {
        // shoulder blade riding on the ribcage, slanting up and back from the point of the shoulder
        B.add(ell(new V3(k * G * 0.84, H + G * 0.3, front * 0.84), new V3(0, 1, -0.55), G * 0.11, G * 0.52, G * 0.27, 8), B.c.hide, T);
        // point of the hip (tuber coxae) and the pin bone at the rump
        B.add(ell(new V3(k * G * 0.6, topY(back * 0.62) - G * 0.14, back * 0.62), new V3(k, 0.7, 0), G * 0.12 * bony, G * 0.17, G * 0.14 * bony, 6), B.c.hide, T);
        B.add(ell(new V3(k * G * 0.3, H + G * 0.32, back * 0.85 - G * 0.7), new V3(0, 0.4, -1), G * 0.1 * bony, G * 0.13, G * 0.1 * bony, 6), B.c.hide, T);
        // hollow in the flank between the last rib and the hip (carved)
        B.add(ell(new V3(k * G * 1.06, H + G * 0.12, back * 0.3), new V3(0, 1, 0.2), G * 0.2, G * 0.3, G * 0.26, 6), B.c.hide, Object.assign({ sub: true }, T));
      });
      // keel of the chest between the forelegs, and the belly tucked up behind the ribs (carved)
      B.add(ell(new V3(0, H - G * 0.55, front * 0.95 + G * 0.15), new V3(0, 0.45, 1), G * 0.46, G * 0.42, G * 0.38, 8), B.c.hide, T);
      B.add(ell(new V3(0, H - G * 1.1, back * 0.42), new V3(0, 0, 1), G * 0.72, L * 0.2, G * 0.34, 8), B.c.hide, Object.assign({ sub: true }, T));
    } else if (plan === 'biped') {
      // upright runner: spine ridge, shoulder girdle, a deep keeled chest and the hips over the thighs
      for (var j = 0; j < 5; j++) {
        var fj = j / 4, zj = L * 0.4 - L * 0.75 * fj, rj = G * 0.09 * bony;
        B.add(ell(new V3(0, H + 0.1 + G * 0.9 - rj * 0.6 + (fj < 0.4 ? 0.2 * (0.4 - fj) : 0), zj), new V3(0, 0.15, 1), rj, L * 0.06, rj * 1.1, 6), B.c.hide, T);
      }
      [-1, 1].forEach(function (k) {
        B.add(ell(new V3(k * G * 0.72, H + 0.4, L * 0.32), new V3(0, 1, -0.6), G * 0.1, G * 0.45, G * 0.24, 8), B.c.hide, T);
        B.add(ell(new V3(k * G * 0.55, H + G * 0.62, -L * 0.18), new V3(k, 0.6, 0), G * 0.12 * bony, G * 0.18, G * 0.13 * bony, 6), B.c.hide, T);
      });
      B.add(ell(new V3(0, H - G * 0.45, L * 0.32), new V3(0, 0.6, 1), G * 0.42, G * 0.5, G * 0.36, 8), B.c.hide, T);
      B.add(ell(new V3(0, H - G * 0.8, -L * 0.05), new V3(0, 0, 1), G * 0.62, L * 0.16, G * 0.3, 8), B.c.hide, Object.assign({ sub: true }, T));
    }
  }
  var PLANS = {};
  PLANS.quad = function (B, sp) {
    var L = sp.len || 2.2, G = sp.girth || 0.7, LL = sp.leg || 1.0, NL = sp.neck || 0.8, HS = sp.head || 0.8, TL = sp.tail || 1.6, legR = sp.legR || 0.16;
    var H = LL + G * 0.55, front = L * 0.38, back = -L * 0.34, fr = sp.frontLeg || 1;
    // torso + shoulders + hips
    B.add(X(new Sp(1, 18, 12), 0, H, 0, 0, 0, 0, G, G * 0.86, L * 0.55), B.c.hide, { part: PART.TORSO, pat: true });
    B.add(X(new Sp(1, 14, 10), 0, H + G * 0.12 + (fr - 1) * 0.4, front * 0.8, 0, 0, 0, G * 0.95, G * 0.9, G * 0.9), B.c.hide, { part: PART.TORSO, pat: true });
    B.add(X(new Sp(1, 14, 10), 0, H - G * 0.05, back * 0.85, 0, 0, 0, G * 0.85, G * 0.8, G * 0.85), B.c.hide, { part: PART.TORSO, pat: true });
    B.col(0, H, front * 0.6, G * 1.05, 'body'); B.col(0, H, back * 0.6, G * 0.95, 'body');
    // legs: hip/shoulder pivots, thick upper, thinner lower, hoof/paw
    var legs = [[-1, front, 5, fr], [1, front, 6, fr], [-1, back, 9, 1], [1, back, 10, 1]];
    legs.forEach(function (l) {
      var x = l[0] * G * 0.62, z = l[1], hipY = H - G * 0.25 + (l[3] - 1) * 0.3, fore = l[1] > 0, h = hipY, xs = x * 1.04;
      var al = function (xx, yy) { return 1 - yy / hipY; }, o = { part: l[2], pivot: [x, hipY, z], along: al }, op = { part: l[2], pivot: [x, hipY, z], along: al, pat: true };
      var paw = !!sp.claws, pillar = !!sp.bigLegs, ag = pillar ? 0.35 : 1;   // pillar-legged giants stand nearly straight
      /* real joints, not a round toy leg. Fore: shoulder -> elbow (tucked back under the chest) -> knee (carpus) -> fetlock.
         Hind: hip -> stifle (forward, under the belly) -> hock (the backward point, with the heel bone) -> fetlock.
         Grazers stand on the tips of their toes in a hoof (unguligrade); predators walk on padded toes (digitigrade). */
      var j1 = fore ? new V3(xs, h * 0.6, z - 0.13 * h * ag) : new V3(xs * 1.03, h * 0.64, z + 0.13 * h * ag);         // elbow / stifle
      var j2 = fore ? new V3(xs, h * (paw ? 0.22 : 0.33), z - 0.05 * h * ag) : new V3(xs, h * (paw ? 0.3 : 0.36), z - 0.16 * h * ag);   // knee / hock
      var j3 = new V3(xs, paw ? legR * 0.55 : h * 0.1, z + (fore ? (paw ? 0.06 : -0.02) : (paw ? -0.02 : -0.1)) * h * ag);                // fetlock / paw
      var hoofP = new V3(xs, 0, j3.z + (paw ? 0.04 : 0.05) * h * ag);
      var rU = legR * (pillar ? 1.6 : 1.55), rM = legR * (pillar ? 1.25 : fore ? 0.95 : 1.05), rL = legR * (pillar ? 1.05 : paw ? 0.6 : 0.52);
      B.add(limb(new V3(x, hipY, z), j1, rU, rM * 1.1, 8), B.c.hide, op);              // upper arm / thigh, mostly inside the body
      B.add(limb(j1, j2, rM, rL * 1.15, 7), B.c.hide, op);                               // forearm / gaskin: muscle on top, tendon below
      // the joint itself: a bony knob at the knee, and on the hind leg the point of the hock (heel bone) sticking out behind
      B.add(ell(j2, new V3(0, 1, 0), rL * 1.35, rL * 1.5, rL * 1.45, 8), B.c.hide, o);
      if (!fore && !pillar) B.add(ell(new V3(j2.x, j2.y + rL * 0.7, j2.z - rL * 1.25), new V3(0, 0.5, -1), rL * 0.75, rL * 1.15, rL * 0.7, 6), B.c.hide, o);
      B.add(limb(j2, j3, rL, rL * 0.9, 7), B.c.hide, o);                                 // cannon bone / metatarsus: lean and straight
      /* (anatomy) muscle bellies under the skin and the tendons that run from them down to the foot. They fuse into the
         one skin (anat: dropped, never drawn loose, when the animal is too small for the sculpt grid to hold them). */
      if (!pillar) {
        var am = { part: l[2], pivot: [x, hipY, z], along: al, pat: true, anat: true }, hipP = new V3(x, hipY, z);
        if (fore) {
          // triceps: the big mass filling the angle behind the elbow; forearm extensor belly on the front of the forearm
          B.add(ell(hipP.clone().lerp(j1, 0.62).add(new V3(0, 0, -rU * 0.55)), new V3(0, 1, 0.25), rU * 0.82, h * 0.16, rU * 0.85, 8), B.c.hide, am);
          B.add(ell(j1.clone().lerp(j2, 0.3).add(new V3(0, 0, rM * 0.42)), j1.clone().sub(j2), rM * 0.72, h * 0.11, rM * 0.62, 7), B.c.hide, am);
        } else {
          // quadriceps bulging over the front of the thigh, gaskin belly at the back of the shank
          B.add(ell(hipP.clone().lerp(j1, 0.55).add(new V3(0, 0, rU * 0.5)), hipP.clone().sub(j1), rU * 0.8, h * 0.17, rU * 0.75, 8), B.c.hide, am);
          B.add(ell(j1.clone().lerp(j2, 0.28).add(new V3(0, 0, -rM * 0.5)), j1.clone().sub(j2), rM * 0.78, h * 0.12, rM * 0.7, 7), B.c.hide, am);
          // the Achilles tendon: a taut cord from the gaskin down to the point of the hock
          B.add(limb(j1.clone().lerp(j2, 0.42).add(new V3(0, 0, -rM * 0.75)), new V3(j2.x, j2.y + rL * 0.9, j2.z - rL * 1.35), rL * 0.5, rL * 0.36, 6), B.c.hide, Object.assign({ soft: true }, am));
        }
        // flexor tendons standing out behind the cannon bone (the "clean leg" of a fit runner)
        B.add(limb(new V3(j2.x, j2.y - rL * 0.6, j2.z - rL * 0.62 - (fore ? 0 : rL * 0.2)), new V3(j3.x, j3.y + rL * 0.7, j3.z - rL * 0.6 - (fore ? 0 : rL * 0.15)), rL * 0.46, rL * 0.4, 6), B.c.hide, Object.assign({ soft: true }, am));
      }
      // shoulder / haunch muscle mass swelling out of the body over the top of the leg
      var mR = Math.min(legR, 0.17 * G + 0.04);   // pillar-legged giants get a flatter mass, not a balloon
      B.add(X(new Sp(1, 10, 8), x * 1.04, hipY - mR * 0.7, z + (fore ? 0.06 : -0.08) * LL, fore ? 0.25 : -0.2, 0, 0, mR * 2.0, mR * 3.1, mR * 2.5), B.c.hide, op);
      if (!fore) B.add(ell(new V3(x * 1.06, hipY - h * 0.2, z - 0.02 * h), new V3(0, 1, 0.35), mR * 1.5, h * 0.24, mR * 1.9, 8), B.c.hide, op);   // the ham behind the thigh
      if (paw) {
        // digitigrade paw: a pad with four toes, each tipped with a curved claw
        B.add(ell(new V3(xs, rL * 0.55, hoofP.z), new V3(0, 0, 1), rL * 1.35, rL * 1.45, rL * 0.65, 8), B.c.hide, o);
        for (var c = 0; c < 4; c++) {
          var tx = xs + (c - 1.5) * rL * 0.72, tz = hoofP.z + rL * (1.05 + (c === 1 || c === 2 ? 0.25 : 0));
          B.add(ell(new V3(tx, rL * 0.42, tz), new V3(0, 0.2, 1), rL * 0.38, rL * 0.55, rL * 0.36, 6), B.c.hide, Object.assign({ soft: false }, o));
          B.add(hornGeo(tx, rL * 0.3, tz + rL * 0.62, PI / 2 + 0.35, 0, 0, rL * 0.2, rL * 0.75, { bend: 0.9, n: 4, seg: 5, ridge: 0 }), B.c.dark, Object.assign({ mat: 1 }, o));
        }
      } else if (pillar) {
        // broad round foot with toenails, like a heavy browser
        B.add(X(new Cy(rL * 1.15, rL * 1.35, h * 0.12, 10), xs, h * 0.06, hoofP.z), B.c.hide, Object.assign({ soft: false }, o));
        for (var tn = -1; tn <= 1; tn++) B.add(ell(new V3(xs + Math.sin(tn * 0.6) * rL * 1.3, h * 0.035, hoofP.z + Math.cos(tn * 0.6) * rL * 1.3), new V3(0, 1, 0), rL * 0.32, h * 0.035, rL * 0.22, 6), B.c.hoof, Object.assign({ mat: 1 }, o));
      } else {
        // fetlock knob, a short sloped pastern, then a cloven hoof: two keratin claws, dark at the coronet and worn pale at the toe
        B.add(ell(j3, new V3(0, 1, 0), rL * 1.15, rL * 1.1, rL * 1.25, 7), B.c.hide, o);
        var cor = new V3(xs, h * 0.045, hoofP.z - rL * 0.1);
        B.add(limb(j3, cor, rL * 0.85, rL * 0.8, 6), B.c.hide, Object.assign({ soft: false }, o));
        var hh = Math.max(h * 0.07, rL * 0.9);
        // built upside down (radii swapped) so the keratin gradient runs dark at the coronet to pale at the worn toe; the front wall slopes forward
        [-1, 1].forEach(function (s2) { B.add(X(new Cy(rL * 0.68, rL * 0.5, hh, 7), xs + s2 * rL * 0.36, hh * 0.5, hoofP.z + rL * 0.12, PI - 0.28, 0, s2 * 0.06, 1, 1, 1.3), B.c.hoof, Object.assign({ mat: 1 }, o)); });
      }
      if (sp.bigLegs) B.col(x, hipY * 0.6, z, legR * 2.2, 'leg');
    });
    anatomyTorso(B, sp, H, G, L, front, back, 'quad');
    // neck + head
    var na = sp.neckAngle == null ? 0.55 : sp.neckAngle, nb = new V3(0, H + G * 0.25, front + G * 0.45);
    B.neckBase = [nb.x, nb.y, nb.z];
    var nd = new V3(0, Math.sin(na), Math.cos(na)), nr = Math.max(0.18, G * 0.45 * (sp.neckR || 1));
    var pts = chain(B, nb, nd, NL, Math.max(2, Math.round(NL / 0.35) + 1), nr, nr * 0.75, PART.NECK, B.neckBase, B.c.hide, true);
    // heavy hides: thick rolls of skin bunched around the neck and a sagging jowl, fused into the skin (silhouette folds)
    if (skinKind(sp) === 5 && (sp.size || 1) >= 0.3) for (var fk = 0; fk < 3; fk++) {
      var fpos = nb.clone().addScaledVector(nd, NL * (0.12 + fk * 0.3)); fpos.y -= nr * 0.08 * fk;
      B.add(ell(fpos, nd.clone().add(new V3(0, 0, 0.25 * (fk - 1))), nr * (1.16 - fk * 0.05), nr * 0.2, nr * (1.12 - fk * 0.04), 10), B.c.hide, { part: PART.NECK, pivot: B.neckBase, along: 0.12 + fk * 0.3, pat: true });
    }
    var hp = pts[pts.length - 1].clone().addScaledVector(nd, 0.2 * HS); hp.y -= 0.05;
    B.neckA = [nb.y, nb.z, Math.tan(na), nr];
    head(B, sp, hp.x, hp.y, hp.z + 0.1 * HS, HS);
    if (NL > 1.2) B.col(nb.x, nb.y + nd.y * NL * 0.5, nb.z + nd.z * NL * 0.5, nr * 1.3, 'neck');
    // tail
    if (TL > 0.05) {
      var tb = new V3(0, H + 0.05, back - G * 0.7); B.tailBase = [tb.x, tb.y, tb.z];
      var td = new V3(0, sp.tailUp || -0.25, -1).normalize(), tr = (sp.tailR || 0.35) * G;
      var tp = chain(B, tb, td, TL, Math.max(3, Math.round(TL / 0.35) + 1), tr * 1.3, tr * 0.22, PART.TAIL, B.tailBase, B.c.hide, true, true);
      var tip = tp[tp.length - 1];
      if (sp.tailTip === 'club') B.add(X(new Ic(tr * 1.6, 1), tip.x, tip.y, tip.z), B.c.accent, { part: PART.TAIL, pivot: B.tailBase, along: 1, brk: 2, mat: 4 });
      if (sp.tailTip === 'blade') B.add(hornGeo(tip.x, tip.y, tip.z - tr * 2.5, -PI / 2, 0, 0, tr * 1.4, tr * 6, { flat: 0.3, bend: 0.35, n: 7, seg: 7, ridge: 0 }), B.c.horn, { part: PART.TAIL, pivot: B.tailBase, along: 1, brk: 2 });
      if (sp.tailTip === 'spikes') for (var k = 0; k < 4; k++) B.add(hornGeo(tip.x + Math.cos(k * 1.57) * tr, tip.y + Math.sin(k * 1.57) * tr, tip.z, Math.sin(k * 1.57) * -1.2, 0, (k - 1.5) * 0.5, tr * 0.35, tr * 3, { bend: -0.4, n: 5, seg: 5, ridge: 4 }), B.c.horn, { part: PART.TAIL, pivot: B.tailBase, along: 1, brk: 2 });
      if (sp.tailTip === 'fan') for (k = 0; k < 5; k++) B.add(X(new Co(tr * 0.6, tr * 4, 4), tip.x + (k - 2) * tr * 0.5, tip.y + tr, tip.z - tr, -2.2, 0, (k - 2) * 0.35, 1, 1, 0.3), k % 2 ? B.c.accent : B.c.glow, { part: PART.TAIL, pivot: B.tailBase, along: 1, brk: 2, em: sp.glowFan ? 0.6 : 0 });
      if (sp.tailTip === 'glow') B.add(X(new Sp(tr * 1.1, 8, 6), tip.x, tip.y, tip.z), B.c.glow, { part: PART.TAIL, pivot: B.tailBase, along: 1, brk: 2, em: 1 });
      for (k = 1; k < tp.length; k += 2) B.col(tp[k].x, tp[k].y, tp[k].z, Math.max(0.25, tr * (1 - k / tp.length * 0.7)) * 1.2, 'tail');
    }
    backDeco(B, sp, front + G * 0.3, back - G * 0.2, H + G * 0.78, G, sp.decoScale || Math.max(0.6, G));
    if (sp.wings) wings(B, sp, H + G * 0.5, front * 0.6, G);
    // mane: a heavy ruff of hair around the neck root and a crest along the neck, fused into the skin so the shell fur grows over it
    if (sp.mane && !sp.glowMane && (sp.size || 1) >= 0.3 && sp.sculpt !== false) {
      var mc = B.c.hide.clone().lerp(B.c.accent, 0.6), mo = { part: PART.NECK, pivot: B.neckBase, along: 0.1 };
      B.add(X(new Sp(1, 12, 8), nb.x, nb.y + nr * 0.25, nb.z - nr * 0.15, -0.35, 0, 0, nr * 1.5, nr * 1.55, nr * 1.2), mc, mo);
      for (var mi = 0; mi < 3; mi++) { var mf = (mi + 1) / 4; B.add(X(new Sp(1, 10, 7), nb.x + nd.x * NL * mf, nb.y + nd.y * NL * mf + nr * 0.72, nb.z + nd.z * NL * mf - nr * 0.1, -0.2, 0, 0, nr * 0.7, nr * 0.5 * (1.2 - mf * 0.5), nr * 0.95), mc, mo); }
    } else if (sp.mane) for (var m = 0; m < 14; m++) { var ma = m / 14 * PI * 2; B.add(X(new Co(0.12 * G, 0.6 * G, 4), nb.x + Math.cos(ma) * nr * 1.1, nb.y + Math.sin(ma) * nr * 1.1 + 0.1, nb.z + 0.1, Math.sin(ma) * 0.9 - 0.4, 0, -Math.cos(ma) * 0.9), m % 2 ? B.c.accent : (sp.glowMane ? B.c.glow : B.c.hide), { part: PART.NECK, pivot: B.neckBase, along: 0.1, em: sp.glowMane ? 0.7 : 0, mat: 5 }); }
    B.height = H + G;
    B.lockY = H;
  };
  PLANS.biped = function (B, sp) {
    var L = sp.len || 2.4, G = sp.girth || 0.65, LL = sp.leg || 1.4, HS = sp.head || 1.0, TL = sp.tail || 2.4, NL = sp.neck || 0.6, legR = sp.legR || 0.2;
    var H = LL + G * 0.3;
    B.add(X(new Sp(1, 18, 12), 0, H + 0.1, 0.1, -0.15, 0, 0, G, G * 0.95, L * 0.5), B.c.hide, { part: PART.TORSO, pat: true });
    B.add(X(new Sp(1, 14, 10), 0, H + 0.35, L * 0.35, -0.3, 0, 0, G * 0.85, G * 0.85, G), B.c.hide, { part: PART.TORSO, pat: true });
    B.col(0, H + 0.2, 0.1, G * 1.15, 'body');
    anatomyTorso(B, sp, H, G, L, 0, 0, 'biped');
    [-1, 1].forEach(function (k, i) {   // legs: thigh, shin back, long foot
      var x = k * G * 0.6, hip = new V3(x, H, -0.15 * L), knee = new V3(x * 1.1, H * 0.55, 0.25 * LL), ankle = new V3(x * 1.1, H * 0.2, -0.2 * LL), toe = new V3(x * 1.1, 0.05, 0.3 * LL);
      var o = { part: 9 + i, pivot: [hip.x, hip.y, hip.z], along: function (xx, yy) { return 1 - yy / H; } };
      B.add(limb(hip, knee, legR * 2.0, legR * 1.3, 8), B.c.hide, { part: 9 + i, pivot: o.pivot, along: o.along, pat: true });
      B.add(X(new Sp(1, 10, 8), x * 1.05, H - legR * 0.9, -0.1 * L, -0.35, 0, 0, legR * 2.1, legR * 3.0, legR * 2.6), B.c.hide, { part: 9 + i, pivot: o.pivot, along: o.along, pat: true });   // haunch
      B.add(limb(knee, ankle, legR * 1.1, legR * 0.8, 7), B.c.hide, o); B.add(limb(ankle, toe, legR * 0.75, legR * 0.5, 6), B.c.hide, o);
      // ankle knob with the heel bone jutting back, then three splayed scaly toes on the ground, each with a hooked talon
      B.add(ell(ankle, new V3(0, 1, 0), legR * 0.95, legR * 1.05, legR * 1.1, 7), B.c.hide, o);
      B.add(ell(new V3(ankle.x, ankle.y + legR * 0.4, ankle.z - legR * 0.9), new V3(0, 0.6, -1), legR * 0.55, legR * 0.85, legR * 0.5, 6), B.c.hide, o);
      for (var c = -1; c <= 1; c++) {
        var ta = c * 0.38, tl = (c ? 0.28 : 0.36) * LL, t0 = new V3(toe.x, 0.06 * LL, toe.z - 0.04 * LL), t1 = new V3(toe.x + Math.sin(ta) * tl, 0.035 * LL, toe.z + Math.cos(ta) * tl);
        B.add(limb(t0, t1, legR * 0.42, legR * 0.3, 6), B.c.hide, Object.assign({ soft: false }, o));
        B.add(hornGeo(t1.x + Math.sin(ta) * 0.05 * LL, 0.04 * LL, t1.z + Math.cos(ta) * 0.05 * LL, PI / 2 + 0.5, ta, 0, legR * 0.3, 0.16 * LL, { bend: 1.0, n: 5, seg: 5, ridge: 0 }), B.c.horn, Object.assign({}, o, { mat: 1 }));
      }
      B.col(knee.x, knee.y, knee.z, legR * 1.8, 'leg');
      // small arms
      var sh = new V3(k * G * 0.7, H + 0.2, L * 0.38), hand = new V3(k * G * 0.75, H - 0.25 * (sp.arm || 1), L * 0.55 + 0.25 * (sp.arm || 1));
      B.add(limb(sh, hand, 0.09 * (sp.arm || 1), 0.06 * (sp.arm || 1), 5), B.c.hide, { part: PART.TORSO });
    });
    var nb = new V3(0, H + 0.45, L * 0.45 + G * 0.3); B.neckBase = [nb.x, nb.y, nb.z];
    var nd = new V3(0, 0.45, 1).normalize(), nr = G * 0.5;
    var pts = chain(B, nb, nd, NL, 3, nr, nr * 0.8, PART.NECK, B.neckBase, B.c.hide, true);
    var hp = pts[pts.length - 1]; head(B, sp, hp.x, hp.y + 0.05, hp.z + 0.3 * HS, HS);
    var tb = new V3(0, H + 0.05, -L * 0.45); B.tailBase = [tb.x, tb.y, tb.z];
    var td = new V3(0, -0.12, -1).normalize(), tr = G * 0.55;
    var tp = chain(B, tb, td, TL, Math.max(4, Math.round(TL / 0.4) + 1), tr * 1.2, tr * 0.16, PART.TAIL, B.tailBase, B.c.hide, true, true);
    var tip = tp[tp.length - 1];
    if (sp.tailTip === 'blade') B.add(hornGeo(tip.x, tip.y, tip.z - tr * 1.5, -PI / 2, 0, 0, tr * 1.0, tr * 4, { flat: 0.3, bend: 0.35, n: 7, seg: 7, ridge: 0 }), B.c.horn, { part: PART.TAIL, pivot: B.tailBase, along: 1, brk: 2 });
    if (sp.tailTip === 'club') B.add(X(new Ic(tr * 1.2, 1), tip.x, tip.y, tip.z), B.c.accent, { part: PART.TAIL, pivot: B.tailBase, along: 1, brk: 2 });
    if (sp.tailTip === 'glow') B.add(X(new Sp(tr * 0.9, 8, 6), tip.x, tip.y, tip.z), B.c.glow, { part: PART.TAIL, pivot: B.tailBase, along: 1, brk: 2, em: 1 });
    for (var k = 1; k < tp.length; k += 2) B.col(tp[k].x, tp[k].y, tp[k].z, Math.max(0.25, tr * (1 - k / tp.length * 0.75)) * 1.2, 'tail');
    backDeco(B, sp, L * 0.4, -L * 0.6, H + G * 0.85, G, sp.decoScale || G);
    if (sp.wings) wings(B, sp, H + G * 0.6, L * 0.2, G);
    B.height = H + G + 0.4; B.lockY = H + 0.2;
  };
  PLANS.hexa = function (B, sp) {   // six-legged: beetles, spiders, crabs, mantids
    var L = sp.len || 2.0, G = sp.girth || 0.7, LL = sp.leg || 1.0, HS = sp.head || 0.6, legR = sp.legR || 0.08;
    var H = sp.bodyY || LL * 0.75;
    B.add(X(new Sp(1, 16, 12), 0, H, -L * 0.25, 0, 0, 0, G * 1.05, G * 0.75, L * 0.42), B.c.hide, { part: PART.TORSO, pat: true });          // abdomen
    B.add(X(new Sp(1, 14, 10), 0, H + 0.05, L * 0.18, 0, 0, 0, G * 0.75, G * 0.6, G * 0.7), B.c.accent, { part: PART.TORSO });             // thorax
    if (sp.shellSheen) B.add(X(new Sp(1, 16, 10, 0, PI * 2, 0, PI / 2), 0, H + 0.02, -L * 0.22, 0, 0, 0, G * 1.12, G * 0.8, L * 0.44), B.c.accent, { part: PART.TORSO, brk: 4, mat: 4 });
    B.col(0, H, -L * 0.25, G * 1.0, 'body'); B.col(0, H, L * 0.18, G * 0.7, 'body');
    B.neckBase = [0, H + 0.05, L * 0.3];
    var hz = L * 0.3 + G * 0.55;
    B.add(X(new Sp(HS * 0.5, 12, 9), 0, H + 0.05, hz, 0, 0, 0, 1.1, 0.85, 1), B.c.hide, { part: PART.HEAD, pivot: B.neckBase });
    [-1, 1].forEach(function (k) {
      // compound eyes: big glossy domes bulging from the sides of the head (lidless)
      eyeSet(B, sp, new V3(k * 0.27 * HS, H + 0.05 + 0.16 * HS, hz + 0.2 * HS), 0.12 * HS * (sp.eyeSize || 1), new V3(k * 0.85, 0.25, 0.5), { part: PART.HEAD, pivot: B.neckBase }, false);
      // mandibles (the "jaw")
      B.add(limb(new V3(k * 0.15 * HS, H - 0.05, hz + 0.3 * HS), new V3(k * 0.05 * HS, H - 0.1, hz + 0.85 * HS), 0.06 * HS, 0.02 * HS, 5), B.c.horn, { part: PART.JAW, pivot: B.neckBase });
      if (sp.antennae !== false) B.add(limb(new V3(k * 0.12 * HS, H + 0.25, hz + 0.3 * HS), new V3(k * 0.6 * HS, H + 1.0 * HS, hz + 1.0 * HS), 0.025, 0.01, 4), B.c.horn, { part: PART.HEAD, pivot: B.neckBase, brk: 1 });
      if (sp.claws) B.add(limb(new V3(k * G * 0.5, H, L * 0.3), new V3(k * G * 0.9, H + 0.4, L * 0.3 + 1.1 * LL), 0.12, 0.05, 6), B.c.accent, { part: PART.JAW, pivot: B.neckBase });
    });
    if (sp.horns) horns(B, sp, 0, H + 0.1, hz, HS * 0.8);
    B.col(0, H, hz, HS * 0.55, 'head');
    for (var i = 0; i < 3; i++) [-1, 1].forEach(function (k) {   // legs splay out to a high knee then drop to the ground
      var z = L * 0.22 - i * L * 0.2, base = new V3(k * G * 0.55, H, z), knee = new V3(k * (G * 0.6 + LL * 0.9), H + LL * 0.45, z + (i - 1) * 0.35 * LL), foot = new V3(k * (G * 0.6 + LL * 1.35), 0.02, z + (i - 1) * 0.7 * LL);
      var part = 5 + i * 2 + (k > 0 ? 1 : 0), o = { part: part, pivot: [base.x, base.y, base.z], along: function (xx) { return Math.min(1, Math.abs(xx) / (G * 0.6 + LL * 1.35)); } };
      B.add(limb(base, knee, legR * 1.4, legR * 1.1, 6), B.c.accent, o); B.add(limb(knee, foot, legR * 1.1, legR * 0.4, 6), B.c.hide, o);
    });
    if (sp.tailSting) { B.tailBase = [0, H, -L * 0.6]; var tp = chain(B, new V3(0, H + 0.1, -L * 0.62), new V3(0, 0.75, -0.6).normalize(), 1.5 * LL, 5, G * 0.3, G * 0.15, PART.TAIL, B.tailBase, B.c.hide, true, true); var tip = tp[tp.length - 1]; B.add(X(new Co(0.12, 0.5, 5), tip.x, tip.y + 0.1, tip.z + 0.2, 1.0, 0, 0), B.c.glow, { part: PART.TAIL, pivot: B.tailBase, along: 1, brk: 2, em: 0.8 }); B.col(tip.x, tip.y, tip.z, 0.4, 'tail'); }
    backDeco(B, sp, L * 0.1, -L * 0.6, H + G * 0.6, G, G);
    if (sp.wings) wings(B, sp, H + G * 0.4, L * 0.1, G);
    B.height = H + G; B.lockY = H;
  };
  PLANS.serpent = function (B, sp) {
    var L = sp.len || 8, R = sp.girth || 0.5, HS = sp.head || 1;
    var n = Math.max(10, Math.round(L / (R * 1.1))), H = R * 0.9 + (sp.hover || 0);
    B.neckBase = [0, H, 0.2]; B.tailBase = [0, H, 0];
    for (var i = 0; i < n; i++) {
      var f = i / (n - 1), z = -f * L, r = R * (f < 0.1 ? 0.85 + f * 1.5 : 1 - (f - 0.1) * 0.85);
      B.add(X(new Sp(r, 11, 8), 0, H, z, 0, 0, 0, 1, 0.9, 1.4), B.c.hide, { part: PART.BODY, along: f, pat: true, pivot: [0, H, 0], brk: f > 0.7 ? 2 : 0 });
      if ((sp.back === 'fins' || sp.back === 'spikes') && i % 2 === 0 && f < 0.92) B.add(X(new Co(r * 0.4, r * 1.6, 4), 0, H + r * 0.9, z, -0.6, 0, 0, 1, 1, sp.back === 'fins' ? 0.25 : 1), i % 4 ? B.c.accent : B.c.horn, { part: PART.BODY, along: f, pivot: [0, H, 0], brk: 4 });
      if (sp.back === 'crystals' && i % 3 === 0) B.add(X(new Oc(r * 0.45, 0), 0, H + r, z, 0, i, 0, 1, 2, 1), B.c.glow, { part: PART.BODY, along: f, pivot: [0, H, 0], brk: 4, em: 0.9 });
      if (sp.glowBands && i % 3 === 1) B.add(X(new To(r * 1.0, r * 0.12, 5, 14), 0, H, z, 0, 0, 0), B.c.glow, { part: PART.BODY, along: f, pivot: [0, H, 0], em: 0.9 });
      if (i % 2 === 1) B.col(0, H, z, r * 1.25, f > 0.7 ? 'tail' : 'body');
    }
    head(B, sp, 0, H + 0.1 * HS, 0.45 * HS, HS);
    B.height = H + R; B.lockY = H; B.serpentLen = L;
  };
  /* a double-sided fan of skin from centre c out to an ordered boundary [{p, w}]: rings of quads, each ring sagging
     by w (0 on bones / leading edge, 1 mid-panel) so membranes billow and feather vanes curve */
  function fanGeo(c, bnd, R, bil, k, th) {
    var pos = [], rp = function (b, r) { var t = r / R; return [c.x + (b.p.x - c.x) * t, c.y + (b.p.y - c.y) * t - bil * b.w * Math.sin(t * PI * 0.85), c.z + (b.p.z - c.z) * t]; };
    for (var bi = 0; bi < bnd.length - 1; bi++) for (var r = 0; r < R; r++) {
      var q00 = rp(bnd[bi], r), q01 = rp(bnd[bi], r + 1), q10 = rp(bnd[bi + 1], r), q11 = rp(bnd[bi + 1], r + 1);
      var tri = r === 0 ? [q00, q01, q11] : [q00, q01, q11, q00, q11, q10];
      if (k < 0) tri.reverse();
      tri.forEach(function (v) { pos.push(v[0], v[1], v[2]); });
      for (var tv = tri.length - 1; tv >= 0; tv--) pos.push(tri[tv][0], tri[tv][1] - th, tri[tv][2]);
    }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
  }
  function wings(B, sp, y, z, G) {   // arm + fingers + membrane, or a feathered airfoil; built spread out, proportioned to the span
    var span = sp.wingSpan || 3.2, feather = sp.feathers, rr = Math.min(1, span * 0.05 / (0.14 * G + 0.05));
    [-1, 1].forEach(function (k) {
      var part = k < 0 ? PART.WINGR : PART.WINGL, sh = new V3(k * G * 0.55, y, z), pv = [sh.x, sh.y, sh.z];
      var o = { part: part, pivot: pv, along: function (x) { return Math.abs(x - sh.x) / span; } };
      var X0 = G * 0.55;
      if (feather) {
        /* bird wing: a thick leading edge (arm under coverts) and a trailing edge of overlapping flight feathers,
           primaries long and separated at the tip ("fingers"), secondaries short and even toward the body */
        var el = new V3(k * (X0 + span * 0.3), y + 0.05 * span, z + 0.04 * span), wr = new V3(k * (X0 + span * 0.55), y + 0.025 * span, z + 0.02 * span);
        var tip = new V3(k * (X0 + span * 0.98), y - 0.01 * span, z - span * 0.2), hip = new V3(k * G * 0.4, y - 0.02 * span, z - span * 0.3);
        var mid = new V3(k * (X0 + span * 0.5), y, z - span * 0.4), nf = 11, bnd = [{ p: el, w: 0 }, { p: sh, w: 0 }, { p: hip, w: 0 }];
        for (var j = 1; j <= nf * 2; j++) {
          var u = j / (nf * 2), a = 1 - u, P0 = new V3().copy(hip).multiplyScalar(a * a).addScaledVector(mid, 2 * a * u).addScaledVector(tip, u * u);
          var out = new V3().subVectors(P0, wr).setY(0).normalize(), prim = Math.max(0, (u - 0.55) / 0.45), dep = span * (0.012 + 0.07 * prim * prim);
          if (j % 2) P0.addScaledVector(out, dep * 0.5); else if (j < nf * 2) P0.addScaledVector(out, -dep);
          bnd.push({ p: P0, w: 0.35 + 0.4 * (1 - prim) });
        }
        bnd.push({ p: new V3(k * (X0 + span * 0.8), y + 0.012 * span, z - span * 0.02), w: 0 }, { p: wr, w: 0 });
        B.add(fanGeo(wr, bnd, 3, 0.035 * span, k, Math.max(0.004, 0.012 * span)), B.c.hide, { part: part, pivot: pv, along: o.along, pat: true, soft: false });
        // covert ridge along the leading edge, so the wing has a rounded front rather than a paper edge
        B.add(limb(sh, el, Math.min(0.1 * G + 0.03, span * 0.04), Math.min(0.07 * G + 0.02, span * 0.03), 6), B.c.hide, Object.assign({ pat: true, soft: false }, o));
        B.add(limb(el, wr, Math.min(0.07 * G + 0.02, span * 0.03), Math.min(0.05 * G + 0.015, span * 0.022), 6), B.c.hide, Object.assign({ pat: true, soft: false }, o));
        B.col(el.x, el.y, el.z, 0.5 * G + 0.2, k < 0 ? 'wingR' : 'wingL');
        return;
      }
      var el2 = new V3(k * (X0 + span * 0.42), y + 0.06 * span, z - 0.05 * span), wr2 = new V3(k * (X0 + span * 0.72), y + 0.025 * span, z - 0.025 * span);
      B.add(limb(sh, el2, (0.14 * G + 0.05) * rr, (0.1 * G + 0.04) * rr, 6), B.c.hide, o); B.add(limb(el2, wr2, (0.1 * G + 0.04) * rr, (0.07 * G + 0.03) * rr, 6), B.c.hide, o);
      var tips = [new V3(k * (X0 + span), y, z - 0.15 * span), new V3(k * (X0 + span * 0.85), y, z - span * 0.45), new V3(k * (X0 + span * 0.5), y, z - span * 0.55)];
      // finger bones: tapered, slightly bowed, with a knuckle at the wrist and a small hooked claw on the leading digit
      tips.forEach(function (tp) { var md = wr2.clone().lerp(tp, 0.5); md.y += 0.04 * span; B.add(limb(wr2, md, (0.06 * G + 0.025) * rr, (0.045 * G + 0.018) * rr, 5), B.c.hide, o); B.add(limb(md, tp, (0.045 * G + 0.018) * rr, 0.012 * rr, 5), B.c.hide, o); });
      B.add(X(new Sp((0.08 * G + 0.04) * rr, 7, 5), wr2.x, wr2.y, wr2.z), B.c.hide, o);
      var thumb = new V3(wr2.x - k * 0.1 * span, wr2.y + 0.06 * span, wr2.z + 0.08 * span); B.add(limb(wr2, thumb, (0.03 * G + 0.012) * rr, 0.004, 4), B.c.horn, o);
      /* membrane: a fan from the wrist over arm, fingers and flank. The trailing edge scallops inward between the
         finger tips and the skin billows below the bones, so the wing reads as stretched skin, never a flat slab */
      var hip2 = new V3(k * G * 0.45, y - 0.03 * span, z - span * 0.42), bn = [], sagE = 0.2;
      bn.push({ p: el2, w: 0 }, { p: sh, w: 0 }, { p: sh.clone().lerp(hip2, 0.5).add(new V3(k * 0.02 * span, -0.03 * span, 0)), w: 0.6 }, { p: hip2, w: 0 });
      var trail = [hip2, tips[2], tips[1], tips[0]];
      for (var ti = 0; ti < 3; ti++) {
        var a0 = trail[ti], a1 = trail[ti + 1], ct = new V3().addVectors(a0, a1).multiplyScalar(0.5), inw = new V3().subVectors(wr2, ct);
        for (var si = 1; si <= 3; si++) { var uu = si / 4; bn.push({ p: a0.clone().lerp(a1, uu).addScaledVector(inw, Math.sin(uu * PI) * sagE), w: Math.sin(uu * PI) }); }
        bn.push({ p: a1, w: 0 });
      }
      B.add(fanGeo(wr2, bn, 4, 0.05 * span, k, Math.max(0.003, 0.004 * span)), sp.glowWings ? B.c.glow : B.c.accent, { part: part, pivot: pv, along: o.along, em: sp.glowWings ? 0.35 : 0, mat: 3 });
      B.col(el2.x, el2.y, el2.z, 0.5 * G + 0.2, k < 0 ? 'wingR' : 'wingL');
    });
    B.hasWings = true;
  }
  PLANS.flyer = function (B, sp) {
    var G = sp.girth || 0.35, L = sp.len || 1.0, HS = sp.head || 0.4;
    var H = sp.leg || 0.5;
    B.add(X(new Sp(1, 14, 10), 0, H + G, 0, 0, 0, 0, G, G * 0.9, L * 0.55), B.c.hide, { part: PART.TORSO, pat: true });
    B.neckBase = [0, H + G * 1.2, L * 0.4];
    sp.beak = sp.beak !== false; sp.teeth = false;
    head(B, sp, 0, H + G * 1.4, L * 0.5 + HS * 0.4, HS);
    B.tailBase = [0, H + G, -L * 0.45];
    if (sp.feathers) {   // a fanned tail of overlapping rectrices with notched tips
      var tc = new V3(0, H + G * 1.05, -L * 0.35), tl = 0.75 * L, tb = [];
      for (var f = 0; f <= 14; f++) { var ta = (f / 14 - 0.5) * 0.9, tr = tl * (f % 2 ? 1 : 0.9) * (1 - 0.12 * Math.abs(f / 14 - 0.5)); tb.push({ p: new V3(Math.sin(ta) * tr, tc.y - 0.12 * tr, tc.z - Math.cos(ta) * tr), w: 0.4 }); }
      tb[0].w = tb[14].w = 0;
      B.add(fanGeo(tc, tb, 2, 0.04 * tl, 1, Math.max(0.003, 0.01 * L)), B.c.hide, { part: PART.TAIL, pivot: B.tailBase, along: 0.6, pat: true });
    } else for (var f2 = 0; f2 < 5; f2++) B.add(X(new Co(0.12 * L, 0.9 * L, 4), (f2 - 2) * 0.08 * L, H + G, -L * 0.75, -PI / 2 - 0.1, 0, (f2 - 2) * 0.25, 1, 1, 0.25), f2 % 2 ? B.c.accent : B.c.hide, { part: PART.TAIL, pivot: B.tailBase, along: 0.6 });
    // bird legs: drumstick hidden in the body, the shin down to the backward-bending ankle, the scaly tarsus to the foot,
    // three toes forward and one back, each with a hooked claw
    [-1, 1].forEach(function (k, i) {
      var lx = k * G * 0.4, th = H + G * 0.6, o = { part: 9 + i, pivot: [lx, th, 0], along: function (xx, yy) { return 0.3 + 0.7 * (1 - yy / th); } };
      var r0 = 0.04 * L + 0.01, r1 = 0.025 * L + 0.01, ank = new V3(lx, th * 0.42, -th * 0.12), ft = new V3(lx, r1 * 1.2, 0.04);
      B.add(limb(new V3(lx, th, 0), ank, r0 * 1.35, r1 * 1.1, 6), B.c.hide, o);
      B.add(X(new Sp(r1 * 1.3, 6, 5), ank.x, ank.y, ank.z), B.c.horn, Object.assign({ soft: false }, o));
      B.add(limb(ank, ft, r1, r1 * 0.85, 5), B.c.horn, Object.assign({ soft: false }, o));
      for (var tz = 0; tz < 4; tz++) {
        var ta = tz < 3 ? (tz - 1) * 0.45 : PI, tl = (tz < 3 ? (tz === 1 ? 0.22 : 0.17) : 0.1) * th, te = new V3(ft.x + Math.sin(ta) * tl, r1 * 0.5, ft.z + Math.cos(ta) * tl);
        B.add(limb(ft, te, r1 * 0.55, r1 * 0.35, 4), B.c.horn, Object.assign({ soft: false }, o));
        B.add(hornGeo(te.x + Math.sin(ta) * r1, r1 * 0.4, te.z + Math.cos(ta) * r1, PI / 2 + 0.6, ta, 0, r1 * 0.3, r1 * 2.2, { bend: 1.1, n: 4, seg: 4, ridge: 0 }), B.c.dark, Object.assign({ mat: 1 }, o));
      }
    });
    wings(B, sp, H + G * 1.2, 0.1 * L, G);
    B.col(0, H + G, 0, Math.max(G, 0.3) * 1.3, 'body');
    B.height = H + G * 2; B.lockY = H + G;
  };
  PLANS.floater = function (B, sp) {   // drifting bell + trailing tentacles
    var R = sp.girth || 1.0, TL = sp.tail || 3;
    B.add(X(new Sp(R, 16, 10, 0, PI * 2, 0, PI * 0.55), 0, 0, 0), B.c.hide, { part: PART.TORSO, em: 0.35 });
    B.add(X(new Sp(R * 0.55, 10, 8), 0, R * 0.1, 0), B.c.glow, { part: PART.TORSO, em: 1 });
    var n = sp.tentacles || 8;
    for (var i = 0; i < n; i++) { var a = i / n * PI * 2, x = Math.cos(a) * R * 0.6, z = Math.sin(a) * R * 0.6; B.add(X(new Cy(0.03 * R, 0.09 * R, TL, 4, 6), x, -TL / 2, z), i % 2 ? B.c.accent : B.c.glow, { part: PART.TENT, pivot: [x, 0, z], along: function (xx, yy) { return -yy / TL; }, em: 0.6 }); }
    B.neckBase = [0, 0, 0]; B.col(0, 0, 0, R * 1.1, 'body'); B.height = R; B.lockY = 0;
  };
  PLANS.fish = function (B, sp) {
    var L = sp.len || 0.6, G = sp.girth || 0.12;
    B.add(X(new Sp(1, 12, 8), 0, 0, 0, 0, 0, 0, G * 0.7, G, L * 0.5), B.c.hide, { part: PART.BODY, pivot: [0, 0, 0], along: function (x, y, z) { return 0.5 - z / L; }, pat: true });
    B.add(X(new Co(G * 0.9, L * 0.35, 4), 0, 0, -L * 0.6, -PI / 2, 0, 0, 0.2, 1, 1), B.c.accent, { part: PART.BODY, pivot: [0, 0, 0], along: 1 });
    B.add(X(new Co(G * 0.5, L * 0.25, 4), 0, G * 0.9, 0, -0.5, 0, 0, 0.2, 1, 1), B.c.accent, { part: PART.BODY, pivot: [0, 0, 0], along: 0.5 });
    [-1, 1].forEach(function (k) { eyeSet(B, sp, new V3(k * G * 0.5, G * 0.3, L * 0.32), G * 0.16, new V3(k * 0.94, 0.05, 0.35), { part: PART.BODY, pivot: [0, 0, 0], along: 0 }, false); });
    B.neckBase = [0, 0, 0]; B.col(0, 0, 0, Math.max(G, L * 0.3), 'body'); B.height = G; B.lockY = 0;
  };
  PLANS.insect = function (B, sp) {   // butterflies, moths, gleamflies
    var L = sp.len || 0.12, W = sp.wingSpan || 0.2;
    B.add(X(new Cy(L * 0.12, L * 0.08, L, 5), 0, 0, 0, PI / 2, 0, 0), B.c.dark, { part: PART.TORSO, em: sp.glow ? 0.6 : 0 });
    [-1, 1].forEach(function (k) {
      var part = k < 0 ? PART.WINGR : PART.WINGL;
      [[0.15, 1], [-0.25, 0.7]].forEach(function (w) { var g = new THREE.BufferGeometry(), z = w[0] * L * 2, s = W * w[1]; g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, z, k * s, 0, z + s * 0.5, k * s * 0.9, 0, z - s * 0.4, 0, 0, z, k * s * 0.9, 0, z - s * 0.4, k * s, 0, z + s * 0.5], 3)); B.add(g, w[1] > 0.8 ? B.c.hide : B.c.accent, { part: part, pivot: [0, 0, 0], along: 1, em: sp.glow ? 0.8 : 0.15, mat: 3 }); });
    });
    B.neckBase = [0, 0, 0]; B.height = 0; B.lockY = 0;
  };

  /* ---------------------------------------------------------------- the animation shader */
  var ANIM_GLSL = [
    'attribute vec4 aP1; attribute vec3 aPivot; attribute vec4 aP2; attribute vec3 aPivot2; attribute vec3 aStump;',   // aP1: part, along, break group, glow   aP2: part, along, weight (second joint)
    'attribute vec4 aA; attribute vec4 aB;',            // aA: phase, gait, look(+down), jaw   aB: flash, breakMask, turn, wing(0 fold..1 fly)
    'uniform float uTime, uSwing, uLift, uBob, uTailAmp, uTailLen, uWaves, uWaveAmp, uFlap, uLegAxis, uNeckAmp, uIdle;',
    'uniform vec3 uNeckBase, uJawHinge;',
    'uniform float uLegOff[6];',
    'varying float vFlash; varying float vRaw;',
    'mat3 rotX(float a){ float c=cos(a), s=sin(a); return mat3(1.0,0.0,0.0, 0.0,c,s, 0.0,-s,c); }',
    'mat3 rotY(float a){ float c=cos(a), s=sin(a); return mat3(c,0.0,-s, 0.0,1.0,0.0, s,0.0,c); }',
    'mat3 rotZ(float a){ float c=cos(a), s=sin(a); return mat3(c,s,0.0, -s,c,0.0, 0.0,0.0,1.0); }',
    /* pose one vertex as if it belonged to joint (part, pivot, along) */
    'void dwPose(inout vec3 p, inout vec3 n, float part, vec3 pv, float al){',
    '  float ph = aA.x, gait = aA.y, look = aA.z, jaw = aA.w, turn = aB.z, wing = aB.w;',
    '  float idle = sin(uTime*1.3 + ph*0.1)*uIdle;',
    '  if(part > 4.5 && part < 10.5){',                // legs
    '    int li = int(part - 5.0 + 0.5); float off = 0.0;',
    '    for(int i=0;i<6;i++){ if(i==li) off = uLegOff[i]; }',
    '    float sw = sin(ph + off)*uSwing*gait; float lift = max(0.0, cos(ph + off))*uLift*gait*al;',
    '    vec3 q = p - pv; mat3 R = uLegAxis > 0.5 ? rotY(sw*sign(pv.x+0.0001)) : rotX(-sw);',
    '    p = pv + R*q; n = R*n; p.y += lift;',
    '    if(uLegAxis < 0.5) p.z -= lift*0.8*smoothstep(0.45, 1.0, al);',   // knee / hock flex: the lower leg folds back as the foot lifts

    '  } else if(part > 10.5 && part < 12.5){',        // wings
    '    float side = part < 11.5 ? 1.0 : -1.0;',
    // folded: the span collapses against the flank, swept back and a little raised (like a resting bat or drake)
    '    float fold = 1.0 - wing, a = mix(-0.32, sin(ph*1.0)*uFlap, wing) + idle*0.05;',
    '    vec3 q = p - pv; float ax = abs(q.x), sq = 1.0 - fold*0.76;',
    '    q.z -= ax*fold*0.62; q.y += ax*fold*0.12; q.x *= sq; n = normalize(vec3(n.x, n.y*sq, n.z*sq));',
    '    mat3 R = rotZ(a*side); q = R*q; n = R*n;',
    '    p = pv + q;',
    '  } else if(part > 12.5 && part < 13.5){',        // serpent / fish body wave
    '    float w = sin(ph - al*uWaves)*uWaveAmp*(0.25 + al) * (0.35 + gait*0.65) + turn*al*al*0.6*uTailLen;',
    '    p.x += w; p.y += sin(ph*0.5 - al*3.0)*uWaveAmp*0.15*gait;',
    '  } else if(part > 13.5){',                        // tentacles
    '    p.x += sin(uTime*1.7 + al*3.5 + pv.z*3.0)*0.35*al*uTailLen; p.z += cos(uTime*1.3 + al*3.0 + pv.x*3.0)*0.35*al*uTailLen;',
    '  } else if(part > 3.5 && part < 4.5){',           // tail
    '    p.x += (sin(uTime*1.6 + ph*0.5 - al*2.4)*uTailAmp + turn*0.9)*al*al*uTailLen;',
    '    p.y += sin(ph*2.0 - al*2.0)*0.04*gait*al*uTailLen;',
    '  } else if(part > 0.5 && part < 3.5){',           // neck, head, jaw
    '    if(part > 2.5){ vec3 q = p - uJawHinge; mat3 J = rotX(jaw*0.75); p = uJawHinge + J*q; n = J*n; }',
    '    float k = part < 1.5 ? al : 1.0;',
    '    float pitch = (look*0.9 + idle*0.08)*uNeckAmp*k; float yaw = turn*0.6*k;',
    '    vec3 q = p - uNeckBase; mat3 R = rotY(yaw)*rotX(pitch); p = uNeckBase + R*q; n = R*n;',
    '  }',
    // body bob + breathing (a gentle chest swell on the torso)
    '  float legFix = (part > 4.5 && part < 10.5) ? (1.0 - al) : 1.0;',
    '  p.y += (abs(sin(ph))*uBob*gait + sin(uTime*1.1+ph)*0.012*uIdle*10.0) * legFix;',
    '}',
    'void dwAnim(inout vec3 p, inout vec3 n){',
    '  vFlash = aB.x; vRaw = 0.0;',
    // broken parts collapse into the stump they broke from; the skin stretched over the break interpolates vRaw 1 -> 0,
    // so the fragment shader paints a raw wound (bone at the core, wet muscle, torn skin edge) over exactly that region
    '  float brk = aP1.z; if(brk > 0.5 && mod(floor(aB.y / brk), 2.0) > 0.5){ p = aStump; vRaw = 1.0; return; }',
    // wound stubs (break group stored negative): hidden inside their stump until that group breaks, then a raw bone/meat stub
    '  if(brk < -0.5){ if(mod(floor(aB.y / -brk), 2.0) < 0.5){ p = aStump; return; } vRaw = 0.88; }',
    '  if(aP2.z > 0.002){',                              // skin between two joints: pose with both, blend
    '    vec3 p2 = p, n2 = n; dwPose(p, n, aP1.x, aPivot, aP1.y); dwPose(p2, n2, aP2.x, aPivot2, aP2.y);',
    '    p = mix(p, p2, aP2.z); n = normalize(mix(n, n2, aP2.z));',
    '  } else dwPose(p, n, aP1.x, aPivot, aP1.y);',
    '}'
  ].join('\n');
  /* skin: a cellular scale/hide pattern + low-frequency mottling, computed in object space so it rides with the animation */
  var SKIN_GLSL = [
    'vec3 sk_h3(vec3 p){ p = vec3(dot(p,vec3(127.1,311.7,74.7)), dot(p,vec3(269.5,183.3,246.1)), dot(p,vec3(113.5,271.9,124.6))); return fract(sin(p)*43758.5453); }',
    'float skinH(vec3 p){ vec3 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;',
    '  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) for(int z=-1;z<=1;z++){ vec3 o = vec3(float(x),float(y),float(z)); vec3 r = o + sk_h3(i+o) - f; float d = dot(r,r); if(d<d1){ d2=d1; d1=d; } else if(d<d2) d2=d; }',
    '  return smoothstep(0.0, 0.35, sqrt(d2)-sqrt(d1)); }',
    'float skinN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); float a = sk_h3(i).x, b = sk_h3(i+vec3(1,0,0)).x, c = sk_h3(i+vec3(0,1,0)).x, d = sk_h3(i+vec3(1,1,0)).x, e = sk_h3(i+vec3(0,0,1)).x, g = sk_h3(i+vec3(1,0,1)).x, h = sk_h3(i+vec3(0,1,1)).x, k = sk_h3(i+vec3(1,1,1)).x;',
    '  return mix(mix(mix(a,b,f.x),mix(c,d,f.x),f.y), mix(mix(e,g,f.x),mix(h,k,f.x),f.y), f.z); }'
  ].join('\n');
  DW.SKIN_GLSL = SKIN_GLSL;
  /* creature surface: oriented overlapping scales (reptiles, fish, feathers), combed fur strands, leathery hide,
     chitin, and per-part materials (keratin, wet eyes, veined membranes, chipped armour). All in object space,
     so the pattern rides the GPU animation; everything fades out before it can alias. */
  /* (anatomy) relief of the skeleton and muscles under the skin, in the animal's own rest-pose space, so it rides the
     animation: ribs on the flanks (slanting down and forward), the groove behind the shoulder blade, the fold in front of
     the stifle, the gutter between the long back muscles, the separated heads of the upper-leg muscles (they swell and the
     grooves deepen while that leg carries weight: vAnat.z), the tendon grooves behind the cannon bones, and the jugular
     groove and muscle cord down the neck. Returns a height in unit metres (times uAnatS in the world). */
  var ANAT_GLSL = [
    'uniform vec4 uAnatA, uAnatB, uAnatC; uniform float uAnatS, uAnatK; varying vec4 vAnat;',
    'float dwG2(float d, float w){ return exp(-d*d/(w*w)); }',
    'float dwAnatH(vec3 p, vec3 n){',
    '  float tw = vAnat.x, lw = vAnat.y, nw = vAnat.z, fx = vAnat.w, h = 0.0;',
    '  float H = uAnatA.x, G = uAnatA.y, zf = uAnatA.z, zb = uAnatA.w, lat = smoothstep(0.22, 0.7, abs(n.x));',
    '  if(tw > 0.01){ float ht = 0.0;',
    '    float y = (p.y - H)/G;',
    '    float rm = smoothstep(zb*0.15, zb*0.15 + G*0.4, p.z)*(1.0 - smoothstep(zf*0.8 - G*0.35, zf*0.8, p.z))*smoothstep(-0.85, -0.45, y)*(1.0 - smoothstep(0.3, 0.7, y))*lat;',
    '    float u = (p.z + (H - p.y)*0.42)/(G*0.21), rib = 0.5 + 0.5*cos(u*6.2832), rAA = 1.0 - smoothstep(0.15, 0.4, length(fwidth(vec2(u, p.y/(G*0.21)))));',
    '    ht += (rib*rib - 0.375)*rm*rAA*uAnatB.y*G*0.04;',
    '    float mb = smoothstep(-0.75, -0.25, y)*(1.0 - smoothstep(0.45, 0.85, y))*lat;',
    '    ht -= dwG2(p.z - (zf*0.6 - (p.y - H)*0.38), G*0.11)*mb*uAnatB.z*G*0.034;',          // behind the shoulder blade
    '    ht -= dwG2(p.z - (zb*0.52 + (p.y - H)*0.3), G*0.14)*mb*uAnatB.z*G*0.03;',            // fold in front of the thigh
    '    ht -= dwG2(p.x, G*0.08)*smoothstep(0.55, 0.9, n.y)*smoothstep(zb*0.95, zb*0.3, p.z)*(1.0 - smoothstep(zf*0.2, zf*0.6, p.z))*uAnatB.z*G*0.022;',   // back-muscle gutter
    '    h += ht*tw; }',
    '  if(lw > 0.01){',
    '    float al = clamp(1.0 - p.y/max(0.2, H - G*0.25), 0.0, 1.0);',
    '    float up = smoothstep(0.02, 0.1, al)*(1.0 - smoothstep(0.28, 0.55, al)), lo = smoothstep(0.5, 0.62, al)*(1.0 - smoothstep(0.86, 0.95, al)), hl = 0.0;',
    '    float ang = atan(n.z, n.x*sign(p.x + 1e-4)), bands = 0.5 + 0.5*cos(ang*3.0 + 0.7);',
    '    hl += (bands*bands - 0.375)*up*uAnatB.z*G*0.042*(1.0 + fx*0.9);',
    '    hl -= dwG2(abs(n.x) - 0.72, 0.13)*smoothstep(0.3, -0.2, n.z)*lo*uAnatB.z*G*0.024;',
    '    h += hl*lw; }',
    '  if(nw > 0.01 && uAnatC.w > 0.0){',
    '    float v = (p.y - (uAnatC.x + (p.z - uAnatC.y)*uAnatC.z))/uAnatC.w;',
    '    h += (dwG2(v - 0.32, 0.26)*0.8 - dwG2(v + 0.22, 0.16))*lat*uAnatB.z*uAnatC.w*0.06*smoothstep(0.0, uAnatC.w*0.8, p.z - uAnatC.y)*nw;',
    '  }',
    '  return h;',
    '}'
  ].join('\n');
  var CRE_GLSL = [
    'float dw_h1(vec2 dw_p){ return fract(sin(dot(dw_p, vec2(127.1,311.7)))*43758.5453); }',
    // dw_q.x runs tail-ward (or down dw_a leg), dw_q.y around the body. front rows overlap the rows behind them like shingles.
    // returns (height, crevice, per-scale id, across-scale offset)
    'vec4 dwScales(vec2 dw_q){',
    '  float dw_k = floor(dw_q.x*2.0);',
    '  for(int dw_i=1;dw_i>=0;dw_i--){',
    '    float dw_kk = dw_k - float(dw_i), dw_off = mod(dw_kk, 2.0)*0.5;',
    '    float dw_cy = floor(dw_q.y - dw_off + 0.5) + dw_off;',
    // every scale is jittered in place and size, so rows never read as a tiled grid
    '    float dw_id = dw_h1(vec2(dw_kk, dw_cy)), dw_j = dw_h1(vec2(dw_cy + 7.3, dw_kk - 2.1));',
    '    float dw_rad = 0.6 + 0.1*dw_j;',
    '    vec2 dw_d = dw_q - vec2(dw_kk*0.5 + 0.26 + (dw_j - 0.5)*0.08, dw_cy + (dw_id - 0.5)*0.16);',
    '    float dw_t = length(dw_d*vec2(1.3, 1.0))/dw_rad;',
    '    if(dw_t < 1.0 || dw_i == 0){ dw_t = min(dw_t, 1.0);',
    // a shingle, not a dome: it lies flat where it tucks under the row in front, lifts toward its free trailing edge,
    // carries a faint keel, then drops off at the rim
    '      float dw_h = mix(0.3, 1.0, smoothstep(-0.7, 0.55, dw_d.x/dw_rad))*(1.0 - dw_t*dw_t*dw_t*dw_t) + 0.12*(1.0 - smoothstep(0.0, 0.18, abs(dw_d.y)))*(1.0 - dw_t);',
    '      return vec4(dw_h, smoothstep(0.78, 1.0, dw_t), dw_id, dw_d.y); }',
    '  }',
    '  return vec4(0.0);',
    '}',
    // (round 5) the same shingles with an anti-aliased rim: the front scale is blended over the one it overlaps across a
    // band one pixel wide (dw_w = pattern units per pixel), so plate outlines no longer step into stair-cased bands
    'vec4 dwScalesAA(vec2 dw_q, float dw_w){',
    '  float dw_k = floor(dw_q.x*2.0); vec4 dw_r0 = vec4(0.0), dw_r1 = vec4(0.0); float dw_a = 0.0;',
    '  for(int dw_i=1;dw_i>=0;dw_i--){',
    '    float dw_kk = dw_k - float(dw_i), dw_off = mod(dw_kk, 2.0)*0.5;',
    '    float dw_cy = floor(dw_q.y - dw_off + 0.5) + dw_off;',
    '    float dw_id = dw_h1(vec2(dw_kk, dw_cy)), dw_j = dw_h1(vec2(dw_cy + 7.3, dw_kk - 2.1));',
    '    float dw_rad = 0.6 + 0.1*dw_j;',
    '    vec2 dw_d = dw_q - vec2(dw_kk*0.5 + 0.26 + (dw_j - 0.5)*0.08, dw_cy + (dw_id - 0.5)*0.16);',
    '    float dw_t0 = length(dw_d*vec2(1.3, 1.0))/dw_rad, dw_t = min(dw_t0, 1.0), dw_pw = dw_w*1.6/dw_rad;',
    '    float dw_h = mix(0.3, 1.0, smoothstep(-0.7, 0.55, dw_d.x/dw_rad))*(1.0 - dw_t*dw_t*dw_t*dw_t) + 0.12*(1.0 - smoothstep(0.0, 0.18, abs(dw_d.y)))*(1.0 - dw_t);',
    '    vec4 dw_r = vec4(dw_h, smoothstep(0.78 - dw_pw, 1.0, dw_t), dw_id, dw_d.y);',
    '    if(dw_i == 1){ dw_r1 = dw_r; dw_a = 1.0 - smoothstep(1.0 - dw_pw, 1.0 + dw_pw, dw_t0); } else dw_r0 = dw_r;',
    '  }',
    '  return mix(dw_r0, dw_r1, dw_a);',
    '}',
    'float dwFur(vec3 dw_p, vec3 dw_on, float dw_f){',
    '  vec3 dw_fl = vec3(0.0, -0.41, -0.912);',          // combed toward the tail and down the flanks
    '  float dw_a = dot(dw_p, dw_fl); vec3 dw_pp = dw_p - dw_fl*dw_a;',
    '  float dw_strand = skinN(dw_pp*dw_f*5.0 + dw_fl*dw_a*dw_f*0.6), dw_clump = skinN(dw_p*dw_f*0.55 + 2.7);',
    '  return dw_strand*0.55 + dw_clump*0.45; }'
  ].join('\n');
  var CRE_FRAG = [
    'float dwM = floor(vMat + 0.01), dwTip = fract(vMat)/0.9, dwH = 0.5, dwRo = 0.0, dwBk = 1.0, dwV = 0.0, dwFS = 0.5, dwFurK = 0.0, dwMud = 0.0;',
    'vec3 dwN = normalize(vObjN), dwQ = vObjP*uSkinF;',
    'float dwFw = length(fwidth(dwQ)), dwAA = 1.0 - smoothstep(0.1, 0.32, dwFw), dwBA = -1.0;',          // pattern cell < ~3 px: fade to its average
    'if(dwM < 0.5 || dwM > 4.5){',
    '  if(uKind > 0.5 && uKind < 1.5 || dwM > 4.5){',                                          // fur: soft clumps + fine combed strands
    '    vec3 dw_fl = vec3(0.0, -0.41, -0.912);',
    '    float dw_a = dot(vObjP, dw_fl); vec3 dw_pp = vObjP - dw_fl*dw_a;',
    // (round 5) strands are 11x / 24x the pattern frequency: fade them before they alias into wood grain (was 0.04-0.14)
    // (round 6) big beasts: uSkinF shrinks with size (clumps stay big), so strands/locks were 6-13 cm wide on a Gorrhant
    // (wood grain, bands). uFurS raises only the strand + lock frequency (and their AA) back toward hair scale.
    '    float dw_fS = max(uFurS, 1.0), dw_sF = uSkinF*dw_fS, dw_fwS = dwFw*dw_fS;',
    '    float dw_cl = skinN(vObjP*uSkinF*0.6 + 2.7), dw_aaS = 1.0 - smoothstep(0.012, 0.03, dw_fwS);',
    // matted locks: overlapping shingles of hair combed tail-ward and down the flanks (down the legs), warped so no
    // two rows line up; big clumps survive at range, small locks up close. Dark under-fur shows between locks, tips bleach.
    '    float dw_lg = vLeg, dw_u = dw_lg > 0.5 ? -vObjP.y : -vObjP.z - 0.45*vObjP.y;',   // constant comb slant: no normal-dependent factor on absolute coordinates (that smears into streaks)
    '    bool dw_sd = dw_lg > 0.5 ? abs(dwN.z) < 0.5 : abs(dwN.y) < 0.6;',
    '    vec2 dw_q = vec2(dw_u, dw_sd ? (dw_lg > 0.5 ? vObjP.z : vObjP.y) : vObjP.x);',
    // face, chest and rump look along the body axis, where the tail-ward coordinate barely changes: the locks there
    // smeared into long dark stripes (seen on the Frostmantle's face). Comb them downward instead, as the scales do.
    '    if(dw_lg < 0.5 && abs(dwN.z) > 0.62) dw_q = vec2(-vObjP.y - 0.3*abs(vObjP.x), vObjP.x);',
    '    dw_q += (vec2(skinN(dwQ*0.7), skinN(dwQ*0.7 + 4.1)) - 0.5)*(1.6/uSkinF);',
    // hair strands run with the comb (long along the lock, fine across it), two octaves, so it reads as hair rather than grain
    '    float dw_sn = dw_aaS > 0.01 ? skinN(vec3(dw_q.x*dw_sF*0.9, dw_q.y*dw_sF*11.0, dw_a*dw_sF*0.5))*0.65 + skinN(vec3(dw_q.x*dw_sF*1.6, dw_q.y*dw_sF*24.0, 2.0))*0.35*(1.0 - smoothstep(0.007, 0.018, dw_fwS)) + 0.175*smoothstep(0.007, 0.018, dw_fwS) : 0.5;',
    '    float dw_aaL = 1.0 - smoothstep(0.045, 0.095, dw_fwS*3.6), dw_aaK = 1.0 - smoothstep(0.14, 0.32, dwFw*1.2);',   // big matted clumps hold to ~20 m
    '    vec4 dw_k = dw_aaK > 0.01 ? dwScalesAA(dw_q*uSkinF*vec2(0.2, 1.3) + 1.3, 0.14 + dwFw*0.8) : vec4(0.5, 0.25, 0.5, 0.0);',
    '    vec4 dw_l = dw_aaL > 0.01 ? dwScalesAA(dw_q*dw_sF*vec2(0.3, 5.2) + vec2(0.0, dw_k.z*3.0), 0.12 + dw_fwS*3.0) : vec4(0.5, 0.25, 0.5, 0.0);',
    '    dw_k = mix(vec4(0.5, 0.25, 0.5, 0.0), dw_k, dw_aaK); dw_l = mix(vec4(0.5, 0.25, 0.5, 0.0), dw_l, dw_aaL);',
    '    float dw_tipL = smoothstep(0.0, 1.0, dw_l.x*0.55 + dw_k.x*0.45), dw_root = clamp(dw_k.y*0.8 + dw_l.y*0.6, 0.0, 1.0);',
    // soft lock masses and long strands carry the read; lock outlines stay faint (no carved-wood grooves)
    '    diffuseColor.rgb *= 1.1*mix(0.9, 1.06, dw_tipL)*(1.0 - dw_root*0.1)*(0.8 + 0.4*dw_cl)*(0.92 + 0.16*dw_k.z)*mix(1.0, 0.91 + 0.18*dw_l.z, dw_aaL)*(1.0 + (dw_sn - 0.5)*0.3*dw_aaS*(1.0 - 0.7*smoothstep(0.5, 0.85, abs(dot(dwN, dw_fl)))*(1.0 - dw_lg)));',   // strands fade where the comb runs into the surface (face, chest): no wood-grain smear
    '    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)))*vec3(1.1, 1.0, 0.86), smoothstep(0.62, 1.0, dw_tipL)*0.35);',
    // geometric locks (mat 5): dark matted root sunk in the coat, warm mid-shaft, sun-bleached straw-pale tip
    '    if(dwM > 4.5){ float dw_lt = smoothstep(0.0, 0.95, dwTip); diffuseColor.rgb *= mix(0.42, 1.24, dw_lt)*(0.9 + 0.2*skinN(vObjP*uSkinF*2.3));',
    '      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)))*vec3(1.16, 1.0, 0.8), smoothstep(0.55, 1.0, dw_lt)*0.4); }',
    // relief only from the smooth strand/clump noise: the lock edges are discontinuous and would bump into dotted outlines
    // (round 7) strand relief was what read as wood grain at 2-10 m: hair reads as colour and sheen there, not carved
    // grooves, so the bump comes mostly from the soft clumps (muscles and ribs come through from ANAT_GLSL)
    '    dwH = dw_cl*0.85 + mix(0.5, dw_sn, dw_aaS)*0.15; dwRo = 0.22; dwBk = 0.3*(1.0 - 0.4*vHead); dwAA = max(dw_aaL, dw_aaK*0.7); dwBA = 1.0 - smoothstep(0.03, 0.1, dwFw);',
    // strand mask + lock body for the anisotropic hair highlight (CRE_LIGHT): bright along each lock's crown, broken between strands
    '    dwFS = mix(0.5, dw_sn, dw_aaS)*0.6 + dw_tipL*0.4; dwFurK = 1.0 - dw_root*0.6;',
    // (round 5) geometric locks fray: ~4 strands across each lock (from the across-lock coordinate packed in vCrease),
    // edges and split tips cut by a screen-space dither (alpha-tested hair without sorting or MSAA), strand-level sheen.
    // Only while the lock is wider than a few pixels; far away it stays a solid blade (no shimmer).
    // (round 6) no screen-space dither: the game renders at 75% and the FXAA+sharpen pass turned every dithered edge
    // pixel into a red/purple ringing stipple. The fray is now a clean alpha cut of the lock's own strand shape (stable,
    // no salt-and-pepper), and the strands fade by their own pixel frequency (~5 per lock), not the lock's.
    '    if(dwM > 4.5 && vCrease < -0.005){ float dw_ac = clamp((-vCrease - 0.01)/0.98, 0.0, 1.0), dw_fwA = fwidth(dw_ac), dw_fz = 1.0 - smoothstep(0.1, 0.4, dw_fwA), dw_fs = 1.0 - smoothstep(0.025, 0.06, dw_fwA);',
    '      float dw_ph = fract((vColor.r*7.0 + vColor.g*13.0 + vColor.b*5.0)*17.0)*6.283, dw_st = 0.5 + 0.5*dw_fs*sin(dw_ac*34.0 + dw_ph + dwTip*2.5)*(0.6 + 0.4*sin(dw_ac*13.0 - dw_ph));',   // finer, irregular strands (not stripes)
    '      float dw_al = 1.0 - smoothstep(0.5, 1.0, abs(dw_ac - 0.5)*2.0 + dwTip*0.28 + (1.0 - dw_st)*smoothstep(0.3, 1.0, dwTip)*0.75*dw_fs);',
    '      if(mix(1.0, dw_al, dw_fz) < 0.4) discard;',
    '      diffuseColor.rgb *= mix(1.0, 0.92 + 0.16*dw_st, dw_fz)*mix(1.0, 0.8 + 0.2*smoothstep(0.4, 0.8, dw_al), dw_fs);',   // strand gaps darken toward the cut: no bright fringe at the edge
    '      dwFS = mix(dwFS, dw_st, dw_fz); dwH = mix(dwH, 0.35 + 0.4*dw_st, dw_fz); dwBA = 0.6*dw_fz; dwFurK = mix(dwFurK, 1.0, dw_fz*0.5); }',
    '  } else if(uKind > 1.5 && uKind < 2.5){',                                                // chitin: segment sutures, fine pitting, glossy
    // each segment overlaps the next (raised front lip, sunken suture), carries its own tone, and darkens toward the flanks
    '    float dw_pits = mix(0.5, skinN(dwQ*5.0), 1.0 - smoothstep(0.03, 0.09, dwFw))*0.6 + skinN(dwQ*0.9)*0.4, dw_sf = fract(-vObjP.z*uSkinF*0.3), dw_seg = smoothstep(0.0, 0.1, dw_sf)*(1.0 - 0.35*dw_sf), dw_sid = dw_h1(vec2(floor(-vObjP.z*uSkinF*0.3), 3.0));',
    '    diffuseColor.rgb *= mix(1.0, (0.82 + 0.32*dw_pits)*(0.76 + 0.24*dw_seg)*(0.88 + 0.2*dw_sid), dwAA)*(0.82 + 0.18*smoothstep(-0.3, 0.7, dwN.y));',
    '    dwH = dw_pits*0.25 + dw_seg*0.75; dwRo = -0.26;',
    '  } else if(uKind > 4.5){',                                                               // leathery hide (hippo, rhino, elephant)
    // 1) fold rings around the limbs and neck, bunched where the skin bends (vCrease: joint blend zone, neck), warped so no
    //    two rings are parallel; 2) long sag folds along the flank; 3) cracked, pebbled skin cells with dark fissures;
    //    4) pores. Each layer fades to its average before it can alias.
    '    float dw_lg = vLeg, dw_ax = dw_lg > 0.5 ? vObjP.y : dot(vObjP, vec3(0.0, 0.45, 0.89)), dw_wp = skinN(dwQ*0.45 + 3.3);',
    // the folds are ~1.5-2.4 pattern units apart: they stay until they are ~3 px apart (10-25 m), not until the cell grid aliases
    '    float dw_aaR = 1.0 - smoothstep(0.26, 0.6, dwFw*(dw_lg > 0.5 ? 1.6 : 1.0)), dw_aaC = 1.0 - smoothstep(0.05, 0.14, dwFw), dw_aaP = 1.0 - smoothstep(0.02, 0.05, dwFw);',
    '    float dw_rg = sin(dw_ax*uSkinF*(dw_lg > 0.5 ? 4.2 : 2.6) + dw_wp*7.0 + skinN(dwQ*1.1)*2.0);',
    // (round 6) narrow creases, not broad bands (read as zebra stripes); few on the torso and head, bunched where it bends
    '    float dw_fold = smoothstep(0.74, 0.99, dw_rg)*mix(0.15, 1.0, max(vCrease, dw_lg*0.55))*(1.0 - 0.75*vHead*(1.0 - vCrease))*dw_aaR;',
    // (round 6) fine secondary wrinkles bunched between the big folds where the skin bends (neck, knees, elbows)
    '    float dw_bend = max(vCrease, dw_lg*0.7), dw_aaW = 1.0 - smoothstep(0.1, 0.24, dwFw*(dw_lg > 0.5 ? 1.6 : 1.0)), dw_rg2 = sin(dw_ax*uSkinF*(dw_lg > 0.5 ? 9.5 : 7.0) + dw_wp*11.0 + skinN(dwQ*2.3)*2.5);',
    '    dw_fold = max(dw_fold, smoothstep(0.55, 0.95, dw_rg2)*smoothstep(0.25, 0.7, dw_bend)*0.6*dw_aaW);',
    '    float dw_sag = 1.0 - abs(skinN(vec3(dwQ.x*0.35, dwQ.y*0.25, dwQ.z*1.3) + dw_wp)*2.0 - 1.0);',   // loose skin hanging in soft vertical folds
    '    float dw_cell = dw_aaC > 0.01 ? mix(0.75, skinH(dwQ*3.2 + dw_wp*2.0), dw_aaC) : 0.75;',          // fine crazed epidermis (colour + gloss, little relief)
    '    float dw_pore = dw_aaP > 0.01 ? mix(0.5, skinN(dwQ*9.0), dw_aaP) : 0.5, dw_mot = skinN(dwQ*0.16 + 11.0);',
    '    diffuseColor.rgb *= (0.84 + 0.3*dw_mot)*(1.0 - 0.4*dw_fold)*(0.9 + 0.12*dw_sag)*mix(0.96, 1.01, dw_cell)*(0.95 + 0.1*dw_pore);',
    // (round 6) dwH is in metres to the bump: a 0.12 cell term over 5 cm cells hit the slope cap everywhere (toad/croc pebbles)
    '    dwH = dw_cell*0.006 + (1.0 - dw_fold)*0.6 + dw_sag*0.28 + dw_pore*0.004; dwRo = 0.04 + 0.05*(1.0 - dw_cell);',
    // (round 6) old healed scars: a few long pale, slightly raised streaks on the back and flanks (rival tusks, predators)
    '    float dw_scN = skinN(vec3(dwQ.x*0.16, dwQ.y*0.5, dwQ.z*0.16) + 7.0), dw_scar = (1.0 - smoothstep(0.0, 0.012 + dwFw*0.3, abs(dw_scN - 0.5)))*smoothstep(0.6, 0.72, skinN(dwQ*0.11 + 13.0))*(1.0 - dw_lg)*dw_aaR;',
    '    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33)))*vec3(1.35, 1.12, 1.05) + vec3(0.04, 0.025, 0.025), dw_scar*0.6); dwH += dw_scar*0.12; dwRo -= dw_scar*0.06;',
    // wallowers wear the river: dried, cracked mud crusts low on the flanks and legs (pale, matte), dust on the sun-baked
    // back. Low-frequency masks, so they still break up the silhouette tone at 25 m.
    '    float dw_mz = max(dw_lg, 1.0 - smoothstep(-0.1, 0.45, dwN.y)), dw_mp = skinN(dwQ*0.22 + 6.0)*0.7 + skinN(dwQ*0.9 + 1.0)*0.3;',
    '    float dw_mud = smoothstep(0.52, 0.66, dw_mp + 0.12*dw_mz + 0.12*dw_lg - 0.1)*dw_mz*(uWet > 0.01 ? 0.85 : 0.4);',
    '    float dw_dust = smoothstep(0.35, 0.9, dwN.y)*smoothstep(0.35, 0.7, skinN(dwQ*0.3 + 2.0))*0.4;',
    '    vec3 dw_grey = vec3(dot(diffuseColor.rgb, vec3(0.33)));',
    '    diffuseColor.rgb = mix(diffuseColor.rgb, dw_grey*vec3(1.2, 1.08, 0.9)*1.55 + vec3(0.025, 0.02, 0.012), dw_dust);',
    '    float dw_crk = dw_aaC > 0.01 ? mix(1.0, smoothstep(0.0, 0.18, skinH(dwQ*1.6)), dw_aaC) : 1.0;',
    '    diffuseColor.rgb = mix(diffuseColor.rgb, dw_grey*vec3(1.25, 1.07, 0.85)*1.4*mix(0.7, 1.0, dw_crk) + vec3(0.025, 0.018, 0.01), dw_mud*0.8);',
    '    dwH = mix(dwH, 0.8, dw_mud*0.7); dwRo += 0.2*dw_mud; dwMud = dw_mud;',
    '    dwAA = max(dw_aaC, dw_aaR*0.85); dwBA = max(dw_aaC, dw_aaR*0.75);',
    '  } else {',                                                                              // scales (0), fish (3), feathers (4)
    '    float dw_leg = vLeg, dw_u = dw_leg > 0.5 ? -vObjP.y : -vObjP.z;',
    '    vec2 dw_qa = vec2(dw_u, dw_leg > 0.5 ? vObjP.z : vObjP.y), dw_qb = vec2(dw_u, vObjP.x);',
    '    float dw_wb = dw_leg > 0.5 ? smoothstep(0.35, 0.65, abs(dwN.z)) : smoothstep(0.45, 0.75, abs(dwN.y));',
    // bigger plates along the spine: one constant factor per frame (a factor that varies with the normal would squash
    // the absolute coordinates into streaks wherever the body curves)
    '    float dw_back = dw_leg > 0.5 || uKind > 2.5 || dwN.y < 0.0 ? 1.0 : 0.62;',
    '    vec2 dw_st = uKind > 3.5 ? vec2(0.6, 1.0) : vec2(1.0);',
    // two octaves: small overlapping scales (gone before a row is < ~4 px, so no moire) over broad plate rows that carry
    // per-plate tone further out. One orientation per pixel (a clean seam beats a blend of two unrelated patterns).
    '    float dw_aaF = 1.0 - smoothstep(0.04, 0.08, dwFw), dw_aaC = 1.0 - smoothstep(0.18, 0.36, dwFw);',
    '    vec2 dw_q = dw_wb < 0.5 ? dw_qa*dw_st : dw_qb*dw_back*dw_st;',
    // chest and rump face along the body axis: there the rows run downward instead (no stretched, smooth patches)
    '    if(dw_leg < 0.5 && abs(dwN.z) > 0.5) dw_q = vec2(-vObjP.y, vObjP.x)*dw_st;',   // (round 5: 0.68 -> 0.5, fewer concentric rings on domes facing forward)
    '    if(dw_leg > 0.5 && abs(dwN.y) > 0.62) dw_q = vec2(-vObjP.z, vObjP.x)*dw_st;',             // tops of the haunch/shoulder masses
    '    dw_q += (vec2(skinN(dwQ*0.35), skinN(dwQ*0.35 + 4.1)) - 0.5)*(0.9/uSkinF);',            // rows meander like real scalation

    '    vec4 dw_sc = dw_aaC > 0.01 ? dwScalesAA(dw_q*uSkinF*0.42 + 3.7, dwFw*0.42) : vec4(0.55, 0.25, 0.5, 0.0);',
    '    vec4 dw_s = dw_aaF > 0.01 ? dwScales(dw_q*uSkinF*1.7) : vec4(0.55, 0.25, 0.5, 0.0);',
    '    dw_s = mix(vec4(0.55, 0.25, 0.5, 0.0), dw_s, dw_aaF); dw_sc = mix(vec4(0.55, 0.25, 0.5, 0.0), dw_sc, dw_aaC);',
    // big armour plates belong to the back; flanks and limbs are mostly the small overlapping scales
    '    dw_sc = mix(vec4(0.55, 0.25, 0.5, 0.0), dw_sc, (uKind > 3.5 ? 0.0 : dw_leg > 0.5 || uKind > 2.5 ? 0.5 : max(mix(0.45, 1.0, smoothstep(0.1, 0.7, dwN.y)), 1.0 - dw_aaF))*(1.0 - 0.5*vHead)*(dw_leg > 0.5 ? 1.0 : 1.0 - 0.55*smoothstep(0.35, 0.8, abs(dwN.z))));',   // faces, chest, rump: mostly the small scales (their rows face the camera)   // once the small scales have faded with distance the plate rows take over the read everywhere
    '    float dw_crev = max(dw_s.y, dw_sc.y); dwH = mix(dw_sc.x, dw_s.x, 0.45*dw_aaF);',
    '    float dw_tone = (0.86 + 0.2*dw_s.z)*(0.8 + 0.36*dw_sc.z)*(1.0 - dw_s.y*0.36 - dw_sc.y*0.5)*(0.9 + 0.2*dwH);',   // dark gaps between plates
    // the broad plate rows carry the read at hunting distance (10-30 m), so they keep most of their tone and relief
    '    dwAA = max(dw_aaF, dw_aaC*0.9); dwBA = max(1.0 - smoothstep(0.04, 0.08, dwFw), (1.0 - smoothstep(0.14, 0.32, dwFw))*0.8);',
    // ARMOUR: a third, world-sized octave on monsters and armoured reptiles: overlapping plate rows (~0.4 m rows of
    // ~0.8 m plates on a big wyvern) with dark gaps, worn pale chipped rims and a glossier crown, so the body reads as
    // layered armour at 6-30 m where the scales have long faded. Back and flanks; legs lighter; the belly keeps its scutes.
    '    if(uPlateF > 0.0 && uKind < 0.5){',
    '      vec2 dw_pq = (dw_wb < 0.5 ? dw_qa : dw_qb) + (vec2(skinN(vObjP*uPlateF*0.5), skinN(vObjP*uPlateF*0.5 + 4.1)) - 0.5)*(0.7/uPlateF);',
    '      float dw_cz = dw_leg < 0.5 ? smoothstep(0.4, 0.6, abs(dwN.z)) : 0.0;',
    '      if(dw_cz > 0.5) dw_pq = vec2(-vObjP.y, vObjP.x);',
    // (round 5) no armour plates on the head and jaw (they stepped into bands across the snout), weaker on the chest
    // where the rows face the camera; rims anti-aliased by the pixel footprint
    '      float dw_fp = length(fwidth(vObjP*uPlateF)), dw_aaP = (1.0 - smoothstep(0.22, 0.55, dw_fp))*(dw_leg > 0.5 ? 0.55 : smoothstep(-0.6, 0.05, dwN.y))*(1.0 - smoothstep(0.2, 0.8, vHead))*(1.0 - 0.45*dw_cz);',
    '      vec4 dw_pl = dw_aaP > 0.01 ? dwScalesAA(dw_pq*uPlateF + 1.7, dw_fp) : vec4(0.55, 0.25, 0.5, 0.0);',
    '      float dw_chp = smoothstep(0.58, 0.78, skinN(vObjP*uPlateF*3.0 + dw_pl.z*9.0))*smoothstep(0.5, 0.95, dw_pl.x);',
    '      dw_tone *= mix(1.0, (0.8 + 0.3*dw_pl.z)*(1.0 - 0.6*dw_pl.y)*(0.8 + 0.32*dw_pl.x), dw_aaP);',
    '      dwH = mix(dwH, dw_pl.x*0.8 + dwH*0.2, dw_aaP*0.85); dw_crev = max(dw_crev, dw_pl.y*dw_aaP);',
    '      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*1.4 + vec3(0.035, 0.03, 0.024), dw_chp*dw_aaP*0.65);',
    '      dwAA = max(dwAA, dw_aaP); dwBA = max(dwBA, dw_aaP*0.9); }',
    '    diffuseColor.rgb *= 0.86 + 0.28*skinN(vObjP*uSkinF*0.11 + 9.0);',                      // weathered mottling, never aliases
    '    if(uKind > 3.5) dw_tone = (0.95 + 0.08*dw_s.z)*(1.0 - dw_crev*0.16)*(1.0 - 0.12*(1.0 - smoothstep(0.0, 0.06, abs(dw_s.w))));',   // feathers: soft vanes, darker rachis
    '    if(dw_leg < 0.5 && uKind < 2.5){ float dw_ven = smoothstep(-0.45, -0.8, dwN.y)*dw_aaC*(1.0 - vHead), dw_vw = 0.12 + 1.5*fwidth(dw_u*uSkinF*0.7);',     // ventral scutes: broad transverse plates
    '      float dw_b = fract(dw_u*uSkinF*0.7), dw_bh = smoothstep(0.0, dw_vw, dw_b)*(0.55 + 0.45*dw_b)*(1.0 - smoothstep(1.0 - dw_vw, 1.0, dw_b));',   // continuous at the wrap: a height jump bumps into 2-px dotted rows
    '      dwH = mix(dwH, dw_bh, dw_ven); dw_tone = mix(dw_tone, 0.9 + 0.12*dw_bh, dw_ven); dw_crev = mix(dw_crev, 1.0 - smoothstep(0.0, dw_vw, dw_b), dw_ven); }',
    '    diffuseColor.rgb *= mix(vec3(1.0), dw_tone*vec3(1.0 + 0.07*(dw_s.z - 0.5), 1.0, 1.0 - 0.07*(dw_s.z - 0.5)), dwAA);',   // each scale a slightly different warm/cool tint
    '    diffuseColor.rgb += smoothstep(0.72, 0.95, dwH)*0.07*smoothstep(0.35, 0.75, skinN(dwQ*1.3 + 2.0))*dwAA*vec3(1.0, 0.95, 0.85);',     // worn, chipped, sun-bleached plate rims (patchy)
    '    dwRo = mix(0.0, (dw_crev - 0.3)*0.35 - 0.05, dwAA) + (uKind > 2.5 && uKind < 3.5 ? -0.25 : 0.0); dwBk = uKind > 3.5 ? 0.5 : 1.0;',
    '  }',
    '} else if(dwM < 1.5){',                                                                   // keratin: dark root, pale worn tip, growth rings, fibre
    '  float dw_ring = sin(dwTip*48.0 + skinN(vObjP*uSkinF*0.9)*4.0)*0.5 + 0.5, dw_fib = skinN(vObjP*uSkinF*vec3(3.0, 0.4, 3.0));',
  '  float dw_rAA = 1.0 - smoothstep(0.25, 0.7, fwidth(dwTip*48.0)); dw_ring = mix(0.5, dw_ring, dw_rAA); dw_fib = mix(0.5, dw_fib, dwAA);',   // rings/fibres fade before they band or alias
    '  diffuseColor.rgb *= mix(0.55, 1.2, smoothstep(0.0, 0.95, dwTip))*(0.94 + 0.06*dw_ring)*(0.94 + 0.1*dw_fib);',
    '  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*0.6, smoothstep(0.9, 1.0, dwTip)*0.5);',
    '  dwH = dw_ring*0.12 + dw_fib*0.5; dwRo = -0.2 + 0.15*(1.0 - dwTip); dwBk = 0.3;',
    '} else if(dwM < 2.5){',                                                                   // wet eye: iris, species pupil, limbal ring, blink
    // vEye = (cos of the angle to the gaze axis, across, up) on the ball. The lids leave ~55-60 deg open, so the iris
    // fills nearly all of the opening (as in most animals); a sliver of dark sclera shows at the corners.
    '  vec3 dw_e = normalize(vEye); float dw_c = dw_e.x, dw_ang = atan(dw_e.z, dw_e.y), dw_ew = max(fwidth(dw_c), 0.004);',
    '  float dw_iris = smoothstep(0.5 - dw_ew, 0.5 + dw_ew, dw_c), dw_pupil;',
    '  if(uSlit < 0.5) dw_pupil = smoothstep(0.9 - dw_ew, 0.9 + dw_ew, dw_c);',                                                         // round
    '  else if(uSlit < 1.5) dw_pupil = smoothstep(0.075 + dw_ew, 0.075 - dw_ew, abs(dw_e.y)/(0.4 + 0.6*smoothstep(0.55, 0.95, dw_c)))*smoothstep(0.62, 0.66, dw_c);',   // vertical slit, pointed ends
    '  else if(uSlit < 2.5) dw_pupil = smoothstep(0.1 + dw_ew, 0.1 - dw_ew, abs(dw_e.z) + 0.05*dw_e.y*dw_e.y/0.16)*smoothstep(0.42 + dw_ew, 0.42 - dw_ew, abs(dw_e.y))*step(0.0, dw_c);',   // horizontal bar (goat / horse)
    '  else dw_pupil = smoothstep(0.62 - dw_ew, 0.62 + dw_ew, dw_c);',                                                                  // beady: almost all pupil
    '  vec3 dw_ic = diffuseColor.rgb*(0.6 + 0.8*skinN(vec3(dw_ang*6.0, dw_c*30.0, 1.0)))*(0.75 + 0.55*smoothstep(0.55, 0.92, dw_c));',   // radial iris streaks, brighter toward the pupil
    '  vec3 dw_col = mix(diffuseColor.rgb*0.22 + vec3(0.03, 0.026, 0.02), dw_ic, dw_iris);',
    '  dw_col *= 1.0 - 0.7*(smoothstep(0.46, 0.5, dw_c) - smoothstep(0.52, 0.6, dw_c));',    // dark limbal ring
    '  if(uSlit > 2.5 && uKind > 1.5 && uKind < 2.5){ vec2 dw_hq = vec2(dw_ang*7.0, dw_c*22.0); vec2 dw_hf = abs(fract(dw_hq + vec2(0.5*floor(dw_hq.y), 0.0)) - 0.5);',   // compound eye: facets
    '    dw_col = mix(diffuseColor.rgb*0.5 + vec3(0.02), diffuseColor.rgb*0.12, smoothstep(0.32, 0.46, max(dw_hf.x, dw_hf.y))*(1.0 - smoothstep(0.02, 0.06, dw_ew))); dw_pupil *= 0.6; }',
    '  diffuseColor.rgb = mix(dw_col, vec3(0.005), dw_pupil); dwRo = -1.0; dwBk = 0.0;',
    '  float dw_lidE = 1.0 - 2.4*vBlink*step(uSlit, 2.5);',                                                                                             // blink: the upper lid sweeps down over the ball
    '  if(dw_e.z > dw_lidE && dw_e.x > -0.2){ diffuseColor.rgb = uLid; dwRo = 0.3; dwM = 0.0; }',
    '} else if(dwM < 3.5){',                                                                   // membrane: branching veins
    '  float dw_v1 = 1.0 - smoothstep(0.0, 0.05, abs(skinN(vObjP*uSkinF*0.22) - 0.5)), dw_v2 = 1.0 - smoothstep(0.0, 0.035, abs(skinN(vObjP*uSkinF*0.55 + 3.1) - 0.5));',
    '  dwV = max(dw_v1, dw_v2*0.6)*(1.0 - smoothstep(0.15, 0.6, dwFw)); diffuseColor.rgb *= (1.0 - dwV*0.35)*0.85; dwH = 1.0 - dwV; dwRo = -0.12; dwBk = 0.4;',
    '} else {',                                                                                // armour plate: growth ridges, chips, scuffs
    '  float dw_n1 = skinN(dwQ*0.45), dw_chip = smoothstep(0.64, 0.69, skinN(dwQ*0.8 + 7.0))*dwAA, dw_ridge = abs(sin(dot(vObjP, vec3(0.0, 1.0, 0.6))*uSkinF*1.4 + dw_n1*3.0));',
    '  float dw_base = smoothstep(0.75, 0.15, dwTip);',                                           // dark seam where a plate grows out of the hide
    '  diffuseColor.rgb *= (0.84 + 0.24*dw_n1)*(1.0 - 0.2*dw_ridge*dwAA)*(1.0 - 0.3*dw_base);',
    '  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*1.45 + vec3(0.04, 0.036, 0.03), dw_chip*0.75);',
    '  dwH = (1.0 - dw_chip)*0.7 + (1.0 - dw_ridge)*0.3; dwRo = dw_chip*0.32 - 0.22;',
    '}',
    // wet sheen on amphibious hides: glossy and a touch darker, wettest low on the body (the sun dries the back)
    // (a sheen, not a lacquer: a fully glossy hide mirrors the blue sky and reads as a dark plastic blob)
    'if(uWet > 0.01 && (dwM < 0.5 || dwM > 4.5)){ float dw_wt = uWet*(0.25 + 0.75*(1.0 - smoothstep(-0.35, 0.5, dwN.y)))*(0.55 + 0.45*skinN(vObjP*uSkinF*0.07 + 5.0))*(1.0 - dwMud);',
    '  diffuseColor.rgb *= 1.0 - 0.15*dw_wt; dwRo -= 0.3*dw_wt; }',
    // raw wound where a part broke off: torn dark skin edge, wet striated muscle, bone at the core
    'if(vRaw > 0.02){ float dw_rw = smoothstep(0.04, 0.3, vRaw), dw_mn = skinN(vObjP*uSkinF*0.9 + 2.0), dw_fb = skinN(vec3(vObjP.x*uSkinF*3.0, vObjP.y*uSkinF*0.5, vObjP.z*uSkinF*3.0));',
    '  vec3 dw_meat = mix(vec3(0.3, 0.03, 0.025), vec3(0.56, 0.13, 0.09), dw_fb)*(0.7 + 0.5*dw_mn);',
    '  dw_meat = mix(dw_meat, vec3(0.7, 0.64, 0.52)*(0.85 + 0.2*dw_mn), smoothstep(0.8, 0.93, vRaw + 0.1*dw_mn));',
    '  diffuseColor.rgb *= 1.0 - 0.55*smoothstep(0.02, 0.06, vRaw)*(1.0 - dw_rw);',
    '  diffuseColor.rgb = mix(diffuseColor.rgb, dw_meat, dw_rw); dwRo = mix(dwRo, -0.5, dw_rw); dwH = mix(dwH, dw_fb, dw_rw); dwFurK *= 1.0 - dw_rw; }'
  ].join('\n');
  var CRE_LIGHT = [
    '#if NUM_DIR_LIGHTS > 0',
    '{ vec3 dw_dL = directionalLights[0].direction, dw_dC = directionalLights[0].color, dw_vd = normalize(vViewPosition); float dw_ndl = dot(normal, dw_dL);',
    '  float dw_wrap = max(0.0, (dw_ndl + 0.5)/1.5) - max(0.0, dw_ndl);',                   // light bleeding past the terminator (subsurface)
    '  reflectedLight.directDiffuse += diffuseColor.rgb*dw_dC*dw_wrap*uSSS;',
    '  if(dwM > 2.5 && dwM < 3.5) reflectedLight.directDiffuse += diffuseColor.rgb*dw_dC*max(0.0, -dw_ndl)*vec3(0.75, 0.5, 0.34)*(1.0 - dwV*0.7);',   // backlit membrane
    '  if(dwM > 1.5 && dwM < 2.5){ reflectedLight.directSpecular += dw_dC*pow(max(dot(reflect(-dw_dL, normal), dw_vd), 0.0), 160.0)*2.5;',              // wet eye glint
    // catchlight: the bright sky mirrored in the cornea from wherever it is seen, a sharp window up and to one side
    '    vec3 dw_rv = reflect(-dw_vd, normal); reflectedLight.directSpecular += (dw_dC*0.35 + vec3(0.55, 0.6, 0.68))*smoothstep(0.93, 0.97, dot(dw_rv, normalize(vec3(-0.35, 0.75, 0.55)))); }',
    '  float dw_rim = pow(1.0 - clamp(dot(normal, dw_vd), 0.0, 1.0), 3.0);',
    '  reflectedLight.indirectDiffuse += diffuseColor.rgb*dw_rim*(dw_dC*0.16 + vec3(0.05))*uRim;',
    // hair: Kajiya-Kay style anisotropic highlights along the comb. A sharp pale primary lobe shifted toward the tips by
    // the strand noise (so it breaks into strands) and a broad tinted secondary lobe.
    '  if(dwFurK > 0.01){ vec3 dw_T = normalize(vFurT - normal*dot(normal, vFurT) + vec3(1e-5)), dw_hv = normalize(dw_dL + dw_vd);',
    '    vec3 dw_T1 = normalize(dw_T + normal*(0.12 + (dwFS - 0.5)*0.9)), dw_T2 = normalize(dw_T - normal*0.3);',
    '    float dw_t1 = dot(dw_T1, dw_hv), dw_t2 = dot(dw_T2, dw_hv), dw_vis = smoothstep(-0.1, 0.35, dw_ndl)*dwFurK;',
    '    float dw_k1 = pow(sqrt(max(0.0, 1.0 - dw_t1*dw_t1)), 64.0), dw_k2 = pow(sqrt(max(0.0, 1.0 - dw_t2*dw_t2)), 12.0);',
    '    reflectedLight.directSpecular += dw_dC*dw_vis*(dw_k1*0.14*vec3(1.0, 0.94, 0.82)*(0.3 + 1.4*dwFS) + dw_k2*0.3*diffuseColor.rgb*(0.4 + dwFS)); }',
    // seen against the low sun, the silhouette lights up: hair glows gold through its fringe, bare hide gets a thin rim
    '  float dw_bl = max(0.0, -dot(dw_dL, dw_vd)); dw_bl *= dw_bl;',
    '  reflectedLight.directDiffuse += diffuseColor.rgb*dw_dC*pow(1.0 - clamp(dot(normal, dw_vd), 0.0, 1.0), 2.0)*dw_bl*(dwFurK > 0.01 ? 2.4 : 0.8)*(dwM > 1.5 && dwM < 2.5 ? 0.0 : 1.0); }',
    '#endif'
  ].join('\n');
  /* give any ordinary MeshStandardMaterial the creature skin: o = { freq, bump, vary, veins (membranes), wet } */
  DW.skinPatch = function (m, o) {
    o = o || {}; var F = (o.freq || 9).toFixed(2), Bm = (o.bump == null ? 0.6 : o.bump).toFixed(2), Vy = (o.vary == null ? 0.28 : o.vary).toFixed(2), veins = !!o.veins;
    m.extensions = { derivatives: true };
    m.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSkP; varying vec3 vSkN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkP = position; vSkN = normal;');
      // small overlapping scales oriented tail-ward (rows meander, each scale jittered and tinted), faded to their
      // average before a row gets under ~4 px, so nothing tiles, bands or shimmers at grazing angles
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSkP; varying vec3 vSkN;\n' + SKIN_GLSL + '\n' + CRE_GLSL)
        .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 skQ = vSkP*' + F + '; float skFw = length(fwidth(skQ)), skAA = 1.0 - smoothstep(0.05, 0.11, skFw);' +
          (veins ? 'skAA = 1.0 - smoothstep(0.12, 0.42, skFw); float skH = 1.0 - smoothstep(0.0, 0.08, abs(skinN(vSkP*2.2) - 0.5)) * 0.8 - smoothstep(0.0, 0.05, abs(skinN(vSkP*5.0+3.1) - 0.5)) * 0.4; diffuseColor.rgb *= mix(1.0, 0.55 + 0.45*skH, skAA);'
                 : 'vec3 skNn = normalize(vSkN); vec2 skq = abs(skNn.y) > 0.6 ? vec2(-vSkP.z, vSkP.x) : abs(skNn.z) > 0.7 ? vec2(-vSkP.y, vSkP.x) : vec2(-vSkP.z, vSkP.y);' +
                   ' skq += (vec2(skinN(skQ*0.35), skinN(skQ*0.35 + 4.1)) - 0.5)*(0.9/' + F + ');' +
                   ' vec4 skS = skAA > 0.01 ? dwScales(skq*' + F + '*1.7) : vec4(0.55, 0.25, 0.5, 0.0); skS = mix(vec4(0.55, 0.25, 0.5, 0.0), skS, skAA); float skH = skS.x;' +
                   ' diffuseColor.rgb *= (1.0 - ' + Vy + '*0.5 + ' + Vy + '*skinN(skQ*0.17))*mix(vec3(1.0), (0.86 + 0.2*skS.z)*(1.0 - skS.y*0.3)*vec3(1.0 + 0.06*(skS.z - 0.5), 1.0, 1.0 - 0.06*(skS.z - 0.5)), skAA);'))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (0.5 - skH)*0.3*skAA, 0.08, 1.0);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec3 skDx = dFdx(-vViewPosition), skDy = dFdy(-vViewPosition); float skHx = dFdx(skH), skHy = dFdy(skH); vec3 skA1 = cross(skDy, normal), skA2 = cross(normal, skDx); float skDet = dot(skDx, skA1); vec3 skG = sign(skDet)*(skHx*skA1 + skHy*skA2)*' + Bm + '*skAA; skG *= min(1.0, 0.45*abs(skDet)/max(length(skG), 1e-12)); normal = normalize(abs(skDet)*normal - skG); }');
    };
    m.customProgramCacheKey = function () { return 'skin' + F + Bm + Vy + veins; };
    return m;
  };
  function patchShader(sh, uni, depth) {
    Object.keys(uni).forEach(function (k) { sh.uniforms[k] = uni[k]; });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + ANIM_GLSL + '\nvarying float vEm; varying vec3 vObjP;');
    if (depth) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 dwP = position; vec3 dwN = vec3(0.0,1.0,0.0); dwAnim(dwP, dwN); vec3 transformed = dwP;');
    else {
      var VAR = 'varying float vEm; varying vec3 vObjP; varying vec3 vObjN; varying float vMat; varying vec3 vEye; varying float vLeg; varying float vBlink; varying vec3 vFurT; varying float vCrease; varying float vHead; varying vec4 vAnat;';
      sh.vertexShader = sh.vertexShader.replace('varying float vEm; varying vec3 vObjP;', VAR + ' uniform float uFlexA;')
        .replace('#include <beginnormal_vertex>', 'vec3 dwP = position; vec3 objectNormal = vec3(normal); dwAnim(dwP, objectNormal);')
        .replace('#include <begin_vertex>', 'vHead = (aP1.x > 1.5 && aP1.x < 3.5) ? 1.0 : 0.0;' +
          // (anatomy) a leg in its stance phase is working: the muscles of the upper leg swell a little
          ' { float dwFx = 0.0; if(aP1.x > 4.5 && aP1.x < 10.5){ int dwLi = int(aP1.x - 5.0 + 0.5); float dwOf = 0.0; for(int i=0;i<6;i++){ if(i==dwLi) dwOf = uLegOff[i]; } dwFx = max(0.0, -cos(aA.x + dwOf))*aA.y;' +
          ' if(aP2.z > -0.5 && aP2.w < 0.5) dwP += objectNormal*uFlexA*dwFx*smoothstep(0.02, 0.12, aP1.y)*(1.0 - smoothstep(0.25, 0.5, aP1.y)); } vAnat = vec4(aP1.x < 0.5 ? 1.0 : 0.0, (aP1.x > 4.5 && aP1.x < 10.5) ? 1.0 : 0.0, (aP1.x > 0.5 && aP1.x < 1.5) ? 1.0 : 0.0, dwFx); }' +
          // (round 5) fur locks (mat 5) carry their length and across-lock coordinate packed in aP2.z < 0 (no second joint):
          // the tips sway in the wind and with the gait, and the fragment shader frays their edges into strands
          ' if(aP2.z < -0.5){ float dwPk = -aP2.z - 1.0, dwLL = floor(dwPk)/200.0, dwLt = fract(aP2.w)/0.9; dwLt *= dwLt;' +
          ' dwP += vec3(sin(uTime*2.3 + position.x*4.0 + position.z*3.0), 0.25*sin(uTime*3.1 + position.y*5.0), cos(uTime*1.9 + position.y*4.0 + position.x*2.0))*dwLt*dwLL*0.16; }' +
          ' vec3 transformed = dwP; vEm = aP1.w; vObjP = position; vObjN = normal; vMat = aP2.w; vEye = aStump; vLeg = (aP1.x > 4.5 && aP1.x < 10.5) ? 1.0 : 0.0; vBlink = 0.0;' +
          // skin creases where it bends: the blend zone between two joints, and the neck
          ' vCrease = aP2.z < -0.5 ? -0.01 - 0.98*fract(-aP2.z - 1.0) : max(smoothstep(0.04, 0.35, aP2.z), (aP1.x > 0.5 && aP1.x < 1.5) ? 0.6 : 0.0);' +
          // hair comb direction in view space (for the anisotropic highlight)
          ' vFurT = vLeg > 0.5 ? vec3(0.0, -1.0, 0.0) : vec3(0.0, -0.41, -0.912);\n#ifdef USE_INSTANCING\nvFurT = mat3(instanceMatrix)*vFurT;\n#endif\nvFurT = normalize(normalMatrix*vFurT);\n#ifdef USE_INSTANCING\n{ float dwBs = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233)))*43758.5453); float dwBt = mod(uTime + dwBs*11.0, 3.2 + dwBs*3.5); vBlink = 1.0 - smoothstep(0.0, 0.1, abs(dwBt - 0.12)); }\n#endif\n' + (uni.uShell ? ' transformed += objectNormal*uShell*uFurLen*dwFurMask(position, aP1.x) + vec3(0.0, -0.55, -0.45)*uShell*uShell*uFurLen*0.8;' : ''));
      if (uni.uShell) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uShell, uFurLen, uLockY;\nfloat dwFurMask(vec3 p, float part){ float m = part > 4.5 && part < 10.5 ? 0.35 + 0.65*smoothstep(uLockY*0.15, uLockY*0.75, p.y) : part > 1.5 && part < 3.5 ? 0.35 : part > 3.5 && part < 4.5 ? 0.75 : 1.0; return m; }');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + VAR + ' varying float vFlash; varying float vRaw; uniform float uGlow, uSkinF, uBump, uKind, uSlit, uRim, uWet, uPlateF, uFurS; uniform vec3 uSSS, uLid;' + (uni.uShell ? ' uniform float uShell, uFurD;' : '') + '\n' + SKIN_GLSL + '\n' + CRE_GLSL + '\n' + ANAT_GLSL.replace('varying vec4 vAnat;', ''))
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + CRE_FRAG + '\nfloat dwAH = (uAnatB.z > 0.0 && (dwM < 0.5 || dwM > 4.5)) ? dwAnatH(vObjP, dwN) : 0.0; diffuseColor.rgb *= 1.0 + clamp(dwAH/(uAnatA.y*0.034), -1.0, 1.0)*0.12*uAnatK;' + (uni.uShell ? '\n{ vec3 fl = vLeg > 0.5 ? vec3(0.0, -1.0, 0.0) : vec3(0.0, -0.41, -0.912); float fa = dot(vObjP, fl); vec3 fpp = vObjP - fl*fa;' +
          ' float fst = skinN(fpp*uFurD*1.7 + fl*fa*uFurD*0.14), fcl = skinN(vObjP*uFurD*0.2 + 1.3), fs = fst*0.68 + fcl*0.32;' +   // fine strands long along the comb, gathered into locks that taper to a point
          ' if(fs < 0.24 + uShell*0.5 || dwM > 0.5 && dwM < 4.5 || vRaw > 0.08) discard;' +
          ' diffuseColor.rgb *= 0.8 + 0.34*uShell*uShell + 0.12*(fcl - 0.5) + 0.1*(fst - 0.5);' +                                   // dark roots, sun-bleached tips
          ' diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)))*vec3(1.12, 1.0, 0.82), uShell*0.3); }' : ''))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + dwRo, 0.04, 1.0);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float hx = dFdx(dwH), hy = dFdy(dwH); vec3 dwR1 = cross(dpy, normal), dwR2 = cross(normal, dpx); float det = dot(dpx, dwR1); vec3 gr = sign(det)*(hx*dwR1 + hy*dwR2)*uBump*dwBk*(dwBA < 0.0 ? dwAA : dwBA); float dwG = length(gr); gr *= min(1.0, 0.45*abs(det)/max(dwG, 1e-12)); normal = normalize(abs(det)*normal - gr); }' +
          '\nif(uAnatK > 0.0){ vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float ah = dwAH*uAnatS, hx = dFdx(ah), hy = dFdy(ah); vec3 dwR1 = cross(dpy, normal), dwR2 = cross(normal, dpx); float det = dot(dpx, dwR1); vec3 gr = sign(det)*(hx*dwR1 + hy*dwR2)*uAnatK; gr *= min(1.0, 0.6*abs(det)/max(length(gr), 1e-12)); normal = normalize(abs(det)*normal - gr); }')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + CRE_LIGHT)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += ((vMat > 1.5 && vMat < 2.95) ? diffuseColor.rgb * 1.3 * step(1.5, dwM) : vColor.rgb) * vEm * uGlow +vec3(1.0,0.85,0.7)*vFlash*0.6;');
    }
  }

  /* ---------------------------------------------------------------- build a species */
  /* what the animal is covered in: 0 scales, 1 fur, 2 chitin, 3 fish scales, 4 feathers, 5 leathery hide */
  var FURRY = { Loamhorn: 1, Skitterfawn: 1, Burrowhop: 1, Strandneck: 1, Rootgrub: 1, Gloomstalker: 1, Hollowhound: 1, Gorrhant: 1, Frostmantle: 1, Cindermane: 1 };
  var HIDE = { Plodmaw: 1, Titan: 1, Bramblehorn: 1, Shellback: 1, Skyray: 1, Ashwing: 1 };
  function skinKind(sp) {
    if (sp.skinKind != null) return sp.skinKind;
    if (sp.plan === 'hexa' || sp.plan === 'insect' || sp.plan === 'floater') return 2;
    if (sp.plan === 'fish') return 3;
    if (sp.plan === 'flyer' && sp.feathers) return 4;
    if (sp.back === 'fur' || sp.mane || FURRY[sp.family]) return 1;
    if (HIDE[sp.family]) return 5;
    return 0;
  }
  /* shaggy coats get shell fur up close: long-haired, maned and cold-climate furred animals */
  function shaggy(sp, kind) { return kind === 1 && sp.size >= 0.6 && (sp.back === 'fur' || sp.mane || sp.biome === 'rimefang' || sp.family === 'Gloomstalker' || sp.family === 'Rootgrub' || sp.family === 'Gorrhant' || sp.family === 'Frostmantle'); }
  /* pattern frequency in unit space, so a scale is ~7-25 cm in the world whatever the animal's size */
  function skinF(sp, kind) {
    if (sp.skin) return sp.skin;
    var s = sp.size || 1;
    if (kind === 0) return s / (0.06 + 0.035 * s);
    if (kind === 3) return s / 0.02;
    if (kind === 4) return s / (0.07 + 0.02 * s);
    if (kind === 1) return 7 / Math.max(0.5, Math.pow(s, 0.3));
    if (kind === 5) return s / (0.12 + 0.05 * s);
    return 5 / Math.max(0.5, Math.pow(s, 0.3));
  }
  var cache = {}, camP = new V3(0, -1e5, 0);
  /* shell-fur layers for this machine: high tier only, fewer layers (then none) as the frame governor steps down */
  /* the layers a pool builds (tier maximum) */
  function furShellsMax() {
    if (DW.furShells != null) return DW.furShells;
    var q = DW.QUALITY, g = q ? q.grass : 0;
    return g >= 90000 ? 7 : g >= 50000 ? 4 : 0;
  }
  /* the layers drawn this frame: the frame governor (DW.PERFCTL.level) thins them, then takes them away */
  function furShells() {
    var mx = furShellsMax(); if (DW.furShells != null) return mx;
    var pc = DW.PERFCTL, lvl = pc && pc.level != null ? pc.level - (pc.weak ? 1 : 0) : 0;   // weak GPUs start a level down
    return lvl <= 1 ? mx : lvl <= 3 ? Math.min(mx, 3) : 0;
  }
  DW.Creatures = {
    PLANS: PLANS,
    build: function (sp) {
      if (cache[sp.id]) return cache[sp.id];
      var B = Builder(sp); B.neckBase = [0, 1, 1]; B.jaw = [0, 1, 1];
      (PLANS[sp.plan] || PLANS.quad)(B, sp);
      if (skinKind(sp) === 1 && (sp.size || 1) >= 0.3 && sp.sculpt !== false && sp.furLocks !== false && (sp.plan === 'quad' || sp.plan === 'biped')) {
        var fG = sp.girth || 0.6, fFull = shaggy(sp, 1);
        B.furLocks = { len: Math.max(0.06, Math.min(0.42, fG * 0.24 * (sp.furLen ? sp.furLen / 0.06 : 1) * (sp.mane || sp.back === 'fur' ? 1.2 : 1) * (sp.biome === 'rimefang' ? 1.3 : 1))), full: fFull, acc: sp.pattern === 'mottle' || sp.mane };
      }
      // far level of detail: the same body on a coarser sculpt grid (~1/4 the triangles), for herds at range and the shadow pass
      var geoLo = B.merge(0.5), loOk = B.sculpted;
      var geo = B.merge();
      if (!loOk || geoLo.index.count > geo.index.count * 0.7) { geoLo.dispose(); geoLo = null; }
      var plan = sp.plan, kind = skinKind(sp);
      var legOff = plan === 'hexa' ? [0, PI, PI, 0, 0, PI] : [0, PI, PI, 0, PI, 0];
      var uni = {
        uTime: { value: 0 }, uSwing: { value: sp.swing != null ? sp.swing : plan === 'hexa' ? 0.45 : plan === 'biped' ? 0.6 : 0.5 }, uLift: { value: sp.lift != null ? sp.lift : 0.18 * (sp.leg || 1) },
        uBob: { value: sp.bob != null ? sp.bob : 0.05 * (sp.leg || 1) }, uTailAmp: { value: sp.tailAmp != null ? sp.tailAmp : 0.18 }, uTailLen: { value: plan === 'serpent' ? 1 : (sp.tail || 1) },
        uWaves: { value: plan === 'fish' ? 4 : 7 }, uWaveAmp: { value: plan === 'fish' ? (sp.len || 0.6) * 0.18 : (sp.girth || 0.5) * 1.2 }, uFlap: { value: sp.flap != null ? sp.flap : 0.75 },
        uLegAxis: { value: plan === 'hexa' ? 1 : 0 }, uNeckAmp: { value: sp.neckAmp != null ? sp.neckAmp : plan === 'hexa' ? 0.3 : 1 }, uIdle: { value: plan === 'insect' ? 0 : 0.05 },
        uNeckBase: { value: new V3().fromArray(B.neckBase) }, uJawHinge: { value: new V3().fromArray(B.jaw) }, uLegOff: { value: legOff }, uGlow: { value: sp.glowI || 2.4 }, uSkinF: { value: skinF(sp, kind) }, uFurS: { value: kind === 1 ? Math.max(1, Math.pow(sp.size || 1, 0.6)) : 1 }, uBump: { value: sp.bump != null ? sp.bump : kind === 2 || kind === 3 ? 0.2 : kind === 1 ? 0.45 : kind === 4 ? 0.3 : 0.3 },
        uPlateF: { value: kind === 0 && (sp.armor || sp.role === 'monster' || sp.role === 'titan') ? Math.max(2.5, (sp.size || 1) / 0.85) : kind === 0 && (sp.back === 'plates' || sp.back === 'spikes') ? Math.max(3, (sp.size || 1) / 0.4) : 0 },
        uKind: { value: kind }, uSlit: { value: pupilType(sp, kind) }, uLid: { value: new V3(B.c.hide.r, B.c.hide.g, B.c.hide.b).multiplyScalar(0.62) }, uRim: { value: kind === 1 ? 1.4 : kind === 4 ? 1.0 : 0.6 }, uWet: { value: sp.water && kind !== 1 && kind !== 4 ? (sp.wet != null ? sp.wet : 1) : 0 },
        uSSS: { value: kind === 1 || kind === 4 ? new V3(0.16, 0.11, 0.08) : kind === 2 ? new V3(0.1, 0.1, 0.07) : new V3(0.22, 0.11, 0.08) }
      };
      // (anatomy) ribs, muscle grooves and flexing legs: strongest on lean, short-coated animals, softened under fur and thick hide
      var An = B.anat, lean = sp.role === 'herd' ? 1 : sp.role === 'pack' || sp.role === 'solo' ? 0.9 : 0.75, cover = kind === 1 ? 0.45 : kind === 5 ? 0.6 : kind === 4 ? 0.3 : 1;
      if (sp.anatomy === false || (sp.size || 1) < 0.3) An = null;
      uni.uAnatA = { value: new THREE.Vector4(An ? An.H : 0, An ? An.G : 1, An ? An.front : 0, An ? An.back : 0) };
      uni.uAnatB = { value: new THREE.Vector4(An ? An.L : 1, An ? lean * cover * (sp.ribs != null ? sp.ribs : 1) : 0, An ? cover : 0, An ? An.plan : 0) };
      uni.uAnatC = { value: new THREE.Vector4().fromArray(B.neckA || [0, 0, 0, 0]) };
      uni.uAnatS = { value: sp.size || 1 }; uni.uAnatK = { value: An ? 1 : 0 };
      uni.uFlexA = { value: An && (plan === 'quad' || plan === 'biped') ? (sp.legR || 0.16) * 0.09 : 0 };
      var r = cache[sp.id] = { geo: geo, geoLo: geoLo, cols: B.cols, uni: uni, height: B.height || 1, lockY: B.lockY || 0.5, neckBase: B.neckBase, serpentLen: B.serpentLen || 0, neckAmp: uni.uNeckAmp.value, wings: !!B.hasWings, verts: geo.attributes.position.count, kind: kind, softI: B.softI, shaggy: shaggy(sp, kind) && B.softI > 0 };
      return r;
    },
    /* build species in the background, one per idle slice, so walking into a new herd never stalls a frame */
    prewarm: function (list) {
      var q = list.filter(function (sp) { return sp && !cache[sp.id] && sp.plan !== 'special'; });
      function step() {
        var t0 = performance.now();
        while (q.length && performance.now() - t0 < 6) { var sp = q.shift(); if (!cache[sp.id]) try { DW.Creatures.build(sp); } catch (e) { } }
        if (q.length) setTimeout(step, 40);
      }
      setTimeout(step, 400);
    },
    /* Instanced renderer for one species: fill it each frame with the animals that are around */
    pool: function (scene, sp, max) {
      var b = DW.Creatures.build(sp);
      var uni = b.uni;
      var mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: sp.rough != null ? sp.rough : [0.55, 0.86, 0.38, 0.32, 0.78, 0.72][b.kind], metalness: sp.metal || (b.kind === 3 ? 0.18 : 0.02), envMapIntensity: 0.6, side: sp.plan === 'insect' || sp.wings || sp.back === 'sail' || sp.plan === 'floater' ? THREE.DoubleSide : THREE.FrontSide, transparent: sp.plan === 'floater', opacity: sp.plan === 'floater' ? 0.82 : 1 });
      mat.onBeforeCompile = function (sh) { patchShader(sh, uni, false); }; mat.extensions = { derivatives: true };
      mat.userData.ckey = 'creature' + (mat.side === THREE.DoubleSide ? 'd' : '') + (mat.transparent ? 't' : '');
      DW.atmoPatch(mat);
      var big = (sp.size || 1) > 0.6 && sp.plan !== 'insect' && sp.plan !== 'fish', dm = null;
      if (big) {
        dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
        dm.onBeforeCompile = function (sh) { patchShader(sh, uni, true); };
        dm.customProgramCacheKey = function () { return 'creatureDepth'; };
      }
      /* one instanced mesh (geometry + per-instance animation state) per level of detail; both share the material */
      function mkLevel(src) {
        var geo = new THREE.InstancedBufferGeometry();
        Object.keys(src.attributes).forEach(function (k) { geo.setAttribute(k, src.attributes[k]); }); if (src.index) geo.setIndex(src.index);
        var A = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), Bb = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
        A.setUsage(THREE.DynamicDrawUsage); Bb.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('aA', A); geo.setAttribute('aB', Bb);
        geo.boundingSphere = new THREE.Sphere(new V3(), 1e5);
        var m = new THREE.InstancedMesh(geo, mat, max);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        // r128 sizes instanceColor from mesh.count on first setColorAt, so make it up front at full size
        var ic = new Float32Array(max * 3); ic.fill(1); m.instanceColor = new THREE.InstancedBufferAttribute(ic, 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
        m.frustumCulled = false; m.count = 0; m.castShadow = big; m.receiveShadow = true;
        if (dm) m.customDepthMaterial = dm;
        scene.add(m);
        return { mesh: m, A: A, B: Bb, ic: ic, n: 0 };
      }
      var HI = mkLevel(b.geo), mesh = HI.mesh, aA = HI.A, aB = HI.B, icol = HI.ic;
      // far herds draw the coarse body (big pools only: the Field Guide / studio previews hold one animal up close)
      var LO = b.geoLo && max > 2 ? mkLevel(b.geoLo) : null, lodR2 = Math.pow(26 + 9 * (sp.size || 1), 2);
      function flush(L, cast) {
        var m = L.mesh; m.count = L.n; m.visible = L.n > 0; if (big) m.castShadow = cast;
        if (L.n) { m.instanceMatrix.needsUpdate = true; L.A.needsUpdate = true; L.B.needsUpdate = true; m.instanceColor.needsUpdate = true; }
      }
      mesh.onBeforeRender = function (r, s, cam) { if (s && s.isScene && (!DW.scene || s === DW.scene)) camP.copy(cam.position); };
      /* shaggy coats: shell fur (alpha-tested strand layers pushed out along the animated normal) on the nearest few animals */
      var fur = null, NS = furShellsMax();
      if (b.shaggy && NS > 0) {
        var fmax = Math.min(max, 3), fgeo = new THREE.InstancedBufferGeometry();
        Object.keys(b.geo.attributes).forEach(function (k) { fgeo.setAttribute(k, b.geo.attributes[k]); }); fgeo.setIndex(b.geo.index); fgeo.setDrawRange(0, b.softI);
        var fA = new THREE.InstancedBufferAttribute(new Float32Array(fmax * 4), 4), fB = new THREE.InstancedBufferAttribute(new Float32Array(fmax * 4), 4);
        fA.setUsage(THREE.DynamicDrawUsage); fB.setUsage(THREE.DynamicDrawUsage); fgeo.setAttribute('aA', fA); fgeo.setAttribute('aB', fB);
        fgeo.boundingSphere = new THREE.Sphere(new V3(), 1e5);
        var fIM = new THREE.InstancedBufferAttribute(new Float32Array(fmax * 16), 16); fIM.setUsage(THREE.DynamicDrawUsage);
        var fIC = new THREE.InstancedBufferAttribute(new Float32Array(fmax * 3).fill(1), 3); fIC.setUsage(THREE.DynamicDrawUsage);
        var flen = (sp.furLen || (sp.mane || sp.back === 'fur' ? 0.075 : 0.05)) / Math.pow(sp.size || 1, 0.35);
        fur = { max: fmax, n: 0, A: fA, B: fB, IM: fIM, IC: fIC, meshes: [], r2: Math.pow(16 + (sp.size || 1) * 5, 2), on: true };
        for (var si = 1; si <= NS; si++) {
          var fu = Object.assign({}, uni, { uShell: { value: si / NS }, uFurLen: { value: flen }, uLockY: { value: b.lockY }, uFurD: { value: (sp.size || 1) / 0.028 } });
          var fm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, envMapIntensity: 0.4 });
          fm.onBeforeCompile = (function (u) { return function (sh) { patchShader(sh, u, false); }; })(fu); fm.extensions = { derivatives: true };
          fm.userData.ckey = 'creatureFur'; DW.atmoPatch(fm);
          var smh = new THREE.InstancedMesh(fgeo, fm, fmax); smh.instanceMatrix = fIM; smh.instanceColor = fIC;
          smh.frustumCulled = false; smh.count = 0; smh.visible = false; smh.castShadow = false; smh.receiveShadow = true; smh.renderOrder = 1;
          scene.add(smh); fur.meshes.push(smh);
        }
      }
      var nearD = 1e12, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), S = new V3(), Pp = new V3(), C = new THREE.Color(), n = 0, hasColor = false;
      var P = {
        mesh: mesh, sp: sp, b: b, max: max,
        lo: LO ? LO.mesh : null,
        begin: function () { n = 0; HI.n = 0; if (LO) LO.n = 0; nearD = 1e12; },
        /* a: { pos, yaw, pitch?, roll?, scale, phase, gait, look, jaw, flash, brk, turn, wing, tint? } */
        put: function (a) {
          if (n >= max) return;
          var fp = DW.shadowFocus; if (fp) { var ddx = a.pos.x - fp.x, ddz = a.pos.z - fp.z, dd = ddx * ddx + ddz * ddz; if (dd < nearD) nearD = dd; }
          E.set(a.pitch || 0, a.yaw, a.roll || 0); Q.setFromEuler(E); var s = a.scale; S.set(s, s, s); Pp.copy(a.pos); if (a.lift) Pp.y += a.lift;
          var cd2 = Pp.distanceToSquared(camP), T = LO && cd2 > lodR2 ? LO : HI, k = T.n++;
          M.compose(Pp, Q, S); T.mesh.setMatrixAt(k, M);
          var i4 = k * 4, tA = T.A.array, tB = T.B.array; tA[i4] = a.phase; tA[i4 + 1] = a.gait; tA[i4 + 2] = a.look || 0; tA[i4 + 3] = a.jaw || 0;
          tB[i4] = a.flash || 0; tB[i4 + 1] = a.brk || 0; tB[i4 + 2] = a.turn || 0; tB[i4 + 3] = a.wing || 0;
          var tn = a.tint != null ? a.tint : 1, i3 = k * 3; T.ic[i3] = T.ic[i3 + 1] = T.ic[i3 + 2] = tn;
          if (fur && fur.on && fur.n < fur.max && cd2 < fur.r2 && T === HI) {
            var fn = fur.n++, f4 = fn * 4; M.toArray(fur.IM.array, fn * 16);
            for (var q = 0; q < 4; q++) { fur.A.array[f4 + q] = tA[i4 + q]; fur.B.array[f4 + q] = tB[i4 + q]; }
            fur.IC.array[fn * 3] = fur.IC.array[fn * 3 + 1] = fur.IC.array[fn * 3 + 2] = tn;
          }
          n++;
        },
        end: function (t) {
          uni.uTime.value = t;
          // the sun's shadow box only covers ~75 m around the player: herds further out skip the shadow pass entirely
          var sr = 85 + 12 * (sp.size || 1), cast = big && (!DW.shadowFocus || nearD < sr * sr);
          flush(HI, cast); if (LO) flush(LO, cast);
          if (fur) {
            var fc = fur.n, ns = furShells(), stp = ns > 0 ? Math.ceil(fur.meshes.length / ns) : 1e9; fur.meshes.forEach(function (m, mi) { m.count = fc; m.visible = fc > 0 && (fur.meshes.length - 1 - mi) % stp === 0; });
            if (fc) { fur.IM.needsUpdate = true; fur.A.needsUpdate = true; fur.B.needsUpdate = true; fur.IC.needsUpdate = true; }
            fur.n = 0; fur.on = furShells() > 0;   // the frame governor can take the fur away when the GPU struggles
          }
        }
      };
      return P;
    }
  };
})();
