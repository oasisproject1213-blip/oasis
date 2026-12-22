/* =====================================================================================
   DIGITAL WILDS · universe: plugs the Wilds into the shared OASIS universe (os/universe).

   - A standing gate beside Lowfire Camp, so the hunter can walk to and from the other worlds.
     Arriving through another world's gate puts the hunter next to it.
   - Live events in the shared simulation change the Wilds while they run: "The great crossing"
     starts a stampede and makes the predators bolder, "Something is hunting the hunters" brings
     a tempest and wakes the monsters, "The glass forest flowers" calms the weather, a fallen
     piece of sky is reported in the steppe.
   - Boons carried from other worlds: harder hits (might), less damage taken (guard).
   - Deeds the hunts don't already report through K.oc.earn: a Hearthbond, an apex waking.

   An add-on like the others: reads DWDBG, wraps callbacks, feature-detects, never throws.
   Remove its <script> tag and the world still runs on its own.
   ===================================================================================== */
(function () {
  'use strict';
  var DW = window.DW = window.DW || {};
  var tries = 0;
  function U() { return window.OASIS && OASIS.universe; }
  function toast(t, k) { try { if (DW.toast) DW.toast(t, k || 'note', 6000); else if (window.DWDBG && DWDBG.ctx) DWDBG.ctx.hud.toast(t); } catch (e) { } }

  function boot() {
    var D = window.DWDBG;
    if (!D || !D.hunter || !D.eco) { if (++tries < 200) setTimeout(boot, 150); return; }
    var u = U(); if (!u) return;
    var hunter = D.hunter, eco = D.eco, API = { started: {}, gate: null };
    DW.universe = API;

    try { u.playerPos = function () { return hunter.pos; }; } catch (e) { }

    /* the standing gate: a few metres off Lowfire Camp, on open ground, facing the camp */
    try {
      var c = DW.CAMP || { x: -180, z: 160 }, gx = c.x + 14, gz = c.z + 10;
      if (DW.findLand) { var f = DW.findLand(gx, gz, null, 30); if (f) { gx = f.x; gz = f.z; } }
      var gy = DW.ground ? DW.ground(gx, gz) : 0, yaw = Math.atan2(c.x - gx, c.z - gz);
      if (u.gate) API.gate = u.gate({ x: gx, y: gy, z: gz, yaw: yaw });
      API.gatePos = { x: gx, z: gz };
      // walked in through another world's gate: arrive beside our own gate, not at the default spawn
      if (u.arrivedFrom && u.arrivedFrom !== 'opening' && hunter.revive) {
        setTimeout(function () { try { hunter.revive(gx - Math.sin(yaw) * 4, gz - Math.cos(yaw) * 4); if (D.land && D.land.prime) D.land.prime(hunter.pos); } catch (e) { } }, 400);
      }
    } catch (e) { }

    /* boons from the other worlds */
    try {
      var b0 = hunter.damageMul;
      if (b0) hunter.damageMul = function () { var b = boons(); return b0.call(hunter) * (1 + (b.might || 0)); };
      var h0 = hunter.hurt;
      if (h0) hunter.hurt = function (dmg, from, power) { var b = boons(); return h0.call(hunter, dmg * (1 - (b.guard || 0)), from, power); };
    } catch (e) { }
    var bT = -1e9, bC = {};
    function boons() { var now = performance.now(); if (now - bT > 5000) { bT = now; try { bC = u.boons ? u.boons() || {} : {}; } catch (e) { bC = {}; } } return bC; }

    /* deeds the hunts don't already report */
    try {
      var ev0 = eco.onEvent;
      eco.onEvent = function (n, a, d) {
        if (ev0) ev0.apply(this, arguments);
        try {
          if (n === 'tamed' && a && a.sp && u.deed) u.deed('hearthbond-' + a.sp.id, 'Earned the trust of a wild ' + a.sp.name, { weight: 2, peace: 2, wonder: 1 });
          if (n === 'apex' && a && a.sp && u.deed) u.deed('apex-' + a.sp.id, 'An apex ' + a.sp.name + ' woke in the Wilds', { weight: 3, vigor: -1, wonder: 1 });
        } catch (e) { }
      };
    } catch (e) { }

    /* live events: react once when each one starts */
    function react(tags, mods, evs) {
      var W = DW.weather, q = window.DWDBG && DWDBG.quests;
      if (tags.migration && !API.started.migration) {
        API.started.migration = 1; toast('<b>The great crossing</b> has begun. The herds are on the move, and the hunters follow them', 'warn');
        try { if (q && q.force) q.force('stampede'); } catch (e) { }
      }
      if (tags.apex && !API.started.apex) {
        API.started.apex = 1; toast('<b>Something is hunting the hunters.</b> A storm is gathering over the steppe', 'warn');
        try { if (W && W.set) W.set('TEMPEST'); } catch (e) { }
        try { eco.monsters.forEach(function (m) { if (m.alive && m.dormant) m.dormant = false; }); } catch (e) { }
      }
      if (tags.bloom && !API.started.bloom) {
        API.started.bloom = 1; toast('<b>The glass forest is flowering.</b> Listen for it ringing in the Glasswood', 'good');
        try { if (W && W.set) W.set('BLOOM'); } catch (e) { }
      }
      if (tags.ruins && !API.started.ruins) { API.started.ruins = 1; toast('<b>A piece of sky has landed</b> in the steppe. It still floats above the grass', 'good'); }
      ['migration', 'apex', 'bloom', 'ruins'].forEach(function (k) { if (!tags[k]) delete API.started[k]; });
      API.mods = mods;
    }
    function poll() {
      try { var m = u.mods ? u.mods('digital-wilds') : null; if (m) react(m.tags || {}, m, m.events || []); } catch (e) { }
    }
    setTimeout(poll, 4000); setInterval(poll, 20000);
    try { if (OASIS.on) OASIS.on('universe', function (e) { if (e && (e.type === 'event-start' || e.type === 'event-end')) setTimeout(poll, 50); }); } catch (e) { }

    /* the ecosystem reads these: bolder predators and a busier map while the world is in danger */
    API.danger = function () { return API.mods && API.mods.danger || 1; };
    if (D) D.universe = API;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 200); }); else setTimeout(boot, 200);
})();
