/* =====================================================================================
   DIGITAL WILDS · forage: gathering nodes, field food and the forage pouch.

   Every land carries its own seeded, persistent gather points, drawn as small instanced models
   (one draw call per node type, only the nodes near the player are filled in, nothing far away):
     Sunberry bushes, Bitterleaf / Frostmint herbs, Glasscap + Mirelamp mushrooms, wild hives,
     Rustcopper / Cinderite / Rimequartz outcrops, Glare Salt crusts, bone heaps, shore shells.
   Carving any carcass also yields Raw Meat (fish give Fish Fillets).

   Yields go into the hunter's existing material store (save.mats, persisted by main.js under the
   'dw' save) and are labelled through DW.MATS, so the camp forge lists them too. Node respawn
   times are wall-clock and kept in save.forage.t, so a picked bush stays picked across reloads.

   E key: main.js shows one interaction prompt per frame (carve > tracks > Glowmoss > camp).
   We wrap hud.prompt: only when main.js has nothing to offer (it passes null) and a node is in
   reach do we show our own prompt and take the E press. Carving and tracks always win.

   FOOD API (taming etc.):  DW.forage.has(kind) / count(kind) / take(kind[, n]) -> item id or null
     kinds: plant, berry, meat, honey, fish, mineral (an item id such as 'sunberry' also works)
   Debug: DWDBG.forage (stats, goto(type), near(r), respawnAll, gather)
   ===================================================================================== */
(function () {
  'use strict';
  var DW = window.DW = window.DW || {};
  var KINDS = ['plant', 'berry', 'meat', 'honey', 'fish', 'mineral'];
  var ITEMS = {
    sunberry: { name: 'Sunberry', kind: 'berry', col: 0xe0702c },
    bitterleaf: { name: 'Bitterleaf', kind: 'plant', col: 0xb8c070 },
    frostmint: { name: 'Frostmint', kind: 'plant', col: 0xbfe8f0 },
    glasscap: { name: 'Glasscap', kind: 'plant', col: 0x8ff0e0 },
    mirelamp: { name: 'Mirelamp', kind: 'plant', col: 0xffc860 },
    honeycomb: { name: 'Wild Honeycomb', kind: 'honey', col: 0xffb030 },
    rustcopper: { name: 'Rustcopper Ore', kind: 'mineral', col: 0xe08a50 },
    cinderite: { name: 'Cinderite', kind: 'mineral', col: 0xff7a30 },
    rimequartz: { name: 'Rimequartz', kind: 'mineral', col: 0xbfe6ff },
    glaresalt: { name: 'Glare Salt', kind: 'mineral', col: 0xfff6e8 },
    marrow: { name: 'Bone Marrow', kind: 'meat', col: 0xe8c0a0 },
    clam: { name: 'River Clam', kind: 'fish', col: 0xe8dcc8 },
    meat: { name: 'Raw Meat', kind: 'meat', col: 0xd05040 },
    fillet: { name: 'Fish Fillet', kind: 'fish', col: 0xf0a090 }
  };
  var api = DW.forage = {
    kinds: KINDS.slice(), items: ITEMS, ready: false,
    count: function (kind) { var m = mats(); if (!m) return 0; if (ITEMS[kind]) return m[kind] || 0; var n = 0; for (var id in ITEMS) if (ITEMS[id].kind === kind) n += m[id] || 0; return n; },
    has: function (kind) { return api.count(kind) > 0; },
    /* consume n of a kind (largest stack first); returns the item id used, or null if there is not enough */
    take: function (kind, n) {
      n = n == null ? 1 : Math.max(1, n | 0); var m = mats(); if (!m || api.count(kind) < n) return null;
      var first = null;
      for (var q = 0; q < n; q++) {
        var best = null;
        if (ITEMS[kind]) best = kind;
        else for (var id in ITEMS) if (ITEMS[id].kind === kind && (m[id] || 0) > 0 && (!best || m[id] > m[best])) best = id;
        if (!best || !(m[best] > 0)) break;
        m[best]--; if (!first) first = best;
      }
      persist(); return first;
    },
    add: function (id, n) { var m = mats(); if (!m || !ITEMS[id] && !(DW.MATS && DW.MATS[id])) return 0; m[id] = (m[id] || 0) + (n == null ? 1 : n); persist(); return m[id]; },
    /* item ids of one kind, e.g. kindItems('berry') -> ['sunberry'] */
    kindItems: function (kind) { return Object.keys(ITEMS).filter(function (id) { return ITEMS[id].kind === kind; }); }
  };

  var D = null, save = null, K = null, hud = null, nodes = [], grid = {}, CELL = 64, dirty = true, refT = 0, sparkT = 0, timerT = 0, lastT = 0;
  var claim = null, claimT = 0, watch = null, lastMC = -1, errOnce = false, lastE = '';
  function mats() { return save && save.mats; }
  function persist() {
    if (!save || !K) return; var h = D && D.hunter;
    if (h) { save.potions = h.potions; save.weaponLv = h.weaponLv; save.armorLv = h.armorLv; save.casterLv = h.casterLv; }
    try { K.save.set('dw', save); } catch (e) { }
  }

  /* ---------------------------------------------------------------- seeded helpers */
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function hash01(s) { return hashStr(s + '#') / 4294967296; }

  /* ---------------------------------------------------------------- models (K.merge: per-vertex colour + glow) */
  var X, MG, Cy, Co, Sp, Ic, Oc, Bx, To, Do, TAU = Math.PI * 2;
  function geoInit() {
    X = OASIS.Kit.xf; MG = OASIS.Kit.merge;
    Cy = THREE.CylinderGeometry; Co = THREE.ConeGeometry; Sp = THREE.SphereGeometry; Ic = THREE.IcosahedronGeometry; Oc = THREE.OctahedronGeometry; Bx = THREE.BoxGeometry; To = THREE.TorusGeometry; Do = THREE.DodecahedronGeometry;
  }
  function bushGeo(spent) {   // Sunberry: a low, dusty olive shrub with amber-red berry clusters
    var it = [], r = rng(7);
    // woody stems fanning out of the ground, a few dead twigs poking through the leaf mass
    for (var s = 0; s < 6; s++) { var sa = s * 1.05 + r() * 0.4; it.push({ geo: X(new Cy(0.018, 0.04, 0.7, 4), Math.cos(sa) * 0.1, 0.3, Math.sin(sa) * 0.1, Math.sin(sa) * 0.5, 0, -Math.cos(sa) * 0.5), color: 0x4a3626 }); }
    for (var t = 0; t < 7; t++) { var ta = r() * TAU, tr = 0.35 + r() * 0.2; it.push({ geo: X(new Co(0.012, 0.45, 3), Math.cos(ta) * tr, 0.55 + r() * 0.25, Math.sin(ta) * tr, Math.sin(ta) * 0.9, 0, -Math.cos(ta) * 0.9), color: 0x6e5a40 }); }
    // many small faceted leaf clumps (not a few smooth balls): dusty olive, sun-bleached on top
    for (var i = 0; i < 16; i++) {
      var a = i / 16 * TAU * 2 + r() * 0.6, d = 0.1 + r() * 0.3, y = 0.22 + r() * 0.5, k = 0.13 + r() * 0.1;
      it.push({ geo: X(new Ic(1, 0), Math.cos(a) * d, y, Math.sin(a) * d, r() * 3, r() * 3, r() * 3, k * 1.3, k * 0.8, k * 1.15), color: y > 0.5 ? [0x56582a, 0x625c2e][i % 2] : [0x37401a, 0x424820, 0x30381a][i % 3] });
    }
    // berries hang in tight clusters on the outside of the bush, so they read from a distance
    for (var c = 0; c < 7; c++) {
      var ca = c / 7 * TAU + r() * 0.5, cd = 0.52 + r() * 0.1, cy = 0.32 + r() * 0.4;
      for (var b = 0; b < 4; b++) it.push({ geo: X(new Sp(0.07 + r() * 0.025, 6, 4), Math.cos(ca) * cd + (r() - 0.5) * 0.09, cy - b * 0.045 + (r() - 0.5) * 0.05, Math.sin(ca) * cd + (r() - 0.5) * 0.09), color: b % 3 ? 0xa82a14 : 0xd06a1c, emissive: 0.3, y: 1 });
    }
    return MG(spent ? it.filter(function (e) { return !e.y; }) : it);
  }
  function herbGeo(blade, blade2, flower, spent) {   // Bitterleaf / Frostmint: a fan of long blades with pale seed heads
    var it = [], r = rng(11);
    for (var i = 0; i < 9; i++) {
      var a = i / 9 * TAU + r() * 0.4, t = 0.35 + r() * 0.35, h = 0.55 + r() * 0.35;
      it.push({ geo: X(new Co(0.05, h, 3), Math.cos(a) * 0.1, h * 0.45, Math.sin(a) * 0.1, Math.sin(a) * t, r(), -Math.cos(a) * t, 1, 1, 0.35), color: i % 2 ? blade : blade2 });
    }
    for (var f = 0; f < 3; f++) {
      var fa = f * 2.1 + 0.4, fx = Math.cos(fa) * 0.06, fz = Math.sin(fa) * 0.06, fh = 0.75 + f * 0.12;
      it.push({ geo: X(new Cy(0.008, 0.012, fh, 3), fx, fh / 2, fz), color: blade2, y: 1 });
      for (var q = 0; q < 4; q++) it.push({ geo: X(new Ic(0.045, 0), fx + (r() - 0.5) * 0.08, fh + (r() - 0.3) * 0.08, fz + (r() - 0.5) * 0.08), color: flower, emissive: 0.1, y: 1 });
    }
    return MG(spent ? it.filter(function (e) { return !e.y; }) : it);
  }
  function shroomGeo(stem, cap, cap2, glow, pad, spent) {   // Glasscap / Mirelamp: a clump of domed caps on a mossy pad
    var it = [], r = rng(23);
    it.push({ geo: X(new Cy(0.42, 0.5, 0.08, 9), 0, 0.02, 0, 0, 0, 0, 1, 1, 0.8), color: pad });
    for (var i = 0; i < 6; i++) {
      var a = r() * TAU, d = i ? 0.1 + r() * 0.28 : 0, k = i ? 0.5 + r() * 0.5 : 1.15, h = (0.22 + r() * 0.2) * k, x = Math.cos(a) * d, z = Math.sin(a) * d, lean = (r() - 0.5) * 0.3;
      it.push({ geo: X(new Cy(0.03 * k, 0.045 * k, h, 6), x, h / 2, z, lean, 0, lean), color: stem, y: 1 });
      it.push({ geo: X(new Sp(0.17 * k, 9, 4, 0, TAU, 0, Math.PI / 2), x + lean * h * 0.5, h, z - lean * h * 0.5, 0, 0, 0, 1, 0.62, 1), color: i % 2 ? cap : cap2, emissive: glow, y: 1 });
      it.push({ geo: X(new Cy(0.16 * k, 0.05 * k, 0.03, 9), x + lean * h * 0.5, h - 0.01, z - lean * h * 0.5), color: stem, emissive: glow * 0.3, y: 1 });
    }
    return MG(spent ? it.filter(function (e) { return !e.y; }) : it);
  }
  function hiveGeo(spent) {   // a lightning-split hollow stump with wild comb bulging from the split
    var it = [], r = rng(31), bark = 0x46321f, bark2 = 0x5a4630, wood = 0x8a6c48;
    it.push({ geo: X(new Cy(0.3, 0.46, 1.4, 8), 0, 0.68, 0, 0.06, 0, 0.04), color: bark });
    // splintered top: thin uneven shards of pale heartwood and bark, leaning every which way (no tidy crown)
    for (var j = 0; j < 7; j++) {
      var ja = j / 7 * TAU + r() * 0.5, jh = 0.25 + r() * 0.75, jl = 0.15 + r() * 0.35;
      it.push({ geo: X(new Co(0.05 + r() * 0.05, jh, 3), Math.cos(ja) * 0.22, 1.36 + jh * 0.4, Math.sin(ja) * 0.22, Math.sin(ja) * jl, r() * 3, -Math.cos(ja) * jl), color: j % 3 ? bark2 : wood });
    }
    for (var k = 0; k < 5; k++) { var ka = k * 1.26 + 0.7; it.push({ geo: X(new Co(0.13, 0.8, 4), Math.cos(ka) * 0.45, 0.1, Math.sin(ka) * 0.45, Math.sin(ka) * 1.25, 0, -Math.cos(ka) * 1.25), color: bark }); }
    // two lightning splits, each with comb bulging out in stacked slabs and dripping honey
    [0, 2.3].forEach(function (sa, si) {
      var ox = Math.cos(sa), oz = -Math.sin(sa), base = si ? 0.55 : 0.4;
      it.push({ geo: X(new Sp(0.2, 7, 5), ox * 0.28, base + 0.3, oz * 0.28, 0, sa, 0, 0.5, 1.4, 1), color: 0x1a120b });
      for (var c = 0; c < 5; c++) {
        var w = 0.21 - Math.abs(c - 2) * 0.035, cy = base + c * 0.12, out = 0.33 + r() * 0.05 + (2 - Math.abs(c - 2)) * 0.03;
        it.push({ geo: X(new Cy(w, w, 0.1, 6), ox * out, cy, oz * out, 0, sa, Math.PI / 2), color: c % 2 ? 0xd89a2c : 0xc27f1c, emissive: 0.14, y: 1 });
      }
      for (var d = 0; d < 3; d++) it.push({ geo: X(new Co(0.025, 0.16, 4), ox * (0.4 + r() * 0.05) + oz * (r() - 0.5) * 0.25, base - 0.08, oz * (0.4 + r() * 0.05) - ox * (r() - 0.5) * 0.25, Math.PI, 0, 0), color: 0xe8a830, emissive: 0.3, y: 1 });
    });
    return MG(spent ? it.filter(function (e) { return !e.y; }) : it);
  }
  function oreGeo(rock, vein, glow, crystal, spent) {   // a weathered outcrop seamed with ore (or sprouting crystal)
    var it = [], r = rng(crystal ? 41 : 43);
    it.push({ geo: X(new Do(0.75, 0), 0, 0.22, 0, r(), r(), r(), 1.35, 0.72, 1.0), color: rock });
    it.push({ geo: X(new Do(0.42, 0), 0.75, 0.1, 0.35, r(), r(), r(), 1.1, 0.7, 1), color: rock });
    it.push({ geo: X(new Do(0.3, 0), -0.7, 0.06, -0.4, r(), r(), r()), color: rock });
    if (crystal) {
      for (var c = 0; c < 6; c++) { var a = r() * TAU, d = r() * 0.45, h = 0.45 + r() * 0.5; it.push({ geo: X(new Oc(1, 0), Math.cos(a) * d, 0.45 + h * 0.4, Math.sin(a) * d * 0.7, Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45, 0.11, h, 0.11), color: vein, emissive: glow, y: 1 }); }
    }
    for (var v = 0; v < 9; v++) { var va = r() * TAU, vr = 0.55 + r() * 0.35; it.push({ geo: X(new Oc(0.09 + r() * 0.08, 0), Math.cos(va) * vr * 0.95, 0.15 + r() * 0.38, Math.sin(va) * vr * 0.7, r(), r(), r(), 1.4, 0.7, 1), color: vein, emissive: glow, y: 1 }); }
    return MG(spent ? it.filter(function (e) { return !e.y; }) : it);
  }
  function saltGeo(spent) {   // a glittering salt crust pushed up into cubes
    var it = [], r = rng(53);
    it.push({ geo: X(new Cy(0.85, 1.0, 0.12, 10), 0, 0.03, 0, 0, 0, 0, 1, 1, 0.8), color: 0xd6cdbd });
    for (var i = 0; i < 10; i++) { var a = r() * TAU, d = r() * 0.65, k = 0.12 + r() * 0.2; it.push({ geo: X(new Bx(k, k * (1 + r()), k), Math.cos(a) * d, 0.08 + k * 0.4, Math.sin(a) * d * 0.8, r() * 0.6, r() * 3, r() * 0.6), color: i % 3 ? 0xf2eee6 : 0xe8d4c8, emissive: 0.05, y: 1 }); }
    return MG(spent ? it.filter(function (e) { return !e.y; }) : it);
  }
  function boneGeo() {   // a sun-bleached heap: ribs, spine and a long skull
    var it = [], r = rng(61), b1 = 0xd6cbb0, b2 = 0xbcab8a;
    it.push({ geo: X(new Cy(0.06, 0.07, 1.9, 5), 0, 0.06, 0, 0, 0, Math.PI / 2), color: b2 });
    for (var i = 0; i < 5; i++) { var x = -0.7 + i * 0.32; it.push({ geo: X(new To(0.62 - Math.abs(i - 2) * 0.06, 0.045, 4, 12, Math.PI), x, -0.04, 0.0, 0.15 * (r() - 0.5), Math.PI / 2, 0.1 + (r() - 0.5) * 0.3, 1, 0.72, 1), color: i % 2 ? b1 : b2 }); }
    it.push({ geo: X(new Ic(0.26, 1), 1.15, 0.16, 0.08, 0, 0.3, 0, 1.6, 0.75, 0.9), color: b1 });
    it.push({ geo: X(new Co(0.07, 0.5, 5), 1.38, 0.32, 0.25, 0.6, 0, -1.1), color: 0xe2d8c0 });
    it.push({ geo: X(new Sp(0.05, 5, 4), 1.05, 0.2, 0.24), color: 0x2a2018 });
    it.push({ geo: X(new Cy(0.045, 0.045, 0.9, 5), 0.3, 0.06, 0.75, 0, 0.7, Math.PI / 2), color: b1 });
    return MG(it);
  }
  function shellGeo() {   // spiral shells, clam halves and pebbles at the waterline
    var it = [], r = rng(71), cols = [0xa08a6c, 0x8c6448, 0xb8a68c, 0x7a5440];
    for (var i = 0; i < 5; i++) { var a = r() * TAU, d = 0.15 + r() * 0.4, k = 0.7 + r() * 0.6; it.push({ geo: X(new Co(0.1 * k, 0.26 * k, 7), Math.cos(a) * d, 0.07 * k, Math.sin(a) * d, Math.PI / 2, r() * 3, 0.3), color: cols[i % 4] }); it.push({ geo: X(new Sp(0.07 * k, 6, 4), Math.cos(a) * d, 0.07 * k, Math.sin(a) * d), color: 0xc49c84 }); }
    for (var c = 0; c < 3; c++) { var ca = r() * TAU, cd = 0.2 + r() * 0.35; it.push({ geo: X(new Sp(0.15, 8, 4, 0, TAU, 0, Math.PI / 2), Math.cos(ca) * cd, 0.0, Math.sin(ca) * cd, 0, r() * 3, 0, 1, 0.38, 0.85), color: cols[(c + 1) % 4] }); }
    for (var p = 0; p < 4; p++) { var pa = r() * TAU, pd = 0.3 + r() * 0.4; it.push({ geo: X(new Ic(0.07 + r() * 0.07, 0), Math.cos(pa) * pd, 0.03, Math.sin(pa) * pd, r(), r(), r(), 1, 0.6, 1), color: 0x77716a }); }
    return MG(it);
  }

  /* ---------------------------------------------------------------- node types
     n: count at full density · resp: seconds to regrow · y: [item, min, max, chance] · reach: E radius */
  var TYPES = [
    { id: 'berry', biomes: ['steppe', 'rustbloom', 'driftstone', 'mirelight'], n: 150, resp: 240, gap: 14, sc: [1.0, 1.4], verb: 'Pick the Sunberries', y: [['sunberry', 2, 3]], geo: bushGeo, glint: 0xffa040, top: 0.7 },
    { id: 'herb', biomes: ['steppe', 'glasswood', 'driftstone', 'rustbloom', 'ossuary'], n: 170, resp: 200, gap: 12, sc: [0.9, 1.3], verb: 'Cut the Bitterleaf', y: [['bitterleaf', 1, 2]], geo: function (sp) { return herbGeo(0x6d7a3a, 0x8a8a48, 0xe6d9a0, sp); }, glint: 0xe8e0a0, top: 0.8 },
    { id: 'frost', biomes: ['rimefang'], n: 90, resp: 220, gap: 12, sc: [0.9, 1.3], verb: 'Cut the Frostmint', y: [['frostmint', 1, 2]], geo: function (sp) { return herbGeo(0x5f8a86, 0x86aaa4, 0xeef6ff, sp); }, glint: 0xd0f0ff, top: 0.8 },
    { id: 'glasscap', biomes: ['glasswood'], n: 120, resp: 260, gap: 12, sc: [1.25, 1.85], verb: 'Harvest the Glasscaps', y: [['glasscap', 2, 3]], geo: function (sp) { return shroomGeo(0x8f9c88, 0x16686e, 0x1f7f7c, 0.5, 0x2a3822, sp); }, glint: 0x8ff0e0, top: 0.5 },
    { id: 'mirelamp', biomes: ['mirelight'], n: 120, resp: 260, gap: 12, sc: [1.25, 1.85], verb: 'Harvest the Mirelamps', y: [['mirelamp', 2, 3]], geo: function (sp) { return shroomGeo(0x7d7458, 0xa86a1c, 0xb8822a, 0.5, 0x2a3420, sp); }, glint: 0xffc860, top: 0.5 },
    { id: 'hive', biomes: ['steppe', 'glasswood'], n: 55, resp: 540, gap: 30, sc: [0.9, 1.15], verb: 'Break off the wild honeycomb', y: [['honeycomb', 1, 2]], geo: hiveGeo, glint: 0xffb030, top: 1.1, shadow: true, reach: 2.6, col: 0.42 },
    { id: 'ore_rust', biomes: ['rustbloom'], n: 80, resp: 480, gap: 20, slope: 0.85, sc: [0.85, 1.3], verb: 'Mine the Rustcopper', y: [['rustcopper', 1, 2]], geo: function (sp) { return oreGeo(0x5a3e30, 0xc8743e, 0.06, false, sp); }, glint: 0xe08a50, top: 0.7, shadow: true, reach: 2.8, col: 0.7 },
    { id: 'ore_ember', biomes: ['emberfault'], n: 80, resp: 480, gap: 20, slope: 0.85, sc: [0.85, 1.3], verb: 'Mine the Cinderite', y: [['cinderite', 1, 2]], geo: function (sp) { return oreGeo(0x2a2522, 0xff6a1e, 0.9, false, sp); }, glint: 0xff7a30, top: 0.7, shadow: true, reach: 2.8, col: 0.7 },
    { id: 'ore_rime', biomes: ['rimefang'], n: 80, resp: 480, gap: 20, slope: 0.85, sc: [0.85, 1.3], verb: 'Chip the Rimequartz', y: [['rimequartz', 1, 2]], geo: function (sp) { return oreGeo(0x5a6068, 0xaad8f6, 0.3, true, sp); }, glint: 0xbfe6ff, top: 1.0, shadow: true, reach: 2.8, col: 0.7 },
    { id: 'salt', biomes: ['saltglare'], n: 110, resp: 300, gap: 16, sc: [0.9, 1.4], verb: 'Scrape the Glare Salt', y: [['glaresalt', 2, 3]], geo: saltGeo, glint: 0xfff6e8, top: 0.4, reach: 2.6 },
    { id: 'bones', biomes: ['ossuary', 'saltglare'], n: 90, resp: 420, gap: 20, sc: [0.9, 1.3], verb: 'Pick through the bones', y: [['bone', 1, 2], ['marrow', 1, 1, 0.5]], geo: boneGeo, glint: 0xf0e6d0, top: 0.6, shadow: true, reach: 2.8 },
    { id: 'shells', shore: true, n: 120, resp: 300, gap: 14, sc: [1.35, 1.8], verb: 'Gather the shells', y: [['shell', 1, 1], ['clam', 1, 2]], geo: shellGeo, glint: 0xffffff, top: 0.3 }
  ];
  var CAP = 48;

  /* ---------------------------------------------------------------- placement (seeded, stable keys across quality tiers) */
  function place() {
    var Q = DW.QUALITY || {}, dens = Q.props >= 1 ? 1 : Q.props >= 0.7 ? 0.85 : 0.65, H = DW.HALF - 100, now = Date.now(), T0 = performance.now();
    var BIX = DW.biomeIndex || {}, taken = save.forage.t;
    nodes = []; grid = {};
    TYPES.forEach(function (T) {
      var r = rng(hashStr(T.id) ^ 0x9e3779b9), bset = T.biomes ? T.biomes.map(function (b) { return BIX[b]; }) : null, got = 0, tries = 0, max = T.n * (T.shore ? 160 : 80), mine = [], gap2 = T.gap * T.gap;
      T.count = 0;
      while (got < T.n && tries++ < max) {
        var x, z, u = r(), v = r();
        if (T.shore && DW.riverZ && r() < 0.6) { x = (u - 0.5) * 2 * H; z = DW.riverZ(x) + (v - 0.5) * 80; } else { x = (u - 0.5) * 2 * H; z = (v - 0.5) * 2 * H; }
        if (!DW.inBounds(x, z)) continue;
        if (bset && bset.indexOf(DW.biomeAt(x, z)) < 0) continue;
        if (DW.nearCamp && DW.nearCamp(x, z, 20)) continue;
        if (DW.NEST && Math.hypot(x - DW.NEST.x, z - DW.NEST.z) < 30) continue;
        var h = DW.height(x, z);
        if (T.shore) { if (h < DW.WATER + 0.15 || h > DW.WATER + 1.4) continue; } else if (h < DW.WATER + 0.6) continue;
        if (DW.slope(x, z) > (T.slope || 0.5)) continue;
        var close = false; for (var q = 0; q < mine.length; q += 2) { var dx = mine[q] - x, dz = mine[q + 1] - z; if (dx * dx + dz * dz < gap2) { close = true; break; } }
        if (close) continue;
        mine.push(x, z);
        var key = T.id + (got++), rot = r() * TAU, s = T.sc[0] + r() * (T.sc[1] - T.sc[0]);
        if (hash01(key) > dens) continue;
        var nd = { T: T, key: key, x: x, y: h, z: z, rot: rot, s: s, on: true, at: 0 };
        if (taken[key] && taken[key] > now) { nd.on = false; nd.at = taken[key]; }
        if (T.col && DW.addCol) { nd.col = DW.addCol(x, z, T.col * s, 'forage'); if (!nd.on) nd.col.r = -99; }   // solid while standing
        var ck = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); (grid[ck] || (grid[ck] = [])).push(nd);
        nodes.push(nd); T.count++;
      }
    });
    Object.keys(taken).forEach(function (k) { if (!(taken[k] > now)) delete taken[k]; });
    api.placeMs = Math.round(performance.now() - T0);
  }
  function eachNear(x, z, R, fn) {
    var c0 = Math.floor((x - R) / CELL), c1 = Math.floor((x + R) / CELL), r0 = Math.floor((z - R) / CELL), r1 = Math.floor((z + R) / CELL), R2 = R * R;
    for (var i = c0; i <= c1; i++) for (var j = r0; j <= r1; j++) {
      var g = grid[i + ',' + j]; if (!g) continue;
      for (var q = 0; q < g.length; q++) { var n = g[q], dx = n.x - x, dz = n.z - z, d2 = dx * dx + dz * dz; if (d2 < R2) fn(n, d2); }
    }
  }

  /* ---------------------------------------------------------------- meshes: one InstancedMesh per type, filled with the nearby nodes only */
  var M4, Pv, Qt, Sv, Eu, matA, matM;
  function buildMeshes(scene) {
    M4 = new THREE.Matrix4(); Pv = new THREE.Vector3(); Qt = new THREE.Quaternion(); Sv = new THREE.Vector3(); Eu = new THREE.Euler();
    matA = DW.mat({ roughness: 0.82, glow: 2.2 });
    matM = DW.mat({ roughness: 0.5, metalness: 0.3, glow: 2.2 });
    TYPES.forEach(function (T) {
      if (!T.count) return;
      var m = T.mesh = new THREE.InstancedMesh(T.geo(), T.id.indexOf('ore') === 0 ? matM : matA, CAP);
      m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = !!T.shadow; m.receiveShadow = true; m.name = 'forage-' + T.id;
      scene.add(m);
      // the picked-over version (bare bush, empty stump, veinless rock): a node never just pops out of the world
      if (T.spent === false || T.geo.length === 0) return;   // bones / shells are simply carried off
      var s = T.spentMesh = new THREE.InstancedMesh(T.geo(true), m.material, CAP);
      s.count = 0; s.visible = false; s.frustumCulled = false; s.castShadow = false; s.receiveShadow = true; s.name = 'forage-' + T.id + '-spent';
      scene.add(s);
    });
  }
  function refresh(p) {
    var Q = DW.QUALITY || {}, R = Math.max(70, 180 * (Q.view || 1) * ((DW.perf && DW.perf.view) || 1));
    TYPES.forEach(function (T) { T.k = 0; T.ks = 0; });
    eachNear(p.x, p.z, R, function (n, d2) {
      var T = n.T; if (!T.mesh) return;
      if (n.on ? T.k >= CAP : (!T.spentMesh || T.ks >= CAP || d2 > 3600)) return;   // spent stubs only close by
      Pv.set(n.x, n.y - 0.06 * n.s, n.z); Qt.setFromEuler(Eu.set(0, n.rot, 0)); Sv.setScalar(n.s); M4.compose(Pv, Qt, Sv);
      if (n.on) T.mesh.setMatrixAt(T.k++, M4); else T.spentMesh.setMatrixAt(T.ks++, M4);
    });
    TYPES.forEach(function (T) {
      var m = T.mesh; if (!m) return; m.count = T.k; m.visible = T.k > 0; if (T.k) m.instanceMatrix.needsUpdate = true;
      var s = T.spentMesh; if (s) { s.count = T.ks; s.visible = T.ks > 0; if (T.ks) s.instanceMatrix.needsUpdate = true; }
    });
    dirty = false;
  }

  /* ---------------------------------------------------------------- per-frame (driven by main.js's prompt call) */
  function canAct() { var h = D.hunter, c = D.ctx; return !c.uiMode && !c.paused && h && h.state === 'move' && !h.riding; }
  function nearest(p) {
    var best = null, bd = 1e9;
    eachNear(p.x, p.z, 4, function (n, d2) { if (!n.on) return; var R = (n.T.reach || 2.3) * Math.max(1, n.s * 0.9); if (d2 < R * R && d2 < bd) { bd = d2; best = n; } });
    return best;
  }
  function frame(html) {
    var now = performance.now(), dt = lastT ? Math.min(0.25, (now - lastT) / 1000) : 0.016; lastT = now;
    var p = D.hunter.pos;
    timerT -= dt;
    if (timerT <= 0) {   // regrow (wall clock, so it matches the saved timestamps)
      timerT = 1; var ms = Date.now();
      for (var i = 0; i < nodes.length; i++) { var n = nodes[i]; if (!n.on && n.at <= ms) { n.on = true; if (n.col) n.col.r = n.T.col * n.s; delete save.forage.t[n.key]; dirty = true; } }
    }
    refT -= dt;
    if (dirty || refT <= 0 || Math.abs(p.x - (refresh.x || 0)) + Math.abs(p.z - (refresh.z || 0)) > 12) { refresh(p); refresh.x = p.x; refresh.z = p.z; refT = 0.5; }
    sparkT -= dt;
    if (sparkT <= 0 && DW.fx && DW.fx.spawn) {   // a faint rising glint over ready nodes close by, so they read in dense grass
      sparkT = 1.3; var nS = 0;
      eachNear(p.x, p.z, 18, function (n) { if (!n.on || nS >= 4) return; nS++; var T = n.T; DW.fx.spawn(n.x + (Math.random() - 0.5) * 0.4, n.y + T.top * n.s, n.z + (Math.random() - 0.5) * 0.4, 0, 0.35 + Math.random() * 0.2, 0, T.glint, 1.4, 0.06, 0, 1.2); });
    }
    carveWatch(p);
    // only when main.js offers no E action (nothing, or just the F ride prompt)
    return (!html || String(html).indexOf('<kbd>E</kbd>') < 0) && canAct() ? nearest(p) : null;
  }

  /* ---------------------------------------------------------------- meat from carving (main.js carves; we only watch the counters) */
  function carveWatch(p) {
    var E = D.eco;
    if (E && E.carvableNear) {
      if (watch && watch.k.carves < watch.c) meatFrom(watch.k, watch.c - watch.k.carves);
      if (watch) watch.c = watch.k.carves;
      var k = E.carvableNear(p); if (k && (!watch || watch.k !== k)) watch = { k: k, c: k.carves };
    }
    var M = D.mon;
    if (M && typeof M.carves === 'number') { if (lastMC >= 0 && M.carves > lastMC) give({ meat: 2 * (M.carves - lastMC) }, 1100); lastMC = M.carves; }
  }
  function meatFrom(k, n) {
    var sp = k.sp || {}, got = {};
    if (sp.plan === 'fish') got.fillet = n;
    else if (k.mon && !k.tail) got.meat = 2 * n;
    else got.meat = n + (Math.random() < 0.4 ? 1 : 0);
    give(got, 1100);
  }

  /* ---------------------------------------------------------------- gathering */
  function label(id) { return ITEMS[id] ? ITEMS[id].name : (DW.MATS && DW.MATS[id]) || id; }
  function give(got, delay) {
    var m = mats(), parts = [];
    Object.keys(got).forEach(function (id) { if (!got[id]) return; m[id] = (m[id] || 0) + got[id]; parts.push('<b>+' + got[id] + ' ' + label(id) + '</b>'); });
    persist();
    if (!parts.length) return;
    var first = Object.keys(got)[0], tail = ITEMS[first] ? ' <span style="opacity:.65">· ' + m[first] + ' in pouch</span>' : '';
    var show = function () { var m = parts.join(' · ') + tail; try { if (DW.toast) DW.toast(m); else hud.toast(m); } catch (e) { } };
    if (delay) setTimeout(show, delay); else show();
  }
  function gather(n) {
    if (!n || !n.on) return null;
    var T = n.T, got = {};
    T.y.forEach(function (y) { if (y[3] != null && Math.random() > y[3]) return; got[y[0]] = (got[y[0]] || 0) + y[1] + Math.floor(Math.random() * (y[2] - y[1] + 1)); });
    try { if (DW.progress && DW.progress.perk && DW.progress.perk('keen-satchel') && Math.random() < 0.2) { var k0 = Object.keys(got)[0]; if (k0) got[k0]++; } } catch (e) { }   // Hunter Rank perk (progress.js)
    n.on = false; n.at = Date.now() + T.resp * (0.85 + Math.random() * 0.3) * 1000; save.forage.t[n.key] = n.at; dirty = true;
    if (n.col) n.col.r = -99;
    var h = D.hunter; if (h) { h.state = 'gather'; h.st0 = 0; if (h.yaw != null) h.yaw = Math.atan2(n.x - h.pos.x, n.z - h.pos.z); }
    give(got, 0);
    try {
      var A = OASIS.Kit.audio, mineral = T.id.indexOf('ore') === 0 || T.id === 'salt' || T.id === 'bones';
      if (mineral) { A.noise(0.18, { vol: 0.09, type: 'bandpass', freq: 2400, slide: 900 }); A.tone(1240, 0.12, { type: 'triangle', vol: 0.05, delay: 0.06 }); }
      else { A.tone(740, 0.12, { type: 'triangle', vol: 0.06 }); A.tone(1110, 0.16, { type: 'triangle', vol: 0.05, delay: 0.08 }); }
    } catch (e) { }
    if (DW.fx && DW.fx.spawn) for (var i = 0; i < 10; i++) DW.fx.spawn(n.x, n.y + T.top * n.s * 0.7, n.z, (Math.random() - 0.5) * 2, 1 + Math.random() * 1.6, (Math.random() - 0.5) * 2, T.glint, 0.7, 0.09, 2, 1);
    return got;
  }

  /* ---------------------------------------------------------------- boot: wait for main.js's build, then hook in */
  function init() {
    D = window.DWDBG; save = D.save; K = OASIS.Kit; hud = D.ctx.hud;
    if (DW.MATS) Object.keys(ITEMS).forEach(function (id) { if (!DW.MATS[id]) DW.MATS[id] = ITEMS[id].name; });
    save.mats = save.mats || {}; Object.keys(ITEMS).forEach(function (id) { save.mats[id] = save.mats[id] || 0; });
    save.forage = save.forage || {}; save.forage.t = save.forage.t || {};
    geoInit(); place(); buildMeshes(D.ctx.scene);
    var base = hud.prompt;
    var lastPromptT = performance.now();
    (function selfDrive() {   // if main.js stops driving the prompt (a crash elsewhere), keep nodes refreshing ourselves
      requestAnimationFrame(selfDrive);
      if (performance.now() - lastPromptT > 400 && !D.ctx.uiMode) hud.prompt(null);
    })();
    hud.prompt = function (html) {
      var nd = null; lastPromptT = performance.now();
      try { nd = frame(html); } catch (e) { if (!errOnce) { errOnce = true; console.warn('[forage] frame', e); } }
      if (nd) { html = '<kbd>E</kbd> ' + nd.T.verb + (html ? ' &nbsp;·&nbsp; ' + html : ''); claim = nd; claimT = performance.now(); } else claim = null;
      return base.call(hud, html);
    };
    window.addEventListener('keydown', function (e) {
      if (e.code !== 'KeyE' || e.repeat) return;
      var tg = e.target, tn = tg && tg.tagName;   // typing an 'e' into a name box (taming, chat) is not a gather
      if (tn === 'INPUT' || tn === 'TEXTAREA' || tn === 'SELECT' || (tg && tg.isContentEditable)) return;
      // the claim is refreshed every frame; a long hitch (shader compile, land travel) can leave it a little stale,
      // so re-check the node is still the one in reach instead of dropping the press
      // (a screenshot or shader compile can stall frames for seconds; never drop the press for that alone)
      var nd = canAct() ? nearest(D.hunter.pos) : null;
      var why = !claim ? 'no node claimed' : !canAct() ? 'busy (' + (D.hunter.state || '?') + ')' : !nd ? 'moved away' : '';
      if (!why && nd !== claim && performance.now() - claimT < 1500) why = 'moved away';   // fresh claim on another node: trust the frame
      lastE = why || 'gathered ' + nd.key;
      if (why) return;
      gather(nd); claim = null;
    }, true);
    window.DWDBG.forage = {
      api: api, nodes: nodes, types: TYPES,
      stats: function () {
        var o = { nodes: nodes.length, placeMs: api.placeMs, types: {}, visible: {}, bag: {} };
        TYPES.forEach(function (T) { o.types[T.id] = T.count; if (T.mesh) o.visible[T.id] = T.mesh.count; });
        KINDS.forEach(function (k) { o.bag[k] = api.count(k); });
        return o;
      },
      near: function (r) { var p = D.hunter.pos, out = []; eachNear(p.x, p.z, r || 30, function (n, d2) { out.push(n.T.id + (n.on ? '' : '(off)') + ' ' + Math.round(Math.sqrt(d2)) + 'm'); }); return out; },
      /* teleport beside the nearest ready node of a type (e.g. 'berry', 'ore_rime', 'shells') */
      /* far: distance from the node; turn: camera yaw offset (rad) so the node sits beside the hunter, not behind him */
      goto: function (id, far, turn) {
        var p = D.hunter.pos, best = null, bd = 1e18;
        nodes.forEach(function (n) { if (n.T.id !== id || !n.on) return; var d = (n.x - p.x) * (n.x - p.x) + (n.z - p.z) * (n.z - p.z); if (d < bd) { bd = d; best = n; } });
        if (!best) return 'no ready ' + id;
        var f = far || 1.8, a = hash01(best.key) * TAU, x, z;
        for (var t = 0; t < 8; t++, a += TAU / 8) { x = best.x + Math.cos(a) * f; z = best.z + Math.sin(a) * f; if (DW.height(x, z) > DW.WATER + 0.2) break; }
        D.tp(x, z, Math.atan2(-(best.x - x), -(best.z - z)) + (turn == null ? 0.55 : turn), 0.38, 0.7);
        return best.key + ' @ ' + Math.round(best.x) + ',' + Math.round(best.z);
      },
      lastE: function () { return lastE; },
      /* what is actually in localStorage right now (fresh parse), to prove persistence without a reload */
      stored: function () { var s = K.save.get('dw', null) || {}, o = { bag: {}, taken: Object.keys((s.forage || {}).t || {}) }; Object.keys(ITEMS).forEach(function (id) { if (s.mats && s.mats[id]) o.bag[id] = s.mats[id]; }); return o; },
      claimed: function () { return claim ? claim.key : null; },
      gather: function () { var n = claim || nearest(D.hunter.pos); return n ? gather(n) : null; },
      respawnAll: function () { nodes.forEach(function (n) { n.on = true; n.at = 0; if (n.col) n.col.r = n.T.col * n.s; }); save.forage.t = {}; dirty = true; persist(); return nodes.length; }
    };
    api.ready = true;
  }
  var tries = 0;
  (function boot() {
    var D0 = window.DWDBG;
    if (D0 && D0.save && D0.ctx && D0.ctx.hud && D0.ctx.scene && D0.hunter && DW.biomeAt && DW.height && DW.mat && OASIS.Kit && OASIS.Kit.merge) {
      try { init(); } catch (e) { console.warn('[forage] init failed', e); }
      return;
    }
    if (tries++ < 600) setTimeout(boot, 250);
  })();
})();
