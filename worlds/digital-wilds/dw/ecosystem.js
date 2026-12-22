/* =====================================================================================
   DIGITAL WILDS · ecosystem: who lives where, what they do all day, and how they fight.

   Groups of every species are seeded across their biome at load. Groups near you wake up
   (spawn their members, think, render); far ones sleep as a single point and drift. Titans
   and monsters are always tracked and walk their territories even when you're not there.

   Life:   grazers graze, drink, watch, stampede.  Packs get hungry, hunt grazers, feed.
           Scavenger kites circle carcasses. Flocks wheel and scatter. Fish school. Air-jellies
           drift. Insects swarm near you. Titans walk their great loops.
   Monsters: roam -> notice -> roar -> hunt -> attack (12 attack types) -> enrage -> flee to rest
           -> sleep. They hunt prey, leave tracks, and pick fights with each other (turf wars).

   E.hitSegment(a, b, r, skip)  blade/bolt test against every nearby animal (returns { c, mon, point, wound })
   E.damage(animal, hit, dmg, kind, element)
   E.update(dt, io)
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, DW = window.DW, V3 = THREE.Vector3, PI = Math.PI;
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function angDiff(a, b) { var d = b - a; return Math.atan2(Math.sin(d), Math.cos(d)); }
  var tmp = new V3(), tmp2 = new V3(), tmp3 = new V3();

  var ATK = {   // wind-up (telegraph), active, recovery (seconds), damage multiplier, knock power
    bite: { wind: 0.55, act: 0.35, rec: 0.7, dmg: 1.0, power: 1 },
    sweep: { wind: 0.75, act: 0.8, rec: 0.8, dmg: 1.1, power: 2 },
    charge: { wind: 0.9, act: 2.2, rec: 1.0, dmg: 1.2, power: 2 },
    stomp: { wind: 0.85, act: 0.25, rec: 1.0, dmg: 1.3, power: 2 },
    pounce: { wind: 0.65, act: 0.75, rec: 0.8, dmg: 1.2, power: 2 },
    breath: { wind: 0.85, act: 1.5, rec: 0.9, dmg: 0.35, power: 1 },
    spit: { wind: 0.6, act: 0.35, rec: 0.9, dmg: 0.9, power: 1 },
    quake: { wind: 1.15, act: 0.25, rec: 1.3, dmg: 1.4, power: 2 },
    burrow: { wind: 0.7, act: 2.8, rec: 1.0, dmg: 1.4, power: 2 },
    dive: { wind: 0.9, act: 1.3, rec: 1.1, dmg: 1.3, power: 2 },
    quills: { wind: 0.75, act: 0.25, rec: 1.0, dmg: 0.9, power: 1 },
    roar: { wind: 0.25, act: 1.5, rec: 0.4, dmg: 0, power: 1 }
  };
  DW.ATK = ATK;
  var ELC = { none: 0xffb070, fire: 0xff6a20, frost: 0x9ad8ff, shock: 0xc8a0ff, venom: 0x9aff6a };

  DW.Ecosystem = function (scene, opts) {
    opts = opts || {};
    var tier = opts.tier || 'balanced';
    var Q = { high: { act: 420, deact: 500, swarm: 60, mview: 900 }, balanced: { act: 340, deact: 420, swarm: 40, mview: 760 }, low: { act: 240, deact: 300, swarm: 20, mview: 560 } }[tier] || { act: 340, deact: 420, swarm: 40, mview: 760 };
    var E = { animals: [], groups: [], monsters: [], titans: [], carcasses: [], tracks: [], pools: {}, onEvent: null, target: null, frame: 0, save: opts.save || {} };
    E.ctrlHook = true;   // TAMING CONTRACT: a.tamed / a.keep / a.ctrl(a, dt, E, io) -> true skips the wild AI (see E.adopt)
    E.Q = Q; E.Q0 = { act: Q.act, deact: Q.deact, swarm: Q.swarm, mview: Q.mview };   // main.js's frame governor scales act/deact on slow GPUs
    var idN = 0;
    function ev(n, a, d) { if (E.onEvent) E.onEvent(n, a, d); }

    /* ---------------------------------------------------------------- placement */
    function randomIn(biome, test, tries) {
      var B = DW.BIOMES[biome];
      for (var t = 0; t < (tries || 200); t++) {
        var ang = Math.random() * 6.283, r = Math.sqrt(Math.random()) * (biome === 0 ? 620 : 820);
        var x = B.c[0] + Math.cos(ang) * r, z = B.c[1] + Math.sin(ang) * r;
        if (!DW.inBounds(x, z) || DW.biomeAt(x, z) !== biome) continue;
        if (test(x, z)) return new V3(x, DW.height(x, z), z);
      }
      return null;
    }
    function waterSpot(x, z) { var h = DW.height(x, z); return h < DW.WATER - 0.9 && h > DW.WATER - 6; }
    function shoreSpot(x, z) { var h = DW.height(x, z); return h > DW.WATER - 0.8 && h < DW.WATER + 2 && DW.slope(x, z) < 0.4; }
    function okLand(x, z) { return DW.walkable(x, z) && !DW.nearCamp(x, z, 40); }
    var GROUPS_PER = { herd: 5, pack: 3, solo: 4, flock: 3, school: 6, drift: 4 };
    DW.SPECIES.forEach(function (sp) {
      if (sp.role === 'swarm' || sp.role === 'monster' || sp.plan === 'special') return;
      if (sp.role === 'titan') { makeTitan(sp); return; }
      sp.biomes.forEach(function (bi) {
        var n = GROUPS_PER[sp.role] || 3; if (sp.regional) n = Math.max(1, Math.ceil(n * 0.5));
        for (var g = 0; g < n; g++) {
          var p = randomIn(bi, sp.role === 'school' ? waterSpot : sp.water ? function (x, z) { return shoreSpot(x, z) || okLand(x, z) && Math.random() < 0.05; } : okLand);
          if (!p) continue;
          E.groups.push({ sp: sp, biome: bi, home: p.clone(), pos: p.clone(), members: [], active: false, count: Math.round(rnd(sp.herd[0], sp.herd[1] + 0.99)), dead: 0, regrow: 0, hunger: Math.random(), panic: 0, threat: new V3(), wander: p.clone(), wanderT: 0 });
        }
      });
    });
    function makeTitan(sp) {
      var B = DW.BIOMES[sp.biomes[0]], R = sp.biomes[0] === 0 ? 300 : 420, way = [];
      for (var i = 0; i < 10; i++) { var a = i / 10 * PI * 2; var p = DW.findLand(B.c[0] * 0.9 + Math.cos(a) * R, B.c[1] * 0.9 + Math.sin(a) * R, null, 160); way.push(p); }
      var a0 = newAnimal(sp, way[0].clone(), null); a0.way = way; a0.wi = 1; a0.state = 'walk'; E.titans.push(a0); E.animals.push(a0);
    }

    /* ---------------------------------------------------------------- animals */
    function newAnimal(sp, pos, group) {
      var b = DW.Creatures.build(sp);
      var scale = (sp.size || 1) * (sp.role === 'monster' || sp.role === 'titan' ? 1 : rnd(0.88, 1.12));
      var a = { id: 'a' + (idN++), sp: sp, b: b, group: group, pos: pos.clone(), yaw: Math.random() * 6.28, speed: 0, want: 0, faceY: null, turnRate: 3, state: 'idle', st: Math.random() * 3,
        hp: sp.hp || 30, maxHp: sp.hp || 30, alive: true, scale: scale, phase: Math.random() * 6.28, gait: 0, look: 0, jaw: 0, flash: 0, brk: 0, turn: 0, wing: 0, tint: rnd(0.9, 1.08), lift: 0, pitch: 0, roll: 0,
        alt: 0, target: new V3().copy(pos), radius: 0, cols: [], colsFrame: -1, wounds: [], carves: 0, maxCarves: sp.role === 'monster' ? 3 : (sp.small ? 1 : 2), deadT: 0, vel: new V3() };
      var r = 0; b.cols.forEach(function (c) { r = Math.max(r, Math.hypot(c.x, c.z) * 0.6 + c.r); }); a.radius = Math.max(0.3, r * scale * 0.7);
      a.bodyR = b.cols.length ? b.cols[0].r * scale : 0.3;
      if (sp.flies || sp.role === 'drift') { a.alt = sp.alt ? rnd(sp.alt[0], sp.alt[1]) : 10; a.air = sp.role === 'flock' || sp.role === 'drift'; }
      if (sp.role === 'school') a.alt = -rnd(0.5, 1.6);
      return a;
    }
    function pool(sp) {
      if (E.pools[sp.id]) return E.pools[sp.id];
      var max = sp.role === 'monster' ? 2 : sp.role === 'titan' ? 1 : sp.role === 'swarm' ? 40 : sp.role === 'school' ? 48 : Math.min(48, (sp.herd[1] + 1) * 4);
      return (E.pools[sp.id] = DW.Creatures.pool(scene, sp, max));
    }
    function activate(g) {
      g.active = true;
      var n = g.count - g.dead;
      for (var i = 0; i < n; i++) {
        var a2 = Math.random() * 6.28, r = rnd(1, 4 + g.count * 1.2) * (g.sp.size || 1), p = tmp.set(g.pos.x + Math.cos(a2) * r, 0, g.pos.z + Math.sin(a2) * r);
        if (g.sp.role !== 'school' && g.sp.role !== 'flock' && g.sp.role !== 'drift' && !DW.walkable(p.x, p.z) && !(g.sp.water && shoreSpot(p.x, p.z))) p.set(g.pos.x, 0, g.pos.z);
        p.y = DW.height(p.x, p.z);
        var a = newAnimal(g.sp, p, g); a.state = g.sp.role === 'flock' ? 'fly' : 'idle'; g.members.push(a); E.animals.push(a);
      }
    }
    function deactivate(g) {
      var c = new V3(), n = 0;
      g.members.forEach(function (a) { if (a.keep) { a.keptFrom = g; g.count = Math.max(0, g.count - 1); return; } if (a.alive) { c.add(a.pos); n++; } removeAnimal(a); });
      if (n) { c.multiplyScalar(1 / n); g.pos.copy(c); }
      g.members.length = 0; g.active = false;
    }
    function removeAnimal(a) { var i = E.animals.indexOf(a); if (i >= 0) E.animals.splice(i, 1); }

    /* ---------------------------------------------------------------- monsters: one per species, in its territory */
    E.spawnMonster = function (sp, near) {
      var home = near || randomIn(sp.biomes[0], function (x, z) { return okLand(x, z) && DW.slope(x, z) < 0.25; }, 400) || DW.findLand(DW.BIOMES[sp.biomes[0]].c[0], DW.BIOMES[sp.biomes[0]].c[1]);
      var m = newAnimal(sp, home, null);
      m.home = home.clone(); m.rest = (randomIn(sp.biomes[0], function (x, z) { return okLand(x, z) && Math.hypot(x - home.x, z - home.z) > 120; }, 300) || home).clone();
      m.state = 'roam'; m.spotted = false; m.enraged = false; m.enragedOnce = false; m.fled = 0; m.cool = 2; m.stagger = 0; m.staggerMax = m.maxHp * 0.08; m.ko = 0; m.koMax = m.maxHp * 0.1; m.hunger = Math.random();
      m.parts = { head: { hp: m.maxHp * 0.12, broken: false, label: 'head', bit: 1, has: !!(sp.horns && sp.horns !== 'none') || sp.plan === 'hexa' }, tail: { hp: m.maxHp * 0.16, broken: false, label: 'tail', bit: 2, has: sp.plan !== 'hexa' || !!sp.tailSting }, back: { hp: m.maxHp * 0.15, broken: false, label: sp.back === 'shell' ? 'shell' : sp.back === 'crystals' ? 'crystals' : 'back', bit: 4, has: !!(sp.back && sp.back !== 'none') } };
      if (sp.plan === 'serpent') m.parts.tail.label = 'tail end';
      m.woundDmg = {}; m.trackT = 0; m.lastTrack = home.clone(); m.respawn = 0; m.tracked = 0; m.mon = true; m.clashCool = 60 + Math.random() * 60;
      E.monsters.push(m);
      return m;
    };
    DW.MONSTERS.forEach(function (sp) { if (sp.plan === 'special') return; var m = E.spawnMonster(sp); if (sp.apex) { m.dormant = true; } });

    /* ---------------------------------------------------------------- hit tests */
    var tmpQ = new V3();
    function cols(a) {
      if (a.colsFrame === E.frame) return a.cols;
      a.colsFrame = E.frame;
      var b = a.b, s = a.scale, cy = Math.cos(a.yaw), sy = Math.sin(a.yaw), nb = b.neckBase, pitch = a.look * 0.9 * (b.neckAmp || 1);
      var cp = Math.cos(pitch), spn = Math.sin(pitch), serp = a.sp.plan === 'serpent', u = b.uni;
      if (a.cols.length !== b.cols.length) { a.cols = b.cols.map(function (c, i) { return { id: a.id + ':' + i, r: c.r * s, part: c.part, wp: new V3(), on: true, mon: a, li: i }; }); }
      for (var i = 0; i < b.cols.length; i++) {
        var c = b.cols[i], x = c.x, y = c.y, z = c.z;
        if (c.part === 'head' || c.part === 'neck') { var dy = y - nb[1], dz = z - nb[2]; y = nb[1] + dy * cp - dz * spn; z = nb[2] + dy * spn + dz * cp; }
        if (serp) { var al = Math.max(0, -z / (b.serpentLen || 1)); x += Math.sin(a.phase - al * u.uWaves.value) * u.uWaveAmp.value * (0.25 + al) * (0.35 + a.gait * 0.65); }
        if (c.part === 'tail' && a.tailCut) { a.cols[i].on = false; }
        a.cols[i].wp.set(a.pos.x + (x * cy + z * sy) * s, a.pos.y + a.lift + y * s, a.pos.z + (-x * sy + z * cy) * s);
      }
      a.wounds.forEach(function (w) { var c = a.cols[w.ci]; if (c) w.pos.copy(c.wp).addScaledVector(w.off, c.r * 0.85); });
      return a.cols;
    }
    E.cols = cols;
    function segSphere(a, b, c, r) {
      var abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z, l2 = abx * abx + aby * aby + abz * abz;
      var t = l2 > 0 ? ((c.x - a.x) * abx + (c.y - a.y) * aby + (c.z - a.z) * abz) / l2 : 0; t = Math.max(0, Math.min(1, t));
      var px = a.x + abx * t - c.x, py = a.y + aby * t - c.y, pz = a.z + abz * t - c.z;
      return px * px + py * py + pz * pz <= r * r ? t : -1;
    }
    E.hitSegment = function (A, Bp, rad, skip) {
      var best = null, bt = 2;
      for (var i = 0; i < E.animals.length; i++) {
        var a = E.animals[i]; if (!a.alive || a.under) continue;
        var reach = a.radius * 2 + 6; if (Math.abs(a.pos.x - A.x) > reach + 40 || Math.abs(a.pos.z - A.z) > reach + 40) continue;
        if (a.sp.role === 'titan' && !a.sp.hittable) continue;
        if (a.sp.role !== 'monster' && a.pos.distanceTo(A) > reach + 30) continue;
        for (var k = 0; k < a.wounds.length; k++) { var w = a.wounds[k]; cols(a); var tw = segSphere(A, Bp, w.pos, 0.6 + rad); if (tw >= 0 && tw < bt && !(skip && skip['w' + w.id])) { bt = tw; best = { c: a.cols[w.ci], wound: w, mon: a }; } }
        var cs = cols(a);
        for (k = 0; k < cs.length; k++) { var c = cs[k]; if (!c.on || (skip && skip[c.id])) continue; var t = segSphere(A, Bp, c.wp, c.r + rad); if (t >= 0 && t < bt) { bt = t; best = { c: c, mon: a }; } }
      }
      if (best) { best.point = new V3().lerpVectors(A, Bp, bt); if (best.wound && skip) skip['w' + best.wound.id] = true; }
      return best;
    };
    E.sphereNear = function (p, r) { for (var i = 0; i < E.animals.length; i++) { var a = E.animals[i]; if (!a.alive || a.pos.distanceTo(p) > a.radius * 3 + r + 10) continue; var cs = cols(a); for (var k = 0; k < cs.length; k++) if (cs[k].on && cs[k].wp.distanceTo(p) < cs[k].r + r) return cs[k]; } return null; };
    E.nearestWound = function (a, p, maxD) { if (!a) return null; cols(a); var best = null, bd = maxD || 6; a.wounds.forEach(function (w) { var d = w.pos.distanceTo(p); if (d < bd) { bd = d; best = w; } }); return best; };

    /* ---------------------------------------------------------------- wounds (glowing weak points) */
    var woundGeo = new THREE.SphereGeometry(0.42, 12, 10), ringGeo = new THREE.TorusGeometry(0.6, 0.06, 6, 20);
    var woundMeshes = [];
    function woundMesh() {
      for (var i = 0; i < woundMeshes.length; i++) if (!woundMeshes[i].used) { woundMeshes[i].used = true; return woundMeshes[i]; }
      var m = new THREE.Mesh(woundGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.7, 0.35), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.35 }));
      var r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 1.6, 0.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, side: THREE.DoubleSide }));
      m.add(r); scene.add(m); var o = { mesh: m, ring: r, used: true }; woundMeshes.push(o); return o;
    }
    function openWound(a, c, point) {
      var off = new V3().subVectors(point, c.wp); if (off.lengthSq() < 1e-4) off.set(0, 1, 0); off.normalize();
      var wm = woundMesh(), w = { id: Math.random().toString(36).slice(2, 7), ci: c.li, off: off, pos: new V3().copy(c.wp).addScaledVector(off, c.r * 0.85), t: 0, wm: wm, c: c };
      wm.mesh.scale.setScalar(Math.max(1, a.scale * 0.35)); wm.mesh.visible = true; a.wounds.push(w); ev('wound', a, w);
    }
    function closeWound(a, w) { var i = a.wounds.indexOf(w); if (i >= 0) a.wounds.splice(i, 1); w.wm.used = false; w.wm.mesh.visible = false; }

    /* ---------------------------------------------------------------- damage */
    E.damage = function (a, hit, base, kind, element) {
      if (!a.alive) return null;
      var sp = a.sp, dmg = base, crit = false, wound = !!hit.wound, part = hit.c.part;
      if (part === 'head') dmg *= 1.25; else if (part === 'tail') dmg *= 1.05; else if (part === 'leg') dmg *= 0.9;
      if (element && element !== 'none') { if (sp.weak === element) { dmg *= 1.35; crit = true; } else if (sp.element === element) dmg *= 0.75; }
      if (wound) { dmg *= kind === 'focus' ? 3 : 1.6; crit = true; }
      if (a.state === 'sleep' && !a.sleepBonus) { dmg *= 2; a.sleepBonus = true; ev('sleepHit', a); }
      dmg = Math.round(dmg);
      a.hp = Math.max(0, a.hp - dmg); a.flash = 1; a.wasHit = 4; a.lastHitBy = 'player';
      if (a.mon) {
        a.spotted = true; E.target = a;
        var pk = part === 'head' || part === 'neck' ? 'head' : part === 'tail' ? 'tail' : 'back', P = a.parts[pk];
        if (P && P.has && !P.broken && (pk !== 'back' || part === 'body')) { P.hp -= dmg; if (P.hp <= 0) breakPart(a, pk); }
        a.woundDmg[part] = (a.woundDmg[part] || 0) + dmg;
        if (!wound && a.woundDmg[part] > a.maxHp * 0.045 && a.wounds.length < 4 && hit.point) { a.woundDmg[part] = 0; openWound(a, hit.c, hit.point); }
        if (wound && kind === 'focus') { closeWound(a, hit.wound); a.stagger += a.maxHp * 0.04; ev('popped', a); }
        a.stagger += dmg; if (part === 'head') a.ko += dmg * (kind === 'charged3' || kind === 'charged2' ? 1.6 : 1);
        if (a.state === 'roam' || a.state === 'sleep' || a.state === 'rest' || a.state === 'feed' || a.state === 'eat') setState(a, 'roar');
        if (a.ko >= a.koMax && canFlinch(a)) { a.ko = 0; a.koMax *= 1.4; setState(a, 'topple'); ev('topple', a); }
        else if (a.stagger >= a.staggerMax && canFlinch(a)) { a.stagger = 0; a.staggerMax *= 1.3; setState(a, 'flinch'); }
      } else if (a.alive && a.hp > 0) {
        // small game: flee or fight back, and the whole group panics
        if (a.sp.temper === 'aggressive' || a.sp.temper === 'territorial') { a.state = 'chase'; a.st = 0; a.angry = 12; }
        else panicGroup(a.group, E.player ? E.player.pos : a.pos);
      }
      if (a.hp <= 0) die(a, 'player');
      return { dmg: dmg, wound: wound, crit: crit, part: part };
    };
    function breakPart(a, k) {
      var P = a.parts[k]; P.broken = true; a.brk |= P.bit;
      if (k === 'tail') { a.tailCut = true; var tp = null; cols(a).forEach(function (c) { if (c.part === 'tail') tp = c.wp; }); if (tp) E.carcasses.push({ pos: tp.clone().setY(DW.ground(tp.x, tp.z)), sp: a.sp, carves: 2, t: 600, tail: true, mon: a }); }
      setState(a, 'flinch'); ev('break', a, { part: k, label: P.label });
    }
    function canFlinch(a) { return a.state !== 'topple' && a.state !== 'dead' && a.state !== 'roar' && a.state !== 'clash'; }
    function setState(a, s) { if (a.atk && a.atk.warn) DW.unwarn(a.atk.warn); a.state = s; a.st = 0; a.atk = null; a.lift = Math.max(0, a.lift); }
    function die(a, by) {
      a.alive = false; a.state = 'dead'; a.st = 0; a.deadT = 0; a.speed = 0; if (a.atk && a.atk.warn) DW.unwarn(a.atk.warn); a.atk = null; a.under = false;
      a.wounds.slice().forEach(function (w) { closeWound(a, w); });
      if (a.group && !a.keep) { a.group.dead++; a.group.regrow = 240; panicGroup(a.group, a.pos); }
      if (!a.mon) E.carcasses.push({ pos: a.pos.clone(), sp: a.sp, carves: a.maxCarves, t: 120, a: a });
      else { a.respawn = 420; E.carcasses.push({ pos: a.pos.clone(), sp: a.sp, carves: 3, t: 420, a: a, mon: a }); }
      ev('dead', a, { by: by });
    }
    E.die = die;
    /* ---------------------------------------------------------------- taming contract helpers (used by dw/tame.js)
       E.adopt(a, ctrl)       mark a living animal tamed: a.tamed = a.keep = true, a.ctrl = ctrl; detaches it from its wild group
       E.release(a)           back to the wild (rejoins its group if that group is awake, else wanders off and is recycled)
       E.spawnAnimal(id, pos) build one animal of species id outside any wild group (restoring saved companions)
       ctrl(a, dt, E, io) runs before the wild AI each frame; return true to skip the wild AI (move() still applies a.want / a.faceY). */
    function soloGroup(sp, pos) { return { sp: sp, biome: DW.biomeAt(pos.x, pos.z), home: pos.clone(), pos: pos.clone(), members: [], active: true, count: 1, dead: 0, regrow: 0, hunger: 0, panic: 0, threat: new V3(), wander: pos.clone(), wanderT: 0, solo: true }; }
    E.adopt = function (a, ctrl) {
      if (!a || !a.alive) return null;
      a.tamed = true; a.keep = true; if (ctrl) a.ctrl = ctrl;
      var g = a.group;
      if (g && !g.solo) { var gi = g.members.indexOf(a); if (gi >= 0) g.members.splice(gi, 1); g.count = Math.max(0, g.count - 1); a.keptFrom = g; a.group = soloGroup(a.sp, a.pos); a.group.members.push(a); }
      else if (!g) { a.group = soloGroup(a.sp, a.pos); a.group.members.push(a); }
      if (a.state === 'chase' || a.state === 'flee' || a.state === 'chase2') { a.state = 'idle'; a.st = 0; }
      a.prey = null; ev('tamed', a);
      return a;
    };
    E.release = function (a) {
      if (!a) return;
      a.tamed = false; a.keep = false; a.ctrl = null;
      var g = a.keptFrom;
      if (g && g.active) { a.group = g; g.members.push(a); g.count++; }
      else { if (g) g.count++; a.group = a.group || soloGroup(a.sp, a.pos); a.recycleT = 20; }
      a.keptFrom = null;
    };
    E.spawnAnimal = function (id, pos) {
      var sp = DW.SPECIES.filter(function (s) { return s.id === id; })[0]; if (!sp) return null;
      var p = pos.clone(); p.y = DW.height(p.x, p.z);
      var a = newAnimal(sp, p, null); a.group = soloGroup(sp, p); a.group.members.push(a); a.state = sp.role === 'flock' ? 'fly' : 'idle';
      E.animals.push(a); return a;
    };
    function panicGroup(g, from) { if (!g) return; g.panic = 8; g.threat.copy(from); }

    /* ---------------------------------------------------------------- projectiles (spit, quills) */
    var shots = [];
    function lob(from, to, dur, el, dmg, r, owner) { var w = DW.warn(to.x, to.z, r, dur, ELC[el] || 0xff5a3a, 'ring'); shots.push({ from: from.clone(), to: to.clone(), t: 0, dur: dur, el: el, dmg: dmg, r: r, warn: w, owner: owner }); }
    function updateShots(dt, plr) {
      for (var i = shots.length - 1; i >= 0; i--) {
        var s = shots[i]; s.t += dt; var f = Math.min(1, s.t / s.dur);
        tmp.lerpVectors(s.from, s.to, f); tmp.y += Math.sin(f * PI) * 8;
        DW.fx.spawn(tmp.x, tmp.y, tmp.z, 0, 0, 0, ELC[s.el] || 0xffb070, 0.35, 0.35, 0, 1);
        if (f >= 1) {
          DW.unwarn(s.warn); DW.fx.burst(s.to, 18, 6, ELC[s.el] || 0xffb070, 0.6, 0.25, 6); DW.dust.burst(tmp.set(s.to.x, s.to.y + 0.3, s.to.z), 10, 4, 0x8a7058, 0.8, 0.8, 1, 0.2);
          if (plr && Math.hypot(plr.pos.x - s.to.x, plr.pos.z - s.to.z) < s.r && hurtPlayer(s.owner, s.dmg, 1, s.to, s.el)) { /* hit */ }
          shots.splice(i, 1);
        }
      }
    }

    /* ---------------------------------------------------------------- tracks: glowing spoor monsters leave behind */
    var trackGeo = (function () { var it = []; for (var i = 0; i < 3; i++) it.push({ geo: K.xf(new THREE.BoxGeometry(0.12, 0.04, 0.9), (i - 1) * 0.28, 0.02, 0, 0, (i - 1) * 0.15, 0), color: 0xffffff, emissive: 1 }); return K.merge(it); })();
    var trackMesh = new THREE.InstancedMesh(trackGeo, DW.mat({ roughness: 0.6, glow: 2.4 }), 80); trackMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(80 * 3), 3); trackMesh.count = 0; trackMesh.frustumCulled = false; scene.add(trackMesh);
    var TM = new THREE.Matrix4(), TQ = new THREE.Quaternion(), TS = new V3(), TC = new THREE.Color();
    function dropTrack(m) {
      if (E.tracks.length >= 80) E.tracks.shift();
      E.tracks.push({ pos: m.pos.clone().setY(DW.ground(m.pos.x, m.pos.z) + 0.05), yaw: m.yaw, m: m, sp: m.sp, t: 300, scale: Math.max(1.2, m.scale * 0.8) });
      redrawTracks();
    }
    function redrawTracks() {
      E.tracks.forEach(function (t, i) { TQ.setFromAxisAngle(tmp.set(0, 1, 0), t.yaw); TS.setScalar(t.scale); TM.compose(t.pos, TQ, TS); trackMesh.setMatrixAt(i, TM); TC.set(ELC[t.sp.element] || 0xffb070); trackMesh.setColorAt(i, TC); });
      trackMesh.count = E.tracks.length; trackMesh.instanceMatrix.needsUpdate = true; if (trackMesh.instanceColor) trackMesh.instanceColor.needsUpdate = true;
    }
    /* tracks for animals that live outside the ecosystem (the Vharkhal): kind lets main.js tell them apart */
    E.addTrack = function (pos, yaw, sp, kind) { if (E.tracks.length >= 80) E.tracks.shift(); var t = { pos: pos.clone().setY(DW.ground(pos.x, pos.z) + 0.05), yaw: yaw, m: null, sp: sp, t: 360, scale: 1.6, kind: kind || null }; E.tracks.push(t); redrawTracks(); return t; };
    E.nearTrack = function (p, r) { var best = null, bd = r || 3; E.tracks.forEach(function (t) { var d = Math.hypot(t.pos.x - p.x, t.pos.z - p.z); if (d < bd) { bd = d; best = t; } }); return best; };
    E.takeTrack = function (t) { var i = E.tracks.indexOf(t); if (i >= 0) E.tracks.splice(i, 1); redrawTracks(); if (t.m && t.m.alive) t.m.tracked = 150; };

    /* ---------------------------------------------------------------- player damage */
    function hurtPlayer(a, dmg, power, from, el) {
      var plr = E.player; if (!plr || plr.state === 'dead' || (a && a.tamed)) return false;
      var ok = plr.hurt(dmg, from || a.pos, power);
      if (ok && E.onPlayerHit) E.onPlayerHit(dmg, el || (a && a.sp.element) || 'none', a);
      return ok;
    }
    function nearPlr(a, c, extra) { var p = E.player.pos; return Math.hypot(p.x - c.wp.x, p.y + 0.9 - c.wp.y, p.z - c.wp.z) < c.r + (extra || 0.6); }

    /* ---------------------------------------------------------------- monster AI */
    function pickAttack(m, dist, ang) {
      var list = m.sp.attacks, opts = [];
      list.forEach(function (n) {
        var ok = n === 'bite' ? dist < 6 + m.scale * 2.2 && Math.abs(ang) < 0.6
          : n === 'sweep' ? dist < 5 + m.scale * 3
          : n === 'stomp' || n === 'quake' ? dist < 6 + m.scale * 2.5
          : n === 'charge' ? dist > 12 && dist < 50 && Math.abs(ang) < 0.35
          : n === 'pounce' ? dist > 8 && dist < 30 && Math.abs(ang) < 0.5
          : n === 'breath' ? dist < 22 && Math.abs(ang) < 0.35
          : n === 'spit' || n === 'quills' ? dist > 7 && dist < 40
          : n === 'burrow' ? dist > 10 && dist < 60
          : n === 'dive' ? dist > 14 && dist < 60
          : n === 'roar' ? !m.roaredRecently : false;
        if (ok) opts.push(n);
      });
      return opts.length ? opts[(Math.random() * opts.length) | 0] : null;
    }
    function startAttack(m, name, tgt) {
      var A = ATK[name], sp = m.enraged ? 0.78 : 1, f = tmp.set(Math.sin(m.yaw), 0, Math.cos(m.yaw)), s = m.scale;
      m.atk = { name: name, A: A, t: 0, wind: A.wind * sp, act: A.act, rec: A.rec * sp, hit: false, done: false, dist: 0, tgt: tgt, warn: null, base: m.pos.clone(), aim: tgt.pos.clone() };
      m.state = 'attack'; m.st = 0;
      var W = null, col = ELC[m.sp.element] || 0xff5a3a;
      if (name === 'sweep') W = DW.warn(m.pos.x, m.pos.z, 3.5 + s * 3.2, m.atk.wind, 0xff5a3a, 'ring');
      if (name === 'stomp') W = DW.warn(m.pos.x + f.x * s * 2, m.pos.z + f.z * s * 2, 3.5 + s * 1.6, m.atk.wind, 0xff5a3a, 'ring');
      if (name === 'quake') W = DW.warn(m.pos.x, m.pos.z, 8 + s * 3, m.atk.wind, 0xff3a2a, 'ring');
      if (name === 'charge') W = DW.warn(m.pos.x + f.x * 3, m.pos.z + f.z * 3, 1.2 + s * 0.7, m.atk.wind, 0xff7a30, 'rect', m.yaw, 40);
      if (name === 'breath') W = DW.warn(m.pos.x + f.x * s * 2, m.pos.z + f.z * s * 2, 1.6 + s * 0.4, m.atk.wind + 0.2, col, 'rect', m.yaw, 20);
      if (name === 'pounce') { m.atk.aim.copy(tgt.pos); W = DW.warn(tgt.pos.x, tgt.pos.z, 3 + s * 0.7, m.atk.wind + m.atk.act * 0.8, 0xff5a3a, 'ring'); }
      if (name === 'dive') { m.atk.aim.copy(tgt.pos); W = DW.warn(m.pos.x, m.pos.z, 1.5 + s * 0.6, m.atk.wind + 0.5, 0xff7a30, 'rect', Math.atan2(tgt.pos.x - m.pos.x, tgt.pos.z - m.pos.z), Math.hypot(tgt.pos.x - m.pos.x, tgt.pos.z - m.pos.z) + 12); }
      if (W) { W.auto = true; m.atk.warn = W; }
      growl(m, name === 'charge' || name === 'roar' || name === 'quake' ? 1.2 : 0.6);
    }
    function growl(m, v) { var f = 140 / Math.sqrt(m.scale); if (E.player && m.pos.distanceTo(E.player.pos) > 140) return; K.audio.tone(f * 0.5, 0.6 * v, { type: 'sawtooth', vol: 0.08 * v, slide: f * 0.35 }); K.audio.noise(0.6 * v, { vol: 0.07 * v, freq: 420, slide: 160 }); }
    function roarSound(m) { var f = 150 / Math.sqrt(m.scale); [[f, f * 0.66], [f * 1.5, f * 0.95], [f * 0.66, f * 0.46]].forEach(function (q, i) { K.audio.tone(q[0], 1.7, { type: 'sawtooth', vol: 0.11, slide: q[1], attack: 0.12, delay: i * 0.03 }); }); K.audio.noise(1.8, { vol: 0.24, freq: 900, slide: 200, attack: 0.15 }); }

    function attack(m, dt, io) {
      var A = m.atk, t = (A.t += dt), ph = t < A.wind ? 0 : t < A.wind + A.act ? 1 : 2, ta = t - A.wind, s = m.scale, tgt = A.tgt, dmgB = (m.sp.rank || 2) * 9 + 6, mul = m.enraged ? 1.2 : 1;
      var dmg = dmgB * A.A.dmg * mul, f = tmp2.set(Math.sin(m.yaw), 0, Math.cos(m.yaw)), toT = Math.atan2(tgt.pos.x - m.pos.x, tgt.pos.z - m.pos.z), isP = tgt === E.player, el = m.sp.element;
      m.want = 0; m.faceY = null; m.turnRate = 0; m.look = 0; m.jaw = 0.1;
      function hitT(power, d, from) { if (A.hit) return; A.hit = true; if (isP) hurtPlayer(m, d == null ? dmg : d, power, from, el); else clashHit(m, tgt, (d == null ? dmg : d)); }
      function inReach(r, center) { var c = center || m.pos; return Math.hypot(tgt.pos.x - c.x, tgt.pos.z - c.z) < r + (isP ? 0 : tgt.radius); }
      var head = null; cols(m).forEach(function (c) { if (c.part === 'head') head = c; });
      switch (A.name) {
        case 'bite':
          if (ph === 0) { m.faceY = toT; m.turnRate = 4; m.look = -0.5; m.jaw = 0.35; }
          if (ph === 1) { m.atkSpeed = (9 + s * 2) * Math.sin(Math.min(1, ta / A.act) * PI) + 2; m.look = 0.45; m.jaw = 1; if (head && (isP ? nearPlr(m, head, 1.0 + s * 0.15) : inReach(head.r + 2, head.wp))) hitT(1); if (!A.snd) { A.snd = true; K.audio.tone(200 / Math.sqrt(s), 0.25, { type: 'square', vol: 0.07, slide: 60 }); } }
          break;
        case 'sweep':
          if (ph === 0) { m.turn = -1; }
          if (ph === 1) { var k = ta / A.act, pk = (ta - dt) / A.act; m.yaw += (ease(Math.min(1, k)) - ease(Math.max(0, pk))) * PI * 2; m.turn = 1; if (inReach(3.5 + s * 3.2) && !A.hit) hitT(2); if (!A.snd) { A.snd = true; K.audio.noise(0.8, { vol: 0.14, type: 'bandpass', freq: 300, slide: 1400, q: 1.2 }); } }
          break;
        case 'charge':
          if (ph === 0) { m.faceY = toT; m.turnRate = 1.6; m.look = 0.3; if (Math.random() < dt * 8) DW.dust.spawn(m.pos.x + f.x * 2, m.pos.y + 0.3, m.pos.z + f.z * 2, rnd(-1.5, 1.5), 1.5, rnd(-1.5, 1.5), 0x8a7058, 0.8, 0.8 * s, 0, 1); }
          if (ph === 1) { m.atkSpeed = m.sp.run * 1.6 * mul; m.faceY = toT; m.turnRate = 0.35; m.look = 0.4; A.dist += m.atkSpeed * dt; if (inReach(m.radius + 1.2, tmp3.copy(m.pos).addScaledVector(f, m.radius * 0.5))) hitT(2); if (A.dist > 45) A.t = A.wind + A.act; if (Math.random() < dt * 16) DW.dust.spawn(m.pos.x, m.pos.y + 0.3, m.pos.z, rnd(-2, 2), 2, rnd(-2, 2), 0x8a7058, 1.0, 1.0 * s, 0, 1); }
          if (ph === 2) m.atkSpeed = Math.max(0, 10 - (t - A.wind - A.act) * 16);
          break;
        case 'stomp': case 'quake':
          var big = A.name === 'quake';
          if (ph === 0) { var kk = t / A.wind; m.pitch = -0.45 * kk * (big ? 1.2 : 1); m.lift = s * 0.5 * kk * (big ? 1.6 : 1); m.look = -0.4; m.jaw = 0.5; m.faceY = toT; m.turnRate = 1.5; }
          if (ph === 1 && !A.done) {
            A.done = true; m.pitch = 0.08; m.lift = 0; var cx = big ? m.pos.x : m.pos.x + f.x * s * 2, cz = big ? m.pos.z : m.pos.z + f.z * s * 2, R = big ? 8 + s * 3 : 3.5 + s * 1.6;
            io.shake(big ? 1.2 : 0.8); K.audio.thud(big ? 1.6 : 1.2); K.audio.noise(1.2, { vol: 0.25, freq: 500, slide: 60 });
            DW.dust.burst(tmp.set(cx, DW.height(cx, cz) + 0.5, cz), big ? 80 : 40, big ? 16 : 10, 0x8a7058, 1.2, 1.4 * Math.sqrt(s), 1, 0.25); DW.fx.burst(tmp, 24, 9, ELC[el] || 0xff8a3a, 0.6, 0.3, 8);
            if (inReach(R, tmp3.set(cx, 0, cz)) && (!isP || E.player.pos.y < DW.ground(E.player.pos.x, E.player.pos.z) + 1.6)) hitT(2, null, tmp3);
          }
          if (ph === 2) { m.pitch *= 0.9; }
          break;
        case 'pounce':
          if (ph === 0) { m.faceY = toT; m.turnRate = 5; m.lift = -0.25 * s * (t / A.wind); m.look = 0.2; }
          if (ph === 1) {
            var pf = Math.min(1, ta / A.act); m.pos.x = A.base.x + (A.aim.x - A.base.x) * pf * 0.92; m.pos.z = A.base.z + (A.aim.z - A.base.z) * pf * 0.92; m.lift = Math.sin(pf * PI) * (3 + s * 1.2); m.pitch = (0.5 - pf) * 0.6; m.jaw = 0.9;
            if (pf >= 1 && !A.done) { A.done = true; m.lift = 0; m.pitch = 0; io.shake(0.7); K.audio.thud(1); DW.dust.burst(tmp.set(m.pos.x, m.pos.y + 0.3, m.pos.z), 30, 8, 0x8a7058, 1, 1.2, 1, 0.3); if (inReach(3 + s * 0.7, A.aim)) hitT(2); }
          }
          break;
        case 'breath':
          if (ph === 0) { m.faceY = toT; m.turnRate = 2.2; m.look = -0.55; m.jaw = 0.4; }
          if (ph === 1) {
            m.look = 0.15; m.jaw = 1; m.faceY = toT; m.turnRate = 0.45;
            var hp2 = head ? head.wp : tmp3.copy(m.pos).setY(m.pos.y + 3);
            for (var q = 0; q < 6; q++) { var spd = 22 + Math.random() * 8; DW.fx.spawn(hp2.x + f.x, hp2.y, hp2.z + f.z, f.x * spd + rnd(-3, 3), rnd(-3, 1), f.z * spd + rnd(-3, 3), ELC[el] || 0xffb070, 0.8, 0.5 + s * 0.12, 3, 0.5); }
            A.tick = (A.tick || 0) - dt;
            if (A.tick <= 0) {
              A.tick = 0.25; var dx = tgt.pos.x - m.pos.x, dz = tgt.pos.z - m.pos.z, along = dx * f.x + dz * f.z, side = Math.abs(dx * f.z - dz * f.x);
              if (along > 0 && along < 22 && side < 1.6 + s * 0.4 + along * 0.08) { A.hit = false; hitT(1, dmg, m.pos); }
            }
            if (!A.snd) { A.snd = true; K.audio.noise(A.act, { vol: 0.2, freq: el === 'frost' ? 2400 : 900, slide: 400 }); }
          }
          break;
        case 'spit': case 'quills':
          if (ph === 0) { m.faceY = toT; m.turnRate = 3; m.look = A.name === 'spit' ? -0.4 : 0.3; m.jaw = A.name === 'spit' ? 0.6 : 0; if (A.name === 'quills') m.roll = Math.sin(t * 40) * 0.04; }
          if (ph === 1 && !A.done) {
            A.done = true; m.roll = 0; var o = head && A.name === 'spit' ? head.wp : tmp3.copy(m.pos).setY(m.pos.y + m.b.height * s * 0.8);
            var n = A.name === 'spit' ? 3 : 7;
            for (var j = 0; j < n; j++) {
              var to = new V3();
              if (j === 0 || A.name === 'spit') to.set(tgt.pos.x + rnd(-3, 3) * (j ? 1 : 0.3), 0, tgt.pos.z + rnd(-3, 3) * (j ? 1 : 0.3));
              else { var qa = j / n * PI * 2 + m.yaw; to.set(m.pos.x + Math.sin(qa) * (10 + s * 2), 0, m.pos.z + Math.cos(qa) * (10 + s * 2)); }
              to.y = DW.ground(to.x, to.z); lob(o, to, 0.9 + j * 0.06, A.name === 'spit' ? el : 'none', dmg, 2.4 + s * 0.15, m);
            }
            K.audio.noise(0.4, { vol: 0.12, type: 'bandpass', freq: 700, slide: 1600 });
          }
          break;
        case 'burrow':
          if (ph === 0) { var kb = t / A.wind; m.lift = -kb * m.b.height * s * 1.2; if (Math.random() < dt * 30) DW.dust.spawn(m.pos.x + rnd(-2, 2) * s, m.pos.y, m.pos.z + rnd(-2, 2) * s, rnd(-2, 2), 4, rnd(-2, 2), 0x9a8060, 1, 1.2 * s, 2, 0.5); }
          if (ph === 1) {
            m.under = true; m.lift = -m.b.height * s * 1.4; m.faceY = toT; m.turnRate = 4; m.atkSpeed = ta < A.act - 1.0 ? m.sp.run * 1.2 : 0;
            if (Math.random() < dt * 25) DW.dust.spawn(m.pos.x, DW.ground(m.pos.x, m.pos.z) + 0.2, m.pos.z, rnd(-2, 2), 3, rnd(-2, 2), 0x9a8060, 0.9, 1.4, 4, 0.5);
            if (ta > A.act - 1.0 && !A.warned) { A.warned = true; A.aim.copy(tgt.pos); var w = DW.warn(A.aim.x, A.aim.z, 3.5 + s * 0.6, 1.0, ELC[el] || 0xff5a3a, 'ring'); if (w) w.auto = true; }
            if (A.warned) { m.atkSpeed = 0; m.pos.x += (A.aim.x - m.pos.x) * Math.min(1, dt * 4); m.pos.z += (A.aim.z - m.pos.z) * Math.min(1, dt * 4); }
          }
          if (ph === 2 && !A.done) { A.done = true; m.under = false; io.shake(1.0); K.audio.thud(1.4); DW.dust.burst(tmp.set(m.pos.x, m.pos.y + 0.5, m.pos.z), 60, 14, 0x9a8060, 1.4, 1.6, 4, 0.3); if (inReach(3.5 + s * 0.6, A.aim)) hitT(2); }
          if (ph === 2) { m.lift = Math.min(0, m.lift + dt * 20); m.look = -0.6; m.jaw = 0.8; }
          break;
        case 'dive':
          if (ph === 0) { var kd = t / A.wind; m.lift = kd * (8 + s * 2); m.wing = 1; m.faceY = toT; m.turnRate = 3; A.aim.copy(tgt.pos); }
          if (ph === 1) {
            m.wing = 1; var dd = Math.min(1, ta / A.act); m.atkSpeed = m.sp.run * 2.2; m.faceY = Math.atan2(A.aim.x - m.pos.x, A.aim.z - m.pos.z); m.turnRate = 0.6;
            m.lift = (8 + s * 2) * Math.abs(Math.cos(dd * PI)) * (dd < 0.5 ? 1 : 0.4); m.pitch = dd < 0.5 ? 0.35 : -0.2;
            if (m.lift < 3 + s && inReach(m.radius + 1.5)) hitT(2);
          }
          if (ph === 2) { m.lift = Math.max(0, m.lift - dt * 12); m.wing = Math.max(0, 1 - (t - A.wind - A.act) * 1.5); m.pitch = 0; m.atkSpeed = Math.max(0, (m.atkSpeed || 0) - dt * 20); }
          break;
        case 'roar':
          m.look = -0.7; m.jaw = ph >= 1 ? 1 : 0.3;
          if (ph === 1 && !A.done) { A.done = true; roarSound(m); io.shake(0.7); m.roaredRecently = 20; if (isP && inReach(10 + s * 2) && E.player.state !== 'dodge' && !E.player.riding) E.player.hurt(0, m.pos, 1); }
          break;
      }
      if (t > A.wind + A.act + A.rec) { m.atk = null; m.state = m.clashWith ? 'clash' : 'hunt'; m.st = 0; m.lift = m.under ? 0 : m.lift; m.under = false; m.pitch = 0; m.roll = 0; m.wing = 0; m.cool = rnd(0.6, 1.6) * (m.enraged ? 0.55 : 1); }
    }
    function ease(x) { return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; }

    /* turf wars: two monsters meet, both are worked up, they fight. The loser runs */
    function clashHit(m, other, d) {
      var dmg = Math.round(other.maxHp * 0.05 * (0.8 + (m.sp.rank || 2) * 0.12)); other.hp = Math.max(1, other.hp - dmg); other.flash = 1;
      DW.fx.burst(tmp.set(other.pos.x, other.pos.y + other.b.lockY * other.scale, other.pos.z), 26, 9, 0xffb060, 0.6, 0.3, 8);
      if (E.player && other.pos.distanceTo(E.player.pos) < 160) { K.audio.thud(1); E.onClashHit && E.onClashHit(m, other, dmg); }
      if (other.hp < other.maxHp * 0.35) endClash(m, other);
    }
    function startClash(a, b) {
      a.clashWith = b; b.clashWith = a; a.clashT = 18; b.clashT = 18; a.state = 'clash'; b.state = 'clash'; a.st = b.st = 0; a.cool = 0.8; b.cool = 1.6; a.spotted = b.spotted = true;
      ev('clash', a, b);
    }
    function endClash(a, b) {
      var loser = a.hp / a.maxHp < b.hp / b.maxHp ? a : b, winner = loser === a ? b : a;
      [a, b].forEach(function (m) { m.clashWith = null; m.clashCool = 240; if (m.state === 'clash') setState(m, 'roam'); });
      setState(loser, 'flee'); loser.fled = Math.max(loser.fled, 0); setState(winner, 'roar');
      ev('clashEnd', winner, loser);
    }

    function updateMonster(m, dt, io, near) {
      var plr = E.player, dp = Math.hypot(plr.pos.x - m.pos.x, plr.pos.z - m.pos.z), sp = m.sp, s = m.scale, tem = io.tempest, night = DW.time.night > 0.5;
      m.st += dt; m.cool -= dt; m.flash = Math.max(0, m.flash - dt * 5); m.wasHit = Math.max(0, (m.wasHit || 0) - dt); m.tracked = Math.max(0, m.tracked - dt); m.clashCool -= dt; if (m.roaredRecently) m.roaredRecently = Math.max(0, m.roaredRecently - dt);
      m.want = 0; m.faceY = null; m.turnRate = 2.2; m.look = K.damp(m.look, 0, 3, dt); m.jaw = K.damp(m.jaw, 0.05, 6, dt); m.turn = K.damp(m.turn, 0, 4, dt);
      m.hunger += dt / 400;
      if (m.alive && m.ctrl && m.ctrl(m, dt, E, io)) return;   // tamed / scripted monsters
      var notice = (sp.active === 'night' ? (night ? 60 : 30) : (night ? 36 : 52)) * (plr.riding ? 1.2 : 1) * (plr.sprinting ? 1.25 : 1);
      if (m.alive && near) {
        if (!m.enraged && m.spotted && (m.state === 'hunt') && ((tem && (m.enrageT || 0) <= 0) || (m.hp < m.maxHp * 0.5 && !m.enragedOnce))) { m.enraged = true; m.enragedOnce = true; m.enrageT = 50; setState(m, 'roar'); m.enrageRoar = true; }
        if (m.enraged) { m.enrageT -= dt; if (m.enrageT <= 0 && !tem) { m.enraged = false; m.enrageT = 25; ev('calm', m); } } else if (m.enrageT > 0) m.enrageT -= dt;
        if (m.fled < 1 && m.hp < m.maxHp * 0.25 && (m.state === 'hunt' || m.state === 'clash')) { m.fled = 1; m.enraged = false; if (m.clashWith) endClash(m, m.clashWith); setState(m, 'flee'); ev('flee', m); }
      }
      switch (m.state) {
        case 'roam':
          if (m.target.distanceToSquared(m.pos) < 64 || m.st > 50) { m.st = 0; var a = Math.random() * 6.283, r = rnd(30, 140); DW.findLand(m.home.x + Math.cos(a) * r, m.home.z + Math.sin(a) * r, m.target, 80); }
          m.faceY = Math.atan2(m.target.x - m.pos.x, m.target.z - m.pos.z); m.want = Math.abs(angDiff(m.yaw, m.faceY)) < 0.8 ? sp.walk : 0.6; m.turnRate = 1.2;
          if (near && m.alive) {
            if (dp < notice && plr.state !== 'dead' || m.wasHit > 0) setState(m, 'roar');
            else if (m.hunger > 1 && Math.random() < dt * 0.2) { var prey = findPrey(m, 70); if (prey) { m.prey = prey; setState(m, 'stalk'); } }
            else if (m.clashCool <= 0) { var rival = findRival(m); if (rival) startClash(m, rival); }
            else if (night && sp.active !== 'night' && Math.random() < dt * 0.02) setState(m, 'rest');
          }
          // tracks every ~18 m of walking
          if (m.pos.distanceToSquared(m.lastTrack) > 18 * 18) { m.lastTrack.copy(m.pos); if (Math.random() < 0.6) dropTrack(m); }
          break;
        case 'stalk':   // hunting prey: the food chain
          if (!m.prey || !m.prey.alive && m.prey.state !== 'dead') { setState(m, 'roam'); break; }
          var pd = m.pos.distanceTo(m.prey.pos);
          m.faceY = Math.atan2(m.prey.pos.x - m.pos.x, m.prey.pos.z - m.pos.z); m.want = pd > 25 ? sp.walk * 1.4 : sp.run * 0.9; m.turnRate = 3;
          if (m.prey.alive && pd < m.radius + 2.5) { m.jaw = 1; m.look = 0.5; m.prey.hp = 0; die(m.prey, m); setState(m, 'feed'); ev('kill', m, m.prey); }
          else if (!m.prey.alive) setState(m, 'feed');
          if (m.st > 25) setState(m, 'roam');
          if (dp < notice * 0.6) setState(m, 'roar');
          break;
        case 'feed':
          m.look = 1; m.jaw = 0.3 + Math.abs(Math.sin(m.st * 4)) * 0.6; if (m.st > 22) { m.hunger = 0; setState(m, 'roam'); }
          if (dp < notice * 0.5 || m.wasHit > 0) setState(m, 'roar');
          break;
        case 'roar':
          m.faceY = Math.atan2(plr.pos.x - m.pos.x, plr.pos.z - m.pos.z); m.turnRate = 3; m.look = -0.7; m.jaw = m.st > 0.35 && m.st < 1.8 ? 1 : 0.2;
          if (m.st < dt * 1.5) { ev(m.spotted ? (m.enrageRoar ? 'enrage' : 'roar') : 'spotted', m); m.spotted = true; E.target = m; }
          if (m.st > 0.45 && !m.roared) { m.roared = true; if (dp < 140) { roarSound(m); io.shake(0.6 * Math.max(0, 1 - dp / 90)); } if (dp < 8 + s * 2 && plr.state !== 'dodge' && !plr.riding) plr.hurt(0, m.pos, 1); }
          if (m.st > 2.0) { m.roared = false; m.enrageRoar = false; setState(m, 'hunt'); m.cool = 0.4; }
          break;
        case 'hunt':
          var toP = Math.atan2(plr.pos.x - m.pos.x, plr.pos.z - m.pos.z), ang = angDiff(m.yaw, toP);
          m.faceY = toP; m.want = Math.abs(ang) < 1 ? (dp > 6 + s * 2 ? sp.run * (m.enraged ? 1.15 : 0.9) : 1.2) : 1.4; m.turnRate = m.enraged ? 2.8 : 2.1;
          if (plr.state === 'dead') { m.want = 0; if (m.st > 4) setState(m, 'roam'); break; }
          if (dp > 160) { m.lost = (m.lost || 0) + dt; if (m.lost > 8) { m.lost = 0; m.spotted = false; setState(m, 'roam'); ev('lost', m); } } else m.lost = 0;
          if (m.cool <= 0) { var an = pickAttack(m, dp, ang); if (an) startAttack(m, an, plr); else m.cool = 0.3; }
          if (m.clashCool <= 0 && dp > 25) { var rv = findRival(m); if (rv) startClash(m, rv); }
          break;
        case 'clash':
          var o2 = m.clashWith; if (!o2 || !o2.alive) { m.clashWith = null; setState(m, 'roar'); break; }
          m.clashT -= dt; if (m.clashT <= 0) { endClash(m, o2); break; }
          var to2 = Math.atan2(o2.pos.x - m.pos.x, o2.pos.z - m.pos.z), d2 = m.pos.distanceTo(o2.pos) - o2.radius;
          m.faceY = to2; m.want = d2 > m.radius + 3 ? sp.run * 0.6 : 0; m.turnRate = 2.5;
          if (m.cool <= 0) { var list = ['bite', 'charge', 'sweep', 'stomp', 'pounce'].filter(function (n) { return sp.attacks.indexOf(n) >= 0; }); if (!list.length) list = ['bite']; var nn = list[(Math.random() * list.length) | 0]; if (nn === 'charge' && d2 < 10) nn = list[0]; startAttack(m, nn, o2); }
          break;
        case 'attack': attack(m, dt, io); m.want = m.atkSpeed || 0; break;
        case 'flinch': if (m.st > 1.1) setState(m, m.clashWith ? 'clash' : 'hunt'); m.look = -0.3; m.jaw = 0.7; m.roll = Math.sin(m.st * 20) * 0.06 * (1 - m.st); break;
        case 'topple': m.roll = K.damp(m.roll, 1.3, 6, dt); m.lift = -m.scale * 0.3; m.jaw = 0.5 + Math.sin(m.st * 6) * 0.3; if (m.st > 3.6) { m.roll = 0; m.lift = 0; setState(m, 'hunt'); m.cool = 0.5; } break;
        case 'flee':
          m.faceY = Math.atan2(m.rest.x - m.pos.x, m.rest.z - m.pos.z); m.want = sp.run * 0.8; m.turnRate = 1.8; m.look = 0.2;
          if (Math.hypot(m.rest.x - m.pos.x, m.rest.z - m.pos.z) < 8) { setState(m, 'sleep'); m.sleepBonus = false; ev('sleep', m); }
          if (m.pos.distanceToSquared(m.lastTrack) > 12 * 12) { m.lastTrack.copy(m.pos); dropTrack(m); }
          break;
        case 'rest':
          m.faceY = Math.atan2(m.rest.x - m.pos.x, m.rest.z - m.pos.z); m.want = Math.hypot(m.rest.x - m.pos.x, m.rest.z - m.pos.z) > 8 ? sp.walk : 0;
          if (m.want === 0) { setState(m, 'sleep'); m.sleepBonus = false; }
          if (near && dp < notice * 0.7) setState(m, 'roar');
          break;
        case 'sleep':
          m.look = 1; m.lift = -m.scale * 0.25; m.hp = Math.min(m.maxHp * (m.fled ? 0.6 : 1), m.hp + m.maxHp * 0.008 * dt);
          if (near && Math.random() < dt * 1.2) DW.fx.spawn(m.pos.x, m.pos.y + m.b.height * m.scale, m.pos.z, 0.2, 0.8, 0, 0x9ab0ff, 2, 0.35, -0.2, 0.3);
          if ((m.fled && m.hp >= m.maxHp * 0.6 && m.st > 25) || (!m.fled && !night && m.st > 40)) { m.lift = 0; setState(m, m.fled ? 'roar' : 'roam'); }
          if (near && !m.fled && dp < 12) { m.lift = 0; setState(m, 'roar'); }
          break;
        case 'dead': m.want = 0; m.roll = K.damp(m.roll, 1.4, 3, dt); m.lift = K.damp(m.lift, -m.scale * 0.3, 3, dt); m.look = K.damp(m.look, 0.6, 3, dt); m.jaw = 0.5; break;
      }
      if (m.state !== 'attack') { m.atkSpeed = 0; if (m.state !== 'topple' && m.state !== 'dead' && m.state !== 'flinch' && m.state !== 'sleep') { m.roll = K.damp(m.roll, 0, 6, dt); m.lift = K.damp(m.lift, 0, 6, dt); m.pitch = K.damp(m.pitch, 0, 6, dt); } }
      m.inTempest = tem;
      // keep the hunter out of the body
      if (near && m.alive && !plr.riding && !m.under && dp < m.radius * 3) { var cs = cols(m); for (var q = 0; q < Math.min(3, cs.length); q++) { var c = cs[q]; if (c.part !== 'body') continue; tmp.set(plr.pos.x - c.wp.x, 0, plr.pos.z - c.wp.z); var d = tmp.length(), mm = c.r + 0.45; if (d < mm && d > 1e-3 && plr.pos.y < c.wp.y + c.r) { plr.pos.x = c.wp.x + tmp.x / d * mm; plr.pos.z = c.wp.z + tmp.z / d * mm; } } }
    }
    function findPrey(m, R) { var best = null, bd = R; E.animals.forEach(function (a) { if (!a.alive || a.mon || a.sp.role !== 'herd' || a.sp.small) return; var d = a.pos.distanceTo(m.pos); if (d < bd) { bd = d; best = a; } }); return best; }
    function findRival(m) { var best = null; E.monsters.forEach(function (o) { if (o === m || !o.alive || o.dormant || o.clashWith || o.clashCool > 0 || o.state === 'flee' || o.state === 'sleep') return; if (o.pos.distanceTo(m.pos) < 36 + (o.radius + m.radius) && Math.random() < 0.5) best = o; }); return best; }

    /* ---------------------------------------------------------------- everyday animals */
    function threatFor(a) {
      var plr = E.player, sp = a.sp, d = Math.hypot(plr.pos.x - a.pos.x, plr.pos.z - a.pos.z);
      var R = sp.temper === 'skittish' ? 26 : sp.temper === 'docile' ? 12 : 16; R *= plr.riding ? 1.6 : plr.sprinting ? 1.4 : (plr.state === 'move' && plr.vel.lengthSq() < 4 ? 0.65 : 1);
      if (d < R && plr.state !== 'dead') return plr.pos;
      if (a.group && a.group.panic > 0) return a.group.threat;
      return null;
    }
    function updateAnimal(a, dt, io) {
      var sp = a.sp, plr = E.player, g = a.group, role = sp.role;
      a.st += dt; a.flash = Math.max(0, a.flash - dt * 5);
      a.want = 0; a.faceY = null; a.turnRate = 3;
      if (a.alive && a.ctrl && a.ctrl(a, dt, E, io)) return;   // tamed / scripted animals
      if (!a.alive) { a.deadT += dt; a.look = 0.6; a.roll = K.damp(a.roll, 1.45, 5, dt); if (sp.flies && a.pos.y > DW.ground(a.pos.x, a.pos.z) + 0.2) { a.alt = Math.max(0, a.alt - dt * 12); } return; }
      var dp = Math.hypot(plr.pos.x - a.pos.x, plr.pos.z - a.pos.z);
      if (a.tamed) { dp = 1e9; if (a.state === 'chase') a.state = 'idle'; }   // tamed animals never turn on the hunter
      if (role === 'herd' || role === 'solo' || role === 'pack') {
        var thr = role === 'pack' || a.tamed ? null : threatFor(a);
        if (a.state === 'chase') {   // territorial/aggressive small animals: run at the hunter, nip, back off
          a.angry -= dt; a.faceY = Math.atan2(plr.pos.x - a.pos.x, plr.pos.z - a.pos.z); a.want = sp.run * 0.9; a.look = 0.2; a.jaw = 0.6;
          if (dp < a.radius + 1.3 && a.st > 0.6) { a.st = 0; hurtPlayer(a, sp.dmg || 8, (a.scale > 2 ? 2 : 1), a.pos, sp.element); }
          if (a.angry <= 0 || dp > 45 || plr.state === 'dead') a.state = 'idle';
          if (a.hp < a.maxHp * 0.3 && sp.temper !== 'aggressive') { a.state = 'flee'; a.st = 0; }
        } else if (thr && sp.temper !== 'aggressive' && !(sp.temper === 'territorial' && a.hp > a.maxHp * 0.5 && dp < 14)) {
          a.state = 'flee'; a.faceY = Math.atan2(a.pos.x - thr.x, a.pos.z - thr.z); a.want = sp.run; a.turnRate = 5; a.look = -0.2;
          if (g && g.panic <= 0) { g.panic = 6; g.threat.copy(thr); }
        } else if (sp.temper === 'territorial' && dp < 12 && plr.state !== 'dead') {
          a.warnT = (a.warnT || 0) + dt; a.faceY = Math.atan2(plr.pos.x - a.pos.x, plr.pos.z - a.pos.z); a.look = -0.4; a.jaw = 0.5 + Math.sin(a.st * 10) * 0.3;
          if (a.warnT > 2.2) { a.warnT = 0; a.state = 'chase'; a.st = 0; a.angry = 5; }
        } else if (role === 'pack') packBrain(a, dt, dp);
        else grazeBrain(a, dt);
      } else if (role === 'flock') flockBrain(a, dt, dp);
      else if (role === 'drift') { a.st += 0; if (a.target.distanceToSquared(a.pos) < 16 || a.st > 30) { a.st = 0; a.target.set(g.pos.x + rnd(-40, 40), 0, g.pos.z + rnd(-40, 40)); } a.faceY = Math.atan2(a.target.x - a.pos.x, a.target.z - a.pos.z); a.want = sp.walk; a.turnRate = 0.5; a.wing = 0; }
      else if (role === 'school') { if (a.target.distanceToSquared(a.pos) < 4 || a.st > 8) { a.st = 0; for (var t = 0; t < 6; t++) { a.target.set(g.pos.x + rnd(-14, 14), 0, g.pos.z + rnd(-14, 14)); if (DW.height(a.target.x, a.target.z) < DW.WATER - 0.8) break; } } if (dp < 5) { a.faceY = Math.atan2(a.pos.x - plr.pos.x, a.pos.z - plr.pos.z); a.want = sp.run; } else { a.faceY = Math.atan2(a.target.x - a.pos.x, a.target.z - a.pos.z); a.want = sp.walk; } a.turnRate = 4; }
      else if (role === 'swarm') { if (a.target.distanceToSquared(a.pos) < 1 || a.st > 3) { a.st = 0; a.target.set(a.home.x + rnd(-6, 6), 0, a.home.z + rnd(-6, 6)); a.altT = rnd(0.4, 2.4); } a.faceY = Math.atan2(a.target.x - a.pos.x, a.target.z - a.pos.z); a.want = sp.walk * 1.5; a.turnRate = 6; a.wing = 1; a.alt = K.damp(a.alt, a.altT || 1, 2, dt); }
      else if (role === 'titan') { var w = a.way[a.wi]; if (Math.hypot(w.x - a.pos.x, w.z - a.pos.z) < 20) a.wi = (a.wi + 1) % a.way.length; a.faceY = Math.atan2(w.x - a.pos.x, w.z - a.pos.z); a.want = sp.walk; a.turnRate = 0.15; a.look = Math.sin(a.st * 0.05) * 0.4 + 0.2; }
    }
    function grazeBrain(a, dt) {
      var g = a.group, sp = a.sp;
      if (a.state === 'flee') { a.state = 'idle'; a.st = 0; }
      if (a.state === 'idle' || a.state === 'graze') {
        a.look = K.damp(a.look, a.state === 'graze' ? 1 : -0.1, 2, dt); a.jaw = a.state === 'graze' ? Math.abs(Math.sin(a.st * 3)) * 0.3 : 0;
        if (a.st > a.dur) { a.st = 0; a.dur = rnd(3, 10); var r = Math.random(); if (r < 0.45) a.state = 'graze'; else if (r < 0.8) { a.state = 'walk'; for (var t = 0; t < 5; t++) { a.target.set(g.pos.x + rnd(-1, 1) * (8 + g.count * 2) * sp.size, 0, g.pos.z + rnd(-1, 1) * (8 + g.count * 2) * sp.size); if (DW.walkable(a.target.x, a.target.z) || sp.water) break; } } else a.state = 'idle'; }
      } else if (a.state === 'walk') {
        a.faceY = Math.atan2(a.target.x - a.pos.x, a.target.z - a.pos.z); a.want = sp.walk; a.turnRate = 2; a.look = K.damp(a.look, 0.2, 2, dt);
        if (a.target.distanceToSquared(a.pos) < 4 || a.st > 20) { a.state = 'graze'; a.st = 0; a.dur = rnd(4, 12); }
      } else { a.state = 'idle'; a.st = 0; a.dur = 2; }
      if (!a.dur) a.dur = rnd(2, 8);
    }
    function packBrain(a, dt, dp) {
      var g = a.group, sp = a.sp, plr = E.player, night = DW.time.night > 0.5;
      if (sp.active === 'night' && !night && a.state !== 'chase') { a.look = 1; a.state = 'idle'; return; }   // dozing by day
      var aggro = (night ? 24 : 16) * (plr.riding ? 0.7 : 1);
      if (a.hp < a.maxHp * 0.3) { a.faceY = Math.atan2(a.pos.x - plr.pos.x, a.pos.z - plr.pos.z); a.want = sp.run; return; }
      if (dp < aggro && plr.state !== 'dead' && a.state !== 'feed') {
        // circle, then lunge
        a.circ = (a.circ || 0) + dt; var toP = Math.atan2(plr.pos.x - a.pos.x, plr.pos.z - a.pos.z);
        if (a.circ < 2.5 + (a.tint * 10 % 1.5)) { a.faceY = toP + (dp > 7 ? 0.9 : 1.6) * (a.id.charCodeAt(1) % 2 ? 1 : -1); a.want = sp.run * 0.55; a.look = -0.2; }
        else { a.faceY = toP; a.want = sp.run; a.jaw = 0.8; if (dp < a.radius + 1.4) { hurtPlayer(a, sp.dmg || 8, 1, a.pos, sp.element); a.circ = 0; } if (a.circ > 5) a.circ = 0; }
        return;
      }
      a.circ = 0;
      if (a.state === 'feed') { a.look = 1; a.jaw = Math.abs(Math.sin(a.st * 5)) * 0.7; if (a.st > 25) { a.state = 'idle'; a.st = 0; g.hunger = 0; } return; }
      if (a.state === 'chase2' && a.prey) {
        var pd = a.pos.distanceTo(a.prey.pos); a.faceY = Math.atan2(a.prey.pos.x - a.pos.x, a.prey.pos.z - a.pos.z); a.want = sp.run; a.turnRate = 5; a.jaw = 0.6;
        if (a.prey.alive && pd < a.radius + a.prey.radius + 0.8) { a.prey.hp -= 25; a.prey.flash = 1; panicGroup(a.prey.group, a.pos); if (a.prey.hp <= 0) { die(a.prey, a); ev('kill', a, a.prey); } }
        if (!a.prey.alive) { a.state = 'feed'; a.st = 0; g.members.forEach(function (o) { if (o !== a && o.alive) { o.state = 'feed'; o.st = 0; } }); }
        if (a.st > 14 || pd > 90) { a.state = 'idle'; a.prey = null; }
        return;
      }
      if (g.hunger > 1 && Math.random() < dt * 0.3) { var prey = null, bd = 80; E.animals.forEach(function (o) { if (o.alive && (o.sp.role === 'herd' || o.tamed) && !o.mon && o.sp.size * 2 < a.scale * 3 + 2) { var d = o.pos.distanceTo(a.pos); if (d < bd) { bd = d; prey = o; } } }); if (prey) { g.members.forEach(function (o) { if (o.alive) { o.state = 'chase2'; o.prey = prey; o.st = 0; } }); return; } }
      grazeBrain(a, dt); a.look = Math.min(a.look, 0.3);
    }
    function flockBrain(a, dt, dp) {
      var g = a.group, sp = a.sp, plr = E.player;
      var c = g.pos, carc = null;
      if (sp.scavenger && E.carcasses.length) { var bd = 400; E.carcasses.forEach(function (k) { var d = Math.hypot(k.pos.x - c.x, k.pos.z - c.z); if (d < bd) { bd = d; carc = k; } }); }
      var center = carc ? carc.pos : c, R = carc ? 14 + a.scale * 4 : 30 + g.count * 3;
      a.orb = (a.orb == null ? Math.random() * 6.28 : a.orb) + dt * sp.walk * 2 / R * (sp.small ? 3 : 1.2);
      var tx = center.x + Math.cos(a.orb) * R, tz = center.z + Math.sin(a.orb) * R;
      if (sp.small && dp < 18) { g.scatter = 4; }
      if (g.scatter > 0) { g.scatter -= dt / g.members.length; tx = a.pos.x + (a.pos.x - plr.pos.x) * 2; tz = a.pos.z + (a.pos.z - plr.pos.z) * 2; }
      a.faceY = Math.atan2(tx - a.pos.x, tz - a.pos.z); a.want = sp.run * (sp.small ? 2.4 : 2.2); a.turnRate = 2.2; a.wing = 1;
      var altW = carc ? 10 + a.scale * 3 : sp.alt ? (sp.alt[0] + sp.alt[1]) / 2 : 20; if (g.scatter > 0) altW += 15;
      a.alt = K.damp(a.alt, altW + Math.sin(a.orb * 2) * 3, 0.6, dt);
      if (DW.weather.tempest) a.alt = K.damp(a.alt, altW * 0.5, 0.5, dt);
    }

    /* ---------------------------------------------------------------- motion + rendering */
    function move(a, dt) {
      var sp = a.sp, role = sp.role;
      if (a.faceY != null) { var d = angDiff(a.yaw, a.faceY); a.turn = K.damp(a.turn, Math.max(-1, Math.min(1, d * 1.5)) * (a.speed > 0.3 ? 1 : 0.3), 4, dt); a.yaw += d * (1 - Math.exp(-a.turnRate * dt)); }
      a.speed = K.damp(a.speed, a.want, a.state === 'attack' ? 12 : 3, dt);
      var nx = a.pos.x + Math.sin(a.yaw) * a.speed * dt, nz = a.pos.z + Math.cos(a.yaw) * a.speed * dt;
      var air = a.air || role === 'drift' || role === 'swarm', water = role === 'school';
      var ok = DW.inBounds(nx, nz);
      if (ok && !air) {
        if (water) ok = DW.height(nx, nz) < DW.WATER - 0.6;
        else if (!a.mon || a.state !== 'attack') { var h = DW.height(nx, nz); ok = DW.slope(nx, nz) < (a.mon || role === 'titan' ? 1.0 : 0.75) && DW.lava(nx, nz) < 0.3 && (h > DW.WATER - 0.4 || sp.water || (a.mon && h > DW.WATER - 2.5)); }
      }
      if (ok) { a.pos.x = nx; a.pos.z = nz; }
      else { a.yaw += PI * 0.5 * (Math.random() < 0.5 ? 1 : -1) * dt * 8; if (a.state === 'walk') a.st = 99; if (a.atk && a.atk.name === 'charge') a.atk.t = Math.max(a.atk.t, a.atk.wind + a.atk.act); }
      if (a.speed > 0.2 && !air && !water && a.scale < 6 && E.player && Math.abs(a.pos.x - E.player.pos.x) + Math.abs(a.pos.z - E.player.pos.z) < 120) DW.collide(a.pos, a.radius * 0.6);
      var gy = DW.height(a.pos.x, a.pos.z);
      if (water) a.pos.y = DW.WATER + a.alt;
      else if (air) a.pos.y = Math.max(gy, DW.WATER) + a.alt;
      else a.pos.y = K.damp(a.pos.y, Math.max(gy, sp.water ? DW.WATER - 0.6 * a.scale : DW.WATER - 2.2), 10, dt);
      // gait: stride scales with leg length and size, so giants step slowly
      var stride = Math.max(0.25, (sp.leg || 0.6) * a.scale * (sp.plan === 'biped' ? 1.4 : 1.1));
      if (sp.plan === 'serpent') stride = (sp.girth || 0.4) * a.scale * 4;
      if (sp.plan === 'fish') stride = 0.25 * a.scale;
      a.gait = K.damp(a.gait, Math.min(1.15, a.speed / (stride * 1.5)), 4, dt);
      if ((air && a.wing > 0.5) || sp.plan === 'insect') a.phase += dt * (sp.plan === 'insect' ? 28 : sp.small ? 16 : 7 / Math.sqrt(a.scale)) * (sp.flap ? 1 : 1);
      else if (sp.plan === 'floater') a.phase += dt * 1.6;
      else a.phase += dt * (a.speed / stride) * 1.6 + dt * (sp.plan === 'serpent' || sp.plan === 'fish' ? 2 : 0);
      // body pitch follows the ground
      if (!air && !water && sp.plan !== 'serpent' && (a.mon || a.scale > 1.5)) { var L = 1.2 * a.scale, hf = DW.height(a.pos.x + Math.sin(a.yaw) * L, a.pos.z + Math.cos(a.yaw) * L), hb = DW.height(a.pos.x - Math.sin(a.yaw) * L, a.pos.z - Math.cos(a.yaw) * L); a.gpitch = K.damp(a.gpitch || 0, -Math.atan2(hf - hb, 2 * L) * 0.8, 6, dt); }
      a.vel.set(Math.sin(a.yaw) * a.speed, 0, Math.cos(a.yaw) * a.speed);
    }
    function render(t) {
      Object.keys(E.pools).forEach(function (k) { E.pools[k].begin(); });
      var cam = E.camera;
      for (var i = 0; i < E.animals.length; i++) {
        var a = E.animals[i], sp = a.sp;
        if (a.mon && a.dormant) continue;
        var d = cam ? Math.abs(a.pos.x - cam.position.x) + Math.abs(a.pos.z - cam.position.z) : 0;
        var view = sp.role === 'titan' ? 4000 : a.mon ? Q.mview * 1.3 : sp.small ? 220 : 700;
        if (d > view && !a.keep) continue;
        var flying = (a.air && a.wing > 0.5) || sp.role === 'drift';
        pool(sp).put({ pos: a.pos, yaw: a.yaw, pitch: (a.pitch || 0) + (a.gpitch || 0), roll: a.roll || 0, scale: a.scale, phase: a.phase, gait: sp.role === 'drift' ? 0 : a.gait, look: a.look, jaw: a.jaw, flash: a.flash, brk: a.brk, turn: a.turn, wing: flying ? 1 : a.wing, tint: a.tint, lift: (a.lift || 0) + (sp.role === 'drift' ? Math.sin(t * 0.8 + a.tint * 30) * 0.6 : 0) });
      }
      Object.keys(E.pools).forEach(function (k) { E.pools[k].end(t); });
    }

    /* ---------------------------------------------------------------- swarms of small life near the hunter */
    var swarmT = 0;
    function updateSwarms(dt, p) {
      swarmT -= dt; if (swarmT > 0) return; swarmT = 1.5;
      var have = 0; E.animals.forEach(function (a) { if (a.sp.role === 'swarm') { if (!a.keep && (a.pos.distanceTo(p) > 90 || (!a.alive && a.deadT > 3))) { a.gone = true; } else have++; } });
      for (var i = E.animals.length - 1; i >= 0; i--) if (E.animals[i].gone) E.animals.splice(i, 1);
      if (have >= Q.swarm || DW.weather.tempest) return;
      var bi = DW.biomeAt(p.x, p.z), night = DW.time.night > 0.5;
      var opts = DW.SPECIES.filter(function (s) { return s.role === 'swarm' && s.biomes.indexOf(bi) >= 0 && (s.active === 'any' || (s.active === 'night') === night); });
      if (!opts.length) return;
      var sp = opts[(Math.random() * opts.length) | 0], ang = Math.random() * 6.28, r = rnd(15, 55), home = new V3(p.x + Math.cos(ang) * r, 0, p.z + Math.sin(ang) * r);
      if (DW.height(home.x, home.z) < DW.WATER - 0.5 && sp.name !== 'Gleamfly') return;
      var n = Math.round(rnd(sp.herd[0], sp.herd[1]));
      for (var k = 0; k < n; k++) { var a = newAnimal(sp, home.clone().add(tmp.set(rnd(-3, 3), 0, rnd(-3, 3))), null); a.home = home; a.air = true; a.alt = rnd(0.5, 2.5); a.wing = 1; a.state = 'fly'; a.hp = 1; E.animals.push(a); }
    }

    /* ---------------------------------------------------------------- frame */
    var groupT = 0, coarseT = 0;
    E.update = function (dt, io) {
      E.frame++; E.player = io.hunter; E.camera = io.camera;
      var p = io.hunter.pos, t = io.t;
      // wake / sleep groups
      groupT -= dt;
      if (groupT <= 0) {
        groupT = 0.5;
        E.groups.forEach(function (g) {
          if (g.regrow > 0) { g.regrow -= 0.5; if (g.regrow <= 0 && g.dead > 0) g.dead--; }
          var d = Math.hypot(g.pos.x - p.x, g.pos.z - p.z);
          if (!g.active && d < Q.act && g.count - g.dead > 0) activate(g);
          else if (g.active && d > Q.deact) deactivate(g);
          if (g.active) { var c = tmp.set(0, 0, 0), n = 0; g.members.forEach(function (a) { if (a.alive) { c.add(a.pos); n++; } }); if (n) g.pos.lerp(c.multiplyScalar(1 / n), 0.3); g.hunger += 0.5 / 300; g.panic = Math.max(0, g.panic - 0.5); }
          else if (Math.random() < 0.02) { g.pos.x += rnd(-10, 10); g.pos.z += rnd(-10, 10); if (Math.hypot(g.pos.x - g.home.x, g.pos.z - g.home.z) > 160) g.pos.lerp(g.home, 0.2); }
        });
        for (var ri = E.animals.length - 1; ri >= 0; ri--) { var ra = E.animals[ri]; if (ra.recycleT != null && !ra.keep) { ra.recycleT -= 0.5; if (ra.recycleT <= 0 && Math.hypot(ra.pos.x - p.x, ra.pos.z - p.z) > 120) E.animals.splice(ri, 1); } }   // released companions wander off
        // monsters: wake dormant apex variants once the hunter has proven themselves
        E.monsters.forEach(function (m) {
          if (m.dormant && (E.save.hunts || 0) >= 3) { m.dormant = false; ev('apex', m); }
          if (!m.alive && !m.dormant && !m.keep) { m.respawn -= 0.5; if (m.respawn <= 0) { var i2 = E.monsters.indexOf(m), sp = m.sp; E.monsters.splice(i2, 1); removeAnimal(m); var n2 = E.spawnMonster(sp); E.animals.push(n2); n2.inList = true; } }
        });
      }
      E.monsters.forEach(function (m) { if (!m.inList) { m.inList = true; E.animals.push(m); } });
      // think + move
      for (var i = 0; i < E.animals.length; i++) {
        var a = E.animals[i];
        if (a.mon) {
          if (a.dormant) continue;
          var near = Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < Q.mview;
          if (near || a.state === 'clash') { updateMonster(a, dt, io, true); if (a.alive || a.state === 'dead') move(a, dt); }
          else { coarseT += 0; if (a.alive) { if (a.state !== 'roam' && a.state !== 'sleep' && a.state !== 'flee') setState(a, 'roam'); updateMonster(a, dt, io, false); move(a, dt); } }
        } else { updateAnimal(a, dt, io); move(a, dt); }
      }
      // carcasses fade
      for (i = E.carcasses.length - 1; i >= 0; i--) { var k = E.carcasses[i]; k.t -= dt; if (k.t <= 0 || k.carves <= 0 && !k.mon) { if (k.a && !k.a.mon && !k.a.keep) removeAnimal(k.a); if (k.a && k.a.group && !k.a.keep) { var gi = k.a.group.members.indexOf(k.a); if (gi >= 0) k.a.group.members.splice(gi, 1); } E.carcasses.splice(i, 1); } }
      // tracks fade
      var tc = false; for (i = E.tracks.length - 1; i >= 0; i--) { E.tracks[i].t -= dt; if (E.tracks[i].t <= 0) { E.tracks.splice(i, 1); tc = true; } } if (tc) redrawTracks();
      updateSwarms(dt, p);
      updateShots(dt, io.hunter);
      // wounds pulse; seen through the body in Keen Sight
      E.monsters.forEach(function (m) { if (!m.wounds.length) return; cols(m); m.wounds.forEach(function (w) { w.t += dt; var f = io.focus ? 1 : 0.35, pp = 0.75 + 0.25 * Math.sin(t * 6 + w.t); var M = w.wm.mesh; M.position.copy(w.pos); M.material.opacity = f * pp; M.material.depthTest = !io.focus; w.wm.ring.material.opacity = io.focus ? 0.9 * pp : 0; w.wm.ring.material.depthTest = !io.focus; w.wm.ring.lookAt(io.camera.position); M.renderOrder = io.focus ? 20 : 0; }); });
      // engaged target for the HUD: the monster fighting you, else the nearest spotted one
      if (E.target && (!E.target.alive && E.target.carves >= 3 || E.target.pos.distanceTo(p) > 260)) E.target = null;
      if (!E.target || E.target.state === 'roam') { var best = null, bd = 120; E.monsters.forEach(function (m) { if (!m.alive || m.dormant || !m.spotted) return; var d = m.pos.distanceTo(p); if ((m.state === 'hunt' || m.state === 'attack' || m.state === 'roar' || m.state === 'clash') && d < bd) { bd = d; best = m; } }); if (best) E.target = best; }
      render(t);
    };
    E.carvableNear = function (p) { var best = null, bd = 99; E.carcasses.forEach(function (k) { if (k.carves <= 0) return; var R = (k.mon && !k.tail ? k.mon.radius + 3 : 2.5 + (k.sp.size || 1)); var d = Math.hypot(k.pos.x - p.x, k.pos.z - p.z); if (d < R && d < bd) { bd = d; best = k; } }); return best; };
    E.monsterBySp = function (id) { for (var i = 0; i < E.monsters.length; i++) if (E.monsters[i].sp.id === id) return E.monsters[i]; return null; };
    E.speciesNear = function (p, R) { var out = []; E.animals.forEach(function (a) { if (a.mon && a.dormant) return; var d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z); if (d < (a.sp.role === 'titan' || a.mon ? R * 2.5 : R)) out.push({ a: a, d: d }); }); return out; };
    E.stats = function () { var n = {}; Object.keys(E.pools).forEach(function (k) { if (E.pools[k].mesh.count) n[k] = E.pools[k].mesh.count; }); return { animals: E.animals.length, groupsActive: E.groups.filter(function (g) { return g.active; }).length, groups: E.groups.length, pools: Object.keys(E.pools).length, drawn: n }; };
    return E;
  };
})();
