/* =====================================================================================
   OASIS CITY · players: your friends, live in the same city. Real people only: nothing here ever stands in for one.
   - Off until you turn it on (the FRIENDS button). The server decides who can see whom: friends only, blocked people never.
   - Friends walk with their own avatar and drive their own car. Click a friend for a small card: chat, go there, block, report.
     A chat opens only when you press Chat. If somebody writes first, the FRIENDS button shows a number and nothing else happens.
   - Chats are the same private Huddle chats, kept by the server (friends only, rate limited).
   Everything that arrives from another player is checked, shown with textContent, and can never change cash or belongings.
   Uses os/js/world-rooms.js. Loaded after bank.js.  API: OC.players {on, room, list, open(), turn(true|false)}
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var C = window.OC; if (!C || !OASIS || !OASIS.account || typeof pl === 'undefined') return;
  var X = C.players = { on: false, room: null, list: {}, unread: 0, state: 'off' }, LATE = 180, FAR = 400, V = new THREE.Vector3();
  var WHY = { sign_in: 'Sign in with your O-Account on the OASIS home screen first. Friends are added in Huddle.', not_configured: 'Friends can’t connect in this preview. Open OASIS on your computer.', offline: 'The OASIS server can’t be reached right now. Try again in a moment.', slow_down: 'That was a lot at once. Wait a moment.', not_friends: 'You can only chat with friends.', no_such_person: 'This person isn’t reachable any more.' };
  function el(t, c, s) { var e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; }
  function why(e) { return e && WHY[e.code] || e && e.message || WHY.offline; }
  function store() { return OASIS.account.store('city-players'); }
  function script(f) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = '../../os/js/' + f; s.onload = ok; s.onerror = function () { no({ code: 'offline' }); }; document.head.appendChild(s); }); }
  function rpc(fn, a) { return OASIS.cloud.client().rpc(fn, a || {}).then(function (r) { if (!r.error) return r.data; var m = String(r.error.message || '').trim(); throw { code: /^[a-z_]+$/.test(m) ? m : 'offline' }; }, function () { throw { code: 'offline' }; }); }
  function num(v, a, b) { v = +v; return isFinite(v) ? Math.max(a, Math.min(b, v)) : 0; }

  /* ---------- coming in and leaving ---------- */
  X.turn = function (yes) {
    if (!yes) { X.on = false; remember(false); if (X.room) X.room.leave(); X.room = null; X.state = 'off'; clear(); return Promise.resolve(paint()); }
    if (X.state === 'busy') return Promise.resolve(); X.state = 'busy'; X.note = 'Connecting…'; paint();
    return (OASIS.rooms ? Promise.resolve() : script('world-rooms.js')).then(function () { return OASIS.rooms.join('oasis-city', 'plaza'); }).then(function (r) {
      X.room = r; X.on = true; X.state = 'on'; X.note = ''; remember(true); r.on('join', come); r.on('leave', gone); r.on('move', moved); r.on('state', dress);
      r.on('status', function (s) { if (X.room !== r) return; if (s === 'on') { X.state = 'on'; X.note = ''; ear(); } else if (s === 'busy') { X.state = 'busy'; X.note = 'Reconnecting…'; } else if (s === 'elsewhere' || s === 'kicked' || s === 'off') { X.room = null; X.on = false; X.state = 'off'; X.note = s === 'elsewhere' ? 'You came into the city in another window. This one is on its own now.' : s === 'kicked' ? 'The game master has asked you to leave for a while.' : ''; clear(); } paint(); });
      r.on('announce', function (t) { msg(plain(t, 120), '#ffffff'); }); r.on('muted', function (m) { X.note = m ? 'The game master has muted you for a while.' : ''; paint(); }); r.on('bring', function (p) { go(num(p.x, -3300, 3300), num(p.z, -3300, 3300)); });
      r.on('city', city); if (r.city) city(r.city); r.people().forEach(function (p) { come(p); if (p.state) dress(p, p.state); }); sentLook = ''; ear(); paint();
    }).catch(function (e) { X.state = 'off'; X.on = false; X.note = why(e); paint(); throw e; });
  };
  function remember(v) { try { store().set('v1', { on: v }); } catch (e) {} }
  function city(c) { if (c && (c.time === 'night' || c.time === 'day')) tdSet(c.time); }
  function plain(s, n) { return String(s == null ? '' : s).replace(/[<>&]/g, ' ').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, n); }   // msg() writes markup, so nothing that could be markup goes in
  function clear() { Object.keys(X.list).forEach(function (id) { gone({ id: id }); }); if (card.p) shut(); }

  /* ---------- people ---------- */
  function come(p) {
    var o = X.list[p.id]; if (o) { o.name = p.name; return; }
    o = X.list[p.id] = { id: p.id, name: String(p.name || 'Friend').slice(0, 24), hue: num(p.hue, 0, 360), q: [], tag: el('div', 'oc-tag'), seen: 0 }; o.tag.appendChild(el('b', '', o.name)); tags.appendChild(o.tag); o.tag.style.setProperty('--h', o.hue); paint();
  }
  function gone(p) { var o = X.list[p.id]; if (!o) return; delete X.list[p.id]; o.tag.remove(); if (o.car) sc.remove(o.car); if (o.look && C.people && C.people.drop) C.people.drop(o.look); if (card.p === o) shut(); paint(); }
  function moved(p, d) {
    var o = X.list[p.id]; if (!o) return; var s = { t: performance.now(), x: num(d.x, -6000, 12000), y: num(d.y, -200, 3000), z: num(d.z, -6000, 12000), h: num(d.h, -1e4, 1e4), v: num(d.v, -200, 200), k: num(d.k, 0, 9) | 0, c: num(d.c, 0, CARS.length - 1) | 0 }, l = o.q[o.q.length - 1];
    if (l && (Math.hypot(s.x - l.x, s.z - l.z) > 60 || s.k !== l.k)) o.q.length = 0; o.q.push(s); if (o.q.length > 12) o.q.shift(); o.seen = s.t;
  }
  function dress(p, s) { var o = X.list[p.id]; if (!o) return; o.av = s && s.avatar ? C.cleanAvatar(s.avatar) : null; o.dress = 1; o.paint = C.paint ? C.paint.clean(s && s.paint) : null; if (o.car && o.paint) C.paint.on(o.car, o.paint); }
  function pose(o, now) { // between the two newest reports around "a moment ago"
    var q = o.q, t = now - LATE, i = q.length - 1; if (i < 0) return null; while (i > 0 && q[i].t > t) i--; var a = q[i], b = q[i + 1]; if (!b) return a; var f = Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t))), dh = ((b.h - a.h + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, h: a.h + dh * f, v: a.v + (b.v - a.v) * f, k: b.k, c: b.c };
  }
  var tags = el('div'); tags.id = 'oc-tags'; document.body.appendChild(tags);
  function draw(dt) {
    var now = performance.now(), W = innerWidth, H = innerHeight;
    for (var id in X.list) {
      var o = X.list[id], p = pose(o, now), here = p && p.k !== 7 && now - o.seen < 20000 && !C.inside.on, d = here ? Math.hypot(p.x - pl.x, p.z - pl.z) : 1e9; o.p = here ? p : null; o.d = d;
      var drive = here && p.k !== 1 && d < 700; if (o.car && (!drive || o.ci !== p.c)) { sc.remove(o.car); o.car = null; }
      if (drive) { if (!o.car) { o.ci = p.c; o.car = mkc(CARS[p.c]); if (o.paint) C.paint.on(o.car, o.paint); o.car.visible = true; sc.add(o.car); } o.car.position.set(p.x, p.y, p.z); o.car.rotation.y = -p.h; bump(o, p); }
      if (here && p.k === 1 && d < 200 && C.people && C.peopleReady) walkPerson(o, p, dt);
      var show = here && d < FAR; if (show) { V.set(p.x, p.y + (p.k === 1 ? 2.05 : 2.5), p.z).project(cam); show = V.z < 1 && Math.abs(V.x) < 1.1 && Math.abs(V.y) < 1.1; }
      if (show !== o.shown) { o.shown = show; o.tag.style.display = show ? 'block' : 'none'; } if (show) { o.sx = (V.x + 1) / 2 * W; o.sy = (1 - V.y) / 2 * H; o.tag.style.transform = 'translate(-50%,-100%) translate(' + o.sx.toFixed(1) + 'px,' + o.sy.toFixed(1) + 'px)'; }
    }
    if (card.p && ++card.n % 15 === 0) card.far.textContent = where(card.p);
  }
  function walkPerson(o, p, dt) {
    var d = o.av || C.cleanAvatar(null), body = C.bodies[d.body] ? d.body : 'Male_Adult_12'; if (!C.bodies[body]) return;
    if (!o.a || o.a.body !== body) { o.a = C.people.actor(body, p.x, p.y, p.z, Math.PI - p.h); o.a.tint = 0.1; o.gs = 0; o.px = p.x; o.pz = p.z; o.dress = 1; }
    if (o.dress) { o.dress = 0; if (o.av) { if (o.look) o.look.set(d); else o.look = C.Look(d); } else if (o.look) { C.people.drop(o.look); o.look = null; } o.a.look = o.look || undefined; o.a.scale = d.h; }
    if (dt > 0.0005) { var g = Math.hypot(p.x - o.px, p.z - o.pz) / dt; if (g < 16) o.gs += (g - o.gs) * Math.min(1, dt * 8); o.px = p.x; o.pz = p.z; }
    var a = o.a, y = Math.PI - p.h, dy = ((y - a.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; a.yaw += dy * Math.min(1, dt * 10); a.x = p.x; a.y = p.y; a.z = p.z; a.loco(o.gs, { walk: 'walk2' }); a.step(dt); C.people.add(a);
  }
  var hitAt = 0; function bump(o, p) { // cars are solid to each other: each player feels it in their own car
    if (onFoot || mode === 2 || pl.dead || p.k !== 0 || Math.abs(p.y) > 3) return; var dx = pl.x - p.x, dz = pl.z - p.z, d = Math.hypot(dx, dz), R = 3.6, now = performance.now(); if (d >= R || d < 0.01) return;
    pl.x += dx / d * (R - d) * 0.5; pl.z += dz / d * (R - d) * 0.5; var hit = Math.abs(pl.v - p.v); if (now - hitAt > 500 && hit > 2) { hitAt = now; pl.v *= 0.7; try { sfx('hit', Math.min(1, hit / 25), pl.x, pl.z); } catch (e) {} }
  }

  /* ---------- what you send ---------- */
  var sentLook = '', still = '', beat = 0;
  function tell() {
    if (!X.room || X.state !== 'on' || !run) return; var inside = !!(C.inside.on || inShop), k = inside ? 7 : onFoot ? 1 : FLY_() ? 2 : 0, y = k === 2 ? cam.position.y - 3 : 0;
    var m = { x: +pl.x.toFixed(2), y: +num(y, 0, 3000).toFixed(1), z: +pl.z.toFixed(2), h: +(pl.h || 0).toFixed(3), v: +(pl.v || 0).toFixed(1), k: k, c: ci }; if (inside) m = { x: 0, y: 0, z: 0, h: 0, v: 0, k: 7, c: 0 };
    var s = JSON.stringify(m), now = performance.now(); if (s !== still || now - beat > 3000) { still = s; beat = now; X.room.move(m); }
    var l = JSON.stringify({ avatar: C.avatar ? C.avatar.d : null, paint: C.paint && !onFoot && OWN.has(ci) ? C.paint.of(ci) : null }); if (l !== sentLook) { sentLook = l; X.room.state(JSON.parse(l)); }
  }
  function FLY_() { try { return !!(typeof FLY !== 'undefined' && FLY || typeof PLN !== 'undefined' && PLN); } catch (e) { return false; } }

  /* ---------- private messages ---------- */
  var talk = { who: null, conv: null, L: [] }, news = {}, eared = null;
  function ear() { // the server tells this account when somebody writes; world-rooms already keeps that line open
    try { var me = X.room && X.room.me && X.room.me.id, ch = me && OASIS.cloud.client().getChannels().filter(function (c) { return c.topic === 'realtime:user:' + me; })[0]; if (!ch || ch === eared) return; eared = ch;
      ch.on('broadcast', { event: 'msg' }, function (e) { heard(e.payload || {}); }); } catch (e) { (C.log = C.log || []).push('players: ' + e.message); }
  }
  function heard(m) {
    if (!X.room || !m.from || m.from === X.room.me.id || m.kind !== 'text') return; if (talk.conv && m.c === talk.conv) { line(m); return; }
    news[m.from] = (news[m.from] || 0) + 1; X.unread++; paint();
  }
  function line(m) { if (talk.L.some(function (x) { return x.id === m.id; })) return; talk.L.push(m); talk.L.sort(function (a, b) { return a.at < b.at ? -1 : 1; }); words(); }
  function chat(o) {
    shut(); talk = { who: o, conv: null, L: [] }; X.unread -= news[o.id] || 0; delete news[o.id]; tab = 'chat'; X.open();
    rpc('hud_dm', { p_user: o.id }).then(function (r) { var c = typeof r === 'string' ? r : r && (r.id || r.c); if (talk.who !== o) return; talk.conv = c; return rpc('hud_history', { p_conv: c, p_limit: 40 }); }).then(function (l) { if (talk.who === o && l) { talk.L = l.filter(function (m) { return m.kind === 'text' && !m.deleted; }).concat(talk.L).sort(function (a, b) { return a.at < b.at ? -1 : 1; }); paint(); } }, function (e) { if (talk.who === o) { talk.err = why(e); paint(); } });
  }
  function uuid() { return crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, function (c) { return (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16); }); }
  function say(t) { var id = uuid(), T = talk; return rpc('hud_send', { p_id: id, p_conv: T.conv, p_kind: 'text', p_body: t }).then(function (m) { if (talk === T) line(m && m.id ? m : { id: id, from: X.room.me.id, body: t, at: new Date().toISOString() }); }); }

  /* ---------- the card you get by clicking somebody ---------- */
  var card = { p: null, n: 0 };
  function where(o) { return o.d < 1e8 ? (o.d < 1000 ? Math.round(o.d) + ' m away' : (o.d / 1000).toFixed(1) + ' km away') : 'Indoors'; }
  function shut() { if (card.e) card.e.remove(); card.e = card.p = null; }
  function meet(o, x, y) {
    shut(); card.p = o; var e = card.e = el('div', 'oc-card'), h = el('div', 'hd'); e.setAttribute('role', 'dialog'); e.setAttribute('aria-label', o.name); h.appendChild(el('b', '', o.name)); card.far = el('i', '', where(o)); h.appendChild(card.far); e.appendChild(h);
    btn(e, 'Chat', 'go', function () { chat(o); }); btn(e, 'Go there', '', function () { if (o.p) go(o.p.x + 3, o.p.z + 3); shut(); }); btn(e, 'Block', '', function () { ask(o, 0); }); btn(e, 'Report', '', function () { ask(o, 1); }); btn(e, 'Close', 'x', shut);
    e.style.left = Math.max(10, Math.min(innerWidth - 230, x + 14)) + 'px'; e.style.top = Math.max(10, Math.min(innerHeight - 270, y - 40)) + 'px'; document.body.appendChild(e);
  }
  function btn(b, t, c, f) { var e = el('button', c, t); e.type = 'button'; e.onclick = function (ev) { ev.stopPropagation(); f(e); }; b.appendChild(e); return e; }
  var REASON = ['Spam', 'Bullying or harassment', 'Inappropriate pictures or words', 'Pretending to be someone else', 'Someone may be in danger', 'Something else'];
  function ask(o, report) {
    if (!card.e) meet(o, innerWidth / 2 - 110, innerHeight / 2 - 120); var e = card.e; while (e.lastChild && e.childNodes.length > 1) e.lastChild.remove(); var sel = null, note = null, out;
    e.appendChild(el('p', '', report ? 'They will also be blocked. The report goes to the people who run OASIS.' : 'You won’t see each other in any world, and they can’t write to you. They aren’t told.'));
    if (report) { sel = el('select'); sel.setAttribute('aria-label', 'Reason'); REASON.forEach(function (r) { sel.appendChild(el('option', '', r)); }); note = el('textarea'); note.maxLength = 500; note.rows = 3; note.placeholder = 'What happened? (optional)'; note.setAttribute('aria-label', 'What happened'); e.appendChild(sel); e.appendChild(note); }
    out = el('p', 'warn', ''); btn(e, report ? 'Report and block' : 'Block ' + o.name, 'go', function (b) { b.disabled = true; rpc('hud_block', { p_user: o.id, p_reason: report ? sel.value : null, p_note: report && note.value.trim() || null }).then(function () { if (talk.who === o) talk = { who: null, L: [] }; gone(o); shut(); X.note = o.name + (report ? ' was reported and blocked.' : ' was blocked.') + ' You can undo a block in Huddle’s settings.'; paint(); }, function (x) { b.disabled = false; out.textContent = why(x); }); }); btn(e, 'Cancel', 'x', shut); e.appendChild(out);
  }
  function go(x, z) { if (C.inside.on || inShop) return; pl.x = x; pl.z = z; pl.v = 0; }
  var down = null; addEventListener('pointerdown', function (e) { down = [e.clientX, e.clientY]; if (card.e && !card.e.contains(e.target)) shut(); }, true);
  addEventListener('click', function (e) { // a click on the picture, not a drag: whoever stands under it
    if (!X.room || !run || uiOpen || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || e.target.closest && e.target.closest('button,a,input,select,textarea,.oc-card,#oc-friends,#menu')) return; var best = null, bd = 1e9;
    for (var id in X.list) { var o = X.list[id], p = o.p; if (!p || !o.shown || o.d > 150) continue; V.set(p.x, p.y, p.z).project(cam); var fy = (1 - V.y) / 2 * innerHeight, h = Math.max(26, fy - o.sy), w = Math.max(22, h * (p.k === 1 ? 0.35 : 1.1)); if (Math.abs(e.clientX - o.sx) < w && e.clientY > o.sy - 26 && e.clientY < fy + 10 && o.d < bd) { best = o; bd = o.d; } }
    if (best) { e.preventDefault(); e.stopPropagation(); meet(best, e.clientX, e.clientY); }
  }, true);

  /* ---------- the FRIENDS panel ---------- */
  var ui = null, tab = 'list', knob = null;
  X.open = function () { if (!ui) { ui = el('div'); ui.id = 'oc-friends'; ui.setAttribute('role', 'dialog'); ui.setAttribute('aria-label', 'Friends in the city'); ['keydown', 'keyup', 'keypress'].forEach(function (t) { ui.addEventListener(t, function (e) { if (t === 'keydown' && e.key === 'Escape') X.close(); e.stopPropagation(); }); }); document.body.appendChild(ui); } for (var k in K) K[k] = 0; ui.style.display = 'flex'; paint(); };
  X.close = function () { if (ui) ui.style.display = 'none'; tab = 'list'; talk = { who: null, L: [] }; if (ui && ui.contains(document.activeElement)) document.activeElement.blur(); };
  function words() { var b = ui && ui.querySelector('.log'); if (!b) return; b.textContent = ''; if (talk.err) b.appendChild(el('p', 'warn', talk.err)); else if (!talk.conv) b.appendChild(el('p', '', 'Opening…')); else if (!talk.L.length) b.appendChild(el('p', '', 'Say hello.')); talk.L.forEach(function (m) { b.appendChild(el('div', m.from === X.room.me.id ? 'me' : '', String(m.body).slice(0, 2000))); }); b.scrollTop = 1e6; }
  function paint() {
    if (knob) { knob.textContent = 'FRIENDS' + (X.unread > 0 ? ' ' + X.unread : ''); knob.classList.toggle('new', X.unread > 0); knob.title = X.unread > 0 ? X.unread + ' new' : 'Friends in the city'; }
    if (!ui || ui.style.display === 'none') return; var ids = Object.keys(X.list), typed = ui.querySelector('.in input'), had = typed && [typed.value, document.activeElement === typed]; ui.textContent = '';
    var h = el('div', 'hd'); if (tab === 'chat' && talk.who) btn(h, '‹', 'x', function () { tab = 'list'; talk = { who: null, L: [] }; paint(); }).setAttribute('aria-label', 'Back'); h.appendChild(el('b', '', tab === 'chat' && talk.who ? talk.who.name : 'Friends in the city')); btn(h, '×', 'x', X.close).setAttribute('aria-label', 'Close'); ui.appendChild(h);
    if (tab === 'chat' && talk.who && X.room) {
      ui.appendChild(el('div', 'log')); var f = el('form', 'in'), i = el('input'); i.maxLength = 500; i.placeholder = 'Message'; i.setAttribute('aria-label', 'Message'); i.disabled = !talk.conv; if (had) i.value = had[0]; f.appendChild(i); var s = el('button', '', 'Send'); s.disabled = !talk.conv; f.appendChild(s); var er = el('p', 'warn', '');
      f.onsubmit = function (e) { e.preventDefault(); var t = i.value.trim(); if (!t) return; i.value = ''; er.textContent = ''; say(t).catch(function (x) { i.value = t; er.textContent = why(x); }); }; ui.appendChild(f); ui.appendChild(er); words(); if (!i.disabled) i.focus(); return;
    }
    var l = el('label', 'sw'), c = el('input'); c.type = 'checkbox'; c.checked = X.on || X.state === 'busy'; c.disabled = X.state === 'busy' && !X.on; c.onchange = function () { X.turn(c.checked).catch(function () {}); }; l.appendChild(c); l.appendChild(el('span', '', 'Meet friends here')); ui.appendChild(l);
    ui.appendChild(el('p', '', 'Friends in this city see where you are, your avatar and your car. Nobody else does.')); if (X.note) ui.appendChild(el('p', 'warn', X.note)); if (!X.on) return;
    if (!ids.length) ui.appendChild(el('p', '', 'None of your friends are in the city right now.'));
    ids.sort(function (a, b) { return X.list[a].d - X.list[b].d; }).forEach(function (id) { var o = X.list[id], r = el('div', 'who'), t = el('div'); t.appendChild(el('b', '', o.name)); t.appendChild(el('i', '', (news[id] ? news[id] + ' new, ' : '') + (o.seen ? where(o) : 'Arriving…'))); r.appendChild(t); btn(r, 'Chat', '', function () { chat(o); }); btn(r, 'More', '', function () { meet(o, innerWidth / 2 - 110, innerHeight / 2 - 100); }); ui.appendChild(r); });
  }

  /* ---------- every frame ---------- */
  var acc = 0, slow = 0;
  C.ticks.unshift(function (dt) { acc += dt; if (!X.room) return; if (dt > 0.0005) { draw(Math.min(0.1, acc)); acc = 0; if ((slow += dt) > 1.5) { slow = 0; if (tab === 'list') paint(); } } else draw(0); });
  setInterval(tell, 100);
  try { if (EV.blips) { var b0 = EV.blips; EV.blips = function (blip) { b0.apply(this, arguments); for (var id in X.list) { var o = X.list[id]; if (o.p) blip(o.p.x, o.p.z, 'hsl(' + o.hue + ',100%,68%)', 5, 'd', 1); } }; } } catch (e) {}
  var n = 0, tm = setInterval(function () { var bar = document.getElementById('oasis-dock'); if (!bar) { if (++n > 240) clearInterval(tm); return; } clearInterval(tm); knob = el('a', 'oc-knob', 'FRIENDS'); knob.href = '#'; knob.onclick = function (e) { e.preventDefault(); if (ui && ui.style.display !== 'none') X.close(); else X.open(); }; bar.insertBefore(knob, bar.firstChild); paint(); }, 250);
  var s0 = null; try { s0 = store().get('v1', null); } catch (e) {} if (s0 && s0.on) { var w = setInterval(function () { if (!run || C.preparing && !C.prepared) return; clearInterval(w); X.turn(true).catch(function () {}); }, 1000); }
})(window.OASIS);
