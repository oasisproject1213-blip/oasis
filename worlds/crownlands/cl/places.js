/* CROWNLANDS geography as plain data: the lie of the land, named places, roads, rivers, the coast and the street plan of
   the capital. Read by the game and by the offline terrain bake (OASIS/tools/crownlands-assets/landbake.js).
   Moving anything here means baking the land again. East is +x, south is +z. The realm is 3.2 km across.
     CL.PLACES     every place with a name: {x, z, r, y ground level, name, kind}
     CL.biome(x,z) [snow, glimmer, gold, heath] 0..1 each: which country you are standing in
     CL.CITY       Highcrown: walls, gates, streets, squares, the castle hill (world coordinates) */
(function () {
  'use strict';
  var CL = window.CL = window.CL || {};
  CL.HALF = 1600; CL.BOUND = 1500; CL.MAP = 3000;
  var PL = CL.PLACES = {
    /* the old heart of the realm: never move these, saves and quests point at them */
    village: { x: -60, z: 80, r: 62, y: 7, name: 'Hearthmoor', kind: 'village' },
    castle: { x: 150, z: -160, r: 34, y: 36, name: 'Greywatch', kind: 'fort' },
    camp: { x: 230, z: 150, r: 26, y: 8, name: 'Redfang Camp', kind: 'foe' },
    crypt: { x: -215, z: -175, r: 30, y: 5, name: 'The Hollow Crypt', kind: 'foe' },
    lake: { x: -220, z: 70, r: 55, name: 'Stillwater' },
    thorn: { x: -430, z: 360, r: 34, y: 9, name: 'Thornwood Lodge', kind: 'foe' },
    salt: { x: 440, z: -420, r: 30, y: 28, name: 'Saltcliff Watch', kind: 'foe' },
    eyrie: { x: -45, z: -480, r: 40, y: 52, name: 'Cinder Eyrie', kind: 'foe' },
    /* the wider realm */
    city: { x: 850, z: 700, r: 244, name: 'Highcrown', kind: 'city', way: [842, 668] },
    barley: { x: 60, z: 1230, r: 74, y: 13, name: 'Barleywick', kind: 'village' },
    moot: { x: 262, z: 862, r: 58, y: 5.5, name: 'Rivermoot', kind: 'village' },
    frost: { x: -260, z: -1080, r: 66, y: 96, name: 'Frosthollow', kind: 'village' },
    gull: { x: 1130, z: -130, r: 62, y: 5, name: 'Gullhaven', kind: 'village' },
    elms: { x: -720, z: 320, r: 56, y: 17, name: 'Elmsgrove', kind: 'village' },
    inn: { x: 470, z: 330, r: 26, y: 14, name: 'The Crossed Keys', kind: 'inn' },
    lists: { x: 690, z: 415, r: 58, y: 13, name: 'The King\'s Lists', kind: 'lists' },
    heart: { x: -1120, z: 40, r: 48, y: 12, name: 'The Heart Tree', kind: 'wonder' },
    spire: { x: -872, z: 908, r: 24, y: 7, name: 'The Skyshards', kind: 'wonder' },
    sisters: { x: 760, z: -330, r: 32, y: 40, name: 'The Nine Sisters', kind: 'wonder' },
    banners: { x: 650, z: -770, r: 52, y: 30, name: 'Field of Banners', kind: 'foe' },
    hrim: { x: 270, z: -1320, r: 40, y: 118, name: 'Hrimgard', kind: 'foe' },
    fall: { x: -640, z: -1215, r: 22, y: 5, name: 'Skyfall', kind: 'wonder' },
    light: { x: 1236, z: 470, r: 20, y: 17, name: 'Queen\'s Lantern', kind: 'wonder' }
  };
  CL.WATER = 0;
  CL.TARN = { x: -930, z: 1040, r: 104 };            // the crater lake under the floating isles
  CL.ICE = { x: -20, z: -1035, r: 74, y: 93.6 };     // Mirrorice, frozen all year
  CL.ROADS = [
    [[PL.village.x, PL.village.z], [-10, 20], [22, -18], [60, -60], [92, -98], [118, -120], [PL.castle.x - 8, PL.castle.z + 30]],
    [[PL.village.x, PL.village.z], [-10, 108], [40, 120], [92, 136], [140, 140], [PL.camp.x - 20, PL.camp.z]],
    [[PL.village.x, PL.village.z], [-120, 20], [-150, -34], [-170, -90], [PL.crypt.x + 20, PL.crypt.z + 25]],
    [[PL.village.x - 30, PL.village.z + 50], [-124, 182], [-170, 230], [-238, 268], [-300, 300], [PL.thorn.x + 30, PL.thorn.z - 10]],
    [[PL.castle.x + 20, PL.castle.z - 25], [214, -226], [260, -260], [312, -300], [360, -350], [PL.salt.x - 26, PL.salt.z + 18]],
    [[60, -60], [44, -140], [2, -215], [-46, -285], [-20, -365], [-38, PL.eyrie.z + 36]],
    /* 6 */ [[210, 150], [258, 184], [330, 216], [402, 268], [470, 312], [528, 400], [572, 520], [592, 620], [614, 690]],
    [[880, 466], [892, 380], [930, 270], [985, 150], [1050, 20], [1096, -70], [PL.gull.x, PL.gull.z]],
    [[470, 312], [520, 210], [580, 90], [640, -60], [706, -200], [PL.sisters.x - 6, PL.sisters.z + 30]],
    [[PL.gull.x - 40, PL.gull.z - 6], [1010, -190], [900, -262], [PL.sisters.x + 28, PL.sisters.z + 12]],
    [[PL.salt.x + 20, PL.salt.z - 20], [500, -520], [560, -610], [PL.banners.x - 34, PL.banners.z + 34]],
    [[-46, -285], [-130, -380], [-222, -500], [-286, -640], [-300, -790], [-268, -930], [PL.frost.x, PL.frost.z]],
    [[PL.frost.x, PL.frost.z], [-170, -1160], [-40, -1196], [100, -1226], [190, -1270], [PL.hrim.x - 26, PL.hrim.z + 26]],
    [[PL.frost.x, PL.frost.z], [-370, -1090], [-470, -1130], [-556, -1176], [PL.fall.x + 22, PL.fall.z + 6]],
    [[PL.thorn.x - 26, PL.thorn.z + 6], [-540, 356], [-630, 338], [PL.elms.x, PL.elms.z]],
    [[PL.elms.x, PL.elms.z], [-812, 262], [-900, 190], [-985, 130], [PL.heart.x + 44, PL.heart.z + 14]],
    [[PL.elms.x, PL.elms.z], [-742, 440], [-782, 580], [-790, 730], [-836, 850], [PL.spire.x + 10, PL.spire.z - 18]],
    [[PL.spire.x + 14, PL.spire.z - 4], [-760, 970], [-620, 1050], [-420, 1130], [-190, 1190], [PL.barley.x, PL.barley.z]],
    [[PL.barley.x, PL.barley.z], [150, 1160], [214, 1080], [236, 1020], [246, 978], [250, 930], [PL.moot.x, PL.moot.z]],
    [[PL.moot.x, PL.moot.z], [318, 740], [380, 600], [432, 460], [470, 312]],
    [[PL.moot.x, PL.moot.z], [380, 826], [480, 778], [560, 722], [614, 690]],
    [[860, 942], [832, 1020], [730, 1110], [560, 1190], [350, 1244], [170, 1246], [PL.barley.x, PL.barley.z]],
    [[892, 380], [990, 372], [1090, 410], [1170, 452], [PL.light.x - 16, PL.light.z - 2]],
    [[40, 120], [74, 220], [96, 380], [140, 560], [196, 720], [PL.moot.x - 30, PL.moot.z - 30], [PL.moot.x, PL.moot.z]],
    [[PL.lists.x + 40, PL.lists.z - 16], [800, 384], [892, 380]]
  ];
  CL.RIVER = [[-660, -1330], [-648, -1240], [-560, -1130], [-590, -1010], [-520, -900], [-556, -790], [-480, -680], [-506, -570], [-424, -470], [-430, -390], [-372, -330], [-352, -230], [-318, -130], [-290, -40], [-240, 30], [-220, 70], [-214, 130], [-196, 196], [-206, 252], [-232, 320], [-214, 400], [-150, 480], [-128, 580], [-150, 720], [-90, 850], [20, 940], [140, 972], [246, 978], [380, 962], [500, 926], [630, 862], [740, 814], [850, 800], [960, 812], [1060, 836], [1180, 850], [1320, 860]];
  /* stone bridges: x, z, yaw of the deck, length, width, height of the crown above the banks */
  CL.BRIDGES = [{ x: -203.8, z: 250.5, yaw: Math.atan2(-68, 38), len: 30, w: 5.4, y: 3.35, up: 1.5 }, { x: 246, z: 977, yaw: Math.atan2(4, -32), len: 32, w: 5.6, y: 3.35, up: 1.6 },
    { x: 850, z: 800, yaw: 0, len: 36, w: 12.5, y: 4.6, up: 1.7, houses: 1 }, { x: 962, z: 812, yaw: .1, len: 36, w: 6, y: 4.6, up: 1.5 }, { x: 742, z: 813, yaw: .38, len: 36, w: 6, y: 4.6, up: 1.5 }];
  CL.BRIDGE = CL.BRIDGES[0];
  /* where the land ends. The sea lies east of this line */
  CL.COAST = [[3600, -5400], [2700, -2900], [1960, -1720], [1600, -1180], [1420, -760], [1330, -470], [1236, -260], [1196, -120], [1204, 40], [1236, 190], [1268, 330], [1290, 430], [1286, 520], [1210, 560], [1140, 590], [1114, 640], [1112, 720], [1112, 800], [1150, 890], [1176, 1010], [1120, 1140], [1000, 1260], [880, 1370], [760, 1500], [640, 1700], [470, 2150], [320, 2900], [100, 5400]];

  function smoothLine(p) {           // Catmull-Rom so roads and rivers never kink
    var o = []; for (var i = 0; i < p.length - 1; i++) { var a = p[i - 1] || p[i], b = p[i], c = p[i + 1], d = p[i + 2] || c;
      for (var k = 0; k < 6; k++) { var t = k / 6, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(function (n) { return .5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t2 + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t3); })); } }
    o.push(p[p.length - 1]); return o;
  }
  CL.smoothLine = smoothLine;
  function segD(x, z, a, b) { var dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)); dx = x - a[0] - dx * t; dz = z - a[1] - dz * t; return Math.sqrt(dx * dx + dz * dz); }
  function box(L) { var b = [1e9, 1e9, -1e9, -1e9]; L.forEach(function (p) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); }); return b; }
  function lineD(L) { var B = box(L); return function (x, z, m) { var d = m == null ? 1e9 : m; if (B[0] - x > d || x - B[2] > d || B[1] - z > d || z - B[3] > d) return d; for (var i = 0; i < L.length - 1; i++) { var a = L[i], b = L[i + 1]; if (Math.min(a[0], b[0]) - x > d || x - Math.max(a[0], b[0]) > d || Math.min(a[1], b[1]) - z > d || z - Math.max(a[1], b[1]) > d) continue; var q = segD(x, z, a, b); if (q < d) d = q; } return d; }; }
  CL.lineD = lineD;
  /* the three race courses: no tree, rock or bush grows on them */
  var L0 = PL.lists, SX = L0.x + 47, SZ = L0.z - 13;
  CL.TRACKS = { crown: [[SX, SZ], [800, 384], [888, 384], [879, 440], [930, 436], [990, 376], [1090, 410], [1000, 330], [930, 270], [820, 300], [700, 320], [600, 350], [528, 400], [592, 452], [660, 454], [722, 452], [754, 420], [SX, SZ]],
    barley: [[94, 1205], [150, 1160], [214, 1080], [236, 1020], [243.6, 997], [246, 977], [250, 930], [262, 880], [250, 930], [246, 977], [243.6, 997], [236, 1020], [214, 1080], [150, 1160], [94, 1205]],
    snow: [[-235, -1108], [-170, -1160], [-40, -1196], [100, -1226], [190, -1262], [110, -1200], [40, -1121], [-60, -1140], [-150, -1132], [-174, -1155], [-235, -1108]] };
  var tk = Object.keys(CL.TRACKS).map(function (k) { return lineD(CL.TRACKS[k]); }); CL.trackD = function (x, z) { var d = 40; for (var i = 0; i < tk.length; i++) d = Math.min(d, tk[i](x, z, d)); return d; };
  CL.roadLines = CL.ROADS.map(smoothLine); CL.riverLine = smoothLine(CL.RIVER); CL.coastLine = smoothLine(CL.COAST);
  var rds = CL.roadLines.map(lineD), cd = lineD(CL.coastLine); CL.riverD = lineD(CL.riverLine);
  CL.roadD = function (x, z) { var d = 1e9; for (var i = 0; i < rds.length; i++) d = Math.min(d, rds[i](x, z, d)); return d; };
  /* metres to the shore: positive on land, negative out at sea */
  CL.inland = function (x, z) { var L = CL.coastLine, s = false; for (var i = 0, j = L.length - 1; i < L.length; j = i++) { if (!j || i === 0) continue; var a = L[j], b = L[i]; if ((a[1] > z) !== (b[1] > z) && x > (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) s = !s; } return cd(x, z) * (s ? -1 : 1); };
  var ss = CL.ss = function (a, b, x) { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
  CL.dist = function (x, z, p) { return Math.hypot(x - p.x, z - p.z); };
  /* the four countries around the heartland. The same sums are repeated in GLSL (land.js), so keep them simple */
  function wob(x, z) { return Math.sin(x * .0131 + 1.7) * Math.cos(z * .0117 - .6) * 34 + Math.sin(x * .041 + z * .033) * 9; }
  CL.wob = wob;
  CL.biome = function (x, z) {
    var w = wob(x, z); return [ss(-800, -985, z + w), 1 - ss(330, 470, Math.hypot(x + 1105, (z - 40) * .72) + w), (1 - ss(250, 420, Math.hypot(x - 60, z - 1235) + w)), 1 - ss(230, 430, Math.hypot(x + 900, z - 1010) + w)];
  };

  /* ================================================================ Highcrown, the capital */
  var C = PL.city, CT = CL.CITY = { x: C.x, z: C.z };
  function L(p) { return p.map(function (q) { return [C.x + q[0], C.z + q[1]]; }); }
  CT.hill = { x: C.x - 105, z: C.z - 118, top: 47, foot: 118, up: 21 };
  /* the ring of the wall, clockwise from the north gate. 1 = gate after this point's tower, 2 = river passes under */
  CT.gates = [{ id: 'north', x: C.x + 30, z: C.z - 229, yaw: PI(1) }, { id: 'sea', x: C.x + 226, z: C.z + 10, yaw: PI(.5) }, { id: 'south', x: C.x + 12, z: C.z + 236, yaw: 0 }, { id: 'west', x: C.x - 233, z: C.z - 10, yaw: PI(-.5) }];
  function PI(k) { return Math.PI * k; }
  CT.walls = [ // each run between two gates or water gates; towers stand on every point
    L([[42, -228], [112, -206], [178, -156], [214, -84], [225, -2]]), L([[226, 22], [220, 74], [214, 112]]), L([[204, 162], [176, 196], [112, 224], [24, 236]]),
    L([[0, 236], [-92, 224], [-164, 192], [-196, 178]]), L([[-222, 134], [-232, 74], [-233, 2]]), L([[-233, -22], [-226, -86], [-200, -142], [-152, -188], [-72, -220], [18, -229]])];
  CT.water = [[C.x + 209, C.z + 137, Math.PI / 2 - .15], [C.x - 209, C.z + 156, Math.PI / 2 + .42]];
  var S = CT.streets = [];
  function st(name, w, pts, keep) { S.push({ name: name, w: w, p: smoothLine(L(pts)), bare: keep }); }
  st('Kingsway', 9.5, [[-236, -10], [-150, -2], [-70, 6], [-14, 0]]); st('Northgate', 8.5, [[30, -232], [38, -150], [26, -80], [14, -26]]); st('Harbour Street', 8.5, [[34, -4], [90, 8], [160, 6], [230, 10]]); st('Bridge Street', 8.5, [[6, 24], [2, 50], [0, 82]]); st('Southgate', 8.5, [[0, 118], [2, 160], [12, 240]]);
  st('Castle Rise', 8, [[-46, 2], [-44, -36], [-54, -66], [-72, -86]], 1);
  st('Weavers\' Row', 5.5, [[-70, 6], [-62, 44], [-20, 60], [34, 62], [78, 44], [90, 8]]); st('Cathedral Close', 6, [[90, 8], [66, -40], [26, -62]]); st('Candle Row', 5, [[26, -80], [62, -112], [118, -112], [150, -70], [146, -20], [160, 6]]);
  st('North Quay', 6, [[-196, 118], [-108, 90], [-60, 82], [0, 79], [60, 80], [112, 92], [200, 108]]); st('South Quay', 6, [[-190, 172], [-104, 137], [-50, 124], [0, 121], [54, 122], [108, 138], [196, 164]]);
  st('Wall Street North', 4.6, [[38, -208], [104, -188], [162, -142], [196, -78], [207, 0], [202, 70]]); st('Wall Street West', 4.6, [[-214, -4], [-214, 66], [-204, 112]]); st('Wall Street South', 4.6, [[182, 172], [108, 204], [14, 216], [-88, 204], [-164, 172]]);
  st('Smiths\' Lane', 4.6, [[-150, -2], [-146, 40], [-112, 88]]); st('Tanners\' Lane', 4.6, [[-104, 2], [-100, 44], [-62, 44]]); st('Fishmarket', 4.6, [[128, 8], [132, 50], [112, 90]]); st('Chandlers\' Lane', 4.6, [[90, 8], [100, 46], [78, 80]]);
  st('Glovers\' Lane', 4.4, [[38, -150], [90, -152], [140, -158]]); st('Old Postern', 4.4, [[38, -150], [-10, -164], [-42, -204]]); st('Foxglove Steps', 4.4, [[150, -70], [198, -72]]); st('Bell Lane', 4.4, [[26, -80], [-10, -94], [-14, -130], [38, -150]]);
  st('Dyers\' Lane', 4.4, [[2, 160], [56, 168], [110, 172], [150, 190]]); st('Potters\' Lane', 4.4, [[2, 160], [-54, 164], [-112, 172], [-150, 178]]); st('Westwall Lane', 4.4, [[-150, -2], [-176, -46], [-208, -84]]);
  CT.squares = [{ x: C.x + 10, z: C.z - 4, r: 31 }, { x: C.x + 62, z: C.z - 62, r: 18 }, { x: C.x, z: C.z + 128, r: 9 }, { x: C.x - 218, z: C.z - 10, r: 9 }, { x: C.x + 32, z: C.z - 216, r: 9 }, { x: C.x + 212, z: C.z + 10, r: 10 }, { x: C.x + 12, z: C.z + 222, r: 9 }];
  CT.cathedral = { x: C.x + 104, z: C.z - 70, yaw: -Math.PI / 2 - .12 };          // the west front looks down on its own square
  CT.quay = { x: C.x + 250, z0: C.z - 100, z1: C.z + 96 };                          // the wharf outside the Sea Gate
  var sd = S.map(function (s) { return lineD(s.p); });
  CT.streetD = function (x, z) { var d = 1e9; if (Math.hypot(x - C.x, z - C.z) > 262) return d; for (var i = 0; i < S.length; i++) d = Math.min(d, sd[i](x, z, d + S[i].w / 2) - S[i].w / 2); for (i = 0; i < CT.squares.length; i++) d = Math.min(d, Math.hypot(x - CT.squares[i].x, z - CT.squares[i].z) - CT.squares[i].r); return d; };
  /* which side of the wall */
  var ring = []; CT.walls.forEach(function (w) { ring = ring.concat(w); });
  CT.inside = function (x, z) { var s = false; for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) { var a = ring[i], b = ring[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) s = !s; } return s; };
  var wd = CT.walls.map(lineD); CT.wallD = function (x, z) { var d = 1e9; for (var i = 0; i < wd.length; i++) d = Math.min(d, wd[i](x, z, d)); return d; };
  /* level of the ground in the city: falls to the harbour, dips to the river, climbs to the crown */
  CT.level = function (x, z) {
    var h = 10.5 - 6 * ss(-40, 215, x - C.x), rv = CL.riverD(x, z); h = h + (4.5 - h) * (1 - ss(18, 74, rv)); var q = CT.hill, d = Math.hypot(x - q.x, z - q.z); return h + q.up * (1 - ss(q.top, q.foot, d)) + (1 - ss(q.top, q.foot, d)) * (10.5 - h);
  };
})();
