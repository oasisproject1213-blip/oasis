/* CROWNLANDS chronicle: the Queen's story, told beside the six old quests of the Hearthmoor board, and the small troubles of
   the wider towns.
     CL.Chronicle(G)     update(dt, t)   wants(npc)   marks(mk)   mapMarks(dot)   event(kind, id, v)   kill(foe)   journal()
     save.chr            {q: chapter, s: step, n: count, m: things done in this step}
     save.town           {task id: {s: 0 new, 1 taken, 2 done, 3 paid, n: count, m: things done}}
   EXPAND
   - a chapter: CHAPTERS. A step with `who` is a talk; any other step names what has to happen and calls next() when it has
   - a town task: TASKS, kinds hunt, gather, carry, race
   Foes made here are built when the traveller comes near and taken away again when they leave. */
(function () {
  'use strict';
  var CL = window.CL, K = OASIS.Kit, V3 = THREE.Vector3, PI = Math.PI;

  /* ---------------------------------------------------------------- the foes of the long winter, beside those in foes.js */
  var TY = CL.FOE_TYPES, LK = CL.FOE_LOOKS;
  TY.drowned = { name: 'Drowned Sailor', hp: 66, dmg: 12, speed: 3.5, scale: 1.02, weapon: 'sword', look: 'drowned', xp: 60, crowns: [6, 13], poise: 34, attacks: ['slash', 'slash2', 'chop'], undead: true, aggro: 24 };
  TY.frostbound = { name: 'Frostbound', hp: 88, dmg: 14, speed: 3.9, scale: 1.05, weapon: 'axe', look: 'frostbound', xp: 78, crowns: [8, 16], poise: 48, attacks: ['slash', 'chop'], undead: true, ice: true, aggro: 24 };
  TY.rimebow = { name: 'Rime Archer', hp: 56, dmg: 10, speed: 4, scale: 1, weapon: 'bow', look: 'rimebow', xp: 66, crowns: [8, 14], poise: 26, attacks: ['shoot'], ranged: true, undead: true, ice: true, aggro: 32 };
  TY.hrimking = { name: 'The Hrim King', hp: 2100, dmg: 25, speed: 4.3, scale: 1.92, weapon: 'greatsword', look: 'hrimking', xp: 2600, crowns: [500, 500], poise: 420, attacks: ['sweep', 'slam', 'combo', 'charge'], boss: true, undead: true, ice: true, aggro: 15 };
  LK.drowned = [
    { c: 'hollow', pal: { 0: 0x243c42, 3: 0x4a5a50, 1: 0x4e5e58, 4: 0x1e2a28, 6: 0x2a4a48 }, w: 'sword', t: 0, und: 1, eyes: 0x40ffd8, tint: 0xa8d0c4 },
    { c: 'hollow2', pal: { 0: 0x2e3e4e, 6: 0x20444a, 3: 0x42544c, 1: 0x56665c, 4: 0x1c2624 }, w: 'axe', und: 1, eyes: 0x40ffd8, tint: 0x9cc8c0 }];
  LK.frostbound = [
    { c: 'hollow2', pal: { 0: 0x6a7e92, 6: 0x44586c, 3: 0x9ab0c0, 1: 0xb8ccd8, 4: 0x3a4652 }, w: 'axe', und: 1, eyes: 0x70d0ff, tint: 0xc4dcf0 },
    { c: 'hollow', pal: { 0: 0x7e92a4, 3: 0xa4b8c6, 1: 0xc0d2dc, 4: 0x46525e }, w: 'sword', t: 1, und: 1, eyes: 0x70d0ff, tint: 0xc4dcf0 }];
  LK.rimebow = [{ c: 'bowman', pal: { 0: 0x5e7488, 6: 0x8ca4b6, 4: 0x3c4a58, 3: 0x9ab0c0 }, w: 'bow', eyes: 0x70d0ff, tint: 0xa8c4dc }];
  LK.hrimking = [{ c: 'warden', pal: { 0: 0x32465c, 1: 0x9cb4c6, 2: 0xc8d8e4, 3: 0x6c8296, 11: 0x7e98ae, 12: 0x58c8ff, 7: 0x22303e }, w: 'greatsword', cape: 0x9ab4c8, eyes: 0x58c8ff }];
  /* chapters read top to bottom. pages: what is said, one card after another */
  var CHAPTERS = [
    { id: 'summons', title: 'Summoned to Highcrown', steps: [
      { who: 'herald', want: 'a royal summons', obj: 'A crown herald is waiting by the well in Hearthmoor.', go: 'I will ride for Highcrown', pages: [
        'You are the one who keeps walking back from the east road. Good. I have been standing here since dawn, and a duck has eaten my lunch.',
        'By the hand of Isaura, Queen of the Crownlands: the knight of Hearthmoor is called to Highcrown, to the hall of Crownkeep, without delay and without mud. The last part is mine.',
        'Follow the east road past the camp to the Crossed Keys, then the Kingsway. If you have no horse, ask Bram. If you have no patience, touch a waystone.'] },
      { who: 'queen', want: 'answer the summons', at: 'keep', obj: 'Ride to Highcrown, far to the south-east, and kneel before the Queen in Crownkeep.', go: 'Tell me where to begin', pages: [
        'So you are real. My council told me Hearthmoor had made you up to feel braver.',
        'Something is wrong with the winter. The Lantern on the headland has gone dark, the Heart Tree sheds its leaves, and storms stand still above the Skyshards. Each of them alone is weather. All of them together is somebody.',
        'I have soldiers for a siege. I have none who can listen. Go to the Lantern first. Old Aldan kept that flame for forty years, and he says it did not go out. He says it was put out.'],
        pay: { cr: 150, xp: 420, oc: 10, note: 'Queen Isaura names you a rider of the Crown' } }] },
    { id: 'lantern', title: 'The Queen\'s Lantern', steps: [
      { who: 'light', want: 'the dark Lantern', obj: 'Speak with Keeper Aldan at the Queen\'s Lantern, on the headland north-east of the city.', go: 'I will clear the headland', pages: [
        'Forty years, and never a night missed. Then a fog came in against the wind, and there were people walking in it. Slow. Wet. I knew two of them. I buried those two.',
        'They stand round my tower and will not let me climb. They do not want me. They want it dark. Ships are steering for the rocks by guesswork.'] },
      { kind: 'fight', id: 'crew', need: 6, obj: 'Lay the drowned crew to rest around the Lantern.', near: 'light' },
      { kind: 'flame', obj: 'Relight the Queen\'s Lantern. The door is at the foot of the tower.', near: 'light' },
      { who: 'light', want: 'the Lantern burns', obj: 'Tell Aldan the Lantern is burning.', go: 'Sleep well, Aldan', pages: [
        'Look at it. Look at it. There will be sailors tonight who never learn how close it was.',
        'I found this on one of them. Ice, in the middle of harvest, and it will not melt. The same thing was on the leaves a pedlar brought from Elmsgrove. Ask Tamsin there. She does not say much, but she notices everything.'],
        pay: { cr: 260, xp: 800, oc: 20, relic: 1, note: 'The Lantern will burn every night from now on' } }] },
    { id: 'heart', title: 'The Heart Tree', steps: [
      { who: 'elms', want: 'ice on the leaves', obj: 'Find Warden Tamsin in Elmsgrove, west beyond Thornwood.', go: 'Show me the way west', pages: [
        'You have the look of someone sent. Put your hand on this trunk. Cold, is it not? In the sun.',
        'The old wood drinks from one root, and something has been put into the water. Walk west until the leaves change colour. Ysolde keeps the Heart Tree. She will pretend she was not worried.'] },
      { who: 'heart', want: 'the tree is ill', obj: 'Go west through the Glimmerwood to Ysolde at the Heart Tree.', go: 'I will cut them out', pages: [
        'You came. I was not worried. I have only counted every falling leaf for nine days.',
        'Three knots of black ice have grown into the roots, one on each side. Cut them out, and mind the wolves that sleep beside them. They were good wolves once.'] },
      { kind: 'blight', need: 3, obj: 'Cut the three black knots out of the roots of the Heart Tree.', near: 'heart' },
      { kind: 'heart', obj: 'Lay your hand on the heart of the tree, up the stone steps on its south side.', near: 'heart' },
      { who: 'heart', want: 'it is breathing again', obj: 'Speak with Ysolde.', go: 'I will find the mage', pages: [
        'Do you hear that? No. Neither do I. For nine days it groaned.',
        'It has given you something. It does not do that. Close your hand when you are hurt, and think of rain. And go to Veyra on the Skyshards: storms do not stand still unless they are being held.'],
        pay: { cr: 320, xp: 1300, oc: 20, relic: 1, note: 'The Heart Tree will remember your name' } }] },
    { id: 'sky', title: 'The Skybreaker', steps: [
      { who: 'veyra', want: 'a storm that stands still', obj: 'Take the rising wind at the Skyshards, in the south-west, and speak with Archmage Veyra at her tower.', go: 'I will wake the anchors', pages: [
        'Mind the edge. Yes, it is a long way down. No, nobody has ever thanked me for the railing.',
        'Long ago my order hung three anchors under this sky, one on each small isle. They let the storms go when they have grown up. Someone has frozen them shut, and there is a year of thunder over our heads.',
        'Wake them, and stand well back. Then stand a little further.'] },
      { kind: 'anchor', need: 3, obj: 'Wake the three storm anchors, one on each of the smaller isles.', near: 'spire' },
      { who: 'veyra', want: 'the storm is loose', obj: 'Return to Veyra at her tower.', go: 'Then I ride north', pages: [
        'Magnificent. You have singed my eyebrows from three isles away.',
        'A storm knows who set it free. Raise your sword hand when you are surrounded and it will come. As for who held it: there is one name in the oldest book. Hrimgard. A king who loved his winter so much that he would not let it end.',
        'He is waking. Frosthollow lies between him and everyone else. And if you must go quickly, there is a horse on the highest of the small isles that nobody has ever managed to frighten.'],
        pay: { cr: 360, xp: 1700, oc: 20, relic: 2, note: 'The storms move again' } }] },
    { id: 'frost', title: 'Frost at the Gate', steps: [
      { who: 'frost', want: 'the stones are screaming', obj: 'Ride north into the snow and warn Elder Runa in Frosthollow.', go: 'Get them all indoors', pages: [
        'You are late, and you are welcome. The rune stones have stopped humming. Since this morning they scream, only very quietly.',
        'His dead are on the ice. They come to put out our hearths, one after another, because a warm house is an insult to him. We have eleven axes, two of them good.'] },
      { kind: 'waves', need: 2, obj: 'Hold Frosthollow against the frostbound.', near: 'frost' },
      { who: 'frost', want: 'the hearths still burn', obj: 'Speak with Elder Runa.', go: 'This ends tonight', pages: [
        'Every chimney is still smoking. I counted twice, the second time for pleasure.',
        'Winter is not our enemy, knight. It is only being held by the throat. Take this from my mother\'s stones: cold that goes where you point it, and lets go when you tell it to.',
        'Hrimgard is east along the ridge. He sits on his throne and waits to be told that he has won.'],
        pay: { cr: 420, xp: 2200, oc: 25, relic: 2, note: 'Frosthollow sings about you. Badly, but loudly' } }] },
    { id: 'night', title: 'The Long Night', steps: [
      { kind: 'king', obj: 'Climb to Hrimgard, east of Frosthollow, and end the reign of the Hrim King.', near: 'hrim' },
      { who: 'queen', want: 'winter is over', at: 'keep', obj: 'Bring the news to Queen Isaura in Crownkeep.', go: 'Kneel', pages: [
        'Do not say it yet. Let me look out of the window for a moment. The harbour is full of lights. They came in by the Lantern, all of them.',
        'You went where I sent you, and then you went where nobody could have sent you. I have no soldier like that. I would like to have a friend like that.',
        'Kneel, please. My arm is not what it was, and this sword is heavier than it looks.'],
        pay: { cr: 2500, xp: 5000, oc: 120, note: 'Champion of the Crown. The northern lights stay for you' }, end: 1 }] }
  ];

  var TASKS = {
    barley: { title: 'Teeth in the Barley', kind: 'hunt', need: 4, foes: [['wolf', 'Field Wolf'], ['wolf', 'Field Wolf'], ['wolf', 'Field Wolf'], ['wolf', 'Field Wolf']], ask: 'Four wolves in the long rows west of the mills. My dogs have retired. They told me so by hiding under the bed.', yes: 'West of here, where the wheat moves and the wind does not.', wait: 'I can hear them from my own kitchen.', done: 'The dogs came out. They are taking all the credit.', obj: 'Hunt the four wolves in the fields west of Barleywick', cr: 150, xp: 420, oc: 6, relic: 1 },
    gull: { title: 'Nets on the Tide', kind: 'gather', need: 3, prop: 'net', act: 'Haul in the net', ask: 'The storm took three of my nets and spread them along the beach like washing. My knees have an opinion about beaches.', yes: 'Along the shore, both sides of the pier. Look for the cork floats.', wait: 'Three nets. Cork floats. Smells of herring.', done: 'All three, and hardly a hole. You have earned supper and something better.', obj: 'Haul in Anneke\'s three nets along the beach at Gullhaven', cr: 140, xp: 360, oc: 6, relic: 0 },
    moot: { title: 'A Letter Downriver', kind: 'carry', to: 'harbour', need: 1, ask: 'I have carried this letter for eleven years. It is for Pell, the harbour master in Highcrown. I always meant to take it myself. Would you?', yes: 'He is on the wharf outside the Sea Gate. If he laughs, tell me. If he does not, tell me anyway.', wait: 'Pell. The wharf. No hurry. Well, a little.', done: 'He read it twice? Twice! Oh, that is good. That is very good.', hand: 'From Jorun? Give it here. No, wait, let me sit down first. ... Tell her the ferry was never the reason I came to Rivermoot.', obj: 'Take Jorun\'s letter to Harbour Master Pell on the wharf at Highcrown', cr: 130, xp: 380, oc: 6, relic: 1 },
    keeper: { title: 'The Key to the Crossed Keys', kind: 'gather', need: 1, prop: 'key', act: 'Pick up the key', ask: 'Fine, it is true. I lost the key. I was fishing with Hob at Stillwater, I leaned over to look at a perch, and that was that. We have not closed since. I am very tired.', yes: 'By the jetty at Stillwater, west of Hearthmoor. It is big and it looks smug.', wait: 'Open all night again. Lovely.', done: 'You found it! Tonight I am going to lock that door and sleep like a stone in a sack.', obj: 'Find the inn\'s key near the jetty at Stillwater', cr: 120, xp: 340, oc: 6, relic: 1 },
    harbour: { title: 'No Flag, No Lanterns', kind: 'hunt', need: 5, foes: [['cutthroat', 'Smuggler'], ['cutthroat', 'Smuggler'], ['bowman', 'Smuggler'], ['cutthroat', 'Smuggler'], ['brute', 'Smuggler Boss']], ask: 'A boat came in without a flag and put five people ashore south of the walls. They are not here for the oranges. The guard is busy looking at the oranges.', yes: 'South along the shore, below the walls. They have knives and no papers.', wait: 'Still five of them, and still no papers.', done: 'Five! I shall write the report myself. In it, you will be taller.', obj: 'Break the smugglers on the shore south of Highcrown', cr: 260, xp: 620, oc: 8, relic: 1 },
    lists: { title: 'Dust in Their Teeth', kind: 'race', need: 1, ask: 'Everyone in the stands thinks the round belongs to the nobles\' horses. Ride the Crown Circuit in silver time and I will pay for the look on their faces.', yes: 'The gate stands by the city road, east of the tilt yard. Shift for a gallop. Do not hit the bakery.', wait: 'Silver or better on the Crown Circuit. The crowd is getting hungry.', done: 'Did you see them? Did you SEE them? Worth every crown.', obj: 'Ride the Crown Circuit in silver time or better', cr: 240, xp: 520, oc: 8, relic: 2 },
    bishop: { title: 'Nine Lamps', kind: 'gather', need: 9, prop: 'lamp', keep: true, act: 'Light the lamp', ask: 'Nine sisters stood on a hill and held back a war for one night, by not moving. They are standing there still. Once a year we set a lamp at the feet of each. My feet are ninety years old.', yes: 'The Nine Sisters, north-west of Gullhaven. One lamp for each. Say good evening. They like that.', wait: 'Nine sisters, nine lamps.', done: 'I saw it from the bell tower, like a small crown on the hill. Thank you, child.', obj: 'Light a lamp before each of the Nine Sisters', cr: 220, xp: 700, oc: 8, relic: 2 }
  };
  CL.TASKS = TASKS; CL.CHAPTERS = CHAPTERS;

  CL.Chronicle = function (G) {
    var sv = G.save, kn = G.knight, P = CL.PLACES, W = CL.wonders, KP = CL.CITY.keep, S = {}, saga = G.saga(), esc = OASIS.util.esc, squads = {}, props = {}, time = 0, slow = 0;
    var chr = sv.chr = sv.chr || { q: 0, s: 0, n: 0, m: [] }, town = sv.town = sv.town || {};

    function chapter() { return CHAPTERS[chr.q]; }
    function step() { var c = chapter(); return c && c.steps[chr.s]; }
    function is(kind) { var s = step(); return !!s && s.kind === kind; }
    function rec(id) { return town[id] || (town[id] = { s: 0, n: 0, m: [] }); }
    function live(id) { return (town[id] || {}).s === 1; }
    function after(ms, fn) { setTimeout(fn, ms); }
    function keepAt() { return KP.at(0, -12, 0); }

    /* ------------------------------------------------ somewhere to stand: firm, dry, level ground close to x, z */
    function fair(x, z, slope) {
      var p = { x: x, z: z };
      for (var i = 0; i < 90; i++) {
        var a = i * 2.4, d = Math.sqrt(i) * 1.3; p.x = x + Math.sin(a) * d; p.z = z + Math.cos(a) * d;
        if (CL.height(p.x, p.z) < .7 || CL.slope(p.x, p.z) > (slope || .5)) continue;
        var ox = p.x, oz = p.z; if (CL.collide(p, .8)) { p.x = ox; p.z = oz; continue; } return [p.x, p.z];
      }
      return [x, z];
    }

    /* ------------------------------------------------ saying things */
    function tell(n, title, pages, go, done) {
      var i = 0; G.setUI(true);
      (function page() {
        var last = i === pages.length - 1; K.audio.voice(n.seed, pages[i]); n.talk = 6;
        G.hud.choices(title, pages[i], [{ label: last ? go : 'Go on' }], function () { if (!last) { i++; page(); return; } n.talk = .5; G.setUI(false); done(); });
      })();
    }
    function pay(p, key, title) {
      if (p.cr) G.addCrowns(Math.round(p.cr * saga.crownMul())); if (p.xp) G.gainXP(p.xp, new V3(kn.pos.x, kn.pos.y + 2.2, kn.pos.z));
      if (p.oc) K.oc.earn(p.oc, 'CROWNLANDS: ' + title, key); if (p.relic != null) saga.gift(p.relic);
    }

    /* ------------------------------------------------ the story moves on */
    function next() {
      var c = chapter(), s = step(); if (!c) return; chr.s++; chr.n = 0; chr.m = [];
      if (s.pay) { pay(s.pay, 'chr-' + c.id, c.title); G.center('chapter complete', c.title.toUpperCase(), 3600); K.audio.success(); if (s.pay.note) after(1800, function () { G.toast(esc(s.pay.note), 'good'); }); }
      if (chr.s >= c.steps.length) { chr.q++; chr.s = 0; var n = chapter(); if (n) after(5200, function () { G.center('a new chapter', n.title.toUpperCase(), 3400); }); }
      else if (!s.pay) K.audio.tone(660, .35, { type: 'triangle', vol: .06 });
      if (s.end) crowned();
      refresh(); G.persist();
    }
    function count(id) { var s = step(); chr.n++; if (id != null) chr.m.push(id); if (chr.n >= s.need) next(); else { G.toast(esc(chapter().title) + ' · ' + chr.n + ' / ' + s.need, 'good'); refresh(); G.persist(); } }

    /* ------------------------------------------------ foes that belong to a scene */
    function squad(id, x, z, list, o) {
      if (squads[id]) return squads[id]; o = o || {}; var q = squads[id] = { x: x, z: z, list: [] };
      list.forEach(function (t, i) {
        var a = o.from != null ? o.from + (i - (list.length - 1) / 2) * .09 : i / list.length * 6.283 + .4, d = o.from != null ? (o.far || 60) + (i % 3) * 3 : (o.r || 6) + (i % 3) * 2, p = fair(x + Math.sin(a) * d, z + Math.cos(a) * d, .8), f = G.foes.add(t[0], p[0], p[1], { group: id, name: t[1] });
        f.temp = true; f.chr = id; if (o.from != null) { var h = fair(x + Math.sin(a) * 9, z + Math.cos(a) * 9); f.home.set(h[0], 0, h[1]); f.state = 'return'; f.yaw = Math.atan2(x - p[0], z - p[1]); } q.list.push(f);
      });
      return q;
    }
    function dismiss(id) { var q = squads[id]; if (!q) return; q.list.forEach(function (f) { if (f.state === 'gone') return; f.free(); f.alive = false; f.state = 'gone'; }); delete squads[id]; }
    function far(x, z) { return Math.hypot(kn.pos.x - x, kn.pos.z - z); }
    /* keep a scene's foes only while someone is there to meet them */
    function stage(id, on, x, z, make, near) { var d = far(x, z); if (squads[id]) { if (!on || d > 270) dismiss(id); } else if (on && d < (near || 120) && kn.state !== 'dead') make(); }

    /* ------------------------------------------------ small things to find and touch */
    function build(kind) {
      var b = CL.Mason(970), i, a; b.clean = true;
      if (kind === 'net') { for (i = 0; i < 9; i++) { a = i * .7; b.log(Math.sin(a) * .9, .06 + (i % 3) * .05, Math.cos(a) * .7, Math.sin(a + 2.4) * .9, .10 + (i % 2) * .08, Math.cos(a + 2.4) * .7, .045, .04, { L: 'cloth', c: 0x7c7258 }); } for (i = 0; i < 7; i++) b.geo(new THREE.SphereGeometry(.13, 10, 8), Math.sin(i * .9) * 1.0, .16, Math.cos(i * .9) * .85, { L: 'cloth', c: i % 2 ? 0xc88a4a : 0xb84a30 }); }
      else if (kind === 'key') { b.geo(new THREE.TorusGeometry(.085, .02, 8, 18), 0, .08, 0, { L: 'metal', c: 0xc8a040, r: [PI / 2 - .3, 0, 0] }); b.log(0, .05, .08, 0, .03, .36, .017, .017, { L: 'metal', c: 0xc8a040 }); b.box(.09, .02, .035, .045, .03, .33, { L: 'metal', c: 0xc8a040 }); b.box(.07, .02, .03, .04, .035, .27, { L: 'metal', c: 0xc8a040 }); }
      else if (kind === 'lamp') { b.cyl(.13, .16, .06, 10, 0, .03, 0, { L: 'metal', c: 0x8a7a50 }); for (i = 0; i < 4; i++) { a = i * PI / 2 + PI / 4; b.log(Math.sin(a) * .1, .05, Math.cos(a) * .1, Math.sin(a) * .1, .34, Math.cos(a) * .1, .012, .012, { L: 'metal', c: 0x8a7a50 }); } b.geo(new THREE.ConeGeometry(.15, .12, 8), 0, .39, 0, { L: 'metal', c: 0x8a7a50 }); b.geo(new THREE.TorusGeometry(.05, .01, 6, 12), 0, .49, 0, { L: 'metal', c: 0x8a7a50 }); }
      else if (kind === 'flame') b.geo(new THREE.SphereGeometry(.055, 8, 8), 0, .17, 0, { L: 'metal', c: 0xffb050, glow: 24 });
      else if (kind === 'knot') {
        for (i = 0; i < 26; i++) { a = i * 2.4; var h = .7 + b.r() * 1.7, d = Math.sqrt(i) * .27; b.geo(new THREE.ConeGeometry(.10 + b.r() * .13, h, 5), Math.sin(a) * d * 1.15, h * .36, Math.cos(a) * d * 1.15, { L: 'metal', c: i % 4 ? 0x14101e : 0x2a1c44, flat: 1, r: [Math.cos(a) * d * .75, 0, -Math.sin(a) * d * .75] }); }
        for (i = 0; i < 9; i++) { a = i * 2.1; b.geo(new THREE.ConeGeometry(.05, .5 + b.r() * .4, 4), Math.sin(a) * (.2 + i * .06), .34, Math.cos(a) * (.2 + i * .06), { L: 'metal', c: 0x7a3ad0, glow: 20.8, flat: 1, r: [Math.cos(a) * .5, 0, -Math.sin(a) * .5] }); } }
      else if (kind === 'anchor') { b.cyl(1.0, 1.25, .5, 8, 0, .2, 0, { L: 'ashlar', c: 0xb4ae9e }); b.cyl(.75, .9, .4, 8, 0, .62, 0, { L: 'ashlar', c: 0xc4bca8 }); b.geo(new THREE.OctahedronGeometry(.62), 0, 2.1, 0, { L: 'metal', c: 0x70b8ff, glow: 21.4, flat: 1 }); [[.95, .2], [1.2, 1.2]].forEach(function (q) { b.geo(new THREE.TorusGeometry(q[0], .055, 8, 40), 0, 2.1, 0, { L: 'metal', c: 0xc8a040, r: [q[1], q[1] * 1.7, 0] }); }); for (i = 0; i < 3; i++) { a = i * 2.094; b.beam(Math.sin(a) * .7, .7, Math.cos(a) * .7, Math.sin(a) * 1.15, 1.6, Math.cos(a) * 1.15, .1, { L: 'metal', c: 0xa88838 }); } }
      return b.build();
    }
    var geos = {}; function put(kind, x, y, z, yaw) { var m = new THREE.Mesh(geos[kind] || (geos[kind] = build(kind)), CL.T.mat()); m.position.set(x, y, z); m.rotation.y = yaw || 0; m.castShadow = m.receiveShadow = true; m.visible = false; G.scene.add(m); return m; }
    var doing = 0;   // while the hands are busy a second press of E does nothing, or a step of the story would count twice
    function use(pos, r, when, label, act) { CL.uses.push({ pos: pos, r: r, pri: 2, when: function () { return performance.now() > doing && when(); }, label: function () { return '<kbd>E</kbd> ' + label; }, act: function () { doing = performance.now() + 1700; act(); } }); }
    function gesture(clip, ms, fn) { kn.man.act(clip, { fade: .15 }); after(ms, fn); }

    /* ------------------------------------------------ chapter 2: the Lantern */
    var LA = P.light, door = new V3(LA.x - 7.6, CL.ground(LA.x - 7.6, LA.z + 1.5), LA.z + 1.5);
    use(door, 4.4, function () { return is('flame'); }, 'Climb the tower and light the Lantern', function () {
      G.hud.fade(1); K.audio.noise(1.6, { vol: .08, type: 'lowpass', freq: 300 });
      after(1300, function () { CL.lanternLit = true; G.hud.fade(0); K.audio.tone(196, 2.6, { type: 'sine', vol: .10 }); K.audio.tone(294, 2.8, { type: 'sine', vol: .08, delay: .3 }); K.audio.tone(392, 3.2, { type: 'sine', vol: .08, delay: .6 }); G.center('for every ship still out there', 'THE LANTERN BURNS', 4200); for (var i = 0; i < 60; i++) CL.fx.spawn(LA.x + (Math.random() - .5) * 6, LA.y + 38 + Math.random() * 5, LA.z + (Math.random() - .5) * 6, (Math.random() - .5) * 8, 2 + Math.random() * 4, (Math.random() - .5) * 8, 0xffd070, 2, .5, .4, .6); next(); });
    });

    /* ------------------------------------------------ chapter 3: the Heart Tree */
    var HT = W.heart, KN = [.9, 3.0, 5.2].map(function (a, i) {
      var p = fair(HT.x + Math.sin(a) * 19, HT.z + Math.cos(a) * 19, .7), y = CL.ground(p[0], p[1]), o = { m: put('knot', p[0], y - .12, p[1], a), pos: new V3(p[0], y, p[1]), i: i };
      use(o.pos, 2.8, function () { return is('blight') && chr.m.indexOf(i) < 0; }, 'Cut out the black knot', function () {
        gesture('interact', 420, function () { CL.fx.burst(o.pos.clone().setY(y + .8), 44, 7, 0x9a50ff, 1, .16, 5); K.audio.noise(.6, { vol: .16, type: 'highpass', freq: 2200, slide: 700 }); if (!squads['b' + i]) squad('b' + i, o.pos.x, o.pos.z, [['wolf', 'Blighted Wolf'], ['wolf', 'Blighted Wolf']], { r: 8 }).list.forEach(function (f) { f.aggro = true; }); count(i); });
      }); return o; });
    use(new V3(HT.altar.x, HT.altar.y, HT.altar.z), 4, function () { return is('heart'); }, 'Lay your hand on the heart', function () {
      kn.man.act('kneel', { map: [[0, 0], [1.2, 1.4], [2.6, 1.6], [3.4, 2.7]], fade: .2 }); K.audio.tone(262, 3, { type: 'sine', vol: .08 }); K.audio.tone(330, 3, { type: 'sine', vol: .07, delay: .4 }); K.audio.tone(392, 3.4, { type: 'sine', vol: .07, delay: .8 });
      after(1500, function () { for (var i = 0; i < 70; i++) CL.fx.spawn(HT.x + (Math.random() - .5) * 9, HT.y + 1 + Math.random() * 9, HT.z + 7 + (Math.random() - .5) * 6, 0, 1 + Math.random() * 2, 0, i % 2 ? 0xff9ab0 : 0xffe0a0, 2.4, .16, -.2, .4); CL.magic.learn('mend'); next(); });
    });

    /* ------------------------------------------------ chapter 4: the anchors */
    var AN = [1, 2, 3].map(function (k, i) {
      var I = W.isles[k], x = I.x - 6, z = I.z + 4.5, o = { m: put('anchor', x, I.y - .05, z, i), pos: new V3(x, I.y, z) }; CL.addCircle(x, z, 1.15);
      use(o.pos, 3.2, function () { return is('anchor') && chr.m.indexOf(i) < 0; }, 'Wake the storm anchor', function () {
        gesture('interact', 500, function () { [0, .35, .7].forEach(function (t, j) { after(t * 1000, function () { CL.magic.bolt(x + (j - 1) * .6, I.y + 2.4, z + (j % 2) * .6); }); }); K.audio.noise(2.4, { vol: .22, type: 'lowpass', freq: 240, slide: 60 }); G.shake(.5); G.ctx.stage.grade.uniforms.uFlash.value = .3; count(i); });
      }); return o; });

    /* ------------------------------------------------ chapter 6: the king on his throne */
    var HR = P.hrim, seat = [HR.x - 12 + Math.sin(.6) * 7.4, HR.z - 17 + Math.cos(.6) * 7.4];
    function crowned() {
      kn.man.act('kneel', { map: [[0, 0], [1.2, 1.4], [6.4, 1.7], [7.4, 2.7]], fade: .25 }); sv.longNight = true; sv.champion = true;
      [0, .7, 1.4, 2.4].forEach(function (t, i) { K.audio.tone([392, 494, 587, 784][i], 2.4, { type: 'triangle', vol: .07, delay: t }); K.audio.tone([196, 247, 294, 392][i], 2.8, { type: 'sine', vol: .07, delay: t }); });
      after(900, function () { for (var i = 0; i < 110; i++) CL.fx.spawn(kn.pos.x + (Math.random() - .5) * 9, kn.pos.y + 3 + Math.random() * 5, kn.pos.z + (Math.random() - .5) * 9, (Math.random() - .5), -.8, (Math.random() - .5), i % 3 ? 0xffd070 : 0xfff0d0, 4, .10, .1, .5); });
      after(1600, function () { G.center('rise', 'CHAMPION OF THE CROWN', 6000); }); G.deed('champion', 'Ended the Long Night and was named Champion of the Crown', { weight: 9, vigor: 4, wonder: 5, peace: 5 });
    }

    /* ------------------------------------------------ town tasks: where everything lies */
    var SH = CL.CITY, jetty = CL.JETTY, SPOT = {
      barley: fair(P.barley.x - 118, P.barley.z - 62), harbour: fair(SH.x + 236, SH.z + 200, .6), keeper: [fair(jetty.x + 5, jetty.z + 3)],
      gull: [-74, -34, 52].map(function (dz) { var z = P.gull.z + dz, x = P.gull.x; while (x < P.gull.x + 190 && CL.height(x, z) > 1.0) x += 1; return [x - 1, z]; }),
      bishop: W.stones.list.map(function (s) { var a = Math.atan2(s.x - P.sisters.x, s.z - P.sisters.z), d = 14; return [P.sisters.x + Math.sin(a) * d, P.sisters.z + Math.cos(a) * d]; }), lists: [P.lists.x + 47, P.lists.z - 13] };
    Object.keys(TASKS).forEach(function (id) {
      var T = TASKS[id]; if (T.kind !== 'gather') return;
      props[id] = SPOT[id].map(function (p, i) {
        var y = CL.ground(p[0], p[1]), o = { m: put(T.prop, p[0], y, p[1], i * 1.3), pos: new V3(p[0], y, p[1]), f: T.prop === 'lamp' ? put('flame', p[0], y, p[1], 0) : null };
        use(o.pos, 2.3, function () { return live(id) && town[id].m.indexOf(i) < 0; }, T.act, function () { gesture('chest-open', 360, function () { K.audio.tone(784, .3, { type: 'triangle', vol: .06 }); CL.fx.burst(o.pos.clone().setY(y + .4), 18, 3, 0xffd070, .7, .1, 1); town[id].m.push(i); tick(id); }); });
        return o;
      });
    });
    function tick(id) { var q = rec(id), T = TASKS[id]; if (q.s !== 1) return; q.n++; if (q.n >= T.need) { q.s = 2; G.toast(esc(T.title) + ' · go back to <b>' + esc(G.npcs[id].name) + '</b>', 'good'); K.audio.success(); } else G.toast(esc(T.title) + ' · ' + q.n + ' / ' + T.need, 'good'); refresh(); G.persist(); }

    /* ------------------------------------------------ who has something to say */
    function talk(key) {
      return function (n) {
        var s = step(); if (s && s.who === key) { tell(n, n.name.toUpperCase(), s.pages, s.go, function () { if (s === step()) { if (chr.q === 4 && chr.s === 2) CL.magic.learn('frost'); if (chr.q === 3 && chr.s === 2) CL.magic.learn('storm'); next(); } }); return true; }
        var other = Object.keys(TASKS).filter(function (id) { return TASKS[id].to === key && live(id); })[0]; if (other) { G.say(n, TASKS[other].hand); tick(other); return true; }
        var T = TASKS[key]; if (T) { var q = rec(key);
          if (q.s === 0) { G.setUI(true); K.audio.voice(n.seed, T.ask); n.talk = 5; G.hud.choices(T.title.toUpperCase(), T.ask, [{ label: 'I will see to it · ' + T.cr + ' crowns' }, { label: 'Not now' }], function (i) { G.setUI(false); if (i !== 0) return; q.s = 1; q.n = 0; q.m = []; G.say(n, T.yes); G.toast('Task taken: <b>' + esc(T.title) + '</b>', 'good'); K.audio.ui(); refresh(); G.persist(); }); return true; }
          if (q.s === 1) { G.say(n, T.wait); return true; }
          if (q.s === 2) { q.s = 3; G.say(n, T.done); pay(T, 'town-' + key, T.title); var left = Object.keys(TASKS).filter(function (i) { return rec(i).s !== 3; }).length; if (!left) { K.oc.earn(30, 'Helped every town in the Crownlands', 'towns-all'); G.deed('towns', 'Helped every town in the Crownlands', { weight: 4, peace: 5 }); } K.audio.success(); refresh(); G.persist(); return true; } }
        if (key === 'citysmith' && G.smith) { G.smith(n); return true; }
        if (key === 'queen' && chr.q >= CHAPTERS.length) { G.say(n, ['Champion. Sit, if you can find a chair that is not four hundred years old.', 'The harbour master says the ships come in like beads on a string. He nearly smiled.', 'Runa has written. She says the snow is only snow.'][Math.floor(G.ctx.time / 7) % 3]); return true; }
        return false;
      };
    }
    ['herald', 'queen', 'light', 'elms', 'heart', 'veyra', 'frost', 'citysmith'].concat(Object.keys(TASKS)).forEach(function (k) { CL.talks[k] = talk(k); });
    S.wants = function (key) { var s = step(); if (s && s.who === key) return s.want; if (Object.keys(TASKS).some(function (id) { return TASKS[id].to === key && live(id); })) return 'a letter for you'; if (TASKS[key]) { var q = town[key] || { s: 0 }; if (q.s === 0) return 'needs help'; if (q.s === 2) return 'claim your thanks'; } return ''; };

    /* ------------------------------------------------ what the rest of the game tells us */
    S.event = function (kind, id, v) { if (kind === 'race' && id === 'crown' && v >= 1 && live('lists')) tick('lists'); };
    S.kill = function (f) {
      if (f.type === 'hrimking') { G.center('the throne is only ice', 'THE HRIM KING FALLS', 5200); K.audio.success(); if (is('king')) { K.oc.earn(60, 'Ended the Long Night of the Crownlands', 'hrimking'); next(); } return; }
      if (!f.chr) return; if (f.chr === 'crew' && is('fight')) count(); else if (TASKS[f.chr] && live(f.chr)) tick(f.chr);
      if (f.chr === 'tide' && is('waves') && squads.tide && squads.tide.list.every(function (x) { return !x.alive; })) { delete squads.tide; S.rest = 6; if (chr.n + 1 < step().need) G.toast('The ice is still moving. More of them are coming', 'warn'); count(); }
    };

    /* ------------------------------------------------ the world remembers */
    function refresh() {
      CL.lanternLit = chr.q > 1 || (chr.q === 1 && chr.s > 2); var T = CL.TALK, C = T.city, over = chr.q >= CHAPTERS.length;
      C[C.length - 1] = over ? 'They say the Champion drinks at the Crossed Keys like anybody else.' : CL.lanternLit ? 'The Lantern is burning again! Half the city went up on the wall to look.' : 'Did you hear? The Queen\'s Lantern went dark. Ships are steering by prayer.';
      T.gull[2] = CL.lanternLit ? 'We can see the Lantern from the pier. My daughter waves at it.' : 'With the Lantern dark, we sing from the pier so the boats can find us.';
      T.frost[2] = over ? 'Hrimgard is dark. For the first time in my life, I like the sound of the wind.' : 'Something has lit a lamp in Hrimgard. Nobody has lived there since my grandmother was small.';
      T.village[0] = chr.q === 0 && chr.s === 0 ? 'A crown herald has been standing by the well all morning. Go and see what they want.' : 'Our own knight, riding for the Queen. My mother cried. She cries at weddings too.';
      show();
    }
    var box = null; function show() {
      var o = document.querySelector('.k-obj'); if (!o) return; if (!box) { box = document.createElement('div'); box.id = 'cl-tale'; o.appendChild(box); }
      var c = chapter(), s = step(), t = c ? '<em>' + esc(c.title) + '</em><p>' + esc(s.obj) + (s.need > 1 ? ' ' + chr.n + ' / ' + s.need : '') + '</p>' : ''; if (box.innerHTML !== t) box.innerHTML = t;
    }
    function aim() {
      var s = step(); if (!s) return null; if (s.at === 'keep') { var k = keepAt(); return [k.x, k.z, 'CROWNKEEP']; } if (s.who) { var n = G.npcs[s.who].p.pos; return [n.x, n.z, G.npcs[s.who].name.split(',')[0].toUpperCase()]; }
      var L = s.kind === 'blight' ? KN : s.kind === 'anchor' ? AN : null, b = null, d = 1e9; if (L) { L.forEach(function (o, i) { if (chr.m.indexOf(i) >= 0) return; var q = far(o.pos.x, o.pos.z); if (q < d) { d = q; b = o.pos; } }); if (b) return [b.x, b.z, s.kind === 'blight' ? 'BLACK KNOT' : 'STORM ANCHOR']; }
      return [P[s.near].x, P[s.near].z, P[s.near].name.toUpperCase()];
    }
    function goal(id) { var T = TASKS[id], q = town[id]; if (!q || q.s === 0 || q.s === 3) return null; if (q.s === 2) return G.npcs[id].p.pos; if (T.to) return G.npcs[T.to].p.pos; if (T.kind === 'gather') { var b = null, d = 1e9; props[id].forEach(function (o, i) { if (q.m.indexOf(i) >= 0) return; var k = far(o.pos.x, o.pos.z); if (k < d) { d = k; b = o.pos; } }); return b; } return { x: SPOT[id][0], z: SPOT[id][1] }; }
    S.marks = function (mk) { var a = aim(); if (a) { var d = far(a[0], a[1]); if (d > 7) mk(a[0], a[1], '#ffd87a', a[2] + ' ' + Math.round(d) + 'm'); } Object.keys(TASKS).forEach(function (id) { var g = goal(id); if (g) mk(g.x, g.z, town[id].s === 2 ? '#7dffb2' : '#c8b0ff', ''); }); };
    S.mapMarks = function (dot) { Object.keys(TASKS).forEach(function (id) { var q = town[id], n = G.npcs[id].p.pos, g = goal(id); if (!q || q.s === 0) dot(n.x, n.z, '#c8b0ff', 3); else if (g) dot(g.x, g.z, q.s === 2 ? '#7dffb2' : '#c8b0ff', 4); }); var a = aim(); if (a) dot(a[0], a[1], '#ffb020', 6); };
    S.journal = function () {
      var out = '<h3>THE QUEEN\'S BUSINESS</h3><div class="log">' + CHAPTERS.map(function (c, i) { return i > chr.q ? '' : '<div class="' + (i < chr.q ? 'ok' : 'act') + '"><b>' + esc(c.title) + '</b><span>' + (i < chr.q ? 'Done.' : esc(step().obj)) + '</span></div>'; }).join('') + '</div><h3>THE TOWNS</h3><div class="log">';
      out += Object.keys(TASKS).map(function (id) { var T = TASKS[id], q = town[id] || { s: 0, n: 0 }, w = G.npcs[id].name; return '<div class="' + ['new', 'act', 'act', 'ok'][q.s] + '"><b>' + esc(q.s ? T.title : 'A task not yet taken') + '</b><span>' + (q.s === 0 ? esc(w) + ' could use a hand.' : q.s === 1 ? esc(T.obj) + (T.need > 1 ? ' · ' + q.n + ' / ' + T.need : '') : q.s === 2 ? 'Return to ' + esc(w) + '.' : 'Done.') + '</span></div>'; }).join('') + '</div>';
      return out + '<h3>FAR AND WIDE</h3><p>Coffers of the wider realm <b>' + coffers() + ' / ' + COFFERS.length + '</b></p><p>Wisps followed home <b>' + (sv.wisps || []).length + ' / 12</b></p><p>Horses in your stable <b>' + (sv.stable || []).length + '</b></p>';
    };

    /* ------------------------------------------------ twelve coffers far from Hearthmoor */
    var KL = KP.at(-22.4, -19, .85), CT = CL.CITY, IS = W.isles, COFFERS = [
      [HT.nest.x + 1.8, HT.nest.z, 2, HT.nest.y], [IS[2].x + 5, IS[2].z - 6, 1, IS[2].y], [IS[0].x - 21, IS[0].z - 13, .9, IS[0].y], [KL.x, KL.z, KP.yaw + PI / 2, KL.y],
      [HR.x + 2, HR.z - 25, 0], [P.banners.x + 9, P.banners.z + 44, 2.6], [P.sisters.x, P.sisters.z + 3.4, 0], [P.fall.x + 9, P.fall.z + 12, 2.2], [CL.ICE.x + 62, CL.ICE.z + 52, 3.6], [LA.x + 10, LA.z + 3, 1.3], [P.barley.x - 52, P.barley.z + 46, .8], [CT.x - 34, CT.z - 196, 2.4]];
    COFFERS.forEach(function (c, i) { if (c[3] == null) { var p = fair(c[0], c[1], .45); c[0] = p[0]; c[1] = p[1]; } saga.chestAt(c, i, 'w'); });
    function coffers() { return sv.chests.filter(function (id) { return id.charAt(0) === 'w'; }).length; }
    S.coffer = function () { G.toast('Coffers of the wider realm · <b>' + coffers() + ' / ' + COFFERS.length + '</b>', 'good'); if (coffers() === COFFERS.length) K.oc.earn(30, 'Opened every far coffer in the Crownlands', 'coffers-all'); };

    /* ------------------------------------------------ every frame */
    S.update = function (dt) {
      time += dt; slow -= dt; if (S.rest > 0) S.rest -= dt;
      if (slow <= 0) {
        slow = .5; var s = step();
        stage('crew', is('fight'), LA.x, LA.z, function () { var list = [], n = step().need - chr.n; while (list.length < n) list.push(['drowned', 'Drowned Sailor']); squad('crew', LA.x - 5, LA.z + 7, list, { r: 11 }); G.toast('Shapes stand in the fog around the tower', 'warn'); }, 60);
        stage('tide', is('waves') && !(S.rest > 0), P.frost.x, P.frost.z, function () { var easy = CL.diff.keep, w = chr.n, list = [['frostbound', 'Frostbound'], ['frostbound', 'Frostbound'], ['rimebow', 'Rime Archer'], ['frostbound', 'Frostbound']]; if (w) list.push(['rimebow', 'Rime Archer']); if (!easy) list.push(['frostbound', 'Frostbound'], ['frostbound', 'Frostbound']); squad('tide', P.frost.x, P.frost.z, list, { from: 1.75, far: 58 }); G.center(w ? 'the second line' : 'out of the white', w ? 'THEY COME AGAIN' : 'THE FROSTBOUND', 3200); K.audio.tone(98, 2.4, { type: 'sawtooth', vol: .06, slide: 73 }); }, 75);
        stage('king', is('king'), HR.x, HR.z, function () { var q = squad('king', seat[0], seat[1], [['hrimking', 'The Hrim King']], { r: 0 }), k = q.list[0]; k.pos.set(seat[0], CL.ground(seat[0], seat[1]), seat[1]); k.home.set(seat[0], 0, seat[1]); k.yaw = .6; k.dormant = true; k.chr = null; }, 110);
        stage('court', is('king'), HR.x, HR.z, function () { squad('court', HR.x - 15, HR.z + 17, [['frostbound', 'Hrimgard Guard'], ['frostbound', 'Hrimgard Guard'], ['rimebow', 'Rime Archer']], { r: 5 }); }, 110);
        [0, 1, 2].forEach(function (i) { if (squads['b' + i] && far(HT.x, HT.z) > 150) dismiss('b' + i); });
        Object.keys(TASKS).forEach(function (id) { var T = TASKS[id]; if (T.kind === 'hunt') stage(id, live(id), SPOT[id][0], SPOT[id][1], function () { squad(id, SPOT[id][0], SPOT[id][1], T.foes.slice(town[id].n), { r: 5 }); }, 100); if (T.kind === 'gather') { var q = town[id] || { s: 0, m: [] }; props[id].forEach(function (o, i) { var d = far(o.pos.x, o.pos.z), got = q.m.indexOf(i) >= 0; o.m.visible = d < 160 && (T.keep ? q.s > 0 : q.s === 1 && !got); if (o.f) o.f.visible = o.m.visible && (got || q.s > 1); }); } });
        KN.forEach(function (o, i) { o.m.visible = chr.q === 2 && chr.s <= 2 && !(chr.s === 2 && chr.m.indexOf(i) >= 0) && far(o.pos.x, o.pos.z) < 200; }); AN.forEach(function (o) { o.m.visible = far(o.pos.x, o.pos.z) < 420; }); show();
      }
      if (is('anchor') || chr.q > 3) AN.forEach(function (o, i) { if (!o.m.visible || (chr.q === 3 && chr.m.indexOf(i) < 0) || Math.random() > dt * 7) return; CL.fx.spawn(o.pos.x + (Math.random() - .5) * 1.6, o.pos.y + 1.4 + Math.random() * 1.4, o.pos.z + (Math.random() - .5) * 1.6, 0, 1.4, 0, 0x90c8ff, 1.1, .11, -.2, .5); });
      if (is('blight')) KN.forEach(function (o) { if (o.m.visible && Math.random() < dt * 5) CL.fx.spawn(o.pos.x + (Math.random() - .5), o.pos.y + .3, o.pos.z + (Math.random() - .5), 0, .7, 0, 0x8a40ff, 1.6, .12, -.1, .4); });
      if (squads.crew && Math.random() < dt * 5) squads.crew.list.forEach(function (f) { if (f.alive && Math.random() < .3) CL.dust.spawn(f.pos.x + (Math.random() - .5) * 2, f.pos.y + .3, f.pos.z + (Math.random() - .5) * 2, .3, .15, 0, 0x8a9a9c, 3, 1.6, -.02, .4); });
    };
    S.state = chr; S.step = step; S.next = next; S.squads = squads; S.spots = SPOT; S.props = props; S.knots = KN; S.anchors = AN; S.seat = seat; S.door = door; S.coffers = COFFERS; S.refresh = refresh; refresh(); return S;
  };
})();
