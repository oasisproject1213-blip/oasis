/* =====================================================================================
   SHATTERED EXPANSE · people. Townsfolk of the three factions going about their day, named merchants and
   quest givers, and the Vey corsairs who fight (cutters, slingers, lieutenants, Warlord Saric Vey).
   Everyone is a K.Crowd humanoid, so a hundred and fifty people cost about twenty draw calls.
   SE.enemies holds everything you can fight (folk + beasts register here).
   ===================================================================================== */
(function () {
  'use strict';
  var SE = window.SE, K = OASIS.Kit, PI = Math.PI, P = SE.PLACES, V3 = THREE.Vector3;
  SE.enemies = [];

  var SKINS = ['#c89670', '#a8744e', '#8a5a3a', '#e0b896', '#6a4428', '#b8845e', '#d8a880'];
  var LOOKS = {
    wellkeeper: { tops: ['#d9ceb6', '#c9bda2', '#b9c0b4', '#cdb898'], coats: ['#3d6f74', '#4f7c78', '#8a9688', '#5d6f7a'], hats: ['#ddd3bd', '#c6b792', '#6f8f8c', '#b9a88a'] },
    saffir: { tops: ['#cdb68a', '#d8c7a4', '#a8683f', '#b99a72', '#8f5f4a'], coats: ['#7d4a33', '#8a6a3c', '#5b4a4e', '#6d3f36', '#9a7a52'], hats: ['#b58d4e', '#c9b48c', '#8a4f38', '#a8763c', '#d2c4a4'] },
    traveller: { tops: ['#8f8062', '#766a58', '#a0906f', '#6e705f'], coats: ['#55483a', '#6d604a', '#4d5560', '#5e4a3e'], hats: ['#c9b996', '#9a8a6c', '#7a6a58', '#b0a08a'] },
    vey: { tops: ['#4a2f2a', '#40302a', '#54382e'], coats: ['#3a201c', '#2e2420', '#46302a'], hats: ['#67302a', '#5a3a2c', '#3c3230'] }
  };
  var NAMES = ['Amar', 'Sefa', 'Idris', 'Noor', 'Tamsin', 'Kael', 'Rahi', 'Yusra', 'Oren', 'Lisane', 'Hadi', 'Zeren', 'Imani', 'Teo', 'Calla', 'Rumi', 'Daro', 'Nashe', 'Ibb', 'Sorrel', 'Fenna', 'Mirza', 'Joram', 'Asha'];
  var CHATTER = {
    ashwell: ['The well gives less each season. Elder Imra says the water is "going home".', 'Fill your canteen before you go. The sand does not forgive.', 'Have you seen the Wellhouse dome at dawn? Like the sky came down to drink.', 'A Wellkeeper never sells water. We only share it.'],
    meridan: ['Salt is cheap here and dear at Kettle Rest. Do the sums, friend.', 'House Saffir taxes everything but shade.', 'The Vey took another caravan on the Red Gully road.', 'Glass from the Basin sells for a fortune in the palace.', 'My grandfather saw rain once. He never stopped talking about it.'],
    kettle: ['Every road in the Expanse passes through this courtyard eventually.', 'A scholar is asking about humming stones in the ruins. Mad, if you ask me.', 'Sandstorms come from the west. When the sky turns brown, get under a roof.', 'Spice is half the price here. Silk is double.'],
    gully: [], kesh: []
  };
  SE.CHATTER = CHATTER;

  SE.Folk = function (c) {
    var scene = c.scene;
    var crowd = SE.cast;
    var F = { crowd: crowd, towns: [], named: {}, vey: [] };
    var r = K.rng(808);
    function dress(fac, i, extra) {
      var L = LOOKS[fac], o = { skin: SKINS[i % SKINS.length], top: L.tops[i % L.tops.length], bottom: L.coats[(i + 1) % L.coats.length], hair: '#1a1410', shoes: '#3a2a1a', coat: L.coats[i % L.coats.length], hat: true, hatColor: L.hats[(i * 5 + 1) % L.hats.length], height: 0.94 + (i * 37 % 13) / 100 }, W = SE.wear(fac, i); o.mould = W.mould; o.face = W.face;
      if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
      return o;
    }
    // townsfolk wander between a few points of interest in their settlement
    function town(key, fac, n, radius) {
      var T = P[key];
      for (var i = 0; i < n; i++) {
        var p = crowd.add(dress(fac, i + key.length * 3, { prop: r() < 0.15, propColor: '#8a7a5a' }));
        if (!p) return;
        var a = r() * PI * 2, d = 6 + r() * radius, x = T.x + Math.cos(a) * d, z = T.z + Math.sin(a) * d; for (var tr = 0; tr < 20 && (SE.water(x, z) || SE.collide(new V3(x, 0, z), 0.6)); tr++) { a = r() * PI * 2; d = 6 + r() * radius; x = T.x + Math.cos(a) * d; z = T.z + Math.sin(a) * d; }
        var v = new V3(x, 0, z); SE.collide(v, 0.4); p.pos.set(v.x, SE.ground(v.x, v.z), v.z); p.yaw = r() * 6.28;
        F.towns.push({ p: p, town: key, fac: fac, r: radius, goal: null, wait: r() * 6, name: NAMES[(i + key.length) % NAMES.length], seed: i * 13 + key.length, stuck: 0 });
      }
    }
    town('ashwell', 'wellkeeper', 18, 48); town('meridan', 'saffir', 42, 95); town('kettle', 'traveller', 12, 16);
    // named people
    function named(key, name, x, z, yaw, fac, i, extra, role) {
      var p = crowd.add(dress(fac, i, extra)); var y = SE.stand(x, z, SE.ground(x, z) + 1.4); p.pos.set(x, y, z); p.yaw = yaw;
      F.named[key] = { p: p, name: name, seed: 200 + i, role: role || '', x: x, z: z, yaw: yaw };
      return F.named[key];
    }
    F.named.add = named;

    /* ------------------------------------------------ the Vey corsairs */
    var KINDS = {
      cutter: { hp: 46, dmg: 11, speed: 4.6, reach: 1.9, wind: 0.55, cd: 1.5, name: 'Vey Cutter', h: 1.0, xp: 1 },
      slinger: { hp: 32, dmg: 9, speed: 4.0, reach: 18, wind: 0.8, cd: 2.4, name: 'Vey Slinger', h: 0.95, ranged: true, xp: 1 },
      brute: { hp: 120, dmg: 22, speed: 3.6, reach: 2.3, wind: 0.9, cd: 2.2, name: 'Vey Breaker', h: 1.2, xp: 2 },
      lieutenant: { hp: 220, dmg: 18, speed: 4.8, reach: 2.2, wind: 0.6, cd: 1.3, name: 'Lieutenant Ossa', h: 1.12, xp: 4, boss: true },
      warlord: { hp: 520, dmg: 26, speed: 5.0, reach: 2.6, wind: 0.65, cd: 1.1, name: 'Warlord Saric Vey', h: 1.3, xp: 8, boss: true }
    };
    F.KINDS = KINDS;
    var stones = K.Particles(scene, 60, { normal: true });
    var proj = [];
    F.spawnVey = function (kind, x, z, home, tag) {
      var K0 = KINDS[kind], i = F.vey.length;
      var look = dress('vey', i, { prop: kind !== 'slinger', propColor: kind === 'warlord' ? '#c8b070' : '#9a9a9a', height: K0.h }), W = SE.wear('vey', i, kind); look.mould = W.mould; look.face = W.face; if (kind !== 'cutter' && kind !== 'slinger') look.hatColor = look.coat = null; if (kind !== 'cutter' && kind !== 'slinger') look.top = null;
      var p = crowd.add(look); if (!p) return null;
      p.pos.set(x, SE.ground(x, z), z); for (var tr = 0; tr < 6 && SE.collide(p.pos, 0.45, p.pos.y + 0.5); tr++); p.pos.y = SE.stand(p.pos.x, p.pos.z, p.pos.y + 1.2); x = p.pos.x; z = p.pos.z;
      var e = { p: p, pos: p.pos, kind: kind, K: K0, hp: K0.hp, maxHp: K0.hp, alive: true, r: 0.5 * K0.h, name: K0.name, boss: !!K0.boss, home: new V3(home ? home.x : x, 0, home ? home.z : z),
        st: 'idle', t: Math.random() * 3, cd: 1 + Math.random(), wind: 0, aggro: false, stagger: 0, tag: tag || '', faction: 'vey', yaw: 0, dead: 0, leash: kind === 'warlord' ? 60 : 45 };
      e.hit = function (dmg, from, heavy) {
        if (!e.alive) return;
        e.hp -= dmg; e.aggro = true; e.stagger = heavy ? 0.6 : 0.25; if (e.st === 'wind' && heavy) e.st = 'chase';
        if (from) { var d = e.pos.clone().sub(from).setY(0).normalize(); e.pos.addScaledVector(d, heavy ? 0.8 : 0.35); }
        if (e.hp <= 0) { e.alive = false; e.p.pose = 'fall'; e.p.poseT = 0; e.dead = 0; if (F.onKill) F.onKill(e); }
      };
      F.vey.push(e); SE.enemies.push(e);
      return e;
    };
    F.camp = function (center, list, tag) { list.forEach(function (k, i) { var a = i / list.length * PI * 2 + 0.4, d = 6 + (i % 3) * 6; F.spawnVey(k, center.x + Math.cos(a) * d, center.z + Math.sin(a) * d, center, tag); }); };

    /* ------------------------------------------------ update */
    var tmp = new V3(), REST = ['idle', 'talk', 'folded', 'idle', 'floor', 'talk', 'folded', 'work'];
    F.update = function (dt, hero, sky) {
      var hp = hero.pos, night = sky.night, storm = sky.storm;
      // townsfolk
      for (var i = 0; i < F.towns.length; i++) {
        var f = F.towns[i], p = f.p, T = P[f.town];
        var d2h = (p.pos.x - hp.x) * (p.pos.x - hp.x) + (p.pos.z - hp.z) * (p.pos.z - hp.z);
        if (d2h > 200 * 200) continue;
        // at night and in storms most people head home (indoors = out of sight)
        var home = (night > 0.6 && (i % 3)) || (storm > 0.6 && (i % 4));
        p.visible = !home || f.goal;
        if (f.talking > 0) { f.talking -= dt; p.speed = 0; p.pose = 'talk'; p.yaw = K.dampAngle(p.yaw, Math.atan2(hp.x - p.pos.x, hp.z - p.pos.z), 6, dt); continue; }
        if (!f.goal) {
          f.wait -= dt; p.speed = 0; p.pose = REST[(f.rest == null ? (f.rest = i * 7 % REST.length) : f.rest)];
          if (f.wait <= 0) { var a = Math.random() * PI * 2, d = 4 + Math.random() * f.r; f.goal = new V3(T.x + Math.cos(a) * d, 0, T.z + Math.sin(a) * d); f.stuck = 0; }
        } else {
          tmp.set(f.goal.x - p.pos.x, 0, f.goal.z - p.pos.z); var dist = tmp.length();
          if (dist < 1.2 || f.stuck > 3) { f.goal = null; f.rest = Math.floor(Math.random() * REST.length); f.wait = REST[f.rest] === 'floor' ? 25 + Math.random() * 30 : 3 + Math.random() * 9; continue; }
          var want = Math.atan2(tmp.x, tmp.z); p.yaw = K.dampAngle(p.yaw, want, 5, dt);
          var spd = 1.25 + (i % 4) * 0.12; p.speed = spd; p.pose = 'walk';
          var ox = p.pos.x, oz = p.pos.z;
          p.pos.x += Math.sin(p.yaw) * spd * dt; p.pos.z += Math.cos(p.yaw) * spd * dt;
          if (SE.collide(p.pos, 0.35, p.pos.y + 0.5)) { f.stuck += dt; p.yaw += 0.8 * dt * (i % 2 ? 1 : -1) * 3; }
          if (SE.water(p.pos.x, p.pos.z)) { p.pos.x = ox; p.pos.z = oz; f.goal = null; f.wait = 1; }
          // give the player room
          var dx = p.pos.x - hp.x, dz = p.pos.z - hp.z, dd = dx * dx + dz * dz; if (dd < 0.8) { var k = (0.9 - Math.sqrt(dd)) / Math.max(0.1, Math.sqrt(dd)); p.pos.x += dx * k; p.pos.z += dz * k; }
          p.pos.y = SE.stand(p.pos.x, p.pos.z, p.pos.y);
        }
        // glance at the player when near
        p.lookYaw = d2h < 25 ? Math.max(-0.8, Math.min(0.8, ((Math.atan2(hp.x - p.pos.x, hp.z - p.pos.z) - p.yaw + PI * 3) % (PI * 2)) - PI)) : 0;
      }
      // named people face the player when close
      Object.keys(F.named).forEach(function (k) { var n = F.named[k]; if (!n.p) return; var dx = hp.x - n.p.pos.x, dz = hp.z - n.p.pos.z, d = dx * dx + dz * dz; n.p.pose = n.talk > 0 ? 'talk' : (n.idlePose || 'idle'); if (n.talk > 0) n.talk -= dt; if (d < 36) n.p.yaw = K.dampAngle(n.p.yaw, Math.atan2(dx, dz), 4, dt); else n.p.yaw = K.dampAngle(n.p.yaw, n.yaw, 2, dt); });
      // corsairs
      for (var j = 0; j < F.vey.length; j++) updateVey(F.vey[j], dt, hero);
      // projectiles (sling stones)
      for (var q = proj.length - 1; q >= 0; q--) {
        var s = proj[q]; s.t += dt; s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt);
        stones.spawn(s.p.x, s.p.y, s.p.z, 0, 0, 0, 0x6a5a4a, 0.05, 0.22, 0, 0);
        if (s.p.distanceTo(tmp.set(hp.x, hp.y + 1.1, hp.z)) < 0.7) { if (hero.hurt(s.dmg, s.p)) { if (F.onPlayerHit) F.onPlayerHit(s.dmg); } proj.splice(q, 1); continue; }
        if (s.p.y < SE.ground(s.p.x, s.p.z) || s.t > 4) { proj.splice(q, 1); }
      }
      stones.update(dt, c.stage.height * 0.9);
      crowd.update(dt, c.camera);
    };
    function updateVey(e, dt, hero) {
      var p = e.p;
      if (!e.alive) { e.dead += dt; p.speed = 0; if (e.dead > 6) { p.visible = false; } return; }
      var hp = hero.pos, dx = hp.x - e.pos.x, dz = hp.z - e.pos.z, dist = Math.sqrt(dx * dx + dz * dz);
      if (dist > 220) { p.visible = false; return; } p.visible = true;
      e.t += dt; e.cd -= dt; e.stagger = Math.max(0, e.stagger - dt);
      var homeD = Math.hypot(e.pos.x - e.home.x, e.pos.z - e.home.z);
      if (!e.aggro && dist < (e.kind === 'slinger' ? 26 : 20) && !hero.dead && !hero.hidden) { e.aggro = true; if (F.onAggro) F.onAggro(e); }
      if (e.aggro && (homeD > e.leash || hero.dead)) { e.aggro = false; e.st = 'return'; }
      var want = Math.atan2(dx, dz);
      p.k = null;
      if (e.stagger > 0) { p.speed = 0; p.pose = 'hurt'; p.k = 1 - e.stagger / 0.6; }
      else if (!e.aggro) {
       
        if (homeD > 3) { var hw = Math.atan2(e.home.x - e.pos.x, e.home.z - e.pos.z); p.yaw = K.dampAngle(p.yaw, hw, 4, dt); move(e, 2.2, dt); p.pose = 'walk'; }
        else { p.speed = 0; p.pose = Math.sin(e.t * 0.3 + e.home.x) > 0.6 ? 'talk' : 'idle'; if (e.st === 'return') { e.st = 'idle'; e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.5); } }
      } else if (e.st === 'wind') {
        p.speed = 0; p.yaw = K.dampAngle(p.yaw, want, 3, dt); e.wind -= dt;
        p.pose = e.K.ranged ? 'aim' : 'attack'; p.swing = e.K.ranged ? null : e.swing; if (!e.K.ranged) { var wk = 1 - Math.max(0, e.wind) / e.K.wind; p.k = 0.34 * wk * (2 - wk); }
        if (e.wind <= 0) {
          p.poseT = 0;
          if (e.K.ranged) { var lead = hp.clone(); lead.y += 1.1; var from = e.pos.clone(); from.y += 1.6; var flight = Math.max(0.5, dist / 16); var v = lead.sub(from).divideScalar(flight); v.y += 4.9 * flight; proj.push({ p: from, v: v, t: 0, dmg: e.K.dmg }); K.audio.noise(0.2, { vol: 0.05, type: 'bandpass', freq: 2200, slide: 900 }); }
          else if (dist < e.K.reach + 0.6 && Math.abs(((want - p.yaw + PI * 3) % (PI * 2)) - PI) < 1.0) { if (hero.hurt(e.K.dmg, e.pos)) { if (F.onPlayerHit) F.onPlayerHit(e.K.dmg, e); } }
          else K.audio.noise(0.15, { vol: 0.04, type: 'bandpass', freq: 1400, slide: 500 });
          e.st = 'recover'; e.rec = 0.55; e.cd = e.K.cd * (0.8 + Math.random() * 0.4);
          if (e.kind === 'warlord' && Math.random() < 0.35) { e.st = 'charge'; e.chargeT = 1.1; K.audio.tone(90, 0.5, { type: 'sawtooth', vol: 0.08, slide: 60 }); if (F.onBark) F.onBark(e, 'Run, little thief!'); }
        }
      } else if (e.st === 'charge') {
        e.chargeT -= dt; p.pose = 'walk'; p.speed = 9; p.yaw = K.dampAngle(p.yaw, want, 1.5, dt); move(e, 9.5, dt);
        if (dist < 1.8) { if (hero.hurt(e.K.dmg * 1.2, e.pos)) { if (F.onPlayerHit) F.onPlayerHit(e.K.dmg, e); } e.chargeT = 0; }
        if (e.chargeT <= 0) { e.st = 'recover'; e.rec = 1.2; }
      } else if (e.st === 'recover') {
        e.rec -= dt; p.speed = 0; p.pose = e.rec > 0.08 ? 'attack' : 'guard'; p.swing = e.K.ranged ? 'hurl' : e.swing; p.k = e.K.ranged ? 0.3 + 0.7 * Math.min(1, (0.55 - e.rec) / 0.3) : 0.34 + 0.66 * Math.min(1, (0.55 - e.rec) / 0.32); if (e.rec <= 0) e.st = 'chase';
      } else {
        p.yaw = K.dampAngle(p.yaw, want, 7, dt);
        var keep = e.K.ranged ? 12 : e.K.reach * 0.85;
        if (dist > keep) { move(e, e.K.speed, dt); p.pose = 'walk'; }
        else if (e.K.ranged && dist < 6) { p.yaw = want + PI; move(e, 3, dt); p.pose = 'walk'; }
        else { p.speed = 0; p.pose = 'guard'; }
        // circle a little so packs don't stack
        if (!e.K.ranged && dist < 5) { var side = (e.p.idx % 2 ? 1 : -1); e.pos.x += Math.cos(want) * side * 0.8 * dt; e.pos.z -= Math.sin(want) * side * 0.8 * dt; }
        if (e.cd <= 0 && dist < (e.K.ranged ? e.K.reach : e.K.reach + 0.8)) { e.st = 'wind'; e.wind = e.K.wind; p.poseT = 0; e.swing = e.kind === 'brute' ? 'smash' : ['cut', 'back', e.kind === 'warlord' ? 'smash' : 'thrust'][Math.floor(Math.random() * 3)]; if (!e.K.ranged) K.audio.tone(220, 0.12, { type: 'triangle', vol: 0.04, slide: 330 }); }
      }
      // separation from other corsairs
      for (var k = 0; k < F.vey.length; k++) { var o = F.vey[k]; if (o === e || !o.alive) continue; var ox = e.pos.x - o.pos.x, oz = e.pos.z - o.pos.z, od = ox * ox + oz * oz; if (od < 1.0 && od > 1e-4) { var s = (1 - Math.sqrt(od)) * 0.5 / Math.sqrt(od); e.pos.x += ox * s; e.pos.z += oz * s; } }
      e.pos.y = SE.stand(e.pos.x, e.pos.z, e.pos.y);
      e.telegraph = e.st === 'wind' ? 1 - e.wind / e.K.wind : 0;
    }
    function move(e, spd, dt) { e.p.speed = spd; e.pos.x += Math.sin(e.p.yaw) * spd * dt; e.pos.z += Math.cos(e.p.yaw) * spd * dt; SE.collide(e.pos, 0.4, e.pos.y + 0.5); }
    return F;
  };
})();
