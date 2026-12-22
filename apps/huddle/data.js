/* =====================================================================================
   HUDDLE DATA · everything Huddle knows, kept in step with the server
   - The server is the truth. This file keeps a copy per O-Account in IndexedDB so Huddle opens
     at once and stays readable offline.
   - Every message you send goes into an OUTBOX first and leaves it only when the server has
     confirmed it. Messages carry an id made here, so retrying can never send one twice.
     Closing the browser or losing the connection mid-upload loses nothing.
   - New things arrive over one private realtime channel. After every reconnect (and whenever
     the window wakes up) a catch-up asks the server for what changed, so a missed event heals
     itself. If the network blocks live connections, Huddle checks for news every few seconds.
   ===================================================================================== */
(function (global) {
  'use strict';
  var H = global.HUDDLE = global.HUDDLE || {}, OASIS = global.OASIS, cloud = OASIS.cloud;
  var E = new H.Emitter(), MAX = 25 * 1024 * 1024, PART = 6 * 1024 * 1024;
  var BAD = /\.(exe|bat|cmd|com|msi|msix|appx|scr|pif|cpl|ps1|psm1|vbs|vbe|js|jse|mjs|wsf|wsh|hta|jar|lnk|url|reg|inf|dll|sys|drv|apk|app|dmg|pkg|deb|rpm|sh|html?|xhtml|svg|chm|iso|img|vhdx?|xll|scf|library-ms|application|gadget)[ .]*$/i;
  var WHY = {
    not_friends: 'You can only message friends.', not_allowed: 'You no longer have access to this chat.', slow_down: 'You’re going very fast. Try again in a moment.', too_long: 'That message is too long.',
    file_type: 'Programs and scripts can’t be sent in Huddle, to keep everyone safe.', file_missing: 'The file didn’t arrive. Try sending it again.', bad_message: 'That couldn’t be sent.',
    no_such_person: 'No one has that O-Account name. Check the spelling.', that_is_you: 'That’s you!', you_blocked_them: 'You blocked them. Unblock them in Settings first.', not_accepting: 'They aren’t accepting friend requests right now.',
    no_request: 'That request is no longer there.', group_size: 'A group can have 2 to 50 people.', group_name: 'Give the group a name.', invite_expired: 'This invite has expired.',
    too_big: 'Files can be up to 25 MB.', empty: 'That file is empty.', upload: 'The upload was refused.', net: 'No connection.', server: 'The server had a problem.'
  };
  var S = { me: null, friends: {}, blocked: {}, convs: {}, people: {}, outbox: [], conn: 'off', ready: false, skew: 0 };
  var sb = null, chan = null, ns = '', cursor = null, viewing = null, alive = false;
  function uuid() { return crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, function (c) { return (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16); }); }
  function now() { return Date.now() + S.skew; }
  function err(code, net) { var e = new Error(WHY[code] || WHY.server); e.code = code; e.net = !!net; return e; }

  /* ---------------------------------------------------------------- local copy (IndexedDB) */
  var dbp = null;
  function db() {
    return dbp = dbp || new Promise(function (res) {
      try {
        var r = indexedDB.open('oasis-huddle-online', 1);
        r.onupgradeneeded = function () { ['kv', 'outbox', 'blobs'].forEach(function (s) { r.result.createObjectStore(s); }); };
        r.onsuccess = function () { res(r.result); }; r.onerror = function () { res(null); }; r.onblocked = function () { res(null); };
      } catch (e) { res(null); }
    });
  }
  function idb(store, mode, fn) {
    return db().then(function (d) {
      if (!d) return null;
      return new Promise(function (res) { try { var t = d.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = function () { res(q && q.result); }; t.onerror = t.onabort = function () { res(null); }; } catch (e) { res(null); } });
    });
  }
  var put = function (s, k, v) { return idb(s, 'readwrite', function (o) { return o.put(v, ns + k); }); };
  var get = function (s, k) { return idb(s, 'readonly', function (o) { return o.get(ns + k); }); };
  var del = function (s, k) { return idb(s, 'readwrite', function (o) { return o.delete(ns + k); }); };
  var range = function () { return IDBKeyRange.bound(ns, ns + '\uffff'); };
  function wipe() { return Promise.all(['kv', 'outbox', 'blobs'].map(function (s) { return idb(s, 'readwrite', function (o) { return o.delete(range()); }); })); }
  var saveT = 0;
  function save() { clearTimeout(saveT); saveT = setTimeout(saveNow, 600); }
  function saveNow() {
    if (!ns || !S.me) return;
    var convs = {}; Object.keys(S.convs).forEach(function (id) { var c = S.convs[id]; convs[id] = Object.assign({}, c, { msgs: c.msgs.slice(-80), more: c.more || c.msgs.length > 80 }); });
    put('kv', 'state', { v: 1, me: S.me, friends: S.friends, blocked: S.blocked, convs: convs, people: S.people, cursor: cursor });
  }

  /* ---------------------------------------------------------------- talking to the server */
  function call(fn, args, again) {
    if (!sb) return Promise.reject(err('net', true));
    return sb.rpc(fn, args || {}).then(function (r) {
      if (!r.error) return r.data;
      var m = r.error.message || '', st = r.status;
      if (/not_signed_in/.test(m)) { ended(); throw err('not_allowed'); }
      if (st === 401) {
        if (again) { ended(); throw err('not_allowed'); }
        return sb.auth.refreshSession().then(function (x) { if (x.error && x.error.status >= 400 && x.error.status < 500) { ended(); throw err('not_allowed'); } if (x.error) throw err('net', true); return call(fn, args, true); });
      }
      if (!st || st >= 500 || st === 429 || st === 408) throw err(st ? 'server' : 'net', true);
      throw err(/^[a-z_]+$/.test(m) ? m : 'server');
    });
  }
  var endedOnce = false;
  function ended() { if (endedOnce) return; endedOnce = true; stop(); E.emit('ended'); }

  /* ---------------------------------------------------------------- merging */
  function ts(m) { return m._t || (m._t = Date.parse(m.at)); }
  function order(a, b) { return ts(a) - ts(b) || (a.at < b.at ? -1 : a.at > b.at ? 1 : 0); }
  function learn(p) { if (p && p.id) S.people[p.id] = { id: p.id, handle: p.handle, name: p.name, hue: p.hue }; }
  function setConv(c) {
    var old = S.convs[c.id]; c.members = c.members || []; c.members.forEach(learn);
    c.msgs = old ? old.msgs : []; c.more = old ? old.more : true; c.fresh = old ? old.fresh : false; c.draft = old ? old.draft : '';
    if (old && old.last && c.last && order(old.last, c.last) > 0) c.last = old.last;
    S.convs[c.id] = c; return c;
  }
  /* put one message where it belongs. Returns 'new', 'changed' or '' */
  function merge(m, live) {
    var c = S.convs[m.c]; if (!c) return ''; learn(m.who);
    var i = c.msgs.length - 1; while (i >= 0 && c.msgs[i].id !== m.id) i--;
    if (i >= 0) { if (Date.parse(c.msgs[i].ch) > Date.parse(m.ch)) return ''; c.msgs[i] = m; if (c.last && c.last.id === m.id) c.last = m; return 'changed'; }
    if (c.msgs.length ? order(m, c.msgs[0]) < 0 : (c.last && order(m, c.last) < 0)) { return ''; }   // older than what is loaded: history will bring it
    c.msgs.push(m); if (c.msgs.length > 1 && order(c.msgs[c.msgs.length - 2], m) > 0) c.msgs.sort(order);
    if (!c.last || order(c.last, m) <= 0) { c.last = m; c.last_at = m.at; }
    return 'new';
  }
  function took(m, live) {                                                   // a message from the server, live or from catch-up
    if (!S.convs[m.c]) { if (live && m.from !== S.me.id && m.kind !== 'sys' && !m.deleted) (firsts[m.c] = firsts[m.c] || []).push(m); refreshConv(m.c); return; }   // the first message of a new chat: announce it once the chat is loaded
    var had = S.outbox.some(function (o) { return o.id === m.id; });
    if (had) { S.outbox = S.outbox.filter(function (o) { return o.id !== m.id; }); del('outbox', m.id); }
    var c = S.convs[m.c], r = merge(m, live); if (!r) { if (had) E.emit('conv', m.c); return; }
    if (r === 'new' && m.from !== S.me.id && !m.deleted) {
      var seen = viewing === m.c;
      if (m.kind !== 'sys' && live && !seen && !(Date.parse(m.at) <= Date.parse(c.read_at))) c.unread = Math.min(100, (c.unread || 0) + 1);
      if (live) mark(m.c, seen);
      if (live && m.kind !== 'sys') E.emit('incoming', m, c);
    }
    E.emit('message', m, r, had); save();
  }
  var convT = {}, firsts = {};
  function refreshConv(id) {
    clearTimeout(convT[id]);
    convT[id] = setTimeout(function () { call('hud_conv', { p_conv: id }).then(function (c) { var fresh = !S.convs[id]; c = setConv(c); if (fresh && c.last) mark(id, false); E.emit('convs'); E.emit('conv', id); save(); var f = firsts[id]; delete firsts[id]; (f || []).forEach(function (m) { E.emit('incoming', m, c); }); }, function (e) { if (!e.net) { delete firsts[id]; dropConv(id); } }); }, 60);
  }
  function dropConv(id) { if (!S.convs[id]) return; delete S.convs[id]; S.outbox.filter(function (o) { return o.conv === id; }).forEach(function (o) { del('outbox', o.id); }); S.outbox = S.outbox.filter(function (o) { return o.conv !== id; }); E.emit('gone', id); E.emit('convs'); save(); }
  function setFriend(p) {
    learn(p);
    if (p.state === 'none') delete S.friends[p.id]; else S.friends[p.id] = Object.assign(S.friends[p.id] || {}, { id: p.id, state: p.state, since: p.since || new Date(now()).toISOString() }, p.seen !== undefined ? { seen: p.seen } : {});
    save(); E.emit('friends');
  }

  /* ---------------------------------------------------------------- catch-up */
  var syncing = null, syncAgain = false;
  function sync() {
    if (!alive) return Promise.resolve();
    if (syncing) { syncAgain = true; return syncing; }
    syncing = call('hud_start').then(function (s) {
      S.skew = Date.parse(s.now) - Date.now(); S.me = s.me; learn(s.me);
      S.friends = {}; s.friends.forEach(function (f) { learn(f); S.friends[f.id] = { id: f.id, state: f.state, since: f.since, seen: f.seen }; });
      S.blocked = {}; s.blocked.forEach(function (b) { learn(b); S.blocked[b.id] = b; });
      var keep = {}; s.convs.forEach(function (c) { keep[c.id] = 1; });
      Object.keys(S.convs).forEach(function (id) { if (!keep[id]) dropConv(id); });
      var stale = !cursor || Date.parse(s.now) - Date.parse(cursor) > 14 * 864e5;
      if (stale) Object.keys(S.convs).forEach(function (id) { S.convs[id].msgs = []; S.convs[id].more = true; S.convs[id].fresh = false; });
      s.convs.forEach(setConv);
      var first = !S.ready; S.ready = true; endedOnce = false;
      E.emit('start', first);
      if (stale) return s.now;
      // look back one extra minute: a message can be saved slightly out of order when many people write at once
      return changes(new Date(Date.parse(cursor) - 60000).toISOString(), null).then(function () { return s.now; });
    }).then(function (t) {
      cursor = t; save();
      Object.keys(S.convs).forEach(function (id) { var c = S.convs[id]; if (c.last && c.last.from !== S.me.id && c.unread) mark(id, viewing === id); });
      E.emit('synced'); pump();
    }).then(done, function (e) { done(); if (!e.net) console.warn('[huddle] sync', e.code); throw e; });
    function done() { syncing = null; if (syncAgain) { syncAgain = false; setTimeout(function () { sync().catch(function () {}); }, 50); } }
    return syncing;
  }
  function changes(since, after) {
    return call('hud_changes', { p_since: since, p_after: after, p_limit: 200 }).then(function (list) {
      list.forEach(function (m) { took(m, false); });
      if (list.length === 200) return changes(list[199].ch, list[199].id);
    });
  }
  /* load the newest page (first open) or an older page (scrolling up) */
  function history(id, older) {
    var c = S.convs[id]; if (!c) return Promise.resolve(false);
    if (c.loading) return c.loading;
    var before = older && c.msgs.length ? c.msgs[0].at : null;
    c.loading = call('hud_history', { p_conv: id, p_before: before, p_limit: 50 }).then(function (list) {
      c = S.convs[id]; if (!c) return false; c.loading = null; list.reverse();
      list.forEach(function (m) { learn(m.who); });
      var have = {}; list.forEach(function (m) { have[m.id] = 1; });
      if (before) { c.msgs = list.concat(c.msgs.filter(function (m) { return !have[m.id]; })); c.more = list.length === 50; }
      else {
        var oldest = list[0], overlaps = c.msgs.some(function (m) { return have[m.id]; });
        if (!overlaps && c.msgs.length && list.length === 50 && order(c.msgs[c.msgs.length - 1], oldest) < 0) c.msgs = [];     // a gap: start clean
        c.more = c.msgs.length && oldest && order(c.msgs[0], oldest) < 0 ? c.more : list.length === 50;
        c.msgs = c.msgs.filter(function (m) { return !have[m.id]; }).concat(list).sort(order); c.fresh = true;
      }
      if (c.msgs.length) c.last = c.msgs[c.msgs.length - 1];
      save(); return true;
    }, function (e) { if (S.convs[id]) S.convs[id].loading = null; throw e; });
    return c.loading;
  }
  var markT = {};
  function mark(id, read) {
    var c = S.convs[id]; if (!c || !c.last || !S.me) return;
    if (read) { c.unread = 0; c.read_at = c.last.at; }
    var had = markT[id] || {}; clearTimeout(had.t);
    markT[id] = { read: read || had.read, t: setTimeout(function () { var r = markT[id].read, x = S.convs[id]; delete markT[id]; if (x && x.last) call('hud_mark', { p_conv: id, p_msg: x.last.id, p_read: !!r }).catch(function () {}); }, 250) };
    if (read) { E.emit('convs'); save(); }
  }

  /* ---------------------------------------------------------------- live channel */
  var retryT = 0, pollT = 0, beatT = 0, fails = 0;
  function setConn(s) { if (S.conn !== s) { S.conn = s; E.emit('conn', s); } }
  function connect() {
    if (!alive) return; clearTimeout(retryT);
    if (!navigator.onLine) { setConn('offline'); return; }
    if (S.conn !== 'on') setConn('busy');
    var mine; if (chan) { var old = chan; chan = null; sb.removeChannel(old).catch(function () {}); }
    sb.realtime.setAuth().catch(function () {}).then(function () {
      if (!alive || chan) return;
      mine = chan = sb.channel('user:' + S.uid, { config: { private: true } });
      mine.on('broadcast', { event: '*' }, function (e) { if (chan === mine) heard(e.event, e.payload); });
      mine.subscribe(function (st) {
        if (chan !== mine) return;
        if (st === 'SUBSCRIBED') { fails = 0; setConn('on'); sync().catch(later); }
        else { setConn(navigator.onLine ? 'busy' : 'offline'); later(); }
      });
    });
  }
  function later() { clearTimeout(retryT); if (!alive) return; fails++; retryT = setTimeout(connect, Math.min(30000, 800 * Math.pow(1.7, Math.min(fails, 9))) * (0.7 + Math.random() * 0.6)); }
  function here(id) { var f = S.friends[id], was = online(id); if (f) f.seen = new Date(now()).toISOString(); if (f && !was) E.emit('presence'); }   // someone who just wrote is clearly around
  function heard(ev, p) {
    if (!p || !S.me) return;
    switch (ev) {
      case 'msg': here(p.from); took(p, true); break;
      case 'upd': took(p, true); break;
      case 'conv': refreshConv(p.c); break;
      case 'gone': dropConv(p.c); break;
      case 'people': clearTimeout(convT.people); convT.people = setTimeout(function () { sync().catch(function () {}); }, 1200); break;
      case 'friend': setFriend(p); if (p.state === 'friend') beat(); E.emit('friend-news', p); break;
      case 'typing': here(p.u); E.emit('typing', p.c, p.u); break;
      case 'signal': E.emit('signal', p.u, p.d); break;
      case 'seen': { var c = S.convs[p.c]; if (!c) return; c.members.forEach(function (m) { if (m.id === p.u) { m.read_at = p.read_at; m.delivered_at = p.delivered_at; } });
        if (p.u === S.me.id && Date.parse(p.read_at) > Date.parse(c.read_at)) { c.read_at = p.read_at; if (c.last && Date.parse(c.last.at) <= Date.parse(p.read_at)) c.unread = 0; E.emit('convs'); }   // read on another device
        E.emit('seen', p.c); } break;
    }
  }
  function beat() { if (alive && navigator.onLine) call('hud_beat', { p_away: false }).then(function (r) { S.skew = Date.parse(r.now) - Date.now(); Object.keys(r.seen).forEach(function (id) { if (S.friends[id]) S.friends[id].seen = r.seen[id]; }); E.emit('presence'); }, function () {}); }
  function online(id) { var f = S.friends[id]; return !!(f && f.state === 'friend' && f.seen && now() - Date.parse(f.seen) < 100000); }
  global.addEventListener('online', function () { if (alive) { fails = 0; connect(); pump(); } });
  global.addEventListener('offline', function () { if (alive) setConn('offline'); });
  var hiddenAt = 0;
  document.addEventListener('visibilitychange', function () { if (document.hidden) { hiddenAt = Date.now(); saveNow(); } else if (alive && Date.now() - hiddenAt > 20000) { if (S.conn !== 'on') connect(); else sync().catch(function () {}); beat(); } });
  global.addEventListener('pagehide', saveNow);

  /* ---------------------------------------------------------------- outbox */
  var sending = {}, uploads = 0, pumpT = 0;
  function show(o) { E.emit('outbox', o); }
  function store(o) { var c = Object.assign({}, o); delete c.xhr; return put('outbox', o.id, c); }
  function post(conv, kind, o) {
    o = o || {}; var item = { id: uuid(), conv: conv, kind: kind, body: o.body || '', meta: o.meta || {}, reply: o.reply || null, files: o.files || [], at: new Date(now()).toISOString(), state: 'queued', tries: 0, next: 0, pct: 0 };
    S.outbox.push(item); store(item); show(item); E.emit('convs'); pump(); return item;
  }
  function pump() {
    clearTimeout(pumpT); if (!alive || !S.me) return;
    var t = Date.now(), blocked = {}, wake = Infinity;
    S.outbox.forEach(function (o) {
      if (o.state === 'failed') return;
      var files = o.files.length > 0;
      if (!files && blocked[o.conv]) return;                                 // words keep their order; big files don't hold them up
      if (!files) blocked[o.conv] = 1;
      if (sending[o.id]) return;
      if (o.next > t) { wake = Math.min(wake, o.next); return; }
      if (!navigator.onLine) return;
      if (files && uploads >= 2) return;
      sending[o.id] = 1; if (files) uploads++; o.state = 'sending'; o.err = ''; show(o);
      deliver(o).then(function (m) { took(m, false); }, function (e) {
        if (!S.outbox.some(function (x) { return x.id === o.id; })) return;
        if (e.code === 'cancelled') return;
        if (e.net || e.code === 'slow_down') { o.state = 'queued'; o.tries++; o.next = Date.now() + Math.min(60000, 1500 * Math.pow(1.8, Math.min(o.tries, 8))); }
        else { o.state = 'failed'; o.err = e.message; }
        store(o); show(o); E.emit('convs');
      }).then(function () { delete sending[o.id]; if (files) uploads--; pump(); });
    });
    if (wake < Infinity) pumpT = setTimeout(pump, Math.max(200, wake - t));
  }
  function deliver(o) {
    var total = 0, sent = 0; o.files.forEach(function (f) { total += f.size + (f.thumb ? f.thumb.size : 0); if (f.done) sent += f.size + (f.thumb ? f.thumb.size : 0); });
    var chain = Promise.resolve();
    o.files.forEach(function (f) {
      if (f.done) return;
      if (!f.path) { f.path = o.conv + '/' + S.me.id + '/' + uuid(); f.thumbPath = f.thumb ? f.path + '.t' : null; store(o); }
      chain = chain.then(function () { return f.thumb && !f.thumbDone ? upload(o, f.thumbPath, f.thumb, f.thumb.type, null).then(function () { f.thumbDone = 1; sent += f.thumb.size; }) : null; })
        .then(function () { return upload(o, f.path, f.blob, f.mime, function (n) { o.pct = total ? (sent + n) / total : 0; show(o); }, f); })
        .then(function () { sent += f.size; f.done = 1; o.pct = sent / total; blobs.keep(f.path, f.blob); if (f.thumb) blobs.keep(f.thumbPath, f.thumb); store(o); show(o); });
    });
    return chain.then(function () {
      return call('hud_send', { p_id: o.id, p_conv: o.conv, p_kind: o.kind, p_body: o.body, p_meta: o.meta, p_reply: o.reply, p_files: o.files.map(function (f) { return { path: f.path, thumb: f.thumbPath, name: f.name, w: f.w || null, h: f.h || null }; }) });
    });
  }
  function token() { return sb.auth.getSession().then(function (r) { if (!r.data.session) throw err('not_allowed'); return r.data.session.access_token; }); }
  /* one HTTP request with progress; rejects with .net when it is worth retrying */
  function xhr(o, method, url, heads, body, onUp, type) {
    return new Promise(function (res, rej) {
      var x = new XMLHttpRequest(), idle = 0; function poke() { clearTimeout(idle); idle = setTimeout(function () { x.abort(); }, 45000); }
      x.open(method, url); Object.keys(heads).forEach(function (h) { x.setRequestHeader(h, heads[h]); }); if (type) x.responseType = type;
      x.upload.onprogress = function (e) { poke(); if (onUp) onUp(e.loaded, e.total); }; x.onprogress = function (e) { poke(); if (!onUp || type) heads._down && heads._down(e.loaded, e.total); };
      x.onload = function () { clearTimeout(idle); res(x); }; x.onerror = function () { clearTimeout(idle); rej(err('net', true)); }; x.onabort = function () { clearTimeout(idle); rej(o && o.cancelled ? err('cancelled') : err('net', true)); };
      if (o) o.xhr = x; poke(); x.send(body || null);
    });
  }
  function verdict(x) {
    var j = {}; try { j = JSON.parse(x.responseText); } catch (e) {} var code = +(j.statusCode || x.status);
    if (code === 409 || /exists|duplicate/i.test(j.error || '')) return 'have';
    if (code === 413) throw err('too_big'); if (code === 415) throw err('file_type');
    if (x.status >= 500 || x.status === 429 || x.status === 0 || code === 401 || /jwt|token/i.test(j.message || '')) throw err('server', true);
    throw err(code === 403 ? 'upload' : 'upload');
  }
  function upload(o, path, blob, mime, prog, f) {
    return token().then(function (tk) {
      var h = { apikey: cloud.key(), Authorization: 'Bearer ' + tk }, base = cloud.url() + '/storage/v1/';
      if (blob.size <= PART) {
        return xhr(o, 'POST', base + 'object/huddle/' + path, Object.assign({ 'Content-Type': mime, 'cache-control': 'max-age=31536000', 'x-upsert': 'false' }, h), blob, function (n) { prog && prog(Math.min(n, blob.size)); }).then(function (x) { if (x.status < 300) return; verdict(x); });
      }
      // big files go up in 6 MB parts (tus protocol), so a dropped connection carries on where it stopped
      h['Tus-Resumable'] = '1.0.0';
      var b64 = function (s) { return btoa(unescape(encodeURIComponent(s))); };
      // only the upload's id is taken from the answer, so the sign-in token never goes to another address
      var begin = function () {
        return xhr(o, 'POST', base + 'upload/resumable', Object.assign({ 'Upload-Length': blob.size, 'x-upsert': 'false', 'Upload-Metadata': 'bucketName ' + b64('huddle') + ',objectName ' + b64(path) + ',contentType ' + b64(mime) + ',cacheControl ' + b64('31536000') }, h)).then(function (x) {
          if (x.status !== 201) return verdict(x); f.tus = base + 'upload/resumable/' + String(x.getResponseHeader('Location')).split('/').pop(); store(o); return part(0);
        });
      };
      var part = function (off) {
        if (off >= blob.size) return Promise.resolve();
        return xhr(o, 'PATCH', f.tus, Object.assign({ 'Upload-Offset': off, 'Content-Type': 'application/offset+octet-stream' }, h), blob.slice(off, off + PART), function (n) { prog && prog(Math.min(blob.size, off + n)); }).then(function (x) {
          if (x.status === 204 || x.status === 200) return part(+x.getResponseHeader('Upload-Offset') || off + PART); if (x.status === 409) throw err('server', true); return verdict(x);
        });
      };
      if (!f.tus) return begin();
      return xhr(o, 'HEAD', f.tus, h).then(function (x) { if (x.status < 300) return part(+x.getResponseHeader('Upload-Offset') || 0); f.tus = null; return begin(); });
    });
  }
  function retry(id) { S.outbox.forEach(function (o) { if (o.id === id) { o.state = 'queued'; o.next = 0; o.tries = 0; show(o); } }); pump(); }
  function cancel(id) {
    var o = S.outbox.filter(function (x) { return x.id === id; })[0]; if (!o) return null;
    o.cancelled = true; if (o.xhr) try { o.xhr.abort(); } catch (e) {}
    S.outbox = S.outbox.filter(function (x) { return x.id !== id; }); del('outbox', id);
    var up = []; o.files.forEach(function (f) { if (f.path) { up.push(f.path); if (f.thumbPath) up.push(f.thumbPath); } }); if (up.length && sb) sb.storage.from('huddle').remove(up).catch(function () {});
    E.emit('outbox', o, true); E.emit('convs'); return o;
  }

  /* ---------------------------------------------------------------- files */
  /* check a file and get it ready: photos lose their hidden location data, big pictures get a light preview */
  function prepare(file, name) {
    name = String(name || file.name || 'file').slice(0, 180);
    if (!file.size) return Promise.reject(err('empty')); if (BAD.test(name)) return Promise.reject(err('file_type'));
    var out = { blob: file, name: name, mime: file.type || 'application/octet-stream', size: file.size };
    if (/^(text\/html|image\/svg|application\/xhtml)/.test(out.mime)) return Promise.reject(err('file_type'));
    if (!/^image\/(jpeg|png|webp|gif|avif|bmp)$/.test(out.mime)) return file.size > MAX ? Promise.reject(err('too_big')) : Promise.resolve(out);
    return createImageBitmap(file).then(function (bmp) {
      out.w = bmp.width; out.h = bmp.height;
      var draw = function (max, type, q) { var s = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * s)); c.height = Math.max(1, Math.round(bmp.height * s)); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); return new Promise(function (r) { c.toBlob(r, type, q); }).then(function (b) { return { b: b, w: c.width, h: c.height }; }); };
      var clean = /jpeg|bmp/.test(out.mime) || (/webp|avif/.test(out.mime)) || file.size > MAX ? draw(4096, 'image/jpeg', 0.92) : Promise.resolve(null);
      if (out.mime === 'image/gif') clean = Promise.resolve(null);
      return clean.then(function (r) {
        if (r && r.b) { out.blob = r.b; out.w = r.w; out.h = r.h; out.mime = 'image/jpeg'; out.size = r.b.size; out.name = name.replace(/\.(jpe?g|bmp|webp|avif|png)$/i, '') + '.jpg'; }
        if (out.size > MAX) throw err('too_big');
        return out.size > 180000 && out.mime !== 'image/gif' ? draw(900, 'image/webp', 0.82) : null;
      }).then(function (t) { if (t && t.b && t.b.size < out.size) out.thumb = t.b; if (bmp.close) bmp.close(); return out; });
    }, function () { out.mime = 'application/octet-stream'; if (file.size > MAX) throw err('too_big'); return out; });     // not a picture this browser can read: send it as a file
  }
  var blobs = (function () {
    var urls = {}, wait = {}, total = 0;
    function keep(path, b) { if (b.size < 8e6) { total += b.size; put('blobs', path, { b: b, at: Date.now() }); if (total > 6e7) { total = 0; trim(); } } if (!urls[path]) urls[path] = URL.createObjectURL(b); return urls[path]; }
    function trim() { idb('blobs', 'readwrite', function (o) { var list = [], q = o.openCursor(range()); q.onsuccess = function () { var c = q.result; if (c) { list.push([c.value.at, c.key]); c.continue(); } else list.sort(function (a, b) { return a[0] - b[0]; }).slice(0, Math.floor(list.length / 2)).forEach(function (x) { o.delete(x[1]); }); }; return q; }); }
    function fetchBlob(path, prog) {
      return token().then(function (tk) { var h = { apikey: cloud.key(), Authorization: 'Bearer ' + tk }; if (prog) Object.defineProperty(h, '_down', { value: prog, enumerable: false });
        return xhr(null, 'GET', cloud.url() + '/storage/v1/object/authenticated/huddle/' + path, h, null, null, 'blob'); }).then(function (x) { if (x.status === 200) return x.response; throw err(x.status >= 500 || x.status === 429 ? 'server' : 'not_allowed', x.status >= 500 || x.status === 429); });
    }
    return {
      keep: keep, fetch: fetchBlob, has: function (p) { return urls[p]; },
      /* a picture as a local address, from memory, this computer, or the server */
      url: function (path) {
        if (urls[path]) return Promise.resolve(urls[path]); if (wait[path]) return wait[path];
        return wait[path] = get('blobs', path).then(function (r) { return r ? (urls[path] = URL.createObjectURL(r.b)) : fetchBlob(path).then(function (b) { return keep(path, b); }); }).then(function (u) { delete wait[path]; return u; }, function (e) { delete wait[path]; throw e; });
      },
      drop: function () { Object.keys(urls).forEach(function (k) { URL.revokeObjectURL(urls[k]); }); urls = {}; }
    };
  })();

  /* ---------------------------------------------------------------- start / stop */
  function start(session) {
    sb = cloud.client(); S.uid = session.user.id; ns = S.uid + ':'; alive = true; endedOnce = false; S.ready = false; setConn(navigator.onLine ? 'busy' : 'offline');
    return Promise.all([get('kv', 'state'), idb('outbox', 'readonly', function (o) { return o.getAll(range()); })]).then(function (r) {
      var c = r[0];
      if (c && c.v === 1) { S.me = c.me; S.friends = c.friends; S.blocked = c.blocked; S.people = c.people; S.convs = c.convs; cursor = c.cursor; Object.keys(S.convs).forEach(function (id) { S.convs[id].loading = null; S.convs[id].fresh = false; }); }
      S.outbox = (r[1] || []).map(function (o) { if (o.state === 'sending') o.state = 'queued'; o.next = 0; return o; }).sort(function (a, b) { return a.at < b.at ? -1 : 1; });
      if (S.me) E.emit('start', true);
      connect(); beat(); clearInterval(beatT); beatT = setInterval(beat, 45000);
      clearInterval(pollT); pollT = setInterval(function () { if (alive && S.conn !== 'on' && navigator.onLine && !document.hidden) sync().then(function () { if (S.conn === 'busy') setConn('slow'); }, function () { if (S.conn === 'slow') setConn('busy'); }); }, 8000);
    });
  }
  function stop() { if (!alive) return; saveNow(); alive = false; [retryT, pumpT].forEach(clearTimeout); clearInterval(beatT); clearInterval(pollT); S.outbox.forEach(function (o) { if (o.xhr) try { o.xhr.abort(); } catch (e) {} }); if (chan) { var c = chan; chan = null; try { sb.removeChannel(c); } catch (e) {} } setConn('off'); }

  H.data = {
    S: S, on: E.on, now: now, call: call, online: online, history: history, mark: mark, post: post, retry: retry, cancel: cancel, prepare: prepare, blobs: blobs, sync: sync, setConv: setConv, setFriend: setFriend, start: start, stop: stop, save: save, WHY: WHY, beat: beat, reconnect: function () { fails = 0; connect(); },
    /* the chat on screen right now (null when Huddle is hidden or in the background) */
    view: function (id) { viewing = id; if (id && S.convs[id] && S.convs[id].unread) mark(id, true); },
    viewing: function () { return viewing; },
    person: function (id) { return S.people[id] || { id: id, handle: '', name: 'Someone', hue: 7 }; },
    /* sign out: nothing private stays behind on this computer */
    leave: function (everywhere) { stop(); return wipe().then(function () { blobs.drop(); cursor = null; Object.assign(S, { me: null, friends: {}, blocked: {}, convs: {}, people: {}, outbox: [], ready: false }); return cloud.signOut(everywhere); }); },
    signal: (function () { var q = Promise.resolve(); return function (to, d) { q = q.then(function () { return call('hud_signal', { p_to: to, p_data: d }); }).catch(function () {}); return q; }; })()   // strictly in order
  };
})(window);
