/* =====================================================================================
   OASIS SAVE SLOTS  ·  versioned save slots, autosave and migrations on top of K.save
   (K.save is the per-O-Account key/value store every world already gets from K.start).
   Plain script, no npm, no modules. Load after kit.js.

     var saves = OASIS.Kit.Saves({ version: 3, slots: 3, migrate: {
       2: function (d) { d.gold = d.coins || 0; delete d.coins; return d; },   // v1 -> v2
       3: function (d) { d.quests = d.quests || {}; return d; }                // v2 -> v3
     }});
     var data = saves.load(0) || newGame();      // migrated up to `version` automatically
     saves.save(0, data, { label: 'Hearthmoor · Lv 7' });
     saves.autosave(function () { return state; }, { slot: 0, every: 60 });   // also saves on tab hide / close
     saves.list()  -> [{ slot, label, at, version, empty }]
     saves.remove(1); saves.exportText(0); saves.importText(0, text);

   Works before K.start too (falls back to OASIS.store under save.<worldId>.*). Never throws.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var K = OASIS.Kit;
  if (!K) { console.warn('[saves] load kit.js first'); return; }

  K.Saves = function (o) {
    o = o || {};
    var VERSION = o.version || 1, SLOTS = o.slots || 3, migrate = o.migrate || {};
    function store() {
      if (K.save && K.save.get) return K.save;
      var id = o.world || (K.world && K.world.id) || 'oasis';
      return { get: function (k, d) { return OASIS.store.get('save.' + id + '.' + k, d); }, set: function (k, v) { OASIS.store.set('save.' + id + '.' + k, v); } };
    }
    function key(slot) { return 'slot.' + (slot | 0); }
    function clone(v) { try { return JSON.parse(JSON.stringify(v)); } catch (e) { return null; } }
    function up(rec) {
      var v = rec.version || 1, d = rec.data;
      while (v < VERSION) { v++; if (migrate[v]) { try { d = migrate[v](d) || d; } catch (e) { console.error('[saves] migration to v' + v + ' failed', e); return null; } } }
      return d;
    }
    var api = {
      version: VERSION,
      load: function (slot) {
        var rec = store().get(key(slot || 0), null);
        if (!rec || rec.data == null) return null;
        if ((rec.version || 1) > VERSION) { console.warn('[saves] slot ' + slot + ' is from a newer build (v' + rec.version + ')'); return clone(rec.data); }
        return up(rec);
      },
      save: function (slot, data, meta) {
        var copy = clone(data); if (copy == null) return false;
        store().set(key(slot || 0), { version: VERSION, at: Date.now(), label: (meta && meta.label) || '', data: copy });
        if (OASIS.emit) OASIS.emit('saved', { world: K.world && K.world.id, slot: slot || 0 });
        return true;
      },
      remove: function (slot) { store().set(key(slot || 0), null); },
      list: function () {
        var out = [];
        for (var s = 0; s < SLOTS; s++) { var r = store().get(key(s), null); out.push(r && r.data != null ? { slot: s, label: r.label, at: r.at, version: r.version || 1, empty: false } : { slot: s, empty: true }); }
        return out;
      },
      latest: function () { var best = null; api.list().forEach(function (r) { if (!r.empty && (!best || r.at > best.at)) best = r; }); return best; },
      exportText: function (slot) { var r = store().get(key(slot || 0), null); return r ? btoa(unescape(encodeURIComponent(JSON.stringify(r)))) : ''; },
      importText: function (slot, text) {
        try { var r = JSON.parse(decodeURIComponent(escape(atob(String(text).trim())))); if (!r || r.data == null) return false; store().set(key(slot || 0), r); return true; } catch (e) { return false; }
      },
      autosave: function (getState, a) {
        a = a || {}; var slot = a.slot || 0, every = (a.every || 60) * 1000, last = 0;
        function now(force) { var t = Date.now(); if (!force && t - last < 2000) return; last = t; var st = getState(); if (st != null) api.save(slot, st, { label: a.label ? a.label(st) : '' }); }
        var timer = setInterval(function () { now(false); }, every);
        document.addEventListener('visibilitychange', function () { if (document.hidden) now(true); });
        window.addEventListener('pagehide', function () { now(true); });
        return { now: function () { now(true); }, stop: function () { clearInterval(timer); } };
      }
    };
    return api;
  };
})(window.OASIS);
