/* CROWNLANDS horse, deer herds and crows.
     CL.Steed(game)      the player's horse: whistle (G), mount (E), ride with WASD, Shift to gallop, Space to jump
     CL.Wildlife(game)   deer that graze, listen and bolt; crows that circle by day
   Data in save.horse = {have, name, coat, x, z}. */
(function () {
  'use strict';
  var K = OASIS.Kit, CL = window.CL, V3 = THREE.Vector3, PI = Math.PI;
  function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
  CL.shootables = CL.shootables || []; CL.uses = CL.uses || [];

  /* saddle, blanket, girth and bridle, fixed to the bones that carry them */
  CL.tack = function (b, cloth) {
    var A = CL.arms, I = b.J, mat = CL.ML.char(CL.palette({ 0: cloth || 0x34466e, 4: 0x4a2a18, 3: 0x8a8478, 2: 0xb08a48 }), { skinning: false, mud: 0 }); mat.userData.u.uMud.value = 0;
    function put(bone, items) { var j = I[b.I[bone]], g = A.build(items), m = new THREE.Mesh(g, mat); m.position.set(-j[0], -j[1], -j[2]); m.castShadow = m.receiveShadow = true; b.B[bone].add(m); return m; }
    function sheet(nu, nv, f) { var P = [], i, j; for (j = 0; j < nv; j++) for (i = 0; i < nu; i++) { var q = [f(i / nu, j / nv), f((i + 1) / nu, j / nv), f((i + 1) / nu, (j + 1) / nv), f(i / nu, (j + 1) / nv)]; [0, 1, 2, 0, 2, 3].forEach(function (k) { P.push(q[k][0], q[k][1], q[k][2]); }); } var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); return g; }
    // cross-section of the back: angle a from the top, radius grows down the barrel
    function wrapBack(a, z, off) { var rx = .285 + off, ry = .325 + off, cy = 1.185; return [Math.sin(a) * rx, cy + Math.cos(a) * ry + (Math.abs(a) < .5 ? .012 : 0), z]; }
    var items = [{ geo: sheet(26, 6, function (u, v) { var a = (u - .5) * 3.0; return wrapBack(a, .40 - v * .62, .022 + .004 * Math.sin(v * 20)); }), s: 14, p: 0 }, { geo: sheet(22, 1, function (u, v) { var a = (u - .5) * 3.04; return wrapBack(a, -.215 - v * .03, .027); }), s: 14, p: 2 }];
    items.push({ geo: sheet(20, 10, function (u, v) { var a = (u - .5) * 2.0, z = .30 - v * .44, k = Math.pow(Math.abs(v - .5) * 2, 3), p = wrapBack(a * (1 - k * .25), z, .045); var c = Math.exp(-a * a * 9); p[1] += c * (k * (v < .5 ? .105 : .085) - .012); return p; }), s: 15, p: 4 });
    items.push({ geo: sheet(40, 1, function (u, v) { var a = u * 2 * PI; return wrapBack(a, .17 + v * .07, .03 + (Math.abs(wrap(a)) > 1.5 ? .0 : .02)); }), s: 15, p: 4 });
    [-1, 1].forEach(function (s) { items.push({ geo: sheet(1, 6, function (u, v) { return [s * (.33 + v * .03 + Math.sin(v * PI) * .012), 1.34 - v * .62, .12 + u * .035]; }), s: 15, p: 4 }); var t = new THREE.TorusGeometry(.062, .008, 6, 16, PI * 1.3); t.rotateZ(-PI * .15); t.rotateY(PI / 2 * 0); t.translate(s * .365, .66, .137); items.push({ geo: t, s: 16, p: 3 }); var bx = new THREE.BoxGeometry(.13, .012, .045); bx.translate(s * .365, .612, .137); items.push({ geo: bx, s: 16, p: 3 }); });
    put('spine_2', items);
    // bridle on the head: noseband, browband, cheek straps
    function band(cx, cy, cz, rx, ry, tilt, w) { return sheet(24, 1, function (u, v) { var a = u * 2 * PI, y = Math.cos(a) * ry, z = (v - .5) * w; return [cx + Math.sin(a) * rx, cy + y * Math.cos(tilt) - z * Math.sin(tilt), cz + y * Math.sin(tilt) + z * Math.cos(tilt)]; }); }
    var hd = [{ geo: band(0, 1.625, 1.265, .083, .108, .75, .024), s: 15, p: 4 }, { geo: band(0, 1.765, 1.10, .118, .150, .30, .022), s: 15, p: 4 }];
    [-1, 1].forEach(function (s) { hd.push({ geo: sheet(6, 1, function (u, v) { return [s * (.119 - u * .032), 1.77 - u * .20 + v * .02, 1.125 + u * .20 + v * .006]; }), s: 15, p: 4 }); var r = new THREE.TorusGeometry(.024, .005, 6, 14); r.rotateY(PI / 2); r.translate(s * .08, 1.545, 1.315); hd.push({ geo: r, s: 16, p: 2 }); });
    put('head', hd); return mat;
  };

  CL.Steed = function (G) {
    var sv = G.save.horse, BD = CL.breedOf ? CL.breedOf(sv) : { v: [7.6, 14.2], quick: 1, turn: 1, jump: 1, stam: 1, scale: 1.06 }, b = CL.Beast('horse', { coat: sv.coat || 'bay', scale: BD.scale }), kn = G.knight, S = { b: b, pos: b.root.position, vel: 0, yaw: 0, state: 'graze', t: 0, vy: 0, air: false, r: .7, mounted: false, wantYaw: 0 };
    G.scene.add(b.root); if (!sv.bare) CL.tack(b, BD.wings ? 0xb08a30 : BD.horn ? 0x5a5a9a : BD.war ? 0x7a2420 : 0x34466e); if (CL.dressHorse) CL.dressHorse(b, BD); S.fly = false; S.breed = BD; S.pos.set(sv.x, CL.ground(sv.x, sv.z), sv.z); S.yaw = sv.yaw || 1; b.root.visible = !!sv.have || !!sv.show;
    var tmp = new V3(), seat = new V3(), grazeT = 4, hoofP = 0, seatY = 0;
    S.place = function (x, z, yaw, y) { S.pos.set(x, CL.ground(x, z, y), z); S.fly = S.air = false; if (yaw != null) S.yaw = yaw; S.vel = 0; };
    S.mount = function () {
      if (S.mounted) return; S.mounted = true; kn.mount = S; kn.state = 'ride'; kn.st0 = 0; kn.vel.set(0, 0, 0); b.stop(.2); S.yaw = wrap(S.yaw); K.audio.noise(.25, { vol: .08, type: 'lowpass', freq: 700 });
      if (!G.save.rode) { G.save.rode = true; G.hint('<kbd>W</kbd> ride · <kbd>Shift</kbd> gallop · <kbd>Space</kbd> jump · <kbd>LMB</kbd> strike · <kbd>B</kbd> bow · <kbd>E</kbd> dismount'); G.deed('first-ride', 'Rode the Crownlands on horseback', { weight: 1, vigor: 1 }); }
    };
    S.dismount = function (thrown) {
      if (!S.mounted) return; S.mounted = false; kn.mount = null; if (!thrown) kn.state = 'move'; kn.st0 = 0; kn.rideCut = null; var a = S.yaw + PI / 2; kn.pos.set(S.pos.x + Math.sin(a) * 1.15, 0, S.pos.z + Math.cos(a) * 1.15); CL.collide(kn.pos, .42); kn.pos.y = CL.ground(kn.pos.x, kn.pos.z, S.pos.y + .5); S.fly = false; kn.yaw = S.yaw; kn.vel.set(Math.sin(S.yaw) * S.vel * .3, 0, Math.cos(S.yaw) * S.vel * .3); kn.grounded = true; kn.iframe = Math.max(kn.iframe, .3); S.state = 'stand'; S.t = 0; sv.x = S.pos.x; sv.z = S.pos.z; if (thrown) { S.state = 'flee'; }
    };
    kn.dismount = S.dismount; S.drop = function () { G.scene.remove(b.root); };
    S.whistle = function () {
      if (S.mounted) return; K.audio.tone(1500, .22, { type: 'sine', vol: .07, slide: 2300 }); K.audio.tone(2300, .35, { type: 'sine', vol: .07, slide: 1700, delay: .24 });
      if (!sv.have) { G.toast('You whistle. Nobody comes. Ask Bram at the stable about a horse'); return; }
      var d = Math.hypot(S.pos.x - kn.pos.x, S.pos.z - kn.pos.z); if (d > 55) { for (var i = 0; i < 14; i++) { var a = G.cam.yaw + (i % 2 ? 1 : -1) * i * .12, x = kn.pos.x + Math.sin(a) * 34, z = kn.pos.z + Math.cos(a) * 34; if (CL.inBounds(x, z) && CL.height(x, z) > CL.WATER + .3 && CL.slope(x, z) < .6) { S.place(x, z, a + PI); break; } } }
      S.state = 'come'; S.t = 0; b.stop(.2);
    };
    function move(dt, top) {
      var sx = Math.sin(S.yaw), cz = Math.cos(S.yaw), nx = S.pos.x + sx * S.vel * dt, nz = S.pos.z + cz * S.vel * dt, g0 = CL.ground(S.pos.x, S.pos.z, S.pos.y), g1 = CL.ground(nx, nz, S.pos.y), run = Math.abs(S.vel * dt);
      if (!S.air && run > 1e-4 && (g1 - g0) / run > (BD.climb ? 1.5 : .95) && g1 - g0 > .5) { S.vel *= .8; nx = S.pos.x; nz = S.pos.z; } if (S.pos.y < CL.WATER + 1.5 && CL.height(nx, nz) < CL.WATER - 1.0 && CL.bridgeAt(nx, nz) == null) { S.vel *= .6; nx = S.pos.x; nz = S.pos.z; } if (!CL.inBounds(nx, nz)) { nx = S.pos.x; nz = S.pos.z; S.vel = 0; }
      S.pos.x = nx; S.pos.z = nz; var ox = nx, oz = nz; if (CL.collide(S.pos, S.r) && Math.hypot(S.pos.x - ox, S.pos.z - oz) > .04) S.vel *= Math.exp(-4 * dt);
      var g = CL.ground(S.pos.x, S.pos.z, S.pos.y); if (S.air) { S.vy -= 20 * dt; S.pos.y += S.vy * dt; if (S.pos.y <= g) { S.pos.y = g; S.air = false; b.tilt = true; K.audio.thud(.5); if (S.mounted) G.shake(.18); CL.dust.burst(S.pos, 12, 3, 0x8a7a60, .8, .5, -.3); } } else { if (g < S.pos.y - .9) { S.air = true; S.vy = 0; } else S.pos.y = K.damp(S.pos.y, g, 22, dt); }
    }
    /* called from the knight's update while mounted */
    S.drive = function (dt, io, wx, wz, wl, free) {
      var inp = io.input, sprint = free && (inp.down('ShiftLeft') || inp.down('ShiftRight') || inp.padDown(10)), haste = 1 + (kn.perk.horse || 0) + (kn.perk.haste || 0) * .5, wade = S.pos.y < CL.WATER + .6 && CL.height(S.pos.x, S.pos.z) < CL.WATER - .3 && CL.bridgeAt(S.pos.x, S.pos.z) == null, want = 0;
      if (S.fly) { if (wl > .15) S.wantYaw = Math.atan2(wx, wz); return wing(dt, inp, free, wl, io); }
      if (free && wl > .15) { S.wantYaw = Math.atan2(wx, wz); var off = Math.abs(wrap(S.wantYaw - S.yaw)); if (off > 2.3 && S.vel < 2.5) { want = 0; } else want = (sprint && kn.st > .04 ? BD.v[1] : BD.v[0]) * (CL.horses ? CL.horses.mul() : 1) * haste * (off > 1.2 ? .45 : 1); var tr = (3.4 - Math.min(2.0, S.vel * .15)) * BD.turn; S.yaw += Math.max(-tr * dt, Math.min(tr * dt, wrap(S.wantYaw - S.yaw))); }
      if (wade) want *= .5; if (sprint && want > 8 && !kn.perk.horse) { kn.st = Math.max(0, kn.st - dt * .055 / BD.stam); kn.stWait = .4; } kn.sprinting = want > 9;
      S.vel += (want - S.vel) * Math.min(1, dt * (want > S.vel ? 1.5 * BD.quick : 2.6)); if (BD.wings && free && !sv.bare && inp.down('Space') && (S.air ? S.vy < 3 : S.vel > 6.5)) return wing(dt, inp, free, wl, io); if (free && !sv.bare && inp.hit('Space') && !S.air && S.vel > 3) { S.air = true; S.vy = 6.6 * Math.sqrt(BD.jump); K.audio.noise(.2, { vol: .06, freq: 500 }); } else if (free && inp.hit('Space') && S.vel < 1 && !b.action) { b.act('rear', { fade: .15 }); K.audio.tone(900, .7, { type: 'sawtooth', vol: .03, slide: 420 }); io.foes.forEach(function (f) { if (f.alive && Math.hypot(f.pos.x - S.pos.x, f.pos.z - S.pos.z) < 4.5) f.stagger(1.1, S.pos); }); }
      move(dt); kn.vel.set(Math.sin(S.yaw) * S.vel, 0, Math.cos(S.yaw) * S.vel); kn.yaw = S.yaw; kn.pos.copy(S.pos); kn.grounded = !S.air; kn.wading = wade;
      if (S.vel > 9) io.foes.forEach(function (f) { if (f.alive && !f.boss && f.state !== 'stagger' && f.state !== 'dead' && Math.hypot(f.pos.x - S.pos.x - Math.sin(S.yaw), f.pos.z - S.pos.z - Math.cos(S.yaw)) < f.r + .75) { f.stagger(BD.war ? 2.4 : 1.4, S.pos); if (kn.onHit) kn.onHit(f, (BD.war ? 34 : 16) * kn.dmgMul(), 'trample', new V3(f.pos.x, f.pos.y + 1, f.pos.z), 40); S.vel *= .8; } });
      if (free && inp.hit('KeyE') && S.vel < 9 && kn.st0 > .5 && !sv.bare) S.dismount();
      body(dt);
    };
    /* on the wing: Space climbs, Shift races, let go to glide. Touch the ground at any speed to land */
    function wing(dt, inp, free, wl, io) {
      if (!S.fly) { S.fly = true; S.air = true; S.vy = 5; b.act('run', { loop: true, fade: .3 }); K.audio.noise(.6, { vol: .14, type: 'lowpass', freq: 700, slide: 260 }); CL.dust.burst(S.pos, 20, 5, 0x9a8a70, 1, .7, -.2); if (CL.chron) CL.chron.event('fly'); }
      var up = free && inp.down('Space') ? 1 : 0, fast = free && (inp.down('ShiftLeft') || inp.down('ShiftRight') || inp.padDown(10)), v = (fast ? 36 : 21) * (CL.horses ? CL.horses.mul() : 1); if (wl < .1 && free) v *= .55; S.vel += (v - S.vel) * Math.min(1, dt * .9); var gy = CL.ground(S.pos.x, S.pos.z, S.pos.y), hi = S.pos.y - gy, vy = up ? (S.pos.y > 230 ? 0 : 9) : free && inp.down('KeyX') ? -14 : -2.6; S.vy += (vy - S.vy) * Math.min(1, dt * 2.2);
      var tr = 1.5 * BD.turn, off = wl > .1 && free ? wrap(S.wantYaw - S.yaw) : 0, turn = Math.max(-tr, Math.min(tr, off * 1.6)); S.yaw += turn * dt - 0; S.bank = K.damp(S.bank || 0, -turn * .32, 4, dt); var nx = S.pos.x + Math.sin(S.yaw) * S.vel * dt, nz = S.pos.z + Math.cos(S.yaw) * S.vel * dt; if (Math.abs(nx) > CL.BOUND || Math.abs(nz) > CL.BOUND) { nx = S.pos.x; nz = S.pos.z; S.yaw += dt * 2; } var ahead = CL.height(nx + Math.sin(S.yaw) * 8, nz + Math.cos(S.yaw) * 8); if (ahead > S.pos.y - 3 && ahead - CL.height(nx, nz) > 2.4) S.vy = Math.max(S.vy, (ahead + 5 - S.pos.y) * 2.2); var fx = Math.sin(S.yaw), fz = Math.cos(S.yaw); if (CL.camSolid(nx + fx * 5, S.pos.y + 1.2, nz + fz * 5)) { S.vy = Math.max(S.vy, 12); S.vel *= Math.exp(-3 * dt); if (CL.camSolid(nx + fx * 1.6, S.pos.y + 1.2, nz + fz * 1.6)) { nx = S.pos.x - fx * dt; nz = S.pos.z - fz * dt; } } S.pos.x = nx; S.pos.z = nz; S.pos.y += S.vy * dt; if (CL.camSolid(S.pos.x, S.pos.y + .6, S.pos.z)) { S.pos.y += 14 * dt; S.vel *= .94; }
      var flr = Math.max(CL.WATER + .2, CL.ground(S.pos.x, S.pos.z, S.pos.y)); if (S.pos.y <= flr && S.vy <= 0) { if (CL.height(S.pos.x, S.pos.z) < CL.WATER - .8 && flr < 1) { S.pos.y = flr; S.vy = 3; } else { S.pos.y = flr; S.fly = S.air = false; S.vy = 0; S.vel = Math.min(S.vel, 12); b.stop(.2); K.audio.thud(.6); CL.dust.burst(S.pos, 18, 4, 0x8a7a60, .9, .6, -.3); } }
      b.root.position.copy(S.pos); b.root.rotation.set(Math.max(-.5, Math.min(.5, -S.vy * .035)), S.yaw, S.bank, 'YXZ'); b.tilt = false; b.loco(dt, S.fly ? 5 : S.vel); b.update(dt, null); CL.wingBeat(b, dt, S.fly, up, S.vel); if (!S.fly) { b.root.rotation.set(0, S.yaw, 0); S.bank = 0; } if (S.fly && up && Math.sin(b.flap) > .97 && !S.whf) { S.whf = true; K.audio.noise(.35, { vol: .09, type: 'lowpass', freq: 520, slide: 180 }); } else if (Math.sin(b.flap) < 0) S.whf = false;
      kn.vel.set(Math.sin(S.yaw) * S.vel, 0, Math.cos(S.yaw) * S.vel); kn.yaw = S.yaw; kn.pos.copy(S.pos); kn.grounded = !S.fly; kn.wading = false; kn.sprinting = fast; if (S.fly && (S.vel > 26 || up) && Math.random() < dt * 14) CL.fx.spawn(S.pos.x + (Math.random() - .5) * 3, S.pos.y + 1, S.pos.z + (Math.random() - .5) * 3, 0, -.4, 0, 0xffe0a0, 1.4, .1, .1, .3);
    }
    function body(dt) {
      b.root.position.copy(S.pos); b.root.rotation.y = S.yaw; b.loco(dt, S.vel); if (S.air && !b.action) { b.tilt = false; b.act('run', { map: [[0, .10], [.25, .16], [9, .2]], hold: true, fade: .1 }); } else if (!S.air && b.action === 'run') b.stop(.12);
      b.update(dt, CL.ground); if (CL.wingBeat) CL.wingBeat(b, dt, false, 0, 0); var hp = Math.floor(b.phase * (b.gait === 'run' ? 3 : 4)); if (hp !== hoofP && S.vel > .8 && !S.air) { hoofP = hp; if (S.near) { K.audio.noise(.06, { vol: Math.min(.09, .025 + S.vel * .005) * S.near, type: 'lowpass', freq: 380 + Math.random() * 160 }); K.audio.tone(95 + Math.random() * 30, .05, { type: 'triangle', vol: .05 * S.near, slide: 60 }); } if (S.vel > 6 && Math.random() < .7) CL.dust.spawn(S.pos.x, S.pos.y + .1, S.pos.z, (Math.random() - .5) * 2, .8, (Math.random() - .5) * 2, 0x5e4e38, .8, .32, -.1, 2.2); }
    }
    /* put the rider in the saddle: hips on the back, body following the stride */
    S.seat = function (man, dt) {
      b.root.updateMatrixWorld(true); seat.set(0, .235, .13).applyMatrix4(b.B.spine_2.matrixWorld); var hy = man.B.hips.position.y * man.scale; man.root.position.set(seat.x, seat.y - hy + .06, seat.z); man.root.rotation.y = S.yaw; man.lean = 0; man.leanF = Math.min(.28, S.vel * .016) + (S.air ? .12 : 0);
    };
    S.update = function (dt) {
      var d = S.dist = Math.hypot(S.pos.x - kn.pos.x, S.pos.z - kn.pos.z), show = (sv.have || sv.show) && d < 170; b.root.visible = show; S.near = S.mounted ? 1 : Math.max(0, 1 - d / 30); b.setLod(d < 26 || S.mounted ? 0 : 1); if (S.mounted) return; S.t += dt; if (!show && S.state !== 'come') return;
      var want = 0; if (S.state === 'come') { var a = Math.atan2(kn.pos.x - S.pos.x, kn.pos.z - S.pos.z), o = wrap(a - S.yaw); S.yaw += Math.max(-3.4 * dt, Math.min(3.4 * dt, o)); want = d > 14 ? 11 : d > 5 ? 5 : d > 2.6 ? 1.8 : 0; if (Math.abs(o) > 1.2) want *= .4; if (d < 2.6) { S.state = 'stand'; S.t = 0; K.audio.noise(.4, { vol: .05, type: 'bandpass', freq: 500, slide: 260, q: 3 }); } if (S.t > 14) { S.place(kn.pos.x + Math.sin(G.cam.yaw) * 3.5, kn.pos.z + Math.cos(G.cam.yaw) * 3.5); S.state = 'stand'; } }
      else if (S.state === 'flee') { want = 9; if (S.t > 2.4) { S.state = 'stand'; S.t = 0; } }
      else if (S.state === 'stand') { if (S.t > 7) { S.state = 'graze'; b.act('eating', { loop: true, fade: .6 }); } }
      else if (S.t > grazeT && !b.action) { b.act('eating', { loop: true, fade: .6 }); }
      S.vel += (want - S.vel) * Math.min(1, dt * 3); if (want > .1 && b.action === 'eating') b.stop(.3); move(dt); body(dt);
      b.aim(d < 6 && S.state !== 'graze' ? Math.max(-1.1, Math.min(1.1, wrap(Math.atan2(kn.pos.x - S.pos.x, kn.pos.z - S.pos.z) - S.yaw))) : 0, 0);
      if (d < 1.1 && kn.state === 'move') { kn.pos.x += (kn.pos.x - S.pos.x) / (d || 1) * (1.1 - d); kn.pos.z += (kn.pos.z - S.pos.z) / (d || 1) * (1.1 - d); }
    };
    CL.uses.push({ steed: 1, pos: S.pos, r: 2.5, pri: 1, when: function () { return sv.have && !S.mounted && S.state !== 'flee'; }, label: function () { return '<kbd>E</kbd> Ride ' + sv.name; }, act: S.mount });
    return S;
  };

  /* ---------------------------------------------------------------- deer */
  CL.Wildlife = function (G) {
    var W = { deer: [], herds: [] }, r = K.rng(91), spots = [[-90, 215], [120, 30], [-330, 60], [40, -210], [300, 300], [-430, 180]], kn = G.knight, high = G.ctx.stage.tier === 'high';
    spots.slice(0, high ? 6 : 4).forEach(function (s, hi) {
      var herd = { x: s[0], z: s[1], t: r() * 20, fear: 0, list: [] }; W.herds.push(herd); for (var i = 0; i < 4; i++) {
        var x = s[0] + (r() - .5) * 22, z = s[1] + (r() - .5) * 22; for (var q = 0; q < 30 && (CL.height(x, z) < 1 || CL.slope(x, z) > .5 || CL.roadD(x, z) < 5); q++) { x = s[0] + (r() - .5) * 60; z = s[1] + (r() - .5) * 60; }
        var stag = i === 0, b = CL.Beast('deer', { stag: stag, coat: stag ? 'stag' : 'deer', scale: stag ? 1.12 : .9 + r() * .1 }); G.scene.add(b.root); b.root.position.set(x, CL.ground(x, z), z); b.root.visible = false;
        var d = { b: b, pos: b.root.position, herd: herd, yaw: r() * 6.28, vel: 0, st: 'graze', t: r() * 8, r: .42, h: 1.25, alive: true, hp: 1, dead: 0, stag: stag, home: [x, z], seed: r(), to: null }; d.hit = shot(d); W.deer.push(d); herd.list.push(d); CL.shootables.push(d);
      }
    });
    function shot(d) { return function (p, draw, v) { d.alive = false; d.dead = 0; d.st = 'dead'; d.b.act('death', { hold: true, fade: .1, rate: 1.3 }); K.audio.thud(.4); CL.dust.burst(p, 6, 2, 0x6a4030, .5, .12, 4); d.herd.fear = 9; G.gainXP(d.stag ? 34 : 18, new V3(d.pos.x, d.pos.y + 1.4, d.pos.z)); G.save.hides = (G.save.hides || 0) + (d.stag ? 2 : 1); G.toast((d.stag ? 'Stag' : 'Deer') + ' taken · ' + G.save.hides + ' hide' + (G.save.hides > 1 ? 's' : '') + ' to sell'); G.persist(); }; }
    W.update = function (dt) {
      W.herds.forEach(function (h) { h.fear = Math.max(0, h.fear - dt); h.near = Math.hypot(kn.pos.x - h.x, kn.pos.z - h.z) < 260; });
      W.deer.forEach(function (d) {
        var b = d.b, D = Math.hypot(kn.pos.x - d.pos.x, kn.pos.z - d.pos.z); b.root.visible = D < 150; if (D > 190 && d.alive) { if (d.fled) { d.fled = false; d.pos.set(d.home[0], CL.ground(d.home[0], d.home[1]), d.home[1]); } return; }
        if (!d.alive) { d.dead += dt; if (d.dead < 6 && b.root.visible) b.update(dt); if (d.dead > 240 && D > 110) { d.alive = true; d.st = 'graze'; b.stop(0); d.pos.set(d.home[0], CL.ground(d.home[0], d.home[1]), d.home[1]); } if (d.dead > 40) b.root.visible = false; return; }
        d.t -= dt; var loud = kn.mount ? 34 : kn.sprinting ? 26 : kn.state === 'move' && Math.hypot(kn.vel.x, kn.vel.z) < 2.6 ? 10 : 17, want = 0;
        if (d.st !== 'flee' && (D < loud || d.herd.fear > 6)) { d.st = 'flee'; d.t = 5 + d.seed * 3; d.herd.fear = 9; b.stop(.12); d.away = Math.atan2(d.pos.x - kn.pos.x, d.pos.z - kn.pos.z) + (d.seed - .5) * .7; d.fled = true; }
        if (d.st === 'flee') { want = 10.5; var tr = 4 * dt, o = wrap(d.away - d.yaw); d.yaw += Math.max(-tr, Math.min(tr, o)); if (d.t < 0) { if (D < 45) { d.t = 2; d.away = Math.atan2(d.pos.x - kn.pos.x, d.pos.z - kn.pos.z); } else { d.st = 'alert'; d.t = 3; } } var ax = d.pos.x + Math.sin(d.yaw) * 6, az = d.pos.z + Math.cos(d.yaw) * 6; if (CL.height(ax, az) < .4 || CL.slope(ax, az) > .85 || !CL.inBounds(ax, az)) d.away += 2.2 * dt * (d.seed > .5 ? 1 : -1) * 2; }
        else if (d.st === 'walk') { want = 1.0; var dx = d.to[0] - d.pos.x, dz = d.to[1] - d.pos.z; d.yaw = K.dampAngle(d.yaw, Math.atan2(dx, dz), 2.5, dt); if (Math.hypot(dx, dz) < 1 || d.t < 0) { d.st = 'graze'; d.t = 5 + Math.random() * 10; b.act('eating', { loop: true, fade: .7 }); } }
        else if (d.st === 'alert') { if (b.action) b.stop(.4); d.look = wrap(Math.atan2(kn.pos.x - d.pos.x, kn.pos.z - d.pos.z) - d.yaw); if (d.t < 0) { d.st = 'graze'; d.t = 4; b.act('eating', { loop: true, fade: .7 }); } }
        else { if (!b.action && d.t > 1) b.act('eating', { loop: true, fade: .7 }); if (D < loud + 12 && Math.random() < dt) { d.st = 'alert'; d.t = 3 + Math.random() * 2; } else if (d.t < 0) { d.st = 'walk'; d.t = 9; d.to = [d.home[0] + (Math.random() - .5) * 24, d.home[1] + (Math.random() - .5) * 24]; b.stop(.5); } }
        b.aim(d.st === 'alert' ? Math.max(-1.2, Math.min(1.2, d.look || 0)) : 0, 0);
        d.vel += (want - d.vel) * Math.min(1, dt * 3.5); d.pos.x += Math.sin(d.yaw) * d.vel * dt; d.pos.z += Math.cos(d.yaw) * d.vel * dt; if (d.vel > .2) CL.collide(d.pos, .4); d.pos.y = K.damp(d.pos.y, CL.ground(d.pos.x, d.pos.z), 18, dt);
        if (!b.root.visible) return; d.skip = (d.skip || 0) + dt; if (D > 60 && d.skip < .06) return; b.setLod(D < 24 ? 0 : 1); b.root.rotation.y = d.yaw; b.loco(d.skip, d.vel); b.update(d.skip, D < 60 ? CL.ground : null); d.skip = 0;
      });
      crows.update(dt);
    };
    /* crows: one instanced mesh, wings flapped in the vertex shader */
    var crows = (function () {
      var N = 42, g = new THREE.InstancedBufferGeometry(), P = [-.05, 0, .22, .05, 0, .22, 0, 0, -.26, -.03, 0, .1, -.62, 0, -.02, -.05, 0, -.14, .03, 0, .1, .05, 0, -.14, .62, 0, -.02, -.62, 0, -.02, -.5, 0, -.16, -.05, 0, -.14, .62, 0, -.02, .05, 0, -.14, .5, 0, -.16, 0, .03, .3, -.05, 0, .2, .05, 0, .2, 0, 0, -.2, .1, 0, -.36, -.1, 0, -.36];
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); var a = new Float32Array(N * 4), i; for (i = 0; i < N; i++) { a[i * 4] = i % 3; a[i * 4 + 1] = Math.random() * 6.28; a[i * 4 + 2] = Math.random(); a[i * 4 + 3] = Math.random(); } g.setAttribute('aC', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = N;
      var U = { uT: { value: 0 }, uK: { value: 1 }, uC: { value: [new V3(150, 74, -160), new V3(-215, 40, -175), new V3(-60, 52, 90)] }, uCol: { value: new THREE.Color(.02, .02, .024) }, uFog: { value: new THREE.Color() } };
      var m = new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, vertexShader: 'attribute vec4 aC; uniform float uT, uK; uniform vec3 uC[3]; varying float vD; void main(){ int f = int(aC.x+.5); vec3 c = f==0?uC[0]:f==1?uC[1]:uC[2]; float R = 14.+aC.z*26., w = (.22+aC.w*.12), a = aC.y+uT*w; vec3 o = c+vec3(cos(a)*R, sin(uT*.4+aC.y*3.)*4.+aC.w*12., sin(a)*R*.8); vec3 fw = normalize(vec3(-sin(a), sin(uT*.7+aC.y)*.15, cos(a)*.8)); vec3 rt = normalize(cross(vec3(0.,1.,0.), fw)), up = cross(fw, rt); float gl = smoothstep(.1,.6,sin(uT*.5+aC.y*5.)); vec3 p = position*1.25; p.y += abs(p.x)*(sin(uT*(9.+aC.w*3.)+aC.y*9.)*.75*gl+.18); up = normalize(up+rt*.35); vec4 mv = viewMatrix*vec4(o+rt*p.x+up*p.y+fw*p.z, 1.); vD = -mv.z; gl_Position = projectionMatrix*mv; if (uK < .05) gl_Position = vec4(2.,2.,2.,1.); }', fragmentShader: 'uniform vec3 uCol, uFog; varying float vD; void main(){ gl_FragColor = vec4(mix(uCol, uFog, 1.-exp(-vD*.0011)), 1.); }' });
      var o = new THREE.Mesh(g, m); o.frustumCulled = false; G.scene.add(o); return { update: function (dt) { U.uT.value += dt; U.uK.value = 1 - CL.sky.night - CL.weatherWet; if (G.scene.fog) U.uFog.value.copy(G.scene.fog.color); o.visible = U.uK.value > .05; } };
    })();
    return W;
  };
})();
