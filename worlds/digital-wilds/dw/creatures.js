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

  /* ---------------------------------------------------------------- builder */
  function Builder(sp) {
    var B = { items: [], cols: [] };
    var C = sp.colors;
    B.c = { hide: natural(col3(C[0]), 'hide', sp), belly: natural(col3(C[1]), 'belly', sp), accent: natural(col3(C[2]), 'accent', sp), horn: natural(col3(C[3] == null ? 0xd8cfb8 : C[3]), 'horn', sp), glow: col3(C[4] == null ? 0xffb040 : C[4]), dark: col3(0x0c0a0c) };
    B.c.dirt = B.c.hide.clone().lerp(col3(0x3a3024), 0.6).multiplyScalar(0.8);
    B.c.eye = col3([0x7a4a14, 0x5a3a12, 0x8a6a1e, 0x4a3018, 0x6a5a2a][Math.floor(hash(sp.id.length, (sp.size || 1) * 7, (sp.colors[0] & 255) * 0.1) * 5)]);
    /* add(geometry, colour, {part, pivot:[x,y,z], along:fn(x,y,z)|number, brk, em, pat, mat}) ; mat: 0 skin 1 keratin 2 eye 3 membrane 4 armour plate 5 fur tuft */
    B.add = function (g, color, o) {
      o = o || {}; if (typeof color === 'number') color = natural(col3(color), 'hide', sp);
      var mat = o.mat != null ? o.mat : color === B.c.horn ? 1 : 0;
      B.items.push({ g: g, color: color, part: o.part || 0, pivot: o.pivot || [0, 0, 0], along: o.along == null ? 0 : o.along, brk: o.brk || 0, em: o.em || 0, pat: !!o.pat, stump: o.stump || null, prim: g.userData && g.userData.prim, soft: o.soft, mat: mat, ly: g.userData && g.userData.ly }); return g;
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
    B.merge = function () {
      var P = [], N = [], Cc = [], P1 = [], PV = [], P2 = [], PV2 = [], ST = [], I = [];
      var soft = [], hard = [];
      B.items.forEach(function (it) { (fusable(it) ? soft : hard).push(it); });
      var role = sp.role, res = role === 'monster' || role === 'titan' ? 68 : (sp.size || 1) >= 0.9 ? 44 : 34;
      var S = null;
      if (soft.length >= 2 && DW.Sculpt) {
        // drop parts too thin for the grid back to plain geometry
        var size0 = 0; soft.forEach(function (it) { var p = it.prim; if (p.t === 'e') size0 = Math.max(size0, Math.abs(p.c[2]) + Math.max.apply(null, p.r), Math.abs(p.c[1]) + Math.max.apply(null, p.r)); else size0 = Math.max(size0, Math.abs(p.a[2]), Math.abs(p.b[2]), Math.abs(p.a[1]), Math.abs(p.b[1])); });
        var hEst = size0 * 2 / res;
        var keep = soft.filter(function (it) { var p = it.prim, rmin = p.t === 'e' ? Math.min.apply(null, p.r) : Math.min(p.ra, p.rb); if (rmin < hEst * 0.6) { hard.push(it); return false; } return true; });
        soft = keep;
        if (soft.length >= 2) {
          var prims = soft.map(function (it) { var p = it.prim; return p.t === 'e' ? { t: 'e', c: p.c.slice(), m: p.m.slice(), r: p.r.slice() } : { t: 'c', a: p.a.slice(), b: p.b.slice(), ra: p.ra, rb: p.rb }; });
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
        } else soft.forEach(function (it) { hard.push(it); });
      } else soft.forEach(function (it) { hard.push(it); });
      B.sculpted = !!S; B.softV = P.length / 3; B.softI = I.length;
      hard.forEach(function (it) {
        var g = it.g; if (!g.attributes.normal || g.index) g.computeVertexNormals();
        var p = g.attributes.position.array, nn = g.attributes.normal.array, cnt = p.length / 3, base = P.length / 3;
        // eyes and small head details sunk into the sculpted head get pushed back out to the skin
        if (S && it.prim && it.prim.t === 'e' && (it.part === PART.HEAD || it.part === PART.BODY) && Math.max.apply(null, it.prim.r) < 0.25 * (sp.head || 1)) {
          var c0 = it.prim.c, f0 = S.field(c0[0], c0[1], c0[2]), rr = Math.max.apply(null, it.prim.r), push = -f0 - rr * 0.45;
          if (push > 0) { var gx = S.field(c0[0] + 0.01, c0[1], c0[2]) - S.field(c0[0] - 0.01, c0[1], c0[2]), gy = S.field(c0[0], c0[1] + 0.01, c0[2]) - S.field(c0[0], c0[1] - 0.01, c0[2]), gz = S.field(c0[0], c0[1], c0[2] + 0.01) - S.field(c0[0], c0[1], c0[2] - 0.01), gl = Math.hypot(gx, gy, gz) || 1; g = g.clone(); g.translate(gx / gl * push, gy / gl * push, gz / gl * push); p = g.attributes.position.array; }
        }
        // eyes: a local frame (cos angle to the gaze axis, azimuth) so the shader can paint iris, pupil and a wet highlight
        var eyeC = null, eyeAx = null;
        if (it.mat === 2 && it.prim && it.prim.t === 'e') {
          eyeC = [0, 0, 0]; for (var ei = 0; ei < cnt; ei++) { eyeC[0] += p[ei * 3] / cnt; eyeC[1] += p[ei * 3 + 1] / cnt; eyeC[2] += p[ei * 3 + 2] / cnt; }
          var ex = Math.sign(eyeC[0]) || 0, fw = sp.plan === 'fish' ? 0.35 : sp.role === 'pack' || sp.role === 'monster' || sp.claws ? 0.8 : 0.55;
          eyeAx = new V3(ex * (1 - fw), 0.12, fw).normalize();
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
    if (t === 'pair') [-1, 1].forEach(function (k) { B.add(X(new Co(0.12 * s, 1.1 * s, 6), hx + k * 0.3 * s, hy + 0.35 * s, hz - 0.1 * s, -0.9, 0, -k * 0.5), c, o); });
    if (t === 'forward') [-1, 1].forEach(function (k) { B.add(X(new Co(0.12 * s, 1.3 * s, 6), hx + k * 0.28 * s, hy + 0.15 * s, hz + 0.5 * s, 1.25, 0, -k * 0.15), c, o); });
    if (t === 'nose') { B.add(X(new Co(0.16 * s, 1.0 * s, 6), hx, hy + 0.2 * s, hz + 0.95 * s, 0.5, 0, 0), c, o); B.add(X(new Co(0.1 * s, 0.5 * s, 6), hx, hy + 0.32 * s, hz + 0.5 * s, 0.3, 0, 0), c, o); }
    if (t === 'crown') for (var i = 0; i < 5; i++) B.add(X(new Co(0.09 * s, (0.9 - Math.abs(i - 2) * 0.15) * s, 5), hx + (i - 2) * 0.17 * s, hy + 0.4 * s, hz - 0.2 * s, -2.2 + Math.abs(i - 2) * 0.1, 0, (i - 2) * -0.2), c, o);
    if (t === 'curl') [-1, 1].forEach(function (k) { B.add(X(new To(0.32 * s, 0.09 * s, 6, 12, 4.2), hx + k * 0.42 * s, hy + 0.2 * s, hz - 0.15 * s, 0, PI / 2, k * 0.4), c, o); });
    if (t === 'antler') [-1, 1].forEach(function (k) { var a = new V3(hx + k * 0.2 * s, hy + 0.3 * s, hz - 0.1 * s), b = new V3(hx + k * 0.8 * s, hy + 1.3 * s, hz - 0.4 * s); B.add(limb(a, b, 0.06 * s, 0.04 * s, 5), c, o); B.add(limb(a.clone().lerp(b, 0.5), new V3(hx + k * 0.9 * s, hy + 0.9 * s, hz + 0.2 * s), 0.04 * s, 0.02 * s, 4), c, o); B.add(limb(b, new V3(hx + k * 1.2 * s, hy + 1.7 * s, hz - 0.2 * s), 0.04 * s, 0.02 * s, 4), c, o); B.add(limb(b, new V3(hx + k * 0.6 * s, hy + 1.8 * s, hz - 0.7 * s), 0.04 * s, 0.02 * s, 4), c, o); });
    if (t === 'blade') B.add(X(new Co(0.5 * s, 1.6 * s, 4), hx, hy + 0.55 * s, hz - 0.2 * s, -0.5, PI / 4, 0, 0.3, 1, 1), c, o);
    if (t === 'frill') for (var f = 0; f < 7; f++) { var a2 = (f - 3) * 0.38; B.add(X(new Co(0.16 * s, 1.0 * s, 4), hx + Math.sin(a2) * 0.55 * s, hy + Math.cos(a2) * 0.45 * s + 0.1 * s, hz - 0.35 * s, -1.9, 0, -a2, 1, 1, 0.3), f % 2 ? B.c.accent : c, o); }
    if (t === 'glowlure') { B.add(limb(new V3(hx, hy + 0.3 * s, hz), new V3(hx, hy + 1.1 * s, hz + 0.9 * s), 0.05 * s, 0.03 * s, 5), c, o); B.add(X(new Sp(0.16 * s, 8, 6), hx, hy + 1.1 * s, hz + 0.95 * s), B.c.glow, { part: PART.HEAD, pivot: B.neckBase, brk: 1, em: 1 }); }
  }
  function backDeco(B, sp, z0, z1, y, w, s) {   // ornaments along the spine: break group 4
    var t = sp.back || 'none', n = Math.max(3, Math.round((z0 - z1) / (0.45 * s))), o = { part: PART.TORSO, brk: 4 };
    for (var i = 0; i < n; i++) {
      var f = i / (n - 1), z = z0 + (z1 - z0) * f, hh = Math.sin(f * PI) * 0.7 + 0.3;
      if (t === 'plates') B.add(X(new Co(0.32 * s * hh, 0.9 * s * hh, 4), 0, y + 0.3 * s * hh, z, -0.3, PI / 4, 0, 1, 1, 0.35), i % 2 ? B.c.accent : B.c.horn, { part: PART.TORSO, brk: 4, mat: 4 });
      if (t === 'spikes') B.add(X(new Co(0.11 * s, 0.8 * s * hh, 5), 0, y + 0.3 * s * hh, z, -0.45, 0, 0), B.c.horn, o);
      if (t === 'sail' && i < n - 1) { var g = new THREE.BufferGeometry(), zz = z0 + (z1 - z0) * (i + 1) / (n - 1), h2 = (Math.sin((i + 1) / (n - 1) * PI) * 0.7 + 0.3); g.setAttribute('position', new THREE.Float32BufferAttribute([0, y, z, 0, y + 1.5 * s * hh, z - 0.05, 0, y, zz, 0, y + 1.5 * s * hh, z - 0.05, 0, y + 1.5 * s * h2, zz, 0, y, zz, 0, y, zz, 0, y + 1.5 * s * hh, z - 0.05, 0, y, z, 0, y, zz, 0, y + 1.5 * s * h2, zz, 0, y + 1.5 * s * hh, z - 0.05], 3)); B.add(g, i % 2 ? B.c.accent : B.c.glow, { part: PART.TORSO, brk: 4, em: sp.glowSail ? 0.5 : 0, mat: 3 }); }
      if (t === 'crystals' && i % 2 === 0) B.add(X(new Oc(0.28 * s * hh, 0), (hash(i, 1, 2) - 0.5) * w * 0.6, y + 0.35 * s * hh, z, 0.2, i, 0, 1, 2.2, 1), B.c.glow, { part: PART.TORSO, brk: 4, em: 0.9 });
      if (t === 'fur') B.add(X(new Co(0.14 * s, 0.55 * s * hh, 4), (hash(i, 3, 1) - 0.5) * 0.2 * s, y + 0.15 * s, z, -0.9, 0, 0), B.c.accent, { part: PART.TORSO, brk: 4, mat: 5 });
      if (t === 'moss' && i % 2 === 0) { B.add(X(new Ic(0.5 * s * hh, 0), (hash(i, 4, 4) - 0.5) * w, y + 0.1 * s, z), 0x4a6a2a, { part: PART.TORSO, brk: 0 }); if (sp.trees && i % 4 === 0) { B.add(X(new Cy(0.06 * s, 0.1 * s, 1.6 * s, 5), (hash(i, 5, 5) - 0.5) * w * 0.8, y + 0.8 * s, z), 0x4a3226, { part: PART.TORSO }); B.add(X(new Ic(0.6 * s, 0), (hash(i, 5, 5) - 0.5) * w * 0.8, y + 1.8 * s, z, 0, 0, 0, 1, 0.7, 1), 0x3e6a2a, { part: PART.TORSO }); } }
    }
    if (t === 'shell') B.add(X(new Sp(1, 14, 9, 0, PI * 2, 0, PI / 2), 0, y - 0.35 * s, (z0 + z1) / 2, 0, 0, 0, w * 0.62, 0.75 * s, (z0 - z1) * 0.62), B.c.accent, { part: PART.TORSO, brk: 4, pat: true, mat: 4 });
  }
  function head(B, sp, hx, hy, hz, s) {
    var o = { part: PART.HEAD, pivot: B.neckBase }, snout = sp.snout == null ? 1 : sp.snout, beak = sp.beak;
    B.add(X(new Sp(0.5 * s, 12, 9), hx, hy, hz, 0, 0, 0, 0.85, 0.8, 1.05), B.c.hide, { part: PART.HEAD, pivot: B.neckBase, pat: true });
    if (beak) B.add(X(new Co(0.28 * s, 1.0 * s * snout, 7), hx, hy - 0.05 * s, hz + 0.75 * s * snout, PI / 2, 0, 0), B.c.horn, o);
    else B.add(X(new Cy(0.24 * s, 0.38 * s, 0.9 * s * snout, 8), hx, hy - 0.05 * s, hz + 0.5 * s * snout, PI / 2, 0, 0), B.c.hide, { part: PART.HEAD, pivot: B.neckBase, pat: true });
    var skin = { part: PART.HEAD, pivot: B.neckBase, pat: true };
    // skull anatomy: brow ridges over the eyes, cheek (jaw muscle) masses, nostrils at the muzzle, ears on mammals
    if (s > 0.25) {
      [-1, 1].forEach(function (k) {
        B.add(X(new Sp(1, 8, 6), hx + k * 0.27 * s, hy + 0.19 * s, hz + 0.22 * s, 0.15, 0, k * 0.35, 0.14 * s, 0.075 * s, 0.17 * s), B.c.hide, skin);
        if (!beak) B.add(X(new Sp(1, 8, 6), hx + k * 0.25 * s, hy - 0.12 * s, hz + 0.08 * s, 0, 0, 0, 0.17 * s, 0.2 * s, 0.26 * s), B.c.hide, skin);
        if (!beak) B.add(X(new Sp(1, 6, 5), hx + k * 0.1 * s, hy + 0.06 * s, hz + 0.93 * s * snout, 0, 0, k * 0.5, 0.05 * s, 0.035 * s, 0.04 * s), B.c.dark, { part: PART.HEAD, pivot: B.neckBase });
      });
      var ht = sp.horns || 'none';
      if ((sp.ears || skinKind(sp) === 1) && sp.ears !== false && sp.plan === 'quad' && ht !== 'crown' && ht !== 'frill' && ht !== 'blade') [-1, 1].forEach(function (k) {
        var e = sp.ears || 1; B.add(X(new Co(0.12 * s * e, 0.34 * s * e, 7), hx + k * 0.31 * s, hy + 0.3 * s, hz - 0.2 * s, -0.55, 0, -k * 1.0, 1, 1, 0.4), B.c.hide, skin);
      });
    }
    var jx = hx, jy = hy - 0.24 * s, jz = hz + 0.05 * s; B.jaw = [jx, jy, jz];
    if (!beak) {
      // lower jaw: a tapered, rounded mandible (chin narrower than the hinge), never a box
      var jg = new Sp(1, 12, 8); jg.scale(0.2 * s, 0.075 * s, 0.44 * s * snout);
      var jp = jg.attributes.position; for (var ji = 0; ji < jp.count; ji++) { var jzz = jp.getZ(ji) / (0.44 * s * snout); jp.setX(ji, jp.getX(ji) * (1 - Math.max(0, jzz) * 0.35)); if (jp.getY(ji) > 0) jp.setY(ji, jp.getY(ji) * 0.45); }
      jg.computeVertexNormals(); jg.translate(jx, jy - 0.01 * s, jz + 0.45 * s * snout);
      B.add(jg, B.c.belly, { part: PART.JAW, pivot: B.neckBase });
      if (sp.teeth !== false) for (var i = 0; i < 4; i++) [-1, 1].forEach(function (k) { B.add(X(new Co(0.035 * s, 0.14 * s, 4), jx + k * 0.17 * s, jy + 0.08 * s, jz + (0.25 + i * 0.18) * s * snout), B.c.horn, { part: PART.JAW, pivot: B.neckBase }); });
    }
    [-1, 1].forEach(function (k) { B.add(X(new Sp(0.07 * s, 12, 9), hx + k * 0.33 * s, hy + 0.1 * s, hz + 0.28 * s), sp.eyeGlow ? B.c.glow : B.c.eye, { part: PART.HEAD, pivot: B.neckBase, em: sp.eyeGlow ? 1 : 0, mat: 2 }); });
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
      if (i > 0) { var pr0 = pts[i - 1], rPrev = r0 + (r1 - r0) * ((i - 1) / (n - 1)); B.add(limb(pr0, p, rPrev * 0.86, r * 0.86, 6), color, { part: part, pivot: pivot, along: alongFn, pat: pat, brk: brkTip && f > 0.55 ? 2 : 0, soft: true }); }
    }
    return pts;
  }

  /* ---------------------------------------------------------------- body plans
     Built facing +Z, standing on y = 0, in "unit" metres; the instance matrix scales by sp.size. */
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
      var x = l[0] * G * 0.62, z = l[1], hipY = H - G * 0.25 + (l[3] - 1) * 0.3, kneeY = hipY * 0.48, len = l[3];
      var hip = new V3(x, hipY, z), knee = new V3(x * 1.05, kneeY * len / Math.max(len, 1), z + (l[1] > 0 ? 0.08 : -0.12) * LL), foot = new V3(x * 1.05, 0.08, z + 0.04);
      var al = function (xx, yy) { return 1 - yy / hipY; }, o = { part: l[2], pivot: [x, hipY, z], along: al };
      B.add(limb(hip, knee, legR * 1.7, legR * 1.15, 8), B.c.hide, { part: l[2], pivot: [x, hipY, z], along: al, pat: true });
      // shoulder / haunch muscle mass swelling out of the body over the top of the leg
      B.add(X(new Sp(1, 10, 8), x * 1.04, hipY - legR * 0.7, z + (l[1] > 0 ? 0.06 : -0.08) * LL, l[1] > 0 ? 0.25 : -0.2, 0, 0, legR * 2.0, legR * 3.1, legR * 2.5), B.c.hide, { part: l[2], pivot: [x, hipY, z], along: al, pat: true });
      B.add(X(new Sp(legR * 1.15, 8, 6), knee.x, knee.y, knee.z), B.c.hide, o);
      B.add(limb(knee, foot, legR * 1.1, legR * 0.85, 7), B.c.hide, o);
      B.add(X(new Cy(legR * 1.0, legR * 1.25, 0.18, 8), foot.x, 0.09, foot.z + 0.04), sp.claws ? B.c.dark : B.c.horn, o);
      if (sp.claws) for (var c = -1; c <= 1; c++) B.add(X(new Co(0.04 * LL, 0.2 * LL, 4), foot.x + c * legR * 0.6, 0.06, foot.z + legR * 1.3, PI / 2, 0, 0), B.c.horn, o);
      if (sp.bigLegs) B.col(x, hipY * 0.6, z, legR * 2.2, 'leg');
    });
    // neck + head
    var na = sp.neckAngle == null ? 0.55 : sp.neckAngle, nb = new V3(0, H + G * 0.25, front + G * 0.45);
    B.neckBase = [nb.x, nb.y, nb.z];
    var nd = new V3(0, Math.sin(na), Math.cos(na)), nr = Math.max(0.18, G * 0.45 * (sp.neckR || 1));
    var pts = chain(B, nb, nd, NL, Math.max(2, Math.round(NL / 0.35) + 1), nr, nr * 0.75, PART.NECK, B.neckBase, B.c.hide, true);
    var hp = pts[pts.length - 1].clone().addScaledVector(nd, 0.2 * HS); hp.y -= 0.05;
    head(B, sp, hp.x, hp.y, hp.z + 0.1 * HS, HS);
    if (NL > 1.2) B.col(nb.x, nb.y + nd.y * NL * 0.5, nb.z + nd.z * NL * 0.5, nr * 1.3, 'neck');
    // tail
    if (TL > 0.05) {
      var tb = new V3(0, H + 0.05, back - G * 0.7); B.tailBase = [tb.x, tb.y, tb.z];
      var td = new V3(0, sp.tailUp || -0.25, -1).normalize(), tr = (sp.tailR || 0.35) * G;
      var tp = chain(B, tb, td, TL, Math.max(3, Math.round(TL / 0.35) + 1), tr * 1.3, tr * 0.22, PART.TAIL, B.tailBase, B.c.hide, true, true);
      var tip = tp[tp.length - 1];
      if (sp.tailTip === 'club') B.add(X(new Ic(tr * 1.6, 1), tip.x, tip.y, tip.z), B.c.accent, { part: PART.TAIL, pivot: B.tailBase, along: 1, brk: 2, mat: 4 });
      if (sp.tailTip === 'blade') B.add(X(new Co(tr * 1.4, tr * 6, 4), tip.x, tip.y, tip.z - tr * 2.5, -PI / 2, 0, 0, 1, 1, 0.3), B.c.horn, { part: PART.TAIL, pivot: B.tailBase, along: 1, brk: 2 });
      if (sp.tailTip === 'spikes') for (var k = 0; k < 4; k++) B.add(X(new Co(tr * 0.35, tr * 3, 5), tip.x + Math.cos(k * 1.57) * tr, tip.y + Math.sin(k * 1.57) * tr, tip.z, Math.sin(k * 1.57) * -1.2, 0, Math.cos(k * 1.57) * -1.2 * 0 + (k - 1.5) * 0.5), B.c.horn, { part: PART.TAIL, pivot: B.tailBase, along: 1, brk: 2 });
      if (sp.tailTip === 'fan') for (k = 0; k < 5; k++) B.add(X(new Co(tr * 0.6, tr * 4, 4), tip.x + (k - 2) * tr * 0.5, tip.y + tr, tip.z - tr, -2.2, 0, (k - 2) * 0.35, 1, 1, 0.3), k % 2 ? B.c.accent : B.c.glow, { part: PART.TAIL, pivot: B.tailBase, along: 1, brk: 2, em: sp.glowFan ? 0.6 : 0 });
      if (sp.tailTip === 'glow') B.add(X(new Sp(tr * 1.1, 8, 6), tip.x, tip.y, tip.z), B.c.glow, { part: PART.TAIL, pivot: B.tailBase, along: 1, brk: 2, em: 1 });
      for (k = 1; k < tp.length; k += 2) B.col(tp[k].x, tp[k].y, tp[k].z, Math.max(0.25, tr * (1 - k / tp.length * 0.7)) * 1.2, 'tail');
    }
    backDeco(B, sp, front + G * 0.3, back - G * 0.2, H + G * 0.78, G, sp.decoScale || Math.max(0.6, G));
    if (sp.wings) wings(B, sp, H + G * 0.5, front * 0.6, G);
    if (sp.mane) for (var m = 0; m < 14; m++) { var ma = m / 14 * PI * 2; B.add(X(new Co(0.12 * G, 0.6 * G, 4), nb.x + Math.cos(ma) * nr * 1.1, nb.y + Math.sin(ma) * nr * 1.1 + 0.1, nb.z + 0.1, Math.sin(ma) * 0.9 - 0.4, 0, -Math.cos(ma) * 0.9), m % 2 ? B.c.accent : (sp.glowMane ? B.c.glow : B.c.hide), { part: PART.NECK, pivot: B.neckBase, along: 0.1, em: sp.glowMane ? 0.7 : 0, mat: 5 }); }
    B.height = H + G;
    B.lockY = H;
  };
  PLANS.biped = function (B, sp) {
    var L = sp.len || 2.4, G = sp.girth || 0.65, LL = sp.leg || 1.4, HS = sp.head || 1.0, TL = sp.tail || 2.4, NL = sp.neck || 0.6, legR = sp.legR || 0.2;
    var H = LL + G * 0.3;
    B.add(X(new Sp(1, 18, 12), 0, H + 0.1, 0.1, -0.15, 0, 0, G, G * 0.95, L * 0.5), B.c.hide, { part: PART.TORSO, pat: true });
    B.add(X(new Sp(1, 14, 10), 0, H + 0.35, L * 0.35, -0.3, 0, 0, G * 0.85, G * 0.85, G), B.c.hide, { part: PART.TORSO, pat: true });
    B.col(0, H + 0.2, 0.1, G * 1.15, 'body');
    [-1, 1].forEach(function (k, i) {   // legs: thigh, shin back, long foot
      var x = k * G * 0.6, hip = new V3(x, H, -0.15 * L), knee = new V3(x * 1.1, H * 0.55, 0.25 * LL), ankle = new V3(x * 1.1, H * 0.2, -0.2 * LL), toe = new V3(x * 1.1, 0.05, 0.3 * LL);
      var o = { part: 9 + i, pivot: [hip.x, hip.y, hip.z], along: function (xx, yy) { return 1 - yy / H; } };
      B.add(limb(hip, knee, legR * 2.0, legR * 1.3, 8), B.c.hide, { part: 9 + i, pivot: o.pivot, along: o.along, pat: true });
      B.add(X(new Sp(1, 10, 8), x * 1.05, H - legR * 0.9, -0.1 * L, -0.35, 0, 0, legR * 2.1, legR * 3.0, legR * 2.6), B.c.hide, { part: 9 + i, pivot: o.pivot, along: o.along, pat: true });   // haunch
      B.add(limb(knee, ankle, legR * 1.1, legR * 0.8, 7), B.c.hide, o); B.add(limb(ankle, toe, legR * 0.75, legR * 0.5, 6), B.c.hide, o);
      for (var c = -1; c <= 1; c++) B.add(X(new Co(0.05 * LL, 0.25 * LL, 4), toe.x + c * 0.12 * LL, 0.06, toe.z + 0.15 * LL, PI / 2, 0, 0), B.c.horn, o);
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
    if (sp.tailTip === 'blade') B.add(X(new Co(tr * 1.0, tr * 4, 4), tip.x, tip.y, tip.z - tr * 1.5, -PI / 2, 0, 0, 1, 1, 0.3), B.c.horn, { part: PART.TAIL, pivot: B.tailBase, along: 1, brk: 2 });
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
      B.add(X(new Sp(0.08 * HS, 10, 8), k * 0.22 * HS, H + 0.15, hz + 0.25 * HS), sp.eyeGlow ? B.c.glow : B.c.dark, { part: PART.HEAD, pivot: B.neckBase, em: sp.eyeGlow ? 1 : 0, mat: 2 });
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
  function wings(B, sp, y, z, G) {   // arm + three fingers + membrane (or feathers), built spread out
    var span = sp.wingSpan || 3.2, feather = sp.feathers;
    [-1, 1].forEach(function (k) {
      var part = k < 0 ? PART.WINGR : PART.WINGL, sh = new V3(k * G * 0.55, y, z), pv = [sh.x, sh.y, sh.z];
      var o = { part: part, pivot: pv, along: function (x) { return Math.abs(x - sh.x) / span; } };
      var el = new V3(k * (G * 0.55 + span * 0.42), y + 0.25, z - 0.2), wr = new V3(k * (G * 0.55 + span * 0.72), y + 0.1, z - 0.1);
      B.add(limb(sh, el, 0.14 * G + 0.05, 0.1 * G + 0.04, 6), B.c.hide, o); B.add(limb(el, wr, 0.1 * G + 0.04, 0.07 * G + 0.03, 6), B.c.hide, o);
      var tips = [new V3(k * (G * 0.55 + span), y, z - 0.6), new V3(k * (G * 0.55 + span * 0.85), y, z - span * 0.45), new V3(k * (G * 0.55 + span * 0.5), y, z - span * 0.55)];
      if (feather) {
        for (var f = 0; f < 9; f++) { var t = f / 8, root = el.clone().lerp(wr, Math.min(1, t * 1.6)), tipP = new V3(root.x + k * 0.3, y - 0.02, root.z - span * (0.35 + 0.2 * Math.sin(t * PI))); var g = limb(root, tipP, 0.12, 0.05, 4); g.scale(1, 0.25, 1); B.add(g, f % 3 === 0 ? B.c.accent : B.c.hide, o); }
        var g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute([sh.x, sh.y, sh.z, el.x, el.y, el.z, sh.x, sh.y, sh.z - span * 0.4, el.x, el.y, el.z, el.x, el.y - 0.02, el.z - span * 0.45, sh.x, sh.y, sh.z - span * 0.4], 3)); B.add(g2, B.c.hide, { part: part, pivot: pv, along: o.along });
      } else {
        // finger bones: tapered, slightly bowed, with a knuckle at the wrist and a small hooked claw on the leading digit
        tips.forEach(function (tp, ti) { var mid = wr.clone().lerp(tp, 0.5); mid.y += 0.04 * span; B.add(limb(wr, mid, 0.06 * G + 0.025, 0.045 * G + 0.018, 5), B.c.hide, o); B.add(limb(mid, tp, 0.045 * G + 0.018, 0.012, 5), B.c.hide, o); });
        B.add(X(new Sp(0.08 * G + 0.04, 7, 5), wr.x, wr.y, wr.z), B.c.hide, o);
        var thumb = new V3(wr.x - k * 0.1 * span, wr.y + 0.06 * span, wr.z + 0.08 * span); B.add(limb(wr, thumb, 0.03 * G + 0.012, 0.004, 4), B.c.horn, o);
        /* membrane: a fan from the wrist over arm, fingers and flank. The trailing edge scallops inward between the
           finger tips and the skin billows below the bones, so the wing reads as stretched skin, never a flat slab */
        var hip = new V3(k * G * 0.45, y - 0.12, z - span * 0.42), bnd = [], R = 4, sagE = 0.2, bil = 0.05 * span;
        bnd.push({ p: el, w: 0 }, { p: sh, w: 0 }, { p: sh.clone().lerp(hip, 0.5).add(new V3(k * 0.02 * span, -0.03 * span, 0)), w: 0.6 }, { p: hip, w: 0 });
        var trail = [hip, tips[2], tips[1], tips[0]];
        for (var ti = 0; ti < 3; ti++) {
          var a0 = trail[ti], a1 = trail[ti + 1], ct = new V3().addVectors(a0, a1).multiplyScalar(0.5), inw = new V3().subVectors(wr, ct);
          for (var si = 1; si <= 3; si++) { var u = si / 4, pp = a0.clone().lerp(a1, u).addScaledVector(inw, Math.sin(u * PI) * sagE); bnd.push({ p: pp, w: Math.sin(u * PI) }); }
          bnd.push({ p: a1, w: 0 });
        }
        var pos = [], rp = function (b, r) { var t = r / R; return [wr.x + (b.p.x - wr.x) * t, wr.y + (b.p.y - wr.y) * t - bil * b.w * Math.sin(t * PI * 0.85), wr.z + (b.p.z - wr.z) * t]; };
        for (var bi = 0; bi < bnd.length - 1; bi++) for (var r = 0; r < R; r++) {
          var q00 = rp(bnd[bi], r), q01 = rp(bnd[bi], r + 1), q10 = rp(bnd[bi + 1], r), q11 = rp(bnd[bi + 1], r + 1);
          var tri = r === 0 ? [q00, q01, q11] : [q00, q01, q11, q00, q11, q10];
          if (k < 0) tri.reverse();
          tri.forEach(function (v) { pos.push(v[0], v[1], v[2]); });
          for (var tv = tri.length - 1; tv >= 0; tv--) pos.push(tri[tv][0], tri[tv][1] - 0.012, tri[tv][2]);
        }
        var mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        B.add(mg, sp.glowWings ? B.c.glow : B.c.accent, { part: part, pivot: pv, along: o.along, em: sp.glowWings ? 0.35 : 0, mat: 3 });
      }
      B.col(el.x, el.y, el.z, 0.5 * G + 0.2, k < 0 ? 'wingR' : 'wingL');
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
    for (var f = 0; f < 5; f++) B.add(X(new Co(0.12 * L, 0.9 * L, 4), (f - 2) * 0.08 * L, H + G, -L * 0.75, -PI / 2 - 0.1, 0, (f - 2) * 0.25, 1, 1, 0.25), f % 2 ? B.c.accent : B.c.hide, { part: PART.TAIL, pivot: B.tailBase, along: 0.6 });
    [-1, 1].forEach(function (k, i) { var o = { part: 9 + i, pivot: [k * G * 0.4, H + G * 0.6, 0], along: 0.8 }; B.add(limb(new V3(k * G * 0.4, H + G * 0.6, 0), new V3(k * G * 0.4, 0.05, 0.05), 0.04 * L + 0.01, 0.025 * L + 0.01, 5), B.c.horn, o); });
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
    [-1, 1].forEach(function (k) { B.add(X(new Sp(G * 0.15, 8, 6), k * G * 0.5, G * 0.3, L * 0.32), sp.eyeGlow ? B.c.glow : B.c.eye, { part: PART.BODY, pivot: [0, 0, 0], along: 0, em: sp.eyeGlow ? 1 : 0, mat: 2 }); });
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
    'varying float vFlash;',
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
    '  vFlash = aB.x;',
    // broken parts collapse into the stump they broke from
    '  float brk = aP1.z; if(brk > 0.5 && mod(floor(aB.y / brk), 2.0) > 0.5){ p = aStump; return; }',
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
  var CRE_GLSL = [
    'float dw_h1(vec2 dw_p){ return fract(sin(dot(dw_p, vec2(127.1,311.7)))*43758.5453); }',
    // dw_q.x runs tail-ward (or down dw_a leg), dw_q.y around the body. front rows overlap the rows behind them like shingles.
    // returns (height, crevice, per-scale id, across-scale offset)
    'vec4 dwScales(vec2 dw_q){',
    '  float dw_k = floor(dw_q.x*2.0);',
    '  for(int dw_i=1;dw_i>=0;dw_i--){',
    '    float dw_kk = dw_k - float(dw_i), dw_off = mod(dw_kk, 2.0)*0.5;',
    '    float dw_cy = floor(dw_q.y - dw_off + 0.5) + dw_off;',
    '    vec2 dw_d = dw_q - vec2(dw_kk*0.5 + 0.28, dw_cy);',
    '    float dw_t = length(dw_d*vec2(1.3, 1.0))/0.64;',
    '    if(dw_t < 1.0 || dw_i == 0){ dw_t = min(dw_t, 1.0);',
    '      float dw_h = (0.6 + 0.4*clamp(dw_d.x*2.4, -1.0, 1.0))*(1.0 - dw_t*dw_t*dw_t);',
    '      return vec4(dw_h, smoothstep(0.7, 1.0, dw_t), dw_h1(vec2(dw_kk, dw_cy)), dw_d.y); }',
    '  }',
    '  return vec4(0.0);',
    '}',
    'float dwFur(vec3 dw_p, vec3 dw_on, float dw_f){',
    '  vec3 dw_fl = normalize(vec3(0.0, -0.7*(1.0 - abs(dw_on.y)), -1.0));',          // combed toward the tail and down the flanks
    '  float dw_a = dot(dw_p, dw_fl); vec3 dw_pp = dw_p - dw_fl*dw_a;',
    '  float dw_strand = skinN(dw_pp*dw_f*5.0 + dw_fl*dw_a*dw_f*0.6), dw_clump = skinN(dw_p*dw_f*0.55 + 2.7);',
    '  return dw_strand*0.55 + dw_clump*0.45; }'
  ].join('\n');
  var CRE_FRAG = [
    'float dwM = floor(vMat + 0.01), dwTip = fract(vMat)/0.9, dwH = 0.5, dwRo = 0.0, dwBk = 1.0, dwV = 0.0;',
    'vec3 dwN = normalize(vObjN), dwQ = vObjP*uSkinF;',
    'float dwFw = length(fwidth(dwQ)), dwAA = 1.0 - smoothstep(0.1, 0.32, dwFw);',          // pattern cell < ~3 px: fade to its average
    'if(dwM < 0.5 || dwM > 4.5){',
    '  if(uKind > 0.5 && uKind < 1.5 || dwM > 4.5){',                                          // fur: soft clumps + fine combed strands
    '    vec3 dw_fl = normalize(vec3(0.0, -0.7*(1.0 - abs(dwN.y)), -1.0));',
    '    float dw_a = dot(vObjP, dw_fl); vec3 dw_pp = vObjP - dw_fl*dw_a;',
    '    float dw_cl = skinN(vObjP*uSkinF*0.6 + 2.7), dw_aaS = 1.0 - smoothstep(0.05, 0.2, dwFw*4.0);',
    '    float dw_sn = dw_aaS > 0.01 ? skinN(dw_pp*uSkinF*4.0 + dw_fl*dw_a*uSkinF*1.3) : 0.5;',
    // matted locks: overlapping shingles of hair combed tail-ward and down the flanks (down the legs), warped so no
    // two rows line up; big clumps survive at range, small locks up close. Dark under-fur shows between locks, tips bleach.
    '    float dw_lg = vLeg, dw_u = dw_lg > 0.5 ? -vObjP.y : -vObjP.z - 0.55*vObjP.y*(1.0 - abs(dwN.y));',
    '    bool dw_sd = dw_lg > 0.5 ? abs(dwN.z) < 0.5 : abs(dwN.y) < 0.6;',
    '    vec2 dw_q = vec2(dw_u, dw_sd ? (dw_lg > 0.5 ? vObjP.z : vObjP.y) : vObjP.x);',
    '    dw_q += (vec2(skinN(dwQ*0.7), skinN(dwQ*0.7 + 4.1)) - 0.5)*(1.1/uSkinF);',
    '    float dw_aaL = 1.0 - smoothstep(0.045, 0.095, dwFw*3.6), dw_aaK = 1.0 - smoothstep(0.1, 0.24, dwFw*1.2);',
    '    vec4 dw_k = dw_aaK > 0.01 ? dwScales(dw_q*uSkinF*vec2(0.38, 1.2) + 1.3) : vec4(0.5, 0.25, 0.5, 0.0);',
    '    vec4 dw_l = dw_aaL > 0.01 ? dwScales(dw_q*uSkinF*vec2(1.1, 3.6) + vec2(0.0, dw_k.z*3.0)) : vec4(0.5, 0.25, 0.5, 0.0);',
    '    dw_k = mix(vec4(0.5, 0.25, 0.5, 0.0), dw_k, dw_aaK); dw_l = mix(vec4(0.5, 0.25, 0.5, 0.0), dw_l, dw_aaL);',
    '    float dw_tipL = dw_l.x*0.55 + dw_k.x*0.45, dw_root = clamp(dw_k.y*0.8 + dw_l.y*0.6, 0.0, 1.0);',
    '    diffuseColor.rgb *= 1.2*mix(0.62, 1.12, dw_tipL)*(1.0 - dw_root*0.38)*(0.9 + 0.2*dw_cl)*(0.9 + 0.2*dw_k.z)*(1.0 + (dw_sn - 0.5)*0.3*dw_aaS);',
    '    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)))*vec3(1.1, 1.0, 0.86), smoothstep(0.62, 1.0, dw_tipL)*0.35);',
    '    dwH = dw_tipL*0.7 + dw_sn*0.3*dw_aaS; dwRo = 0.22; dwBk = 0.3; dwAA = max(dw_aaL, dw_aaK*0.7);',
    '  } else if(uKind > 1.5 && uKind < 2.5){',                                                // chitin: segment sutures, fine pitting, glossy
    '    float dw_pits = skinN(dwQ*1.7), dw_seg = smoothstep(0.0, 0.1, fract(-vObjP.z*uSkinF*0.3));',
    '    diffuseColor.rgb *= mix(1.0, (0.94 + 0.1*dw_pits)*(0.84 + 0.16*dw_seg), dwAA); dwH = dw_pits*0.3 + dw_seg*0.7; dwRo = -0.22;',
    '  } else if(uKind > 4.5){',                                                               // leathery hide: folds + pores
    '    float dw_w1 = skinN(vec3(dwQ.x*0.35, dwQ.y*2.2, dwQ.z*0.35)), dw_w2 = skinN(dwQ*1.6 + 5.0);',
    '    float dw_fold = 1.0 - abs(dw_w1*2.0 - 1.0);',
    '    diffuseColor.rgb *= mix(1.0, (0.88 + 0.16*dw_fold)*(0.95 + 0.08*dw_w2), dwAA); dwH = dw_fold*0.75 + dw_w2*0.25; dwRo = 0.05;',
    '  } else {',                                                                              // scales (0), fish (3), feathers (4)
    '    float dw_leg = vLeg, dw_u = dw_leg > 0.5 ? -vObjP.y : -vObjP.z;',
    '    vec2 dw_qa = vec2(dw_u, dw_leg > 0.5 ? vObjP.z : vObjP.y), dw_qb = vec2(dw_u, vObjP.x);',
    '    float dw_wb = dw_leg > 0.5 ? smoothstep(0.35, 0.65, abs(dwN.z)) : smoothstep(0.45, 0.75, abs(dwN.y));',
    '    float dw_back = dw_leg > 0.5 || uKind > 2.5 ? 1.0 : mix(1.0, 0.5, smoothstep(0.55, 0.9, dwN.y));',   // bigger plates along the spine
    '    vec2 dw_st = uKind > 3.5 ? vec2(0.6, 1.0) : vec2(1.0);',
    // two octaves: small overlapping scales (gone before a row is < ~4 px, so no moire) over broad plate rows that carry
    // per-plate tone further out. One orientation per pixel (a clean seam beats a blend of two unrelated patterns).
    '    float dw_aaF = 1.0 - smoothstep(0.045, 0.095, dwFw), dw_aaC = 1.0 - smoothstep(0.13, 0.26, dwFw);',
    '    vec2 dw_q = dw_wb < 0.5 ? dw_qa*dw_st : dw_qb*dw_back*dw_st;',
    '    vec4 dw_sc = dw_aaC > 0.01 ? dwScales(dw_q*uSkinF*0.42 + 3.7) : vec4(0.55, 0.25, 0.5, 0.0);',
    '    vec4 dw_s = dw_aaF > 0.01 ? dwScales(dw_q*uSkinF*1.25) : vec4(0.55, 0.25, 0.5, 0.0);',
    '    dw_s = mix(vec4(0.55, 0.25, 0.5, 0.0), dw_s, dw_aaF); dw_sc = mix(vec4(0.55, 0.25, 0.5, 0.0), dw_sc, dw_aaC);',
    '    float dw_crev = max(dw_s.y, dw_sc.y*0.8); dwH = dw_s.x*0.6 + dw_sc.x*0.4;',
    '    float dw_tone = (0.86 + 0.2*dw_s.z)*(0.88 + 0.24*dw_sc.z)*(1.0 - dw_crev*0.3)*(0.94 + 0.12*dw_s.x);',
    '    dwAA = max(dw_aaF, dw_aaC*0.6);',
    '    if(uKind > 3.5) dw_tone = (0.95 + 0.08*dw_s.z)*(1.0 - dw_crev*0.16)*(1.0 - 0.12*(1.0 - smoothstep(0.0, 0.06, abs(dw_s.w))));',   // feathers: soft vanes, darker rachis
    '    if(dw_leg < 0.5 && uKind < 2.5){ float dw_ven = smoothstep(-0.45, -0.8, dwN.y)*dw_aaC;',     // ventral scutes: broad transverse plates
    '      float dw_b = fract(dw_u*uSkinF*0.7), dw_bh = smoothstep(0.0, 0.12, dw_b)*(0.55 + 0.45*dw_b);',
    '      dwH = mix(dwH, dw_bh, dw_ven); dw_tone = mix(dw_tone, 0.9 + 0.12*dw_bh, dw_ven); dw_crev = mix(dw_crev, 1.0 - smoothstep(0.0, 0.12, dw_b), dw_ven); }',
    '    diffuseColor.rgb *= mix(1.0, dw_tone, dwAA);',
    '    diffuseColor.rgb += smoothstep(0.7, 0.95, dwH)*0.025*dwAA*vec3(1.0, 0.95, 0.85);',     // worn, sun-bleached scale rims
    '    dwRo = mix(0.0, (dw_crev - 0.3)*0.35 - 0.05, dwAA) + (uKind > 2.5 && uKind < 3.5 ? -0.25 : 0.0); dwBk = uKind > 3.5 ? 0.5 : 1.0;',
    '  }',
    '} else if(dwM < 1.5){',                                                                   // keratin: dark root, pale worn tip, growth rings, fibre
    '  float dw_ring = sin(dwTip*48.0 + skinN(vObjP*uSkinF*0.9)*4.0)*0.5 + 0.5, dw_fib = skinN(vObjP*uSkinF*vec3(3.0, 0.4, 3.0));',
    '  diffuseColor.rgb *= mix(0.55, 1.2, smoothstep(0.0, 0.95, dwTip))*(0.94 + 0.06*dw_ring)*(0.94 + 0.1*dw_fib);',
    '  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*0.6, smoothstep(0.9, 1.0, dwTip)*0.5);',
    '  dwH = dw_ring*0.12 + dw_fib*0.5; dwRo = -0.2 + 0.15*(1.0 - dwTip); dwBk = 0.3;',
    '} else if(dwM < 2.5){',                                                                   // wet eye: sclera, streaked iris, pupil
    '  float dw_c = vEye.x, dw_ang = atan(vEye.z, vEye.y);',
    '  float dw_iris = smoothstep(0.74, 0.77, dw_c), dw_pupil = uSlit > 0.5 ? smoothstep(0.1, 0.06, abs(vEye.y))*smoothstep(0.8, 0.83, dw_c) : smoothstep(0.93, 0.945, dw_c);',
    '  vec3 dw_ic = diffuseColor.rgb*(0.65 + 0.7*skinN(vec3(dw_ang*5.0, dw_c*24.0, 1.0)))*(0.7 + 0.5*smoothstep(0.76, 0.95, dw_c));',
    '  vec3 dw_col = mix(diffuseColor.rgb*0.1 + vec3(0.012, 0.01, 0.008), dw_ic, dw_iris);',
    '  dw_col *= 1.0 - 0.6*(smoothstep(0.73, 0.76, dw_c) - smoothstep(0.77, 0.8, dw_c));',    // dark limbal ring
    '  diffuseColor.rgb = mix(dw_col, vec3(0.006), dw_pupil); dwRo = -1.0; dwBk = 0.0;',
    '} else if(dwM < 3.5){',                                                                   // membrane: branching veins
    '  float dw_v1 = 1.0 - smoothstep(0.0, 0.05, abs(skinN(vObjP*uSkinF*0.22) - 0.5)), dw_v2 = 1.0 - smoothstep(0.0, 0.035, abs(skinN(vObjP*uSkinF*0.55 + 3.1) - 0.5));',
    '  dwV = max(dw_v1, dw_v2*0.6)*(1.0 - smoothstep(0.15, 0.6, dwFw)); diffuseColor.rgb *= (1.0 - dwV*0.35)*0.85; dwH = 1.0 - dwV; dwRo = -0.12; dwBk = 0.4;',
    '} else {',                                                                                // armour plate: growth ridges, chips, scuffs
    '  float dw_n1 = skinN(dwQ*0.45), dw_chip = smoothstep(0.64, 0.69, skinN(dwQ*0.8 + 7.0))*dwAA, dw_ridge = abs(sin(dot(vObjP, vec3(0.0, 1.0, 0.6))*uSkinF*1.4 + dw_n1*3.0));',
    '  diffuseColor.rgb *= (0.86 + 0.2*dw_n1)*(1.0 - 0.12*dw_ridge*dwAA);',
    '  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*1.35 + vec3(0.03, 0.027, 0.022), dw_chip*0.7);',
    '  dwH = (1.0 - dw_chip)*0.7 + (1.0 - dw_ridge)*0.3; dwRo = dw_chip*0.25 - 0.14;',
    '}'
  ].join('\n');
  var CRE_LIGHT = [
    '#if NUM_DIR_LIGHTS > 0',
    '{ vec3 dw_dL = directionalLights[0].direction, dw_dC = directionalLights[0].color, dw_vd = normalize(vViewPosition); float dw_ndl = dot(normal, dw_dL);',
    '  float dw_wrap = max(0.0, (dw_ndl + 0.5)/1.5) - max(0.0, dw_ndl);',                   // light bleeding past the terminator (subsurface)
    '  reflectedLight.directDiffuse += diffuseColor.rgb*dw_dC*dw_wrap*uSSS;',
    '  if(dwM > 2.5 && dwM < 3.5) reflectedLight.directDiffuse += diffuseColor.rgb*dw_dC*max(0.0, -dw_ndl)*vec3(0.75, 0.5, 0.34)*(1.0 - dwV*0.7);',   // backlit membrane
    '  if(dwM > 1.5 && dwM < 2.5) reflectedLight.directSpecular += dw_dC*pow(max(dot(reflect(-dw_dL, normal), dw_vd), 0.0), 160.0)*2.5;',              // wet eye glint
    '  float dw_rim = pow(1.0 - clamp(dot(normal, dw_vd), 0.0, 1.0), 3.0);',
    '  reflectedLight.indirectDiffuse += diffuseColor.rgb*dw_rim*(dw_dC*0.16 + vec3(0.05))*uRim; }',
    '#endif'
  ].join('\n');
  /* give any ordinary MeshStandardMaterial the creature skin: o = { freq, bump, vary, veins (membranes), wet } */
  DW.skinPatch = function (m, o) {
    o = o || {}; var F = (o.freq || 9).toFixed(2), Bm = (o.bump == null ? 0.6 : o.bump).toFixed(2), Vy = (o.vary == null ? 0.28 : o.vary).toFixed(2), veins = !!o.veins;
    m.extensions = { derivatives: true };
    m.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSkP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkP = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSkP;\n' + SKIN_GLSL)
        .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 skQ = vSkP*' + F + '; float skAA = 1.0 - smoothstep(0.12, 0.42, length(fwidth(skQ)));' +
          (veins ? 'float skH = 1.0 - smoothstep(0.0, 0.08, abs(skinN(vSkP*2.2) - 0.5)) * 0.8 - smoothstep(0.0, 0.05, abs(skinN(vSkP*5.0+3.1) - 0.5)) * 0.4; diffuseColor.rgb *= mix(1.0, 0.55 + 0.45*skH, skAA);'
                 : 'float skH = skAA > 0.01 ? mix(0.5, skinH(skQ), skAA) : 0.5; diffuseColor.rgb *= 1.0 - ' + Vy + '*0.5 + ' + Vy + '*skinN(skQ*0.17) - (1.0-skH)*0.1*skAA;'))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (0.5 - skH)*0.3*skAA, 0.08, 1.0);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec3 skDx = dFdx(-vViewPosition), skDy = dFdy(-vViewPosition); float skHx = dFdx(skH), skHy = dFdy(skH); vec3 skA1 = cross(skDy, normal), skA2 = cross(normal, skDx); float skDet = dot(skDx, skA1); normal = normalize(abs(skDet)*normal - sign(skDet)*(skHx*skA1 + skHy*skA2)*' + Bm + '*skAA); }');
    };
    m.customProgramCacheKey = function () { return 'skin' + F + Bm + Vy + veins; };
    return m;
  };
  function patchShader(sh, uni, depth) {
    Object.keys(uni).forEach(function (k) { sh.uniforms[k] = uni[k]; });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + ANIM_GLSL + '\nvarying float vEm; varying vec3 vObjP;');
    if (depth) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 dwP = position; vec3 dwN = vec3(0.0,1.0,0.0); dwAnim(dwP, dwN); vec3 transformed = dwP;');
    else {
      var VAR = 'varying float vEm; varying vec3 vObjP; varying vec3 vObjN; varying float vMat; varying vec3 vEye; varying float vLeg;';
      sh.vertexShader = sh.vertexShader.replace('varying float vEm; varying vec3 vObjP;', VAR)
        .replace('#include <beginnormal_vertex>', 'vec3 dwP = position; vec3 objectNormal = vec3(normal); dwAnim(dwP, objectNormal);')
        .replace('#include <begin_vertex>', 'vec3 transformed = dwP; vEm = aP1.w; vObjP = position; vObjN = normal; vMat = aP2.w; vEye = aStump; vLeg = (aP1.x > 4.5 && aP1.x < 10.5) ? 1.0 : 0.0;' + (uni.uShell ? ' transformed += objectNormal*uShell*uFurLen*dwFurMask(position, aP1.x) + vec3(0.0, -0.55, -0.45)*uShell*uShell*uFurLen*0.8;' : ''));
      if (uni.uShell) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uShell, uFurLen, uLockY;\nfloat dwFurMask(vec3 p, float part){ float m = part > 4.5 && part < 10.5 ? 0.35 + 0.65*smoothstep(uLockY*0.15, uLockY*0.75, p.y) : part > 1.5 && part < 3.5 ? 0.35 : part > 3.5 && part < 4.5 ? 0.75 : 1.0; return m; }');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + VAR + ' varying float vFlash; uniform float uGlow, uSkinF, uBump, uKind, uSlit, uRim; uniform vec3 uSSS;' + (uni.uShell ? ' uniform float uShell, uFurD;' : '') + '\n' + SKIN_GLSL + '\n' + CRE_GLSL)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + CRE_FRAG + (uni.uShell ? '\n{ float fs = skinN(vObjP*uFurD)*0.75 + skinN(vObjP*uFurD*0.23 + 1.3)*0.25; if(fs < 0.3 + uShell*0.5 || dwM > 0.5 && dwM < 4.5) discard; diffuseColor.rgb *= 0.8 + 0.3*uShell; }' : ''))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + dwRo, 0.04, 1.0);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float hx = dFdx(dwH), hy = dFdy(dwH); vec3 dwR1 = cross(dpy, normal), dwR2 = cross(normal, dpx); float det = dot(dpx, dwR1); vec3 gr = sign(det)*(hx*dwR1 + hy*dwR2)*uBump*dwBk*dwAA; float dwG = length(gr); gr *= min(1.0, 0.45*abs(det)/max(dwG, 1e-12)); normal = normalize(abs(det)*normal - gr); }')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + CRE_LIGHT)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vEm * uGlow + vec3(1.0,0.85,0.7)*vFlash*0.6;');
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
      var geo = B.merge();
      var plan = sp.plan, kind = skinKind(sp);
      var legOff = plan === 'hexa' ? [0, PI, PI, 0, 0, PI] : [0, PI, PI, 0, PI, 0];
      var uni = {
        uTime: { value: 0 }, uSwing: { value: sp.swing != null ? sp.swing : plan === 'hexa' ? 0.45 : plan === 'biped' ? 0.6 : 0.5 }, uLift: { value: sp.lift != null ? sp.lift : 0.18 * (sp.leg || 1) },
        uBob: { value: sp.bob != null ? sp.bob : 0.05 * (sp.leg || 1) }, uTailAmp: { value: sp.tailAmp != null ? sp.tailAmp : 0.18 }, uTailLen: { value: plan === 'serpent' ? 1 : (sp.tail || 1) },
        uWaves: { value: plan === 'fish' ? 4 : 7 }, uWaveAmp: { value: plan === 'fish' ? (sp.len || 0.6) * 0.18 : (sp.girth || 0.5) * 1.2 }, uFlap: { value: sp.flap != null ? sp.flap : 0.75 },
        uLegAxis: { value: plan === 'hexa' ? 1 : 0 }, uNeckAmp: { value: sp.neckAmp != null ? sp.neckAmp : plan === 'hexa' ? 0.3 : 1 }, uIdle: { value: plan === 'insect' ? 0 : 0.05 },
        uNeckBase: { value: new V3().fromArray(B.neckBase) }, uJawHinge: { value: new V3().fromArray(B.jaw) }, uLegOff: { value: legOff }, uGlow: { value: sp.glowI || 2.4 }, uSkinF: { value: skinF(sp, kind) }, uBump: { value: sp.bump != null ? sp.bump : kind === 2 || kind === 3 ? 0.2 : kind === 1 ? 0.45 : kind === 4 ? 0.3 : 0.42 },
        uKind: { value: kind }, uSlit: { value: kind === 0 || sp.role === 'pack' && kind !== 1 ? 1 : 0 }, uRim: { value: kind === 1 ? 1.4 : kind === 4 ? 1.0 : 0.6 },
        uSSS: { value: kind === 1 || kind === 4 ? new V3(0.16, 0.11, 0.08) : kind === 2 ? new V3(0.1, 0.1, 0.07) : new V3(0.22, 0.11, 0.08) }
      };
      var r = cache[sp.id] = { geo: geo, cols: B.cols, uni: uni, height: B.height || 1, lockY: B.lockY || 0.5, neckBase: B.neckBase, serpentLen: B.serpentLen || 0, neckAmp: uni.uNeckAmp.value, wings: !!B.hasWings, verts: geo.attributes.position.count, kind: kind, softI: B.softI, shaggy: shaggy(sp, kind) && B.softI > 0 };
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
      var geo = new THREE.InstancedBufferGeometry();
      Object.keys(b.geo.attributes).forEach(function (k) { geo.setAttribute(k, b.geo.attributes[k]); }); if (b.geo.index) geo.setIndex(b.geo.index);
      var aA = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), aB = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
      aA.setUsage(THREE.DynamicDrawUsage); aB.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aA', aA); geo.setAttribute('aB', aB);
      geo.boundingSphere = new THREE.Sphere(new V3(), 1e5);
      var uni = b.uni;
      var mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: sp.rough != null ? sp.rough : [0.55, 0.86, 0.38, 0.32, 0.78, 0.72][b.kind], metalness: sp.metal || (b.kind === 3 ? 0.18 : 0.02), envMapIntensity: 0.6, side: sp.plan === 'insect' || sp.wings || sp.back === 'sail' || sp.plan === 'floater' ? THREE.DoubleSide : THREE.FrontSide, transparent: sp.plan === 'floater', opacity: sp.plan === 'floater' ? 0.82 : 1 });
      mat.onBeforeCompile = function (sh) { patchShader(sh, uni, false); }; mat.extensions = { derivatives: true };
      mat.userData.ckey = 'creature' + (mat.side === THREE.DoubleSide ? 'd' : '') + (mat.transparent ? 't' : '');
      DW.atmoPatch(mat);
      var mesh = new THREE.InstancedMesh(geo, mat, max);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // r128 sizes instanceColor from mesh.count on first setColorAt, so make it up front at full size
      var icol = new Float32Array(max * 3); icol.fill(1); mesh.instanceColor = new THREE.InstancedBufferAttribute(icol, 3); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false; mesh.count = 0;
      var big = (sp.size || 1) > 0.6 && sp.plan !== 'insect' && sp.plan !== 'fish';
      mesh.castShadow = big; mesh.receiveShadow = true;
      if (big) {
        var dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
        dm.onBeforeCompile = function (sh) { patchShader(sh, uni, true); };
        dm.customProgramCacheKey = function () { return 'creatureDepth'; };
        mesh.customDepthMaterial = dm;
      }
      scene.add(mesh);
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
        begin: function () { n = 0; nearD = 1e12; },
        /* a: { pos, yaw, pitch?, roll?, scale, phase, gait, look, jaw, flash, brk, turn, wing, tint? } */
        put: function (a) {
          if (n >= max) return;
          var fp = DW.shadowFocus; if (fp) { var ddx = a.pos.x - fp.x, ddz = a.pos.z - fp.z, dd = ddx * ddx + ddz * ddz; if (dd < nearD) nearD = dd; }
          E.set(a.pitch || 0, a.yaw, a.roll || 0); Q.setFromEuler(E); var s = a.scale; S.set(s, s, s); Pp.copy(a.pos); if (a.lift) Pp.y += a.lift;
          M.compose(Pp, Q, S); mesh.setMatrixAt(n, M);
          var i4 = n * 4; aA.array[i4] = a.phase; aA.array[i4 + 1] = a.gait; aA.array[i4 + 2] = a.look || 0; aA.array[i4 + 3] = a.jaw || 0;
          aB.array[i4] = a.flash || 0; aB.array[i4 + 1] = a.brk || 0; aB.array[i4 + 2] = a.turn || 0; aB.array[i4 + 3] = a.wing || 0;
          var tn = a.tint != null ? a.tint : 1, i3 = n * 3; icol[i3] = icol[i3 + 1] = icol[i3 + 2] = tn;
          if (fur && fur.on && fur.n < fur.max && Pp.distanceToSquared(camP) < fur.r2) {
            var fn = fur.n++, f4 = fn * 4; M.toArray(fur.IM.array, fn * 16);
            for (var q = 0; q < 4; q++) { fur.A.array[f4 + q] = aA.array[i4 + q]; fur.B.array[f4 + q] = aB.array[i4 + q]; }
            fur.IC.array[fn * 3] = fur.IC.array[fn * 3 + 1] = fur.IC.array[fn * 3 + 2] = tn;
          }
          n++;
        },
        end: function (t) {
          mesh.count = n; mesh.visible = n > 0; uni.uTime.value = t;
          // the sun's shadow box only covers ~75 m around the player: herds further out skip the shadow pass entirely
          if (big) { var sr = 85 + 12 * (sp.size || 1); mesh.castShadow = !DW.shadowFocus || nearD < sr * sr; }
          if (n) { mesh.instanceMatrix.needsUpdate = true; aA.needsUpdate = true; aB.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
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
