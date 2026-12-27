/* =====================================================================================
   THE LAND OF THE GODS · the game. State, the player, combat, quests, conquest, the
   dynasty and the kingdom. Save key: K.save 'lg'. Debug handle: window.LGDBG.

   Story: eight chapters from the temple of Vajrapuri to the summit of Kailasa, plus the
   shrines of Durga and Kartikeya. Every chapter wins weapons of a god. The last one is
   the Trishul, which Shiva gives only to his greatest devotee.
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, K = OASIS.Kit, S = OASIS.settings, PI = Math.PI, UI = LG.UI;
  var V3 = THREE.Vector3;

  var CONTROLS =
    '<div class="k-ctl"><b>Move</b><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> walk · <kbd>Shift</kbd> run · <kbd>X</kbd> Divine Stride (very fast, uses tejas) · <kbd>Space</kbd> jump · mouse to look · wheel to zoom</span></div>' +
    '<div class="k-ctl"><b>Fight</b><span><kbd>LMB</kbd> strike (keep clicking for combos) · hold <kbd>RMB</kbd> guard (just before a hit = parry) · <kbd>C</kbd> dodge roll · <kbd>Q</kbd> lock on</span></div>' +
    '<div class="k-ctl"><b>Bows</b><span>hold <kbd>RMB</kbd> to aim, <kbd>LMB</kbd> to loose an arrow</span></div>' +
    '<div class="k-ctl"><b>Divine</b><span><kbd>F</kbd> invoke your astra · <kbd>G</kbd> bind with Varuna Pasha · <kbd>1</kbd>-<kbd>4</kbd> weapon slots · <kbd>E</kbd> interact, pray</span></div>' +
    '<div class="k-ctl"><b>Panels</b><span><kbd>M</kbd> map · <kbd>Tab</kbd> armoury · <kbd>H</kbd> royal court · <kbd>J</kbd> chronicle · <kbd>Esc</kbd> pause</span></div>';

  var ctx, look, lookOpts, fx, foes, army, folk, lights, grass, birds, peacocks, cattle, cosmos, elephants = [];
  var state, heroM, heroF, hero, player, wmesh = null;
  var game = LG.game = {};
  var uiLocks = {};
  var DAY = 14 * 60;   // seconds per day

  /* ---------------------------------------------------------------- state */
  function defaults() {
    return { v: 1, name: '', gender: 'm', stage: 'new', ch: 0, step: 0, done: {}, weapons: ['khadga'], main: 'khadga', astra: null, slots: ['khadga', null, null, null],
      hp: 220, tejas: 60, gold: 400, army: 24, prosperity: 50, dharma: 55, build: { barracks: 1, temple: 1, granary: 1, forge: 0 },
      owned: ['vajrapuri'], visited: ['vajrapuri'], spouses: [], children: [], heir: null, prisoners: [], offers: [], day: 1, tod: 0.27, pos: null,
      progress: 0, kills: 0, tut: {}, side: {} };
  }
  function save() { if (!state) return; if (player) state.pos = [player.pos.x, player.pos.y, player.pos.z, player.yaw]; state.progress = progress(); K.save.set('lg', state); }
  game.saveNow = save;
  game.state = null;

  /* ---------------------------------------------------------------- the chapters */
  var GOLD_NAMES = { m: ['Vikrama', 'Aditya', 'Surya', 'Devavrata', 'Arjuna', 'Harsha', 'Rudradatta', 'Ishana', 'Mahendra', 'Shantanu', 'Yashas', 'Chandra'], f: ['Gauri', 'Uma', 'Savitri', 'Damayanti', 'Shakuntala', 'Kaveri', 'Ahalya', 'Rohini', 'Madhavi', 'Indumati', 'Vaidehi', 'Sudha'] };
  var HOUSES = ['Kosala', 'Vidarbha', 'Panchala', 'Kalinga', 'Kashi', 'Magadha', 'Avanti', 'Madra', 'Gandhara', 'Anga'];

  var CH = [
    { id: 'thunder', title: 'Born of Thunder', text: 'Pray to Mahadeva. Protect your people. Meet your father, Indra.',
      steps: [
        { type: 'interact', spot: 'rudra.altar', obj: 'Pray at the Rudreshwara temple', label: 'Pray to Mahadeva', pose: 'kneel', hold: 3, after: function (done) { shivaSign(); setTimeout(done, 3500); } },
        { type: 'trial', spot: 'ghat', r: 60, auto: true, raid: 'Rakshasa raid', where: 'the ghats', obj: 'Drive the rakshasas from the ghats', foes: [['rakshasa', 3], ['asura_raider', 4]], intro: ['A raid on the ghats', 'Rakshasas are attacking your people. Stop them!' + UI.keyHints([['LMB', 'strike'], ['RMB', 'guard'], ['C', 'roll'], ['Q', 'lock on']]) + '<p>Guard just before a hit to <b>parry</b>.</p>'] },
        { type: 'event', spot: 'ghat', obj: 'Meet your father, Indra', run: function (done) { indraGift(done); } },
        { type: 'interact', spot: 'throne', obj: 'Sit on your throne', label: 'Sit on the throne', pose: 'sit', hold: 1.5, after: function (done) { courtIntro(done); } }
      ] },
    { id: 'forest', title: 'The Golden Forest', text: 'Win the golden forest from the rakshasas. Then climb to the cliff of Vayu.',
      steps: [
        { type: 'battle', region: 'kanakavana', obj: 'Conquer the forest of Kanakavana', foes: [['rakshasa', 5]], enemyArmy: ['rakshasa', 26], commander: 'ghoravaktra', reward: ['parvatastra'] },
        { type: 'trial', spot: 'vayu.altar', r: 50, obj: 'Win the trial of Vayu on the cliff', foes: [['wraith', 5]], boss: 'storm', reward: ['vayavyastra', 'suryastra'], god: 'Vayu' }
      ] },
    { id: 'desert', title: 'The Desert Crown', text: 'Beat King Durjaya in the desert. Then earn the fire of Agni.',
      steps: [
        { type: 'battle', region: 'marudesha', obj: 'Conquer Marudesha and beat King Durjaya', foes: [['soldier', 6]], enemyArmy: ['soldier', 34], commander: 'durjaya', reward: ['vijaya'], offer: 'Marudesha' },
        { type: 'trial', spot: 'agnigiri.altar', r: 50, region: 'agnigiri', obj: 'Win the trial of fire on Agnigiri', foes: [['flame', 5]], boss: 'warden', reward: ['agneyastra'], god: 'Agni' }
      ] },
    { id: 'lake', title: 'Lake of Serpents', text: 'A giant Makara guards the lake of Varuna. Defeat it.',
      steps: [{ type: 'trial', spot: 'nagahrada.altar', r: 70, region: 'nagahrada', obj: 'Defeat the Makara at the lake', foes: [['asura', 3]], boss: 'makara', reward: ['varunastra', 'varuna_pasha', 'nagastra'], god: 'Varuna' }] },
    { id: 'yama', title: 'The Gate of Yama', text: 'Go to the gate of Yama in the south. Fight, then answer his questions.',
      steps: [
        { type: 'trial', spot: 'yamadvara.gate', r: 60, region: 'yamadvara', obj: 'Fight at the gate of Yama', foes: [['yamaduta', 4]], boss: 'yama' },
        { type: 'quiz', spot: 'yamadvara.gate', obj: 'Answer the questions of Yama', who: 'Yama, lord of dharma', quiz: 'yama', reward: ['kaladanda'] }
      ] },
    { id: 'lotus', title: 'Lotus of Creation', text: 'Go to the lotus lake and answer Brahma\'s questions.',
      steps: [
        { type: 'goto', spot: 'pushkara.altar', r: 8, obj: 'Walk to Brahma\'s lotus pavilion' },
        { type: 'quiz', spot: 'pushkara.altar', obj: 'Answer Brahma\'s questions', who: 'Brahma, the creator', quiz: 'brahma', reward: ['brahmastra', 'brahmadanda', 'sammohana'] }
      ] },
    { id: 'wheel', title: 'The Wheel of Vishnu', text: 'Asuras attack the island of Vishnu. Protect the pilgrims.',
      steps: [
        { type: 'trial', spot: 'kshira.altar', r: 60, auto: true, raid: 'Asura raid', where: 'Kshira Tirtha', obj: 'Protect the pilgrims of Kshira Tirtha', foes: [['asura_raider', 6], ['asura', 4]], reward: ['sudarshana', 'kaumodaki', 'sharanga', 'nandaka', 'narayanastra', 'garudastra'], god: 'Vishnu' },
        { type: 'event', spot: 'kshira.altar', obj: 'Indra calls you again', run: function (done) { indraSecond(done); } }
      ] },
    { id: 'kailasa', title: 'Kailasa', text: 'Climb the snow mountain. The Trishul waits at the top.',
      steps: [
        { type: 'interact', spot: 'himavat.altar', obj: 'Meditate at the Himavat shrine', label: 'Meditate', pose: 'kneel', hold: 4, reward: ['chandrahas', 'parashu'] },
        { type: 'kirata', spot: 'kailasa.foot', r: 70, obj: 'A hunter blocks the path to Kailasa', boss: 'kirata' },
        { type: 'goto', spot: 'kailasa.summit', r: 30, obj: 'Climb to the summit of Kailasa', final: true }
      ] }
  ];
  var SIDE = [
    { id: 'durga', title: 'The Mother\'s Hill', spot: 'durga.altar', r: 50, text: 'Protect Durga\'s temple and earn her weapons.', foes: [['asura', 4], ['asura_raider', 5]], reward: ['durga_trishula', 'durga_khadga', 'durga_dhanush', 'durga_chakra', 'durga_shakti'] },
    { id: 'skanda', title: 'The Hill of the War God', spot: 'skanda.altar', r: 50, text: 'Pass the test of Kartikeya, the war god.', foes: [['asura', 5], ['rakshasa', 2]], reward: ['vel', 'skanda_shakti'] }
  ];
  var TOTAL_STEPS = CH.reduce(function (a, c) { return a + c.steps.length; }, 0);
  function progress() { if (!state) return 0; var n = 0; for (var i = 0; i < state.ch && i < CH.length; i++) n += CH[i].steps.length; if (state.ch < CH.length) n += state.step; return Math.min(1, n / TOTAL_STEPS * 0.92 + Math.min(1, (state.weapons.length - 1) / (LG.WEAPON_LIST.length - 1)) * 0.08); }
  function curStep() { var c = CH[state.ch]; return c ? c.steps[state.step] : null; }
  game.chapters = function () {
    return CH.map(function (c, i) { return { title: c.title, text: c.text, state: i < state.ch ? 'done' : i === state.ch ? 'active' : 'locked', step: i === state.ch && c.steps[state.step] ? c.steps[state.step].obj : '' }; })
      .concat(SIDE.map(function (s) { return { title: s.title, text: s.text, optional: true, state: state.side[s.id] ? 'done' : state.ch >= 1 ? 'active' : 'locked', step: state.side[s.id] ? '' : 'Visit ' + LG.region(s.id === 'durga' ? 'vindhya' : 'skanda').name }; }));
  };
  function stepPos(st) { if (!st) return null; if (st.spot && LG.spots[st.spot]) return LG.spots[st.spot]; if (st.region) { var R = LG.region(st.region); return { x: R.x, y: LG.height(R.x, R.z), z: R.z }; } return null; }
  game.objectivePos = function () { return stepPos(curStep()); };

  /* ---------------------------------------------------------------- the kingdom */
  game.BUILDINGS = {
    barracks: { name: 'Barracks', desc: 'Holds more soldiers.', cost: 300 },
    temple: { name: 'Rudreshwara temple', desc: 'More tejas from prayer and faster tejas recovery. Raises dharma.', cost: 260 },
    granary: { name: 'Granaries', desc: 'More prosperity and tribute each year.', cost: 220 },
    forge: { name: 'Royal forge', desc: 'Every weapon strikes 8% harder per level.', cost: 400 }
  };
  game.armyCap = function () { return 30 + state.build.barracks * 25; };
  game.tributeOf = function (id) { var R = LG.region(id); if (!R || !R.tribute) return 0; var gov = state.children.some(function (c) { return c.gov === id; }); var vas = state.done['vassal-' + id]; return Math.round(R.tribute * (gov ? 1.3 : 1) * (vas ? 0.6 : 1)); };
  game.income = function () { var t = 120 + state.build.granary * 40; state.owned.forEach(function (id) { t += game.tributeOf(id); }); return Math.round(t * (0.6 + state.prosperity / 125)) - state.army; };
  // the charioteer knows the road to wherever the story leads next, even if you have never been there
  function nearObjective(R) { var ob = R.x != null && game.objectivePos && game.objectivePos(); return !!ob && Math.hypot(ob.x - R.x, ob.z - R.z) < 220; }
  game.regionStatus = function (id) {
    var R = LG.region(id), owned = state.owned.indexOf(id) >= 0, visited = state.visited.indexOf(id) >= 0 || nearObjective(R);
    if (R.kind === 'capital') return { label: 'your capital', owned: true, travel: true, detail: 'Palace, Rudreshwara temple, ghats, market, barracks.' };
    if (R.kind === 'territory') return owned ? { label: 'your territory', owned: true, travel: true, detail: 'Tribute ' + game.tributeOf(id) + ' suvarna a year.' } : { label: 'hostile territory', hostile: true, travel: visited, detail: 'Enemy strength ' + R.power + '.' };
    return { label: 'sacred place', travel: visited, detail: state.visited.indexOf(id) >= 0 ? 'You have walked here.' : visited ? 'Your task is here. The royal chariot knows the road.' : 'Not yet visited.' };
  };
  game.buildUp = function (k) { var lv = state.build[k], cost = game.BUILDINGS[k].cost * (lv + 1); if (lv >= 5) return; if (state.gold < cost) { K.hud.toast('Not enough suvarna'); return; } state.gold -= cost; state.build[k]++; if (k === 'temple') state.dharma = Math.min(100, state.dharma + 3); K.audio.success(); K.hud.toast(game.BUILDINGS[k].name + ' raised to level ' + state.build[k]); save(); };
  game.recruit = function (n) { var cost = n * 12; if (state.gold < cost) { K.hud.toast('Not enough suvarna'); return; } if (state.army + n > game.armyCap()) { K.hud.toast('The barracks are full: build them up'); return; } state.gold -= cost; state.army += n; K.audio.coin(); save(); };
  game.marriageOffers = function () { return state.offers; };
  function offerFrom(house, special) {
    var g = LG.hero.gender === 'f' ? 'm' : 'f', r = Math.random;
    var name = LG.pick(r, GOLD_NAMES[g]);
    var gifts = [['a dowry of 600 suvarna', function () { state.gold += 600; }], ['20 soldiers of their house', function () { state.army += 20; }], ['the friendship of their kingdom (+10 prosperity)', function () { state.prosperity = Math.min(100, state.prosperity + 10); }]];
    var gi = Math.floor(r() * gifts.length);
    state.offers.push({ name: name, g: g, title: g === 'f' ? 'Princess' : 'Prince', house: house, gift: gifts[gi][0], gi: gi, special: !!special });
    K.hud.toast('Marriage offer: ' + name + ' of ' + house + ' (press H)');
  }
  game.wed = function (i) {
    var o = state.offers.splice(i, 1)[0]; if (!o) return;
    var gifts = [function () { state.gold += 600; }, function () { state.army = Math.min(game.armyCap() + 20, state.army + 20); }, function () { state.prosperity = Math.min(100, state.prosperity + 10); }];
    gifts[o.gi]();
    state.spouses.push({ name: o.name, g: o.g, title: o.g === 'f' ? 'Queen' : 'Consort', house: o.house, day: state.day });
    UI.banner('a royal wedding', LG.hero.name + ' & ' + o.name, 'Your house joins ' + o.house, 5000, 'gold');
    K.audio.success(); spawnFamily(); save();
  };
  game.appointGovernor = function (cid) {
    var c = state.children.find(function (x) { return x.id === cid; }); if (!c) return;
    var free = state.owned.filter(function (id) { return id !== 'vajrapuri' && !state.children.some(function (x) { return x.gov === id; }); });
    if (!free.length) { K.hud.toast('Conquer a territory first'); return; }
    c.gov = free[0]; K.hud.toast(c.name + ' now governs ' + LG.region(c.gov).name + ' (+30% tribute)'); save();
  };
  game.question = function (i) {
    var p = state.prisoners[i]; if (!p) return;
    p.told = true; state.dharma = Math.max(0, state.dharma - 2); var g = 200 + Math.floor(Math.random() * 300); state.gold += g;
    UI.popup('The prisoner speaks', '<p>' + LG.esc(p.name) + ' tells you about a hidden treasury. <b>+' + g + ' suvarna</b>.</p>');
    save();
  };
  game.release = function (i) { var p = state.prisoners.splice(i, 1)[0]; if (p) { state.dharma = Math.min(100, state.dharma + 4); K.hud.toast(p.name + ' is released. Dharma rises.'); save(); } };
  function yearPasses(rested) {
    state.day++;
    var inc = game.income(); state.gold = Math.max(0, state.gold + inc);
    state.prosperity = LG.clamp(state.prosperity + (state.build.granary - 1) * 1.5 + (inc > 0 ? 1 : -3), 0, 100);
    // births
    var born = [];
    state.spouses.forEach(function (sp) {
      if (state.children.length >= 9 || Math.random() > 0.42) return;
      var g = Math.random() < 0.5 ? 'm' : 'f', nm = LG.pick(Math.random, GOLD_NAMES[g].filter(function (n) { return !state.children.some(function (c) { return c.name === n; }); }));
      var c = { id: Date.now() % 1e7 + state.children.length, name: nm, g: g, born: state.day, parent: sp.name };
      state.children.push(c); born.push(c);
      if (state.heir == null) state.heir = c.id;
    });
    if (state.day % 2 === 0 && state.offers.length < 3) offerFrom(LG.pick(Math.random, HOUSES));
    var msg = 'Income: <b>' + (inc >= 0 ? '+' : '') + inc + ' suvarna</b>. Treasury: ' + state.gold + '.';
    born.forEach(function (c) { msg += '<br><br>A ' + (c.g === 'f' ? 'daughter' : 'son') + ' is born: <b>' + (c.g === 'f' ? 'Princess ' : 'Prince ') + LG.esc(c.name) + '</b>.' + (state.heir === c.id ? ' This child is your heir.' : ''); });
    state.children.forEach(function (c) { if (state.day - c.born === 16) msg += '<br><br>' + LG.esc(c.name) + ' is grown up and can now govern a territory.'; });
    UI.popup('Year ' + state.day + ' of your reign', msg, null, { kicker: rested ? 'the seasons turn' : 'a year passes' });
    if (born.length) spawnFamily();
    save();
  }

  /* ---------------------------------------------------------------- weapons */
  function grant(ids, silent) {
    var got = [];
    ids.forEach(function (id) { if (state.weapons.indexOf(id) < 0) { state.weapons.push(id); got.push(id); } });
    if (!got.length) return;
    got.forEach(function (id, i) {
      var w = LG.WEAPONS[id];
      setTimeout(function () { UI.banner(LG.RARITY[w.rar].name + ' weapon of ' + w.god, w.name, w.power, 3600, w.rar); K.audio.success(); fx.ring(player.pos, w.glow || 0xffe0a0, 0.5, 6, 0.8); }, i * 3800);
      if (LG.CLASSES[w.cls].invoked && !state.astra) state.astra = id;
      if (!LG.CLASSES[w.cls].invoked && !LG.CLASSES[w.cls].tool) { var e = state.slots.indexOf(null); if (e >= 0) state.slots[e] = id; }
    });
    if (!silent && !state.tut.inv) { state.tut.inv = 1; setTimeout(function () { UI.popup('Divine weapons', '<p>Press <kbd>Tab</kbd> to open the <b>Armoury</b>. Pick a weapon for slots <kbd>1</kbd> to <kbd>4</kbd>, and an <b>astra</b> for <kbd>F</kbd>.</p>'); }, got.length * 3800); }
    K.oc.earn(10 * got.length, 'Divine weapon', 'w-' + got.join('-'));
    save();
  }
  game.equip = function (slot, id) { if (slot === 'astra') state.astra = id; else holdWeapon(id); save(); };
  game.setSlot = function (i, id) { var j = state.slots.indexOf(id); if (j >= 0) state.slots[j] = state.slots[i]; state.slots[i] = id; save(); };
  function holdWeapon(id) {
    if (!LG.WEAPONS[id]) return;
    state.main = id; player.combo = 0;
    if (wmesh) { wmesh.parent && wmesh.parent.remove(wmesh); }
    wmesh = LG.weaponMesh(id); wmesh.rotation.x = PI / 2;
    var cls = LG.WEAPONS[id].cls;
    if (cls === 'bow') hero.handL.add(wmesh); else hero.hand.add(wmesh);
    if (cls === 'spear' || cls === 'trident' || cls === 'staff') wmesh.position.set(0, 0, 0);
    wmesh.traverse(function (m) { if (m.isMesh) m.castShadow = true; });
    // one light moves from weapon to weapon (adding or dropping a light recompiles every lit shader in the scene)
    var gw = LG.WEAPONS[id].glow; glow.w.color.setHex(gw || 0xffffff); glow.wi = gw ? 0.8 : 0;
  }

  function keepAuraCounted(h, parent) {
    if (!h.aura) return;
    var s = new THREE.PointLight(0xffd49a, 0, 6, 2); s.position.set(0, -10000, 0); s.castShadow = false; s.name = 'aura-standin'; parent.add(s);
    var vis = h.root.visible; s.visible = !vis;
    Object.defineProperty(h.root, 'visible', { configurable: true, enumerable: true, get: function () { return vis; }, set: function (v) { vis = v; s.visible = !v; } });
  }

  /* ---------------------------------------------------------------- the player */
  function makePlayer() {
    player = { pos: new V3(), vel: new V3(), yaw: 0, alive: true, onGround: true, state: 'move', t: 0, combo: 0, swing: null, queued: false, block: false, blockT: 0, dodgeT: 0, dodgeCd: 0, iframes: 0, lock: null, stride: false, swim: false, castT: 0, hitstop: 0, comboHits: 0, comboT: 0, lastStep: 0, holdE: 0, aim: false, shootCd: 0 };
    var g = state.gender;
    hero = g === 'f' ? heroF : heroM;
    heroM.root.visible = g !== 'f'; heroF.root.visible = g === 'f';
    LG.hero.name = state.name; LG.hero.gender = g;
    holdWeapon(state.main);
  }
  var cam = { yaw: PI, pitch: 0.16, dist: 4.3, want: 4.3, reach: 1, pos: new V3(), shake: 0 };

  function spawnAt(p, yaw) { player.pos.set(p.x, LG.ground(p.x, p.z), p.z); player.yaw = yaw || 0; cam.yaw = player.yaw; player.vel.set(0, 0, 0); player.vault = null; }

  var _f = new V3(), _r = new V3(), _t = new V3(), _t2 = new V3();
  function updatePlayer(dt, input, time) {
    var P = player, inp = input;
    var mv = inp.move(), look = inp.look(dt);
    if (!ctx.uiMode) { cam.yaw -= look.x; cam.pitch = LG.clamp(cam.pitch + look.y, -0.5, 1.15); }
    if (inp.mouse.wheel && !ctx.uiMode) { if (LG.WEAPONS[state.main].cls === 'bow' && P.aim) {} else cam.want = LG.clamp(cam.want + inp.mouse.wheel * 0.5, 2.4, 9); }
    _f.set(Math.sin(cam.yaw), 0, Math.cos(cam.yaw)); _r.set(-Math.cos(cam.yaw), 0, Math.sin(cam.yaw));
    var w = LG.WEAPONS[state.main], cls = LG.CLASSES[w.cls];
    P.t += dt; P.dodgeCd -= dt; P.iframes -= dt; P.shootCd -= dt; P.comboT -= dt; if (P.comboT <= 0 && P.comboHits) { P.comboHits = 0; UI.combo(0); }
    // regen
    state.tejas = Math.min(100, state.tejas + dt * (1.2 + state.build.temple * 0.25) * (P.stride ? 0 : 1));
    if (P.alive && time - P.lastHurt > 4) state.hp = Math.min(maxHP(), state.hp + dt * 9);
    if (!P.alive) { hero.pose('dead', dt, { rate: 6 }); return; }
    var busy = P.state === 'attack' || P.state === 'dodge' || P.state === 'cast' || P.state === 'pray' || P.state === 'sit' || P.state === 'kneel';
    // aiming a bow
    P.aim = cls.ranged && inp.mouse.down[2] && !busy && !ctx.uiMode;
    P.block = !cls.ranged && inp.mouse.down[2] && !busy && !ctx.uiMode;
    if (P.block && !P.wasBlock) P.blockT = time; P.wasBlock = P.block;
    // lock on
    if (inp.hit('KeyQ')) { if (P.lock) P.lock = null; else { P.lock = foes.nearest(P.pos, 30); if (P.lock) K.audio.ui(); } }
    if (P.lock && (!P.lock.alive || P.lock.surrender || P.lock.pos.distanceTo(P.pos) > 45)) P.lock = null;
    // divine stride
    if (inp.hit('KeyX')) { P.stride = !P.stride && state.tejas > 10; if (P.stride) { K.audio.noise(0.6, { vol: 0.12, freq: 1600, slide: 400 }); if (!state.tut.stride) { state.tut.stride = 1; } } }
    if (P.stride) { state.tejas -= dt * 2.2; if (state.tejas <= 0 || (mv.x === 0 && mv.y === 0)) P.stride = false; }
    var speed = 0, wantV = _t.set(0, 0, 0);
    if (!busy) {
      var run = inp.down('ShiftLeft') || inp.down('ShiftRight');
      var maxS = P.stride ? 26 : run ? 9.5 : 4.2;
      if (P.block || P.aim) maxS = 2.4;
      if (P.swim) maxS = run ? 4.5 : 2.8;
      wantV.addScaledVector(_f, mv.y).addScaledVector(_r, mv.x);
      if (wantV.lengthSq() > 0.001) { wantV.normalize().multiplyScalar(maxS * Math.min(1, Math.hypot(mv.x, mv.y))); }
      // facing: toward movement, or toward the lock target / aim direction
      if (P.lock && !P.stride) P.yaw = K.dampAngle(P.yaw, Math.atan2(P.lock.pos.x - P.pos.x, P.lock.pos.z - P.pos.z), 12, dt);
      else if (P.aim || P.block) P.yaw = K.dampAngle(P.yaw, cam.yaw, 14, dt);
      else if (wantV.lengthSq() > 0.01) P.yaw = K.dampAngle(P.yaw, Math.atan2(wantV.x, wantV.z), P.stride ? 6 : 11, dt);
    }
    var accel = P.onGround ? (P.stride ? 5 : 12) : 2;
    P.vel.x += (wantV.x - P.vel.x) * Math.min(1, dt * accel); P.vel.z += (wantV.z - P.vel.z) * Math.min(1, dt * accel);
    // jump
    if (inp.hit('Space') && P.onGround && !busy && !P.swim) { P.vel.y = 7.5; P.onGround = false; K.audio.step(); }
    // dodge roll
    if (inp.hit('KeyC') && P.dodgeCd <= 0 && P.onGround && P.state !== 'cast') {
      P.state = 'dodge'; P.t = 0; P.dodgeCd = 0.75; P.iframes = 0.42; P.swing = null;
      var dv = wantV.lengthSq() > 0.01 ? _t2.copy(wantV).normalize() : _t2.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
      P.vel.x = dv.x * 13; P.vel.z = dv.z * 13; P.yaw = Math.atan2(dv.x, dv.z); K.audio.noise(0.2, { vol: 0.08, freq: 700 });
    }
    // attack
    if (inp.mouse.hit[0] && !ctx.uiMode) {
      if (cls.ranged) { if (P.shootCd <= 0 && !busy) shoot(w); }
      else if (P.state === 'attack') P.queued = true;
      else if (!busy || P.state === 'move') startSwing(w, cls);
    }
    // astra
    if (inp.hit('KeyF') && !busy) invokeAstra();
    if (inp.hit('KeyG') && !busy && state.weapons.indexOf('varuna_pasha') >= 0) castPasha();
    // quick slots
    for (var s = 0; s < 4; s++) if (inp.hit('Digit' + (s + 1)) && state.slots[s] && state.slots[s] !== state.main && !busy) { holdWeapon(state.slots[s]); K.audio.ui(); }
    if (inp.mouse.wheel && ctx.uiMode === false && inp.down('AltLeft')) {}
    // state machines
    var poseName = 'idle', poseO = { speed: Math.hypot(P.vel.x, P.vel.z) };
    if (P.state === 'attack') {
      var sw = P.swing, k = P.t / sw.dur;
      poseName = 'attack'; poseO.move = LG.SWINGS[sw.name]; poseO.k = k; poseO.rate = 30;
      // a short lunge into the strike
      if (k > 0.22 && k < 0.52) { var lp = sw.name === 'cleave' ? 62 : sw.name === 'thrust' ? 52 : 34; if (P.lock && P.lock.pos.distanceTo(P.pos) < cls.reach * 0.55) lp *= 0.2; P.vel.x += Math.sin(P.yaw) * dt * lp; P.vel.z += Math.cos(P.yaw) * dt * lp; }
      P.vel.x *= Math.exp(-dt * 6); P.vel.z *= Math.exp(-dt * 6);
      if (!sw.hitDone && k >= sw.hit) { sw.hitDone = true; strike(w, cls, sw); }
      if (P.queued && k > 0.62) { P.queued = false; startSwing(w, cls); }
      else if (k >= 1) { P.state = 'move'; P.combo = 0; }
    } else if (P.state === 'dodge') {
      var dk = P.t / 0.55; poseName = 'dodge'; poseO.k = Math.min(1, dk); poseO.snap = true;
      P.vel.x *= Math.exp(-dt * 2.5); P.vel.z *= Math.exp(-dt * 2.5);
      if (dk >= 1) P.state = 'move';
    } else if (P.state === 'cast') {
      poseName = 'cast'; poseO.k = Math.min(1, P.t / 0.5); P.vel.multiplyScalar(Math.exp(-dt * 8));
      if (P.t > 1.1) P.state = 'move';
    } else if (P.state === 'pray' || P.state === 'kneel' || P.state === 'sit') {
      poseName = P.state; P.vel.set(0, P.vel.y, 0);
    } else {
      var sp = Math.hypot(P.vel.x, P.vel.z);
      if (P.swim) poseName = 'swim';
      else if (!P.onGround) poseName = 'jump';
      else if (P.aim) { poseName = 'aim'; poseO.draw = Math.min(1, (time - (P.aimStart || time)) * 3); }
      else if (P.block) poseName = 'block';
      else if (P.stride && sp > 8) poseName = 'sprint';
      else if (sp > 0.4) { poseName = 'walk'; poseO.amp = Math.min(1.1, sp / 4.2); poseO.run = LG.clamp((sp - 4.5) / 4.5, 0, 1); }
      if (P.aim && !P.wasAim) P.aimStart = time;
    }
    P.wasAim = P.aim;
    // integrate
    P.vel.y -= 22 * dt;
    if (P.vault) { P.vel.set(0, 0, 0); if (!LG.leap(P.vault, P.pos, dt)) { P.vault = null; P.onGround = true; K.audio.thud(0.15); } }
    else {
      P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt; P.pos.y += P.vel.y * dt;
      var c = LG.collide(P.pos.x, P.pos.z, 0.42, P.pos.y), hx = c[0] - P.pos.x, hz = c[1] - P.pos.z; P.pos.x = c[0]; P.pos.z = c[1];
      // walking on against a platform of up to 3.4 m, or jumping at it, climbs it
      var push = wantV.lengthSq() > 1 && hx * hx + hz * hz > 1e-6 && wantV.x * hx + wantV.z * hz < 0 && !busy && !P.swim;
      P.pushT = push ? (P.pushT || 0) + dt : 0;
      if (push && (!P.onGround || P.pushT > 0.22)) { P.pushT = 0; var lg = LG.ledge(P.pos.x, P.pos.z, P.pos.y, wantV.x, wantV.z, 3.4); if (lg) { P.vault = { t: 0, d: 0.6, a: [P.pos.x, P.pos.y, P.pos.z], b: lg }; K.audio.step(); } }
    }
    // an elephant is solid: push out of the capsule of its body
    for (var ei = 0; ei < elephants.length; ei++) {
      var el = elephants[ei], edx = P.pos.x - el.pos.x, edz = P.pos.z - el.pos.z; if (Math.abs(edx) > 5 || Math.abs(edz) > 5 || P.pos.y > el.pos.y + 3.2) continue;
      var efx = Math.sin(el.yaw), efz = Math.cos(el.yaw), eu = LG.clamp(edx * efx + edz * efz, -1.3, 2.0), eqx = edx - efx * eu, eqz = edz - efz * eu, eqd = Math.hypot(eqx, eqz) || 0.01;
      if (eqd < 1.55) { P.pos.x += eqx / eqd * (1.55 - eqd); P.pos.z += eqz / eqd * (1.55 - eqd); }
    }
    var gy = LG.ground(P.pos.x, P.pos.z, P.pos.y), wl = LG.water(P.pos.x, P.pos.z);
    P.swim = wl > -999 && wl - gy > 1.4;
    if (P.swim) { var sy = wl - 1.25; if (P.pos.y < sy) { P.pos.y += (sy - P.pos.y) * Math.min(1, dt * 6); P.vel.y = 0; P.onGround = true; } }
    else if (P.vault) P.onGround = false;
    else if (P.pos.y <= gy + 0.02) { if (!P.onGround && P.vel.y < -12) { fx.Psmoke.burst(P.pos, 8, 2, 0xb8a888, 1, 0.6, -0.5); K.audio.thud(0.3); } P.pos.y = gy; P.vel.y = 0; P.onGround = true; }
    else if (P.pos.y - gy < 0.45 && P.vel.y <= 0) { P.pos.y = gy; P.vel.y = 0; P.onGround = true; }
    else P.onGround = false;
    // footsteps and stride trail
    var spd = Math.hypot(P.vel.x, P.vel.z);
    if (P.onGround && spd > 1 && !P.swim) { var ph = Math.floor(hero.phase / PI); if (ph !== P.lastStep) { P.lastStep = ph; K.audio.step(spd < 5); } }
    if (P.stride && spd > 8) { for (var i = 0; i < 3; i++) fx.P.spawn(P.pos.x + (Math.random() - 0.5) * 0.6, P.pos.y + 0.3 + Math.random() * 1.5, P.pos.z + (Math.random() - 0.5) * 0.6, -P.vel.x * 0.1, 0.4, -P.vel.z * 0.1, Math.random() < 0.5 ? 0xbfe0ff : 0xffe8b0, 0.6, 0.25, 0, 2); }
    if (P.swim && spd > 0.5 && Math.random() < 0.3) fx.P.spawn(P.pos.x, wl + 0.05, P.pos.z, (Math.random() - 0.5), 0.5, (Math.random() - 0.5), 0xe8f4ff, 0.6, 0.3, 2, 1);
    // animate
    hero.pose(poseName, dt, poseO);
    hero.root.position.copy(P.pos); hero.root.rotation.y = P.yaw;
    if (P.state === 'attack' && wmesh && wmesh.userData.tip && P.t / P.swing.dur > 0.2 && P.t / P.swing.dur < 0.78) { hero.root.updateMatrixWorld(true); var ta = new V3(0, wmesh.userData.tip * (w.cls === 'blade' ? 0.2 : 0.62), 0), tb = new V3(0, wmesh.userData.tip, 0); trail.push(wmesh.localToWorld(ta), wmesh.localToWorld(tb)); }
    if (wmesh && wmesh.userData.spin) wmesh.userData.spin.rotation.z += dt * 8;
    if (hero.aura) hero.aura.intensity = 0.25 + lights.night * 0.9 + (P.state === 'cast' ? 3 : 0);
  }
  function maxHP() { return 220 + state.weapons.length * 4 + (state.done.trishul ? 200 : 0); }
  game.maxHP = maxHP;

  function startSwing(w, cls) {
    var P = player;
    var i = P.combo % cls.combo.length;
    P.swing = { name: cls.combo[i], dur: cls.dur[i] * (state.done.trishul && w.id === 'trishul' ? 0.85 : 1), hit: cls.hit[i] / cls.dur[i], mult: cls.mult[i], idx: i, hitDone: false };
    P.combo++; P.state = 'attack'; P.t = 0; P.queued = false;
    if (P.lock) P.yaw = Math.atan2(P.lock.pos.x - P.pos.x, P.lock.pos.z - P.pos.z);
    P.swing.last = i === cls.combo.length - 1; P.swing.wt = WEIGHT[w.cls] == null ? 0.3 : WEIGHT[w.cls]; trail.color(w.glow || 0xffe8c8); trail.life = 0.13 + P.swing.wt * 0.07;
    var sn = P.swing; setTimeout(function () { if (P.swing === sn && P.state === 'attack') LG.Sfx.swing(LG.clamp(sn.wt + (sn.name === 'cleave' || sn.name === 'smash' ? 0.25 : 0), 0, 1)); }, Math.max(0, (sn.hit * sn.dur - 0.12) * 1000));
  }
  // how heavy each kind of weapon is in the hand
  var WEIGHT = { blade: 0.25, spear: 0.3, trident: 0.55, thunder: 0.4, staff: 0.5, axe: 0.75, mace: 1, disc: 0.2 }, POWER = { blade: 1, spear: 1.1, trident: 1.5, thunder: 1.4, staff: 1.4, axe: 1.9, mace: 2.3 }, trail = null, slowmo = 0;
  function strike(w, cls, sw) {
    var P = player, base = LG.weaponDamage(w.id) * sw.mult * (1 + state.build.forge * 0.08);
    var reach = cls.reach, arc = cls.arc, origin = _t.copy(P.pos), hits = 0;
    origin.y += 1;
    var tip = _t2.set(P.pos.x + Math.sin(P.yaw) * reach * 0.6, P.pos.y + 1.1, P.pos.z + Math.cos(P.yaw) * reach * 0.6);
    var big = sw.name === 'smash' || sw.name === 'cleave', power = (POWER[w.cls] || 1) * (big ? 1.7 : sw.last ? 1.4 : 1), solid = false, felled = 0, hdir = new V3(Math.sin(P.yaw), 0, Math.cos(P.yaw)), away = new V3();
    if (sw.name === 'spin') fx.slash(tip, P.yaw, w.glow || 0xfff0d0, true);
    var kind = w.id === 'kaladanda' ? 'death' : w.id === 'trishul' ? 'shiva' : 'blade';
    if (cls.thrown) {
      // discus: thrown, seeks up to four foes and returns to the hand
      wmesh.visible = false;
      var d = LG.weaponMesh(w.id); d.scale.setScalar(1.6);
      var tgt = P.lock || foes.nearest(P.pos, 30, function (f) { return Math.abs(LG.wrap(Math.atan2(f.pos.x - P.pos.x, f.pos.z - P.pos.z) - P.yaw)) < 1.2; });
      var seeks = 0;
      var proj = { pos: origin.clone().add(new V3(Math.sin(P.yaw), 0.4, Math.cos(P.yaw))), vel: new V3(Math.sin(P.yaw) * 34, 0, Math.cos(P.yaw) * 34), mesh: d, spin: 30, color: w.glow || 0xffd06a, trail: 0.4, r: 1.6, dmg: base * 1.4, kind: 'disc', pierce: true, life: 3.2, home: tgt, out: 1.3, returnTo: P, onReturn: function () { wmesh.visible = true; K.audio.tone(1400, 0.15, { type: 'triangle', vol: 0.05 }); },
        onHit: function (f) { seeks++; onHitFX(f, base * 1.4, true); var n = foes.nearest(f.pos, 18, function (x) { return x !== f; }); proj.home = seeks < 4 ? n : null; } };
      fx.shoot(proj);
      setTimeout(function () { if (wmesh) wmesh.visible = true; }, 3300);
      return;
    }
    var targets = foes.inRadius(P.pos, reach + 1.2);
    targets.forEach(function (f) {
      var a = Math.abs(LG.wrap(Math.atan2(f.pos.x - P.pos.x, f.pos.z - P.pos.z) - P.yaw)), d = Math.hypot(f.pos.x - P.pos.x, f.pos.z - P.pos.z);
      if (sw.name === 'spin' || a < arc || d < 1.2 + (f.radius || 0)) { if (d < reach + (f.radius || 0.5)) { var crit = Math.random() < 0.12; var dmg = base * (crit ? 1.8 : 1); dmg = foes.damage(f, dmg, P.pos, kind, { power: power, push: big ? 9 : 4.5, stun: w.id === 'durga_trishula' ? 0.8 : 0 }); if (dmg) { hits++; if (!f.alive) felled++; if (f.blocked || f.T.armour || f.RO.ar > 0.1) solid = true; away.copy(f.pos).sub(P.pos).setY(0).normalize().addScaledVector(hdir, 0.6).normalize(); if (!f.blocked) fx.hit(_t.set(f.pos.x - away.x * (f.radius || 0.5) * 0.7, f.pos.y + (big ? 1.45 : 1.2) * (f.T.scale || 1), f.pos.z - away.z * (f.radius || 0.5) * 0.7), away, { metal: solid, heavy: big || crit, crit: crit, color: w.rar === 'mortal' ? null : w.glow }); onHitFX(f, dmg, crit); } } }
    });
    if (army.units.length) army.inRadius(P.pos, reach + 0.6, 'foe').forEach(function (u) { var a = Math.abs(LG.wrap(Math.atan2(u.pos.x - P.pos.x, u.pos.z - P.pos.z) - P.yaw)); if (a < arc + 0.3 || sw.name === 'spin') { army.damage(u, base * 1.5, P.pos, { pierce: power > 2, push: big ? 1.5 : 1 }); hits++; if (!u.alive) felled += 0.4; if (u.role !== 'archer') solid = true; away.copy(u.pos).sub(P.pos).setY(0).normalize(); fx.hit(_t.copy(u.pos).setY(u.pos.y + 1.2), away, { metal: u.role !== 'archer', heavy: big }); } });
    // weapon powers
    if (w.cls === 'thunder' && (sw.idx > 0)) {
      var from = new V3(P.pos.x, P.pos.y + 8, P.pos.z), near = foes.inRadius(P.pos, 14).slice(0, 4), prev = new V3(P.pos.x + Math.sin(P.yaw) * 2, P.pos.y + 1, P.pos.z + Math.cos(P.yaw) * 2);
      fx.bolt(from, prev.clone(), 0xcfe8ff, 0.1);
      near.forEach(function (f) { var q = f.pos.clone(); q.y += 1.2; fx.bolt(prev.clone(), q, 0xbfe0ff, 0.07); prev = q; var dd = foes.damage(f, base * 0.9, P.pos, 'thunder', { stun: 0.6 }); if (dd) onHitFX(f, dd, false); });
      army.inRadius(P.pos, 10, 'foe').forEach(function (u) { army.damage(u, 40, P.pos); });
      K.audio.noise(0.5, { vol: 0.25, freq: 3000, slide: 200 }); cam.shake = Math.max(cam.shake, 0.35);
    }
    if (sw.name === 'smash' && (w.cls === 'mace' || w.cls === 'trident' || w.cls === 'axe' || w.cls === 'staff')) {
      var qp = P.pos.clone().add(new V3(Math.sin(P.yaw) * 2, 0, Math.cos(P.yaw) * 2));
      fx.ring(qp, w.glow || 0xffd8a0, 0.5, w.rar === 'supreme' || w.rar === 'mahadeva' ? 10 : 5, 0.45); fx.Psmoke.burst(qp, 12, 4, 0xa89878, 1.2, 1.2, -0.6);
      if (w.rar !== 'mortal') foes.inRadius(qp, w.id === 'kaumodaki' || w.id === 'trishul' ? 8 : 4.5).forEach(function (f) { var dd = foes.damage(f, base * 0.6, qp, kind, { push: 10 }); if (dd) onHitFX(f, dd, false); });
      cam.shake = Math.max(cam.shake, 0.45); K.audio.thud(0.7);
      if (w.id === 'parashu') { for (var i = 1; i <= 8; i++) { (function (i) { setTimeout(function () { var lp = P.pos.clone().add(new V3(Math.sin(P.yaw) * i * 2, 0, Math.cos(P.yaw) * i * 2)); lp.y = LG.ground(lp.x, lp.z); fx.Psmoke.burst(lp, 6, 4, 0x8a7a68, 1, 1.2, -1); fx.P.burst(lp, 8, 6, 0xa0d0ff, 0.4, 0.2); foes.inRadius(lp, 2.2).forEach(function (f) { foes.damage(f, base * 0.7, lp, 'axe', { lift: 3 }); }); }, i * 45); })(i); } }
    }
    if (w.id === 'trishul') { fx.P.burst(tip, 40, 10, 0x8ae0ff, 0.6, 0.35, 2); foes.inRadius(tip, 5).forEach(function (f) { foes.damage(f, base * 0.5, P.pos, 'shiva'); }); }
    if (w.id === 'nandaka' && sw.last) fx.shoot({ pos: tip.clone(), vel: new V3(Math.sin(P.yaw) * 30, 0, Math.cos(P.yaw) * 30), color: 0x9fc8ff, trail: 0.9, r: 2.2, dmg: base, pierce: true, life: 0.8, kind: 'light' });
    if (w.id === 'durga_shakti' && sw.last) fx.shoot({ pos: tip.clone(), vel: new V3(Math.sin(P.yaw) * 26, 0, Math.cos(P.yaw) * 26), color: 0xff8a3a, trail: 0.9, r: 1.6, dmg: base, pierce: true, life: 0.7, kind: 'fire' });
    if (w.id === 'chandrahas') fx.ring(tip, 0xdfe8ff, 0.5, 3, 0.4);
    if (w.id === 'brahmadanda' && sw.name === 'spin') { fx.ring(P.pos, 0xffe0a0, 0.5, 7, 0.6); foes.inRadius(P.pos, 6).forEach(function (f) { foes.damage(f, base * 0.3, P.pos, 'ward', { push: 14 }); }); }
    if (hits) {
      // the blade bites: time holds for a breath, longer for a heavy weapon and for a kill, and the view is knocked along the cut
      player.hitstop = Math.min(0.17, 0.045 + sw.wt * 0.04 + (big ? 0.045 : 0) + Math.min(1, felled) * 0.05); cam.shake = Math.max(cam.shake, big ? 0.42 : 0.16 + sw.wt * 0.12);
      var kk = (big ? 0.05 : 0.022) + sw.wt * 0.014; cam.kx = (sw.name === 'slash1' ? 1 : sw.name === 'slash2' ? -1 : 0) * kk; cam.ky = (sw.name === 'rise' ? -1 : 0.8) * kk; cam.punch = big ? 5 : 2;
      LG.Sfx.hit(big || sw.wt > 0.7, solid); state.tejas = Math.min(100, state.tejas + hits * 1.2);
    }
  }
  var _sv = new V3();
  function screenOf(p) { _sv.copy(p).project(ctx.camera); return [(_sv.x * 0.5 + 0.5) * window.innerWidth, (-_sv.y * 0.5 + 0.5) * window.innerHeight, _sv.z < 1]; }
  function onHitFX(f, dmg, crit) {
    var p = f.pos.clone(); p.y += 1.6 * (f.T.scale || 1);
    var s = screenOf(p); if (s[2]) UI.num(s[0] + (Math.random() - 0.5) * 30, s[1], dmg, f.blocked ? 'block' : crit ? 'crit' : f.boss ? 'boss' : ''); if (f.blocked === 'broken') K.hud.toast('Shield broken!'); else if (f.blocked && !state.tut.shield) { state.tut.shield = 1; K.hud.toast('Shields stop cuts from the front. Go round, or use a heavy blow.'); }
    player.comboHits++; player.comboT = 2.2; UI.combo(player.comboHits);
    if (crit) cam.shake = Math.max(cam.shake, 0.3);
  }
  function shoot(w) {
    var P = player; P.shootCd = w.id === 'vijaya' ? 0.55 : 0.38;
    var dir = new V3(), src = hero.handL.getWorldPosition(new V3());
    if (P.lock) { dir.copy(P.lock.pos).add(new V3(0, 1.3 * (P.lock.T.scale || 1), 0)).sub(src).normalize(); }
    else { ctx.camera.getWorldDirection(dir); var aimP = ctx.camera.position.clone().addScaledVector(dir, 60); dir.copy(aimP).sub(src).normalize(); }
    P.yaw = Math.atan2(dir.x, dir.z);
    var n = w.id === 'vijaya' ? 3 : 1, col = w.glow || 0xfff0d0, dmg = LG.weaponDamage(w.id) * 1.1 * (1 + state.build.forge * 0.08);
    for (var i = 0; i < n; i++) {
      var d = dir.clone(); if (n > 1) d.applyAxisAngle(new V3(0, 1, 0), (i - 1) * 0.06);
      var colI = w.id === 'indradhanush' ? [0xff3030, 0xff9a20, 0xffe030, 0x40e050, 0x30a0ff, 0x5050ff, 0xb050ff][Math.floor(Math.random() * 7)] : col;
      fx.shoot({ pos: src.clone(), vel: d.multiplyScalar(85), color: colI, trail: w.id === 'pinaka' ? 0.7 : 0.3, r: 1.0, dmg: dmg, kind: 'arrow', pierce: w.id === 'indradhanush', home: w.id === 'sharanga' ? P.lock : null, life: 1.6,
        onHit: function (f, p) { onHitFX(f, dmg, false); if (w.id === 'pinaka') { fx.ring(p, 0x7fd8ff, 0.5, 5, 0.4); foes.inRadius(p, 4).forEach(function (o) { if (o !== f) foes.damage(o, dmg * 0.6, p, 'shiva'); }); } },
        onGround: w.id === 'pinaka' ? function (p) { fx.ring(p, 0x7fd8ff, 0.5, 5, 0.4); } : null });
    }
    // arrows also strike enemy soldiers
    army.inRadius(P.pos.clone().addScaledVector(dir, 12), 10, 'foe').slice(0, 1).forEach(function (u) { army.damage(u, dmg, P.pos); });
    LG.Sfx.bow(1); cam.ky = -0.012;
  }
  function invokeAstra() {
    var id = state.astra; if (!id) { K.hud.toast('No astra ready. Choose one in the Armoury (Tab).'); return; }
    var w = LG.WEAPONS[id], cost = w.cost || 40;
    if (w.dharma && state.dharma < w.dharma) { K.hud.toast(w.name + ' needs ' + w.dharma + ' dharma'); return; }
    if (state.tejas < cost) { K.hud.toast('Not enough tejas (' + Math.floor(state.tejas) + ' of ' + cost + '). Hit enemies to fill it.'); K.audio.tone(200, 0.2, { vol: 0.05 }); return; }
    state.tejas -= cost;
    player.state = 'cast'; player.t = 0;
    var tgt = player.lock ? player.lock.pos.clone() : null;
    if (!tgt) { var n = foes.nearest(player.pos, 40); tgt = n ? n.pos.clone() : player.pos.clone().add(new V3(Math.sin(player.yaw) * 18, 0, Math.cos(player.yaw) * 18)); tgt.y = LG.ground(tgt.x, tgt.z); }
    var al = foes.alive().filter(function (f) { return !f.surrender; }).sort(function (a, b) { return a.pos.distanceTo(player.pos) - b.pos.distanceTo(player.pos); });
    fx.P.burst(hero.hand.getWorldPosition(new V3()), 40, 6, w.glow || 0xffffff, 0.8, 0.3, -2);
    UI.banner('astra', w.name, '', 1600, 'astra ' + w.rar);
    setTimeout(function () { fx.astra(id, player.pos.clone(), tgt, { target: player.lock || al[0], targets: al.slice(0, 5), power: 1 }); }, 450);
    ctx.stage.grade.uniforms.uFlash.value = 0.25;
  }
  function castPasha() {
    if (state.tejas < 15) { K.hud.toast('Not enough tejas (15 needed)'); return; }
    var f = player.lock || foes.nearest(player.pos, 22); if (!f) return;
    state.tejas -= 15; f.bound = f.boss ? 2.5 : 6; f.stun = 0;
    var a = hero.handL.getWorldPosition(new V3()), b = f.pos.clone(); b.y += 1.2;
    fx.bolt(a, b, 0x6ad8ff, 0.05); fx.ring(f.pos, 0x6ad8ff, 0.5, 2.5, 0.6);
    K.hud.toast('Enemy bound!');
  }
  // feedback on mistakes: short, specific, never repeated too often
  var hits = [], hintT = -99, lowHint = false;
  function hint(t, msg) { if (t - hintT < 18) return; hintT = t; K.hud.toast(msg); }
  function hintOnHit(t, heavy, guarded) {
    hits.push(t); while (hits.length && t - hits[0] > 6) hits.shift();
    if (heavy && !guarded) hint(t, 'Heavy blows are marked by a red ring: roll out with C');
    else if (hits.length >= 3 && !guarded) hint(t, 'Hold RMB to guard. Guard just as a blow lands to parry and stun');
    if (!lowHint && state.hp < maxHP() * 0.3 && enc) { lowHint = true; K.hud.toast('Low health! Move back and rest'); }
  }
  function onPlayerHit(dmg, src, heavy) {
    var P = player; if (!P.alive || P.iframes > 0 || cine || ctx.uiMode || P.state === 'sit') return;   // no wounds while a message covers the screen
    var t = ctx.time;
    // a breath after every wound: many blades at once must not cut you down before you can answer
    if (t - P.lastHurt < (heavy ? 0.25 : 0.5)) return;
    if (P.block) {
      var facing = Math.abs(LG.wrap(Math.atan2(src.pos.x - P.pos.x, src.pos.z - P.pos.z) - P.yaw)) < 1.4;
      if (facing && t - P.blockT < 0.28 && src.T) { src.stun = 1.6; fx.P.burst(_t.copy(P.pos).setY(P.pos.y + 1.3), 24, 8, 0xffe8a0, 0.4, 0.2, 4); fx.ring(P.pos, 0xffe8a0, 0.4, 3, 0.3); LG.Sfx.parry(); slowmo = 0.32; cam.punch = 4; fx.hit(_t.copy(P.pos).setY(P.pos.y + 1.3), new V3(Math.sin(P.yaw), 0, Math.cos(P.yaw)), { metal: true, heavy: true }); K.hud.toast('Parry!'); state.tejas = Math.min(100, state.tejas + 8); return; }
      if (facing) { dmg *= heavy ? 0.45 : 0.2; fx.P.burst(_t.copy(P.pos).setY(P.pos.y + 1.3), 10, 5, 0xffd060, 0.3, 0.12, 4); LG.Sfx.clang(heavy ? 0.9 : 0.55, heavy); }
    }
    dmg *= state.done.trishul ? 0.5 : 1;
    dmg *= Math.min(1, 0.85 + 0.06 * (foes.level || 0));      // the first campaigns forgive more; the last ones nothing
    state.hp -= dmg; P.lastHurt = t;
    hintOnHit(t, heavy, !!P.block);
    ctx.stage.grade.uniforms.uDamage.value = Math.min(1, 0.4 + dmg / 60); cam.shake = Math.max(cam.shake, heavy ? 0.5 : 0.2); if (!P.block) { cam.ky = heavy ? 0.05 : 0.02; if (heavy && src && src.pos) { P.vel.x += (P.pos.x - src.pos.x) * 3; P.vel.z += (P.pos.z - src.pos.z) * 3; } LG.Sfx.hit(!!heavy, false, 0.8); }
    if (state.hp <= 0) die();
  }
  /* a fight the player keeps losing gets a little gentler each time (and says so); winning resets it */
  function assist(n) { state.assistN = n; foes.dmgMul = Math.max(0.6, Math.pow(0.85, n)); foes.maxAttackers = n >= 2 ? 1 : 2; }
  function die() {
    var P = player; P.alive = false; state.hp = 0;
    var key = state.ch + ':' + state.step, lost = !!enc, rs = raidStep(), raid = rs && rs.raid && (!enc || enc.st === rs) ? rs : null;
    if (lost) stepStarted = false;                 // the fight is not over: it starts again when you return
    if (lost) { if (state.assistKey !== key) { state.assistKey = key; state.assistN = 0; } assist((state.assistN || 0) + 1); }
    UI.banner('you have fallen', 'Rise again', 'The gods bring you back', 3400);
    setTimeout(function () {
      ctx.hud.fade(1);
      setTimeout(function () {
        endEncounter(false);
        var sp = LG.spots['palace.terrace']; spawnAt(sp, 0); P.alive = true; P.state = 'move'; state.hp = maxHP() * 0.6;
        ctx.hud.fade(0); UI.popup('Revived', '<p>You are back in Vajrapuri.</p>' + (raid ? '<p>The raiders are still at <b>' + LG.esc(raid.where || 'the land') + '</b>. Follow the red mark on the map.</p>' : '') + (lost ? '<p>The gods help you: enemies now do <b>' + Math.round((1 - foes.dmgMul) * 100) + '% less</b> damage here.</p>' : '') + UI.keyHints([['RMB', 'guard'], ['C', 'roll'], ['F', 'astra']]));
      }, 700);
    }, 2600);
  }

  /* ---------------------------------------------------------------- encounters: trials and battles */
  var enc = null;   // {kind, step, foes:[], boss, commander, region}
  function startEncounter(st, opts) {
    opts = opts || {};
    lowHint = false;
    var at = stepPos(st), R = st.region ? LG.region(st.region) : null;
    var cx = at ? at.x : R.x, cz = at ? at.z : R.z;
    foes.level = army.level = Math.max(0, state.ch); foes.level += st.side ? 1 : 0;
    enc = { st: st, list: [], boss: null, commander: null, region: st.region, center: new V3(cx, 0, cz), t: 0, kind: st.type, side: opts.side };
    var ang = Math.atan2(player.pos.x - cx, player.pos.z - cz);
    // trials come in waves: the first band, then the next (or the great foe) once it is nearly cut down. No ambush of everything at once.
    var group = function (fs) { return function () { for (var i = 0; i < fs[1]; i++) { var a = ang + PI + (Math.random() - 0.5) * 2.4, d = 8 + Math.random() * 14; var f = foes.spawn(fs[0], cx + Math.sin(a) * d * 0.6, cz + Math.cos(a) * d * 0.6, { aggro: 80, yaw: ang }); f.forced = true; f.state = 'fight'; enc.list.push(f); } }; };
    var bossIn = function () { enc.boss = foes.spawn(st.boss, cx - Math.sin(ang) * 6, cz - Math.cos(ang) * 6, { aggro: 90, yaw: ang, hpMul: 1 }); enc.boss.forced = true; enc.boss.state = 'fight'; enc.list.push(enc.boss); UI.banner('a great foe', enc.boss.T.name, '', 3000, 'foe'); };
    enc.waves = (st.foes || []).map(group);
    if (st.boss) enc.waves.push(bossIn);
    var adopt = threat.st === st ? threat.list.filter(function (f) { return f.alive; }) : []; threat.list = []; threat.st = null;
    if (adopt.length) { enc.waves.shift(); adopt.forEach(function (f) { f.threat = false; f.aggro = 80; enc.list.push(f); }); }   // the raiders already here are the first band
    if (st.enemyArmy) { while (enc.waves.length) enc.waves.shift()(); }   // pitched battles start all at once
    else if (!adopt.length && enc.waves.length) enc.waves.shift()();
    if (st.commander) { enc.boss = enc.commander = foes.spawn(st.commander, cx - Math.sin(ang) * 10, cz - Math.cos(ang) * 10, { aggro: 90, yaw: ang, commander: true }); enc.list.push(enc.commander); }
    enc.list.forEach(function (f) { f.forced = true; f.state = 'fight'; });
    if (st.enemyArmy) {
      var n = Math.min(st.enemyArmy[1], 60), allies = Math.min(state.army, 60);
      // the two hosts face each other in ranks: yours forms up behind you, theirs beyond their captain
      var fx1 = cx - Math.sin(ang) * 20, fz1 = cz - Math.cos(ang) * 20; army.host('foe', st.enemyArmy[0], n, fx1, fz1, ang);
      var back = Math.atan2(fx1 - player.pos.x, fz1 - player.pos.z); if (allies) army.host('ally', 'soldier', allies, player.pos.x - Math.sin(back) * 5, player.pos.z - Math.cos(back) * 5, back);
      enc.allies0 = allies;
      LG.Sfx.horn(1);
    }
    if (enc.boss) UI.banner(enc.boss.boss ? 'a great foe' : '', enc.boss.T.name, '', 3000, 'foe');
    lockMusic('battle');
  }
  function endEncounter(won) {
    if (!enc) return;
    var e = enc; enc = null;
    var lostAllies = e.allies0 ? e.allies0 - army.count('ally') : 0;
    if (e.allies0) state.army = Math.max(0, state.army - Math.max(0, lostAllies));
    foes.clear(); army.clear(); UI.boss(null); UI.battle(null); player.lock = null;
    lockMusic('calm');
    return { lost: lostAllies };
  }
  function updateEncounter(dt) {
    if (!enc) return;
    enc.t += dt;
    var alive = enc.list.filter(function (f) { return f.alive && !f.surrender; });
    if (enc.boss) UI.boss(enc.boss.T.name + (enc.boss.immortal ? ' · cannot be defeated' : ''), enc.boss.hp / enc.boss.max);
    if (enc.allies0 != null) UI.battle(army.count('ally'), army.count('foe') + alive.length);
    if (enc.waitJudge || enc.waitBow) return;
    // walking away from a fight leaves it: the foes stay where they were (raids are back on the map), the step is not lost
    var away = Math.hypot(player.pos.x - enc.center.x, player.pos.z - enc.center.z);
    if (away > (enc.kind === 'battle' ? 320 : 200) && !cine) {
      enc.away = (enc.away || 0) + dt;
      if (enc.away > 4) { var left = enc.st; endEncounter(false); if (!left.side) stepStarted = false; K.hud.toast(left.raid ? 'You left. The raiders are still at ' + (left.where || 'the place') : 'You left the fight. Come back to try again'); return; }
    } else enc.away = 0;
    var foeUnits = army.count('foe');
    if (enc.waves && enc.waves.length && alive.filter(function (f) { return !f.boss; }).length <= 1 && enc.t > 3) {
      enc.waves.shift()(); enc.wave = (enc.wave || 1) + 1;
      if (!enc.boss || enc.waves.length) K.hud.toast('Wave ' + enc.wave);
      return;
    }
    if (!alive.length && foeUnits < 4 && enc.t > 2 && !(enc.waves && enc.waves.length)) {
      // victory: the rest flee
      army.units.forEach(function (u) { if (u.team === 'foe' && u.alive) army.damage(u, 999); });
      var st = enc.st, res = endEncounter(true);
      victory(st, res);
    }
  }
  function victory(st, res) {
    slowmo = 0.9;
    K.audio.success();
    if (state.assistN) assist(0);
    if (st.region) { var R = LG.region(st.region); if (state.owned.indexOf(st.region) < 0) state.owned.push(st.region); UI.banner('territory conquered', R.name, 'Tribute: ' + game.tributeOf(st.region) + ' suvarna a year', 5000, 'gold'); state.gold += 300; K.oc.earn(25, 'Conquered ' + R.name, 'conquer-' + st.region); UI.mapDirty(); }
    else UI.banner('victory', st.god ? 'The trial of ' + st.god : 'The ghats are safe', '', 3600, 'gold');
    // a side trial is its own story: it is marked done and must never move the main path on
    var afterGrant = function () { if (st.reward) grant(st.reward); if (st.offer) setTimeout(function () { offerFrom(st.offer, true); }, 2000); if (st.side) { state.side[st.side] = 1; save(); } else advance(); };
    if (st.god) {
      var who = st.god;
      setTimeout(function () { godVoice(who, st.reward); afterGrant(); }, 1200);
    } else afterGrant();
    if (res && res.lost > 0) K.hud.toast(res.lost + ' soldiers lost. Recruit more in the Royal Court (H)');
  }
  function godVoice(who, reward) {
    var lines = { Vayu: 'You stood in my storm. Take my wind.', Agni: 'You walked through my fire. It is yours now.', Varuna: 'Take my astra and my noose.', Vishnu: 'You protected the weak. Take my weapons.' };
    K.hud.say(who, lines[who] || 'You are worthy.', 4500);
    var col = { Vayu: 0xdfefff, Agni: 0xff7a2a, Varuna: 0x6ad8ff, Vishnu: 0xffd06a }[who] || 0xffffff;
    var beam = lightBeam(player.pos, col, 30); setTimeout(function () { beam.fade = true; }, 4000);
  }
  /* commanders kneel: you decide their fate */
  function judge(f) {
    if (!enc) return;
    enc.waitJudge = true;
    ctx.setUI(true); uiLocks.judge = 1;
    var name = f.T.name.split(',')[0];
    K.hud.choices('Judgement of ' + name, name + ' has lost. What will you do?', [
      { label: 'Execute (lose dharma)' },
      { label: 'Put in the dungeon (ask questions later)' },
      { label: 'Trial by fire (gain gold, lose dharma)' },
      { label: 'Send away forever' },
      { label: 'Forgive (gain dharma, less tribute)' }
    ], function (i) {
      uiLocks.judge = 0; ctx.setUI(false);
      if (i < 0) i = 1;
      var R = enc.region;
      if (i === 0) { state.dharma = Math.max(0, state.dharma - 10); state.prosperity = Math.min(100, state.prosperity + 2); f.surrender = false; f.invuln = 0; foes.damage(f, 99999, null, 'judged', { final: true }); fx.dome(f.pos, 0xffe0a0, 4, 0.8); K.hud.say(LG.hero.name, 'It is done.', 4000); }
      else if (i === 1) { state.dharma = Math.max(0, state.dharma - 2); state.prisoners.push({ name: name, day: state.day }); vanish(f); K.hud.toast(name + ' is in your dungeon now'); }
      else if (i === 2) { state.dharma = Math.max(0, state.dharma - 8); var g = 500 + Math.floor(Math.random() * 300); state.gold += g; vanish(f); UI.popup('The ordeal of fire', '<p>' + LG.esc(name) + ' is afraid of the fire and tells you every secret.</p><p><b>+' + g + ' suvarna</b>, but your people fear you now.</p>', null, { kicker: 'judgement' }); }
      else if (i === 3) { vanish(f); K.hud.toast(name + ' is sent away forever'); }
      else { state.dharma = Math.min(100, state.dharma + 8); if (R) state.done['vassal-' + R] = 1; vanish(f); K.hud.say(name, 'Thank you, ' + LG.p('Maharaja') + '. My people will serve you.', 3500); }
      enc.waitJudge = false; save();
    });
  }
  function vanish(f) { f.surrender = false; f.alive = false; f.state = 'dead'; f.t = 1.2; }

  /* ---------------------------------------------------------------- quizzes (Yama, Brahma) */
  var QUIZ = {
    yama: [
      ['What is faster than the wind?', ['The mind', 'Lightning', 'Garuda'], 0],
      ['What is the greatest wonder?', ['People die every day, but we think we live forever', 'The ocean of milk', 'The pillar of fire'], 0],
      ['What must you give up to be loved?', ['Pride', 'Wealth', 'Fear'], 0]
    ],
    brahma: [
      ['Your enemy gives up. What do you do?', ['Let them go', 'Use the Brahmastra', 'Scare them with it'], 0],
      ['When may the Brahmastra be used?', ['Only to save the world', 'When a fight is hard', 'To show my power'], 0],
      ['Who is the world for?', ['For everyone', 'Only for gods', 'Only for kings'], 0]
    ]
  };
  function runQuiz(st, done) {
    var qs = QUIZ[st.quiz], i = 0, right = 0;
    ctx.setUI(true); uiLocks.quiz = 1;
    function ask() {
      if (i >= qs.length) { uiLocks.quiz = 0; ctx.setUI(false); var pass = right >= 2; if (st.quiz === 'brahma' && right === 3 && state.dharma >= 60) st.reward = st.reward.concat(['brahmashira']); state.dharma = Math.min(100, state.dharma + right * 3); K.hud.say(st.who.split(',')[0], pass ? 'Good answers. This is yours.' : 'Not yet. Come back and try again.', 5000); if (!pass) { stepStarted = false; quizWait = true; } if (pass) { lightBeam(player.pos, st.quiz === 'yama' ? 0x8a9bff : 0xfff0c0, 30); setTimeout(function () { grant(st.reward); done(); }, 1500); } return; }
      var q = qs[i], order = [0, 1, 2].sort(function () { return Math.random() - 0.5; });
      K.hud.choices(st.who, q[0], order.map(function (k) { return { label: q[1][k] }; }), function (c) { if (c >= 0 && order[c] === q[2]) { right++; K.audio.success(); } else K.audio.tone(160, 0.4, { vol: 0.06 }); i++; setTimeout(ask, 400); });
    }
    ask();
  }

  /* ---------------------------------------------------------------- divine apparitions */
  var apparitions = [];
  function apparition(kind, pos, scale) {
    var indra = kind === 'indra', col = indra ? 0xffd890 : 0xbfe4ff, per, mats = [], extra = [];
    if (indra) per = LG.buildPerson({ gender: 'm', hero: true, scale: 1, crown: 'kirita', face: 'king', palette: { skin: 0xc88a50, silk: 0xd8c8a4, silk2: 0xffc040, gold: 0xffc860, armour: 0xffcf70, hair: 0x140c08 } });
    else {
      // Mahadeva: his own sculpted body, in a tiger skin, without gold
      per = LG.buildPerson({ gender: 'm', hero: true, scale: 1, crown: 'none', sculpt: false, palette: { skin: 0x34486a, silk: 0x7a5020, silk2: 0xc8c0b0, gold: 0xc8b080, armour: 0x9aa8c0, hair: 0x0c0c14 } });
      LG.People.dress(per, { kind: 'S', skin: 0x4a6288, lip: 0x5a3a50, hair: 0x0c0c14, brow: 0x0c0c14, iris: 0x1a1210, cloth: 'short', tiger: true, mark: 1, markGlow: 0xff8a30, sss: 0.8, gaze: 0.2 });
      var gone = []; per.root.traverse(function (m) { if (m.isMesh && !m.isSkinnedMesh && ['gold', 'armour', 'gem', 'gemB', 'pearl'].some(function (k) { return per.M[k] === m.material; })) gone.push(m); }); gone.forEach(function (m) { m.parent.remove(m); });
      per.cloth.forEach(function (cl) { if (cl.chain) cl.chain[0].visible = false; if (cl.g) cl.g.visible = false; });
    }
    // a real body of light and gold: it gathers out of the air, then stands there solid
    var own = [per.sculpted.skin, per.sculpted.head, per.sculpted.hair, per.sculpted.cloth].concat(Object.keys(per.M).map(function (k) { return per.M[k]; }));
    per.root.traverse(function (m) { if (!m.isMesh) return; m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; if (m.userData.lods) { m.geometry = m.userData.lods[0]; m.onBeforeRender = function () {}; } if (own.indexOf(m.material) < 0) extra.push(m); else if (mats.indexOf(m.material) < 0) mats.push(m.material); });
    mats.forEach(function (m) { m.userData.e0 = m.emissive.clone(); m.transparent = true; m.opacity = 0; });
    var gm = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.1, transparent: true, opacity: 0, depthWrite: false, roughness: 0.3 });
    var face = LG.glowSprite(0xffffff, indra ? 1.5 : 1.9, 0); face.position.set(0, 0.1, -0.35); per.head.add(face);
    var halo = new THREE.Mesh(new THREE.PlaneGeometry(kind === 'shiva' ? 3.2 : 1.6, kind === 'shiva' ? 3.2 : 1.6), new THREE.MeshBasicMaterial({ map: kind === 'shiva' ? LG.fireRingTex() : LG.haloTex(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    halo.position.set(0, kind === 'shiva' ? -0.6 : 0.1, -0.3); per.head.add(halo);
    if (kind === 'shiva') { var tri = LG.weaponMesh('trishul'); tri.rotation.x = PI / 2; per.hand.add(tri); var moon = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 8, 24, PI * 1.1), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); moon.position.set(0.06, 0.3, 0.04); moon.rotation.z = 2.2; per.head.add(moon); var jt = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), gm); jt.scale.set(1, 1.6, 1); jt.position.y = 0.28; per.head.add(jt); }
    else { var vj = LG.weaponMesh('vajra'); vj.rotation.x = PI / 2; per.hand.add(vj); }
    per.root.scale.setScalar(scale); per.root.position.copy(pos); per.root.rotation.y = Math.atan2(player.pos.x - pos.x, player.pos.z - pos.z); ctx.scene.add(per.root);
    if (per.aura) { per.root.remove(per.aura); per.aura = null; }
    var a = { per: per, gm: gm, mats: mats, extra: extra, col: new THREE.Color(col), face: face, halo: halo, light: { col: col, d: scale * 6, pos: new V3(pos.x, pos.y + scale * 1.2, pos.z + scale * 0.5), intensity: 0 }, t: 0, life: 1e9, k: 0, kind: kind, fadeOut: false };
    apparitions.push(a); return a;
  }
  function updateApparitions(dt) {
    for (var i = apparitions.length - 1; i >= 0; i--) {
      var a = apparitions[i]; a.t += dt;
      a.k = a.fadeOut ? Math.max(0, a.k - dt * 0.6) : Math.min(1, a.k + dt * 0.5);
      a.gm.opacity = a.k * 0.55; a.face.material.opacity = a.k * 0.42;
      var show = LG.smooth(0, 0.8, a.k), warm = 0.9 * (1 - LG.smooth(0.3, 1, a.k)) + 0.07;
      a.mats.forEach(function (m) { m.opacity = show; m.transparent = show < 1; m.emissive.copy(a.col).multiplyScalar(warm).add(m.userData.e0); }); a.extra.forEach(function (m) { m.visible = a.k > 0.7; }); a.halo.material.opacity = a.k * 0.9; a.light.intensity = a.k * 4;
      a.halo.rotation.z += dt * 0.2;
      a.per.pose(a.kind === 'shiva' ? 'victory' : 'cast', dt, { k: 1, rate: 3 });
      if (a.fadeOut && a.k <= 0) { ctx.scene.remove(a.per.root); apparitions.splice(i, 1); }
    }
  }
  /* a fixed pool of glow lights for apparitions and spirit foes. three.js r128 recompiles every lit material whenever the
     number of lights in view changes, so lights are never added or removed during play: they are only lent out. */
  var glow = { L: [], w: null };
  function makeGlow(world) {
    for (var i = 0; i < 3; i++) { var l = new THREE.PointLight(0xffffff, 0, 10, 2); l.castShadow = false; world.add(l); glow.L.push(l); }
    glow.w = new THREE.PointLight(0xffffff, 0, 4, 2); glow.w.castShadow = false; world.add(glow.w);
  }
  var _gc = [];
  function updateGlow() {
    _gc.length = 0;
    apparitions.forEach(function (a) { if (a.k > 0) _gc.push({ d: -1, col: a.light.col, i: a.light.intensity, r: a.light.d, x: a.light.pos.x, y: a.light.pos.y, z: a.light.pos.z, dc: 1.5 }); });
    foes.list.forEach(function (f) { if (!f.T.ghost || !f.alive || !f.per || !f.per.root.visible) return; var p = f.per.root.position; _gc.push({ d: p.distanceTo(player.pos), col: f.T.ghost, i: 1.4, r: 10 * (f.T.scale || 1), x: p.x, y: p.y + 1.5 * (f.T.scale || 1), z: p.z, dc: 2 }); });
    _gc.sort(function (a, b) { return a.d - b.d; });
    glow.L.forEach(function (l, i) { var g = _gc[i]; if (!g) { l.intensity = 0; return; } l.color.setHex(g.col); l.intensity = g.i; l.distance = g.r; l.decay = g.dc; l.position.set(g.x, g.y, g.z); });
  }
  /* the weapon's own glow follows it from outside the hand. In the hand it dropped out of the light count whenever the
     hero was hidden (camera against a wall) or the weapon was thrown, and every lit shader was built again. */
  function placeWeaponGlow() {
    var on = glow.wi && wmesh && hero.root.visible; for (var q = wmesh; on && q && q !== hero.root; q = q.parent) on = q.visible;
    glow.w.intensity = on ? glow.wi : 0; if (!on) return;
    wmesh.updateWorldMatrix(true, false); glow.w.position.set(0, 0.6, 0).applyMatrix4(wmesh.matrixWorld);
  }
  var beams = [];
  function lightBeam(p, col, h) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, h * 10, 24, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    m.position.set(p.x, p.y + h * 5, p.z); ctx.scene.add(m);
    var b = { m: m, t: 0, fade: false }; beams.push(b); setTimeout(function () { b.fade = true; }, 5000); return b;
  }
  function updateBeams(dt) { for (var i = beams.length - 1; i >= 0; i--) { var b = beams[i]; b.t += dt; var o = b.fade ? b.m.material.opacity - dt * 0.5 : Math.min(0.5, b.m.material.opacity + dt); b.m.material.opacity = o; if (b.fade && o <= 0) { ctx.scene.remove(b.m); beams.splice(i, 1); } } }

  /* ---------------------------------------------------------------- story events */
  var cine = false;
  function shivaSign() {
    // the linga glows, thunder rolls from the north, Kailasa's light flares
    var alt = LG.spots['rudra.altar'];
    fx.P.burst(new V3(alt.x, alt.y + 1.5, alt.z), 80, 4, 0xbfe4ff, 2, 0.3, -1.5);
    lightBeam(new V3(alt.x, alt.y, alt.z), 0xbfe4ff, 20);
    K.audio.thud(1); setTimeout(function () { K.audio.noise(2.5, { vol: 0.3, freq: 300, slide: 60 }); }, 600);
    K.hud.say('A voice in the stone', 'Child of thunder, come to my mountain.', 6500);
    state.tejas = 100;
  }
  /* the view turns by itself to someone who appears in the sky, holds them in the frame for s seconds and then comes back */
  var gaze = null, _g = new V3();
  /* a place in the sky at d metres from the player, towards (x,z) or as near to that as nothing (temples, towers, walls) stands in between */
  function inTheOpen(x, z, d, up) {
    var px = player.pos.x, pz = player.pos.z, ey = player.pos.y + 1.6, a0 = Math.atan2(x - px, z - pz), best = null, bs = -1e9;
    for (var i = 0; i < 24; i++) {
      var a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * PI / 12, qx = px + Math.sin(a) * d, qz = pz + Math.cos(a) * d, y = Math.max(player.pos.y, LG.height(qx, qz)) + up, s = -i * 0.02;
      for (var k = 0; k < 3; k++) s += LG.camReach(px, ey, pz, qx, y + k * 9, qz, true);
      (LG.tall || []).forEach(function (T) { var ux = T.x - px, uz = T.z - pz, t = LG.clamp((ux * Math.sin(a) + uz * Math.cos(a)) / d, 0, 1), dd = Math.hypot(ux - Math.sin(a) * d * t, uz - Math.cos(a) * d * t); if (t > 0 && dd < T.r + 7 && Math.hypot(ux, uz) > T.r * 0.6) s -= 3; });
      if (s > bs) { bs = s; best = new V3(qx, y, qz); }
    }
    return best;
  }
  function gazeAt(a, s) { gaze = { a: a, t: 0, s: s, k: 0 }; }
  function indraGift(done) {
    cine = true;
    var g = LG.spots.ghat, pos = inTheOpen(g.x + 40, g.z, 44, 10);
    var a = apparition('indra', pos, 18); gazeAt(a, 14.5);
    for (var i = 0; i < 5; i++) (function (i) { setTimeout(function () { fx.bolt(new V3(pos.x + (Math.random() - 0.5) * 60, pos.y + 90, pos.z + (Math.random() - 0.5) * 60), new V3(g.x + (Math.random() - 0.5) * 40, g.y, g.z + (Math.random() - 0.5) * 40), 0xcfe8ff, 0.2); K.audio.noise(1.2, { vol: 0.3, freq: 2500, slide: 120 }); }, 600 + i * 700); })(i);
    var lines = [['Indra', 'My ' + LG.p('child') + '. You protected your people well.'], ['Indra', 'You pray to Shiva. That is good. I bow to him too.'], ['Indra', 'Take my Vajra, my bow and my astra.']];
    lines.forEach(function (l, i) { setTimeout(function () { K.hud.say(l[0], l[1], 3600); }, 1500 + i * 3800); });
    setTimeout(function () { grant(['vajra', 'indradhanush', 'indrastra']); holdWeapon('vajra'); state.astra = 'indrastra'; lightBeam(player.pos, 0xcfe8ff, 30); }, 1500 + 3 * 3800);
    setTimeout(function () { a.fadeOut = true; cine = false; UI.popup('The gifts of Indra', '<p>The <b>Vajra</b> calls lightning when you strike. <b>Astras</b> are great powers. They use <b>tejas</b>, the blue bar.</p>' + UI.keyHints([['1', 'Vajra'], ['2', 'sword'], ['3', 'bow (hold RMB to aim)'], ['F', 'astra'], ['X', 'fast dash']]), function () { state.slots = ['vajra', 'khadga', 'indradhanush', null]; done(); }); }, 1500 + 3 * 3800 + 2500);
  }
  function courtIntro(done) {
    offerFrom('Kosala', true);
    UI.popup('The throne of Vajrapuri', '<p>Press <kbd>H</kbd> to open the <b>Royal Court</b>. There you can marry, build and recruit soldiers.</p><p>Next: win the forest of <b>Kanakavana</b> in the west. Press <kbd>M</kbd> for the map.</p>', function () { player.state = 'move'; done(); }, { kicker: 'your kingdom' });
  }
  function indraSecond(done) {
    var p = inTheOpen(player.pos.x + Math.sin(cam.yaw) * 30, player.pos.z + Math.cos(cam.yaw) * 30, 34, 7);
    var a = apparition('indra', p, 14); gazeAt(a, 6.5);
    K.hud.say('Indra', 'Take the Vasavi Shakti. It never misses.', 4500);
    setTimeout(function () { grant(['vasavi']); }, 3000);
    setTimeout(function () { a.fadeOut = true; done(); }, 7000);
  }
  function kirataReveal(f) {
    cine = true;
    K.hud.say(LG.hero.name, 'This is no hunter. This is Mahadeva.', 5000);
    var a = null;
    setTimeout(function () { player.state = 'kneel'; }, 1200);
    setTimeout(function () { fx.dome(f.pos, 0xbfe4ff, 14, 1.6); ctx.stage.grade.uniforms.uFlash.value = 0.8; foes.remove(f); a = apparition('shiva', new V3(f.pos.x, f.pos.y + 2, f.pos.z - 30), 40); gazeAt(a, 13); K.audio.thud(2); }, 3200);
    var lines = ['I came as a hunter to test you.', 'You were brave, and you bowed. Good.', 'Take Pinaka and the Pashupatastra. Now climb to the top.'];
    lines.forEach(function (l, i) { setTimeout(function () { K.hud.say('Mahadeva', l, 3800); }, 5000 + i * 4000); });
    setTimeout(function () { grant(['pinaka', 'pashupatastra']); state.astra = 'pashupatastra'; }, 5000 + 2 * 4000);
    setTimeout(function () { a.fadeOut = true; player.state = 'move'; cine = false; endEncounter(true); advance(); }, 5000 + 3 * 4000 + 1000);
  }
  function finale() {
    cine = true; player.state = 'kneel';
    var s = LG.spots['kailasa.summit'];
    var a = apparition('shiva', new V3(s.x, s.y + 30, s.z - 120), 110); gazeAt(a, 21);
    var lines = [['Mahadeva', LG.hero.name + ', ' + (LG.hero.gender === 'f' ? 'daughter' : 'son') + ' of my heart. You came.'], ['Mahadeva', 'My Trishul makes, protects and ends all things.'], ['Mahadeva', 'No one can take it. I give it to you. Rise.']];
    lines.forEach(function (l, i) { setTimeout(function () { K.hud.say(l[0], l[1], 6200); }, 2500 + i * 6500); });
    setTimeout(function () {
      trishulPeak.visible = false; lightBeam(player.pos, 0xbfe8ff, 60);
      state.done.trishul = 1; grant(['trishul']); holdWeapon('trishul'); state.slots[0] = 'trishul'; state.hp = maxHP(); state.tejas = 100;
      ctx.stage.grade.uniforms.uFlash.value = 1; K.audio.thud(2.5);
      player.state = 'victory';
    }, 2500 + 3 * 6500);
    setTimeout(function () {
      a.fadeOut = true; cine = false; player.state = 'move';
      state.ch = CH.length; state.step = 0; save();
      UI.banner('the land of the gods', 'Trishul of Mahadeva', 'Your path is complete', 9000, 'mahadeva');
      K.oc.earn(150, 'The Trishul of Mahadeva', 'trishul');
      setTimeout(function () { UI.popup('The Path is Complete', '<p>The <b>Trishul of Mahadeva</b> is yours. Press <kbd>F</kbd> to use <b>Tandava</b>.</p><p>The world is still open: win more lands, grow your family and find every weapon.</p>', function () { state.astra = 'trishul'; }, { kicker: 'har har mahadev', button: 'Continue the reign' }); }, 4000);
    }, 2500 + 3 * 6500 + 6000);
  }

  /* ---------------------------------------------------------------- raiders who have not been beaten stay
     A raid on the current step does not wait for the player: the raiders are at the place, burning it, seen from
     afar and on both maps. Losing the fight or leaving does not make them go away; they are there when you return. */
  var threat = { st: null, list: [], at: null, fires: null };
  function raidStep() { var st = curStep(); return st && ((st.raid && st.type === 'trial') || (st.type === 'battle' && st.foes)) ? st : null; }
  game.threats = function () { var st = raidStep(); if (!st) return []; var at = stepPos(st); return at ? [{ x: at.x, z: at.z, label: st.raid || (LG.region(st.region).name + ' army') }] : []; };
  function dropThreat() { threat.list.forEach(function (f) { if (foes.list.indexOf(f) >= 0) foes.remove(f); }); threat.list = []; threat.st = null; threat.fires = null; }
  function spawnThreat(st, at) {
    threat.st = st; threat.at = at; threat.list = [];
    var g = st.foes && st.foes[0]; if (!g) return;
    for (var i = 0; i < g[1]; i++) {
      var a = Math.random() * PI * 2, r = 5 + Math.random() * 12, x = at.x + Math.sin(a) * r, z = at.z + Math.cos(a) * r;
      var f = foes.spawn(g[0], x, z, { aggro: 12, yaw: Math.random() * PI * 2 }); f.threat = true; threat.list.push(f);
    }
    threat.fires = [];
    for (i = 0; i < 4; i++) { var b = i / 4 * PI * 2 + Math.random(), q = 6 + Math.random() * 10, fx2 = at.x + Math.sin(b) * q, fz = at.z + Math.cos(b) * q; threat.fires.push([fx2, LG.ground(fx2, fz), fz]); }
  }
  function updateThreat(dt) {
    var st = raidStep();
    if (threat.st && threat.st !== st && !enc) dropThreat();
    if (!st || cine) return;
    var at = stepPos(st); if (!at) return;
    var d = Math.hypot(at.x - player.pos.x, at.z - player.pos.z);
    if (enc) return;
    // spawned once per visit: raiders cut down before the fight proper do not come back until you have left and returned
    if (!threat.st && d < 280 && player.alive) spawnThreat(st, at);
    else if (threat.st && d > 360) dropThreat();
    threat.list = threat.list.filter(function (f) { return foes.list.indexOf(f) >= 0; });
    // they roam the place, and the fires they set burn
    threat.list.forEach(function (f) { if (f.alive && f.state !== 'fight' && Math.random() < dt * 0.2) { var a = Math.random() * PI * 2, r = 3 + Math.random() * 16; f.home.set(at.x + Math.sin(a) * r, 0, at.z + Math.cos(a) * r); } });
    if (threat.fires && d < 280) threat.fires.forEach(function (p) {
      if (Math.random() < dt * 22) fx.P.spawn(p[0] + (Math.random() - 0.5) * 1.4, p[1] + 0.2, p[2] + (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 0.4, 1.6 + Math.random() * 1.8, (Math.random() - 0.5) * 0.4, Math.random() < 0.5 ? 0xff7a1a : 0xffb040, 0.8, 0.45, -1, 1);
      if (Math.random() < dt * 6) fx.P.spawn(p[0], p[1] + 1.6, p[2], (Math.random() - 0.5) * 0.6, 1.2 + Math.random(), (Math.random() - 0.5) * 0.6, 0x3a3430, 3.2, 1.2, -0.3, 0.6);
    });
  }

  /* ---------------------------------------------------------------- step machine */
  function advance() {
    var c = CH[state.ch]; if (!c) return;
    state.step++;
    K.oc.earn(15, c.title, 'step-' + state.ch + '-' + state.step);
    if (state.step >= c.steps.length) {
      state.ch++; state.step = 0;
      var n = CH[state.ch];
      if (n) setTimeout(function () { UI.banner('chapter ' + (state.ch + 1), n.title, n.text, 6000); }, 1800);
    }
    stepStarted = false; save();
  }
  var stepStarted = false, interactHold = 0, quizWait = false;
  function updateStep(dt) {
    if (cine) return;
    var st = curStep(), c = CH[state.ch];
    if (!st) { UI.objective('the path is complete', state.done.trishul ? 'Rule Bhumi. Collect every weapon of the gods.' : '', null); return; }
    var at = stepPos(st), d = at ? Math.hypot(at.x - player.pos.x, at.z - player.pos.z) : null;
    UI.objective('chapter ' + (state.ch + 1) + ' · ' + c.title, st.obj, enc ? null : (guide && guide.route ? guide.route.len : d));
    if (enc) return;
    if (st.type === 'goto') {
      if (d < (st.r || 10)) { if (st.final) { finale(); } else advance(); }
    } else if (st.type === 'interact') {
      if (d < 4.5 && !stepStarted) offerInteract(st.label, function () { stepStarted = true; doInteract(st); });   // once: pressing E again must not run it twice
    } else if (st.type === 'trial' || st.type === 'battle' || st.type === 'kirata') {
      var R = st.region ? LG.region(st.region) : null, near = st.type === 'battle' ? (R.r * 0.55) : (st.r || 50);
      if (d < near) {
        if (st.auto || st.type === 'kirata') { var sk = state.ch + ':' + state.step; state.seen = state.seen || {}; if (st.intro && !stepStarted && !state.seen[sk]) { stepStarted = true; state.seen[sk] = 1; UI.popup(st.intro[0], st.intro[1], function () { startEncounter(st); }, { kicker: 'to arms' }); } else if (!stepStarted) { stepStarted = true; if (st.type === 'kirata') kirataIntro(st); else startEncounter(st); } }
        else offerInteract(st.type === 'battle' ? 'Sound the conch: begin the battle for ' + R.name : 'Begin the trial', function () {
          if (st.type === 'battle' && !state.tut.battle) { state.tut.battle = 1; UI.popup('Battles of conquest', '<p><b>' + Math.min(state.army, 60) + ' soldiers</b> fight with you. Defeat the enemy <b>commander</b> to win.</p>' + UI.keyHints([['F', 'astra breaks their ranks']]), function () { startEncounter(st); }, { kicker: 'war council' }); }
          else startEncounter(st);
        });
      }
    } else if (st.type === 'quiz') {
      if (quizWait && d > 20) quizWait = false;          // failed: walk away and come back to be asked again
      if (d < 12 && !stepStarted && !quizWait) { stepStarted = true; runQuiz(st, function () { advance(); }); }
      else if (d < 12 && quizWait) UI.objective('chapter ' + (state.ch + 1) + ' · ' + c.title, 'Walk away, think, and return to be asked again', null);
    } else if (st.type === 'event') {
      if (!stepStarted) { stepStarted = true; st.run(function () { advance(); }); }
    }
  }
  function kirataIntro(st) {
    UI.popup('The hunter', '<p>A hunter with a great bow blocks your path. Fight him.</p>', function () {
      startEncounter(st);
    }, { kicker: 'kailasa' });
  }
  function doInteract(st) {
    player.state = st.pose || 'pray'; player.t = 0;
    var t0 = ctx.time;
    var sp = LG.spots[st.spot]; if (sp) { player.yaw = Math.atan2(sp.x - player.pos.x, sp.z - player.pos.z); }
    if (st.spot === 'throne') { var th = LG.spots.throne; player.pos.set(th.x, th.y - 0.2, th.z); player.yaw = th.rot; }
    setTimeout(function () {
      if (st.reward) { lightBeam(player.pos, 0xbfe4ff, 30); grant(st.reward); }
      if (st.after) st.after(function () { if (player.state !== 'move') player.state = 'move'; advance(); });
      else { player.state = 'move'; advance(); }
    }, (st.hold || 2) * 1000);
  }
  var interact = null, resting = false;
  function offerInteract(label, fn) { interact = { label: label, fn: fn }; }

  /* persistent interactions: temples refill tejas, the royal chamber turns the year, the throne opens the court */
  function ambientInteract() {
    if (interact || enc || cine) return;
    var p = player.pos, sp;
    if (LG.Interior.interact(p, offerInteract, game)) return;      // doors, shops, the treasury, the Lingam, people indoors
    ['rudra.altar', 'durga.altar', 'skanda.altar', 'himavat.altar'].forEach(function (k) { sp = LG.spots[k]; if (sp && !interact && Math.hypot(sp.x - p.x, sp.z - p.z) < 4) offerInteract('Pray (restore health and tejas)', function () { player.state = 'kneel'; setTimeout(function () { state.tejas = 100; state.hp = maxHP(); state.dharma = Math.min(100, state.dharma + 0.5); fx.P.burst(player.pos.clone().setY(player.pos.y + 1), 40, 3, 0xbfe4ff, 1.4, 0.2, -1); player.state = 'move'; }, 2200); }); });
    sp = LG.spots['palace.bed']; if (sp && !resting && Math.hypot(sp.x - p.x, sp.z - p.z) < 4 && Math.abs(sp.y - p.y) < 2) offerInteract('Rest until the next year', function () { resting = true; ctx.hud.fade(1); setTimeout(function () { state.tod = 0.26; yearPasses(true); ctx.hud.fade(0); resting = false; }, 900); });
    sp = LG.spots.throne; if (sp && Math.hypot(sp.x - p.x, sp.z - p.z) < 4 && Math.abs(sp.y - p.y) < 2.5 && state.ch > 0) offerInteract('Hold court', function () { UI.open('court'); });
    sp = LG.spots.barracks; if (sp && Math.hypot(sp.x - p.x, sp.z - p.z) < 10 && (state.weapons.indexOf('gada') < 0)) offerInteract('Take arms from the armoury', function () { grant(['gada', 'bhala', 'dhanush']); });
    // side shrines
    SIDE.forEach(function (s) { var at = LG.spots[s.spot]; if (!at || state.side[s.id] || state.ch < 1) return; if (Math.hypot(at.x - p.x, at.z - p.z) < s.r * 0.5 && !interact) offerInteract('Begin the trial of ' + (s.id === 'durga' ? 'Durga' : 'Kartikeya'), function () { var st = { type: 'trial', spot: s.spot, foes: s.foes, reward: s.reward, side: s.id, god: s.id === 'durga' ? 'Durga' : 'Kartikeya', obj: s.title }; startEncounter(st, { side: s.id }); enc.sideId = s.id; }); });
    // family in the palace
    family.forEach(function (fm) { if (!interact && fm.per.root.visible && fm.per.root.position.distanceTo(p) < 2.6) offerInteract('Speak with ' + fm.name, function () { K.hud.say(fm.name, LG.pick(Math.random, fm.lines), 4500); fm.talkT = 4; }); });
  }

  /* ---------------------------------------------------------------- the royal family in the palace */
  var family = [];
  function spawnFamily() {
    family.forEach(function (f) { ctx.scene.remove(f.per.root); }); family.length = 0;
    var court = LG.spots.court; if (!court) return;
    var people = state.spouses.map(function (s) { return { name: s.name, g: s.g, child: false, lines: ['We miss you when you are away, ' + LG.p('sire') + '.', 'The children love your stories.', 'Kailasa is shining tonight.', 'Rule well, and the people will love you.'] }; })
      .concat(state.children.slice(-6).map(function (c) { var age = state.day - c.born; return { name: c.name, g: c.g, child: age < 16, age: age, heir: state.heir === c.id, lines: age < 16 ? ['Tell me about the Vajra again!', 'When I grow up I will fight rakshasas too.', 'Is it true Grandfather Indra rides a white elephant?'] : ['I am ready to govern, ' + (LG.hero.gender === 'f' ? 'Mother' : 'Father') + '.', 'Teach me to call down an astra.', 'The people of Vajrapuri speak of you in their songs.'] }; }));
    people.forEach(function (p, i) {
      var per = LG.buildPerson({ gender: p.g, hero: false, child: p.child, scale: p.child ? 0.55 + Math.min(16, p.age) * 0.028 : null, crown: p.child ? 'circlet' : p.g === 'f' ? 'tiara' : 'turban', palette: p.g === 'f' ? { silk: [0x8a1040, 0x2a4a9a, 0x6a2a8a][i % 3], silk2: 0xffc040 } : { silk: [0xe8e0c8, 0x2a3a6a][i % 2], silk2: 0xc8102e }, armour: false, scarf: !p.child });
      var a = (i / Math.max(1, people.length)) * PI - PI / 2;
      per.root.position.set(court.x + Math.sin(a) * 6, court.y, court.z - 3 + Math.cos(a) * 3); ctx.scene.add(per.root);
      look.shadows(per.root, { cast: true, receive: false }); if (LG.People && LG.People.compact) LG.People.compact(per);
      family.push({ per: per, name: (p.child ? (p.g === 'f' ? 'Princess ' : 'Prince ') : '') + p.name, lines: p.lines, home: per.root.position.clone(), t: Math.random() * 10, talkT: 0 });
    });
  }
  function updateFamily(dt) {
    var near = Math.hypot(player.pos.x - LG.spots.court.x, player.pos.z - LG.spots.court.z) < 90;
    family.forEach(function (f) {
      f.per.root.visible = near; if (!near) return;
      f.t += dt; f.talkT -= dt;
      var d = f.per.root.position.distanceTo(player.pos);
      if (d < 5) { f.per.root.rotation.y = K.dampAngle(f.per.root.rotation.y, Math.atan2(player.pos.x - f.per.root.position.x, player.pos.z - f.per.root.position.z), 4, dt); f.per.pose(f.talkT > 0 ? 'talk' : 'idle', dt, {}); }
      else { var w = Math.sin(f.t * 0.15) > 0.3; if (w) { var tx = f.home.x + Math.sin(f.t * 0.2) * 3, tz = f.home.z + Math.cos(f.t * 0.17) * 2; var dx = tx - f.per.root.position.x, dz = tz - f.per.root.position.z; f.per.root.rotation.y = K.dampAngle(f.per.root.rotation.y, Math.atan2(dx, dz), 3, dt); f.per.root.position.x += Math.sin(f.per.root.rotation.y) * dt * 1.0; f.per.root.position.z += Math.cos(f.per.root.rotation.y) * dt * 1.0; f.per.pose('walk', dt, { speed: 1, amp: 0.5 }); } else f.per.pose(Math.sin(f.t * 0.4) > 0 ? 'talk' : 'idle', dt, {}); }
      f.per.root.position.y = LG.ground(f.per.root.position.x, f.per.root.position.z);
    });
  }

  /* ---------------------------------------------------------------- travel */
  game.travel = function (id) {
    var R = LG.region(id), st = game.regionStatus(id); if (!st.travel || enc) { if (enc) K.hud.toast('Not during a battle'); return; }
    ctx.hud.fade(1);
    setTimeout(function () {
      var sp = id === 'vajrapuri' ? LG.spots['palace.terrace'] : { x: R.x + 30, z: R.z + 30 };
      if (id === 'kailasa') sp = LG.spots['kailasa.foot']; if (id === 'himavat') sp = LG.spots['himavat.camp'];
      spawnAt(sp, player.yaw); cam.yaw = player.yaw; ctx.hud.fade(0);
      UI.banner('', R.name, R.sub, 3000);
    }, 600);
  };
  game.setUI = function (on, who) { uiLocks[who] = on ? 1 : 0; var any = Object.keys(uiLocks).some(function (k) { return uiLocks[k]; }); ctx.setUI(any); };

  /* ---------------------------------------------------------------- sky, time, music */
  var music = { mode: 'calm', drone: null };
  function lockMusic(m) { music.mode = m; }
  var ambW = null, ambB = null;
  function updateSky(dt) {
    state.tod += dt / DAY;
    if (state.tod >= 1) { state.tod -= 1; yearPasses(false); }
    // sky, sun and moon light, haze, clouds and water all follow the time of day (lg/env.js)
    var night = LG.Env.update(dt, state.tod, state.day || 1);
    LG.nightU.value = night;     // lamplit windows and flood-lit palace and temples (lg/core.js)
    moon.intensity = 0;          // the shadowed kit light carries the moonlight now (kept in the scene: stable light count)
    return night;
  }
  var moon;

  /* ---------------------------------------------------------------- the peak of Kailasa: the goal is always visible */
  var trishulPeak, peakGlow;
  function buildPeak(world) {
    var s = LG.spots['kailasa.summit'];
    trishulPeak = new THREE.Group(); var tri = LG.weaponMesh('trishul'); tri.scale.setScalar(9); trishulPeak.add(tri);
    trishulPeak.position.set(s.x, s.y + 2, s.z); world.add(trishulPeak);
    peakGlow = LG.glowSprite(0xbfe4ff, 90, 0.55); peakGlow.position.set(s.x, s.y + 22, s.z); world.add(peakGlow);
    var beam = new THREE.Mesh(new THREE.CylinderGeometry(3, 6, 1400, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xbfe4ff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
    beam.position.set(s.x, s.y + 700, s.z); world.add(beam); trishulPeak.userData.beam = beam;
  }

  /* ---------------------------------------------------------------- build */
  /* ---------------------------------------------------------------- a crisp image (OPB: high resolution, not haze)
     The kit's FXAA pass gets a stronger sharpen here, and while the render scale setting is Auto this
     world manages resolution itself: full resolution in play (never below 85 %), and in the creation
     cinematic it trades a little resolution for a steady frame rate. */
  var res = { on: false, scale: 1, t: 0, mine: false, mode: null, ae: 1 };
  function sharpen(stage) {
    if (look && look.passes && look.passes.fxaa) look.passes.fxaa.uniforms.uSharp.value = 0.45;
    var rs = S.get('renderScale');
    if (rs == null || rs === 'auto') { res.on = true; setScale(1); }
    OASIS.on('settings', function (e) { if (e.key !== 'renderScale' || res.mine) return; res.on = e.value === 'auto'; if (res.on) setScale(1); });
  }
  function setScale(v) { res.scale = v; res.mine = true; OASIS.emit('settings', { key: 'renderScale', value: String(v) }); res.mine = false; }
  function updateSharp(dt) {
    // leaving the dark cinematic, the eye adaptation still expects darkness and would wash the first seconds of
    // the day out to a white haze: hold the exposure ceiling down and let it rise as the eye adapts
    var cu = look && look.passes && look.passes.composite && look.passes.composite.uniforms;
    // linear-light shading with an sRGB encode in play; the approved creation cinematic keeps its original look
    var lin = mode === 'cine' ? 0 : 1; LG.linU.value = lin; var gd = ctx.stage.grade.uniforms; gd.uGamma.value = lin ? 2.2 : 1.0; if (lin) { gd.uContrast.value = 1.17; gd.uSat.value = 1.15; }
    // eye adaptation for the linear-light world: a brighter key (a sunlit day reads as a sunlit day) and a floor so
    // a bright sky can never pull the land down to murk; the approved intro keeps its original values
    if (cu) { var ngt = LG.Env && LG.Env.state ? LG.Env.state.night || 0 : 0; cu.uKey.value = lin ? 0.108 - 0.026 * ngt : 0.22; cu.uAEMin.value = lin ? 0.28 : 0.35; if (!lin && cu.uAerial) cu.uAerial.value = 0; }   // the sky update that sets the aerial haze does not run during the intro
    // wider, deeper ambient occlusion and stronger sun shafts in the world (Look reads its options live); the intro keeps the defaults
    if (lookOpts) { lookOpts.aoRadius = lin ? 1.5 : undefined; lookOpts.aoStrength = lin ? 0.9 : undefined; lookOpts.godrayStrength = lin ? 0.09 : undefined; }
    // in daylight only true highlights glow; after dark lamps and fires bloom softly (the intro sets its own)
    if (mode === 'play' && ctx.stage.bloom) { var nt = LG.Env && LG.Env.state ? LG.Env.state.night || 0 : 0; ctx.stage.bloom.strength = 0.13 + 0.2 * nt; ctx.stage.bloom.radius = 0.45; ctx.stage.bloom.threshold = 1.5 - 0.5 * nt; }
    if (res.mode === 'cine' && mode === 'play') { res.ae = 0; if (res.on) setScale(1); }
    res.mode = mode;
    if (cu && mode === 'play') { res.ae = Math.min(1, res.ae + 1 / 150); cu.uAEMax.value = 0.85 + 0.4 * res.ae; }
    else if (cu && mode === 'cine') cu.uAEMax.value = 1.6;
    if (!res.on) return;
    res.t += dt; if (res.t < 1.5) return; res.t = 0;
    var fps = ctx.stage.fps, cineM = mode === 'cine', floor = cineM ? 0.7 : 0.85, low = cineM ? 50 : 30, high = cineM ? 58 : 50;
    if (fps < low && res.scale > floor) setScale(Math.max(floor, Math.round((res.scale - 0.05) * 100) / 100));
    else if (fps > high && res.scale < 1) setScale(Math.min(1, Math.round((res.scale + 0.05) * 100) / 100));
    else if (!cineM && res.scale < floor) setScale(floor);
  }


  /* a graphics driver that stops responding (Windows resets it after ~2 s of work) takes the WebGL context with it:
     the picture freezes or turns white and nothing draws again. Say so on screen and restart the world one quality
     step lower (at most twice per tab, so it can never loop). A shader that fails to compile is reported on screen. */
  function watchGpu(c) {
    var cv = c.stage.renderer.domElement, ORDER = ['low', 'medium', 'high', 'ultra'];
    function note(msg) {
      var b = document.getElementById('kit-err'); if (!b) { b = document.createElement('div'); b.id = 'kit-err'; b.setAttribute('role', 'alert'); document.body.appendChild(b); }
      b.textContent = msg; b.style.display = 'block';
    }
    cv.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      var n = 0; try { n = +sessionStorage.getItem('lg.gpuReset') || 0; sessionStorage.setItem('lg.gpuReset', n + 1); } catch (er) {}
      var cur = (look && look.tier) || 'medium', i = ORDER.indexOf(cur), next = ORDER[Math.max(0, i - 1)], gpu = K.gpuName || 'graphics card';
      console.error('[LotG] WebGL context lost (GPU ' + gpu + ', quality ' + cur + ')');
      if (n < 2 && i > 0) {
        note('The graphics card stopped responding (' + gpu + '). Restarting with ' + next + ' graphics...');
        try { S.set('gfx', next); } catch (er) {}
        setTimeout(function () { location.reload(); }, 2500);
      } else note('The graphics card stopped responding (' + gpu + ', ' + cur + ' graphics). Press F5 to restart. If it happens again, lower Graphics quality in the pause menu.');
    }, false);
    var ce = console.error;
    console.error = function () {
      ce.apply(console, arguments);
      var m = Array.prototype.map.call(arguments, function (a) { return String(a); }).join(' ');
      if (/WebGLProgram: shader error/.test(m)) { var k = m.indexOf('ERROR'); note('A graphics shader failed on ' + (K.gpuName || 'this GPU') + ': ' + (k >= 0 ? m.slice(k, k + 220) : m.slice(0, 220)) + ' (press F12 for details)'); }
    };
  }

  function build(c) {
    ctx = c; c.fx = null;
    LG.Scan.start(c.stage.renderer);   // the scanned surfaces are unpacked by workers while the land is built
    LG.initMaterials();
    lookOpts = { sky: { turbidity: 3.2, clouds: 0.42, zenith: 0x2f63c8, horizon: 0xe8d2b0, glow: 0xff9a50 }, sun: { dir: [0.5, 0.35, -0.3], intensity: 3.0, range: 70, ambient: 0.45, color: 0xffe8c8 }, ao: true, godrays: true, fog: { color: 0xc4d0dc, density: 0.00045, height: 0, falloff: 0.022 } };
    look = OASIS.Kit.Look(c.stage, lookOpts);
    watchGpu(c);
    LG.Env.init(c, look);
    sharpen(c.stage);
    var world = LG.world = new THREE.Group(); c.scene.add(world);
    makeGlow(world);
    LG.buildTerrain(world);
    LG.buildWater(world);
    LG.buildCapital(world);
    LG.buildTerritories(world);
    LG.buildForests(world, LG.cityLife(world));
    LG.buildRocks(world); LG.buildGreens(world);
    grass = LG.Grass(world); if (c.stage.tier === 'low') grass.show(false);
    grass.warm();   // performance: one pooled grass chunk exists during shader preparation, so its shaders compile with the rest
    fx = c.fx = LG.FX(c.scene);
    lights = LG.Lights(world, fx);
    folk = LG.Folk(world);
    var e1 = LG.Elephant(world, 24, 268, true); e1.stops = [[60, 286], [-20, 250], [22, 172], [-20, 250]]; elephants.push(e1);
    var e2 = LG.Elephant(world, -55, 323, false); e2.stops = [[-80, 372], [-20, 250], [-76, 243], [-20, 250]]; e2.speed = 1; elephants.push(e2);
    var e3 = LG.Elephant(world, -700, 240, false); e3.path = [[-700, 240], [-640, 300], [-720, 330]]; elephants.push(e3);
    var pk = [], tsp = LG.spots['palace.terrace']; for (var i = 0, tries = 0; i < 10 && tries < 200; tries++) { var side = Math.random() < 0.5 ? -1 : 1, px = -128 + side * (9 + Math.random() * 27), pz = 196 + 11 + Math.random() * 18; if (tsp && Math.hypot(px - tsp.x, pz - tsp.z) < 8) continue; pk.push([px, pz]); i++; }   // never on the royal lawn where the creation screen stands the royal pair pk.push([90, 320], [70, 330], [-1110, 660], [350, -500]);
    peacocks = LG.Peacocks(world, pk);
    var cw = []; for (i = 0; i < 14; i++) cw.push([-200 + Math.random() * 120, 380 + Math.random() * 80]); cattle = LG.Cattle(world, cw);
    birds = LG.Birds(world);
    foes = LG.Foes(c.scene, fx, look); army = LG.Army(c.scene, look, fx); trail = LG.Trail(c.scene);
    foes.onPlayerHit = onPlayerHit; army.onPlayerHit = function (d, u) { onPlayerHit(d * foes.dmgMul, u, false); }; army.onCharge = function () { K.hud.toast('Charge!'); }; army.onRally = function (tm) { K.hud.toast(tm === 'foe' ? 'The enemy regroups' : 'Your soldiers regroup'); };
    var heavySeen = 0; foes.onHeavy = function () { if (heavySeen++ < 2) K.hud.toast('Heavy attack! Roll (C) or guard (RMB)'); };
    foes.onKill = function (f) { state.kills++; if (player.alive) state.hp = Math.min(maxHP(), state.hp + (f.boss ? 80 : 14)); state.tejas = Math.min(100, state.tejas + (f.boss ? 30 : 6)); if (f.boss) { cam.shake = 0.8; ctx.stage.grade.uniforms.uFlash.value = 0.3; } if (state.kills === 1) K.oc.earn(10, 'First foe defeated', 'first-kill'); };
    foes.onCommanderDown = function (f) { UI.banner('the commander kneels', f.T.name.split(',')[0], 'Decide their fate', 2400, 'gold'); setTimeout(function () { judge(f); }, 1200); };
    foes.onImmortal = function (f) { if (enc && !enc.waitBow) { enc.waitBow = true; K.hud.say('The Kirata', 'Your weapons cannot hurt me, ' + LG.p('prince') + '.', 4000); setTimeout(function () { UI.popup('Your weapons fail', '<p>Weapons do not work on him. Walk close and <b>bow</b> (<kbd>E</kbd>).</p>', null, { kicker: 'kailasa' }); }, 1500); } };
    fx.hurtArea = function (p, r, dmg, kind, o) { o = o || {}; foes.inRadius(p, r).forEach(function (f) { var dd = foes.damage(f, dmg, p, kind, { push: o.push || 8, lift: o.lift, stun: o.stun }); if (dd) onHitFX(f, dd, false); }); army.inRadius(p, r, 'foe').forEach(function (u) { army.damage(u, dmg, p); }); };
    fx.hurtPoint = function (p, r, dmg, kind, hit) { var best = null; foes.list.forEach(function (f) { if (!f.alive || f.surrender || hit[f.id]) return; var q = _t.copy(f.pos); q.y += 1.2 * (f.T.scale || 1); if (q.distanceTo(p) < r + (f.radius || 0.5)) best = f; }); if (best) { hit[best.id] = 1; if (dmg) { var dd = foes.damage(best, dmg, p, kind, { push: 3 }); if (dd && kind !== 'disc') onHitFX(best, dd, false); } return best; } var u = army.inRadius(p, r + 0.4, 'foe')[0]; if (u && dmg) { army.damage(u, dmg, p); return null; } return null; };
    fx.hitPlayer = function (p, r, dmg) { var q = _t2.copy(player.pos); q.y += 1.2; if (q.distanceTo(p) < r + 0.5) { onPlayerHit(dmg, { pos: p.clone(), T: null }, false); return true; } return false; };
    heroM = LG.buildPerson({ gender: 'm', hero: true }); heroF = LG.buildPerson({ gender: 'f', hero: true });
    c.scene.add(heroM.root); c.scene.add(heroF.root);
    look.shadows(heroM.root, { cast: true, receive: true }); look.shadows(heroF.root, { cast: true, receive: true });
    // performance (no visual change): three builds every lit shader for an exact number of point lights, so when a hero
    // is hidden and its aura light drops out, every lit material recompiles (minutes on some Windows GPUs: the title
    // screen shows both heirs, the loading step and play only one). A zero-strength stand-in far below the world
    // takes the hidden aura's place in the count, so the count never changes. It adds exactly nothing to any pixel.
    // (inside the world group: the intro hides the world, so there the stand-ins drop out exactly as the hidden heroes' auras do)
    [heroM, heroF].forEach(function (h) { keepAuraCounted(h, world); });
    moon = new THREE.DirectionalLight(0x8aa4ff, 0); moon.position.set(-300, 400, 200); c.scene.add(moon);
    buildPeak(world);
    cosmos = LG.Cosmos(c, look);
    UI.init(game);
    guide = LG.Nav.Guide(); strip = LG.Minimap();
    state = defaults(); game.state = state;
    makePlayer();
    var sp = LG.spots['palace.terrace']; spawnAt(sp, 0);
    LG.Cull.world(world); LG.Cull.occlusion(ctx.stage);   // performance: skip what lies outside the view
    ambW = K.audio.loop({ type: 'bandpass', freq: 500, vol: 0.12, lfo: 0.1 }); ambB = K.audio.loop({ type: 'lowpass', freq: 300, vol: 0.06 });
  }

  /* ---------------------------------------------------------------- per frame */
  var mode = 'menu', previewG = 'm';
  function update(dt, t, c) {
    LG.windU.value = t;
    var inp = c.input;
    updateSharp(dt);
    if (mode === 'cine') { var ce = LG.Env.cineEnv(); if (ce && cosmos.active && c.scene.environment !== ce) c.scene.environment = ce; cosmos.update(dt, inp); fx.update(dt, 600); return; }
    var night = updateSky(mode === 'menu' ? 0 : dt);
    if (mode === 'menu') {
      // the two heirs of Indra on the palace terrace in the morning light
      var sp = LG.spots['palace.terrace'], base = new V3(sp.x, sp.y, sp.z);
      [heroM, heroF].forEach(function (h, i) {
        var on = (i === 0) === (previewG === 'm'), x = base.x + (i === 0 ? -1.3 : 1.3);
        h.root.visible = true; h.root.position.set(x, sp.y, base.z + (on ? 0.6 : 0)); h.root.rotation.y = K.dampAngle(h.root.rotation.y, on ? Math.sin(t * 0.3) * 0.5 : (i === 0 ? 0.35 : -0.35), 2, dt);
        h.pose(on ? 'victory' : 'idle', dt, { rate: 4 });
        if (h.aura) h.aura.intensity = on ? 1.2 : 0.1;
      });
      if (wmesh && wmesh.parent !== heroM.hand && previewG === 'm') { heroM.hand.add(wmesh); }
      c.camera.position.set(base.x + Math.sin(t * 0.07) * 0.6, sp.y + 1.75, base.z + 5.4); c.camera.lookAt(base.x, sp.y + 1.25, base.z);
      placeWeaponGlow();
      if (c.camera.fov !== 42) { c.camera.fov = 42; c.camera.updateProjectionMatrix(); }
      grass.update(c.camera.position); lights.update(dt, t, c.camera.position, night); folk.update(dt, c.camera.position, null); peacocks.update(dt); fx.update(dt, 600);
      return;
    }
    // the world
    var gdt = dt;
    if (player.hitstop > 0) { player.hitstop -= dt; gdt = dt * 0.06; } else if (slowmo > 0) { slowmo -= dt; gdt = dt * 0.3; }
    interact = null;
    if (!c.uiMode && !cine) updateStep(gdt);
    if (!c.uiMode) ambientInteract();
    if (enc && enc.waitBow && enc.boss && enc.boss.pos.distanceTo(player.pos) < 9 && !cine) offerInteract('Bow before the hunter', function () { kirataReveal(enc.boss); });
    K.hud.prompt(interact && !c.uiMode && player.state === 'move' ? '<kbd>E</kbd> ' + LG.esc(interact.label) : null);
    if (interact && inp.hit('KeyE') && player.state === 'move') interact.fn();
    // panels
    if (!UI.popOpen() && !uiLocks.judge && !uiLocks.quiz) {
      if (inp.hit('KeyM') || (c.uiMode && UI.isOpen() && pressed('KeyM'))) UI.open('map');
      if (inp.hit('Tab') || (UI.isOpen() && pressed('Tab'))) UI.open('inv');
      if (inp.hit('KeyH') || (UI.isOpen() && pressed('KeyH'))) UI.open('court');
      if (inp.hit('KeyJ') || (UI.isOpen() && pressed('KeyJ'))) UI.open('journal');
    }
    updatePlayer(gdt, inp, t); trail.update(gdt);
    foes.update(gdt, player, t);
    army.update(gdt, player, c.camera.position, foes, t);
    updateEncounter(dt); updateThreat(dt);
    updateApparitions(dt); updateGlow(); updateBeams(dt);
    updateFamily(dt);
    LG.Interior.update(dt, t, player.pos, c.camera.position);
    // visit places
    LG.REGIONS.forEach(function (R) { if (state.visited.indexOf(R.id) < 0 && Math.hypot(player.pos.x - R.x, player.pos.z - R.z) < R.r * 0.6) { state.visited.push(R.id); UI.banner('discovered', R.name, R.sub, 3600); K.oc.earn(5, 'Discovered ' + R.name, 'visit-' + R.id); save(); } });
    // camera
    updateCamera(dt, c);
    placeWeaponGlow();
    // life and light
    var cp = c.camera.position;
    grass.update(player.pos); LG.updateForests(cp, 2300, c.camera);
    lights.update(dt, t, cp, night);
    folk.update(dt, cp, player, enc && Math.hypot(enc.center.x + 20, enc.center.z - 250) < 260 ? enc.center : null);
    elephants.forEach(function (e) {
      // in the city they keep to the streets, over the same ways as the people
      if (e.stops && !e.path && folk.ways.ready) { var W = [], a = [e.pos.x, e.pos.z], more = false; e.stops.concat([e.stops[0]]).forEach(function (q) { if (more) return; var w = folk.ways.path(a[0], a[1], null, q[0], q[1], null); if (w === undefined) more = true; if (w) { W = W.concat(w); a = q; } }); if (!more) { if (W.length) e.path = W; else e.stops = null; } }
      e.wait = Math.hypot(player.pos.x - e.pos.x - Math.sin(e.yaw) * 2.6, player.pos.z - e.pos.z - Math.cos(e.yaw) * 2.6) < 2.4;
      if (e.pos.distanceTo(cp) < 400) e.update(dt, t);
    });
    peacocks.update(dt); cattle.update(dt); birds.update(dt, t);
    fx.update(dt, window.innerHeight * 0.9);
    if (trishulPeak) { trishulPeak.rotation.y += dt * 0.3; peakGlow.material.opacity = 0.35 + Math.sin(t * 1.3) * 0.1 + night * 0.2; }
    // grading: flashes and damage fade
    var gu = c.stage.grade.uniforms;
    gu.uFlash.value = Math.max(fx.flash, gu.uFlash.value * Math.exp(-dt * 3)); gu.uDamage.value *= Math.exp(-dt * 2.5);
    // HUD
    UI.vitals(state.name, (state.gender === 'f' ? 'Demigod Queen' : 'Demigod King') + ' of Vajrapuri', state.hp, maxHP(), state.tejas, 100);
    UI.weapon(state.main, state.astra, state.tejas, state.slots);
    UI.progress(progress());
    UI.cross(player.aim);
    // the panel keys appear quietly only when the player stands still, out of battle
    if (player.pos.distanceToSquared(idleP) > 0.01 || enc || c.uiMode) { idleT = 0; idleP.copy(player.pos); } else idleT += dt;
    UI.keys(idleT > 3.5);
    if (player.lock) { var s = screenOf(_t.copy(player.lock.pos).setY(player.lock.pos.y + 1.4 * (player.lock.T.scale || 1))); UI.reticle(s[0], s[1], s[2], player.lock.boss); } else UI.reticle(0, 0, false);
    // compass with the objective
    var marks = [], ob = game.objectivePos();
    if (ob) marks.push({ yaw: PI - Math.atan2(ob.x - player.pos.x, ob.z - player.pos.z), color: '#7df9ff', label: '' });
    var ks = LG.spots['kailasa.summit']; if (ks) marks.push({ yaw: PI - Math.atan2(ks.x - player.pos.x, ks.z - player.pos.z), color: '#dfeeff', label: 'kailasa' });
    c.hud.setCompass(PI - cam.yaw, marks);
    // the travel strip: a live route to the objective over the real roads, walls and water
    LG.Nav.buildStep(LG.Nav.ready() ? 0 : 2.5);
    var rt = null, rp0 = guide.replans;
    if (!cine && ob && !enc) rt = guide.update(dt, player.pos.x, player.pos.z, ob); else guide.update(dt, 0, 0, null);
    strip.update({ dt: dt, px: player.pos.x, pz: player.pos.z, yaw: player.yaw, cy: cam.yaw, goal: enc ? null : ob, route: rt, foes: foes.list, threats: game.threats(), replans: guide.replans, strayed: guide.replans !== rp0 && guide.strayed });
    // ambience
    if (ambW) ambW.set(0.4 + (player.pos.y > 120 ? 0.6 : 0) + (player.stride ? 0.5 : 0), 400 + (player.stride ? 600 : 0));
    autosave -= dt; if (autosave <= 0) { autosave = 20; save(); }
    if (LGDBG.after) LGDBG.after(dt);
  }
  var autosave = 20, pk2 = {}, guide = null, strip = null;
  // panels swallow the game's input, so their own keys are caught here to switch or close them
  window.addEventListener('keydown', function (e) { if (UI.isOpen() && /^(KeyM|Tab|KeyH|KeyJ)$/.test(e.code)) { pk2[e.code] = 1; e.preventDefault(); } });
  function pressed(code) { if (pk2[code]) { pk2[code] = 0; return true; } return false; }
  var idleT = 0, idleP = new V3();
  var _cl = new V3(), _ct = new V3();
  function updateCamera(dt, c) {
    cam.dist += (cam.want * (player.aim ? 0.45 : 1) * (enc && enc.boss && enc.boss.T.scale > 1.6 ? 1.7 : 1) - cam.dist) * Math.min(1, dt * 6);
    if (player.lock && !c.uiMode) { var ly = Math.atan2(player.lock.pos.x - player.pos.x, player.lock.pos.z - player.pos.z); cam.yaw = K.dampAngle(cam.yaw, ly, 3.5, dt); }
    var tx = player.pos.x, ty = player.pos.y + (player.swim ? 0.6 : 1.55), tz = player.pos.z;
    var cp = Math.cos(cam.pitch), side = player.aim ? 0.75 : 0.45;
    _cl.set(tx - Math.sin(cam.yaw) * cam.dist * cp - Math.cos(cam.yaw) * side, ty + Math.sin(cam.pitch) * cam.dist, tz - Math.cos(cam.yaw) * cam.dist * cp + Math.sin(cam.yaw) * side);
    var room = LG.Interior.roomAt(tx, ty, tz); LG.Interior.camR = room; LG.Env.indoor = !!room;
    if (room) {
      // indoors: close behind the shoulder, below the door heads, never up under the roof looking down
      var dx = _cl.x - tx, dy = _cl.y - ty, dz = _cl.z - tz, hd = Math.hypot(dx, dz) || 1, f = Math.min(1, 3.5 / hd);
      if (hd < 1.4 * Math.min(1, cam.dist / 3)) f = 1.4 / hd;
      _cl.x = tx + dx * f; _cl.z = tz + dz * f; _cl.y = ty + LG.clamp(dy * Math.min(1, f), -1.0, 1.0);
      _cl.y = Math.min(_cl.y, room.y1 - 0.55);
    }
    var gy = LG.ground(_cl.x, _cl.z, ty - 1.0) + 0.45; if (_cl.y < gy) _cl.y = gy;      // the floor the player stands on, not the storey above it
    // it comes forward along its own line when a wall, a pillar or an elephant would hide the player, and eases back afterwards
    var rc = LG.camReach(tx, ty, tz, _cl.x, _cl.y, _cl.z, !!room), vx = _cl.x - tx, vy = _cl.y - ty, vz = _cl.z - tz;
    elephants.forEach(function (e) {
      if (Math.abs(e.pos.y - player.pos.y) > 6) return; var ex = tx - e.pos.x, ez = tz - e.pos.z, R = 3.0, a = vx * vx + vz * vz, b = ex * vx + ez * vz, q = ex * ex + ez * ez - R * R, D = b * b - a * q;
      if (a < 1e-4 || D <= 0) return; var h0 = (-b - Math.sqrt(D)) / a; if (q <= 0) h0 = 0.25; if (h0 > 0 && h0 < rc && ty + vy * h0 < e.pos.y + 4.6) rc = h0;
    });
    var len = Math.hypot(vx, vy, vz) || 1; rc = rc < 1 ? Math.max(0.12, rc - 0.12 / len) : 1;
    cam.reach += (rc - cam.reach) * (rc < cam.reach ? 1 - Math.exp(-dt * 30) : 1 - Math.exp(-dt * 3.2)); if (room && cam.reach > rc) cam.reach = rc;
    if (cam.reach < 0.995) { _cl.x = tx + vx * cam.reach; _cl.y = ty + vy * cam.reach; _cl.z = tz + vz * cam.reach; }
    // smooth follow
    if (!cam.at) cam.at = new V3().copy(_cl); cam.at.lerp(_cl, 1 - Math.exp(-dt * (rc < 1 ? 40 : 18)));
    if (cam.at.distanceToSquared(_cl) > 100) cam.at.copy(_cl);
    c.camera.position.copy(cam.at);
    var sd = side * 0.6 * Math.min(1, cam.reach * 1.4); _ct.set(tx - Math.cos(cam.yaw) * sd, ty + (player.aim ? 0.15 : 0), tz + Math.sin(cam.yaw) * sd);
    // bodies are never cut open: a finer near plane when close, and whoever the camera would stand inside is not drawn
    var cd = cam.at.distanceTo(_cl.set(tx, ty, tz)), nr = room || cd < 2.6 ? 0.1 : 0.25;
    if (c.camera.near !== nr) { c.camera.near = nr; c.camera.updateProjectionMatrix(); }
    hero.root.visible = cd > (hero.root.visible ? 0.85 : 1.0) && Math.hypot(cam.at.x - tx, cam.at.z - tz) > 0.5;
    var sh = Math.max(cam.shake, fx.shake) * (S.get('cameraShake') === false ? 0 : 1); cam.shake *= Math.exp(-dt * 5);
    if (sh > 0.01) { c.camera.position.x += (Math.random() - 0.5) * sh * 0.35; c.camera.position.y += (Math.random() - 0.5) * sh * 0.35; }
    if (gaze) {
      var z = gaze; z.t += dt; var on = z.t < z.s && !z.a.fadeOut; z.k = LG.clamp(z.k + dt * (on ? 0.85 : -0.8), 0, 1);
      var A = z.a.per.root, gx = A.position.x - tx, gz = A.position.z - tz, e = z.k * z.k * (3 - 2 * z.k);
      if (on) { cam.yaw = K.dampAngle(cam.yaw, Math.atan2(gx, gz), 4, dt); cam.pitch += (0.02 - cam.pitch) * Math.min(1, dt * 3); if (player.state === 'move' && Math.hypot(player.vel.x, player.vel.z) < 0.5) player.yaw = K.dampAngle(player.yaw, Math.atan2(gx, gz), 4, dt); }
      else cam.pitch += (0.22 - cam.pitch) * Math.min(1, dt * 1.5);
      // aim between the hero's shoulders and the figure's chest, both as directions, so the figure stands tall over the hero
      _g.set(A.position.x, A.position.y + A.scale.y * 1.0, A.position.z).sub(c.camera.position).normalize(); _ct.sub(c.camera.position).normalize().lerp(_g, 0.72 * e).add(c.camera.position);
      if (!on && z.k <= 0) gaze = null;
    }
    c.camera.lookAt(_ct);
    // the knock of a blow: a short turn of the view that springs back
    if (cam.kx || cam.ky) { if (S.get('cameraShake') !== false) { c.camera.rotateY(cam.kx || 0); c.camera.rotateX(-(cam.ky || 0)); } var kd = Math.exp(-dt * 11); cam.kx = (cam.kx || 0) * kd; cam.ky = (cam.ky || 0) * kd; if (Math.abs(cam.kx) + Math.abs(cam.ky) < 1e-4) cam.kx = cam.ky = 0; }
    cam.punch = (cam.punch || 0) * Math.exp(-dt * 9);
    var fv = (S.get('fov') || 70) + (player.stride ? 14 : 0) - (player.aim ? 12 : 0) - (cam.punch > 0.2 ? cam.punch : 0);
    if (Math.abs(c.camera.fov - fv) > 0.1) { c.camera.fov += (fv - c.camera.fov) * Math.min(1, dt * 4); c.camera.updateProjectionMatrix(); }
  }

  /* ---------------------------------------------------------------- start */
  function ready(c) {
    var sv = K.save.get('lg', null);
    // performance only: while the name is being typed, the intro's shaders are compiled by the driver in the background.
    // Queued at once (about half a second of setup), here while the loading screen is still lifting, or on the click
    // that opens the name form, so the title scene never pauses under the player's eyes
    var pre = function go() { if (mode !== 'menu') return; if (c.stage.busy) return void setTimeout(go, 500); cosmos.precompile([heroM.root, heroF.root]); };
    if (!(sv && sv.name)) pre();
    UI.creation(sv, {
      preview: function (g) { previewG = g; },
      newLife: pre,
      done: function (r) {
        if (r.cont && sv) { state = Object.assign(defaults(), sv); game.state = state; startPlay(false); return; }
        state = defaults(); game.state = state; state.name = r.name; state.gender = r.gender; LG.hero.name = r.name; LG.hero.gender = r.gender;
        save();
        mode = 'cine'; LG.linU.value = 0; heroM.root.visible = heroF.root.visible = false; LG.Env.legacy(state.tod);   // the intro's own (approved) light from its very first bake
        c.setUI(false); c.input.lock();
        cosmos.play(function () { startPlay(true); });
      }
    });
    c.setUI(true);
  }
  function startPlay(fresh) {
    mode = 'play';
    LG.hero.name = state.name; LG.hero.gender = state.gender;
    makePlayer();
    if (state.pos && !fresh) { player.pos.set(state.pos[0], state.pos[1], state.pos[2]); player.yaw = state.pos[3] || 0; cam.yaw = player.yaw; }
    else { var sp = LG.spots['palace.terrace']; spawnAt(sp, 0); cam.yaw = PI * 0.15; }
    state.hp = Math.max(state.hp, maxHP() * 0.5);
    spawnFamily();
    UI.show(true); ctx.hud.compass(false); strip.show(true);
    ctx.setUI(false); ctx.input.lock();
    if (fresh) {
      state.tod = 0.27; ctx.hud.fade(1); setTimeout(function () { ctx.hud.fade(0); }, 200);
      UI.banner('chapter 1', 'Born of Thunder', 'Vajrapuri · the city of the thunderbolt', 6000);
      setTimeout(function () {
        UI.popup('Welcome, ' + state.name, '<p>You rule Vajrapuri. You are the ' + (state.gender === 'f' ? 'daughter' : 'son') + ' of Indra.</p><p>Your goal: earn the <b>Trishul of Mahadeva</b> on Mount Kailasa.</p>' + UI.keyHints([['W A S D', 'move'], ['Mouse', 'look'], ['Shift', 'run'], ['Space', 'jump'], ['E', 'interact']]), function () {
          UI.popup('Your first task', '<p>Go to the <b>Rudreshwara temple</b> by the river and pray. Follow the <span style="color:#7df9ff">glowing route</span> at the top.</p>' + UI.keyHints([['M', 'map'], ['Esc', 'all controls']]), null);
        }, { kicker: 'the land of the gods' });
      }, 2500);
    } else UI.banner('welcome back', state.name, 'Chapter ' + Math.min(CH.length, state.ch + 1) + (CH[state.ch] ? ' · ' + CH[state.ch].title : ''), 4000);
    if (state.ch >= CH.length || state.done.trishul) trishulPeak.visible = false;
    save();
  }

  var LGDBG = window.LGDBG = {
    get heroRoots() { return [heroM.root, heroF.root]; }, get state() { return state; }, get player() { return player; }, get mode() { return mode; },
    get ctx() { return ctx; }, get cosmos() { return cosmos; }, get look() { return look; }, get foes() { return foes; }, get army() { return army; }, get folk() { return folk; }, get beasts() { return { elephants: elephants, cattle: cattle, peacocks: peacocks }; },
    start: function (name, g) { state = defaults(); game.state = state; state.name = name || 'Rudra'; state.gender = g || 'm'; document.querySelectorAll('.lg-create').forEach(function (e) { e.remove(); }); startPlay(true); },
    cine: function (name, g) { state = defaults(); game.state = state; state.name = name || 'Rudra'; state.gender = g || 'm'; LG.hero.name = state.name; LG.hero.gender = state.gender; document.querySelectorAll('.lg-create').forEach(function (e) { e.remove(); }); mode = 'cine'; LG.linU.value = 0; heroM.root.visible = heroF.root.visible = false; LG.Env.legacy(state.tod); cosmos.play(function () { startPlay(true); }); },
    seek: function (t) { cosmos.t = t; },
    go: function (x, z) { spawnAt({ x: x, z: z }, player.yaw); },
    spot: function (n) { var s = LG.spots[n]; spawnAt(s, s.rot || 0); },
    setStep: function (ch, st) { state.ch = ch; state.step = st || 0; stepStarted = false; },
    give: function (ids) { grant(ids); },
    tod: function (v) { state.tod = v; },
    tick: function (dt, t) { update(dt, t == null ? performance.now() / 1000 : t, ctx); }, get camYaw() { return cam.yaw; }, get gaze() { return gaze; }, gift: function () { indraGift(function () {}); },
    cam: function (yaw, pitch, dist) { cam.yaw = yaw; cam.pitch = pitch; cam.want = cam.dist = dist; },
    fight: function () { var st = curStep(); if (st) startEncounter(st); },
    die: function () { die(); }, objectivePos: function () { return game.objectivePos(); }, threats: function () { return game.threats(); },
    act: function () { var f = interact; if (f) { interact = null; f.fn(); return f.label; } return null; },
    get offer() { return interact && interact.label; }, get threat() { return threat; }, get stepStarted() { return stepStarted; },
    encounter: function () { return enc; },
    after: null
  };

  ctx = K.start({
    id: 'land-of-the-gods', name: 'THE LAND OF THE GODS', root: '../../',
    stage: { fov: S.get('fov') || 70, near: 0.25, far: 9000, clear: 0xb8c4d0, shadows: true, bloom: { strength: 0.42, radius: 0.6, threshold: 1.05 }, grade: { uExposure: 1.0, uSat: 1.12, uContrast: 1.08, uLift: [0.003, 0.002, 0.001], uVignette: 0.26, uCA: 0.0, uGrain: 0.006 } },
    controls: CONTROLS, build: build, update: update, ready: ready,
    onEscape: function () { if (UI.isOpen()) { UI.close(); return true; } return false; }
  });
})();
