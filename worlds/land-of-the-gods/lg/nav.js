/* =====================================================================================
   THE LAND OF THE GODS · navigation. Real routes for the minimap.

   Two grids, both searched with A*:
     coarse  10 m cells over the whole realm (3.2 km): roads are cheap, open land costs 1,
             steep slopes and water (swimming) cost more, the edge of the world is closed.
             Built once in small time slices so it never causes a hitch.
     fine    2 m cells in a 220 m window around the player: every wall, building, gate pillar
             and tree trunk the player can collide with is blocked, so a route leads through
             the palace gate and round the temple walls instead of through them.
   LG.Nav.route(from, to) returns {pts:[[x,z]...], len} = fine path near the player joined to
   the coarse path beyond it. LG.Nav.Guide keeps a live route to the objective, trims it as the
   player walks, and re-plans when the player strays from it or the objective moves.
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG;
  var Nav = LG.Nav = {};

  /* ---------------------------------------------------------------- binary heap on f-scores */
  function Heap(cap) { this.k = new Int32Array(cap); this.f = new Float32Array(cap); this.n = 0; }
  Heap.prototype.push = function (key, f) {
    var i = this.n++, k = this.k, ff = this.f;
    if (i >= k.length) { var k2 = new Int32Array(k.length * 2), f2 = new Float32Array(k.length * 2); k2.set(k); f2.set(ff); this.k = k = k2; this.f = ff = f2; }
    while (i > 0) { var p = (i - 1) >> 1; if (ff[p] <= f) break; k[i] = k[p]; ff[i] = ff[p]; i = p; }
    k[i] = key; ff[i] = f;
  };
  Heap.prototype.pop = function () {
    var k = this.k, ff = this.f, top = k[0], n = --this.n, lk = k[n], lf = ff[n], i = 0;
    while (true) { var l = i * 2 + 1; if (l >= n) break; var r = l + 1, c = r < n && ff[r] < ff[l] ? r : l; if (ff[c] >= lf) break; k[i] = k[c]; ff[i] = ff[c]; i = c; }
    k[i] = lk; ff[i] = lf; return top;
  };

  /* A* on a grid of N x N cells with per-cell cost (0 = blocked). 8-connected, no corner cutting.
     Returns the list of cell indices from start to goal, or null. */
  var DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1], DL = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];
  function astar(N, cost, s, goal, hw, maxIt) {
    var size = N * N, g = new Float32Array(size), came = new Int32Array(size), closed = new Uint8Array(size);
    g.fill(1e30); came.fill(-1);
    var gx = goal % N, gz = (goal / N) | 0, h = new Heap(1024), it = 0;
    function H(i) { var dx = Math.abs(i % N - gx), dz = Math.abs(((i / N) | 0) - gz); return hw * (Math.max(dx, dz) + 0.4142 * Math.min(dx, dz)); }
    g[s] = 0; h.push(s, H(s));
    while (h.n) {
      var c = h.pop(); if (closed[c]) continue; closed[c] = 1;
      if (c === goal) break;
      if (++it > maxIt) return null;
      var cx = c % N, cz = (c / N) | 0, cc = cost[c];
      for (var d = 0; d < 8; d++) {
        var nx = cx + DX[d], nz = cz + DZ[d]; if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
        var n = nz * N + nx, nc = cost[n]; if (!nc || closed[n]) continue;
        if (d >= 4 && (!cost[cz * N + nx] || !cost[nz * N + cx])) continue;    // no squeezing diagonally past a corner
        var ng = g[c] + DL[d] * (cc + nc) * 0.5;
        if (ng < g[n]) { g[n] = ng; came[n] = c; h.push(n, ng + H(n)); }
      }
    }
    if (came[goal] < 0 && goal !== s) return null;
    var path = [goal]; while (path[path.length - 1] !== s) path.push(came[path[path.length - 1]]);
    return path.reverse();
  }
  function nearestOpen(N, cost, i, R) {
    if (cost[i]) return i;
    var cx = i % N, cz = (i / N) | 0, best = -1, bd = 1e9;
    for (var r = 1; r <= R && best < 0; r++) for (var dz = -r; dz <= r; dz++) for (var dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      var x = cx + dx, z = cz + dz; if (x < 0 || z < 0 || x >= N || z >= N) continue;
      var j = z * N + x; if (cost[j] && dx * dx + dz * dz < bd) { bd = dx * dx + dz * dz; best = j; }
    }
    return best;
  }

  /* ---------------------------------------------------------------- the coarse grid (whole realm) */
  var CC = 10, CN = 0, C0 = 0, coarse = null, coarseReady = false, coarseRow = 0;
  function coarseInit() {
    C0 = -LG.HALF; CN = Math.ceil(LG.HALF * 2 / CC); coarse = new Float32Array(CN * CN); coarseRow = 0;
  }
  function coarseCellCost(x, z) {
    var B = LG.BOUND - 8; if (Math.abs(x) > B || Math.abs(z) > B) return 0;
    var h = LG.height(x, z), w = LG.water(x, z);
    var sx = LG.height(x + 5, z) - LG.height(x - 5, z), sz = LG.height(x, z + 5) - LG.height(x, z - 5), slope = Math.sqrt(sx * sx + sz * sz) / 10;
    var c = 1 + Math.max(0, slope - 0.35) * 6;
    if (w > -999 && w - h > 1.2) c += h < LG.SEA - 6 ? 14 : 3.5;               // swimming; the open sea is a last resort
    return Math.min(c, 30);
  }
  /* time-sliced build: call every frame until it returns true */
  Nav.buildStep = function (budgetMs) {
    stepFine(1.5);
    if (coarseReady) return true;
    if (!coarse) coarseInit();
    var t0 = performance.now();
    while (coarseRow < CN && performance.now() - t0 < budgetMs) {
      var z = C0 + (coarseRow + 0.5) * CC;
      for (var i = 0; i < CN; i++) coarse[coarseRow * CN + i] = coarseCellCost(C0 + (i + 0.5) * CC, z);
      coarseRow++;
    }
    if (coarseRow < CN) return false;
    // roads: walk every road and make the cells along it cheap
    LG.ROADS.forEach(function (rd) {
      for (var k = 0; k < rd.length - 1; k++) {
        var a = rd[k], b = rd[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 3);
        for (var j = 0; j <= n; j++) {
          var x = a[0] + (b[0] - a[0]) * j / n, z = a[1] + (b[1] - a[1]) * j / n, ci = Math.floor((x - C0) / CC), cj = Math.floor((z - C0) / CC);
          if (ci < 0 || cj < 0 || ci >= CN || cj >= CN) continue;
          var q = cj * CN + ci; if (coarse[q]) coarse[q] = Math.min(coarse[q], 0.72);
        }
      }
    });
    // buildings make a cell dearer (the fine grid near the player decides exactly where the doors are)
    LG.colliders.forEach(function (c) {
      var r = c.r || Math.max(c.hw, c.hd), ci = Math.floor((c.x - C0) / CC), cj = Math.floor((c.z - C0) / CC), R = Math.ceil(r / CC);
      for (var dj = -R; dj <= R; dj++) for (var di = -R; di <= R; di++) {
        var x = ci + di, z = cj + dj; if (x < 0 || z < 0 || x >= CN || z >= CN) continue;
        var q = z * CN + x; if (coarse[q] && coarse[q] > 0.72) coarse[q] = Math.min(30, coarse[q] + 1.5);
      }
    });
    coarseReady = true; return true;
  };
  Nav.ready = function () { return coarseReady; };

  /* ---------------------------------------------------------------- the fine grid (around the player) */
  var FC = 2, FN = 110, fine = null, fx0 = 0, fz0 = 0, fineAt = null, PAD = 0.55;
  // the window is rebuilt a few rows per frame in the background when the player has moved on; the old one serves meanwhile
  var pend = null;
  function startFine(cx, cz) {
    var x0 = Math.round(cx / FC) * FC - FN * FC / 2, z0 = Math.round(cz / FC) * FC - FN * FC / 2;
    pend = { buf: new Float32Array(FN * FN), x0: x0, z0: z0, row: 0, at: [cx, cz] };
  }
  function stepFine(budget) {
    if (!pend) return;
    var t0 = performance.now(), P = pend, B = LG.BOUND - 2, i, j;
    while (P.row < FN && performance.now() - t0 < budget) {
      j = P.row++; var z = P.z0 + (j + 0.5) * FC;
      for (i = 0; i < FN; i++) {
        var x = P.x0 + (i + 0.5) * FC;
        if (Math.abs(x) > B || Math.abs(z) > B) { P.buf[j * FN + i] = 0; continue; }
        var h = LG.height(x, z), w = LG.water(x, z);
        P.buf[j * FN + i] = 1 + (w > -999 && w - h > 1.2 ? 3 : 0);
      }
    }
    if (P.row < FN) return;
    var buf = P.buf, fx = P.x0, fz = P.z0, x1 = fx + FN * FC, z1 = fz + FN * FC;
    // roads: walk each road segment through the window and mark the cells within 4 m as cheap
    LG.ROADS.forEach(function (rd) {
      for (var k = 0; k < rd.length - 1; k++) {
        var a = rd[k], b = rd[k + 1];
        if (Math.max(a[0], b[0]) < fx - 6 || Math.min(a[0], b[0]) > x1 + 6 || Math.max(a[1], b[1]) < fz - 6 || Math.min(a[1], b[1]) > z1 + 6) continue;
        var L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 1.5);
        for (var q = 0; q <= n; q++) {
          var rx = a[0] + (b[0] - a[0]) * q / n, rz = a[1] + (b[1] - a[1]) * q / n;
          if (rx < fx - 6 || rx > x1 + 6 || rz < fz - 6 || rz > z1 + 6) continue;
          for (var dj = -2; dj <= 2; dj++) for (var di = -2; di <= 2; di++) {
            var ci = Math.floor((rx - fx) / FC) + di, cj = Math.floor((rz - fz) / FC) + dj; if (ci < 0 || cj < 0 || ci >= FN || cj >= FN) continue;
            var ex = fx + (ci + 0.5) * FC - rx, ez = fz + (cj + 0.5) * FC - rz; if (ex * ex + ez * ez < 16 && buf[cj * FN + ci] === 1) buf[cj * FN + ci] = 0.8;
          }
        }
      }
    });
    // walls, buildings, pillars: blocked (grown by the player's radius)
    var cols = LG.colliders;
    for (var k = 0; k < cols.length; k++) {
      var c = cols[k], r = c.r ? c.r : Math.hypot(c.hw, c.hd);
      if (c.door && !c.door.locked) continue;                 // doors open as you walk up
      if (c.deck) continue;                                   // temple platforms: the steps lead up
      if (c.lvl) continue;                                    // upper storeys and cellars: the route runs on the main level
      if (c.x + r < fx || c.x - r > x1 || c.z + r < fz || c.z - r > z1) continue;
      var i0 = Math.max(0, Math.floor((c.x - r - PAD - fx) / FC)), i1 = Math.min(FN - 1, Math.floor((c.x + r + PAD - fx) / FC));
      var j0 = Math.max(0, Math.floor((c.z - r - PAD - fz) / FC)), j1 = Math.min(FN - 1, Math.floor((c.z + r + PAD - fz) / FC));
      for (j = j0; j <= j1; j++) for (i = i0; i <= i1; i++) {
        var cx = fx + (i + 0.5) * FC - c.x, cz = fz + (j + 0.5) * FC - c.z;
        if (c.r) { if (cx * cx + cz * cz < (c.r + PAD * 0.5) * (c.r + PAD * 0.5)) buf[j * FN + i] = 0; continue; }
        var lx = cx * c.c - cz * c.s, lz = cx * c.s + cz * c.c;
        if (Math.abs(lx) < c.hw + PAD * 0.5 && Math.abs(lz) < c.hd + PAD * 0.5) buf[j * FN + i] = 0;
      }
    }
    // big tree trunks (banyans) block too
    var T = LG.treeSpots && LG.treeSpots.banyan;
    if (T) for (k = 0; k < T.length; k++) {
      var p = T[k]; if (p[0] < fx || p[0] > x1 || p[2] < fz || p[2] > z1) continue;
      var ti = Math.floor((p[0] - fx) / FC), tj = Math.floor((p[2] - fz) / FC); if (ti >= 0 && tj >= 0 && ti < FN && tj < FN) buf[tj * FN + ti] = 0;
    }
    fine = buf; fx0 = fx; fz0 = fz; fineAt = P.at; pend = null;
  }
  function fineIdx(x, z) { var i = Math.floor((x - fx0) / FC), j = Math.floor((z - fz0) / FC); return i < 0 || j < 0 || i >= FN || j >= FN ? -1 : j * FN + i; }
  function fineOpen(x, z) { var q = fineIdx(x, z); return q >= 0 && fine[q] > 0; }
  /* straight walk between two points over open, non-water fine cells */
  function fineLOS(a, b) {
    var L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / (FC * 0.5));
    for (var k = 1; k < n; k++) { var x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n, q = fineIdx(x, z); if (q < 0 || !fine[q] || fine[q] > 1.5) return false; }
    return true;
  }
  /* pull the string: drop every point the path can skip without touching a wall */
  function smooth(pts) {
    if (pts.length < 3) return pts;
    var out = [pts[0]], i = 0;
    while (i < pts.length - 1) {
      var j = pts.length - 1;
      while (j > i + 1 && !fineLOS(pts[i], pts[j])) j--;
      out.push(pts[j]); i = j;
    }
    return out;
  }
  function simplify(pts, eps) {   // Ramer-Douglas-Peucker
    if (pts.length < 3) return pts;
    var a = pts[0], b = pts[pts.length - 1], vx = b[0] - a[0], vz = b[1] - a[1], L = Math.hypot(vx, vz) || 1, best = -1, bd = 0;
    for (var i = 1; i < pts.length - 1; i++) { var d = Math.abs((pts[i][0] - a[0]) * vz - (pts[i][1] - a[1]) * vx) / L; if (d > bd) { bd = d; best = i; } }
    if (bd < eps) return [a, b];
    return simplify(pts.slice(0, best + 1), eps).slice(0, -1).concat(simplify(pts.slice(best), eps));
  }
  function lenOf(pts) { var L = 0; for (var i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; }

  function finePath(a, b) {
    var s = fineIdx(a[0], a[1]), g = fineIdx(b[0], b[1]); if (s < 0 || g < 0) return null;
    s = nearestOpen(FN, fine, s, 4); g = nearestOpen(FN, fine, g, 8); if (s < 0 || g < 0) return null;
    var p = astar(FN, fine, s, g, 0.9, 40000); if (!p) return null;
    var pts = p.map(function (q) { return [fx0 + (q % FN + 0.5) * FC, fz0 + (((q / FN) | 0) + 0.5) * FC]; });
    pts[0] = [a[0], a[1]];
    if (fineOpen(b[0], b[1])) pts[pts.length - 1] = [b[0], b[1]];
    return smooth(pts);
  }
  function coarsePath(a, b) {
    if (!coarseReady) return null;
    var ci = function (x, z) { var i = Math.floor((x - C0) / CC), j = Math.floor((z - C0) / CC); return Math.max(0, Math.min(CN - 1, j)) * CN + Math.max(0, Math.min(CN - 1, i)); };
    var s = nearestOpen(CN, coarse, ci(a[0], a[1]), 6), g = nearestOpen(CN, coarse, ci(b[0], b[1]), 6); if (s < 0 || g < 0) return null;
    var p = astar(CN, coarse, s, g, 0.75, 200000); if (!p) return null;
    var pts = p.map(function (q) { return [C0 + (q % CN + 0.5) * CC, C0 + (((q / CN) | 0) + 0.5) * CC]; });
    pts[pts.length - 1] = [b[0], b[1]];
    return simplify(pts, 3);
  }

  /* a route from a to b ([x,z]): exact near the player, coarse beyond */
  Nav.route = function (a, b) {
    var t0 = performance.now();
    if (!fineAt) { startFine(a[0], a[1]); stepFine(1e9); Nav.fineMs = performance.now() - t0; }        // first time only: build it now
    else if (!pend && Math.hypot(a[0] - fineAt[0], a[1] - fineAt[1]) > 25) startFine(a[0], a[1]);   // then in the background
    var half = FN * FC / 2 - 12, inWin = function (p) { return Math.abs(p[0] - (fx0 + FN * FC / 2)) < half && Math.abs(p[1] - (fz0 + FN * FC / 2)) < half; }, pts;
    if (inWin(b)) pts = finePath(a, b);
    if (!pts) {
      var cp = coarsePath(a, b);
      if (cp && cp.length < 2) cp = null;               // start and goal in one coarse cell: go straight
      if (cp) {
        // hand over from the fine grid to the coarse path where the coarse path leaves the window
        var k = 1; while (k < cp.length - 1 && inWin(cp[k])) k++;
        var exit = cp[Math.max(1, k - 1)]; if (!inWin(exit)) exit = cp[Math.min(k, cp.length - 1)];
        var fp = inWin(exit) ? finePath(a, exit) : null;
        pts = fp ? fp.concat(cp.slice(Math.max(1, k - 1) + 1)) : [[a[0], a[1]]].concat(cp.slice(1));
      }
    }
    if (!pts) pts = [[a[0], a[1]], [b[0], b[1]]];
    Nav.lastMs = performance.now() - t0;
    return { pts: pts, len: lenOf(pts) };
  };

  /* ---------------------------------------------------------------- live guidance to an objective */
  Nav.Guide = function () {
    var g = { route: null, goal: null, dist: 0, replans: 0, t: 0 };
    function distToRoute(x, z) {
      var P = g.route.pts, best = 1e9, bi = 0;
      for (var i = 0; i < P.length - 1; i++) {
        var a = P[i], b = P[i + 1], vx = b[0] - a[0], vz = b[1] - a[1], l2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / l2));
        var d = Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t); if (d < best) { best = d; bi = i; }
      }
      return [best, bi];
    }
    g.plan = function (x, z) { g.route = Nav.route([x, z], g.goal); g.replans++; g.t = 0; };
    g.update = function (dt, x, z, goal) {
      if (!goal) { g.route = null; g.goal = null; return null; }
      var moved = !g.goal || Math.hypot(goal.x - g.goal[0], goal.z - g.goal[1]) > 2;
      g.strayed = false;
      if (moved) { g.goal = [goal.x, goal.z]; g.plan(x, z); return g.route; }
      g.t += dt;
      var dr = distToRoute(x, z);
      if (dr[0] > 9 || (g.t > 4 && dr[0] > 3)) { g.strayed = true; g.plan(x, z); return g.route; }    // strayed: find a new way
      if (g.t > 8) { g.plan(x, z); return g.route; }                                      // refresh (the fine window follows the player)
      // walk along: drop the points already passed, start the route at the player
      var P = g.route.pts; if (dr[1] > 0) P.splice(0, dr[1]);
      P[0] = [x, z]; g.route.len = lenOf(P);
      return g.route;
    };
    return g;
  };
})();
