/* DIGITAL WILDS tutorial.js: contextual field notes.
   One-time hint cards, bottom-left, shown the first time something happens: a herd nearby, a gather node,
   an animal that can be befriended, a monster, low health, the first TEMPEST, the Skiprunner, the Field
   Guide, the map, photo mode, field events and the expedition board. Every key named here is the real
   binding from the code (main.js CONTROLS, tame.js, quests.js, progress.js, cine.js).
   Rules: never while fighting (DW.inCombat), never over menus / photo mode / intros, one card at a time,
   a quiet gap between cards, and each card only once (localStorage 'oasis.dw.tutorial.v1').
   The How-to-play popup (H) gets a small "Field notes: on/off · reset" control.
   API  DW.tutorial = { on(bool), reset(), show(id), seen, hints }   Debug: DWDBG.tutorial (same object) */
(function () {
  'use strict';
  var DW = window.DW = window.DW || {};
  var LSK = 'oasis.dw.tutorial.v1', SHOW_MS = 11000, GAP = 12, POLL = 500;
  var store = { off: false, seen: {} };
  try { var raw = JSON.parse(localStorage.getItem(LSK) || 'null'); if (raw && typeof raw === 'object') { store.off = !!raw.off; store.seen = raw.seen || {}; } } catch (e) { }
  function save() { try { localStorage.setItem(LSK, JSON.stringify(store)); } catch (e) { } }
  function D() { return window.DWDBG; }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }
  var st = { last: 0, playT: 0, gapT: 6, cur: null, curT: 0, el: null, flags: {}, hostile: 0 };

  /* each hint: when its test passes (and nothing else is on), the card shows once */
  var HINTS = [
    { id: 'lowhp', t: 'Wounded', b: 'Press <kbd>R</kbd> to drink a potion. Glowmoss (<kbd>E</kbd>) refills them, and resting at a camp fire heals you fully.',
      test: function (d) { var h = d.hunter; return h && h.hp > 0 && h.maxHp && h.hp < h.maxHp * 0.4; } },
    { id: 'tempest', t: 'A TEMPEST is breaking', b: 'Storm-fed monsters turn fierce, but lightning can strike and stun them. A monster slain in a Tempest gives a <b>Storm Gland</b>. Camps are shelter.',
      test: function () { return DW.weather && DW.weather.phase === 'TEMPEST'; } },
    { id: 'monster', t: 'A monster', b: 'Hold <kbd>RMB</kbd> for Keen Sight: lock on and wounds glow. <kbd>Space</kbd> rolls through attacks; red rings on the ground mark where one will land.',
      test: function (d, p) {
        if (d.mon && d.mon.alive && d.mon.pos && dist(d.mon.pos, p) < 140) return true;
        var ms = d.eco && d.eco.monsters || []; for (var i = 0; i < ms.length; i++) { var m = ms[i]; if (m && m.alive && !m.tamed && !m.dormant && !m.under && m.pos && dist(m.pos, p) < 110) return true; }
        return false;
      } },
    { id: 'tame', t: 'This one could trust you', b: 'Walk up calmly (no sprinting, no attacks), then hold <kbd>G</kbd> to offer food. Each offering builds trust. Once bonded: <kbd>T</kbd> gives orders, <kbd>N</kbd> renames.',
      test: function (d, p) {
        var T = DW.tame; if (!T) return false;
        try { if (typeof T.candidate === 'function' && T.candidate()) return true; } catch (e) { }
        if (typeof T.eligible !== 'function' || !d.eco || !d.eco.animals) return false;
        var an = d.eco.animals; for (var i = 0; i < an.length; i++) { var a = an[i]; if (a && a.alive && !a.tamed && a.pos && Math.abs(a.pos.x - p.x) < 28 && Math.abs(a.pos.z - p.z) < 28) { try { if (T.eligible(a)) return true; } catch (e) { return false; } } }
        return false;
      } },
    { id: 'herd', t: 'A herd', b: 'Stay within about 40 m to study them; research fills your journal (<kbd>J</kbd>). Glowing tracks can be read with <kbd>E</kbd>. Spook them and they bolt.',
      test: function (d, p) {
        var gs = d.eco && d.eco.groups || []; for (var i = 0; i < gs.length; i++) { var g = gs[i]; if (g && g.active !== false && g.sp && g.sp.role === 'herd' && g.pos && dist(g.pos, p) < 60) return true; }
        return false;
      } },
    { id: 'gather', t: 'Something to gather', b: 'Walk up and press <kbd>E</kbd>. Plants, ore and shells feed the forge and your offerings; Glowmoss refills potions.',
      test: function (d) {
        var f = d.forage; if (!f || typeof f.near !== 'function') return false;
        try { var n = f.near(9); for (var i = 0; i < n.length; i++) if (String(n[i]).indexOf('(off)') < 0) return true; } catch (e) { }
        return false;
      } },
    { id: 'event', t: 'Field event', b: 'Something is happening nearby: its goal and timer are on the right. Expeditions with bigger rewards are on the board at any camp: <kbd>L</kbd>.',
      test: function () { return !!st.flags.event; } },
    { id: 'board', t: 'Camp', b: '<kbd>E</kbd> at the forge, fire and hunt board. <kbd>L</kbd> opens the expedition board. Found camps are fast-travel points on the map (<kbd>M</kbd>).',
      test: function (d, p) { var cs = DW.camps || []; for (var i = 0; i < cs.length; i++) if (dist(cs[i], p) < 30) return st.playT > 25; return false; } },
    { id: 'ride', t: 'Your Skiprunner', b: 'Press <kbd>F</kbd> to whistle for it and mount, <kbd>F</kbd> again to get off. <kbd>Space</kbd> jumps while riding.',
      test: function (d) { if (d.hunter && d.hunter.riding) { mark('ride'); return false; } return st.playT > 70; } },
    { id: 'guide', t: 'Field Guide', b: 'Every species you meet is in the Field Guide: <kbd>B</kbd>. Study a monster to reveal its weakness. Your journal and Hunter Rank: <kbd>J</kbd>.',
      test: function () { return st.playT > 120 && (store.seen.herd || store.seen.monster); } },
    { id: 'map', t: 'The map', b: '<kbd>M</kbd> opens the full map. Click a camp you have found to fast travel there.',
      test: function () { return st.playT > 170; } },
    { id: 'photo', t: 'Photo mode', b: '<kbd>V</kbd> freezes the world: drag to orbit, <kbd>Enter</kbd> takes a picture, <kbd>1</kbd>-<kbd>4</kbd> filters, <kbd>Esc</kbd> leaves. <kbd>Alt</kbd>+<kbd>M</kbd> hunts with friends.',
      test: function () { return st.playT > 260; } }
  ];
  var BY = {}; HINTS.forEach(function (h) { BY[h.id] = h; });

  function mark(id) { if (!store.seen[id]) { store.seen[id] = Date.now(); save(); } }
  function dom() {
    if (st.el) return st.el;
    if (!document.body) return null;
    var el = document.createElement('div'); el.id = 'dw-tut'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
    el.innerHTML = '<small>field note</small><b class="t"></b><p></p><i class="bar"></i>';
    document.body.appendChild(el); st.el = el; return el;
  }
  function show(id) {
    var h = BY[id], el = dom(); if (!h || !el) return false;
    el.querySelector('.t').textContent = h.t; el.querySelector('p').innerHTML = h.b;
    var ms = Math.max(SHOW_MS, h.b.replace(/<[^>]*>/g, '').length * 70);
    el.style.setProperty('--dwtut-ms', (ms / 1000) + 's');
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    st.cur = id; st.curT = st.curAll = ms / 1000; mark(id);
    return true;
  }
  function hide() { if (st.el) st.el.classList.remove('on'); st.cur = null; st.gapT = GAP; }

  /* can a card be on screen right now? */
  function quiet(d) {
    var c = d.ctx; if (!c || c.paused || c.uiMode) return false;
    if (document.hidden || document.body.classList.contains('dwc-nohud')) return false;
    var help = document.getElementById('dw-help'); if (help && help.classList.contains('on')) return false;
    if (document.querySelector('#kit-pause.on')) return false;
    return true;
  }
  function combat() { try { return typeof DW.inCombat === 'function' ? !!DW.inCombat() : false; } catch (e) { return false; } }

  function tick() {
    try {
      var d = D(); if (!d || !d.hunter || !d.ctx) return;
      var tn = performance.now(), dt = Math.min(2, Math.max(0, (tn - (st.last || tn)) / 1000)); st.last = tn;   // real time: the 500 ms timer stretches when frames are slow
      var q = quiet(d), fight = q && combat();
      if (q && !fight) st.playT += dt;
      if (st.cur) {
        if (!q || fight) {   // a fight or a menu wipes the card at once; one cut off in its first 4 s comes back later
          if (st.curAll - st.curT < 4 && store.seen[st.cur]) { delete store.seen[st.cur]; save(); }
          hide(); st.gapT = fight ? 8 : 2; return;
        }
        st.curT -= dt; if (st.curT <= 0) hide();
        return;
      }
      if (store.off || !q || fight) return;
      if (st.gapT > 0) { st.gapT -= dt; return; }
      var p = d.hunter.pos; if (!p) return;
      for (var i = 0; i < HINTS.length; i++) {
        var h = HINTS[i]; if (store.seen[h.id]) continue;
        var ok = false; try { ok = !!h.test(d, p); } catch (e) { ok = false; }
        if (ok && !store.seen[h.id]) { show(h.id); return; }
      }
    } catch (e) { }
  }

  /* field events: quests.js reports through DW.quests.on(fn) when present */
  function hookQuests() {
    var Q = DW.quests; if (!Q || typeof Q.on !== 'function') return false;
    try { Q.on(function (n) { if (n === 'event') st.flags.event = true; }); } catch (e) { }   // quests.js emit(name, data): 'event' = a field event began
    return true;
  }
  // fallback: the kit banner for a new field event ("field event" over the title) also counts
  function watchBanner() {
    try {
      var c = document.querySelector('#kit-hud .k-center small'); if (!c || typeof MutationObserver === 'undefined') return false;
      new MutationObserver(function () { if (/field event/i.test(c.textContent || '')) st.flags.event = true; }).observe(c, { childList: true, characterData: true, subtree: true });
      return true;
    } catch (e) { return false; }
  }

  /* the On/Off + Reset control in the How-to-play popup */
  function ctl() {
    var foot = document.querySelector('#dw-help footer'); if (!foot) return false;
    if (foot.querySelector('.dwtut-ctl')) return true;
    var w = document.createElement('div'); w.className = 'dwtut-ctl';
    w.innerHTML = 'Field notes <button class="tg" type="button"></button><button class="rs" type="button" title="Show every field note again">reset</button>';
    foot.appendChild(w);
    var tg = w.querySelector('.tg'), rs = w.querySelector('.rs');
    function sync() { tg.textContent = store.off ? 'off' : 'on'; tg.setAttribute('aria-pressed', store.off ? 'false' : 'true'); }
    tg.onclick = function (e) { e.stopPropagation(); API.on(store.off); sync(); };
    rs.onclick = function (e) { e.stopPropagation(); API.reset(); rs.textContent = 'reset ✓'; setTimeout(function () { rs.textContent = 'reset'; }, 1400); sync(); };
    sync(); return true;
  }

  var API = DW.tutorial = {
    hints: HINTS.map(function (h) { return h.id; }), seen: store.seen,
    on: function (v) { store.off = v === false; if (store.off && st.cur) hide(); save(); return !store.off; },
    reset: function () { store.seen = API.seen = {}; store.off = false; st.playT = 0; st.flags = {}; if (st.cur) hide(); st.gapT = 3; save(); return true; },
    show: function (id) { if (!BY[id]) return 'unknown hint: ' + id + ' (try ' + API.hints.join(', ') + ')'; if (st.cur) hide(); return show(id); },
    hide: hide, _tick: function () { return tick(); },
    state: function () { return { off: store.off, cur: st.cur, playT: +st.playT.toFixed(1), gap: +st.gapT.toFixed(1), seen: Object.keys(store.seen) }; }
  };

  var tries = 0, done = { q: false, b: false, c: false }, iv = setInterval(function () {
    var d = D(); tries++;
    if (d && d.ctx) {
      d.tutorial = API;
      if (!done.q) done.q = hookQuests();
      if (!done.b) done.b = watchBanner();
      if (!done.c) done.c = ctl();
      if ((done.q || tries > 40) && done.b && done.c) clearInterval(iv);
    }
    if (tries > 240) clearInterval(iv);
  }, 500);
  setInterval(tick, POLL);
})();
