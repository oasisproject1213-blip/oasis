/* =====================================================================================
   THE LAND OF THE GODS and the living universe
   Joins this world to everything outside it (os/universe) without touching the game: this file only reads
   window.LGDBG and OASIS.Kit, and starts after play has begun and the picture has been up for a while.
   It adds no lights, materials, shaders, render passes, textures or per-frame work, and never writes the 'lg' save.
     O               the Atlas: every world as it is right now, your letters, the market, and the way out
     news            what is happening here, and one small rite you can do about it (20 OC, once for each event)
     deeds           a wedding, an heir, a year of rule, prayers and battles are remembered in every other world
   Opt-in: until the Atlas has been opened here once, nothing shows and nothing pays: no news, no tray icon, no bonus,
   no rite. Deeds are written down quietly from the start.
   Nothing in this world is for sale to the others (gift: true in os/universe/universe.js).
   ===================================================================================== */
(function () {
  'use strict';
  var OASIS = window.OASIS, K = OASIS && OASIS.Kit; if (!K || OASIS.universe) return;
  var ROOT = document.currentScript.src.replace(/worlds\/land-of-the-gods\/.*$/, ''), from = null;
  try { from = JSON.parse(sessionStorage.getItem('oasis.gate') || 'null'); sessionStorage.removeItem('oasis.gate'); } catch (e) {}
  if (from && (from.to !== 'land-of-the-gods' || Date.now() - from.at > 180000)) from = null;

  /* ---------------------------------------------------------------- one small file at a time, well after the first playable frame */
  function load(list, done) {
    if (!list.length) return done(); var s = document.createElement('script'); s.src = ROOT + list[0]; s.async = false;
    s.onload = function () { setTimeout(function () { load(list.slice(1), done); }, 200); }; s.onerror = function () { console.warn('[universe] ' + list[0] + ' did not load'); }; document.head.appendChild(s);
  }
  var seen = 0, wait = setInterval(function () {
    var D = window.LGDBG; if (!D || D.mode !== 'play' || !D.player || document.hidden) { seen = 0; return; } if (++seen < 4) return; clearInterval(wait);
    kept = K.save.get('universe', null) || { paid: {}, deeds: {} }; OASIS.atlasLater = !kept.on;
    OASIS.linkQuiet = true; OASIS.atlasFlat = true; OASIS.gateFrom = from;
    var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = ROOT + 'os/universe/universe.css'; document.head.appendChild(css);
    var L = []; if (!OASIS.registerWorld) L.push('os/js/worlds.js'); if (!OASIS.art) L.push('os/js/icons.js');
    load(L.concat(['universe', 'traveller', 'gateway', 'link', 'atlas-flat', 'atlas'].map(function (f) { return 'os/universe/' + f + '.js'; })), join);
  }, 1000);

  /* ---------------------------------------------------------------- joining */
  var U, D, kept, save = function () { K.save.set('universe', kept); };
  function join() {
    U = OASIS.universe; D = window.LGDBG; if (!U || !U.join || !D) return;
    var ctx = D.ctx, sh = OASIS.shell;
    U.join(ctx, { asleep: function () { return !kept.on; }, busy: function () { return D.mode !== 'play' || (ctx.uiMode && !sh.isOpen()); }, hush: hush, leave: function () { U.snap(); window.LG.game.saveNow(); }, rite: function (ev) { var r = RITES[ev.id]; return r ? r.t : ''; } });
    U.rite = function (ev) { var r = RITES[ev.id]; return r ? { text: r.t, have: kept.paid[ev.uid] ? r.n : Math.min(r.n, Math.floor(at(ev))), want: r.n, done: !!kept.paid[ev.uid] } : null; };
    // while the Atlas covers the screen the world stands still behind it: the last picture stays, and the graphics chip rests
    var draw = ctx.stage.render, mine = false, t = 0, woke = false;
    OASIS.on('atlas', function (open) {
      clearTimeout(t);
      if (open && !kept.on) { kept.on = 1; save(); woke = true; OASIS.Atlas.show(); } else if (!open && woke) { woke = false; setTimeout(U.greet, 2500); }
      if (open) { if (ctx.paused || D.mode !== 'play') return; U.snap(); t = setTimeout(function () { if (ctx.paused || !sh.isOpen()) return; mine = true; ctx.paused = true; ctx.stage.render = function () {}; }, 450); }
      else if (mine) { mine = false; ctx.stage.render = draw; ctx.paused = false; }
    });
    was = look(); setInterval(tick, 1000);
  }
  function hush() { var s = D.state; return D.mode !== 'play' || (s.ch === 0 && s.step === 0) || !!D.encounter(); }      // not over the first prayer, nor in a fight

  /* ---------------------------------------------------------------- what you do here, remembered elsewhere */
  var was = null;
  function look() { var s = D.state; return { wed: s.spouses.length, kin: s.children.length, year: Math.floor((s.day - 1) / 12), foes: Math.floor(s.kills / 10), pose: D.player.state }; }
  function deed(id, label, w, k) { kept.deeds[id] = (kept.deeds[id] || 0) + 1; save(); U.deed(id, label, Object.assign({ weight: w }, k)); }
  var prayed = -1e9, prayers = 0;
  function tick() {
    if (document.hidden || D.mode !== 'play' || D.ctx.paused || !D.player.alive) return; var n = look(), p = was; was = n;
    if (n.wed > p.wed) deed('wedding-' + n.wed, 'A wedding in Vajrapuri', 6, { peace: 1.2, wonder: 0.6 });
    if (n.kin > p.kin) deed('heir-' + n.kin, 'A child of the house was born', 6, { peace: 1, vigor: 0.6 });
    if (n.year > p.year) deed('year-' + n.year, 'Another year of a kept throne', 4, { peace: 0.8 });
    if (n.foes > p.foes) deed('guard', 'Ten rakshasas fewer on the roads', 3, { peace: 0.8 });
    var pray = n.pose === 'pray' || n.pose === 'kneel', now = performance.now();
    if (pray && !(p.pose === 'pray' || p.pose === 'kneel')) { prayers++; if (now - prayed > 6e5) { prayed = now; deed('prayer', 'You stopped to pray', 2, { wonder: 0.8 }); } }
    rites(n);
  }

  /* ---------------------------------------------------------------- rites: one for each thing that can happen here */
  var RITES = {
    pilgrimage: { t: 'Walk 600 m with the pilgrims, on foot', n: 600, pay: 'Walked with the pilgrims', step: function (P, d) { return P.stride || P.swim || d > 12 ? 0 : d; } },
    ghatraid: { t: 'Stand watch at the ghats for a minute', n: 60, pay: 'Stood watch at the ghats', step: function () { return near('ghat', 60) ? 1 : 0; } },
    lampnight: { t: 'Be by the river once it is dark', n: 20, pay: 'Watched the lamps go down the river', step: function () { var h = D.state.tod; return near('ghat', 70) && (h > 0.78 || h < 0.22) ? 1 : 0; } },
    bells: { t: 'Pray at any temple while the bells ring', n: 1, pay: 'Prayed under the bells', step: function () { var k = prayers - (prog.at || 0); prog.at = prayers; return k > 0 ? 1 : 0; } },
    riverrise: { t: 'Step into the river', n: 5, pay: 'Stood in the snowmelt', step: function (P) { return P.swim ? 1 : 0; } },
    onedream: { t: 'Rest a while in the royal chamber', n: 20, pay: 'Slept on the same dream', step: function () { return near('palace.bed', 9) ? 1 : 0; } },
    whiteelephant: { t: 'Go and see the market', n: 5, pay: 'Saw the white elephant leave', step: function () { return near('market', 28) ? 1 : 0; } }
  };
  var prog = { uid: 0, k: 0, x: 0, z: 0, at: 0 };
  function near(spot, r) { var s = window.LG.spots[spot], p = D.player.pos; return !!s && Math.hypot(s.x - p.x, s.z - p.z) < r; }
  function at(ev) { return prog.uid === ev.uid ? prog.k : 0; }
  function rites() {
    var P = D.player, ev = U.world('land-of-the-gods').event, r = ev && RITES[ev.id], d = Math.hypot(P.pos.x - prog.x, P.pos.z - prog.z); prog.x = P.pos.x; prog.z = P.pos.z;
    if (!kept.on || !r || kept.paid[ev.uid]) return; if (prog.uid !== ev.uid) { prog.uid = ev.uid; prog.k = 0; prog.at = prayers; return; }
    prog.k += r.step(P, d); if (prog.k < r.n) return;
    kept.paid[ev.uid] = 1; var ids = Object.keys(kept.paid); if (ids.length > 40) delete kept.paid[ids[0]]; save(); K.oc.earn(20, r.pay, 'live-' + ev.uid);
    U.notice({ t: r.pay, x: 'It will be spoken of in other worlds by morning.', hue: U.WORLDS['land-of-the-gods'].hue, k: '20 OC', plain: 1, ms: 6500 });
  }
})();
