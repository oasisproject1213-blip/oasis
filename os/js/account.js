/* =====================================================================================
   O-ACCOUNT  ·  one identity for the whole of OASIS
   - Each O-Account has a handle (@name), display name, avatar colour and an optional PIN.
   - Every O-Account has its OWN wallet (OASIS Credits) and its OWN world saves. Worlds never
     touch raw storage keys: they call OASIS.account.store('my-world').get/set, which is scoped
     to whoever is signed in.
   - The "guest" profile always exists and uses the original (pre-account) storage keys, so
     nothing from before O-Accounts is lost. Creating your first O-Account can adopt it.
   LOCAL FOR NOW: O-Accounts live in this browser on this computer. The PIN is a profile lock
   for people sharing a PC, not online security. When the OASIS server arrives (roadmap v0.3)
   accounts sync online and the server becomes the only thing that can change balances.
   Load order on every page: core.js -> account.js -> wallet.js
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var KEY = 'accounts.v1';
  var HUES = ['#ff6ad5', '#ffd36e', '#7dffb2', '#6fd6ff', '#9a7dff', '#ff8a5c', '#5cffe9', '#e8f0ff'];
  var GUEST = { id: 'guest', handle: 'guest', name: 'Guest', hue: 7, created: 0, pin: null, guest: true };

  function load() {
    var a = OASIS.store.get(KEY, null);
    if (!a || !Array.isArray(a.list)) a = { list: [], current: 'guest', declined: false };
    return a;
  }
  var A = load();
  function save() { OASIS.store.set(KEY, A); }

  /* small non-cryptographic hash (FNV-1a, salted per account). Enough for a local profile lock. */
  function hashPin(pin, salt) {
    var s = salt + ':' + pin, h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    for (var k = 0; k < 2000; k++) { h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; h ^= h >>> 15; }
    return h.toString(36);
  }
  function find(id) { if (id === 'guest') return GUEST; return A.list.find(function (x) { return x.id === id; }) || null; }

  /* which account is active in THIS tab: sessionStorage remembers an unlock until the tab closes */
  function sessionUnlocked(id) { try { return sessionStorage.getItem('oasis.unlocked') === id; } catch (e) { return false; } }
  function markUnlocked(id) { try { sessionStorage.setItem('oasis.unlocked', id); } catch (e) {} }

  var acc = OASIS.account = {
    HUES: HUES,
    current: function () { return find(A.current) || GUEST; },
    list: function () { return A.list.slice(); },
    isGuest: function () { return acc.current().id === 'guest'; },
    /* does the active account still need its PIN typed in this tab? */
    locked: function () { var c = acc.current(); return !!(c.pin && !sessionUnlocked(c.id)); },
    declined: function () { return !!A.declined; },
    decline: function () { A.declined = true; save(); },

    /* storage key scoped to the signed-in account. Guest keeps the original keys. */
    key: function (k) { var c = acc.current(); return c.id === 'guest' ? k : 'u.' + c.id + '.' + k; },
    /* per-world save slot: OASIS.account.store('neon-city').get('npcMemory', {}) */
    store: function (worldId) {
      var pre = 'save.' + worldId + '.';
      return {
        get: function (k, d) { return OASIS.store.get(acc.key(pre + k), d); },
        set: function (k, v) { return OASIS.store.set(acc.key(pre + k), v); },
        remove: function (k) { OASIS.store.remove(acc.key(pre + k)); }
      };
    },

    validHandle: function (h) { return /^[a-z0-9_]{3,16}$/.test(h || ''); },
    handleTaken: function (h) { return h === 'guest' || A.list.some(function (x) { return x.handle === h; }); },

    /* create an O-Account. opts: {handle, name, hue, pin, adoptGuest} -> account or error string */
    create: function (o) {
      var handle = String(o.handle || '').toLowerCase().trim();
      if (!acc.validHandle(handle)) return '3 to 16 letters, numbers or _';
      if (acc.handleTaken(handle)) return '@' + handle + ' is already on this computer';
      var name = String(o.name || handle).trim().slice(0, 20) || handle;
      if (o.pin && !/^\d{4,6}$/.test(o.pin)) return 'PIN must be 4 to 6 digits';
      var id = 'oa' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      var a = { id: id, handle: handle, name: name, hue: (o.hue | 0) % HUES.length, created: Date.now(), pin: o.pin ? hashPin(o.pin, id) : null };
      A.list.push(a);
      if (o.adoptGuest) adopt(id);
      A.current = id; A.declined = true; save(); markUnlocked(id);
      OASIS.emit('account', { type: 'created', account: a });
      return a;
    },
    update: function (patch) {
      var c = acc.current(); if (c.guest) return false;
      if (patch.name != null) c.name = String(patch.name).trim().slice(0, 20) || c.handle;
      if (patch.hue != null) c.hue = patch.hue % HUES.length;
      if (patch.pin !== undefined) c.pin = patch.pin ? hashPin(patch.pin, c.id) : null;
      save(); OASIS.emit('account', { type: 'updated', account: c }); return true;
    },
    checkPin: function (id, pin) { var a = find(id); return !!a && (!a.pin || a.pin === hashPin(pin, a.id)); },
    /* switch account. Returns false if the PIN is wrong. The page reloads so every system
       (wallet, saves, settings) picks up the new owner cleanly. */
    switchTo: function (id, pin) {
      var a = find(id); if (!a) return false;
      if (a.pin && !sessionUnlocked(a.id) && a.pin !== hashPin(pin || '', a.id)) return false;
      A.current = id; save(); markUnlocked(id);
      return true;
    },
    unlock: function (pin) { var c = acc.current(); if (!c.pin || c.pin === hashPin(pin || '', c.id)) { markUnlocked(c.id); return true; } return false; },
    signOut: function () { try { sessionStorage.removeItem('oasis.unlocked'); } catch (e) {} A.current = 'guest'; save(); },
    remove: function (id) {
      if (id === 'guest') return false;
      var pre = 'oasis.u.' + id + '.';
      try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(pre) === 0) localStorage.removeItem(k); }); } catch (e) {}
      A.list = A.list.filter(function (x) { return x.id !== id; });
      if (A.current === id) A.current = 'guest';
      save(); return true;
    },
    color: function (a) { return HUES[((a || acc.current()).hue || 0) % HUES.length]; },
    initial: function (a) { return ((a || acc.current()).name || '?').charAt(0).toUpperCase(); }
  };

  /* move the guest's wallet and saves into a new account (first O-Account only) */
  function adopt(id) {
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (k.indexOf('oasis.') !== 0) return;
        var rest = k.slice(6);
        if (rest === 'wallet.v1' || rest.indexOf('save.') === 0 || rest.indexOf('neon.') === 0) {
          localStorage.setItem('oasis.u.' + id + '.' + rest, localStorage.getItem(k));
          localStorage.removeItem(k);
        }
      });
    } catch (e) {}
  }

  /* keep other open tabs in step */
  window.addEventListener('storage', function (e) { if (e.key === 'oasis.' + KEY) A = load(); });
})(window.OASIS);
