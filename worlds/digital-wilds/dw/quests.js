/* =====================================================================================
   DIGITAL WILDS · quests.js — FIELD EVENTS + EXPEDITIONS.

   Field Events grow out of what the ecosystem is already doing near you (checked at 4 Hz, one every
   few minutes): a pack stalking a herd, a TEMPEST on its way (glimmer-midges swarm low), a carcass
   drawing scavengers, a stampede, a rare species out at dusk, an injured animal you can calm or bond
   with (Hearthbond), a frenzied monster. Each has a short objective, a world marker, a timer, and
   succeeds or fails from the live ecosystem state. Rewards: OC (once-only key per event, so never
   paid twice), Hunter Rank XP and research (DW.progress, if present).
   Expedition board: L at any camp. 3 multi-step expeditions per land (track, find, hunt/observe,
   return), rotating every 4 hours; one at a time.
   Tracker: compact list under the weather/clock panel (right side). Saved in 'oasis.dw.quests.v1'.

   API  DW.quests = { events, force(type), board(), accept(i), abandon(), expedition(), on(fn) }
   Test DWDBG.quests = { api, state, events, force(type), succeed(i), fail(i), tick(dt), board(), accept(i) }
   ===================================================================================== */
(function () {
  'use strict';
  var DW = window.DW = window.DW || {}, KEY = 'oasis.dw.quests.v1';
  var TYPES = ['stalk', 'tempest', 'carcass', 'stampede', 'rare', 'injured', 'frenzy'];
  var S = { v: 1, done: 0, failed: 0, paid: {}, exp: null, expDone: {}, byType: {} };
  try { var raw = localStorage.getItem(KEY); if (raw) { var o = JSON.parse(raw); if (o && o.v === 1) { for (var k in S) if (o[k] == null) o[k] = S[k]; S = o; } } } catch (e) { }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }

  var D = null, H = null, E = null, HUD = null, K = null, listeners = [];
  var EV = [], uidN = 0, nextAt = 45, clock = 0, tracks = 0, kills = [], forageSum = -1, gathered = 0;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(h, c) { try { if (DW.toast) return DW.toast(h, c); if (HUD) HUD.toast(h, c); } catch (e) { } }
  function hd(p, q) { return Math.hypot(p.x - q.x, p.z - q.z); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function alive(g) { return g.members.filter(function (a) { return a.alive && !a.tamed; }); }
  function emit(n, a) { listeners.forEach(function (f) { try { f(n, a); } catch (e) { } }); }
  function prog() { return DW.progress || null; }
  function fx(kind, p, s) { try { if (DW.fx && DW.fx.burst) DW.fx.burst(kind, p, s); } catch (e) { } }
  function nearCamp(p, r) { var best = null, bd = r || 35; (DW.camps || []).forEach(function (c) { var d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; best = c; } }); return best; }
  function nearestGroup(test, from, R) { var best = null, bd = R; E.groups.forEach(function (g) { if (!g.active || !g.sp || !test(g)) return; var al = alive(g); if (!al.length) return; var d = hd(al[0].pos, from); if (d < bd) { bd = d; best = g; } }); return best; }
  function gpos(g) { var al = alive(g); return al.length ? al[0].pos : g.pos; }

  /* ---------------------------------------------------------------- field event types */
  var DEF = {
    stalk: {
      title: 'PACK ON THE HUNT', oc: 30, xp: 80,
      find: function () {
        var pk = nearestGroup(function (g) { return g.sp.role === 'pack'; }, H.pos, 240); if (!pk) return null;
        var hd0 = nearestGroup(function (g) { return g.sp.role === 'herd' && !g.sp.small; }, gpos(pk), 150); if (!hd0) return null;
        var young = alive(hd0).some(function (a) { return a.scale < (a.sp.size || 1) * 0.94; });
        pk.hunger = Math.max(pk.hunger || 0, 1.05);   // they really are hungry
        return { pk: pk, hd: hd0, dead0: hd0.dead, near: false, young: young };
      },
      text: function (d) { return 'A ' + d.pk.sp.name + ' pack is stalking ' + d.hd.sp.name + (d.young ? ' with young' : '') + '. Reach the herd and drive the pack off.'; },
      pos: function (d) { return gpos(d.hd); }, dur: 120,
      tick: function (d, ev) {
        var hp = gpos(d.hd); if (hd(H.pos, hp) < 45) d.near = true;
        if (d.hd.dead > d.dead0) return 'fail:The pack took one of the herd.';
        var pk = alive(d.pk); if (d.near && (!pk.length || pk.every(function (a) { return hd(a.pos, hp) > 150; }))) return 'ok:The pack has been driven off.';
        if (ev.left <= 0) return d.near ? 'ok:The herd made it through.' : 'fail:You never reached the herd.';
      }
    },
    tempest: {
      title: 'TEMPEST COMING', oc: 20, xp: 50,
      find: function (force) {
        var W = DW.weather; if (!W || W.tempest) return null;
        if (W.nextName === 'TEMPEST' && W.left < 110) return { forced: false, dur: Math.max(25, W.left) };
        return force ? { forced: true, dur: 60 } : null;
      },
      text: function () { return 'Glimmer-midges are swarming low: a TEMPEST is close. Reach the shelter of a camp before it breaks.'; },
      pos: function () { var c = nearCamp(H.pos, 1e9); return c ? { x: c.x, y: c.y || DW.ground(c.x, c.z), z: c.z } : null; },
      tick: function (d, ev) {
        if (Math.random() < 0.35) fx('embers', { x: H.pos.x + rnd(-6, 6), y: H.pos.y + rnd(0.5, 2), z: H.pos.z + rnd(-6, 6) }, 0.5);   // the midges
        if (nearCamp(H.pos, 35)) return 'ok:You are sheltered at camp.';
        var W = DW.weather;
        if ((W && W.tempest) || ev.left <= 0) { if (d.forced && W && !W.tempest) try { W.set('TEMPEST'); } catch (e) { } return 'fail:The TEMPEST caught you in the open.'; }
      }
    },
    carcass: {
      title: 'CARRION CALL', oc: 20, xp: 50,
      find: function (force) {
        var best = null, bd = force ? 400 : 220;
        E.carcasses.forEach(function (k) { if (k.carves <= 0 || k.tail || k.t < 30) return; var d = hd(k.pos, H.pos); if (d < bd && (force || d > 20)) { bd = d; best = k; } });
        if (!best) return null;
        var fl = (DW.SPECIES || []).filter(function (s) { return s.role === 'flock' && s.biomes && s.biomes.indexOf(DW.biomeAt ? DW.biomeAt(best.pos.x, best.pos.z) : -1) >= 0; })[0];
        if (fl && E.spawnAnimal) for (var i = 0; i < 2; i++) try { E.spawnAnimal(fl.id, best.pos.clone().add({ x: rnd(-4, 4), y: 0, z: rnd(-4, 4) })); } catch (e) { }
        return { k: best, c0: best.carves };
      },
      text: function (d) { return 'Scavengers are circling a ' + d.k.sp.name + ' carcass. Claim it (E) before they strip it.'; },
      pos: function (d) { return d.k.pos; }, dur: 90,
      tick: function (d, ev) {
        var k = d.k; if (k.carves < d.c0 && hd(k.pos, H.pos) < 14) return 'ok:You claimed the carcass.';
        if (E.carcasses.indexOf(k) < 0 || k.carves <= 0 || ev.left <= 0) return 'fail:The scavengers got there first.';
      }
    },
    stampede: {
      title: 'STAMPEDE', oc: 15, xp: 40,
      find: function (force) {
        var g = nearestGroup(function (g) { return g.sp.role === 'herd' && !g.sp.small && (force || g.panic > 3) && alive(g).length >= 3; }, H.pos, force ? 260 : 170); if (!g) return null;
        if (force) { g.panic = 8; var a = gpos(g); g.threat.set(a.x + rnd(-20, 20), 0, a.z + rnd(-20, 20)); }
        return { g: g, t: 0 };
      },
      text: function (d) { return 'A ' + d.g.sp.name + ' herd is stampeding. Watch it from within 60 m for 10 s, clear of the hooves.'; },
      pos: function (d) { return gpos(d.g); }, dur: 45,
      tick: function (d, ev, dt) {
        var dd = hd(H.pos, gpos(d.g)); if (dd < 60 && dd > 5) d.t += dt; ev.prog = Math.min(1, d.t / 10);
        if (d.t >= 10) return 'ok:You saw the whole stampede.';
        if (ev.left <= 0) return 'fail:The herd ran past.';
      }
    },
    rare: {
      title: 'RARE AT DUSK', oc: 35, xp: 90,
      find: function (force) {
        var h = DW.time ? DW.time.h : 12; if (!force && !(h > 16.8 && h < 20.5)) return null;
        var counts = {}; E.groups.forEach(function (g) { counts[g.sp.id] = (counts[g.sp.id] || 0) + 1; });
        var g = nearestGroup(function (g) { var r = prog() ? prog().research(g.sp.id).level : 0; return (g.sp.role === 'herd' || g.sp.role === 'solo' || g.sp.role === 'pack') && counts[g.sp.id] <= 2 && r < 3; }, H.pos, force ? 600 : 320);
        return g ? { g: g, t: 0 } : null;
      },
      text: function (d) { return 'A rarely seen ' + d.g.sp.name + ' is out in the dusk light. Observe it from within 40 m for 12 s.'; },
      pos: function (d) { return gpos(d.g); }, dur: 180,
      tick: function (d, ev, dt) {
        if (!alive(d.g).length) return 'fail:It is gone.';
        if (hd(H.pos, gpos(d.g)) < 40) d.t += dt; ev.prog = Math.min(1, d.t / 12);
        if (d.t >= 12) { if (prog()) prog().gain(d.g.sp, 15, 'rare sighting'); return 'ok:Your notes on the ' + d.g.sp.name + ' are priceless.'; }
        if (ev.left <= 0) return 'fail:It slipped away into the night.';
      }
    },
    injured: {
      title: 'WOUNDED IN THE GRASS', oc: 25, xp: 70,
      find: function (force) {
        var best = null, bd = force ? 160 : 120;
        E.animals.forEach(function (a) { if (!a.alive || a.tamed || a.mon || !a.sp || !(a.sp.role === 'herd' || a.sp.role === 'solo') || a.sp.small) return; var d = hd(a.pos, H.pos); if (d < bd && d > (force ? 0 : 25) && (force || a.hp < a.maxHp * 0.7)) { bd = d; best = a; } });
        if (!best) return null;
        if (best.hp > best.maxHp * 0.5) best.hp = best.maxHp * 0.45;
        best.speed = 0; best.state = 'idle';
        return { a: best, t: 0 };
      },
      text: function (d) { return 'An injured ' + d.a.sp.name + ' is limping. Stay close and calm with your weapon away, or bond with it (G).'; },
      pos: function (d) { return d.a.pos; }, dur: 120,
      tick: function (d, ev, dt) {
        var a = d.a; if (!a.alive) return 'fail:It did not make it.';
        if (a.tamed) { d.bond = true; return 'ok:It trusts you now. A new Hearthkin.'; }
        var dd = hd(H.pos, a.pos); if (dd < 12 && !H.sprinting && H.state !== 'attack') d.t += dt; ev.prog = Math.min(1, d.t / 8);
        if (dd < 12 && a.state === 'flee') a.state = 'idle';
        if (d.t >= 8) { a.hp = a.maxHp; if (prog()) prog().gain(a.sp, 8, 'calm'); return 'ok:It calms and limps back to its herd.'; }
        if (ev.left <= 0) return 'fail:It wandered off alone.';
      }
    },
    frenzy: {
      title: 'FRENZY', oc: 45, xp: 140,
      find: function (force) {
        var best = null, bd = force ? 700 : 320;
        (E.monsters || []).forEach(function (m) { if (!m.alive || m.dormant || m.tamed) return; if (!force && !(m.frenzy || m.frenzied || m.enraged)) return; var d = hd(m.pos, H.pos); if (d < bd) { bd = d; best = m; } });
        return best ? { m: best } : null;
      },
      text: function (d) { return 'A frenzied ' + d.m.sp.name + ' is tearing through the land. Slay it or wear it down until it calms.'; },
      pos: function (d) { return d.m.pos; }, dur: 240,
      tick: function (d, ev) {
        var m = d.m; if (!m.alive) return 'ok:The frenzy is over.';
        if (d.calm) return 'ok:It has calmed down.';
        if (ev.left <= 0) return 'fail:It rampaged off.';
      }
    }
  };

  function spawn(type, force) {
    var T = DEF[type]; if (!T || !D) return null;
    if (EV.some(function (e) { return e.type === type; })) return null;
    var d = null; try { d = T.find(force); } catch (e) { d = null; }
    if (!d) return null;
    var ev = { uid: Date.now().toString(36) + '-' + (uidN++), type: type, title: T.title, text: T.text(d), d: d, dur: d.dur || T.dur, left: d.dur || T.dur, prog: -1, el: null };
    EV.push(ev); try { ev.p = T.pos(d); } catch (e) { ev.p = null; }
    try { if (HUD) HUD.center('field event', T.title, 2800); } catch (e) { }
    toast('<b>' + esc(T.title) + '</b> · ' + esc(ev.text), 'warn');
    try { OASIS.Kit.audio.tone(523, 0.3, { type: 'triangle', vol: 0.06 }); OASIS.Kit.audio.tone(392, 0.5, { type: 'triangle', vol: 0.05, delay: 0.16 }); } catch (e) { }
    emit('event', ev); return ev;
  }
  function finish(ev, ok, msg) {
    var i = EV.indexOf(ev); if (i < 0 || ev.over) return; ev.over = true; EV.splice(i, 1);
    if (ev.el) { ev.el.remove(); ev.el = null; }
    var T = DEF[ev.type];
    S.byType[ev.type] = S.byType[ev.type] || { ok: 0, fail: 0 };
    if (ok) {
      S.done++; S.byType[ev.type].ok++;
      if (!S.paid[ev.uid]) {   // pay once: local guard + OC once-only key
        S.paid[ev.uid] = 1; var keys = Object.keys(S.paid); if (keys.length > 200) delete S.paid[keys[0]];
        var oc = T.oc + (ev.d && ev.d.bond ? 20 : 0), xp = T.xp, extra = '';
        try { if (K && K.oc) K.oc.earn(oc, 'Field event: ' + T.title, 'fe-' + ev.uid); } catch (e) { }
        if (prog()) { prog().note('event', { xp: xp }); if (prog().perk('field-ration') && H) { H.potions = (H.potions || 0) + 1; extra = ' · +1 potion'; } }
        if ((ev.type === 'stalk' || ev.type === 'frenzy') && D.save && D.save.mats && D.save.mats.mhide != null) { D.save.mats.mhide++; extra += ' · +1 Monster Hide'; }
        toast('<b>' + esc(T.title) + ' complete</b> · ' + esc(msg) + ' · <b>+' + oc + ' OC</b> · +' + xp + ' XP' + extra, 'good');
        try { OASIS.Kit.audio.success(); } catch (e) { }
        fx('bond', H.pos, 1);
      }
    } else { S.failed++; S.byType[ev.type].fail++; if (prog()) prog().note('eventFail'); toast('<b>' + esc(T.title) + '</b> · ' + esc(msg)); }
    nextAt = clock + rnd(150, 260); save(); emit(ok ? 'done' : 'failed', ev);
  }

  /* ---------------------------------------------------------------- expeditions */
  var STEPN = { track: 'Read tracks', find: 'Find', observe: 'Observe', hunt: 'Defeat', gather: 'Gather', ret: 'Return to' };
  function seeded(n) { var x = Math.sin(n * 9301 + 49297) * 233280; return x - Math.floor(x); }
  function period() { return Math.floor(Date.now() / (4 * 3600 * 1000)); }
  function board(bi) {
    var per = period(), B = DW.BIOMES && DW.BIOMES[bi]; if (!B) return [];
    var pool = (DW.SPECIES || []).filter(function (s) { return s.biomes && s.biomes.indexOf(bi) >= 0 && (s.role === 'herd' || s.role === 'pack' || s.role === 'solo') && E.groups.some(function (g) { return g.sp === s; }); });
    var prey = pool.filter(function (s) { return s.role === 'herd'; }), hunt = pool.filter(function (s) { return s.role !== 'herd'; });
    function pick(arr, n) { return arr.length ? arr[Math.floor(seeded(per * 31 + bi * 7 + n) * arr.length)] : null; }
    var a = pick(prey, 1) || pick(pool, 1), b = pick(hunt, 2) || pick(pool, 2), c = pick(pool, 3) || a, out = [];
    if (a) out.push({ name: 'Survey of the ' + a.name, steps: [{ k: 'find', sp: a.id, n: 1 }, { k: 'observe', sp: a.id, n: 15 }, { k: 'track', n: 1 }, { k: 'ret', n: 1 }], oc: 40, xp: 160 });
    if (b) out.push({ name: 'Hunt: ' + b.name, steps: [{ k: 'track', n: 2 }, { k: 'find', sp: b.id, n: 1 }, { k: 'hunt', sp: b.id, n: 1 }, { k: 'ret', n: 1 }], oc: 70, xp: 240 });
    if (c) out.push({ name: 'Forager\'s round', steps: [{ k: 'gather', n: 4 }, { k: 'find', sp: c.id, n: 1 }, { k: 'observe', sp: c.id, n: 10 }, { k: 'ret', n: 1 }], oc: 45, xp: 180 });
    out.forEach(function (x, i) { x.key = 'exp-' + B.id + '-' + per + '-' + i; x.bi = bi; });
    return out;
  }
  function stepLabel(x) {
    var st = x.steps[x.si]; if (!st) return ''; var sp = st.sp && DW.SP ? DW.SP[st.sp] : null, nm = sp ? sp.name : '';
    if (st.k === 'ret') { var c = (DW.camps || []).filter(function (q) { return q.id === x.camp; })[0]; return 'Return to ' + (c ? c.name : 'camp'); }
    if (st.k === 'track') return 'Read tracks (E) ' + Math.min(x.c, st.n) + '/' + st.n;
    if (st.k === 'gather') return 'Gather from the land ' + Math.min(x.c, st.n) + '/' + st.n;
    if (st.k === 'observe') return 'Observe the ' + nm + ' within 40 m · ' + Math.floor(x.c) + '/' + st.n + ' s';
    return STEPN[st.k] + ' the ' + nm;
  }
  function expPos(x) {
    var st = x && x.steps[x.si]; if (!st) return null;
    if (st.k === 'ret') { var c = (DW.camps || []).filter(function (q) { return q.id === x.camp; })[0]; return c ? { x: c.x, y: c.y || DW.ground(c.x, c.z), z: c.z } : null; }
    if (st.sp) { var g = nearestGroup(function (g) { return g.sp.id === st.sp; }, H.pos, 1e9); return g ? gpos(g) : null; }
    return null;
  }
  function expTick(dt) {
    var x = S.exp; if (!x) return; var st = x.steps[x.si]; if (!st) return;
    var adv = false;
    if (st.k === 'track') { x.c += tracks; adv = x.c >= st.n; }
    else if (st.k === 'gather') { x.c += gathered; adv = x.c >= st.n; }
    else if (st.k === 'find') { var p = expPos(x); adv = p && hd(p, H.pos) < 40; }
    else if (st.k === 'observe') { var q = expPos(x); if (q && hd(q, H.pos) < 40) x.c += dt; adv = x.c >= st.n; }
    else if (st.k === 'hunt') { adv = kills.indexOf(st.sp) >= 0; }
    else if (st.k === 'ret') { var c = nearCamp(H.pos, 30); adv = !!(c && c.id === x.camp); }
    if (!adv) return;
    x.si++; x.c = 0; save();
    if (x.si >= x.steps.length) {
      S.exp = null; if (!S.expDone[x.key]) {
        S.expDone[x.key] = 1;
        try { if (K && K.oc) K.oc.earn(x.oc, 'Expedition: ' + x.name, x.key); } catch (e) { }
        if (prog()) prog().note('expedition', { xp: x.xp });
        try { if (HUD) HUD.center('expedition complete', x.name.toUpperCase(), 3200); OASIS.Kit.audio.success(); } catch (e) { }
        toast('<b>Expedition complete</b> · ' + esc(x.name) + ' · <b>+' + x.oc + ' OC</b> · +' + x.xp + ' XP', 'good');
      }
      save(); emit('expedition', x); return;
    }
    toast('Expedition · <b>' + esc(stepLabel(x)) + '</b>');
  }
  function openBoard() {
    var c = nearCamp(H.pos, 35); if (!c) { toast('Expedition boards stand at every camp. Come within 35 m of one and press <kbd>L</kbd>.'); return false; }
    var list = board(c.biome), opts = [], acts = [];
    if (S.exp) { opts.push({ label: 'Abandon: ' + S.exp.name }); acts.push(function () { S.exp = null; save(); toast('Expedition abandoned'); }); }
    list.forEach(function (x) {
      var done = !!S.expDone[x.key];
      opts.push({ label: (done ? '[done] ' : '') + x.name + ' · ' + x.steps.length + ' steps · ' + x.oc + ' OC, ' + x.xp + ' XP' });
      acts.push(done ? function () { toast('Already finished. New expeditions are posted every few hours.'); } : function () { accept(x, c); });
    });
    if (!list.length) { opts.push({ label: 'Nothing posted here right now.' }); acts.push(null); }
    var ctx = D.ctx; try { ctx.setUI(true); } catch (e) { }
    HUD.choices(c.name.toUpperCase() + ' · EXPEDITION BOARD', 'One expedition at a time. Each ends back at this camp. Expeditions done: ' + Object.keys(S.expDone).length, opts, function (i) { try { ctx.setUI(false); } catch (e) { } if (i >= 0 && acts[i]) acts[i](); });
    return true;
  }
  function accept(x, c) {
    if (S.exp) { toast('Finish or abandon your current expedition first.'); return false; }
    S.exp = { key: x.key, name: x.name, steps: x.steps, si: 0, c: 0, oc: x.oc, xp: x.xp, camp: c ? c.id : null, bi: x.bi }; save();
    toast('Expedition taken: <b>' + esc(x.name) + '</b> · ' + esc(stepLabel(S.exp)), 'good'); return true;
  }

  /* ---------------------------------------------------------------- tracker + markers (DOM) */
  var CSS = '#dwq-track .q.c span{display:none!important}#dwq-track .q.c{margin-bottom:5px;padding-bottom:3px}#dwq-track .q.s{border-right-color:rgba(170,225,150,.75)}#dwq-track .q.s b{color:#c4e8b0;letter-spacing:.2em}#dwq-track .q.s em{font-style:normal;letter-spacing:.05em;color:#f0c27c;margin-left:4px}#dwq-track .q.s u{background:#a8d890}#dwq-track span{display:-webkit-box!important;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}' +
    '#dwq-track{position:fixed;right:22px;top:290px;width:250px;overflow:hidden;z-index:19;pointer-events:none;font-family:"Space Grotesk",system-ui,sans-serif;text-align:right;color:#f3ebe0}' +
    '#dwq-track .q{margin-bottom:8px;padding:5px 10px 6px 0;border-right:2px solid rgba(240,190,120,.75);background:linear-gradient(270deg,rgba(18,13,10,.5),rgba(18,13,10,0))}#dwq-track .q.x{border-right-color:rgba(150,210,255,.7)}' +
    '#dwq-track b{display:block;font-size:10px;letter-spacing:.28em;color:#f0c27c}#dwq-track .q.x b{color:#a9d4ff}#dwq-track span{display:block;font-size:11.5px;line-height:1.35;color:rgba(243,235,224,.86);text-shadow:0 1px 3px #000}' +
    '#dwq-track i{display:block;height:2px;margin-top:4px;background:rgba(255,255,255,.12)}#dwq-track i u{display:block;height:100%;margin-left:auto;background:#f0c27c}' +
    '.dwq-mk{position:fixed;left:0;top:0;z-index:18;pointer-events:none;transform:translate(-50%,-100%);text-align:center;font:600 10px "Space Grotesk",system-ui,sans-serif;letter-spacing:.12em;color:#ffe2b4;text-shadow:0 1px 4px #000;white-space:nowrap;display:none}' +
    '.dwq-mk:before{content:"";display:block;width:12px;height:12px;margin:0 auto 3px;transform:rotate(45deg);border:2px solid #f0c27c;background:rgba(240,160,80,.25);box-shadow:0 0 10px rgba(255,170,90,.6)}.dwq-mk.x:before{border-color:#a9d4ff;background:rgba(120,190,255,.2)}' +
    '#kit-hud.ui ~ .dwq-mk,body.dwq-hide .dwq-mk,body.dwq-hide #dwq-track{display:none!important}';
  var track = null, expMk = null, v3 = null;
  function ensureDom() {
    if (track) return;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    track = document.createElement('div'); track.id = 'dwq-track'; document.body.appendChild(track);
  }
  function mk(cls) { var m = document.createElement('div'); m.className = 'dwq-mk ' + (cls || ''); document.body.appendChild(m); return m; }
  function fmt(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  var trackKey = '';
  function hudBottom() {   // sit just under whatever the right-hand HUD column currently ends with (chart, weather, clock)
    var b = 0, W = innerWidth;
    ['dw-wx', 'dw-chart'].forEach(function (id) {
      var el = document.getElementById(id); if (!el || !el.offsetParent) return;
      var r = el.getBoundingClientRect(); if (r.right > W - 340 && r.bottom < innerHeight * 0.6) b = Math.max(b, r.bottom);
    });
    return b ? Math.round(b + 14) : 290;
  }
  function drawTracker() {
    ensureDom(); var h = '';
    if ((drawTracker.n = (drawTracker.n || 0) + 1) % 4 === 1 || !drawTracker.top) {   // re-measure once a second
      var top = hudBottom(); if (top !== drawTracker.top) { drawTracker.top = top; track.style.top = top + 'px'; track.style.maxHeight = Math.max(120, innerHeight - top - 120) + 'px'; }
    }
    // the event closest to running out is shown in full; the rest stay one line so the tracker stays compact
    var list = EV.slice().sort(function (a, b) { return a.left - b.left; });
    list.forEach(function (ev, i) { h += '<div class="q' + (i ? ' c' : '') + '"><b>' + esc(ev.title) + ' · ' + fmt(ev.left) + (ev.p ? ' · ' + Math.round(hd(ev.p, H.pos)) + ' m' : '') + '</b><span>' + esc(ev.text) + '</span><i><u style="width:' + Math.round(100 * (ev.prog >= 0 ? ev.prog : ev.left / ev.dur)) + '%"></u></i></div>'; });
    if (S.exp) h += '<div class="q x"><b>EXPEDITION ' + (S.exp.si + 1) + '/' + S.exp.steps.length + '</b><span>' + esc(S.exp.name) + ': ' + esc(stepLabel(S.exp)) + '</span></div>';
    var st = null; try { st = prog() && prog().studying ? prog().studying() : null; } catch (e) { }
    if (st) {
      var pips = ''; for (var k = 1; k <= 5; k++) pips += k <= st.level ? '◆' : '◇';
      h += '<div class="q s c"><b>STUDYING · ' + esc(st.name) + ' <em>' + pips + '</em></b><i><u style="width:' + Math.round(st.frac * 100) + '%"></u></i></div>';
    }
    if (h !== trackKey) { trackKey = h; track.innerHTML = h; }
  }
  var placed = [];
  function placeMarker(el, p, label) {
    var cam = D.ctx && (D.ctx.camera || (D.ctx.stage && D.ctx.stage.camera)); if (!cam || !p) { el.style.display = 'none'; return; }
    v3 = v3 || new THREE.Vector3(); v3.set(p.x, (p.y != null ? p.y : DW.ground(p.x, p.z)) + 3.2, p.z); v3.project(cam);
    var W = innerWidth, Hh = innerHeight, behind = v3.z > 1, x = (v3.x * 0.5 + 0.5) * W, y = (-v3.y * 0.5 + 0.5) * Hh;
    if (behind) { x = W - x; y = Hh - 120; }
    var m = Math.round(hd(p, H.pos)), off = behind || x < 0 || x > W || y < 0 || y > Hh;
    var t = (off && x < W / 2 ? '◂ ' : '') + label + ' · ' + m + ' m' + (off && x >= W / 2 ? ' ▸' : '');
    if (el._t !== t) { el._t = t; el.textContent = t; el._w = t.length * 7.4 + 8; }
    var hw = Math.max(16, el._w / 2) + 14;                            // keep the whole label on screen
    x = Math.max(hw, Math.min(W - hw, x)); y = Math.max(60, Math.min(Hh - 110, y));   // clear of top bar + bottom-right buttons
    var dir = y < 140 ? 1 : -1;   // stack away from the top edge (wallet, chart)
    for (var i = 0, g = 0; i < placed.length && g < 12; i++) { var q = placed[i]; if (Math.abs(q.x - x) < (q.w + el._w) / 2 + 6 && Math.abs(q.y - y) < 30) { y = q.y + 32 * dir; i = -1; g++; } }   // stack, never overlap
    placed.push({ x: x, y: y, w: el._w });
    el.style.opacity = m < 12 ? '0.35' : '1';
    el.style.display = 'block'; el.style.transform = 'translate(' + x.toFixed(0) + 'px,' + y.toFixed(0) + 'px) translate(-50%,-100%)';
  }
  function frame() {
    requestAnimationFrame(frame);
    if (!D || !H) return;
    var hide = !!(D.ctx && (D.ctx.paused || D.ctx.uiMode)); if (hide !== frame.hid) { frame.hid = hide; document.body.classList.toggle('dwq-hide', hide); } if (hide) return;
    placed.length = 0;
    EV.forEach(function (ev) { if (!ev.el) ev.el = mk(); placeMarker(ev.el, ev.p, ev.title); });   // ev.p is refreshed at 4 Hz (a live Vector3 for animals)
    if (S.exp && expP) { if (!expMk) expMk = mk('x'); placeMarker(expMk, expP, 'EXPEDITION'); } else if (expMk) expMk.style.display = 'none';
  }
  var expP = null;
  function refreshTargets() {
    EV.forEach(function (ev) { try { ev.p = DEF[ev.type].pos(ev.d); } catch (e) { ev.p = null; } });
    try { expP = S.exp ? expPos(S.exp) : null; } catch (e) { expP = null; }
  }

  /* ---------------------------------------------------------------- 4 Hz logic */
  function tick(dt) {
    if (!D || !H || !E) return; dt = dt || 0.25;
    if (D.ctx && D.ctx.paused) return;
    clock += dt;
    // gathering (satchel growth) for expeditions
    var F = DW.forage, m = D.save && D.save.mats; gathered = 0;
    if (F && F.items && m) { var sum = 0; for (var id in F.items) sum += m[id] || 0; if (forageSum >= 0 && sum > forageSum && sum - forageSum < 20) gathered = sum - forageSum; forageSum = sum; }
    EV.slice().forEach(function (ev) {
      ev.left -= dt; var r = null; try { r = DEF[ev.type].tick(ev.d, ev, dt); } catch (e) { r = 'fail:Lost track of it.'; }
      if (r) finish(ev, r.indexOf('ok:') === 0, r.slice(r.indexOf(':') + 1));
    });
    expTick(dt); tracks = 0; kills = [];
    if (!EV.length && clock > nextAt) {
      var order = TYPES.slice().sort(function () { return Math.random() - 0.5; });
      for (var i = 0; i < order.length; i++) if (spawn(order[i], false)) break;
      if (!EV.length) nextAt = clock + 20;   // nothing fits right now: look again soon
    }
    refreshTargets(); drawTracker();
  }
  function hook() {
    try {
      var prev = E.onEvent;
      E.onEvent = function (n, a, d) {
        if (prev) prev.apply(this, arguments);
        try {
          if (n === 'dead' && a && a.sp && d && d.by === 'player') kills.push(a.sp.id);
          if (n === 'calm' && a) EV.forEach(function (ev) { if (ev.type === 'frenzy' && ev.d.m === a) ev.d.calm = true; });
        } catch (e) { }
      };
      if (E.takeTrack) { var tt = E.takeTrack; E.takeTrack = function () { tracks++; return tt.apply(this, arguments); }; }
    } catch (e) { }
  }
  window.addEventListener('keydown', function (e) {
    if (e.code !== 'KeyL' || e.repeat || !D) return;
    var tg = e.target, tn = tg && tg.tagName; if (tn === 'INPUT' || tn === 'TEXTAREA' || tn === 'SELECT' || (tg && tg.isContentEditable)) return;
    if (D.ctx && (D.ctx.paused || D.ctx.uiMode)) return;
    e.preventDefault(); openBoard();
  }, true);

  var API = DW.quests = {
    get events() { return EV; }, types: TYPES,
    force: function (t) { return spawn(t, true); },
    board: function () { var c = H && nearCamp(H.pos, 1e9); return c ? board(c.biome) : []; },
    openBoard: function () { return openBoard(); },
    accept: function (i) { var c = H && nearCamp(H.pos, 1e9), b = c ? board(c.biome) : []; return b[i | 0] ? accept(b[i | 0], c) : false; },
    abandon: function () { S.exp = null; save(); return true; },
    expedition: function () { return S.exp ? { name: S.exp.name, step: S.exp.si, of: S.exp.steps.length, label: stepLabel(S.exp) } : null; },
    on: function (fn) { if (typeof fn === 'function') listeners.push(fn); }
  };
  function init() {
    var d = window.DWDBG; if (!d || !d.eco || !d.hunter || !d.ctx || !window.THREE) return false;
    D = d; H = d.hunter; E = d.eco; HUD = d.ctx.hud; K = window.OASIS && OASIS.Kit;
    hook(); ensureDom();
    setInterval(function () { try { tick(0.25); } catch (e) { if (!init.err) { init.err = 1; console.warn('[quests] tick', e); } } }, 250);
    requestAnimationFrame(frame);
    d.quests = { api: API, get state() { return S; }, get events() { return EV; }, force: API.force, tick: tick, board: API.board, accept: API.accept,
      succeed: function (i) { var ev = EV[i | 0]; if (ev) finish(ev, true, 'Forced success.'); return S.done; },
      fail: function (i) { var ev = EV[i | 0]; if (ev) finish(ev, false, 'Forced fail.'); return S.failed; },
      skip: function () { nextAt = clock; return 'next event check now'; } };
    return true;
  }
  if (!init()) { var iv = setInterval(function () { if (init()) clearInterval(iv); }, 300); }
})();
