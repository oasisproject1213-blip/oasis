/* =====================================================================================
   O-ACCOUNT SAVES · everything you have in OASIS follows your O-Account
   What goes with you: OASIS Credits, every world's save, the arcade, your avatar, your traveller, settings and
   O-Work files. What stays on this computer: graphics quality, display size and mouse speed.

   How it stays safe
   - The browser's copy is still what every world reads and writes, so nothing here can slow a world down and
     playing without internet works. This file only carries that copy to and from the account.
   - Saves travel in slots (one per world). The server refuses a slot from a computer that is behind, so one
     computer can never quietly replace what another saved. If both changed, OASIS asks, and the version you
     don't pick stays under Saved data, Earlier copies.
   - Credits travel as ledger rows with ids, never as a balance, so nothing is paid twice.
   - Newer saves are only written into this browser on the home screen, never under a running world.
   Load order: account-cloud.js -> this file. In a world, one script tag is enough: it fetches what it needs.
   Server side: sav_* functions (migration account_saves).
   API: OASIS.sync.now() · status() · history() · restore(id) · 'sync' event. os/shell/account-gate.js is its face.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  if (!OASIS || !OASIS.account || OASIS.sync) return;
  var A = OASIS.account, L = window.localStorage, HOME = !!document.getElementById('boot');
  var base = (document.currentScript && document.currentScript.src || '').replace(/os\/js\/account-sync\.js.*$/, '');
  var OWNER = 'oasis.raw.owner', DEVICE = 'oasis.device', T0 = Date.now();
  /* worlds that keep their save outside the account's own prefix. These keys belong to whoever is signed in (see swap) */
  var RAW = /^(nd|nd_.*|oc_.*|oasis\.dw\..*|neon-district\.arcade|owork-colours)$/, HERE = /^nd_gfxp?$/;
  var HERE_SET = { quality: 1, renderScale: 1, gfx: 1, uiScale: 1, showFps: 1, mouseSens: 1 };
  var QUIET = { settings: 1, profile: 1, shell: 1, 'o-work': 1, misc: 1, arcade: 1 };        // small things: the account's version wins without a question, and the other is kept as a copy

  function read(k) { try { return L.getItem(k); } catch (e) { return null; } }
  function json(k, d) { try { var v = JSON.parse(L.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function put(k, v) { try { L.setItem(k, v); return true; } catch (e) { return false; } }
  function keys() { try { return Object.keys(L); } catch (e) { return []; } }
  function me() { return A.current().id; }
  function hash(s) { var a = 0xdeadbeef, b = 0x41c6ce57; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }
  function rnd() { return Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10); }

  /* ---------------------------------------------------------------- this computer */
  function device() {
    var d = json(DEVICE, null); if (d && d.id && d.name) return d;
    var u = navigator.userAgent, os = /Windows/.test(u) ? 'Windows PC' : /Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iPhone or iPad' : /Mac/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux PC' : 'Computer';
    var id = rnd().slice(0, 8); d = { id: id, name: os + ' ' + id.slice(0, 3).toUpperCase() }; put(DEVICE, JSON.stringify(d)); return d;
  }

  /* ---------------------------------------------------------------- saves that worlds keep outside the account
     With one person per browser these keys are simply theirs. When somebody else signs in, they are put away under the
     first person's account and the other person's are brought out. Every step is undone if the browser runs out of room. */
  function rawKeys() { return keys().filter(function (k) { return (RAW.test(k) && !HERE.test(k)) || k === 'oasis.settings'; }); }
  function swap() {
    var id = me(), own = read(OWNER);
    if (own === id) return false;
    if (!own) { put(OWNER, id); return false; }
    var cur = A.current();
    if (own === 'guest' && !cur.guest && Date.now() - cur.created < 300000 && !json('oasis.u.' + id + '.cloud.asked', false)) { put(OWNER, id); return false; }   // the account was just made from this guest
    var out = 'oasis.u.' + own + '.raw.', inn = 'oasis.u.' + id + '.raw.', was = {}, mine = {}, back = keys().filter(function (k) { return k.indexOf(inn) === 0; });
    rawKeys().forEach(function (k) { was[k] = read(k); }); back.forEach(function (k) { mine[k] = read(k); });
    Object.keys(was).concat(back).forEach(function (k) { L.removeItem(k); });
    var ok = Object.keys(was).every(function (k) { return put(out + k, was[k]); }) && back.every(function (k) { return put(k.slice(inn.length), mine[k]); }) && put(OWNER, id);
    if (!ok) { Object.keys(was).forEach(function (k) { L.removeItem(out + k); }); back.forEach(function (k) { L.removeItem(k.slice(inn.length)); }); Object.keys(was).forEach(function (k) { put(k, was[k]); }); back.forEach(function (k) { put(k, mine[k]); }); return false; }
    return true;
  }
  if (HOME && swap() && read(OWNER) === me()) { try { sessionStorage.setItem('oasis.returning', '1'); } catch (e) {} location.reload(); return; }

  /* progress in this browser that belongs to no online account yet: the guest's, or an O-Account made before accounts went online */
  function loose() {
    var c = A.current(); if (!c.guest && OASIS.cloud && OASIS.cloud.link()) return null;
    var pre = c.guest ? 'oasis.' : 'oasis.u.' + c.id + '.', w = json(pre + 'wallet.v1', null), own = read(OWNER);
    var played = keys().some(function (k) { return ((!own || own === c.id) && RAW.test(k) && !HERE.test(k)) || (k.indexOf(pre) === 0 && /^(save\.(?!universe|shell|o-work)|arcade\.)/.test(k.slice(pre.length))); });
    var earned = w && Array.isArray(w.tx) && w.tx.some(function (t) { return !/^(welcome|daily:)/.test(t.id); });
    return played || earned ? { guest: !!c.guest, name: c.name, handle: c.handle, balance: w ? w.balance : 0 } : null;
  }
  /* move the guest's things into an account that has nothing on this computer yet */
  function adopt(id) {
    var to = 'oasis.u.' + id + '.'; if (read(to + 'wallet.v1')) return false;
    keys().forEach(function (k) {
      var r = k.indexOf('oasis.') === 0 ? k.slice(6) : ''; if (r !== 'wallet.v1' && !/^(save|neon|arcade)\./.test(r)) return;
      var v = read(k); L.removeItem(k); if (!put(to + r, v)) put(k, v);
    });
    if (read(OWNER) === 'guest' || !read(OWNER)) put(OWNER, id); return true;
  }

  /* ---------------------------------------------------------------- slots */
  function slotOf(k) {                                         // storage key -> [slot, name inside the slot] or null
    var pre = 'oasis.u.' + me() + '.';
    if (k.indexOf(pre) === 0) {
      var r = k.slice(pre.length), m; if (/^(cloud|raw)\./.test(r) || r === 'wallet.v1') return null;
      m = /^save\.([a-z0-9_-]+)/i.exec(r); return [m ? m[1].toLowerCase() : /^neon\./.test(r) ? 'neon-city' : /^arcade\./.test(r) ? 'arcade' : 'misc', 'a:' + r];
    }
    if (!RAW.test(k) || HERE.test(k) || read(OWNER) !== me()) return null;
    return [/^oasis\.dw\./.test(k) ? 'digital-wilds' : k === 'neon-district.arcade' ? 'neon-district' : k === 'owork-colours' ? 'o-work' : 'neon-city', 'r:' + k];
  }
  function keyOf(n) { return n.slice(0, 2) === 'a:' ? 'oasis.u.' + me() + '.' + n.slice(2) : n.slice(2); }
  function gather() {
    var out = {}, c = A.current(), set = json('oasis.settings', null);
    keys().sort().forEach(function (k) { var s = slotOf(k); if (s) (out[s[0]] = out[s[0]] || {})[s[1]] = read(k); });
    if (set && read(OWNER) === me()) { out.settings = {}; Object.keys(set).sort().forEach(function (k) { if (!HERE_SET[k]) out.settings[k] = set[k]; }); }
    out.profile = { hue: c.hue, name: c.name };
    Object.keys(out).forEach(function (s) { out[s] = JSON.stringify(out[s]); }); return out;
  }
  /* write a slot from the account into this browser. All of it or nothing */
  function apply(slot, data) {
    var d = JSON.parse(data), old = {}, now = {}; if (!d || typeof d !== 'object') return false;
    if (slot === 'settings') { var s = json('oasis.settings', {}); Object.keys(d).forEach(function (k) { if (!HERE_SET[k]) s[k] = d[k]; }); return put('oasis.settings', JSON.stringify(s)); }
    if (slot === 'profile') { A.update({ name: d.name, hue: d.hue | 0 }); return true; }
    keys().forEach(function (k) { var s = slotOf(k); if (s && s[0] === slot) old[k] = read(k); });
    Object.keys(d).forEach(function (n) { var k = keyOf(n), s = slotOf(k); if (s && s[0] === slot && typeof d[n] === 'string') now[k] = d[n]; });
    Object.keys(old).forEach(function (k) { L.removeItem(k); });
    if (Object.keys(now).every(function (k) { return put(k, now[k]); })) return true;
    Object.keys(now).forEach(function (k) { L.removeItem(k); }); Object.keys(old).forEach(function (k) { put(k, old[k]); }); return false;
  }

  /* ---------------------------------------------------------------- what this computer last agreed with the server */
  var S = null, SK = null;
  function state(uid) { SK = 'oasis.u.' + me() + '.cloud.sync'; S = json(SK, null); if (!S || S.uid !== uid) S = { uid: uid, slots: {}, files: {}, w: null }; }
  function keep() { put(SK, JSON.stringify(S)); }

  var cl = null, who = null;
  function call(fn, args) {
    if (me() !== who) return Promise.reject(new Error('changed'));                            // the person switched account while we were working
    return cl.rpc(fn, args || {}).then(function (r) { if (r.error) { var e = new Error(r.error.message); e.net = !r.status || /fetch|network/i.test(r.error.message); throw e; } if (me() !== who) throw new Error('changed'); return r.data; });
  }

  /* ---------------------------------------------------------------- credits */
  function credits() {
    var K = 'oasis.' + A.key('wallet.v1'), w = json(K, null); if (!w || !Array.isArray(w.tx)) w = { balance: 0, tx: [], keys: {}, earned: 0, spent: 0 }; w.keys = w.keys || {};
    var first = !S.w, W = S.w || { b: 0, seq: 0, ids: [], n: 0 }, known = {}, send = [], sum = 0, inTx = {};
    W.ids.forEach(function (i) { known[i] = 1; });
    w.tx.forEach(function (t) { inTx[t.id] = 1; if (known[t.id]) return; sum += t.amount; send.push({ id: t.id, a: t.amount, r: t.reason, w: t.world, k: !!w.keys[t.id], t: t.at }); });
    if (first) Object.keys(w.keys).forEach(function (k) { if (!inTx[k]) send.push({ id: k, a: 0, k: true, t: 0 }); });      // things owned whose row is long gone
    /* a balance older than the rows that are still here comes along as one row */
    var gap = w.balance - W.b - sum; if (!W.c && gap && (first || w.tx.length >= 400)) W.c = { id: 'carry:' + device().id + ':' + W.n, a: gap, r: 'Credits from ' + device().name, w: 'oasis', k: false, t: Date.now() };
    if (W.c) send.push(W.c); if (!first) keep();
    var rows = [], last;
    function go(batch, after) { return call('sav_credits', { p_rows: batch, p_after: after }).then(function (r) { rows = rows.concat(r.rows); last = r; var next = r.rows.length ? r.rows[r.rows.length - 1].s : after; if (send.length || r.more) return go(send.splice(0, 1500), next); return next; }); }
    return go(send.splice(0, 1500), W.seq).then(function (seq) {
      var now = json(K, null) || w, have = {}; now.keys = now.keys || {}; now.tx = now.tx || [];
      now.tx.forEach(function (t) { have[t.id] = 1; });
      var late = now.balance - w.balance, up = now.earned - w.earned, down = now.spent - w.spent;                       // earned while we were asking
      rows.forEach(function (r) { if (r.k) now.keys[r.id] = 1; if (r.a && !have[r.id]) now.tx.push({ id: r.id, at: r.t, amount: r.a, reason: r.r, world: r.w }); });
      var was = JSON.stringify(json(K, null)), sent = {}; rows.forEach(function (r) { sent[r.id] = 1; }); W.ids.forEach(function (i) { sent[i] = 1; });
      now.tx.sort(function (a, b) { return a.at - b.at; }); now.tx = now.tx.slice(-400);
      now.balance = last.balance + late; now.earned = last.earned + (up || 0); now.spent = last.spent + (down || 0);
      if (JSON.stringify(now) !== was) { OASIS.store.set(A.key('wallet.v1'), now); if (OASIS.wallet) OASIS.wallet.reload(); }
      S.w = { b: last.balance, seq: seq, ids: now.tx.filter(function (t) { return sent[t.id]; }).map(function (t) { return t.id; }), n: W.n + (W.c ? 1 : 0) }; keep();
    });
  }

  /* ---------------------------------------------------------------- saves */
  function mark(slot, rev, data) { S.slots[slot] = { r: rev, h: hash(data) }; keep(); }
  function push(slot, data, rev, copy) {
    return call('sav_put', { p_slot: slot, p_data: data, p_rev: rev, p_device: device().name, p_keep: !!copy }).then(function (r) { if (r.behind) { (S.slots[slot] = S.slots[slot] || { r: 0, h: '' }).b = 1; return false; } mark(slot, r.rev, data); return true; });
  }
  function each(list, fn) { return list.reduce(function (p, x) { return p.then(function () { return fn(x); }); }, Promise.resolve()); }
  /* in a world, and between visits: only send */
  function send() { var g = gather(); return each(Object.keys(g), function (s) { var b = S.slots[s]; if (b && (b.b || b.h === hash(g[s]))) return; return push(s, g[s], b ? b.r : 0).catch(oops(s)); }); }
  function oops(s) { return function (e) { if (e.net || /changed|not_signed_in|slow_down/.test(e.message)) throw e; trouble[s] = e.message; }; }
  var trouble = {};

  /* on the home screen: send, fetch and settle. Resolves true when this browser's saves changed */
  function settle(items, ask) {
    var g = gather(), srv = {}, pull = [], clash = [], changed = false; items.forEach(function (i) { if (i.slot.indexOf('f:') && !i.gone) srv[i.slot] = i; });
    var names = Object.keys(g).concat(Object.keys(srv).filter(function (s) { return !(s in g); })), out = [];
    names.forEach(function (s) {
      var b = S.slots[s], here = g[s], there = srv[s], ch = here != null && (!b || b.h !== hash(here)), ct = there && (!b || b.r !== there.rev);
      if (!there) out.push([s, 0]); else if (here == null || (ct && !ch)) pull.push(s); else if (ch && !ct) out.push([s, there.rev]); else if (ch && ct) { pull.push(s); clash.push(s); }
    });
    return each(out, function (o) { return push(o[0], g[o[0]], o[1]).catch(oops(o[0])); }).then(function () { return pull.length ? call('sav_get', { p_slots: pull }) : []; }).then(function (got) {
      var two = [], auto = {}; got = got.filter(function (r) { if (r.data == null) return false; if (r.data === g[r.slot]) { mark(r.slot, r.rev, r.data); return false; } if (clash.indexOf(r.slot) >= 0 && r.slot === 'universe') { if (xp(g.universe) > xp(r.data)) { two.push(r); auto.universe = 'here'; return false; } return true; } if (clash.indexOf(r.slot) >= 0 && !QUIET[r.slot]) { two.push(r); return false; } return true; });
      var open = two.filter(function (r) { return !auto[r.slot]; });
      return (open.length ? ask(open.map(function (r) { return { slot: r.slot, device: r.device, at: r.at, size: r.data.length, here: g[r.slot].length, played: lastPlayed(r.slot) }; })) : Promise.resolve({})).then(function (pick) {
        var later = !pick; pick = Object.assign({}, pick, auto);   // closed without choosing: those saves are not touched, and it asks again next time
        return each(two, function (r) { if (later && !auto[r.slot]) return; if (pick[r.slot] === 'here') return push(r.slot, g[r.slot], r.rev, true); got.push(r); });
      }).then(function () {
        return each(got, function (r) {
          var mine = g[r.slot], lost = mine != null && clash.indexOf(r.slot) >= 0;
          return (lost ? call('sav_stash', { p_slot: r.slot, p_data: mine, p_device: device().name, p_at: new Date().toISOString() }) : Promise.resolve()).then(function () {
            var now = gather()[r.slot]; if (now !== mine && !QUIET[r.slot] && r.slot !== 'universe') return;            // it changed while we were asking: settle it next time
            if (!apply(r.slot, r.data)) { trouble[r.slot] = 'no_room'; return; }
            mark(r.slot, r.rev, gather()[r.slot] || r.data); if (r.slot !== 'profile') changed = true;
          });
        });
      });
    }).then(function () { return changed; });
  }
  /* your traveller keeps growing by itself on every computer, so it is never worth a question: the further one stays */
  function xp(data) { try { var d = JSON.parse(data), t = JSON.parse(d[Object.keys(d).filter(function (k) { return /universe\.v1$/.test(k); })[0]]); return +t.xp || 0; } catch (e) { return 0; } }
  function lastPlayed(slot) { var w = json('oasis.' + A.key('wallet.v1'), null), t = 0; if (w && w.tx) w.tx.forEach(function (x) { if (x.world === slot && x.at > t) t = x.at; }); return t; }

  /* ---------------------------------------------------------------- O-Work files: a card in a slot (f:<id>), the contents in private file storage.
     Reads and writes O-Work's own store (os/work/kit.js, OW.db). Keys with ~ are O-Work's private extras; only the background picture travels. */
  function db() { return new Promise(function (ok, no) { var made = false, q = indexedDB.open('oasis-work', 1); q.onupgradeneeded = function () { made = true; q.transaction.abort(); }; q.onsuccess = function () { q.result.onversionchange = function () { q.result.close(); }; ok(q.result); }; q.onerror = function () { made ? ok(null) : no(q.error); }; }); }
  function setup() { return new Promise(function (ok, no) { var q = indexedDB.open('oasis-work', 1); q.onupgradeneeded = function () { var d = q.result; d.createObjectStore('meta', { keyPath: 'id' }).createIndex('owner', 'owner'); d.createObjectStore('data', { keyPath: 'id' }); d.createObjectStore('old', { keyPath: 'n', autoIncrement: true }).createIndex('id', 'id'); }; q.onsuccess = function () { q.result.onversionchange = function () { q.result.close(); }; ok(q.result); }; q.onerror = function () { no(q.error); }; }); }
  function tx(d, mode, fn) { return new Promise(function (ok, no) { var t = d.transaction(['meta', 'data', 'old'], mode), out = {}; t.oncomplete = function () { ok(out.v); }; t.onerror = t.onabort = function () { no(t.error || new Error('storage')); }; fn(t.objectStore('meta'), t.objectStore('data'), out, t.objectStore('old')); }); }
  /* a value -> one Blob, and back. Pictures kept as Blobs stay binary */
  function pack(v) {
    var parts = [], n = 0, s = JSON.stringify(v, function (k, x) { var b = this[k]; if (b instanceof Blob) { parts.push(b); n = parts.length; return { $blob: n - 1, t: b.type, z: b.size }; } if (b instanceof ArrayBuffer || ArrayBuffer.isView(b)) throw new Error('binary'); return x; });
    var j = new TextEncoder().encode(s), h = new Uint32Array([0x4f575331, j.length]); return new Blob([h, j].concat(parts), { type: 'application/octet-stream' });
  }
  function unpack(b) {
    return b.slice(0, 8).arrayBuffer().then(function (h) { h = new Uint32Array(h); if (h[0] !== 0x4f575331) throw new Error('bad file'); var at = 8 + h[1]; return b.slice(8, at).text().then(function (s) { return JSON.parse(s, function (k, x) { if (x && typeof x === 'object' && '$blob' in x && 'z' in x) { var r = b.slice(at, at + x.z, x.t); at += x.z; return r; } return x; }); }); });
  }
  function cardHash(m) { return hash(JSON.stringify([m.at, m.title, m.star || 0, m.folder || '', !!m.gone, m.app])); }
  function store() { return cl.storage.from('saves'); }
  function files(items) {
    var srv = {}, P = '~photo'; items.forEach(function (i) { if (!i.slot.indexOf('f:')) srv[i.slot.slice(2)] = i; });
    return (Object.keys(srv).some(function (k) { return !srv[k].gone; }) ? setup() : db()).then(function (d) {
      if (!d) return;
      return tx(d, 'readonly', function (m, a, o) { o.v = { l: [] }; m.index('owner').getAll(me()).onsuccess = function (e) { o.v.l = e.target.result; }; a.get(P + '.' + me()).onsuccess = function (e) { o.v.p = e.target.result && e.target.result.data; }; }).then(function (r) {
        var here = {}; r.l.forEach(function (m) { here[m.id] = m; });
        if (r.p) here[P] = { id: P, app: P, at: r.p.size || String(r.p).length, title: hash(typeof r.p === 'string' ? r.p : r.p.type || '') };
        if (!r.l.length) Object.keys(S.files).forEach(function (k) { delete S.files[k]; });               // an empty store means the browser was cleared, not that every file was deleted
        var ids = Object.keys(here).concat(Object.keys(srv).filter(function (k) { return !here[k]; }));
        return each(ids, function (id) { return Promise.resolve().then(function () { return one(d, id, here[id], srv[id], S.files[id]); }).catch(oops('f:' + id)); });
      }).then(function () { d.close(); }, function (e) { d.close(); throw e; });
    });
  }
  function one(d, id, m, s, b) {
    var ch = m && (!b || b.h !== cardHash(m)), ct = s && (!b || b.r !== s.rev);
    if (!m && !b) return s && !s.gone ? bring(d, id) : null;
    if (!m) return ct && !s.gone ? bring(d, id) : s && !s.gone ? call('sav_put', { p_slot: 'f:' + id, p_data: null, p_rev: s.rev, p_device: device().name }).then(function (r) { if (r.behind) return; if (b.p) store().remove([b.p]); delete S.files[id]; keep(); }) : void (delete S.files[id], keep());
    if (!s) return give(d, id, m, 0, null); if (ch && !ct) return give(d, id, m, s.rev, b);
    if (ct && !ch) return s.gone ? (id === '~photo' ? null : tx(d, 'readwrite', function (mm, a) { mm.delete(id); a.delete(id); }).then(function () { delete S.files[id]; keep(); })) : bring(d, id);
    if (!ch) return; if (s.gone) return give(d, id, m, s.rev, null); if (id === '~photo') return bring(d, id);
    return call('sav_get', { p_slots: ['f:' + id] }).then(function (r) {                                       // changed on both computers: keep both
      var c = r[0] && r[0].data && JSON.parse(r[0].data); if (c && c.m.at === m.at && c.m.rev === m.rev) { S.files[id] = { r: r[0].rev, h: cardHash(m), p: c.p, v: m.rev }; keep(); return; }
      var nid = rnd(); return tx(d, 'readwrite', function (mm, a) { a.get(id).onsuccess = function (e) { a.put({ id: nid, data: e.target.result.data }); mm.put(Object.assign({}, m, { id: nid, rev: 1, title: (m.title + ' (' + device().name + ')').slice(0, 120) })); }; }).then(function () { return bring(d, id); }).then(function () { return give(d, nid, null, 0, null); });
    });
  }
  function rowOf(d, id) { return tx(d, 'readonly', function (m, a, o) { o.v = {}; if (id === '~photo') a.get(id + '.' + me()).onsuccess = function (e) { o.v.d = e.target.result && e.target.result.data; }; else { m.get(id).onsuccess = function (e) { o.v.m = e.target.result; }; a.get(id).onsuccess = function (e) { o.v.d = e.target.result && e.target.result.data; }; } }); }
  function give(d, id, m, rev, b) {
    return rowOf(d, id).then(function (r) {
      m = r.m || m; if (r.d == null) return; var same = b && b.p && r.m && b.v === r.m.rev, path = same ? b.p : who_() + '/' + rnd(), up;
      if (same) up = Promise.resolve({}); else { var blob = pack(r.d); if (blob.size > 25e6) { trouble['f:' + id] = 'too_big'; return; } up = store().upload(path, blob); }
      return up.then(function (u) {
        if (u.error) { var e = new Error(/security|policy|exceeded/i.test(u.error.message) ? 'full' : u.error.message); e.net = /fetch|network/i.test(u.error.message); throw e; }
        var c = Object.assign({}, m); delete c.owner; return call('sav_put', { p_slot: 'f:' + id, p_data: JSON.stringify({ m: c, p: path }), p_rev: rev, p_device: device().name }).then(function (x) {
          if (x.behind) { if (!same) store().remove([path]); return; } S.files[id] = { r: x.rev, h: cardHash(m), p: path, v: r.m && r.m.rev }; keep(); if (b && b.p && b.p !== path) store().remove([b.p]);
        }, function (e) { if (!same) store().remove([path]); throw e; });
      });
    });
  }
  function who_() { return S.uid; }
  function bring(d, id) {
    return call('sav_get', { p_slots: ['f:' + id] }).then(function (r) {
      if (!r[0] || !r[0].data) return; var c = JSON.parse(r[0].data), rev = r[0].rev;
      return store().download(c.p).then(function (f) {
        if (f.error) throw new Error('file'); return unpack(f.data).then(function (data) {
          if (id === '~photo') return tx(d, 'readwrite', function (m, a) { a.put({ id: id + '.' + me(), data: data }); }).then(function () { S.files[id] = { r: rev, h: cardHash(c.m), p: c.p }; keep(); });
          return tx(d, 'readwrite', function (m, a, o, old) {
            m.get(id).onsuccess = function (e) {
              var was = e.target.result; if (was && was.owner !== me() && A.list().some(function (x) { return x.id === was.owner; })) return;       // somebody else on this computer has a file with this id
              var rec = Object.assign({}, c.m, { id: id, owner: me(), rev: was ? Math.max(was.rev, c.m.rev || 0) + 1 : c.m.rev || 1 }); m.put(rec); o.v = rec;
              if (was) a.get(id).onsuccess = function (e2) { if (e2.target.result) old.add({ id: id, at: was.at, data: e2.target.result.data }); a.put({ id: id, data: data }); }; else a.put({ id: id, data: data });
            };
          }).then(function (rec) { if (rec) { S.files[id] = { r: rev, h: cardHash(rec), p: c.p, v: rec.rev }; keep(); } });
        });
      });
    });
  }

  /* ---------------------------------------------------------------- one run at a time, in one tab at a time */
  var run = null, stat = { state: 'idle', at: 0 }, TAB = rnd(), LEASE = 'oasis.sync.lease';
  function say(s, x) { stat = Object.assign({ state: s, at: s === 'saved' ? Date.now() : stat.at, trouble: Object.assign({}, trouble) }, x); OASIS.emit('sync', stat); }
  function lease() { var l = json(LEASE, null); if (l && l.tab !== TAB && l.until > Date.now()) return false; put(LEASE, JSON.stringify({ tab: TAB, until: Date.now() + 60000 })); return true; }
  /* o.full: fetch as well as send. o.ask(list) -> Promise of {slot: 'here' | 'account'}, or null to decide later. o.idle() -> Promise, before saves here are replaced */
  function now(o) {
    o = o || {}; if (run) return run.then(function () { return now(o); }, function () { return now(o); });
    if (!OASIS.cloud || !OASIS.cloud.configured()) return Promise.resolve({ state: 'off' });
    trouble = {}; var changed = false;
    run = OASIS.cloud.start().then(function (ses) {
      if (!ses) { say(read('oasis.u.' + me() + '.cloud.session') ? 'offline' : 'out'); return; }
      if (!lease()) return; cl = OASIS.cloud.client(); who = me(); state(ses.user.id); say('saving');
      return credits().then(function () {
        if (!o.full) return send();
        return call('sav_list').then(function (l) { return (o.idle ? o.idle() : Promise.resolve()).then(function () { return settle(l.items, o.ask || function () { return Promise.resolve(null); }); }).then(function (c) { changed = c; return files(l.items); }); });
      }).then(function () { say('saved'); });
    }).catch(function (e) { say(e.code === 'locked' ? 'locked' : e.net || !navigator.onLine ? 'offline' : /not_signed_in/.test(e.message) ? 'out' : 'trouble', { why: e.message }); if (e.message !== 'changed' && !e.net) console.warn('[sync]', e.message); })
      .then(function () { run = null; var l = json(LEASE, null); if (l && l.tab === TAB) try { L.removeItem(LEASE); } catch (e) {} return Object.assign({ changed: changed }, stat); });
    return run;
  }

  /* leaving a world by closing the browser: small saves still make it out. The answer never arrives, and the next start recognises them */
  function last() {
    if (!S || !S.w || SK !== 'oasis.u.' + me() + '.cloud.sync') return; var ses = json('oasis.u.' + me() + '.cloud.session', null), room = 55000; if (!ses || !ses.access_token || ses.expires_at * 1000 < Date.now()) return;
    function shoot(fn, args) { var b = JSON.stringify(args); if (b.length > room) return; room -= b.length; try { fetch(OASIS.cloud.url() + '/rest/v1/rpc/' + fn, { method: 'POST', keepalive: true, headers: { apikey: OASIS.cloud.key(), Authorization: 'Bearer ' + ses.access_token, 'Content-Type': 'application/json' }, body: b }).catch(function () {}); } catch (e) {} }
    var w = json('oasis.' + A.key('wallet.v1'), null), have = {}; S.w.ids.forEach(function (i) { have[i] = 1; });
    var rows = w && w.tx ? w.tx.filter(function (t) { return !have[t.id]; }).map(function (t) { return { id: t.id, a: t.amount, r: t.reason, w: t.world, k: !!w.keys[t.id], t: t.at }; }) : []; if (rows.length) shoot('sav_credits', { p_rows: rows, p_after: S.w.seq });
    var g = gather(); Object.keys(g).forEach(function (s) { var b = S.slots[s]; if (b && !b.b && b.h !== hash(g[s])) shoot('sav_put', { p_slot: s, p_data: g[s], p_rev: b.r, p_device: device().name }); });
  }

  OASIS.sync = {
    now: now, swap: swap, status: function () { return stat; }, loose: loose, adopt: adopt, home: HOME, since: T0,
    device: function (name) { var d = device(); if (name) { d.name = String(name).trim().slice(0, 40) || d.name; put(DEVICE, JSON.stringify(d)); } return d; },
    /* [{id, slot, device, at}] and the slots themselves, for the Saved data screen */
    history: function () { return OASIS.cloud.start().then(function (s) { if (!s) throw new Error('out'); cl = OASIS.cloud.client(); who = me(); state(s.user.id); return Promise.all([call('sav_list'), call('sav_history')]); }).then(function (r) { return { items: r[0].items, old: r[1].filter(function (o) { return o.slot.indexOf('f:'); }) }; }); },
    /* bring an earlier copy back. What it replaces becomes an earlier copy itself */
    restore: function (id, slot) { return now({ full: true }).then(function () { return call('sav_old_get', { p_id: id }); }).then(function (d) { if (d == null) throw new Error('gone'); var b = S.slots[slot]; return push(slot, d, b ? b.r : 0, true).then(function (ok) { if (!ok) throw new Error('behind'); if (!apply(slot, d)) throw new Error('no_room'); mark(slot, S.slots[slot].r, gather()[slot] || d); }); }); }
  };

  /* ---------------------------------------------------------------- inside a world: send quietly, first after the world has settled in */
  if (!HOME) {
    if (A.isGuest() || !read('oasis.u.' + me() + '.cloud.link')) return;
    var need = [['OASIS_CLOUD', 'cloud-config.js'], ['cloud', 'account-cloud.js']];
    var load = function (f) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = base + 'os/js/' + f; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); };
    setTimeout(function () {
      (window.OASIS_CLOUD ? Promise.resolve() : load(need[0][1])).then(function () { return OASIS.cloud ? null : load(need[1][1]); }).then(function () { now(); setInterval(function () { if (!document.hidden) now(); }, 90000); document.addEventListener('visibilitychange', function () { if (document.hidden) now(); }); window.addEventListener('pagehide', last); }, function () {});
    }, 20000);
  }
})(window.OASIS);
