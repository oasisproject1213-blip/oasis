/* =====================================================================================
   THE LAND OF THE GODS · foes and armies.

   Champions (full rigs, from LG.buildPerson, with horns, tusks, armour and their own AI):
     rakshasa, asura, soldier, wraith (Vayu), flame (Agni), yamaduta (Yama), and the bosses
     Ghoravaktra the rakshasa lord, King Durjaya, the Flame Warden, the Makara of the lake,
     the Kirata (a hunter who is more than he seems).
   Armies: dozens of soldiers per side on K.Crowd (one draw call per body part), fighting in
   pairs while you cut through the champions. Defeated commanders kneel: you judge them.
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, K = OASIS.Kit, PI = Math.PI, S = LG.S;
  var V3 = THREE.Vector3;

  LG.FOE_TYPES = {
    rakshasa: { name: 'Rakshasa', hp: 140, dmg: 16, speed: 4.6, scale: 1.32, reach: 2.8, weapon: 'gada', palette: { skin: 0x3e5a52, silk: 0x2a1a14, silk2: 0x6a2a1a, armour: 0x4a3a2a, gold: 0x9a7a3a, hair: 0x6a1a0c }, horns: true, tusks: true, xp: 30 },
    asura: { name: 'Asura warrior', hp: 110, dmg: 14, speed: 5, scale: 1.16, reach: 3.4, weapon: 'bhala', palette: { skin: 0x7a2a26, silk: 0x1a1016, silk2: 0x3a1020, armour: 0x2a2228, gold: 0x8a6a30, hair: 0x0a0606 }, horns: true, xp: 24, armour: true },
    soldier: { name: 'Marudesha soldier', hp: 80, dmg: 11, speed: 5.2, scale: 1.0, reach: 2.6, weapon: 'khadga', palette: { skin: 0xb07a52, silk: 0x7a1a2a, silk2: 0xd8b070, armour: 0x9a8a70 }, crown: 'turban', xp: 16, armour: true },
    wraith: { name: 'Storm wraith', hp: 90, dmg: 13, speed: 7, scale: 1.1, reach: 2.6, weapon: null, ghost: 0xdfefff, xp: 22, float: 1.2 },
    flame: { name: 'Child of Agni', hp: 110, dmg: 15, speed: 5.4, scale: 1.15, reach: 2.6, weapon: 'khadga', ghost: 0xff7a2a, xp: 26 },
    yamaduta: { name: 'Yamaduta', hp: 140, dmg: 17, speed: 4.8, scale: 1.25, reach: 3.2, weapon: 'kaladanda', palette: { skin: 0x2a3456, silk: 0x0a0a14, silk2: 0x1a1a3a, armour: 0x1a1a24, gold: 0x5a6aa0, hair: 0x050508 }, horns: true, xp: 32 },
    asura_raider: { name: 'Asura raider', hp: 90, dmg: 12, speed: 5.4, scale: 1.12, reach: 2.6, weapon: 'khadga', palette: { skin: 0x5a2a3a, silk: 0x1a1016, silk2: 0x3a1020, armour: 0x2a2228, gold: 0x8a6a30 }, horns: true, xp: 20 },
    // bosses
    ghoravaktra: { name: 'Ghoravaktra, Lord of Rakshasas', hp: 1100, dmg: 26, speed: 5, scale: 1.95, reach: 4.2, weapon: 'gada', boss: true, palette: { skin: 0x2e4a40, silk: 0x1a0a08, silk2: 0x8a1a12, armour: 0x3a2a1a, gold: 0xb08a3a, hair: 0x8a200c }, horns: true, tusks: true, crown: 'kirita', xp: 300 },
    durjaya: { name: 'Durjaya, King of Marudesha', hp: 1300, dmg: 22, speed: 6, scale: 1.08, reach: 3, weapon: 'durga_khadga', boss: true, palette: { skin: 0xa8744c, silk: 0x5a0a1a, silk2: 0xffc060, armour: 0xc8a050, gold: 0xffc04a }, crown: 'turban', beard: true, xp: 400, armour: true },
    warden: { name: 'The Flame Warden of Agni', hp: 1500, dmg: 24, speed: 5, scale: 2.3, reach: 4.6, weapon: 'parashu', boss: true, ghost: 0xff6a20, xp: 450 },
    makara: { name: 'The Makara of Varuna', hp: 1800, dmg: 28, speed: 6, scale: 1, reach: 6, boss: true, beast: 'makara', xp: 500 },
    storm: { name: 'Marut, the Storm Spirit', hp: 1200, dmg: 22, speed: 8, scale: 2.0, reach: 4, weapon: null, boss: true, ghost: 0xcfe8ff, float: 2, xp: 380 },
    kirata: { name: 'The Kirata', hp: 2600, dmg: 30, speed: 6.5, scale: 1.25, reach: 3.2, weapon: 'pinaka', boss: true, palette: { skin: 0x3a3440, silk: 0xc89040, silk2: 0x2a1a10, armour: 0x5a4a30, gold: 0xa08040, hair: 0x0a0808 }, kirata: true, xp: 900 },
    yama: { name: 'The Messenger of Yama', hp: 1600, dmg: 26, speed: 5.2, scale: 1.9, reach: 4, weapon: 'kaladanda', boss: true, palette: { skin: 0x1a2446, silk: 0x0a0a14, silk2: 0x2a2a5a, armour: 0x14141e, gold: 0x6a7ab0 }, horns: true, crown: 'kirita', xp: 500 }
  };

  function decorate(per, T) {
    var head = per.head, M = per.M;
    var sc = per.sculpted && per.sculpted.kind === 'b';
    if (T.horns && !sc) [-1, 1].forEach(function (k) {
      var h = new THREE.Mesh(LG.tube([[0, 0, 0], [k * 0.05, 0.08, -0.02], [k * 0.11, 0.12, -0.06], [k * 0.13, 0.2, -0.03]], function (t) { return 0.024 * (1 - t * 0.8); }, 10, 6), LG.m(0xd8ccb0, { r: 0.4, s: S.MARBLE }));
      h.position.set(k * 0.06, 0.2, 0.0); head.add(h);
    });
    if (T.tusks && !sc) [-1, 1].forEach(function (k) { var t = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.05, 5), LG.m(0xf0e8d8, { r: 0.3 })); t.position.set(k * 0.024, 0.035, 0.108); t.rotation.x = PI; head.add(t); });
    if ((T.horns || T.tusks) && !sc) {
      // glowing eyes for the demon-born
      [-1, 1].forEach(function (k) { var e = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffa020, toneMapped: false })); e.position.set(k * 0.038, 0.113, 0.108); head.add(e); });
      // wild mane
      for (var i = 0; i < 10; i++) { var a = PI * 0.5 + i / 9 * PI; var mh = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.2, 5), M.hair); mh.position.set(Math.cos(a) * 0.1, 0.1, Math.sin(a) * 0.1 - 0.03); mh.rotation.set(-0.6 + Math.sin(a) * 0.4, 0, Math.cos(a) * 0.9); head.add(mh); }
    }
    if (T.kirata) {
      // the hunter: matted locks heaped high, a tiger skin, ash-grey skin, the face lost in shadow
      var jata = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), per.M.hair); jata.scale.set(0.9, 1.6, 0.9); jata.position.set(0, 0.28, -0.02); head.add(jata);
      var cr = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 6, 16, PI), new THREE.MeshBasicMaterial({ color: 0xeaf4ff, toneMapped: false })); cr.position.set(0.05, 0.36, 0.05); cr.rotation.set(0, 0.4, 0.4); head.add(cr);
      var shade = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12, 0, PI * 2, 0, PI * 0.55), new THREE.MeshBasicMaterial({ color: 0x050508 })); shade.position.set(0, 0.1, 0.012); shade.rotation.x = 0.6; head.add(shade);   // shadow veil over the face
      var tiger = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.4, 16, 1, true), LG.m(0xd8902a, { r: 0.8, s: S.SCALES, sc: 6 })); tiger.position.y = -0.18; per.hips.add(tiger);
    }
    if (T.ghost) {
      // spirits: every surface becomes light
      var gm = new THREE.MeshStandardMaterial({ color: T.ghost, emissive: T.ghost, emissiveIntensity: 1.2, transparent: true, opacity: 0.62, roughness: 0.4, depthWrite: false });
      var gs = gm.clone(); gs.skinning = true;
      per.root.traverse(function (m) { if (m.isMesh) { m.material = m.isSkinnedMesh ? gs : gm; m.castShadow = false; } });
      // their glow comes from main.js's fixed light pool: a light per spirit changed the light count and recompiled every lit shader in the scene
    }
  }

  LG.Foes = function (scene, fx, look) {
    // fairness: only a few ordinary foes swing at once (the rest circle and wait their turn); dmgMul eases a fight the player keeps losing
    var list = [], api = { list: list, onKill: null, onCommanderDown: null, onPlayerHit: null, maxAttackers: 2, dmgMul: 1, onHeavy: null };
    var tmp = new V3(), tmp2 = new V3();

    /* a makara (sea beast) body: a long scaled serpent-crocodile with a curling snout */
    function makaraRig() {
      var root = new THREE.Group(), segs = [], mat = LG.m(0x3a7a6a, { r: 0.35, m: 0.3, s: S.SCALES, sc: 2, b: 0.03, fade: 40 }), belly = LG.m(0xd8c890, { r: 0.5, s: S.SCALES, sc: 3 });
      for (var i = 0; i < 14; i++) {
        var r = 1.6 * Math.sin(0.25 + i / 14 * 2.6) + 0.3, g = new THREE.Group();
        var m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), mat); m.scale.set(1, 0.85, 1.25); m.castShadow = true; g.add(m);
        if (i % 2 === 0 && i < 11) { var fin = new THREE.Mesh(new THREE.ConeGeometry(0.4 * r, 1.4 * r, 4), LG.m(0x6ac8b0, { r: 0.3, m: 0.4, e: 0x0a3a30 })); fin.position.y = r * 0.9; fin.rotation.x = -0.4; g.add(fin); }
        g.position.z = -i * 1.4; root.add(g); segs.push(g);
      }
      var head = new THREE.Group(); segs[0].add(head); head.position.set(0, 0.4, 1.6);
      var jaw = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.2, 10), mat); jaw.rotation.x = PI / 2; jaw.position.z = 1.4; head.add(jaw);
      var low = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.6, 10), belly); low.rotation.x = PI / 2; low.position.set(0, -0.6, 1.2); head.add(low);
      var trunk = new THREE.Mesh(LG.tube([[0, 0, 0], [0, 0.6, 0.6], [0, 1.4, 0.4], [0, 1.6, -0.2]], function (t) { return 0.35 * (1 - t * 0.6); }, 16, 8), mat); trunk.position.z = 2.8; head.add(trunk);
      [-1, 1].forEach(function (k) { var e = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd040, toneMapped: false })); e.position.set(k * 0.6, 0.6, 0.6); head.add(e); });
      return { root: root, segs: segs, head: head, low: low, beast: true };
    }

    api.spawn = function (type, x, z, o) {
      o = o || {};
      var T = LG.FOE_TYPES[type], f = { type: type, T: T, hp: T.hp * (o.hpMul || 1), max: T.hp * (o.hpMul || 1), pos: new V3(x, LG.ground(x, z), z), yaw: o.yaw || 0, vel: new V3(), alive: true, state: 'idle', t: 0, atk: 0, cd: 1 + Math.random() * 1.5, stun: 0, bound: 0, commander: !!o.commander, home: new V3(x, 0, z), aggro: o.aggro || 26, id: Math.random(), boss: !!T.boss, team: 'foe', lift: 0, flash: 0, invuln: 0 };
      if (T.beast === 'makara') { f.rig = makaraRig(); f.rig.root.position.copy(f.pos); scene.add(f.rig.root); f.radius = 3; }
      else {
        var brute = !!(T.horns || T.tusks);
        var per = LG.buildPerson({ gender: o.gender || 'm', hero: false, armour: T.armour || T.boss, scale: T.scale, palette: T.palette, crown: T.crown || 'none', beard: T.beard, scarf: T.boss, kind: brute ? 'b' : null, warpaint: brute ? 1 : 0, glowEyes: brute, cloth: brute ? 'short' : undefined });
        decorate(per, T);
        if (T.weapon) { var wm = LG.weaponMesh(T.weapon); wm.rotation.x = PI / 2; if (wm.userData.bow) { per.handL.add(wm); } else per.hand.add(wm); if (LG.WEAPONS[T.weapon].cls === 'spear' || LG.WEAPONS[T.weapon].cls === 'staff' || LG.WEAPONS[T.weapon].cls === 'trident') wm.position.z = -0.35 * 0; f.wm = wm; }
        f.per = per; per.root.position.copy(f.pos); scene.add(per.root);
        f.radius = 0.5 * T.scale;
        if (look) look.shadows(per.root, { cast: true, receive: false });
        if (LG.People && LG.People.compact) LG.People.compact(per);
      }
      list.push(f);
      return f;
    };
    api.remove = function (f) { var i = list.indexOf(f); if (i >= 0) list.splice(i, 1); scene.remove(f.per ? f.per.root : f.rig.root); };
    api.clear = function () { list.slice().forEach(api.remove); };
    api.alive = function () { return list.filter(function (f) { return f.alive; }); };

    /* damage a foe */
    api.damage = function (f, dmg, from, kind, o) {
      if (!f.alive || f.invuln > 0) return 0;
      o = o || {};
      if (f.T.kirata && f.hp - dmg < f.max * 0.45) { f.hp = f.max * 0.45; f.immortal = true; if (api.onImmortal) api.onImmortal(f); fx.ring(f.pos, 0x9fe8ff, 1, 6, 0.5); return 0; }
      if (kind === 'death' && f.hp < f.max * 0.3 && !f.boss) dmg = f.hp + 1;   // Kaladanda: their hour has come
      f.hp -= dmg; f.flash = 1;
      if (o.stun) f.stun = Math.max(f.stun, o.stun);
      if (from && !f.boss) { tmp.copy(f.pos).sub(from).setY(0).normalize(); f.vel.addScaledVector(tmp, (o.push || 4) * (f.T.beast ? 0.1 : 1)); }
      if (o.lift && !f.boss) f.lift = Math.max(f.lift, o.lift);
      if (!f.boss && dmg > 8) { f.state = 'hit'; f.t = 0; }
      fx.P.burst(tmp2.copy(f.pos).setY(f.pos.y + 1.3 * (f.T.scale || 1)), Math.min(30, 6 + dmg * 0.2), 5, kind === 'fire' ? 0xff7a2a : kind === 'shiva' ? 0x8ae0ff : 0xffd88a, 0.4, 0.15, 6);
      if (f.hp <= 0) {
        if (f.commander && !o.final) { f.hp = 1; f.state = 'kneel'; f.t = 0; f.surrender = true; f.invuln = 999; if (api.onCommanderDown) api.onCommanderDown(f); return dmg; }
        f.alive = false; f.state = 'dead'; f.t = 0;
        if (api.onKill) api.onKill(f, kind);
      }
      return dmg;
    };
    /* everything within r of point p */
    api.inRadius = function (p, r) { return list.filter(function (f) { return f.alive && !f.surrender && f.pos.distanceTo(p) < r + (f.radius || 0.5); }); };
    api.nearest = function (p, maxD, filter) { var best = null, bd = maxD || 1e9; list.forEach(function (f) { if (!f.alive || f.surrender || (filter && !filter(f))) return; var d = f.pos.distanceTo(p); if (d < bd) { bd = d; best = f; } }); return best; };

    var _q = new THREE.Quaternion();
    api.update = function (dt, player, time) {
      var attackers = 0; for (var a0 = 0; a0 < list.length; a0++) if (list[a0].alive && list[a0].state === 'attack' && !list[a0].boss) attackers++;
      for (var i = list.length - 1; i >= 0; i--) {
        var f = list[i], T = f.T; f.t += dt; f.flash = Math.max(0, f.flash - dt * 4); f.invuln = Math.max(0, f.invuln - dt);
        if (f.state === 'dead') {
          // the slain dissolve into motes of light and are gone (no gore)
          if (f.per) { f.per.pose('dead', dt, { rate: 8 }); f.per.root.position.copy(f.pos); if (f.t > 1.2) { var k = (f.t - 1.2) / 1.5; f.per.root.scale.setScalar(Math.max(0.001, 1 - k)); if (Math.random() < 0.6) fx.P.spawn(f.pos.x + (Math.random() - 0.5), f.pos.y + Math.random() * 1.5, f.pos.z + (Math.random() - 0.5), 0, 1.5, 0, 0xffe0a0, 1, 0.2, -0.5, 1); } }
          else if (f.rig) { f.rig.root.position.y -= dt * 2; }
          if (f.t > 2.8) api.remove(f);
          continue;
        }
        var toP = tmp.copy(player.pos).sub(f.pos); toP.y = 0; var dist = toP.length();
        var speed = 0, poseName = 'idle', poseO = {};
        f.stun = Math.max(0, f.stun - dt); f.bound = Math.max(0, f.bound - dt);
        f.cd -= dt;
        if (f.surrender) { poseName = 'kneel'; }
        else if (f.stun > 0 || f.bound > 0) { poseName = f.bound > 0 ? 'block' : 'hit'; if (Math.random() < dt * 6) fx.P.spawn(f.pos.x, f.pos.y + 2.2, f.pos.z, 0, 0.5, 0, f.bound > 0 ? 0x6ad8ff : 0xffb0e0, 0.6, 0.15, 0, 1); }
        else if (f.state === 'hit') { poseName = 'hit'; if (f.t > 0.35) f.state = 'fight'; }
        else if (f.state === 'attack') {
          var sw = f.swing, dur = f.swingDur;
          poseName = 'attack'; poseO = { move: LG.SWINGS[sw], k: f.t / dur };
          // telegraph: glow on the windup so the player can read it and block / dodge
          if (f.t < dur * 0.45 && f.per && Math.random() < 0.5) { var hp2 = f.per.hand.getWorldPosition(tmp2); fx.P.spawn(hp2.x, hp2.y, hp2.z, 0, 0, 0, T.boss ? 0xff4a2a : 0xffa040, 0.3, 0.25, 0, 1); }
          if (!f.hitDone && f.t > dur * 0.55) {
            f.hitDone = true;
            if (dist < T.reach + 0.6 && api.onPlayerHit) {
              var ang = Math.abs(LG.wrap(Math.atan2(toP.x, toP.z) - f.yaw));
              if (ang < 1.2) api.onPlayerHit(T.dmg * (f.heavy ? 1.6 : 1) * api.dmgMul, f, f.heavy);
            }
            if (f.heavy) { fx.ring(f.pos, T.boss ? 0xff6a3a : 0xffb060, 0.5, T.reach + 2, 0.5); fx.shake = Math.max(fx.shake, 0.4); K.audio.thud(0.6); }
          }
          if (f.t > dur) { f.state = 'fight'; f.t = 0; f.cd = (T.boss ? 0.7 : 1.1) + Math.random() * 1.2; }
        }
        else if (T.beast === 'makara') {
          // the makara circles in the shallows, lunges and bites
          f.state = 'fight';
        }
        else {
          var engaged = dist < f.aggro || f.state === 'fight' || f.forced;
          if (engaged) {
            f.state = 'fight';
            var want = Math.atan2(toP.x, toP.z);
            f.yaw = K.dampAngle(f.yaw, want, 8, dt);
            var stop = T.reach * 0.8;
            if (T.kirata || f.ranged) stop = 14;
            if (dist > stop) { speed = T.speed * (dist > 10 ? 1 : 0.7); }
            else if (dist < stop * 0.5 && !T.kirata) speed = -1.2;
            // circle the player a little so groups do not stack
            var side = Math.sin(time * 0.7 + f.id * 20) * (dist < 6 ? 1.8 : 0);
            f.vel.x += (Math.sin(f.yaw) * speed + Math.cos(f.yaw) * side - f.vel.x) * Math.min(1, dt * 6);
            f.vel.z += (Math.cos(f.yaw) * speed - Math.sin(f.yaw) * side - f.vel.z) * Math.min(1, dt * 6);
            if (f.cd <= 0 && dist < T.reach + 0.4 && !(T.kirata) && !T.boss && attackers >= api.maxAttackers) f.cd = 0.35 + Math.random() * 0.6;   // wait for a turn
            else if (f.cd <= 0 && dist < T.reach + 0.4 && !(T.kirata)) {
              f.state = 'attack'; f.t = 0; f.hitDone = false; f.heavy = Math.random() < (T.boss ? 0.4 : 0.22); if (!T.boss) attackers++;
              f.swing = f.heavy ? 'smash' : LG.pick(Math.random, ['slash1', 'slash2', 'thrust']); f.swingDur = f.heavy ? 1.05 : 0.8;
              // a heavy blow is announced: a red ring closes on the ground where it will land
              if (f.heavy) { fx.ring(f.pos, 0xff3a20, T.reach + 1, 0.4, f.swingDur * 0.55); K.audio.tone(330, 0.25, { type: 'sawtooth', vol: 0.05, slide: 520 }); if (api.onHeavy) api.onHeavy(f); }
            }
            if (T.kirata && f.cd <= 0) {
              // the hunter shoots arrows of blue fire and closes in for a strike now and then
              f.cd = f.immortal ? 0.9 : 1.6;
              tmp2.copy(f.pos); tmp2.y += 2;
              var v = tmp.copy(player.pos).add(new V3(0, 1.2, 0)).sub(tmp2).normalize().multiplyScalar(48);
              fx.shoot({ pos: tmp2.clone(), vel: v.clone(), color: 0x8ae0ff, trail: 0.5, r: 1.2, dmg: 0, edmg: T.dmg * (f.immortal ? 1.3 : 1), life: 2, enemy: true });
              if (api.onArrow) api.onArrow(f, tmp2.clone(), v.clone());
            }
            poseName = speed > 2 ? 'walk' : speed < -0.5 ? 'walk' : T.kirata ? 'aim' : 'block';
            poseO = { amp: Math.min(1.2, Math.abs(speed) / 3), run: speed > 4 ? 1 : 0.3, draw: 0.8 };
            if (speed <= 2 && speed >= -0.5 && !T.kirata) poseName = dist < 6 ? 'block' : 'idle';
          } else {
            // patrol around home, idle
            var hd = Math.hypot(f.home.x - f.pos.x, f.home.z - f.pos.z);
            if (hd > 6) { var wa = Math.atan2(f.home.x - f.pos.x, f.home.z - f.pos.z); f.yaw = K.dampAngle(f.yaw, wa, 3, dt); f.vel.x = Math.sin(f.yaw) * 1.5; f.vel.z = Math.cos(f.yaw) * 1.5; poseName = 'walk'; poseO = { amp: 0.6 }; }
            else { f.vel.multiplyScalar(Math.exp(-dt * 4)); poseName = Math.sin(time * 0.3 + f.id * 9) > 0.6 ? 'talk' : 'idle'; }
          }
        }
        if (f.stun > 0 || f.bound > 0 || f.surrender) f.vel.multiplyScalar(Math.exp(-dt * 8));
        f.vel.multiplyScalar(Math.exp(-dt * 1.5));
        f.pos.x += f.vel.x * dt; f.pos.z += f.vel.z * dt;
        // separation from other foes
        for (var j = 0; j < list.length; j++) { var o2 = list[j]; if (o2 === f || !o2.alive) continue; var dx = f.pos.x - o2.pos.x, dz = f.pos.z - o2.pos.z, d2 = dx * dx + dz * dz, rr = (f.radius || 0.5) + (o2.radius || 0.5); if (d2 < rr * rr && d2 > 1e-4) { var d = Math.sqrt(d2), push = (rr - d) * 0.5; f.pos.x += dx / d * push; f.pos.z += dz / d * push; } }
        if (!T.beast) { var c = LG.collide(f.pos.x, f.pos.z, f.radius || 0.5); f.pos.x = c[0]; f.pos.z = c[1]; }
        var gy = T.beast ? Math.max(LG.height(f.pos.x, f.pos.z), -1.5) - 1.2 : LG.ground(f.pos.x, f.pos.z);
        f.lift = Math.max(0, f.lift - dt * 6);
        f.pos.y += (gy + f.lift + (T.float ? T.float + Math.sin(time * 2 + f.id * 9) * 0.3 : 0) - f.pos.y) * Math.min(1, dt * 10);
        if (f.per) {
          f.per.pose(poseName, dt, Object.assign({ speed: Math.hypot(f.vel.x, f.vel.z) }, poseO));
          f.per.root.position.copy(f.pos); f.per.root.rotation.y = f.yaw;
        } else if (f.rig) {
          // makara: undulate the body, face the player, lunge
          var want2 = Math.atan2(toP.x, toP.z), lunge = 0;
          f.yaw = K.dampAngle(f.yaw, want2 + Math.sin(time * 0.5) * 0.6, 1.5, dt);
          if (f.cd <= 0 && dist < 18) { f.cd = 2.6; f.lungeT = 0.9; }
          if (f.lungeT > 0) { f.lungeT -= dt; lunge = Math.sin((0.9 - f.lungeT) / 0.9 * PI); if (f.lungeT < 0.45 && !f.bit) { f.bit = true; if (dist < 7 && api.onPlayerHit) api.onPlayerHit(T.dmg, f, true); fx.ring(f.pos, 0x8ae0ff, 1, 8, 0.5); } } else f.bit = false;
          var mv = (dist > 9 ? 3.5 : 1) + lunge * 14;
          f.pos.x += Math.sin(f.yaw) * mv * dt; f.pos.z += Math.cos(f.yaw) * mv * dt;
          f.rig.root.position.copy(f.pos); f.rig.root.rotation.y = f.yaw;
          f.rig.segs.forEach(function (s2, si) { s2.position.x = Math.sin(time * 2.2 - si * 0.55) * 0.5 * (si / 6); s2.position.y = Math.sin(time * 1.4 - si * 0.4) * 0.4 + (si === 0 ? lunge * 1.6 : 0); s2.rotation.y = Math.cos(time * 2.2 - si * 0.55) * 0.12; });
          f.rig.low.rotation.x = PI / 2 + lunge * 0.5;
          if (Math.random() < 0.3) fx.P.spawn(f.pos.x + (Math.random() - 0.5) * 6, -1.2, f.pos.z + (Math.random() - 0.5) * 6, 0, 2, 0, 0xcfefff, 0.8, 0.5, 4, 1);
        }
      }
    };
    return api;
  };

  /* ---------------------------------------------------------------- armies on K.Crowd */
  LG.Army = function (scene, look) {
    var crowd = K.Crowd(scene, 220, { shadows: true, drawDistance: 260, propGeometry: (function () { var g = new THREE.BoxGeometry(0.05, 0.05, 0.95); g.translate(0, -0.62, 0.42); return g; })() });
    var units = [], api = { units: units, crowd: crowd, onKill: null, onPlayerHit: null };
    var COLORS = {
      ally: { top: 0xc8801a, bottom: 0xf0e6cc, hat: 0xff9a1a, coat: 0x8a1a1a, glow: null },
      foe_rakshasa: { top: 0x2a3a30, bottom: 0x3a2a1e, hat: 0x1a1210, skin: 0x3e5a52 },
      foe_soldier: { top: 0x7a1a2a, bottom: 0xd8b070, hat: 0xd8b070, skin: 0xb07a52 },
      foe_asura: { top: 0x2a1a24, bottom: 0x1a1016, hat: 0x3a1020, skin: 0x7a2a26 },
      foe_spirit: { top: 0xdfefff, bottom: 0xbfd8ff, hat: 0xffffff, skin: 0xdfefff }
    };
    function hex(n) { return '#' + ('000000' + n.toString(16)).slice(-6); }
    api.spawn = function (team, kind, x, z, yaw) {
      var C = COLORS[team === 'ally' ? 'ally' : 'foe_' + (kind || 'soldier')] || COLORS.foe_soldier;
      var p = crowd.add({ skin: hex(C.skin || [0xb07a52, 0xa06a42, 0xc08a62][Math.floor(Math.random() * 3)]), top: hex(C.top), bottom: hex(C.bottom), hair: '#120c08', hat: true, hatColor: hex(C.hat), coat: !!C.coat, prop: true, propColor: '#c8ccd4', height: (kind === 'rakshasa' ? 1.25 : 1) * (0.95 + Math.random() * 0.1) });
      if (!p) return null;
      p.pos.set(x, LG.ground(x, z), z); p.yaw = yaw || 0;
      var u = { p: p, team: team, kind: kind, hp: team === 'ally' ? 60 : kind === 'rakshasa' ? 70 : 50, alive: true, target: null, cd: Math.random(), pos: p.pos, t: 0, radius: 0.45, isUnit: true };
      units.push(u); return u;
    };
    api.clear = function () { units.forEach(function (u) { crowd.remove(u.p); }); units.length = 0; };
    api.count = function (team) { return units.filter(function (u) { return u.alive && u.team === team; }).length; };
    api.damage = function (u, d, from) {
      if (!u.alive) return; u.hp -= d; u.p.pose = 'cower'; u.p.poseT = 0;
      if (u.hp <= 0) { u.alive = false; u.p.pose = 'fall'; u.p.poseT = 0; u.t = 0; if (api.onKill) api.onKill(u); }
    };
    api.inRadius = function (p, r, team) { return units.filter(function (u) { return u.alive && (!team || u.team === team) && u.pos.distanceTo(p) < r; }); };
    api.update = function (dt, player, cam, foes) {
      for (var i = units.length - 1; i >= 0; i--) {
        var u = units[i]; u.t += dt;
        if (!u.alive) { u.p.speed = 0; if (u.t > 3) { u.p.pos.y -= dt * 0.5; } if (u.t > 5) { crowd.remove(u.p); units.splice(i, 1); } continue; }
        // pick a target: nearest of the other side (the player and the champions count as targets for foes)
        u.cd -= dt;
        if (!u.target || !u.target.alive || Math.random() < dt * 0.3) {
          var best = null, bd = 60;
          for (var j = 0; j < units.length; j++) { var o = units[j]; if (!o.alive || o.team === u.team) continue; var d = o.pos.distanceTo(u.pos); if (d < bd) { bd = d; best = o; } }
          if (u.team === 'foe' && player.alive && player.pos.distanceTo(u.pos) < Math.min(bd, 14)) best = player;
          if (u.team === 'ally' && foes) { var fn = foes.nearest(u.pos, bd); if (fn) best = fn; }
          u.target = best;
        }
        var tg = u.target;
        if (tg) {
          var dx = tg.pos.x - u.pos.x, dz = tg.pos.z - u.pos.z, d2 = Math.hypot(dx, dz);
          u.p.yaw = K.dampAngle(u.p.yaw, Math.atan2(dx, dz), 6, dt);
          if (d2 > 1.6) { var sp = d2 > 6 ? 4.2 : 2; u.p.speed = sp; u.pos.x += Math.sin(u.p.yaw) * sp * dt; u.pos.z += Math.cos(u.p.yaw) * sp * dt; if (u.p.pose !== 'walk' && u.p.pose !== 'cower') u.p.pose = 'walk'; if (u.p.pose === 'cower' && u.p.poseT > 0.4) u.p.pose = 'walk'; }
          else {
            u.p.speed = 0;
            if (u.cd <= 0) {
              u.cd = 0.9 + Math.random() * 0.9; u.p.pose = 'attack'; u.p.poseT = 0;
              var dmg = u.team === 'ally' ? 9 : u.kind === 'rakshasa' ? 9 : 7;
              if (tg === player) { if (api.onPlayerHit) api.onPlayerHit(dmg * 0.8, u); }
              else if (tg.isUnit) api.damage(tg, dmg * (0.6 + Math.random() * 0.8), u.pos);
              else if (foes && tg.T) foes.damage(tg, dmg * 0.5, u.pos, 'army');
            } else if (u.p.pose === 'attack' && u.p.poseT > 0.5) u.p.pose = 'aim';
          }
        } else { u.p.speed = 0; u.p.pose = u.team === 'ally' ? 'cheer' : 'idle'; }
        // separation
        for (j = 0; j < units.length; j++) { var o2 = units[j]; if (o2 === u || !o2.alive) continue; var ex = u.pos.x - o2.pos.x, ez = u.pos.z - o2.pos.z, e2 = ex * ex + ez * ez; if (e2 < 0.7 && e2 > 1e-4) { var e = Math.sqrt(e2); u.pos.x += ex / e * (0.84 - e) * 0.5; u.pos.z += ez / e * (0.84 - e) * 0.5; } }
        u.pos.y = LG.ground(u.pos.x, u.pos.z);
      }
      crowd.update(dt, cam);
    };
    if (look) look.shadows(new THREE.Group());
    return api;
  };
})();
