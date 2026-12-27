/* =====================================================================================
   THE TRAVELLER  ·  who you are across every world
   One life, read from what you actually do: every OASIS Credit a world pays you and every
   deed it reports becomes part of the same person. Nothing here needs a world to change:
   the shared wallet ledger already records it (even for worlds that don't load this file).

     resonance   your level across OASIS         attunement  how well each world knows you (0..1)
     rungs       your rank. Levels fill a rung; only a crossing (a trial on the Underside, the far
                 face of the strip) carries you up to the next
     calling     a power of your own, shown to you at the first crossing. It gives, and it asks a price
     keepsakes   things won on the Underside that stay with you in every world. Three can be worn
     holds       a place of your own in each world: pays tribute, and can be pressed when trouble comes
     boons       bonuses earned in one world and felt in the others
     The Seam    the story that runs through all of them, in eight chapters
     letters     errands from wayfarers, who remember what you did
     cargo       goods bought in one world and sold in another
     overlay     the mark your deeds leave on a world's vigor, peace and wonder (fades over days)
   Needs core, account, wallet, universe.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var U = OASIS.universe, A = OASIS.account, W = U.WORLDS, clamp = OASIS.util.clamp, DAY = 86400000;
  var KEY = 'universe.v1';
  function skey() { return A ? A.key('save.' + KEY) : 'save.' + KEY; }       // under save.*, so a guest's progress moves into their first O-Account
  function blank() { return { v: 1, xp: 0, seen: 0, seenIds: [], count: {}, deeds: {}, visits: {}, gates: 0, here: null, cargo: {}, paid: {}, traded: 0, profit: 0, moved: {}, over: {}, bond: {}, letters: [], done: 0, ch: 0, log: [], lvl: 1, rung: 0, trials: 0, calling: null, keep: [], worn: [], holds: {}, bestTrial: 0, born: Date.now() }; }
  var T = null;
  function load() { T = Object.assign(blank(), OASIS.store.get(skey(), {})); tidy(); }
  /* a world that has been taken out of OASIS (DIGITAL WILDS, Dec 2026) leaves nothing broken behind: goods from it are
     bought back at what you paid, a hold there is bought back, letters about it are dropped, and a calling it gave you is chosen again on your next crossing */
  function tidy() {
    var refund = 0, ch = false;
    Object.keys(T.cargo).forEach(function (g) { if (U.GOODS[g]) return; refund += Math.round(T.paid[g] || 0); delete T.cargo[g]; delete T.paid[g]; ch = true; });
    var n = T.letters.length; T.letters = T.letters.filter(function (l) { return (!l.w || W[l.w]) && (!l.g || U.GOODS[l.g]); }); if (T.letters.length !== n) ch = true;
    if (T.calling && CALLINGS && !CALLINGS[T.calling]) { T.calling = null; ch = true; }
    Object.keys(T.holds || {}).forEach(function (h) { if (W[h]) return; refund += 300; delete T.holds[h]; ch = true; });
    if (T.here && !W[T.here]) { T.here = null; ch = true; }
    if (!ch) return; save();
    if (refund > 0) setTimeout(function () { if (OASIS.wallet && OASIS.wallet.earn) OASIS.wallet.earn(refund, 'Goods bought back from a closed world', 'oasis'); }, 0);
  }
  function save() { OASIS.store.set(skey(), T); }
  load();
  window.addEventListener('storage', function (e) { if (e.key === 'oasis.' + skey()) load(); });

  /* ---------------------------------------------------------------- level */
  /* the ladder: a rung's level cap, and what passing into it feels like */
  var RUNGS = [
    { t: 'Unlit',       cap: 4,  x: 'One of the billions who cross without noticing.' },
    { t: 'Kindled',     cap: 9,  x: 'You have seen the far face of the strip and come back. Something came back with you.' },
    { t: 'Tempered',    cap: 15, x: 'Doors in strange towns open a little before you knock.' },
    { t: 'Unmoored',    cap: 22, x: 'You no longer belong to the world you were born in. It minds less than you expected.' },
    { t: 'Luminous',    cap: 30, x: 'Wardens know your step. Some of them stand up.' },
    { t: 'Starbraided', cap: 40, x: 'Three worlds would go to war for you. None of them would ask.' },
    { t: 'Boundless',   cap: 60, x: 'There is no rung above this one. There may be a door.' }
  ];
  function need(l) { return Math.round(60 * Math.pow(l - 1, 1.55)); }
  function levelOf(xp) { var l = 1; while (l < 60 && xp >= need(l + 1)) l++; return l; }
  function gain(xp) {
    T.xp += xp; var cap = RUNGS[T.rung].cap, l = Math.min(levelOf(T.xp), cap);
    if (l > T.lvl) { T.lvl = l; OASIS.emit('universe', { type: 'level', level: l, title: me.title() }); if (l >= cap && T.rung < RUNGS.length - 1) OASIS.emit('universe', { type: 'crossing-ready', rung: T.rung + 1, title: RUNGS[T.rung + 1].t }); }
  }
  function note(text, world) { T.log.push({ at: Date.now(), t: text, w: world || null }); if (T.log.length > 60) T.log = T.log.slice(-60); }

  /* ---------------------------------------------------------------- reading the ledger */
  function raw() { var k = 'wallet.v1'; return OASIS.store.get(A ? A.key(k) : k, null) || { tx: [], keys: {} }; }
  function ingest() {
    var w = raw(), fresh = [];
    w.tx.forEach(function (t) { if (t.at >= T.seen && t.amount > 0 && T.seenIds.indexOf(t.id) < 0) fresh.push(t); });
    if (!fresh.length) return;
    fresh.forEach(function (t) {
      if (t.at > T.seen) { T.seen = t.at; T.seenIds = []; } if (t.at === T.seen) T.seenIds.push(t.id);
      var id = U.canon(t.world); if (!W[id]) return;
      T.count[id] = (T.count[id] || 0) + 1; T.visits[id] = T.visits[id] || t.at;
      if (/^discover:/.test(t.id)) { T.count[id]--; return; }                    // opening a card isn't a deed
      gain(8 + Math.min(80, t.amount)); push(id, [0.25, 0.3, 0.2]);
      note(String(t.reason).replace(/NEON CITY|CYBER CITY/g, 'OASIS CITY'), id);
    });
    check(); save();
  }
  function keysOf(id) {
    var out = [], w = raw().keys || {}, ids = id === 'neon-city' ? ['neon-city', 'neon-district'] : [id];
    Object.keys(w).forEach(function (k) { ids.forEach(function (x) { if (k.indexOf(x + ':') === 0) out.push(k.slice(x.length + 1)); }); });
    Object.keys(T.deeds).forEach(function (k) { ids.forEach(function (x) { if (k.indexOf(x + ':') === 0) out.push(k.slice(x.length + 1)); }); });
    return out;
  }

  /* ---------------------------------------------------------------- attunement and boons */
  var FULL = { 'neon-city': 34, 'shattered-expanse': 42, 'crownlands': 24, 'pelagic-frontier': 52, 'aetherreach': 60, 'farpoint': 36, 'land-of-the-gods': 44, 'balemarch': 30 };
  var RANKS = [[0, 'Unknown'], [0.02, 'Newcomer'], [0.15, 'Familiar face'], [0.35, 'Trusted'], [0.6, 'One of us'], [0.85, 'Legend']];
  var BOON = {   // which world teaches what
    might:   { t: 'Might',   x: 'hit harder',                  from: { 'crownlands': 1, 'balemarch': 0.8 } },
    guard:   { t: 'Guard',   x: 'shrug off more',              from: { 'shattered-expanse': 1, 'land-of-the-gods': 0.6, 'balemarch': 0.6 } },
    haste:   { t: 'Haste',   x: 'move and fly faster',         from: { 'aetherreach': 1, 'neon-city': 0.6 } },
    breath:  { t: 'Breath',  x: 'last longer, dive deeper',    from: { 'pelagic-frontier': 1, 'aetherreach': 0.4 } },
    fortune: { t: 'Fortune', x: 'find and earn more',          from: { 'neon-city': 1, 'shattered-expanse': 0.5 } },
    insight: { t: 'Insight', x: 'learn faster, see further',   from: { 'farpoint': 1, 'land-of-the-gods': 0.8 } }
  };
  var attCache = {}, attAt = 0;
  function attune(id) {
    id = U.canon(id); if (Date.now() - attAt > 1500) { attCache = {}; attAt = Date.now(); }
    if (attCache[id] == null) attCache[id] = clamp((keysOf(id).length + Math.max(0, (T.count[id] || 0) - keysOf(id).length) * 0.25) / (FULL[id] || 40), 0, 1);
    return attCache[id];
  }
  function rank(id) { var a = attune(id), r = RANKS[0][1]; RANKS.forEach(function (x) { if (a >= x[0]) r = x[1]; }); return r; }
  U.boons = function () {
    var o = {}; Object.keys(BOON).forEach(function (b) { var v = 0, f = BOON[b].from; for (var w in f) v += f[w] * attune(w) * 0.2; v += T.ch * 0.006 + T.rung * 0.012; worn().forEach(function (k) { if (k.b === b) v += k.v; }); if (T.calling && CALLINGS[T.calling].m[b]) v += CALLINGS[T.calling].m[b]; o[b] = Math.round(clamp(v, 0, 0.3) * 1000) / 1000; });
    return o;
  };

  /* ---------------------------------------------------------------- callings: what you turn out to be.
     Chosen by how you have actually lived: the world that knows you best names it. p = the power on the Underside */
  var CALLINGS = {
    'neon-city':         { t: 'The Afterimage',  p: 'afterimage', x: 'Step out of yourself. What you leave behind draws every eye, then burns.', y: 'You are never quite sure which one of you slept.', m: { haste: 0.06, guard: -0.02 } },
    'shattered-expanse': { t: 'The Glasswalker', p: 'glass',      x: 'Raise a ring of storm-glass that turns blows and cuts what comes close.', y: 'You are always a little thirsty.', m: { guard: 0.07, breath: -0.02 } },
    'crownlands':        { t: 'The Oathbearer',  p: 'oath',       x: 'Drive your blade into the ground and the ground takes your side.', y: 'You cannot break a promise. It has been tried.', m: { might: 0.07, haste: -0.02 } },
    'pelagic-frontier':  { t: 'The Undertow',    p: 'undertow',   x: 'Open a depth in the air that pulls everything toward it.', y: 'Your footprints are wet. Nobody can explain it.', m: { breath: 0.08, haste: -0.02 } },
    'aetherreach':       { t: 'The Windwritten', p: 'wind',       x: 'Leap as if the ground had let go, and come down like weather.', y: 'You have not cast a full-weight shadow in years.', m: { haste: 0.07, might: -0.02 } },
    'farpoint':          { t: 'The Stillness',   p: 'still',      x: 'Everything slows but you.', y: 'You hear clocks. All of them.', m: { insight: 0.08, fortune: -0.02 } },
    'land-of-the-gods':  { t: 'The Lampbearer',  p: 'lamp',       x: 'Lift a light that mends you and unmakes the dark.', y: 'You cannot walk past anyone in need. It makes you late.', m: { guard: 0.04, insight: 0.04, fortune: -0.02 } },
    'balemarch':         { t: 'The Vanguard',    p: 'barrage',    x: 'Point, and somewhere far behind you the guns answer.', y: 'You wake at four, every morning, and listen for it.', m: { might: 0.05, guard: 0.03, insight: -0.02 } }
  };

  /* ---------------------------------------------------------------- keepsakes: bound to you, felt everywhere */
  var KIND = [['blade', 'might'], ['mantle', 'guard'], ['boots', 'haste'], ['vial', 'breath'], ['coin', 'fortune'], ['lens', 'insight'], ['bell', 'might']];
  var FROM = {
    'neon-city': ['Skyline', 'Rain-lit', 'Last-train'], 'shattered-expanse': ['Sunken', 'Duneborn', 'Nine-well'], 'crownlands': ['Hearthmoor', 'Oathworn', 'Winter-forged'],
    'pelagic-frontier': ['Drowned', 'Trench-sung', 'Saltmere'], 'aetherreach': ['Kith-wound', 'Skyfallen', 'Thornrest'], 'farpoint': ['Quiet', 'Scatter-burnt', 'Lantern'], 'land-of-the-gods': ['Lamplit', 'Pilgrim\'s', 'Thunder-touched'], 'balemarch': ['Kiln-scarred', 'Company', 'Last-trench']
  };
  var GRADE = [['plain', '#c9ced8'], ['fine', '#7dd8a8'], ['rare', '#6fb6ff'], ['storied', '#c79bff'], ['singular', '#ffce6b']];
  function worn() { return T.worn.map(function (id) { return T.keep.find(function (k) { return k.id === id; }); }).filter(Boolean); }
  function forge(world, rung, luck, warden) {
    var s = U.hash(T.trials * 97 + 13, Date.now() & 0xffff, T.keep.length), kd = warden ? KIND[6] : KIND[s % 6], n = FROM[world] || FROM.crownlands;
    var g = clamp(Math.floor(U.rnd(s, 2, 2) * 1.8 + luck * 1.7 + rung * 0.35), 0, 4);
    var k = { id: 'k' + Date.now().toString(36) + (s % 1296).toString(36), kind: kd[0], b: kd[1], w: world, g: g, v: Math.round((0.015 + g * 0.012 + rung * 0.004) * 1000) / 1000, at: Date.now() };
    k.name = n[(s >>> 8) % n.length] + ' ' + kd[0]; if (warden) { k.warden = warden; k.name = warden + '\'s bell'; k.g = Math.max(2, g); }
    T.keep.push(k); if (T.keep.length > 40) { var drop = T.keep.slice().sort(function (a, b) { return a.g - b.g || a.at - b.at; }).find(function (x) { return T.worn.indexOf(x.id) < 0; }); T.keep.splice(T.keep.indexOf(drop), 1); }
    if (T.worn.length < 3) T.worn.push(k.id); return k;
  }

  /* ---------------------------------------------------------------- holds: somewhere to come back to */
  var HOLDS = {
    'neon-city': ['The Dry Rooftop', 'Forty floors up, one of the few places in the city the rain has never found.'],
    'shattered-expanse': ['The Ninth Well', 'Eight are dry. People will sit in your shade and call you by your first name.'], 'crownlands': ['Candlewick Keep', 'Three towers, one roof between them, and a view of everyone who might be coming.'],
    'pelagic-frontier': ['Lantern Rock', 'A light, a jetty and a kettle. Boats steer by all three.'], 'aetherreach': ['The Tethered Garden', 'A small isle on a long rope. It would like to leave. It hasn\'t yet.'], 'farpoint': ['Berth Eleven', 'A room with one round window. The view changes every ninety minutes.'],
    'land-of-the-gods': ['The Pilgrims\' Rest', 'Twelve cots and a lamp in the window, one day below the snow line. Nobody is asked to pay. Somehow there is always enough.'],
    'balemarch': ['The Quiet Dugout', 'Four bunks, a stove and a door that shuts. Nobody has ever been hit in it. Nobody says so out loud.']
  };
  tidy();   // again, now that the callings table above exists
  function holdCost(id) { return 300 + Object.keys(T.holds).length * 250; }
  function hold(id) {
    var d = HOLDS[id]; if (!d) return null; var h = T.holds[id], o = { world: id, name: d[0], text: d[1], owned: !!h, cost: holdCost(id), can: T.rung >= 1 && attune(id) >= 0.15 };
    if (h) {
      var ev = U.events(id).find(function (e) { return (e.mods.danger || 1) >= 1.3 && e.start > h.at; });
      o.pressed = ev && h.held !== ev.uid ? ev : null;                                   // a deed done here while trouble lasts lifts it
      if (ev && (T.count[id] || 0) > (h.seen && h.seen.uid === ev.uid ? h.seen.n : 1e9)) { h.held = ev.uid; o.pressed = null; push(id, [1, 3, 0]); save(); }
      else if (ev && !(h.seen && h.seen.uid === ev.uid)) { h.seen = { uid: ev.uid, n: T.count[id] || 0 }; save(); }
      o.tribute = Math.floor(clamp((Date.now() - h.paid) / DAY, 0, 4) * (12 + U.world(id).vigor * 0.35 + T.rung * 5)); if (o.pressed) o.tribute = Math.floor(o.tribute / 2);
    }
    return o;
  }

  /* ---------------------------------------------------------------- the player's mark on a world */
  function push(id, d) {
    var o = T.over[id] || { at: Date.now(), v: [0, 0, 0] }, k = Math.pow(0.5, (Date.now() - o.at) / (3 * DAY));
    T.over[id] = { at: Date.now(), v: o.v.map(function (x, i) { return clamp(x * k + (d[i] || 0), -20, 20); }) };
  }
  U.setOverlay(function (id) { var o = T.over[id]; if (!o) return null; var k = Math.pow(0.5, (Date.now() - o.at) / (3 * DAY)); return o.v.map(function (x) { return x * k; }); });

  /* a world reports something worth remembering that has no credits attached */
  U.deed = function (id, label, o) {
    o = o || {}; var w = U.canon(o.world || (OASIS.Kit && OASIS.Kit.world.id) || 'oasis'); if (!W[w]) return false;
    var k = w + ':' + id, first = !T.deeds[k]; T.deeds[k] = (T.deeds[k] || 0) + 1; T.count[w] = (T.count[w] || 0) + 1;
    var wt = clamp(o.weight || 2, 1, 10); gain(first ? 10 + wt * 8 : 2 + wt); attAt = 0;
    push(w, [o.vigor || 0.3, o.peace || 0.3, o.wonder || 0.2]);
    if (first && label) { note(label, w); OASIS.emit('universe', { type: 'deed', world: w, id: id, label: label }); }
    check(); save(); return first;
  };

  /* ---------------------------------------------------------------- THE SEAM */
  var SEAM = [
    { t: 'A loose thread', x: 'OASIS is one strip with one side, and every world sits on it. That is what Ilvane says, anyway. She mends nets on the Vellani isles and says something else is fraying.',
      y: 'You feel it as you cross: a tug, like a sleeve caught on a nail.', g: [{ visits: 2, t: 'Set foot in two different worlds' }, { gates: 1, t: 'Walk through a gateway' }] },
    { t: 'What the city kept', x: 'The city throws nothing away. Somewhere in its old signal towers is a recording of the last time the seam moved.',
      y: 'Static, then breathing, then a voice counting worlds. It gets to nine, and stops as though surprised.', g: [{ w: 'neon-city', n: 3, t: 'Do three things worth paying for in OASIS CITY' }] },
    { t: 'Steel remembers', x: 'The smiths of Hearthmoor fold a hair of starmetal into every royal blade. None of them know why. Their grandmothers insisted.',
      y: 'The blade hums when you hold it toward the lane. It is pointing at the sea.', g: [{ w: 'crownlands', n: 4, t: 'Earn four deeds in CROWNLANDS' }, { trades: 1, t: 'Sell goods from one world in another' }] },
    { t: 'The note in the trench', x: 'Saltmere\'s divers have a word for the song in the Sunless Trench. It means "needle".',
      y: 'It is not singing to you. It is keeping time.', g: [{ w: 'pelagic-frontier', n: 6, t: 'Earn six deeds in PELAGIC FRONTIER' }, { letters: 1, t: 'Answer a wayfarer\'s letter' }] },
    { t: 'Eight stones, one word', x: 'The Echo Stones of Ul-Varesh each hold a piece of a single word. The houses have been arguing about the pronunciation for six hundred years.',
      y: 'The word is a stitch. You could swear the sand leaned in to hear it.', g: [{ w: 'shattered-expanse', re: '^echo-', n: 4, t: 'Listen to four Echo Stones in SHATTERED EXPANSE' }] },
    { t: 'High thread', x: 'Up on the wind rivers, Ilvane shows you the seam at last: a line in the sky you have been looking past your whole life.',
      y: 'It runs from here to the dark past the Scatter, and it is pulling loose from that end.', g: [{ w: 'aetherreach', re: '^isle-', n: 8, t: 'Discover eight isles in AETHERREACH' }, { letters: 3, t: 'Answer three letters in all' }] },
    { t: 'Nine seconds', x: 'The signal at Farpoint is nine seconds long. Nine worlds. One second each, and a pause at the end, for an answer.',
      y: 'You answer. There is a very long quiet. Then, for the first time, a tenth second.', g: [{ w: 'farpoint', n: 8, t: 'Earn eight deeds in FARPOINT' }, { w: 'farpoint', re: '^land-', n: 3, t: 'Land on three worlds beyond the Scatter' }] },
    { t: 'The mending', x: 'It takes one stitch from every world, and someone each of them would trust to make it. Ilvane hands you the needle. "Well," she says. "Who else has been everywhere?"',
      y: 'It holds. Every lane lights at once, and across nine worlds people look up without knowing why.', g: [{ trusted: 5, t: 'Be Trusted in five worlds' }] }
  ];
  function goal(g) {
    var have = 0, want = 1;
    if (g.visits) { have = Object.keys(T.visits).length; want = g.visits; }
    else if (g.gates) { have = T.gates; want = g.gates; }
    else if (g.trades) { have = T.traded; want = g.trades; }
    else if (g.letters) { have = T.done; want = g.letters; }
    else if (g.trusted) { have = U.IDS.filter(function (i) { return attune(i) >= 0.35; }).length; want = g.trusted; }
    else if (g.w) { var ks = keysOf(g.w); if (g.re) { var re = new RegExp(g.re); have = ks.filter(function (k) { return re.test(k); }).length; } else have = Math.max(ks.length, T.count[g.w] || 0); want = g.n; }
    return { text: g.t, have: Math.min(have, want), want: want, world: g.w || null, done: have >= want };
  }
  function seam() {
    var c = SEAM[T.ch];
    return { index: T.ch, total: SEAM.length, complete: T.ch >= SEAM.length, title: c ? c.t : 'Mended', text: c ? c.x : 'Every lane is lit. The strip has one side again.', goals: c ? c.g.map(goal) : [], ready: !!c && c.g.every(function (g) { return goal(g).done; }), past: SEAM.slice(0, T.ch).map(function (p) { return { title: p.t, text: p.y }; }) };
  }
  var told = -1;
  function check() { var s = seam(); if (s.ready && told !== T.ch) { told = T.ch; OASIS.emit('universe', { type: 'chapter-ready', index: T.ch, title: s.title }); } letters(); }
  function weave() {
    var s = seam(); if (!s.ready) return null; var c = SEAM[T.ch], n = T.ch + 1, pay = 60 + n * 30;
    T.ch = n; told = -1; gain(80 + n * 60); note('The Seam: ' + c.t); save();
    OASIS.wallet.earn(pay, 'The Seam, chapter ' + n + ': ' + c.t, 'oasis', 'seam:' + n);
    OASIS.emit('universe', { type: 'chapter', index: n, title: c.t, text: c.y });
    return { title: c.t, text: c.y, pay: pay, last: n >= SEAM.length };
  }

  /* ---------------------------------------------------------------- letters from wayfarers */
  var OPEN = ['Friend,', 'You don\'t know me.', 'Quickly, before the lane closes:', 'I was told you go places.', 'No hurry. Well, some hurry.'];
  var KNOWN = ['You again. Good.', 'I still tell people about last time.', 'Who else would I write to?', 'I saved you the easy one. It isn\'t easy.'];
  function makeLetter(day, slot) {
    var U1 = U.IDS.filter(function (i) { return !W[i].soon; }), s = day * 10 + slot;
    var who = U.hash(s, 11, 1) % U.PEOPLE.length, p = U.PEOPLE[who], kind = ['deeds', 'carry', 'event'][U.hash(s, 12, 1) % 3], L = { id: s, who: who, day: day, st: 'new' };
    var live = U.events().filter(function (e) { return !W[e.world].soon && e.left > 8; });
    if (kind === 'event' && !live.length) kind = 'deeds';
    if (kind === 'event') {
      var e = live[U.hash(s, 13, 1) % live.length]; L.k = 'visit'; L.w = e.world; L.pay = 25;
      L.body = 'They are saying "' + e.title + '" about ' + W[e.world].name + ' and I can\'t get there. Go and stand in it for me, would you? I only want to know it\'s real.';
      L.goal = 'Visit ' + W[e.world].name;
    } else if (kind === 'carry') {
      var gk = Object.keys(U.GOODS), g = gk[U.hash(s, 14, 1) % gk.length], G = U.GOODS[g], to = U1.filter(function (i) { return i !== G.from; }); to = to[U.hash(s, 15, 1) % to.length];
      L.k = 'carry'; L.w = to; L.g = g; L.n = 2 + U.hash(s, 16, 1) % 3; L.pay = Math.round(G.base * L.n * 1.7 + 20);
      L.body = 'I need ' + L.n + ' of ' + G.name.toLowerCase() + ' brought to ' + W[to].name + '. I\'d go myself, but I owe someone there an apology and I haven\'t written it yet.';
      L.goal = 'Bring ' + L.n + ' ' + G.name + ' to ' + W[to].name;
    } else {
      var w = U1[U.hash(s, 17, 1) % U1.length]; L.k = 'deeds'; L.w = w; L.n = 1 + U.hash(s, 18, 1) % 2; L.pay = 30 + L.n * 15;
      L.body = 'Things in ' + W[w].name + ' are ' + U.world(w).mood + '. Do something there that people will talk about. ' + (L.n > 1 ? 'Twice, if you can stand it.' : 'Once is plenty.');
      L.goal = L.n + (L.n > 1 ? ' new deeds in ' : ' new deed in ') + W[w].name;
    }
    var b = T.bond[who] || 0; L.hello = (b ? KNOWN : OPEN)[U.hash(s, 19, 1) % (b ? KNOWN : OPEN).length];
    L.name = p[0]; L.trade = p[2]; return L;
  }
  function letters() {
    var day = U.now().day, ch = false;
    T.letters = T.letters.filter(function (l) { return l.st === 'open' ? day - l.day < 5 : day - l.day < 2; });
    for (var s = 0; s < 2; s++) if (!T.letters.some(function (l) { return l.id === day * 10 + s; })) { T.letters.push(makeLetter(day, s)); ch = true; }
    T.letters.forEach(function (l) {
      if (l.st !== 'open') return; var ok = l.k === 'visit' ? T.here === l.w && l.went : l.k === 'deeds' ? (T.count[l.w] || 0) - l.from >= l.n : (T.cargo[l.g] || 0) >= l.n && T.here === l.w;
      if (ok && !l.ready) { l.ready = 1; ch = true; OASIS.emit('universe', { type: 'letter-ready', letter: l }); } else if (!ok && l.ready) { l.ready = 0; ch = true; }
    });
    if (ch) save(); return T.letters;
  }
  function letterProgress(l) { if (l.k === 'deeds') return l.st === 'open' ? [Math.min(l.n, (T.count[l.w] || 0) - l.from), l.n] : [0, l.n]; if (l.k === 'carry') return [Math.min(l.n, T.cargo[l.g] || 0), l.n]; return [l.ready ? 1 : 0, 1]; }

  /* ---------------------------------------------------------------- cargo */
  function cap() { return 8 + T.lvl * 2; }
  function held() { var n = 0; for (var g in T.cargo) n += T.cargo[g]; return n; }
  function slip(w, g) { var m = T.moved[w + ':' + g]; return m ? m.n * Math.pow(0.5, (Date.now() - m.at) / DAY * 2) : 0; }   // your own buying pushes a price up, selling pushes it down
  function moved(w, g, n) { T.moved[w + ':' + g] = { at: Date.now(), n: slip(w, g) + n }; }
  function quote(w, g) { var p = U.price(w, g), s = clamp(1 + slip(w, g) * 0.03, 0.4, 2.2); return { buy: Math.max(2, Math.ceil(p * s * 1.04)), sell: Math.max(1, Math.floor(p * s * 0.94)) }; }

  var me = OASIS.traveller = {
    BOON: BOON,
    level: function () { return T.lvl; }, xp: function () { return T.xp; },
    progress: function () { if (me.crossingReady()) return { into: 1, span: 1, f: 1 }; var a = need(T.lvl), b = need(T.lvl + 1); return { into: T.xp - a, span: b - a, f: clamp((T.xp - a) / (b - a), 0, 1) }; },
    title: function () { return T.ch >= SEAM.length ? 'The Mender' : RUNGS[T.rung].t; },
    RUNGS: RUNGS, CALLINGS: CALLINGS, GRADE: GRADE, KIND: KIND,
    rung: function () { return T.rung; }, rungInfo: function () { return RUNGS[T.rung]; }, calling: function () { return T.calling ? Object.assign({ from: T.calling }, CALLINGS[T.calling]) : null; },
    /* a crossing is open once the rung is full. Descents (practice, for keepsakes) are always open. */
    crossingReady: function () { return T.rung < RUNGS.length - 1 && T.lvl >= RUNGS[T.rung].cap; }, trials: function () { return T.trials; },
    trialSeed: function () { return U.hash(T.born & 0xffffff, T.trials, 4242); },
    /* the Underside reports back. r: { world, won, crossing, depth, luck 0..1, warden } */
    trialDone: function (r) {
      T.trials++; T.bestTrial = Math.max(T.bestTrial, r.depth || 0); var out = { xp: 0, keep: null, rung: null, calling: null };
      out.xp = Math.round((r.won ? 60 : 12) * (1 + T.rung * 0.3) + (r.depth || 0) * 4);
      if (r.won) out.keep = forge(r.world, T.rung, r.luck || 0, r.warden && U.rnd(T.trials, 7, 7) < (r.crossing ? 1 : 0.22) ? r.warden : null);
      if (r.won && r.crossing && me.crossingReady()) {
        T.rung++; out.rung = RUNGS[T.rung];
        if (!T.calling) { var best = null, bv = -1; U.IDS.forEach(function (i) { var a = attune(i) + (T.count[i] || 0) * 0.002; if (a > bv) { bv = a; best = i; } }); T.calling = best; out.calling = me.calling(); }
        note('Crossed over and came back ' + out.rung.t); OASIS.emit('universe', { type: 'rung', rung: T.rung, title: out.rung.t });
      }
      push(r.world, r.won ? [0.5, 2.5, 1] : [0, 0, 0.5]); gain(out.xp); attAt = 0; check(); save(); return out;
    },
    keepsakes: function () { return T.keep.slice().sort(function (a, b) { return b.g - a.g || b.v - a.v; }); }, worn: worn,
    wear: function (id) { var i = T.worn.indexOf(id); if (i >= 0) T.worn.splice(i, 1); else { if (T.worn.length >= 3) T.worn.shift(); T.worn.push(id); } save(); },
    hold: hold, holds: function () { return Object.keys(HOLDS).map(hold); },
    claim: function (id) { var h = hold(id); if (!h || h.owned) return 'Nothing to claim here'; if (!h.can) return 'You need to be Kindled, and a familiar face here'; if (!OASIS.wallet.spend(h.cost, 'Claimed ' + h.name, 'oasis', 'hold:' + id)) return 'Not enough OC'; T.holds[id] = { at: Date.now(), paid: Date.now() }; push(id, [2, 3, 1]); gain(60); note('Claimed ' + h.name, id); save(); return null; },
    collect: function (id) { var h = hold(id); if (!h || !h.owned || h.tribute < 1) return 0; T.holds[id].paid = Date.now(); save(); OASIS.wallet.earn(h.tribute, 'Tribute from ' + h.name, 'oasis'); return h.tribute; },
    attune: attune, rank: rank, visited: function (id) { return !!T.visits[id]; }, visits: function () { return Object.keys(T.visits).length; },
    here: function () { return T.here; }, log: function (n) { return T.log.slice(-(n || 20)).reverse(); },
    seam: seam, weave: weave,
    letters: function () { ingest(); return letters().slice().sort(function (a, b) { return (b.ready || 0) - (a.ready || 0) || b.id - a.id; }); }, letterProgress: letterProgress,
    accept: function (id) { var l = T.letters.find(function (x) { return x.id === id; }); if (!l || l.st !== 'new') return false; l.st = 'open'; l.from = T.count[l.w] || 0; l.went = l.k === 'visit' && T.here === l.w && !!(OASIS.Kit); check(); save(); return true; },
    finish: function (id) {
      var l = T.letters.find(function (x) { return x.id === id; }); letters(); if (!l || l.st !== 'open' || !l.ready) return null;
      if (l.k === 'carry') T.cargo[l.g] -= l.n;
      l.st = 'done'; T.done++; T.bond[l.who] = (T.bond[l.who] || 0) + 1; push(l.w, [1, 1.5, 0.5]); gain(40); note('Answered a letter from ' + l.name, l.w); save();
      OASIS.wallet.earn(l.pay, 'Letter from ' + l.name, 'oasis', 'letter:' + l.id); check(); save(); return l;
    },
    bond: function (who) { return T.bond[who] || 0; },
    cargo: function () { return Object.assign({}, T.cargo); }, cap: cap, held: held, quote: quote, profit: function () { return T.profit; },
    buy: function (g, n) {
      var w = T.here; if (!w || W[w].gift) return 'No market here'; n = n || 1; if (held() + n > cap()) return 'Your pack is full';
      var c = 0; for (var i = 0; i < n; i++) { c += quote(w, g).buy; moved(w, g, 1); }
      if (!OASIS.wallet.spend(c, 'Bought ' + n + ' ' + U.GOODS[g].name + ' in ' + W[w].name, 'oasis')) { moved(w, g, -n); return 'Not enough OC'; }
      T.cargo[g] = (T.cargo[g] || 0) + n; T.paid[g] = (T.paid[g] || 0) + c; push(w, [0.1, 0, 0]); check(); save(); return null;
    },
    sell: function (g, n) {
      var w = T.here; if (!w || W[w].gift) return 'No market here'; n = Math.min(n || 1, T.cargo[g] || 0); if (n <= 0) return 'You have none';
      var c = 0; for (var i = 0; i < n; i++) { c += quote(w, g).sell; moved(w, g, -1); }
      var paid = Math.round((T.paid[g] || 0) * n / T.cargo[g]); T.paid[g] -= paid; T.cargo[g] -= n; T.profit += c - paid;
      if (U.GOODS[g].from !== w) T.traded += n; push(w, [0.3, 0, 0]);
      OASIS.wallet.earn(c, 'Sold ' + n + ' ' + U.GOODS[g].name + ' in ' + W[w].name, 'oasis'); check(); save(); return null;
    },
    /* arriving in a world: from the dock, a gateway or a direct link */
    arrive: function (id, byGate) {
      id = U.canon(id); if (!W[id]) return; var first = !T.visits[id]; T.visits[id] = T.visits[id] || Date.now(); T.here = id; if (byGate) { T.gates++; gain(6); }
      T.letters.forEach(function (l) { if (l.st === 'open' && l.k === 'visit' && l.w === id) l.went = 1; });
      if (first) { gain(40); note('First steps in ' + W[id].name, id); }
      check(); save(); return first;
    },
    sync: ingest
  };
  OASIS.on('wallet', ingest);
  ingest(); letters();
})(window.OASIS);
