/* =====================================================================================
   O-ACCOUNT ONLINE · signs the current O-Account in to the OASIS server
   This is the same O-Account as os/js/account.js, not a second system: that file keeps the
   profile, wallet and saves on this computer, and this one links it to an online identity
   (same @handle, plus a password) for anything that involves other people. Huddle needs it.
   - The local account id never changes; the server id is stored next to it as a link.
   - The local PIN is only a screen lock. While it is locked, no online session is used.
   - The password is sent once to the server over HTTPS and never stored here. The session
     lives in this browser under the account's own storage prefix, so deleting or switching
     the O-Account takes the session with it.
   Load order: core.js -> account.js -> cloud-config.js -> account-cloud.js
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  if (!OASIS || !OASIS.account) return;
  var A = OASIS.account, DOMAIN = '@o-account.invalid';
  var here = (document.currentScript && document.currentScript.src || '').replace(/os\/js\/account-cloud\.js.*$/, '');
  var conf = window.OASIS_CLOUD || {}, client = null, clientFor = null, listeners = [], libP = null;
  var WHY = {
    handle_taken: 'That name is taken. Try another.', bad_handle: 'Use 3 to 16 lowercase letters, numbers or _.',
    password_short: 'Use at least 8 characters.', password_long: 'That password is too long.', password_weak: 'That password is too easy to guess. Try a few unrelated words.',
    wrong_password: 'That name and password don’t match.', bad_recovery: 'That name and recovery code don’t match.',
    slow_down: 'Too many tries. Wait a few minutes, then try again.', offline: 'You’re offline. Check your internet connection and try again.',
    not_configured: 'Huddle’s server isn’t switched on yet.', locked: 'Unlock your O-Account with its PIN first.', server: 'The OASIS server had a problem. Try again in a moment.'
  };
  function fail(code) { var e = new Error(WHY[code] || WHY.server); e.code = code; return e; }
  function emit(t) { listeners.slice().forEach(function (f) { try { f(t); } catch (e) { console.error(e); } }); }

  function key(id, k) { return 'oasis.u.' + id + '.cloud.' + k; }
  function read(k) { var c = A.current(); if (c.guest) return null; try { return JSON.parse(localStorage.getItem(key(c.id, k))); } catch (e) { return null; } }
  function write(id, k, v) { try { if (v == null) localStorage.removeItem(key(id, k)); else localStorage.setItem(key(id, k), JSON.stringify(v)); } catch (e) {} }

  function lib() {
    if (window.supabase) return Promise.resolve(window.supabase);
    return libP = libP || new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = here + 'apps/huddle/vendor/supabase.js';
      s.onload = function () { res(window.supabase); }; s.onerror = function () { libP = null; rej(fail('server')); }; document.head.appendChild(s);
    });
  }
  /* one browser tab refreshes the session at a time; pages opened from a file have no lock manager, so run directly */
  function lock(name, wait, fn) {
    if (!(navigator.locks && navigator.locks.request)) return fn();
    var ran = false;
    return navigator.locks.request(name, function () { ran = true; return fn(); }).catch(function (e) { if (ran) throw e; return fn(); });
  }
  function make(id) {
    if (client && clientFor === id) return client;
    if (client) try { client.realtime.disconnect(); client.auth.stopAutoRefresh(); } catch (e) {}
    clientFor = id;
    client = window.supabase.createClient(conf.url, conf.key, {
      auth: {
        storageKey: 'session', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, lock: lock,
        storage: { getItem: function (k) { try { return localStorage.getItem(key(id, k)); } catch (e) { return null; } }, setItem: function (k, v) { try { localStorage.setItem(key(id, k), v); } catch (e) {} }, removeItem: function (k) { try { localStorage.removeItem(key(id, k)); } catch (e) {} } }
      },
      realtime: { params: { eventsPerSecond: 20 } }
    });
    client.auth.onAuthStateChange(function (ev) { if (ev === 'SIGNED_OUT' && clientFor === id) setTimeout(function () { emit('signed-out'); }, 0); });
    return client;
  }
  function ask(body) {
    if (!cloud.configured()) return Promise.reject(fail('not_configured'));
    return fetch(conf.url + '/functions/v1/o-account', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: conf.key }, body: JSON.stringify(body) })
      .catch(function () { throw fail('offline'); })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw fail(j.error || 'server'); return j; }); });
  }

  /* which O-Account on this computer should hold the online name? */
  function home(handle, profile) {
    var cur = A.current(), link = read('link');
    if (!cur.guest) {
      if (link && link.handle !== handle) throw Object.assign(new Error('This O-Account is @' + link.handle + ' online. Switch O-Account on the home screen to use @' + handle + '.'), { code: 'other_account' });
      return cur.id;
    }
    var same = A.list().filter(function (a) { return a.handle === handle; })[0];
    if (same) { if (!A.switchTo(same.id)) throw Object.assign(new Error('@' + handle + ' is already on this computer behind a PIN. Switch to it on the home screen first.'), { code: 'other_account' }); return same.id; }
    var made = A.create({ handle: handle, name: profile.name || handle, hue: profile.hue || 0, adoptGuest: !!profile.adopt });
    if (typeof made === 'string') throw new Error(made);
    return made.id;
  }
  function enter(handle, password, profile) {
    return lib().then(function () {
      var probe = window.supabase.createClient(conf.url, conf.key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'probe' + Date.now() } });
      return probe.auth.signInWithPassword({ email: handle + DOMAIN, password: password });
    }).then(function (r) {
      if (r.error) throw fail(r.error.status === 429 ? 'slow_down' : r.error.status >= 400 && r.error.status < 500 ? 'wrong_password' : navigator.onLine ? 'server' : 'offline');
      var was = A.current().id, id = home(handle, Object.assign({ name: r.data.user.user_metadata.name, hue: r.data.user.user_metadata.hue }, profile || {}));
      write(id, 'link', { uid: r.data.user.id, handle: handle });
      return make(id).auth.setSession({ access_token: r.data.session.access_token, refresh_token: r.data.session.refresh_token }).then(function (s) {
        if (s.error) throw fail('server');
        emit('signed-in'); return { session: s.data.session, switched: was !== id };
      });
    });
  }

  /* remove Huddle's saved copy of someone's chats from this computer (same stores as apps/huddle/data.js) */
  function forget(uid) {
    return new Promise(function (done) {
      setTimeout(done, 3000);
      try {
        var names = ['kv', 'outbox', 'blobs'], q = indexedDB.open('oasis-huddle-online', 1);
        q.onupgradeneeded = function () { names.forEach(function (n) { q.result.createObjectStore(n); }); };
        q.onerror = q.onblocked = function () { done(); };
        q.onsuccess = function () { var t = q.result.transaction(names, 'readwrite'); names.forEach(function (n) { t.objectStore(n).delete(IDBKeyRange.bound(uid + ':', uid + ':\uffff')); }); t.oncomplete = t.onerror = t.onabort = function () { q.result.close(); done(); }; };
      } catch (e) { done(); }
    });
  }

  var cloud = OASIS.cloud = {
    WHY: WHY, on: function (f) { listeners.push(f); },
    configured: function () { return !!(conf.url && conf.key); },
    url: function () { return conf.url; }, key: function () { return conf.key; },
    link: function () { return read('link'); },
    client: function () { return client; },
    /* resolves to the live session, or null when this O-Account still has to sign in */
    start: function () {
      if (!cloud.configured()) return Promise.reject(fail('not_configured'));
      if (A.locked()) return Promise.reject(fail('locked'));
      if (A.isGuest() || !read('link')) return Promise.resolve(null);
      var id = A.current().id;
      return lib().then(function () { return make(id).auth.getSession(); }).then(function (r) { return (r.data && r.data.session) || null; });
    },
    nameFree: function (handle) { return ask({ action: 'free', handle: handle }).then(function (r) { return r.free; }); },
    /* -> { recovery, switched }. The recovery code is shown once and only its fingerprint is kept online */
    signUp: function (o) {
      return ask({ action: 'signup', handle: o.handle, password: o.password, name: o.name, hue: o.hue })
        .then(function (r) { return enter(o.handle, o.password, o).then(function (s) { return { recovery: r.recovery, switched: s.switched }; }, function (e) { e.recovery = r.recovery; throw e; }); });
    },
    signIn: function (o) { return cloud.configured() ? enter(o.handle, o.password, o) : Promise.reject(fail('not_configured')); },
    recover: function (o) { return ask({ action: 'recover', handle: o.handle, code: o.code, password: o.password }).then(function (r) { return enter(o.handle, o.password, o).then(function (s) { return { recovery: r.recovery, switched: s.switched }; }); }); },
    newCode: function (password) { return ask({ action: 'newcode', handle: (read('link') || {}).handle, password: password }).then(function (r) { return r.recovery; }); },
    changePassword: function (oldPw, newPw) {
      var h = (read('link') || {}).handle;
      return ask({ action: 'newcode', handle: h, password: oldPw }).then(function (r) { return ask({ action: 'recover', handle: h, code: r.recovery, password: newPw }); })
        .then(function (r) { return enter(h, newPw).then(function () { return r.recovery; }); });
    },
    /* everywhere: also ends the sessions on your other computers */
    signOut: function (everywhere) {
      var id = client ? clientFor : A.current().id, link = read('link');
      var ready = client || !read('session') ? Promise.resolve() : Promise.race([cloud.start(), new Promise(function (r) { setTimeout(r, 2500); })]).catch(function () {});
      return ready.then(function () { return client ? client.auth.signOut({ scope: everywhere ? 'global' : 'local' }) : null; }).catch(function () {})
        .then(function () { write(id, 'session', null); return link ? forget(link.uid) : null; });
    },
    deleteOnline: function (password) {
      var id = A.current().id;
      return ask({ action: 'delete', handle: (read('link') || {}).handle, password: password }).then(function () { write(id, 'link', null); write(id, 'session', null); emit('signed-out'); });
    }
  };
})(window.OASIS);
