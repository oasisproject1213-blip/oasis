/* =====================================================================================
   FARPOINT · core: the system's data, noise, materials and the procedural model kit
   (lofted hulls, rounded modules, trusses, rocks) every other file builds from.
   Plain script, no modules. Load after os/kit/kit.js and os/kit/look.js.

   EXPAND
   - New planet:   FP.BODIES (+ a surface recipe in surface.js FP.SURF)
   - New station:  FP.BODIES with kind:'station' and a builder in space.js
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, FP = window.FP = {};
  var V3 = THREE.Vector3, PI = Math.PI;

  /* ---------------------------------------------------------------- the Auric system
     Units are metres. Space positions are relative to the star; the game keeps the camera at
     the origin (floating origin) so nothing jitters even 200 km out. */
  FP.STAR = { name: 'AURIC', radius: 5200, color: 0xfff0d8 };
  FP.BODIES = [
    { id: 'pyre', name: 'PYRE', kind: 'planet', type: 'lava', pos: [-26000, 1200, 30000], radius: 1400, land: true, need: { heat: 2 },
      blurb: 'A tidally-locked furnace hugging Auric. Obsidian plains split by rivers of molten rock.',
      c1: [0.10, 0.07, 0.06], c2: [0.32, 0.12, 0.06], c3: [1.6, 0.45, 0.08], atmo: [1.0, 0.45, 0.2], atmoK: 0.7, g: 11.0, site: [0.2, 0.55, 0.81] },
    { id: 'calder', name: 'CALDER', kind: 'planet', type: 'garden', pos: [52000, -1500, -38000], radius: 3000, land: true, need: {},
      blurb: 'Temperate, wet and green-gold. The first world settled past the Farpoint line.',
      c1: [0.06, 0.16, 0.28], c2: [0.20, 0.34, 0.14], c3: [0.62, 0.55, 0.36], atmo: [0.35, 0.62, 1.0], atmoK: 1.0, g: 9.0, site: [-0.35, 0.62, 0.7], clouds: 0.55 },
    { id: 'farpoint', name: 'FARPOINT STATION', kind: 'station', style: 'hub', orbit: 'calder', pos: [49000, 400, -33500], radius: 260, dock: true,
      blurb: 'The last full-service station before the dark. Refits, contracts, coffee.' },
    { id: 'scatter', name: 'THE SCATTER', kind: 'belt', pos: [86000, 2500, 6000], radius: 5200,
      blurb: 'A shattered moonlet. Iron-nickel ore for anyone with a mining beam and nerve.' },
    { id: 'tollgate', name: 'TOLLGATE DEPOT', kind: 'station', style: 'depot', pos: [83200, 3100, 3200], radius: 150, dock: true,
      blurb: 'A rock hollowed into a refinery. Buys ore, no questions.' },
    { id: 'vask', name: 'VASK', kind: 'planet', type: 'desert', pos: [104000, -2600, 52000], radius: 2200, land: true, need: {},
      blurb: 'Rust-red mesas and glass canyons under a thin dusty sky.',
      c1: [0.40, 0.17, 0.08], c2: [0.62, 0.33, 0.16], c3: [0.86, 0.66, 0.46], atmo: [1.0, 0.62, 0.42], atmoK: 0.55, g: 6.2, site: [0.5, 0.6, -0.62] },
    { id: 'maelis', name: 'MAELIS', kind: 'planet', type: 'giant', pos: [-150000, 6000, -120000], radius: 14000, land: false, rings: true,
      blurb: 'A ringed giant of amber and violet storms. Nothing lands on Maelis and comes back.',
      c1: [0.55, 0.40, 0.30], c2: [0.85, 0.66, 0.46], c3: [0.42, 0.30, 0.55], atmo: [1.0, 0.8, 0.6], atmoK: 0.8 },
    { id: 'ossyra', name: 'OSSYRA', kind: 'planet', type: 'ice', orbit: 'maelis', pos: [-118000, 9000, -98000], radius: 1800, land: true, need: { cold: 1, drive: 2 },
      blurb: 'An ice moon of Maelis. Blue glaciers, frozen geysers and a sky owned by the giant.',
      c1: [0.55, 0.66, 0.78], c2: [0.82, 0.90, 0.97], c3: [0.30, 0.50, 0.70], atmo: [0.6, 0.8, 1.0], atmoK: 0.6, g: 4.4, site: [0.4, 0.7, 0.6] },
    { id: 'lantern', name: 'THE LANTERN', kind: 'station', style: 'derelict', pos: [-136000, 1000, -152000], radius: 300, dock: true, need: { drive: 2 },
      blurb: 'A derelict ring of unknown make, drifting in Maelis\'s shadow. The signal comes from here.' }
  ];
  FP.byId = {}; FP.BODIES.forEach(function (b) { FP.byId[b.id] = b; b.p = new V3().fromArray(b.pos); });

  /* ---------------------------------------------------------------- noise (JS) */
  function h3(x, y, z) { var n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); }
  FP.h3 = h3;
  FP.noise3 = function (x, y, z) {
    var ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    function l(a, b, t) { return a + (b - a) * t; }
    return l(l(l(h3(ix, iy, iz), h3(ix + 1, iy, iz), fx), l(h3(ix, iy + 1, iz), h3(ix + 1, iy + 1, iz), fx), fy),
             l(l(h3(ix, iy, iz + 1), h3(ix + 1, iy, iz + 1), fx), l(h3(ix, iy + 1, iz + 1), h3(ix + 1, iy + 1, iz + 1), fx), fy), fz);
  };
  FP.fbm2 = function (x, z, oct) { var v = 0, a = 0.5, f = 1; for (var i = 0; i < (oct || 5); i++) { v += a * K.noise2(x * f + i * 17.3, z * f - i * 9.1); f *= 2.02; a *= 0.5; } return v; };
  FP.ridge2 = function (x, z, oct) { var v = 0, a = 0.5, f = 1, w = 1; for (var i = 0; i < (oct || 5); i++) { var n = 1 - Math.abs(K.noise2(x * f + i * 31.7, z * f + i * 5.3) * 2 - 1); n *= n * w; w = Math.min(1, n * 2); v += a * n; f *= 2.05; a *= 0.5; } return v; };

  /* ---------------------------------------------------------------- GLSL shared chunks */
  FP.GLSL_NOISE = [
    'float fpH(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }',
    'float fpN(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);',
    '  return mix(mix(mix(fpH(i), fpH(i+vec3(1.0,0.0,0.0)), f.x), mix(fpH(i+vec3(0.0,1.0,0.0)), fpH(i+vec3(1.0,1.0,0.0)), f.x), f.y),',
    '             mix(mix(fpH(i+vec3(0.0,0.0,1.0)), fpH(i+vec3(1.0,0.0,1.0)), f.x), mix(fpH(i+vec3(0.0,1.0,1.0)), fpH(i+vec3(1.0,1.0,1.0)), f.x), f.y), f.z); }',
    'float fpF(vec3 p){ float v = 0.0; float a = 0.5; for (int i = 0; i < 5; i++) { v += a*fpN(p); p = p*2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return v; }',
    'float fpF3(vec3 p){ float v = 0.0; float a = 0.5; for (int i = 0; i < 3; i++) { v += a*fpN(p); p = p*2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return v; }'
  ].join('\n');

  /* ---------------------------------------------------------------- materials
     hullMat: PBR plating. Per-vertex colour + glow (from K.merge), plus procedural panel seams,
     per-panel tint and roughness drawn in object space, so every hull reads as built, not modelled. */
  /* kit surface relief (os/kit/surface.js) on top of a material's own shader; no-op when the kit file is absent */
  FP.relief = function (m, kind, scale, o) { if (OASIS.Kit.Surface && OASIS.Kit._lastRenderer) OASIS.Kit.Surface.apply(m, Object.assign({ kind: kind, scale: scale || 0.3, normal: 0.9, far: 600 }, o || {})); return m; };
  FP.hullMat = function (o) {
    o = o || {};
    var m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough == null ? 0.42 : o.rough, metalness: o.metal == null ? 0.55 : o.metal, side: o.side || THREE.FrontSide, flatShading: !!o.flat });
    m.extensions = { derivatives: true };
    var P = (o.panel || 1.6).toFixed(3), glow = (o.glow == null ? 3.2 : o.glow).toFixed(2), seam = (o.seam == null ? 0.5 : o.seam).toFixed(2), grime = (o.grime || 0).toFixed(2);
    m.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float emissive; varying float vEm; varying vec3 vOP; varying vec3 vON;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEm = emissive; vOP = position; vON = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FP.GLSL_NOISE + '\nvarying float vEm; varying vec3 vOP; varying vec3 vON;')
        .replace('#include <color_fragment>', [
          '#include <color_fragment>',
          'vec3 an = abs(normalize(vON));',
          'vec2 pu = an.x > an.y && an.x > an.z ? vOP.zy : (an.y > an.z ? vOP.xz : vOP.xy);',
          'pu *= vec2(' + P + ', ' + P + ' * 0.55);',
          'vec2 cid = floor(pu); vec2 fu = fract(pu); vec2 fw = max(fwidth(pu), vec2(0.0001));',
          'vec2 sd = min(fu, 1.0 - fu) / fw; float seamL = clamp(min(sd.x, sd.y) - 0.5, 0.0, 1.0);',
          'float pt = fpH(vec3(cid, 7.0));',
          'float gr = fpF3(vOP * 2.1);',
          'diffuseColor.rgb *= (0.9 + 0.2 * pt) * mix(1.0 - ' + seam + ', 1.0, seamL) * (1.0 - ' + grime + ' * smoothstep(0.45, 0.75, gr));'
        ].join('\n'))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (0.75 + 0.5 * pt) + (1.0 - seamL) * 0.25 + ' + grime + ' * gr * 0.4, 0.04, 1.0);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vEm * ' + glow + ';');
    };
    return m;
  };
  /* solar array cells */
  FP.solarMat = function () {
    var t = K.canvasTex(256, 256, function (g, w, h) {
      g.fillStyle = '#0b1830'; g.fillRect(0, 0, w, h);
      for (var y = 0; y < 8; y++) for (var x = 0; x < 4; x++) {
        var gr = g.createLinearGradient(x * 64, y * 32, x * 64 + 64, y * 32 + 32); gr.addColorStop(0, '#16305c'); gr.addColorStop(1, '#0d1d3c');
        g.fillStyle = gr; g.fillRect(x * 64 + 2, y * 32 + 2, 60, 28);
        g.strokeStyle = 'rgba(120,160,220,.25)'; g.lineWidth = 1; for (var k = 1; k < 4; k++) { g.beginPath(); g.moveTo(x * 64 + k * 15 + 2, y * 32 + 2); g.lineTo(x * 64 + k * 15 + 2, y * 32 + 30); g.stroke(); }
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.22, metalness: 0.6, color: 0xffffff, side: THREE.DoubleSide });
  };
  FP.glassMat = function (tint) { return new THREE.MeshStandardMaterial({ color: tint || 0x0a1418, roughness: 0.04, metalness: 1.0, envMapIntensity: 2.2 }); };
  FP.glow = function (hex, k) { var c = new THREE.Color(hex).multiplyScalar(k || 3); return new THREE.MeshBasicMaterial({ color: c, toneMapped: false }); };

  /* ---------------------------------------------------------------- geometry kit */
  /* loft: superellipse cross-sections along +Z. secs: [{z, w, h, x?, y?, p?}] (half sizes; p 2 = ellipse, 4+ = boxy) */
  FP.loft = function (secs, radial, caps) {
    radial = radial || 24; var P = [], UV = [], I = [], cols = radial + 1;
    secs.forEach(function (s, si) {
      for (var j = 0; j <= radial; j++) {
        var a = j / radial * PI * 2, c = Math.cos(a), sn = Math.sin(a), e = 2 / (s.p || 2.4);
        P.push((s.x || 0) + s.w * Math.sign(c) * Math.pow(Math.abs(c), e), (s.y || 0) + s.h * Math.sign(sn) * Math.pow(Math.abs(sn), e), s.z);
        UV.push(j / radial, si / (secs.length - 1));
      }
    });
    for (var i = 0; i < secs.length - 1; i++) for (var j = 0; j < radial; j++) { var a = i * cols + j, b = a + cols; I.push(a, b, a + 1, b, b + 1, a + 1); }
    if (caps !== false) [0, secs.length - 1].forEach(function (si, k) {
      var s = secs[si], c = P.length / 3; P.push(s.x || 0, s.y || 0, s.z); UV.push(0.5, k);
      for (var j = 0; j < radial; j++) { var a = si * cols + j; if (k === 0) I.push(c, a + 1, a); else I.push(c, a, a + 1); }
    });
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.setIndex(I); g.computeVertexNormals(); return g;
  };
  /* lathe from [[r, y], ...] */
  FP.lathe = function (pts, seg, phi0, phiLen) { return new THREE.LatheGeometry(pts.map(function (p) { return new THREE.Vector2(Math.max(0.0001, p[0]), p[1]); }), seg || 32, phi0 || 0, phiLen || PI * 2); };
  /* rounded box */
  FP.rbox = function (w, h, d, r, seg) {
    seg = seg || 6; r = Math.min(r, w / 2, h / 2, d / 2);
    var g = new THREE.BoxGeometry(1, 1, 1, seg, seg, seg), p = g.attributes.position, n = g.attributes.normal, v = new V3(), inner = new V3(), sz = new V3(w, h, d);
    for (var i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      // bunch vertices toward the edges so the rounding gets most of them
      v.x = Math.sign(v.x) * Math.pow(Math.abs(v.x * 2), 0.5) / 2; v.y = Math.sign(v.y) * Math.pow(Math.abs(v.y * 2), 0.5) / 2; v.z = Math.sign(v.z) * Math.pow(Math.abs(v.z * 2), 0.5) / 2;
      v.multiply(sz);
      inner.set(K.clamp(v.x, -w / 2 + r, w / 2 - r), K.clamp(v.y, -h / 2 + r, h / 2 - r), K.clamp(v.z, -d / 2 + r, d / 2 - r));
      var dn = v.clone().sub(inner); if (dn.lengthSq() < 1e-10) dn.fromBufferAttribute(n, i); dn.normalize();
      v.copy(inner).addScaledVector(dn, r); p.setXYZ(i, v.x, v.y, v.z); n.setXYZ(i, dn.x, dn.y, dn.z);
    }
    return g;
  };
  /* cylinder between two points */
  FP.strut = function (a, b, r, seg) {
    var d = new V3().subVectors(b, a), L = d.length(), g = new THREE.CylinderGeometry(r, r, L, seg || 6, 1, false);
    g.translate(0, L / 2, 0); var q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize());
    g.applyMatrix4(new THREE.Matrix4().compose(a, q, new V3(1, 1, 1))); return g;
  };
  /* lattice truss along Y: 3 rails + zigzag braces */
  FP.truss = function (h, r, rail, steps) {
    var out = [], pts = [0, 1, 2].map(function (i) { var a = i / 3 * PI * 2; return [Math.cos(a) * r, Math.sin(a) * r]; });
    steps = steps || Math.max(2, Math.round(h / (r * 1.6)));
    pts.forEach(function (p) { out.push(FP.strut(new V3(p[0], 0, p[1]), new V3(p[0], h, p[1]), rail)); });
    for (var s = 0; s < steps; s++) for (var i = 0; i < 3; i++) {
      var p0 = pts[i], p1 = pts[(i + 1) % 3], y0 = s / steps * h, y1 = (s + 1) / steps * h;
      out.push(FP.strut(new V3(p0[0], y0, p0[1]), new V3(p1[0], y1, p1[1]), rail * 0.55, 4));
      out.push(FP.strut(new V3(p0[0], y1, p0[1]), new V3(p1[0], y1, p1[1]), rail * 0.55, 4));
    }
    return out;
  };
  /* smooth normals on a non-indexed geometry (welds by position) */
  FP.smoothNormals = function (g) {
    var p = g.attributes.position, map = {}, acc = [], key = function (i) { return Math.round(p.getX(i) * 1e3) + ',' + Math.round(p.getY(i) * 1e3) + ',' + Math.round(p.getZ(i) * 1e3); };
    g.computeVertexNormals(); var n = g.attributes.normal;
    for (var i = 0; i < p.count; i++) { var k = key(i); if (!map[k]) map[k] = new V3(); map[k].x += n.getX(i); map[k].y += n.getY(i); map[k].z += n.getZ(i); acc[i] = k; }
    for (var j = 0; j < p.count; j++) { var v = map[acc[j]].clone().normalize(); n.setXYZ(j, v.x, v.y, v.z); }
    return g;
  };
  /* a craggy rock: displaced icosphere with strata */
  FP.rock = function (seed, o) {
    o = o || {}; var g = new THREE.IcosahedronGeometry(1, o.detail == null ? 3 : o.detail), p = g.attributes.position, v = new V3();
    var sx = o.sx || 1, sy = o.sy || 0.7, sz = o.sz || 1, s = seed * 13.7;
    for (var i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      var n = FP.noise3(v.x * 1.6 + s, v.y * 1.6, v.z * 1.6 - s) * 0.55 + FP.noise3(v.x * 4 + s, v.y * 4, v.z * 4) * 0.2 + FP.noise3(v.x * 9, v.y * 9 + s, v.z * 9) * 0.06;
      var strata = o.strata ? Math.sin(v.y * 9 + n * 4) * 0.03 : 0;
      v.multiplyScalar(0.62 + n + strata); v.x *= sx; v.y *= sy; v.z *= sz;
      if (o.flatBase && v.y < -0.15 * sy) v.y = -0.15 * sy + (v.y + 0.15 * sy) * 0.2;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    return FP.smoothNormals(g);
  };
  /* tapered capsule along -Y from 0 to -len (limbs) */
  FP.limb = function (r0, r1, len, seg) {
    var pts = [], n = 8;
    for (var i = 0; i <= n; i++) { var a = i / n * PI / 2; pts.push([Math.sin(a) * r0, Math.cos(a) * r0]); }
    for (var j = 0; j <= n; j++) { var b = PI / 2 + j / n * PI / 2; pts.push([Math.sin(b) * r1, -len + Math.cos(b) * r1]); }
    pts.reverse(); return FP.lathe(pts, seg || 14);
  };
  FP.merge = function (items) { return K.merge(items); };
  FP.mesh = function (items, mat) { var m = new THREE.Mesh(K.merge(items), mat); m.castShadow = true; m.receiveShadow = true; return m; };

  /* ---------------------------------------------------------------- the LARKSPUR (player ship, ~16 m) */
  FP.buildShip = function () {
    var g = new THREE.Group(), it = [], X = K.xf;
    var white = 0xd9dde2, grey = 0x5a6068, dark = 0x22262b, accent = 0xd8662a, stripe = 0x2b6f8a;
    // fuselage: long lifting body, sharp nose, broad shoulders where the wings blend in
    var fus = FP.loft([
      { z: 8.2, w: 0.05, h: 0.05, y: -0.1, p: 2 }, { z: 7.4, w: 0.45, h: 0.32, y: -0.08, p: 2.2 }, { z: 6.0, w: 0.95, h: 0.62, y: 0, p: 2.4 },
      { z: 4.0, w: 1.35, h: 0.86, y: 0.08, p: 2.6 }, { z: 1.5, w: 1.75, h: 0.98, y: 0.12, p: 3 }, { z: -1.5, w: 1.9, h: 0.95, y: 0.1, p: 3.4 },
      { z: -4.4, w: 1.7, h: 0.82, y: 0.06, p: 3.6 }, { z: -6.4, w: 1.35, h: 0.66, y: 0.02, p: 3.4 }, { z: -6.9, w: 1.05, h: 0.5, y: 0.02, p: 3 }
    ], 32);
    it.push({ geo: fus, color: white });
    // dorsal spine + cockpit fairing
    it.push({ geo: FP.loft([{ z: 4.4, w: 0.05, h: 0.05, y: 0.8 }, { z: 3.2, w: 0.55, h: 0.35, y: 0.95, p: 2.4 }, { z: 0.2, w: 0.62, h: 0.42, y: 1.02, p: 3 }, { z: -4.8, w: 0.4, h: 0.3, y: 0.92, p: 3 }, { z: -6.3, w: 0.2, h: 0.15, y: 0.75, p: 3 }], 20), color: grey });
    // belly keel
    it.push({ geo: FP.loft([{ z: 5.2, w: 0.1, h: 0.05, y: -0.7 }, { z: 3, w: 0.9, h: 0.25, y: -0.88, p: 3 }, { z: -4.5, w: 1.1, h: 0.25, y: -0.85, p: 4 }, { z: -6.2, w: 0.7, h: 0.15, y: -0.7, p: 4 }], 20), color: dark });
    // wings: swept, tapered, with a kinked tip that rises
    function wing(side) {
      var w = FP.loft([
        { z: 0, w: 2.6, h: 0.2, x: side * 0.8, p: 1.7 }, { z: 2.2, w: 2.2, h: 0.17, x: side * 1.6, p: 1.7 }, { z: 4.4, w: 1.5, h: 0.12, x: side * 2.5, p: 1.7 },
        { z: 5.6, w: 1.0, h: 0.09, x: side * 3.0, y: 0.25, p: 1.7 }, { z: 6.1, w: 0.7, h: 0.07, x: side * 3.3, y: 0.85, p: 1.7 }
      ], 18);
      // loft is along +Z; turn span to ±X, chord to Z
      w.applyMatrix4(new THREE.Matrix4().makeRotationY(side * PI / 2));
      w.translate(side * 1.3, -0.1, 0.6);
      return w;
    }
    it.push({ geo: wing(1), color: white }); it.push({ geo: wing(-1), color: white });
    // wing stripes (thin overlay lofts)
    [1, -1].forEach(function (s) {
      var st = FP.loft([{ z: 0.6, w: 0.25, h: 0.215, x: s * 1.0, p: 1.7 }, { z: 4.6, w: 0.22, h: 0.13, x: s * 2.6, p: 1.7 }], 12);
      st.applyMatrix4(new THREE.Matrix4().makeRotationY(s * PI / 2)); st.translate(s * 1.3, -0.1, 0.6); it.push({ geo: st, color: accent });
    });
    // engine nacelles with intakes and nozzles
    [1, -1].forEach(function (s) {
      var nac = FP.lathe([[0.01, 3.2], [0.5, 3.0], [0.72, 2.4], [0.78, 0], [0.74, -2.2], [0.62, -2.9], [0.66, -3.2], [0.5, -3.25]], 28);
      nac.rotateX(-PI / 2); nac.translate(s * 2.45, 0.05, -3.4); it.push({ geo: nac, color: grey });
      var ring = new THREE.TorusGeometry(0.7, 0.07, 8, 28); ring.translate(s * 2.45, 0.05, -1.6); it.push({ geo: ring, color: accent });
      var noz = FP.lathe([[0.5, 0], [0.56, -0.25], [0.6, -0.7], [0.52, -0.72], [0.44, -0.2], [0.3, -0.1]], 28);
      noz.rotateX(-PI / 2); noz.translate(s * 2.45, 0.05, -6.6); it.push({ geo: noz, color: dark });
      var pylon = FP.rbox(0.25, 0.5, 3.4, 0.1); pylon.translate(s * 1.75, 0.05, -3.4); it.push({ geo: pylon, color: grey });
      var core = new THREE.CircleGeometry(0.42, 24); core.rotateY(PI); core.translate(s * 2.45, 0.05, -6.82); it.push({ geo: core, color: 0x66d9ff, emissive: 1.4 });
    });
    // tail fins
    [1, -1].forEach(function (s) {
      var fin = FP.loft([{ z: 0, w: 1.5, h: 0.09, p: 1.7 }, { z: 1.6, w: 0.9, h: 0.06, x: 0.9, p: 1.7 }, { z: 2.0, w: 0.55, h: 0.04, x: 1.25, p: 1.7 }], 14);
      fin.applyMatrix4(new THREE.Matrix4().makeRotationX(-PI / 2)); fin.applyMatrix4(new THREE.Matrix4().makeRotationY(PI / 2)); fin.applyMatrix4(new THREE.Matrix4().makeRotationZ(s * 0.42)); fin.translate(s * 0.55, 1.0, -5.2);
      it.push({ geo: fin, color: white });
    });
    // greebles: vents, hatches, sensor dome, RCS quads
    for (var i = 0; i < 6; i++) { var v = FP.rbox(0.5, 0.08, 0.3, 0.03); v.translate((i % 2 ? 1 : -1) * 0.9, 0.95, -1.2 - Math.floor(i / 2) * 0.55); it.push({ geo: v, color: dark }); }
    [[1.2, 0.5, 3.2], [-1.2, 0.5, 3.2], [1.5, 0.45, -5.6], [-1.5, 0.45, -5.6]].forEach(function (q) { var r = FP.rbox(0.28, 0.28, 0.28, 0.06); r.translate(q[0], q[1], q[2]); it.push({ geo: r, color: grey }); });
    var dome = new THREE.SphereGeometry(0.22, 16, 10, 0, PI * 2, 0, PI / 2); dome.translate(0, -0.95, 2.2); it.push({ geo: dome, color: dark });
    var hatch = FP.rbox(0.9, 0.06, 1.2, 0.05); hatch.translate(0, 1.32, -2.4); it.push({ geo: hatch, color: stripe });
    var hull = FP.mesh(it, FP.hullMat({ panel: 1.25, rough: 0.38, metal: 0.45, grime: 0.35 }));
    g.add(hull);
    // canopy
    var can = FP.loft([{ z: 4.9, w: 0.06, h: 0.05, y: 0.55 }, { z: 4.1, w: 0.55, h: 0.36, y: 0.72, p: 2 }, { z: 2.6, w: 0.68, h: 0.5, y: 0.86, p: 2.2 }, { z: 1.2, w: 0.58, h: 0.42, y: 0.9, p: 2.2 }, { z: 0.6, w: 0.08, h: 0.06, y: 0.95 }], 24);
    var cm = new THREE.Mesh(can, FP.glassMat(0x0b1a22)); g.add(cm);
    // engine glow + exhaust plumes (scaled by throttle)
    var plumeMat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uP: { value: 0.3 }, uC: { value: new THREE.Color(0.45, 0.85, 1.6) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uT, uP; uniform vec3 uC; varying vec2 vUv; varying vec3 vP; void main(){ float l = vUv.y; float core = pow(1.0 - abs(vUv.x - 0.5) * 2.0, 2.0); float fl = 0.75 + 0.25 * sin(l * 30.0 - uT * 40.0); float a = core * pow(l, 1.6) * fl * uP; gl_FragColor = vec4(mix(uC, vec3(1.8, 1.9, 2.0), pow(l, 6.0)) * a, 1.0); }'
    });
    g.userData.plumes = [];
    [1, -1].forEach(function (s) {
      var pg = new THREE.CylinderGeometry(0.42, 0.05, 5, 16, 1, true); pg.rotateX(PI / 2); pg.translate(0, 0, -2.5);
      var pl = new THREE.Mesh(pg, plumeMat); pl.position.set(s * 2.45, 0.05, -6.85); g.add(pl); g.userData.plumes.push(pl);
    });
    g.userData.plumeMat = plumeMat;
    // navigation lights
    g.userData.nav = [];
    [[3.35 + 0.95, 0.85, -3.4 + 0.5, 0xff2a2a], [-4.3, 0.85, -2.9, 0x2aff6a], [0, 1.25, -6.1, 0xffffff]].forEach(function (n, i) {
      var l = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), FP.glow(n[3], 5)); l.position.set(i === 0 ? 4.3 : n[0], n[1], n[2]); g.add(l); g.userData.nav.push(l);
    });
    // landing gear (hidden in flight)
    var gear = new THREE.Group(), gi = [];
    [[0, 4.0], [1.5, -3.2], [-1.5, -3.2]].forEach(function (q) {
      gi.push({ geo: FP.strut(new V3(q[0], -0.8, q[1]), new V3(q[0] * 1.1, -2.05, q[1]), 0.09, 8), color: grey });
      var foot = FP.rbox(0.55, 0.12, 0.7, 0.05); foot.translate(q[0] * 1.1, -2.1, q[1]); gi.push({ geo: foot, color: dark });
    });
    gear.add(FP.mesh(gi, FP.hullMat({ panel: 3, rough: 0.5, metal: 0.7 }))); gear.visible = false; g.add(gear); g.userData.gear = gear;
    // floodlights for planet nights
    var spot = new THREE.SpotLight(0xdff3ff, 0, 90, 0.5, 0.6, 1.5); spot.position.set(0, -0.6, 6); spot.target.position.set(0, -6, 26); g.add(spot); g.add(spot.target); g.userData.spot = spot;
    return g;
  };

  /* ---------------------------------------------------------------- surveyor (EVA suit, ~1.85 m). Shared by the player and settlers */
  FP.buildSurveyor = function (o) {
    o = o || {}; var suit = o.suit || 0xe9e4da, trim = o.trim || 0xd8662a, dark = 0x2a2e33;
    var mat = FP.hullMat({ panel: 9, rough: 0.7, metal: 0.05, seam: 0.25, glow: 4 }), root = new THREE.Group(), J = {};
    function part(items, parent, x, y, z) { var m = FP.mesh(items, mat), gp = new THREE.Group(); gp.position.set(x || 0, y || 0, z || 0); gp.add(m); (parent || root).add(gp); return gp; }
    var hips = J.hips = part([{ geo: FP.lathe([[0.01, -0.08], [0.17, -0.06], [0.19, 0.04], [0.16, 0.1], [0.01, 0.11]], 16).scale(1, 1, 0.72), color: dark }], root, 0, 0.98, 0);
    var torso = FP.lathe([[0.01, 0], [0.17, 0.02], [0.2, 0.18], [0.24, 0.36], [0.23, 0.46], [0.15, 0.53], [0.08, 0.56], [0.01, 0.56]], 20); torso.scale(1, 1, 0.68);
    var chestPlate = FP.rbox(0.3, 0.18, 0.06, 0.03); chestPlate.translate(0, 0.33, 0.15);
    var light = new THREE.CircleGeometry(0.035, 12); light.translate(0.08, 0.36, 0.185);
    var pack = FP.rbox(0.36, 0.48, 0.2, 0.06); pack.translate(0, 0.32, -0.22);
    var tank = new THREE.CylinderGeometry(0.06, 0.06, 0.42, 12); tank.translate(0.13, 0.3, -0.34); var tank2 = tank.clone(); tank2.translate(-0.26, 0, 0);
    var noz = FP.lathe([[0.03, 0], [0.05, -0.05], [0.055, -0.1], [0.04, -0.1]], 12); var nz1 = noz.clone(); nz1.translate(0.11, 0.06, -0.3); var nz2 = noz.clone(); nz2.translate(-0.11, 0.06, -0.3);
    var collar = new THREE.TorusGeometry(0.13, 0.035, 8, 20); collar.rotateX(PI / 2); collar.translate(0, 0.56, 0);
    J.torso = part([{ geo: torso, color: suit }, { geo: chestPlate, color: trim }, { geo: light, color: 0x7fe0ff, emissive: 1 }, { geo: pack, color: suit }, { geo: tank, color: 0x8a9096 }, { geo: tank2, color: 0x8a9096 }, { geo: nz1, color: dark }, { geo: nz2, color: dark }, { geo: collar, color: 0x9aa0a6 }], hips, 0, 0.08, 0);
    var helm = new THREE.SphereGeometry(0.16, 24, 18); helm.scale(1, 1.08, 1.04);
    var ear = new THREE.CylinderGeometry(0.04, 0.04, 0.34, 12); ear.rotateZ(PI / 2);
    var lamp = FP.rbox(0.06, 0.04, 0.05, 0.015); lamp.translate(0.13, 0.11, 0.06);
    J.head = part([{ geo: helm, color: suit }, { geo: ear, color: trim }, { geo: lamp, color: 0xffffff, emissive: 0.6 }], J.torso, 0, 0.7, 0.01);
    var visor = new THREE.SphereGeometry(0.15, 24, 14, -PI * 0.38, PI * 0.76, PI * 0.28, PI * 0.42); visor.scale(1.04, 1.1, 1.08);
    var vm = new THREE.Mesh(visor, new THREE.MeshStandardMaterial({ color: 0xb8863a, metalness: 1, roughness: 0.08, envMapIntensity: 2 })); vm.position.z = 0.012; J.head.add(vm);
    [1, -1].forEach(function (s) {
      var k = s > 0 ? 'R' : 'L';
      var pad = new THREE.SphereGeometry(0.095, 14, 10); pad.scale(1, 0.85, 1);
      J['sh' + k] = part([{ geo: pad, color: suit }, { geo: FP.limb(0.075, 0.062, 0.28), color: suit }], J.torso, s * 0.27, 0.47, 0);
      var glove = FP.rbox(0.075, 0.11, 0.06, 0.025); glove.translate(0, -0.33, 0);
      var cuff = new THREE.TorusGeometry(0.058, 0.018, 6, 14); cuff.rotateX(PI / 2); cuff.translate(0, -0.25, 0);
      J['el' + k] = part([{ geo: FP.limb(0.06, 0.052, 0.26), color: suit }, { geo: cuff, color: trim }, { geo: glove, color: dark }], J['sh' + k], 0, -0.3, 0);
      J['hip' + k] = part([{ geo: FP.limb(0.095, 0.075, 0.4), color: suit }], hips, s * 0.1, -0.02, 0);
      var knee = new THREE.SphereGeometry(0.07, 12, 8); knee.translate(0, 0, 0.02);
      var boot = FP.rbox(0.12, 0.12, 0.26, 0.04); boot.translate(0, -0.42, 0.05);
      J['kn' + k] = part([{ geo: knee, color: trim }, { geo: FP.limb(0.072, 0.065, 0.36), color: suit }, { geo: boot, color: dark }], J['hip' + k], 0, -0.44, 0);
    });
    root.userData.J = J; root.userData.phase = 0;
    return root;
  };
  /* animate a surveyor: speed m/s, air (bool), dt */
  FP.poseSurveyor = function (s, speed, air, dt, extra) {
    var J = s.userData.J, ph = s.userData.phase += dt * (1.5 + speed * 1.25), sw = Math.min(1, speed / 3) * 0.75, t = performance.now() / 1000;
    if (air) { sw = 0.15; }
    var a = Math.sin(ph), b = Math.cos(ph);
    J.hipR.rotation.x = air ? -0.4 : a * sw; J.hipL.rotation.x = air ? -0.1 : -a * sw;
    J.knR.rotation.x = air ? 0.7 : Math.max(0, -b) * sw * 1.3 + 0.05; J.knL.rotation.x = air ? 0.3 : Math.max(0, b) * sw * 1.3 + 0.05;
    J.shR.rotation.x = air ? -0.5 : -a * sw * 0.8; J.shL.rotation.x = air ? -0.5 : a * sw * 0.8;
    J.shR.rotation.z = -0.12; J.shL.rotation.z = 0.12;
    J.elR.rotation.x = -0.25 - Math.max(0, a) * sw * 0.5; J.elL.rotation.x = -0.25 - Math.max(0, -a) * sw * 0.5;
    J.hips.position.y = 0.98 + (air ? 0 : Math.abs(b) * sw * 0.05) + Math.sin(t * 1.6) * 0.004;
    J.torso.rotation.x = Math.min(0.25, speed * 0.03); J.torso.rotation.y = a * sw * 0.12;
    if (extra === 'scan') { J.shR.rotation.x = -1.35; J.elR.rotation.x = -0.15; }
    if (extra === 'wave') { J.shR.rotation.z = -2.6 + Math.sin(t * 7) * 0.3; J.shR.rotation.x = 0; }
  };
})();
