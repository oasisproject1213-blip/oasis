/* =====================================================================================
   NEON CITY · street activities: things to do between jobs.
     DATA SHARDS   28 lost holo-shards hidden on sidewalks, alleys and the square. Walk or drive
                   through one to collect it. Saved; each pays once (idempotent OC keys).
     SPEED TRAPS   6 neon gantries over the avenues clock you as you pass. Best per gantry is
                   saved; Pixel and Warden Reyes both hear about your records.
     DRIFT SCORE   hold a slide (Space) at speed to build points and a combo multiplier.
                   Bank it by straightening out; a crash loses the run. Best run is saved.
   Everything here is optional: main.js only calls it if NC.Activities exists.
   EXPAND: add shard spots in SHARD_EXTRA, a gantry in TRAPS, or a new tier in DRIFT_TIERS.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, NC = window.NC, C = NC.C;

  var SHARD_COUNT = 28;
  var SHARD_EXTRA = [[0, 0.2, 14], [-26, 0.2, -6], [NC.railX || -120, 0.2, 0]];   // the square + under the sky-rail
  var TRAPS = [[2, 1], [5, 6], [7, 3], [1, 7], [6, 0], [3, 4]];                    // [road line k, block b]; axis alternates
  var DRIFT_TIERS = [[3000, 4, 'drift-3k'], [12000, 8, 'drift-12k'], [30000, 15, 'drift-30k']];

  NC.Activities = function (scene, ctx) {
    var save = K.save, hud = ctx.hud;
    var got = save.get('shards', []), best = save.get('trapBest', {}), driftBest = save.get('driftBest', 0);

    /* ------------------------------------------------ shards */
    var rng = K.rng(4242), spots = [];
    for (var i = 0; spots.length < SHARD_COUNT - SHARD_EXTRA.length && i < 400; i++) {
      var bi = Math.floor(rng() * C.N), bj = Math.floor(rng() * C.N); if (bi === 4 && bj === 4) continue;
      var side = Math.floor(rng() * 4), t = (rng() - 0.5) * 46, R = 29.6, cx = NC.blockCenter(bi), cz = NC.blockCenter(bj);
      var p = side === 0 ? [cx + t, cz - R] : side === 1 ? [cx + R, cz + t] : side === 2 ? [cx + t, cz + R] : [cx - R, cz + t];
      if (spots.some(function (s) { return Math.hypot(s.x - p[0], s.z - p[1]) < 60; })) continue;
      spots.push(new THREE.Vector3(p[0], C.CURB, p[1]));
    }
    SHARD_EXTRA.forEach(function (e) { spots.push(new THREE.Vector3(e[0], e[1], e[2])); });
    var have = {}; got.forEach(function (k) { have[k] = 1; });
    var shG = new THREE.OctahedronGeometry(0.42, 0); shG.scale(0.7, 1.35, 0.7);
    var shM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.6, 2.4), toneMapped: false });
    var shards = new THREE.InstancedMesh(shG, shM, spots.length); shards.frustumCulled = false; scene.add(shards);
    var haloP = new Float32Array(spots.length * 3), haloG = new THREE.BufferGeometry(); haloG.setAttribute('position', new THREE.BufferAttribute(haloP, 3));
    var halo = new THREE.Points(haloG, new THREE.PointsMaterial({ size: 2.6, map: K.glowTex(), color: new THREE.Color(0.25, 1.0, 0.95), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    halo.frustumCulled = false; scene.add(halo);
    var beamG = new THREE.CylinderGeometry(0.06, 0.06, 26, 6, 1, true); beamG.translate(0, 13, 0);
    var beams = new THREE.InstancedMesh(beamG, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.08, 0.45, 0.42), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), spots.length);
    beams.frustumCulled = false; scene.add(beams);
    if (NC.hideInReflection) { NC.hideInReflection(beams); }
    var M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Vector3(0, 0, 0);
    function count() { return got.length; }

    /* ------------------------------------------------ speed traps */
    var gates = [];
    var gateGeo = K.merge([
      { geo: K.xf(new THREE.BoxGeometry(0.35, 7, 0.35), -C.HALF - 0.4, 3.5, 0), color: 0x16171e },
      { geo: K.xf(new THREE.BoxGeometry(0.35, 7, 0.35), C.HALF + 0.4, 3.5, 0), color: 0x16171e },
      { geo: K.xf(new THREE.BoxGeometry(C.ROAD + 1.2, 0.7, 0.5), 0, 7, 0), color: 0x101117 },
      { geo: K.xf(new THREE.BoxGeometry(C.ROAD + 1.2, 0.1, 0.56), 0, 6.62, 0), color: 0xffb040, emissive: 1 },
      { geo: K.xf(new THREE.BoxGeometry(C.ROAD + 1.2, 0.1, 0.56), 0, 7.38, 0), color: 0xff3fd2, emissive: 1 },
      { geo: K.xf(new THREE.BoxGeometry(1.4, 0.4, 0.6), -3.5, 6.5, 0), color: 0x7dffb2, emissive: 1 },
      { geo: K.xf(new THREE.BoxGeometry(1.4, 0.4, 0.6), 3.5, 6.5, 0), color: 0x7dffb2, emissive: 1 }
    ]);
    var gateMesh = new THREE.InstancedMesh(gateGeo, K.mergedMaterial({ roughness: 0.4, metalness: 0.6, glow: 2.4 }), TRAPS.length);
    TRAPS.forEach(function (tr, k) {
      var ax = k % 2, line = NC.roadLine(tr[0]), along = NC.blockCenter(tr[1]);
      var g = ax === 0 ? { x: line, z: along, axis: 'z' } : { x: along, z: line, axis: 'x' };   // axis = direction of travel
      g.id = 'g' + k; gates.push(g);
      Q.setFromAxisAngle(Y, ax === 0 ? 0 : Math.PI / 2); P.set(g.x, 0, g.z); S.set(1, 1, 1); M.compose(P, Q, S); gateMesh.setMatrixAt(k, M);
      [-1, 1].forEach(function (s) { var px = ax === 0 ? g.x + s * (C.HALF + 0.4) : g.x, pz = ax === 0 ? g.z : g.z + s * (C.HALF + 0.4); var so = { x0: px - 0.2, x1: px + 0.2, z0: pz - 0.2, z1: pz + 0.2, h: 7 }, key = Math.floor((px + C.ORIG) / C.CELL) + ',' + Math.floor((pz + C.ORIG) / C.CELL); NC.solids.push(so); (NC.grid[key] = NC.grid[key] || []).push(so); });
    });
    gateMesh.frustumCulled = false; scene.add(gateMesh);
    var prev = new THREE.Vector3(), havePrev = false;

    /* ------------------------------------------------ drift HUD */
    var dEl = document.createElement('div'); dEl.id = 'nc-drift'; dEl.innerHTML = '<small>DRIFT</small><b>0</b><i>x1</i>'; document.body.appendChild(dEl);
    var dScore = 0, dMult = 1, dHold = 0, dOff = 0, dShown = false;

    var A = {
      shards: function () { return count() + ' / ' + spots.length; },
      crash: function () { if (dScore > 0) { hud.toast('Drift lost · ' + Math.round(dScore).toLocaleString(), 'bad'); dScore = 0; dMult = 1; dHold = 0; dEl.classList.remove('on'); dShown = false; } },
      markers: function (pp) {
        var bd = 140, bs = null;
        for (var i = 0; i < spots.length; i++) if (!have[i]) { var d = spots[i].distanceTo(pp); if (d < bd) { bd = d; bs = spots[i]; } }
        return bs ? [{ at: bs, color: '#5cffe9', label: 'SHARD' }] : [];
      },
      update: function (dt, t, pp, car, inCar) {
        // shards: spin, bob, collect
        for (var i = 0; i < spots.length; i++) {
          var s = spots[i];
          if (have[i]) { M.compose(s, Q.identity(), ZERO); shards.setMatrixAt(i, M); beams.setMatrixAt(i, M); haloP[i * 3 + 1] = -50; continue; }
          var y = s.y + 1.25 + Math.sin(t * 1.7 + i) * 0.18;
          Q.setFromAxisAngle(Y, t * 1.6 + i); P.set(s.x, y, s.z); S.set(1, 1, 1); M.compose(P, Q, S); shards.setMatrixAt(i, M);
          P.set(s.x, s.y, s.z); Q.identity(); M.compose(P, Q, S); beams.setMatrixAt(i, M);
          haloP[i * 3] = s.x; haloP[i * 3 + 1] = y; haloP[i * 3 + 2] = s.z;
          var dx = pp.x - s.x, dz = pp.z - s.z;
          if (dx * dx + dz * dz < (inCar ? 10 : 4.4) && Math.abs(pp.y - s.y) < 4) collect(i);
        }
        shards.instanceMatrix.needsUpdate = true; beams.instanceMatrix.needsUpdate = true; haloG.attributes.position.needsUpdate = true;

        // speed traps (player car only)
        if (inCar && car) {
          if (havePrev) gates.forEach(function (g) {
            var a0 = g.axis === 'z' ? prev.z - g.z : prev.x - g.x, a1 = g.axis === 'z' ? car.pos.z - g.z : car.pos.x - g.x, lat = g.axis === 'z' ? car.pos.x - g.x : car.pos.z - g.z;
            if (a0 * a1 <= 0 && a0 !== a1 && Math.abs(lat) < C.HALF + 0.5) trap(g, car.speed * 3.6);
          });
          prev.copy(car.pos); havePrev = true;
        } else havePrev = false;

        // drift scoring
        if (inCar && car && car.drift > 0.05 && car.speed > 9) {
          dHold += dt; dOff = 0; dMult = Math.min(8, 1 + Math.floor(dHold / 1.6));
          dScore += car.drift * car.speed * dt * 9 * dMult;
          if (!dShown && dScore > 60) { dEl.classList.add('on'); dShown = true; }
        } else if (dScore > 0) {
          dOff += dt; if (dOff > 0.9 || !inCar) bank();
        }
        if (dShown) { dEl.querySelector('b').textContent = Math.round(dScore).toLocaleString(); dEl.querySelector('i').textContent = 'x' + dMult; }
      }
    };
    function collect(i) {
      have[i] = 1; got.push(i); save.set('shards', got);
      var n = count();
      K.audio.tone(1318, 0.18, { type: 'triangle', vol: 0.1 }); K.audio.tone(1760, 0.3, { type: 'triangle', vol: 0.08, delay: 0.07 }); K.audio.tone(2637, 0.4, { type: 'sine', vol: 0.05, delay: 0.14 });
      if (NC.sparks) for (var k = 0; k < 40; k++) NC.sparks.spawn(spots[i].x, spots[i].y + 1.2, spots[i].z, (Math.random() - 0.5) * 5, Math.random() * 4, (Math.random() - 0.5) * 5, 0x5cffe9, 0.8, 0.14, 3, 0.6);
      K.oc.earn(2, 'Data shard ' + n + '/' + spots.length, 'shard-' + i);
      hud.toast('DATA SHARD <b>' + n + ' / ' + spots.length + '</b>' + (n === 1 ? ' · Kasimir buys these. Ask him.' : ''));
      if (NC.remember) { NC.remember('kas', 'shards', { v: n }); var f = NC.mem('kas').facts.find(function (x) { return x.k === 'shards'; }); if (f) f.v = n; }
      if (n === spots.length) { hud.center('every shard in the ward', 'DATA HOARD COMPLETE', 4200); K.oc.earn(25, 'Found every data shard', 'shards-all'); K.audio.success(); }
      else if (n % 7 === 0) hud.center(n + ' of ' + spots.length, 'DATA SHARDS', 2400);
    }
    function trap(g, kmh) {
      if (kmh < 40) return;
      var b = best[g.id] || 0, rec = kmh > b + 0.5;
      if (rec) { best[g.id] = Math.round(kmh); save.set('trapBest', best); }
      hud.center(rec ? (b ? 'new record · was ' + b : 'first record') : 'best ' + b + ' km/h', 'SPEED TRAP ' + Math.round(kmh) + ' KM/H', 2000);
      K.audio.tone(rec ? 1568 : 880, 0.12, { type: 'square', vol: 0.05 }); if (rec) K.audio.tone(2093, 0.2, { type: 'square', vol: 0.04, delay: 0.1 });
      if (kmh >= 140) K.oc.earn(3, 'Speed trap over 140', 'trap-' + g.id + '-140');
      if (kmh >= 200) K.oc.earn(5, 'Speed trap over 200', 'trap-' + g.id + '-200');
      if (rec && NC.remember) {
        var top = 0; for (var k in best) top = Math.max(top, best[k]);
        ['pixel', 'reyes'].forEach(function (id) { NC.remember(id, 'speed_record', { v: top }); var f = NC.mem(id).facts.find(function (x) { return x.k === 'speed_record'; }); if (f) f.v = top; });
        if (kmh > 160) NC.mem('reyes').rel = Math.max(-100, NC.mem('reyes').rel - 2);
      }
    }
    function bank() {
      var s = Math.round(dScore); dScore = 0; dMult = 1; dHold = 0; dEl.classList.remove('on'); dShown = false;
      if (s < 400) return;
      var rec = s > driftBest; if (rec) { driftBest = s; save.set('driftBest', s); }
      hud.toast('Drift banked <b>' + s.toLocaleString() + '</b>' + (rec ? ' · NEW BEST' : ' · best ' + driftBest.toLocaleString()), rec ? 'good' : '');
      DRIFT_TIERS.forEach(function (tr) { if (s >= tr[0]) K.oc.earn(tr[1], 'Drift over ' + tr[0].toLocaleString(), tr[2]); });
      if (rec && s > 3000 && NC.remember) { NC.remember('tomasz', 'drift_king', { v: s }); var f = NC.mem('tomasz').facts.find(function (x) { return x.k === 'drift_king'; }); if (f) f.v = s; }
    }
    NC.nearestShard = function () { var bd = 1e9, bs = null, pp = NC.playerPos || new THREE.Vector3(); for (var i = 0; i < spots.length; i++) if (!have[i]) { var d = spots[i].distanceTo(pp); if (d < bd) { bd = d; bs = spots[i]; } } return bs && bd < 420 ? bs : bs; };
    NC.activityStats = function () { var top = 0; for (var k in best) top = Math.max(top, best[k]); return { shards: count(), total: spots.length, topSpeed: top, drift: driftBest }; };
    return A;
  };
})();
