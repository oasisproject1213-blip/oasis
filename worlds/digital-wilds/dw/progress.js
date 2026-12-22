/* =====================================================================================
   DIGITAL WILDS · progress.js — FIELD RESEARCH + HUNTER RANK + JOURNAL.

   Research (per species, level 0-5) grows from what you actually do around an animal:
     observing it (alive, on screen, within 40 m: 1 pt per 4 s, up to 40 pts), seeing new behaviours
     (a.state: graze, walk, flee, chase, feed, clash, sleep...: +4 each), reading its tracks (+3),
     carving / gathering its drops (+3), bonding with it (Hearthbond, +25) and defeating it (+10).
   Hunter Rank XP comes from research, hunts, field events, expeditions, bonds and gathering.
   Each rank unlocks a small perk: DW.progress.perk(name) -> its value (0 while locked).
   Journal (J): rank, perks, milestones, lifetime stats, best-studied species.
   Logic runs at 2 Hz. Saved in localStorage 'oasis.dw.progress.v1'.

   API  DW.progress = { research(id) -> {level, points, unlocked, next}, addXP(n, why), note(kind, spOrId, n),
                        perk(name), rank(), xp(), open(), close(), toggle(), stats(), on(fn) }
   Test DWDBG.progress = { api, state, tick(), observe(spId, secs), reset() }
   ===================================================================================== */
(function () {
  'use strict';
  var DW = window.DW = window.DW || {}, KEY = 'oasis.dw.progress.v1';
  var LV = [0, 8, 25, 50, 90, 140];
  var UNLOCK = ['', 'habitat & range', 'diet & temper', 'weak points', 'rare drops', 'complete study'];
  var RANKN = ['', 'Greenhand', 'Trailhand', 'Pathfinder', 'Wayward', 'Fieldwarden', 'Wildreader', 'Stormwalker', 'Lorekeeper', 'Elder Warden', 'Wildsage'];
  var PERKS = [
    { id: 'trailwise', rank: 2, v: 2, name: 'Trailwise', d: 'Tracks you read give double research.' },
    { id: 'still-watcher', rank: 3, v: 55, name: 'Still Watcher', d: 'You can study animals from 55 m instead of 40 m.' },
    { id: 'hearth-friend', rank: 4, v: 0.15, name: 'Hearth Friend', d: 'Wild animals warm to your offerings a little faster.' },
    { id: 'field-ration', rank: 5, v: 1, name: 'Field Ration', d: 'Completing a field event also gives you a potion.' },
    { id: 'keen-satchel', rank: 6, v: 0.2, name: 'Keen Satchel', d: 'Gathering sometimes yields a little extra.' },
    { id: 'beast-lore', rank: 8, v: 1.25, name: 'Beast Lore', d: 'All research gains are 25% larger.' }
  ];
  var MILES = [
    { id: 'first-study', name: 'First Notes', d: 'Reach research level 1 with any species.', xp: 25, ok: function (s) { return s.studied1 >= 1; } },
    { id: 'five-species', name: 'Five Lives Noted', d: 'Reach research level 1 with five species.', xp: 60, ok: function (s) { return s.studied1 >= 5; } },
    { id: 'deep-study', name: 'Deep Study', d: 'Complete the research (level 5) on one species.', xp: 150, ok: function (s) { return s.studied5 >= 1; } },
    { id: 'tracker', name: 'Reader of Signs', d: 'Read 10 sets of tracks.', xp: 50, ok: function (s) { return s.tracks >= 10; } },
    { id: 'forager', name: 'Full Satchel', d: 'Gather 50 items from the land.', xp: 60, ok: function (s) { return s.gathered >= 50; } },
    { id: 'hunter10', name: 'Ten Hunts', d: 'Defeat 10 creatures.', xp: 80, ok: function (s) { return s.kills >= 10; } },
    { id: 'bond1', name: 'Hearthbound', d: 'Bond with a wild animal.', xp: 60, ok: function (s) { return s.bonds >= 1; } },
    { id: 'events5', name: 'Eyes in the Field', d: 'Complete 5 field events.', xp: 100, ok: function (s) { return s.events >= 5; } },
    { id: 'exp3', name: 'Far Walker', d: 'Finish 3 expeditions.', xp: 120, ok: function (s) { return s.expeditions >= 3; } },
    { id: 'walk10k', name: 'Ten Thousand Steps', d: 'Walk 10 km through the Wilds.', xp: 80, ok: function (s) { return s.walked >= 10000; } },
    { id: 'rank5', name: 'Fieldwarden', d: 'Reach Hunter Rank 5.', xp: 0, ok: function (s, P) { return P.rank >= 5; } }
  ];

  function blank() { return { v: 1, xp: 0, rank: 1, sp: {}, miles: {}, bonded: {}, stats: { observed: 0, studied1: 0, studied5: 0, tracks: 0, gathered: 0, kills: 0, bonds: 0, events: 0, eventsFailed: 0, expeditions: 0, walked: 0, carves: 0 } }; }
  var P = blank();
  try { var raw = localStorage.getItem(KEY); if (raw) { var o = JSON.parse(raw); if (o && o.v === 1) { var b = blank(); for (var k in b) if (o[k] == null) o[k] = b[k]; for (k in b.stats) if (o.stats[k] == null) o.stats[k] = 0; P = o; } } } catch (e) { }
  var dirty = false, lastSave = 0;
  function save(now) { try { localStorage.setItem(KEY, JSON.stringify(P)); dirty = false; lastSave = now || Date.now(); } catch (e) { } }
  window.addEventListener('beforeunload', function () { if (dirty) save(); });

  var D = null, H = null, E = null, HUD = null, listeners = [];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(html, cls) { try { if (DW.toast) return DW.toast(html, cls); if (HUD) HUD.toast(html, cls); } catch (e) { } }
  function emit(kind, a, b) { listeners.forEach(function (f) { try { f(kind, a, b); } catch (e) { } }); }
  function spOf(x) { if (!x) return null; if (typeof x === 'string') return (DW.SP && DW.SP[x]) || { id: x, name: x }; return x.sp || (x.id ? x : null); }
  function rec(id) { var r = P.sp[id]; if (!r) r = P.sp[id] = { p: 0, obs: 0, beh: {}, trk: 0, gat: 0, bond: 0, k: 0, lv: 0 }; return r; }
  function levelOf(p) { var l = 0; for (var i = 1; i < LV.length; i++) if (p >= LV[i]) l = i; return l; }
  function perk(name) { for (var i = 0; i < PERKS.length; i++) if (PERKS[i].id === name) return P.rank >= PERKS[i].rank ? PERKS[i].v : 0; return 0; }

  /* ---------------------------------------------------------------- XP + rank */
  function need(r) { return Math.round(120 * Math.pow(r, 1.45)); }   // XP from rank r to r+1
  function addXP(n, why) {
    n = Math.max(0, +n || 0); if (!n) return P.xp; P.xp += n; dirty = true;
    var up = false;
    while (P.xp >= cum(P.rank + 1)) { P.rank++; up = true; }
    if (up) {
      var nm = RANKN[Math.min(P.rank, RANKN.length - 1)] || ('Rank ' + P.rank), pk = PERKS.filter(function (q) { return q.rank === P.rank; })[0];
      try { if (HUD) HUD.center('hunter rank ' + P.rank, nm.toUpperCase(), 3400); } catch (e) { }
      setTimeout(function () { toast('<b>Hunter Rank ' + P.rank + '</b>' + (pk ? ' · new perk: <b>' + esc(pk.name) + '</b> (' + esc(pk.d) + ')' : ''), 'good'); }, 900);
      try { var A = OASIS.Kit.audio; [392, 523, 659, 784].forEach(function (f, i) { A.tone(f, 0.5, { type: 'triangle', vol: 0.07, delay: i * 0.11 }); }); } catch (e) { }
      emit('rank', P.rank); checkMiles();
    }
    emit('xp', n, why); return P.xp;
  }
  function cum(r) { var t = 0; for (var i = 1; i < r; i++) t += need(i); return t; }

  /* ---------------------------------------------------------------- research */
  function gain(spx, pts, why) {
    var sp = spOf(spx); if (!sp || !sp.id || !(pts > 0)) return 0;
    var mul = perk('beast-lore') || 1; pts *= mul;
    var r = rec(sp.id), before = r.lv; r.p += pts; r.lv = levelOf(r.p); dirty = true;
    addXP(pts, why);
    if (r.lv > before) {
      if (before < 1 && r.lv >= 1) P.stats.studied1++;
      if (r.lv >= 5 && before < 5) P.stats.studied5++;
      toast('Research · <b>' + esc(sp.name || sp.id) + '</b> level ' + r.lv + ' · ' + esc(UNLOCK[r.lv]), 'good');
      addXP(10 * r.lv, 'research level');
      emit('research', sp.id, r.lv); checkMiles();
    }
    return pts;
  }
  function research(id) {
    var r = P.sp[id && id.id ? id.id : id];
    if (!r) return { level: 0, points: 0, unlocked: [], next: LV[1] };
    return { level: r.lv, points: Math.round(r.p * 10) / 10, unlocked: UNLOCK.slice(1, r.lv + 1), next: r.lv < 5 ? LV[r.lv + 1] : null, observed: Math.round(r.obs), behaviours: Object.keys(r.beh), kills: r.k, bonded: r.bond };
  }
  function note(kind, spx, n) {
    var sp = spOf(spx); n = n || 1;
    if (kind === 'track') { P.stats.tracks += n; dirty = true; if (sp) gain(sp, 3 * n * (perk('trailwise') || 1), 'track'); else addXP(3 * n, 'track'); if (sp) rec(sp.id).trk += n; }
    else if (kind === 'gather') { P.stats.gathered += n; dirty = true; addXP(2 * n, 'gather'); }
    else if (kind === 'carve') { P.stats.carves += n; if (sp) { rec(sp.id).gat += n; gain(sp, 3 * n, 'carve'); } }
    else if (kind === 'kill') { P.stats.kills += n; if (sp) { rec(sp.id).k += n; gain(sp, 10, 'kill'); addXP(15 + 12 * ((sp.rank || 1) - 1) + (sp.role === 'monster' ? 40 : 0), 'hunt'); } else addXP(15, 'hunt'); }
    else if (kind === 'bond') { P.stats.bonds += n; if (sp) { rec(sp.id).bond += n; gain(sp, 25, 'bond'); } addXP(50, 'bond'); }
    else if (kind === 'event') { P.stats.events += n; addXP(spx && spx.xp ? spx.xp : 60, 'event'); }
    else if (kind === 'eventFail') { P.stats.eventsFailed += n; dirty = true; }
    else if (kind === 'expedition') { P.stats.expeditions += n; addXP(spx && spx.xp ? spx.xp : 150, 'expedition'); }
    checkMiles(); return true;
  }
  function checkMiles() {
    MILES.forEach(function (m) {
      if (P.miles[m.id]) return;
      var ok = false; try { ok = m.ok(P.stats, P); } catch (e) { }
      if (!ok) return; P.miles[m.id] = Date.now(); dirty = true;
      setTimeout(function () { toast('Milestone · <b>' + esc(m.name) + '</b>' + (m.xp ? ' · +' + m.xp + ' XP' : ''), 'good'); }, 1400);
      if (m.xp) setTimeout(function () { addXP(m.xp, 'milestone'); }, 1500);
    });
  }

  /* ---------------------------------------------------------------- 2 Hz world watcher */
  var fwd = null, last = null, carv = [], forageSum = -1, hooked = false;
  function hook() {
    if (hooked || !E) return; hooked = true;
    try {   // chain the ecosystem's event callback (fx.js, quests.js do the same); never replace it
      var prev = E.onEvent;
      E.onEvent = function (n, a, d) {
        if (prev) prev.apply(this, arguments);
        try { if (n === 'dead' && d && d.by === 'player' && a && !a.tamed) note('kill', a.sp); else if (n === 'tamed' && a) bondSeen(a.sp, a); } catch (e) { }
      };
      if (D.mon) { var pm = D.mon.onEvent; D.mon.onEvent = function (n, d) { if (pm) pm.apply(this, arguments); try { if (n === 'dead') note('kill', D.mon.sp || { id: 'vharkhal', name: 'Vharkhal', rank: 5, role: 'monster' }); } catch (e) { } }; }
      if (E.takeTrack) { var tt = E.takeTrack; E.takeTrack = function (t) { try { if (t) note('track', t.sp || (t.m && t.m.sp)); } catch (e) { } return tt.apply(this, arguments); }; }
    } catch (e) { }
  }
  /* a bond counts once per companion (species + name). Companions restored by tame.js after a reload or
     travel are re-adopted, so anything in the first 15 s after boot is only remembered, never paid. */
  function bondSeen(sp, a) {
    if (!a || a._dwBondDone) return; a._dwBondDone = 1;
    setTimeout(function () {
      var nm = ''; try { (DW.tame && DW.tame.companions || []).forEach(function (c) { if (c && c.a === a) nm = c.name; }); } catch (e) { }
      var k = (sp && sp.id) + ':' + (nm || '?');
      if (P.bonded[k]) return; P.bonded[k] = 1; dirty = true;
      if (Date.now() - bootT > 15000) note('bond', sp);
    }, 1200);
  }
  var bootT = 0, studying = null;
  function studyingNow() {   // the species you are studying right now (seen in the last 1.5 s), for the HUD tracker
    if (!studying || Date.now() - studying.t > 1500) return null;
    var r = P.sp[studying.id]; if (!r) return null;
    var lo = LV[r.lv], hi = LV[Math.min(5, r.lv + 1)];
    return { id: studying.id, name: studying.name, level: r.lv, points: Math.floor(r.p), next: r.lv < 5 ? hi : null, frac: r.lv < 5 ? Math.max(0, Math.min(1, (r.p - lo) / (hi - lo))) : 1 };
  }
  function tick() {
    if (!D || !H || !E) return;
    var ctx = D.ctx; if (ctx && ctx.paused) return;
    var now = Date.now();
    // distance walked (teleports and fast travel ignored)
    if (last) { var dd = Math.hypot(H.pos.x - last.x, H.pos.z - last.z); if (dd < 30) P.stats.walked += dd; }
    last = { x: H.pos.x, z: H.pos.z };
    // observation: alive, within range, roughly on screen
    var cam = ctx && (ctx.camera || (ctx.stage && ctx.stage.camera));
    if (cam && window.THREE) {
      fwd = fwd || new THREE.Vector3(); cam.getWorldDirection(fwd);
      var R = perk('still-watcher') || 40, seen = {}, cx = cam.position.x, cz = cam.position.z;
      for (var i = 0; i < E.animals.length; i++) {
        var a = E.animals[i]; if (!a.alive || a.tamed || (a.mon && a.dormant) || !a.sp) continue;
        var dx = a.pos.x - H.pos.x, dz = a.pos.z - H.pos.z; if (dx * dx + dz * dz > R * R) continue;
        var vx = a.pos.x - cx, vz = a.pos.z - cz, vl = Math.hypot(vx, vz) || 1;
        if ((vx * fwd.x + vz * fwd.z) / vl / (Math.hypot(fwd.x, fwd.z) || 1) < 0.62) continue;   // outside ~100 degree view cone
        var s = seen[a.sp.id] || (seen[a.sp.id] = { sp: a.sp, st: {}, d: 1e9 }); if (a.state) s.st[a.state] = 1; s.d = Math.min(s.d, dx * dx + dz * dz);
      }
      var bestD = 1e9;
      Object.keys(seen).forEach(function (id) {
        var s = seen[id], r = rec(id); r.obs += 0.5; P.stats.observed += 0.5; dirty = true;
        if (r.lv < 5 && s.d < bestD) { bestD = s.d; studying = { id: id, name: s.sp.name || id, t: now }; }   // nearest species in view -> field tracker
        if (r.obs <= 160 && Math.floor(r.obs * 2) % 8 === 0) gain(s.sp, 1, 'observe');   // 1 pt per 4 s of watching, up to 40
        Object.keys(s.st).forEach(function (st) { if (st !== 'dead' && !r.beh[st]) { r.beh[st] = 1; gain(s.sp, 4, 'behaviour'); } });
        try { if (D.guide && D.guide.see && s.sp.biomes) D.guide.see(s.sp, true); } catch (e) { }
      });
    }
    // carving: a carcass the hunter stands at lost a carve
    E.carcasses.forEach(function (k) {
      if (k._dwpc == null) { k._dwpc = k.carves; return; }
      if (k.carves < k._dwpc) { var n = k._dwpc - k.carves; k._dwpc = k.carves; if (Math.hypot(k.pos.x - H.pos.x, k.pos.z - H.pos.z) < 14) note('carve', k.sp, n); }
    });
    // gathering: forage items arriving in the satchel
    var F = DW.forage, m = D.save && D.save.mats;
    if (F && F.items && m) { var sum = 0; for (var id in F.items) sum += m[id] || 0; if (forageSum >= 0 && sum > forageSum && sum - forageSum < 20) note('gather', null, sum - forageSum); forageSum = sum; }
    // Hearthbond companions (catches bonds even if the 'tamed' event is not chained)
    var T = DW.tame; if (T && T.companions) T.companions.forEach(function (c) { if (c && c.a && !c.a._dwBondDone) bondSeen(c.sp, c.a); });
    if (dirty && now - lastSave > 4000) save(now);
    if (panel && panel.classList.contains('on') && now - panelT > 2000) render();
  }

  /* ---------------------------------------------------------------- journal panel (J) */
  var panel = null, panelT = 0;
  var CSS = '#dwp-journal{position:fixed;inset:0;z-index:70;display:none;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,rgba(14,10,8,.55),rgba(6,4,4,.82));font-family:"Space Grotesk",system-ui,sans-serif;color:#efe6da}' +
    '#dwp-journal.on{display:flex}#dwp-journal .bk{width:min(980px,92vw);max-height:84vh;overflow:auto;padding:22px 28px 20px;border-radius:14px;background:linear-gradient(160deg,rgba(38,28,20,.95),rgba(20,15,12,.96));box-shadow:0 0 0 1px rgba(255,214,160,.22),0 24px 60px rgba(0,0,0,.6)}' +
    '#dwp-journal h2{margin:0 0 2px;font-size:12px;letter-spacing:.34em;color:#e9b77a;font-weight:700}#dwp-journal .rk{display:flex;align-items:baseline;gap:14px;margin:6px 0 4px}#dwp-journal .rk b{font-size:28px;letter-spacing:.04em}#dwp-journal .rk span{color:rgba(239,230,218,.7);font-size:13px}' +
    '#dwp-journal .xb{height:6px;border-radius:3px;background:rgba(255,255,255,.1);overflow:hidden;margin:4px 0 14px}#dwp-journal .xb i{display:block;height:100%;background:linear-gradient(90deg,#c98a4a,#f2cf8a)}' +
    '#dwp-journal .cols{display:grid;grid-template-columns:1.1fr 1fr 1fr;gap:22px}#dwp-journal h3{margin:4px 0 8px;font-size:10px;letter-spacing:.3em;color:#e9b77a}' +
    '#dwp-journal ul{list-style:none;margin:0;padding:0}#dwp-journal li{padding:5px 0;border-bottom:1px solid rgba(255,220,180,.08);font-size:12.5px;line-height:1.35}#dwp-journal li small{display:block;color:rgba(239,230,218,.58);font-size:11px}' +
    '#dwp-journal li.off{opacity:.42}#dwp-journal .pip{display:inline-block;width:9px;height:9px;margin-left:3px;border-radius:2px;background:rgba(255,255,255,.14);vertical-align:-1px}#dwp-journal .pip.on{background:#f0c27c}' +
    '#dwp-journal .st{display:grid;grid-template-columns:1fr auto;gap:2px 12px;font-size:12.5px}#dwp-journal .st em{font-style:normal;color:#f2d6a8;text-align:right}#dwp-journal .ft{margin-top:12px;font-size:11px;color:rgba(239,230,218,.5);letter-spacing:.05em}';
  function ensurePanel() {
    if (panel) return panel;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    panel = document.createElement('div'); panel.id = 'dwp-journal'; panel.innerHTML = '<div class="bk"></div>'; document.body.appendChild(panel);
    panel.addEventListener('mousedown', function (e) { if (e.target === panel) close(); });
    return panel;
  }
  function fmtT(s) { s = Math.round(s); return s < 60 ? s + ' s' : s < 3600 ? Math.round(s / 60) + ' min' : (s / 3600).toFixed(1) + ' h'; }
  function render() {
    ensurePanel(); panelT = Date.now();
    var base = cum(P.rank), nx = cum(P.rank + 1), f = Math.max(0, Math.min(1, (P.xp - base) / (nx - base)));
    var spl = Object.keys(P.sp).map(function (id) { return { id: id, r: P.sp[id] }; }).sort(function (a, b) { return b.r.p - a.r.p; }).slice(0, 14);
    var S = P.stats, h = '<h2>HUNTER\'S JOURNAL</h2><div class="rk"><b>Rank ' + P.rank + ' · ' + esc(RANKN[Math.min(P.rank, RANKN.length - 1)]) + '</b><span>' + Math.floor(P.xp - base) + ' / ' + (nx - base) + ' XP to rank ' + (P.rank + 1) + '</span></div><div class="xb"><i style="width:' + (f * 100).toFixed(1) + '%"></i></div><div class="cols">';
    h += '<div><h3>FIELD RESEARCH</h3><ul>' + (spl.length ? spl.map(function (o) {
      var sp = DW.SP && DW.SP[o.id], nm = sp ? sp.name : o.id, pips = ''; for (var i = 1; i <= 5; i++) pips += '<span class="pip' + (o.r.lv >= i ? ' on' : '') + '"></span>';
      return '<li>' + esc(nm) + ' ' + pips + '<small>' + (o.r.lv ? esc(UNLOCK.slice(1, o.r.lv + 1).join(' · ')) : 'watch it a while longer') + ' · ' + Math.floor(o.r.p) + (o.r.lv < 5 ? '/' + LV[o.r.lv + 1] : '') + ' pts</small></li>';
    }).join('') : '<li class="off">Watch animals within 40 m to start your notes.</li>') + '</ul></div>';
    h += '<div><h3>MILESTONES</h3><ul>' + MILES.map(function (m) { return '<li class="' + (P.miles[m.id] ? '' : 'off') + '">' + (P.miles[m.id] ? '&#10003; ' : '') + esc(m.name) + '<small>' + esc(m.d) + '</small></li>'; }).join('') + '</ul></div>';
    h += '<div><h3>PERKS</h3><ul>' + PERKS.map(function (q) { return '<li class="' + (P.rank >= q.rank ? '' : 'off') + '">' + esc(q.name) + ' <small>Rank ' + q.rank + ' · ' + esc(q.d) + '</small></li>'; }).join('') + '</ul>' +
      '<h3 style="margin-top:14px">LIFETIME</h3><div class="st">' +
      [['Time spent observing', fmtT(S.observed)], ['Species studied', S.studied1], ['Studies completed', S.studied5], ['Creatures defeated', S.kills], ['Tracks read', S.tracks], ['Items gathered', S.gathered], ['Carves', S.carves], ['Hearthbonds', S.bonds], ['Field events done', S.events + ' (' + S.eventsFailed + ' missed)'], ['Expeditions', S.expeditions], ['Distance walked', (S.walked / 1000).toFixed(1) + ' km']]
        .map(function (r) { return '<span>' + r[0] + '</span><em>' + r[1] + '</em>'; }).join('') + '</div></div></div><div class="ft">J or Esc to close</div>';
    panel.firstChild.innerHTML = h;
  }
  var wasUI = false;
  function open() { ensurePanel(); render(); panel.classList.add('on'); try { var c = D && D.ctx; if (c && c.setUI) { wasUI = c.uiMode; if (!wasUI) c.setUI(true); } } catch (e) { } }
  function close() { if (!panel || !panel.classList.contains('on')) return; panel.classList.remove('on'); try { var c = D && D.ctx; if (c && c.setUI && !wasUI) c.setUI(false); } catch (e) { } }
  function isOpen() { return !!(panel && panel.classList.contains('on')); }
  window.addEventListener('keydown', function (e) {
    var tg = e.target, tn = tg && tg.tagName; if (tn === 'INPUT' || tn === 'TEXTAREA' || tn === 'SELECT' || (tg && tg.isContentEditable)) return;
    if (e.code === 'KeyJ' && !e.repeat) { if (!D) return; e.preventDefault(); if (isOpen()) close(); else if (!(D.ctx && (D.ctx.paused || D.ctx.uiMode))) open(); }
    else if (e.code === 'Escape' && isOpen()) { e.preventDefault(); e.stopImmediatePropagation(); close(); }
  }, true);

  /* ---------------------------------------------------------------- boot */
  var API = DW.progress = {
    research: research, addXP: addXP, note: note, gain: gain, perk: perk, studying: studyingNow,
    rank: function () { return P.rank; }, xp: function () { return P.xp; }, toNext: function () { return cum(P.rank + 1) - P.xp; },
    open: open, close: close, toggle: function () { isOpen() ? close() : open(); }, isOpen: isOpen,
    stats: function () { return JSON.parse(JSON.stringify(P.stats)); }, perks: PERKS, milestones: MILES,
    on: function (fn) { if (typeof fn === 'function') listeners.push(fn); }
  };
  function init() {
    var d = window.DWDBG; if (!d || !d.eco || !d.hunter || !d.ctx) return false;
    D = d; H = d.hunter; E = d.eco; HUD = d.ctx.hud || null; bootT = Date.now();
    hook();
    setInterval(function () { try { tick(); } catch (e) { if (!init.err) { init.err = 1; console.warn('[progress] tick', e); } } }, 500);
    d.progress = { api: API, get state() { return P; }, tick: tick,
      observe: function (id, secs) { var sp = spOf(id); if (!sp) return null; var r = rec(sp.id), n = Math.round((secs || 20) * 2); for (var i = 0; i < n; i++) { r.obs += 0.5; if (Math.floor(r.obs * 2) % 8 === 0) gain(sp, 1, 'observe'); } return research(sp.id); },
      save: function () { save(); return localStorage.getItem(KEY).length; },
      reset: function () { P = blank(); save(); return 'reset'; } };
    return true;
  }
  if (!init()) { var iv = setInterval(function () { if (init()) clearInterval(iv); }, 300); }
})();
