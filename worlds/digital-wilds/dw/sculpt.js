/* =====================================================================================
   DIGITAL WILDS · sculpt: turns a creature's body parts into ONE organic skin.

   Body plans build animals from simple parts (ellipsoids for torso, head, neck and tail
   segments; tapered cylinders for limbs). Drawn as they are, the joins show. Here every
   soft part becomes a signed distance field, the fields are blended with a smooth minimum
   (so a thigh swells into the hip and a neck flows into the shoulders), and a single
   watertight surface is extracted with surface nets, projected back onto the exact
   surface, shaded with analytic normals and given baked ambient occlusion from the field
   (creases at joints, under the jaw and belly go dark the way real skin does).

   Each skin vertex is skinned to the two nearest parts with a blend weight, so the GPU
   animation in creatures.js bends the joint smoothly instead of tearing it.

   DW.Sculpt.fuse(prims, opts) -> { pos, nrm, ao, own1, own2, w2, idx }
     prims: [{ t:'e', c:[x,y,z], m:[9 rotation], r:[rx,ry,rz] } | { t:'c', a:[..], b:[..], ra, rb }]
     opts:  { res }  cells along the longest side
     A prim with sub:true is CARVED out instead (smooth subtraction, applied after every union): eye sockets,
     nostrils, the hollow behind a jaw. Carvers never own skin vertices.
   ===================================================================================== */
(function () {
  'use strict';
  var DW = window.DW = window.DW || {};

  function smin(a, b, k) { var h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }

  /* ---- primitive distance functions (Inigo Quilez's formulations) */
  function prep(p) {
    if (p.t === 'e') {
      p.rmin = Math.min(p.r[0], p.r[1], p.r[2]); p.rmax = Math.max(p.r[0], p.r[1], p.r[2]);
      p.lo = [p.c[0] - p.rmax, p.c[1] - p.rmax, p.c[2] - p.rmax]; p.hi = [p.c[0] + p.rmax, p.c[1] + p.rmax, p.c[2] + p.rmax];
    } else {
      var ba = [p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]], l2 = ba[0] * ba[0] + ba[1] * ba[1] + ba[2] * ba[2];
      var rr = p.ra - p.rb;
      if (l2 < 1e-8 || l2 - rr * rr <= 1e-6) {   // degenerate: becomes a sphere of the larger radius
        var big = p.ra > p.rb; p.t = 'e'; p.c = big ? p.a.slice() : p.b.slice(); var R = Math.max(p.ra, p.rb); p.r = [R, R, R]; p.m = [1, 0, 0, 0, 1, 0, 0, 0, 1]; return prep(p);
      }
      p.ba = ba; p.l2 = l2; p.rr = rr; p.a2 = l2 - rr * rr; p.il2 = 1 / l2;
      p.rmin = Math.min(p.ra, p.rb); p.rmax = Math.max(p.ra, p.rb);
      p.lo = [Math.min(p.a[0] - p.ra, p.b[0] - p.rb), Math.min(p.a[1] - p.ra, p.b[1] - p.rb), Math.min(p.a[2] - p.ra, p.b[2] - p.rb)];
      p.hi = [Math.max(p.a[0] + p.ra, p.b[0] + p.rb), Math.max(p.a[1] + p.ra, p.b[1] + p.rb), Math.max(p.a[2] + p.ra, p.b[2] + p.rb)];
    }
    return p;
  }
  function dist(p, x, y, z) {
    if (p.t === 'e') {
      var dx = x - p.c[0], dy = y - p.c[1], dz = z - p.c[2], m = p.m;
      // local = R^T * d   (m is column-major 3x3: columns are the ellipsoid's axes)
      var lx = (m[0] * dx + m[1] * dy + m[2] * dz) / p.r[0], ly = (m[3] * dx + m[4] * dy + m[5] * dz) / p.r[1], lz = (m[6] * dx + m[7] * dy + m[8] * dz) / p.r[2];
      var k0 = Math.sqrt(lx * lx + ly * ly + lz * lz);
      var k1 = Math.sqrt(lx * lx / (p.r[0] * p.r[0]) + ly * ly / (p.r[1] * p.r[1]) + lz * lz / (p.r[2] * p.r[2]));
      return k1 < 1e-9 ? -p.rmin : k0 * (k0 - 1) / k1;
    }
    var ba = p.ba, pax = x - p.a[0], pay = y - p.a[1], paz = z - p.a[2];
    var yy = pax * ba[0] + pay * ba[1] + paz * ba[2], zz = yy - p.l2;
    var xvx = pax * p.l2 - ba[0] * yy, xvy = pay * p.l2 - ba[1] * yy, xvz = paz * p.l2 - ba[2] * yy, x2 = xvx * xvx + xvy * xvy + xvz * xvz;
    var y2 = yy * yy * p.l2, z2 = zz * zz * p.l2, k = (p.rr > 0 ? 1 : p.rr < 0 ? -1 : 0) * p.rr * p.rr * x2;
    if ((zz > 0 ? 1 : -1) * p.a2 * z2 > k) return Math.sqrt(x2 + z2) * p.il2 - p.rb;
    if ((yy > 0 ? 1 : -1) * p.a2 * y2 < k) return Math.sqrt(x2 + y2) * p.il2 - p.ra;
    return (Math.sqrt(x2 * p.a2 * p.il2) + yy * p.rr) * p.il2 - p.ra;
  }

  DW.Sculpt = {
    smin: smin,
    fuse: function (prims, opts) {
      opts = opts || {};
      prims.forEach(prep);
      var adds = prims.filter(function (p) { return !p.sub; }), subs = prims.filter(function (p) { return p.sub; });
      // blend radius per part: proportional to its thickness, so small toes stay crisp and big joints flow
      var lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      adds.forEach(function (p) { for (var a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p.lo[a]); hi[a] = Math.max(hi[a], p.hi[a]); } });
      var size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), h = size / (opts.res || 48);
      prims.forEach(function (p) { p.k = p.sub ? Math.max(h * 0.9, p.rmin * 0.45) : Math.max(h * 1.6, Math.min(p.rmin * 0.75, p.rmax * 0.45)); p.m3 = p.k * 1.2; });
      var pad = h * 2 + Math.max.apply(null, prims.map(function (p) { return p.m3; }));
      for (var a = 0; a < 3; a++) { lo[a] -= pad; hi[a] += pad; }
      var nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
      var N = nx * ny * nz, F = new Float32Array(N); F.fill(1e3);
      /* splat every part into the grid, only over its own bounding box (unions first, then the carvers) */
      adds.concat(subs).forEach(function (p) {
        var i0 = Math.max(0, Math.floor((p.lo[0] - p.m3 - lo[0]) / h)), i1 = Math.min(nx - 1, Math.ceil((p.hi[0] + p.m3 - lo[0]) / h));
        var j0 = Math.max(0, Math.floor((p.lo[1] - p.m3 - lo[1]) / h)), j1 = Math.min(ny - 1, Math.ceil((p.hi[1] + p.m3 - lo[1]) / h));
        var k0 = Math.max(0, Math.floor((p.lo[2] - p.m3 - lo[2]) / h)), k1 = Math.min(nz - 1, Math.ceil((p.hi[2] + p.m3 - lo[2]) / h));
        for (var k = k0; k <= k1; k++) for (var j = j0; j <= j1; j++) {
          var base = nx * (j + ny * k), y = lo[1] + j * h, z = lo[2] + k * h;
          for (var i = i0; i <= i1; i++) { var idx = base + i, d = dist(p, lo[0] + i * h, y, z), f = F[idx]; F[idx] = p.sub ? (f > 100 ? f : -smin(-f, d, p.k)) : f > 100 ? d : smin(f, d, p.k); }
        }
      });
      /* exact field (same blend order as the grid) for projection, normals and occlusion */
      function field(x, y, z) {
        var f = 1e3;
        for (var q = 0; q < adds.length; q++) {
          var p = adds[q];
          if (x < p.lo[0] - p.m3 || x > p.hi[0] + p.m3 || y < p.lo[1] - p.m3 || y > p.hi[1] + p.m3 || z < p.lo[2] - p.m3 || z > p.hi[2] + p.m3) continue;
          var d = dist(p, x, y, z); f = f > 100 ? d : smin(f, d, p.k);
        }
        if (f > 100) { f = 1e3; for (q = 0; q < adds.length; q++) f = Math.min(f, dist(adds[q], x, y, z)); }
        for (q = 0; q < subs.length; q++) { p = subs[q]; if (x < p.lo[0] - p.m3 || x > p.hi[0] + p.m3 || y < p.lo[1] - p.m3 || y > p.hi[1] + p.m3 || z < p.lo[2] - p.m3 || z > p.hi[2] + p.m3) continue; f = -smin(-f, dist(p, x, y, z), p.k); }
        return f;
      }
      /* fast trilinear read of the blended grid (used for projection, normals and occlusion) */
      function samp(x, y, z) {
        var fx = (x - lo[0]) / h, fy = (y - lo[1]) / h, fz = (z - lo[2]) / h;
        if (fx < 0) fx = 0; if (fy < 0) fy = 0; if (fz < 0) fz = 0; if (fx > nx - 1.001) fx = nx - 1.001; if (fy > ny - 1.001) fy = ny - 1.001; if (fz > nz - 1.001) fz = nz - 1.001;
        var i = fx | 0, j = fy | 0, k = fz | 0, u = fx - i, v = fy - j, w = fz - k, b = i + nx * (j + ny * k), sy = nx, sz = nx * ny;
        var c00 = F[b] + (F[b + 1] - F[b]) * u, c10 = F[b + sy] + (F[b + sy + 1] - F[b + sy]) * u, c01 = F[b + sz] + (F[b + sz + 1] - F[b + sz]) * u, c11 = F[b + sy + sz] + (F[b + sy + sz + 1] - F[b + sy + sz]) * u;
        var c0 = c00 + (c10 - c00) * v, c1 = c01 + (c11 - c01) * v; return c0 + (c1 - c0) * w;
      }
      function grad(x, y, z, e, out) {
        out[0] = samp(x + e, y, z) - samp(x - e, y, z); out[1] = samp(x, y + e, z) - samp(x, y - e, z); out[2] = samp(x, y, z + e) - samp(x, y, z - e);
        var l = Math.hypot(out[0], out[1], out[2]) || 1; out[0] /= l; out[1] /= l; out[2] /= l; return out;
      }
      /* ---- surface nets */
      var cx = nx - 1, cy = ny - 1, cz = nz - 1, cellV = new Int32Array(cx * cy * cz); cellV.fill(-1);
      var pos = [], v = new Float32Array(8);
      var idx = [], cxy = cx * cy;
      function quad(a, b, c2, d, flip) { if (a < 0 || b < 0 || c2 < 0 || d < 0) return; if (flip) idx.push(a, c2, b, a, d, c2); else idx.push(a, b, c2, a, c2, d); }
      var OFF = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1], CX = [0, 1, 0, 1, 0, 1, 0, 1], CY = [0, 0, 1, 1, 0, 0, 1, 1], CZ = [0, 0, 0, 0, 1, 1, 1, 1];
      var EA = [0, 2, 4, 6, 0, 1, 4, 5, 0, 1, 2, 3], EB = [1, 3, 5, 7, 2, 3, 6, 7, 4, 5, 6, 7], far = h * 1.8;
      for (var k = 0; k < cz; k++) for (var j = 0; j < cy; j++) {
        var rb = nx * (j + ny * k);
        for (var i = 0; i < cx; i++) {
          var b0 = rb + i, f00 = F[b0];
          if (f00 > far || f00 < -far) continue;   // a corner this far from the surface means the whole cell is on one side
          var mask = 0;
          for (var c = 0; c < 8; c++) { v[c] = F[b0 + OFF[c]]; if (v[c] < 0) mask |= 1 << c; }
          if (mask === 0 || mask === 255) continue;
          var sx = 0, sy = 0, sz = 0, cnt = 0;
          for (var e = 0; e < 12; e++) {
            var e0 = EA[e], e1 = EB[e], a0 = v[e0], a1 = v[e1];
            if ((a0 < 0) === (a1 < 0)) continue;
            var t = a0 / (a0 - a1);
            sx += CX[e0] + (CX[e1] - CX[e0]) * t; sy += CY[e0] + (CY[e1] - CY[e0]) * t; sz += CZ[e0] + (CZ[e1] - CZ[e0]) * t; cnt++;
          }
          var ci = i + cx * (j + cy * k); cellV[ci] = pos.length / 3;
          pos.push(lo[0] + (i + sx / cnt) * h, lo[1] + (j + sy / cnt) * h, lo[2] + (k + sz / cnt) * h);
          // faces: one quad per sign-changing grid edge leaving this cell's first corner (its neighbours are already built)
          var in0 = mask & 1;
          if (j > 0 && k > 0 && in0 !== ((mask >> 1) & 1)) quad(cellV[ci - cx - cxy], cellV[ci - cxy], cellV[ci], cellV[ci - cx], in0);
          if (i > 0 && k > 0 && in0 !== ((mask >> 2) & 1)) quad(cellV[ci - 1 - cxy], cellV[ci - 1], cellV[ci], cellV[ci - cxy], in0);
          if (i > 0 && j > 0 && in0 !== ((mask >> 4) & 1)) quad(cellV[ci - 1 - cx], cellV[ci - cx], cellV[ci], cellV[ci - 1], in0);
        }
      }
      /* ---- project onto the true surface, normals, occlusion, skin weights */
      var nv = pos.length / 3, nrm = new Float32Array(nv * 3), ao = new Float32Array(nv), own1 = new Int16Array(nv), own2 = new Int16Array(nv), w2 = new Float32Array(nv), g = [0, 0, 0];
      var typ = 0; adds.forEach(function (p) { typ += p.rmin; }); typ /= adds.length;
      var aoS = Math.max(h * 1.2, typ * 0.28);
      for (var n = 0; n < nv; n++) {
        var x = pos[n * 3], y = pos[n * 3 + 1], z = pos[n * 3 + 2];
        var f = field(x, y, z); grad(x, y, z, h * 0.6, g); x -= g[0] * f; y -= g[1] * f; z -= g[2] * f;   // one exact step onto the true surface
        pos[n * 3] = x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = z;
        grad(x, y, z, h * 0.9, g); nrm[n * 3] = g[0]; nrm[n * 3 + 1] = g[1]; nrm[n * 3 + 2] = g[2];
        var occ = 0, wsum = 0;
        for (var s = 1; s <= 3; s++) { var hs = aoS * s * 1.3, ww = 1 / s; occ += ww * Math.max(0, (hs - samp(x + g[0] * hs, y + g[1] * hs, z + g[2] * hs)) / hs); wsum += ww; }
        ao[n] = Math.max(0, Math.min(1, 1 - 1.35 * occ / wsum));
        var b1 = -1, b2 = -1, d1 = 1e9, d2 = 1e9;
        for (var q = 0; q < prims.length; q++) { var pq = prims[q]; if (pq.sub || x < pq.lo[0] - pq.m3 - h || x > pq.hi[0] + pq.m3 + h || y < pq.lo[1] - pq.m3 - h || y > pq.hi[1] + pq.m3 + h || z < pq.lo[2] - pq.m3 - h || z > pq.hi[2] + pq.m3 + h) continue; var dd = dist(pq, x, y, z); if (dd < d1) { d2 = d1; b2 = b1; d1 = dd; b1 = q; } else if (dd < d2) { d2 = dd; b2 = q; } }
        if (b1 < 0) { for (q = 0; q < prims.length; q++) { if (prims[q].sub) continue; dd = dist(prims[q], x, y, z); if (dd < d1) { d1 = dd; b1 = q; } } }
        own1[n] = b1; own2[n] = b2 < 0 ? b1 : b2;
        var kb = b2 < 0 ? 1 : Math.max(prims[b1].k, prims[b2].k) * 1.3, tt = Math.min(1, (d2 - d1) / kb);
        w2[n] = b2 < 0 ? 0 : 0.5 * (1 - tt * tt * (3 - 2 * tt));
      }
      // keep triangles facing out (compare with the field gradient)
      for (var tI = 0; tI < idx.length; tI += 3) {
        var A = idx[tI], Bv = idx[tI + 1], Cv = idx[tI + 2];
        var ux = pos[Bv * 3] - pos[A * 3], uy = pos[Bv * 3 + 1] - pos[A * 3 + 1], uz = pos[Bv * 3 + 2] - pos[A * 3 + 2];
        var vx = pos[Cv * 3] - pos[A * 3], vy = pos[Cv * 3 + 1] - pos[A * 3 + 1], vz = pos[Cv * 3 + 2] - pos[A * 3 + 2];
        var cxv = uy * vz - uz * vy, cyv = uz * vx - ux * vz, czv = ux * vy - uy * vx;
        var sn = cxv * (nrm[A * 3] + nrm[Bv * 3] + nrm[Cv * 3]) + cyv * (nrm[A * 3 + 1] + nrm[Bv * 3 + 1] + nrm[Cv * 3 + 1]) + czv * (nrm[A * 3 + 2] + nrm[Bv * 3 + 2] + nrm[Cv * 3 + 2]);
        if (sn < 0) { idx[tI + 1] = Cv; idx[tI + 2] = Bv; }
      }
      return { pos: pos, nrm: nrm, ao: ao, own1: own1, own2: own2, w2: w2, idx: idx, field: field, h: h };
    }
  };
})();
