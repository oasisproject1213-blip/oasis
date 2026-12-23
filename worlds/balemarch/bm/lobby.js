/* =====================================================================================
   BATTLE WORLD · lobby: everything around a battle with other people in it. Setting up a machine clash,
   finding friends who are here, choosing sides, the talk line, and what you see when it is over.
     BM.Lobby.init(ctx, api) · clash() · online() · close() · update(dt) · escape()
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, BM = window.BM, WAR = BM.WAR, P = BM.player, N = BM.Net, V = BM.Versus, H = BM.Hangar, A = K.audio, doc = document, esc = OASIS.util.esc;
  var L = BM.Lobby = { on: false }, el = null, talk = null, page = '', ctx, api, err = null, note = '', busy = false, d = null, side = 0, role = 's', matchN = 0, started = 0, MAX = 8, pt = 0;
  var MODES = { clash: ['Machine clash', 'War machine against war machine. Empty places are filled by the computer.', 'cinderwing'], campaign: ['Campaign together', 'Fight the five lines to the Kiln side by side. One of you can command the army from above.', 'colossus'], skirmish: ['Soldier battle', 'Two sides on foot, one ring to hold. Your war machine comes when you have earned it.', 'stormhart'] };
  var SK = ['Recruit', 'Veteran', 'Merciless'];
  function grounds(m) { return Object.keys(V.GROUNDS).filter(function (g) { var q = V.GROUNDS[g]; return m === 'clash' ? !q.foot : !q.mech; }); }
  function click() { A.tone(420, 0.06, { type: 'square', vol: 0.05 }); }
  function fresh(m) { return { m: m, g: 'ash', n: 2, k: 1, l: 0, r: 0, p: 1, v: 1, t: [], b: [], w: [], q: [] }; }

  L.init = function (c, a) { ctx = c; api = a; el = doc.createElement('div'); el.className = 'bm-lobby'; doc.getElementById('bm').appendChild(el); el.addEventListener('click', press);
    N.onRoster = function () { if (L.on) draw(); }; N.onLost = lost; N.onHost = fromHost; N.onMate = mate; N.onSay = function (p, x) { var m = N.team[p.id]; if (m || L.on) { V.feed('<b class="s' + (m ? m.team : 0) + '">' + esc(p.name || p.handle) + '</b> ' + esc(x), 'say'); A.tone(900, 0.05, { type: 'sine', vol: 0.05 }); } };
    talk = doc.createElement('form'); talk.className = 'bm-talk'; talk.innerHTML = '<input maxlength="200" aria-label="Say something" placeholder="Say something to everyone here" autocomplete="off">'; doc.getElementById('bm').appendChild(talk); var I = talk.firstChild;
    I.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape') shut(); }); I.addEventListener('blur', shut); talk.addEventListener('submit', function (e) { e.preventDefault(); var x = I.value.trim(); shut(); if (x && N.room) N.room.say(x).then(function () { V.feed('<b class="s' + P.team + '">You</b> ' + esc(x), 'say'); }, function (q) { V.feed(esc(q.message || 'That did not get through.')); }); });
    function shut() { talk.classList.remove('on'); I.value = ''; I.blur(); }
    window.addEventListener('beforeunload', function () { N.disconnect(); });
  };
  function show(p) { page = p; if (!L.on) { L.on = true; ctx.setUI(true); el.classList.add('on'); } draw(); }
  function hide() { L.on = false; page = ''; el.classList.remove('on'); }
  L.clash = function () { d = fresh('clash'); side = 0; show('clash'); };
  L.online = function () { err = null; note = ''; show('online'); if (!N.room && !busy) { busy = true; N.connect().then(function () { busy = false; draw(); }, function (e) { busy = false; err = e; draw(); }); } draw(); };
  L.escape = function () { if (!L.on) return false; if (page === 'clash' || page === 'online') back(); return true; };
  function back() { if (page === 'online') N.disconnect(); hide(); api.title(); }

  /* ---------------------------------------------------------------- pages */
  function seg(k, list, cur, off) { return '<div class="seg">' + list.map(function (o) { return '<button data-set="' + k + ':' + o[0] + '"' + (off ? ' disabled' : '') + ' class="' + (String(cur) === String(o[0]) ? 'on' : '') + '">' + esc(o[1]) + '</button>'; }).join('') + '</div>'; }
  function machine() { var id = P.fighter, f = BM.FIGHTERS[id]; return '<div class="mine"><img alt="" src="art/' + id + '.jpg"><div><small>Your war machine</small><b>' + esc(f.name) + '</b><button class="q" data-do="hangar">Change</button></div></div>'; }
  function pickers(host) {
    var o = !host, h = ''; if (d.m !== 'campaign') h += '<label>Ground</label>' + seg('g', grounds(d.m).map(function (g) { return [g, V.GROUNDS[g].name]; }), d.g, o) + '<p class="tip">' + esc(V.GROUNDS[d.g].tip) + '</p>';
    if (d.m === 'clash') h += '<label>Machines on each side</label>' + seg('n', [[1, '1'], [2, '2'], [3, '3'], [4, '4']], d.n, o) + '<label>Computer rivals</label>' + seg('k', SK.map(function (s, i) { return [i, s]; }), d.k, o); return h;
  }
  function draw() {
    if (!L.on) return; var h = '';
    if (page === 'clash') h = '<header><div><small>Machine clash</small><h2>Giants only</h2></div></header><div class="two"><div>' + pickers(true) + '<label>Your side</label>' + seg('s', [[0, V.SIDES[0]], [1, V.SIDES[1]]], side) + '</div><div>' + machine() + '<p class="tip">Every machine is evened out here, so your free colossus can beat a dragon. Repair cores appear inside the ring: whoever reaches one first gets a third of their hull back.</p></div></div><footer><button class="q" data-do="back">Back</button><button data-do="go">Start the clash</button></footer>';
    else if (page === 'online') {
      h = '<header><div><small>Play with friends</small><h2>Who is on the field?</h2></div>' + (N.room ? '<p>Signed in as <b>' + esc(N.room.me.name || N.room.me.handle) + '</b></p>' : '') + '</header>';
      if (busy) h += '<p class="wait">Finding your friends…</p>'; else if (err) h += '<p class="wait">' + esc(err.message || 'The OASIS server did not answer. Try again in a moment.') + '</p>'; else if (N.room) {
        var ps = N.people(), open = ps.filter(function (p) { return p.state && p.state.b === p.id && p.state.d; }), idle = ps.filter(function (p) { return open.indexOf(p) < 0; });
        if (note) h += '<p class="warn" role="status">' + esc(note) + '</p>'; h += open.length ? '<div class="open">' + open.map(function (p) { var q = p.state.d, n = (q.w || []).length, md = MODES[q.m] || MODES.clash; return '<article><div><b>' + esc(md[0]) + '</b><span>' + esc(p.name || p.handle) + (q.m === 'campaign' ? ' · tour ' + (+q.v || 1) : V.GROUNDS[q.g] ? ' · ' + V.GROUNDS[q.g].name : '') + ' · ' + n + (n === 1 ? ' player' : ' players') + (q.l ? ' · already fighting' : '') + '</span></div><button data-join="' + esc(p.id) + '"' + (n >= MAX || !p.near ? ' disabled' : '') + '>' + (n >= MAX ? 'Full' : p.near ? 'Join' : 'Connecting…') + '</button></article>'; }).join('') + '</div>' : '<p class="tip">' + (ps.length ? 'Nobody has opened a battle yet. Open one and your friends will see it here.' : 'None of your Huddle friends are in Battle World right now. Open a battle, then invite them from Huddle: they choose Play with friends and see it here.') + '</p>';
        if (idle.length) h += '<p class="who">Also here: ' + idle.map(function (p) { return '<b>' + esc(p.name || p.handle) + '</b>'; }).join(', ') + '</p>';
        h += '<label>Open a battle</label><div class="modes">' + Object.keys(MODES).map(function (m) { return '<button data-open="' + m + '"><img alt="" src="art/' + MODES[m][2] + '.jpg"><b>' + MODES[m][0] + '</b><span>' + MODES[m][1] + '</span></button>'; }).join('') + '</div>'; }
      h += '<footer><button class="q" data-do="back">Back</button><span>For now you meet people you are friends with in Huddle. Online battles do not pay OASIS Credits.</span>' + (err ? (err.code === 'sign_in' ? '<button data-do="home">Go to the OASIS home screen</button>' : '<button data-do="retry">Try again</button>') : '') + '</footer>';
    } else if (page === 'room') {
      var hs = N.host, me = [{ id: N.me, name: N.room ? N.room.me.name || N.room.me.handle : 'You', side: side, role: role, me: 1 }].concat(N.list().map(function (m) { return { id: m.id, name: m.name, side: m.side, role: m.role }; })), md2 = MODES[d.m];
      h = '<header><div><small>' + (hs ? 'Your battle' : esc(api.who(N.bid)) + '’s battle') + '</small><h2>' + md2[0] + '</h2></div><p>' + me.length + ' of ' + MAX + '</p></header><div class="two"><div>' + (hs ? '<label>Battle</label>' + seg('m', Object.keys(MODES).map(function (m) { return [m, MODES[m][0]]; }), d.m) : '') + '<p class="tip">' + md2[1] + '</p>' + pickers(hs) + '</div><div>';
      function man(q) { return '<p class="' + (q.me ? 'me' : '') + '"><span>' + esc(q.name) + (q.id === N.bid ? ' <em>host</em>' : '') + (d.m === 'campaign' && q.role === 'c' ? ' <em>commander</em>' : '') + '</span></p>'; }
      if (d.m === 'campaign') { var other = me.some(function (q) { return !q.me && q.role === 'c'; }); h += '<div class="side s0"><h4>' + V.SIDES[0] + '</h4>' + me.map(man).join('') + '</div><label>You fight as</label>' + seg('r', [['s', 'Soldier'], ['c', other ? 'Commander (taken)' : 'Commander']], role, false); } else h += '<div class="sides">' + [0, 1].map(function (s) { return '<div class="side s' + s + '"><h4>' + V.SIDES[s] + '</h4>' + me.filter(function (q) { return q.side === s; }).map(man).join('') + (side !== s ? '<button class="q" data-set="s:' + s + '">Move here</button>' : '') + '</div>'; }).join('') + '</div>';
      var short = d.m === 'skirmish' && me.length < 2; h += machine() + '</div></div><footer><button class="q" data-do="leave">Leave</button><span>' + (hs ? (short ? 'A soldier battle needs at least two people.' : 'Friends in Battle World can see this and join, even after it has started.') : 'Waiting for the host to start.') + '</span>' + (hs ? '<button data-do="begin"' + (short ? ' disabled' : '') + '>Start</button>' : '') + '</footer>';
    } else if (page === 'end') { var w = V.score[0] === V.score[1] ? -1 : V.score[0] > V.score[1] ? 0 : 1; h = '<header><div><small>' + esc(V.GROUNDS[V.d.g].name) + '</small><h2>' + (w < 0 ? 'A draw' : w === V.side ? 'Your side won' : 'Your side lost') + '</h2></div></header><div class="res">' + V.table() + '</div><footer><button class="q" data-do="leave">Leave</button><span>' + (N.on && !N.host ? 'The host decides what comes next.' : '') + '</span>' + (N.on ? (N.host ? '<button class="q" data-do="lobby">Change the battle</button><button data-do="begin">Play again</button>' : '') : '<button class="q" data-do="setup">Change the clash</button><button data-do="go">Play again</button>') + '</footer>'; }
    var box = el.querySelector('.box'), y = box ? box.scrollTop : 0; h = '<div class="box ' + page + '">' + h + '</div>'; if (el._h !== h) { el._h = h; el.innerHTML = h; el.firstChild.scrollTop = y; }
  }
  function press(e) {
    var b = e.target.closest('button'); if (!b || b.disabled) return; click(); var s = b.dataset.set, x = b.dataset.do;
    if (b.dataset.open) return host(b.dataset.open); if (b.dataset.join) return join(b.dataset.join);
    if (s) { s = s.split(':'); if (s[0] === 's') { side = +s[1]; N.state.s = side; } else if (s[0] === 'r') { if (s[1] === 'c' && N.list().some(function (m) { return m.role === 'c'; })) return; role = s[1]; N.state.r = role; } else if (s[0] === 'm') { d.m = s[1]; if (grounds(d.m).indexOf(d.g) < 0) d.g = 'ash'; } else d[s[0]] = s[0] === 'g' ? s[1] : +s[1]; if (N.on) tell(); return draw(); }
    if (x === 'back') back(); else if (x === 'hangar') { el.style.display = 'none'; H.open(function () { el.style.display = ''; ctx.setUI(true); draw(); }); } else if (x === 'home') location.href = '../../OASIS.html'; else if (x === 'retry') L.online(); else if (x === 'leave') leave(''); else if (x === 'setup') { V.stop(); api.clear(); show('clash'); } else if (x === 'lobby') { d.l = 0; tell(); toRoom(); } else if (x === 'go') soloClash(); else if (x === 'begin') begin();
  }

  /* ---------------------------------------------------------------- hosting, joining, leaving */
  function tell() { if (N.host) { d.w = [N.me].concat(N.list().map(function (m) { return m.id; })); N.who = d.w; N.state.d = d; } N.state.g = api.might(); N.push(); }
  function host(m) { d = fresh(m); side = 0; role = 's'; N.state.s = 0; N.state.r = 's'; N.live = false; N.enter(m, N.me, true); N.onGuest = guestHeard; tell(); show('room'); }
  function guestHeard() { if (d.m !== N.mode) N.mode = d.m; tell(); if (V.on) V.refill(); }
  function join(id) {
    var p = N.people().filter(function (q) { return q.id === id; })[0]; if (!p || !p.state || !p.state.d) return; var there = {}; N.people().forEach(function (q) { there[q.id] = 1; }); var gone = (p.state.d.w || []).filter(function (w) { return w !== N.me && !there[w]; });
    if (gone.length) { note = 'Someone in that battle is not your Huddle friend yet, so you would not see each other. Add them in Huddle, then join.'; draw(); return; }
    var c = [0, 0]; c[p.state.s === 1 ? 1 : 0]++; N.people().forEach(function (q) { if (q.id !== id && q.state && q.state.b === id) c[q.state.s === 1 ? 1 : 0]++; }); side = p.state.d.m === 'campaign' ? 0 : c[0] <= c[1] ? 0 : 1; role = 's'; N.state.s = side; N.state.r = 's'; N.live = false; d = fresh('clash'); started = 0; N.state.g = api.might(); N.enter(p.state.d.m, id, false); if (page === 'online') show('room');
  }
  function sound(q) { if (!q || typeof q !== 'object' || !MODES[q.m]) return null; var o = fresh(q.m); o.g = V.GROUNDS[q.g] ? q.g : 'ash'; o.n = K.clamp(q.n | 0, 1, 4); o.k = K.clamp(q.k | 0, 0, 2); o.l = q.l ? 1 : 0; o.r = q.r | 0; o.p = K.clamp(q.p | 0, 1, 5); o.v = K.clamp(q.v | 0, 1, 99); o.w = (Array.isArray(q.w) ? q.w : []).filter(function (x) { return typeof x === 'string'; }).slice(0, 16); o.t = (Array.isArray(q.t) ? q.t : []).filter(function (r) { return Array.isArray(r) && typeof r[0] === 'string'; }).map(function (r) { return [r[0], r[1] | 0, r[2] | 0, String(r[3] || '').slice(0, 40), r[4] === 1 ? 1 : 0]; }); o.b = (Array.isArray(q.b) ? q.b : []).filter(Array.isArray); return o; }
  function fromHost(q) {                                  // the host changed something: settings, a start, a score
    q = sound(q); if (!q) return; var was = d; d = q; N.who = d.w; N.mode = d.m; if (d.m === 'campaign') { side = 0; if (N.state.s) { N.state.s = 0; N.push(); } }
    if (d.l && d.r !== started) { started = d.r; play(); } else if (!d.l && was && was.l) toRoom(); else if (V.on) { V.d = d; } if (d.l && d.m === 'campaign' && api.follow) api.follow(d); if (L.on) draw();
  }
  function begin() { if (!N.host) return; d.l = 1; d.r = ++matchN; d.b = []; d.t = [[N.me, 0, 0, N.room.me.name || N.room.me.handle, side]].concat(N.list().map(function (m) { return [m.id, 0, 0, m.name, m.side]; })); if (d.m === 'campaign') { var c = api.campaign(); d.p = c.phase; d.v = c.tour; } N.mode = d.m; tell(); play(); }
  function soloClash() { d.l = 1; d.b = []; d.t = [['me', 0, 0, 'You', side]]; play(); }
  function play() {
    var again = V.on; if (again) V.stop(); hide(); api.leaveTitle(); N.live = true; N.header = null; if (d.m === 'campaign') { if (N.on) N.header = N.host ? api.header : null; N.onClock = api.clock; fresh2(); api.startCampaign(d, role, N.guest); return; }
    api.field(d.g, d.m); N.header = V.header; N.onClock = function (q, k) { if (k === 'v') V.clock(q); }; V.onOver = function () { show('end'); P.control = false; }; ctx.setUI(false); fresh2(); V.start(d, side, ctx);
  }
  function fresh2() { N.list().forEach(function (m) { m.at = N.clk; m.warn = 0; }); }
  function toRoom() { if (V.on) V.stop(); N.live = false; N.header = null; api.clear(); show('room'); }
  function mate(m, what) {
    if (what === 'join') { if (!N.host || !d) return; if (V.on && !d.t.some(function (r) { return r[0] === m.id; })) BM.later(0.6, function () { if (!N.team[m.id]) return; d.t.push([m.id, 0, 0, m.name, m.side]); V.refill(); tell(); }); else tell(); if (N.live) V.feed('<b class="s0">' + esc(m.name) + '</b> joined'); }
    else { if (N.live) V.feed('<b class="s0">' + esc(m.name) + '</b> left'); if (N.host && d) { d.t = d.t.filter(function (r) { return r[0] !== m.id; }); if (V.on) { V.d = d; V.refill(); } tell(); } }
    if (L.on) draw();
  }
  function leave(why) { if (V.on) V.stop(); var was = N.on; N.exit(); N.live = false; api.clear(); api.home(); if (was) { hide(); if (N.room) L.online(); else api.title(); } else { hide(); api.title(); } if (why) ctx.hud.toast(esc(why)); }
  function lost(why) { if (!N.on) { if (L.on && page === 'online') { err = { message: why || 'You are no longer connected.' }; draw(); } return; } leave(why || 'The connection was lost, so you left the battle.'); }
  L.leave = leave;
  L.inBattle = function () { return !L.on && (V.on || N.on && N.live); };
  L.update = function (dt) {
    if (L.on && page === 'room' || page === 'online') { pt -= dt; if (pt <= 0) { pt = 1; draw(); } } if (!L.inBattle() || !N.on) return; var I = ctx.input; if (I.hit('Enter') && !BM.G.cine) { talk.classList.add('on'); talk.firstChild.focus(); }
    if (I.hit('KeyB') && P.alive && !WAR.command) { var q = P.aimPoint(420); N.event('ping', q.x, q.z, q.y); ping(P.team, q.x, q.y, q.z, 'You'); }
    N.pt = (N.pt || 0) - dt; if (N.pt <= 0) { N.pt = 2; N.list().forEach(function (m) { var q = N.clk - m.at > 6; if (q !== m.quiet) { m.quiet = q; if (q && !m.warn) { m.warn = 1; V.feed('<b class="s0">' + esc(m.name) + '</b> has a weak connection or is away'); } } }); }
  };
  function ping(team, x, y, z, who) { if (team !== P.team) return; var i = 0; (function go() { BM.FX.ring(x, Math.max(y, BM.height(x, z)) + 0.7, z, 7, 0.5, 2, 1.9, 0.9); BM.FX.tracer(x, y + 60, z, x, y, z, 0, 160, 2.4); if (++i < 5) BM.later(0.7, go); })(); A.tone(990, 0.1, { type: 'sine', vol: 0.07 }); A.tone(1320, 0.12, { type: 'sine', vol: 0.06, delay: 0.09 }); if (who !== 'You') V.feed('<b class="s0">' + esc(who) + '</b> marked a spot'); }
  L.event = function (m, k, x, z, y) { if (k === 'ping') ping(m.team, x, K.clamp(y, -60, 500), z, m.name); };
  L.dev = { get d() { return d; }, get page() { return page; }, host: host, join: join, begin: begin, press: press, draw: draw, set side(s) { side = s; N.state.s = s; N.push(); }, set role(r) { role = r; N.state.r = r; N.push(); } };
})();
