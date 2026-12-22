/* OASIS.Kit.CityLife: a living economy under a 3D city.
 * The streets and blocks you already have are copied once onto a small tile map, a city simulation runs on it
 * (homes, jobs, trips, crime, pollution, land value, services, fires, power cuts), and the 3D city asks it what
 * is going on at any spot. It has no graphics, so it needs no THREE.
 * Needs lib/city-sim/city-sim.js (MIT, Adrian Eyre) loaded first.
 *
 *   var life = K.CityLife({
 *     center: [0, 0], size: 1200,        // the square of the world to cover, in metres
 *     tile: 24,                          // metres per tile, a third of a block or less is best; 52 tiles across at most (116 with fine: true, about 3 times the work)
 *     at: function (x, z, half) {        // what stands on the tile centred at x, z (half = half a tile)
 *       return 'road' | 'home' | 'tower' | 'shop' | 'office' | 'industry' | 'park' | 'water' | null; },
 *                                       // or {kind: 'tower', level: 1..3} to say how big the building is
 *     services: [{kind: 'policeStation', x: 40, z: -90}],   // real ones you have; left out, it places its own
 *     seed: 7, day: 6                    // day = real seconds per city day (30 days make a month)
 *   });
 *   life.update(dt);                     // every frame; it works in small steps
 *   life.at(x, z)          -> {kind, level, value, happy, crime, pollution, noise, police, jam, power, water, fire, closed}   all 0..1
 *   life.crowd(x, z, hour) -> 0..1 how many people should be on this pavement now
 *   life.cars(x, z, hour)  -> 0..1 how full this road should be now
 *   life.lit(x, z, hour)   -> 0..1 share of windows lit; 0 in a power cut
 *   life.on('fire' | 'fireOut' | 'outage' | 'powerBack' | 'crime' | 'news' | 'month', function (e) {})   e = {x, z, text, ...}
 *   life.start('fire' | 'outage');       life.stats();        life.services
 *   life.repair();                       // ends a power cut at once: a mission for the player
 * Code: OASIS. */
(function () {
  'use strict';
  var O = window.OASIS = window.OASIS || {}, K = O.Kit = O.Kit || {}, GAP = 6;
  var ZONE = { home: [1, 0], tower: [1, 1], shop: [2, 0], office: [2, 1], industry: [3, 1] };
  var NEEDS = [['policeStation', 13], ['fireStation', 13], ['hospital', 20], ['school', 15]];
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function bump(h, at, w) { var d = Math.abs(((h - at) % 24 + 36) % 24 - 12); return Math.exp(-d * d / (2 * w * w)); }

  K.CityLife = function (o) {
    var C = window.CITYSIM; if (!C) throw new Error('CityLife: load lib/city-sim/city-sim.js first');
    var size = o.size || 1200, tile = o.tile || size / 52, inner = Math.ceil(size / tile), most = o.fine ? 116 : 52;
    if (inner > most) { inner = most; tile = size / inner; }
    var N = inner + GAP * 2 <= 64 ? 64 : 128, off = (N - inner) >> 1, c = o.center || [0, 0], x0 = c[0] - inner * tile / 2, z0 = c[1] - inner * tile / 2, day = o.day || 6;
    var w = C.foundCity({ seed: o.seed || 1, size: N, mode: C.GameMode.Sandbox, options: { disasters: false, monster: false } }), n = N * N, i, a, b, k;
    var kinds = new Array(n), sizes = {}, subs = {}, rnd = (function (s) { return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })((o.seed || 1) * 7919);

    // The ground is flat and dry. Pipes and cables run under every tile, so any layout of streets is served.
    w.terrain.fill(0); w.elevation.fill(2); w.waterPipe.fill(1); w.powerCable.fill(1);
    function wx(i) { return x0 + (i % N - off + .5) * tile; } function wz(i) { return z0 + (Math.floor(i / N) - off + .5) * tile; }
    function idx(x, z) { var a = Math.floor((x - x0) / tile), b = Math.floor((z - z0) / tile); return a < 0 || b < 0 || a >= inner || b >= inner ? -1 : (b + off) * N + a + off; }
    for (b = 0; b < inner; b++) for (a = 0; a < inner; a++) {
      i = (b + off) * N + a + off; k = o.at(wx(i), wz(i), tile / 2) || null; if (k && k.kind) { sizes[i] = k.level || 0; k = k.kind; } kinds[i] = k;
      if (k === 'road') w.road[i] = 1; else if (k === 'water') { w.terrain[i] = 1; w.elevation[i] = 0; } else if (k === 'park') w.terrain[i] = 2;
      else if (ZONE[k]) { w.zone[i] = ZONE[k][0]; w.density[i] = ZONE[k][1]; }
    }
    var sim = new C.Simulation(w), services = [];
    function place(kind, x, y) { try { sim.execute({ type: 'placeBuilding', kind: kind, at: { x: x, y: y } }); return true; } catch (e) { return false; } }
    function service(kind, i) { if (!place(kind, i % N, Math.floor(i / N))) return false; services.push({ kind: kind, x: wx(i) + tile / 2, z: wz(i) + tile / 2, tile: i }); return true; }
    // Plants and pumps stand outside the city with plenty to spare; power cuts are local faults, handled in tick().
    var lo = off - GAP; C.PLANT_CAPACITY[C.BuildingKind.FusionReactor] = 1e7; C.WATER_PUMP_TYPES.boreholePump.capacity = 1e7; place('fusionReactor', lo, lo); place('boreholePump', lo + 5, lo);
    (o.services || []).forEach(function (s) { var i = idx(s.x, s.z), r, q; if (i < 0) return; for (r = 0; r < 4; r++) for (q = 0; q < (2 * r + 1) * (2 * r + 1); q++) if (service(s.kind, i + q % (2 * r + 1) - r + (Math.floor(q / (2 * r + 1)) - r) * N)) return; });
    NEEDS.forEach(function (d) {
      if ((o.services || []).some(function (s) { return s.kind === d[0]; })) return;
      for (var y = d[1] / 2 | 0; y < inner + d[1] / 2; y += d[1]) for (var x = d[1] / 2 | 0; x < inner + d[1] / 2; x += d[1]) {
        for (var t = 0; t < 40; t++) { var sx = Math.min(inner - 2, x) + Math.round((rnd() - .5) * Math.sqrt(t) * 1.6), sy = Math.min(inner - 2, y) + Math.round((rnd() - .5) * Math.sqrt(t) * 1.6); if (sx >= 0 && sy >= 0 && sx < inner && sy < inner && ZONE[kinds[(sy + off) * N + sx + off]] && service(d[0], (sy + off) * N + sx + off)) break; }
      }
    });

    // The city already stands, so every block starts built, at the size the 3D city gives it, and keeps that size.
    C.LEVELS.downgradeLandValue.fill(0); C.GROWTH.crimeAbandonThreshold = 36; C.GROWTH.crimeAbandonChancePerMillePerPoint = 1;
    for (i = 0; i < n; i++) if (w.zone[i] && !w.building[i]) { w.building[i] = w.zone[i]; w.lot[i] = i + 1; w.lotSize[i] = w.lotDepth[i] = 1; w.level[i] = sizes[i] || (w.density[i] ? 2 + (rnd() < .5 ? 1 : 0) : 1 + (rnd() < .4 ? 1 : 0)); }
    // Homes and jobs are kept in balance from outside: the rest of the world commutes in and shops here too.
    function hold() { var d = w.demand; d.residential = Math.max(d.residential, 25); d.commercial = Math.max(d.commercial, 25); d.industrial = Math.max(d.industrial, 25); }
    for (i = 0; i < 2 * C.TICKS_PER_MONTH; i++) { hold(); sim.tick(); }

    // Busy and rich are relative: the scale comes from the busiest tenth of this city's own streets and blocks.
    var top = { traffic: 100, value: 100 };
    function scale() { var t = [], v = [], i, up = function (a, b) { return a - b; }; for (i = 0; i < n; i++) { if (w.road[i] && w.traffic[i]) t.push(w.traffic[i]); if (w.zone[i]) v.push(w.landValue[i]); } t.sort(up); v.sort(up); top.traffic = Math.max(20, t[Math.floor(t.length * .9)] || 0); top.value = Math.max(40, v[Math.floor(v.length * .97)] || 0); }
    scale();
    var acc = 0, burning = false, dark = null, crimeAt = 0;
    // A power cut covers a ragged patch around a failed substation.
    function isDark(i) { if (!dark) return false; var x = i % N - dark.i % N, y = Math.floor(i / N) - Math.floor(dark.i / N); return Math.hypot(x, y) < dark.r * (1 + .22 * Math.sin(Math.atan2(y, x) * 3 + dark.i)); }
    function emit(t, e) { (subs[t] || []).forEach(function (f) { f(e); }); }
    function near(i, L, r) { var x = i % N, y = Math.floor(i / N), s = 0, m = 0, p, q; for (q = -r; q <= r; q++) for (p = -r; p <= r; p++) { if (x + p < 0 || y + q < 0 || x + p >= N || y + q >= N) continue; var v = L[(y + q) * N + x + p]; if (v > m) m = v; s += v; } return { sum: s, max: m }; }
    function pick(L) { var t = 0, i, r; for (i = 0; i < n; i++) if (w.building[i] && w.building[i] < 4) t += L[i]; r = rnd() * t; for (i = 0; i < n; i++) if (w.building[i] && w.building[i] < 4) { r -= L[i]; if (r <= 0) return i; } return -1; }
    function tick() {
      hold(); var r = sim.tick(), f = -1, i;
      for (i = 0; i < n; i++) if (w.fire[i]) { f = i; break; }
      if (f >= 0 && !burning) emit('fire', { x: wx(f), z: wz(f), text: 'A building is on fire' }); if (f < 0 && burning) emit('fireOut', { text: 'The fire is out' }); burning = f >= 0;
      if (dark && --dark.days <= 0) { dark = null; emit('powerBack', { text: 'Power is back' }); }
      // The simulation only knows how much crime there is; single incidents are drawn from it here.
      if (--crimeAt <= 0) { i = pick(w.crime); if (i >= 0) emit('crime', { x: wx(i), z: wz(i), level: w.crime[i] / 100, police: w.policeCover[i] / 100, text: 'Trouble reported' }); crimeAt = 2 + rnd() * 5; }
      r.notifications.forEach(function (m) { if (/^disaster|^unlock|power|water|unds|ankrupt/.test(m.key)) return; var j = m.tile ? m.tile.y * N + m.tile.x : -1; emit('news', { text: m.message, key: m.key, severity: m.severity, x: j < 0 ? null : wx(j), z: j < 0 ? null : wz(j) }); });
      if (r.monthEnded) { scale(); if (o.disasters !== false && rnd() < .3) C.startDisaster(w, 'fire'); if (o.disasters !== false && rnd() < .1) life.start('outage'); emit('month', life.stats()); }
    }

    var life = {
      sim: sim, world: w, services: services, tile: tile,
      update: function (dt) { acc = Math.min(acc + dt, day * 3); if (acc >= day) { acc -= day; tick(); } },
      skip: function (days) { for (var i = 0; i < days; i++) tick(); },
      index: idx,
      at: function (x, z) {
        var i = idx(x, z); if (i < 0) return null;
        return { kind: kinds[i], level: w.level[i], value: clamp(w.landValue[i] / top.value), happy: w.happiness[i] / 100, crime: w.crime[i] / 100, pollution: w.pollution[i] / 100, noise: w.noise[i] / 100, police: w.policeCover[i] / 100, jam: clamp((near(i, w.traffic, 1).max - 60) / 140), power: !isDark(i), water: !!w.watered[i], fire: near(i, w.fire, 1).max > 0, closed: !!w.zone[i] && (!w.building[i] || w.building[i] === C.BuildingKind.Rubble) };
      },
      crowd: function (x, z, h) {
        var i = idx(x, z); if (i < 0) return 0; if (h === undefined) h = 13; var X = i % N, Y = Math.floor(i / N), s = 0, t = 0, p, q;
        for (q = -2; q <= 2; q++) for (p = -2; p <= 2; p++) { if (X + p < 0 || Y + q < 0 || X + p >= N || Y + q >= N) continue; var j = (Y + q) * N + X + p, B = w.building[j], f = 1 / (1 + p * p + q * q), v = (w.level[j] || 0) * (w.density[j] ? 1 : .5) / 3; t += f;
          if (B === 1) s += f * v * (.12 + .6 * bump(h, 8, 1.2) + .7 * bump(h, 18.5, 2)); else if (B === 2) s += f * v * (.06 + 1.1 * bump(h, 13, 2.6) + 1.2 * bump(h, 19, 2.4)); else if (B === 3) s += f * v * (.5 * bump(h, 7, 1) + .5 * bump(h, 16, 1)); else if (B) s += f * .3 * bump(h, 14, 4); else if (kinds[j] === 'park') s += f * .7 * bump(h, 16, 3.5); }
        return clamp(s / t * 2.2 * (1 - .5 * w.crime[i] / 100 * (h > 21 || h < 5 ? 1 : .2)));
      },
      cars: function (x, z, h) { var i = idx(x, z); if (i < 0) return 0; if (h === undefined) h = 13; var m = Math.min(1.25, near(i, w.traffic, 1).max / top.traffic); return clamp((.18 + .82 * m) * (.16 + .62 * bump(h, 8.3, 1.5) + .4 * bump(h, 13, 3) + .75 * bump(h, 17.8, 2))); },
      lit: function (x, z, h) { var i = idx(x, z); if (i < 0) return 0; if (isDark(i)) return 0; if (h === undefined) h = 21; var B = w.building[i]; return B === 1 ? clamp(.05 + .75 * bump(h, 20.5, 2.4) + .25 * bump(h, 6.8, 1)) : B === 3 ? .35 : clamp(.18 + .5 * bump(h, 18, 3) + .3 * bump(h, 10, 5)); },
      on: function (t, f) { (subs[t] = subs[t] || []).push(f); return function () { subs[t].splice(subs[t].indexOf(f), 1); }; },
      start: function (t) { if (t !== 'outage') return !!C.startDisaster(w, t); if (dark) return false; var all = [], i; for (i = 0; i < n; i++) if (w.zone[i]) all.push(i); if (!all.length) return false; i = all[Math.floor(rnd() * all.length)]; dark = { i: i, r: inner * (.1 + rnd() * .1), days: 12 + Math.floor(rnd() * 14) }; emit('outage', { x: wx(i), z: wz(i), radius: dark.r * tile, text: 'Part of the city has lost power' }); return true; },
      repair: function () { if (dark) dark.days = 0; },
      stats: function () { var s = sim.stats; return { day: w.tick, people: s.population, jobs: s.jobs, happy: s.residentHappiness / 100, homes: s.buildings.residential, shops: s.buildings.commercial, industry: s.buildings.industrial, powerCut: !!dark, rubble: s.buildings.rubble }; }
    };
    return life;
  };
})();
