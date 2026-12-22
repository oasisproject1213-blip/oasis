/* =====================================================================================
   THE UNDERSIDE · the trial
   Three verses (a descent) or five (a crossing), each closed by a wall of light, then the warden.
   Everything here is simulated flat, in band coordinates (s, v, h); strip.js bends it into the world.
   ===================================================================================== */
(function (OASIS, US) {
  'use strict';
  var K = OASIS.Kit, U = OASIS.universe, T = OASIS.traveller, P = US.poses, PI = Math.PI, TAU = PI * 2, esc = OASIS.util.esc;
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function damp(a, b, r, dt) { return a + (b - a) * (1 - Math.exp(-r * dt)); }
  function wrap(a) { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; }
  function turn(a, b, r, dt) { return a + wrap(b - a) * (1 - Math.exp(-r * dt)); }

  /* ---------------------------------------------------------------- what this trial is */
  var ask = null; try { ask = JSON.parse(sessionStorage.getItem('oasis.under') || 'null'); } catch (e) {}
  ask = ask || {}; var world = US.THEMES[ask.world] ? ask.world : 'crownlands', back = /^(file|https?):/.test(ask.back || '') ? ask.back : '../../OASIS.html';
  var W = U.WORLDS[world], theme = US.THEMES[world], rung = T.rung(), crossing = !!ask.crossing && T.crossingReady(), VERSES = crossing ? 5 : 3;
  var seed = T.trialSeed(), rnd = K.rng(seed), boon = U.boons(), calling = T.calling(), bell = T.worn().filter(function (k) { return k.kind === 'bell'; })[0];
  var HARD = 1 + rung * 0.26 + (crossing ? 0.12 : 0), C1 = new THREE.Color(W.hue).convertSRGBToLinear(), C2 = new THREE.Color(theme.glow).convertSRGBToLinear();
  var LINES = ['Below every world is the weight that holds it still.', 'Nothing here hates you. It has only been alone for a long time.', 'The strip has one side. You have been walking on this one all your life.', 'What you cut loose down here goes quiet up there.', 'Something ahead has stopped pretending to be scenery.'];
  var ORD = ['First', 'Second', 'Third', 'Fourth', 'Fifth'];

  var G = US.uniforms(theme, W), strip, stones, you, fig, foes = [], pool = { husk: [], hound: [], skein: [] }, warden, ally, pack, decoy, orbs = [], rings = [], fx, slash, walls = [], ctx, cam = { yaw: 0, pitch: 0.24, d: 6.2, sh: 0, fov: 0 };
  var g = US.game = { phase: 'walk', verse: 0, t: 0, slow: 1, slowT: 0, stop: 0, perfect: 0, hurtN: 0, kills: 0, over: false, lo: 24, hi: 0, still: 0 };
  function arena(i) { return 62 + i * 58; }                  // the middle of verse i; the warden stands at i = VERSES
  var p3 = new THREE.Vector3(), q3 = new THREE.Vector3(), fr = new US.Frame();

  /* ---------------------------------------------------------------- sound */
  var A = K.audio, drone, wind, beat = 0, step = 0, ROOT = [55, 49, 61.7, 51.9, 46.2, 58.3, 41.2, 43.7, 65.4][theme.k];
  var sfx = {
    swing: function (n) { A.noise(0.16, { type: 'bandpass', freq: 900 + n * 380, slide: 2600, vol: 0.12, q: 1.2 }); },
    hit: function (big) { A.noise(0.12, { type: 'lowpass', freq: big ? 700 : 1400, vol: big ? 0.5 : 0.3 }); A.tone(big ? 74 : 128, 0.18, { type: 'sine', vol: big ? 0.4 : 0.22, slide: 40 }); A.tone(1500 + Math.random() * 500, 0.07, { type: 'triangle', vol: 0.05 }); },
    dash: function () { A.noise(0.26, { type: 'bandpass', freq: 500, slide: 1700, vol: 0.14 }); },
    perfect: function () { [660, 990, 1485].forEach(function (f, i) { A.tone(f, 0.6, { type: 'sine', vol: 0.08, delay: i * 0.04 }); }); },
    hurt: function () { A.tone(92, 0.3, { type: 'sawtooth', vol: 0.2, slide: 45 }); A.noise(0.2, { type: 'lowpass', freq: 500, vol: 0.4 }); },
    tell: function (pan) { A.tone(430, 0.22, { type: 'triangle', vol: 0.07, slide: 610, pan: pan }); },
    orb: function () { A.tone(720, 0.3, { type: 'sine', vol: 0.08, slide: 280 }); },
    slam: function () { A.tone(58, 0.8, { type: 'sine', vol: 0.55, slide: 28 }); A.noise(0.6, { type: 'lowpass', freq: 300, vol: 0.5 }); },
    fall: function () { A.tone(300, 0.7, { type: 'triangle', vol: 0.09, slide: 70 }); A.noise(0.5, { type: 'highpass', freq: 2500, vol: 0.06 }); },
    power: function () { [1, 1.5, 2, 3].forEach(function (m, i) { A.tone(ROOT * 4 * m, 1.3, { type: 'triangle', vol: 0.08, delay: i * 0.05 }); }); },
    open: function () { [1, 1.25, 1.5, 2].forEach(function (m, i) { A.tone(ROOT * 4 * m, 1.6, { type: 'sine', vol: 0.09, delay: i * 0.12 }); }); }
  };
  function music(dt) {
    var hot = g.phase === 'fight' ? 1 : g.phase === 'warden' ? 2 : 0; if (drone) { drone.set(0.35 + hot * 0.2, 120 + hot * 90); wind.set(0.25, 700); }
    beat -= dt; if (beat > 0) return; beat = hot === 2 ? 0.28 : hot ? 0.34 : 1.7; step++;
    if (!hot) { A.tone(ROOT * [4, 6, 5, 8][(step * 5) % 4], 3, { type: 'sine', vol: 0.035, bus: 'music', attack: 0.6 }); return; }
    var b = step % 8; if (b === 0 || b === 3 || b === 6) A.tone(ROOT, 0.34, { type: 'sine', vol: 0.34, bus: 'music', slide: ROOT * 0.7 }); if (b === 4) A.noise(0.12, { type: 'bandpass', freq: 1300, vol: 0.10, bus: 'music' });
    A.tone(ROOT * [4, 4, 6, 4, 4.76, 4, 6, 7.12][b] * (step % 32 > 23 ? 0.89 : 1), 0.2, { type: 'triangle', vol: 0.045, bus: 'music' });
  }

  /* ---------------------------------------------------------------- effects */
  function sparks(s, v, h, n, sp, col, size, life) { US.point(s, v, h, p3); fx.burst(p3, n, sp, col, life || 0.5, size || 0.16, 0); }
  function ring(s, v, r1, life, kind, tell) { rings.push({ s: s, v: v, r: tell ? r1 : 0.3, r1: r1, t: 0, life: life, kind: kind, tell: tell }); if (rings.length > 4) rings.shift(); }
  function shake(x) { cam.sh = Math.min(1, cam.sh + x); }
  function arcMesh() {
    var geo = new THREE.BufferGeometry(), pos = [], uv = [], ix = [], n = 40; for (var i = 0; i <= n; i++) for (var j = 0; j < 2; j++) { var a = i / n; pos.push(a, j, 0); uv.push(a, j); if (i < n && j === 0) { var b = i * 2; ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix);
    var m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { k: { value: 1 }, dir: { value: 1 }, up: { value: 0 }, reach: { value: 2.6 }, c: { value: C1 }, c2: { value: C2 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'uniform float dir,up,reach; varying vec2 vU; void main(){ vU=uv; float a=(uv.x-.5)*2.9*dir; float r=mix(.9,reach,uv.y); vec3 q=up>.5?vec3(0.,1.05+cos(uv.x*2.5)*r*.95,sin(uv.x*2.5)*r):vec3(sin(a)*r,1.15+sin(a)*.22*dir,cos(a)*r); gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.); }',
      fragmentShader: 'uniform float k; uniform vec3 c,c2; varying vec2 vU; void main(){ float h=clamp((k-.28)/.26,0.,1.); float t=h-vU.x; float a=step(0.,t)*exp(-t*3.6)*smoothstep(1.,.55,k); float e=pow(vU.y,2.2)*smoothstep(1.,.96,vU.y); gl_FragColor=vec4((mix(c,c2,vU.x)*1.6+pow(vU.y,14.)*1.8)*a*e,1.); }' })); m.frustumCulled = false; m.visible = false; return m;
  }
  function wall(s) {
    var geo = new THREE.PlaneGeometry(1, 1, 28, 12), pp = geo.attributes.position; for (var i = 0; i < pp.count; i++) { US.point(s, pp.getX(i) * 2 * US.HW, (pp.getY(i) + 0.5) * 6 - 0.1, p3); pp.setXYZ(i, p3.x, p3.y, p3.z); }
    var m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: Object.assign({ uOn: { value: 1 } }, G), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: US.GLSL + '\nuniform float uOn; varying vec2 vU; void main(){ float x=vU.x*19.; float n=f2(vec2(x*.9,vU.y*1.6-uT*.35)); float th=pow(1.-abs(n2(vec2(x*3.,uT*.12+vU.y*.6))-.5)*2.,8.); float top=smoothstep(1.,.1,vU.y+n*.5); float a=(top*(.10+th*.55)+exp(-vU.y*16.)*1.1)*uOn*smoothstep(0.,.08,vU.x)*smoothstep(1.,.92,vU.x); gl_FragColor=vec4(mix(uA,uGlow,n)*a*1.3,1.); }' })); m.frustumCulled = false; ctx.scene.add(m); return { s: s, m: m, on: 1, want: 1 };
  }

  /* ---------------------------------------------------------------- foes */
  var KIND = { husk: { hp: 90, r: 0.5, mid: 1.2 }, hound: { hp: 60, r: 0.55, mid: 0.7 }, skein: { hp: 50, r: 0.6, mid: 0.2 }, warden: { hp: 2300, r: 1.0, mid: 2.4 } };
  function spawn(kind, s, v, delay) {
    var f = kind === 'warden' ? { fig: warden } : pool[kind].filter(function (x) { return !x.used; })[0]; if (!f) return null; f.used = true;
    var d = KIND[kind]; Object.assign(f, { kind: kind, s: s, v: clamp(v, -US.EDGE, US.EDGE), h: kind === 'skein' ? 2.3 : 0, vs: 0, vv: 0, yaw: PI, hp: d.hp * HARD * (kind === 'warden' ? (crossing ? 1.2 : 0.85) : 1), r: d.r, mid: d.mid, st: 'rise', t: -(delay || 0), cd: 0.6 + rnd() * 1.4, ph: rnd() * 9, hit: 0, side: rnd() < 0.5 ? -1 : 1, poise: 0, dead: false, stun: 0 });
    f.max = f.hp; f.poiseMax = kind === 'warden' ? 430 * HARD : kind === 'husk' ? 38 : 1; f.fig.root.visible = false; f.fig.mat.uniforms.uDis.value = 1.1; foes.push(f); return f;
  }
  function alive() { return foes.filter(function (f) { return !f.dead; }); }
  function hurtFoe(f, dmg, o) {
    if (f.dead || f.st === 'rise' && f.t < 0.4) return; o = o || {}; var crit = Math.random() < 0.06 + boon.fortune * 0.5;
    dmg *= (1 + boon.might) * (1 + rung * 0.13) * (crit ? 1.7 : 1) * (f.st === 'down' ? 1.6 : 1); f.hp -= dmg; g.quiet = 0; f.hit = 1; f.poise += dmg * (o.poise || 1);
    sparks(f.s, f.v, f.h + f.mid * 0.9, crit ? 26 : 14, crit ? 7 : 5, crit ? 0xffffff : C2, 0.15, 0.45); ctx.hud.hitmarker(crit || o.big); sfx.hit(o.big || crit);
    if (o.power !== false) you.power = Math.min(1, you.power + 0.055);
    var kx = f.s - (o.s == null ? you.s : o.s), kv = f.v - (o.v == null ? you.v : o.v), l = Math.hypot(kx, kv) || 1, kb = (o.push == null ? 4 : o.push) * (f.kind === 'warden' ? 0.12 : 1); f.vs += kx / l * kb; f.vv += kv / l * kb;
    if (f.hp <= 0) { f.dead = true; f.st = 'die'; f.t = 0; g.kills++; sfx.fall(); you.power = Math.min(1, you.power + 0.08); if (f.kind === 'warden') win(); return; }
    if (f.poise >= f.poiseMax && f.st !== 'down') { f.poise = 0; f.st = 'down'; f.t = 0; f.dur = f.kind === 'warden' ? 3.4 : 0.55; if (f.kind === 'warden') { ctx.hud.toast('The warden is down'); sfx.slam(); shake(0.4); } }
  }
  function area(s, v, r, dmg, o) { alive().forEach(function (f) { if (Math.hypot(f.s - s, f.v - v) < r + f.r) hurtFoe(f, dmg, Object.assign({ s: s, v: v }, o)); }); }

  /* who a foe goes for: a decoy first, then whoever is closest of you and your ally */
  function preyOf(f) { if (decoy.t > 0) return decoy; if (ally.t > 0 && Math.hypot(ally.s - f.s, ally.v - f.v) < Math.hypot(you.s - f.s, you.v - f.v)) return ally; return you; }
  function strike(prey, dmg, o) { if (prey === you) return hurtYou(dmg, o); if (prey === ally) { ally.t -= 1.2; ally.hit = 1; sparks(ally.s, ally.v, 1.6, 10, 4, C1); } return true; }

  function moveFoe(f, a, sp, dt) { f.s += Math.cos(a) * sp * dt; f.v += Math.sin(a) * sp * dt; }
  function foeStep(f, dt, busy) {
    var u = f.fig.mat.uniforms, k; f.t += dt; f.hit = Math.max(0, f.hit - dt * 7); u.uHit.value = f.hit * 0.55; f.s += f.vs * dt; f.v += f.vv * dt; var dr = Math.exp(-7 * dt); f.vs *= dr; f.vv *= dr; f.poise = Math.max(0, f.poise - dt * (f.kind === 'warden' ? 5 : 9));
    if (f.st === 'rise') { if (f.t < 0) return; f.fig.root.visible = true; k = f.t / (f.kind === 'warden' ? 2.4 : 1.1); u.uDis.value = 1.25 * (1 - k); if (k < 0.7) { US.point(f.s + (Math.random() - 0.5) * 1.4, f.v + (Math.random() - 0.5) * 1.4, 0.1, p3); US.dirToWorld(f.s, 0, 0, 2 + Math.random() * 3, q3); fx.spawn(p3.x, p3.y, p3.z, q3.x, q3.y, q3.z, C2, 0.8, 0.13, 0, 1); } if (k >= 1) { u.uDis.value = 0; f.st = 'free'; f.t = 0; } }
    if (f.st === 'die') { u.uDis.value = f.t * (f.kind === 'warden' ? 0.45 : 1.15) + 0.02; if (f.t < 1) { US.point(f.s, f.v, f.h + Math.random() * f.mid * 2, p3); US.dirToWorld(f.s, Math.random() - 0.5, Math.random() - 0.5, 1 + Math.random() * 2, q3); fx.spawn(p3.x, p3.y, p3.z, q3.x, q3.y, q3.z, C2, 1.1, 0.15, 0, 1); } if (u.uDis.value > 1.3) { f.fig.root.visible = false; f.used = false; foes.splice(foes.indexOf(f), 1); } }
    var prey = preyOf(f), ds = prey.s - f.s, dv = prey.v - f.v, d = Math.hypot(ds, dv), a = Math.atan2(dv, ds), M = f.fig.root, act = f.st !== 'rise' && f.st !== 'die' && f.st !== 'down' && !g.over;
    if (f.st === 'down' && f.t > f.dur) { f.st = 'free'; f.t = 0; f.cd = 0.5; }
    if (act) { f.cd -= dt; ({ husk: husk, hound: hound, skein: skein, warden: boss })[f.kind](f, dt, prey, d, a, busy); }
    // nobody stands inside anybody, or outside the arena
    foes.forEach(function (o) { if (o === f || o.dead || f.kind === 'warden') return; var x = f.s - o.s, y = f.v - o.v, l = Math.hypot(x, y), m = f.r + o.r + 0.25; if (l < m && l > 0.001) { f.s += x / l * (m - l) * 0.5; f.v += y / l * (m - l) * 0.5; } });
    if (f.kind !== 'skein') stones.forEach(function (o) { if (Math.abs(o.s - f.s) > 3) return; var x = f.s - o.s, y = f.v - o.v, l = Math.hypot(x, y), m = f.r * 0.7 + o.r; if (l < m && l > 0.001) { var w = (x * dv - y * ds > 0 ? -1 : 1) * dt * 2.6; f.s += x / l * (m - l) + y / l * w; f.v += y / l * (m - l) - x / l * w; } });
    f.s = clamp(f.s, g.lo + 0.6, g.hi - 0.6); f.v = clamp(f.v, -US.EDGE, US.EDGE); US.stand(M, f.s, f.v, f.h, f.yaw);
    if (f.kind === 'husk') f.fig.pose(f.st === 'down' ? P.hurt() : f.st === 'die' ? P.kneel() : f.st === 'claw' ? P.claw(f.t / f.dur) : f.go ? P.lurch(f.ph) : P.idle(g.t + f.ph), f.st === 'claw' ? 22 : 11, dt);
    if (f.kind === 'skein') f.fig.spin(g.t + f.ph, f.st === 'charge' ? f.t / 1.15 : 0);
    if (f.kind === 'hound') f.fig.gait(f.ph, f.st === 'leap' ? 1 : f.go ? 1 : 0.1, f.st === 'crouch' ? Math.min(1, f.t * 3) : 0);
  }
  function husk(f, dt, prey, d, a, busy) {
    f.go = false;
    if (f.st === 'claw') { if (f.t / f.dur < 0.66) f.yaw = turn(f.yaw, a, 5, dt); else if (f.t / f.dur < 0.82) moveFoe(f, f.yaw, 5.5, dt); if (!f.done && f.t / f.dur > 0.8) { f.done = true; if (d < 2.5 && Math.abs(wrap(a - f.yaw)) < 0.95 && (prey.h || 0) < 1.6) strike(prey, 15, f); A.noise(0.15, { type: 'bandpass', freq: 700, vol: 0.14 }); } if (f.t > f.dur) { f.st = 'free'; f.t = 0; f.cd = 1 + rnd() * 1.4; } return; }
    f.yaw = turn(f.yaw, a, 7, dt); var near = busy < 2 && f.cd < 0.7 ? 1.9 : 4.6, sp = 3.1 + rung * 0.13;
    if (d > near + 0.3) { moveFoe(f, a, sp, dt); f.go = true; f.ph += dt * 6.4; } else if (d < near - 1.2) { moveFoe(f, a, -sp * 0.6, dt); f.go = true; f.ph -= dt * 4; } else if (near > 3) { moveFoe(f, a + PI / 2 * f.side, 1.3, dt); f.go = true; f.ph += dt * 3; }
    if (f.cd <= 0 && d < 2.35 && busy < 2) { f.st = 'claw'; f.t = 0; f.done = false; f.dur = 1.12 - rung * 0.045; sfx.tell(0); }
  }
  function hound(f, dt, prey, d, a, busy) {
    f.go = true;
    if (f.st === 'crouch') { f.go = false; f.yaw = turn(f.yaw, a, 8, dt); if (f.t > 0.62) { f.st = 'leap'; f.t = 0; f.done = false; f.lung = f.yaw; sfx.dash(); } return; }
    if (f.st === 'leap') { moveFoe(f, f.lung, 13.5, dt); f.h = Math.sin(Math.min(1, f.t / 0.55) * PI) * 1.05; f.ph += dt * 12; if (!f.done && d < 1.25 && Math.abs((prey.h || 0) - f.h) < 1.3) { f.done = true; strike(prey, 12, f); } if (f.t > 0.55) { f.h = 0; f.st = 'free'; f.t = 0; f.cd = 1.5 + rnd() * 1.5; f.side = -f.side; } return; }
    var want = a + (PI / 2 + clamp((d - 6.5) * -0.22, -1.2, 1.2)) * f.side; f.yaw = turn(f.yaw, want, 6, dt); moveFoe(f, f.yaw, 5.6, dt); f.ph += dt * 11; if (Math.abs(f.v) > US.EDGE - 0.3) f.side = -f.side * (rnd() < 0.08 ? 1 : 0) || f.side;
    if (f.cd <= 0 && d < 8.5 && busy < 3) { f.st = 'crouch'; f.t = 0; sfx.tell(0.3); }
  }
  function skein(f, dt, prey, d, a) {
    f.h = 2.3 + Math.sin(g.t * 1.6 + f.ph) * 0.3; f.yaw = turn(f.yaw, a, 4, dt); if (d < 8) moveFoe(f, a, -2.7, dt); else if (d > 14) moveFoe(f, a, 2.6, dt); else moveFoe(f, a + PI / 2 * f.side, 1.4, dt);
    if (f.st === 'charge') { if (f.t > 1.15) { f.st = 'free'; f.t = 0; f.cd = 2 + rnd() * 1.6; shoot(f, a, prey, 8.5); } } else if (f.cd <= 0) { f.st = 'charge'; f.t = 0; sfx.tell(-0.3); }
  }
  function shoot(f, a, prey, sp, h) { var o = orbs.filter(function (x) { return x.life <= 0; })[0]; if (!o) return; o.life = 4; o.s = f.s + Math.cos(a) * 0.9; o.v = f.v + Math.sin(a) * 0.9; o.h = h || f.h; o.a = a; o.sp = sp; o.mine = false; o.prey = prey; o.m.visible = true; o.m.material.color.copy(C2).multiplyScalar(4); sfx.orb(); }
  function boss(f, dt, prey, d, a) {
    var hot = f.hp < f.max * 0.5, sp = hot ? 0.8 : 1, k = f.t / (f.dur || 1), fig = f.fig;
    if (hot && !f.second) { f.second = true; f.st = 'roar'; f.t = 0; f.dur = 1.6; ctx.hud.say(theme.warden, 'Then we will both be tired.'); sfx.slam(); shake(0.6); ring(f.s, f.v, 12, 1, 1); for (var i = 0; i < (rung > 2 ? 3 : 2); i++) spawn(rnd() < 0.5 ? 'husk' : 'hound', f.s + (i - 0.5) * 6, (i % 2 ? 1 : -1) * 6, 0.4 + i * 0.3); return; }
    if (f.st === 'free') {
      f.yaw = turn(f.yaw, a, 4.5, dt); f.go = d > 3.6; if (f.go) { moveFoe(f, a, (d > 9 ? 4.6 : 3) / sp, dt); f.ph += dt * 5; } fig.pose(f.go ? P.run(f.ph, 0.62) : P.idle(g.t), 9, dt);
      if (f.cd > 0) return; var r = rnd(), pick = d < 4.6 ? (r < 0.62 ? 'sweep' : 'slam') : d < 9 ? (r < 0.4 ? 'slam' : r < 0.7 ? 'volley' : 'charge') : (r < 0.5 ? 'volley' : 'charge'); if (pick === f.lastA && rnd() < 0.6) pick = pick === 'sweep' ? 'slam' : 'sweep';
      f.lastA = pick; f.st = pick; f.t = 0; f.done = 0; f.dur = { sweep: 1.25, slam: 1.65, volley: 1.7, charge: 1.5 }[pick] * sp; f.dir = rnd() < 0.5 ? 1 : -1; f.chain = pick === 'sweep' ? (hot ? 2 : 1) : 0; sfx.tell(0); if (pick === 'slam') ring(f.s + Math.cos(a) * 2.2, f.v + Math.sin(a) * 2.2, 4.4, f.dur * 0.6, 2, true); return;
    }
    if (f.st === 'sweep') { if (k < 0.42) f.yaw = turn(f.yaw, a, 5, dt); else if (k < 0.62) moveFoe(f, f.yaw, 4, dt); fig.pose(P.swing(k < 0.45 ? k / 0.45 * 0.3 : 0.3 + (k - 0.45) * 1.1, f.dir), 20, dt); if (!f.done && k > 0.53) { f.done = 1; sfx.swing(0); if (d < 5.1 && Math.abs(wrap(a - f.yaw)) < 1.35 && (prey.h || 0) < 2.2) strike(prey, 24, f); } if (k >= 1) { if (f.chain-- > 0) { f.t = f.dur * 0.18; f.done = 0; f.dir = -f.dir; } else done(1.1); } }
    else if (f.st === 'slam') { fig.pose(P.swing(k < 0.55 ? k / 0.55 * 0.3 : 0.3 + (k - 0.55) * 1.4, 0), 18, dt); if (!f.done && k > 0.6) { f.done = 1; sfx.slam(); shake(0.7); var cs = f.s + Math.cos(f.yaw) * 2.2, cv = f.v + Math.sin(f.yaw) * 2.2; if (Math.hypot(prey.s - cs, prey.v - cv) < 4.4 && (prey.h || 0) < 0.7) strike(prey, 32, f); f.wave = { s: cs, v: cv, r: 4.4, hit: false }; sparks(cs, cv, 0.3, 50, 9, C2, 0.22, 0.8); } if (k >= 1) done(1.3); }
    else if (f.st === 'volley') { fig.pose(P.raise(), 9, dt); f.yaw = turn(f.yaw, a, 5, dt); var n = hot ? 9 : 6; if (k > 0.38 && f.done < n && k > 0.38 + f.done * 0.055) { shoot(f, a + (f.done % 2 ? 1 : -1) * (0.12 + f.done * 0.07), prey, 10.5, 3.6); f.done++; } if (k >= 1) done(0.9); }
    else if (f.st === 'charge') { if (k < 0.45) { f.yaw = turn(f.yaw, a, 7, dt); fig.pose(P.kneel(), 9, dt); } else { fig.pose(k < 0.85 ? P.dash() : P.swing(0.6, f.dir), 16, dt); if (k < 0.85) { moveFoe(f, f.yaw, 15 / sp, dt); sparks(f.s, f.v, 0.4, 2, 3, C1, 0.2, 0.5); } if (!f.done && d < 2.3 && (prey.h || 0) < 2) { f.done = 1; strike(prey, 27, f); shake(0.4); } } if (k >= 1) done(1.2); }
    else if (f.st === 'roar') { fig.pose(P.raise(), 7, dt); if (k >= 1) done(0.4); }
    function done(c) { f.st = 'free'; f.t = 0; f.cd = c * sp * (1.05 - rung * 0.06); }
  }

  /* ---------------------------------------------------------------- you */
  function hurtYou(dmg, from) {
    if (g.over || you.inv > 0 || you.st === 'dead') { if (you.st === 'dash' && you.t < 0.24 && !you.perfect) { you.perfect = true; g.perfect++; g.slow = 0.28; g.slowT = 0.55; you.power = Math.min(1, you.power + 0.16); you.edge = 2.2; sfx.perfect(); sparks(you.s, you.v, 1.1, 24, 5, 0xffffff, 0.14, 0.6); G.uPulse.value = 0.6; } return false; }
    dmg *= HARD * 0.86 * (1 - boon.guard) * (you.glass > 0 ? 0.4 : 1); you.hp -= dmg; g.hurtN += dmg; you.hit = 1; you.inv = 0.55; sfx.hurt(); shake(0.45); g.stop = 0.06; g.red = 1; if (from) { var x = you.s - from.s, y = you.v - from.v, l = Math.hypot(x, y) || 1; you.vs += x / l * 7; you.vv += y / l * 7; }
    if (you.hp <= 0) { you.hp = 0; you.st = 'dead'; you.t = 0; g.slow = 0.25; g.slowT = 1.2; lose(); } else if (you.st !== 'heavy') { you.st = 'hurt'; you.t = 0; } return true;
  }
  function nearest(r, a, arc) { var b = null, bs = 1e9; alive().forEach(function (f) { if (f.st === 'rise' && f.t < 0.4) return; var d = Math.hypot(f.s - you.s, f.v - you.v) - f.r, da = Math.abs(wrap(Math.atan2(f.v - you.v, f.s - you.s) - a)); if (d > r || da > arc) return; var sc = d + da * 1.6; if (sc < bs) { bs = sc; b = f; } }); return b; }
  var SW = [{ d: 0.40, dmg: 13, dir: 1 }, { d: 0.40, dmg: 14, dir: -1 }, { d: 0.58, dmg: 25, dir: 1 }], HV = { d: 0.86, dmg: 44, dir: 0 };
  function attack(i, want) { var h = i < 0, m = h ? HV : SW[i], aim = nearest(h ? 4.4 : 4.2, want, 1.5); you.st = h ? 'heavy' : 'atk'; you.t = 0; you.i = i; you.m = m; you.done = false; you.queue = false; you.yaw = aim ? Math.atan2(aim.v - you.v, aim.s - you.s) : want; you.aim = aim; slash.visible = true; slash.material.uniforms.dir.value = m.dir || 1; slash.material.uniforms.up.value = h ? 1 : 0; slash.material.uniforms.reach.value = h ? 3.1 : i === 2 ? 2.9 : 2.5; }
  function power() {
    if (!calling || you.power < 1) return; you.power = 0; you.st = 'cast'; you.t = 0; sfx.power(); G.uPulse.value = 1; var s = you.s, v = you.v, c = Math.cos(you.yaw), n = Math.sin(you.yaw), D = 1 + boon.insight; shake(0.25);
    switch (calling.p) {
      case 'afterimage': decoy.s = s; decoy.v = v; decoy.yaw = you.yaw; decoy.t = 4.5; decoy.fig.root.visible = true; break;
      case 'pack': pack.t = 14; pack.s = s - c * 1.5; pack.v = clamp(v - n * 1.5 + 1, -US.EDGE, US.EDGE); pack.fig.root.visible = true; pack.cd = 0.4; break;
      case 'glass': you.glass = 8; break;
      case 'oath': area(s, v, 7.5, 62 * D, { big: true, push: 9, poise: 1.6 }); ring(s, v, 8, 0.7, 1); sfx.slam(); shake(0.5); break;
      case 'undertow': g.well = { s: s + c * 6, v: clamp(v + n * 6, -5, 5), t: 3.4, tick: 0 }; break;
      case 'barrage': g.guns = []; for (var q = 0; q < 6; q++) g.guns.push({ s: s + c * (4 + q * 1.9) - n * (q % 2 ? 1.4 : -1.4), v: clamp(v + n * (4 + q * 1.9) + c * (q % 2 ? 1.4 : -1.4), -7, 7), t: 0.55 + q * 0.17 }); g.guns.forEach(function (x) { ring(x.s, x.v, 2.6, x.t, 1); }); break;
      case 'wind': you.vh = 11.5; you.vs += c * 7; you.vv += n * 7; you.weather = true; you.st = 'free'; you.inv = 0.8; break;
      case 'still': g.still = 5.5; break;
      case 'lamp': you.hp = Math.min(you.max, you.hp + you.max * 0.35); area(s, v, 8.5, 44 * D, { big: true, push: 6 }); ring(s, v, 9, 0.9, 1); sparks(s, v, 1.6, 60, 7, 0xfff0c8, 0.2, 1.1); break;
    }
  }
  function youStep(dt, inp) {
    var mv = inp.move, mag = Math.hypot(mv.x, mv.y), dir = mag > 0.1 ? cam.yaw + Math.atan2(-mv.x, mv.y) : null, face = dir == null ? cam.yaw : dir, sp = 6.1 * (1 + boon.haste), hit = false;
    you.t += dt; you.inv -= dt; you.hit = Math.max(0, you.hit - dt * 6); you.glass -= dt; you.edge = Math.max(0, (you.edge || 0) - dt); you.combo = Math.max(0, (you.combo || 0) - dt); you.breath = Math.min(1, you.breath + dt * (you.st === 'free' ? 0.34 : 0.14) * (1 + boon.breath));
    you.vs *= Math.exp(-6 * dt); you.vv *= Math.exp(-6 * dt); you.s += you.vs * dt; you.v += you.vv * dt;
    var air = you.h > 0.01 || you.vh > 0; if (air) { you.vh -= 21 * dt; you.h += you.vh * dt; if (you.h <= 0) { you.h = 0; you.vh = 0; A.step(); if (you.weather) { you.weather = false; area(you.s, you.v, 6.5, 66 * (1 + boon.insight), { big: true, push: 10, poise: 1.5 }); ring(you.s, you.v, 7, 0.6, 1); sfx.slam(); shake(0.7); sparks(you.s, you.v, 0.3, 60, 9, C1, 0.2, 0.8); } } }
    var st = you.st, k = you.m ? you.t / you.m.d : 0, can = st === 'free' || (st === 'atk' && k > 0.62) || (st === 'heavy' && k > 0.72);
    if (st === 'dead') { fig.pose(P.kneel(), 5, dt); }
    else {
      if (inp.dash && you.breath > 0.2 && st !== 'dash' && st !== 'hurt' && !(st === 'heavy' && k > 0.3 && k < 0.6)) { you.st = st = 'dash'; you.t = 0; you.breath -= 0.24; you.da = face; you.inv = 0.27; you.perfect = false; if (dir != null) you.yaw = dir; slash.visible = false; sfx.dash(); }
      else if (inp.power && can && calling && you.power >= 1) { power(); st = you.st; }
      else if (inp.heal && can && you.vials > 0 && you.hp < you.max) { you.vials--; you.st = st = 'heal'; you.t = 0; you.healed = false; A.tone(520, 0.6, { type: 'sine', vol: 0.1, slide: 780 }); }
      else if (inp.bell && bell && !you.rang) { you.rang = true; ally.t = 24; ally.s = you.s - 2; ally.v = clamp(you.v + 2, -US.EDGE, US.EDGE); ally.fig.root.visible = true; ally.cd = 0.5; ally.fig.mat.uniforms.uDis.value = 1; sfx.open(); ctx.hud.toast(esc(bell.warden || 'Your warden') + ' answers the bell'); }
      else if (inp.heavy && can && you.breath > 0.2) { you.breath -= 0.22; attack(-1, face); st = 'heavy'; }
      else if (inp.light) { if (can) { attack(st === 'atk' || you.combo > 0 ? (you.i + 1) % 3 : 0, face); st = 'atk'; } else you.queue = true; }
      if (inp.jump && !air && (st === 'free' || st === 'atk' && k > 0.62)) { you.vh = 7.6; you.st = st = 'free'; A.step(); }
      if (st === 'free') {
        var ts = dir == null ? 0 : sp * Math.min(1, mag); you.sp = damp(you.sp, ts, 11, dt); if (dir != null) { you.yaw = turn(you.yaw, dir, 13, dt); you.md = dir; } you.s += Math.cos(you.md) * you.sp * dt; you.v += Math.sin(you.md) * you.sp * dt; var last = you.ph; you.ph += dt * (3 + you.sp * 1.25); if (you.sp > 2 && !air && Math.floor(last / PI) !== Math.floor(you.ph / PI)) A.step();
        fig.pose(air ? P.air(you.vh) : you.sp > 0.6 ? P.run(you.ph, clamp(you.sp / 5.4, 0.25, 1)) : P.idle(g.t), 14, dt);
      } else you.sp = damp(you.sp, 0, 8, dt);
      if (st === 'dash') { var ds = 16.5 * (1 + boon.haste) * (1 - you.t / 0.36 * 0.75); you.s += Math.cos(you.da) * ds * dt; you.v += Math.sin(you.da) * ds * dt; fig.pose(P.dash(), 26, dt); sparks(you.s, you.v, 0.9, 1, 1.5, C1, 0.24, 0.35); if (you.t > 0.34) { you.st = 'free'; you.sp = sp; you.md = you.da; if (inp.lightHeld) attack(2, face); } }
      if (st === 'atk' || st === 'heavy') {
        k = you.t / you.m.d; if (k < 0.45 && you.aim && !you.aim.dead) { var gap = Math.hypot(you.aim.s - you.s, you.aim.v - you.v) - you.aim.r - 1.2; if (gap > 0) { you.s += Math.cos(you.yaw) * Math.min(gap * 9, 11) * dt; you.v += Math.sin(you.yaw) * Math.min(gap * 9, 11) * dt; } } else if (k < 0.45) { you.s += Math.cos(you.yaw) * 2.6 * dt; you.v += Math.sin(you.yaw) * 2.6 * dt; }
        fig.pose(P.swing(k, you.m.dir), 30, dt); slash.material.uniforms.k.value = k;
        if (!you.done && k > 0.4) { you.done = true; var hv = st === 'heavy', reach = hv ? 3.2 : you.i === 2 ? 2.9 : 2.5, arc = hv ? 0.75 : 1.35, dm = you.m.dmg * (you.edge > 0 ? 1.5 : 1); sfx.swing(hv ? 0 : you.i);
          alive().forEach(function (f) { if (f.kind === 'skein' && f.h > 3.4) return; if (Math.hypot(f.s - you.s, f.v - you.v) - f.r < reach && Math.abs(wrap(Math.atan2(f.v - you.v, f.s - you.s) - you.yaw)) < arc) { hurtFoe(f, dm, { big: hv || you.i === 2, push: hv ? 9 : you.i === 2 ? 7 : 3, poise: hv ? 1.7 : 1 }); hit = true; } });
          orbs.forEach(function (o) { if (o.life > 0 && !o.mine && Math.hypot(o.s - you.s, o.v - you.v) < reach + 0.7 && Math.abs(wrap(Math.atan2(o.v - you.v, o.s - you.s) - you.yaw)) < arc + 0.3) { o.mine = true; o.sp = 21; o.life = 2.2; var tf = nearest(26, you.yaw, 1.2); o.a = tf ? Math.atan2(tf.v - o.v, tf.s - o.s) : you.yaw; o.prey = tf; o.m.material.color.copy(C1).multiplyScalar(5); sfx.perfect(); hit = true; } });
          if (hv) { sfx.slam(); ring(you.s + Math.cos(you.yaw) * 1.8, you.v + Math.sin(you.yaw) * 1.8, 3, 0.35, 1); shake(0.2); } if (hit) { g.stop = hv ? 0.085 : 0.045; shake(hv ? 0.28 : 0.1); } }
        if (you.queue && k > 0.66 && st === 'atk') attack((you.i + 1) % 3, face); else if (k >= 1) { you.st = 'free'; you.combo = 0.35; slash.visible = false; you.md = you.yaw; }
      }
      if (st === 'hurt') { fig.pose(P.hurt(), 20, dt); slash.visible = false; if (you.t > 0.32) you.st = 'free'; }
      if (st === 'cast') { fig.pose(calling.p === 'oath' ? P.kneel() : P.raise(), 16, dt); if (you.t > 0.5) you.st = 'free'; }
      if (st === 'heal') { fig.pose(P.kneel(), 9, dt); if (!you.healed && you.t > 0.6) { you.healed = true; you.hp = Math.min(you.max, you.hp + you.max * (0.42 + boon.breath)); sparks(you.s, you.v, 1.2, 30, 3, 0xbfffe0, 0.16, 1); G.uPulse.value = 0.5; } if (you.t > 0.9) you.st = 'free'; }
    }
    if (you.glass > 0) { you.gt = (you.gt || 0) - dt; for (var q = 0; q < 2; q++) { var ga = g.t * 3.4 + q * PI; US.point(you.s + Math.cos(ga) * 2.6, you.v + Math.sin(ga) * 2.6, 1 + Math.sin(g.t * 5 + q) * 0.6, p3); fx.spawn(p3.x, p3.y, p3.z, 0, 0, 0, C1, 0.5, 0.28, 0, 0); } if (you.gt <= 0) { you.gt = 0.45; area(you.s, you.v, 3.1, 9, { push: 3, power: false }); } }
    alive().forEach(function (f) { if (f.kind === 'skein' || st === 'dash' || f.st === 'rise') return; var x = you.s - f.s, y = you.v - f.v, l = Math.hypot(x, y), m = f.r + 0.35; if (l < m && l > 0.001 && you.h < f.mid * 1.6) { you.s += x / l * (m - l); you.v += y / l * (m - l); } });
    stones.forEach(function (o) { if (Math.abs(o.s - you.s) > 3 || you.h > 2) return; var x = you.s - o.s, y = you.v - o.v, l = Math.hypot(x, y), m = 0.35 + o.r; if (l < m && l > 0.001) { var w = (x * Math.sin(you.md) - y * Math.cos(you.md) > 0 ? -1 : 1) * dt * you.sp * 0.4; you.s += x / l * (m - l) + y / l * w; you.v += y / l * (m - l) - x / l * w; } });
    you.s = clamp(you.s, g.lo + 0.5, g.hi - 0.5); you.v = clamp(you.v, -US.EDGE, US.EDGE); US.stand(fig.root, you.s, you.v, you.h, you.yaw); slash.position.copy(fig.root.position); slash.quaternion.copy(fig.root.quaternion);
    var fu = fig.mat.uniforms; fu.uHit.value = you.hit * 0.5; fu.uSway.value = damp(fu.uSway.value, st === 'dash' ? 1.2 : clamp(you.sp / 6.5, 0, 1) * 0.75, 8, dt); fu.uEmK.value = 2.4 + you.power * 1.6 + (you.edge > 0 ? 3 : 0); if (st === 'dead') fu.uDis.value = Math.min(1.2, you.t * 0.45);
  }

  /* ---------------------------------------------------------------- those on your side */
  function friends(dt) {
    if (decoy.t > 0) { decoy.t -= dt; US.stand(decoy.fig.root, decoy.s, decoy.v, 0, decoy.yaw); decoy.fig.pose(P.idle(g.t * 2), 8, dt); decoy.fig.mat.uniforms.uHit.value = 0.25 + 0.15 * Math.sin(g.t * 12); if (decoy.t <= 0) { decoy.fig.root.visible = false; area(decoy.s, decoy.v, 6, 70 * (1 + boon.insight), { big: true, push: 9 }); ring(decoy.s, decoy.v, 6.5, 0.6, 1); sfx.slam(); shake(0.5); sparks(decoy.s, decoy.v, 1, 70, 9, C1, 0.2, 0.9); } }
    [[pack, 7.5, 15, 1.3, 0.8], [ally, 4.4, 34, 2.9, 1.6]].forEach(function (q) {
      var a = q[0], fg = a.fig; if (a.t <= 0) return; a.t -= dt; a.cd -= dt; if (a.t <= 0) { fg.root.visible = false; sparks(a.s, a.v, 1, 40, 5, C1, 0.2, 1); return; }
      var tf = null, b = 1e9; alive().forEach(function (f) { var d = Math.hypot(f.s - a.s, f.v - a.v) - f.r; if (d < b && f.st !== 'rise') { b = d; tf = f; } }); var ts = tf ? tf.s : you.s, tv = tf ? tf.v : you.v, d = Math.hypot(ts - a.s, tv - a.v), an = Math.atan2(tv - a.v, ts - a.s), go = d > q[3] + (tf ? tf.r : 2) && !(a.sw > 0);
      a.yaw = turn(a.yaw || 0, an, 8, dt); if (go) { a.s += Math.cos(an) * q[1] * dt; a.v += Math.sin(an) * q[1] * dt; a.ph = (a.ph || 0) + dt * (a === pack ? 12 : 6); }
      if (tf && !go && a.cd <= 0) { a.cd = q[4]; a.sw = 0.8; a.hitd = false; } if (a.sw > 0) { a.sw -= dt; if (!a.hitd && a.sw < 0.42) { a.hitd = true; if (tf && d < q[3] + tf.r + 1) hurtFoe(tf, q[2], { s: a.s, v: a.v, power: false, big: a === ally }); } }
      a.s = clamp(a.s, g.lo + 0.5, g.hi - 0.5); US.stand(fg.root, a.s, a.v, 0, a.yaw); if (a === pack) fg.gait(a.ph || 0, go ? 1 : 0.1, a.sw > 0.4 ? 1 : 0); else { fg.pose(a.sw > 0 ? P.swing(1 - a.sw / 0.8, 1) : go ? P.run(a.ph, 0.7) : P.idle(g.t), 14, dt); var du = fg.mat.uniforms.uDis; du.value = Math.max(0, du.value - dt); a.hit = Math.max(0, (a.hit || 0) - dt * 6); fg.mat.uniforms.uHit.value = a.hit * 0.5; }
    });
    if (g.guns) g.guns = g.guns.filter(function (x) { x.t -= dt; if (x.t < 0.3) for (var j = 0; j < 3; j++) { US.point(x.s, x.v, x.t * 60 + j * 0.8, p3); fx.spawn(p3.x, p3.y, p3.z, 0, 0, 0, C2, 0.3, 0.35, 0, 0); } if (x.t > 0) return true; area(x.s, x.v, 3.4, 26 * (1 + boon.insight), { big: true, push: 7, poise: 0.7 }); sparks(x.s, x.v, 0.3, 46, 10, C2, 0.24, 0.8); sfx.slam(); shake(0.4); return false; });
    if (g.well) { var w = g.well; w.t -= dt; w.tick -= dt; alive().forEach(function (f) { if (f.kind === 'warden') return; var x = w.s - f.s, y = w.v - f.v, l = Math.hypot(x, y); if (l < 13 && l > 0.5) { f.s += x / l * 7 * dt; f.v += y / l * 7 * dt; } }); if (w.tick <= 0) { w.tick = 0.4; area(w.s, w.v, 3.2, 12 * (1 + boon.insight), { push: 0, power: false }); }
      for (var i = 0; i < 4; i++) { var a = Math.random() * TAU, r = 2 + Math.random() * 3; US.point(w.s + Math.cos(a) * r, w.v + Math.sin(a) * r, 0.4 + Math.random() * 2.4, p3); US.dirToWorld(w.s, -Math.cos(a) * r * 1.8 - Math.sin(a) * 3, -Math.sin(a) * r * 1.8 + Math.cos(a) * 3, 0, q3); fx.spawn(p3.x, p3.y, p3.z, q3.x, q3.y, q3.z, C1, 0.55, 0.2, 0, 0); } if (w.t <= 0) { g.well = null; ring(w.s, w.v, 5, 0.5, 1); } }
  }
  function shots(dt, fdt) {
    orbs.forEach(function (o) {
      if (o.life <= 0) return; var d = o.mine ? dt : fdt; o.life -= d; if (o.prey && !(o.prey.dead)) { var a = Math.atan2(o.prey.v - o.v, o.prey.s - o.s); if (o.mine || Math.abs(wrap(a - o.a)) < 1.2) o.a = turn(o.a, a, o.mine ? 9 : 0.75, d); o.h = damp(o.h, (o.mine ? o.prey.h + o.prey.mid : (o.prey.h || 0) * 0.4 + 1.1), 2.4, d); }
      o.s += Math.cos(o.a) * o.sp * d; o.v += Math.sin(o.a) * o.sp * d; US.point(o.s, o.v, o.h, o.m.position); o.m.scale.setScalar(1 + Math.sin(g.t * 20) * 0.12); if (Math.random() < 0.7) fx.spawn(o.m.position.x, o.m.position.y, o.m.position.z, 0, 0, 0, o.mine ? C1 : C2, 0.35, 0.3, 0, 0);
      var boom = o.life <= 0 || Math.abs(o.v) > US.HW + 4;
      if (o.mine) alive().some(function (f) { if (Math.hypot(f.s - o.s, f.v - o.v) < f.r + 0.6) { hurtFoe(f, 34, { s: o.s, v: o.v, big: true }); return (boom = true); } });
      else { var pr = [you, ally, decoy].filter(function (x) { return x === you || x.t > 0; }); pr.some(function (x) { if (Math.hypot(x.s - o.s, x.v - o.v) < 0.62 && Math.abs((x.h || 0) + 1 - o.h) < 1.15) { if (strike(x, 13, o)) boom = true; return boom; } }); }
      if (boom) { o.life = 0; o.m.visible = false; sparks(o.s, o.v, o.h, 14, 4, C2, 0.16, 0.4); }
    });
    var w = warden.owner && warden.owner.wave; if (w) { w.r += 9.5 * fdt; if (!w.hit && Math.abs(Math.hypot(you.s - w.s, you.v - w.v) - w.r) < 0.55) { if (you.h < 0.55) { if (hurtYou(16, w)) w.hit = true; } } if (w.r > 15) warden.owner.wave = null; }
  }

  /* ---------------------------------------------------------------- the shape of a trial */
  function wave(i) {
    var s = arena(i), n = 3 + Math.min(4, i + Math.floor(rung / 2)), mix = i === 0 ? ['husk', 'husk', 'hound'] : i === 1 ? ['husk', 'skein', 'hound'] : ['hound', 'skein', 'husk', 'husk'];
    for (var j = 0; j < n; j++) { var a = j / n * TAU + rnd(); spawn(mix[j % mix.length], s + 2 + Math.cos(a) * 9, Math.sin(a) * 6.5, 0.2 + j * 0.35) || spawn('husk', s + 6, 0, j * 0.4); }
    g.left = i > 0 && rung + i > 2 ? Math.min(4, 1 + i) : 0;                       // a second breath of them, later on
  }
  function director(dt) {
    var i = g.verse, s = arena(i);
    if (g.phase === 'walk') { g.hi = s + 24; if (you.s > s - 13) { g.lo = s - 24; if (i < VERSES) { g.phase = 'fight'; wave(i); ctx.hud.center(ORD[i] + ' verse', i === 0 ? 'What fell' : ['', 'What followed', 'What stayed', 'What remembers', 'What you brought'][i]); ctx.hud.objective(ORD[i] + ' verse of ' + VERSES, 'Quiet everything here'); }
        else { g.phase = 'warden'; g.intro = 3.2; warden.owner = spawn('warden', s + 7, 0, 0.2); sfx.slam(); ctx.hud.center('The warden', theme.warden, 4200); ctx.hud.objective(theme.warden, crossing ? 'Win, and you cross over' : 'Win, and go back up with something'); } if (walls[i]) back1.want = 1; } }
    if (g.phase === 'fight') { if (g.left > 0 && alive().length <= 1) { for (var j = 0; j < g.left; j++) spawn(rnd() < 0.4 ? 'hound' : rnd() < 0.5 ? 'skein' : 'husk', s + 4 + rnd() * 10, (rnd() - 0.5) * 13, j * 0.3); g.left = 0; }
      g.quiet = (g.quiet || 0) + dt; if (g.quiet > 22) { g.quiet = 0; alive().forEach(function (f, n) { f.s = you.s + Math.cos(cam.yaw) * 5 + n; f.v = clamp(you.v + Math.sin(cam.yaw) * 5 + (n % 2 ? 2 : -2), -US.EDGE, US.EDGE); f.st = 'rise'; f.t = 0; }); }
      if (!alive().length) { g.phase = 'walk'; walls[i].want = 0; g.verse++; back1.want = 0; sfx.open(); G.uPulse.value = 1; you.hp = Math.min(you.max, you.hp + you.max * 0.22); if (g.verse === VERSES) you.vials = Math.max(you.vials, 2); ctx.hud.say('', LINES[(seed + i) % 5]); ctx.hud.objective(g.verse < VERSES ? 'Walk on' : 'Something is waiting', 'The way is open'); } }
    walls.concat([back1]).forEach(function (w) { w.on = damp(w.on, w.want, 3, dt); w.m.material.uniforms.uOn.value = w.on; w.m.visible = w.on > 0.02; });
  }
  var back1;
  function win() { if (g.over) return; g.over = true; g.slow = 0.22; g.slowT = 1.6; shake(1); G.uPulse.value = 1; foes.forEach(function (f) { if (!f.dead) { f.dead = true; f.st = 'die'; f.t = 0; } }); orbs.forEach(function (o) { o.life = 0; o.m.visible = false; }); sfx.open(); setTimeout(end, 4200, true); }
  function lose() { if (g.over) return; g.over = true; setTimeout(end, 3000, false); }
  function end(won) {
    var luck = clamp((won ? 0.35 : 0) + g.perfect * 0.05 + (1 - Math.min(1, g.hurtN / (you.max * 2.2))) * 0.45 + boon.fortune, 0, 1), r = T.trialDone({ world: world, won: won, crossing: crossing, depth: g.verse + (won ? 1 : 0), luck: luck, warden: theme.warden }), pay = won ? Math.round((90 + rung * 45) * (crossing ? 2 : 1)) : 0;
    if (pay) OASIS.wallet.earn(pay, 'A trial on the Underside', 'oasis'); ctx.hud.root.classList.remove('on'); boxes.boss.classList.remove('on'); boxes.pw.style.display = 'none'; ctx.setUI(true); g.result = r;
    var h = won ? (r.rung ? 'You crossed over' : 'You came back') : 'You were turned back', x = won ? (r.rung ? 'You went under as one thing and came up as another.' : theme.warden + ' is quiet. ' + W.name + ' sleeps a little easier.') : (g.verse ? 'You cleared ' + g.verse + (g.verse > 1 ? ' verses' : ' verse') + ' before the strip turned you over.' : 'The strip turned you over. It is not finished with you.') + ' Nothing you own was lost.';
    var el = document.createElement('div'); el.className = 'us-end'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', h); el.style.setProperty('--c', W.hue);
    function got(t, d, s, c) { return '<div class="us-get"' + (c ? ' style="--c:' + c + '"' : '') + '><b>' + esc(t) + '</b><p>' + esc(d) + '</p>' + (s ? '<small>' + esc(s) + '</small>' : '') + '</div>'; }
    var gr = r.keep && T.GRADE[r.keep.g]; el.innerHTML = '<div><h1>' + h + '</h1><p>' + esc(x) + '</p>' + (r.rung ? got('You are ' + r.rung.t, 'Your resonance can climb again, up to ' + r.rung.cap + '.', '') : '') + (r.calling ? got(r.calling.t, r.calling.x, r.calling.y, '#ffd98a') : '') + (r.keep ? got(r.keep.name, 'A ' + gr[0] + ' keepsake. ' + T.BOON[r.keep.b].t + ' +' + (r.keep.v * 100).toFixed(1) + '% in every world.' + (r.keep.kind === 'bell' ? ' Ring it here with B and the warden fights beside you.' : ''), T.worn().some(function (k) { return k.id === r.keep.id; }) ? 'You are wearing it now' : 'Kept in the Atlas, where you can wear it', gr[1]) : '') + got('+' + r.xp + ' resonance' + (pay ? '  ·  +' + pay + ' OC' : ''), g.kills + ' quieted, ' + g.perfect + ' perfect ' + (g.perfect === 1 ? 'dodge' : 'dodges'), '') + '<nav><button class="hi" data-a="back">Go back up</button><button data-a="again">Go down again</button></nav></div>';
    document.body.appendChild(el); requestAnimationFrame(function () { el.classList.add('on'); }); el.querySelector('.hi').focus();
    el.addEventListener('click', function (e) { var a = e.target.dataset && e.target.dataset.a; if (a === 'back') { try { sessionStorage.removeItem('oasis.under'); } catch (er) {} location.href = back; } if (a === 'again') { try { ask.world = world; ask.crossing = T.crossingReady() && !!ask.crossing; ask.back = back; sessionStorage.setItem('oasis.under', JSON.stringify(ask)); } catch (er) {} location.reload(); } });
  }

  /* ---------------------------------------------------------------- HUD */
  var boxes = {}, bars = {};
  function hudBuild() {
    var h = ctx.hud; bars.hp = h.bar('hp', 'Life', '#f2f5fb'); bars.br = h.bar('br', 'Breath', W.hue); h.crosshair(false); h.compass(false);
    var b = document.createElement('div'); b.className = 'us-boss'; b.style.setProperty('--c', theme.glow); b.innerHTML = '<span></span><i><u></u></i><i><u></u></i>'; b.firstChild.textContent = theme.warden; document.body.appendChild(b); boxes.boss = b; boxes.bu = b.querySelectorAll('u');
    var p = document.createElement('div'); p.className = 'us-power'; p.style.setProperty('--c', W.hue); p.innerHTML = (bell ? '<div data-k="b"><b><span>B</span></b>Bell</div>' : '') + '<div data-k="e"><b><span>E</span></b><em></em></div>' + (calling ? '<div data-k="q"><b><span>Q</span></b>' + esc(calling.t.replace('The ', '')) + '</div>' : ''); document.body.appendChild(p); boxes.pw = p; ['b', 'e', 'q'].forEach(function (k) { boxes[k] = p.querySelector('[data-k="' + k + '"]'); });
  }
  function hudTick(dt) {
    bars.hp.set(you.hp / you.max, Math.ceil(you.hp)); bars.hp.tick(dt); bars.br.set(you.breath); bars.br.tick(dt); var o = warden.owner, on = !!o && g.phase === 'warden' && !g.over; boxes.boss.classList.toggle('on', on); if (o) { boxes.bu[0].style.transform = 'scaleX(' + clamp(o.hp / o.max, 0, 1) + ')'; boxes.bu[1].style.transform = 'scaleX(' + clamp(1 - o.poise / o.poiseMax, 0, 1) + ')'; }
    if (boxes.q) { boxes.q.style.setProperty('--f', you.power); boxes.q.classList.toggle('full', you.power >= 1); } boxes.e.style.setProperty('--f', you.vials / 3); boxes.e.classList.toggle('none', !you.vials); boxes.e.querySelector('em').textContent = 'Mend ' + you.vials; if (boxes.b) boxes.b.classList.toggle('none', !!you.rang), boxes.b.style.setProperty('--f', you.rang ? 0 : 1);
  }

  /* ---------------------------------------------------------------- camera, lights, shadows */
  var cp = new THREE.Vector3(), ct = new THREE.Vector3(), cu = new THREE.Vector3(), snapCam = true;
  function camera(dt) {
    var L = ctx.input.look(dt); cam.yaw -= L.x; cam.pitch = clamp(cam.pitch + L.y, -0.25, 1.15); if (ctx.input.mouse.wheel) cam.d = clamp(cam.d + ctx.input.mouse.wheel * 0.5, 4, 10);
    if (g.lock && !g.lock.dead) { cam.yaw = turn(cam.yaw, Math.atan2(g.lock.v - you.v, g.lock.s - you.s), 5, dt); cam.pitch = damp(cam.pitch, g.lock.kind === 'warden' ? 0.16 : 0.3, 3, dt); } else g.lock = null;
    var d = cam.d + (g.phase === 'warden' ? 1.6 : 0), c = Math.cos(cam.pitch), ts = you.s, tv = you.v, th = 1.45 + you.h * 0.7;
    if (g.intro > 0 && warden.owner) { var m = Math.min(1, g.intro, 3.2 - g.intro) * 0.55; ts += (warden.owner.s - ts) * m; tv += (warden.owner.v - tv) * m; th += 1.4 * m; d += 1.5 * m; }
    var cs = ts - Math.cos(cam.yaw) * d * c, cv = clamp(tv - Math.sin(cam.yaw) * d * c, -US.HW - 3, US.HW + 3), ch = Math.max(0.45, th + Math.sin(cam.pitch) * d); cs -= Math.sin(cam.yaw) * 0.0;
    US.point(cs, cv, ch, p3); US.point(ts + Math.cos(cam.yaw) * 1.2, tv + Math.sin(cam.yaw) * 1.2, th + 0.15, q3); US.frame(cs, fr); if (snapCam) { cp.copy(p3); ct.copy(q3); cu.copy(fr.n); snapCam = false; }
    var k = 1 - Math.exp(-14 * dt); cp.lerp(p3, k); ct.lerp(q3, 1 - Math.exp(-18 * dt)); cu.lerp(fr.n, k).normalize(); var C = ctx.camera; C.position.copy(cp); cam.sh = Math.max(0, cam.sh - dt * 1.9); var a = cam.sh * cam.sh * 0.42 * (OASIS.settings.get('cameraShake') === false ? 0 : 1); C.up.copy(cu); if (a > 0.001) { C.position.x += Math.sin(g.t * 61) * a; C.position.y += Math.sin(g.t * 73 + 1) * a; C.position.z += Math.sin(g.t * 67 + 2) * a; } C.lookAt(ct);
    var base = OASIS.settings.get('fov') || 75; cam.fov = damp(cam.fov, you.st === 'dash' ? 8 : g.slow < 0.9 ? -5 : 0, 9, dt); C.fov = Math.min(base, 72) + cam.fov; C.updateProjectionMatrix();
  }
  function lights() {
    var lp = G.uLP.value, lc = G.uLC.value, n = 0; function put(s, v, h, w, c, m) { if (n > 7) return; US.point(s, v, h, p3); lp[n].set(p3.x, p3.y, p3.z, w); lc[n].set(c.r * m, c.g * m, c.b * m); n++; }
    put(you.s, you.v, you.h + 1.9, 0.9, C1, 1.1 + you.power * 0.6); if (slash.visible) put(you.s + Math.cos(you.yaw) * 1.6, you.v + Math.sin(you.yaw) * 1.6, 1.3, Math.max(0, 1 - Math.abs(slash.material.uniforms.k.value - 0.45) * 3) * 3, C2, 1.6);
    orbs.forEach(function (o) { if (o.life > 0) put(o.s, o.v, o.h, 1.6, o.mine ? C1 : C2, 1.6); }); if (warden.owner && !warden.owner.dead) put(warden.owner.s, warden.owner.v, 3.4, 2.2, C2, 1.2); if (g.well) put(g.well.s, g.well.v, 1, 4, C1, 2); foes.forEach(function (f) { if (f.kind === 'skein' && f.st !== 'rise') put(f.s, f.v, f.h, f.st === 'charge' ? 0.8 + f.t * 2 : 0.7, C2, 1.2); }); while (n < 8) lp[n++].w = 0;
    var cc = strip.caps, i = 0; function cap(s, v, r, h) { if (i < 16) cc[i++].set(s, v, r, h); } cap(you.s, you.v, 0.55, you.h); if (ally.t > 0) cap(ally.s, ally.v, 0.8, 0); if (pack.t > 0) cap(pack.s, pack.v, 0.6, 0); foes.forEach(function (f) { if (f.st !== 'die' && f.t > 0) cap(f.s, f.v, f.r * 1.25, f.h); }); stones.forEach(function (o) { if (Math.abs(o.s - you.s) < 13) cap(o.s, o.v, o.r * 1.3, 0); }); while (i < 16) cc[i++].z = 0;
    strip.uniforms.uYou.value.set(you.s, you.v); var w = warden.owner && warden.owner.wave, rr = rings.slice(0, w ? 3 : 4); if (w) rr.push({ s: w.s, v: w.v, r: w.r, kind: 1.6, w: 1 }); for (i = 0; i < 4; i++) { var q = rr[i]; if (q) strip.rings[i].set(q.s, q.v, q.r, q.kind); else strip.rings[i].w = 0; }
  }

  function readInput() {
    var i = ctx.input, m = i.mouse, live = !i.suspended && !g.over; if (US.bot) return US.bot(g, you, alive());
    if (live && (i.hit('Tab') || i.padHit(11) || m.hit[1])) g.lock = g.lock ? null : nearest(24, cam.yaw, 1.6);
    return { move: live ? i.move() : { x: 0, y: 0 }, light: live && (!!m.hit[0] || i.padHit(2)), lightHeld: false, heavy: live && (!!m.hit[2] || i.padHit(3) || i.hit('KeyF')), dash: live && (i.hit('ShiftLeft') || i.hit('ShiftRight') || i.padHit(1)), jump: live && (i.hit('Space') || i.padHit(0)), power: live && (i.hit('KeyQ') || i.padHit(5)), heal: live && (i.hit('KeyE') || i.padHit(4)), bell: live && (i.hit('KeyB') || i.padHit(12)) };
  }
  function sim(real) {
    if (g.stop > 0) { g.stop -= real; return 0.0001; } if (g.slowT > 0) { g.slowT -= real; if (g.slowT <= 0) g.slow = 1; } var dt = real * g.slow, inp = readInput(); g.t += dt; G.uT.value = g.t; g.still = Math.max(0, g.still - dt); if (g.intro > 0) g.intro -= real; var fdt = dt * (g.still > 0 ? 0.18 : 1);
    var busy = foes.filter(function (f) { return f.st === 'claw' || f.st === 'crouch' || f.st === 'leap'; }).length; if (g.phase === 'warden' && g.intro > 0.4) inp.light = inp.heavy = false;
    youStep(dt, inp); foes.slice().forEach(function (f) { foeStep(f, fdt, busy); }); friends(dt); shots(dt, fdt); if (!g.over) director(dt);
    rings = rings.filter(function (r) { r.t += dt; if (!r.tell) r.r = r.r1 * (1 - Math.pow(1 - r.t / r.life, 2)); return r.t < r.life; }); G.uPulse.value = Math.max(0, G.uPulse.value - dt * 0.8); g.red = Math.max(0, (g.red || 0) - dt * 2); return dt;
  }
  US.sim = sim; US.set = { arena: arena, cam: cam, end: end, hurtYou: hurtYou, power: power };

  K.start({
    id: 'underside', name: 'The Underside', root: '../../',
    stage: { fov: 68, near: 0.08, far: 1400, bloom: { strength: 0.55, radius: 0.7, threshold: 0.95 }, grade: { uVignette: 0.26, uExposure: 1.12 } },
    controls: [['W A S D', 'Move'], ['Left click', 'Strike, up to three in a row'], ['Right click or F', 'Heavy strike'], ['Shift', 'Dodge. Late is better'], ['Space', 'Jump, over shockwaves too'], ['Q', calling ? calling.t : 'Your calling, once you have one'], ['E', 'Mend'], ['Tab', 'Hold your eyes on one foe'], ['B', 'Ring a warden\'s bell, if you wear one']].map(function (r) { return '<b>' + esc(r[0]) + '</b><span>' + esc(r[1]) + '</span>'; }).join(''),
    links: [{ label: 'Leave the trial', go: function () { location.href = back; } }],
    build: function (c) {
      ctx = c; US.buildSky(c.scene, theme, G); strip = US.buildStrip(c.scene, theme, G); stones = US.buildRuins(c.scene, theme, G, rnd); fx = K.Particles(c.scene, 1800);
      you = { s: 30, v: 0, h: 0, vs: 0, vv: 0, vh: 0, yaw: 0, md: 0, sp: 0, ph: 0, st: 'free', t: 0, max: Math.round((100 + rung * 12) * (1 + boon.guard)), breath: 1, power: 0, vials: 3, inv: 0, hit: 0, glass: 0, i: 0, mid: 1.1, r: 0.35 }; you.hp = you.max;
      function add(f) { f.root.visible = false; c.scene.add(f.root); return f; } fig = add(US.Traveller(G, W.hue)); fig.root.visible = true; decoy = { fig: add(US.Traveller(G, W.hue2 || W.hue)), t: 0, s: 0, v: 0, h: 0 }; pack = { fig: add(US.Hound(G, W.hue)), t: 0, s: 0, v: 0, h: 0 }; ally = { fig: add(US.Ally(G, W.hue)), t: 0, s: 0, v: 0, h: 0 };
      for (var i = 0; i < 7; i++) pool.husk.push({ fig: add(US.Husk(G, theme.glow)) }); for (i = 0; i < 5; i++) pool.hound.push({ fig: add(US.Hound(G, theme.glow)) }); for (i = 0; i < 4; i++) pool.skein.push({ fig: add(US.Skein(G, theme.glow)) }); warden = add(US.Warden(G, theme.glow, rung));
      var og = new THREE.IcosahedronGeometry(0.2, 2); for (i = 0; i < 18; i++) { var om = new THREE.Mesh(og, new THREE.MeshBasicMaterial({ color: 0xffffff })); om.visible = false; om.frustumCulled = false; c.scene.add(om); orbs.push({ m: om, life: 0 }); }
      slash = arcMesh(); c.scene.add(slash); g.hi = arena(0) + 24; for (i = 0; i < VERSES; i++) walls.push(wall(arena(i) + 24)); back1 = wall(24.5); drone = A.loop({ type: 'lowpass', vol: 0.4, freq: 130, q: 3, lfo: 0.07, bus: 'amb' }); wind = A.loop({ type: 'bandpass', vol: 0.14, freq: 700, q: 0.8, lfo: 0.13, bus: 'amb' }); hudBuild(); lights(); camera(0.016);
    },
    ready: function () { ctx.hud.center('The Underside of', W.name, 4200); ctx.hud.say('', theme.line, 6500); ctx.hud.objective(crossing ? 'A crossing' : 'A descent', VERSES + ' verses, then the warden. Walk on'); if (!T.trials()) setTimeout(function () { ctx.hud.toast('Click to strike, Shift to dodge, E to mend'); }, 5000); },
    update: function (dt) { if (!strip) return; var d = sim(dt); fx.update(d, ctx.stage.height * 0.9); camera(dt); lights(); hudTick(dt); music(dt); var gu = ctx.stage.grade.uniforms; gu.uDamage.value = (g.red || 0) * 0.5 + (you.hp < you.max * 0.25 ? 0.14 + 0.06 * Math.sin(g.t * 5) : 0); gu.uCA.value = 0.0012 + (g.red || 0) * 0.005; }
  });
})(window.OASIS, window.US);
