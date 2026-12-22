/* =====================================================================================
   NEON CITY · jobs, waypoints and Juno's music
   A job is a list of steps. Each step is a place to reach (on foot or by car) and a line of
   text; finishing the last step pays OASIS Credits and is remembered by whoever gave it.
   EXPAND: add an entry to JOBS:
     'my-job': { giver: 'wen', title: 'Title', brief: 'what they say', reward: 20, time: 120,
                 steps: function (ctx) { return [{ at: Vector3, r: 6, text: 'Reach the thing' }, ...]; } }
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, NC = window.NC, C = NC.C;

  function randomStreetPoint(rng, minFrom, minDist) {
    for (var i = 0; i < 40; i++) {
      var bi = Math.floor(rng() * C.N), bj = Math.floor(rng() * C.N); if (bi === 4 && bj === 4) continue;
      var side = Math.floor(rng() * 4), cx = NC.blockCenter(bi), cz = NC.blockCenter(bj), t = (rng() - 0.5) * 40;
      var p = side === 0 ? new THREE.Vector3(cx + t, C.CURB, cz - 30) : side === 1 ? new THREE.Vector3(cx + 30, C.CURB, cz + t) : side === 2 ? new THREE.Vector3(cx + t, C.CURB, cz + 30) : new THREE.Vector3(cx - 30, C.CURB, cz + t);
      if (!minFrom || p.distanceTo(minFrom) > minDist) return p;
    }
    return new THREE.Vector3(200, C.CURB, 200);
  }
  var JOBS = {
    'wen-delivery': { giver: 'wen', title: 'HOT NOODLES', reward: 14, brief: 'A regular of mine cannot come out tonight. Take this bowl to them before it goes cold. Do not drive like a maniac, the broth spills.',
      steps: function (ctx, rng) { var p = randomStreetPoint(rng, NC.plaza, 180); return [{ at: p, r: 6, text: 'Deliver the noodles while they are hot' }]; }, timeFor: function (d) { return 40 + d / 9; }, crashLimit: 3 },
    'kas-courier': { giver: 'kas', title: 'DATA SHARD', reward: 36, brief: 'Pick up a shard from my contact, deliver it across the ward. Fast and quiet. Crash too much and the shard cracks.',
      steps: function (ctx, rng) { var a = randomStreetPoint(rng, NC.plaza, 120), b = randomStreetPoint(rng, a, 260); return [{ at: a, r: 6, text: 'Collect the shard from the contact' }, { at: b, r: 6, text: 'Deliver the shard' }]; }, timeFor: function (d) { return 50 + d / 11; }, crashLimit: 4 },
    'pixel-race': { giver: 'pixel', title: 'CHECKPOINT RUN', reward: 24, brief: 'Eight checkpoints, any route you like. Beat my best time and I will tell everyone. Lose and I will ALSO tell everyone.',
      steps: function (ctx, rng) { var pts = [], last = NC.plaza.clone(); for (var i = 0; i < 8; i++) { var q = new THREE.Vector3(NC.roadLine(1 + Math.floor(rng() * (C.N - 1))), 0, NC.blockCenter(Math.floor(rng() * C.N))); if (i % 2) q.set(q.z, 0, q.x); if (q.distanceTo(last) < 90) { i--; continue; } pts.push({ at: q, r: 9, text: 'Checkpoint ' + (i + 1) + ' of 8' }); last = q; } return pts; }, timeFor: function (d) { return d / 19 + 15; }, race: true },
    'juno-flyers': { giver: 'juno', title: 'FLYER RUN', reward: 12, memo: 'flyers', brief: 'Big show tonight. Pin these flyers on four corners around the square. On foot is fine, the corners are close. Go go go.',
      steps: function (ctx, rng) { var pts = [], last = NC.plaza.clone(); for (var i = 0; i < 40 && pts.length < 4; i++) { var a = rng() * Math.PI * 2, r = 50 + rng() * 60, x = NC.plaza.x + Math.cos(a) * r, z = NC.plaza.z + Math.sin(a) * r, b = NC.blockAt(x, z); if (!b) continue; var q = new THREE.Vector3(x, C.CURB, z); if (q.distanceTo(last) < 40) continue; NC.collide(q, 0.6); pts.push({ at: q, r: 3.5, text: 'Pin a flyer (' + (pts.length + 1) + ' of 4)' }); last = q; } return pts; },
      timeFor: function (d) { return 30 + d / 4.2; } },
    'sable-fare': { giver: 'sable', title: 'LAST ORDERS', reward: 22, memo: 'fare_done', brief: 'One of my regulars had one too many. Pick them up out front and get them home in one piece. They get sick if you drive rough, and I hear about it.',
      steps: function (ctx, rng) { var home = randomStreetPoint(rng, NC.plaza, 200); return [{ at: new THREE.Vector3(43.5, 0, 14), r: 6, text: 'Pick up the regular outside The Low Note (bring the car)' }, { at: home, r: 7, text: 'Drive them home. Gently.' }]; },
      timeFor: function (d) { return 45 + d / 10; }, crashLimit: 2 }
  };
  NC.JOBS = JOBS;

  NC.Missions = function (scene, ctx) {
    // marker beam + ground ring
    var beamM = new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color(1.2, 0.9, 0.3) }, uTime: NC.U.time }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uCol; uniform float uTime; varying vec2 vUv; void main(){ float a = (1.0 - vUv.y) * (0.55 + 0.45*sin(vUv.y*40.0 - uTime*6.0)) * 0.6; gl_FragColor = vec4(uCol*a, 1.0); }' });
    var beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 70, 24, 1, true), beamM); beam.geometry.translate(0, 35, 0); beam.visible = false; scene.add(beam);
    var ring = new THREE.Mesh(new THREE.RingGeometry(5.4, 6, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.5, 0.5), transparent: true, opacity: 0.7, side: THREE.DoubleSide, toneMapped: false, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring);
    var wpBeam = new THREE.Mesh(beam.geometry, beamM.clone()); wpBeam.material.uniforms.uCol.value = new THREE.Color(0.3, 0.9, 1.3); wpBeam.material.uniforms.uTime = NC.U.time; wpBeam.scale.set(0.6, 0.6, 0.6); wpBeam.visible = false; scene.add(wpBeam);
    NC.hideInReflection(beam); NC.hideInReflection(wpBeam);
    var active = null, waypoint = null, rng = K.rng(Date.now() % 100000);
    NC.setWaypoint = function (p, label) { waypoint = { at: p.clone(), label: label }; wpBeam.position.copy(p); wpBeam.visible = true; ctx.hud.toast('Waypoint set · <b>' + label + '</b>'); };
    var M = {
      get active() { return active; },
      offer: function (id, npc) {
        var job = JOBS[id]; if (!job) return 'Nothing for you right now.';
        if (active) return active.id === id ? 'You are already on it. Clock is ticking.' : 'Finish what you are doing first. One job at a time in this ward.';
        var steps = job.steps(ctx, rng), from = NC.playerPos ? NC.playerPos.clone() : NC.plaza.clone(), d = 0, prev = from;
        steps.forEach(function (s) { d += s.at.distanceTo(prev); prev = s.at; });
        active = { id: id, job: job, steps: steps, i: 0, time: job.timeFor(d), total: job.timeFor(d), crashes: 0, npc: npc, dist: d };
        showStep();
        ctx.hud.center(job.title, 'JOB STARTED', 2400); K.audio.success();
        return '__go' + job.brief;
      },
      crash: function () { if (!active || !active.job.crashLimit) return; active.crashes++; if (active.crashes === active.job.crashLimit) ctx.hud.toast('The cargo is damaged. Reward cut in half.', 'bad'); },
      update: function (dt, me) {
        if (waypoint) { if (me.distanceTo(waypoint.at) < 9) { waypoint = null; wpBeam.visible = false; ctx.hud.toast('You have arrived'); } }
        if (!active) { ring.visible = beam.visible = false; return; }
        active.time -= dt;
        var s = active.steps[active.i];
        ctx.hud.objective(active.job.title + ' · ' + Math.max(0, Math.ceil(active.time)) + 's', s.text + ' · ' + Math.round(me.distanceTo(s.at)) + ' m');
        if (me.distanceTo(s.at) < s.r) {
          K.audio.tone(1046, 0.2, { type: 'triangle', vol: 0.1 }); K.audio.tone(1568, 0.3, { type: 'triangle', vol: 0.08, delay: 0.08 });
          active.i++;
          if (active.i >= active.steps.length) return finish(true);
          showStep();
        }
        if (active && active.time <= 0) finish(false);
      },
      markers: function () {
        var out = [];
        if (active) out.push({ at: active.steps[active.i].at, color: '#ffd36e', label: active.job.title });
        if (waypoint) out.push({ at: waypoint.at, color: '#6fd6ff', label: waypoint.label });
        return out;
      }
    };
    function showStep() { var s = active.steps[active.i]; beam.position.copy(s.at); ring.position.set(s.at.x, s.at.y + 0.05, s.at.z); ring.scale.setScalar(s.r / 6); beam.visible = ring.visible = true; }
    function finish(ok) {
      var a = active, job = a.job; active = null; beam.visible = ring.visible = false; ctx.hud.objective(null);
      var P = NC.player, giver = job.giver;
      if (ok) {
        var reward = job.reward;
        if (job.crashLimit && a.crashes >= job.crashLimit) reward = Math.round(reward / 2);
        if (job.race) { var par = a.dist / 23, used = a.total - a.time; if (used <= par) { reward += 16; NC.remember(giver, 'race_won'); ctx.hud.center('YOU BEAT PIXEL', Math.round(used) + ' SECONDS', 3200); } else { NC.remember(giver, 'race_lost'); ctx.hud.center('PIXEL WINS', 'by ' + Math.round(used - par) + 's', 3200); } }
        else ctx.hud.center(job.title, 'JOB DONE', 3000);
        K.oc.earn(reward, job.title + ' (' + (NC.CAST.find(function (c) { return c.id === giver; }) || {}).name + ')');
        NC.remember(giver, 'job_done'); if (job.memo) NC.remember(giver, job.memo); NC.mem(giver).rel = Math.min(100, NC.mem(giver).rel + 8); P.jobs++; P.rep = Math.min(100, P.rep + 5);
        K.audio.success();
      } else {
        ctx.hud.center(job.title, 'OUT OF TIME', 3000); NC.remember(giver, 'job_failed'); NC.mem(giver).rel -= 6; P.fails++; P.rep -= 2;
        K.audio.tone(220, 0.5, { type: 'sawtooth', vol: 0.06 }); K.audio.tone(165, 0.7, { type: 'sawtooth', vol: 0.06, delay: 0.2 });
      }
    }
    return M;
  };

  /* ---------------------------------------------------------------- Juno's synth (procedural) */
  NC.Music = function () {
    var A = K.audio, step = 0, acc = 0, special = 0, BPM = 92, T8 = 60 / BPM / 2;
    var prog = [[57, 60, 64, 69], [53, 57, 60, 65], [48, 52, 55, 60], [55, 59, 62, 67]];   // Am F C G
    var prog2 = [[50, 53, 57, 62], [55, 58, 62, 67], [48, 52, 55, 60], [53, 57, 60, 65]];  // "Rain on the Spire"
    var mel = [76, 74, 72, 74, 76, 79, 76, 74, 72, 69, 72, 74, 72, 69, 67, 69];
    function f(n) { return 440 * Math.pow(2, (n - 69) / 12); }
    return {
      special: function (loops) { special = loops * 32; step = 0; },
      update: function (dt, dist) {
        var v = Math.max(0, 1 - dist / 42); acc += dt; if (acc < T8) return; acc -= T8; if (acc > T8) acc = 0;
        if (v < 0.02 || !A.ready) { step++; return; }
        var useP = special > 0 ? prog2 : prog, ch = useP[Math.floor(step / 8) % 4], note = ch[[0, 1, 2, 3, 2, 1, 2, 3][step % 8]];
        A.tone(f(note), T8 * 1.8, { type: 'triangle', vol: 0.05 * v, bus: 'music' });
        if (step % 8 === 0) { ch.forEach(function (n) { A.tone(f(n - 12), T8 * 8, { type: 'sawtooth', vol: 0.012 * v, attack: 0.3, bus: 'music' }); }); A.tone(f(ch[0] - 24), T8 * 3, { type: 'sine', vol: 0.09 * v, bus: 'music' }); }
        if (step % 4 === 2) A.noise(0.05, { vol: 0.03 * v, type: 'highpass', freq: 6000, bus: 'music', verb: false });
        if (special > 0) { special--; if (step % 2 === 0) A.tone(f(mel[(step / 2) % 16]), T8 * 1.9, { type: 'square', vol: 0.025 * v, bus: 'music' }); }
        step++;
      }
    };
  };
})();
