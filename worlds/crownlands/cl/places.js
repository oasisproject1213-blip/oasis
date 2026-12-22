/* CROWNLANDS geography as plain data: named places, roads, the river. Read by the game and by the offline terrain
   bake (OASIS/tools/crownlands-assets/landbake.js). Moving a place means baking the land again. */
(function () {
  'use strict';
  var CL = window.CL = window.CL || {};
  var PL = CL.PLACES = {
    village: { x: -60, z: 80, r: 62, name: 'Hearthmoor' },
    castle: { x: 150, z: -160, r: 34, name: 'Greywatch' },
    camp: { x: 230, z: 150, r: 26, name: 'Redfang Camp' },
    crypt: { x: -215, z: -175, r: 30, name: 'The Hollow Crypt' },
    lake: { x: -220, z: 70, r: 55, name: 'Stillwater' },
    thorn: { x: -430, z: 360, r: 34, name: 'Thornwood Lodge' },
    salt: { x: 440, z: -420, r: 30, name: 'Saltcliff Watch' },
    eyrie: { x: -45, z: -480, r: 40, name: 'Cinder Eyrie' }
  };
  CL.WATER = 0;
  CL.ROADS = [
    [[PL.village.x, PL.village.z], [-10, 20], [22, -18], [60, -60], [92, -98], [118, -120], [PL.castle.x - 8, PL.castle.z + 30]],
    [[PL.village.x, PL.village.z], [-10, 108], [40, 120], [92, 136], [140, 140], [PL.camp.x - 20, PL.camp.z]],
    [[PL.village.x, PL.village.z], [-120, 20], [-150, -34], [-170, -90], [PL.crypt.x + 20, PL.crypt.z + 25]],
    [[PL.village.x - 30, PL.village.z + 50], [-124, 182], [-170, 230], [-238, 268], [-300, 300], [PL.thorn.x + 30, PL.thorn.z - 10]],
    [[PL.castle.x + 20, PL.castle.z - 25], [214, -226], [260, -260], [312, -300], [360, -350], [PL.salt.x - 26, PL.salt.z + 18]],
    [[60, -60], [44, -140], [2, -215], [-46, -285], [-20, -365], [-38, PL.eyrie.z + 36]]
  ];
  CL.RIVER = [[-520, -720], [-470, -560], [-430, -430], [-372, -330], [-352, -230], [-318, -130], [-290, -40], [-240, 30], [-220, 70], [-214, 130], [-196, 196], [-206, 252], [-232, 320], [-214, 400], [-150, 480], [-128, 580], [-150, 720]];
  CL.BRIDGE = { x: -204.5, z: 249.2, yaw: Math.atan2(-68, 38), len: 30, w: 5.4, y: 4.2 };   // stone bridge on the Thornwood road
  function smoothLine(p) {           // Catmull-Rom so roads and river never kink
    var o = []; for (var i = 0; i < p.length - 1; i++) { var a = p[i - 1] || p[i], b = p[i], c = p[i + 1], d = p[i + 2] || c;
      for (var k = 0; k < 6; k++) { var t = k / 6, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(function (n) { return .5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t2 + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t3); })); } }
    o.push(p[p.length - 1]); return o;
  }
  function segD(x, z, a, b) { var dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); }
  function lineD(L) { return function (x, z) { var d = 1e9; for (var i = 0; i < L.length - 1; i++) { var a = L[i], b = L[i + 1]; if (Math.min(a[0], b[0]) - x > d || x - Math.max(a[0], b[0]) > d || Math.min(a[1], b[1]) - z > d || z - Math.max(a[1], b[1]) > d) continue; var q = segD(x, z, a, b); if (q < d) d = q; } return d; }; }
  CL.roadLines = CL.ROADS.map(smoothLine); CL.riverLine = smoothLine(CL.RIVER);
  var rds = CL.roadLines.map(lineD); CL.riverD = lineD(CL.riverLine);
  CL.roadD = function (x, z) { var d = 1e9; for (var i = 0; i < rds.length; i++) d = Math.min(d, rds[i](x, z)); return d; };
  CL.ss = function (a, b, x) { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
  CL.dist = function (x, z, p) { return Math.hypot(x - p.x, z - p.z); };
})();
